'use strict';
// ---------------------------------------------------------------------------
// The Archive (docs/GAMEPLAN.md, The Witnesses and the Archive): after the
// end, a vast, broken Greco-Roman hall where you walk, a glitching black
// figure, among the things you ate, in silence; under a dark pyramid in the
// sky with a crackling singularity at its apex, which you never get nearer.
// One hall, long and wide, with relics from all ten scales down its nave in
// ten sections, one for each form: I. Flotsam (what the raft ate) by the door
// you came in at, to X. Galaxies (what the end ate) by the great doors at the
// far end. Each section opens with its numeral carved in the floor; the
// columns go from Doric to Ionic to Corinthian and the hall falls further into
// ruin the further you go. The great doors lead out onto the plain, and the
// set piece (climb.js) plays as soon as you're through them. The exhibits and
// their tablets are in exhibits.js.
//
// You walk (W, S; A and D step aside), look round with the mouse (click to
// capture it; or the arrows turn you), blink with Shift (a few metres the way
// you're walking, through whatever stands in the way but not the walls), and
// jump with Space, though there's nowhere to jump to.
//
// It runs on its own (?archive=1; the end of a run brings you here with its
// seed): its own frame, input and drawing, none of the sea's. The record
// (record.js) is read back from local storage; for a section it has nothing
// for, a section's worth is made up from the seed.
//
//   ?archive=1&hall=5   start at section V
//   ?archive=1&climb=1  start at the great doors, on the way out
//   ] (dev mode)        on to the next section (in the last, out; on the climb, on)
//
// Drawing: a small software renderer at art-pixel resolution. Per pixel, the
// floor (marble tiles, cracks, light falling through the holes in the roof),
// the coffered roof and its holes, and through them the sky: the pyramid at
// infinity, and the singularity. Then everything else (columns, beams, walls,
// rubble, plinths, the exhibits) as flat-shaded triangles into a z-buffer, lit
// by the sky and by the singularity's violet light, fogged with distance and
// posterised along colour ramps with ordered dithering. You're drawn in
// screen space (always seen from behind), into the same z-buffer.
// ---------------------------------------------------------------------------

const AR_TAU = Math.PI * 2;
const AR_HS = 1.35;                                   // the hall's scale: its columns, beams, walls and doors (it was 1 when there were ten halls)
const AR_BAY = 7, AR_COLX = 11, AR_WALLX = 19, AR_ROOF = 13.6 * AR_HS, AR_DOOR = 3.4; // the hall (m): bays, colonnades, outer walls, roof, the great doorway's half width
const AR_FLX = AR_WALLX + 0.5;                        // the marble floor's half width (m)
const AR_PLX = 5.2, AR_PLH = 1.35;                    // plinths: how far out from the middle, how tall (m)
const AR_WALK = 2.5, AR_BACKW = 1.2, AR_SIDEW = 1.9, AR_TURN = 2.3; // walking (m/s), forward, back and aside; turning on the arrows (rad/s)
const AR_STRIDE = 0.95;                               // a step (m)
const AR_MOUSE = 0.0026, AR_PITCH = [-0.55, 0.75];    // the mouse: radians a pixel; how far you can look down and up (rad)
const AR_BLINK = { d: 6.5, cd: 0.45, cam: 9, fade: 0.55 }; // a blink: how far (m), how soon you can again (s), how fast the camera catches up, how long your afterimage lasts (s)
const AR_JUMP = { v: 4.8, g: 13 };                    // a jump: up at (m/s), falling at (m/s²): about 0.9 m, and 0.75 s in the air
const AR_FIG = 1.85;                                  // you (m)
const AR_CAM = { back: 5.2, up: 2.3, pitch: -0.12, idle: 4, look: 0.36 }; // the camera: behind you, above, looking down; standing still this long (s), it looks up this much (rad)
const AR_FOG = 60;                                    // the haze (m)
const AR_PYR = { az: 0.1, el: 0.5, hw: 0.95, ridge: 0.2, on: true }; // the pyramid in the sky (rad): azimuth, apex elevation, half width, the near corner's ridge (it comes to you, at the end: climb.js)
const AR_LS = arNorm([0.45, 1, -0.35]), AR_LV = arDir(AR_PYR.az, AR_PYR.el); // light from the sky, and from the singularity
const AR_AMB = 0.25, AR_KS = 0.48, AR_KV = 0.3;       // ...ambient, and how strong each is
const AR_HAZE = 2.3;                                  // the haze, on the ramps
const AR_SHX = AR_LS[0] / AR_LS[1] * AR_ROOF, AR_SHZ = AR_LS[2] / AR_LS[1] * AR_ROOF; // (where the roof's shadow falls)
const AR_READ = 0.7, AR_NEAR = 2.6, AR_CPS = 38;      // a tablet reads out once you've stood this long (s) this near (m), at this many letters a second
// The sections of the hall: their numbers and names, whether each thing gets a plinth (or each
// group), how broken they are, and what you're torn into there (the tiles that show through your
// glitches: see arFragTiles).
const AR_HALLS = [
  { n: 'I', name: 'FLOTSAM', each: true, decay: 0 },
  { n: 'II', name: 'CRAFT', each: true, decay: 0.1 },
  { n: 'III', name: 'ISLANDS', decay: 0.2 },
  { n: 'IV', name: 'THE COUNTRY', decay: 0.3 },
  { n: 'V', name: 'CITIES', decay: 0.4 },
  { n: 'VI', name: 'THE WORLD', decay: 0.5 },
  { n: 'VII', name: 'THE DEEP', decay: 0.6 },
  { n: 'VIII', name: 'WORLDS', decay: 0.7 },
  { n: 'IX', name: 'STARS', decay: 0.8 },
  { n: 'X', name: 'GALAXIES', decay: 0.95 },
];
const AR_SEC_MAX = 8;                                 // plinths in a section, at most

const ARCH = {
  on: /[?&]archive=1/.test(location.search),
  t: 0, ht: 0, hall: null, rec: null, fig: null, cam: null, V: null, end: null, fogK: 4, cullZ: 200, view: null, shake: 0,
  sec: -1, secSeen: new Set(), cardSec: -1, startSec: 0, ghosts: [], blinkCD: 0, blinkHeld: false, jumpHeld: false,
  img: null, buf: null, zb: null, dith: null, w: 0, h: 0,
  arcs: [], arcT: 0, flash: 0, flashT: 6, trail: [], reading: null, readT: 0, panel: null, panelA: 0, leave: null, card: null, frags: null,
};

// ---- the mouse: it looks round (click to capture it, for turning without end) --------------------------
// Pointer events from a mouse only: a touch screen keeps the held pointer as a stick. Losing the
// capture (Esc) pauses, as Esc does everywhere else.
const AR_LOOK = { dx: 0, dy: 0, idle: 9, mouse: false, locked: false };
if (ARCH.on) {
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || PAUSE.on) return;
    const mx = e.movementX || 0, my = e.movementY || 0;
    if (!AR_LOOK.locked && (Math.abs(mx) > 90 || Math.abs(my) > 90)) return; // (coming back into the page: a jump, not a look)
    AR_LOOK.dx += clamp(mx, -200, 200); AR_LOOK.dy += clamp(my, -200, 200); AR_LOOK.idle = 0;
  });
  addEventListener('pointerdown', e => {
    AR_LOOK.mouse = e.pointerType === 'mouse';
    if (ARCH.end) { if (!PAUSE.on) arEndClick(e.clientX, e.clientY); return; } // (out on the plain the mouse is free: a click brings down a meteor)
    if (!AR_LOOK.mouse || AR_LOOK.locked || !canvas.requestPointerLock) return;
    try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (err) { /* (no capture: the mouse still looks while it's over the page) */ }
  });
  document.addEventListener('pointerlockchange', () => {
    const was = AR_LOOK.locked;
    AR_LOOK.locked = document.pointerLockElement === canvas;
    if (was && !AR_LOOK.locked && !ARCH.end) setPause(true); // (not when the set piece lets it go)
  });
}

function arNorm(v) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
function arDir(az, el) { return [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)]; }

// ---- colour ramps (dark to light; the low end shared, so the haze is one colour) ----------------
function arRamp(stops, n = 10) {
  const cs = stops.map(hexRGB), out = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i / (n - 1) * (cs.length - 1), k = Math.min(cs.length - 2, Math.floor(p)), t = p - k, a = cs[k], b = cs[k + 1];
    out[i] = pk(rgbHex(Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)));
  }
  return out;
}
const AM = {
  marble: 0, violet: 1, wood: 2, dwood: 3, iron: 4, glass: 5, paper: 6, fish: 7, fback: 8, red: 9, white: 10, gold: 11, stone: 12, shark: 13, cloth: 14,
  grass: 15, sea: 16, sand: 17, snow: 18, lava: 19, pink: 20, blue: 21, roof: 22, light: 23, black: 24, rust: 25, gas: 26, cyan: 27, pyr: 28,
};
const AR_RAMPS = [
  ['#09070d', '#1f1929', '#3d3447', '#6a6170', '#a29aa1', '#e2dbd3'], // marble
  ['#09070d', '#1d1729', '#33294a', '#4f4170', '#7a6a9c', '#b8acd2'], // marble in the singularity's light
  ['#09070d', '#24160f', '#46291a', '#704428', '#9b6538', '#c99158'], // wood
  ['#09070d', '#1a100c', '#311d14', '#4d2f1f', '#6b452c', '#8c5e3c'], // dark wood
  ['#09070d', '#17151b', '#29262f', '#3f3b46', '#5c5763', '#837d88'], // iron
  ['#09070d', '#0e1c16', '#1a3527', '#2a5640', '#447e5e', '#7ab48e'], // glass
  ['#09070d', '#2a2520', '#4f473b', '#7f7461', '#b3a78e', '#e5dcc3'], // paper
  ['#09070d', '#121c28', '#22364a', '#3a5873', '#6687a3', '#b4cddc'], // a fish's silver
  ['#09070d', '#0b1220', '#142238', '#1f3452', '#2f4b70', '#4a6c93'], // a fish's back
  ['#09070d', '#2a0b10', '#521419', '#822126', '#b23a36', '#e0705e'], // red
  ['#09070d', '#24202a', '#4b4552', '#7f7a85', '#bcb8bc', '#f2efe8'], // white
  ['#09070d', '#2a1d08', '#5a3e10', '#8f6518', '#c4932a', '#f0c85a'], // gold
  ['#09070d', '#1a1620', '#302a36', '#4a434f', '#6a636f', '#8f8894'], // stone
  ['#09070d', '#151920', '#262d37', '#3c4552', '#5a6574', '#86909c'], // shark
  ['#09070d', '#120e16', '#1f1926', '#2e2637', '#40364b', '#564a63'], // cloth
  ['#09070d', '#0f1d12', '#1c3820', '#2f5a30', '#4f8a44', '#8cc46a'], // grass
  ['#09070d', '#0a1428', '#112a4e', '#1c4a7e', '#3478b0', '#74b4dc'], // sea
  ['#09070d', '#2a2216', '#54442a', '#8a7248', '#c0a66e', '#ecd9a2'], // sand
  ['#09070d', '#1e2430', '#3e4a60', '#6e7f9c', '#aebed6', '#eef4fc'], // snow
  ['#09070d', '#2e0a06', '#6a1a08', '#b23a0c', '#f07018', '#ffd060'], // lava
  ['#09070d', '#2a0e24', '#581c4a', '#94307a', '#d058a8', '#ffa8d8'], // pink
  ['#09070d', '#0e1430', '#1e2e66', '#3a5aa8', '#6e9ae6', '#c4dcff'], // blue
  ['#09070d', '#2a0e0c', '#541c16', '#8a3024', '#c04a34', '#e8806a'], // roof tiles
  ['#09070d', '#3a2c12', '#7a5a1c', '#c09030', '#f4d060', '#fff8d8'], // light (it glows)
  ['#020104', '#06040a', '#0b0812', '#120d1c', '#1a1428', '#251c38'], // black
  ['#09070d', '#2a120a', '#5a2410', '#8a3a18', '#c06030', '#e8a868'], // rust
  ['#09070d', '#2a2014', '#5a4228', '#8f6c44', '#c49a68', '#ecd2a4'], // a gas giant's bands
  ['#09070d', '#0c2028', '#164050', '#256a80', '#46a0b8', '#9ad8e8'], // cyan
  ['#020104', '#07050c', '#0f0a1a', '#1a122c', '#2a1e48', '#46327a'], // the pyramid
].map(s => arRamp(s));
const AR_EMIS = new Float32Array(AR_RAMPS.length); AR_EMIS[AM.light] = 3.6; AR_EMIS[AM.lava] = 1.8; // (they glow)
// points: stars, lights, glints
const AR_PT = {
  white: pk('#ffffff'), warm: pk('#ffe8b0'), gold: pk('#ffd060'), blue: pk('#c4dcff'), pink: pk('#ffa8d8'), red: pk('#ff8a6a'), cyan: pk('#9af0ff'),
  dim: pk('#5a4e72'), glint: pk('#cfc8e0'),
};
const AR_SKY = arRamp(['#05030a', '#0b0714', '#150e22', '#221832', '#2e2142', '#4a3470', '#8a6ac0', '#e8dcff'], 12);
const AR_PYRC = arRamp(['#040307', '#09060e', '#110c1b', '#1d142f', '#30224f', '#4c3680', '#7a5cc0'], 8);
const AR_STAR = [pk('#4a4260'), pk('#77708e'), pk('#a8a0c4')];
const AR_FIGC = { body: pk('#07050b'), edge: pk('#1b1428'), ghost: pk('#2a1d4a'), rim: pk('#2c2142'), lit: pk('#6a56a6') }; // (lit: your edges in the singularity's light, on the climb)
const AR_FOGLUT = (() => { const t = new Float32Array(1024); for (let i = 0; i < 1024; i++) t[i] = 1 - Math.exp(-(i / 4) / AR_FOG); return t; })(); // (by z, quarter metres)

