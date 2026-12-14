using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;
using AuraTerm.Services;
using Microsoft.Web.WebView2.Core;

namespace AuraTerm;

public partial class MainWindow : Window
{
    private static Task<CoreWebView2Environment>? _sharedWebViewEnvTask;
    private static readonly object _envLock = new();

    private readonly PortableStorageService _storage;
    private readonly CredentialResolverService _resolver;
    private readonly SessionManager _sessions;
    private readonly MacroRunnerService _macroRunner;
    private readonly SftpBrowserService _sftp;
    private readonly ServerMonitorService _monitor;
    private readonly SshTunnelService _tunnels;
    private readonly FileServerService _fileServer;
    private readonly SshKeyService _sshKeys;
    private readonly string? _initialConnectJson;
    private readonly string? _initialUri;
    private BridgeService? _bridge;
    private CancellationTokenSource? _uriPipeCts;
    private bool _splashDismissed;

    public MainWindow() : this(null, null) { }

    public MainWindow(string? initialConnectJson, string? initialUri = null)
    {
        InitializeComponent();

        _initialConnectJson = initialConnectJson;
        _initialUri = initialUri;
        _storage = new PortableStorageService();
        _resolver = new CredentialResolverService(_storage);
        _sessions = new SessionManager(_storage, _resolver);
        _macroRunner = new MacroRunnerService(_storage);
        _sftp = new SftpBrowserService(_sessions);
        _monitor = new ServerMonitorService(_sessions);
        _tunnels = new SshTunnelService(_storage, _resolver);
        _fileServer = new FileServerService(_storage);
        _sshKeys = new SshKeyService(_storage, _resolver, _sessions);

        // Pre-warm WebView2 environment immediately in parallel with WPF window creation & first paint
        _ = GetOrCreateWebViewEnvAsync();

        // Only primary (non-detached) windows listen on the single-instance auraterm:// Named Pipe
        if (string.IsNullOrWhiteSpace(_initialConnectJson))
        {
            _uriPipeCts = UriProtocolService.StartPipeServer(HandleIncomingExternalUri);
        }

        Loaded += MainWindow_Loaded;
        SourceInitialized += (_, _) =>
        {
            ApplyWindowCornerPreference(_storage.Data.Settings.RoundedWindowCorners);
            if (PresentationSource.FromVisual(this) is HwndSource src)
            {
                src.AddHook(TrayWndProc);
            }
        };
    }

    private bool _roundedCorners;

