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

        base.OnStartup(e);
        var main = new MainWindow();
        MainWindow = main;
        main.Show();
    }
}
