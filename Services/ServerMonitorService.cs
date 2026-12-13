using System.Collections.Concurrent;
using System.Globalization;
using AuraTerm.Sessions;

namespace AuraTerm.Services;

public class ServerMetricsSnapshot
{
    public bool Supported { get; set; }
    public string Hostname { get; set; } = string.Empty;
    public double CpuPercent { get; set; }
    public double RamPercent { get; set; }
    public long RamUsedMb { get; set; }
    public long RamTotalMb { get; set; }
    public double RxKbps { get; set; }
    public double TxKbps { get; set; }
    public string LoadAvg { get; set; } = string.Empty;
    public string Uptime { get; set; } = string.Empty;
    public int DiskPercent { get; set; } = -1;
}

/// <summary>
/// Ultra-lightweight Linux/OpenWrt/Router telemetry collector.
/// Reads only in-memory /proc virtual files in a single tiny SSH command (~1-2ms, <0.1% CPU),
/// avoiding heavy tools like top/ps and caching disk usage to avoid flash wear on routers.
/// </summary>
public class ServerMonitorService
{
    private sealed class PrevSample
    {
        public ulong TotalCpu;
        public ulong IdleCpu;
        public ulong RxBytes;
        public ulong TxBytes;
        public DateTime TimestampUtc;
        public int CachedDiskPercent = -1;
        public string CachedHostname = "";
        public DateTime DiskCheckedUtc = DateTime.MinValue;
    }

    private readonly SessionManager _sessions;
    private readonly ConcurrentDictionary<string, PrevSample> _prev = new();

    public ServerMonitorService(SessionManager sessions)
    {
        _sessions = sessions;
    }

    public void ClearSession(string sessionId) => _prev.TryRemove(sessionId, out _);

