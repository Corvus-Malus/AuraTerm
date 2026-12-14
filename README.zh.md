# AuraTerm

> 🌐 **Language:** [🇷🇺 Русский](README.md) | [🇬🇧 English](README.en.md) | [🇩🇪 Deutsch](README.de.md) | [🇪🇸 Español](README.es.md) | **🇨🇳 中文**

**AuraTerm** 是一款 100% 便携式的 Windows 桌面网络终端模拟器（WPF + WebView2 + xterm.js），专为日常运维路由器、交换机、OLT 和 Linux/VPS 服务器的网络工程师与系统管理员打造。

所有配置、**AES-256-GCM** 加密凭据、主机书签、子网规则、宏命令、SSH 密钥和会话日志全部保存在 `AuraTerm.exe` 同级的 `data/` 目录中——零注册表残留、无需云账号，U 盘即插即用。

![AuraTerm — 主工作区、分屏与实时高亮](docs/screenshots/hero-dark.png)

> 🎬 **交互式 Keynote 演示：** **[https://corvus-malus.github.io/AuraTerm/](https://corvus-malus.github.io/AuraTerm/)**

---

## 核心功能

- **多协议与安全隧道：** 支持 SSH（密钥、密码、**Jump Host 跳板机 / ProxyJump** 以及 **SSH 隧道 Local `-L` / Remote `-R` / Dynamic SOCKS5 `-D`**）、Telnet（RFC 854、NAWS、Keep-Alive）、Windows 本地终端（PowerShell、CMD、Git Bash、WSL via ConPTY）、Serial 串口、Raw TCP，以及快速启动 **RDP** 和 **Web** 管理页面。
- **分层子网自动登录：** 按网段（`10.0.0.0/16`、`10.0.*.*`、IP 范围）为 **Telnet**、**SSH** 与 **RDP**（自动填充 `mstsc.exe` 用户名）配置凭据与登录后自动宏，内置 IP 规则匹配测试器。
- **工程师内置工具箱（`🛠 工具` / `Ctrl+K`）：**
  - **🌐 网络诊断套件（4 合 1）：** 子网扫描（ICMP + Win32 ARP MAC/厂商/DNS）、端口扫描与 Banner 抓取、**Wake-on-LAN 网络唤醒**以及 **Windows 本地端口（TCP/UDP + PID）** 查看器（关闭时零开销）。
  - **🔄 智能断线自动重连（Auto-Reconnect）：** 断网或设备重启后自动倒计时重连，支持随时取消及按主机单独开关。
  - **📡 内置迷你 TFTP / HTTP 文件服务器：** 带自动停止安全倒计时，无需管理员权限或第三方 Tftpd64，一键向交换机/OLT 刷写固件或接收配置备份。
  - **🔑 SSH 密钥管理器与一键 `ssh-copy-id`：** 在便携目录 `data/keys/` 生成 `Ed25519` / `RSA 4096` 密钥，一键部署公钥至 Linux/VPS。
  - **⚡ 智能应答触发器（Auto-Respond / Expect）：** 识别 `--More--` 自动翻页、自动确认提示以及错误关键词声音提醒。
  - **⌨ 浮动命令输入栏（`Alt+C`）：** 零常驻空间占用，支持多行编辑、历史记录以及单面板/全标签页广播发送。
  - **📊 配置差异对比（Config Diff）：** 彩色对比终端输出、历史会话日志或本地配置文件。
  - **🗺 交互式网络拓扑图（CDP / LLDP）：** 默认关闭（零后台开销），支持平滑拖拽节点、缩放、全屏与 SVG 导出。
  - **📥 一键迁移导入：** 支持从 **PuTTY**、**OpenSSH (`~/.ssh/config`)**、**MobaXterm (`.mxtsessions`)** 与 **SecureCRT** 导入主机书签。
  - **🔄 可选更新检查：** 自动或手动检测 GitHub Releases 新版本。
- **本地 Shell 书签、宏命令与上下文变量栏：** 支持将 PowerShell / CMD / Git Bash / WSL 发行版保存为书签（含启动目录、启动命令及书签内置自定义宏）；可视化步骤编辑器、循环定时器（`⏱`）以及可编辑/删除/拖拽排序的变量配置栏（`{slot}/{port1}:{port2}`）。
- **SFTP / SCP 文件管理、专业代码编辑器、日志搜索与轻量监控：** 支持 OpenWrt / BusyBox 的 Shell+SCP 回退浏览、**内置专业远程编辑器**（行号、10 种语法高亮、`LF/CRLF` 切换、查找替换、`Ctrl+S`）、正则全文日志检索和可隐藏的 CPU / 内存 / 流量图表。
- **现代界面与智能通知：** 真正的**显示器级全屏（`F11`）**（鼠标悬停顶部显示控制条）、**窗口置顶**、单栏分离窗口、固定/着色/重命名标签页、Windows 系统通知与 **Flash Taskbar**、5 种提示音、多行粘贴保护、可选资源管理器右键菜单（“在 AuraTerm 中打开”）、35 套内置主题和 5 种界面语言（俄/英/德/西/中）。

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
