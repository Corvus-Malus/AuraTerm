using System.IO;
using System.Windows;
using AuraTerm.Services;

namespace AuraTerm;

public partial class App : Application
{
    protected override async void OnStartup(StartupEventArgs e)
    {
        DispatcherUnhandledException += (_, ex) =>
        {
            TryWriteCrashLog("DispatcherUnhandledException", ex.Exception);
        };
        AppDomain.CurrentDomain.UnhandledException += (_, ex) =>
        {
            TryWriteCrashLog("UnhandledException", ex.ExceptionObject as Exception);
        };

        if (e.Args.Contains("--self-test"))
        {
            int code = await SelfTestRunner.RunAsync();
            Shutdown(code);
            return;
        }

        var incomingUri = UriProtocolService.FindUriArg(e.Args) ?? UriProtocolService.FindCwdArg(e.Args);
        if (!string.IsNullOrEmpty(incomingUri) && UriProtocolService.TryForwardToRunningInstance(incomingUri))
        {
            // Existing AuraTerm window received the auraterm:// link or --cwd folder and will open a new tab!
            Shutdown(0);
            return;
        }

        base.OnStartup(e);
        var main = new MainWindow(initialConnectJson: null, initialUri: incomingUri);
        MainWindow = main;
        main.Show();
    }

    private static void TryWriteCrashLog(string source, Exception? ex)
    {
        try
        {
            var dir = Path.Combine(AppContext.BaseDirectory, "data");
            Directory.CreateDirectory(dir);
            File.AppendAllText(Path.Combine(dir, "crash.log"),
                $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] {source}: {ex}\r\n\r\n");
        }
        catch { }
    }
}
