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

    public static bool IsAuraTermUri(string? arg) =>
        !string.IsNullOrWhiteSpace(arg) &&
        arg.Trim().StartsWith("auraterm://", StringComparison.OrdinalIgnoreCase);

    public static string? FindUriArg(string[] args) =>
        args?.FirstOrDefault(IsAuraTermUri)?.Trim();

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

    public sealed record ParsedUri(string Mode, string Host, int Port, string? Username);

    public static ParsedUri? ParseUri(string rawUri)
    {
        if (!IsAuraTermUri(rawUri)) return null;
        try
        {
            var body = rawUri.Trim().Substring("auraterm://".Length).Trim('/');
            if (string.IsNullOrWhiteSpace(body)) return null;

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
}
