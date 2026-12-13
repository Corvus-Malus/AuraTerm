using System.Text.Json.Serialization;

namespace AuraTerm.Models;

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum MacroStepType
{
    Text,
    KeyPress,
    Sleep,
    WaitForPattern,
    CallMacro
}

public class MacroStep
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public MacroStepType Type { get; set; } = MacroStepType.Text;
    public string Text { get; set; } = string.Empty;
    public int KeystrokeDelayMs { get; set; } = 0;
    public string KeyName { get; set; } = "RETURN";
    public int SleepMs { get; set; } = 100;
    public string Pattern { get; set; } = string.Empty;
    public int WaitTimeoutMs { get; set; } = 15000;
    public string TargetMacroId { get; set; } = string.Empty;

    #region EXPERIMENTAL_ONU_PORTS
    public bool ExpUseSlot { get; set; } = false;
    public bool ExpUsePort1 { get; set; } = false;
    public bool ExpUsePort2 { get; set; } = false;
    #endregion
}

public class MacroDefinition
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string Name { get; set; } = string.Empty;
    public string Folder { get; set; } = "Общие";
    public string Color { get; set; } = string.Empty;
    public string Hotkey { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public bool RequireConfirmation { get; set; } = false;
    public bool InsertOnly { get; set; } = false;
    public string ClickMode { get; set; } = string.Empty; // "" = global, "single", "double"
    public int RepeatIntervalSec { get; set; } = 0;
    public int RepeatDurationSec { get; set; } = 0;
    public string ProfileId { get; set; } = string.Empty;
    public List<MacroStep> Steps { get; set; } = new();
}
