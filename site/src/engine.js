'use strict';
/* FLY engine, extracted from the standalone game by tools/extract_engine.py */
/* =========================================================================
   FLY v2 — 8-bit jet over voxel islands. No 3D engine, no polygons:
   the terrain is a column ray-caster over a heightmap, every jet is a stack
   of voxel slices, and everything lands in one depth-tested pixel buffer.
   ========================================================================= */

const TAU = Math.PI * 2, DEG = Math.PI / 180;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R = rng(1234);
const rnd = (a, b) => a + (b - a) * R();
const $ = id => document.getElementById(id);

const rgb = (r, g, b) => ((255 << 24) | (clamp(b | 0, 0, 255) << 16) | (clamp(g | 0, 0, 255) << 8) | clamp(r | 0, 0, 255)) >>> 0;
const hex = h => rgb(h >> 16 & 255, h >> 8 & 255, h & 255);
const cr = c => c & 255, cg = c => c >> 8 & 255, cb = c => c >> 16 & 255;
const mix = (a, b, t) => rgb(lerp(cr(a), cr(b), t), lerp(cg(a), cg(b), t), lerp(cb(a), cb(b), t));
const shade = (c, f) => rgb(cr(c) * f, cg(c) * f, cb(c) * f);
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);

/* ---------------- difficulty ---------------- */
const DIFFS = {
  easy:   { eDmg: 0.2,  eMsl: 1.4, eHP: 3, eSpread: 0.055, eCone: 0.993, eMslCd: [22, 32], eMslTurn: 1.1, eTurn: 0.82, eSpeed: 0.9,  crash: 0, regen: 0.35, lockMul: 0.75, lives: Infinity, assist: 0.965, waveBase: 1, aceWave: 4 },
  normal: { eDmg: 0.4,  eMsl: 2.5, eHP: 4, eSpread: 0.035, eCone: 0.988, eMslCd: [13, 20], eMslTurn: 1.6, eTurn: 1.0,  eSpeed: 1.0,  crash: 1, regen: 0.12, lockMul: 1.0,  lives: 3,        assist: 0.985, waveBase: 2, aceWave: 3 },
  ace:    { eDmg: 0.6,  eMsl: 3.5, eHP: 5, eSpread: 0.025, eCone: 0.982, eMslCd: [8, 14],  eMslTurn: 2.0, eTurn: 1.15, eSpeed: 1.08, crash: 2, regen: 0,    lockMul: 1.15, lives: 3,        assist: 0.99,  waveBase: 2, aceWave: 2 },
};

/* ---------------- jets ---------------- */
const JETS = [
  { id: 'f22', name: 'F-22 RAPTOR', origin: 'USA', role: 'STEALTH AIR SUPERIORITY', lenM: 18.9,
    st: { speed: 10, agility: 8, armor: 6, fire: 8, missiles: 8 }, ammo: 480, mslN: 6, flares: 8,
    gun: 'M61A2 VULCAN 20MM', msl: 'AIM-9X SIDEWINDER', special: 'stealth', specialText: 'STEALTH - BANDITS FIRE MISSILES AT YOU FAR LESS OFTEN AND NEED A CLEANER SHOT.',
    geo: { L: 44, w: 4, flat: .7, nose: .2, tailT: .1, tailW: 4.4, eng: 2, ex: 2.2, nr: 1.5,
      wings: [{ rf: .56, rb: .13, tf: .3, tb: .2, span: 15 }], tail: { rf: .16, rb: 0, tf: .08, tb: 0, span: 9 }, canard: null,
      fins: { n: 2, x: 3, cant: .45, rb: .05, rf: .28, tb: .04, tf: .15, h: 8 }, canopy: { c: .74, len: .17, w: 1.7 }, intake: 'side' },
    paint: { base: 0x7f8892, camo: [0x717984], pattern: 'blotch', belly: 0x8f97a1, radome: 0x6a717a, canopy: 0xd0a040, accent: 0x5c636c, ins: 'us' } },
  { id: 'f35', name: 'F-35 LIGHTNING II', origin: 'USA', role: 'STEALTH MULTIROLE', lenM: 15.7,
    st: { speed: 7, agility: 6, armor: 8, fire: 7, missiles: 10 }, ammo: 360, mslN: 8, flares: 8,
    gun: 'GAU-22/A 25MM', msl: 'AIM-9X SIDEWINDER', special: 'sensor', specialText: 'SENSOR FUSION - FASTEST AND LONGEST-RANGE MISSILE LOCK OF ANY JET.',
    geo: { L: 38, w: 4, flat: .8, nose: .22, tailT: .08, tailW: 3.2, eng: 1, ex: 0, nr: 1.9,
      wings: [{ rf: .52, rb: .18, tf: .33, tb: .24, span: 11 }], tail: { rf: .16, rb: 0, tf: .08, tb: .01, span: 7.5 }, canard: null,
      fins: { n: 2, x: 2.6, cant: .4, rb: .08, rf: .27, tb: .07, tf: .17, h: 6 }, canopy: { c: .72, len: .17, w: 1.6 }, intake: 'side' },
    paint: { base: 0x5f646c, camo: [0x6d727a], pattern: 'splinter', belly: 0x686d75, radome: 0x53575d, canopy: 0xa08a44, accent: 0x4b4f55, ins: 'us' } },
  { id: 'su30', name: 'SU-30MKI', origin: 'INDIA', role: 'HEAVY AIR DOMINANCE', lenM: 21.9,
    st: { speed: 8, agility: 10, armor: 9, fire: 7, missiles: 7 }, ammo: 300, mslN: 8, flares: 10,
    gun: 'GSH-30-1 30MM', msl: 'R-73 ARCHER', special: 'tvc', specialText: 'THRUST VECTORING - TIGHTEST TURNS AND FASTEST BARREL ROLLS.',
    geo: { L: 46, w: 3.4, flat: .7, nose: .25, tailT: .14, tailW: 2.4, eng: 2, ex: 3.6, nr: 1.6,
      wings: [{ rf: .55, rb: .2, tf: .3, tb: .25, span: 15 }, { rf: .74, rb: .5, tf: .56, tb: .5, span: 5 }],
      canard: { rf: .7, rb: .64, tf: .66, tb: .63, span: 6 }, tail: { rf: .19, rb: .03, tf: .1, tb: .03, span: 9 },
      fins: { n: 2, x: 4.6, cant: .05, rb: .06, rf: .26, tb: .05, tf: .13, h: 9 }, canopy: { c: .77, len: .2, w: 1.6 }, intake: 'under' },
    paint: { base: 0x8296ab, camo: [0x5a6c82], pattern: 'blotch', belly: 0xa9b6c4, radome: 0x5f6b78, canopy: 0x3f8fa8, accent: 0xff9933, ins: 'in' } },
  { id: 'rafale', name: 'RAFALE', origin: 'FRANCE', role: 'OMNIROLE', lenM: 15.3,
    st: { speed: 8, agility: 8, armor: 7, fire: 8, missiles: 8 }, ammo: 400, mslN: 6, flares: 16,
    gun: 'GIAT 30M791 30MM', msl: 'MICA IR', special: 'omni', specialText: 'OMNIROLE - RELOADS TWICE AS FAST AND CARRIES DOUBLE FLARES.',
    geo: { L: 36, w: 3, flat: .85, nose: .24, tailT: .06, tailW: 2.8, eng: 2, ex: 1.8, nr: 1.3,
      wings: [{ rf: .5, rb: .02, tf: .12, tb: .03, span: 12 }], canard: { rf: .69, rb: .61, tf: .63, tb: .6, span: 5.5, z: 1 }, tail: null,
      fins: { n: 1, x: 0, cant: 0, rb: .02, rf: .28, tb: .03, tf: .12, h: 9 }, canopy: { c: .74, len: .17, w: 1.5 }, intake: 'side' },
    paint: { base: 0x8a9099, camo: null, pattern: null, belly: 0x9ea4ad, radome: 0x6f757e, canopy: 0x3b6f86, accent: 0x2a4a9a, ins: 'fr' } },
  { id: 'su57', name: 'SU-57 FELON', origin: 'RUSSIA', role: 'STEALTH SUPERMANEUVER', lenM: 20.1,
    st: { speed: 9, agility: 9, armor: 7, fire: 9, missiles: 7 }, ammo: 300, mslN: 6, flares: 8,
    gun: 'GSH-30-1 30MM', msl: 'R-74M', special: 'super', specialText: 'SUPERMANEUVER - SHARPER TURNS PLUS A HARD-HITTING 30MM CANNON.',
    geo: { L: 44, w: 3.8, flat: .62, nose: .22, tailT: .1, tailW: 3, eng: 2, ex: 3.6, nr: 1.5,
      wings: [{ rf: .55, rb: .16, tf: .28, tb: .2, span: 14 }, { rf: .76, rb: .55, tf: .58, tb: .55, span: 5 }], canard: null,
      tail: { rf: .16, rb: 0, tf: .08, tb: 0, span: 9 }, fins: { n: 2, x: 3.6, cant: .35, rb: .05, rf: .24, tb: .06, tf: .15, h: 7 },
      canopy: { c: .75, len: .16, w: 1.6 }, intake: 'under' },
    paint: { base: 0x93a7bb, camo: [0x5f7690, 0x3f5168], pattern: 'splinter', belly: 0xbccad6, radome: 0x56606c, canopy: 0xa88a3a, accent: 0xd8342a, ins: 'ru' } },
  { id: 'mig29', name: 'MIG-29 FULCRUM', origin: 'RUSSIA', role: 'LIGHT DOGFIGHTER', lenM: 17.3,
    st: { speed: 8, agility: 8, armor: 5, fire: 7, missiles: 6 }, ammo: 300, mslN: 6, flares: 10,
    gun: 'GSH-30-1 30MM', msl: 'R-73 ARCHER', special: 'nimble', specialText: 'NIMBLE - HULL REPAIRS TWICE AS FAST AND THE AFTERBURNER KICKS IN QUICKER.',
    geo: { L: 40, w: 2.6, flat: .78, nose: .3, tailT: .12, tailW: 2.2, eng: 2, ex: 3, nr: 1.4,
      wings: [{ rf: .52, rb: .22, tf: .33, tb: .26, span: 12 }, { rf: .8, rb: .5, tf: .56, tb: .5, span: 4.5 }], canard: null,
      tail: { rf: .2, rb: .02, tf: .1, tb: .02, span: 8 }, fins: { n: 2, x: 3.4, cant: .12, rb: .06, rf: .25, tb: .06, tf: .15, h: 8 },
      canopy: { c: .75, len: .13, w: 1.4 }, intake: 'under' },
    paint: { base: 0xa8afb3, camo: [0x7d878d], pattern: 'blotch', belly: 0xc2c8cc, radome: 0xd5d9d4, canopy: 0x3f8fa8, accent: 0xd8342a, ins: 'ru' } },
  { id: 'tejas', name: 'TEJAS', origin: 'INDIA', role: 'LIGHT COMBAT AIRCRAFT', lenM: 13.2,
    st: { speed: 7, agility: 9, armor: 5, fire: 6, missiles: 6 }, ammo: 300, mslN: 6, flares: 10,
    gun: 'GSH-23 23MM', msl: 'R-73 ARCHER', special: 'small', specialText: 'SMALL TARGET - TINY DELTA WING, SO ENEMY BULLETS MISS YOU MORE OFTEN.',
    geo: { L: 30, w: 2.4, flat: .85, nose: .28, tailT: .06, tailW: 2, eng: 1, ex: 0, nr: 1.4,
      wings: [{ rf: .62, rb: .03, tf: .12, tb: .04, span: 10 }], canard: null, tail: null,
      fins: { n: 1, x: 0, cant: 0, rb: .02, rf: .3, tb: .03, tf: .14, h: 7 }, canopy: { c: .7, len: .17, w: 1.4 }, intake: 'side' },
    paint: { base: 0x9aa3ad, camo: [0x808a95], pattern: 'blotch', belly: 0xb8c0c8, radome: 0x6f7780, canopy: 0x3f8fa8, accent: 0xff9933, ins: 'in' } },
];
const FOES = {
  bandit: { id: 'bandit', lenM: 14.5,
    geo: { L: 34, w: 2.2, flat: .9, nose: .25, tailT: .06, tailW: 1.9, eng: 1, ex: 0, nr: 1.3,
      wings: [{ rf: .5, rb: .12, tf: .14, tb: .13, span: 9 }], canard: null, tail: { rf: .12, rb: 0, tf: .05, tb: 0, span: 5 },
      fins: { n: 1, x: 0, cant: 0, rb: .02, rf: .27, tb: .03, tf: .12, h: 8 }, canopy: { c: .7, len: .12, w: 1.3 }, intake: 'none' },
    paint: { base: 0x6e5a4e, camo: [0x8b7355], pattern: 'blotch', belly: 0x9b8b78, radome: 0x2a2422, canopy: 0x9a8a30, accent: 0xd8342a, ins: 'bandit' } },
  ace: { id: 'ace', lenM: 15.5,
    geo: { L: 36, w: 2.6, flat: .8, nose: .26, tailT: .08, tailW: 2.4, eng: 2, ex: 1.6, nr: 1.2,
      wings: [{ rf: .52, rb: .1, tf: .2, tb: .14, span: 11 }], canard: { rf: .72, rb: .66, tf: .68, tb: .65, span: 4.5, z: 1 }, tail: null,
      fins: { n: 2, x: 2.2, cant: .3, rb: .04, rf: .25, tb: .05, tf: .14, h: 7 }, canopy: { c: .72, len: .14, w: 1.4 }, intake: 'side' },
    paint: { base: 0x2c2c32, camo: [0xb52a22], pattern: 'splinter', belly: 0x46464e, radome: 0xd8342a, canopy: 0xf0c040, accent: 0xd8342a, ins: 'ace' } },
};
const INS = { us: [0xf4f4f4, 0x23408e, 0x23408e], in: [0x138808, 0xffffff, 0xff9933], fr: [0xd8342a, 0xffffff, 0x23408e], ru: [0xd8342a, 0xd8342a, 0xf4f4f4], bandit: [0x111111, 0xd8342a, 0xd8342a], ace: [0xf0c040, 0x111111, 0xd8342a] };

