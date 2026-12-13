using System.Collections.Concurrent;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using AuraTerm.Sessions;
using Renci.SshNet;
using Renci.SshNet.Sftp;

namespace AuraTerm.Services;

public class RemoteFileEntry
{
    public string Name { get; set; } = string.Empty;
    public string FullPath { get; set; } = string.Empty;
    public bool IsDirectory { get; set; }
    public long Size { get; set; }
    public string Modified { get; set; } = string.Empty;
    public string Permissions { get; set; } = string.Empty;
}

public class RemoteListResult
{
    public string Path { get; set; } = "/";
    public string Mode { get; set; } = "SFTP"; // SFTP or SCP/Shell
    public List<RemoteFileEntry> Entries { get; set; } = new();
}

/// <summary>
/// Graphical SFTP file browser backend attached to active SSH sessions.
/// Uses native SSH.NET SftpClient first, with automatic fallback to SSH Shell + SCP
/// for lightweight routers (OpenWrt, BusyBox, Dropbear) that lack sftp-server.
/// </summary>
public class SftpBrowserService : IDisposable
{
    private sealed class SftpHandle : IDisposable
    {
        public SftpClient? Sftp { get; set; }
        public ScpClient? Scp { get; set; }
        public SshClient? Ssh { get; set; }
        public bool FallbackShellMode { get; set; }
        public SemaphoreSlim Gate { get; } = new(1, 1);

        public void Dispose()
        {
            try { Sftp?.Disconnect(); Sftp?.Dispose(); } catch { }
            try { Scp?.Disconnect(); Scp?.Dispose(); } catch { }
            Gate.Dispose();
        }
    }

    private readonly SessionManager _sessions;
    private readonly ConcurrentDictionary<string, SftpHandle> _handles = new();

    public SftpBrowserService(SessionManager sessions)
    {
        _sessions = sessions;
    }

    public void CloseForSession(string sessionId)
    {
        if (_handles.TryRemove(sessionId, out var h))
        {
            h.Dispose();
        }
    }

    private async Task<SftpHandle> GetOrConnectHandleAsync(string sessionId)
    {
        var session = _sessions.GetSession(sessionId) as SshTerminalSession
            ?? throw new InvalidOperationException("Файловый браузер доступен только для активной SSH-сессии.");

        if (!session.IsConnected || session.ActiveConnectionInfo == null || session.ActiveClient == null)
            throw new InvalidOperationException("SSH-сессия ещё не подключена.");

        var handle = _handles.GetOrAdd(sessionId, _ => new SftpHandle());

        await handle.Gate.WaitAsync();
        try
        {
            handle.Ssh = session.ActiveClient;

            if (!handle.FallbackShellMode && handle.Sftp != null && handle.Sftp.IsConnected)
                return handle;

            if (handle.FallbackShellMode && handle.Ssh.IsConnected)
                return handle;

            // Try native SFTP first
            try
            {
                handle.Sftp?.Dispose();
                var sftp = new SftpClient(session.ActiveConnectionInfo)
                {
                    OperationTimeout = TimeSpan.FromSeconds(15)
                };
                sftp.HostKeyReceived += (_, e) => e.CanTrust = true;
                await Task.Run(() => sftp.Connect());
                handle.Sftp = sftp;
                handle.FallbackShellMode = false;
                return handle;
            }
            catch
            {
                // Router likely has Dropbear/BusyBox without sftp-server -> fallback to Shell + SCP!
                handle.Sftp = null;
                handle.FallbackShellMode = true;
                return handle;
            }
        }
        finally
        {
            handle.Gate.Release();
        }
    }

