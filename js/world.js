'use strict';
// ---------------------------------------------------------------------------
// The world: an infinite grid of cells, each holding up to one main island
// (which grows a city) plus a few islets. A scalar field over the plane gives
// land height (>0) or water depth (<0). Terrain is rasterised into 128px
// chunks that are cached, each with a short loop of baked animation frames
// for surf and sparkles.
// ---------------------------------------------------------------------------

const CELL = 320;          // world px per island cell
const CS = 128;            // chunk size
const NF = 8;              // animation frames per coastal chunk
const ANIM_PERIOD = 2.4;   // seconds per surf loop

const cellCache = new Map();

function getCell(cx, cy) {
  const key = cx + ',' + cy;
  let c = cellCache.get(key);
  if (!c) { c = genCell(cx, cy); cellCache.set(key, c); }
  return c;
}

function genCell(cx, cy) {
  const islands = [];
  const M = mainIsland(cx, cy);
  if (M) islands.push(M);
  // islets: most of them crowd round the bigger islands close by (this cell's or a
  // neighbour's), the rest lie loose; each keeps to its own cell, so they never collide
  const R = rng(ihash(cx, cy, 103)), ox = cx * CELL, oy = cy * CELL;
  const D = cx === 0 && cy === 0 ? 1 : crowdAt(ox + CELL / 2, oy + CELL / 2);
  const near = [];
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const J = mainIsland(cx + i, cy + j); if (J) near.push(J); }
  const big = near.filter(J => J.r > 24);
  const nIslets = R() < 0.82 - D * 0.62 ? 0 : 1 + Math.floor(R() * (1 + D * 3));
  for (let k = 0; k < nIslets; k++) {
    for (let tries = 0; tries < 10; tries++) {
      const r = 4 + 9 * Math.pow(R(), 1.4), m = r * 1.75 + 3;
      const A = big.length && R() < 0.75 ? big[(R() * big.length) | 0] : null;
      let x, y;
      if (A) {
        const a = R() * Math.PI * 2, d = A.Rmax + r * 1.8 + 12 + R() * R() * 70;
        x = A.cx + Math.cos(a) * d; y = A.cy + Math.sin(a) * d;
        if (x < ox + m || x > ox + CELL - m || y < oy + m || y > oy + CELL - m) continue;
      } else {
        x = ox + m + R() * (CELL - 2 * m); y = oy + m + R() * (CELL - 2 * m);
      }
      const I = makeIsland(x, y, r, R, 'islet', cx + ',' + cy + ',' + (k + 1));
      const clash = J => Math.hypot(J.cx - x, J.cy - y) < J.Rmax + I.Rmax + 10;
      if (near.some(clash) || islands.some(clash)) continue;
      if (offshore(I)) { islands.push(I); break; }
    }
  }
  return { cx, cy, islands };
}

// ---- the archipelago's shape -----------------------------------------------------------------
// Islands run in winding chains, along the ridges where a broad, warped noise field crosses
// its middle, with a few km of open sea between the chains. Along a chain they bunch up into
// groups (a finer field), with open water between the groups, and each group stands on its
// own shallow bank. A group has a few big islands and many small ones, unevenly spaced, the
// biggest where it's thickest, and islets crowd round the big ones. (Seen from a sky ship a
// grid of lone round islands looked like polka dots; later, from the floating island, one
// island to a cell, all much the same size and lying the same way, looked like a planted field.)
const ARCH_S = 4600;
let ARCH_OFF = null; // the field is shifted so that a chain runs through the home island
// Value noise with less of its lattice's grain: two layers turned against each other, so
// its contours don't keep to the lattice's axes (one layer gave boxy chains, all right angles).
function vnoise2(x, y, s) {
  const n = vnoise(x, y, s) + vnoise(x * 0.8 - y * 0.6 + 31.7, x * 0.6 + y * 0.8 - 12.9, s + 1);
  return clamp(0.5 + (n - 1) * 0.7, 0, 1); // (as spread out as one layer)
}
function archRaw(x, y) {
  const wx = vnoise(x / 9000 + 3.1, y / 9000 - 1.7, 4411) - 0.5, wy = vnoise(x / 9000 - 5.3, y / 9000 + 2.9, 4412) - 0.5;
  return 1 - Math.abs(vnoise2(x / ARCH_S + wx * 1.6, y / ARCH_S + wy * 1.6, 4410) - 0.5) * 2;
}
function archRidge(x, y) { // 1 along a chain
  if (!ARCH_OFF) {
    ARCH_OFF = [0, 0];
    for (let k = 0, best = -1; k < 400; k++) {
      const a = k * 2.39996, r = Math.sqrt(k) * 260, px = Math.cos(a) * r, py = Math.sin(a) * r, v = archRaw(px, py);
      if (v > best) { best = v; ARCH_OFF = [px - 160, py - 150]; }
      if (v > 0.985) break;
    }
  }
  return archRaw(x + ARCH_OFF[0], y + ARCH_OFF[1]);
}
// Not every ridge carries islands: a broad field picks out stretches of the network, so the
// chains are separate arcs with open ocean round them, not a mesh of loops over the whole sea.
// (Shifted too, so the chain through the home island carries on a good way either side.)
const ARC_S = 14000;
let ARC_OFF = null;
function arcRaw(x, y) { return vnoise2(x / ARC_S + 1.9, y / ARC_S - 4.6, 4440); }
function arcAt(x, y) {
  if (!ARC_OFF) {
    ARC_OFF = [0, 0];
    for (let k = 0, best = -1; k < 400; k++) {
      const a = k * 2.39996, r = Math.sqrt(k) * 900, px = Math.cos(a) * r, py = Math.sin(a) * r, v = arcRaw(px, py);
      if (v > best) { best = v; ARC_OFF = [px - 160, py - 150]; }
      if (v > 0.8) break;
    }
  }
  return smooth01(0.44, 0.6, arcRaw(x + ARC_OFF[0], y + ARC_OFF[1]));
}
function archAt(x, y) {
  const home = 1 - Math.hypot(x - 160, y - 150) / 1400; // (the home waters are always busy)
  return Math.max(smooth01(0.8, 0.95, archRidge(x, y)) * arcAt(x, y), home);
}
// Where along a chain its islands bunch up: 1 in the thick of a group, 0 between groups.
// (Shifted so the home island is in the thick of one.)
const GROUP_S = 2600;
let GROUP_OFF = null;
function groupRaw(x, y) { return vnoise2(x / GROUP_S + 7.7, y / GROUP_S - 3.3, 4430); }
function groupAt(x, y) {
  if (!GROUP_OFF) {
    GROUP_OFF = [0, 0];
    for (let k = 0, best = -1; k < 400; k++) {
      const a = k * 2.39996, r = Math.sqrt(k) * 180, px = Math.cos(a) * r, py = Math.sin(a) * r, v = groupRaw(px, py);
      if (v > best) { best = v; GROUP_OFF = [px - 160, py - 150]; }
      if (v > 0.78) break;
    }
  }
  return smooth01(0.4, 0.62, groupRaw(x + GROUP_OFF[0], y + GROUP_OFF[1]));
}
// How crowded with islands a spot is, 0 to 1: a little all along a chain, most in its groups.
function crowdAt(x, y) {
  const home = 1 - Math.hypot(x - 160, y - 150) / 1400;
  return Math.max(archAt(x, y) * (0.12 + 0.88 * groupAt(x, y)), home);
}