    public async Task<ServerMetricsSnapshot> SampleAsync(string sessionId)
    {
        var sshSession = _sessions.GetSession(sessionId) as SshTerminalSession;
        if (sshSession == null || !sshSession.IsConnected || sshSession.ActiveClient == null)
            return new ServerMetricsSnapshot { Supported = false };

        var client = sshSession.ActiveClient;
        var prev = _prev.GetOrAdd(sessionId, _ => new PrevSample());
        bool checkDisk = (DateTime.UtcNow - prev.DiskCheckedUtc).TotalSeconds >= 60;

        // Single ultra-lightweight kernel /proc read (compatible with both full Linux & BusyBox/OpenWrt)
        string cmdText =
            "echo '---STAT---'; head -n 1 /proc/stat 2>/dev/null; " +
            "echo '---MEM---'; head -n 6 /proc/meminfo 2>/dev/null; " +
            "echo '---LOAD---'; cat /proc/loadavg 2>/dev/null; " +
            "echo '---UP---'; cat /proc/uptime 2>/dev/null; " +
            "echo '---NET---'; cat /proc/net/dev 2>/dev/null" +
            (string.IsNullOrEmpty(prev.CachedHostname) ? "; echo '---HOST---'; cat /proc/sys/kernel/hostname 2>/dev/null || hostname 2>/dev/null" : "") +
            (checkDisk ? "; echo '---DISK---'; df -k / 2>/dev/null | tail -n 1" : "");

        string raw = await Task.Run(() =>
        {
            using var cmd = client.CreateCommand(cmdText);
            cmd.CommandTimeout = TimeSpan.FromSeconds(5);
            return cmd.Execute();
        });

        if (string.IsNullOrWhiteSpace(raw) || !raw.Contains("---STAT---"))
            return new ServerMetricsSnapshot { Supported = false };

        var snap = new ServerMetricsSnapshot { Supported = true };
        var now = DateTime.UtcNow;

        string section = "";
        ulong memTotalKb = 0, memAvailKb = 0, memFreeKb = 0, memBuffersKb = 0, memCachedKb = 0;
        ulong rxTotal = 0, txTotal = 0;

        foreach (var rawLine in raw.Split('\n'))
        {
            var line = rawLine.Trim();
            if (string.IsNullOrEmpty(line)) continue;
            if (line.StartsWith("---")) { section = line; continue; }

            switch (section)
            {
                case "---STAT---":
                    if (line.StartsWith("cpu "))
                    {
                        var parts = line.Split(' ', StringSplitOptions.RemoveEmptyEntries);
                        ulong total = 0, idle = 0;
                        for (int i = 1; i < parts.Length; i++)
                        {
                            if (ulong.TryParse(parts[i], out ulong v))
                            {
                                total += v;
                                if (i == 4 || i == 5) idle += v; // idle + iowait
                            }
                        }

                        if (prev.TotalCpu > 0 && total > prev.TotalCpu)
                        {
                            ulong dt = total - prev.TotalCpu;
                            ulong di = idle >= prev.IdleCpu ? idle - prev.IdleCpu : 0;
                            snap.CpuPercent = Math.Round(Math.Clamp((1.0 - (double)di / dt) * 100.0, 0, 100), 1);
                        }
                        prev.TotalCpu = total;
                        prev.IdleCpu = idle;
                    }
                    break;

                case "---MEM---":
                    {
                        var parts = line.Split(' ', StringSplitOptions.RemoveEmptyEntries);
                        if (parts.Length >= 2 && ulong.TryParse(parts[1], out ulong kb))
                        {
                            if (parts[0].StartsWith("MemTotal:")) memTotalKb = kb;
                            else if (parts[0].StartsWith("MemAvailable:")) memAvailKb = kb;
                            else if (parts[0].StartsWith("MemFree:")) memFreeKb = kb;
                            else if (parts[0].StartsWith("Buffers:")) memBuffersKb = kb;
                            else if (parts[0].StartsWith("Cached:")) memCachedKb = kb;
                        }
                    }
                    break;

                case "---LOAD---":
                    {
                        var parts = line.Split(' ', StringSplitOptions.RemoveEmptyEntries);
                        if (parts.Length >= 3)
                            snap.LoadAvg = $"{parts[0]} {parts[1]} {parts[2]}";
                    }
                    break;

                case "---UP---":
                    {
                        var parts = line.Split(' ', StringSplitOptions.RemoveEmptyEntries);
                        if (parts.Length >= 1 && double.TryParse(parts[0], CultureInfo.InvariantCulture, out double secs))
                            snap.Uptime = FormatUptime(TimeSpan.FromSeconds(secs));
                    }
                    break;

                case "---NET---":
                    {
                        int colon = line.IndexOf(':');
                        if (colon > 0)
                        {
                            var iface = line[..colon].Trim();
                            if (iface == "lo") continue;
                            var nums = line[(colon + 1)..].Split(' ', StringSplitOptions.RemoveEmptyEntries);
                            if (nums.Length >= 9 &&
                                ulong.TryParse(nums[0], out ulong rx) &&
                                ulong.TryParse(nums[8], out ulong tx))
                            {
                                rxTotal += rx;
                                txTotal += tx;
                            }
                        }
                    }
                    break;

                case "---HOST---":
                    if (string.IsNullOrEmpty(prev.CachedHostname))
                        prev.CachedHostname = line;
                    break;

                case "---DISK---":
                    {
                        var parts = line.Split(' ', StringSplitOptions.RemoveEmptyEntries);
                        foreach (var p in parts)
                        {
                            if (p.EndsWith('%') && int.TryParse(p.TrimEnd('%'), out int pct))
                            {
                                prev.CachedDiskPercent = pct;
                                prev.DiskCheckedUtc = now;
                                break;
                            }
                        }
                    }
                    break;
            }
        }

        if (memTotalKb > 0)
        {
            ulong freeEff = memAvailKb > 0 ? memAvailKb : (memFreeKb + memBuffersKb + memCachedKb);
            ulong usedKb = memTotalKb > freeEff ? memTotalKb - freeEff : 0;
            snap.RamTotalMb = (long)(memTotalKb / 1024);
            snap.RamUsedMb = (long)(usedKb / 1024);
            snap.RamPercent = Math.Round((double)usedKb / memTotalKb * 100.0, 1);
        }

        double elapsed = (now - prev.TimestampUtc).TotalSeconds;
        if (prev.TimestampUtc != DateTime.MinValue && elapsed >= 0.5)
        {
            if (rxTotal >= prev.RxBytes)
                snap.RxKbps = Math.Round((rxTotal - prev.RxBytes) / 1024.0 / elapsed, 1);
            if (txTotal >= prev.TxBytes)
                snap.TxKbps = Math.Round((txTotal - prev.TxBytes) / 1024.0 / elapsed, 1);
        }

        prev.RxBytes = rxTotal;
        prev.TxBytes = txTotal;
        prev.TimestampUtc = now;
        snap.Hostname = prev.CachedHostname;
        snap.DiskPercent = prev.CachedDiskPercent;

        return snap;
    }

    private static string FormatUptime(TimeSpan ts)
    {
        if (ts.TotalDays >= 1) return $"{(int)ts.TotalDays}д {ts.Hours}ч {ts.Minutes}м";
        if (ts.TotalHours >= 1) return $"{ts.Hours}ч {ts.Minutes}м";
        return $"{ts.Minutes}м {ts.Seconds}с";
    }
}
