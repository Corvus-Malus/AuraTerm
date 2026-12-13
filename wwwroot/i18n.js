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

  function applyToDom(lang) {
    currentLang = DICT[lang] ? lang : 'ru';
    document.documentElement.lang = currentLang;

    // Titlebar
    setText('#qc-proto-mode option[value="Ask"]', t('qcAsk'));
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

    // Statusbar
    setText('.statusbar .status-group:last-child span[style*="success"]', t('portableMode'));
    setText('#btn-help-status', t('helpBtn'));
    setText('#btn-about-status', t('aboutBtn'));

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
    applyToDom
  };
})();