// The shallow banks the islands stand on: broad under a group, a thin ridge along the rest of
// the chain. It changes over hundreds of units and every pixel of sea needs it, so it's worked
// out on a lattice (kept in a small hash table) and blended between.
const BANK_G = 48, BANK_N = 8192;
const bankI = new Int32Array(BANK_N).fill(-2147483648), bankJ = new Int32Array(BANK_N), bankV = new Float32Array(BANK_N);
function bankNode(i, j) {
  const h = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & (BANK_N - 1);
  if (bankI[h] === i && bankJ[h] === j) return bankV[h];
  const x = i * BANK_G, y = j * BANK_G, ch = smooth01(0.6, 0.97, archRidge(x, y));
  const v = ch > 0 ? ch * arcAt(x, y) * (0.3 + 0.7 * groupAt(x, y)) * 0.55 : 0;
  bankI[h] = i; bankJ[h] = j; bankV[h] = v;
  return v;
}
function bankAt(x, y) {
  const fx = x / BANK_G, fy = y / BANK_G, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  const a = bankNode(i, j), b = bankNode(i + 1, j), c = bankNode(i, j + 1), d = bankNode(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Each cell has at most one main island, anywhere in it. Where two from neighbouring cells
// would crowd each other the smaller is left out, so they space out unevenly but never
// overlap. (rawMain is a cell's candidate; mainIsland is what's left of it after that.)
const MAIN_GAP = 26;    // open water kept between main islands, beyond their reach
const ISLE_RMAX = 165;  // the furthest any island reaches from its middle, lobes and all
const mainCache = new Map();
function rawMain(cx, cy) {
  const key = cx + ',' + cy;
  let I = mainCache.get(key);
  if (I !== undefined) return I;
  const R = rng(ihash(cx, cy, 101)), ox = cx * CELL, oy = cy * CELL, id = key + ',0';
  I = null;
  if (cx === 0 && cy === 0) { // the home island (drawn from its rolls exactly as it always was)
    R(); R();
    I = makeIsland(ox + 160, oy + 150, 50, R, 'main', id);
    I.mtn = null; I.landScale = 0.46; I.rank = Infinity;
    setBounds(I);
  } else {
    const x = ox + 40 + R() * (CELL - 80), y = oy + 40 + R() * (CELL - 80), D = crowdAt(x, y);
    if (R() < 0.03 + 0.93 * D) {
      // many small, a few big: the big ones where the group is thickest
      I = makeIsland(x, y, 14 + (16 + 58 * D) * R() ** 1.5, R, 'main', id);
      const A = archAt(x, y);
      if (A > 0.3) alongChain(I, R, A);
      if (I.Rmax > ISLE_RMAX) scaleIsland(I, ISLE_RMAX / I.Rmax);
      I.rank = I.Rmax + hash01(cx, cy, 105);
      if (!offshore(I)) I = null;
    }
  }
  mainCache.set(key, I);
  return I;
}
function mainIsland(cx, cy) {
  const I = rawMain(cx, cy);
  if (!I) return null;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    if (!i && !j) continue;
    const J = rawMain(cx + i, cy + j);
    if (J && J.rank > I.rank && Math.hypot(J.cx - I.cx, J.cy - I.cy) < J.Rmax + I.Rmax + MAIN_GAP) return null;
  }
  return I;
}
function scaleIsland(I, f) {
  I.r *= f;
  for (const lb of I.lobes) { lb.x *= f; lb.y *= f; }
  if (I.mtn) { I.mtn.x = I.cx + (I.mtn.x - I.cx) * f; I.mtn.y = I.cy + (I.mtn.y - I.cy) * f; I.mtn.r *= f; }
  setBounds(I);
}

// An island on a chain lies along it (the way the chain runs: across the ridge field's
// slope), drawn out long, and the bigger ones grow a lobe or two along it, so neighbours
// reach toward each other and join up. The small ones lie any which way.
function alongChain(I, R, A) {
  const e = 60, g1 = archRidge(I.cx + e, I.cy) - archRidge(I.cx - e, I.cy), g2 = archRidge(I.cx, I.cy + e) - archRidge(I.cx, I.cy - e), gl = Math.hypot(g1, g2) || 1;
  const big = clamp((I.r - 14) / 36, 0, 1);
  const tx = -g2 / gl, ty = g1 / gl, rot = Math.atan2(ty, tx) + (R() - 0.5) * (1.1 + 2 * (1 - big)), el = 1.05 + R() * 0.6 * A * (0.4 + 0.6 * big);
  I.cos = Math.cos(rot); I.sin = Math.sin(rot); I.sx = el; I.sy = 1 / el;
  if (I.r > 22 && R() < A * 0.9) {
    const n = 1 + (R() < 0.55 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const side = k % 2 ? -1 : 1, off = I.r * el * (0.9 + R() * 0.45), j = (R() - 0.5) * I.r * 0.5;
      I.lobes.push({ x: (tx * off - ty * j) * side, y: (ty * off + tx * j) * side, s: 0.42 + R() * 0.3 });
    }
  }
  setBounds(I);
}

// keep islands well clear of continents (coasts can wander by up to maxDetail)
function offshore(I) {
  const b = contBase(I.cx, I.cy);
  if (b < CONT_REACH) return true;
  const f = CONT_FINEST; CONT_FINEST = 64;
  const s = contDist(I.cx, I.cy, b);
  CONT_FINEST = f;
  return s < -(I.Rmax + 40) * 2.4; // the coast can be up to ~2.4x closer than s says
}

function makeIsland(x, y, r, R, kind, id) {
  const rot = R() * Math.PI;
  const el = kind === 'islet' ? 1 + R() * 0.35 : 1 + R() * 0.25;
  const I = {
    id, kind, cx: x, cy: y, r,
    cos: Math.cos(rot), sin: Math.sin(rot), sx: el, sy: 1 / el,
    nf: Math.min(0.24, 1.75 / r), ns: (R() * 1e6) | 0,
    landScale: 0.4 + R() * 0.14,
    mtn: null,
    city: kind === 'main',
    seed: (R() * 4294967296) >>> 0,
    content: null,
    lobes: [{ x: 0, y: 0, s: 1 }], // (a big island on a chain may have more: addLobes)
  };
  if (kind === 'main' && r > 33 && R() < 0.42) {
    const a = R() * Math.PI * 2, dd = r * (0.15 + R() * 0.25);
    I.mtn = { x: x + Math.cos(a) * dd, y: y + Math.sin(a) * dd, r: r * (0.6 + R() * 0.25), amp: 0.45 + R() * 0.22 };
  }
  setBounds(I);
  return I;
}

function setBounds(I) {
  I.Rmax = 0; I.Rinf = 0;
  for (const lb of I.lobes) { const o = Math.hypot(lb.x, lb.y); I.Rmax = Math.max(I.Rmax, o + I.r * 1.3 * I.sx * lb.s); I.Rinf = Math.max(I.Rinf, o + I.r * 2.8 * I.sx * lb.s); }
  const pad = 26;
  I.bx0 = Math.floor(I.cx - I.Rmax - pad);
  I.by0 = Math.floor(I.cy - I.Rmax - pad - 14);
  I.bw = Math.ceil(2 * (I.Rmax + pad));
  I.bh = Math.ceil(2 * (I.Rmax + pad) + 14);
}

// ---- the field --------------------------------------------------------------
let F_cd = 0;       // signed distance-to-coast (px, + inland) of last fieldAt call
let F_isl = null;   // dominating island of last fieldAt call
let F_cont = false; // last fieldAt point was continent land or shelf
let islandR = 1;

function islandF(I, x, y) {
  // distance (relative to each lobe's size) to the nearest lobe: the island is their union
  let d = Infinity, s = 1;
  for (const lb of I.lobes) {
    const dx = x - I.cx - lb.x, dy = y - I.cy - lb.y;
    const u = (dx * I.cos + dy * I.sin) / I.sx, v = (-dx * I.sin + dy * I.cos) / I.sy, dl = Math.sqrt(u * u + v * v) / lb.s;
    if (dl < d) { d = dl; s = lb.s; }
  }
  if (d > I.r * 2.75) return -9;
  const n = fbm(x * I.nf, y * I.nf, I.ns, 6);
  const R = I.r * (0.72 + 0.56 * n);
  islandR = R * s;
  return 1 - d / R;
}

function landHeight(I, f, x, y) {
  const edge = Math.min(1, f * 5);
  let h = f * I.landScale;
  if (I.mtn) {
    const m = I.mtn, dx = x - m.x, dy = y - m.y;
    const t = 1 - Math.sqrt(dx * dx + dy * dy) / m.r;
    if (t > 0) {
      const ridge = 0.75 + 0.5 * vnoise(x * 0.16, y * 0.16, I.ns + 9);
      h += t * (0.55 + 0.45 * t) * m.amp * edge * ridge;
    }
  }
  h += (vnoise(x * 0.09, y * 0.09, I.ns + 7) - 0.5) * 0.09 * edge;
  return h;
}

// Octaves of the deep-sea pattern at the zoom being rasterised: zoomed far out
// its basins would be smaller than a pixel and only speckle, so the open ocean
// is drawn from a much broader, smoother field instead.
let BASE_OCT = 5;
function baseDepth(x, y) {
  const bank = bankAt(x, y);
  if (BASE_OCT <= 0) return Math.min(-0.25, -0.79 + (fbm(x / 30000, y / 30000, 998, 2) - 0.5) * 0.42 + (vnoise(x / 6000, y / 6000, 997) - 0.5) * 0.12 + bank * 0.5); // open ocean, seen from very high
  // domain-warped so the deep-sea basins get organic, wandering edges
  const qx = x * 0.0034 + (fbm(x * 0.006, y * 0.006, 555, 2) - 0.5) * 2.2;
  const qy = y * 0.0034 + (fbm(x * 0.006 + 40, y * 0.006, 556, 2) - 0.5) * 2.2;
  return Math.min(-0.22, -1.3 + 0.9 * fbm(qx, qy, 999, BASE_OCT) + bank);
}

// Chunks pass precomputed continent values: cb = contBase (or -9 for none),
// cs = contDist, mm = mountainMask.
function fieldAt(x, y, list, cb, cs, mm) {
  // continents first: their land always wins
  const b = cb === undefined ? contBase(x, y) : cb;
  let cw = -9, s = 0;
  F_cont = false;
  if (b >= CONT_REACH) {
    s = cs === undefined ? contDist(x, y, b) : cs;
    if (s > 0) { F_cd = s; F_isl = null; F_cont = true; return contLand(x, y, s, mm); }
    cw = s * CONT.shelf; // continental shelf
  }
  let best = -9, bestI = null, bestR = 1;
  for (let i = 0; i < list.length; i++) {
    const f = islandF(list[i], x, y);
    if (f > best) { best = f; bestI = list[i]; bestR = islandR; }
  }
  if (best > -0.45 && best >= cw) { // islands dominate near their coasts; skip base noise
    F_cd = best * bestR; F_isl = bestI;
    return best > 0 ? landHeight(bestI, best, x, y) : best;
  }
  const base = cw > -0.45 ? -9 : baseDepth(x, y);
  if (cw >= best && cw > base) { F_cd = s; F_isl = null; F_cont = true; return cw; }
  if (best > base) {
    F_cd = best * bestR; F_isl = bestI;
    return best;
  }
  F_cd = -999; F_isl = null;
  return base;
}

function islandsNear(x0, y0, x1, y1) {
  const M = 330; // (an island's shallows reach up to about 2.15 ISLE_RMAX, from up to 40 inside its cell)
  const cx0 = Math.floor((x0 - M) / CELL), cx1 = Math.floor((x1 + M) / CELL);
  const cy0 = Math.floor((y0 - M) / CELL), cy1 = Math.floor((y1 + M) / CELL);
  const out = [];
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const c = getCell(cx, cy);
    for (const I of c.islands) {
      if (GONE.has(I.id)) continue; // eaten by the carrier
      const dx = Math.max(x0 - I.cx, 0, I.cx - x1), dy = Math.max(y0 - I.cy, 0, I.cy - y1);
      if (dx * dx + dy * dy < I.Rinf * I.Rinf) out.push(I);
    }
  }
  return out;
}

