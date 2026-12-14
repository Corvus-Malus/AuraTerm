using System.Text.Json.Serialization;

namespace AuraTerm.Models;

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum ProtocolType
{
    Local,
    Ssh,
    Telnet,
    Serial,
    RawTcp,
    Rdp,
    Web
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum QuickConnectMode
{
    Ask,
    Telnet,
    Ssh,
    RawTcp,
    Rdp,
    Web
}

public class Bookmark
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Name { get; set; } = string.Empty;
    public string Host { get; set; } = string.Empty;
    public int Port { get; set; } = 22;
    public ProtocolType Protocol { get; set; } = ProtocolType.Ssh;
    public string Username { get; set; } = string.Empty;
    public string PasswordEncrypted { get; set; } = string.Empty;
    public string PrivateKeyPath { get; set; } = string.Empty;
    public string Group { get; set; } = "Общие";
    public bool IsPinned { get; set; }
    public string Color { get; set; } = "#0A84FF";
    public string Notes { get; set; } = string.Empty;
    public string PostLoginMacroId { get; set; } = string.Empty;
    public int PostLoginMacroDelayMs { get; set; } = 700;
    public List<MacroStep> InlinePostLoginMacroSteps { get; set; } = new();
    public string JumpHostBookmarkId { get; set; } = string.Empty;
    public string AutoReconnectMode { get; set; } = string.Empty; // "" = global | "on" | "off"
    public string ShellCommand { get; set; } = string.Empty;
    public string WorkingDirectory { get; set; } = string.Empty;
    public string StartupCommands { get; set; } = string.Empty;
    public int SerialBaudRate { get; set; } = 115200;
    public int SerialDataBits { get; set; } = 8;
    public string SerialParity { get; set; } = "None";
    public string SerialStopBits { get; set; } = "One";
    public string ProfileId { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class SubnetRule
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Name { get; set; } = string.Empty;
    public string Pattern { get; set; } = string.Empty; // e.g. 10.0.0.0/16, 10.0.*.*, 10.0.0.1-10.0.255.254
    public bool ApplyToAllProtocols { get; set; } = true;
    public List<ProtocolType> Protocols { get; set; } = new() { ProtocolType.Telnet, ProtocolType.Ssh };
    public string Username { get; set; } = string.Empty;
    public string PasswordEncrypted { get; set; } = string.Empty;
    public string PrivateKeyPath { get; set; } = string.Empty;
    public string LoginPromptRegex { get; set; } = @"(?i)(login|username|user name|user)\s*:\s*$";
    public string PasswordPromptRegex { get; set; } = @"(?i)(password|passcode|passwd)\s*:\s*$";
    public int PriorityBoost { get; set; } = 0;
    public bool Enabled { get; set; } = true;
    public string PostLoginMacroId { get; set; } = string.Empty;
    public int PostLoginMacroDelayMs { get; set; } = 700;
    public List<MacroStep> InlinePostLoginMacroSteps { get; set; } = new();
    public string Notes { get; set; } = string.Empty;
    public string ProfileId { get; set; } = string.Empty;
}

public class RecentHost
{
    public string Host { get; set; } = string.Empty;
    public int Port { get; set; }
    public ProtocolType Protocol { get; set; }
    public DateTime LastConnectedUtc { get; set; } = DateTime.UtcNow;
}

public class HighlightRule
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Name { get; set; } = string.Empty;
    public string Pattern { get; set; } = string.Empty;
    public string Color { get; set; } = "#64D2FF";
    public bool Bold { get; set; } = false;
    public bool Enabled { get; set; } = true;
}

public class AutoRespondRule
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Name { get; set; } = string.Empty;
    public string Pattern { get; set; } = string.Empty;
    public string Action { get; set; } = "send"; // send | notify | beep | sendAndNotify
    public string Response { get; set; } = string.Empty; // e.g. " " or "y\r"
    public int CooldownMs { get; set; } = 1200;
    public bool Enabled { get; set; } = false;
}

public class CustomThemeDefinition
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public bool IsLight { get; set; } = false;
    public Dictionary<string, string> Ui { get; set; } = new();
    public Dictionary<string, string> Term { get; set; } = new();
}

public class WorkspaceProfile
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Name { get; set; } = string.Empty;
    public string Color { get; set; } = "#4F8CFF";
}

public class VarBarFieldDefinition
{
    public string Key { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string Placeholder { get; set; } = string.Empty;
    public string Separator { get; set; } = string.Empty;
    public string DefaultValue { get; set; } = string.Empty;
    public string Width { get; set; } = "sm"; // xs | sm | md | lg
}

public class VarBarProfileDefinition
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Badge { get; set; } = "VAR";
    public List<VarBarFieldDefinition> Fields { get; set; } = new();
}

