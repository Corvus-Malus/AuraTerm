using System.IO;
using System.Reflection;
using System.Text;
using AuraTerm.Models;
using Renci.SshNet;
using Renci.SshNet.Common;

namespace AuraTerm.Sessions;

public class SshTerminalSession : ITerminalSession
{
    private readonly ConnectRequest _request;
    private readonly ResolvedCredentials _creds;
    private readonly int _keepAliveIntervalSec;
    private readonly JumpHostConfig? _jumpHost;
    private SshClient? _jumpClient;
    private ForwardedPortLocal? _jumpForward;
    private SshClient? _client;
    private ShellStream? _shell;
    private CancellationTokenSource? _readCts;
    private int _cols;
    private int _rows;
    private volatile bool _disposed;

    public string SessionId { get; }
    public ProtocolType Protocol => ProtocolType.Ssh;
    public string DisplayTitle { get; }
    public bool IsConnected => _client?.IsConnected == true && _shell != null;
    public ConnectionInfo? ActiveConnectionInfo { get; private set; }
    public SshClient? ActiveClient => _client;

    public event Action<string>? DataReceived;
    public event Action<string, string>? StatusChanged;
    public event Action? AutoLoginCompleted;

    public SshTerminalSession(string sessionId, ConnectRequest request, ResolvedCredentials creds, int keepAliveIntervalSec = 60, JumpHostConfig? jumpHost = null)
    {
        SessionId = sessionId;
        _request = request;
        _creds = creds;
        _keepAliveIntervalSec = keepAliveIntervalSec;
        _jumpHost = jumpHost;
        _cols = Math.Max(20, request.Cols);
        _rows = Math.Max(5, request.Rows);
        int port = request.Port > 0 ? request.Port : 22;
        DisplayTitle = port == 22 ? $"SSH {request.Host}" : $"SSH {request.Host}:{port}";
    }

    public static ConnectionInfo BuildConnectionInfo(string host, int port, ResolvedCredentials creds)
    {
        var authMethods = new List<AuthenticationMethod>();

        if (!string.IsNullOrWhiteSpace(creds.PrivateKeyPath) && File.Exists(creds.PrivateKeyPath))
        {
            var keyFile = string.IsNullOrEmpty(creds.Password)
                ? new PrivateKeyFile(creds.PrivateKeyPath)
                : new PrivateKeyFile(creds.PrivateKeyPath, creds.Password);
            authMethods.Add(new PrivateKeyAuthenticationMethod(creds.Username, keyFile));
        }

        if (!string.IsNullOrEmpty(creds.Password) || authMethods.Count == 0)
        {
            authMethods.Add(new PasswordAuthenticationMethod(creds.Username, creds.Password ?? string.Empty));
            var kbAuth = new KeyboardInteractiveAuthenticationMethod(creds.Username);
            kbAuth.AuthenticationPrompt += (_, e) =>
            {
                foreach (var prompt in e.Prompts)
                {
                    prompt.Response = creds.Password ?? string.Empty;
                }
            };
            authMethods.Add(kbAuth);
        }

        return new ConnectionInfo(host, port, creds.Username, authMethods.ToArray())
        {
            Timeout = TimeSpan.FromSeconds(15),
            Encoding = Encoding.UTF8
        };
    }