// islands whose content box intersects a rect
function islandsInRect(x0, y0, x1, y1) {
  const M = 180; // (its box reaches ISLE_RMAX and some past its middle)
  const cx0 = Math.floor((x0 - M) / CELL), cx1 = Math.floor((x1 + M) / CELL);
  const cy0 = Math.floor((y0 - M) / CELL), cy1 = Math.floor((y1 + M) / CELL);
  const out = [];
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    for (const I of getCell(cx, cy).islands) {
      if (GONE.has(I.id)) continue;
      if (I.bx0 < x1 && I.bx0 + I.bw > x0 && I.by0 < y1 && I.by0 + I.bh > y0) out.push(I);
    }
  }
  return out;
}

function fieldPoint(x, y) {
  CONT_FINEST = Math.max(0.5, 1.6 / RZ);
  const list = islandsNear(x, y, x, y), h = fieldAt(x, y, list);
  // continent distances are only roughly to scale: correct by the local slope near the coast
  if (F_cont && Math.abs(F_cd) < 40) {
    const s = F_cd, e = 0.5;
    const gx = contDist(x + e, y) - contDist(x - e, y), gy = contDist(x, y + e) - contDist(x, y - e);
    F_cd = s / Math.max(0.35, Math.hypot(gx, gy) / (2 * e));
    F_cont = true;
  }
  return h;
}