    private void ApplyWindowCornerPreference(bool rounded)
    {
        _roundedCorners = rounded;
        try
        {
            var hwnd = new WindowInteropHelper(this).Handle;
            if (hwnd != IntPtr.Zero)
            {
                int pref = rounded ? DWMWCP_ROUND : DWMWCP_DONOTROUND;
                DwmSetWindowAttribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, ref pref, sizeof(int));
            }
            if (RootBorder != null)
            {
                RootBorder.CornerRadius = (rounded && WindowState != WindowState.Maximized)
                    ? new CornerRadius(8)
                    : new CornerRadius(0);
            }
        }
        catch { }
    }

    private void HandleIncomingExternalUri(string uri)
    {
        Dispatcher.BeginInvoke(() =>
        {
            try
            {
                if (WindowState == WindowState.Minimized) WindowState = WindowState.Normal;
                Activate();
                Topmost = true;
                Topmost = _userTopmost;
                Focus();
            }
            catch { }
            _bridge?.EmitExternalUri(uri);
        });
    }

    private Task<CoreWebView2Environment> GetOrCreateWebViewEnvAsync()
    {
        lock (_envLock)
        {
            if (_sharedWebViewEnvTask != null && !_sharedWebViewEnvTask.IsFaulted && !_sharedWebViewEnvTask.IsCanceled)
                return _sharedWebViewEnvTask;

            string webViewDataDir = Path.Combine(_storage.DataDirectory, "webview2");
            Directory.CreateDirectory(webViewDataDir);

            // Lean Chromium flags: disable SmartScreen/Translate/component-updater background tasks on cold start
            var flags = "--disable-features=msSmartScreenProtection,Translate,OptimizationHints,MediaRouter --no-first-run --disable-background-networking --disable-component-update";
            if (_storage.Data.Settings.DisableGpuAcceleration)
            {
                flags += " --disable-gpu --disable-gpu-compositing";
            }

            var envOpts = new CoreWebView2EnvironmentOptions(flags)
            {
                AllowSingleSignOnUsingOSPrimaryAccount = false
            };

            _sharedWebViewEnvTask = CoreWebView2Environment.CreateAsync(null, webViewDataDir, envOpts);
            return _sharedWebViewEnvTask;
        }
    }

    private void RevealWebView()
    {
        if (_splashDismissed) return;
        _splashDismissed = true;
        Dispatcher.BeginInvoke(() =>
        {
            WebView.Visibility = Visibility.Visible;
            StartupSplash.Visibility = Visibility.Collapsed;
        });
    }

    private async void MainWindow_Loaded(object sender, RoutedEventArgs e)
    {
        try
        {
            var env = await GetOrCreateWebViewEnvAsync();
            await WebView.EnsureCoreWebView2Async(env);

            var core = WebView.CoreWebView2;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreDevToolsEnabled = true;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;

            core.NavigationCompleted += (_, _) =>
            {
                // Safety fallback: reveal UI shortly after navigation even if uiReady was delayed
                _ = Task.Delay(250).ContinueWith(_ => RevealWebView());
            };

            core.ProcessFailed += (_, pfArgs) =>
            {
                try
                {
                    var logPath = Path.Combine(_storage.DataDirectory, "crash.log");
                    File.AppendAllText(logPath,
                        $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] WebView2 ProcessFailed: Kind={pfArgs.ProcessFailedKind}, Reason={pfArgs.Reason}, ExitCode={pfArgs.ExitCode}{Environment.NewLine}");
                }
                catch { }

                if (pfArgs.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited ||
                    pfArgs.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessUnresponsive ||
                    pfArgs.ProcessFailedKind == CoreWebView2ProcessFailedKind.FrameRenderProcessExited)
                {
                    Dispatcher.BeginInvoke(() =>
                    {
                        try { WebView.CoreWebView2?.Reload(); } catch { }
                    });
                }
                else if (pfArgs.ProcessFailedKind == CoreWebView2ProcessFailedKind.GpuProcessExited)
                {
                    Dispatcher.BeginInvoke(() =>
                    {
                        try { WebView.InvalidateVisual(); } catch { }
                    });
                }
            };

            string wwwroot = Path.Combine(AppContext.BaseDirectory, "wwwroot");
            core.SetVirtualHostNameToFolderMapping(
                "auraterm.local",
                wwwroot,
                CoreWebView2HostResourceAccessKind.Allow);

            _bridge = new BridgeService(
                _storage,
                _resolver,
                _sessions,
                _macroRunner,
                _sftp,
                _monitor,
                _tunnels,
                _fileServer,
                _sshKeys,
                json => Dispatcher.BeginInvoke(() =>
                {
                    try { WebView.CoreWebView2?.PostWebMessageAsJson(json); }
                    catch { }
                }),
                HandleWindowCommand,
                OpenDetachedWindow,
                _initialConnectJson,
                _initialUri);

            core.WebMessageReceived += (_, args) =>
            {
                var raw = args.WebMessageAsJson;
                List<string>? droppedPaths = null;
                try
                {
                    if (args.AdditionalObjects != null && args.AdditionalObjects.Count > 0)
                    {
                        droppedPaths = args.AdditionalObjects
                            .OfType<CoreWebView2File>()
                            .Select(f => f.Path)
                            .Where(p => !string.IsNullOrEmpty(p))
                            .ToList();
                    }
                }
                catch { }

                if (!string.IsNullOrEmpty(raw))
                {
                    // Handle window drag/minimize/maximize/uiReady synchronously on the UI thread for instant response
                    if (raw.Contains("\"windowAction\"", StringComparison.Ordinal))
                    {
                        try
                        {
                            using var doc = System.Text.Json.JsonDocument.Parse(raw);
                            if (doc.RootElement.TryGetProperty("action", out var actEl) &&
                                actEl.GetString() == "windowAction" &&
                                doc.RootElement.TryGetProperty("payload", out var pEl) &&
                                pEl.TryGetProperty("command", out var cmdEl))
                            {
                                HandleWindowCommand(cmdEl.GetString() ?? "");
                                return;
                            }
                        }
                        catch { }
                    }

                    _ = Task.Run(() => _bridge.HandleMessageAsync(raw, droppedPaths));
                }
            };

            core.Navigate("https://auraterm.local/index.html");
            // Hard fallback timer so splash can never stay up
            _ = Task.Delay(2500).ContinueWith(_ => RevealWebView());
        }
        catch (Exception ex)
        {
            RevealWebView();
            MessageBox.Show(
                $"Не удалось инициализировать WebView2:\n{ex.Message}\n\nУбедитесь, что установлен Microsoft Edge WebView2 Runtime.",
                "AuraTerm — Ошибка запуска",
                MessageBoxButton.OK,
                MessageBoxImage.Error);
        }
    }

    private void HandleWindowCommand(string cmd)
    {
        switch (cmd)
        {
            case "uiReady":
                RevealWebView();
                break;
            case "minimize":
                WindowState = WindowState.Minimized;
                break;
            case "maximize":
                if (_isFullscreen)
                {
                    SetFullscreen(false);
                }
                else
                {
                    WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;
                }
                break;
            case "fullscreen:on":
                Dispatcher.BeginInvoke(() => SetFullscreen(true));
                break;
            case "fullscreen:off":
                Dispatcher.BeginInvoke(() => SetFullscreen(false));
                break;
            case "topmost:on":
                Dispatcher.BeginInvoke(() => { _userTopmost = true; Topmost = true; });
                break;
            case "topmost:off":
                Dispatcher.BeginInvoke(() => { _userTopmost = false; Topmost = false; });
                break;
            case "close":
                Close();
                break;
            case "corners:round":
                Dispatcher.BeginInvoke(() => ApplyWindowCornerPreference(true));
                break;
            case "corners:square":
                Dispatcher.BeginInvoke(() => ApplyWindowCornerPreference(false));
                break;
            case "flashTaskbar":
                Dispatcher.BeginInvoke(() => FlashTaskbarIfInactive());
                break;
            case "drag":
                try
                {
                    var hwnd = new WindowInteropHelper(this).Handle;
                    ReleaseCapture();
                    SendMessage(hwnd, WM_NCLBUTTONDOWN, (IntPtr)HTCAPTION, IntPtr.Zero);
                }
                catch { }
                break;
            default:
                if (cmd.StartsWith("notify:", StringComparison.Ordinal))
                {
                    var payload = cmd.Substring("notify:".Length);
                    var sep = payload.IndexOf("||", StringComparison.Ordinal);
                    var title = sep >= 0 ? payload[..sep] : "AuraTerm";
                    var body = sep >= 0 ? payload[(sep + 2)..] : payload;
                    Dispatcher.BeginInvoke(() => ShowSystemNotificationIfInactive(title, body));
                }
                break;
        }
    }

    private const int WM_NCLBUTTONDOWN = 0xA1;
    private const int HTCAPTION = 0x2;
    private const int DWMWA_WINDOW_CORNER_PREFERENCE = 33;
    private const int DWMWCP_DONOTROUND = 1;
    private const int DWMWCP_ROUND = 2;
    private const uint FLASHW_ALL = 3;
    private const uint FLASHW_TIMERNOFG = 12;

    private const int WM_TRAY_NOTIFY = 0x8000 + 42;
    private const int WM_LBUTTONUP = 0x0202;
    private const int NIN_BALLOONUSERCLICK = 0x0405;
    private const uint NIM_ADD = 0x00000000;
    private const uint NIM_MODIFY = 0x00000001;
    private const uint NIM_DELETE = 0x00000002;
    private const uint NIF_MESSAGE = 0x00000001;
    private const uint NIF_ICON = 0x00000002;
    private const uint NIF_TIP = 0x00000004;
    private const uint NIF_INFO = 0x00000010;
    private const uint NIIF_INFO = 0x00000001;
    private const uint NIIF_NOSOUND = 0x00000010;
    private const uint TRAY_ICON_ID = 9042;

    private bool _trayIconActive;
    private IntPtr _trayHIcon = IntPtr.Zero;
    private CancellationTokenSource? _trayCleanupCts;
    private bool _isFullscreen;
    private bool _userTopmost;
    private WindowState _preFsState = WindowState.Normal;
    private Rect _preFsRect = new Rect(100, 100, 1280, 800);

    private const uint MONITOR_DEFAULTTONEAREST = 2;

    [StructLayout(LayoutKind.Sequential)]
    private struct RECT
    {
        public int Left, Top, Right, Bottom;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MONITORINFO
    {
        public int cbSize;
        public RECT rcMonitor;
        public RECT rcWork;
        public uint dwFlags;
    }

    [DllImport("user32.dll")]
    private static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);

    private void SetFullscreen(bool enable)
    {
        if (enable == _isFullscreen) return;
        _isFullscreen = enable;
        if (enable)
        {
            _preFsState = WindowState;
            if (WindowState == WindowState.Maximized)
            {
                _preFsRect = RestoreBounds;
                WindowState = WindowState.Normal;
            }
            else
            {
                _preFsRect = new Rect(Left, Top, Width, Height);
            }

            ResizeMode = ResizeMode.NoResize;
            RootBorder.BorderThickness = new Thickness(0);
            RootBorder.CornerRadius = new CornerRadius(0);
            RootBorder.Padding = new Thickness(0);
            WebView.Margin = new Thickness(0);
            ApplyWindowCornerPreference(false);

            var hwnd = new WindowInteropHelper(this).Handle;
            var hMon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
            var mi = new MONITORINFO { cbSize = Marshal.SizeOf<MONITORINFO>() };
            if (hMon != IntPtr.Zero && GetMonitorInfo(hMon, ref mi))
            {
                var source = PresentationSource.FromVisual(this);
                double scaleX = source?.CompositionTarget?.TransformFromDevice.M11 ?? 1.0;
                double scaleY = source?.CompositionTarget?.TransformFromDevice.M22 ?? 1.0;
                Left = mi.rcMonitor.Left * scaleX;
                Top = mi.rcMonitor.Top * scaleY;
                Width = (mi.rcMonitor.Right - mi.rcMonitor.Left) * scaleX;
                Height = (mi.rcMonitor.Bottom - mi.rcMonitor.Top) * scaleY;
            }
            else
            {
                Left = 0;
                Top = 0;
                Width = SystemParameters.PrimaryScreenWidth;
                Height = SystemParameters.PrimaryScreenHeight;
            }
        }
        else
        {
            ResizeMode = ResizeMode.CanResize;
            Left = _preFsRect.Left;
            Top = _preFsRect.Top;
            Width = Math.Max(MinWidth, _preFsRect.Width);
            Height = Math.Max(MinHeight, _preFsRect.Height);
            WindowState = _preFsState;
            ApplyWindowCornerPreference(_roundedCorners);
            Window_StateChanged(this, EventArgs.Empty);
        }
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct FLASHWINFO
    {
        public uint cbSize;
        public IntPtr hwnd;
        public uint dwFlags;
        public uint uCount;
        public uint dwTimeout;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct NOTIFYICONDATA
    {
        public uint cbSize;
        public IntPtr hWnd;
        public uint uID;
        public uint uFlags;
        public uint uCallbackMessage;
        public IntPtr hIcon;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
        public string szTip;
        public uint dwState;
        public uint dwStateMask;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)]
        public string szInfo;
        public uint uTimeoutOrVersion;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)]
        public string szInfoTitle;
        public uint dwInfoFlags;
        public Guid guidItem;
        public IntPtr hBalloonIcon;
    }

    private void FlashTaskbarIfInactive()
    {
        try
        {
            if (IsActive && WindowState != WindowState.Minimized) return;
            var hwnd = new WindowInteropHelper(this).Handle;
            if (hwnd == IntPtr.Zero) return;
            var info = new FLASHWINFO
            {
                cbSize = (uint)Marshal.SizeOf<FLASHWINFO>(),
                hwnd = hwnd,
                dwFlags = FLASHW_ALL | FLASHW_TIMERNOFG,
                uCount = 5,
                dwTimeout = 0
            };
            FlashWindowEx(ref info);
        }
        catch { }
    }

    private void ShowSystemNotificationIfInactive(string title, string message)
    {
        try
        {
            if (IsActive && WindowState != WindowState.Minimized) return;
            var hwnd = new WindowInteropHelper(this).Handle;
            if (hwnd == IntPtr.Zero) return;

            if (_trayHIcon == IntPtr.Zero)
            {
                try
                {
                    var exePath = Environment.ProcessPath;
                    if (!string.IsNullOrEmpty(exePath))
                    {
                        ushort iconIdx = 0;
                        _trayHIcon = ExtractAssociatedIcon(IntPtr.Zero, exePath, ref iconIdx);
                    }
                }
                catch { }
            }

            var safeTitle = (title ?? "AuraTerm").Trim();
            if (safeTitle.Length > 60) safeTitle = safeTitle[..60];
            var safeMsg = (message ?? "").Trim();
            if (safeMsg.Length > 240) safeMsg = safeMsg[..240];

            var nid = new NOTIFYICONDATA
            {
                cbSize = (uint)Marshal.SizeOf<NOTIFYICONDATA>(),
                hWnd = hwnd,
                uID = TRAY_ICON_ID,
                uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP | NIF_INFO,
                uCallbackMessage = WM_TRAY_NOTIFY,
                hIcon = _trayHIcon,
                szTip = "AuraTerm",
                szInfoTitle = safeTitle,
                szInfo = safeMsg,
                dwInfoFlags = NIIF_INFO | NIIF_NOSOUND
            };

            Shell_NotifyIcon(_trayIconActive ? NIM_MODIFY : NIM_ADD, ref nid);
            _trayIconActive = true;

            _trayCleanupCts?.Cancel();
            _trayCleanupCts?.Dispose();
            var cts = new CancellationTokenSource();
            _trayCleanupCts = cts;
            _ = Task.Delay(7500, cts.Token).ContinueWith(t =>
            {
                if (!t.IsCanceled)
                {
                    Dispatcher.BeginInvoke(RemoveSystemTrayIcon);
                }
            });
        }
        catch { }
    }

    private void RemoveSystemTrayIcon()
    {
        try
        {
            if (!_trayIconActive) return;
            var hwnd = new WindowInteropHelper(this).Handle;
            if (hwnd != IntPtr.Zero)
            {
                var nid = new NOTIFYICONDATA
                {
                    cbSize = (uint)Marshal.SizeOf<NOTIFYICONDATA>(),
                    hWnd = hwnd,
                    uID = TRAY_ICON_ID
                };
                Shell_NotifyIcon(NIM_DELETE, ref nid);
            }
            _trayIconActive = false;
        }
        catch { }
    }

    private IntPtr TrayWndProc(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled)
    {
        if (msg == WM_TRAY_NOTIFY)
        {
            int evt = lParam.ToInt32() & 0xFFFF;
            if (evt == NIN_BALLOONUSERCLICK || evt == WM_LBUTTONUP)
            {
                Dispatcher.BeginInvoke(() =>
                {
                    if (WindowState == WindowState.Minimized) WindowState = WindowState.Normal;
                    Activate();
                    Topmost = true;
                    Topmost = _userTopmost;
                    Focus();
                    RemoveSystemTrayIcon();
                });
            }
        }
        return IntPtr.Zero;
    }

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool Shell_NotifyIcon(uint dwMessage, ref NOTIFYICONDATA lpData);

    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr ExtractAssociatedIcon(IntPtr hInst, string lpIconPath, ref ushort lpiIcon);

    [DllImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool DestroyIcon(IntPtr hIcon);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool FlashWindowEx(ref FLASHWINFO pwfi);

    [DllImport("dwmapi.dll", PreserveSig = true)]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int dwAttribute, ref int pvAttribute, int cbAttribute);

    [DllImport("user32.dll")]
    private static extern bool ReleaseCapture();

    [DllImport("user32.dll")]
    private static extern IntPtr SendMessage(IntPtr hWnd, int Msg, IntPtr wParam, IntPtr lParam);

    private void OpenDetachedWindow(string connectRequestJson, double? offsetX, double? offsetY)
    {
        Dispatcher.BeginInvoke(() =>
        {
            var win = new MainWindow(connectRequestJson)
            {
                Width = Math.Max(920, Width * 0.85),
                Height = Math.Max(600, Height * 0.85)
            };
            if (offsetX.HasValue && offsetY.HasValue)
            {
                win.WindowStartupLocation = WindowStartupLocation.Manual;
                win.Left = Math.Max(20, Left + offsetX.Value - 140);
                win.Top = Math.Max(20, Top + offsetY.Value - 25);
            }
            win.Show();
            win.Activate();
        });
    }

    private void Window_StateChanged(object? sender, EventArgs e)
    {
        if (_isFullscreen) return;
        if (WindowState == WindowState.Maximized)
        {
            // Compensate for Windows invisible maximized border while giving WebView full area
            RootBorder.BorderThickness = new Thickness(0);
            RootBorder.CornerRadius = new CornerRadius(0);
            RootBorder.Padding = new Thickness(7);
            WebView.Margin = new Thickness(0);
        }
        else
        {
            // 3px margin exposes the native WPF WindowChrome ResizeBorderThickness on all 4 edges + corners
            RootBorder.BorderThickness = new Thickness(1);
            RootBorder.CornerRadius = _roundedCorners ? new CornerRadius(8) : new CornerRadius(0);
            RootBorder.Padding = new Thickness(0);
            WebView.Margin = new Thickness(3);
        }
    }

    private void Window_Closing(object? sender, CancelEventArgs e)
    {
        try { _trayCleanupCts?.Cancel(); _trayCleanupCts?.Dispose(); } catch { }
        RemoveSystemTrayIcon();
        if (_trayHIcon != IntPtr.Zero) { try { DestroyIcon(_trayHIcon); } catch { } _trayHIcon = IntPtr.Zero; }
        try { _uriPipeCts?.Cancel(); _uriPipeCts?.Dispose(); } catch { }
        _fileServer.Dispose();
        _tunnels.Dispose();
        _sftp.Dispose();
        _sessions.Dispose();
    }
}
