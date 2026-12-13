using System.IO.Ports;
using System.Text;
using AuraTerm.Models;

namespace AuraTerm.Sessions;

public class SerialTerminalSession : ITerminalSession
{
    private readonly ConnectRequest _request;
    private SerialPort? _port;
    private volatile bool _disposed;

    public string SessionId { get; }
    public ProtocolType Protocol => ProtocolType.Serial;
    public string DisplayTitle { get; }
    public bool IsConnected => _port?.IsOpen == true && !_disposed;

    public event Action<string>? DataReceived;
    public event Action<string, string>? StatusChanged;
    public event Action? AutoLoginCompleted { add { } remove { } }

    public SerialTerminalSession(string sessionId, ConnectRequest request)
    {
        SessionId = sessionId;
        _request = request;
        DisplayTitle = $"COM {request.Host} ({request.SerialBaudRate})";
    }

    public Task ConnectAsync(CancellationToken ct = default)
    {
        StatusChanged?.Invoke("connecting", $"Открытие порта {_request.Host} ({_request.SerialBaudRate} бод)...");

        try
        {
            var parity = Enum.TryParse<Parity>(_request.SerialParity, true, out var p) ? p : Parity.None;
            var stopBits = Enum.TryParse<StopBits>(_request.SerialStopBits, true, out var sb) ? sb : StopBits.One;

            _port = new SerialPort(_request.Host, _request.SerialBaudRate, parity, _request.SerialDataBits, stopBits)
            {
                Encoding = Encoding.UTF8,
                DtrEnable = true,
                RtsEnable = true,
                ReadTimeout = 500,
                WriteTimeout = 2000
            };

            _port.DataReceived += (_, _) =>
            {
                try
                {
                    if (_port != null && _port.IsOpen)
                    {
                        var text = _port.ReadExisting();
                        if (!string.IsNullOrEmpty(text))
                            DataReceived?.Invoke(text);
                    }
                }
                catch { }
            };

            _port.Open();
            StatusChanged?.Invoke("connected", $"Порт {_request.Host} открыт ({_request.SerialBaudRate}, {_request.SerialDataBits}N1)");
            DataReceived?.Invoke($"\x1b[32m[AuraTerm]\x1b[0m Последовательный порт {_request.Host} открыт ({_request.SerialBaudRate} бод).\r\n");
        }
        catch (Exception ex)
        {
            DataReceived?.Invoke($"\r\n\x1b[31m[Ошибка Serial/COM]\x1b[0m {ex.Message}\r\n");
            StatusChanged?.Invoke("error", ex.Message);
        }

        return Task.CompletedTask;
    }

    public Task SendAsync(string data)
    {
        if (_port == null || !IsConnected || string.IsNullOrEmpty(data))
            return Task.CompletedTask;

        try
        {
            _port.Write(data);
        }
        catch { }

        return Task.CompletedTask;
    }

    public void Resize(int cols, int rows) { /* Serial has no in-band resize */ }

    public void Disconnect()
    {
        _disposed = true;
        try { _port?.Close(); } catch { }
        try { _port?.Dispose(); } catch { }
        _port = null;
    }

    public void Dispose() => Disconnect();
}
