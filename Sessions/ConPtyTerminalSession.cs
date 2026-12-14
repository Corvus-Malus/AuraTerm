using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using AuraTerm.Models;
using Microsoft.Win32.SafeHandles;

namespace AuraTerm.Sessions;

/// <summary>
/// Genuine Windows ConPTY local terminal session (PowerShell / CMD / WSL)
/// with instant ResizePseudoConsole support so lines reflow cleanly without truncation.
/// </summary>
public class ConPtyTerminalSession : ITerminalSession
{
    private const uint EXTENDED_STARTUPINFO_PRESENT = 0x00080000;
    private const int PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE = 0x00020016;

    private readonly string _shellCommand;
    private readonly string? _workingDirectory;
    private int _cols;
    private int _rows;

    private IntPtr _hPC = IntPtr.Zero;
    private IntPtr _hProcess = IntPtr.Zero;
    private IntPtr _hThread = IntPtr.Zero;
    private FileStream? _inputStream;
    private FileStream? _outputStream;
    private SafeFileHandle? _inWriteSide;
    private SafeFileHandle? _outReadSide;
    private CancellationTokenSource? _cts;
    private volatile bool _disposed;
    private volatile bool _connected;

    public string SessionId { get; }
    public ProtocolType Protocol => ProtocolType.Local;
    public string DisplayTitle { get; }
    public bool IsConnected => _connected && !_disposed;

    public event Action<string>? DataReceived;
    public event Action<string, string>? StatusChanged;
    public event Action? AutoLoginCompleted;
    private int _readyFired;

    public ConPtyTerminalSession(string sessionId, ConnectRequest request)
    {
        SessionId = sessionId;
        _shellCommand = string.IsNullOrWhiteSpace(request.ShellCommand) ? "powershell.exe" : request.ShellCommand;
        _workingDirectory = string.IsNullOrWhiteSpace(request.WorkingDirectory) ? null : request.WorkingDirectory.Trim();
        _cols = Math.Max(20, request.Cols);
        _rows = Math.Max(5, request.Rows);

        var baseTitle = ResolveShellTitle(_shellCommand);
        if (!string.IsNullOrWhiteSpace(_workingDirectory))
        {
            var leaf = Path.GetFileName(_workingDirectory.TrimEnd('\\', '/'));
            DisplayTitle = string.IsNullOrWhiteSpace(leaf) ? $"{baseTitle} ({_workingDirectory})" : $"{baseTitle} · {leaf}";
        }
        else
        {
            DisplayTitle = baseTitle;
        }
    }

