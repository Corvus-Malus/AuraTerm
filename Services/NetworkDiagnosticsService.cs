using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;

namespace AuraTerm.Services;

/// <summary>
/// On-demand, zero-background-overhead Network Diagnostics suite:
/// Subnet Scanner (ICMP + Win32 SendARP + DNS + OUI vendor hints),
/// TCP Port Scanner (with optional lightweight banner grab),
/// Wake-on-LAN Magic Packet sender,
/// and Local Open Ports viewer (Win32 GetExtendedTcpTable / GetExtendedUdpTable).
/// </summary>
public sealed class NetworkDiagnosticsService : IDisposable
{
    private readonly object _scanLock = new();
    private CancellationTokenSource? _activeScanCts;
    private string? _activeScanId;

    public event Action<object>? DiagnosticEvent;

    // Compact OUI vendor lookup for common network & infrastructure hardware (0 KB external DB bloat)
    private static readonly Dictionary<string, string> CommonOuiVendors = new(StringComparer.OrdinalIgnoreCase)
    {
        ["00:0C:29"] = "VMware",
        ["00:50:56"] = "VMware",
        ["00:15:5D"] = "Microsoft Hyper-V",
        ["52:54:00"] = "QEMU / KVM",
        ["08:00:27"] = "VirtualBox",
        ["B8:27:EB"] = "Raspberry Pi",
        ["DC:A6:32"] = "Raspberry Pi",
        ["E4:5F:01"] = "Raspberry Pi",
        ["D8:3A:DD"] = "Raspberry Pi",
        ["2C:CF:67"] = "Raspberry Pi",
        ["4C:5E:0C"] = "MikroTik",
        ["D4:CA:6D"] = "MikroTik",
        ["6C:3B:6B"] = "MikroTik",
        ["CC:2D:E0"] = "MikroTik",
        ["74:4D:28"] = "MikroTik",
        ["48:8F:5A"] = "MikroTik",
        ["18:FD:74"] = "MikroTik",
        ["DC:2C:6E"] = "MikroTik",
        ["2C:C8:1B"] = "MikroTik",
        ["08:55:31"] = "MikroTik",
        ["B8:69:F4"] = "MikroTik",
        ["E4:8D:8C"] = "MikroTik",
        ["C4:AD:34"] = "MikroTik",
        ["78:9A:18"] = "MikroTik",
        ["F4:1E:57"] = "MikroTik",
        ["00:1B:21"] = "Intel",
        ["3C:FD:FE"] = "Intel",
        ["A4:BF:01"] = "Intel",
        ["F8:75:A4"] = "LCFC / Lenovo",
        ["18:E8:29"] = "Ubiquiti",
        ["78:8A:20"] = "Ubiquiti",
        ["FC:EC:DA"] = "Ubiquiti",
        ["24:A4:3C"] = "Ubiquiti",
        ["80:2A:A8"] = "Ubiquiti",
        ["44:D9:E7"] = "Ubiquiti",
        ["F0:9F:C2"] = "Ubiquiti",
        ["00:1A:A1"] = "Cisco",
        ["00:1B:D5"] = "Cisco",
        ["00:24:14"] = "Cisco",
        ["3C:08:F6"] = "Cisco",
        ["50:06:04"] = "Cisco",
        ["00:1E:13"] = "Cisco",
        ["F4:CF:E2"] = "Cisco",
        ["00:E0:FC"] = "Huawei",
        ["48:46:FB"] = "Huawei",
        ["70:72:3C"] = "Huawei",
        ["C8:D1:5E"] = "Huawei",
        ["20:0B:C7"] = "Huawei",
        ["00:19:C6"] = "ZTE",
        ["54:22:F8"] = "ZTE",
        ["CC:1A:FA"] = "ZTE",
        ["84:74:2A"] = "ZTE",
        ["50:C7:BF"] = "TP-Link",
        ["EC:08:6B"] = "TP-Link",
        ["98:DA:C4"] = "TP-Link",
        ["B0:BE:76"] = "TP-Link",
        ["C0:06:C3"] = "TP-Link",
        ["14:EB:B6"] = "TP-Link",
        ["00:1C:F0"] = "D-Link",
        ["1C:7E:E5"] = "D-Link",
        ["B8:A3:86"] = "D-Link",
        ["28:10:7B"] = "D-Link",
        ["E8:94:F6"] = "TP-Link",
        ["00:17:C5"] = "SonicWall",
        ["00:09:0F"] = "Fortinet",
        ["70:4C:A5"] = "Fortinet",
        ["90:6C:AC"] = "Fortinet",
        ["00:05:85"] = "Juniper",
        ["28:C0:DA"] = "Juniper",
        ["3C:61:04"] = "Juniper",
        ["00:0E:5E"] = "BDCOM",
        ["FC:FA:F7"] = "BDCOM",
        ["80:14:A8"] = "BDCOM",
        ["C0:3F:0E"] = "Netgear",
        ["A0:21:B7"] = "Netgear",
        ["00:1E:2A"] = "Netgear",
        ["30:B5:C2"] = "TP-Link",
        ["BC:AD:28"] = "Hikvision",
        ["44:19:B6"] = "Hikvision",
        ["C0:56:E3"] = "Hikvision",
        ["A4:14:37"] = "Hikvision",
        ["00:1E:67"] = "Intel",
        ["AC:1F:6B"] = "Supermicro",
        ["00:25:90"] = "Supermicro",
        ["3C:EC:EF"] = "Supermicro",
        ["14:02:EC"] = "HPE",
        ["94:57:A5"] = "HPE",
        ["D4:AE:52"] = "Dell",
        ["18:03:73"] = "Dell",
        ["B0:83:FE"] = "Dell",
        ["28:CF:E9"] = "Apple",
        ["AC:BC:32"] = "Apple",
        ["F0:18:98"] = "Apple",
        ["04:D4:C4"] = "ASUS",
        ["2C:FD:A1"] = "ASUS",
        ["50:46:5D"] = "ASUS",
        ["E0:D5:5E"] = "Giga-Byte",
        ["B4:2E:99"] = "Giga-Byte",
        ["74:D4:35"] = "Giga-Byte",
        ["00:E0:4C"] = "Realtek",
        ["52:54:01"] = "Realtek",
        ["E8:6A:64"] = "TP-Link / Keenetic",
        ["50:FF:20"] = "Keenetic",
        ["E4:18:6B"] = "Keenetic",
        ["28:28:5D"] = "ZyXEL"
    };

