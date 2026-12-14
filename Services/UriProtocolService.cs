using System.IO;
using System.IO.Pipes;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace AuraTerm.Services;

/// <summary>
/// Handles custom auraterm:// URI links (from browser extensions or OS shortcuts),
/// single-instance Named Pipe forwarding, and user-level HKCU protocol registration (no admin required).
/// Supported URI formats:
///   auraterm://ask/10.0.10.1
///   auraterm://telnet/10.0.10.1:23
///   auraterm://ssh/user@10.0.20.5:22
///   auraterm://10.0.10.1
/// </summary>
public static class UriProtocolService
{
    private const string PipeName = "AuraTerm_UriProtocol_IPC_v1";
    private const string RegRootPath = @"Software\Classes\auraterm";
    private const string ExplorerBgPath = @"Software\Classes\Directory\Background\shell\AuraTerm";
    private const string ExplorerDirPath = @"Software\Classes\Directory\shell\AuraTerm";

    public static bool IsAuraTermUri(string? arg) =>
        !string.IsNullOrWhiteSpace(arg) &&
        arg.Trim().StartsWith("auraterm://", StringComparison.OrdinalIgnoreCase);

    public static string? FindUriArg(string[] args) =>
        args?.FirstOrDefault(IsAuraTermUri)?.Trim();

    /// <summary>
    /// Converts a "--cwd <folder>" CLI argument (e.g. from Windows Explorer context menu)
    /// into an internal auraterm://local/?cwd=... URI so both fresh launch and single-instance
    /// Named Pipe forwarding open a local shell directly in that directory.
    /// </summary>
    public static string? FindCwdArg(string[] args)
    {
        if (args == null || args.Length == 0) return null;
        for (int i = 0; i < args.Length; i++)
        {
            if (string.Equals(args[i], "--cwd", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
            {
                var raw = (args[i + 1] ?? string.Empty).Trim().Trim('"');
                // Windows Explorer passes "C:\"" for drive roots; normalize cleanly
                if (raw.Length == 2 && raw[1] == ':') raw += "\\";
                if (!string.IsNullOrWhiteSpace(raw) && Directory.Exists(raw))
                {
                    return "auraterm://local/?cwd=" + Uri.EscapeDataString(raw);
                }
            }
        }
        return null;
    }

    /// <summary>
    /// Attempts to forward an auraterm:// URI to an already-running AuraTerm instance.
    /// Returns true if an active instance received the URI (caller should exit cleanly).
    /// </summary>
    public static bool TryForwardToRunningInstance(string uri)
    {
        try
        {
            using var client = new NamedPipeClientStream(".", PipeName, PipeDirection.Out, PipeOptions.None);
            client.Connect(350);
            var bytes = Encoding.UTF8.GetBytes(uri);
            client.Write(bytes, 0, bytes.Length);
            client.Flush();
            return true;
        }
        catch
        {
            return false;
        }
    }

    /// <summary>
    /// Starts a background Named Pipe listener inside the primary AuraTerm instance so
    /// clicking links in a browser opens a new tab in the existing window instead of a duplicate app.
    /// </summary>
    public static CancellationTokenSource StartPipeServer(Action<string> onUriReceived)
    {
        var cts = new CancellationTokenSource();
        _ = Task.Run(async () =>
        {
            while (!cts.IsCancellationRequested)
            {
                try
                {
                    using var server = new NamedPipeServerStream(
                        PipeName,
                        PipeDirection.In,
                        NamedPipeServerStream.MaxAllowedServerInstances,
                        PipeTransmissionMode.Byte,
                        PipeOptions.Asynchronous);

                    await server.WaitForConnectionAsync(cts.Token);
                    using var reader = new StreamReader(server, Encoding.UTF8);
                    var msg = (await reader.ReadToEndAsync(cts.Token)).Trim();
                    if (IsAuraTermUri(msg))
                    {
                        onUriReceived(msg);
                    }
                }
                catch (OperationCanceledException)
                {
                    break;
                }
                catch
                {
                    try { await Task.Delay(250, cts.Token); } catch { break; }
                }
            }
        }, cts.Token);
        return cts;
    }

    public sealed record ParsedUri(string Mode, string Host, int Port, string? Username, string? WorkingDirectory = null);

    public static ParsedUri? ParseUri(string rawUri)
    {
        if (!IsAuraTermUri(rawUri)) return null;
        try
        {
            var body = rawUri.Trim().Substring("auraterm://".Length).Trim('/');
            if (string.IsNullOrWhiteSpace(body)) return null;

            // Special local working-directory URI: auraterm://local/?cwd=...
            if (body.StartsWith("local", StringComparison.OrdinalIgnoreCase))
            {
                int qPos = body.IndexOf("cwd=", StringComparison.OrdinalIgnoreCase);
                string? cwd = null;
                if (qPos >= 0)
                {
                    var val = body.Substring(qPos + 4);
                    int amp = val.IndexOf('&');
                    if (amp >= 0) val = val.Substring(0, amp);
                    cwd = Uri.UnescapeDataString(val).Trim();
                }
                return new ParsedUri("Local", string.Empty, 0, null, cwd);
            }

            string mode = "ask";
            string target = body;

            int slashIdx = body.IndexOf('/');
            if (slashIdx > 0)
            {
                var head = body.Substring(0, slashIdx).ToLowerInvariant();
                var rest = body.Substring(slashIdx + 1).Trim('/');
                if (head is "ask" or "telnet" or "ssh" or "rawtcp" or "raw" or "connect")
                {
                    mode = head switch
                    {
                        "telnet" => "Telnet",
                        "ssh" => "Ssh",
                        "rawtcp" or "raw" => "RawTcp",
                        _ => "Ask"
                    };
                    target = rest;
                }
            }

            // Strip query string if present
            int qIdx = target.IndexOf('?');
            if (qIdx >= 0) target = target.Substring(0, qIdx);
            target = Uri.UnescapeDataString(target).Trim();
            if (string.IsNullOrWhiteSpace(target)) return null;

            string? user = null;
            int atIdx = target.IndexOf('@');
            if (atIdx > 0)
            {
                user = target.Substring(0, atIdx).Trim();
                target = target.Substring(atIdx + 1).Trim();
            }

            string host = target;
            int port = 0;
            int colonIdx = target.LastIndexOf(':');
            if (colonIdx > 0 && int.TryParse(target.Substring(colonIdx + 1), out var p) && p is >= 1 and <= 65535)
            {
                host = target.Substring(0, colonIdx).Trim();
                port = p;
            }

            // Reject unsafe control characters
            if (string.IsNullOrWhiteSpace(host) || Regex.IsMatch(host, @"[\s\r\n\0]"))
                return null;

            return new ParsedUri(mode == "ask" ? "Ask" : mode, host, port, user);
        }
        catch
        {
            return null;
        }
    }

    public static string? BuildInitialConnectJson(string rawUri)
    {
        var parsed = ParseUri(rawUri);
        if (parsed == null) return null;
        return JsonSerializer.Serialize(new
        {
            mode = parsed.Mode,
            protocol = parsed.Mode == "Ask" ? (string?)null : parsed.Mode,
            host = parsed.Host,
            port = parsed.Port,
            username = parsed.Username
        });
    }

    public static bool IsProtocolRegistered()
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(RegRootPath + @"\shell\open\command");
            var val = key?.GetValue(null) as string;
            return !string.IsNullOrWhiteSpace(val) && val.Contains("AuraTerm", StringComparison.OrdinalIgnoreCase);
        }
        catch
        {
            return false;
        }
    }

