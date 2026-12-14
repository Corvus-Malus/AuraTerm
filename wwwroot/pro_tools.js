/* AuraTerm Pro Tools Module
 * Modular suite: Mini TFTP/HTTP Server, SSH Key Manager + ssh-copy-id,
 * Smart Expect / Auto-Respond Triggers, Config Diff Tool, Floating Compose Bar.
 * Zero background overhead when unused.
 */
window.AuraProTools = (() => {
  'use strict';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const DEFAULT_AUTO_RESPOND_PRESETS = [
    {
      id: 'preset_more_pager',
      name: 'Авто-пролистывание (--More--)',
      pattern: '(--\\s*More\\s*--|<---\\s*More\\s*--->|\\bMore:\\s*$)',
      action: 'send',
      response: ' ',
      cooldownMs: 450,
      enabled: false
    },
    {
      id: 'preset_error_alert',
      name: 'Уведомление при ERROR / FATAL',
      pattern: '\\b(ERROR|CRITICAL|FATAL|LINK\\s+DOWN)\\b',
      action: 'notify',
      response: '',
      cooldownMs: 4000,
      enabled: false
    },
    {
      id: 'preset_confirm_yn',
      name: 'Автоподтверждение [y/n]',
      pattern: '(\\[y/n\\]|\\[yes/no\\]|Continue\\?\\s*\\(y/n\\))',
      action: 'send',
      response: 'y\\r',
      cooldownMs: 1500,
      enabled: false
    }
  ];

  // Runtime state
  let latestFileServerStatus = null;
  let refreshFileServerModalFn = null;
  let fsAutoStopEnabled = true;
  let fsAutoStopSec = 360;
  let fsCountdownTimer = null;
  const sessionTailBuffers = new Map(); // sessionId -> stripped tail string
  const triggerCooldowns = new Map();   // sessionId:ruleId -> timestamp
  let compiledAutoRespond = [];
  let composeHistory = [];
  let composeHistIdx = -1;

  function formatBytes(b) {
    const n = Number(b || 0);
    if (n < 1024) return `${n} Б`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} КБ`;
    return `${(n / (1024 * 1024)).toFixed(2)} МБ`;
  }

  function stripAnsi(str) {
    return String(str || '').replace(/\x1b\[[0-9;?]*[a-zA-Z]|\x1b\][^\x07]*\x07|\x1b[@-Z\\-_]/g, '');
  }

  function unescapeResponse(raw) {
    return String(raw ?? '')
      .replace(/\\r/g, '\r')
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, '\t')
      .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  }

  function playSoftBeep() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.19);
      setTimeout(() => ctx.close().catch(() => {}), 260);
    } catch {}
  }

  // ==================== 1. SMART EXPECT / AUTO-RESPOND ENGINE ====================
  function ensureDefaultRules(settings) {
    if (!Array.isArray(settings.autoRespondRules) || settings.autoRespondRules.length === 0) {
      settings.autoRespondRules = DEFAULT_AUTO_RESPOND_PRESETS.map(r => ({ ...r }));
    }
    return settings.autoRespondRules;
  }

  function compileAutoRespondRules(settings) {
    compiledAutoRespond = [];
    if (!settings || settings.enableAutoRespond === false) return;
    const rules = settings.autoRespondRules || [];
    for (const r of rules) {
      if (!r || !r.enabled || !r.pattern) continue;
      try {
        compiledAutoRespond.push({
          ...r,
          regex: new RegExp(r.pattern, 'i')
        });
      } catch {}
    }
  }

  function evaluateAutoRespond(sessionId, rawChunk, appApi) {
    if (!compiledAutoRespond.length || !rawChunk) return;
    const clean = stripAnsi(rawChunk);
    if (!clean) return;
    const prev = sessionTailBuffers.get(sessionId) || '';
    const tail = (prev + clean).slice(-512);
    sessionTailBuffers.set(sessionId, tail);

    const now = Date.now();
    for (const rule of compiledAutoRespond) {
      const cdKey = `${sessionId}:${rule.id}`;
      const lastAt = triggerCooldowns.get(cdKey) || 0;
      const cd = Math.max(200, Number(rule.cooldownMs) || 1200);
      if (now - lastAt < cd) continue;

      if (rule.regex.test(tail)) {
        triggerCooldowns.set(cdKey, now);
        // Clear tail so the same occurrence doesn't fire immediately after cooldown
        sessionTailBuffers.set(sessionId, '');
        const act = rule.action || 'send';
        if ((act === 'send' || act === 'sendAndNotify') && rule.response !== undefined && rule.response !== '') {
          const payload = unescapeResponse(rule.response);
          appApi.fire('sendInput', { sessionId, data: payload });
        }
        if (act === 'beep' || act === 'notify' || act === 'sendAndNotify') {
          playSoftBeep();
        }
        if (act === 'notify' || act === 'sendAndNotify') {
          const sess = appApi.state.sessions.get(sessionId);
          const who = sess ? sess.title : 'Терминал';
          appApi.toast(`⚡ Триггер «${rule.name || rule.pattern}» на ${who}`, 'info');
        }
      }
    }
  }

  function clearSessionBuffer(sessionId) {
    sessionTailBuffers.delete(sessionId);
  }

  function openAutoRespondModal(appApi) {
    const settings = appApi.state.settings;
    ensureDefaultRules(settings);

    const render = () => {
      const enabledGlobal = settings.enableAutoRespond !== false;
      const rules = settings.autoRespondRules || [];
      const rows = rules.map((r, idx) => {
        const actLabel = {
          send: 'Отправить текст',
          notify: 'Уведомление + звук',
          beep: 'Звуковой сигнал',
          sendAndNotify: 'Отправить + уведомл.'
        }[r.action || 'send'] || r.action;
        const respPreview = r.response === ' ' ? '␣ (Пробел)' : (r.response || '—');
        return `
          <div class="list-card" style="padding:9px 12px;margin-bottom:6px;display:flex;align-items:center;gap:10px;cursor:default;">
            <input type="checkbox" class="ar-toggle" data-idx="${idx}" ${r.enabled ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--accent);cursor:pointer;" />
            <div style="flex:1;min-width:0;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong style="font-size:12.5px;">${esc(r.name || 'Правило')}</strong>
                <span class="pill" style="font-size:10px;">${esc(actLabel)}</span>
                ${r.response ? `<span class="pill muted mono" style="font-size:10px;">→ ${esc(respPreview)}</span>` : ''}
                <span style="font-size:10.5px;color:var(--text-muted);">${r.cooldownMs || 1200} мс</span>
              </div>
              <div class="mono" style="font-size:11px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px;">/${esc(r.pattern)}/i</div>
            </div>
            <button class="mini-btn ar-edit" data-idx="${idx}" title="Редактировать">✎</button>
            <button class="mini-btn del ar-del" data-idx="${idx}" title="Удалить">✕</button>
          </div>`;
      }).join('');

      const html = `
        <div class="modal-header">
          <div>
            <div class="modal-title">⚡ Умные триггеры-реакции (Auto-Respond / Expect)</div>
            <div class="modal-sub">Автоматическая реакция на вывод консоли: пролистывание --More--, авто-ответы и звуковые оповещения.</div>
          </div>
          <button class="mini-btn" id="m-close">✕</button>
        </div>
        <div class="modal-body" style="max-height:70vh;overflow-y:auto;">
          <label class="checkbox-row" style="margin-bottom:10px;padding:8px 10px;background:var(--surface2);border:1px solid var(--border);border-radius:10px;">
            <input type="checkbox" id="ar-global-en" ${enabledGlobal ? 'checked' : ''} />
            <span><strong>Включить движок триггеров-реакций</strong> (работает на лету для всех активных вкладок)</span>
          </label>
          <div id="ar-list">${rows || '<div class="empty-hint">Нет правил. Нажмите «＋ Новое правило».</div>'}</div>
          <div id="ar-editor" style="display:none;margin-top:10px;padding:12px;background:var(--surface2);border:1px solid var(--border);border-radius:10px;">
            <div style="font-weight:600;font-size:12.5px;margin-bottom:8px;" id="ar-ed-title">Новое правило</div>
            <input type="hidden" id="ar-ed-idx" value="-1" />
            <div class="form-grid">
              <div class="form-field"><label>Название</label><input id="ar-ed-name" class="input" placeholder="Напр. Авто-пробел --More--" /></div>
              <div class="form-field"><label>Действие</label>
                <select id="ar-ed-action" class="input">
                  <option value="send">Отправить ответ в терминал</option>
                  <option value="notify">Уведомление + звуковой сигнал</option>
                  <option value="beep">Только звуковой сигнал</option>
                  <option value="sendAndNotify">Отправить ответ + уведомление</option>
                </select>
              </div>
              <div class="form-field full"><label>Регулярное выражение (Regex, без учёта регистра)</label><input id="ar-ed-pat" class="input mono" placeholder="--More--|More:" /></div>
              <div class="form-field"><label>Отправляемый ответ (\\r = Enter, пробел = пробел)</label><input id="ar-ed-resp" class="input mono" placeholder="пробел или y\\r" /></div>
              <div class="form-field"><label>Пауза защиты от цикла (мс)</label><input id="ar-ed-cd" type="number" class="input" value="1000" min="200" max="60000" /></div>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;">
              <button class="btn" id="ar-ed-cancel">Отмена</button>
              <button class="btn btn-primary" id="ar-ed-save">Сохранить правило</button>
            </div>
          </div>
        </div>
        <div class="modal-footer" style="justify-content:space-between;">
          <button class="btn btn-primary" id="ar-add-btn">＋ Новое правило</button>
          <button class="btn" id="ar-done-btn">Готово</button>
        </div>
      `;

      window.AuraModals.showModal(html, { width: '660px' });

      const persist = async () => {
        compileAutoRespondRules(settings);
        await appApi.rpc('saveSettings', settings);
        updateToolsStatusDot(appApi);
      };

      document.getElementById('m-close').onclick = () => window.AuraModals.closeModal();
      document.getElementById('ar-done-btn').onclick = () => window.AuraModals.closeModal();
      document.getElementById('ar-global-en').onchange = async e => {
        settings.enableAutoRespond = e.target.checked;
        await persist();
      };

      document.querySelectorAll('.ar-toggle').forEach(cb => {
        cb.onchange = async () => {
          const i = Number(cb.dataset.idx);
          if (settings.autoRespondRules[i]) {
            settings.autoRespondRules[i].enabled = cb.checked;
            await persist();
          }
        };
      });

      const openEditor = idx => {
        const ed = document.getElementById('ar-editor');
        ed.style.display = 'block';
        document.getElementById('ar-ed-idx').value = String(idx);
        const r = idx >= 0 ? settings.autoRespondRules[idx] : null;
        document.getElementById('ar-ed-title').textContent = r ? 'Редактирование правила' : 'Новое правило триггера';
        document.getElementById('ar-ed-name').value = r ? r.name : '';
        document.getElementById('ar-ed-action').value = r ? (r.action || 'send') : 'send';
        document.getElementById('ar-ed-pat').value = r ? r.pattern : '';
        document.getElementById('ar-ed-resp').value = r ? (r.response ?? '') : ' ';
        document.getElementById('ar-ed-cd').value = r ? (r.cooldownMs || 1000) : 1000;
        document.getElementById('ar-ed-name').focus();
      };

      document.getElementById('ar-add-btn').onclick = () => openEditor(-1);
      document.getElementById('ar-ed-cancel').onclick = () => {
        document.getElementById('ar-editor').style.display = 'none';
      };

      document.querySelectorAll('.ar-edit').forEach(btn => {
        btn.onclick = () => openEditor(Number(btn.dataset.idx));
      });

      document.querySelectorAll('.ar-del').forEach(btn => {
        btn.onclick = async () => {
          const i = Number(btn.dataset.idx);
          settings.autoRespondRules.splice(i, 1);
          await persist();
          render();
        };
      });

      document.getElementById('ar-ed-save').onclick = async () => {
        const pat = document.getElementById('ar-ed-pat').value.trim();
        if (!pat) { appApi.toast('Укажите шаблон Regex', 'error'); return; }
        try { new RegExp(pat, 'i'); } catch (ex) { appApi.toast('Ошибка в Regex: ' + ex.message, 'error'); return; }
        const idx = Number(document.getElementById('ar-ed-idx').value);
        const item = {
          id: idx >= 0 ? settings.autoRespondRules[idx].id : ('ar_' + Date.now()),
          name: document.getElementById('ar-ed-name').value.trim() || pat,
          pattern: pat,
          action: document.getElementById('ar-ed-action').value,
          response: document.getElementById('ar-ed-resp').value,
          cooldownMs: Math.max(200, Number(document.getElementById('ar-ed-cd').value) || 1000),
          enabled: idx >= 0 ? settings.autoRespondRules[idx].enabled : true
        };
        if (idx >= 0) settings.autoRespondRules[idx] = item;
        else settings.autoRespondRules.push(item);
        await persist();
        appApi.toast('Правило сохранено', 'success');
        render();
      };
    };

    render();
  }

  // ==================== 2. MINI TFTP / HTTP FILE SERVER ====================
  async function openFileServerModal(appApi) {
    let st;
    try {
      st = await appApi.rpc('fileServerStatus', {});
      latestFileServerStatus = st;
    } catch (e) {
      appApi.toast('Сервер доступен после обновления AuraTerm.exe: ' + e.message, 'error');
      return;
    }

    const render = status => {
      latestFileServerStatus = status;
      updateToolsStatusDot(appApi);
      const ips = status.localIps || ['127.0.0.1'];
      const primaryIp = ips[0] || '127.0.0.1';
      const firstFile = (status.files && status.files[0]) ? status.files[0].name : 'firmware.bin';

      const filesHtml = (status.files || []).length
        ? status.files.map(f => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 8px;border-bottom:1px solid var(--border);font-size:11.5px;">
            <span class="mono" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(f.name)}</span>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
              <span style="color:var(--text-muted);">${formatBytes(f.size)}</span>
              <button class="mini-btn fs-copy-url" data-url="tftp://${esc(primaryIp)}/${esc(f.name)}" title="Скопировать tftp:// ссылку">TFTP</button>
              <button class="mini-btn fs-copy-url" data-url="http://${esc(primaryIp)}:${status.httpPort}/${encodeURIComponent(f.name)}" title="Скопировать http:// ссылку">HTTP</button>
            </div>
          </div>`).join('')
        : '<div class="empty-hint" style="padding:10px;">Папка пуста — скопируйте сюда прошивку или конфиг.</div>';

      const logsHtml = (status.logs || []).length
        ? status.logs.map(l => `
          <div style="font-size:11px;padding:2px 6px;color:${l.isError ? 'var(--danger)' : 'var(--text-muted)'};">
            <span class="mono" style="opacity:.7;">[${esc(l.time)}]</span>
            <strong style="color:${l.protocol === 'TFTP' ? 'var(--accent)' : (l.protocol === 'HTTP' ? 'var(--success)' : 'var(--text)')};">${esc(l.protocol)}</strong>
            <span>${esc(l.client)}: ${esc(l.message)}</span>
          </div>`).join('')
        : '<div style="font-size:11px;color:var(--text-muted);padding:8px;">Событий передачи пока нет.</div>';

      const html = `
        <div class="modal-header">
          <div>
            <div class="modal-title">📡 Встроенный мини-сервер TFTP / HTTP</div>
            <div class="modal-sub">Заливайте прошивки на коммутаторы/OLT и принимайте бэкапы конфигов без стороннего Tftpd64.</div>
          </div>
          <button class="mini-btn" id="m-close">✕</button>
        </div>
        <div class="modal-body" style="max-height:74vh;overflow-y:auto;display:flex;flex-direction:column;gap:10px;">
          <div style="padding:10px;background:var(--surface2);border:1px solid var(--border);border-radius:10px;display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span style="font-size:12px;font-weight:600;">Корневая папка:</span>
              <code class="mono" style="flex:1;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(status.rootDirectory)}</code>
              <button class="btn" id="fs-pick-root" style="height:26px;font-size:11.5px;padding:0 10px;">📂 Выбрать</button>
              <button class="btn" id="fs-open-root" style="height:26px;font-size:11.5px;padding:0 10px;">↗ Открыть</button>
            </div>
            <div style="font-size:11.5px;color:var(--text-muted);display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span>Ваши локальные IP:</span>
              ${ips.map(ip => `<span class="pill mono fs-copy-url" style="cursor:pointer;" data-url="${esc(ip)}" title="Нажмите, чтобы скопировать IP">${esc(ip)}</span>`).join('')}
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:4px;border-top:1px solid var(--border);">
              <label class="checkbox-row" style="font-size:11.5px;">
                <input type="checkbox" id="fs-autostop-en" ${fsAutoStopEnabled ? 'checked' : ''} />
                ⏱ Авто-стоп сервера через
              </label>
              <input id="fs-autostop-sec" type="number" min="15" max="86400" class="input mono" value="${fsAutoStopSec}" style="width:78px;height:26px;font-size:11.5px;" />
              <span style="font-size:11.5px;color:var(--text-muted);">сек (защита, чтобы не забыть выключить)</span>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div style="padding:12px;background:var(--surface2);border:1px solid ${status.tftpRunning ? 'var(--success)' : 'var(--border)'};border-radius:10px;">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;gap:6px;">
                <strong style="font-size:13px;">TFTP (UDP)</strong>
                <span class="pill ${status.tftpRunning ? '' : 'muted'}" id="fs-tftp-badge" style="${status.tftpRunning ? 'background:rgba(48,209,88,0.18);color:var(--success);' : ''}">${status.tftpRunning ? '● Запущен' : 'Остановлен'}</span>
              </div>
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
                <label style="font-size:11.5px;color:var(--text-muted);">Порт UDP:</label>
                <input id="fs-tftp-port" type="number" class="input mono" value="${status.tftpPort || 69}" style="width:86px;height:28px;" ${status.tftpRunning ? 'disabled' : ''} />
              </div>
              <label class="checkbox-row" style="font-size:11.5px;margin-bottom:10px;">
                <input type="checkbox" id="fs-tftp-upload" ${status.tftpAllowUpload !== false ? 'checked' : ''} ${status.tftpRunning ? 'disabled' : ''} />
                Разрешить загрузку файлов с устройств (WRQ)
              </label>
              <button class="btn ${status.tftpRunning ? 'btn-danger' : 'btn-primary'}" id="fs-tftp-toggle" style="width:100%;">
                ${status.tftpRunning ? '■ Остановить TFTP' : '▶ Запустить TFTP'}
              </button>
              <div class="mono" style="font-size:10.5px;color:var(--text-muted);margin-top:6px;">tftp://${esc(primaryIp)}/${esc(firstFile)}</div>
            </div>

            <div style="padding:12px;background:var(--surface2);border:1px solid ${status.httpRunning ? 'var(--success)' : 'var(--border)'};border-radius:10px;">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;gap:6px;">
                <strong style="font-size:13px;">HTTP (TCP)</strong>
                <span class="pill ${status.httpRunning ? '' : 'muted'}" id="fs-http-badge" style="${status.httpRunning ? 'background:rgba(48,209,88,0.18);color:var(--success);' : ''}">${status.httpRunning ? '● Запущен' : 'Остановлен'}</span>
              </div>
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
                <label style="font-size:11.5px;color:var(--text-muted);">Порт TCP:</label>
                <input id="fs-http-port" type="number" class="input mono" value="${status.httpPort || 8080}" style="width:86px;height:28px;" ${status.httpRunning ? 'disabled' : ''} />
              </div>
              <div style="font-size:11.5px;color:var(--text-muted);margin-bottom:10px;">Не требует прав администратора Windows.</div>
              <button class="btn ${status.httpRunning ? 'btn-danger' : 'btn-primary'}" id="fs-http-toggle" style="width:100%;">
                ${status.httpRunning ? '■ Остановить HTTP' : '▶ Запустить HTTP'}
              </button>
              <div class="mono" style="font-size:10.5px;color:var(--text-muted);margin-top:6px;">http://${esc(primaryIp)}:${status.httpPort || 8080}/${esc(firstFile)}</div>
            </div>
          </div>

          ${status.lastError ? `<div style="padding:8px 10px;border-radius:8px;background:rgba(255,69,58,0.12);border:1px solid var(--danger);color:var(--danger);font-size:11.5px;">${esc(status.lastError)}</div>` : ''}

          <div>
            <div style="font-size:11.5px;font-weight:600;margin-bottom:4px;">Файлы в папке (${(status.files || []).length})</div>
            <div style="max-height:135px;overflow-y:auto;border:1px solid var(--border);border-radius:8px;background:var(--surface);">${filesHtml}</div>
          </div>

          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
              <span style="font-size:11.5px;font-weight:600;">Журнал передач</span>
              <button class="mini-btn" id="fs-clear-log" style="width:auto;padding:0 6px;font-size:10.5px;">Очистить</button>
            </div>
            <div style="max-height:135px;overflow-y:auto;border:1px solid var(--border);border-radius:8px;background:var(--term-bg);padding:4px;">${logsHtml}</div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn" id="fs-refresh">↻ Обновить</button>
          <button class="btn btn-primary" id="fs-close">Закрыть</button>
        </div>
      `;

      window.AuraModals.showModal(html, { width: '700px' });

      const updateCountdowns = () => {
        const fmtRem = utcMs => {
          if (!utcMs) return '';
          const sec = Math.max(0, Math.ceil((utcMs - Date.now()) / 1000));
          const m = Math.floor(sec / 60);
          const s = sec % 60;
          return ` · ⏱ ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        };
        const tb = document.getElementById('fs-tftp-badge');
        if (tb && status.tftpRunning) tb.textContent = '● Запущен' + fmtRem(status.tftpAutoStopAtUtcMs);
        const hb = document.getElementById('fs-http-badge');
        if (hb && status.httpRunning) hb.textContent = '● Запущен' + fmtRem(status.httpAutoStopAtUtcMs);
      };
      if (fsCountdownTimer) clearInterval(fsCountdownTimer);
      updateCountdowns();
      if ((status.tftpRunning && status.tftpAutoStopAtUtcMs) || (status.httpRunning && status.httpAutoStopAtUtcMs)) {
        fsCountdownTimer = setInterval(updateCountdowns, 1000);
      }

      const cleanup = () => {
        if (fsCountdownTimer) { clearInterval(fsCountdownTimer); fsCountdownTimer = null; }
        refreshFileServerModalFn = null;
        window.AuraModals.closeModal();
      };
      document.getElementById('m-close').onclick = cleanup;
      document.getElementById('fs-close').onclick = cleanup;
      document.getElementById('fs-autostop-en').onchange = e => { fsAutoStopEnabled = !!e.target.checked; };
      document.getElementById('fs-autostop-sec').oninput = e => { fsAutoStopSec = Math.max(15, parseInt(e.target.value, 10) || 360); };
      document.getElementById('fs-refresh').onclick = async () => render(await appApi.rpc('fileServerStatus', {}));
      document.getElementById('fs-pick-root').onclick = async () => render(await appApi.rpc('fileServerPickRoot', {}));
      document.getElementById('fs-open-root').onclick = () => appApi.rpc('fileServerOpenRoot', {});
      document.getElementById('fs-clear-log').onclick = async () => render(await appApi.rpc('fileServerClearLog', {}));

      document.getElementById('fs-tftp-toggle').onclick = async () => {
        if (status.tftpRunning) {
          render(await appApi.rpc('fileServerStopTftp', {}));
        } else {
          const port = Number(document.getElementById('fs-tftp-port').value) || 69;
          const allowUpload = document.getElementById('fs-tftp-upload').checked;
          const autoStopSeconds = fsAutoStopEnabled ? (Math.max(15, parseInt(document.getElementById('fs-autostop-sec').value, 10) || 360)) : 0;
          render(await appApi.rpc('fileServerStartTftp', { port, allowUpload, autoStopSeconds }));
        }
      };

      document.getElementById('fs-http-toggle').onclick = async () => {
        if (status.httpRunning) {
          render(await appApi.rpc('fileServerStopHttp', {}));
        } else {
          const port = Number(document.getElementById('fs-http-port').value) || 8080;
          const autoStopSeconds = fsAutoStopEnabled ? (Math.max(15, parseInt(document.getElementById('fs-autostop-sec').value, 10) || 360)) : 0;
          render(await appApi.rpc('fileServerStartHttp', { port, autoStopSeconds }));
        }
      };

      document.querySelectorAll('.fs-copy-url').forEach(el => {
        el.onclick = () => {
          navigator.clipboard.writeText(el.dataset.url || '').then(() => appApi.toast('Скопировано: ' + el.dataset.url, 'success')).catch(() => {});
        };
      });
    };

    refreshFileServerModalFn = stUpdate => {
      if (document.getElementById('fs-tftp-toggle')) render(stUpdate);
    };
    render(st);
  }

  function onFileServerStatusEvent(status, appApi) {
    latestFileServerStatus = status;
    updateToolsStatusDot(appApi);
    if (refreshFileServerModalFn) refreshFileServerModalFn(status);
  }

  // ==================== 3. SSH KEY MANAGER + 1-CLICK SSH-COPY-ID ====================
  async function openSshKeysModal(appApi, onPickPrivateKey) {
    let data;
    try {
      data = await appApi.rpc('sshKeyList', {});
    } catch (e) {
      appApi.toast('Менеджер ключей доступен после обновления AuraTerm.exe: ' + e.message, 'error');
      return;
    }

    const render = res => {
      const keys = res.keys || [];
      const activeSshSessions = [];
      appApi.state.sessions.forEach((entry, sid) => {
        if ((entry.req?.protocol || '').toLowerCase() === 'ssh' && entry.status === 'connected') {
          activeSshSessions.push({ id: sid, label: `🟢 Вкладка: ${entry.title}` });
        }
      });
      const sshBookmarks = (appApi.state.bookmarks || []).filter(b => String(b.protocol).toLowerCase() === 'ssh');

      const targetOptions = [
        ...activeSshSessions.map(s => `<option value="sess:${esc(s.id)}">${esc(s.label)}</option>`),
        ...sshBookmarks.map(b => `<option value="bm:${esc(b.id)}">★ Закладка: ${esc(b.name)} (${esc(b.host)})</option>`)
      ].join('');

      const listHtml = keys.length ? keys.map((k, idx) => `
        <div class="list-card" style="padding:10px 12px;margin-bottom:6px;cursor:default;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="display:flex;align-items:center;gap:6px;min-width:0;">
              <span class="pill" style="font-size:10px;">${esc(k.keyType)}</span>
              <strong style="font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(k.name)}</strong>
              <span class="pill muted" style="font-size:10px;">${k.source === 'portable' ? 'Портативный' : '~/.ssh'}</span>
            </div>
            <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
              ${onPickPrivateKey ? `<button class="btn btn-primary sk-pick" data-idx="${idx}" style="height:24px;font-size:11px;padding:0 8px;">Выбрать</button>` : ''}
              ${k.publicKey ? `<button class="btn sk-copy" data-idx="${idx}" style="height:24px;font-size:11px;padding:0 8px;" title="Скопировать публичный ключ (.pub)">📋 .pub</button>` : ''}
              ${k.publicKey ? `<button class="btn sk-deploy" data-idx="${idx}" style="height:24px;font-size:11px;padding:0 8px;" title="Установить ключ на сервер (ssh-copy-id)">🚀 На сервер</button>` : ''}
              ${k.canDelete ? `<button class="mini-btn del sk-del" data-idx="${idx}" title="Удалить портативный ключ">✕</button>` : ''}
            </div>
          </div>
          <div class="mono" style="font-size:10.5px;color:var(--text-muted);margin-top:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            ${esc(k.privateKeyPath)}${k.comment ? ' • ' + esc(k.comment) : ''}
          </div>
        </div>
      `).join('') : '<div class="empty-hint">SSH-ключи пока не найдены. Создайте новый Ed25519 ключ ниже!</div>';

      const html = `
        <div class="modal-header">
          <div>
            <div class="modal-title">🔑 Менеджер SSH-ключей и ssh-copy-id</div>
            <div class="modal-sub">Портативное хранилище ключей (Data/keys) + системные (~/.ssh) и установка на Linux/VPS в 1 клик.</div>
          </div>
          <button class="mini-btn" id="m-close">✕</button>
        </div>
        <div class="modal-body" style="max-height:74vh;overflow-y:auto;display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:var(--surface2);border:1px solid var(--border);border-radius:10px;">
            <span style="font-size:11.5px;font-weight:600;white-space:nowrap;">🚀 Куда ставить (.pub):</span>
            <select id="sk-deploy-target" class="input" style="flex:1;height:28px;font-size:11.5px;">
              ${targetOptions || '<option value="">Нет открытых SSH-вкладок или SSH-закладок</option>'}
            </select>
          </div>

          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
              <strong style="font-size:12px;">Найденные ключи (${keys.length})</strong>
              <button class="btn" id="sk-open-dir" style="height:24px;font-size:11px;padding:0 8px;">📂 Папка Data/keys</button>
            </div>
            ${listHtml}
          </div>

          <div style="padding:12px;background:var(--surface2);border:1px solid var(--border);border-radius:10px;">
            <div style="font-weight:600;font-size:12.5px;margin-bottom:8px;">＋ Сгенерировать новый SSH-ключ (в Data/keys)</div>
            <div class="form-grid">
              <div class="form-field"><label>Имя файла ключа</label><input id="sk-new-name" class="input mono" placeholder="id_ed25519_work" /></div>
              <div class="form-field"><label>Алгоритм</label>
                <select id="sk-new-alg" class="input">
                  <option value="ed25519">Ed25519 (рекомендуется, быстрый)</option>
                  <option value="rsa">RSA 4096 (для старых серверов)</option>
                </select>
              </div>
              <div class="form-field"><label>Комментарий</label><input id="sk-new-comment" class="input" placeholder="auraterm-admin" /></div>
              <div class="form-field"><label>Пароль ключа (необязательно)</label><input id="sk-new-pass" type="password" class="input" placeholder="Оставьте пустым для автологина" /></div>
            </div>
            <div style="display:flex;justify-content:flex-end;margin-top:10px;">
              <button class="btn btn-primary" id="sk-gen-btn">⚡ Создать пару ключей</button>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn" id="sk-close">Закрыть</button>
        </div>
      `;

      const showFn = onPickPrivateKey ? window.AuraModals.showSubModal : window.AuraModals.showModal;
      const closeFn = onPickPrivateKey ? window.AuraModals.closeSubModal : window.AuraModals.closeModal;
      showFn(html, { width: '680px' });

      const root = onPickPrivateKey ? document.getElementById('submodal-backdrop') : document.getElementById('modal-backdrop');
      root.querySelector('#m-close').onclick = () => closeFn();
      root.querySelector('#sk-close').onclick = () => closeFn();
      root.querySelector('#sk-open-dir').onclick = () => appApi.rpc('sshKeyOpenFolder', {});

      root.querySelectorAll('.sk-pick').forEach(btn => {
        btn.onclick = () => {
          const k = keys[Number(btn.dataset.idx)];
          if (k && onPickPrivateKey) onPickPrivateKey(k.privateKeyPath);
          closeFn();
        };
      });

      root.querySelectorAll('.sk-copy').forEach(btn => {
        btn.onclick = () => {
          const k = keys[Number(btn.dataset.idx)];
          if (k?.publicKey) {
            navigator.clipboard.writeText(k.publicKey).then(() => appApi.toast('Публичный ключ скопирован', 'success')).catch(() => {});
          }
        };
      });

      root.querySelectorAll('.sk-deploy').forEach(btn => {
        btn.onclick = async () => {
          const k = keys[Number(btn.dataset.idx)];
          const target = root.querySelector('#sk-deploy-target').value;
          if (!target) { appApi.toast('Откройте SSH-вкладку или добавьте SSH-закладку', 'error'); return; }
          btn.disabled = true;
          const oldTxt = btn.textContent;
          btn.textContent = '⏳…';
          try {
            const payload = { publicKey: k.publicKey };
            if (target.startsWith('sess:')) payload.sessionId = target.slice(5);
            else if (target.startsWith('bm:')) payload.bookmarkId = target.slice(3);
            const r = await appApi.rpc('sshKeyDeploy', payload);
            appApi.toast(r.message || 'Ключ успешно установлен!', 'success');
          } catch (ex) {
            appApi.toast('Ошибка установки ключа: ' + ex.message, 'error');
          } finally {
            btn.disabled = false;
            btn.textContent = oldTxt;
          }
        };
      });

      root.querySelectorAll('.sk-del').forEach(btn => {
        btn.onclick = async () => {
          const k = keys[Number(btn.dataset.idx)];
          try {
            const updated = await appApi.rpc('sshKeyDelete', { privateKeyPath: k.privateKeyPath });
            appApi.toast(`Ключ «${k.name}» удалён`, 'info');
            render(updated);
          } catch (ex) {
            appApi.toast(ex.message, 'error');
          }
        };
      });

      root.querySelector('#sk-gen-btn').onclick = async () => {
        const genBtn = root.querySelector('#sk-gen-btn');
        genBtn.disabled = true;
        try {
          const updated = await appApi.rpc('sshKeyGenerate', {
            name: root.querySelector('#sk-new-name').value.trim(),
            algorithm: root.querySelector('#sk-new-alg').value,
            comment: root.querySelector('#sk-new-comment').value.trim(),
            passphrase: root.querySelector('#sk-new-pass').value
          });
          appApi.toast(`Ключ «${updated.created?.name}» создан!`, 'success');
          render(updated);
        } catch (ex) {
          appApi.toast(ex.message, 'error');
        } finally {
          genBtn.disabled = false;
        }
      };
    };

    render(data);
  }

  // ==================== 4. CONFIG DIFF TOOL ====================
  function computeLineDiff(textA, textB, ignoreWs) {
    const rawA = String(textA || '').replace(/\r\n/g, '\n').split('\n');
    const rawB = String(textB || '').replace(/\r\n/g, '\n').split('\n');
    const norm = s => ignoreWs ? s.trim().replace(/\s+/g, ' ') : s;
    const a = rawA.map(norm);
    const b = rawB.map(norm);

    // Trim common prefix & suffix for fast LCS even on 3000-line router configs
    let start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) start++;
    let endA = a.length - 1;
    let endB = b.length - 1;
    while (endA >= start && endB >= start && a[endA] === b[endB]) { endA--; endB--; }

    const out = [];
    for (let i = 0; i < start; i++) out.push({ type: 'eq', aLine: i + 1, bLine: i + 1, text: rawA[i] });

    const midA = a.slice(start, endA + 1);
    const midB = b.slice(start, endB + 1);
    const m = midA.length;
    const n = midB.length;

    if (m * n <= 1600000) {
      // Exact LCS DP
      const dp = new Int32Array((m + 1) * (n + 1));
      const stride = n + 1;
      for (let i = m - 1; i >= 0; i--) {
        for (let j = n - 1; j >= 0; j--) {
          if (midA[i] === midB[j]) dp[i * stride + j] = dp[(i + 1) * stride + (j + 1)] + 1;
          else dp[i * stride + j] = Math.max(dp[(i + 1) * stride + j], dp[i * stride + (j + 1)]);
        }
      }
      let i = 0, j = 0;
      while (i < m && j < n) {
        if (midA[i] === midB[j]) {
          out.push({ type: 'eq', aLine: start + i + 1, bLine: start + j + 1, text: rawA[start + i] });
          i++; j++;
        } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
          out.push({ type: 'del', aLine: start + i + 1, bLine: null, text: rawA[start + i] });
          i++;
        } else {
          out.push({ type: 'add', aLine: null, bLine: start + j + 1, text: rawB[start + j] });
          j++;
        }
      }
      while (i < m) { out.push({ type: 'del', aLine: start + i + 1, bLine: null, text: rawA[start + i] }); i++; }
      while (j < n) { out.push({ type: 'add', aLine: null, bLine: start + j + 1, text: rawB[start + j] }); j++; }
    } else {
      // Fallback for massive (>1500 changed lines) files
      for (let i = 0; i < m; i++) out.push({ type: 'del', aLine: start + i + 1, bLine: null, text: rawA[start + i] });
      for (let j = 0; j < n; j++) out.push({ type: 'add', aLine: null, bLine: start + j + 1, text: rawB[start + j] });
    }

    for (let k = endA + 1, l = endB + 1; k < a.length; k++, l++) {
      out.push({ type: 'eq', aLine: k + 1, bLine: l + 1, text: rawA[k] });
    }
    return out;
  }

  function getActiveTerminalText(appApi) {
    const tab = appApi.state.tabs.find(t => t.id === appApi.state.activeTabId);
    const sid = tab?.activeSessionId;
    const entry = sid ? appApi.state.sessions.get(sid) : null;
    if (!entry || !entry.term) return '';
    const buf = entry.term.buffer.active;
    const lines = [];
    for (let i = 0; i < buf.length; i++) {
      const line = buf.getLine(i);
      if (line) lines.push(line.translateToString(true));
    }
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    return lines.join('\n');
  }

  async function openConfigDiffModal(appApi) {
    let savedLogs = [];
    try {
      const res = await appApi.rpc('listSessionLogs', {});
      savedLogs = res.files || [];
    } catch {}

    const logOptions = savedLogs.map(f => `<option value="${esc(f.name)}">${esc(f.name)} (${formatBytes(f.size)})</option>`).join('');

    const html = `
      <div class="modal-header">
        <div>
          <div class="modal-title">📊 Сравнение конфигов и выводов (Config Diff)</div>
          <div class="modal-sub">Сравните конфигурацию до и после правок — из активного терминала, логов сессий или файлов.</div>
        </div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body" style="max-height:78vh;overflow-y:auto;display:flex;flex-direction:column;gap:10px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <div style="display:flex;flex-direction:column;gap:5px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:wrap;">
              <strong style="font-size:12px;color:var(--danger);">До (Конфиг A)</strong>
              <div style="display:flex;gap:4px;">
                <button class="mini-btn" id="diff-a-term" style="width:auto;padding:0 6px;font-size:10.5px;" title="Взять текст из активного терминала">📥 Терминал</button>
                <button class="mini-btn" id="diff-a-file" style="width:auto;padding:0 6px;font-size:10.5px;" title="Загрузить файл с диска">📁 Файл</button>
              </div>
            </div>
            ${savedLogs.length ? `<select id="diff-a-log" class="input" style="height:26px;font-size:11px;"><option value="">📂 Загрузить из логов сессий…</option>${logOptions}</select>` : ''}
            <textarea id="diff-text-a" class="input mono" rows="7" style="font-size:11.5px;resize:vertical;padding:8px;" placeholder="Вставьте исходный конфиг или загрузите из терминала/лога..."></textarea>
            <input type="file" id="diff-file-a" style="display:none;" />
          </div>

          <div style="display:flex;flex-direction:column;gap:5px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:wrap;">
              <strong style="font-size:12px;color:var(--success);">После (Конфиг B)</strong>
              <div style="display:flex;gap:4px;">
                <button class="mini-btn" id="diff-b-term" style="width:auto;padding:0 6px;font-size:10.5px;" title="Взять текст из активного терминала">📥 Терминал</button>
                <button class="mini-btn" id="diff-b-file" style="width:auto;padding:0 6px;font-size:10.5px;" title="Загрузить файл с диска">📁 Файл</button>
              </div>
            </div>
            ${savedLogs.length ? `<select id="diff-b-log" class="input" style="height:26px;font-size:11px;"><option value="">📂 Загрузить из логов сессий…</option>${logOptions}</select>` : ''}
            <textarea id="diff-text-b" class="input mono" rows="7" style="font-size:11.5px;resize:vertical;padding:8px;" placeholder="Вставьте изменённый конфиг или загрузите из терминала/лога..."></textarea>
            <input type="file" id="diff-file-b" style="display:none;" />
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
            <label class="checkbox-row" style="font-size:11.5px;"><input type="checkbox" id="diff-only-changes" checked /> Только отличия (±3 строки)</label>
            <label class="checkbox-row" style="font-size:11.5px;"><input type="checkbox" id="diff-ignore-ws" /> Игнорировать пробелы</label>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <span id="diff-summary" class="pill muted" style="font-size:11px;">Готов к сравнению</span>
            <button class="btn" id="diff-swap" style="height:26px;font-size:11.5px;padding:0 8px;">⇄ Поменять</button>
            <button class="btn" id="diff-copy" style="height:26px;font-size:11.5px;padding:0 8px;">📋 Копировать Diff</button>
            <button class="btn btn-primary" id="diff-run" style="height:26px;font-size:11.5px;padding:0 12px;">Сравнить</button>
          </div>
        </div>

        <div id="diff-output" class="diff-viewer mono"></div>
      </div>
      <div class="modal-footer">
        <button class="btn" id="diff-close">Закрыть</button>
      </div>
    `;

    window.AuraModals.showModal(html, { width: '920px' });

    const taA = document.getElementById('diff-text-a');
    const taB = document.getElementById('diff-text-b');
    const outEl = document.getElementById('diff-output');
    const sumEl = document.getElementById('diff-summary');
    let lastUnifiedText = '';

    const runDiff = () => {
      const ignoreWs = document.getElementById('diff-ignore-ws').checked;
      const onlyChanges = document.getElementById('diff-only-changes').checked;
      const rows = computeLineDiff(taA.value, taB.value, ignoreWs);
      let added = 0, removed = 0;
      rows.forEach(r => { if (r.type === 'add') added++; else if (r.type === 'del') removed++; });

      if (added === 0 && removed === 0) {
        sumEl.textContent = '✓ Идентично (0 отличий)';
        outEl.innerHTML = '<div style="padding:14px;text-align:center;color:var(--success);">Тексты полностью совпадают.</div>';
        lastUnifiedText = '';
        return;
      }

      sumEl.innerHTML = `<span style="color:var(--success);">+${added}</span> / <span style="color:var(--danger);">-${removed}</span>`;

      // Context filter
      const visible = new Array(rows.length).fill(!onlyChanges);
      if (onlyChanges) {
        for (let i = 0; i < rows.length; i++) {
          if (rows[i].type !== 'eq') {
            for (let k = Math.max(0, i - 3); k <= Math.min(rows.length - 1, i + 3); k++) visible[k] = true;
          }
        }
      }

      const htmlParts = [];
      const plainParts = [];
      let skipping = false;
      for (let i = 0; i < rows.length; i++) {
        if (!visible[i]) {
          if (!skipping) {
            htmlParts.push('<div class="diff-sep">···</div>');
            plainParts.push('...');
            skipping = true;
          }
          continue;
        }
        skipping = false;
        const r = rows[i];
        const sign = r.type === 'add' ? '+' : (r.type === 'del' ? '-' : ' ');
        plainParts.push(`${sign} ${r.text}`);
        htmlParts.push(
          `<div class="diff-row diff-${r.type}">` +
          `<span class="diff-ln">${r.aLine ?? ''}</span>` +
          `<span class="diff-ln">${r.bLine ?? ''}</span>` +
          `<span class="diff-sign">${sign}</span>` +
          `<span class="diff-code">${esc(r.text)}</span>` +
          `</div>`
        );
      }
      outEl.innerHTML = htmlParts.join('');
      lastUnifiedText = plainParts.join('\n');
    };

    const bindSide = (ta, termBtnId, fileBtnId, fileInpId, logSelId) => {
      document.getElementById(termBtnId).onclick = () => {
        const txt = getActiveTerminalText(appApi);
        if (!txt) { appApi.toast('Активная вкладка пуста', 'info'); return; }
        ta.value = txt;
        appApi.toast(`Загружено строк: ${txt.split('\n').length}`, 'success');
        if (taA.value && taB.value) runDiff();
      };
      const fInp = document.getElementById(fileInpId);
      document.getElementById(fileBtnId).onclick = () => fInp.click();
      fInp.onchange = () => {
        const f = fInp.files && fInp.files[0];
        if (!f) return;
        const rd = new FileReader();
        rd.onload = () => {
          ta.value = String(rd.result || '');
          if (taA.value && taB.value) runDiff();
        };
        rd.readAsText(f);
      };
      const logSel = document.getElementById(logSelId);
      if (logSel) {
        logSel.onchange = async () => {
          if (!logSel.value) return;
          try {
            const r = await appApi.rpc('readSessionLog', { fileName: logSel.value, aroundLine: 0, maxLines: 2000 });
            ta.value = r.content || '';
            if (taA.value && taB.value) runDiff();
          } catch (ex) {
            appApi.toast(ex.message, 'error');
          }
        };
      }
    };

    bindSide(taA, 'diff-a-term', 'diff-a-file', 'diff-file-a', 'diff-a-log');
    bindSide(taB, 'diff-b-term', 'diff-b-file', 'diff-file-b', 'diff-b-log');

    document.getElementById('m-close').onclick = () => window.AuraModals.closeModal();
    document.getElementById('diff-close').onclick = () => window.AuraModals.closeModal();
    document.getElementById('diff-run').onclick = runDiff;
    document.getElementById('diff-only-changes').onchange = runDiff;
    document.getElementById('diff-ignore-ws').onchange = runDiff;
    document.getElementById('diff-swap').onclick = () => {
      const tmp = taA.value; taA.value = taB.value; taB.value = tmp; runDiff();
    };
    document.getElementById('diff-copy').onclick = () => {
      if (!lastUnifiedText) { appApi.toast('Сначала выполните сравнение', 'info'); return; }
      navigator.clipboard.writeText(lastUnifiedText).then(() => appApi.toast('Diff скопирован в буфер', 'success')).catch(() => {});
    };
  }

  // ==================== 5. FLOATING COMPOSE BAR (ALT+C) ====================
  function ensureComposeBarEl(appApi) {
    let el = document.getElementById('compose-bar-float');
    if (el) return el;

    el = document.createElement('div');
    el.id = 'compose-bar-float';
    el.className = 'compose-float hidden';
    el.innerHTML = `
      <div class="compose-float-head">
        <div style="display:flex;align-items:center;gap:8px;">
          <strong style="font-size:12px;">⌨ Командная строка</strong>
          <select id="compose-target" class="input" style="height:24px;font-size:11px;padding:0 6px;width:auto;">
            <option value="active">Активная панель</option>
            <option value="tab">Все окна текущей вкладки</option>
            <option value="all">Все открытые вкладки</option>
          </select>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="font-size:10.5px;color:var(--text-muted);">Enter — отправить • Shift+Enter — перенос • ↑/↓ — история</span>
          <button class="mini-btn" id="compose-close" title="Закрыть (Esc)">✕</button>
        </div>
      </div>
      <div class="compose-float-body">
        <textarea id="compose-input" class="input mono" rows="2" placeholder="Введите команду или вставьте блок из нескольких строк..."></textarea>
        <button class="btn btn-primary" id="compose-send" style="height:auto;padding:0 14px;align-self:stretch;">Отправить ↵</button>
      </div>
    `;
    const ws = document.querySelector('.workspace') || document.body;
    ws.appendChild(el);

    const input = el.querySelector('#compose-input');
    const close = () => {
      el.classList.add('hidden');
      const tab = appApi.state.tabs.find(t => t.id === appApi.state.activeTabId);
      const sess = tab?.activeSessionId ? appApi.state.sessions.get(tab.activeSessionId) : null;
      sess?.term?.focus();
    };

    const send = () => {
      const text = input.value;
      if (!text.trim()) return;
      if (composeHistory[0] !== text) {
        composeHistory.unshift(text);
        if (composeHistory.length > 50) composeHistory.pop();
      }
      composeHistIdx = -1;

      const targetMode = el.querySelector('#compose-target').value;
      const normalized = text.replace(/\r\n/g, '\r').replace(/\n/g, '\r') + '\r';
      const targetIds = new Set();

      if (targetMode === 'all') {
        appApi.state.sessions.forEach((s, sid) => { if (s.status !== 'disconnected') targetIds.add(sid); });
      } else if (targetMode === 'tab') {
        const tab = appApi.state.tabs.find(t => t.id === appApi.state.activeTabId);
        if (tab && appApi.collectLeafIds) appApi.collectLeafIds(tab.tree).forEach(id => targetIds.add(id));
      } else {
        const tab = appApi.state.tabs.find(t => t.id === appApi.state.activeTabId);
        if (tab?.activeSessionId) targetIds.add(tab.activeSessionId);
      }

      if (!targetIds.size) {
        appApi.toast('Нет активного терминала для отправки', 'error');
        return;
      }

      targetIds.forEach(sid => appApi.fire('sendInput', { sessionId: sid, data: normalized }));
      input.value = '';
      if (targetIds.size > 1) appApi.toast(`Отправлено в панелей: ${targetIds.size}`, 'success');
    };

    el.querySelector('#compose-close').onclick = close;
    el.querySelector('#compose-send').onclick = send;
    input.onkeydown = e => {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); return; }
      if (e.key === 'ArrowUp' && !input.value.includes('\n')) {
        if (composeHistIdx + 1 < composeHistory.length) {
          e.preventDefault();
          composeHistIdx++;
          input.value = composeHistory[composeHistIdx];
        }
      } else if (e.key === 'ArrowDown' && !input.value.includes('\n')) {
        if (composeHistIdx > 0) {
          e.preventDefault();
          composeHistIdx--;
          input.value = composeHistory[composeHistIdx];
        } else if (composeHistIdx === 0) {
          e.preventDefault();
          composeHistIdx = -1;
          input.value = '';
        }
      }
    };

    return el;
  }

  function toggleComposeBar(appApi) {
    const el = ensureComposeBarEl(appApi);
    const willOpen = el.classList.contains('hidden');
    el.classList.toggle('hidden', !willOpen);
    if (willOpen) {
      const inp = el.querySelector('#compose-input');
      if (inp) setTimeout(() => inp.focus(), 10);
    }
  }

  // ==================== 6. COMPETITOR SESSION IMPORTER ====================
  async function openCompetitorImportModal(appApi) {
    let detected = { puttyCount: 0, sshConfigExists: false, sshConfigCount: 0, secureCrtDefaultExists: false };
    try {
      detected = await appApi.rpc('detectCompetitorSources', {});
    } catch (e) {
      appApi.toast('Импорт доступен после обновления AuraTerm.exe: ' + e.message, 'error');
      return;
    }

    const html = `
      <div class="modal-header">
        <div>
          <div class="modal-title">📥 Импорт сессий из других терминалов</div>
          <div class="modal-sub">Быстрый перенос хостов из PuTTY, OpenSSH, MobaXterm и SecureCRT без дубликатов.</div>
        </div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:10px;">
        <div class="list-card" style="padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;cursor:default;">
          <div style="flex:1;min-width:0;">
            <div style="font-weight:600;font-size:13px;">🖥 PuTTY (реестр Windows)</div>
            <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">
              ${detected.puttyCount > 0 ? `Найдено сохранённых сессий: <b style="color:var(--success);">${detected.puttyCount}</b>` : 'В реестре HKCU\\Software\\SimonTatham\\PuTTY\\Sessions сессии не найдены.'}
            </div>
          </div>
          <button class="btn btn-primary" id="imp-putty" ${detected.puttyCount > 0 ? '' : 'disabled'}>Импортировать</button>
        </div>

        <div class="list-card" style="padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;cursor:default;">
          <div style="flex:1;min-width:0;">
            <div style="font-weight:600;font-size:13px;">🔐 OpenSSH (~/.ssh/config)</div>
            <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">
              ${detected.sshConfigExists ? `Найден файл (~/.ssh/config), хостов: <b style="color:var(--success);">${detected.sshConfigCount}</b> (включая ProxyJump и ключи)` : 'Файл ~/.ssh/config не найден — можно выбрать любой файл вручную.'}
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;">
            ${detected.sshConfigExists ? '<button class="btn btn-primary" id="imp-ssh-def">Из ~/.ssh/config</button>' : ''}
            <button class="btn" id="imp-ssh-file">📁 Файл…</button>
          </div>
        </div>

        <div class="list-card" style="padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;cursor:default;">
          <div style="flex:1;min-width:0;">
            <div style="font-weight:600;font-size:13px;">📦 MobaXterm (.mxtsessions)</div>
            <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">Экспортируйте сессии в MobaXterm (ПКМ → Export sessions) и выберите файл <code>.mxtsessions</code> — папки сохранятся.</div>
          </div>
          <button class="btn btn-primary" id="imp-moba">📁 Выбрать файл…</button>
        </div>

        <div class="list-card" style="padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;cursor:default;">
          <div style="flex:1;min-width:0;">
            <div style="font-weight:600;font-size:13px;">🛡 SecureCRT (папка Sessions)</div>
            <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">
              ${detected.secureCrtDefaultExists ? 'Обнаружена папка VanDyke\\Config\\Sessions!' : 'Выберите папку с .ini файлами сессий SecureCRT — структура подпапок сохранится.'}
            </div>
          </div>
          <button class="btn btn-primary" id="imp-scrt">📂 Выбрать папку…</button>
        </div>

        <div id="imp-result" style="display:none;padding:10px 12px;border-radius:10px;background:rgba(48,209,88,0.12);border:1px solid var(--success);font-size:12px;"></div>
      </div>
      <div class="modal-footer">
        <button class="btn" id="imp-close">Закрыть</button>
      </div>
    `;

    window.AuraModals.showModal(html, { width: '660px' });
    document.getElementById('m-close').onclick = () => window.AuraModals.closeModal();
    document.getElementById('imp-close').onclick = () => window.AuraModals.closeModal();

    const runImport = async (source, pickFile = false) => {
      try {
        const profileId = appApi.getActiveProfileId ? appApi.getActiveProfileId() : 'default';
        const res = await appApi.rpc('importCompetitor', { source, profileId, pickFile });
        if (res.cancelled) return;
        if (res.state) appApi.applyState(res.state);
        const s = res.summary || {};
        const box = document.getElementById('imp-result');
        if (box) {
          box.style.display = 'block';
          box.innerHTML = `<b>✓ ${esc(s.source || source)}:</b> добавлено закладок: <b>${s.imported || 0}</b> (найдено: ${s.totalFound || 0}, пропущено дубликатов: ${s.skippedDuplicates || 0}).`;
        }
        appApi.toast(`Импортировано из ${s.source || source}: ${s.imported || 0}`, 'success');
      } catch (ex) {
        appApi.toast('Ошибка импорта: ' + ex.message, 'error');
      }
    };

    const pBtn = document.getElementById('imp-putty');
    if (pBtn) pBtn.onclick = () => runImport('putty');
    const sDef = document.getElementById('imp-ssh-def');
    if (sDef) sDef.onclick = () => runImport('openssh', false);
    document.getElementById('imp-ssh-file').onclick = () => runImport('openssh', true);
    document.getElementById('imp-moba').onclick = () => runImport('mobaxterm', true);
    document.getElementById('imp-scrt').onclick = () => runImport('securecrt', true);
  }

  // ==================== 7. NON-INTRUSIVE GITHUB UPDATE CHECKER ====================
  let latestUpdateInfo = null;
  let autoUpdateChecked = false;

  function openUpdateModal(appApi, info) {
    const html = `
      <div class="modal-header">
        <div class="modal-title">${info.updateAvailable ? '⬆ Доступно обновление AuraTerm' : '✓ Установлена актуальная версия'}</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:var(--surface2);border:1px solid var(--border);border-radius:10px;">
          <div>
            <div style="font-size:12px;color:var(--text-muted);">Текущая версия</div>
            <strong class="mono" style="font-size:14px;">v${esc(info.currentVersion || '2.3.0')}</strong>
          </div>
          <div style="font-size:18px;color:var(--text-muted);">→</div>
          <div style="text-align:right;">
            <div style="font-size:12px;color:var(--text-muted);">Последняя на GitHub</div>
            <strong class="mono" style="font-size:14px;color:${info.updateAvailable ? 'var(--success)' : 'var(--text)'};">v${esc(info.latestVersion || info.currentVersion || '2.3.0')}</strong>
          </div>
        </div>
        ${info.notes ? `<div style="max-height:240px;overflow-y:auto;padding:10px 12px;background:var(--term-bg);border:1px solid var(--border);border-radius:10px;font-size:11.5px;white-space:pre-wrap;line-height:1.45;">${esc(info.notes)}</div>` : ''}
      </div>
      <div class="modal-footer">
        <button class="btn" id="upd-close">Закрыть</button>
        ${info.releaseUrl ? `<button class="btn" id="upd-page">🌐 Страница релиза</button>` : ''}
        ${info.updateAvailable && info.downloadUrl ? `<button class="btn btn-primary" id="upd-dl">⬇ Скачать ZIP</button>` : ''}
      </div>
    `;
    window.AuraModals.showModal(html, { width: '560px' });
    document.getElementById('m-close').onclick = () => window.AuraModals.closeModal();
    document.getElementById('upd-close').onclick = () => window.AuraModals.closeModal();
    const pg = document.getElementById('upd-page');
    if (pg) pg.onclick = () => appApi.rpc('launchExternal', { protocol: 'Web', host: info.releaseUrl });
    const dl = document.getElementById('upd-dl');
    if (dl) dl.onclick = () => appApi.rpc('launchExternal', { protocol: 'Web', host: info.downloadUrl });
  }

  async function checkForUpdates(appApi, silent = false) {
    try {
      const info = await appApi.rpc('checkForUpdates', {});
      latestUpdateInfo = info;
      const pill = document.getElementById('btn-update-status');
      if (info && info.ok && info.updateAvailable) {
        if (pill) {
          pill.style.display = '';
          pill.textContent = `⬆ v${info.latestVersion}`;
          pill.onclick = () => openUpdateModal(appApi, info);
        }
        if (!silent) openUpdateModal(appApi, info);
      } else {
        if (pill) pill.style.display = 'none';
        if (!silent) {
          if (info && info.ok) appApi.toast(`У вас последняя версия AuraTerm (v${info.currentVersion})`, 'success');
          else appApi.toast('Не удалось проверить обновления: ' + (info?.error || 'нет сети'), 'info');
        }
      }
      return info;
    } catch (e) {
      if (!silent) appApi.toast('Проверка обновлений недоступна: ' + e.message, 'info');
      return null;
    }
  }

  function initAutoUpdateCheck(appApi) {
    if (autoUpdateChecked) return;
    autoUpdateChecked = true;
    if (appApi.state.settings.checkUpdatesOnStart === false) return;
    setTimeout(() => checkForUpdates(appApi, true), 2600);
  }

  // ==================== 8. INTERACTIVE CDP / LLDP TOPOLOGY MAP (OPT-IN) ====================
  const topoState = {
    nodes: new Map(), // id -> { id, label, ip, platform, role, x, y }
    edges: new Map(), // key -> { from, to, localPort, remotePort, proto }
    layout: 'tree',   // tree | ring | force
    buffers: new Map(), // sessionId -> rolling text
    refreshFn: null
  };

  function normDeviceName(raw) {
    return String(raw || '').trim().split('.')[0].replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32);
  }

  function upsertTopoNode(id, patch) {
    const cleanId = normDeviceName(id);
    if (!cleanId) return null;
    const prev = topoState.nodes.get(cleanId) || { id: cleanId, label: cleanId, ip: '', platform: '', role: 'switch', x: null, y: null };
    const merged = {
      ...prev,
      ip: patch.ip || prev.ip,
      platform: patch.platform || prev.platform,
      role: patch.role || prev.role
    };
    topoState.nodes.set(cleanId, merged);
    return merged;
  }

  function upsertTopoEdge(fromId, toId, localPort, remotePort, proto) {
    const a = normDeviceName(fromId);
    const b = normDeviceName(toId);
    if (!a || !b || a.toLowerCase() === b.toLowerCase()) return false;
    const sorted = [a, b].sort((x, y) => x.localeCompare(y));
    const key = `${sorted[0]}|${sorted[1]}|${localPort || ''}|${remotePort || ''}`;
    if (topoState.edges.has(key)) return false;
    topoState.edges.set(key, { from: a, to: b, localPort: localPort || '', remotePort: remotePort || '', proto: proto || 'LLDP' });
    return true;
  }

  function parseTopologyText(sourceHost, rawText) {
    const text = stripAnsi(rawText || '');
    if (!text) return 0;
    const srcName = normDeviceName(sourceHost) || 'Local-Switch';
    let added = 0;

    // 1. Cisco / BDCOM CDP detail blocks: "Device ID: ..." ... "Interface: ..., Port ID (outgoing port): ..."
    const cdpBlocks = text.split(/(?=Device ID\s*:)/i);
    for (const blk of cdpBlocks) {
      const mId = blk.match(/Device ID\s*:\s*([^\r\n]+)/i);
      if (!mId) continue;
      const peer = normDeviceName(mId[1]);
      if (!peer) continue;
      const mIp = blk.match(/IP(?:v4)?\s+address\s*:\s*(\d+\.\d+\.\d+\.\d+)/i);
      const mPlat = blk.match(/Platform\s*:\s*([^,\r\n]+)/i);
      const mIf = blk.match(/Interface\s*:\s*([^,\r\n]+),\s*Port ID[^:]*:\s*([^\r\n]+)/i);
      upsertTopoNode(srcName, { role: 'core' });
      upsertTopoNode(peer, { ip: mIp ? mIp[1] : '', platform: mPlat ? mPlat[1].trim() : '' });
      if (upsertTopoEdge(srcName, peer, mIf ? mIf[1].trim() : '', mIf ? mIf[2].trim() : '', 'CDP')) added++;
    }

    // 2. LLDP detail blocks: "System Name: ..." + "Local Intf/Port: ..." + "Port id: ..."
    const lldpBlocks = text.split(/(?=Local Intf\s*:|Chassis id\s*:|Local Interface\s*:)/i);
    for (const blk of lldpBlocks) {
      const mSys = blk.match(/System Name\s*:\s*([^\r\n]+)/i);
      if (!mSys) continue;
      const peer = normDeviceName(mSys[1]);
      if (!peer) continue;
      const mLoc = blk.match(/Local\s+(?:Intf|Interface|Port)\s*:\s*([^\r\n]+)/i);
      const mRem = blk.match(/Port\s+(?:id|ID)\s*:\s*([^\r\n]+)/i);
      const mIp = blk.match(/Management\s+Address(?:es)?[\s\S]{0,60}?(\d+\.\d+\.\d+\.\d+)/i);
      const mDesc = blk.match(/System Description\s*:\s*([^\r\n]{1,42})/i);
      upsertTopoNode(srcName, { role: 'core' });
      upsertTopoNode(peer, { ip: mIp ? mIp[1] : '', platform: mDesc ? mDesc[1].trim() : '' });
      if (upsertTopoEdge(srcName, peer, mLoc ? mLoc[1].trim() : '', mRem ? mRem[1].trim() : '', 'LLDP')) added++;
    }

    // 3. Compact table lines: "SW-ACCESS-01   Gig 0/1   120   S I   WS-C2960   Gig 0/24" or "SW-02  Gi1/0/1  120  B,R  Gi0/1"
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    for (const line of lines) {
      const mTbl = line.match(/^([A-Za-z0-9._-]{3,28})\s+((?:Gi|Gig|Te|Ten|Fa|Eth|GE|XGE|XG|Po|eth|sfp|ether)[\w\/.-]+)\s+\d{1,4}\s+.*?\s+((?:Gi|Gig|Te|Ten|Fa|Eth|GE|XGE|XG|Po|eth|sfp|ether)[\w\/.-]+)\s*$/i);
      if (mTbl) {
        const peer = normDeviceName(mTbl[1]);
        if (peer && !/^(Device|System|Local|Capability)$/i.test(peer)) {
          upsertTopoNode(srcName, { role: 'core' });
          upsertTopoNode(peer, {});
          if (upsertTopoEdge(srcName, peer, mTbl[2], mTbl[3], 'CDP/LLDP')) added++;
        }
      }
    }

    if (added > 0 && topoState.refreshFn) topoState.refreshFn();
    return added;
  }

  function feedTopologyOutput(sessionId, rawChunk, appApi) {
    // 100% zero overhead when disabled in Settings!
    if (!appApi?.state?.settings?.enableTopologyCollector) return;
    if (!rawChunk) return;
    const prev = topoState.buffers.get(sessionId) || '';
    const next = (prev + stripAnsi(rawChunk)).slice(-4096);
    topoState.buffers.set(sessionId, next);

    if (/Device ID\s*:|System Name\s*:|Capability Codes|Local Intf/i.test(next)) {
      const sess = appApi.state.sessions.get(sessionId);
      const srcLabel = sess?.req?.host || sess?.title || 'Host';
      const added = parseTopologyText(srcLabel, next);
      if (added > 0) topoState.buffers.set(sessionId, '');
    }
  }

  function shortenPort(p) {
    return String(p || '')
      .replace(/[`'"]/g, '')
      .replace(/TenGigabitEthernet/gi, 'Te')
      .replace(/GigabitEthernet/gi, 'Gi')
      .replace(/FastEthernet/gi, 'Fa')
      .replace(/Ethernet/gi, 'Eth')
      .trim()
      .slice(0, 18);
  }

  function resolveNodeCollisions(arr) {
    const minDx = 158;
    const minDy = 78;
    for (let pass = 0; pass < 36; pass++) {
      let moved = false;
      for (let i = 0; i < arr.length; i++) {
        for (let j = i + 1; j < arr.length; j++) {
          let dx = arr[i].x - arr[j].x;
          let dy = arr[i].y - arr[j].y;
          if (Math.abs(dx) < 0.1 && Math.abs(dy) < 0.1) { dx = 1; dy = 0.5; }
          const ox = minDx - Math.abs(dx);
          const oy = minDy - Math.abs(dy);
          if (ox > 0 && oy > 0) {
            moved = true;
            if (ox < oy) {
              const push = (ox / 2 + 1) * (dx >= 0 ? 1 : -1);
              arr[i].x += push;
              arr[j].x -= push;
            } else {
              const push = (oy / 2 + 1) * (dy >= 0 ? 1 : -1);
              arr[i].y += push;
              arr[j].y -= push;
            }
          }
        }
      }
      if (!moved) break;
    }
  }

  function layoutTopologyNodes(width, height, mode) {
    const arr = Array.from(topoState.nodes.values());
    const n = arr.length;
    if (!n) return;
    const cx = width / 2;
    const cy = height / 2;

    if (mode === 'ring') {
      const rx = Math.max(180, Math.min(width * 0.42, n * 34));
      const ry = Math.max(130, Math.min(height * 0.40, n * 24));
      arr.forEach((node, i) => {
        const ang = (2 * Math.PI * i) / n - Math.PI / 2;
        node.x = cx + rx * Math.cos(ang);
        node.y = cy + ry * Math.sin(ang);
      });
      resolveNodeCollisions(arr);
      return;
    }

    if (mode === 'tree') {
      const adj = new Map();
      arr.forEach(x => adj.set(x.id, []));
      topoState.edges.forEach(e => {
        adj.get(e.from)?.push(e.to);
        adj.get(e.to)?.push(e.from);
      });
      const root = [...arr].sort((a, b) => (adj.get(b.id).length - adj.get(a.id).length) || (a.role === 'core' ? -1 : 1))[0];
      const depth = new Map([[root.id, 0]]);
      const q = [root.id];
      while (q.length) {
        const cur = q.shift();
        for (const nb of (adj.get(cur) || [])) {
          if (!depth.has(nb)) { depth.set(nb, depth.get(cur) + 1); q.push(nb); }
        }
      }
      arr.forEach(x => { if (!depth.has(x.id)) depth.set(x.id, 1); });
      const levels = new Map();
      arr.forEach(x => {
        const d = depth.get(x.id);
        if (!levels.has(d)) levels.set(d, []);
        levels.get(d).push(x);
      });
      const maxLvl = Math.max(...levels.keys(), 1);
      const rowGap = Math.max(130, (height - 120) / Math.max(1, maxLvl));
      levels.forEach((list, d) => {
        const y = 70 + d * rowGap;
        const span = Math.max(width - 140, list.length * 170);
        const startX = cx - span / 2;
        list.forEach((node, idx) => {
          node.x = list.length === 1 ? cx : startX + (idx / (list.length - 1)) * span;
          node.y = maxLvl === 0 ? cy : y;
        });
      });
      resolveNodeCollisions(arr);
      return;
    }

    // Force-directed relaxation with strict bounding-box collision avoidance
    arr.forEach((node, i) => {
      const ang = (2 * Math.PI * i) / n;
      const rad = Math.max(160, n * 24);
      node.x = cx + Math.cos(ang) * rad;
      node.y = cy + Math.sin(ang) * (rad * 0.72);
    });
    const edges = Array.from(topoState.edges.values());
    for (let iter = 0; iter < 80; iter++) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          let dx = arr[i].x - arr[j].x;
          let dy = arr[i].y - arr[j].y;
          const dist = Math.hypot(dx, dy) || 1;
          const rep = 22000 / (dist * dist);
          dx = (dx / dist) * rep;
          dy = (dy / dist) * rep;
          arr[i].x += dx; arr[i].y += dy;
          arr[j].x -= dx; arr[j].y -= dy;
        }
      }
      for (const e of edges) {
        const a = topoState.nodes.get(e.from);
        const b = topoState.nodes.get(e.to);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const pull = (dist - 210) * 0.05;
        a.x += (dx / dist) * pull; a.y += (dy / dist) * pull;
        b.x -= (dx / dist) * pull; b.y -= (dy / dist) * pull;
      }
      // Gentle gravity toward center
      for (const node of arr) {
        node.x += (cx - node.x) * 0.015;
        node.y += (cy - node.y) * 0.015;
      }
    }
    resolveNodeCollisions(arr);
  }

  function openTopologyModal(appApi) {
    const settings = appApi.state.settings;
    const W = 960, H = 500;
    let cam = { x: 0, y: 0, w: W, h: H };
    let showPortLabels = true;
    let isFullscreen = false;
    let draggingNode = null;
    let dragOffset = { x: 0, y: 0 };
    let panning = false;
    let panStartClient = { x: 0, y: 0 };
    let panStartCam = { x: 0, y: 0 };

    const updateViewBox = () => {
      const svg = document.getElementById('topo-svg');
      if (!svg) return;
      svg.setAttribute('viewBox', `${cam.x.toFixed(1)} ${cam.y.toFixed(1)} ${cam.w.toFixed(1)} ${cam.h.toFixed(1)}`);
      const zLbl = document.getElementById('topo-zoom-lbl');
      if (zLbl) zLbl.textContent = `${Math.round((W / cam.w) * 100)}%`;
    };

    const fitCameraToNodes = () => {
      const nodes = Array.from(topoState.nodes.values());
      if (!nodes.length) { cam = { x: 0, y: 0, w: W, h: H }; updateViewBox(); return; }
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const n of nodes) {
        minX = Math.min(minX, n.x - 95);
        maxX = Math.max(maxX, n.x + 95);
        minY = Math.min(minY, n.y - 55);
        maxY = Math.max(maxY, n.y + 55);
      }
      const bw = Math.max(420, maxX - minX);
      const bh = Math.max(260, maxY - minY);
      const scale = Math.max(bw / W, bh / H, 0.85);
      const vw = W * scale;
      const vh = H * scale;
      cam = {
        x: (minX + maxX) / 2 - vw / 2,
        y: (minY + maxY) / 2 - vh / 2,
        w: vw,
        h: vh
      };
      updateViewBox();
    };

    const clientToSvg = (svg, clientX, clientY) => {
      const rect = svg.getBoundingClientRect();
      return {
        x: cam.x + ((clientX - rect.left) / Math.max(1, rect.width)) * cam.w,
        y: cam.y + ((clientY - rect.top) / Math.max(1, rect.height)) * cam.h
      };
    };

    const syncEdgePositions = () => {
      const svg = document.getElementById('topo-svg');
      if (!svg) return;
      const edges = Array.from(topoState.edges.values());
      edges.forEach((e, idx) => {
        const a = topoState.nodes.get(e.from);
        const b = topoState.nodes.get(e.to);
        if (!a || !b) return;
        const line = svg.querySelector(`[data-edge-line="${idx}"]`);
        if (line) {
          line.setAttribute('x1', a.x.toFixed(1));
          line.setAttribute('y1', a.y.toFixed(1));
          line.setAttribute('x2', b.x.toFixed(1));
          line.setAttribute('y2', b.y.toFixed(1));
        }
        const lblG = svg.querySelector(`[data-edge-lbl="${idx}"]`);
        if (lblG) {
          // Slight stagger along line so neighboring link badges don't stack directly on top of each other
          const t = 0.5 + ((idx % 3) - 1) * 0.08;
          const mx = a.x + (b.x - a.x) * t;
          const my = a.y + (b.y - a.y) * t;
          lblG.setAttribute('transform', `translate(${mx.toFixed(1)}, ${my.toFixed(1)})`);
        }
      });
    };

    const renderGraph = (reLayout = false) => {
      const svg = document.getElementById('topo-svg');
      const stats = document.getElementById('topo-stats');
      if (!svg) return;
      const nodes = Array.from(topoState.nodes.values());
      const edges = Array.from(topoState.edges.values());
      if (stats) stats.textContent = `Узлов: ${nodes.length} • Связей: ${edges.length}`;

      if (!nodes.length) {
        cam = { x: 0, y: 0, w: W, h: H };
        updateViewBox();
        svg.innerHTML = `<text x="${W / 2}" y="${H / 2 - 12}" text-anchor="middle" fill="var(--text-muted)" font-size="14">Карта пока пуста</text>
          <text x="${W / 2}" y="${H / 2 + 14}" text-anchor="middle" fill="var(--text-muted)" font-size="12" opacity="0.8">Включите автосбор и выполните show cdp/lldp neighbors на коммутаторе, вставьте вывод вручную или нажмите «✨ Пример сети»</text>`;
        return;
      }

      if (reLayout || nodes.some(n => n.x === null || n.y === null)) {
        layoutTopologyNodes(W, H, topoState.layout);
        fitCameraToNodes();
      } else {
        updateViewBox();
      }

      const linesSvg = edges.map((e, idx) => {
        const a = topoState.nodes.get(e.from);
        const b = topoState.nodes.get(e.to);
        if (!a || !b) return '';
        return `<line data-edge-line="${idx}" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="var(--accent)" stroke-opacity="0.55" stroke-width="2" />`;
      }).join('');

      const labelsSvg = showPortLabels ? edges.map((e, idx) => {
        const a = topoState.nodes.get(e.from);
        const b = topoState.nodes.get(e.to);
        if (!a || !b) return '';
        const p1 = shortenPort(e.localPort);
        const p2 = shortenPort(e.remotePort);
        const lbl = [p1, p2].filter(Boolean).join(' ↔ ');
        if (!lbl) return '';
        const t = 0.5 + ((idx % 3) - 1) * 0.08;
        const mx = a.x + (b.x - a.x) * t;
        const my = a.y + (b.y - a.y) * t;
        const rw = Math.max(44, lbl.length * 6.0 + 12);
        return `
          <g data-edge-lbl="${idx}" transform="translate(${mx.toFixed(1)}, ${my.toFixed(1)})" style="pointer-events:none;">
            <rect x="${(-rw / 2).toFixed(1)}" y="-9" width="${rw.toFixed(1)}" height="17" rx="5" fill="var(--surface)" fill-opacity="0.94" stroke="var(--border-strong)" stroke-width="1" />
            <text x="0" y="3" text-anchor="middle" fill="var(--text-muted)" font-size="9.5" font-family="var(--font-mono)">${esc(lbl)}</text>
          </g>`;
      }).join('') : '';

      const nodeSvg = nodes.map(n => {
        const fill = n.role === 'core' ? 'var(--accent)' : 'var(--surface2)';
        const stroke = n.role === 'core' ? '#fff' : 'var(--accent)';
        const textColor = n.role === 'core' ? '#fff' : 'var(--text)';
        return `
          <g class="topo-node" data-nid="${esc(n.id)}" transform="translate(${n.x.toFixed(1)}, ${n.y.toFixed(1)})" style="cursor:grab;">
            <rect x="-66" y="-23" width="132" height="46" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="1.6" />
            <text x="0" y="-3" text-anchor="middle" fill="${textColor}" font-size="11.5" font-weight="600">${esc(n.label.slice(0, 18))}</text>
            <text x="0" y="13" text-anchor="middle" fill="${n.role === 'core' ? 'rgba(255,255,255,0.88)' : 'var(--text-muted)'}" font-size="9.5" font-family="var(--font-mono)">${esc(n.ip || n.platform.slice(0, 18) || 'Switch')}</text>
            <title>${esc(n.label)}${n.ip ? '\nIP: ' + n.ip : ''}${n.platform ? '\nПлатформа: ' + n.platform : ''}${n.ip ? '\n(Двойной клик — подключиться по SSH)' : ''}</title>
          </g>`;
      }).join('');

      svg.innerHTML = linesSvg + labelsSvg + nodeSvg;

      // Bind node mousedown + dblclick (drag movement handled smoothly without rebuilding DOM!)
      svg.querySelectorAll('.topo-node').forEach(g => {
        const nid = g.dataset.nid;
        g.onmousedown = ev => {
          if (ev.button !== 0) return;
          ev.stopPropagation();
          const nd = topoState.nodes.get(nid);
          if (!nd) return;
          const pt = clientToSvg(svg, ev.clientX, ev.clientY);
          draggingNode = { node: nd, el: g };
          dragOffset = { x: nd.x - pt.x, y: nd.y - pt.y };
          g.style.cursor = 'grabbing';
        };
        g.ondblclick = ev => {
          ev.stopPropagation();
          const nd = topoState.nodes.get(nid);
          if (nd?.ip && appApi.openConnection) {
            close();
            appApi.openConnection({ protocol: 'Ssh', host: nd.ip, port: 22 }, 'tab');
          } else {
            appApi.toast(`У узла «${nid}» не определён IP-адрес`, 'info');
          }
        };
      });
    };

    const html = `
      <div class="modal-header">
        <div>
          <div class="modal-title">🗺 Интерактивная карта сети (CDP / LLDP)</div>
          <div class="modal-sub">Перетаскивайте узлы мышкой, зум — колёсиком, панорама — перетаскивание фона. При отключении автосбора — 0% нагрузки.</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button class="mini-btn" id="topo-fs-btn" title="Развернуть на весь экран / вернуть размер" style="width:auto;padding:0 8px;font-size:11.5px;">⛶ Во весь экран</button>
          <button class="mini-btn" id="m-close">✕</button>
        </div>
      </div>
      <div class="modal-body" id="topo-modal-body" style="display:flex;flex-direction:column;gap:8px;max-height:82vh;overflow-y:auto;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:7px 10px;background:var(--surface2);border:1px solid var(--border);border-radius:10px;">
          <label class="checkbox-row" style="font-size:12px;">
            <input type="checkbox" id="topo-enable-cb" ${settings.enableTopologyCollector ? 'checked' : ''} />
            <span><strong>Автосбор из консоли (CDP / LLDP)</strong> — пассивно читает вывод <code>show cdp/lldp neighbors</code></span>
          </label>
          <span class="pill muted" id="topo-stats" style="font-size:11px;">Узлов: 0 • Связей: 0</span>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button class="btn topo-lay ${topoState.layout === 'tree' ? 'btn-primary' : ''}" data-lay="tree" style="height:26px;font-size:11.5px;padding:0 10px;">🌳 Иерархия</button>
            <button class="btn topo-lay ${topoState.layout === 'ring' ? 'btn-primary' : ''}" data-lay="ring" style="height:26px;font-size:11.5px;padding:0 10px;">⭕ Кольцо</button>
            <button class="btn topo-lay ${topoState.layout === 'force' ? 'btn-primary' : ''}" data-lay="force" style="height:26px;font-size:11.5px;padding:0 10px;">🕸 Свободная</button>
            <button class="btn" id="topo-labels-btn" style="height:26px;font-size:11.5px;padding:0 9px;" title="Показать / скрыть подписи портов на линиях">🏷 Порты: ВКЛ</button>
          </div>
          <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;">
            <button class="btn" id="topo-zoom-out" style="height:26px;padding:0 8px;" title="Отдалить">−</button>
            <span id="topo-zoom-lbl" class="mono" style="font-size:11px;min-width:38px;text-align:center;color:var(--text-muted);">100%</span>
            <button class="btn" id="topo-zoom-in" style="height:26px;padding:0 8px;" title="Приблизить">＋</button>
            <button class="btn" id="topo-fit" style="height:26px;font-size:11.5px;padding:0 8px;" title="Вместить всю карту в окно">⊞ Вместить</button>
            <button class="btn" id="topo-paste-toggle" style="height:26px;font-size:11.5px;padding:0 9px;">📋 Вставить</button>
            <button class="btn" id="topo-demo" style="height:26px;font-size:11.5px;padding:0 9px;">✨ Пример</button>
            <button class="btn" id="topo-export" style="height:26px;font-size:11.5px;padding:0 9px;">💾 SVG</button>
            <button class="btn btn-danger" id="topo-clear" style="height:26px;font-size:11.5px;padding:0 9px;" title="Очистить карту">🗑</button>
          </div>
        </div>

        <div id="topo-paste-box" style="display:none;padding:10px;background:var(--surface2);border:1px solid var(--border);border-radius:10px;">
          <div style="display:flex;gap:8px;margin-bottom:6px;align-items:center;">
            <span style="font-size:11.5px;">Имя исходного узла:</span>
            <input id="topo-src-name" class="input mono" value="Core-SW-01" style="width:180px;height:26px;font-size:11.5px;" />
          </div>
          <textarea id="topo-paste-ta" class="input mono" rows="4" style="width:100%;font-size:11px;padding:6px;" placeholder="Вставьте вывод show cdp neighbors detail / show lldp neighbors..."></textarea>
          <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:6px;">
            <button class="btn" id="topo-paste-cancel" style="height:26px;font-size:11.5px;">Скрыть</button>
            <button class="btn btn-primary" id="topo-paste-go" style="height:26px;font-size:11.5px;">Построить связи</button>
          </div>
        </div>

        <div id="topo-canvas-wrap" style="border:1px solid var(--border);border-radius:12px;background:var(--term-bg);overflow:hidden;flex:1;min-height:420px;display:flex;">
          <svg id="topo-svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:440px;display:block;user-select:none;cursor:grab;"></svg>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" id="topo-close">Закрыть</button>
      </div>
    `;

    window.AuraModals.showModal(html, { width: '980px' });
    topoState.refreshFn = () => renderGraph(true);

    const svgEl = document.getElementById('topo-svg');

    const onWindowMouseMove = ev => {
      if (draggingNode) {
        const pt = clientToSvg(svgEl, ev.clientX, ev.clientY);
        draggingNode.node.x = pt.x + dragOffset.x;
        draggingNode.node.y = pt.y + dragOffset.y;
        draggingNode.el.setAttribute('transform', `translate(${draggingNode.node.x.toFixed(1)}, ${draggingNode.node.y.toFixed(1)})`);
        syncEdgePositions();
      } else if (panning) {
        const rect = svgEl.getBoundingClientRect();
        const dx = ((ev.clientX - panStartClient.x) / Math.max(1, rect.width)) * cam.w;
        const dy = ((ev.clientY - panStartClient.y) / Math.max(1, rect.height)) * cam.h;
        cam.x = panStartCam.x - dx;
        cam.y = panStartCam.y - dy;
        updateViewBox();
      }
    };

    const onWindowMouseUp = () => {
      if (draggingNode) {
        draggingNode.el.style.cursor = 'grab';
        draggingNode = null;
      }
      if (panning) {
        panning = false;
        svgEl.style.cursor = 'grab';
      }
    };

    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);

    svgEl.onmousedown = ev => {
      if (ev.button !== 0 || ev.target.closest('.topo-node')) return;
      panning = true;
      panStartClient = { x: ev.clientX, y: ev.clientY };
      panStartCam = { x: cam.x, y: cam.y };
      svgEl.style.cursor = 'grabbing';
    };

    const zoomBy = (factor, clientX, clientY) => {
      const newW = Math.max(W * 0.25, Math.min(W * 4, cam.w * factor));
      const newH = (newW / W) * H;
      const rect = svgEl.getBoundingClientRect();
      const rx = clientX !== undefined ? (clientX - rect.left) / Math.max(1, rect.width) : 0.5;
      const ry = clientY !== undefined ? (clientY - rect.top) / Math.max(1, rect.height) : 0.5;
      cam.x += (cam.w - newW) * rx;
      cam.y += (cam.h - newH) * ry;
      cam.w = newW;
      cam.h = newH;
      updateViewBox();
    };

    svgEl.addEventListener('wheel', ev => {
      ev.preventDefault();
      zoomBy(ev.deltaY < 0 ? 0.86 : 1.16, ev.clientX, ev.clientY);
    }, { passive: false });

    const close = () => {
      topoState.refreshFn = null;
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
      window.AuraModals.closeModal();
    };
    document.getElementById('m-close').onclick = close;
    document.getElementById('topo-close').onclick = close;

    document.getElementById('topo-fs-btn').onclick = () => {
      isFullscreen = !isFullscreen;
      const modalBox = document.querySelector('#modal-backdrop .modal');
      const bodyEl = document.getElementById('topo-modal-body');
      const btnFs = document.getElementById('topo-fs-btn');
      if (modalBox) {
        modalBox.style.maxWidth = isFullscreen ? '97vw' : '980px';
        modalBox.style.width = isFullscreen ? '97vw' : '92vw';
      }
      if (bodyEl) bodyEl.style.maxHeight = isFullscreen ? '86vh' : '82vh';
      svgEl.style.height = isFullscreen ? '70vh' : '440px';
      if (btnFs) btnFs.textContent = isFullscreen ? '🗗 Обычный размер' : '⛶ Во весь экран';
    };

    document.getElementById('topo-zoom-in').onclick = () => zoomBy(0.8);
    document.getElementById('topo-zoom-out').onclick = () => zoomBy(1.25);
    document.getElementById('topo-fit').onclick = () => fitCameraToNodes();

    document.getElementById('topo-labels-btn').onclick = e => {
      showPortLabels = !showPortLabels;
      e.target.textContent = showPortLabels ? '🏷 Порты: ВКЛ' : '🏷 Порты: СКР';
      renderGraph(false);
    };

    document.getElementById('topo-enable-cb').onchange = async e => {
      settings.enableTopologyCollector = e.target.checked;
      if (!e.target.checked) topoState.buffers.clear();
      await appApi.rpc('saveSettings', settings);
      updateToolsStatusDot(appApi);
      appApi.toast(e.target.checked ? 'Автосбор топологии CDP/LLDP включён' : 'Автосбор топологии полностью отключён', 'info');
    };

    document.querySelectorAll('.topo-lay').forEach(btn => {
      btn.onclick = () => {
        topoState.layout = btn.dataset.lay;
        document.querySelectorAll('.topo-lay').forEach(b => b.classList.toggle('btn-primary', b === btn));
        renderGraph(true);
      };
    });

    document.getElementById('topo-paste-toggle').onclick = () => {
      const box = document.getElementById('topo-paste-box');
      box.style.display = box.style.display === 'none' ? 'block' : 'none';
    };
    document.getElementById('topo-paste-cancel').onclick = () => {
      document.getElementById('topo-paste-box').style.display = 'none';
    };
    document.getElementById('topo-paste-go').onclick = () => {
      const src = document.getElementById('topo-src-name').value.trim() || 'Core-SW';
      const txt = document.getElementById('topo-paste-ta').value;
      const n = parseTopologyText(src, txt);
      appApi.toast(n > 0 ? `Добавлено связей: ${n}` : 'Связи CDP/LLDP не распознаны в тексте', n > 0 ? 'success' : 'info');
      renderGraph(true);
    };

    document.getElementById('topo-demo').onclick = () => {
      const sample = [
        'Device ID: Dist-SW-North\nIP address: 10.10.0.2\nPlatform: Cisco WS-C3750X\nInterface: Te1/0/1, Port ID (outgoing port): Te1/1/1',
        'Device ID: Dist-SW-South\nIP address: 10.10.0.3\nPlatform: Huawei S5720\nInterface: Te1/0/2, Port ID (outgoing port): XG0/0/1',
        'Device ID: OLT-BDCOM-01\nIP address: 10.10.1.10\nPlatform: BDCOM P3310D\nInterface: Gi1/0/5, Port ID (outgoing port): G0/1',
        'Device ID: Edge-MikroTik\nIP address: 10.10.0.1\nPlatform: CCR2004-1G-12S+\nInterface: Te1/0/24, Port ID (outgoing port): sfp-sfpplus1'
      ].join('\n');
      parseTopologyText('Core-SW-01', sample);
      parseTopologyText('Dist-SW-North', 'Device ID: Access-Floor-1\nIP address: 10.10.2.11\nPlatform: D-Link DGS-1210\nInterface: Gi1/0/10, Port ID (outgoing port): Gi0/24\nDevice ID: Access-Floor-2\nIP address: 10.10.2.12\nPlatform: Cisco C2960\nInterface: Gi1/0/11, Port ID (outgoing port): Gi0/24');
      renderGraph(true);
    };

    document.getElementById('topo-clear').onclick = () => {
      topoState.nodes.clear();
      topoState.edges.clear();
      topoState.buffers.clear();
      renderGraph(true);
    };

    document.getElementById('topo-export').onclick = () => {
      if (!svgEl || !topoState.nodes.size) { appApi.toast('Нет данных для экспорта', 'info'); return; }
      const vb = svgEl.getAttribute('viewBox') || `0 0 ${W} ${H}`;
      const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" style="background:#0d1117;font-family:Segoe UI,sans-serif;">${svgEl.innerHTML}</svg>`;
      appApi.rpc('saveTextFile', { defaultName: 'auraterm-topology.svg', content: xml }).then(r => {
        if (r && r.saved) appApi.toast('Схема сохранена: ' + r.filePath, 'success');
      }).catch(ex => appApi.toast(ex.message, 'error'));
    };

    renderGraph(true);
  }

  // ==================== 10. NETWORK DIAGNOSTICS SUITE (On-Demand, 0% Idle Overhead) ====================
  const netDiagState = {
    activeTab: 'subnet',
    activeScanId: null,
    scanning: false,
    subnets: [],
    subnetTarget: '',
    subnetHosts: [],
    subnetProgress: { done: 0, total: 0, found: 0, elapsedMs: 0, cancelled: false },
    portHost: '',
    portSpec: '22,23,80,443,161,3389,5900,8006,8080,8291,8443',
    openPorts: [],
    portProgress: { done: 0, total: 0, openCount: 0, elapsedMs: 0, cancelled: false, error: '' },
    wolMac: '',
    wolName: '',
    wolBroadcast: '255.255.255.255',
    wolPort: 9,
    localPorts: [],
    localFilter: '',
    localListenOnly: true,
    onEventHook: null
  };

  function onNetDiagEvent(ev) {
    if (!ev || !ev.kind) return;
    if (netDiagState.activeScanId && ev.scanId && ev.scanId !== netDiagState.activeScanId) return;

    if (ev.kind === 'subnetHost') {
      netDiagState.subnetHosts.push(ev);
      netDiagState.subnetHosts.sort((a, b) => (a.ipOrder || 0) - (b.ipOrder || 0));
    } else if (ev.kind === 'subnetProgress') {
      netDiagState.subnetProgress = { ...netDiagState.subnetProgress, done: ev.done, total: ev.total, found: ev.found };
    } else if (ev.kind === 'subnetDone') {
      netDiagState.scanning = false;
      netDiagState.subnetProgress = { done: ev.done, total: ev.total, found: ev.found, elapsedMs: ev.elapsedMs || 0, cancelled: !!ev.cancelled };
    } else if (ev.kind === 'portOpen') {
      netDiagState.openPorts.push(ev);
      netDiagState.openPorts.sort((a, b) => (a.port || 0) - (b.port || 0));
    } else if (ev.kind === 'portProgress') {
      netDiagState.portProgress = { ...netDiagState.portProgress, done: ev.done, total: ev.total, openCount: ev.openCount };
    } else if (ev.kind === 'portDone') {
      netDiagState.scanning = false;
      netDiagState.portProgress = {
        done: ev.done,
        total: ev.total,
        openCount: ev.openCount,
        elapsedMs: ev.elapsedMs || 0,
        cancelled: !!ev.cancelled,
        error: ev.error || ''
      };
    }

    if (typeof netDiagState.onEventHook === 'function') {
      netDiagState.onEventHook(ev);
    }
  }

  async function openNetworkDiagnosticsModal(appApi, initialTab = null, prefill = {}) {
    if (initialTab) netDiagState.activeTab = initialTab;
    if (prefill.host) netDiagState.portHost = prefill.host;
    if (prefill.mac) netDiagState.wolMac = prefill.mac;
    if (prefill.name) netDiagState.wolName = prefill.name;

    const cleanup = () => {
      netDiagState.onEventHook = null;
      if (netDiagState.scanning) {
        netDiagState.scanning = false;
        netDiagState.activeScanId = null;
        try { appApi.fire('netDiagStop', {}); } catch {}
      }
      window.AuraModals.closeModal();
    };

    const html = `
      <div class="modal-header">
        <div class="modal-title">🌐 Сетевая диагностика</div>
        <button class="mini-btn" id="m-close">✕</button>
      </div>
      <div class="modal-body" style="gap:8px;">
        <div class="netdiag-tabs" id="nd-tabs">
          <button type="button" class="netdiag-tab ${netDiagState.activeTab === 'subnet' ? 'active' : ''}" data-nd-tab="subnet">🔍 Сканер подсети</button>
          <button type="button" class="netdiag-tab ${netDiagState.activeTab === 'ports' ? 'active' : ''}" data-nd-tab="ports">🔌 Сканер портов</button>
          <button type="button" class="netdiag-tab ${netDiagState.activeTab === 'wol' ? 'active' : ''}" data-nd-tab="wol">⚡ Wake-on-LAN</button>
          <button type="button" class="netdiag-tab ${netDiagState.activeTab === 'local' ? 'active' : ''}" data-nd-tab="local">📡 Локальные порты</button>
        </div>
        <div id="nd-pane"></div>
      </div>
      <div class="modal-footer">
        <div style="font-size:11.5px;color:var(--text-muted);margin-right:auto;">0% фоновой нагрузки: сканирование останавливается сразу после закрытия окна.</div>
        <button class="btn btn-primary" id="nd-close-btn">Закрыть</button>
      </div>
    `;

    window.AuraModals.showModal(html, { width: '920px' });
    document.getElementById('m-close').onclick = cleanup;
    document.getElementById('nd-close-btn').onclick = cleanup;

    const backdrop = document.getElementById('modal-backdrop');
    if (backdrop) {
      const prevClick = backdrop.onclick;
      backdrop.onclick = e => {
        if (e.target === backdrop) cleanup();
        else if (prevClick) prevClick(e);
      };
    }

    // Load local NIC subnets once on open
    if (!netDiagState.subnets.length) {
      try {
        const res = await appApi.rpc('netDiagGetSubnets', {});
        netDiagState.subnets = Array.isArray(res?.subnets) ? res.subnets : [];
        if (!netDiagState.subnetTarget && netDiagState.subnets.length) {
          netDiagState.subnetTarget = netDiagState.subnets[0].cidr;
        }
      } catch {}
    }

    function stopActiveScan() {
      netDiagState.scanning = false;
      netDiagState.activeScanId = null;
      appApi.rpc('netDiagStop', {}).catch(() => {});
    }

    function switchTab(tab) {
      if (netDiagState.scanning) stopActiveScan();
      netDiagState.activeTab = tab;
      document.querySelectorAll('#nd-tabs .netdiag-tab').forEach(b => {
        b.classList.toggle('active', b.dataset.ndTab === tab);
      });
      renderPane();
    }

    document.querySelectorAll('#nd-tabs .netdiag-tab').forEach(b => {
      b.onclick = () => switchTab(b.dataset.ndTab);
    });

    function connectFromDiag(protocol, host, port) {
      cleanup();
      appApi.openConnection({ protocol, host, port }, 'tab');
    }

    function renderSubnetRows() {
      const tbody = document.getElementById('nd-sub-tbody');
      const statsEl = document.getElementById('nd-sub-stats');
      const barEl = document.getElementById('nd-sub-bar');
      const btnStart = document.getElementById('nd-sub-start');
      const btnStop = document.getElementById('nd-sub-stop');
      if (!tbody) return;

      const p = netDiagState.subnetProgress;
      const pct = p.total > 0 ? Math.min(100, Math.round((p.done / p.total) * 100)) : 0;
      if (barEl) barEl.style.width = `${pct}%`;
      if (statsEl) {
        if (netDiagState.scanning) {
          statsEl.textContent = `Сканирование: ${p.done} / ${p.total} (${pct}%) • Найдено: ${netDiagState.subnetHosts.length}`;
        } else if (p.total > 0) {
          const sec = ((p.elapsedMs || 0) / 1000).toFixed(1);
          statsEl.textContent = `${p.cancelled ? 'Остановлено' : 'Готово'} за ${sec}с • Проверено: ${p.done}/${p.total} • Живых узлов: ${netDiagState.subnetHosts.length}`;
        } else {
          statsEl.textContent = 'Укажите подсеть (например 192.168.1.0/24) или нажмите на вашу локальную подсеть выше.';
        }
      }
      if (btnStart) btnStart.disabled = netDiagState.scanning;
      if (btnStop) btnStop.style.display = netDiagState.scanning ? '' : 'none';

      if (!netDiagState.subnetHosts.length) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:20px;">${netDiagState.scanning ? 'Идёт поиск активных устройств…' : 'Нет результатов'}</td></tr>`;
        return;
      }

      tbody.innerHTML = netDiagState.subnetHosts.map((h, i) => `
        <tr>
          <td class="mono" style="font-weight:600;">${esc(h.ip)}</td>
          <td class="mono" style="color:${h.icmpBlocked ? 'var(--warning)' : 'var(--success)'};">${h.icmpBlocked ? 'ARP' : `${h.rttMs} мс`}</td>
          <td style="max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${esc(h.hostname || '')}">${esc(h.hostname || '—')}</td>
          <td class="mono" style="font-size:11.5px;">${esc(h.mac || '—')}${h.vendor ? ` <span class="pill muted">${esc(h.vendor)}</span>` : ''}</td>
          <td>
            <div class="netdiag-act-row">
              <button class="netdiag-mini" data-sub-act="ssh" data-idx="${i}" title="Подключиться по SSH">SSH</button>
              <button class="netdiag-mini" data-sub-act="telnet" data-idx="${i}" title="Подключиться по Telnet">Telnet</button>
              <button class="netdiag-mini" data-sub-act="web" data-idx="${i}" title="Открыть в браузере (HTTP)">Web</button>
              <button class="netdiag-mini" data-sub-act="ports" data-idx="${i}" title="Просканировать порты этого IP">🔌</button>
              ${h.mac ? `<button class="netdiag-mini" data-sub-act="wol" data-idx="${i}" title="Отправить в Wake-on-LAN">⚡</button>` : ''}
              <button class="netdiag-mini" data-sub-act="bm" data-idx="${i}" title="Сохранить в закладки">★</button>
            </div>
          </td>
        </tr>
      `).join('');

      tbody.querySelectorAll('[data-sub-act]').forEach(btn => {
        btn.onclick = () => {
          const h = netDiagState.subnetHosts[Number(btn.dataset.idx)];
          if (!h) return;
          const act = btn.dataset.subAct;
          if (act === 'ssh') connectFromDiag('Ssh', h.ip, 22);
          else if (act === 'telnet') connectFromDiag('Telnet', h.ip, 23);
          else if (act === 'web') connectFromDiag('Web', h.ip, 80);
          else if (act === 'ports') {
            netDiagState.portHost = h.ip;
            switchTab('ports');
          } else if (act === 'wol') {
            netDiagState.wolMac = h.mac;
            netDiagState.wolName = h.hostname || h.ip;
            switchTab('wol');
          } else if (act === 'bm') {
            cleanup();
            window.AuraModals.openBookmarkModal(appApi, null, {
              name: h.hostname || h.ip,
              host: h.ip,
              port: 22,
              protocol: 'Ssh',
              notes: [h.mac, h.vendor].filter(Boolean).join(' · ')
            });
          }
        };
      });
    }

    function renderPortRows() {
      const tbody = document.getElementById('nd-port-tbody');
      const statsEl = document.getElementById('nd-port-stats');
      const barEl = document.getElementById('nd-port-bar');
      const btnStart = document.getElementById('nd-port-start');
      const btnStop = document.getElementById('nd-port-stop');
      if (!tbody) return;

      const p = netDiagState.portProgress;
      const pct = p.total > 0 ? Math.min(100, Math.round((p.done / p.total) * 100)) : 0;
      if (barEl) barEl.style.width = `${pct}%`;
      if (statsEl) {
        if (p.error) {
          statsEl.innerHTML = `<span style="color:var(--danger);">${esc(p.error)}</span>`;
        } else if (netDiagState.scanning) {
          statsEl.textContent = `Проверка портов: ${p.done} / ${p.total} (${pct}%) • Открыто: ${netDiagState.openPorts.length}`;
        } else if (p.total > 0) {
          const sec = ((p.elapsedMs || 0) / 1000).toFixed(1);
          statsEl.textContent = `${p.cancelled ? 'Остановлено' : 'Готово'} за ${sec}с • Проверено: ${p.done}/${p.total} • Открытых портов: ${netDiagState.openPorts.length}`;
        } else {
          statsEl.textContent = 'Выберите пресет или введите порты через запятую / диапазон (например 22,23,80,443 или 1-1024).';
        }
      }
      if (btnStart) btnStart.disabled = netDiagState.scanning;
      if (btnStop) btnStop.style.display = netDiagState.scanning ? '' : 'none';

      if (!netDiagState.openPorts.length) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:20px;">${netDiagState.scanning ? 'Сканирование TCP-портов…' : 'Открытые порты не найдены'}</td></tr>`;
        return;
      }

      tbody.innerHTML = netDiagState.openPorts.map((r, i) => {
        const isWeb = [80, 443, 8000, 8006, 8080, 8081, 8443, 9000, 9090].includes(r.port);
        const isSsh = r.port === 22 || r.port === 2222 || (r.banner || '').startsWith('SSH-');
        const isTel = r.port === 23;
        const isRdp = r.port === 3389;
        const primaryProto = isSsh ? 'Ssh' : isTel ? 'Telnet' : isRdp ? 'Rdp' : isWeb ? 'Web' : 'RawTcp';
        const primaryLbl = isSsh ? '🔐 SSH' : isTel ? '📟 Telnet' : isRdp ? '🖥 RDP' : isWeb ? '🌐 Web' : '⚡ TCP';
        return `
          <tr>
            <td class="mono" style="font-weight:700;color:var(--success);">${r.port}</td>
            <td><span class="pill">${esc(r.service || 'TCP')}</span></td>
            <td class="mono">${r.rttMs} мс</td>
            <td class="mono" style="font-size:11px;color:var(--text-muted);max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${esc(r.banner || '')}">${esc(r.banner || '—')}</td>
            <td>
              <button class="netdiag-mini" data-port-conn="${i}" data-proto="${primaryProto}">${primaryLbl}</button>
            </td>
          </tr>
        `;
      }).join('');

      tbody.querySelectorAll('[data-port-conn]').forEach(btn => {
        btn.onclick = () => {
          const r = netDiagState.openPorts[Number(btn.dataset.portConn)];
          if (!r) return;
          connectFromDiag(btn.dataset.proto, r.host || r.ip, r.port);
        };
      });
    }

    function renderLocalPortsRows() {
      const tbody = document.getElementById('nd-loc-tbody');
      const countEl = document.getElementById('nd-loc-count');
      if (!tbody) return;
      const q = (netDiagState.localFilter || '').trim().toLowerCase();
      const filtered = netDiagState.localPorts.filter(e => {
        if (netDiagState.localListenOnly && e.state !== 'LISTEN') return false;
        if (!q) return true;
        return String(e.localPort).includes(q)
          || (e.process || '').toLowerCase().includes(q)
          || (e.protocol || '').toLowerCase().includes(q)
          || (e.localAddress || '').toLowerCase().includes(q)
          || (e.service || '').toLowerCase().includes(q)
          || String(e.pid).includes(q);
      });
      if (countEl) countEl.textContent = `Показано: ${filtered.length} из ${netDiagState.localPorts.length}`;
      if (!filtered.length) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:18px;">Совпадений не найдено</td></tr>`;
        return;
      }
      tbody.innerHTML = filtered.slice(0, 400).map(e => `
        <tr>
          <td><span class="pill ${e.protocol === 'UDP' ? 'amber' : ''}">${esc(e.protocol)}</span></td>
          <td class="mono" style="font-weight:700;">${e.localPort}${e.service ? ` <span style="font-weight:400;color:var(--text-muted);">(${esc(e.service)})</span>` : ''}</td>
          <td class="mono" style="font-size:11.5px;">${esc(e.localAddress)}</td>
          <td><span class="pill ${e.state === 'LISTEN' ? 'green' : 'muted'}">${esc(e.state)}</span></td>
          <td class="mono" style="color:var(--text-muted);">${e.pid}</td>
          <td style="font-weight:600;">${esc(e.process)}</td>
        </tr>
      `).join('');
    }

    async function loadLocalPorts() {
      try {
        const res = await appApi.rpc('netDiagLocalPorts', {});
        netDiagState.localPorts = Array.isArray(res?.entries) ? res.entries : [];
        renderLocalPortsRows();
      } catch (e) {
        appApi.toast(e.message, 'error');
      }
    }

    function renderWolList() {
      const listEl = document.getElementById('nd-wol-list');
      if (!listEl) return;
      const devices = Array.isArray(appApi.state.settings.wolDevices) ? appApi.state.settings.wolDevices : [];
      if (!devices.length) {
        listEl.innerHTML = `<div style="font-size:12px;color:var(--text-muted);padding:10px 0;">Сохранённых устройств Wake-on-LAN пока нет. Введите MAC выше и нажмите «💾 Сохранить», или выберите устройство из Сканера подсети (кнопка ⚡).</div>`;
        return;
      }
      listEl.innerHTML = `<div class="netdiag-wol-grid">${devices.map(d => `
        <div class="netdiag-wol-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <strong style="font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(d.name || d.mac)}</strong>
            <button class="mini-btn del" data-wol-del="${esc(d.id)}" title="Удалить">✕</button>
          </div>
          <div class="mono" style="font-size:11.5px;color:var(--text-muted);">${esc(d.mac)} · ${esc(d.broadcastIp || '255.255.255.255')}:${d.port || 9}</div>
          <button class="btn btn-primary" style="padding:5px 10px;font-size:12px;" data-wol-wake="${esc(d.id)}">⚡ Разбудить</button>
        </div>
      `).join('')}</div>`;

      listEl.querySelectorAll('[data-wol-wake]').forEach(btn => {
        btn.onclick = async () => {
          const d = devices.find(x => x.id === btn.dataset.wolWake);
          if (!d) return;
          try {
            const res = await appApi.rpc('netDiagWol', { mac: d.mac, broadcast: d.broadcastIp || '255.255.255.255', port: d.port || 9 });
            appApi.toast(`⚡ Magic Packet отправлен на ${res.mac} (${res.packets} пак.)`, 'success');
          } catch (e) { appApi.toast(e.message, 'error'); }
        };
      });

      listEl.querySelectorAll('[data-wol-del]').forEach(btn => {
        btn.onclick = async () => {
          appApi.state.settings.wolDevices = devices.filter(x => x.id !== btn.dataset.wolDel);
          await appApi.saveSettings(appApi.state.settings);
          renderWolList();
        };
      });
    }

    function renderPane() {
      const pane = document.getElementById('nd-pane');
      if (!pane) return;
      const tab = netDiagState.activeTab;

      if (tab === 'subnet') {
        const chipsHtml = netDiagState.subnets.length
          ? `<div class="netdiag-chips"><span style="font-size:11.5px;color:var(--text-muted);">Ваши подсети:</span>${netDiagState.subnets.map(s => `
              <button type="button" class="netdiag-chip" data-sub-chip="${esc(s.cidr)}" title="${esc(s.name)} (${esc(s.localIp)})">${esc(s.cidr)} · ${esc(s.name)}</button>
            `).join('')}</div>`
          : '';
        pane.innerHTML = `
          ${chipsHtml}
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;">
            <div style="flex:1;min-width:210px;">
              <label style="font-size:11.5px;color:var(--text-muted);display:block;margin-bottom:3px;">Подсеть (CIDR) или диапазон IP</label>
              <input id="nd-sub-target" class="input mono" value="${esc(netDiagState.subnetTarget || '192.168.1.0/24')}" placeholder="192.168.1.0/24 или 10.0.0.1-50" />
            </div>
            <div style="width:95px;">
              <label style="font-size:11.5px;color:var(--text-muted);display:block;margin-bottom:3px;">Таймаут (мс)</label>
              <input id="nd-sub-timeout" type="number" min="150" max="3000" class="input mono" value="450" />
            </div>
            <label class="checkbox-row" style="padding-bottom:7px;font-size:12px;">
              <input type="checkbox" id="nd-sub-dns" checked /> Hostname (DNS)
            </label>
            <button class="btn btn-primary" id="nd-sub-start">▶ Сканировать</button>
            <button class="btn btn-danger" id="nd-sub-stop" style="display:none;">⏹ Стоп</button>
          </div>
          <div class="netdiag-progress-wrap"><div class="netdiag-progress-bar" id="nd-sub-bar"></div></div>
          <div id="nd-sub-stats" style="font-size:12px;color:var(--text-muted);margin-bottom:6px;"></div>
          <div class="netdiag-table-wrap">
            <table class="netdiag-table">
              <thead><tr><th>IP-адрес</th><th>Отклик</th><th>Имя хоста</th><th>MAC / Вендор</th><th>Действия</th></tr></thead>
              <tbody id="nd-sub-tbody"></tbody>
            </table>
          </div>
        `;
        pane.querySelectorAll('[data-sub-chip]').forEach(ch => {
          ch.onclick = () => {
            netDiagState.subnetTarget = ch.dataset.subChip;
            const inp = document.getElementById('nd-sub-target');
            if (inp) inp.value = netDiagState.subnetTarget;
          };
        });
        document.getElementById('nd-sub-start').onclick = async () => {
          const target = document.getElementById('nd-sub-target').value.trim();
          const timeoutMs = parseInt(document.getElementById('nd-sub-timeout').value, 10) || 450;
          const resolveDns = !!document.getElementById('nd-sub-dns').checked;
          netDiagState.subnetTarget = target;
          netDiagState.subnetHosts = [];
          netDiagState.subnetProgress = { done: 0, total: 0, found: 0, elapsedMs: 0, cancelled: false };
          try {
            const res = await appApi.rpc('netDiagScanSubnet', { target, timeoutMs, resolveDns });
            netDiagState.scanning = true;
            netDiagState.activeScanId = res.scanId;
            netDiagState.subnetProgress.total = res.total || 0;
            renderSubnetRows();
          } catch (e) { appApi.toast(e.message, 'error'); }
        };
        document.getElementById('nd-sub-stop').onclick = () => { stopActiveScan(); renderSubnetRows(); };
        renderSubnetRows();
      } else if (tab === 'ports') {
        pane.innerHTML = `
          <div class="netdiag-chips">
            <span style="font-size:11.5px;color:var(--text-muted);">Пресеты:</span>
            <button type="button" class="netdiag-chip" data-port-pre="22,23,80,443,161,8080,8291,8443,8728">Сетевое железо</button>
            <button type="button" class="netdiag-chip" data-port-pre="21,22,25,53,80,443,445,3306,3389,5432,5900,6379,8006,8080,8443,27017">Серверы</button>
            <button type="button" class="netdiag-chip" data-port-pre="1-1024">Well-known (1-1024)</button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;">
            <div style="width:200px;">
              <label style="font-size:11.5px;color:var(--text-muted);display:block;margin-bottom:3px;">IP или хост</label>
              <input id="nd-port-host" class="input mono" value="${esc(netDiagState.portHost)}" placeholder="192.168.1.1" />
            </div>
            <div style="flex:1;min-width:200px;">
              <label style="font-size:11.5px;color:var(--text-muted);display:block;margin-bottom:3px;">Порты (через запятую или диапазон)</label>
              <input id="nd-port-spec" class="input mono" value="${esc(netDiagState.portSpec)}" placeholder="22,23,80,443,3389,8080" />
            </div>
            <label class="checkbox-row" style="padding-bottom:7px;font-size:12px;">
              <input type="checkbox" id="nd-port-banner" checked /> Баннер
            </label>
            <button class="btn btn-primary" id="nd-port-start">▶ Сканировать</button>
            <button class="btn btn-danger" id="nd-port-stop" style="display:none;">⏹ Стоп</button>
          </div>
          <div class="netdiag-progress-wrap"><div class="netdiag-progress-bar" id="nd-port-bar"></div></div>
          <div id="nd-port-stats" style="font-size:12px;color:var(--text-muted);margin-bottom:6px;"></div>
          <div class="netdiag-table-wrap">
            <table class="netdiag-table">
              <thead><tr><th>Порт</th><th>Сервис</th><th>Отклик</th><th>Баннер</th><th>Подключение</th></tr></thead>
              <tbody id="nd-port-tbody"></tbody>
            </table>
          </div>
        `;
        pane.querySelectorAll('[data-port-pre]').forEach(ch => {
          ch.onclick = () => {
            netDiagState.portSpec = ch.dataset.portPre;
            const inp = document.getElementById('nd-port-spec');
            if (inp) inp.value = netDiagState.portSpec;
          };
        });
        document.getElementById('nd-port-start').onclick = async () => {
          const host = document.getElementById('nd-port-host').value.trim();
          const ports = document.getElementById('nd-port-spec').value.trim();
          const grabBanner = !!document.getElementById('nd-port-banner').checked;
          netDiagState.portHost = host;
          netDiagState.portSpec = ports;
          netDiagState.openPorts = [];
          netDiagState.portProgress = { done: 0, total: 0, openCount: 0, elapsedMs: 0, cancelled: false, error: '' };
          try {
            const res = await appApi.rpc('netDiagScanPorts', { host, ports, timeoutMs: 550, grabBanner });
            netDiagState.scanning = true;
            netDiagState.activeScanId = res.scanId;
            netDiagState.portProgress.total = res.total || 0;
            renderPortRows();
          } catch (e) { appApi.toast(e.message, 'error'); }
        };
        document.getElementById('nd-port-stop').onclick = () => { stopActiveScan(); renderPortRows(); };
        renderPortRows();
      } else if (tab === 'wol') {
        const bcastChips = netDiagState.subnets.length
          ? `<div class="netdiag-chips"><span style="font-size:11.5px;color:var(--text-muted);">Broadcast:</span>
              <button type="button" class="netdiag-chip" data-wol-bc="255.255.255.255">255.255.255.255</button>
              ${netDiagState.subnets.map(s => `<button type="button" class="netdiag-chip" data-wol-bc="${esc(s.broadcast)}">${esc(s.broadcast)} (${esc(s.name)})</button>`).join('')}
            </div>`
          : '';
        pane.innerHTML = `
          ${bcastChips}
          <div class="form-grid" style="margin-bottom:8px;">
            <div class="form-field">
              <label>MAC-адрес устройства</label>
              <input id="nd-wol-mac" class="input mono" value="${esc(netDiagState.wolMac)}" placeholder="AA:BB:CC:DD:EE:FF" />
            </div>
            <div class="form-field">
              <label>Название (для сохранения)</label>
              <input id="nd-wol-name" class="input" value="${esc(netDiagState.wolName)}" placeholder="Например: Домашний сервер / ПК Офис" />
            </div>
            <div class="form-field">
              <label>Broadcast IP</label>
              <input id="nd-wol-bc" class="input mono" value="${esc(netDiagState.wolBroadcast)}" placeholder="255.255.255.255" />
            </div>
            <div class="form-field">
              <label>UDP-порт</label>
              <select id="nd-wol-port">
                <option value="9" ${Number(netDiagState.wolPort) === 9 ? 'selected' : ''}>9 (стандартный WoL)</option>
                <option value="7" ${Number(netDiagState.wolPort) === 7 ? 'selected' : ''}>7 (альтернативный)</option>
              </select>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary" id="nd-wol-send">⚡ Отправить Magic Packet</button>
            <button class="btn" id="nd-wol-save">💾 Сохранить в список</button>
          </div>
          <div id="nd-wol-list"></div>
        `;
        pane.querySelectorAll('[data-wol-bc]').forEach(ch => {
          ch.onclick = () => {
            netDiagState.wolBroadcast = ch.dataset.wolBc;
            const inp = document.getElementById('nd-wol-bc');
            if (inp) inp.value = netDiagState.wolBroadcast;
          };
        });
        document.getElementById('nd-wol-send').onclick = async () => {
          const mac = document.getElementById('nd-wol-mac').value.trim();
          const broadcast = document.getElementById('nd-wol-bc').value.trim() || '255.255.255.255';
          const port = parseInt(document.getElementById('nd-wol-port').value, 10) || 9;
          netDiagState.wolMac = mac;
          netDiagState.wolBroadcast = broadcast;
          netDiagState.wolPort = port;
          try {
            const res = await appApi.rpc('netDiagWol', { mac, broadcast, port });
            appApi.toast(`⚡ Magic Packet отправлен на ${res.mac} (${res.packets} пак.)`, 'success');
          } catch (e) { appApi.toast(e.message, 'error'); }
        };
        document.getElementById('nd-wol-save').onclick = async () => {
          const mac = document.getElementById('nd-wol-mac').value.trim();
          const hex = mac.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
          if (hex.length !== 12) { appApi.toast('Введите корректный MAC-адрес (12 hex-символов).', 'warning'); return; }
          const formatted = hex.match(/.{2}/g).join(':');
          const name = document.getElementById('nd-wol-name').value.trim() || formatted;
          const broadcastIp = document.getElementById('nd-wol-bc').value.trim() || '255.255.255.255';
          const port = parseInt(document.getElementById('nd-wol-port').value, 10) || 9;
          if (!Array.isArray(appApi.state.settings.wolDevices)) appApi.state.settings.wolDevices = [];
          appApi.state.settings.wolDevices.push({ id: 'wol_' + Date.now(), name, mac: formatted, broadcastIp, port });
          await appApi.saveSettings(appApi.state.settings);
          renderWolList();
          appApi.toast(`Устройство «${name}» сохранено`, 'success');
        };
        renderWolList();
      } else if (tab === 'local') {
        pane.innerHTML = `
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">
            <input id="nd-loc-filter" class="input" style="flex:1;min-width:200px;" value="${esc(netDiagState.localFilter)}" placeholder="Фильтр по порту, процессу, PID (например 8080, 69, AuraTerm)…" />
            <label class="checkbox-row" style="font-size:12px;">
              <input type="checkbox" id="nd-loc-listen" ${netDiagState.localListenOnly ? 'checked' : ''} /> Только LISTEN
            </label>
            <button class="btn" id="nd-loc-refresh">🔄 Обновить</button>
          </div>
          <div id="nd-loc-count" style="font-size:12px;color:var(--text-muted);margin-bottom:6px;"></div>
          <div class="netdiag-table-wrap">
            <table class="netdiag-table">
              <thead><tr><th>Протокол</th><th>Локальный порт</th><th>Адрес</th><th>Статус</th><th>PID</th><th>Процесс</th></tr></thead>
              <tbody id="nd-loc-tbody"></tbody>
            </table>
          </div>
        `;
        document.getElementById('nd-loc-filter').oninput = e => {
          netDiagState.localFilter = e.target.value;
          renderLocalPortsRows();
        };
        document.getElementById('nd-loc-listen').onchange = e => {
          netDiagState.localListenOnly = !!e.target.checked;
          renderLocalPortsRows();
        };
        document.getElementById('nd-loc-refresh').onclick = loadLocalPorts;
        loadLocalPorts();
      }
    }

    netDiagState.onEventHook = ev => {
      if (netDiagState.activeTab === 'subnet' && ev.kind.startsWith('subnet')) renderSubnetRows();
      if (netDiagState.activeTab === 'ports' && ev.kind.startsWith('port')) renderPortRows();
    };

    renderPane();
  }

  // ==================== 9. STATUSBAR TOOLS MENU ====================
  function updateToolsStatusDot(appApi) {
    const btn = document.getElementById('btn-tools-status');
    if (!btn) return;
    const srvActive = !!(latestFileServerStatus && (latestFileServerStatus.tftpRunning || latestFileServerStatus.httpRunning));
    const arCount = (appApi?.state?.settings?.enableAutoRespond !== false)
      ? (appApi?.state?.settings?.autoRespondRules || []).filter(r => r.enabled).length
      : 0;
    const topoOn = !!appApi?.state?.settings?.enableTopologyCollector;
    btn.classList.toggle('active', srvActive || arCount > 0 || topoOn);
    const dot = srvActive ? ' ●' : (arCount > 0 ? ` ⚡${arCount}` : (topoOn ? ' 🗺' : ''));
    btn.textContent = `🛠 Инструменты${dot}`;
  }

  function initToolsMenu(appApi) {
    const btn = document.getElementById('btn-tools-status');
    const menu = document.getElementById('tools-dropdown');
    if (!btn || !menu) return;

    const closeMenu = () => { menu.style.display = 'none'; };

    const renderMenu = () => {
      const srvActive = !!(latestFileServerStatus && (latestFileServerStatus.tftpRunning || latestFileServerStatus.httpRunning));
      const arActive = (appApi.state.settings.enableAutoRespond !== false)
        ? (appApi.state.settings.autoRespondRules || []).filter(r => r.enabled).length
        : 0;
      const topoOn = !!appApi.state.settings.enableTopologyCollector;
      const hkCompose = appApi.formatHotkeyDisplay ? appApi.formatHotkeyDisplay(appApi.getHotkeyBinding('composeBar')) : 'Alt+C';

      menu.innerHTML = `
        <button class="tools-menu-item" data-tool="compose">
          <span>⌨ Командная строка</span><span class="tools-menu-kbd">${esc(hkCompose)}</span>
        </button>
        <button class="tools-menu-item" data-tool="fileserver">
          <span>📡 Мини-сервер TFTP / HTTP</span><span class="tools-menu-badge ${srvActive ? 'on' : ''}">${srvActive ? '● ВКЛ' : 'Выкл'}</span>
        </button>
        <button class="tools-menu-item" data-tool="sshkeys">
          <span>🔑 Менеджер SSH-ключей</span><span class="tools-menu-kbd">ssh-copy-id</span>
        </button>
        <button class="tools-menu-item" data-tool="autorespond">
          <span>⚡ Триггеры-реакции (Expect)</span><span class="tools-menu-badge ${arActive ? 'on' : ''}">${arActive ? `ВКЛ (${arActive})` : 'Выкл'}</span>
        </button>
        <button class="tools-menu-item" data-tool="diff">
          <span>📊 Сравнение конфигов (Diff)</span><span class="tools-menu-kbd">A / B</span>
        </button>
        <button class="tools-menu-item" data-tool="topology">
          <span>🗺 Карта сети (CDP / LLDP)</span><span class="tools-menu-badge ${topoOn ? 'on' : ''}">${topoOn ? '● Автосбор' : 'Выкл'}</span>
        </button>
        <button class="tools-menu-item" data-tool="netdiag">
          <span>🌐 Сетевая диагностика</span><span class="tools-menu-kbd">Scan / WoL</span>
        </button>
        <button class="tools-menu-item" data-tool="monitor">
          <span>📊 Мониторинг SSH-сервера</span><span class="tools-menu-badge ${appApi.state.settings.enableServerMonitoring !== false ? 'on' : ''}">${appApi.state.settings.enableServerMonitoring !== false ? '● ВКЛ' : 'Выкл'}</span>
        </button>
        <button class="tools-menu-item" data-tool="import">
          <span>📥 Импорт: PuTTY / MobaXterm</span><span class="tools-menu-kbd">SSH / CRT</span>
        </button>
      `;

      menu.querySelectorAll('.tools-menu-item').forEach(item => {
        item.onclick = e => {
          e.stopPropagation();
          closeMenu();
          const t = item.dataset.tool;
          if (t === 'compose') toggleComposeBar(appApi);
          else if (t === 'fileserver') openFileServerModal(appApi);
          else if (t === 'sshkeys') openSshKeysModal(appApi);
          else if (t === 'autorespond') openAutoRespondModal(appApi);
          else if (t === 'diff') openConfigDiffModal(appApi);
          else if (t === 'topology') openTopologyModal(appApi);
          else if (t === 'netdiag') openNetworkDiagnosticsModal(appApi);
          else if (t === 'monitor') window.AuraSftpMonitor?.toggleMonitoring?.();
          else if (t === 'import') openCompetitorImportModal(appApi);
        };
      });
    };

    btn.onclick = e => {
      e.stopPropagation();
      const open = menu.style.display === 'none' || !menu.style.display;
      if (open) {
        renderMenu();
        menu.style.display = 'flex';
      } else {
        closeMenu();
      }
    };

    document.addEventListener('click', e => {
      if (!menu.contains(e.target) && e.target !== btn) closeMenu();
    });

    compileAutoRespondRules(appApi.state.settings);
    updateToolsStatusDot(appApi);
  }

  return {
    DEFAULT_AUTO_RESPOND_PRESETS,
    compileAutoRespondRules,
    evaluateAutoRespond,
    clearSessionBuffer,
    openAutoRespondModal,
    openFileServerModal,
    onFileServerStatusEvent,
    openSshKeysModal,
    openConfigDiffModal,
    openCompetitorImportModal,
    checkForUpdates,
    openUpdateModal,
    initAutoUpdateCheck,
    feedTopologyOutput,
    openTopologyModal,
    openNetworkDiagnosticsModal,
    onNetDiagEvent,
    toggleComposeBar,
    initToolsMenu,
    updateToolsStatusDot
  };
})();