    public async Task<RemoteListResult> ListDirectoryAsync(string sessionId, string? path)
    {
        var handle = await GetOrConnectHandleAsync(sessionId);
        await handle.Gate.WaitAsync();
        try
        {
            if (!handle.FallbackShellMode && handle.Sftp != null && handle.Sftp.IsConnected)
            {
                string target = string.IsNullOrWhiteSpace(path) ? handle.Sftp.WorkingDirectory : NormalizeRemotePath(path);
                var raw = await Task.Run(() => handle.Sftp.ListDirectory(target).ToList());
                var entries = raw
                    .Where(f => f.Name != "." && f.Name != "..")
                    .Select(f => new RemoteFileEntry
                    {
                        Name = f.Name,
                        FullPath = f.FullName,
                        IsDirectory = f.IsDirectory || (f.IsSymbolicLink && TryIsSymlinkDir(handle.Sftp, f.FullName)),
                        Size = f.IsDirectory ? 0 : f.Length,
                        Modified = f.LastWriteTime.ToString("yyyy-MM-dd HH:mm"),
                        Permissions = FormatPermissions(f)
                    })
                    .OrderByDescending(e => e.IsDirectory)
                    .ThenBy(e => e.Name, StringComparer.OrdinalIgnoreCase)
                    .ToList();

                return new RemoteListResult { Path = EnsureTrailingSlash(target), Mode = "SFTP", Entries = entries };
            }

            // Fallback Shell mode (BusyBox/OpenWrt)
            var ssh = handle.Ssh ?? throw new InvalidOperationException("SSH отключён.");
            string dir = string.IsNullOrWhiteSpace(path)
                ? (await RunCmdAsync(ssh, "pwd")).Trim()
                : NormalizeRemotePath(path);
            if (string.IsNullOrWhiteSpace(dir)) dir = "/";

            var output = await RunCmdAsync(ssh, $"ls -la {ShellQuote(dir)} 2>/dev/null");
            var parsed = ParseLsOutput(dir, output);
            return new RemoteListResult { Path = EnsureTrailingSlash(dir), Mode = "SCP/Shell", Entries = parsed };
        }
        finally
        {
            handle.Gate.Release();
        }
    }

    public async Task DownloadFileAsync(string sessionId, string remotePath, string localPath)
    {
        var handle = await GetOrConnectHandleAsync(sessionId);
        await handle.Gate.WaitAsync();
        try
        {
            if (!handle.FallbackShellMode && handle.Sftp != null && handle.Sftp.IsConnected)
            {
                await Task.Run(() =>
                {
                    using var fs = File.Create(localPath);
                    handle.Sftp.DownloadFile(remotePath, fs);
                });
                return;
            }

            // Fallback SCP
            var session = (SshTerminalSession)_sessions.GetSession(sessionId)!;
            await Task.Run(() =>
            {
                using var scp = new ScpClient(session.ActiveConnectionInfo!);
                scp.HostKeyReceived += (_, e) => e.CanTrust = true;
                scp.Connect();
                using var fs = File.Create(localPath);
                scp.Download(remotePath, fs);
            });
        }
        finally
        {
            handle.Gate.Release();
        }
    }

    public async Task UploadFileAsync(string sessionId, string localPath, string remoteDir)
    {
        var handle = await GetOrConnectHandleAsync(sessionId);
        var fileName = Path.GetFileName(localPath);
        var remotePath = CombineRemote(remoteDir, fileName);

        await handle.Gate.WaitAsync();
        try
        {
            if (!handle.FallbackShellMode && handle.Sftp != null && handle.Sftp.IsConnected)
            {
                await Task.Run(() =>
                {
                    using var fs = File.OpenRead(localPath);
                    handle.Sftp.UploadFile(fs, remotePath, canOverride: true);
                });
                return;
            }

            // Fallback SCP
            var session = (SshTerminalSession)_sessions.GetSession(sessionId)!;
            await Task.Run(() =>
            {
                using var scp = new ScpClient(session.ActiveConnectionInfo!);
                scp.HostKeyReceived += (_, e) => e.CanTrust = true;
                scp.Connect();
                using var fs = File.OpenRead(localPath);
                scp.Upload(fs, remotePath);
            });
        }
        finally
        {
            handle.Gate.Release();
        }
    }

    public async Task CreateDirectoryAsync(string sessionId, string remotePath)
    {
        var handle = await GetOrConnectHandleAsync(sessionId);
        await handle.Gate.WaitAsync();
        try
        {
            if (!handle.FallbackShellMode && handle.Sftp != null && handle.Sftp.IsConnected)
                await Task.Run(() => handle.Sftp.CreateDirectory(remotePath));
            else
                await RunCmdAsync(handle.Ssh!, $"mkdir -p {ShellQuote(remotePath)}");
        }
        finally
        {
            handle.Gate.Release();
        }
    }

