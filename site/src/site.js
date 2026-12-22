/* =========================================================================
   FLY portfolio: the site layer.
   boot  -> mission cards are dealt around a radar card while the world builds
   intro -> the radar card flips into a window, the islands rise on an overhead
            chart, then the camera dives into the live 3D hero
   tour  -> each snap section is a waypoint island; scroll flies the jet there
   play  -> the hangar and the game take the whole screen
   ========================================================================= */
window.SITE = { mode: 'boot', ejecting: false, onHangar: null, onSound: null };
const html = document.documentElement, body = document.body;
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const easeIO = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const smooth = t => t * t * (3 - 2 * t);
const backOut = t => { const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const lerpA = (a, b, t) => a + angDiff(a, b) * t;
const sections = [...document.querySelectorAll('.stop')];
const NS = sections.length, NW = NS - 1;
const NAMES = ['HOME', 'BRIEF', 'KUBIK SCAN', 'PEAKX', 'SAAR LABS', 'MISSION LOG', 'TEST RANGE', 'FLIGHT LOG', 'PILOT', 'COMMS', 'LANDING'];
let VW = innerWidth, VH = innerHeight;
const compact = () => VW <= 760 || VW / VH < 0.8;
sections.forEach((s, k) => { if (k > 0) s.dataset.side = k % 2 ? 'r' : 'l'; });
sections.forEach((s, k) => { const kk = s.querySelector('.card .kick'); if (kk) kk.insertAdjacentHTML('beforeend', `<span class="wpt">WPT ${String(k).padStart(2, '0')}/${NS - 1}</span>`); });
const startK = Math.max(0, sections.findIndex(s => '#' + s.id === location.hash));
html.classList.add('locked'); body.classList.add('athome');

/* ---------------- loader: cards dealt around the radar card ---------------- */
const LD = (() => {
  const L = $('loader'), deck = $('deck'), bc = deck.querySelector('.bc'), pcEl = $('ldpc'), sysEl = $('ldsys');
  const sweep = bc.querySelector('.sweep'), radar = bc.querySelector('.radar');
  const els = [...deck.querySelectorAll('.lc')], N = els.length;
  let again = false; try { again = sessionStorage.getItem('fly.dealt') === '1'; } catch (e) {}
  const quick = REDUCE;
  const D = again ? 420 : 560, GAP = again ? 55 : 100, SET = 160;
  let target = 0, shown = 0, fin = null, F = -1, t0 = performance.now(), lastDeal = -1e9, dealt = 0, lastPct = -1;
  let cx = 0, cy = 0, cw = 80, ch = 112, bw = 160, bh = 224, tall = false;
  let arm = 0, armV = 0, aimT = -1, aimA = 0, ein = 0, fa = 0, fk = 1, turned = false, ended = false, back = null, clipEl = null, s0 = 0.2;
  const C = els.map((el, i) => {
    const sh = document.createElement('i'); sh.className = 'ls'; deck.insertBefore(sh, el);
    return { el, sh, tilt: ((i * 7) % 9 - 4) * 1.7, t: -1, g: -1, dir: 1, landed: false, tx: 0, ty: 0, on: false, rest: false };
  });
  function ring() {
    // equal arc-length slots on an ellipse, starting at 12 o'clock and going clockwise
    const rx = VW / 2 - cw / 2 - Math.max(14, VW * 0.035), ry = VH / 2 - ch / 2 - Math.max(34, VH * 0.06);
    const pts = [], n = 360; let len = 0, prev = null; const acc = [];
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 + i / n * TAU, p = [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
      if (prev) len += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      acc.push(len); pts.push(p); prev = p;
    }
    C.forEach((c, i) => {
      const want = (i + 0.5) / N * len; let j = 1; while (j < n && acc[j] < want) j++;
      const f = (want - acc[j - 1]) / ((acc[j] - acc[j - 1]) || 1);
      c.tx = pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * f; c.ty = pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * f;
    });
    bw = tall ? Math.min(cw * 2.1, 2 * (rx - cw / 2) - 20) : Math.min(cw * 2.1, (2 * (ry - ch / 2) - 24) / 1.4);
    bw = Math.max(cw * 1.25, bw); bh = bw * 1.4;
    deck.style.setProperty('--bw', bw.toFixed(1) + 'px');
  }
  function layout() {
    VW = innerWidth; VH = innerHeight; tall = VH > VW * 0.85 || VW <= 640;
    cw = els[0].offsetWidth || 80; ch = els[0].offsetHeight || 112; cx = VW / 2; cy = VH / 2;
    ring(); front();
    C.forEach(c => { c.rest = false; });
  }
  function put(c, x, y, r, s, lift) {
    const tf = ` rotate(${r.toFixed(2)}deg) scale(${s.toFixed(4)})`;
    c.el.style.transform = `translate(${(x - cw / 2).toFixed(1)}px,${(y - ch / 2).toFixed(1)}px)` + tf;
    c.sh.style.transform = `translate(${(x - cw / 2 + lift * 4).toFixed(1)}px,${(y - ch / 2 + 4 + lift * 12).toFixed(1)}px)` + tf;
    c.sh.style.opacity = (0.85 - 0.5 * lift).toFixed(3);
    if (!c.on) { c.on = true; c.el.style.visibility = c.sh.style.visibility = 'visible'; }
  }
  function card(c, now) {
    if (c.g >= 0 && now >= c.g) { // gather back into the deck
      const e = Math.min(1, (now - c.g) / 320), k = easeIO(e);
      put(c, c.tx + (cx - c.tx) * k, c.ty + (cy - c.ty) * k, c.tilt * (1 - k), 1 - 0.06 * k, 0.4 * Math.sin(Math.PI * e)); c.rest = false; return;
    }
    const t = now - c.t;
    if (t < D && !quick) { // fly out along a curve, spinning down to its tilt
      const e = t / D, k = 1 - Math.pow(1 - e, 3), dx = c.tx - cx, dy = c.ty - cy, sw = 0.22 * c.dir;
      const mx = cx + dx * 0.5 - dy * sw, my = cy + dy * 0.5 + dx * sw, a = (1 - k) * (1 - k), b = 2 * (1 - k) * k, d = k * k;
      const lift = Math.sin(Math.PI * Math.min(1, e * 1.08));
      put(c, a * cx + b * mx + d * c.tx, a * cy + b * my + d * c.ty, c.tilt - 165 * (1 - k) * c.dir, 0.88 + 0.12 * k + 0.12 * lift, lift); c.rest = false; return;
    }
    if (!c.landed) { c.landed = true; aimA = Math.atan2(c.tx - cx, -(c.ty - cy)) * 180 / Math.PI; aimT = now; blip(c); }
    const st = (t - D) / SET;
    if (st < 1 && !quick) { put(c, c.tx, c.ty, c.tilt, 1 - 0.035 * Math.sin(Math.PI * st), 0); c.rest = false; return; }
    if (!c.rest) { put(c, c.tx, c.ty, c.tilt, 1, 0); c.rest = true; }
  }
  function blip(c) {
    const a = Math.atan2(c.ty - cy, c.tx - cx), r = 24 + (c.el.dataset.k % 3) * 7;
    const b = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    b.setAttribute('class', 'blip'); b.setAttribute('r', '2.4');
    b.setAttribute('cx', (Math.cos(a) * r).toFixed(1)); b.setAttribute('cy', (Math.sin(a) * r).toFixed(1));
    radar.appendChild(b);
  }
  function front() { bc.style.transform = `translate(${(cx - bw / 2).toFixed(1)}px,${(cy - bh / 2).toFixed(1)}px) perspective(1400px) rotateY(${fa.toFixed(2)}deg) scale(${fk.toFixed(4)})`; }
  // the back of the radar card grows into a window onto the world
  function grow(a, k, e) {
    const w0 = bw * k, h0 = bh * k, ww = w0 + (VW - w0) * e, wh = h0 + (VH - h0) * e, wx = (cx - w0 / 2) * (1 - e), wy = (cy - h0 / 2) * (1 - e);
    back.style.width = ww.toFixed(1) + 'px'; back.style.height = wh.toFixed(1) + 'px';
    back.style.transform = `translate(${wx.toFixed(1)}px,${wy.toFixed(1)}px) perspective(1400px) rotateY(${a.toFixed(2)}deg)`;
    back.style.opacity = e > 0.75 ? ((1 - e) / 0.25).toFixed(3) : '1';
    const s = s0 * k + (1 - s0 * k) * e, ox = wx + ww / 2, oy = wy + wh / 2, bd = 6 * (1 - e);
    const l0 = ox + (wx + bd - ox) / s, l1 = ox + (wx + ww - bd - ox) / s, t0 = oy + (wy + bd - oy) / s, t1 = oy + (wy + wh - bd - oy) / s;
    const clip = `inset(${Math.max(0, t0).toFixed(1)}px ${Math.max(0, VW - l1).toFixed(1)}px ${Math.max(0, VH - t1).toFixed(1)}px ${Math.max(0, l0).toFixed(1)}px)`;
    for (const el of clipEl) {
      el.style.transformOrigin = `${ox.toFixed(1)}px ${oy.toFixed(1)}px`;
      el.style.transform = `perspective(1400px) rotateY(${a.toFixed(2)}deg) scale(${s.toFixed(5)})`;
      el.style.clipPath = clip;
    }
  }
  function turn() {
    turned = true; bc.style.visibility = 'hidden';
    clipEl = fin.reveal;
    back = document.createElement('div'); back.id = 'ldBack'; document.body.appendChild(back);
    for (const el of clipEl) el.style.zIndex = el.id === 'maplabels' ? '61' : '60';
    s0 = Math.min((bw - 16) / VW, (bh - 16) / VH);
    L.classList.add('see'); deck.style.visibility = 'hidden';
    try { fin.cb(); } catch (err) { console.error(err); }
  }
  function end() {
    ended = true;
    for (const el of clipEl || []) for (const k of ['transform', 'transform-origin', 'clip-path', 'z-index']) el.style.removeProperty(k);
    if (back) back.remove();
    L.remove();
    try { sessionStorage.setItem('fly.dealt', '1'); } catch (e) {}
  }
  function finish(now) {
    const G = F + (again ? 100 : 180), O = G + (N - 1) * 18 + 320, S1 = O + 210, R1 = S1 + 260, E = R1 + 850;
    if (C[0].g < 0 && now >= G) for (let i = 0; i < N; i++) C[i].g = G + (N - 1 - i) * 18;
    if (now < O) return;
    if (now < S1) { const e = (now - O) / 210; fa = 90 * e * e; fk = 1 + 0.07 * Math.sin(e * Math.PI / 2); front(); return; }
    if (!turned) turn();
    if (now < R1) { const e = Math.min(1, (now - S1) / 260), k = 1 - Math.pow(1 - e, 3); grow(-90 * (1 - k), 1.07 - 0.07 * k, 0); return; }
    if (now < E) { const e = (now - R1) / 850; grow(0, 1, easeIO(e)); return; }
    end();
  }
  function quickEnd() {
    L.classList.add('out'); turned = true; clipEl = [];
    try { fin.cb(); } catch (err) { console.error(err); }
    setTimeout(() => { ended = true; L.remove(); }, 600);
  }
  function tick(now, dt) {
    if (ended || !L.isConnected) return;
    const f = dt * 60;
    const tg = fin ? 1 : Math.min(target + 0.03, 0.99);
    shown += (tg - shown) * (1 - Math.pow(fin ? 0.82 : 0.9, f));
    if (fin && shown > 0.995) shown = 1;
    const pct = Math.floor(shown * 100 + 1e-6);
    if (pct !== lastPct) { lastPct = pct; pcEl.textContent = pct; L.setAttribute('aria-valuenow', pct); }
    if (dealt < N && (dealt === 0 ? now - t0 > (quick ? 0 : 320) : shown >= dealt / (N + 1)) && now - lastDeal >= (quick ? 0 : fin ? 60 : GAP)) {
      const c = C[dealt++]; c.dealt = true; c.t = quick ? now - D - SET : now; lastDeal = now; c.dir = (tall ? c.ty < cy : c.tx < cx) ? -1 : 1;
    }
    let all = dealt === N;
    for (const c of C) { if (c.dealt) card(c, now); if (!c.dealt || now - c.t < D + SET) all = false; }
    if (quick) { if (fin && shown === 1 && all && !turned) quickEnd(); bc.style.opacity = '1'; front(); return; }
    ein = Math.min(1, (now - t0) / 380);
    bc.style.opacity = ein.toFixed(3);
    if (!turned && ein < 1) { fk = 0.94 + 0.06 * easeOut(ein); front(); }
    if (fin && shown === 1 && all && F < 0) F = now;
    if (F >= 0) finish(now);
    // radar arm: sweeps on its own, snaps to each card as it lands
    const aiming = aimT > 0 && now - aimT < 420;
    if (aiming) { const df = ((aimA - arm) % 360 + 540) % 360 - 180; armV += df * 0.16 * f; armV *= Math.pow(0.78, f); arm += armV * f; }
    else { armV *= 0.9; arm += (150 * dt) + armV * f * 0.2; }
    sweep.setAttribute('transform', `rotate(${arm.toFixed(2)})`);
  }
  return {
    layout, tick, get ended() { return ended; }, get turned() { return turned; },
    set(v) { target = Math.max(target, v); },
    sys(t) { if (sysEl.textContent !== t) sysEl.textContent = t; },
    done(cb, reveal) { if (!fin) fin = { cb, reveal }; },
  };
})();

/* ---------------- route: one island per waypoint ---------------- */
const ROUTE = { pts: [], J: [], Z: [], yaw: [], camOff: [], ext: 0 };
function* planRoute() {
  const peaks = [];
  for (let y = 0; y < MS; y += 8) {
    for (let x = 0; x < MS; x += 8) {
      const h = groundAt(x, y); if (h < 14) continue;
      let ok = true;
      for (let dy = -24; dy <= 24 && ok; dy += 8) for (let dx = -24; dx <= 24; dx += 8) if ((dx || dy) && groundAt(x + dx, y + dy) > h) { ok = false; break; }
      if (ok) peaks.push({ x, y, h });
    }
    if ((y & 127) === 0) yield 0.5 * y / MS;
  }
  // label each landmass on a 4-unit grid so the route can prefer one island per waypoint
  const G = 256, lab = new Int32Array(G * G).fill(-1), csize = [], landAt = i => !SEA[tidx((i % G) * 4 + 2, ((i / G) | 0) * 4 + 2)];
  for (let i = 0; i < G * G; i++) {
    if (lab[i] >= 0 || !landAt(i)) continue;
    const id = csize.length, q = [i]; lab[i] = id; let n = 0;
    while (q.length) {
      const c = q.pop(); n++; const cx = c % G, cy = (c / G) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = ((cy + dy + G) % G) * G + ((cx + dx + G) % G);
        if (lab[j] < 0 && landAt(j)) { lab[j] = id; q.push(j); }
      }
    }
    csize.push(n);
  }
  for (const p of peaks) p.c = lab[((p.y >> 2) & (G - 1)) * G + ((p.x >> 2) & (G - 1))];
  yield 0.65;
  const r = rng(SEED * 7 + 3), dist = (a, b) => Math.hypot(wrapD(a.x - b.x), wrapD(a.y - b.y));
  let best = null;
  for (const [rad, gap] of [[400, 100], [330, 95], [440, 70], [520, 60]]) {
    for (let tries = 0; tries < 80; tries++) {
      const c = peaks[(r() * peaks.length) | 0]; if (!c) break;
      const near = peaks.filter(p => dist(p, c) < rad).sort((a, b) => b.h - a.h), pick = [], used = new Set();
      const fits = p => pick.length < NS && !pick.includes(p) && pick.every(q => dist(p, q) >= gap);
      for (const p of near) if (!used.has(p.c) && fits(p)) { pick.push(p); used.add(p.c); }
      for (const p of near) if (fits(p)) pick.push(p);
      if (pick.length === NS) { const score = pick.reduce((s, p) => s + Math.min(p.h, 40), 0) + 120 * used.size; if (!best || score > best.score) best = { c, pick, score }; }
    }
    if (best) break;
  }
  yield 0.8;
  if (!best) { // fall back to an evenly spaced loop; never seen with the shipped seed
    const c = { x: 512, y: 512 }; best = { c, pick: Array.from({ length: NS }, (_, i) => ({ x: 512 + Math.cos(i / NS * TAU) * 260, y: 512 + Math.sin(i / NS * TAU) * 260, h: 20 })) };
  }
  const P = best.pick.map(p => ({ x: best.c.x + wrapD(p.x - best.c.x), y: best.c.y + wrapD(p.y - best.c.y), h: p.h, c: p.c }));
  // shortest open path through every island: nearest neighbour from each start, then 2-opt
  const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), plen = o => o.reduce((s, p, i) => i ? s + d2(o[i - 1], p) : 0, 0);
  let bestO = null;
  for (let s = 0; s < P.length; s++) {
    const left = P.slice(), o = [left.splice(s, 1)[0]];
    while (left.length) { let bi = 0; for (let i = 1; i < left.length; i++) if (d2(o[o.length - 1], left[i]) < d2(o[o.length - 1], left[bi])) bi = i; o.push(left.splice(bi, 1)[0]); }
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = 1; i < o.length - 1; i++) for (let j = i + 1; j < o.length; j++) {
        const a = o[i - 1], b = o[i], c = o[j], dd = o[j + 1];
        const before = d2(a, b) + (dd ? d2(c, dd) : 0), after = d2(a, c) + (dd ? d2(b, dd) : 0);
        if (after < before - 0.01) { o.splice(i, j - i + 1, ...o.slice(i, j + 1).reverse()); improved = true; }
      }
    }
    if (!bestO || plen(o) < plen(bestO)) bestO = o;
  }
  ROUTE.pts = bestO;
  // where the jet waits at each waypoint: short of the island, heading at it
  ROUTE.J[0] = null;
  for (let k = 1; k < NS; k++) {
    const I = bestO[k], A = bestO[k - 1], gx = I.x - A.x, gy = I.y - A.y, gl = Math.hypot(gx, gy) || 1;
    const fx = gx / gl, fy = gy / gl, stand = Math.min(64, gl * 0.45);
    const J = { x: I.x - fx * stand, y: I.y - fy * stand };
    let top = 0; for (let q = 0; q <= 8; q++) top = Math.max(top, groundAt(J.x + fx * stand * q / 8, J.y + fy * stand * q / 8));
    ROUTE.J[k] = J; ROUTE.Z[k] = Math.max(48, top + 14, I.h + 10);
    ROUTE.yaw[k] = Math.atan2(fy, fx);
    ROUTE.camOff[k] = (k % 2 ? 1 : -1) * 0.34;
  }
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of bestO) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  ROUTE.box = { x0, x1, y0, y1 };
  yield 1;
}
// keep the hero jet circling its home island while it flies by itself
window.ATTRACT = j => {
  const H = ROUTE.pts[0]; if (!H) return null;
  const dx = wrapD(j.x - H.x), dy = wrapD(j.y - H.y), a = Math.atan2(dy, dx) + 0.6, R0 = 92;
  const want = Math.atan2(Math.sin(a) * R0 - dy, Math.cos(a) * R0 - dx);
  return { sx: -clamp(angDiff(j.yaw, want) * 1.5, -0.72, 0.72) };
};