    private static string ResolveShellTitle(string cmd)
    {
        var lower = (cmd ?? "").Trim().ToLowerInvariant();
        if (lower.Contains("git") && lower.Contains("bash")) return "Git Bash";
        if (lower.Contains("wsl"))
        {
            var m = System.Text.RegularExpressions.Regex.Match(cmd ?? "", @"-d\s+""?([^\s""]+)""?", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
            if (m.Success) return $"WSL ({m.Groups[1].Value})";
            if (lower.Contains("zsh")) return "WSL (Zsh)";
            if (lower.Contains("bash")) return "WSL (Bash)";
            return "WSL";
        }
        if (lower.Contains("pwsh")) return "PowerShell 7";
        if (lower.Contains("powershell")) return "PowerShell";
        if (lower.Contains("cmd.exe") || lower == "cmd") return "CMD";
        try
        {
            var first = cmd.Trim();
            if (first.StartsWith('"'))
            {
                int endQ = first.IndexOf('"', 1);
                if (endQ > 1) first = first.Substring(1, endQ - 1);
            }
            else
            {
                int sp = first.IndexOf(' ');
                if (sp > 0) first = first.Substring(0, sp);
            }
            var exeName = Path.GetFileNameWithoutExtension(first);
            return string.IsNullOrWhiteSpace(exeName) ? "Локальный терминал" : exeName;
        }
        catch
        {
            return "Локальный терминал";
        }
    }

    public Task ConnectAsync(CancellationToken ct = default)
    {
        StatusChanged?.Invoke("connecting", $"Запуск {_shellCommand}...");

        try
        {
            if (!CreatePipe(out var inReadSide, out _inWriteSide, IntPtr.Zero, 0))
                throw new Win32Exception(Marshal.GetLastWin32Error(), "Не удалось создать input pipe для ConPTY.");

            if (!CreatePipe(out _outReadSide, out var outWriteSide, IntPtr.Zero, 0))
                throw new Win32Exception(Marshal.GetLastWin32Error(), "Не удалось создать output pipe для ConPTY.");

            var size = new COORD { X = (short)_cols, Y = (short)_rows };
            int hr = CreatePseudoConsole(size, inReadSide, outWriteSide, 0, out _hPC);
            if (hr != 0)
                throw new Win32Exception(hr, $"CreatePseudoConsole завершился с ошибкой 0x{hr:X8}");

            // Parent doesn't need the child ends once ConPTY duplicates them
            inReadSide.Dispose();
            outWriteSide.Dispose();

            StartProcessWithConPty(_shellCommand, _hPC);

            _inputStream = new FileStream(_inWriteSide, FileAccess.Write, 4096, false);
            _outputStream = new FileStream(_outReadSide, FileAccess.Read, 4096, false);

            _connected = true;
            StatusChanged?.Invoke("connected", $"Локальный shell: {_shellCommand}");

            _cts = new CancellationTokenSource();
            _ = Task.Run(() => ReadLoopAsync(_cts.Token));
            _ = Task.Run(async () =>
            {
                await Task.Delay(650);
                if (_connected && !_disposed && Interlocked.Exchange(ref _readyFired, 1) == 0)
                    AutoLoginCompleted?.Invoke();
            });
        }
        catch (Exception ex)
        {
            DataReceived?.Invoke($"\r\n\x1b[31m[Ошибка ConPTY]\x1b[0m {ex.Message}\r\n");
            StatusChanged?.Invoke("error", ex.Message);
        }

        return Task.CompletedTask;
    }

    private void StartProcessWithConPty(string commandLine, IntPtr hPC)
    {
        IntPtr lpSize = IntPtr.Zero;
        InitializeProcThreadAttributeList(IntPtr.Zero, 1, 0, ref lpSize);
        IntPtr attrList = Marshal.AllocHGlobal(lpSize);

        try
        {
            if (!InitializeProcThreadAttributeList(attrList, 1, 0, ref lpSize))
                throw new Win32Exception(Marshal.GetLastWin32Error(), "InitializeProcThreadAttributeList failed.");

            if (!UpdateProcThreadAttribute(
                    attrList,
                    0,
                    (IntPtr)PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE,
                    hPC,
                    (IntPtr)IntPtr.Size,
                    IntPtr.Zero,
                    IntPtr.Zero))
            {
                throw new Win32Exception(Marshal.GetLastWin32Error(), "UpdateProcThreadAttribute failed.");
            }

            var startupInfo = new STARTUPINFOEX
            {
                StartupInfo = new STARTUPINFO { cb = Marshal.SizeOf<STARTUPINFOEX>() },
                lpAttributeList = attrList
            };

            var workDir = (!string.IsNullOrWhiteSpace(_workingDirectory) && Directory.Exists(_workingDirectory))
                ? _workingDirectory
                : Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);

            var cmdBuilder = new StringBuilder(commandLine);
            if (!CreateProcessW(
                    null,
                    cmdBuilder,
                    IntPtr.Zero,
                    IntPtr.Zero,
                    false,
                    EXTENDED_STARTUPINFO_PRESENT,
                    IntPtr.Zero,
                    workDir,
                    ref startupInfo,
                    out var procInfo))
            {
                throw new Win32Exception(Marshal.GetLastWin32Error(), $"Не удалось запустить процесс '{commandLine}'.");
            }

            _hProcess = procInfo.hProcess;
            _hThread = procInfo.hThread;
        }
        finally
        {
            DeleteProcThreadAttributeList(attrList);
            Marshal.FreeHGlobal(attrList);
        }
    }

    private async Task ReadLoopAsync(CancellationToken ct)
    {
        var buffer = new byte[8192];
        var decoder = Encoding.UTF8.GetDecoder();
        var charBuf = new char[8192];

        try
        {
            while (!ct.IsCancellationRequested && _outputStream != null)
            {
                int bytesRead = await _outputStream.ReadAsync(buffer, 0, buffer.Length, ct);
                if (bytesRead <= 0)
                    break;

                int chars = decoder.GetChars(buffer, 0, bytesRead, charBuf, 0, flush: false);
                if (chars > 0)
                {
                    DataReceived?.Invoke(new string(charBuf, 0, chars));
                }
            }
        }
        catch (OperationCanceledException) { }
        catch (ObjectDisposedException) { }
        catch (IOException) { }
        finally
        {
            _connected = false;
            if (!_disposed)
            {
                DataReceived?.Invoke("\r\n\x1b[90m[Локальная сессия завершена]\x1b[0m\r\n");
                StatusChanged?.Invoke("disconnected", "Процесс завершён");
            }
        }
    }

