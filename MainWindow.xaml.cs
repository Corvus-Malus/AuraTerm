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
        SourceInitialized += (_, _) => ApplyWindowCornerPreference(_storage.Data.Settings.RoundedWindowCorners);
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
                Topmost = false;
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
                WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;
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
            case "drag":
                try
                {
                    var hwnd = new WindowInteropHelper(this).Handle;
                    ReleaseCapture();
                    SendMessage(hwnd, WM_NCLBUTTONDOWN, (IntPtr)HTCAPTION, IntPtr.Zero);
                }
                catch { }
                break;
        }
    }

    private const int WM_NCLBUTTONDOWN = 0xA1;
    private const int HTCAPTION = 0x2;
    private const int DWMWA_WINDOW_CORNER_PREFERENCE = 33;
    private const int DWMWCP_DONOTROUND = 1;
    private const int DWMWCP_ROUND = 2;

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
        try { _uriPipeCts?.Cancel(); _uriPipeCts?.Dispose(); } catch { }
        _fileServer.Dispose();
        _tunnels.Dispose();
        _sftp.Dispose();
        _sessions.Dispose();
    }
}