/* ---------------- overhead chart for the intro ---------------- */
const MAPV = $('map'), mctx = MAPV.getContext('2d');
const MAPC = document.createElement('canvas'), mcx = MAPC.getContext('2d');
let MAP = null;
function* bakeMap() {
  const b = ROUTE.box, side = Math.min(1000, Math.ceil(Math.max(b.x1 - b.x0, b.y1 - b.y0) + 300));
  const ox = Math.round((b.x0 + b.x1) / 2 - side / 2), oy = Math.round((b.y0 + b.y1) / 2 - side / 2), n = side * side;
  MAPC.width = MAPC.height = side;
  const img = mcx.createImageData(side, side), px = new Uint32Array(img.data.buffer);
  const hgt = new Float32Array(n), col = new Uint32Array(n), st = new Float32Array(n), rd = new Float32Array(n), land = new Uint8Array(n);
  const H = ROUTE.pts[0], chart = hex(0x10223b), gridC = hex(0x1b3354), shallow = hex(0x5cc3de);
  let maxD = 0;
  for (let v = 0; v < side; v++) {
    for (let u = 0; u < side; u++) {
      const i = v * side + u, wx = ox + u, wy = oy + v, t = tidx(wx, wy);
      hgt[i] = HMAP[t]; col[i] = CMAP[t]; land[i] = SEA[t] ? 0 : 1;
      const d = Math.hypot(wx - H.x, wy - H.y); rd[i] = d; if (d > maxD) maxD = d;
      st[i] = 1.0 + d / 700;
      px[i] = (u % 32 === 0 || v % 32 === 0) ? gridC : chart;
    }
    if ((v & 63) === 0) yield v / side;
  }
  mcx.putImageData(img, 0, 0);
  MAP = { side, ox, oy, img, px, hgt, col, st, rd, land, maxD, chart, gridC, shallow, settled: false };
}
// world -> screen transform for the chart: the hero camera's forward points up the screen
function mapXf(th, s, ax, ay, wx, wy) {
  const fx = Math.cos(th), fy = Math.sin(th), rx = Math.sin(th), ry = -Math.cos(th);
  const u0 = MAP.ox - wx, v0 = MAP.oy - wy;
  return { a: s * rx, b: -s * fx, c: s * ry, d: -s * fy, e: ax + s * (rx * u0 + ry * v0), f: ay - s * (fx * u0 + fy * v0),
    p(x, y) { const dx = x - wx, dy = y - wy; return [ax + s * (rx * dx + ry * dy), ay - s * (fx * dx + fy * dy)]; } };
}
function paintMap(t) {
  if (MAP.settled) return;
  const { side, px, hgt, col, st, rd, land, chart, gridC, shallow } = MAP, R = easeOut(clamp(t / 1.8, 0, 1)) * (MAP.maxD + 4);
  let moving = R < MAP.maxD;
  for (let i = 0, n = side * side; i < n; i++) {
    if (rd[i] > R) { const u = i % side, v = (i / side) | 0; px[i] = (u % 32 === 0 || v % 32 === 0) ? gridC : chart; continue; }
    if (!land[i]) { px[i] = col[i]; continue; }
    const k = (t - st[i]) / 1.1;
    if (k <= 0) { px[i] = shallow; moving = true; continue; }
    if (k < 1) moving = true;
    const lev = k >= 1 ? 1 : backOut(k);
    px[i] = hgt[i] <= lev * 72 ? col[i] : shallow;
  }
  mcx.putImageData(MAP.img, 0, 0);
  if (!moving) MAP.settled = true;
}
function drawMap(xf) {
  mctx.setTransform(1, 0, 0, 1, 0, 0);
  mctx.fillStyle = '#10223b'; mctx.fillRect(0, 0, MAPV.width, MAPV.height);
  mctx.imageSmoothingEnabled = false;
  mctx.setTransform(xf.a, xf.b, xf.c, xf.d, xf.e, xf.f);
  mctx.drawImage(MAPC, 0, 0);
  mctx.setTransform(1, 0, 0, 1, 0, 0);
}
function drawCardArt() {
  document.querySelectorAll('#deck .lc').forEach((el, i) => {
    const p = ROUTE.pts[i + 1], cv2 = el.querySelector('canvas'); if (!p || !cv2) return;
    const w = cv2.width, h = cv2.height, c = cv2.getContext('2d'), im = c.createImageData(w, h), out = new Uint32Array(im.data.buffer);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = CMAP[tidx(p.x + (x - w / 2) * 2.4, p.y + (y - h / 2) * 2.4)];
    c.putImageData(im, 0, 0);
    c.fillStyle = '#f0580e'; c.fillRect(w / 2 - 2, h / 2 - 2, 4, 4); c.fillStyle = '#0b1626'; c.fillRect(w / 2 - 1, h / 2 - 1, 2, 2);
  });
}

