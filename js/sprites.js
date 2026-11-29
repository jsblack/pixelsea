'use strict';
// ---------------------------------------------------------------------------
// Sprite factory. Most sprites are rasterised procedurally (so they stay crisp
// at any heading) and wrapped in a 1px outline for the chunky cute look.
// ---------------------------------------------------------------------------

const SPR = {};

function makeRoundTree(r, cols, seed) {
  const W = Math.ceil(r * 2) + 3, Hc = Math.ceil(r * 2) + 2, trunkH = 2;
  const H = Hc + trunkH + 1;
  const grid = new Array(W * H).fill(null);
  const cx = W / 2, cy = r + 1.4;
  for (let y = 0; y < Hc; y++) for (let x = 0; x < W; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    const d = Math.hypot(dx, dy * 1.05);
    if (d > r) continue;
    const l = (-dx - dy * 1.2) / r * 0.75 + (hash01(x, y, seed) - 0.5) * 0.5;
    grid[y * W + x] = l > 0.42 ? cols[2] : l < -0.32 ? cols[0] : cols[1];
  }
  const tx = Math.floor(cx - 0.5);
  for (let y = Math.floor(cy + r - 1); y < Math.floor(cy + r) + trunkH; y++) {
    if (y < H - 1) { grid[y * W + tx] = '#8a5a3a'; }
  }
  return { cv: gridToCanvas(grid, W, H, '#22382c'), ax: tx, ay: Math.floor(cy + r) + trunkH - 1 };
}

function makePine(tiers, cols) {
  const W = 9, H = tiers * 3 + 5;
  const grid = new Array(W * H).fill(null);
  const cx = 4.5;
  for (let t = 0; t < tiers; t++) {
    const top = 1 + t * 3, hgt = 4;
    for (let y = top; y < top + hgt; y++) {
      const half = (y - top) * 0.85 + 0.6 + t * 0.35;
      for (let x = 0; x < W; x++) {
        const dx = x + 0.5 - cx;
        if (Math.abs(dx) > half) continue;
        grid[y * W + x] = dx < -0.6 ? cols[2] : dx > 1.2 ? cols[0] : cols[1];
      }
    }
  }
  const by = 1 + tiers * 3 + 1;
  grid[by * W + 4] = '#7a4e33';
  grid[(by + 1) * W + 4] = '#7a4e33';
  return { cv: gridToCanvas(grid, W, H, '#1f3329'), ax: 4, ay: by + 1 };
}

function makePalm(flip) {
  const W = 15, H = 15;
  const grid = new Array(W * H).fill(null);
  const set = (x, y, c) => {
    x = Math.round(x); y = Math.round(y);
    if (flip) x = W - 1 - x;
    if (x >= 0 && y >= 0 && x < W && y < H) grid[y * W + x] = c;
  };
  // trunk: slight curve from base to crown
  const bx = 7, by = 13, crx = 8.5, cry = 5;
  for (let t = 0; t <= 1.0001; t += 0.1) {
    const x = bx + (crx - bx) * t * t, y = by + (cry - by) * t;
    set(x, y, ((Math.round(y) & 1) ? '#b98a55' : '#9a6c40'));
  }
  // fronds
  const fr = [[-2.6, 0.9, 5.5], [-1.7, 0.3, 5], [-0.9, 0.2, 4.5], [-0.25, 0.5, 5.5], [0.5, 1.1, 5], [2.7, 1.2, 4.5]];
  for (const [a, droop, L] of fr) {
    for (let t = 0; t <= 1.0001; t += 0.08) {
      const x = crx + Math.cos(a) * t * L, y = cry + Math.sin(a) * t * L + droop * t * t * 3;
      const c = t < 0.35 ? '#3f9a45' : a < -0.6 && a > -2 ? '#86d060' : '#5cb54e';
      set(x, y, c);
      if (t > 0.2 && t < 0.8) set(x, y + 1, '#3f9a45');
    }
  }
  set(crx - 0.5, cry + 1, '#6b4a2a');
  set(crx + 0.5, cry + 1, '#5a3d22');
  return { cv: gridToCanvas(grid, W, H, '#1f3329'), ax: flip ? W - 1 - bx : bx, ay: by };
}

