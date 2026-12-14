using System.Net.Http;
using System.Reflection;
using System.Text.Json;

namespace AuraTerm.Services;

public class UpdateCheckerService
{
    private const string LatestReleaseApiUrl = "https://api.github.com/repos/Corvus-Malus/AuraTerm/releases/latest";
    private const string ReleasesPageUrl = "https://github.com/Corvus-Malus/AuraTerm/releases";

    private static readonly HttpClient Http = new()
    {
        Timeout = TimeSpan.FromSeconds(6)
    };

    static UpdateCheckerService()
    {
        Http.DefaultRequestHeaders.UserAgent.ParseAdd("AuraTerm-UpdateChecker/2.3");
        Http.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
    }

    public static string GetCurrentVersion()
    {
        var v = Assembly.GetExecutingAssembly().GetName().Version;
        if (v == null) return "2.3.0";
        return $"{v.Major}.{v.Minor}.{Math.Max(0, v.Build)}";
    }

    public async Task<object> CheckAsync()
    {
        string current = GetCurrentVersion();
        try
        {
            using var resp = await Http.GetAsync(LatestReleaseApiUrl);
            if (!resp.IsSuccessStatusCode)
            {
                return new
                {
                    ok = false,
                    currentVersion = current,
                    updateAvailable = false,
                    error = $"GitHub API вернул HTTP {(int)resp.StatusCode}"
                };
            }

            string json = await resp.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;

            string tag = root.TryGetProperty("tag_name", out var tEl) ? (tEl.GetString() ?? "") : "";
            string latest = tag.TrimStart('v', 'V').Trim();
            string htmlUrl = root.TryGetProperty("html_url", out var uEl) ? (uEl.GetString() ?? ReleasesPageUrl) : ReleasesPageUrl;
            string name = root.TryGetProperty("name", out var nEl) ? (nEl.GetString() ?? tag) : tag;
            string body = root.TryGetProperty("body", out var bEl) ? (bEl.GetString() ?? "") : "";

            string downloadUrl = htmlUrl;
            if (root.TryGetProperty("assets", out var assetsEl) && assetsEl.ValueKind == JsonValueKind.Array)
            {
                foreach (var a in assetsEl.EnumerateArray())
                {
                    string aName = a.TryGetProperty("name", out var anEl) ? (anEl.GetString() ?? "") : "";
                    if (aName.EndsWith(".zip", StringComparison.OrdinalIgnoreCase))
                    {
                        downloadUrl = a.TryGetProperty("browser_download_url", out var dlEl) ? (dlEl.GetString() ?? htmlUrl) : htmlUrl;
                        break;
                    }
                }
            }

            bool isNewer = IsVersionNewer(current, latest);
            return new
            {
                ok = true,
                currentVersion = current,
                latestVersion = latest,
                updateAvailable = isNewer,
                releaseName = name,
                releaseUrl = htmlUrl,
                downloadUrl,
                notes = body.Length > 1500 ? body[..1500] + "…" : body
            };
        }
        catch (Exception ex)
        {
            return new
            {
                ok = false,
                currentVersion = current,
                updateAvailable = false,
                error = ex.Message
            };
        }
    }

    private static bool IsVersionNewer(string current, string latest)
    {
        if (Version.TryParse(NormalizeVer(current), out var cv) && Version.TryParse(NormalizeVer(latest), out var lv))
        {
            return lv > cv;
        }
        return false;
    }

    private static string NormalizeVer(string raw)
    {
        var cleaned = (raw ?? "").Trim().TrimStart('v', 'V').Split('-')[0];
        var parts = cleaned.Split('.');
        if (parts.Length == 2) return cleaned + ".0";
        return cleaned;
    }
}
