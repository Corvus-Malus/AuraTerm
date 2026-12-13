# AuraTerm

> 🌐 **Language:** [🇷🇺 Русский](README.md) | [🇬🇧 English](README.en.md) | [🇩🇪 Deutsch](README.de.md) | [🇪🇸 Español](README.es.md) | **🇨🇳 中文**

**AuraTerm** 是一款 100% 便携式的 Windows 桌面网络终端模拟器（WPF + WebView2 + xterm.js），专为日常运维路由器、交换机、OLT 和 Linux/VPS 服务器的网络工程师与系统管理员打造。

所有配置、**AES-256-GCM** 加密凭据、主机书签、子网规则、宏命令、SSH 密钥和会话日志全部保存在 `AuraTerm.exe` 同级的 `data/` 目录中——零注册表残留、无需云账号，U 盘即插即用。

![AuraTerm — 主工作区、分屏与实时高亮](docs/screenshots/hero-dark.png)

> 🎬 **交互式 Keynote 演示：** **[https://corvus-malus.github.io/AuraTerm/](https://corvus-malus.github.io/AuraTerm/)**

---

## 核心功能

- **多协议与安全隧道：** 支持 SSH（密钥、密码、**Jump Host 跳板机 / ProxyJump** 以及 **SSH 隧道 Local `-L` / Remote `-R` / Dynamic SOCKS5 `-D`**）、Telnet（RFC 854、NAWS、Keep-Alive）、Windows 本地终端（PowerShell、CMD、Git Bash、WSL via ConPTY）、Serial 串口、Raw TCP，以及快速启动 **RDP** 和 **Web** 管理页面。
- **分层子网自动登录：** 按网段（`10.0.0.0/16`、`10.0.*.*`、IP 范围）配置账号密码和登录后自动宏，内置 IP 规则匹配测试器。
- **工程师内置工具箱（`🛠 Инструменты` / `Ctrl+K`）：**
  - **🔄 智能断线自动重连（Auto-Reconnect）：** 断网或设备重启后自动倒计时重连，支持随时取消及按主机单独开关。
  - **📡 内置迷你 TFTP / HTTP 文件服务器：** 无需管理员权限或第三方 Tftpd64，一键向交换机/OLT 刷写固件或接收配置备份。
  - **🔑 SSH 密钥管理器与一键 `ssh-copy-id`：** 在便携目录 `data/keys/` 生成 `Ed25519` / `RSA 4096` 密钥，一键部署公钥至 Linux/VPS。
  - **⚡ 智能应答触发器（Auto-Respond / Expect）：** 识别 `--More--` 自动翻页、自动确认提示以及错误关键词声音提醒。
  - **⌨ 浮动命令输入栏（`Alt+C`）：** 零常驻空间占用，支持多行编辑、历史记录以及单面板/全标签页广播发送。
  - **📊 配置差异对比（Config Diff）：** 彩色对比终端输出、历史会话日志或本地配置文件。
- **宏命令、代码片段、定时循环与上下文变量栏：** 可视化步骤编辑器、实时录制、循环定时器（`⏱`）、危险命令确认保护，以及顶部变量栏（`{slot}/{port1}:{port2}`）。
- **SFTP / SCP 文件管理、日志搜索与轻量监控：** 支持 OpenWrt / BusyBox 的 Shell+SCP 回退浏览、正则全文日志检索和低开销 CPU / 内存 / 流量实时图表。
- **现代界面体验：** 35 套内置主题 + 自定义主题编辑器、5 种界面语言（俄/英/德/西/中）含多语言内置帮助、3 档动画模式、Windows 11 DWM 圆角窗口以及丰富的终端字体排印设置。

---

## 编译与运行

依赖：[.NET 8 SDK (Windows)](https://dotnet.microsoft.com/download/dotnet/8.0) 与 Microsoft Edge WebView2 Runtime（Windows 10/11 已内置）。

```powershell
dotnet run --project AuraTerm.csproj
```

打包为单文件便携版：

```powershell
dotnet publish AuraTerm.csproj -c Release -r win-x64 --self-contained true `
  -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true `
  -p:PublishReadyToRun=true -p:EnableCompressionInSingleFile=true -o ./publish
```

---

## 支持项目

AuraTerm 完全免费且开源（MIT 许可证）：

- ☕ **DaLink / DonationAlerts:** [https://dalink.to/evil__raven](https://dalink.to/evil__raven)
- ☕ **Donatty:** [https://donatty.com/vibe_coder](https://donatty.com/vibe_coder)

---

## 许可证

MIT License — 详见 [`LICENSE`](LICENSE)。