    private static readonly Dictionary<int, string> KnownServices = new()
    {
        [21] = "FTP",
        [22] = "SSH",
        [23] = "Telnet",
        [25] = "SMTP",
        [53] = "DNS",
        [69] = "TFTP",
        [80] = "HTTP",
        [110] = "POP3",
        [123] = "NTP",
        [135] = "MSRPC",
        [139] = "NetBIOS",
        [143] = "IMAP",
        [161] = "SNMP",
        [389] = "LDAP",
        [443] = "HTTPS",
        [445] = "SMB",
        [465] = "SMTPS",
        [514] = "Syslog",
        [554] = "RTSP",
        [587] = "Submission",
        [636] = "LDAPS",
        [873] = "rsync",
        [993] = "IMAPS",
        [995] = "POP3S",
        [1433] = "MSSQL",
        [1521] = "Oracle",
        [1723] = "PPTP",
        [1883] = "MQTT",
        [2049] = "NFS",
        [2222] = "SSH-Alt",
        [3000] = "Grafana/Dev",
        [3306] = "MySQL",
        [3389] = "RDP",
        [5000] = "UPnP/API",
        [5432] = "PostgreSQL",
        [5672] = "AMQP",
        [5900] = "VNC",
        [5985] = "WinRM",
        [5986] = "WinRM-HTTPS",
        [6379] = "Redis",
        [6443] = "K8s-API",
        [8000] = "HTTP-Alt",
        [8006] = "Proxmox",
        [8080] = "HTTP-Proxy",
        [8081] = "HTTP-Alt",
        [8291] = "MikroTik Winbox",
        [8443] = "HTTPS-Alt",
        [8728] = "MikroTik API",
        [8729] = "MikroTik API-SSL",
        [9000] = "Portainer/Web",
        [9090] = "Prometheus/Web",
        [9100] = "JetDirect/NodeExp",
        [9200] = "Elasticsearch",
        [27017] = "MongoDB"
    };

