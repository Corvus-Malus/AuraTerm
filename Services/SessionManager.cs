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
    public event Action<ITerminalSession, List<MacroStep>, int, string>? SessionInlinePostLoginMacroRequested;

    public SessionManager(PortableStorageService storage, CredentialResolverService resolver)
    {
        _storage = storage;
        _resolver = resolver;
        _ = Task.Run(CleanupOldLogs);
    }

    public string GetLogsDirectory()
    {
        var custom = (_storage.Data.Settings.CustomLogsDirectory ?? string.Empty).Trim();
        if (!string.IsNullOrEmpty(custom))
            return custom;
        return Path.Combine(_storage.DataDirectory, "logs");
    }

    public void CleanupOldLogs()
    {
        try
        {
            var logsDir = GetLogsDirectory();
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
            var logsDir = GetLogsDirectory();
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
            var logsDir = GetLogsDirectory();
            if (!Directory.Exists(logsDir)) return 0;
            foreach (var f in new DirectoryInfo(logsDir).GetFiles("*.log"))
            {
                try { f.Delete(); deleted++; } catch { /* skip active open session log */ }
            }
        }
        catch { }
        return deleted;
    }

    public bool DeleteSingleLog(string fileName)
    {
        var safeName = Path.GetFileName(fileName ?? string.Empty);
        if (string.IsNullOrWhiteSpace(safeName) || !safeName.EndsWith(".log", StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Некорректное имя файла лога.");
        var fullPath = Path.Combine(GetLogsDirectory(), safeName);
        if (!File.Exists(fullPath)) return false;
        File.Delete(fullPath);
        return true;
    }

    public object SearchSessionLogs(string query, bool useRegex, string? fileFilter, int maxMatches = 200)
    {
        var logsDir = GetLogsDirectory();
        if (!Directory.Exists(logsDir))
            return new { files = Array.Empty<object>(), matches = Array.Empty<object>(), totalFiles = 0, truncated = false };

        var allFiles = new DirectoryInfo(logsDir)
            .GetFiles("*.log")
            .OrderByDescending(f => f.LastWriteTimeUtc)
            .ToList();

        var fileList = allFiles
            .Where(f => string.IsNullOrWhiteSpace(fileFilter) || f.Name.Contains(fileFilter, StringComparison.OrdinalIgnoreCase))
            .Take(100)
            .Select(f => new
            {
                fileName = f.Name,
                sizeBytes = f.Length,
                modifiedUtc = f.LastWriteTimeUtc.ToString("yyyy-MM-dd HH:mm:ss")
            })
            .ToList();

        query = (query ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(query))
        {
            return new { files = fileList, matches = Array.Empty<object>(), totalFiles = allFiles.Count, truncated = false };
        }

        Regex? rx = null;
        if (useRegex)
        {
            rx = new Regex(query, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(250));
        }

        var matches = new List<object>();
        int matchedFileCount = 0;
        bool truncated = false;
        int cap = Math.Clamp(maxMatches, 20, 500);

        foreach (var file in allFiles)
        {
            if (!string.IsNullOrWhiteSpace(fileFilter) && !file.Name.Contains(fileFilter, StringComparison.OrdinalIgnoreCase))
                continue;

            bool fileHadMatch = false;
            try
            {
                using var fs = new FileStream(file.FullName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
                using var sr = new StreamReader(fs, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
                int lineNo = 0;
                string? rawLine;
                while ((rawLine = sr.ReadLine()) != null)
                {
                    lineNo++;
                    var clean = AnsiRegex.Replace(rawLine, string.Empty);
                    bool isMatch = rx != null
                        ? rx.IsMatch(clean)
                        : clean.Contains(query, StringComparison.OrdinalIgnoreCase);

                    if (isMatch)
                    {
                        if (!fileHadMatch)
                        {
                            fileHadMatch = true;
                            matchedFileCount++;
                        }
                        string snippet = clean.Length > 320 ? clean[..320] + "…" : clean;
                        matches.Add(new
                        {
                            fileName = file.Name,
                            lineNumber = lineNo,
                            line = snippet,
                            modifiedUtc = file.LastWriteTimeUtc.ToString("yyyy-MM-dd HH:mm:ss")
                        });
                        if (matches.Count >= cap)
                        {
                            truncated = true;
                            break;
                        }
                    }
                }
            }
            catch { /* skip unreadable file */ }

            if (truncated) break;
        }

        return new
        {
            files = fileList,
            matches,
            totalFiles = allFiles.Count,
            matchedFileCount,
            truncated
        };
    }

    public object ReadSessionLog(string fileName, int aroundLine = 0, int maxLines = 220)
    {
        var safeName = Path.GetFileName(fileName ?? string.Empty);
        if (string.IsNullOrWhiteSpace(safeName) || !safeName.EndsWith(".log", StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Некорректное имя файла лога.");

        var fullPath = Path.Combine(GetLogsDirectory(), safeName);
        if (!File.Exists(fullPath))
            throw new FileNotFoundException("Файл лога не найден.");

        var lines = new List<string>();
        using (var fs = new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var sr = new StreamReader(fs, Encoding.UTF8, detectEncodingFromByteOrderMarks: true))
        {
            string? line;
            while ((line = sr.ReadLine()) != null)
            {
                lines.Add(AnsiRegex.Replace(line, string.Empty));
            }
        }

        int totalLines = lines.Count;
        int window = Math.Clamp(maxLines, 40, 600);
        int startIdx;
        if (aroundLine > 0)
        {
            startIdx = Math.Max(0, aroundLine - 1 - window / 2);
        }
        else
        {
            startIdx = Math.Max(0, totalLines - window);
        }
        int endIdx = Math.Min(totalLines, startIdx + window);
        if (endIdx - startIdx < window && startIdx > 0)
        {
            startIdx = Math.Max(0, endIdx - window);
        }

        var slice = new List<object>(endIdx - startIdx);
        for (int i = startIdx; i < endIdx; i++)
        {
            slice.Add(new { n = i + 1, text = lines[i] });
        }

        var fi = new FileInfo(fullPath);
        return new
        {
            fileName = safeName,
            totalLines,
            sizeBytes = fi.Length,
            modifiedUtc = fi.LastWriteTimeUtc.ToString("yyyy-MM-dd HH:mm:ss"),
            startLine = startIdx + 1,
            endLine = endIdx,
            lines = slice
        };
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
        Bookmark? matchedBookmark = null;
        if (!string.IsNullOrEmpty(request.BookmarkId))
        {
            matchedBookmark = _storage.Data.Bookmarks.FirstOrDefault(b => b.Id == request.BookmarkId);
            if (matchedBookmark != null)
            {
                request.Protocol = matchedBookmark.Protocol;
                request.Host = matchedBookmark.Host;
                request.Port = matchedBookmark.Port;
                if (string.IsNullOrWhiteSpace(request.JumpHostBookmarkId))
                    request.JumpHostBookmarkId = matchedBookmark.JumpHostBookmarkId;
                if (string.IsNullOrWhiteSpace(request.ShellCommand) && !string.IsNullOrWhiteSpace(matchedBookmark.ShellCommand))
                    request.ShellCommand = matchedBookmark.ShellCommand;
                if (string.IsNullOrWhiteSpace(request.WorkingDirectory) && !string.IsNullOrWhiteSpace(matchedBookmark.WorkingDirectory))
                    request.WorkingDirectory = matchedBookmark.WorkingDirectory;
                if (string.IsNullOrWhiteSpace(request.StartupCommands) && !string.IsNullOrWhiteSpace(matchedBookmark.StartupCommands))
                    request.StartupCommands = matchedBookmark.StartupCommands;
                if ((request.InlinePostLoginMacroSteps == null || request.InlinePostLoginMacroSteps.Count == 0) &&
                    matchedBookmark.PostLoginMacroId == "__inline__" &&
                    matchedBookmark.InlinePostLoginMacroSteps is { Count: > 0 })
                    request.InlinePostLoginMacroSteps = matchedBookmark.InlinePostLoginMacroSteps;
                if (matchedBookmark.PostLoginMacroDelayMs > 0)
                    request.StartupCommandsDelayMs = matchedBookmark.PostLoginMacroDelayMs;
                request.SerialBaudRate = matchedBookmark.SerialBaudRate;
                request.SerialDataBits = matchedBookmark.SerialDataBits;
                request.SerialParity = matchedBookmark.SerialParity;
                request.SerialStopBits = matchedBookmark.SerialStopBits;
            }
        }

        if (request.Protocol == ProtocolType.Local && string.IsNullOrWhiteSpace(request.ShellCommand))
        {
            request.ShellCommand = _storage.Data.Settings.DefaultShell;
        }

        var creds = request.Protocol is ProtocolType.Ssh or ProtocolType.Telnet
            ? _resolver.Resolve(request)
            : new ResolvedCredentials
            {
                Source = "None",
                PostLoginMacroId = matchedBookmark?.PostLoginMacroId ?? string.Empty,
                PostLoginMacroDelayMs = matchedBookmark?.PostLoginMacroDelayMs > 0 ? matchedBookmark.PostLoginMacroDelayMs : 700
            };

        JumpHostConfig? jumpHost = null;
        if (request.Protocol == ProtocolType.Ssh &&
            !string.IsNullOrWhiteSpace(request.JumpHostBookmarkId) &&
            !string.Equals(request.JumpHostBookmarkId, request.BookmarkId, StringComparison.OrdinalIgnoreCase))
        {
            var jbm = _storage.Data.Bookmarks.FirstOrDefault(b =>
                b.Id == request.JumpHostBookmarkId && b.Protocol == ProtocolType.Ssh);
            if (jbm != null)
            {
                int jPort = jbm.Port > 0 ? jbm.Port : 22;
                var jCreds = _resolver.Resolve(new ConnectRequest
                {
                    BookmarkId = jbm.Id,
                    Protocol = ProtocolType.Ssh,
                    Host = jbm.Host,
                    Port = jPort
                });
                jumpHost = new JumpHostConfig(
                    string.IsNullOrWhiteSpace(jbm.Name) ? jbm.Host : jbm.Name,
                    jbm.Host,
                    jPort,
                    jCreds);
            }
        }

        int keepAliveSec = _storage.Data.Settings.EnableKeepAlive
            ? (_storage.Data.Settings.KeepAliveIntervalSec > 0 ? _storage.Data.Settings.KeepAliveIntervalSec : 60)
            : 0;

        ITerminalSession session = request.Protocol switch
        {
            ProtocolType.Ssh => new SshTerminalSession(sessionId, request, creds, keepAliveSec, jumpHost),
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
                var logsDir = GetLogsDirectory();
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

        string startupCmds = (request.StartupCommands ?? string.Empty).Trim();
        int startupDelayMs = request.StartupCommandsDelayMs > 0
            ? request.StartupCommandsDelayMs
            : (creds.PostLoginMacroDelayMs > 0 ? creds.PostLoginMacroDelayMs : 700);

        if (!string.IsNullOrWhiteSpace(startupCmds))
        {
            void RunStartupCommands()
            {
                _ = Task.Run(async () =>
                {
                    await Task.Delay(startupDelayMs);
                    var lines = startupCmds.Replace("\r\n", "\n").Replace('\r', '\n').Split('\n');
                    foreach (var rawLine in lines)
                    {
                        if (!session.IsConnected) break;
                        var line = rawLine.TrimEnd();
                        if (string.IsNullOrWhiteSpace(line)) continue;
                        await session.SendAsync(line + "\r");
                        await Task.Delay(140);
                    }
                });
            }

            if (request.Protocol is ProtocolType.Serial or ProtocolType.RawTcp)
            {
                int fired = 0;
                session.StatusChanged += (st, _) =>
                {
                    if (st == "connected" && Interlocked.Exchange(ref fired, 1) == 0)
                        RunStartupCommands();
                };
            }
            else
            {
                session.AutoLoginCompleted += RunStartupCommands;
            }
        }

        if (request.InlinePostLoginMacroSteps is { Count: > 0 } inlineSteps)
        {
            int delayMs = request.StartupCommandsDelayMs > 0
                ? request.StartupCommandsDelayMs
                : (creds.PostLoginMacroDelayMs > 0 ? creds.PostLoginMacroDelayMs : 700);
            string label = matchedBookmark?.Name ?? session.DisplayTitle;
            if (request.Protocol is ProtocolType.Serial or ProtocolType.RawTcp)
            {
                int fired = 0;
                session.StatusChanged += (st, _) =>
                {
                    if (st == "connected" && Interlocked.Exchange(ref fired, 1) == 0)
                        SessionInlinePostLoginMacroRequested?.Invoke(session, inlineSteps, delayMs, label);
                };
            }
            else
            {
                session.AutoLoginCompleted += () =>
                    SessionInlinePostLoginMacroRequested?.Invoke(session, inlineSteps, delayMs, label);
            }
        }
        else if (!string.IsNullOrWhiteSpace(creds.PostLoginMacroId) && creds.PostLoginMacroId != "__inline__")
        {
            string macroId = creds.PostLoginMacroId;
            int delayMs = creds.PostLoginMacroDelayMs > 0 ? creds.PostLoginMacroDelayMs : 700;
            if (request.Protocol is ProtocolType.Serial or ProtocolType.RawTcp)
            {
                int fired = 0;
                session.StatusChanged += (st, _) =>
                {
                    if (st == "connected" && Interlocked.Exchange(ref fired, 1) == 0)
                        SessionPostLoginMacroRequested?.Invoke(session, macroId, delayMs);
                };
            }
            else
            {
                session.AutoLoginCompleted += () =>
                    SessionPostLoginMacroRequested?.Invoke(session, macroId, delayMs);
            }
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
