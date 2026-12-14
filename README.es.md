# AuraTerm

> 🌐 **Language:** [🇷🇺 Русский](README.md) | [🇬🇧 English](README.en.md) | [🇩🇪 Deutsch](README.de.md) | **🇪🇸 Español** | [🇨🇳 中文](README.zh.md)

**AuraTerm** es un emulador de terminal de red 100 % portable para Windows (WPF + WebView2 + xterm.js), diseñado para ingenieros de redes, administradores de sistemas y DevOps que trabajan a diario con routers, switches, OLTs y servidores Linux/VPS.

Toda la configuración, credenciales cifradas con **AES-256-GCM**, marcadores, reglas de subred, macros, claves y registros viven localmente en la carpeta `data/` junto a `AuraTerm.exe` — sin registros en Windows, sin nube obligatoria y listo para ejecutarse desde una memoria USB.

![AuraTerm — Espacio de trabajo, paneles divididos y resaltado en vivo](docs/screenshots/hero-dark.png)

> 🎬 **Presentación interactiva estilo Keynote:** **[https://corvus-malus.github.io/AuraTerm/](https://corvus-malus.github.io/AuraTerm/)**

---

## Características principales

- **Protocolos y túneles:** SSH (claves, contraseñas, **Jump Host / Bastion ProxyJump** y **Túneles SSH Local `-L`, Remote `-R`, Dynamic SOCKS5 `-D`**), Telnet (RFC 854, NAWS, Keep-Alive), shells locales de Windows (PowerShell, CMD, Git Bash, WSL vía ConPTY), puertos Serial/COM, Raw TCP y lanzamiento rápido de **RDP** y **Web**.
- **Autologin jerárquico por subredes:** configura credenciales y macros de inicio por subred (`10.0.0.0/16`, `10.0.*.*`, rangos IP) para **Telnet**, **SSH** y **RDP** (usuario automático en `mstsc.exe`) con probador integrado.
- **Herramientas para ingenieros (`🛠 Herramientas` / `Ctrl+K`):**
  - **🌐 Diagnóstico de red (4 en 1):** escáner de subred (ICMP + ARP MAC/fabricante/DNS), escáner de puertos con banner, **Wake-on-LAN** y **puertos locales de Windows** (TCP/UDP + PID).
  - **🔄 Reconexión automática (Auto-Reconnect)** con cuenta regresiva y botón de cancelar.
  - **📡 Mini servidor TFTP y HTTP integrado** con temporizador de apagado automático para actualizar firmware o respaldar configuraciones de routers/OLTs sin permisos de administrador.
  - **🔑 Gestor de claves SSH y `ssh-copy-id` en 1 clic** — genera claves portables `Ed25519` / `RSA 4096` en `data/keys/` e instálalas en servidores Linux/VPS al instante.
  - **⚡ Disparadores inteligentes (Auto-Respond / Expect)** — paginación automática en `--More--`, respuestas automáticas y alertas sonoras ante errores.
  - **⌨ Barra flotante de comandos (`Alt+C`)** — editor multilínea con historial y envío masivo a una o todas las pestañas.
  - **📊 Comparador de configuraciones (Config Diff)** — diferencias a color entre salidas de terminal, logs guardados o archivos.
  - **🗺 Mapa interactivo de red (CDP / LLDP)** — opcional (desactivado por defecto, 0 % de carga) con arrastre fluido, zoom, pantalla completa y exportación a SVG.
  - **📥 Importación en 1 clic** desde **PuTTY**, **OpenSSH (`~/.ssh/config`)**, **MobaXterm (`.mxtsessions`)** y **SecureCRT**.
  - **🔄 Comprobación opcional de actualizaciones** desde GitHub Releases.
- **Marcadores de Shell local, Macros y Variables contextuales:** guarda PowerShell/CMD/Git Bash/WSL con carpeta y comandos de inicio, macros internas exclusivas del marcador, temporizadores (`⏱`) y perfiles de variables editables/reordenables (`{slot}/{port1}:{port2}`).
- **Explorador SFTP / SCP, Editor Pro, Búsqueda de logs y Monitoreo:** gestión remota de archivos (con respaldo Shell+SCP para OpenWrt/BusyBox), **editor remoto Pro** (números de línea, 10 lenguajes, `LF/CRLF`, buscar y reemplazar, `Ctrl+S`), búsqueda Regex en logs y gráficos ocultables de CPU / RAM / red.
- **Interfaz pulida y notificaciones:** **pantalla completa real (`F11`)** con barra desplegable al pasar el ratón, **siempre visible**, ventanas separadas compactas, pestañas fijadas/coloreadas, notificaciones de Windows + **Flash Taskbar**, 5 tonos Bell, protección al pegar varias líneas, menú contextual opcional de Explorer («Abrir en AuraTerm»), 35 temas y 5 idiomas (RU, EN, DE, ES, ZH).

---

## Compilar y ejecutar

Requisitos: [.NET 8 SDK (Windows)](https://dotnet.microsoft.com/download/dotnet/8.0) y Microsoft Edge WebView2 Runtime (incluido en Windows 10/11).

```powershell
dotnet run --project AuraTerm.csproj
```

Publicar binario portable:

```powershell
dotnet publish AuraTerm.csproj -c Release -r win-x64 --self-contained true `
  -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true `
  -p:PublishReadyToRun=true -p:EnableCompressionInSingleFile=true -o ./publish
```

---

## Apoyar el proyecto

AuraTerm es gratuito y de código abierto (licencia MIT):

- ☕ **DaLink / DonationAlerts:** [https://dalink.to/evil__raven](https://dalink.to/evil__raven)
- ☕ **Donatty:** [https://donatty.com/vibe_coder](https://donatty.com/vibe_coder)

---

## Licencia

MIT License — ver [`LICENSE`](LICENSE).