// ---- terrain classes --------------------------------------------------------
// 0 abyss 1 deep 2 mid 3 shallow 4 lagoon 5 surf | 6 beach 7 grass 8 hill 9 rock 10 snow
const T_SURF = 5, T_BEACH = 6;

function classify(h, cd, x, y) {
  if (h < 0) {
    const c = -cd;
    if (c < 2.2) return 5;
    if (h > -0.17 || c < 5.5) return 4;
    if (h > -0.4) return 3;
    if (h > -0.68) return 2;
    if (h > -0.95) return 1;
    return 0;
  }
  if (cd < 2.4 + vnoise(x * 0.5, y * 0.5, 3) * 1.6) return 6;
  if (h < 0.5) return 7;
  if (h < 0.68) return 8;
  if (h < 0.9) return 9;
  return 10;
}

const WATERP = PAL.water.map(pack);
const CONTOURP = [0, 1, 2, 3].map(b => pack(mix(PAL.water[b], PAL.water[b + 1], 0.42)));
const RAMPS = {
  7: PAL.grass.map(pack), 8: PAL.hill.map(pack), 9: PAL.rock.map(pack), 10: PAL.snow.map(pack),
};
const P_SANDWET = pack(PAL.sandWet), P_SAND = pack(PAL.sand), P_SANDL = pack(PAL.sandLight);
const P_FOAM = pack(PAL.foam), P_FOAM2 = pack(PAL.foam2), P_SPARK = pack(PAL.sparkle);
const P_FLOWER = [pack('#fff3a8'), pack('#ffb3c7'), pack('#ffffff')];