public class SavedTabEntry
{
    public ProtocolType Protocol { get; set; } = ProtocolType.Local;
    public string Host { get; set; } = string.Empty;
    public int Port { get; set; } = 0;
    public string? BookmarkId { get; set; }
    public string? ShellCommand { get; set; }
    public string? Username { get; set; }
    public int SerialBaudRate { get; set; } = 115200;
}

public class AppSettings
{
    public string Language { get; set; } = "ru";
    public string ThemeId { get; set; } = "apple-termius-dark";
    public string FontFamily { get; set; } = "'Cascadia Mono', 'JetBrains Mono', Consolas, monospace";
    public int FontSize { get; set; } = 14;
    public string TerminalFontWeight { get; set; } = "400"; // 400 | 500 | 600 | 700
    public bool TerminalItalic { get; set; } = false;
    public double LetterSpacing { get; set; } = 0;
    public double UiScale { get; set; } = 1.0;
    public string UiFontFamily { get; set; } = "'Segoe UI Variable', 'Segoe UI', -apple-system, sans-serif";
    public int UiFontSize { get; set; } = 13;
    public string SidebarPosition { get; set; } = "right"; // left | right
    public string SidebarTabsMode { get; set; } = "top";  // top | vtabs | rail | icons
    public List<string> SidebarTabOrder { get; set; } = new() { "bookmarks", "subnets", "macros", "sftp", "themes" };
    public double LineHeight { get; set; } = 1.25;
    public string CursorStyle { get; set; } = "bar"; // bar, block, underline
    public bool CursorBlink { get; set; } = true;
    public int Scrollback { get; set; } = 10000;
    public QuickConnectMode QuickConnectMode { get; set; } = QuickConnectMode.Ask;
    public string DefaultShell { get; set; } = "powershell.exe";
    public bool CopyOnSelect { get; set; } = false;
    public bool RightClickPaste { get; set; } = true;
    public string RightClickAction { get; set; } = "pasteSmart";      // pasteSmart | paste | menu | copyOrPaste | none
    public string ShiftRightClickAction { get; set; } = "menu";       // menu | paste | copy | macroPopup | none
    public string MiddleClickAction { get; set; } = "paste";          // paste | menu | macroPopup | clear | splitH | none
    public string PasteShortcutMode { get; set; } = "ctrlV";          // ctrlV | ctrlShiftV | shiftInsert
    public string MacroPopupHotkey { get; set; } = "Ctrl+Space";      // Ctrl+Space | Alt+M | Ctrl+Shift+M | F1
    public string MacroRunClickMode { get; set; } = "single";         // single | double
    public bool EnableSessionLogging { get; set; } = true;
    public string CustomLogsDirectory { get; set; } = string.Empty;
    public int MaxSessionLogFiles { get; set; } = 50;
    public int MaxSessionLogAgeDays { get; set; } = 30;
    public int MaxSessionLogSizeMb { get; set; } = 10;
    public int MaxRecentHosts { get; set; } = 15;
    public bool EnableKeepAlive { get; set; } = true;
    public int KeepAliveIntervalSec { get; set; } = 60;
    public bool AutoReconnectEnabled { get; set; } = true;
    public int AutoReconnectDelaySec { get; set; } = 5;
    public int AutoReconnectMaxAttempts { get; set; } = 5;
    public bool EnableAutoRespond { get; set; } = true;
    public List<AutoRespondRule> AutoRespondRules { get; set; } = new();
    public bool ShowTooltips { get; set; } = true;
    public bool CheckUpdatesOnStart { get; set; } = true;
    public bool EnableTopologyCollector { get; set; } = false;
    public bool SmartTabNotifications { get; set; } = true;
    public string SmartNotifyScope { get; set; } = "system"; // app | system | badge
    public bool WarnMultiLinePaste { get; set; } = true;
    public string BellMode { get; set; } = "visual"; // off | visual | sound | both
    public string BellSound { get; set; } = "chime"; // chime | crystal | radar | retro | sonar
    public int BellVolume { get; set; } = 50; // 10..100
    public int BellRepeat { get; set; } = 1; // 1 | 2 | 3 | 5
    public int BellIntervalMs { get; set; } = 600; // 300 | 600 | 1000 | 2000 | 3000
    public bool FlashTaskbar { get; set; } = true;
    public bool EnableServerMonitoring { get; set; } = true;
    public int MonitoringIntervalSec { get; set; } = 5;
    public bool EnableSyntaxHighlighting { get; set; } = true;
    public bool AutoScroll { get; set; } = true;
    public bool CompactMode { get; set; } = false;
    public bool TitlebarIconsOnly { get; set; } = false;
    public string UiAnimations { get; set; } = "full"; // full | subtle | none
    public bool PulseActiveTabDot { get; set; } = true;
    public bool ActiveTabAccent { get; set; } = false;
    public bool RoundedWindowCorners { get; set; } = true;
    public bool DisableGpuAcceleration { get; set; } = false;
    public bool RestoreSessionOnStart { get; set; } = false;
    public List<SavedTabEntry> SavedTabs { get; set; } = new();
    public List<HighlightRule> HighlightRules { get; set; } = new();
    public List<string> CollapsedMacroFolders { get; set; } = new();
    public List<string> MacroFolders { get; set; } = new();
    public List<string> CollapsedBookmarkGroups { get; set; } = new();
    public List<string> BookmarkGroups { get; set; } = new();
    public List<CustomThemeDefinition> CustomThemes { get; set; } = new();
    public string TerminalSurfaceOverride { get; set; } = "theme"; // theme | black | graphite | navy | paper | #hex
    public Dictionary<string, string> CustomHotkeys { get; set; } = new();
    public string ActiveProfileId { get; set; } = "default";
    public List<WorkspaceProfile> Profiles { get; set; } = new();
    #region EXPERIMENTAL_ONU_PORTS
    public bool ExpOnuPortsEnabled { get; set; } = false;
    public string ActiveVarProfileId { get; set; } = "epon";
    public bool VarBarCollapsed { get; set; } = false;
    public bool VarBarPerTab { get; set; } = false;
    public List<VarBarProfileDefinition> CustomVarProfiles { get; set; } = new();
    #endregion
    public bool MasterPasswordEnabled { get; set; } = false;
    public List<WolDevice> WolDevices { get; set; } = new();
}