/* ---------------- voxel model builder (sprite stack) ---------------- */
const SHADES = [0.5, 0.7, 0.9, 1.1];
function buildModel(def) {
  const g = def.geo, pt = def.paint, L = g.L, W = g.w;
  const zc = Math.ceil(W * g.flat) + 2;
  const V = new Map();
  const K = (x, y, z) => ((x + 64) << 16) | ((y + 16) << 8) | (z + 16);
  const put = (x, y, z, tag, extra) => { x = Math.round(x); y = Math.round(y); z = Math.round(z); V.set(K(x, y, z), { x, y, z, tag, ...(extra || {}) }); };
  const topZ = new Float32Array(L + 3).fill(-99), hwA = new Float32Array(L + 3), hhA = new Float32Array(L + 3);
  // fuselage: elliptical cross-sections
  for (let y = 0; y <= L; y++) {
    const t = y / L; let hw = W, hh = W * g.flat;
    if (g.eng === 2 && t < 0.45) hw = W * 1.18;
    if (t > 1 - g.nose) { const q = (1 - t) / g.nose; hw = Math.max(0.55, hw * Math.pow(q, 0.8)); hh = Math.max(0.55, hh * Math.pow(q, 0.55)); }
    if (t < g.tailT) { const q = t / g.tailT; hw = lerp(g.tailW, hw, q); }
    hwA[y] = hw; hhA[y] = hh;
    const xr = Math.ceil(hw), zr = Math.ceil(hh);
    for (let x = -xr; x <= xr; x++) for (let z = -zr; z <= zr; z++)
      if ((x * x) / (hw * hw) + (z * z) / (hh * hh) <= 1.08) { put(x, y, zc + z, 'body'); if (zc + z > topZ[y]) topZ[y] = zc + z; }
  }
  const TZ = y => topZ[clamp(Math.round(y), 0, L)];
  const wz = -Math.round(W * g.flat * 0.25);
  let tipL = null, tipR = null;
  const plane = (p, tag, zoff, thick) => {
    const span = Math.round(p.span);
    for (let x = 1; x <= span; x++) {
      const f = x / p.span, front = lerp(p.rf, p.tf, f) * L, back = lerp(p.rb, p.tb, f) * L;
      for (let y = Math.ceil(back); y <= Math.floor(front); y++) for (const s of [-1, 1]) {
        const z = zc + (p.z != null ? p.z : zoff);
        put(s * x, y, z, tag, { tip: x === span });
        if (thick && f < 0.45) put(s * x, y, z + 1, tag);
        if (tag === 'wing' && x === span && p === g.wings[0]) { if (s < 0) tipL = { x: s * x, y, z }; else tipR = { x: s * x, y, z }; }
      }
    }
  };
  g.wings.forEach(w => plane(w, 'wing', wz, true));
  if (g.canard) plane(g.canard, 'canard', 0, false);
  if (g.tail) plane(g.tail, 'tail', wz, false);
  // fins
  const fn = g.fins, finBase = Math.round(zc + W * g.flat * 0.45);
  for (let z = 1; z <= fn.h; z++) {
    const f = z / fn.h, front = lerp(fn.rf, fn.tf, f) * L, back = lerp(fn.rb, fn.tb, f) * L;
    const xs = fn.n === 1 ? [0] : [-fn.x, fn.x];
    for (const x0 of xs) {
      const xx = x0 + Math.sign(x0) * fn.cant * z;
      for (let y = Math.ceil(back); y <= Math.floor(front); y++) {
        const base = fn.n === 1 ? TZ(y) : finBase;
        put(xx, y, base + z, 'fin', { top: z === fn.h });
        if (z === 1 && fn.n === 2) for (let x = 0; Math.abs(x) <= Math.abs(x0); x += Math.sign(x0)) { put(x, y, base, 'body'); if (!x0) break; }
      }
    }
  }
  // canopy
  const cp = g.canopy, ccy = cp.c * L, hl = cp.len * L * 0.5;
  for (let y = Math.floor(ccy - hl); y <= Math.ceil(ccy + hl); y++) {
    const q = (y - ccy) / hl; if (Math.abs(q) > 1) continue;
    const wq = cp.w * Math.sqrt(1 - q * q), tz = TZ(y);
    for (let x = -Math.round(wq); x <= Math.round(wq); x++) put(x, y, tz + 1, 'canopy', { glint: x === 0 && q > 0.1 && q < 0.5 });
    if (Math.abs(q) < 0.6) put(0, y, tz + 2, 'canopy', { glint: q > 0 && q < 0.35 });
  }
  // nozzles
  const nozzles = [], exs = g.eng === 1 ? [0] : [-g.ex, g.ex];
  for (const ex of exs) {
    const r = g.nr, ri = Math.ceil(r);
    for (let dy = -1; dy <= 0; dy++) for (let dx = -ri; dx <= ri; dx++) for (let dz = -ri; dz <= ri; dz++) {
      const d2 = dx * dx + dz * dz; if (d2 > r * r) continue;
      put(ex + dx, dy, zc + dz, dy === -1 && d2 <= (r - 1) * (r - 1) ? 'hole' : 'nozzle');
    }
    nozzles.push({ x: ex, y: -1.6, z: zc });
  }
  // intakes
  if (g.intake === 'side') {
    const y0 = Math.round(L * 0.5), y1 = Math.round(L * 0.66);
    for (let y = y0; y <= y1; y++) for (const s of [-1, 1]) for (const z of [zc - 1, zc]) put(s * (Math.ceil(hwA[y]) + 1), y, z, y === y1 ? 'hole' : 'body');
  } else if (g.intake === 'under') {
    const y0 = Math.round(L * 0.42), y1 = Math.round(L * 0.6), xs = g.eng === 2 ? [-g.ex * 0.8, g.ex * 0.8] : [0];
    for (let y = y0; y <= y1; y++) for (const x0 of xs) for (let dx = -1; dx <= 1; dx++) {
      const zb = Math.round(zc - hhA[y]) - 1; put(x0 + dx, y, zb, y === y1 ? 'hole' : 'body'); put(x0 + dx, y, zb - 1, y === y1 ? 'hole' : 'body');
    }
  }
  if (tipL) put(tipL.x, tipL.y, tipL.z, 'navL'); if (tipR) put(tipR.x, tipR.y, tipR.z, 'navR');

  // surface + normals
  const has = (x, y, z) => V.has(K(x, y, z));
  const surf = [];
  for (const v of V.values()) {
    let nx = 0, ny = 0, nz = 0, open = 0;
    if (!has(v.x + 1, v.y, v.z)) { nx++; open++; } if (!has(v.x - 1, v.y, v.z)) { nx--; open++; }
    if (!has(v.x, v.y + 1, v.z)) { ny++; open++; } if (!has(v.x, v.y - 1, v.z)) { ny--; open++; }
    if (!has(v.x, v.y, v.z + 1)) { nz++; open++; } if (!has(v.x, v.y, v.z - 1)) { nz--; open++; }
    if (!open) continue;
    const l = Math.hypot(nx, ny, nz) || 1; v.nx = nx / l; v.ny = ny / l; v.nz = nz / l;
    surf.push(v);
  }
  // paint
  const h2 = (a, b, s) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(s, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const vnoise = (x, y, s) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s); return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
  const w0 = g.wings[0], ixf = 0.62, insX = Math.round(w0.span * ixf);
  const insY = lerp(lerp(w0.rb, w0.tb, ixf), lerp(w0.rf, w0.tf, ixf), 0.5) * L;
  const insC = INS[pt.ins];
  const VS = def.lenM * 0.46 / L;
  const out = [];
  for (const v of surf) {
    let c = pt.base, emissive = 0;
    if (pt.camo) {
      if (pt.pattern === 'splinter') {
        const u = Math.floor((v.x * 0.9 + v.y * 0.45) / 4), w = Math.floor((v.y * 0.9 - v.x * 0.45) / 5), h = h2(u, w, 7);
        c = h < 0.4 ? pt.base : h < 0.72 || !pt.camo[1] ? pt.camo[0] : pt.camo[1];
      } else {
        if (vnoise(v.x * 0.22, v.y * 0.22, 1) > 0.56) c = pt.camo[0];
        if (pt.camo[1] && vnoise(v.x * 0.22 + 9, v.y * 0.22, 2) > 0.64) c = pt.camo[1];
      }
    }
    if (v.nz < -0.45 && (v.tag === 'body' || v.tag === 'wing' || v.tag === 'tail' || v.tag === 'canard')) c = pt.belly;
    if (v.tag === 'body' && v.y > L * (1 - g.nose * 0.5)) c = pt.radome;
    if ((v.tag === 'fin' && v.top) || ((v.tag === 'wing' || v.tag === 'tail') && v.tip)) c = pt.accent;
    if (v.tag === 'wing' && v.y % 6 === 0) c = hex2(shade(hex(c), 0.88));
    if (v.tag === 'body' && v.y % 8 === 0 && v.nz > 0) c = hex2(shade(hex(c), 0.9));
    if (v.tag === 'canopy') c = v.glint ? 0xe8fbff : pt.canopy;
    if (v.tag === 'nozzle') c = 0x3a3c42;
    if (v.tag === 'hole') c = 0x141519;
    if (v.tag === 'navL') { c = 0xff3030; emissive = 1; }
    if (v.tag === 'navR') { c = 0x30ff60; emissive = 2; }
    if (v.tag === 'wing' && v.nz > 0.4 && insC) {
      const d = Math.hypot(Math.abs(v.x) - insX, v.y - insY);
      if (d < 2.3) c = insC[d < 0.8 ? 0 : d < 1.6 ? 1 : 2];
    }
    const base = hex(c);
    out.push({ x: v.x * VS, y: (v.y - L * 0.5) * VS, z: (v.z - zc) * VS, nx: v.nx, ny: v.ny, nz: v.nz,
      sh: SHADES.map(f => shade(base, f)), em: emissive, glint: v.tag === 'canopy' && v.glint });
  }
  const toW = p => ({ x: p.x * VS, y: (p.y - L * 0.5) * VS, z: (p.z - zc) * VS });
  return { vox: out, VS, len: def.lenM * 0.46, span: w0.span * 2 * VS,
    tips: [toW(tipL || { x: -w0.span, y: L * 0.3, z: zc }), toW(tipR || { x: w0.span, y: L * 0.3, z: zc })],
    nozzles: nozzles.map(toW) };
}
function hex2(c) { return (cr(c) << 16) | (cg(c) << 8) | cb(c); }
const MODELS = {};

/* ---------------- world generation ---------------- */
const MS = 1024, MM = MS - 1;
const HMAP = new Float32Array(MS * MS);
const CMAP = new Uint32Array(MS * MS);
const WCAP = new Uint32Array(MS * MS);   // alternate colour for shimmering foam / whitecaps
const SEA = new Uint8Array(MS * MS);
const wrapD = d => d - Math.round(d / MS) * MS;
const wrapC = v => ((v % MS) + MS) % MS;
const tidx = (x, y) => ((((y + 8192) | 0) & MM) * MS) + (((x + 8192) | 0) & MM);
const groundAt = (x, y) => HMAP[tidx(x, y)];
const SEED = 7, LAND = 0.33;

function* genWorldGen(seed) {
  const r = rng(seed);
  const G = new Float32Array(256 * 256); for (let i = 0; i < G.length; i++) G[i] = r();
  function vn(x, y, p, o) {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % p) + p) % p, y0 = ((yi % p) + p) % p, x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
    const ox = o * 53, oy = o * 97, r0 = ((y0 + oy) & 255) * 256, r1 = ((y1 + oy) & 255) * 256;
    const a = G[r0 + ((x0 + ox) & 255)], b = G[r0 + ((x1 + ox) & 255)], c = G[r1 + ((x0 + ox) & 255)], d = G[r1 + ((x1 + ox) & 255)];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  const N = new Float32Array(MS * MS), N2 = new Float32Array(MS * MS);
  for (let y = 0; y < MS; y++) { if ((y & 15) === 0) yield 0.62 * y / MS; for (let x = 0; x < MS; x++) {
    let v = 0, amp = 0.5, norm = 0;
    for (let o = 0; o < 6; o++) { const p = 4 << o; v += vn(x / MS * p, y / MS * p, p, o) * amp; norm += amp; amp *= 0.5; }
    N[y * MS + x] = v / norm;
    let w = 0; amp = 0.5; norm = 0;
    for (let o = 0; o < 3; o++) { const p = 8 << o; w += vn(x / MS * p, y / MS * p, p, o + 7) * amp; norm += amp; amp *= 0.5; }
    N2[y * MS + x] = w / norm;
  } }
  const sample = []; for (let i = 0; i < N.length; i += 37) sample.push(N[i]); sample.sort((a, b) => a - b);
  const th = sample[Math.floor(sample.length * (1 - LAND))], top = sample[sample.length - 1], bot = sample[0];
  const TER = 3.5, HQ = new Float32Array(MS * MS), TI = new Int16Array(MS * MS);
  for (let i = 0; i < N.length; i++) {
    const n = N[i];
    if (n <= th) { HQ[i] = 0; TI[i] = -1; continue; }
    const e = (n - th) / (top - th), h = Math.pow(e, 1.15) * 62 + (N2[i] - 0.5) * 4;
    if (h < 1.6) { HQ[i] = 1; TI[i] = 0; } else { const t = Math.floor(h / TER); HQ[i] = 1 + t * TER + 1.2; TI[i] = t + 1; }
  }
  HMAP.set(HQ);
  const C = {
    sand: hex(0xe6d39a), sand2: hex(0xd8c283),
    g: [hex(0x7ccf4a), hex(0x63bb3a), hex(0x52a933)],
    rock: [hex(0xa29d92), hex(0x8f897f)], rockD: hex(0x77726a), snow: hex(0xeef3f6), snow2: hex(0xd8e2ea),
    surf: hex(0xeef8fc), sh1: hex(0x5cc3de), sh2: hex(0x43a5d8), sea1: hex(0x2f86ca), sea2: hex(0x236db8), deep: hex(0x1b57a2), cap: hex(0xe2f3fb),
  };
  for (let y = 0; y < MS; y++) { if ((y & 63) === 0) yield 0.62 + 0.2 * y / MS; for (let x = 0; x < MS; x++) {
    const i = y * MS + x, n = N[i], hq = HQ[i];
    let col;
    if (hq === 0) {
      SEA[i] = 1;
      const d = (th - n) / (th - bot);
      if (d < 0.018) { col = C.surf; WCAP[i] = r() < 0.5 ? C.sh1 : C.sh2; }
      else if (d < 0.05) col = C.sh1;
      else if (d < 0.1) col = C.sh2;
      else if (d < 0.22) col = C.sea1;
      else col = C.sea2;
      if (d > 0.14 && N2[i] > 0.6) col = C.deep;
      if (d >= 0.05 && r() < 0.0075) { WCAP[i] = col; col = C.cap; }
    } else {
      const ti = TI[i];
      if (hq <= 1) col = r() < 0.5 ? C.sand : C.sand2;
      else if (hq < 33) { col = C.g[(ti + (N2[i] > 0.55 ? 1 : 0)) % 3]; if (r() < 0.02) col = shade(col, 0.82); }
      else if (hq < 46) { col = C.rock[ti % 2]; if (r() < 0.06) col = C.rockD; }
      else col = r() < 0.7 ? C.snow : C.snow2;
      const se = HQ[(((y + 1) & MM) * MS) + ((x + 1) & MM)], nw = HQ[(((y - 1) & MM) * MS) + ((x - 1) & MM)];
      if (hq > se + 0.1) col = shade(col, 0.72);
      else if (hq > nw + 0.1) col = shade(col, 1.12);
    }
    CMAP[i] = col;
  } }
  yield 0.84;
  // trees: 2x2 voxel clumps on grass, denser in forests
  const rt = rng(seed + 99), ix = (x, y) => ((y & MM) * MS) + (x & MM);
  const TREE = [hex(0x5fb543), hex(0x3f9431), hex(0x3f9431), hex(0x2c7226)];
  const occupied = new Uint8Array(MS * MS);
  for (let k = 0; k < 60000; k++) {
    const x = rt() * MS | 0, y = rt() * MS | 0, i = ix(x, y), h0 = HQ[i];
    if (h0 < 2 || h0 > 30) continue;
    if (rt() > (N2[i] > 0.52 ? 0.9 : 0.12)) continue;
    let ok = true;
    for (let dy = -1; dy <= 2 && ok; dy++) for (let dx = -1; dx <= 2; dx++) { const j = ix(x + dx, y + dy); if (HQ[j] !== h0 || occupied[j]) { ok = false; break; } }
    if (!ok) continue;
    const th2 = h0 + 1.8 + rt() * 1.6;
    [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([dx, dy], q) => { const j = ix(x + dx, y + dy); HMAP[j] = th2; CMAP[j] = TREE[q]; occupied[j] = 1; });
    for (const [dx, dy] of [[2, 1], [1, 2], [2, 2]]) { const j = ix(x + dx, y + dy); if (!occupied[j]) CMAP[j] = shade(CMAP[j], 0.72); }
  }
  yield 0.94;
  // villages: red roofs on low flat land
  const ROOF = [[hex(0xd2492e), hex(0x9e3220)], [hex(0xe0743a), hex(0xa8502a)], [hex(0xe8e2d6), hex(0xb8b0a2)]];
  let made = 0;
  for (let k = 0; k < 20000 && made < 34; k++) {
    const x = rt() * MS | 0, y = rt() * MS | 0, h0 = HQ[ix(x, y)];
    if (h0 < 4 || h0 > 16) continue;
    made++;
    const nh = 4 + (rt() * 9 | 0);
    for (let q = 0; q < nh; q++) {
      const hx = x + Math.round(rnd(-9, 9)), hy = y + Math.round(rnd(-9, 9)), w = 2 + (rt() * 2 | 0), d = 2, roof = ROOF[rt() < 0.7 ? 0 : rt() < 0.6 ? 1 : 2];
      let ok = true;
      for (let dy = -1; dy <= d && ok; dy++) for (let dx = -1; dx <= w; dx++) { const j = ix(hx + dx, hy + dy); if (HQ[j] !== h0 || occupied[j]) { ok = false; break; } }
      if (!ok) continue;
      for (let dy = 0; dy < d; dy++) for (let dx = 0; dx < w; dx++) { const j = ix(hx + dx, hy + dy); HMAP[j] = h0 + 1.7; CMAP[j] = dy === 0 ? roof[0] : roof[1]; occupied[j] = 1; }
      for (let dx = -1; dx <= w; dx++) { const j = ix(hx + dx, hy + d); if (!occupied[j]) CMAP[j] = shade(CMAP[j], 0.7); }
      for (let dy = -1; dy <= d; dy++) for (let dx = -1; dx <= w; dx++) { const j = ix(hx + dx, hy + dy); if (!occupied[j] && rt() < 0.5) CMAP[j] = hex(0xd8c690); }
    }
  }
}