// ---- meshes: flat-shaded triangles, 12 numbers each (three corners, then the normal) ----------
function arMesh() { return { t: [], m: [], ds: [], bs: null }; }
// A triangle; its normal points away from ref (a point inside the solid), or it's double-sided.
function arTri(M, a, b, c, mat, ref, ds) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const L = Math.hypot(nx, ny, nz);
  if (L < 1e-9) return;
  nx /= L; ny /= L; nz /= L;
  if (ref) {
    const gx = (a[0] + b[0] + c[0]) / 3 - ref[0], gy = (a[1] + b[1] + c[1]) / 3 - ref[1], gz = (a[2] + b[2] + c[2]) / 3 - ref[2];
    if (nx * gx + ny * gy + nz * gz < 0) { nx = -nx; ny = -ny; nz = -nz; }
  }
  M.t.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], nx, ny, nz); M.m.push(mat); M.ds.push(ds ? 1 : 0);
}
function arQuad(M, a, b, c, d, mat, ref, ds) { arTri(M, a, b, c, mat, ref, ds); arTri(M, a, c, d, mat, ref, ds); }
function arFinish(M) {
  M.t = Float32Array.from(M.t); M.m = Uint8Array.from(M.m); M.ds = Uint8Array.from(M.ds);
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < M.t.length; i += 12) for (let k = 0; k < 9; k += 3) {
    const x = M.t[i + k], y = M.t[i + k + 1], z = M.t[i + k + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  M.bs = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2];
  return M;
}
// Placing a part: scale (s, and sx sy sz), then turn about z, x and y, then move (x y z).
function arX(X = {}) {
  const s = X.s ?? 1, sx = s * (X.sx ?? 1), sy = s * (X.sy ?? 1), sz = s * (X.sz ?? 1);
  const cz = Math.cos(X.rz || 0), snz = Math.sin(X.rz || 0), cx = Math.cos(X.rx || 0), snx = Math.sin(X.rx || 0), cy = Math.cos(X.ry || 0), sny = Math.sin(X.ry || 0);
  const ox = X.x || 0, oy = X.y || 0, oz = X.z || 0;
  return p => {
    let x = p[0] * sx, y = p[1] * sy, z = p[2] * sz, t;
    t = x * cz - y * snz; y = x * snz + y * cz; x = t;
    t = y * cx - z * snx; z = y * snx + z * cx; y = t;
    t = x * cy + z * sny; z = -x * sny + z * cy; x = t;
    return [x + ox, y + oy, z + oz];
  };
}
const arMat = m => (typeof m === 'function' ? m : () => m);
function arBox(M, X, hx, hy, hz, mat) {
  const f = arX(X), P = [], mf = arMat(mat);
  for (let i = 0; i < 8; i++) P.push(f([i & 1 ? hx : -hx, i & 2 ? hy : -hy, i & 4 ? hz : -hz]));
  const c = f([0, 0, 0]);
  [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]].forEach((q, k) => arQuad(M, P[q[0]], P[q[1]], P[q[2]], P[q[3]], mf(k), c));
}
// A solid of revolution about the local y axis: rings [[radius, y], ...]; jag raises the last ring's
// corners (a broken top); caps closes the ends.
function arLathe(M, X, rings, sides, mat, jag, caps = [1, 1]) {
  const f = arX(X), n = rings.length, P = [], mf = arMat(mat);
  for (let k = 0; k < n; k++) {
    const row = [];
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * AR_TAU;
      row.push(f([rings[k][0] * Math.cos(a), rings[k][1] + (jag && k === n - 1 ? jag[j] : 0), rings[k][0] * Math.sin(a)]));
    }
    P.push(row);
  }
  for (let k = 0; k < n - 1; k++) {
    const ref = f([0, (rings[k][1] + rings[k + 1][1]) / 2, 0]);
    for (let j = 0; j < sides; j++) { const j1 = (j + 1) % sides; arQuad(M, P[k][j], P[k][j1], P[k + 1][j1], P[k + 1][j], mf(k, j), ref); }
  }
  if (caps[0] && rings[0][0] > 0) {
    const c = f([0, rings[0][1], 0]), ref = f([0, (rings[0][1] + rings[1][1]) / 2, 0]);
    for (let j = 0; j < sides; j++) arTri(M, c, P[0][j], P[0][(j + 1) % sides], mf(-1, j), ref);
  }
  if (caps[1] && rings[n - 1][0] > 0) {
    const top = rings[n - 1][1] + (jag ? jag.reduce((a, b) => a + b, 0) / jag.length : 0);
    const c = f([0, top, 0]), ref = f([0, (rings[n - 2][1] + rings[n - 1][1]) / 2, 0]);
    for (let j = 0; j < sides; j++) arTri(M, c, P[n - 1][j], P[n - 1][(j + 1) % sides], mf(n - 1, j), ref);
  }
}
// A ring in the local xy plane (facing z).
function arTorus(M, X, R, r, segs, sides, mat) {
  const f = arX(X), P = [], mf = arMat(mat);
  for (let i = 0; i < segs; i++) {
    const u = (i / segs) * AR_TAU, row = [];
    for (let j = 0; j < sides; j++) { const v = (j / sides) * AR_TAU, q = R + r * Math.cos(v); row.push(f([q * Math.cos(u), q * Math.sin(u), r * Math.sin(v)])); }
    P.push(row);
  }
  for (let i = 0; i < segs; i++) {
    const i1 = (i + 1) % segs, um = ((i + 0.5) / segs) * AR_TAU, ref = f([R * Math.cos(um), R * Math.sin(um), 0]);
    for (let j = 0; j < sides; j++) { const j1 = (j + 1) % sides; arQuad(M, P[i][j], P[i][j1], P[i1][j1], P[i1][j], mf(i, j), ref); }
  }
}
// A prism: a polygon in the local xy plane, d thick (z from -d/2 to d/2).
function arPrism(M, X, pts, d, mat) {
  const f = arX(X), n = pts.length, A = pts.map(p => f([p[0], p[1], -d / 2])), B = pts.map(p => f([p[0], p[1], d / 2]));
  const cx = pts.reduce((a, p) => a + p[0], 0) / n, cy = pts.reduce((a, p) => a + p[1], 0) / n, c = f([cx, cy, 0]);
  for (let k = 1; k < n - 1; k++) { arTri(M, A[0], A[k], A[k + 1], mat, c); arTri(M, B[0], B[k], B[k + 1], mat, c); }
  for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; arQuad(M, A[k], A[k1], B[k1], B[k], mat, c); }
}
function arFlat(M, X, pts, mat) { const f = arX(X), P = pts.map(f); for (let k = 1; k < P.length - 1; k++) arTri(M, P[0], P[k], P[k + 1], mat, null, true); }

// ---- the record, read back ------------------------------------------------------------------
function arLoadRecord() {
  for (const k of [REC_KEY, REC_PREV]) {
    try {
      const o = JSON.parse(localStorage.getItem(k) || 'null');
      if (o && o.groups && o.groups.length) {
        return { seed: o.seed, name: o.name, t: o.t, groups: o.groups.map(a => ({ key: a[0], kind: a[1], name: a[2], ck: a[3], form: a[4], t: a[5], n: a[6], souls: a[7], aware: a[8], samples: a[9] || [], lines: a[10] || [], x: a[11] || 0 })) };
      }
    } catch (e) { /* (unreadable: as if there were none) */ }
  }
  return null;
}
// ---- the hall -------------------------------------------------------------------------------------
// What a section shows: in I and II each named thing (a few from each group, a message bottle
// always), from III on each group; at most max, the biggest of each kind first.
function arPickItems(groups, each, max = AR_SEC_MAX) {
  if (each) {
    const per = groups.length > 8 ? 2 : groups.length > 4 ? 3 : 8, out = [];
    let left = max;
    for (const g of groups) {
      if (left <= 0) break;
      const ss = g.samples.filter(s => s === 'MESSAGE BOTTLE').concat(g.samples.filter(s => s !== 'MESSAGE BOTTLE')).slice(0, Math.min(per, left));
      if (ss.length) { out.push(ss.map(s => ({ g, s, i: g.samples.indexOf(s) }))); left -= ss.length; }
    }
    return out;
  }
  const kinds = new Map();
  for (const g of groups.slice().sort((a, b) => (b.souls + b.n) - (a.souls + a.n))) { if (!kinds.has(g.kind)) kinds.set(g.kind, []); kinds.get(g.kind).push(g); }
  const pick = [], lists = [...kinds.values()];
  for (let k = 0; pick.length < max && lists.some(l => l.length > k); k++) for (const l of lists) if (l[k] && pick.length < max) pick.push(l[k]);
  return pick.sort((a, b) => a.t - b.t).map(g => [{ g, s: g.name, i: 0 }]);
}
// The groups a section shows: the record's, or (none there) a section's worth made up from the seed.
function arSectionGroups(si) {
  const A = ARCH, each = AR_HALLS[si].each;
  let groups = A.rec ? A.rec.groups.filter(g => arHallOf(g) === si && (!each || g.samples.length)) : [];
  const made = !groups.length;
  if (made) groups = arDemoGroups(si);
  return { groups: groups.sort((a, b) => a.t - b.t), made };
}
// Which section a place in the hall is in (by how far down it you are, z).
function arSecAt(H, z) { let s = 0; for (const q of H.secs) if (z >= q.z0) s = q.si; return s; }