    // ==================== 1. LOCAL SUBNETS ====================
    public object GetLocalSubnets()
    {
        var result = new List<object>();
        try
        {
            foreach (var nic in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (nic.OperationalStatus != OperationalStatus.Up) continue;
                if (nic.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;

                var ipProps = nic.GetIPProperties();
                foreach (var uni in ipProps.UnicastAddresses)
                {
                    if (uni.Address.AddressFamily != AddressFamily.InterNetwork) continue;
                    var ipBytes = uni.Address.GetAddressBytes();
                    if (ipBytes[0] == 127 || (ipBytes[0] == 169 && ipBytes[1] == 254)) continue;

                    int prefix = uni.PrefixLength > 0 && uni.PrefixLength <= 32 ? uni.PrefixLength : 24;
                    int scanPrefix = prefix < 22 ? 24 : prefix; // keep 1-click scan practical (<= /22)
                    uint ipVal = BytesToUInt(ipBytes);
                    uint mask = scanPrefix == 0 ? 0 : uint.MaxValue << (32 - scanPrefix);
                    uint netVal = ipVal & mask;
                    uint bcastVal = netVal | ~mask;

                    var netIp = UIntToIp(netVal);
                    var bcastIp = UIntToIp(bcastVal);
                    result.Add(new
                    {
                        name = nic.Name,
                        description = nic.Description,
                        localIp = uni.Address.ToString(),
                        cidr = $"{netIp}/{scanPrefix}",
                        broadcast = bcastIp.ToString(),
                        prefixLength = prefix
                    });
                }
            }
        }
        catch { }
        return new { subnets = result };
    }

    // ==================== 2. CANCEL ACTIVE SCAN ====================
    public object CancelActiveScan()
    {
        lock (_scanLock)
        {
            if (_activeScanCts != null)
            {
                try { _activeScanCts.Cancel(); } catch { }
                _activeScanCts.Dispose();
                _activeScanCts = null;
            }
            _activeScanId = null;
        }
        return new { cancelled = true };
    }

    private (string scanId, CancellationToken token) BeginScan()
    {
        lock (_scanLock)
        {
            if (_activeScanCts != null)
            {
                try { _activeScanCts.Cancel(); } catch { }
                _activeScanCts.Dispose();
            }
            _activeScanCts = new CancellationTokenSource();
            _activeScanId = Guid.NewGuid().ToString("N")[..10];
            return (_activeScanId, _activeScanCts.Token);
        }
    }

    // ==================== 3. SUBNET SCANNER ====================
    public object StartSubnetScan(string target, int timeoutMs, bool resolveDns)
    {
        var ips = ParseIpTargets(target, maxHosts: 1024, out string? error);
        if (error != null)
            throw new ArgumentException(error);

        int safeTimeout = Math.Clamp(timeoutMs, 150, 5000);
        var (scanId, ct) = BeginScan();

        _ = Task.Run(async () =>
        {
            int total = ips.Count;
            int done = 0;
            int found = 0;
            int lastReported = 0;
            var sw = Stopwatch.StartNew();

            using var sem = new SemaphoreSlim(64);
            var tasks = ips.Select(async ip =>
            {
                await sem.WaitAsync(ct);
                try
                {
                    ct.ThrowIfCancellationRequested();
                    long rtt = -1;
                    bool alive = false;
                    string mac = "";

                    // 1. ICMP Ping
                    try
                    {
                        using var ping = new Ping();
                        var reply = await ping.SendPingAsync(ip, safeTimeout);
                        if (reply.Status == IPStatus.Success)
                        {
                            alive = true;
                            rtt = reply.RoundtripTime;
                        }
                    }
                    catch { }

                    // 2. Win32 SendARP for LAN MAC address (works even when Windows Firewall blocks ICMP!)
                    if (!ct.IsCancellationRequested)
                    {
                        mac = TryGetMacViaArp(ip);
                        if (!alive && !string.IsNullOrEmpty(mac))
                        {
                            alive = true; // Host answered ARP on LAN even with ICMP blocked
                        }
                    }

                    if (alive && !ct.IsCancellationRequested)
                    {
                        string hostname = "";
                        if (resolveDns)
                        {
                            hostname = await TryResolveHostnameAsync(ip, 650, ct);
                        }
                        string vendor = LookupVendor(mac);
                        Interlocked.Increment(ref found);
                        DiagnosticEvent?.Invoke(new
                        {
                            kind = "subnetHost",
                            scanId,
                            ip = ip.ToString(),
                            ipOrder = BytesToUInt(ip.GetAddressBytes()),
                            rttMs = rtt,
                            icmpBlocked = rtt < 0,
                            hostname,
                            mac,
                            vendor
                        });
                    }
                }
                catch (OperationCanceledException) { }
                catch { }
                finally
                {
                    int cur = Interlocked.Increment(ref done);
                    if (cur == total || cur - Volatile.Read(ref lastReported) >= Math.Max(4, total / 30))
                    {
                        Interlocked.Exchange(ref lastReported, cur);
                        DiagnosticEvent?.Invoke(new
                        {
                            kind = "subnetProgress",
                            scanId,
                            done = cur,
                            total,
                            found = Volatile.Read(ref found)
                        });
                    }
                    sem.Release();
                }
            }).ToArray();

            try { await Task.WhenAll(tasks); }
            catch (OperationCanceledException) { }
            catch { }

            sw.Stop();
            DiagnosticEvent?.Invoke(new
            {
                kind = "subnetDone",
                scanId,
                total,
                done = Volatile.Read(ref done),
                found = Volatile.Read(ref found),
                cancelled = ct.IsCancellationRequested,
                elapsedMs = sw.ElapsedMilliseconds
            });
        });

