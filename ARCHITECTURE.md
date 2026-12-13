# AuraTerm — Technical Architecture & Developer Guide

Complete technical reference for building, extending, testing, and packaging **AuraTerm** (Windows desktop network terminal emulator: **.NET 8 / WPF + WebView2 + xterm.js**).

---

## 1. High-Level Architecture

AuraTerm separates native OS/networking responsibilities (C# / .NET 8) from the modern adaptive UI (HTML/CSS/JS inside Microsoft Edge WebView2 + `xterm.js`), communicating over a single asynchronous JSON-RPC bridge (`BridgeService`).

```text
[ WebView2 UI (https://auraterm.local -> wwwroot/) ]
   ├── index.html          # Layout shell, statusbar, modals/popups host
   ├── styles.css          # Theme variables, compact mode, split panes, animations
   ├── themes.js           # 35 built-in themes + custom theme schema
   ├── i18n.js             # 5-language UI localization (ru, en, de, es, zh) + DOM translator
   ├── help_docs.js        # 5-language built-in searchable documentation
   ├── app.js              # Tabs, split-tree, xterm.js lifecycle, Auto-Reconnect, hotkeys, Ctrl+K
   ├── modals.js           # Settings, Bookmarks, Subnets, Macros, Tunnels, Log Search, About
   ├── pro_tools.js        # Modular on-demand tools: TFTP/HTTP Server, SSH Keys, Expect Triggers, Config Diff, Compose Bar
   ├── sftp_monitor.js     # SFTP/SCP file browser UI & live CPU/RAM/Net SVG charts
   ├── exp_onu_ports.js    # Context Variables Bar & custom profile builder
   └── vendor/             # Bundled offline xterm.js + Fit/Search/WebLinks addons (no CDN)
            │
            ▼  window.chrome.webview.postMessage / PostWebMessageAsJson
[ WPF Host & C# Backend (.NET 8 win-x64) ]
   ├── App.xaml.cs         # Entry point, --self-test mode, auraterm:// URI forwarding, crash logger (data/crash.log)
   ├── MainWindow.xaml.cs  # Borderless WPF window, Win11 DWM rounded corners, WebView2 hosting, clean Dispose on close
   ├── Models/
   │   ├── AppModels.cs    # AppSettings, Bookmark, SubnetRule, SshTunnelRule, AutoRespondRule, HighlightRule, Profiles
   │   └── MacroModels.cs  # MacroDefinition, MacroStep, repeat timers, click modes, snippet flag
   ├── Sessions/
   │   ├── ITerminalSession.cs        # Unified session interface
   │   ├── SshTerminalSession.cs      # SSH.NET client, Keep-Alive, Jump Host (ProxyJump via ForwardedPortLocal)
   │   ├── TelnetTerminalSession.cs   # RFC 854 / RFC 1143, NAWS, TTYPE, IAC NOP Keep-Alive, regex auto-login
   │   ├── ConPtyTerminalSession.cs   # Native Windows ConPTY local shell (PowerShell, CMD, Git Bash, WSL)
   │   ├── SerialTerminalSession.cs   # System.IO.Ports COM/Serial console
   │   └── RawTcpTerminalSession.cs   # Raw TCP socket session
   └── Services/
       ├── BridgeService.cs           # Central JSON-RPC dispatcher + push event emitter
       ├── SessionManager.cs          # Session registry, Jump Host resolution, ANSI-clean logging & log rotation
       ├── PortableStorageService.cs  # Portable data/vault.json persistence & workspace profiles
       ├── PortableCryptoService.cs   # AES-256-GCM encryption + optional Master Password (PBKDF2)
       ├── CredentialResolverService.cs # Precedence: Manual -> Bookmark -> Most-specific CIDR/Range -> Prompt
       ├── MacroRunnerService.cs      # Step runner, {key} substitution, WaitForPattern, repeat timer loop
       ├── SftpBrowserService.cs      # SFTP with automatic Shell+SCP fallback (OpenWrt / BusyBox)
       ├── ServerMonitorService.cs    # Lightweight /proc metrics collector
       ├── SshTunnelService.cs        # Local (-L), Remote (-R), Dynamic SOCKS5 (-D) via SSH.NET + Jump Host support
       ├── FileServerService.cs       # On-demand RFC 1350 TFTP (UDP) + zero-admin TcpListener HTTP file server
       ├── SshKeyService.cs           # Portable data/keys/ + ~/.ssh scanner, Ed25519/RSA generator, 1-click ssh-copy-id
       ├── UriProtocolService.cs      # auraterm:// protocol registration & single-instance Named Pipe IPC
       └── SelfTestRunner.cs          # Automated backend checks (--self-test)
```

---

## 2. Portable Data Layout (`data/`)

All user state lives strictly next to `AuraTerm.exe` (zero Windows Registry dependency):

- `data/vault.json` — Settings, bookmarks, subnet rules, macros, tunnels, profiles (all passwords AES-256-GCM encrypted).
- `data/.vault.key` — Machine/portable vault key (protected by Master Password when enabled).
- `data/logs/` — Per-session ANSI-stripped `.log` files (configurable custom folder + automatic rotation).
- `data/keys/` — Portable SSH keypairs created via the built-in SSH Key Manager.
- `data/tftp_root/` — Default root directory for the built-in Mini TFTP / HTTP Server.
- `data/webview2/` — Local WebView2 browser profile cache.
- `data/crash.log` — Written automatically on any unhandled WPF/.NET exception.

---

## 3. Build, Publish & Verification

### Requirements
- Windows 10 / 11 (`win-x64`)
- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)
- Microsoft Edge WebView2 Runtime (preinstalled on Windows 10/11)

