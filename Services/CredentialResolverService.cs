using System.Net;
using System.Net.Sockets;
using AuraTerm.Models;
using ProtocolType = AuraTerm.Models.ProtocolType;

namespace AuraTerm.Services;

public record IpMatchResult(bool IsMatch, ulong RangeSize);

/// <summary>
/// Resolves credentials using strict hierarchy:
/// 1. Explicit manual credentials provided in the ConnectRequest
/// 2. Specific Bookmark (by BookmarkId, or exact Host + Protocol match)
/// 3. Subnet/Range/Wildcard Rules (most specific mask/smallest range first, protocol-specific over "All", PriorityBoost)
/// 4. None (interactive manual prompt)
/// </summary>
public class CredentialResolverService
{
    private readonly PortableStorageService _storage;

    public CredentialResolverService(PortableStorageService storage)
    {
        _storage = storage;
    }

    public ResolvedCredentials Resolve(ConnectRequest request)
    {
        // 1. Explicit manual credentials supplied directly
        if (!string.IsNullOrEmpty(request.Username) ||
            !string.IsNullOrEmpty(request.Password) ||
            !string.IsNullOrEmpty(request.PrivateKeyPath))
        {
            return new ResolvedCredentials
            {
                Source = "Manual",
                RuleName = "Ручной ввод",
                Username = request.Username ?? string.Empty,
                Password = request.Password ?? string.Empty,
                PrivateKeyPath = request.PrivateKeyPath ?? string.Empty
            };
        }

        // 2. Bookmark by explicit ID
        if (!string.IsNullOrEmpty(request.BookmarkId))
        {
            var bm = _storage.Data.Bookmarks.FirstOrDefault(b => b.Id == request.BookmarkId);
            if (bm != null && HasStoredCreds(bm))
            {
                return FromBookmark(bm);
            }
        }

        // 2b. Exact Host + Protocol match in Bookmarks (highest priority over subnet rules)
        var activeProfile = _storage.Data.Settings?.ActiveProfileId ?? "default";
        if (!string.IsNullOrWhiteSpace(request.Host))
        {
            var exactBookmark = _storage.Data.Bookmarks.FirstOrDefault(b =>
                PortableStorageService.MatchesProfile(b.ProfileId, activeProfile) &&
                string.Equals(b.Host.Trim(), request.Host.Trim(), StringComparison.OrdinalIgnoreCase) &&
                b.Protocol == request.Protocol &&
                (request.Port <= 0 || b.Port == request.Port) &&
                HasStoredCreds(b));

            if (exactBookmark != null)
            {
                return FromBookmark(exactBookmark);
            }
        }

        // 3. Subnet / CIDR / Wildcard / Range rules
        var hostIp = TryParseIPv4(request.Host);
        if (hostIp.HasValue)
        {
            var matched = _storage.Data.SubnetRules
                .Where(r => r.Enabled &&
                    PortableStorageService.MatchesProfile(r.ProfileId, activeProfile) &&
                    ProtocolMatches(r, request.Protocol))
                .Select(r => new { Rule = r, Match = MatchIpAgainstPattern(hostIp.Value, r.Pattern) })
                .Where(x => x.Match.IsMatch)
                .OrderBy(x => x.Match.RangeSize)                       // Most specific mask/range wins (/32 < /24 < /16)
                .ThenBy(x => x.Rule.ApplyToAllProtocols ? 1 : 0)       // Protocol-specific beats "All"
                .ThenByDescending(x => x.Rule.PriorityBoost)           // Optional manual priority
                .FirstOrDefault();

            if (matched != null)
            {
                var r = matched.Rule;
                return new ResolvedCredentials
                {
                    Source = "SubnetRule",
                    RuleName = string.IsNullOrWhiteSpace(r.Name) ? r.Pattern : r.Name,
                    MatchedPattern = r.Pattern,
                    Username = r.Username,
                    Password = _storage.Crypto.Decrypt(r.PasswordEncrypted),
                    PrivateKeyPath = r.PrivateKeyPath,
                    LoginPromptRegex = string.IsNullOrWhiteSpace(r.LoginPromptRegex)
                        ? @"(?i)(login|username|user name|user)\s*:\s*$"
                        : r.LoginPromptRegex,
                    PasswordPromptRegex = string.IsNullOrWhiteSpace(r.PasswordPromptRegex)
                        ? @"(?i)(password|passcode|passwd)\s*:\s*$"
                        : r.PasswordPromptRegex,
                    PostLoginMacroId = r.PostLoginMacroId ?? string.Empty,
                    PostLoginMacroDelayMs = r.PostLoginMacroDelayMs > 0 ? r.PostLoginMacroDelayMs : 700
                };
            }
        }

        return new ResolvedCredentials { Source = "None" };
    }

