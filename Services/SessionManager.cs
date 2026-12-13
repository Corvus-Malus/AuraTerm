using System.Collections.Concurrent;
using System.IO;
using System.IO.Ports;
using System.Text;
using System.Text.RegularExpressions;
using AuraTerm.Models;
using AuraTerm.Sessions;

namespace AuraTerm.Services;

public class SessionManager : IDisposable
{
    private static readonly Regex AnsiRegex = new(@"\x1B(\[[0-9;?]*[ -/]*[@-~]|\][^\x07]*\x07)", RegexOptions.Compiled);
    private readonly PortableStorageService _storage;
    private readonly CredentialResolverService _resolver;
    private readonly ConcurrentDictionary<string, ITerminalSession> _sessions = new();
    private readonly ConcurrentDictionary<string, StreamWriter> _logWriters = new();

    public event Action<string, string>? SessionDataReceived;
    public event Action<string, string, string, string, string, string?>? SessionStatusChanged;
    public event Action<ITerminalSession, string, int>? SessionPostLoginMacroRequested;

    public SessionManager(PortableStorageService storage, CredentialResolverService resolver)
    {
        _storage = storage;
        _resolver = resolver;
        _ = Task.Run(CleanupOldLogs);
    }

    public void CleanupOldLogs()
    {
        try
        {
            var logsDir = Path.Combine(_storage.DataDirectory, "logs");
            if (!Directory.Exists(logsDir)) return;

            var files = new DirectoryInfo(logsDir)
                .GetFiles("*.log")
                .OrderByDescending(f => f.LastWriteTimeUtc)
                .ToList();

            int maxAgeDays = _storage.Data.Settings.MaxSessionLogAgeDays;
            int maxFiles = _storage.Data.Settings.MaxSessionLogFiles > 0 ? _storage.Data.Settings.MaxSessionLogFiles : 50;
            var cutoffUtc = maxAgeDays > 0 ? DateTime.UtcNow.AddDays(-maxAgeDays) : DateTime.MinValue;

            for (int i = 0; i < files.Count; i++)
            {
                var f = files[i];
                bool overCount = i >= maxFiles;
                bool overAge = maxAgeDays > 0 && f.LastWriteTimeUtc < cutoffUtc;
                if (overCount || overAge)
                {
                    try { f.Delete(); } catch { /* skip currently open log */ }
                }
            }
        }
        catch { }
    }

    public (int FileCount, long TotalBytes) GetLogStats()
    {
        try
        {
            var logsDir = Path.Combine(_storage.DataDirectory, "logs");
            if (!Directory.Exists(logsDir)) return (0, 0);
            var files = new DirectoryInfo(logsDir).GetFiles("*.log");
            return (files.Length, files.Sum(f => f.Length));
        }
        catch
        {
            return (0, 0);
        }
    }

    public int ClearAllLogs()
    {
        int deleted = 0;
        try
        {
            var logsDir = Path.Combine(_storage.DataDirectory, "logs");
            if (!Directory.Exists(logsDir)) return 0;
            foreach (var f in new DirectoryInfo(logsDir).GetFiles("*.log"))
            {
                try { f.Delete(); deleted++; } catch { /* skip active open session log */ }
            }
        }
        catch { }
        return deleted;
    }

    public ITerminalSession? GetSession(string sessionId) =>
        _sessions.TryGetValue(sessionId, out var s) ? s : null;