/* ---------------- boot work, reported to the loader ---------------- */
const STEPS = [
  { w: 4, sys: () => 'BUILDING JETS', run: function* () { for (const J of JETS) { MODELS[J.id] = buildModel(J); yield; } for (const k in FOES) MODELS[k] = buildModel(FOES[k]); } },
  { w: 60, sys: f => f < 0.62 ? 'RAISING TERRAIN' : f < 0.84 ? 'PAINTING COASTS' : f < 0.94 ? 'PLANTING FORESTS' : 'BUILDING VILLAGES', run: () => genWorldGen(SEED) },
  { w: 5, sys: () => 'SEEDING CLOUDS', run: function* () { genClouds(); } },
  { w: 9, sys: () => 'PLOTTING WAYPOINTS', run: planRoute },
  { w: 12, sys: () => 'CHARTING ISLANDS', run: function* () { yield* bakeMap(); drawCardArt(); } },
  { w: 6, sys: () => 'FUEL · AVIONICS · WEAPONS', run: function* () { warmUp(); } },
  { w: 4, sys: () => 'RADIO CHECK', run: function* () {
    const t = performance.now(); let ok = false;
    const want = document.fonts ? Promise.all(['10px "Press Start 2P"', '16px "IBM Plex Sans"'].map(f => document.fonts.load(f))).then(() => { ok = true; }, () => { ok = true; }) : null;
    if (!want) return; while (!ok && performance.now() - t < 1500) yield; } },
];
const WTOT = STEPS.reduce((s, x) => s + x.w, 0);
let stepI = 0, stepIt = null, stepDone = 0, workDone = false;
function runWork() {
  if (workDone) return;
  const t0 = performance.now();
  while (performance.now() - t0 < 12) {
    const S0 = STEPS[stepI];
    if (!stepIt) stepIt = S0.run();
    const r = stepIt && stepIt.next ? stepIt.next() : { done: true };
    const f = typeof r.value === 'number' ? r.value : null;
    if (r.done) { stepDone += S0.w; stepI++; stepIt = null; LD.set(stepDone / WTOT); if (stepI >= STEPS.length) { workDone = true; onWorkDone(); return; } }
    else if (f !== null) { LD.set((stepDone + S0.w * f) / WTOT); LD.sys(S0.sys(f)); }
    else LD.sys(S0.sys(0));
  }
}
function warmUp() {
  resize(); sizeMap(); makeGrain();
  player.M = MODELS[JETS[S.jet].id];
  const H = ROUTE.pts[0];
  resetPlayer(wrapC(H.x - 92), wrapC(H.y), -Math.PI / 2 + 0.05);
  player.z = Math.max(46, groundAt(player.x, player.y) * 0.5 + 46);
  S.camYaw = player.yaw + 0.35 + Math.sin(S.time * 0.21) * 1.05;
  renderHangar();
}
function sizeMap() { MAPV.width = innerWidth; MAPV.height = innerHeight; }

