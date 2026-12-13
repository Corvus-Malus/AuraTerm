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

    public async Task RunMacroAsync(string macroId, ITerminalSession session, Dictionary<string, string>? variables = null)
    {
        var macro = _storage.Data.Macros.FirstOrDefault(m => m.Id == macroId);
        if (macro == null) return;

        CancelForSession(session.SessionId);
        var cts = new CancellationTokenSource();
        _runningBySession[session.SessionId] = cts;

        MacroProgress?.Invoke(session.SessionId, macro.Id, true, 0, $"Запуск макроса «{macro.Name}»...");

        try
        {
            await ExecuteStepsAsync(macro, session, depth: 0, cts.Token, variables);
            MacroProgress?.Invoke(session.SessionId, macro.Id, false, macro.Steps.Count, $"Макрос «{macro.Name}» выполнен");
        }
        catch (OperationCanceledException)
        {
            MacroProgress?.Invoke(session.SessionId, macro.Id, false, -1, $"Макрос «{macro.Name}» остановлен");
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

    private async Task ExecuteStepsAsync(MacroDefinition macro, ITerminalSession session, int depth, CancellationToken ct, Dictionary<string, string>? variables = null)
    {
        if (depth > 10)
            throw new InvalidOperationException("Превышена глубина вложенности макросов (возможен цикл).");

        for (int i = 0; i < macro.Steps.Count; i++)
        {
            ct.ThrowIfCancellationRequested();
            if (!session.IsConnected)
                throw new InvalidOperationException("Сессия отключена.");

            var step = macro.Steps[i];
            MacroProgress?.Invoke(session.SessionId, macro.Id, true, i, FormatStepLabel(step));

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
                            await ExecuteStepsAsync(child, session, depth + 1, ct, variables);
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
