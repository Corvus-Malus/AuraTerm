using System.Windows;
using AuraTerm.Services;

namespace AuraTerm;

public partial class App : Application
{
    protected override async void OnStartup(StartupEventArgs e)
    {
        if (e.Args.Contains("--self-test"))
        {
            int code = await SelfTestRunner.RunAsync();
            Shutdown(code);
            return;
        }

        var incomingUri = UriProtocolService.FindUriArg(e.Args);
        if (!string.IsNullOrEmpty(incomingUri) && UriProtocolService.TryForwardToRunningInstance(incomingUri))
        {
            // Existing AuraTerm window received the auraterm:// link and will open a new tab!
            Shutdown(0);
            return;
        }

        base.OnStartup(e);
        var main = new MainWindow(initialConnectJson: null, initialUri: incomingUri);
        MainWindow = main;
        main.Show();
    }
}
