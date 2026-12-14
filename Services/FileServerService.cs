using System.Collections.Concurrent;
using System.IO;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;

namespace AuraTerm.Services;

public sealed class FileServerLogEntry
{
    public string Time { get; init; } = DateTime.Now.ToString("HH:mm:ss");
    public string Protocol { get; init; } = "";
    public string Client { get; init; } = "";
    public string Message { get; init; } = "";
    public bool IsError { get; init; }
}

public class FileServerService : IDisposable
{
    private readonly object _sync = new();
    private readonly string _defaultRoot;
    private readonly ConcurrentQueue<FileServerLogEntry> _logs = new();

    private CancellationTokenSource? _tftpCts;
    private UdpClient? _tftpSocket;
    private CancellationTokenSource? _httpCts;
    private TcpListener? _httpListener;

    public string RootDirectory { get; private set; }
    public bool TftpRunning { get; private set; }
    public int TftpPort { get; private set; } = 69;
    public bool TftpAllowUpload { get; private set; } = true;
    public DateTime? TftpAutoStopAtUtc { get; private set; }
    public bool HttpRunning { get; private set; }
    public int HttpPort { get; private set; } = 8080;
    public DateTime? HttpAutoStopAtUtc { get; private set; }
    public string LastError { get; private set; } = string.Empty;

    public event Action<object>? StatusChanged;

    public FileServerService(PortableStorageService storage)
    {
        _defaultRoot = Path.Combine(storage.DataDirectory, "tftp_root");
        RootDirectory = _defaultRoot;
    }

    public object GetStatus()
    {
        var files = new List<object>();
        try
        {
            if (Directory.Exists(RootDirectory))
            {
                foreach (var fi in new DirectoryInfo(RootDirectory).GetFiles().OrderBy(f => f.Name).Take(200))
                {
                    files.Add(new { name = fi.Name, size = fi.Length, modified = fi.LastWriteTime.ToString("yyyy-MM-dd HH:mm") });
                }
            }
        }
        catch { }

        return new
        {
            rootDirectory = RootDirectory,
            tftpRunning = TftpRunning,
            tftpPort = TftpPort,
            tftpAllowUpload = TftpAllowUpload,
            tftpAutoStopAtUtcMs = TftpAutoStopAtUtc.HasValue ? new DateTimeOffset(TftpAutoStopAtUtc.Value).ToUnixTimeMilliseconds() : (long?)null,
            httpRunning = HttpRunning,
            httpPort = HttpPort,
            httpAutoStopAtUtcMs = HttpAutoStopAtUtc.HasValue ? new DateTimeOffset(HttpAutoStopAtUtc.Value).ToUnixTimeMilliseconds() : (long?)null,
            lastError = LastError,
            localIps = GetLocalIpv4Addresses(),
            files,
            logs = _logs.ToArray().Reverse().Take(60).ToList()
        };
    }

    public void SetRootDirectory(string path)
    {
        if (string.IsNullOrWhiteSpace(path)) return;
        Directory.CreateDirectory(path);
        RootDirectory = Path.GetFullPath(path);
        AddLog("SYS", "local", $"Корневая папка: {RootDirectory}");
        EmitStatus();
    }

    public void ClearLogs()
    {
        while (_logs.TryDequeue(out _)) { }
        EmitStatus();
    }