    public async Task RenameOrMoveAsync(string sessionId, string oldPath, string newPath)
    {
        var handle = await GetOrConnectHandleAsync(sessionId);
        await handle.Gate.WaitAsync();
        try
        {
            if (!handle.FallbackShellMode && handle.Sftp != null && handle.Sftp.IsConnected)
                await Task.Run(() => handle.Sftp.RenameFile(oldPath, newPath));
            else
                await RunCmdAsync(handle.Ssh!, $"mv {ShellQuote(oldPath)} {ShellQuote(newPath)}");
        }
        finally
        {
            handle.Gate.Release();
        }
    }

    public async Task DeleteAsync(string sessionId, string remotePath, bool isDirectory)
    {
        var handle = await GetOrConnectHandleAsync(sessionId);
        await handle.Gate.WaitAsync();
        try
        {
            if (!handle.FallbackShellMode && handle.Sftp != null && handle.Sftp.IsConnected)
            {
                await Task.Run(() =>
                {
                    if (isDirectory) DeleteDirectoryRecursive(handle.Sftp, remotePath);
                    else handle.Sftp.DeleteFile(remotePath);
                });
            }
            else
            {
                await RunCmdAsync(handle.Ssh!, $"rm -rf {ShellQuote(remotePath)}");
            }
        }
        finally
        {
            handle.Gate.Release();
        }
    }

    public async Task<string> ReadTextFileAsync(string sessionId, string remotePath)
    {
        var handle = await GetOrConnectHandleAsync(sessionId);
        await handle.Gate.WaitAsync();
        try
        {
            if (!handle.FallbackShellMode && handle.Sftp != null && handle.Sftp.IsConnected)
            {
                var attrs = await Task.Run(() => handle.Sftp.GetAttributes(remotePath));
                if (attrs.Size > 2 * 1024 * 1024)
                    throw new InvalidOperationException("Файл больше 2 МБ — используйте «Скачать» вместо встроенного редактора.");
                return await Task.Run(() => handle.Sftp.ReadAllText(remotePath, Encoding.UTF8));
            }
            else
            {
                return await RunCmdAsync(handle.Ssh!, $"cat {ShellQuote(remotePath)}");
            }
        }
        finally
        {
            handle.Gate.Release();
        }
    }

    public async Task WriteTextFileAsync(string sessionId, string remotePath, string content)
    {
        var handle = await GetOrConnectHandleAsync(sessionId);
        await handle.Gate.WaitAsync();
        try
        {
            if (!handle.FallbackShellMode && handle.Sftp != null && handle.Sftp.IsConnected)
            {
                await Task.Run(() => handle.Sftp.WriteAllText(remotePath, content, Encoding.UTF8));
            }
            else
            {
                var session = (SshTerminalSession)_sessions.GetSession(sessionId)!;
                await Task.Run(() =>
                {
                    using var scp = new ScpClient(session.ActiveConnectionInfo!);
                    scp.HostKeyReceived += (_, e) => e.CanTrust = true;
                    scp.Connect();
                    using var ms = new MemoryStream(Encoding.UTF8.GetBytes(content));
                    scp.Upload(ms, remotePath);
                });
            }
        }
        finally
        {
            handle.Gate.Release();
        }
    }

    public async Task ChmodAsync(string sessionId, string remotePath, string octalMode, bool recursive)
    {
        var cleanMode = new string(octalMode.Trim().Where(c => c >= '0' && c <= '7').ToArray());
        if (cleanMode.Length < 3 || cleanMode.Length > 4)
            throw new ArgumentException("Укажите корректный восьмеричный код прав (например, 755 или 644).");

        short modeVal = Convert.ToInt16(cleanMode, 8);
        var handle = await GetOrConnectHandleAsync(sessionId);
        await handle.Gate.WaitAsync();
        try
        {
            if (!recursive && !handle.FallbackShellMode && handle.Sftp != null && handle.Sftp.IsConnected)
            {
                await Task.Run(() => handle.Sftp.ChangePermissions(remotePath, modeVal));
                return;
            }

            if (handle.Ssh != null && handle.Ssh.IsConnected)
            {
                string flag = recursive ? "-R " : "";
                await RunCmdAsync(handle.Ssh, $"chmod {flag}{cleanMode} {ShellQuote(remotePath)}");
            }
            else if (handle.Sftp != null && handle.Sftp.IsConnected)
            {
                await Task.Run(() => handle.Sftp.ChangePermissions(remotePath, modeVal));
            }
        }
        finally
        {
            handle.Gate.Release();
        }
    }

