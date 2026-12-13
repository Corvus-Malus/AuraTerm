# AuraTerm

> 🌐 **Language:** [🇷🇺 Русский](README.md) | **🇬🇧 English** | [🇩🇪 Deutsch](README.de.md) | [🇪🇸 Español](README.es.md) | [🇨🇳 中文](README.zh.md)

**AuraTerm** is a 100% portable Windows desktop network terminal (WPF + WebView2 + xterm.js) built for network engineers, sysadmins, and DevOps working daily with routers, switches, OLTs, and Linux/VPS servers.

All settings, AES-256-GCM encrypted credentials, host bookmarks, subnet rules, macros, and session logs live locally inside the `data/` folder next to `AuraTerm.exe` — zero registry clutter, zero cloud accounts, ready to run from a USB drive.

![AuraTerm — Main workspace, split panes, and live output highlighting](docs/screenshots/hero-dark.png)

> 🎬 **Interactive Keynote-style Showcase (1080p + `.webm` export):**
> - Open online: **[https://corvus-malus.github.io/AuraTerm/](https://corvus-malus.github.io/AuraTerm/)** (source: [`docs/index.html`](docs/index.html)).
> - Includes a 1-click **1080p 60fps `.webm` video export** directly in the browser.

---

## Interface Screenshots

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/sftp-monitor.png" alt="SFTP file browser and live CPU/RAM/network charts" />
      <p align="center"><b>SFTP / SCP Browser & Resource Monitor</b> — remote files, visual <code>chmod</code>, and lightweight CPU / RAM / network graphs.</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/themes-light-contrast.png" alt="35 themes and independent contrast terminal surface" />
      <p align="center"><b>35 Themes + Independent Console Surface</b> — pair light UI themes with a high-contrast dark terminal.</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/macros-compact.png" alt="Compact mode and grouped macros" />
      <p align="center"><b>Compact Mode & Grouped Macros</b> — collapsible folders, <code>{slot}/{port1}:{port2}</code> variables, snippets, timers, and danger guards.</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/hero-dark.png" alt="Split panes and grouped IP bookmarks" />
      <p align="center"><b>Split Panes & Host Bookmarks</b> — color-coded groups, CIDR auto-login, and live IP / MAC / status highlighting.</p>
    </td>
  </tr>
</table>

---

## Key Features

- **Connection Protocols & Tunneling:** SSH (keys, passwords, **Jump Host / Bastion ProxyJump**, and **SSH Tunnels: Local `-L`, Remote `-R`, Dynamic SOCKS5 `-D`**), Telnet (RFC 854 `CR NUL`, RFC 1143, NAWS, TTYPE, `IAC NOP` Keep-Alive), Windows local shells with quick Shell Picker (PowerShell, CMD, PowerShell 7, Git Bash, WSL via ConPTY), Serial/COM ports, Raw TCP, plus fast external **RDP** (`mstsc.exe`) and **Web** (`http/https`) launch from Quick Connect and bookmarks.
- **Built-in Engineer Toolkit (`🛠 Tools` & `Ctrl+K`):**
  - **🔄 Smart Auto-Reconnect** with live countdown banner and Cancel button (global + per-host override).
  - **📡 Built-in Mini TFTP & HTTP File Server** — push firmware or pull router/OLT config backups without admin privileges or external Tftpd64.
  - **🔑 SSH Key Manager & 1-Click `ssh-copy-id`** — generate portable `Ed25519` / `RSA 4096` keys in `data/keys/` and deploy `.pub` keys to Linux/VPS hosts in one click.
  - **⚡ Auto-Respond / Expect Triggers** — automatically paginate `--More--`, respond to prompts, or beep/notify on `ERROR` / `FATAL`.
  - **⌨ Floating Compose Bar (`Alt+C`)** — zero-clutter multi-line command composer with history and broadcast to active pane, tab, or all tabs.
  - **📊 Config Diff Viewer** — color-coded diff between active terminal buffers, saved session logs, or local files.
  - **▶ 1-Click Open Bookmark Group** — launch every host inside a folder at once.
- **Hierarchical Subnet Auto-Login:** configure credentials and a post-login macro once per subnet (`10.0.0.0/16`, `10.0.*.*`, `192.168.1.1-192.168.1.254`) with clean precedence: *manual input → host bookmark → most specific subnet → interactive prompt*, plus a built-in IP Match Tester.
- **Workspace Profiles:** isolated sets of bookmarks, subnet rules, and macros per customer, site, or environment (1-click switcher in the bottom-left status bar).
- **Macros, Snippets, Repeat Timers & Context Variables Bar:**
  - Step-by-step editor (Text, KeyPress, Sleep, WaitForPattern, CallMacro), live recording, collapsible drag-and-drop folders, **Snippet mode** (paste without Enter), **per-macro click mode** (single/double click override), and **Dangerous Macro** confirmation prompts.
  - **Repeat Timer (`⏱`):** schedule repeating macros inside the editor or launch any macro on a one-off timer via the hover clock icon, with a live countdown and instant stop on card re-click or Stop button.
  - Top **Context Variables Bar** with built-in presets (**EPON / ONU**, **Switch / Network**, **Linux / Docker**) and a visual 1–4 field custom builder (`{key}` placeholders, smart `0/14:38` paste, right-click capture from terminal, per-tab memory).
- **SFTP / SCP File Browser, Log Search & Lightweight Monitoring:**
  - Remote file browser for SSH with automatic **Shell + SCP fallback** on minimal OpenWrt / BusyBox devices, Drag & Drop uploads, visual `chmod` editor, and collapsible CPU / RAM / network graphs.
  - **In-App Session Log Search (`Ctrl+K → Search Logs`):** ANSI-free full-text & Regex search, custom log folder picker, in-app log deletion, syntax highlighting, word wrap, and smart copy.
- **Polished, Adaptive UI:**
  - Drag-and-drop tabs, tear-off windows, optional session restore on startup, horizontal/vertical/2×2 split panes, broadcast input, and 1-click terminal copy/export.
  - **35 built-in themes** (28 dark, 7 light) + custom Theme Builder + independent terminal surface color + WCAG auto-contrast accent buttons.
  - **3 UI animation modes** (Full / Subtle / Off), active-tab pulse indicator, **Windows 11 DWM rounded window corners**, Compact Mode, UI scaling (`85%–135%`), and **5 UI languages** (Russian, English, German, Spanish, Chinese) including localized built-in help and modals.
- **Security & Portability:** local **AES-256-GCM** credential encryption, optional Master Password, selective `.auraterm.json` export/import, and automatic log rotation.

---

## Build & Run

### Requirements
- Windows 10 / 11 (x64)
- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)
- Microsoft Edge WebView2 Runtime (preinstalled on Windows 10/11)