// The one hall: a long nave with the ten sections down it, in the order of the forms that ate what's
// in them. Each opens with an empty bay, its numeral carved in the floor; the columns' order and the
// ruin go with the section (Doric, Ionic, Corinthian; more broken the further you go).
function arBuild() {
  const H = { groups: [], secs: [], ex: [], meshes: [], circles: [], nB: 0, Z0: -10, Z1: 0, bsec: null, roof: null, rw: 0, rh: 0, floor: null, fw: 0, fh: 0 };
  const R = rng(ihash(11, 22, 9950)), S = AR_HS;
  // the plinths, two either side of the middle, in the order you ate them: in I and II each group
  // from a new bay; after that, one after another
  let b = 0;
  AR_HALLS.forEach((Hd, si) => {
    const { groups, made } = arSectionGroups(si), sec = { si, b0: b, z0: b * AR_BAY, made, n: 0 };
    H.groups.push(...groups);
    b++; // (its first bay: the numeral)
    let k0 = 0;
    for (const list of arPickItems(groups, Hd.each)) {
      list.forEach((it, i) => {
        const q = Hd.each ? i : k0 + i, bay = b + Math.floor(q / 4), j = q % 4, side = j % 2 ? 1 : -1;
        H.ex.push({ g: it.g, s: it.s, i: it.i, si, each: !!Hd.each, side, x: side * AR_PLX, z: bay * AR_BAY + AR_BAY * (j < 2 ? 0.27 : 0.73), kind: Hd.each ? arKind(it.s) : arGroupModel(it.g), rot: side * Math.PI / 4, lit: 0, near: 0, M: null, L: null, sc: 1 });
        sec.n++;
      });
      if (Hd.each) b += Math.ceil(list.length / 4); else k0 += list.length;
    }
    if (!Hd.each) b += Math.ceil(k0 / 4);
    sec.z1 = b * AR_BAY;
    H.secs.push(sec);
  });
  H.nB = b + 1; // (and a bay before the doors)
  H.Z1 = H.nB * AR_BAY + 4;
  const { nB, Z0, Z1 } = H, push = M => { if (M.m.length) H.meshes.push(arFinish(M)); };
  const clearOf = (x, z, r) => Math.abs(x) > AR_PLX - 0.8 && H.ex.every(e => Math.hypot(e.x - x, e.z - z) > r + 1.1) && Math.hypot(x, z) > 3;
  // each bay's section (bay k at k + 1: from the bay behind the door you came in at to the one before the doors)
  H.bsec = Int8Array.from({ length: nB + 2 }, (_, i) => { let s = 0; for (const q of H.secs) if (q.b0 <= i - 1) s = q.si; return s; });
  const secOfBay = k => H.bsec[clamp(k, -1, nB) + 1], dkOf = k => AR_HALLS[secOfBay(k)].decay;

  // columns: a few broken off, their drums lying where they fell
  const cols = [[], []];
  for (let s = 0; s < 2; s++) for (let k = -1; k <= nB; k++) {
    const dk = dkOf(k), order = secOfBay(k), x = s ? AR_COLX : -AR_COLX, z = k * AR_BAY, broken = k > 0 && k < nB && R() < 0.33 + 0.3 * dk, h = broken ? 1.4 + R() * 7 : 0;
    if (k >= 0) cols[s].push({ broken });
    const M = arMesh(), X = { x, z, s: S };
    arBox(M, { x, y: 0.22 * S, z, s: S }, 1.0, 0.22, 1.0, AM.marble);
    arLathe(M, X, [[0.88, 0.44], [0.8, 0.64]], 12, AM.marble, null, [0, 1]);
    if (!broken) {
      if (order < 3) { // (Doric: a plain cushion of a capital)
        arLathe(M, X, [[0.74, 0.64], [0.71, 6], [0.63, 11]], 12, AM.marble, null, [0, 0]);
        arLathe(M, X, [[0.63, 11], [0.7, 11.2], [0.96, 11.6]], 12, AM.marble, null, [0, 1]);
      } else if (order < 6) { // (Ionic: scrolls either side)
        arLathe(M, X, [[0.74, 0.64], [0.71, 6], [0.63, 11.1]], 12, AM.marble, null, [0, 0]);
        arLathe(M, X, [[0.63, 11.1], [0.72, 11.3], [0.8, 11.6]], 12, AM.marble, null, [0, 1]);
        for (const sg of [-1, 1]) arLathe(M, { x, y: 11.38 * S, z: z + sg * 0.62 * S, rz: Math.PI / 2, s: S }, [[0.24, -0.92], [0.24, 0.92]], 8, AM.marble);
      } else { // (Corinthian: a tall bell, ringed with leaves)
        arLathe(M, X, [[0.74, 0.64], [0.71, 6], [0.62, 10.4]], 12, AM.marble, null, [0, 0]);
        arLathe(M, X, [[0.62, 10.4], [0.68, 10.8], [0.78, 11.15], [0.98, 11.6]], 12, AM.marble, null, [0, 1]);
        for (let q = 0; q < 8; q++) { const a = q / 8 * AR_TAU; arBox(M, { x: x + Math.cos(a) * 0.68 * S, y: 10.75 * S, z: z + Math.sin(a) * 0.68 * S, ry: -a, rz: -0.35, s: S }, 0.07, 0.32, 0.16, AM.marble); }
      }
      arBox(M, { x, y: 11.82 * S, z, s: S }, 1.0, 0.22, 1.0, AM.marble);
    } else {
      const jag = Array.from({ length: 12 }, () => (R() - 0.5) * 1.1);
      arLathe(M, X, [[0.74, 0.64], [0.74 - 0.1 * h / 11, h]], 12, AM.marble, jag, [0, 1]);
    }
    push(M); H.circles.push([x, z, 1.05 * S]);
    if (broken) {
      const n = 1 + ((R() * 3) | 0), fall = R() * AR_TAU;
      for (let d = 0; d < n; d++) {
        const r = (1.6 + d * 1.5 + R() * 0.8) * S, px = clamp(x + Math.cos(fall) * r, -AR_WALLX + 1.6, AR_WALLX - 1.6), pz = z + Math.sin(fall) * r;
        if (!clearOf(px, pz, 0.8 * S)) continue;
        const D = arMesh();
        arLathe(D, { x: px, y: 0.7 * S, z: pz, rz: Math.PI / 2 + (R() - 0.5) * 0.2, ry: fall + (R() - 0.5) * 0.6, s: S }, [[0.72, -0.65], [0.72, 0.65]], 12, AM.marble);
        push(D); H.circles.push([px, pz, 1.0 * S]);
      }
    }
  }
  // beams on the colonnades, where both columns stand; fallen pieces where they don't
  const beams = [[], []];
  for (let s = 0; s < 2; s++) {
    const x = s ? AR_COLX : -AR_COLX;
    for (let k = -1; k <= nB; k++) {
      const za = k < 0 ? Z0 : k * AR_BAY, zb = k >= nB ? Z1 : (k + 1) * AR_BAY;
      const ok = k < 0 ? true : k >= nB ? !cols[s][nB].broken : !cols[s][k].broken && !cols[s][k + 1].broken && R() > 0.12 + 0.3 * dkOf(k);
      beams[s][k + 1] = ok;
      if (ok) { const M = arMesh(); arBox(M, { x, y: 12.82 * S, z: (za + zb) / 2 }, 0.85 * S, 0.78 * S, (zb - za) / 2, AM.marble); push(M); continue; }
      if (k < 0 || k >= nB) continue;
      for (let p = 0, n = 1 + (R() < 0.5 ? 1 : 0); p < n; p++) {
        const px = x + (s ? 1 : -1) * (0.5 + R() * 3) * S, pz = za + 1.5 + R() * (AR_BAY - 3), len = (1.2 + R()) * S;
        if (!clearOf(px, pz, len)) continue;
        const M = arMesh();
        arBox(M, { x: px, y: 0.7 * S, z: pz, ry: (R() - 0.5) * 1.2, rz: (R() - 0.5) * 0.4, rx: (R() - 0.5) * 0.3 }, 0.85 * S, 0.78 * S, len, AM.marble);
        push(M); H.circles.push([px, pz, len * 0.9 + 0.5]);
      }
    }
  }
  H.beams = beams;
  // the outer walls: whole, broken down, or gone (a heap of blocks)
  for (let s = 0; s < 2; s++) {
    const sg = s ? 1 : -1, x = sg * AR_WALLX;
    for (let k = -1; k <= nB; k++) {
      const dk = dkOf(k), za = k < 0 ? Z0 : k * AR_BAY, zb = k >= nB ? Z1 : (k + 1) * AR_BAY, r = R(), M = arMesh();
      if (r < 0.14 * (1 - dk)) arBox(M, { x, y: 6.3 * S, z: (za + zb) / 2 }, 0.5, 6.3 * S, (zb - za) / 2, AM.stone);
      else if (r < 0.74 - 0.2 * dk) { // (crumbled down from one end toward the other, ragged)
        const m = 8, L = (zb - za) / m, hi = (3 + R() * 6 * (1 - 0.5 * dk)) * S, lo = (0.6 + R() * 1.6) * S, up = R() < 0.5;
        for (let i = 0; i < m; i++) {
          const q = up ? i / (m - 1) : 1 - i / (m - 1), h = Math.max(0.6, lo + (hi - lo) * q * q + (R() - 0.5) * 1.4 * S);
          arBox(M, { x, y: h / 2, z: za + L * (i + 0.5) }, 0.5, h / 2, L / 2 + 0.01, AM.stone);
          if (R() < 0.35) { const q2 = (0.25 + R() * 0.3) * S; arBox(M, { x: x + (R() - 0.5) * 0.4, y: h + q2 * 0.6, z: za + L * (i + R()), ry: R(), rz: (R() - 0.5) * 0.6 }, 0.4 * S, q2, q2 * 1.3, AM.stone); }
        }
      } else {
        for (let i = 0; i < 9; i++) { const q = (0.35 + R() * 0.7) * S; arBox(M, { x: x - sg * R() * 1.5 * S, y: q * 0.8, z: za + R() * (zb - za), ry: R() * 3, rz: (R() - 0.5) * 0.6 }, q, q * 0.8, q * 1.1, i % 2 ? AM.stone : AM.marble); }
      }
      push(M);
    }
  }
  // the end walls: behind you, and ahead with the great doorway, its lintel, its split pediment, and
  // its doors, standing open onto the plain
  {
    const M = arMesh(), W = AR_FLX;
    for (let i = 0; i < 6; i++) { const xa = -W + i * 2 * W / 6, h = (8.5 + R() * 4.2) * S; arBox(M, { x: xa + W / 6, y: h / 2, z: Z0 - 0.5 }, W / 6, h / 2, 0.5, AM.stone); }
    push(M);
    const D = arMesh(), hs = [6.5, 4.5, 3.2, 2.2, 1.4];
    for (let sg = -1; sg <= 1; sg += 2) {
      const x0 = AR_DOOR + 0.6, wseg = (W - x0) / hs.length;
      hs.forEach((h0, i) => { const h = h0 * S * (0.85 + R() * 0.25); arBox(D, { x: sg * (x0 + wseg * (i + 0.5)), y: h / 2, z: Z1 + 0.5 }, wseg / 2, h / 2, 0.5, AM.stone); });
      arBox(D, { x: sg * (AR_DOOR + 0.35), y: 4.6 * S, z: Z1 + 0.3 }, 0.35, 4.6 * S, 0.7, AM.marble); // a jamb
    }
    arBox(D, { x: 0, y: 9.6 * S, z: Z1 + 0.3 }, AR_DOOR + 0.9, 0.45 * S, 0.75, AM.marble); // the lintel
    arPrism(D, { x: -0.02, y: 10.05 * S, z: Z1 - 0.6, s: S }, [[-3.8, 0], [0, 0], [0, 2.3]], 0.7, AM.marble);
    arPrism(D, { x: 0.25 * S, y: 9.6 * S, z: Z1 - 0.75, rz: -0.16, s: S }, [[0, 0], [3.8, 0], [0, 2.3]], 0.7, AM.marble); // (slipped)
    for (const sg of [-1, 1]) {
      const ang = 2.6, cx = sg * AR_DOOR - sg * Math.cos(ang) * AR_DOOR * 0.5, cz = Z1 + 1.05 + Math.sin(ang) * AR_DOOR * 0.5, ry = sg * ang;
      arBox(D, { x: cx, y: 4.6 * S, z: cz, ry }, AR_DOOR * 0.5, 4.6 * S, 0.09, AM.iron);
      for (let q = 0; q < 3; q++) arBox(D, { x: cx, y: (1.8 + q * 2.8) * S, z: cz, ry }, AR_DOOR * 0.36, 0.9 * S, 0.12, AM.gold);
    }
    push(D);
  }
  // rubble: in the aisles, along the edges of the nave, and slabs of the roof that fell in
  for (let k = -1; k < nB; k++) {
    const dk = dkOf(k);
    for (let i = 0; i < 7 + 10 * dk; i++) {
      const sg = R() < 0.5 ? -1 : 1, x = sg * (R() < 0.7 ? AR_COLX + 1.3 + R() * (AR_WALLX - AR_COLX - 2.2) : AR_PLX + 1.6 + R() * (AR_COLX - AR_PLX - 3)), z = k * AR_BAY + R() * AR_BAY, q = (0.2 + R() * R() * 0.9) * S;
      if (z < Z0 + 1 || !clearOf(x, z, q)) continue;
      const M = arMesh();
      arBox(M, { x, y: q * 0.7, z, ry: R() * 3, rz: (R() - 0.5) * 0.7, rx: (R() - 0.5) * 0.5 }, q * (0.8 + R() * 0.6), q, q * (0.8 + R() * 0.6), R() < 0.6 ? AM.marble : AM.stone);
      push(M); if (q > 0.4) H.circles.push([x, z, q * 1.2]);
    }
  }
  H.ex.forEach(e => { // (the plinths themselves, and their tablets)
    const M = arMesh();
    arBox(M, { x: e.x, y: 0.12, z: e.z }, 0.8, 0.12, 0.8, AM.marble);
    arBox(M, { x: e.x, y: 0.72, z: e.z }, 0.62, 0.48, 0.62, AM.marble);
    arBox(M, { x: e.x, y: 1.27, z: e.z }, 0.74, 0.08, 0.74, AM.marble);
    arBox(M, { x: e.x - e.side * 1.25, y: 0.44, z: e.z, rz: e.side * 0.14 }, 0.07, 0.44, 0.34, AM.stone);
    push(M); e.plinth = H.meshes[H.meshes.length - 1];
    H.circles.push([e.x, e.z, 0.95], [e.x - e.side * 1.25, e.z, 0.4]);
    const L = arExhibit(e.kind, strHash(e.s + '|' + e.g.key, 9970), e.g), pp = L.pp, pc = L.pc;
    e.L = arFinish(L); e.L.pp = Float32Array.from(pp); e.Pc = Uint32Array.from(pc); e.Pw = new Float32Array(pp.length);
    e.M = { t: new Float32Array(e.L.t.length), m: e.L.m, ds: e.L.ds, bs: [e.x, AR_PLH + 0.9, e.z, 1.9] };
    e.spin = e.kind === 'pulsar' ? 2.5 : e.kind === 'hurricane' ? 1.2 : 0.35;
    arPlaceEx(e);
  });
  // out on the plain beyond the doorway: what's left of something bigger
  for (let i = 0; i < 14; i++) {
    const x = (R() - 0.5) * 70, z = Z1 + 8 + R() * 50, M = arMesh();
    if (Math.abs(x) < 5 && z < Z1 + 16) continue;
    if (R() < 0.5) arLathe(M, { x, z, s: S }, [[0.9, 0], [0.85, 1 + R() * 6]], 10, AM.stone, Array.from({ length: 10 }, () => (R() - 0.5)), [0, 1]);
    else arBox(M, { x, y: 0.6 * S, z, ry: R() * 3, rz: (R() - 0.5) * 0.5, s: S }, 1 + R() * 2, 0.6 + R(), 0.8 + R(), AM.stone);
    push(M);
  }
  // the roof: over the nave only (the aisles' fell in long ago), and broken through where its beams
  // went, the more so the further down the hall
  H.rw = Math.round(2 * AR_COLX / 0.25); H.rh = Math.ceil((Z1 - Z0) / 0.25);
  H.roof = new Uint8Array(H.rw * H.rh);
  for (let j = 0; j < H.rh; j++) for (let i = 0; i < H.rw; i++) {
    const x = -AR_COLX + (i + 0.5) * 0.25, z = Z0 + (j + 0.5) * 0.25, k = Math.floor(z / AR_BAY) + 1;
    const held = (beams[0][clamp(k, 0, nB + 1)] ? 1 : 0) + (beams[1][clamp(k, 0, nB + 1)] ? 1 : 0);
    const far = smooth01(Z1 - AR_BAY * 2.2, Z1 - 1, z), n = fbm(x * 0.11, z * 0.11, 4801, 3) + 0.12 * (vnoise(x * 0.9, z * 0.9, 4802) - 0.5);
    H.roof[j * H.rw + i] = n + (held - 1) * 0.11 - far * 0.35 - dkOf(k - 1) * 0.3 > 0.5 ? 1 : 0;
  }
  // the floor's stains and cracks (tenths of a level), an eighth of a metre a cell
  H.fw = Math.ceil(2 * AR_FLX / 0.125); H.fh = Math.ceil((Z1 - Z0 + 1) / 0.125);
  H.floor = new Int8Array(H.fw * H.fh);
  for (let j = 0; j < H.fh; j++) for (let i = 0; i < H.fw; i++) {
    const x = -AR_FLX + (i + 0.5) * 0.125, z = Z0 - 0.5 + (j + 0.5) * 0.125;
    let v = (vnoise(x * 0.16, z * 0.16, 4811) - 0.5) * 12;
    if (Math.abs(fbm(x * 0.2, z * 0.2, 4812, 2) - 0.5) < 0.005) v -= 13;
    H.floor[j * H.fw + i] = clamp(Math.round(v), -127, 127);
  }
  // carved in it where each section begins: a line across the nave, and the section's numeral
  const carve = (x0, z0, x1, z1, v) => {
    for (let j = Math.max(0, Math.floor((z0 - Z0 + 0.5) * 8)); j < Math.min(H.fh, Math.ceil((z1 - Z0 + 0.5) * 8)); j++)
      for (let i = Math.max(0, Math.floor((x0 + AR_FLX) * 8)); i < Math.min(H.fw, Math.ceil((x1 + AR_FLX) * 8)); i++) H.floor[j * H.fw + i] = v;
  };
  for (const sec of H.secs) {
    if (sec.si) carve(-AR_COLX + 1.2, sec.z0 - 0.19, AR_COLX - 1.2, sec.z0 + 0.19, -16);
    const gl = [...AR_HALLS[sec.si].n].map(ch => FONT[ch]), px = 0.375, tw = gl.reduce((a, g) => a + g[0].length + 1, -1) * px, zc = sec.z0 + AR_BAY * 0.5;
    let gx = -tw / 2;
    for (const g of gl) {
      for (let r = 0; r < FONT_H; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c] === '#') { const x = gx + c * px, z = zc + (FONT_H / 2 - r - 1) * px; carve(x, z, x + px, z + px, -22); }
      gx += (g[0].length + 1) * px;
    }
  }
  return H;
}
function arRoofAt(H, x, z) {
  if (x <= -AR_COLX || x >= AR_COLX || z <= H.Z0 || z >= H.Z1) return 0;
  return H.roof[(((z - H.Z0) * 4) | 0) * H.rw + (((x + AR_COLX) * 4) | 0)];
}

// An exhibit turned to its angle, on top of its plinth.
function arPlaceEx(e) {
  const L = e.L.t, T = e.M.t, c = Math.cos(e.rot), s = Math.sin(e.rot), sc = e.sc;
  for (let i = 0; i < L.length; i += 12) {
    for (let k = 0; k < 9; k += 3) { const x = L[i + k] * sc, y = L[i + k + 1] * sc, z = L[i + k + 2] * sc; T[i + k] = x * c + z * s + e.x; T[i + k + 1] = y + AR_PLH; T[i + k + 2] = -x * s + z * c + e.z; }
    const nx = L[i + 9], nz = L[i + 11]; T[i + 9] = nx * c + nz * s; T[i + 10] = L[i + 10]; T[i + 11] = -nx * s + nz * c;
  }
  const P = e.L.pp, W = e.Pw;
  for (let i = 0; i < P.length; i += 3) { const x = P[i] * sc, z = P[i + 2] * sc; W[i] = x * c + z * s + e.x; W[i + 1] = P[i + 1] * sc + AR_PLH; W[i + 2] = -x * s + z * c + e.z; }
}

