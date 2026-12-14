using System.IO;
using System.Text.RegularExpressions;
using AuraTerm.Models;
using Microsoft.Win32;

namespace AuraTerm.Services;

public sealed record ImportSummary(string Source, int Imported, int SkippedDuplicates, int TotalFound);

public class CompetitorImportService
{
    private readonly PortableStorageService _storage;

    public CompetitorImportService(PortableStorageService storage)
    {
        _storage = storage;
    }

    public object DetectSources()
    {
        int puttyCount = 0;
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(@"Software\SimonTatham\PuTTY\Sessions");
            if (key != null)
            {
                foreach (var name in key.GetSubKeyNames())
                {
                    if (name.Equals("Default%20Settings", StringComparison.OrdinalIgnoreCase)) continue;
                    using var sub = key.OpenSubKey(name);
                    var host = sub?.GetValue("HostName") as string;
                    if (!string.IsNullOrWhiteSpace(host)) puttyCount++;
                }
            }
        }
        catch { }

        string sshConfigPath = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".ssh", "config");
        int sshConfigCount = 0;
        if (File.Exists(sshConfigPath))
        {
            try { sshConfigCount = ParseOpenSshConfig(File.ReadAllText(sshConfigPath), "default").Count; }
            catch { }
        }

        string secureCrtDefault = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "VanDyke", "Config", "Sessions");
        return new
        {
            puttyCount,
            sshConfigExists = File.Exists(sshConfigPath),
            sshConfigPath,
            sshConfigCount,
            secureCrtDefaultExists = Directory.Exists(secureCrtDefault),
            secureCrtDefaultPath = secureCrtDefault
        };
    }

    public ImportSummary ImportPutty(string profileId)
    {
        var candidates = new List<Bookmark>();
        try
        {
            using var root = Registry.CurrentUser.OpenSubKey(@"Software\SimonTatham\PuTTY\Sessions");
            if (root != null)
            {
                foreach (var rawName in root.GetSubKeyNames())
                {
                    if (rawName.Equals("Default%20Settings", StringComparison.OrdinalIgnoreCase)) continue;
                    using var sub = root.OpenSubKey(rawName);
                    if (sub == null) continue;

                    string protoRaw = (sub.GetValue("Protocol") as string ?? "ssh").Trim().ToLowerInvariant();
                    string host = (sub.GetValue("HostName") as string ?? "").Trim();
                    string serialLine = (sub.GetValue("SerialLine") as string ?? "").Trim();
                    if (protoRaw == "serial" && string.IsNullOrEmpty(host)) host = serialLine;
                    if (string.IsNullOrWhiteSpace(host)) continue;

                    string user = (sub.GetValue("UserName") as string ?? "").Trim();
                    if (host.Contains('@') && string.IsNullOrEmpty(user))
                    {
                        var atIdx = host.IndexOf('@');
                        user = host[..atIdx].Trim();
                        host = host[(atIdx + 1)..].Trim();
                    }

                    ProtocolType proto = protoRaw switch
                    {
                        "telnet" => ProtocolType.Telnet,
                        "raw" => ProtocolType.RawTcp,
                        "serial" => ProtocolType.Serial,
                        _ => ProtocolType.Ssh
                    };

                    int port = Convert.ToInt32(sub.GetValue("PortNumber") ?? (proto == ProtocolType.Telnet ? 23 : 22));
                    if (port <= 0) port = proto == ProtocolType.Telnet ? 23 : 22;

                    string keyFile = (sub.GetValue("PublicKeyFile") as string ?? "").Trim();
                    int baud = Convert.ToInt32(sub.GetValue("SerialSpeed") ?? 115200);
                    string decodedName = Uri.UnescapeDataString(rawName).Trim();
                    if (string.IsNullOrWhiteSpace(decodedName)) decodedName = host;

                    candidates.Add(new Bookmark
                    {
                        Name = decodedName,
                        Host = host,
                        Port = port,
                        Protocol = proto,
                        Username = user,
                        PrivateKeyPath = keyFile,
                        SerialBaudRate = baud > 0 ? baud : 115200,
                        Group = "PuTTY",
                        Color = "#FF9F0A",
                        ProfileId = profileId
                    });
                }
            }
        }
        catch (Exception ex)
        {
            throw new InvalidOperationException("Не удалось прочитать сессии PuTTY из реестра: " + ex.Message);
        }

        return MergeBookmarks("PuTTY", candidates);
    }

    public ImportSummary ImportOpenSsh(string? path, string profileId)
    {
        string target = string.IsNullOrWhiteSpace(path)
            ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".ssh", "config")
            : path;
        if (!File.Exists(target))
            throw new FileNotFoundException($"Файл SSH config не найден: {target}");

        var candidates = ParseOpenSshConfig(File.ReadAllText(target), profileId);
        return MergeBookmarks("OpenSSH config", candidates);
    }

    private static List<Bookmark> ParseOpenSshConfig(string text, string profileId)
    {
        var list = new List<Bookmark>();
        var userHome = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        string? curAlias = null;
        string? curHost = null;
        string? curUser = null;
        string? curKey = null;
        string? curJump = null;
        int curPort = 22;

        void Flush()
        {
            if (string.IsNullOrWhiteSpace(curAlias)) return;
            if (curAlias.Contains('*') || curAlias.Contains('?')) return;
            string host = !string.IsNullOrWhiteSpace(curHost) ? curHost! : curAlias!;
            list.Add(new Bookmark
            {
                Name = curAlias!,
                Host = host,
                Port = curPort > 0 ? curPort : 22,
                Protocol = ProtocolType.Ssh,
                Username = curUser ?? "",
                PrivateKeyPath = curKey ?? "",
                Group = "SSH Config",
                Notes = string.IsNullOrWhiteSpace(curJump) ? "" : $"ProxyJump: {curJump}",
                Color = "#0A84FF",
                ProfileId = profileId
            });
        }

        foreach (var rawLine in text.Replace("\r\n", "\n").Split('\n'))
        {
            string line = rawLine.Trim();
            if (string.IsNullOrEmpty(line) || line.StartsWith('#')) continue;
            int hashIdx = line.IndexOf(" #", StringComparison.Ordinal);
            if (hashIdx > 0) line = line[..hashIdx].Trim();

            var m = Regex.Match(line, @"^(\S+)[\s=]+(.+)$");
            if (!m.Success) continue;
            string k = m.Groups[1].Value.ToLowerInvariant();
            string v = m.Groups[2].Value.Trim().Trim('"');

            if (k == "host")
            {
                Flush();
                curAlias = v.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault();
                curHost = null; curUser = null; curKey = null; curJump = null; curPort = 22;
            }
            else if (curAlias != null)
            {
                if (k == "hostname") curHost = v;
                else if (k == "user") curUser = v;
                else if (k == "port" && int.TryParse(v, out int p)) curPort = p;
                else if (k == "identityfile")
                {
                    curKey = v.StartsWith("~/") || v.StartsWith("~\\")
                        ? Path.Combine(userHome, v[2..].Replace('/', Path.DirectorySeparatorChar))
                        : v;
                }
                else if (k == "proxyjump") curJump = v;
            }
        }
        Flush();

        // Resolve ProxyJump references between imported bookmarks when possible
        foreach (var bm in list)
        {
            if (bm.Notes.StartsWith("ProxyJump: ", StringComparison.Ordinal))
            {
                string jumpName = bm.Notes["ProxyJump: ".Length..].Trim();
                var targetJump = list.FirstOrDefault(x => x.Name.Equals(jumpName, StringComparison.OrdinalIgnoreCase) && x.Id != bm.Id);
                if (targetJump != null) bm.JumpHostBookmarkId = targetJump.Id;
            }
        }
        return list;
    }

    public ImportSummary ImportMobaXterm(string filePath, string profileId)
    {
        if (!File.Exists(filePath))
            throw new FileNotFoundException($"Файл MobaXterm не найден: {filePath}");

        var candidates = new List<Bookmark>();
        string currentGroup = "MobaXterm";

        foreach (var rawLine in File.ReadAllLines(filePath))
        {
            string line = rawLine.Trim();
            if (string.IsNullOrEmpty(line) || line.StartsWith(';')) continue;
            if (line.StartsWith('[') && line.EndsWith(']'))
            {
                currentGroup = "MobaXterm";
                continue;
            }
            if (line.StartsWith("SubRep=", StringComparison.OrdinalIgnoreCase))
            {
                string sub = line["SubRep=".Length..].Trim().Trim('\\', '/');
                currentGroup = string.IsNullOrEmpty(sub) ? "MobaXterm" : sub.Replace("\\", " / ");
                continue;
            }
            if (line.StartsWith("ImgNum=", StringComparison.OrdinalIgnoreCase)) continue;

            int eq = line.IndexOf('=');
            if (eq <= 0) continue;
            string name = line[..eq].Trim();
            string val = line[(eq + 1)..].Trim();

            // MobaXterm format: #<imgId>#<sessionType>%<host>%<port>%<user>%...
            var m = Regex.Match(val, @"^#\d+#(\d+)%([^#]*)");
            if (!m.Success) continue;
            int sType = int.TryParse(m.Groups[1].Value, out int st) ? st : -1;
            var parts = m.Groups[2].Value.Split('%');
            if (parts.Length < 1) continue;

            ProtocolType? proto = sType switch
            {
                0 => ProtocolType.Ssh,
                1 => ProtocolType.Telnet,
                4 => ProtocolType.Rdp,
                8 => ProtocolType.Serial,
                _ => null
            };
            if (proto == null) continue;

            string host = parts[0].Trim();
            if (string.IsNullOrWhiteSpace(host)) continue;

            int defPort = proto switch
            {
                ProtocolType.Telnet => 23,
                ProtocolType.Rdp => 3389,
                ProtocolType.Serial => 0,
                _ => 22
            };
            int port = parts.Length > 1 && int.TryParse(parts[1], out int p) && p > 0 ? p : defPort;
            string user = parts.Length > 2 ? parts[2].Trim() : "";

            candidates.Add(new Bookmark
            {
                Name = string.IsNullOrWhiteSpace(name) ? host : name,
                Host = host,
                Port = port,
                Protocol = proto.Value,
                Username = user,
                Group = currentGroup,
                Color = "#30D158",
                ProfileId = profileId
            });
        }

        return MergeBookmarks("MobaXterm", candidates);
    }

    public ImportSummary ImportSecureCrt(string folderOrFile, string profileId)
    {
        var files = new List<(string path, string group)>();
        if (File.Exists(folderOrFile))
        {
            files.Add((folderOrFile, "SecureCRT"));
        }
        else if (Directory.Exists(folderOrFile))
        {
            string rootFull = Path.GetFullPath(folderOrFile);
            foreach (var f in Directory.GetFiles(rootFull, "*.ini", SearchOption.AllDirectories))
            {
                string fn = Path.GetFileName(f);
                if (fn.Equals("__FolderData__.ini", StringComparison.OrdinalIgnoreCase) || fn.Equals("Default.ini", StringComparison.OrdinalIgnoreCase))
                    continue;
                string relDir = Path.GetRelativePath(rootFull, Path.GetDirectoryName(f)!);
                string grp = relDir == "." ? "SecureCRT" : relDir.Replace("\\", " / ");
                files.Add((f, grp));
            }
        }
        else
        {
            throw new DirectoryNotFoundException($"Папка или файл SecureCRT не найдены: {folderOrFile}");
        }

        var candidates = new List<Bookmark>();
        foreach (var (path, group) in files)
        {
            try
            {
                string text = File.ReadAllText(path);
                string host = MatchScrtString(text, "Hostname");
                if (string.IsNullOrWhiteSpace(host)) continue;
                string protoName = MatchScrtString(text, "Protocol Name").ToLowerInvariant();
                ProtocolType proto = protoName switch
                {
                    "telnet" => ProtocolType.Telnet,
                    "serial" => ProtocolType.Serial,
                    "raw" => ProtocolType.RawTcp,
                    _ => ProtocolType.Ssh
                };
                int port = MatchScrtDword(text, "[SSH2] Port");
                if (port <= 0) port = MatchScrtDword(text, "Port");
                if (port <= 0) port = proto == ProtocolType.Telnet ? 23 : 22;
                string user = MatchScrtString(text, "Username");
                string name = Path.GetFileNameWithoutExtension(path);

                candidates.Add(new Bookmark
                {
                    Name = string.IsNullOrWhiteSpace(name) ? host : name,
                    Host = host,
                    Port = port,
                    Protocol = proto,
                    Username = user,
                    Group = group,
                    Color = "#BF5AF2",
                    ProfileId = profileId
                });
            }
            catch { }
        }

        return MergeBookmarks("SecureCRT", candidates);
    }

    private static string MatchScrtString(string text, string key)
    {
        var m = Regex.Match(text, $@"^S:""{Regex.Escape(key)}""=(.*)$", RegexOptions.Multiline);
        return m.Success ? m.Groups[1].Value.Trim() : "";
    }

    private static int MatchScrtDword(string text, string key)
    {
        var m = Regex.Match(text, $@"^D:""{Regex.Escape(key)}""=([0-9a-fA-F]+)", RegexOptions.Multiline);
        return m.Success && int.TryParse(m.Groups[1].Value, System.Globalization.NumberStyles.HexNumber, null, out int val) ? val : 0;
    }

    private ImportSummary MergeBookmarks(string source, List<Bookmark> candidates)
    {
        int imported = 0;
        int skipped = 0;
        foreach (var cand in candidates)
        {
            bool exists = _storage.Data.Bookmarks.Any(b =>
                b.Protocol == cand.Protocol &&
                b.Host.Equals(cand.Host, StringComparison.OrdinalIgnoreCase) &&
                b.Port == cand.Port &&
                (b.ProfileId ?? "default") == (cand.ProfileId ?? "default"));
            if (exists)
            {
                skipped++;
                continue;
            }
            _storage.Data.Bookmarks.Add(cand);
            imported++;
        }

        if (imported > 0)
            _storage.Save();

        return new ImportSummary(source, imported, skipped, candidates.Count);
    }
}
