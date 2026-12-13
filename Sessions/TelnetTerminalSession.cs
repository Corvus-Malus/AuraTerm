using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using AuraTerm.Models;
using ProtocolType = AuraTerm.Models.ProtocolType;

namespace AuraTerm.Sessions;

/// <summary>
/// Full RFC 854 Telnet session with NAWS (dynamic terminal resize), TTYPE, ECHO/SGA negotiation,
/// and smart prompt-based auto-login for Bookmarks and Subnet CIDR rules.
/// </summary>
public class TelnetTerminalSession : ITerminalSession
{
    // Telnet command bytes
    private const byte IAC = 255;
    private const byte DONT = 254;
    private const byte DO = 253;
    private const byte WONT = 252;
    private const byte WILL = 251;
    private const byte SB = 250;
    private const byte NOP = 241;
    private const byte SE = 240;

    // Telnet options
    private const byte OPT_ECHO = 1;
    private const byte OPT_SGA = 3;
    private const byte OPT_TTYPE = 24;
    private const byte OPT_NAWS = 31;

    private readonly ConnectRequest _request;
    private readonly ResolvedCredentials _creds;
    private readonly int _keepAliveIntervalSec;
    private readonly object _sendLock = new();

    private TcpClient? _tcp;
    private NetworkStream? _stream;
    private CancellationTokenSource? _cts;
    private int _cols;
    private int _rows;
    private bool _nawsNegotiated;
    private volatile bool _disposed;

    // Auto-login state machine
    private readonly StringBuilder _promptTail = new();
    private bool _usernameSent;
    private bool _passwordSent;
    private bool _userTypedManually;
    private DateTime _connectTimeUtc;
    private Regex? _loginRegex;
    private Regex? _passwordRegex;

    private enum IacState { Normal, Iac, Will, Wont, Do, Dont, SubNeg, SubNegIac }
    private IacState _iacState = IacState.Normal;
    private readonly List<byte> _subNegBuffer = new();
    private readonly HashSet<byte> _localOptions = new();
    private readonly HashSet<byte> _remoteOptions = new();

    public string SessionId { get; }
    public ProtocolType Protocol => ProtocolType.Telnet;
    public string DisplayTitle { get; }
    public bool IsConnected => _tcp?.Connected == true && !_disposed;

    public event Action<string>? DataReceived;
    public event Action<string, string>? StatusChanged;
    public event Action? AutoLoginCompleted;
    private bool _autoLoginNotified;

    public TelnetTerminalSession(string sessionId, ConnectRequest request, ResolvedCredentials creds, int keepAliveIntervalSec = 60)
    {
        SessionId = sessionId;
        _request = request;
        _creds = creds;
        _keepAliveIntervalSec = keepAliveIntervalSec;
        _cols = Math.Max(20, request.Cols);
        _rows = Math.Max(5, request.Rows);

        int port = request.Port > 0 ? request.Port : 23;
        DisplayTitle = port == 23 ? $"Telnet {request.Host}" : $"Telnet {request.Host}:{port}";

        if (_creds.HasCredentials)
        {
            try { _loginRegex = new Regex(_creds.LoginPromptRegex, RegexOptions.Compiled); }
            catch { _loginRegex = new Regex(@"(?i)(login|username|user name|user)\s*:\s*$", RegexOptions.Compiled); }

            try { _passwordRegex = new Regex(_creds.PasswordPromptRegex, RegexOptions.Compiled); }
            catch { _passwordRegex = new Regex(@"(?i)(password|passcode|passwd)\s*:\s*$", RegexOptions.Compiled); }
        }
    }

    public async Task ConnectAsync(CancellationToken ct = default)
    {
        int port = _request.Port > 0 ? _request.Port : 23;
        StatusChanged?.Invoke("connecting", $"Подключение к {_request.Host}:{port} по Telnet...");

        if (_creds.Source == "Bookmark")
            DataReceived?.Invoke($"\x1b[36m[AuraTerm]\x1b[0m Автологин из закладки «{_creds.RuleName}» (пользователь: {_creds.Username})\r\n");
        else if (_creds.Source == "SubnetRule")
            DataReceived?.Invoke($"\x1b[32m[AuraTerm]\x1b[0m Автологин по правилу подсети «{_creds.RuleName}» [{_creds.MatchedPattern}] (пользователь: {_creds.Username})\r\n");

        try
        {
            _tcp = new TcpClient { NoDelay = true };
            if (_keepAliveIntervalSec > 0)
            {
                try { _tcp.Client.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.KeepAlive, true); } catch { }
            }
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(12));