// ---- start ------------------------------------------------------------------------------------------
function archInit() {
  const A = ARCH, rec = arLoadRecord();
  if (rec && rec.seed && !/[?&]seed=/.test(location.search)) WORLD_SEED = rec.seed;
  A.rec = rec;
  REC.name = (rec && rec.name) || runChant();
  const hm = /[?&]hall=(\d+)/.exec(location.search), climb = /[?&]climb=1/.test(location.search);
  A.fig = { x: 0, y: 0, z: 0.4, a: 0, va: 0, v: 0, vs: 0, phase: 0, step: 0, g: 0.3, still: 0, bands: null, bandT: 0, ghost: 1, seed: 1, jy: 0, jv: 0, land: 0, minH: 0, wreck: 0 };
  A.cam = { yaw: 0, back: AR_CAM.back, look: 0, sh: 0, rise: 0, pu: 0, bx: 0, bz: 0 };
  const t0 = performance.now();
  A.hall = arBuild();
  A.buildMs = performance.now() - t0;
  A.made = A.hall.secs.filter(q => q.made).length;
  A.startSec = climb ? AR_HALLS.length - 1 : clamp((hm ? +hm[1] : 1) - 1, 0, AR_HALLS.length - 1);
  if (A.startSec) A.fig.z = A.hall.secs[A.startSec].z0 + 0.4;
  arSection(A.startSec);
  canvas.style.cursor = 'none'; // (the mouse looks round here)
  document.title = 'THE ARCHIVE';
  if (climb) { A.t = 3.3; A.fig.z = A.hall.Z1 + 1; arEndStart(); } // (straight out of the great doors)
}
// Into a section: what you're torn into changes, and the first time, its name comes up.
function arSection(s) {
  const A = ARCH;
  if (A.sec === s) return;
  A.sec = s; A.frags = arFragTiles(s);
  if (!A.secSeen.has(s)) { A.secSeen.add(s); A.cardSec = s; A.card = null; A.ht = 0; }
}
// (dev: on to the next section, or out through the great doors, or on through the climb)
function archDevNext() {
  const A = ARCH, H = A.hall, F = A.fig;
  if (A.end) { arEndSkip(); return; }
  if (A.sec < H.secs.length - 1) { Object.assign(F, { x: 0, z: H.secs[A.sec + 1].z0 + 0.4, a: 0, v: 0, vs: 0 }); A.cam.yaw = 0; return; }
  F.z = H.Z1 + 1; F.x = 0;
  arEndStart();
}

// ---- a frame -------------------------------------------------------------------------------------------
function archFrame(dt, now) {
  archUpdate(dt);
  archRender();
  archOverlay();
  devTick(now);
}

function archUpdate(dt) {
  const A = ARCH, F = A.fig, H = A.hall, L = AR_LOOK;
  A.t += dt; A.ht += dt; A.blinkCD -= dt; L.idle += dt;
  arCrackle(dt, A.end ? A.end.ck : 1);
  arGhosts(dt);
  if (A.end) { L.dx = L.dy = 0; arEndUpdate(dt); return; } // (out on the plain, and the climb: climb.js)
  // walking: W walks on and S steps back, A and D step aside; the mouse turns you (and the camera
  // with you, at once) and looks up and down; the arrows turn you too. On a touch screen the pointer,
  // held, leads you like a stick
  let fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  let side = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  let turn = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
  if (touch.active && !L.mouse) {
    const [dx, dy] = pointerFromPlayer(), d = Math.hypot(dx, dy), a = Math.atan2(dx, -dy);
    if (d > 14) { turn = Math.abs(a) < 0.15 ? 0 : clamp((a - Math.sign(a) * 0.15) * 0.8, -1, 1); fwd = Math.cos(a) > -0.3 ? Math.min(1, d / 120) : -0.6; } // (like a stick: off to one side, you keep turning)
  }
  const ready = A.t >= 2.2; // (out of the white first)
  if (!ready) { fwd = side = turn = 0; L.dx = L.dy = 0; }
  const Cm = A.cam;
  if (L.dx || L.dy) { const da = L.dx * AR_MOUSE; F.a += da; Cm.yaw += da; Cm.pu = clamp(Cm.pu - L.dy * AR_MOUSE, AR_PITCH[0], AR_PITCH[1]); L.dx = L.dy = 0; }
  F.va += (turn * AR_TURN - F.va) * (1 - Math.exp(-dt * 7));
  F.a += F.va * dt;
  let vf = fwd > 0 ? fwd * AR_WALK : fwd * AR_BACKW, vs = side * AR_SIDEW;
  const vm = Math.hypot(vf, vs);
  if (vm > AR_WALK) { vf *= AR_WALK / vm; vs *= AR_WALK / vm; }
  const kv = 1 - Math.exp(-dt * 4);
  F.v += (vf - F.v) * kv; F.vs += (vs - F.vs) * kv;
  // Shift: blink, the way you're walking. Space: jump
  const sh = !!(keys.ShiftLeft || keys.ShiftRight);
  if (sh && !A.blinkHeld && ready && A.blinkCD <= 0) arBlink(fwd, side);
  A.blinkHeld = sh;
  arJumpKey(F, dt, ready);
  const ox = F.x, oz = F.z, sa = Math.sin(F.a), ca = Math.cos(F.a);
  F.x += (sa * F.v + ca * F.vs) * dt; F.z += (ca * F.v - sa * F.vs) * dt;
  arCollide(H, F);
  const moved = Math.hypot(F.x - ox, F.z - oz);
  const st0 = Math.floor(F.phase / Math.PI);
  if (!F.jy) F.phase += moved / AR_STRIDE * Math.PI; // (in the air your legs keep still)
  if (Math.floor(F.phase / Math.PI) !== st0) arStep(F, Math.floor(F.phase / Math.PI) & 1 ? 1 : -1);
  F.still = moved / Math.max(dt, 1e-3) < 0.15 && Math.abs(F.va) < 0.2 && L.idle > 0.5 ? F.still + dt : 0;
  if (F.z > H.Z1 + 0.9) { arEndStart(); return; } // (out through the great doors: the set piece)
  arSection(arSecAt(H, F.z));
  // the exhibits: they light as you come near; stand by one and its tablet reads out
  const walking = Math.hypot(F.v, F.vs);
  let best = null, bd = AR_NEAR, gT = (walking > 0.2 ? 0.14 : 0.07 - Math.min(0.05, F.still * 0.01)) + A.sec * 0.015;
  for (const e of H.ex) {
    const d = Math.hypot(e.x - e.side * 0.6 - F.x, e.z - F.z);
    e.lit += ((d < 3.4 ? 1 : 0) - e.lit) * (1 - Math.exp(-dt * 2.5));
    if (e.lit > 0.05) { e.rot += dt * e.spin * e.lit; arPlaceEx(e); }
    if (d < bd) { bd = d; best = e; }
    if (d < 12) gT += Math.min(0.75, 0.2 + 0.045 * Math.log10(2 + e.g.souls + e.g.n)) * Math.exp(-d / 2.2);
  }
  if (best && best === A.near && walking < 0.35) A.readT += dt; else if (best !== A.near) { A.near = best; A.readT = 0; }
  if (A.reading && (!A.near || A.near !== A.reading)) { A.panelA -= dt * 3; if (A.panelA <= 0) { A.reading = null; A.panelA = 0; } }
  else if (A.near && A.readT > AR_READ) { if (A.reading !== A.near) { A.reading = A.near; A.panel = arTabletLines(A.near); A.readStart = A.t; } A.panelA = Math.min(1, A.panelA + dt * 3); }
  if (A.reading) gT += 0.25;
  F.g += (Math.min(1, gT) - F.g) * (1 - Math.exp(-dt * (gT > F.g ? 4 : 1.1)));
  // the camera: behind you and a little above, never through a column or a wall; standing still a
  // while, it looks up. After a blink it catches up with you
  Cm.yaw += angDiff(F.a, Cm.yaw) * (1 - Math.exp(-dt * 3.2));
  const kb = Math.exp(-dt * AR_BLINK.cam); Cm.bx *= kb; Cm.bz *= kb;
  const want = arCamClear(H, F.x, F.z, -Math.sin(Cm.yaw), -Math.cos(Cm.yaw), AR_CAM.back);
  Cm.back += (want - Cm.back) * (1 - Math.exp(-dt * (want < Cm.back ? 12 : 2)));
  const up = F.still > AR_CAM.idle && !A.near;
  Cm.look += ((up ? 1 : 0) - Cm.look) * (1 - Math.exp(-dt * (up ? 0.5 : 3)));
  let shT = 0;
  if (A.near) { const lat = (A.near.x - F.x) * Math.cos(F.a) - (A.near.z - F.z) * Math.sin(F.a); shT = clamp(lat, -1, 1) * 0.5 + (lat >= 0 ? 0.3 : -0.3); }
  Cm.sh += (shT - Cm.sh) * (1 - Math.exp(-dt * 2));
  Cm.rise += ((A.near ? 1 : 0) - Cm.rise) * (1 - Math.exp(-dt * 2)); // (and up, to see over your shoulder)
}

// ---- the jump --------------------------------------------------------------------------------------------------
// Space: up, and down again, legs tucked; you land on both feet, with a footstep for each. Nowhere to
// go, but it's yours.
function arJumpKey(F, dt, ok) {
  const A = ARCH, jp = !!keys.Space;
  if (jp && !A.jumpHeld && ok && !F.jy) { F.jv = AR_JUMP.v; F.jy = 1e-4; F.land = 0; }
  A.jumpHeld = jp;
  if (F.jy > 0) {
    F.jv -= AR_JUMP.g * dt; F.jy += F.jv * dt;
    if (F.jy <= 0) { F.jy = 0; F.jv = 0; F.land = 1; arStep(F, -1); arStep(F, 1); }
  } else F.land = Math.max(0, F.land - dt * 6);
}

// ---- the blink ----------------------------------------------------------------------------------------------
// Shift: you blink a few metres the way you're walking (on ahead if you aren't), through columns,
// plinths and rubble but never through a wall, and land on the furthest clear spot. Where you were
// your afterimage comes apart; between, a smear of broken pixels; you tear, and the camera catches up.
function arBlink(fwd, side) {
  const A = ARCH, F = A.fig, H = A.hall;
  let lx = side, lz = fwd;
  if (!lx && !lz) { if (Math.hypot(F.v, F.vs) > 0.3) { lx = F.vs; lz = F.v; } else lz = 1; }
  const l = Math.hypot(lx, lz), sa = Math.sin(F.a), ca = Math.cos(F.a);
  lx /= l; lz /= l;
  const dx = sa * lz + ca * lx, dz = ca * lz - sa * lx;
  let best = 0;
  for (let r = 0.1; r <= AR_BLINK.d + 1e-6; r += 0.1) {
    const x = F.x + dx * r, z = F.z + dz * r;
    if (Math.abs(x) > AR_WALLX - 0.9 || z < H.Z0 + 0.4 || (z > H.Z1 - 0.4 && z < H.Z1 + 1.2 && Math.abs(x) > AR_DOOR - 0.35)) break; // (a wall)
    if (!H.circles.some(c => (x - c[0]) ** 2 + (z - c[1]) ** 2 < (c[2] + 0.32) ** 2)) best = r;
  }
  if (best < 0.6) return;
  const ox = F.x, oz = F.z;
  A.ghosts.push({ x: ox, y: 0, z: oz, a: F.a, v: F.v, vs: F.vs, phase: F.phase, g: 1, still: 0, bands: null, bandT: 0, ghost: 1, seed: 1, cut: 0, t: 0, after: true, jy: F.jy, jv: 0, land: 0 });
  F.x += dx * best; F.z += dz * best;
  A.cam.bx += ox - F.x; A.cam.bz += oz - F.z;
  F.g = Math.min(1, F.g + 0.55);
  A.blinkCD = AR_BLINK.cd;
  const fr = A.frags, R = Math.random;
  for (let r = 0; r < best; r += 0.22) for (let k = 0; k < 4; k++) {
    const c = R() < 0.35 ? AR_FIGC.ghost : R() < 0.5 ? AR_FIGC.body : fr[(R() * fr.length) | 0][(R() * 256) | 0];
    A.trail.push({ x: ox + dx * r + (R() - 0.5) * 0.3, y: 0.1 + R() * AR_FIG * 0.95, z: oz + dz * r + (R() - 0.5) * 0.3, vy: 0.15 + R() * 0.5, vx: dx * 0.6, vz: dz * 0.6, t: 0, life: 0.25 + R() * 0.45 * (1 - r / best + 0.3), c });
  }
  A.arcT = 0; // (the singularity flickers with it)
}
// Your afterimages, coming apart.
function arGhosts(dt) {
  const G = ARCH.ghosts;
  for (let i = G.length - 1; i >= 0; i--) { const g = G[i]; g.t += dt; g.cut = smooth01(0.02, AR_BLINK.fade, g.t); if (g.t > AR_BLINK.fade) G.splice(i, 1); }
}
// The singularity crackles (k: how hard; the climb turns it up); footsteps fade.
function arCrackle(dt, k = 1) {
  const A = ARCH;
  A.arcT -= dt * k;
  if (A.arcT <= 0) A.arcs = arMakeArcs();
  A.flashT -= dt * k; A.flash = Math.max(0, A.flash - dt * 4);
  if (A.flashT <= 0) { A.flash = 1; A.flashT = 4 + Math.random() * 7; A.arcT = 0; }
  for (let i = A.trail.length - 1; i >= 0; i--) {
    const p = A.trail[i];
    if (p.gy) { p.vy -= p.gy * dt; if (p.y < 0 && p.vy < 0) { p.y = 0; p.vy *= -0.25; p.vx *= 0.5; p.vz *= 0.5; } } // (thrown, and falling back: debris, embers)
    if (p.vy || p.gy) { p.y += p.vy * dt; p.x += (p.vx || 0) * dt; p.z += (p.vz || 0) * dt; }
    if ((p.t += dt) > p.life) A.trail.splice(i, 1);
  }
}
// (angDiff(a, b): a's turn from b, in -π..π)