    public static bool ValidatePattern(string pattern, out string error)
    {
        error = string.Empty;
        if (string.IsNullOrWhiteSpace(pattern))
        {
            error = "Укажите IP, подсеть CIDR (10.0.0.0/16), маску (10.0.*.*) или диапазон.";
            return false;
        }

        var trimmed = pattern.Trim();
        // Test with a dummy IP to verify syntax parsing
        if (TryParseCidr(trimmed, out _, out _) ||
            TryParseRange(trimmed, out _, out _) ||
            TryParseWildcard(trimmed, out _) ||
            TryParseIPv4(trimmed).HasValue)
        {
            return true;
        }

        error = "Некорректный формат. Примеры: 10.0.0.0/16, 10.0.*.*, 10.0.0.1-10.0.255.254, 192.168.1.1";
        return false;
    }

    public static IpMatchResult MatchIpAgainstPattern(uint ip, string pattern)
    {
        if (string.IsNullOrWhiteSpace(pattern))
            return new IpMatchResult(false, ulong.MaxValue);

        // Allow comma/semicolon-separated multiple patterns in one rule
        var parts = pattern.Split(new[] { ',', ';' }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        IpMatchResult best = new(false, ulong.MaxValue);

        foreach (var part in parts)
        {
            var res = MatchSinglePattern(ip, part);
            if (res.IsMatch && res.RangeSize < best.RangeSize)
                best = res;
        }

        return best;
    }

    private static IpMatchResult MatchSinglePattern(uint ip, string pattern)
    {
        // 1. CIDR: e.g. 10.0.0.0/16
        if (TryParseCidr(pattern, out var network, out var prefixLen))
        {
            uint mask = prefixLen == 0 ? 0u : uint.MaxValue << (32 - prefixLen);
            bool match = (ip & mask) == (network & mask);
            ulong size = prefixLen == 0 ? (1UL << 32) : (1UL << (32 - prefixLen));
            return new IpMatchResult(match, size);
        }

        // 2. Explicit IP Range: e.g. 10.0.0.1-10.0.255.254
        if (TryParseRange(pattern, out var startIp, out var endIp))
        {
            bool match = ip >= startIp && ip <= endIp;
            ulong size = (ulong)(endIp - startIp) + 1UL;
            return new IpMatchResult(match, size);
        }

        // 3. Wildcard / octet range: e.g. 10.0.*.* or 10.0.10-20.*
        if (TryParseWildcard(pattern, out var octetBounds))
        {
            byte[] octets =
            {
                (byte)((ip >> 24) & 0xFF),
                (byte)((ip >> 16) & 0xFF),
                (byte)((ip >> 8) & 0xFF),
                (byte)(ip & 0xFF)
            };

            bool match = true;
            ulong size = 1;
            for (int i = 0; i < 4; i++)
            {
                var (min, max) = octetBounds[i];
                if (octets[i] < min || octets[i] > max)
                    match = false;
                size *= (ulong)(max - min + 1);
            }

            return new IpMatchResult(match, size);
        }

        // 4. Single IPv4: e.g. 192.168.1.1
        var single = TryParseIPv4(pattern);
        if (single.HasValue)
        {
            return new IpMatchResult(ip == single.Value, 1UL);
        }

        return new IpMatchResult(false, ulong.MaxValue);
    }

    private static bool ProtocolMatches(SubnetRule rule, ProtocolType protocol)
    {
        if (rule.ApplyToAllProtocols)
            return true;
        return rule.Protocols.Contains(protocol);
    }

    private bool HasStoredCreds(Bookmark b) =>
        !string.IsNullOrEmpty(b.Username) ||
        !string.IsNullOrEmpty(b.PasswordEncrypted) ||
        !string.IsNullOrEmpty(b.PrivateKeyPath);

    private ResolvedCredentials FromBookmark(Bookmark b) => new()
    {
        Source = "Bookmark",
        RuleName = string.IsNullOrWhiteSpace(b.Name) ? b.Host : b.Name,
        MatchedPattern = b.Host,
        Username = b.Username,
        Password = _storage.Crypto.Decrypt(b.PasswordEncrypted),
        PrivateKeyPath = b.PrivateKeyPath,
        PostLoginMacroId = b.PostLoginMacroId ?? string.Empty,
        PostLoginMacroDelayMs = b.PostLoginMacroDelayMs > 0 ? b.PostLoginMacroDelayMs : 700
    };

    public static uint? TryParseIPv4(string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
            return null;

        if (!IPAddress.TryParse(text.Trim(), out var ip) || ip.AddressFamily != AddressFamily.InterNetwork)
            return null;

        var bytes = ip.GetAddressBytes();
        return ((uint)bytes[0] << 24) | ((uint)bytes[1] << 16) | ((uint)bytes[2] << 8) | bytes[3];
    }

    private static bool TryParseCidr(string pattern, out uint network, out int prefixLen)
    {
        network = 0;
        prefixLen = 0;
        int slash = pattern.IndexOf('/');
        if (slash <= 0) return false;

        var ipPart = pattern[..slash].Trim();
        var maskPart = pattern[(slash + 1)..].Trim();

        var parsedIp = TryParseIPv4(ipPart);
        if (!parsedIp.HasValue) return false;

        // Support both /16 and /255.255.0.0 subnet mask notation!
        if (int.TryParse(maskPart, out int bits) && bits >= 0 && bits <= 32)
        {
            network = parsedIp.Value;
            prefixLen = bits;
            return true;
        }

        var maskIp = TryParseIPv4(maskPart);
        if (maskIp.HasValue)
        {
            // Verify contiguous mask bits
            uint inv = ~maskIp.Value;
            if ((inv & (inv + 1)) == 0)
            {
                int count = 0;
                uint m = maskIp.Value;
                while ((m & 0x80000000u) != 0)
                {
                    count++;
                    m <<= 1;
                }
                network = parsedIp.Value;
                prefixLen = count;
                return true;
            }
        }

        return false;
    }

    private static bool TryParseRange(string pattern, out uint startIp, out uint endIp)
    {
        startIp = 0;
        endIp = 0;
        int dash = pattern.IndexOf('-');
        if (dash <= 0) return false;

        var left = pattern[..dash].Trim();
        var right = pattern[(dash + 1)..].Trim();

        var a = TryParseIPv4(left);
        var b = TryParseIPv4(right);
        if (!a.HasValue || !b.HasValue || a.Value > b.Value)
            return false;

        startIp = a.Value;
        endIp = b.Value;
        return true;
    }

    private static bool TryParseWildcard(string pattern, out (byte Min, byte Max)[] bounds)
    {
        bounds = Array.Empty<(byte, byte)>();
        if (!pattern.Contains('*') && !pattern.Contains('-'))
            return false;

        var parts = pattern.Split('.');
        if (parts.Length != 4)
            return false;

        var parsed = new (byte, byte)[4];
        for (int i = 0; i < 4; i++)
        {
            var p = parts[i].Trim();
            if (p == "*")
            {
                parsed[i] = (0, 255);
            }
            else if (p.Contains('-'))
            {
                var sub = p.Split('-');
                if (sub.Length != 2 || !byte.TryParse(sub[0], out byte lo) || !byte.TryParse(sub[1], out byte hi) || lo > hi)
                    return false;
                parsed[i] = (lo, hi);
            }
            else if (byte.TryParse(p, out byte exact))
            {
                parsed[i] = (exact, exact);
            }
            else
            {
                return false;
            }
        }

        bounds = parsed;
        return true;
    }
}