public class WolDevice
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Name { get; set; } = string.Empty;
    public string Mac { get; set; } = string.Empty;
    public string BroadcastIp { get; set; } = "255.255.255.255";
    public int Port { get; set; } = 9;
}

public class SshTunnelRule
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Name { get; set; } = string.Empty;
    public string SshBookmarkId { get; set; } = string.Empty;
    public string Type { get; set; } = "Local"; // Local (-L) | Remote (-R) | Dynamic (-D SOCKS5)
    public string BindHost { get; set; } = "127.0.0.1";
    public int LocalPort { get; set; } = 8080;
    public string RemoteHost { get; set; } = "127.0.0.1";
    public int RemotePort { get; set; } = 80;
    public bool AutoStartWithBookmark { get; set; } = false;
    public string ProfileId { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
}

public sealed record JumpHostConfig(string Name, string Host, int Port, ResolvedCredentials Creds);

public class AppVaultData
{
    public AppSettings Settings { get; set; } = new();
    public List<Bookmark> Bookmarks { get; set; } = new();
    public List<SubnetRule> SubnetRules { get; set; } = new();
    public List<MacroDefinition> Macros { get; set; } = new();
    public List<SshTunnelRule> Tunnels { get; set; } = new();
    public List<RecentHost> RecentHosts { get; set; } = new();
}

public class ConnectRequest
{
    public string? SessionId { get; set; }
    public string? BookmarkId { get; set; }
    public string? JumpHostBookmarkId { get; set; }
    public ProtocolType Protocol { get; set; } = ProtocolType.Local;
    public string Host { get; set; } = string.Empty;
    public int Port { get; set; } = 0;
    public string? Username { get; set; }
    public string? Password { get; set; }
    public string? PrivateKeyPath { get; set; }
    public string? ShellCommand { get; set; }
    public string? WorkingDirectory { get; set; }
    public string? StartupCommands { get; set; }
    public int StartupCommandsDelayMs { get; set; } = 700;
    public List<MacroStep>? InlinePostLoginMacroSteps { get; set; }
    public int SerialBaudRate { get; set; } = 115200;
    public int SerialDataBits { get; set; } = 8;
    public string SerialParity { get; set; } = "None";
    public string SerialStopBits { get; set; } = "One";
    public int Cols { get; set; } = 120;
    public int Rows { get; set; } = 32;
}

public class ResolvedCredentials
{
    public string Source { get; set; } = "None"; // Manual, Bookmark, SubnetRule, None
    public string? RuleName { get; set; }
    public string? MatchedPattern { get; set; }
    public string Username { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string PrivateKeyPath { get; set; } = string.Empty;
    public string LoginPromptRegex { get; set; } = @"(?i)(login|username|user name|user)\s*:\s*$";
    public string PasswordPromptRegex { get; set; } = @"(?i)(password|passcode|passwd)\s*:\s*$";
    public string PostLoginMacroId { get; set; } = string.Empty;
    public int PostLoginMacroDelayMs { get; set; } = 700;
    public List<MacroStep> InlinePostLoginMacroSteps { get; set; } = new();
    public bool HasCredentials => !string.IsNullOrEmpty(Username) || !string.IsNullOrEmpty(Password) || !string.IsNullOrEmpty(PrivateKeyPath);
}
