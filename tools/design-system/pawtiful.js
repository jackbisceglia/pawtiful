/* Pawtiful runtime – the small amount of JS the components need.
 * Plain script (no modules) so every page opens straight from file://.
 *
 *   Paw.icon(name)            inline SVG icon string
 *   Paw.mark()                the leash-"p" mark as an SVG string (currentColor)
 *   Paw.dogAvatar(guest)      illustrated Guest avatar (placeholder for photos)
 *   Paw.toast({...})          Sonner-style toast with optional action
 *   Paw.dialog.open/close     <dialog> with enter/exit motion (sheet on mobile)
 *   Paw.popover.open/close    anchored, origin-aware popover
 *   Paw.segmented(el)         segmented control with a sliding indicator
 *   [data-tip]                tooltips (delay first, instant after)
 *   [data-theme-toggle]       light/dark switch (light by default), persisted
 *   [data-palette-select]     brand palette switch (see PALETTES), persisted;
 *                             [ and ] cycle palettes from the keyboard
 */
(function () {
  'use strict';
  const Paw = (window.Paw = window.Paw || {});
  const root = document.documentElement;
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Theme + palette (runs before first paint: loaded in <head>) ────────
   * The demo is light unless you choose dark; it does not follow the OS.
   * Both choices persist across pages and reloads: localStorage first, and
   * window.name as a fallback for browsers that block storage on file://
   * (window.name survives navigation within a tab). ?theme= and ?palette=
   * in the URL override, which is handy for sharing a specific view. */
  const THEME_KEY = 'pawtiful-theme';
  const PALETTE_KEY = 'pawtiful-palette';
  const PALETTES = [
    { id: 'petrol', label: 'Petrol', accent: 'Tangerine', note: 'Chosen' },
    { id: 'ink', label: 'Ink', accent: 'Persimmon' },
    { id: 'cobalt', label: 'Cobalt', accent: 'Coral' },
    { id: 'plum', label: 'Plum', accent: 'Marigold' },
    { id: 'rose', label: 'Rose', accent: 'Teal' },
    { id: 'berry', label: 'Berry', accent: 'Pink', note: 'Logo colours' },
    { id: 'forest', label: 'Forest', accent: 'Clay', note: 'Original prototype' },
  ];
  Paw.palettes = PALETTES;
  const nameStore = () => { try { const v = JSON.parse(window.name || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
  const store = {
    get(k) {
      try { const v = localStorage.getItem(k); if (v != null) return v; } catch { /* storage unavailable */ }
      return nameStore()[k] ?? null;
    },
    set(k, v) {
      try { localStorage.setItem(k, v); } catch { /* storage unavailable */ }
      try { window.name = JSON.stringify(Object.assign(nameStore(), { [k]: v })); } catch { /* ignore */ }
    },
  };
  const qs = new URLSearchParams(location.search);
  const pick = (v, ok, d) => (ok.includes(v) ? v : d);
  root.dataset.theme = pick(qs.get('theme') || store.get(THEME_KEY), ['light', 'dark'], 'light');
  root.dataset.palette = pick(qs.get('palette') || store.get(PALETTE_KEY), PALETTES.map((p) => p.id), 'petrol');
  if (qs.get('theme')) store.set(THEME_KEY, root.dataset.theme);
  if (qs.get('palette')) store.set(PALETTE_KEY, root.dataset.palette);
  const effectiveTheme = () => root.dataset.theme;
  Paw.setTheme = (t) => { root.dataset.theme = t; store.set(THEME_KEY, t); syncThemeToggles(); syncThemeColor(); };
  Paw.setPalette = (p) => {
    root.dataset.palette = p;
    store.set(PALETTE_KEY, p);
    document.querySelectorAll('[data-palette-select] select').forEach((s) => { s.value = p; });
    syncThemeColor();
  };
  Paw.syncThemeToggles = () => syncThemeToggles();
  // [ / ] step through palettes, for quick side-by-side judging
  document.addEventListener('keydown', (e) => {
    if ((e.key !== '[' && e.key !== ']') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    const ids = PALETTES.map((p) => p.id);
    const i = ids.indexOf(root.dataset.palette);
    const next = ids[(i + (e.key === ']' ? 1 : -1) + ids.length) % ids.length];
    Paw.setPalette(next);
    if (Paw.toast) Paw.toast({ title: `${PALETTES[ids.indexOf(next)].label} + ${PALETTES[ids.indexOf(next)].accent}`, description: 'Palette · [ and ] to cycle', icon: 'check', duration: 1400 });
  });
  function syncThemeColor() {
    // browser chrome (mobile address bar) follows the page background
    let m = document.querySelector('meta[name="theme-color"]:not([media])');
    if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m); }
    document.querySelectorAll('meta[name="theme-color"][media]').forEach((x) => x.remove());
    m.content = getComputedStyle(root).getPropertyValue('--color-bg').trim();
  }
  /* <span data-palette-select></span> → a labelled native select */
  function hydratePaletteSelects(scope) {
    scope.querySelectorAll('[data-palette-select]:not([data-hydrated])').forEach((el) => {
      const id = 'palette-select-' + Math.random().toString(36).slice(2, 7);
      el.classList.add('select-wrap', 'palette-select');
      el.innerHTML =
        `<label class="sr-only" for="${id}">Colour palette</label>` +
        `<span class="palette-select__swatch" aria-hidden="true"></span>` +
        `<select class="select select--quiet" id="${id}" data-tip="Colour palette">` +
        PALETTES.map((p) => `<option value="${p.id}" title="${p.label} + ${p.accent}">${p.label}</option>`).join('') +
        `</select><i class="select-chevron" data-icon="chevron-down"></i>`;
      el.dataset.hydrated = '';
      const s = el.querySelector('select');
      s.value = root.dataset.palette;
      s.addEventListener('change', () => Paw.setPalette(s.value));
    });
  }
  function syncThemeToggles() {
    const dark = effectiveTheme() === 'dark';
    document.querySelectorAll('[data-theme-toggle]').forEach((b) => {
      b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
      b.dataset.tip = dark ? 'Light mode' : 'Dark mode';
      b.innerHTML = Paw.icon(dark ? 'sun' : 'moon');
    });
  }

  /* ── Icons: 24px grid, 2px round strokes ─────────────────────────────── */
  const ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    'chevron-down': '<path d="M6.5 9.5l5.5 5.5 5.5-5.5"/>',
    'chevron-left': '<path d="M14.5 6l-6 6 6 6"/>',
    'chevron-right': '<path d="M9.5 6l6 6-6 6"/>',
    'map-pin': '<path d="M12 21.5s-7-6.3-7-11.8a7 7 0 0 1 14 0c0 5.5-7 11.8-7 11.8z"/><circle cx="12" cy="9.7" r="2.6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
    moon: '<path d="M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6z"/>',
    fence: '<path d="M5 21V8l2-3 2 3v13M15 21V8l2-3 2 3v13M3 11h18M3 17h18"/>',
    droplet: '<path d="M12 3.2s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z"/><path d="M9.2 14.8a2.9 2.9 0 0 0 2.6 2.7" />',
    tree: '<path d="M12 21.5v-6"/><path d="M12 15.5c-4.1 0-7-2.6-7-6.1a7 7 0 0 1 14 0c0 3.5-2.9 6.1-7 6.1z"/>',
    bench: '<path d="M4 10.5h16M5.5 10.5V7h13v3.5M6 10.5V19M18 10.5V19M3.5 14.5h17"/>',
    busy: '<path d="M5 20v-6M10 20V8M15 20v-9M20 20v-4"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8v.1"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.2v.1"/>',
    arrow: '<path d="M7 17L17 7M9 7h8v8"/>',
    leash: '<path d="M7 20.5c0-6 1.5-9 3.5-11.5S15 4 17.5 4.5c2 .4 2.3 2.6 1.2 4.2C17 11 13 12.5 10.5 12"/><circle cx="6.5" cy="20.5" r="1.6"/>',
    sparkle: '<path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z"/><path d="M19 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    share: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13"/>',
    dot: '<circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/>',
    sunrise: '<path d="M4 18h16M7 18a5 5 0 0 1 10 0M12 4v4M5.5 10.5l1.4 1.4M18.5 10.5l-1.4 1.4M2.5 21h19"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
    paw:
      '<g fill="currentColor" stroke="none"><ellipse cx="6.2" cy="10.4" rx="1.9" ry="2.3" transform="rotate(-18 6.2 10.4)"/>' +
      '<ellipse cx="9.8" cy="6.2" rx="1.9" ry="2.4" transform="rotate(-6 9.8 6.2)"/><ellipse cx="14.2" cy="6.2" rx="1.9" ry="2.4" transform="rotate(6 14.2 6.2)"/>' +
      '<ellipse cx="17.8" cy="10.4" rx="1.9" ry="2.3" transform="rotate(18 17.8 10.4)"/>' +
      '<path d="M12 11.6c-2.9 0-5.4 3.4-5.4 5.8 0 1.7 1.2 2.6 2.7 2.6 1.1 0 1.8-.6 2.7-.6s1.6.6 2.7.6c1.5 0 2.7-.9 2.7-2.6 0-2.4-2.5-5.8-5.4-5.8z"/></g>',
  };
  Paw.icon = (name) =>
    `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" ` +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`;
  Paw.iconNames = Object.keys(ICONS);

  /* ── Brand mark ──────────────────────────────────────────────────────── */
  Paw.mark = () => {
    const m = window.PAW_MARK;
    return m ? `<svg viewBox="${m.viewBox}" width="32" height="32" aria-hidden="true" focusable="false">${m.body}</svg>` : '';
  };

  /* ── Guest avatars: a placeholder illustration until real photos exist ─ */
  const COATS = {
    golden: { coat: '#DDA75E', ear: '#B9813D', muzzle: '#F5DDB4', bg: '#FBEAD0' },
    black: { coat: '#2F2B28', ear: '#1E1B19', muzzle: '#6B5E52', bg: '#DDE6DA', brows: '#B98A5E' },
    chocolate: { coat: '#7C4B2F', ear: '#5C3620', muzzle: '#BE8C68', bg: '#F3E1D3' },
    cream: { coat: '#F2E4C8', ear: '#D8BF96', muzzle: '#FFF9EE', bg: '#DCEDE2' },
    grey: { coat: '#A3A8AD', ear: '#73797F', muzzle: '#DCDFE2', bg: '#E0E8F1' },
    red: { coat: '#C4703F', ear: '#9E5129', muzzle: '#F2CBA9', bg: '#FBE1D3' },
    spotted: { coat: '#FBF8F3', ear: '#3A332E', muzzle: '#FFFFFF', bg: '#EDE4F1', patch: '#3A332E' },
    brindle: { coat: '#8E6A4A', ear: '#5E4430', muzzle: '#D9B996', bg: '#EFE6CF' },
  };
  Paw.coats = Object.keys(COATS);
  Paw.dogAvatar = (g) => {
    const c = COATS[g.coat] || COATS.golden;
    const ink = '#1B1A18';
    const ears = g.ears || 'flop';
    const earPerk =
      `<path d="M9.2 18.5L10.6 7.2c.2-1.2 1.4-1.6 2.2-.8l5.6 6.3z" fill="${c.ear}" stroke="${c.ear}" stroke-width="1.6" stroke-linejoin="round"/>` +
      `<path d="M30.8 18.5L29.4 7.2c-.2-1.2-1.4-1.6-2.2-.8l-5.6 6.3z" fill="${c.ear}" stroke="${c.ear}" stroke-width="1.6" stroke-linejoin="round"/>`;
    const earFlop =
      `<ellipse cx="10.2" cy="21" rx="4.4" ry="8.6" transform="rotate(16 10.2 21)" fill="${c.ear}"/>` +
      `<ellipse cx="29.8" cy="21" rx="4.4" ry="8.6" transform="rotate(-16 29.8 21)" fill="${c.ear}"/>`;
    const earFold =
      `<path d="M9.5 17c-.4-3.6 1-6.6 3.8-7.4 1.6-.4 3 .6 3.4 2.1L13 16.8c-1 1.2-2.8 1.4-3.5.2z" fill="${c.ear}"/>` +
      `<path d="M30.5 17c.4-3.6-1-6.6-3.8-7.4-1.6-.4-3 .6-3.4 2.1l3.7 5.1c1 1.2 2.8 1.4 3.5.2z" fill="${c.ear}"/>`;
    const head = `<ellipse cx="20" cy="22.5" rx="11" ry="10.4" fill="${c.coat}"/>`;
    const patch = g.patch || c.patch ? `<ellipse cx="15.4" cy="20" rx="4.2" ry="3.8" fill="${c.patch || c.ear}"/>` : '';
    const brows = c.brows
      ? `<circle cx="15.6" cy="17.6" r="1.1" fill="${c.brows}"/><circle cx="24.4" cy="17.6" r="1.1" fill="${c.brows}"/>`
      : '';
    const face =
      `<ellipse cx="20" cy="27.4" rx="6.4" ry="4.9" fill="${c.muzzle}"/>` +
      `<circle cx="15.8" cy="21" r="1.55" fill="${ink}"/><circle cx="24.2" cy="21" r="1.55" fill="${ink}"/>` +
      `<circle cx="16.3" cy="20.5" r=".5" fill="#fff"/><circle cx="24.7" cy="20.5" r=".5" fill="#fff"/>` +
      `<path d="M17.5 24.9c1.5-.9 3.5-.9 5 0 .2 1.4-1 2.5-2.5 2.6-1.5-.1-2.7-1.2-2.5-2.6z" fill="${ink}"/>` +
      `<path d="M20 27.4v1.1M18.2 28.8c1 .8 2.6.8 3.6 0" stroke="${ink}" stroke-width=".9" fill="none" stroke-linecap="round" opacity=".55"/>`;
    const body =
      ears === 'perk' ? earPerk + head + patch + brows + face
      : ears === 'fold' ? head + earFold + patch + brows + face
      : head + earFlop + patch + brows + face;
    return `<svg viewBox="0 0 40 40" width="40" height="40" role="img" aria-label="${escapeHtml(g.name)}"><rect width="40" height="40" fill="${c.bg}"/>${body}</svg>`;
  };

  /* initials from grapheme clusters, skipping suffixes (break-ui) */
  Paw.initials = (name) => {
    const words = String(name || '').trim().split(/\s+/).filter((w) => !/^(jr|sr|ii|iii|iv)\.?$/i.test(w));
    const first = (w) => {
      if (!w) return '';
      if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(w)[Symbol.iterator]().next();
        return seg.value ? seg.value.segment : '';
      }
      return w[0];
    };
    if (!words.length) return '?';
    return (first(words[0]) + (words.length > 1 ? first(words[words.length - 1]) : '')).toUpperCase();
  };

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
  Paw.esc = escapeHtml;

  /* ── Hydration: icons, marks, theme toggles, segmented controls ──────── */
  Paw.hydrate = (scope = document) => {
    hydratePaletteSelects(scope);
    scope.querySelectorAll('[data-icon]:not([data-hydrated])').forEach((el) => {
      el.innerHTML = Paw.icon(el.dataset.icon);
      el.dataset.hydrated = '';
      if (!el.hasAttribute('aria-label')) el.setAttribute('aria-hidden', 'true');
    });
    scope.querySelectorAll('[data-paw-mark]:not([data-hydrated])').forEach((el) => {
      el.innerHTML = Paw.mark();
      el.dataset.hydrated = '';
    });
    scope.querySelectorAll('[data-segmented]:not(.is-ready)').forEach((el) => Paw.segmented(el));
  };

  /* ── Segmented control ───────────────────────────────────────────────── */
  Paw.segmented = (el) => {
    const items = [...el.querySelectorAll('.segmented__item')];
    let ind = el.querySelector('.segmented__indicator');
    if (!ind) { ind = document.createElement('span'); ind.className = 'segmented__indicator'; el.prepend(ind); }
    const current = () => items.find((i) => i.getAttribute('aria-checked') === 'true') || items[0];
    const sync = () => {
      const cur = current();
      ind.style.width = cur.offsetWidth + 'px';
      ind.style.transform = `translateX(${cur.offsetLeft}px)`;
    };
    // first placement without motion
    ind.style.transition = 'none';
    sync();
    void ind.offsetWidth;
    ind.style.transition = '';
    el.classList.add('is-ready');
    const select = (item, focus) => {
      if (item.disabled) return;
      items.forEach((i) => { i.setAttribute('aria-checked', String(i === item)); i.tabIndex = i === item ? 0 : -1; });
      sync();
      if (focus) item.focus();
      el.dispatchEvent(new CustomEvent('change', { detail: { value: item.dataset.value } }));
    };
    items.forEach((i) => { i.tabIndex = i.getAttribute('aria-checked') === 'true' ? 0 : -1; });
    el.addEventListener('click', (e) => { const item = e.target.closest('.segmented__item'); if (item) select(item); });
    el.addEventListener('keydown', (e) => {
      const idx = items.indexOf(document.activeElement);
      if (idx < 0) return;
      const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      let n = idx;
      do { n = (n + dir + items.length) % items.length; } while (items[n].disabled && n !== idx);
      select(items[n], true);
    });
    new ResizeObserver(sync).observe(el);
    return { select: (v) => select(items.find((i) => i.dataset.value === v)) };
  };

  /* ── Tooltip ─────────────────────────────────────────────────────────────
   * 450ms delay on the first one; once one is open (or just closed), the
   * next opens instantly with no animation (emil-design-eng). Fine pointers
   * and keyboard focus only – touch gets no tooltips. */
  let tip, tipTimer, tipFor = null, lastTipClose = 0;
  function ensureTip() {
    if (tip) return tip;
    tip = document.createElement('div');
    tip.className = 'tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.id = 'paw-tooltip';
    document.body.appendChild(tip);
    return tip;
  }
  function showTip(target) {
    ensureTip();
    clearTimeout(tipTimer);
    const instant = tip.classList.contains('is-open') || Date.now() - lastTipClose < 400;
    tipFor = target;
    const run = () => {
      if (tipFor !== target || !target.isConnected) return;
      tip.textContent = target.dataset.tip;
      tip.classList.toggle('is-instant', instant);
      const r = target.getBoundingClientRect();
      const w = tip.offsetWidth, h = tip.offsetHeight;
      let x = Math.round(r.left + r.width / 2 - w / 2);
      x = Math.max(8, Math.min(x, window.innerWidth - w - 8));
      let y = Math.round(r.top - h - 8), below = false;
      if (y < 8) { y = Math.round(r.bottom + 8); below = true; }
      tip.style.setProperty('--tx', x + 'px');
      tip.style.setProperty('--ty', y + 'px');
      tip.style.setProperty('--origin', `${Math.round(r.left + r.width / 2 - x)}px ${below ? 'top' : 'bottom'}`);
      target.setAttribute('aria-describedby', 'paw-tooltip');
      tip.classList.add('is-open');
    };
    if (instant) run(); else tipTimer = setTimeout(run, 450);
  }
  function hideTip() {
    clearTimeout(tipTimer);
    if (tipFor) tipFor.removeAttribute('aria-describedby');
    tipFor = null;
    if (tip && tip.classList.contains('is-open')) {
      tip.classList.remove('is-open', 'is-instant');
      lastTipClose = Date.now();
    }
  }
  Paw.hideTooltip = hideTip;
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (t && t !== tipFor) showTip(t);
    else if (!t && tipFor) hideTip();
  });
  document.addEventListener('pointerdown', hideTip, true);
  document.addEventListener('scroll', hideTip, true);
  document.addEventListener('focusin', (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (t && t.matches(':focus-visible')) showTip(t);
  });
  document.addEventListener('focusout', hideTip);

  /* ── Popover ─────────────────────────────────────────────────────────────
   * Placed under (or above) its trigger and scaled in from the trigger's
   * x position – origin-aware, 180ms ease-out in, 120ms out. */
  let openPop = null;
  Paw.popover = {
    open(trigger, pop) {
      if (openPop && openPop.pop === pop && openPop.trigger === trigger) return Paw.popover.close();
      if (openPop) Paw.popover.close(false);
      hideTip();
      pop.classList.remove('is-open');
      pop.style.visibility = 'hidden';
      pop.style.transition = 'none';
      pop.style.left = '0px'; pop.style.top = '0px';
      const r = trigger.getBoundingClientRect();
      const w = pop.offsetWidth, h = pop.offsetHeight;
      let x = Math.round(r.left);
      x = Math.max(12, Math.min(x, window.innerWidth - w - 12));
      let y = Math.round(r.bottom + 6), above = false;
      if (y + h > window.innerHeight - 12 && r.top - h - 6 > 12) { y = Math.round(r.top - h - 6); above = true; }
      pop.style.left = x + 'px';
      pop.style.top = y + 'px';
      pop.style.setProperty('--origin', `${Math.round(Math.min(Math.max(r.left + r.width / 2 - x, 12), w - 12))}px ${above ? 'bottom' : 'top'}`);
      void pop.offsetWidth;
      pop.style.transition = '';
      pop.style.visibility = '';
      pop.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      openPop = { trigger, pop };
      if (!pop.hasAttribute('tabindex')) pop.tabIndex = -1;
      pop.focus({ preventScroll: true });
    },
    close(returnFocus = true) {
      if (!openPop) return;
      const { trigger, pop } = openPop;
      pop.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
      if (returnFocus && pop.contains(document.activeElement)) trigger.focus({ preventScroll: true });
      openPop = null;
    },
    get current() { return openPop; },
  };
  document.addEventListener('pointerdown', (e) => {
    if (!openPop) return;
    if (openPop.pop.contains(e.target) || openPop.trigger.contains(e.target)) return;
    Paw.popover.close(false);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openPop) { e.preventDefault(); Paw.popover.close(); } });
  document.addEventListener('scroll', (e) => {
    if (openPop && !openPop.pop.contains(e.target)) Paw.popover.close(false);
  }, true);
  window.addEventListener('resize', () => Paw.popover.close(false));
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-popover]');
    if (!t) return;
    const pop = document.getElementById(t.dataset.popover);
    if (pop) Paw.popover.open(t, pop);
  });

  /* ── Dialog ──────────────────────────────────────────────────────────────
   * Native <dialog> for focus trapping, Esc, and inert background. Motion is
   * class-driven so exit can play before close(). */
  Paw.dialog = {
    open(dlg, opener) {
      if (dlg.open) return;
      dlg._opener = opener || document.activeElement;
      dlg.classList.remove('is-closing');
      dlg.showModal();
      requestAnimationFrame(() => requestAnimationFrame(() => dlg.classList.add('is-open')));
    },
    close(dlg) {
      if (!dlg.open || dlg.classList.contains('is-closing')) return;
      dlg.classList.add('is-closing');
      dlg.classList.remove('is-open');
      // hand any toast back to the page so it outlives the dialog
      if (toaster && dlg.contains(toaster)) document.body.appendChild(toaster);
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        dlg.classList.remove('is-closing');
        dlg.close();
        if (dlg._opener && dlg._opener.focus) dlg._opener.focus({ preventScroll: true });
      };
      dlg.addEventListener('transitionend', (e) => { if (e.target === dlg) finish(); }, { once: true });
      setTimeout(finish, 450);
    },
  };
  document.addEventListener('click', (e) => {
    const o = e.target.closest('[data-dialog-open]');
    if (o) { const d = document.getElementById(o.dataset.dialogOpen); if (d) Paw.dialog.open(d, o); return; }
    const c = e.target.closest('[data-dialog-close]');
    if (c) { const d = c.closest('dialog'); if (d) Paw.dialog.close(d); return; }
    // click on the backdrop: the event targets the <dialog> itself, outside its box
    if (e.target instanceof HTMLDialogElement && e.target.open) {
      const r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) Paw.dialog.close(e.target);
    }
  });
  document.addEventListener('cancel', (e) => {
    if (e.target instanceof HTMLDialogElement) { e.preventDefault(); Paw.dialog.close(e.target); }
  }, true);

  /* ── Toast ───────────────────────────────────────────────────────────────
   * One at a time; a new toast replaces the old. Timer pauses on hover and
   * while the tab is hidden (Sonner principle: handle edge cases invisibly). */
  let toaster, activeToast = null;
  function ensureToaster() {
    if (toaster) return toaster;
    toaster = document.createElement('section');
    toaster.className = 'toaster';
    toaster.setAttribute('aria-live', 'polite');
    toaster.setAttribute('aria-label', 'Notifications');
    document.body.appendChild(toaster);
    return toaster;
  }
  function dismissToast(t) {
    if (!t || t._gone) return;
    t._gone = true;
    clearTimeout(t._timer);
    if (t._vis) document.removeEventListener('visibilitychange', t._vis);
    t.dataset.state = 'leaving';
    const rm = () => t.remove();
    t.addEventListener('transitionend', rm, { once: true });
    setTimeout(rm, 500);
    if (activeToast === t) activeToast = null;
  }
  Paw.toast = ({ title, description = '', icon = 'check', tone = 'success', action, duration = 4500 } = {}) => {
    ensureToaster();
    if (activeToast) dismissToast(activeToast);
    const t = document.createElement('div');
    t.className = `toast toast--${tone}`;
    t.setAttribute('role', 'status');
    t.dataset.state = 'entering';
    t.innerHTML =
      `<span class="toast__icon">${Paw.icon(icon)}</span>` +
      `<div class="toast__body"><p class="toast__title">${escapeHtml(title)}</p>` +
      (description ? `<p class="toast__desc">${escapeHtml(description)}</p>` : '') + `</div>` +
      (action ? `<button class="btn btn--sm" type="button">${escapeHtml(action.label)}</button>` : '');
    if (action) t.querySelector('.btn').addEventListener('click', () => { action.onClick && action.onClick(); dismissToast(t); });
    // A modal <dialog> makes the rest of the page inert, so a toast shown
    // while one is open (Undo in the "Your visits" sheet) lives inside it.
    const host = [...document.querySelectorAll('dialog[open]:not(.is-closing)')].pop() || document.body;
    if (toaster.parentNode !== host) host.appendChild(toaster);
    toaster.appendChild(t);
    void t.offsetHeight;
    t.dataset.state = 'open';
    let remaining = duration, started = Date.now();
    const arm = () => { started = Date.now(); t._timer = setTimeout(() => dismissToast(t), remaining); };
    const pause = () => { clearTimeout(t._timer); remaining -= Date.now() - started; };
    t.addEventListener('pointerenter', pause);
    t.addEventListener('pointerleave', arm);
    t._vis = () => (document.hidden ? pause() : arm());
    document.addEventListener('visibilitychange', t._vis);
    arm();
    activeToast = t;
    return { dismiss: () => dismissToast(t) };
  };

  /* ── Boot ────────────────────────────────────────────────────────────── */
  const boot = () => {
    Paw.hydrate();
    syncThemeToggles();
    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-theme-toggle]')) Paw.setTheme(effectiveTheme() === 'dark' ? 'light' : 'dark');
    });
    syncThemeColor();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  Paw.reduceMotion = reduceMotion;
})();