function arCollide(H, F) {
  const inDoor = Math.abs(F.x) < AR_DOOR - 0.35;
  F.x = clamp(F.x, -AR_WALLX + 0.9, AR_WALLX - 0.9);
  if (F.z < H.Z0 + 0.4) F.z = H.Z0 + 0.4;
  if (!inDoor && F.z > H.Z1 - 0.4 && F.z < H.Z1 + 1.2) F.z = H.Z1 - 0.4;
  for (let it = 0; it < 2; it++) for (const c of H.circles) {
    const dx = F.x - c[0], dz = F.z - c[1], d = Math.hypot(dx, dz), r = c[2] + 0.3;
    if (d < r && d > 1e-6) { F.x = c[0] + dx / d * r; F.z = c[1] + dz / d * r; }
  }
}
// How far back the camera can sit (m), looking from you along (dx, dz).
function arCamClear(H, x, z, dx, dz, max) {
  for (let r = 0.6; r <= max; r += 0.2) {
    const px = x + dx * r, pz = z + dz * r;
    const block = Math.abs(px) > AR_WALLX - 0.7 || pz < H.Z0 + 0.3 || (pz > H.Z1 - 0.5 && pz < H.Z1 + 1.3 && Math.abs(px) > AR_DOOR - 0.4)
      || H.circles.some(c => (px - c[0]) ** 2 + (pz - c[1]) ** 2 < (c[2] + 0.25) ** 2);
    if (block) return Math.max(1.0, r - 0.35);
  }
  return max;
}
// A footstep: a moment's trail of broken pixels on the marble (or the stair).
function arStep(F, sg) {
  const fx = F.x + Math.cos(F.a) * 0.12 * sg, fz = F.z - Math.sin(F.a) * 0.12 * sg, fy = F.y || 0, fr = ARCH.frags;
  for (let i = 0, n = 4 + ((F.g * 8) | 0); i < n; i++) {
    const c = Math.random() < 0.5 ? AR_FIGC.body : Math.random() < 0.5 ? AR_FIGC.ghost : fr[(Math.random() * fr.length) | 0][(Math.random() * 256) | 0];
    ARCH.trail.push({ x: fx + (Math.random() - 0.5) * 0.35, z: fz + (Math.random() - 0.5) * 0.35, y: fy + 0.02 + Math.random() * 0.05, t: 0, life: 0.5 + Math.random() * 0.9, c });
  }
}

// The singularity's arcs: jagged and branching, in screen pixels from the apex, remade every few frames.
function arMakeArcs() {
  const R = Math.random, arcs = [], n = 2 + ((R() * 4) | 0) + (ARCH.flash > 0.5 ? 4 : 0);
  const walk = (x, y, a, steps, depth) => {
    const pts = [[x, y]];
    for (let k = 0; k < steps; k++) {
      a += (R() - 0.5) * 1.5; const L = 1.5 + R() * 3.5; x += Math.cos(a) * L; y += Math.sin(a) * L; pts.push([x, y]);
      if (depth < 1 && R() < 0.22) walk(x, y, a + (R() < 0.5 ? -1 : 1) * (0.6 + R()), 2 + ((R() * 3) | 0), depth + 1);
    }
    arcs.push({ pts, d: depth });
  };
  for (let i = 0; i < n; i++) { const a = R() < 0.35 ? Math.PI / 2 + (R() < 0.5 ? -1 : 1) * (0.9 + R() * 0.3) : R() * AR_TAU; walk(Math.cos(a) * 2.5, Math.sin(a) * 2.5, a, 3 + ((R() * 6) | 0), 0); }
  ARCH.arcT = 0.04 + R() * 0.13;
  return arcs;
}

// Tiles of what you ate, for the tears in you: barrel staves and fish scales in section I, city lights
// in V, the planet's strata in VII, the swirl of a galaxy in X (-1: all of it).
function arFragTiles(hi = 0) {
  const W = 16, Rp = AR_RAMPS, A = AM, tile = fn => { const t = new Uint32Array(W * W); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) t[y * W + x] = fn(x, y, hash01(x, y, 9990 + hi)); return t; };
  const sets = [
    [ // I
      tile((x, y) => (y === 3 || y === 12 ? Rp[A.iron][5] : ((x >> 2) & 1 ? Rp[A.wood] : Rp[A.dwood])[5 + ((x * 7 + y * 3) % 5 === 0 ? 1 : 0)])),
      tile((x, y) => (y % 5 === 4 ? Rp[A.dwood][2] : Rp[A.wood][4 + (((x + y * 5) % 7) < 2 ? 1 : 0)])),
      tile((x, y) => (((x + (y & 2 ? 2 : 0)) % 4 === 0) || (y % 2 === 0 && x % 4 === 1) ? Rp[A.fish][7] : Rp[A.fish][4 + ((x + y) & 1)])),
      tile((x, y) => (((x + y) >> 2) & 1 ? Rp[A.red][4] : Rp[A.white][5])),
    ],
    [ // II: sailcloth, a painted hull, rope, the sea
      tile((x, y) => (x % 6 === 0 ? Rp[A.paper][4] : Rp[A.white][6 + (y & 1)])),
      tile((x, y) => (y < 6 ? Rp[A.white][6] : y < 8 ? Rp[A.dwood][4] : Rp[A.red][5])),
      tile((x, y) => ((x + y) % 4 < 2 ? Rp[A.sand][6] : Rp[A.sand][4])),
      tile((x, y, h) => (Math.sin(x * 0.8 + y * 1.6) > 0.6 ? Rp[A.sea][8] : Rp[A.sea][5 + (h < 0.2 ? 1 : 0)])),
    ],
    [ // III: grass and sand, roof tiles, a lighthouse's bands, the sea
      tile((x, y, h) => (y > 10 ? Rp[A.sand][6] : Rp[A.grass][4 + (h < 0.3 ? 1 : 0)])),
      tile((x, y) => ((y % 4 === 3) || ((x + (y >> 2) * 2) % 4 === 0) ? Rp[A.roof][3] : Rp[A.roof][6])),
      tile((x, y) => ((y >> 2) & 1 ? Rp[A.red][5] : Rp[A.white][6])),
      tile((x, y, h) => (h < 0.1 ? Rp[A.white][7] : Rp[A.sea][5])),
    ],
    [ // IV: fields, roofs, the sky
      tile((x, y) => [Rp[A.grass][5], Rp[A.sand][6], Rp[A.gold][5], Rp[A.grass][4]][((x >> 3) + (y >> 3) * 2) & 3]),
      tile((x, y) => ((y % 4 === 3) ? Rp[A.roof][3] : Rp[A.roof][6])),
      tile((x, y, h) => (h < 0.25 ? Rp[A.white][7] : Rp[A.blue][6])),
      tile((x, y, h) => (y % 8 === 0 || x % 8 === 0 ? Rp[A.stone][4] : Rp[A.white][5 + (h < 0.3 ? 1 : 0)])),
    ],
    [ // V: city lights, glass, concrete
      tile((x, y, h) => (h < 0.22 ? Rp[A.light][7] : h < 0.3 ? Rp[A.light][5] : Rp[A.black][3])),
      tile((x, y) => (x % 4 === 0 || y % 3 === 0 ? Rp[A.iron][3] : Rp[A.glass][5])),
      tile((x, y, h) => (h < 0.15 ? Rp[A.light][8] : Rp[A.iron][2 + (y & 1)])),
      tile((x, y, h) => Rp[A.stone][4 + (h < 0.3 ? 1 : 0)]),
    ],
    [ // VI: the map, the ice, lava
      tile((x, y) => (vnoise(x * 0.25, y * 0.25, 9995) > 0.5 ? Rp[A.grass][5] : Rp[A.sea][4])),
      tile((x, y, h) => Rp[A.snow][6 + (h < 0.3 ? 1 : 0)]),
      tile((x, y, h) => (h < 0.3 ? Rp[A.lava][8] : Rp[A.lava][4])),
      tile((x, y, h) => (h < 0.08 ? Rp[A.light][8] : Rp[A.black][2])),
    ],
    [ // VII: strata, magma, white heat
      tile((x, y) => [Rp[A.dwood][4], Rp[A.sand][5], Rp[A.stone][4], Rp[A.rust][5], Rp[A.iron][3]][((y + (x >> 3)) >> 2) % 5]),
      tile((x, y, h) => (h < 0.4 ? Rp[A.lava][7] : Rp[A.rust][4])),
      tile((x, y, h) => Rp[A.light][7 + (h < 0.4 ? 1 : 0)]),
      tile((x, y, h) => (h < 0.2 ? Rp[A.lava][8] : Rp[A.lava][5])),
    ],
    [ // VIII: a giant's bands, a red world, ice
      tile((x, y) => [Rp[A.gas][6], Rp[A.sand][6], Rp[A.rust][5]][((y + Math.round(Math.sin(x * 0.4) * 1.5)) >> 2) % 3]),
      tile((x, y, h) => Rp[A.rust][4 + (h < 0.4 ? 2 : 0)]),
      tile((x, y, h) => Rp[A.cyan][5 + (h < 0.3 ? 2 : 0)]),
      tile((x, y, h) => Rp[A.light][6 + (h < 0.3 ? 2 : 0)]),
    ],
    [ // IX: stars, a nebula
      tile((x, y, h) => (h < 0.08 ? AR_PT.white : h < 0.14 ? AR_PT.blue : Rp[A.black][2])),
      tile((x, y, h) => (h < 0.3 ? Rp[A.pink][6] : h < 0.4 ? AR_PT.blue : Rp[A.pink][3])),
      tile((x, y, h) => (h < 0.12 ? AR_PT.gold : Rp[A.black][3])),
      tile((x, y, h) => (h < 0.1 ? AR_PT.pink : Rp[A.black][1])),
    ],
    [ // X: the swirl of a galaxy, the web
      tile((x, y, h) => { const dx = x - 7.5, dy = y - 7.5, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx); return Math.sin(a * 2 + r * 0.7) > 0.5 && h < 0.7 ? (r < 3 ? AR_PT.gold : AR_PT.blue) : Rp[A.black][2]; }),
      tile((x, y, h) => (Math.abs(x - y) < 1 || Math.abs(x + y - 15) < 1 ? (h < 0.6 ? AR_PT.blue : AR_PT.gold) : Rp[A.black][1])),
      tile((x, y, h) => (h < 0.15 ? AR_PT.warm : Rp[A.black][2])),
      tile((x, y, h) => (vnoise(x * 0.3, y * 0.3, 9996) < 0.4 ? AR_PT.red : AR_PT.warm)),
    ],
  ];
  return hi < 0 ? sets.flat() : sets[hi] || sets[0];
}

// ---- drawing ------------------------------------------------------------------------------------------
function arBuffers() {
  const w = VW, h = VH, A = ARCH;
  if (A.img && A.w === w && A.h === h) return;
  A.w = w; A.h = h; A.img = new ImageData(w, h); A.buf = new Uint32Array(A.img.data.buffer); A.zb = new Float32Array(w * h); A.dith = new Float32Array(w * h); A.cz = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) A.dith[y * w + x] = bayer(x, y);
}

function archRender() {
  arBuffers();
  const A = ARCH, H = A.hall, F = A.fig, Cm = A.cam, w = A.w, h = A.h, zb = A.zb;
  // the camera: behind you (or, out on the plain and up the pyramid, where the climb puts it)
  let yaw, pitch, C;
  if (A.view) ({ yaw, pitch, C } = A.view);
  else {
    // (looking up with the mouse, it swings down behind you, and up as you look down; the look up
    // you get standing still gives way to yours)
    const pu = Cm.pu, lk = Cm.look * (1 - Math.max(0, pu) / AR_PITCH[1]);
    yaw = Cm.yaw; pitch = AR_CAM.pitch + lk * AR_CAM.look - Cm.rise * 0.12 + pu;
    const sy0 = Math.sin(yaw), cy0 = Math.cos(yaw), hb = Cm.back * Math.cos(pu);
    const camY = Math.max(0.9, AR_CAM.up - lk * 0.5 + Cm.rise * 0.9 + (Cm.back < 3 ? (3 - Cm.back) * 0.25 : 0) - Cm.back * Math.sin(pu) * (pu > 0 ? 0.3 : 0.75)) + F.jy * 0.35; // (up a little with you, when you jump)
    C = [F.x - sy0 * hb + cy0 * Cm.sh + Cm.bx, camY, F.z - cy0 * hb - sy0 * Cm.sh + Cm.bz];
  }
  A.cullZ = 3.3 * AR_FOG * 4 / A.fogK; // (past this the haze has it all: don't draw it)
  if (A.shake) C = C.map(v => v + (Math.random() - 0.5) * A.shake);
  const sy = Math.sin(yaw), cyw = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  const Fw = [sy * cp, sp, cyw * cp], Rt = [cyw, 0, -sy], Up = [-sp * sy, cp, -sp * cyw];
  const f = Math.min(h * 0.78, w * 0.95), cx = w / 2, cy = h / 2;
  A.V = { C, Fw, Rt, Up, f, cx, cy };
  zb.fill(0);
  if (A.end) { arEndBlastPrep(A.V); if (A.end.bv && A.end.bv.length) A.cz.fill(0); } // (the holes the meteors made: see arDrawMesh)
  for (const M of H.meshes) if (!M.gone) arDrawMesh(M, 0);
  for (const e of H.ex) if (!e.M.gone) arDrawMesh(e.M, e.lit * 1.3 + (e === A.reading ? 0.3 + Math.sin(A.t * 2.4) * 0.15 : 0));
  if (A.end) arEndMeshes();
  arBackdrop(H, A.V); // (after the triangles: only what they left showing)
  for (const e of H.ex) if (!e.M.gone) arDrawPoints(e);
  if (AR_PYR.on) arSingularity(A.V);
  if (A.end) arEndDraw(A.V);
  for (const g of A.ghosts) arDrawFigure(A.V, g);
  arDrawFigure(A.V);
  arDrawTrail(A.V);
  ctx.putImageData(A.img, 0, 0);
}

// An exhibit's points (stars, lights, glints): a pixel each, where nothing nearer is.
function arDrawPoints(e) {
  const P = e.Pw;
  if (!P || !P.length) return;
  const A = ARCH, V = A.V, C = V.C, Fw = V.Fw, Rt = V.Rt, Up = V.Up, f = V.f, w = A.w, h = A.h, buf = A.buf, zb = A.zb, cols = e.Pc, oy = e.M.oy || 0;
  const bx = e.x - C[0], bz = e.z - C[2], by = AR_PLH + 1 - oy - C[1];
  const bd = bx * Fw[0] + by * Fw[1] + bz * Fw[2];
  if (bd < -2 || bd > A.cullZ) return;
  const tw = (A.t * 6) | 0;
  for (let i = 0, k = 0; i < P.length; i += 3, k++) {
    const px = P[i] - C[0], py = P[i + 1] - oy - C[1], pz = P[i + 2] - C[2], vz = px * Fw[0] + py * Fw[1] + pz * Fw[2];
    if (vz < AR_NEARZ) continue;
    const x = (V.cx + f * (px * Rt[0] + pz * Rt[2]) / vz) | 0, y = (V.cy - f * (px * Up[0] + py * Up[1] + pz * Up[2]) / vz) | 0;
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const o = y * w + x;
    if (zb[o] * 0.997 > 1 / vz || ((k * 13 + tw) % 29 === 0 && !e.lit)) continue; // (behind something; or twinkling)
    buf[o] = cols[k];
  }
}