const chunks = new Map();
let RZ = 1; // zoom of the chunks currently being drawn (art px per world unit)

function chunkKey(R, kx, ky) { return R + ':' + kx + ',' + ky; }

function getChunk(R, kx, ky) {
  const key = chunkKey(R, kx, ky);
  let c = chunks.get(key);
  if (!c) { c = genChunk(R, kx, ky); chunks.set(key, c); }
  c.used = FRAME;
  return c;
}

// A chunk is CS x CS art pixels at zoom R; pixel (ax, ay) samples the world
// at its centre ((ax + .5) / R, (ay + .5) / R).
function genChunk(R, kx, ky) {
  const ax0 = kx * CS, ay0 = ky * CS, N = CS + 2, inv = 1 / R, hi = R >= 3;
  const wx0 = (ax0 - 1) * inv, wy0 = (ay0 - 1) * inv, wx1 = (ax0 + CS + 1) * inv, wy1 = (ay0 + CS + 1) * inv;
  // seen from the floating island the archipelago thins out, smallest first (see islandShown)
  const list = R < ISLAND_TERRAIN_R ? [] : R < ISLAND_FADE_R ? islandsNear(wx0, wy0, wx1, wy1).filter(I => islandShown(I, R)) : islandsNear(wx0, wy0, wx1, wy1);
  BASE_OCT = R >= 0.02 ? 5 : 0;
  const Hf = new Float32Array(N * N), CDf = new Float32Array(N * N);
  const B = new Uint8Array(N * N), CF = new Uint8Array(N * N);
  // The continent's slow parts (base shape, long coastline octaves, mountain
  // ranges) are sampled every 8px and interpolated; only short octaves run per pixel.
  CONT_FINEST = Math.max(0.5, 1.6 / R);
  const LC = 64 / R; // octaves at least this long go on the grid
  const GS = 8, GN = Math.ceil(N / GS) + 1, GG = GN * GN;
  const cg = new Float32Array(GG), cdg = new Float32Array(GG), mg = new Float32Array(GG);
  let cmax = -9;
  for (let gj = 0; gj < GN; gj++) for (let gi = 0; gi < GN; gi++) {
    const x = (ax0 - 1 + gi * GS + 0.5) * inv, y = (ay0 - 1 + gj * GS + 0.5) * inv, g = gj * GN + gi;
    const v = contBase(x, y);
    cg[g] = v; cmax = Math.max(cmax, v);
    if (v >= CONT_REACH - 0.02) { cdg[g] = contDetail(x, y, LC); mg[g] = mountainMask(x, y); }
  }
  const noCont = cmax < CONT_REACH - 0.02;
  const lerp = (A, o, fx, fy) => (A[o] * (1 - fx) + A[o + 1] * fx) * (1 - fy) + (A[o + GN] * (1 - fx) + A[o + GN + 1] * fx) * fy;
  // zoomed far out a chunk spans dozens of islands: give each 8px square only the ones that reach it
  let gl = null;
  if (list.length > 6) {
    gl = [];
    for (let gj = 0; gj < GN - 1; gj++) for (let gi = 0; gi < GN - 1; gi++) {
      const x0 = (ax0 - 1 + gi * GS) * inv, y0 = (ay0 - 1 + gj * GS) * inv, x1 = x0 + GS * inv, y1 = y0 + GS * inv;
      gl.push(list.filter(I => {
        const dx = Math.max(x0 - I.cx, 0, I.cx - x1), dy = Math.max(y0 - I.cy, 0, I.cy - y1);
        return dx * dx + dy * dy < I.Rinf * I.Rinf;
      }));
    }
  }
  for (let j = 0; j < N; j++) {
    const wy = (ay0 - 1 + j + 0.5) * inv, gj = Math.min(GN - 2, (j / GS) | 0), fy = j / GS - gj;
    for (let i = 0; i < N; i++) {
      const wx = (ax0 - 1 + i + 0.5) * inv, k = j * N + i;
      const isl = gl ? gl[gj * (GN - 1) + Math.min(GN - 2, (i / GS) | 0)] : list;
      let cb = -9, cs, mm;
      if (!noCont) {
        const gi = Math.min(GN - 2, (i / GS) | 0), fx = i / GS - gi, o = gj * GN + gi;
        cb = lerp(cg, o, fx, fy);
        if (cb >= CONT_REACH) {
          const s0 = (cb - CONT.thr) / CONT.G, w = contWeight(s0);
          cs = w ? s0 + w * (lerp(cdg, o, fx, fy) + contDetail(wx, wy, CONT_FINEST, LC)) : s0;
          mm = lerp(mg, o, fx, fy);
        }
      }
      Hf[k] = fieldAt(wx, wy, isl, cb, cs, mm); CDf[k] = F_cd; CF[k] = F_cont ? 1 : 0;
    }
  }
  // continent distances are only roughly to scale: near the coast, divide by the local slope
  if (!noCont) {
    const CD0 = CDf.slice();
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const k = j * N + i;
      if (!CF[k] || Math.abs(CD0[k]) > 40 || !CF[k - 1] || !CF[k + 1] || !CF[k - N] || !CF[k + N]) continue;
      const g = Math.hypot(CD0[k + 1] - CD0[k - 1], CD0[k + N] - CD0[k - N]) * 0.5 * R;
      CDf[k] = CD0[k] / Math.max(0.35, g);
    }
  }
  BASE_OCT = 5;
  for (let j = 0; j < N; j++) {
    const wy = (ay0 - 1 + j + 0.5) * inv;
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      B[k] = classify(Hf[k], CDf[k], (ax0 - 1 + i + 0.5) * inv, wy);
    }
  }

  const base = new Uint32Array(CS * CS);
  const cls = new Uint8Array(CS * CS);
  const animI = [], animCd = [], animS = [];
  const shK = R * 16;
  for (let j = 0; j < CS; j++) for (let i = 0; i < CS; i++) {
    const k = (j + 1) * N + (i + 1), o = j * CS + i;
    const b = B[k], ax = ax0 + i, ay = ay0 + j;
    const wx = (ax + 0.5) * inv, wy = (ay + 0.5) * inv;
    cls[o] = b;
    let col;
    if (b <= T_SURF) {
      col = WATERP[b];
      if (b < 4) {
        const n1 = B[k - 1], n2 = B[k + 1], n3 = B[k - N], n4 = B[k + N];
        if ((n1 > b && n1 <= 4) || (n2 > b && n2 <= 4) || (n3 > b && n3 <= 4) || (n4 > b && n4 <= 4)) col = CONTOURP[b];
      }
      const cd = -CDf[k];
      if (cd < 1.1) col = P_FOAM2;
      if (cd < 7.5 || b === 3 || b === 4) {
        animI.push(o);
        animCd.push(cd + (vnoise(wx * 0.33, wy * 0.33, 11) - 0.5) * 1.8);
        animS.push(b);
      }
    } else if (b === T_BEACH) {
      const cd = CDf[k];
      col = cd < 1.2 ? P_SANDWET : (hash01(ax, ay, 5) < 0.07 ? P_SANDL : P_SAND);
    } else {
      const ramp = RAMPS[b];
      const sh = (Hf[k + 1] - Hf[k - 1] + Hf[k + N] - Hf[k - N]) * shK + (bayer(ax, ay) - 0.5) * 0.9;
      let lvl = sh > 0.42 ? 2 : sh < -0.42 ? 0 : 1;
      if (b === 7) {
        if (hi) {
          const patch = vnoise(wx * 0.45, wy * 0.45, 13);
          if (patch > 0.7) lvl = Math.min(2, lvl + 1);
          else if (patch < 0.25) lvl = Math.max(0, lvl - 1);
        }
        const hh = hash01(ax, ay, 9);
        if (hh < 0.035) lvl = Math.min(2, lvl + 1);
        else if (hh < 0.07) lvl = Math.max(0, lvl - 1);
        col = ramp[lvl];
        // flowers: one per lucky half-unit cell, never smaller than a pixel
        const fcx = Math.floor(wx * 2), fcy = Math.floor(wy * 2);
        const fh = hash01(fcx, fcy, 19);
        if (fh > 0.992 && R >= 0.5) {
          const dx = wx - (fcx + 0.5) / 2, dy = wy - (fcy + 0.5) / 2, rr = Math.max(0.16, 0.5 * inv);
          if (dx * dx + dy * dy <= rr * rr) col = (hi && dx * dx + dy * dy < 0.0036) ? P_FLOWER[0] : P_FLOWER[(fh * 1000 | 0) % 3];
        }
      } else {
        col = ramp[lvl];
        // topographic contour lines on the high ground
        const c0 = Math.floor(Hf[k] / 0.09);
        if (c0 !== Math.floor(Hf[k + 1] / 0.09) || c0 !== Math.floor(Hf[k + N] / 0.09)) col = ramp[0];
      }
    }
    base[o] = col;
  }

  // continent cities: streets, lawns, paving, fields and forest floor
  // (zoomed far out, a cheap per-pixel version straight from the zones)
  const far = R < CITY_LOD;
  let zmap = null; // zone per pixel (far chunks), so cuts can spare downtowns
  if (far && !noCont) {
    zmap = new Uint8Array(CS * CS);
    const SX = CITY.SX, SY = CITY.SY, perCell = SX * R >= 2;
    let dg = null;
    if (!perCell) { // density on the 8px grid, for per-pixel zoning
      const cl = centresNear(wx0, wy0, wx1, wy1);
      dg = new Float32Array(GG);
      if (cl.length) for (let g = 0; g < GG; g++) {
        if (cg[g] < CONT.thr - CONT.maxD * CONT.G) continue;
        dg[g] = cityDensity((ax0 - 1 + (g % GN) * GS + 0.5) * inv, (ay0 - 1 + ((g / GN) | 0) * GS + 0.5) * inv, cl);
      }
    }
    for (let j = 0; j < CS; j++) {
      const ay = ay0 + j, wy = (ay + 0.5) * inv, bj = Math.floor(wy / SY);
      const gj = Math.min(GN - 2, ((j + 1) / GS) | 0), fy = (j + 1) / GS - gj;
      for (let i = 0; i < CS; i++) {
        const o = j * CS + i, b = cls[o];
        if (b !== 7 && b !== 8) continue;
        const ax = ax0 + i, wx = (ax + 0.5) * inv, bi = Math.floor(wx / SX);
        let z;
        if (perCell) z = cellZone(bi, bj);
        else {
          const k = (j + 1) * N + i + 1, gi = Math.min(GN - 2, ((i + 1) / GS) | 0);
          const d = lerp(dg, gj * GN + gi, (i + 1) / GS - gi, fy);
          z = zoneRule(wx, wy, CDf[k], Hf[k], d, CDf[k], Hf[k], bi, bj);
        }
        if (!z) continue;
        zmap[o] = z;
        const col = cityFar(z, bi, bj, wx, wy, ax, ay, R);
        if (col) base[o] = col;
      }
    }
  }
  const city = noCont || far ? null : cityChunkCtx(wx0, wy0, wx1, wy1);
  if (city) {
    for (let j = 0; j < CS; j++) for (let i = 0; i < CS; i++) {
      const o = j * CS + i, b = cls[o];
      if (b !== 7 && b !== 8) continue;
      const ax = ax0 + i, ay = ay0 + j;
      const col = cityGround(city, (ax + 0.5) * inv, (ay + 0.5) * inv, ax, ay, R);
      if (col) base[o] = col;
    }
  }

  // flat decals (roads, plazas, fields, piers) are part of the ground
  const dmask = new Uint8Array(CS * CS);
  const contents = R < ISLAND_LOD ? [] : islandsInRect(wx0, wy0, wx1, wy1).map(ensureContent);
  if (city) for (const t of city.tiles) contents.push(t);
  for (const C of contents) {
    for (const d of C.decals) {
      if (d.x1 < wx0 || d.x0 > wx1 || d.y1 < wy0 || d.y0 > wy1) continue;
      if (d.id && GONE.has(d.id)) continue;
      const i0 = Math.max(0, Math.ceil(d.x0 * R - 0.5) - ax0), i1 = Math.min(CS, Math.ceil(d.x1 * R - 0.5) - ax0);
      const j0 = Math.max(0, Math.ceil(d.y0 * R - 0.5) - ay0), j1 = Math.min(CS, Math.ceil(d.y1 * R - 0.5) - ay0);
      for (let j = j0; j < j1; j++) {
        const ay = ay0 + j, ly = (ay + 0.5) * inv - C.y0;
        for (let i = i0; i < i1; i++) {
          const ax = ax0 + i, o = j * CS + i;
          const col = d.fn((ax + 0.5) * inv - C.x0, ly, ax, ay, R);
          if (!col) continue;
          base[o] = col; dmask[o] = 1;
          if (cls[o] <= T_SURF) cls[o] = T_DECK;
        }
      }
    }
  }
  // city buildings and trees, stamped back to front
  if (city) stampCity(city, base, R, ax0, ay0, wx0, wy0, wx1, wy1);
  // ground the sky ship has hoovered up (patchEatenCell paints new ones the same way)
  if (!noCont && EATEN.size) {
    const SX = CITY.SX, SY = CITY.SY;
    for (let j = 0; j < CS; j++) {
      const bj = Math.floor((ay0 + j + 0.5) * inv / SY);
      for (let i = 0; i < CS; i++) {
        const o = j * CS + i, b = cls[o];
        if (b < 6 || b > 8) continue;
        const wx = (ax0 + i + 0.5) * inv, g = EATEN.get(cellKey(Math.floor(wx / SX), bj));
        if (g) base[o] = DIRT_PK[gougeShade(g, wx, (ay0 + j + 0.5) * inv)];
      }
    }
  }
  // land the floating island has torn out (isle.js patches new cuts the same way)
  const cuts = cutChunk(R, ax0, ay0, cls, zmap, base);

  const animated = animI.length > 0;
  const frames = [];
  const nfr = animated ? NF : 1;
  const th1 = 0.5 * inv, th2 = 0.42 * inv;
  for (let f = 0; f < nfr; f++) {
    const buf = animated ? base.slice() : base;
    if (animated) {
      const ph = f / NF;
      const ring1 = 6.6 * (1 - ph);
      const ring2 = 6.6 * (1 - ((ph + 0.5) % 1));
      for (let a = 0; a < animI.length; a++) {
        const o = animI[a];
        if (dmask[o]) continue;
        const cdw = animCd[a];
        const ax = ax0 + (o % CS), ay = ay0 + ((o / CS) | 0);
        const wx = (ax + 0.5) * inv, wy = (ay + 0.5) * inv;
        let c = 0;
        if (cdw < 7.2) {
          const gap = hash01(Math.floor(wx / 4), Math.floor(wy / 4), 17) < 0.22;
          if (!gap && Math.abs(cdw - ring1) < th1) c = ring1 < 2.6 ? P_FOAM : P_FOAM2;
          else if (!gap && ring2 > 2 && Math.abs(cdw - ring2) < th2 && hash01(Math.floor(wx / 2), Math.floor(wy / 2), 18) < 0.6) c = P_FOAM2;
          if (cdw < 1.3 && ring1 < 1.8) c = P_FOAM;
        }
        if (!c && (animS[a] === 3 || animS[a] === 4)) {
          const hs = hash01(ax, ay, 21);
          if (hs < 0.022 && ((hash01(ax, ay, 22) * NF) | 0) === f) c = P_SPARK;
        }
        if (c) buf[o] = c;
      }
    }
    frames.push(bufToCanvas(animated ? buf : buf.slice(), CS, CS));
  }
  return { R, kx, ky, frames, cls, animated, used: 0, zmap, cut: cuts && cuts.sh, wet: cuts && cuts.wt };
}