function makeBush(cols, seed) {
  const W = 6, H = 5, grid = new Array(W * H).fill(null);
  for (let y = 1; y < 4; y++) for (let x = 1; x < 5; x++) {
    if ((y === 1 && (x === 1 || x === 4))) continue;
    const l = hash01(x, y, seed);
    grid[y * W + x] = y === 1 || (x === 1 && l < 0.5) ? cols[2] : y === 3 && x > 2 ? cols[0] : cols[1];
  }
  return { cv: gridToCanvas(grid, W, H, '#22382c'), ax: 3, ay: 4 };
}

function makeRock(seed) {
  const W = 7, H = 6, grid = new Array(W * H).fill(null);
  for (let y = 1; y < 5; y++) for (let x = 1; x < 6; x++) {
    const dx = x - 3, dy = (y - 3) * 1.3;
    if (dx * dx + dy * dy > 6 + hash01(x, y, seed) * 2) continue;
    grid[y * W + x] = (x + y < 5) ? '#cfc6b8' : (x > 3 && y > 2) ? '#7e7671' : '#a59d93';
  }
  return { cv: gridToCanvas(grid, W, H, PAL.outline), ax: 3, ay: 4 };
}

const LIGHTHOUSE_ROWS = [
  '....R....',
  '...RRr...',
  '..RRRRr..',
  '..KYYYK..',
  '..KYYyK..',
  '.KKKKKKK.',
  '..WWWWw..',
  '..WWWWw..',
  '..RRRRr..',
  '..RRRRr..',
  '..WWWWw..',
  '..WWKWw..',
  '..RRRRr..',
  '..RRRRr..',
  '..WWWWw..',
  '.WWWWWww.',
  '.RRRRRrr.',
  '.RRRKRrr.',
  'llllllll.',
  'SSSSSSSss',
  '.sssssss.',
];
const WINDMILL_ROWS = [
  '...BBb...',
  '..BBBbb..',
  '.BBBBBbb.',
  '..CCCCc..',
  '..CCwCc..',
  '..CCCCc..',
  '.CCCCCcc.',
  '.CCCwCcc.',
  '.CCCCCcc.',
  'CCCCCCccc',
  'CCCDDCccc',
  'CCCDDCccc',
];
const CRANE_ROWS = [
  'YYYYYYYYYYYYYYyy',
  'Y.YY.YY.YY.YYYyy',
  'YYYYYYYYYYYYYYyy',
  '..K..........Yy.',
  '..K.........YYyy',
  '..K.........Y.yy',
  '.KKK........YYyy',
  '.K.K........Y.yy',
  '............YYyy',
  '............Y.yy',
  '............YYyy',
  '............Y.yy',
  '............YYyy',
  '...........GGGGgg',
].map(r => r.padEnd(17, '.'));