### Fast Development Build
```powershell
dotnet build AuraTerm.csproj -v minimal
```

### Production Portable Single-File Publish (CRITICAL FLAGS)
> **Important:** Always publish with `--self-contained true`. Combining `--self-contained false` with `PublishSingleFile=true` and `PublishReadyToRun=true` on WPF + WebView2 can cause a native `coreclr.dll 0xc0000602` FastFail crash on launch due to shared runtime patch mismatch.

```powershell
dotnet publish AuraTerm.csproj -c Release -r win-x64 --self-contained true `
  -p:PublishSingleFile=true `
  -p:IncludeNativeLibrariesForSelfExtract=true `
  -p:PublishReadyToRun=true `
  -p:EnableCompressionInSingleFile=true `
  -o ./bin/PublishStage
```

This produces a compressed (~80 MB) 100% self-contained single-file `AuraTerm.exe` plus the `wwwroot/` folder.

### Pre-Release Verification Checklist
1. **Cache-bust WebView2 assets:** After modifying any `.css` or `.js` file in `wwwroot/`, increment the `?v=...` query string in `wwwroot/index.html` so WebView2 immediately loads updated assets without stale cache.
2. **Backend self-test:**
   ```powershell
   Start-Process -FilePath ".\bin\PublishStage\AuraTerm.exe" -ArgumentList "--self-test" -Wait -PassThru
   # Expect ExitCode == 0
   ```
3. **Live GUI startup smoke test:** Launch the published `AuraTerm.exe` for 4–5 seconds and confirm it stays running (does not exit prematurely and creates no `data/crash.log`).
4. **Frontend JS verification:** Confirm `wwwroot/index.html` boots in Chromium/Edge with zero uncaught exceptions.
5. **Runtime folders:** Copy both `AuraTerm.exe` and the entire `wwwroot/` directory into the target portable folder.

---

## 4. Extending AuraTerm (Conventions)

- **Adding a new backend RPC:**
  1. Implement the logic in a dedicated class inside `Services/`.
  2. Inject the service in `MainWindow.xaml.cs` (dispose it in `Window_Closing` if it holds sockets/handles).
  3. Register the action name in `BridgeService.HandleMessageAsync` and call it from JS via `appApi.rpc('actionName', payload)`.
- **Adding new settings:**
  1. Add the property with a safe default value to `AppSettings` in `Models/AppModels.cs` (so existing `vault.json` files deserialize seamlessly).
  2. Bind UI controls in `wwwroot/modals.js` and persist via `saveSettings`.
- **Adding new on-demand engineer tools:**
  - Keep them modular inside `wwwroot/pro_tools.js` (or a dedicated script) so they consume zero CPU/RAM when closed, and register them in both the `🛠 Инструменты` menu and `Ctrl+K` Command Palette (`app.js`).
- **Localization & Documentation:**
  - Add UI translations in `wwwroot/i18n.js` (`ru`, `en`, `de`, `es`, `zh`) and built-in help entries in `wwwroot/help_docs.js`.
  - Keep all 5 README files (`README.md`, `README.en.md`, `README.de.md`, `README.es.md`, `README.zh.md`) in sync.