        return new { started = true, scanId, total = ips.Count };
    }

    // ==================== 4. TCP PORT SCANNER ====================
    public object StartPortScan(string host, string portsSpec, int timeoutMs, bool grabBanner)
    {
        host = (host ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(host))
            throw new ArgumentException("Укажите IP-адрес или хост для сканирования портов.");

        var ports = ParsePortSpec(portsSpec, maxPorts: 4096, out string? error);
        if (error != null)
            throw new ArgumentException(error);

        int safeTimeout = Math.Clamp(timeoutMs, 150, 5000);
        var (scanId, ct) = BeginScan();

        _ = Task.Run(async () =>
        {
            int total = ports.Count;
            int done = 0;
            int openCount = 0;
            int lastReported = 0;
            var sw = Stopwatch.StartNew();

            IPAddress? targetIp = null;
            try
            {
                if (!IPAddress.TryParse(host, out targetIp))
                {
                    var addrs = await Dns.GetHostAddressesAsync(host, ct);
                    targetIp = addrs.FirstOrDefault(a => a.AddressFamily == AddressFamily.InterNetwork)
                               ?? addrs.FirstOrDefault();
                }
            }
            catch
            {
                targetIp = null;
            }

            if (targetIp == null)
            {
                DiagnosticEvent?.Invoke(new
                {
                    kind = "portDone",
                    scanId,
                    total,
                    done = 0,
                    openCount = 0,
                    cancelled = false,
                    error = $"Не удалось разрешить адрес: {host}",
                    elapsedMs = sw.ElapsedMilliseconds
                });
                return;
            }

            using var sem = new SemaphoreSlim(64);
            var tasks = ports.Select(async port =>
            {
                await sem.WaitAsync(ct);
                try
                {
                    ct.ThrowIfCancellationRequested();
                    using var client = new TcpClient(targetIp.AddressFamily);
                    using var portCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                    portCts.CancelAfter(safeTimeout);

                    var connSw = Stopwatch.StartNew();
                    await client.ConnectAsync(targetIp, port, portCts.Token);
                    connSw.Stop();

                    string banner = "";
                    if (grabBanner && !ct.IsCancellationRequested)
                    {
                        banner = await TryGrabBannerAsync(client, port, 350, ct);
                    }

                    KnownServices.TryGetValue(port, out var svc);
                    Interlocked.Increment(ref openCount);
                    DiagnosticEvent?.Invoke(new
                    {
                        kind = "portOpen",
                        scanId,
                        host,
                        ip = targetIp.ToString(),
                        port,
                        service = svc ?? "TCP",
                        rttMs = connSw.ElapsedMilliseconds,
                        banner
                    });
                }
                catch { }
                finally
                {
                    int cur = Interlocked.Increment(ref done);
                    if (cur == total || cur - Volatile.Read(ref lastReported) >= Math.Max(4, total / 30))
                    {
                        Interlocked.Exchange(ref lastReported, cur);
                        DiagnosticEvent?.Invoke(new
                        {
                            kind = "portProgress",
                            scanId,
                            done = cur,
                            total,
                            openCount = Volatile.Read(ref openCount)
                        });
                    }
                    sem.Release();
                }
            }).ToArray();

            try { await Task.WhenAll(tasks); }
            catch (OperationCanceledException) { }
            catch { }

            sw.Stop();
            DiagnosticEvent?.Invoke(new
            {
                kind = "portDone",
                scanId,
                host,
                ip = targetIp.ToString(),
                total,
                done = Volatile.Read(ref done),
                openCount = Volatile.Read(ref openCount),
                cancelled = ct.IsCancellationRequested,
                elapsedMs = sw.ElapsedMilliseconds
            });
        });