const T_DECK = 11; // decal over water (piers): not sailable, no surf
const ISLAND_LOD = 0.25; // zoomed out further, islands are bare terrain (no buildings, decals or harbour life)
const ISLAND_FIT_MAX = Math.ceil(2 * ISLE_RMAX * 0.85); // the biggest island's size (lobes and all), for the fade-out rule
// Zoomed out as far as the floating island sees, islands under a few pixels
// are left out of the terrain (they would only speckle the sea), so the
// archipelago thins out smallest first and is gone a few km into its growth.
// The cut grows as the view widens (4.5px as it starts, 8px by the floating
// island's first view), so from up there a group shows only its bigger islands.
const ISLAND_FADE_R = 0.065, ISLAND_MIN_PX = 4.5, ISLAND_MIN_PX_FAR = 8;
function islandMinPx(R) { return ISLAND_MIN_PX + (ISLAND_MIN_PX_FAR - ISLAND_MIN_PX) * smooth01(ISLAND_FADE_R, 0.04, R); }
const ISLAND_TERRAIN_R = ISLAND_MIN_PX_FAR / ISLAND_FIT_MAX; // below this zoom none are left
function islandShown(I, R) { return R >= ISLAND_FADE_R || 2 * I.Rmax * 0.85 * R >= islandMinPx(R); }

