using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Windows;
using AuraTerm.Models;
using Microsoft.Win32;

namespace AuraTerm.Services;

public class BridgeService
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    private readonly PortableStorageService _storage;
    private readonly CredentialResolverService _resolver;
    private readonly SessionManager _sessions;
    private readonly MacroRunnerService _macroRunner;
    private readonly SftpBrowserService _sftp;
    private readonly ServerMonitorService _monitor;
    private readonly SshTunnelService _tunnels;
    private readonly FileServerService _fileServer;
    private readonly SshKeyService _sshKeys;
    private readonly CompetitorImportService _competitorImport;
    private readonly UpdateCheckerService _updateChecker;
    private readonly NetworkDiagnosticsService _netDiag;
    private readonly Action<string> _postJson;
    private readonly Action<string> _windowAction;
    private readonly Action<string, double?, double?>? _detachWindowAction;
    private readonly string? _initialConnectJson;
    private readonly string? _initialUri;

    public BridgeService(
        PortableStorageService storage,
        CredentialResolverService resolver,
        SessionManager sessions,
        MacroRunnerService macroRunner,
        SftpBrowserService sftp,
        ServerMonitorService monitor,
        SshTunnelService tunnels,
        FileServerService fileServer,
        SshKeyService sshKeys,
        Action<string> postJson,
        Action<string> windowAction,
        Action<string, double?, double?>? detachWindowAction = null,
        string? initialConnectJson = null,
        string? initialUri = null)
    {
        _storage = storage;
        _resolver = resolver;
        _sessions = sessions;
        _macroRunner = macroRunner;
        _sftp = sftp;
        _monitor = monitor;
        _tunnels = tunnels;
        _fileServer = fileServer;
        _sshKeys = sshKeys;
        _competitorImport = new CompetitorImportService(storage);
        _updateChecker = new UpdateCheckerService();
        _netDiag = new NetworkDiagnosticsService();
        _postJson = postJson;
        _windowAction = windowAction;
        _detachWindowAction = detachWindowAction;
        _initialConnectJson = initialConnectJson;
        _initialUri = initialUri;

        _sessions.SessionDataReceived += (sessionId, data) =>
            Emit("termData", new { sessionId, data });

        _sessions.SessionStatusChanged += (sessionId, status, message, title, authSource, authRuleName) =>
            Emit("termStatus", new { sessionId, status, message, title, authSource, authRuleName });

        _sessions.SessionPostLoginMacroRequested += (session, macroId, delayMs) =>
        {
            _ = Task.Run(async () =>
            {
                await Task.Delay(delayMs);
                if (session.IsConnected)
                {
                    await _macroRunner.RunMacroAsync(macroId, session);
                }
            });
        };

        _sessions.SessionInlinePostLoginMacroRequested += (session, steps, delayMs, label) =>
        {
            _ = Task.Run(async () =>
            {
                await Task.Delay(delayMs);
                if (session.IsConnected && steps.Count > 0)
                {
                    var inlineMacro = new MacroDefinition
                    {
                        Id = "__inline__",
                        Name = string.IsNullOrWhiteSpace(label) ? "Кастомный макрос" : $"Макрос ({label})",
                        Steps = steps
                    };
                    await _macroRunner.RunMacroDefinitionAsync(inlineMacro, session);
                }
            });
        };

        _macroRunner.MacroProgress += (sessionId, macroId, running, stepIndex, message) =>
            Emit("macroStatus", new { sessionId, macroId, running, stepIndex, message });

        _tunnels.TunnelStatusChanged += (tunnelId, running, message) =>
            Emit("tunnelStatus", new { tunnelId, running, message, statuses = _tunnels.GetStatuses() });

        _fileServer.StatusChanged += status =>
            Emit("fileServerStatus", status);

        _netDiag.DiagnosticEvent += ev =>
            Emit("netDiagEvent", ev);
    }

    public async Task HandleMessageAsync(string rawJson, List<string>? droppedFilePaths = null)
    {
        try
        {
            using var doc = JsonDocument.Parse(rawJson);
            var root = doc.RootElement;
            string action = root.GetProperty("action").GetString() ?? string.Empty;
            string? reqId = root.TryGetProperty("reqId", out var idProp) ? idProp.GetString() : null;
            JsonElement payload = root.TryGetProperty("payload", out var p) ? p : default;

            object? result = action switch
            {
                "init" => BuildStatePayload(),
                "unlockVault" => HandleUnlockVault(payload),
                "enableMasterPassword" => HandleEnableMasterPassword(payload),
                "disableMasterPassword" => HandleDisableMasterPassword(),
                "saveSettings" => HandleSaveSettings(payload),
                "saveProfile" => HandleSaveProfile(payload),
                "deleteProfile" => HandleDeleteProfile(payload),
                "resetSettings" => HandleResetSettings(),
                "factoryReset" => HandleFactoryReset(),
                "exportData" => HandleExportData(payload),
                "pickImportFile" => HandlePickImportFile(),
                "applyImport" => HandleApplyImport(payload),
                "deleteRecentHost" => HandleDeleteRecentHost(payload),
                "clearRecentHosts" => HandleClearRecentHosts(),
                "getLogStats" => HandleGetLogStats(),
                "clearSessionLogs" => HandleClearSessionLogs(),
                "deleteSessionLog" => HandleDeleteSessionLog(payload),
                "pickLogsDirectory" => HandlePickLogsDirectory(),
                "openLogsFolder" => HandleOpenLogsFolder(),
                "searchSessionLogs" => HandleSearchSessionLogs(payload),
                "readSessionLog" => HandleReadSessionLog(payload),
                "listSessionLogs" => HandleListSessionLogs(),
                "fileServerStatus" => _fileServer.GetStatus(),
                "fileServerStartTftp" => HandleFileServerStartTftp(payload),
                "fileServerStopTftp" => _fileServer.StopTftp(),
                "fileServerStartHttp" => HandleFileServerStartHttp(payload),
                "fileServerStopHttp" => _fileServer.StopHttp(),
                "fileServerPickRoot" => HandleFileServerPickRoot(),
                "fileServerOpenRoot" => HandleFileServerOpenRoot(),
                "fileServerClearLog" => HandleFileServerClearLog(),
                "sshKeyList" => new { keys = _sshKeys.ListKeys(), portableDir = _sshKeys.PortableKeysDirectory },
                "sshKeyGenerate" => await HandleSshKeyGenerateAsync(payload),
                "sshKeyDelete" => HandleSshKeyDelete(payload),
                "sshKeyDeploy" => await HandleSshKeyDeployAsync(payload),
                "sshKeyOpenFolder" => HandleSshKeyOpenFolder(),
                "detectCompetitorSources" => _competitorImport.DetectSources(),
                "importCompetitor" => HandleImportCompetitor(payload),
                "checkForUpdates" => await _updateChecker.CheckAsync(),
                "pickFolder" => HandlePickFolder(payload),
                "netDiagGetSubnets" => _netDiag.GetLocalSubnets(),
                "netDiagScanSubnet" => HandleNetDiagScanSubnet(payload),
                "netDiagScanPorts" => HandleNetDiagScanPorts(payload),
                "netDiagStop" => _netDiag.CancelActiveScan(),
                "netDiagWol" => HandleNetDiagWol(payload),
                "netDiagLocalPorts" => _netDiag.GetLocalOpenPorts(),
                "registerUriProtocol" => HandleRegisterUriProtocol(),
                "unregisterUriProtocol" => HandleUnregisterUriProtocol(),
                "registerExplorerMenu" => HandleRegisterExplorerMenu(),
                "unregisterExplorerMenu" => HandleUnregisterExplorerMenu(),
                "openExtensionFolder" => HandleOpenExtensionFolder(),
                "saveBookmark" => HandleSaveBookmark(payload),
                "deleteBookmark" => HandleDeleteBookmark(payload),
                "reorderBookmarks" => HandleReorderBookmarks(payload),
                "renameBookmarkGroup" => HandleRenameBookmarkGroup(payload),
                "saveTextFile" => HandleSaveTextFile(payload),
                "getBookmarkSecret" => HandleGetBookmarkSecret(payload),
                "saveSubnetRule" => HandleSaveSubnetRule(payload),
                "deleteSubnetRule" => HandleDeleteSubnetRule(payload),
                "reorderSubnetRules" => HandleReorderSubnetRules(payload),
                "getSubnetRuleSecret" => HandleGetSubnetRuleSecret(payload),
                "testSubnetMatch" => HandleTestSubnetMatch(payload),
                "saveMacro" => HandleSaveMacro(payload),
                "deleteMacro" => HandleDeleteMacro(payload),
                "reorderMacros" => HandleReorderMacros(payload),
                "renameMacroFolder" => HandleRenameMacroFolder(payload),
                "runMacro" => await HandleRunMacroAsync(payload),
                "cancelMacro" => HandleCancelMacro(payload),
                "saveTunnel" => HandleSaveTunnel(payload),
                "deleteTunnel" => HandleDeleteTunnel(payload),
                "startTunnel" => await HandleStartTunnelAsync(payload),
                "stopTunnel" => HandleStopTunnel(payload),
                "getTunnelStatuses" => new { statuses = _tunnels.GetStatuses() },
                "openSession" => await HandleOpenSessionAsync(payload),
                "launchExternal" => HandleLaunchExternal(payload),
                "sendInput" => await HandleSendInputAsync(payload),
                "resizeSession" => HandleResizeSession(payload),
                "closeSession" => HandleCloseSession(payload),
                "sftpList" => await HandleSftpListAsync(payload),
                "sftpDownload" => await HandleSftpDownloadAsync(payload),
                "sftpUpload" => await HandleSftpUploadAsync(payload),
                "sftpDropUpload" => await HandleSftpDropUploadAsync(payload, droppedFilePaths),
                "sftpMkdir" => await HandleSftpMkdirAsync(payload),
                "sftpRename" => await HandleSftpRenameAsync(payload),
                "sftpDelete" => await HandleSftpDeleteAsync(payload),
                "sftpReadText" => await HandleSftpReadTextAsync(payload),
                "sftpWriteText" => await HandleSftpWriteTextAsync(payload),
                "sftpChmod" => await HandleSftpChmodAsync(payload),
                "getServerMetrics" => await HandleGetServerMetricsAsync(payload),
                "listSerialPorts" => new { ports = SessionManager.ListSerialPorts() },
                "openDataFolder" => HandleOpenDataFolder(),
                "detachTab" => HandleDetachTab(payload),
                "windowAction" => HandleWindowAction(payload),
                _ => new { error = $"Неизвестная команда: {action}" }
            };

            if (!string.IsNullOrEmpty(reqId))
            {
                Emit("response", new { reqId, ok = true, data = result });
            }
        }
        catch (Exception ex)
        {
            try
            {
                using var doc = JsonDocument.Parse(rawJson);
                string? reqId = doc.RootElement.TryGetProperty("reqId", out var idProp) ? idProp.GetString() : null;
                if (!string.IsNullOrEmpty(reqId))
                {
                    Emit("response", new { reqId, ok = false, error = ex.Message });
                }
            }
            catch { }
        }
    }

    private object BuildStatePayload()
    {
        bool locked = _storage.Crypto.IsMasterPasswordEnabled && !_storage.Crypto.IsUnlocked;
        if (locked)
        {
            return new
            {
                locked = true,
                settings = _storage.Data.Settings,
                dataDirectory = _storage.DataDirectory
            };
        }

        return new
        {
            locked = false,
            appVersion = UpdateCheckerService.GetCurrentVersion(),
            settings = _storage.Data.Settings,
            bookmarks = _storage.Data.Bookmarks.Select(b => new
            {
                b.Id,
                b.Name,
                b.Host,
                b.Port,
                b.Protocol,
                b.Username,
                hasPassword = !string.IsNullOrEmpty(b.PasswordEncrypted),
                b.PrivateKeyPath,
                b.Group,
                b.IsPinned,
                b.Color,
                b.Notes,
                b.PostLoginMacroId,
                b.PostLoginMacroDelayMs,
                b.InlinePostLoginMacroSteps,
                b.JumpHostBookmarkId,
                b.AutoReconnectMode,
                b.ShellCommand,
                b.WorkingDirectory,
                b.StartupCommands,
                b.SerialBaudRate,
                b.SerialDataBits,
                b.SerialParity,
                b.SerialStopBits,
                b.ProfileId
            }).ToList(),
            subnetRules = _storage.Data.SubnetRules.Select(r => new
            {
                r.Id,
                r.Name,
                r.Pattern,
                r.ApplyToAllProtocols,
                r.Protocols,
                r.Username,
                hasPassword = !string.IsNullOrEmpty(r.PasswordEncrypted),
                r.PrivateKeyPath,
                r.LoginPromptRegex,
                r.PasswordPromptRegex,
                r.PriorityBoost,
                r.Enabled,
                r.PostLoginMacroId,
                r.PostLoginMacroDelayMs,
                r.Notes,
                r.ProfileId
            }).ToList(),
            macros = _storage.Data.Macros,
            tunnels = _storage.Data.Tunnels,
            tunnelStatuses = _tunnels.GetStatuses(),
            recentHosts = _storage.Data.RecentHosts,
            serialPorts = SessionManager.ListSerialPorts(),
            availableShells = DetectAvailableShells(),
            dataDirectory = _storage.DataDirectory,
            protocolRegistered = UriProtocolService.IsProtocolRegistered(),
            explorerMenuRegistered = UriProtocolService.IsExplorerContextMenuRegistered(),
            isDetachedWindow = !string.IsNullOrWhiteSpace(_initialConnectJson),
            initialUri = string.IsNullOrWhiteSpace(_initialUri) ? null : UriProtocolService.ParseUri(_initialUri),
            initialConnect = string.IsNullOrWhiteSpace(_initialConnectJson)
                ? (object?)null
                : JsonSerializer.Deserialize<JsonElement>(_initialConnectJson)
        };
    }

    private static List<object> DetectAvailableShells()
    {
        var list = new List<object>();

        static string? FindInPath(string exe)
        {
            try
            {
                var pathEnv = Environment.GetEnvironmentVariable("PATH") ?? string.Empty;
                foreach (var dir in pathEnv.Split(';', StringSplitOptions.RemoveEmptyEntries))
                {
                    var full = Path.Combine(dir.Trim(), exe);
                    if (File.Exists(full)) return full;
                }
            }
            catch { }
            return null;
        }

        // 1. Always available on Windows
        list.Add(new { id = "powershell", name = "Windows PowerShell", badge = "PS", color = "#4F8CFF", command = "powershell.exe" });
        list.Add(new { id = "cmd", name = "Командная строка (CMD)", badge = "CMD", color = "#94A3B8", command = "cmd.exe" });

        // 2. PowerShell 7+ (pwsh)
        string? pwsh = FindInPath("pwsh.exe");
        if (pwsh == null)
        {
            var pf7 = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "PowerShell", "7", "pwsh.exe");
            if (File.Exists(pf7)) pwsh = pf7;
        }
        if (pwsh != null)
        {
            list.Add(new { id = "pwsh", name = "PowerShell 7", badge = "PS7", color = "#5AC8FA", command = "pwsh.exe" });
        }

        // 3. Git Bash (prefer real usr\bin\bash.exe over the 47KB bin\bash.exe shim for clean ConPTY hosting)
        string[] gitCandidates =
        {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Git", "usr", "bin", "bash.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Git", "usr", "bin", "bash.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "Git", "usr", "bin", "bash.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Git", "bin", "bash.exe")
        };
        var gitBash = gitCandidates.FirstOrDefault(File.Exists);
        if (gitBash != null)
        {
            list.Add(new { id = "git-bash", name = "Git Bash", badge = "GIT", color = "#F2994A", command = $"\"{gitBash}\" --login -i" });
        }

        // 4. WSL (Default / Bash / Zsh + installed distros from HKCU\Software\Microsoft\Windows\CurrentVersion\Lxss)
        var wslExe = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "wsl.exe");
        if (File.Exists(wslExe))
        {
            list.Add(new { id = "wsl", name = "WSL (Default)", badge = "WSL", color = "#34C77B", command = "wsl.exe" });
            list.Add(new { id = "wsl-bash", name = "Bash Shell (WSL)", badge = "BASH", color = "#30D158", command = "wsl.exe -e bash" });
            list.Add(new { id = "wsl-zsh", name = "Zsh Shell (WSL)", badge = "ZSH", color = "#B47CFF", command = "wsl.exe -e zsh" });
            try
            {
                using var lxss = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Lxss");
                if (lxss != null)
                {
                    foreach (var subName in lxss.GetSubKeyNames())
                    {
                        using var sub = lxss.OpenSubKey(subName);
                        var distro = sub?.GetValue("DistributionName") as string;
                        if (!string.IsNullOrWhiteSpace(distro) && !distro.StartsWith("docker-desktop", StringComparison.OrdinalIgnoreCase))
                        {
                            list.Add(new
                            {
                                id = $"wsl-distro-{distro.ToLowerInvariant()}",
                                name = $"WSL · {distro}",
                                badge = "WSL",
                                color = "#34C77B",
                                command = $"wsl.exe -d \"{distro}\""
                            });
                        }
                    }
                }
            }
            catch { }
        }

        return list;
    }

    private object HandleUnlockVault(JsonElement payload)
    {
        var password = payload.GetProperty("password").GetString() ?? string.Empty;
        if (_storage.Crypto.UnlockWithMasterPassword(password))
        {
            return BuildStatePayload();
        }
        throw new InvalidOperationException("Неверный мастер-пароль.");
    }

    private object HandleEnableMasterPassword(JsonElement payload)
    {
        var password = payload.GetProperty("password").GetString() ?? string.Empty;
        _storage.EnableMasterPassword(password);
        return BuildStatePayload();
    }

    private object HandleDisableMasterPassword()
    {
        _storage.DisableMasterPassword();
        return BuildStatePayload();
    }

    private object HandleSaveSettings(JsonElement payload)
    {
        var incoming = JsonSerializer.Deserialize<AppSettings>(payload.GetRawText(), JsonOptions);
        if (incoming != null)
        {
            incoming.MasterPasswordEnabled = _storage.Crypto.IsMasterPasswordEnabled;
            PortableStorageService.EnsureDefaultProfile(incoming);
            _storage.Data.Settings = incoming;
            int maxRecent = Math.Max(0, incoming.MaxRecentHosts);
            if (_storage.Data.RecentHosts.Count > maxRecent)
                _storage.Data.RecentHosts.RemoveRange(maxRecent, _storage.Data.RecentHosts.Count - maxRecent);
            _storage.Save();
            _windowAction(incoming.RoundedWindowCorners ? "corners:round" : "corners:square");
            _ = Task.Run(_sessions.CleanupOldLogs);
        }
        return BuildStatePayload();
    }

    private object HandleSaveProfile(JsonElement payload)
    {
        PortableStorageService.EnsureDefaultProfile(_storage.Data.Settings);
        var id = payload.TryGetProperty("id", out var idEl) ? (idEl.GetString()?.Trim() ?? "") : "";
        var name = payload.TryGetProperty("name", out var nEl) ? (nEl.GetString()?.Trim() ?? "") : "";
        var color = payload.TryGetProperty("color", out var cEl) ? (cEl.GetString()?.Trim() ?? "#4F8CFF") : "#4F8CFF";
        if (string.IsNullOrWhiteSpace(name))
            throw new ArgumentException("Укажите название профиля.");

        var profiles = _storage.Data.Settings.Profiles;
        var existing = !string.IsNullOrEmpty(id)
            ? profiles.FirstOrDefault(p => string.Equals(p.Id, id, StringComparison.OrdinalIgnoreCase))
            : null;
        if (existing != null)
        {
            existing.Name = name;
            existing.Color = string.IsNullOrWhiteSpace(color) ? "#4F8CFF" : color;
        }
        else
        {
            var newProf = new WorkspaceProfile
            {
                Id = string.IsNullOrWhiteSpace(id) ? ("prof_" + Guid.NewGuid().ToString("N")[..8]) : id,
                Name = name,
                Color = string.IsNullOrWhiteSpace(color) ? "#4F8CFF" : color
            };
            profiles.Add(newProf);
            if (payload.TryGetProperty("activate", out var actEl) && actEl.GetBoolean())
                _storage.Data.Settings.ActiveProfileId = newProf.Id;
        }
        _storage.Save();
        return BuildStatePayload();
    }

    private object HandleDeleteProfile(JsonElement payload)
    {
        PortableStorageService.EnsureDefaultProfile(_storage.Data.Settings);
        var id = payload.GetProperty("id").GetString()?.Trim() ?? "";
        if (string.IsNullOrWhiteSpace(id) || string.Equals(id, "default", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Нельзя удалить основной профиль.");

        bool deleteItems = payload.TryGetProperty("deleteItems", out var dEl) && dEl.GetBoolean();
        if (deleteItems)
        {
            _storage.Data.Bookmarks.RemoveAll(b => string.Equals(b.ProfileId, id, StringComparison.OrdinalIgnoreCase));
            _storage.Data.SubnetRules.RemoveAll(r => string.Equals(r.ProfileId, id, StringComparison.OrdinalIgnoreCase));
            _storage.Data.Macros.RemoveAll(m => string.Equals(m.ProfileId, id, StringComparison.OrdinalIgnoreCase));
        }
        else
        {
            foreach (var b in _storage.Data.Bookmarks.Where(b => string.Equals(b.ProfileId, id, StringComparison.OrdinalIgnoreCase)))
                b.ProfileId = "default";
            foreach (var r in _storage.Data.SubnetRules.Where(r => string.Equals(r.ProfileId, id, StringComparison.OrdinalIgnoreCase)))
                r.ProfileId = "default";
            foreach (var m in _storage.Data.Macros.Where(m => string.Equals(m.ProfileId, id, StringComparison.OrdinalIgnoreCase)))
                m.ProfileId = "default";
        }

        _storage.Data.Settings.Profiles.RemoveAll(p => string.Equals(p.Id, id, StringComparison.OrdinalIgnoreCase));
        if (string.Equals(_storage.Data.Settings.ActiveProfileId, id, StringComparison.OrdinalIgnoreCase))
            _storage.Data.Settings.ActiveProfileId = "default";

        _storage.Save();
        return BuildStatePayload();
    }

    private object HandleResetSettings()
    {
        _storage.ResetSettingsOnly();
        return BuildStatePayload();
    }

    private object HandleFactoryReset()
    {
        _storage.FactoryResetAll();
        return BuildStatePayload();
    }

    private sealed class BackupBundle
    {
        public string Format { get; set; } = "AuraTermBackup";
        public int Version { get; set; } = 1;
        public DateTime ExportedAtUtc { get; set; } = DateTime.UtcNow;
        public bool IncludesPasswords { get; set; }
        public AppSettings? Settings { get; set; }
        public List<BackupBookmark>? Bookmarks { get; set; }
        public List<BackupSubnetRule>? SubnetRules { get; set; }
        public List<MacroDefinition>? Macros { get; set; }
    }

    private sealed class BackupBookmark
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public string Host { get; set; } = "";
        public int Port { get; set; } = 22;
        public ProtocolType Protocol { get; set; } = ProtocolType.Ssh;
        public string Username { get; set; } = "";
        public string PasswordPlain { get; set; } = "";
        public string PrivateKeyPath { get; set; } = "";
        public string Group { get; set; } = "Общие";
        public bool IsPinned { get; set; }
        public string Color { get; set; } = "#4F8CFF";
        public string Notes { get; set; } = "";
        public string PostLoginMacroId { get; set; } = "";
        public int PostLoginMacroDelayMs { get; set; } = 700;
        public int SerialBaudRate { get; set; } = 115200;
        public int SerialDataBits { get; set; } = 8;
        public string SerialParity { get; set; } = "None";
        public string SerialStopBits { get; set; } = "One";
        public string ProfileId { get; set; } = "";
    }

    private sealed class BackupSubnetRule
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public string Pattern { get; set; } = "";
        public bool ApplyToAllProtocols { get; set; } = true;
        public List<ProtocolType> Protocols { get; set; } = new() { ProtocolType.Telnet, ProtocolType.Ssh };
        public string Username { get; set; } = "";
        public string PasswordPlain { get; set; } = "";
        public string PrivateKeyPath { get; set; } = "";
        public string LoginPromptRegex { get; set; } = "";
        public string PasswordPromptRegex { get; set; } = "";
        public int PriorityBoost { get; set; }
        public bool Enabled { get; set; } = true;
        public string PostLoginMacroId { get; set; } = "";
        public int PostLoginMacroDelayMs { get; set; } = 700;
        public string Notes { get; set; } = "";
        public string ProfileId { get; set; } = "";
    }

    private object HandleExportData(JsonElement payload)
    {
        bool incSettings = !payload.TryGetProperty("includeSettings", out var sEl) || sEl.GetBoolean();
        bool incBookmarks = !payload.TryGetProperty("includeBookmarks", out var bEl) || bEl.GetBoolean();
        bool incSubnets = !payload.TryGetProperty("includeSubnetRules", out var rEl) || rEl.GetBoolean();
        bool incMacros = !payload.TryGetProperty("includeMacros", out var mEl) || mEl.GetBoolean();
        bool incPasswords = !payload.TryGetProperty("includePasswords", out var pEl) || pEl.GetBoolean();

        string? savePath = null;
        Application.Current.Dispatcher.Invoke(() =>
        {
            var owner = Application.Current.Windows.OfType<Window>().FirstOrDefault(w => w.IsActive) ?? Application.Current.MainWindow;
            var dlg = new SaveFileDialog
            {
                Title = "Экспорт данных AuraTerm",
                FileName = $"AuraTerm_backup_{DateTime.Now:yyyy-MM-dd}.auraterm.json",
                Filter = "Резервная копия AuraTerm (*.auraterm.json;*.json)|*.auraterm.json;*.json|Все файлы (*.*)|*.*",
                DefaultExt = ".auraterm.json"
            };
            bool? ok = owner != null ? dlg.ShowDialog(owner) : dlg.ShowDialog();
            if (ok == true)
                savePath = dlg.FileName;
        });

        if (string.IsNullOrEmpty(savePath))
            return new { exported = false, cancelled = true };

        var bundle = new BackupBundle
        {
            ExportedAtUtc = DateTime.UtcNow,
            IncludesPasswords = incPasswords,
            Settings = incSettings ? _storage.Data.Settings : null,
            Bookmarks = incBookmarks
                ? _storage.Data.Bookmarks.Select(b => new BackupBookmark
                {
                    Id = b.Id,
                    Name = b.Name,
                    Host = b.Host,
                    Port = b.Port,
                    Protocol = b.Protocol,
                    Username = b.Username,
                    PasswordPlain = incPasswords && !string.IsNullOrEmpty(b.PasswordEncrypted) ? _storage.Crypto.Decrypt(b.PasswordEncrypted) : "",
                    PrivateKeyPath = b.PrivateKeyPath,
                    Group = b.Group,
                    IsPinned = b.IsPinned,
                    Color = b.Color,
                    Notes = b.Notes,
                    PostLoginMacroId = b.PostLoginMacroId,
                    PostLoginMacroDelayMs = b.PostLoginMacroDelayMs,
                    SerialBaudRate = b.SerialBaudRate,
                    SerialDataBits = b.SerialDataBits,
                    SerialParity = b.SerialParity,
                    SerialStopBits = b.SerialStopBits,
                    ProfileId = b.ProfileId
                }).ToList()
                : null,
            SubnetRules = incSubnets
                ? _storage.Data.SubnetRules.Select(r => new BackupSubnetRule
                {
                    Id = r.Id,
                    Name = r.Name,
                    Pattern = r.Pattern,
                    ApplyToAllProtocols = r.ApplyToAllProtocols,
                    Protocols = r.Protocols?.ToList() ?? new(),
                    Username = r.Username,
                    PasswordPlain = incPasswords && !string.IsNullOrEmpty(r.PasswordEncrypted) ? _storage.Crypto.Decrypt(r.PasswordEncrypted) : "",
                    PrivateKeyPath = r.PrivateKeyPath,
                    LoginPromptRegex = r.LoginPromptRegex,
                    PasswordPromptRegex = r.PasswordPromptRegex,
                    PriorityBoost = r.PriorityBoost,
                    Enabled = r.Enabled,
                    PostLoginMacroId = r.PostLoginMacroId,
                    PostLoginMacroDelayMs = r.PostLoginMacroDelayMs,
                    Notes = r.Notes,
                    ProfileId = r.ProfileId
                }).ToList()
                : null,
            Macros = incMacros ? _storage.Data.Macros : null
        };

        var writeOpts = new JsonSerializerOptions(JsonOptions) { WriteIndented = true };
        var json = JsonSerializer.Serialize(bundle, writeOpts);
        File.WriteAllText(savePath, json);

        return new
        {
            exported = true,
            filePath = savePath,
            bookmarksCount = bundle.Bookmarks?.Count ?? 0,
            subnetRulesCount = bundle.SubnetRules?.Count ?? 0,
            macrosCount = bundle.Macros?.Count ?? 0,
            hasSettings = bundle.Settings != null
        };
    }

    private object HandlePickImportFile()
    {
        string? openPath = null;
        Application.Current.Dispatcher.Invoke(() =>
        {
            var owner = Application.Current.Windows.OfType<Window>().FirstOrDefault(w => w.IsActive) ?? Application.Current.MainWindow;
            var dlg = new OpenFileDialog
            {
                Title = "Выберите файл резервной копии AuraTerm",
                Filter = "Резервная копия AuraTerm (*.auraterm.json;*.json)|*.auraterm.json;*.json|Все файлы (*.*)|*.*"
            };
            bool? ok = owner != null ? dlg.ShowDialog(owner) : dlg.ShowDialog();
            if (ok == true)
                openPath = dlg.FileName;
        });

        if (string.IsNullOrEmpty(openPath))
            return new { selected = false, cancelled = true };

        var json = File.ReadAllText(openPath);
        var bundle = JsonSerializer.Deserialize<BackupBundle>(json, JsonOptions)
            ?? throw new InvalidOperationException("Файл не является корректной резервной копией AuraTerm.");

        bool looksValid = bundle.Settings != null || bundle.Bookmarks != null || bundle.SubnetRules != null || bundle.Macros != null;
        if (!looksValid)
            throw new InvalidOperationException("В файле не найдено данных настроек, закладок, подсетей или макросов AuraTerm.");

        return new
        {
            selected = true,
            filePath = openPath,
            fileName = Path.GetFileName(openPath),
            exportedAtUtc = bundle.ExportedAtUtc,
            hasSettings = bundle.Settings != null,
            bookmarksCount = bundle.Bookmarks?.Count ?? 0,
            subnetRulesCount = bundle.SubnetRules?.Count ?? 0,
            macrosCount = bundle.Macros?.Count ?? 0,
            customThemesCount = bundle.Settings?.CustomThemes?.Count ?? 0,
            hasPasswords = bundle.IncludesPasswords
        };
    }

    private object HandleApplyImport(JsonElement payload)
    {
        var filePath = payload.GetProperty("filePath").GetString() ?? "";
        if (string.IsNullOrWhiteSpace(filePath) || !File.Exists(filePath))
            throw new FileNotFoundException("Файл резервной копии не найден.");

        var mode = payload.TryGetProperty("mode", out var modeEl) ? (modeEl.GetString() ?? "merge") : "merge";
        bool replace = string.Equals(mode, "replace", StringComparison.OrdinalIgnoreCase);

        bool impSettings = payload.TryGetProperty("importSettings", out var sEl) && sEl.GetBoolean();
        bool impBookmarks = payload.TryGetProperty("importBookmarks", out var bEl) && bEl.GetBoolean();
        bool impSubnets = payload.TryGetProperty("importSubnetRules", out var rEl) && rEl.GetBoolean();
        bool impMacros = payload.TryGetProperty("importMacros", out var mEl) && mEl.GetBoolean();

        var json = File.ReadAllText(filePath);
        var bundle = JsonSerializer.Deserialize<BackupBundle>(json, JsonOptions)
            ?? throw new InvalidOperationException("Не удалось прочитать файл резервной копии.");

        if (impSettings && bundle.Settings != null)
        {
            var incoming = bundle.Settings;
            if (!replace)
            {
                // Merge custom themes & macro folders so local ones aren't lost
                var existingThemes = _storage.Data.Settings.CustomThemes ?? new List<CustomThemeDefinition>();
                var incomingThemes = incoming.CustomThemes ?? new List<CustomThemeDefinition>();
                var themeMap = existingThemes.ToDictionary(t => t.Id);
                foreach (var t in incomingThemes) themeMap[t.Id] = t;
                incoming.CustomThemes = themeMap.Values.ToList();

                var folders = (_storage.Data.Settings.MacroFolders ?? new List<string>())
                    .Concat(incoming.MacroFolders ?? new List<string>())
                    .Where(f => !string.IsNullOrWhiteSpace(f))
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();
                incoming.MacroFolders = folders;

                var existingProfs = _storage.Data.Settings.Profiles ?? new List<WorkspaceProfile>();
                var incomingProfs = incoming.Profiles ?? new List<WorkspaceProfile>();
                var profMap = existingProfs.ToDictionary(p => p.Id, StringComparer.OrdinalIgnoreCase);
                foreach (var p in incomingProfs) profMap[p.Id] = p;
                incoming.Profiles = profMap.Values.ToList();
            }
            incoming.MasterPasswordEnabled = _storage.Crypto.IsMasterPasswordEnabled;
            PortableStorageService.EnsureDefaultProfile(incoming);
            _storage.Data.Settings = incoming;
        }

        if (impBookmarks && bundle.Bookmarks != null)
        {
            if (replace) _storage.Data.Bookmarks.Clear();
            foreach (var bb in bundle.Bookmarks)
            {
                var bm = new Bookmark
                {
                    Id = string.IsNullOrWhiteSpace(bb.Id) ? Guid.NewGuid().ToString("N") : bb.Id,
                    Name = bb.Name,
                    Host = bb.Host,
                    Port = bb.Port,
                    Protocol = bb.Protocol,
                    Username = bb.Username,
                    PasswordEncrypted = !string.IsNullOrEmpty(bb.PasswordPlain) ? _storage.Crypto.Encrypt(bb.PasswordPlain) : "",
                    PrivateKeyPath = bb.PrivateKeyPath,
                    Group = string.IsNullOrWhiteSpace(bb.Group) ? "Общие" : bb.Group,
                    IsPinned = bb.IsPinned,
                    Color = bb.Color ?? "",
                    Notes = bb.Notes ?? "",
                    PostLoginMacroId = bb.PostLoginMacroId ?? "",
                    PostLoginMacroDelayMs = bb.PostLoginMacroDelayMs,
                    SerialBaudRate = bb.SerialBaudRate,
                    SerialDataBits = bb.SerialDataBits,
                    SerialParity = bb.SerialParity ?? "None",
                    SerialStopBits = bb.SerialStopBits ?? "One",
                    ProfileId = bb.ProfileId ?? ""
                };
                int idx = _storage.Data.Bookmarks.FindIndex(x =>
                    x.Id == bm.Id ||
                    (string.Equals(x.Host, bm.Host, StringComparison.OrdinalIgnoreCase) && x.Port == bm.Port && x.Protocol == bm.Protocol && string.Equals(x.Name, bm.Name, StringComparison.OrdinalIgnoreCase)));
                if (idx >= 0) _storage.Data.Bookmarks[idx] = bm;
                else _storage.Data.Bookmarks.Add(bm);
            }
        }

        if (impSubnets && bundle.SubnetRules != null)
        {
            if (replace) _storage.Data.SubnetRules.Clear();
            foreach (var br in bundle.SubnetRules)
            {
                var rule = new SubnetRule
                {
                    Id = string.IsNullOrWhiteSpace(br.Id) ? Guid.NewGuid().ToString("N") : br.Id,
                    Name = br.Name,
                    Pattern = br.Pattern,
                    ApplyToAllProtocols = br.ApplyToAllProtocols,
                    Protocols = br.Protocols?.ToList() ?? new() { ProtocolType.Telnet, ProtocolType.Ssh },
                    Username = br.Username,
                    PasswordEncrypted = !string.IsNullOrEmpty(br.PasswordPlain) ? _storage.Crypto.Encrypt(br.PasswordPlain) : "",
                    PrivateKeyPath = br.PrivateKeyPath ?? "",
                    LoginPromptRegex = string.IsNullOrWhiteSpace(br.LoginPromptRegex) ? @"(?i)(login|username|user name|user)\s*:\s*$" : br.LoginPromptRegex,
                    PasswordPromptRegex = string.IsNullOrWhiteSpace(br.PasswordPromptRegex) ? @"(?i)(password|passcode|passwd)\s*:\s*$" : br.PasswordPromptRegex,
                    PriorityBoost = br.PriorityBoost,
                    Enabled = br.Enabled,
                    PostLoginMacroId = br.PostLoginMacroId ?? "",
                    PostLoginMacroDelayMs = br.PostLoginMacroDelayMs,
                    Notes = br.Notes ?? "",
                    ProfileId = br.ProfileId ?? ""
                };
                int idx = _storage.Data.SubnetRules.FindIndex(x =>
                    x.Id == rule.Id || string.Equals(x.Pattern, rule.Pattern, StringComparison.OrdinalIgnoreCase));
                if (idx >= 0) _storage.Data.SubnetRules[idx] = rule;
                else _storage.Data.SubnetRules.Add(rule);
            }
        }

        if (impMacros && bundle.Macros != null)
        {
            if (replace) _storage.Data.Macros.Clear();
            foreach (var m in bundle.Macros)
            {
                if (string.IsNullOrWhiteSpace(m.Id)) m.Id = Guid.NewGuid().ToString("N");
                int idx = _storage.Data.Macros.FindIndex(x =>
                    x.Id == m.Id ||
                    (string.Equals(x.Name, m.Name, StringComparison.OrdinalIgnoreCase) && string.Equals(x.Folder, m.Folder, StringComparison.OrdinalIgnoreCase)));
                if (idx >= 0) _storage.Data.Macros[idx] = m;
                else _storage.Data.Macros.Add(m);
            }
        }

        _storage.Save();
        return BuildStatePayload();
    }


    private object HandleDeleteRecentHost(JsonElement payload)
    {
        var host = payload.GetProperty("host").GetString() ?? string.Empty;
        int port = payload.TryGetProperty("port", out var pEl) && pEl.TryGetInt32(out int p) ? p : 0;
        var protoStr = payload.TryGetProperty("protocol", out var prEl) ? prEl.GetString() : "Ssh";
        Enum.TryParse<ProtocolType>(protoStr, true, out var proto);
        _storage.RemoveRecentHost(host, port, proto);
        return BuildStatePayload();
    }

    private object HandleClearRecentHosts()
    {
        _storage.ClearRecentHosts();
        return BuildStatePayload();
    }

    private object HandleGetLogStats()
    {
        var (count, bytes) = _sessions.GetLogStats();
        return new { fileCount = count, totalBytes = bytes, logsDir = _sessions.GetLogsDirectory() };
    }

    private object HandleClearSessionLogs()
    {
        int deleted = _sessions.ClearAllLogs();
        var (count, bytes) = _sessions.GetLogStats();
        return new { deleted, fileCount = count, totalBytes = bytes, logsDir = _sessions.GetLogsDirectory() };
    }

    private object HandleDeleteSessionLog(JsonElement payload)
    {
        var fileName = payload.GetProperty("fileName").GetString() ?? "";
        bool deleted = _sessions.DeleteSingleLog(fileName);
        var (count, bytes) = _sessions.GetLogStats();
        return new { deleted, fileCount = count, totalBytes = bytes };
    }

    private object HandlePickLogsDirectory()
    {
        string? picked = null;
        Application.Current.Dispatcher.Invoke(() =>
        {
            var owner = Application.Current.Windows.OfType<Window>().FirstOrDefault(w => w.IsActive)
                        ?? Application.Current.MainWindow;
            var dlg = new OpenFolderDialog
            {
                Title = "Выберите папку для сохранения логов AuraTerm",
                InitialDirectory = Directory.Exists(_sessions.GetLogsDirectory())
                    ? _sessions.GetLogsDirectory()
                    : _storage.DataDirectory
            };
            bool? ok = owner != null ? dlg.ShowDialog(owner) : dlg.ShowDialog();
            if (ok == true)
                picked = dlg.FolderName;
        });
        return new { cancelled = string.IsNullOrWhiteSpace(picked), path = picked ?? "" };
    }

    private object HandleOpenLogsFolder()
    {
        var dir = _sessions.GetLogsDirectory();
        Directory.CreateDirectory(dir);
        Process.Start(new ProcessStartInfo
        {
            FileName = "explorer.exe",
            Arguments = $"\"{dir}\"",
            UseShellExecute = true
        });
        return new { ok = true, path = dir };
    }

    private object HandleSearchSessionLogs(JsonElement payload)
    {
        var query = payload.TryGetProperty("query", out var qEl) ? (qEl.GetString() ?? "") : "";
        bool useRegex = payload.TryGetProperty("useRegex", out var rEl) && rEl.GetBoolean();
        var fileFilter = payload.TryGetProperty("fileFilter", out var fEl) ? fEl.GetString() : null;
        int maxMatches = payload.TryGetProperty("maxMatches", out var mEl) && mEl.TryGetInt32(out int m) ? m : 200;
        return _sessions.SearchSessionLogs(query, useRegex, fileFilter, maxMatches);
    }

    private object HandleReadSessionLog(JsonElement payload)
    {
        var fileName = payload.GetProperty("fileName").GetString() ?? "";
        int aroundLine = payload.TryGetProperty("aroundLine", out var aEl) && aEl.TryGetInt32(out int a) ? a : 0;
        int maxLines = payload.TryGetProperty("maxLines", out var mEl) && mEl.TryGetInt32(out int m) ? m : 220;
        return _sessions.ReadSessionLog(fileName, aroundLine, maxLines);
    }

    private object HandleSaveBookmark(JsonElement payload)
    {
        var id = payload.TryGetProperty("id", out var idEl) ? idEl.GetString() : null;
        var existing = !string.IsNullOrEmpty(id)
            ? _storage.Data.Bookmarks.FirstOrDefault(b => b.Id == id)
            : null;

        bool isNew = existing == null;
        var bm = existing ?? new Bookmark();

        bm.Name = payload.GetProperty("name").GetString()?.Trim() ?? string.Empty;
        bm.Host = payload.GetProperty("host").GetString()?.Trim() ?? string.Empty;
        bm.Port = payload.TryGetProperty("port", out var pEl) && pEl.TryGetInt32(out int port) ? port : 22;
        if (payload.TryGetProperty("protocol", out var protoEl) &&
            Enum.TryParse<ProtocolType>(protoEl.GetString(), true, out var proto))
        {
            bm.Protocol = proto;
        }

        bm.Username = payload.TryGetProperty("username", out var uEl) ? (uEl.GetString() ?? "") : "";
        bm.PrivateKeyPath = payload.TryGetProperty("privateKeyPath", out var kEl) ? (kEl.GetString() ?? "") : "";
        bm.Group = payload.TryGetProperty("group", out var gEl) ? (gEl.GetString() ?? "Общие") : "Общие";
        bm.IsPinned = payload.TryGetProperty("isPinned", out var pinEl) && pinEl.GetBoolean();
        bm.Color = payload.TryGetProperty("color", out var cEl) ? (cEl.GetString() ?? "#0A84FF") : "#0A84FF";
        bm.Notes = payload.TryGetProperty("notes", out var nEl) ? (nEl.GetString() ?? "") : "";
        bm.PostLoginMacroId = payload.TryGetProperty("postLoginMacroId", out var pmEl) ? (pmEl.GetString() ?? "") : "";
        bm.PostLoginMacroDelayMs = payload.TryGetProperty("postLoginMacroDelayMs", out var pdEl) && pdEl.TryGetInt32(out int pd) ? pd : 700;
        if (payload.TryGetProperty("inlinePostLoginMacroSteps", out var isEl) && isEl.ValueKind == JsonValueKind.Array)
        {
            try
            {
                bm.InlinePostLoginMacroSteps = JsonSerializer.Deserialize<List<MacroStep>>(isEl.GetRawText(), JsonOptions) ?? new();
            }
            catch { bm.InlinePostLoginMacroSteps = new(); }
        }
        else if (bm.PostLoginMacroId != "__inline__")
        {
            // Keep existing inline steps only if not explicitly cleared
        }
        bm.JumpHostBookmarkId = payload.TryGetProperty("jumpHostBookmarkId", out var jhEl) ? (jhEl.GetString() ?? "") : "";
        if (bm.JumpHostBookmarkId == bm.Id) bm.JumpHostBookmarkId = "";
        bm.AutoReconnectMode = payload.TryGetProperty("autoReconnectMode", out var arEl) ? (arEl.GetString() ?? "") : "";
        bm.ShellCommand = payload.TryGetProperty("shellCommand", out var scEl) ? (scEl.GetString() ?? "").Trim() : "";
        bm.WorkingDirectory = payload.TryGetProperty("workingDirectory", out var wdEl) ? (wdEl.GetString() ?? "").Trim() : "";
        bm.StartupCommands = payload.TryGetProperty("startupCommands", out var stEl) ? (stEl.GetString() ?? "") : "";
        if (bm.Protocol == ProtocolType.Local && string.IsNullOrWhiteSpace(bm.Host))
        {
            bm.Host = !string.IsNullOrWhiteSpace(bm.ShellCommand) ? bm.ShellCommand : "powershell.exe";
            bm.Port = 0;
        }
        if (payload.TryGetProperty("profileId", out var bmProfEl))
            bm.ProfileId = bmProfEl.GetString() ?? "";
        else if (isNew && string.IsNullOrEmpty(bm.ProfileId))
            bm.ProfileId = _storage.Data.Settings.ActiveProfileId ?? "default";

        if (payload.TryGetProperty("serialBaudRate", out var brEl) && brEl.TryGetInt32(out int br))
            bm.SerialBaudRate = br;

        // Only overwrite password if user entered a new value or explicitly cleared it
        bool passwordChanged = payload.TryGetProperty("passwordChanged", out var pcEl) && pcEl.GetBoolean();
        if (isNew || passwordChanged)
        {
            var rawPass = payload.TryGetProperty("password", out var pwEl) ? (pwEl.GetString() ?? "") : "";
            bm.PasswordEncrypted = string.IsNullOrEmpty(rawPass) ? string.Empty : _storage.Crypto.Encrypt(rawPass);
        }

        if (isNew)
            _storage.Data.Bookmarks.Add(bm);

        _storage.Save();
        return BuildStatePayload();
    }


    private object HandleDeleteBookmark(JsonElement payload)
    {
        var id = payload.GetProperty("id").GetString();
        _storage.Data.Bookmarks.RemoveAll(b => b.Id == id);
        _storage.Save();
        return BuildStatePayload();
    }


    private object HandleReorderBookmarks(JsonElement payload)
    {
        var ids = ReadStringList(payload, "ids");
        if (ids.Count > 0)
        {
            var map = _storage.Data.Bookmarks.ToDictionary(b => b.Id);
            var list = new List<Bookmark>();
            foreach (var id in ids) if (map.Remove(id, out var b)) list.Add(b);
            list.AddRange(map.Values);
            _storage.Data.Bookmarks = list;
            _storage.Save();
        }
        return BuildStatePayload();
    }

    private object HandleRenameBookmarkGroup(JsonElement payload)
    {
        var oldName = (payload.GetProperty("oldName").GetString() ?? string.Empty).Trim();
        var newName = (payload.GetProperty("newName").GetString() ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(oldName) || string.IsNullOrEmpty(newName) || oldName == newName)
            return BuildStatePayload();

        foreach (var b in _storage.Data.Bookmarks)
        {
            var g = string.IsNullOrWhiteSpace(b.Group) ? "Общие" : b.Group.Trim();
            if (g.Equals(oldName, StringComparison.OrdinalIgnoreCase))
                b.Group = newName;
        }

        var groups = _storage.Data.Settings.BookmarkGroups ?? new List<string>();
        for (int i = 0; i < groups.Count; i++)
        {
            if (groups[i].Equals(oldName, StringComparison.OrdinalIgnoreCase))
                groups[i] = newName;
        }
        _storage.Data.Settings.BookmarkGroups = groups.Distinct(StringComparer.OrdinalIgnoreCase).ToList();

        var collapsed = _storage.Data.Settings.CollapsedBookmarkGroups ?? new List<string>();
        for (int i = 0; i < collapsed.Count; i++)
        {
            if (collapsed[i].Equals(oldName, StringComparison.OrdinalIgnoreCase))
                collapsed[i] = newName;
        }
        _storage.Data.Settings.CollapsedBookmarkGroups = collapsed.Distinct(StringComparer.OrdinalIgnoreCase).ToList();

        _storage.Save();
        return BuildStatePayload();
    }

    private object HandleSaveTextFile(JsonElement payload)
    {
        var content = payload.GetProperty("content").GetString() ?? string.Empty;
        var suggested = payload.TryGetProperty("fileName", out var fEl)
            ? (fEl.GetString() ?? "terminal_output.txt")
            : "terminal_output.txt";

        string? savePath = null;
        Application.Current.Dispatcher.Invoke(() =>
        {
            var owner = Application.Current.Windows.OfType<Window>().FirstOrDefault(w => w.IsActive) ?? Application.Current.MainWindow;
            var dlg = new SaveFileDialog
            {
                Title = "Сохранить вывод терминала",
                FileName = suggested,
                Filter = "Текстовый файл (*.txt)|*.txt|Лог-файл (*.log)|*.log|Все файлы (*.*)|*.*",
                DefaultExt = ".txt"
            };
            bool? ok = owner != null ? dlg.ShowDialog(owner) : dlg.ShowDialog();
            if (ok == true)
                savePath = dlg.FileName;
        });

        if (string.IsNullOrEmpty(savePath))
            return new { saved = false, cancelled = true };

        File.WriteAllText(savePath, content, Encoding.UTF8);
        return new { saved = true, filePath = savePath };
    }

    private object HandleGetBookmarkSecret(JsonElement payload)
    {
        var id = payload.GetProperty("id").GetString();
        var bm = _storage.Data.Bookmarks.FirstOrDefault(b => b.Id == id);
        return new { password = bm != null ? _storage.Crypto.Decrypt(bm.PasswordEncrypted) : "" };
    }

    private object HandleSaveSubnetRule(JsonElement payload)
    {
        var pattern = payload.GetProperty("pattern").GetString()?.Trim() ?? string.Empty;
        if (!CredentialResolverService.ValidatePattern(pattern, out var err))
            throw new ArgumentException(err);

        var id = payload.TryGetProperty("id", out var idEl) ? idEl.GetString() : null;
        var existing = !string.IsNullOrEmpty(id)
            ? _storage.Data.SubnetRules.FirstOrDefault(r => r.Id == id)
            : null;

        bool isNew = existing == null;
        var rule = existing ?? new SubnetRule();

        rule.Name = payload.TryGetProperty("name", out var nEl) ? (nEl.GetString()?.Trim() ?? "") : "";
        rule.Pattern = pattern;
        rule.ApplyToAllProtocols = payload.TryGetProperty("applyToAllProtocols", out var allEl) && allEl.GetBoolean();

        var protos = new List<ProtocolType>();
        if (payload.TryGetProperty("protocols", out var pArr) && pArr.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in pArr.EnumerateArray())
            {
                if (Enum.TryParse<ProtocolType>(item.GetString(), true, out var pt))
                    protos.Add(pt);
            }
        }
        rule.Protocols = protos;

        rule.Username = payload.TryGetProperty("username", out var uEl) ? (uEl.GetString() ?? "") : "";
        rule.PrivateKeyPath = payload.TryGetProperty("privateKeyPath", out var kEl) ? (kEl.GetString() ?? "") : "";
        rule.LoginPromptRegex = payload.TryGetProperty("loginPromptRegex", out var lrEl)
            ? (lrEl.GetString() ?? @"(?i)(login|username|user name|user)\s*:\s*$")
            : @"(?i)(login|username|user name|user)\s*:\s*$";
        rule.PasswordPromptRegex = payload.TryGetProperty("passwordPromptRegex", out var prEl)
            ? (prEl.GetString() ?? @"(?i)(password|passcode|passwd)\s*:\s*$")
            : @"(?i)(password|passcode|passwd)\s*:\s*$";
        rule.PriorityBoost = payload.TryGetProperty("priorityBoost", out var pbEl) && pbEl.TryGetInt32(out int pb) ? pb : 0;
        rule.Enabled = !payload.TryGetProperty("enabled", out var enEl) || enEl.GetBoolean();
        rule.PostLoginMacroId = payload.TryGetProperty("postLoginMacroId", out var pmEl) ? (pmEl.GetString() ?? "") : "";
        rule.PostLoginMacroDelayMs = payload.TryGetProperty("postLoginMacroDelayMs", out var pdEl) && pdEl.TryGetInt32(out int pd) ? pd : 700;
        rule.Notes = payload.TryGetProperty("notes", out var ntEl) ? (ntEl.GetString() ?? "") : "";
        if (payload.TryGetProperty("profileId", out var srProfEl))
            rule.ProfileId = srProfEl.GetString() ?? "";
        else if (isNew && string.IsNullOrEmpty(rule.ProfileId))
            rule.ProfileId = _storage.Data.Settings.ActiveProfileId ?? "default";

        bool passwordChanged = payload.TryGetProperty("passwordChanged", out var pcEl) && pcEl.GetBoolean();
        if (isNew || passwordChanged)
        {
            var rawPass = payload.TryGetProperty("password", out var pwEl) ? (pwEl.GetString() ?? "") : "";
            rule.PasswordEncrypted = string.IsNullOrEmpty(rawPass) ? string.Empty : _storage.Crypto.Encrypt(rawPass);
        }

        if (isNew)
            _storage.Data.SubnetRules.Add(rule);

        _storage.Save();
        return BuildStatePayload();
    }


    private object HandleDeleteSubnetRule(JsonElement payload)
    {
        var id = payload.GetProperty("id").GetString();
        _storage.Data.SubnetRules.RemoveAll(r => r.Id == id);
        _storage.Save();
        return BuildStatePayload();
    }


    private object HandleReorderSubnetRules(JsonElement payload)
    {
        var ids = ReadStringList(payload, "ids");
        if (ids.Count > 0)
        {
            var map = _storage.Data.SubnetRules.ToDictionary(r => r.Id);
            var list = new List<SubnetRule>();
            foreach (var id in ids) if (map.Remove(id, out var r)) list.Add(r);
            list.AddRange(map.Values);
            _storage.Data.SubnetRules = list;
            _storage.Save();
        }
        return BuildStatePayload();
    }

    private static List<string> ReadStringList(JsonElement payload, string prop)
    {
        var result = new List<string>();
        if (payload.TryGetProperty(prop, out var arr) && arr.ValueKind == JsonValueKind.Array)
        {
            foreach (var el in arr.EnumerateArray())
            {
                var s = el.GetString();
                if (!string.IsNullOrEmpty(s)) result.Add(s);
            }
        }
        return result;
    }

    private object HandleGetSubnetRuleSecret(JsonElement payload)
    {
        var id = payload.GetProperty("id").GetString();
        var rule = _storage.Data.SubnetRules.FirstOrDefault(r => r.Id == id);
        return new { password = rule != null ? _storage.Crypto.Decrypt(rule.PasswordEncrypted) : "" };
    }

    private object HandleTestSubnetMatch(JsonElement payload)
    {
        var host = payload.GetProperty("host").GetString()?.Trim() ?? string.Empty;
        var protoStr = payload.TryGetProperty("protocol", out var pEl) ? pEl.GetString() : "Telnet";
        Enum.TryParse<ProtocolType>(protoStr, true, out var proto);

        var resolved = _resolver.Resolve(new ConnectRequest { Host = host, Protocol = proto });
        return new
        {
            source = resolved.Source,
            ruleName = resolved.RuleName,
            matchedPattern = resolved.MatchedPattern,
            username = resolved.Username,
            hasPassword = !string.IsNullOrEmpty(resolved.Password)
        };
    }

    private object HandleSaveMacro(JsonElement payload)
    {
        var incoming = JsonSerializer.Deserialize<MacroDefinition>(payload.GetRawText(), JsonOptions)
            ?? throw new ArgumentException("Некорректные данные макроса.");

        if (string.IsNullOrWhiteSpace(incoming.Id))
            incoming.Id = Guid.NewGuid().ToString("N");
        if (string.IsNullOrWhiteSpace(incoming.ProfileId))
            incoming.ProfileId = _storage.Data.Settings.ActiveProfileId ?? "default";

        int idx = _storage.Data.Macros.FindIndex(m => m.Id == incoming.Id);
        if (idx >= 0)
            _storage.Data.Macros[idx] = incoming;
        else
            _storage.Data.Macros.Add(incoming);

        _storage.Save();
        return BuildStatePayload();
    }


    private object HandleDeleteMacro(JsonElement payload)
    {
        var id = payload.GetProperty("id").GetString();
        _storage.Data.Macros.RemoveAll(m => m.Id == id);
        _storage.Save();
        return BuildStatePayload();
    }


    private object HandleReorderMacros(JsonElement payload)
    {
        var orderedIds = new List<string>();
        if (payload.TryGetProperty("ids", out var arr) && arr.ValueKind == JsonValueKind.Array)
        {
            foreach (var el in arr.EnumerateArray())
            {
                var id = el.GetString();
                if (!string.IsNullOrEmpty(id)) orderedIds.Add(id);
            }
        }

        if (orderedIds.Count > 0)
        {
            var map = _storage.Data.Macros.ToDictionary(m => m.Id);
            var reordered = new List<MacroDefinition>();
            foreach (var id in orderedIds)
            {
                if (map.Remove(id, out var m)) reordered.Add(m);
            }
            reordered.AddRange(map.Values);
            _storage.Data.Macros = reordered;
            _storage.Save();
        }
        return BuildStatePayload();
    }

    private object HandleRenameMacroFolder(JsonElement payload)
    {
        var oldName = (payload.GetProperty("oldName").GetString() ?? string.Empty).Trim();
        var newName = (payload.GetProperty("newName").GetString() ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(oldName) || string.IsNullOrEmpty(newName) || oldName == newName)
            return BuildStatePayload();

        foreach (var m in _storage.Data.Macros)
        {
            var f = string.IsNullOrWhiteSpace(m.Folder) ? "Общие" : m.Folder.Trim();
            if (f.Equals(oldName, StringComparison.OrdinalIgnoreCase))
                m.Folder = newName;
        }

        var folders = _storage.Data.Settings.MacroFolders ?? new List<string>();
        for (int i = 0; i < folders.Count; i++)
        {
            if (folders[i].Equals(oldName, StringComparison.OrdinalIgnoreCase))
                folders[i] = newName;
        }
        _storage.Data.Settings.MacroFolders = folders.Distinct(StringComparer.OrdinalIgnoreCase).ToList();

        var collapsed = _storage.Data.Settings.CollapsedMacroFolders ?? new List<string>();
        for (int i = 0; i < collapsed.Count; i++)
        {
            if (collapsed[i].Equals(oldName, StringComparison.OrdinalIgnoreCase))
                collapsed[i] = newName;
        }
        _storage.Data.Settings.CollapsedMacroFolders = collapsed.Distinct(StringComparer.OrdinalIgnoreCase).ToList();

        _storage.Save();
        return BuildStatePayload();
    }


    private Task<object> HandleRunMacroAsync(JsonElement payload)
    {
        var macroId = payload.GetProperty("macroId").GetString() ?? "";
        var sessionIds = new List<string>();

        if (payload.TryGetProperty("sessionIds", out var arr) && arr.ValueKind == JsonValueKind.Array)
        {
            foreach (var el in arr.EnumerateArray())
            {
                var sid = el.GetString();
                if (!string.IsNullOrEmpty(sid)) sessionIds.Add(sid);
            }
        }
        else if (payload.TryGetProperty("sessionId", out var sidEl))
        {
            var sid = sidEl.GetString();
            if (!string.IsNullOrEmpty(sid)) sessionIds.Add(sid);
        }

        #region EXPERIMENTAL_ONU_PORTS
        Dictionary<string, string>? variables = null;
        if (payload.TryGetProperty("variables", out var varsEl) && varsEl.ValueKind == JsonValueKind.Object)
        {
            variables = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (var prop in varsEl.EnumerateObject())
            {
                variables[prop.Name] = prop.Value.GetString() ?? string.Empty;
            }
        }
        #endregion

        bool? insertOnly = null;
        if (payload.TryGetProperty("insertOnly", out var ioEl) && (ioEl.ValueKind == JsonValueKind.True || ioEl.ValueKind == JsonValueKind.False))
        {
            insertOnly = ioEl.GetBoolean();
        }

        int? repeatIntervalSec = null;
        if (payload.TryGetProperty("repeatIntervalSec", out var riEl) && riEl.TryGetInt32(out int riVal))
        {
            repeatIntervalSec = Math.Max(0, riVal);
        }

        int? repeatDurationSec = null;
        if (payload.TryGetProperty("repeatDurationSec", out var rdEl) && rdEl.TryGetInt32(out int rdVal))
        {
            repeatDurationSec = Math.Max(0, rdVal);
        }

        foreach (var sid in sessionIds)
        {
            var session = _sessions.GetSession(sid);
            if (session != null)
            {
                _ = Task.Run(() => _macroRunner.RunMacroAsync(macroId, session, variables, insertOnly, repeatIntervalSec, repeatDurationSec));
            }
        }

        return Task.FromResult<object>(new { started = sessionIds.Count });
    }

    private object HandleCancelMacro(JsonElement payload)
    {
        var sid = payload.GetProperty("sessionId").GetString() ?? "";
        _macroRunner.CancelForSession(sid);
        return new { cancelled = true };
    }

    private object HandleSaveTunnel(JsonElement payload)
    {
        var incoming = JsonSerializer.Deserialize<SshTunnelRule>(payload.GetRawText(), JsonOptions)
            ?? throw new ArgumentException("Некорректные данные туннеля.");

        if (string.IsNullOrWhiteSpace(incoming.Name))
            throw new ArgumentException("Укажите название туннеля.");
        if (string.IsNullOrWhiteSpace(incoming.SshBookmarkId))
            throw new ArgumentException("Выберите SSH-сервер (закладку) для туннеля.");
        if (string.IsNullOrWhiteSpace(incoming.Id))
            incoming.Id = Guid.NewGuid().ToString("N");
        if (string.IsNullOrWhiteSpace(incoming.ProfileId))
            incoming.ProfileId = _storage.Data.Settings.ActiveProfileId ?? "default";
        if (string.IsNullOrWhiteSpace(incoming.BindHost))
            incoming.BindHost = "127.0.0.1";
        if (string.IsNullOrWhiteSpace(incoming.RemoteHost))
            incoming.RemoteHost = "127.0.0.1";
        incoming.LocalPort = Math.Clamp(incoming.LocalPort, 1, 65535);
        incoming.RemotePort = Math.Clamp(incoming.RemotePort, 1, 65535);

        int idx = _storage.Data.Tunnels.FindIndex(t => t.Id == incoming.Id);
        if (idx >= 0)
            _storage.Data.Tunnels[idx] = incoming;
        else
            _storage.Data.Tunnels.Add(incoming);

        _storage.Save();
        return BuildStatePayload();
    }

    private object HandleDeleteTunnel(JsonElement payload)
    {
        var id = payload.GetProperty("id").GetString() ?? "";
        _tunnels.StopTunnel(id);
        _storage.Data.Tunnels.RemoveAll(t => t.Id == id);
        _storage.Save();
        return BuildStatePayload();
    }

    private async Task<object> HandleStartTunnelAsync(JsonElement payload)
    {
        var id = payload.GetProperty("id").GetString() ?? "";
        return await _tunnels.StartTunnelAsync(id);
    }

    private object HandleStopTunnel(JsonElement payload)
    {
        var id = payload.GetProperty("id").GetString() ?? "";
        _tunnels.StopTunnel(id);
        return new { stopped = true, tunnelId = id, statuses = _tunnels.GetStatuses() };
    }

    private object HandleLaunchExternal(JsonElement payload)
    {
        var req = JsonSerializer.Deserialize<ConnectRequest>(payload.GetRawText(), JsonOptions)
            ?? new ConnectRequest();

        string host = (req.Host ?? string.Empty).Trim();
        int port = req.Port;
        string username = (req.Username ?? string.Empty).Trim();

        if (!string.IsNullOrEmpty(req.BookmarkId))
        {
            var bm = _storage.Data.Bookmarks.FirstOrDefault(b => b.Id == req.BookmarkId);
            if (bm != null)
            {
                req.Protocol = bm.Protocol;
                if (string.IsNullOrEmpty(host)) host = (bm.Host ?? string.Empty).Trim();
                if (port <= 0) port = bm.Port;
                if (string.IsNullOrEmpty(username)) username = (bm.Username ?? string.Empty).Trim();
            }
        }

        if (string.IsNullOrWhiteSpace(host))
            throw new ArgumentException("Укажите IP-адрес или хост.");

        if (req.Protocol == ProtocolType.Rdp)
        {
            int effectivePort = port > 0 ? port : 3389;
            string addr = effectivePort == 3389 ? host : $"{host}:{effectivePort}";
            string credSource = string.IsNullOrWhiteSpace(username) ? "None" : "Manual";
            string? ruleName = null;

            if (string.IsNullOrWhiteSpace(username))
            {
                var resolved = _resolver.Resolve(new ConnectRequest
                {
                    BookmarkId = req.BookmarkId,
                    Protocol = ProtocolType.Rdp,
                    Host = host,
                    Port = effectivePort
                });
                if (!string.IsNullOrWhiteSpace(resolved.Username))
                {
                    username = resolved.Username.Trim();
                    credSource = resolved.Source;
                    ruleName = resolved.RuleName;
                }
            }

            if (!string.IsNullOrWhiteSpace(username))
            {
                string tmpRdp = Path.Combine(Path.GetTempPath(), $"AuraTerm_{Guid.NewGuid():N}.rdp");
                var sb = new StringBuilder();
                sb.AppendLine($"full address:s:{addr}");
                sb.AppendLine($"username:s:{username}");
                sb.AppendLine("prompt for credentials:i:1");
                File.WriteAllText(tmpRdp, sb.ToString(), Encoding.Unicode);
                Process.Start(new ProcessStartInfo("mstsc.exe", $"\"{tmpRdp}\"") { UseShellExecute = true });
            }
            else
            {
                Process.Start(new ProcessStartInfo("mstsc.exe", $"/v:{addr}") { UseShellExecute = true });
            }

            _storage.RecordRecentHost(host, effectivePort, ProtocolType.Rdp);
            return new
            {
                launched = true,
                protocol = "Rdp",
                target = addr,
                username,
                credSource,
                ruleName,
                recentHosts = _storage.Data.RecentHosts
            };
        }

        if (req.Protocol == ProtocolType.Web)
        {
            string url;
            if (host.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
                host.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                url = host;
            }
            else
            {
                string scheme = port == 80 ? "http" : "https";
                bool omitPort = port <= 0 || (scheme == "http" && port == 80) || (scheme == "https" && port == 443);
                url = omitPort ? $"{scheme}://{host}" : $"{scheme}://{host}:{port}";
            }

            if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) ||
                (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
            {
                throw new ArgumentException("Некорректный HTTP/HTTPS адрес.");
            }

            Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true });
            int effectivePort = port > 0 ? port : (uri.Port > 0 ? uri.Port : (uri.Scheme == "https" ? 443 : 80));
            _storage.RecordRecentHost(uri.Host, effectivePort, ProtocolType.Web);
            return new { launched = true, protocol = "Web", target = uri.AbsoluteUri, recentHosts = _storage.Data.RecentHosts };
        }

        throw new InvalidOperationException($"Неподдерживаемый внешний протокол: {req.Protocol}");
    }

    private async Task<object> HandleOpenSessionAsync(JsonElement payload)
    {
        var req = JsonSerializer.Deserialize<ConnectRequest>(payload.GetRawText(), JsonOptions)
            ?? new ConnectRequest();

        var (sessionId, title, creds) = await _sessions.OpenSessionAsync(req);
        if (req.Protocol == ProtocolType.Ssh && !string.IsNullOrWhiteSpace(req.BookmarkId))
            _tunnels.AutoStartForBookmark(req.BookmarkId);
        return new
        {
            sessionId,
            title,
            protocol = req.Protocol.ToString(),
            host = req.Host,
            port = req.Port,
            authSource = creds.Source,
            authRuleName = creds.RuleName,
            recentHosts = _storage.Data.RecentHosts
        };
    }

    private async Task<object> HandleSendInputAsync(JsonElement payload)
    {
        var sessionId = payload.GetProperty("sessionId").GetString() ?? "";
        var data = payload.GetProperty("data").GetString() ?? "";
        await _sessions.SendInputAsync(sessionId, data);
        return new { sent = true };
    }

    private object HandleResizeSession(JsonElement payload)
    {
        var sessionId = payload.GetProperty("sessionId").GetString() ?? "";
        int cols = payload.GetProperty("cols").GetInt32();
        int rows = payload.GetProperty("rows").GetInt32();
        _sessions.ResizeSession(sessionId, cols, rows);
        return new { resized = true };
    }

    private object HandleCloseSession(JsonElement payload)
    {
        var sessionId = payload.GetProperty("sessionId").GetString() ?? "";
        _macroRunner.CancelForSession(sessionId);
        _sftp.CloseForSession(sessionId);
        _monitor.ClearSession(sessionId);
        _sessions.CloseSession(sessionId);
        return new { closed = true };
    }

    private async Task<object> HandleSftpListAsync(JsonElement payload)
    {
        var sessionId = payload.GetProperty("sessionId").GetString() ?? "";
        var path = payload.TryGetProperty("path", out var pEl) ? pEl.GetString() : null;
        return await _sftp.ListDirectoryAsync(sessionId, path);
    }

    private async Task<object> HandleSftpDownloadAsync(JsonElement payload)
    {
        var sessionId = payload.GetProperty("sessionId").GetString() ?? "";
        var remotePath = payload.GetProperty("remotePath").GetString() ?? "";
        var fileName = Path.GetFileName(remotePath.TrimEnd('/'));

        string? savePath = Application.Current.Dispatcher.Invoke(() =>
        {
            var dlg = new SaveFileDialog
            {
                Title = "Сохранить файл с удалённого устройства",
                FileName = fileName,
                Filter = "Все файлы (*.*)|*.*"
            };
            return dlg.ShowDialog() == true ? dlg.FileName : null;
        });

        if (string.IsNullOrEmpty(savePath))
            return new { cancelled = true };

        await _sftp.DownloadFileAsync(sessionId, remotePath, savePath);
        return new { cancelled = false, savedPath = savePath };
    }

    private async Task<object> HandleSftpUploadAsync(JsonElement payload)
    {
        var sessionId = payload.GetProperty("sessionId").GetString() ?? "";
        var remoteDir = payload.GetProperty("remoteDir").GetString() ?? "/";

        string[]? files = Application.Current.Dispatcher.Invoke(() =>
        {
            var dlg = new OpenFileDialog
            {
                Title = "Выберите файл(ы) для загрузки на устройство",
                Multiselect = true,
                Filter = "Все файлы (*.*)|*.*"
            };
            return dlg.ShowDialog() == true ? dlg.FileNames : null;
        });

        if (files == null || files.Length == 0)
            return new { cancelled = true, count = 0 };

        foreach (var f in files)
        {
            await _sftp.UploadFileAsync(sessionId, f, remoteDir);
        }
        return new { cancelled = false, count = files.Length };
    }

    private async Task<object> HandleSftpDropUploadAsync(JsonElement payload, List<string>? droppedPaths)
    {
        var sessionId = payload.GetProperty("sessionId").GetString() ?? "";
        var remoteDir = payload.GetProperty("remoteDir").GetString() ?? "/";
        if (droppedPaths == null || droppedPaths.Count == 0)
            return new { count = 0 };

        int uploaded = 0;
        foreach (var path in droppedPaths)
        {
            if (File.Exists(path))
            {
                await _sftp.UploadFileAsync(sessionId, path, remoteDir);
                uploaded++;
            }
            else if (Directory.Exists(path))
            {
                uploaded += await UploadDirectoryRecursiveAsync(sessionId, path, remoteDir);
            }
        }
        Emit("sftpUploaded", new { sessionId, count = uploaded });
        return new { count = uploaded };
    }

    private async Task<int> UploadDirectoryRecursiveAsync(string sessionId, string localDir, string remoteParent)
    {
        string dirName = Path.GetFileName(localDir.TrimEnd('\\', '/'));
        string targetDir = remoteParent.TrimEnd('/') + "/" + dirName;
        try { await _sftp.CreateDirectoryAsync(sessionId, targetDir); } catch { }

        int count = 0;
        foreach (var f in Directory.GetFiles(localDir))
        {
            await _sftp.UploadFileAsync(sessionId, f, targetDir);
            count++;
        }
        foreach (var sub in Directory.GetDirectories(localDir))
        {
            count += await UploadDirectoryRecursiveAsync(sessionId, sub, targetDir);
        }
        return count;
    }

    private async Task<object> HandleSftpMkdirAsync(JsonElement payload)
    {
        var sessionId = payload.GetProperty("sessionId").GetString() ?? "";
        var remotePath = payload.GetProperty("remotePath").GetString() ?? "";
        await _sftp.CreateDirectoryAsync(sessionId, remotePath);
        return new { ok = true };
    }

    private async Task<object> HandleSftpRenameAsync(JsonElement payload)
    {
        var sessionId = payload.GetProperty("sessionId").GetString() ?? "";
        var oldPath = payload.GetProperty("oldPath").GetString() ?? "";
        var newPath = payload.GetProperty("newPath").GetString() ?? "";
        await _sftp.RenameOrMoveAsync(sessionId, oldPath, newPath);
        return new { ok = true };
    }

    private async Task<object> HandleSftpDeleteAsync(JsonElement payload)
    {
        var sessionId = payload.GetProperty("sessionId").GetString() ?? "";
        var remotePath = payload.GetProperty("remotePath").GetString() ?? "";
        bool isDir = payload.TryGetProperty("isDirectory", out var dEl) && dEl.GetBoolean();
        await _sftp.DeleteAsync(sessionId, remotePath, isDir);
        return new { ok = true };
    }

    private async Task<object> HandleSftpReadTextAsync(JsonElement payload)
    {
        var sessionId = payload.GetProperty("sessionId").GetString() ?? "";
        var remotePath = payload.GetProperty("remotePath").GetString() ?? "";
        var content = await _sftp.ReadTextFileAsync(sessionId, remotePath);
        return new { content, remotePath };
    }

    private async Task<object> HandleSftpWriteTextAsync(JsonElement payload)
    {
        var sessionId = payload.GetProperty("sessionId").GetString() ?? "";
        var remotePath = payload.GetProperty("remotePath").GetString() ?? "";
        var content = payload.GetProperty("content").GetString() ?? "";
        await _sftp.WriteTextFileAsync(sessionId, remotePath, content);
        return new { ok = true };
    }

    private async Task<object> HandleSftpChmodAsync(JsonElement payload)
    {
        var sessionId = payload.GetProperty("sessionId").GetString() ?? "";
        var remotePath = payload.GetProperty("remotePath").GetString() ?? "";
        var mode = payload.GetProperty("mode").GetString() ?? "644";
        bool recursive = payload.TryGetProperty("recursive", out var rEl) && rEl.GetBoolean();
        await _sftp.ChmodAsync(sessionId, remotePath, mode, recursive);
        return new { ok = true };
    }

    private async Task<object> HandleGetServerMetricsAsync(JsonElement payload)
    {
        var sessionId = payload.GetProperty("sessionId").GetString() ?? "";
        return await _monitor.SampleAsync(sessionId);
    }

    private object HandleOpenDataFolder()
    {
        Process.Start(new ProcessStartInfo
        {
            FileName = "explorer.exe",
            Arguments = $"\"{_storage.DataDirectory}\"",
            UseShellExecute = true
        });
        return new { opened = true };
    }

    private object HandleDetachTab(JsonElement payload)
    {
        string reqJson = payload.TryGetProperty("connectRequest", out var reqEl) ? reqEl.GetRawText() : "{}";
        double? ox = payload.TryGetProperty("offsetX", out var xEl) && xEl.ValueKind == JsonValueKind.Number && xEl.TryGetDouble(out var xv) ? xv : null;
        double? oy = payload.TryGetProperty("offsetY", out var yEl) && yEl.ValueKind == JsonValueKind.Number && yEl.TryGetDouble(out var yv) ? yv : null;
        _detachWindowAction?.Invoke(reqJson, ox, oy);
        return new { detached = true };
    }

    private object HandleWindowAction(JsonElement payload)
    {
        var cmd = payload.GetProperty("command").GetString() ?? "";
        Application.Current.Dispatcher.Invoke(() => _windowAction(cmd));
        return new { ok = true };
    }

    public void EmitExternalUri(string rawUri)
    {
        var parsed = UriProtocolService.ParseUri(rawUri);
        if (parsed != null) Emit("externalUri", parsed);
    }

    private object HandleRegisterUriProtocol()
    {
        var exe = UriProtocolService.RegisterProtocol();
        return new { registered = true, exePath = exe };
    }

    private object HandleUnregisterUriProtocol()
    {
        UriProtocolService.UnregisterProtocol();
        return new { registered = false };
    }

    private object HandleRegisterExplorerMenu()
    {
        var exe = UriProtocolService.RegisterExplorerContextMenu();
        return new { registered = true, exePath = exe };
    }

    private object HandleUnregisterExplorerMenu()
    {
        UriProtocolService.UnregisterExplorerContextMenu();
        return new { registered = false };
    }

    private object HandleOpenExtensionFolder()
    {
        var extDir = Path.Combine(AppContext.BaseDirectory, "BrowserExtension");
        Directory.CreateDirectory(extDir);
        Process.Start(new ProcessStartInfo
        {
            FileName = "explorer.exe",
            Arguments = $"\"{extDir}\"",
            UseShellExecute = true
        });
        return new { opened = true, path = extDir };
    }

    private object HandleListSessionLogs()
    {
        var dir = _sessions.GetLogsDirectory();
        var files = new List<object>();
        try
        {
            if (Directory.Exists(dir))
            {
                foreach (var fi in new DirectoryInfo(dir).GetFiles("*.log").OrderByDescending(f => f.LastWriteTimeUtc).Take(60))
                {
                    files.Add(new { name = fi.Name, size = fi.Length, modified = fi.LastWriteTime.ToString("yyyy-MM-dd HH:mm") });
                }
            }
        }
        catch { }
        return new { logsDir = dir, files };
    }

    private object HandleFileServerStartTftp(JsonElement payload)
    {
        int port = payload.TryGetProperty("port", out var pEl) && pEl.TryGetInt32(out int p) ? p : 69;
        bool allowUpload = !payload.TryGetProperty("allowUpload", out var uEl) || uEl.GetBoolean();
        string? rootDir = payload.TryGetProperty("rootDirectory", out var rEl) ? rEl.GetString() : null;
        int autoStopSec = payload.TryGetProperty("autoStopSeconds", out var asEl) && asEl.TryGetInt32(out int sec) ? sec : 0;
        return _fileServer.StartTftp(port, allowUpload, rootDir, autoStopSec);
    }

    private object HandleFileServerStartHttp(JsonElement payload)
    {
        int port = payload.TryGetProperty("port", out var pEl) && pEl.TryGetInt32(out int p) ? p : 8080;
        string? rootDir = payload.TryGetProperty("rootDirectory", out var rEl) ? rEl.GetString() : null;
        int autoStopSec = payload.TryGetProperty("autoStopSeconds", out var asEl) && asEl.TryGetInt32(out int sec) ? sec : 0;
        return _fileServer.StartHttp(port, rootDir, autoStopSec);
    }

    private object HandleFileServerPickRoot()
    {
        string? picked = null;
        Application.Current.Dispatcher.Invoke(() =>
        {
            var owner = Application.Current.Windows.OfType<Window>().FirstOrDefault(w => w.IsActive)
                        ?? Application.Current.MainWindow;
            Directory.CreateDirectory(_fileServer.RootDirectory);
            var dlg = new OpenFolderDialog
            {
                Title = "Выберите корневую папку для TFTP / HTTP сервера",
                InitialDirectory = _fileServer.RootDirectory
            };
            bool? ok = owner != null ? dlg.ShowDialog(owner) : dlg.ShowDialog();
            if (ok == true) picked = dlg.FolderName;
        });
        if (!string.IsNullOrWhiteSpace(picked))
            _fileServer.SetRootDirectory(picked);
        return _fileServer.GetStatus();
    }

    private object HandleFileServerOpenRoot()
    {
        Directory.CreateDirectory(_fileServer.RootDirectory);
        Process.Start(new ProcessStartInfo
        {
            FileName = "explorer.exe",
            Arguments = $"\"{_fileServer.RootDirectory}\"",
            UseShellExecute = true
        });
        return new { opened = true, path = _fileServer.RootDirectory };
    }

    private object HandleFileServerClearLog()
    {
        _fileServer.ClearLogs();
        return _fileServer.GetStatus();
    }

    private async Task<object> HandleSshKeyGenerateAsync(JsonElement payload)
    {
        string name = payload.TryGetProperty("name", out var nEl) ? (nEl.GetString() ?? "") : "";
        string alg = payload.TryGetProperty("algorithm", out var aEl) ? (aEl.GetString() ?? "ed25519") : "ed25519";
        string comment = payload.TryGetProperty("comment", out var cEl) ? (cEl.GetString() ?? "") : "";
        string passphrase = payload.TryGetProperty("passphrase", out var pEl) ? (pEl.GetString() ?? "") : "";
        var key = await _sshKeys.GenerateKeyAsync(name, alg, comment, passphrase);
        return new { created = key, keys = _sshKeys.ListKeys(), portableDir = _sshKeys.PortableKeysDirectory };
    }

    private object HandleSshKeyDelete(JsonElement payload)
    {
        string path = payload.GetProperty("privateKeyPath").GetString() ?? "";
        bool deleted = _sshKeys.DeletePortableKey(path);
        return new { deleted, keys = _sshKeys.ListKeys(), portableDir = _sshKeys.PortableKeysDirectory };
    }

    private async Task<object> HandleSshKeyDeployAsync(JsonElement payload)
    {
        string pubKey = payload.TryGetProperty("publicKey", out var kEl) ? (kEl.GetString() ?? "") : "";
        string? sessionId = payload.TryGetProperty("sessionId", out var sEl) ? sEl.GetString() : null;
        string? bookmarkId = payload.TryGetProperty("bookmarkId", out var bEl) ? bEl.GetString() : null;
        string message = await _sshKeys.DeployKeyAsync(pubKey, sessionId, bookmarkId);
        return new { ok = true, message };
    }

    private object HandleSshKeyOpenFolder()
    {
        Directory.CreateDirectory(_sshKeys.PortableKeysDirectory);
        Process.Start(new ProcessStartInfo
        {
            FileName = "explorer.exe",
            Arguments = $"\"{_sshKeys.PortableKeysDirectory}\"",
            UseShellExecute = true
        });
        return new { opened = true, path = _sshKeys.PortableKeysDirectory };
    }

    private object HandleImportCompetitor(JsonElement payload)
    {
        string source = payload.TryGetProperty("source", out var sEl) ? (sEl.GetString() ?? "").Trim().ToLowerInvariant() : "";
        string profileId = payload.TryGetProperty("profileId", out var pEl) ? (pEl.GetString() ?? "default") : (_storage.Data.Settings.ActiveProfileId ?? "default");
        bool pickCustomFile = payload.TryGetProperty("pickFile", out var pfEl) && pfEl.GetBoolean();

        ImportSummary summary;
        if (source == "putty")
        {
            summary = _competitorImport.ImportPutty(profileId);
        }
        else if (source == "openssh")
        {
            string? filePath = null;
            if (pickCustomFile)
            {
                filePath = PickSingleFile("Выберите файл SSH config", "SSH config|config;*.conf;*.txt|*.*|*.*");
                if (string.IsNullOrEmpty(filePath)) return new { cancelled = true };
            }
            summary = _competitorImport.ImportOpenSsh(filePath, profileId);
        }
        else if (source == "mobaxterm")
        {
            string? filePath = PickSingleFile("Выберите файл сессий MobaXterm (.mxtsessions)", "MobaXterm Sessions (*.mxtsessions)|*.mxtsessions|Все файлы (*.*)|*.*");
            if (string.IsNullOrEmpty(filePath)) return new { cancelled = true };
            summary = _competitorImport.ImportMobaXterm(filePath, profileId);
        }
        else if (source == "securecrt")
        {
            string? picked = null;
            Application.Current.Dispatcher.Invoke(() =>
            {
                var owner = Application.Current.Windows.OfType<Window>().FirstOrDefault(w => w.IsActive) ?? Application.Current.MainWindow;
                string defDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "VanDyke", "Config", "Sessions");
                var dlg = new OpenFolderDialog
                {
                    Title = "Выберите папку Sessions от SecureCRT",
                    InitialDirectory = Directory.Exists(defDir) ? defDir : Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments)
                };
                bool? ok = owner != null ? dlg.ShowDialog(owner) : dlg.ShowDialog();
                if (ok == true) picked = dlg.FolderName;
            });
            if (string.IsNullOrEmpty(picked)) return new { cancelled = true };
            summary = _competitorImport.ImportSecureCrt(picked, profileId);
        }
        else
        {
            throw new ArgumentException($"Неизвестный источник импорта: {source}");
        }

        return new
        {
            cancelled = false,
            summary = new
            {
                source = summary.Source,
                imported = summary.Imported,
                skippedDuplicates = summary.SkippedDuplicates,
                totalFound = summary.TotalFound
            },
            state = BuildStatePayload()
        };
    }

    private static string? PickSingleFile(string title, string filter)
    {
        string? picked = null;
        Application.Current.Dispatcher.Invoke(() =>
        {
            var owner = Application.Current.Windows.OfType<Window>().FirstOrDefault(w => w.IsActive) ?? Application.Current.MainWindow;
            var dlg = new OpenFileDialog { Title = title, Filter = filter };
            bool? ok = owner != null ? dlg.ShowDialog(owner) : dlg.ShowDialog();
            if (ok == true) picked = dlg.FileName;
        });
        return picked;
    }

    private object HandlePickFolder(JsonElement payload)
    {
        string title = payload.TryGetProperty("title", out var tEl) ? (tEl.GetString() ?? "Выберите папку") : "Выберите папку";
        string initial = payload.TryGetProperty("initialDirectory", out var iEl) ? (iEl.GetString() ?? "") : "";
        string? picked = null;
        Application.Current.Dispatcher.Invoke(() =>
        {
            var owner = Application.Current.Windows.OfType<Window>().FirstOrDefault(w => w.IsActive) ?? Application.Current.MainWindow;
            var dlg = new OpenFolderDialog { Title = title };
            if (!string.IsNullOrWhiteSpace(initial) && Directory.Exists(initial))
                dlg.InitialDirectory = initial;
            bool? ok = owner != null ? dlg.ShowDialog(owner) : dlg.ShowDialog();
            if (ok == true) picked = dlg.FolderName;
        });
        return new { cancelled = string.IsNullOrEmpty(picked), path = picked ?? "" };
    }

    private object HandleNetDiagScanSubnet(JsonElement payload)
    {
        string target = payload.TryGetProperty("target", out var tEl) ? (tEl.GetString() ?? "") : "";
        int timeoutMs = payload.TryGetProperty("timeoutMs", out var tmEl) && tmEl.TryGetInt32(out int tm) ? tm : 500;
        bool resolveDns = !payload.TryGetProperty("resolveDns", out var dEl) || dEl.GetBoolean();
        return _netDiag.StartSubnetScan(target, timeoutMs, resolveDns);
    }

    private object HandleNetDiagScanPorts(JsonElement payload)
    {
        string host = payload.TryGetProperty("host", out var hEl) ? (hEl.GetString() ?? "") : "";
        string ports = payload.TryGetProperty("ports", out var pEl) ? (pEl.GetString() ?? "") : "22,23,80,443,3389,8080,8291";
        int timeoutMs = payload.TryGetProperty("timeoutMs", out var tmEl) && tmEl.TryGetInt32(out int tm) ? tm : 500;
        bool grabBanner = payload.TryGetProperty("grabBanner", out var bEl) && bEl.GetBoolean();
        return _netDiag.StartPortScan(host, ports, timeoutMs, grabBanner);
    }

    private object HandleNetDiagWol(JsonElement payload)
    {
        string mac = payload.TryGetProperty("mac", out var mEl) ? (mEl.GetString() ?? "") : "";
        string? broadcast = payload.TryGetProperty("broadcast", out var bEl) ? bEl.GetString() : "255.255.255.255";
        int port = payload.TryGetProperty("port", out var pEl) && pEl.TryGetInt32(out int p) ? p : 9;
        return _netDiag.SendWakeOnLan(mac, broadcast, port);
    }

    private void Emit(string type, object payload)
    {
        var json = JsonSerializer.Serialize(new { type, payload }, JsonOptions);
        _postJson(json);
    }
}