/* ---------------- clouds ---------------- */
const CLOUDS = [];
function genClouds() {
  const r = rng(SEED * 31 + 5), n = 72;
  for (let k = 0; k < n; k++) {
    const cx = r() * MS, cy = r() * MS, cz = 26 + r() * 30;
    const puffs = [], np = 3 + (r() * 5 | 0), base = 3.5 + r() * 5;
    for (let p = 0; p < np; p++) {
      const a = r() * TAU, d = p === 0 ? 0 : base * (0.6 + r() * 0.9);
      puffs.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, z: cz + (r() - 0.3) * base * 0.5, r: base * (p === 0 ? 1 : 0.55 + r() * 0.5) });
    }
    CLOUDS.push({ x: cx, y: cy, z: cz, puffs });
  }
  // bake soft cloud shadows into the ground
  const mark = new Uint8Array(MS * MS);
  for (const c of CLOUDS) for (const p of c.puffs) {
    const rr = p.r * 0.95, x0 = Math.floor(p.x + 5 - rr), y0 = Math.floor(p.y - 4 - rr);
    for (let y = y0; y <= y0 + rr * 2; y++) for (let x = x0; x <= x0 + rr * 2; x++) {
      if ((x + 0.5 - (p.x + 5)) ** 2 + (y + 0.5 - (p.y - 4)) ** 2 > rr * rr) continue;
      const j = ((y & MM) * MS) + (x & MM); if (mark[j]) continue; mark[j] = 1;
      CMAP[j] = shade(CMAP[j], 0.8); if (WCAP[j]) WCAP[j] = shade(WCAP[j], 0.8);
    }
  }
}
const CL = [hex(0xffffff), hex(0xeef3f9), hex(0xd2deee), hex(0xb2c4de)];

/* ---------------- render buffers ---------------- */
const cv = $('c'), ctx = cv.getContext('2d');
const low = document.createElement('canvas'), lctx = low.getContext('2d');
let PX = 3, BW = 0, BH = 0, BUF, DEP, MASK, SMASK, IMG, F = 300;
function resize() {
  const w = innerWidth, h = innerHeight;
  PX = clamp(Math.round(h / 290), 2, 5);
  BW = Math.ceil(w / PX); BH = Math.ceil(h / PX);
  cv.width = w; cv.height = h; low.width = BW; low.height = BH;
  BUF = new Uint32Array(BW * BH); DEP = new Float32Array(BW * BH);
  MASK = new Uint8Array(BW * BH); SMASK = new Uint8Array(BW * BH);
  IMG = new ImageData(new Uint8ClampedArray(BUF.buffer), BW, BH);
  F = Math.max(BW, BH * 1.15) * 0.55;
  ctx.imageSmoothingEnabled = false; lctx.imageSmoothingEnabled = false;
}
const SKY = (() => {
  const stops = [[0, 0xe1f1f7], [0.18, 0xc0e0f0], [0.45, 0x93c6e6], [1, 0x5b9bd6]], out = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16; let k = 0; while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [t0, c0] = stops[k], [t1, c1] = stops[k + 1];
    out.push(mix(hex(c0), hex(c1), clamp((t - t0) / (t1 - t0), 0, 1)));
  }
  return out;
})();
const HAZE = hex(0xd9edf5), GLINT = hex(0xfff6d2), GLINT2 = hex(0xbfe6f5);
const SUN_AZ = 2.35, SUN_EL = 0.42;
const SUN = (() => { const v = [-0.45, 0.35, 0.82]; const l = Math.hypot(...v); return v.map(a => a / l); })();

/* ---------------- camera ---------------- */
const cam = { x: 0, y: 0, z: 0, yaw: 0, fx: 1, fy: 0, rx: 0, ry: -1, horizon: 0, shear: 0, F: 300, cx: 0 };
const P = { x: 0, y: 0, z: 0, s: 0 };
function project(wx, wy, wz) {
  const dx = wrapD(wx - cam.x), dy = wrapD(wy - cam.y);
  const fz = dx * cam.fx + dy * cam.fy; if (fz < 0.4) return false;
  const s = cam.F / fz;
  P.x = cam.cx + (dx * cam.rx + dy * cam.ry) * s;
  P.y = cam.horizon + (P.x - cam.cx) * cam.shear - (wz - cam.z) * s;
  P.z = fz; P.s = s; return true;
}

/* ---------------- terrain renderer ---------------- */
let shimmer = 0;
function renderVoxel() {
  const W = BW, H = BH, buf = BUF, dep = DEP, hm = HMAP, cm = CMAP, wc = WCAP, sea = SEA;
  const fx = cam.fx, fy = cam.fy, rx = cam.rx, ry = cam.ry, Fc = cam.F, cz = cam.z, ccx = cam.cx;
  const camx = cam.x + 8192, camy = cam.y + 8192;
  const fogA = 230, fogB = 880, MAXZ = 900, sh = shimmer | 0;
  for (let x = 0; x < W; x++) {
    const k = (x - ccx) / Fc, dx = fx + rx * k, dy = fy + ry * k;
    const hz = cam.horizon + (x - ccx) * cam.shear;
    const colAz = cam.yaw - Math.atan(k);
    const glint = 1 - Math.abs(angDiff(colAz, SUN_AZ)) / 0.2;
    let ytop = H, z = 0.5;
    while (z < MAXZ && ytop > 0) {
      const idx = ((((camy + dy * z) | 0) & MM) << 10) | (((camx + dx * z) | 0) & MM);
      const h = hm[idx];
      const sy = (hz + (cz - h) * Fc / z) | 0;
      if (sy < ytop) {
        let col = cm[idx];
        const w = wc[idx];
        const hsh = ((idx * 2654435761) >>> 0);
        if (w !== 0 && (hsh + sh * 977) % 5 < 2) col = w;
        if (glint > 0 && sea[idx] && z > 25 && ((hsh + sh * 7919) >>> 0) % 1000 < glint * glint * 520) col = (hsh & 1) ? GLINT : GLINT2;
        const s = sy < 0 ? 0 : sy;
        if (z > fogA) {
          const fq = clamp((z - fogA) / (fogB - fogA), 0, 1) * 6, b = fq | 0, fr = fq - b;
          const c0 = mix(col, HAZE, b / 6), c1 = mix(col, HAZE, Math.min(1, (b + 1) / 6));
          for (let y = s; y < ytop; y++) { const i = y * W + x; buf[i] = BAYER4[(x & 3) | ((y & 3) << 2)] < fr ? c1 : c0; dep[i] = z; }
        } else for (let y = s; y < ytop; y++) { const i = y * W + x; buf[i] = col; dep[i] = z; }
        ytop = s;
      }
      z += 0.02 + z * 0.0155;
    }
    const span = H * 0.95;
    for (let y = 0; y < ytop; y++) {
      const i = y * W + x, t = (hz - y) / span;
      let col;
      if (t <= 0) col = HAZE;
      else { const q = Math.min(16, t * 16), b = q | 0; col = SKY[Math.min(16, BAYER4[(x & 3) | ((y & 3) << 2)] < (q - b) ? b + 1 : b)]; }
      buf[i] = col; dep[i] = 1e9;
    }
  }
}
function drawSun() {
  const rel = angDiff(SUN_AZ, cam.yaw);
  if (Math.cos(rel) < 0.2) return;
  const sx = cam.cx + Math.tan(rel) * cam.F, sy = cam.horizon + (sx - cam.cx) * cam.shear - Math.tan(SUN_EL) * cam.F;
  const r0 = Math.max(4, BW * 0.02), rMax = r0 * 3.2;
  const x0 = Math.max(0, Math.floor(sx - rMax)), x1 = Math.min(BW - 1, Math.ceil(sx + rMax));
  const y0 = Math.max(0, Math.floor(sy - rMax)), y1 = Math.min(BH - 1, Math.ceil(sy + rMax));
  const core = hex(0xfffdf0), ring = hex(0xfff3c4);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * BW + x; if (DEP[i] < 1e8) continue;
    const d = Math.hypot(x + 0.5 - sx, y + 0.5 - sy), b = BAYER4[(x & 3) | ((y & 3) << 2)];
    if (d < r0) BUF[i] = core;
    else if (d < r0 * 1.45) BUF[i] = b < 0.65 ? ring : mix(BUF[i], ring, 0.6);
    else if (d < rMax) { const t = 1 - (d - r0 * 1.45) / (rMax - r0 * 1.45); if (b < t * 0.55) BUF[i] = mix(BUF[i], 0xffffffff, 0.45); }
  }
}

/* ---------------- raster helpers ---------------- */
function splat(x, y, z, size, col, mask) {
  const x0 = Math.floor(x - size * 0.5 + 0.5), y0 = Math.floor(y - size * 0.5 + 0.5);
  const xa = x0 < 0 ? 0 : x0, ya = y0 < 0 ? 0 : y0, xb = Math.min(BW, x0 + size), yb = Math.min(BH, y0 + size);
  for (let yy = ya; yy < yb; yy++) { let i = yy * BW + xa; for (let xx = xa; xx < xb; xx++, i++) if (z < DEP[i]) { DEP[i] = z; BUF[i] = col; if (mask) MASK[i] = mask; } }
}
function discSplat(cx, cy, z, rad, col, hi) {
  const r2 = rad * rad, x0 = Math.max(0, Math.floor(cx - rad)), x1 = Math.min(BW - 1, Math.ceil(cx + rad));
  const y0 = Math.max(0, Math.floor(cy - rad)), y1 = Math.min(BH - 1, Math.ceil(cy + rad));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d2 = dx * dx + dy * dy; if (d2 > r2) continue;
    const i = y * BW + x; if (z < DEP[i]) { DEP[i] = z; BUF[i] = hi && d2 < r2 * 0.3 ? hi : (dy < -rad * 0.35 && dx < 0) ? shade(col, 1.12) : col; }
  }
}
function ringSplat(cx, cy, z, rad, col) {
  const x0 = Math.max(0, Math.floor(cx - rad - 1)), x1 = Math.min(BW - 1, Math.ceil(cx + rad + 1));
  const y0 = Math.max(0, Math.floor(cy - rad - 1)), y1 = Math.min(BH - 1, Math.ceil(cy + rad + 1));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (Math.abs(d - rad) > 0.8) continue;
    const i = y * BW + x; if (z < DEP[i] && BAYER4[(x & 3) | ((y & 3) << 2)] < 0.7) BUF[i] = mix(BUF[i], col, 0.7);
  }
}
function line3(ax, ay, az, bx, by, bz, col) {
  const dx = bx - ax, dy = by - ay, n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
  if (n > 600) return;
  for (let k = 0; k <= n; k++) {
    const t = n ? k / n : 0, x = Math.round(ax + dx * t), y = Math.round(ay + dy * t);
    if (x < 0 || y < 0 || x >= BW || y >= BH) continue;
    const z = az + (bz - az) * t, i = y * BW + x;
    if (z < DEP[i]) { DEP[i] = z; BUF[i] = col; }
  }
}
function seg3(a, b, col) { if (!project(a.x, a.y, a.z)) return; const ax = P.x, ay = P.y, az = P.z; if (!project(b.x, b.y, b.z)) return; line3(ax, ay, az, P.x, P.y, P.z, col); }