function buildStaticSprites() {
  const greens = [
    ['#3e8a3f', '#5fb34a', '#8fd462'],
    ['#3a7f45', '#52a54f', '#7cc95d'],
    ['#46913d', '#6cba45', '#a2d968'],
  ];
  SPR.trees = [];
  let s = 1;
  for (const r of [2.6, 3.2, 3.6, 4.2]) for (const g of greens) SPR.trees.push(makeRoundTree(r, g, s++));
  SPR.blossom = [makeRoundTree(3.2, ['#c9638f', '#ec8fb5', '#ffc6dc'], 77), makeRoundTree(3.6, ['#d07a3f', '#f0a04a', '#ffcf6e'], 78)];
  SPR.pines = [makePine(2, ['#2f6a43', '#3f8550', '#5aa45c']), makePine(3, ['#2f6a43', '#3f8550', '#5aa45c']), makePine(2, ['#2c6040', '#3a7a4b', '#539a57'])];
  SPR.palms = [makePalm(false), makePalm(true)];
  SPR.bushes = greens.map((g, i) => makeBush(g, 90 + i));
  SPR.rocks = [makeRock(1), makeRock(2), makeRock(3)];
  SPR.lighthouse = spriteFromRows(LIGHTHOUSE_ROWS, {
    R: '#e0473f', r: '#ad3138', W: '#f8f4ea', w: '#d6cfc6', Y: '#ffe476', y: '#f2b640',
    K: '#4a4560', S: '#b3a999', s: '#8c8276', l: '#d3cabb',
  }, PAL.outline);
  SPR.windmill = spriteFromRows(WINDMILL_ROWS, {
    B: '#9a5639', b: '#723c2d', C: '#f4e9cf', c: '#d6c4a2', D: '#6b4636', w: '#3d5488',
  }, PAL.outline);
  const craneLegend = { Y: '#f3b833', y: '#c88a22', K: '#3a3346', G: '#8d8a9c', g: '#6c697b' };
  SPR.crane = spriteFromRows(CRANE_ROWS, craneLegend, PAL.outline);
  SPR.craneFlip = spriteFromRows(CRANE_ROWS.map(r => r.split('').reverse().join('')), craneLegend, PAL.outline);

  SPR.gull = [
    spriteFromRows(['W.....W', '.W...W.', '..WGW..'], { W: '#ffffff', G: '#9aa3b8' }, null),
    spriteFromRows(['.......', 'WWWGWWW', '.......'], { W: '#ffffff', G: '#9aa3b8' }, null),
    spriteFromRows(['.......', '.WWGWW.', 'W.....W'], { W: '#ffffff', G: '#9aa3b8' }, null),
  ];

  SPR.clouds = [];
  for (let i = 0; i < 6; i++) SPR.clouds.push(makeCloud(1000 + i));

  buildBoats();
}

function makeCloud(seed) {
  const R = rng(seed * 7919);
  const W = 72 + ((R() * 34) | 0), H = 40 + ((R() * 8) | 0);
  const base = H * 0.78;
  const blobs = [];
  const n = 4 + ((R() * 3) | 0);
  for (let i = 0; i < n; i++) {
    const r = 7 + R() * 4;
    const t = (i + 0.5) / n;
    blobs.push([r + 3 + t * (W - 2 * r - 6), base - r * 0.55, r]);
  }
  const m = 1 + ((R() * 2) | 0) + (W > 90 ? 1 : 0);
  for (let i = 0; i < m; i++) {
    const r = 10 + R() * 5;
    const t = (i + 0.5) / m;
    blobs.push([W * 0.28 + t * W * 0.44 + (R() - 0.5) * 8, base - r * 0.9 - 4, r]);
  }
  const cloud = new Array(W * H).fill(null);
  const shadow = new Array(W * H).fill(null);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (y > base) continue;
    let best = null, bd = -1e9;
    for (const b of blobs) {
      const dx = x + 0.5 - b[0], dy = (y + 0.5 - b[1]) * 1.15;
      const k = b[2] - Math.hypot(dx, dy);
      if (k > bd) { bd = k; best = [dx, dy, b[2]]; }
    }
    if (bd < 0) continue;
    const [dx, dy, r] = best;
    const lit = (-dx * 0.45 - dy) / r + (hash01(x, y, seed) - 0.5) * 0.25;
    let c = lit > 0.45 ? '#ffffff' : lit > -0.1 ? '#f3f7ff' : '#dde6f5';
    if (y > base - 3) c = '#c9d6ee';
    cloud[y * W + x] = c;
    shadow[y * W + x] = '#000000';
  }
  return { cv: gridToCanvas(cloud, W, H, '#aebfe0'), sh: gridToCanvas(shadow, W, H, null), W, H };
}

// ---- boats ----------------------------------------------------------------
// Each boat is a stack of horizontal layers (z) defined in boat-local space
// (u = forward, v = starboard). Layers are rasterised per heading with an
// oblique projection (screen y -= z) so the boat keeps its chunky volume.
const BOAT_DIRS = 32;

