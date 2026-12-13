using AuraTerm.Models;

namespace AuraTerm.Sessions;

public interface ITerminalSession : IDisposable
{
    string SessionId { get; }
    ProtocolType Protocol { get; }
    string DisplayTitle { get; }
    bool IsConnected { get; }

    event Action<string>? DataReceived;
    event Action<string, string>? StatusChanged;
    event Action? AutoLoginCompleted;

    Task ConnectAsync(CancellationToken ct = default);
    Task SendAsync(string data);
    void Resize(int cols, int rows);
    void Disconnect();
}