// Per pixel, where nothing nearer was drawn: the floor, the roof and the sky (with the pyramid); depth
// into the z-buffer (1/z; the sky stays 0).
function arBackdrop(H, V) {
  const { C, Fw, Rt, Up, f, cx, cy } = V, A = ARCH, w = A.w, h = A.h, buf = A.buf, zb = A.zb, D = A.dith;
  const marble = AR_RAMPS[AM.marble], stone = AR_RAMPS[AM.stone], Z0 = H.Z0, Z1 = H.Z1, fw = H.fw, fl = H.floor, roof = H.roof, rw = H.rw, X8 = AR_COLX;
  const glowK = 1 + A.flash * 2.5 + (Math.random() < 0.1 ? 0.4 : 0), fk = A.fogK, fs = H.fallS, VOID = AR_RAMPS[AM.black][0];
  const CR = A.end && A.end.craters && A.end.craters.length ? A.end.cr : null, LAVA = AR_RAMPS[AM.lava], IRON = AR_RAMPS[AM.iron]; // (the meteors' craters, at the end)
  for (let y = 0; y < h; y++) {
    const v = (cy - (y + 0.5)) / f, bx = Fw[0] + Up[0] * v, by = Fw[1] + Up[1] * v, bz = Fw[2] + Up[2] * v, u0 = (0.5 - cx) / f, du = 1 / f;
    let o = y * w;
    if (by < -1e-4) { // the floor: one depth to the whole row
      const t = -C[1] / by, wv = 1 / t, fg = t * fk < 1023 ? AR_FOGLUT[(t * fk) | 0] : 1, near = t < 22;
      let px = C[0] + t * (bx + Rt[0] * u0), pz = C[2] + t * (bz + Rt[2] * u0);
      const sx = t * Rt[0] * du, sz = t * Rt[2] * du;
      for (let x = 0; x < w; x++, o++, px += sx, pz += sz) {
        if (zb[o] >= wv) continue;
        let lvl, ramp;
        if (px > -AR_FLX && px < AR_FLX && pz > Z0 - 0.5 && pz < Z1 + 0.5) {
          const tx = px * 0.5, tz = pz * 0.5, ix = Math.floor(tx), iz = Math.floor(tz);
          const qx = px + AR_SHX, qz = pz + AR_SHZ, lit = !(qx > -X8 && qx < X8 && qz > Z0 && qz < Z1 && roof[(((qz - Z0) * 4) | 0) * rw + (((qx + X8) * 4) | 0)]);
          if (fs && fs > 0.08 + 0.62 * (pz - Z0) / (Z1 + 3 - Z0) + hash01(ix, iz, 9934) * 0.12) { buf[o] = VOID; zb[o] = wv; continue; } // (fallen away, at the end)
          lvl = (lit ? 5.5 : 3.0) + ((ix + iz) & 1 ? 0 : -0.45) + fl[(((pz - Z0 + 0.5) * 8) | 0) * fw + (((px + AR_FLX) * 8) | 0)] * 0.1;
          if (near && (tx - ix < 0.03 || tz - iz < 0.03)) lvl -= 1.4;
          ramp = marble;
        } else { lvl = 1.5 + (t < 50 && hash01(Math.floor(px * 2), Math.floor(pz * 2), 9931) < 0.05 ? 1.2 : 0); ramp = stone; } // (the specks only near: far off they'd crawl)
        if (CR) { // a crater: a scorched pit (molten, at first), its rim thrown up, and what it threw out
          const gx = Math.floor((px - CR.x0) * CR.ics), gz = Math.floor((pz - CR.z0) * CR.ics), cell = gx >= 0 && gz >= 0 && gx < CR.nx && gz < CR.nz ? CR.cells[gz * CR.nx + gx] : null;
          if (cell) {
            let cv = 9, ch = 0;
            for (let k = 0; k < cell.length; k++) { const c = cell[k], d = ((px - c.x) * (px - c.x) + (pz - c.z) * (pz - c.z)) * c.iR2; if (d < cv) { cv = d; ch = c.heat; } }
            if (cv < 1) { const hot = ch * (1.2 - cv); if (hot > 0.3) { ramp = LAVA; lvl = 1.5 + 6 * Math.min(1, hot); } else { ramp = IRON; lvl = 0.4 + cv * 1.8; } }
            else if (cv < 1.45) lvl += 1.6 - (cv - 1) * 2.2;
            else if (cv < 2.6 && hash01(Math.floor(px * 3), Math.floor(pz * 3), 9938) < 0.22) lvl += 1;
          }
        }
        const i = (lvl + (AR_HAZE - lvl) * fg + D[o]) | 0;
        buf[o] = ramp[i < 0 ? 0 : i > 9 ? 9 : i]; zb[o] = wv;
      }
      continue;
    }
    const t = by > 1e-4 && !H.roofGone ? (AR_ROOF - C[1]) / by : -1, wv = t > 0 ? 1 / t : 0, fg = t > 0 && t * fk < 1023 ? AR_FOGLUT[(t * fk) | 0] : 1;
    let px = C[0] + t * (bx + Rt[0] * u0), pz = C[2] + t * (bz + Rt[2] * u0);
    const sx = t * Rt[0] * du, sz = t * Rt[2] * du;
    for (let x = 0; x < w; x++, o++, px += sx, pz += sz) {
      if (zb[o] > wv) continue;
      if (t > 0 && px > -X8 && px < X8 && pz > Z0 && pz < Z1 && roof[(((pz - Z0) * 4) | 0) * rw + (((px + X8) * 4) | 0)]) { // the coffered roof, from below
        const qx = (px + AR_COLX) * 0.5, qz = pz * 0.5, fx = qx - Math.floor(qx), fz = qz - Math.floor(qz), e = Math.min(fx, 1 - fx, fz, 1 - fz);
        const lvl = e < 0.09 ? 3.5 : e < 0.17 ? 2.8 : Math.abs(fx - 0.5) < 0.07 && Math.abs(fz - 0.5) < 0.07 ? 3.1 : 2.0;
        const i = (lvl + (AR_HAZE - lvl) * fg + D[o]) | 0;
        buf[o] = marble[i < 0 ? 0 : i > 9 ? 9 : i]; zb[o] = wv;
        continue;
      }
      buf[o] = arSkyPix(bx + Rt[0] * (u0 + x * du), by, bz + Rt[2] * (u0 + x * du), D[o], f, glowK);
    }
  }
}

// The sky at infinity: dark, hazed violet at the horizon; the pyramid, its edges catching the light; the
// glow round the singularity; a few faint stars.
function arSkyPix(dx, dy, dz, dth, f, glowK) {
  const P = AR_PYR, hz = Math.sqrt(dx * dx + dz * dz), el = Math.atan2(dy, hz);
  let a = Math.atan2(dx, dz) - P.az;
  if (a > Math.PI) a -= AR_TAU; else if (a < -Math.PI) a += AR_TAU;
  const da = a * Math.cos(el), de = el - P.el, d2 = da * da + de * de;
  const glow = d2 > 0.16 || !P.on ? 0 : (2.6 * Math.exp(-d2 / 0.0025) + 1.1 * Math.exp(-d2 / 0.03)) * glowK;
  const top = P.el * (1 - Math.abs(a) / P.hw);
  if (P.on && el < top && Math.abs(a) < P.hw && el > -0.06) {
    const aR = P.ridge * (1 - el / P.el), edge = (top - el) * f * 0.87, left = a < aR;
    let lvl = (left ? 1.4 : 0.6) + (d2 < 0.12 ? 1.1 * Math.exp(-d2 / 0.02) * glowK : 0) + (1 - el / P.el) * 0.25;
    if (edge < 1.4) lvl = 5.3 + glow * 0.4; else if (Math.abs(a - aR) * f < 0.9) lvl = Math.max(lvl, 3.6);
    const i = (lvl + dth) | 0;
    return AR_PYRC[i > 7 ? 7 : i];
  }
  const e = el < 0 ? 0 : el > 1 ? 1 : el, q = 1 - e, base = 4.4 * q * Math.sqrt(q) + 2 * (e < 0.25 ? (1 - e / 0.25) ** 2 : 0);
  if (el > 0.1 && glow < 0.4) {
    const hs = hash01(Math.floor(a * 170), Math.floor(el * 170), 9940);
    if (hs < 0.006) return AR_STAR[hs < 0.0012 ? 2 : hs < 0.003 ? 1 : 0];
  }
  const i = (base + glow * 2.4 + dth) | 0;
  return AR_SKY[i > 11 ? 11 : i];
}

// The singularity itself: a white point at the apex, a flickering ring, and its arcs (only on the sky).
function arSingularity(V) {
  const A = ARCH, d = arDir(AR_PYR.az, AR_PYR.el), zf = d[0] * V.Fw[0] + d[1] * V.Fw[1] + d[2] * V.Fw[2];
  if (zf <= 0.05) return;
  const sx = V.cx + V.f * (d[0] * V.Rt[0] + d[2] * V.Rt[2]) / zf, sy = V.cy - V.f * (d[0] * V.Up[0] + d[1] * V.Up[1] + d[2] * V.Up[2]) / zf;
  const w = A.w, h = A.h, buf = A.buf, zb = A.zb, k = V.f / 140;
  const put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h && zb[y * w + x] === 0) buf[y * w + x] = c; };
  const line = (x0, y0, x1, y1, c) => { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) put(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c); };
  const WH = AR_SKY[11], VI = AR_SKY[7], DV = AR_SKY[6], GO = pk('#ffe2a0');
  for (const arc of A.arcs) {
    const p = arc.pts;
    for (let i = 0; i < p.length - 1; i++) line(sx + p[i][0] * k, sy + p[i][1] * k, sx + p[i + 1][0] * k, sy + p[i + 1][1] * k, arc.d ? DV : i < 2 ? WH : i < 4 ? VI : DV);
  }
  const r = 2.4 * k, n = Math.max(12, Math.round(r * 7));
  for (let i = 0; i < n; i++) { const a = (i / n) * AR_TAU, s = Math.sin(a * 3 + A.t * 5) + Math.random() * 0.6; if (s > 0.2) put(sx + Math.cos(a) * r, sy + Math.sin(a) * r * 0.55, s > 1 ? GO : VI); }
  put(sx, sy, WH); put(sx + 1, sy, WH); put(sx, sy + 1, WH); put(sx + 1, sy + 1, Math.random() < 0.5 ? WH : VI);
}

// ---- triangles into the z-buffer ----------------------------------------------------------------------
const AR_NEARZ = 0.12;
function arDrawMesh(M, boost) {
  const A = ARCH, V = A.V, C = V.C, Fw = V.Fw, Rt = V.Rt, Up = V.Up, f = V.f;
  // (off screen, or behind: skip it whole)
  const oy = M.oy || 0, bs = M.bs, bx = bs[0] - C[0], by = bs[1] - C[1] - oy, bz = bs[2] - C[2], r = bs[3];
  const vz = bx * Fw[0] + by * Fw[1] + bz * Fw[2];
  if (vz + r < AR_NEARZ || vz - r > A.cullZ) return;
  const vx = bx * Rt[0] + bz * Rt[2], vy = bx * Up[0] + by * Up[1] + bz * Up[2], tx = (A.w / 2 + 2) / f, ty = (A.h / 2 + 2) / f;
  if (Math.abs(vx) - r * 1.3 > (vz + r) * tx || Math.abs(vy) - r * 1.3 > (vz + r) * ty) return;
  // the holes the meteors made near it, at the end (climb.js): looked for triangle by triangle, then
  // pixel by pixel (arRasterHoles)
  let BL = null;
  const BV = A.end && A.end.bv, solid = M.solid || null;
  if (BV && BV.length) {
    const mx = bs[0], my = bs[1] - oy, mz = bs[2];
    for (const b of BV) { const q = b.R + r; if ((b.x - mx) ** 2 + (b.y - my) ** 2 + (b.z - mz) ** 2 < q * q) (BL || (BL = [])).push(b); }
  }
  const t = M.t, n = M.m.length, Cx = C[0], Cy = C[1] + oy, Cz = C[2], P = arDrawMesh.P; // (a sinking mesh: as if the camera rose)
  for (let i = 0, o = 0; i < n; i++, o += 12) {
    let nx = t[o + 9], ny = t[o + 10], nz = t[o + 11];
    if (nx * (t[o] - Cx) + ny * (t[o + 1] - Cy) + nz * (t[o + 2] - Cz) > 0) { if (!M.ds[i]) continue; nx = -nx; ny = -ny; nz = -nz; }
    let TB = null;
    if (BL) {
      const gx = (t[o] + t[o + 3] + t[o + 6]) / 3, gy = (t[o + 1] + t[o + 4] + t[o + 7]) / 3 - oy, gz = (t[o + 2] + t[o + 5] + t[o + 8]) / 3;
      let tr = 0;
      for (let k = 0; k < 9; k += 3) tr = Math.max(tr, (t[o + k] - gx) ** 2 + (t[o + k + 1] - oy - gy) ** 2 + (t[o + k + 2] - gz) ** 2);
      tr = Math.sqrt(tr); TB = arDrawMesh.TB; TB.length = 0;
      for (const b of BL) { const q = b.R + tr; if ((b.x - gx) ** 2 + (b.y - gy) ** 2 + (b.z - gz) ** 2 < q * q) TB.push(b); }
      if (!TB.length) TB = null;
    }
    const s = nx * AR_LS[0] + ny * AR_LS[1] + nz * AR_LS[2], q = nx * AR_LV[0] + ny * AR_LV[1] + nz * AR_LV[2];
    const ks = s > 0 ? AR_KS * s : 0, kv = q > 0 ? AR_KV * q : 0;
    let mat = M.m[i];
    if ((mat === AM.marble || mat === AM.stone) && kv > ks + 0.08) mat = AM.violet;
    const lvl = Math.min(9.3, (AR_AMB + ks + kv) * 7.4 + boost + AR_EMIS[mat]);
    let inside = 0;
    for (let k = 0; k < 3; k++) {
      const px = t[o + k * 3] - Cx, py = t[o + k * 3 + 1] - Cy, pz = t[o + k * 3 + 2] - Cz, b = k * 3;
      P[b] = px * Rt[0] + pz * Rt[2]; P[b + 1] = px * Up[0] + py * Up[1] + pz * Up[2]; P[b + 2] = px * Fw[0] + py * Fw[1] + pz * Fw[2];
      if (P[b + 2] >= AR_NEARZ) inside++;
    }
    if (!inside) continue;
    const ramp = AR_RAMPS[mat];
    if (inside === 3) { arRasterV(P, 0, 3, 6, ramp, lvl, TB, solid); continue; }
    // clipped by the near plane: what's left is a triangle or a quad
    const Q = arDrawMesh.Q;
    let m = 0;
    for (let k = 0; k < 3; k++) {
      const a = k * 3, b = ((k + 1) % 3) * 3, za = P[a + 2], zb2 = P[b + 2];
      if (za >= AR_NEARZ) { Q[m++] = P[a]; Q[m++] = P[a + 1]; Q[m++] = za; }
      if ((za >= AR_NEARZ) !== (zb2 >= AR_NEARZ)) { const u = (AR_NEARZ - za) / (zb2 - za); Q[m++] = P[a] + (P[b] - P[a]) * u; Q[m++] = P[a + 1] + (P[b + 1] - P[a + 1]) * u; Q[m++] = AR_NEARZ; }
    }
    for (let k = 3; k + 3 < m; k += 3) arRasterV(Q, 0, k, k + 3, ramp, lvl, TB, solid);
  }
}
arDrawMesh.P = new Float32Array(9);
arDrawMesh.Q = new Float32Array(12);
arDrawMesh.TB = [];

