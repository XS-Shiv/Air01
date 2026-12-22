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
    paint: { base: 0xbcc1ca, camo: [0x6e7483, 0x8f95a3], pattern: 'splinter', belly: 0xd9dce2, radome: 0x6a7080, canopy: 0xd6a23a, accent: 0xdc4a2c, ins: 'us' } },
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
  // autumn sunset palette: olive fields, purple-grey granite, pink-tan shores, teal-to-navy sea
  const C = {
    sand: hex(0xd8b39c), sand2: hex(0xc9a18f), rim: hex(0xead2b8),
    g: [hex(0x8e8b51), hex(0x7d7c49), hex(0x9c975a)], field: [hex(0xcdbd77), hex(0xbcae69)], gD: hex(0x5f6646),
    rock: [hex(0x7e769d), hex(0x6d658f)], rockD: hex(0x514a72), snow: hex(0xf4eff6), snow2: hex(0xdcd2e8),
    surf: hex(0xf4f2e8), sh1: hex(0x72d2c6), sh2: hex(0x45b0bb), sea1: hex(0x2f83af), sea2: hex(0x25639f), deep: hex(0x1d4785), deep2: hex(0x183a73), cap: hex(0xf2f6f8),
  };
  for (let y = 0; y < MS; y++) { if ((y & 63) === 0) yield 0.62 + 0.2 * y / MS; for (let x = 0; x < MS; x++) {
    const i = y * MS + x, n = N[i], hq = HQ[i];
    let col;
    if (hq === 0) {
      SEA[i] = 1;
      const d = (th - n) / (th - bot), p = N2[i];
      if (d < 0.016) { col = C.surf; WCAP[i] = r() < 0.5 ? C.sh1 : C.rim; }
      else if (d < 0.045) col = C.sh1;
      else if (d < 0.09) col = C.sh2;
      else if (d < 0.17) col = p > 0.55 ? C.sea2 : C.sea1;
      else col = p > 0.62 ? C.deep2 : p > 0.5 ? C.deep : p < 0.36 ? C.sea1 : C.sea2;
    } else {
      const ti = TI[i], p = N2[i];
      if (hq <= 1) col = r() < 0.5 ? C.sand : C.sand2;
      else if (hq < 9) col = p > 0.6 ? C.field[ti & 1] : p < 0.4 ? C.gD : C.g[ti % 3];
      else if (hq < 33) { col = p < 0.42 ? C.gD : C.g[(ti + (p > 0.55 ? 1 : 0)) % 3]; if (r() < 0.02) col = shade(col, 0.86); }
      else if (hq < 46) { col = C.rock[ti % 2]; if (r() < 0.06) col = C.rockD; }
      else col = r() < 0.7 ? C.snow : C.snow2;
      const se = HQ[(((y + 1) & MM) * MS) + ((x + 1) & MM)], nw = HQ[(((y - 1) & MM) * MS) + ((x - 1) & MM)];
      if (hq > se + 0.1) col = shade(col, hq >= 33 ? 0.66 : 0.74);
      else if (hq > nw + 0.1) col = shade(col, 1.12);
    }
    CMAP[i] = col;
  } }
  yield 0.84;
  // whitecaps: short white dashes on open water
  for (let k = 0; k < 9000; k++) {
    const x = r() * MS | 0, y = r() * MS | 0, i = y * MS + x;
    if (!SEA[i] || (th - N[i]) / (th - bot) < 0.06) continue;
    const len = 2 + (r() * 3 | 0);
    for (let q = 0; q < len; q++) { const j = y * MS + ((x + q) & MM); if (!SEA[j]) break; WCAP[j] = CMAP[j]; CMAP[j] = C.cap; }
  }
  // trees: round autumn canopies (orange, red, crimson, gold) with dark conifers between, lit from the upper left
  const rt = rng(seed + 99), ix = (x, y) => ((y & MM) * MS) + (x & MM);
  const TREES = [
    [0xf8b850, 0xef8c2e, 0xc8661f, 0x8e441a],
    [0xf6844a, 0xdf5a32, 0xb53f27, 0x7e2b1f],
    [0xe0644a, 0xbc3c33, 0x902b2b, 0x5f2024],
    [0xf9dc74, 0xf1ba42, 0xca902c, 0x8b5f22],
    [0x5a8462, 0x3d624b, 0x2d4a3a, 0x1f3329],
  ].map(a => a.map(hex));
  const occupied = new Uint8Array(MS * MS), shadowed = new Uint8Array(MS * MS);
  for (let k = 0; k < 56000; k++) {
    const x = rt() * MS | 0, y = rt() * MS | 0, i = ix(x, y), h0 = HQ[i];
    if (h0 < 2 || h0 > 32) continue;
    const forest = N2[i];
    if (rt() > (forest > 0.5 ? 0.95 : forest > 0.42 ? 0.3 : 0.05)) continue;
    const rad = 1.6 + rt() * 2.7, R0 = Math.ceil(rad);
    const q = N2[ix(x * 2 + 311, y * 2 + 733)] + (rt() - 0.5) * 0.3;
    const T = TREES[rt() < 0.13 ? 4 : q < 0.42 ? 2 : q < 0.5 ? 1 : q < 0.6 ? 0 : 3];
    for (let dy = -R0; dy <= R0; dy++) for (let dx = -R0; dx <= R0; dx++) {
      const u = dx / rad, v = dy / rad, d2 = u * u + v * v; if (d2 > 1) continue;
      const j = ix(x + dx, y + dy); if (SEA[j] || Math.abs(HQ[j] - h0) > 1.5) continue;
      const w = Math.sqrt(1 - d2), hh = h0 + 1.2 + rad * 0.9 * w;
      if (hh <= HMAP[j]) continue;
      HMAP[j] = hh;
      const l = -0.55 * u - 0.55 * v + 0.6 * w;
      CMAP[j] = T[l > 0.62 ? 0 : l > 0.25 ? 1 : l > -0.12 ? 2 : 3];
      occupied[j] = 1;
    }
    for (let dy = -R0; dy <= R0 + 2; dy++) for (let dx = -R0; dx <= R0 + 2; dx++) {
      const u = (dx - 1.6) / rad, v = (dy - 1.6) / rad; if (u * u + v * v > 1) continue;
      const j = ix(x + dx, y + dy); if (occupied[j] || SEA[j] || shadowed[j]) continue;
      shadowed[j] = 1; CMAP[j] = shade(CMAP[j], 0.66);
    }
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
const CL = [hex(0xfff6ea), hex(0xf4e2da), hex(0xcbb6d2), hex(0x9e8fbe)];

/* ---------------- render buffers ---------------- */
const cv = $('c'), ctx = cv.getContext('2d');
const low = document.createElement('canvas'), lctx = low.getContext('2d');
let PX = 3, BW = 0, BH = 0, BUF, DEP, MASK, SMASK, IMG, F = 300;
function resize() {
  const w = innerWidth, h = innerHeight;
  PX = clamp(Math.round(h / 380), 2, 5);
  BW = Math.ceil(w / PX); BH = Math.ceil(h / PX);
  cv.width = w; cv.height = h; low.width = BW; low.height = BH;
  BUF = new Uint32Array(BW * BH); DEP = new Float32Array(BW * BH);
  MASK = new Uint8Array(BW * BH); SMASK = new Uint8Array(BW * BH);
  IMG = new ImageData(new Uint8ClampedArray(BUF.buffer), BW, BH);
  F = Math.max(BW, BH * 1.15) * 0.55;
  ctx.imageSmoothingEnabled = false; lctx.imageSmoothingEnabled = false;
}
const SKY = (() => {
  const stops = [[0, 0xfbe2b6], [0.08, 0xf5cba0], [0.2, 0xe5ada2], [0.38, 0xbe95b2], [0.62, 0x9282b2], [1, 0x6d62a0]], out = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16; let k = 0; while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [t0, c0] = stops[k], [t1, c1] = stops[k + 1];
    out.push(mix(hex(c0), hex(c1), clamp((t - t0) / (t1 - t0), 0, 1)));
  }
  return out;
})();
const HAZE = hex(0xdcb7b6), GLINT = hex(0xfff3d6), GLINT2 = hex(0xffd8a8);
const SUN_AZ = 2.35, SUN_EL = 0.2;
// long sunset cloud streaks: azimuth (1024) x elevation (256) strip texture; low bit 7 = lit underside
const STREAK = (() => {
  const t = new Uint8Array(1024 * 256), r = rng(4242);
  for (let s = 0; s < 46; s++) {
    const e0 = Math.pow(r(), 1.6) * 190 + 6, th = 1.5 + r() * 5 * (0.4 + e0 / 190), str = 0.45 + r() * 0.55;
    const k = 1 + (r() * 3 | 0), ph = r() * TAU, k2 = 3 + (r() * 5 | 0), ph2 = r() * TAU;
    for (let a = 0; a < 1024; a++) {
      const az = a / 1024 * TAU, amp = Math.max(0, Math.sin(az * k + ph) * 0.8 + Math.sin(az * k2 + ph2) * 0.35) * str;
      if (amp <= 0.05) continue;
      const ec = e0 + Math.sin(az * 2 + ph) * 4, thick = th * (0.6 + amp * 0.6);
      for (let e = Math.floor(ec - thick); e <= Math.ceil(ec + thick); e++) {
        if (e < 0 || e > 255) continue;
        const o = (e - ec) / thick, f = 1 - o * o; if (f <= 0) continue;
        const v = Math.min(127, Math.round(f * amp * 127)), idx = a * 256 + e;
        if (v > (t[idx] & 127)) t[idx] = v | (o < 0.15 ? 128 : 0);
      }
    }
  }
  return t;
})();
const STK_LIT = Array.from({ length: 9 }, (_, i) => mix(hex(0xffe3c2), hex(0xc6b0dc), i / 8));
const STK_SH = Array.from({ length: 9 }, (_, i) => mix(hex(0xb68eaa), hex(0x6f639f), i / 8));
const SUN = (() => { const v = [-0.45, 0.35, 0.82]; const l = Math.hypot(...v); return v.map(a => a / l); })();