            await _tcp.ConnectAsync(_request.Host, port, timeoutCts.Token);
            _stream = _tcp.GetStream();
            _connectTimeUtc = DateTime.UtcNow;

            StatusChanged?.Invoke("connected", $"Telnet подключено: {_request.Host}:{port}");

            // Proactively offer NAWS and SGA (recorded in _localOptions to prevent duplicate offers)
            _localOptions.Add(OPT_NAWS);
            _localOptions.Add(OPT_SGA);
            SendRaw(new byte[] { IAC, WILL, OPT_NAWS, IAC, WILL, OPT_SGA });

            _cts = new CancellationTokenSource();
            _ = Task.Run(() => ReadLoopAsync(_cts.Token));
            if (_keepAliveIntervalSec > 0)
            {
                _ = Task.Run(() => KeepAliveLoopAsync(_cts.Token));
            }
        }
        catch (Exception ex)
        {
            DataReceived?.Invoke($"\r\n\x1b[31m[Ошибка Telnet]\x1b[0m {ex.Message}\r\n");
            StatusChanged?.Invoke("error", ex.Message);
        }
    }

    private async Task KeepAliveLoopAsync(CancellationToken ct)
    {
        var interval = TimeSpan.FromSeconds(Math.Clamp(_keepAliveIntervalSec, 15, 600));
        try
        {
            while (!ct.IsCancellationRequested && IsConnected)
            {
                await Task.Delay(interval, ct);
                if (!ct.IsCancellationRequested && IsConnected)
                {
                    // RFC 854 Telnet NOP (IAC NOP) — keeps idle switch/OLT sessions alive without printing anything
                    SendRaw(new byte[] { IAC, NOP });
                }
            }
        }
        catch (OperationCanceledException) { }
        catch { }
    }

    private async Task ReadLoopAsync(CancellationToken ct)
    {
        var buffer = new byte[4096];
        var cleanBytes = new List<byte>(4096);
        var decoder = Encoding.UTF8.GetDecoder();
        var charBuf = new char[4096];

        try
        {
            while (!ct.IsCancellationRequested && _stream != null && _tcp?.Connected == true)
            {
                int read = await _stream.ReadAsync(buffer, 0, buffer.Length, ct);
                if (read <= 0)
                    break;

                cleanBytes.Clear();
                ProcessIncomingBytes(buffer, read, cleanBytes);

                if (cleanBytes.Count > 0)
                {
                    var arr = cleanBytes.ToArray();
                    int chars = decoder.GetChars(arr, 0, arr.Length, charBuf, 0, flush: false);
                    if (chars > 0)
                    {
                        var text = new string(charBuf, 0, chars);
                        DataReceived?.Invoke(text);
                        TryAutoLogin(text);
                    }
                }
            }
        }
        catch (OperationCanceledException) { }
        catch (ObjectDisposedException) { }
        catch (Exception ex)
        {
            if (!_disposed)
                DataReceived?.Invoke($"\r\n\x1b[31m[Telnet разрыв]\x1b[0m {ex.Message}\r\n");
        }
        finally
        {
            if (!_disposed)
            {
                DataReceived?.Invoke("\r\n\x1b[90m[Сессия Telnet завершена]\x1b[0m\r\n");
                StatusChanged?.Invoke("disconnected", "Соединение закрыто");
            }
        }
    }

    private void ProcessIncomingBytes(byte[] buffer, int count, List<byte> output)
    {
        for (int i = 0; i < count; i++)
        {
            byte b = buffer[i];
            switch (_iacState)
            {
                case IacState.Normal:
                    if (b == IAC)
                        _iacState = IacState.Iac;
                    else
                        output.Add(b);
                    break;

                case IacState.Iac:
                    if (b == IAC)
                    {
                        output.Add(IAC);
                        _iacState = IacState.Normal;
                    }
                    else if (b == WILL) _iacState = IacState.Will;
                    else if (b == WONT) _iacState = IacState.Wont;
                    else if (b == DO) _iacState = IacState.Do;
                    else if (b == DONT) _iacState = IacState.Dont;
                    else if (b == SB)
                    {
                        _subNegBuffer.Clear();
                        _iacState = IacState.SubNeg;
                    }
                    else
                    {
                        _iacState = IacState.Normal;
                    }
                    break;

                case IacState.Will:
                    HandleWill(b);
                    _iacState = IacState.Normal;
                    break;

                case IacState.Wont:
                    if (_remoteOptions.Remove(b))
                        SendRaw(new byte[] { IAC, DONT, b });
                    _iacState = IacState.Normal;
                    break;

                case IacState.Do:
                    HandleDo(b);
                    _iacState = IacState.Normal;
                    break;

                case IacState.Dont:
                    if (_localOptions.Remove(b))
                        SendRaw(new byte[] { IAC, WONT, b });
                    _iacState = IacState.Normal;
                    break;

                case IacState.SubNeg:
                    if (b == IAC)
                        _iacState = IacState.SubNegIac;
                    else
                        _subNegBuffer.Add(b);
                    break;

                case IacState.SubNegIac:
                    if (b == SE)
                    {
                        HandleSubNegotiation(_subNegBuffer);
                        _subNegBuffer.Clear();
                        _iacState = IacState.Normal;
                    }
                    else if (b == IAC)
                    {
                        _subNegBuffer.Add(IAC);
                        _iacState = IacState.SubNeg;
                    }
                    else
                    {
                        _iacState = IacState.Normal;
                    }
                    break;
            }
        }
    }

    private void HandleWill(byte opt)
    {
        if (opt == OPT_ECHO || opt == OPT_SGA)
        {
            if (_remoteOptions.Add(opt))
                SendRaw(new byte[] { IAC, DO, opt });
        }
        else
        {
            SendRaw(new byte[] { IAC, DONT, opt });
        }
    }

    private void HandleDo(byte opt)
    {
        if (opt == OPT_SGA || opt == OPT_TTYPE)
        {
            if (_localOptions.Add(opt))
                SendRaw(new byte[] { IAC, WILL, opt });
        }
        else if (opt == OPT_NAWS)
        {
            _nawsNegotiated = true;
            if (_localOptions.Add(OPT_NAWS))
                SendRaw(new byte[] { IAC, WILL, OPT_NAWS });
            SendNaws();
        }
        else
        {
            SendRaw(new byte[] { IAC, WONT, opt });
        }
    }

    private void HandleSubNegotiation(List<byte> sub)
    {
        // TTYPE SEND (24, 1) -> respond TTYPE IS "xterm-256color"
        if (sub.Count >= 2 && sub[0] == OPT_TTYPE && sub[1] == 1)
        {
            var termBytes = Encoding.ASCII.GetBytes("xterm-256color");
            var resp = new List<byte> { IAC, SB, OPT_TTYPE, 0 };
            resp.AddRange(termBytes);
            resp.Add(IAC);
            resp.Add(SE);
            SendRaw(resp.ToArray());
        }
    }

    private void SendNaws()
    {
        if (!_nawsNegotiated || _stream == null) return;
        var bytes = new List<byte> { IAC, SB, OPT_NAWS };
        AppendEscaped(bytes, (byte)((_cols >> 8) & 0xFF));
        AppendEscaped(bytes, (byte)(_cols & 0xFF));
        AppendEscaped(bytes, (byte)((_rows >> 8) & 0xFF));
        AppendEscaped(bytes, (byte)(_rows & 0xFF));
        bytes.Add(IAC);
        bytes.Add(SE);
        SendRaw(bytes.ToArray());
    }

    private static void AppendEscaped(List<byte> list, byte val)
    {
        list.Add(val);
        if (val == IAC)
            list.Add(IAC);
    }

    private void TryAutoLogin(string incomingChunk)
    {
        if (!_creds.HasCredentials || _userTypedManually)
            return;

        // Only auto-login within first 18 seconds of connecting
        if ((DateTime.UtcNow - _connectTimeUtc).TotalSeconds > 18)
            return;

        if (_usernameSent && _passwordSent)
            return;

        // Strip ANSI escape sequences for reliable prompt matching
        var clean = Regex.Replace(incomingChunk, @"\x1B\[[0-9;?]*[A-Za-z]", "");
        _promptTail.Append(clean);
        if (_promptTail.Length > 512)
            _promptTail.Remove(0, _promptTail.Length - 512);

        var tail = _promptTail.ToString();

        if (!_usernameSent && !string.IsNullOrEmpty(_creds.Username) && _loginRegex != null && _loginRegex.IsMatch(tail))
        {
            _usernameSent = true;
            _promptTail.Clear();
            _ = Task.Run(async () =>
            {
                await Task.Delay(70);
                await SendInternalAsync(_creds.Username + "\r");
                if (string.IsNullOrEmpty(_creds.Password) && !_autoLoginNotified)
                {
                    _autoLoginNotified = true;
                    AutoLoginCompleted?.Invoke();
                }
            });
            return;
        }

        if (!_passwordSent && !string.IsNullOrEmpty(_creds.Password) && _passwordRegex != null && _passwordRegex.IsMatch(tail))
        {
            _passwordSent = true;
            _promptTail.Clear();
            _ = Task.Run(async () =>
            {
                await Task.Delay(70);
                await SendInternalAsync(_creds.Password + "\r");
                if (!_autoLoginNotified)
                {
                    _autoLoginNotified = true;
                    AutoLoginCompleted?.Invoke();
                }
            });
        }
    }

    public Task SendAsync(string data)
    {
        _userTypedManually = true;
        // Send single CR (\r) for Enter (standard for BDCOM/Cisco/Huawei/Linux character-mode Telnet).
        // Avoids sending \r\r\n or \r\n which triggers double prompts on network switches/OLTs.
        var normalized = data.Replace("\r\n", "\r").Replace("\n", "\r");
        return SendInternalAsync(normalized);
    }

    private Task SendInternalAsync(string data)
    {
        if (_stream == null || !IsConnected || string.IsNullOrEmpty(data))
            return Task.CompletedTask;

        var raw = Encoding.UTF8.GetBytes(data);
        var escaped = new List<byte>(raw.Length + 8);
        for (int i = 0; i < raw.Length; i++)
        {
            byte b = raw[i];
            escaped.Add(b);
            if (b == IAC)
            {
                escaped.Add(IAC);
            }
            else if (b == (byte)'\r')
            {
                // RFC 854 Telnet NVT: a bare CR MUST be followed by NUL (0x00) unless followed by LF (0x0A).
                // Fixes Keenetic NDMS / Linux telnetd rejecting the first password char after Login:,
                // while keeping BDCOM / Cisco / Huawei OLTs receiving a single CR without double prompts!
                bool nextIsLf = (i + 1 < raw.Length && raw[i + 1] == (byte)'\n');
                bool nextIsNul = (i + 1 < raw.Length && raw[i + 1] == 0);
                if (!nextIsLf && !nextIsNul)
                    escaped.Add(0);
            }
        }

        SendRaw(escaped.ToArray());
        return Task.CompletedTask;
    }

    private void SendRaw(byte[] data)
    {
        lock (_sendLock)
        {
            try
            {
                _stream?.Write(data, 0, data.Length);
                _stream?.Flush();
            }
            catch
            {
                // Ignore if closed
            }
        }
    }

    public void Resize(int cols, int rows)
    {
        _cols = Math.Max(20, cols);
        _rows = Math.Max(5, rows);
        SendNaws();
    }

    public void Disconnect()
    {
        _disposed = true;
        try { _cts?.Cancel(); } catch { }
        try { _stream?.Dispose(); } catch { }
        try { _tcp?.Close(); } catch { }
        try { _tcp?.Dispose(); } catch { }
        _stream = null;
        _tcp = null;
    }

    public void Dispose() => Disconnect();
}
