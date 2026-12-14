/* ============================================================================
 * [EXPERIMENTAL_ONU_PORTS] — UNIVERSAL CONTEXT VARIABLES BAR & CONSTRUCTOR
 * ----------------------------------------------------------------------------
 * Generalizes the ONU Port bar (0 / П1 : П2) into a customizable Variables Bar
 * with built-in presets (EPON/ONU, Свитч/Сеть, Linux/Docker), a visual Custom
 * Profile Constructor, optional per-tab memory, collapse to {x}, and smart
 * capture from terminal selection.
 * 100% backward-compatible with existing ExpUseSlot / ExpUsePort1 / ExpUsePort2
 * macro checkboxes and {slot} / {p1} / {p2} / {any_custom_key} placeholders.
 * ============================================================================ */
window.AuraExpOnu = (() => {
  const LS_KEY = 'auraterm_exp_onu_vals_v1';
  const LS_ALL_KEY = 'auraterm_var_vals_v2';

  const BUILTIN_PROFILES = [
    {
      id: 'epon',
      name: 'EPON / ONU',
      badge: 'ONU',
      builtin: true,
      desc: '0 / П1 : П2 · OLT порты',
      fields: [
        { key: 'slot', label: 'Слот', placeholder: '0', separator: '/', defaultValue: '0', width: 'xs' },
        { key: 'port1', label: 'Порт 1', placeholder: 'П1', separator: ':', defaultValue: '', width: 'xs' },
        { key: 'port2', label: 'Порт 2', placeholder: 'П2', separator: '', defaultValue: '', width: 'xs' }
      ]
    },
    {
      id: 'switch',
      name: 'Свитч / Сеть',
      badge: 'NET',
      builtin: true,
      desc: 'Порт · VLAN · MAC/IP',
      fields: [
        { key: 'iface', label: 'Порт', placeholder: 'Gi0/24', separator: '', defaultValue: '', width: 'sm' },
        { key: 'vlan', label: 'VLAN', placeholder: 'VLAN', separator: '', defaultValue: '', width: 'xs' },
        { key: 'mac', label: 'MAC / IP', placeholder: 'MAC / IP', separator: '', defaultValue: '', width: 'md' }
      ]
    },
    {
      id: 'devops',
      name: 'Linux / Docker',
      badge: 'OPS',
      builtin: true,
      desc: 'Сервис · Параметр',
      fields: [
        { key: 'service', label: 'Сервис', placeholder: 'nginx', separator: '', defaultValue: '', width: 'md' },
        { key: 'arg', label: 'Параметр', placeholder: '--tail 100', separator: '', defaultValue: '', width: 'md' }
      ]
    }
  ];

  // Stored values: globalValues[profileId] = { key: val } and tabValues[tabId][profileId] = { key: val }
  let globalValues = { epon: { slot: '0', port1: '', port2: '' } };
  let tabValues = {};
  let currentTabId = null;
  let appRef = null;
  let barEl = null;

  // Load persisted values (including legacy v1 slot/port1/port2)
  try {
    const legacy = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (legacy && typeof legacy === 'object') {
      globalValues.epon = {
        slot: typeof legacy.slot === 'string' ? legacy.slot : '0',
        port1: typeof legacy.port1 === 'string' ? legacy.port1 : '',
        port2: typeof legacy.port2 === 'string' ? legacy.port2 : ''
      };
    }
    const savedV2 = JSON.parse(localStorage.getItem(LS_ALL_KEY) || 'null');
    if (savedV2 && typeof savedV2 === 'object') {
      globalValues = { ...globalValues, ...savedV2 };
    }
  } catch {}

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function persistLocal() {
    try {
      localStorage.setItem(LS_ALL_KEY, JSON.stringify(globalValues));
      if (globalValues.epon) {
        localStorage.setItem(LS_KEY, JSON.stringify(globalValues.epon));
      }
    } catch {}
  }

  function isEnabled(settings) {
    const s = settings || appRef?.state?.settings;
    return !!(s && s.expOnuPortsEnabled);
  }

  const BUILTIN_IDS = new Set(BUILTIN_PROFILES.map(p => p.id));
  const DELETED_BADGE = '__DELETED__';
  const ORDER_ID = '__order__';

  function hasBuiltinChanges(settings) {
    const s = settings || appRef?.state?.settings || {};
    return Array.isArray(s.customVarProfiles) && s.customVarProfiles.some(p => p && BUILTIN_IDS.has(p.id));
  }

  function saveProfileOrder(s, orderedIds) {
    if (!Array.isArray(s.customVarProfiles)) s.customVarProfiles = [];
    const orderObj = {
      id: ORDER_ID,
      name: 'order',
      badge: '__ORDER__',
      fields: orderedIds.map(k => ({ key: String(k), label: '', placeholder: '', separator: '', defaultValue: '', width: 'sm' }))
    };
    const idx = s.customVarProfiles.findIndex(x => x && x.id === ORDER_ID);
    if (idx >= 0) s.customVarProfiles[idx] = orderObj;
    else s.customVarProfiles.push(orderObj);
  }

  function getAllProfiles(settings) {
    const s = settings || appRef?.state?.settings || {};
    const customRaw = Array.isArray(s.customVarProfiles) ? s.customVarProfiles : [];
    const overrides = new Map();
    const extras = [];
    let savedOrder = null;
    for (const p of customRaw) {
      if (!p || !p.id) continue;
      if (p.id === ORDER_ID) {
        if (Array.isArray(p.fields)) savedOrder = p.fields.map(f => f && f.key).filter(Boolean);
        continue;
      }
      if (BUILTIN_IDS.has(p.id)) {
        overrides.set(p.id, p);
      } else if (p.badge !== DELETED_BADGE && Array.isArray(p.fields) && p.fields.length > 0) {
        extras.push(p);
      }
    }
    const result = [];
    for (const b of BUILTIN_PROFILES) {
      if (overrides.has(b.id)) {
        const ov = overrides.get(b.id);
        if (ov.badge === DELETED_BADGE || !Array.isArray(ov.fields) || ov.fields.length === 0) {
          continue;
        }
        result.push({ ...ov, builtin: true, overridden: true });
      } else {
        result.push(b);
      }
    }
    result.push(...extras);
    if (savedOrder && savedOrder.length > 0 && result.length > 1) {
      const rank = new Map(savedOrder.map((id, i) => [id, i]));
      result.sort((a, b) => {
        const ra = rank.has(a.id) ? rank.get(a.id) : 10000;
        const rb = rank.has(b.id) ? rank.get(b.id) : 10000;
        return ra - rb;
      });
    }
    return result.length > 0 ? result : [BUILTIN_PROFILES[0]];
  }

  function getActiveProfile(settings) {
    const s = settings || appRef?.state?.settings || {};
    const all = getAllProfiles(s);
    const id = (s.activeVarProfileId || 'epon').trim();
    return all.find(p => p.id === id) || all[0] || BUILTIN_PROFILES[0];
  }

  function getBucket(profileId) {
    const s = appRef?.state?.settings || {};
    const all = getAllProfiles(s);
    const prof = all.find(p => p.id === profileId) || all[0] || BUILTIN_PROFILES[0];
    const makeDefaults = () => {
      const obj = {};
      prof.fields.forEach(f => { obj[f.key] = f.defaultValue || ''; });
      return obj;
    };

    if (s.varBarPerTab && currentTabId) {
      if (!tabValues[currentTabId]) tabValues[currentTabId] = {};
      if (!tabValues[currentTabId][prof.id]) {
        tabValues[currentTabId][prof.id] = { ...makeDefaults(), ...(globalValues[prof.id] || {}) };
      }
      return tabValues[currentTabId][prof.id];
    }
    if (!globalValues[prof.id]) globalValues[prof.id] = makeDefaults();
    return globalValues[prof.id];
  }

  // Returns merged dictionary of active profile values + epon aliases so ANY macro works seamlessly
  function getValues() {
    const s = appRef?.state?.settings || {};
    const out = {};
    // Include values from all profiles (active profile wins on key collisions)
    getAllProfiles(s).forEach(p => {
      const b = getBucket(p.id);
      p.fields.forEach(f => {
        out[f.key] = String(b[f.key] ?? f.defaultValue ?? '').trim();
      });
    });
    const active = getActiveProfile(s);
    const activeBucket = getBucket(active.id);
    active.fields.forEach(f => {
      out[f.key] = String(activeBucket[f.key] ?? f.defaultValue ?? '').trim();
    });
    // Legacy aliases for EPON
    if (out.port1 !== undefined) out.p1 = out.port1;
    if (out.port2 !== undefined) out.p2 = out.port2;
    return out;
  }

  function formatSuffix(step, vals) {
    const useS = !!step.expUseSlot;
    const use1 = !!step.expUsePort1;
    const use2 = !!step.expUsePort2;
    if (!useS && !use1 && !use2) return '';
    let out = '';
    if (useS && vals.slot) {
      out += vals.slot;
      if (use1 && vals.port1) out += '/';
    }
    if (use1 && vals.port1) out += vals.port1;
    if (use2 && vals.port2) {
      if (out.length > 0) out += ':';
      out += vals.port2;
    }
    return out;
  }

  function previewStepText(step, customVals = null) {
    const text = step.text || '';
    const v = customVals || getValues();
    const sample = { ...v };
    if (!sample.slot) sample.slot = '0';
    if (!sample.port1) sample.port1 = '14';
    if (!sample.port2) sample.port2 = '38';
    sample.p1 = sample.port1;
    sample.p2 = sample.port2;
    getAllProfiles().forEach(p => {
      p.fields.forEach(f => {
        if (!sample[f.key]) sample[f.key] = f.defaultValue || f.placeholder || f.key;
      });
    });

    if (/\{[a-zA-Z0-9_\-]+\}/.test(text)) {
      return text.replace(/\{([a-zA-Z0-9_\-]+)\}/g, (m, key) => {
        const low = key.toLowerCase();
        const foundKey = Object.keys(sample).find(k => k.toLowerCase() === low);
        return foundKey !== undefined ? sample[foundKey] : m;
      });
    }
    return text + formatSuffix(step, sample);
  }

  function formatStepBadge(step, settings) {
    if (!isEnabled(settings) || !step || step.type !== 'Text') return '';
    const text = step.text || '';
    const tokens = Array.from(new Set((text.match(/\{([a-zA-Z0-9_\-]+)\}/g) || [])));
    if (tokens.length) {
      return ` [${tokens.join(' ')}]`;
    }
    const parts = [];
    if (step.expUseSlot) parts.push('Слот');
    if (step.expUsePort1) parts.push('Порт1');
    if (step.expUsePort2) parts.push('Порт2');
    if (!parts.length) return '';
    let label = '';
    if (step.expUseSlot && step.expUsePort1 && step.expUsePort2) label = 'Слот/П1:П2';
    else if (step.expUseSlot && step.expUsePort1) label = 'Слот/П1';
    else if (step.expUsePort1 && step.expUsePort2) label = 'П1:П2';
    else label = parts.join(':');
    return ` [+${label}]`;
  }

  function parseSmartPaste(raw) {
    const clean = (raw || '').trim();
    let m = clean.match(/(\d+)\s*\/\s*(\d+)\s*:\s*(\d+)/);
    if (m) return { slot: m[1], port1: m[2], port2: m[3] };
    m = clean.match(/(\d+)\s*\/\s*(\d+)/);
    if (m) return { slot: m[1], port1: m[2], port2: null };
    m = clean.match(/(\d+)\s*:\s*(\d+)/);
    if (m) return { slot: null, port1: m[1], port2: m[2] };
    return null;
  }

  function widthClass(w) {
    if (w === 'xs') return 'var-w-xs';
    if (w === 'md') return 'var-w-md';
    if (w === 'lg') return 'var-w-lg';
    return 'var-w-sm';
  }

  function renderBarContent() {
    if (!barEl) return;
    const s = appRef?.state?.settings || {};
    if (!isEnabled(s)) {
      barEl.style.display = 'none';
      return;
    }
    barEl.style.display = 'inline-flex';

    if (s.varBarCollapsed) {
      barEl.classList.add('collapsed');
      barEl.innerHTML = `
        <button type="button" class="var-expand-btn" id="var-expand-btn" title="Развернуть панель переменных">
          <span>{x}</span>
        </button>
      `;
      barEl.querySelector('#var-expand-btn').onclick = () => {
        s.varBarCollapsed = false;
        renderBarContent();
        appRef?.saveSettingsDebounced?.();
      };
      return;
    }

    barEl.classList.remove('collapsed');
    const allProfiles = getAllProfiles(s);
    const active = getActiveProfile(s);
    const bucket = getBucket(active.id);

    const fieldsHtml = active.fields.map((f, idx) => {
      const val = bucket[f.key] ?? f.defaultValue ?? '';
      const sepHtml = f.separator ? `<span class="exp-onu-sep">${esc(f.separator)}</span>` : '';
      return `
        <input class="exp-onu-box ${widthClass(f.width)}"
               id="var-inp-${esc(f.key)}"
               data-var-key="${esc(f.key)}"
               data-var-idx="${idx}"
               type="text" autocomplete="off" spellcheck="false"
               value="${esc(val)}"
               placeholder="${esc(f.placeholder || f.label || f.key)}"
               title="${esc(f.label || f.key)} ({${esc(f.key)}})" />
        ${sepHtml}
      `;
    }).join('');

    const ddItemsHtml = allProfiles.map(p => {
      const desc = p.desc || p.fields.map(f => `{${f.key}}`).join(' ');
      const isAct = p.id === active.id;
      return `
        <div class="var-dd-item ${isAct ? 'active' : ''}" data-var-pick="${esc(p.id)}">
          <div style="min-width:0;flex:1;">
            <div class="var-dd-name">${esc(p.name)}</div>
            <div class="var-dd-sub">${esc(desc)}</div>
          </div>
          <span class="var-dd-badge">${esc(p.badge || 'VAR')}</span>
        </div>
      `;
    }).join('');

    barEl.innerHTML = `
      <button type="button" class="var-prof-btn" id="var-prof-btn" title="Профиль панели переменных: ${esc(active.name)} (нажмите, чтобы сменить или настроить)">
        <span>${esc(active.badge || 'VAR')}</span>
        <span style="font-size:9px;opacity:0.75;">▾</span>
      </button>
      <div class="var-fields-wrap">${fieldsHtml}</div>
      <button type="button" id="exp-onu-clear" class="exp-onu-clear" title="Очистить поля">×</button>
      <button type="button" id="var-collapse-btn" class="exp-onu-clear" title="Свернуть панель в кнопку {x}" style="font-size:11px;">—</button>
      <div class="var-dropdown" id="var-dropdown" style="display:none;">
        <div class="var-dd-head">Панель переменных</div>
        ${ddItemsHtml}
        <div class="var-dd-sep"></div>
        <div class="var-dd-item" data-var-act="builder" style="color:var(--accent);font-weight:600;">
          <span>⚙ Конструктор профилей…</span>
        </div>
        <label class="var-dd-toggle">
          <input type="checkbox" id="var-pertab-chk" ${s.varBarPerTab ? 'checked' : ''} />
          <span>Свои значения для каждой вкладки</span>
        </label>
      </div>
    `;

    const profBtn = barEl.querySelector('#var-prof-btn');
    const dd = barEl.querySelector('#var-dropdown');
    profBtn.onclick = e => {
      e.stopPropagation();
      dd.style.display = dd.style.display === 'none' ? 'flex' : 'none';
    };

    dd.querySelectorAll('[data-var-pick]').forEach(el => {
      el.onclick = e => {
        e.stopPropagation();
        dd.style.display = 'none';
        s.activeVarProfileId = el.dataset.varPick;
        renderBarContent();
        appRef?.saveSettingsDebounced?.();
        const picked = getActiveProfile(s);
        appRef?.toast?.(`Панель переменных: ${picked.name}`, 'info');
      };
    });

    const builderBtn = dd.querySelector('[data-var-act="builder"]');
    if (builderBtn) {
      builderBtn.onclick = e => {
        e.stopPropagation();
        dd.style.display = 'none';
        openVarProfilesModal();
      };
    }

    const ptChk = dd.querySelector('#var-pertab-chk');
    if (ptChk) {
      ptChk.onchange = e => {
        e.stopPropagation();
        s.varBarPerTab = ptChk.checked;
        renderBarContent();
        appRef?.saveSettingsDebounced?.();
        appRef?.toast?.(s.varBarPerTab ? 'Переменные запоминаются отдельно для каждой вкладки' : 'Переменные общие для всего окна', 'info');
      };
    }

    const inputs = Array.from(barEl.querySelectorAll('.exp-onu-box'));
    inputs.forEach((inp, idx) => {
      const f = active.fields[idx];
      inp.addEventListener('focus', () => inp.select());

      inp.addEventListener('paste', e => {
        if (active.id !== 'epon') return;
        const txt = (e.clipboardData || window.clipboardData)?.getData('text') || '';
        const parsed = parseSmartPaste(txt);
        if (parsed) {
          e.preventDefault();
          const b = getBucket('epon');
          if (parsed.slot !== null) b.slot = parsed.slot;
          if (parsed.port1 !== null) b.port1 = parsed.port1;
          if (parsed.port2 !== null) b.port2 = parsed.port2;
          if (!s.varBarPerTab) globalValues.epon = { ...b };
          persistLocal();
          renderBarContent();
        }
      });

      inp.addEventListener('input', () => {
        const b = getBucket(active.id);
        const sep = f.separator;
        if (sep && inp.value.includes(sep) && inputs[idx + 1]) {
          const parts = inp.value.split(sep);
          b[f.key] = parts[0].trim();
          const nextField = active.fields[idx + 1];
          if (parts[1]) b[nextField.key] = parts.slice(1).join(sep).trim();
          inp.value = b[f.key];
          inputs[idx + 1].value = b[nextField.key] || '';
          inputs[idx + 1].focus();
        } else {
          b[f.key] = inp.value.trim();
        }
        if (!s.varBarPerTab) globalValues[active.id] = { ...b };
        persistLocal();
      });

      inp.addEventListener('keydown', e => {
        if ((f.separator && e.key === f.separator) || (active.id === 'epon' && (e.key === '/' || e.key === ':')) || e.key === 'Enter') {
          if (inputs[idx + 1]) {
            e.preventDefault();
            inputs[idx + 1].focus();
            inputs[idx + 1].select();
          } else if (e.key === 'Enter') {
            inp.blur();
          }
        }
      });
    });

    barEl.querySelector('#exp-onu-clear').onclick = () => {
      const b = getBucket(active.id);
      active.fields.forEach(f => { b[f.key] = f.defaultValue || ''; });
      if (!s.varBarPerTab) globalValues[active.id] = { ...b };
      persistLocal();
      renderBarContent();
      const firstEmpty = active.fields.findIndex(f => !f.defaultValue);
      const target = barEl.querySelectorAll('.exp-onu-box')[firstEmpty >= 0 ? firstEmpty : 0];
      if (target) target.focus();
    };

    if (barEl.querySelector('#var-collapse-btn')) {
      barEl.querySelector('#var-collapse-btn').onclick = () => {
        s.varBarCollapsed = true;
        renderBarContent();
        window.AuraUpdateAdaptiveLayout?.();
        appRef?.saveSettingsDebounced?.();
      };
    }
    window.AuraUpdateAdaptiveLayout?.();
  }

  function mountTitlebarWidget() {
    if (barEl) return;
    const anchor = document.getElementById('qc-wrap');
    if (!anchor || !anchor.parentElement) return;

    barEl = document.createElement('div');
    barEl.id = 'exp-onu-bar';
    barEl.className = 'exp-onu-bar';
    barEl.style.display = 'none';
    anchor.insertAdjacentElement('afterend', barEl);

    document.addEventListener('click', e => {
      const dd = document.getElementById('var-dropdown');
      if (dd && barEl && !barEl.contains(e.target)) {
        dd.style.display = 'none';
      }
    });
  }

  function init(app) {
    appRef = app;
    mountTitlebarWidget();
    syncVisibility();
  }

  function syncVisibility() {
    mountTitlebarWidget();
    renderBarContent();
    window.AuraUpdateAdaptiveLayout?.();
  }

  function onActiveTabChanged(tabId) {
    currentTabId = tabId || null;
    if (appRef?.state?.settings?.varBarPerTab) {
      renderBarContent();
    }
  }

  // Smart capture from selected text in terminal (Right-click -> Отправить в панель переменных)
  function captureFromTerminal(rawText) {
    const clean = (rawText || '').trim();
    if (!clean || !appRef) return false;
    const s = appRef.state.settings;
    if (!s.expOnuPortsEnabled) s.expOnuPortsEnabled = true;
    s.varBarCollapsed = false;

    const parsedEpon = parseSmartPaste(clean);
    if (parsedEpon) {
      s.activeVarProfileId = 'epon';
      const b = getBucket('epon');
      if (parsedEpon.slot !== null) b.slot = parsedEpon.slot;
      if (parsedEpon.port1 !== null) b.port1 = parsedEpon.port1;
      if (parsedEpon.port2 !== null) b.port2 = parsedEpon.port2;
      if (!s.varBarPerTab) globalValues.epon = { ...b };
      persistLocal();
      renderBarContent();
      appRef.saveSettingsDebounced?.();
      const summary = `${b.slot || '0'}/${b.port1 || ''}${b.port2 ? ':' + b.port2 : ''}`;
      appRef.toast?.(`Подставлено в панель ONU: ${summary}`, 'success');
      return true;
    }

    const active = getActiveProfile(s);
    const b = getBucket(active.id);
    const isMacOrIp = /^([0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}|([0-9a-f]{2}[:-]){5}[0-9a-f]{2}|(\d{1,3}\.){3}\d{1,3})$/i.test(clean);
    let targetField = active.fields.find(f => isMacOrIp && /mac|ip|host/i.test(f.key))
      || active.fields.find(f => !f.defaultValue)
      || active.fields[0];

    if (targetField) {
      b[targetField.key] = clean;
      if (!s.varBarPerTab) globalValues[active.id] = { ...b };
      persistLocal();
      renderBarContent();
      appRef.saveSettingsDebounced?.();
      appRef.toast?.(`Подставлено в «${targetField.label || targetField.key}»: ${clean}`, 'success');
      return true;
    }
    return false;
  }

  // Validates whether a macro needs fields before execution
  function validateBeforeRun(macro, allMacros) {
    if (!isEnabled() || !macro) return { ok: true, variables: null };

    const visited = new Set();
    let needSlot = false, needP1 = false, needP2 = false;
    const neededTokens = new Set();

    const scan = m => {
      if (!m || visited.has(m.id)) return;
      visited.add(m.id);
      for (const st of (m.steps || [])) {
        if (st.type === 'Text') {
          const t = st.text || '';
          if (st.expUseSlot) needSlot = true;
          if (st.expUsePort1) needP1 = true;
          if (st.expUsePort2) needP2 = true;
          const matches = t.match(/\{([a-zA-Z0-9_\-]+)\}/g) || [];
          matches.forEach(tok => neededTokens.add(tok.slice(1, -1).toLowerCase()));
        } else if (st.type === 'CallMacro' && st.targetMacroId) {
          const child = (allMacros || []).find(x => x.id === st.targetMacroId);
          if (child) scan(child);
        }
      }
    };
    scan(macro);

    const vals = getValues();
    const missing = [];
    let focusKey = null;

    if (needSlot && !vals.slot) { missing.push('Слот'); focusKey = focusKey || 'slot'; }
    if (needP1 && !vals.port1) { missing.push('Порт 1'); focusKey = focusKey || 'port1'; }
    if (needP2 && !vals.port2) { missing.push('Порт 2'); focusKey = focusKey || 'port2'; }

    const allFields = getAllProfiles().flatMap(p => p.fields);
    for (const tok of neededTokens) {
      const realKey = tok === 'p1' ? 'port1' : (tok === 'p2' ? 'port2' : tok);
      const valKey = Object.keys(vals).find(k => k.toLowerCase() === realKey);
      if (valKey !== undefined && !vals[valKey]) {
        const fMeta = allFields.find(f => f.key.toLowerCase() === realKey);
        const lbl = fMeta ? (fMeta.label || fMeta.key) : realKey;
        if (!missing.includes(lbl)) missing.push(lbl);
        focusKey = focusKey || realKey;
      }
    }

    if (missing.length > 0) {
      if (appRef?.state?.settings?.varBarCollapsed) {
        appRef.state.settings.varBarCollapsed = false;
        renderBarContent();
      }
      if (focusKey) {
        const el = document.getElementById('var-inp-' + focusKey);
        if (el) {
          el.classList.add('exp-onu-warn');
          el.focus();
          setTimeout(() => el.classList.remove('exp-onu-warn'), 1400);
        }
      }
      return {
        ok: false,
        message: `Заполните ${missing.join(' и ')} в панели переменных сверху перед запуском макроса «${macro.name}».`
      };
    }

    return { ok: true, variables: vals };
  }

  function legacyFlagsToInlineToken(step) {
    if (!step) return '';
    let out = '';
    if (step.expUseSlot) {
      out += '{slot}';
      if (step.expUsePort1) out += '/';
    }
    if (step.expUsePort1) out += '{port1}';
    if (step.expUsePort2) {
      if (out.length > 0) out += ':';
      out += '{port2}';
    }
    return out;
  }

  // Renders clickable {var} chips inside Macro Step Editor (auto-migrating legacy EPON checkboxes into inline tokens)
  function renderStepEditorHtml(step, settings) {
    if (!isEnabled(settings)) return '';
    const active = getActiveProfile(settings);
    const hasSeparators = active.fields.length > 1 && active.fields.some(f => f.separator);
    const fullComboToken = hasSeparators
      ? active.fields.map((f, idx) => `{${f.key}}${idx < active.fields.length - 1 ? (f.separator || '') : ''}`).join('')
      : '';
    const comboChipHtml = fullComboToken
      ? `<button type="button" class="var-chip-btn" style="border-color:var(--accent);color:var(--accent);" data-insert-var="${esc(fullComboToken)}" title="Вставить всю комбинацию сразу: ${esc(fullComboToken)}">⚡ ${esc(fullComboToken)}</button>`
      : '';
    const chipsHtml = comboChipHtml + active.fields.map(f => `
      <button type="button" class="var-chip-btn" data-insert-var="{${esc(f.key)}}" title="Вставить {${esc(f.key)}} в текст команды">＋ {${esc(f.key)}} <span style="opacity:0.65;">${esc(f.label || '')}</span></button>
    `).join('');
    const legacyToken = legacyFlagsToInlineToken(step);

    return `
      <div class="exp-step-box" id="exp-step-box" data-legacy-token="${esc(legacyToken)}">
        <div class="exp-step-head">
          <span>⚡ Подстановка из панели переменных («${esc(active.name)}»):</span>
        </div>
        <div class="var-chips-row">${chipsHtml}</div>
        <div class="exp-step-preview" id="st-exp-preview"></div>
      </div>
    `;
  }

  function bindStepEditor(textEl, selectTypeFn) {
    const box = document.getElementById('exp-step-box');
    if (!box) return;
    const prev = document.getElementById('st-exp-preview');

    // Auto-migrate legacy checkboxes into clean inline {slot}/{port1}:{port2} in the command text
    const legacyTok = box.dataset.legacyToken || '';
    if (legacyTok && textEl && !textEl.value.includes(legacyTok)) {
      textEl.value = (textEl.value || '') + legacyTok;
      box.dataset.legacyToken = '';
    }

    const update = () => {
      const tmp = {
        text: textEl.value,
        expUseSlot: false,
        expUsePort1: false,
        expUsePort2: false
      };
      const any = /\{[a-zA-Z0-9_\-]+\}/.test(tmp.text);
      if (!any) {
        prev.innerHTML = `<span style="color:var(--text-muted);">Переменные не выбраны — строка отправится как обычный текст.</span>`;
      } else {
        const result = previewStepText(tmp);
        prev.innerHTML = `<span style="color:var(--text-muted);">Пример отправки:</span> <code style="color:var(--success);font-family:var(--font-mono);">${esc(result)}</code>`;
      }
    };

    box.querySelectorAll('[data-insert-var]').forEach(btn => {
      btn.onclick = () => {
        if (selectTypeFn) selectTypeFn('Text');
        const tok = btn.dataset.insertVar;
        const start = textEl.selectionStart ?? textEl.value.length;
        const end = textEl.selectionEnd ?? textEl.value.length;
        textEl.value = textEl.value.slice(0, start) + tok + textEl.value.slice(end);
        textEl.focus();
        textEl.setSelectionRange(start + tok.length, start + tok.length);
        update();
      };
    });

    textEl.addEventListener('input', update);
    update();
  }

  function readStepEditorValues() {
    // Legacy flags are migrated into inline {slot}/{port1}:{port2} on edit
    return {
      expUseSlot: false,
      expUsePort1: false,
      expUsePort2: false
    };
  }

  function describeMacroPorts(macro, allMacros) {
    if (!isEnabled() || !macro) return '';
    let useS = false, use1 = false, use2 = false;
    const tokens = new Set();
    const visited = new Set();
    const scan = m => {
      if (!m || visited.has(m.id)) return;
      visited.add(m.id);
      for (const st of (m.steps || [])) {
        if (st.type === 'Text') {
          const t = st.text || '';
          if (st.expUseSlot) useS = true;
          if (st.expUsePort1) use1 = true;
          if (st.expUsePort2) use2 = true;
          (t.match(/\{([a-zA-Z0-9_\-]+)\}/g) || []).forEach(x => tokens.add(x.slice(1, -1).toLowerCase()));
        } else if (st.type === 'CallMacro' && st.targetMacroId) {
          const child = (allMacros || []).find(x => x.id === st.targetMacroId);
          if (child) scan(child);
        }
      }
    };
    scan(macro);
    const v = getValues();
    if (tokens.size > 0) {
      const list = [];
      tokens.forEach(tok => {
        const rk = tok === 'p1' ? 'port1' : (tok === 'p2' ? 'port2' : tok);
        const vk = Object.keys(v).find(k => k.toLowerCase() === rk);
        if (vk && v[vk]) list.push(`${rk}=${v[vk]}`);
      });
      if (list.length) return list.join(', ');
    }
    if (!useS && !use1 && !use2) return '';
    if (use1 && use2) return `${v.slot || '0'}/${v.port1}:${v.port2}`;
    if (use1) return `${v.slot || '0'}/${v.port1}`;
    if (use2) return v.port2;
    return v.slot;
  }

  // ==================== VISUAL CUSTOM VARIABLES PROFILE CONSTRUCTOR ====================
  function openVarProfilesModal() {
    if (!appRef) return;
    const s = appRef.state.settings;
    if (!Array.isArray(s.customVarProfiles)) s.customVarProfiles = [];

    const backdrop = document.getElementById('modal-backdrop');
    if (!backdrop) return;

    let editingId = null;
    let draft = {
      name: '',
      badge: 'VAR',
      fields: [
        { key: 'target', label: 'Цель', placeholder: 'значение', separator: '', defaultValue: '', width: 'md' }
      ]
    };

    function resetDraft() {
      editingId = null;
      draft = {
        name: '',
        badge: 'VAR',
        fields: [
          { key: 'target', label: 'Цель', placeholder: 'значение', separator: '', defaultValue: '', width: 'md' }
        ]
      };
    }

    function renderModal() {
      const all = getAllProfiles(s);
      const activeId = getActiveProfile(s).id;

      backdrop.innerHTML = `
        <div class="modal" style="max-width:640px;">
          <div class="modal-header">
            <div class="modal-title">⚙ Конструктор панели переменных</div>
            <button class="mini-btn" id="vb-close">✕</button>
          </div>
          <div class="modal-body" style="gap:14px;max-height:74vh;overflow-y:auto;">
            <div style="font-size:0.85rem;color:var(--text-muted);background:var(--surface2);padding:9px 11px;border-radius:10px;">
              Создайте свои наборы полей для верхней панели (от 1 до 4 полей). В макросах используйте <code>{ключ}</code> — значения подставятся автоматически при запуске.
            </div>

            <div id="vb-profiles-list" style="display:flex;flex-direction:column;gap:6px;">
              ${all.map(p => {
                const isAct = p.id === activeId;
                const keysTxt = p.fields.map(f => `{${f.key}}`).join(' ');
                return `
                  <div class="setting-row-card vp-card" draggable="${all.length > 1 ? 'true' : 'false'}" data-vp-id="${esc(p.id)}" style="padding:9px 12px;${isAct ? 'border-color:var(--accent);background:var(--accent-soft);' : ''}">
                    ${all.length > 1 ? `<span class="vp-drag-handle" title="Перетащите, чтобы изменить порядок">⋮⋮</span>` : ''}
                    <div style="min-width:0;flex:1;">
                      <div style="font-weight:600;display:flex;align-items:center;gap:6px;">
                        <span class="pill">${esc(p.badge || 'VAR')}</span>
                        <span>${esc(p.name)}</span>
                        ${isAct ? '<span class="pill green">Активный</span>' : ''}
                      </div>
                      <div style="font-size:0.78rem;color:var(--text-muted);font-family:var(--font-mono);margin-top:3px;">${esc(keysTxt)}</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
                      ${!isAct ? `<button class="btn" data-vp-use="${esc(p.id)}" style="height:28px;padding:0 10px;font-size:0.82rem;">Выбрать</button>` : ''}
                      <button class="mini-btn" data-vp-edit="${esc(p.id)}" title="Редактировать">✎</button>
                      ${all.length > 1 ? `<button class="mini-btn del" data-vp-del="${esc(p.id)}" title="Удалить">✕</button>` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <div style="border-top:1px solid var(--border);padding-top:12px;display:flex;flex-direction:column;gap:10px;">
              <div style="font-weight:600;font-size:0.94rem;">${editingId ? 'Редактировать профиль переменных' : 'Создать свой профиль переменных'}</div>
              <div class="form-grid">
                <div class="form-field">
                  <label>Название профиля</label>
                  <input id="vb-name" class="input" value="${esc(draft.name)}" placeholder="Например: MikroTik, Cisco, База данных" />
                </div>
                <div class="form-field">
                  <label>Короткая метка на панели (2–5 симв.)</label>
                  <input id="vb-badge" class="input mono" maxlength="6" value="${esc(draft.badge)}" placeholder="MTK" />
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;">
                <span style="font-size:0.84rem;font-weight:600;color:var(--text-muted);">Поля (1–4 шт.)</span>
                ${draft.fields.length < 4 ? `<button class="btn" id="vb-add-field" style="height:28px;padding:0 10px;font-size:0.8rem;">＋ Добавить поле</button>` : '<span style="font-size:0.78rem;color:var(--text-muted);">Достигнут максимум (4 поля)</span>'}
              </div>

              <div class="var-builder-row" style="font-size:0.74rem;color:var(--text-muted);padding:0 2px;opacity:.85;">
                <span style="flex:1.1;">Подпись в поле</span>
                <span style="flex:0.9;">Имя {ключа}</span>
                <span style="width:66px;">Раздел.</span>
                <span style="width:82px;">Ширина</span>
                <span style="width:74px;">По умолч.</span>
                <span style="width:24px;"></span>
              </div>

              <div style="display:flex;flex-direction:column;gap:6px;" id="vb-fields-list">
                ${draft.fields.map((f, i) => `
                  <div class="var-builder-row" data-fi="${i}">
                    <input class="input" data-ff="label" value="${esc(f.label)}" placeholder="Подпись (Порт)" style="flex:1.1;height:30px;font-size:0.84rem;" />
                    <input class="input mono" data-ff="key" value="${esc(f.key)}" placeholder="ключ (port)" style="flex:0.9;height:30px;font-size:0.84rem;" title="Имя переменной {ключ} для макросов (латиница)" />
                    <select data-ff="separator" style="width:66px;height:30px;font-size:0.82rem;padding:0 4px;" title="Разделитель после поля">
                      <option value="" ${!f.separator ? 'selected' : ''}>без</option>
                      <option value="/" ${f.separator === '/' ? 'selected' : ''}>/</option>
                      <option value=":" ${f.separator === ':' ? 'selected' : ''}>:</option>
                      <option value="-" ${f.separator === '-' ? 'selected' : ''}>-</option>
                    </select>
                    <select data-ff="width" style="width:82px;height:30px;font-size:0.82rem;padding:0 4px;" title="Ширина поля">
                      <option value="xs" ${f.width === 'xs' ? 'selected' : ''}>Узкое</option>
                      <option value="sm" ${f.width === 'sm' ? 'selected' : ''}>Средн.</option>
                      <option value="md" ${f.width === 'md' ? 'selected' : ''}>Широкое</option>
                    </select>
                    <input class="input mono" data-ff="defaultValue" value="${esc(f.defaultValue || '')}" placeholder="По умолч." style="width:74px;height:30px;font-size:0.82rem;" />
                    ${draft.fields.length > 1 ? `<button class="mini-btn del" data-fdel="${i}" title="Удалить поле">✕</button>` : ''}
                  </div>
                `).join('')}
              </div>

              <div style="display:flex;justify-content:flex-end;gap:8px;">
                ${editingId ? `<button class="btn" id="vb-cancel-edit">Отмена правки</button>` : ''}
                <button class="btn btn-primary" id="vb-save">${editingId ? 'Сохранить изменения' : '＋ Сохранить и включить'}</button>
              </div>
            </div>
          </div>
          <div class="modal-footer" style="justify-content:${hasBuiltinChanges(s) ? 'space-between' : 'flex-end'};">
            ${hasBuiltinChanges(s) ? `<button class="btn" id="vb-restore-builtins" title="Вернуть исходные встроенные профили (EPON / ONU, Свитч / Сеть, Linux / Docker)">↺ Восстановить встроенные</button>` : ''}
            <button class="btn btn-primary" id="vb-done">Готово</button>
          </div>
        </div>
      `;
      backdrop.classList.remove('hidden');

      const close = () => backdrop.classList.add('hidden');
      backdrop.onclick = e => { if (e.target === backdrop) close(); };
      document.getElementById('vb-close').onclick = close;
      document.getElementById('vb-done').onclick = close;

      const syncDraftFromDom = () => {
        draft.name = document.getElementById('vb-name')?.value || '';
        draft.badge = (document.getElementById('vb-badge')?.value || 'VAR').trim().toUpperCase();
        backdrop.querySelectorAll('.var-builder-row').forEach(row => {
          const i = parseInt(row.dataset.fi, 10);
          if (!draft.fields[i]) return;
          draft.fields[i].label = row.querySelector('[data-ff="label"]').value;
          draft.fields[i].key = row.querySelector('[data-ff="key"]').value.replace(/[^a-zA-Z0-9_\-]/g, '');
          draft.fields[i].separator = row.querySelector('[data-ff="separator"]').value;
          draft.fields[i].width = row.querySelector('[data-ff="width"]').value;
          draft.fields[i].defaultValue = row.querySelector('[data-ff="defaultValue"]').value;
          draft.fields[i].placeholder = draft.fields[i].label || draft.fields[i].key;
        });
      };

      const addBtn = document.getElementById('vb-add-field');
      if (addBtn) {
        addBtn.onclick = () => {
          syncDraftFromDom();
          if (draft.fields.length < 4) {
            draft.fields.push({ key: 'var' + (draft.fields.length + 1), label: 'Поле ' + (draft.fields.length + 1), placeholder: '', separator: '', defaultValue: '', width: 'sm' });
            renderModal();
          }
        };
      }

      backdrop.querySelectorAll('[data-fdel]').forEach(btn => {
        btn.onclick = () => {
          syncDraftFromDom();
          draft.fields.splice(parseInt(btn.dataset.fdel, 10), 1);
          renderModal();
        };
      });

      // Drag-and-drop reordering for variable profiles
      let draggedVpId = null;
      const vpCards = backdrop.querySelectorAll('.vp-card[draggable="true"]');
      const clearDropHints = () => vpCards.forEach(c => c.classList.remove('drag-over-top', 'drag-over-bottom'));
      vpCards.forEach(card => {
        card.addEventListener('dragstart', e => {
          if (e.target.closest('button')) { e.preventDefault(); return; }
          draggedVpId = card.dataset.vpId;
          card.classList.add('dragging');
          try {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', draggedVpId);
          } catch {}
        });
        card.addEventListener('dragover', e => {
          if (!draggedVpId || card.dataset.vpId === draggedVpId) return;
          e.preventDefault();
          try { e.dataTransfer.dropEffect = 'move'; } catch {}
          clearDropHints();
          const rect = card.getBoundingClientRect();
          const after = (e.clientY - rect.top) > rect.height / 2;
          card.classList.add(after ? 'drag-over-bottom' : 'drag-over-top');
        });
        card.addEventListener('dragleave', () => {
          card.classList.remove('drag-over-top', 'drag-over-bottom');
        });
        card.addEventListener('drop', e => {
          e.preventDefault();
          const targetId = card.dataset.vpId;
          const srcId = draggedVpId || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
          clearDropHints();
          if (!srcId || !targetId || srcId === targetId) return;
          const rect = card.getBoundingClientRect();
          const insertAfter = (e.clientY - rect.top) > rect.height / 2;
          const ids = getAllProfiles(s).map(p => p.id);
          const fromIdx = ids.indexOf(srcId);
          if (fromIdx < 0) return;
          ids.splice(fromIdx, 1);
          let toIdx = ids.indexOf(targetId);
          if (toIdx < 0) return;
          if (insertAfter) toIdx += 1;
          ids.splice(toIdx, 0, srcId);
          saveProfileOrder(s, ids);
          renderBarContent();
          appRef.saveSettingsDebounced?.();
          renderModal();
        });
        card.addEventListener('dragend', () => {
          draggedVpId = null;
          card.classList.remove('dragging');
          clearDropHints();
        });
      });

      backdrop.querySelectorAll('[data-vp-use]').forEach(btn => {
        btn.onclick = () => {
          s.activeVarProfileId = btn.dataset.vpUse;
          s.varBarCollapsed = false;
          renderBarContent();
          appRef.saveSettingsDebounced?.();
          renderModal();
        };
      });

      backdrop.querySelectorAll('[data-vp-edit]').forEach(btn => {
        btn.onclick = () => {
          const found = getAllProfiles(s).find(x => x.id === btn.dataset.vpEdit);
          if (!found) return;
          editingId = found.id;
          draft = JSON.parse(JSON.stringify(found));
          renderModal();
          document.getElementById('vb-name')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        };
      });

      backdrop.querySelectorAll('[data-vp-del]').forEach(btn => {
        btn.onclick = () => {
          const id = btn.dataset.vpDel;
          const allNow = getAllProfiles(s);
          if (allNow.length <= 1) {
            appRef.toast?.('Должен остаться хотя бы один профиль переменных.', 'warning');
            return;
          }
          const found = allNow.find(x => x.id === id);
          if (!found) return;
          const isBuilt = BUILTIN_IDS.has(id);
          window.AuraModals.openConfirmModal(
            'Удалить профиль переменных?',
            isBuilt
              ? `Удалить встроенный профиль «${found.name}»? Его всегда можно вернуть кнопкой «↺ Восстановить встроенные».`
              : `Удалить пользовательский профиль «${found.name}»?`,
            '🗑 Удалить',
            () => {
              if (isBuilt) {
                const idx = s.customVarProfiles.findIndex(x => x.id === id);
                const tombstone = { id, name: found.name, badge: DELETED_BADGE, fields: [] };
                if (idx >= 0) s.customVarProfiles[idx] = tombstone;
                else s.customVarProfiles.push(tombstone);
              } else {
                s.customVarProfiles = s.customVarProfiles.filter(x => x.id !== id);
              }
              if (s.activeVarProfileId === id) {
                s.activeVarProfileId = getAllProfiles(s)[0]?.id || 'epon';
              }
              if (editingId === id) resetDraft();
              renderBarContent();
              appRef.saveSettingsDebounced?.();
              renderModal();
              appRef.toast?.(`Профиль «${found.name}» удалён`, 'info');
            }
          );
        };
      });

      const restoreBtn = document.getElementById('vb-restore-builtins');
      if (restoreBtn) {
        restoreBtn.onclick = () => {
          s.customVarProfiles = s.customVarProfiles.filter(x => !x || !BUILTIN_IDS.has(x.id));
          if (editingId && BUILTIN_IDS.has(editingId)) resetDraft();
          renderBarContent();
          appRef.saveSettingsDebounced?.();
          renderModal();
          appRef.toast?.('Встроенные профили восстановлены', 'success');
        };
      }

      const cancelEdit = document.getElementById('vb-cancel-edit');
      if (cancelEdit) cancelEdit.onclick = () => { resetDraft(); renderModal(); };

      document.getElementById('vb-save').onclick = () => {
        syncDraftFromDom();
        const name = draft.name.trim();
        if (!name) { appRef.toast?.('Укажите название профиля.', 'warning'); return; }
        const cleanFields = draft.fields
          .map((f, idx) => ({
            key: (f.key || ('v' + (idx + 1))).replace(/[^a-zA-Z0-9_\-]/g, '') || ('v' + (idx + 1)),
            label: (f.label || f.key || ('Поле ' + (idx + 1))).trim(),
            placeholder: (f.label || f.key || '').trim(),
            separator: f.separator || '',
            defaultValue: (f.defaultValue || '').trim(),
            width: f.width || 'sm'
          }));
        const profObj = {
          id: editingId || ('vp_' + Date.now().toString(36)),
          name,
          badge: (draft.badge || name.slice(0, 3)).toUpperCase(),
          fields: cleanFields
        };
        const idx = s.customVarProfiles.findIndex(x => x.id === profObj.id);
        if (idx >= 0) s.customVarProfiles[idx] = profObj;
        else s.customVarProfiles.push(profObj);

        s.activeVarProfileId = profObj.id;
        s.varBarCollapsed = false;
        s.expOnuPortsEnabled = true;
        renderBarContent();
        appRef.saveSettingsDebounced?.();
        resetDraft();
        renderModal();
        appRef.toast?.(`Профиль переменных «${profObj.name}» сохранён`, 'success');
      };
    }

    renderModal();
  }

  // Renders the «Экспериментальные» / Variables category inside Settings modal
  function renderSettingsCategory(contentEl, app, saveNow) {
    const s = app.state.settings;
    const active = getActiveProfile(s);
    const totalCnt = getAllProfiles(s).length;

    contentEl.innerHTML = `
      <div>
        <div class="settings-pane-title">🧪 Панель переменных (ONU и конструктор)</div>
        <div class="settings-pane-sub">Универсальная панель подстановки параметров в макросы: готовые режимы EPON/ONU, Свитч/Сеть, Linux/Docker и конструктор своих профилей.</div>
      </div>

      <div class="setting-row-card">
        <div class="setting-row-info">
          <div class="setting-row-title">Показывать панель переменных в верхней шапке</div>
          <div class="setting-row-desc">
            Позволяет быстро менять порты ONU, интерфейсы, VLAN, MAC или имена сервисов и подставлять их в макросы в один клик. Можно также сворачивать в <code>{x}</code>.
          </div>
        </div>
        <label class="toggle-switch">
          <input type="checkbox" id="sw-exp-onu" ${s.expOnuPortsEnabled ? 'checked' : ''} />
          <span class="toggle-track"></span>
        </label>
      </div>

      <div class="setting-row-card">
        <div class="setting-row-info">
          <div class="setting-row-title">Свои значения для каждой вкладки</div>
          <div class="setting-row-desc">При переключении между вкладками терминала верхние поля автоматически восстанавливают значения именно этой вкладки.</div>
        </div>
        <label class="toggle-switch">
          <input type="checkbox" id="sw-var-pertab" ${s.varBarPerTab ? 'checked' : ''} />
          <span class="toggle-track"></span>
        </label>
      </div>

      <div class="setting-row-card">
        <div class="setting-row-info">
          <div class="setting-row-title">Конструктор профилей переменных</div>
          <div class="setting-row-desc">Сейчас активен: <b>${esc(active.name)}</b> (всего профилей: ${totalCnt}). Создавайте, редактируйте или удаляйте любые наборы полей под свою работу.</div>
        </div>
        <button class="btn btn-primary" id="sw-open-var-builder">⚙ Открыть конструктор…</button>
      </div>

      <div class="setting-row-card">
        <div class="setting-row-info">
          <div class="setting-row-title">📖 Как работает панель переменных?</div>
          <div class="setting-row-desc">Подробная пошаговая инструкция с примерами для ONU, свитчей, Docker и создания своих профилей.</div>
        </div>
        <button class="btn" id="sw-open-var-help">Открыть справку →</button>
      </div>
    `;

    document.getElementById('sw-exp-onu').onchange = e => {
      s.expOnuPortsEnabled = e.target.checked;
      syncVisibility();
      app.renderMacros();
      saveNow();
      app.toast(e.target.checked ? 'Панель переменных включена' : 'Панель переменных скрыта', 'info');
    };
    document.getElementById('sw-var-pertab').onchange = e => {
      s.varBarPerTab = e.target.checked;
      renderBarContent();
      saveNow();
    };
    document.getElementById('sw-open-var-builder').onclick = () => {
      openVarProfilesModal();
    };
    document.getElementById('sw-open-var-help').onclick = () => {
      window.AuraModals.openSettingsModal(app, 'help', 'vars');
    };
  }

  return {
    init,
    isEnabled,
    getValues,
    syncVisibility,
    onActiveTabChanged,
    captureFromTerminal,
    openVarProfilesModal,
    validateBeforeRun,
    describeMacroPorts,
    formatStepBadge,
    renderStepEditorHtml,
    bindStepEditor,
    readStepEditorValues,
    renderSettingsCategory
  };
})();