/* ---------------- intro: chart -> dive into the 3D hero ---------------- */
const labelBox = $('maplabels');
const labels = NAMES.map((n, k) => { const s = document.createElement('span'); s.className = 'wl' + (k ? '' : ' home'); s.dataset.full = k ? String(k).padStart(2, '0') + ' ' + n : 'HOME'; s.appendChild(document.createElement('b')); labelBox.appendChild(s); return s; });
let introT = 0, introSkip = false, introDone = false, ov = null, heroCam = null, heroAt = null;
function setupIntro() {
  // freeze the hero jet and work out where the hero camera will end up
  S.camYaw = player.yaw + 0.35 + Math.sin(S.time * 0.21) * 1.05;
  setupCamera(0);
  heroCam = { x: cam.x, y: cam.y, z: cam.z, yaw: cam.yaw, horizon: cam.horizon, shear: cam.shear, cx: cam.cx };
  project(player.x, player.y, player.z); heroAt = [P.x * PX, P.y * PX];
  // fit every island in view, rotated so the camera's forward points up
  const th = heroCam.yaw, probe = mapXf(th, 1, 0, 0, 0, 0);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const p of ROUTE.pts) { const [x, y] = probe.p(p.x, p.y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const s = Math.min(VW * (compact() ? 0.84 : 0.7) / Math.max(1, x1 - x0), VH * (compact() ? 0.62 : 0.66) / Math.max(1, y1 - y0));
  // screen position of the jet in that overview
  const jx = player.x, jy = player.y, H = ROUTE.pts[0];
  const ux = H.x + wrapD(jx - H.x), uy = H.y + wrapD(jy - H.y);
  const cxw = (x0 + x1) / 2, cyw = (y0 + y1) / 2; // rotated-space centre
  const [jxr, jyr] = probe.p(ux, uy);
  ov = { th, s, jx: ux, jy: uy, A0: [VW / 2 + (jxr - cxw) * s, VH * 0.5 + (jyr - cyw) * s] };
}
function introStep(dt) {
  introT += introSkip ? dt * 8 : dt;
  const t = introT;
  paintMap(t);
  const b = easeIO(clamp((t - 2.9) / 2.2, 0, 1)), bh = easeIO(clamp((t - 2.9) / 1.9, 0, 1));
  const s = Math.exp(lerp(Math.log(ov.s), Math.log(10), b));
  const ax = lerp(ov.A0[0], heroAt[0], b), ay = lerp(ov.A0[1], heroAt[1], b);
  const xf = mapXf(ov.th, s, ax, ay, ov.jx, ov.jy);
  drawMap(xf);
  // the flight path draws itself from home to the runway
  const fr = clamp((t - 1.7) / 1.3, 0, 1) * (NS - 1);
  if (fr > 0) {
    mctx.save(); mctx.globalAlpha = 1 - smooth(clamp((b - 0.05) / 0.3, 0, 1));
    mctx.setLineDash([7, 6]); mctx.lineDashOffset = -t * 18; mctx.lineWidth = 2.5; mctx.strokeStyle = '#f0580e';
    mctx.beginPath();
    for (let i = 0; i <= Math.ceil(fr); i++) {
      const p0 = ROUTE.pts[Math.max(0, i - 1)], p1 = ROUTE.pts[i], f = i === 0 ? 1 : clamp(fr - (i - 1), 0, 1);
      const [x, y] = xf.p(p0.x + (p1.x - p0.x) * f, p0.y + (p1.y - p0.y) * f);
      if (i === 0) mctx.moveTo(x, y); else mctx.lineTo(x, y);
    }
    mctx.stroke(); mctx.restore();
  }
  // the voxel view fades in under the chart as the camera comes down
  const vo = smooth(clamp((b - 0.3) / 0.5, 0, 1));
  if (vo > 0) {
    cam.x = heroCam.x; cam.y = heroCam.y; cam.yaw = heroCam.yaw; cam.cx = heroCam.cx; cam.F = F; cam.shear = heroCam.shear * bh;
    cam.z = Math.exp(lerp(Math.log(heroCam.z + 520), Math.log(heroCam.z), bh));
    cam.horizon = lerp(heroCam.horizon - F * 3.4, heroCam.horizon, bh);
    cam.fx = Math.cos(cam.yaw); cam.fy = Math.sin(cam.yaw); cam.rx = Math.sin(cam.yaw); cam.ry = -Math.cos(cam.yaw);
    shimmer += dt * 2.2;
    render(dt, true);
  }
  MAPV.style.opacity = (1 - smooth(clamp((b - 0.45) / 0.45, 0, 1))).toFixed(3);
  cv.style.opacity = vo.toFixed(3);
  // waypoint labels pop in and type out
  const lo = 1 - smooth(clamp((b - 0.05) / 0.3, 0, 1));
  labelBox.style.opacity = lo.toFixed(3);
  labels.forEach((l, k) => {
    const p = ROUTE.pts[k], [x, y] = xf.p(p.x, p.y), t0 = 1.05 + 1.0 * Math.hypot(p.x - ROUTE.pts[0].x, p.y - ROUTE.pts[0].y) / 700 + 0.55;
    const pop = clamp((t - t0) / 0.45, 0, 1), typed = Math.floor(clamp((t - t0 - 0.15) / 0.6, 0, 1) * l.dataset.full.length);
    l.style.setProperty('--pop', (pop >= 1 ? 1 : backOut(pop)).toFixed(3));
    if (l.firstChild.textContent.length !== typed) l.firstChild.textContent = l.dataset.full.slice(0, typed);
    l.style.transform = `translate(${Math.round(x - 4)}px,${Math.round(y - 4)}px)`;
  });
  if (t > 4.6 && !body.classList.contains('set')) body.classList.add('set');
  if (t > 5.4) finishIntro();
}
function finishIntro() {
  if (introDone) return;
  introDone = true;
  MAPV.style.display = 'none'; labelBox.style.display = 'none'; cv.style.opacity = '1';
  body.classList.add('set');
  SITE.mode = 'tour';
  html.classList.remove('locked');
  FL.cx = cam.cx / BW || FL.cx; FL.hz = BW > BH * 1.2 ? 0.47 : 0.3;
  measure();
  if (startK > 0) { window.scrollTo({ top: tops[startK], behavior: 'instant' }); pT = pD = startK; goalK = startK; }
}
['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(ev => addEventListener(ev, () => { if (SITE.mode === 'intro' && introT > 0.3) introSkip = true; }, { passive: true }));
function onWorkDone() {
  const deep = startK > 0 || REDUCE;
  LD.done(() => {
    if (deep) { // straight into the tour: the window opens onto the live world
      MAPV.style.display = 'none'; labelBox.style.display = 'none';
      SITE.mode = 'tour'; finishIntro();
      FL.cx = BW > BH * 1.2 && !compact() ? 0.64 : 0.5; FL.hz = BW > BH * 1.2 ? 0.47 : 0.3;
      if (startK > 0) { goalK = startK; warpTo(startK); } else flyCam(0, 0, true);
      render(0, true);
    } else {
      setupIntro(); SITE.mode = 'intro'; cv.style.opacity = '0'; paintMap(0); introStep(0);
    }
  }, deep ? [cv] : [MAPV, labelBox]);
}

/* ---------------- tour: the jet is always flying; scroll picks the island ---------------- */
let tops = [], pT = 0, pD = 0, arriveK = -1, settleK = -1, settleT = 0, whereK = -1, goalK = 0;
const FL = { v: 64, yr: 0, cx: 0.64, hz: 0.47 };
function measure() { tops = sections.map(s => s.offsetTop); }
function scrollP() {
  const y = scrollY;
  for (let k = 0; k < tops.length - 1; k++) if (y < tops[k + 1]) return k + clamp((y - tops[k]) / Math.max(1, tops[k + 1] - tops[k]), 0, 1);
  return tops.length - 1;
}
const sideOf = k => k === 0 ? 0 : k % 2 ? 1 : -1; // +1: the card sits on the right, so the jet flies on the left
function orbitOf(k) { const p = ROUTE.pts[k]; return { x: p.x, y: p.y, r: k ? 112 : 96, z: k ? ROUTE.Z[k] : null }; }
// autopilot: circle the section's island; burn across to the next one when the page moves on
function fly(dt, k) {
  const j = player, T = orbitOf(k);
  const dx = wrapD(j.x - T.x), dy = wrapD(j.y - T.y), d = Math.hypot(dx, dy) || 1;
  const a = Math.atan2(dy, dx) + (d > T.r * 1.8 ? 0.22 : 0.62);
  const want = Math.atan2(Math.sin(a) * T.r - dy, Math.cos(a) * T.r - dx);
  FL.yr = lerp(FL.yr, clamp(angDiff(j.yaw, want) * 1.7, -1.05, 1.05), Math.min(1, dt * 3));
  j.yaw += FL.yr * dt;
  const far = clamp((d - T.r * 1.5) / 180, 0, 1);
  FL.v = lerp(FL.v, 60 + far * 125, Math.min(1, dt * (far > 0 ? 1.4 : 0.8)));
  j.speed = FL.v;
  j.thrust = lerp(j.thrust, far > 0.25 ? 1 : 0.15, Math.min(1, dt * 3));
  j.bank = lerp(j.bank, clamp(-FL.yr * 0.6, -0.85, 0.85), Math.min(1, dt * 3));
  const fx = Math.cos(j.yaw), fy = Math.sin(j.yaw);
  let g = 0; for (const s of [0, 18, 40, 70]) g = Math.max(g, groundAt(j.x + fx * s, j.y + fy * s));
  const zT = Math.max(T.z === null ? 46 + groundAt(j.x, j.y) * 0.5 : T.z, g + 14);
  j.pitch = lerp(j.pitch, clamp((zT - j.z) / 45, -0.32, 0.38), Math.min(1, dt * 2));
  moveJet(j, dt);
  while (j.trail.length > 26) j.trail.shift();
  const gz = groundAt(j.x, j.y) + 5; if (j.z < gz) { j.z = gz; if (j.pitch < 0) j.pitch = 0; }
  if (Math.abs(FL.yr) > 0.8 && R() < 0.45) {
    const B = basis(j), tip = j.M.tips[R() < 0.5 ? 0 : 1], w = local(j, B, { x: tip.x * 0.7, y: tip.y, z: tip.z + 0.2 });
    parts.push({ x: w.x, y: w.y, z: w.z, vx: j.vx * 0.85, vy: j.vy * 0.85, vz: j.vz * 0.85, life: 0.3, max: 0.3, size: 0.45, type: 'vapor' });
  }
}
// camera: the hero swings slowly round the jet; at a section it holds a three-quarter view
// with the jet on the side away from the card
function flyCam(dt, k, snapIt) {
  const j = player, wideV = BW > BH * 1.2, hero = k === 0, len = j.M.len;
  const off = hero ? 0.35 + Math.sin(S.time * 0.21) * 1.05 : sideOf(k) * 0.42 + Math.sin(S.time * 0.17) * 0.1;
  const dist = hero ? len * 2 + 5 : len * 2.3 + 6, el = (hero ? 10 : 11.5) * DEG;
  const cxT = compact() ? 0.5 : hero ? (wideV ? 0.64 : 0.5) : sideOf(k) > 0 ? 0.34 : 0.66;
  const hzT = hero ? (wideV ? 0.47 : 0.3) : compact() ? 0.2 : 0.46;
  const q = snapIt ? 1 : Math.min(1, dt * 1.5), qs = snapIt ? 1 : Math.min(1, dt * 2.2);
  S.camYaw += angDiff(S.camYaw, j.yaw + off) * q;
  FL.cx = lerp(FL.cx, cxT, qs); FL.hz = lerp(FL.hz, hzT, qs);
  const back = dist * Math.cos(el);
  cam.x = j.x - Math.cos(S.camYaw) * back; cam.y = j.y - Math.sin(S.camYaw) * back;
  cam.z = j.z + dist * Math.sin(el) - Math.sin(j.pitch) * back * 0.85;
  cam.yaw = S.camYaw; cam.F = F; cam.cx = BW * FL.cx;
  cam.horizon = BH * FL.hz + cam.F * Math.tan(j.pitch * 0.55);
  cam.shear = -Math.tan(j.bank * 0.18);
  const gz = groundAt(cam.x, cam.y) + 1.5; if (cam.z < gz) cam.z = gz;
  cam.fx = Math.cos(cam.yaw); cam.fy = Math.sin(cam.yaw); cam.rx = Math.sin(cam.yaw); cam.ry = -Math.cos(cam.yaw);
}
// a long jump (index link, deep link) cuts through a cloud instead of a five-second flight
const flashEl = $('flash');
function warpTo(k) {
  const T = orbitOf(k), j = player, a = Math.atan2(wrapD(j.y - T.y), wrapD(j.x - T.x));
  j.x = wrapC(T.x + Math.cos(a) * T.r); j.y = wrapC(T.y + Math.sin(a) * T.r); j.yaw = a + Math.PI / 2;
  j.z = Math.max(T.z === null ? 60 : T.z, groundAt(j.x, j.y) + 14); j.pitch = 0; j.bank = -0.4; j.trail.length = 0;
  FL.v = 62; FL.yr = 0.6;
  flyCam(0, k, true);
  if (!REDUCE) { flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go'); }
}
function tickWorld(dt) {
  S.time += dt; shimmer += dt * 2.2;
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i]; q.life -= dt; if (q.life <= 0) { parts.splice(i, 1); continue; }
    q.x = wrapC(q.x + q.vx * dt); q.y = wrapC(q.y + q.vy * dt); q.z += q.vz * dt;
    const dr = Math.pow(q.type === 'smoke' ? 0.9 : 0.96, dt * 60); q.vx *= dr; q.vy *= dr; q.vz *= dr;
    if (q.type === 'smoke') q.size += dt * 0.9;
  }
}
function tourStep(dt) {
  pT = scrollP();
  if (REDUCE) pD = Math.round(pT);
  else { pD += (pT - pD) * damp(4.2, dt); if (Math.abs(pT - pD) < 1e-4) pD = pT; }
  const goal = Math.round(pT);
  if (goal !== goalK) {
    const T = orbitOf(goal), far = Math.hypot(wrapD(player.x - T.x), wrapD(player.y - T.y));
    goalK = goal;
    if (far > 430) warpTo(goal);
  }
  const fdt = REDUCE ? 0 : dt;
  tickWorld(fdt);
  fly(fdt, goalK);
  flyCam(dt, goalK, REDUCE);
  render(dt, true);
  hud(dt);
  const k = Math.round(pD);
  if (k !== whereK) {
    whereK = k;
    rail.forEach((li, i) => li.classList.toggle('now', i + 1 === k));
    body.classList.toggle('athome', k === 0);
  }
  const atStop = Math.abs(pT - k) < 0.02 && Math.abs(pD - k) < 0.05;
  if (atStop && k === settleK) settleT += dt; else { settleK = atStop ? k : -1; settleT = 0; }
  if (settleT > 0.3 && arriveK !== k) arrive(k);
  if (arriveK >= 0 && Math.abs(pD - arriveK) > 0.6) leave();
}
// live instruments: heading tape, altitude tape, and a target box that tracks the jet
const hdgStrip = $('hdgStrip'), hdgV = $('hdgv'), tbox = $('tbox'), tbData = $('tbData'), tbWpt = $('tbWpt'), tbJet = $('tbJet');
(() => { const L = ['N', '03', '06', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'], h = [];
  for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) h.push(`<span style="left:${(r * 360 + i * 30) * 4}px">${L[i]}</span>`);
  hdgStrip.innerHTML = h.join(''); })();
let hudT = 0;
function hud(dt) {
  const j = player, hdg = ((Math.atan2(Math.cos(j.yaw), -Math.sin(j.yaw)) * 180 / Math.PI) + 360) % 360;
  hdgStrip.style.transform = `translateX(${(-(360 + hdg) * 4).toFixed(1)}px)`;
  const altFt = Math.max(0, Math.round(j.z * 45 / 10) * 10);
  altT.style.setProperty('--ty', ((j.z * 4) % 14).toFixed(1) + 'px');
  hudT -= dt;
  if (hudT <= 0) {
    hudT = 0.1;
    hdgV.textContent = String(Math.round(hdg) % 360).padStart(3, '0');
    altV.textContent = altFt.toLocaleString('en-US');
    tbData.textContent = `${Math.round(FL.v * 4.4)} KT · ${altFt.toLocaleString('en-US')} FT`;
    const k = goalK;
    tbWpt.textContent = k ? `WPT ${String(k).padStart(2, '0')} ${NAMES[k]}` : 'ON PATROL · HOME';
    const jn = JETS[S.jet].name; if (tbJet.textContent !== jn) tbJet.textContent = jn;
  }
  if (project(j.x, j.y, j.z)) {
    const s = clamp(j.M.len * P.s * PX * 1.3, 44, 260);
    tbox.style.transform = `translate(${(P.x * PX - s / 2).toFixed(1)}px,${(P.y * PX - s * 0.42).toFixed(1)}px)`;
    tbox.style.width = tbox.style.height = s.toFixed(1) + 'px';
    tbox.style.opacity = '1';
  } else tbox.style.opacity = '0';
}
function arrive(k) {
  leave(); arriveK = k;
  const card = sections[k].querySelector('.card');
  if (card) card.classList.add('arrived');
  if (k > 0) {
    visit(k);
    if (AU.on && AU.ctx) SFX.beep(980, 0.05);
  }
  history.replaceState(history.state, '', k ? '#' + sections[k].id : location.pathname + location.search);
}
function leave() {
  if (arriveK < 0) return;
  const card = sections[arriveK].querySelector('.card'); if (card) card.classList.remove('arrived');
  arriveK = -1;
}
function jumpTo(k, smoothScroll = true) {
  if (SITE.mode !== 'tour') return;
  k = clamp(k, 0, NS - 1); measure();
  const near = Math.abs(k - pD) <= 1.2;
  if (near && smoothScroll && !REDUCE) window.scrollTo({ top: tops[k], behavior: 'smooth' });
  else { window.scrollTo({ top: tops[k], behavior: 'instant' }); pT = pD = k; }
  sections[k].setAttribute('tabindex', '-1'); sections[k].focus({ preventScroll: true });
}

/* ---------------- chrome: rail, tally, altitude, toast ---------------- */
const railBox = $('rail'), altV = $('altv'), altT = document.querySelector('#alt .tape'), tally = $('tally');
const rail = sections.slice(1).map((s, i) => {
  const li = document.createElement('li'), b = document.createElement('button');
  b.type = 'button'; b.innerHTML = `<i></i><span>${String(i + 1).padStart(2, '0')} ${NAMES[i + 1]}</span>`;
  b.setAttribute('aria-label', s.getAttribute('aria-label'));
  b.addEventListener('click', () => jumpTo(i + 1));
  li.appendChild(b); railBox.appendChild(li); return li;
});
const store = (() => { let s = { v: [], sorties: 0 }; try { const j = JSON.parse(localStorage.getItem('fly.site') || 'null'); if (j && Array.isArray(j.v)) s = Object.assign(s, j); } catch (e) {} return { s, save() { try { localStorage.setItem('fly.site', JSON.stringify(s)); } catch (e) {} } }; })();
function visit(k) { if (!store.s.v.includes(k)) { store.s.v.push(k); store.save(); } refreshTally(); }
function refreshTally() {
  rail.forEach((li, i) => li.classList.toggle('seen', store.s.v.includes(i + 1)));
  const n = store.s.v.length;
  tally.textContent = `Waypoints ${n} of ${NW}` + (store.s.sorties ? ` · sorties flown ${store.s.sorties}` : '');
}
refreshTally();
const toastEl = $('toast'); let toastTimer = 0;
function toast(msg, ms = 2600) { toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('on'), ms); }

