using System.Collections.Concurrent;
using AuraTerm.Models;
using AuraTerm.Sessions;
using Renci.SshNet;

namespace AuraTerm.Services;

public class SshTunnelService : IDisposable
{
    private sealed class ActiveTunnelHandle
    {
        public required string TunnelId { get; init; }
        public SshClient? JumpClient { get; set; }
        public ForwardedPortLocal? JumpForward { get; set; }
        public required SshClient Client { get; init; }
        public required ForwardedPort Port { get; init; }
        public string Summary { get; init; } = string.Empty;
        public DateTime StartedAtUtc { get; init; } = DateTime.UtcNow;
    }

    private readonly PortableStorageService _storage;
    private readonly CredentialResolverService _resolver;
    private readonly ConcurrentDictionary<string, ActiveTunnelHandle> _active = new();
    private readonly ConcurrentDictionary<string, string> _lastErrors = new();

    public event Action<string, bool, string>? TunnelStatusChanged;

    public SshTunnelService(PortableStorageService storage, CredentialResolverService resolver)
    {
        _storage = storage;
        _resolver = resolver;
    }

    public Dictionary<string, object> GetStatuses()
    {
        var map = new Dictionary<string, object>();
        foreach (var t in _storage.Data.Tunnels)
        {
            if (_active.TryGetValue(t.Id, out var h) && h.Client.IsConnected && h.Port.IsStarted)
            {
                map[t.Id] = new
                {
                    running = true,
                    message = h.Summary,
                    startedAtUtc = h.StartedAtUtc.ToString("HH:mm:ss")
                };
            }
            else
            {
                _lastErrors.TryGetValue(t.Id, out var err);
                map[t.Id] = new
                {
                    running = false,
                    message = string.IsNullOrEmpty(err) ? "Остановлен" : err
                };
            }
        }
        return map;
    }

