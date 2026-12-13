using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using AuraTerm.Models;
using AuraTerm.Sessions;
using Renci.SshNet;

namespace AuraTerm.Services;

public sealed class SshKeyInfo
{
    public string Name { get; init; } = string.Empty;
    public string PrivateKeyPath { get; init; } = string.Empty;
    public string PublicKeyPath { get; init; } = string.Empty;
    public string PublicKey { get; init; } = string.Empty;
    public string KeyType { get; init; } = "SSH";
    public string Comment { get; init; } = string.Empty;
    public string Source { get; init; } = "portable"; // portable | user
    public bool CanDelete { get; init; }
}

public class SshKeyService
{
    private readonly PortableStorageService _storage;
    private readonly CredentialResolverService _resolver;
    private readonly SessionManager _sessions;

    public string PortableKeysDirectory => Path.Combine(_storage.DataDirectory, "keys");

    public SshKeyService(PortableStorageService storage, CredentialResolverService resolver, SessionManager sessions)
    {
        _storage = storage;
        _resolver = resolver;
        _sessions = sessions;
    }

    public List<SshKeyInfo> ListKeys()
    {
        var result = new List<SshKeyInfo>();
        ScanDirectory(PortableKeysDirectory, "portable", canDelete: true, result);
        string userSshDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".ssh");
        ScanDirectory(userSshDir, "user", canDelete: false, result);
        return result;
    }

    private static void ScanDirectory(string dir, string source, bool canDelete, List<SshKeyInfo> target)
    {
        if (string.IsNullOrWhiteSpace(dir) || !Directory.Exists(dir)) return;
        try
        {
            var seenPrivate = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var pubPath in Directory.GetFiles(dir, "*.pub").OrderBy(f => f))
            {
                string privPath = pubPath[..^4];
                string pubText = string.Empty;
                try { pubText = File.ReadAllText(pubPath).Trim(); } catch { }
                var (kType, comment) = ParsePublicKeyMeta(pubText);
                seenPrivate.Add(privPath);

                target.Add(new SshKeyInfo
                {
                    Name = Path.GetFileName(privPath),
                    PrivateKeyPath = File.Exists(privPath) ? privPath : pubPath,
                    PublicKeyPath = pubPath,
                    PublicKey = pubText,
                    KeyType = kType,
                    Comment = comment,
                    Source = source,
                    CanDelete = canDelete
                });
            }

            // Also detect standalone private keys without .pub
            foreach (var f in Directory.GetFiles(dir).OrderBy(f => f))
            {
                if (seenPrivate.Contains(f)) continue;
                string name = Path.GetFileName(f);
                if (name.EndsWith(".pub", StringComparison.OrdinalIgnoreCase)
                    || name.Equals("known_hosts", StringComparison.OrdinalIgnoreCase)
                    || name.Equals("known_hosts.old", StringComparison.OrdinalIgnoreCase)
                    || name.Equals("config", StringComparison.OrdinalIgnoreCase)
                    || name.Equals("authorized_keys", StringComparison.OrdinalIgnoreCase))
                    continue;
                try
                {
                    using var sr = new StreamReader(f);
                    string? firstLine = sr.ReadLine();
                    if (firstLine != null && firstLine.Contains("PRIVATE KEY", StringComparison.OrdinalIgnoreCase))
                    {
                        target.Add(new SshKeyInfo
                        {
                            Name = name,
                            PrivateKeyPath = f,
                            PublicKeyPath = string.Empty,
                            PublicKey = string.Empty,
                            KeyType = "PRIVATE",
                            Comment = "(нет .pub файла)",
                            Source = source,
                            CanDelete = canDelete
                        });
                    }
                }
                catch { }
            }
        }
        catch { }
    }

    private static (string keyType, string comment) ParsePublicKeyMeta(string pubLine)
    {
        if (string.IsNullOrWhiteSpace(pubLine)) return ("SSH", "");
        var parts = pubLine.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        string rawType = parts.Length > 0 ? parts[0] : "";
        string niceType = rawType switch
        {
            "ssh-ed25519" => "ED25519",
            "ssh-rsa" => "RSA",
            "ecdsa-sha2-nistp256" or "ecdsa-sha2-nistp384" or "ecdsa-sha2-nistp521" => "ECDSA",
            _ => rawType.ToUpperInvariant()
        };
        string comment = parts.Length > 2 ? string.Join(" ", parts.Skip(2)) : "";
        return (string.IsNullOrEmpty(niceType) ? "SSH" : niceType, comment);
    }

    public async Task<SshKeyInfo> GenerateKeyAsync(string name, string algorithm, string comment, string passphrase)
    {
        Directory.CreateDirectory(PortableKeysDirectory);
        string safeName = SanitizeFileName(string.IsNullOrWhiteSpace(name) ? $"auraterm_{DateTime.Now:yyyyMMdd_HHmm}" : name);
        string privPath = Path.Combine(PortableKeysDirectory, safeName);
        string pubPath = privPath + ".pub";
        if (File.Exists(privPath) || File.Exists(pubPath))
            throw new InvalidOperationException($"Ключ с именем «{safeName}» уже существует в Data/keys.");

        string alg = (algorithm ?? "ed25519").Trim().ToLowerInvariant();
        string safeComment = string.IsNullOrWhiteSpace(comment) ? $"AuraTerm-{Environment.UserName}" : comment.Trim();
        string sshKeygen = FindSshKeygen();

        if (!string.IsNullOrEmpty(sshKeygen))
        {
            var psi = new ProcessStartInfo
            {
                FileName = sshKeygen,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            psi.ArgumentList.Add("-t");
            psi.ArgumentList.Add(alg == "rsa" ? "rsa" : "ed25519");
            if (alg == "rsa")
            {
                psi.ArgumentList.Add("-b");
                psi.ArgumentList.Add("4096");
            }
            psi.ArgumentList.Add("-C");
            psi.ArgumentList.Add(safeComment);
            psi.ArgumentList.Add("-N");
            psi.ArgumentList.Add(passphrase ?? "");
            psi.ArgumentList.Add("-f");
            psi.ArgumentList.Add(privPath);

            using var proc = Process.Start(psi) ?? throw new InvalidOperationException("Не удалось запустить ssh-keygen.");
            string stderr = await proc.StandardError.ReadToEndAsync();
            await proc.WaitForExitAsync();
            if (proc.ExitCode != 0 || !File.Exists(privPath))
                throw new InvalidOperationException($"ssh-keygen ошибка: {stderr.Trim()}");
        }
        else
        {
            // Pure .NET fallback (RSA 4096 PEM + OpenSSH public key) if Windows OpenSSH is absent
            using var rsa = RSA.Create(4096);
            string pem = string.IsNullOrEmpty(passphrase)
                ? rsa.ExportRSAPrivateKeyPem()
                : rsa.ExportEncryptedPkcs8PrivateKeyPem(passphrase, new PbeParameters(PbeEncryptionAlgorithm.Aes256Cbc, HashAlgorithmName.SHA256, 100000));
            await File.WriteAllTextAsync(privPath, pem + "\n", new UTF8Encoding(false));
            string pub = ExportOpenSshRsaPublicKey(rsa, safeComment);
            await File.WriteAllTextAsync(pubPath, pub + "\n", new UTF8Encoding(false));
        }

        string pubContent = File.Exists(pubPath) ? (await File.ReadAllTextAsync(pubPath)).Trim() : "";
        var (kType, metaComment) = ParsePublicKeyMeta(pubContent);
        return new SshKeyInfo
        {
            Name = safeName,
            PrivateKeyPath = privPath,
            PublicKeyPath = pubPath,
            PublicKey = pubContent,
            KeyType = kType,
            Comment = metaComment,
            Source = "portable",
            CanDelete = true
        };
    }

    public bool DeletePortableKey(string privateKeyPath)
    {
        if (string.IsNullOrWhiteSpace(privateKeyPath)) return false;
        string root = Path.GetFullPath(PortableKeysDirectory);
        string full = Path.GetFullPath(privateKeyPath);
        if (!full.StartsWith(root, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Удалять можно только портативные ключи внутри Data/keys.");

        bool deleted = false;
        if (File.Exists(full)) { File.Delete(full); deleted = true; }
        string pub = full.EndsWith(".pub", StringComparison.OrdinalIgnoreCase) ? full : full + ".pub";
        if (File.Exists(pub)) { File.Delete(pub); deleted = true; }
        return deleted;
    }

    public async Task<string> DeployKeyAsync(string publicKeyText, string? sessionId, string? bookmarkId)
    {
        string cleanKey = (publicKeyText ?? "").Trim().Replace("\r", "").Replace("\n", "");
        if (string.IsNullOrWhiteSpace(cleanKey) || (!cleanKey.StartsWith("ssh-") && !cleanKey.StartsWith("ecdsa-")))
            throw new ArgumentException("Некорректный формат публичного ключа (.pub).");

        // Escape single quotes safely for POSIX sh
        string escapedKey = cleanKey.Replace("'", "'\"'\"'");
        string cmd = $"mkdir -p ~/.ssh && chmod 700 ~/.ssh && touch ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys && (grep -qxF '{escapedKey}' ~/.ssh/authorized_keys || printf '%s\\n' '{escapedKey}' >> ~/.ssh/authorized_keys) && echo AURATERM_KEY_OK";

        // Option A: Deploy over active SSH session
        if (!string.IsNullOrWhiteSpace(sessionId))
        {
            var sshSession = _sessions.GetSession(sessionId) as SshTerminalSession;
            if (sshSession?.ActiveClient != null && sshSession.ActiveClient.IsConnected)
            {
                return await Task.Run(() =>
                {
                    using var c = sshSession.ActiveClient.CreateCommand(cmd);
                    c.CommandTimeout = TimeSpan.FromSeconds(15);
                    string output = c.Execute();
                    if (output.Contains("AURATERM_KEY_OK") || c.ExitStatus == 0)
                        return $"Ключ установлен на {sshSession.DisplayTitle} (~/.ssh/authorized_keys).";
                    throw new InvalidOperationException(string.IsNullOrWhiteSpace(c.Error) ? "Сервер отклонил команду установки ключа." : c.Error.Trim());
                });
            }
        }

        // Option B: Deploy via saved SSH bookmark (supports Jump Host too)
        if (!string.IsNullOrWhiteSpace(bookmarkId))
        {
            var bm = _storage.Data.Bookmarks.FirstOrDefault(b => b.Id == bookmarkId)
                ?? throw new InvalidOperationException("Закладка не найдена.");
            if (bm.Protocol != ProtocolType.Ssh)
                throw new InvalidOperationException("Выбранная закладка не использует SSH.");

            var req = new ConnectRequest
            {
                BookmarkId = bm.Id,
                JumpHostBookmarkId = bm.JumpHostBookmarkId,
                Protocol = ProtocolType.Ssh,
                Host = bm.Host,
                Port = bm.Port > 0 ? bm.Port : 22,
                Username = bm.Username,
                PrivateKeyPath = bm.PrivateKeyPath
            };
            var creds = _resolver.Resolve(req);
            if (string.IsNullOrWhiteSpace(creds.Username))
                throw new InvalidOperationException($"Для закладки «{bm.Name}» не указан логин SSH.");

            return await Task.Run(() =>
            {
                SshClient? jumpClient = null;
                ForwardedPortLocal? jumpFwd = null;
                try
                {
                    string targetHost = bm.Host;
                    int targetPort = bm.Port > 0 ? bm.Port : 22;

                    if (!string.IsNullOrWhiteSpace(bm.JumpHostBookmarkId) && bm.JumpHostBookmarkId != bm.Id)
                    {
                        var jBm = _storage.Data.Bookmarks.FirstOrDefault(b => b.Id == bm.JumpHostBookmarkId);
                        if (jBm != null && jBm.Protocol == ProtocolType.Ssh)
                        {
                            var jCreds = _resolver.Resolve(new ConnectRequest
                            {
                                BookmarkId = jBm.Id,
                                Protocol = ProtocolType.Ssh,
                                Host = jBm.Host,
                                Port = jBm.Port > 0 ? jBm.Port : 22,
                                Username = jBm.Username,
                                PrivateKeyPath = jBm.PrivateKeyPath
                            });
                            jumpClient = new SshClient(SshTerminalSession.BuildConnectionInfo(jBm.Host, jBm.Port > 0 ? jBm.Port : 22, jCreds));
                            jumpClient.HostKeyReceived += (_, e) => e.CanTrust = true;
                            jumpClient.Connect();
                            jumpFwd = new ForwardedPortLocal("127.0.0.1", 0, targetHost, (uint)targetPort);
                            jumpClient.AddForwardedPort(jumpFwd);
                            jumpFwd.Start();
                            targetHost = "127.0.0.1";
                            targetPort = (int)jumpFwd.BoundPort;
                        }
                    }

                    using var client = new SshClient(SshTerminalSession.BuildConnectionInfo(targetHost, targetPort, creds));
                    client.HostKeyReceived += (_, e) => e.CanTrust = true;
                    client.Connect();
                    using var c = client.CreateCommand(cmd);
                    c.CommandTimeout = TimeSpan.FromSeconds(15);
                    string output = c.Execute();
                    client.Disconnect();
                    if (output.Contains("AURATERM_KEY_OK") || c.ExitStatus == 0)
                        return $"Ключ установлен на «{bm.Name}» ({bm.Host}) в ~/.ssh/authorized_keys.";
                    throw new InvalidOperationException(string.IsNullOrWhiteSpace(c.Error) ? "Не удалось записать ключ." : c.Error.Trim());
                }
                finally
                {
                    try { jumpFwd?.Stop(); jumpFwd?.Dispose(); } catch { }
                    try { jumpClient?.Disconnect(); jumpClient?.Dispose(); } catch { }
                }
            });
        }

        throw new ArgumentException("Выберите активную SSH-вкладку или SSH-закладку для установки ключа.");
    }

    private static string FindSshKeygen()
    {
        var candidates = new[]
        {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "OpenSSH", "ssh-keygen.exe"),
            @"C:\Program Files\Git\usr\bin\ssh-keygen.exe"
        };
        foreach (var c in candidates)
            if (File.Exists(c)) return c;
        return string.Empty;
    }

    private static string SanitizeFileName(string name)
    {
        var invalid = Path.GetInvalidFileNameChars();
        var sb = new StringBuilder(name.Length);
        foreach (char ch in name.Trim())
        {
            if (ch == ' ' || invalid.Contains(ch)) sb.Append('_');
            else sb.Append(ch);
        }
        var res = sb.ToString().Trim('_');
        return string.IsNullOrEmpty(res) ? "auraterm_key" : res;
    }

    private static string ExportOpenSshRsaPublicKey(RSA rsa, string comment)
    {
        var p = rsa.ExportParameters(false);
        using var ms = new MemoryStream();
        WriteSshString(ms, Encoding.ASCII.GetBytes("ssh-rsa"));
        WriteSshMpInt(ms, p.Exponent!);
        WriteSshMpInt(ms, p.Modulus!);
        return $"ssh-rsa {Convert.ToBase64String(ms.ToArray())} {comment}";
    }

    private static void WriteSshString(Stream s, byte[] data)
    {
        uint len = (uint)data.Length;
        s.WriteByte((byte)(len >> 24));
        s.WriteByte((byte)(len >> 16));
        s.WriteByte((byte)(len >> 8));
        s.WriteByte((byte)(len & 0xFF));
        s.Write(data, 0, data.Length);
    }

    private static void WriteSshMpInt(Stream s, byte[] data)
    {
        if (data.Length > 0 && (data[0] & 0x80) != 0)
        {
            var prefixed = new byte[data.Length + 1];
            Buffer.BlockCopy(data, 0, prefixed, 1, data.Length);
            WriteSshString(s, prefixed);
        }
        else
        {
            WriteSshString(s, data);
        }
    }
}