/* ---------------- entities ---------------- */
function makeJet(isPlayer) {
  return { isPlayer, x: 0, y: 0, z: 60, yaw: 0, pitch: 0, bank: 0, speed: 92, boost: 0, thrust: 0,
    roll: 0, rollT: 0, rollDir: 1, rollDur: 0.6, alive: true, wreck: false, hp: 3, fireCd: 0, burst: 0, burstN: 0, mslCd: 20,
    trail: [], trailT: 0, side: R() < 0.5 ? -1 : 1, altOff: rnd(-15, 25), flash: 0, vx: 0, vy: 0, vz: 0, M: null, ace: false, spin: 0 };
}
const player = makeJet(true);
const enemies = [], bullets = [], missiles = [], parts = [];
let pilot = null;
function basis(j) {
  const cy = Math.cos(j.yaw), sy = Math.sin(j.yaw), cp = Math.cos(j.pitch), sp = Math.sin(j.pitch);
  const Fx = cp * cy, Fy = cp * sy, Fz = sp, Rx = sy, Ry = -cy, Rz = 0, Ux = -cy * sp, Uy = -sy * sp, Uz = cp;
  const r = j.bank + j.roll + j.spin, c = Math.cos(r), s = Math.sin(r);
  return { Fx, Fy, Fz, Rx: Rx * c - Ux * s, Ry: Ry * c - Uy * s, Rz: Rz * c - Uz * s, Ux: Ux * c + Rx * s, Uy: Uy * c + Ry * s, Uz: Uz * c + Rz * s };
}
const local = (j, B, p) => ({ x: j.x + B.Rx * p.x + B.Fx * p.y + B.Ux * p.z, y: j.y + B.Ry * p.x + B.Fy * p.y + B.Uy * p.z, z: j.z + B.Rz * p.x + B.Fz * p.y + B.Uz * p.z });

/* ---------------- state ---------------- */
const S = {
  title: true, paused: false, help: false, time: 0, kills: 0, best: 0, hull: 6, ammo: 300, msl: 6, flares: 8, flareCd: 0, flareRegen: 0,
  reloadGun: 0, reloadMsl: 0, dead: false, deadT: 0, slow: 0, shake: 0, flash: 0, invert: false, lastHit: -99,
  lockTarget: null, lockT: 0, locked: false, msgT: 0, camYaw: 0, warnT: 0, hud: '', jet: 0, diff: 'easy',
  wave: 0, waveT: 0, lives: Infinity, gameOver: false, deathCam: null,
};
try { S.best = +localStorage.getItem('fly_best') || 0; S.jet = clamp(+localStorage.getItem('fly_jet') || 0, 0, JETS.length - 1); S.diff = localStorage.getItem('fly_diff') || 'easy'; if (!DIFFS[S.diff]) S.diff = 'easy'; } catch (e) {}
let PS = null;
const D = () => DIFFS[S.diff];
function applyJet() {
  const J = JETS[S.jet], st = J.st, Df = D(), sp = J.special;
  PS = {
    speed: 78 + st.speed * 2.6, boost: 1.65 + st.speed * 0.02,
    turn: (0.95 + st.agility * 0.055) * (sp === 'tvc' ? 1.15 : sp === 'super' ? 1.1 : 1),
    bank: (44 + st.agility * 1.4) * DEG, rollTime: (0.8 - st.agility * 0.03) * (sp === 'tvc' || sp === 'small' ? 0.75 : 1),
    hull: 4 + Math.round(st.armor * 0.6), gunInt: 0.085 - st.fire * 0.004, gunDmg: (0.6 + st.fire * 0.08) * (sp === 'super' ? 1.25 : 1),
    ammo: J.ammo, msl: J.mslN, flares: J.flares * (sp === 'omni' ? 2 : 1),
    lock: (1.05 - st.missiles * 0.06) * Df.lockMul * (sp === 'sensor' ? 0.6 : 1), lockRange: 800 + st.missiles * 50 + (sp === 'sensor' ? 350 : 0),
    lockCone: S.diff === 'easy' ? 0.5 : 0.38, reload: sp === 'omni' ? 2.5 : 5, regen: Df.regen * (sp === 'nimble' ? 2 : 1),
    hitR: sp === 'small' ? 2.0 : 3.0, stealth: sp === 'stealth', spool: sp === 'nimble' ? 3.2 : 1.6,
  };
  player.M = MODELS[J.id];
}
function spawnEnemy(e) {
  const a = player.yaw + rnd(-1.3, 1.3), d = rnd(480, 760);
  e.x = wrapC(player.x + Math.cos(a) * d); e.y = wrapC(player.y + Math.sin(a) * d);
  e.z = clamp(player.z + rnd(-10, 30), groundAt(e.x, e.y) + 20, 300);
  e.yaw = a + Math.PI + rnd(-0.6, 0.6); e.pitch = 0; e.bank = 0; e.alive = true; e.wreck = false; e.spin = 0; e.trail = [];
  e.hp = D().eHP * (e.ace ? 2 : 1); e.speed = 88; e.fireCd = rnd(2, 4); e.side = R() < 0.5 ? -1 : 1; e.altOff = rnd(-15, 25);
  const cd = D().eMslCd; e.mslCd = rnd(cd[0], cd[1]) * (PS && PS.stealth ? 1.6 : 1) * (e.ace ? 0.6 : 1);
}
function startWave(n) {
  S.wave = n; const Df = D();
  const count = Math.min(6, Df.waveBase + n), aces = n >= Df.aceWave ? Math.min(3, 1 + Math.floor((n - Df.aceWave) / 2)) : 0;
  enemies.length = 0;
  for (let i = 0; i < count; i++) { const e = makeJet(false); e.ace = i < aces; e.M = MODELS[e.ace ? 'ace' : 'bandit']; spawnEnemy(e); enemies.push(e); }
  showMsg(`WAVE ${n}\n${count - aces} BANDIT${count - aces === 1 ? '' : 'S'}${aces ? ` + ${aces} ACE${aces > 1 ? 'S' : ''}` : ''}`, 2.6);
}
function resetPlayer(x, y, yaw) {
  player.x = x; player.y = y; player.yaw = yaw; player.pitch = 0; player.bank = 0; player.roll = 0; player.rollT = 0; player.spin = 0;
  player.z = Math.max(60, groundAt(x, y) + 25); player.alive = true; player.trail = []; player.speed = PS ? PS.speed : 92;
  if (PS) { S.hull = PS.hull; S.ammo = PS.ammo; S.msl = PS.msl; S.flares = PS.flares; }
  S.reloadGun = 0; S.reloadMsl = 0; S.camYaw = yaw;
}

/* ---------------- audio ---------------- */
const AU = { ctx: null, on: false, vol: 0.6 };
function audioInit() {
  if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); return; }
  try {
    const A = AU.ctx = new (window.AudioContext || window.webkitAudioContext)();
    AU.master = A.createGain(); AU.master.gain.value = AU.on ? AU.vol : 0; AU.master.connect(A.destination);
    const len = A.sampleRate * 2, nb = A.createBuffer(1, len, A.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    AU.noise = nb;
    const src = A.createBufferSource(); src.buffer = nb; src.loop = true;
    AU.engF = A.createBiquadFilter(); AU.engF.type = 'bandpass'; AU.engF.frequency.value = 420; AU.engF.Q.value = 0.8;
    AU.engG = A.createGain(); AU.engG.gain.value = 0;
    src.connect(AU.engF); AU.engF.connect(AU.engG); AU.engG.connect(AU.master); src.start();
    const o = A.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 52;
    AU.humF = A.createBiquadFilter(); AU.humF.type = 'lowpass'; AU.humF.frequency.value = 180;
    AU.humG = A.createGain(); AU.humG.gain.value = 0; AU.hum = o;
    o.connect(AU.humF); AU.humF.connect(AU.humG); AU.humG.connect(AU.master); o.start();
  } catch (e) { AU.ctx = null; }
}
function sfxNoise(dur, f0, f1, gain, type = 'lowpass') {
  const A = AU.ctx; if (!A) return; const t = A.currentTime;
  const s = A.createBufferSource(); s.buffer = AU.noise; s.loop = true;
  const f = A.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const g = A.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(AU.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function sfxTone(freq, dur, gain, type = 'square', f2) {
  const A = AU.ctx; if (!A) return; const t = A.currentTime;
  const o = A.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = A.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(AU.master); o.start(t); o.stop(t + dur + 0.02);
}
let lastGunSfx = 0;
const SFX = {
  gun() { if (S.time - lastGunSfx < 0.06) return; lastGunSfx = S.time; sfxTone(190, 0.05, 0.08, 'square', 90); sfxNoise(0.05, 3000, 800, 0.12, 'bandpass'); },
  enemyGun(d) { const g = clamp(0.12 - d / 4000, 0, 0.1); if (g > 0.01) sfxNoise(0.05, 1800, 500, g, 'bandpass'); },
  missile() { sfxNoise(1.1, 2400, 300, 0.25, 'bandpass'); sfxTone(220, 0.3, 0.05, 'sawtooth', 90); },
  boom(big, d = 0) { const g = clamp((big ? 0.9 : 0.5) - d / 1500, 0.05, 0.9); sfxNoise(big ? 1.8 : 0.9, big ? 900 : 1400, 60, g); sfxTone(70, big ? 0.9 : 0.4, g * 0.5, 'sine', 30); },
  hit() { sfxNoise(0.12, 2500, 900, 0.25, 'highpass'); },
  beep(f, d = 0.07) { sfxTone(f, d, 0.06, 'square'); },
  roll() { sfxNoise(0.45, 600, 2400, 0.12, 'bandpass'); },
  flare() { sfxNoise(0.35, 4000, 1500, 0.18, 'highpass'); sfxTone(900, 0.12, 0.05, 'square', 1500); },
  pick() { sfxTone(660, 0.05, 0.06, 'square', 990); },
};
function audioUpdate() {
  if (!AU.ctx) return;
  const t = AU.ctx.currentTime, alive = player.alive && !S.title, sp = player.speed / (PS ? PS.speed : 92);
  AU.engG.gain.setTargetAtTime(alive ? 0.05 + player.thrust * 0.14 : (S.title ? 0.025 : 0), t, 0.1);
  AU.engF.frequency.setTargetAtTime(300 + sp * 260 + player.thrust * 500, t, 0.1);
  AU.humG.gain.setTargetAtTime(alive ? 0.05 + player.thrust * 0.05 : 0, t, 0.1);
  AU.hum.frequency.setTargetAtTime(46 + sp * 14, t, 0.1);
  AU.master.gain.setTargetAtTime(AU.on && !S.paused ? AU.vol : 0, t, 0.05);
}

/* ---------------- input ---------------- */
const keys = {};
const ptr = { nx: 0, ny: 0, moved: -10, inside: false, ldown: false };
const touch = { id: null, ox: 0, oy: 0, nx: 0, ny: 0, gun: false, boost: false };
const isTouch = matchMedia('(pointer: coarse)').matches;
if (isTouch) $('warn').textContent = 'MISSILE! TAP FLR';

function start() {
  if (!S.title) return;
  audioInit();
  S.title = false; S.paused = false; S.gameOver = false; S.dead = false; pilot = null;
  $('hangar').classList.add('hide'); $('tl').classList.remove('hide'); $('bl').classList.remove('hide'); $('hangarBtn').classList.remove('hide');
  if (isTouch) $('touch').style.display = 'flex';
  applyJet(); S.kills = 0; S.lives = D().lives; S.hud = '';
  bullets.length = missiles.length = 0;
  resetPlayer(player.x, player.y, player.yaw);
  startWave(1);
  try { localStorage.setItem('fly_jet', S.jet); localStorage.setItem('fly_diff', S.diff); } catch (e) {}
}
function toHangar() {
  S.title = true; S.paused = false; S.dead = false; pilot = null; enemies.length = 0; bullets.length = 0; missiles.length = 0;
  if (!player.alive) resetPlayer(player.x, player.y, player.yaw);
  $('hangar').classList.remove('hide'); $('tl').classList.add('hide'); $('bl').classList.add('hide'); $('hangarBtn').classList.add('hide');
  $('touch').style.display = 'none'; $('warn').style.display = 'none'; $('pull').style.display = 'none';
  msgEl.style.opacity = 0; renderHangar();
  if (window.SITE && SITE.onHangar) SITE.onHangar();
}
function showHelp() { S.help = true; if (!S.title) S.paused = true; $('help').style.display = 'flex'; }
function hideHelp() { S.help = false; $('help').style.display = 'none'; if (!S.title) { S.paused = false; msgEl.style.opacity = 0; } }

addEventListener('keydown', e => {
  if (!window.SITE || SITE.mode !== 'play') return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
  audioInit();
  if (S.help) { hideHelp(); return; }
  if (S.title) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') pickJet(-1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') pickJet(1);
    else if (e.code === 'Digit1') setDiff('easy'); else if (e.code === 'Digit2') setDiff('normal'); else if (e.code === 'Digit3') setDiff('ace');
    else if (e.code === 'KeyH') showHelp();
    else if (e.code === 'KeyN') toggleSound();
    else if (e.code === 'Enter' || e.code === 'Space') start();
    return;
  }
  if (S.paused) { if (e.code === 'KeyP' || e.code === 'Escape') { S.paused = false; msgEl.style.opacity = 0; } return; }
  if (e.repeat) return;
  keys[e.code] = true;
  switch (e.code) {
    case 'KeyM': case 'KeyX': case 'KeyK': fireMissile(); break;
    case 'KeyF': case 'KeyC': dropFlares(); break;
    case 'KeyQ': doRoll(-1); break;
    case 'KeyE': doRoll(1); break;
    case 'KeyR': startReload(true, true); break;
    case 'KeyP': case 'Escape': S.paused = true; showMsg('PAUSED', 999); break;
    case 'KeyH': showHelp(); break;
    case 'KeyB': toHangar(); break;
    case 'KeyI': S.invert = !S.invert; showMsg(S.invert ? 'DOWN CLIMBS (STICK)' : 'UP CLIMBS', 1.6); break;
    case 'KeyN': toggleSound(); break;
  }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; ptr.ldown = false; });
