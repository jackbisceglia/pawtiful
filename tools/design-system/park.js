/* Park page prototype. In-memory only: Visits you create live until reload.
 *
 * URL params:
 *   ?park=loc_griggs|loc_larkspur|loc_hollis   which Location to show (there's
 *                                               no switcher here; a park list
 *                                               page will own navigation)
 *   ?now=17:20                                  pretend it's this time today
 *   ?data=worst                                 worst-case fixture (break-ui)
 */
(function () {
  'use strict';
  const { users, guests, locations, me } = window.PawData;
  const params = new URLSearchParams(location.search);
  const $ = (s, r = document) => r.querySelector(s);
  const esc = Paw.esc;

  const SLOT = 30;            // Event start times snap to the hour or half hour
  const DAY_START = 6 * 60;   // first start time shown: 6:00 AM
  const DAY_END = 22 * 60;    // last start time: 9:30 PM
  const ROW_H = 64;           // fixed row height – the now line maths and
                              // layout stability both depend on it
  const DAYS_AHEAD = 14;

  /* ── time helpers ─────────────────────────────────────────────────────── */
  function now() {
    const d = new Date();
    const p = params.get('now');
    if (p && /^\d{1,2}:\d{2}$/.test(p)) { const [h, m] = p.split(':').map(Number); d.setHours(h, m, 0, 0); }
    return d;
  }
  const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  const minutesOf = (d) => d.getHours() * 60 + d.getMinutes();
  const at = (day, min) => { const x = new Date(day); x.setHours(0, min, 0, 0); return x; };
  const sameDay = (a, b) => dayKey(a) === dayKey(b);
  function fmtTime(min, { short = false } = {}) {
    const h = Math.floor(min / 60), m = min % 60, h12 = ((h + 11) % 12) + 1, ap = h < 12 ? 'AM' : 'PM';
    if (short && m !== 0) return `${h12}:${String(m).padStart(2, '0')}`;
    return `${h12}:${String(m).padStart(2, '0')} ${ap}`;
  }
  const fmtClock = (d) => fmtTime(minutesOf(d)).replace(/ (AM|PM)$/, '');
  const DOW = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  const LONG_DOW = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
  const MONTH_DAY = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  function dayLabel(d) {
    const diff = Math.round((startOfDay(d) - startOfDay(now())) / 864e5);
    return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : LONG_DOW.format(d);
  }
  const plural = new Intl.PluralRules();
  const dogs = (n) => `${n.toLocaleString()} ${plural.select(n) === 'one' ? 'dog' : 'dogs'}`;
  function listNames(names, max = 2) {
    if (names.length <= max) return names.length === 2 ? `${names[0]} & ${names[1]}` : names.join('');
    return `${names.slice(0, max).join(', ')} & ${names.length - max} more`;
  }

  /* ── seeded fake schedule ─────────────────────────────────────────────── */
  function rng(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const guestsOf = (userId) => Object.values(guests).filter((g) => g.userId === userId).map((g) => g.id);
  const otherUsers = Object.keys(users).filter((u) => u !== me && guestsOf(u).length);
  const WEIGHT = { 6: 0.6, 7: 4, 8: 3.4, 9: 1.6, 10: 1, 11: 0.8, 12: 1.6, 13: 0.8, 14: 0.8, 15: 1.4, 16: 2.6, 17: 5, 18: 4.4, 19: 2.4, 20: 1, 21: 0.4 };
  let nextId = 1;
  const id = (p) => `${p}_${(nextId++).toString(36)}`;

  const store = new Map(); // `${locationId}|${dayKey}` → Event[]
  function eventsFor(loc, day) {
    const key = `${loc.id}|${dayKey(day)}`;
    if (!store.has(key)) store.set(key, generate(loc, day));
    return store.get(key);
  }
  function generate(loc, day) {
    const r = rng(loc.id + dayKey(day) + (PawData.worst ? 'w' : ''));
    const weekend = [0, 6].includes(day.getDay());
    const used = new Map();
    const events = [];
    const pick = (exclude) => {
      const pool = otherUsers.filter((u) => !exclude.has(u) && (used.get(u) || 0) < 2);
      if (!pool.length) return null;
      const u = pool[Math.floor(r() * pool.length)];
      used.set(u, (used.get(u) || 0) + 1);
      return u;
    };
    const visitFor = (u) => {
      const gs = guestsOf(u);
      return { id: id('vis'), userId: u, guestIds: gs.length > 1 && r() < 0.5 ? gs.slice(0, 1) : gs };
    };
    for (let m = DAY_START; m < DAY_END; m += SLOT) {
      const p = Math.min(0.85, (WEIGHT[Math.floor(m / 60)] || 0) * 0.17 * loc.busyness * (weekend ? 1.2 : 1));
      if (r() >= p) continue;
      const n = 1 + (r() < 0.45 ? 1 : 0) + (r() < 0.18 ? 1 : 0);
      const ev = { id: id('evt'), locationId: loc.id, startsAt: at(day, m), visits: [] };
      const inEvent = new Set();
      for (let i = 0; i < n; i++) { const u = pick(inEvent); if (!u) break; inEvent.add(u); ev.visits.push(visitFor(u)); }
      if (ev.visits.length) events.push(ev);
    }
    const ensure = (m, userIds) => {
      let ev = events.find((e) => minutesOf(e.startsAt) === m);
      if (!ev) { ev = { id: id('evt'), locationId: loc.id, startsAt: at(day, m), visits: [] }; events.push(ev); }
      userIds.forEach((u) => { if (!ev.visits.some((v) => v.userId === u)) ev.visits.push({ id: id('vis'), userId: u, guestIds: guestsOf(u) }); });
    };
    const today = sameDay(day, now());
    if (loc.id === 'loc_griggs') {
      // docs/plan.md story: Birdie is visiting Griggs Park at 5:00 PM
      ensure(17 * 60, ['u_maya']);
      if (today) {
        // a small crowd that's "there now"
        const nm = Math.floor(minutesOf(now()) / SLOT) * SLOT;
        if (nm >= DAY_START + SLOT && nm < DAY_END) { ensure(nm - SLOT, ['u_jonah', 'u_sam']); ensure(nm, ['u_priya']); }
      }
      if (PawData.worst) ensure(17 * 60, Object.keys(users).filter((u) => u.startsWith('u_x')));
    }
    return events.sort((a, b) => a.startsAt - b.startsAt);
  }
  // A few Visits of your own so the day picker shows planning across days
  function seedMine() {
    const t = startOfDay(now());
    const add = (loc, day, m, gs) => {
      const evs = eventsFor(loc, day);
      let ev = evs.find((e) => minutesOf(e.startsAt) === m);
      if (!ev) { ev = { id: id('evt'), locationId: loc.id, startsAt: at(day, m), visits: [] }; evs.push(ev); evs.sort((a, b) => a.startsAt - b.startsAt); }
      ev.visits.unshift({ id: id('vis'), userId: me, guestIds: gs });
    };
    add(locations[0], addDays(t, 1), 7 * 60 + 30, ['g_william']);
    add(locations[0], addDays(t, 3), 17 * 60 + 30, ['g_william', 'g_pepper']);
  }

  /* ── state ────────────────────────────────────────────────────────────── */
  const state = {
    loc: locations.find((l) => l.id === params.get('park')) || locations[0],
    day: startOfDay(now()),
    bringing: new Set(['g_william']),
    showEarlier: false,
  };
  const myGuests = guestsOf(me);
  const isToday = () => sameDay(state.day, now());
  const nowMin = () => minutesOf(now());
  const isPast = (m) => isToday() ? m + SLOT <= nowMin() : state.day < startOfDay(now());
  const mineIn = (ev) => ev && ev.visits.find((v) => v.userId === me);
  const guestIdsOf = (ev) => ev.visits.flatMap((v) => v.guestIds);

  /* ── avatars ──────────────────────────────────────────────────────────── */
  function avatar(gid, size = 'sm', { entering = false, z } = {}) {
    const g = guests[gid];
    const cls = `avatar avatar--${size}${g.photo === null ? ' avatar--initials' : ''}${entering ? ' is-entering' : ''}`;
    const style = z != null ? ` style="z-index:${z}"` : '';
    const body = g.photo === null ? `<span aria-hidden="true">${esc(Paw.initials(g.name))}</span>` : Paw.dogAvatar(g);
    return `<span class="${cls}"${style} title="${esc(g.name)}">${body}</span>`;
  }
  function stack(ids, { size = 'sm', entering = [] } = {}) {
    const show = ids.length > 4 ? ids.slice(0, 3) : ids;
    const extra = ids.length - show.length;
    const items = show.map((g, i) => avatar(g, size, { entering: entering.includes(g), z: show.length - i + 1 }));
    if (extra) items.push(`<span class="avatar avatar--${size} avatar--more" style="z-index:0" aria-label="${extra} more">+${extra}</span>`);
    return `<span class="avatar-stack" aria-hidden="true">${items.join('')}</span>`;
  }

  /* ── schedule rows ────────────────────────────────────────────────────── */
  const list = $('#schedule-list');

  function orderedGuests(ev) {
    const mine = mineIn(ev);
    const ids = guestIdsOf(ev);
    return mine ? [...mine.guestIds, ...ids.filter((g) => !mine.guestIds.includes(g))] : ids;
  }
  function liveNow(m) { return isToday() && m <= nowMin() && m > nowMin() - 60; }

  function whoHTML(ev, m, entering = []) {
    const ids = orderedGuests(ev);
    const names = ids.map((g) => guests[g].name);
    const meta = [dogs(ids.length)];
    if (mineIn(ev)) meta.push("you're going");
    else if (liveNow(m)) meta.push('here now');
    return `<button class="slot__who" type="button" aria-haspopup="dialog" aria-expanded="false" data-who="${m}">
      ${stack(ids, { entering })}
      <span class="slot__text"><span class="slot__names">${esc(listNames(names))}</span><span class="slot__meta">${meta.join(' · ')}</span></span>
      <span class="sr-only">, ${fmtTime(m)}. Show who's going.</span>
    </button>`;
  }
  const CHECK = '<svg class="draw" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function actionHTML(ev, m, { entering = false } = {}) {
    if (isPast(m)) return '';
    const mine = !!mineIn(ev);
    return `<button class="btn btn--sm ${mine ? 'btn--success' : 'btn--pill'}${entering ? ' is-entering is-confirming' : ''}" type="button" data-toggle="${m}" aria-pressed="${mine}">
      <span class="btn__swap"><span data-active="${!mine}">Join</span><span data-active="${mine}">${CHECK}Going</span></span>
      <span class="sr-only"> at ${fmtTime(m)}</span>
    </button>`;
  }
  function rowInner(m, ev, opts = {}) {
    const time = `<span class="slot__time">${m % 60 === 0 ? fmtTime(m).replace(':00', '') : fmtTime(m, { short: true })}</span>`;
    if (!ev) {
      if (isPast(m)) return time + '<div class="slot__main"></div>';
      return time + `<div class="slot__main"></div>
        <button class="slot__add" type="button" data-toggle="${m}">
          <span class="slot__add-label">Join at ${fmtTime(m, { short: true })}</span>
          <span class="slot__add-plus"><i data-icon="plus"></i></span>
          <span class="sr-only">Schedule a visit at ${fmtTime(m)}</span>
        </button>`;
    }
    return time + `<div class="slot__main">${whoHTML(ev, m, opts.enteringGuests || [])}</div><div class="slot__action">${actionHTML(ev, m, { entering: opts.enteringButton })}</div>`;
  }
  function rowAttrs(li, m, ev) {
    li.className = 'slot' + (m % 60 === 0 ? ' slot--hour' : '');
    li.dataset.min = m;
    li.dataset.past = String(isPast(m));
    li.dataset.mine = String(!!mineIn(ev));
  }

  /* Today opens one half-hour slot above now (docs/plan.md asks for a little
   * context above the current time),
   * so the page lands on the calendar without scrolling anything. Earlier
   * times are one tap away; later times are a normal page scroll. */
  function firstShown() {
    if (!isToday() || state.showEarlier) return DAY_START;
    const n = Math.floor(nowMin() / SLOT) * SLOT - SLOT;
    return Math.min(Math.max(DAY_START, n), DAY_END - 4 * SLOT);
  }

  function renderSchedule() {
    Paw.popover.close(false);
    const evs = eventsFor(state.loc, state.day);
    const byMin = new Map(evs.map((e) => [minutesOf(e.startsAt), e]));
    const from = firstShown();
    const frag = document.createDocumentFragment();
    if (from > DAY_START) {
      const hidden = evs.filter((e) => minutesOf(e.startsAt) < from);
      const li = document.createElement('li');
      li.className = 'schedule__earlier';
      li.innerHTML = `<button class="btn btn--ghost btn--sm" type="button" id="show-earlier"><i data-icon="chevron-down" style="transform:rotate(180deg)"></i>Earlier today<span class="muted" style="font-weight:500">· ${fmtTime(DAY_START).replace(':00', '')}–${fmtTime(from - SLOT, { short: true })}${hidden.length ? ` · ${hidden.length} ${hidden.length === 1 ? 'time' : 'times'}` : ''}</span></button>`;
      frag.appendChild(li);
    }
    for (let m = from; m < DAY_END; m += SLOT) {
      const li = document.createElement('li');
      const ev = byMin.get(m);
      rowAttrs(li, m, ev);
      li.innerHTML = rowInner(m, ev);
      frag.appendChild(li);
    }
    list.replaceChildren(frag);
    Paw.hydrate(list);
    placeNowLine();
    renderScheduleHead();
  }
  list.addEventListener('click', (e) => {
    if (!e.target.closest('#show-earlier')) return;
    // keep what you were looking at in place while rows appear above it
    const anchor = list.querySelector('.slot');
    const m = anchor.dataset.min, before = anchor.getBoundingClientRect().top;
    state.showEarlier = true;
    renderSchedule();
    const after = list.querySelector(`.slot[data-min="${m}"]`).getBoundingClientRect().top;
    window.scrollBy(0, after - before);
  });

  function updateRow(m, { joinedGuests = null } = {}) {
    const li = list.querySelector(`.slot[data-min="${m}"]`);
    if (!li) return;
    const ev = eventsFor(state.loc, state.day).find((e) => minutesOf(e.startsAt) === m);
    const btn = li.querySelector('.btn[data-toggle]');
    rowAttrs(li, m, ev);
    if (ev && btn) {
      // populated → populated: morph the existing button so its transition plays
      const mine = !!mineIn(ev);
      btn.classList.toggle('btn--success', mine);
      btn.classList.toggle('btn--pill', !mine);
      btn.classList.toggle('is-confirming', mine);
      btn.setAttribute('aria-pressed', String(mine));
      const [join, going] = btn.querySelectorAll('.btn__swap > span');
      join.dataset.active = String(!mine);
      going.dataset.active = String(mine);
      li.querySelector('.slot__main').innerHTML = whoHTML(ev, m, joinedGuests || []);
    } else {
      li.innerHTML = rowInner(m, ev, { enteringGuests: joinedGuests || [], enteringButton: !!joinedGuests });
      Paw.hydrate(li);
    }
    placeNowLine();
  }

  /* ── now line ─────────────────────────────────────────────────────────── */
  let nowLine = null, io = null;
  const jump = $('#jump-now');
  // where the sticky app bar + calendar bar end once they're stuck
  const stickyBottom = () => $('.appbar').offsetHeight + $('.calbar').offsetHeight;
  function placeNowLine() {
    const n = nowMin();
    const show = isToday() && n >= DAY_START && n < DAY_END;
    list.querySelectorAll('.slot[data-now="true"]').forEach((r) => (r.dataset.now = 'false'));
    if (!show) { nowLine && nowLine.remove(); nowLine = null; jump.hidden = true; return; }
    const slotMin = Math.floor(n / SLOT) * SLOT;
    const row = list.querySelector(`.slot[data-min="${slotMin}"]`);
    if (!row) return;
    if (!nowLine) {
      nowLine = document.createElement('div');
      nowLine.className = 'now-line';
      nowLine.setAttribute('aria-hidden', 'true');
      nowLine.innerHTML = '<span class="now-line__label"></span>';
    }
    if (nowLine.parentNode !== row) { row.appendChild(nowLine); observeNow(); }
    row.dataset.now = 'true';
    nowLine.style.top = `${((n - slotMin) / SLOT) * 100}%`;
    nowLine.firstChild.textContent = fmtClock(now());
  }
  // the sticky bars cover the top of the viewport, so "visible" starts below them
  function observeNow() {
    if (io) io.disconnect();
    if (!nowLine || !nowLine.isConnected) return;
    io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { jump.hidden = true; return; }
      jump.dataset.dir = e.boundingClientRect.top < stickyBottom() ? 'up' : 'down';
      jump.hidden = false;
    }, { rootMargin: `-${Math.round(stickyBottom())}px 0px -8px 0px` });
    io.observe(nowLine);
  }
  /* "Now" puts the now line in the middle of the calendar's visible area:
   * between the bottom of the sticky bars and the bottom of the screen. */
  function scrollToNow(smooth = true) {
    if (!nowLine) return;
    const H = window.innerHeight;
    const L = window.scrollY + nowLine.getBoundingClientRect().top;          // line, page coords
    const calTop = window.scrollY + $('#calendar').getBoundingClientRect().top;
    const stickAt = calTop - $('.appbar').offsetHeight;                      // scrollY where the bar sticks
    const sb = stickyBottom();
    let y = L - (sb + (H - sb) / 2);                                         // bar stuck
    if (y < stickAt) {
      // bar not stuck yet: the calendar area starts at the bar's real bottom
      const B = calTop + $('.calbar').offsetHeight;
      y = Math.min(stickAt, 2 * L - B - H);
    }
    window.scrollTo({ top: Math.max(0, y), behavior: smooth && !Paw.reduceMotion() ? 'smooth' : 'auto' });
  }
  function scrollToMinute(m, smooth = true) {
    const row = list.querySelector(`.slot[data-min="${m}"]`);
    if (!row) return;
    const top = window.scrollY + row.getBoundingClientRect().top - stickyBottom() - ROW_H;
    window.scrollTo({ top: Math.max(0, top), behavior: smooth && !Paw.reduceMotion() ? 'smooth' : 'auto' });
  }
  jump.addEventListener('click', () => scrollToNow());

  // keep the line honest; re-render when it crosses into a new slot
  let lastSlot = Math.floor(nowMin() / SLOT);
  setInterval(() => {
    const s = Math.floor(nowMin() / SLOT);
    if (s !== lastSlot && isToday()) { lastSlot = s; renderSchedule(); renderSummary(); }
    else placeNowLine();
  }, 20000);

  /* ── joining & leaving (creating / canceling a Visit) ─────────────────── */
  function toggleVisit(m, opts = {}) {
    const evs = eventsFor(state.loc, state.day);
    let ev = evs.find((e) => minutesOf(e.startsAt) === m);
    const mine = mineIn(ev);
    const when = `${dayLabel(state.day)} at ${fmtTime(m)}`;
    if (mine) {
      ev.visits = ev.visits.filter((v) => v !== mine);
      // implicit Events disappear with their last Visit
      if (!ev.visits.length) evs.splice(evs.indexOf(ev), 1);
      updateRow(m);
      afterChange();
      if (!opts.silent) Paw.toast({
        title: 'Visit canceled', description: `${state.loc.title} · ${when}`, icon: 'x', tone: 'neutral',
        action: { label: 'Undo', onClick: () => toggleVisit(m, { silent: true, guestIds: mine.guestIds }) },
      });
      return;
    }
    const guestIds = opts.guestIds || [...state.bringing];
    if (!ev) { ev = { id: id('evt'), locationId: state.loc.id, startsAt: at(state.day, m), visits: [] }; evs.push(ev); evs.sort((a, b) => a.startsAt - b.startsAt); }
    ev.visits.unshift({ id: id('vis'), userId: me, guestIds });
    updateRow(m, { joinedGuests: guestIds });
    afterChange();
    if (!opts.silent) Paw.toast({
      title: "You're going!", description: `${listNames(guestIds.map((g) => guests[g].name))} · ${when}`, icon: 'check',
      action: { label: 'Undo', onClick: () => toggleVisit(m, { silent: true }) },
    });
  }
  function afterChange() { renderMine(); renderDays(); renderSummary(); renderScheduleHead(); renderBringingButton(); }

  list.addEventListener('click', (e) => {
    const t = e.target.closest('[data-toggle]');
    if (t) { toggleVisit(Number(t.dataset.toggle)); return; }
    const w = e.target.closest('[data-who]');
    if (w) openWho(w, Number(w.dataset.who));
  });

  /* ── who's going popover ──────────────────────────────────────────────── */
  const pop = $('#who-popover');
  function openWho(trigger, m) {
    const ev = eventsFor(state.loc, state.day).find((e) => minutesOf(e.startsAt) === m);
    if (!ev) return;
    const ids = orderedGuests(ev);
    pop.innerHTML =
      `<div class="popover__header"><p class="popover__title">${fmtTime(m)} · ${esc(dayLabel(state.day))}</p>` +
      `<p class="popover__sub">${dogs(ids.length)} ${isPast(m) ? 'went' : liveNow(m) ? 'here now' : 'going'}</p></div>` +
      `<ul class="popover__list">` +
      ids.map((g) => {
        const owner = guests[g].userId === me ? 'you' : users[guests[g].userId].displayName;
        return `<li class="popover__item">${avatar(g, 'md')}<div style="min-width:0"><div class="popover__item-name">${esc(guests[g].name)}</div>` +
          `<div class="popover__item-sub">with ${esc(owner)}</div></div>${guests[g].userId === me ? '<span class="badge badge--brand">You</span>' : ''}</li>`;
      }).join('') + `</ul>`;
    Paw.popover.open(trigger, pop);
  }

  /* ── banner + facts + about ───────────────────────────────────────────── */
  function renderHeader() {
    const l = state.loc;
    document.title = `${l.title} · Pawtiful`;
    $('#banner-art').innerHTML = heroSVG(l.heroSeed);
    $('#park-title').textContent = l.title;
    $('#park-area').textContent = `Brookline, MA ${l.postalCode}`;
    $('#park-directions').href = `https://www.google.com/maps/dir/?api=1&destination=${l.latitude},${l.longitude}`;
    $('#about-dialog-title').textContent = l.title;
    $('#about-address').textContent = l.address;
    $('#about-blurb').textContent = l.blurb;
    $('#about-highlights').innerHTML = l.highlights.map((h) =>
      `<li class="highlight"><span class="highlight__icon"><i data-icon="${h.icon}"></i></span><div><p class="highlight__title">${esc(h.title)}</p><p class="highlight__desc">${esc(h.desc)}</p></div></li>`).join('');
    Paw.hydrate(document);
  }

  function renderSummary() {
    const t = startOfDay(now());
    const evs = eventsFor(state.loc, t);
    const all = new Set(evs.flatMap(guestIdsOf));
    const n = nowMin();
    const here = new Set(evs.filter((e) => { const m = minutesOf(e.startsAt); return m <= n && m > n - 60; }).flatMap(guestIdsOf));
    $('#sum-today').textContent = `${dogs(all.size)} today`;
    const nowEl = $('#sum-now');
    if (here.size) { nowEl.innerHTML = `<span class="badge__dot badge__dot--live"></span>${here.size.toLocaleString()} there now`; nowEl.classList.remove('is-quiet'); }
    else { nowEl.textContent = 'Quiet right now'; nowEl.classList.add('is-quiet'); }
  }

  /* ── day picker: four styles to compare (prototype option) ─────────────
   *   week    – Google Calendar-style 7-column week (rolling from today),
 *             arrows / swipe, busyness bars
   *   cards   – scrolling cards with how busy each day is
   *   compact – one line (‹ Today ▾ ›); the date opens a small calendar
   *   strip   – the original scrolling strip of dates */
  const DAY_STYLES = [
    { id: 'week', label: 'Week' },
    { id: 'cards', label: 'Cards' },
    { id: 'compact', label: 'Compact month' },
    { id: 'strip', label: 'Strip' },
  ];
  const STYLE_KEY = 'pawtiful-day-style';
  const readStyle = () => { try { return localStorage.getItem(STYLE_KEY); } catch { return null; } };
  state.dayStyle = [params.get('days'), readStyle()].find((v) => DAY_STYLES.some((s) => s.id === v)) || 'week';

  const days = $('#days');
  const calbar = $('.calbar');
  const nav = $('#day-nav');
  const todayStart = () => startOfDay(now());
  const indexOf = (d) => Math.round((startOfDay(d) - todayStart()) / 864e5);
  const inRange = (i) => i >= 0 && i < DAYS_AHEAD;
  const MONTH_YEAR = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
  const DOW_LETTER = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' });
  function dayInfo(d) {
    const i = indexOf(d);
    const ok = inRange(i);
    const evs = ok ? eventsFor(state.loc, d) : [];
    return { d, i, ok, today: i === 0, sel: sameDay(d, state.day), has: evs.some(mineIn), count: new Set(evs.flatMap(guestIdsOf)).size };
  }
  const label = (x) => `${MONTH_DAY.format(x.d)}${x.today ? ', today' : ''}${x.has ? ', you have a visit' : ''}${x.ok ? `, ${dogs(x.count)}` : ', not open for planning yet'}`;
  function rangeMax() {
    let m = 1;
    for (let i = 0; i < DAYS_AHEAD; i++) m = Math.max(m, dayInfo(addDays(todayStart(), i)).count);
    return m;
  }
  const weekStart = (d) => addDays(startOfDay(d), -d.getDay());
  function monthCell(x, max, cls) {
    if (!x.ok) return `<span class="${cls}" data-off="true" aria-hidden="true"><span class="${cls}-num">${x.d.getDate()}</span></span>`;
    return `<button class="${cls}" type="button" data-day="${x.i}" aria-pressed="${x.sel}" data-today="${x.today}" data-has-visit="${x.has}" aria-label="${esc(label(x))}" style="--busy:${(x.count / max).toFixed(2)}">
      <span class="${cls}-num">${x.d.getDate()}</span><span class="${cls}-heat"></span></button>`;
  }

  function renderDays() {
    const t = todayStart();
    const style = state.dayStyle;
    calbar.dataset.style = style;
    nav.innerHTML = '';
    if (style === 'strip') {
      days.className = 'day-picker';
      days.innerHTML = Array.from({ length: DAYS_AHEAD }, (_, i) => {
        const x = dayInfo(addDays(t, i));
        return `<button class="day" type="button" data-day="${i}" aria-pressed="${x.sel}" data-today="${x.today}" data-has-visit="${x.has}" aria-label="${esc(label(x))}">
          <span class="day__dow">${esc(DOW.format(x.d))}</span><span class="day__num">${x.d.getDate()}</span><span class="day__mark"></span></button>`;
      }).join('');
    } else if (style === 'cards') {
      const max = rangeMax();
      days.className = 'daycards';
      days.innerHTML = Array.from({ length: DAYS_AHEAD }, (_, i) => {
        const x = dayInfo(addDays(t, i));
        const name = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : LONG_DOW.format(x.d);
        return `<button class="daycard" type="button" data-day="${i}" aria-pressed="${x.sel}" data-today="${x.today}" aria-label="${esc(label(x))}" style="--busy:${(x.count / max).toFixed(2)}">
          <span class="daycard__top"><span class="daycard__dow">${esc(name)}</span>${x.has ? '<span class="daycard__going"><i data-icon="check"></i></span>' : ''}</span>
          <span class="daycard__date">${esc(new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(x.d))}</span>
          <span class="daycard__meter"><span></span></span>
          <span class="daycard__meta">${dogs(x.count)}</span></button>`;
      }).join('');
    } else if (style === 'week') {
      const max = rangeMax();
      // rolling weeks from today, so no cell is ever a day you can't plan
      const ws = addDays(todayStart(), 7 * Math.floor(indexOf(state.day) / 7));
      const cells = Array.from({ length: 7 }, (_, k) => dayInfo(addDays(ws, k)));
      const canPrev = inRange(indexOf(addDays(ws, -1)));
      const canNext = inRange(indexOf(addDays(ws, 7)));
      days.className = 'wk';
      days.innerHTML = `<div class="wk__head"><button class="wk__month" type="button" data-calpop aria-haspopup="dialog" aria-expanded="false">${esc(MONTH_YEAR.format(addDays(ws, 3)))}<i data-icon="chevron-down"></i></button><span class="wk__spacer"></span>
          <button class="btn btn--ghost btn--icon btn--sm" type="button" data-week="-1" aria-label="Previous week" ${canPrev ? '' : 'disabled'}><i data-icon="chevron-left"></i></button>
          <button class="btn btn--ghost btn--icon btn--sm" type="button" data-week="1" aria-label="Next week" ${canNext ? '' : 'disabled'}><i data-icon="chevron-right"></i></button></div>
        <div class="wk__grid">${cells.map((x) => `<div class="wk__col"><span class="wk__dow" aria-hidden="true">${esc(DOW_LETTER.format(x.d))}</span>${monthCell(x, max, 'wk__day')}</div>`).join('')}</div>`;
    } else {
      // compact: the title row becomes ‹ date ▾ ›; tapping the date opens a small calendar
      const i = indexOf(state.day);
      nav.innerHTML = `<button class="btn btn--ghost btn--icon btn--sm" type="button" data-step="-1" aria-label="Previous day" ${i > 0 ? '' : 'disabled'}><i data-icon="chevron-left"></i></button>
        <button class="cmp__title" type="button" data-calpop aria-haspopup="dialog" aria-expanded="false">
          <span class="cmp__label">${esc(dayLabel(state.day))}</span><span class="cmp__date">${esc(MONTH_DAY.format(state.day))}</span><i data-icon="chevron-down"></i></button>
        <button class="btn btn--ghost btn--icon btn--sm" type="button" data-step="1" aria-label="Next day" ${i < DAYS_AHEAD - 1 ? '' : 'disabled'}><i data-icon="chevron-right"></i></button>`;
      days.className = 'cmp';
      days.innerHTML = '';
    }
    Paw.hydrate(calbar);
    const sel = days.querySelector('[aria-pressed="true"]');
    if (sel && (style === 'strip' || style === 'cards')) sel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function setDayStyle(s) {
    state.dayStyle = s;
      try { localStorage.setItem(STYLE_KEY, s); } catch { /* storage unavailable */ }
    document.querySelectorAll('[data-day-style]').forEach((el) => { el.value = s; });
    renderDays();
    renderScheduleHead();
    observeNow();
  }
  function selectDay(d) {
    state.day = d;
    state.showEarlier = false;
      renderDays();
    renderSchedule();
    observeNow();
    // if you've scrolled into the calendar, start the new day at its top
    const cal = $('#calendar');
    const calTop = window.scrollY + cal.getBoundingClientRect().top - $('.appbar').offsetHeight;
    if (window.scrollY > calTop) window.scrollTo({ top: calTop });
  }
  calbar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-day]');
    if (b) {
      const d = addDays(todayStart(), Number(b.dataset.day));
      if (!sameDay(d, state.day)) selectDay(d);
      return;
    }
    const w = e.target.closest('[data-week]');
    if (w) {
      // land on the same weekday, clamped to the planning window
      const i = Math.min(DAYS_AHEAD - 1, Math.max(0, indexOf(state.day) + 7 * Number(w.dataset.week)));
      selectDay(addDays(todayStart(), i));
      return;
    }
    const st = e.target.closest('[data-step]');
    if (st) { selectDay(addDays(state.day, Number(st.dataset.step))); return; }
    const cp = e.target.closest('[data-calpop]');
    if (cp) openCalPop(cp);
  });

  /* ── small calendar popover: a traditional month grid. Your visits get a
   * dot, today gets a highlight, the selected day is filled. ───────────── */
  const calPop = $('#cal-pop');
  let calMonth = null;
  function renderCalPop() {
    const first = calMonth;
    const t = todayStart();
    const last = addDays(t, DAYS_AHEAD - 1);
    const canPrev = first > new Date(t.getFullYear(), t.getMonth(), 1);
    const canNext = new Date(first.getFullYear(), first.getMonth() + 1, 1) <= last;
    const lead = first.getDay();
    const n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const head = Array.from({ length: 7 }, (_, k) => `<span class="calpop__dow" aria-hidden="true">${esc(DOW_LETTER.format(addDays(weekStart(first), k)))}</span>`).join('');
    const cells = Array.from({ length: n }, (_, k) => {
      const x = dayInfo(new Date(first.getFullYear(), first.getMonth(), k + 1));
      if (!x.ok) return `<span class="calpop__day" data-off="true" data-today="${x.today}">${k + 1}</span>`;
      return `<button class="calpop__day" type="button" data-pick="${x.i}" aria-pressed="${x.sel}" data-today="${x.today}" data-has-visit="${x.has}" aria-label="${esc(label(x))}">${k + 1}</button>`;
    }).join('');
    calPop.innerHTML = `<div class="calpop__head">
        <p class="calpop__title">${esc(MONTH_YEAR.format(first))}</p>
        <button class="btn btn--ghost btn--icon btn--sm" type="button" data-month="-1" aria-label="Previous month" ${canPrev ? '' : 'disabled'}><i data-icon="chevron-left"></i></button>
        <button class="btn btn--ghost btn--icon btn--sm" type="button" data-month="1" aria-label="Next month" ${canNext ? '' : 'disabled'}><i data-icon="chevron-right"></i></button>
      </div>
      <div class="calpop__grid">${head}${'<span></span>'.repeat(lead)}${cells}</div>
      <p class="calpop__key"><span class="calpop__key-dot"></span>Your dogs are going</p>`;
    Paw.hydrate(calPop);
  }
  function openCalPop(trigger) {
    calMonth = new Date(state.day.getFullYear(), state.day.getMonth(), 1);
    renderCalPop();
    Paw.popover.open(trigger, calPop);
  }
  calPop.addEventListener('click', (e) => {
    const m = e.target.closest('[data-month]');
    if (m) { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + Number(m.dataset.month), 1); renderCalPop(); return; }
    const d = e.target.closest('[data-pick]');
    if (!d) return;
    Paw.popover.close(false);
    const day = addDays(todayStart(), Number(d.dataset.pick));
    if (!sameDay(day, state.day)) selectDay(day);
  });

  // swipe the week grid / compact title to change week / day (touch)
  let sx = null;
  calbar.addEventListener('touchstart', (e) => { sx = e.target.closest('.wk__grid, #day-nav') ? e.touches[0].clientX : null; }, { passive: true });
  calbar.addEventListener('touchend', (e) => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx; sx = null;
    if (Math.abs(dx) < 50) return;
    const dir = dx < 0 ? 1 : -1;
    const step = state.dayStyle === 'week' ? 7 : 1;
    const i = Math.min(DAYS_AHEAD - 1, Math.max(0, indexOf(state.day) + dir * step));
    if (i !== indexOf(state.day)) selectDay(addDays(todayStart(), i));
  });
  document.querySelectorAll('[data-day-style]').forEach((sel) => {
    sel.innerHTML = DAY_STYLES.map((s) => `<option value="${s.id}">${s.label}</option>`).join('');
    sel.value = state.dayStyle;
    sel.addEventListener('change', () => setDayStyle(sel.value));
  });

  // on another day, "Today" brings you back (to now). On today the floating
  // Now button at the bottom does the job, so the top one hides.
  $('#today-btn').addEventListener('click', () => {
    selectDay(todayStart());
    requestAnimationFrame(() => scrollToNow());
  });
  function renderScheduleHead() {
    $('#schedule-title').textContent = dayLabel(state.day);
    $('#schedule-date').textContent = MONTH_DAY.format(state.day);
    $('#today-btn').hidden = isToday();
  }

  /* ── bringing + your visits (in a sheet) ──────────────────────────────── */
  const bringing = $('#bringing');
  bringing.innerHTML = myGuests.map((g) =>
    `<button class="chip" type="button" data-guest="${g}" aria-pressed="${state.bringing.has(g)}">${avatar(g, 'sm')}<span>${esc(guests[g].name)}</span><span class="chip__check"><i data-icon="check"></i></span></button>`).join('');
  bringing.addEventListener('click', (e) => {
    const c = e.target.closest('.chip');
    if (!c) return;
    const g = c.dataset.guest;
    const hint = $('#bringing-hint');
    if (state.bringing.has(g) && state.bringing.size === 1) {
      hint.textContent = 'A visit needs at least one dog.';
      return;
    }
    state.bringing.has(g) ? state.bringing.delete(g) : state.bringing.add(g);
    c.setAttribute('aria-pressed', String(state.bringing.has(g)));
    hint.textContent = '';
    renderBringingButton();
  });
  function upcoming() {
    const t = startOfDay(now());
    const items = [];
    for (let i = 0; i < DAYS_AHEAD; i++) {
      const d = addDays(t, i);
      eventsFor(state.loc, d).forEach((ev) => {
        const v = mineIn(ev);
        const m = minutesOf(ev.startsAt);
        if (v && !(i === 0 && m + SLOT <= nowMin())) items.push({ d, i, m, v });
      });
    }
    return items;
  }
  function renderBringingButton() {
    const ids = [...state.bringing];
    const n = upcoming().length;
    $('#bringing-btn').innerHTML =
      `${stack(ids, { size: 'xs' })}<span class="calbar__who">${esc(listNames(ids.map((g) => guests[g].name), 1))}</span>` +
      (n ? `<span class="badge badge--solid tabular" aria-label="${n} upcoming visits">${n}</span>` : '') +
      `<i data-icon="chevron-down"></i>`;
    Paw.hydrate($('#bringing-btn'));
  }
  function renderMine() {
    const items = upcoming();
    $('#mine-count').textContent = items.length ? `${items.length} upcoming` : '';
    const ul = $('#mine-list');
    if (!items.length) { ul.innerHTML = `<li><p class="mine__empty">No visits planned yet. Tap a time on the calendar to join.</p></li>`; return; }
    ul.innerHTML = items.map(({ d, i, m, v }) =>
      `<li class="mine__item">
        <button class="mine__jump" type="button" data-jump="${i}|${m}">
          ${stack(v.guestIds, { size: 'xs' })}
          <span class="mine__when">${esc(dayLabel(d))} · ${fmtTime(m)}</span>
          <span class="mine__who">${esc(listNames(v.guestIds.map((g) => guests[g].name)))}</span>
        </button>
        <button class="btn btn--ghost btn--icon btn--sm" type="button" data-cancel="${i}|${m}" data-tip="Cancel visit" aria-label="Cancel visit ${esc(dayLabel(d))} at ${fmtTime(m)}"><i data-icon="x"></i></button>
      </li>`).join('');
    Paw.hydrate(ul);
  }
  $('#mine-list').addEventListener('click', (e) => {
    const j = e.target.closest('[data-jump]');
    const c = e.target.closest('[data-cancel]');
    const ref = (j || c)?.dataset[(j ? 'jump' : 'cancel')];
    if (!ref) return;
    const [i, m] = ref.split('|').map(Number);
    const d = addDays(startOfDay(now()), i);
    if (c) {
      if (!sameDay(d, state.day)) { state.day = d; state.showEarlier = false; renderDays(); renderSchedule(); }
      toggleVisit(m);
      return;
    }
    Paw.dialog.close($('#visits-dialog'));
    if (!sameDay(d, state.day)) selectDay(d);
    if (m < firstShown()) { state.showEarlier = true; renderSchedule(); }
    setTimeout(() => {
      scrollToMinute(m);
      const li = list.querySelector(`.slot[data-min="${m}"]`);
      if (li) { li.classList.remove('is-flash'); void li.offsetWidth; li.classList.add('is-flash'); setTimeout(() => li.classList.remove('is-flash'), 1000); }
    }, 200);
  });

  /* ── hero illustration (placeholder for a real park photo) ───────────── */
  function heroSVG(seed) {
    const r = rng('hero' + seed);
    const sx = 520 + r() * 180, sy = 78 + r() * 40;
    const h1 = 250 + r() * 30, h2 = 230 + r() * 30;
    const stars = Array.from({ length: 22 }, () => `<circle cx="${(r() * 800).toFixed(0)}" cy="${(r() * 200).toFixed(0)}" r="${(0.8 + r() * 1.2).toFixed(1)}" fill="#F3E6CC"/>`).join('');
    const trees = Array.from({ length: 6 + Math.floor(r() * 3) }, (_, i) => {
      const x = 40 + i * 120 + r() * 70, base = 300 + r() * 25, s = 0.75 + r() * 0.6;
      const fill = r() < 0.5 ? 'var(--hero-tree)' : 'var(--hero-tree-2)';
      return `<g transform="translate(${x.toFixed(0)} ${base.toFixed(0)}) scale(${s.toFixed(2)})">
        <rect x="-4" y="-26" width="8" height="30" rx="3" fill="var(--hero-trunk)"/>
        <circle cx="0" cy="-52" r="30" fill="${fill}"/><circle cx="-20" cy="-36" r="20" fill="${fill}"/><circle cx="21" cy="-38" r="22" fill="${fill}"/></g>`;
    }).join('');
    const posts = Array.from({ length: 17 }, (_, i) => `<rect x="${i * 50 - 4}" y="${352 - 22}" width="6" height="30" rx="2" fill="var(--hero-fence)"/>`).join('');
    return `<svg viewBox="0 0 800 450" width="800" height="450" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Illustration of ${esc(state.loc.title)}">
      <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--hero-sky-top)"/><stop offset="1" stop-color="var(--hero-sky-bottom)"/></linearGradient></defs>
      <rect width="800" height="450" fill="url(#sky)"/>
      <g style="opacity:var(--hero-stars)">${stars}</g>
      <circle cx="${sx.toFixed(0)}" cy="${sy.toFixed(0)}" r="38" fill="var(--hero-sun)"/>
      <ellipse cx="${(sx - 210).toFixed(0)}" cy="${(sy + 20).toFixed(0)}" rx="70" ry="14" fill="var(--hero-cloud)"/>
      <ellipse cx="${(sx - 160).toFixed(0)}" cy="${(sy + 8).toFixed(0)}" rx="40" ry="14" fill="var(--hero-cloud)"/>
      <path d="M0 ${h1.toFixed(0)} C 160 ${(h1 - 60).toFixed(0)} 300 ${(h1 - 10).toFixed(0)} 430 ${(h2 + 5).toFixed(0)} S 700 ${(h2 - 40).toFixed(0)} 800 ${(h2 + 10).toFixed(0)} V450 H0Z" fill="var(--hero-hill-far)"/>
      <path d="M0 305 C 200 260 360 300 520 290 S 720 270 800 285 V450 H0Z" fill="var(--hero-hill-mid)"/>
      ${trees}
      <path d="M0 340 C 220 318 520 330 800 318 V450 H0Z" fill="var(--hero-grass)"/>
      <g>${posts}<rect x="-10" y="334" width="820" height="5" rx="2" fill="var(--hero-fence)"/><rect x="-10" y="346" width="820" height="5" rx="2" fill="var(--hero-fence)"/></g>
      <path d="M0 372 C 240 356 560 372 800 360 V450 H0Z" fill="var(--hero-grass-near)"/>
      <path d="M352 450 C 380 420 420 400 470 386 C 520 374 560 372 600 368 L 616 372 C 560 380 520 392 498 408 C 470 428 456 440 450 450Z" fill="var(--hero-path)"/>
      <circle cx="${(250 + r() * 120).toFixed(0)}" cy="402" r="9" fill="var(--hero-ball)"/>
    </svg>`;
  }

  /* ── boot ─────────────────────────────────────────────────────────────── */
  function renderAll() {
    renderHeader();
    renderSummary();
    renderDays();
    renderMine();
    renderBringingButton();
    renderSchedule();
  }
  $('#me-avatar').innerHTML = Paw.dogAvatar(guests.g_william);
  $('#me-avatar').dataset.tip = `Signed in as ${users[me].displayName}`;
  seedMine();
  renderAll();
})();
