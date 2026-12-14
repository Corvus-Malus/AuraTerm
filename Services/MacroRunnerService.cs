using System.Collections.Concurrent;
using System.Text;
using System.Text.RegularExpressions;
using AuraTerm.Models;
using AuraTerm.Sessions;

namespace AuraTerm.Services;

public class MacroRunnerService
{
    private readonly PortableStorageService _storage;
    private readonly ConcurrentDictionary<string, CancellationTokenSource> _runningBySession = new();

    public event Action<string, string, bool, int, string>? MacroProgress;

    public MacroRunnerService(PortableStorageService storage)
    {
        _storage = storage;
    }

    public void CancelForSession(string sessionId)
    {
        if (_runningBySession.TryRemove(sessionId, out var cts))
        {
            try { cts.Cancel(); } catch { }
            cts.Dispose();
        }
    }

    public async Task RunMacroAsync(
        string macroId,
        ITerminalSession session,
        Dictionary<string, string>? variables = null,
        bool? insertOnlyOverride = null,
        int? repeatIntervalSecOverride = null,
        int? repeatDurationSecOverride = null)
    {
        var macro = _storage.Data.Macros.FirstOrDefault(m => m.Id == macroId);
        if (macro == null) return;
        await RunMacroDefinitionAsync(macro, session, variables, insertOnlyOverride, repeatIntervalSecOverride, repeatDurationSecOverride);
    }

    public async Task RunMacroDefinitionAsync(
        MacroDefinition macro,
        ITerminalSession session,
        Dictionary<string, string>? variables = null,
        bool? insertOnlyOverride = null,
        int? repeatIntervalSecOverride = null,
        int? repeatDurationSecOverride = null)
    {
        if (macro == null || macro.Steps == null || macro.Steps.Count == 0) return;

        bool insertOnly = insertOnlyOverride ?? macro.InsertOnly;
        if (insertOnly)
        {
            var sb = new StringBuilder();
            CollectSnippetText(macro, depth: 0, variables, sb);
            var snippet = sb.ToString().TrimEnd('\r', '\n');
            if (!string.IsNullOrEmpty(snippet) && session.IsConnected)
            {
                await session.SendAsync(snippet);
            }
            MacroProgress?.Invoke(session.SessionId, macro.Id, false, macro.Steps.Count, $"Сниппет «{macro.Name}» вставлен");
            return;
        }

        int intervalSec = Math.Max(0, repeatIntervalSecOverride ?? macro.RepeatIntervalSec);
        int durationSec = Math.Max(0, repeatDurationSecOverride ?? macro.RepeatDurationSec);

        CancelForSession(session.SessionId);
        var cts = new CancellationTokenSource();
        _runningBySession[session.SessionId] = cts;

        MacroProgress?.Invoke(session.SessionId, macro.Id, true, 0,
            intervalSec > 0 ? $"⏱ Запуск «{macro.Name}» (каждые {intervalSec}с)..." : $"Запуск макроса «{macro.Name}»...");

        int runCount = 0;
        try
        {
            if (intervalSec <= 0)
            {
                await ExecuteStepsAsync(macro, session, depth: 0, cts.Token, variables);
                MacroProgress?.Invoke(session.SessionId, macro.Id, false, macro.Steps.Count, $"Макрос «{macro.Name}» выполнен");
            }
            else
            {
                DateTime? deadline = durationSec > 0 ? DateTime.UtcNow.AddSeconds(durationSec) : null;
                while (!cts.Token.IsCancellationRequested && session.IsConnected)
                {
                    runCount++;
                    string prefix = $"⏱ #{runCount} · ";
                    await ExecuteStepsAsync(macro, session, depth: 0, cts.Token, variables, prefix);

                    if (deadline.HasValue && DateTime.UtcNow >= deadline.Value)
                        break;

                    var nextRunAt = DateTime.UtcNow.AddSeconds(intervalSec);
                    while (!cts.Token.IsCancellationRequested && session.IsConnected)
                    {
                        var now = DateTime.UtcNow;
                        if (deadline.HasValue && now >= deadline.Value)
                            break;
                        var waitLeft = nextRunAt - now;
                        if (waitLeft <= TimeSpan.Zero)
                            break;

                        int nextSec = Math.Max(1, (int)Math.Ceiling(waitLeft.TotalSeconds));
                        string remPart = string.Empty;
                        if (deadline.HasValue)
                        {
                            var rem = deadline.Value - now;
                            if (rem < TimeSpan.Zero) rem = TimeSpan.Zero;
                            remPart = $" • осталось {FormatCountdown(rem)}";
                        }
                        MacroProgress?.Invoke(session.SessionId, macro.Id, true, 0,
                            $"⏱ «{macro.Name}» #{runCount} • след. через {nextSec}с{remPart}");

                        int delayMs = (int)Math.Min(1000, Math.Max(100, waitLeft.TotalMilliseconds));
                        if (deadline.HasValue)
                        {
                            double toEndMs = (deadline.Value - now).TotalMilliseconds;
                            if (toEndMs <= 0) break;
                            delayMs = (int)Math.Min(delayMs, Math.Max(50, toEndMs));
                        }
                        await Task.Delay(delayMs, cts.Token);
                    }

                    if (deadline.HasValue && DateTime.UtcNow >= deadline.Value)
                        break;
                }

                MacroProgress?.Invoke(session.SessionId, macro.Id, false, macro.Steps.Count,
                    $"⏱ «{macro.Name}» завершён (циклов: {runCount})");
            }
        }
        catch (OperationCanceledException)
        {
            string cancelMsg = intervalSec > 0
                ? $"⏱ «{macro.Name}» остановлен (циклов: {runCount})"
                : $"Макрос «{macro.Name}» остановлен";
            MacroProgress?.Invoke(session.SessionId, macro.Id, false, -1, cancelMsg);
        }
        catch (Exception ex)
        {
            MacroProgress?.Invoke(session.SessionId, macro.Id, false, -1, $"Ошибка макроса: {ex.Message}");
        }
        finally
        {
            if (_runningBySession.TryGetValue(session.SessionId, out var existing) && ReferenceEquals(existing, cts))
            {
                _runningBySession.TryRemove(session.SessionId, out _);
                cts.Dispose();
            }
        }
    }