        return new { started = true, scanId, total = ports.Count };
    }

    // ==================== 5. WAKE-ON-LAN ====================
    public object SendWakeOnLan(string macRaw, string? broadcastIp, int port)
    {
        var hex = new string((macRaw ?? string.Empty).Where(Uri.IsHexDigit).ToArray()).ToUpperInvariant();
        if (hex.Length != 12)
            throw new ArgumentException("Укажите корректный MAC-адрес (12 hex-символов, например AA:BB:CC:DD:EE:FF).");

        var macBytes = new byte[6];
        for (int i = 0; i < 6; i++)
            macBytes[i] = Convert.ToByte(hex.Substring(i * 2, 2), 16);

        var packet = new byte[102];
        for (int i = 0; i < 6; i++) packet[i] = 0xFF;
        for (int i = 1; i <= 16; i++)
            Buffer.BlockCopy(macBytes, 0, packet, i * 6, 6);

        int safePort = port is > 0 and <= 65535 ? port : 9;
        var targetAddr = IPAddress.Broadcast;
        if (!string.IsNullOrWhiteSpace(broadcastIp) && IPAddress.TryParse(broadcastIp.Trim(), out var parsed))
            targetAddr = parsed;

        int sentCount = 0;
        // Send to requested broadcast address
        using (var udp = new UdpClient())
        {
            udp.EnableBroadcast = true;
            udp.Send(packet, packet.Length, new IPEndPoint(targetAddr, safePort));
            sentCount++;
        }

        // If global 255.255.255.255 was used, also send via each active local IPv4 interface so multi-NIC PCs reach the right LAN
        if (targetAddr.Equals(IPAddress.Broadcast))
        {
            try
            {
                foreach (var nic in NetworkInterface.GetAllNetworkInterfaces())
                {
                    if (nic.OperationalStatus != OperationalStatus.Up || nic.NetworkInterfaceType == NetworkInterfaceType.Loopback)
                        continue;
                    foreach (var uni in nic.GetIPProperties().UnicastAddresses)
                    {
                        if (uni.Address.AddressFamily != AddressFamily.InterNetwork) continue;
                        var b = uni.Address.GetAddressBytes();
                        if (b[0] == 127 || (b[0] == 169 && b[1] == 254)) continue;
                        try
                        {
                            using var nicUdp = new UdpClient(new IPEndPoint(uni.Address, 0));
                            nicUdp.EnableBroadcast = true;
                            nicUdp.Send(packet, packet.Length, new IPEndPoint(IPAddress.Broadcast, safePort));
                            sentCount++;
                        }
                        catch { }
                    }
                }
            }
            catch { }
        }

        string formattedMac = string.Join(":", Enumerable.Range(0, 6).Select(i => hex.Substring(i * 2, 2)));
        return new { sent = true, mac = formattedMac, broadcast = targetAddr.ToString(), port = safePort, packets = sentCount };
    }

    // ==================== 6. LOCAL OPEN PORTS (Win32 IP Helper) ====================
    public object GetLocalOpenPorts()
    {
        var pidCache = new Dictionary<int, string>();
        string ResolveProcess(int pid)
        {
            if (pid == 0) return "System Idle";
            if (pid == 4) return "System";
            if (pidCache.TryGetValue(pid, out var cached)) return cached;
            string name = "";
            try
            {
                using var p = Process.GetProcessById(pid);
                name = p.ProcessName;
            }
            catch { name = $"PID {pid}"; }
            pidCache[pid] = name;
            return name;
        }

        var entries = new List<object>();

        // TCP IPv4
        foreach (var row in ReadTcpTableV4())
        {
            var localIp = new IPAddress(row.localAddr).ToString();
            int localPort = NetworkToHostPort(row.localPort);
            var remoteIp = new IPAddress(row.remoteAddr).ToString();
            int remotePort = row.state == 2 ? 0 : NetworkToHostPort(row.remotePort);
            string stateName = MapTcpState(row.state);
            KnownServices.TryGetValue(localPort, out var svc);
            entries.Add(new
            {
                protocol = "TCP",
                localAddress = localIp,
                localPort,
                remoteAddress = row.state == 2 ? "*" : remoteIp,
                remotePort,
                state = stateName,
                pid = (int)row.owningPid,
                process = ResolveProcess((int)row.owningPid),
                service = svc ?? ""
            });
        }

