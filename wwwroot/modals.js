// Modals for AuraTerm: New Connection, Bookmarks, Subnet Rules, MobaXterm Macro Editor, Master Password
window.AuraModals = (() => {
  // Hardcoded author donation links (not exposed in Settings UI)
  const DONATE_LINKS = [
    { id: 'dalink', label: 'DaLink', title: 'DaLink / DonationAlerts', url: 'https://dalink.to/evil__raven', qr: 'assets/donate-dalink-qr.png' },
    { id: 'donatty', label: 'Donatty', title: 'Donatty', url: 'https://donatty.com/vibe_coder', qr: 'assets/donate-donatty-qr.png' }
  ];

  const backdrop = () => document.getElementById('modal-backdrop');
  const subBackdrop = () => document.getElementById('submodal-backdrop');

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function closeModal() {
    const el = backdrop();
    el.classList.add('hidden');
    el.innerHTML = '';
  }

  function closeSubModal() {
    const el = subBackdrop();
    el.classList.add('hidden');
    el.innerHTML = '';
  }

  function showModal(html, opts = false) {
    const el = backdrop();
    const isWide = opts === true || (opts && opts.wide);
    const customWidth = (opts && typeof opts === 'object' && opts.width) ? `style="max-width:${opts.width};width:92vw;"` : '';
    el.innerHTML = `<div class="modal ${isWide ? 'wide' : ''}" ${customWidth}>${html}</div>`;
    el.classList.remove('hidden');
    el.onclick = e => { if (e.target === el) closeModal(); };
    window.AuraI18n?.translateSubtree?.(el);
  }

  function showSubModal(html, opts = null) {
    const el = subBackdrop();
    const w = (opts && typeof opts === 'object' && opts.width) ? opts.width : '520px';
    el.innerHTML = `<div class="modal" style="max-width:${w};width:92vw;">${html}</div>`;
    el.classList.remove('hidden');
    el.onclick = e => { if (e.target === el) closeSubModal(); };
    window.AuraI18n?.translateSubtree?.(el);
  }

  function renderDonateCardHtml(prefix) {
    const first = DONATE_LINKS[0];
    return `
      <div style="width:100%;max-width:480px;background:var(--surface2);border:1px solid var(--border);border-radius:14px;padding:14px 16px;text-align:left;display:flex;align-items:center;gap:16px;margin:0 auto;">
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:8px;">
          <div style="font-weight:700;font-size:13.5px;color:var(--text);">☕ Поддержать разработку AuraTerm</div>
          <div style="font-size:12px;color:var(--text-muted);line-height:1.45;">
            AuraTerm бесплатен и без подписок. Если программа экономит вам время в работе, вы можете поддержать выход новых функций и обновлений.
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:2px;">
            ${DONATE_LINKS.map((d, idx) => `
              <a href="${d.url}" target="_blank" rel="noopener noreferrer" class="btn ${idx === 0 ? 'btn-primary' : ''}" style="text-decoration:none;height:30px;padding:0 11px;font-size:12px;" title="${esc(d.title)}">❤ ${esc(d.label)}</a>
            `).join('')}
            <button type="button" class="mini-btn" id="${prefix}-copy-donate" title="Скопировать ссылку активного QR">📋</button>
          </div>
        </div>
        <div style="flex-shrink:0;display:flex;flex-direction:column;align-items:center;gap:6px;">
          <div id="${prefix}-qr-box" style="background:#ffffff;padding:4px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);box-shadow:0 4px 14px rgba(0,0,0,0.25);display:flex;align-items:center;justify-content:center;cursor:zoom-in;" title="Отсканируйте камерой телефона (нажмите, чтобы увеличить QR)">
            <img id="${prefix}-qr-img" src="${first.qr}" alt="QR" style="width:124px;height:124px;display:block;image-rendering:auto;" />
          </div>
          <div style="display:flex;gap:4px;" id="${prefix}-qr-tabs">
            ${DONATE_LINKS.map((d, idx) => `
              <button type="button" class="btn" data-dqr="${d.id}" style="height:21px;padding:0 8px;font-size:10.5px;border-radius:6px;${idx === 0 ? 'background:var(--accent-soft);color:var(--accent);border-color:var(--accent);' : ''}">${esc(d.label)}</button>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function bindDonateCardEvents(app, prefix) {
    let activeIdx = 0;
    const qrImg = document.getElementById(`${prefix}-qr-img`);
    const tabsWrap = document.getElementById(`${prefix}-qr-tabs`);
    const syncTabs = () => {
      const cur = DONATE_LINKS[activeIdx] || DONATE_LINKS[0];
      if (qrImg) qrImg.src = cur.qr;
      if (tabsWrap) {
        tabsWrap.querySelectorAll('[data-dqr]').forEach((b, i) => {
          const on = i === activeIdx;
          b.style.background = on ? 'var(--accent-soft)' : '';
          b.style.color = on ? 'var(--accent)' : '';
          b.style.borderColor = on ? 'var(--accent)' : '';
        });
      }
    };
    if (tabsWrap) {
      tabsWrap.querySelectorAll('[data-dqr]').forEach((btn, i) => {
        btn.onclick = () => { activeIdx = i; syncTabs(); };
      });
    }
    const donCopyBtn = document.getElementById(`${prefix}-copy-donate`);
    if (donCopyBtn) {
      donCopyBtn.onclick = () => {
        const cur = DONATE_LINKS[activeIdx] || DONATE_LINKS[0];
        navigator.clipboard.writeText(cur.url).catch(() => {});
        app.toast(`Ссылка ${cur.label} скопирована: ${cur.url}`, 'success');
      };
    }
    const qrBox = document.getElementById(`${prefix}-qr-box`);
    if (qrBox) {
      qrBox.onclick = () => {
        const cur = DONATE_LINKS[activeIdx] || DONATE_LINKS[0];
        showSubModal(`
          <div class="modal-header">
            <div class="modal-title">☕ QR-код поддержки (${esc(cur.label)})</div>
            <button class="mini-btn" id="sm-close">✕</button>
          </div>
          <div class="modal-body" style="align-items:center;text-align:center;gap:12px;padding:20px;">
            <div style="background:#ffffff;padding:8px;border-radius:14px;display:inline-flex;box-shadow:0 8px 24px rgba(0,0,0,0.3);">
              <img src="${cur.qr}" alt="QR" style="width:240px;height:240px;display:block;image-rendering:auto;" />
            </div>
            <div style="font-family:var(--font-mono);font-size:12.5px;color:var(--accent);">${esc(cur.url)}</div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-primary" id="sm-cancel">Закрыть</button>
          </div>
        `);
        document.getElementById('sm-close').onclick = closeSubModal;
        document.getElementById('sm-cancel').onclick = closeSubModal;
      };
    }
  }

  const PROTOCOL_TILES = [
    { id: 'Ssh', ico: '🔐', lbl: 'SSH' },
    { id: 'Telnet', ico: '📟', lbl: 'Telnet' },
    { id: 'Rdp', ico: '🖥', lbl: 'RDP' },
    { id: 'Web', ico: '🌐', lbl: 'Web' },
    { id: 'Local', ico: '>_', lbl: 'Shell' },
    { id: 'Serial', ico: '🔌', lbl: 'Serial' },
    { id: 'RawTcp', ico: '⚡', lbl: 'Raw TCP' }
  ];

  function renderProtoRibbon(ribbonId, activeProto) {
    return `<div class="proto-ribbon" id="${ribbonId}">${PROTOCOL_TILES.map(t => `
      <button type="button" class="proto-tile ${activeProto === t.id ? 'active' : ''}" data-proto="${t.id}" title="${esc(t.lbl)}">
        <span class="proto-tile-ico">${t.ico}</span>
        <span class="proto-tile-lbl">${esc(t.lbl)}</span>
      </button>
    `).join('')}</div>`;
  }

  function getShellCatalog(app) {
    const detected = Array.isArray(app?.state?.availableShells) && app.state.availableShells.length
      ? app.state.availableShells
      : [
          { id: 'powershell', name: 'Windows PowerShell', command: 'powershell.exe' },
          { id: 'cmd', name: 'Командная строка (CMD)', command: 'cmd.exe' },
          { id: 'pwsh', name: 'PowerShell 7 (pwsh)', command: 'pwsh.exe' },
          { id: 'wsl', name: 'WSL', command: 'wsl.exe' }
        ];
    return detected;
  }

  function buildShellOptionsHtml(app, selectedCmd) {
    const shells = getShellCatalog(app);
    const cur = (selectedCmd || '').trim();
    const matched = !cur || shells.some(s => (s.command || '').toLowerCase() === cur.toLowerCase());
    let html = shells.map(s => {
      const sel = cur ? ((s.command || '').toLowerCase() === cur.toLowerCase()) : s.command === (app?.state?.settings?.defaultShell || 'powershell.exe');
      return `<option value="${esc(s.command)}" ${sel ? 'selected' : ''}>${esc(s.name)}</option>`;
    }).join('');
    html += `<option value="__custom__" ${!matched ? 'selected' : ''}>⚙ Своя команда / путь к .exe…</option>`;
    return { html, isCustom: !matched, customValue: matched ? '' : cur };
  }

  // ==================== 1. NEW CONNECTION MODAL ====================
  function openNewConnectionModal(app, defaults = {}) {
    const proto = defaults.protocol || 'Telnet';
    const ports = app.state.serialPorts || [];
    const defaultPort = proto === 'Ssh' ? 22 : proto === 'Telnet' ? 23 : proto === 'RawTcp' ? 80 : proto === 'Rdp' ? 3389 : proto === 'Web' ? 443 : 0;
    const shellMeta = buildShellOptionsHtml(app, defaults.shellCommand || '');

    showModal(`
      <div class="modal-header">
        <div class="modal-title">Новое подключение</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          <div class="form-field full">
            <label>Протокол</label>
            ${renderProtoRibbon('nc-proto-ribbon', proto)}
            <select id="nc-proto" style="display:none;">
              <option value="Telnet" ${proto === 'Telnet' ? 'selected' : ''}>Telnet (порт 23)</option>
              <option value="Ssh" ${proto === 'Ssh' ? 'selected' : ''}>SSH (порт 22)</option>
              <option value="Rdp" ${proto === 'Rdp' ? 'selected' : ''}>RDP — Удалённый рабочий стол (порт 3389)</option>
              <option value="Web" ${proto === 'Web' ? 'selected' : ''}>Web — HTTP/HTTPS веб-админка</option>
              <option value="Local" ${proto === 'Local' ? 'selected' : ''}>Локальный Shell (PowerShell / CMD)</option>
              <option value="Serial" ${proto === 'Serial' ? 'selected' : ''}>Serial / COM-порт</option>
              <option value="RawTcp" ${proto === 'RawTcp' ? 'selected' : ''}>Raw TCP</option>
            </select>
          </div>

          <div class="form-field" id="nc-host-wrap">
            <label>IP-адрес или хост</label>
            <input id="nc-host" class="input mono" value="${esc(defaults.host || '')}" placeholder="192.168.1.1" />
          </div>
          <div class="form-field" id="nc-port-wrap">
            <label>Порт</label>
            <input id="nc-port" type="number" class="input mono" value="${defaults.port || defaultPort}" />
          </div>

          <div class="form-field full" id="nc-shell-wrap" style="display:none;">
            <label>Оболочка (обнаружены на этом ПК)</label>
            <select id="nc-shell">${shellMeta.html}</select>
            <input id="nc-shell-custom" class="input mono" style="margin-top:6px;display:${shellMeta.isCustom ? '' : 'none'};" value="${esc(shellMeta.customValue)}" placeholder="C:\\Program Files\\Git\\usr\\bin\\bash.exe --login -i" />
          </div>

          <div class="form-field full" id="nc-cwd-wrap" style="display:none;">
            <label>Стартовая папка (опционально)</label>
            <div style="display:flex;gap:6px;">
              <input id="nc-cwd" class="input mono" style="flex:1;" value="${esc(defaults.workingDirectory || '')}" placeholder="По умолчанию: домашняя папка пользователя" />
              <button class="btn" id="nc-cwd-pick" type="button" title="Выбрать папку">📁</button>
            </div>
          </div>

          <div class="form-field" id="nc-com-wrap" style="display:none;">
            <label>COM-порт</label>
            <select id="nc-com">
              ${ports.length ? ports.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('') : '<option value="COM1">COM1 (нет активных портов)</option>'}
            </select>
          </div>
          <div class="form-field" id="nc-baud-wrap" style="display:none;">
            <label>Скорость (Baud rate)</label>
            <select id="nc-baud">
              <option value="9600">9600</option>
              <option value="19200">19200</option>
              <option value="38400">38400</option>
              <option value="57600">57600</option>
              <option value="115200" selected>115200</option>
            </select>
          </div>

          <div class="form-field full" id="nc-auth-preview" style="display:none;">
            <div class="subnet-tester-result" id="nc-auth-preview-text"></div>
          </div>

          <div class="form-field" id="nc-user-wrap">
            <label>Логин (пусто = автологин по правилу)</label>
            <input id="nc-user" class="input" value="${esc(defaults.username || '')}" placeholder="Авто по подсети/закладке" />
          </div>
          <div class="form-field" id="nc-pass-wrap">
            <label>Пароль (опционально)</label>
            <input id="nc-pass" type="password" class="input" value="${esc(defaults.password || '')}" placeholder="Авто по подсети/закладке" />
          </div>

          <div class="form-field full" id="nc-key-wrap">
            <label>SSH приватный ключ (путь к файлу, опционально)</label>
            <input id="nc-key" class="input mono" value="${esc(defaults.privateKeyPath || '')}" placeholder="C:\\Users\\...\\id_ed25519" />
          </div>

          <div class="form-field full" id="nc-jump-wrap" style="display:none;">
            <label>🛡 Jump Host / Bastion (подключение через промежуточный SSH-сервер)</label>
            <select id="nc-jump">
              <option value="">— Прямое подключение —</option>
              ${(app.state.bookmarks || []).filter(b => b.protocol === 'Ssh').map(b => `<option value="${esc(b.id)}" ${defaults.jumpHostBookmarkId === b.id ? 'selected' : ''}>↪ ${esc(b.name)} (${esc(b.host)}:${b.port || 22})</option>`).join('')}
            </select>
          </div>

          <div class="form-field full" id="nc-startup-wrap" style="display:none;">
            <label>⚡ Команды при старте (опционально, по одной на строку)</label>
            <textarea id="nc-startup-cmds" rows="2" class="input mono" style="resize:vertical;min-height:48px;" placeholder="Например: terminal length 0&#10;или: cd /var/log">${esc(defaults.startupCommands || '')}</textarea>
            <div style="display:flex;align-items:center;gap:8px;margin-top:6px;">
              <button type="button" class="btn" id="nc-inline-macro-btn" style="height:26px;font-size:11.5px;padding:0 10px;">✨ Кастомный макрос (шаги)…</button>
              <span id="nc-inline-macro-info" style="font-size:11.5px;color:var(--text-muted);"></span>
            </div>
          </div>

          <div class="form-field full">
            <label class="checkbox-row">
              <input type="checkbox" id="nc-split" ${defaults.openInSplit ? 'checked' : ''} />
              Открыть в новом сплит-окне внутри текущей вкладки
            </label>
            <label class="checkbox-row" id="nc-save-bm-row">
              <input type="checkbox" id="nc-save-bm" ${defaults.saveBookmark ? 'checked' : ''} />
              Сохранить это подключение в закладки
            </label>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" id="m-cancel">Отмена</button>
        <button class="btn btn-primary" id="nc-connect">⚡ Подключиться</button>
      </div>
    `, { width: '580px' });

    const protoEl = document.getElementById('nc-proto');
    const hostEl = document.getElementById('nc-host');
    const portEl = document.getElementById('nc-port');
    const shellEl = document.getElementById('nc-shell');
    const shellCustomEl = document.getElementById('nc-shell-custom');
    const previewWrap = document.getElementById('nc-auth-preview');
    const previewText = document.getElementById('nc-auth-preview-text');
    let ncInlineSteps = Array.isArray(defaults.inlinePostLoginMacroSteps) ? defaults.inlinePostLoginMacroSteps.slice() : [];

    function syncNcInlineInfo() {
      const infoEl = document.getElementById('nc-inline-macro-info');
      if (infoEl) infoEl.textContent = ncInlineSteps.length ? `Настроено шагов: ${ncInlineSteps.length} (не выводится на панель)` : '';
    }
    syncNcInlineInfo();
    const ncInlineBtn = document.getElementById('nc-inline-macro-btn');
    if (ncInlineBtn) {
      ncInlineBtn.onclick = () => {
        const draft = {
          protocol: protoEl.value,
          host: hostEl.value.trim(),
          port: parseInt(portEl.value, 10) || 0,
          username: document.getElementById('nc-user').value.trim(),
          password: document.getElementById('nc-pass').value,
          privateKeyPath: document.getElementById('nc-key').value.trim(),
          jumpHostBookmarkId: document.getElementById('nc-jump')?.value || '',
          shellCommand: shellEl.value === '__custom__' ? shellCustomEl.value.trim() : shellEl.value,
          workingDirectory: document.getElementById('nc-cwd').value.trim(),
          startupCommands: document.getElementById('nc-startup-cmds').value,
          openInSplit: document.getElementById('nc-split').checked,
          saveBookmark: document.getElementById('nc-save-bm').checked,
          inlinePostLoginMacroSteps: ncInlineSteps
        };
        openMacroModal(app, null, ncInlineSteps, null, {
          titleLabel: draft.host || 'Новое подключение',
          onSaveSteps: updated => openNewConnectionModal(app, { ...draft, inlinePostLoginMacroSteps: updated }),
          onCancel: () => openNewConnectionModal(app, draft)
        });
      };
    }

    shellEl.onchange = () => {
      shellCustomEl.style.display = shellEl.value === '__custom__' ? '' : 'none';
      if (shellEl.value === '__custom__') shellCustomEl.focus();
    };

    document.getElementById('nc-cwd-pick').onclick = async () => {
      try {
        const res = await app.rpc('pickFolder', { title: 'Выберите стартовую папку', initialDirectory: document.getElementById('nc-cwd').value.trim() });
        if (res && !res.cancelled && res.path) document.getElementById('nc-cwd').value = res.path;
      } catch (e) { app.toast(e.message, 'error'); }
    };

    function updateFields() {
      const p = protoEl.value;
      document.querySelectorAll('#nc-proto-ribbon .proto-tile').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.proto === p);
      });
      const isNet = p === 'Ssh' || p === 'Telnet' || p === 'RawTcp' || p === 'Rdp' || p === 'Web';
      const isAuth = p === 'Ssh' || p === 'Telnet';
      const isTerm = p === 'Ssh' || p === 'Telnet' || p === 'Local' || p === 'Serial' || p === 'RawTcp';
      document.getElementById('nc-host-wrap').style.display = isNet ? '' : 'none';
      document.getElementById('nc-port-wrap').style.display = isNet ? '' : 'none';
      document.getElementById('nc-shell-wrap').style.display = p === 'Local' ? '' : 'none';
      document.getElementById('nc-cwd-wrap').style.display = p === 'Local' ? '' : 'none';
      document.getElementById('nc-com-wrap').style.display = p === 'Serial' ? '' : 'none';
      document.getElementById('nc-baud-wrap').style.display = p === 'Serial' ? '' : 'none';
      document.getElementById('nc-user-wrap').style.display = (isAuth || p === 'Rdp') ? '' : 'none';
      document.getElementById('nc-pass-wrap').style.display = isAuth ? '' : 'none';
      document.getElementById('nc-key-wrap').style.display = p === 'Ssh' ? '' : 'none';
      document.getElementById('nc-startup-wrap').style.display = isTerm ? '' : 'none';
      const jw = document.getElementById('nc-jump-wrap');
      if (jw) jw.style.display = p === 'Ssh' ? '' : 'none';

      const defPorts = { Ssh: 22, Telnet: 23, RawTcp: 80, Rdp: 3389, Web: 443 };
      const knownDefs = ['', '0', '22', '23', '80', '443', '3389'];
      if (defPorts[p] && knownDefs.includes(String(portEl.value))) portEl.value = defPorts[p];

      checkPreview();
    }

    document.querySelectorAll('#nc-proto-ribbon .proto-tile').forEach(btn => {
      btn.onclick = () => {
        protoEl.value = btn.dataset.proto;
        updateFields();
      };
    });

    let previewTimer = null;
    function checkPreview() {
      clearTimeout(previewTimer);
      const p = protoEl.value;
      const h = hostEl.value.trim();
      if ((p !== 'Ssh' && p !== 'Telnet') || !h) {
        previewWrap.style.display = 'none';
        return;
      }
      previewTimer = setTimeout(async () => {
        try {
          const res = await app.rpc('testSubnetMatch', { host: h, protocol: p });
          previewWrap.style.display = '';
          if (res.source === 'Bookmark') {
            previewText.innerHTML = `<span style="color:var(--accent);">★ Найдена закладка «${esc(res.ruleName)}»</span> — логин: <b>${esc(res.username)}</b>${res.hasPassword ? ' (пароль сохранён)' : ''}`;
          } else if (res.source === 'SubnetRule') {
            previewText.innerHTML = `<span style="color:var(--success);">✓ Сработает правило подсети «${esc(res.ruleName)}» [${esc(res.matchedPattern)}]</span> — логин: <b>${esc(res.username)}</b>`;
          } else {
            previewText.innerHTML = `Правило автологина не найдено — потребуется ввод вручную или укажите логин ниже.`;
          }
        } catch {
          previewWrap.style.display = 'none';
        }
      }, 150);
    }

    protoEl.onchange = updateFields;
    hostEl.oninput = checkPreview;
    updateFields();
    setTimeout(() => (protoEl.value === 'Local' ? shellEl.focus() : hostEl.focus()), 30);

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    const aboutUpdBtn = document.getElementById('about-check-upd');
    if (aboutUpdBtn) aboutUpdBtn.onclick = () => window.AuraProTools?.checkForUpdates(app, false);

    const doConnect = async () => {
      const p = protoEl.value;
      const shellCmd = shellEl.value === '__custom__' ? shellCustomEl.value.trim() : shellEl.value;
      const cwd = document.getElementById('nc-cwd').value.trim();
      const startupCmds = document.getElementById('nc-startup-cmds').value;
      const host = p === 'Serial' ? document.getElementById('nc-com').value : (p === 'Local' ? (shellCmd || 'powershell.exe') : hostEl.value.trim());
      if (p !== 'Local' && !host) {
        app.toast('Укажите IP-адрес, хост или COM-порт.', 'warning');
        return;
      }
      const req = {
        protocol: p,
        host,
        port: p === 'Local' ? 0 : (parseInt(portEl.value, 10) || 0),
        username: document.getElementById('nc-user').value.trim(),
        password: document.getElementById('nc-pass').value,
        privateKeyPath: document.getElementById('nc-key').value.trim(),
        jumpHostBookmarkId: p === 'Ssh' ? (document.getElementById('nc-jump')?.value || '') : '',
        shellCommand: p === 'Local' ? (shellCmd || 'powershell.exe') : '',
        workingDirectory: p === 'Local' ? cwd : '',
        startupCommands: startupCmds,
        inlinePostLoginMacroSteps: ncInlineSteps.length ? ncInlineSteps : null,
        serialBaudRate: parseInt(document.getElementById('nc-baud').value, 10) || 115200
      };

      if (document.getElementById('nc-save-bm').checked) {
        const shellLabel = p === 'Local'
          ? ((getShellCatalog(app).find(s => s.command === shellCmd)?.name || 'Shell') + (cwd ? ` · ${cwd.replace(/^.*[\\/]/, '')}` : ''))
          : host;
        await app.rpc('saveBookmark', {
          name: shellLabel,
          host,
          port: p === 'Local' ? 0 : (req.port || (p === 'Ssh' ? 22 : p === 'Telnet' ? 23 : 80)),
          protocol: p,
          username: req.username,
          password: req.password,
          passwordChanged: true,
          privateKeyPath: req.privateKeyPath,
          jumpHostBookmarkId: req.jumpHostBookmarkId,
          shellCommand: req.shellCommand,
          workingDirectory: req.workingDirectory,
          startupCommands: req.startupCommands,
          postLoginMacroId: ncInlineSteps.length ? '__inline__' : '',
          inlinePostLoginMacroSteps: ncInlineSteps,
          group: 'Общие',
          isPinned: false,
          color: '#0A84FF',
          serialBaudRate: req.serialBaudRate
        });
        await app.refreshState();
      }

      const inSplit = document.getElementById('nc-split').checked;
      closeModal();
      await app.openConnection(req, inSplit ? 'split-h' : 'tab');
    };

    document.getElementById('nc-connect').onclick = doConnect;
    hostEl.onkeydown = e => { if (e.key === 'Enter') doConnect(); };
  }

  // ==================== 2. BOOKMARK MODAL ====================
  async function openBookmarkModal(app, existing = null, prefill = null) {
    const bm = existing || prefill || {
      name: '', host: '', port: 23, protocol: 'Telnet',
      username: '', privateKeyPath: '', group: 'Общие',
      isPinned: true, color: '#0A84FF', notes: '', serialBaudRate: 115200,
      shellCommand: '', workingDirectory: '', startupCommands: ''
    };

    let existingPass = '';
    if (prefill && prefill._draftPassword !== undefined) {
      existingPass = prefill._draftPassword;
    } else if (existing && existing.id && existing.hasPassword) {
      try {
        const sec = await app.rpc('getBookmarkSecret', { id: existing.id });
        existingPass = sec.password || '';
      } catch {}
    }
    const bmEffective = prefill && prefill._fromDraft ? { ...bm, ...prefill } : bm;

    const colors = ['', '#4F8CFF', '#34C77B', '#E8B949', '#F2994A', '#F06464', '#B47CFF', '#5AC8FA', '#EC4899', '#94A3B8'];
    let selectedColor = bmEffective.color !== undefined ? bmEffective.color : '#4F8CFF';

    const bmGroupSet = new Set(['Общие']);
    (app.state.bookmarks || []).forEach(b => { if (b.group && b.group.trim()) bmGroupSet.add(b.group.trim()); });
    (app.state.settings.bookmarkGroups || []).forEach(g => { if (g && g.trim()) bmGroupSet.add(g.trim()); });
    const existingBmGroups = Array.from(bmGroupSet);
    const bmProto = bmEffective.protocol || 'Telnet';
    const bmShellMeta = buildShellOptionsHtml(app, bmEffective.shellCommand || '');

    showModal(`
      <div class="modal-header">
        <div class="modal-title">${existing && existing.id ? 'Редактировать закладку' : 'Новая закладка'}</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <div style="font-size:12px;color:var(--text-muted);background:var(--surface2);padding:8px 10px;border-radius:8px;">
          Логин и пароль из закладки имеют <b>наивысший приоритет</b> и переопределяют правила подсетей. Также можно сохранять профили <b>Local Shell</b> со стартовой папкой и командами.
        </div>
        <div class="form-grid">
          <div class="form-field">
            <label>Название закладки</label>
            <input id="bm-name" class="input" value="${esc(bmEffective.name)}" placeholder="Например: Роутер Офис или WSL Проект" />
          </div>
          <div class="form-field">
            <label>Группа / Папка</label>
            <input id="bm-group" class="input" list="bm-group-datalist" value="${esc(bmEffective.group || 'Общие')}" placeholder="BDCOM OLT, Серверы, Офис..." />
            <datalist id="bm-group-datalist">
              ${existingBmGroups.map(g => `<option value="${esc(g)}"></option>`).join('')}
            </datalist>
          </div>

          <div class="form-field">
            <label>Протокол</label>
            <select id="bm-proto">
              <option value="Telnet" ${bmProto === 'Telnet' ? 'selected' : ''}>Telnet</option>
              <option value="Ssh" ${bmProto === 'Ssh' ? 'selected' : ''}>SSH</option>
              <option value="Rdp" ${bmProto === 'Rdp' ? 'selected' : ''}>RDP (Удалённый рабочий стол)</option>
              <option value="Web" ${bmProto === 'Web' ? 'selected' : ''}>Web (HTTP/HTTPS)</option>
              <option value="Local" ${bmProto === 'Local' ? 'selected' : ''}>Local Shell (PowerShell / CMD / WSL / Git Bash)</option>
              <option value="RawTcp" ${bmProto === 'RawTcp' ? 'selected' : ''}>Raw TCP</option>
              <option value="Serial" ${bmProto === 'Serial' ? 'selected' : ''}>Serial / COM</option>
            </select>
          </div>
          <div class="form-field" id="bm-port-wrap">
            <label>Порт</label>
            <input id="bm-port" type="number" class="input mono" value="${bmEffective.port || 23}" />
          </div>

          <div class="form-field full" id="bm-host-wrap">
            <label>IP-адрес / Хост / COM-порт</label>
            <input id="bm-host" class="input mono" value="${esc(bmEffective.host)}" placeholder="192.168.1.1" />
          </div>

          <div class="form-field full" id="bm-shell-wrap" style="display:none;">
            <label>Оболочка (Local Shell)</label>
            <select id="bm-shell">${bmShellMeta.html}</select>
            <input id="bm-shell-custom" class="input mono" style="margin-top:6px;display:${bmShellMeta.isCustom ? '' : 'none'};" value="${esc(bmShellMeta.customValue)}" placeholder="C:\\Program Files\\Git\\usr\\bin\\bash.exe --login -i" />
          </div>
          <div class="form-field full" id="bm-cwd-wrap" style="display:none;">
            <label>Стартовая папка (Startup directory)</label>
            <div style="display:flex;gap:6px;">
              <input id="bm-cwd" class="input mono" style="flex:1;" value="${esc(bmEffective.workingDirectory || '')}" placeholder="По умолчанию: домашняя папка" />
              <button class="btn" id="bm-cwd-pick" type="button" title="Выбрать папку">📁</button>
            </div>
          </div>

          <div class="form-field" id="bm-user-wrap">
            <label>Логин (личный для этого IP)</label>
            <input id="bm-user" class="input" value="${esc(bmEffective.username)}" placeholder="admin" />
          </div>
          <div class="form-field" id="bm-pass-wrap">
            <label>Пароль (шифруется AES-256)</label>
            <div style="display:flex;gap:4px;">
              <input id="bm-pass" type="password" class="input" style="flex:1;" value="${esc(existingPass)}" placeholder="••••••" />
              <button class="btn" id="bm-toggle-pw" type="button" title="Показать/скрыть">👁</button>
            </div>
          </div>
          <div class="form-field full" id="bm-key-wrap">
            <label>SSH ключ (опционально)</label>
            <div style="display:flex;gap:6px;">
              <input id="bm-key" class="input mono" style="flex:1;" value="${esc(bmEffective.privateKeyPath || '')}" placeholder="C:\\path\\to\\id_ed25519" />
              <button class="btn" id="bm-pick-key" type="button" style="white-space:nowrap;" title="Выбрать или создать ключ в Менеджере SSH-ключей">🔑 Ключи…</button>
            </div>
          </div>
          <div class="form-field full" id="bm-jump-wrap" style="display:${bmProto === 'Ssh' ? '' : 'none'};">
            <label>🛡 Jump Host / Bastion (опционально — вход через другой SSH-сервер)</label>
            <select id="bm-jump">
              <option value="">— Прямое подключение —</option>
              ${(app.state.bookmarks || []).filter(b => b.protocol === 'Ssh' && b.id !== existing?.id).map(b => `<option value="${esc(b.id)}" ${bmEffective.jumpHostBookmarkId === b.id ? 'selected' : ''}>↪ ${esc(b.name)} (${esc(b.host)}:${b.port || 22})</option>`).join('')}
            </select>
          </div>
          <div class="form-field full" id="bm-autoreconn-wrap">
            <label>🔄 Авто-реконнект при обрыве связи</label>
            <select id="bm-autoreconn">
              <option value="" ${!bmEffective.autoReconnectMode ? 'selected' : ''}>По глобальной настройке</option>
              <option value="on" ${bmEffective.autoReconnectMode === 'on' ? 'selected' : ''}>Всегда переподключаться</option>
              <option value="off" ${bmEffective.autoReconnectMode === 'off' ? 'selected' : ''}>Отключить для этого хоста</option>
            </select>
          </div>
          <div class="form-field full" id="bm-startup-wrap">
            <label>⚡ Команды при старте (выполняются автоматически после входа, по одной на строку)</label>
            <textarea id="bm-startup-cmds" rows="2" class="input mono" style="resize:vertical;min-height:48px;" placeholder="Например: terminal length 0&#10;или: cd /var/log && ls -la">${esc(bmEffective.startupCommands || '')}</textarea>
          </div>
          <div class="form-field" id="bm-macro-wrap">
            <label>Макрос автозапуска после входа</label>
            <select id="bm-post-macro">
              <option value="">-- не запускать --</option>
              <option value="__inline__" ${bmEffective.postLoginMacroId === '__inline__' ? 'selected' : ''}>✨ &lt;Кастомный макрос (только внутри закладки)&gt;</option>
              ${(app.state.macros || []).map(m => `<option value="${esc(m.id)}" ${bmEffective.postLoginMacroId === m.id ? 'selected' : ''}>▶ ${esc(m.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field" id="bm-delay-wrap">
            <label>Задержка после входа (мс)</label>
            <input id="bm-post-delay" type="number" min="0" max="30000" class="input mono" value="${bmEffective.postLoginMacroDelayMs || 700}" />
          </div>
          <div class="form-field full" id="bm-inline-macro-bar" style="display:${bmEffective.postLoginMacroId === '__inline__' ? '' : 'none'};">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;background:var(--surface2);border:1px solid var(--accent);border-radius:8px;">
              <span id="bm-inline-macro-status" style="font-size:12px;">✨ Внутренний макрос закладки (не выводится на панель)</span>
              <button type="button" class="btn btn-primary" id="bm-inline-macro-edit" style="height:28px;font-size:12px;padding:0 12px;white-space:nowrap;">✎ Настроить шаги…</button>
            </div>
          </div>
          <div class="form-field full">
            <label>Описание / Заметка (отображается под названием на плитке)</label>
            <input id="bm-notes" class="input" value="${esc(bmEffective.notes || '')}" placeholder="Например: Основной коммутатор ядра, стойка 4" />
          </div>
          <div class="form-field full">
            <label>Цвет закладки (для быстрого визуального разделения IP)</label>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;" id="bm-colors">
              ${colors.map(c => {
                const isNone = !c;
                const active = (selectedColor || '').toLowerCase() === c.toLowerCase();
                return isNone
                  ? `<button type="button" data-color="" class="bm-color-chip" title="Без цвета" style="height:24px;padding:0 9px;border-radius:99px;background:var(--surface2);color:var(--text-muted);font-size:0.78rem;border:2px solid ${active ? 'var(--accent)' : 'var(--border)'};cursor:pointer;">Без цвета</button>`
                  : `<button type="button" data-color="${c}" class="bm-color-chip" title="${c}" style="width:24px;height:24px;border-radius:50%;background:${c};border:2px solid ${active ? '#fff' : 'transparent'};box-shadow:${active ? '0 0 0 2px var(--accent)' : 'none'};cursor:pointer;"></button>`;
              }).join('')}
              <label style="display:inline-flex;align-items:center;gap:5px;font-size:0.8rem;color:var(--text-muted);cursor:pointer;margin-left:4px;">
                Свой:
                <input type="color" id="bm-custom-color" value="${selectedColor || '#4F8CFF'}" style="width:26px;height:24px;border:1px solid var(--border);border-radius:6px;background:transparent;cursor:pointer;padding:0;" />
              </label>
            </div>
          </div>
          <div class="form-field full">
            <label class="checkbox-row">
              <input type="checkbox" id="bm-pinned" ${bmEffective.isPinned ? 'checked' : ''} />
              ★ Закрепить в избранном (вверху списка закладок)
            </label>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" id="m-cancel">Отмена</button>
        <button class="btn btn-primary" id="bm-save">✓ Сохранить закладку</button>
      </div>
    `);

    function syncBmColorChips() {
      document.querySelectorAll('.bm-color-chip').forEach(btn => {
        const c = btn.dataset.color || '';
        const active = (selectedColor || '').toLowerCase() === c.toLowerCase();
        if (!c) {
          btn.style.borderColor = active ? 'var(--accent)' : 'var(--border)';
        } else {
          btn.style.borderColor = active ? '#fff' : 'transparent';
          btn.style.boxShadow = active ? '0 0 0 2px var(--accent)' : 'none';
        }
      });
    }

    document.querySelectorAll('.bm-color-chip').forEach(btn => {
      btn.onclick = () => {
        selectedColor = btn.dataset.color || '';
        if (selectedColor) {
          const inp = document.getElementById('bm-custom-color');
          if (inp) inp.value = selectedColor;
        }
        syncBmColorChips();
      };
    });

    const bmCustomColor = document.getElementById('bm-custom-color');
    if (bmCustomColor) {
      bmCustomColor.oninput = () => {
        selectedColor = bmCustomColor.value;
        syncBmColorChips();
      };
    }

    const bmPickKeyBtn = document.getElementById('bm-pick-key');
    if (bmPickKeyBtn) {
      bmPickKeyBtn.onclick = () => {
        window.AuraProTools?.openSshKeysModal(app, pickedPath => {
          const inp = document.getElementById('bm-key');
          if (inp && pickedPath) inp.value = pickedPath;
        });
      };
    }

    const bmShellEl = document.getElementById('bm-shell');
    const bmShellCustomEl = document.getElementById('bm-shell-custom');
    let bmInlineSteps = Array.isArray(bmEffective.inlinePostLoginMacroSteps) ? bmEffective.inlinePostLoginMacroSteps.map(s => ({ ...s })) : [];
    const postMacroEl = document.getElementById('bm-post-macro');
    const inlineBarEl = document.getElementById('bm-inline-macro-bar');
    const inlineStatusEl = document.getElementById('bm-inline-macro-status');

    function captureBmDraft() {
      const sc = bmShellEl.value === '__custom__' ? bmShellCustomEl.value.trim() : bmShellEl.value;
      return {
        _fromDraft: true,
        _draftPassword: document.getElementById('bm-pass').value,
        name: document.getElementById('bm-name').value,
        group: document.getElementById('bm-group').value,
        protocol: protoEl.value,
        port: parseInt(portEl.value, 10) || 22,
        host: document.getElementById('bm-host').value,
        shellCommand: sc,
        workingDirectory: document.getElementById('bm-cwd').value,
        username: document.getElementById('bm-user').value,
        privateKeyPath: document.getElementById('bm-key').value,
        jumpHostBookmarkId: document.getElementById('bm-jump')?.value || '',
        autoReconnectMode: document.getElementById('bm-autoreconn')?.value || '',
        startupCommands: document.getElementById('bm-startup-cmds')?.value || '',
        postLoginMacroId: postMacroEl.value,
        postLoginMacroDelayMs: parseInt(document.getElementById('bm-post-delay').value, 10) || 700,
        inlinePostLoginMacroSteps: bmInlineSteps,
        notes: document.getElementById('bm-notes').value,
        color: selectedColor,
        isPinned: document.getElementById('bm-pinned').checked
      };
    }

    function openBmInlineMacroEditor() {
      const draft = captureBmDraft();
      openMacroModal(app, null, bmInlineSteps, null, {
        titleLabel: draft.name.trim() || draft.host.trim() || 'Закладка',
        onSaveSteps: updated => openBookmarkModal(app, existing, { ...draft, postLoginMacroId: '__inline__', inlinePostLoginMacroSteps: updated }),
        onCancel: () => openBookmarkModal(app, existing, draft)
      });
    }

    function syncBmInlineBar() {
      const isInline = postMacroEl.value === '__inline__' && document.getElementById('bm-macro-wrap').style.display !== 'none';
      if (inlineBarEl) inlineBarEl.style.display = isInline ? '' : 'none';
      if (inlineStatusEl) {
        inlineStatusEl.innerHTML = bmInlineSteps.length
          ? `✨ Внутренний макрос: <b>${bmInlineSteps.length} шаг(ов)</b> (только для этой закладки, без панели)`
          : `✨ Внутренний макрос: <b>шаги ещё не заданы</b> — нажмите «Настроить шаги…»`;
      }
    }
    postMacroEl.onchange = () => {
      syncBmInlineBar();
      if (postMacroEl.value === '__inline__' && !bmInlineSteps.length) {
        openBmInlineMacroEditor();
      }
    };
    document.getElementById('bm-inline-macro-edit').onclick = openBmInlineMacroEditor;
    bmShellEl.onchange = () => {
      bmShellCustomEl.style.display = bmShellEl.value === '__custom__' ? '' : 'none';
      if (bmShellEl.value === '__custom__') bmShellCustomEl.focus();
    };

    document.getElementById('bm-cwd-pick').onclick = async () => {
      try {
        const res = await app.rpc('pickFolder', { title: 'Выберите стартовую папку', initialDirectory: document.getElementById('bm-cwd').value.trim() });
        if (res && !res.cancelled && res.path) document.getElementById('bm-cwd').value = res.path;
      } catch (e) { app.toast(e.message, 'error'); }
    };

    const protoEl = document.getElementById('bm-proto');
    const portEl = document.getElementById('bm-port');
    function updateBmFields() {
      const p = protoEl.value;
      const isLocal = p === 'Local';
      const isAuth = p === 'Ssh' || p === 'Telnet';
      const isTerm = p === 'Ssh' || p === 'Telnet' || p === 'Local' || p === 'Serial' || p === 'RawTcp';
      document.getElementById('bm-host-wrap').style.display = isLocal ? 'none' : '';
      document.getElementById('bm-port-wrap').style.display = (isLocal || p === 'Serial') ? 'none' : '';
      document.getElementById('bm-shell-wrap').style.display = isLocal ? '' : 'none';
      document.getElementById('bm-cwd-wrap').style.display = isLocal ? '' : 'none';
      document.getElementById('bm-user-wrap').style.display = (isAuth || p === 'Rdp') ? '' : 'none';
      document.getElementById('bm-pass-wrap').style.display = isAuth ? '' : 'none';
      document.getElementById('bm-key-wrap').style.display = p === 'Ssh' ? '' : 'none';
      document.getElementById('bm-jump-wrap').style.display = p === 'Ssh' ? '' : 'none';
      document.getElementById('bm-autoreconn-wrap').style.display = (p === 'Ssh' || p === 'Telnet' || p === 'RawTcp' || p === 'Serial') ? '' : 'none';
      document.getElementById('bm-startup-wrap').style.display = isTerm ? '' : 'none';
      document.getElementById('bm-macro-wrap').style.display = isTerm ? '' : 'none';
      document.getElementById('bm-delay-wrap').style.display = isTerm ? '' : 'none';

      const defPorts = { Ssh: 22, Telnet: 23, RawTcp: 80, Rdp: 3389, Web: 443 };
      const knownDefs = ['', '0', '22', '23', '80', '443', '3389'];
      if (defPorts[p] && knownDefs.includes(String(portEl.value))) portEl.value = defPorts[p];
      syncBmInlineBar();
    }

    protoEl.onchange = updateBmFields;
    updateBmFields();

    document.getElementById('bm-toggle-pw').onclick = () => {
      const pw = document.getElementById('bm-pass');
      pw.type = pw.type === 'password' ? 'text' : 'password';
    };

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    const aboutUpdBtn = document.getElementById('about-check-upd');
    if (aboutUpdBtn) aboutUpdBtn.onclick = () => window.AuraProTools?.checkForUpdates(app, false);

    document.getElementById('bm-save').onclick = async () => {
      const p = protoEl.value;
      const shellCmd = bmShellEl.value === '__custom__' ? bmShellCustomEl.value.trim() : bmShellEl.value;
      const cwd = document.getElementById('bm-cwd').value.trim();
      const host = p === 'Local' ? (shellCmd || 'powershell.exe') : document.getElementById('bm-host').value.trim();
      if (p !== 'Local' && !host) { app.toast('Укажите IP-адрес или хост.', 'warning'); return; }
      const defaultLocalName = (getShellCatalog(app).find(s => s.command === shellCmd)?.name || 'Shell') + (cwd ? ` · ${cwd.replace(/^.*[\\/]/, '')}` : '');
      const name = document.getElementById('bm-name').value.trim() || (p === 'Local' ? defaultLocalName : host);
      try {
        const res = await app.rpc('saveBookmark', {
          id: existing?.id || null,
          name,
          host,
          port: p === 'Local' ? 0 : (parseInt(portEl.value, 10) || 22),
          protocol: p,
          username: document.getElementById('bm-user').value.trim(),
          password: document.getElementById('bm-pass').value,
          passwordChanged: true,
          privateKeyPath: document.getElementById('bm-key').value.trim(),
          jumpHostBookmarkId: p === 'Ssh' ? (document.getElementById('bm-jump')?.value || '') : '',
          autoReconnectMode: document.getElementById('bm-autoreconn')?.value || '',
          shellCommand: p === 'Local' ? (shellCmd || 'powershell.exe') : '',
          workingDirectory: p === 'Local' ? cwd : '',
          startupCommands: document.getElementById('bm-startup-cmds')?.value || '',
          group: document.getElementById('bm-group').value.trim() || 'Общие',
          isPinned: document.getElementById('bm-pinned').checked,
          color: selectedColor,
          notes: document.getElementById('bm-notes').value.trim(),
          postLoginMacroId: document.getElementById('bm-post-macro').value,
          postLoginMacroDelayMs: Math.max(0, parseInt(document.getElementById('bm-post-delay').value, 10) || 700),
          inlinePostLoginMacroSteps: bmInlineSteps,
          serialBaudRate: bm.serialBaudRate || 115200,
          profileId: existing?.profileId || (app.getActiveProfileId ? app.getActiveProfileId() : 'default')
        });
        app.applyState(res);
        closeModal();
        app.toast(`Закладка «${name}» сохранена`, 'success');
      } catch (e) {
        app.toast(e.message, 'error');
      }
    };
  }

  // ==================== 3. SUBNET AUTO-LOGIN RULE MODAL ====================
  async function openSubnetRuleModal(app, existing = null) {
    const r = existing || {
      name: '',
      pattern: '',
      applyToAllProtocols: true,
      protocols: ['Telnet', 'Ssh'],
      username: '',
      privateKeyPath: '',
      loginPromptRegex: '(?i)(login|username|user name|user)\\s*:\\s*$',
      passwordPromptRegex: '(?i)(password|passcode|passwd)\\s*:\\s*$',
      priorityBoost: 0,
      enabled: true,
      notes: ''
    };

    let existingPass = '';
    if (existing && existing.id && existing.hasPassword) {
      try {
        const sec = await app.rpc('getSubnetRuleSecret', { id: existing.id });
        existingPass = sec.password || '';
      } catch {}
    }

    const protos = r.protocols || [];
    let scopeMode = 'custom';
    if (r.applyToAllProtocols) scopeMode = 'all';
    else if (protos.length === 1 && protos[0] === 'Telnet') scopeMode = 'telnet';
    else if (protos.length === 1 && protos[0] === 'Ssh') scopeMode = 'ssh';
    else if (protos.length === 1 && protos[0] === 'Rdp') scopeMode = 'rdp';

    showModal(`
      <div class="modal-header">
        <div class="modal-title">${existing ? 'Редактировать правило подсети' : 'Новое правило автологина для подсети'}</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          <div class="form-field full">
            <label>Подсеть / Маска / Диапазон IP *</label>
            <input id="sr-pattern" class="input mono" value="${esc(r.pattern)}" placeholder="Введите любой IP, например 192.168.1.1 — и выберите охват ниже" />
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;" id="sr-mask-helpers">
              <button type="button" class="btn sr-mask-btn" data-bits="32" style="height:28px;font-size:0.82rem;padding:0 10px;">Только этот IP (/32)</button>
              <button type="button" class="btn sr-mask-btn" data-bits="24" style="height:28px;font-size:0.82rem;padding:0 10px;">Последнее число любое (/24)</button>
              <button type="button" class="btn sr-mask-btn" data-bits="16" style="height:28px;font-size:0.82rem;padding:0 10px;">Последние 2 числа любые (/16)</button>
              <button type="button" class="btn sr-mask-btn" data-bits="8" style="height:28px;font-size:0.82rem;padding:0 10px;">Последние 3 числа любые (/8)</button>
            </div>
            <div id="sr-pattern-explain" class="subnet-tester-result" style="margin-top:4px;"></div>
          </div>
          <div class="form-field full">
            <label>Название правила (опционально)</label>
            <input id="sr-name" class="input" value="${esc(r.name)}" placeholder="Например: Офис 192.168 или Сеть 10.0" />
          </div>

          <div class="form-field full">
            <label>Для каких подключений применять автологин</label>
            <div class="proto-checks" style="flex-direction:column;gap:8px;">
              <label class="checkbox-row"><input type="radio" name="sr-scope" value="telnet" ${scopeMode === 'telnet' ? 'checked' : ''} /> Только для <b>Telnet</b></label>
              <label class="checkbox-row"><input type="radio" name="sr-scope" value="ssh" ${scopeMode === 'ssh' ? 'checked' : ''} /> Только для <b>SSH</b></label>
              <label class="checkbox-row"><input type="radio" name="sr-scope" value="rdp" ${scopeMode === 'rdp' ? 'checked' : ''} /> Только для <b>RDP</b> <span style="font-size:11.5px;color:var(--text-muted);">(подстановка логина в mstsc)</span></label>
              <label class="checkbox-row"><input type="radio" name="sr-scope" value="all" ${scopeMode === 'all' ? 'checked' : ''} /> Для <b>всех протоколов</b> (Telnet, SSH, RDP)</label>
              <label class="checkbox-row"><input type="radio" name="sr-scope" value="custom" ${scopeMode === 'custom' ? 'checked' : ''} /> Выборочно:</label>
              <div id="sr-custom-protos" style="display:${scopeMode === 'custom' ? 'flex' : 'none'};flex-wrap:wrap;gap:14px;padding-left:22px;">
                <label class="checkbox-row"><input type="checkbox" class="sr-pchk" value="Telnet" ${protos.includes('Telnet') ? 'checked' : ''} /> Telnet</label>
                <label class="checkbox-row"><input type="checkbox" class="sr-pchk" value="Ssh" ${protos.includes('Ssh') ? 'checked' : ''} /> SSH</label>
                <label class="checkbox-row"><input type="checkbox" class="sr-pchk" value="Rdp" ${protos.includes('Rdp') ? 'checked' : ''} /> RDP (логин)</label>
              </div>
            </div>
          </div>

          <div class="form-field">
            <label>Логин</label>
            <input id="sr-user" class="input" value="${esc(r.username)}" placeholder="admin" />
          </div>
          <div class="form-field">
            <label>Пароль (шифруется AES-256)</label>
            <div style="display:flex;gap:4px;">
              <input id="sr-pass" type="password" class="input" style="flex:1;" value="${esc(existingPass)}" placeholder="••••••" />
              <button class="btn" id="sr-toggle-pw" type="button">👁</button>
            </div>
          </div>

          <div class="form-field">
            <label>Макрос автозапуска после входа</label>
            <select id="sr-post-macro">
              <option value="">-- не запускать --</option>
              ${(app.state.macros || []).map(m => `<option value="${esc(m.id)}" ${r.postLoginMacroId === m.id ? 'selected' : ''}>▶ ${esc(m.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label>Задержка после логина (мс)</label>
            <input id="sr-post-delay" type="number" min="0" max="30000" class="input mono" value="${r.postLoginMacroDelayMs || 700}" />
          </div>

          <div class="form-field full">
            <label>Описание / Заметка (опционально)</label>
            <input id="sr-notes" class="input" value="${esc(r.notes || '')}" placeholder="Например: Коммутаторы доступа филиала" />
          </div>

          <div class="form-field full">
            <details>
              <summary style="cursor:pointer;font-size:12px;color:var(--text-muted);padding:4px 0;">Дополнительно (SSH-ключ, шаблоны приглашений Telnet)</summary>
              <div class="form-grid" style="margin-top:8px;">
                <div class="form-field full">
                  <label>SSH приватный ключ (опционально)</label>
                  <input id="sr-key" class="input mono" value="${esc(r.privateKeyPath || '')}" />
                </div>
                <div class="form-field full">
                  <label>Приглашение логина Telnet (слова через запятую — или свой Regex)</label>
                  <input id="sr-login-rx" class="input" value="${esc(regexToSimpleWords(r.loginPromptRegex, 'login, username, user'))}" placeholder="login, username, user" />
                  <span style="font-size:11px;color:var(--text-muted);">Просто перечислите слова, после которых роутер ждёт логин (двоеточие учитывается автоматически).</span>
                </div>
                <div class="form-field full">
                  <label>Приглашение пароля Telnet (слова через запятую — или свой Regex)</label>
                  <input id="sr-pass-rx" class="input" value="${esc(regexToSimpleWords(r.passwordPromptRegex, 'password, passcode, passwd'))}" placeholder="password, passcode, passwd" />
                </div>
              </div>
            </details>
          </div>

          <div class="form-field full">
            <label class="checkbox-row">
              <input type="checkbox" id="sr-enabled" ${r.enabled !== false ? 'checked' : ''} />
              Правило активно
            </label>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" id="m-cancel">Отмена</button>
        <button class="btn btn-primary" id="sr-save">✓ Сохранить правило</button>
      </div>
    `);

    document.querySelectorAll('input[name="sr-scope"]').forEach(rad => {
      rad.onchange = () => {
        document.getElementById('sr-custom-protos').style.display = rad.value === 'custom' ? 'flex' : 'none';
      };
    });

    document.getElementById('sr-toggle-pw').onclick = () => {
      const pw = document.getElementById('sr-pass');
      pw.type = pw.type === 'password' ? 'text' : 'password';
    };

    const patInput = document.getElementById('sr-pattern');
    const explainEl = document.getElementById('sr-pattern-explain');

    function explainSubnetPattern(raw) {
      const t = (raw || '').trim();
      if (!t) return 'Введите IP-адрес (например <code>192.168.1.1</code>) и нажмите кнопку выше, чтобы выбрать нужный охват подсети.';

      const toStr = u => `${(u >>> 24) & 255}.${(u >>> 16) & 255}.${(u >>> 8) & 255}.${u & 255}`;
      const parseIp = s => {
        const m = s.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
        if (!m) return null;
        const o = m.slice(1).map(Number);
        if (o.some(v => v < 0 || v > 255)) return null;
        return (((o[0] << 24) | (o[1] << 16) | (o[2] << 8) | o[3]) >>> 0);
      };

      // CIDR
      const cm = t.match(/^([^/]+)\/(\d{1,2})$/);
      if (cm) {
        const ip = parseIp(cm[1]);
        const bits = parseInt(cm[2], 10);
        if (ip !== null && bits >= 0 && bits <= 32) {
          const mask = bits === 0 ? 0 : ((0xFFFFFFFF << (32 - bits)) >>> 0);
          const start = (ip & mask) >>> 0;
          const end = (start | (~mask >>> 0)) >>> 0;
          const count = Math.pow(2, 32 - bits);
          return `<span style="color:var(--success);">✓ Охват:</span> все IP от <b>${toStr(start)}</b> до <b>${toStr(end)}</b> (${count.toLocaleString('ru-RU')} адр.)`;
        }
      }

      // Wildcard like 192.168.*.*
      if (t.includes('*') && t.split('.').length === 4) {
        const parts = t.split('.');
        const lo = parts.map(p => p.trim() === '*' ? '0' : p.trim()).join('.');
        const hi = parts.map(p => p.trim() === '*' ? '255' : p.trim()).join('.');
        if (parseIp(lo) !== null && parseIp(hi) !== null) {
          return `<span style="color:var(--success);">✓ Охват по маске:</span> от <b>${lo}</b> до <b>${hi}</b>`;
        }
      }

      // Explicit range
      if (t.includes('-')) {
        const [a, b] = t.split('-');
        const ia = parseIp(a || ''), ib = parseIp(b || '');
        if (ia !== null && ib !== null && ia <= ib) {
          return `<span style="color:var(--success);">✓ Диапазон:</span> от <b>${toStr(ia)}</b> до <b>${toStr(ib)}</b> (${(ib - ia + 1).toLocaleString('ru-RU')} адр.)`;
        }
      }

      // Single IP
      const single = parseIp(t);
      if (single !== null) {
        return `<span style="color:var(--accent);">• Один адрес:</span> <b>${toStr(single)}</b> (нажмите кнопку выше, если нужно охватить всю подсеть)`;
      }

      return `Можно задавать CIDR (<code>192.168.0.0/16</code>), маску (<code>192.168.*.*</code>) или диапазон (<code>192.168.1.1-192.168.1.254</code>).`;
    }

    const updateExplain = () => { explainEl.innerHTML = explainSubnetPattern(patInput.value); };
    patInput.oninput = updateExplain;
    updateExplain();

    document.querySelectorAll('.sr-mask-btn').forEach(btn => {
      btn.onclick = () => {
        const bits = parseInt(btn.dataset.bits, 10);
        const cur = patInput.value.trim().split('/')[0].replace(/\*/g, '0');
        const m = cur.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})/);
        if (!m) {
          app.toast('Сначала введите любой IP из вашей сети, например 192.168.1.1', 'warning');
          patInput.focus();
          return;
        }
        const [a, b, c, d] = [m[1], m[2], m[3], m[4]];
        if (bits === 32) patInput.value = `${a}.${b}.${c}.${d}`;
        else if (bits === 24) patInput.value = `${a}.${b}.${c}.0/24`;
        else if (bits === 16) patInput.value = `${a}.${b}.0.0/16`;
        else if (bits === 8) patInput.value = `${a}.0.0.0/8`;
        updateExplain();
      };
    });

    setTimeout(() => patInput?.focus(), 30);

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    const aboutUpdBtn = document.getElementById('about-check-upd');
    if (aboutUpdBtn) aboutUpdBtn.onclick = () => window.AuraProTools?.checkForUpdates(app, false);

    document.getElementById('sr-save').onclick = async () => {
      const scope = document.querySelector('input[name="sr-scope"]:checked')?.value || 'all';
      let applyAll = scope === 'all';
      let selectedProtos = [];
      if (scope === 'telnet') selectedProtos = ['Telnet'];
      else if (scope === 'ssh') selectedProtos = ['Ssh'];
      else if (scope === 'rdp') selectedProtos = ['Rdp'];
      else if (scope === 'custom') {
        selectedProtos = Array.from(document.querySelectorAll('.sr-pchk:checked')).map(c => c.value);
        if (!selectedProtos.length) {
          app.toast('Выберите хотя бы один протокол.', 'warning');
          return;
        }
      }

      const pattern = document.getElementById('sr-pattern').value.trim();
      const name = document.getElementById('sr-name').value.trim() || pattern;
      try {
        const res = await app.rpc('saveSubnetRule', {
          id: existing?.id || null,
          name,
          pattern,
          applyToAllProtocols: applyAll,
          protocols: selectedProtos,
          username: document.getElementById('sr-user').value.trim(),
          password: document.getElementById('sr-pass').value,
          passwordChanged: true,
          privateKeyPath: document.getElementById('sr-key').value.trim(),
          loginPromptRegex: simpleWordsToPromptRegex(document.getElementById('sr-login-rx').value, 'login|username|user name|user'),
          passwordPromptRegex: simpleWordsToPromptRegex(document.getElementById('sr-pass-rx').value, 'password|passcode|passwd'),
          postLoginMacroId: document.getElementById('sr-post-macro').value,
          postLoginMacroDelayMs: Math.max(0, parseInt(document.getElementById('sr-post-delay').value, 10) || 700),
          notes: document.getElementById('sr-notes').value.trim(),
          enabled: document.getElementById('sr-enabled').checked,
          profileId: existing?.profileId || (app.getActiveProfileId ? app.getActiveProfileId() : 'default')
        });
        app.applyState(res);
        closeModal();
        app.toast(`Правило «${name}» сохранено`, 'success');
      } catch (e) {
        app.toast(e.message, 'error');
      }
    };
  }

  // ==================== 4. MOBAXTERM-STYLE MACRO EDITOR ====================
  function formatStepDisplay(step, allMacros, settings) {
    switch (step.type) {
      case 'Text': {
        /* [EXPERIMENTAL_ONU_PORTS] */
        const expBadge = window.AuraExpOnu ? window.AuraExpOnu.formatStepBadge(step, settings) : '';
        return step.keystrokeDelayMs > 0
          ? `Текст: "${step.text}"${expBadge}  (задержка ${step.keystrokeDelayMs} мс/симв.)`
          : `Текст: "${step.text}"${expBadge}`;
      }
      case 'KeyPress':
        return `Клавиша: <${step.keyName || 'RETURN'}>`;
      case 'Sleep':
        return `Пауза (Sleep): ${step.sleepMs} мс`;
      case 'WaitForPattern':
        return `Ожидание шаблона: "${step.pattern}"`;
      case 'CallMacro': {
        const target = (allMacros || []).find(m => m.id === step.targetMacroId);
        return `Вызов макроса: "${target ? target.name : step.targetMacroId}"`;
      }
      default:
        return JSON.stringify(step);
    }
  }

  function openMacroModal(app, existing = null, initialSteps = null, defaultFolder = null, inlineOpts = null) {
    const isInlineMode = !!(inlineOpts && typeof inlineOpts.onSaveSteps === 'function');
    const macro = existing
      ? JSON.parse(JSON.stringify(existing))
      : {
          id: null,
          name: isInlineMode ? (inlineOpts.titleLabel || 'Кастомный макрос') : '',
          folder: defaultFolder || 'Общие',
          color: '',
          hotkey: '',
          description: '',
          clickMode: '',
          repeatIntervalSec: 0,
          repeatDurationSec: 0,
          steps: initialSteps ? JSON.parse(JSON.stringify(initialSteps)) : []
        };

    let selectedIdx = macro.steps.length > 0 ? 0 : -1;
    let selectedColor = macro.color || '';

    const hotkeys = [
      '', 'F2', 'F3', 'F4', 'F6', 'F7', 'F8', 'F9', 'F10',
      'Ctrl+Shift+1', 'Ctrl+Shift+2', 'Ctrl+Shift+3', 'Ctrl+Shift+4', 'Ctrl+Shift+5',
      'Alt+1', 'Alt+2', 'Alt+3', 'Alt+4', 'Alt+5'
    ];

    const macroColors = [
      '', '#4F8CFF', '#34C77B', '#E8B949', '#F2994A', '#F06464', '#B47CFF', '#5AC8FA', '#EC4899', '#94A3B8'
    ];

    const folderSet = new Set(['Общие']);
    (app.state.macros || []).forEach(m => { if (m.folder && m.folder.trim()) folderSet.add(m.folder.trim()); });
    (app.state.settings.macroFolders || []).forEach(f => { if (f && f.trim()) folderSet.add(f.trim()); });
    const existingFolders = Array.from(folderSet);

    showModal(`
      <div class="modal-header">
        <div class="modal-title">${isInlineMode ? `✨ Кастомный макрос${inlineOpts.titleLabel ? ` — ${esc(inlineOpts.titleLabel)}` : ''}` : (existing ? 'Редактирование макроса' : 'Создание макроса')}</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        ${isInlineMode ? `<div style="font-size:12px;color:var(--text-muted);background:var(--surface2);padding:8px 10px;border-radius:8px;border:1px solid var(--accent);">
          ✨ Внутренний макрос: выполняется автоматически после входа и хранится <b>только внутри этой закладки</b> (не выводится на боковую панель «Макросы»).
        </div>` : ''}
        <div class="form-grid" style="${isInlineMode ? 'display:none;' : ''}">
          <div class="form-field">
            <label>Имя макроса</label>
            <input id="mac-name" class="input" value="${esc(macro.name)}" placeholder="Например: Enable + Config" />
          </div>
          <div class="form-field">
            <label>Группа / Категория</label>
            <input id="mac-folder" class="input" list="mac-folder-datalist" value="${esc(macro.folder || 'Общие')}" placeholder="Сеть, Роутеры, Linux..." />
            <datalist id="mac-folder-datalist">
              ${existingFolders.map(f => `<option value="${esc(f)}"></option>`).join('')}
            </datalist>
          </div>
          <div class="form-field full">
            <label>Описание (опционально, под названием)</label>
            <input id="mac-desc" class="input" value="${esc(macro.description || '')}" placeholder="Например: Переход в режим enable и config terminal" />
          </div>
          <div class="form-field full">
            <label>Цвет макроса (для быстрого визуального разделения)</label>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;" id="mac-colors">
              ${macroColors.map(c => {
                const isNone = !c;
                const active = selectedColor.toLowerCase() === c.toLowerCase();
                return isNone
                  ? `<button type="button" data-color="" class="mac-color-chip" title="Без цвета" style="height:24px;padding:0 9px;border-radius:99px;background:var(--surface2);color:var(--text-muted);font-size:0.78rem;border:2px solid ${active ? 'var(--accent)' : 'var(--border)'};cursor:pointer;">Без цвета</button>`
                  : `<button type="button" data-color="${c}" class="mac-color-chip" title="${c}" style="width:24px;height:24px;border-radius:50%;background:${c};border:2px solid ${active ? '#fff' : 'transparent'};box-shadow:${active ? '0 0 0 2px var(--accent)' : 'none'};cursor:pointer;"></button>`;
              }).join('')}
              <label style="display:inline-flex;align-items:center;gap:5px;font-size:0.8rem;color:var(--text-muted);cursor:pointer;margin-left:4px;">
                Свой:
                <input type="color" id="mac-custom-color" value="${selectedColor || '#4F8CFF'}" style="width:26px;height:24px;border:1px solid var(--border);border-radius:6px;background:transparent;cursor:pointer;padding:0;" />
              </label>
            </div>
          </div>
        </div>

        <div class="macro-editor-grid">
          <div class="macro-steps-list" id="mac-steps-list"></div>
          <div class="macro-actions-col">
            <button class="btn" id="mac-edit-line">✎ Изменить строку</button>
            <button class="btn" id="mac-ins-above">⤒ Вставить выше</button>
            <button class="btn" id="mac-ins-below">⤓ Вставить ниже</button>
            <div style="display:flex;gap:6px;">
              <button class="btn" id="mac-move-up" style="flex:1;justify-content:center;" title="Переместить выше">↑</button>
              <button class="btn" id="mac-move-down" style="flex:1;justify-content:center;" title="Переместить ниже">↓</button>
            </div>
            <button class="btn btn-danger" id="mac-del-line">🗑 Удалить строку</button>
          </div>
        </div>

        <div class="form-grid" style="align-items:end;${isInlineMode ? 'display:none;' : ''}">
          <div class="form-field">
            <label>Горячая клавиша:</label>
            <select id="mac-hotkey">
              ${hotkeys.map(h => `<option value="${h}" ${macro.hotkey === h ? 'selected' : ''}>${h || '<нет>'}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label>Запуск кликом (индивидуально):</label>
            <select id="mac-click-mode">
              <option value="" ${!macro.clickMode ? 'selected' : ''}>Глобально (как в настройках)</option>
              <option value="single" ${macro.clickMode === 'single' ? 'selected' : ''}>Одинарный клик</option>
              <option value="double" ${macro.clickMode === 'double' ? 'selected' : ''}>Двойной клик</option>
            </select>
          </div>
          <div class="form-field full" style="display:flex;flex-direction:column;gap:8px;">
            <div class="macro-repeat-box" id="mac-repeat-box" style="padding:8px 10px;border-radius:9px;background:var(--surface2);border:1px solid var(--border);display:flex;flex-direction:column;gap:7px;opacity:${macro.insertOnly ? '0.45' : '1'};">
              <label class="checkbox-row" style="margin:0;">
                <input type="checkbox" id="mac-repeat-enabled" ${(macro.repeatIntervalSec || 0) > 0 && !macro.insertOnly ? 'checked' : ''} ${macro.insertOnly ? 'disabled' : ''} />
                <span><b>⏱ Повторять автоматически по таймеру</b> — циклический запуск при обычном клике на макрос</span>
              </label>
              <div id="mac-repeat-fields" style="display:${(macro.repeatIntervalSec || 0) > 0 && !macro.insertOnly ? 'flex' : 'none'};flex-wrap:wrap;align-items:center;gap:7px;padding-left:22px;font-size:12px;">
                <span style="color:var(--text-muted);">Каждые</span>
                <input id="mac-repeat-interval" type="number" min="1" max="86400" class="input mono" style="width:70px;height:27px;" value="${(macro.repeatIntervalSec || 0) > 0 ? macro.repeatIntervalSec : 10}" />
                <span style="color:var(--text-muted);">сек • длительность</span>
                <input id="mac-repeat-duration" type="number" min="0" max="1440" step="0.5" class="input mono" style="width:70px;height:27px;" value="${(macro.repeatDurationSec || 0) > 0 ? Math.round((macro.repeatDurationSec / 60) * 100) / 100 : 3}" />
                <span style="color:var(--text-muted);">мин (0 = до Стоп)</span>
                <div style="display:flex;gap:4px;margin-left:auto;">
                  <button type="button" class="btn mac-rep-preset" data-int="5" data-min="1" style="height:23px;padding:0 7px;font-size:11px;">5с / 1м</button>
                  <button type="button" class="btn mac-rep-preset" data-int="10" data-min="3" style="height:23px;padding:0 7px;font-size:11px;">10с / 3м</button>
                  <button type="button" class="btn mac-rep-preset" data-int="30" data-min="10" style="height:23px;padding:0 7px;font-size:11px;">30с / 10м</button>
                  <button type="button" class="btn mac-rep-preset" data-int="60" data-min="0" style="height:23px;padding:0 7px;font-size:11px;">60с / ∞</button>
                </div>
              </div>
            </div>
            <label class="checkbox-row" style="padding:8px 10px;border-radius:9px;background:rgba(79,140,255,0.08);border:1px solid rgba(79,140,255,0.28);">
              <input type="checkbox" id="mac-insert-only" ${macro.insertOnly ? 'checked' : ''} />
              <span><b>📝 Режим сниппета (только вставить без Enter)</b> — вставляет текст команды в терминал без автоматического запуска, чтобы вы могли проверить или дописать параметры</span>
            </label>
            <label class="checkbox-row" style="padding:8px 10px;border-radius:9px;background:rgba(232,185,73,0.08);border:1px solid rgba(232,185,73,0.28);">
              <input type="checkbox" id="mac-require-confirm" ${macro.requireConfirmation ? 'checked' : ''} />
              <span><b>⚠ Опасный макрос</b> — запрашивать подтверждение перед запуском (для <code>reboot</code>, <code>template-apply</code>, <code>write</code>)</span>
            </label>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" id="m-cancel">${isInlineMode ? '← Назад' : '✕ Отмена'}</button>
        <button class="btn btn-primary" id="mac-save">${isInlineMode ? '✓ Применить шаги' : '✓ ОК (Сохранить)'}</button>
      </div>
    `, true);

    const listEl = document.getElementById('mac-steps-list');

    function syncMacroColorChips() {
      document.querySelectorAll('.mac-color-chip').forEach(btn => {
        const c = btn.dataset.color || '';
        const active = selectedColor.toLowerCase() === c.toLowerCase();
        if (!c) {
          btn.style.borderColor = active ? 'var(--accent)' : 'var(--border)';
        } else {
          btn.style.borderColor = active ? '#fff' : 'transparent';
          btn.style.boxShadow = active ? '0 0 0 2px var(--accent)' : 'none';
        }
      });
    }

    document.querySelectorAll('.mac-color-chip').forEach(btn => {
      btn.onclick = () => {
        selectedColor = btn.dataset.color || '';
        if (selectedColor) {
          const inp = document.getElementById('mac-custom-color');
          if (inp) inp.value = selectedColor;
        }
        syncMacroColorChips();
      };
    });

    const macCustomColor = document.getElementById('mac-custom-color');
    if (macCustomColor) {
      macCustomColor.oninput = () => {
        selectedColor = macCustomColor.value;
        syncMacroColorChips();
      };
    }

    function renderSteps() {
      if (macro.steps.length === 0) {
        listEl.innerHTML = `<div class="empty-hint">Нет шагов. Нажмите «Вставить выше» или «Вставить ниже», чтобы добавить текст, клавишу или паузу.</div>`;
        return;
      }
      if (selectedIdx >= macro.steps.length) selectedIdx = macro.steps.length - 1;
      if (selectedIdx < 0) selectedIdx = 0;

      listEl.innerHTML = macro.steps.map((st, idx) => `
        <div class="macro-step-row ${idx === selectedIdx ? 'selected' : ''}" data-idx="${idx}">
          <span class="macro-step-idx">${idx + 1}.</span>
          <span>${esc(formatStepDisplay(st, app.state.macros, app.state.settings))}</span>
        </div>
      `).join('');

      listEl.querySelectorAll('.macro-step-row').forEach(row => {
        row.onclick = () => {
          selectedIdx = parseInt(row.dataset.idx, 10);
          renderSteps();
        };
        row.ondblclick = () => {
          selectedIdx = parseInt(row.dataset.idx, 10);
          openStepEditor(macro.steps[selectedIdx], updated => {
            macro.steps[selectedIdx] = updated;
            renderSteps();
          });
        };
      });
    }

    function openStepEditor(stepData, onConfirm) {
      const st = stepData
        ? JSON.parse(JSON.stringify(stepData))
        : { type: 'Text', text: '', keystrokeDelayMs: 0, keyName: 'RETURN', sleepMs: 60, pattern: '', waitTimeoutMs: 15000, targetMacroId: '' };

      const otherMacros = (app.state.macros || []).filter(m => m.id !== macro.id);

      showSubModal(`
        <div class="modal-header">
          <div class="modal-title">Редактор шага макроса</div>
          <button class="mini-btn" id="sm-close">✕</button>
        </div>
        <div class="modal-body">
          <div class="radio-step-box">
            <!-- 1. Text -->
            <div class="radio-row">
              <label class="radio-label"><input type="radio" name="st-type" value="Text" ${st.type === 'Text' ? 'checked' : ''} /> Текст (Text):</label>
              <input id="st-text" class="input mono" value="${esc(st.text || '')}" placeholder="enable" />
            </div>
            <div class="sub-row">
              <span>Задержка между символами:</span>
              <input id="st-char-delay" type="number" min="0" max="5000" class="input mono" style="width:82px;height:28px;" value="${st.keystrokeDelayMs || 0}" />
              <span>мс</span>
            </div>
            ${window.AuraExpOnu ? window.AuraExpOnu.renderStepEditorHtml(st, app.state.settings) : ''}

            <!-- 2. Key press -->
            <div class="radio-row">
              <label class="radio-label"><input type="radio" name="st-type" value="KeyPress" ${st.type === 'KeyPress' ? 'checked' : ''} /> Клавиша (Key press):</label>
              <input id="st-key" class="key-capture-input" value="${esc(st.keyName || 'RETURN')}" placeholder="Нажмите клавишу..." readonly />
            </div>
            <div class="sub-row" style="justify-content:flex-end;flex-wrap:wrap;gap:4px;">
              ${['RETURN', 'TAB', 'ESC', 'CTRL+C', 'CTRL+Z', 'SPACE', 'UP', 'DOWN'].map(k =>
                `<button type="button" class="btn st-key-chip" data-k="${k}" style="height:22px;padding:0 7px;font-size:11px;">${k}</button>`
              ).join('')}
            </div>

            <!-- 3. Sleep -->
            <div class="radio-row">
              <label class="radio-label"><input type="radio" name="st-type" value="Sleep" ${st.type === 'Sleep' ? 'checked' : ''} /> Пауза (Sleep):</label>
              <div style="display:flex;align-items:center;gap:6px;">
                <input id="st-sleep" type="number" min="1" max="60000" class="input mono" style="flex:1;" value="${st.sleepMs || 60}" />
                <span style="color:var(--text-muted);">мс</span>
              </div>
            </div>

            <!-- 4. Wait for pattern -->
            <div class="radio-row">
              <label class="radio-label"><input type="radio" name="st-type" value="WaitForPattern" ${st.type === 'WaitForPattern' ? 'checked' : ''} /> Ожидание шаблона:</label>
              <input id="st-pattern" class="input mono" value="${esc(st.pattern || '')}" placeholder="Password: или # или (config)#" />
            </div>

            <!-- 5. Call another macro -->
            <div class="radio-row">
              <label class="radio-label"><input type="radio" name="st-type" value="CallMacro" ${st.type === 'CallMacro' ? 'checked' : ''} /> Вызвать макрос:</label>
              <select id="st-call">
                <option value="">-- выберите макрос --</option>
                ${otherMacros.map(m => `<option value="${esc(m.id)}" ${st.targetMacroId === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn" id="sm-cancel">✕ Отмена</button>
          <button class="btn btn-primary" id="sm-ok">✓ ОК</button>
        </div>
      `);

      const selectType = t => {
        const rad = document.querySelector(`input[name="st-type"][value="${t}"]`);
        if (rad) rad.checked = true;
      };

      const textEl = document.getElementById('st-text');
      const keyEl = document.getElementById('st-key');
      const sleepEl = document.getElementById('st-sleep');
      const patEl = document.getElementById('st-pattern');
      const callEl = document.getElementById('st-call');

      textEl.onfocus = () => selectType('Text');
      document.getElementById('st-char-delay').onfocus = () => selectType('Text');
      /* [EXPERIMENTAL_ONU_PORTS] */
      window.AuraExpOnu?.bindStepEditor(textEl, selectType);
      sleepEl.onfocus = () => selectType('Sleep');
      patEl.onfocus = () => selectType('WaitForPattern');
      callEl.onfocus = () => selectType('CallMacro');

      // Interactive key capture just like MobaXterm!
      keyEl.onfocus = () => selectType('KeyPress');
      keyEl.onkeydown = e => {
        e.preventDefault();
        e.stopPropagation();
        selectType('KeyPress');
        if (e.key === 'Control' || e.key === 'Shift' || e.key === 'Alt' || e.key === 'Meta') return;
        let name = '';
        if (e.ctrlKey && e.key.length === 1) {
          name = 'CTRL+' + e.key.toUpperCase();
        } else {
          const map = {
            Enter: 'RETURN', Tab: 'TAB', Escape: 'ESC', Backspace: 'BACKSPACE',
            ' ': 'SPACE', ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
            Delete: 'DELETE', Home: 'HOME', End: 'END', PageUp: 'PGUP', PageDown: 'PGDN'
          };
          name = map[e.key] || e.key.toUpperCase();
        }
        keyEl.value = name;
      };

      document.querySelectorAll('.st-key-chip').forEach(btn => {
        btn.onclick = () => {
          selectType('KeyPress');
          keyEl.value = btn.dataset.k;
        };
      });

      document.getElementById('sm-close').onclick = closeSubModal;
      document.getElementById('sm-cancel').onclick = closeSubModal;
      document.getElementById('sm-ok').onclick = () => {
        const type = document.querySelector('input[name="st-type"]:checked')?.value || 'Text';
        const result = {
          id: st.id || crypto.randomUUID(),
          type,
          text: textEl.value,
          keystrokeDelayMs: Math.max(0, parseInt(document.getElementById('st-char-delay').value, 10) || 0),
          keyName: keyEl.value.trim() || 'RETURN',
          sleepMs: Math.max(1, parseInt(sleepEl.value, 10) || 60),
          pattern: patEl.value,
          waitTimeoutMs: st.waitTimeoutMs || 15000,
          targetMacroId: callEl.value,
          ...(window.AuraExpOnu ? window.AuraExpOnu.readStepEditorValues(st) : {})
        };
        closeSubModal();
        onConfirm(result);
      };

      if (st.type === 'Text') setTimeout(() => textEl.focus(), 30);
    }

    renderSteps();

    document.getElementById('mac-edit-line').onclick = () => {
      if (selectedIdx < 0 || selectedIdx >= macro.steps.length) {
        app.toast('Сначала выберите строку или добавьте новую.', 'warning');
        return;
      }
      openStepEditor(macro.steps[selectedIdx], updated => {
        macro.steps[selectedIdx] = updated;
        renderSteps();
      });
    };

    document.getElementById('mac-ins-above').onclick = () => {
      openStepEditor(null, newStep => {
        const pos = selectedIdx >= 0 ? selectedIdx : 0;
        macro.steps.splice(pos, 0, newStep);
        selectedIdx = pos;
        renderSteps();
      });
    };

    document.getElementById('mac-ins-below').onclick = () => {
      openStepEditor(null, newStep => {
        const pos = selectedIdx >= 0 ? selectedIdx + 1 : macro.steps.length;
        macro.steps.splice(pos, 0, newStep);
        selectedIdx = pos;
        renderSteps();
      });
    };

    document.getElementById('mac-move-up').onclick = () => {
      if (selectedIdx > 0) {
        [macro.steps[selectedIdx - 1], macro.steps[selectedIdx]] = [macro.steps[selectedIdx], macro.steps[selectedIdx - 1]];
        selectedIdx--;
        renderSteps();
      }
    };

    document.getElementById('mac-move-down').onclick = () => {
      if (selectedIdx >= 0 && selectedIdx < macro.steps.length - 1) {
        [macro.steps[selectedIdx + 1], macro.steps[selectedIdx]] = [macro.steps[selectedIdx], macro.steps[selectedIdx + 1]];
        selectedIdx++;
        renderSteps();
      }
    };

    document.getElementById('mac-del-line').onclick = () => {
      if (selectedIdx >= 0 && selectedIdx < macro.steps.length) {
        macro.steps.splice(selectedIdx, 1);
        if (selectedIdx >= macro.steps.length) selectedIdx = macro.steps.length - 1;
        renderSteps();
      }
    };

    const repChk = document.getElementById('mac-repeat-enabled');
    const repFields = document.getElementById('mac-repeat-fields');
    const repBox = document.getElementById('mac-repeat-box');
    const snipChk = document.getElementById('mac-insert-only');
    const syncRepeatUi = () => {
      const isSnip = !!snipChk?.checked;
      if (repChk) {
        repChk.disabled = isSnip;
        if (isSnip) repChk.checked = false;
      }
      if (repBox) repBox.style.opacity = isSnip ? '0.45' : '1';
      if (repFields) repFields.style.display = (!isSnip && repChk?.checked) ? 'flex' : 'none';
    };
    if (repChk) repChk.onchange = syncRepeatUi;
    if (snipChk) snipChk.onchange = syncRepeatUi;
    document.querySelectorAll('.mac-rep-preset').forEach(btn => {
      btn.onclick = () => {
        const iEl = document.getElementById('mac-repeat-interval');
        const dEl = document.getElementById('mac-repeat-duration');
        if (iEl) iEl.value = btn.dataset.int || '10';
        if (dEl) dEl.value = btn.dataset.min ?? '3';
      };
    });

    const handleCancel = () => {
      if (isInlineMode && typeof inlineOpts.onCancel === 'function') inlineOpts.onCancel();
      else closeModal();
    };
    document.getElementById('m-close').onclick = handleCancel;
    document.getElementById('m-cancel').onclick = handleCancel;
    const aboutUpdBtn = document.getElementById('about-check-upd');
    if (aboutUpdBtn) aboutUpdBtn.onclick = () => window.AuraProTools?.checkForUpdates(app, false);
    document.getElementById('mac-save').onclick = async () => {
      if (isInlineMode) {
        inlineOpts.onSaveSteps(macro.steps);
        return;
      }
      const name = document.getElementById('mac-name').value.trim();
      if (!name) { app.toast('Введите имя макроса.', 'warning'); return; }
      macro.name = name;
      macro.folder = document.getElementById('mac-folder').value.trim() || 'Общие';
      macro.color = selectedColor || '';
      macro.description = document.getElementById('mac-desc').value.trim();
      macro.hotkey = document.getElementById('mac-hotkey').value;
      macro.clickMode = document.getElementById('mac-click-mode')?.value || '';
      macro.insertOnly = !!document.getElementById('mac-insert-only')?.checked;
      macro.requireConfirmation = !!document.getElementById('mac-require-confirm')?.checked;
      if (!macro.insertOnly && repChk?.checked) {
        const intSec = Math.max(1, parseInt(document.getElementById('mac-repeat-interval')?.value, 10) || 10);
        const durMin = Math.max(0, parseFloat(document.getElementById('mac-repeat-duration')?.value) || 0);
        macro.repeatIntervalSec = intSec;
        macro.repeatDurationSec = Math.round(durMin * 60);
      } else {
        macro.repeatIntervalSec = 0;
        macro.repeatDurationSec = 0;
      }
      if (!macro.profileId) {
        macro.profileId = app.getActiveProfileId ? app.getActiveProfileId() : 'default';
      }

      try {
        const res = await app.rpc('saveMacro', macro);
        app.applyState(res);
        closeModal();
        app.toast(`Макрос «${name}» сохранён`, 'success');
      } catch (e) {
        app.toast(e.message, 'error');
      }
    };
  }

  function openMacroTimerModal(app, macro, onStart) {
    let savedLast = { intSec: 10, durMin: 3 };
    try {
      const raw = JSON.parse(localStorage.getItem('auraterm_last_macro_timer') || 'null');
      if (raw && raw.intSec > 0) savedLast = raw;
    } catch {}

    const initInt = (macro.repeatIntervalSec || 0) > 0 ? macro.repeatIntervalSec : savedLast.intSec;
    const initMin = (macro.repeatIntervalSec || 0) > 0
      ? Math.round(((macro.repeatDurationSec || 0) / 60) * 100) / 100
      : savedLast.durMin;

    showModal(`
      <div class="modal-header">
        <div class="modal-title">⏱ Запуск по таймеру: ${esc(macro.name)}</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid" style="align-items:end;${isInlineMode ? 'display:none;' : ''}">
          <div class="form-field">
            <label>Интервал (сек)</label>
            <input id="mt-interval" type="number" min="1" max="86400" class="input mono" value="${initInt}" />
          </div>
          <div class="form-field">
            <label>Длительность (мин, 0 = ∞)</label>
            <input id="mt-duration" type="number" min="0" max="1440" step="0.5" class="input mono" value="${initMin}" />
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn mt-preset" data-int="5" data-min="1" style="height:26px;padding:0 9px;font-size:11.5px;">5с / 1 мин</button>
          <button type="button" class="btn mt-preset" data-int="10" data-min="3" style="height:26px;padding:0 9px;font-size:11.5px;">10с / 3 мин</button>
          <button type="button" class="btn mt-preset" data-int="30" data-min="10" style="height:26px;padding:0 9px;font-size:11.5px;">30с / 10 мин</button>
          <button type="button" class="btn mt-preset" data-int="60" data-min="0" style="height:26px;padding:0 9px;font-size:11.5px;">60с / Бесконечно</button>
        </div>
        <div id="mt-summary" style="font-size:12px;color:var(--text-muted);background:var(--surface2);border:1px solid var(--border);border-radius:8px;padding:9px 11px;line-height:1.45;"></div>
        <label class="checkbox-row" style="margin-top:2px;">
          <input type="checkbox" id="mt-save-default" />
          <span>Запомнить это расписание внутри макроса (для последующих запусков)</span>
        </label>
      </div>
      <div class="modal-footer">
        <button class="btn" id="m-cancel">Отмена</button>
        <button class="btn btn-primary" id="mt-start">▶ Запустить по таймеру</button>
      </div>
    `);

    const intEl = document.getElementById('mt-interval');
    const durEl = document.getElementById('mt-duration');
    const sumEl = document.getElementById('mt-summary');

    const updateSummary = () => {
      const iv = Math.max(1, parseInt(intEl.value, 10) || 1);
      const dm = Math.max(0, parseFloat(durEl.value) || 0);
      const durSec = Math.round(dm * 60);
      if (durSec <= 0) {
        sumEl.innerHTML = `Макрос запустится сразу и будет повторяться <b>каждые ${iv} сек</b> до нажатия <b>«Стоп»</b> в нижней панели.`;
      } else {
        const approx = Math.max(1, Math.floor(durSec / iv) + 1);
        sumEl.innerHTML = `Макрос запустится сразу и будет повторяться <b>каждые ${iv} сек</b> в течение <b>${dm} мин</b> (≈ <b>${approx}</b> запусков). Остановить можно в любой момент кнопкой <b>«Стоп»</b> внизу.`;
      }
    };

    intEl.oninput = updateSummary;
    durEl.oninput = updateSummary;
    document.querySelectorAll('.mt-preset').forEach(btn => {
      btn.onclick = () => {
        intEl.value = btn.dataset.int || '10';
        durEl.value = btn.dataset.min ?? '3';
        updateSummary();
      };
    });
    updateSummary();

    const submit = () => {
      const iv = Math.max(1, parseInt(intEl.value, 10) || 10);
      const dm = Math.max(0, parseFloat(durEl.value) || 0);
      const durSec = Math.round(dm * 60);
      const saveDef = !!document.getElementById('mt-save-default')?.checked;
      try { localStorage.setItem('auraterm_last_macro_timer', JSON.stringify({ intSec: iv, durMin: dm })); } catch {}
      closeModal();
      if (onStart) onStart(iv, durSec, saveDef);
    };

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    const aboutUpdBtn = document.getElementById('about-check-upd');
    if (aboutUpdBtn) aboutUpdBtn.onclick = () => window.AuraProTools?.checkForUpdates(app, false);
    document.getElementById('mt-start').onclick = submit;
    intEl.onkeydown = e => { if (e.key === 'Enter') submit(); };
    durEl.onkeydown = e => { if (e.key === 'Enter') submit(); };
    setTimeout(() => { intEl.focus(); intEl.select(); }, 30);
  }

  // ==================== 5. MASTER PASSWORD MODAL ====================
  function openMasterPasswordModal(app) {
    const enabled = app.state.settings.masterPasswordEnabled;
    showModal(`
      <div class="modal-header">
        <div class="modal-title">🔒 Портативный мастер-пароль (AES-256)</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <p style="font-size:12.5px;color:var(--text-muted);line-height:1.5;">
          Все пароли закладок и правил подсетей всегда шифруются портативно (AES-256-GCM) в папке <code>data/</code>, чтобы вы могли переносить программу между компьютерами.<br><br>
          ${enabled
            ? '<b>Статус:</b> Мастер-пароль <span style="color:var(--success);">включён</span>. При запуске программы требуется его ввод.'
            : '<b>Статус:</b> Мастер-пароль отключён (ключ хранится в <code>data/.vault.key</code> для мгновенного входа). Вы можете задать мастер-пароль для дополнительной защиты на флешке.'}
        </p>
        ${!enabled ? `
          <div class="form-field">
            <label>Новый мастер-пароль</label>
            <input id="mp-pass1" type="password" class="input" placeholder="Минимум 4 символа" />
          </div>
          <div class="form-field">
            <label>Повторите мастер-пароль</label>
            <input id="mp-pass2" type="password" class="input" placeholder="Повторите пароль" />
          </div>
        ` : ''}
      </div>
      <div class="modal-footer">
        <button class="btn" id="m-cancel">Закрыть</button>
        ${enabled
          ? '<button class="btn btn-danger" id="mp-disable">Отключить мастер-пароль</button>'
          : '<button class="btn btn-primary" id="mp-enable">Установить мастер-пароль</button>'}
      </div>
    `);

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    const aboutUpdBtn = document.getElementById('about-check-upd');
    if (aboutUpdBtn) aboutUpdBtn.onclick = () => window.AuraProTools?.checkForUpdates(app, false);

    const enableBtn = document.getElementById('mp-enable');
    if (enableBtn) {
      enableBtn.onclick = async () => {
        const p1 = document.getElementById('mp-pass1').value;
        const p2 = document.getElementById('mp-pass2').value;
        if (p1.length < 4) { app.toast('Пароль должен быть не короче 4 символов.', 'warning'); return; }
        if (p1 !== p2) { app.toast('Пароли не совпадают.', 'error'); return; }
        try {
          const res = await app.rpc('enableMasterPassword', { password: p1 });
          app.applyState(res);
          closeModal();
          app.toast('Мастер-пароль установлен, пароли перешифрованы.', 'success');
        } catch (e) { app.toast(e.message, 'error'); }
      };
    }

    const disableBtn = document.getElementById('mp-disable');
    if (disableBtn) {
      disableBtn.onclick = async () => {
        try {
          const res = await app.rpc('disableMasterPassword', {});
          app.applyState(res);
          closeModal();
          app.toast('Мастер-пароль отключён (портативный ключ восстановлен).', 'success');
        } catch (e) { app.toast(e.message, 'error'); }
      };
    }
  }

  // ==================== 6. CHMOD / PERMISSIONS MODAL ====================
  function openChmodModal(app, sessionId, entry, onDone) {
    // Parse existing perms like "drwxr-xr-x" -> 755
    const p = entry.permissions || '-rw-r--r--';
    const bit = idx => p.length > idx && p[idx] !== '-';
    let bits = {
      ur: bit(1), uw: bit(2), ux: bit(3),
      gr: bit(4), gw: bit(5), gx: bit(6),
      or: bit(7), ow: bit(8), ox: bit(9)
    };

    const calcOctal = () => {
      const d1 = (bits.ur ? 4 : 0) + (bits.uw ? 2 : 0) + (bits.ux ? 1 : 0);
      const d2 = (bits.gr ? 4 : 0) + (bits.gw ? 2 : 0) + (bits.gx ? 1 : 0);
      const d3 = (bits.or ? 4 : 0) + (bits.ow ? 2 : 0) + (bits.ox ? 1 : 0);
      return `${d1}${d2}${d3}`;
    };

    const calcSymbolic = () =>
      (bits.ur ? 'r' : '-') + (bits.uw ? 'w' : '-') + (bits.ux ? 'x' : '-') +
      (bits.gr ? 'r' : '-') + (bits.gw ? 'w' : '-') + (bits.gx ? 'x' : '-') +
      (bits.or ? 'r' : '-') + (bits.ow ? 'w' : '-') + (bits.ox ? 'x' : '-');

    showModal(`
      <div class="modal-header">
        <div class="modal-title">🔒 Права доступа для «${esc(entry.name)}»</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <div style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-muted);word-break:break-all;">
          ${esc(entry.fullPath)}
        </div>
        <div class="form-field">
          <label>Символьные права (rwx)</label>
          <input id="ch-sym" class="input mono" maxlength="9" value="${calcSymbolic()}" style="font-size:14px;font-weight:700;letter-spacing:0.08em;" />
        </div>
        <div class="chmod-grid">
          <div></div>
          <div style="font-size:11.5px;color:var(--text-muted);font-weight:600;">Чтение (R)</div>
          <div style="font-size:11.5px;color:var(--text-muted);font-weight:600;">Запись (W)</div>
          <div style="font-size:11.5px;color:var(--text-muted);font-weight:600;">Выполн. (X)</div>

          <div class="chmod-row-label">Владелец</div>
          <input type="checkbox" id="ch-ur" ${bits.ur ? 'checked' : ''} />
          <input type="checkbox" id="ch-uw" ${bits.uw ? 'checked' : ''} />
          <input type="checkbox" id="ch-ux" ${bits.ux ? 'checked' : ''} />

          <div class="chmod-row-label">Группа</div>
          <input type="checkbox" id="ch-gr" ${bits.gr ? 'checked' : ''} />
          <input type="checkbox" id="ch-gw" ${bits.gw ? 'checked' : ''} />
          <input type="checkbox" id="ch-gx" ${bits.gx ? 'checked' : ''} />

          <div class="chmod-row-label">Остальные</div>
          <input type="checkbox" id="ch-or" ${bits.or ? 'checked' : ''} />
          <input type="checkbox" id="ch-ow" ${bits.ow ? 'checked' : ''} />
          <input type="checkbox" id="ch-ox" ${bits.ox ? 'checked' : ''} />
        </div>

        <div class="form-grid" style="align-items:center;">
          <div class="form-field">
            <label>Числовой код (octal)</label>
            <input id="ch-octal" class="input mono" maxlength="4" value="${calcOctal()}" style="font-size:15px;font-weight:700;text-align:center;" />
          </div>
          <div class="form-field">
            <label>Быстрые пресеты</label>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              ${['644', '755', '600', '777'].map(v => `<button type="button" class="btn ch-preset" data-v="${v}" style="height:28px;padding:0 8px;">${v}</button>`).join('')}
            </div>
          </div>
        </div>

        ${entry.isDirectory ? `
          <label class="checkbox-row">
            <input type="checkbox" id="ch-recursive" />
            Применить рекурсивно ко всем вложенным файлам и папкам (<code>chmod -R</code>)
          </label>
        ` : ''}
      </div>
      <div class="modal-footer">
        <button class="btn" id="m-cancel">Отмена</button>
        <button class="btn btn-primary" id="ch-apply">✓ Применить права</button>
      </div>
    `);

    const octalEl = document.getElementById('ch-octal');
    const symEl = document.getElementById('ch-sym');
    const keys = ['ur', 'uw', 'ux', 'gr', 'gw', 'gx', 'or', 'ow', 'ox'];

    const syncFromChecks = () => {
      keys.forEach(k => { bits[k] = document.getElementById('ch-' + k).checked; });
      octalEl.value = calcOctal();
      symEl.value = calcSymbolic();
    };

    const syncFromOctal = val => {
      const clean = val.replace(/[^0-7]/g, '').slice(-3);
      if (clean.length !== 3) return;
      const d = [parseInt(clean[0], 8), parseInt(clean[1], 8), parseInt(clean[2], 8)];
      bits = {
        ur: !!(d[0] & 4), uw: !!(d[0] & 2), ux: !!(d[0] & 1),
        gr: !!(d[1] & 4), gw: !!(d[1] & 2), gx: !!(d[1] & 1),
        or: !!(d[2] & 4), ow: !!(d[2] & 2), ox: !!(d[2] & 1)
      };
      keys.forEach(k => { document.getElementById('ch-' + k).checked = bits[k]; });
      symEl.value = calcSymbolic();
    };

    const syncFromSym = val => {
      if (val.length !== 9) return;
      bits = {
        ur: val[0] === 'r', uw: val[1] === 'w', ux: val[2] === 'x',
        gr: val[3] === 'r', gw: val[4] === 'w', gx: val[5] === 'x',
        or: val[6] === 'r', ow: val[7] === 'w', ox: val[8] === 'x'
      };
      keys.forEach(k => { document.getElementById('ch-' + k).checked = bits[k]; });
      octalEl.value = calcOctal();
    };

    keys.forEach(k => { document.getElementById('ch-' + k).onchange = syncFromChecks; });
    octalEl.oninput = () => syncFromOctal(octalEl.value);
    symEl.oninput = () => syncFromSym(symEl.value);
    document.querySelectorAll('.ch-preset').forEach(btn => {
      btn.onclick = () => { octalEl.value = btn.dataset.v; syncFromOctal(btn.dataset.v); };
    });

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    const aboutUpdBtn = document.getElementById('about-check-upd');
    if (aboutUpdBtn) aboutUpdBtn.onclick = () => window.AuraProTools?.checkForUpdates(app, false);
    document.getElementById('ch-apply').onclick = async () => {
      const mode = octalEl.value.trim();
      const rec = !!document.getElementById('ch-recursive')?.checked;
      try {
        await app.rpc('sftpChmod', { sessionId, remotePath: entry.fullPath, mode, recursive: rec });
        closeModal();
        app.toast(`Права ${mode} применены к ${entry.name}`, 'success');
        if (onDone) onDone();
      } catch (e) {
        app.toast(e.message, 'error');
      }
    };
  }

  // ==================== 7. REMOTE FILE TEXT EDITOR MODAL ====================
  function detectEditorSyntax(remotePath) {
    const base = String(remotePath || '').split(/[\\/]/).pop().toLowerCase();
    const ext = base.includes('.') ? base.split('.').pop() : '';
    if (['sh', 'bash', 'zsh', 'ksh'].includes(ext) || ['bashrc', '.bashrc', '.zshrc', '.profile', 'profile'].includes(base)) return 'shell';
    if (['yml', 'yaml'].includes(ext)) return 'yaml';
    if (['json', 'jsonc'].includes(ext)) return 'json';
    if (['ini', 'conf', 'cfg', 'env', 'service', 'timer', 'socket', 'cnf', 'toml', 'properties'].includes(ext)
      || ['nginx.conf', 'sshd_config', 'hosts', 'fstab', 'crontab', '.env', 'haproxy.cfg'].includes(base)) return 'conf';
    if (['ios', 'cisco', 'rsc'].includes(ext) || base.includes('running-config') || base.includes('startup-config')) return 'cisco';
    if (['log', 'out', 'err'].includes(ext)) return 'log';
    if (ext === 'py') return 'python';
    if (ext === 'sql') return 'sql';
    if (['xml', 'html', 'htm', 'svg'].includes(ext)) return 'xml';
    if (['js', 'mjs', 'ts', 'css'].includes(ext)) return 'js';
    return 'plain';
  }

  function highlightEditorCode(raw, lang) {
    if (!raw) return '\n';
    const safe = esc(raw);
    if (!lang || lang === 'plain') return safe + '\n';

    const applyTokens = (line, rules) => {
      // Protect spans with Private-Use Unicode chars (never matched by \w, \d, or syntax rules)
      const slots = [];
      let out = line;
      for (const [rx, cls] of rules) {
        out = out.replace(rx, m => {
          if (slots.length >= 6000) return m;
          const id = String.fromCharCode(0xE000 + slots.length);
          slots.push(`<span class="${cls}">${m}</span>`);
          return id;
        });
      }
      return out.replace(/[\uE000-\uF8FF]/g, ch => slots[ch.charCodeAt(0) - 0xE000] || '');
    };

    const lines = safe.split('\n');
    const rendered = lines.map(line => {
      if (lang === 'json') {
        return applyTokens(line, [
          [/&quot;(?:\\.|[^&]|&(?!quot;))*&quot;(?=\s*:)/g, 're-tok-key'],
          [/&quot;(?:\\.|[^&]|&(?!quot;))*&quot;/g, 're-tok-str'],
          [/\b(true|false|null)\b/g, 're-tok-kw'],
          [/-?\b\d+(?:\.\d+)?\b/g, 're-tok-num']
        ]);
      }
      if (lang === 'yaml') {
        return applyTokens(line, [
          [/(^|\s)#.*$/g, 're-tok-cm'],
          [/^\s*[\w.\-/]+(?=\s*:)/g, 're-tok-key'],
          [/&quot;.*?&quot;|&#39;.*?&#39;|'.*?'/g, 're-tok-str'],
          [/\b(true|false|yes|no|null|on|off)\b/gi, 're-tok-kw'],
          [/\b\d+(?:\.\d+)*\b/g, 're-tok-num']
        ]);
      }
      if (lang === 'conf') {
        return applyTokens(line, [
          [/^\s*(#|;|\/\/).*$/g, 're-tok-cm'],
          [/^\s*\[[^\]]+\]/g, 're-tok-kw'],
          [/^\s*[\w.\-]+(?=\s*[=:]|\s+\S)/g, 're-tok-key'],
          [/&quot;.*?&quot;|'.*?'/g, 're-tok-str'],
          [/\b(on|off|yes|no|true|false|allow|deny|listen|server|location|proxy_pass|include)\b/gi, 're-tok-kw'],
          [/\b\d{1,3}(?:\.\d{1,3}){3}(?:\/\d{1,2})?\b|\b\d+\b/g, 're-tok-num']
        ]);
      }
      if (lang === 'shell') {
        return applyTokens(line, [
          [/(^|\s)#.*$/g, 're-tok-cm'],
          [/&quot;.*?&quot;|'.*?'/g, 're-tok-str'],
          [/\$[A-Za-z_]\w*|\$\{[^}]+\}/g, 're-tok-key'],
          [/\b(if|then|else|elif|fi|for|in|do|done|while|case|esac|function|return|exit|export|local|echo|sudo|cd|grep|awk|sed|curl|systemctl|docker)\b/g, 're-tok-kw'],
          [/\b\d+\b/g, 're-tok-num']
        ]);
      }
      if (lang === 'cisco') {
        return applyTokens(line, [
          [/^\s*!.*$/g, 're-tok-cm'],
          [/\b(interface|vlan|ip|route|router|bgp|ospf|access-list|permit|deny|shutdown|no|switchport|trunk|hostname|enable|line|vty|crypto|aaa|snmp-server|description)\b/gi, 're-tok-kw'],
          [/\b\d{1,3}(?:\.\d{1,3}){3}(?:\/\d{1,2})?\b|\b(?:Gi|Fa|Te|Eth|Po|Vlan|Lo)\S*\b/g, 're-tok-num']
        ]);
      }
      if (lang === 'log') {
        return applyTokens(line, [
          [/\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?\b|\[\d{2}:\d{2}:\d{2}(?:\.\d+)?\]/g, 're-tok-ok'],
          [/\b(ERROR|ERR|FATAL|CRITICAL|FAIL|FAILED|EXCEPTION|DENIED|DOWN|PANIC)\b/gi, 're-tok-err'],
          [/\b(WARN|WARNING|TIMEOUT|RETRY)\b/gi, 're-tok-kw'],
          [/\b(OK|INFO|SUCCESS|UP|CONNECTED|STARTED|READY)\b/gi, 're-tok-ok'],
          [/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, 're-tok-num']
        ]);
      }
      if (lang === 'python') {
        return applyTokens(line, [
          [/(^|\s)#.*$/g, 're-tok-cm'],
          [/&quot;.*?&quot;|'.*?'/g, 're-tok-str'],
          [/\b(def|class|import|from|as|if|elif|else|for|while|in|try|except|finally|with|return|yield|async|await|True|False|None|and|or|not|pass|break|continue)\b/g, 're-tok-kw'],
          [/\b\d+(?:\.\d+)?\b/g, 're-tok-num']
        ]);
      }
      if (lang === 'sql') {
        return applyTokens(line, [
          [/--.*$/g, 're-tok-cm'],
          [/'.*?'/g, 're-tok-str'],
          [/\b(SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|DROP|ALTER|JOIN|LEFT|RIGHT|INNER|ON|GROUP|BY|ORDER|LIMIT|AS|AND|OR|NOT|NULL|DISTINCT|INDEX)\b/gi, 're-tok-kw'],
          [/\b\d+(?:\.\d+)?\b/g, 're-tok-num']
        ]);
      }
      if (lang === 'xml') {
        return applyTokens(line, [
          [/&lt;!--.*?--&gt;/g, 're-tok-cm'],
          [/&lt;\/?[\w:-]+|\/?&gt;/g, 're-tok-kw'],
          [/&quot;.*?&quot;/g, 're-tok-str'],
          [/\b[\w:-]+(?==)/g, 're-tok-key']
        ]);
      }
      if (lang === 'js') {
        return applyTokens(line, [
          [/\/\/.*$/g, 're-tok-cm'],
          [/&quot;.*?&quot;|'.*?'|`.*?`/g, 're-tok-str'],
          [/\b(const|let|var|function|return|if|else|for|while|switch|case|break|async|await|try|catch|class|new|import|export|default|true|false|null|undefined)\b/g, 're-tok-kw'],
          [/\b\d+(?:\.\d+)?\b/g, 're-tok-num']
        ]);
      }
      return line;
    });
    return rendered.join('\n') + '\n';
  }

  function openRemoteEditorModal(app, sessionId, remotePath, initialContent, onSaved) {
    const rawStr = String(initialContent ?? '');
    let eolMode = rawStr.includes('\r\n') ? 'CRLF' : 'LF';
    let savedText = rawStr.replace(/\r\n/g, '\n');
    let curSyntax = rawStr.length > 130000 ? 'plain' : detectEditorSyntax(remotePath);
    let wrapOn = false;
    let isFullscreen = false;
    let findVisible = false;
    let lastMatches = [];
    let matchCursor = -1;

    showModal(`
      <div class="modal-header">
        <div class="modal-title" id="re-title">✎ Редактирование файла</div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button class="mini-btn" id="re-fs-btn" title="Во весь экран">⛶</button>
          <button class="mini-btn" id="m-close" title="Закрыть">✕</button>
        </div>
      </div>
      <div class="modal-body" style="gap:8px;">
        <div class="re-toolbar">
          <div class="re-path" id="re-path-lbl" title="${esc(remotePath)}">${esc(remotePath)}</div>
          <select id="re-syntax" style="height:26px;font-size:11.5px;padding:0 6px;" title="Подсветка синтаксиса">
            <option value="plain" ${curSyntax === 'plain' ? 'selected' : ''}>Plain</option>
            <option value="shell" ${curSyntax === 'shell' ? 'selected' : ''}>Bash / Shell</option>
            <option value="yaml" ${curSyntax === 'yaml' ? 'selected' : ''}>YAML</option>
            <option value="json" ${curSyntax === 'json' ? 'selected' : ''}>JSON</option>
            <option value="conf" ${curSyntax === 'conf' ? 'selected' : ''}>INI / Conf / Nginx</option>
            <option value="cisco" ${curSyntax === 'cisco' ? 'selected' : ''}>Cisco / Network</option>
            <option value="log" ${curSyntax === 'log' ? 'selected' : ''}>Log</option>
            <option value="python" ${curSyntax === 'python' ? 'selected' : ''}>Python</option>
            <option value="sql" ${curSyntax === 'sql' ? 'selected' : ''}>SQL</option>
            <option value="xml" ${curSyntax === 'xml' ? 'selected' : ''}>XML / HTML</option>
            <option value="js" ${curSyntax === 'js' ? 'selected' : ''}>JS / CSS</option>
          </select>
          <button type="button" class="btn" id="re-find-toggle" style="height:26px;font-size:11.5px;padding:0 8px;" title="Поиск и замена (Ctrl+F)">🔍 Поиск</button>
          <button type="button" class="btn" id="re-wrap-toggle" style="height:26px;font-size:11.5px;padding:0 8px;" title="Перенос длинных строк">↩ Перенос</button>
        </div>

        <div class="re-findbar" id="re-findbar" style="display:none;">
          <input id="re-find-q" class="input mono" style="flex:1;min-width:130px;height:26px;font-size:12px;" placeholder="Найти…" />
          <input id="re-rep-q" class="input mono" style="flex:1;min-width:120px;height:26px;font-size:12px;" placeholder="Заменить на…" />
          <label class="checkbox-row" style="font-size:11.5px;" title="Учитывать регистр"><input type="checkbox" id="re-find-case" /> Aa</label>
          <span id="re-find-count" style="font-size:11px;color:var(--text-muted);min-width:44px;text-align:center;"></span>
          <button type="button" class="btn" id="re-find-prev" style="height:26px;padding:0 7px;font-size:11.5px;" title="Предыдущее">↑</button>
          <button type="button" class="btn" id="re-find-next" style="height:26px;padding:0 7px;font-size:11.5px;" title="Следующее">↓</button>
          <button type="button" class="btn" id="re-rep-one" style="height:26px;padding:0 8px;font-size:11.5px;">Заменить</button>
          <button type="button" class="btn" id="re-rep-all" style="height:26px;padding:0 8px;font-size:11.5px;">Все</button>
          <button type="button" class="mini-btn" id="re-find-close">✕</button>
        </div>

        <div class="re-shell ${curSyntax === 'plain' ? 'plain-fast' : ''}" id="re-shell">
          <div class="re-gutter" id="re-gutter">1</div>
          <div class="re-stage">
            <pre class="re-highlight" id="re-highlight" aria-hidden="true"></pre>
            <textarea id="re-content" class="re-input" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off"></textarea>
          </div>
        </div>

        <div class="re-statusbar">
          <span id="re-cursor-info">Стр: 1 | Кол: 1</span>
          <div style="display:flex;align-items:center;gap:8px;">
            <span id="re-size-info"></span>
            <button type="button" class="re-eol-btn" id="re-eol-btn" title="Переключить формат переносов строк (LF для Linux / CRLF для Windows)">${eolMode === 'CRLF' ? 'CRLF (Win)' : 'LF (Unix)'}</button>
            <span>UTF-8</span>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" id="m-cancel" style="margin-right:auto;">Закрыть</button>
        <button class="btn" id="re-save-stay" title="Сохранить без закрытия (Ctrl+S)">💾 Сохранить (Ctrl+S)</button>
        <button class="btn btn-primary" id="re-save">💾 Сохранить и закрыть</button>
      </div>
    `, { width: '860px' });

    const ta = document.getElementById('re-content');
    const pre = document.getElementById('re-highlight');
    const gutter = document.getElementById('re-gutter');
    const shell = document.getElementById('re-shell');
    const pathLbl = document.getElementById('re-path-lbl');
    const eolBtn = document.getElementById('re-eol-btn');
    const modalBox = document.querySelector('#modal-backdrop .modal');
    ta.value = savedText;

    const isDirty = () => ta.value !== savedText;

    function updateDirtyUi() {
      pathLbl.innerHTML = (isDirty() ? '<span class="re-dirty-dot" title="Есть несохранённые изменения"></span>' : '') + esc(remotePath);
    }

    function updateGutterAndHighlight() {
      const val = ta.value;
      const lineCount = val.split('\n').length;
      const nums = [];
      for (let i = 1; i <= lineCount; i++) nums.push(i);
      gutter.textContent = nums.join('\n');
      const usePlainFast = curSyntax === 'plain' || val.length > 140000;
      shell.classList.toggle('plain-fast', usePlainFast);
      if (!usePlainFast) {
        pre.innerHTML = highlightEditorCode(val, curSyntax);
      }
      document.getElementById('re-size-info').textContent = `Строк: ${lineCount} | Симв: ${val.length}`;
      updateDirtyUi();
      syncScroll();
    }

    function updateCursorStatus() {
      const pos = ta.selectionStart || 0;
      const before = ta.value.slice(0, pos);
      const lines = before.split('\n');
      const row = lines.length;
      const col = lines[lines.length - 1].length + 1;
      document.getElementById('re-cursor-info').textContent = `Стр: ${row} | Кол: ${col}`;
    }

    function syncScroll() {
      pre.scrollTop = ta.scrollTop;
      pre.scrollLeft = ta.scrollLeft;
      gutter.scrollTop = ta.scrollTop;
    }

    ta.addEventListener('scroll', syncScroll);
    ta.addEventListener('input', () => { updateGutterAndHighlight(); updateCursorStatus(); if (findVisible) recomputeMatches(false); });
    ta.addEventListener('click', updateCursorStatus);
    ta.addEventListener('keyup', updateCursorStatus);

    ta.addEventListener('keydown', e => {
      if (e.key === 'Tab' && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        const s = ta.selectionStart, end = ta.selectionEnd;
        ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(end);
        ta.selectionStart = ta.selectionEnd = s + 2;
        updateGutterAndHighlight();
        updateCursorStatus();
      } else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') {
        e.preventDefault();
        doSave(false);
      } else if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyF' || e.code === 'KeyH')) {
        e.preventDefault();
        toggleFindBar(true);
      }
    });

    function toggleFindBar(show) {
      findVisible = show !== undefined ? show : !findVisible;
      const fb = document.getElementById('re-findbar');
      if (fb) fb.style.display = findVisible ? 'flex' : 'none';
      if (findVisible) {
        const qEl = document.getElementById('re-find-q');
        const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
        if (sel && !sel.includes('\n') && sel.length < 80) qEl.value = sel;
        qEl.focus();
        qEl.select();
        recomputeMatches(false);
      } else {
        ta.focus();
      }
    }

    function recomputeMatches(jumpFirst = false) {
      const q = document.getElementById('re-find-q').value;
      const cs = !!document.getElementById('re-find-case').checked;
      lastMatches = [];
      matchCursor = -1;
      if (q) {
        const hay = cs ? ta.value : ta.value.toLowerCase();
        const needle = cs ? q : q.toLowerCase();
        let idx = 0;
        while ((idx = hay.indexOf(needle, idx)) !== -1) {
          lastMatches.push([idx, idx + needle.length]);
          idx += Math.max(1, needle.length);
          if (lastMatches.length >= 2000) break;
        }
      }
      document.getElementById('re-find-count').textContent = q ? (lastMatches.length ? `0/${lastMatches.length}` : '0') : '';
      if (jumpFirst && lastMatches.length) jumpMatch(1);
    }

    function jumpMatch(dir) {
      if (!lastMatches.length) return;
      matchCursor = (matchCursor + dir + lastMatches.length) % lastMatches.length;
      const [s, e] = lastMatches[matchCursor];
      ta.focus();
      ta.setSelectionRange(s, e);
      // Scroll line into view cleanly
      const lineIdx = ta.value.slice(0, s).split('\n').length - 1;
      ta.scrollTop = Math.max(0, lineIdx * 20 - ta.clientHeight / 3);
      syncScroll();
      updateCursorStatus();
      document.getElementById('re-find-count').textContent = `${matchCursor + 1}/${lastMatches.length}`;
    }

    document.getElementById('re-find-toggle').onclick = () => toggleFindBar();
    document.getElementById('re-find-close').onclick = () => toggleFindBar(false);
    document.getElementById('re-find-q').oninput = () => recomputeMatches(false);
    document.getElementById('re-find-case').onchange = () => recomputeMatches(false);
    document.getElementById('re-find-q').onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); jumpMatch(e.shiftKey ? -1 : 1); }
      else if (e.key === 'Escape') { e.preventDefault(); toggleFindBar(false); }
    };
    document.getElementById('re-find-next').onclick = () => jumpMatch(1);
    document.getElementById('re-find-prev').onclick = () => jumpMatch(-1);
    document.getElementById('re-rep-one').onclick = () => {
      const q = document.getElementById('re-find-q').value;
      if (!q) return;
      if (!lastMatches.length) recomputeMatches(false);
      if (!lastMatches.length) return;
      if (matchCursor < 0) matchCursor = 0;
      const [s, e] = lastMatches[matchCursor];
      const rep = document.getElementById('re-rep-q').value;
      ta.value = ta.value.slice(0, s) + rep + ta.value.slice(e);
      updateGutterAndHighlight();
      recomputeMatches(false);
      if (lastMatches.length) jumpMatch(0);
    };
    document.getElementById('re-rep-all').onclick = () => {
      const q = document.getElementById('re-find-q').value;
      if (!q) return;
      const rep = document.getElementById('re-rep-q').value;
      const cs = !!document.getElementById('re-find-case').checked;
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), cs ? 'g' : 'gi');
      let count = 0;
      ta.value = ta.value.replace(rx, () => { count++; return rep; });
      updateGutterAndHighlight();
      recomputeMatches(false);
      app.toast(`Заменено совпадений: ${count}`, 'info');
    };

    document.getElementById('re-syntax').onchange = e => {
      curSyntax = e.target.value;
      updateGutterAndHighlight();
    };
    document.getElementById('re-wrap-toggle').onclick = e => {
      wrapOn = !wrapOn;
      shell.classList.toggle('wrap', wrapOn);
      e.currentTarget.classList.toggle('active', wrapOn);
    };
    eolBtn.onclick = () => {
      eolMode = eolMode === 'LF' ? 'CRLF' : 'LF';
      eolBtn.textContent = eolMode === 'CRLF' ? 'CRLF (Win)' : 'LF (Unix)';
      app.toast(`Формат переносов строк: ${eolMode === 'LF' ? 'LF (Unix / Linux)' : 'CRLF (Windows)'}`, 'info');
    };
    document.getElementById('re-fs-btn').onclick = () => {
      isFullscreen = !isFullscreen;
      if (modalBox) modalBox.classList.toggle('re-fullscreen', isFullscreen);
    };

    async function doSave(shouldClose) {
      try {
        const normalized = ta.value.replace(/\r\n/g, '\n');
        const outContent = eolMode === 'CRLF' ? normalized.replace(/\n/g, '\r\n') : normalized;
        await app.rpc('sftpWriteText', { sessionId, remotePath, content: outContent });
        savedText = normalized;
        updateDirtyUi();
        app.toast(`✓ Файл сохранён (${eolMode}): ${remotePath}`, 'success');
        if (onSaved) onSaved();
        if (shouldClose) closeModal();
      } catch (e) {
        app.toast(e.message, 'error');
      }
    }

    function tryClose() {
      if (!isDirty()) { closeModal(); return; }
      showSubModal(`
        <div class="modal-header">
          <div class="modal-title">Несохранённые изменения</div>
          <button class="mini-btn" id="sm-close">✕</button>
        </div>
        <div class="modal-body" style="font-size:13px;">
          Файл <code>${esc(remotePath)}</code> был изменён. Сохранить изменения перед закрытием?
        </div>
        <div class="modal-footer">
          <button class="btn" id="sm-discard">Закрыть без сохранения</button>
          <button class="btn" id="sm-cancel">Отмена</button>
          <button class="btn btn-primary" id="sm-save">💾 Сохранить</button>
        </div>
      `);
      document.getElementById('sm-close').onclick = closeSubModal;
      document.getElementById('sm-cancel').onclick = closeSubModal;
      document.getElementById('sm-discard').onclick = () => { closeSubModal(); closeModal(); };
      document.getElementById('sm-save').onclick = () => { closeSubModal(); doSave(true); };
    }

    document.getElementById('m-close').onclick = tryClose;
    document.getElementById('m-cancel').onclick = tryClose;
    document.getElementById('re-save-stay').onclick = () => doSave(false);
    document.getElementById('re-save').onclick = () => doSave(true);

    updateGutterAndHighlight();
    updateCursorStatus();
    setTimeout(() => ta.focus(), 30);
  }

  // ==================== 8. SIMPLE INPUT PROMPT MODAL ====================
  function openTextPromptModal(title, label, defaultValue, onConfirm) {
    showModal(`
      <div class="modal-header">
        <div class="modal-title">${esc(title)}</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-field">
          <label>${esc(label)}</label>
          <input id="tp-input" class="input mono" value="${esc(defaultValue || '')}" />
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" id="m-cancel">Отмена</button>
        <button class="btn btn-primary" id="tp-ok">✓ ОК</button>
      </div>
    `);

    const inp = document.getElementById('tp-input');
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    const aboutUpdBtn = document.getElementById('about-check-upd');
    if (aboutUpdBtn) aboutUpdBtn.onclick = () => window.AuraProTools?.checkForUpdates(app, false);
    const submit = () => {
      const val = inp.value.trim();
      if (!val) return;
      closeModal();
      onConfirm(val);
    };
    document.getElementById('tp-ok').onclick = submit;
    inp.onkeydown = e => { if (e.key === 'Enter') submit(); };
  }

  // ==================== 8b. DELETE CONFIRMATION MODAL ====================
  function openConfirmModal(title, message, confirmLabel, onConfirm) {
    showModal(`
      <div class="modal-header">
        <div class="modal-title">${esc(title)}</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <div style="font-size:0.94rem;color:var(--text);line-height:1.5;">${esc(message)}</div>
        <div style="font-size:0.82rem;color:var(--text-muted);">Это действие нельзя отменить.</div>
      </div>
      <div class="modal-footer">
        <button class="btn" id="m-cancel">Отмена</button>
        <button class="btn btn-danger" id="cf-ok">${esc(confirmLabel || '🗑 Удалить')}</button>
      </div>
    `);

    const cancelBtn = document.getElementById('m-cancel');
    setTimeout(() => cancelBtn?.focus(), 30);
    document.getElementById('m-close').onclick = closeModal;
    cancelBtn.onclick = closeModal;
    document.getElementById('cf-ok').onclick = () => {
      closeModal();
      if (onConfirm) onConfirm();
    };
  }

  // ==================== 9. ABOUT MODAL (О ПРОГРАММЕ) ====================
  function openAboutModal(app) {
    showModal(`
      <div class="modal-header">
        <div class="modal-title">О программе</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body" style="text-align:center;padding:24px 22px;gap:14px;">
        <div class="brand-logo" style="width:56px;height:56px;border-radius:16px;font-size:24px;margin:0 auto;">&gt;_</div>
        <div>
          <h2 style="font-size:20px;font-weight:700;letter-spacing:-0.02em;">AuraTerm</h2>
          <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">Версия ${esc(app.state.appVersion || '2.3.0')} • Портативный сетевой терминал и SFTP-клиент</div>
          <div style="margin-top:8px;">
            <button class="btn" id="about-check-upd" style="height:26px;font-size:11.5px;padding:0 12px;">🔄 Проверить обновления</button>
          </div>
        </div>
        <div style="background:var(--surface2);border:1px solid var(--border);border-radius:12px;padding:14px 16px;text-align:left;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="color:var(--text-muted);font-size:12px;">Разработчик</span>
            <span style="font-weight:600;font-size:13.5px;">Adam Dudarov</span>
          </div>
          <div style="height:1px;background:var(--border);"></div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <span style="color:var(--text-muted);font-size:12px;">Email</span>
            <div style="display:flex;align-items:center;gap:6px;">
              <a href="mailto:adam.dudarov@icloud.com" style="color:var(--accent);text-decoration:none;font-family:var(--font-mono);font-size:12.5px;">adam.dudarov@icloud.com</a>
              <button class="mini-btn" id="about-copy-email" title="Скопировать email">📋</button>
            </div>
          </div>
          <div style="height:1px;background:var(--border);"></div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <span style="color:var(--text-muted);font-size:12px;">GitHub</span>
            <div style="display:flex;align-items:center;gap:6px;">
              <a href="https://github.com/Corvus-Malus" target="_blank" rel="noopener noreferrer" style="color:var(--accent);text-decoration:none;font-family:var(--font-mono);font-size:12.5px;">github.com/Corvus-Malus</a>
              <button class="mini-btn" id="about-copy-github" title="Скопировать ссылку GitHub">📋</button>
            </div>
          </div>
        </div>
        ${renderDonateCardHtml('about')}
        <div style="font-size:11.5px;color:var(--text-muted);line-height:1.5;">
          SSH • Telnet (RFC 854 / NAWS) • SFTP / SCP • Serial COM • RDP • Web • ConPTY<br>
          Автологин по подсетям CIDR • Макросы и таймеры • Шифрование AES-256-GCM
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-primary" id="m-cancel">Закрыть</button>
      </div>
    `);

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    const aboutUpdBtn = document.getElementById('about-check-upd');
    if (aboutUpdBtn) aboutUpdBtn.onclick = () => window.AuraProTools?.checkForUpdates(app, false);
    document.getElementById('about-copy-email').onclick = () => {
      navigator.clipboard.writeText('adam.dudarov@icloud.com').catch(() => {});
      app.toast('Email скопирован: adam.dudarov@icloud.com', 'success');
    };
    const ghCopyBtn = document.getElementById('about-copy-github');
    if (ghCopyBtn) {
      ghCopyBtn.onclick = () => {
        navigator.clipboard.writeText('https://github.com/Corvus-Malus').catch(() => {});
        app.toast('GitHub скопирован: https://github.com/Corvus-Malus', 'success');
      };
    }
    bindDonateCardEvents(app, 'about');
  }

  function regexToSimpleWords(rx, fallback) {
    if (!rx) return fallback;
    const m = rx.match(/^\(\?i\)\(([^)]+)\)\\s\*:\\s\*\$$/);
    if (m) return m[1].split('|').map(s => s.replace(/\\/g, '').trim()).join(', ');
    return rx;
  }

  function simpleWordsToPromptRegex(input, fallbackPipe) {
    const t = (input || '').trim();
    if (!t) return `(?i)(${fallbackPipe})\\s*:\\s*$`;
    // Keep as-is if user explicitly typed classic Regex syntax
    if (/[\\^$[\]()?*+|]/.test(t)) return t;
    const words = t.split(/[,;]+/)
      .map(w => w.trim().replace(/:+$/, ''))
      .filter(Boolean)
      .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!words.length) return `(?i)(${fallbackPipe})\\s*:\\s*$`;
    return `(?i)(${words.join('|')})\\s*:\\s*$`;
  }

  function simpleWordsToHighlightRegex(input) {
    const words = (input || '').split(/[,;]+/)
      .map(w => w.trim())
      .filter(Boolean)
      .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!words.length) return '';
    const joined = words.join('|');
    const hasNonAscii = /[^\x00-\x7F]/.test(joined);
    return hasNonAscii
      ? `(?<![A-Za-zА-Яа-яЁё0-9_])(${joined})(?![A-Za-zА-Яа-яЁё0-9_])`
      : `\\b(${joined})\\b`;
  }

  // ==================== 10. SYNTAX HIGHLIGHT RULES MODAL ====================
  function openHighlightRulesModal(app) {
    let rules = JSON.parse(JSON.stringify(app.state.settings.highlightRules || []));

    const presets = [
      { label: '+ IPv4', name: 'IPv4-адреса', pattern: '\\b(?:\\d{1,3}\\.){3}\\d{1,3}(?:\\/\\d{1,2})?\\b', color: '#64D2FF', bold: true },
      { label: '+ MAC', name: 'MAC-адреса', pattern: '\\b(?:[0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}\\b|\\b[0-9a-fA-F]{4}\\.[0-9a-fA-F]{4}\\.[0-9a-fA-F]{4}\\b', color: '#BF5AF2', bold: true },
      { label: '+ Интерфейсы', name: 'Интерфейсы (eth/Gi/wlan)', pattern: '\\b(?:eth|wlan|br-lan|enp|ens|vlan|Gi|Fa|Te|Po)[0-9./:-]+\\b', color: '#FFD60A', bold: true },
      { label: '+ Свои слова', name: 'Мои слова', pattern: '', color: '#30D158', bold: true, simpleMode: true }
    ];

    showModal(`
      <div class="modal-header">
        <div class="modal-title">🎨 Правила подсветки вывода терминала</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body" style="overflow:hidden;">
        <div style="font-size:12px;color:var(--text-muted);line-height:1.45;flex-shrink:0;">
          Выбирайте готовые шаблоны или просто вписывайте <b>слова через запятую</b> — регулярные выражения учить не нужно. Внутри <code>vim / nano / htop</code> подсветка отключается автоматически.
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;flex-shrink:0;" id="hl-presets">
          ${presets.map((p, i) => `<button type="button" class="btn hl-preset-btn" data-p="${i}" style="height:28px;">${esc(p.label)}</button>`).join('')}
        </div>
        <div style="background:var(--term-bg);border:1px solid var(--border);border-radius:8px;padding:8px 10px;font-family:var(--font-mono);font-size:12px;flex-shrink:0;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:10.5px;color:var(--text-muted);font-family:var(--font-ui);margin-bottom:4px;">
            <span>Предпросмотр подсветки:</span>
            <button type="button" id="hl-preview-toggle" style="display:none;background:var(--surface2);color:var(--accent);border:1px solid var(--border);border-radius:6px;padding:1px 8px;font-size:10.5px;font-weight:600;cursor:pointer;"></button>
          </div>
          <div id="hl-preview"></div>
        </div>
        <div id="hl-rules-list" style="display:flex;flex-direction:column;gap:8px;flex:1;min-height:220px;max-height:380px;overflow-y:auto;padding:2px 4px 2px 0;"></div>
      </div>
      <div class="modal-footer">
        <button class="btn" id="m-cancel">Отмена</button>
        <button class="btn btn-primary" id="hl-save">✓ Сохранить правила</button>
      </div>
    `, true);

    const listEl = document.getElementById('hl-rules-list');
    const previewEl = document.getElementById('hl-preview');
    const previewToggleBtn = document.getElementById('hl-preview-toggle');
    let previewExpanded = false;
    const COMPACT_PREVIEW_LIMIT = 8;

    if (previewToggleBtn) {
      previewToggleBtn.onclick = () => {
        previewExpanded = !previewExpanded;
        renderPreview();
      };
    }

    function isSimpleWordRule(r) {
      if (r._simple !== undefined) return r._simple;
      const p = r.pattern || '';
      return /^\\b\([a-zA-Zа-яА-ЯёЁ0-9_| -]+\)\\b$/.test(p)
        || /^\(\?<!\[A-Za-zА-Яа-яЁё0-9_\]\)\([^)]+\)\(\?!\[A-Za-zА-Яа-яЁё0-9_\]\)$/.test(p);
    }

    function extractSimpleWords(pat) {
      const p = pat || '';
      const m1 = p.match(/^\\b\(([^)]+)\)\\b$/);
      if (m1) return m1[1].replace(/\|/g, ', ');
      const m2 = p.match(/^\(\?<!\[A-Za-zА-Яа-яЁё0-9_\]\)\(([^)]+)\)\(\?!\[A-Za-zА-Яа-яЁё0-9_\]\)$/);
      if (m2) return m2[1].replace(/\|/g, ', ');
      return p;
    }

    function renderPreview() {
      const baseSample = 'eth0 UP 192.168.1.1/24 MAC aa:bb:cc:11:22:33 status OK | warning high load | ERROR timeout';
      const baseLow = baseSample.toLowerCase();
      const extraWords = [];
      const seenExtra = new Set();
      for (const r of rules) {
        if (!r.enabled || !r.pattern || !isSimpleWordRule(r)) continue;
        const words = extractSimpleWords(r.pattern).split(/[,;]+/).map(w => w.trim()).filter(Boolean);
        for (const w of words) {
          const wl = w.toLowerCase();
          if (!baseLow.includes(wl) && !seenExtra.has(wl)) {
            seenExtra.add(wl);
            extraWords.push(w);
          }
        }
      }
      const hasOverflow = extraWords.length > COMPACT_PREVIEW_LIMIT;
      if (!hasOverflow) previewExpanded = false;
      const shownWords = previewExpanded ? extraWords : extraWords.slice(0, COMPACT_PREVIEW_LIMIT);
      const hiddenCount = Math.max(0, extraWords.length - shownWords.length);
      const sample = extraWords.length
        ? `${baseSample}\nСвои слова: ${shownWords.join('  ')}${hiddenCount > 0 ? `  (+${hiddenCount})` : ''}`
        : baseSample;

      if (previewToggleBtn) {
        if (hasOverflow) {
          previewToggleBtn.style.display = 'inline-flex';
          previewToggleBtn.textContent = previewExpanded
            ? 'Свернуть ▴'
            : `Развернуть все (+${hiddenCount}) ▾`;
        } else {
          previewToggleBtn.style.display = 'none';
        }
      }
      previewEl.style.maxHeight = previewExpanded ? '140px' : '';
      previewEl.style.overflowY = previewExpanded ? 'auto' : '';
      // Safe HTML token preview
      let tokens = [{ text: sample, style: '' }];
      for (const r of rules) {
        if (!r.enabled || !r.pattern) continue;
        let rx;
        try { rx = new RegExp(r.pattern, 'gi'); } catch { continue; }
        const next = [];
        for (const tk of tokens) {
          if (tk.style) { next.push(tk); continue; }
          let last = 0, m;
          rx.lastIndex = 0;
          while ((m = rx.exec(tk.text)) !== null) {
            if (!m[0]) break;
            if (m.index > last) next.push({ text: tk.text.slice(last, m.index), style: '' });
            next.push({ text: m[0], style: `color:${r.color};${r.bold ? 'font-weight:700;' : ''}` });
            last = m.index + m[0].length;
          }
          if (last < tk.text.length) next.push({ text: tk.text.slice(last), style: '' });
        }
        tokens = next;
      }
      previewEl.style.whiteSpace = 'pre-wrap';
      previewEl.innerHTML = tokens.map(t => t.style ? `<span style="${t.style}">${esc(t.text)}</span>` : esc(t.text)).join('');
    }

    function renderRules() {
      if (!rules.length) {
        listEl.innerHTML = `<div class="empty-hint">Нет правил. Нажмите на любой готовый шаблон сверху.</div>`;
        renderPreview();
        return;
      }
      listEl.innerHTML = rules.map((r, i) => {
        const simple = isSimpleWordRule(r);
        return `
          <div class="list-card" style="cursor:default;gap:7px;flex-shrink:0;overflow:visible;padding:10px 12px;" data-i="${i}">
            <div style="display:flex;gap:8px;align-items:center;">
              <input type="checkbox" class="hl-en" ${r.enabled ? 'checked' : ''} title="Включить/выключить" />
              <input class="input hl-name" style="flex:1;height:28px;" value="${esc(r.name)}" placeholder="Название правила" />
              <select class="hl-mode" style="height:28px;font-size:11.5px;padding:0 6px;">
                <option value="words" ${simple ? 'selected' : ''}>Простые слова</option>
                <option value="regex" ${!simple ? 'selected' : ''}>Шаблон (Regex)</option>
              </select>
              <input type="color" class="hl-color" value="${esc(r.color || '#64D2FF')}" style="width:32px;height:28px;border:none;background:transparent;cursor:pointer;" title="Цвет" />
              <label class="checkbox-row" style="font-size:11.5px;"><input type="checkbox" class="hl-bold" ${r.bold ? 'checked' : ''} /> Жирный</label>
              <button class="mini-btn del hl-del" title="Удалить">✕</button>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <span class="hl-pat-label" style="font-size:11.5px;color:var(--text-muted);white-space:nowrap;">${simple ? 'Слова:' : 'Regex:'}</span>
              <input class="input mono hl-pat" style="flex:1;height:28px;font-size:12px;"
                     value="${esc(simple ? extractSimpleWords(r.pattern) : r.pattern)}"
                     placeholder="${simple ? 'Введите слова через запятую, напр.: error, fail, down, ошибка' : 'Регулярное выражение (Regex)'}" />
            </div>
          </div>
        `;
      }).join('');

      listEl.querySelectorAll('.list-card').forEach(card => {
        const idx = parseInt(card.dataset.i, 10);
        const modeEl = card.querySelector('.hl-mode');
        const patEl = card.querySelector('.hl-pat');
        card.querySelector('.hl-en').onchange = e => { rules[idx].enabled = e.target.checked; renderPreview(); };
        card.querySelector('.hl-name').oninput = e => { rules[idx].name = e.target.value; };
        card.querySelector('.hl-color').oninput = e => { rules[idx].color = e.target.value; renderPreview(); };
        card.querySelector('.hl-bold').onchange = e => { rules[idx].bold = e.target.checked; renderPreview(); };
        modeEl.onchange = () => {
          rules[idx]._simple = modeEl.value === 'words';
          if (rules[idx]._simple) patEl.value = extractSimpleWords(rules[idx].pattern);
          else patEl.value = rules[idx].pattern;
          const lbl = card.querySelector('.hl-pat-label');
          if (lbl) lbl.textContent = rules[idx]._simple ? 'Слова:' : 'Regex:';
          patEl.placeholder = rules[idx]._simple ? 'Введите слова через запятую, напр.: error, fail, down, ошибка' : 'Регулярное выражение (Regex)';
        };
        patEl.oninput = e => {
          rules[idx].pattern = modeEl.value === 'words'
            ? simpleWordsToHighlightRegex(e.target.value)
            : e.target.value;
          renderPreview();
        };
        card.querySelector('.hl-del').onclick = () => { rules.splice(idx, 1); renderRules(); };
      });
      renderPreview();
    }

    renderRules();

    document.querySelectorAll('.hl-preset-btn').forEach(btn => {
      btn.onclick = () => {
        const p = presets[parseInt(btn.dataset.p, 10)];
        rules.push({
          id: crypto.randomUUID().replace(/-/g, ''),
          name: p.name,
          pattern: p.pattern,
          color: p.color,
          bold: p.bold,
          enabled: true,
          _simple: !!p.simpleMode
        });
        renderRules();
        listEl.scrollTop = listEl.scrollHeight;
        const lastPat = listEl.querySelector('.list-card:last-child .hl-pat');
        if (lastPat && p.simpleMode) lastPat.focus();
      };
    });

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    const aboutUpdBtn = document.getElementById('about-check-upd');
    if (aboutUpdBtn) aboutUpdBtn.onclick = () => window.AuraProTools?.checkForUpdates(app, false);
    document.getElementById('hl-save').onclick = async () => {
      for (const r of rules) {
        if (!r.pattern.trim()) continue;
        try { new RegExp(r.pattern, 'gi'); }
        catch { app.toast(`Некорректный шаблон в правиле «${r.name}»`, 'error'); return; }
      }
      app.state.settings.highlightRules = rules
        .filter(r => r.pattern.trim())
        .map(({ _simple, ...clean }) => clean);
      try {
        const res = await app.rpc('saveSettings', app.state.settings);
        app.applyState(res);
        closeModal();
        app.toast('Правила подсветки сохранены', 'success');
      } catch (e) { app.toast(e.message, 'error'); }
    };
  }

  // ==================== 11. MOUSE & KEYBOARD BINDINGS MODAL ====================
  function openInputBindingsModal(app) {
    const s = app.state.settings;
    const rmb = s.rightClickAction || (s.rightClickPaste === false ? 'menu' : 'pasteSmart');
    const srmb = s.shiftRightClickAction || 'menu';
    const mmb = s.middleClickAction || 'paste';
    const pasteKey = s.pasteShortcutMode || 'ctrlV';
    const macroKey = s.macroPopupHotkey || 'Ctrl+Space';
    const macroClick = s.macroRunClickMode || 'single';

    showModal(`
      <div class="modal-header">
        <div class="modal-title">🖱 Управление мышью и горячие клавиши</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body">
        <div style="font-size:12px;color:var(--text-muted);line-height:1.45;">
          Настройте поведение кнопок мыши и клавиш в окне терминала под свои привычки.
        </div>
        <div class="form-grid">
          <div class="form-field full">
            <label>Правая кнопка мыши (ПКМ)</label>
            <select id="ib-rmb">
              <option value="pasteSmart" ${rmb === 'pasteSmart' ? 'selected' : ''}>Вставить текст (если есть выделение — меню) — по умолчанию</option>
              <option value="paste" ${rmb === 'paste' ? 'selected' : ''}>Всегда вставлять текст</option>
              <option value="copyOrPaste" ${rmb === 'copyOrPaste' ? 'selected' : ''}>Копировать (если выделено), иначе вставить (как в Windows Terminal)</option>
              <option value="menu" ${rmb === 'menu' ? 'selected' : ''}>Открывать контекстное меню</option>
              <option value="none" ${rmb === 'none' ? 'selected' : ''}>Ничего не делать</option>
            </select>
          </div>

          <div class="form-field full">
            <label>Shift + Правая кнопка мыши</label>
            <select id="ib-srmb">
              <option value="menu" ${srmb === 'menu' ? 'selected' : ''}>Открывать контекстное меню — по умолчанию</option>
              <option value="paste" ${srmb === 'paste' ? 'selected' : ''}>Вставить текст</option>
              <option value="copy" ${srmb === 'copy' ? 'selected' : ''}>Копировать выделенное</option>
              <option value="macroPopup" ${srmb === 'macroPopup' ? 'selected' : ''}>Открыть быстрое меню макросов</option>
              <option value="none" ${srmb === 'none' ? 'selected' : ''}>Ничего не делать</option>
            </select>
          </div>

          <div class="form-field full">
            <label>Средняя кнопка мыши (нажатие колёсика)</label>
            <select id="ib-mmb">
              <option value="paste" ${mmb === 'paste' ? 'selected' : ''}>Вставить текст — по умолчанию</option>
              <option value="menu" ${mmb === 'menu' ? 'selected' : ''}>Открыть контекстное меню</option>
              <option value="macroPopup" ${mmb === 'macroPopup' ? 'selected' : ''}>Открыть быстрое меню макросов</option>
              <option value="clear" ${mmb === 'clear' ? 'selected' : ''}>Очистить экран терминала</option>
              <option value="splitH" ${mmb === 'splitH' ? 'selected' : ''}>Разделить окно справа</option>
              <option value="none" ${mmb === 'none' ? 'selected' : ''}>Ничего не делать</option>
            </select>
          </div>

          <div class="form-field">
            <label>Клавиша вставки текста</label>
            <select id="ib-paste-key">
              <option value="ctrlV" ${pasteKey === 'ctrlV' ? 'selected' : ''}>Ctrl+V и Ctrl+Shift+V (по умолчанию)</option>
              <option value="ctrlShiftV" ${pasteKey === 'ctrlShiftV' ? 'selected' : ''}>Только Ctrl+Shift+V</option>
              <option value="shiftInsert" ${pasteKey === 'shiftInsert' ? 'selected' : ''}>Shift+Insert и Ctrl+Shift+V</option>
            </select>
          </div>

          <div class="form-field">
            <label>Быстрое меню макросов</label>
            <select id="ib-macro-key">
              <option value="Ctrl+Space" ${macroKey === 'Ctrl+Space' ? 'selected' : ''}>Ctrl+Space (по умолчанию)</option>
              <option value="Alt+M" ${macroKey === 'Alt+M' ? 'selected' : ''}>Alt+M</option>
              <option value="Ctrl+Shift+M" ${macroKey === 'Ctrl+Shift+M' ? 'selected' : ''}>Ctrl+Shift+M</option>
              <option value="F1" ${macroKey === 'F1' ? 'selected' : ''}>F1</option>
            </select>
          </div>

          <div class="form-field full">
            <label>Запуск макроса в боковой панели</label>
            <select id="ib-macro-click">
              <option value="single" ${macroClick === 'single' ? 'selected' : ''}>По одинарному клику (по умолчанию)</option>
              <option value="double" ${macroClick === 'double' ? 'selected' : ''}>По двойному клику (защита от случайного запуска)</option>
            </select>
          </div>

          <div class="form-field full">
            <label class="checkbox-row">
              <input type="checkbox" id="ib-copy-sel" ${s.copyOnSelect ? 'checked' : ''} />
              Автоматически копировать текст в буфер сразу при выделении мышью
            </label>
          </div>
        </div>
      </div>
      <div class="modal-footer" style="justify-content:space-between;">
        <button class="btn" id="ib-reset">↺ По умолчанию</button>
        <div style="display:flex;gap:8px;">
          <button class="btn" id="m-cancel">Отмена</button>
          <button class="btn btn-primary" id="ib-save">✓ Сохранить</button>
        </div>
      </div>
    `);

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    const aboutUpdBtn = document.getElementById('about-check-upd');
    if (aboutUpdBtn) aboutUpdBtn.onclick = () => window.AuraProTools?.checkForUpdates(app, false);
    document.getElementById('ib-reset').onclick = () => {
      document.getElementById('ib-rmb').value = 'pasteSmart';
      document.getElementById('ib-srmb').value = 'menu';
      document.getElementById('ib-mmb').value = 'paste';
      document.getElementById('ib-paste-key').value = 'ctrlV';
      document.getElementById('ib-macro-key').value = 'Ctrl+Space';
      document.getElementById('ib-macro-click').value = 'single';
      document.getElementById('ib-copy-sel').checked = false;
    };

    document.getElementById('ib-save').onclick = async () => {
      app.state.settings.rightClickAction = document.getElementById('ib-rmb').value;
      app.state.settings.rightClickPaste = app.state.settings.rightClickAction === 'pasteSmart' || app.state.settings.rightClickAction === 'paste';
      app.state.settings.shiftRightClickAction = document.getElementById('ib-srmb').value;
      app.state.settings.middleClickAction = document.getElementById('ib-mmb').value;
      app.state.settings.pasteShortcutMode = document.getElementById('ib-paste-key').value;
      app.state.settings.macroPopupHotkey = document.getElementById('ib-macro-key').value;
      app.state.settings.macroRunClickMode = document.getElementById('ib-macro-click').value;
      app.state.settings.copyOnSelect = document.getElementById('ib-copy-sel').checked;

      try {
        const prev = JSON.parse(localStorage.getItem('auraterm_input_prefs') || '{}');
        localStorage.setItem('auraterm_input_prefs', JSON.stringify({
          ...prev,
          rightClickAction: app.state.settings.rightClickAction,
          shiftRightClickAction: app.state.settings.shiftRightClickAction,
          middleClickAction: app.state.settings.middleClickAction,
          pasteShortcutMode: app.state.settings.pasteShortcutMode,
          macroPopupHotkey: app.state.settings.macroPopupHotkey,
          macroRunClickMode: app.state.settings.macroRunClickMode,
          copyOnSelect: app.state.settings.copyOnSelect
        }));
      } catch {}

      try {
        const res = await app.rpc('saveSettings', app.state.settings);
        app.applyState(res);
      } catch {}
      closeModal();
      app.toast('Настройки мыши и клавиш сохранены', 'success');
    };
  }

  // ==================== 12. CATEGORIZED SETTINGS WINDOW (v2) ====================
  function openSettingsModal(app, initialTab = 'ui', initialHelpTopic = null) {
    let activeCat = initialTab;
    let pendingHelpTopic = initialHelpTopic;
    const tr = (k, fb) => window.AuraI18n ? window.AuraI18n.t(k, fb) : fb;
    const getCats = () => [
      { id: 'ui', icon: '🎨', label: tr('catUi', 'Интерфейс и панель') },
      { id: 'term', icon: '💻', label: tr('catTerminal', 'Терминал и шрифт') },
      { id: 'input', icon: '🖱', label: tr('catInput', 'Мышь и клавиши') },
      { id: 'highlight', icon: '✨', label: tr('catHighlight', 'Подсветка вывода') },
      { id: 'monitor', icon: '📊', label: tr('catMonitor', 'Мониторинг и логи') },
      ...(window.AuraExpOnu ? [{ id: 'experimental', icon: '🧪', label: tr('catExperimental', 'Экспериментальные') }] : []),
      { id: 'security', icon: '🔒', label: tr('catPortable', 'Портативность и сброс') },
      { id: 'help', icon: '📖', label: tr('catHelp', 'Справка') },
      { id: 'about', icon: 'ⓘ', label: tr('catAbout', 'О программе') }
    ];

    const el = backdrop();
    el.innerHTML = `
      <div class="modal settings-win">
        <div class="modal-header">
          <div class="modal-title" id="sw-modal-title">⚙ ${esc(tr('settingsTitle', 'Настройки AuraTerm'))}</div>
          <div class="settings-search-wrap">
            <input id="sw-search" class="settings-search-input" type="text" autocomplete="off" placeholder="🔍 ${esc(tr('settingsSearchPlaceholder', 'Поиск по настройкам…'))}" />
            <button id="sw-search-clear" class="settings-search-clear" title="✕">✕</button>
          </div>
          <button class="mini-btn" id="m-close">✕</button>
        </div>
        <div class="settings-split">
          <nav class="settings-nav" id="sw-nav"></nav>
          <div class="settings-content" id="sw-content"></div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-primary" id="m-cancel">Готово</button>
        </div>
      </div>
    `;
    el.classList.remove('hidden');

    let recordingActionId = null;
    function stopHotkeyRecording() {
      recordingActionId = null;
      window.__auratermRecordingHotkey = false;
      window.removeEventListener('keydown', onRecordHotkeyDown, true);
    }
    function closeSettingsClean() {
      stopHotkeyRecording();
      closeModal();
    }
    function onRecordHotkeyDown(ev) {
      if (!recordingActionId) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.code === 'Escape') {
        stopHotkeyRecording();
        renderCategory();
        return;
      }
      const combo = app.eventToPhysicalCombo ? app.eventToPhysicalCombo(ev) : '';
      if (!combo) return;
      if (!app.state.settings.customHotkeys) app.state.settings.customHotkeys = {};
      app.state.settings.customHotkeys[recordingActionId] = combo;
      if (recordingActionId === 'macroPopup') app.state.settings.macroPopupHotkey = combo;
      const disp = app.formatHotkeyDisplay ? app.formatHotkeyDisplay(combo) : combo;
      stopHotkeyRecording();
      persistAll();
      renderCategory();
      app.toast(`Назначена клавиша: ${disp} (работает в любой раскладке)`, 'success');
    }

    el.onclick = e => { if (e.target === el) closeSettingsClean(); };
    document.getElementById('m-close').onclick = closeSettingsClean;
    document.getElementById('m-cancel').onclick = closeSettingsClean;

    const navEl = document.getElementById('sw-nav');
    const contentEl = document.getElementById('sw-content');
    const searchInput = document.getElementById('sw-search');
    const searchClear = document.getElementById('sw-search-clear');

    const SETTINGS_SEARCH_INDEX = [
      { cat: 'ui', catLabel: 'Интерфейс и панель', title: 'Язык интерфейса (RU / EN / DE / ES / 中文)', desc: 'Переключение языка меню, кнопок, панелей и настроек без перезапуска', kw: 'язык language english deutsch español chinese перевод i18n русский английский' },
      { cat: 'ui', catLabel: 'Интерфейс и панель', title: 'Компактный режим (плотность интерфейса)', desc: 'Сжимает верхнюю шапку, вкладки и карточки — вмещает больше IP и строк терминала', kw: 'компактный плотность режим compact сжать место' },
      { cat: 'ui', catLabel: 'Интерфейс и панель', title: 'Масштаб кнопок и интерфейса', desc: 'Плавный ползунок 85% – 135% с шагом 5%', kw: 'масштаб размер кнопок ui scale зум проценты' },
      { cat: 'ui', catLabel: 'Интерфейс и панель', title: 'Шрифт интерфейса и его размер', desc: 'Segoe UI, Inter, Arial, Cascadia (11–18 px)', kw: 'шрифт меню интерфейс размер font ui' },
      { cat: 'ui', catLabel: 'Интерфейс и панель', title: 'Только значки в верхней шапке (без подписей)', desc: 'Скрывает подписи кнопок вверху — оставляет больше места под IP и панель переменных', kw: 'шапка значки иконки верхняя панель titlebar icons' },
      { cat: 'ui', catLabel: 'Интерфейс и панель', title: 'Расположение и стиль боковой панели', desc: 'Слева/справа, сверху (авто-значки), сверху только значки, вертикальные вкладки, плитки или сбоку только значки', kw: 'боковая панель sidebar значки иконки вкладки слева справа icons авто' },
      { cat: 'ui', catLabel: 'Интерфейс и панель', title: 'Анимации интерфейса (Полная / Лёгкая / Отключить)', desc: 'Управляет всеми эффектами программы: вкладками, окнами, группами, закладками и макросами', kw: 'анимация анимации плитки закладки макросы вкладки переходы плавность отключить animation subtle none full' },
      { cat: 'ui', catLabel: 'Интерфейс и панель', title: 'Пульсация зелёной точки на активной вкладке', desc: 'Мягкое «дыхание» зелёного индикатора подключённой активной вкладки (отключаемо)', kw: 'пульсация точка индикатор зелёная вкладка моргание pulse dot active tab' },
      { cat: 'ui', catLabel: 'Интерфейс и панель', title: 'Акцентная рамка и полоска на активной вкладке', desc: 'Выделять активную вкладку цветной рамкой и полоской снизу или оставить чистый минимализм', kw: 'активная вкладка рамка полоска подсветка минимализм tab border accent highlight' },
      { cat: 'ui', catLabel: 'Интерфейс и панель', title: 'Скругление углов окна (Windows 11)', desc: 'Опциональные мягкие закруглённые углы контура окна программы (применяется сразу)', kw: 'скругление углы контур окно рамка rounded corners window dwm' },
      { cat: 'ui', catLabel: 'Интерфейс и панель', title: 'Восстанавливать открытые вкладки при запуске', desc: 'Опционально: запоминает открытые сессии (без паролей) и открывает их снова после перезапуска', kw: 'восстановление автосохранение сессии вкладки запуск перезапуск restore tabs session' },
      { cat: 'ui', catLabel: 'Интерфейс и панель', title: 'Безопасный рендеринг (откл. GPU WebView2)', desc: 'Защита от сброса видеодрайвера NVIDIA nvlddmkm', kw: 'gpu видеокарта nvidia nvlddmkm ускорение рендеринг черный экран' },
      { cat: 'term', catLabel: 'Терминал и шрифт', title: 'Фон консоли (отдельно от темы)', desc: 'Контрастный чёрный, тёмно-синий, светлый или свой цвет командной строки', kw: 'консоль фон черный белый контраст цвет терминала background' },
      { cat: 'term', catLabel: 'Терминал и шрифт', title: 'Шрифт терминала и размер символов', desc: 'Cascadia Mono, JetBrains Mono, Consolas, Fira Code (10–24 px)', kw: 'шрифт терминала консоли размер font size mono' },
      { cat: 'term', catLabel: 'Терминал и шрифт', title: 'Стиль курсора и мигание', desc: 'Линия, блок или подчёркивание', kw: 'курсор cursor blink мигание' },
      { cat: 'term', catLabel: 'Терминал и шрифт', title: 'Локальная оболочка по умолчанию', desc: 'PowerShell, CMD, PowerShell 7, WSL', kw: 'оболочка shell powershell cmd wsl' },
      { cat: 'term', catLabel: 'Терминал и шрифт', title: 'Автопрокрутка при выводе', desc: 'Прокручивать вниз при новых строках', kw: 'автопрокрутка scroll прокрутка' },
      { cat: 'input', catLabel: 'Мышь и клавиши', title: 'Горячие клавиши (переназначение)', desc: 'Палитра Ctrl+K, Настройки, Панель, Макросы, Вкладки, Сплиты, Поиск (RU/EN)', kw: 'горячие клавиши хоткей hotkey shortcut ctrl+k ctrl+f ctrl+b палитра раскладка клавиатура' },
      { cat: 'input', catLabel: 'Мышь и клавиши', title: 'Правая кнопка мыши (ПКМ), Shift+ПКМ и колёсико', desc: 'Вставка, копирование, контекстное меню, макросы', kw: 'мышь пкм правая кнопка колесико вставка копировать copy paste mouse' },
      { cat: 'input', catLabel: 'Мышь и клавиши', title: 'Запуск макроса (одинарный / двойной клик)', desc: 'Режим запуска макросов в списке', kw: 'макрос клик двойной одинарный запуск' },
      { cat: 'highlight', catLabel: 'Подсветка вывода', title: 'Подсветка синтаксиса (IP, MAC, ошибки, свои слова)', desc: 'Редактор правил подсветки вывода терминала', kw: 'подсветка синтаксис ip mac цвет regex правила' },
      { cat: 'monitor', catLabel: 'Мониторинг и логи', title: 'Анти-разрыв сессий (Keep-Alive)', desc: 'SSH KeepAlive и Telnet IAC NOP каждые 30–300 сек', kw: 'keep-alive keepalive антиразрыв разрыв тайм-аут соединение' },
      { cat: 'monitor', catLabel: 'Мониторинг и логи', title: 'Мониторинг нагрузки SSH (CPU / RAM / Трафик)', desc: 'Графики в нижней панели и интервал опроса', kw: 'мониторинг графики cpu ram трафик опрос роутер' },
      { cat: 'monitor', catLabel: 'Мониторинг и логи', title: 'Папка логов, поиск по логам, лимиты и удаление', desc: 'Выбор своей директории для логов, поиск по файлам, удаление через интерфейс, лимиты хранения', kw: 'логи папка директория путь поиск история недавние очистка удалить лимит размер файлы log dir path search recent' },
      { cat: 'security', catLabel: 'Портативность и сброс', title: 'Экспорт и импорт данных (.auraterm.json)', desc: 'Выборочный перенос настроек, закладок, подсетей, макросов и паролей', kw: 'экспорт импорт бекап бэкап резервная копия перенос json' },
      { cat: 'security', catLabel: 'Портативность и сброс', title: 'Мастер-пароль (AES-256-GCM)', desc: 'Дополнительное шифрование хранилища паролей', kw: 'мастер пароль шифрование безопасность aes' },
      { cat: 'security', catLabel: 'Портативность и сброс', title: 'Сброс настроек и полный заводской сброс', desc: 'Сбросить только параметры или очистить всё до заводского состояния', kw: 'сброс заводской удалить все очистить reset factory' },
      { cat: 'experimental', catLabel: 'Экспериментальные', title: 'Панель переменных (ONU и конструктор профилей)', desc: 'Готовые режимы EPON/ONU, Свитч/Сеть, Linux/Docker и конструктор своих полей', kw: 'onu olt epon порт подстановка переменные конструктор экспериментальные' },
      { cat: 'help', catLabel: 'Справка', title: 'Справка и подробная документация', desc: 'Инструкции с примерами: панель переменных, подсети CIDR, макросы, профили, SFTP', kw: 'справка документация инструкция помощь руководство как работает help docs' },
      { cat: 'about', catLabel: 'О программе', title: 'О программе AuraTerm и автор', desc: 'Adam Dudarov · adam.dudarov@icloud.com · github.com/Corvus-Malus', kw: 'о программе автор версия контакт email github corvus' }
    ];

    function renderSearchResults(q) {
      const low = q.trim().toLowerCase();
      const matches = SETTINGS_SEARCH_INDEX.filter(it =>
        (it.title + ' ' + it.desc + ' ' + it.catLabel + ' ' + it.kw).toLowerCase().includes(low)
      );
      if (!matches.length) {
        contentEl.innerHTML = `<div class="empty-hint" style="margin-top:24px;">По запросу «<b>${esc(q)}</b>» настроек не найдено.</div>`;
        return;
      }
      contentEl.innerHTML = `
        <div>
          <div class="settings-pane-title">Результаты поиска (${matches.length})</div>
          <div class="settings-pane-sub">Нажмите на любой пункт, чтобы сразу перейти к настройке.</div>
        </div>
        ${matches.map((m, i) => `
          <div class="setting-row-card" data-sres="${i}" style="cursor:pointer;">
            <div class="setting-row-info">
              <div class="setting-row-title">${esc(m.title)}<span class="settings-search-cat-tag">${esc(m.catLabel)}</span></div>
              <div class="setting-row-desc">${esc(m.desc)}</div>
            </div>
            <span style="color:var(--accent);font-weight:600;font-size:0.86rem;flex-shrink:0;">Открыть →</span>
          </div>
        `).join('')}
      `;
      contentEl.querySelectorAll('[data-sres]').forEach(card => {
        card.onclick = () => {
          const item = matches[parseInt(card.dataset.sres, 10)];
          if (!item) return;
          searchInput.value = '';
          searchClear.classList.remove('visible');
          activeCat = item.cat;
          renderNav();
          renderCategory();
          const firstWord = item.title.split(' ')[0].toLowerCase();
          const targetCard = Array.from(contentEl.querySelectorAll('.setting-row-card')).find(c =>
            c.textContent.toLowerCase().includes(firstWord)
          );
          if (targetCard) {
            targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
            targetCard.style.borderColor = 'var(--accent)';
            targetCard.style.boxShadow = '0 0 0 2px var(--accent-soft)';
            setTimeout(() => {
              targetCard.style.borderColor = '';
              targetCard.style.boxShadow = '';
            }, 1400);
          }
        };
      });
    }

    searchInput.oninput = () => {
      stopHotkeyRecording();
      const v = searchInput.value;
      searchClear.classList.toggle('visible', v.length > 0);
      if (v.trim()) {
        renderNav();
        renderSearchResults(v);
      } else {
        renderNav();
        renderCategory();
      }
    };
    searchClear.onclick = () => {
      searchInput.value = '';
      searchClear.classList.remove('visible');
      renderNav();
      renderCategory();
      searchInput.focus();
    };

    function persistAll() {
      try {
        localStorage.setItem('auraterm_input_prefs', JSON.stringify({
          rightClickAction: app.state.settings.rightClickAction,
          shiftRightClickAction: app.state.settings.shiftRightClickAction,
          middleClickAction: app.state.settings.middleClickAction,
          pasteShortcutMode: app.state.settings.pasteShortcutMode,
          macroPopupHotkey: app.state.settings.macroPopupHotkey,
          macroRunClickMode: app.state.settings.macroRunClickMode,
          sidebarTabsMode: app.state.settings.sidebarTabsMode,
          copyOnSelect: app.state.settings.copyOnSelect
        }));
      } catch {}
      app.applyAllSettings();
      app.rpc('saveSettings', app.state.settings).catch(() => {});
    }

    const toggleHtml = (id, checked) => `
      <label class="toggle-switch">
        <input type="checkbox" id="${id}" ${checked ? 'checked' : ''} />
        <span class="toggle-track"></span>
      </label>
    `;

    function renderNav() {
      const searching = !!(searchInput && searchInput.value.trim());
      const catsNow = getCats();
      const titleEl = document.getElementById('sw-modal-title');
      if (titleEl) titleEl.textContent = `⚙ ${tr('settingsTitle', 'Настройки AuraTerm')}`;
      if (searchInput) searchInput.placeholder = `🔍 ${tr('settingsSearchPlaceholder', 'Поиск по настройкам…')}`;
      navEl.innerHTML = catsNow.map(c => `
        <button class="settings-nav-item ${!searching && c.id === activeCat ? 'active' : ''}" data-cat="${c.id}">
          <span>${c.icon}</span><span>${c.label}</span>
        </button>
      `).join('');
      navEl.querySelectorAll('.settings-nav-item').forEach(btn => {
        btn.onclick = () => {
          stopHotkeyRecording();
          if (searchInput) searchInput.value = '';
          if (searchClear) searchClear.classList.remove('visible');
          activeCat = btn.dataset.cat;
          renderNav();
          renderCategory();
        };
      });
    }

    function renderCategory() {
      const s = app.state.settings;

      if (activeCat === 'ui') {
        const curLang = s.language || 'ru';
        const langs = window.AuraI18n?.LANGUAGES || [{ code: 'ru', native: 'Русский', flag: '🇷🇺' }];
        const curScalePct = Math.round((parseFloat(s.uiScale) || 1) * 100);
        contentEl.innerHTML = `
          <div>
            <div class="settings-pane-title">${esc(tr('catUi', 'Интерфейс и боковая панель'))}</div>
            <div class="settings-pane-sub">Язык, размер кнопок, компактность, шрифт меню и расположение боковой панели.</div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">${esc(tr('langCardTitle', '🌐 Язык интерфейса'))}</div>
              <div class="setting-row-desc">${esc(tr('langCardDesc', 'Переключает язык меню, кнопок и панелей мгновенно без перезапуска.'))}</div>
            </div>
            <div class="setting-row-ctrl">
              <select id="sw-language">
                ${langs.map(l => `<option value="${l.code}" ${curLang === l.code ? 'selected' : ''}>${l.flag} ${esc(l.native)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Компактный режим</div>
              <div class="setting-row-desc">Сжимает шапку, вкладки, заголовки панелей и карточки закладок/макросов. Также переключается кнопкой в нижней панели.</div>
            </div>
            ${toggleHtml('sw-compact-mode', !!s.compactMode)}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Масштаб кнопок и интерфейса</div>
              <div class="setting-row-desc">Выбор масштаба от 85% до 135% с шагом 5% (не влияет на чёткость шрифта терминала).</div>
            </div>
            <div class="setting-row-ctrl">
              <select id="sw-ui-scale">
                ${[85, 90, 95, 100, 105, 110, 115, 120, 125, 130, 135].map(pct => {
                  const lbl = pct === 100 ? '100% (Стандартный)' : pct === 95 ? '95% (Компактный)' : pct === 115 ? '115% (Крупный)' : `${pct}%`;
                  return `<option value="${pct / 100}" ${curScalePct === pct ? 'selected' : ''}>${lbl}</option>`;
                }).join('')}
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Шрифт интерфейса</div>
              <div class="setting-row-desc">Используется для меню, кнопок, закладок и списков.</div>
            </div>
            <div class="setting-row-ctrl">
              <select id="sw-ui-font">
                <option value="'Segoe UI Variable', 'Segoe UI', -apple-system, sans-serif" ${(s.uiFontFamily || '').includes('Segoe') ? 'selected' : ''}>Segoe UI (Системный)</option>
                <option value="'Inter', 'Segoe UI', sans-serif" ${(s.uiFontFamily || '').includes('Inter') ? 'selected' : ''}>Inter (Студийный)</option>
                <option value="Arial, Helvetica, sans-serif" ${(s.uiFontFamily || '').includes('Arial') ? 'selected' : ''}>Arial</option>
                <option value="'Cascadia Mono', Consolas, monospace" ${(s.uiFontFamily || '').includes('Cascadia') ? 'selected' : ''}>Моноширинный (Cascadia)</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Размер шрифта интерфейса</div>
              <div class="setting-row-desc">Плавная настройка размера подписей (11–18 px).</div>
            </div>
            <div class="setting-row-ctrl">
              <input type="range" id="sw-ui-fsize" min="11" max="18" value="${s.uiFontSize || 13}" style="flex:1;" />
              <span id="sw-ui-fsize-val" style="font-family:var(--font-mono);min-width:38px;text-align:right;">${s.uiFontSize || 13}px</span>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Расположение боковой панели</div>
              <div class="setting-row-desc">Переместите панель слева или справа от окон терминала.</div>
            </div>
            <div class="setting-row-ctrl">
              <select id="sw-sb-pos">
                <option value="left" ${s.sidebarPosition !== 'right' ? 'selected' : ''}>Слева</option>
                <option value="right" ${s.sidebarPosition === 'right' ? 'selected' : ''}>Справа</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Стиль меню боковой панели</div>
              <div class="setting-row-desc">Вкладки можно также менять местами перетаскиванием мышкой.</div>
            </div>
            <div class="setting-row-ctrl">
              <select id="sw-sb-mode">
                <option value="top" ${!s.sidebarTabsMode || s.sidebarTabsMode === 'top' ? 'selected' : ''}>Сверху — вкладки (авто-значки при сужении)</option>
                <option value="top-icons" ${s.sidebarTabsMode === 'top-icons' ? 'selected' : ''}>Сверху — только значки</option>
                <option value="vtabs" ${s.sidebarTabsMode === 'vtabs' ? 'selected' : ''}>Сбоку — вертикальные вкладки</option>
                <option value="rail" ${s.sidebarTabsMode === 'rail' ? 'selected' : ''}>Сбоку — крупные плитки</option>
                <option value="icons" ${s.sidebarTabsMode === 'icons' ? 'selected' : ''}>Сбоку — только значки (без надписей)</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Только значки в верхней шапке</div>
              <div class="setting-row-desc">Скрывает текстовые подписи у кнопок «Подключение», «Вещание» и «Вход» — даёт максимум места под адресную строку IP и панель переменных.</div>
            </div>
            ${toggleHtml('sw-tb-icons-only', !!s.titlebarIconsOnly)}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Анимации интерфейса</div>
              <div class="setting-row-desc">Действует на всю программу: вкладки, модальные окна, группы, закладки, подсети и макросы.</div>
            </div>
            <div class="setting-row-ctrl">
              <select id="sw-ui-anim">
                <option value="full" ${!s.uiAnimations || s.uiAnimations === 'full' ? 'selected' : ''}>Полная (все эффекты и увеличение карточек)</option>
                <option value="subtle" ${s.uiAnimations === 'subtle' ? 'selected' : ''}>Лёгкая (плавно, без увеличения карточек)</option>
                <option value="none" ${s.uiAnimations === 'none' ? 'selected' : ''}>Отключить все анимации</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Пульсация зелёной точки на активной вкладке</div>
              <div class="setting-row-desc">Мягкое плавное «дыхание» зелёного индикатора на активной подключённой вкладке (можно отключить отдельно от остальных анимаций).</div>
            </div>
            ${toggleHtml('sw-pulse-active-dot', s.pulseActiveTabDot !== false)}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Акцентная рамка и полоска у активной вкладки</div>
              <div class="setting-row-desc">ВКЛ — яркая акцентная рамка и нижняя полоска; ВЫКЛ — чистый минимализм (только мягкий фон, а у цветных вкладок — тонкая линия сверху).</div>
            </div>
            ${toggleHtml('sw-active-tab-accent', !!s.activeTabAccent)}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Всплывающие подсказки при наведении</div>
              <div class="setting-row-desc">Показывать текстовые подсказки (tooltips) при наведении мыши на кнопки, иконки и карточки.</div>
            </div>
            ${toggleHtml('sw-show-tooltips', s.showTooltips !== false)}
          </div>
          <div class="setting-row-card" style="flex-direction:column;align-items:stretch;gap:8px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <div class="setting-row-info">
                <div class="setting-row-title">Умные вкладки (прогресс и уведомления о завершении)</div>
                <div class="setting-row-desc">Показывает прогресс-бар на вкладках и плавное уведомление ✓, когда долгая команда на фоновой вкладке или в свёрнутом окне завершилась.</div>
              </div>
              ${toggleHtml('sw-smart-tabs', (() => { try { const v = localStorage.getItem('auraterm_smart_tabs'); if (v !== null) return v === '1'; } catch {} return s.smartTabNotifications !== false; })())}
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:8px;border-top:1px solid var(--border);font-size:12px;">
              <span style="color:var(--text-muted);">Где показывать всплывающие уведомления:</span>
              <select id="sw-notify-scope" style="height:28px;padding:0 8px;border-radius:7px;background:var(--surface2);color:var(--text);border:1px solid var(--border);">
                ${(() => {
                  let ns = s.smartNotifyScope || 'system';
                  try { const ls = localStorage.getItem('auraterm_notify_scope'); if (ls) ns = ls; } catch {}
                  return [
                    ['system', 'Внутри AuraTerm + система Windows (когда свёрнуто)'],
                    ['app', 'Только внутри окна AuraTerm'],
                    ['badge', 'Только значок ✓ на вкладке (без всплывающих)']
                  ].map(([v, lbl]) => `<option value="${v}" ${ns === v ? 'selected' : ''}>${lbl}</option>`).join('');
                })()}
              </select>
            </div>
          </div>
          <div class="setting-row-card" style="flex-direction:column;align-items:stretch;gap:10px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <div class="setting-row-info">
                <div class="setting-row-title">Сигнал терминала и уведомлений (Bell)</div>
                <div class="setting-row-desc">Реакция на сигнал консоли (BEL) и завершение фоновой задачи: выключено, визуальная вспышка или звук. Громкость зависит от микшера Windows и ползунка ниже.</div>
              </div>
              <div class="setting-row-ctrl">
                <select id="sw-bell-mode">
                  ${(() => {
                    let bm = s.bellMode || 'visual';
                    try { const ls = localStorage.getItem('auraterm_bell_mode'); if (ls) bm = ls; } catch {}
                    return [
                      ['off', 'Выкл'],
                      ['visual', 'Визуально'],
                      ['sound', 'Звук'],
                      ['both', 'Визуально + Звук']
                    ].map(([v, lbl]) => `<option value="${v}" ${bm === v ? 'selected' : ''}>${lbl}</option>`).join('');
                  })()}
                </select>
              </div>
            </div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding-top:8px;border-top:1px solid var(--border);font-size:12px;">
              <label style="display:flex;align-items:center;gap:6px;">
                <span style="color:var(--text-muted);">Мелодия:</span>
                <select id="sw-bell-sound" style="height:28px;padding:0 8px;border-radius:7px;background:var(--surface2);color:var(--text);border:1px solid var(--border);">
                  ${(() => {
                    let bs = s.bellSound || 'chime';
                    try { const ls = localStorage.getItem('auraterm_bell_sound'); if (ls) bs = ls; } catch {}
                    return [
                      ['chime', 'Мягкий дзынь'],
                      ['crystal', 'Кристалл'],
                      ['radar', 'Радар (аккорд)'],
                      ['retro', 'Ретро-пик (TTY)'],
                      ['sonar', 'Сонар (мягкий)']
                    ].map(([v, lbl]) => `<option value="${v}" ${bs === v ? 'selected' : ''}>${lbl}</option>`).join('');
                  })()}
                </select>
              </label>
              <label style="display:flex;align-items:center;gap:6px;">
                <span style="color:var(--text-muted);">Повторы:</span>
                <select id="sw-bell-repeat" style="height:28px;padding:0 8px;border-radius:7px;background:var(--surface2);color:var(--text);border:1px solid var(--border);">
                  ${(() => {
                    let br = Number(s.bellRepeat || 1);
                    try { const ls = parseInt(localStorage.getItem('auraterm_bell_repeat') || '', 10); if (!isNaN(ls)) br = ls; } catch {}
                    return [
                      [1, '1 раз'],
                      [2, '2 раза'],
                      [3, '3 раза'],
                      [5, '5 раз']
                    ].map(([v, lbl]) => `<option value="${v}" ${br === v ? 'selected' : ''}>${lbl}</option>`).join('');
                  })()}
                </select>
              </label>
              <label style="display:flex;align-items:center;gap:6px;">
                <span style="color:var(--text-muted);">Интервал:</span>
                <select id="sw-bell-interval" style="height:28px;padding:0 8px;border-radius:7px;background:var(--surface2);color:var(--text);border:1px solid var(--border);">
                  ${(() => {
                    let bi = Number(s.bellIntervalMs || 600);
                    try { const ls = parseInt(localStorage.getItem('auraterm_bell_interval') || '', 10); if (!isNaN(ls)) bi = ls; } catch {}
                    return [
                      [300, '0.3 сек'],
                      [600, '0.6 сек'],
                      [1000, '1 сек'],
                      [2000, '2 сек'],
                      [3000, '3 сек']
                    ].map(([v, lbl]) => `<option value="${v}" ${bi === v ? 'selected' : ''}>${lbl}</option>`).join('');
                  })()}
                </select>
              </label>
              <label style="display:flex;align-items:center;gap:6px;margin-left:auto;">
                <span style="color:var(--text-muted);">Громкость:</span>
                ${(() => {
                  let bv = Number(s.bellVolume ?? 50);
                  try { const ls = parseInt(localStorage.getItem('auraterm_bell_volume') || '', 10); if (!isNaN(ls)) bv = ls; } catch {}
                  return `<input id="sw-bell-vol" type="range" min="10" max="100" step="5" value="${bv}" style="width:82px;accent-color:var(--accent);" /><span id="sw-bell-vol-val" style="min-width:32px;font-family:var(--font-mono);font-size:11.5px;color:var(--text);">${bv}%</span>`;
                })()}
              </label>
              <button type="button" class="btn" id="sw-bell-test" style="height:28px;padding:0 10px;font-size:12px;">🔊 Тест</button>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Мигание иконки на панели задач (Flash Taskbar)</div>
              <div class="setting-row-desc">Мигает иконкой AuraTerm на панели задач Windows, если окно свёрнуто и задача завершилась.</div>
            </div>
            ${toggleHtml('sw-flash-tb', (() => { try { const v = localStorage.getItem('auraterm_flash_taskbar'); if (v !== null) return v === '1'; } catch {} return s.flashTaskbar !== false; })())}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">📂 Контекстное меню Проводника («Открыть в AuraTerm»)</div>
              <div class="setting-row-desc">Добавляет пункт ПКМ в Windows Explorer для открытия терминала сразу в нужной папке. Пишет только 2 изолированные ветки HKCU\...\shell\AuraTerm (без прав администратора) и полностью очищает их при выключении.</div>
            </div>
            ${toggleHtml('sw-explorer-menu', !!app.state.explorerMenuRegistered)}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Скругление углов окна (Windows 11)</div>
              <div class="setting-row-desc">Опциональные мягкие скруглённые углы контура окна через нативный Windows DWM (применяется мгновенно без нагрузки).</div>
            </div>
            ${toggleHtml('sw-rounded-corners', s.roundedWindowCorners !== false)}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Восстанавливать открытые вкладки при запуске</div>
              <div class="setting-row-desc">Опционально: сохраняет список открытых вкладок (хост, протокол, закладка — без паролей) и восстанавливает их при следующем запуске программы.</div>
            </div>
            ${toggleHtml('sw-restore-tabs', !!s.restoreSessionOnStart)}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Безопасный рендеринг (откл. GPU WebView2)</div>
              <div class="setting-row-desc">Отключает аппаратное ускорение видеокарты (защита от сброса драйвера NVIDIA nvlddmkm). Применяется после перезапуска.</div>
            </div>
            ${toggleHtml('sw-disable-gpu', !!s.disableGpuAcceleration)}
          </div>
        `;
        document.getElementById('sw-language').onchange = e => {
          s.language = e.target.value;
          window.AuraI18n?.applyToDom(s.language);
          app.renderThemes?.();
          persistAll();
          renderNav();
          renderCategory();
          const chosen = (window.AuraI18n?.LANGUAGES || []).find(l => l.code === s.language);
          app.toast(`${tr('langChangedToast', 'Язык:')} ${chosen ? chosen.native : s.language}`, 'success');
        };
        document.getElementById('sw-compact-mode').onchange = e => { s.compactMode = e.target.checked; persistAll(); };
        document.getElementById('sw-ui-scale').onchange = e => {
          s.uiScale = parseFloat(e.target.value) || 1;
          persistAll();
        };
        document.getElementById('sw-ui-font').onchange = e => { s.uiFontFamily = e.target.value; persistAll(); };
        document.getElementById('sw-ui-fsize').oninput = e => {
          s.uiFontSize = parseInt(e.target.value, 10) || 13;
          document.getElementById('sw-ui-fsize-val').textContent = s.uiFontSize + 'px';
          persistAll();
        };
        document.getElementById('sw-sb-pos').onchange = e => { s.sidebarPosition = e.target.value; persistAll(); };
        document.getElementById('sw-sb-mode').onchange = e => { s.sidebarTabsMode = e.target.value; persistAll(); };
        document.getElementById('sw-tb-icons-only').onchange = e => {
          s.titlebarIconsOnly = e.target.checked;
          try { localStorage.setItem('auraterm_titlebar_icons_only', s.titlebarIconsOnly ? '1' : '0'); } catch {}
          persistAll();
        };
        document.getElementById('sw-ui-anim').onchange = e => {
          s.uiAnimations = e.target.value || 'full';
          try { localStorage.setItem('auraterm_ui_animations', s.uiAnimations); } catch {}
          persistAll();
        };
        document.getElementById('sw-pulse-active-dot').onchange = e => {
          s.pulseActiveTabDot = e.target.checked;
          try { localStorage.setItem('auraterm_pulse_active_dot', s.pulseActiveTabDot ? '1' : '0'); } catch {}
          persistAll();
        };
        document.getElementById('sw-active-tab-accent').onchange = e => {
          s.activeTabAccent = e.target.checked;
          try { localStorage.setItem('auraterm_active_tab_accent', s.activeTabAccent ? '1' : '0'); } catch {}
          persistAll();
        };
        document.getElementById('sw-show-tooltips').onchange = e => {
          s.showTooltips = e.target.checked;
          try { localStorage.setItem('auraterm_show_tooltips', s.showTooltips ? '1' : '0'); } catch {}
          persistAll();
        };
        const swSmartTabs = document.getElementById('sw-smart-tabs');
        if (swSmartTabs) swSmartTabs.onchange = e => {
          s.smartTabNotifications = e.target.checked;
          try { localStorage.setItem('auraterm_smart_tabs', e.target.checked ? '1' : '0'); } catch {}
          persistAll();
        };
        const swNotifyScope = document.getElementById('sw-notify-scope');
        if (swNotifyScope) swNotifyScope.onchange = e => {
          s.smartNotifyScope = e.target.value;
          try { localStorage.setItem('auraterm_notify_scope', s.smartNotifyScope); } catch {}
          persistAll();
        };
        const swBellMode = document.getElementById('sw-bell-mode');
        if (swBellMode) swBellMode.onchange = e => {
          s.bellMode = e.target.value;
          try { localStorage.setItem('auraterm_bell_mode', s.bellMode); } catch {}
          persistAll();
        };
        const swBellSound = document.getElementById('sw-bell-sound');
        if (swBellSound) swBellSound.onchange = e => {
          s.bellSound = e.target.value;
          try { localStorage.setItem('auraterm_bell_sound', s.bellSound); } catch {}
          persistAll();
          app.playBellChime?.(true, { sound: s.bellSound, repeat: 1 });
        };
        const swBellRepeat = document.getElementById('sw-bell-repeat');
        if (swBellRepeat) swBellRepeat.onchange = e => {
          s.bellRepeat = parseInt(e.target.value, 10) || 1;
          try { localStorage.setItem('auraterm_bell_repeat', String(s.bellRepeat)); } catch {}
          persistAll();
        };
        const swBellInterval = document.getElementById('sw-bell-interval');
        if (swBellInterval) swBellInterval.onchange = e => {
          s.bellIntervalMs = parseInt(e.target.value, 10) || 600;
          try { localStorage.setItem('auraterm_bell_interval', String(s.bellIntervalMs)); } catch {}
          persistAll();
        };
        const swBellVol = document.getElementById('sw-bell-vol');
        const swBellVolVal = document.getElementById('sw-bell-vol-val');
        if (swBellVol) {
          swBellVol.oninput = e => {
            if (swBellVolVal) swBellVolVal.textContent = e.target.value + '%';
          };
          swBellVol.onchange = e => {
            s.bellVolume = parseInt(e.target.value, 10) || 50;
            try { localStorage.setItem('auraterm_bell_volume', String(s.bellVolume)); } catch {}
            persistAll();
            app.playBellChime?.(true, { volume: s.bellVolume, repeat: 1 });
          };
        }
        const swBellTest = document.getElementById('sw-bell-test');
        if (swBellTest) swBellTest.onclick = () => {
          app.playBellChime?.(true);
        };
        const swFlashTb = document.getElementById('sw-flash-tb');
        if (swFlashTb) swFlashTb.onchange = e => {
          s.flashTaskbar = e.target.checked;
          try { localStorage.setItem('auraterm_flash_taskbar', e.target.checked ? '1' : '0'); } catch {}
          persistAll();
        };
        const swExplorerMenu = document.getElementById('sw-explorer-menu');
        if (swExplorerMenu) swExplorerMenu.onchange = async e => {
          const want = e.target.checked;
          try {
            const res = await app.rpc(want ? 'registerExplorerMenu' : 'unregisterExplorerMenu');
            app.state.explorerMenuRegistered = !!(res && res.registered);
            swExplorerMenu.checked = app.state.explorerMenuRegistered;
            app.toast(
              app.state.explorerMenuRegistered
                ? '📂 Пункт «Открыть в AuraTerm» добавлен в меню Проводника (HKCU)'
                : '🧹 Пункт Проводника удалён, ветки HKCU\\...\\AuraTerm полностью очищены',
              'success'
            );
          } catch (err) {
            swExplorerMenu.checked = !want;
            app.toast('Ошибка настройки меню Проводника: ' + (err?.message || err), 'error');
          }
        };
        document.getElementById('sw-rounded-corners').onchange = e => {
          s.roundedWindowCorners = e.target.checked;
          persistAll();
        };
        document.getElementById('sw-restore-tabs').onchange = e => {
          s.restoreSessionOnStart = e.target.checked;
          if (!s.restoreSessionOnStart) {
            s.savedTabs = [];
            try { localStorage.removeItem('auraterm_saved_tabs'); } catch {}
          } else {
            app.snapshotOpenTabs?.();
          }
          persistAll();
        };
        document.getElementById('sw-disable-gpu').onchange = e => {
          s.disableGpuAcceleration = e.target.checked;
          persistAll();
          app.toast('Режим рендеринга сохранён — перезапустите AuraTerm для применения', 'info');
        };
        return;
      }

      if (activeCat === 'term') {
        const curOv = (s.terminalSurfaceOverride || 'theme').trim();
        const isHexOv = /^#[0-9a-fA-F]{6}$/.test(curOv);
        const ovMode = isHexOv ? 'custom' : (['black', 'graphite', 'navy', 'paper'].includes(curOv) ? curOv : 'theme');
        const fontPresets = [
          { val: "'Cascadia Mono', Consolas, monospace", label: 'Cascadia Mono (Windows 11)' },
          { val: "'Cascadia Code', Consolas, monospace", label: 'Cascadia Code' },
          { val: "'JetBrains Mono', Consolas, monospace", label: 'JetBrains Mono' },
          { val: "Consolas, monospace", label: 'Consolas' },
          { val: "'Fira Code', Consolas, monospace", label: 'Fira Code' },
          { val: "'Hack', Consolas, monospace", label: 'Hack' },
          { val: "'Source Code Pro', Consolas, monospace", label: 'Source Code Pro' },
          { val: "'Ubuntu Mono', Consolas, monospace", label: 'Ubuntu Mono' },
          { val: "'Lucida Console', monospace", label: 'Lucida Console' },
          { val: "'Courier New', monospace", label: 'Courier New' }
        ];
        const curFont = s.fontFamily || fontPresets[0].val;
        const isPresetFont = fontPresets.some(f => f.val === curFont);
        let curFw = s.terminalFontWeight;
        try { if (!curFw) curFw = localStorage.getItem('auraterm_term_font_weight') || '400'; } catch { curFw = curFw || '400'; }
        let curItalic = s.terminalItalic;
        try { if (curItalic === undefined) curItalic = localStorage.getItem('auraterm_term_italic') === '1'; } catch { curItalic = false; }
        let curLs = s.letterSpacing;
        try {
          if (curLs === undefined || curLs === null) {
            const v = localStorage.getItem('auraterm_term_letter_spacing');
            curLs = v !== null ? parseFloat(v) : 0;
          }
        } catch { curLs = 0; }
        const curLh = parseFloat(s.lineHeight) || 1.25;

        contentEl.innerHTML = `
          <div>
            <div class="settings-pane-title">Терминал и шрифт</div>
            <div class="settings-pane-sub">Внешний вид командной строки (шрифт также меняется через Ctrl/Shift + Колёсико). Копирование всегда отдаёт чистый текст UTF-8 без искажений.</div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Фон консоли (отдельно от темы оболочки)</div>
              <div class="setting-row-desc">Позволяет, например, включить светлый интерфейс и оставить чёрное или тёмно-синее окно терминала.</div>
            </div>
            <div class="setting-row-ctrl" style="display:flex;gap:6px;align-items:center;">
              <select id="sw-t-surface" style="flex:1;">
                <option value="theme" ${ovMode === 'theme' ? 'selected' : ''}>Как в выбранной теме</option>
                <option value="black" ${ovMode === 'black' ? 'selected' : ''}>Чёрная (#08090C)</option>
                <option value="graphite" ${ovMode === 'graphite' ? 'selected' : ''}>Тёмный графит (#111318)</option>
                <option value="navy" ${ovMode === 'navy' ? 'selected' : ''}>Тёмно-синяя (#071929)</option>
                <option value="paper" ${ovMode === 'paper' ? 'selected' : ''}>Светлая (#F9FAFC)</option>
                <option value="custom" ${ovMode === 'custom' ? 'selected' : ''}>Свой цвет…</option>
              </select>
              <input type="color" id="sw-t-surface-color" value="${isHexOv ? curOv : '#08090C'}"
                     style="width:32px;height:32px;border:1px solid var(--border);border-radius:8px;background:transparent;cursor:pointer;padding:2px;display:${isHexOv ? '' : 'none'};" />
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Шрифт терминала</div>
              <div class="setting-row-desc">Моноширинный шрифт внутри всех вкладок и сплит-окон (можно указать любой установленный в Windows).</div>
            </div>
            <div class="setting-row-ctrl" style="display:flex;flex-direction:column;gap:6px;align-items:stretch;">
              <select id="sw-t-font">
                ${fontPresets.map(f => `<option value="${esc(f.val)}" ${curFont === f.val ? 'selected' : ''}>${esc(f.label)}</option>`).join('')}
                <option value="__custom__" ${!isPresetFont ? 'selected' : ''}>Свой шрифт Windows…</option>
              </select>
              <input id="sw-t-font-custom" class="input mono" value="${esc(curFont)}" placeholder="Например: 'DejaVu Sans Mono', monospace" style="display:${!isPresetFont ? '' : 'none'};height:30px;font-size:12px;" />
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Насыщенность шрифта (жирность)</div>
              <div class="setting-row-desc">Делает текст в консоли тоньше или жирнее только визуально — при копировании всегда сохраняется обычный чистый текст.</div>
            </div>
            <div class="setting-row-ctrl">
              <select id="sw-t-weight">
                <option value="400" ${curFw === '400' || curFw === 'normal' ? 'selected' : ''}>Обычный (400)</option>
                <option value="500" ${curFw === '500' ? 'selected' : ''}>Средний (500)</option>
                <option value="600" ${curFw === '600' ? 'selected' : ''}>Полужирный (600)</option>
                <option value="700" ${curFw === '700' || curFw === 'bold' ? 'selected' : ''}>Жирный (700)</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Курсивный шрифт в консоли</div>
              <div class="setting-row-desc">Визуальный наклон текста в терминале (на копирование и буфер обмена никак не влияет).</div>
            </div>
            ${toggleHtml('sw-t-italic', !!curItalic)}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Размер шрифта терминала</div>
              <div class="setting-row-desc">Размер символов в командной строке (10–24 px).</div>
            </div>
            <div class="setting-row-ctrl">
              <input type="range" id="sw-t-fsize" min="10" max="24" value="${s.fontSize || 14}" style="flex:1;" />
              <span id="sw-t-fsize-val" style="font-family:var(--font-mono);min-width:38px;text-align:right;">${s.fontSize || 14}px</span>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Межстрочный и межбуквенный интервал</div>
              <div class="setting-row-desc">Плотность строк и расстояние между символами для комфортного чтения таблиц и логов.</div>
            </div>
            <div class="setting-row-ctrl" style="display:flex;gap:6px;">
              <select id="sw-t-lineh" style="flex:1;" title="Высота строки">
                <option value="1.05" ${Math.abs(curLh - 1.05) < 0.04 ? 'selected' : ''}>Строки: 1.05 (плотно)</option>
                <option value="1.15" ${Math.abs(curLh - 1.15) < 0.04 ? 'selected' : ''}>Строки: 1.15</option>
                <option value="1.25" ${Math.abs(curLh - 1.25) < 0.04 ? 'selected' : ''}>Строки: 1.25 (стандарт)</option>
                <option value="1.4" ${Math.abs(curLh - 1.4) < 0.04 ? 'selected' : ''}>Строки: 1.40 (просторно)</option>
                <option value="1.55" ${Math.abs(curLh - 1.55) < 0.04 ? 'selected' : ''}>Строки: 1.55</option>
              </select>
              <select id="sw-t-lettersp" style="width:110px;" title="Межбуквенный интервал">
                <option value="0" ${Number(curLs) === 0 ? 'selected' : ''}>Буквы: 0px</option>
                <option value="0.5" ${Number(curLs) === 0.5 ? 'selected' : ''}>+0.5px</option>
                <option value="1" ${Number(curLs) === 1 ? 'selected' : ''}>+1px</option>
                <option value="1.5" ${Number(curLs) === 1.5 ? 'selected' : ''}>+1.5px</option>
                <option value="2" ${Number(curLs) === 2 ? 'selected' : ''}>+2px</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Стиль курсора</div>
              <div class="setting-row-desc">Внешний вид курсора ввода.</div>
            </div>
            <div class="setting-row-ctrl">
              <select id="sw-t-cursor">
                <option value="bar" ${s.cursorStyle === 'bar' ? 'selected' : ''}>Линия (Bar)</option>
                <option value="block" ${s.cursorStyle === 'block' ? 'selected' : ''}>Блок (Block)</option>
                <option value="underline" ${s.cursorStyle === 'underline' ? 'selected' : ''}>Подчёркивание</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Локальная оболочка по умолчанию</div>
              <div class="setting-row-desc">Запускается при открытии новой локальной вкладки.</div>
            </div>
            <div class="setting-row-ctrl">
              <select id="sw-t-shell">
                <option value="powershell.exe" ${s.defaultShell === 'powershell.exe' ? 'selected' : ''}>Windows PowerShell</option>
                <option value="cmd.exe" ${s.defaultShell === 'cmd.exe' ? 'selected' : ''}>Командная строка (CMD)</option>
                <option value="pwsh.exe" ${s.defaultShell === 'pwsh.exe' ? 'selected' : ''}>PowerShell 7 (pwsh)</option>
                <option value="wsl.exe" ${s.defaultShell === 'wsl.exe' ? 'selected' : ''}>WSL</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Мигающий курсор</div>
              <div class="setting-row-desc">Анимация мигания курсора в активном окне.</div>
            </div>
            ${toggleHtml('sw-t-blink', !!s.cursorBlink)}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Автопрокрутка при выводе</div>
              <div class="setting-row-desc">Можно также включать/ставить на паузу кнопкой ⤓ в заголовке каждого окна.</div>
            </div>
            ${toggleHtml('sw-t-autoscroll', s.autoScroll !== false)}
          </div>
        `;
        const swSurf = document.getElementById('sw-t-surface');
        const swSurfCol = document.getElementById('sw-t-surface-color');
        if (swSurf) {
          swSurf.onchange = () => {
            if (swSurf.value === 'custom') {
              if (swSurfCol) { swSurfCol.style.display = ''; s.terminalSurfaceOverride = swSurfCol.value || '#08090C'; }
            } else {
              if (swSurfCol) swSurfCol.style.display = 'none';
              s.terminalSurfaceOverride = swSurf.value;
            }
            persistAll();
            const thSel = document.getElementById('themes-term-override');
            if (thSel) thSel.value = swSurf.value;
          };
        }
        if (swSurfCol) {
          swSurfCol.oninput = () => {
            s.terminalSurfaceOverride = swSurfCol.value;
            persistAll();
          };
        }
        const swFontSel = document.getElementById('sw-t-font');
        const swFontCust = document.getElementById('sw-t-font-custom');
        if (swFontSel) {
          swFontSel.onchange = e => {
            if (e.target.value === '__custom__') {
              if (swFontCust) { swFontCust.style.display = ''; swFontCust.focus(); }
            } else {
              if (swFontCust) swFontCust.style.display = 'none';
              s.fontFamily = e.target.value;
              persistAll();
            }
          };
        }
        if (swFontCust) {
          swFontCust.onchange = () => {
            const v = swFontCust.value.trim();
            if (v) { s.fontFamily = v; persistAll(); }
          };
        }
        document.getElementById('sw-t-weight').onchange = e => {
          s.terminalFontWeight = e.target.value || '400';
          try { localStorage.setItem('auraterm_term_font_weight', s.terminalFontWeight); } catch {}
          persistAll();
        };
        document.getElementById('sw-t-italic').onchange = e => {
          s.terminalItalic = !!e.target.checked;
          try { localStorage.setItem('auraterm_term_italic', s.terminalItalic ? '1' : '0'); } catch {}
          persistAll();
        };
        document.getElementById('sw-t-lineh').onchange = e => {
          s.lineHeight = parseFloat(e.target.value) || 1.25;
          persistAll();
        };
        document.getElementById('sw-t-lettersp').onchange = e => {
          s.letterSpacing = parseFloat(e.target.value) || 0;
          try { localStorage.setItem('auraterm_term_letter_spacing', String(s.letterSpacing)); } catch {}
          persistAll();
        };
        document.getElementById('sw-t-fsize').oninput = e => {
          s.fontSize = parseInt(e.target.value, 10) || 14;
          document.getElementById('sw-t-fsize-val').textContent = s.fontSize + 'px';
          persistAll();
        };
        document.getElementById('sw-t-cursor').onchange = e => { s.cursorStyle = e.target.value; persistAll(); };
        document.getElementById('sw-t-shell').onchange = e => { s.defaultShell = e.target.value; persistAll(); };
        document.getElementById('sw-t-blink').onchange = e => { s.cursorBlink = e.target.checked; persistAll(); };
        document.getElementById('sw-t-autoscroll').onchange = e => {
          s.autoScroll = e.target.checked;
          app.setGlobalAutoScroll(s.autoScroll);
          persistAll();
        };
        return;
      }

      if (activeCat === 'input') {
        const rmb = s.rightClickAction || (s.rightClickPaste === false ? 'menu' : 'pasteSmart');
        const srmb = s.shiftRightClickAction || 'menu';
        const mmb = s.middleClickAction || 'paste';
        const pasteKey = s.pasteShortcutMode || 'ctrlV';
        const macroKey = s.macroPopupHotkey || 'Ctrl+Space';
        const macroClick = s.macroRunClickMode || 'single';

        contentEl.innerHTML = `
          <div>
            <div class="settings-pane-title">Мышь и горячие клавиши</div>
            <div class="settings-pane-sub">Переназначение кнопок мыши, вставки и запуска макросов.</div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info"><div class="setting-row-title">Правая кнопка мыши (ПКМ)</div></div>
            <div class="setting-row-ctrl" style="min-width:250px;">
              <select id="sw-rmb">
                <option value="pasteSmart" ${rmb === 'pasteSmart' ? 'selected' : ''}>Вставить (меню при выделении)</option>
                <option value="paste" ${rmb === 'paste' ? 'selected' : ''}>Всегда вставлять текст</option>
                <option value="copyOrPaste" ${rmb === 'copyOrPaste' ? 'selected' : ''}>Копировать / Вставить</option>
                <option value="menu" ${rmb === 'menu' ? 'selected' : ''}>Контекстное меню</option>
                <option value="none" ${rmb === 'none' ? 'selected' : ''}>Ничего</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info"><div class="setting-row-title">Shift + Правая кнопка</div></div>
            <div class="setting-row-ctrl" style="min-width:250px;">
              <select id="sw-srmb">
                <option value="menu" ${srmb === 'menu' ? 'selected' : ''}>Контекстное меню</option>
                <option value="paste" ${srmb === 'paste' ? 'selected' : ''}>Вставить текст</option>
                <option value="copy" ${srmb === 'copy' ? 'selected' : ''}>Копировать выделенное</option>
                <option value="macroPopup" ${srmb === 'macroPopup' ? 'selected' : ''}>Быстрое меню макросов</option>
                <option value="none" ${srmb === 'none' ? 'selected' : ''}>Ничего</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info"><div class="setting-row-title">Средняя кнопка (колёсико)</div></div>
            <div class="setting-row-ctrl" style="min-width:250px;">
              <select id="sw-mmb">
                <option value="paste" ${mmb === 'paste' ? 'selected' : ''}>Вставить текст</option>
                <option value="menu" ${mmb === 'menu' ? 'selected' : ''}>Контекстное меню</option>
                <option value="macroPopup" ${mmb === 'macroPopup' ? 'selected' : ''}>Быстрое меню макросов</option>
                <option value="clear" ${mmb === 'clear' ? 'selected' : ''}>Очистить экран</option>
                <option value="splitH" ${mmb === 'splitH' ? 'selected' : ''}>Разделить окно справа</option>
                <option value="none" ${mmb === 'none' ? 'selected' : ''}>Ничего</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info"><div class="setting-row-title">Клавиша вставки текста</div></div>
            <div class="setting-row-ctrl" style="min-width:250px;">
              <select id="sw-pkey">
                <option value="ctrlV" ${pasteKey === 'ctrlV' ? 'selected' : ''}>Ctrl+V и Ctrl+Shift+V</option>
                <option value="ctrlShiftV" ${pasteKey === 'ctrlShiftV' ? 'selected' : ''}>Только Ctrl+Shift+V</option>
                <option value="shiftInsert" ${pasteKey === 'shiftInsert' ? 'selected' : ''}>Shift+Insert и Ctrl+Shift+V</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info"><div class="setting-row-title">Запуск макроса в списке</div></div>
            <div class="setting-row-ctrl" style="min-width:250px;">
              <select id="sw-mclick">
                <option value="single" ${macroClick === 'single' ? 'selected' : ''}>Одинарный клик</option>
                <option value="double" ${macroClick === 'double' ? 'selected' : ''}>Двойной клик</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info"><div class="setting-row-title">Быстрое меню макросов</div></div>
            <div class="setting-row-ctrl" style="min-width:250px;">
              <select id="sw-mkey">
                <option value="Ctrl+Space" ${macroKey === 'Ctrl+Space' ? 'selected' : ''}>Ctrl+Space</option>
                <option value="Alt+M" ${macroKey === 'Alt+M' ? 'selected' : ''}>Alt+M</option>
                <option value="Ctrl+Shift+M" ${macroKey === 'Ctrl+Shift+M' ? 'selected' : ''}>Ctrl+Shift+M</option>
                <option value="F1" ${macroKey === 'F1' ? 'selected' : ''}>F1</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Копировать при выделении (Copy on select)</div>
              <div class="setting-row-desc">Автоматически копирует текст в буфер при выделении мышью.</div>
            </div>
            ${toggleHtml('sw-copysel', !!s.copyOnSelect)}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">⚠ Осторожная вставка (предупреждение о нескольких строках)</div>
              <div class="setting-row-desc">Показывает предпросмотр перед вставкой многострочного блока текста, чтобы случайно не выполнить опасные команды в консоли.</div>
            </div>
            ${toggleHtml('sw-warn-mlp', (() => { try { const v = localStorage.getItem('auraterm_warn_multiline_paste'); if (v !== null) return v === '1'; } catch {} return s.warnMultiLinePaste !== false; })())}
          </div>
          <div style="margin-top:8px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div>
              <div class="settings-pane-title" style="font-size:1rem;">Горячие клавиши (работают на RU и EN раскладке)</div>
              <div class="settings-pane-sub">Нажмите на кнопку справа и зажмите нужную комбинацию клавиш (Esc — отмена).</div>
            </div>
            <button class="btn" id="sw-hk-reset" style="height:30px;padding:0 10px;font-size:0.82rem;">↺ Сбросить клавиши</button>
          </div>
          ${Object.entries(app.DEFAULT_HOTKEYS || {}).map(([actId, meta]) => {
            const cur = app.getHotkeyBinding ? app.getHotkeyBinding(actId) : meta.defaultCode;
            const label = recordingActionId === actId ? 'Нажмите клавиши…' : (app.formatHotkeyDisplay ? app.formatHotkeyDisplay(cur) : cur);
            return `
              <div class="setting-row-card">
                <div class="setting-row-info">
                  <div class="setting-row-title">${esc(meta.label)}</div>
                  <div class="setting-row-desc">${esc(meta.desc)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                  <button class="hotkey-record-btn ${recordingActionId === actId ? 'recording' : ''}" data-hk-rec="${esc(actId)}">${esc(label)}</button>
                  <button class="mini-btn" data-hk-clear="${esc(actId)}" title="Отключить эту клавишу">✕</button>
                </div>
              </div>
            `;
          }).join('')}
        `;
        document.getElementById('sw-rmb').onchange = e => { s.rightClickAction = e.target.value; s.rightClickPaste = s.rightClickAction === 'pasteSmart' || s.rightClickAction === 'paste'; persistAll(); };
        document.getElementById('sw-srmb').onchange = e => { s.shiftRightClickAction = e.target.value; persistAll(); };
        document.getElementById('sw-mmb').onchange = e => { s.middleClickAction = e.target.value; persistAll(); };
        document.getElementById('sw-pkey').onchange = e => { s.pasteShortcutMode = e.target.value; persistAll(); };
        document.getElementById('sw-mclick').onchange = e => { s.macroRunClickMode = e.target.value; persistAll(); app.renderMacros(); };
        document.getElementById('sw-mkey').onchange = e => {
          s.macroPopupHotkey = e.target.value;
          if (s.customHotkeys) delete s.customHotkeys.macroPopup;
          persistAll();
          renderCategory();
        };
        document.getElementById('sw-copysel').onchange = e => { s.copyOnSelect = e.target.checked; persistAll(); };
        const swWarnMlp = document.getElementById('sw-warn-mlp');
        if (swWarnMlp) swWarnMlp.onchange = e => {
          const next = e.target.checked;
          if (!next) {
            // Confirm disabling paste protection to prevent accidental click
            e.target.checked = true;
            showSubModal(`
              <div class="modal-header">
                <div class="modal-title" style="color:var(--warning);">⚠ Отключить осторожную вставку?</div>
                <button class="mini-btn" id="mlp-off-close">✕</button>
              </div>
              <div class="modal-body" style="display:flex;flex-direction:column;gap:8px;font-size:13px;">
                <div>Если отключить эту защиту, текст с переносами строк из буфера обмена будет отправляться и <b>выполняться в консоли мгновенно</b> без окна подтверждения.</div>
                <div style="font-size:12px;color:var(--text-muted);">Вы сможете в любой момент снова включить защиту здесь же в настройках.</div>
              </div>
              <div class="modal-footer">
                <button class="btn btn-primary" id="mlp-off-cancel">Оставить включённой</button>
                <button class="btn" id="mlp-off-confirm" style="border-color:rgba(255,69,58,0.45);color:#FF6961;">Всё равно отключить</button>
              </div>
            `, '440px');
            document.getElementById('mlp-off-close').onclick = () => closeSubModal();
            document.getElementById('mlp-off-cancel').onclick = () => closeSubModal();
            document.getElementById('mlp-off-confirm').onclick = () => {
              swWarnMlp.checked = false;
              s.warnMultiLinePaste = false;
              try { localStorage.setItem('auraterm_warn_multiline_paste', '0'); } catch {}
              persistAll();
              closeSubModal();
            };
            return;
          }
          s.warnMultiLinePaste = true;
          try { localStorage.setItem('auraterm_warn_multiline_paste', '1'); } catch {}
          persistAll();
        };
        document.getElementById('sw-hk-reset').onclick = () => {
          stopHotkeyRecording();
          s.customHotkeys = {};
          s.macroPopupHotkey = 'Ctrl+Space';
          persistAll();
          renderCategory();
          app.toast('Горячие клавиши сброшены по умолчанию', 'info');
        };
        contentEl.querySelectorAll('[data-hk-rec]').forEach(btn => {
          btn.onclick = () => {
            const aid = btn.dataset.hkRec;
            if (recordingActionId === aid) {
              stopHotkeyRecording();
              renderCategory();
              return;
            }
            stopHotkeyRecording();
            recordingActionId = aid;
            window.__auratermRecordingHotkey = true;
            window.addEventListener('keydown', onRecordHotkeyDown, true);
            renderCategory();
          };
        });
        contentEl.querySelectorAll('[data-hk-clear]').forEach(btn => {
          btn.onclick = () => {
            const aid = btn.dataset.hkClear;
            stopHotkeyRecording();
            if (!s.customHotkeys) s.customHotkeys = {};
            s.customHotkeys[aid] = '';
            persistAll();
            renderCategory();
            app.toast('Горячая клавиша отключена', 'info');
          };
        });
        return;
      }

      if (activeCat === 'highlight') {
        contentEl.innerHTML = `
          <div>
            <div class="settings-pane-title">Подсветка вывода терминала</div>
            <div class="settings-pane-sub">Автоматически выделяет цветом IP-адреса, MAC-адреса, статусы и любые ваши слова.</div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Включить подсветку синтаксиса</div>
              <div class="setting-row-desc">Внутри полноэкранных редакторов (vim, nano, htop) отключается автоматически.</div>
            </div>
            ${toggleHtml('sw-hl-on', s.enableSyntaxHighlighting !== false)}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Правила подсветки (${(s.highlightRules || []).length})</div>
              <div class="setting-row-desc">Настройте цвета для IPv4, MAC, интерфейсов или добавьте свои слова через запятую.</div>
            </div>
            <button class="btn btn-primary" id="sw-open-hl">🎨 Редактор правил…</button>
          </div>
        `;
        document.getElementById('sw-hl-on').onchange = e => { s.enableSyntaxHighlighting = e.target.checked; persistAll(); };
        document.getElementById('sw-open-hl').onclick = () => openHighlightRulesModal(app);
        return;
      }

      if (activeCat === 'monitor') {
        contentEl.innerHTML = `
          <div>
            <div class="settings-pane-title">Мониторинг и логирование</div>
            <div class="settings-pane-sub">Лёгкий сбор метрик SSH-серверов и сохранение истории вывода в файлы.</div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">🚇 SSH-туннели (Local -L / Remote -R / SOCKS5 -D)</div>
              <div class="setting-row-desc">Защищённый проброс портов к БД, веб-админкам за NAT и локальный SOCKS5-прокси через ваши SSH-серверы (с поддержкой Jump Host).</div>
            </div>
            <button class="btn btn-primary" id="sw-open-tunnels">🚇 Менеджер туннелей…</button>
          </div>
          <div class="setting-row-card" style="flex-wrap:wrap;gap:8px;">
            <div class="setting-row-info" style="min-width:220px;">
              <div class="setting-row-title">🛠 Инструменты инженера (активируются по запросу)</div>
              <div class="setting-row-desc">Сервер прошивок TFTP/HTTP, генератор SSH-ключей, умные триггеры-реакции и сравнение конфигов.</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn" id="sw-open-fileserver">📡 TFTP / HTTP</button>
              <button class="btn" id="sw-open-sshkeys">🔑 SSH-ключи</button>
              <button class="btn" id="sw-open-autorespond">⚡ Триггеры</button>
              <button class="btn" id="sw-open-diff">📊 Diff</button>
              <button class="btn" id="sw-open-topology">🗺 Карта сети</button>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Мониторинг SSH-сервера / роутера</div>
              <div class="setting-row-desc">Читает /proc в памяти (< 0.1% CPU). При выключении — 0 запросов на устройство.</div>
            </div>
            ${toggleHtml('sw-mon-on', s.enableServerMonitoring !== false)}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Интервал опроса метрик</div>
              <div class="setting-row-desc">Для слабых роутеров рекомендуется 5–10 секунд.</div>
            </div>
            <div class="setting-row-ctrl">
              <select id="sw-mon-int">
                <option value="3" ${s.monitoringIntervalSec === 3 ? 'selected' : ''}>Каждые 3 сек</option>
                <option value="5" ${!s.monitoringIntervalSec || s.monitoringIntervalSec === 5 ? 'selected' : ''}>Каждые 5 сек</option>
                <option value="10" ${s.monitoringIntervalSec === 10 ? 'selected' : ''}>Каждые 10 сек</option>
                <option value="30" ${s.monitoringIntervalSec === 30 ? 'selected' : ''}>Каждые 30 сек</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Автоматический Keep-Alive (анти-разрыв сессий)</div>
              <div class="setting-row-desc">Безопасно поддерживает неактивные SSH и Telnet сессии (серверы, VPS, роутеры, коммутаторы, OLT), чтобы соединение не рвалось при простое.</div>
            </div>
            ${toggleHtml('sw-ka-on', s.enableKeepAlive !== false)}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Интервал Keep-Alive</div>
              <div class="setting-row-desc">Применяется ко всем новым подключениям (по умолчанию 60 сек).</div>
            </div>
            <div class="setting-row-ctrl">
              <select id="sw-ka-int">
                <option value="30" ${s.keepAliveIntervalSec === 30 ? 'selected' : ''}>Каждые 30 сек</option>
                <option value="60" ${(!s.keepAliveIntervalSec || s.keepAliveIntervalSec === 60) ? 'selected' : ''}>Каждые 60 сек</option>
                <option value="120" ${s.keepAliveIntervalSec === 120 ? 'selected' : ''}>Каждые 2 мин</option>
                <option value="300" ${s.keepAliveIntervalSec === 300 ? 'selected' : ''}>Каждые 5 мин</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">🔄 Авто-реконнект при обрыве связи</div>
              <div class="setting-row-desc">Если роутер/VPS перезагрузился или пропал VPN, вкладка сама переподключится с обратным отсчётом и кнопкой отмены (не дублирует Keep-Alive).</div>
            </div>
            ${toggleHtml('sw-ar-on', s.autoReconnectEnabled !== false)}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Задержка и попытки авто-реконнекта</div>
              <div class="setting-row-desc">Через сколько секунд пробовать восстановить связь и сколько попыток делать.</div>
            </div>
            <div class="setting-row-ctrl" style="gap:6px;">
              <select id="sw-ar-delay" style="width:auto;">
                ${[3, 5, 10, 15, 30].map(v => `<option value="${v}" ${(s.autoReconnectDelaySec || 5) === v ? 'selected' : ''}>Через ${v} с</option>`).join('')}
              </select>
              <select id="sw-ar-max" style="width:auto;">
                ${[3, 5, 10, 20].map(v => `<option value="${v}" ${(s.autoReconnectMaxAttempts || 5) === v ? 'selected' : ''}>${v} попыток</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Логирование всех сессий</div>
              <div class="setting-row-desc">Сохраняет чистый текстовый журнал каждой сессии в папку data/logs/.</div>
            </div>
            ${toggleHtml('sw-log-on', s.enableSessionLogging !== false)}
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Макс. файлов логов сессий</div>
              <div class="setting-row-desc">Самые старые файлы удаляются автоматически при превышении лимита.</div>
            </div>
            <div class="setting-row-ctrl">
              <select id="sw-log-max-files">
                ${[20, 50, 100, 200, 500].map(v => `<option value="${v}" ${(s.maxSessionLogFiles || 50) === v ? 'selected' : ''}>${v} файлов</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Автоудаление логов старше</div>
              <div class="setting-row-desc">Устаревшие журналы очищаются автоматически при запуске и новых сессиях.</div>
            </div>
            <div class="setting-row-ctrl">
              <select id="sw-log-max-days">
                <option value="7" ${s.maxSessionLogAgeDays === 7 ? 'selected' : ''}>7 дней</option>
                <option value="14" ${s.maxSessionLogAgeDays === 14 ? 'selected' : ''}>14 дней</option>
                <option value="30" ${(s.maxSessionLogAgeDays === undefined || s.maxSessionLogAgeDays === 30) ? 'selected' : ''}>30 дней</option>
                <option value="90" ${s.maxSessionLogAgeDays === 90 ? 'selected' : ''}>90 дней</option>
                <option value="0" ${s.maxSessionLogAgeDays === 0 ? 'selected' : ''}>Без ограничения</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Макс. размер одного лога</div>
              <div class="setting-row-desc">Защита диска, если в сессии идёт непрерывный поток вывода.</div>
            </div>
            <div class="setting-row-ctrl">
              <select id="sw-log-max-mb">
                ${[5, 10, 25, 50].map(v => `<option value="${v}" ${(s.maxSessionLogSizeMb || 10) === v ? 'selected' : ''}>${v} МБ</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Макс. записей в «Недавних подключениях»</div>
              <div class="setting-row-desc">Ограничивает список недавних хостов в боковой панели.</div>
            </div>
            <div class="setting-row-ctrl">
              <select id="sw-max-recent">
                <option value="0" ${s.maxRecentHosts === 0 ? 'selected' : ''}>Отключить (0)</option>
                <option value="10" ${s.maxRecentHosts === 10 ? 'selected' : ''}>10 записей</option>
                <option value="15" ${(s.maxRecentHosts === undefined || s.maxRecentHosts === 15) ? 'selected' : ''}>15 записей</option>
                <option value="25" ${s.maxRecentHosts === 25 ? 'selected' : ''}>25 записей</option>
                <option value="50" ${s.maxRecentHosts === 50 ? 'selected' : ''}>50 записей</option>
              </select>
            </div>
          </div>
          <div class="setting-row-card" style="flex-direction:column;align-items:stretch;gap:8px;">
            <div class="setting-row-info">
              <div class="setting-row-title">Папка для сохранения логов</div>
              <div class="setting-row-desc">Оставьте пустым для портативной папки <code>data/logs</code> рядом с программой или укажите свою директорию.</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
              <input id="sw-log-dir" class="input mono" style="flex:1;min-width:200px;height:30px;font-size:12px;" value="${esc(s.customLogsDirectory || '')}" placeholder="По умолчанию: data/logs" />
              <button class="btn" id="sw-log-dir-pick" style="height:30px;">📁 Выбрать…</button>
              <button class="btn" id="sw-log-dir-open" style="height:30px;" title="Открыть текущую папку логов в Проводнике">📂</button>
              <button class="btn" id="sw-log-dir-reset" style="height:30px;" title="Вернуть папку по умолчанию (data/logs)">↺</button>
            </div>
          </div>
          <div class="setting-row-card" style="align-items:center;gap:12px;">
            <div class="setting-row-info" style="min-width:0;flex:1;">
              <div class="setting-row-title">Локальные логи сессий</div>
              <div class="setting-row-desc" id="sw-log-stats">Подсчёт файлов логов…</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:nowrap;flex-shrink:0;align-items:center;">
              <button class="btn" id="sw-search-logs" style="white-space:nowrap;">🔍 Поиск / Просмотр</button>
              <button class="btn btn-danger" id="sw-clear-logs" style="white-space:nowrap;">🗑 Удалить все</button>
            </div>
          </div>
        `;
        const updateLogStats = async () => {
          const elStats = document.getElementById('sw-log-stats');
          if (!elStats) return;
          try {
            const st = await app.rpc('getLogStats', {});
            if (st && !st.error) {
              const mb = ((st.totalBytes || 0) / (1024 * 1024)).toFixed(2);
              elStats.textContent = `Сохранено: ${st.fileCount || 0} файл(ов) • ${mb} МБ`;
              if (st.logsDir) elStats.title = st.logsDir;
            }
          } catch {}
        };
        updateLogStats();

        const swTunBtn = document.getElementById('sw-open-tunnels');
        if (swTunBtn) swTunBtn.onclick = () => openTunnelsModal(app);
        const swFsBtn = document.getElementById('sw-open-fileserver');
        if (swFsBtn) swFsBtn.onclick = () => window.AuraProTools?.openFileServerModal(app);
        const swSkBtn = document.getElementById('sw-open-sshkeys');
        if (swSkBtn) swSkBtn.onclick = () => window.AuraProTools?.openSshKeysModal(app);
        const swArBtn = document.getElementById('sw-open-autorespond');
        if (swArBtn) swArBtn.onclick = () => window.AuraProTools?.openAutoRespondModal(app);
        const swDiffBtn = document.getElementById('sw-open-diff');
        if (swDiffBtn) swDiffBtn.onclick = () => window.AuraProTools?.openConfigDiffModal(app);
        const swTopoBtn = document.getElementById('sw-open-topology');
        if (swTopoBtn) swTopoBtn.onclick = () => window.AuraProTools?.openTopologyModal(app);
        document.getElementById('sw-mon-on').onchange = e => { s.enableServerMonitoring = e.target.checked; persistAll(); window.AuraSftpMonitor?.refreshMonitoringSettings(); };
        document.getElementById('sw-mon-int').onchange = e => { s.monitoringIntervalSec = parseInt(e.target.value, 10) || 5; persistAll(); window.AuraSftpMonitor?.refreshMonitoringSettings(); };
        document.getElementById('sw-ka-on').onchange = e => { s.enableKeepAlive = e.target.checked; persistAll(); };
        document.getElementById('sw-ka-int').onchange = e => { s.keepAliveIntervalSec = parseInt(e.target.value, 10) || 60; persistAll(); };
        document.getElementById('sw-ar-on').onchange = e => { s.autoReconnectEnabled = e.target.checked; persistAll(); };
        document.getElementById('sw-ar-delay').onchange = e => { s.autoReconnectDelaySec = parseInt(e.target.value, 10) || 5; persistAll(); };
        document.getElementById('sw-ar-max').onchange = e => { s.autoReconnectMaxAttempts = parseInt(e.target.value, 10) || 5; persistAll(); };
        document.getElementById('sw-log-on').onchange = e => { s.enableSessionLogging = e.target.checked; persistAll(); };
        document.getElementById('sw-log-max-files').onchange = e => { s.maxSessionLogFiles = parseInt(e.target.value, 10) || 50; persistAll(); setTimeout(updateLogStats, 300); };
        document.getElementById('sw-log-max-days').onchange = e => { s.maxSessionLogAgeDays = parseInt(e.target.value, 10); persistAll(); setTimeout(updateLogStats, 300); };
        document.getElementById('sw-log-max-mb').onchange = e => { s.maxSessionLogSizeMb = parseInt(e.target.value, 10) || 10; persistAll(); };
        document.getElementById('sw-max-recent').onchange = async e => {
          s.maxRecentHosts = parseInt(e.target.value, 10);
          try {
            const res = await app.rpc('saveSettings', s);
            if (res && !res.error) app.applyState(res);
          } catch {}
        };
        const logDirEl = document.getElementById('sw-log-dir');
        const applyLogDir = async newDir => {
          s.customLogsDirectory = (newDir || '').trim();
          if (logDirEl) logDirEl.value = s.customLogsDirectory;
          try {
            const res = await app.rpc('saveSettings', s);
            if (res && !res.error) app.applyState(res);
          } catch {}
          updateLogStats();
        };
        if (logDirEl) logDirEl.onchange = e => applyLogDir(e.target.value);
        const logDirPickBtn = document.getElementById('sw-log-dir-pick');
        if (logDirPickBtn) {
          logDirPickBtn.onclick = async () => {
            try {
              const res = await app.rpc('pickLogsDirectory', {});
              if (res && !res.cancelled && res.path) {
                await applyLogDir(res.path);
                app.toast('Папка для логов изменена', 'success');
              }
            } catch (err) { app.toast(err.message, 'error'); }
          };
        }
        const logDirOpenBtn = document.getElementById('sw-log-dir-open');
        if (logDirOpenBtn) {
          logDirOpenBtn.onclick = () => app.rpc('openLogsFolder', {}).catch(err => app.toast(err.message, 'error'));
        }
        const logDirResetBtn = document.getElementById('sw-log-dir-reset');
        if (logDirResetBtn) {
          logDirResetBtn.onclick = async () => {
            await applyLogDir('');
            app.toast('Возвращена папка по умолчанию (data/logs)', 'info');
          };
        }

        const searchLogsBtn = document.getElementById('sw-search-logs');
        if (searchLogsBtn) searchLogsBtn.onclick = () => openLogSearchModal(app);
        document.getElementById('sw-clear-logs').onclick = () => {
          showSubModal(`
            <div class="modal-header">
              <div class="modal-title">🗑 Очистить логи сессий?</div>
              <button class="mini-btn" id="sm-close">✕</button>
            </div>
            <div class="modal-body">
              <div style="font-size:0.93rem;line-height:1.5;">Удалить все сохранённые файлы журналов из папки <code>data/logs/</code>? (Логи открытых сейчас вкладок не пострадают.)</div>
            </div>
            <div class="modal-footer">
              <button class="btn" id="sm-cancel">Отмена</button>
              <button class="btn btn-danger" id="sm-ok">🗑 Удалить логи</button>
            </div>
          `);
          document.getElementById('sm-close').onclick = closeSubModal;
          document.getElementById('sm-cancel').onclick = closeSubModal;
          document.getElementById('sm-ok').onclick = async () => {
            try {
              const res = await app.rpc('clearSessionLogs', {});
              closeSubModal();
              updateLogStats();
              app.toast(`Удалено файлов логов: ${res?.deleted ?? 0}`, 'success');
            } catch (err) {
              app.toast(err.message, 'error');
            }
          };
        };
        return;
      }

      if (activeCat === 'security') {
        contentEl.innerHTML = `
          <div>
            <div class="settings-pane-title">Портативность, шифрование и сброс</div>
            <div class="settings-pane-sub">Все данные хранятся рядом с программой и шифруются AES-256-GCM.</div>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Папка портативных данных</div>
              <div class="setting-row-desc" style="font-family:var(--font-mono);word-break:break-all;">${esc(app.state.dataDirectory || 'data/')}</div>
            </div>
            <button class="btn" id="sw-open-data">📁 Открыть папку</button>
          </div>
          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Мастер-пароль хранилища</div>
              <div class="setting-row-desc">${s.masterPasswordEnabled ? 'Включён — при запуске программы запрашивается пароль.' : 'Отключён — мгновенный вход с портативным ключом.'}</div>
            </div>
            <button class="btn btn-primary" id="sw-open-mp">${s.masterPasswordEnabled ? '🔓 Управлять' : '🔒 Установить'}</button>
          </div>

          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Экспорт и импорт данных</div>
              <div class="setting-row-desc">Сохраните резервную копию настроек, тем, закладок IP, правил подсетей и макросов в один файл или перенесите на другой ПК.</div>
            </div>
            <div style="display:flex;gap:8px;flex-shrink:0;">
              <button class="btn" id="sw-export-data">📤 Экспорт…</button>
              <button class="btn btn-primary" id="sw-import-data">📥 Импорт…</button>
            </div>
          </div>

          <div style="height:1px;background:var(--border);margin:4px 0;"></div>

          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">Сброс только настроек</div>
              <div class="setting-row-desc">Вернёт стандартную тему, шрифты, масштаб, панель и горячие клавиши. Все ваши закладки IP, правила подсетей и макросы сохранятся.</div>
            </div>
            <button class="btn" id="sw-reset-settings">↺ Сбросить настройки</button>
          </div>

          <div class="setting-row-card">
            <div class="setting-row-info">
              <div class="setting-row-title">📥 Импорт сессий из PuTTY, MobaXterm, OpenSSH и SecureCRT</div>
              <div class="setting-row-desc">Перенесите хосты и папки из другого терминала в 1 клик (дубликаты пропускаются автоматически).</div>
            </div>
            <button class="btn btn-primary" id="sw-import-comp">📥 Импорт из терминалов…</button>
          </div>

          <div class="setting-row-card" style="border-color:rgba(240,100,100,0.35);background:rgba(240,100,100,0.05);">
            <div class="setting-row-info">
              <div class="setting-row-title" style="color:var(--danger);">Полный сброс до заводского состояния</div>
              <div class="setting-row-desc">Полностью удалит ВСЕ закладки IP, правила подсетей, макросы, свои темы, историю подключений и логи — программа станет полностью чистой.</div>
            </div>
            <button class="btn btn-danger" id="sw-factory-reset">⚠ Заводской сброс</button>
          </div>
        `;
        document.getElementById('sw-open-data').onclick = () => window.chrome?.webview?.postMessage({ action: 'openDataFolder', payload: {} });
        document.getElementById('sw-open-mp').onclick = () => openMasterPasswordModal(app);
        const swImpComp = document.getElementById('sw-import-comp');
        if (swImpComp) swImpComp.onclick = () => window.AuraProTools?.openCompetitorImportModal(app);

        document.getElementById('sw-export-data').onclick = () => {
          const bmCount = (app.state.bookmarks || []).length;
          const srCount = (app.state.subnetRules || []).length;
          const macCount = (app.state.macros || []).length;
          const thCount = (app.state.settings.customThemes || []).length;
          showSubModal(`
            <div class="modal-header">
              <div class="modal-title">📤 Экспорт данных AuraTerm</div>
              <button class="mini-btn" id="sm-close">✕</button>
            </div>
            <div class="modal-body" style="gap:10px;">
              <div style="font-size:0.88rem;color:var(--text-muted);">Выберите, какие разделы включить в файл резервной копии:</div>
              <label class="checkbox-row"><input type="checkbox" id="ex-settings" checked /> Настройки, подсветка и свои темы (${thCount})</label>
              <label class="checkbox-row"><input type="checkbox" id="ex-bm" checked /> Закладки IP (${bmCount})</label>
              <label class="checkbox-row"><input type="checkbox" id="ex-sr" checked /> Правила подсетей (${srCount})</label>
              <label class="checkbox-row"><input type="checkbox" id="ex-mac" checked /> Макросы (${macCount})</label>
              <div style="height:1px;background:var(--border);margin:2px 0;"></div>
              <label class="checkbox-row" style="padding:8px 10px;border-radius:8px;background:var(--bg);border:1px solid var(--border);">
                <input type="checkbox" id="ex-pw" checked />
                <span>Включить пароли закладок и подсетей (для переноса на другую копию AuraTerm; храните файл в надёжном месте)</span>
              </label>
            </div>
            <div class="modal-footer">
              <button class="btn" id="sm-cancel">Отмена</button>
              <button class="btn btn-primary" id="sm-ok">💾 Сохранить файл…</button>
            </div>
          `);
          document.getElementById('sm-close').onclick = closeSubModal;
          document.getElementById('sm-cancel').onclick = closeSubModal;
          document.getElementById('sm-ok').onclick = async () => {
            try {
              const res = await app.rpc('exportData', {
                includeSettings: document.getElementById('ex-settings').checked,
                includeBookmarks: document.getElementById('ex-bm').checked,
                includeSubnetRules: document.getElementById('ex-sr').checked,
                includeMacros: document.getElementById('ex-mac').checked,
                includePasswords: document.getElementById('ex-pw').checked
              });
              if (res && res.error) throw new Error(res.error);
              if (res && res.exported) {
                closeSubModal();
                app.toast(`Экспорт завершён: ${res.filePath}`, 'success');
              }
            } catch (e) {
              app.toast('Ошибка экспорта: ' + e.message, 'error');
            }
          };
        };

        document.getElementById('sw-import-data').onclick = async () => {
          try {
            const info = await app.rpc('pickImportFile', {});
            if (info && info.error) throw new Error(info.error);
            if (!info || !info.selected) return;

            showSubModal(`
              <div class="modal-header">
                <div class="modal-title">📥 Импорт из файла</div>
                <button class="mini-btn" id="sm-close">✕</button>
              </div>
              <div class="modal-body" style="gap:11px;">
                <div style="font-size:0.84rem;color:var(--text-muted);background:var(--bg);padding:8px 10px;border-radius:8px;border:1px solid var(--border);">
                  Файл: <b style="color:var(--text);font-family:var(--font-mono);">${esc(info.fileName)}</b>
                  ${info.hasPasswords ? '<br><span style="color:var(--success);">✓ Содержит пароли (будут перешифрованы ключом этого хранилища)</span>' : '<br><span>Без паролей</span>'}
                </div>

                <div style="font-size:0.86rem;font-weight:600;color:var(--text-muted);">Что импортировать:</div>
                ${info.hasSettings ? `<label class="checkbox-row"><input type="checkbox" id="im-settings" checked /> Настройки и свои темы (${info.customThemesCount || 0})</label>` : ''}
                ${info.bookmarksCount > 0 ? `<label class="checkbox-row"><input type="checkbox" id="im-bm" checked /> Закладки IP (${info.bookmarksCount})</label>` : ''}
                ${info.subnetRulesCount > 0 ? `<label class="checkbox-row"><input type="checkbox" id="im-sr" checked /> Правила подсетей (${info.subnetRulesCount})</label>` : ''}
                ${info.macrosCount > 0 ? `<label class="checkbox-row"><input type="checkbox" id="im-mac" checked /> Макросы (${info.macrosCount})</label>` : ''}

                <div style="height:1px;background:var(--border);margin:2px 0;"></div>
                <div style="font-size:0.86rem;font-weight:600;color:var(--text-muted);">Режим импорта:</div>
                <label class="checkbox-row"><input type="radio" name="im-mode" value="merge" checked /> <b>Объединить</b> — добавить новое и обновить совпадения (рекомендуется)</label>
                <label class="checkbox-row"><input type="radio" name="im-mode" value="replace" /> <b>Заменить</b> — очистить выбранные разделы и загрузить из файла</label>
              </div>
              <div class="modal-footer">
                <button class="btn" id="sm-cancel">Отмена</button>
                <button class="btn btn-primary" id="sm-ok">✓ Импортировать</button>
              </div>
            `);

            document.getElementById('sm-close').onclick = closeSubModal;
            document.getElementById('sm-cancel').onclick = closeSubModal;
            document.getElementById('sm-ok').onclick = async () => {
              const mode = document.querySelector('input[name="im-mode"]:checked')?.value || 'merge';
              try {
                const res = await app.rpc('applyImport', {
                  filePath: info.filePath,
                  mode,
                  importSettings: !!document.getElementById('im-settings')?.checked,
                  importBookmarks: !!document.getElementById('im-bm')?.checked,
                  importSubnetRules: !!document.getElementById('im-sr')?.checked,
                  importMacros: !!document.getElementById('im-mac')?.checked
                });
                if (res && !res.error) app.applyState(res);
                app.applyAllSettings();
                app.renderThemes();
                app.renderMacros();
                closeSubModal();
                renderCategory();
                app.toast('Импорт успешно выполнен!', 'success');
              } catch (e) {
                app.toast('Ошибка импорта: ' + e.message, 'error');
              }
            };
          } catch (e) {
            app.toast('Не удалось открыть файл: ' + e.message, 'error');
          }
        };

        const clearLocalUiPrefs = wipeAll => {
          try {
            const keys = ['auraterm_input_prefs', 'auraterm_seg_order'];
            if (wipeAll) keys.push('auraterm_bm_order', 'auraterm_sr_order', 'auraterm_macro_order', 'auraterm_exp_onu_vals_v1');
            keys.forEach(k => localStorage.removeItem(k));
          } catch {}
        };

        const buildDefaultSettings = preserveCustomThemes => ({
          language: 'ru',
          themeId: 'apple-termius-dark',
          fontFamily: "'Cascadia Mono', 'JetBrains Mono', Consolas, monospace",
          fontSize: 14,
          uiScale: 1.0,
          uiFontFamily: "'Segoe UI Variable', 'Segoe UI', -apple-system, sans-serif",
          uiFontSize: 13,
          sidebarPosition: 'right',
          sidebarTabsMode: 'top',
          uiAnimations: 'full',
          pulseActiveTabDot: true,
          activeTabAccent: false,
          sidebarTabOrder: ['bookmarks', 'subnets', 'macros', 'sftp', 'themes'],
          lineHeight: 1.25,
          cursorStyle: 'bar',
          cursorBlink: true,
          scrollback: 10000,
          quickConnectMode: 'Ask',
          defaultShell: 'powershell.exe',
          copyOnSelect: false,
          rightClickPaste: true,
          rightClickAction: 'pasteSmart',
          shiftRightClickAction: 'menu',
          middleClickAction: 'paste',
          pasteShortcutMode: 'ctrlV',
          macroPopupHotkey: 'Ctrl+Space',
          macroRunClickMode: 'single',
          enableSessionLogging: true,
          enableServerMonitoring: true,
          monitoringIntervalSec: 5,
          enableSyntaxHighlighting: true,
          autoScroll: true,
          highlightRules: [],
          collapsedMacroFolders: [],
          macroFolders: [],
          customThemes: preserveCustomThemes ? (app.state.settings.customThemes || []) : [],
          expOnuPortsEnabled: false,
          masterPasswordEnabled: app.state.settings.masterPasswordEnabled
        });

        document.getElementById('sw-reset-settings').onclick = () => {
          showSubModal(`
            <div class="modal-header">
              <div class="modal-title">↺ Сбросить настройки?</div>
              <button class="mini-btn" id="sm-close">✕</button>
            </div>
            <div class="modal-body">
              <div style="font-size:0.93rem;line-height:1.5;">
                Будут сброшены тема, шрифты, масштаб, положение боковой панели, горячие клавиши и правила подсветки.<br><br>
                <b>Ваши закладки IP, правила подсетей и макросы останутся нетронутыми.</b>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" id="sm-cancel">Отмена</button>
              <button class="btn btn-primary" id="sm-ok">↺ Сбросить настройки</button>
            </div>
          `);
          const smCancel = document.getElementById('sm-cancel');
          setTimeout(() => smCancel?.focus(), 30);
          document.getElementById('sm-close').onclick = closeSubModal;
          smCancel.onclick = closeSubModal;
          document.getElementById('sm-ok').onclick = async () => {
            try {
              clearLocalUiPrefs(false);
              let res = null;
              try {
                res = await app.rpc('resetSettings', {});
                if (res && res.error) throw new Error(res.error);
              } catch {
                res = await app.rpc('saveSettings', buildDefaultSettings(true));
              }
              if (res && !res.error) app.applyState(res);
              app.applyAllSettings();
              app.renderThemes();
              app.renderMacros();
              closeSubModal();
              renderCategory();
              app.toast('Настройки сброшены до стандартных', 'success');
            } catch (e) {
              app.toast(e.message, 'error');
            }
          };
        };

        document.getElementById('sw-factory-reset').onclick = () => {
          showSubModal(`
            <div class="modal-header">
              <div class="modal-title" style="color:var(--danger);">⚠ Полный сброс до заводского состояния</div>
              <button class="mini-btn" id="sm-close">✕</button>
            </div>
            <div class="modal-body" style="gap:12px;">
              <div style="font-size:0.93rem;line-height:1.55;">
                Будут <b>безвозвратно удалены</b> все сохранённые данные:
                <ul style="margin:6px 0 0 18px;color:var(--text-muted);font-size:0.88rem;line-height:1.6;">
                  <li>Все закладки IP и их пароли</li>
                  <li>Все правила автологина по подсетям</li>
                  <li>Все макросы и группы макросов</li>
                  <li>Все свои цветовые темы и настройки интерфейса</li>
                  <li>Недавние подключения и логи сессий</li>
                </ul>
              </div>
              <label class="checkbox-row" style="padding:8px 10px;border-radius:8px;background:rgba(240,100,100,0.08);border:1px solid rgba(240,100,100,0.28);">
                <input type="checkbox" id="sm-factory-confirm" />
                <span>Я понимаю, что все данные будут удалены полностью</span>
              </label>
            </div>
            <div class="modal-footer">
              <button class="btn" id="sm-cancel">Отмена</button>
              <button class="btn btn-danger" id="sm-ok" disabled style="opacity:0.45;cursor:not-allowed;">🗑 Полностью сбросить всё</button>
            </div>
          `);
          const smCancel = document.getElementById('sm-cancel');
          const smChk = document.getElementById('sm-factory-confirm');
          const smOk = document.getElementById('sm-ok');
          setTimeout(() => smCancel?.focus(), 30);
          document.getElementById('sm-close').onclick = closeSubModal;
          smCancel.onclick = closeSubModal;
          smChk.onchange = () => {
            smOk.disabled = !smChk.checked;
            smOk.style.opacity = smChk.checked ? '1' : '0.45';
            smOk.style.cursor = smChk.checked ? 'pointer' : 'not-allowed';
          };
          smOk.onclick = async () => {
            if (!smChk.checked) return;
            try {
              clearLocalUiPrefs(true);
              let res = null;
              try {
                res = await app.rpc('factoryReset', {});
                if (res && res.error) throw new Error(res.error);
              } catch {
                // Fallback if running older exe before restart
                for (const b of [...(app.state.bookmarks || [])]) {
                  try { await app.rpc('deleteBookmark', { id: b.id }); } catch {}
                }
                for (const r of [...(app.state.subnetRules || [])]) {
                  try { await app.rpc('deleteSubnetRule', { id: r.id }); } catch {}
                }
                for (const m of [...(app.state.macros || [])]) {
                  try { await app.rpc('deleteMacro', { id: m.id }); } catch {}
                }
                res = await app.rpc('saveSettings', buildDefaultSettings(false));
              }
              if (res && !res.error) app.applyState(res);
              app.applyAllSettings();
              app.renderThemes();
              app.renderMacros();
              closeSubModal();
              closeModal();
              app.toast('Программа полностью сброшена до заводского состояния', 'success');
            } catch (e) {
              app.toast(e.message, 'error');
            }
          };
        };
        return;
      }

      if (activeCat === 'experimental' && window.AuraExpOnu) {
        window.AuraExpOnu.renderSettingsCategory(contentEl, app, persistAll);
        return;
      }

      if (activeCat === 'help' && window.AuraHelpDocs) {
        window.AuraHelpDocs.renderHelpCategory(contentEl, app, pendingHelpTopic);
        pendingHelpTopic = null;
        return;
      }

      if (activeCat === 'about') {
        contentEl.innerHTML = `
          <div style="text-align:center;padding:18px 10px;display:flex;flex-direction:column;align-items:center;gap:14px;">
            <div class="brand-logo" style="width:60px;height:60px;border-radius:18px;font-size:24px;">&gt;_</div>
            <div>
              <div style="font-size:1.35rem;font-weight:700;">AuraTerm v${esc(app.state.appVersion || '2.3.0')}</div>
              <div style="font-size:0.9rem;color:var(--text-muted);margin-top:3px;">Портативный сетевой терминал, SFTP-клиент и менеджер подсетей</div>
              <div style="margin-top:10px;display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;">
                <button class="btn btn-primary" id="sw-check-upd" style="height:28px;font-size:12px;padding:0 12px;">🔄 Проверить обновления</button>
                <label class="checkbox-row" style="font-size:12px;color:var(--text-muted);">
                  <input type="checkbox" id="sw-auto-upd" ${s.checkUpdatesOnStart !== false ? 'checked' : ''} />
                  Проверять при запуске
                </label>
              </div>
            </div>
            <div style="width:100%;max-width:460px;background:var(--bg);border:1px solid var(--border);border-radius:14px;padding:16px;text-align:left;display:flex;flex-direction:column;gap:10px;">
              <div style="display:flex;justify-content:space-between;">
                <span style="color:var(--text-muted);">Разработчик</span>
                <span style="font-weight:600;">Adam Dudarov</span>
              </div>
              <div style="height:1px;background:var(--border);"></div>
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="color:var(--text-muted);">Email</span>
                <div style="display:flex;align-items:center;gap:6px;">
                  <a href="mailto:adam.dudarov@icloud.com" style="color:var(--accent);text-decoration:none;font-family:var(--font-mono);">adam.dudarov@icloud.com</a>
                  <button class="mini-btn" id="sw-copy-mail" title="Скопировать email">📋</button>
                </div>
              </div>
              <div style="height:1px;background:var(--border);"></div>
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="color:var(--text-muted);">GitHub</span>
                <div style="display:flex;align-items:center;gap:6px;">
                  <a href="https://github.com/Corvus-Malus" target="_blank" rel="noopener noreferrer" style="color:var(--accent);text-decoration:none;font-family:var(--font-mono);">github.com/Corvus-Malus</a>
                  <button class="mini-btn" id="sw-copy-github" title="Скопировать ссылку GitHub">📋</button>
                </div>
              </div>
            </div>
            ${renderDonateCardHtml('sw')}
          </div>
        `;
        document.getElementById('sw-copy-mail').onclick = () => {
          navigator.clipboard.writeText('adam.dudarov@icloud.com').catch(() => {});
          app.toast('Email скопирован: adam.dudarov@icloud.com', 'success');
        };
        const swCheckUpd = document.getElementById('sw-check-upd');
        if (swCheckUpd) swCheckUpd.onclick = () => window.AuraProTools?.checkForUpdates(app, false);
        const swAutoUpd = document.getElementById('sw-auto-upd');
        if (swAutoUpd) swAutoUpd.onchange = e => { s.checkUpdatesOnStart = e.target.checked; persistAll(); };
        const swGhBtn = document.getElementById('sw-copy-github');
        if (swGhBtn) {
          swGhBtn.onclick = () => {
            navigator.clipboard.writeText('https://github.com/Corvus-Malus').catch(() => {});
            app.toast('GitHub скопирован: https://github.com/Corvus-Malus', 'success');
          };
        }
        bindDonateCardEvents(app, 'sw');
      }
      window.AuraI18n?.translateSubtree?.(contentEl);
    }

    renderNav();
    renderCategory();
  }

  // ==================== 13. VISUAL CUSTOM THEME BUILDER ====================
  function hexToRgba(hex, alpha) {
    const clean = (hex || '#4F8CFF').replace('#', '');
    if (clean.length !== 6) return `rgba(79,140,255,${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function shiftHexBrightness(hex, delta) {
    const clean = (hex || '#1E222B').replace('#', '');
    if (clean.length !== 6) return hex || '#262B37';
    const clamp = v => Math.max(0, Math.min(255, v));
    const r = clamp(parseInt(clean.slice(0, 2), 16) + delta);
    const g = clamp(parseInt(clean.slice(2, 4), 16) + delta);
    const b = clamp(parseInt(clean.slice(4, 6), 16) + delta);
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  }

  function toHex6(val, fallback) {
    if (!val) return fallback;
    const t = val.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(t)) return t.toUpperCase();
    const m = t.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (m) {
      return '#' + [Number(m[1]), Number(m[2]), Number(m[3])].map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('').toUpperCase();
    }
    return fallback;
  }

  function openThemeBuilderModal(app, existingCustom = null) {
    const allThemes = app.getAllThemes();
    const originalThemeId = app.state.settings.themeId;
    const baseSource = existingCustom
      ? JSON.parse(JSON.stringify(existingCustom))
      : JSON.parse(JSON.stringify(allThemes.find(t => t.id === originalThemeId) || window.AURATERM_THEMES[0]));

    const draft = {
      id: existingCustom ? existingCustom.id : ('custom-' + Date.now().toString(36)),
      name: existingCustom ? existingCustom.name : 'Моя тема',
      isLight: !!baseSource.isLight,
      ui: { ...baseSource.ui },
      term: { ...baseSource.term }
    };

    let livePreviewOn = true;

    const uiFields = [
      { key: 'bg', label: 'Основной фон', def: '#111318' },
      { key: 'surface', label: 'Панели и меню', def: '#171A21' },
      { key: 'surface2', label: 'Карточки и кнопки', def: '#1E222B' },
      { key: 'accent', label: 'Акцентный цвет', def: '#4F8CFF' },
      { key: 'text', label: 'Основной текст', def: '#ECEFF4' },
      { key: 'textMuted', label: 'Вторичный текст', def: '#8E97A8' }
    ];

    const termFields = [
      { key: 'background', label: 'Фон терминала', def: '#12151C' },
      { key: 'foreground', label: 'Текст терминала', def: '#E5E9F0' },
      { key: 'cursor', label: 'Цвет курсора', def: '#4F8CFF' },
      { key: 'selectionBackground', label: 'Выделение текста', def: '#4F8CFF', isAlpha: true }
    ];

    const ansiFields = [
      { key: 'red', label: 'Красный (ошибки)', def: '#E86A6A' },
      { key: 'green', label: 'Зелёный (успех)', def: '#47C986' },
      { key: 'yellow', label: 'Жёлтый (предупр.)', def: '#E6BD5C' },
      { key: 'blue', label: 'Синий', def: '#5C9BFF' },
      { key: 'magenta', label: 'Фиолетовый', def: '#B884F4' },
      { key: 'cyan', label: 'Бирюзовый', def: '#64C7E8' },
      { key: 'white', label: 'Светлый текст', def: '#DCE3EE' },
      { key: 'brightBlack', label: 'Комментарии / серый', def: '#626D82' }
    ];

    const renderFieldRow = (section, f) => {
      const raw = section === 'ui' ? draft.ui[f.key] : draft.term[f.key];
      const hex = toHex6(raw, f.def);
      return `
        <div class="tb-color-row">
          <label for="tb-${section}-${f.key}">${f.label}</label>
          <div class="tb-color-ctrl">
            <input type="color" id="tb-${section}-${f.key}" data-sec="${section}" data-key="${f.key}" data-alpha="${f.isAlpha ? '1' : '0'}" value="${hex}" />
            <input type="text" class="tb-color-hex" id="tb-hex-${section}-${f.key}" data-sec="${section}" data-key="${f.key}" data-alpha="${f.isAlpha ? '1' : '0'}" value="${hex}" maxlength="7" />
          </div>
        </div>
      `;
    };

    showModal(`
      <div class="modal-header">
        <div class="modal-title">🎨 ${existingCustom ? 'Редактор своей темы' : 'Конструктор своей темы'}</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body" style="gap:14px;">
        <div class="form-grid">
          <div class="form-field">
            <label>Название темы</label>
            <input id="tb-name" class="input" value="${esc(draft.name)}" placeholder="Например: Моя ночная" />
          </div>
          <div class="form-field">
            <label>Взять за основу (шаблон)</label>
            <select id="tb-base">
              <option value="">— Текущие цвета —</option>
              ${allThemes.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <label class="checkbox-row">
            <input type="checkbox" id="tb-is-light" ${draft.isLight ? 'checked' : ''} />
            Светлая тема (контрастные рамки для светлого фона)
          </label>
          <label class="checkbox-row">
            <input type="checkbox" id="tb-live-preview" checked />
            Живой предпросмотр прямо на окне
          </label>
        </div>

        <!-- Mini live preview card -->
        <div class="theme-builder-preview" id="tb-preview"></div>

        <div>
          <div style="font-size:0.86rem;font-weight:600;color:var(--text-muted);margin-bottom:7px;">Цвета интерфейса</div>
          <div class="tb-color-grid">
            ${uiFields.map(f => renderFieldRow('ui', f)).join('')}
          </div>
        </div>

        <div>
          <div style="font-size:0.86rem;font-weight:600;color:var(--text-muted);margin-bottom:7px;">Цвета окна терминала</div>
          <div class="tb-color-grid">
            ${termFields.map(f => renderFieldRow('term', f)).join('')}
          </div>
        </div>

        <details>
          <summary style="cursor:pointer;font-size:0.86rem;font-weight:600;color:var(--text-muted);padding:4px 0;">Расширенная палитра терминала (8 ANSI-цветов)</summary>
          <div class="tb-color-grid" style="margin-top:8px;">
            ${ansiFields.map(f => renderFieldRow('term', f)).join('')}
          </div>
        </details>
      </div>
      <div class="modal-footer">
        <button class="btn" id="m-cancel">Отмена</button>
        <button class="btn btn-primary" id="tb-save">✓ Сохранить и применить</button>
      </div>
    `, true);

    function deriveAutoTokens() {
      const delta = draft.isLight ? -12 : 12;
      draft.ui.surfaceHover = shiftHexBrightness(toHex6(draft.ui.surface2, '#1E222B'), delta);
      draft.ui.border = draft.isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.08)';
      draft.ui.accentSoft = hexToRgba(toHex6(draft.ui.accent, '#4F8CFF'), draft.isLight ? 0.13 : 0.16);
      draft.ui.success = toHex6(draft.term.green, '#34C77B');
      draft.ui.warning = toHex6(draft.term.yellow, '#E8B949');
      draft.ui.danger = toHex6(draft.term.red, '#F06464');
      draft.term.cursorAccent = toHex6(draft.term.background, '#12151C');
      draft.term.black = toHex6(draft.ui.surface, '#1C2029');
      draft.term.brightRed = draft.term.red;
      draft.term.brightGreen = draft.term.green;
      draft.term.brightYellow = draft.term.yellow;
      draft.term.brightBlue = draft.term.blue;
      draft.term.brightMagenta = draft.term.magenta;
      draft.term.brightCyan = draft.term.cyan;
      draft.term.brightWhite = draft.isLight ? '#0F172A' : '#FFFFFF';
    }

    function updatePreview() {
      deriveAutoTokens();
      const prev = document.getElementById('tb-preview');
      if (prev) {
        const u = draft.ui;
        const t = draft.term;
        prev.style.background = u.bg;
        prev.style.color = u.text;
        prev.innerHTML = `
          <div class="tb-prev-top" style="background:${u.surface};border-color:${u.border};">
            <span style="font-weight:700;">&gt;_ ${esc(draft.name || 'Моя тема')}</span>
            <span style="padding:2px 9px;border-radius:6px;background:${u.accent};color:#fff;font-size:0.76rem;font-weight:600;">⚡ Вход</span>
          </div>
          <div class="tb-prev-body">
            <div class="tb-prev-side" style="background:${u.surface};border-color:${u.border};">
              <div class="tb-prev-card" style="background:${u.accentSoft};color:${u.accent};">★ 192.168.1.1</div>
              <div class="tb-prev-card" style="background:${u.surface2};color:${u.text};">▶ Enable</div>
              <div style="color:${u.textMuted};font-size:0.72rem;padding:2px 4px;">Группа: Сеть</div>
            </div>
            <div class="tb-prev-term" style="background:${t.background};color:${t.foreground};">
              <div><span style="color:${t.green};">root@router</span>:<span style="color:${t.blue};">~</span># ping <span style="color:${t.cyan};">192.168.1.1</span></div>
              <div>64 bytes: <span style="color:${t.green};">OK</span> • time=<span style="color:${t.yellow};">1.4 ms</span> • <span style="color:${t.red};">0% loss</span></div>
              <div><span style="background:${t.selectionBackground};padding:0 3px;">Выделенный фрагмент</span> <span style="display:inline-block;width:7px;height:13px;background:${t.cursor};vertical-align:middle;"></span></div>
            </div>
          </div>
        `;
      }
      if (livePreviewOn) {
        app.applyThemeObject(draft);
      }
    }

    function syncInputsFromDraft() {
      document.getElementById('tb-is-light').checked = !!draft.isLight;
      [...uiFields.map(f => ({ ...f, sec: 'ui' })), ...termFields.map(f => ({ ...f, sec: 'term' })), ...ansiFields.map(f => ({ ...f, sec: 'term' }))].forEach(f => {
        const raw = f.sec === 'ui' ? draft.ui[f.key] : draft.term[f.key];
        const hex = toHex6(raw, f.def);
        const ci = document.getElementById(`tb-${f.sec}-${f.key}`);
        const hi = document.getElementById(`tb-hex-${f.sec}-${f.key}`);
        if (ci) ci.value = hex;
        if (hi) hi.value = hex;
      });
      updatePreview();
    }

    document.getElementById('tb-name').oninput = e => {
      draft.name = e.target.value;
      updatePreview();
    };

    document.getElementById('tb-base').onchange = e => {
      const id = e.target.value;
      if (!id) return;
      const src = allThemes.find(t => t.id === id);
      if (!src) return;
      draft.isLight = !!src.isLight;
      draft.ui = { ...src.ui };
      draft.term = { ...src.term };
      syncInputsFromDraft();
    };

    document.getElementById('tb-is-light').onchange = e => {
      draft.isLight = e.target.checked;
      updatePreview();
    };

    document.getElementById('tb-live-preview').onchange = e => {
      livePreviewOn = e.target.checked;
      if (livePreviewOn) app.applyThemeObject(draft);
      else app.applyTheme(originalThemeId);
    };

    const setColorValue = (sec, key, hex, isAlpha) => {
      const val = isAlpha ? hexToRgba(hex, 0.30) : hex;
      if (sec === 'ui') draft.ui[key] = val;
      else draft.term[key] = val;
      updatePreview();
    };

    document.querySelectorAll('.tb-color-ctrl input[type="color"]').forEach(ci => {
      ci.oninput = () => {
        const sec = ci.dataset.sec;
        const key = ci.dataset.key;
        const isAlpha = ci.dataset.alpha === '1';
        const hex = ci.value.toUpperCase();
        const hi = document.getElementById(`tb-hex-${sec}-${key}`);
        if (hi) hi.value = hex;
        setColorValue(sec, key, hex, isAlpha);
      };
    });

    document.querySelectorAll('.tb-color-hex').forEach(hi => {
      hi.oninput = () => {
        const sec = hi.dataset.sec;
        const key = hi.dataset.key;
        const isAlpha = hi.dataset.alpha === '1';
        const val = hi.value.trim();
        if (/^#[0-9a-fA-F]{6}$/.test(val)) {
          const hex = val.toUpperCase();
          const ci = document.getElementById(`tb-${sec}-${key}`);
          if (ci) ci.value = hex;
          setColorValue(sec, key, hex, isAlpha);
        }
      };
    });

    const cancelAndRevert = () => {
      app.applyTheme(originalThemeId);
      closeModal();
    };

    document.getElementById('m-close').onclick = cancelAndRevert;
    document.getElementById('m-cancel').onclick = cancelAndRevert;
    const bd = document.getElementById('modal-backdrop');
    bd.onclick = e => { if (e.target === bd) cancelAndRevert(); };

    document.getElementById('tb-save').onclick = () => {
      const name = document.getElementById('tb-name').value.trim();
      if (!name) { app.toast('Введите название темы.', 'warning'); return; }
      draft.name = name;
      deriveAutoTokens();

      if (!Array.isArray(app.state.settings.customThemes)) app.state.settings.customThemes = [];
      const idx = app.state.settings.customThemes.findIndex(t => t.id === draft.id);
      if (idx >= 0) app.state.settings.customThemes[idx] = draft;
      else app.state.settings.customThemes.push(draft);

      app.state.settings.themeId = draft.id;
      app.applyTheme(draft.id);
      app.renderThemes();
      app.saveSettingsDebounced();
      closeModal();
      app.toast(`Тема «${draft.name}» сохранена и применена`, 'success');
    };

    updatePreview();
  }

  // ==================== 14. WORKSPACE PROFILES MANAGER ====================
  function openProfilesModal(app) {
    const colors = ['#4F8CFF', '#34C77B', '#E8B949', '#F2994A', '#F06464', '#B47CFF', '#5AC8FA', '#EC4899'];
    let newColor = '#34C77B';

    function render() {
      const profiles = app.getProfiles ? app.getProfiles() : [{ id: 'default', name: 'Основной', color: '#4F8CFF' }];
      const activeId = (app.getActiveProfileId ? app.getActiveProfileId() : 'default').toLowerCase();

      const statsFor = pid => {
        const low = pid.toLowerCase();
        const bms = (app.state.bookmarks || []).filter(b => ((b.profileId || 'default').toLowerCase() === low)).length;
        const srs = (app.state.subnetRules || []).filter(r => ((r.profileId || 'default').toLowerCase() === low)).length;
        const mcs = (app.state.macros || []).filter(m => ((m.profileId || 'default').toLowerCase() === low)).length;
        return `Закладок: ${bms} · Подсетей: ${srs} · Макросов: ${mcs}`;
      };

      showModal(`
        <div class="modal-header">
          <div class="modal-title">Профили рабочего пространства</div>
          <button class="mini-btn" id="m-close">✕</button>
        </div>
        <div class="modal-body" style="gap:12px;">
          <div style="font-size:0.86rem;color:var(--text-muted);background:var(--surface2);padding:9px 11px;border-radius:10px;">
            У каждого профиля свой отдельный набор <b>закладок IP, правил подсетей и макросов</b>. Переключайтесь между работой, филиалами или домом в один клик.
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;max-height:260px;overflow-y:auto;">
            ${profiles.map(p => {
              const isAct = p.id.toLowerCase() === activeId;
              const isDef = p.id.toLowerCase() === 'default';
              return `
                <div class="setting-row-card" style="padding:10px 12px;${isAct ? 'border-color:var(--accent);background:var(--accent-soft);' : ''}">
                  <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
                    <span class="profile-dot" style="width:12px;height:12px;background:${esc(p.color || '#4F8CFF')};"></span>
                    <div style="min-width:0;">
                      <div style="font-weight:600;display:flex;align-items:center;gap:6px;">
                        <span>${esc(p.name)}</span>
                        ${isAct ? '<span class="pill green">Активный</span>' : ''}
                      </div>
                      <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">${statsFor(p.id)}</div>
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
                    ${!isAct ? `<button class="btn" data-pf-use="${esc(p.id)}" style="height:28px;padding:0 10px;font-size:0.82rem;">Выбрать</button>` : ''}
                    <button class="mini-btn" data-pf-edit="${esc(p.id)}" title="Переименовать">✎</button>
                    ${!isDef ? `<button class="mini-btn del" data-pf-del="${esc(p.id)}" title="Удалить профиль">✕</button>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div style="border-top:1px solid var(--border);padding-top:12px;display:flex;flex-direction:column;gap:8px;">
            <div style="font-weight:600;font-size:0.9rem;">Создать новый профиль</div>
            <div style="display:flex;gap:8px;align-items:center;">
              <input id="pf-new-name" class="input" style="flex:1;" placeholder="Например: Филиал №2, Клиент X, Домашний…" />
              <button class="btn btn-primary" id="pf-create-btn">＋ Создать</button>
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              <span style="font-size:0.8rem;color:var(--text-muted);">Цвет:</span>
              ${colors.map(c => `<button type="button" class="color-swatch ${c === newColor ? 'selected' : ''}" data-pf-col="${c}" style="background:${c};width:20px;height:20px;"></button>`).join('')}
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-primary" id="m-cancel">Готово</button>
        </div>
      `);

      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('m-cancel').onclick = closeModal;

      document.querySelectorAll('[data-pf-col]').forEach(sw => {
        sw.onclick = () => {
          newColor = sw.dataset.pfCol;
          document.querySelectorAll('[data-pf-col]').forEach(x => x.classList.toggle('selected', x === sw));
        };
      });

      document.querySelectorAll('[data-pf-use]').forEach(btn => {
        btn.onclick = () => {
          app.switchProfile(btn.dataset.pfUse);
          render();
        };
      });

      document.querySelectorAll('[data-pf-edit]').forEach(btn => {
        btn.onclick = () => {
          const prof = profiles.find(x => x.id === btn.dataset.pfEdit);
          if (!prof) return;
          let editColor = prof.color || '#4F8CFF';
          const sub = subBackdrop();
          sub.innerHTML = `
            <div class="modal" style="max-width:420px;">
              <div class="modal-header">
                <div class="modal-title">Редактировать профиль</div>
                <button class="mini-btn" id="sm-close">✕</button>
              </div>
              <div class="modal-body" style="gap:12px;">
                <div class="form-field">
                  <label>Название профиля</label>
                  <input id="pf-edit-name" class="input" value="${esc(prof.name)}" />
                </div>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                  <span style="font-size:0.84rem;color:var(--text-muted);">Цвет:</span>
                  ${colors.map(c => `<button type="button" class="color-swatch ${c.toLowerCase() === editColor.toLowerCase() ? 'selected' : ''}" data-pfe-col="${c}" style="background:${c};"></button>`).join('')}
                </div>
              </div>
              <div class="modal-footer">
                <button class="btn" id="sm-cancel">Отмена</button>
                <button class="btn btn-primary" id="sm-ok">Сохранить</button>
              </div>
            </div>
          `;
          sub.classList.remove('hidden');
          sub.onclick = e => { if (e.target === sub) closeSubModal(); };
          document.getElementById('sm-close').onclick = closeSubModal;
          document.getElementById('sm-cancel').onclick = closeSubModal;
          sub.querySelectorAll('[data-pfe-col]').forEach(sw => {
            sw.onclick = () => {
              editColor = sw.dataset.pfeCol;
              sub.querySelectorAll('[data-pfe-col]').forEach(x => x.classList.toggle('selected', x === sw));
            };
          });
          const saveEdit = async () => {
            const val = (document.getElementById('pf-edit-name')?.value || '').trim();
            if (!val) { app.toast('Введите название профиля', 'warning'); return; }
            closeSubModal();
            try {
              const res = await app.rpc('saveProfile', { id: prof.id, name: val, color: editColor });
              if (res && res.error) throw new Error(res.error);
              app.applyState(res);
              render();
              app.toast(`Профиль «${val}» обновлён`, 'success');
            } catch (e) { app.toast(e.message, 'error'); }
          };
          document.getElementById('sm-ok').onclick = saveEdit;
          const inp = document.getElementById('pf-edit-name');
          inp.focus();
          inp.select();
          inp.onkeydown = e => { if (e.key === 'Enter') saveEdit(); };
        };
      });

      document.querySelectorAll('[data-pf-del]').forEach(btn => {
        btn.onclick = () => {
          const prof = profiles.find(x => x.id === btn.dataset.pfDel);
          if (!prof) return;
          const sub = subBackdrop();
          sub.innerHTML = `
            <div class="modal" style="max-width:440px;">
              <div class="modal-header">
                <div class="modal-title">Удалить профиль «${esc(prof.name)}»?</div>
                <button class="mini-btn" id="sm-close">✕</button>
              </div>
              <div class="modal-body" style="gap:10px;">
                <div style="font-size:0.9rem;color:var(--text-muted);">
                  По умолчанию все закладки, подсети и макросы этого профиля безопасно перенесутся в профиль <b>«Основной»</b>.
                </div>
                <label class="checkbox-row" style="font-size:0.86rem;color:var(--danger);">
                  <input type="checkbox" id="pf-del-items" />
                  Также безвозвратно удалить закладки, подсети и макросы этого профиля
                </label>
              </div>
              <div class="modal-footer">
                <button class="btn" id="sm-cancel">Отмена</button>
                <button class="btn btn-danger" id="sm-ok">🗑 Удалить профиль</button>
              </div>
            </div>
          `;
          sub.classList.remove('hidden');
          sub.onclick = e => { if (e.target === sub) closeSubModal(); };
          document.getElementById('sm-close').onclick = closeSubModal;
          document.getElementById('sm-cancel').onclick = closeSubModal;
          document.getElementById('sm-cancel').focus();
          document.getElementById('sm-ok').onclick = async () => {
            const delItems = !!document.getElementById('pf-del-items').checked;
            closeSubModal();
            try {
              const res = await app.rpc('deleteProfile', { id: prof.id, deleteItems: delItems });
              if (res && res.error) throw new Error(res.error);
              app.applyState(res);
              render();
              app.toast(`Профиль «${prof.name}» удалён`, 'info');
            } catch (e) { app.toast(e.message, 'error'); }
          };
        };
      });

      const createFn = async () => {
        const name = (document.getElementById('pf-new-name')?.value || '').trim();
        if (!name) { app.toast('Введите название нового профиля', 'warning'); return; }
        try {
          const res = await app.rpc('saveProfile', { name, color: newColor, activate: true });
          if (res && res.error) throw new Error(res.error);
          app.applyState(res);
          render();
          app.toast(`Создан и активирован профиль «${name}»`, 'success');
        } catch (e) { app.toast(e.message, 'error'); }
      };
      document.getElementById('pf-create-btn').onclick = createFn;
      document.getElementById('pf-new-name').onkeydown = e => { if (e.key === 'Enter') createFn(); };
    }

    render();
  }

  // ==================== LOG SEARCH MODAL ====================
  function openLogSearchModal(app) {
    let syntaxEnabled = app.state.settings.enableSyntaxHighlighting !== false;
    let wrapEnabled = false;
    let isFullscreen = false;
    let listHidden = false;
    let lastPreviewData = null;
    let lastTargetLine = 0;

    showModal(`
      <div class="modal-header log-drag-hdr" style="cursor:move;user-select:none;" title="Потяните за шапку, чтобы переместить окно">
        <div class="modal-title">🔍 Поиск и просмотр логов сессий</div>
        <div style="display:flex;align-items:center;gap:4px;">
          <button class="mini-btn" id="log-toggle-list" title="Скрыть / показать список файлов слева (только просмотр лога)">◫</button>
          <button class="mini-btn" id="log-toggle-full" title="Развернуть на весь экран / вернуть обычный размер">⤢</button>
          <button class="mini-btn" id="m-close" title="Закрыть">✕</button>
        </div>
      </div>
      <div class="modal-body log-modal-body" style="gap:10px;flex:1;min-height:0;overflow:hidden;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;flex-shrink:0;">
          <input id="log-q" class="input" style="flex:1;min-width:200px;" placeholder="Текст, IP, MAC, ошибка или команда..." autocomplete="off" />
          <input id="log-file-filter" class="input" style="width:170px;" placeholder="Фильтр файла (хост/дата)" autocomplete="off" />
          <label class="checkbox-row" style="gap:5px;white-space:nowrap;" title="Искать как регулярное выражение (RegExp)">
            <input type="checkbox" id="log-regex" />
            <span><code>.*</code> Regex</span>
          </label>
          <button class="btn btn-primary" id="log-run-btn">Найти</button>
        </div>
        <div id="log-status" style="font-size:12px;color:var(--text-muted);flex-shrink:0;">Загрузка списка логов…</div>
        <div class="log-search-split" id="log-split">
          <div class="log-search-list" id="log-results"></div>
          <div class="log-preview-box">
            <div class="log-preview-hdr">
              <span id="log-preview-title" style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;flex:1;">Выберите совпадение или файл</span>
              <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
                <button type="button" class="log-tool-btn ${syntaxEnabled ? 'active' : ''}" id="log-syntax-btn" title="Подсветка синтаксиса (использует ваши правила IP, MAC, ошибок и своих слов)">🎨 Подсветка</button>
                <button type="button" class="log-tool-btn" id="log-wrap-btn" title="Включить / выключить перенос длинных строк по словам">↩ Перенос</button>
                <button type="button" class="btn" id="log-copy-btn" style="height:26px;padding:0 9px;font-size:11.5px;display:none;">📋 Копировать</button>
              </div>
            </div>
            <pre class="log-preview-body mono" id="log-preview-body">Нажмите на любую строку или файл слева, чтобы посмотреть контекст лога.</pre>
          </div>
        </div>
      </div>
      <div class="modal-footer" style="flex-shrink:0;">
        <span style="margin-right:auto;font-size:11.5px;color:var(--text-muted);">Окно можно перетаскивать за шапку и растягивать за правый нижний угол</span>
        <button class="btn" id="m-cancel">Закрыть</button>
      </div>
    `, true);

    const modalEl = document.querySelector('#modal-backdrop .modal');
    if (modalEl) modalEl.classList.add('log-viewer-modal');

    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    const aboutUpdBtn = document.getElementById('about-check-upd');
    if (aboutUpdBtn) aboutUpdBtn.onclick = () => window.AuraProTools?.checkForUpdates(app, false);

    const qEl = document.getElementById('log-q');
    const fileFilterEl = document.getElementById('log-file-filter');
    const regexEl = document.getElementById('log-regex');
    const statusEl = document.getElementById('log-status');
    const splitEl = document.getElementById('log-split');
    const resultsEl = document.getElementById('log-results');
    const previewTitleEl = document.getElementById('log-preview-title');
    const previewBodyEl = document.getElementById('log-preview-body');
    const copyBtn = document.getElementById('log-copy-btn');
    const syntaxBtn = document.getElementById('log-syntax-btn');
    const wrapBtn = document.getElementById('log-wrap-btn');
    const toggleListBtn = document.getElementById('log-toggle-list');
    const toggleFullBtn = document.getElementById('log-toggle-full');
    const dragHdr = document.querySelector('.log-drag-hdr');

    // Drag modal freely by header (when not fullscreen)
    if (dragHdr && modalEl) {
      let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
      dragHdr.addEventListener('mousedown', e => {
        if (isFullscreen || e.target.closest('button')) return;
        dragging = true;
        const rect = modalEl.getBoundingClientRect();
        sx = e.clientX; sy = e.clientY;
        ox = rect.left; oy = rect.top;
        modalEl.style.position = 'fixed';
        modalEl.style.margin = '0';
        modalEl.style.left = ox + 'px';
        modalEl.style.top = oy + 'px';
        e.preventDefault();
      });
      const onMove = e => {
        if (!dragging) return;
        const nx = Math.max(8, Math.min(window.innerWidth - 120, ox + (e.clientX - sx)));
        const ny = Math.max(8, Math.min(window.innerHeight - 80, oy + (e.clientY - sy)));
        modalEl.style.left = nx + 'px';
        modalEl.style.top = ny + 'px';
      };
      const onUp = () => { dragging = false; };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
      const origClose = closeModal;
      const cleanupDrag = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      document.getElementById('m-close').onclick = () => { cleanupDrag(); origClose(); };
      document.getElementById('m-cancel').onclick = () => { cleanupDrag(); origClose(); };
    }

    if (toggleListBtn) {
      toggleListBtn.onclick = () => {
        listHidden = !listHidden;
        splitEl.classList.toggle('list-hidden', listHidden);
        toggleListBtn.classList.toggle('active', listHidden);
      };
    }

    if (toggleFullBtn && modalEl) {
      toggleFullBtn.onclick = () => {
        isFullscreen = !isFullscreen;
        modalEl.classList.toggle('log-fullscreen', isFullscreen);
        if (isFullscreen) {
          modalEl.style.position = '';
          modalEl.style.left = '';
          modalEl.style.top = '';
          modalEl.style.width = '';
          modalEl.style.height = '';
        }
        toggleFullBtn.classList.toggle('active', isFullscreen);
      };
    }

    let lastPreviewPlain = '';

    function fmtSize(bytes) {
      if (bytes < 1024) return `${bytes} Б`;
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
      return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
    }

    function compileLogHighlightRules() {
      const compiled = [];
      const rules = (app.state.settings && app.state.settings.highlightRules) || [];
      for (const r of rules) {
        if (!r || !r.enabled || !r.pattern) continue;
        try {
          compiled.push({
            rx: new RegExp(r.pattern, 'gi'),
            style: `color:${esc(r.color || '#64D2FF')};${r.bold ? 'font-weight:700;' : ''}`
          });
        } catch {}
      }
      return compiled;
    }

    function highlightText(raw, query, isRegex, compiledSyntax) {
      let tokens = [{ text: raw, style: '', mark: false }];

      // 1. Optional syntax highlighting rules (IPv4, MAC, errors, custom words)
      if (compiledSyntax && compiledSyntax.length) {
        for (const rule of compiledSyntax) {
          const next = [];
          for (const tk of tokens) {
            if (tk.style) { next.push(tk); continue; }
            rule.rx.lastIndex = 0;
            let last = 0, m, guard = 0;
            while ((m = rule.rx.exec(tk.text)) !== null && guard++ < 60) {
              if (!m[0]) { rule.rx.lastIndex++; continue; }
              if (m.index > last) next.push({ text: tk.text.slice(last, m.index), style: '', mark: false });
              next.push({ text: m[0], style: rule.style, mark: false });
              last = m.index + m[0].length;
            }
            if (last < tk.text.length) next.push({ text: tk.text.slice(last), style: '', mark: false });
          }
          tokens = next;
        }
      }

      // 2. Search query highlight on top
      if (query) {
        try {
          const safeRx = isRegex
            ? new RegExp(query, 'gi')
            : new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
          const next = [];
          for (const tk of tokens) {
            safeRx.lastIndex = 0;
            let last = 0, m, guard = 0;
            while ((m = safeRx.exec(tk.text)) !== null && guard++ < 50) {
              if (!m[0]) { safeRx.lastIndex++; continue; }
              if (m.index > last) next.push({ text: tk.text.slice(last, m.index), style: tk.style, mark: false });
              next.push({ text: m[0], style: tk.style, mark: true });
              last = m.index + m[0].length;
            }
            if (last < tk.text.length) next.push({ text: tk.text.slice(last), style: tk.style, mark: false });
          }
          tokens = next;
        } catch {}
      }

      return tokens.map(tk => {
        const safe = esc(tk.text);
        if (tk.mark && tk.style) return `<mark class="log-hl" style="${tk.style}">${safe}</mark>`;
        if (tk.mark) return `<mark class="log-hl">${safe}</mark>`;
        if (tk.style) return `<span style="${tk.style}">${safe}</span>`;
        return safe;
      }).join('');
    }

    function renderLoadedPreview() {
      if (!lastPreviewData) return;
      const res = lastPreviewData;
      const query = qEl.value.trim();
      const isRegex = !!regexEl.checked;
      const compiledSyntax = syntaxEnabled ? compileLogHighlightRules() : null;
      const lines = res.lines || [];
      previewBodyEl.classList.toggle('wrap', wrapEnabled);
      previewBodyEl.innerHTML = lines.map(l => {
        const isHit = lastTargetLine > 0 && l.n === lastTargetLine;
        return `<div class="log-line ${isHit ? 'hit' : ''}" data-ln="${l.n}"><span class="log-ln">${l.n}</span><span class="log-lt">${highlightText(l.text, query, isRegex, compiledSyntax)}</span></div>`;
      }).join('') || '<div class="empty-hint">Файл пуст.</div>';
      const hitEl = previewBodyEl.querySelector('.log-line.hit');
      if (hitEl) hitEl.scrollIntoView({ block: 'center' });
    }

    if (syntaxBtn) {
      syntaxBtn.onclick = () => {
        syntaxEnabled = !syntaxEnabled;
        syntaxBtn.classList.toggle('active', syntaxEnabled);
        renderLoadedPreview();
      };
    }

    if (wrapBtn) {
      wrapBtn.onclick = () => {
        wrapEnabled = !wrapEnabled;
        wrapBtn.classList.toggle('active', wrapEnabled);
        previewBodyEl.classList.toggle('wrap', wrapEnabled);
      };
    }

    async function openPreview(fileName, targetLine = 0) {
      previewTitleEl.textContent = targetLine > 0 ? `${fileName} (строка ${targetLine})` : fileName;
      previewBodyEl.textContent = 'Чтение файла…';
      copyBtn.style.display = 'none';
      try {
        const res = await app.rpc('readSessionLog', { fileName, aroundLine: targetLine, maxLines: 220 });
        if (res && res.error) throw new Error(res.error);
        const lines = res.lines || [];
        lastPreviewData = res;
        lastTargetLine = targetLine;
        lastPreviewPlain = lines.map(l => l.text).join('\n');
        previewTitleEl.textContent = `${res.fileName} · строки ${res.startLine}–${res.endLine} из ${res.totalLines} (${fmtSize(res.sizeBytes || 0)})`;
        copyBtn.style.display = lines.length ? '' : 'none';
        renderLoadedPreview();
      } catch (e) {
        previewBodyEl.textContent = 'Ошибка чтения лога: ' + e.message;
      }
    }

    copyBtn.onclick = async () => {
      const sel = window.getSelection ? window.getSelection() : null;
      const selText = (sel && sel.rangeCount > 0 && previewBodyEl.contains(sel.anchorNode))
        ? sel.toString()
        : '';
      const toCopy = selText || lastPreviewPlain;
      if (!toCopy) return;
      try {
        await navigator.clipboard.writeText(toCopy);
        app.toast(selText ? 'Выделенный фрагмент скопирован' : 'Весь лог скопирован', 'success');
      } catch {
        app.toast('Не удалось скопировать в буфер', 'error');
      }
    };

    async function runSearch() {
      const query = qEl.value.trim();
      const fileFilter = fileFilterEl.value.trim();
      const useRegex = !!regexEl.checked;
      statusEl.textContent = 'Поиск…';
      try {
        const res = await app.rpc('searchSessionLogs', { query, useRegex, fileFilter, maxMatches: 200 });
        if (res && res.error) throw new Error(res.error);

        if (!query) {
          const files = res.files || [];
          statusEl.textContent = files.length
            ? `Сохранённых логов: ${res.totalFiles || files.length}. Введите запрос для поиска или выберите файл для просмотра.`
            : 'Файлов логов пока нет (включите логирование сессий в настройках).';
          if (!files.length) {
            resultsEl.innerHTML = `<div class="empty-hint">В папке <code>data/logs</code> пока нет записей.</div>`;
            return;
          }
          resultsEl.innerHTML = files.map(f => `
            <div class="log-res-item" data-file="${esc(f.fileName)}" data-line="0">
              <div class="log-res-top">
                <span class="log-res-file">${esc(f.fileName)}</span>
                <div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
                  <span class="log-res-meta">${fmtSize(f.sizeBytes || 0)}</span>
                  <button type="button" class="mini-btn del log-del-btn" data-del-file="${esc(f.fileName)}" title="Удалить этот файл лога с диска" style="width:22px;height:22px;font-size:11px;">✕</button>
                </div>
              </div>
              <div class="log-res-meta">${esc(f.modifiedUtc || '')}</div>
            </div>
          `).join('');
          resultsEl.querySelectorAll('.log-del-btn').forEach(delBtn => {
            delBtn.onclick = async e => {
              e.stopPropagation();
              const fn = delBtn.dataset.delFile;
              try {
                await app.rpc('deleteSessionLog', { fileName: fn });
                app.toast(`Файл ${fn} удалён`, 'info');
                runSearch();
              } catch (err) {
                app.toast('Не удалось удалить (возможно, сессия ещё открыта)', 'warning');
              }
            };
          });
        } else {
          const matches = res.matches || [];
          statusEl.textContent = matches.length
            ? `Найдено совпадений: ${matches.length}${res.truncated ? ' (показаны первые 200)' : ''} в ${res.matchedFileCount || 0} из ${res.totalFiles || 0} файлов`
            : `Совпадений не найдено (проверено файлов: ${res.totalFiles || 0})`;
          if (!matches.length) {
            resultsEl.innerHTML = `<div class="empty-hint">По запросу «${esc(query)}» ничего не найдено.</div>`;
            return;
          }
          resultsEl.innerHTML = matches.map(m => `
            <div class="log-res-item" data-file="${esc(m.fileName)}" data-line="${m.lineNumber}">
              <div class="log-res-top">
                <span class="log-res-file">${esc(m.fileName)}</span>
                <span class="log-res-meta">стр. ${m.lineNumber}</span>
              </div>
              <div class="log-res-line mono">${highlightText(m.line || '', query, useRegex)}</div>
            </div>
          `).join('');
        }

        resultsEl.querySelectorAll('.log-res-item').forEach(el => {
          el.onclick = () => {
            resultsEl.querySelectorAll('.log-res-item.active').forEach(x => x.classList.remove('active'));
            el.classList.add('active');
            openPreview(el.dataset.file, parseInt(el.dataset.line, 10) || 0);
          };
        });
      } catch (e) {
        statusEl.textContent = 'Ошибка поиска: ' + e.message;
        resultsEl.innerHTML = `<div class="empty-hint">${esc(e.message)}</div>`;
      }
    }

    document.getElementById('log-run-btn').onclick = runSearch;
    qEl.onkeydown = e => { if (e.key === 'Enter') runSearch(); };
    fileFilterEl.onkeydown = e => { if (e.key === 'Enter') runSearch(); };
    setTimeout(() => qEl.focus(), 30);
    runSearch();
  }

  // ==================== 16. SSH TUNNELS MANAGER MODAL ====================
  function openTunnelsModal(app) {
    const sshBookmarks = (app.state.bookmarks || []).filter(b => b.protocol === 'Ssh');
    let editingId = null;

    showModal(`
      <div class="modal-header">
        <div class="modal-title">🚇 Менеджер SSH-туннелей (Port Forwarding & SOCKS5)</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body" style="gap:12px;">
        <div style="font-size:12px;color:var(--text-muted);line-height:1.45;background:var(--surface2);border:1px solid var(--border);border-radius:10px;padding:9px 12px;">
          <b>Local (-L)</b> — проброс удалённого порта на ваш ПК (например, <code>127.0.0.1:8080 → 10.0.0.5:80</code>). &nbsp;
          <b>Remote (-R)</b> — проброс вашего порта на сервер. &nbsp;
          <b>SOCKS5 (-D)</b> — защищённый прокси через SSH-сервер.
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div style="font-size:12.5px;font-weight:600;" id="tun-count-lbl">Сохранённые туннели</div>
          <button class="btn btn-primary" id="tun-new-btn" style="height:30px;padding:0 12px;">＋ Новый туннель</button>
        </div>
        <div id="tun-list" style="display:flex;flex-direction:column;gap:8px;max-height:290px;overflow-y:auto;"></div>
        <div id="tun-editor" style="display:none;background:var(--surface2);border:1px solid var(--border);border-radius:12px;padding:12px 14px;flex-direction:column;gap:10px;">
          <div style="font-weight:600;font-size:13px;" id="tun-ed-title">Новый SSH-туннель</div>
          <div class="form-grid">
            <div class="form-field">
              <label>Название</label>
              <input id="tun-name" class="input" placeholder="Например: Админка OLT или SOCKS5 VPS" />
            </div>
            <div class="form-field">
              <label>SSH-сервер (из закладок)</label>
              <select id="tun-bm">
                <option value="">— выберите SSH-закладку —</option>
                ${sshBookmarks.map(b => `<option value="${esc(b.id)}">${esc(b.name)} (${esc(b.host)}:${b.port || 22})</option>`).join('')}
              </select>
            </div>
            <div class="form-field full">
              <label>Режим туннеля</label>
              <select id="tun-type">
                <option value="Local">Local (-L) — Доступ к удалённому порту с вашего ПК</option>
                <option value="Dynamic">Dynamic (-D) — Локальный защищённый SOCKS5-прокси</option>
                <option value="Remote">Remote (-R) — Проброс локального порта на удалённый сервер</option>
              </select>
            </div>
            <div class="form-field">
              <label id="tun-bind-lbl">Локальный адрес (Bind)</label>
              <input id="tun-bind" class="input mono" value="127.0.0.1" />
            </div>
            <div class="form-field">
              <label id="tun-lport-lbl">Локальный порт</label>
              <input id="tun-lport" type="number" min="1" max="65535" class="input mono" value="8080" />
            </div>
            <div class="form-field" id="tun-rhost-wrap">
              <label id="tun-rhost-lbl">Целевой хост (за SSH-сервером)</label>
              <input id="tun-rhost" class="input mono" value="127.0.0.1" placeholder="127.0.0.1 или 10.0.0.5" />
            </div>
            <div class="form-field" id="tun-rport-wrap">
              <label id="tun-rport-lbl">Целевой порт</label>
              <input id="tun-rport" type="number" min="1" max="65535" class="input mono" value="80" />
            </div>
            <div class="form-field full">
              <label class="checkbox-row">
                <input type="checkbox" id="tun-autostart" />
                Автоматически запускать туннель при подключении к этой SSH-закладке
              </label>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button class="btn" id="tun-ed-cancel">Отмена</button>
            <button class="btn btn-primary" id="tun-ed-save">✓ Сохранить туннель</button>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-primary" id="m-cancel">Закрыть</button>
      </div>
    `, true);

    const listEl = document.getElementById('tun-list');
    const editorEl = document.getElementById('tun-editor');
    const typeEl = document.getElementById('tun-type');

    function syncTypeFields() {
      const t = typeEl.value;
      const isDyn = t === 'Dynamic';
      document.getElementById('tun-rhost-wrap').style.display = isDyn ? 'none' : '';
      document.getElementById('tun-rport-wrap').style.display = isDyn ? 'none' : '';
      if (isDyn) {
        document.getElementById('tun-lport-lbl').textContent = 'Порт SOCKS5-прокси';
        if (document.getElementById('tun-lport').value === '8080') document.getElementById('tun-lport').value = '1080';
      } else if (t === 'Remote') {
        document.getElementById('tun-lport-lbl').textContent = 'Локальный порт (цель на ПК)';
        document.getElementById('tun-rhost-lbl').textContent = 'Локальный хост (обычно 127.0.0.1)';
        document.getElementById('tun-rport-lbl').textContent = 'Удалённый порт на SSH-сервере';
      } else {
        document.getElementById('tun-lport-lbl').textContent = 'Локальный порт на вашем ПК';
        document.getElementById('tun-rhost-lbl').textContent = 'Целевой хост (за SSH-сервером)';
        document.getElementById('tun-rport-lbl').textContent = 'Целевой порт';
      }
    }
    typeEl.onchange = syncTypeFields;

    function openEditor(t) {
      if (!sshBookmarks.length) {
        app.toast('Сначала сохраните хотя бы одну SSH-закладку.', 'warning');
        return;
      }
      editingId = t ? t.id : null;
      document.getElementById('tun-ed-title').textContent = t ? `Редактировать туннель «${t.name}»` : 'Новый SSH-туннель';
      document.getElementById('tun-name').value = t ? t.name : '';
      document.getElementById('tun-bm').value = t ? t.sshBookmarkId : (sshBookmarks[0]?.id || '');
      typeEl.value = t ? (t.type || 'Local') : 'Local';
      document.getElementById('tun-bind').value = t ? (t.bindHost || '127.0.0.1') : '127.0.0.1';
      document.getElementById('tun-lport').value = t ? (t.localPort || 8080) : 8080;
      document.getElementById('tun-rhost').value = t ? (t.remoteHost || '127.0.0.1') : '127.0.0.1';
      document.getElementById('tun-rport').value = t ? (t.remotePort || 80) : 80;
      document.getElementById('tun-autostart').checked = !!(t && t.autoStartWithBookmark);
      syncTypeFields();
      editorEl.style.display = 'flex';
      setTimeout(() => document.getElementById('tun-name').focus(), 20);
    }

    function renderTunnels() {
      const tunnels = (app.state.tunnels || []).filter(t => !app.matchesActiveProfile || app.matchesActiveProfile(t));
      const statuses = app.state.tunnelStatuses || {};
      const activeCnt = tunnels.filter(t => statuses[t.id]?.running).length;
      const lbl = document.getElementById('tun-count-lbl');
      if (lbl) lbl.textContent = `Туннели (${tunnels.length}) • активных: ${activeCnt}`;

      if (!tunnels.length) {
        listEl.innerHTML = `<div class="empty-hint">SSH-туннелей пока нет.<br>Нажмите <b>«＋ Новый туннель»</b>, чтобы пробросить порт (<code>-L</code> / <code>-R</code>) или поднять SOCKS5-прокси (<code>-D</code>).</div>`;
        return;
      }

      listEl.innerHTML = tunnels.map(t => {
        const bm = (app.state.bookmarks || []).find(b => b.id === t.sshBookmarkId);
        const st = statuses[t.id] || { running: false, message: 'Остановлен' };
        const route = t.type === 'Dynamic'
          ? `SOCKS5 ${t.bindHost || '127.0.0.1'}:${t.localPort}`
          : t.type === 'Remote'
            ? `${bm ? bm.host : 'SSH'}:${t.remotePort} ➔ ${t.remoteHost || '127.0.0.1'}:${t.localPort}`
            : `${t.bindHost || '127.0.0.1'}:${t.localPort} ➔ ${t.remoteHost || '127.0.0.1'}:${t.remotePort}`;
        const copyVal = `${t.bindHost || '127.0.0.1'}:${t.localPort}`;
        return `
          <div class="list-card" style="padding:10px 12px;cursor:default;overflow:visible;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <div style="min-width:0;flex:1;">
                <div style="display:flex;align-items:center;gap:7px;">
                  <span class="status-dot ${st.running ? 'connected' : ''}" style="flex-shrink:0;"></span>
                  <span style="font-weight:600;">${esc(t.name)}</span>
                  <span class="pill ${st.running ? 'green' : 'muted'}">${esc(t.type || 'Local')}</span>
                  ${t.autoStartWithBookmark ? `<span class="pill" title="Автозапуск с SSH-закладкой">⚡ авто</span>` : ''}
                </div>
                <div style="font-family:var(--font-mono);font-size:11.5px;color:var(--text-muted);margin-top:4px;">
                  ${esc(route)} · через <b>${esc(bm ? bm.name : 'не найдена')}</b>
                </div>
                ${st.message && !st.running && st.message !== 'Остановлен' ? `<div style="font-size:11px;color:var(--danger);margin-top:3px;">${esc(st.message)}</div>` : ''}
              </div>
              <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
                <button class="btn ${st.running ? 'btn-danger' : 'btn-primary'}" data-tun-toggle="${esc(t.id)}" style="height:28px;padding:0 10px;font-size:11.5px;">${st.running ? '■ Стоп' : '▶ Старт'}</button>
                <button class="mini-btn" data-tun-copy="${esc(copyVal)}" title="Скопировать ${esc(copyVal)}">📋</button>
                <button class="mini-btn" data-tun-edit="${esc(t.id)}" title="Редактировать">✎</button>
                <button class="mini-btn del" data-tun-del="${esc(t.id)}" title="Удалить">✕</button>
              </div>
            </div>
          </div>
        `;
      }).join('');

      listEl.querySelectorAll('[data-tun-toggle]').forEach(btn => {
        btn.onclick = async () => {
          const id = btn.dataset.tunToggle;
          const isRunning = !!(app.state.tunnelStatuses?.[id]?.running);
          btn.disabled = true;
          btn.textContent = isRunning ? '…' : 'Подкл…';
          try {
            const res = await app.rpc(isRunning ? 'stopTunnel' : 'startTunnel', { id });
            if (res && res.statuses) app.state.tunnelStatuses = res.statuses;
            app.updateTunnelStatusPill?.();
            renderTunnels();
            app.toast(isRunning ? 'Туннель остановлен' : `Туннель запущен: ${res.summary || ''}`, isRunning ? 'info' : 'success');
          } catch (e) {
            app.toast('Ошибка туннеля: ' + e.message, 'error');
            renderTunnels();
          }
        };
      });
      listEl.querySelectorAll('[data-tun-copy]').forEach(btn => {
        btn.onclick = () => {
          navigator.clipboard.writeText(btn.dataset.tunCopy).catch(() => {});
          app.toast('Адрес скопирован: ' + btn.dataset.tunCopy, 'success');
        };
      });
      listEl.querySelectorAll('[data-tun-edit]').forEach(btn => {
        btn.onclick = () => {
          const t = (app.state.tunnels || []).find(x => x.id === btn.dataset.tunEdit);
          if (t) openEditor(t);
        };
      });
      listEl.querySelectorAll('[data-tun-del]').forEach(btn => {
        btn.onclick = () => {
          const id = btn.dataset.tunDel;
          const t = (app.state.tunnels || []).find(x => x.id === id);
          openConfirmModal('Удалить SSH-туннель?', `Удалить туннель «${t?.name || ''}»?`, '🗑 Удалить', async () => {
            const res = await app.rpc('deleteTunnel', { id });
            app.applyState(res);
            renderTunnels();
          });
        };
      });
    }

    document.getElementById('tun-new-btn').onclick = () => openEditor(null);
    document.getElementById('tun-ed-cancel').onclick = () => { editorEl.style.display = 'none'; };
    document.getElementById('tun-ed-save').onclick = async () => {
      const name = document.getElementById('tun-name').value.trim();
      const sshBookmarkId = document.getElementById('tun-bm').value;
      if (!name) { app.toast('Укажите название туннеля.', 'warning'); return; }
      if (!sshBookmarkId) { app.toast('Выберите SSH-закладку.', 'warning'); return; }
      try {
        const res = await app.rpc('saveTunnel', {
          id: editingId,
          name,
          sshBookmarkId,
          type: typeEl.value,
          bindHost: document.getElementById('tun-bind').value.trim() || '127.0.0.1',
          localPort: parseInt(document.getElementById('tun-lport').value, 10) || 8080,
          remoteHost: document.getElementById('tun-rhost').value.trim() || '127.0.0.1',
          remotePort: parseInt(document.getElementById('tun-rport').value, 10) || 80,
          autoStartWithBookmark: !!document.getElementById('tun-autostart').checked,
          profileId: app.getActiveProfileId ? app.getActiveProfileId() : 'default'
        });
        app.applyState(res);
        editorEl.style.display = 'none';
        renderTunnels();
        app.toast(`Туннель «${name}» сохранён`, 'success');
      } catch (e) { app.toast(e.message, 'error'); }
    };

    window.__refreshOpenTunnelsModal = () => {
      if (document.getElementById('tun-list')) renderTunnels();
    };
    const cleanupClose = () => {
      window.__refreshOpenTunnelsModal = null;
      closeModal();
    };
    document.getElementById('m-close').onclick = cleanupClose;
    document.getElementById('m-cancel').onclick = cleanupClose;
    renderTunnels();
  }

  return {
    openNewConnectionModal,
    openBookmarkModal,
    openSubnetRuleModal,
    openMacroModal,
    openMacroTimerModal,
    openMasterPasswordModal,
    openChmodModal,
    openRemoteEditorModal,
    openTextPromptModal,
    openConfirmModal,
    openAboutModal,
    openHighlightRulesModal,
    openInputBindingsModal,
    openSettingsModal,
    openThemeBuilderModal,
    openProfilesModal,
    openLogSearchModal,
    openTunnelsModal,
    showModal,
    showSubModal,
    closeModal,
    closeSubModal
  };
})();