// Forget cached chunks overlapping a world rect (e.g. after a pier is eaten).
function invalidateChunks(x0, y0, x1, y1) {
  for (const [k, c] of chunks) {
    const R = c.R, cx0 = c.kx * CS / R, cy0 = c.ky * CS / R, cx1 = cx0 + CS / R, cy1 = cy0 + CS / R;
    if (cx1 > x0 && cx0 < x1 && cy1 > y0 && cy0 < y1) chunks.delete(k);
  }
}

// Terrain class at a world point (uses cached chunks at the render zoom when available).
function terrainAt(x, y) {
  const ax = Math.floor(x * RZ), ay = Math.floor(y * RZ);
  const kx = Math.floor(ax / CS), ky = Math.floor(ay / CS);
  const c = chunks.get(chunkKey(RZ, kx, ky));
  if (c) return c.cls[(ay - ky * CS) * CS + (ax - kx * CS)];
  const h = fieldPoint(x, y);
  return classify(h, F_cd, x, y);
}

function evictCaches(camx, camy) {
  if (chunks.size > 110) {
    const arr = [...chunks.values()].sort((a, b) => a.used - b.used);
    for (let i = 0; i < arr.length - 80; i++) chunks.delete(chunkKey(arr[i].R, arr[i].kx, arr[i].ky));
  }
  if (cellCache.size > 260) {
    const ccx = camx / CELL, ccy = camy / CELL;
    for (const [k, c] of cellCache) {
      if (Math.abs(c.cx - ccx) > 6 || Math.abs(c.cy - ccy) > 6) cellCache.delete(k);
    }
  }
  if (mainCache.size > 600) {
    const ccx = Math.floor(camx / CELL), ccy = Math.floor(camy / CELL);
    for (const k of mainCache.keys()) {
      const i = k.indexOf(','), cx = +k.slice(0, i), cy = +k.slice(i + 1);
      if (Math.abs(cx - ccx) > 8 || Math.abs(cy - ccy) > 8) mainCache.delete(k);
    }
  }
}