/* ---------------- dossier sheet ---------------- */
const sheet = $('sheet'), sheetBody = $('sheetBody'); let sheetFrom = null;
function openSheet(id) {
  const tpl = $('d-' + id); if (!tpl) return;
  sheetFrom = document.activeElement;
  sheetBody.replaceChildren(tpl.content.cloneNode(true));
  sheet.hidden = false; html.classList.add('sheeted');
  sheet.querySelector('.sh-x').focus();
}
function closeSheet() {
  if (sheet.hidden) return;
  sheet.hidden = true; html.classList.remove('sheeted');
  if (sheetFrom && sheetFrom.focus) sheetFrom.focus({ preventScroll: true });
}
sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('.sh-x')) closeSheet(); });

/* ---------------- play mode ---------------- */
const engineStart = start;
start = function () { const was = S.title; engineStart(); if (was && !S.title) { store.s.sorties = (store.s.sorties || 0) + 1; store.save(); refreshTally(); } };
function enterPlay() {
  if (SITE.mode !== 'tour') return;
  closeSheet(); $('debrief').hidden = true;
  window.scrollTo({ top: 0, behavior: 'instant' }); pT = pD = 0; goalK = 0;
  SITE.mode = 'play'; html.classList.add('playing');
  if (!AU.on) { AU.on = true; syncSound(); }
  audioInit();
  S.title = true; S.gameOver = false; toHangar();
  $('go').focus();
}
function exitPlay(db) {
  SITE.mode = 'tour'; html.classList.remove('playing');
  if (!S.title) toHangar();
  $('ejectBtn').classList.add('hide');
  window.scrollTo({ top: 0, behavior: 'instant' }); pT = pD = 0; goalK = 0;
  FL.v = player.speed || 64; FL.yr = 0; player.roll = 0; player.rollT = 0;
  if (db) {
    $('dbK').textContent = db.k; $('dbW').textContent = db.w; $('dbB').textContent = db.b;
    $('debrief').hidden = false; $('dbWork').focus();
  } else $('btnPlay').focus();
}
SITE.onHangar = () => {
  if (SITE.mode === 'play' && (SITE.ejecting || S.gameOver)) {
    const db = { k: S.kills, w: S.wave, b: S.best };
    SITE.ejecting = false; S.gameOver = false; exitPlay(db);
  }
};
$('ejectBtn').addEventListener('click', e => {
  e.stopPropagation();
  if (S.title || !player.alive) return;
  SITE.ejecting = true; S.lives = 1; killPlayer('EJECTED'); showMsg('EJECTED\nRETURNING TO BASE', 4.4);
});
$('exitBtn').addEventListener('click', () => exitPlay(null));
$('dbWork').addEventListener('click', () => { $('debrief').hidden = true; jumpTo(2, false); });
$('dbAgain').addEventListener('click', () => { $('debrief').hidden = true; enterPlay(); });
$('dbClose').addEventListener('click', () => { $('debrief').hidden = true; });
document.querySelectorAll('[data-play]').forEach(b => b.addEventListener('click', enterPlay));
$('btnPlay').addEventListener('click', enterPlay);

