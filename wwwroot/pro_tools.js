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
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div style="padding:12px;background:var(--surface2);border:1px solid ${status.tftpRunning ? 'var(--success)' : 'var(--border)'};border-radius:10px;">
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                <strong style="font-size:13px;">TFTP (UDP)</strong>
                <span class="pill ${status.tftpRunning ? '' : 'muted'}" style="${status.tftpRunning ? 'background:rgba(48,209,88,0.18);color:var(--success);' : ''}">${status.tftpRunning ? '● Запущен' : 'Остановлен'}</span>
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
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
                <strong style="font-size:13px;">HTTP (TCP)</strong>
                <span class="pill ${status.httpRunning ? '' : 'muted'}" style="${status.httpRunning ? 'background:rgba(48,209,88,0.18);color:var(--success);' : ''}">${status.httpRunning ? '● Запущен' : 'Остановлен'}</span>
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

      const cleanup = () => { refreshFileServerModalFn = null; window.AuraModals.closeModal(); };
      document.getElementById('m-close').onclick = cleanup;
      document.getElementById('fs-close').onclick = cleanup;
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
          render(await appApi.rpc('fileServerStartTftp', { port, allowUpload }));
        }
      };

      document.getElementById('fs-http-toggle').onclick = async () => {
        if (status.httpRunning) {
          render(await appApi.rpc('fileServerStopHttp', {}));
        } else {
          const port = Number(document.getElementById('fs-http-port').value) || 8080;
          render(await appApi.rpc('fileServerStartHttp', { port }));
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

  // ==================== 6. STATUSBAR TOOLS MENU ====================
  function updateToolsStatusDot(appApi) {
    const btn = document.getElementById('btn-tools-status');
    if (!btn) return;
    const srvActive = !!(latestFileServerStatus && (latestFileServerStatus.tftpRunning || latestFileServerStatus.httpRunning));
    const arCount = (appApi?.state?.settings?.enableAutoRespond !== false)
      ? (appApi?.state?.settings?.autoRespondRules || []).filter(r => r.enabled).length
      : 0;
    btn.classList.toggle('active', srvActive || arCount > 0);
    const dot = srvActive ? ' ●' : (arCount > 0 ? ` ⚡${arCount}` : '');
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
    toggleComposeBar,
    initToolsMenu,
    updateToolsStatusDot
  };
})();