$('help').addEventListener('pointerdown', e => { e.preventDefault(); hideHelp(); });

cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') {
    if (touch.id === e.pointerId) {
      touch.nx = clamp((e.clientX - touch.ox) / 50, -1, 1); touch.ny = clamp((e.clientY - touch.oy) / 50, -1, 1);
      $('stick').firstElementChild.style.transform = `translate(${touch.nx * 35}px,${touch.ny * 35}px)`;
    }
    return;
  }
  ptr.nx = (e.clientX - innerWidth / 2) / (innerWidth * 0.32); ptr.ny = (e.clientY - innerHeight / 2) / (innerHeight * 0.32);
  ptr.moved = S.time; ptr.inside = true;
});
cv.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') ptr.inside = false; });
cv.addEventListener('pointerdown', e => {
  if (!window.SITE || SITE.mode !== 'play') return;
  audioInit();
  if (S.title || S.help) return;
  if (S.paused) { S.paused = false; msgEl.style.opacity = 0; return; }
  if (e.pointerType === 'touch') {
    if (touch.id === null) {
      touch.id = e.pointerId; touch.ox = e.clientX; touch.oy = e.clientY; touch.nx = touch.ny = 0;
      const st = $('stick'); st.style.display = 'block'; st.style.left = e.clientX + 'px'; st.style.top = e.clientY + 'px'; st.firstElementChild.style.transform = '';
    }
    return;
  }
  cv.setPointerCapture(e.pointerId);
  if (e.button === 0) ptr.ldown = true;
  if (e.button === 2) fireMissile();
});
const endTouch = e => { if (touch.id === e.pointerId) { touch.id = null; touch.nx = touch.ny = 0; $('stick').style.display = 'none'; } };
cv.addEventListener('pointerup', e => { if (e.pointerType === 'touch') { endTouch(e); return; } if (e.button === 0) ptr.ldown = false; });
cv.addEventListener('pointercancel', endTouch);
function hold(id, on, off) {
  const b = $(id);
  b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); audioInit(); on(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => { off && off(); });
}
hold('tGun', () => touch.gun = true, () => touch.gun = false);
hold('tBoost', () => touch.boost = true, () => touch.boost = false);
hold('tRoll', () => doRoll(touch.nx >= 0 ? 1 : -1));
hold('tMsl', () => fireMissile());
hold('tFlr', () => dropFlares());
$('helpBtn').addEventListener('click', e => { e.stopPropagation(); S.help ? hideHelp() : showHelp(); });
$('sndBtn').addEventListener('click', e => { e.stopPropagation(); audioInit(); toggleSound(); });
$('hangarBtn').addEventListener('click', e => { e.stopPropagation(); toHangar(); });
$('prev').addEventListener('click', () => { audioInit(); pickJet(-1); });
$('next').addEventListener('click', () => { audioInit(); pickJet(1); });
$('go').addEventListener('click', () => start());
document.querySelectorAll('.diff button').forEach(b => b.addEventListener('click', () => { audioInit(); setDiff(b.dataset.d); }));
function toggleSound() { AU.on = !AU.on; if (window.SITE && SITE.onSound) SITE.onSound(); $('sndBtn').style.opacity = AU.on ? 1 : 0.5; if (!S.title) showMsg(AU.on ? 'SOUND ON' : 'SOUND OFF', 1); }

const dz = v => Math.abs(v) < 0.12 ? 0 : clamp((v - Math.sign(v) * 0.12) / 0.88, -1, 1);
function steerX() {
  let s = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
  if (!s && touch.id !== null) s = dz(touch.nx);
  if (!s && !isTouch && ptr.inside && S.time - ptr.moved < 4) s = dz(ptr.nx);
  return s;
}
function steerY() { // +1 = climb. Default arcade: up climbs.
  let s = (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0);
  if (!s && touch.id !== null) s = -dz(touch.ny);
  if (!s && !isTouch && ptr.inside && S.time - ptr.moved < 4) s = -dz(ptr.ny);
  return S.invert ? -s : s;
}

/* ---------------- hangar UI ---------------- */
function pickJet(d) { S.jet = (S.jet + d + JETS.length) % JETS.length; player.M = MODELS[JETS[S.jet].id]; renderHangar(); SFX.pick(); }
function setDiff(d) { S.diff = d; renderHangar(); SFX.pick(); }
function renderHangar() {
  const J = JETS[S.jet];
  $('jname').textContent = J.name; $('jsub').textContent = `${J.origin} · ${J.role}`; $('jidx').textContent = `${S.jet + 1} / ${JETS.length}`;
  const rows = [['SPEED', J.st.speed], ['AGILITY', J.st.agility], ['ARMOUR', J.st.armor], ['FIREPOWER', J.st.fire], ['MISSILES', J.st.missiles]];
  $('stats').innerHTML = rows.map(([n, v]) => `<div class="st"><span>${n}</span><div>${Array.from({ length: 10 }, (_, i) => `<i class="seg ${i < v ? (v === 10 ? 'hi' : 'on') : ''}"></i>`).join('')}</div></div>`).join('');
  $('special').textContent = J.specialText;
  const fl = J.flares * (J.special === 'omni' ? 2 : 1);
  $('loadout').innerHTML = `<span>GUN</span> ${J.gun} x${J.ammo}<br><span>MSL</span> ${J.msl} x${J.mslN}<br><span>FLR</span> FLARES x${fl}`;
  document.querySelectorAll('.diff button').forEach(b => b.classList.toggle('on', b.dataset.d === S.diff));
}

/* ---------------- messages / hud ---------------- */
const msgEl = $('msg');
function showMsg(t, dur) { msgEl.textContent = t; msgEl.style.opacity = 1; S.msgT = dur; }
const pips = (n, max, cls, sm) => Array.from({ length: max }, (_, i) => `<i class="pip ${sm ? 'sm ' : ''}${i < n ? cls || '' : 'off'}"></i>`).join('');
function updateHUD() {
  const hullN = Math.ceil(S.hull - 0.01), gunSeg = S.reloadGun > 0 ? -1 : Math.ceil(S.ammo / PS.ammo * 10);
  const key = [S.wave, S.kills, S.lives, hullN, gunSeg, S.msl, S.reloadMsl > 0, S.flares].join('|');
  if (key === S.hud) return; S.hud = key;
  $('wave').textContent = S.wave; $('kills').textContent = String(S.kills).padStart(2, '0');
  $('lives').textContent = S.lives === Infinity ? '∞' : S.lives;
  $('hull').innerHTML = pips(hullN, PS.hull, hullN <= 2 ? 'red' : '');
  $('ammo').innerHTML = gunSeg < 0 ? '<b>RELOAD</b>' : pips(gunSeg, 10);
  $('msl').innerHTML = S.reloadMsl > 0 ? '<b>RLD</b>' : pips(S.msl, PS.msl);
  $('flr').innerHTML = PS.flares > 12 ? `<b>${String(S.flares).padStart(2, '0')}</b>` : pips(S.flares, PS.flares);
}

/* ---------------- combat ---------------- */
function startReload(gun, msl) {
  if (gun && S.reloadGun <= 0 && S.ammo < PS.ammo) { S.reloadGun = PS.reload; S.ammo = 0; }
  if (msl && S.reloadMsl <= 0 && S.msl < PS.msl) { S.reloadMsl = PS.reload; S.msl = 0; }
}
function fireCannon(j, B, enemy) {
  const sp = 540;
  let dx = B.Fx, dy = B.Fy, dzv = B.Fz;
  const t = enemy ? player : (S.lockTarget || nearestAhead(0.2));
  if (t && (enemy || t.alive)) {
    const tx = wrapD(t.x - j.x), ty = wrapD(t.y - j.y), tz = t.z - j.z, d = Math.hypot(tx, ty, tz), lead = d / sp;
    const ax = tx + t.vx * lead, ay = ty + t.vy * lead, az = tz + t.vz * lead, ad = Math.hypot(ax, ay, az);
    const dot = (ax * dx + ay * dy + az * dzv) / ad;
    if (dot > (enemy ? 0.985 : D().assist)) { const k = enemy ? 0.55 : 0.9; dx = lerp(dx, ax / ad, k); dy = lerp(dy, ay / ad, k); dzv = lerp(dzv, az / ad, k); }
  }
  const spread = enemy ? D().eSpread : 0.007;
  dx += rnd(-spread, spread); dy += rnd(-spread, spread); dzv += rnd(-spread, spread);
  const l = Math.hypot(dx, dy, dzv), side = (j.burst++ & 1) ? 1 : -1, M = j.M, off = M.span * 0.18;
  bullets.push({ x: j.x + B.Rx * side * off + B.Fx * M.len * 0.35, y: j.y + B.Ry * side * off + B.Fy * M.len * 0.35, z: j.z + B.Rz * side * off + B.Fz * M.len * 0.35,
    vx: dx / l * sp + j.vx, vy: dy / l * sp + j.vy, vz: dzv / l * sp + j.vz, life: 1.1, enemy, dmg: enemy ? D().eDmg * (j.ace ? 1.3 : 1) : PS.gunDmg });
}
function nearestAhead(maxAng) {
  const B = basis(player); let best = null, bestA = maxAng;
  for (const e of enemies) {
    if (!e.alive) continue;
    const dx = wrapD(e.x - player.x), dy = wrapD(e.y - player.y), dzv = e.z - player.z, d = Math.hypot(dx, dy, dzv);
    if (d > PS.lockRange) continue;
    const a = Math.acos(clamp((dx * B.Fx + dy * B.Fy + dzv * B.Fz) / d, -1, 1));
    if (a < bestA) { bestA = a; best = e; }
  }
  return best;
}
function fireMissile() {
  if (S.title || !player.alive || S.paused) return;
  if (S.reloadMsl > 0 || S.msl <= 0) { SFX.beep(180); return; }
  S.msl--; if (S.msl === 0) startReload(false, true);
  const B = basis(player), side = (S.msl & 1) ? 1 : -1, off = player.M.span * 0.3;
  missiles.push({ x: player.x + B.Rx * side * off - B.Ux * 0.6, y: player.y + B.Ry * side * off - B.Uy * 0.6, z: player.z + B.Rz * side * off - B.Uz * 0.6,
    vx: player.vx, vy: player.vy, vz: player.vz - 6, sp: player.speed, target: S.locked ? S.lockTarget : null, life: 6, enemy: false, smokeT: 0, armed: 0.25 });
  SFX.missile();
  if (!S.locked) showMsg('NO LOCK - FIRED STRAIGHT', 1);
}
function enemyMissile(e) {
  const B = basis(e);
  missiles.push({ x: e.x - B.Ux, y: e.y - B.Uy, z: e.z - B.Uz, vx: e.vx, vy: e.vy, vz: e.vz, sp: e.speed, target: player, life: 7, enemy: true, smokeT: 0, armed: 0.3 });
  const d = Math.hypot(wrapD(e.x - player.x), wrapD(e.y - player.y));
  sfxNoise(0.8, 1600, 300, clamp(0.3 - d / 3000, 0.04, 0.25), 'bandpass');
}
function dropFlares() {
  if (S.title || !player.alive || S.paused || S.flareCd > 0) return;
  if (S.flares <= 0) { SFX.beep(180); return; }
  S.flares--; S.flareCd = 0.7; SFX.flare();
  const B = basis(player);
  for (let i = 0; i < 8; i++) {
    const s = i & 1 ? 1 : -1;
    parts.push({ x: player.x - B.Fx * 2, y: player.y - B.Fy * 2, z: player.z - 0.5, vx: player.vx * 0.5 + B.Rx * s * rnd(10, 26) - B.Fx * 15, vy: player.vy * 0.5 + B.Ry * s * rnd(10, 26) - B.Fy * 15,
      vz: rnd(-8, 6), life: rnd(1.6, 2.4), max: 2.4, size: 0.55, type: 'flare' });
  }
  let n = 0;
  for (const m of missiles) if (m.enemy && m.target === player) {
    const d = Math.hypot(wrapD(m.x - player.x), wrapD(m.y - player.y), m.z - player.z);
    if (d < 700) { m.target = null; m.life = Math.min(m.life, 1.2); n++; }
  }
  if (n) showMsg('MISSILE FOOLED', 1.2);
}
function doRoll(dir) {
  if (S.title || !player.alive || player.rollT > 0 || S.paused) return;
  player.rollDur = PS.rollTime; player.rollT = PS.rollTime; player.rollDir = dir; SFX.roll();
  let dodged = false;
  for (const m of missiles) if (m.enemy && m.target === player) {
    const d = Math.hypot(wrapD(m.x - player.x), wrapD(m.y - player.y), m.z - player.z);
    if (d < 170) { m.target = null; dodged = true; }
  }
  if (dodged) { S.slow = 1.2; showMsg('DODGED', 1.2); }
}
function explode(x, y, z, big) {
  const n = big ? 60 : 26;
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, b = rnd(-1, 1), sp = rnd(8, big ? 50 : 32), c = Math.sqrt(1 - b * b);
    parts.push({ x, y, z, vx: Math.cos(a) * c * sp, vy: Math.sin(a) * c * sp, vz: b * sp + 6, life: rnd(0.5, 1.3), max: 1.3, size: rnd(0.6, 1.5) * (big ? 1.3 : 1), type: 'fire' });
  }
  for (let i = 0; i < (big ? 16 : 7); i++) parts.push({ x: x + rnd(-2, 2), y: y + rnd(-2, 2), z: z + rnd(-2, 2), vx: rnd(-6, 6), vy: rnd(-6, 6), vz: rnd(2, 10), life: rnd(1.5, 3), max: 3, size: rnd(1.4, 2.8), type: 'smoke' });
  for (let i = 0; i < (big ? 14 : 5); i++) parts.push({ x, y, z, vx: rnd(-40, 40), vy: rnd(-40, 40), vz: rnd(10, 45), life: rnd(1, 2), max: 2, size: 0.4, type: 'debris' });
  parts.push({ x, y, z, vx: 0, vy: 0, vz: 0, life: 0.35, max: 0.35, size: big ? 1 : 0.6, type: 'ring' });
  parts.push({ x, y, z, vx: 0, vy: 0, vz: 0, life: 0.18, max: 0.18, size: big ? 4.5 : 2.5, type: 'flash' });
  const d = Math.hypot(wrapD(x - player.x), wrapD(y - player.y), z - player.z);
  S.shake = Math.max(S.shake, clamp((big ? 1.6 : 0.9) - d / 300, 0, 1.6));
  S.flash = Math.max(S.flash, clamp(0.5 - d / 400, 0, 0.5));
  SFX.boom(big, d);
}
function killPlayer(reason) {
  if (!player.alive) return;
  player.alive = false; S.dead = true; S.deadT = 3.4; player.trail = [];
  explode(player.x, player.y, player.z, true);
  const B = basis(player);
  pilot = { x: player.x, y: player.y, z: player.z + 1, vx: player.vx * 0.3 + B.Ux * 8, vy: player.vy * 0.3 + B.Uy * 8, vz: 32, t: 0, chute: false };
  S.deathCam = { x: player.x, y: player.y, z: player.z };
  if (S.lives !== Infinity) S.lives--;
  if (S.kills > S.best) { S.best = S.kills; try { localStorage.setItem('fly_best', S.best); } catch (e) {} }
  if (S.lives <= 0) { S.gameOver = true; S.deadT = 4.5; showMsg(`${reason}\nGAME OVER\n${S.kills} KILLS · WAVE ${S.wave} · BEST ${S.best}`, 4.4); }
  else showMsg(`${reason}\nEJECTED${S.lives !== Infinity ? `\n${S.lives} LI${S.lives === 1 ? 'FE' : 'VES'} LEFT` : ''}`, 3.2);
}
function destroyEnemy(e) {
  e.alive = false; e.wreck = true; e.wreckT = 0;
  explode(e.x, e.y, e.z, false);
  if (!S.title) { S.kills++; showMsg(e.ace ? 'ACE DOWN!' : 'SPLASH ONE', 1.4); }
  if (S.lockTarget === e) { S.lockTarget = null; S.locked = false; S.lockT = 0; }
}