    public object StartTftp(int port, bool allowUpload, string? rootDir = null, int autoStopSeconds = 0)
    {
        lock (_sync)
        {
            StopTftpInternal();
            LastError = string.Empty;
            if (!string.IsNullOrWhiteSpace(rootDir))
            {
                Directory.CreateDirectory(rootDir);
                RootDirectory = Path.GetFullPath(rootDir);
            }
            else
            {
                Directory.CreateDirectory(RootDirectory);
            }

            if (port < 1 || port > 65535) port = 69;
            TftpPort = port;
            TftpAllowUpload = allowUpload;

            try
            {
                var udp = new UdpClient(new IPEndPoint(IPAddress.Any, port));
                _tftpSocket = udp;
                _tftpCts = new CancellationTokenSource();
                TftpRunning = true;
                int clampedStop = autoStopSeconds > 0 ? Math.Clamp(autoStopSeconds, 10, 86400) : 0;
                TftpAutoStopAtUtc = clampedStop > 0 ? DateTime.UtcNow.AddSeconds(clampedStop) : null;
                var ct = _tftpCts.Token;
                string timerNote = clampedStop > 0 ? $", авто-стоп: {clampedStop}с" : "";
                AddLog("TFTP", $"0.0.0.0:{port}", $"TFTP сервер запущен (порт UDP {port}, запись: {(allowUpload ? "вкл" : "выкл")}{timerNote})");
                _ = Task.Run(() => TftpLoopAsync(udp, ct), ct);
                if (clampedStop > 0)
                {
                    _ = Task.Run(async () =>
                    {
                        try
                        {
                            await Task.Delay(TimeSpan.FromSeconds(clampedStop), ct);
                            if (!ct.IsCancellationRequested)
                            {
                                lock (_sync)
                                {
                                    if (TftpRunning && _tftpCts != null && _tftpCts.Token == ct)
                                    {
                                        AddLog("TFTP", "timer", $"⏱ TFTP сервер автоматически остановлен ({clampedStop}с)");
                                        StopTftpInternal(logStop: false);
                                    }
                                }
                                EmitStatus();
                            }
                        }
                        catch (OperationCanceledException) { }
                    });
                }
            }
            catch (Exception ex)
            {
                TftpRunning = false;
                TftpAutoStopAtUtc = null;
                LastError = $"TFTP UDP:{port}: {ex.Message}";
                AddLog("TFTP", "error", LastError, isError: true);
            }
        }
        EmitStatus();
        return GetStatus();
    }

    public object StopTftp()
    {
        lock (_sync)
        {
            StopTftpInternal();
        }
        EmitStatus();
        return GetStatus();
    }

    private void StopTftpInternal(bool logStop = true)
    {
        bool wasRunning = TftpRunning;
        TftpRunning = false;
        TftpAutoStopAtUtc = null;
        try { _tftpCts?.Cancel(); } catch { }
        try { _tftpSocket?.Close(); _tftpSocket?.Dispose(); } catch { }
        _tftpSocket = null;
        try { _tftpCts?.Dispose(); } catch { }
        _tftpCts = null;
        if (wasRunning && logStop) AddLog("TFTP", "local", "TFTP сервер остановлен");
    }

    public object StartHttp(int port, string? rootDir = null, int autoStopSeconds = 0)
    {
        lock (_sync)
        {
            StopHttpInternal();
            LastError = string.Empty;
            if (!string.IsNullOrWhiteSpace(rootDir))
            {
                Directory.CreateDirectory(rootDir);
                RootDirectory = Path.GetFullPath(rootDir);
            }
            else
            {
                Directory.CreateDirectory(RootDirectory);
            }

            if (port < 1 || port > 65535) port = 8080;
            HttpPort = port;

            try
            {
                var listener = new TcpListener(IPAddress.Any, port);
                listener.Start();
                _httpListener = listener;
                _httpCts = new CancellationTokenSource();
                HttpRunning = true;
                int clampedStop = autoStopSeconds > 0 ? Math.Clamp(autoStopSeconds, 10, 86400) : 0;
                HttpAutoStopAtUtc = clampedStop > 0 ? DateTime.UtcNow.AddSeconds(clampedStop) : null;
                var ct = _httpCts.Token;
                string timerNote = clampedStop > 0 ? $", авто-стоп: {clampedStop}с" : "";
                AddLog("HTTP", $"0.0.0.0:{port}", $"HTTP сервер запущен (порт TCP {port}{timerNote})");
                _ = Task.Run(() => HttpLoopAsync(listener, ct), ct);
                if (clampedStop > 0)
                {
                    _ = Task.Run(async () =>
                    {
                        try
                        {
                            await Task.Delay(TimeSpan.FromSeconds(clampedStop), ct);
                            if (!ct.IsCancellationRequested)
                            {
                                lock (_sync)
                                {
                                    if (HttpRunning && _httpCts != null && _httpCts.Token == ct)
                                    {
                                        AddLog("HTTP", "timer", $"⏱ HTTP сервер автоматически остановлен ({clampedStop}с)");
                                        StopHttpInternal(logStop: false);
                                    }
                                }
                                EmitStatus();
                            }
                        }
                        catch (OperationCanceledException) { }
                    });
                }
            }
            catch (Exception ex)
            {
                HttpRunning = false;
                HttpAutoStopAtUtc = null;
                LastError = $"HTTP TCP:{port}: {ex.Message}";
                AddLog("HTTP", "error", LastError, isError: true);
            }
        }
        EmitStatus();
        return GetStatus();
    }

