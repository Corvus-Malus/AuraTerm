/* ==================== AURATERM MULTI-LANGUAGE (i18n) ==================== */
window.AuraI18n = (() => {
  const LANGUAGES = [
    { code: 'ru', name: 'Русский', native: 'Русский', flag: '🇷🇺' },
    { code: 'en', name: 'English', native: 'English', flag: '🇬🇧' },
    { code: 'de', name: 'German', native: 'Deutsch', flag: '🇩🇪' },
    { code: 'es', name: 'Spanish', native: 'Español', flag: '🇪🇸' },
    { code: 'zh', name: 'Chinese', native: '中文 (简体)', flag: '🇨🇳' }
  ];

  const DICT = {
    ru: {
      // Titlebar
      qcAsk: 'Спросить',
      qcPlaceholder: 'IP или host:port (Enter)...',
      qcGo: 'Вход',
      newConn: 'Подключение',
      broadcast: 'Вещание',
      tipToggleSidebar: 'Показать / скрыть боковую панель (Ctrl+B)',
      tipSplitH: '2 окна рядом (переключатель)',
      tipSplitV: '2 окна сверху/снизу (переключатель)',
      tipSplitGrid: 'Сетка 2×2 (переключатель)',
      tipBroadcast: 'Вещание ввода во все окна текущей вкладки',
      tipSettings: 'Настройки программы (Ctrl+,)',
      tipMin: 'Свернуть',
      tipMax: 'Развернуть',
      tipClose: 'Закрыть',
      // Sidebar tabs
      navBookmarks: 'Закладки',
      navSubnets: 'Подсети',
      navMacros: 'Макросы',
      navSftp: 'SFTP',
      navThemes: 'Темы',
      tipFlipSidebar: 'Переместить боковую панель влево / вправо',
      // Bookmarks panel
      searchBookmarks: 'Поиск закладок и IP...',
      btnAddBookmark: '＋ Закладка',
      btnGroup: '📁 Группа',
      btnShell: 'Shell ▾',
      // Subnets panel
      btnAddSubnet: '＋ Добавить правило подсети',
      subnetTesterTitle: 'Проверка автологина по IP',
      subnetTesterPlaceholder: 'напр. 10.0.10.1',
      subnetTesterHint: 'Введите IP, чтобы увидеть какое правило сработает.',
      // Macros panel
      searchMacros: 'Поиск макросов...',
      btnAddMacro: '＋ Макрос',
      btnRecord: '● Запись',
      macroBroadcast: 'Запускать во всех окнах текущей вкладки',
      macroHintHtml: 'Подсказка: нажмите <strong style="color:var(--text);">Ctrl+Space</strong> для быстрого меню макросов',
      // SFTP panel
      sftpTitle: 'SSH браузер (SFTP)',
      sftpDisconnected: 'Не подключён',
      sftpEmptyHtml: 'Подключитесь по <b>SSH</b>, чтобы просматривать и редактировать файлы сервера или флешки роутера.',
      sftpFollow: 'Следовать за папкой терминала',
      // Themes panel
      themesTitle: 'Цветовые темы',
      themesSub: 'Нажмите на тему или соберите свою',
      btnCreateTheme: '🎨 Создать свою тему',
      termContrastLabel: 'Фон консоли (отдельно от темы)',
      termSurfaceTheme: 'Как в теме',
      termSurfaceBlack: 'Чёрная (#08090C)',
      termSurfaceGraphite: 'Тёмный графит (#111318)',
      termSurfaceNavy: 'Тёмно-синяя (#071929)',
      termSurfacePaper: 'Светлая (#F9FAFC)',
      termSurfaceCustom: 'Свой цвет…',
      filterAll: 'Все',
      filterDark: 'Тёмные',
      filterLight: 'Светлые',
      myThemes: 'Мои темы',
      builtinThemes: 'Встроенные темы',
      btnOpenAllSettings: '⚙ Открыть все настройки…',
      // Monitor dock
      monCpu: 'Процессор (CPU)',
      monRam: 'Память (RAM)',
      monNet: 'Сеть: ↓ Скачивание / ↑ Отдача',
      monChartsOpen: '▲ Графики',
      monChartsHide: '▼ Скрыть',
      // Statusbar
      compactOff: '⊟ Компакт',
      compactOn: '⊞ Компакт: Вкл',
      statusReady: 'Готов к работе',
      portableMode: '● Портативный режим',
      helpBtn: '📖 Справка',
      aboutBtn: 'ⓘ О программе',
      // Popups
      macroPopupPlaceholder: 'Быстрый запуск макроса (введите имя и Enter)...',
      cmdPalettePlaceholder: 'Поиск вкладок, закладок IP, макросов и действий… (Ctrl+K)',
      lockTitle: 'AuraTerm заблокирован',
      lockDesc: 'Введите мастер-пароль для расшифровки портативного хранилища.',
      lockPlaceholder: 'Мастер-пароль...',
      lockUnlock: 'Разблокировать',
      // Shell picker
      shellPickerHead: 'Выберите локальную оболочку',
      shellDefBadge: 'осн.',
      shellTipSplit: 'Открыть рядом (сплит справа)',
      shellTipDef: 'Сделать оболочкой по умолчанию',
      shellDefSaved: 'Оболочка по умолчанию:',
      // Settings categories & language card
      settingsTitle: 'Настройки AuraTerm',
      settingsSearchPlaceholder: 'Поиск настроек (шрифт, клавиши, лог, GPU, язык)…',
      catUi: 'Интерфейс и панель',
      catTerminal: 'Терминал и шрифт',
      catNetwork: 'Подключения и сеть',
      catInput: 'Мышь и клавиши',
      catHighlight: 'Подсветка вывода',
      catMonitor: 'Мониторинг и логи',
      catExperimental: 'Экспериментальные',
      catPortable: 'Портативность и сброс',
      catHelp: 'Справка',
      catAbout: 'О программе',
      langCardTitle: '🌐 Язык интерфейса',
      langCardDesc: 'Переключает язык меню, кнопок, панелей и разделов настроек мгновенно без перезапуска.',
      langChangedToast: 'Язык интерфейса изменён:'
    },
    en: {
      qcAsk: 'Ask',
      qcPlaceholder: 'IP or host:port (Enter)...',
      qcGo: 'Go',
      newConn: 'Connect',
      broadcast: 'Broadcast',
      tipToggleSidebar: 'Show / hide sidebar (Ctrl+B)',
      tipSplitH: 'Split right (2 panes)',
      tipSplitV: 'Split down (2 panes)',
      tipSplitGrid: '2×2 Grid layout',
      tipBroadcast: 'Broadcast input to all panes in current tab',
      tipSettings: 'Settings (Ctrl+,)',
      tipMin: 'Minimize',
      tipMax: 'Maximize',
      tipClose: 'Close',
      navBookmarks: 'Hosts',
      navSubnets: 'Subnets',
      navMacros: 'Macros',
      navSftp: 'SFTP',
      navThemes: 'Themes',
      tipFlipSidebar: 'Move sidebar left / right',
      searchBookmarks: 'Search hosts & IPs...',
      btnAddBookmark: '＋ Host',
      btnGroup: '📁 Group',
      btnShell: 'Shell ▾',
      btnAddSubnet: '＋ Add Subnet Rule',
      subnetTesterTitle: 'Auto-Login IP Tester',
      subnetTesterPlaceholder: 'e.g. 10.0.10.1',
      subnetTesterHint: 'Enter an IP to see which rule or bookmark matches.',
      searchMacros: 'Search macros...',
      btnAddMacro: '＋ Macro',
      btnRecord: '● Record',
      macroBroadcast: 'Run in all panes of current tab',
      macroHintHtml: 'Tip: press <strong style="color:var(--text);">Ctrl+Space</strong> for quick macro menu',
      sftpTitle: 'SSH Browser (SFTP)',
      sftpDisconnected: 'Disconnected',
      sftpEmptyHtml: 'Connect via <b>SSH</b> to browse and edit remote server or router files.',
      sftpFollow: 'Follow terminal directory',
      themesTitle: 'Color Themes',
      themesSub: 'Click a theme or build your own',
      btnCreateTheme: '🎨 Create Custom Theme',
      termContrastLabel: 'Terminal Surface (independent of UI)',
      termSurfaceTheme: 'Match theme',
      termSurfaceBlack: 'Pure Black (#08090C)',
      termSurfaceGraphite: 'Dark Graphite (#111318)',
      termSurfaceNavy: 'Deep Navy (#071929)',
      termSurfacePaper: 'Light Paper (#F9FAFC)',
      termSurfaceCustom: 'Custom color…',
      filterAll: 'All',
      filterDark: 'Dark',
      filterLight: 'Light',
      myThemes: 'My Themes',
      builtinThemes: 'Built-in Themes',
      btnOpenAllSettings: '⚙ Open All Settings…',
      monCpu: 'Processor (CPU)',
      monRam: 'Memory (RAM)',
      monNet: 'Network: ↓ Download / ↑ Upload',
      monChartsOpen: '▲ Graphs',
      monChartsHide: '▼ Hide',
      compactOff: '⊟ Compact',
      compactOn: '⊞ Compact: On',
      statusReady: 'Ready',
      portableMode: '● Portable Mode',
      helpBtn: '📖 Help',
      aboutBtn: 'ⓘ About',
      macroPopupPlaceholder: 'Quick run macro (type name & Enter)...',
      cmdPalettePlaceholder: 'Search tabs, hosts, macros & actions… (Ctrl+K)',
      lockTitle: 'AuraTerm is locked',
      lockDesc: 'Enter your master password to decrypt the portable vault.',
      lockPlaceholder: 'Master password...',
      lockUnlock: 'Unlock',
      shellPickerHead: 'Choose Local Shell',
      shellDefBadge: 'def',
      shellTipSplit: 'Open in right split pane',
      shellTipDef: 'Set as default shell',
      shellDefSaved: 'Default shell:',
      settingsTitle: 'AuraTerm Settings',
      settingsSearchPlaceholder: 'Search settings (font, keys, logs, GPU, language)…',
      catUi: 'Interface & Sidebar',
      catTerminal: 'Terminal & Font',
      catNetwork: 'Connections & Network',
      catInput: 'Mouse & Shortcuts',
      catHighlight: 'Output Highlighting',
      catMonitor: 'Monitoring & Logs',
      catExperimental: 'Experimental',
      catPortable: 'Portable & Reset',
      catHelp: 'Help Guide',
      catAbout: 'About',
      langCardTitle: '🌐 Interface Language',
      langCardDesc: 'Switches menus, buttons, sidebars and settings categories instantly without restart.',
      langChangedToast: 'Language changed:'
    },
    de: {
      qcAsk: 'Fragen',
      qcPlaceholder: 'IP oder host:port (Enter)...',
      qcGo: 'Start',
      newConn: 'Verbinden',
      broadcast: 'Broadcast',
      tipToggleSidebar: 'Seitenleiste ein-/ausblenden (Ctrl+B)',
      tipSplitH: 'Horizontal teilen',
      tipSplitV: 'Vertikal teilen',
      tipSplitGrid: '2×2 Raster',
      tipBroadcast: 'Eingabe an alle Fenster senden',
      tipSettings: 'Einstellungen (Ctrl+,)',
      tipMin: 'Minimieren',
      tipMax: 'Maximieren',
      tipClose: 'Schließen',
      navBookmarks: 'Hosts',
      navSubnets: 'Subnetze',
      navMacros: 'Makros',
      navSftp: 'SFTP',
      navThemes: 'Designs',
      tipFlipSidebar: 'Seitenleiste links / rechts',
      searchBookmarks: 'Hosts & IPs suchen...',
      btnAddBookmark: '＋ Host',
      btnGroup: '📁 Gruppe',
      btnShell: 'Shell ▾',
      btnAddSubnet: '＋ Subnetz-Regel hinzufügen',
      subnetTesterTitle: 'Auto-Login IP-Test',
      subnetTesterPlaceholder: 'z.B. 10.0.10.1',
      subnetTesterHint: 'IP eingeben, um passende Regel zu prüfen.',
      searchMacros: 'Makros suchen...',
      btnAddMacro: '＋ Makro',
      btnRecord: '● Aufn.',
      macroBroadcast: 'In allen Fenstern dieses Tabs ausführen',
      macroHintHtml: 'Tipp: <strong style="color:var(--text);">Ctrl+Space</strong> für schnelles Makro-Menü',
      sftpTitle: 'SSH-Browser (SFTP)',
      sftpDisconnected: 'Getrennt',
      sftpEmptyHtml: 'Per <b>SSH</b> verbinden, um Dateien auf Server oder Router zu verwalten.',
      sftpFollow: 'Terminal-Ordner folgen',
      themesTitle: 'Farbdesigns',
      themesSub: 'Design wählen oder eigenes erstellen',
      btnCreateTheme: '🎨 Eigenes Design erstellen',
      termContrastLabel: 'Konsolen-Hintergrund (separat)',
      termSurfaceTheme: 'Wie Design',
      termSurfaceBlack: 'Schwarz (#08090C)',
      termSurfaceGraphite: 'Dunkelgraphit (#111318)',
      termSurfaceNavy: 'Dunkelblau (#071929)',
      termSurfacePaper: 'Hell (#F9FAFC)',
      termSurfaceCustom: 'Eigene Farbe…',
      filterAll: 'Alle',
      filterDark: 'Dunkel',
      filterLight: 'Hell',
      myThemes: 'Meine Designs',
      builtinThemes: 'Standard-Designs',
      btnOpenAllSettings: '⚙ Alle Einstellungen öffnen…',
      monCpu: 'Prozessor (CPU)',
      monRam: 'Arbeitsspeicher (RAM)',
      monNet: 'Netzwerk: ↓ Empfang / ↑ Versand',
      monChartsOpen: '▲ Diagramme',
      monChartsHide: '▼ Ausblenden',
      compactOff: '⊟ Kompakt',
      compactOn: '⊞ Kompakt: Ein',
      statusReady: 'Bereit',
      portableMode: '● Portabler Modus',
      helpBtn: '📖 Hilfe',
      aboutBtn: 'ⓘ Über',
      macroPopupPlaceholder: 'Makro schnell starten...',
      cmdPalettePlaceholder: 'Tabs, Hosts, Makros & Aktionen suchen… (Ctrl+K)',
      lockTitle: 'AuraTerm ist gesperrt',
      lockDesc: 'Master-Passwort eingeben, um den Tresor zu entsperren.',
      lockPlaceholder: 'Master-Passwort...',
      lockUnlock: 'Entsperren',
      shellPickerHead: 'Lokale Shell wählen',
      shellDefBadge: 'Std.',
      shellTipSplit: 'Im geteilten Fenster öffnen',
      shellTipDef: 'Als Standard festlegen',
      shellDefSaved: 'Standard-Shell:',
      settingsTitle: 'AuraTerm Einstellungen',
      settingsSearchPlaceholder: 'Einstellungen suchen (Schrift, Tasten, GPU, Sprache)…',
      catUi: 'Oberfläche & Leiste',
      catTerminal: 'Terminal & Schrift',
      catNetwork: 'Verbindungen & Netz',
      catInput: 'Maus & Tastenkürzel',
      catHighlight: 'Syntax-Hervorhebung',
      catMonitor: 'Monitoring & Logs',
      catExperimental: 'Experimentell',
      catPortable: 'Portabel & Reset',
      catHelp: 'Hilfe',
      catAbout: 'Über',
      langCardTitle: '🌐 Sprache / Language',
      langCardDesc: 'Ändert Menüs, Schaltflächen und Kategorien sofort ohne Neustart.',
      langChangedToast: 'Sprache geändert:'
    },
    es: {
      qcAsk: 'Preguntar',
      qcPlaceholder: 'IP o host:port (Enter)...',
      qcGo: 'Ir',
      newConn: 'Conectar',
      broadcast: 'Difusión',
      tipToggleSidebar: 'Mostrar / ocultar panel lateral (Ctrl+B)',
      tipSplitH: 'Dividir horizontalmente',
      tipSplitV: 'Dividir verticalmente',
      tipSplitGrid: 'Cuadrícula 2×2',
      tipBroadcast: 'Enviar entrada a todos los paneles',
      tipSettings: 'Configuración (Ctrl+,)',
      tipMin: 'Minimizar',
      tipMax: 'Maximizar',
      tipClose: 'Cerrar',
      navBookmarks: 'Hosts',
      navSubnets: 'Subredes',
      navMacros: 'Macros',
      navSftp: 'SFTP',
      navThemes: 'Temas',
      tipFlipSidebar: 'Mover panel a izquierda / derecha',
      searchBookmarks: 'Buscar hosts e IPs...',
      btnAddBookmark: '＋ Host',
      btnGroup: '📁 Grupo',
      btnShell: 'Shell ▾',
      btnAddSubnet: '＋ Añadir regla de subred',
      subnetTesterTitle: 'Probador de auto-login IP',
      subnetTesterPlaceholder: 'ej. 10.0.10.1',
      subnetTesterHint: 'Introduce una IP para ver qué regla coincide.',
      searchMacros: 'Buscar macros...',
      btnAddMacro: '＋ Macro',
      btnRecord: '● Grabar',
      macroBroadcast: 'Ejecutar en todos los paneles de esta pestaña',
      macroHintHtml: 'Consejo: pulsa <strong style="color:var(--text);">Ctrl+Space</strong> para menú rápido',
      sftpTitle: 'Explorador SSH (SFTP)',
      sftpDisconnected: 'Desconectado',
      sftpEmptyHtml: 'Conéctate por <b>SSH</b> para gestionar archivos del servidor o router.',
      sftpFollow: 'Seguir carpeta del terminal',
      themesTitle: 'Temas de color',
      themesSub: 'Elige un tema o crea el tuyo',
      btnCreateTheme: '🎨 Crear tema propio',
      termContrastLabel: 'Fondo de consola (independiente)',
      termSurfaceTheme: 'Igual que el tema',
      termSurfaceBlack: 'Negro (#08090C)',
      termSurfaceGraphite: 'Grafito oscuro (#111318)',
      termSurfaceNavy: 'Azul marino (#071929)',
      termSurfacePaper: 'Claro (#F9FAFC)',
      termSurfaceCustom: 'Color personalizado…',
      filterAll: 'Todos',
      filterDark: 'Oscuros',
      filterLight: 'Claros',
      myThemes: 'Mis temas',
      builtinThemes: 'Temas integrados',
      btnOpenAllSettings: '⚙ Abrir toda la configuración…',
      monCpu: 'Procesador (CPU)',
      monRam: 'Memoria (RAM)',
      monNet: 'Red: ↓ Descarga / ↑ Subida',
      monChartsOpen: '▲ Gráficos',
      monChartsHide: '▼ Ocultar',
      compactOff: '⊟ Compacto',
      compactOn: '⊞ Compacto: Sí',
      statusReady: 'Listo',
      portableMode: '● Modo portátil',
      helpBtn: '📖 Ayuda',
      aboutBtn: 'ⓘ Acerca de',
      macroPopupPlaceholder: 'Ejecutar macro rápido...',
      cmdPalettePlaceholder: 'Buscar pestañas, hosts, macros y acciones… (Ctrl+K)',
      lockTitle: 'AuraTerm bloqueado',
      lockDesc: 'Introduce la contraseña maestra para descifrar el almacén.',
      lockPlaceholder: 'Contraseña maestra...',
      lockUnlock: 'Desbloquear',
      shellPickerHead: 'Elegir consola local',
      shellDefBadge: 'pred.',
      shellTipSplit: 'Abrir en panel dividido',
      shellTipDef: 'Establecer por defecto',
      shellDefSaved: 'Consola predeterminada:',
      settingsTitle: 'Configuración de AuraTerm',
      settingsSearchPlaceholder: 'Buscar ajustes (fuente, teclas, GPU, idioma)…',
      catUi: 'Interfaz y panel',
      catTerminal: 'Terminal y fuente',
      catNetwork: 'Conexiones y red',
      catInput: 'Ratón y atajos',
      catHighlight: 'Resaltado de salida',
      catMonitor: 'Monitoreo y registros',
      catExperimental: 'Experimentales',
      catPortable: 'Portabilidad y reinicio',
      catHelp: 'Ayuda',
      catAbout: 'Acerca de',
      langCardTitle: '🌐 Idioma de la interfaz',
      langCardDesc: 'Cambia menús, botones y categorías al instante sin reiniciar.',
      langChangedToast: 'Idioma cambiado:'
    },
    zh: {
      qcAsk: '询问',
      qcPlaceholder: 'IP 或 host:port (Enter)...',
      qcGo: '连接',
      newConn: '新建连接',
      broadcast: '广播输入',
      tipToggleSidebar: '显示 / 隐藏侧边栏 (Ctrl+B)',
      tipSplitH: '左右分屏',
      tipSplitV: '上下分屏',
      tipSplitGrid: '2×2 网格分屏',
      tipBroadcast: '向当前标签页的所有终端广播输入',
      tipSettings: '设置 (Ctrl+,)',
      tipMin: '最小化',
      tipMax: '最大化',
      tipClose: '关闭',
      navBookmarks: '主机',
      navSubnets: '子网',
      navMacros: '宏命令',
      navSftp: 'SFTP',
      navThemes: '主题',
      tipFlipSidebar: '切换侧边栏左 / 右位置',
      searchBookmarks: '搜索主机和 IP...',
      btnAddBookmark: '＋ 主机',
      btnGroup: '📁 分组',
      btnShell: 'Shell ▾',
      btnAddSubnet: '＋ 添加子网规则',
      subnetTesterTitle: '自动登录 IP 测试',
      subnetTesterPlaceholder: '例如 10.0.10.1',
      subnetTesterHint: '输入 IP 查看将匹配的规则。',
      searchMacros: '搜索宏命令...',
      btnAddMacro: '＋ 宏',
      btnRecord: '● 录制',
      macroBroadcast: '在当前标签页的所有窗口中运行',
      macroHintHtml: '提示：按 <strong style="color:var(--text);">Ctrl+Space</strong> 打开快捷宏菜单',
      sftpTitle: 'SSH 文件浏览器 (SFTP)',
      sftpDisconnected: '未连接',
      sftpEmptyHtml: '通过 <b>SSH</b> 连接后可浏览和编辑远程服务器或路由器文件。',
      sftpFollow: '跟随终端当前目录',
      themesTitle: '配色主题',
      themesSub: '点击应用主题或自定义配色',
      btnCreateTheme: '🎨 创建自定义主题',
      termContrastLabel: '终端独立背景色',
      termSurfaceTheme: '跟随主题',
      termSurfaceBlack: '纯黑 (#08090C)',
      termSurfaceGraphite: '深石墨 (#111318)',
      termSurfaceNavy: '深海蓝 (#071929)',
      termSurfacePaper: '浅色 (#F9FAFC)',
      termSurfaceCustom: '自定义颜色…',
      filterAll: '全部',
      filterDark: '深色',
      filterLight: '浅色',
      myThemes: '我的主题',
      builtinThemes: '内置主题',
      btnOpenAllSettings: '⚙ 打开全部设置…',
      monCpu: '处理器 (CPU)',
      monRam: '内存 (RAM)',
      monNet: '网络：↓ 下载 / ↑ 上传',
      monChartsOpen: '▲ 图表',
      monChartsHide: '▼ 隐藏',
      compactOff: '⊟ 紧凑',
      compactOn: '⊞ 紧凑: 开',
      statusReady: '就绪',
      portableMode: '● 便携模式',
      helpBtn: '📖 帮助',
      aboutBtn: 'ⓘ 关于',
      macroPopupPlaceholder: '快捷运行宏（输入名称后回车）...',
      cmdPalettePlaceholder: '搜索标签、主机、宏和操作… (Ctrl+K)',
      lockTitle: 'AuraTerm 已锁定',
      lockDesc: '请输入主密码以解密便携凭据库。',
      lockPlaceholder: '主密码...',
      lockUnlock: '解锁',
      shellPickerHead: '选择本地终端',
      shellDefBadge: '默认',
      shellTipSplit: '在右侧分屏打开',
      shellTipDef: '设为默认终端',
      shellDefSaved: '默认终端：',
      settingsTitle: 'AuraTerm 设置',
      settingsSearchPlaceholder: '搜索设置（字体、快捷键、GPU、语言）…',
      catUi: '界面与侧边栏',
      catTerminal: '终端与字体',
      catNetwork: '连接与网络',
      catInput: '鼠标与快捷键',
      catHighlight: '输出高亮',
      catMonitor: '监控与日志',
      catExperimental: '实验功能',
      catPortable: '便携与重置',
      catHelp: '帮助文档',
      catAbout: '关于',
      langCardTitle: '🌐 界面语言',
      langCardDesc: '即时切换菜单、按钮、侧边栏和设置分类语言，无需重启。',
      langChangedToast: '语言已切换：'
    }
  };

  let currentLang = 'ru';

  function getLang() {
    return DICT[currentLang] ? currentLang : 'ru';
  }

  function t(key, fallback) {
    const pack = DICT[getLang()] || DICT.ru;
    if (pack[key] !== undefined) return pack[key];
    if (DICT.ru[key] !== undefined) return DICT.ru[key];
    return fallback !== undefined ? fallback : key;
  }

  function setText(sel, text) {
    const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (el && text !== undefined) el.textContent = text;
  }

  function setAttr(sel, attr, val) {
    const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (el && val !== undefined) el.setAttribute(attr, val);
  }

  // Comprehensive 5-language phrase map for modals, settings panes, editors & dialogs
  // Format: [en, de, es, zh] keyed by exact Russian UI phrase
  const UI_PHRASES = {
    'Новое подключение': ['New Connection', 'Neue Verbindung', 'Nueva conexión', '新建连接'],
    'Протокол': ['Protocol', 'Protokoll', 'Protocolo', '协议'],
    'IP-адрес или хост': ['IP Address or Host', 'IP-Adresse oder Host', 'Dirección IP o host', 'IP 地址或主机名'],
    'Порт': ['Port', 'Port', 'Puerto', '端口'],
    'Логин': ['Username', 'Benutzername', 'Usuario', '用户名'],
    'Пароль': ['Password', 'Passwort', 'Contraseña', '密码'],
    'Логин (опционально)': ['Username (optional)', 'Benutzername (optional)', 'Usuario (opcional)', '用户名（可选）'],
    'Пароль (опционально)': ['Password (optional)', 'Passwort (optional)', 'Contraseña (opcional)', '密码（可选）'],
    'Подключиться': ['Connect', 'Verbinden', 'Conectar', '连接'],
    'Отмена': ['Cancel', 'Abbrechen', 'Cancelar', '取消'],
    '✕ Отмена': ['✕ Cancel', '✕ Abbrechen', '✕ Cancelar', '✕ 取消'],
    'Закрыть': ['Close', 'Schließen', 'Cerrar', '关闭'],
    'Сохранить': ['Save', 'Speichern', 'Guardar', '保存'],
    '✓ Сохранить': ['✓ Save', '✓ Speichern', '✓ Guardar', '✓ 保存'],
    '✓ ОК': ['✓ OK', '✓ OK', '✓ Aceptar', '✓ 确定'],
    '✓ ОК (Сохранить)': ['✓ OK (Save)', '✓ OK (Speichern)', '✓ Aceptar (Guardar)', '✓ 确定（保存）'],
    'Удалить': ['Delete', 'Löschen', 'Eliminar', '删除'],
    'Редактировать': ['Edit', 'Bearbeiten', 'Editar', '编辑'],
    'Название': ['Name', 'Name', 'Nombre', '名称'],
    'Группа': ['Group', 'Gruppe', 'Grupo', '分组'],
    'Группа / Категория': ['Group / Category', 'Gruppe / Kategorie', 'Grupo / Categoría', '分组 / 分类'],
    'Описание': ['Description', 'Beschreibung', 'Descripción', '描述'],
    'Заметки': ['Notes', 'Notizen', 'Notas', '备注'],
    'Новая закладка': ['New Host Bookmark', 'Neues Host-Lesezeichen', 'Nuevo marcador', '新建主机书签'],
    'Редактирование закладки': ['Edit Host Bookmark', 'Host-Lesezeichen bearbeiten', 'Editar marcador', '编辑主机书签'],
    'Закрепить вверху (★ Избранное)': ['Pin to top (★ Favorites)', 'Oben anheften (★ Favoriten)', 'Fijar arriba (★ Favoritos)', '置顶（★ 收藏）'],
    'Новое правило подсети': ['New Subnet Rule', 'Neue Subnetz-Regel', 'Nueva regla de subred', '新建子网规则'],
    'Редактирование правила подсети': ['Edit Subnet Rule', 'Subnetz-Regel bearbeiten', 'Editar regla de subred', '编辑子网规则'],
    'Создание макроса': ['Create Macro', 'Makro erstellen', 'Crear macro', '创建宏'],
    'Редактирование макроса': ['Edit Macro', 'Makro bearbeiten', 'Editar macro', '编辑宏'],
    'Имя макроса': ['Macro Name', 'Makroname', 'Nombre de la macro', '宏名称'],
    'Описание (опционально, под названием)': ['Description (optional, under title)', 'Beschreibung (optional, unter Titel)', 'Descripción (opcional)', '描述（可选，显示在标题下方）'],
    'Цвет макроса (для быстрого визуального разделения)': ['Macro Color (visual accent)', 'Makrofarbe (visuelle Kennzeichnung)', 'Color de macro', '宏颜色（视觉区分）'],
    'Без цвета': ['No color', 'Keine Farbe', 'Sin color', '无颜色'],
    'Свой:': ['Custom:', 'Eigene:', 'Propio:', '自定义：'],
    '✎ Изменить строку': ['✎ Edit step', '✎ Schritt bearbeiten', '✎ Editar paso', '✎ 编辑步骤'],
    '⤒ Вставить выше': ['⤒ Insert above', '⤒ Oben einfügen', '⤒ Insertar arriba', '⤒ 在上方插入'],
    '⤓ Вставить ниже': ['⤓ Insert below', '⤓ Unten einfügen', '⤓ Insertar abajo', '⤓ 在下方插入'],
    '🗑 Удалить строку': ['🗑 Delete step', '🗑 Schritt löschen', '🗑 Eliminar paso', '🗑 删除步骤'],
    'Горячая клавиша:': ['Hotkey:', 'Tastenkürzel:', 'Atajo:', '快捷键：'],
    'Запуск кликом (индивидуально):': ['Click trigger (per macro):', 'Klickmodus (individuell):', 'Activación por clic (individual):', '点击触发方式（独立）：'],
    'Глобально (как в настройках)': ['Global (use settings)', 'Global (wie Einstellungen)', 'Global (según ajustes)', '全局（跟随设置）'],
    'Одинарный клик': ['Single click', 'Einzelklick', 'Clic simple', '单击'],
    'Двойной клик': ['Double click', 'Doppelklick', 'Doble clic', '双击'],
    '⏱ Повторять автоматически по таймеру': ['⏱ Auto-repeat on timer', '⏱ Automatisch per Timer wiederholen', '⏱ Repetir automáticamente con temporizador', '⏱ 按定时器自动重复'],
    'Каждые': ['Every', 'Alle', 'Cada', '每隔'],
    'сек • длительность': ['sec • duration', 'Sek. • Dauer', 'seg • duración', '秒 • 总时长'],
    'мин (0 = до Стоп)': ['min (0 = until Stop)', 'Min. (0 = bis Stopp)', 'min (0 = hasta Detener)', '分钟（0 = 直到停止）'],
    'Интервал (сек)': ['Interval (sec)', 'Intervall (Sek.)', 'Intervalo (seg)', '间隔（秒）'],
    'Длительность (мин, 0 = ∞)': ['Duration (min, 0 = ∞)', 'Dauer (Min., 0 = ∞)', 'Duración (min, 0 = ∞)', '总时长（分钟，0 = ∞）'],
    '▶ Запустить по таймеру': ['▶ Start Timer', '▶ Timer starten', '▶ Iniciar temporizador', '▶ 启动定时运行'],
    'Запомнить это расписание внутри макроса (для последующих запусков)': ['Save this schedule inside the macro (for future runs)', 'Diesen Zeitplan im Makro speichern', 'Guardar este horario en la macro', '将此定时保存到宏设置中'],
    '📝 Режим сниппета (только вставить без Enter)': ['📝 Snippet mode (paste without Enter)', '📝 Snippet-Modus (ohne Enter einfügen)', '📝 Modo snippet (pegar sin Enter)', '📝 片段模式（仅粘贴不回车）'],
    '⚠ Опасный макрос': ['⚠ Dangerous macro', '⚠ Gefährliches Makro', '⚠ Macro peligrosa', '⚠ 危险宏'],
    'Редактор шага макроса': ['Macro Step Editor', 'Makroschritt-Editor', 'Editor de paso', '宏步骤编辑器'],
    'Текст (Text):': ['Text:', 'Text:', 'Texto:', '文本：'],
    'Клавиша (Key press):': ['Key press:', 'Taste:', 'Tecla:', '按键：'],
    'Пауза (Sleep):': ['Sleep:', 'Pause:', 'Pausa:', '延时：'],
    'Ожидание шаблона:': ['Wait for pattern:', 'Auf Muster warten:', 'Esperar patrón:', '等待匹配文本：'],
    'Вызвать макрос:': ['Call macro:', 'Makro aufrufen:', 'Llamar macro:', '调用子宏：'],
    'Задержка между символами:': ['Keystroke delay:', 'Zeichenverzögerung:', 'Retraso entre teclas:', '字符输入延迟：'],
    'мс': ['ms', 'ms', 'ms', '毫秒'],
    'О программе': ['About', 'Über', 'Acerca de', '关于'],
    'Разработчик': ['Developer', 'Entwickler', 'Desarrollador', '开发者'],
    'Версия 2.1 • Портативный сетевой терминал и SFTP-клиент': ['Version 2.1 • Portable Network Terminal & SFTP Client', 'Version 2.1 • Portables Netzwerk-Terminal & SFTP-Client', 'Versión 2.1 • Terminal de red portátil y cliente SFTP', '版本 2.1 • 便携网络终端与 SFTP 客户端'],
    'Портативный сетевой терминал, SFTP-клиент и менеджер подсетей': ['Portable network terminal, SFTP client & subnet manager', 'Portables Netzwerk-Terminal, SFTP-Client & Subnetz-Manager', 'Terminal de red portátil, cliente SFTP y gestor de subredes', '便携式网络终端、SFTP 客户端与子网管理器'],
    '☕ Поддержать разработку AuraTerm': ['☕ Support AuraTerm Development', '☕ AuraTerm-Entwicklung unterstützen', '☕ Apoyar el desarrollo de AuraTerm', '☕ 支持 AuraTerm 开发'],
    'AuraTerm бесплатен и без подписок. Если программа экономит вам время в работе, вы можете поддержать выход новых функций и обновлений.': [
      'AuraTerm is free and subscription-free. If it saves you time every day, you can support ongoing updates and new features.',
      'AuraTerm ist kostenlos und ohne Abo. Wenn es Ihnen im Alltag Zeit spart, können Sie neue Funktionen und Updates unterstützen.',
      'AuraTerm es gratuito y sin suscripciones. Si te ahorra tiempo cada día, puedes apoyar nuevas funciones y actualizaciones.',
      'AuraTerm 完全免费且无订阅。如果它为您节省了日常工作时间，欢迎支持后续新功能与持续更新。'
    ],
    '❤ Поддержать проект': ['❤ Support Project', '❤ Projekt unterstützen', '❤ Apoyar proyecto', '❤ 支持项目'],
    'Интерфейс и панель': ['Interface & Sidebar', 'Oberfläche & Leiste', 'Interfaz y panel', '界面与侧栏'],
    'Терминал и шрифт': ['Terminal & Font', 'Terminal & Schrift', 'Terminal y fuente', '终端与字体'],
    'Подключения и сеть': ['Connections & Network', 'Verbindungen & Netzwerk', 'Conexiones y red', '连接与网络'],
    'Мышь и клавиши': ['Mouse & Shortcuts', 'Maus & Tastenkürzel', 'Ratón y atajos', '鼠标与快捷键'],
    'Подсветка вывода': ['Output Highlighting', 'Ausgabe-Hervorhebung', 'Resaltado de salida', '输出语法高亮'],
    'Мониторинг и логи': ['Monitoring & Logs', 'Monitoring & Logs', 'Monitoreo y logs', '监控与日志'],
    'Экспериментальные': ['Experimental', 'Experimentell', 'Experimentales', '实验性功能'],
    'Портативность и сброс': ['Portable & Reset', 'Portabilität & Reset', 'Portabilidad y reinicio', '便携与重置'],
    'Справка': ['Help', 'Hilfe', 'Ayuda', '帮助'],
    'Шрифт терминала': ['Terminal Font', 'Terminal-Schriftart', 'Fuente del terminal', '终端字体'],
    'Насыщенность шрифта (жирность)': ['Terminal Font Weight (Bold)', 'Schriftstärke (Fett)', 'Grosor de fuente (Negrita)', '终端字体粗细（加粗）'],
    'Обычный (400)': ['Regular (400)', 'Normal (400)', 'Normal (400)', '常规 (400)'],
    'Средний (500)': ['Medium (500)', 'Mittel (500)', 'Medio (500)', '中等 (500)'],
    'Полужирный (600)': ['Semi-Bold (600)', 'Halbfett (600)', 'Seminegrita (600)', '半粗 (600)'],
    'Жирный (700)': ['Bold (700)', 'Fett (700)', 'Negrita (700)', '粗体 (700)'],
    'Курсивный шрифт в консоли': ['Italic Console Font', 'Kursive Konsolenschrift', 'Fuente en cursiva', '终端斜体字体'],
    'Межстрочный и межбуквенный интервал': ['Line Height & Letter Spacing', 'Zeilen- & Zeichenabstand', 'Interlineado y espaciado', '行高与字符间距'],
    'Расположение боковой панели': ['Sidebar Position', 'Position der Seitenleiste', 'Posición del panel lateral', '侧边栏位置'],
    'Слева': ['Left', 'Links', 'Izquierda', '左侧'],
    'Справа': ['Right', 'Rechts', 'Derecha', '右侧'],
    'Масштаб интерфейса': ['UI Scale', 'UI-Skalierung', 'Escala de interfaz', '界面缩放'],
    'Размер шрифта интерфейса': ['UI Font Size', 'UI-Schriftgröße', 'Tamaño de fuente UI', '界面字体大小'],
    'Компактный режим': ['Compact Mode', 'Kompaktmodus', 'Modo compacto', '紧凑模式'],
    'Только значки в верхней шапке': ['Icons only in top titlebar', 'Nur Symbole in der Titelleiste', 'Solo iconos en la barra superior', '顶部栏仅显示图标'],
    'Анимации интерфейса': ['Interface Animations', 'Oberflächen-Animationen', 'Animaciones de interfaz', '界面动画'],
    'Полная (плавные эффекты и масштаб карточек)': ['Full (smooth effects & card hover scale)', 'Voll (sanfte Effekte & Kartenskalierung)', 'Completa (efectos suaves y escala)', '完整（流畅过渡与卡片缩放）'],
    'Лёгкая (без увеличения карточек)': ['Subtle (no card scaling)', 'Leicht (ohne Kartenskalierung)', 'Suave (sin escalar tarjetas)', '轻量（不缩放卡片）'],
    'Отключить все анимации': ['Disable all animations', 'Alle Animationen deaktivieren', 'Desactivar todas las animaciones', '关闭所有动画'],
    'Пульсация зелёной точки на активной вкладке': ['Pulse green dot on active tab', 'Grünen Punkt im aktiven Tab pulsieren', 'Pulso del punto verde en pestaña activa', '活动标签绿点呼吸动画'],
    'Акцентная рамка и полоска у активной вкладки': ['Accent border & bar on active tab', 'Akzentrahmen für aktiven Tab', 'Borde de acento en pestaña activa', '活动标签高亮边框与指示条'],
    'Всплывающие подсказки при наведении': ['Hover Tooltips', 'Hover-Tooltips anzeigen', 'Sugerencias al pasar el ratón', '悬停提示 (Tooltips)'],
    'Умные вкладки (прогресс и уведомления о завершении)': ['Smart Tabs (progress & completion alerts)', 'Smarte Tabs (Fortschritt & Benachrichtigungen)', 'Pestañas inteligentes (progreso y avisos)', '智能标签页（进度条与完成通知）'],
    'Где показывать всплывающие уведомления:': ['Show completion popups:', 'Benachrichtigungen anzeigen:', 'Dónde mostrar avisos:', '通知显示范围：'],
    'Внутри AuraTerm + система Windows (когда свёрнуто)': ['In AuraTerm + Windows desktop (when minimized)', 'In AuraTerm + Windows-System (wenn minimiert)', 'En AuraTerm + Windows (al minimizar)', '应用内 + Windows 系统通知（最小化时）'],
    'Только внутри окна AuraTerm': ['Inside AuraTerm window only', 'Nur innerhalb von AuraTerm', 'Solo dentro de AuraTerm', '仅在 AuraTerm 窗口内'],
    'Только значок ✓ на вкладке (без всплывающих)': ['Tab ✓ badge only (no popups)', 'Nur Tab-Symbol ✓ (keine Popups)', 'Solo insignia ✓ en la pestaña', '仅标签页 ✓ 标记（无弹窗）'],
    'Сигнал терминала и уведомлений (Bell)': ['Terminal Bell & Alert Mode', 'Terminal-Signal (Bell)', 'Señal de terminal (Bell)', '终端提示音与通知模式 (Bell)'],
    'Выкл': ['Off', 'Aus', 'Desactivado', '关闭'],
    'Визуально': ['Visual', 'Visuell', 'Visual', '视觉闪烁'],
    'Звук': ['Sound', 'Ton', 'Sonido', '提示音'],
    'Визуально + Звук': ['Visual + Sound', 'Visuell + Ton', 'Visual + Sonido', '视觉闪烁 + 提示音'],
    'Мелодия:': ['Sound:', 'Ton:', 'Tono:', '音效：'],
    'Мягкий дзынь': ['Soft Chime', 'Sanfter Klang', 'Timbre suave', '柔和提示音'],
    'Кристалл': ['Crystal', 'Kristall', 'Cristal', '清脆水晶'],
    'Радар (аккорд)': ['Radar (chord)', 'Radar (Akkord)', 'Radar (acorde)', '雷达和弦'],
    'Ретро-пик (TTY)': ['Retro Beep (TTY)', 'Retro-Piep (TTY)', 'Pitido retro (TTY)', '复古终端音 (TTY)'],
    'Сонар (мягкий)': ['Sonar (deep)', 'Sonar (weich)', 'Sonar (suave)', '深沉声纳'],
    'Повторы:': ['Repeat:', 'Wiederholen:', 'Repetir:', '重复：'],
    '1 раз': ['1 time', '1×', '1 vez', '1 次'],
    '2 раза': ['2 times', '2×', '2 veces', '2 次'],
    '3 раза': ['3 times', '3×', '3 veces', '3 次'],
    '5 раз': ['5 times', '5×', '5 veces', '5 次'],
    'Интервал:': ['Interval:', 'Intervall:', 'Intervalo:', '间隔：'],
    '0.3 сек': ['0.3 sec', '0,3 Sek.', '0.3 s', '0.3 秒'],
    '0.6 сек': ['0.6 sec', '0,6 Sek.', '0.6 s', '0.6 秒'],
    '1 сек': ['1 sec', '1 Sek.', '1 s', '1 秒'],
    '2 сек': ['2 sec', '2 Sek.', '2 s', '2 秒'],
    '3 сек': ['3 sec', '3 Sek.', '3 s', '3 秒'],
    'Громкость:': ['Volume:', 'Lautstärke:', 'Volumen:', '音量：'],
    '🔊 Тест': ['🔊 Test', '🔊 Test', '🔊 Probar', '🔊 试听'],
    'Мигание иконки на панели задач (Flash Taskbar)': ['Flash Taskbar Icon', 'Taskleistensymbol blinken (Flash Taskbar)', 'Parpadear icono en la barra de tareas', '任务栏图标闪烁提醒 (Flash Taskbar)'],
    '📂 Контекстное меню Проводника («Открыть в AuraTerm»)': ['📂 Explorer Context Menu ("Open in AuraTerm")', '📂 Explorer-Kontextmenü („In AuraTerm öffnen“)', '📂 Menú contextual de Explorer ("Abrir en AuraTerm")', '📂 资源管理器右键菜单（在 AuraTerm 中打开）'],
    '🌐 Сетевая диагностика': ['🌐 Network Diagnostics', '🌐 Netzwerkdiagnose', '🌐 Diagnóstico de red', '🌐 网络诊断工具'],
    '🔍 Сканер подсети': ['🔍 Subnet Scanner', '🔍 Subnetz-Scanner', '🔍 Escáner de subred', '🔍 子网扫描'],
    '🔌 Сканер портов': ['🔌 Port Scanner', '🔌 Port-Scanner', '🔌 Escáner de puertos', '🔌 端口扫描'],
    '⚡ Wake-on-LAN': ['⚡ Wake-on-LAN', '⚡ Wake-on-LAN', '⚡ Wake-on-LAN', '⚡ 网络唤醒 (WoL)'],
    '📡 Локальные порты': ['📡 Local Ports', '📡 Lokale Ports', '📡 Puertos locales', '📡 本地端口'],
    'Ваши подсети:': ['Your subnets:', 'Ihre Subnetze:', 'Tus subredes:', '本地子网：'],
    'Подсеть (CIDR) или диапазон IP': ['Subnet (CIDR) or IP range', 'Subnetz (CIDR) oder IP-Bereich', 'Subred (CIDR) o rango IP', '子网 (CIDR) 或 IP 范围'],
    'Таймаут (мс)': ['Timeout (ms)', 'Timeout (ms)', 'Tiempo límite (ms)', '超时 (毫秒)'],
    '▶ Сканировать': ['▶ Scan', '▶ Scannen', '▶ Escanear', '▶ 开始扫描'],
    '⏹ Стоп': ['⏹ Stop', '⏹ Stopp', '⏹ Detener', '⏹ 停止'],
    'IP-адрес': ['IP Address', 'IP-Adresse', 'Dirección IP', 'IP 地址'],
    'Отклик': ['Latency', 'Antwortzeit', 'Latencia', '延迟'],
    'Имя хоста': ['Hostname', 'Hostname', 'Nombre de host', '主机名'],
    'MAC / Вендор': ['MAC / Vendor', 'MAC / Hersteller', 'MAC / Fabricante', 'MAC / 厂商'],
    'Действия': ['Actions', 'Aktionen', 'Acciones', '操作'],
    'Пресеты:': ['Presets:', 'Vorlagen:', 'Preajustes:', '常用预设：'],
    'Сетевое железо': ['Network gear', 'Netzwerkgeräte', 'Equipos de red', '网络设备'],
    'Серверы': ['Servers', 'Server', 'Servidores', '服务器'],
    'IP или хост': ['IP or host', 'IP oder Host', 'IP o host', 'IP 或主机'],
    'Порты (через запятую или диапазон)': ['Ports (comma-separated or range)', 'Ports (kommagetrennt oder Bereich)', 'Puertos (separados por comas o rango)', '端口（逗号分隔或范围）'],
    'Баннер': ['Banner', 'Banner', 'Banner', '抓取 Banner'],
    'Сервис': ['Service', 'Dienst', 'Servicio', '服务'],
    'Подключение': ['Connect', 'Verbinden', 'Conectar', '连接'],
    'MAC-адрес устройства': ['Device MAC Address', 'Geräte-MAC-Adresse', 'Dirección MAC del dispositivo', '设备 MAC 地址'],
    'Название (для сохранения)': ['Name (to save)', 'Name (zum Speichern)', 'Nombre (para guardar)', '设备名称（用于保存）'],
    'UDP-порт': ['UDP Port', 'UDP-Port', 'Puerto UDP', 'UDP 端口'],
    '⚡ Отправить Magic Packet': ['⚡ Send Magic Packet', '⚡ Magic Packet senden', '⚡ Enviar Magic Packet', '⚡ 发送魔术包 (WoL)'],
    '💾 Сохранить в список': ['💾 Save to List', '💾 In Liste speichern', '💾 Guardar en lista', '💾 保存到列表'],
    '⚡ Разбудить': ['⚡ Wake Up', '⚡ Aufwecken', '⚡ Despertar', '⚡ 唤醒'],
    'Только LISTEN': ['LISTEN only', 'Nur LISTEN', 'Solo LISTEN', '仅显示 LISTEN'],
    'Локальный порт': ['Local Port', 'Lokaler Port', 'Puerto local', '本地端口'],
    'Адрес': ['Address', 'Adresse', 'Dirección', '地址'],
    'Процесс': ['Process', 'Prozess', 'Proceso', '进程'],
    'Оболочка (обнаружены на этом ПК)': ['Shell (detected on this PC)', 'Shell (auf diesem PC erkannt)', 'Shell (detectadas en este PC)', '本地终端（已自动检测）'],
    'Оболочка (Local Shell)': ['Local Shell', 'Lokale Shell', 'Shell local', '本地终端 (Local Shell)'],
    'Стартовая папка (опционально)': ['Startup directory (optional)', 'Startverzeichnis (optional)', 'Carpeta inicial (opcional)', '启动目录（可选）'],
    'Стартовая папка (Startup directory)': ['Startup directory', 'Startverzeichnis', 'Carpeta inicial', '启动目录'],
    '⚡ Команды при старте (опционально, по одной на строку)': ['⚡ Startup commands (optional, one per line)', '⚡ Startbefehle (optional, einer pro Zeile)', '⚡ Comandos al iniciar (opcional, uno por línea)', '⚡ 启动自动执行命令（可选，每行一条）'],
    '⚡ Команды при старте (выполняются автоматически после входа, по одной на строку)': ['⚡ Startup commands (auto-run after login, one per line)', '⚡ Startbefehle (automatisch nach Login, einer pro Zeile)', '⚡ Comandos al iniciar (tras iniciar sesión, uno por línea)', '⚡ 登录后自动执行的命令（每行一条）'],
    'Сохранить это подключение в закладки': ['Save this connection to bookmarks', 'Diese Verbindung als Lesezeichen speichern', 'Guardar esta conexión en marcadores', '将此连接保存为书签'],
    'Новая закладка': ['New Bookmark', 'Neues Lesezeichen', 'Nuevo marcador', '新建书签'],
    '✨ <Кастомный макрос (только внутри закладки)>': ['✨ <Custom macro (bookmark-only)>', '✨ <Benutzerdefiniertes Makro (nur Lesezeichen)>', '✨ <Macro personalizada (solo en marcador)>', '✨ <自定义宏（仅限此书签）>'],
    '✎ Настроить шаги…': ['✎ Edit Steps…', '✎ Schritte bearbeiten…', '✎ Configurar pasos…', '✎ 编辑步骤…'],
    '✨ Кастомный макрос (шаги)…': ['✨ Custom Macro (steps)…', '✨ Eigenes Makro (Schritte)…', '✨ Macro personalizada (pasos)…', '✨ 自定义宏（步骤）…'],
    '＋ Команда (+Enter)': ['＋ Command (+Enter)', '＋ Befehl (+Enter)', '＋ Comando (+Enter)', '＋ 命令 (+回车)'],
    '＋ Ждать текст (Expect)': ['＋ Wait for Text (Expect)', '＋ Auf Text warten (Expect)', '＋ Esperar texto (Expect)', '＋ 等待文本 (Expect)'],
    '＋ Текст': ['＋ Text', '＋ Text', '＋ Texto', '＋ 文本'],
    '＋ Клавиша': ['＋ Key', '＋ Taste', '＋ Tecla', '＋ 按键'],
    '＋ Пауза': ['＋ Pause', '＋ Pause', '＋ Pausa', '＋ 延时'],
    '⏱ Авто-стоп сервера через': ['⏱ Auto-stop server after', '⏱ Server automatisch stoppen nach', '⏱ Detener servidor tras', '⏱ 自动停止服务器倒计时'],
    'сек (защита, чтобы не забыть выключить)': ['sec (safety timer)', 'Sek. (Sicherheitstimer)', 's (temporizador de seguridad)', '秒（安全定时，防止忘记关闭）'],
    '⛶ Полный экран': ['⛶ Fullscreen', '⛶ Vollbild', '⛶ Pantalla completa', '⛶ 全屏'],
    '⛶ Выйти (F11)': ['⛶ Exit (F11)', '⛶ Beenden (F11)', '⛶ Salir (F11)', '⛶ 退出全屏 (F11)'],
    '📌 Поверх окон': ['📌 Stay on top', '📌 Immer im Vordergrund', '📌 Siempre visible', '📌 窗口置顶'],
    '❐ Дублировать': ['❐ Duplicate', '❐ Duplizieren', '❐ Duplicar', '❐ 复制会话'],
    '💾 Сохранить': ['💾 Save', '💾 Speichern', '💾 Guardar', '💾 保存'],
    '▲ Скрыть панель': ['▲ Hide toolbar', '▲ Leiste ausblenden', '▲ Ocultar barra', '▲ 隐藏工具栏'],
    '▾ Панель': ['▾ Toolbar', '▾ Leiste', '▾ Barra', '▾ 工具栏'],
    '✎ Переименовать вкладку': ['✎ Rename tab', '✎ Tab umbenennen', '✎ Renombrar pestaña', '✎ 重命名标签页'],
    '📌 Закрепить вкладку': ['📌 Pin tab', '📌 Tab anheften', '📌 Fijar pestaña', '📌 固定标签页'],
    '📌 Открепить вкладку': ['📌 Unpin tab', '📌 Tab lösen', '📌 Desfijar pestaña', '📌 取消固定标签页'],
    '💾 Сохранить вывод терминала': ['💾 Save terminal output', '💾 Terminalausgabe speichern', '💾 Guardar salida del terminal', '💾 保存终端输出'],
    'A＋ Увеличить шрифт': ['A＋ Increase font size', 'A＋ Schrift vergrößern', 'A＋ Aumentar fuente', 'A＋ 增大字号'],
    'A− Уменьшить шрифт': ['A− Decrease font size', 'A− Schrift verkleinern', 'A− Reducir fuente', 'A− 减小字号'],
    'Закрыть все вкладки': ['Close all tabs', 'Alle Tabs schließen', 'Cerrar todas las pestañas', '关闭所有标签页'],
    'Переименовать вкладку': ['Rename tab', 'Tab umbenennen', 'Renombrar pestaña', '重命名标签页'],
    'Закрепить вкладку': ['Pin tab', 'Tab anheften', 'Fijar pestaña', '固定标签页'],
    'Открепить вкладку': ['Unpin tab', 'Tab lösen', 'Desfijar pestaña', '取消固定标签页'],
    'Дублировать вкладку': ['Duplicate tab', 'Tab duplizieren', 'Duplicar pestaña', '复制标签页'],
    'Открепить в отдельное окно': ['Detach to new window', 'In neues Fenster lösen', 'Separar en ventana nueva', '分离到新窗口'],
    'Полный экран': ['Fullscreen', 'Vollbild', 'Pantalla completa', '全屏'],
    'Сохранить вывод терминала': ['Save terminal output', 'Terminalausgabe speichern', 'Guardar salida del terminal', '保存终端输出'],
    'Увеличить шрифт': ['Increase font size', 'Schrift vergrößern', 'Aumentar fuente', '增大字号'],
    'Уменьшить шрифт': ['Decrease font size', 'Schrift verkleinern', 'Disminuir fuente', '减小字号'],
    'Закрыть вкладку': ['Close tab', 'Tab schließen', 'Cerrar pestaña', '关闭标签页'],
    '🔍 Поиск': ['🔍 Find', '🔍 Suchen', '🔍 Buscar', '🔍 查找'],
    'Заменить': ['Replace', 'Ersetzen', 'Reemplazar', '替换'],
    'Все': ['All', 'Alle', 'Todos', '全部'],
    '💾 Сохранить (Ctrl+S)': ['💾 Save (Ctrl+S)', '💾 Speichern (Ctrl+S)', '💾 Guardar (Ctrl+S)', '💾 保存 (Ctrl+S)'],
    '💾 Сохранить и закрыть': ['💾 Save & Close', '💾 Speichern & Schließen', '💾 Guardar y cerrar', '💾 保存并关闭'],
    'Несохранённые изменения': ['Unsaved Changes', 'Ungespeicherte Änderungen', 'Cambios sin guardar', '未保存的更改'],
    'Закрыть без сохранения': ['Close Without Saving', 'Ohne Speichern schließen', 'Cerrar sin guardar', '不保存直接关闭'],
    '📊 Монитор': ['📊 Monitor', '📊 Monitor', '📊 Monitor', '📊 监控'],
    '⚠ Осторожная вставка (предупреждение о нескольких строках)': ['⚠ Multi-line Paste Warning', '⚠ Warnung bei mehrzeiligem Einfügen', '⚠ Aviso al pegar varias líneas', '⚠ 多行粘贴安全警告'],
    '🔄 Авто-реконнект при обрыве связи': ['🔄 Auto-Reconnect on Disconnect', '🔄 Auto-Reconnect bei Abbruch', '🔄 Reconexión automática', '🔄 断线自动重连'],
    '📥 Импорт сессий из PuTTY, MobaXterm, OpenSSH и SecureCRT': ['📥 Import sessions from PuTTY, MobaXterm, OpenSSH & SecureCRT', '📥 Sitzungen importieren (PuTTY, MobaXterm, OpenSSH, SecureCRT)', '📥 Importar sesiones de PuTTY, MobaXterm, OpenSSH y SecureCRT', '📥 一键导入 PuTTY / MobaXterm / OpenSSH / SecureCRT 会话'],
    '🔄 Проверить обновления': ['🔄 Check for Updates', '🔄 Nach Updates suchen', '🔄 Buscar actualizaciones', '🔄 检查更新'],
    'Проверять при запуске': ['Check on startup', 'Beim Start prüfen', 'Comprobar al iniciar', '启动时自动检查'],
    'Скругление углов окна (Windows 11)': ['Rounded Window Corners (Windows 11)', 'Abgerundete Fensterecken (Windows 11)', 'Esquinas redondeadas (Windows 11)', '窗口圆角（Windows 11）'],
    'Восстанавливать открытые вкладки при запуске': ['Restore open tabs on startup', 'Offene Tabs beim Start wiederherstellen', 'Restaurar pestañas al iniciar', '启动时恢复上次打开的标签页'],
    'Безопасный режим GPU (без аппаратного ускорения)': ['GPU Safe Mode (disable hardware acceleration)', 'GPU-Sicherheitsmodus', 'Modo seguro de GPU', 'GPU 安全模式（禁用硬件加速）'],
    'Автоматический Keep-Alive (анти-разрыв сессий)': ['Automatic Keep-Alive (anti-disconnect)', 'Automatisches Keep-Alive', 'Keep-Alive automático', '自动保活 Keep-Alive（防断线）'],
    'Интервал Keep-Alive': ['Keep-Alive Interval', 'Keep-Alive-Intervall', 'Intervalo Keep-Alive', 'Keep-Alive 间隔'],
    'Папка хранения логов': ['Logs Directory', 'Log-Verzeichnis', 'Carpeta de logs', '日志存储目录'],
    '📁 Выбрать…': ['📁 Browse…', '📁 Wählen…', '📁 Elegir…', '📁 选择…'],
    '🔍 Поиск и просмотр логов': ['🔍 Search & View Logs', '🔍 Logs suchen & ansehen', '🔍 Buscar y ver logs', '🔍 搜索并查看日志'],
    '🗑 Удалить все': ['🗑 Delete All', '🗑 Alle löschen', '🗑 Borrar todo', '🗑 全部删除'],
    '🔍 Поиск и просмотр логов сессий': ['🔍 Session Log Search & Viewer', '🔍 Sitzungslog-Suche & Viewer', '🔍 Búsqueda y visor de logs', '🔍 会话日志搜索与查看器'],
    '🎨 Подсветка': ['🎨 Highlight', '🎨 Hervorheben', '🎨 Resaltar', '🎨 语法高亮'],
    '↩ Перенос': ['↩ Wrap', '↩ Umbruch', '↩ Ajuste', '↩ 自动换行'],
    '📋 Копировать': ['📋 Copy', '📋 Kopieren', '📋 Copiar', '📋 复制'],
    '🔎 Найти': ['🔎 Search', '🔎 Suchen', '🔎 Buscar', '🔎 搜索'],
    'Настроить правила подсветки…': ['Configure Highlight Rules…', 'Hervorhebungsregeln konfigurieren…', 'Configurar reglas de resaltado…', '配置语法高亮规则…'],
    '🎨 Правила подсветки вывода терминала': ['🎨 Terminal Syntax Highlight Rules', '🎨 Terminal-Syntaxhervorhebung', '🎨 Reglas de resaltado del terminal', '🎨 终端输出高亮规则'],
    '✓ Сохранить правила': ['✓ Save Rules', '✓ Regeln speichern', '✓ Guardar reglas', '✓ 保存规则'],
    'Это действие нельзя отменить.': ['This action cannot be undone.', 'Diese Aktion kann nicht rückgängig gemacht werden.', 'Esta acción no se puede deshacer.', '此操作无法撤销。'],
    'Управление профилями рабочего пространства': ['Workspace Profile Manager', 'Arbeitsbereich-Profile verwalten', 'Gestionar perfiles de trabajo', '工作区配置管理'],
    'Мастер-пароль (AES-256)': ['Master Password (AES-256)', 'Master-Passwort (AES-256)', 'Contraseña maestra (AES-256)', '主密码 (AES-256)'],
    'Экспорт / Импорт данных': ['Export / Import Data', 'Daten exportieren / importieren', 'Exportar / Importar datos', '导入 / 导出数据'],
    'Сбросить только настройки': ['Reset Settings Only', 'Nur Einstellungen zurücksetzen', 'Restablecer solo ajustes', '仅重置设置'],
    'Полный заводской сброс': ['Full Factory Reset', 'Auf Werkseinstellungen zurücksetzen', 'Restablecimiento de fábrica', '恢复出厂设置'],
    'Выйти (F11)': ['Exit (F11)', 'Beenden (F11)', 'Salir (F11)', '退出全屏 (F11)'],
    'Поверх окон': ['Stay on top', 'Immer im Vordergrund', 'Siempre visible', '窗口置顶'],
    'Поверх всех окон (Stay on top)': ['Stay on top', 'Immer im Vordergrund', 'Siempre visible', '窗口置顶'],
    'Полный экран (F11)': ['Fullscreen (F11)', 'Vollbild (F11)', 'Pantalla completa (F11)', '全屏 (F11)'],
    '📊 Мониторинг SSH-сервера': ['📊 SSH Server Monitor', '📊 SSH-Server-Monitor', '📊 Monitor de servidor SSH', '📊 SSH 服务器监控'],
    '↺ Восстановить встроенные': ['↺ Restore Built-in', '↺ Standard wiederherstellen', '↺ Restaurar integrados', '↺ 恢复内置配置'],
    'Подпись в поле': ['Field Label', 'Feldbeschriftung', 'Etiqueta', '字段标签'],
    'Имя {ключа}': ['{key} Name', '{key}-Name', 'Nombre {clave}', '{变量名}'],
    'Раздел.': ['Sep.', 'Trenn.', 'Sep.', '分隔符'],
    'Ширина': ['Width', 'Breite', 'Ancho', '宽度'],
    'По умолч.': ['Default', 'Standard', 'Predet.', '默认值'],
    'Перетащите, чтобы изменить порядок': ['Drag to reorder', 'Ziehen zum Sortieren', 'Arrastra para reordenar', '拖动以调整顺序'],
    'Только для': ['Only for', 'Nur für', 'Solo para', '仅适用于'],
    '(подстановка логина в mstsc)': ['(auto-fill username in mstsc)', '(Benutzername in mstsc)', '(usuario en mstsc)', '（在 mstsc 中自动填充用户名）'],
    'RDP (логин)': ['RDP (username)', 'RDP (Benutzer)', 'RDP (usuario)', 'RDP（用户名）'],
    '(Telnet, SSH, RDP)': ['(Telnet, SSH, RDP)', '(Telnet, SSH, RDP)', '(Telnet, SSH, RDP)', '(Telnet, SSH, RDP)']
  };

  function translatePhrase(str, lang) {
    if (!str || lang === 'ru') return str;
    const langIdx = lang === 'en' ? 0 : lang === 'de' ? 1 : lang === 'es' ? 2 : lang === 'zh' ? 3 : -1;
    if (langIdx < 0) return str;
    const trimmed = str.trim();
    if (!trimmed) return str;
    const hit = UI_PHRASES[trimmed];
    if (hit && hit[langIdx]) {
      return str.replace(trimmed, hit[langIdx]);
    }
    return str;
  }

  function translateSubtree(rootEl, forceLang) {
    const lang = forceLang || currentLang;
    if (!rootEl || lang === 'ru') return;
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent || parent.tagName === 'SCRIPT' || parent.tagName === 'STYLE' || parent.tagName === 'CODE' || parent.tagName === 'TEXTAREA') continue;
      const orig = node.nodeValue;
      const tr = translatePhrase(orig, lang);
      if (tr !== orig) node.nodeValue = tr;
    }
    rootEl.querySelectorAll('[title]').forEach(el => {
      const v = el.getAttribute('title');
      const tr = translatePhrase(v, lang);
      if (tr !== v) el.setAttribute('title', tr);
    });
    rootEl.querySelectorAll('[placeholder]').forEach(el => {
      const v = el.getAttribute('placeholder');
      const tr = translatePhrase(v, lang);
      if (tr !== v) el.setAttribute('placeholder', tr);
    });
  }

  function applyToDom(lang) {
    currentLang = DICT[lang] ? lang : 'ru';
    document.documentElement.lang = currentLang;

    // Titlebar
    setText('#qc-proto-mode option[value="Ask"]', t('qcAsk'));
    const qcLbl = document.getElementById('qc-proto-label');
    if (qcLbl && (qcLbl.textContent === 'Спросить' || qcLbl.textContent === 'Ask' || qcLbl.textContent === 'Fragen' || qcLbl.textContent === 'Preguntar' || qcLbl.textContent === '询问')) {
      qcLbl.textContent = t('qcAsk');
    }
    setAttr('#qc-input', 'placeholder', t('qcPlaceholder'));
    setText('#qc-go-btn span', t('qcGo'));
    setText('#btn-new-conn span', t('newConn'));
    setText('#btn-broadcast span', t('broadcast'));
    setAttr('#btn-toggle-sidebar', 'title', t('tipToggleSidebar'));
    setAttr('#btn-split-h', 'title', t('tipSplitH'));
    setAttr('#btn-split-v', 'title', t('tipSplitV'));
    setAttr('#btn-split-grid', 'title', t('tipSplitGrid'));
    setAttr('#btn-broadcast', 'title', t('tipBroadcast'));
    setAttr('#btn-open-settings', 'title', t('tipSettings'));
    setAttr('#win-min', 'title', t('tipMin'));
    setAttr('#win-max', 'title', t('tipMax'));
    setAttr('#win-close', 'title', t('tipClose'));

    // Sidebar nav tabs
    setText('.seg-btn[data-panel="bookmarks"] .seg-lbl', t('navBookmarks'));
    setText('.seg-btn[data-panel="subnets"] .seg-lbl', t('navSubnets'));
    setText('.seg-btn[data-panel="macros"] .seg-lbl', t('navMacros'));
    setText('.seg-btn[data-panel="sftp"] .seg-lbl', t('navSftp'));
    setText('.seg-btn[data-panel="themes"] .seg-lbl', t('navThemes'));
    setAttr('#btn-flip-sidebar', 'title', t('tipFlipSidebar'));

    // Bookmarks
    setAttr('#search-bookmarks', 'placeholder', t('searchBookmarks'));
    setText('#btn-add-bookmark', t('btnAddBookmark'));
    setText('#btn-add-bm-group', t('btnGroup'));
    setText('#btn-quick-local', t('btnShell'));

    // Subnets
    setText('#btn-add-subnet', t('btnAddSubnet'));
    setText('.subnet-tester > div:first-child', t('subnetTesterTitle'));
    setAttr('#tester-ip', 'placeholder', t('subnetTesterPlaceholder'));
    const testerRes = document.getElementById('tester-result');
    if (testerRes && !document.getElementById('tester-ip')?.value?.trim()) {
      testerRes.textContent = t('subnetTesterHint');
    }

    // Macros
    setAttr('#search-macros', 'placeholder', t('searchMacros'));
    setText('#btn-add-macro', t('btnAddMacro'));
    setText('#btn-add-macro-folder', t('btnGroup'));
    setText('#btn-record-macro', t('btnRecord'));
    const mBroadLbl = document.getElementById('chk-macro-broadcast')?.parentElement;
    if (mBroadLbl) {
      const cb = document.getElementById('chk-macro-broadcast');
      mBroadLbl.textContent = '';
      mBroadLbl.appendChild(cb);
      mBroadLbl.appendChild(document.createTextNode(' ' + t('macroBroadcast')));
    }
    const mHint = document.querySelector('#panel-macros > div:last-child');
    if (mHint) mHint.innerHTML = t('macroHintHtml');

    // SFTP
    const sftpHead = document.getElementById('sftp-header-title');
    if (sftpHead && !sftpHead.textContent.includes('(')) sftpHead.textContent = t('sftpTitle');
    const sftpBadge = document.getElementById('sftp-mode-badge');
    if (sftpBadge && sftpBadge.classList.contains('muted')) sftpBadge.textContent = t('sftpDisconnected');
    const sftpFollow = document.getElementById('sftp-follow-terminal')?.parentElement;
    if (sftpFollow) {
      const cb = document.getElementById('sftp-follow-terminal');
      sftpFollow.textContent = '';
      sftpFollow.appendChild(cb);
      sftpFollow.appendChild(document.createTextNode(' ' + t('sftpFollow')));
    }

    // Themes panel
    setText('#panel-themes .sidebar-toolbar > div:first-child > div > div:first-child', t('themesTitle'));
    setText('#panel-themes .sidebar-toolbar > div:first-child > div > div:last-child', t('themesSub'));
    setText('#btn-create-theme', t('btnCreateTheme'));
    setText('label[for="themes-term-override"]', t('termContrastLabel'));
    setText('#themes-term-override option[value="theme"]', t('termSurfaceTheme'));
    setText('#themes-term-override option[value="black"]', t('termSurfaceBlack'));
    setText('#themes-term-override option[value="graphite"]', t('termSurfaceGraphite'));
    setText('#themes-term-override option[value="navy"]', t('termSurfaceNavy'));
    setText('#themes-term-override option[value="paper"]', t('termSurfacePaper'));
    setText('#themes-term-override option[value="custom"]', t('termSurfaceCustom'));
    setText('#custom-themes-section .section-label', t('myThemes'));
    setText('#builtin-themes-label', t('builtinThemes'));
    setText('#btn-open-settings-side', t('btnOpenAllSettings'));

    // Monitor cards
    const chartHeads = document.querySelectorAll('.monitor-drawer .chart-card-head > span:first-child');
    if (chartHeads[0]) chartHeads[0].textContent = t('monCpu');
    if (chartHeads[1]) chartHeads[1].textContent = t('monRam');
    if (chartHeads[2]) chartHeads[2].textContent = t('monNet');

    // Statusbar & Fullscreen bar
    setText('.statusbar .status-group:last-child span[style*="success"]', t('portableMode'));
    setText('#btn-help-status', t('helpBtn'));
    setText('#btn-about-status', t('aboutBtn'));
    translateSubtree(document.getElementById('fs-topbar'), currentLang);
    translateSubtree(document.getElementById('status-monitor-btn'), currentLang);
    setAttr('#btn-topmost', 'title', translatePhrase('Поверх всех окон (Stay on top)', currentLang));
    setAttr('#btn-fullscreen', 'title', translatePhrase('Полный экран (F11)', currentLang));

    // Popups & Lock screen
    setAttr('#macro-popup-search', 'placeholder', t('macroPopupPlaceholder'));
    setAttr('#cmd-palette-input', 'placeholder', t('cmdPalettePlaceholder'));
    setText('#lock-screen h2', t('lockTitle'));
    setText('#lock-screen p', t('lockDesc'));
    setAttr('#unlock-input', 'placeholder', t('lockPlaceholder'));
    setText('#btn-unlock', t('lockUnlock'));
  }

  return {
    LANGUAGES,
    getLang,
    t,
    translatePhrase,
    translateSubtree,
    applyToDom
  };
})();