/* ---------------- update ---------------- */
function moveJet(j, dt) {
  const cp = Math.cos(j.pitch);
  j.vx = Math.cos(j.yaw) * cp * j.speed; j.vy = Math.sin(j.yaw) * cp * j.speed; j.vz = Math.sin(j.pitch) * j.speed;
  j.x = wrapC(j.x + j.vx * dt); j.y = wrapC(j.y + j.vy * dt); j.z += j.vz * dt;
  if (j.rollT > 0) {
    j.rollT -= dt; const p = clamp(1 - j.rollT / j.rollDur, 0, 1), e = p * p * (3 - 2 * p);
    j.roll = j.rollDir * TAU * e;
    const k = j.rollDir * 26 * dt * Math.sin(p * Math.PI);
    j.x = wrapC(j.x + Math.sin(j.yaw) * k); j.y = wrapC(j.y - Math.cos(j.yaw) * k);
    if (j.rollT <= 0) { j.roll = 0; j.rollT = 0; }
  }
  j.trailT -= dt;
  if (j.trailT <= 0) {
    j.trailT = 0.035; const B = basis(j);
    j.trail.push([local(j, B, j.M.tips[0]), local(j, B, j.M.tips[1])]);
    if (j.trail.length > (j.isPlayer ? 70 : 34)) j.trail.shift();
  }
}
function updatePlayer(dt) {
  const j = player;
  let sx, sy, boost;
  if (S.title) {
    const at = window.ATTRACT ? ATTRACT(j) : null;
    sx = at ? at.sx : Math.sin(S.time * 0.17) * 0.35 + Math.sin(S.time * 0.05) * 0.25;
    sy = clamp((46 - (j.z - groundAt(j.x, j.y) * 0.5)) / 30, -0.5, 0.5);
    boost = false;
  } else {
    sx = steerX(); sy = steerY();
    boost = keys.ShiftLeft || keys.ShiftRight || touch.boost;
  }
  const ps = PS || { speed: 92, boost: 1.8, turn: 1.25, bank: 52 * DEG, spool: 1.6 };
  j.thrust = lerp(j.thrust, boost ? 1 : 0, Math.min(1, dt * 4));
  j.speed = lerp(j.speed, ps.speed * (boost ? ps.boost : 1), Math.min(1, dt * ps.spool));
  j.bank = lerp(j.bank, sx * ps.bank, Math.min(1, dt * 4));
  j.yaw -= ps.turn * (j.bank / ps.bank) * dt * (0.85 + 0.15 * j.speed / ps.speed);
  j.pitch = lerp(j.pitch, sy * 0.62, Math.min(1, dt * (sy ? 2.2 : 1.2)));
  if (j.z > 600) { j.z = 600; j.pitch = Math.min(j.pitch, 0); }
  moveJet(j, dt);
  const g = groundAt(j.x, j.y), clear = 3;
  const crash = S.title ? 0 : D().crash;
  if (j.z < g + clear) {
    if ((crash === 1 && j.pitch < -0.33) || (crash === 2 && j.pitch < -0.12)) { j.z = g + 1; killPlayer('CRASHED'); return; }
    j.z = g + clear; if (j.pitch < 0) j.pitch *= 0.6;
  }
  // wing vapour in hard turns, spray when skimming water
  if (Math.abs(sx) > 0.85 && R() < 0.5) {
    const B = basis(j), tip = j.M.tips[R() < 0.5 ? 0 : 1], w = local(j, B, { x: tip.x * 0.7, y: tip.y, z: tip.z + 0.2 });
    parts.push({ x: w.x, y: w.y, z: w.z, vx: j.vx * 0.85, vy: j.vy * 0.85, vz: j.vz * 0.85, life: 0.3, max: 0.3, size: 0.45, type: 'vapor' });
  }
  if (j.z - g < 9 && SEA[tidx(j.x, j.y)] && R() < 0.8) {
    const B = basis(j);
    parts.push({ x: j.x - B.Fx * 4 + rnd(-1.5, 1.5), y: j.y - B.Fy * 4 + rnd(-1.5, 1.5), z: 0.3, vx: rnd(-6, 6) - B.Fx * 10, vy: rnd(-6, 6) - B.Fy * 10, vz: rnd(4, 12), life: rnd(0.4, 0.9), max: 0.9, size: rnd(0.4, 0.8), type: 'spray' });
  }
  if (S.title) return;
  const pull = crash > 0 && j.z - g < 25 && j.pitch < -0.15;
  $('pull').style.display = pull && (S.time * 4 | 0) % 2 === 0 ? 'block' : 'none';
  if (pull && Math.floor(S.time * 4) !== Math.floor((S.time - dt) * 4)) SFX.beep(520, 0.1);
  if (S.reloadGun > 0) { S.reloadGun -= dt; if (S.reloadGun <= 0) { S.reloadGun = 0; S.ammo = PS.ammo; } }
  if (S.reloadMsl > 0) { S.reloadMsl -= dt; if (S.reloadMsl <= 0) { S.reloadMsl = 0; S.msl = PS.msl; } }
  S.flareCd -= dt; S.flareRegen += dt;
  if (S.flareRegen > 8) { S.flareRegen = 0; if (S.flares < PS.flares) S.flares++; }
  if (S.time - S.lastHit > 4 && S.hull < PS.hull) S.hull = Math.min(PS.hull, S.hull + PS.regen * dt);
  j.fireCd -= dt;
  const gun = keys.Space || keys.KeyZ || keys.KeyJ || keys.ControlLeft || ptr.ldown || touch.gun;
  if (gun && j.fireCd <= 0 && S.reloadGun <= 0 && S.ammo > 0) {
    j.fireCd = PS.gunInt; S.ammo--; fireCannon(j, basis(j), false); SFX.gun();
    if (S.ammo <= 0) startReload(true, false);
  }
  let t = nearestAhead(PS.lockCone);
  const cur = S.lockTarget;
  if (cur && cur.alive && cur !== t) {
    const B = basis(j), dx = wrapD(cur.x - j.x), dy = wrapD(cur.y - j.y), dzv = cur.z - j.z, d = Math.hypot(dx, dy, dzv);
    if (d < PS.lockRange * 1.1 && (dx * B.Fx + dy * B.Fy + dzv * B.Fz) / d > Math.cos(PS.lockCone + 0.1)) t = cur;
  }
  if (t && t === S.lockTarget) {
    const before = S.lockT; S.lockT += dt;
    if (!S.locked && S.lockT > PS.lock) { S.locked = true; SFX.beep(1320); }
    else if (!S.locked && Math.floor(before * 8) !== Math.floor(S.lockT * 8)) SFX.beep(880);
  } else { S.lockTarget = t; S.lockT = 0; S.locked = false; }
}
function updateEnemy(e, dt) {
  if (e.wreck) {
    e.wreckT += dt; e.vz -= 26 * dt; e.spin += dt * 5 * e.side;
    e.x = wrapC(e.x + e.vx * dt); e.y = wrapC(e.y + e.vy * dt); e.z += e.vz * dt;
    e.pitch = Math.atan2(e.vz, Math.hypot(e.vx, e.vy)); e.yaw = Math.atan2(e.vy, e.vx);
    if (R() < 0.9) parts.push({ x: e.x + rnd(-0.6, 0.6), y: e.y + rnd(-0.6, 0.6), z: e.z, vx: rnd(-3, 3), vy: rnd(-3, 3), vz: rnd(0, 4), life: rnd(0.3, 0.7), max: 0.7, size: rnd(0.6, 1.1), type: 'fire' });
    if (R() < 0.7) parts.push({ x: e.x, y: e.y, z: e.z, vx: rnd(-2, 2), vy: rnd(-2, 2), vz: rnd(1, 4), life: rnd(1.4, 2.6), max: 2.6, size: rnd(1, 1.8), type: 'smoke' });
    const g = groundAt(e.x, e.y);
    if (e.z <= g + 0.5 || e.wreckT > 8) {
      e.wreck = false; explode(e.x, e.y, Math.max(g, e.z), true);
      if (SEA[tidx(e.x, e.y)]) for (let i = 0; i < 40; i++) parts.push({ x: e.x, y: e.y, z: 0.5, vx: rnd(-14, 14), vy: rnd(-14, 14), vz: rnd(15, 45), life: rnd(0.8, 1.6), max: 1.6, size: rnd(0.6, 1.2), type: 'spray' });
    }
    return;
  }
  if (!e.alive) return;
  const p = player, Df = D(), pf = Math.cos(p.yaw), ps = Math.sin(p.yaw);
  const dxp = wrapD(p.x - e.x), dyp = wrapD(p.y - e.y), dist = Math.hypot(dxp, dyp);
  let tx, ty, tz;
  if (!p.alive) { tx = e.x + Math.cos(e.yaw + 0.4) * 100; ty = e.y + Math.sin(e.yaw + 0.4) * 100; tz = 70 + e.altOff; }
  else if (dist > 650) { tx = e.x + dxp; ty = e.y + dyp; tz = p.z + e.altOff; }
  else {
    tx = e.x + dxp - pf * 60 + ps * e.side * 35; ty = e.y + dyp - ps * 60 - pf * e.side * 35; tz = p.z + e.altOff * 0.5;
    if (dist < 70) { tx = e.x + dxp + ps * e.side * 120; ty = e.y + dyp - pf * e.side * 120; }
  }
  const want = Math.atan2(ty - e.y, tx - e.x), d = angDiff(e.yaw, want);
  e.yaw += clamp(d, -1, 1) * 1.05 * Df.eTurn * (e.ace ? 1.15 : 1) * dt;
  e.bank = lerp(e.bank, clamp(-d * 1.6, -1.0, 1.0), Math.min(1, dt * 3));
  const g = Math.max(groundAt(e.x, e.y), groundAt(e.x + Math.cos(e.yaw) * 40, e.y + Math.sin(e.yaw) * 40));
  tz = clamp(tz, g + 16, 420);
  const hd = Math.max(40, Math.hypot(tx - e.x, ty - e.y));
  e.pitch = lerp(e.pitch, clamp(Math.atan2(tz - e.z, hd), -0.45, 0.45), Math.min(1, dt * 1.5));
  const behind = (dxp * pf + dyp * ps) > 0, base = (PS ? PS.speed : 92) * Df.eSpeed * (e.ace ? 1.1 : 1);
  e.speed = lerp(e.speed, dist > 500 ? base * 1.45 : behind && dist < 160 ? p.speed * 0.95 : base * 1.05, Math.min(1, dt * 0.8));
  e.thrust = e.speed > base * 1.2 ? 1 : 0.25;
  if (e.rollT <= 0 && R() < dt * 0.03) { e.rollT = e.rollDur = 0.6; e.rollDir = R() < 0.5 ? -1 : 1; }
  moveJet(e, dt);
  const gg = groundAt(e.x, e.y); if (e.z < gg + 8) e.z = gg + 8;
  if (!p.alive) return;
  const B = basis(e), dzp = p.z - e.z, d3 = Math.hypot(dxp, dyp, dzp), aim = (dxp * B.Fx + dyp * B.Fy + dzp * B.Fz) / d3;
  e.fireCd -= dt; e.mslCd -= dt;
  const cone = Df.eCone + (PS.stealth ? 0.003 : 0) - (e.ace ? 0.004 : 0);
  if (e.fireCd <= 0 && d3 < 420 && aim > cone) {
    fireCannon(e, B, true); SFX.enemyGun(d3);
    e.burstN++;
    if (e.burstN >= (e.ace ? 9 : 6)) { e.burstN = 0; e.fireCd = rnd(1.6, 2.8) * (e.ace ? 0.7 : 1); } else e.fireCd = 0.09;
  }
  if (e.mslCd <= 0 && d3 < 900 && d3 > 120 && aim > 0.9 && !missiles.some(m => m.enemy && m.target === player)) {
    const cd = Df.eMslCd; e.mslCd = rnd(cd[0], cd[1]) * (PS.stealth ? 1.6 : 1) * (e.ace ? 0.6 : 1); enemyMissile(e);
  }
}
function hitTest(o, tx, ty, tz, r) {
  const dx = wrapD(tx - o.x), dy = wrapD(ty - o.y), dzv = tz - o.z;
  const vx = o.vx * LAST_DT, vy = o.vy * LAST_DT, vz = o.vz * LAST_DT, vv = vx * vx + vy * vy + vz * vz;
  const t = vv > 0 ? clamp(-(dx * vx + dy * vy + dzv * vz) / vv, 0, 1) : 0;
  const ex = dx + vx * t, ey = dy + vy * t, ez = dzv + vz * t;
  return ex * ex + ey * ey + ez * ez < r * r;
}
let LAST_DT = 0.016;
function damagePlayer(amount) {
  if (S.title) return;
  S.hull -= amount; S.lastHit = S.time; SFX.hit(); S.shake = Math.max(S.shake, 0.4); player.flash = 0.08;
  if (S.hull <= 0) killPlayer('SHOT DOWN');
}
function update(dt) {
  LAST_DT = dt; S.time += dt; shimmer += dt * 2.2;
  if (S.msgT > 0 && S.msgT < 100) { S.msgT -= dt; if (S.msgT <= 0) msgEl.style.opacity = 0; }
  if (player.alive) updatePlayer(dt);
  else {
    S.deadT -= dt;
    if (pilot) {
      pilot.t += dt; pilot.vz -= (pilot.chute ? 4 : 30) * dt;
      if (pilot.chute) { pilot.vz = Math.max(pilot.vz, -5); pilot.vx *= 0.98; pilot.vy *= 0.98; }
      if (pilot.t > 0.9) pilot.chute = true;
      pilot.x = wrapC(pilot.x + pilot.vx * dt); pilot.y = wrapC(pilot.y + pilot.vy * dt); pilot.z = Math.max(groundAt(pilot.x, pilot.y) + 1, pilot.z + pilot.vz * dt);
    }
    if (S.deadT <= 0) {
      if (S.gameOver) { toHangar(); return; }
      S.dead = false;
      resetPlayer(pilot ? pilot.x : player.x, pilot ? pilot.y : player.y, player.yaw);
      pilot = null; showMsg('NEW JET · BACK IN THE FIGHT', 2);
    }
  }
  for (const e of enemies) updateEnemy(e, dt);
  // waves
  if (!S.title && player.alive) {
    if (S.waveT > 0) { S.waveT -= dt; if (S.waveT <= 0) startWave(S.wave + 1); }
    else if (enemies.length && enemies.every(e => !e.alive && !e.wreck)) {
      S.waveT = 3.5; S.hull = PS.hull; S.ammo = PS.ammo; S.msl = PS.msl; S.reloadGun = S.reloadMsl = 0; S.flares = PS.flares;
      showMsg(`WAVE ${S.wave} CLEAR!\nREARMED + REPAIRED`, 3);
      if (S.kills > S.best) { S.best = S.kills; try { localStorage.setItem('fly_best', S.best); } catch (e) {} }
    }
  }
  // bullets
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x = wrapC(b.x + b.vx * dt); b.y = wrapC(b.y + b.vy * dt); b.z += b.vz * dt; b.life -= dt;
    let dead = b.life <= 0;
    const g = groundAt(b.x, b.y);
    if (!dead && b.z < g) { dead = true; parts.push({ x: b.x, y: b.y, z: g + 0.3, vx: 0, vy: 0, vz: 6, life: 0.4, max: 0.4, size: 0.6, type: SEA[tidx(b.x, b.y)] ? 'spray' : 'smoke' }); }
    if (!dead && !b.enemy) {
      for (const e of enemies) if (e.alive && hitTest(b, e.x, e.y, e.z, Math.max(3.2, e.M.len * 0.45))) {
        dead = true; e.hp -= b.dmg; e.flash = 0.06;
        parts.push({ x: b.x, y: b.y, z: b.z, vx: rnd(-8, 8), vy: rnd(-8, 8), vz: rnd(0, 10), life: 0.25, max: 0.25, size: 0.5, type: 'spark' });
        if (e.hp <= 0) destroyEnemy(e);
        break;
      }
    } else if (!dead && b.enemy && player.alive && hitTest(b, player.x, player.y, player.z, PS.hitR) && player.rollT <= 0) {
      dead = true; damagePlayer(b.dmg);
      parts.push({ x: player.x, y: player.y, z: player.z, vx: rnd(-8, 8), vy: rnd(-8, 8), vz: rnd(0, 10), life: 0.3, max: 0.3, size: 0.5, type: 'spark' });
    }
    if (dead) bullets.splice(i, 1);
  }
  // missiles
  let warn = false;
  for (let i = missiles.length - 1; i >= 0; i--) {
    const m = missiles[i];
    m.life -= dt; m.armed -= dt;
    m.sp = Math.min(m.enemy ? 175 : 260, m.sp + 160 * dt);
    let vx = m.vx, vy = m.vy, vz = m.vz, vl = Math.hypot(vx, vy, vz) || 1; vx /= vl; vy /= vl; vz /= vl;
    const t = m.target;
    if (t && t.alive) {
      const dx = wrapD(t.x - m.x), dy = wrapD(t.y - m.y), dzv = t.z - m.z, d = Math.hypot(dx, dy, dzv), lead = d / m.sp * 0.6;
      const ax = dx + t.vx * lead, ay = dy + t.vy * lead, az = dzv + t.vz * lead, al = Math.hypot(ax, ay, az) || 1;
      const k = Math.min(1, dt * (m.enemy ? D().eMslTurn : 3.6));
      vx = lerp(vx, ax / al, k); vy = lerp(vy, ay / al, k); vz = lerp(vz, az / al, k);
      vl = Math.hypot(vx, vy, vz); vx /= vl; vy /= vl; vz /= vl;
      if (m.enemy) warn = true;
    }
    m.vx = vx * m.sp; m.vy = vy * m.sp; m.vz = vz * m.sp;
    m.x = wrapC(m.x + m.vx * dt); m.y = wrapC(m.y + m.vy * dt); m.z += m.vz * dt;
    m.smokeT -= dt;
    if (m.smokeT <= 0) { m.smokeT = 0.018; parts.push({ x: m.x, y: m.y, z: m.z, vx: rnd(-1, 1), vy: rnd(-1, 1), vz: rnd(0, 2), life: rnd(0.9, 1.6), max: 1.6, size: 0.7, type: 'smoke' }); }
    let boom = m.life <= 0 || m.z < groundAt(m.x, m.y);
    if (!boom && m.armed <= 0) {
      if (m.enemy) {
        if (player.alive && hitTest(m, player.x, player.y, player.z, 5)) {
          boom = true;
          if (player.rollT > 0) showMsg('DODGED', 1); else damagePlayer(D().eMsl);
        }
      } else for (const e of enemies) if (e.alive && hitTest(m, e.x, e.y, e.z, 6)) { boom = true; e.hp -= 6; if (e.hp <= 0) destroyEnemy(e); else e.flash = 0.1; break; }
    }
    if (boom) { explode(m.x, m.y, m.z, false); missiles.splice(i, 1); }
  }
  S.warnT = warn ? S.warnT + dt : 0;
  if (warn && Math.floor(S.warnT * 4) !== Math.floor((S.warnT - dt) * 4)) SFX.beep(1600);
  $('warn').style.display = warn && (S.warnT * 4 | 0) % 2 === 0 ? 'block' : 'none';
  // particles
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; }
    p.x = wrapC(p.x + p.vx * dt); p.y = wrapC(p.y + p.vy * dt); p.z += p.vz * dt;
    const drag = Math.pow(p.type === 'smoke' ? 0.9 : 0.96, dt * 60); p.vx *= drag; p.vy *= drag; p.vz *= drag;
    if (p.type === 'debris' || p.type === 'spray') p.vz -= 30 * dt;
    if (p.type === 'flare') { p.vz -= 6 * dt; if (R() < 0.5) parts.push({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 1, life: 0.8, max: 0.8, size: 0.5, type: 'smoke' }); }
    if (p.type === 'smoke') p.size += dt * 0.9;
    if (p.type === 'ring') p.size += dt * 60;
  }
  if (parts.length > 1600) parts.splice(0, parts.length - 1600);
  S.shake = Math.max(0, S.shake - dt * 2.2); S.flash = Math.max(0, S.flash - dt * 2.5);
  for (const e of enemies) e.flash = Math.max(0, e.flash - dt);
  player.flash = Math.max(0, player.flash - dt);
}

