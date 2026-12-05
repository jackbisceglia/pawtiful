/* Pawtiful logo generator.
 *
 * Builds the leash-"p" mark as SVG from a flat parameter object (see presets.js).
 * Coordinates live in the same space as logo-reference.png (1149 × 1369), so the
 * "Original" preset can be overlaid on the source image for comparison.
 *
 * Model:
 *   - The loop is a tilted superellipse (exponent 2 = ellipse).
 *   - The stem is a cubic Bézier from the foot (buckle end) that joins the loop
 *     tangentially at `joinAngle`; the leash then runs clockwise around the loop
 *     and ends at `tailAngle`.
 *   - That centreline is resampled by arc length and offset by a width profile
 *     (pinch / swell / taper) to get a single filled outline.
 *   - Hardware (buckle, swivel, shank, hook) hangs off the foot along the stem axis.
 */
(function (root) {
  'use strict';

  const D2R = Math.PI / 180;
  const REF_FRAME = { w: 1149, h: 1369 };

  // ── vector helpers ────────────────────────────────────────────────────────
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const mul = (a, k) => [a[0] * k, a[1] * k];
  const len = (a) => Math.hypot(a[0], a[1]);
  const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
  const rot = (p, deg, o = [0, 0]) => {
    const r = deg * D2R, c = Math.cos(r), s = Math.sin(r);
    const x = p[0] - o[0], y = p[1] - o[1];
    return [o[0] + c * x - s * y, o[1] + s * x + c * y];
  };
  const n1 = (v) => (Math.round(v * 10) / 10).toString();
  const pt = (p) => n1(p[0]) + ',' + n1(p[1]);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / ((e1 - e0) || 1e-6), 0, 1); return t * t * (3 - 2 * t); };
  const gauss = (s, m, sd) => Math.exp(-((s - m) ** 2) / (2 * sd * sd));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  class Box {
    constructor() { this.x0 = Infinity; this.y0 = Infinity; this.x1 = -Infinity; this.y1 = -Infinity; }
    add(p, pad = 0) {
      this.x0 = Math.min(this.x0, p[0] - pad); this.y0 = Math.min(this.y0, p[1] - pad);
      this.x1 = Math.max(this.x1, p[0] + pad); this.y1 = Math.max(this.y1, p[1] + pad);
      return this;
    }
    union(b) { if (b && !b.empty) { this.add([b.x0, b.y0]); this.add([b.x1, b.y1]); } return this; }
    get empty() { return !isFinite(this.x0); }
    get w() { return this.x1 - this.x0; }
    get h() { return this.y1 - this.y0; }
    get cx() { return (this.x0 + this.x1) / 2; }
    get cy() { return (this.y0 + this.y1) / 2; }
  }

  // ── geometry ──────────────────────────────────────────────────────────────
  function loopFn(c) {
    const a = c.loopRx, b = c.loopRy, e = 2 / Math.max(0.5, c.loopSquare);
    const th = c.loopTilt * D2R, ct = Math.cos(th), st = Math.sin(th);
    const sp = (v) => Math.sign(v) * Math.pow(Math.abs(v), e);
    return (t) => {
      const lx = a * sp(Math.cos(t)), ly = b * sp(Math.sin(t));
      return [c.loopX + ct * lx - st * ly, c.loopY + st * lx + ct * ly];
    };
  }

  function bez(p0, p1, p2, p3, t) {
    const u = 1 - t;
    return [
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ];
  }

  function resample(pts, step) {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len(sub(pts[i], pts[i - 1])));
    const total = cum[cum.length - 1];
    const n = Math.max(24, Math.round(total / step));
    const out = [];
    let j = 1;
    for (let k = 0; k <= n; k++) {
      const d = (total * k) / n;
      while (j < cum.length - 1 && cum[j] < d) j++;
      const seg = cum[j] - cum[j - 1] || 1;
      const t = clamp((d - cum[j - 1]) / seg, 0, 1);
      out.push(add(pts[j - 1], mul(sub(pts[j], pts[j - 1]), t)));
    }
    return { pts: out, total };
  }

  /** Centreline of the leash: foot → stem → loop → tail. */
  function centerline(c) {
    const f = loopFn(c);
    const tj = c.joinAngle * D2R;
    let te = c.tailAngle * D2R;
    const J = f(tj);
    const eps = 1e-4;
    const T3 = norm(sub(f(tj + eps), f(tj - eps)));
    const lean = c.stemLean * D2R;
    const foot = [J[0] - Math.sin(lean) * c.stemLen, J[1] + Math.cos(lean) * c.stemLen];
    const ft = c.footTilt * D2R;
    const U0 = [Math.sin(ft), -Math.cos(ft)];
    const h = c.stemTension * c.stemLen;
    const P1 = add(foot, mul(U0, h));
    const P2 = sub(J, mul(T3, h));

    const dense = [];
    const NS = 160;
    for (let i = 0; i <= NS; i++) dense.push(bez(foot, P1, P2, J, i / NS));
    if (te > tj) {
      const NL = Math.max(60, Math.round((te - tj) * 260));
      for (let i = 1; i <= NL; i++) dense.push(f(tj + ((te - tj) * i) / NL));
    }
    const { pts, total } = resample(dense, 3);
    return { pts, total, foot, J, P1, P2, U0, f, footTilt: c.footTilt };
  }

  function widthAt(c, s) {
    const mod = 1 + c.swell * gauss(s, c.swellPos, 0.1) - c.pinch * gauss(s, c.pinchPos, 0.09);
    const taper = 1 - (1 - c.taperEnd) * smooth(c.taperStart, 1, s);
    return Math.max(1, c.thickness * mod * taper);
  }

  function capPoints(P, T, N, w, round, cutDeg) {
    const out = [];
    const K = 28;
    const cut = Math.tan(clamp(cutDeg, -70, 70) * D2R) * (w / 2);
    for (let k = 0; k <= K; k++) {
      const phi = (Math.PI * k) / K;
      const offN = (Math.cos(phi) * w) / 2;
      const offT = Math.sin(phi) * round * (w / 2) + Math.cos(phi) * cut;
      out.push(add(P, add(mul(N, offN), mul(T, offT))));
    }
    return out;
  }

  /** Filled outline of the leash as a polygon. */
  function leashOutline(c, cl) {
    const P = cl.pts, n = P.length - 1;
    const L = [], R = [], W = [], T = [], N = [];
    for (let i = 0; i <= n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)];
      const t = norm(sub(b, a));
      const nn = [-t[1], t[0]];
      const w = widthAt(c, i / n);
      T.push(t); N.push(nn); W.push(w);
      L.push(add(P[i], mul(nn, w / 2)));
      R.push(sub(P[i], mul(nn, w / 2)));
    }
    const endCap = capPoints(P[n], T[n], N[n], W[n], c.tailRound, c.tailCut);
    const startCap = capPoints(P[0], mul(T[0], -1), mul(N[0], -1), W[0], c.footRound, 0);
    const poly = [...L, ...endCap.slice(1, -1), ...R.reverse(), ...startCap.slice(1, -1)];
    const box = new Box();
    poly.forEach((p) => box.add(p));
    return { poly, box, widths: W };
  }

  function rrect(x, y, w, h, r) {
    r = clamp(r, 0, Math.min(w, h) / 2);
    return `M${n1(x + r)},${n1(y)}H${n1(x + w - r)}A${n1(r)},${n1(r)} 0 0 1 ${n1(x + w)},${n1(y + r)}` +
      `V${n1(y + h - r)}A${n1(r)},${n1(r)} 0 0 1 ${n1(x + w - r)},${n1(y + h)}H${n1(x + r)}` +
      `A${n1(r)},${n1(r)} 0 0 1 ${n1(x)},${n1(y + h - r)}V${n1(y + r)}A${n1(r)},${n1(r)} 0 0 1 ${n1(x + r)},${n1(y)}Z`;
  }

  /** Buckle + swivel + shank + hook, drawn in a local frame (y runs down the stem axis). */
  function hardware(c, cl, color) {
    const parts = [];
    const local = []; // [x, y, pad, swung]
    let y = -c.buckleOverlap;
    if (c.buckleShow) {
      const bw = c.buckleW, bh = c.buckleH, x = -bw / 2;
      let d = rrect(x, y, bw, bh, c.buckleRadius);
      if (c.buckleStyle === 'hollow') {
        const t = Math.min(c.buckleFrame, bw / 2 - 1, bh / 2 - 1);
        d += ' ' + rrect(x + t, y + t * 0.9, bw - 2 * t, bh - 1.8 * t, Math.max(0, c.buckleRadius - t * 0.6));
      }
      parts.push(`<path d="${d}" fill="${color}" fill-rule="evenodd"/>`);
      local.push([x, y, 0], [x + bw, y, 0], [x, y + bh, 0], [x + bw, y + bh, 0]);
      y += bh;
    }
    const pivot = [0, y];
    const hk = [];
    if (c.hookStyle !== 'none') {
      const t = c.hookThick, r = c.hookSize;
      let yy = y;
      if (c.swivel) {
        const top = t * 2.1, bot = t, h = t * 1.1;
        hk.push(`<path d="M${n1(-top / 2)},${n1(yy - 2)}L${n1(top / 2)},${n1(yy - 2)}L${n1(bot / 2)},${n1(yy + h)}L${n1(-bot / 2)},${n1(yy + h)}Z" fill="${color}" stroke="${color}" stroke-width="${n1(t * 0.25)}" stroke-linejoin="round"/>`);
        local.push([-top / 2, yy, 0, 1], [top / 2, yy + h, 0, 1]);
        yy += h;
      }
      const yE = yy + c.shankLen;
      const st = `fill="none" stroke="${color}" stroke-width="${n1(t)}" stroke-linecap="round"`;
      if (c.shankLen > 0) hk.push(`<path d="M0,${n1(yy - 4)}V${n1(yE)}" ${st}/>`);
      local.push([0, yy, t / 2, 1], [0, yE, t / 2, 1]);
      if (c.hookStyle === 'snap') {
        const s = c.hookSide === 'right' ? -1 : 1;
        const e = clamp(c.hookEnd, 10, 350) * D2R;
        const cx = -s * r;
        const p = (a) => [cx + s * r * Math.cos(a), yE + r * Math.sin(a)];
        const end = p(e);
        hk.push(`<path d="M0,${n1(yE)}A${n1(r)},${n1(r)} 0 ${e > Math.PI ? 1 : 0} ${s > 0 ? 1 : 0} ${pt(end)}" ${st}/>`);
        for (let k = 0; k <= 24; k++) { const q = p((e * k) / 24); local.push([q[0], q[1], t / 2, 1]); }
      } else if (c.hookStyle === 'ring') {
        const cy = yE + r;
        hk.push(`<circle cx="0" cy="${n1(cy)}" r="${n1(r)}" ${st}/>`);
        local.push([-r, cy - r, t / 2, 1], [r, cy + r, t / 2, 1]);
      } else if (c.hookStyle === 'carabiner') {
        // pill-shaped clip hanging from the shank, with a small gate gap on one side
        const s = c.hookSide === 'right' ? -1 : 1;
        const wid = r * 1.5, hgt = r * 2.5, rr = wid / 2, g = t * 1.3;
        const xr = -s * wid / 2, xl = s * wid / 2, top = yE, bot = yE + hgt, sw = s > 0 ? 0 : 1;
        const d = `M${n1(xr)},${n1(top + rr + g)}V${n1(bot - rr)}A${n1(rr)},${n1(rr)} 0 0 ${sw} ${n1(xl)},${n1(bot - rr)}` +
          `V${n1(top + rr)}A${n1(rr)},${n1(rr)} 0 0 ${sw} ${n1(xr)},${n1(top + rr)}`;
        hk.push(`<path d="${d}" ${st} stroke-linejoin="round"/>`);
        local.push([-wid / 2, top, t / 2, 1], [wid / 2, bot, t / 2, 1]);
      }
    }
    const ang = cl.footTilt;
    const foot = cl.foot;
    const svg = `<g transform="translate(${pt(foot)}) rotate(${n1(ang)})">${parts.join('')}` +
      (hk.length ? `<g transform="rotate(${n1(c.hookSwing)} ${pt(pivot)})">${hk.join('')}</g>` : '') + `</g>`;
    const box = new Box();
    for (const [x, yy, pad, swung] of local) {
      let p = [x, yy];
      if (swung) p = rot(p, c.hookSwing, pivot);
      p = add(rot(p, ang), foot);
      box.add(p, pad);
    }
    return { svg, box };
  }

  // Paw print in a unit box (≈1 tall), centred on the pad/toe cluster.
  const PAW_PAD = 'M-0.37,0.30C-0.41,0.08-0.19,-0.06,0,-0.06C0.19,-0.06,0.41,0.08,0.37,0.30C0.34,0.45,0.16,0.42,0,0.40C-0.16,0.42-0.34,0.45-0.37,0.30Z';
  const PAW_TOES = [[-0.42, -0.14, 0.115, 0.15, -22], [-0.16, -0.36, 0.12, 0.16, -8], [0.16, -0.36, 0.12, 0.16, 8], [0.42, -0.14, 0.115, 0.15, 22]];

  function paw(c, color) {
    const s = c.pawSize;
    const cx = c.loopX + c.pawX, cy = c.loopY + c.pawY;
    const r = c.loopTilt + c.pawRot;
    const toes = PAW_TOES.map(([x, y, rx, ry, a]) =>
      `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" transform="rotate(${a} ${x} ${y})"/>`).join('');
    const svg = `<g fill="${color}" transform="translate(${n1(cx)},${n1(cy)}) rotate(${n1(r)}) scale(${n1(s)})"><path d="${PAW_PAD}"/>${toes}</g>`;
    const box = new Box().add([cx, cy], s * 0.6);
    return { svg, box };
  }

  function badgeShape(c, box, color) {
    if (c.badgeShape === 'none') return null;
    const side = Math.max(box.w, box.h) * (1 + 2 * c.badgePad);
    const cx = box.cx + c.badgeDX, cy = box.cy + c.badgeDY, h = side / 2;
    let svg;
    if (c.badgeShape === 'circle') svg = `<circle cx="${n1(cx)}" cy="${n1(cy)}" r="${n1(h)}" fill="${color}"/>`;
    else if (c.badgeShape === 'rounded') svg = `<path d="${rrect(cx - h, cy - h, side, side, side * c.badgeRadius)}" fill="${color}"/>`;
    else {
      const n = 5, e = 2 / n, K = 160, pts = [];
      for (let k = 0; k < K; k++) {
        const t = (2 * Math.PI * k) / K, co = Math.cos(t), si = Math.sin(t);
        pts.push([cx + h * Math.sign(co) * Math.abs(co) ** e, cy + h * Math.sign(si) * Math.abs(si) ** e]);
      }
      svg = `<path d="M${pts.map(pt).join('L')}Z" fill="${color}"/>`;
    }
    const b = new Box().add([cx - h, cy - h]).add([cx + h, cy + h]);
    return { svg, box: b };
  }

  // ── text measurement (overridable) ────────────────────────────────────────
  let measureCanvas = null;
  function defaultMeasure(text, family, weight, size) {
    if (typeof document === 'undefined') return { left: 0, right: text.length * size * 0.55, ascent: size * 0.72, descent: size * 0.22 };
    measureCanvas = measureCanvas || document.createElement('canvas');
    const ctx = measureCanvas.getContext('2d');
    ctx.font = `${weight} ${size}px "${family}", sans-serif`;
    const m = ctx.measureText(text);
    return { left: m.actualBoundingBoxLeft, right: m.actualBoundingBoxRight, ascent: m.actualBoundingBoxAscent, descent: m.actualBoundingBoxDescent };
  }
  let measure = defaultMeasure;

  // ── assembly ──────────────────────────────────────────────────────────────
  /**
   * build(cfg, opts) → { svg, viewBox, markBox }
   * opts.mode: 'lockup' | 'mark' | 'icon' | 'reference'
   * opts.colors: partial override of { bg, mark, word, hardware, accent, badge }
   * opts.transparent: omit background rect
   * opts.guides: draw construction lines
   * opts.fontCSS: CSS text (e.g. @font-face) to embed in <style>
   * opts.refHref / opts.refOpacity: reference image for mode 'reference'
   * opts.wordPos: override cfg.wordPos
   */
  function build(cfg, opts = {}) {
    const c = cfg;
    const mode = opts.mode || 'lockup';
    const col = Object.assign({ bg: c.bg, mark: c.mark, word: c.word, hardware: c.hardware, accent: c.accent, badge: c.badge }, opts.colors || {});

    const cl = centerline(c);
    const ol = leashOutline(c, cl);
    const hw = hardware(c, cl, col.hardware);
    const pw = c.pawShow ? paw(c, col.accent) : null;

    const markBox = new Box().union(ol.box).union(hw.box);
    if (pw) markBox.union(pw.box);
    const bd = badgeShape(c, markBox, col.badge);
    const markOuter = bd ? bd.box : markBox;

    const leashD = 'M' + ol.poly.map(pt).join('L') + 'Z';
    const leashSvg = c.leashStyle === 'outline'
      ? `<path d="${leashD}" fill="none" stroke="${col.mark}" stroke-width="${n1(c.outlineWeight)}" stroke-linejoin="round"/>`
      : `<path d="${leashD}" fill="${col.mark}"/>`;
    // Hardware sits on top so the leash end tucks under the buckle's top bar.
    const markSvg = (bd ? bd.svg : '') + (pw ? pw.svg : '') + leashSvg + hw.svg;
    if (c.leashStyle === 'outline') markOuter.add([markOuter.x0, markOuter.y0], c.outlineWeight / 2).add([markOuter.x1, markOuter.y1], c.outlineWeight / 2);

    // wordmark
    let wordSvg = '', wordBox = null;
    const wordPos = opts.wordPos || c.wordPos;
    const showWord = (mode === 'lockup' || mode === 'reference') && wordPos !== 'hidden' && c.text.trim();
    if (showWord) {
      const size = c.wordSize, ls = (c.tracking / 1000) * size;
      const m = measure(c.text, c.font, c.weight, size);
      const n = [...c.text].length;
      const inkW = m.left + m.right + ls * (n - 1);
      let x, base;
      if (wordPos === 'beside') {
        x = markOuter.x1 + c.wordGap + m.left;
        base = markOuter.cy + (m.ascent - m.descent) / 2;
      } else {
        x = markOuter.cx - inkW / 2 + m.left;
        base = markOuter.y1 + c.wordGap + m.ascent;
      }
      x += c.wordDX; base += c.wordDY;
      wordBox = new Box().add([x - m.left, base - m.ascent]).add([x - m.left + inkW, base + m.descent]);
      wordSvg = `<text x="${n1(x)}" y="${n1(base)}" font-family="'${esc(c.font)}', sans-serif" font-weight="${c.weight}" font-size="${n1(size)}"` +
        (ls ? ` letter-spacing="${n1(ls)}"` : '') + ` fill="${col.word}">${esc(c.text)}</text>`;
    }

    // frame
    let vb;
    if (mode === 'reference') {
      vb = [0, 0, REF_FRAME.w, REF_FRAME.h];
    } else if (mode === 'icon') {
      const side = Math.max(markOuter.w, markOuter.h) * (1 + 2 * (bd ? 0 : c.iconPad));
      vb = [markOuter.cx - side / 2, markOuter.cy - side / 2, side, side];
    } else {
      const all = new Box().union(markOuter).union(wordBox);
      const pad = Math.max(all.w, all.h) * c.padding;
      vb = [all.x0 - pad, all.y0 - pad, all.w + 2 * pad, all.h + 2 * pad];
    }

    let guides = '';
    if (opts.guides) guides = guideSvg(c, cl, markBox, wordBox);

    const ref = mode === 'reference' && opts.refHref
      ? `<image href="${esc(opts.refHref)}" x="0" y="0" width="${REF_FRAME.w}" height="${REF_FRAME.h}" opacity="${opts.refOpacity ?? 0.5}"/>` : '';
    const refBlend = mode === 'reference' && opts.refHref;
    const bgRect = opts.transparent || (mode === 'icon' && bd) ? '' :
      `<rect x="${n1(vb[0])}" y="${n1(vb[1])}" width="${n1(vb[2])}" height="${n1(vb[3])}" fill="${col.bg}"/>`;
    const style = opts.fontCSS ? `<defs><style>${opts.fontCSS}</style></defs>` : '';
    const body = refBlend
      ? `${bgRect}${ref}<g opacity="${opts.markOpacity ?? 0.6}">${markSvg}${wordSvg}</g>`
      : `${bgRect}${markSvg}${wordSvg}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.map(n1).join(' ')}"` +
      (opts.width ? ` width="${opts.width}" height="${n1((opts.width * vb[3]) / vb[2])}"` : '') +
      ` role="img" aria-label="${esc(c.text || 'Pawtiful')} logo">${style}${body}${guides}</svg>`;
    return { svg, viewBox: vb, markBox, wordBox };
  }

  function guideSvg(c, cl, markBox, wordBox) {
    const s = 'fill="none" vector-effect="non-scaling-stroke"';
    const g = [];
    const f = cl.f, loop = [];
    for (let k = 0; k <= 200; k++) loop.push(f((2 * Math.PI * k) / 200));
    g.push(`<path d="M${loop.map(pt).join('L')}" ${s} stroke="#18a0fb" stroke-width="1.25" stroke-dasharray="5 4"/>`);
    g.push(`<path d="M${cl.pts.map(pt).join('L')}" ${s} stroke="#ff2d87" stroke-width="1.5"/>`);
    g.push(`<path d="M${pt(cl.foot)}L${pt(cl.P1)}M${pt(cl.J)}L${pt(cl.P2)}" ${s} stroke="#ff2d87" stroke-width="1" stroke-dasharray="3 3"/>`);
    const r = Math.max(markBox.w, markBox.h) / 160;
    for (const p of [cl.P1, cl.P2]) g.push(`<circle cx="${n1(p[0])}" cy="${n1(p[1])}" r="${n1(r)}" fill="#fff" stroke="#ff2d87" vector-effect="non-scaling-stroke" stroke-width="1.25"/>`);
    for (const p of [cl.foot, cl.J]) g.push(`<circle cx="${n1(p[0])}" cy="${n1(p[1])}" r="${n1(r * 1.3)}" fill="#ff2d87"/>`);
    g.push(`<circle cx="${n1(c.loopX)}" cy="${n1(c.loopY)}" r="${n1(r)}" fill="#18a0fb"/>`);
    g.push(`<rect x="${n1(markBox.x0)}" y="${n1(markBox.y0)}" width="${n1(markBox.w)}" height="${n1(markBox.h)}" ${s} stroke="#8a8a8a" stroke-width="1" stroke-dasharray="2 3"/>`);
    if (wordBox) g.push(`<rect x="${n1(wordBox.x0)}" y="${n1(wordBox.y0)}" width="${n1(wordBox.w)}" height="${n1(wordBox.h)}" ${s} stroke="#8a8a8a" stroke-width="1" stroke-dasharray="2 3"/>`);
    return `<g class="guides">${g.join('')}</g>`;
  }

  root.PawLogo = {
    build,
    REF_FRAME,
    setMeasurer(fn) { measure = fn || defaultMeasure; },
  };
})(typeof window !== 'undefined' ? window : globalThis);