    private static string FormatCountdown(TimeSpan ts)
    {
        int totalSec = Math.Max(0, (int)Math.Ceiling(ts.TotalSeconds));
        int h = totalSec / 3600;
        int m = (totalSec % 3600) / 60;
        int s = totalSec % 60;
        return h > 0 ? $"{h:D2}:{m:D2}:{s:D2}" : $"{m:D2}:{s:D2}";
    }

    private void CollectSnippetText(MacroDefinition macro, int depth, Dictionary<string, string>? variables, StringBuilder sb)
    {
        if (depth > 10) return;
        foreach (var step in macro.Steps)
        {
            if (step.Type == MacroStepType.Text)
            {
                var resolved = ResolveExpStepText(step, variables).Replace("\r", "").Replace("\n", " ");
                if (!string.IsNullOrEmpty(resolved))
                {
                    if (sb.Length > 0 && !char.IsWhiteSpace(sb[sb.Length - 1]) && !char.IsWhiteSpace(resolved[0]))
                        sb.Append(' ');
                    sb.Append(resolved);
                }
            }
            else if (step.Type == MacroStepType.CallMacro && !string.IsNullOrEmpty(step.TargetMacroId))
            {
                var child = _storage.Data.Macros.FirstOrDefault(m => m.Id == step.TargetMacroId);
                if (child != null)
                    CollectSnippetText(child, depth + 1, variables, sb);
            }
        }
    }