/* ---------------- camera (third person only) ---------------- */
function setupCamera(dt) {
  const j = player, wide = BW > BH * 1.2;
  cam.cx = S.title && wide ? BW * 0.64 : BW * 0.5;
  cam.F = F;
  if (!player.alive && S.deathCam) {
    const p = pilot || S.deathCam;
    S.camYaw += angDiff(S.camYaw, Math.atan2(wrapD(p.y - S.deathCam.y), wrapD(p.x - S.deathCam.x)) || S.camYaw) * Math.min(1, dt * 2);
    cam.x = S.deathCam.x - Math.cos(S.camYaw) * 40; cam.y = S.deathCam.y - Math.sin(S.camYaw) * 40; cam.z = S.deathCam.z + 14;
    cam.yaw = S.camYaw;
    const dp = Math.hypot(wrapD(p.x - cam.x), wrapD(p.y - cam.y));
    cam.horizon = BH * 0.48 - cam.F * ((p.z - cam.z) / Math.max(20, dp)) * 0.7; cam.shear = 0;
  } else {
    const len = j.M.len;
    let dist, el, tyaw;
    if (S.title) { tyaw = j.yaw + 0.35 + Math.sin(S.time * 0.21) * 1.05; dist = len * 2.0 + 5; el = 10 * DEG; S.camYaw += angDiff(S.camYaw, tyaw) * Math.min(1, dt * 1.5); }
    else { dist = len * 2.35 + 4; el = 13 * DEG; S.camYaw += angDiff(S.camYaw, j.yaw) * Math.min(1, dt * 2.6); }
    const back = dist * Math.cos(el);
    cam.x = j.x - Math.cos(S.camYaw) * back; cam.y = j.y - Math.sin(S.camYaw) * back;
    cam.z = j.z + dist * Math.sin(el) - Math.sin(j.pitch) * back * 0.85;
    cam.yaw = S.camYaw;
    cam.horizon = (S.title ? (wide ? BH * 0.47 : BH * 0.3) : BH * 0.44) + cam.F * Math.tan(j.pitch * 0.55);
    cam.shear = -Math.tan(j.bank * 0.18);
  }
  const gz = groundAt(cam.x, cam.y) + 1.5; if (cam.z < gz) cam.z = gz;
  cam.fx = Math.cos(cam.yaw); cam.fy = Math.sin(cam.yaw); cam.rx = Math.sin(cam.yaw); cam.ry = -Math.cos(cam.yaw);
  if (S.shake > 0) { const s = S.shake * 2.2; cam.horizon += rnd(-s, s); }
}