/* ---------------- camera ---------------- */
const cam = { x: 0, y: 0, z: 0, yaw: 0, fx: 1, fy: 0, rx: 0, ry: -1, horizon: 0, shear: 0, F: 300, cx: 0 };
const P = { x: 0, y: 0, z: 0, s: 0 };
let TOPV = false, TOPK = 3;
function project(wx, wy, wz) {
  if (TOPV) { const k = TOPK * (1 + wz * 0.0035); P.x = BW * 0.5 + wrapD(wx - cam.x) * k; P.y = BH * 0.5 - wrapD(wy - cam.y) * k; P.z = 600 - wz; P.s = k; return true; }
  const dx = wrapD(wx - cam.x), dy = wrapD(wy - cam.y);
  const fz = dx * cam.fx + dy * cam.fy; if (fz < 0.4) return false;
  const s = cam.F / fz;
  P.x = cam.cx + (dx * cam.rx + dy * cam.ry) * s;
  P.y = cam.horizon + (P.x - cam.cx) * cam.shear - (wz - cam.z) * s;
  P.z = fz; P.s = s; return true;
}

/* ---------------- terrain renderer ---------------- */
const viewNow = () => (S.title || !player.alive) ? 0 : S.view;
function cycleView() {
  if (S.title) return;
  S.view = (S.view + 1) % 3; S.hud = '';
  showMsg(['CHASE VIEW', 'COCKPIT VIEW', 'TOP VIEW'][S.view], 0.9);
}
// top view: the colour map read straight down, north (+y) up, with the jet in the middle
function renderTop() {
  const W = BW, H = BH, k = TOPK, cx = cam.x + 8192, cy = cam.y + 8192, sh = shimmer | 0;
  for (let y = 0; y < H; y++) {
    const row = ((((cy - (y - H * 0.5) / k) | 0) & MM) << 10);
    for (let x = 0; x < W; x++) {
      const idx = row | (((cx + (x - W * 0.5) / k) | 0) & MM), i = y * W + x;
      let col = CMAP[idx]; const w = WCAP[idx];
      if (w !== 0 && (((idx * 2654435761) >>> 0) + sh * 977) % 5 < 2) col = w;
      BUF[i] = col; DEP[i] = 600 - HMAP[idx];
    }
  }
}
let shimmer = 0;
function renderVoxel() {
  const W = BW, H = BH, buf = BUF, dep = DEP, hm = HMAP, cm = CMAP, wc = WCAP, sea = SEA;
  const fx = cam.fx, fy = cam.fy, rx = cam.rx, ry = cam.ry, Fc = cam.F, cz = cam.z, ccx = cam.cx;
  const camx = cam.x + 8192, camy = cam.y + 8192;
  const fogA = 200, fogB = 840, MAXZ = 900, sh = shimmer | 0;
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
    const span = H * 0.95, aOff = ((((colAz / TAU) % 1 + 1) % 1) * 1024 & 1023) * 256;
    for (let y = 0; y < ytop; y++) {
      const i = y * W + x, t = (hz - y) / span;
      let col;
      if (t <= 0) col = HAZE;
      else {
        const bb = BAYER4[(x & 3) | ((y & 3) << 2)], q = Math.min(16, t * 16), b = q | 0;
        col = SKY[Math.min(16, bb < (q - b) ? b + 1 : b)];
        const ei = ((hz - y) / Fc * 200) | 0;
        if (ei < 256) { const sv = STREAK[aOff + ei]; if (sv && bb * 127 < (sv & 127)) { const g = Math.min(8, ei >> 5); col = sv & 128 ? STK_LIT[g] : STK_SH[g]; } }
      }
      buf[i] = col; dep[i] = 1e9;
    }
  }
}
function drawSun() {
  const rel = angDiff(SUN_AZ, cam.yaw);
  if (Math.cos(rel) < 0.2) return;
  const sx = cam.cx + Math.tan(rel) * cam.F, sy = cam.horizon + (sx - cam.cx) * cam.shear - Math.tan(SUN_EL) * cam.F;
  const r0 = Math.max(5, BW * 0.032), rMax = r0 * 3.4;
  const x0 = Math.max(0, Math.floor(sx - rMax)), x1 = Math.min(BW - 1, Math.ceil(sx + rMax));
  const y0 = Math.max(0, Math.floor(sy - rMax)), y1 = Math.min(BH - 1, Math.ceil(sy + rMax));
  const core = hex(0xfff8e8), ring = hex(0xffe8bf);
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
const S = { view: 0,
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
  $('hangar').classList.add('hide'); $('tl').classList.remove('hide'); $('bl').classList.remove('hide'); $('hangarBtn').classList.remove('hide'); $('viewBtn').classList.remove('hide'); $('hint').classList.remove('hide');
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
  $('hangar').classList.remove('hide'); $('tl').classList.add('hide'); $('bl').classList.add('hide'); $('hangarBtn').classList.add('hide'); $('viewBtn').classList.add('hide'); $('hint').classList.add('hide');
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
    case 'KeyV': cycleView(); break;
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
$('viewBtn').addEventListener('click', e => { e.stopPropagation(); cycleView(); e.currentTarget.blur(); });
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
  const key = [S.wave, S.kills, S.lives, hullN, gunSeg, S.msl, S.reloadMsl > 0, S.flares, S.view].join('|');
  if (key === S.hud) return; S.hud = key;
  $('wave').textContent = S.wave; $('kills').textContent = String(S.kills).padStart(2, '0');
  $('lives').textContent = S.lives === Infinity ? '∞' : S.lives;
  $('hull').innerHTML = pips(hullN, PS.hull, hullN <= 2 ? 'red' : '');
  $('ammo').innerHTML = gunSeg < 0 ? '<b>RELOAD</b>' : pips(gunSeg, 10);
  $('msl').innerHTML = S.reloadMsl > 0 ? '<b>RLD</b>' : pips(S.msl, PS.msl);
  $('flr').innerHTML = PS.flares > 12 ? `<b>${String(S.flares).padStart(2, '0')}</b>` : pips(S.flares, PS.flares);
  $('vnum').textContent = S.view + 1;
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
  const n = big ? 34 : 16;
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, b = rnd(-1, 1), sp = rnd(10, big ? 46 : 30), c = Math.sqrt(1 - b * b);
    parts.push({ x, y, z, vx: Math.cos(a) * c * sp, vy: Math.sin(a) * c * sp, vz: b * sp + 6, life: rnd(0.4, 1), max: 1, size: rnd(0.5, 1.2), type: 'fire' });
  }
  for (let i = 0; i < (big ? 9 : 5); i++) { const L = rnd(3.2, 5); parts.push({ x: x + rnd(-3, 3), y: y + rnd(-3, 3), z: z + rnd(-2, 3), vx: rnd(-4, 4), vy: rnd(-4, 4), vz: rnd(1.5, 5), life: L, max: L, size: rnd(1.9, 3.1) * (big ? 1.25 : 1), type: 'psmoke' }); }
  for (let i = 0; i < (big ? 6 : 3); i++) parts.push({ x, y, z, vx: rnd(-8, 8), vy: rnd(-8, 8), vz: rnd(4, 12), life: rnd(1.2, 2.2), max: 2.2, size: rnd(1.6, 2.6), type: 'wsmoke' });
  for (let i = 0; i < (big ? 14 : 5); i++) parts.push({ x, y, z, vx: rnd(-40, 40), vy: rnd(-40, 40), vz: rnd(10, 45), life: rnd(1, 2), max: 2, size: 0.4, type: 'debris' });
  parts.push({ x, y, z, vx: 0, vy: 0, vz: 1.5, life: 0.95, max: 0.95, size: big ? 7 : 4.5, type: 'boom', seed: R() * 10 });
  parts.push({ x, y, z, vx: 0, vy: 0, vz: 0, life: 0.8, max: 0.8, size: big ? 30 : 18, type: 'shock' });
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
    m.pt = (m.pt || 0) - dt;
    if (m.pt <= 0) { m.pt = 0.04; parts.push({ x: m.x, y: m.y, z: m.z, vx: rnd(-0.5, 0.5), vy: rnd(-0.5, 0.5), vz: 0.6, life: 1.4, max: 1.4, size: 0.5, type: 'puff' }); }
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
  } else if (viewNow() === 1) {
    const B = basis(j);
    cam.x = j.x + B.Fx * j.M.len * 0.22; cam.y = j.y + B.Fy * j.M.len * 0.22; cam.z = j.z + 0.9;
    S.camYaw = j.yaw; cam.yaw = j.yaw;
    cam.horizon = BH * 0.33 + cam.F * Math.tan(j.pitch);
    cam.shear = -Math.tan(clamp(j.bank, -1.1, 1.1)) * 0.85;
  } else if (viewNow() === 2) {
    cam.x = j.x + j.vx * 0.18; cam.y = j.y + j.vy * 0.18; cam.z = j.z; S.camYaw = j.yaw; cam.yaw = j.yaw; cam.horizon = BH * 0.4; cam.shear = 0;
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
  if (hgt > (TOPV ? 240 : 70)) return;
  // the sun sits behind the chase camera, so the shadow falls ahead of the jet where you can see it
  const f = TOPV ? clamp(0.5 + hgt / 500, 0.5, 0.8) : clamp(0.42 + hgt / 130, 0.42, 0.85), B = basis(j), V = j.M.vox, off = hgt * 1.2,
    ox = TOPV ? hgt * 0.22 + 2 : cam.fx * off, oy = TOPV ? -(hgt * 0.3 + 3) : cam.fy * off;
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
    if (TOPV ? (Math.abs(ddx) > 220 || Math.abs(ddy) > 220) : (fz0 < -20 || fz0 > 700)) continue;
    for (const p of c.puffs) {
      if (!project(p.x, p.y, p.z)) continue;
      const rad = p.r * P.s; if (rad < 0.8) continue;
      if (P.x + rad < 0 || P.x - rad > BW || P.y + rad < 0 || P.y - rad > BH) continue;
      const cx = P.x, cy = P.y, pz = P.z, fogT = TOPV ? 0 : clamp((pz - 300) / 450, 0, 1);
      const x0 = Math.max(0, Math.floor(cx - rad)), x1 = Math.min(BW - 1, Math.ceil(cx + rad)), y0 = Math.max(0, Math.floor(cy - rad)), y1 = Math.min(BH - 1, Math.ceil(cy + rad));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const u = (x + 0.5 - cx) / rad, v = (y + 0.5 - cy) / rad, d2 = u * u + v * v; if (d2 > 1) continue;
        if (d2 > 0.7 && BAYER4[(x & 3) | ((y & 3) << 2)] < (d2 - 0.7) / 0.3) continue;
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
const FB = [hex(0xfff6d4), hex(0xffc94e), hex(0xf6832c), hex(0xd84a2a), hex(0x8e2f2a)];
const SHK = [hex(0xf8eed4), hex(0xebd8aa)];
const PUFF = {
  psmoke: [hex(0xb6a8cc), hex(0x9184b0), hex(0x6f6492), hex(0x544b76)],
  wsmoke: [hex(0xfcf8f1), hex(0xeee6dd), hex(0xd2c8c6), hex(0xaca3ae)],
  puff: [hex(0xffffff), hex(0xf4f0ea), hex(0xdad4d1), hex(0xbbb4ba)],
};
function boomSplat(cx, cy, z, R, t, seed) {
  const grow = 1 - Math.pow(1 - Math.min(1, t * 2.2), 3), rad = R * (0.35 + 0.75 * grow) * (t > 0.6 ? 1 - (t - 0.6) * 0.6 : 1);
  if (rad < 1) return;
  const fade = t > 0.5 ? (t - 0.5) / 0.5 : 0, cool = Math.min(2, t * 2.4) | 0, rm = rad * 1.25;
  const x0 = Math.max(0, Math.floor(cx - rm)), x1 = Math.min(BW - 1, Math.ceil(cx + rm)), y0 = Math.max(0, Math.floor(cy - rm)), y1 = Math.min(BH - 1, Math.ceil(cy + rm));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, a = Math.atan2(dy, dx);
    const rr = rad * (1 + 0.14 * Math.sin(a * 5 + seed) + 0.08 * Math.sin(a * 9 + seed * 2)), d = Math.hypot(dx, dy) / rr;
    if (d > 1) continue;
    const b = BAYER4[(x & 3) | ((y & 3) << 2)]; if (b < fade) continue;
    const i = y * BW + x; if (z >= DEP[i]) continue;
    const dd = d + (b - 0.5) * 0.14 + (dy / rad) * 0.12;
    BUF[i] = FB[Math.min(4, (dd < 0.32 ? 0 : dd < 0.56 ? 1 : dd < 0.8 ? 2 : 3) + cool)]; DEP[i] = z;
  }
}
function shockSplat(cx, cy, z, R, t) {
  const rad = R * (1 - Math.pow(1 - t, 3)); if (rad < 2) return;
  const fade = t * 1.1 - 0.15, rm = rad + 2;
  const x0 = Math.max(0, Math.floor(cx - rm)), x1 = Math.min(BW - 1, Math.ceil(cx + rm)), y0 = Math.max(0, Math.floor(cy - rm)), y1 = Math.min(BH - 1, Math.ceil(cy + rm));
  const w = Math.max(1.2, rad * 0.035);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (d > rad + w || d < rad * 0.56) continue;
    const b = BAYER4[(x & 3) | ((y & 3) << 2)]; if (b < fade) continue;
    const i = y * BW + x; if (z >= DEP[i]) continue;
    if (Math.abs(d - rad) <= w) BUF[i] = SHK[0];
    else if (d > rad * 0.8 && d < rad - w) { if ((x + y) & 1) BUF[i] = SHK[1]; }
    else if (Math.abs(d - rad * 0.64) < w * 0.8 && b < 0.6) BUF[i] = SHK[1];
  }
}
function puffSplat(cx, cy, z, r, pal, t) {
  if (r < 0.7) { const i = (cy | 0) * BW + (cx | 0); if (cx >= 0 && cy >= 0 && cx < BW && cy < BH && z < DEP[i]) BUF[i] = pal[0]; return; }
  const fade = t > 0.55 ? (t - 0.55) / 0.45 : 0;
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(BW - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(BH - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const u = (x + 0.5 - cx) / r, v = (y + 0.5 - cy) / r, d2 = u * u + v * v; if (d2 > 1) continue;
    const b = BAYER4[(x & 3) | ((y & 3) << 2)];
    if (b < fade || (d2 > 0.6 && b < (d2 - 0.6) / 0.4)) continue;
    const i = y * BW + x; if (z >= DEP[i]) continue;
    const l = -0.6 * v - 0.35 * u + 0.45 * Math.sqrt(1 - d2);
    BUF[i] = pal[l > 0.45 ? 0 : l > 0.15 ? 1 : l > -0.2 ? 2 : 3]; DEP[i] = z;
  }
}
function drawParticles() {
  for (const p of parts) {
    if (!project(p.x, p.y, p.z)) continue;
    if (P.x < -40 || P.y < -40 || P.x > BW + 40 || P.y > BH + 40) continue;
    const t = 1 - p.life / p.max;
    if (p.type === 'ring') { ringSplat(P.x, P.y, P.z - 1, p.size * P.s, 0xffffffff); continue; }
    if (p.type === 'boom') { boomSplat(P.x, P.y, P.z - 1, Math.min(BW * 0.5, p.size * P.s), t, p.seed); continue; }
    if (p.type === 'shock') { shockSplat(P.x, P.y, P.z - 2, Math.min(BW * 0.42, p.size * P.s), t); continue; }
    if (p.type === 'psmoke' && p.max - p.life < 0.3) continue;
    if (p.type === 'psmoke' || p.type === 'wsmoke' || p.type === 'puff') { puffSplat(P.x, P.y, P.z - 0.5, Math.min(BW * 0.3, p.size * P.s * (p.type === 'psmoke' ? 0.45 + Math.min(1, (p.max - p.life - 0.3) / 1.2) * 0.75 : 1 + t * (p.type === 'puff' ? 0.8 : 0.6))), PUFF[p.type], t); continue; }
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
function brackets(c, x, y, r, col) {
  const L = Math.max(2, r >> 1); c.fillStyle = col;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    c.fillRect(x + sx * r - (sx > 0 ? L - 1 : 0), y + sy * r, L, 1); c.fillRect(x + sx * r, y + sy * r - (sy > 0 ? L - 1 : 0), 1, L);
  }
}
function markers() {
  const c = lctx;
  for (const e of enemies) {
    if (!e.alive) continue;
    const on = project(e.x, e.y, e.z) && P.x > 2 && P.x < BW - 2 && P.y > 2 && P.y < BH - 2;
    const dzr = e.z - player.z, col = e.ace ? '#ff5a3a' : '#f2a23c';
    if (on) {
      const x = Math.round(P.x), y = Math.round(P.y), r = Math.max(4, Math.round(e.M.len * 0.5 * P.s));
      brackets(c, x + 1, y + 1, r, '#16181d'); brackets(c, x, y, r, col);
      if (Math.abs(dzr) > 12 && !TOPV) { // above / below you
        const ay = y - r - 6;
        for (let i = 0; i < 3; i++) c.fillRect(x - i, dzr > 0 ? ay + i : ay + 2 - i, i * 2 + 1, 1);
      }
    } else {
      const dx = wrapD(e.x - cam.x), dy = wrapD(e.y - cam.y);
      let ax = TOPV ? dx : dx * cam.rx + dy * cam.ry; const fz = TOPV ? 1 : dx * cam.fx + dy * cam.fy;
      const ay = TOPV ? -dy : fz > 0 ? -(e.z - cam.z) * 0.3 : BH; if (fz <= 0 && Math.abs(ax) < 1) ax = 1;
      const k = Math.min((BW * 0.5 - 8) / Math.max(1e-3, Math.abs(ax)), (BH * 0.5 - 8) / Math.max(1e-3, Math.abs(ay)));
      const x = Math.round(BW * 0.5 + ax * k), y = Math.round(BH * 0.5 + ay * k);
      c.fillStyle = '#16181d'; c.fillRect(x - 3, y - 3, 7, 7); c.fillStyle = col; c.fillRect(x - 2, y - 2, 5, 5);
      c.fillStyle = '#16181d'; if (dzr > 12) c.fillRect(x, y - 1, 1, 3), c.fillRect(x - 1, y - 1, 3, 1); else if (dzr < -12) c.fillRect(x, y - 1, 1, 3), c.fillRect(x - 1, y + 1, 3, 1);
    }
  }
  const t = S.lockTarget;
  if (t && t.alive && !S.title && player.alive && project(t.x, t.y, t.z)) {
    const r = Math.max(7, Math.round(t.M.len * 0.55 * P.s)), x = Math.round(P.x), y = Math.round(P.y);
    c.fillStyle = S.locked ? '#ff5a3a' : ((S.time * 8 | 0) % 2 ? '#ffffff' : '#f2a23c');
    const L = Math.max(3, r >> 1);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      c.fillRect(x + sx * r - (sx > 0 ? L - 1 : 0), y + sy * r, L, 1); c.fillRect(x + sx * r, y + sy * r - (sy > 0 ? L - 1 : 0), 1, L);
    }
    if (S.locked) { c.fillRect(x - 1, y, 3, 1); c.fillRect(x, y - 1, 1, 3); }
    else { const pr = Math.round(clamp(S.lockT / PS.lock, 0, 1) * (r * 2)); c.fillRect(x - r, y + r + 3, pr, 1); }
  }
  if (!isTouch && ptr.inside && !S.title && S.time - ptr.moved < 4) {
    const x = Math.round(BW / 2 + ptr.nx * BW * 0.32), y = Math.round(BH / 2 + ptr.ny * BH * 0.32);
    brackets(c, x, y, 3, 'rgba(255,255,255,0.8)');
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

/* ---------------- cockpit view: canopy frame, HUD combiner, instrument panel ---------------- */
const FONT5 = Object.assign({
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', '/': '001001010100100', ':': '000010000010000', '.': '000000000000010',
}, FONT);
const tw = (s, sc = 1) => (s.length * 4 - 1) * sc;
function ctext(c, s, x, y, col, sc = 1) {
  c.fillStyle = col;
  for (let k = 0; k < s.length; k++) { const g = FONT5[s[k]]; if (!g) continue; for (let i = 0; i < 15; i++) if (g[i] === '1') c.fillRect(x + k * 4 * sc + (i % 3) * sc, y + ((i / 3) | 0) * sc, sc, sc); }
}
const KC = {
  frame: hex(0x202128), frameL: hex(0x3d3f49), frameD: hex(0x111216),
  dash: hex(0x2a2b32), panel: hex(0x33353d), bevL: hex(0x4e515b), bevD: hex(0x18191e), screw: hex(0x7a7d87), screwD: hex(0x26272d),
  bezel: hex(0x0f1013), rim: hex(0x575a64), rimL: hex(0x8f929c), face: hex(0x15161b), tick: hex(0xdedcd2), tickD: hex(0x80838c),
  label: hex(0x9ca0aa), white: hex(0xf4f3ea), amber: hex(0xffb43c), red: hex(0xff4a32), redD: hex(0x6a1e18), green: hex(0x6fe36a), greenD: hex(0x1d3a20), yellow: hex(0xffd23c),
  sky: hex(0x3f86cf), sky2: hex(0x5a9ddc), gnd: hex(0x8d5b34), gnd2: hex(0x6f4428), scr: hex(0x0c0803), plate: hex(0x24252b), plateT: hex(0x5d606a),
  tog: hex(0x111215), togL: hex(0xb9bcc4), knob: hex(0x1a1b20),
};
const AMB = [0x140c03, 0x3c2405, 0x6e400a, 0xa8640f, 0xe39a20, 0xffcf62, 0xfff0c4].map(hex);
const AMBD = [0x0e0802, 0x2c1a04, 0x523007, 0x7c4a0b, 0xa87218, 0xc89a48, 0xd8c49a].map(hex);
// a layer is a Uint32 pixel buffer that the cockpit is painted into
const mkL = (w, h) => ({ w, h, b: new Uint32Array(w * h) });
function lpx(L, x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < L.w && y < L.h) L.b[y * L.w + x] = c; }
function lrect(L, x, y, w, h, c) { for (let yy = Math.max(0, y | 0); yy < Math.min(L.h, (y + h) | 0); yy++) L.b.fill(c, yy * L.w + Math.max(0, x | 0), yy * L.w + Math.min(L.w, (x + w) | 0)); }
function lline(L, x0, y0, x1, y1, c) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
  for (let n = 0; n < 400; n++) { lpx(L, x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
}
function ltext(L, s, x, y, c, sc = 1) {
  for (let k = 0; k < s.length; k++) { const g = FONT5[s[k]]; if (!g) continue; for (let i = 0; i < 15; i++) if (g[i] === '1') lrect(L, x + k * 4 * sc + (i % 3) * sc, y + ((i / 3) | 0) * sc, sc, sc, c); }
}
// clock-face angle a (radians, clockwise from 12) to a point at radius rr
const ga = (cx, cy, a, rr) => [cx + Math.sin(a) * rr, cy - Math.cos(a) * rr];
function ltick(L, cx, cy, a, r0, r1, c) { const [x0, y0] = ga(cx, cy, a, r0), [x1, y1] = ga(cx, cy, a, r1); lline(L, x0, y0, x1, y1, c); }
function lpanel(L, x, y, w, h, fill) {
  lrect(L, x, y, w, h, fill);
  lrect(L, x, y, w, 1, KC.bevL); lrect(L, x, y, 1, h, KC.bevL); lrect(L, x, y + h - 1, w, 1, KC.bevD); lrect(L, x + w - 1, y, 1, h, KC.bevD);
  if (w > 24 && h > 18) for (const [sx, sy] of [[x + 2, y + 2], [x + w - 4, y + 2], [x + 2, y + h - 4], [x + w - 4, y + h - 4]]) {
    lpx(L, sx, sy, KC.screw); lpx(L, sx + 1, sy, KC.screwD); lpx(L, sx, sy + 1, KC.screwD); lpx(L, sx + 1, sy + 1, KC.screw);
  }
}
function lgauge(L, cx, cy, r) {
  for (let y = -r - 2; y <= r + 2; y++) for (let x = -r - 2; x <= r + 2; x++) {
    const d = Math.hypot(x, y);
    if (d <= r - 1) lpx(L, cx + x, cy + y, KC.face);
    else if (d <= r + 0.6) { const l = (-x - y) / (Math.max(1, d) * 1.414); lpx(L, cx + x, cy + y, l > 0.35 ? KC.rimL : l < -0.35 ? KC.bezel : KC.rim); }
    else if (d <= r + 2.2) lpx(L, cx + x, cy + y, KC.bezel);
  }
}
function ldisc(L, cx, cy, r, c) { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) lpx(L, cx + x, cy + y, c); }

const CK = { W: 0, H: 0, hint: 0, L: null, g: 1, vs: 0, rpm: 0.6 };
function buildCockpit() {
  const W = BW, H = BH, hint = Math.ceil(22 / PX), top = Math.round(H * 0.655), dh = H - top;
  // phones in portrait get a compact panel: the six-pack and the radar map
  const full = W >= H * 1.1, mid = full ? [['thr', 2.2], ['six', 7.0], ['rad', 6.6], ['eng', 3.6], ['clk', 4.6]] : [['six', 7.0], ['rad', 6.6]];
  const r = Math.max(7, Math.floor(Math.min(W / (full ? 33 : 14.8), (dh - hint - 9) / 4.8)));
  const g = Math.round(r * 0.4);
  const midW = mid.reduce((a, m) => a + Math.round(m[1] * r), 0) + g * (mid.length - 1);
  const side = full ? Math.max(r * 2, Math.floor((W - midW - g * 2) / 2)) : Math.max(0, Math.floor((W - midW - g * 2) / 2));
  const X = {}; let x = side + g;
  for (const [k, u] of mid) { X[k] = [x, Math.round(u * r)]; x += Math.round(u * r) + g; }
  X.lsw = [0, side]; X.rsw = [W - side, side];
  const py0 = 7, py1 = dh - hint - 3, gy = Math.round(py0 + Math.max(0, (py1 - py0 - 4.7 * r) / 2));
  const L = { W, H, hint, top, dh, r, X, gy, py0, py1, full };
  L.gauges = ['asi', 'att', 'alt', 'turn', 'hsi', 'vsi'].map((k, i) => ({ k, cx: Math.round(X.six[0] + 1.15 * r + (i % 3) * 2.35 * r), cy: Math.round(gy + 1.15 * r + (i / 3 | 0) * 2.4 * r) }));
  L.rad = { x: X.rad[0] + 2, y: gy, w: X.rad[1] - 4, h: Math.round(3.9 * r) };
  L.rad.ax = L.rad.x + (L.rad.w >> 1); L.rad.ay = L.rad.y + L.rad.h - 4; L.rad.R = Math.min(L.rad.h - 8, Math.floor(L.rad.w / 2 / Math.sin(50 * DEG)) - 2);
  const rs = Math.round(0.62 * r); L.rs = rs;
  if (full) {
  L.small = [['RPM', 0.9, 0.8], ['RPM', 2.7, 0.8], ['EGT', 0.9, 2.35], ['EGT', 2.7, 2.35]].map(([k, u, v], i) => ({ k, i, cx: Math.round(X.eng[0] + u * r), cy: Math.round(gy + v * r) }));
  L.fuel = { x: X.eng[0] + 3, y: Math.round(gy + 3.3 * r), w: X.eng[1] - 6 };
  L.clk = { x: X.clk[0], y: gy, w: X.clk[1], h: Math.round(1.65 * r) };
  const ay0 = Math.round(gy + 1.9 * r), ch = Math.max(8, Math.round(0.68 * r)), cw = Math.floor((X.clk[1] - 3) / 2);
  L.ann = ['PULL', 'LOW', 'SINK', 'OVER G', 'A/B', 'MSL', 'ROLL', 'AUTO'].map((t, i) => ({ t, x: X.clk[0] + (i % 2) * (cw + 3), y: ay0 + (i >> 1) * (ch + 2), w: cw, h: ch }));
  L.thr = { cx: X.thr[0] + (X.thr[1] >> 1), y0: Math.round(gy + 0.85 * r), y1: Math.round(gy + 4.4 * r) };
  }
  L.cmb = { x0: Math.round(W * (full ? 0.355 : 0.16)), x1: Math.round(W * (full ? 0.645 : 0.84)), y0: Math.round(H * 0.11), y1: top - Math.round(H * 0.035) };
  L.bore = Math.round(H * 0.33);

  // ---- canopy layer (transparent where the glass is)
  const T = mkL(W, top), tint = ((18 << 24) | (hex(0x9cffb0) & 0xffffff)) >>> 0;
  for (let y = 0; y < top; y++) {
    const t = y / top, xi = Math.round(W * (0.035 + 0.15 * Math.pow(1 - t, 1.7))), pw = Math.max(3, Math.round(W * (0.016 + 0.026 * t)));
    for (const side of [0, 1]) {
      const a = xi - pw, b = xi;
      for (let x = a; x <= b; x++) { const px = side ? W - 1 - x : x; lpx(T, px, y, x === b ? KC.frameL : x === a ? KC.frameD : KC.frame); }
    }
    // canopy bow across the top
    if (y < Math.round(H * 0.06)) for (let x = xi; x < W - xi; x++) {
      const u = (x - W / 2) / (W / 2), bh = Math.round(H * (0.014 + 0.04 * u * u));
      if (y < bh) lpx(T, x, y, y === bh - 1 ? KC.frameL : KC.frame);
    }
  }
  const C0 = L.cmb;
  for (let y = C0.y0 + 2; y < C0.y1; y++) for (let x = C0.x0 + 2; x < C0.x1 - 2; x++) T.b[y * W + x] = tint;
  lrect(T, C0.x0, C0.y0, 2, C0.y1 - C0.y0, KC.frame); lrect(T, C0.x1 - 2, C0.y0, 2, C0.y1 - C0.y0, KC.frame);
  lrect(T, C0.x0, C0.y0, C0.x1 - C0.x0, 2, KC.frame); lrect(T, C0.x0 + 1, C0.y0 + 1, C0.x1 - C0.x0 - 2, 1, KC.frameL);
  // HUD projector hump and the glareshield lip
  for (let y = C0.y1; y < top; y++) {
    const k = (y - C0.y1) / Math.max(1, top - C0.y1), x0 = Math.round(C0.x0 - W * 0.012 - k * W * 0.02), x1 = Math.round(C0.x1 + W * 0.012 + k * W * 0.02);
    lrect(T, x0, y, x1 - x0, 1, y === C0.y1 ? KC.frameL : KC.frame);
  }
  for (let x = 0; x < W; x++) {
    const u = (x - W / 2) / (W / 2), lh = 3 + Math.round(5 * u * u);
    for (let y = top - lh; y < top; y++) lpx(T, x, y, y === top - lh ? KC.frameL : KC.frameD);
  }
  const tc = document.createElement('canvas'); tc.width = W; tc.height = top;
  tc.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(T.b.buffer), W, top), 0, 0);
  L.topCv = tc;

  // ---- instrument panel (static parts)
  const D = mkL(W, dh);
  lrect(D, 0, 0, W, dh, KC.dash); lrect(D, 0, 0, W, 2, KC.bevD); lrect(D, 0, 2, W, 1, KC.bevL);
  const pr = (k, extra = 0) => lpanel(D, X[k][0] - 2, py0 - 2, X[k][1] + 4 + extra, py1 - py0 + 4, KC.panel);
  if (full) { lpanel(D, X.lsw[0] + 3, py0 - 2, X.lsw[1] - 4, py1 - py0 + 4, KC.panel); lpanel(D, X.rsw[0] + 1, py0 - 2, X.rsw[1] - 4, py1 - py0 + 4, KC.panel); }
  mid.forEach(([k]) => pr(k));
  // switch panels: rows of toggles, labels, two rotary knobs
  const rr = rng(77), LAB = ['BAT', 'GEN', 'NAV', 'LDG', 'PIT', 'ECM', 'IFF', 'APU', 'FCS', 'HYD', 'ANT', 'DEF', 'RDR', 'TGT', 'OXY', 'FLR'];
  for (const [k, x0] of full ? [['lsw', X.lsw[0] + 6], ['rsw', X.rsw[0] + 4]] : []) {
    const w = X[k][1] - 10, cols = Math.max(2, Math.floor(w / Math.max(13, 0.72 * r))), cwid = w / cols;
    for (let row = 0; row < 3; row++) for (let col = 0; col < cols; col++) {
      const tx = Math.round(x0 + col * cwid + cwid / 2) - 1, ty = Math.round(py0 + 7 + row * 0.95 * r);
      lrect(D, tx - 1, ty, 4, 4, KC.tog); lrect(D, tx - 1, ty, 4, 1, KC.bevL);
      const up = rr() < 0.6; lrect(D, tx + 0.5, up ? ty - 4 : ty + 3, 1, 4, KC.togL); lpx(D, tx + 0.5, up ? ty - 4 : ty + 6, KC.white);
      if (r >= 12) ltext(D, LAB[(rr() * LAB.length) | 0], tx - 5, ty + 8, KC.label);
    }
    const kr = Math.max(3, Math.round(0.36 * r)), ky = Math.round(py1 - kr - 6);
    for (const u of [0.3, 0.72]) {
      const kx = Math.round(x0 + w * u); ldisc(D, kx, ky, kr + 1, KC.bevD); ldisc(D, kx, ky, kr, KC.knob);
      const a = rr() * TAU; lline(D, kx, ky, kx + Math.sin(a) * kr, ky - Math.cos(a) * kr, KC.togL);
      for (let q = -2; q <= 2; q++) ltick(D, kx, ky, q * 0.5, kr + 3, kr + 4, KC.tickD);
    }
    lpx(D, x0 + 2, py0 + 1, KC.green); lpx(D, x0 + 3, py0 + 1, KC.green); lpx(D, x0 + w - 3, py0 + 1, KC.red); lpx(D, x0 + w - 2, py0 + 1, KC.red);
  }
  if (full) {
  // thrust quadrant
  const th = L.thr;
  ltext(D, 'THRUST', th.cx - (tw('THRUST') >> 1), gy - 1, KC.label);
  lrect(D, th.cx - 2, th.y0, 5, th.y1 - th.y0, KC.bevD); lrect(D, th.cx - 1, th.y0 + 1, 3, th.y1 - th.y0 - 2, hex(0x060607));
  for (let q = 0; q <= 8; q++) { const y = Math.round(th.y0 + (th.y1 - th.y0) * q / 8); lrect(D, th.cx + 5, y, q % 4 ? 2 : 4, 1, KC.tickD); }
  ltext(D, 'I', th.cx - 9, th.y1 - 5, KC.label);
  }
  // six-pack faces and their fixed markings
  for (const G of L.gauges) {
    lgauge(D, G.cx, G.cy, r);
    const { cx, cy } = G;
    if (G.k === 'asi') {
      for (let v = 0; v <= 800; v += 50) ltick(D, cx, cy, v / 800 * 1.7 * Math.PI, v % 100 ? r - 3 : r - 6, r - 1, KC.tick);
      ltext(D, 'KT', cx - 3, cy + Math.round(r * 0.38), KC.label);
    } else if (G.k === 'alt') {
      for (let q = 0; q < 50; q++) ltick(D, cx, cy, q / 50 * TAU, q % 5 ? r - 3 : r - 5, r - 1, q % 5 ? KC.tickD : KC.tick);
      if (r >= 16) for (let q = 0; q < 10; q++) { const [x, y] = ga(cx, cy, q / 10 * TAU, r * 0.62); ltext(D, String(q), Math.round(x) - 1, Math.round(y) - 2, KC.tick); }
    } else if (G.k === 'turn') {
      for (const a of [-90, 90, -110, 110]) ltick(D, cx, cy, a * DEG, r - 6, r - 1, KC.tick);
      ltext(D, 'L', cx - Math.round(r * 0.72), cy + Math.round(r * 0.32), KC.label); ltext(D, 'R', cx + Math.round(r * 0.72) - 2, cy + Math.round(r * 0.32), KC.label);
      const bw = Math.round(r * 0.95), by = cy + Math.round(r * 0.5);
      lrect(D, cx - (bw >> 1), by, bw, 5, hex(0x050506)); lrect(D, cx - (bw >> 1), by, bw, 1, KC.bevD);
      lrect(D, cx - 3, by, 1, 5, KC.tick); lrect(D, cx + 3, by, 1, 5, KC.tick);
    } else if (G.k === 'vsi') {
      const VA = v => -90 + Math.sign(v) * (Math.abs(v) <= 5 ? Math.abs(v) * 10 : Math.abs(v) <= 10 ? 50 + (Math.abs(v) - 5) * 8 : 90 + (Math.abs(v) - 10) * 5);
      for (const v of [-20, -15, -10, -5, -2.5, 0, 2.5, 5, 10, 15, 20]) ltick(D, cx, cy, VA(v) * DEG, Number.isInteger(v / 5) ? r - 6 : r - 3, r - 1, KC.tick);
      if (r >= 16) for (const v of [5, 10, 20]) for (const s of [1, -1]) { const [x, y] = ga(cx, cy, VA(v * s) * DEG, r * 0.58), t = String(v); ltext(D, t, Math.round(x - tw(t) / 2), Math.round(y) - 2, KC.tick); }
      ltext(D, 'VS', cx + 2, cy - 2, KC.label);
    } else if (G.k === 'hsi') {
      lrect(D, cx - 1, cy - r + 1, 3, 1, KC.yellow); lpx(D, cx, cy - r + 2, KC.yellow);
    }
  }
  // radar MAP display: bezel, screen, mode buttons
  const R0 = L.rad;
  lrect(D, R0.x - 2, R0.y - 2, R0.w + 4, R0.h + 4, KC.bevD); lrect(D, R0.x - 1, R0.y - 1, R0.w + 2, R0.h + 2, KC.frameL);
  L.btn = [];
  const bw = Math.floor((R0.w - 8) / 5), by = R0.y + R0.h + Math.max(3, Math.round(r * 0.22));
  for (let q = 0; q < 5; q++) { const bx = R0.x + 2 + q * (bw + 1) + 1; L.btn.push([bx, by, bw - 1, Math.max(4, Math.round(r * 0.36))]); lpanel(D, bx, by, bw - 1, Math.max(4, Math.round(r * 0.36)), KC.plate); }
  // engine gauges and fuel flow
  if (full) {
  for (const s of L.small) {
    lgauge(D, s.cx, s.cy, rs);
    for (let q = 0; q <= 6; q++) ltick(D, s.cx, s.cy, (-120 + q * 40) * DEG, rs - 3, rs - 1, q === 6 ? KC.red : KC.tick);
    ltext(D, s.k, s.cx - 5, s.cy + Math.round(rs * 0.35), KC.label);
  }
  ltext(D, 'FUEL FLOW', L.fuel.x, L.fuel.y, KC.label);
  ltext(D, 'L', L.fuel.x, L.fuel.y + 8, KC.label); ltext(D, 'R', L.fuel.x, L.fuel.y + 15, KC.label);
  // clock window
  lrect(D, L.clk.x, L.clk.y, L.clk.w, L.clk.h, KC.bevD); lrect(D, L.clk.x + 1, L.clk.y + 1, L.clk.w - 2, L.clk.h - 2, KC.scr);
  ltext(D, 'LOCAL', L.clk.x + 3, L.clk.y + 3, KC.label); ltext(D, 'TIME', L.clk.x + L.clk.w - 3 - tw('TIME'), L.clk.y + L.clk.h - 8, KC.label);
  }

  L.DS = D.b; L.D = mkL(W, dh); L.img = new ImageData(new Uint8ClampedArray(L.D.b.buffer), W, dh);
  CK.W = W; CK.H = H; CK.hint = hint; CK.L = L;
}