    private async Task ExecuteStepsAsync(MacroDefinition macro, ITerminalSession session, int depth, CancellationToken ct, Dictionary<string, string>? variables = null, string? statusPrefix = null)
    {
        if (depth > 10)
            throw new InvalidOperationException("Превышена глубина вложенности макросов (возможен цикл).");

        for (int i = 0; i < macro.Steps.Count; i++)
        {
            ct.ThrowIfCancellationRequested();
            if (!session.IsConnected)
                throw new InvalidOperationException("Сессия отключена.");

            var step = macro.Steps[i];
            MacroProgress?.Invoke(session.SessionId, macro.Id, true, i, (statusPrefix ?? string.Empty) + FormatStepLabel(step));

            switch (step.Type)
            {
                case MacroStepType.Text:
                    await ExecuteTextStepAsync(step, session, ct, variables);
                    break;

                case MacroStepType.KeyPress:
                    var seq = MapKeyNameToSequence(step.KeyName);
                    if (!string.IsNullOrEmpty(seq))
                        await session.SendAsync(seq);
                    break;

                case MacroStepType.Sleep:
                    if (step.SleepMs > 0)
                        await Task.Delay(step.SleepMs, ct);
                    break;

                case MacroStepType.WaitForPattern:
                    await ExecuteWaitForPatternAsync(step, session, ct);
                    break;

                case MacroStepType.CallMacro:
                    if (!string.IsNullOrEmpty(step.TargetMacroId))
                    {
                        var child = _storage.Data.Macros.FirstOrDefault(m => m.Id == step.TargetMacroId);
                        if (child != null)
                            await ExecuteStepsAsync(child, session, depth + 1, ct, variables, statusPrefix);
                    }
                    break;
            }
        }
    }

    private async Task ExecuteTextStepAsync(MacroStep step, ITerminalSession session, CancellationToken ct, Dictionary<string, string>? variables = null)
    {
        var resolvedText = ResolveExpStepText(step, variables);
        if (string.IsNullOrEmpty(resolvedText))
            return;

        if (step.KeystrokeDelayMs <= 0)
        {
            await session.SendAsync(resolvedText);
            return;
        }

        foreach (char ch in resolvedText)
        {
            ct.ThrowIfCancellationRequested();
            await session.SendAsync(ch.ToString());
            await Task.Delay(step.KeystrokeDelayMs, ct);
        }
    }

    #region EXPERIMENTAL_ONU_PORTS
    private string ResolveExpStepText(MacroStep step, Dictionary<string, string>? variables)
    {
        var text = step.Text ?? string.Empty;
        if (variables == null || variables.Count == 0)
            return text;

        // Universal {key} placeholder replacement for ANY built-in or custom variable profile
        bool replacedAnyToken = false;
        if (text.Contains('{') && text.Contains('}'))
        {
            text = Regex.Replace(text, @"\{([a-zA-Z0-9_\-]+)\}", m =>
            {
                var key = m.Groups[1].Value;
                if (variables.TryGetValue(key, out var val))
                {
                    replacedAnyToken = true;
                    return val ?? string.Empty;
                }
                if (key.Equals("p1", StringComparison.OrdinalIgnoreCase) && variables.TryGetValue("port1", out var p1v))
                {
                    replacedAnyToken = true;
                    return p1v ?? string.Empty;
                }
                if (key.Equals("p2", StringComparison.OrdinalIgnoreCase) && variables.TryGetValue("port2", out var p2v))
                {
                    replacedAnyToken = true;
                    return p2v ?? string.Empty;
                }
                return m.Value;
            });
            if (replacedAnyToken)
                return text;
        }

        if (!_storage.Data.Settings.ExpOnuPortsEnabled)
            return text;

        if (!step.ExpUseSlot && !step.ExpUsePort1 && !step.ExpUsePort2)
            return text;

        variables.TryGetValue("slot", out var slot);
        variables.TryGetValue("port1", out var p1);
        variables.TryGetValue("port2", out var p2);
        slot ??= string.Empty;
        p1 ??= string.Empty;
        p2 ??= string.Empty;

        var sb = new StringBuilder();
        if (step.ExpUseSlot && !string.IsNullOrEmpty(slot))
        {
            sb.Append(slot);
            if (step.ExpUsePort1 && !string.IsNullOrEmpty(p1))
                sb.Append('/');
        }
        if (step.ExpUsePort1 && !string.IsNullOrEmpty(p1))
        {
            sb.Append(p1);
        }
        if (step.ExpUsePort2 && !string.IsNullOrEmpty(p2))
        {
            if (sb.Length > 0) sb.Append(':');
            sb.Append(p2);
        }

        return text + sb.ToString();
    }
    #endregion

