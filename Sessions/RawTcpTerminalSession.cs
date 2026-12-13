using System.Net.Sockets;
using System.Text;
using AuraTerm.Models;
using ProtocolType = AuraTerm.Models.ProtocolType;

namespace AuraTerm.Sessions;

public class RawTcpTerminalSession : ITerminalSession
{
    private readonly ConnectRequest _request;
    private TcpClient? _tcp;
    private NetworkStream? _stream;
    private CancellationTokenSource? _cts;
    private volatile bool _disposed;

    public string SessionId { get; }
    public ProtocolType Protocol => ProtocolType.RawTcp;
    public string DisplayTitle { get; }
    public bool IsConnected => _tcp?.Connected == true && !_disposed;

    public event Action<string>? DataReceived;
    public event Action<string, string>? StatusChanged;
    public event Action? AutoLoginCompleted { add { } remove { } }

    public RawTcpTerminalSession(string sessionId, ConnectRequest request)
    {
        SessionId = sessionId;
        _request = request;
        int port = request.Port > 0 ? request.Port : 80;
        DisplayTitle = $"TCP {request.Host}:{port}";
    }

    public async Task ConnectAsync(CancellationToken ct = default)
    {
        int port = _request.Port > 0 ? _request.Port : 80;
        StatusChanged?.Invoke("connecting", $"Raw TCP → {_request.Host}:{port}...");

        try
        {
            _tcp = new TcpClient { NoDelay = true };
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeoutCts.CancelAfter(TimeSpan.FromSeconds(10));

            await _tcp.ConnectAsync(_request.Host, port, timeoutCts.Token);
            _stream = _tcp.GetStream();

            StatusChanged?.Invoke("connected", $"TCP подключено: {_request.Host}:{port}");
            DataReceived?.Invoke($"\x1b[32m[AuraTerm]\x1b[0m Raw TCP подключено к {_request.Host}:{port}\r\n");

            _cts = new CancellationTokenSource();
            _ = Task.Run(() => ReadLoopAsync(_cts.Token));
        }
        catch (Exception ex)
        {
            DataReceived?.Invoke($"\r\n\x1b[31m[Ошибка Raw TCP]\x1b[0m {ex.Message}\r\n");
            StatusChanged?.Invoke("error", ex.Message);
        }
    }

    private async Task ReadLoopAsync(CancellationToken ct)
    {
        var buffer = new byte[4096];
        var decoder = Encoding.UTF8.GetDecoder();
        var charBuf = new char[4096];

        try
        {
            while (!ct.IsCancellationRequested && _stream != null && _tcp?.Connected == true)
            {
                int read = await _stream.ReadAsync(buffer, 0, buffer.Length, ct);
                if (read <= 0) break;

                int chars = decoder.GetChars(buffer, 0, read, charBuf, 0, flush: false);
                if (chars > 0)
                    DataReceived?.Invoke(new string(charBuf, 0, chars));
            }
        }
        catch (OperationCanceledException) { }
        catch (ObjectDisposedException) { }
        catch (Exception ex)
        {
            if (!_disposed)
                DataReceived?.Invoke($"\r\n\x1b[31m[TCP разрыв]\x1b[0m {ex.Message}\r\n");
        }
        finally
        {
            if (!_disposed)
            {
                DataReceived?.Invoke("\r\n\x1b[90m[Соединение TCP закрыто]\x1b[0m\r\n");
                StatusChanged?.Invoke("disconnected", "Соединение закрыто");
            }
        }
    }

    public async Task SendAsync(string data)
    {
        if (_stream == null || !IsConnected || string.IsNullOrEmpty(data))
            return;

        try
        {
            var normalized = data.Replace("\r\n", "\n").Replace("\r", "\r\n").Replace("\n", "\r\n");
            var bytes = Encoding.UTF8.GetBytes(normalized);
            await _stream.WriteAsync(bytes, 0, bytes.Length);
            await _stream.FlushAsync();
        }
        catch { }
    }

    public void Resize(int cols, int rows) { }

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