    private static void DeleteDirectoryRecursive(SftpClient sftp, string dirPath)
    {
        foreach (var file in sftp.ListDirectory(dirPath))
        {
            if (file.Name == "." || file.Name == "..") continue;
            if (file.IsDirectory && !file.IsSymbolicLink)
                DeleteDirectoryRecursive(sftp, file.FullName);
            else
                sftp.DeleteFile(file.FullName);
        }
        sftp.DeleteDirectory(dirPath);
    }

    private static bool TryIsSymlinkDir(SftpClient sftp, string path)
    {
        try { return sftp.GetAttributes(path).IsDirectory; }
        catch { return false; }
    }

    private static string FormatPermissions(ISftpFile f)
    {
        var p = new char[10];
        p[0] = f.IsDirectory ? 'd' : f.IsSymbolicLink ? 'l' : '-';
        p[1] = f.OwnerCanRead ? 'r' : '-';
        p[2] = f.OwnerCanWrite ? 'w' : '-';
        p[3] = f.OwnerCanExecute ? 'x' : '-';
        p[4] = f.GroupCanRead ? 'r' : '-';
        p[5] = f.GroupCanWrite ? 'w' : '-';
        p[6] = f.GroupCanExecute ? 'x' : '-';
        p[7] = f.OthersCanRead ? 'r' : '-';
        p[8] = f.OthersCanWrite ? 'w' : '-';
        p[9] = f.OthersCanExecute ? 'x' : '-';
        return new string(p);
    }

    private static Task<string> RunCmdAsync(SshClient ssh, string command) =>
        Task.Run(() =>
        {
            using var cmd = ssh.CreateCommand(command);
            cmd.CommandTimeout = TimeSpan.FromSeconds(12);
            return cmd.Execute();
        });

    private static List<RemoteFileEntry> ParseLsOutput(string baseDir, string output)
    {
        var list = new List<RemoteFileEntry>();
        var rx = new Regex(@"^([dlcbps-][rwxstST-]{9})\s+\d+\s+\S+\s+\S+\s+(\d+)\s+(\w+\s+\d+\s+[\d:]+|\d{4}-\d{2}-\d{2}\s+[\d:]+)\s+(.+)$");
        foreach (var rawLine in output.Split('\n'))
        {
            var line = rawLine.TrimEnd('\r');
            var m = rx.Match(line);
            if (!m.Success) continue;
            string perms = m.Groups[1].Value;
            long.TryParse(m.Groups[2].Value, out long size);
            string date = m.Groups[3].Value;
            string name = m.Groups[4].Value;
            if (perms.StartsWith("l") && name.Contains(" -> "))
                name = name[..name.IndexOf(" -> ", StringComparison.Ordinal)];
            if (name is "." or "..") continue;

            bool isDir = perms.StartsWith("d") || perms.StartsWith("l");
            list.Add(new RemoteFileEntry
            {
                Name = name,
                FullPath = CombineRemote(baseDir, name),
                IsDirectory = isDir,
                Size = isDir ? 0 : size,
                Modified = date,
                Permissions = perms
            });
        }

        return list
            .OrderByDescending(e => e.IsDirectory)
            .ThenBy(e => e.Name, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    private static string NormalizeRemotePath(string p)
    {
        var s = p.Trim().Replace('\\', '/');
        if (string.IsNullOrEmpty(s)) return "/";
        if (s.Length > 1 && s.EndsWith('/')) s = s.TrimEnd('/');
        return s;
    }

    private static string EnsureTrailingSlash(string p)
    {
        if (string.IsNullOrEmpty(p) || p == "/") return "/";
        return p.EndsWith('/') ? p : p + "/";
    }

    private static string CombineRemote(string dir, string name)
    {
        var d = NormalizeRemotePath(dir);
        return d == "/" ? "/" + name : d + "/" + name;
    }

    private static string ShellQuote(string s) => "'" + s.Replace("'", "'\\''") + "'";

    public void Dispose()
    {
        foreach (var kv in _handles) kv.Value.Dispose();
        _handles.Clear();
    }
}