### Build from source
```powershell
dotnet build -c Release
dotnet run -c Release
```

### Publish portable single-file `.exe` (ReadyToRun)
```powershell
dotnet publish -c Release -r win-x64 --self-contained true `
  -p:PublishSingleFile=true `
  -p:IncludeNativeLibrariesForSelfExtract=true `
  -p:PublishReadyToRun=true `
  -o .\publish
```

### Run built-in self-tests
```powershell
.\AuraTerm.exe --self-test
```

---

## Support the Project

AuraTerm is completely free and open-source with no subscriptions or feature paywalls. If it saves you time in your daily work, you can support ongoing development and new releases:

- ☕ **DaLink / DonationAlerts:** [dalink.to/evil__raven](https://dalink.to/evil__raven)
- ❤ **Donatty:** [donatty.com/vibe_coder](https://donatty.com/vibe_coder)

<table>
  <tr>
    <td align="center"><img src="docs/donate-dalink-qr.png" alt="QR DaLink" width="130" /><br><sub>DaLink / DonationAlerts</sub></td>
    <td align="center"><img src="docs/donate-donatty-qr.png" alt="QR Donatty" width="130" /><br><sub>Donatty</sub></td>
  </tr>
</table>

---

## Author & Contact

- **Author:** Adam Dudarov
- **Email:** [adam.dudarov@icloud.com](mailto:adam.dudarov@icloud.com)
- **GitHub:** [github.com/Corvus-Malus](https://github.com/Corvus-Malus)

License: [MIT](LICENSE)