    public async Task<object> StartTunnelAsync(string tunnelId)
    {
        var rule = _storage.Data.Tunnels.FirstOrDefault(t => t.Id == tunnelId)
            ?? throw new InvalidOperationException("Туннель не найден.");

        StopTunnel(tunnelId);
        _lastErrors.TryRemove(tunnelId, out _);

        var bm = _storage.Data.Bookmarks.FirstOrDefault(b => b.Id == rule.SshBookmarkId);
        if (bm == null || bm.Protocol != ProtocolType.Ssh)
            throw new InvalidOperationException("Выберите существующую SSH-закладку для этого туннеля.");

        var creds = _resolver.Resolve(new ConnectRequest
        {
            BookmarkId = bm.Id,
            Protocol = ProtocolType.Ssh,
            Host = bm.Host,
            Port = bm.Port > 0 ? bm.Port : 22
        });
        if (string.IsNullOrWhiteSpace(creds.Username))
            throw new InvalidOperationException($"У SSH-закладки «{bm.Name}» не указан логин.");

        int keepAliveSec = _storage.Data.Settings.EnableKeepAlive
            ? (_storage.Data.Settings.KeepAliveIntervalSec > 0 ? _storage.Data.Settings.KeepAliveIntervalSec : 60)
            : 0;

        SshClient? jumpClient = null;
        ForwardedPortLocal? jumpForward = null;
        SshClient? client = null;
        ForwardedPort? port = null;

        try
        {
            string targetHost = bm.Host;
            int targetPort = bm.Port > 0 ? bm.Port : 22;

            // Support Jump Host on the tunnel's SSH bookmark as well!
            if (!string.IsNullOrWhiteSpace(bm.JumpHostBookmarkId) && bm.JumpHostBookmarkId != bm.Id)
            {
                var jbm = _storage.Data.Bookmarks.FirstOrDefault(b => b.Id == bm.JumpHostBookmarkId && b.Protocol == ProtocolType.Ssh);
                if (jbm != null)
                {
                    var jCreds = _resolver.Resolve(new ConnectRequest
                    {
                        BookmarkId = jbm.Id,
                        Protocol = ProtocolType.Ssh,
                        Host = jbm.Host,
                        Port = jbm.Port > 0 ? jbm.Port : 22
                    });
                    if (string.IsNullOrWhiteSpace(jCreds.Username))
                        throw new InvalidOperationException($"У Jump Host «{jbm.Name}» не указан логин.");

                    var jConn = SshTerminalSession.BuildConnectionInfo(jbm.Host, jbm.Port > 0 ? jbm.Port : 22, jCreds);
                    jumpClient = new SshClient(jConn)
                    {
                        KeepAliveInterval = keepAliveSec > 0 ? TimeSpan.FromSeconds(keepAliveSec) : TimeSpan.FromMilliseconds(-1)
                    };
                    jumpClient.HostKeyReceived += (_, e) => { e.CanTrust = true; };
                    await Task.Run(() => jumpClient.Connect());

                    jumpForward = new ForwardedPortLocal("127.0.0.1", 0, bm.Host, (uint)targetPort);
                    jumpClient.AddForwardedPort(jumpForward);
                    jumpForward.Start();

                    targetHost = "127.0.0.1";
                    targetPort = (int)jumpForward.BoundPort;
                }
            }

            var connInfo = SshTerminalSession.BuildConnectionInfo(targetHost, targetPort, creds);
            client = new SshClient(connInfo)
            {
                KeepAliveInterval = keepAliveSec > 0 ? TimeSpan.FromSeconds(keepAliveSec) : TimeSpan.FromMilliseconds(-1)
            };
            client.HostKeyReceived += (_, e) => { e.CanTrust = true; };
            await Task.Run(() => client.Connect());

            string bindHost = string.IsNullOrWhiteSpace(rule.BindHost) ? "127.0.0.1" : rule.BindHost.Trim();
            string remoteHost = string.IsNullOrWhiteSpace(rule.RemoteHost) ? "127.0.0.1" : rule.RemoteHost.Trim();
            string mode = (rule.Type ?? "Local").Trim();
            string summary;

            if (mode.Equals("Dynamic", StringComparison.OrdinalIgnoreCase))
            {
                var dyn = new ForwardedPortDynamic(bindHost, (uint)Math.Clamp(rule.LocalPort, 1, 65535));
                port = dyn;
                summary = $"SOCKS5 {bindHost}:{rule.LocalPort} → {bm.Name}";
            }
            else if (mode.Equals("Remote", StringComparison.OrdinalIgnoreCase))
            {
                var rem = new ForwardedPortRemote(bindHost, (uint)Math.Clamp(rule.RemotePort, 1, 65535), remoteHost, (uint)Math.Clamp(rule.LocalPort, 1, 65535));
                port = rem;
                summary = $"Remote {bm.Host}:{rule.RemotePort} → {remoteHost}:{rule.LocalPort}";
            }
            else
            {
                var loc = new ForwardedPortLocal(bindHost, (uint)Math.Clamp(rule.LocalPort, 1, 65535), remoteHost, (uint)Math.Clamp(rule.RemotePort, 1, 65535));
                port = loc;
                summary = $"Local {bindHost}:{rule.LocalPort} → {remoteHost}:{rule.RemotePort}";
            }

            client.AddForwardedPort(port);
            port.Exception += (_, e) =>
            {
                _lastErrors[tunnelId] = $"Ошибка порта: {e.Exception.Message}";
            };
            client.ErrorOccurred += (_, e) =>
            {
                _lastErrors[tunnelId] = $"Разрыв SSH: {e.Exception.Message}";
                StopTunnel(tunnelId, keepError: true);
            };

            await Task.Run(() => port.Start());

            var handle = new ActiveTunnelHandle
            {
                TunnelId = tunnelId,
                JumpClient = jumpClient,
                JumpForward = jumpForward,
                Client = client,
                Port = port,
                Summary = summary
            };
            _active[tunnelId] = handle;
            TunnelStatusChanged?.Invoke(tunnelId, true, summary);
            return new { started = true, tunnelId, summary, statuses = GetStatuses() };
        }
        catch (Exception ex)
        {
            try { port?.Stop(); port?.Dispose(); } catch { }
            try { client?.Disconnect(); client?.Dispose(); } catch { }
            try { jumpForward?.Stop(); jumpForward?.Dispose(); } catch { }
            try { jumpClient?.Disconnect(); jumpClient?.Dispose(); } catch { }
            _lastErrors[tunnelId] = ex.Message;
            TunnelStatusChanged?.Invoke(tunnelId, false, ex.Message);
            throw;
        }
    }

    public void StopTunnel(string tunnelId, bool keepError = false)
    {
        if (!keepError)
            _lastErrors.TryRemove(tunnelId, out _);

        if (_active.TryRemove(tunnelId, out var h))
        {
            try { h.Port.Stop(); } catch { }
            try { h.Port.Dispose(); } catch { }
            try { h.Client.Disconnect(); } catch { }
            try { h.Client.Dispose(); } catch { }
            try { h.JumpForward?.Stop(); } catch { }
            try { h.JumpForward?.Dispose(); } catch { }
            try { h.JumpClient?.Disconnect(); } catch { }
            try { h.JumpClient?.Dispose(); } catch { }
            _lastErrors.TryGetValue(tunnelId, out var err);
            TunnelStatusChanged?.Invoke(tunnelId, false, string.IsNullOrEmpty(err) ? "Остановлен" : err);
        }
    }

    public void AutoStartForBookmark(string bookmarkId)
    {
        if (string.IsNullOrWhiteSpace(bookmarkId)) return;
        var rules = _storage.Data.Tunnels
            .Where(t => t.AutoStartWithBookmark && string.Equals(t.SshBookmarkId, bookmarkId, StringComparison.OrdinalIgnoreCase))
            .ToList();
        foreach (var r in rules)
        {
            if (!_active.ContainsKey(r.Id))
            {
                _ = Task.Run(async () =>
                {
                    try { await StartTunnelAsync(r.Id); } catch { }
                });
            }
        }
    }

    public void Dispose()
    {
        foreach (var id in _active.Keys.ToList())
        {
            StopTunnel(id);
        }
    }
}