    public object StopHttp()
    {
        lock (_sync)
        {
            StopHttpInternal();
        }
        EmitStatus();
        return GetStatus();
    }

    private void StopHttpInternal(bool logStop = true)
    {
        bool wasRunning = HttpRunning;
        HttpRunning = false;
        HttpAutoStopAtUtc = null;
        try { _httpCts?.Cancel(); } catch { }
        try { _httpListener?.Stop(); } catch { }
        _httpListener = null;
        try { _httpCts?.Dispose(); } catch { }
        _httpCts = null;
        if (wasRunning && logStop) AddLog("HTTP", "local", "HTTP сервер остановлен");
    }

    public void StopAll()
    {
        lock (_sync)
        {
            StopTftpInternal();
            StopHttpInternal();
        }
        EmitStatus();
    }

    private async Task TftpLoopAsync(UdpClient listener, CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            try
            {
                var result = await listener.ReceiveAsync(ct);
                var data = result.Buffer;
                var remote = result.RemoteEndPoint;
                if (data.Length < 4) continue;

                ushort opcode = (ushort)((data[0] << 8) | data[1]);
                if (opcode == 1 || opcode == 2) // RRQ or WRQ
                {
                    int idx = 2;
                    int zero1 = Array.IndexOf(data, (byte)0, idx);
                    if (zero1 <= idx) continue;
                    string rawName = Encoding.UTF8.GetString(data, idx, zero1 - idx);
                    _ = Task.Run(() => HandleTftpTransferAsync(opcode, rawName, remote, ct), ct);
                }
            }
            catch (OperationCanceledException) { break; }
            catch (ObjectDisposedException) { break; }
            catch (Exception ex)
            {
                if (!ct.IsCancellationRequested)
                    AddLog("TFTP", "recv", ex.Message, isError: true);
            }
        }
    }

    private async Task HandleTftpTransferAsync(ushort opcode, string rawFileName, IPEndPoint remote, CancellationToken ct)
    {
        using var transfer = new UdpClient(0);
        transfer.Client.ReceiveTimeout = 3000;
        string clientStr = remote.Address.ToString();

        string? safePath = ResolveSafePath(rawFileName);
        if (safePath == null)
        {
            await SendTftpErrorAsync(transfer, remote, 2, "Access violation");
            AddLog("TFTP", clientStr, $"Заблокирован путь: {rawFileName}", isError: true);
            EmitStatus();
            return;
        }

        if (opcode == 1) // RRQ — client downloads file from us
        {
            if (!File.Exists(safePath))
            {
                await SendTftpErrorAsync(transfer, remote, 1, "File not found");
                AddLog("TFTP", clientStr, $"RRQ 404: {rawFileName}", isError: true);
                EmitStatus();
                return;
            }

            try
            {
                long totalBytes = 0;
                ushort block = 1;
                byte[] buf = new byte[512];
                await using var fs = new FileStream(safePath, FileMode.Open, FileAccess.Read, FileShare.Read);
                AddLog("TFTP", clientStr, $"→ Отправка {Path.GetFileName(safePath)} ({FormatBytes(fs.Length)})");
                EmitStatus();

                while (!ct.IsCancellationRequested)
                {
                    int read = await fs.ReadAsync(buf.AsMemory(0, 512), ct);
                    byte[] pkt = new byte[4 + read];
                    pkt[0] = 0; pkt[1] = 3; // DATA
                    pkt[2] = (byte)(block >> 8);
                    pkt[3] = (byte)(block & 0xFF);
                    if (read > 0) Buffer.BlockCopy(buf, 0, pkt, 4, read);

                    bool acked = false;
                    for (int attempt = 0; attempt < 5 && !ct.IsCancellationRequested; attempt++)
                    {
                        await transfer.SendAsync(pkt, pkt.Length, remote);
                        using var waitCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                        waitCts.CancelAfter(2500);
                        try
                        {
                            var resp = await transfer.ReceiveAsync(waitCts.Token);
                            if (resp.Buffer.Length >= 4)
                            {
                                ushort rOp = (ushort)((resp.Buffer[0] << 8) | resp.Buffer[1]);
                                ushort rBlk = (ushort)((resp.Buffer[2] << 8) | resp.Buffer[3]);
                                if (rOp == 4 && rBlk == block)
                                {
                                    acked = true;
                                    break;
                                }
                                if (rOp == 5)
                                    throw new IOException("Клиент прервал передачу (TFTP ERROR)");
                            }
                        }
                        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { }
                    }

                    if (!acked) throw new TimeoutException($"Таймаут ACK на блоке {block}");
                    totalBytes += read;
                    if (read < 512) break;
                    block++;
                }

                AddLog("TFTP", clientStr, $"✓ Отправлен {Path.GetFileName(safePath)} ({FormatBytes(totalBytes)})");
            }
            catch (Exception ex)
            {
                AddLog("TFTP", clientStr, $"Ошибка RRQ {rawFileName}: {ex.Message}", isError: true);
            }
            EmitStatus();
        }
        else if (opcode == 2) // WRQ — client uploads file to us
        {
            if (!TftpAllowUpload)
            {
                await SendTftpErrorAsync(transfer, remote, 2, "Uploads disabled");
                AddLog("TFTP", clientStr, $"WRQ отклонён (запись выкл): {rawFileName}", isError: true);
                EmitStatus();
                return;
            }

            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(safePath)!);
                AddLog("TFTP", clientStr, $"← Приём {Path.GetFileName(safePath)}...");
                EmitStatus();

                await SendTftpAckAsync(transfer, remote, 0);
                ushort expectedBlock = 1;
                long totalBytes = 0;

                await using var fs = new FileStream(safePath, FileMode.Create, FileAccess.Write, FileShare.None);
                while (!ct.IsCancellationRequested)
                {
                    using var waitCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                    waitCts.CancelAfter(8000);
                    var resp = await transfer.ReceiveAsync(waitCts.Token);
                    if (resp.Buffer.Length < 4) continue;
                    ushort rOp = (ushort)((resp.Buffer[0] << 8) | resp.Buffer[1]);
                    ushort rBlk = (ushort)((resp.Buffer[2] << 8) | resp.Buffer[3]);
                    if (rOp == 5) throw new IOException("Клиент отменил загрузку");
                    if (rOp != 3) continue;

                    int dataLen = resp.Buffer.Length - 4;
                    if (rBlk == expectedBlock)
                    {
                        if (dataLen > 0)
                            await fs.WriteAsync(resp.Buffer.AsMemory(4, dataLen), ct);
                        totalBytes += dataLen;
                        await SendTftpAckAsync(transfer, remote, rBlk);
                        expectedBlock++;
                        if (dataLen < 512) break;
                    }
                    else if (rBlk == (ushort)(expectedBlock - 1))
                    {
                        await SendTftpAckAsync(transfer, remote, rBlk);
                    }
                }

                AddLog("TFTP", clientStr, $"✓ Принят {Path.GetFileName(safePath)} ({FormatBytes(totalBytes)})");
            }
            catch (Exception ex)
            {
                AddLog("TFTP", clientStr, $"Ошибка WRQ {rawFileName}: {ex.Message}", isError: true);
            }
            EmitStatus();
        }
    }

    private static Task SendTftpAckAsync(UdpClient udp, IPEndPoint remote, ushort block)
    {
        byte[] ack = { 0, 4, (byte)(block >> 8), (byte)(block & 0xFF) };
        return udp.SendAsync(ack, ack.Length, remote);
    }

    private static Task SendTftpErrorAsync(UdpClient udp, IPEndPoint remote, ushort code, string message)
    {
        var msgBytes = Encoding.ASCII.GetBytes(message);
        byte[] pkt = new byte[5 + msgBytes.Length];
        pkt[0] = 0; pkt[1] = 5;
        pkt[2] = (byte)(code >> 8); pkt[3] = (byte)(code & 0xFF);
        Buffer.BlockCopy(msgBytes, 0, pkt, 4, msgBytes.Length);
        pkt[^1] = 0;
        return udp.SendAsync(pkt, pkt.Length, remote);
    }

    private async Task HttpLoopAsync(TcpListener listener, CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            try
            {
                var client = await listener.AcceptTcpClientAsync(ct);
                _ = Task.Run(() => HandleHttpClientAsync(client, ct), ct);
            }
            catch (OperationCanceledException) { break; }
            catch (ObjectDisposedException) { break; }
            catch (SocketException) when (ct.IsCancellationRequested) { break; }
            catch (Exception ex)
            {
                if (!ct.IsCancellationRequested)
                    AddLog("HTTP", "accept", ex.Message, isError: true);
            }
        }
    }

    private async Task HandleHttpClientAsync(TcpClient client, CancellationToken ct)
    {
        using (client)
        {
            string clientStr = (client.Client.RemoteEndPoint as IPEndPoint)?.Address.ToString() ?? "unknown";
            try
            {
                client.ReceiveTimeout = 10000;
                client.SendTimeout = 30000;
                await using var stream = client.GetStream();
                using var reader = new StreamReader(stream, Encoding.ASCII, false, 4096, leaveOpen: true);

                string? reqLine = await reader.ReadLineAsync(ct);
                if (string.IsNullOrWhiteSpace(reqLine)) return;
                var parts = reqLine.Split(' ');
                if (parts.Length < 2) return;
                string method = parts[0].ToUpperInvariant();
                string rawTarget = parts[1].Split('?')[0];
                string decodedPath = Uri.UnescapeDataString(rawTarget).TrimStart('/');

                // Consume headers
                while (true)
                {
                    string? h = await reader.ReadLineAsync(ct);
                    if (string.IsNullOrEmpty(h)) break;
                }

                if (method != "GET" && method != "HEAD")
                {
                    await WriteHttpSimpleAsync(stream, 405, "Method Not Allowed", "Only GET/HEAD supported");
                    return;
                }

                if (string.IsNullOrEmpty(decodedPath))
                {
                    var sb = new StringBuilder();
                    sb.Append("<!doctype html><html><head><meta charset='utf-8'><title>AuraTerm HTTP</title>");
                    sb.Append("<style>body{font-family:Segoe UI,sans-serif;background:#111318;color:#e6eaf2;padding:24px;max-width:780px;margin:auto}a{color:#58a6ff;text-decoration:none}li{padding:6px 0;border-bottom:1px solid #262b36;display:flex;justify-content:space-between}</style>");
                    sb.Append("</head><body><h2>AuraTerm HTTP File Server</h2><ul>");
                    if (Directory.Exists(RootDirectory))
                    {
                        foreach (var fi in new DirectoryInfo(RootDirectory).GetFiles().OrderBy(f => f.Name))
                        {
                            string enc = Uri.EscapeDataString(fi.Name);
                            sb.Append($"<li><a href='/{enc}'>{WebUtility.HtmlEncode(fi.Name)}</a><span>{FormatBytes(fi.Length)}</span></li>");
                        }
                    }
                    sb.Append("</ul></body></html>");
                    byte[] body = Encoding.UTF8.GetBytes(sb.ToString());
                    await WriteHttpBytesAsync(stream, 200, "OK", "text/html; charset=utf-8", body, method == "HEAD");
                    AddLog("HTTP", clientStr, "GET / (список файлов)");
                    EmitStatus();
                    return;
                }

                string? safePath = ResolveSafePath(decodedPath);
                if (safePath == null || !File.Exists(safePath))
                {
                    await WriteHttpSimpleAsync(stream, 404, "Not Found", "404 Not Found");
                    AddLog("HTTP", clientStr, $"GET /{decodedPath} → 404", isError: true);
                    EmitStatus();
                    return;
                }

                var fileInfo = new FileInfo(safePath);
                string header = $"HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: {fileInfo.Length}\r\nConnection: close\r\n\r\n";
                byte[] headerBytes = Encoding.ASCII.GetBytes(header);
                await stream.WriteAsync(headerBytes, ct);
                if (method != "HEAD")
                {
                    await using var fs = new FileStream(safePath, FileMode.Open, FileAccess.Read, FileShare.Read);
                    await fs.CopyToAsync(stream, 65536, ct);
                }
                await stream.FlushAsync(ct);
                AddLog("HTTP", clientStr, $"✓ GET /{fileInfo.Name} ({FormatBytes(fileInfo.Length)})");
                EmitStatus();
            }
            catch (Exception ex)
            {
                if (!ct.IsCancellationRequested)
                {
                    AddLog("HTTP", clientStr, $"Ошибка: {ex.Message}", isError: true);
                    EmitStatus();
                }
            }
        }
    }

    private static Task WriteHttpSimpleAsync(NetworkStream stream, int code, string reason, string bodyText) =>
        WriteHttpBytesAsync(stream, code, reason, "text/plain; charset=utf-8", Encoding.UTF8.GetBytes(bodyText), false);

    private static async Task WriteHttpBytesAsync(NetworkStream stream, int code, string reason, string contentType, byte[] body, bool headOnly)
    {
        string hdr = $"HTTP/1.1 {code} {reason}\r\nContent-Type: {contentType}\r\nContent-Length: {body.Length}\r\nConnection: close\r\n\r\n";
        await stream.WriteAsync(Encoding.ASCII.GetBytes(hdr));
        if (!headOnly && body.Length > 0)
            await stream.WriteAsync(body);
        await stream.FlushAsync();
    }

    private string? ResolveSafePath(string rawName)
    {
        try
        {
            string clean = rawName.Replace('\\', '/').TrimStart('/');
            if (string.IsNullOrWhiteSpace(clean) || clean.Contains("..")) return null;
            string rootFull = Path.GetFullPath(RootDirectory);
            string targetFull = Path.GetFullPath(Path.Combine(rootFull, clean));
            if (!targetFull.StartsWith(rootFull, StringComparison.OrdinalIgnoreCase)) return null;
            return targetFull;
        }
        catch { return null; }
    }

    public static List<string> GetLocalIpv4Addresses()
    {
        var list = new List<string>();
        try
        {
            foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (ni.OperationalStatus != OperationalStatus.Up) continue;
                if (ni.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                var props = ni.GetIPProperties();
                foreach (var ua in props.UnicastAddresses)
                {
                    if (ua.Address.AddressFamily == AddressFamily.InterNetwork)
                    {
                        string ip = ua.Address.ToString();
                        if (!ip.StartsWith("169.254.") && !list.Contains(ip))
                            list.Add(ip);
                    }
                }
            }
        }
        catch { }
        if (list.Count == 0) list.Add("127.0.0.1");
        return list;
    }

    private void AddLog(string proto, string client, string msg, bool isError = false)
    {
        _logs.Enqueue(new FileServerLogEntry { Protocol = proto, Client = client, Message = msg, IsError = isError });
        while (_logs.Count > 100) _logs.TryDequeue(out _);
    }

    private void EmitStatus() => StatusChanged?.Invoke(GetStatus());

    private static string FormatBytes(long bytes)
    {
        if (bytes < 1024) return $"{bytes} Б";
        if (bytes < 1024 * 1024) return $"{bytes / 1024.0:F1} КБ";
        return $"{bytes / (1024.0 * 1024.0):F2} МБ";
    }

    public void Dispose() => StopAll();
}