// One triangle (view-space corners at a, b, c in P): projected, and filled where it's nearest. HB: the
// meteors' holes that might cut it (solid: whether a point is inside the thing it's part of).
function arRasterV(P, a, b, c, ramp, lvl, HB, solid) {
  const V = ARCH.V, f = V.f, cx = V.cx, cy = V.cy;
  let w0 = 1 / P[a + 2], w1 = 1 / P[b + 2], w2 = 1 / P[c + 2];
  let x0 = cx + f * P[a] * w0, y0 = cy - f * P[a + 1] * w0, x1 = cx + f * P[b] * w1, y1 = cy - f * P[b + 1] * w1, x2 = cx + f * P[c] * w2, y2 = cy - f * P[c + 1] * w2;
  let area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (area < 0) { let s = x1; x1 = x2; x2 = s; s = y1; y1 = y2; y2 = s; s = w1; w1 = w2; w2 = s; area = -area; }
  if (area < 1e-6) return;
  const A = ARCH, W = A.w, Hh = A.h, buf = A.buf, zb = A.zb, D = A.dith, fk = A.fogK;
  const ys = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), ye = Math.min(Hh - 1, Math.floor(Math.max(y0, y1, y2) - 0.5));
  if (ys > ye) return;
  const ga = ((w1 - w0) * (y2 - y0) - (w2 - w0) * (y1 - y0)) / area, gb = ((x1 - x0) * (w2 - w0) - (x2 - x0) * (w1 - w0)) / area, gc = w0 - ga * x0 - gb * y0;
  // the edges (v0→v1, v1→v2, v2→v0): inside where A·x + K(y) ≥ 0
  const eA0 = -(y1 - y0), eA1 = -(y2 - y1), eA2 = -(y0 - y2);
  const xmin = Math.max(0, Math.floor(Math.min(x0, x1, x2))), xmax = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)));
  for (let y = ys; y <= ye; y++) {
    const py = y + 0.5;
    let lo = xmin, hi = xmax;
    const K0 = (x1 - x0) * (py - y0) + (y1 - y0) * x0, K1 = (x2 - x1) * (py - y1) + (y2 - y1) * x1, K2 = (x0 - x2) * (py - y2) + (y0 - y2) * x2;
    if (eA0 > 0) lo = Math.max(lo, Math.ceil(-K0 / eA0 - 0.5 - 1e-7)); else if (eA0 < 0) hi = Math.min(hi, Math.floor(-K0 / eA0 - 0.5 + 1e-7)); else if (K0 < 0) continue;
    if (eA1 > 0) lo = Math.max(lo, Math.ceil(-K1 / eA1 - 0.5 - 1e-7)); else if (eA1 < 0) hi = Math.min(hi, Math.floor(-K1 / eA1 - 0.5 + 1e-7)); else if (K1 < 0) continue;
    if (eA2 > 0) lo = Math.max(lo, Math.ceil(-K2 / eA2 - 0.5 - 1e-7)); else if (eA2 < 0) hi = Math.min(hi, Math.floor(-K2 / eA2 - 0.5 + 1e-7)); else if (K2 < 0) continue;
    if (lo > hi) continue;
    let wv = ga * (lo + 0.5) + gb * py + gc, o = y * W + lo;
    if (HB) { // the holes this row's rays pass through, and exactly where along it (each a chord of a circle, on screen)
      const act = arRasterV.act, xa = arRasterV.xa, xb = arRasterV.xb, uy = (cy - py) / f, Fw = V.Fw, Up = V.Up, e0 = Fw[0] + Up[0] * uy, e1 = Fw[1] + Up[1] * uy, e2 = Fw[2] + Up[2] * uy, E2 = 1 + uy * uy;
      let na = 0;
      for (const q of HB) {
        if (y < q.y0 || y > q.y1 || q.x1 < lo || q.x0 > hi) continue;
        let a = lo, z = hi;
        if (!q.full) {
          const a0 = e0 * q.mx + e1 * q.my + e2 * q.mz, A2 = q.a1 * q.a1 - q.K, B = 2 * a0 * q.a1, disc = B * B - 4 * A2 * (a0 * a0 - q.K * E2);
          if (A2 < 0) {
            if (disc < 0) continue;
            const sq = Math.sqrt(disc);
            a = Math.floor(cx + f * (-B + sq) / (2 * A2) - 0.5) - 1; z = Math.ceil(cx + f * (-B - sq) / (2 * A2) - 0.5) + 1;
            if (z < lo || a > hi) continue;
          }
        }
        act[na] = q; xa[na] = a; xb[na] = z; na++;
      }
      if (na) { arRasterHoles(y, lo, hi, wv, ga, o, ramp, lvl, act, na, solid); continue; }
    }
    for (let x = lo; x <= hi; x++, o++, wv += ga) {
      if (wv <= zb[o]) continue;
      zb[o] = wv;
      const z4 = fk / wv, fg = z4 < 1023 ? AR_FOGLUT[z4 | 0] : 1, i = (lvl + (AR_HAZE - lvl) * fg + D[o]) | 0;
      buf[o] = ramp[i < 0 ? 0 : i > 9 ? 9 : i];
    }
  }
}

arRasterV.act = []; arRasterV.xa = new Int32Array(512); arRasterV.xb = new Int32Array(512);
// A row of a triangle where a meteor's hole might be: each pixel back into the world, and inside a hole
// it's gone. Through it you see what's behind; or, in something solid (the pyramid), the hole's far
// side. Round its edge, a rim: molten at first, then scorched.
function arRasterHoles(y, lo, hi, wv, ga, o, ramp, lvl, act, na, solid) {
  const A = ARCH, V = A.V, C = V.C, Rt = V.Rt, Up = V.Up, Fw = V.Fw, f = V.f, cx = V.cx, uy = (V.cy - (y + 0.5)) / f;
  const buf = A.buf, zb = A.zb, D = A.dith, fk = A.fogK, LAVA = AR_RAMPS[AM.lava], xa = arRasterV.xa, xb = arRasterV.xb;
  const ex = Fw[0] + Up[0] * uy, ey = Fw[1] + Up[1] * uy, ez = Fw[2] + Up[2] * uy; // (the ray's direction, its view z 1: along it, s is the depth)
  for (let x = lo; x <= hi; x++, o++, wv += ga) {
    if (wv <= zb[o]) continue;
    let k = 0;
    while (k < na && (x < xa[k] || x > xb[k])) k++;
    if (k === na) { // (no hole near this pixel)
      zb[o] = wv;
      const z4 = fk / wv, fg = z4 < 1023 ? AR_FOGLUT[z4 | 0] : 1, i = (lvl + (AR_HAZE - lvl) * fg + D[o]) | 0;
      buf[o] = ramp[i < 0 ? 0 : i > 9 ? 9 : i];
      continue;
    }
    const ux = (x + 0.5 - cx) / f, dx = ex + Rt[0] * ux, dz = ez + Rt[2] * ux, vz = 1 / wv, wx = C[0] + dx * vz, wy = C[1] + ey * vz, wz = C[2] + dz * vz;
    let hole = null, rim = 1, heat = 0;
    for (; k < na; k++) {
      const q = act[k];
      if (x < xa[k] || x > xb[k] || vz < q.vz - q.R || vz > q.vz + q.R) continue; // (off its chord, or nearer or further than all of it)
      const qx = wx - q.x, qy = wy - q.y, qz = wz - q.z, d2 = qx * qx + qy * qy + qz * qz;
      if (d2 < q.r2) { hole = q; break; }
      if (d2 < q.R2) { const u = (Math.sqrt(d2) - q.r) / (q.R - q.r); if (u < rim) { rim = u; heat = q.heat; } }
    }
    if (hole) { if (solid && !A.cz[o]) { A.cz[o] = 1; arCavity(o, x, dx, ey, dz, hole, act, na, solid); } continue; } // (once a pixel: its ray, through the holes, is the same whatever triangle finds it)
    zb[o] = wv;
    let L = lvl, rp = ramp;
    if (rim < 1) { const hot = heat * Math.sqrt(heat) * (1 - rim) * 1.6; if (hot > 0.35) { rp = LAVA; L = 2 + 6 * Math.min(1, hot); } else L -= (1 - rim) * 2.4; }
    const z4 = fk / wv, fg = z4 < 1023 ? AR_FOGLUT[z4 | 0] : 1, i = (L + (AR_HAZE - L) * fg + D[o]) | 0;
    buf[o] = rp[i < 0 ? 0 : i > 9 ? 9 : i];
  }
}
// Inside a hole in something solid: along the ray to the hole's far side (and on through any other hole
// it runs into); if that's still inside the thing, it's the hole's inner wall, lit where it faces the sky.
function arCavity(o, x, dx, dy, dz, b, act, na, solid) {
  const A = ARCH, C = A.V.C, zb = A.zb, dd = dx * dx + dy * dy + dz * dz;
  let s = 0, hb = b;
  for (let it = 0; it < 4 && hb; it++) {
    const mx = hb.x - C[0], my = hb.y - C[1], mz = hb.z - C[2], bm = (dx * mx + dy * my + dz * mz) / dd, disc = bm * bm - (mx * mx + my * my + mz * mz - hb.r2) / dd;
    if (disc < 0) break;
    s = bm + Math.sqrt(disc); b = hb; hb = null;
    const px = C[0] + dx * s, py = C[1] + dy * s, pz = C[2] + dz * s;
    for (let k = 0; k < na; k++) { const q = act[k]; if (q === b || x < arRasterV.xa[k] || x > arRasterV.xb[k]) continue; const qx = px - q.x, qy = py - q.y, qz = pz - q.z; if (qx * qx + qy * qy + qz * qz < q.r2 * 0.995) { hb = q; break; } }
  }
  const px = C[0] + dx * s, py = C[1] + dy * s, pz = C[2] + dz * s;
  if (s <= 0 || !solid(px, py, pz)) return; // (out the other side: you see through)
  const w2 = 1 / s;
  if (w2 <= zb[o]) return;
  zb[o] = w2;
  const ir = 1 / b.r, ny = (b.y - py) * ir, l = ((b.x - px) * AR_LS[0] + (b.y - py) * AR_LS[1] + (b.z - pz) * AR_LS[2]) * ir, hot = b.heat * b.heat * smooth01(0.15, 0.85, ny);
  let L, rp;
  if (hot > 0.22) { rp = AR_RAMPS[AM.lava]; L = 1 + 7.5 * hot; } // (molten at the bottom, for a while)
  else { rp = AR_RAMPS[AM.iron]; L = 0.4 + 2.8 * Math.max(0, l) + (b.heat > 0 && hash01(Math.floor(px * 3) + Math.floor(pz * 3) * 131, Math.floor(py * 3), 9937) < 0.08 * b.heat ? 4 : 0); } // (scorched walls, lit where they face the sky; embers)
  const z4 = A.fogK * s, fg = z4 < 1023 ? AR_FOGLUT[z4 | 0] : 1, i = (L + (AR_HAZE - L) * fg + A.dith[o]) | 0;
  A.buf[o] = rp[i < 0 ? 0 : i > 9 ? 9 : i];
}

function arProj(V, x, y, z) {
  const px = x - V.C[0], py = y - V.C[1], pz = z - V.C[2], vz = px * V.Fw[0] + py * V.Fw[1] + pz * V.Fw[2];
  if (vz < AR_NEARZ) return null;
  return [V.cx + V.f * (px * V.Rt[0] + pz * V.Rt[2]) / vz, V.cy - V.f * (px * V.Up[0] + py * V.Up[1] + pz * V.Up[2]) / vz, vz];
}