function cockpitHUD(L, hdg) {
  const c = lctx, j = player, C0 = L.cmb, G = '#86ff7e', cx = Math.round(cam.cx);
  c.save(); c.beginPath(); c.rect(C0.x0 + 2, C0.y0 + 2, C0.x1 - C0.x0 - 4, C0.y1 - C0.y0 - 2); c.clip();
  c.fillStyle = G;
  // heading tape
  const hy = C0.y0 + 5, ppd = (C0.x1 - C0.x0) / 90;
  for (let k = Math.ceil((hdg - 40) / 5) * 5; k <= hdg + 40; k += 5) {
    const x = Math.round(cx + (k - hdg) * ppd), big = k % 10 === 0;
    c.fillRect(x, hy + 7, 1, big ? 3 : 2);
    if (big) { const t = String(((k % 360) + 360) % 360 / 10).padStart(2, '0'); ctext(c, t, x - 3, hy, G); }
  }
  c.fillStyle = G; c.fillRect(cx, hy + 11, 1, 1); c.fillRect(cx - 1, hy + 12, 3, 1); c.fillRect(cx - 2, hy + 13, 5, 1);
  // pitch ladder, banked with the horizon
  const half = Math.round(BW * 0.075), gap = Math.round(BW * 0.03);
  for (let a = -60; a <= 60; a += 5) {
    const yc = cam.horizon - cam.F * Math.tan(a * DEG);
    if (yc < C0.y0 - 40 || yc > C0.y1 + 40) continue;
    const segs = a === 0 ? [[-half - 14, -6], [6, half + 14]] : [[-half, -gap], [gap, half]];
    for (const [s0, s1] of segs) for (let x = s0; x <= s1; x++) {
      if (a < 0 && ((x + 64) >> 1) % 2) continue;
      c.fillRect(cx + x, Math.round(yc + cam.shear * x), 1, 1);
    }
    if (a !== 0) {
      for (const sgn of [-1, 1]) {
        const xe = cx + sgn * half, ye = Math.round(yc + cam.shear * sgn * half);
        c.fillRect(xe, a > 0 ? ye : ye - 2, 1, 3);
        const t = String(Math.abs(a)); ctext(c, t, sgn > 0 ? xe + 3 : xe - 3 - tw(t), ye - 2, G);
      }
    }
  }
  // flight path marker
  const fy = Math.round(cam.horizon - cam.F * Math.tan(j.pitch));
  for (const [dx, dy] of [[-1, -3], [0, -3], [1, -3], [-2, -2], [2, -2], [-3, -1], [3, -1], [-3, 0], [3, 0], [-3, 1], [3, 1], [-2, 2], [2, 2], [-1, 3], [0, 3], [1, 3]]) c.fillRect(cx + dx, fy + dy, 1, 1);
  c.fillRect(cx - 8, fy, 5, 1); c.fillRect(cx + 4, fy, 5, 1); c.fillRect(cx, fy - 6, 1, 3);
  c.restore();
  // speed and altitude boxes with the readouts under them
  const by = L.bore - 5, kt = String(Math.round(j.speed * 4.6)), ft = String(Math.max(0, Math.round(j.z * 8)));
  const box = (x, w) => { c.fillStyle = G; c.fillRect(x, by, w, 1); c.fillRect(x, by + 9, w, 1); c.fillRect(x, by, 1, 10); c.fillRect(x + w - 1, by, 1, 10); };
  const lx = C0.x0 + 6, bw1 = tw('8888') + 6, rx = C0.x1 - 6 - (tw('88888') + 6);
  box(lx, bw1); ctext(c, kt, lx + bw1 - 3 - tw(kt), by + 3, G); ctext(c, 'KT', lx + bw1 - 3 - tw('KT'), by + 13, G);
  box(rx, tw('88888') + 6); ctext(c, ft, rx + tw('88888') + 3 - tw(ft), by + 3, G); ctext(c, 'FT', rx + tw('88888') + 3 - tw('FT'), by + 13, G);
  ctext(c, 'G ' + CK.g.toFixed(1), lx, by + 24, G);
  if (j.thrust > 0.5) ctext(c, 'A/B', lx, by + 32, G);
  ctext(c, 'MSL ' + S.msl, rx, by + 24, G);
  const t = S.lockTarget && S.lockTarget.alive ? S.lockTarget : null;
  ctext(c, 'R ' + (t ? String(Math.round(Math.hypot(wrapD(t.x - j.x), wrapD(t.y - j.y), t.z - j.z))) : '---'), rx, by + 32, G);
}