    public async Task ConnectAsync(CancellationToken ct = default)
    {
        int port = _request.Port > 0 ? _request.Port : 22;
        StatusChanged?.Invoke("connecting", $"Подключение к {_request.Host}:{port} по SSH...");

        if (string.IsNullOrWhiteSpace(_creds.Username))
        {
            EmitBanner($"\x1b[33m[AuraTerm]\x1b[0m Для SSH-подключения к {_request.Host}:{port} не найден логин (нет закладки и не сработало правило подсети).\r\n" +
                       "Добавьте правило подсети в разделе «Правила подсетей» или укажите логин вручную.\r\n");
            StatusChanged?.Invoke("error", "Не указан логин для SSH");
            return;
        }

        if (_creds.Source == "Bookmark")
            EmitBanner($"\x1b[36m[AuraTerm]\x1b[0m Автологин из закладки «{_creds.RuleName}» (пользователь: {_creds.Username})\r\n");
        else if (_creds.Source == "SubnetRule")
            EmitBanner($"\x1b[32m[AuraTerm]\x1b[0m Автологин по правилу подсети «{_creds.RuleName}» [{_creds.MatchedPattern}] (пользователь: {_creds.Username})\r\n");

        try
        {
            string targetHost = _request.Host;
            int targetPort = port;

            if (_jumpHost != null)
            {
                if (string.IsNullOrWhiteSpace(_jumpHost.Creds.Username))
                    throw new InvalidOperationException($"Для Jump Host «{_jumpHost.Name}» не указан логин SSH.");

                StatusChanged?.Invoke("connecting", $"Подключение к Jump Host «{_jumpHost.Name}» ({_jumpHost.Host}:{_jumpHost.Port})...");
                EmitBanner($"\x1b[35m[AuraTerm Jump Host]\x1b[0m Туннель через «{_jumpHost.Name}» ({_jumpHost.Creds.Username}@{_jumpHost.Host}:{_jumpHost.Port}) → {_request.Host}:{port}\r\n");

                var jumpConn = BuildConnectionInfo(_jumpHost.Host, _jumpHost.Port, _jumpHost.Creds);
                _jumpClient = new SshClient(jumpConn)
                {
                    KeepAliveInterval = _keepAliveIntervalSec > 0
                        ? TimeSpan.FromSeconds(_keepAliveIntervalSec)
                        : TimeSpan.FromMilliseconds(-1)
                };
                _jumpClient.HostKeyReceived += (_, e) => { e.CanTrust = true; };
                await Task.Run(() => _jumpClient.Connect(), ct);

                _jumpForward = new ForwardedPortLocal("127.0.0.1", 0, _request.Host, (uint)port);
                _jumpClient.AddForwardedPort(_jumpForward);
                _jumpForward.Start();

                targetHost = "127.0.0.1";
                targetPort = (int)_jumpForward.BoundPort;
                StatusChanged?.Invoke("connecting", $"Jump Host активен • вход на {_request.Host}:{port}...");
            }

            var connInfo = BuildConnectionInfo(targetHost, targetPort, _creds);
            ActiveConnectionInfo = connInfo;

            _client = new SshClient(connInfo)
            {
                KeepAliveInterval = _keepAliveIntervalSec > 0
                    ? TimeSpan.FromSeconds(_keepAliveIntervalSec)
                    : TimeSpan.FromMilliseconds(-1)
            };

            _client.HostKeyReceived += (_, e) =>
            {
                e.CanTrust = true;
            };

            _client.ErrorOccurred += (_, e) =>
            {
                if (!_disposed)
                {
                    EmitBanner($"\r\n\x1b[31m[SSH ошибка]\x1b[0m {e.Exception.Message}\r\n");
                    StatusChanged?.Invoke("disconnected", e.Exception.Message);
                }
            };

            await Task.Run(() => _client.Connect(), ct);

            var termModes = new Dictionary<TerminalModes, uint>
            {
                { TerminalModes.ECHO, 1 }
            };

            _shell = _client.CreateShellStream("xterm-256color", (uint)_cols, (uint)_rows, 0, 0, 16384, termModes);

            string connectedMsg = _jumpHost != null
                ? $"SSH через «{_jumpHost.Name}»: {_creds.Username}@{_request.Host}:{port}"
                : $"SSH подключено: {_creds.Username}@{_request.Host}:{port}";
            StatusChanged?.Invoke("connected", connectedMsg);

            _readCts = new CancellationTokenSource();
            _ = Task.Run(() => ReadLoopAsync(_readCts.Token));
            AutoLoginCompleted?.Invoke();
        }
        catch (Exception ex)
        {
            EmitBanner($"\r\n\x1b[31m[Ошибка SSH]\x1b[0m {ex.Message}\r\n");
            StatusChanged?.Invoke("error", ex.Message);
        }
    }

