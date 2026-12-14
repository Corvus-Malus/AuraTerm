// AuraTerm Frontend Controller — xterm.js reflow engine, multi-pane split tree,
// Quick Connect bar, Bookmarks, Subnet rules, Macro recorder & Ctrl+Space popup
(() => {
  const pendingRpc = new Map();
  let rpcCounter = 1;

  function rpc(action, payload = {}) {
    return new Promise((resolve, reject) => {
      if (!window.chrome || !window.chrome.webview) {
        reject(new Error('WebView2 bridge недоступен'));
        return;
      }
      const reqId = String(rpcCounter++);
      pendingRpc.set(reqId, { resolve, reject });
      window.chrome.webview.postMessage({ action, reqId, payload });
    });
  }

  function fire(action, payload = {}) {
    if (window.chrome && window.chrome.webview) {
      window.chrome.webview.postMessage({ action, payload });
    }
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ==================== APP STATE ====================
  const state = {
    settings: {
      themeId: 'apple-termius-dark',
      fontFamily: "'Cascadia Mono', Consolas, monospace",
      fontSize: 14,
      terminalFontWeight: '400',
      terminalItalic: false,
      letterSpacing: 0,
      lineHeight: 1.25,
      roundedWindowCorners: true,
      cursorStyle: 'bar',
      cursorBlink: true,
      scrollback: 10000,
      quickConnectMode: 'Ask',
      defaultShell: 'powershell.exe',
      rightClickPaste: true,
      masterPasswordEnabled: false
    },
    bookmarks: [],
    subnetRules: [],
    macros: [],
    tunnels: [],
    tunnelStatuses: {},
    recentHosts: [],
    serialPorts: [],
    availableShells: [],
    dataDirectory: '',
    tabs: [],           // { id, title, tree: SplitNode, activeSessionId, broadcast: false, maximizedSessionId: null }
    activeTabId: null,
    sessions: new Map(), // sessionId -> { id, req, title, protocol, status, statusMsg, authSource, authRuleName, term, fitAddon, searchAddon, wrapperEl, hostEl, resizeObserver, lastCols, lastRows }
    recording: null      // { steps: [], lastTs: number }
  };

  let currentTheme = window.AURATERM_THEMES[0];

  const appApi = {
    state,
    rpc,
    applyState,
    refreshState,
    openConnection,
    renderMacros,
    renderThemes,
    getAllThemes,
    applyTheme,
    applyThemeObject,
    saveSettingsDebounced,
    DEFAULT_HOTKEYS: null,
    getHotkeyBinding: null,
    formatHotkeyDisplay: null,
    eventToPhysicalCombo: null,
    getProfiles: null,
    getActiveProfileId: null,
    matchesActiveProfile: null,
    renderProfileBar: null,
    switchProfile: null,
    applyAllSettings: () => {
      applyTheme(state.settings.themeId);
      compileHighlightRules();
      renderProfileBar();
      renderBookmarks();
      renderSubnets();
      renderMacros();
      window.AuraSftpMonitor?.refreshMonitoringSettings();
    },
    setGlobalAutoScroll: val => {
      state.sessions.forEach(s => {
        s.autoScroll = val;
        const b = s.wrapperEl.querySelector('[data-act="autoscroll"]');
        if (b) b.classList.toggle('active', s.autoScroll);
        if (s.autoScroll) s.term.scrollToBottom();
      });
    },
    toast
  };

  // ==================== TOASTS ====================
  function toast(msg, type = 'info') {
    const box = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  // ==================== THEMING ====================
  function getAllThemes() {
    const custom = Array.isArray(state.settings.customThemes) ? state.settings.customThemes : [];
    return [...window.AURATERM_THEMES, ...custom];
  }

  const TERM_SURFACE_PRESETS = {
    black: {
      background: '#08090C', foreground: '#ECEFF4', cursor: '#4F8CFF', cursorAccent: '#08090C',
      selectionBackground: 'rgba(79,140,255,0.32)',
      black: '#1E222B', red: '#FF6B6B', green: '#34C77B', yellow: '#F2C94C',
      blue: '#5C9DFF', magenta: '#C678DD', cyan: '#56D4DD', white: '#E2E8F0',
      brightBlack: '#64748B', brightRed: '#FF8787', brightGreen: '#5CE09B', brightYellow: '#FFE066',
      brightBlue: '#7EB4FF', brightMagenta: '#D99BFF', brightCyan: '#7AE8F0', brightWhite: '#FFFFFF'
    },
    graphite: {
      background: '#111318', foreground: '#ECEFF4', cursor: '#4F8CFF', cursorAccent: '#111318',
      selectionBackground: 'rgba(79,140,255,0.30)',
      black: '#1E222B', red: '#F06464', green: '#34C77B', yellow: '#E8B949',
      blue: '#4F8CFF', magenta: '#B47CFF', cyan: '#5AC8FA', white: '#DCE3F0',
      brightBlack: '#6E778A', brightRed: '#FF8585', brightGreen: '#5CE09B', brightYellow: '#FFD666',
      brightBlue: '#7EB0FF', brightMagenta: '#CCA3FF', brightCyan: '#85DCFF', brightWhite: '#FFFFFF'
    },
    navy: {
      background: '#071929', foreground: '#E6F1FF', cursor: '#38BDF8', cursorAccent: '#071929',
      selectionBackground: 'rgba(56,189,248,0.30)',
      black: '#0D253D', red: '#FF6B6B', green: '#34D399', yellow: '#FBBF24',
      blue: '#60A5FA', magenta: '#C084FC', cyan: '#38BDF8', white: '#E6F1FF',
      brightBlack: '#64748B', brightRed: '#FCA5A5', brightGreen: '#6EE7B7', brightYellow: '#FDE68A',
      brightBlue: '#93C5FD', brightMagenta: '#D8B4FE', brightCyan: '#7DD3FC', brightWhite: '#FFFFFF'
    },
    paper: {
      background: '#F9FAFC', foreground: '#1A202C', cursor: '#2563EB', cursorAccent: '#F9FAFC',
      selectionBackground: 'rgba(37,99,235,0.20)',
      black: '#1A202C', red: '#DC2626', green: '#059669', yellow: '#B45309',
      blue: '#2563EB', magenta: '#7C3AED', cyan: '#0284C7', white: '#E2E8F0',
      brightBlack: '#64748B', brightRed: '#EF4444', brightGreen: '#10B981', brightYellow: '#D97706',
      brightBlue: '#3B82F6', brightMagenta: '#8B5CF6', brightCyan: '#0EA5E9', brightWhite: '#0F172A'
    }
  };

  function resolveTerminalTheme(baseTheme) {
    const ov = (state.settings.terminalSurfaceOverride || 'theme').trim();
    if (!ov || ov === 'theme') return { ...baseTheme.term };
    if (TERM_SURFACE_PRESETS[ov]) {
      return { ...TERM_SURFACE_PRESETS[ov], cursor: baseTheme.ui?.accent || TERM_SURFACE_PRESETS[ov].cursor };
    }
    if (/^#[0-9a-fA-F]{6}$/.test(ov)) {
      const r = parseInt(ov.slice(1, 3), 16);
      const g = parseInt(ov.slice(3, 5), 16);
      const b = parseInt(ov.slice(5, 7), 16);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const basePreset = lum > 150 ? TERM_SURFACE_PRESETS.paper : TERM_SURFACE_PRESETS.black;
      return { ...basePreset, background: ov, cursorAccent: ov, cursor: baseTheme.ui?.accent || basePreset.cursor };
    }
    return { ...baseTheme.term };
  }

  function applyThemeObject(theme) {
    if (!theme || !theme.ui || !theme.term) return;
    currentTheme = theme;
    const resolvedTerm = resolveTerminalTheme(theme);
    const r = document.documentElement.style;
    r.setProperty('--bg', theme.ui.bg);
    r.setProperty('--surface', theme.ui.surface);
    r.setProperty('--surface2', theme.ui.surface2);
    r.setProperty('--surface-hover', theme.ui.surfaceHover);
    r.setProperty('--border', theme.ui.border);
    r.setProperty('--text', theme.ui.text);
    r.setProperty('--text-muted', theme.ui.textMuted);
    r.setProperty('--accent', theme.ui.accent);
    r.setProperty('--accent-soft', theme.ui.accentSoft);
    // Automatic WCAG contrast text on bright accent buttons (Cyberpunk yellow, Neon cyan, Matrix green, etc.)
    const accHex = (theme.ui.accent || '').replace('#', '');
    let accText = '#ffffff';
    if (/^[0-9a-fA-F]{6}$/.test(accHex)) {
      const ar = parseInt(accHex.slice(0, 2), 16);
      const ag = parseInt(accHex.slice(2, 4), 16);
      const ab = parseInt(accHex.slice(4, 6), 16);
      const lum = 0.299 * ar + 0.587 * ag + 0.114 * ab;
      if (lum > 152) accText = '#0B0D14';
    }
    r.setProperty('--accent-text', accText);
    r.setProperty('--success', theme.ui.success);
    r.setProperty('--warning', theme.ui.warning);
    r.setProperty('--danger', theme.ui.danger);
    r.setProperty('--term-bg', resolvedTerm.background);
    applyUiAppearance();

    // Live-update all open xterm instances
    let fw = state.settings.terminalFontWeight;
    try { if (!fw) fw = localStorage.getItem('auraterm_term_font_weight') || '400'; } catch { fw = fw || '400'; }
    let ls = state.settings.letterSpacing;
    try {
      if (ls === undefined || ls === null) {
        const lsVal = localStorage.getItem('auraterm_term_letter_spacing');
        ls = lsVal !== null ? parseFloat(lsVal) : 0;
      }
    } catch { ls = 0; }
    let isItalic = state.settings.terminalItalic;
    try {
      if (isItalic === undefined) {
        const itVal = localStorage.getItem('auraterm_term_italic');
        isItalic = itVal === '1';
      }
    } catch { isItalic = false; }
    const appRoot = document.getElementById('app');
    if (appRoot) appRoot.classList.toggle('term-italic', !!isItalic);

    const fwBold = (fw === '700' || fw === 'bold') ? '800' : '700';
    state.sessions.forEach(s => {
      s.term.options.theme = { ...resolvedTerm };
      s.term.options.fontFamily = state.settings.fontFamily;
      s.term.options.fontSize = state.settings.fontSize;
      s.term.options.fontWeight = fw;
      s.term.options.fontWeightBold = fwBold;
      s.term.options.lineHeight = state.settings.lineHeight || 1.25;
      s.term.options.letterSpacing = Number.isFinite(Number(ls)) ? Number(ls) : 0;
      s.term.options.cursorStyle = state.settings.cursorStyle || 'bar';
      s.term.options.cursorBlink = !!state.settings.cursorBlink;
      fitSession(s.id, true);
    });
  }

  function applyTheme(themeId) {
    const all = getAllThemes();
    const theme = all.find(t => t.id === themeId) || window.AURATERM_THEMES[0];
    try { localStorage.setItem('auraterm_last_theme', theme.id); } catch {}
    applyThemeObject(theme);
  }

  let tooltipObserver = null;
  function stripTooltipsIn(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.hasAttribute('title')) {
      root.setAttribute('data-aura-title', root.getAttribute('title'));
      root.removeAttribute('title');
    }
    root.querySelectorAll('[title]').forEach(el => {
      el.setAttribute('data-aura-title', el.getAttribute('title'));
      el.removeAttribute('title');
    });
  }
  function applyTooltipsSetting(enabled) {
    if (enabled) {
      if (tooltipObserver) { tooltipObserver.disconnect(); tooltipObserver = null; }
      document.querySelectorAll('[data-aura-title]').forEach(el => {
        el.setAttribute('title', el.getAttribute('data-aura-title'));
        el.removeAttribute('data-aura-title');
      });
    } else {
      stripTooltipsIn(document.body);
      if (!tooltipObserver) {
        tooltipObserver = new MutationObserver(muts => {
          for (const m of muts) {
            if (m.type === 'attributes' && m.attributeName === 'title' && m.target.hasAttribute('title')) {
              m.target.setAttribute('data-aura-title', m.target.getAttribute('title'));
              m.target.removeAttribute('title');
            } else if (m.type === 'childList') {
              m.addedNodes.forEach(n => { if (n.nodeType === 1) stripTooltipsIn(n); });
            }
          }
        });
        tooltipObserver.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['title'] });
      }
    }
  }

  function applyUiAppearance() {
    const r = document.documentElement.style;
    const scale = parseFloat(state.settings.uiScale) || 1.0;
    const uiFontSize = parseInt(state.settings.uiFontSize, 10) || 13;
    const uiFontFamily = state.settings.uiFontFamily || "'Segoe UI Variable', 'Segoe UI', -apple-system, sans-serif";
    r.setProperty('--ui-scale', String(scale));
    r.setProperty('--ui-font-size', uiFontSize + 'px');
    r.setProperty('--font-ui', uiFontFamily);

    const body = document.getElementById('main-body');
    if (body) {
      body.classList.toggle('sidebar-right', state.settings.sidebarPosition === 'right');
    }
    const sb = document.getElementById('sidebar');
    if (sb) {
      sb.classList.toggle('tabs-rail', state.settings.sidebarTabsMode === 'rail');
      sb.classList.toggle('tabs-vtabs', state.settings.sidebarTabsMode === 'vtabs');
      sb.classList.toggle('tabs-icons', state.settings.sidebarTabsMode === 'icons');
      sb.classList.toggle('tabs-top-icons', state.settings.sidebarTabsMode === 'top-icons');
    }
    const tb = document.getElementById('titlebar');
    if (tb) {
      let tbIconsOnly = !!state.settings.titlebarIconsOnly;
      try {
        const lsTb = localStorage.getItem('auraterm_titlebar_icons_only');
        if (state.settings.titlebarIconsOnly === undefined && lsTb !== null) {
          tbIconsOnly = lsTb === '1';
          state.settings.titlebarIconsOnly = tbIconsOnly;
        }
      } catch {}
      tb.classList.toggle('tb-icons-only', tbIconsOnly);
    }
    const appEl = document.getElementById('app');
    if (appEl) {
      appEl.classList.toggle('compact-mode', !!state.settings.compactMode);
      let animMode = state.settings.uiAnimations;
      try {
        const lsAnim = localStorage.getItem('auraterm_ui_animations');
        if (!animMode && lsAnim) {
          animMode = lsAnim;
          state.settings.uiAnimations = animMode;
        }
      } catch {}
      animMode = (animMode === 'subtle' || animMode === 'none') ? animMode : 'full';
      appEl.classList.toggle('anim-subtle', animMode === 'subtle');
      appEl.classList.toggle('anim-none', animMode === 'none');
      document.body.classList.toggle('anim-none', animMode === 'none');

      let pulseDot = state.settings.pulseActiveTabDot !== false;
      try {
        const lsPulse = localStorage.getItem('auraterm_pulse_active_dot');
        if (state.settings.pulseActiveTabDot === undefined && lsPulse !== null) {
          pulseDot = lsPulse === '1';
          state.settings.pulseActiveTabDot = pulseDot;
        }
      } catch {}
      appEl.classList.toggle('pulse-active-dot', pulseDot);

      let tabAccent = !!state.settings.activeTabAccent;
      try {
        const lsTabAcc = localStorage.getItem('auraterm_active_tab_accent');
        if (state.settings.activeTabAccent === undefined && lsTabAcc !== null) {
          tabAccent = lsTabAcc === '1';
          state.settings.activeTabAccent = tabAccent;
        }
      } catch {}
      appEl.classList.toggle('tab-accent-active', tabAccent);

      let showTips = state.settings.showTooltips !== false;
      try {
        const lsTips = localStorage.getItem('auraterm_show_tooltips');
        if (state.settings.showTooltips === undefined && lsTips !== null) {
          showTips = lsTips !== '0';
          state.settings.showTooltips = showTips;
        }
      } catch {}
      applyTooltipsSetting(showTips);
    }
    const cmpBtn = document.getElementById('btn-compact-toggle');
    if (cmpBtn) {
      const tr = (k, fb) => window.AuraI18n ? window.AuraI18n.t(k, fb) : fb;
      cmpBtn.classList.toggle('active', !!state.settings.compactMode);
      cmpBtn.textContent = state.settings.compactMode ? tr('compactOn', '⊞ Компакт: Вкл') : tr('compactOff', '⊟ Компакт');
    }
    window.AuraI18n?.applyToDom(state.settings.language || 'ru');
    requestAnimationFrame(() => updateAdaptiveLayout());
    applySidebarTabOrder();
    if (tb) {
      tb.classList.toggle('compact', (window.innerWidth / scale) < 1160);
    }
    setTimeout(fitAllVisible, 40);
  }

  // Adaptive layout: auto-switches sidebar top tabs to icons before text truncates,
  // and progressively hides titlebar button labels so IP address bar + Variables bar never crush.
  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');

  function updateAdaptiveLayout() {
    // 1. Sidebar top nav auto-icons fallback
    const sb = document.getElementById('sidebar');
    const segNav = sb?.querySelector('.seg-nav');
    if (sb && segNav) {
      const mode = state.settings.sidebarTabsMode || 'top';
      if (mode !== 'top') {
        sb.classList.remove('auto-icons');
      } else {
        const uiFontSize = parseInt(state.settings.uiFontSize, 10) || 13;
        const uiFontFamily = state.settings.uiFontFamily || 'Segoe UI, sans-serif';
        const btnFontPx = Math.round(uiFontSize * (state.settings.compactMode ? 0.78 : 0.82) * 10) / 10;
        let maxLblW = 58;
        if (measureCtx) {
          measureCtx.font = `600 ${btnFontPx}px ${uiFontFamily}`;
          const labels = Array.from(segNav.querySelectorAll('.seg-lbl')).map(el => el.textContent.trim());
          maxLblW = labels.reduce((mx, txt) => Math.max(mx, measureCtx.measureText(txt).width), 40);
        }
        const neededNavW = Math.ceil(5 * (maxLblW + 13) + 26);
        const curW = segNav.clientWidth;
        if (curW > 0) {
          const isAuto = sb.classList.contains('auto-icons');
          if (!isAuto && curW < neededNavW) sb.classList.add('auto-icons');
          else if (isAuto && curW >= neededNavW + 12) sb.classList.remove('auto-icons');
        }
      }
    }

    // 2. Titlebar progressive compaction when window narrows or Variables bar expands
    const tb = document.getElementById('titlebar');
    if (tb) {
      const varBar = document.getElementById('exp-onu-bar');
      const varW = (varBar && varBar.style.display !== 'none') ? varBar.offsetWidth : 0;
      const scale = parseFloat(state.settings.uiScale) || 1.0;
      const effectiveW = tb.clientWidth;
      const avail = effectiveW - varW;
      const t1 = Math.round((state.settings.compactMode ? 900 : 1040) * Math.max(1, scale));
      const t2 = Math.round((state.settings.compactMode ? 700 : 810) * Math.max(1, scale));
      const wantT1 = avail < t1;
      const wantT2 = avail < t2;
      tb.classList.toggle('tb-tight-1', wantT1);
      tb.classList.toggle('tb-tight-2', wantT2);
      // Safety net at high UI scales / large UI fonts: if anything would still overflow titlebar, collapse labels immediately
      if (!wantT1 && tb.scrollWidth > tb.clientWidth + 2) tb.classList.add('tb-tight-1');
      if (!wantT2 && tb.scrollWidth > tb.clientWidth + 2) tb.classList.add('tb-tight-2');
    }
  }

  window.AuraUpdateAdaptiveLayout = updateAdaptiveLayout;

  function applySidebarTabOrder() {
    const nav = document.querySelector('.seg-nav');
    if (!nav) return;
    let order = state.settings.sidebarTabOrder;
    if (!Array.isArray(order) || order.length < 2) {
      try { order = JSON.parse(localStorage.getItem('auraterm_seg_order') || 'null'); } catch {}
    }
    if (!Array.isArray(order) || !order.length) return;
    const map = new Map();
    nav.querySelectorAll('.seg-btn').forEach(b => map.set(b.dataset.panel, b));
    order.forEach(key => {
      const btn = map.get(key);
      if (btn) {
        nav.appendChild(btn);
        map.delete(key);
      }
    });
    map.forEach(btn => nav.appendChild(btn));
  }

  // ==================== SPLIT TREE UTILITIES ====================
  function getActiveTab() {
    return state.tabs.find(t => t.id === state.activeTabId) || null;
  }

  function collectLeafIds(node, out = []) {
    if (!node) return out;
    if (node.type === 'leaf') out.push(node.sessionId);
    else {
      collectLeafIds(node.first, out);
      collectLeafIds(node.second, out);
    }
    return out;
  }

  function countSameDirLeaves(node, dir) {
    if (!node) return 0;
    if (node.type === 'leaf') return 1;
    if (node.direction !== dir) return 1;
    return countSameDirLeaves(node.first, dir) + countSameDirLeaves(node.second, dir);
  }

  function rebalanceSameDirTree(node, dir) {
    if (!node || node.type === 'leaf') return node;
    if (node.direction === dir) {
      const f = rebalanceSameDirTree(node.first, dir);
      const s = rebalanceSameDirTree(node.second, dir);
      const cf = countSameDirLeaves(f, dir);
      const cs = countSameDirLeaves(s, dir);
      return { ...node, first: f, second: s, ratio: cf / (cf + cs) };
    }
    return {
      ...node,
      first: rebalanceSameDirTree(node.first, dir),
      second: rebalanceSameDirTree(node.second, dir)
    };
  }

  function splitNodeInTree(node, targetSessionId, direction, newSessionId) {
    if (!node) return null;
    if (node.type === 'leaf') {
      if (node.sessionId === targetSessionId) {
        return {
          type: 'split',
          direction, // 'horizontal' (left|right) or 'vertical' (top/bottom)
          ratio: 0.5,
          first: { type: 'leaf', sessionId: targetSessionId },
          second: { type: 'leaf', sessionId: newSessionId }
        };
      }
      return node;
    }
    return {
      ...node,
      first: splitNodeInTree(node.first, targetSessionId, direction, newSessionId),
      second: splitNodeInTree(node.second, targetSessionId, direction, newSessionId)
    };
  }

  function removeNodeFromTree(node, targetSessionId) {
    if (!node) return null;
    if (node.type === 'leaf') {
      return node.sessionId === targetSessionId ? null : node;
    }
    const f = removeNodeFromTree(node.first, targetSessionId);
    const s = removeNodeFromTree(node.second, targetSessionId);
    if (!f) return s;
    if (!s) return f;
    return { ...node, first: f, second: s };
  }

  // ==================== TERMINAL SESSION LIFECYCLE & REFLOW ====================
  function createTerminalEntry(sessionId, req) {
    let initFw = state.settings.terminalFontWeight;
    try { if (!initFw) initFw = localStorage.getItem('auraterm_term_font_weight') || '400'; } catch { initFw = initFw || '400'; }
    let initLs = state.settings.letterSpacing;
    try {
      if (initLs === undefined || initLs === null) {
        const v = localStorage.getItem('auraterm_term_letter_spacing');
        initLs = v !== null ? parseFloat(v) : 0;
      }
    } catch { initLs = 0; }
    const term = new Terminal({
      fontFamily: state.settings.fontFamily || "'Cascadia Mono', Consolas, monospace",
      fontSize: state.settings.fontSize || 14,
      fontWeight: initFw,
      fontWeightBold: (initFw === '700' || initFw === 'bold') ? '800' : '700',
      lineHeight: state.settings.lineHeight || 1.25,
      letterSpacing: Number.isFinite(Number(initLs)) ? Number(initLs) : 0,
      cursorStyle: state.settings.cursorStyle || 'bar',
      cursorBlink: !!state.settings.cursorBlink,
      scrollback: state.settings.scrollback || 10000,
      theme: resolveTerminalTheme(currentTheme),
      allowProposedApi: true,
      windowsMode: false, // CRITICAL: keeps true xterm.js dynamic line reflow on shrink/expand!
      convertEol: false,
      macOptionIsMeta: true,
      smoothScrollDuration: 80
    });

    const fitAddon = new FitAddon.FitAddon();
    const searchAddon = new SearchAddon.SearchAddon();
    const webLinksAddon = new WebLinksAddon.WebLinksAddon();
    term.loadAddon(fitAddon);
    term.loadAddon(searchAddon);
    term.loadAddon(webLinksAddon);

    // Persistent pane DOM element (never destroyed on tab switch or split!)
    const wrapperEl = document.createElement('div');
    wrapperEl.className = 'terminal-pane';
    wrapperEl.dataset.sessionId = sessionId;

    wrapperEl.innerHTML = `
      <div class="pane-header">
        <span class="status-dot connecting"></span>
        <span class="pill">${esc((req.protocol || 'Local').toUpperCase())}</span>
        <span class="pane-title">Подключение...</span>
        <span class="pane-cwd-chip" style="display:none;"></span>
        <span class="pane-auth-badge" style="display:none;"></span>
        <div class="pane-spacer"></div>
        <div class="pane-actions">
          <button class="mini-btn active" data-act="autoscroll" title="Автопрокрутка вывода (ВКЛ / ПАУЗА)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="4" x2="12" y2="17"/><polyline points="7 12 12 17 17 12"/><line x1="5" y1="20" x2="19" y2="20"/></svg>
          </button>
          <button class="mini-btn" data-act="search" title="Поиск по выводу (Ctrl+F)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>
          </button>
          <button class="mini-btn" data-act="snapshot" title="Скопировать или сохранить вывод терминала (.txt)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          </button>
          <button class="mini-btn" data-act="bookmark" title="Сохранить хост в закладки">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/></svg>
          </button>
          <button class="mini-btn" data-act="split-h" title="Разделить справа">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="12" y1="4" x2="12" y2="20"/></svg>
          </button>
          <button class="mini-btn" data-act="split-v" title="Разделить снизу">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="12" x2="21" y2="12"/></svg>
          </button>
          <button class="mini-btn" data-act="reconnect" title="Переподключиться">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.5 15a9 9 0 1 1-2.1-9.4L23 10"/></svg>
          </button>
          <button class="mini-btn" data-act="maximize" title="Развернуть / вернуть окно">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
          </button>
          <button class="mini-btn del" data-act="close" title="Закрыть панель">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>
          </button>
        </div>
      </div>
      <div class="pane-search-bar" style="display:none;">
        <input class="input" style="height:24px;width:180px;font-size:12px;" placeholder="Поиск..." />
        <button class="mini-btn" data-s="prev" title="Предыдущее">↑</button>
        <button class="mini-btn" data-s="next" title="Следующее">↓</button>
        <button class="mini-btn" data-s="close">✕</button>
      </div>
      <div class="pane-reconnect-banner" style="display:none;"></div>
      <div class="pane-xterm-host"></div>
    `;

    const hostEl = wrapperEl.querySelector('.pane-xterm-host');

    const entry = {
      id: sessionId,
      req: { ...req },
      title: req.host || 'Локальный shell',
      protocol: req.protocol || 'Local',
      status: 'connecting',
      statusMsg: 'Подключение...',
      authSource: 'None',
      authRuleName: null,
      term,
      fitAddon,
      searchAddon,
      wrapperEl,
      hostEl,
      opened: false,
      pendingData: [],
      autoScroll: state.settings.autoScroll !== false,
      lastCols: 0,
      lastRows: 0,
      fitTimer: null,
      resizeObserver: null
    };

    // Focus tracking & customizable mouse actions (RMB, Shift+RMB, Middle Click, Copy-on-select)
    wrapperEl.addEventListener('mousedown', () => setActivePane(sessionId));

    term.onSelectionChange(() => {
      if (state.settings.copyOnSelect) {
        const sel = term.getSelection();
        if (sel) navigator.clipboard.writeText(sel).catch(() => {});
      }
    });

    async function executeMouseAction(action, clientX, clientY) {
      const sel = term.getSelection();
      if (action === 'none') return;
      if (action === 'menu') {
        showContextMenu(clientX, clientY, sessionId);
        return;
      }
      if (action === 'copy') {
        if (sel) {
          navigator.clipboard.writeText(sel).catch(() => {});
          term.clearSelection();
          toast('Скопировано', 'info');
        }
        return;
      }
      if (action === 'copyOrPaste') {
        if (sel) {
          navigator.clipboard.writeText(sel).catch(() => {});
          term.clearSelection();
        } else {
          try { const clip = await navigator.clipboard.readText(); if (clip) safePasteText(sessionId, clip); } catch {}
        }
        return;
      }
      if (action === 'paste') {
        try { const clip = await navigator.clipboard.readText(); if (clip) safePasteText(sessionId, clip); } catch {}
        return;
      }
      if (action === 'pasteSmart') {
        if (!sel) {
          try { const clip = await navigator.clipboard.readText(); if (clip) safePasteText(sessionId, clip); } catch {}
        } else {
          showContextMenu(clientX, clientY, sessionId);
        }
        return;
      }
      if (action === 'macroPopup') { openMacroPopup(); return; }
      if (action === 'clear') { term.clear(); return; }
      if (action === 'splitH') { openConnection({ protocol: 'Local' }, 'split-h', sessionId); return; }
    }

    // Zoom terminal font with Ctrl + Wheel or Shift + Wheel
    hostEl.addEventListener('wheel', e => {
      if (e.ctrlKey || e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        const delta = e.deltaY < 0 ? 1 : -1;
        const cur = parseInt(state.settings.fontSize, 10) || 14;
        const next = Math.max(9, Math.min(28, cur + delta));
        if (next !== cur) {
          state.settings.fontSize = next;
          const slider = document.getElementById('set-font-size');
          const label = document.getElementById('set-font-size-val');
          if (slider) slider.value = String(next);
          if (label) label.textContent = next + 'px';
          applyTheme(state.settings.themeId);
          saveSettingsDebounced();
        }
      }
    }, { passive: false });

    // Middle mouse button (wheel click)
    hostEl.addEventListener('mousedown', e => {
      if (e.button === 1) {
        e.preventDefault();
        setActivePane(sessionId);
        executeMouseAction(state.settings.middleClickAction || 'paste', e.clientX, e.clientY);
      }
    });

    // Right mouse button & Shift+RMB
    hostEl.addEventListener('contextmenu', e => {
      e.preventDefault();
      setActivePane(sessionId);
      const act = e.shiftKey
        ? (state.settings.shiftRightClickAction || 'menu')
        : (state.settings.rightClickAction || (state.settings.rightClickPaste === false ? 'menu' : 'pasteSmart'));
      executeMouseAction(act, e.clientX, e.clientY);
    });

    // Keyboard & clipboard shortcuts inside xterm
    term.attachCustomKeyEventHandler(ev => {
      if (ev.type !== 'keydown') return true;

      if (ev.key === 'F11' && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
        ev.preventDefault();
        ev.stopPropagation();
        setFullscreenMode(!isFullscreenMode);
        return false;
      }

      // Configurable Quick Macro Popup hotkey (layout-independent)
      if (matchesHotkey(ev, 'macroPopup')) {
        ev.preventDefault();
        ev.stopPropagation();
        openMacroPopup();
        return false;
      }

      // Ctrl+C copies if text is selected, otherwise sends SIGINT to terminal (works on RU & EN layouts)
      if (ev.ctrlKey && !ev.shiftKey && !ev.altKey && (ev.code === 'KeyC' || ev.key.toLowerCase() === 'c')) {
        const sel = term.getSelection();
        if (sel) {
          navigator.clipboard.writeText(sel).catch(() => {});
          term.clearSelection();
          return false;
        }
        return true;
      }

      // Configurable Paste shortcut (works on RU & EN layouts)
      const pasteMode = state.settings.pasteShortcutMode || 'ctrlV';
      const isVKey = ev.code === 'KeyV' || ev.key.toLowerCase() === 'v';
      const isCtrlV = ev.ctrlKey && !ev.shiftKey && !ev.altKey && isVKey;
      const isCtrlShiftV = ev.ctrlKey && ev.shiftKey && !ev.altKey && isVKey;
      const isShiftIns = ev.shiftKey && !ev.ctrlKey && !ev.altKey && (ev.code === 'Insert' || ev.key === 'Insert');

      const shouldPaste =
        (pasteMode === 'ctrlV' && (isCtrlV || isCtrlShiftV)) ||
        (pasteMode === 'ctrlShiftV' && isCtrlShiftV) ||
        (pasteMode === 'shiftInsert' && (isShiftIns || isCtrlShiftV));

      if (shouldPaste) {
        ev.preventDefault();
        navigator.clipboard.readText().then(txt => {
          if (txt) safePasteText(sessionId, txt);
        }).catch(() => {});
        return false;
      }

      // Universal Command Palette (default Ctrl+K — works on RU & EN layouts!)
      if (matchesHotkey(ev, 'commandPalette')) {
        ev.preventDefault();
        ev.stopPropagation();
        openCommandPalette();
        return false;
      }

      // Floating Compose Bar (default Alt+C)
      if (matchesHotkey(ev, 'composeBar')) {
        ev.preventDefault();
        ev.stopPropagation();
        window.AuraProTools?.toggleComposeBar(appApi);
        return false;
      }

      // Search inside pane (default Ctrl+F — works on RU & EN layouts!)
      if (matchesHotkey(ev, 'findInPane')) {
        ev.preventDefault();
        ev.stopPropagation();
        togglePaneSearch(sessionId);
        return false;
      }

      // Settings / Toggle Sidebar / Tabs / Splits even while focused inside xterm
      if (matchesHotkey(ev, 'settings')) {
        ev.preventDefault();
        ev.stopPropagation();
        window.AuraModals.openSettingsModal(appApi, 'ui');
        return false;
      }
      if (matchesHotkey(ev, 'toggleSidebar')) {
        ev.preventDefault();
        ev.stopPropagation();
        document.getElementById('btn-toggle-sidebar')?.click();
        return false;
      }
      if (matchesHotkey(ev, 'newLocalTab')) {
        ev.preventDefault();
        ev.stopPropagation();
        openConnection({ protocol: 'Local' }, 'tab');
        return false;
      }
      if (matchesHotkey(ev, 'splitH')) {
        ev.preventDefault();
        ev.stopPropagation();
        openConnection({ protocol: 'Local' }, 'split-h');
        return false;
      }
      if (matchesHotkey(ev, 'splitV')) {
        ev.preventDefault();
        ev.stopPropagation();
        openConnection({ protocol: 'Local' }, 'split-v');
        return false;
      }

      // Custom macro hotkeys
      const hk = buildHotkeyString(ev);
      if (hk) {
        const matchedMacro = state.macros.find(m => matchesActiveProfile(m) && m.hotkey && m.hotkey.toLowerCase() === hk.toLowerCase());
        if (matchedMacro) {
          ev.preventDefault();
          ev.stopPropagation();
          runMacroById(matchedMacro.id);
          return false;
        }
      }

      return true;
    });

    // Forward terminal user input to backend (with Broadcast & Macro Recording support!)
    term.onData(data => {
      sendUserInput(sessionId, data);
    });

    // Terminal BEL (\x07) handler — respects BellMode (off/visual/sound/both) & FlashTaskbar
    term.onBell(() => {
      triggerTerminalBell(sessionId, false);
    });

    // Sync initial autoscroll button highlight
    const asBtn = wrapperEl.querySelector('[data-act="autoscroll"]');
    if (asBtn) asBtn.classList.toggle('active', entry.autoScroll);

    // Pane header button actions
    wrapperEl.querySelectorAll('.pane-actions .mini-btn').forEach(btn => {
      btn.onclick = async e => {
        e.stopPropagation();
        const act = btn.dataset.act;
        if (act === 'autoscroll') {
          entry.autoScroll = !entry.autoScroll;
          btn.classList.toggle('active', entry.autoScroll);
          if (entry.autoScroll) entry.term.scrollToBottom();
          toast(entry.autoScroll ? 'Автопрокрутка включена' : 'Автопрокрутка на паузе (можно спокойно читать лог)', 'info');
        }
        else if (act === 'search') togglePaneSearch(sessionId);
        else if (act === 'snapshot') showSnapshotMenu(btn, sessionId);
        else if (act === 'bookmark') {
          window.AuraModals.openBookmarkModal(appApi, null, {
            name: entry.req.host || entry.title,
            host: entry.req.host || '',
            port: entry.req.port || (entry.protocol === 'Ssh' ? 22 : entry.protocol === 'Telnet' ? 23 : 80),
            protocol: entry.protocol === 'Local' ? 'Telnet' : entry.protocol,
            username: entry.req.username || '',
            group: 'Общие',
            isPinned: true,
            color: '#0A84FF'
          });
        }
        else if (act === 'split-h') openConnection({ protocol: 'Local' }, 'split-h', sessionId);
        else if (act === 'split-v') openConnection({ protocol: 'Local' }, 'split-v', sessionId);
        else if (act === 'reconnect') reconnectSession(sessionId);
        else if (act === 'maximize') toggleMaximizePane(sessionId);
        else if (act === 'close') closePane(sessionId);
      };
    });

    // Search bar bindings
    const sBar = wrapperEl.querySelector('.pane-search-bar');
    const sInput = sBar.querySelector('input');
    sInput.oninput = () => searchAddon.findNext(sInput.value);
    sInput.onkeydown = e => {
      if (e.key === 'Enter') searchAddon.findNext(sInput.value);
      if (e.key === 'Escape') { sBar.style.display = 'none'; term.focus(); }
    };
    sBar.querySelector('[data-s="prev"]').onclick = () => searchAddon.findPrevious(sInput.value);
    sBar.querySelector('[data-s="next"]').onclick = () => searchAddon.findNext(sInput.value);
    sBar.querySelector('[data-s="close"]').onclick = () => { sBar.style.display = 'none'; term.focus(); };

    // ResizeObserver: guarantees instant reflow & backend PTY/SSH/Telnet NAWS resize with zero text corruption!
    entry.resizeObserver = new ResizeObserver(() => {
      scheduleFitSession(sessionId);
    });
    entry.resizeObserver.observe(hostEl);

    entry._createdAt = Date.now();
    state.sessions.set(sessionId, entry);
    return entry;
  }

  function scheduleFitSession(sessionId) {
    const entry = state.sessions.get(sessionId);
    if (!entry) return;
    if (entry.fitTimer) cancelAnimationFrame(entry.fitTimer);
    entry.fitTimer = requestAnimationFrame(() => {
      entry.fitTimer = null;
      fitSession(sessionId, false);
    });
  }

  function fitSession(sessionId, forceNotify = false) {
    const entry = state.sessions.get(sessionId);
    if (!entry || !entry.opened) return;
    const rect = entry.hostEl.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 30) return;

    try {
      entry.fitAddon.fit();
      let cols = Math.max(8, entry.term.cols);
      let rows = Math.max(4, entry.term.rows);

      // Guard against subpixel / DPI bottom-line clipping: ensure rendered xterm screen never overflows host padding
      const screenEl = entry.hostEl.querySelector('.xterm-screen');
      if (screenEl && rows > 4) {
        const cs = getComputedStyle(entry.hostEl);
        const padBot = parseFloat(cs.paddingBottom) || 0;
        const maxBottom = entry.hostEl.getBoundingClientRect().bottom - padBot + 0.5;
        let guard = 0;
        while (rows > 4 && guard++ < 4 && screenEl.getBoundingClientRect().bottom > maxBottom) {
          rows -= 1;
          entry.term.resize(cols, rows);
        }
      }

      if (forceNotify || cols !== entry.lastCols || rows !== entry.lastRows) {
        entry.lastCols = cols;
        entry.lastRows = rows;
        fire('resizeSession', { sessionId, cols, rows });
        entry.term.refresh(0, rows - 1);
      }

      const tab = getActiveTab();
      if (tab && tab.activeSessionId === sessionId) {
        document.getElementById('status-dims').textContent = `${cols} × ${rows}`;
      }
    } catch {}
  }

  function fitAllVisible() {
    const tab = getActiveTab();
    if (!tab) return;
    const ids = tab.maximizedSessionId ? [tab.maximizedSessionId] : collectLeafIds(tab.tree);
    ids.forEach(id => scheduleFitSession(id));
  }

  function sendUserInput(sessionId, data) {
    // Capture into macro recorder if active
    if (state.recording) {
      recordInputToSteps(data);
    }

    const tab = getActiveTab();
    if (tab && tab.broadcast) {
      const ids = collectLeafIds(tab.tree);
      ids.forEach(id => fire('sendInput', { sessionId: id, data }));
    } else {
      fire('sendInput', { sessionId, data });
    }
  }

  async function openConnection(req, placement = 'tab', splitTargetSessionId = null) {
    if (req && (req.protocol === 'Rdp' || req.protocol === 'Web')) {
      try {
        const res = await rpc('launchExternal', req);
        if (res && res.error) throw new Error(res.error);
        if (res && res.recentHosts) {
          state.recentHosts = res.recentHosts;
          renderBookmarks();
        }
        const rdpExtra = (req.protocol === 'Rdp' && res?.username)
          ? ` (логин: ${res.username}${res.ruleName ? ' · ' + res.ruleName : ''})`
          : '';
        const label = req.protocol === 'Rdp'
          ? `🖥 Запущен RDP: ${res?.target || req.host}${rdpExtra}`
          : `🌐 Открыто в браузере: ${res?.target || req.host}`;
        toast(label, 'success');
      } catch (e) {
        toast('Ошибка запуска: ' + e.message, 'error');
      }
      return;
    }

    if (typeof Terminal === 'undefined') {
      toast('Ошибка: библиотека xterm.js не загружена (проверьте wwwroot/vendor/xterm.min.js)', 'error');
      return;
    }

    const sessionId = crypto.randomUUID().replace(/-/g, '');
    let entry;
    try {
      entry = createTerminalEntry(sessionId, req);
    } catch (e) {
      toast('Ошибка инициализации терминала: ' + e.message, 'error');
      return;
    }

    const activeTab = getActiveTab();
    if ((placement === 'split-h' || placement === 'split-v') && activeTab) {
      const targetId = splitTargetSessionId || activeTab.activeSessionId;
      const dir = placement === 'split-h' ? 'horizontal' : 'vertical';
      activeTab.tree = rebalanceSameDirTree(splitNodeInTree(activeTab.tree, targetId, dir, sessionId), dir);
      activeTab.activeSessionId = sessionId;
      activeTab.maximizedSessionId = null;
    } else {
      const tabId = 'tab_' + crypto.randomUUID().replace(/-/g, '');
      const tab = {
        id: tabId,
        title: req.host || 'PowerShell',
        tree: { type: 'leaf', sessionId },
        activeSessionId: sessionId,
        broadcast: false,
        maximizedSessionId: null
      };
      state.tabs.push(tab);
      state.activeTabId = tabId;
    }

    renderTabs();
    renderWorkspace();

    // Measure actual terminal dimensions before opening backend PTY/SSH/Telnet!
    fitSession(sessionId, false);
    const cols = entry.term.cols || 120;
    const rows = entry.term.rows || 32;

    try {
      const res = await rpc('openSession', {
        ...req,
        sessionId,
        cols,
        rows
      });
      entry.title = res.title || entry.title;
      entry.authSource = res.authSource || 'None';
      entry.authRuleName = res.authRuleName || null;
      if (res.recentHosts) {
        state.recentHosts = res.recentHosts;
        renderBookmarks();
      }
      updatePaneHeader(sessionId);
      updateTabTitles();
      scheduleSaveOpenTabs();
      entry.term.focus();
    } catch (e) {
      entry.term.write(`\r\n\x1b[31mОшибка запуска сессии: ${e.message}\x1b[0m\r\n`);
    }
  }

  function cancelAutoReconnect(sessionId) {
    const entry = state.sessions.get(sessionId);
    if (!entry) return;
    if (entry._reconnTimer) {
      clearInterval(entry._reconnTimer);
      entry._reconnTimer = null;
    }
    const banner = entry.wrapperEl?.querySelector('.pane-reconnect-banner');
    if (banner) {
      banner.style.display = 'none';
      banner.innerHTML = '';
    }
  }

  function shouldAutoReconnect(entry) {
    if (!entry || entry._manualClose) return false;
    const proto = String(entry.req?.protocol || entry.protocol || '').toLowerCase();
    if (!['ssh', 'telnet', 'rawtcp', 'serial'].includes(proto)) return false;
    if (!entry._everConnected) return false;
    const bm = entry.req?.bookmarkId ? state.bookmarks.find(b => b.id === entry.req.bookmarkId) : null;
    if (bm && bm.autoReconnectMode === 'off') return false;
    if (bm && bm.autoReconnectMode === 'on') return true;
    return state.settings.autoReconnectEnabled !== false;
  }

  function scheduleAutoReconnect(sessionId) {
    const entry = state.sessions.get(sessionId);
    if (!entry || !shouldAutoReconnect(entry)) return;
    const maxAttempts = Math.max(1, Number(state.settings.autoReconnectMaxAttempts) || 5);
    const delaySec = Math.max(2, Number(state.settings.autoReconnectDelaySec) || 5);
    entry._reconnAttempts = (entry._reconnAttempts || 0) + 1;
    if (entry._reconnAttempts > maxAttempts) {
      cancelAutoReconnect(sessionId);
      const banner = entry.wrapperEl?.querySelector('.pane-reconnect-banner');
      if (banner) {
        banner.innerHTML = `<span>⚠ Попытки авто-реконнекта (${maxAttempts}) исчерпаны</span><button class="btn btn-primary" data-rc="now">Повторить</button><button class="btn" data-rc="dismiss">✕</button>`;
        banner.style.display = 'flex';
        banner.querySelector('[data-rc="now"]').onclick = () => { entry._reconnAttempts = 0; reconnectSession(sessionId); };
        banner.querySelector('[data-rc="dismiss"]').onclick = () => { banner.style.display = 'none'; };
      }
      return;
    }

    cancelAutoReconnect(sessionId);
    let left = delaySec;
    const banner = entry.wrapperEl?.querySelector('.pane-reconnect-banner');
    const paint = () => {
      if (!banner) return;
      banner.innerHTML = `
        <span>🔄 Связь прервана • Переподключение через <b>${left}с</b> (${entry._reconnAttempts}/${maxAttempts})</span>
        <button class="btn btn-primary" data-rc="now">Сейчас</button>
        <button class="btn" data-rc="cancel">Отмена</button>
      `;
      banner.style.display = 'flex';
      banner.querySelector('[data-rc="now"]').onclick = () => { cancelAutoReconnect(sessionId); reconnectSession(sessionId); };
      banner.querySelector('[data-rc="cancel"]').onclick = () => { entry._reconnAttempts = 0; cancelAutoReconnect(sessionId); };
    };
    paint();
    entry._reconnTimer = setInterval(() => {
      left--;
      if (left <= 0) {
        cancelAutoReconnect(sessionId);
        reconnectSession(sessionId);
      } else {
        paint();
      }
    }, 1000);
  }

  async function reconnectSession(sessionId) {
    const entry = state.sessions.get(sessionId);
    if (!entry) return;
    cancelAutoReconnect(sessionId);
    entry.term.write('\r\n\x1b[36m[Переподключение...]\x1b[0m\r\n');
    const cols = entry.term.cols || 120;
    const rows = entry.term.rows || 32;
    await rpc('openSession', { ...entry.req, sessionId, cols, rows });
  }

  function closePane(sessionId) {
    const entry = state.sessions.get(sessionId);
    if (entry) {
      entry._manualClose = true;
      cancelAutoReconnect(sessionId);
      window.AuraProTools?.clearSessionBuffer(sessionId);
      try { entry.resizeObserver?.disconnect(); } catch {}
      try { entry.term.dispose(); } catch {}
      state.sessions.delete(sessionId);
    }
    fire('closeSession', { sessionId });

    for (let i = state.tabs.length - 1; i >= 0; i--) {
      const tab = state.tabs[i];
      const ids = collectLeafIds(tab.tree);
      if (ids.includes(sessionId)) {
        tab.tree = removeNodeFromTree(tab.tree, sessionId);
        if (tab.maximizedSessionId === sessionId) tab.maximizedSessionId = null;
        if (!tab.tree) {
          state.tabs.splice(i, 1);
          if (state.activeTabId === tab.id) {
            state.activeTabId = state.tabs[Math.max(0, i - 1)]?.id || null;
          }
        } else if (tab.activeSessionId === sessionId) {
          const remaining = collectLeafIds(tab.tree);
          tab.activeSessionId = remaining[0] || null;
        }
        break;
      }
    }

    if (state.tabs.length === 0) {
      openConnection({ protocol: 'Local' }, 'tab');
      return;
    }

    renderTabs();
    renderWorkspace();
    scheduleSaveOpenTabs();
  }

  function closeTab(tabId) {
    const tab = state.tabs.find(t => t.id === tabId);
    if (!tab) return;
    if (tab._idleDoneTimer) { clearTimeout(tab._idleDoneTimer); tab._idleDoneTimer = null; }
    tab._smartState = null;
    const ids = collectLeafIds(tab.tree);
    ids.forEach(id => {
      const entry = state.sessions.get(id);
      if (entry) {
        entry._manualClose = true;
        cancelAutoReconnect(id);
        window.AuraProTools?.clearSessionBuffer(id);
        try { entry.resizeObserver?.disconnect(); } catch {}
        try { entry.term.dispose(); } catch {}
        state.sessions.delete(id);
      }
      fire('closeSession', { sessionId: id });
    });

    const idx = state.tabs.findIndex(t => t.id === tabId);
    state.tabs.splice(idx, 1);
    if (state.activeTabId === tabId) {
      state.activeTabId = state.tabs[Math.max(0, idx - 1)]?.id || null;
    }

    if (state.tabs.length === 0) {
      openConnection({ protocol: 'Local' }, 'tab');
      return;
    }

    renderTabs();
    renderWorkspace();
    scheduleSaveOpenTabs();
  }

  function setActivePane(sessionId) {
    const tab = getActiveTab();
    if (!tab) return;
    tab.activeSessionId = sessionId;
    document.querySelectorAll('.terminal-pane').forEach(p => {
      p.classList.toggle('active', p.dataset.sessionId === sessionId);
      p.classList.toggle('broadcast', !!tab.broadcast);
    });
    const entry = state.sessions.get(sessionId);
    if (entry) {
      document.getElementById('status-session').textContent = `${entry.title} — ${entry.statusMsg}`;
      document.getElementById('status-dims').textContent = `${entry.term.cols} × ${entry.term.rows}`;
    }
    window.AuraSftpMonitor?.onActiveSessionChanged(sessionId);
  }

  function toggleMaximizePane(sessionId) {
    const tab = getActiveTab();
    if (!tab) return;
    tab.maximizedSessionId = tab.maximizedSessionId === sessionId ? null : sessionId;
    renderWorkspace();
  }

  function togglePaneSearch(sessionId) {
    const entry = state.sessions.get(sessionId);
    if (!entry) return;
    const bar = entry.wrapperEl.querySelector('.pane-search-bar');
    const show = bar.style.display === 'none';
    bar.style.display = show ? 'flex' : 'none';
    if (show) bar.querySelector('input').focus();
    else entry.term.focus();
  }

  function updatePaneHeader(sessionId) {
    const entry = state.sessions.get(sessionId);
    if (!entry) return;
    const dot = entry.wrapperEl.querySelector('.status-dot');
    dot.className = `status-dot ${entry.status}`;
    entry.wrapperEl.querySelector('.pane-title').textContent = entry.title;

    const badge = entry.wrapperEl.querySelector('.pane-auth-badge');
    if (entry.authSource === 'Bookmark' && entry.authRuleName) {
      badge.style.display = '';
      badge.textContent = `★ Закладка: ${entry.authRuleName}`;
    } else if (entry.authSource === 'SubnetRule' && entry.authRuleName) {
      badge.style.display = '';
      badge.textContent = `🔑 Подсеть: ${entry.authRuleName}`;
    } else {
      badge.style.display = 'none';
    }

    const tab = getActiveTab();
    if (tab && tab.activeSessionId === sessionId) {
      document.getElementById('status-session').textContent = `${entry.title} — ${entry.statusMsg}`;
      const detDot = document.getElementById('det-status-dot');
      const detProto = document.getElementById('det-proto-pill');
      const detTitle = document.getElementById('det-sess-title');
      if (detDot) detDot.className = `status-dot ${entry.status}`;
      if (detProto) detProto.textContent = String(entry.req?.protocol || 'LOCAL').toUpperCase();
      if (detTitle) detTitle.textContent = entry.title || 'Терминал';
    }
  }

  let isFullscreenMode = false;
  let isTopmostMode = false;
  let fsHideTimer = null;

  function renderFullscreenTabs() {
    const wrap = document.getElementById('fs-tabs-wrap');
    if (!wrap) return;
    wrap.innerHTML = state.tabs.map(t => `
      <button type="button" class="fs-tab-pill ${t.id === state.activeTabId ? 'active' : ''}" data-fs-tab="${esc(t.id)}" title="${esc(t.title)}">
        ${t.pinned ? '📌 ' : ''}${esc(t.title)}
      </button>
    `).join('');
    wrap.querySelectorAll('[data-fs-tab]').forEach(btn => {
      btn.onclick = () => {
        state.activeTabId = btn.dataset.fsTab;
        renderTabs();
        renderWorkspace();
        renderFullscreenTabs();
      };
    });
  }

  function setFullscreenMode(enable) {
    isFullscreenMode = !!enable;
    const appEl = document.getElementById('app');
    if (appEl) appEl.classList.toggle('fullscreen-mode', isFullscreenMode);
    const tbBtn = document.getElementById('btn-fullscreen');
    if (tbBtn) tbBtn.classList.toggle('active', isFullscreenMode);
    const detBtn = document.getElementById('det-fs-btn');
    if (detBtn) detBtn.classList.toggle('active', isFullscreenMode);
    const fsBar = document.getElementById('fs-topbar');
    if (fsBar && !isFullscreenMode) fsBar.classList.remove('visible');
    fire('windowAction', { command: isFullscreenMode ? 'fullscreen:on' : 'fullscreen:off' });
    if (isFullscreenMode) {
      renderFullscreenTabs();
      toast('Полный экран (наведите на верхний край или нажмите F11 для выхода)', 'info');
    }
    setTimeout(() => {
      try { state.sessions.forEach((_, sid) => fitSession(sid, true)); } catch {}
    }, 120);
  }

  function setTopmostMode(enable) {
    isTopmostMode = !!enable;
    fire('windowAction', { command: isTopmostMode ? 'topmost:on' : 'topmost:off' });
    ['btn-topmost', 'det-top-btn', 'fs-top-btn'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('active', isTopmostMode);
    });
    toast(isTopmostMode ? '📌 Окно закреплено поверх всех окон' : 'Окно откреплено от верхнего слоя', 'info');
  }

  function adjustTerminalFontSize(delta) {
    const cur = parseInt(state.settings.fontSize, 10) || 14;
    const next = Math.max(9, Math.min(32, cur + delta));
    if (next === cur) return;
    state.settings.fontSize = next;
    state.sessions.forEach((s, sid) => {
      s.term.options.fontSize = next;
      fitSession(sid, true);
    });
    saveSettingsDebounced();
    toast(`Размер шрифта: ${next}px`, 'info');
  }

  async function saveSessionOutputToFile(entry) {
    if (!entry || !entry.term) return;
    const txt = extractTerminalText(entry.term, false);
    if (!txt) { toast('В терминале пока нет текста для сохранения', 'warning'); return; }
    const safe = (entry.title || 'terminal').replace(/[^a-zA-Z0-9._-]+/g, '_');
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    try {
      const res = await rpc('saveTextFile', { content: txt, fileName: `${safe}_${stamp}.txt` });
      if (res && res.saved) toast(`Вывод сохранён: ${res.filePath}`, 'success');
    } catch (err) {
      toast('Ошибка сохранения: ' + err.message, 'error');
    }
  }

  function updateTabTitles() {
    state.tabs.forEach(tab => {
      if (tab.customTitle && tab.customTitle.trim()) {
        tab.title = tab.customTitle.trim();
        return;
      }
      const ids = collectLeafIds(tab.tree);
      const primary = state.sessions.get(tab.activeSessionId) || state.sessions.get(ids[0]);
      tab.title = primary ? primary.title : 'Терминал';
    });
    renderTabs();
  }

  // ==================== RENDERING TABS & SPLIT TREE ====================
  let tabDragState = null;
  let tabDetachGhost = null;

  async function detachTabToNewWindow(tabId, offsetX = null, offsetY = null) {
    const tab = state.tabs.find(t => t.id === tabId);
    if (!tab) return;
    const primary = state.sessions.get(tab.activeSessionId) || state.sessions.get(collectLeafIds(tab.tree)[0]);
    const connectReq = primary ? { ...primary.req, sessionId: null } : { protocol: 'Local' };

    try {
      const detachPayload = { connectRequest: connectReq };
      if (typeof offsetX === 'number' && !Number.isNaN(offsetX)) detachPayload.offsetX = offsetX;
      if (typeof offsetY === 'number' && !Number.isNaN(offsetY)) detachPayload.offsetY = offsetY;
      await rpc('detachTab', detachPayload);
      if (state.tabs.length > 1) {
        closeTab(tabId);
      }
      toast('Вкладка открыта в отдельном окне', 'success');
    } catch (e) {
      toast('Не удалось открепить вкладку: ' + e.message, 'error');
    }
  }

  function showTabContextMenu(x, y, tabId) {
    const menu = document.getElementById('context-menu');
    const tabIdx = state.tabs.findIndex(t => t.id === tabId);
    const tab = state.tabs[tabIdx];
    if (!tab) return;
    const primary = state.sessions.get(tab.activeSessionId) || state.sessions.get(collectLeafIds(tab.tree)[0]);
    const tabColors = ['#4F8CFF', '#34C77B', '#E8B949', '#F2994A', '#F06464', '#B47CFF', '#5AC8FA', '#EC4899'];
    const leftClosable = state.tabs.slice(0, tabIdx).filter(t => !t.pinned);
    const rightClosable = state.tabs.slice(tabIdx + 1).filter(t => !t.pinned);
    const otherClosable = state.tabs.filter(t => t.id !== tabId && !t.pinned);

    const svgIco = body => `<svg class="ctx-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
    const ICO = {
      rename: svgIco('<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
      pin: svgIco('<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>'),
      dup: svgIco('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
      detach: svgIco('<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>'),
      fs: svgIco('<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>'),
      save: svgIco('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>'),
      zoomIn: svgIco('<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>'),
      zoomOut: svgIco('<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/>'),
      close: svgIco('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>'),
      left: svgIco('<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>'),
      right: svgIco('<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>'),
      others: svgIco('<circle cx="12" cy="12" r="9"/><line x1="8" y1="12" x2="16" y2="12"/>'),
      all: svgIco('<path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/>')
    };

    menu.innerHTML = `
      <div class="ctx-item" data-tc="rename"><span class="ctx-item-lbl">${ICO.rename}<span>Переименовать вкладку</span></span></div>
      <div class="ctx-color-row" title="Цвет вкладки">
        <button type="button" class="ctx-color-dot reset ${!tab.customColor ? 'active' : ''}" data-tc-color="" title="Сбросить цвет">×</button>
        ${tabColors.map(c => `<button type="button" class="ctx-color-dot ${tab.customColor === c ? 'active' : ''}" data-tc-color="${c}" style="background:${c};" title="${c}"></button>`).join('')}
      </div>
      <div class="ctx-item" data-tc="pin"><span class="ctx-item-lbl">${ICO.pin}<span>${tab.pinned ? 'Открепить вкладку' : 'Закрепить вкладку'}</span></span></div>
      <div class="ctx-item" data-tc="dup"><span class="ctx-item-lbl">${ICO.dup}<span>Дублировать вкладку</span></span></div>
      <div class="ctx-item" data-tc="detach"><span class="ctx-item-lbl">${ICO.detach}<span>Открепить в отдельное окно</span></span></div>
      <div class="ctx-item" data-tc="fullscreen"><span class="ctx-item-lbl">${ICO.fs}<span>Полный экран</span></span><span class="ctx-kbd">F11</span></div>
      <div class="ctx-sep"></div>
      <div class="ctx-item" data-tc="save"><span class="ctx-item-lbl">${ICO.save}<span>Сохранить вывод терминала</span></span></div>
      <div class="ctx-item" data-tc="font-inc"><span class="ctx-item-lbl">${ICO.zoomIn}<span>Увеличить шрифт</span></span></div>
      <div class="ctx-item" data-tc="font-dec"><span class="ctx-item-lbl">${ICO.zoomOut}<span>Уменьшить шрифт</span></span></div>
      <div class="ctx-sep"></div>
      ${!tab.pinned ? `<div class="ctx-item danger" data-tc="close"><span class="ctx-item-lbl">${ICO.close}<span>Закрыть вкладку</span></span></div>` : ''}
      ${leftClosable.length ? `<div class="ctx-item" data-tc="close-left"><span class="ctx-item-lbl">${ICO.left}<span>Закрыть вкладки слева (${leftClosable.length})</span></span></div>` : ''}
      ${rightClosable.length ? `<div class="ctx-item" data-tc="close-right"><span class="ctx-item-lbl">${ICO.right}<span>Закрыть вкладки справа (${rightClosable.length})</span></span></div>` : ''}
      ${otherClosable.length ? `<div class="ctx-item" data-tc="close-others"><span class="ctx-item-lbl">${ICO.others}<span>Закрыть остальные (${otherClosable.length})</span></span></div>` : ''}
      ${state.tabs.length > 1 ? `<div class="ctx-item danger" data-tc="close-all"><span class="ctx-item-lbl">${ICO.all}<span>Закрыть все вкладки</span></span></div>` : ''}
    `;
    menu.style.left = Math.min(x, window.innerWidth - 255) + 'px';
    menu.style.top = Math.min(y, Math.max(8, window.innerHeight - 380)) + 'px';
    menu.classList.remove('hidden');

    menu.querySelectorAll('[data-tc-color]').forEach(dot => {
      dot.onclick = e => {
        e.stopPropagation();
        tab.customColor = dot.dataset.tcColor || '';
        menu.classList.add('hidden');
        renderTabs();
      };
    });

    menu.querySelectorAll('.ctx-item').forEach(el => {
      el.onclick = () => {
        menu.classList.add('hidden');
        const act = el.dataset.tc;
        if (act === 'rename') {
          window.AuraModals.openTextPromptModal('Переименовать вкладку', 'Новое название (пусто = авто):', tab.customTitle || tab.title, val => {
            tab.customTitle = (val || '').trim();
            updateTabTitles();
          });
        } else if (act === 'pin') {
          tab.pinned = !tab.pinned;
          // Move pinned tabs cleanly to the left
          state.tabs.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
          renderTabs();
        } else if (act === 'detach') {
          detachTabToNewWindow(tabId);
        } else if (act === 'dup' && primary) {
          openConnection({ ...primary.req, sessionId: null }, 'tab');
        } else if (act === 'fullscreen') {
          state.activeTabId = tabId;
          renderTabs();
          renderWorkspace();
          setFullscreenMode(!isFullscreenMode);
        } else if (act === 'save' && primary) {
          saveSessionOutputToFile(primary);
        } else if (act === 'font-inc') {
          adjustTerminalFontSize(1);
        } else if (act === 'font-dec') {
          adjustTerminalFontSize(-1);
        } else if (act === 'close') {
          closeTab(tabId);
        } else if (act === 'close-left') {
          leftClosable.map(t => t.id).forEach(id => closeTab(id));
        } else if (act === 'close-right') {
          rightClosable.map(t => t.id).forEach(id => closeTab(id));
        } else if (act === 'close-others') {
          otherClosable.map(t => t.id).forEach(id => closeTab(id));
        } else if (act === 'close-all') {
          state.tabs.filter(t => !t.pinned).map(t => t.id).forEach(id => closeTab(id));
        }
      };
    });
  }

  function extractTerminalText(term, visibleOnly = false) {
    if (!term || !term.buffer || !term.buffer.active) return '';
    const buf = term.buffer.active;
    const start = visibleOnly ? buf.viewportY : 0;
    const end = visibleOnly ? Math.min(buf.length, buf.viewportY + term.rows) : buf.length;
    const lines = [];
    for (let i = start; i < end; i++) {
      const line = buf.getLine(i);
      if (line) lines.push(line.translateToString(true));
    }
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    return lines.join('\r\n');
  }

  function showSnapshotMenu(anchorBtn, sessionId) {
    const entry = state.sessions.get(sessionId);
    if (!entry) return;
    const menu = document.getElementById('context-menu');
    const rect = anchorBtn.getBoundingClientRect();

    menu.innerHTML = `
      <div class="ctx-item" data-snap="visible"><span>📋 Скопировать видимый экран</span></div>
      <div class="ctx-item" data-snap="all"><span>📄 Скопировать всю историю вывода</span></div>
      <div class="ctx-sep"></div>
      <div class="ctx-item" data-snap="save"><span>💾 Сохранить вывод в файл .txt…</span></div>
    `;
    menu.style.left = Math.max(8, Math.min(rect.left - 140, window.innerWidth - 260)) + 'px';
    menu.style.top = Math.min(rect.bottom + 4, window.innerHeight - 160) + 'px';
    menu.classList.remove('hidden');

    menu.querySelectorAll('.ctx-item').forEach(el => {
      el.onclick = async e => {
        e.stopPropagation();
        menu.classList.add('hidden');
        const mode = el.dataset.snap;
        const txt = extractTerminalText(entry.term, mode === 'visible');
        if (!txt) { toast('В терминале пока нет текста для копирования', 'warning'); return; }
        if (mode === 'visible' || mode === 'all') {
          try {
            await navigator.clipboard.writeText(txt);
            toast(mode === 'visible' ? 'Видимый экран скопирован в буфер' : 'Вся история вывода скопирована в буфер', 'success');
          } catch {
            toast('Не удалось скопировать в буфер обмена', 'error');
          }
        } else if (mode === 'save') {
          const safe = (entry.title || 'terminal').replace(/[^a-zA-Z0-9._-]+/g, '_');
          const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
          try {
            const res = await rpc('saveTextFile', { content: txt, fileName: `${safe}_${stamp}.txt` });
            if (res && res.saved) toast(`Вывод сохранён: ${res.filePath}`, 'success');
          } catch (err) {
            toast('Ошибка сохранения: ' + err.message, 'error');
          }
        }
        entry.term.focus();
      };
    });
  }

  function resolveSessionColor(entry) {
    if (!entry) return null;
    if (entry.req?.bookmarkId) {
      const bm = state.bookmarks.find(b => b.id === entry.req.bookmarkId);
      if (bm && bm.color) return bm.color;
    }
    if (entry.req?.host) {
      const bm = state.bookmarks.find(b =>
        b.color &&
        b.host && b.host.toLowerCase() === entry.req.host.toLowerCase() &&
        (!b.protocol || b.protocol === entry.protocol)
      );
      if (bm) return bm.color;
    }
    return null;
  }

  let activeShellPickerEl = null;
  function closeShellPickerMenu() {
    if (activeShellPickerEl) {
      activeShellPickerEl.remove();
      activeShellPickerEl = null;
    }
  }

  function openShellPickerMenu(anchorEl) {
    if (activeShellPickerEl && activeShellPickerEl._anchor === anchorEl) {
      closeShellPickerMenu();
      return;
    }
    closeShellPickerMenu();

    const shells = state.availableShells && state.availableShells.length
      ? state.availableShells
      : [
          { id: 'powershell', name: 'Windows PowerShell', badge: 'PS', color: '#4F8CFF', command: 'powershell.exe' },
          { id: 'cmd', name: 'Командная строка (CMD)', badge: 'CMD', color: '#94A3B8', command: 'cmd.exe' }
        ];
    const defCmd = (state.settings.defaultShell || 'powershell.exe').trim().toLowerCase();

    const tr = (k, fb) => window.AuraI18n ? window.AuraI18n.t(k, fb) : fb;
    const menu = document.createElement('div');
    menu.className = 'shell-picker-menu';
    menu._anchor = anchorEl;
    menu.innerHTML = `<div class="shell-picker-head">${esc(tr('shellPickerHead', 'Выберите локальную оболочку'))}</div>` + shells.map((sh, i) => {
      const isDef = (sh.command || '').trim().toLowerCase() === defCmd;
      return `
        <div class="shell-picker-item" data-sidx="${i}" title="${esc(sh.command)}">
          <span class="shell-picker-badge" style="background:${esc(sh.color)}22;color:${esc(sh.color)};">${esc(sh.badge || 'SH')}</span>
          <span class="shell-picker-name">${esc(sh.name)}</span>
          ${isDef ? `<span class="shell-picker-def">${esc(tr('shellDefBadge', 'осн.'))}</span>` : ''}
          <button type="button" class="shell-picker-act" data-sact="split" title="${esc(tr('shellTipSplit', 'Открыть рядом (сплит справа)'))}">◫</button>
          <button type="button" class="shell-picker-act ${isDef ? 'is-def' : ''}" data-sact="def" title="${esc(tr('shellTipDef', 'Сделать оболочкой по умолчанию'))}">${isDef ? '★' : '☆'}</button>
        </div>
      `;
    }).join('');

    document.body.appendChild(menu);
    activeShellPickerEl = menu;

    const rect = anchorEl.getBoundingClientRect();
    const mw = menu.offsetWidth || 276;
    const mh = menu.offsetHeight || 220;
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - mw - 10);
    const top = (rect.bottom + 6 + mh > window.innerHeight) ? Math.max(8, rect.top - mh - 6) : rect.bottom + 6;
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';

    menu.querySelectorAll('.shell-picker-item').forEach(row => {
      const sh = shells[Number(row.dataset.sidx)];
      row.onclick = e => {
        const actBtn = e.target.closest('[data-sact]');
        if (actBtn) {
          e.stopPropagation();
          const act = actBtn.dataset.sact;
          if (act === 'split') {
            closeShellPickerMenu();
            openConnection({ protocol: 'Local', shellCommand: sh.command, host: sh.name }, 'split-h');
          } else if (act === 'def') {
            state.settings.defaultShell = sh.command;
            saveSettingsDebounced();
            toast(`Оболочка по умолчанию: ${sh.name}`, 'success');
            closeShellPickerMenu();
          }
          return;
        }
        closeShellPickerMenu();
        openConnection({ protocol: 'Local', shellCommand: sh.command, host: sh.name }, 'tab');
      };
    });

    const onOutside = ev => {
      if (!menu.contains(ev.target) && !anchorEl.contains(ev.target)) {
        closeShellPickerMenu();
        document.removeEventListener('mousedown', onOutside, true);
      }
    };
    setTimeout(() => document.addEventListener('mousedown', onOutside, true), 0);
  }

  function renderTabs() {
    const strip = document.getElementById('tab-strip');
    strip.innerHTML = '';
    /* [EXPERIMENTAL_ONU_PORTS] */
    window.AuraExpOnu?.onActiveTabChanged(state.activeTabId);

    state.tabs.forEach(tab => {
      const ids = collectLeafIds(tab.tree);
      const primary = state.sessions.get(tab.activeSessionId) || state.sessions.get(ids[0]);
      const status = primary ? primary.status : 'connected';
      const tabColor = tab.customColor || resolveSessionColor(primary);

      const el = document.createElement('div');
      el.className = `tab-item ${tab.id === state.activeTabId ? 'active' : ''} ${tabColor ? 'has-tab-color' : ''} ${tab.pinned ? 'pinned' : ''}`;
      if (tabColor) el.style.setProperty('--tab-accent', tabColor);
      el.dataset.tabId = tab.id;
      el.title = 'Перетащите для смены порядка или потяните вниз, чтобы открепить в отдельное окно (ПКМ — меню)';
      const prog = tab._progress || null;
      const smartBadge = tab._smartState === 'busy'
        ? '<span class="tab-smart-badge busy" title="Выполняется задача в фоне">●</span>'
        : (tab._smartState === 'done' ? '<span class="tab-smart-badge done" title="Задача завершена">✓</span>' : '');
      const progBar = prog && prog.state > 0
        ? `<div class="tab-progress-bar ${prog.state === 2 ? 'err' : (prog.state === 4 ? 'warn' : (prog.state === 3 ? 'indet' : ''))}" style="width:${Math.max(4, Math.min(100, prog.pct || 0))}%;"></div>`
        : '';

      el.innerHTML = `
        ${tab.pinned ? '<span class="tab-pin-ico" title="Закреплённая вкладка">📌</span>' : ''}
        <span class="status-dot ${status}"></span>
        <span class="tab-title">${esc(tab.title)}</span>
        ${smartBadge}
        ${ids.length > 1 ? `<span class="pill muted">${ids.length}</span>` : ''}
        <button class="tab-close" title="Закрыть вкладку">×</button>
        ${progBar}
      `;

      el.addEventListener('mousedown', e => {
        if (e.button !== 0 || e.target.closest('.tab-close')) return;
        tabDragState = {
          tabId: tab.id,
          el,
          startX: e.clientX,
          startY: e.clientY,
          active: false,
          detaching: false,
          dropTargetId: null
        };
      });

      el.oncontextmenu = e => {
        e.preventDefault();
        e.stopPropagation();
        showTabContextMenu(e.clientX, e.clientY, tab.id);
      };

      el.onclick = () => {
        if (window._suppressTabClick) {
          window._suppressTabClick = false;
          return;
        }
        state.activeTabId = tab.id;
        if (tab._smartState === 'done') tab._smartState = null;
        renderTabs();
        renderWorkspace();
      };
      el.querySelector('.tab-close').onclick = e => {
        e.stopPropagation();
        closeTab(tab.id);
      };
      strip.appendChild(el);
    });

    const addBtn = document.createElement('button');
    addBtn.className = 'icon-btn';
    addBtn.style.height = '26px';
    addBtn.style.minWidth = '28px';
    addBtn.style.padding = '0 6px';
    addBtn.style.color = 'var(--text)';
    addBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" style="width:15px;height:15px;"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
    addBtn.title = 'Новая локальная вкладка (Ctrl+T) · ПКМ — выбрать оболочку';
    addBtn.onclick = () => openConnection({ protocol: 'Local' }, 'tab');
    addBtn.oncontextmenu = e => {
      e.preventDefault();
      e.stopPropagation();
      openShellPickerMenu(addBtn);
    };
    strip.appendChild(addBtn);

    const shellDropBtn = document.createElement('button');
    shellDropBtn.className = 'icon-btn';
    shellDropBtn.style.height = '26px';
    shellDropBtn.style.minWidth = '26px';
    shellDropBtn.style.padding = '0 5px';
    shellDropBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;"><polyline points="6 9 12 15 18 9"/></svg>';
    shellDropBtn.title = 'Выбрать оболочку (PowerShell, CMD, Git Bash, WSL, Zsh…)';
    shellDropBtn.onclick = e => {
      e.stopPropagation();
      openShellPickerMenu(shellDropBtn);
    };
    strip.appendChild(shellDropBtn);
    if (isFullscreenMode) renderFullscreenTabs();

    // Sync broadcast & layout mode buttons active state
    const activeTab = getActiveTab();
    document.getElementById('btn-broadcast').classList.toggle('active', !!(activeTab && activeTab.broadcast));
    const activeLeafCount = activeTab ? collectLeafIds(activeTab.tree).length : 0;
    const unmax = !!(activeTab && !activeTab.maximizedSessionId);
    const rootDir = activeTab?.tree?.type === 'split' ? activeTab.tree.direction : null;
    document.getElementById('btn-split-h').classList.toggle('active', unmax && activeLeafCount === 2 && rootDir === 'horizontal');
    document.getElementById('btn-split-v').classList.toggle('active', unmax && activeLeafCount === 2 && rootDir === 'vertical');
    document.getElementById('btn-split-grid').classList.toggle('active', unmax && activeLeafCount >= 4);
  }

  function renderWorkspace() {
    const root = document.getElementById('pane-root');
    // Detach existing pane nodes safely without destroying xterm instances
    while (root.firstChild) root.removeChild(root.firstChild);

    const tab = getActiveTab();
    if (!tab) return;

    if (tab.maximizedSessionId && state.sessions.has(tab.maximizedSessionId)) {
      root.appendChild(mountLeaf(tab.maximizedSessionId, tab));
    } else {
      root.appendChild(buildSplitDom(tab.tree, tab));
    }

    setActivePane(tab.activeSessionId);
    // Double-rAF guarantees layout has painted before fitting xterm
    requestAnimationFrame(() => {
      fitAllVisible();
      const activeEntry = state.sessions.get(tab.activeSessionId);
      if (activeEntry) activeEntry.term.focus();
    });
  }

  function mountLeaf(sessionId, tab) {
    const entry = state.sessions.get(sessionId);
    if (!entry) return document.createElement('div');
    entry.wrapperEl.classList.toggle('active', tab.activeSessionId === sessionId);
    entry.wrapperEl.classList.toggle('broadcast', !!tab.broadcast);

    if (!entry.opened) {
      entry.opened = true;
      // Open xterm on next tick after attached to DOM, then flush any early output
      requestAnimationFrame(() => {
        entry.term.open(entry.hostEl);
        if (entry.pendingData && entry.pendingData.length) {
          entry.pendingData.forEach(chunk => entry.term.write(chunk));
          entry.pendingData = [];
        }
        fitSession(sessionId, true);
      });
    }
    return entry.wrapperEl;
  }

  function buildSplitDom(node, tab) {
    if (node.type === 'leaf') {
      return mountLeaf(node.sessionId, tab);
    }

    const container = document.createElement('div');
    container.className = `split-container ${node.direction}`;

    const firstWrap = document.createElement('div');
    firstWrap.className = 'split-child';
    firstWrap.style.flex = `${node.ratio} 1 0%`;
    firstWrap.appendChild(buildSplitDom(node.first, tab));

    const divider = document.createElement('div');
    divider.className = 'split-divider';

    const secondWrap = document.createElement('div');
    secondWrap.className = 'split-child';
    secondWrap.style.flex = `${1 - node.ratio} 1 0%`;
    secondWrap.appendChild(buildSplitDom(node.second, tab));

    divider.onmousedown = e => {
      e.preventDefault();
      divider.classList.add('dragging');
      const rect = container.getBoundingClientRect();

      const onMove = ev => {
        let ratio = node.direction === 'horizontal'
          ? (ev.clientX - rect.left) / rect.width
          : (ev.clientY - rect.top) / rect.height;
        ratio = Math.max(0.15, Math.min(0.85, ratio));
        node.ratio = ratio;
        firstWrap.style.flex = `${ratio} 1 0%`;
        secondWrap.style.flex = `${1 - ratio} 1 0%`;
        fitAllVisible();
      };

      const onUp = () => {
        divider.classList.remove('dragging');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        fitAllVisible();
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    };

    container.appendChild(firstWrap);
    container.appendChild(divider);
    container.appendChild(secondWrap);
    return container;
  }

  // ==================== QUICK CONNECT ADDRESS BAR ====================
  let askPopoverIndex = 0;
  let askPopoverHost = '';
  let askPopoverPort = 0;

  function parseQuickConnectInput(raw) {
    let text = raw.trim();
    let explicitProto = null;

    if (/^telnet:\/\//i.test(text)) { explicitProto = 'Telnet'; text = text.replace(/^telnet:\/\//i, ''); }
    else if (/^ssh:\/\//i.test(text)) { explicitProto = 'Ssh'; text = text.replace(/^ssh:\/\//i, ''); }
    else if (/^tcp:\/\//i.test(text)) { explicitProto = 'RawTcp'; text = text.replace(/^tcp:\/\//i, ''); }
    else if (/^rdp:\/\//i.test(text)) { explicitProto = 'Rdp'; text = text.replace(/^rdp:\/\//i, ''); }
    else if (/^https?:\/\//i.test(text)) { explicitProto = 'Web'; }
    else if (/^web:\/\//i.test(text)) { explicitProto = 'Web'; text = text.replace(/^web:\/\//i, ''); }
    else if (/^telnet\s+/i.test(text)) { explicitProto = 'Telnet'; text = text.replace(/^telnet\s+/i, '').trim(); }
    else if (/^ssh\s+/i.test(text)) { explicitProto = 'Ssh'; text = text.replace(/^ssh\s+/i, '').trim(); }
    else if (/^rdp\s+/i.test(text)) { explicitProto = 'Rdp'; text = text.replace(/^rdp\s+/i, '').trim(); }

    if (explicitProto === 'Web' && /^https?:\/\//i.test(text)) {
      return { explicitProto: 'Web', username: '', host: text, port: 0 };
    }

    let username = '';
    if (text.includes('@')) {
      const [u, rest] = text.split('@');
      username = u.trim();
      text = rest.trim();
    }

    let host = text;
    let port = 0;
    const colonIdx = text.lastIndexOf(':');
    if (colonIdx > 0) {
      const pNum = parseInt(text.slice(colonIdx + 1), 10);
      if (!isNaN(pNum) && pNum > 0 && pNum <= 65535) {
        host = text.slice(0, colonIdx).trim();
        port = pNum;
      }
    }

    return { explicitProto, username, host, port };
  }

  async function triggerQuickConnect() {
    const input = document.getElementById('qc-input');
    const raw = input.value.trim();
    if (!raw) {
      window.AuraModals.openNewConnectionModal(appApi);
      return;
    }

    const parsed = parseQuickConnectInput(raw);
    if (!parsed.host) return;

    const mode = state.settings.quickConnectMode || 'Ask';
    const targetProto = parsed.explicitProto || (mode === 'Ask' ? null : mode);

    if (targetProto) {
      hideAskPopover();
      input.value = '';
      await openConnection({
        protocol: targetProto,
        host: parsed.host,
        port: parsed.port,
        username: parsed.username
      }, 'tab');
    } else {
      await showAskPopover(parsed.host, parsed.port, parsed.username);
    }
  }

  async function showAskPopover(host, port, username) {
    askPopoverHost = host;
    askPopoverPort = port;
    askPopoverIndex = 0;

    const options = [
      { proto: 'Telnet', label: 'Telnet', defPort: port || 23, match: '' },
      { proto: 'Ssh', label: 'SSH', defPort: port || 22, match: '' },
      { proto: 'Rdp', label: 'RDP', defPort: port || 3389, match: 'Удалённый рабочий стол' },
      { proto: 'Web', label: 'Web', defPort: port || 443, match: 'Открыть в браузере (HTTPS)' },
      { proto: 'RawTcp', label: 'Raw TCP', defPort: port || 80, match: '' }
    ];

    // Query live auto-login matches for Telnet, SSH, and RDP
    for (const opt of options.slice(0, 3)) {
      try {
        const m = await rpc('testSubnetMatch', { host, protocol: opt.proto });
        if (m.source === 'Bookmark' && m.username) opt.match = `★ Закладка «${m.ruleName}» (${m.username})`;
        else if (m.source === 'SubnetRule' && m.username) opt.match = opt.proto === 'Rdp'
          ? `✓ Логин RDP: ${m.matchedPattern} (${m.username})`
          : `✓ Автологин: ${m.matchedPattern} (${m.username})`;
      } catch {}
    }

    const pop = document.getElementById('qc-ask-popover');
    const renderPop = () => {
      pop.innerHTML = `
        <div class="qc-ask-header">
          <span>Выберите протокол для <span class="qc-ask-host">${esc(host)}</span></span>
          <span style="font-size:11px;">↑↓ Enter • Esc</span>
        </div>
        ${options.map((o, idx) => `
          <div class="qc-ask-option ${idx === askPopoverIndex ? 'selected' : ''}" data-idx="${idx}">
            <div class="qc-ask-left">
              <span class="qc-ask-badge">${o.label}</span>
              <span style="font-family:var(--font-mono);font-size:12px;">${esc(host)}:${o.defPort}</span>
            </div>
            <span class="qc-ask-match">${esc(o.match)}</span>
          </div>
        `).join('')}
      `;

      pop.querySelectorAll('.qc-ask-option').forEach(el => {
        el.onclick = async () => {
          const opt = options[parseInt(el.dataset.idx, 10)];
          hideAskPopover();
          document.getElementById('qc-input').value = '';
          await openConnection({ protocol: opt.proto, host, port: opt.defPort, username }, 'tab');
        };
      });
    };

    pop._options = options;
    pop._username = username;
    pop._render = renderPop;
    renderPop();

    // Position cleanly via fixed viewport coordinates so titlebar zoom/overflow can NEVER clip it
    const barRect = document.getElementById('qc-wrap').getBoundingClientRect();
    const scale = parseFloat(state.settings.uiScale) || 1.0;
    pop.style.left = Math.max(8, barRect.left / scale) + 'px';
    pop.style.top = ((barRect.bottom + 6) / scale) + 'px';
    pop.style.width = Math.max(340, barRect.width / scale) + 'px';
    pop.style.display = '';
  }

  function hideAskPopover() {
    const pop = document.getElementById('qc-ask-popover');
    pop.style.display = 'none';
  }

  // ==================== SIDEBAR RENDERING ====================
  function getAllBookmarkGroups() {
    const names = [];
    const seen = new Set();
    const add = g => {
      const clean = (g || 'Общие').trim() || 'Общие';
      const key = clean.toLowerCase();
      if (!seen.has(key)) { seen.add(key); names.push(clean); }
    };
    (state.settings.bookmarkGroups || []).forEach(g => add(g));
    (state.bookmarks || []).forEach(b => { if (!b.isPinned) add(b.group); });
    return names;
  }

  function getProfiles() {
    let list = Array.isArray(state.settings.profiles) ? state.settings.profiles.slice() : [];
    if (!list.some(p => (p.id || '').toLowerCase() === 'default')) {
      list.unshift({ id: 'default', name: 'Основной', color: '#4F8CFF' });
    }
    return list;
  }

  function getActiveProfileId() {
    const list = getProfiles();
    const cur = (state.settings.activeProfileId || 'default').trim();
    return list.some(p => p.id.toLowerCase() === cur.toLowerCase()) ? cur : 'default';
  }

  function matchesActiveProfile(item) {
    const active = getActiveProfileId().toLowerCase();
    const pid = (item && item.profileId ? String(item.profileId).trim() : '') || 'default';
    return pid === '*' || pid.toLowerCase() === active;
  }

  function switchProfile(profileId) {
    const list = getProfiles();
    const target = list.find(p => p.id.toLowerCase() === String(profileId || 'default').toLowerCase());
    if (!target) return;
    state.settings.activeProfileId = target.id;
    renderProfileBar();
    renderBookmarks();
    renderSubnets();
    renderMacros();
    saveSettingsDebounced();
    const testerIpEl = document.getElementById('tester-ip');
    if (testerIpEl && testerIpEl.value.trim()) testerIpEl.dispatchEvent(new Event('input'));
    toast(`Профиль: «${target.name}»`, 'info');
  }

  function renderProfileBar() {
    const list = getProfiles();
    const activeId = getActiveProfileId();
    const active = list.find(p => p.id.toLowerCase() === activeId.toLowerCase()) || list[0];
    const dot = document.getElementById('profile-active-dot');
    const nameEl = document.getElementById('profile-active-name');
    const dd = document.getElementById('profile-dropdown');
    if (dot) dot.style.background = active.color || '#4F8CFF';
    if (nameEl) nameEl.textContent = active.name || 'Основной';
    if (!dd) return;

    const countFor = pid => {
      const low = pid.toLowerCase();
      const bmCnt = (state.bookmarks || []).filter(b => ((b.profileId || 'default').toLowerCase() === low || b.profileId === '*')).length;
      const macCnt = (state.macros || []).filter(m => ((m.profileId || 'default').toLowerCase() === low || m.profileId === '*')).length;
      return `${bmCnt} IP · ${macCnt} мкр`;
    };

    dd.innerHTML = list.map(p => `
      <div class="profile-dd-item ${p.id.toLowerCase() === activeId.toLowerCase() ? 'active' : ''}" data-prof-id="${esc(p.id)}">
        <span class="profile-dot" style="background:${esc(p.color || '#4F8CFF')};"></span>
        <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(p.name)}</span>
        <span class="profile-dd-cnt">${countFor(p.id)}</span>
      </div>
    `).join('') + `
      <div class="profile-dd-sep"></div>
      <div class="profile-dd-item" data-prof-act="manage" style="color:var(--accent);font-weight:600;">
        <span>⚙</span><span>Управление профилями…</span>
      </div>
    `;

    dd.querySelectorAll('[data-prof-id]').forEach(el => {
      el.onclick = e => {
        e.stopPropagation();
        dd.style.display = 'none';
        switchProfile(el.dataset.profId);
      };
    });
    const mng = dd.querySelector('[data-prof-act="manage"]');
    if (mng) {
      mng.onclick = e => {
        e.stopPropagation();
        dd.style.display = 'none';
        window.AuraModals.openProfilesModal(appApi);
      };
    }
  }

  let activeBmFlashId = null;
  let activeBmFlashTimer = null;
  let activeRecentFlashKey = null;
  let activeRecentFlashTimer = null;

  function triggerRecentFlash(key) {
    activeRecentFlashKey = key;
    clearTimeout(activeRecentFlashTimer);
    activeRecentFlashTimer = setTimeout(() => {
      activeRecentFlashKey = null;
      document.querySelectorAll('.recent-card.bm-launch-glow').forEach(x => x.classList.remove('bm-launch-glow'));
    }, 780);
  }

  function triggerBookmarkFlash(bmId) {
    activeBmFlashId = bmId;
    clearTimeout(activeBmFlashTimer);
    const el = document.querySelector(`[data-bm-id="${CSS.escape(bmId)}"]`);
    if (el) {
      el.classList.remove('bm-launch-glow');
      void el.offsetWidth;
      el.classList.add('bm-launch-glow');
    }
    activeBmFlashTimer = setTimeout(() => {
      activeBmFlashId = null;
      document.querySelectorAll('.bm-launch-glow').forEach(x => x.classList.remove('bm-launch-glow'));
    }, 780);
  }

  function renderBookmarks() {
    const list = document.getElementById('bookmarks-list');
    const q = (document.getElementById('search-bookmarks').value || '').trim().toLowerCase();

    const filtered = state.bookmarks.filter(b =>
      matchesActiveProfile(b) &&
      (!q || b.name.toLowerCase().includes(q) || b.host.toLowerCase().includes(q) || (b.group || '').toLowerCase().includes(q) || (b.notes || '').toLowerCase().includes(q))
    );

    const pinned = filtered.filter(b => b.isPinned);
    const others = filtered.filter(b => !b.isPinned);

    let html = '';

    const canReorder = !q;
    const explicitGroups = Array.isArray(state.settings.bookmarkGroups) ? state.settings.bookmarkGroups : [];
    const collapsedSet = new Set(Array.isArray(state.settings.collapsedBookmarkGroups) ? state.settings.collapsedBookmarkGroups : []);

    const renderItem = (b, groupName) => {
      const hasColor = !!(b.color && b.color.trim());
      const colorStyle = hasColor ? `border-left-color:${esc(b.color)};` : '';
      const isFlashing = activeBmFlashId === b.id;
      return `
      <div class="list-card ${hasColor ? 'has-color' : ''} ${isFlashing ? 'bm-launch-glow' : ''}" data-bm-id="${esc(b.id)}" data-bm-group="${esc(groupName || b.group || 'Общие')}" style="${colorStyle}" draggable="false">
        <div class="list-card-top">
          <div class="list-card-title">
            ${canReorder ? `<span class="drag-handle" title="Потяните, чтобы изменить порядок или перенести в другую группу">⋮⋮</span>` : ''}
            ${hasColor ? `<span class="color-dot" style="background:${esc(b.color)}"></span>` : ''}
            <span>${b.isPinned ? '★ ' : ''}${esc(b.name)}</span>
          </div>
          <div class="list-card-actions">
            <button class="mini-btn" data-bm-act="split" title="Открыть в сплит-окне">◫</button>
            <button class="mini-btn" data-bm-act="edit" title="Редактировать">✎</button>
            <button class="mini-btn del" data-bm-act="del" title="Удалить">✕</button>
          </div>
        </div>
        ${b.notes ? `<div class="list-card-desc">${esc(b.notes)}</div>` : ''}
        <div class="list-card-sub">
          <span class="pill">${esc(b.protocol === 'Local' ? 'Shell' : b.protocol)}</span>
          <span>${b.protocol === 'Local'
            ? esc(b.workingDirectory ? b.workingDirectory.replace(/^.*[\\/]/, '📂 ') : (b.shellCommand || b.host || 'Shell'))
            : `${esc(b.host)}${b.port ? ':' + b.port : ''}`}</span>
          ${b.username ? `<span class="pill green">${esc(b.username)}</span>` : ''}
          ${b.startupCommands && b.startupCommands.trim() ? `<span class="pill" title="Команды при старте">⚡</span>` : ''}
          ${(() => {
            if (!b.jumpHostBookmarkId) return '';
            const jb = (state.bookmarks || []).find(x => x.id === b.jumpHostBookmarkId);
            return jb ? `<span class="pill amber" title="Подключение через Jump Host «${esc(jb.name)}»">↪ ${esc(jb.name)}</span>` : '';
          })()}
          ${(() => {
            if (!b.postLoginMacroId) return '';
            if (b.postLoginMacroId === '__inline__') {
              const cnt = Array.isArray(b.inlinePostLoginMacroSteps) ? b.inlinePostLoginMacroSteps.length : 0;
              return cnt ? `<span class="pill" title="Внутренний кастомный макрос закладки (${cnt} шагов)">✨ Макрос (${cnt})</span>` : '';
            }
            const m = state.macros.find(x => x.id === b.postLoginMacroId);
            return m ? `<span class="pill">▶ ${esc(m.name)}</span>` : '';
          })()}
        </div>
      </div>
    `;
    };

    // Build collapsible bookmark groups for non-pinned bookmarks FIRST (so bmGroups is initialized before rendering pinned/drop-hint!)
    const bmGroups = [];
    const bmGroupMap = new Map();
    const ensureBmGroup = rawName => {
      const name = (rawName || 'Общие').trim() || 'Общие';
      const key = name.toLowerCase();
      if (!bmGroupMap.has(key)) {
        const g = { name, key, items: [] };
        bmGroupMap.set(key, g);
        bmGroups.push(g);
      }
      return bmGroupMap.get(key);
    };

    if (!q) {
      explicitGroups.forEach(g => ensureBmGroup(g));
    } else {
      const matchedKeys = new Set(others.map(b => ((b.group || 'Общие').trim() || 'Общие').toLowerCase()));
      explicitGroups.forEach(g => {
        if (matchedKeys.has((g || '').trim().toLowerCase())) ensureBmGroup(g);
      });
    }
    others.forEach(b => ensureBmGroup(b.group).items.push(b));

    if (pinned.length) {
      html += `<div class="section-label bm-pin-dropzone" data-bm-pin-zone="1" title="Перетащите сюда закладку из группы, чтобы вынести её наверх">★ Закреплённые</div>` + pinned.map(b => renderItem(b, b.group)).join('');
    } else if (canReorder && bmGroups.length) {
      html += `<div class="bm-unpin-drop-hint bm-pin-dropzone" data-bm-pin-zone="1">★ Перетащите сюда, чтобы вытащить из группы наверх</div>`;
    }

    if (bmGroups.length) {
      html += bmGroups.map(g => {
        const isCollapsed = !q && collapsedSet.has(g.name);
        const isEmpty = g.items.length === 0;
        const itemsHtml = isEmpty
          ? `<div class="macro-group-empty">Пустая группа — перетащите сюда закладку или нажмите ＋</div>`
          : g.items.map(b => renderItem(b, g.name)).join('');

        return `
          <div class="macro-group bm-group ${isCollapsed ? 'collapsed' : ''}" data-bm-folder="${esc(g.name)}" draggable="false">
            <div class="macro-group-header" data-bm-folder-header="${esc(g.name)}" title="Нажмите, чтобы свернуть или развернуть группу закладок">
              ${canReorder ? `<span class="drag-handle bm-grp-drag-handle" title="Потяните, чтобы поменять порядок групп">⋮⋮</span>` : ''}
              <span class="macro-group-chevron">▾</span>
              <svg class="macro-group-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
              <span class="macro-group-name">${esc(g.name)}</span>
              <span class="macro-group-count">${g.items.length}</span>
              <div class="macro-group-actions">
                ${!isEmpty ? `<button class="mini-btn play" data-bmgrp-act="open-all" title="Открыть все хосты группы во вкладках (${g.items.length})">▶</button>` : ''}
                <button class="mini-btn" data-bmgrp-act="add" title="Добавить закладку в эту группу">＋</button>
                <button class="mini-btn" data-bmgrp-act="rename" title="Переименовать группу">✎</button>
                ${isEmpty ? `<button class="mini-btn del" data-bmgrp-act="del" title="Удалить пустую группу">✕</button>` : ''}
              </div>
            </div>
            <div class="macro-group-collapse"><div class="macro-group-items">${itemsHtml}</div></div>
          </div>
        `;
      }).join('');
    }

    if (!filtered.length && !bmGroups.length) {
      html += `<div class="empty-hint">Закладок пока нет.<br>Вы можете подключаться к любому IP через быстрый коннект сверху или сохранить отдельные хосты здесь.</div>`;
    }

    const maxRecent = state.settings.maxRecentHosts === 0 ? 0 : (state.settings.maxRecentHosts || 15);
    if (maxRecent > 0 && state.recentHosts && state.recentHosts.length && !q) {
      html += `
        <div class="section-label-row">
          <span>Недавние подключения</span>
          <button class="section-clear-btn" id="btn-clear-recent" title="Очистить все недавние подключения">Очистить всё</button>
        </div>
      `;
      html += state.recentHosts.slice(0, maxRecent).map((r, i) => {
        const rKey = `${r.protocol}|${r.host}|${r.port}`;
        const isFlashing = activeRecentFlashKey === rKey;
        return `
        <div class="list-card recent-card ${isFlashing ? 'bm-launch-glow' : ''}" data-recent-idx="${i}">
          <div class="list-card-top">
            <div class="list-card-title" style="font-size:0.9rem;font-weight:500;">${esc(r.host)}:${r.port}</div>
            <span class="pill muted recent-proto-pill">${esc(r.protocol)}</span>
            <div class="recent-actions">
              <button class="mini-btn recent-star-btn" data-recent-bm="${i}" title="Добавить в закладки">☆</button>
              <button class="mini-btn del recent-del-btn" data-recent-del="${i}" title="Удалить из недавних">✕</button>
            </div>
          </div>
        </div>
      `;
      }).join('');
    }

    list.innerHTML = html;

    async function persistBookmarkOrder() {
      const ids = state.bookmarks.map(b => b.id);
      try { localStorage.setItem('auraterm_bm_order', JSON.stringify(ids)); } catch {}
      renderBookmarks();
      try {
        const res = await rpc('reorderBookmarks', { ids });
        if (res && res.bookmarks) applyState(res);
      } catch {}
    }

    let dragBmId = null;
    let dragBmFolderName = null;

    function reorderBmGroups(fromName, toName) {
      if (!fromName || !toName || fromName === toName) return;
      const order = bmGroups.map(g => g.name);
      const fromIdx = order.indexOf(fromName);
      const toIdx = order.indexOf(toName);
      if (fromIdx < 0 || toIdx < 0) return;
      const [moved] = order.splice(fromIdx, 1);
      order.splice(toIdx, 0, moved);
      state.settings.bookmarkGroups = order;
      renderBookmarks();
      saveSettingsDebounced();
    }

    async function moveBookmarkToGroup(bmId, targetGroup) {
      const bm = state.bookmarks.find(b => b.id === bmId);
      if (!bm) return;
      const curGroup = (bm.group || 'Общие').trim() || 'Общие';
      if (curGroup === targetGroup && !bm.isPinned) return;
      try {
        const res = await rpc('saveBookmark', {
          id: bm.id,
          name: bm.name,
          host: bm.host,
          port: bm.port,
          protocol: bm.protocol,
          username: bm.username || '',
          passwordChanged: false,
          privateKeyPath: bm.privateKeyPath || '',
          group: targetGroup,
          isPinned: false,
          color: bm.color || '',
          notes: bm.notes || '',
          postLoginMacroId: bm.postLoginMacroId || '',
          postLoginMacroDelayMs: bm.postLoginMacroDelayMs || 700,
          jumpHostBookmarkId: bm.jumpHostBookmarkId || '',
          serialBaudRate: bm.serialBaudRate || 115200
        });
        applyState(res);
        toast(`Закладка «${bm.name}» перенесена в «${targetGroup}»`, 'info');
      } catch (e) {
        toast(e.message, 'error');
      }
    }

    async function moveBookmarkToPinned(bmId) {
      const bm = state.bookmarks.find(b => b.id === bmId);
      if (!bm || bm.isPinned) return;
      try {
        const res = await rpc('saveBookmark', {
          id: bm.id,
          name: bm.name,
          host: bm.host,
          port: bm.port,
          protocol: bm.protocol,
          username: bm.username || '',
          passwordChanged: false,
          privateKeyPath: bm.privateKeyPath || '',
          group: bm.group || 'Общие',
          isPinned: true,
          color: bm.color || '',
          notes: bm.notes || '',
          postLoginMacroId: bm.postLoginMacroId || '',
          postLoginMacroDelayMs: bm.postLoginMacroDelayMs || 700,
          jumpHostBookmarkId: bm.jumpHostBookmarkId || '',
          serialBaudRate: bm.serialBaudRate || 115200
        });
        applyState(res);
        toast(`Закладка «${bm.name}» вынесена из группы наверх`, 'info');
      } catch (e) {
        toast(e.message, 'error');
      }
    }

    const pinZone = list.querySelector('[data-bm-pin-zone="1"]');
    if (pinZone && canReorder) {
      pinZone.addEventListener('dragover', e => {
        if (!dragBmId) return;
        e.preventDefault();
        pinZone.classList.add('drag-over-folder');
      });
      pinZone.addEventListener('dragleave', () => pinZone.classList.remove('drag-over-folder'));
      pinZone.addEventListener('drop', e => {
        e.preventDefault();
        pinZone.classList.remove('drag-over-folder');
        if (!dragBmId) return;
        moveBookmarkToPinned(dragBmId);
      });
    }

    list.querySelectorAll('[data-bm-folder-header]').forEach(hdr => {
      const folderName = hdr.dataset.bmFolderHeader;
      const groupEl = hdr.closest('.bm-group');

      hdr.onclick = () => {
        if (!Array.isArray(state.settings.collapsedBookmarkGroups)) state.settings.collapsedBookmarkGroups = [];
        const idx = state.settings.collapsedBookmarkGroups.indexOf(folderName);
        if (idx >= 0) {
          state.settings.collapsedBookmarkGroups.splice(idx, 1);
          groupEl.classList.remove('collapsed');
        } else {
          state.settings.collapsedBookmarkGroups.push(folderName);
          groupEl.classList.add('collapsed');
        }
        saveSettingsDebounced();
      };

      const openAllBtn = hdr.querySelector('[data-bmgrp-act="open-all"]');
      if (openAllBtn) {
        openAllBtn.onclick = e => {
          e.stopPropagation();
          const grpObj = bmGroups.find(x => x.name === folderName);
          const targets = grpObj ? grpObj.items.slice() : [];
          if (!targets.length) return;
          const runOpen = async () => {
            for (const bm of targets) {
              try {
                await openConnection({ bookmarkId: bm.id, protocol: bm.protocol, host: bm.host, port: bm.port, shellCommand: bm.shellCommand, workingDirectory: bm.workingDirectory, startupCommands: bm.startupCommands }, 'tab');
              } catch {}
            }
            toast(`Открыто подключений из «${folderName}»: ${targets.length}`, 'success');
          };
          if (targets.length > 6) {
            window.AuraModals.openConfirmModal(
              `Открыть всю группу «${folderName}»?`,
              `Будет открыто сразу ${targets.length} подключений в новых вкладках.`,
              `▶ Открыть все (${targets.length})`,
              runOpen
            );
          } else {
            runOpen();
          }
        };
      }

      const addBtn = hdr.querySelector('[data-bmgrp-act="add"]');
      if (addBtn) {
        addBtn.onclick = e => {
          e.stopPropagation();
          window.AuraModals.openBookmarkModal(appApi, null, { group: folderName });
        };
      }

      const renBtn = hdr.querySelector('[data-bmgrp-act="rename"]');
      if (renBtn) {
        renBtn.onclick = e => {
          e.stopPropagation();
          window.AuraModals.openTextPromptModal('Переименовать группу закладок', 'Новое название группы:', folderName, async newName => {
            if (!newName || newName === folderName) return;
            try {
              const res = await rpc('renameBookmarkGroup', { oldName: folderName, newName });
              applyState(res);
              toast(`Группа закладок переименована в «${newName}»`, 'success');
            } catch (err) { toast(err.message, 'error'); }
          });
        };
      }

      const delBtn = hdr.querySelector('[data-bmgrp-act="del"]');
      if (delBtn) {
        delBtn.onclick = e => {
          e.stopPropagation();
          state.settings.bookmarkGroups = (state.settings.bookmarkGroups || []).filter(g => g !== folderName);
          state.settings.collapsedBookmarkGroups = (state.settings.collapsedBookmarkGroups || []).filter(g => g !== folderName);
          renderBookmarks();
          saveSettingsDebounced();
          toast(`Пустая группа «${folderName}» удалена`, 'info');
        };
      }

      if (canReorder) {
        const gHandle = hdr.querySelector('.bm-grp-drag-handle');
        if (gHandle) {
          gHandle.addEventListener('mousedown', () => { groupEl.draggable = true; });
          gHandle.addEventListener('click', e => e.stopPropagation());
        }
        groupEl.addEventListener('mouseup', () => { groupEl.draggable = false; });
        groupEl.addEventListener('dragstart', e => {
          if (dragBmId) return;
          if (!groupEl.draggable) { e.preventDefault(); return; }
          dragBmFolderName = folderName;
          groupEl.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
        });
        groupEl.addEventListener('dragend', () => {
          dragBmFolderName = null;
          groupEl.draggable = false;
          list.querySelectorAll('.bm-group').forEach(g => g.classList.remove('dragging', 'drag-over-group'));
          list.querySelectorAll('.drag-over-folder').forEach(el => el.classList.remove('drag-over-folder'));
        });
        groupEl.addEventListener('dragover', e => {
          if (dragBmFolderName && dragBmFolderName !== folderName) {
            e.preventDefault();
            list.querySelectorAll('.bm-group').forEach(g => g.classList.remove('drag-over-group'));
            groupEl.classList.add('drag-over-group');
          }
        });
        groupEl.addEventListener('drop', e => {
          if (dragBmFolderName && dragBmFolderName !== folderName) {
            e.preventDefault();
            e.stopPropagation();
            groupEl.classList.remove('drag-over-group');
            reorderBmGroups(dragBmFolderName, folderName);
          }
        });
        hdr.addEventListener('dragover', e => {
          if (dragBmFolderName && dragBmFolderName !== folderName) {
            e.preventDefault();
            list.querySelectorAll('.bm-group').forEach(g => g.classList.remove('drag-over-group'));
            groupEl.classList.add('drag-over-group');
            return;
          }
          if (!dragBmId) return;
          e.preventDefault();
          list.querySelectorAll('.drag-over-folder').forEach(el => el.classList.remove('drag-over-folder'));
          hdr.classList.add('drag-over-folder');
        });
        hdr.addEventListener('dragleave', () => hdr.classList.remove('drag-over-folder'));
        hdr.addEventListener('drop', e => {
          if (dragBmFolderName && dragBmFolderName !== folderName) {
            e.preventDefault();
            e.stopPropagation();
            groupEl.classList.remove('drag-over-group');
            reorderBmGroups(dragBmFolderName, folderName);
            return;
          }
          e.preventDefault();
          hdr.classList.remove('drag-over-folder');
          if (!dragBmId) return;
          moveBookmarkToGroup(dragBmId, folderName);
        });
      }
    });

    list.querySelectorAll('[data-bm-id]').forEach(card => {
      const id = card.dataset.bmId;
      const targetBmGroup = card.dataset.bmGroup || 'Общие';
      const bm = state.bookmarks.find(b => b.id === id);
      card.onclick = () => {
        triggerBookmarkFlash(id);
        openConnection({ bookmarkId: id, protocol: bm.protocol, host: bm.host, port: bm.port, shellCommand: bm.shellCommand, workingDirectory: bm.workingDirectory, startupCommands: bm.startupCommands }, 'tab');
      };
      card.querySelector('[data-bm-act="split"]').onclick = e => {
        e.stopPropagation();
        triggerBookmarkFlash(id);
        openConnection({ bookmarkId: id, protocol: bm.protocol, host: bm.host, port: bm.port, shellCommand: bm.shellCommand, workingDirectory: bm.workingDirectory, startupCommands: bm.startupCommands }, 'split-h');
      };
      card.querySelector('[data-bm-act="edit"]').onclick = e => {
        e.stopPropagation();
        window.AuraModals.openBookmarkModal(appApi, bm);
      };
      card.querySelector('[data-bm-act="del"]').onclick = e => {
        e.stopPropagation();
        window.AuraModals.openConfirmModal(
          'Удалить закладку?',
          `Удалить сохранённый хост «${bm.name}» (${bm.host})?`,
          '🗑 Удалить закладку',
          async () => {
            const res = await rpc('deleteBookmark', { id });
            applyState(res);
            toast('Закладка удалена', 'info');
          }
        );
      };

      const upBtn = card.querySelector('[data-bm-act="up"]');
      if (upBtn) {
        upBtn.onclick = e => {
          e.stopPropagation();
          const i = state.bookmarks.findIndex(b => b.id === id);
          if (i > 0) {
            [state.bookmarks[i - 1], state.bookmarks[i]] = [state.bookmarks[i], state.bookmarks[i - 1]];
            persistBookmarkOrder();
          }
        };
      }
      const downBtn = card.querySelector('[data-bm-act="down"]');
      if (downBtn) {
        downBtn.onclick = e => {
          e.stopPropagation();
          const i = state.bookmarks.findIndex(b => b.id === id);
          if (i >= 0 && i < state.bookmarks.length - 1) {
            [state.bookmarks[i + 1], state.bookmarks[i]] = [state.bookmarks[i], state.bookmarks[i + 1]];
            persistBookmarkOrder();
          }
        };
      }

      if (canReorder) {
        const handle = card.querySelector('.drag-handle');
        if (handle) {
          handle.addEventListener('mousedown', () => { card.draggable = true; });
          handle.addEventListener('click', e => e.stopPropagation());
        }
        card.addEventListener('mouseup', () => { card.draggable = false; });
        card.addEventListener('dragstart', e => {
          if (!card.draggable) { e.preventDefault(); return; }
          dragBmId = id;
          card.classList.add('dragging');
          list.classList.add('bm-dragging-active');
          e.dataTransfer.effectAllowed = 'move';
        });
        card.addEventListener('dragend', () => {
          dragBmId = null;
          card.draggable = false;
          list.classList.remove('bm-dragging-active');
          list.querySelectorAll('.list-card').forEach(c => c.classList.remove('dragging', 'drag-over'));
          list.querySelectorAll('.drag-over-folder').forEach(c => c.classList.remove('drag-over-folder'));
        });
        card.addEventListener('dragover', e => {
          if (!dragBmId || dragBmId === id) return;
          e.preventDefault();
          list.querySelectorAll('.list-card').forEach(c => c.classList.remove('drag-over'));
          card.classList.add('drag-over');
        });
        card.addEventListener('drop', async e => {
          e.preventDefault();
          card.classList.remove('drag-over');
          if (!dragBmId || dragBmId === id) return;
          const fromIdx = state.bookmarks.findIndex(b => b.id === dragBmId);
          const toIdx = state.bookmarks.findIndex(b => b.id === id);
          if (fromIdx >= 0 && toIdx >= 0) {
            const [moved] = state.bookmarks.splice(fromIdx, 1);
            const curGrp = (moved.group || 'Общие').trim() || 'Общие';
            const targetPinned = !!bm.isPinned;
            const grpChanged = targetPinned
              ? !moved.isPinned
              : (curGrp !== targetBmGroup || moved.isPinned);
            if (grpChanged) {
              moved.group = targetPinned ? (moved.group || 'Общие') : targetBmGroup;
              moved.isPinned = targetPinned;
              try {
                await rpc('saveBookmark', {
                  id: moved.id, name: moved.name, host: moved.host, port: moved.port, protocol: moved.protocol,
                  username: moved.username || '', passwordChanged: false, privateKeyPath: moved.privateKeyPath || '',
                  group: moved.group, isPinned: targetPinned, color: moved.color || '', notes: moved.notes || '',
                  postLoginMacroId: moved.postLoginMacroId || '', postLoginMacroDelayMs: moved.postLoginMacroDelayMs || 700,
                  serialBaudRate: moved.serialBaudRate || 115200
                });
              } catch {}
            }
            state.bookmarks.splice(toIdx, 0, moved);
            persistBookmarkOrder();
          }
        });
      }
    });

    const clearRecentBtn = document.getElementById('btn-clear-recent');
    if (clearRecentBtn) {
      clearRecentBtn.onclick = e => {
        e.stopPropagation();
        window.AuraModals.openConfirmModal(
          'Очистить недавние подключения?',
          'Удалить всю историю недавних подключений? Сохранённые закладки останутся на месте.',
          '🗑 Очистить всё',
          async () => {
            const res = await rpc('clearRecentHosts', {});
            if (res && !res.error) applyState(res);
            toast('Недавние подключения очищены', 'info');
          }
        );
      };
    }

    list.querySelectorAll('[data-recent-idx]').forEach(card => {
      const idx = parseInt(card.dataset.recentIdx, 10);
      const r = state.recentHosts[idx];
      if (!r) return;
      const openAddRecentBookmark = () => {
        window.AuraModals.openBookmarkModal(appApi, {
          name: r.host,
          host: r.host,
          port: r.port || (r.protocol === 'Ssh' ? 22 : 23),
          protocol: r.protocol || 'Telnet',
          isPinned: false,
          color: '#4F8CFF',
          profileId: getActiveProfileId()
        });
      };
      card.onclick = () => {
        triggerRecentFlash(`${r.protocol}|${r.host}|${r.port}`);
        card.classList.add('bm-launch-glow');
        openConnection({ protocol: r.protocol, host: r.host, port: r.port }, 'tab');
      };
      card.oncontextmenu = e => {
        e.preventDefault();
        e.stopPropagation();
        const menu = document.getElementById('context-menu');
        menu.innerHTML = `
          <div class="ctx-item" data-rc="bm"><span>☆ Добавить в закладки…</span></div>
          <div class="ctx-item" data-rc="split"><span>◫ Открыть в сплит-окне</span></div>
          <div class="ctx-sep"></div>
          <div class="ctx-item" data-rc="del" style="color:var(--danger);"><span>✕ Удалить из истории</span></div>
        `;
        menu.style.left = Math.min(e.clientX, window.innerWidth - 230) + 'px';
        menu.style.top = Math.min(e.clientY, window.innerHeight - 160) + 'px';
        menu.classList.remove('hidden');
        menu.querySelectorAll('.ctx-item').forEach(el => {
          el.onclick = async () => {
            menu.classList.add('hidden');
            const act = el.dataset.rc;
            if (act === 'bm') openAddRecentBookmark();
            else if (act === 'split') openConnection({ protocol: r.protocol, host: r.host, port: r.port }, 'split-h');
            else if (act === 'del') {
              const res = await rpc('deleteRecentHost', { host: r.host, port: r.port, protocol: r.protocol });
              if (res && !res.error) applyState(res);
              toast(`Запись ${r.host}:${r.port} удалена из недавних`, 'info');
            }
          };
        });
      };
      const starBtn = card.querySelector('[data-recent-bm]');
      if (starBtn) {
        starBtn.onclick = e => {
          e.stopPropagation();
          openAddRecentBookmark();
        };
      }
      const delBtn = card.querySelector('[data-recent-del]');
      if (delBtn) {
        delBtn.onclick = async e => {
          e.stopPropagation();
          const res = await rpc('deleteRecentHost', { host: r.host, port: r.port, protocol: r.protocol });
          if (res && !res.error) applyState(res);
          toast(`Запись ${r.host}:${r.port} удалена из недавних`, 'info');
        };
      }
    });
  }

  function renderSubnets() {
    const list = document.getElementById('subnets-list');
    const visibleRules = (state.subnetRules || []).filter(r => matchesActiveProfile(r));
    if (!visibleRules.length) {
      list.innerHTML = `<div class="empty-hint">Нет правил подсетей в этом профиле.<br>Добавьте правило, например <b>10.0.0.0/16</b> с логином и паролем, чтобы все IP этой сети авторизовывались автоматически.</div>`;
      return;
    }

    list.innerHTML = visibleRules.map((r, idx) => {
      const scopeLabel = r.applyToAllProtocols
        ? 'Все протоколы'
        : (r.protocols && r.protocols.length ? r.protocols.join(' + ') : 'Не выбран');
      return `
        <div class="list-card" style="opacity:${r.enabled ? 1 : 0.5};" data-sr-id="${esc(r.id)}" draggable="false">
          <div class="list-card-top">
            <div class="list-card-title"><span class="drag-handle" title="Потяните, чтобы изменить порядок">⋮⋮</span>${esc(r.name || r.pattern)}</div>
            <div class="list-card-actions">
              <button class="mini-btn" data-sr-act="edit" title="Редактировать">✎</button>
              <button class="mini-btn del" data-sr-act="del" title="Удалить">✕</button>
            </div>
          </div>
          ${r.notes ? `<div class="list-card-desc">${esc(r.notes)}</div>` : ''}
          <div class="list-card-sub">
            <span class="pill">${esc(r.pattern)}</span>
            <span class="pill amber">${esc(scopeLabel)}</span>
            ${r.username ? `<span class="pill green">${esc(r.username)}</span>` : ''}
            ${(() => {
              if (!r.postLoginMacroId) return '';
              const m = state.macros.find(x => x.id === r.postLoginMacroId);
              return m ? `<span class="pill">▶ ${esc(m.name)}</span>` : '';
            })()}
          </div>
        </div>
      `;
    }).join('');

    async function persistSubnetOrder() {
      const ids = state.subnetRules.map(r => r.id);
      try { localStorage.setItem('auraterm_sr_order', JSON.stringify(ids)); } catch {}
      renderSubnets();
      try {
        const res = await rpc('reorderSubnetRules', { ids });
        if (res && res.subnetRules) applyState(res);
      } catch {}
    }

    let dragSrId = null;

    list.querySelectorAll('[data-sr-id]').forEach(card => {
      const id = card.dataset.srId;
      const rule = state.subnetRules.find(r => r.id === id);
      card.onclick = () => window.AuraModals.openSubnetRuleModal(appApi, rule);
      card.querySelector('[data-sr-act="edit"]').onclick = e => {
        e.stopPropagation();
        window.AuraModals.openSubnetRuleModal(appApi, rule);
      };
      card.querySelector('[data-sr-act="del"]').onclick = e => {
        e.stopPropagation();
        window.AuraModals.openConfirmModal(
          'Удалить правило подсети?',
          `Удалить правило автологина «${rule.name || rule.pattern}» (${rule.pattern})?`,
          '🗑 Удалить правило',
          async () => {
            const res = await rpc('deleteSubnetRule', { id });
            applyState(res);
            toast('Правило подсети удалено', 'info');
          }
        );
      };

      const srHandle = card.querySelector('.drag-handle');
      if (srHandle) {
        srHandle.addEventListener('mousedown', () => { card.draggable = true; });
        srHandle.addEventListener('click', e => e.stopPropagation());
      }
      card.addEventListener('mouseup', () => { card.draggable = false; });
      card.addEventListener('dragstart', e => {
        if (!card.draggable) { e.preventDefault(); return; }
        dragSrId = id;
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
      });
      card.addEventListener('dragend', () => {
        dragSrId = null;
        card.draggable = false;
        list.querySelectorAll('.list-card').forEach(c => c.classList.remove('dragging', 'drag-over'));
      });
      card.addEventListener('dragover', e => {
        if (!dragSrId || dragSrId === id) return;
        e.preventDefault();
        list.querySelectorAll('.list-card').forEach(c => c.classList.remove('drag-over'));
        card.classList.add('drag-over');
      });
      card.addEventListener('drop', e => {
        e.preventDefault();
        card.classList.remove('drag-over');
        if (!dragSrId || dragSrId === id) return;
        const fromIdx = state.subnetRules.findIndex(r => r.id === dragSrId);
        const toIdx = state.subnetRules.findIndex(r => r.id === id);
        if (fromIdx >= 0 && toIdx >= 0) {
          const [moved] = state.subnetRules.splice(fromIdx, 1);
          state.subnetRules.splice(toIdx, 0, moved);
          persistSubnetOrder();
        }
      });
    });
  }

  function getAllMacroFolders() {
    const names = [];
    const seen = new Set();
    const add = f => {
      const clean = (f || 'Общие').trim() || 'Общие';
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        names.push(clean);
      }
    };
    (state.macros || []).filter(m => matchesActiveProfile(m)).forEach(m => add(m.folder));
    (state.settings.macroFolders || []).forEach(f => add(f));
    return names;
  }

  let macroFilterMode = 'all'; // all | macros | snippets
  const runningMacrosBySession = new Map(); // sessionId -> macroId
  const justStoppedMacroAt = new Map();     // macroId -> timestamp ms

  function isMacroRunningForSession(macroId, sessionIds) {
    return sessionIds.some(sid => runningMacrosBySession.get(sid) === macroId);
  }

  function isMacroRunningAnywhere(macroId) {
    for (const mid of runningMacrosBySession.values()) {
      if (mid === macroId) return true;
    }
    return false;
  }

  function renderMacros() {
    const list = document.getElementById('macros-list');
    const q = (document.getElementById('search-macros').value || '').trim().toLowerCase();
    const profileMacros = state.macros.filter(m => matchesActiveProfile(m));
    const snippetCount = profileMacros.filter(m => !!m.insertOnly).length;
    if (snippetCount === 0 && macroFilterMode !== 'all') macroFilterMode = 'all';

    const filtered = profileMacros.filter(m => {
      if (macroFilterMode === 'snippets' && !m.insertOnly) return false;
      if (macroFilterMode === 'macros' && m.insertOnly) return false;
      return !q || m.name.toLowerCase().includes(q) || (m.folder || '').toLowerCase().includes(q) || (m.description || '').toLowerCase().includes(q);
    });

    const explicitFolders = Array.isArray(state.settings.macroFolders) ? state.settings.macroFolders : [];
    const collapsedSet = new Set(Array.isArray(state.settings.collapsedMacroFolders) ? state.settings.collapsedMacroFolders : []);

    // Build ordered category groups — respect saved macroFolders order FIRST!
    const groups = [];
    const groupMap = new Map();
    const ensureGroup = rawName => {
      const name = (rawName || 'Общие').trim() || 'Общие';
      const key = name.toLowerCase();
      if (!groupMap.has(key)) {
        const g = { name, key, items: [] };
        groupMap.set(key, g);
        groups.push(g);
      }
      return groupMap.get(key);
    };

    if (!q) {
      explicitFolders.forEach(f => ensureGroup(f));
    } else {
      const matchedKeys = new Set(filtered.map(m => ((m.folder || 'Общие').trim() || 'Общие').toLowerCase()));
      explicitFolders.forEach(f => {
        if (matchedKeys.has((f || '').trim().toLowerCase())) ensureGroup(f);
      });
    }
    filtered.forEach(m => ensureGroup(m.folder).items.push(m));

    if (!groups.length) {
      list.innerHTML = `<div class="empty-hint">Макросов нет.<br>Создайте многошаговый макрос, добавьте группу или нажмите «● Запись» для записи прямо из терминала.</div>`;
      return;
    }

    const canReorder = !q && macroFilterMode === 'all';
    const isDoubleClick = (state.settings.macroRunClickMode || 'single') === 'double';

    const filterBarHtml = snippetCount > 0 ? `
      <div class="macro-filter-bar">
        <button class="macro-filter-pill ${macroFilterMode === 'all' ? 'active' : ''}" data-mac-filter="all">Все (${profileMacros.length})</button>
        <button class="macro-filter-pill ${macroFilterMode === 'macros' ? 'active' : ''}" data-mac-filter="macros">Макросы (${profileMacros.length - snippetCount})</button>
        <button class="macro-filter-pill ${macroFilterMode === 'snippets' ? 'active' : ''}" data-mac-filter="snippets">📝 Сниппеты (${snippetCount})</button>
      </div>
    ` : '';

    list.innerHTML = filterBarHtml + groups.map(g => {
      const isCollapsed = !q && collapsedSet.has(g.name);
      const isEmpty = g.items.length === 0;
      const itemsHtml = isEmpty
        ? `<div class="macro-group-empty">Пустая группа — перетащите сюда макрос или нажмите ＋</div>`
        : g.items.map(m => {
            const hasColor = !!(m.color && m.color.trim());
            const colorStyle = hasColor ? `border-left-color:${esc(m.color)};` : '';
            const isSnippet = !!m.insertOnly;
            const isRunningNow = isMacroRunningAnywhere(m.id);
            return `
              <div class="list-card macro-card ${hasColor ? 'has-color' : ''} ${isSnippet ? 'is-snippet' : ''} ${isRunningNow ? 'macro-running' : ''}" data-mac-id="${esc(m.id)}" data-mac-folder="${esc(g.name)}" style="${colorStyle}" draggable="false">
                <div class="list-card-top">
                  <div class="list-card-title">
                    ${canReorder ? `<span class="drag-handle" title="Потяните, чтобы изменить порядок или перенести в другую группу">⋮⋮</span>` : ''}
                    ${hasColor ? `<span class="color-dot" style="background:${esc(m.color)};"></span>` : ''}
                    ${isSnippet ? `<span class="macro-snippet-badge" title="Сниппет — вставляет команду в терминал без нажатия Enter">📝</span>` : ''}
                    ${m.requireConfirmation && !isSnippet ? `<span class="macro-danger-badge" title="Опасный макрос — запрашивает подтверждение перед запуском">⚠</span>` : ''}
                    <span style="overflow:hidden;text-overflow:ellipsis;">${esc(m.name)}</span>
                  </div>
                  <div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
                    ${m.clickMode === 'double' && !isDoubleClick ? `<span class="macro-hk-pill" title="Запуск этого макроса: двойной клик">2×</span>` : ''}
                    ${m.clickMode === 'single' && isDoubleClick ? `<span class="macro-hk-pill" title="Запуск этого макроса: одинарный клик">1×</span>` : ''}
                    ${!isSnippet && (m.repeatIntervalSec || 0) > 0 ? `<span class="macro-timer-badge" title="Повтор каждые ${m.repeatIntervalSec}с${(m.repeatDurationSec || 0) > 0 ? ' • ' + (Math.round((m.repeatDurationSec / 60) * 10) / 10) + ' мин' : ' • до Стоп'}">⏱ ${m.repeatIntervalSec}с</span>` : ''}
                    ${m.hotkey ? `<span class="macro-hk-pill">${esc(m.hotkey)}</span>` : ''}
                    <div class="list-card-actions">
                      ${!isSnippet ? `<button class="mini-btn" data-mac-act="timer" title="Запустить по таймеру (интервал и длительность)…"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5"/><path d="M9 2h6"/><path d="M12 2v3"/></svg></button>` : ''}
                      ${!isSnippet ? `<button class="mini-btn" data-mac-act="insert" title="Вставить в строку ввода без Enter (как сниппет)"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg></button>` : ''}
                      <button class="mini-btn" data-mac-act="edit" title="Редактировать">✎</button>
                      <button class="mini-btn del" data-mac-act="del" title="Удалить">✕</button>
                    </div>
                  </div>
                </div>
                ${m.description ? `<div class="list-card-desc">${esc(m.description)}</div>` : ''}
              </div>
            `;
          }).join('');

      return `
        <div class="macro-group ${isCollapsed ? 'collapsed' : ''}" data-folder="${esc(g.name)}" draggable="false">
          <div class="macro-group-header" data-folder-header="${esc(g.name)}" title="Нажмите, чтобы свернуть или развернуть группу">
            ${canReorder ? `<span class="drag-handle grp-drag-handle" title="Потяните, чтобы поменять порядок групп">⋮⋮</span>` : ''}
            <span class="macro-group-chevron">▾</span>
            <svg class="macro-group-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
            <span class="macro-group-name">${esc(g.name)}</span>
            <span class="macro-group-count">${g.items.length}</span>
            <div class="macro-group-actions">
              <button class="mini-btn" data-grp-act="add" title="Добавить макрос в эту группу">＋</button>
              <button class="mini-btn" data-grp-act="rename" title="Переименовать группу">✎</button>
              ${isEmpty ? `<button class="mini-btn del" data-grp-act="del" title="Удалить пустую группу">✕</button>` : ''}
            </div>
          </div>
          <div class="macro-group-collapse"><div class="macro-group-items">${itemsHtml}</div></div>
        </div>
      `;
    }).join('');

    async function persistMacroOrder() {
      const ids = state.macros.map(m => m.id);
      try { localStorage.setItem('auraterm_macro_order', JSON.stringify(ids)); } catch {}
      renderMacros();
      try {
        const res = await rpc('reorderMacros', { ids });
        if (res && res.macros) applyState(res);
      } catch {}
    }

    async function moveMacroToFolder(macroId, targetFolder) {
      const macro = state.macros.find(m => m.id === macroId);
      if (!macro) return;
      const curFolder = (macro.folder || 'Общие').trim() || 'Общие';
      if (curFolder === targetFolder) return;
      macro.folder = targetFolder;
      try {
        const res = await rpc('saveMacro', macro);
        applyState(res);
        toast(`Макрос «${macro.name}» перенесён в «${targetFolder}»`, 'info');
      } catch (e) {
        toast(e.message, 'error');
      }
    }

    let dragId = null;
    let dragFolderName = null;

    function reorderFolderGroups(fromName, toName) {
      if (!fromName || !toName || fromName === toName) return;
      const order = groups.map(g => g.name);
      const fromIdx = order.indexOf(fromName);
      const toIdx = order.indexOf(toName);
      if (fromIdx < 0 || toIdx < 0) return;
      const [moved] = order.splice(fromIdx, 1);
      order.splice(toIdx, 0, moved);
      state.settings.macroFolders = order;
      renderMacros();
      saveSettingsDebounced();
    }

    // Folder header click (collapse/expand), actions, group drag-reorder & macro drop target
    list.querySelectorAll('[data-folder-header]').forEach(hdr => {
      const folderName = hdr.dataset.folderHeader;
      const groupEl = hdr.closest('.macro-group');

      hdr.onclick = () => {
        if (!Array.isArray(state.settings.collapsedMacroFolders)) state.settings.collapsedMacroFolders = [];
        const idx = state.settings.collapsedMacroFolders.indexOf(folderName);
        if (idx >= 0) {
          state.settings.collapsedMacroFolders.splice(idx, 1);
          groupEl.classList.remove('collapsed');
        } else {
          state.settings.collapsedMacroFolders.push(folderName);
          groupEl.classList.add('collapsed');
        }
        saveSettingsDebounced();
      };

      const addBtn = hdr.querySelector('[data-grp-act="add"]');
      if (addBtn) {
        addBtn.onclick = e => {
          e.stopPropagation();
          window.AuraModals.openMacroModal(appApi, null, null, folderName);
        };
      }

      const renBtn = hdr.querySelector('[data-grp-act="rename"]');
      if (renBtn) {
        renBtn.onclick = e => {
          e.stopPropagation();
          window.AuraModals.openTextPromptModal('Переименовать группу макросов', 'Новое название группы:', folderName, async newName => {
            if (!newName || newName === folderName) return;
            try {
              const res = await rpc('renameMacroFolder', { oldName: folderName, newName });
              applyState(res);
              toast(`Группа переименована в «${newName}»`, 'success');
            } catch (err) {
              toast(err.message, 'error');
            }
          });
        };
      }

      const delBtn = hdr.querySelector('[data-grp-act="del"]');
      if (delBtn) {
        delBtn.onclick = e => {
          e.stopPropagation();
          state.settings.macroFolders = (state.settings.macroFolders || []).filter(f => f !== folderName);
          state.settings.collapsedMacroFolders = (state.settings.collapsedMacroFolders || []).filter(f => f !== folderName);
          renderMacros();
          saveSettingsDebounced();
          toast(`Пустая группа «${folderName}» удалена`, 'info');
        };
      }

      if (canReorder) {
        const gHandle = hdr.querySelector('.grp-drag-handle');
        if (gHandle) {
          gHandle.addEventListener('mousedown', () => { groupEl.draggable = true; });
          gHandle.addEventListener('click', e => e.stopPropagation());
        }
        groupEl.addEventListener('mouseup', () => { groupEl.draggable = false; });
        groupEl.addEventListener('dragstart', e => {
          if (dragId) return; // a macro card inside this group is being dragged
          if (!groupEl.draggable) { e.preventDefault(); return; }
          dragFolderName = folderName;
          groupEl.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
        });
        groupEl.addEventListener('dragend', () => {
          dragFolderName = null;
          groupEl.draggable = false;
          list.querySelectorAll('.macro-group').forEach(g => g.classList.remove('dragging', 'drag-over-group'));
          list.querySelectorAll('.drag-over-folder').forEach(el => el.classList.remove('drag-over-folder'));
        });
        groupEl.addEventListener('dragover', e => {
          if (dragFolderName && dragFolderName !== folderName) {
            e.preventDefault();
            list.querySelectorAll('.macro-group').forEach(g => g.classList.remove('drag-over-group'));
            groupEl.classList.add('drag-over-group');
          }
        });
        groupEl.addEventListener('drop', e => {
          if (dragFolderName && dragFolderName !== folderName) {
            e.preventDefault();
            e.stopPropagation();
            groupEl.classList.remove('drag-over-group');
            reorderFolderGroups(dragFolderName, folderName);
          }
        });

        hdr.addEventListener('dragover', e => {
          if (dragFolderName && dragFolderName !== folderName) {
            e.preventDefault();
            list.querySelectorAll('.macro-group').forEach(g => g.classList.remove('drag-over-group'));
            groupEl.classList.add('drag-over-group');
            return;
          }
          if (!dragId) return;
          e.preventDefault();
          list.querySelectorAll('.drag-over-folder').forEach(el => el.classList.remove('drag-over-folder'));
          hdr.classList.add('drag-over-folder');
        });
        hdr.addEventListener('dragleave', () => hdr.classList.remove('drag-over-folder'));
        hdr.addEventListener('drop', e => {
          if (dragFolderName && dragFolderName !== folderName) {
            e.preventDefault();
            e.stopPropagation();
            groupEl.classList.remove('drag-over-group');
            reorderFolderGroups(dragFolderName, folderName);
            return;
          }
          e.preventDefault();
          hdr.classList.remove('drag-over-folder');
          if (!dragId) return;
          moveMacroToFolder(dragId, folderName);
        });
      }
    });

    list.querySelectorAll('[data-mac-filter]').forEach(btn => {
      btn.onclick = () => {
        macroFilterMode = btn.dataset.macFilter || 'all';
        renderMacros();
      };
    });

    // Macro cards click, edit, delete & drag-and-drop (reorder + cross-folder move)
    list.querySelectorAll('[data-mac-id]').forEach(card => {
      const id = card.dataset.macId;
      const targetFolder = card.dataset.macFolder || 'Общие';
      const macro = state.macros.find(m => m.id === id);
      const isSnippet = !!(macro && macro.insertOnly);
      const cardDoubleClick = (macro && (macro.clickMode === 'double' || macro.clickMode === 'single'))
        ? (macro.clickMode === 'double')
        : isDoubleClick;
      const defaultTitle = cardDoubleClick
        ? (isSnippet ? 'Двойной клик — вставить сниппет без Enter' : 'Двойной клик — выполнить макрос')
        : (isSnippet ? 'Клик — вставить сниппет без Enter' : 'Клик — выполнить макрос');
      card.dataset.defaultTitle = defaultTitle;
      card.title = isMacroRunningAnywhere(id) ? 'Выполняется — нажмите, чтобы остановить' : defaultTitle;
      if (cardDoubleClick) {
        card.onclick = () => {
          const tab = getActiveTab();
          const sids = tab ? (document.getElementById('chk-macro-broadcast').checked || tab.broadcast ? collectLeafIds(tab.tree) : [tab.activeSessionId].filter(Boolean)) : [];
          if (isMacroRunningForSession(id, sids)) {
            runMacroById(id);
            return;
          }
          list.querySelectorAll('.list-card').forEach(c => c.style.outline = '');
          card.style.outline = '1.5px solid var(--accent)';
        };
        card.ondblclick = () => runMacroById(id);
      } else {
        card.onclick = () => runMacroById(id);
      }
      const timerBtn = card.querySelector('[data-mac-act="timer"]');
      if (timerBtn) {
        timerBtn.onclick = e => {
          e.stopPropagation();
          if (!macro) return;
          window.AuraModals.openMacroTimerModal(appApi, macro, async (intervalSec, durationSec, saveDefault) => {
            if (saveDefault) {
              const updated = { ...macro, repeatIntervalSec: intervalSec, repeatDurationSec: durationSec };
              try {
                const res = await rpc('saveMacro', updated);
                applyState(res);
              } catch {}
            }
            runMacroById(id, false, { intervalSec, durationSec });
          });
        };
      }
      const insertBtn = card.querySelector('[data-mac-act="insert"]');
      if (insertBtn) {
        insertBtn.onclick = e => {
          e.stopPropagation();
          runMacroById(id, true);
        };
      }
      card.querySelector('[data-mac-act="edit"]').onclick = e => {
        e.stopPropagation();
        window.AuraModals.openMacroModal(appApi, macro);
      };
      card.querySelector('[data-mac-act="del"]').onclick = e => {
        e.stopPropagation();
        window.AuraModals.openConfirmModal(
          'Удалить макрос?',
          `Вы действительно хотите удалить макрос «${macro?.name || ''}»?`,
          '🗑 Удалить макрос',
          async () => {
            const res = await rpc('deleteMacro', { id });
            applyState(res);
            toast('Макрос удалён', 'info');
          }
        );
      };

      if (canReorder) {
        const mHandle = card.querySelector('.drag-handle');
        if (mHandle) {
          mHandle.addEventListener('mousedown', () => { card.draggable = true; });
          mHandle.addEventListener('click', e => e.stopPropagation());
        }
        card.addEventListener('mouseup', () => { card.draggable = false; });
        card.addEventListener('dragstart', e => {
          if (!card.draggable) { e.preventDefault(); return; }
          dragId = id;
          card.classList.add('dragging');
          e.dataTransfer.effectAllowed = 'move';
        });
        card.addEventListener('dragend', () => {
          dragId = null;
          card.draggable = false;
          list.querySelectorAll('.list-card').forEach(c => c.classList.remove('dragging', 'drag-over'));
          list.querySelectorAll('.drag-over-folder').forEach(el => el.classList.remove('drag-over-folder'));
        });
        card.addEventListener('dragover', e => {
          if (!dragId || dragId === id) return;
          e.preventDefault();
          list.querySelectorAll('.list-card').forEach(c => c.classList.remove('drag-over'));
          card.classList.add('drag-over');
        });
        card.addEventListener('drop', async e => {
          e.preventDefault();
          card.classList.remove('drag-over');
          if (!dragId || dragId === id) return;
          const fromIdx = state.macros.findIndex(m => m.id === dragId);
          const toIdx = state.macros.findIndex(m => m.id === id);
          if (fromIdx >= 0 && toIdx >= 0) {
            const [moved] = state.macros.splice(fromIdx, 1);
            const oldFolder = (moved.folder || 'Общие').trim() || 'Общие';
            const folderChanged = oldFolder !== targetFolder;
            moved.folder = targetFolder;
            state.macros.splice(toIdx, 0, moved);
            if (folderChanged) {
              try { await rpc('saveMacro', moved); } catch {}
            }
            persistMacroOrder();
          }
        });
      }
    });
  }

  let activeThemeFilter = 'all';

  function renderThemes() {
    const customThemes = Array.isArray(state.settings.customThemes) ? state.settings.customThemes : [];
    const customSec = document.getElementById('custom-themes-section');
    const customGrid = document.getElementById('custom-themes-grid');
    const builtinLbl = document.getElementById('builtin-themes-label');
    const grid = document.getElementById('themes-grid');

    const matchesFilter = t => {
      if (activeThemeFilter === 'dark') return !t.isLight;
      if (activeThemeFilter === 'light') return !!t.isLight;
      return true;
    };

    const filterBar = document.getElementById('theme-filter-bar');
    if (filterBar) {
      const tr = (k, fb) => window.AuraI18n ? window.AuraI18n.t(k, fb) : fb;
      const allBuiltin = window.AURATERM_THEMES || [];
      const darkCnt = allBuiltin.filter(t => !t.isLight).length;
      const lightCnt = allBuiltin.filter(t => !!t.isLight).length;
      filterBar.querySelectorAll('.theme-filter-btn').forEach(btn => {
        const f = btn.dataset.tfilter;
        btn.classList.toggle('active', f === activeThemeFilter);
        if (f === 'all') btn.textContent = `${tr('filterAll', 'Все')} (${allBuiltin.length})`;
        else if (f === 'dark') btn.textContent = `${tr('filterDark', 'Тёмные')} (${darkCnt})`;
        else if (f === 'light') btn.textContent = `${tr('filterLight', 'Светлые')} (${lightCnt})`;
        btn.onclick = () => {
          activeThemeFilter = f;
          renderThemes();
        };
      });
    }

    const renderCard = (t, isCustom) => `
      <div class="theme-card ${t.id === state.settings.themeId ? 'active' : ''}" data-theme-id="${esc(t.id)}"
           style="background:${esc(t.term.background)};color:${esc(t.term.foreground)};">
        ${isCustom ? `
          <div class="theme-card-actions">
            <button class="mini-btn" data-th-act="edit" title="Изменить тему">✎</button>
            <button class="mini-btn del" data-th-act="del" title="Удалить тему">✕</button>
          </div>
        ` : ''}
        <div class="theme-mini-dots">
          <span class="theme-swatch" style="background:${esc(t.term.red)};"></span>
          <span class="theme-swatch" style="background:${esc(t.term.yellow)};"></span>
          <span class="theme-swatch" style="background:${esc(t.term.green)};"></span>
        </div>
        <div class="theme-mini-code">
          <div class="theme-mini-line" style="width:74%;background:${esc(t.ui.accent)};"></div>
          <div class="theme-mini-line" style="width:52%;background:${esc(t.term.green)};"></div>
          <div class="theme-mini-line" style="width:86%;background:${esc(t.term.foreground)};opacity:0.35;"></div>
        </div>
        <div class="theme-name">${esc(t.name)}</div>
      </div>
    `;

    if (customSec && customGrid && builtinLbl) {
      if (customThemes.length) {
        customSec.style.display = '';
        builtinLbl.style.display = '';
        customGrid.innerHTML = customThemes.map(t => renderCard(t, true)).join('');
        customGrid.querySelectorAll('.theme-card').forEach(card => {
          const id = card.dataset.themeId;
          const themeObj = customThemes.find(x => x.id === id);
          card.onclick = () => {
            state.settings.themeId = id;
            applyTheme(id);
            renderThemes();
            saveSettingsDebounced();
          };
          const editBtn = card.querySelector('[data-th-act="edit"]');
          if (editBtn) {
            editBtn.onclick = e => {
              e.stopPropagation();
              window.AuraModals.openThemeBuilderModal(appApi, themeObj);
            };
          }
          const delBtn = card.querySelector('[data-th-act="del"]');
          if (delBtn) {
            delBtn.onclick = e => {
              e.stopPropagation();
              window.AuraModals.openConfirmModal(
                'Удалить свою тему?',
                `Удалить пользовательскую тему «${themeObj?.name || ''}»?`,
                '🗑 Удалить тему',
                () => {
                  state.settings.customThemes = customThemes.filter(x => x.id !== id);
                  if (state.settings.themeId === id) {
                    state.settings.themeId = window.AURATERM_THEMES[0].id;
                    applyTheme(state.settings.themeId);
                  }
                  renderThemes();
                  saveSettingsDebounced();
                  toast(`Тема «${themeObj?.name || ''}» удалена`, 'info');
                }
              );
            };
          }
        });
      } else {
        customSec.style.display = 'none';
        builtinLbl.style.display = 'none';
      }
    }

    const filteredBuiltin = (window.AURATERM_THEMES || []).filter(matchesFilter);
    grid.innerHTML = filteredBuiltin.map(t => renderCard(t, false)).join('');
    grid.querySelectorAll('.theme-card').forEach(card => {
      card.onclick = () => {
        state.settings.themeId = card.dataset.themeId;
        applyTheme(state.settings.themeId);
        renderThemes();
        saveSettingsDebounced();
      };
    });
  }

  function syncSettingsUI() {
    const qcLabelEl = document.getElementById('qc-proto-label');
    if (qcLabelEl) {
      const curMode = state.settings.quickConnectMode || 'Ask';
      const labels = { Ask: 'Спросить', Telnet: 'Telnet', Ssh: 'SSH', Rdp: 'RDP', Web: 'Web', RawTcp: 'Raw TCP' };
      qcLabelEl.textContent = labels[curMode] || curMode;
    }
    const ovSel = document.getElementById('themes-term-override');
    const ovColor = document.getElementById('themes-term-custom-color');
    if (ovSel) {
      const ov = (state.settings.terminalSurfaceOverride || 'theme').trim();
      const isHex = /^#[0-9a-fA-F]{6}$/.test(ov);
      ovSel.value = isHex ? 'custom' : (TERM_SURFACE_PRESETS[ov] ? ov : 'theme');
      if (ovColor) {
        ovColor.style.display = isHex ? '' : 'none';
        if (isHex) ovColor.value = ov;
      }
    }
    compileHighlightRules();
    window.AuraSftpMonitor?.refreshMonitoringSettings();
    /* [EXPERIMENTAL_ONU_PORTS] */
    window.AuraExpOnu?.syncVisibility();
  }

  let saveSettingsTimer = null;
  function saveSettingsDebounced() {
    clearTimeout(saveSettingsTimer);
    saveSettingsTimer = setTimeout(() => {
      rpc('saveSettings', state.settings).catch(() => {});
    }, 200);
  }

  // ==================== MACRO EXECUTION & RECORDING ====================
  function runMacroById(macroId, forceInsertOnly = false, timerOverride = null) {
    const tab = getActiveTab();
    if (!tab || !tab.activeSessionId) {
      toast('Нет активной сессии для выполнения макроса.', 'warning');
      return;
    }
    const macro = state.macros.find(m => m.id === macroId);
    const active = state.sessions.get(tab.activeSessionId);
    const isSnippet = forceInsertOnly || !!(macro && macro.insertOnly);
    /* [EXPERIMENTAL_ONU_PORTS] */
    let expVars = null;
    let onuPortLabel = '';
    if (window.AuraExpOnu && window.AuraExpOnu.isEnabled(state.settings)) {
      const check = window.AuraExpOnu.validateBeforeRun(macro, state.macros);
      if (!check.ok) {
        toast(check.message, 'warning');
        return;
      }
      expVars = check.variables;
      onuPortLabel = window.AuraExpOnu.describeMacroPorts(macro, state.macros) || '';
    }
    const broadcastMacros = document.getElementById('chk-macro-broadcast').checked || tab.broadcast;
    const sessionIds = broadcastMacros ? collectLeafIds(tab.tree) : [tab.activeSessionId];

    // If this macro is already running on the target session(s), clicking it stops it cleanly without re-sending!
    if (!isSnippet && !timerOverride) {
      const runningSids = sessionIds.filter(sid => runningMacrosBySession.get(sid) === macroId);
      if (runningSids.length > 0) {
        justStoppedMacroAt.set(macroId, Date.now());
        runningSids.forEach(sid => {
          runningMacrosBySession.delete(sid);
          fire('cancelMacro', { sessionId: sid });
        });
        if (active) active.term.focus();
        return;
      }
      if (Date.now() - (justStoppedMacroAt.get(macroId) || 0) < 450) {
        return;
      }
    }

    const executeNow = () => {
      const payload = { macroId, sessionIds, variables: expVars };
      if (isSnippet) payload.insertOnly = true;
      if (timerOverride && !isSnippet) {
        payload.repeatIntervalSec = timerOverride.intervalSec;
        payload.repeatDurationSec = timerOverride.durationSec;
      }
      rpc('runMacro', payload).catch(e => toast(e.message, 'error'));
      if (active) active.term.focus();
    };

    if (macro && macro.requireConfirmation && !isSnippet) {
      const portInfo = onuPortLabel ? ` (порт ${onuPortLabel})` : '';
      const effInt = timerOverride ? timerOverride.intervalSec : (macro.repeatIntervalSec || 0);
      const timerInfo = effInt > 0 ? ` (таймер каждые ${effInt}с)` : '';
      const targetLabel = broadcastMacros && sessionIds.length > 1
        ? `во всех ${sessionIds.length} окнах вкладки`
        : `на «${active ? active.title : 'активной сессии'}»`;
      window.AuraModals.openConfirmModal(
        '⚠ Подтвердите запуск макроса',
        `Выполнить опасный макрос «${macro.name}»${portInfo}${timerInfo} ${targetLabel}?`,
        '⚠ Выполнить',
        executeNow
      );
      return;
    }

    executeNow();
  }

  function toggleMacroRecording() {
    const btn = document.getElementById('btn-record-macro');
    const indicator = document.getElementById('status-recording');

    if (!state.recording) {
      // Focus terminal BEFORE enabling recording so focus-in reports (\x1b[I) are never recorded
      const tab = getActiveTab();
      const active = tab && state.sessions.get(tab.activeSessionId);
      if (active) active.term.focus();

      state.recording = { steps: [], lastTs: Date.now() };
      btn.classList.add('recording');
      btn.textContent = '■ Стоп';
      indicator.style.display = '';
      toast('Запись макроса начата — вводите команды в терминале', 'info');
    } else {
      const recorded = state.recording.steps;
      state.recording = null;
      btn.classList.remove('recording');
      btn.textContent = '● Запись';
      indicator.style.display = 'none';
      if (recorded.length === 0) {
        toast('Ни одного действия не записано.', 'warning');
      } else {
        window.AuraModals.openMacroModal(appApi, null, recorded);
      }
    }
  }

  function isTerminalProtocolReport(data) {
    // Ignore xterm focus-in/out (\x1b[I, \x1b[O), cursor reports (\x1b[r;cR), DA (\x1b[?1;2c), OSC (\x1b]...), mouse (\x1b[<, \x1b[M)
    if (data === '\x1b[I' || data === '\x1b[O') return true;
    if (/^\x1b\[\d+;\d+R$/.test(data)) return true;
    if (/^\x1b\[[?>=]?[\d;]*c$/.test(data)) return true;
    if (/^\x1b\[</.test(data) || /^\x1b\[M/.test(data)) return true;
    if (/^\x1b\]/.test(data)) return true;
    return false;
  }

  function recordInputToSteps(data) {
    const rec = state.recording;
    if (!rec || !data) return;
    if (isTerminalProtocolReport(data)) return;

    const specialMap = {
      '\r': 'RETURN', '\n': 'RETURN', '\t': 'TAB', '\x1b': 'ESC', '\x7f': 'BACKSPACE', '\x08': 'BACKSPACE',
      '\x03': 'CTRL+C', '\x1a': 'CTRL+Z', '\x04': 'CTRL+D', '\x01': 'CTRL+A', '\x05': 'CTRL+E', '\x0c': 'CTRL+L',
      '\x1b[A': 'UP', '\x1b[B': 'DOWN', '\x1b[C': 'RIGHT', '\x1b[D': 'LEFT',
      '\x1b[H': 'HOME', '\x1b[F': 'END', '\x1b[3~': 'DELETE', '\x1b[5~': 'PGUP', '\x1b[6~': 'PGDN',
      '\x1bOP': 'F1', '\x1bOQ': 'F2', '\x1bOR': 'F3', '\x1bOS': 'F4'
    };

    const isMappedSpecial = Object.prototype.hasOwnProperty.call(specialMap, data);

    // Ignore any other raw escape/control sequences that aren't user printable text
    if (!isMappedSpecial && (data.startsWith('\x1b') || /^[\x00-\x1f]+$/.test(data))) {
      return;
    }

    const now = Date.now();
    const delta = now - rec.lastTs;
    rec.lastTs = now;

    // Insert sleep step if user paused noticeably between real actions
    if (rec.steps.length > 0 && delta >= 250 && delta <= 15000) {
      rec.steps.push({ id: crypto.randomUUID(), type: 'Sleep', sleepMs: Math.round(delta / 10) * 10 });
    }

    if (isMappedSpecial) {
      rec.steps.push({ id: crypto.randomUUID(), type: 'KeyPress', keyName: specialMap[data] });
      return;
    }

    // Coalesce consecutive printable characters into a single Text step
    const prev = rec.steps[rec.steps.length - 1];
    if (prev && prev.type === 'Text' && delta < 250) {
      prev.text += data;
    } else {
      rec.steps.push({ id: crypto.randomUUID(), type: 'Text', text: data, keystrokeDelayMs: 0 });
    }
  }

  // ==================== CTRL+SPACE QUICK MACRO POPUP ====================
  let popupIdx = 0;
  function openMacroPopup() {
    const pop = document.getElementById('macro-popup');
    const search = document.getElementById('macro-popup-search');
    pop.classList.remove('hidden');
    search.value = '';
    popupIdx = 0;
    renderMacroPopup();
    search.focus();
  }

  function closeMacroPopup() {
    document.getElementById('macro-popup').classList.add('hidden');
    const tab = getActiveTab();
    const active = tab && state.sessions.get(tab.activeSessionId);
    if (active) active.term.focus();
  }

  // ==================== CTRL+K UNIVERSAL COMMAND PALETTE ====================
  let cmdPalIdx = 0;
  let cmdPalItems = [];

  function openCommandPalette() {
    const bd = document.getElementById('cmd-palette-backdrop');
    const inp = document.getElementById('cmd-palette-input');
    if (!bd || !inp) return;
    bd.classList.remove('hidden');
    inp.value = '';
    cmdPalIdx = 0;
    renderCommandPalette();
    inp.focus();
  }

  function closeCommandPalette() {
    const bd = document.getElementById('cmd-palette-backdrop');
    if (bd) bd.classList.add('hidden');
    const tab = getActiveTab();
    const active = tab && state.sessions.get(tab.activeSessionId);
    if (active) active.term.focus();
  }

  function renderCommandPalette() {
    const q = (document.getElementById('cmd-palette-input')?.value || '').trim().toLowerCase();
    const list = document.getElementById('cmd-palette-list');
    if (!list) return;

    const groups = [];
    const flat = [];

    // 1. Open tabs
    const tabMatches = state.tabs.filter(t => !q || (t.title || '').toLowerCase().includes(q));
    if (tabMatches.length) {
      groups.push({
        label: 'Открытые вкладки',
        items: tabMatches.map(t => ({
          icon: '●',
          title: t.title || 'Терминал',
          sub: t.id === state.activeTabId ? 'активная' : 'переключиться',
          run: () => { state.activeTabId = t.id; renderTabs(); renderWorkspace(); }
        }))
      });
    }

    // 2. Bookmarks (active profile)
    const bmMatches = (state.bookmarks || []).filter(b =>
      matchesActiveProfile(b) &&
      (!q || b.name.toLowerCase().includes(q) || b.host.toLowerCase().includes(q) || (b.group || '').toLowerCase().includes(q) || (b.notes || '').toLowerCase().includes(q))
    ).slice(0, 12);
    if (bmMatches.length) {
      groups.push({
        label: 'Закладки IP',
        items: bmMatches.map(b => ({
          icon: b.isPinned ? '★' : '⚡',
          color: b.color || '',
          title: b.name,
          sub: `${b.protocol} ${b.host}${b.port ? ':' + b.port : ''}`,
          run: () => openConnection({ bookmarkId: b.id, protocol: b.protocol, host: b.host, port: b.port, shellCommand: b.shellCommand, workingDirectory: b.workingDirectory, startupCommands: b.startupCommands }, 'tab')
        }))
      });
    }

    // 3. Macros (active profile)
    const macMatches = (state.macros || []).filter(m =>
      matchesActiveProfile(m) &&
      (!q || m.name.toLowerCase().includes(q) || (m.folder || '').toLowerCase().includes(q) || (m.description || '').toLowerCase().includes(q))
    ).slice(0, 12);
    if (macMatches.length) {
      groups.push({
        label: 'Макросы и сниппеты',
        items: macMatches.map(m => ({
          icon: m.insertOnly ? '📝' : (m.requireConfirmation ? '⚠' : '▶'),
          color: m.color || '',
          title: m.name,
          sub: m.insertOnly ? `Сниппет · ${m.folder || 'Общие'}` : (m.folder || 'Общие'),
          run: () => runMacroById(m.id)
        }))
      });
    }

    // 4. Quick actions
    const actions = [
      { icon: '＋', title: 'Новое подключение…', sub: 'SSH / Telnet / Serial / Raw TCP', run: () => window.AuraModals.openNewConnectionModal(appApi) },
      { icon: '>_', title: 'Открыть локальный Shell', sub: 'PowerShell / CMD', run: () => openConnection({ protocol: 'Local' }, 'tab') },
      { icon: '⚙', title: 'Настройки программы', sub: 'Ctrl+,', run: () => window.AuraModals.openSettingsModal(appApi, 'ui') },
      { icon: '📖', title: 'Справка и документация', sub: 'Подробное руководство по функциям AuraTerm', run: () => window.AuraModals.openSettingsModal(appApi, 'help') },
      { icon: '🔍', title: 'Поиск по логам сессий', sub: 'Поиск текста, IP, MAC и ошибок в data/logs', run: () => window.AuraModals.openLogSearchModal(appApi) },
      { icon: '🚇', title: 'Менеджер SSH-туннелей (Local / Remote / SOCKS5)', sub: 'Защищённый проброс портов и прокси', run: () => window.AuraModals.openTunnelsModal(appApi) },
      { icon: '⌨', title: 'Командная строка (Compose Bar)', sub: 'Плавающий ввод многострочных команд (Alt+C)', run: () => window.AuraProTools?.toggleComposeBar(appApi) },
      { icon: '📡', title: 'Мини-сервер TFTP / HTTP', sub: 'Прошивки коммутаторов/OLT и бэкапы конфигов', run: () => window.AuraProTools?.openFileServerModal(appApi) },
      { icon: '🔑', title: 'Менеджер SSH-ключей и ssh-copy-id', sub: 'Генерация Ed25519/RSA и установка на сервер', run: () => window.AuraProTools?.openSshKeysModal(appApi) },
      { icon: '⚡', title: 'Умные триггеры-реакции (Auto-Respond / Expect)', sub: 'Авто-пробел --More--, автоответы и оповещения', run: () => window.AuraProTools?.openAutoRespondModal(appApi) },
      { icon: '📊', title: 'Сравнение конфигов (Config Diff)', sub: 'Сравнение двух выводов, логов или файлов', run: () => window.AuraProTools?.openConfigDiffModal(appApi) },
      { icon: '🗺', title: 'Карта сети (CDP / LLDP)', sub: 'Интерактивная топология коммутаторов и роутеров', run: () => window.AuraProTools?.openTopologyModal(appApi) },
      { icon: '🌐', title: 'Сетевая диагностика (Сканер сети / Порты / WoL)', sub: 'Сканер подсети, TCP-порты, Wake-on-LAN и локальные порты Windows', run: () => window.AuraProTools?.openNetworkDiagnosticsModal(appApi) },
      { icon: '📥', title: 'Импорт сессий (PuTTY / MobaXterm / SSH / SecureCRT)', sub: 'Перенос хостов из других терминалов', run: () => window.AuraProTools?.openCompetitorImportModal(appApi) },
      { icon: '🔄', title: 'Проверить обновления AuraTerm', sub: 'GitHub Releases', run: () => window.AuraProTools?.checkForUpdates(appApi, false) },
      { icon: '📤', title: 'Экспорт / Импорт данных и сброс', sub: 'Портативность', run: () => window.AuraModals.openSettingsModal(appApi, 'security') },
      { icon: '🎨', title: 'Создать свою тему (Конструктор)', sub: 'Темы', run: () => window.AuraModals.openThemeBuilderModal(appApi, null) },
      { icon: '◫', title: 'Разделить экран по вертикали (2 окна рядом)', sub: 'Макет', run: () => document.getElementById('btn-split-h')?.click() },
      { icon: '⊞', title: 'Сетка 2×2', sub: 'Макет', run: () => document.getElementById('btn-split-grid')?.click() },
      { icon: '⛶', title: 'Полный экран на весь монитор (F11)', sub: 'Окно', run: () => setFullscreenMode(!isFullscreenMode) },
      { icon: '📌', title: 'Поверх всех окон (Stay on top)', sub: 'Окно', run: () => setTopmostMode(!isTopmostMode) },
      { icon: '📡', title: 'Включить / выключить вещание ввода', sub: 'Во все окна вкладки', run: () => document.getElementById('btn-broadcast')?.click() }
    ].filter(a => !q || a.title.toLowerCase().includes(q) || a.sub.toLowerCase().includes(q));

    if (actions.length) {
      groups.push({ label: 'Действия', items: actions });
    }

    groups.forEach(g => g.items.forEach(it => flat.push(it)));
    cmdPalItems = flat;
    if (cmdPalIdx >= flat.length) cmdPalIdx = 0;

    if (!flat.length) {
      list.innerHTML = `<div class="empty-hint">Ничего не найдено</div>`;
      return;
    }

    let html = '';
    let idx = 0;
    for (const g of groups) {
      html += `<div class="cmd-palette-cat">${esc(g.label)}</div>`;
      for (const it of g.items) {
        const cur = idx++;
        html += `
          <div class="cmd-palette-item ${cur === cmdPalIdx ? 'selected' : ''}" data-cp-idx="${cur}">
            <div class="cmd-palette-item-left">
              ${it.color ? `<span class="color-dot" style="background:${esc(it.color)};"></span>` : `<span style="width:16px;text-align:center;color:var(--accent);">${it.icon}</span>`}
              <span class="cmd-palette-item-title">${esc(it.title)}</span>
            </div>
            <span class="cmd-palette-item-sub">${esc(it.sub)}</span>
          </div>
        `;
      }
    }
    list.innerHTML = html;

    list.querySelectorAll('[data-cp-idx]').forEach(el => {
      el.onclick = () => {
        const i = parseInt(el.dataset.cpIdx, 10);
        const item = cmdPalItems[i];
        closeCommandPalette();
        if (item) item.run();
      };
    });
    const sel = list.querySelector('.cmd-palette-item.selected');
    if (sel) sel.scrollIntoView({ block: 'nearest' });
  }

  function renderMacroPopup() {
    const q = (document.getElementById('macro-popup-search').value || '').toLowerCase();
    const list = document.getElementById('macro-popup-list');
    const matches = state.macros.filter(m => matchesActiveProfile(m) && (!q || m.name.toLowerCase().includes(q)));
    if (popupIdx >= matches.length) popupIdx = 0;

    if (!matches.length) {
      list.innerHTML = `<div class="empty-hint">Макросы не найдены</div>`;
      return;
    }

    list.innerHTML = matches.map((m, idx) => `
      <div class="macro-popup-item ${idx === popupIdx ? 'selected' : ''}" data-id="${esc(m.id)}">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
          ${m.color ? `<span class="color-dot" style="background:${esc(m.color)};"></span>` : ''}
          <div style="min-width:0;">
            <div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(m.name)}</div>
            <div style="font-size:11px;color:var(--text-muted);">${esc(m.folder || 'Общие')}${m.description ? ' • ' + esc(m.description) : ''}</div>
          </div>
        </div>
        ${m.hotkey ? `<span class="pill">${esc(m.hotkey)}</span>` : ''}
      </div>
    `).join('');

    list.querySelectorAll('.macro-popup-item').forEach(item => {
      item.onclick = () => {
        closeMacroPopup();
        runMacroById(item.dataset.id);
      };
    });
  }

  // ==================== CONTEXT MENU ====================
  function showContextMenu(x, y, sessionId) {
    const menu = document.getElementById('context-menu');
    const entry = state.sessions.get(sessionId);
    const selText = entry ? (entry.term.getSelection() || '').trim() : '';
    const hasSel = !!selText;
    const shortSel = selText.length > 22 ? selText.slice(0, 22) + '…' : selText;

    menu.innerHTML = `
      <div class="ctx-item" data-c="copy"><span>Копировать</span><span style="color:var(--text-muted);font-size:11px;">Ctrl+C</span></div>
      <div class="ctx-item" data-c="paste"><span>Вставить</span><span style="color:var(--text-muted);font-size:11px;">Ctrl+V</span></div>
      ${hasSel && window.AuraExpOnu ? `<div class="ctx-item" data-c="to-vars" style="color:var(--accent);"><span>⚡ В панель переменных «${esc(shortSel)}»</span></div>` : ''}
      <div class="ctx-sep"></div>
      <div class="ctx-item" data-c="macro"><span>Запустить макрос…</span><span style="color:var(--text-muted);font-size:11px;">Ctrl+Space</span></div>
      <div class="ctx-item" data-c="clear"><span>Очистить экран</span></div>
      <div class="ctx-sep"></div>
      <div class="ctx-item" data-c="split-h"><span>Разделить справа ◫</span></div>
      <div class="ctx-item" data-c="split-v"><span>Разделить снизу ⬓</span></div>
      <div class="ctx-item" data-c="reconnect"><span>Переподключиться ↻</span></div>
    `;

    menu.style.left = Math.min(x, window.innerWidth - 250) + 'px';
    menu.style.top = Math.min(y, window.innerHeight - 280) + 'px';
    menu.classList.remove('hidden');

    menu.querySelectorAll('.ctx-item').forEach(el => {
      el.onclick = async e => {
        e.stopPropagation();
        menu.classList.add('hidden');
        const c = el.dataset.c;
        if (c === 'copy' && hasSel) {
          navigator.clipboard.writeText(entry.term.getSelection()).catch(() => {});
          entry.term.clearSelection();
        } else if (c === 'to-vars' && hasSel) {
          window.AuraExpOnu?.captureFromTerminal(selText);
          entry.term.clearSelection();
        } else if (c === 'paste') {
          try {
            const txt = await navigator.clipboard.readText();
            if (txt) safePasteText(sessionId, txt);
          } catch {}
        } else if (c === 'macro') openMacroPopup();
        else if (c === 'clear') entry?.term.clear();
        else if (c === 'split-h') openConnection({ protocol: 'Local' }, 'split-h', sessionId);
        else if (c === 'split-v') openConnection({ protocol: 'Local' }, 'split-v', sessionId);
        else if (c === 'reconnect') reconnectSession(sessionId);
      };
    });
  }

  function buildHotkeyString(ev) {
    if (ev.key.startsWith('F') && ev.key.length <= 3 && !ev.ctrlKey && !ev.altKey && !ev.shiftKey) {
      return ev.key.toUpperCase();
    }
    if (ev.ctrlKey && ev.shiftKey && !ev.altKey && ev.code.startsWith('Digit')) {
      return `Ctrl+Shift+${ev.code.replace('Digit', '')}`;
    }
    if (ev.altKey && !ev.ctrlKey && !ev.shiftKey && ev.code.startsWith('Digit')) {
      return `Alt+${ev.code.replace('Digit', '')}`;
    }
    return '';
  }

  // ==================== STATE SYNC & BRIDGE EVENTS ====================
  function applyState(data) {
    if (!data) return;
    if (data.locked) {
      document.getElementById('lock-screen').classList.remove('hidden');
      if (data.settings) {
        state.settings = { ...state.settings, ...data.settings };
        applyTheme(state.settings.themeId);
      }
      return;
    }

    document.getElementById('lock-screen').classList.add('hidden');
    if (data.settings) {
      state.settings = { ...state.settings, ...data.settings };
      try {
        const cached = JSON.parse(localStorage.getItem('auraterm_input_prefs') || 'null');
        if (cached) {
          if (!data.settings.rightClickAction) state.settings = { ...state.settings, ...cached };
          if (!data.settings.sidebarTabsMode && cached.sidebarTabsMode) state.settings.sidebarTabsMode = cached.sidebarTabsMode;
          if (!data.settings.macroRunClickMode && cached.macroRunClickMode) state.settings.macroRunClickMode = cached.macroRunClickMode;
        }
      } catch {}
    }
    if (data.bookmarks) {
      state.bookmarks = data.bookmarks;
      try {
        const order = JSON.parse(localStorage.getItem('auraterm_bm_order') || 'null');
        if (Array.isArray(order) && order.length) {
          const idxMap = new Map(order.map((id, i) => [id, i]));
          state.bookmarks.sort((a, b) => (idxMap.has(a.id) ? idxMap.get(a.id) : 9999) - (idxMap.has(b.id) ? idxMap.get(b.id) : 9999));
        }
      } catch {}
    }
    if (data.subnetRules) {
      state.subnetRules = data.subnetRules;
      try {
        const order = JSON.parse(localStorage.getItem('auraterm_sr_order') || 'null');
        if (Array.isArray(order) && order.length) {
          const idxMap = new Map(order.map((id, i) => [id, i]));
          state.subnetRules.sort((a, b) => (idxMap.has(a.id) ? idxMap.get(a.id) : 9999) - (idxMap.has(b.id) ? idxMap.get(b.id) : 9999));
        }
      } catch {}
    }
    if (data.macros) {
      state.macros = data.macros;
      try {
        const order = JSON.parse(localStorage.getItem('auraterm_macro_order') || 'null');
        if (Array.isArray(order) && order.length) {
          const idxMap = new Map(order.map((id, i) => [id, i]));
          state.macros.sort((a, b) => (idxMap.has(a.id) ? idxMap.get(a.id) : 9999) - (idxMap.has(b.id) ? idxMap.get(b.id) : 9999));
        }
      } catch {}
    }
    if (data.tunnels) state.tunnels = data.tunnels;
    if (data.tunnelStatuses) state.tunnelStatuses = data.tunnelStatuses;
    if (data.recentHosts) state.recentHosts = data.recentHosts;
    if (data.serialPorts) state.serialPorts = data.serialPorts;
    if (Array.isArray(data.availableShells) && data.availableShells.length) {
      state.availableShells = data.availableShells;
    }
    if (data.dataDirectory) state.dataDirectory = data.dataDirectory;
    if (data.isDetachedWindow) {
      const appEl = document.getElementById('app');
      if (appEl) appEl.classList.add('detached-mode');
      const brandSpan = document.querySelector('#drag-brand span');
      const initHost = data.initialConnect?.host || data.initialConnect?.title || '';
      if (brandSpan && initHost) brandSpan.textContent = `AuraTerm · ${initHost}`;
    }

    applyTheme(state.settings.themeId);
    syncSettingsUI();
    renderProfileBar();
    renderBookmarks();
    renderSubnets();
    renderMacros();
    renderThemes();
    if (data.appVersion) state.appVersion = data.appVersion;
    if (typeof data.explorerMenuRegistered === 'boolean') state.explorerMenuRegistered = data.explorerMenuRegistered;
    updateTunnelStatusPill();
    window.AuraProTools?.compileAutoRespondRules(state.settings);
    window.AuraProTools?.updateToolsStatusDot(appApi);
    window.AuraProTools?.initAutoUpdateCheck(appApi);
    if (state.tabs.length) renderTabs();
    const testerIpEl = document.getElementById('tester-ip');
    if (testerIpEl && testerIpEl.value.trim()) {
      testerIpEl.dispatchEvent(new Event('input'));
    }
  }

  async function refreshState() {
    const res = await rpc('init');
    applyState(res);
  }

  function setupBridgeListener() {
    if (!window.chrome || !window.chrome.webview) return;

    window.chrome.webview.addEventListener('message', event => {
      const msg = event.data;
      if (!msg || !msg.type) return;

      if (msg.type === 'response') {
        const p = pendingRpc.get(msg.payload.reqId);
        if (p) {
          pendingRpc.delete(msg.payload.reqId);
          if (msg.payload.ok) p.resolve(msg.payload.data);
          else p.reject(new Error(msg.payload.error || 'Ошибка операции'));
        }
        return;
      }

      if (msg.type === 'termData') {
        const entry = state.sessions.get(msg.payload.sessionId);
        if (entry) {
          const out = applySyntaxHighlight(entry.term, msg.payload.data);
          if (entry.term.element) {
            const prevViewportY = entry.term.buffer.active.viewportY;
            const atBottom = prevViewportY >= entry.term.buffer.active.baseY;
            entry.term.write(out, () => {
              if (entry.autoScroll) {
                entry.term.scrollToBottom();
              } else if (!atBottom) {
                entry.term.scrollToLine(prevViewportY);
              }
            });
          } else {
            entry.pendingData.push(out);
          }
        }
        window.AuraSftpMonitor?.onTerminalOutput(msg.payload.sessionId, msg.payload.data);
        window.AuraProTools?.evaluateAutoRespond(msg.payload.sessionId, msg.payload.data, appApi);
        window.AuraProTools?.feedTopologyOutput(msg.payload.sessionId, msg.payload.data, appApi);
        trackSmartTabActivity(msg.payload.sessionId, msg.payload.data);
        return;
      }

      if (msg.type === 'fileServerStatus') {
        window.AuraProTools?.onFileServerStatusEvent(msg.payload, appApi);
        return;
      }

      if (msg.type === 'netDiagEvent') {
        window.AuraProTools?.onNetDiagEvent(msg.payload);
        return;
      }

      if (msg.type === 'sftpUploaded') {
        window.AuraSftpMonitor?.onSftpUploaded(msg.payload);
        return;
      }

      if (msg.type === 'termStatus') {
        const { sessionId, status, message, title, authSource, authRuleName } = msg.payload;
        const entry = state.sessions.get(sessionId);
        if (entry) {
          entry.status = status;
          entry.statusMsg = message || status;
          if (title) entry.title = title;
          if (authSource) entry.authSource = authSource;
          if (authRuleName !== undefined) entry.authRuleName = authRuleName;
          if (status === 'connected') {
            entry._everConnected = true;
            entry._reconnAttempts = 0;
            cancelAutoReconnect(sessionId);
          } else if (status === 'disconnected' || status === 'error') {
            scheduleAutoReconnect(sessionId);
          }
          updatePaneHeader(sessionId);
          updateTabTitles();
          const activeTab = getActiveTab();
          if (activeTab && activeTab.activeSessionId === sessionId) {
            window.AuraSftpMonitor?.onActiveSessionChanged(sessionId);
          }
        }
        return;
      }

      if (msg.type === 'tunnelStatus') {
        if (msg.payload && msg.payload.statuses) {
          state.tunnelStatuses = msg.payload.statuses;
        }
        updateTunnelStatusPill();
        if (window.__refreshOpenTunnelsModal) window.__refreshOpenTunnelsModal();
        return;
      }

      if (msg.type === 'macroStatus') {
        const { sessionId, macroId, running, stepIndex, message } = msg.payload;
        const el = document.getElementById('status-macro');
        const macCard = macroId ? document.querySelector(`.macro-card[data-mac-id="${CSS.escape(macroId)}"]`) : null;
        if (window._macroStatusHideTimer) {
          clearTimeout(window._macroStatusHideTimer);
          window._macroStatusHideTimer = null;
        }
        if (running) {
          if (sessionId && macroId) runningMacrosBySession.set(sessionId, macroId);
          el.style.display = '';
          el.innerHTML = `${esc(message)} <button class="mini-btn del" style="height:18px;width:auto;padding:0 6px;font-size:10.5px;margin-left:4px;font-weight:600;" id="btn-stop-macro">■ Стоп</button>`;
          document.getElementById('btn-stop-macro').onclick = () => {
            if (macroId) justStoppedMacroAt.set(macroId, Date.now());
            const toCancel = new Set([sessionId]);
            runningMacrosBySession.forEach((mid, sid) => { if (mid === macroId) toCancel.add(sid); });
            toCancel.forEach(sid => {
              runningMacrosBySession.delete(sid);
              fire('cancelMacro', { sessionId: sid });
            });
          };
          if (macCard) {
            macCard.classList.remove('macro-done-flash');
            macCard.classList.add('macro-running');
            macCard.title = 'Выполняется — нажмите, чтобы остановить';
          }
        } else {
          if (sessionId && runningMacrosBySession.get(sessionId) === macroId) {
            runningMacrosBySession.delete(sessionId);
          }
          el.style.display = '';
          el.textContent = message;
          window._macroStatusHideTimer = setTimeout(() => { el.style.display = 'none'; }, 3000);
          if (macCard && !isMacroRunningAnywhere(macroId)) {
            macCard.classList.remove('macro-running');
            if (macCard.dataset.defaultTitle) macCard.title = macCard.dataset.defaultTitle;
            if (stepIndex !== -1) {
              macCard.classList.remove('macro-done-flash');
              void macCard.offsetWidth;
              macCard.classList.add('macro-done-flash');
              setTimeout(() => macCard.classList.remove('macro-done-flash'), 700);
            }
          }
        }
      }

      if (msg.type === 'externalUri' && msg.payload) {
        const u = msg.payload;
        if (u.mode === 'Local' && u.workingDirectory) {
          openConnection({
            protocol: 'Local',
            shellCommand: state.settings.defaultShell || null,
            workingDirectory: u.workingDirectory
          }, 'tab');
        }
      }
    });
  }

  // ==================== UI WIRING ====================
  function bindEvents() {
    // Window controls & titlebar drag
    document.getElementById('win-min').onclick = () => fire('windowAction', { command: 'minimize' });
    document.getElementById('win-max').onclick = () => fire('windowAction', { command: 'maximize' });
    document.getElementById('win-close').onclick = () => fire('windowAction', { command: 'close' });
    const btnTopmost = document.getElementById('btn-topmost');
    if (btnTopmost) btnTopmost.onclick = () => setTopmostMode(!isTopmostMode);
    const btnFullscreen = document.getElementById('btn-fullscreen');
    if (btnFullscreen) btnFullscreen.onclick = () => setFullscreenMode(!isFullscreenMode);

    // Detached window toolbar controls
    const getActiveEntry = () => {
      const t = getActiveTab();
      return t ? state.sessions.get(t.activeSessionId) : null;
    };
    const detFindBtn = document.getElementById('det-find-btn');
    if (detFindBtn) detFindBtn.onclick = () => {
      const entry = getActiveEntry();
      entry?.wrapperEl?.querySelector('[data-act="search"]')?.click();
    };
    const detReconnBtn = document.getElementById('det-reconn-btn');
    if (detReconnBtn) detReconnBtn.onclick = () => {
      const entry = getActiveEntry();
      entry?.wrapperEl?.querySelector('[data-act="reconnect"]')?.click();
    };
    const detFsBtn = document.getElementById('det-fs-btn');
    if (detFsBtn) detFsBtn.onclick = () => setFullscreenMode(!isFullscreenMode);
    const detTopBtn = document.getElementById('det-top-btn');
    if (detTopBtn) detTopBtn.onclick = () => setTopmostMode(!isTopmostMode);
    const detDupBtn = document.getElementById('det-dup-btn');
    if (detDupBtn) detDupBtn.onclick = () => {
      const entry = getActiveEntry();
      const req = entry ? { ...entry.req, sessionId: null } : { protocol: 'Local' };
      rpc('detachTab', { connectRequest: req }).catch(() => {});
    };
    const detFontDec = document.getElementById('det-font-dec');
    if (detFontDec) detFontDec.onclick = () => adjustTerminalFontSize(-1);
    const detFontInc = document.getElementById('det-font-inc');
    if (detFontInc) detFontInc.onclick = () => adjustTerminalFontSize(1);
    const detSaveBtn = document.getElementById('det-save-btn');
    if (detSaveBtn) detSaveBtn.onclick = () => saveSessionOutputToFile(getActiveEntry());

    // Fullscreen hover-reveal top bar
    const fsZone = document.getElementById('fs-hover-zone');
    const fsBar = document.getElementById('fs-topbar');
    const showFsBar = () => {
      if (!isFullscreenMode || !fsBar) return;
      clearTimeout(fsHideTimer);
      renderFullscreenTabs();
      fsBar.classList.add('visible');
    };
    const hideFsBarSoon = () => {
      clearTimeout(fsHideTimer);
      fsHideTimer = setTimeout(() => { if (fsBar) fsBar.classList.remove('visible'); }, 260);
    };
    if (fsZone) fsZone.addEventListener('mouseenter', showFsBar);
    if (fsBar) {
      fsBar.addEventListener('mouseenter', showFsBar);
      fsBar.addEventListener('mouseleave', hideFsBarSoon);
    }
    const fsExitBtn = document.getElementById('fs-exit-btn');
    if (fsExitBtn) fsExitBtn.onclick = () => setFullscreenMode(false);
    const fsTopBtn = document.getElementById('fs-top-btn');
    if (fsTopBtn) fsTopBtn.onclick = () => setTopmostMode(!isTopmostMode);
    const fsFontDec = document.getElementById('fs-font-dec');
    if (fsFontDec) fsFontDec.onclick = () => adjustTerminalFontSize(-1);
    const fsFontInc = document.getElementById('fs-font-inc');
    if (fsFontInc) fsFontInc.onclick = () => adjustTerminalFontSize(1);
    const fsSaveBtn = document.getElementById('fs-save-btn');
    if (fsSaveBtn) fsSaveBtn.onclick = () => saveSessionOutputToFile(getActiveEntry());

    // Allow dragging the window from ANY non-interactive area of the top titlebar OR empty tab-strip space
    const NO_DRAG_SEL = 'button, input, select, textarea, a, .tab-item, .quick-connect-bar, .exp-onu-bar, .qc-ask-popover';
    [document.getElementById('titlebar'), document.getElementById('tab-strip')].forEach(bar => {
      if (!bar) return;
      bar.addEventListener('mousedown', e => {
        if (e.button !== 0 || e.detail !== 1) return;
        if (e.target.closest(NO_DRAG_SEL)) return;
        e.preventDefault();
        fire('windowAction', { command: 'drag' });
      });
      bar.addEventListener('dblclick', e => {
        if (e.target.closest(NO_DRAG_SEL)) return;
        fire('windowAction', { command: 'maximize' });
      });
    });

    // Sidebar toggle, flip left/right & resizer
    document.getElementById('btn-toggle-sidebar').onclick = () => {
      document.getElementById('sidebar').classList.toggle('collapsed');
      setTimeout(fitAllVisible, 120);
    };

    document.getElementById('btn-flip-sidebar').onclick = () => {
      state.settings.sidebarPosition = state.settings.sidebarPosition === 'right' ? 'left' : 'right';
      applyUiAppearance();
      syncSettingsUI();
      saveSettingsDebounced();
      toast(state.settings.sidebarPosition === 'right' ? 'Боковая панель перемещена направо' : 'Боковая панель перемещена налево', 'info');
    };

    const resizer = document.getElementById('sidebar-resizer');
    const sidebar = document.getElementById('sidebar');
    resizer.onmousedown = e => {
      e.preventDefault();
      resizer.classList.add('dragging');
      const scale = parseFloat(state.settings.uiScale) || 1.0;
      const onMove = ev => {
        const isRight = state.settings.sidebarPosition === 'right';
        const rawW = isRight ? (window.innerWidth - ev.clientX) : ev.clientX;
        const w = Math.max(220, Math.min(480, rawW / scale));
        sidebar.style.width = w + 'px';
        fitAllVisible();
      };
      const onUp = () => {
        resizer.classList.remove('dragging');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        fitAllVisible();
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    };

    // Sidebar segmented tabs + pointer drag-reorder with 8px anti-jiggle threshold
    const segNav = document.querySelector('.seg-nav');
    let segDragBtn = null;
    let segDragActive = false;
    let segStartX = 0, segStartY = 0;
    let segDropTarget = null;
    let segSuppressNextClick = false;

    segNav.querySelectorAll('.seg-btn').forEach(btn => {
      btn.addEventListener('mousedown', e => {
        if (e.button !== 0) return;
        segDragBtn = btn;
        segDragActive = false;
        segDropTarget = null;
        segStartX = e.clientX;
        segStartY = e.clientY;
      });

      btn.onclick = () => {
        if (segSuppressNextClick) {
          segSuppressNextClick = false;
          return;
        }
        segNav.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const target = btn.dataset.panel;
        document.querySelectorAll('.sidebar-panel').forEach(p => {
          p.style.display = p.id === `panel-${target}` ? '' : 'none';
        });
      };
    });

    window.addEventListener('mousemove', e => {
      if (!segDragBtn) return;
      const dist = Math.hypot(e.clientX - segStartX, e.clientY - segStartY);
      if (!segDragActive) {
        if (dist < 8) return; // 8px threshold prevents accidental drags on click!
        segDragActive = true;
        segDragBtn.classList.add('seg-dragging');
        document.body.style.cursor = 'grabbing';
      }

      const el = document.elementFromPoint(e.clientX, e.clientY);
      const hoveredBtn = el ? el.closest('.seg-nav .seg-btn') : null;
      segNav.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('seg-drop-target'));
      if (hoveredBtn && hoveredBtn !== segDragBtn) {
        hoveredBtn.classList.add('seg-drop-target');
        segDropTarget = hoveredBtn;
      } else {
        segDropTarget = null;
      }
    });

    window.addEventListener('mouseup', () => {
      if (!segDragBtn) return;
      const wasDragging = segDragActive;
      const dragged = segDragBtn;
      const target = segDropTarget;

      dragged.classList.remove('seg-dragging');
      segNav.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('seg-drop-target'));
      document.body.style.cursor = '';
      segDragBtn = null;
      segDragActive = false;
      segDropTarget = null;

      if (wasDragging) {
        segSuppressNextClick = true;
        setTimeout(() => { segSuppressNextClick = false; }, 60);
        if (target && target !== dragged) {
          const all = Array.from(segNav.querySelectorAll('.seg-btn'));
          const fromIdx = all.indexOf(dragged);
          const toIdx = all.indexOf(target);
          if (fromIdx < toIdx) target.after(dragged);
          else target.before(dragged);

          const newOrder = Array.from(segNav.querySelectorAll('.seg-btn')).map(b => b.dataset.panel);
          state.settings.sidebarTabOrder = newOrder;
          try { localStorage.setItem('auraterm_seg_order', JSON.stringify(newOrder)); } catch {}
          saveSettingsDebounced();
          toast('Порядок вкладок панели сохранён', 'info');
        }
      }
    });

    // Quick Connect bar — themed custom protocol dropdown
    const qcModeBtn = document.getElementById('qc-proto-mode');
    const qcProtoMenu = document.getElementById('qc-proto-menu');
    const QC_PROTO_OPTIONS = [
      { value: 'Ask', label: 'Спросить', sub: 'Выбор протокола после Enter', icon: '❓' },
      { value: 'Telnet', label: 'Telnet', sub: 'Порт 23 по умолчанию', icon: '⚡' },
      { value: 'Ssh', label: 'SSH', sub: 'Порт 22 + SFTP и мониторинг', icon: '🔒' },
      { value: 'Rdp', label: 'RDP', sub: 'Удалённый рабочий стол (:3389)', icon: '🖥' },
      { value: 'Web', label: 'Web (HTTP/S)', sub: 'Открыть веб-админку в браузере', icon: '🌐' },
      { value: 'RawTcp', label: 'Raw TCP', sub: 'Прямой TCP-сокет', icon: '🔌' }
    ];

    function closeQcProtoMenu() {
      if (qcProtoMenu) qcProtoMenu.style.display = 'none';
      if (qcModeBtn) qcModeBtn.classList.remove('open');
    }

    function openQcProtoMenu() {
      if (!qcModeBtn || !qcProtoMenu) return;
      hideAskPopover();
      const cur = state.settings.quickConnectMode || 'Ask';
      qcProtoMenu.innerHTML = QC_PROTO_OPTIONS.map(opt => `
        <button type="button" class="qc-proto-item ${opt.value === cur ? 'active' : ''}" data-qc-val="${opt.value}">
          <span class="qc-proto-item-ico">${opt.icon}</span>
          <span class="qc-proto-item-body">
            <span class="qc-proto-item-name">${opt.label}</span>
            <span class="qc-proto-item-sub">${opt.sub}</span>
          </span>
          ${opt.value === cur ? '<span class="qc-proto-item-chk">✓</span>' : ''}
        </button>
      `).join('');

      const rect = qcModeBtn.getBoundingClientRect();
      const scale = parseFloat(state.settings.uiScale) || 1;
      qcProtoMenu.style.left = Math.round(rect.left / scale) + 'px';
      qcProtoMenu.style.top = Math.round((rect.bottom + 6) / scale) + 'px';
      qcProtoMenu.style.display = '';
      qcModeBtn.classList.add('open');

      qcProtoMenu.querySelectorAll('[data-qc-val]').forEach(btn => {
        btn.onclick = e => {
          e.stopPropagation();
          const val = btn.dataset.qcVal;
          const opt = QC_PROTO_OPTIONS.find(o => o.value === val);
          state.settings.quickConnectMode = val;
          const lbl = document.getElementById('qc-proto-label');
          if (lbl && opt) lbl.textContent = opt.label;
          closeQcProtoMenu();
          saveSettingsDebounced();
          toast(`Протокол быстрого входа: ${opt ? opt.label : val}`, 'info');
        };
      });
    }

    if (qcModeBtn) {
      qcModeBtn.onclick = e => {
        e.stopPropagation();
        if (qcProtoMenu && qcProtoMenu.style.display !== 'none') closeQcProtoMenu();
        else openQcProtoMenu();
      };
    }
    document.addEventListener('click', e => {
      if (qcProtoMenu && qcProtoMenu.style.display !== 'none' && !qcProtoMenu.contains(e.target) && e.target !== qcModeBtn) {
        closeQcProtoMenu();
      }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'F11' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        setFullscreenMode(!isFullscreenMode);
        return;
      }
      if (e.key === 'Escape' && qcProtoMenu && qcProtoMenu.style.display !== 'none') closeQcProtoMenu();
    });

    const qcInput = document.getElementById('qc-input');
    document.getElementById('qc-go-btn').onclick = triggerQuickConnect;
    qcInput.onkeydown = async e => {
      const pop = document.getElementById('qc-ask-popover');
      const popVisible = pop.style.display !== 'none';
      if (popVisible && pop._options) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          askPopoverIndex = (askPopoverIndex + 1) % pop._options.length;
          pop._render();
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          askPopoverIndex = (askPopoverIndex - 1 + pop._options.length) % pop._options.length;
          pop._render();
          return;
        }
        if (e.key === 'Escape') { hideAskPopover(); return; }
        if (e.key === 'Enter') {
          e.preventDefault();
          const opt = pop._options[askPopoverIndex];
          hideAskPopover();
          qcInput.value = '';
          await openConnection({ protocol: opt.proto, host: askPopoverHost, port: opt.defPort, username: pop._username }, 'tab');
          return;
        }
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        triggerQuickConnect();
      } else if (e.key === 'Escape') {
        hideAskPopover();
      }
    };

    document.addEventListener('click', e => {
      if (!document.getElementById('qc-wrap').contains(e.target)) hideAskPopover();
      if (!document.getElementById('context-menu').contains(e.target)) {
        document.getElementById('context-menu').classList.add('hidden');
      }
      if (!document.getElementById('macro-popup').contains(e.target)) {
        document.getElementById('macro-popup').classList.add('hidden');
      }
      const pBar = document.getElementById('profile-bar');
      const pDd = document.getElementById('profile-dropdown');
      if (pBar && pDd && !pBar.contains(e.target)) pDd.style.display = 'none';
    });

    // Profile Switcher events
    const profPickerBtn = document.getElementById('btn-profile-picker');
    if (profPickerBtn) {
      profPickerBtn.onclick = e => {
        e.stopPropagation();
        const dd = document.getElementById('profile-dropdown');
        if (!dd) return;
        const open = dd.style.display !== 'none';
        if (!open) renderProfileBar();
        dd.style.display = open ? 'none' : 'flex';
      };
    }
    const manageProfBtn = document.getElementById('btn-manage-profiles');
    if (manageProfBtn) {
      manageProfBtn.onclick = () => window.AuraModals.openProfilesModal(appApi);
    }

    // ResizeObserver for automatic icon fallback in sidebar top nav & adaptive titlebar
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => updateAdaptiveLayout());
      const sbObs = document.getElementById('sidebar');
      const tbObs = document.getElementById('titlebar');
      if (sbObs) ro.observe(sbObs);
      if (tbObs) ro.observe(tbObs);
    }
    window.addEventListener('resize', () => updateAdaptiveLayout());

    // SSH Tunnels manager button in bottom statusbar
    const tunStatusBtn = document.getElementById('btn-tunnels-status');
    if (tunStatusBtn) {
      tunStatusBtn.onclick = () => window.AuraModals.openTunnelsModal(appApi);
    }

    // Pro Tools popup menu in bottom statusbar
    window.AuraProTools?.initToolsMenu(appApi);

    // Built-in Help button in bottom statusbar
    const helpStatusBtn = document.getElementById('btn-help-status');
    if (helpStatusBtn) {
      helpStatusBtn.onclick = () => window.AuraModals.openSettingsModal(appApi, 'help');
    }

    // Compact mode 1-click toggle in bottom statusbar
    const compactToggleBtn = document.getElementById('btn-compact-toggle');
    if (compactToggleBtn) {
      compactToggleBtn.onclick = () => {
        state.settings.compactMode = !state.settings.compactMode;
        applyUiAppearance();
        state.sessions.forEach(s => fitSession(s.id, true));
        saveSettingsDebounced();
        toast(state.settings.compactMode ? 'Включён компактный режим' : 'Включён стандартный режим', 'info');
      };
    }

    // Themes panel independent terminal contrast override
    const thOvSel = document.getElementById('themes-term-override');
    const thOvCol = document.getElementById('themes-term-custom-color');
    if (thOvSel) {
      thOvSel.onchange = () => {
        if (thOvSel.value === 'custom') {
          if (thOvCol) {
            thOvCol.style.display = '';
            state.settings.terminalSurfaceOverride = thOvCol.value || '#08090C';
          }
        } else {
          if (thOvCol) thOvCol.style.display = 'none';
          state.settings.terminalSurfaceOverride = thOvSel.value;
        }
        applyTheme(state.settings.themeId);
        saveSettingsDebounced();
      };
    }
    if (thOvCol) {
      thOvCol.oninput = () => {
        state.settings.terminalSurfaceOverride = thOvCol.value;
        applyTheme(state.settings.themeId);
        saveSettingsDebounced();
      };
    }

    // Toolbar split layout toggles (2 cols, 2 rows, 2x2 grid) & broadcast
    document.getElementById('btn-new-conn').onclick = () => window.AuraModals.openNewConnectionModal(appApi);

    let layoutToggleBusy = false;
    async function toggleTwoPaneLayout(direction) {
      const tab = getActiveTab();
      if (!tab || layoutToggleBusy) return;
      const leafIds = collectLeafIds(tab.tree);

      // If maximized, restore split view in requested direction
      if (tab.maximizedSessionId && leafIds.length === 2) {
        tab.maximizedSessionId = null;
        if (tab.tree.type === 'split') tab.tree.direction = direction;
        renderTabs();
        renderWorkspace();
        return;
      }

      // Already 2 panes in SAME direction -> toggle cleanly back to 1 pane!
      if (leafIds.length === 2 && tab.tree.type === 'split' && tab.tree.direction === direction) {
        const autoExtra = (tab.gridCreatedIds || []).filter(id => leafIds.includes(id) && id !== tab.activeSessionId);
        if (autoExtra.length) {
          autoExtra.forEach(id => closePane(id));
          tab.gridCreatedIds = [];
        } else {
          tab.maximizedSessionId = tab.activeSessionId;
          renderTabs();
          renderWorkspace();
        }
        return;
      }

      // Already 2 panes in OPPOSITE direction -> flip direction cleanly without adding panes!
      if (leafIds.length === 2 && tab.tree.type === 'split' && tab.tree.direction !== direction) {
        tab.tree.direction = direction;
        tab.maximizedSessionId = null;
        renderTabs();
        renderWorkspace();
        return;
      }

      // If 3+ panes (e.g. from 2x2 grid), collapse extra auto-created panes down to 2
      if (leafIds.length > 2) {
        const autoExtra = (tab.gridCreatedIds || []).filter(id => leafIds.includes(id) && id !== tab.activeSessionId);
        let kept = 0;
        const remaining = leafIds.slice();
        for (let i = autoExtra.length - 1; i >= 0 && remaining.length > 2; i--) {
          closePane(autoExtra[i]);
          const idx = remaining.indexOf(autoExtra[i]);
          if (idx >= 0) remaining.splice(idx, 1);
          kept++;
        }
        const curLeaves = collectLeafIds(tab.tree);
        if (curLeaves.length === 2) {
          tab.tree = { type: 'split', direction, ratio: 0.5, first: { type: 'leaf', sessionId: curLeaves[0] }, second: { type: 'leaf', sessionId: curLeaves[1] } };
          tab.maximizedSessionId = null;
          renderTabs();
          renderWorkspace();
          return;
        }
        if (kept === 0) {
          toast('В текущей вкладке уже открыто несколько сессий — используйте кнопки разделения на заголовке окна.', 'info');
          return;
        }
      }

      // Single pane -> split cleanly into 2 panes!
      layoutToggleBusy = true;
      try {
        tab.maximizedSessionId = null;
        tab.gridCreatedIds = tab.gridCreatedIds || [];
        const firstId = tab.activeSessionId;
        await openConnection({ protocol: 'Local' }, direction === 'horizontal' ? 'split-h' : 'split-v', firstId);
        tab.gridCreatedIds.push(tab.activeSessionId);
        renderTabs();
        renderWorkspace();
      } finally {
        layoutToggleBusy = false;
      }
    }

    document.getElementById('btn-split-h').onclick = () => toggleTwoPaneLayout('horizontal');
    document.getElementById('btn-split-v').onclick = () => toggleTwoPaneLayout('vertical');

    document.getElementById('btn-split-grid').onclick = async () => {
      const tab = getActiveTab();
      if (!tab || layoutToggleBusy) return;

      const leafIds = collectLeafIds(tab.tree);

      // If maximized while having multiple panes, restore the grid view
      if (tab.maximizedSessionId && leafIds.length > 1) {
        tab.maximizedSessionId = null;
        renderTabs();
        renderWorkspace();
        return;
      }

      // If already in 2x2 grid (4+ panes), toggle back to single pane cleanly
      if (leafIds.length >= 4) {
        if (tab.gridCreatedIds && tab.gridCreatedIds.length) {
          const toClose = tab.gridCreatedIds.filter(id => leafIds.includes(id) && id !== tab.activeSessionId);
          const kept = leafIds.find(id => !toClose.includes(id)) || tab.activeSessionId;
          toClose.forEach(id => {
            if (id !== kept) closePane(id);
          });
          tab.gridCreatedIds = [];
          tab.activeSessionId = kept;
          renderTabs();
          renderWorkspace();
        } else {
          tab.maximizedSessionId = tab.activeSessionId;
          renderTabs();
          renderWorkspace();
        }
        return;
      }

      // Build clean 2x2 grid without duplicating beyond 4 panes
      layoutToggleBusy = true;
      try {
        tab.maximizedSessionId = null;
        tab.gridCreatedIds = tab.gridCreatedIds || [];

        if (leafIds.length === 1) {
          const p1 = leafIds[0];
          await openConnection({ protocol: 'Local' }, 'split-h', p1);
          const p2 = tab.activeSessionId;
          tab.gridCreatedIds.push(p2);
          await openConnection({ protocol: 'Local' }, 'split-v', p1);
          tab.gridCreatedIds.push(tab.activeSessionId);
          await openConnection({ protocol: 'Local' }, 'split-v', p2);
          tab.gridCreatedIds.push(tab.activeSessionId);
          tab.activeSessionId = p1;
        } else if (leafIds.length === 2) {
          await openConnection({ protocol: 'Local' }, 'split-v', leafIds[0]);
          tab.gridCreatedIds.push(tab.activeSessionId);
          await openConnection({ protocol: 'Local' }, 'split-v', leafIds[1]);
          tab.gridCreatedIds.push(tab.activeSessionId);
          tab.activeSessionId = leafIds[0];
        } else if (leafIds.length === 3) {
          await openConnection({ protocol: 'Local' }, 'split-v', leafIds[2]);
          tab.gridCreatedIds.push(tab.activeSessionId);
        }

        renderTabs();
        renderWorkspace();
      } finally {
        layoutToggleBusy = false;
      }
    };
    document.getElementById('btn-broadcast').onclick = () => {
      const tab = getActiveTab();
      if (!tab) return;
      tab.broadcast = !tab.broadcast;
      renderTabs();
      setActivePane(tab.activeSessionId);
      toast(tab.broadcast ? 'Вещание включено: ввод идёт во все окна вкладки' : 'Вещание отключено', 'info');
    };

    // Sidebar action buttons
    document.getElementById('btn-add-bookmark').onclick = () => window.AuraModals.openBookmarkModal(appApi);
    const addBmGrpBtn = document.getElementById('btn-add-bm-group');
    if (addBmGrpBtn) {
      addBmGrpBtn.onclick = () => {
        window.AuraModals.openTextPromptModal('Новая группа закладок', 'Название категории / папки:', '', name => {
          if (!Array.isArray(state.settings.bookmarkGroups)) state.settings.bookmarkGroups = [];
          const exists = getAllBookmarkGroups().some(g => g.toLowerCase() === name.toLowerCase());
          if (exists) { toast(`Группа «${name}» уже существует`, 'warning'); return; }
          state.settings.bookmarkGroups.push(name);
          renderBookmarks();
          saveSettingsDebounced();
          toast(`Группа закладок «${name}» создана`, 'success');
        });
      };
    }
    document.getElementById('btn-quick-local').onclick = e => {
      e.stopPropagation();
      openShellPickerMenu(e.currentTarget);
    };
    document.getElementById('search-bookmarks').oninput = renderBookmarks;

    document.getElementById('btn-add-subnet').onclick = () => window.AuraModals.openSubnetRuleModal(appApi);
    const runTester = async () => {
      const ip = document.getElementById('tester-ip').value.trim();
      const proto = document.getElementById('tester-proto').value;
      const resEl = document.getElementById('tester-result');
      if (!ip) { resEl.textContent = 'Введите IP, чтобы увидеть какое правило сработает.'; return; }
      try {
        const res = await rpc('testSubnetMatch', { host: ip, protocol: proto });
        if (res.source === 'Bookmark') {
          resEl.innerHTML = `<b style="color:var(--accent);">★ Закладка «${esc(res.ruleName)}»</b><br>Логин: <code>${esc(res.username)}</code> ${res.hasPassword ? '(пароль задан)' : ''}`;
        } else if (res.source === 'SubnetRule') {
          resEl.innerHTML = `<b style="color:var(--success);">✓ Правило «${esc(res.ruleName)}»</b> [${esc(res.matchedPattern)}]<br>Логин: <code>${esc(res.username)}</code> ${res.hasPassword ? '(пароль задан)' : ''}`;
        } else {
          resEl.innerHTML = `<span style="color:var(--warning);">Нет совпадения</span> — потребуется ручной ввод.`;
        }
      } catch (e) { resEl.textContent = e.message; }
    };
    document.getElementById('tester-ip').oninput = runTester;
    document.getElementById('tester-proto').onchange = runTester;

    document.getElementById('btn-add-macro').onclick = () => window.AuraModals.openMacroModal(appApi);
    document.getElementById('btn-add-macro-folder').onclick = () => {
      window.AuraModals.openTextPromptModal('Новая группа макросов', 'Название категории / папки:', '', name => {
        if (!Array.isArray(state.settings.macroFolders)) state.settings.macroFolders = [];
        const exists = getAllMacroFolders().some(f => f.toLowerCase() === name.toLowerCase());
        if (exists) {
          toast(`Группа «${name}» уже существует`, 'warning');
          return;
        }
        state.settings.macroFolders.push(name);
        renderMacros();
        saveSettingsDebounced();
        toast(`Группа «${name}» создана`, 'success');
      });
    };
    document.getElementById('btn-record-macro').onclick = toggleMacroRecording;
    document.getElementById('search-macros').oninput = renderMacros;

    const createThemeBtn = document.getElementById('btn-create-theme');
    if (createThemeBtn) {
      createThemeBtn.onclick = () => window.AuraModals.openThemeBuilderModal(appApi, null);
    }

    // Dedicated two-pane Categorized Settings buttons
    document.getElementById('btn-open-settings').onclick = () => window.AuraModals.openSettingsModal(appApi, 'ui');
    const sideSetBtn = document.getElementById('btn-open-settings-side');
    if (sideSetBtn) sideSetBtn.onclick = () => window.AuraModals.openSettingsModal(appApi, 'ui');

    // Ctrl+Space popup keyboard
    const mpSearch = document.getElementById('macro-popup-search');
    mpSearch.oninput = () => { popupIdx = 0; renderMacroPopup(); };
    mpSearch.onkeydown = e => {
      const items = document.querySelectorAll('.macro-popup-item');
      if (e.key === 'Escape') { closeMacroPopup(); return; }
      if (e.key === 'ArrowDown' && items.length) {
        e.preventDefault();
        popupIdx = (popupIdx + 1) % items.length;
        renderMacroPopup();
      } else if (e.key === 'ArrowUp' && items.length) {
        e.preventDefault();
        popupIdx = (popupIdx - 1 + items.length) % items.length;
        renderMacroPopup();
      } else if (e.key === 'Enter' && items.length) {
        e.preventDefault();
        const id = items[popupIdx]?.dataset.id;
        closeMacroPopup();
        if (id) runMacroById(id);
      }
    };

    // Vault unlock screen
    const tryUnlock = async () => {
      const pw = document.getElementById('unlock-input').value;
      const errEl = document.getElementById('unlock-error');
      try {
        const res = await rpc('unlockVault', { password: pw });
        errEl.style.display = 'none';
        applyState(res);
        if (state.tabs.length === 0) await openConnection({ protocol: 'Local' }, 'tab');
      } catch (e) {
        errEl.textContent = e.message;
        errEl.style.display = '';
      }
    };
    document.getElementById('btn-unlock').onclick = tryUnlock;
    document.getElementById('unlock-input').onkeydown = e => { if (e.key === 'Enter') tryUnlock(); };

    // Ctrl+K Command Palette events
    const cpBackdrop = document.getElementById('cmd-palette-backdrop');
    const cpInput = document.getElementById('cmd-palette-input');
    if (cpBackdrop && cpInput) {
      cpBackdrop.onclick = e => { if (e.target === cpBackdrop) closeCommandPalette(); };
      cpInput.oninput = () => { cmdPalIdx = 0; renderCommandPalette(); };
      cpInput.onkeydown = e => {
        if (e.key === 'Escape') { e.preventDefault(); closeCommandPalette(); return; }
        if (e.key === 'ArrowDown' && cmdPalItems.length) {
          e.preventDefault();
          cmdPalIdx = (cmdPalIdx + 1) % cmdPalItems.length;
          renderCommandPalette();
        } else if (e.key === 'ArrowUp' && cmdPalItems.length) {
          e.preventDefault();
          cmdPalIdx = (cmdPalIdx - 1 + cmdPalItems.length) % cmdPalItems.length;
          renderCommandPalette();
        } else if (e.key === 'Enter' && cmdPalItems.length) {
          e.preventDefault();
          const item = cmdPalItems[cmdPalIdx];
          closeCommandPalette();
          if (item) item.run();
        }
      };
    }

    // Global hotkeys (physical e.code — works on RU, EN, and any layout!)
    window.addEventListener('keydown', e => {
      if (window.__auratermRecordingHotkey || e.defaultPrevented) return;

      if (matchesHotkey(e, 'commandPalette')) {
        e.preventDefault();
        openCommandPalette();
      } else if (matchesHotkey(e, 'composeBar')) {
        e.preventDefault();
        window.AuraProTools?.toggleComposeBar(appApi);
      } else if (matchesHotkey(e, 'macroPopup')) {
        e.preventDefault();
        openMacroPopup();
      } else if (matchesHotkey(e, 'settings')) {
        e.preventDefault();
        window.AuraModals.openSettingsModal(appApi, 'ui');
      } else if (matchesHotkey(e, 'toggleSidebar')) {
        e.preventDefault();
        document.getElementById('btn-toggle-sidebar').click();
      } else if (matchesHotkey(e, 'newLocalTab')) {
        e.preventDefault();
        openConnection({ protocol: 'Local' }, 'tab');
      } else if (matchesHotkey(e, 'splitH')) {
        e.preventDefault();
        openConnection({ protocol: 'Local' }, 'split-h');
      } else if (matchesHotkey(e, 'splitV')) {
        e.preventDefault();
        openConnection({ protocol: 'Local' }, 'split-v');
      } else if (matchesHotkey(e, 'findInPane')) {
        const tab = getActiveTab();
        if (tab && tab.activeSessionId) {
          e.preventDefault();
          togglePaneSearch(tab.activeSessionId);
        }
      } else if (e.code === 'Escape' || e.key === 'Escape') {
        window.AuraModals.closeSubModal();
      }
    });

    // Terminal tab drag-to-reorder (8px threshold) & drag-out to detach into separate window
    window.addEventListener('mousemove', e => {
      if (!tabDragState) return;
      const dx = e.clientX - tabDragState.startX;
      const dy = e.clientY - tabDragState.startY;
      if (!tabDragState.active) {
        if (Math.hypot(dx, dy) < 8) return;
        tabDragState.active = true;
        tabDragState.el.classList.add('tab-dragging');
        document.body.style.cursor = 'grabbing';
      }

      const stripRect = document.getElementById('tab-strip').getBoundingClientRect();
      const outsideStrip = e.clientY > stripRect.bottom + 42 || e.clientY < stripRect.top - 32;
      tabDragState.detaching = outsideStrip;

      document.querySelectorAll('.tab-item').forEach(t => t.classList.remove('tab-drop-target'));
      if (outsideStrip) {
        tabDragState.dropTargetId = null;
        if (!tabDetachGhost) {
          tabDetachGhost = document.createElement('div');
          tabDetachGhost.className = 'tab-detach-ghost';
          tabDetachGhost.textContent = '↗ Открепить в отдельное окно';
          document.body.appendChild(tabDetachGhost);
        }
        tabDetachGhost.style.left = (e.clientX + 12) + 'px';
        tabDetachGhost.style.top = (e.clientY + 12) + 'px';
      } else {
        if (tabDetachGhost) { tabDetachGhost.remove(); tabDetachGhost = null; }
        const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.tab-item');
        if (over && over.dataset.tabId !== tabDragState.tabId) {
          over.classList.add('tab-drop-target');
          tabDragState.dropTargetId = over.dataset.tabId;
        } else {
          tabDragState.dropTargetId = null;
        }
      }
    });

    window.addEventListener('mouseup', e => {
      if (!tabDragState) return;
      const st = tabDragState;
      tabDragState = null;
      document.body.style.cursor = '';
      if (tabDetachGhost) { tabDetachGhost.remove(); tabDetachGhost = null; }
      st.el.classList.remove('tab-dragging');
      document.querySelectorAll('.tab-item').forEach(t => t.classList.remove('tab-drop-target'));

      if (!st.active) return;
      window._suppressTabClick = true;
      setTimeout(() => { window._suppressTabClick = false; }, 60);

      if (st.detaching) {
        detachTabToNewWindow(st.tabId, e.clientX, e.clientY);
        return;
      }

      if (st.dropTargetId && st.dropTargetId !== st.tabId) {
        const fromIdx = state.tabs.findIndex(t => t.id === st.tabId);
        const toIdx = state.tabs.findIndex(t => t.id === st.dropTargetId);
        if (fromIdx >= 0 && toIdx >= 0) {
          const [moved] = state.tabs.splice(fromIdx, 1);
          state.tabs.splice(toIdx, 0, moved);
          renderTabs();
        }
      }
    });

    let resizeFitTimer = null;
    let resizeRaf = 0;
    window.addEventListener('resize', () => {
      if (!resizeRaf) {
        resizeRaf = requestAnimationFrame(() => {
          resizeRaf = 0;
          const tb = document.getElementById('titlebar');
          const scale = parseFloat(state.settings.uiScale) || 1.0;
          if (tb) tb.classList.toggle('compact', (window.innerWidth / scale) < 1160);
          updateAdaptiveLayout();
        });
      }
      clearTimeout(resizeFitTimer);
      resizeFitTimer = setTimeout(fitAllVisible, 55);
    });
  }

  const DEFAULT_HOTKEYS = {
    commandPalette: { label: 'Палитра команд', desc: 'Быстрый поиск вкладок, закладок, макросов и действий', defaultCode: 'Ctrl+KeyK' },
    macroPopup:     { label: 'Быстрое меню макросов', desc: 'Всплывающий список команд прямо над терминалом', defaultCode: 'Ctrl+Space' },
    settings:       { label: 'Настройки программы', desc: 'Открыть окно параметров AuraTerm', defaultCode: 'Ctrl+Comma' },
    toggleSidebar:  { label: 'Скрыть / показать панель', desc: 'Переключение боковой панели (Режим Фокус)', defaultCode: 'Ctrl+KeyB' },
    newLocalTab:    { label: 'Новая локальная вкладка', desc: 'Открыть PowerShell / CMD', defaultCode: 'Ctrl+KeyT' },
    splitH:         { label: 'Разделить окно справа', desc: 'Открыть второе окно по горизонтали', defaultCode: 'Ctrl+Shift+KeyD' },
    splitV:         { label: 'Разделить окно снизу', desc: 'Открыть второе окно по вертикали', defaultCode: 'Ctrl+Shift+KeyE' },
    findInPane:     { label: 'Поиск в терминале', desc: 'Открыть строку поиска в активной панели', defaultCode: 'Ctrl+KeyF' },
    composeBar:     { label: 'Командная строка (Compose Bar)', desc: 'Плавающее поле ввода и отправки многострочных команд', defaultCode: 'Alt+KeyC' }
  };

  function normalizeLegacyHotkey(hk) {
    if (!hk) return '';
    if (hk === 'Alt+M') return 'Alt+KeyM';
    if (hk === 'Ctrl+Shift+M') return 'Ctrl+Shift+KeyM';
    if (hk === 'Ctrl+Space') return 'Ctrl+Space';
    if (hk === 'F1') return 'F1';
    return hk;
  }

  function eventToPhysicalCombo(ev) {
    const code = ev.code || '';
    if (!code || code.startsWith('Control') || code.startsWith('Shift') || code.startsWith('Alt') || code.startsWith('Meta')) {
      return '';
    }
    const parts = [];
    if (ev.ctrlKey) parts.push('Ctrl');
    if (ev.shiftKey) parts.push('Shift');
    if (ev.altKey) parts.push('Alt');
    parts.push(code);
    return parts.join('+');
  }

  function formatHotkeyDisplay(combo) {
    if (!combo) return 'Не задано';
    return combo.split('+').map(part => {
      if (part.startsWith('Key')) return part.slice(3);
      if (part.startsWith('Digit')) return part.slice(5);
      if (part === 'Comma') return ',';
      if (part === 'Period') return '.';
      if (part === 'Slash') return '/';
      if (part === 'Backquote') return '`';
      if (part === 'Minus') return '-';
      if (part === 'Equal') return '=';
      if (part === 'BracketLeft') return '[';
      if (part === 'BracketRight') return ']';
      return part;
    }).join('+');
  }

  function getHotkeyBinding(actionId) {
    const custom = state.settings.customHotkeys && state.settings.customHotkeys[actionId];
    if (custom !== undefined) return custom;
    if (actionId === 'macroPopup' && state.settings.macroPopupHotkey) {
      return normalizeLegacyHotkey(state.settings.macroPopupHotkey);
    }
    return DEFAULT_HOTKEYS[actionId]?.defaultCode || '';
  }

  function matchesHotkey(ev, actionId) {
    const binding = getHotkeyBinding(actionId);
    if (!binding) return false;
    const pressed = eventToPhysicalCombo(ev);
    return !!pressed && pressed.toLowerCase() === binding.toLowerCase();
  }

  function matchesMacroPopupHotkey(ev) {
    return matchesHotkey(ev, 'macroPopup');
  }

  // ==================== SMART TABS, LIVE CWD & MULTI-LINE PASTE GUARD ====================
  function isSmartTabsEnabled() {
    try {
      const v = localStorage.getItem('auraterm_smart_tabs');
      if (v !== null) return v === '1';
    } catch {}
    return state.settings.smartTabNotifications !== false;
  }

  function isMultiLinePasteGuardEnabled() {
    try {
      const v = localStorage.getItem('auraterm_warn_multiline_paste');
      if (v !== null) return v === '1';
    } catch {}
    return state.settings.warnMultiLinePaste !== false;
  }

  function safePasteText(sessionId, text) {
    if (!text) return;
    const normalized = String(text);
    // Warn on ANY newline (including trailing Enter!), because a trailing newline executes the command immediately!
    const hasNewline = /[\r\n]/.test(normalized);
    if (!hasNewline || !isMultiLinePasteGuardEnabled() || !window.AuraModals?.showSubModal) {
      sendUserInput(sessionId, normalized);
      return;
    }

    const lines = normalized.replace(/\r\n/g, '\n').split('\n');
    const preview = lines.slice(0, 12).join('\n') + (lines.length > 12 ? `\n… (ещё ${lines.length - 12} строк)` : '');
    window.AuraModals.showSubModal(`
      <div class="modal-header">
        <div class="modal-title">⚠ Осторожная вставка (${lines.length} строк)</div>
        <button class="mini-btn" id="mlp-close">✕</button>
      </div>
      <div class="modal-body" style="gap:10px;">
        <div style="font-size:12px;color:var(--text-muted);">Буфер обмена содержит переносы строк — команды могут выполниться в терминале сразу после вставки:</div>
        <pre class="input mono" style="max-height:190px;overflow:auto;padding:8px 10px;font-size:11.5px;margin:0;white-space:pre-wrap;word-break:break-all;">${esc(preview)}</pre>
        <label class="checkbox-row" style="font-size:11.5px;color:var(--text-muted);">
          <input type="checkbox" id="mlp-dont-ask" />
          Больше не предупреждать при многострочной вставке
        </label>
      </div>
      <div class="modal-footer">
        <button class="btn" id="mlp-cancel">Отмена</button>
        <button class="btn btn-primary" id="mlp-ok">Вставить (${lines.length} строк)</button>
      </div>
    `, { width: '540px' });

    const close = () => {
      window.AuraModals.closeSubModal();
      state.sessions.get(sessionId)?.term?.focus();
    };
    document.getElementById('mlp-close').onclick = close;
    document.getElementById('mlp-cancel').onclick = close;
    document.getElementById('mlp-ok').onclick = () => {
      if (document.getElementById('mlp-dont-ask')?.checked) {
        state.settings.warnMultiLinePaste = false;
        try { localStorage.setItem('auraterm_warn_multiline_paste', '0'); } catch {}
      }
      window.AuraModals.closeSubModal();
      sendUserInput(sessionId, normalized);
      state.sessions.get(sessionId)?.term?.focus();
    };
  }

  function getBellMode() {
    try {
      const v = localStorage.getItem('auraterm_bell_mode');
      if (v) return v;
    } catch {}
    return state.settings.bellMode || 'visual';
  }

  function getBellSound() {
    try {
      const v = localStorage.getItem('auraterm_bell_sound');
      if (v) return v;
    } catch {}
    return state.settings.bellSound || 'chime';
  }

  function getBellVolume() {
    try {
      const v = parseInt(localStorage.getItem('auraterm_bell_volume') || '', 10);
      if (!isNaN(v)) return Math.max(10, Math.min(100, v));
    } catch {}
    const sv = parseInt(state.settings.bellVolume, 10);
    return !isNaN(sv) ? Math.max(10, Math.min(100, sv)) : 50;
  }

  function getBellRepeat() {
    try {
      const v = parseInt(localStorage.getItem('auraterm_bell_repeat') || '', 10);
      if (!isNaN(v)) return Math.max(1, Math.min(5, v));
    } catch {}
    const sv = parseInt(state.settings.bellRepeat, 10);
    return !isNaN(sv) ? Math.max(1, Math.min(5, sv)) : 1;
  }

  function getBellIntervalMs() {
    try {
      const v = parseInt(localStorage.getItem('auraterm_bell_interval') || '', 10);
      if (!isNaN(v)) return Math.max(200, Math.min(5000, v));
    } catch {}
    const sv = parseInt(state.settings.bellIntervalMs, 10);
    return !isNaN(sv) ? Math.max(200, Math.min(5000, sv)) : 600;
  }

  function isFlashTaskbarEnabled() {
    try {
      const v = localStorage.getItem('auraterm_flash_taskbar');
      if (v !== null) return v === '1';
    } catch {}
    return state.settings.flashTaskbar !== false;
  }

  let activeBellTimers = [];
  function stopBellSeries() {
    activeBellTimers.forEach(t => clearTimeout(t));
    activeBellTimers = [];
  }

  function playSingleBellTone(isDone = false, sound = null, volumePct = null) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const preset = sound || getBellSound();
      const vol = (volumePct != null ? volumePct : getBellVolume()) / 100;
      const baseGain = Math.max(0.01, Math.min(0.45, vol * 0.24));
      const now = ctx.currentTime;

      const playNote = (type, freq, startOffset, dur, gainMul = 1.0, freqEnd = null) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + startOffset);
        if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, now + startOffset + dur);
        g.gain.setValueAtTime(0.0001, now + startOffset);
        g.gain.linearRampToValueAtTime(baseGain * gainMul, now + startOffset + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + dur + 0.02);
      };

      let totalMs = 340;
      if (preset === 'crystal') {
        playNote('sine', isDone ? 1046.5 : 880, 0, 0.28, 0.9);
        playNote('triangle', isDone ? 2093 : 1760, 0.02, 0.24, 0.35);
        if (isDone) playNote('sine', 1318.5, 0.09, 0.3, 0.85);
        totalMs = 460;
      } else if (preset === 'radar') {
        playNote('sine', 523.25, 0, 0.13, 0.85);
        playNote('sine', 659.25, 0.09, 0.14, 0.9);
        if (isDone) playNote('sine', 783.99, 0.18, 0.22, 1.0);
        totalMs = 480;
      } else if (preset === 'retro') {
        playNote('square', isDone ? 880 : 750, 0, 0.08, 0.45);
        if (isDone) playNote('square', 1175, 0.10, 0.10, 0.45);
        totalMs = 280;
      } else if (preset === 'sonar') {
        playNote('sine', isDone ? 440 : 392, 0, 0.36, 1.0, isDone ? 587 : 360);
        playNote('sine', isDone ? 880 : 784, 0.01, 0.26, 0.3);
        totalMs = 440;
      } else {
        // Default: chime (мягкий дзынь)
        playNote('sine', isDone ? 740 : 620, 0, 0.14, 0.9);
        if (isDone) playNote('sine', 988, 0.08, 0.22, 0.95);
        totalMs = 360;
      }
      setTimeout(() => ctx.close().catch(() => {}), totalMs);
    } catch {}
  }

  function playBellChime(isDone = false, opts = null) {
    stopBellSeries();
    const sound = opts?.sound || getBellSound();
    const vol = opts?.volume != null ? opts.volume : getBellVolume();
    const repeat = opts?.repeat != null ? opts.repeat : (isDone ? getBellRepeat() : 1);
    const intervalMs = opts?.intervalMs != null ? opts.intervalMs : getBellIntervalMs();

    playSingleBellTone(isDone, sound, vol);
    for (let i = 1; i < repeat; i++) {
      const tid = setTimeout(() => {
        playSingleBellTone(isDone, sound, vol);
      }, i * intervalMs);
      activeBellTimers.push(tid);
    }
  }

  let lastBellAt = 0;
  function triggerTerminalBell(sessionId, isTaskDone = false) {
    const now = Date.now();
    if (!isTaskDone && now - lastBellAt < 350) return;
    lastBellAt = now;

    const mode = getBellMode();
    if (mode === 'visual' || mode === 'both') {
      const entry = state.sessions.get(sessionId);
      if (entry?.wrapperEl) {
        entry.wrapperEl.classList.remove('bell-flash');
        void entry.wrapperEl.offsetWidth;
        entry.wrapperEl.classList.add('bell-flash');
        setTimeout(() => entry.wrapperEl?.classList.remove('bell-flash'), 450);
      }
    }
    if (mode === 'sound' || mode === 'both') {
      playBellChime(isTaskDone);
    }
    if (isFlashTaskbarEnabled()) {
      // MainWindow.xaml.cs checks native WPF IsActive so it reliably flashes whenever AuraTerm is minimized or unfocused
      fire('windowAction', { command: 'flashTaskbar' });
    }
  }

  function getNotifyScope() {
    try {
      const v = localStorage.getItem('auraterm_notify_scope');
      if (v) return v;
    } catch {}
    return state.settings.smartNotifyScope || 'system';
  }

  function showSmartCompletionToast(tab) {
    const scope = getNotifyScope();
    if (scope === 'system') {
      fire('windowAction', { command: `notify:AuraTerm — Задача завершена||${tab.title}` });
    }
    if (scope === 'badge') return;
    const box = document.getElementById('toast-container');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'toast smart-done';
    el.innerHTML = `<span style="font-weight:600;color:var(--success);">✓ Задача завершена</span> · <span style="opacity:.9;">${esc(tab.title)}</span> <span style="font-size:10.5px;opacity:.65;margin-left:4px;">(нажмите для перехода)</span>`;
    el.onclick = () => {
      state.activeTabId = tab.id;
      tab._smartState = null;
      renderTabs();
      renderWorkspace();
      el.remove();
    };
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.3s ease';
      setTimeout(() => el.remove(), 320);
    }, 4500);
  }

  function trackSmartTabActivity(sessionId, rawChunk) {
    if (!rawChunk) return;
    const entry = state.sessions.get(sessionId);
    const tab = state.tabs.find(t => collectLeafIds(t.tree).includes(sessionId));
    if (!entry || !tab) return;

    // 1. Live Current Working Directory (OSC 7 / Windows & Linux prompts)
    const clean = rawChunk.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '');
    let cwd = null;
    const osc7 = rawChunk.match(/\x1b\]7;file:\/\/[^\/]*([^\x07\x1b]+)(?:\x07|\x1b\\)/);
    if (osc7) {
      try { cwd = decodeURIComponent(osc7[1]).replace(/^\/([A-Za-z]:)/, '$1'); } catch {}
    } else {
      const mWin = clean.match(/(?:^|\r|\n)(?:PS\s+)?([A-Za-z]:\\[^>\r\n]{0,120})>\s*$/);
      if (mWin) cwd = mWin[1].trim();
      else {
        const mNix = clean.match(/(?:^|\r|\n)[a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+:([~\/][^$#\r\n]{0,100})[$#]\s*$/);
        if (mNix) cwd = mNix[1].trim();
      }
    }
    if (cwd && entry._cwd !== cwd) {
      entry._cwd = cwd;
      const chip = entry.wrapperEl?.querySelector('.pane-cwd-chip');
      if (chip) {
        const shortCwd = cwd.length > 34 ? '…' + cwd.slice(-32) : cwd;
        chip.textContent = '📂 ' + shortCwd;
        chip.title = 'Текущий каталог: ' + cwd;
        chip.style.display = '';
      }
    }

    // 2. OSC 9;4 standard progress bar sequence (winget, apt, npm, Windows Terminal compatible)
    const oscProg = rawChunk.match(/\x1b\]9;4;(\d)(?:;(\d+))?(?:\x07|\x1b\\)/);
    if (oscProg) {
      const pState = parseInt(oscProg[1], 10) || 0;
      const pPct = parseInt(oscProg[2] || '0', 10) || 0;
      tab._progress = pState === 0 ? null : { state: pState, pct: pPct };
      renderTabs();
    }

    // 3. Background tab OR minimized/unfocused window activity & completion alerts (Smart Tabs)
    if (!isSmartTabsEnabled()) return;
    // Ignore initial shell/SSH login banner during the first 4s after opening or detaching a session
    if (Date.now() - (entry._createdAt || 0) < 4000) return;
    const isWindowAway = document.hidden || !document.hasFocus();
    const isBackground = (tab.id !== state.activeTabId) || isWindowAway;
    if (!isBackground) {
      tab._bgBytes = 0;
      tab._bgChunks = 0;
      if (tab._idleDoneTimer) { clearTimeout(tab._idleDoneTimer); tab._idleDoneTimer = null; }
      return;
    }

    tab._bgChunks = (tab._bgChunks || 0) + 1;
    tab._bgBytes = (tab._bgBytes || 0) + clean.length;
    if (tab._bgChunks >= 3 || tab._bgBytes >= 180) {
      if (tab._smartState !== 'busy') {
        tab._smartState = 'busy';
        renderTabs();
      }
      if (tab._idleDoneTimer) clearTimeout(tab._idleDoneTimer);
      tab._idleDoneTimer = setTimeout(() => {
        tab._idleDoneTimer = null;
        if (!state.tabs.includes(tab)) return;
        const stillAway = (tab.id !== state.activeTabId) || document.hidden || !document.hasFocus();
        if (stillAway && tab._smartState === 'busy') {
          tab._smartState = 'done';
          tab._bgBytes = 0;
          tab._bgChunks = 0;
          renderTabs();
          showSmartCompletionToast(tab);
          triggerTerminalBell(sessionId, true);
        }
      }, 3500);
    }
  }

  window.addEventListener('focus', () => {
    stopBellSeries();
    const activeTab = getActiveTab();
    if (activeTab) {
      if (activeTab._idleDoneTimer) { clearTimeout(activeTab._idleDoneTimer); activeTab._idleDoneTimer = null; }
      activeTab._bgBytes = 0;
      activeTab._bgChunks = 0;
      if (activeTab._smartState === 'done' || activeTab._smartState === 'busy') {
        activeTab._smartState = null;
        renderTabs();
      }
    }
  });

  function updateTunnelStatusPill() {
    const btn = document.getElementById('btn-tunnels-status');
    if (!btn) return;
    const statuses = state.tunnelStatuses || {};
    const activeCnt = Object.values(statuses).filter(s => s && s.running).length;
    btn.classList.toggle('active', activeCnt > 0);
    btn.textContent = activeCnt > 0 ? `🚇 Туннели: ${activeCnt}` : '🚇 Туннели';
  }
  appApi.updateTunnelStatusPill = updateTunnelStatusPill;

  // Expose helpers on appApi
  appApi.DEFAULT_HOTKEYS = DEFAULT_HOTKEYS;
  appApi.getHotkeyBinding = getHotkeyBinding;
  appApi.formatHotkeyDisplay = formatHotkeyDisplay;
  appApi.eventToPhysicalCombo = eventToPhysicalCombo;
  appApi.getProfiles = getProfiles;
  appApi.getActiveProfileId = getActiveProfileId;
  appApi.collectLeafIds = collectLeafIds;
  appApi.matchesActiveProfile = matchesActiveProfile;
  appApi.renderProfileBar = renderProfileBar;
  appApi.switchProfile = switchProfile;

  // ==================== GLOBAL SHORTCUTS HELPER ====================
  const ANSI_SPLIT_RX = /(\x1B\[[0-9;?]*[ -/]*[@-~]|\x1B\][^\x07]*\x07)/g;
  let compiledHighlightRules = [];

  function hexToAnsiPrefix(hex, bold) {
    const clean = (hex || '#64D2FF').replace('#', '');
    if (clean.length !== 6) return '';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `\x1b[${bold ? '1;' : ''}38;2;${r};${g};${b}m`;
  }

  function compileHighlightRules() {
    compiledHighlightRules = [];
    const rules = state.settings.highlightRules || [];
    for (const r of rules) {
      if (!r.enabled || !r.pattern) continue;
      try {
        compiledHighlightRules.push({
          rx: new RegExp(r.pattern, 'gi'),
          open: hexToAnsiPrefix(r.color, r.bold),
          close: r.bold ? '\x1b[22;39m' : '\x1b[39m'
        });
      } catch {}
    }
  }

  function applySyntaxHighlight(term, chunk) {
    if (state.settings.enableSyntaxHighlighting === false || !compiledHighlightRules.length || !chunk) {
      return chunk;
    }
    // Never alter alternate-screen full-screen apps (vim, nano, htop, mc)
    try {
      if (term?.buffer?.active?.type === 'alternate') return chunk;
    } catch {}

    // Single-pass ANSI split: apply all highlight rules only to plain visible text segments
    const parts = chunk.split(ANSI_SPLIT_RX);
    let changed = false;
    for (let i = 0; i < parts.length; i += 2) {
      let seg = parts[i];
      if (!seg) continue;
      for (let r = 0; r < compiledHighlightRules.length; r++) {
        const rule = compiledHighlightRules[r];
        rule.rx.lastIndex = 0;
        if (!rule.rx.test(seg)) continue;
        rule.rx.lastIndex = 0;
        seg = seg.replace(rule.rx, match => `${rule.open}${match}${rule.close}`);
        changed = true;
      }
      parts[i] = seg;
    }
    return changed ? parts.join('') : chunk;
  }

  let bootCompleted = false;
  let saveTabsTimer = null;

  function buildOpenTabsSnapshot() {
    const out = [];
    for (const tab of state.tabs) {
      if (out.length >= 12) break;
      const sid = tab.activeSessionId || collectLeafIds(tab.tree)[0];
      const entry = sid ? state.sessions.get(sid) : null;
      if (!entry || !entry.req) continue;
      const r = entry.req;
      out.push({
        protocol: r.protocol || 'Local',
        host: r.host || '',
        port: r.port || 0,
        bookmarkId: r.bookmarkId || null,
        shellCommand: r.shellCommand || null,
        username: r.username || null,
        serialBaudRate: r.serialBaudRate || 115200
      });
    }
    return out;
  }

  function snapshotOpenTabs() {
    if (state.isDetachedWindow) return;
    if (!state.settings.restoreSessionOnStart) return;
    const snap = buildOpenTabsSnapshot();
    state.settings.savedTabs = snap;
    try { localStorage.setItem('auraterm_saved_tabs', JSON.stringify(snap)); } catch {}
    saveSettingsDebounced();
  }

  function scheduleSaveOpenTabs() {
    if (!bootCompleted || state.isDetachedWindow || !state.settings.restoreSessionOnStart) return;
    clearTimeout(saveTabsTimer);
    saveTabsTimer = setTimeout(snapshotOpenTabs, 350);
  }

  appApi.snapshotOpenTabs = snapshotOpenTabs;
  appApi.playBellChime = playBellChime;
  appApi.stopBellSeries = stopBellSeries;

  // ==================== BOOTSTRAP ====================
  async function boot() {
    setupBridgeListener();
    bindEvents();
    window.AuraSftpMonitor?.init(appApi, fitAllVisible, saveSettingsDebounced);
    /* [EXPERIMENTAL_ONU_PORTS] */
    window.AuraExpOnu?.init(appApi);
    let initialThemeId = state.settings.themeId;
    try {
      const cached = localStorage.getItem('auraterm_last_theme');
      if (cached) initialThemeId = cached;
    } catch {}
    applyTheme(initialThemeId);

    try {
      const res = await rpc('init');
      applyState(res);
      // Signal WPF host immediately so the native startup splash reveals the ready UI without waiting for shell spawn
      fire('windowAction', { command: 'uiReady' });
      if (!res.locked && state.tabs.length === 0) {
        const hasExplicitInit = !!(res.initialConnect && res.initialConnect.protocol);
        const initCwd = (res.initialUri && res.initialUri.mode === 'Local' && res.initialUri.workingDirectory)
          ? res.initialUri.workingDirectory
          : null;
        let restored = false;
        if (!hasExplicitInit && !initCwd && !res.isDetachedWindow && state.settings.restoreSessionOnStart) {
          let saved = Array.isArray(state.settings.savedTabs) ? state.settings.savedTabs : [];
          if (!saved.length) {
            try {
              const raw = localStorage.getItem('auraterm_saved_tabs');
              if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) saved = parsed;
              }
            } catch {}
          }
          const toRestore = saved.filter(t => t && t.protocol).slice(0, 10);
          if (toRestore.length > 0) {
            restored = true;
            (async () => {
              for (const tabReq of toRestore) {
                try { await openConnection(tabReq, 'tab'); } catch {}
              }
              bootCompleted = true;
              setTimeout(fitAllVisible, 80);
            })();
          }
        }
        if (!restored) {
          const initReq = hasExplicitInit
            ? res.initialConnect
            : (initCwd ? { protocol: 'Local', shellCommand: state.settings.defaultShell || null, workingDirectory: initCwd } : { protocol: 'Local' });
          openConnection(initReq, 'tab').then(() => {
            bootCompleted = true;
            setTimeout(fitAllVisible, 60);
          }).catch(() => { bootCompleted = true; });
        }
      } else {
        bootCompleted = true;
        setTimeout(fitAllVisible, 60);
      }
    } catch (e) {
      bootCompleted = true;
      fire('windowAction', { command: 'uiReady' });
      const msg = (window.chrome && window.chrome.webview)
        ? ('Ошибка инициализации UI: ' + (e && e.message ? e.message : e))
        : 'Запуск в автономном режиме предпросмотра';
      toast(msg, 'warning');
    }
  }

  boot();
})();
