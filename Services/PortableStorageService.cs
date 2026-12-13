using System.IO;
using System.Text.Json;
using AuraTerm.Models;

namespace AuraTerm.Services;

public class PortableStorageService
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private readonly object _lock = new();
    private readonly string _vaultFilePath;
    public string DataDirectory { get; }
    public PortableCryptoService Crypto { get; }
    public AppVaultData Data { get; private set; } = new();

    public PortableStorageService(string? customDataDir = null)
    {
        DataDirectory = customDataDir ?? Path.Combine(AppContext.BaseDirectory, "data");
        Directory.CreateDirectory(DataDirectory);
        _vaultFilePath = Path.Combine(DataDirectory, "vault.json");
        Crypto = new PortableCryptoService(DataDirectory);
        Load();
    }

    public void Load()
    {
        lock (_lock)
        {
            if (File.Exists(_vaultFilePath))
            {
                try
                {
                    var json = File.ReadAllText(_vaultFilePath);
                    Data = JsonSerializer.Deserialize<AppVaultData>(json, JsonOptions) ?? new AppVaultData();
                }
                catch
                {
                    Data = CreateDefaultData();
                }
            }
            else
            {
                Data = CreateDefaultData();
                SaveInternal();
            }

            Data.Settings.MasterPasswordEnabled = Crypto.IsMasterPasswordEnabled;
            if (Data.Settings.HighlightRules == null || Data.Settings.HighlightRules.Count == 0)
            {
                Data.Settings.HighlightRules = CreateDefaultHighlightRules();
            }
            EnsureDefaultProfile(Data.Settings);
        }
    }

    public static void EnsureDefaultProfile(AppSettings settings)
    {
        settings.Profiles ??= new List<WorkspaceProfile>();
        if (!settings.Profiles.Any(p => string.Equals(p.Id, "default", StringComparison.OrdinalIgnoreCase)))
        {
            settings.Profiles.Insert(0, new WorkspaceProfile { Id = "default", Name = "Основной", Color = "#4F8CFF" });
        }
        if (string.IsNullOrWhiteSpace(settings.ActiveProfileId) ||
            !settings.Profiles.Any(p => string.Equals(p.Id, settings.ActiveProfileId, StringComparison.OrdinalIgnoreCase)))
        {
            settings.ActiveProfileId = "default";
        }
        settings.CustomHotkeys ??= new Dictionary<string, string>();
    }

    public static bool MatchesProfile(string? itemProfileId, string? activeProfileId)
    {
        var active = string.IsNullOrWhiteSpace(activeProfileId) ? "default" : activeProfileId.Trim();
        var pid = string.IsNullOrWhiteSpace(itemProfileId) ? "default" : itemProfileId.Trim();
        return pid == "*" || string.Equals(pid, active, StringComparison.OrdinalIgnoreCase);
    }

    public void Save()
    {
        lock (_lock)
        {
            Data.Settings.MasterPasswordEnabled = Crypto.IsMasterPasswordEnabled;
            SaveInternal();
        }
    }

    private void SaveInternal()
    {
        var tmp = _vaultFilePath + ".tmp";
        var json = JsonSerializer.Serialize(Data, JsonOptions);
        File.WriteAllText(tmp, json);
        File.Move(tmp, _vaultFilePath, overwrite: true);
    }

    public void RecordRecentHost(string host, int port, ProtocolType protocol)
    {
        if (string.IsNullOrWhiteSpace(host) || protocol == ProtocolType.Local)
            return;

        lock (_lock)
        {
            int maxRecent = Data.Settings?.MaxRecentHosts ?? 15;
            if (maxRecent <= 0)
            {
                if (Data.RecentHosts.Count > 0)
                {
                    Data.RecentHosts.Clear();
                    SaveInternal();
                }
                return;
            }

            Data.RecentHosts.RemoveAll(r =>
                string.Equals(r.Host, host, StringComparison.OrdinalIgnoreCase) &&
                r.Port == port &&
                r.Protocol == protocol);

            Data.RecentHosts.Insert(0, new RecentHost
            {
                Host = host,
                Port = port,
                Protocol = protocol,
                LastConnectedUtc = DateTime.UtcNow
            });

            if (Data.RecentHosts.Count > maxRecent)
                Data.RecentHosts.RemoveRange(maxRecent, Data.RecentHosts.Count - maxRecent);

            SaveInternal();
        }
    }

    public void RemoveRecentHost(string host, int port, ProtocolType protocol)
    {
        lock (_lock)
        {
            int removed = Data.RecentHosts.RemoveAll(r =>
                string.Equals(r.Host, host, StringComparison.OrdinalIgnoreCase) &&
                r.Port == port &&
                r.Protocol == protocol);
            if (removed > 0)
                SaveInternal();
        }
    }

    public void ClearRecentHosts()
    {
        lock (_lock)
        {
            if (Data.RecentHosts.Count > 0)
            {
                Data.RecentHosts.Clear();
                SaveInternal();
            }
        }
    }

    public void EnableMasterPassword(string password)
    {
        lock (_lock)
        {
            Crypto.EnableMasterPassword(password, reencrypt =>
            {
                foreach (var b in Data.Bookmarks)
                    b.PasswordEncrypted = reencrypt(b.PasswordEncrypted);
                foreach (var r in Data.SubnetRules)
                    r.PasswordEncrypted = reencrypt(r.PasswordEncrypted);
            });
            Data.Settings.MasterPasswordEnabled = true;
            SaveInternal();
        }
    }

    public void DisableMasterPassword()
    {
        lock (_lock)
        {
            Crypto.DisableMasterPassword(reencrypt =>
            {
                foreach (var b in Data.Bookmarks)
                    b.PasswordEncrypted = reencrypt(b.PasswordEncrypted);
                foreach (var r in Data.SubnetRules)
                    r.PasswordEncrypted = reencrypt(r.PasswordEncrypted);
            });
            Data.Settings.MasterPasswordEnabled = false;
            SaveInternal();
        }
    }

    public void ResetSettingsOnly()
    {
        lock (_lock)
        {
            var preservedCustomThemes = Data.Settings?.CustomThemes ?? new List<CustomThemeDefinition>();
            var preservedProfiles = Data.Settings?.Profiles ?? new List<WorkspaceProfile>();
            var preservedActiveProfile = Data.Settings?.ActiveProfileId ?? "default";
            var fresh = new AppSettings
            {
                HighlightRules = CreateDefaultHighlightRules(),
                CustomThemes = preservedCustomThemes,
                Profiles = preservedProfiles,
                ActiveProfileId = preservedActiveProfile,
                MasterPasswordEnabled = Crypto.IsMasterPasswordEnabled
            };
            EnsureDefaultProfile(fresh);
            Data.Settings = fresh;
            SaveInternal();
        }
    }

    public void FactoryResetAll()
    {
        lock (_lock)
        {
            Data.Bookmarks.Clear();
            Data.SubnetRules.Clear();
            Data.Macros.Clear();
            Data.RecentHosts.Clear();

            if (Crypto.IsMasterPasswordEnabled && Crypto.IsUnlocked)
            {
                try { Crypto.DisableMasterPassword(_ => { }); } catch { }
            }

            Data = new AppVaultData
            {
                Settings = new AppSettings
                {
                    HighlightRules = CreateDefaultHighlightRules(),
                    MasterPasswordEnabled = Crypto.IsMasterPasswordEnabled
                }
            };
            EnsureDefaultProfile(Data.Settings);
            SaveInternal();

            try
            {
                var logsDir = Path.Combine(DataDirectory, "logs");
                if (Directory.Exists(logsDir))
                {
                    foreach (var f in Directory.GetFiles(logsDir))
                    {
                        try { File.Delete(f); } catch { }
                    }
                }
            }
            catch { }
        }
    }

    private static List<HighlightRule> CreateDefaultHighlightRules() => new()
    {
        new() { Name = "IPv4-адреса", Pattern = @"\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?\b", Color = "#64D2FF", Bold = true, Enabled = true },
        new() { Name = "MAC-адреса", Pattern = @"\b(?:[0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}\b|\b[0-9a-fA-F]{4}\.[0-9a-fA-F]{4}\.[0-9a-fA-F]{4}\b", Color = "#BF5AF2", Bold = true, Enabled = true },
        new() { Name = "Ошибки / Down / Fail", Pattern = @"\b(error|failed|fail|down|denied|refused|timeout|unreachable|critical)\b", Color = "#FF453A", Bold = true, Enabled = true },
        new() { Name = "Успех / Up / OK", Pattern = @"\b(up|ok|connected|established|active|enabled|success|online)\b", Color = "#30D158", Bold = false, Enabled = true },
        new() { Name = "Предупреждения", Pattern = @"\b(warn|warning|deprecated|pending)\b", Color = "#FFD60A", Bold = false, Enabled = true }
    };

    private static AppVaultData CreateDefaultData()
    {
        return new AppVaultData
        {
            Settings = new AppSettings(),
            Macros = new List<MacroDefinition>
            {
                new()
                {
                    Name = "Enable → Config",
                    Folder = "Сеть",
                    Description = "Пример пошагового макроса: enable, пауза 60 мс, Enter, config, Enter",
                    Steps = new List<MacroStep>
                    {
                        new() { Type = MacroStepType.Text, Text = "enable", KeystrokeDelayMs = 0 },
                        new() { Type = MacroStepType.Sleep, SleepMs = 60 },
                        new() { Type = MacroStepType.KeyPress, KeyName = "RETURN" },
                        new() { Type = MacroStepType.Sleep, SleepMs = 120 },
                        new() { Type = MacroStepType.Text, Text = "config", KeystrokeDelayMs = 0 },
                        new() { Type = MacroStepType.KeyPress, KeyName = "RETURN" }
                    }
                },
                new()
                {
                    Name = "Show running-config",
                    Folder = "Сеть",
                    Description = "Показать текущую конфигурацию устройства",
                    Steps = new List<MacroStep>
                    {
                        new() { Type = MacroStepType.Text, Text = "show running-config", KeystrokeDelayMs = 0 },
                        new() { Type = MacroStepType.KeyPress, KeyName = "RETURN" }
                    }
                }
            }
        };
    }
}