    private async Task ReadLoopAsync(CancellationToken ct)
    {
        var buffer = new byte[8192];
        var decoder = Encoding.UTF8.GetDecoder();
        var charBuf = new char[8192];

        try
        {
            while (!ct.IsCancellationRequested && _shell != null && _client?.IsConnected == true)
            {
                int bytesRead = await _shell.ReadAsync(buffer, 0, buffer.Length, ct);
                if (bytesRead <= 0)
                    break;

                int charsDecoded = decoder.GetChars(buffer, 0, bytesRead, charBuf, 0, flush: false);
                if (charsDecoded > 0)
                {
                    DataReceived?.Invoke(new string(charBuf, 0, charsDecoded));
                }
            }
        }
        catch (OperationCanceledException) { }
        catch (ObjectDisposedException) { }
        catch (Exception ex)
        {
            if (!_disposed)
                EmitBanner($"\r\n\x1b[31m[SSH разрыв]\x1b[0m {ex.Message}\r\n");
        }
        finally
        {
            if (!_disposed)
            {
                EmitBanner("\r\n\x1b[90m[Сессия SSH завершена]\x1b[0m\r\n");
                StatusChanged?.Invoke("disconnected", "Соединение закрыто");
            }
        }
    }

    public async Task SendAsync(string data)
    {
        if (_shell == null || !IsConnected || string.IsNullOrEmpty(data))
            return;

        try
        {
            var bytes = Encoding.UTF8.GetBytes(data);
            await _shell.WriteAsync(bytes, 0, bytes.Length);
            await _shell.FlushAsync();
        }
        catch
        {
            // Ignore write errors on closed stream
        }
    }

    public void Resize(int cols, int rows)
    {
        _cols = Math.Max(20, cols);
        _rows = Math.Max(5, rows);

        if (_shell == null || !IsConnected)
            return;

        try
        {
            // SSH.NET 2025 exposes ChangeWindowSize or internal _channel.SendWindowChangeRequest
            var changeMethod = _shell.GetType().GetMethod("ChangeWindowSize",
                BindingFlags.Public | BindingFlags.Instance,
                null,
                new[] { typeof(uint), typeof(uint), typeof(uint), typeof(uint) },
                null);

            if (changeMethod != null)
            {
                changeMethod.Invoke(_shell, new object[] { (uint)_cols, (uint)_rows, 0u, 0u });
                return;
            }

            var channelField = _shell.GetType().GetField("_channel", BindingFlags.NonPublic | BindingFlags.Instance);
            var channel = channelField?.GetValue(_shell);
            var sendResize = channel?.GetType().GetMethod("SendWindowChangeRequest",
                BindingFlags.Public | BindingFlags.Instance);
            sendResize?.Invoke(channel, new object[] { (uint)_cols, (uint)_rows, 0u, 0u });
        }
        catch
        {
            // Safe fallback
        }
    }

    public void Disconnect()
    {
        _disposed = true;
        try { _readCts?.Cancel(); } catch { }
        try { _shell?.Dispose(); } catch { }
        try { _client?.Disconnect(); } catch { }
        try { _client?.Dispose(); } catch { }
        try { _jumpForward?.Stop(); } catch { }
        try { _jumpForward?.Dispose(); } catch { }
        try { _jumpClient?.Disconnect(); } catch { }
        try { _jumpClient?.Dispose(); } catch { }
        _shell = null;
        _client = null;
        _jumpForward = null;
        _jumpClient = null;
    }

    public void Dispose() => Disconnect();

    private void EmitBanner(string text) => DataReceived?.Invoke(text);
}