/* ---------------- object drawing ---------------- */
const OL = hex(0x15171d);
function drawJet(j, maskId) {
  if (!j.alive && !j.wreck) return;
  const B = basis(j), M = j.M;
  if (!project(j.x, j.y, j.z)) return;
  if (P.x < -300 || P.x > BW + 300 || P.y < -300 || P.y > BH + 300) return;
  const sc = P.s, vsz = M.VS * sc, size = Math.max(1, Math.ceil(vsz * 1.15));
  const stride = vsz < 0.35 ? 4 : vsz < 0.7 ? 2 : 1;
  const flash = j.flash > 0, dark = j.wreck, blink = (S.time * 1.6 % 1) < 0.18;
  const lx = B.Rx * SUN[0] + B.Ry * SUN[1] + B.Rz * SUN[2], ly = B.Fx * SUN[0] + B.Fy * SUN[1] + B.Fz * SUN[2], lz = B.Ux * SUN[0] + B.Uy * SUN[1] + B.Uz * SUN[2];
  const V = M.vox;
  for (let k = 0; k < V.length; k += stride) {
    const v = V[k];
    if (!project(j.x + B.Rx * v.x + B.Fx * v.y + B.Ux * v.z, j.y + B.Ry * v.x + B.Fy * v.y + B.Uy * v.z, j.z + B.Rz * v.x + B.Fz * v.y + B.Uz * v.z)) continue;
    const nl = v.nx * lx + v.ny * ly + v.nz * lz;
    let lv = nl > 0.55 ? 3 : nl > 0.15 ? 2 : nl > -0.3 ? 1 : 0;
    if (dark) lv = Math.max(0, lv - 2);
    let col = flash ? 0xffffffff : v.sh[lv];
    if (v.em && blink && !dark) col = v.em === 1 ? 0xff6a6aff : 0xff9cff9c;
    if (v.glint && lv >= 2 && !dark) col = 0xffffffff;
    splat(P.x, P.y, P.z, size, col, maskId);
  }
  if (j.wreck) return;
  const fl = 0.25 + j.thrust * 0.9;
  for (const n of M.nozzles) {
    const len = Math.round(2 + fl * 7 + R() * 2);
    for (let q = 0; q < len; q++) {
      const t = q / Math.max(1, len - 1);
      const w = local(j, B, { x: n.x + rnd(-0.06, 0.06), y: n.y - q * M.VS * 1.1, z: n.z + rnd(-0.06, 0.06) });
      if (!project(w.x, w.y, w.z)) continue;
      // shock diamonds when the afterburner is lit
      const diamond = j.thrust > 0.5 && (q % 3 === 1);
      const col = diamond ? 0xfffff4e0 : t < 0.25 ? 0xffd9fbff : t < 0.55 ? 0xff3ac8ff : 0xff1058f0;
      splat(P.x, P.y, P.z, Math.max(1, Math.ceil(M.VS * P.s * (1.5 - t * 0.7) * (diamond ? 1.3 : 1))), col, 0);
    }
  }
}
function drawJetShadow(j) {
  if (!j.alive) return;
  const g0 = Math.max(0, groundAt(j.x, j.y)), hgt = j.z - g0;
  if (hgt > 70) return;
  // the sun sits behind the chase camera, so the shadow falls ahead of the jet where you can see it
  const f = clamp(0.42 + hgt / 130, 0.42, 0.85), B = basis(j), V = j.M.vox, off = hgt * 1.2, ox = cam.fx * off, oy = cam.fy * off;
  for (let k = 0; k < V.length; k += 2) {
    const v = V[k];
    const wx = j.x + B.Rx * v.x + B.Fx * v.y + B.Ux * v.z + ox, wy = j.y + B.Ry * v.x + B.Fy * v.y + B.Uy * v.z + oy;
    const gz = Math.max(0, groundAt(wx, wy));
    if (!project(wx, wy, gz + 0.1)) continue;
    const size = Math.max(1, Math.ceil(j.M.VS * P.s * 1.6));
    const x0 = Math.max(0, Math.floor(P.x - size / 2)), y0 = Math.max(0, Math.floor(P.y - size / 2)), x1 = Math.min(BW, x0 + size), y1 = Math.min(BH, y0 + size);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * BW + x; if (SMASK[i] || DEP[i] > 1e8 || DEP[i] < P.z - 3) continue;
      SMASK[i] = 1; BUF[i] = shade(BUF[i], f);
    }
  }
}
function outlinePass(id) {
  const W = BW, H = BH;
  for (let y = 1; y < H - 1; y++) {
    let i = y * W + 1;
    for (let x = 1; x < W - 1; x++, i++) {
      if (MASK[i] === id) continue;
      const a = MASK[i - 1] === id, b = MASK[i + 1] === id, c = MASK[i - W] === id, d = MASK[i + W] === id;
      if (a || b || c || d) { const j = a ? i - 1 : b ? i + 1 : c ? i - W : i + W; if (DEP[i] >= DEP[j]) { BUF[i] = OL; MASK[i] = 250; } }
    }
  }
}
function drawClouds() {
  for (const c of CLOUDS) {
    const ddx = wrapD(c.x - cam.x), ddy = wrapD(c.y - cam.y), fz0 = ddx * cam.fx + ddy * cam.fy;
    if (fz0 < -20 || fz0 > 700) continue;
    for (const p of c.puffs) {
      if (!project(p.x, p.y, p.z)) continue;
      const rad = p.r * P.s; if (rad < 0.8) continue;
      if (P.x + rad < 0 || P.x - rad > BW || P.y + rad < 0 || P.y - rad > BH) continue;
      const cx = P.x, cy = P.y, pz = P.z, fogT = clamp((pz - 300) / 450, 0, 1);
      const x0 = Math.max(0, Math.floor(cx - rad)), x1 = Math.min(BW - 1, Math.ceil(cx + rad)), y0 = Math.max(0, Math.floor(cy - rad)), y1 = Math.min(BH - 1, Math.ceil(cy + rad));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const u = (x + 0.5 - cx) / rad, v = (y + 0.5 - cy) / rad, d2 = u * u + v * v; if (d2 > 1) continue;
        const w = Math.sqrt(1 - d2), z = pz - w * p.r, i = y * BW + x;
        if (z >= DEP[i]) continue;
        const l = -0.62 * v - 0.3 * u + 0.35 * w + (BAYER4[(x & 3) | ((y & 3) << 2)] - 0.5) * 0.12;
        let col = CL[l > 0.32 ? 0 : l > 0.0 ? 1 : l > -0.35 ? 2 : 3]; if (fogT > 0) col = mix(col, HAZE, fogT);
        BUF[i] = col; DEP[i] = z;
      }
    }
  }
}
function drawTrails(j, colA, colB) {
  const n = j.trail.length; if (n < 2) return;
  for (let k = 1; k < n; k++) {
    const a = j.trail[k - 1], b = j.trail[k];
    if (Math.abs(wrapD(a[0].x - b[0].x)) > 50 || Math.abs(wrapD(a[0].y - b[0].y)) > 50) continue;
    const col = k > n * 0.45 ? colA : colB;
    seg3(a[0], b[0], col); seg3(a[1], b[1], col);
  }
  if (j.alive) { const B = basis(j); seg3(j.trail[n - 1][0], local(j, B, j.M.tips[0]), colA); seg3(j.trail[n - 1][1], local(j, B, j.M.tips[1]), colA); }
}
const PCOL = {
  fire: [hex(0xfff3b0), hex(0xffc23a), hex(0xf0580e), hex(0xb3261e), hex(0x4a3630)],
  smoke: [hex(0xdfe3e8), hex(0xbcc1c9), hex(0x959aa3)], spray: [hex(0xffffff), hex(0xe3f2fb)], spark: [hex(0xffffff), hex(0xffe066)],
  debris: [hex(0x2a2a2e)], vapor: [hex(0xffffff), hex(0xeaf2fa)], flare: [hex(0xffffff), hex(0xfff2a0), hex(0xffc23a)], flash: [hex(0xffffff), hex(0xfff3b0)],
};
function drawParticles() {
  for (const p of parts) {
    if (!project(p.x, p.y, p.z)) continue;
    if (P.x < -40 || P.y < -40 || P.x > BW + 40 || P.y > BH + 40) continue;
    const t = 1 - p.life / p.max;
    if (p.type === 'ring') { ringSplat(P.x, P.y, P.z - 1, p.size * P.s, 0xffffffff); continue; }
    const pal = PCOL[p.type], col = pal[Math.min(pal.length - 1, (t * pal.length) | 0)];
    const sz = Math.min(BW * 0.06, p.size * P.s);
    if (p.type === 'flare') { discSplat(P.x, P.y, P.z - 0.5, Math.max(1.2, sz * 0.9), (S.time * 20 | 0) % 2 ? col : 0xffffffff); continue; }
    if (sz > 3.5) discSplat(P.x, P.y, P.z - 0.5, sz * 0.5, col, p.type === 'fire' && t < 0.3 ? hex(0xfffbe0) : 0);
    else splat(P.x, P.y, P.z - 0.5, Math.max(1, Math.round(sz)), col, 0);
  }
}
function drawBullets() {
  for (const b of bullets) seg3(b, { x: b.x - b.vx * 0.024, y: b.y - b.vy * 0.024, z: b.z - b.vz * 0.024 }, b.enemy ? hex(0xff7a3a) : hex(0xfff2a0));
}
function drawMissiles() {
  for (const m of missiles) {
    const l = Math.hypot(m.vx, m.vy, m.vz) || 1, dx = m.vx / l, dy = m.vy / l, dzv = m.vz / l;
    for (let q = -3; q <= 3; q++) {
      if (!project(m.x + dx * q * 0.35, m.y + dy * q * 0.35, m.z + dzv * q * 0.35)) continue;
      const col = q >= 2 ? hex(m.enemy ? 0xd8342a : 0xf0580e) : q <= -3 ? hex(0xffd23a) : hex(0xe8ecf2);
      splat(P.x, P.y, P.z, Math.max(1, Math.ceil(0.36 * P.s)), col, 0);
    }
  }
}
function drawPilot() {
  if (!pilot) return;
  const p = pilot;
  if (project(p.x, p.y, p.z)) splat(P.x, P.y, P.z, Math.max(1, Math.ceil(0.5 * P.s)), hex(0xf0580e), 0);
  if (project(p.x, p.y, p.z + 0.5)) splat(P.x, P.y, P.z, Math.max(1, Math.ceil(0.4 * P.s)), hex(0xe9d2b4), 0);
  if (p.chute) for (let a = -3; a <= 3; a++) {
    if (project(p.x + cam.rx * a * 0.6, p.y + cam.ry * a * 0.6, p.z + 3.2 - Math.abs(a) * 0.25)) splat(P.x, P.y, P.z, Math.max(1, Math.ceil(0.65 * P.s)), (a & 1) ? hex(0xf0580e) : hex(0xffffff), 0);
  }
}

/* ---------------- 2D overlays (low-res, crisp pixels) ---------------- */
const FONT = { '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001', '5': '111100111001111', '6': '111100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001111', '-': '000000111000000', '+': '000010111010000' };
function pnum(c, str, x, y, col) {
  c.fillStyle = col;
  for (let k = 0; k < str.length; k++) { const g = FONT[str[k]]; if (!g) continue; for (let i = 0; i < 15; i++) if (g[i] === '1') c.fillRect(x + k * 4 + (i % 3), y + ((i / 3) | 0), 1, 1); }
}
function markers() {
  const c = lctx;
  for (const e of enemies) {
    if (!e.alive) continue;
    const on = project(e.x, e.y, e.z) && P.x > 2 && P.x < BW - 2 && P.y > 2 && P.y < BH - 2;
    const dzr = e.z - player.z, col = e.ace ? '#ffcc33' : '#ff5a4a';
    if (on) {
      const x = Math.round(P.x), y = Math.round(P.y - Math.max(7, e.M.len * 0.45 * P.s));
      c.fillStyle = '#16181d'; for (let i = 0; i < 3; i++) { c.fillRect(x - 4 + i, y + i, 2, 2); c.fillRect(x + 3 - i, y + i, 2, 2); }
      c.fillStyle = col;
      for (let i = 0; i < 3; i++) { c.fillRect(x - 3 + i, y + i, 1, 1); c.fillRect(x + 3 - i, y + i, 1, 1); }
      if (Math.abs(dzr) > 12) { // above / below you
        const ay = dzr > 0 ? y - 6 : y - 6;
        for (let i = 0; i < 3; i++) c.fillRect(x - i, dzr > 0 ? ay + i : ay + 2 - i, i * 2 + 1, 1);
      }
    } else {
      const dx = wrapD(e.x - cam.x), dy = wrapD(e.y - cam.y);
      let ax = dx * cam.rx + dy * cam.ry; const fz = dx * cam.fx + dy * cam.fy;
      const ay = fz > 0 ? -(e.z - cam.z) * 0.3 : BH; if (fz <= 0 && Math.abs(ax) < 1) ax = 1;
      const k = Math.min((BW * 0.5 - 8) / Math.max(1e-3, Math.abs(ax)), (BH * 0.5 - 8) / Math.max(1e-3, Math.abs(ay)));
      const x = Math.round(BW * 0.5 + ax * k), y = Math.round(BH * 0.5 + ay * k);
      c.fillStyle = '#16181d'; c.fillRect(x - 3, y - 3, 7, 7); c.fillStyle = col; c.fillRect(x - 2, y - 2, 5, 5);
      c.fillStyle = '#16181d'; if (dzr > 12) c.fillRect(x, y - 1, 1, 3), c.fillRect(x - 1, y - 1, 3, 1); else if (dzr < -12) c.fillRect(x, y - 1, 1, 3), c.fillRect(x - 1, y + 1, 3, 1);
    }
  }
  const t = S.lockTarget;
  if (t && t.alive && !S.title && player.alive && project(t.x, t.y, t.z)) {
    const r = Math.max(7, Math.round(t.M.len * 0.55 * P.s)), x = Math.round(P.x), y = Math.round(P.y);
    c.fillStyle = S.locked ? '#5dff8f' : ((S.time * 8 | 0) % 2 ? '#d8f5e2' : '#7fbf96');
    const L = Math.max(3, r >> 1);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      c.fillRect(x + sx * r - (sx > 0 ? L - 1 : 0), y + sy * r, L, 1); c.fillRect(x + sx * r, y + sy * r - (sy > 0 ? L - 1 : 0), 1, L);
    }
    if (S.locked) { c.fillRect(x - 1, y, 3, 1); c.fillRect(x, y - 1, 1, 3); }
    else { const pr = Math.round(clamp(S.lockT / PS.lock, 0, 1) * (r * 2)); c.fillRect(x - r, y + r + 3, pr, 1); }
  }
  if (!isTouch && ptr.inside && !S.title && S.time - ptr.moved < 4) {
    const x = Math.round(BW / 2 + ptr.nx * BW * 0.32), y = Math.round(BH / 2 + ptr.ny * BH * 0.32);
    c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(x - 3, y, 2, 1); c.fillRect(x + 2, y, 2, 1); c.fillRect(x, y - 3, 1, 2); c.fillRect(x, y + 2, 1, 2);
  }
}
function altTape() {
  const c = lctx, x = BW - 14, h = Math.round(BH * 0.42), y0 = Math.round(BH * 0.29), maxA = 200;
  const g = Math.max(0, groundAt(player.x, player.y)), toY = a => y0 + h - Math.round(clamp(a / maxA, 0, 1) * h);
  c.fillStyle = 'rgba(12,20,32,.72)'; c.fillRect(x - 4, y0 - 12, 14, h + 16);
  c.fillStyle = 'rgba(255,255,255,.1)'; c.fillRect(x, y0, 5, h);
  c.fillStyle = SEA[tidx(player.x, player.y)] ? '#2f86ca' : '#52a933'; c.fillRect(x, toY(g), 5, y0 + h - toY(g));
  c.fillStyle = 'rgba(216,52,42,.85)'; c.fillRect(x, toY(g + 12), 5, Math.max(1, toY(g) - toY(g + 12)));
  c.fillStyle = '#9fb0c4'; for (let a = 0; a <= maxA; a += 25) c.fillRect(x - 2, toY(a), 2, 1);
  for (const e of enemies) if (e.alive) { c.fillStyle = e.ace ? '#ffcc33' : '#ff5a4a'; c.fillRect(x + 5, toY(e.z), 3, 1); }
  const py = toY(player.z); c.fillStyle = '#f0580e'; for (let i = 0; i < 4; i++) c.fillRect(x - 3 + i, py - i, 1, i * 2 + 1);
  const agl = Math.max(0, Math.round(player.z - g)); pnum(c, String(agl), x + 5 - String(agl).length * 4, y0 - 9, agl < 12 ? '#ff5a4a' : '#ffffff');
}
const STREAKS = Array.from({ length: 36 }, () => ({ a: R() * TAU, r: 0.3 + R() * 0.7, s: 0.6 + R() * 0.8 }));
function speedLines(dt) {
  const t = player.thrust; if (t < 0.25 || S.title || !player.alive) return;
  const c = lctx, cx = BW / 2, cy = BH * 0.48, Rm = Math.max(BW, BH) * 0.62;
  c.fillStyle = `rgba(255,255,255,${((t - 0.25) * 0.55).toFixed(2)})`;
  for (const s of STREAKS) {
    s.r += dt * s.s * 2.4; if (s.r > 1) { s.r = 0.3 + R() * 0.2; s.a = R() * TAU; }
    const len = 3 + s.r * 12, ca = Math.cos(s.a), sa = Math.sin(s.a);
    for (let q = 0; q < len; q++) { const rr = s.r * Rm + q; c.fillRect(Math.round(cx + ca * rr), Math.round(cy + sa * rr * 0.75), 1, 1); }
  }
}

/* ---------------- frame ---------------- */
let last = performance.now();
const grain = $('grain');
function makeGrain() {
  const g = document.createElement('canvas'); g.width = g.height = 128; const gc = g.getContext('2d'), id = gc.createImageData(128, 128);
  for (let i = 0; i < id.data.length; i += 4) { const v = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  gc.putImageData(id, 0, 0); grain.style.backgroundImage = `url(${g.toDataURL()})`;
}
function render(dt, noCam) {
  if (!noCam) setupCamera(dt);
  renderVoxel(); drawSun();
  MASK.fill(0); SMASK.fill(0);
  drawJetShadow(player); for (const e of enemies) drawJetShadow(e);
  drawClouds();
  for (const e of enemies) drawJet(e, 2);
  drawJet(player, 1);
  outlinePass(1); outlinePass(2);
  for (const e of enemies) if (e.alive) drawTrails(e, hex(0xf3f7fb), hex(0xdbe5ef));
  drawTrails(player, hex(0xffffff), hex(0xe2ebf3));
  drawMissiles(); drawBullets(); drawParticles(); drawPilot();
  lctx.putImageData(IMG, 0, 0);
  if (!S.title) { markers(); if (player.alive) altTape(); speedLines(dt); }
  if (S.flash > 0) { lctx.fillStyle = `rgba(255,240,210,${(S.flash * 0.55).toFixed(2)})`; lctx.fillRect(0, 0, BW, BH); }
  const sh = S.shake > 0 ? S.shake * PX * 1.5 : 0, ox = sh ? Math.round(rnd(-1, 1) * sh) : 0, oy = sh ? Math.round(rnd(-1, 1) * sh) : 0;
  if (ox || oy) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height); }
  ctx.drawImage(low, ox, oy, BW * PX, BH * PX);
}