function drawCockpit(dt) {
  if (CK.W !== BW || CK.H !== BH || CK.hint !== Math.ceil(22 / PX)) buildCockpit();
  const L = CK.L, j = player, r = L.r, D = L.D, t = S.time;
  const hdg = ((Math.atan2(Math.cos(j.yaw), Math.sin(j.yaw)) / DEG) + 360) % 360;
  const k = Math.min(1, dt * 3);
  CK.g += ((1 / Math.cos(clamp(j.bank, -1.35, 1.35)) + (j.rollT > 0 ? 0.6 : 0) + Math.max(0, j.pitch) * 0.8) - CK.g) * k;
  CK.vs += ((j.vz || 0) - CK.vs) * k;
  CK.rpm += ((0.62 + 0.3 * j.thrust + 0.06 * clamp(j.speed / (PS ? PS.speed : 92) - 1, -1, 1)) - CK.rpm) * Math.min(1, dt * 1.5);
  cockpitHUD(L, hdg);
  lctx.drawImage(L.topCv, 0, 0);
  D.b.set(L.DS);
  if (L.full) {
  // thrust handle
  const th = L.thr, pos = clamp(0.45 + 0.55 * j.thrust, 0, 1), hy = Math.round(th.y1 - pos * (th.y1 - th.y0)), hw = Math.round(r * 1.3), hh = Math.max(4, Math.round(r * 0.42));
  ltext(D, 'A/B', th.cx - 7, th.y0 - 7 + 0, j.thrust > 0.5 ? KC.red : KC.redD);
  lrect(D, th.cx - (hw >> 1), hy - (hh >> 1), hw, hh, hex(0x3b3d45)); lrect(D, th.cx - (hw >> 1), hy - (hh >> 1), hw, 1, KC.rimL); lrect(D, th.cx - (hw >> 1), hy + (hh >> 1) - 1, hw, 1, KC.bevD);
  lrect(D, th.cx - (hw >> 1) + 2, hy - 1, hw - 4, 2, j.thrust > 0.5 ? KC.red : KC.bevD);
  }
  for (const G of L.gauges) {
    const { cx, cy } = G;
    if (G.k === 'asi') {
      const a = clamp(j.speed * 4.6 / 800, 0, 1) * 1.7 * Math.PI, [x, y] = ga(cx, cy, a, r - 3);
      lline(D, cx, cy, x, y, KC.white); ldisc(D, cx, cy, 1, KC.tickD);
    } else if (G.k === 'att') {
      const rb = r - 1, ca = Math.cos(j.bank), sa = Math.sin(j.bank), off = clamp(j.pitch / (40 * DEG), -1.2, 1.2) * rb;
      for (let y = -rb; y <= rb; y++) for (let x = -rb; x <= rb; x++) {
        if (x * x + y * y > rb * rb) continue;
        const v = x * sa + y * ca - off, u = x * ca - y * sa;
        let col = v < 0 ? (v < -rb * 0.5 ? KC.sky : KC.sky2) : KC.gnd;
        if (v >= 0 && v > rb * 0.5) col = KC.gnd2;
        if (Math.abs(v) < 0.6) col = KC.white;
        else if (Math.abs(Math.abs(v) - rb * 0.32) < 0.5 && Math.abs(u) < rb * 0.3) col = KC.white;
        lpx(D, cx + x, cy + y, col);
      }
      for (const a of [-60, -30, -20, -10, 0, 10, 20, 30, 60]) ltick(D, cx, cy, (a * DEG) + j.bank * 0, r - 4, r - 1, a === 0 ? KC.yellow : KC.white);
      lrect(D, cx - Math.round(r * 0.55), cy, Math.round(r * 0.35), 2, KC.yellow); lrect(D, cx + Math.round(r * 0.2), cy, Math.round(r * 0.35), 2, KC.yellow); lrect(D, cx - 1, cy - 1, 3, 3, KC.yellow);
    } else if (G.k === 'alt') {
      const f = j.z * 8, [x, y] = ga(cx, cy, (f % 1000) / 1000 * TAU, r - 3), [x2, y2] = ga(cx, cy, (f % 10000) / 10000 * TAU, r * 0.5);
      lline(D, cx, cy, x2, y2, KC.tickD); lline(D, cx, cy, x, y, KC.white);
      const s = String(Math.max(0, Math.round(f))).padStart(5, '0'), bx = cx - (tw(s) >> 1) - 2, by = cy + Math.round(r * 0.28);
      lrect(D, bx, by, tw(s) + 4, 9, hex(0x050506)); lrect(D, bx, by, tw(s) + 4, 1, KC.bevD); ltext(D, s, bx + 2, by + 2, KC.white);
      ldisc(D, cx, cy, 1, KC.tickD);
    } else if (G.k === 'turn') {
      const rate = clamp(-j.bank * 0.9, -1.2, 1.2), w = Math.round(r * 0.6);
      const dx = Math.cos(rate), dy = Math.sin(rate);
      lline(D, cx - dx * w, cy - dy * w, cx + dx * w, cy + dy * w, KC.white); lline(D, cx - dx * w, cy - dy * w + 1, cx + dx * w, cy + dy * w + 1, KC.white);
      ldisc(D, cx, cy, 2, KC.white); lline(D, cx, cy, cx + dy * 5, cy - dx * 5, KC.white);
      const bx = Math.round(cx + clamp(-j.bank * 0.25 + (j.rollT > 0 ? Math.sin(t * 20) : 0) * 0.3, -0.45, 0.45) * r * 0.95);
      ldisc(D, bx, cy + Math.round(r * 0.5) + 2, 2, hex(0x1b1c20)); ldisc(D, bx, cy + Math.round(r * 0.5) + 2, 1, KC.white);
    } else if (G.k === 'hsi') {
      for (let d = 0; d < 360; d += 10) ltick(D, cx, cy, (d - hdg) * DEG, d % 30 ? r - 3 : r - 5, r - 1, d % 30 ? KC.tickD : KC.tick);
      for (const [d, s] of [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']]) { const [x, y] = ga(cx, cy, (d - hdg) * DEG, r * 0.62); ltext(D, s, Math.round(x) - 1, Math.round(y) - 2, d === 0 ? KC.amber : KC.white); }
      lrect(D, cx, cy - 5, 1, 9, KC.yellow); lrect(D, cx - 4, cy - 1, 9, 2, KC.yellow); lrect(D, cx - 2, cy + 3, 5, 1, KC.yellow);
      lrect(D, cx - 1, cy - r + 1, 3, 1, KC.yellow); lpx(D, cx, cy - r + 2, KC.yellow);
    } else if (G.k === 'vsi') {
      const v = clamp(CK.vs / 3, -20, 20), av = Math.abs(v), ang = -90 + Math.sign(v) * (av <= 5 ? av * 10 : av <= 10 ? 50 + (av - 5) * 8 : 90 + (av - 10) * 5);
      const [x, y] = ga(cx, cy, ang * DEG, r - 3); lline(D, cx, cy, x, y, KC.white); ldisc(D, cx, cy, 1, KC.tickD);
    }
  }
  // radar MAP: terrain under a forward fan, range rings, sweep, contacts
  const R0 = L.rad, RN = 460, sc = RN / R0.R, cy0 = Math.cos(j.yaw), sy0 = Math.sin(j.yaw), half = 50 * DEG;
  const sweep = Math.sin(t * 1.4) * half;
  for (let y = R0.y; y < R0.y + R0.h; y++) for (let x = R0.x; x < R0.x + R0.w; x++) {
    const rx = x - R0.ax, ry = y - R0.ay, d = Math.hypot(rx, ry), a = Math.atan2(rx, -ry);
    let col = KC.scr;
    if (ry <= 0 && d <= R0.R && Math.abs(a) <= half) {
      const fw = -ry * sc, rt = rx * sc, wx = j.x + cy0 * fw + sy0 * rt, wy = j.y + sy0 * fw - cy0 * rt, i = tidx(wx, wy);
      let lv = SEA[i] ? (BAYER4[(x & 3) | ((y & 3) << 2)] < 0.12 ? 1 : 0) : HMAP[i] < 3 ? 2 : HMAP[i] < 14 ? 3 : HMAP[i] < 30 ? 4 : 5;
      const da = Math.abs(a - sweep); if (da < 0.05) lv = Math.min(6, lv + 2); else if (da < 0.12) lv = Math.min(6, lv + 1);
      if (Math.abs(d - R0.R / 3) < 0.6 || Math.abs(d - R0.R * 2 / 3) < 0.6 || Math.abs(Math.abs(a) - half) < 0.012 || Math.abs(d - R0.R) < 0.7) lv = Math.max(lv, 3);
      col = (y & 1 ? AMBD : AMB)[lv];
    }
    D.b[y * D.w + x] = col;
  }
  for (const e of enemies) {
    if (!e.alive) continue;
    const dx = wrapD(e.x - j.x), dy = wrapD(e.y - j.y), fw = dx * cy0 + dy * sy0, rt = dx * sy0 - dy * cy0;
    const px = Math.round(R0.ax + rt / sc), py = Math.round(R0.ay - fw / sc);
    if (fw > 0 && Math.hypot(px - R0.ax, py - R0.ay) < R0.R && Math.abs(Math.atan2(rt, fw)) < half) {
      const on = (t * 4 | 0) % 2 || S.lockTarget === e; lrect(D, px - 1, py - 1, 3, 3, on ? AMB[6] : AMB[4]);
    }
  }
  lline(D, R0.ax - 3, R0.ay, R0.ax, R0.ay - 4, AMB[6]); lline(D, R0.ax + 3, R0.ay, R0.ax, R0.ay - 4, AMB[6]);
  ltext(D, 'MAP', R0.x + 3, R0.y + 3, AMB[5]); ltext(D, '1.0NM', R0.x + R0.w - 3 - tw('1.0NM'), R0.y + 3, AMB[5]);
  const hs = String(Math.round(hdg) % 360).padStart(3, '0'), lt = S.lockTarget && S.lockTarget.alive ? S.lockTarget : enemies.find(e => e.alive);
  ltext(D, hs, R0.x + 3, R0.y + R0.h - 8, AMB[5]);
  const rs = 'R' + (lt ? Math.round(Math.hypot(wrapD(lt.x - j.x), wrapD(lt.y - j.y))) : '---'); ltext(D, rs, R0.x + R0.w - 3 - tw(rs), R0.y + R0.h - 8, AMB[5]);
  L.btn.forEach(([bx, by, bw, bh], q) => { lrect(D, bx + 2, by + 2, bw - 4, Math.max(1, bh - 4), q === 1 ? hex(0xff8a1e) : KC.bevD); });
  if (L.full) {
  // engines and fuel flow
  for (const s of L.small) {
    const v = s.k === 'RPM' ? CK.rpm + (s.i ? 0.006 : 0) : 0.35 + CK.rpm * 0.55 + (s.i === 3 ? 0.01 : 0);
    const [x, y] = ga(s.cx, s.cy, (-120 + clamp(v, 0, 1) * 240) * DEG, L.rs - 2); lline(D, s.cx, s.cy, x, y, KC.white);
  }
  const segN = 8, segW = Math.max(2, Math.floor((L.fuel.w - 8) / segN) - 1), lit = Math.round(segN * clamp(0.3 + 0.65 * j.thrust + 0.05 * Math.sin(t * 3), 0, 1));
  for (const [row, off] of [[0, 0], [1, 1]]) for (let q = 0; q < segN; q++) lrect(D, L.fuel.x + 6 + q * (segW + 1), L.fuel.y + 8 + row * 7, segW, 5, q < lit - off * (t % 2 < 1 ? 0 : 0) ? KC.green : KC.greenD);
  // clock
  const now = new Date(), cs = String(now.getHours()).padStart(2, '0') + (now.getSeconds() % 2 ? ':' : ' ') + String(now.getMinutes()).padStart(2, '0');
  const csc = L.clk.w > tw(cs, 2) + 8 && L.clk.h > 22 ? 2 : 1;
  ltext(D, cs, L.clk.x + ((L.clk.w - tw(cs, csc)) >> 1), L.clk.y + ((L.clk.h - 5 * csc) >> 1) + 1, KC.amber, csc);
  // annunciators
  const g0 = Math.max(0, groundAt(j.x, j.y)), agl = j.z - g0, blink = (t * 4 | 0) % 2;
  const ON = {
    PULL: agl < 22 && j.pitch < -0.08 && blink ? KC.red : 0, LOW: agl < 30 ? hex(0xff8a1e) : 0, SINK: CK.vs < -14 && agl < 90 ? hex(0xff8a1e) : 0,
    'OVER G': CK.g > 2.6 ? KC.red : 0, 'A/B': j.thrust > 0.5 ? hex(0xff8a1e) : 0, MSL: S.msl > 0 ? KC.yellow : 0, ROLL: j.rollT > 0 ? hex(0xff8a1e) : 0, AUTO: 0,
  };
  for (const A of L.ann) {
    const on = ON[A.t];
    lrect(D, A.x, A.y, A.w, A.h, KC.bevD); lrect(D, A.x + 1, A.y + 1, A.w - 2, A.h - 2, on || KC.plate);
    ltext(D, A.t, A.x + ((A.w - tw(A.t)) >> 1), A.y + ((A.h - 5) >> 1), on ? hex(0x1a1208) : KC.plateT);
  }
  }
  lctx.putImageData(L.img, 0, L.top);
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
  const V = viewNow(); TOPV = V === 2; TOPK = BW / 360;
  if (TOPV) renderTop(); else { renderVoxel(); drawSun(); }
  MASK.fill(0); SMASK.fill(0);
  if (V !== 1) drawJetShadow(player);
  for (const e of enemies) drawJetShadow(e);
  drawClouds();
  for (const e of enemies) drawJet(e, 2);
  if (V !== 1) drawJet(player, 1);
  outlinePass(1); outlinePass(2);
  for (const e of enemies) if (e.alive) drawTrails(e, hex(0xf3f7fb), hex(0xdbe5ef));
  if (V !== 1) drawTrails(player, hex(0xffffff), hex(0xe2ebf3));
  drawMissiles(); drawBullets(); drawParticles(); drawPilot();
  lctx.putImageData(IMG, 0, 0);
  if (!S.title) { markers(); if (V === 1) drawCockpit(dt); else { if (player.alive) altTape(); if (V === 0) speedLines(dt); } }
  TOPV = false;
  if (S.flash > 0) { lctx.fillStyle = `rgba(255,240,210,${(S.flash * 0.55).toFixed(2)})`; lctx.fillRect(0, 0, BW, BH); }
  const sh = S.shake > 0 ? S.shake * PX * 1.5 : 0, ox = sh ? Math.round(rnd(-1, 1) * sh) : 0, oy = sh ? Math.round(rnd(-1, 1) * sh) : 0;
  if (ox || oy) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height); }
  ctx.drawImage(low, ox, oy, BW * PX, BH * PX);
}