    public Task<(string SessionId, string Title, ResolvedCredentials Creds)> OpenSessionAsync(ConnectRequest request)
    {
        string sessionId = string.IsNullOrWhiteSpace(request.SessionId)
            ? Guid.NewGuid().ToString("N")
            : request.SessionId;

        // Close previous session with same ID if reconnecting
        CloseSession(sessionId);

        // If connecting by BookmarkId, hydrate host/port/protocol from bookmark
        if (!string.IsNullOrEmpty(request.BookmarkId))
        {
            var bm = _storage.Data.Bookmarks.FirstOrDefault(b => b.Id == request.BookmarkId);
            if (bm != null)
            {
                request.Protocol = bm.Protocol;
                request.Host = bm.Host;
                request.Port = bm.Port;
                request.SerialBaudRate = bm.SerialBaudRate;
                request.SerialDataBits = bm.SerialDataBits;
                request.SerialParity = bm.SerialParity;
                request.SerialStopBits = bm.SerialStopBits;
            }
        }

        if (request.Protocol == ProtocolType.Local && string.IsNullOrWhiteSpace(request.ShellCommand))
        {
            request.ShellCommand = _storage.Data.Settings.DefaultShell;
        }

        var creds = request.Protocol is ProtocolType.Ssh or ProtocolType.Telnet
            ? _resolver.Resolve(request)
            : new ResolvedCredentials { Source = "None" };

        int keepAliveSec = _storage.Data.Settings.EnableKeepAlive
            ? (_storage.Data.Settings.KeepAliveIntervalSec > 0 ? _storage.Data.Settings.KeepAliveIntervalSec : 60)
            : 0;

        ITerminalSession session = request.Protocol switch
        {
            ProtocolType.Ssh => new SshTerminalSession(sessionId, request, creds, keepAliveSec),
            ProtocolType.Telnet => new TelnetTerminalSession(sessionId, request, creds, keepAliveSec),
            ProtocolType.Serial => new SerialTerminalSession(sessionId, request),
            ProtocolType.RawTcp => new RawTcpTerminalSession(sessionId, request),
            _ => new ConPtyTerminalSession(sessionId, request)
        };

        StreamWriter? logWriter = null;
        long logBytesWritten = 0;
        long maxLogBytes = Math.Max(1, _storage.Data.Settings.MaxSessionLogSizeMb > 0 ? _storage.Data.Settings.MaxSessionLogSizeMb : 10) * 1024L * 1024L;
        bool logCapped = false;
        if (_storage.Data.Settings.EnableSessionLogging)
        {
            try
            {
                CleanupOldLogs();
                var logsDir = Path.Combine(_storage.DataDirectory, "logs");
                Directory.CreateDirectory(logsDir);
                var safeTitle = Regex.Replace(session.DisplayTitle, @"[^a-zA-Z0-9._-]+", "_").Trim('_');
                var fileName = $"{DateTime.Now:yyyy-MM-dd_HH-mm-ss}_{safeTitle}.log";
                logWriter = new StreamWriter(Path.Combine(logsDir, fileName), append: true, Encoding.UTF8) { AutoFlush = true };
                logWriter.WriteLine($"=== AuraTerm Session Log: {session.DisplayTitle} ({DateTime.Now:yyyy-MM-dd HH:mm:ss}) ===");
                _logWriters[sessionId] = logWriter;
            }
            catch { }
        }

        session.DataReceived += data =>
        {
            if (logWriter != null && !logCapped)
            {
                try
                {
                    var clean = AnsiRegex.Replace(data, "");
                    lock (logWriter)
                    {
                        if (!logCapped)
                        {
                            logBytesWritten += Encoding.UTF8.GetByteCount(clean);
                            if (logBytesWritten > maxLogBytes)
                            {
                                logCapped = true;
                                logWriter.WriteLine($"\n=== [AuraTerm: достигнут лимит размера лога ({maxLogBytes / (1024 * 1024)} МБ), запись остановлена] ===");
                            }
                            else
                            {
                                logWriter.Write(clean);
                            }
                        }
                    }
                }
                catch { }
            }
            SessionDataReceived?.Invoke(sessionId, data);
        };
        session.StatusChanged += (status, msg) =>
            SessionStatusChanged?.Invoke(sessionId, status, msg, session.DisplayTitle, creds.Source, creds.RuleName);

        if (!string.IsNullOrWhiteSpace(creds.PostLoginMacroId))
        {
            string macroId = creds.PostLoginMacroId;
            int delayMs = creds.PostLoginMacroDelayMs > 0 ? creds.PostLoginMacroDelayMs : 700;
            session.AutoLoginCompleted += () =>
                SessionPostLoginMacroRequested?.Invoke(session, macroId, delayMs);
        }

        _sessions[sessionId] = session;

        if (request.Protocol is ProtocolType.Ssh or ProtocolType.Telnet or ProtocolType.RawTcp)
        {
            int defaultPort = request.Protocol == ProtocolType.Ssh ? 22 : request.Protocol == ProtocolType.Telnet ? 23 : 80;
            _storage.RecordRecentHost(request.Host, request.Port > 0 ? request.Port : defaultPort, request.Protocol);
        }

        _ = Task.Run(async () => await session.ConnectAsync());

        return Task.FromResult((sessionId, session.DisplayTitle, creds));
    }

    public Task SendInputAsync(string sessionId, string data)
    {
        if (_sessions.TryGetValue(sessionId, out var session))
            return session.SendAsync(data);
        return Task.CompletedTask;
    }

    public void ResizeSession(string sessionId, int cols, int rows)
    {
        if (_sessions.TryGetValue(sessionId, out var session))
            session.Resize(cols, rows);
    }

    public void CloseSession(string sessionId)
    {
        if (_sessions.TryRemove(sessionId, out var session))
        {
            try { session.Dispose(); } catch { }
        }
        if (_logWriters.TryRemove(sessionId, out var writer))
        {
            try { lock (writer) { writer.Flush(); writer.Dispose(); } } catch { }
        }
    }

    public static string[] ListSerialPorts()
    {
        try { return SerialPort.GetPortNames().OrderBy(p => p).ToArray(); }
        catch { return Array.Empty<string>(); }
    }

    public void Dispose()
    {
        foreach (var kv in _sessions)
        {
            try { kv.Value.Dispose(); } catch { }
        }
        _sessions.Clear();
        foreach (var kv in _logWriters)
        {
            try { lock (kv.Value) { kv.Value.Flush(); kv.Value.Dispose(); } } catch { }
        }
        _logWriters.Clear();
    }
}