        // UDP IPv4
        foreach (var row in ReadUdpTableV4())
        {
            var localIp = new IPAddress(row.localAddr).ToString();
            int localPort = NetworkToHostPort(row.localPort);
            KnownServices.TryGetValue(localPort, out var svc);
            entries.Add(new
            {
                protocol = "UDP",
                localAddress = localIp,
                localPort,
                remoteAddress = "*",
                remotePort = 0,
                state = "LISTEN",
                pid = (int)row.owningPid,
                process = ResolveProcess((int)row.owningPid),
                service = svc ?? ""
            });
        }

        return new { entries, count = entries.Count };
    }

    // ==================== HELPERS ====================
    private static List<IPAddress> ParseIpTargets(string raw, int maxHosts, out string? error)
    {
        error = null;
        raw = (raw ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(raw))
        {
            error = "Укажите подсеть (например 192.168.1.0/24) или диапазон (192.168.1.1-50).";
            return new List<IPAddress>();
        }

        var set = new List<IPAddress>();
        var seen = new HashSet<uint>();
        void AddIp(uint v)
        {
            if (seen.Add(v) && set.Count < maxHosts)
                set.Add(UIntToIp(v));
        }

        foreach (var token in raw.Split(new[] { ',', ';', ' ', '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries))
        {
            var t = token.Trim();
            if (t.Contains('/'))
            {
                var parts = t.Split('/');
                if (parts.Length != 2 || !IPAddress.TryParse(parts[0], out var baseIp) ||
                    baseIp.AddressFamily != AddressFamily.InterNetwork ||
                    !int.TryParse(parts[1], out int prefix) || prefix < 16 || prefix > 32)
                {
                    error = $"Некорректная CIDR-маска: {t} (поддерживается /16../32, до {maxHosts} хостов).";
                    return new List<IPAddress>();
                }
                uint ipVal = BytesToUInt(baseIp.GetAddressBytes());
                uint mask = prefix == 0 ? 0 : uint.MaxValue << (32 - prefix);
                uint net = ipVal & mask;
                uint bcast = net | ~mask;
                long count = (long)bcast - net + 1;
                if (count > maxHosts + 2)
                {
                    error = $"Слишком большая подсеть ({count} адресов). Укажите /22 или меньше (до {maxHosts} хостов).";
                    return new List<IPAddress>();
                }
                uint start = prefix <= 30 ? net + 1 : net;
                uint end = prefix <= 30 ? bcast - 1 : bcast;
                for (uint v = start; v <= end; v++) AddIp(v);
            }
            else if (t.Contains('-'))
            {
                var parts = t.Split('-', 2);
                if (!IPAddress.TryParse(parts[0].Trim(), out var startIp) || startIp.AddressFamily != AddressFamily.InterNetwork)
                {
                    error = $"Некорректное начало диапазона: {t}";
                    return new List<IPAddress>();
                }
                uint startVal = BytesToUInt(startIp.GetAddressBytes());
                uint endVal;
                if (int.TryParse(parts[1].Trim(), out int lastOctet) && lastOctet >= 0 && lastOctet <= 255)
                {
                    var b = startIp.GetAddressBytes();
                    b[3] = (byte)lastOctet;
                    endVal = BytesToUInt(b);
                }
                else if (IPAddress.TryParse(parts[1].Trim(), out var endIp) && endIp.AddressFamily == AddressFamily.InterNetwork)
                {
                    endVal = BytesToUInt(endIp.GetAddressBytes());
                }
                else
                {
                    error = $"Некорректный конец диапазона: {t}";
                    return new List<IPAddress>();
                }
                if (endVal < startVal) (startVal, endVal) = (endVal, startVal);
                if ((long)endVal - startVal + 1 > maxHosts)
                {
                    error = $"Слишком большой диапазон (максимум {maxHosts} адресов за раз).";
                    return new List<IPAddress>();
                }
                for (uint v = startVal; v <= endVal; v++) AddIp(v);
            }
            else
            {
                if (!IPAddress.TryParse(t, out var single) || single.AddressFamily != AddressFamily.InterNetwork)
                {
                    error = $"Некорректный IPv4-адрес: {t}";
                    return new List<IPAddress>();
                }
                AddIp(BytesToUInt(single.GetAddressBytes()));
            }
        }

        if (set.Count == 0)
            error = "Не найдено ни одного корректного IP-адреса.";
        return set;
    }

    private static List<int> ParsePortSpec(string raw, int maxPorts, out string? error)
    {
        error = null;
        raw = (raw ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(raw))
        {
            error = "Укажите список портов (например 22,23,80,443) или диапазон (1-1024).";
            return new List<int>();
        }

        var set = new SortedSet<int>();
        foreach (var token in raw.Split(new[] { ',', ';', ' ', '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries))
        {
            var t = token.Trim();
            if (t.Contains('-'))
            {
                var p = t.Split('-', 2);
                if (!int.TryParse(p[0], out int a) || !int.TryParse(p[1], out int b) || a < 1 || b < 1 || a > 65535 || b > 65535)
                {
                    error = $"Некорректный диапазон портов: {t}";
                    return new List<int>();
                }
                if (b < a) (a, b) = (b, a);
                if (b - a + 1 > maxPorts)
                {
                    error = $"Слишком большой диапазон (максимум {maxPorts} портов за одно сканирование).";
                    return new List<int>();
                }
                for (int port = a; port <= b; port++)
                {
                    set.Add(port);
                    if (set.Count >= maxPorts) break;
                }
            }
            else
            {
                if (!int.TryParse(t, out int port) || port < 1 || port > 65535)
                {
                    error = $"Некорректный порт: {t}";
                    return new List<int>();
                }
                set.Add(port);
            }
            if (set.Count >= maxPorts) break;
        }

        if (set.Count == 0)
            error = "Список портов пуст.";
        return set.ToList();
    }

    private static async Task<string> TryResolveHostnameAsync(IPAddress ip, int timeoutMs, CancellationToken ct)
    {
        try
        {
            var dnsTask = Dns.GetHostEntryAsync(ip);
            var winner = await Task.WhenAny(dnsTask, Task.Delay(timeoutMs, ct));
            if (winner == dnsTask)
            {
                var entry = await dnsTask;
                if (!string.IsNullOrWhiteSpace(entry.HostName) &&
                    !string.Equals(entry.HostName, ip.ToString(), StringComparison.OrdinalIgnoreCase))
                    return entry.HostName;
            }
        }
        catch { }
        return "";
    }

    private static async Task<string> TryGrabBannerAsync(TcpClient client, int port, int timeoutMs, CancellationToken ct)
    {
        try
        {
            var stream = client.GetStream();
            using var readCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            readCts.CancelAfter(timeoutMs);

            // For HTTP-like ports send a minimal HEAD probe
            if (port is 80 or 8000 or 8080 or 8081 or 9000 or 9090)
            {
                var probe = Encoding.ASCII.GetBytes("HEAD / HTTP/1.0\r\nHost: localhost\r\n\r\n");
                await stream.WriteAsync(probe, readCts.Token);
            }

            var buf = new byte[256];
            int n = await stream.ReadAsync(buf, readCts.Token);
            if (n <= 0) return "";
            var raw = Encoding.UTF8.GetString(buf, 0, n);
            var clean = new string(raw.Select(c => c >= 32 && c < 127 ? c : ' ').ToArray()).Trim();
            while (clean.Contains("  ")) clean = clean.Replace("  ", " ");
            return clean.Length > 72 ? clean[..72] + "…" : clean;
        }
        catch
        {
            return "";
        }
    }

    private static string LookupVendor(string mac)
    {
        if (string.IsNullOrWhiteSpace(mac) || mac.Length < 8) return "";
        return CommonOuiVendors.TryGetValue(mac[..8], out var v) ? v : "";
    }

    private static uint BytesToUInt(byte[] b) =>
        ((uint)b[0] << 24) | ((uint)b[1] << 16) | ((uint)b[2] << 8) | b[3];

    private static IPAddress UIntToIp(uint v) =>
        new IPAddress(new[] { (byte)(v >> 24), (byte)(v >> 16), (byte)(v >> 8), (byte)v });

    private static int NetworkToHostPort(uint rawPort) =>
        (ushort)IPAddress.NetworkToHostOrder((short)(rawPort & 0xFFFF));

    private static string MapTcpState(uint state) => state switch
    {
        1 => "CLOSED",
        2 => "LISTEN",
        3 => "SYN_SENT",
        4 => "SYN_RCVD",
        5 => "ESTABLISHED",
        6 => "FIN_WAIT1",
        7 => "FIN_WAIT2",
        8 => "CLOSE_WAIT",
        9 => "CLOSING",
        10 => "LAST_ACK",
        11 => "TIME_WAIT",
        12 => "DELETE_TCB",
        _ => state.ToString()
    };

    // ==================== WIN32 P/INVOKE (iphlpapi.dll) ====================
    [DllImport("iphlpapi.dll", ExactSpelling = true)]
    private static extern int SendARP(uint destIp, uint srcIp, byte[] macAddr, ref uint phyAddrLen);

    private static string TryGetMacViaArp(IPAddress ip)
    {
        try
        {
            if (ip.AddressFamily != AddressFamily.InterNetwork) return "";
            uint destIp = BitConverter.ToUInt32(ip.GetAddressBytes(), 0);
            var mac = new byte[6];
            uint len = 6;
            if (SendARP(destIp, 0, mac, ref len) == 0 && len == 6)
            {
                if (mac.All(b => b == 0)) return "";
                return string.Join(":", mac.Select(b => b.ToString("X2")));
            }
        }
        catch { }
        return "";
    }

    private const int AF_INET = 2;
    private const int TCP_TABLE_OWNER_PID_ALL = 5;
    private const int UDP_TABLE_OWNER_PID = 1;

    [StructLayout(LayoutKind.Sequential)]
    private struct MIB_TCPROW_OWNER_PID
    {
        public uint state;
        public uint localAddr;
        public uint localPort;
        public uint remoteAddr;
        public uint remotePort;
        public uint owningPid;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MIB_UDPROW_OWNER_PID
    {
        public uint localAddr;
        public uint localPort;
        public uint owningPid;
    }

    [DllImport("iphlpapi.dll", SetLastError = true)]
    private static extern uint GetExtendedTcpTable(
        IntPtr pTcpTable, ref int dwOutBufLen, bool sort, int ipVersion, int tblClass, uint reserved);

    [DllImport("iphlpapi.dll", SetLastError = true)]
    private static extern uint GetExtendedUdpTable(
        IntPtr pUdpTable, ref int dwOutBufLen, bool sort, int ipVersion, int tblClass, uint reserved);

    private static List<MIB_TCPROW_OWNER_PID> ReadTcpTableV4()
    {
        var list = new List<MIB_TCPROW_OWNER_PID>();
        int bufLen = 0;
        GetExtendedTcpTable(IntPtr.Zero, ref bufLen, true, AF_INET, TCP_TABLE_OWNER_PID_ALL, 0);
        if (bufLen <= 0) return list;

        IntPtr ptr = Marshal.AllocHGlobal(bufLen);
        try
        {
            if (GetExtendedTcpTable(ptr, ref bufLen, true, AF_INET, TCP_TABLE_OWNER_PID_ALL, 0) == 0)
            {
                int count = Marshal.ReadInt32(ptr);
                IntPtr rowPtr = IntPtr.Add(ptr, 4);
                int rowSize = Marshal.SizeOf<MIB_TCPROW_OWNER_PID>();
                for (int i = 0; i < count; i++)
                {
                    list.Add(Marshal.PtrToStructure<MIB_TCPROW_OWNER_PID>(rowPtr));
                    rowPtr = IntPtr.Add(rowPtr, rowSize);
                }
            }
        }
        finally { Marshal.FreeHGlobal(ptr); }
        return list;
    }

    private static List<MIB_UDPROW_OWNER_PID> ReadUdpTableV4()
    {
        var list = new List<MIB_UDPROW_OWNER_PID>();
        int bufLen = 0;
        GetExtendedUdpTable(IntPtr.Zero, ref bufLen, true, AF_INET, UDP_TABLE_OWNER_PID, 0);
        if (bufLen <= 0) return list;

        IntPtr ptr = Marshal.AllocHGlobal(bufLen);
        try
        {
            if (GetExtendedUdpTable(ptr, ref bufLen, true, AF_INET, UDP_TABLE_OWNER_PID, 0) == 0)
            {
                int count = Marshal.ReadInt32(ptr);
                IntPtr rowPtr = IntPtr.Add(ptr, 4);
                int rowSize = Marshal.SizeOf<MIB_UDPROW_OWNER_PID>();
                for (int i = 0; i < count; i++)
                {
                    list.Add(Marshal.PtrToStructure<MIB_UDPROW_OWNER_PID>(rowPtr));
                    rowPtr = IntPtr.Add(rowPtr, rowSize);
                }
            }
        }
        finally { Marshal.FreeHGlobal(ptr); }
        return list;
    }

    public void Dispose()
    {
        CancelActiveScan();
    }
}