// ---- you -------------------------------------------------------------------------------------------------
// A tall, thin, faceless figure in black, seen from behind, its edges soft. Rows of it slip sideways,
// and through the tears show the things you ate: worse near what you destroyed, and while a tablet
// reads; alone and still, it settles. (F: you, or an afterimage you left blinking, in the ghost's
// colours and coming apart.) Jumping, your legs tuck and your shadow stays on the floor; you land
// squashed. Far off, you're never less than F.minH pixels tall; wrecked by a meteor, there's only a
// flicker of you left, still going.
function arDrawFigure(V, F = ARCH.fig) {
  const A = ARCH, jy = F.jy || 0, air = jy > 0 ? 1 : 0, land = F.land || 0, fy = (F.y || 0) + jy;
  const tall = AR_FIG * (1 - 0.09 * land + air * 0.05 * clamp(F.jv / AR_JUMP.v, 0, 1));
  const ft = arProj(V, F.x, fy, F.z), hd = arProj(V, F.x, fy + tall, F.z);
  if (!ft || !hd || F.hide) return;
  let Hp = ft[1] - hd[1];
  if (Hp < (F.minH || 2)) { if (!F.minH || Hp < 0.2) return; Hp = F.minH; hd[1] = ft[1] - Hp; }
  if (jy > 0.02) arDrawShadow(V, F, jy);
  if (!F.after) { setPlayerScreen(ft[0], hd[1] + Hp * 0.5); A.figS = [ft[0], hd[1] + Hp * 0.5]; }
  const cBody = F.after ? AR_FIGC.ghost : AR_FIGC.body, cEdge = F.after ? AR_FIGC.rim : F.lit ? AR_FIGC.lit : AR_FIGC.edge;
  const w = A.w, h = A.h, buf = A.buf, zb = A.zb, wf = 1 / Math.max(AR_NEARZ, ft[2] - 0.35), g = F.wreck ? 1 : F.g, R = Math.random, wr = F.wreck ? 0.3 : 0;
  const rows = Math.ceil(Hp) + 1, top = Math.round(hd[1]), cx0 = ft[0];
  // the glitch: bands of rows slipped sideways, some showing what you ate; remade every few frames
  if (!F.bands || F.bands.length !== rows || A.t > F.bandT) {
    F.bands = new Array(rows); F.seed = (R() * 1e6) | 0; F.ghost = R() < 0.5 ? -1 : 1;
    for (let y = 0; y < rows;) {
      const bh = 1 + ((R() * Math.max(2, Hp / 9)) | 0), on = R() < g * 0.75, dx = on ? Math.round((R() - 0.5) * 2 * (1 + g * Hp * 0.22)) : 0, fr = on && R() < 0.3 + g * 0.4 ? 1 + ((R() * A.frags.length) | 0) : 0;
      for (let k = 0; k < bh && y < rows; k++, y++) F.bands[y] = [dx, fr];
    }
    F.bandT = A.t + 0.04 + R() * 0.12 * (1.3 - g);
  }
  const walk = clamp(Math.hypot(F.v, F.vs || 0) / AR_WALK, 0, 1), ph = F.phase, sway = Math.sin(ph) * walk;
  const breath = F.still > 1 ? Math.sin(A.t * 1.3) * 0.004 : 0;
  const spans = [];
  const plot = (x, y, c) => { if (x < 0 || x >= w || y < 0 || y >= h) return; const o = y * w + x; if (zb[o] > wf) return; buf[o] = c; };
  for (let r = 0; r < rows; r++) {
    const y = top + r, v = (r + 0.5) / Hp - breath;
    if (y < 0 || y >= h || (F.cut && hash01(r, Math.round(Hp), 9977) < F.cut)) continue; // (coming apart, at the end)
    spans.length = 0;
    if (v < 0.145) { const q = (v - 0.075) / 0.07; if (q > -1 && q < 1) spans.push(0.064 * Math.sqrt(1 - q * q), 0); }
    else if (v < 0.175) spans.push(0.03, 0);
    if (v >= 0.165 && v < 0.47) spans.push(v < 0.215 ? 0.05 + 0.068 * smooth01(0.165, 0.215, v) : 0.118 - 0.03 * (v - 0.215) / 0.255, 0);
    if (v >= 0.47 && v < 0.87) { const q = (v - 0.47) / 0.4; spans.push(0.088 + (0.034 + air * 0.025) * q, sway * q * q * 0.025); }
    for (const sg of [-1, 1]) {
      const sw = Math.sin(ph + (sg > 0 ? Math.PI : 0)) * walk, end = 0.585 - 0.05 * Math.max(0, sw) - air * 0.07;
      if (v >= 0.2 && v < end) spans.push(0.022, sg * (0.112 + air * 0.02 + (v - 0.2) * 0.035) + sway * 0.004);
      const lift = 0.045 * Math.max(0, -sw) + air * 0.06;
      if (v >= 0.86 && v < 1 - lift) spans.push(v > 0.965 - lift ? 0.026 : 0.02, sg * 0.038);
    }
    if (!spans.length) continue;
    const [dx, fr] = F.bands[r] || [0, 0], tile = fr ? A.frags[fr - 1] : null;
    for (let k = 0; k < spans.length; k += 2) {
      const half = spans[k] * Hp, mid = cx0 + spans[k + 1] * Hp;
      let xl = Math.round(mid - half), xr = Math.round(mid + half) - 1;
      if (xr < xl) xr = xl;
      if (g > 0.3 && dx && !wr) for (let x = xl; x <= xr; x++) plot(x + F.ghost * Math.round(1 + g * 3), y, AR_FIGC.ghost); // (a ghost of you, slipped)
      for (let x = xl; x <= xr; x++) {
        const edge = x === xl || x === xr || (F.lit && r < 1);
        if (edge && R() < (F.lit ? 0.12 : 0.22 + g * 0.3)) continue; // (half there)
        if (wr && R() > wr) continue; // (wrecked: a flicker of you)
        const c = tile ? tile[((y + F.seed) & 15) * 16 + ((x + F.seed * 3) & 15)] : wr ? (R() < 0.6 ? AR_FIGC.ghost : AR_FIGC.rim) : edge ? cEdge : cBody;
        plot(x + dx, y, c);
      }
    }
  }
}
// Your shadow, on the floor under you while you're in the air: smaller the higher you are.
function arDrawShadow(V, F, jy) {
  const A = ARCH, c = arProj(V, F.x, F.y || 0, F.z);
  if (!c) return;
  const w = A.w, h = A.h, buf = A.buf, zb = A.zb, ws = 1 / Math.max(AR_NEARZ, c[2] - 0.5), rx = V.f * 0.3 * (1 - jy * 0.3) / c[2], ry = Math.max(0.6, rx * 0.3);
  for (let y = Math.floor(c[1] - ry); y <= Math.ceil(c[1] + ry); y++) for (let x = Math.floor(c[0] - rx); x <= Math.ceil(c[0] + rx); x++) {
    if (x < 0 || y < 0 || x >= w || y >= h || ((x + y) & 1) || ((x - c[0]) / rx) ** 2 + ((y - c[1]) / ry) ** 2 > 1) continue;
    const o = y * w + x;
    if (zb[o] <= ws) buf[o] = AR_FIGC.body; // (on the floor, not on what's in front of it)
  }
}
function arDrawTrail(V) {
  const A = ARCH, w = A.w, h = A.h, buf = A.buf, zb = A.zb;
  for (const p of A.trail) {
    if (p.t > p.life * (0.6 + Math.random() * 0.4)) continue;
    const s = arProj(V, p.x, p.y, p.z);
    if (!s) continue;
    const x = Math.round(s[0]), y = Math.round(s[1]), o = y * w + x;
    if (x < 0 || y < 0 || x >= w || y >= h || zb[o] > 1 / (s[2] - 0.05)) continue;
    buf[o] = p.c;
    if (s[2] < 4 && x + 1 < w) buf[o + 1] = p.c;
  }
}

// ---- the tablets ----------------------------------------------------------------------------------------
// Carved in the title card's hint font (title.js: 7 px to the baseline), dark in pale stone: the HUD's
// 5 px letters are too small to read there.
const AR_TAB = { w: 288, lh: 10, pad: 8, stone: '#9b94a0', speck: '#8f8894', lit: '#c4bec8', shade: '#4a4450', ink: '#16111b', head: '#09060c' };
const arTabGlyph = ch => HINT_FONT[ch] || HINT_FONT[ch.toUpperCase()] || HINT_FONT['?'];
function arTabWidth(s) { let w = -1; for (const ch of s) w += arTabGlyph(ch).w + 1; return Math.max(0, w); }
function arTabWrap(s, W) {
  const out = [];
  let line = '';
  for (const word of s.split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (line && arTabWidth(t) > W) { out.push(line); line = word; } else line = t;
  }
  if (line) out.push(line);
  return out;
}
const _arTab = new Map();
function arTabText(s, col) {
  const key = col + '|' + s;
  let cv = _arTab.get(key);
  if (cv) return cv;
  cv = makeCanvas(Math.max(1, arTabWidth(s)), 9);
  const g = cv.getContext('2d');
  g.fillStyle = col;
  let x = 0;
  for (const ch of s) { const gl = arTabGlyph(ch); gl.rows.forEach((row, y) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') g.fillRect(x + i, y, 1, 1); }); x += gl.w + 1; }
  _arTab.set(key, cv);
  if (_arTab.size > 400) _arTab.delete(_arTab.keys().next().value);
  return cv;
}
function arDrawTablet() {
  const A = ARCH, T = AR_TAB;
  if (!A.reading || A.panelA <= 0 || !A.panel) return;
  const [vw, vh] = visSize(), PW = Math.min(vw - 12, T.w), tw = PW - T.pad * 2, rows = [];
  for (const L of A.panel) {
    if (L.gap) { rows.push({ gap: true }); continue; }
    for (const s of arTabWrap(L.s, tw)) rows.push({ s, title: L.title, right: L.right });
    if (L.title) rows.push({ rule: true });
  }
  const PH = T.pad + 2 + rows.reduce((a, r) => a + (r.gap ? 4 : r.rule ? 5 : T.lh), 0), x0 = Math.round((vw - PW) / 2), y0 = Math.round(vh - 8 - PH + (1 - A.panelA) * 6);
  ctx.save();
  ctx.globalAlpha = A.panelA;
  ctx.fillStyle = T.stone; ctx.fillRect(x0, y0, PW, PH);
  ctx.fillStyle = T.lit; ctx.fillRect(x0, y0, PW, 1); ctx.fillRect(x0, y0, 1, PH);
  ctx.fillStyle = T.shade; ctx.fillRect(x0, y0 + PH - 1, PW, 1); ctx.fillRect(x0 + PW - 1, y0, 1, PH);
  ctx.fillStyle = T.speck;
  for (let k = 0; k < PW * PH / 12; k++) { const q = ihash(k, PW, 9980); ctx.fillRect(x0 + 1 + (q % (PW - 2)), y0 + 1 + ((q >>> 12) % (PH - 2)), 1, 1); }
  let left = Math.floor((A.t - A.readStart) * AR_CPS), y = y0 + T.pad - 1;
  for (const r of rows) {
    if (r.gap) { y += 4; continue; }
    if (r.rule) { ctx.fillStyle = T.shade; ctx.fillRect(x0 + T.pad, y, PW - T.pad * 2, 1); ctx.fillStyle = T.lit; ctx.fillRect(x0 + T.pad, y + 1, PW - T.pad * 2, 1); y += 5; continue; }
    if (left <= 0) break;
    const n = Math.min(left, r.s.length), pw = n >= r.s.length ? arTabWidth(r.s) : arTabWidth(r.s.slice(0, n)) + 1, x = r.right ? x0 + PW - T.pad - arTabWidth(r.s) : x0 + T.pad;
    left -= r.s.length;
    const lit = arTabText(r.s, T.lit), ink = arTabText(r.s, r.title ? T.head : T.ink);
    if (pw > 0) {
      ctx.drawImage(lit, 0, 0, pw, 9, x, y + 1, pw, 9); // (carved: the light catching the cut's lower edge,
      ctx.drawImage(ink, 0, 0, pw, 9, x, y, pw, 9);     // the cut itself in shadow)
    }
    y += T.lh;
  }
  ctx.restore();
}

// ---- over the frame: a section's name, the tablet, and the white ----------------------------------------
function archOverlay() {
  const A = ARCH, [vw, vh] = visSize();
  // a section's name, the first time you walk into it (the first through the white, with the keys)
  const first = A.cardSec === A.startSec, t0 = first ? 2.6 : 0.5, ta = A.end || A.cardSec < 0 ? 0 : smooth01(t0, t0 + 1.4, A.ht) * (1 - smooth01(t0 + (first ? 5.4 : 3.4), t0 + (first ? 7.4 : 5.4), A.ht));
  if (ta > 0) {
    const cap = clamp(Math.round(vh * 0.12), 14, 36);
    if (!A.card || A.card.cap !== cap) {
      const Hn = AR_HALLS[A.cardSec], sc = Math.max(2, Math.round(cap / 6));
      A.card = { cap, sc, num: textSprite(Hn.n, TITLE_COL.top, sc, '#100a18'), h: FONT_H * sc + sc, name: hintSprite(Hn.name), hint: first ? hintSprite(matchMedia('(pointer: coarse)').matches ? 'hold to walk' : 'WASD to walk, mouse to look, shift to blink, space to jump') : null };
    }
    const Cd = A.card, y0 = Math.round(vh * 0.16);
    ctx.save();
    ctx.globalAlpha = ta * 0.9;
    ctx.drawImage(Cd.num, Math.round((vw - Cd.num.width) / 2), y0);
    const ny = y0 + Cd.h + 6;
    ctx.drawImage(Cd.name.cv, Math.round((vw - Cd.name.W) / 2), ny);
    if (Cd.hint) { ctx.globalAlpha = ta * 0.45; ctx.drawImage(Cd.hint.cv, Math.round((vw - Cd.hint.W) / 2), ny + 14); }
    ctx.restore();
  }
  arDrawTablet();
  if (A.end) arEndOverlay();
  const wa = 1 - smooth01(0.3, 3.2, A.t); // (out of the white you fell into)
  if (wa > 0) { ctx.fillStyle = `rgba(255,255,255,${wa.toFixed(3)})`; ctx.fillRect(0, 0, VW, VH); }
}

// For the dev panel.
function archDevLines() {
  const A = ARCH, H = A.hall, F = A.fig, Hn = AR_HALLS[Math.max(0, A.sec)], tris = H.meshes.reduce((a, M) => a + M.m.length, 0) + H.ex.reduce((a, e) => a + e.M.m.length, 0), pts = H.ex.reduce((a, e) => a + e.Pc.length, 0);
  return [
    `archive  ${H.ex.length} exhibits from ${H.groups.length} groups in ${H.secs.length} sections${A.made ? ` (${A.made} made up: none on record)` : ''}${A.rec ? ' (the record: ' + A.rec.groups.length + ' groups, ' + (A.rec.name || '') + ')' : ''}   ${H.nB} bays, ${H.meshes.length} meshes, ${tris} triangles, ${pts} points, built in ${Math.round(A.buildMs)} ms`,
    A.end ? arEndDevLine()
      : `you      in ${Hn.n} (${Hn.name}) at ${F.x.toFixed(1)}, ${F.z.toFixed(1)} m of ${H.Z1} m   heading ${(F.a * 180 / Math.PI).toFixed(0)}°, looking ${(A.cam.pu * 180 / Math.PI).toFixed(0)}°${AR_LOOK.locked ? ' (mouse captured)' : ''}   glitch ${F.g.toFixed(2)}   still ${F.still.toFixed(1)} s   ${A.reading ? 'reading: ' + A.reading.s : A.near ? 'near: ' + A.near.s : ''}`,
  ];
}