    private static async Task ExecuteWaitForPatternAsync(MacroStep step, ITerminalSession session, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(step.Pattern))
            return;

        var tcs = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        var buffer = new StringBuilder();
        var sync = new object();

        void OnData(string chunk)
        {
            var clean = Regex.Replace(chunk, @"\x1B\[[0-9;?]*[A-Za-z]", "");
            lock (sync)
            {
                buffer.Append(clean);
                if (buffer.Length > 4096)
                    buffer.Remove(0, buffer.Length - 4096);

                var current = buffer.ToString();
                bool matched;
                try
                {
                    matched = current.Contains(step.Pattern, StringComparison.OrdinalIgnoreCase) ||
                              Regex.IsMatch(current, step.Pattern, RegexOptions.IgnoreCase);
                }
                catch
                {
                    matched = current.Contains(step.Pattern, StringComparison.OrdinalIgnoreCase);
                }

                if (matched)
                    tcs.TrySetResult(true);
            }
        }

        session.DataReceived += OnData;
        try
        {
            int timeout = step.WaitTimeoutMs > 0 ? step.WaitTimeoutMs : 15000;
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeoutCts.CancelAfter(timeout);

            using (timeoutCts.Token.Register(() => tcs.TrySetCanceled(timeoutCts.Token)))
            {
                await tcs.Task;
            }
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new TimeoutException($"Таймаут ожидания шаблона «{step.Pattern}».");
        }
        finally
        {
            session.DataReceived -= OnData;
        }
    }

    public static string MapKeyNameToSequence(string keyName)
    {
        if (string.IsNullOrWhiteSpace(keyName))
            return string.Empty;

        var k = keyName.Trim().ToUpperInvariant();

        // Ctrl+A .. Ctrl+Z
        if (k.StartsWith("CTRL+") && k.Length == 6 && k[5] >= 'A' && k[5] <= 'Z')
        {
            char ctrlChar = (char)(k[5] - 'A' + 1);
            return ctrlChar.ToString();
        }

        return k switch
        {
            "RETURN" or "ENTER" => "\r",
            "TAB" => "\t",
            "ESC" or "ESCAPE" => "\x1b",
            "BACKSPACE" or "BS" => "\x7f",
            "SPACE" => " ",
            "UP" or "ARROWUP" => "\x1b[A",
            "DOWN" or "ARROWDOWN" => "\x1b[B",
            "RIGHT" or "ARROWRIGHT" => "\x1b[C",
            "LEFT" or "ARROWLEFT" => "\x1b[D",
            "HOME" => "\x1b[H",
            "END" => "\x1b[F",
            "INSERT" => "\x1b[2~",
            "DELETE" or "DEL" => "\x1b[3~",
            "PAGEUP" or "PGUP" => "\x1b[5~",
            "PAGEDOWN" or "PGDN" => "\x1b[6~",
            "F1" => "\x1bOP",
            "F2" => "\x1bOQ",
            "F3" => "\x1bOR",
            "F4" => "\x1bOS",
            "F5" => "\x1b[15~",
            "F6" => "\x1b[17~",
            "F7" => "\x1b[18~",
            "F8" => "\x1b[19~",
            "F9" => "\x1b[20~",
            "F10" => "\x1b[21~",
            "F11" => "\x1b[23~",
            "F12" => "\x1b[24~",
            "CTRL+[" => "\x1b",
            "CTRL+]" => "\x1d",
            "CTRL+\\" => "\x1c",
            _ => keyName.Length == 1 ? keyName : string.Empty
        };
    }

    private static string FormatStepLabel(MacroStep step) => step.Type switch
    {
        MacroStepType.Text => $"Текст: {step.Text}",
        MacroStepType.KeyPress => $"Клавиша: {step.KeyName}",
        MacroStepType.Sleep => $"Пауза: {step.SleepMs} мс",
        MacroStepType.WaitForPattern => $"Ожидание: {step.Pattern}",
        MacroStepType.CallMacro => "Вызов вложенного макроса",
        _ => "Шаг"
    };
}