/* ---------------- sound ---------------- */
function syncSound() {
  const b = $('btnSound'); b.textContent = AU.on ? 'SOUND ON' : 'SOUND OFF'; b.setAttribute('aria-pressed', AU.on ? 'true' : 'false');
  $('sndBtn').style.opacity = AU.on ? 1 : 0.5;
}
SITE.onSound = syncSound;
$('btnSound').addEventListener('click', () => { audioInit(); AU.on = !AU.on; syncSound(); if (AU.on) SFX.beep(880, 0.06); });
syncSound();

/* ---------------- page controls ---------------- */
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (a) {
    const k = sections.findIndex(s => '#' + s.id === a.getAttribute('href'));
    if (k >= 0 && SITE.mode === 'tour') { e.preventDefault(); closeSheet(); jumpTo(k, Math.abs(k - pD) <= 1.2); }
    return;
  }
  const d = e.target.closest('[data-dossier]'); if (d) { openSheet(d.dataset.dossier); return; }
  const f = e.target.closest('.chips button');
  if (f) {
    f.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === f));
    document.querySelectorAll('.mlog li').forEach(li => { li.hidden = f.dataset.f !== 'all' && li.dataset.t !== f.dataset.f; });
  }
});
$('copyMail').addEventListener('click', () => {
  const m = 'shivanand.shukla2027@mastersunion.org';
  (navigator.clipboard ? navigator.clipboard.writeText(m) : Promise.reject()).then(() => toast('Email copied. Over.'), () => toast(m, 4000));
});
let typed = '';
addEventListener('keydown', e => {
  if (SITE.mode === 'play') { if (e.code === 'Escape' && S.title && !S.help) exitPlay(null); return; }
  if (e.key === 'Escape') { closeSheet(); $('debrief').hidden = true; return; }
  if (e.key.length === 1 && /[a-z]/i.test(e.key) && !e.target.closest('input,textarea')) {
    typed = (typed + e.key.toUpperCase()).slice(-6);
    if (typed === 'MAYDAY') {
      typed = ''; if (AU.on) { audioInit(); SFX.beep(1600, 0.12); setTimeout(() => SFX.beep(1200, 0.12), 160); }
      body.animate && $('top').animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 260, iterations: 2 });
      closeSheet(); jumpTo(9, false); toast('Mayday received. Need a PM?', 3600);
    }
  }
});

