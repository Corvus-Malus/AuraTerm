using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using AuraTerm.Models;
using AuraTerm.Sessions;
using ProtocolType = AuraTerm.Models.ProtocolType;

namespace AuraTerm.Services;

public static class SelfTestRunner
{
    public static async Task<int> RunAsync()
    {
        string tempDir = Path.Combine(Path.GetTempPath(), "AuraTerm_SelfTest_" + Guid.NewGuid().ToString("N"));
        try
        {
            var log = new List<string>();
            void Assert(bool cond, string name)
            {
                if (!cond) throw new Exception("FAIL: " + name);
                log.Add("PASS: " + name);
            }

            // 1. Storage & Portable AES-256-GCM Crypto
            var storage = new PortableStorageService(tempDir);
            string enc = storage.Crypto.Encrypt("SuperSecret!123");
            Assert(enc.StartsWith("enc:v1:") && enc != "SuperSecret!123", "AES-256-GCM encryption produces ciphertext");
            Assert(storage.Crypto.Decrypt(enc) == "SuperSecret!123", "AES-256-GCM decrypt roundtrip");

            // 2. Subnet CIDR / Wildcard / Range & Hierarchy
            storage.Data.SubnetRules.Add(new SubnetRule
            {
                Name = "Corp 10.20 Telnet",
                Pattern = "10.20.0.0/16",
                ApplyToAllProtocols = false,
                Protocols = new() { ProtocolType.Telnet },
                Username = "telnet_user",
                PasswordEncrypted = storage.Crypto.Encrypt("telnet_pass")
            });
            storage.Data.SubnetRules.Add(new SubnetRule
            {
                Name = "Corp 10.20.100 Specific",
                Pattern = "10.20.100.0/24",
                ApplyToAllProtocols = true,
                Username = "core_admin",
                PasswordEncrypted = storage.Crypto.Encrypt("core_pass")
            });
            storage.Data.Bookmarks.Add(new Bookmark
            {
                Name = "Special Switch",
                Host = "10.20.100.1",
                Port = 23,
                Protocol = ProtocolType.Telnet,
                Username = "bm_root",
                PasswordEncrypted = storage.Crypto.Encrypt("bm_pass")
            });
            storage.Save();

            var resolver = new CredentialResolverService(storage);

            // Specific Bookmark overrides /24 and /16
            var rBm = resolver.Resolve(new ConnectRequest { Host = "10.20.100.1", Port = 23, Protocol = ProtocolType.Telnet });
            Assert(rBm.Source == "Bookmark" && rBm.Username == "bm_root" && rBm.Password == "bm_pass", "Bookmark overrides subnet rules");

            // /24 overrides /16 for 10.20.100.55
            var r24 = resolver.Resolve(new ConnectRequest { Host = "10.20.100.55", Port = 23, Protocol = ProtocolType.Telnet });
            Assert(r24.Source == "SubnetRule" && r24.Username == "core_admin" && r24.Password == "core_pass", "Narrower /24 beats /16");

            // /16 Telnet-only matches Telnet 10.20.10.20, does NOT match SSH 10.20.10.20
            var r16Telnet = resolver.Resolve(new ConnectRequest { Host = "10.20.10.20", Port = 23, Protocol = ProtocolType.Telnet });
            Assert(r16Telnet.Source == "SubnetRule" && r16Telnet.Username == "telnet_user", "/16 Telnet-only rule matches Telnet");

            var r16Ssh = resolver.Resolve(new ConnectRequest { Host = "10.20.10.20", Port = 22, Protocol = ProtocolType.Ssh });
            Assert(r16Ssh.Source == "None", "/16 Telnet-only rule ignores SSH");

            // Wildcard & range tests
            Assert(CredentialResolverService.MatchIpAgainstPattern(CredentialResolverService.TryParseIPv4("10.20.15.9")!.Value, "10.20.10-20.*").IsMatch, "Wildcard octet range matches");
            Assert(CredentialResolverService.MatchIpAgainstPattern(CredentialResolverService.TryParseIPv4("10.0.5.10")!.Value, "10.0.5.1-10.0.5.20").IsMatch, "Explicit IP range matches");

            // 3. Master Password enable -> lock -> unlock -> decrypt
            storage.EnableMasterPassword("MyMaster99");
            Assert(!File.Exists(Path.Combine(tempDir, ".vault.key")), "Keyfile removed when master password enabled");
            var storageReloaded = new PortableStorageService(tempDir);
            Assert(storageReloaded.Crypto.IsMasterPasswordEnabled && !storageReloaded.Crypto.IsUnlocked, "Reloaded vault is locked");
            Assert(!storageReloaded.Crypto.UnlockWithMasterPassword("WrongPass"), "Wrong master password rejected");
            Assert(storageReloaded.Crypto.UnlockWithMasterPassword("MyMaster99"), "Correct master password unlocks vault");
            var reloadedBm = storageReloaded.Data.Bookmarks.First();
            Assert(storageReloaded.Crypto.Decrypt(reloadedBm.PasswordEncrypted) == "bm_pass", "Re-encrypted password decrypts cleanly after unlock");

            // 4. Telnet loop-back auto-login & NAWS resize test
            var listener = new TcpListener(IPAddress.Loopback, 0);
            listener.Start();
            int port = ((IPEndPoint)listener.LocalEndpoint).Port;
            var receivedByServer = new StringBuilder();
            bool sawNaws = false;

            var serverTask = Task.Run(async () =>
            {
                using var srvClient = await listener.AcceptTcpClientAsync();
                using var ns = srvClient.GetStream();
                // Ask client DO NAWS and send Username: prompt
                await ns.WriteAsync(new byte[] { 255, 253, 31 });
                await ns.WriteAsync(Encoding.ASCII.GetBytes("Switch Login: "));
                var buf = new byte[512];
                bool sentPassPrompt = false;
                var deadline = DateTime.UtcNow.AddSeconds(4);
                while (DateTime.UtcNow < deadline)
                {
                    if (ns.DataAvailable)
                    {
                        int n = await ns.ReadAsync(buf, 0, buf.Length);
                        if (n <= 0) break;
                        for (int i = 0; i < n - 3; i++)
                            if (buf[i] == 255 && buf[i + 1] == 250 && buf[i + 2] == 31) sawNaws = true;
                        var txt = Encoding.ASCII.GetString(buf, 0, n);
                        receivedByServer.Append(txt);
                        if (!sentPassPrompt && receivedByServer.ToString().Contains("auto_u"))
                        {
                            sentPassPrompt = true;
                            await ns.WriteAsync(Encoding.ASCII.GetBytes("Password: "));
                        }
                        if (receivedByServer.ToString().Contains("auto_p"))
                            break;
                    }
                    await Task.Delay(30);
                }
            });

            using (var telnet = new TelnetTerminalSession("t1",
                new ConnectRequest { Host = "127.0.0.1", Port = port, Protocol = ProtocolType.Telnet, Cols = 120, Rows = 32 },
                new ResolvedCredentials { Source = "SubnetRule", RuleName = "Test", Username = "auto_u", Password = "auto_p" }))
            {
                await telnet.ConnectAsync();
                await serverTask;
                telnet.Resize(140, 44);
                await telnet.SendAsync("enable\r");
                await Task.Delay(60);
            }
            listener.Stop();

            Assert(sawNaws, "Telnet negotiated NAWS window size");
            Assert(receivedByServer.ToString().Contains("auto_u") && receivedByServer.ToString().Contains("auto_p"), "Telnet auto-login sent username and password");
            Assert(!receivedByServer.ToString().Contains("\r\r"), "Telnet sends single CR without double-CR");
            Assert(receivedByServer.ToString().Contains("auto_u\r\0"), "Telnet sends RFC 854 CR-NUL for Enter");

            // 5. Macro Runner multi-step test (Text + Sleep + KeyPress + WaitForPattern)
            var mockSession = new MockSession();
            storageReloaded.Data.Macros.Add(new MacroDefinition
            {
                Id = "m_test",
                Name = "TestMacro",
                Steps = new()
                {
                    new() { Type = MacroStepType.Text, Text = "enable", KeystrokeDelayMs = 5 },
                    new() { Type = MacroStepType.Sleep, SleepMs = 60 },
                    new() { Type = MacroStepType.KeyPress, KeyName = "RETURN" },
                    new() { Type = MacroStepType.WaitForPattern, Pattern = "#", WaitTimeoutMs = 2000 },
                    new() { Type = MacroStepType.Text, Text = "config", KeystrokeDelayMs = 0 },
                    new() { Type = MacroStepType.KeyPress, KeyName = "RETURN" }
                }
            });
            var runner = new MacroRunnerService(storageReloaded);
            _ = Task.Run(async () =>
            {
                await Task.Delay(180);
                mockSession.Emit("Router#");
            });
            await runner.RunMacroAsync("m_test", mockSession);
            Assert(mockSession.Sent.ToString() == "enable\rconfig\r", "MacroRunner executed Text+Delay+KeyPress+WaitForPattern accurately");

            // 6. Real Windows ConPTY local shell + dynamic resize test
            var ptyOut = new StringBuilder();
            using (var pty = new ConPtyTerminalSession("p1", new ConnectRequest { Protocol = ProtocolType.Local, ShellCommand = "cmd.exe", Cols = 100, Rows = 30 }))
            {
                pty.DataReceived += s => { lock (ptyOut) ptyOut.Append(s); };
                await pty.ConnectAsync();
                await Task.Delay(350);
                pty.Resize(60, 20);
                await pty.SendAsync("echo AURATERM_CONPTY_OK\r\n");
                await Task.Delay(500);
                pty.Resize(130, 38);
                await Task.Delay(200);
            }
            Assert(ptyOut.ToString().Contains("AURATERM_CONPTY_OK"), "Windows ConPTY executed command and resized dynamically");

            File.WriteAllLines(Path.Combine(AppContext.BaseDirectory, "selftest_report.txt"), log);
            return 0;
        }
        catch (Exception ex)
        {
            File.WriteAllText(Path.Combine(AppContext.BaseDirectory, "selftest_report.txt"), "ERROR: " + ex);
            return 1;
        }
        finally
        {
            try { Directory.Delete(tempDir, true); } catch { }
        }
    }

    private sealed class MockSession : ITerminalSession
    {
        public string SessionId => "mock";
        public ProtocolType Protocol => ProtocolType.Telnet;
        public string DisplayTitle => "Mock";
        public bool IsConnected => true;
        public StringBuilder Sent { get; } = new();
        public event Action<string>? DataReceived;
        public event Action<string, string>? StatusChanged;
        public event Action? AutoLoginCompleted { add { } remove { } }
        public void Emit(string s) => DataReceived?.Invoke(s);
        public Task ConnectAsync(CancellationToken ct = default) { StatusChanged?.Invoke("connected", "ok"); return Task.CompletedTask; }
        public Task SendAsync(string data) { Sent.Append(data); return Task.CompletedTask; }
        public void Resize(int cols, int rows) { }
        public void Disconnect() { }
        public void Dispose() { }
    }
}
