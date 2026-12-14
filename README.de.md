# AuraTerm

> 🌐 **Language:** [🇷🇺 Русский](README.md) | [🇬🇧 English](README.en.md) | **🇩🇪 Deutsch** | [🇪🇸 Español](README.es.md) | [🇨🇳 中文](README.zh.md)

**AuraTerm** ist ein 100 % portabler Netzwerk-Terminal-Emulator für Windows (WPF + WebView2 + xterm.js) für Netzwerkadministratoren, Systemadministratoren und DevOps, die täglich mit Routern, Switches, OLTs und Linux-/VPS-Servern arbeiten.

Alle Einstellungen, mit **AES-256-GCM** verschlüsselten Zugangsdaten, Hosts, Subnetz-Regeln, Makros, Schlüssel und Logs werden lokal im Ordner `data/` neben `AuraTerm.exe` gespeichert — keine Registry-Einträge, keine Cloud-Konten, direkt vom USB-Stick lauffähig.

![AuraTerm — Arbeitsbereich, Split-Panes und Syntax-Hervorhebung](docs/screenshots/hero-dark.png)

> 🎬 **Interaktive Keynote-Präsentation:** **[https://corvus-malus.github.io/AuraTerm/](https://corvus-malus.github.io/AuraTerm/)**

---

## Hauptfunktionen

- **Protokolle & Tunnel:** SSH (Schlüssel, Passwort, **Jump Host / Bastion ProxyJump** und **SSH-Tunnel Local `-L`, Remote `-R`, Dynamic SOCKS5 `-D`**), Telnet (RFC 854, NAWS, Keep-Alive), lokale Windows-Shells (PowerShell, CMD, Git Bash, WSL über ConPTY), Serial/COM, Raw TCP sowie schneller **RDP**- und **Web**-Start.
- **Hierarchischer Subnetz-Auto-Login:** Zugangsdaten und Start-Makros einmal pro Subnetz definieren (`10.0.0.0/16`, `10.0.*.*`, IP-Bereiche) für **Telnet**, **SSH** und **RDP** (Benutzername für `mstsc.exe`) inklusive IP-Match-Tester.
- **Ingenieur-Werkzeugkasten (`🛠 Werkzeuge` / `Ctrl+K`):**
  - **🌐 Netzwerkdiagnose (4-in-1):** Subnetz-Scanner (ICMP + Win32-ARP MAC/Hersteller/DNS), Port-Scanner mit Banner-Grabbing, **Wake-on-LAN** und **Lokale Windows-Ports** (TCP/UDP + PID).
  - **🔄 Auto-Reconnect** mit Countdown-Banner und Abbrechen-Button bei Verbindungsabbruch.
  - **📡 Eingebauter Mini-TFTP- & HTTP-Server** mit Auto-Stopp-Timer für Router-/OLT-Firmware und Konfigurations-Backups ohne Adminrechte.
  - **🔑 SSH-Schlüsselmanager & 1-Klick `ssh-copy-id`** — portable `Ed25519`-/`RSA-4096`-Schlüssel generieren und direkt auf Server kopieren.
  - **⚡ Smart-Trigger (Auto-Respond / Expect)** — automatisches Weiterblättern bei `--More--`, Auto-Antworten und Fehlerbenachrichtigungen.
  - **⌨ Schwebende Befehlszeile (`Alt+C`)** — mehrzeilige Eingabe mit Verlauf und Broadcast an alle Tabs.
  - **📊 Konfigurationsvergleich (Config Diff)** — farbiger Vergleich von Terminal-Ausgaben, Session-Logs oder Dateien.
  - **🗺 Interaktive Netzwerkkarte (CDP / LLDP)** — optional (standardmäßig deaktiviert, 0 % Overhead) mit Ziehen, Zoom, Vollbild und SVG-Export.
  - **📥 1-Klick-Import** aus **PuTTY**, **OpenSSH (`~/.ssh/config`)**, **MobaXterm (`.mxtsessions`)** und **SecureCRT**.
  - **🔄 Optionale Update-Prüfung** über GitHub Releases.
- **Lokale Shell-Lesezeichen, Makros & Kontextvariablen:** gespeicherte PowerShell/CMD/Git-Bash/WSL-Profile mit Startordner, Startbefehlen und lesezeicheninternen Makros; Schritt-für-Schritt-Editor, Timer (`⏱`) und frei bearbeitbare/sortierbare Variablenprofile (`{slot}/{port1}:{port2}`).
- **SFTP / SCP-Browser, Pro-Code-Editor, Log-Suche & Monitoring:** Remote-Dateibrowser (inkl. Shell+SCP-Fallback für OpenWrt/BusyBox), **integrierter Code-Editor** (Zeilennummern, 10 Syntax-Highlighter, `LF/CRLF`, Suchen & Ersetzen, `Ctrl+S`), Volltext-/Regex-Logsuche und ausblendbare CPU-/RAM-/Netzwerk-Diagramme.
- **Modernes UI & Benachrichtigungen:** echter **Vollbildmodus (`F11`)** mit Hover-Leiste, **Immer im Vordergrund**, kompakte abgelöste Fenster, anheftbare/farbige Tabs, Windows-Benachrichtigungen + **Flash Taskbar**, 5 Bell-Klänge, Schutz vor mehrzeiligem Einfügen, optionales Explorer-Kontextmenü („In AuraTerm öffnen“), 35 Themes und 5 UI-Sprachen (RU, EN, DE, ES, ZH).

---

## Kompilieren & Starten

Voraussetzung: [.NET 8 SDK (Windows)](https://dotnet.microsoft.com/download/dotnet/8.0) und Microsoft Edge WebView2 Runtime (in Windows 10/11 vorinstalliert).

```powershell
dotnet run --project AuraTerm.csproj
```

Portable Einzeldatei erstellen:

```powershell
dotnet publish AuraTerm.csproj -c Release -r win-x64 --self-contained true `
  -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true `
  -p:PublishReadyToRun=true -p:EnableCompressionInSingleFile=true -o ./publish
```

---

## Projekt unterstützen

AuraTerm ist kostenlos und Open Source (MIT-Lizenz). Wenn es im Alltag hilft:

- ☕ **DaLink / DonationAlerts:** [https://dalink.to/evil__raven](https://dalink.to/evil__raven)
- ☕ **Donatty:** [https://donatty.com/vibe_coder](https://donatty.com/vibe_coder)

---

## Lizenz

MIT License — siehe [`LICENSE`](LICENSE).