function rasterBoat(layers, sails, S, cx, cy) {
  const out = [];
  for (let k = 0; k < BOAT_DIRS; k++) {
    const a = (k / BOAT_DIRS) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const grid = new Array(S * S).fill(null);
    for (const L of layers) {
      for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
        const wx = px - cx + 0.5, wy = py - cy + 0.5 + L.z;
        const u = wx * ca + wy * sa, v = -wx * sa + wy * ca;
        const c = L.fn(u, v, ca, sa);
        if (c) grid[py * S + px] = c;
      }
    }
    if (sails) sails(grid, S, cx, cy, ca, sa);
    out.push(gridToCanvas(grid, S, S, PAL.outline));
  }
  return out;
}

function hullHW(u, len, bowLen, width) {
  if (u < -len || u > bowLen) return -1;
  const mid = bowLen - bowLen * 0.75;
  if (u > mid) { const t = (u - mid) / (bowLen - mid); return width * Math.sqrt(Math.max(0, 1 - t * t)); }
  if (u < -len + 1.5) return width - (-len + 1.5 - u) * 0.8;
  return width;
}

function buildBoats() {
  // --- player tugboat ---
  const tugHW = u => hullHW(u, 9, 10.5, 4.8);
  const inCab = (u, v) => u > -4.6 && u < 2.9 && Math.abs(v) < 3.1;
  const inWh = (u, v) => u > -2.3 && u < 1.9 && Math.abs(v) < 2.3;
  const funnel = (u, v) => (u + 6.4) ** 2 + v * v < 2.4;
  const tug = [
    { z: 0, fn: (u, v) => Math.abs(v) < tugHW(u) ? '#a8323a' : null },
    { z: 1, fn: (u, v) => {
      const hw = tugHW(u);
      if (Math.abs(v) >= hw) return null;
      if (u > 9.4 && Math.abs(v) < 1.8) return '#3a3346';
      if (Math.abs(v) > hw - 1 && u > -7 && u < 7 && (Math.floor(u + 40) % 3) === 0) return '#3a3346';
      return '#e0554a';
    } },
    { z: 2, fn: (u, v) => {
      const hw = tugHW(u);
      if (Math.abs(v) >= hw) return null;
      if (Math.abs(v) < hw - 1.2 && u > -8 && u < 9) return (Math.floor(u + 40) & 1) ? '#d79d5f' : '#c68a4f';
      return '#f7f2e8';
    } },
    { z: 3, fn: (u, v) => inCab(u, v) ? '#ddd1bf' : (u > -8.6 && u < -7.4 && Math.abs(v) < 1.1 ? '#f07f3c' : null) },
    { z: 4, fn: (u, v) => {
      if (!inCab(u, v)) return null;
      if (u > 2.3) return '#3d5488';
      if (Math.abs(v) > 2.5 && (Math.floor(u + 40) % 3) === 0) return '#3d5488';
      return '#f7f2e8';
    } },
    { z: 5, fn: (u, v) => (u > -5.1 && u < 3.4 && Math.abs(v) < 3.5) ? ((u > 2.6 || v < -2.8) ? '#5cc4ad' : '#39a68e') : null },
    { z: 6, fn: (u, v) => inWh(u, v) ? (Math.abs(v) > 1.7 || u > 1.3 ? '#3d5488' : '#f7f2e8') : (funnel(u, v) ? '#f2c14e' : null) },
    { z: 7, fn: (u, v) => (u > -2.7 && u < 2.3 && Math.abs(v) < 2.7) ? ((u > 1.7 || v < -2.1) ? '#ff7a66' : '#e0554a') : (funnel(u, v) ? '#e0554a' : null) },
    { z: 8, fn: (u, v) => funnel(u, v) ? '#f2c14e' : null },
    { z: 9, fn: (u, v) => funnel(u, v) ? (((u + 6.4) ** 2 + v * v < 0.8) ? '#2a2340' : '#ffd86a') : null },
  ];
  SPR.tug = rasterBoat(tug, null, 38, 19, 24);
  SPR.tugAnchor = [19, 24];

  // --- sailboats ---
  const sailHull = (stripe, deck) => {
    const hw = u => hullHW(u, 5.5, 6.5, 2.7);
    return [
      { z: 0, fn: (u, v) => Math.abs(v) < hw(u) ? stripe : null },
      { z: 1, fn: (u, v) => Math.abs(v) < hw(u) ? '#f4efe6' : null },
      { z: 2, fn: (u, v) => {
        const w = hw(u);
        if (Math.abs(v) >= w) return null;
        return Math.abs(v) < w - 1 && u > -4.6 && u < 5 ? deck : '#f9f6ef';
      } },
    ];
  };
  const sailFn = (cl, cs, stripe) => (grid, S, cx, cy, ca, sa) => {
    // visible face shading: sail plane normal (-sa, ca)
    let nx = -sa, ny = ca;
    if (ny < 0) { nx = -nx; ny = -ny; }
    const lit = nx * -0.7 + ny * -0.2 > -0.25;
    const set = (u, z, c) => {
      const x = Math.floor(cx + u * ca), y = Math.floor(cy + u * sa - z);
      if (x >= 0 && y >= 0 && x < S && y < S) grid[y * S + x] = c;
    };
    for (let z = 2.5; z <= 15; z += 0.25) for (let u = -4.5; u <= 6; u += 0.2) {
      const mast = 1.3;
      let c = null;
      if (z >= 3.4 && z <= 14 && u <= mast && u >= mast - (14 - z) * 0.42) c = lit ? cl : cs;
      else if (z >= 3.6 && z <= 12.5 && u > mast + 0.2 && u <= mast + 0.2 + (z - 3.6) * 0.0 + (12.5 - z) * 0.38) c = lit ? cs : cl;
      if (c && stripe && z > 6 && z < 7.2) c = stripe;
      if (c) set(u, z, c);
    }
    for (let z = 2; z <= 15; z += 0.5) set(1.3, z, '#5b4636');
  };
  SPR.sail = [
    rasterBoat(sailHull('#3f6fb0', '#c99358'), sailFn('#fbf8f0', '#d4d9e6', null), 30, 15, 21),
    rasterBoat(sailHull('#d8473f', '#c99358'), sailFn('#fbf8f0', '#d4d9e6', '#e0473f'), 30, 15, 21),
    rasterBoat(sailHull('#2f8f7a', '#d4a066'), sailFn('#ffe9a8', '#e8c77e', null), 30, 15, 21),
  ];
  SPR.sailAnchor = [15, 21];

  // --- little motor boat ---
  const mHW = u => hullHW(u, 5.5, 6.8, 2.9);
  const motor = (hull, seat) => [
    { z: 0, fn: (u, v) => Math.abs(v) < mHW(u) ? dark(hull, 0.25) : (u > -6.4 && u < -5.3 && Math.abs(v) < 0.9 ? '#3a3346' : null) },
    { z: 1, fn: (u, v) => Math.abs(v) < mHW(u) ? hull : (u > -6.4 && u < -5.3 && Math.abs(v) < 0.9 ? '#5a5470' : null) },
    { z: 2, fn: (u, v) => {
      const w = mHW(u);
      if (Math.abs(v) >= w) return null;
      if (Math.abs(v) < w - 1.1 && u > -4.6 && u < 4.2) return (u < -1.6 ? seat : '#e9e1d2');
      return '#f9f6ef';
    } },
    { z: 3, fn: (u, v) => (u > 0.4 && u < 1.6 && Math.abs(v) < 2.1) ? '#9fd3f0' : (u > -1.4 && u < 0.4 && Math.abs(v) < 1.1 ? '#f9f6ef' : null) },
  ];
  SPR.motor = [
    rasterBoat(motor('#3f7fd1', '#f0b043'), null, 24, 12, 15),
    rasterBoat(motor('#e2574c', '#3fa7a3'), null, 24, 12, 15),
    rasterBoat(motor('#39a68e', '#e2574c'), null, 24, 12, 15),
  ];
  SPR.motorAnchor = [12, 15];
}

function dirIndex(a) {
  let k = Math.round((a / (Math.PI * 2)) * BOAT_DIRS) % BOAT_DIRS;
  if (k < 0) k += BOAT_DIRS;
  return k;
}
