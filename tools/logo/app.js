/* Pawtiful Logo Lab — playground UI around PawLogo.build(). */
(function () {
  'use strict';

  const { FONTS, PALETTES, PRESETS, ORIGINAL, paletteColors } = window.PawPresets;
  const Logo = window.PawLogo;

  // ── small utilities ─────────────────────────────────────────────────────────
  const $ = (s, el = document) => el.querySelector(s);
  function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'html') n.innerHTML = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k != null) n.append(k.nodeType ? k : document.createTextNode(k));
    return n;
  }
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const svgURL = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  const same = (a, b) => (typeof a === 'number' && typeof b === 'number') ? Math.abs(a - b) < 1e-9 : a === b;
  const fmt = (v, step) => {
    const d = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
    return Number(v).toFixed(d);
  };

  let toastTimer;
  function toast(msg, action) {
    const t = $('#toast');
    t.replaceChildren(el('span', {}, msg));
    if (action) t.append(el('button', { onclick: () => { action.fn(); t.classList.remove('show'); } }, action.label));
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), action ? 5000 : 2200);
  }

  // ── state ───────────────────────────────────────────────────────────────────
  const KEY = 'pawtiful-lab-v1';
  const saved = store.get(KEY, {});
  const presetById = (id) => PRESETS.find((p) => p.id === id) || PRESETS[0];
  const normalize = (cfg) => {
    const out = { ...ORIGINAL };
    for (const k of Object.keys(ORIGINAL)) if (cfg && k in cfg && typeof cfg[k] === typeof ORIGINAL[k]) out[k] = cfg[k];
    return out;
  };
  // URL hash can override: #preset=geometric&view=compare
  const hashArgs = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
  if (hashArgs.preset) { saved.presetId = hashArgs.preset; saved.cfg = null; }
  if (hashArgs.view) saved.view = hashArgs.view;
  if (hashArgs.guides) saved.guides = hashArgs.guides === '1';
  const state = {
    cfg: normalize(saved.cfg || presetById(saved.presetId).cfg),
    presetId: presetById(saved.presetId).id,
    view: saved.view || 'lockup',
    stageBg: saved.stageBg || 'brand',
    guides: !!saved.guides,
    compareOpacity: saved.compareOpacity ?? 0.55,
    snapshots: store.get(KEY + '-saved', []),
  };
  const base = () => presetById(state.presetId).cfg;
  const persist = debounce(() => store.set(KEY, {
    cfg: state.cfg, presetId: state.presetId, view: state.view, stageBg: state.stageBg, guides: state.guides, compareOpacity: state.compareOpacity,
  }), 250);
  const persistSnapshots = () => store.set(KEY + '-saved', state.snapshots);

  // undo history of {presetId, cfg}
  const hist = { stack: [], idx: -1 };
  const snap = () => JSON.stringify({ p: state.presetId, c: state.cfg });
  function commit() {
    const s = snap();
    if (hist.stack[hist.idx] === s) return;
    hist.stack = hist.stack.slice(0, hist.idx + 1);
    hist.stack.push(s);
    if (hist.stack.length > 300) hist.stack.shift();
    hist.idx = hist.stack.length - 1;
    updateUndo();
  }
  const commitSoon = debounce(commit, 350);
  function travel(d) {
    commit();
    const i = hist.idx + d;
    if (i < 0 || i >= hist.stack.length) return;
    hist.idx = i;
    const { p, c } = JSON.parse(hist.stack[i]);
    state.presetId = p; state.cfg = c;
    afterBulkChange(false);
  }
  function updateUndo() {
    $('#undo').disabled = hist.idx <= 0;
    $('#redo').disabled = hist.idx >= hist.stack.length - 1;
  }

  // ── fonts ───────────────────────────────────────────────────────────────────
  const fontMeta = (name) => FONTS.find((f) => f.name === name) || FONTS[0];
  const fontRange = (f) => f.weights ? [Math.min(...f.weights), Math.max(...f.weights)] : [f.min, f.max];
  const snapWeight = (name, w) => {
    const f = fontMeta(name);
    if (f.weights) return f.weights.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a));
    return Math.round(Math.min(f.max, Math.max(f.min, w)));
  };
  const famParam = (f, weightSpec) => encodeURIComponent(f.name).replace(/%20/g, '+') + (weightSpec ? `:wght@${weightSpec}` : '');
  $('#font-link').href = 'https://fonts.googleapis.com/css2?' + FONTS.map((f) => {
    const spec = f.weights ? (f.weights.length > 1 ? f.weights.join(';') : '') : `${f.min}..${f.max}`;
    return 'family=' + famParam(f, spec);
  }).join('&') + '&display=swap';

  const fontPending = new Set();
  function ensureFont(cfg) {
    const spec = `${cfg.weight} 100px "${cfg.font}"`;
    if (!document.fonts || document.fonts.check(spec, cfg.text || 'p')) return;
    if (fontPending.has(spec)) return;
    fontPending.add(spec);
    document.fonts.load(spec, cfg.text || 'pawtiful').then(() => {
      fontPending.delete(spec);
      scheduleRender(); renderPresets(); renderSaved();
    }).catch(() => fontPending.delete(spec));
  }

  // Self-contained font CSS for exports: subset of just the wordmark glyphs, base64-embedded.
  const fontCache = new Map();
  async function fontCSS(cfg) {
    const f = fontMeta(cfg.font);
    const w = snapWeight(cfg.font, cfg.weight);
    const single = f.weights && f.weights.length === 1;
    const url = `https://fonts.googleapis.com/css2?family=${famParam(f, single ? '' : w)}&text=${encodeURIComponent(cfg.text)}`;
    if (fontCache.has(url)) return fontCache.get(url);
    let css;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status);
      css = await res.text();
      const urls = [...new Set([...css.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]))];
      for (const u of urls) {
        const buf = await (await fetch(u)).arrayBuffer();
        let bin = '';
        const bytes = new Uint8Array(buf);
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        const mime = /format\('woff2'\)/.test(css) ? 'font/woff2' : /format\('woff'\)/.test(css) ? 'font/woff' : 'font/ttf';
        css = css.split(u).join(`data:${mime};base64,` + btoa(bin));
      }
    } catch {
      css = `@import url('https://fonts.googleapis.com/css2?family=${famParam(f, single ? '' : w)}&display=swap');`;
    }
    css = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim();
    fontCache.set(url, css);
    return css;
  }

  // ── control schema ──────────────────────────────────────────────────────────
  const R = (key, label, min, max, step, extra = {}) => ({ type: 'range', key, label, min, max, step, ...extra });
  const S = (key, label, options, extra = {}) => ({ type: 'seg', key, label, options, ...extra });
  const T = (key, label, extra = {}) => ({ type: 'toggle', key, label, ...extra });
  const C = (key, label, extra = {}) => ({ type: 'color', key, label, ...extra });

  const SECTIONS = [
    {
      id: 'colors', title: 'Colors', open: true, items: [
        { type: 'palettes' },
        { type: 'sub', label: 'Light' },
        C('bg', 'Background'), C('mark', 'Leash'), C('hardware', 'Buckle & clip'), C('word', 'Wordmark'),
        C('accent', 'Paw', { show: (c) => c.pawShow }), C('badge', 'Badge', { show: (c) => c.badgeShape !== 'none' }),
        { type: 'sub', label: 'Dark mode' },
        C('dBg', 'Background'), C('dMark', 'Leash'), C('dHardware', 'Buckle & clip'), C('dWord', 'Wordmark'),
        C('dAccent', 'Paw', { show: (c) => c.pawShow }), C('dBadge', 'Badge', { show: (c) => c.badgeShape !== 'none' }),
      ],
    },
    {
      id: 'leash', title: 'Leash stroke', open: true, items: [
        S('leashStyle', 'Style', [['solid', 'Solid'], ['outline', 'Outline']]),
        R('outlineWeight', 'Outline weight', 4, 48, 1, { show: (c) => c.leashStyle === 'outline' }),
        R('thickness', 'Thickness', 12, 190, 1),
        R('pinch', 'Thin spot', -0.4, 0.7, 0.01, { hint: 'brush pinch' }),
        R('pinchPos', 'Thin spot position', 0, 1, 0.01),
        R('swell', 'Thick spot', -0.4, 0.7, 0.01),
        R('swellPos', 'Thick spot position', 0, 1, 0.01),
        R('taperEnd', 'Tail end width', 0.1, 1.6, 0.01, { hint: '× thickness' }),
        R('taperStart', 'Taper starts at', 0, 0.98, 0.01),
        R('tailRound', 'Tail end roundness', 0, 1.3, 0.01, { hint: '0 flat · 1 round' }),
        R('tailCut', 'Tail end angle', -60, 60, 1),
        R('footRound', 'Foot end roundness', 0, 1.3, 0.01, { show: (c) => !c.buckleShow }),
      ],
    },
    {
      id: 'loop', title: 'Loop', open: true, items: [
        { type: 'row', items: [R('loopRx', 'Width', 80, 460, 1), R('loopRy', 'Height', 60, 420, 1)] },
        R('loopTilt', 'Tilt', -90, 90, 0.5),
        R('loopSquare', 'Squareness', 1.4, 6, 0.05, { hint: '2 = ellipse' }),
        R('joinAngle', 'Stem joins loop at', -240, -60, 1),
        R('tailAngle', 'Tail sweep', -40, 270, 1, { hint: 'how far it wraps' }),
        { type: 'row', items: [R('loopX', 'Loop X', 300, 1000, 1), R('loopY', 'Loop Y', 150, 800, 1)] },
      ],
    },
    {
      id: 'stem', title: 'Stem', items: [
        R('stemLen', 'Length', 40, 700, 1),
        R('stemLean', 'Lean', -45, 45, 0.5),
        R('footTilt', 'Foot angle', -45, 45, 0.5, { hint: 'tilts buckle' }),
        R('stemTension', 'Curve tension', 0, 1, 0.01),
      ],
    },
    {
      id: 'buckle', title: 'Buckle', items: [
        T('buckleShow', 'Show buckle'),
        S('buckleStyle', 'Style', [['hollow', 'Hollow'], ['solid', 'Solid']], { show: (c) => c.buckleShow }),
        { type: 'row', show: (c) => c.buckleShow, items: [R('buckleW', 'Width', 16, 280, 1), R('buckleH', 'Height', 10, 220, 1)] },
        R('buckleFrame', 'Frame', 3, 70, 1, { show: (c) => c.buckleShow && c.buckleStyle === 'hollow' }),
        R('buckleRadius', 'Corner radius', 0, 110, 1, { show: (c) => c.buckleShow }),
        R('buckleOverlap', 'Overlap onto leash', -40, 80, 1, { show: (c) => c.buckleShow }),
      ],
    },
    {
      id: 'hook', title: 'Clip / hook', items: [
        S('hookStyle', 'Style', [['snap', 'Snap'], ['ring', 'Ring'], ['carabiner', 'Clip'], ['none', 'None']]),
        { type: 'row', show: (c) => c.hookStyle !== 'none', items: [R('hookSize', 'Size', 8, 110, 1), R('hookThick', 'Thickness', 3, 70, 1)] },
        R('hookEnd', 'Curl', 60, 345, 1, { show: (c) => c.hookStyle === 'snap' }),
        R('shankLen', 'Shank length', 0, 260, 1, { show: (c) => c.hookStyle !== 'none' }),
        R('hookSwing', 'Swing', -70, 70, 0.5, { show: (c) => c.hookStyle !== 'none' }),
        S('hookSide', 'Opens to', [['left', 'Left'], ['right', 'Right']], { show: (c) => c.hookStyle === 'snap' || c.hookStyle === 'carabiner' }),
        T('swivel', 'Swivel joint', { show: (c) => c.hookStyle !== 'none' }),
      ],
    },
    {
      id: 'paw', title: 'Paw in the loop', items: [
        T('pawShow', 'Show paw'),
        R('pawSize', 'Size', 30, 420, 1, { show: (c) => c.pawShow }),
        { type: 'row', show: (c) => c.pawShow, items: [R('pawX', 'Offset X', -260, 260, 1), R('pawY', 'Offset Y', -260, 260, 1)] },
        R('pawRot', 'Rotation', -90, 90, 1, { show: (c) => c.pawShow }),
      ],
    },
    {
      id: 'badge', title: 'Badge / app icon', items: [
        S('badgeShape', 'Container', [['none', 'None'], ['circle', 'Circle'], ['rounded', 'Rounded'], ['squircle', 'Squircle']]),
        R('badgePad', 'Padding', -0.2, 0.6, 0.01, { show: (c) => c.badgeShape !== 'none' }),
        R('badgeRadius', 'Corner radius', 0, 0.5, 0.01, { show: (c) => c.badgeShape === 'rounded' }),
        { type: 'row', show: (c) => c.badgeShape !== 'none', items: [R('badgeDX', 'Nudge X', -200, 200, 1), R('badgeDY', 'Nudge Y', -200, 200, 1)] },
      ],
    },
    {
      id: 'word', title: 'Wordmark', open: true, items: [
        S('wordPos', 'Position', [['below', 'Below'], ['beside', 'Beside'], ['hidden', 'Hidden']]),
        { type: 'text', key: 'text', label: 'Text' },
        { type: 'font', key: 'font', label: 'Font' },
        { type: 'weight', key: 'weight', label: 'Weight' },
        R('wordSize', 'Size', 40, 420, 1),
        R('tracking', 'Letter spacing', -120, 300, 1, { hint: '1/1000 em' }),
        R('wordGap', 'Gap from mark', -100, 320, 1),
        { type: 'row', items: [R('wordDX', 'Nudge X', -400, 400, 1), R('wordDY', 'Nudge Y', -300, 300, 1)] },
      ],
    },
    {
      id: 'frame', title: 'Framing', items: [
        R('padding', 'Lockup padding', 0, 0.4, 0.01),
        R('iconPad', 'Icon padding', -0.1, 0.4, 0.01),
      ],
    },
  ];

  const pick = (o, keys = ['wordSize', 'wordGap', 'wordDX', 'wordDY']) => Object.fromEntries(keys.map((k) => [k, o[k]]));
  const COLOR_KEYS = Object.keys(paletteColors('forest'));
  const LABELS = {};
  const controls = []; // { key, root, update(cfg), show }
  const sectionCounts = []; // { keys, node }

  function setValue(key, value) {
    if (same(state.cfg[key], value)) return;
    if (key === 'wordPos') {
      // Re-fit the wordmark when switching between stacked and horizontal lockups.
      const b = base();
      if (value === 'beside' && state.cfg.wordPos !== 'beside') Object.assign(state.cfg, b.wordPos === 'beside' ? pick(b) : besideSizing(state.cfg));
      if (value === 'below' && state.cfg.wordPos === 'beside') Object.assign(state.cfg, b.wordPos === 'below' ? pick(b) : {});
    }
    state.cfg[key] = value;
    commitSoon();
    afterChange();
  }

  function head(item, extra) {
    const lab = el('label', {}, item.label, el('i', { class: 'dot', 'aria-hidden': 'true' }));
    lab.title = 'Double-click to reset to preset value';
    lab.addEventListener('dblclick', () => resetKey(item.key));
    lab.addEventListener('click', (e) => { if (e.detail === 1 && e.altKey) resetKey(item.key); });
    return el('div', { class: 'ctl-head' }, lab, item.hint ? el('span', { class: 'hint' }, item.hint) : null, extra);
  }

  function buildControl(item) {
    if (item.type === 'sub') return el('div', { class: 'sub' }, item.label);
    if (item.type === 'palettes') return buildPalettes();
    if (item.type === 'row') {
      const row = el('div', { class: 'row2' }, item.items.map(buildControl));
      if (item.show) controls.push({ root: row, show: item.show, update() {} });
      return row;
    }
    LABELS[item.key] = /^d[A-Z]/.test(item.key) ? `Dark ${item.label.toLowerCase()}` : item.label;
    let root, update;
    if (item.type === 'range' || item.type === 'weight') {
      const isW = item.type === 'weight';
      const range = el('input', { type: 'range', 'aria-label': item.label });
      const num = el('input', { class: 'num', type: 'number', 'aria-label': item.label + ' value' });
      const apply = (v) => {
        v = Number(v);
        if (!isFinite(v)) return;
        if (isW) v = snapWeight(state.cfg.font, v);
        setValue(item.key, v);
      };
      range.addEventListener('input', () => apply(range.value));
      num.addEventListener('change', () => apply(num.value));
      root = el('div', { class: 'ctl' }, head(item, num), range);
      update = (c) => {
        let { min, max, step } = item;
        if (isW) { [min, max] = fontRange(fontMeta(c.font)); step = fontMeta(c.font).weights ? 1 : 10; }
        range.min = num.min = min; range.max = num.max = max; range.step = num.step = step;
        range.value = c[item.key];
        if (document.activeElement !== num) num.value = isW ? c[item.key] : fmt(c[item.key], step);
      };
    } else if (item.type === 'seg') {
      const btns = item.options.map(([v, l]) => el('button', { type: 'button', 'data-v': v, onclick: () => setValue(item.key, v) }, l));
      root = el('div', { class: 'ctl' }, head(item), el('div', { class: 'seg', role: 'group', 'aria-label': item.label }, btns));
      update = (c) => btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === c[item.key])));
    } else if (item.type === 'toggle') {
      const cb = el('input', { type: 'checkbox', 'aria-label': item.label, onchange: () => setValue(item.key, cb.checked) });
      root = el('div', { class: 'ctl' }, head(item, el('span', { class: 'switch' }, cb)));
      update = (c) => { cb.checked = !!c[item.key]; };
    } else if (item.type === 'color') {
      const pick = el('input', { type: 'color', 'aria-label': item.label });
      const hex = el('input', { type: 'text', maxlength: 7, spellcheck: 'false', 'aria-label': item.label + ' hex' });
      pick.addEventListener('input', () => setValue(item.key, pick.value.toUpperCase()));
      hex.addEventListener('change', () => {
        let v = hex.value.trim();
        if (!v.startsWith('#')) v = '#' + v;
        if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + [...v.slice(1)].map((x) => x + x).join('');
        if (/^#[0-9a-f]{6}$/i.test(v)) setValue(item.key, v.toUpperCase()); else hex.value = state.cfg[item.key];
      });
      root = el('div', { class: 'ctl color' }, head(item), hex, pick);
      update = (c) => { pick.value = c[item.key].toLowerCase(); if (document.activeElement !== hex) hex.value = c[item.key]; };
    } else if (item.type === 'text') {
      const inp = el('input', { type: 'text', 'aria-label': item.label, oninput: () => setValue(item.key, inp.value) });
      root = el('div', { class: 'ctl' }, head(item), inp);
      update = (c) => { if (document.activeElement !== inp) inp.value = c[item.key]; };
    } else if (item.type === 'font') {
      const sel = el('select', { 'aria-label': item.label }, FONTS.map((f) => el('option', { value: f.name }, f.name)));
      sel.addEventListener('change', () => {
        state.cfg.weight = snapWeight(sel.value, state.cfg.weight);
        setValue('font', sel.value);
      });
      root = el('div', { class: 'ctl' }, head(item), sel);
      update = (c) => { sel.value = c.font; sel.style.fontFamily = `"${c.font}"`; };
    }
    controls.push({ key: item.key, root, update, show: item.show });
    return root;
  }

  function buildPalettes() {
    const wrap = el('div', { class: 'palettes' });
    for (const p of PALETTES) {
      wrap.append(el('button', {
        type: 'button', class: 'pal', title: `Apply ${p.name} (light + dark colours)`,
        onclick: () => applyPalette(p.id),
      }, el('div', { class: 'sw' },
        el('span', { style: `background:${p.bg}` }), el('span', { style: `background:${p.mark}` }),
        el('span', { style: `background:${p.hardware}` }), el('span', { style: `background:${p.dBg}` })), p.name));
    }
    return wrap;
  }

  function applyPalette(id) {
    const colors = paletteColors(id);
    // Keep reversed (badge) designs reversed: swap leash/background roles when the badge is on.
    if (state.cfg.badgeShape !== 'none') {
      Object.assign(colors, { badge: colors.mark, mark: colors.bg, hardware: colors.hardware === colors.mark ? colors.bg : colors.hardware, accent: colors.accent === colors.mark ? colors.bg : colors.accent });
    }
    Object.assign(state.cfg, colors);
    commit();
    afterBulkChange();
  }

  function buildSide() {
    const side = $('#side');
    side.replaceChildren(el('div', { class: 'changes', id: 'changes' }));
    for (const sec of SECTIONS) {
      const body = el('div', { class: 'sec-body' }, sec.items.map(buildControl));
      const count = el('span', { class: 'count' });
      const keys = [];
      const collect = (items) => items.forEach((i) => { if (i.items) collect(i.items); else if (i.key) keys.push(i.key); });
      collect(sec.items);
      if (sec.id === 'colors') keys.push(...Object.keys(paletteColors('forest')).filter((k) => !keys.includes(k)));
      sectionCounts.push({ keys, node: count });
      const d = el('details', { class: 'sec' }, el('summary', {}, sec.title, count), body);
      const openState = store.get(KEY + '-open', {});
      d.open = openState[sec.id] ?? !!sec.open;
      d.addEventListener('toggle', () => { const o = store.get(KEY + '-open', {}); o[sec.id] = d.open; store.set(KEY + '-open', o); });
      side.append(d);
    }
  }

  function diffKeys() {
    const b = base();
    return Object.keys(ORIGINAL).filter((k) => !same(state.cfg[k], b[k]));
  }

  function resetKey(key) {
    if (!key) return;
    const v = base()[key];
    if (same(state.cfg[key], v)) return;
    state.cfg[key] = v;
    commit();
    afterBulkChange(false);
  }

  function syncControls() {
    const b = base();
    for (const c of controls) {
      if (c.show) c.root.hidden = !c.show(state.cfg);
      c.update(state.cfg);
      if (c.key) c.root.classList.toggle('is-mod', !same(state.cfg[c.key], b[c.key]));
    }
    const diff = diffKeys();
    for (const s of sectionCounts) {
      const n = s.keys.filter((k) => diff.includes(k)).length;
      s.node.textContent = n ? `${n} changed` : '';
    }
    // change chips
    const box = $('#changes');
    box.replaceChildren(el('span', { class: 'label' }, diff.length ? `Changed from ${presetById(state.presetId).name}:` : `Matches ${presetById(state.presetId).name} preset`));
    const fmtV = (v) => typeof v === 'number' ? (Math.round(v * 100) / 100) : String(v);
    const colorKeys = diff.filter((k) => COLOR_KEYS.includes(k));
    if (colorKeys.length) {
      box.append(el('button', { class: 'chip', title: 'Reset all colours to the preset', onclick: () => {
        for (const k of COLOR_KEYS) state.cfg[k] = b[k];
        commit(); afterBulkChange(false);
      } }, 'Colors', el('span', {}, `${colorKeys.length} changed`), el('i', { 'aria-hidden': 'true' }, '×')));
    }
    for (const k of diff.filter((k) => !COLOR_KEYS.includes(k)).slice(0, 24)) {
      box.append(el('button', { class: 'chip', title: `Reset ${LABELS[k] || k}`, onclick: () => resetKey(k) },
        LABELS[k] || k, el('span', {}, `${fmtV(b[k])} → ${fmtV(state.cfg[k])}`), el('i', { 'aria-hidden': 'true' }, '×')));
    }
    const rest = diff.length - colorKeys.length;
    if (rest > 24) box.append(el('span', { class: 'label' }, `+${rest - 24} more`));
    if (diff.length) box.append(el('button', { class: 'btn sm ghost', onclick: () => loadPreset(state.presetId) }, 'Reset all'));

    const st = $('#status');
    st.replaceChildren(el('span', {}, 'Preset ', el('b', {}, presetById(state.presetId).name)),
      diff.length ? el('span', { class: 'pill mod' }, `${diff.length} change${diff.length > 1 ? 's' : ''}`) : el('span', { class: 'pill' }, 'unchanged'));
  }

  // ── rendering ───────────────────────────────────────────────────────────────
  const darkColors = (c) => ({ bg: c.dBg, mark: c.dMark, word: c.dWord, hardware: c.dHardware, accent: c.dAccent, badge: c.dBadge });
  const REF_TINT = '#FF1F6B';

  let raf = 0;
  function scheduleRender() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); }

  function afterChange() { syncControls(); scheduleRender(); persist(); }
  function afterBulkChange(doCommit = true) { if (doCommit) commit(); syncControls(); scheduleRender(); renderPresets(); persist(); updateUndo(); }

  function render() {
    const c = state.cfg;
    ensureFont(c);

    // stage
    const stage = $('#stage');
    const mode = state.view === 'compare' ? 'reference' : state.view;
    const opts = { mode, guides: state.guides, transparent: state.stageBg === 'none' };
    if (mode === 'reference') {
      Object.assign(opts, { refHref: 'logo-reference.png', refOpacity: 1, markOpacity: state.compareOpacity, transparent: true,
        colors: { mark: REF_TINT, word: REF_TINT, hardware: REF_TINT, accent: REF_TINT, badge: REF_TINT } });
    }
    $('#stage-svg').innerHTML = Logo.build(c, opts).svg;
    stage.classList.toggle('checker', state.stageBg === 'none' && mode !== 'reference');
    stage.style.backgroundColor = state.stageBg === 'brand' || mode === 'reference' ? c.bg : '';
    stage.querySelector('.legend')?.remove();
    if (mode === 'reference') {
      stage.append(el('div', { class: 'legend' },
        el('span', {}, el('i', { style: `background:${ORIGINAL.mark}` }), 'Original image'),
        el('span', {}, el('i', { style: `background:${REF_TINT}` }), 'Generated (overlay)')));
    }
    for (const b of $('#view-seg').children) b.setAttribute('aria-pressed', String(b.dataset.v === state.view));
    for (const b of $('#bg-seg').children) b.setAttribute('aria-pressed', String(b.dataset.b === state.stageBg));
    $('#cmp-wrap').hidden = state.view !== 'compare';
    $('#cmp-op').value = state.compareOpacity;
    $('#guides').checked = state.guides;

    // dark mode: lockup + icon
    const dc = darkColors(c);
    const dark = $('#dark');
    dark.style.background = c.dBg;
    const dIcon = svgURL(Logo.build(c, { mode: 'icon', colors: dc }).svg);
    dark.replaceChildren(
      el('div', { html: Logo.build(c, { mode: 'lockup', colors: dc, transparent: true }).svg }),
      el('div', { html: Logo.build(c, { mode: 'mark', colors: dc, transparent: true }).svg }),
      el('div', { class: 'icons' },
        el('img', { class: 'app-icon', src: dIcon, width: 96, height: 96, alt: 'Dark app icon' }),
        el('img', { class: 'app-icon', src: dIcon, width: 60, height: 60, alt: '' })),
    );

    renderRasters();
    renderBrand();
  }

  // pixel-true previews are a little heavier; debounce them
  const renderRasters = debounce(async () => {
    const c = state.cfg;
    const dc = darkColors(c);
    const iconT = Logo.build(c, { mode: 'icon', transparent: true }).svg;
    const iconTD = Logo.build(c, { mode: 'icon', transparent: true, colors: dc }).svg;
    const iconBg = Logo.build(c, { mode: 'icon' }).svg;
    const iconBgD = Logo.build(c, { mode: 'icon', colors: dc }).svg;

    const raster = (svg, size, css = size, cls = '') => new Promise((res) => {
      const img = new Image();
      img.onload = () => {
        const cv = el('canvas', { width: size, height: size, class: cls, style: `width:${css}px;height:${css}px` });
        cv.getContext('2d').drawImage(img, 0, 0, size, size);
        res(cv);
      };
      img.onerror = () => res(el('canvas', { width: size, height: size }));
      img.src = svgURL(svg);
    });
    const fig = (node, cap) => el('figure', {}, node, el('figcaption', {}, cap));

    const favSizes = [16, 24, 32, 48];
    const lightRow = el('div', { class: 'sizes', style: 'background:#ffffff;border:1px solid var(--line)' });
    const darkRow = el('div', { class: 'sizes on-dark', style: 'background:#202124' });
    for (const s of favSizes) {
      lightRow.append(fig(await raster(iconT, s, s, 'px'), `${s}px`));
      darkRow.append(fig(await raster(iconTD, s, s, 'px'), `${s}px`));
    }
    lightRow.append(fig(await raster(iconT, 16, 64, 'px'), '16px · 4×'));
    darkRow.append(fig(await raster(iconTD, 16, 64, 'px'), '16px · 4×'));

    const appRow = el('div', { class: 'sizes', style: 'background:var(--soft)' });
    for (const s of [120, 76, 60, 40, 29]) {
      const img = el('img', { src: svgURL(iconBg), width: s, height: s, alt: `${s}px app icon`, class: 'app-icon' });
      appRow.append(fig(img, `${s}pt`));
    }
    const img = el('img', { src: svgURL(iconBgD), width: 60, height: 60, alt: 'dark app icon', class: 'app-icon' });
    appRow.append(fig(img, 'dark'));

    $('#sizes').replaceChildren(
      el('div', { class: 'sub' }, 'Favicon (transparent)'), lightRow, darkRow,
      el('div', { class: 'sub' }, 'App icon'), appRow);

    // context mocks
    const tab = async (theme, svg) => el('div', { class: `tabs ${theme}` },
      el('div', { class: 'bar' },
        el('div', { class: 'tab on' }, await raster(svg, 16, 16, 'px'), el('span', { class: 't' }, 'Pawtiful · Who’s at the park?'), el('span', { class: 'x' }, '×')),
        el('div', { class: 'tab dim' }, el('span', { class: 'ph' }), 'Inbox', el('span', { class: 'x' }, '×'))),
      el('div', { class: 'url' }, el('div', {}, 'pawtiful.app/parks/griggs')));

    const phone = el('div', { class: 'phone' });
    const ghosts = ['Maps', 'Photos', 'Weather', 'Clock', 'Notes', 'Music', 'Mail'];
    for (let i = 0; i < 8; i++) {
      if (i === 5) phone.append(fig(el('img', { class: 'app-icon', src: svgURL(iconBg), alt: 'Pawtiful app icon' }), 'Pawtiful'));
      else phone.append(fig(el('div', { class: 'ghost' }), ghosts[i > 5 ? i - 1 : i]));
    }

    const nav = el('div', { class: 'navbar', style: `background:${c.bg}` },
      el('div', { class: 'logo', html: Logo.build(navCfg(c), { mode: 'lockup', wordPos: c.wordPos === 'hidden' ? 'hidden' : 'beside', transparent: true }).svg }),
      el('nav', { style: `color:${c.word}` }, el('span', {}, 'Parks'), el('span', {}, 'Friends'),
        el('span', { class: 'cta', style: `background:${c.mark};color:${c.bg}` }, 'Sign in')));

    const avatars = el('div', { class: 'avatars' },
      el('div', { class: 'avatar', style: 'width:72px;height:72px' }, el('img', { src: svgURL(iconBg), alt: 'avatar' })),
      el('div', { class: 'post' },
        el('div', { class: 'avatar', style: 'width:36px;height:36px' }, el('img', { src: svgURL(iconBg), alt: '' })),
        el('div', {}, el('b', {}, 'Pawtiful'), el('span', {}, 'Birdie is heading to Griggs Park at 5pm'))));

    $('#context').replaceChildren(await tab('light', iconT), await tab('dark', iconTD), nav, phone, avatars);

    // live favicon
    $('#favicon').href = svgURL(iconT);
  }, 120);

  // Horizontal lockup sizing derived from the mark height, so "beside" reads well.
  function besideSizing(c) {
    const mh = Logo.build(c, { mode: 'mark' }).markBox.h;
    return { wordSize: Math.round(mh * 0.36), wordGap: Math.round(mh * 0.09), wordDX: 0, wordDY: Math.round(mh * 0.08) };
  }
  function navCfg(c) { return c.wordPos === 'beside' ? c : { ...c, ...besideSizing(c) }; }

  function renderBrand() {
    $('#brand-icon').innerHTML = Logo.build(state.cfg, { mode: 'icon' }).svg;
  }

  function thumb(cfg) {
    return Logo.build(cfg, { mode: 'lockup' }).svg;
  }

  function renderPresets() {
    const strip = $('#presets');
    const diff = diffKeys().length;
    strip.replaceChildren(...PRESETS.map((p) => el('button', {
      type: 'button', class: 'card' + (p.id === state.presetId ? ' active' : ''), onclick: () => loadPreset(p.id),
      'aria-pressed': String(p.id === state.presetId),
    },
    el('div', { class: 'thumb', style: `background:${p.cfg.bg}`, html: thumb(p.cfg) }),
    el('div', { class: 'meta' }, el('b', {}, p.name + (p.id === state.presetId && diff ? ' •' : '')), el('span', {}, p.blurb)))));
  }

  function loadPreset(id) {
    const prev = snap();
    state.presetId = id;
    state.cfg = { ...presetById(id).cfg };
    afterBulkChange();
    if (JSON.parse(prev).c && prev !== snap()) toast(`Loaded ${presetById(id).name}`, { label: 'Undo', fn: () => travel(-1) });
  }

  // ── saved versions ──────────────────────────────────────────────────────────
  function saveVersion() {
    const n = state.snapshots.length + 1;
    state.snapshots.unshift({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: `${presetById(state.presetId).name} v${n}`, note: '', presetId: state.presetId, cfg: { ...state.cfg }, at: new Date().toISOString(),
    });
    persistSnapshots();
    renderSaved();
    toast('Saved to Saved versions');
  }

  function renderSaved() {
    const box = $('#saved');
    if (!state.snapshots.length) {
      box.replaceChildren(el('div', { class: 'empty' }, 'Nothing saved yet. Use “Save version” to pin a design and note what you like or don’t.'));
      return;
    }
    box.replaceChildren(...state.snapshots.map((s) => {
      const cfg = normalize(s.cfg);
      const name = el('input', { type: 'text', value: s.name, 'aria-label': 'Version name', oninput: () => { s.name = name.value; persistSnapshots(); } });
      const note = el('textarea', { rows: 2, placeholder: 'Likes / dislikes…', 'aria-label': 'Notes', oninput: () => { s.note = note.value; persistSnapshots(); } });
      note.value = s.note || '';
      const load = () => {
        state.presetId = presetById(s.presetId).id; state.cfg = { ...cfg };
        afterBulkChange(); toast(`Loaded “${s.name}”`, { label: 'Undo', fn: () => travel(-1) });
      };
      return el('div', { class: 'card' },
        el('div', { class: 'thumb', style: `background:${cfg.bg}`, html: thumb(cfg), title: 'Load this version', onclick: load }),
        name, note,
        el('div', { class: 'foot' },
          el('time', {}, new Date(s.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })),
          el('button', { class: 'btn sm', onclick: load }, 'Load'),
          el('button', { class: 'btn sm', title: 'Overwrite with current design', onclick: () => { s.cfg = { ...state.cfg }; s.presetId = state.presetId; persistSnapshots(); renderSaved(); toast('Version updated'); } }, 'Update'),
          el('button', { class: 'btn sm ghost', 'aria-label': 'Delete version', onclick: () => {
            const i = state.snapshots.indexOf(s);
            state.snapshots.splice(i, 1); persistSnapshots(); renderSaved();
            toast(`Deleted “${s.name}”`, { label: 'Undo', fn: () => { state.snapshots.splice(i, 0, s); persistSnapshots(); renderSaved(); } });
          } }, '✕')));
    }));
  }

  // ── export ──────────────────────────────────────────────────────────────────
  function exportMode() { return state.view === 'compare' ? 'lockup' : state.view; }
  async function exportSVG(extra = {}) {
    const c = state.cfg;
    const mode = exportMode();
    const needsFont = mode === 'lockup' && c.wordPos !== 'hidden' && c.text.trim();
    const css = needsFont ? await fontCSS(c) : '';
    return Logo.build(c, { mode, fontCSS: css, transparent: state.stageBg === 'none', ...extra }).svg;
  }
  function download(name, blob) {
    const a = el('a', { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {
      const ta = el('textarea', { style: 'position:fixed;opacity:0' }); ta.value = text; document.body.append(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove(); return ok;
    }
  }
  const fileBase = () => `pawtiful-${state.presetId}-${exportMode()}`;
  const configJSON = () => JSON.stringify({ preset: state.presetId, changed: diffKeys(), config: state.cfg }, null, 2);

  $('#copy-svg').onclick = async () => toast((await copyText(await exportSVG())) ? 'SVG copied (font embedded)' : 'Copy failed');
  $('#dl-svg').onclick = async () => download(fileBase() + '.svg', new Blob([await exportSVG()], { type: 'image/svg+xml' }));
  $('#dl-png').onclick = async () => {
    const W = exportMode() === 'icon' ? 1024 : 2048;
    const svg = await exportSVG({ width: W });
    const img = new Image();
    img.src = svgURL(svg);
    try { await img.decode(); } catch { toast('PNG export failed'); return; }
    const cv = el('canvas', { width: img.naturalWidth, height: img.naturalHeight });
    cv.getContext('2d').drawImage(img, 0, 0);
    cv.toBlob((b) => download(fileBase() + '.png', b), 'image/png');
  };
  $('#copy-json').onclick = async () => toast((await copyText(configJSON())) ? 'Config JSON copied' : 'Copy failed');
  $('#export-saved').onclick = () => download('pawtiful-saved-versions.json',
    new Blob([JSON.stringify({ snapshots: state.snapshots }, null, 2)], { type: 'application/json' }));

  // load JSON
  const dlg = $('#json-dlg');
  $('#load-json').onclick = () => { $('#json-text').value = ''; $('#json-err').textContent = ''; dlg.showModal(); $('#json-text').focus(); };
  $('#json-file').onchange = async (e) => { const f = e.target.files[0]; if (f) $('#json-text').value = await f.text(); e.target.value = ''; };
  $('#json-apply').onclick = (e) => {
    e.preventDefault();
    let data;
    try { data = JSON.parse($('#json-text').value); } catch (err) { $('#json-err').textContent = 'Not valid JSON: ' + err.message; return; }
    if (Array.isArray(data.snapshots)) {
      const valid = data.snapshots.filter((s) => s && s.cfg);
      state.snapshots.unshift(...valid.map((s) => ({ ...s, id: s.id || Math.random().toString(36).slice(2) })));
      persistSnapshots(); renderSaved(); dlg.close();
      toast(`Imported ${valid.length} saved version${valid.length === 1 ? '' : 's'}`);
      return;
    }
    const cfg = data.config || data.cfg || data;
    if (typeof cfg !== 'object' || !Object.keys(cfg).some((k) => k in ORIGINAL)) { $('#json-err').textContent = 'No logo config keys found.'; return; }
    state.presetId = presetById(data.preset || data.presetId).id;
    state.cfg = normalize({ ...presetById(state.presetId).cfg, ...cfg });
    afterBulkChange(); dlg.close(); toast('Config loaded', { label: 'Undo', fn: () => travel(-1) });
  };

  // ── stage toolbar & keys ────────────────────────────────────────────────────
  $('#view-seg').onclick = (e) => { const v = e.target.closest('button')?.dataset.v; if (v) { state.view = v; persist(); render(); } };
  $('#bg-seg').onclick = (e) => { const v = e.target.closest('button')?.dataset.b; if (v) { state.stageBg = v; persist(); render(); } };
  $('#guides').onchange = (e) => { state.guides = e.target.checked; persist(); render(); };
  $('#cmp-op').oninput = (e) => { state.compareOpacity = Number(e.target.value); persist(); scheduleRender(); };
  $('#undo').onclick = () => travel(-1);
  $('#redo').onclick = () => travel(1);
  $('#save-version').onclick = saveVersion;
  document.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox';
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); travel(e.shiftKey ? 1 : -1); return; }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'g' || e.key === 'G') { state.guides = !state.guides; persist(); render(); }
  });

  // Handy from the devtools console: PawLab.exportSVG().then(console.log)
  window.PawLab = { state, exportSVG, loadPreset };

  // ── boot ────────────────────────────────────────────────────────────────────
  // Text is measured with canvas, so re-layout whenever a web font finishes loading.
  const refreshAll = debounce(() => { render(); renderPresets(); renderSaved(); }, 60);
  if (document.fonts) document.fonts.addEventListener('loadingdone', refreshAll);
  buildSide();
  commit();
  syncControls();
  render();
  renderPresets();
  renderSaved();
  updateUndo();
  // Load every preset's font so thumbnails measure correctly, then re-render.
  const loadPresetFonts = () => {
    if (!document.fonts) return;
    const specs = [...new Set(PRESETS.map((p) => `${p.cfg.weight} 100px "${p.cfg.font}"`).concat(`${state.cfg.weight} 100px "${state.cfg.font}"`))];
    Promise.allSettled(specs.map((s) => document.fonts.load(s, 'pawtiful'))).then(refreshAll);
  };
  // The stylesheet is injected above, so its @font-face rules may not exist yet.
  $('#font-link').addEventListener('load', loadPresetFonts);
  loadPresetFonts();
})();
