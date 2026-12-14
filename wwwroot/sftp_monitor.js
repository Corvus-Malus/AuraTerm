// AuraTerm SFTP/SCP File Browser & Low-Overhead Expandable Remote Server Monitor
window.AuraSftpMonitor = (() => {
  let app = null;

  const sftp = {
    sessionId: null,
    path: '/',
    mode: '',
    entries: [],
    selectedPath: null,
    showHidden: true,
    loading: false,
    promptBuf: '',
    followTimer: null,
    lastFollowedDir: ''
  };

  const mon = {
    sessionId: null,
    expanded: false,
    timer: null,
    inFlight: false,
    historyBySession: new Map() // sessionId -> { cpu:[], ram:[], rx:[], tx:[] }
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' Б';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' КБ';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' МБ';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' ГБ';
  }

  function formatSpeed(kbps) {
    if (kbps >= 1024) return (kbps / 1024).toFixed(2) + ' МБ/с';
    return kbps.toFixed(1) + ' КБ/с';
  }

  function parentPath(p) {
    const clean = (p || '/').replace(/\/+$/, '');
    if (!clean || clean === '/') return '/';
    const idx = clean.lastIndexOf('/');
    return idx <= 0 ? '/' : clean.slice(0, idx) + '/';
  }

  function combinePath(dir, name) {
    const clean = (dir || '/').replace(/\/+$/, '');
    return (clean ? clean : '') + '/' + name.replace(/^\/+/, '');
  }

  function getSelectedEntry() {
    return sftp.entries.find(e => e.fullPath === sftp.selectedPath) || null;
  }

  // ==================== SFTP LIST & RENDER ====================
  async function loadDir(targetPath = null, silent = false) {
    if (!sftp.sessionId) {
      renderSftpEmpty('Подключитесь по <b>SSH</b>, чтобы просматривать файлы сервера или флешки роутера.');
      return;
    }
    const entry = app.state.sessions.get(sftp.sessionId);
    if (!entry || entry.protocol !== 'Ssh' || entry.status !== 'connected') {
      renderSftpEmpty('Выберите активную подключённую <b>SSH</b>-вкладку для работы с SFTP.');
      return;
    }

    sftp.loading = true;
    const badge = document.getElementById('sftp-mode-badge');
    if (!silent) badge.textContent = 'Загрузка...';

    try {
      const res = await app.rpc('sftpList', { sessionId: sftp.sessionId, path: targetPath });
      sftp.path = res.path || '/';
      sftp.mode = res.mode || 'SFTP';
      sftp.entries = res.entries || [];
      sftp.selectedPath = null;
      document.getElementById('sftp-path-input').value = sftp.path;
      document.getElementById('sftp-header-title').textContent = `SSH браузер (${entry.req.host || entry.title})`;
      badge.textContent = sftp.mode;
      badge.className = 'pill green';
      renderSftpList();
    } catch (e) {
      badge.textContent = 'Ошибка';
      badge.className = 'pill amber';
      if (!silent) renderSftpEmpty(`Не удалось открыть папку:<br><span style="color:var(--danger);">${esc(e.message)}</span>`);
    } finally {
      sftp.loading = false;
    }
  }

  function renderSftpEmpty(html) {
    const list = document.getElementById('sftp-file-list');
    if (list) list.innerHTML = `<div class="empty-hint">${html}</div>`;
    const badge = document.getElementById('sftp-mode-badge');
    if (badge) { badge.textContent = 'Не подключён'; badge.className = 'pill muted'; }
  }

  function renderSftpList() {
    const list = document.getElementById('sftp-file-list');
    if (!list) return;

    const visible = sftp.entries.filter(e => sftp.showHidden || !e.name.startsWith('.'));
    let html = '';

    if (sftp.path !== '/') {
      html += `
        <div class="sftp-row" data-parent="1">
          <svg class="sftp-icon" style="color:#64D2FF;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
          <span class="sftp-name" style="font-weight:600;">..</span>
          <span class="sftp-meta">вверх</span>
        </div>
      `;
    }

    visible.forEach(item => {
      const icon = item.isDirectory
        ? `<svg class="sftp-icon" style="color:#FFD60A;" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"/></svg>`
        : `<svg class="sftp-icon" style="color:var(--text-muted);" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`;

      html += `
        <div class="sftp-row ${item.fullPath === sftp.selectedPath ? 'selected' : ''}" data-path="${esc(item.fullPath)}">
          ${icon}
          <span class="sftp-name" title="${esc(item.name)} (${esc(item.permissions)} • ${esc(item.modified)})">${esc(item.name)}</span>
          <span class="sftp-meta">${item.isDirectory ? esc(item.permissions.slice(1, 4)) : formatSize(item.size)}</span>
        </div>
      `;
    });

    if (!visible.length && sftp.path === '/') {
      html = `<div class="empty-hint">Папка пуста. Перетащите файлы сюда для загрузки.</div>`;
    }

    list.innerHTML = html;

    const parentRow = list.querySelector('[data-parent="1"]');
    if (parentRow) {
      parentRow.ondblclick = () => navigateTo(parentPath(sftp.path));
      parentRow.onclick = () => navigateTo(parentPath(sftp.path));
    }

    list.querySelectorAll('.sftp-row[data-path]').forEach(row => {
      const fullPath = row.dataset.path;
      const item = sftp.entries.find(e => e.fullPath === fullPath);
      row.onclick = () => {
        sftp.selectedPath = fullPath;
        list.querySelectorAll('.sftp-row').forEach(r => r.classList.toggle('selected', r.dataset.path === fullPath));
      };
      row.ondblclick = () => {
        if (!item) return;
        if (item.isDirectory) {
          navigateTo(item.fullPath);
        } else {
          editOrDownloadItem(item);
        }
      };
      row.oncontextmenu = e => {
        e.preventDefault();
        e.stopPropagation();
        sftp.selectedPath = fullPath;
        list.querySelectorAll('.sftp-row').forEach(r => r.classList.toggle('selected', r.dataset.path === fullPath));
        showSftpContextMenu(e.clientX, e.clientY, item);
      };
    });
  }

  function navigateTo(dirPath) {
    loadDir(dirPath);
    if (document.getElementById('sftp-follow-terminal')?.checked && sftp.sessionId) {
      // Optional clean sync without spamming while user is typing
      sftp.lastFollowedDir = dirPath.replace(/\/+$/, '') || '/';
    }
  }

  async function editOrDownloadItem(item) {
    if (!item || item.isDirectory) return;
    if (item.size <= 512 * 1024) {
      try {
        const res = await app.rpc('sftpReadText', { sessionId: sftp.sessionId, remotePath: item.fullPath });
        window.AuraModals.openRemoteEditorModal(app, sftp.sessionId, item.fullPath, res.content, () => loadDir(sftp.path, true));
        return;
      } catch {}
    }
    await downloadSelected(item);
  }

  async function downloadSelected(item = getSelectedEntry()) {
    if (!sftp.sessionId) return;
    if (!item || item.isDirectory) {
      app.toast('Выберите файл для скачивания.', 'warning');
      return;
    }
    try {
      app.toast(`Скачивание ${item.name}...`, 'info');
      const res = await app.rpc('sftpDownload', { sessionId: sftp.sessionId, remotePath: item.fullPath });
      if (!res.cancelled) app.toast(`Сохранено: ${res.savedPath}`, 'success');
    } catch (e) {
      app.toast('Ошибка скачивания: ' + e.message, 'error');
    }
  }

  async function uploadDialog() {
    if (!sftp.sessionId) { app.toast('Нет активной SSH-сессии.', 'warning'); return; }
    try {
      const res = await app.rpc('sftpUpload', { sessionId: sftp.sessionId, remoteDir: sftp.path });
      if (!res.cancelled && res.count > 0) {
        app.toast(`Загружено файлов: ${res.count}`, 'success');
        loadDir(sftp.path, true);
      }
    } catch (e) {
      app.toast('Ошибка загрузки: ' + e.message, 'error');
    }
  }

  function renameSelected(item = getSelectedEntry()) {
    if (!sftp.sessionId || !item) { app.toast('Выберите файл или папку.', 'warning'); return; }
    window.AuraModals.openTextPromptModal('Переименовать / Переместить', 'Новый путь или имя:', item.fullPath, async newPath => {
      const target = newPath.startsWith('/') ? newPath : combinePath(sftp.path, newPath);
      try {
        await app.rpc('sftpRename', { sessionId: sftp.sessionId, oldPath: item.fullPath, newPath: target });
        app.toast('Переименовано / перемещено', 'success');
        loadDir(sftp.path, true);
      } catch (e) { app.toast(e.message, 'error'); }
    });
  }

  async function deleteSelected(item = getSelectedEntry()) {
    if (!sftp.sessionId || !item) { app.toast('Выберите файл или папку для удаления.', 'warning'); return; }
    try {
      await app.rpc('sftpDelete', { sessionId: sftp.sessionId, remotePath: item.fullPath, isDirectory: item.isDirectory });
      app.toast(`Удалено: ${item.name}`, 'success');
      loadDir(sftp.path, true);
    } catch (e) {
      app.toast('Ошибка удаления: ' + e.message, 'error');
    }
  }

  function chmodSelected(item = getSelectedEntry()) {
    if (!sftp.sessionId || !item) { app.toast('Выберите файл или папку для смены прав.', 'warning'); return; }
    window.AuraModals.openChmodModal(app, sftp.sessionId, item, () => loadDir(sftp.path, true));
  }

  function showSftpContextMenu(x, y, item) {
    const menu = document.getElementById('context-menu');
    menu.innerHTML = `
      ${item.isDirectory
        ? `<div class="ctx-item" data-s="open"><span>Открыть папку</span></div>
           <div class="ctx-item" data-s="cd"><span>Перейти в терминале (cd)</span></div>`
        : `<div class="ctx-item" data-s="edit"><span>✎ Редактировать файл</span></div>
           <div class="ctx-item" data-s="download"><span>⬇ Скачать на ПК</span></div>`}
      <div class="ctx-sep"></div>
      <div class="ctx-item" data-s="chmod"><span>🔒 Права доступа (${esc(item.permissions)})</span></div>
      <div class="ctx-item" data-s="rename"><span>Переименовать / Переместить</span></div>
      <div class="ctx-item" data-s="copy"><span>Копировать путь</span></div>
      <div class="ctx-sep"></div>
      <div class="ctx-item" data-s="delete" style="color:var(--danger);"><span>🗑 Удалить</span></div>
    `;

    menu.style.left = Math.min(x, window.innerWidth - 230) + 'px';
    menu.style.top = Math.min(y, window.innerHeight - 250) + 'px';
    menu.classList.remove('hidden');

    menu.querySelectorAll('.ctx-item').forEach(el => {
      el.onclick = () => {
        menu.classList.add('hidden');
        const act = el.dataset.s;
        if (act === 'open') navigateTo(item.fullPath);
        else if (act === 'cd') {
          window.chrome?.webview?.postMessage({ action: 'sendInput', payload: { sessionId: sftp.sessionId, data: `cd "${item.fullPath}"\r` } });
        }
        else if (act === 'edit') editOrDownloadItem(item);
        else if (act === 'download') downloadSelected(item);
        else if (act === 'chmod') chmodSelected(item);
        else if (act === 'rename') renameSelected(item);
        else if (act === 'copy') { navigator.clipboard.writeText(item.fullPath).catch(() => {}); app.toast('Путь скопирован', 'info'); }
        else if (act === 'delete') deleteSelected(item);
      };
    });
  }

  // ==================== FOLLOW TERMINAL FOLDER ====================
  function onTerminalOutput(sessionId, chunk) {
    if (sessionId !== sftp.sessionId) return;
    const chk = document.getElementById('sftp-follow-terminal');
    if (!chk || !chk.checked) return;

    // 1. Check OSC 7 working directory escape sequence (\x1b]7;file://host/path\x07)
    const oscMatch = chunk.match(/\x1b\]7;file:\/\/[^\/]*(\/[^\x07\x1b]+)/);
    let detected = oscMatch ? decodeURIComponent(oscMatch[1]) : null;

    // 2. Fallback: detect standard Linux/OpenWrt shell prompts like "root@sweden:/etc/nginx# " or "user@host:~/cert$ "
    if (!detected) {
      const clean = chunk.replace(/\x1B(\[[0-9;?]*[ -/]*[@-~]|\][^\x07]*\x07)/g, '');
      sftp.promptBuf = (sftp.promptBuf + clean).slice(-300);
      const pm = sftp.promptBuf.match(/[A-Za-z0-9._-]+@[A-Za-z0-9._-]+:(\/[^\s#$>]*|~(?:\/[^\s#$>]*)?)[#$>]\s*$/);
      if (pm) {
        let p = pm[1];
        if (p === '~') p = '';
        else if (p.startsWith('~/')) p = p.slice(2);
        if (p.startsWith('/')) detected = p;
      }
    }

    if (detected && detected !== sftp.lastFollowedDir) {
      sftp.lastFollowedDir = detected;
      clearTimeout(sftp.followTimer);
      sftp.followTimer = setTimeout(() => {
        if (sftp.sessionId === sessionId) loadDir(detected, true);
      }, 350);
    }
  }

  // ==================== EXPANDABLE REMOTE MONITOR DOCK ====================
  function getHistory(sessionId) {
    if (!mon.historyBySession.has(sessionId)) {
      mon.historyBySession.set(sessionId, { cpu: [], ram: [], rx: [], tx: [] });
    }
    return mon.historyBySession.get(sessionId);
  }

  function renderAreaChart(svgId, seriesA, colorA, maxVal, seriesB = null, colorB = null) {
    const svg = document.getElementById(svgId);
    if (!svg) return;
    const w = 260, h = 68, pad = 4;
    const n = Math.max(seriesA.length, 2);
    const max = Math.max(maxVal, ...seriesA, ...(seriesB || []), 1);

    const buildPts = arr => arr.map((v, i) => {
      const x = arr.length <= 1 ? w : (i / (n - 1)) * w;
      const y = h - pad - (Math.min(v, max) / max) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');

    let inner = `
      <line x1="0" y1="${(h * 0.25).toFixed(1)}" x2="${w}" y2="${(h * 0.25).toFixed(1)}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
      <line x1="0" y1="${(h * 0.5).toFixed(1)}" x2="${w}" y2="${(h * 0.5).toFixed(1)}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
      <line x1="0" y1="${(h * 0.75).toFixed(1)}" x2="${w}" y2="${(h * 0.75).toFixed(1)}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
    `;

    if (seriesA.length >= 2) {
      const ptsA = buildPts(seriesA);
      inner += `<polygon points="0,${h} ${ptsA} ${w},${h}" fill="${colorA}" fill-opacity="0.18"/>`;
      inner += `<polyline points="${ptsA}" fill="none" stroke="${colorA}" stroke-width="2" stroke-linejoin="round"/>`;
    }

    if (seriesB && seriesB.length >= 2 && colorB) {
      const ptsB = buildPts(seriesB);
      inner += `<polygon points="0,${h} ${ptsB} ${w},${h}" fill="${colorB}" fill-opacity="0.14"/>`;
      inner += `<polyline points="${ptsB}" fill="none" stroke="${colorB}" stroke-width="2" stroke-linejoin="round"/>`;
    }

    svg.innerHTML = inner;
  }

  function updateMonitorPowerUI() {
    const enabled = app.state.settings.enableServerMonitoring !== false;
    const btn = document.getElementById('mon-power-btn');
    if (btn) {
      btn.style.color = enabled ? 'var(--success)' : 'var(--danger)';
      btn.title = enabled ? 'Мониторинг включён (нажмите, чтобы отключить)' : 'Мониторинг выключен (нажмите, чтобы включить)';
    }
    const sel = document.getElementById('mon-interval');
    if (sel) sel.value = String(app.state.settings.monitoringIntervalSec || 5);

    if (!enabled) {
      document.getElementById('mon-cpu-val').textContent = 'ВЫКЛ';
      document.getElementById('mon-ram-val').textContent = '—';
      document.getElementById('mon-rx-val').textContent = '—';
      document.getElementById('mon-tx-val').textContent = '—';
    }
  }

  function stopMonitorTimer() {
    if (mon.timer) { clearInterval(mon.timer); mon.timer = null; }
  }

  function ensureMonitorStatusButton() {
    let btn = document.getElementById('btn-monitor-status');
    if (btn) return btn;
    const toolsWrap = document.getElementById('btn-tools-status')?.closest('.tools-menu-wrap');
    if (!toolsWrap || !toolsWrap.parentElement) return null;
    btn = document.createElement('button');
    btn.className = 'status-toggle-btn';
    btn.id = 'btn-monitor-status';
    btn.dataset.ico = '📊';
    btn.style.display = 'none';
    btn.title = 'Показать и включить мониторинг SSH-сервера';
    btn.textContent = '📊 Монитор';
    toolsWrap.insertAdjacentElement('afterend', btn);
    return btn;
  }

  function isSshSessionConnected(entry) {
    return !!(entry && String(entry.protocol || '').toLowerCase() === 'ssh' && entry.status === 'connected');
  }

  function startMonitorLoop() {
    stopMonitorTimer();
    const dock = document.getElementById('monitor-dock');
    const statusBtn = ensureMonitorStatusButton();
    const entry = mon.sessionId ? app.state.sessions.get(mon.sessionId) : null;
    const isConnectedSsh = isSshSessionConnected(entry);

    if (!isConnectedSsh) {
      if (statusBtn) statusBtn.style.display = 'none';
      if (dock.style.display !== 'none') {
        dock.style.display = 'none';
        setTimeout(() => fitAllVisible && fitAllVisible(), 40);
      }
      return;
    }

    updateMonitorPowerUI();

    if (app.state.settings.enableServerMonitoring === false) {
      if (statusBtn) {
        statusBtn.style.display = '';
        statusBtn.style.borderColor = 'var(--accent)';
        statusBtn.style.color = 'var(--accent)';
      }
      if (dock.style.display !== 'none') {
        mon.expanded = false;
        const drw = document.getElementById('monitor-drawer');
        if (drw) drw.style.display = 'none';
        const ch = document.getElementById('mon-chevron');
        if (ch) ch.textContent = '▲ Графики';
        dock.style.display = 'none';
        setTimeout(() => fitAllVisible && fitAllVisible(), 40);
      }
      return;
    }

    if (statusBtn) statusBtn.style.display = 'none';
    const wasHidden = dock.style.display === 'none';
    dock.style.display = '';
    if (wasHidden) setTimeout(() => fitAllVisible && fitAllVisible(), 40);

    const sec = Math.max(3, parseInt(app.state.settings.monitoringIntervalSec, 10) || 5);
    sampleMonitorOnce();
    mon.timer = setInterval(sampleMonitorOnce, sec * 1000);
  }

  async function sampleMonitorOnce() {
    if (mon.inFlight || !mon.sessionId) return;
    if (app.state.settings.enableServerMonitoring === false) return;
    const entry = app.state.sessions.get(mon.sessionId);
    if (!entry || entry.protocol !== 'Ssh' || entry.status !== 'connected') {
      stopMonitorTimer();
      return;
    }

    mon.inFlight = true;
    try {
      const m = await app.rpc('getServerMetrics', { sessionId: mon.sessionId });
      if (!m || !m.supported) return;

      const hist = getHistory(mon.sessionId);
      const push = (arr, v) => { arr.push(v); if (arr.length > 36) arr.shift(); };
      push(hist.cpu, m.cpuPercent || 0);
      push(hist.ram, m.ramPercent || 0);
      push(hist.rx, m.rxKbps || 0);
      push(hist.tx, m.txKbps || 0);

      const hostChip = document.getElementById('mon-host-chip');
      if (m.hostname) {
        hostChip.style.display = '';
        document.getElementById('mon-host-val').textContent = m.hostname;
      } else {
        hostChip.style.display = 'none';
      }

      const ramText = m.ramTotalMb >= 1024
        ? `${(m.ramUsedMb / 1024).toFixed(2)} / ${(m.ramTotalMb / 1024).toFixed(2)} ГБ`
        : `${m.ramUsedMb} / ${m.ramTotalMb} МБ`;

      document.getElementById('mon-cpu-val').textContent = `${m.cpuPercent.toFixed(0)}%`;
      document.getElementById('mon-ram-val').textContent = ramText;
      document.getElementById('mon-rx-val').textContent = formatSpeed(m.rxKbps || 0);
      document.getElementById('mon-tx-val').textContent = formatSpeed(m.txKbps || 0);
      document.getElementById('mon-up-val').textContent = m.uptime || '—';

      // Mini inline CPU sparkline inside the collapsed bottom bar
      const miniSvg = document.getElementById('mon-mini-cpu-svg');
      if (miniSvg && hist.cpu.length >= 2) {
        const mw = 56, mh = 16;
        const pts = hist.cpu.map((v, i) => {
          const x = (i / Math.max(hist.cpu.length - 1, 1)) * mw;
          const y = mh - 1 - (Math.min(v, 100) / 100) * (mh - 2);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        }).join(' ');
        miniSvg.innerHTML = `<polygon points="0,${mh} ${pts} ${mw},${mh}" fill="#30D158" fill-opacity="0.28"/><polyline points="${pts}" fill="none" stroke="#30D158" stroke-width="1.4"/>`;
      }

      const diskChip = document.getElementById('mon-disk-chip');
      if (m.diskPercent >= 0) {
        diskChip.style.display = '';
        document.getElementById('mon-disk-val').textContent = `${m.diskPercent}%`;
      } else {
        diskChip.style.display = 'none';
      }

      document.getElementById('chart-cpu-now').textContent = `${m.cpuPercent.toFixed(1)}%`;
      document.getElementById('chart-load-sub').textContent = `Load avg: ${m.loadAvg || '—'}`;
      document.getElementById('chart-ram-now').textContent = `${m.ramPercent.toFixed(1)}%`;
      document.getElementById('chart-ram-sub').textContent = `${m.ramUsedMb} / ${m.ramTotalMb} МБ`;
      document.getElementById('chart-net-now').textContent = `↓ ${formatSpeed(m.rxKbps || 0)}`;
      document.getElementById('chart-net-sub').textContent = `↓ ${formatSpeed(m.rxKbps || 0)} • ↑ ${formatSpeed(m.txKbps || 0)}`;

      renderAreaChart('chart-cpu-svg', hist.cpu, '#0A84FF', 100);
      renderAreaChart('chart-ram-svg', hist.ram, '#BF5AF2', 100);
      renderAreaChart('chart-net-svg', hist.rx, '#30D158', 10, hist.tx, '#FF9F0A');
    } catch {
      // Silently ignore transient exec error
    } finally {
      mon.inFlight = false;
    }
  }

  // ==================== SESSION SWITCH & INIT ====================
  function onActiveSessionChanged(sessionId) {
    const entry = sessionId ? app.state.sessions.get(sessionId) : null;
    const isSshConnected = isSshSessionConnected(entry);

    const prevSftpSid = sftp.sessionId;
    sftp.sessionId = isSshConnected ? sessionId : null;
    mon.sessionId = isSshConnected ? sessionId : null;

    if (isSshConnected) {
      if (prevSftpSid !== sessionId) {
        sftp.path = '/';
        sftp.lastFollowedDir = '';
        loadDir(null, true);
      }
      startMonitorLoop();
    } else {
      stopMonitorTimer();
      document.getElementById('monitor-dock').style.display = 'none';
      const stBtn = document.getElementById('btn-monitor-status');
      if (stBtn) stBtn.style.display = 'none';
      if (!sftp.sessionId) {
        renderSftpEmpty('Подключитесь по <b>SSH</b>, чтобы просматривать файлы сервера или флешки роутера.');
      }
    }
  }

  function init(appApi, onFitCallback, onSaveSettingsCallback) {
    app = appApi;

    // SFTP toolbar buttons
    document.getElementById('sftp-up').onclick = () => navigateTo(parentPath(sftp.path));
    document.getElementById('sftp-download').onclick = () => downloadSelected();
    document.getElementById('sftp-upload').onclick = () => uploadDialog();
    document.getElementById('sftp-refresh').onclick = () => loadDir(sftp.path);
    document.getElementById('sftp-mkdir').onclick = () => {
      if (!sftp.sessionId) { app.toast('Нет активной SSH-сессии.', 'warning'); return; }
      window.AuraModals.openTextPromptModal('Новая папка', 'Имя новой папки:', '', async name => {
        try {
          await app.rpc('sftpMkdir', { sessionId: sftp.sessionId, remotePath: combinePath(sftp.path, name) });
          app.toast(`Папка «${name}» создана`, 'success');
          loadDir(sftp.path, true);
        } catch (e) { app.toast(e.message, 'error'); }
      });
    };
    document.getElementById('sftp-edit').onclick = () => {
      if (!sftp.sessionId) { app.toast('Нет активной SSH-сессии.', 'warning'); return; }
      const sel = getSelectedEntry();
      if (sel && !sel.isDirectory) {
        editOrDownloadItem(sel);
      } else {
        window.AuraModals.openTextPromptModal('Новый текстовый файл', 'Имя файла:', 'config.txt', name => {
          const full = combinePath(sftp.path, name);
          window.AuraModals.openRemoteEditorModal(app, sftp.sessionId, full, '', () => loadDir(sftp.path, true));
        });
      }
    };
    document.getElementById('sftp-chmod').onclick = () => chmodSelected();
    document.getElementById('sftp-delete').onclick = () => deleteSelected();
    document.getElementById('sftp-toggle-hidden').onclick = e => {
      sftp.showHidden = !sftp.showHidden;
      e.currentTarget.classList.toggle('active', sftp.showHidden);
      renderSftpList();
    };

    const pathInput = document.getElementById('sftp-path-input');
    pathInput.onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        navigateTo(pathInput.value.trim() || '/');
      }
    };

    // Drag-and-drop file/folder upload onto SFTP panel (via WebView2 CoreWebView2File native paths!)
    const panel = document.getElementById('panel-sftp');
    panel.addEventListener('dragover', e => {
      if (!sftp.sessionId) return;
      e.preventDefault();
      panel.classList.add('sftp-drop-active');
    });
    panel.addEventListener('dragleave', e => {
      if (!panel.contains(e.relatedTarget)) panel.classList.remove('sftp-drop-active');
    });
    panel.addEventListener('drop', e => {
      e.preventDefault();
      panel.classList.remove('sftp-drop-active');
      if (!sftp.sessionId) { app.toast('Откройте SSH-сессию для загрузки файлов.', 'warning'); return; }
      const files = Array.from(e.dataTransfer?.files || []);
      if (!files.length) return;
      if (window.chrome?.webview?.postMessageWithAdditionalObjects) {
        app.toast(`Загрузка ${files.length} файл(ов) в ${sftp.path}...`, 'info');
        window.chrome.webview.postMessageWithAdditionalObjects(
          { action: 'sftpDropUpload', payload: { sessionId: sftp.sessionId, remoteDir: sftp.path } },
          files
        );
      } else {
        app.toast('Используйте кнопку «Загрузить» для выбора файлов.', 'info');
      }
    });

    // Monitor dock expand / collapse
    document.getElementById('monitor-controls-stop').onclick = e => e.stopPropagation();
    document.getElementById('monitor-bar-toggle').onclick = () => {
      mon.expanded = !mon.expanded;
      document.getElementById('monitor-drawer').style.display = mon.expanded ? '' : 'none';
      document.getElementById('mon-chevron').textContent = mon.expanded ? '▼ Скрыть' : '▲ Графики';
      setTimeout(onFitCallback, 40);
    };

    document.getElementById('mon-interval').onchange = e => {
      app.state.settings.monitoringIntervalSec = parseInt(e.target.value, 10) || 5;
      onSaveSettingsCallback();
      startMonitorLoop();
    };

    document.getElementById('mon-power-btn').onclick = () => {
      const next = app.state.settings.enableServerMonitoring === false;
      app.state.settings.enableServerMonitoring = next;
      const chk = document.getElementById('set-server-monitoring');
      if (chk) chk.checked = next;
      onSaveSettingsCallback();
      startMonitorLoop();
      app.toast(next ? 'Мониторинг SSH-сервера включён' : 'Мониторинг выключен и скрыт (вернуть: кнопка «📊 Монитор» снизу)', 'info');
    };

    const monStatusBtn = ensureMonitorStatusButton();
    if (monStatusBtn) {
      monStatusBtn.onclick = () => {
        app.state.settings.enableServerMonitoring = true;
        const chk = document.getElementById('set-server-monitoring');
        if (chk) chk.checked = true;
        onSaveSettingsCallback();
        startMonitorLoop();
        app.toast('Мониторинг SSH-сервера включён', 'info');
      };
    }

    const monChk = document.getElementById('set-server-monitoring');
    if (monChk) {
      monChk.onchange = e => {
        app.state.settings.enableServerMonitoring = e.target.checked;
        onSaveSettingsCallback();
        startMonitorLoop();
      };
    }

    // About button in statusbar opens Settings -> About tab
    const aboutSide = document.getElementById('btn-about-settings');
    if (aboutSide) aboutSide.onclick = () => window.AuraModals.openSettingsModal(app, 'about');
    const aboutStatus = document.getElementById('btn-about-status');
    if (aboutStatus) aboutStatus.onclick = () => window.AuraModals.openSettingsModal(app, 'about');
  }

  function onSftpUploaded(payload) {
    if (payload.count > 0) {
      app.toast(`Загружено файлов (drag & drop): ${payload.count}`, 'success');
      if (payload.sessionId === sftp.sessionId) loadDir(sftp.path, true);
    }
  }

  return {
    init,
    onActiveSessionChanged,
    onTerminalOutput,
    onSftpUploaded,
    refreshMonitoringSettings: startMonitorLoop,
    toggleMonitoring: () => {
      const btn = document.getElementById('mon-power-btn');
      if (btn) btn.click();
    },
    reloadSftp: () => loadDir(sftp.path, true)
  };
})();