/* ---------------- resize ---------------- */
let rzT = 0;
addEventListener('resize', () => {
  VW = innerWidth; VH = innerHeight;
  if (BUF) resize();
  sizeMap();
  if (!LD.ended) LD.layout();
  clearTimeout(rzT); rzT = setTimeout(() => { measure(); if (SITE.mode === 'tour' && !REDUCE) window.scrollTo({ top: tops[Math.round(pD)], behavior: 'instant' }); }, 160);
});

/* ---------------- frame loop ---------------- */
let lastT = performance.now(), gfr = 0;
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000)); lastT = now;
  if (SITE.mode === 'boot') runWork();
  if (!LD.ended) LD.tick(now, dt);
  if (SITE.mode === 'intro') introStep(dt);
  else if (SITE.mode === 'tour') tourStep(dt);
  else if (SITE.mode === 'play') {
    let d = S.paused ? 0 : dt, sd = d;
    if (S.slow > 0) { S.slow -= d; sd = d * 0.3; }
    if (sd > 0) update(sd);
    render(d);
    if (!S.title && PS) updateHUD();
    $('ejectBtn').classList.toggle('hide', S.title || !player.alive);
  }
  audioUpdate();
  if ((gfr++ & 1) === 0 && grain) grain.style.backgroundPosition = `${(Math.random() * 128) | 0}px ${(Math.random() * 128) | 0}px`;
  requestAnimationFrame(frame);
}
// keep the pilot's game settings across a republish of the page
const hot = window.claude && window.claude.hot;
if (hot) {
  try { hot.snapshot(() => ({ best: S.best, jet: S.jet, diff: S.diff, invert: S.invert })); } catch (e) {}
  try { hot.ready && hot.ready(d => { if (!d) return; if (d.best > S.best) S.best = d.best; if (JETS[d.jet]) S.jet = d.jet; if (DIFFS[d.diff]) S.diff = d.diff; if (typeof d.invert === 'boolean') S.invert = d.invert; if (MODELS[JETS[S.jet].id]) { player.M = MODELS[JETS[S.jet].id]; renderHangar(); } }); } catch (e) {}
}
LD.layout();
requestAnimationFrame(t => { lastT = t; frame(t); });

console.log('%c\n      __|__\n---o--(_)--o---\n   SHIV.FLY\n', 'font:12px/1.2 monospace;color:#f0580e');
console.log('Reading the source? The engine is a column ray-caster and voxel jets, no 3D library. More at https://github.com/XS-Shiv');