    public async Task SendAsync(string data)
    {
        if (_inputStream == null || !IsConnected || string.IsNullOrEmpty(data))
            return;

        try
        {
            var bytes = Encoding.UTF8.GetBytes(data);
            await _inputStream.WriteAsync(bytes, 0, bytes.Length);
            await _inputStream.FlushAsync();
        }
        catch
        {
            // Ignore write after close
        }
    }

    public void Resize(int cols, int rows)
    {
        _cols = Math.Max(20, cols);
        _rows = Math.Max(5, rows);

        if (_hPC != IntPtr.Zero && IsConnected)
        {
            var coord = new COORD { X = (short)_cols, Y = (short)_rows };
            ResizePseudoConsole(_hPC, coord);
        }
    }

    public void Disconnect()
    {
        if (_disposed) return;
        _disposed = true;
        _connected = false;

        try { _cts?.Cancel(); } catch { }
        try { _inputStream?.Dispose(); } catch { }
        try { _outputStream?.Dispose(); } catch { }

        if (_hPC != IntPtr.Zero)
        {
            ClosePseudoConsole(_hPC);
            _hPC = IntPtr.Zero;
        }

        if (_hProcess != IntPtr.Zero)
        {
            try { TerminateProcess(_hProcess, 0); } catch { }
            CloseHandle(_hProcess);
            _hProcess = IntPtr.Zero;
        }

        if (_hThread != IntPtr.Zero)
        {
            CloseHandle(_hThread);
            _hThread = IntPtr.Zero;
        }
    }

    public void Dispose() => Disconnect();

    #region Win32 ConPTY P/Invoke

    [StructLayout(LayoutKind.Sequential)]
    private struct COORD
    {
        public short X;
        public short Y;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct STARTUPINFO
    {
        public int cb;
        public string? lpReserved;
        public string? lpDesktop;
        public string? lpTitle;
        public int dwX;
        public int dwY;
        public int dwXSize;
        public int dwYSize;
        public int dwXCountChars;
        public int dwYCountChars;
        public int dwFillAttribute;
        public int dwFlags;
        public short wShowWindow;
        public short cbReserved2;
        public IntPtr lpReserved2;
        public IntPtr hStdInput;
        public IntPtr hStdOutput;
        public IntPtr hStdError;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct STARTUPINFOEX
    {
        public STARTUPINFO StartupInfo;
        public IntPtr lpAttributeList;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct PROCESS_INFORMATION
    {
        public IntPtr hProcess;
        public IntPtr hThread;
        public int dwProcessId;
        public int dwThreadId;
    }

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CreatePipe(out SafeFileHandle hReadPipe, out SafeFileHandle hWritePipe, IntPtr lpPipeAttributes, int nSize);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern int CreatePseudoConsole(COORD size, SafeFileHandle hInput, SafeFileHandle hOutput, uint dwFlags, out IntPtr phPC);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern int ResizePseudoConsole(IntPtr hPC, COORD size);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern void ClosePseudoConsole(IntPtr hPC);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool InitializeProcThreadAttributeList(IntPtr lpAttributeList, int dwAttributeCount, int dwFlags, ref IntPtr lpSize);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool UpdateProcThreadAttribute(IntPtr lpAttributeList, uint dwFlags, IntPtr attribute, IntPtr lpValue, IntPtr cbSize, IntPtr lpPreviousValue, IntPtr lpReturnSize);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern void DeleteProcThreadAttributeList(IntPtr lpAttributeList);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern bool CreateProcessW(
        string? lpApplicationName,
        StringBuilder lpCommandLine,
        IntPtr lpProcessAttributes,
        IntPtr lpThreadAttributes,
        bool bInheritHandles,
        uint dwCreationFlags,
        IntPtr lpEnvironment,
        string? lpCurrentDirectory,
        [In] ref STARTUPINFOEX lpStartupInfo,
        out PROCESS_INFORMATION lpProcessInformation);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool TerminateProcess(IntPtr hProcess, uint uExitCode);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CloseHandle(IntPtr hObject);

    #endregion
}