    public static string RegisterProtocol()
    {
        var exePath = Environment.ProcessPath;
        if (string.IsNullOrWhiteSpace(exePath) || !File.Exists(exePath))
            throw new InvalidOperationException("Не удалось определить путь к AuraTerm.exe.");

        using var root = Registry.CurrentUser.CreateSubKey(RegRootPath);
        root.SetValue(null, "URL:AuraTerm Protocol");
        root.SetValue("URL Protocol", string.Empty);

        using var iconKey = root.CreateSubKey("DefaultIcon");
        iconKey.SetValue(null, $"\"{exePath}\",0");

        using var cmdKey = root.CreateSubKey(@"shell\open\command");
        cmdKey.SetValue(null, $"\"{exePath}\" \"%1\"");

        return exePath;
    }

    public static void UnregisterProtocol()
    {
        try
        {
            Registry.CurrentUser.DeleteSubKeyTree(RegRootPath, throwOnMissingSubKey: false);
        }
        catch { }
    }

    public static bool IsExplorerContextMenuRegistered()
    {
        try
        {
            using var k1 = Registry.CurrentUser.OpenSubKey(ExplorerBgPath + @"\command");
            var v1 = k1?.GetValue(null) as string;
            if (!string.IsNullOrWhiteSpace(v1) && v1.Contains("AuraTerm", StringComparison.OrdinalIgnoreCase))
                return true;
            using var k2 = Registry.CurrentUser.OpenSubKey(ExplorerDirPath + @"\command");
            var v2 = k2?.GetValue(null) as string;
            return !string.IsNullOrWhiteSpace(v2) && v2.Contains("AuraTerm", StringComparison.OrdinalIgnoreCase);
        }
        catch
        {
            return false;
        }
    }

    /// <summary>
    /// Adds "Открыть в AuraTerm" to Windows Explorer right-click menu using ONLY two
    /// isolated HKCU\...\shell\AuraTerm leaf keys (no admin rights, zero HKLM writes).
    /// </summary>
    public static string RegisterExplorerContextMenu()
    {
        var exePath = Environment.ProcessPath;
        if (string.IsNullOrWhiteSpace(exePath) || !File.Exists(exePath))
            throw new InvalidOperationException("Не удалось определить путь к AuraTerm.exe.");

        void WriteMenuKey(string path, string folderArg)
        {
            using var root = Registry.CurrentUser.CreateSubKey(path);
            root.SetValue(null, "Открыть в AuraTerm");
            root.SetValue("Icon", $"\"{exePath}\",0");
            using var cmd = root.CreateSubKey("command");
            cmd.SetValue(null, $"\"{exePath}\" --cwd \"{folderArg}\"");
        }

        // Right-click inside an open folder background (%V) and on a folder icon (%1)
        WriteMenuKey(ExplorerBgPath, "%V");
        WriteMenuKey(ExplorerDirPath, "%1");
        return exePath;
    }

    /// <summary>
    /// Completely removes ONLY the two isolated HKCU\...\shell\AuraTerm leaf keys.
    /// Cannot touch any Windows or third-party registry keys.
    /// </summary>
    public static void UnregisterExplorerContextMenu()
    {
        try { Registry.CurrentUser.DeleteSubKeyTree(ExplorerBgPath, throwOnMissingSubKey: false); } catch { }
        try { Registry.CurrentUser.DeleteSubKeyTree(ExplorerDirPath, throwOnMissingSubKey: false); } catch { }
    }
}
