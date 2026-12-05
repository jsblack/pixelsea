'use strict';
// ---------------------------------------------------------------------------
// Cities on the continents.
//
// Metros (a few kilometres across) and smaller towns are scattered over
// continent land. Their density field zones one global street grid block by
// block: downtown towers, midtown apartments, suburbs, industry, parks and
// plazas; outside town, farmland, forest and meadow, joined by country roads.
//
// Content is generated per 256-unit tile in two phases: zones first (so
// neighbours can be asked about without recursion), then buildings, trees,
// piers and moored boats. Terrain chunks paint the ground (streets, lawns,
// paving, fields, forest floor) per pixel and stamp buildings and trees
// straight into their pixels in depth order. Nothing overhangs water, so
// stamping stays depth-correct with boats. Port piers, moored boats and
// buoys behave exactly like island ones.
// ---------------------------------------------------------------------------

const CITY = {
  TILE: 256, ZC: 8,             // tile size; zoning raster spacing
  SX: 16, SY: 13, RW: 2, AVE: 8, // block pitch, road width, every 8th street is an avenue
  METRO: 9000, TOWN: 2600,       // metro / town placement cells
  REACH_UP: 96,                  // a stamp reaches at most this far above its base
  REACH_X: 10,                   // and this far sideways
};
// Below CITY_LOD (art px per unit) cities are drawn per pixel from their zones
// instead of building by building.
const CITY_LOD = 0.3;
const Z_NONE = 0, Z_MEADOW = 1, Z_FOREST = 2, Z_FARM = 3,
  Z_SUB = 4, Z_MID = 5, Z_DOWN = 6, Z_IND = 7, Z_PARK = 8, Z_PLAZA = 9;

// ---- metros and towns ---------------------------------------------------------------
const _centres = new Map();

function centreOf(cx, cy, metro) {
  const key = (metro ? 'm' : 't') + cx + ',' + cy;
  let c = _centres.get(key);
  if (c !== undefined) return c;
  c = null;
  const R = rng(ihash(cx, cy, metro ? 7400 : 7401));
  if (R() < (metro ? 0.62 : 0.45)) {
    const cell = metro ? CITY.METRO : CITY.TOWN;
    for (let k = 0; k < 5 && !c; k++) {
      const x = (cx + 0.15 + R() * 0.7) * cell, y = (cy + 0.15 + R() * 0.7) * cell;
      const keep = CONT_FINEST;
      CONT_FINEST = 64;
      const s = contDist(x, y);
      CONT_FINEST = keep;
      if (s < 150 || mountainMask(x, y) > 0.15) continue;
      if (metro && s > 5000 && R() < 0.6) continue; // metros prefer the coast
      c = metro
        ? { id: key, x, y, r: 1800 + R() * 3400, peak: 1, pw: 1.5 }
        : { id: key, x, y, r: 280 + R() * 520, peak: 0.42 + R() * 0.16, pw: 1.2 };
    }
  }
  _centres.set(key, c);
  return c;
}

function centresNear(x0, y0, x1, y1, metrosOnly = false) {
  const out = [];
  for (const [cell, metro, reach] of metrosOnly ? [[CITY.METRO, true, 7000]] : [[CITY.METRO, true, 7000], [CITY.TOWN, false, 2000]]) {
    for (let cy = Math.floor((y0 - reach) / cell); cy <= Math.floor((y1 + reach) / cell); cy++)
      for (let cx = Math.floor((x0 - reach) / cell); cx <= Math.floor((x1 + reach) / cell); cx++) {
        const c = centreOf(cx, cy, metro), m = c ? c.r + 900 : 0;
        if (c && c.x + m > x0 && c.x - m < x1 && c.y + m > y0 && c.y - m < y1) out.push(c);
      }
  }
  return out;
}

// 0 = countryside ... 0.16 suburbs ... 0.42 midtown ... 0.7 downtown
function cityDensity(x, y, list) {
  if (!list.length) return 0;
  // warped, so cities sprawl in irregular shapes
  const wx = x + (fbm(x / 2600, y / 2600, 7411, 2) - 0.5) * 2600;
  const wy = y + (fbm(x / 2600 + 17, y / 2600 - 9, 7412, 2) - 0.5) * 2600;
  let d = 0;
  for (const c of list) {
    const t = 1 - Math.hypot(wx - c.x, wy - c.y) / c.r;
    if (t > 0) d = Math.max(d, c.peak * Math.pow(t, c.pw));
  }
  return d > 0 ? d + (vnoise(x / 300, y / 300, 7420) - 0.5) * 0.1 : 0;
}

// ---- tiles ------------------------------------------------------------------------------
const tiles = new Map();

function tileKey(tx, ty) { return tx + ',' + ty; }

// Phase 1: zoning raster and block zones.
function tileZones(tx, ty) {
  const key = tileKey(tx, ty);
  let t = tiles.get(key);
  if (!t) { t = zoneTile(tx, ty); tiles.set(key, t); }
  return t;
}

// Phase 2: everything standing on the blocks.
function getTile(tx, ty) {
  const t = tileZones(tx, ty);
  if (!t.built) fillTile(t);
  t.used = FRAME;
  return t;
}

function emptyDyn() { return { smoke: [], lamps: [], mills: [], flags: [], boats: [], buoys: [], fountains: [] }; }

function zoneTile(tx, ty) {
  const T = CITY.TILE, ZC = CITY.ZC, x0 = tx * T, y0 = ty * T;
  const t = {
    tx, ty, x0: 0, y0: 0, wx0: x0, wy0: y0, empty: true, built: false, used: 0,
    objs: [], stamps: [], decals: [], piers: [], pierInfo: [], dyn: emptyDyn(),
  };
  // no continent anywhere near: nothing to do
  let bmax = -9;
  for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) bmax = Math.max(bmax, contBase(x0 + i * T / 2, y0 + j * T / 2));
  if (bmax < CONT.thr - (CONT.maxD + 900) * CONT.G) { t.built = true; return t; }

  const NZ = Math.ceil((T + CITY.SX + 8) / ZC) + 1;
  const ZS = new Float32Array(NZ * NZ), ZH = new Float32Array(NZ * NZ), ZD = new Float32Array(NZ * NZ);
  const list = centresNear(x0, y0, x0 + T + 32, y0 + T + 32);
  const keep = CONT_FINEST;
  CONT_FINEST = ZC;
  let land = false;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NZ; i++) {
    const x = x0 + i * ZC, y = y0 + j * ZC, k = j * NZ + i, b = contBase(x, y);
    const s = b < CONT_REACH ? -9999 : contDist(x, y, b);
    ZS[k] = s;
    if (s > 0) { land = true; ZH[k] = contLand(x, y, s); ZD[k] = cityDensity(x, y, list); }
    else { ZH[k] = -1; ZD[k] = 0; }
  }
  CONT_FINEST = keep;
  if (!land) { t.built = true; return t; }
  Object.assign(t, { empty: false, NZ, ZS, ZH, ZD });

  const SX = CITY.SX, SY = CITY.SY;
  t.bi0 = Math.ceil(x0 / SX); t.nbi = Math.ceil((x0 + T) / SX) - t.bi0;
  t.bj0 = Math.ceil(y0 / SY); t.nbj = Math.ceil((y0 + T) / SY) - t.bj0;
  t.zones = new Uint8Array(t.nbi * t.nbj);
  t.dens = new Float32Array(t.nbi * t.nbj);
  for (let j = 0; j < t.nbj; j++) for (let i = 0; i < t.nbi; i++) {
    const [z, d] = zoneBlock(t, t.bi0 + i, t.bj0 + j);
    t.zones[j * t.nbi + i] = z; t.dens[j * t.nbi + i] = d;
  }
  return t;
}

// bilinear sample of a tile raster (world coordinates)
function zsamp(t, A, x, y) {
  const NZ = t.NZ;
  let fx = (x - t.wx0) / CITY.ZC, fy = (y - t.wy0) / CITY.ZC;
  fx = clamp(fx, 0, NZ - 1.001); fy = clamp(fy, 0, NZ - 1.001);
  const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * NZ + i;
  return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + NZ] * (1 - u) + A[k + NZ + 1] * u) * v;
}

// land distance / height at any world point, via whichever tile holds it
function citySample(x, y, which) {
  const t = tileZones(Math.floor(x / CITY.TILE), Math.floor(y / CITY.TILE));
  if (t.empty) return which === 'h' ? -1 : -9999;
  return zsamp(t, which === 'h' ? t.ZH : t.ZS, x, y);
}

function zoneBlock(t, bi, bj) {
  const { SX, SY, RW } = CITY;
  const ix = bi * SX + RW, iy = bj * SY + RW, iw = SX - RW, ih = SY - RW;
  const cx = ix + iw / 2, cy = iy + ih / 2;
  const sc = zsamp(t, t.ZS, cx, cy);
  if (sc < 2) return [Z_NONE, 0];
  const hc = zsamp(t, t.ZH, cx, cy), dc = zsamp(t, t.ZD, cx, cy);
  let minS = sc, maxH = hc;
  for (const [px, py] of [[ix + 0.5, iy + 0.5], [ix + iw - 0.5, iy + 0.5], [ix + 0.5, iy + ih - 0.5], [ix + iw - 0.5, iy + ih - 0.5]]) {
    minS = Math.min(minS, zsamp(t, t.ZS, px, py));
    maxH = Math.max(maxH, zsamp(t, t.ZH, px, py));
  }
  return [zoneRule(cx, cy, sc, hc, dc, minS, maxH, bi, bj), dc];
}

// The zoning decision for a block centred at (cx, cy): coast distance sc,
// height hc and density dc there, and the worst coast distance / height over
// the block (minS, maxH; equal to sc, hc for the quick far-zoom version).
function zoneRule(cx, cy, sc, hc, dc, minS, maxH, bi, bj) {
  if (sc < 2) return Z_NONE;
  const r = hash01(bi, bj, 7500);
  if (dc >= 0.16 && minS > 5 && maxH < 0.47) {
    const indN = vnoise(bi / 7, bj / 7, 7510);
    if ((sc < 70 && dc > 0.22 && dc < 0.75 && r < 0.3) || (indN > 0.76 && dc < 0.6)) return Z_IND;
    if (dc >= 0.7) return r < 0.025 ? Z_PLAZA : r < 0.05 ? Z_PARK : Z_DOWN;
    if (dc >= 0.42) return r < 0.012 ? Z_PLAZA : r < 0.07 ? Z_PARK : Z_MID;
    return r < 0.04 ? Z_PARK : Z_SUB;
  }
  if (hc > 0.66) return Z_NONE; // bare rock and snow
  if (dc >= 0.16 && hc < 0.47) return Z_MEADOW; // in town but no room for a block: leafy waterfront
  const fN = fbm(cx / 900, cy / 900, 7520, 3);
  if (hc > 0.47 || maxH > 0.55) return fN > 0.4 ? Z_FOREST : Z_MEADOW;
  if (fN > 0.6) return Z_FOREST;
  if (minS < 3) return Z_MEADOW;
  return fN < 0.5 || dc > 0.03 ? Z_FARM : Z_MEADOW;
}

// ---- far zoom: quick per-cell zoning, and what the sky ship has eaten ----------------
// A cell is one block plus its left and top road bands (SX x SY units).
const cellKey = (bi, bj) => (bi + 65536) * 131072 + (bj + 65536);
// cellKey of every hoovered cell -> the gouge that tore it up: the sky ship's
// track at that moment { x, y, dx, dy (heading), hw (half width), per (chevron
// spacing), ph (where this bite falls in the chevron cycle) }
const EATEN = new Map();
const _cellZ = new Map();

// Zone of a cell from point samples at its centre (no tiles needed).
function cellZone(bi, bj) {
  const k = cellKey(bi, bj);
  let z = _cellZ.get(k);
  if (z !== undefined) return z;
  const cx = bi * CITY.SX + CITY.RW + (CITY.SX - CITY.RW) / 2, cy = bj * CITY.SY + CITY.RW + (CITY.SY - CITY.RW) / 2;
  z = Z_NONE;
  const b = contBase(cx, cy);
  if (b >= CONT_REACH) {
    const keep = CONT_FINEST;
    CONT_FINEST = 8;
    const s = contDist(cx, cy, b);
    CONT_FINEST = keep;
    if (s >= 2) {
      const h = contLand(cx, cy, s);
      const d = cityDensity(cx, cy, centresNear(cx, cy, cx, cy));
      z = zoneRule(cx, cy, s, h, d, s, h, bi, bj);
    }
  }
  if (_cellZ.size > 250000) _cellZ.clear();
  _cellZ.set(k, z);
  return z;
}

// What hoovered ground looks like, and how much each kind of cell is worth.
const DIRT = SS('#a07a52');
// (tuned so a sky ship that keeps finding land fills up in about 5-6 minutes)
const CELL_EAT = {
  [Z_MEADOW]: { kind: 'meadow', mass: 0.15 }, [Z_FOREST]: { kind: 'forest', mass: 0.39 }, [Z_FARM]: { kind: 'farm', mass: 0.29 },
  [Z_SUB]: { kind: 'suburb', mass: 0.9 }, [Z_MID]: { kind: 'midtown', mass: 1.36 }, [Z_IND]: { kind: 'industry', mass: 1.13 },
  [Z_PARK]: { kind: 'park', mass: 0.45 }, [Z_PLAZA]: { kind: 'park', mass: 0.45 }, [Z_DOWN]: { kind: 'downtown', mass: 3.3 },
};
const ZONE_COL = {
  [Z_MEADOW]: '#7cc15a', [Z_FOREST]: '#3f8743', [Z_FARM]: '#d9b85a', [Z_SUB]: '#e2574c', [Z_MID]: '#d8d0c4',
  [Z_IND]: '#b9c3cc', [Z_PARK]: '#5fb24c', [Z_PLAZA]: '#e5d8bb', [Z_DOWN]: '#5f8fd0',
};

// Carved ground: a V-shaped trench along the ship's track, deepest in the
// middle, cut across by big chevron gouges pointing the way it was going.
// Each bite starts its chevrons at its own phase, so the trench breaks up into
// short torn divots instead of lining up into one long stripe pattern.
const DIRT_SH = [0.45, 0.28, 0.13, 0, -0.16, -0.38].map(t => t > 0 ? dark('#a07a52', t) : t < 0 ? light('#a07a52', -t) : '#a07a52');
const DIRT_PK = DIRT_SH.map(c => pk(c));
function gougeShade(g, wx, wy) {
  const rx = wx - g.x, ry = wy - g.y;
  if (g.round) {
    // a blast crater (the Foghorn skill): deepest in the middle, rippled with rings
    const d = Math.hypot(rx, ry), q = d / g.hw;
    let ph = (d / g.per + g.ph) % 1;
    let s = q < 0.35 ? 1 : q < 0.75 ? 2 : 3;
    if (ph < 0.14) s = Math.min(5, s + 2);
    else if (ph < 0.3) s = Math.max(0, s - 1);
    return s;
  }
  const across = Math.abs(-rx * g.dy + ry * g.dx), q = across / g.hw;
  let ph = ((wx * g.dx + wy * g.dy + across * 0.9) / g.per + g.ph) % 1;
  if (ph < 0) ph += 1;
  let s = q < 0.3 ? 1 : q < 0.65 ? 2 : 3;
  if (ph < 0.12) s = Math.min(5, s + 2);        // ridge catching the light
  else if (ph < 0.26) s = Math.max(0, s - 1);   // the furrow behind it
  return s;
}

// Paint a freshly eaten cell into every cached chunk (land pixels only), so
// nothing has to be regenerated; genChunk paints EATEN cells the same way.
function patchEatenCell(bi, bj, g) {
  const x0 = bi * CITY.SX, y0 = bj * CITY.SY, x1 = x0 + CITY.SX, y1 = y0 + CITY.SY;
  for (const c of chunks.values()) {
    const R = c.R, ax0 = c.kx * CS, ay0 = c.ky * CS;
    const i0 = Math.max(0, Math.ceil(x0 * R - 0.5) - ax0), i1 = Math.min(CS, Math.ceil(x1 * R - 0.5) - ax0);
    if (i1 <= i0) continue;
    const j0 = Math.max(0, Math.ceil(y0 * R - 0.5) - ay0), j1 = Math.min(CS, Math.ceil(y1 * R - 0.5) - ay0);
    if (j1 <= j0) continue;
    // runs of same-shade land pixels: [x, y, w, shade]
    const runs = [], inv = 1 / R;
    for (let j = j0; j < j1; j++) {
      const wy = (ay0 + j + 0.5) * inv;
      let s = -1, sh = -1;
      for (let i = i0; i <= i1; i++) {
        const b = i < i1 ? c.cls[j * CS + i] : 0, land = b >= 6 && b <= 8;
        const shade = land ? gougeShade(g, (ax0 + i + 0.5) * inv, wy) : -1;
        if (s >= 0 && shade !== sh) { runs.push(s, j, i - s, sh); s = -1; }
        if (land && s < 0) { s = i; sh = shade; }
      }
    }
    if (!runs.length) continue;
    for (const cv of c.frames) {
      const ctx2 = cv.getContext('2d');
      for (let r = 0; r < runs.length; r += 4) {
        ctx2.fillStyle = DIRT_SH[runs[r + 3]];
        ctx2.fillRect(runs[r], runs[r + 1], runs[r + 2], 1);
      }
    }
  }
}

// Ground colour at far zoom (R < CITY_LOD), where blocks are a few pixels or
// less: little roofs, lawns, fields and canopy drawn straight from the zone.
function cityFar(z, bi, bj, wx, wy, ax, ay, R) {
  const { SX, SY, RW } = CITY;
  const u = wx - bi * SX, v = wy - bj * SY, cellPx = SX * R, e = 1 / R;
  if (z >= Z_SUB) {
    if (cellPx >= 4 && (u < Math.max(RW, e) || v < Math.max(RW, e))) return isAve(u < Math.max(RW, e) ? bi : bj) ? AVEC.base : ASPH.base;
    if (cellPx < 4 && cellPx * CITY.AVE >= 10 && ((u < e && isAve(bi)) || (v < e && isAve(bj)))) return ASPH.base;
  }
  const h = ihash(bi, bj, 7800);
  switch (z) {
    case Z_SUB: {
      const lot = u < RW + 7 ? 0 : 1, roofs = hoodRoofs(bi, bj);
      if (v > RW + 3 && v < RW + 7 && (lot ? u > RW + 8 && u < SX - 1 : u > RW + 1 && u < RW + 6)) return pk(roofs[((h >>> (lot * 3)) & 7) % 3]);
      if (v >= RW + 7 && v < RW + 10 && (lot ? u > RW + 8 && u < SX - 1 : u > RW + 1 && u < RW + 6)) return pk(PAL.walls[(h >>> 6) % PAL.walls.length]);
      return hash01(ax, ay, 7730) < 0.12 ? LAWN.d1 : LAWN.base;
    }
    case Z_MID: {
      const split = (h & 4) && u > RW + 7 && u < RW + 8; // two buildings or one
      if (v > RW + 1 && v < RW + 6 && u > RW + 1 && u < SX - 1 && !split) return (h & 1) ? pk(PAL.roofs[(h >>> 2) % PAL.roofs.length]) : pk('#b8b3c9');
      if (v >= RW + 6 && v < SY - 1 && u > RW + 1 && u < SX - 1 && !split) return u > SX - 2.5 ? SS(PAL.walls[(h >>> 5) % PAL.walls.length]).d2 : pk(PAL.walls[(h >>> 5) % PAL.walls.length]);
      return PAVE.d2;
    }
    case Z_DOWN: {
      const G = SS(SKY_GLASS[h % SKY_GLASS.length]);
      if (u > RW + 1 && u < SX - 3 && v > RW && v < RW + 4) return pk('#c9cdd8');
      if (u >= SX - 3) return DPAVE.d2; // cast shadow
      if (u > RW + 1 && v >= RW + 4) return ((ay & 1) ? G.base : G.d1);
      return DPAVE.base;
    }
    case Z_IND: {
      if (v > RW + 1 && v < RW + 7 && u > RW + 1 && u < SX - 1) return ((ax & 1) ? SS('#9fb2c4').d1 : pk('#9fb2c4'));
      if (v >= RW + 7 && v < SY - 2 && u > RW + 1 && u < SX - 1) return pk('#d9d4c7');
      return CONC.base;
    }
    case Z_PARK: case Z_PLAZA: {
      if (z === Z_PLAZA) return Math.hypot(u - SX / 2 - 1, v - SY / 2 - 1) < 2.5 ? pk('#7fd8ee') : PLZ.base;
      const tx = Math.floor(wx / 4), ty = Math.floor(wy / 4);
      return hash01(tx, ty, 7810) < 0.45 && Math.hypot(wx - tx * 4 - 2, wy - ty * 4 - 2) < 1.6 ? FLOOR.base : PARKG.base;
    }
    case Z_FARM: {
      // close enough, the same 2x2-block fields as up close; further out, bigger quieter patches
      const big = cellPx * 2 < 5, g = big ? 4 : 2;
      const fi = Math.floor(bi / g), fj = Math.floor(bj / g), fh = ihash(fi, fj, big ? 7711 : 7710);
      if (!big && (wx - fi * g * SX < e || wy - fj * g * SY < e)) return HEDGE.base;
      if (big) {
        const A = SS(FAR_CROPS[fh % FAR_CROPS.length]);
        return hash01(ax, ay, 7830) < 0.18 ? A.d1 : A.base;
      }
      const A = SS(FAR_CROPS[(fh >>> 4) % FAR_CROPS.length]);
      return ((((fh >>> 9) & 1 ? ax : ay) >> 1) & 1) ? A.d1 : A.base;
    }
    case Z_FOREST: {
      if (3.5 * R < 2.5) { // trees smaller than a few pixels: canopy speckle
        const n = hash01(ax, ay, 7821);
        return n < 0.22 ? FLOOR.d2 : n < 0.5 ? FLOOR.d1 : n > 0.9 ? FLOOR.l1 : FLOOR.base;
      }
      const tx = Math.floor(wx / 3.5), ty = Math.floor(wy / 3.5), dx = wx - tx * 3.5 - 1.75, dy = wy - ty * 3.5 - 1.75;
      const n = hash01(tx, ty, 7820), r2 = dx * dx + dy * dy;
      if (r2 < 1.4) return dx + dy < -0.6 ? FLOOR.l2 : n < 0.5 ? FLOOR.l1 : FLOOR.base;
      return r2 < 2.6 ? FLOOR.d1 : FLOOR.d2;
    }
  }
  return 0;
}

function blockZone(bi, bj) {
  const t = tileZones(Math.floor(bi * CITY.SX / CITY.TILE), Math.floor(bj * CITY.SY / CITY.TILE));
  if (t.empty) return Z_NONE;
  return t.zones[(bj - t.bj0) * t.nbi + (bi - t.bi0)];
}

const isBuilt = z => z >= Z_SUB;
const isRural = z => z >= Z_MEADOW && z <= Z_FARM;
const isAve = n => ((n % CITY.AVE) + CITY.AVE) % CITY.AVE === 0;

// roads along the left (V) and top (H) edges of block (bi, bj): 0 none, 1 street, 2 avenue
function roadV(zl, zr, bi) {
  if (isBuilt(zl) || isBuilt(zr)) return isAve(bi) ? 2 : 1;
  return isAve(bi) && (isRural(zl) || isRural(zr)) && zl && zr ? 2 : 0;
}

// ---- phase 2: buildings, trees, ports ------------------------------------------------------
function hoodRoofs(bi, bj) {
  const k = ihash(Math.floor(bi / 5), Math.floor(bj / 5), 7620), n = PAL.roofs.length;
  return [PAL.roofs[k % n], PAL.roofs[(k >>> 4) % n], PAL.roofs[(k >>> 8) % n]];
}

function fillTile(t) {
  t.built = true;
  if (t.empty) return;
  const { SX, SY, RW } = CITY;
  for (let j = 0; j < t.nbj; j++) for (let i = 0; i < t.nbi; i++) {
    const bi = t.bi0 + i, bj = t.bj0 + j, z = t.zones[j * t.nbi + i];
    if (!z) continue;
    const R = rng(ihash(bi, bj, 7600));
    const B = { t, bi, bj, z, d: t.dens[j * t.nbi + i], R, ix: bi * SX + RW, iy: bj * SY + RW, iw: SX - RW, ih: SY - RW };
    switch (z) {
      case Z_SUB: genSuburb(B); break;
      case Z_MID: genMidtown(B); break;
      case Z_DOWN: genDowntown(B); break;
      case Z_IND: genIndustry(B); break;
      case Z_PARK: genPark(B); break;
      case Z_PLAZA: genCityPlaza(B); break;
      case Z_FARM: genFarm(B); break;
      case Z_FOREST: genForest(B); break;
      case Z_MEADOW: genMeadow(B); break;
    }
    if (isBuilt(z) && z !== Z_PARK && hash01(bi, bj, 7630) < (z === Z_IND ? 1 : 0.8) && zsamp(t, t.ZS, B.ix + 7, B.iy + 5.5) < 55) genPort(B);
  }
  t.stamps.sort((a, b) => a.by - b.by || a.x0 - b.x0);
}

// stamps keep their screen-space bounding box (world units) for culling
function addStamp(B, by, x0, y0, x1, y1, paint) {
  B.t.stamps.push({ by, x0, y0, x1, y1, paint, ck: cellKey(B.bi, B.bj) });
}
function addTree(B, spec, x, y) {
  // never let a crown hang out over the water
  if (citySample(x, y, 's') < 2 || citySample(x, y - 8, 's') < 1) return;
  const [bx, by, bw, bh] = treeBox(spec, x, y);
  B.t.stamps.push({ by: y + 1, x0: bx, y0: by, x1: bx + bw, y1: by + bh, tree: spec, tx: x, ty: y, ck: cellKey(B.bi, B.bj) });
}
function addHouse(B, b, kind) {
  const R = B.R;
  if (kind === 'gable' && R() < 0.35) {
    b.chimney = b.x + 1 + ((R() * Math.max(1, b.w - 3)) | 0);
    if (R() < 0.12) B.t.dyn.smoke.push({ x: b.chimney + 0.5, y: b.y - 1.2, seed: R() * 10 });
  }
  const paint = kind === 'flat' ? paintFlat : paintGable;
  addStamp(B, b.y + b.d + b.hgt, b.x - 2, b.y - 3, b.x + b.w + 3, b.y + b.d + b.hgt + 2, P => paint(P, b));
}
// shrink a building until its top stays over land
function fitHeight(x, w, yb, d, hgt, extra, minH) {
  while (hgt > minH && citySample(x + w / 2, yb - hgt - d - extra, 's') < 2) hgt -= 2;
  return Math.max(minH, hgt);
}

function genSuburb(B) {
  const { R, ix, iy, iw, ih, bi, bj } = B;
  const roofs = hoodRoofs(bi, bj);
  const lots = pick(R, [[7, 7], [7, 7], [6, 8], [8, 6], [14]]);
  let lx = ix;
  for (const lw of lots) {
    if (R() < 0.1) {
      addTree(B, pick(R, TREES), lx + (lw >> 1), iy + ih - 3);
    } else {
      const w = lw === 14 ? 8 + ((R() * 3) | 0) : Math.min(lw - 2, 5 + ((R() * 2) | 0));
      const d = 4, hgt = 3, x = lx + 1 + ((R() * (lw - 1 - w)) | 0), y = iy + ih - 1 - hgt - d;
      addHouse(B, { x, y, w, d, hgt, roof: pick(R, roofs), wall: pick(R, PAL.walls), seed: (R() * 1e9) | 0, siding: R() < 0.5 }, 'gable');
      if (R() < 0.45) addTree(B, R() < 0.7 ? pick(R, BUSHES) : pick(R, TREES.slice(0, 3)), lx + 1 + ((R() * (lw - 2)) | 0), iy + 1);
    }
    lx += lw;
  }
}

function genMidtown(B) {
  const { R, ix, iy, iw, ih, d: dens, bi, bj } = B;
  if (dens < 0.56 && R() < 0.4) { // a terrace of narrow rowhouses
    const roofs = hoodRoofs(bi, bj), wall = pick(R, PAL.walls), yb = iy + ih - 1;
    for (const [x, w] of [[ix + 1, 4], [ix + 5, 4], [ix + 9, 4]]) {
      const hgt = 4 + ((R() * 2) | 0), d = 4;
      addHouse(B, { x, y: yb - hgt - d, w, d, hgt, roof: pick(R, roofs), wall: R() < 0.7 ? wall : pick(R, PAL.walls), seed: (R() * 1e9) | 0, siding: false, awning: R() < 0.3 ? pick(R, PAL.roofs) : null }, 'gable');
    }
    return;
  }
  const segs = R() < 0.55 ? [[ix, 7], [ix + 7, 7]] : [[ix, 14]];
  const yb = iy + ih - 1;
  for (const [sx, sw] of segs) {
    const w = sw - 2, x = sx + 1, d = 4 + ((R() * 2) | 0);
    const hgt = fitHeight(x, w, yb, d, 5 + ((R() * (2 + (dens - 0.42) * 16)) | 0), 3, 3);
    const flat = R() < 0.72;
    const b = { x, y: yb - hgt - d, w, d, hgt, roof: pick(R, PAL.roofs), wall: pick(R, PAL.walls), seed: (R() * 1e9) | 0, siding: R() < 0.5, awning: R() < 0.5 ? pick(R, PAL.roofs) : null };
    addHouse(B, b, flat ? 'flat' : 'gable');
  }
}

function genDowntown(B) {
  const { R, ix, iy, ih, d: dens, t } = B;
  const k = clamp((dens - 0.7) / 0.3, 0, 1);
  const two = R() < 0.3;
  const segs = two ? [[ix, 7], [ix + 7, 7]] : [[ix, 14]];
  const yb = iy + ih - 1;
  for (const [sx, sw] of segs) {
    const glass = R() < 0.7;
    const w = two ? 5 + ((R() * 2) | 0) : 9 + ((R() * 3) | 0), d = two ? 5 : 6 + ((R() * 2) | 0);
    const x = sx + ((sw - w) >> 1);
    const tier = !two && R() < 0.45 ? { m: 1.5, h: 4 + ((R() * 10) | 0) } : null;
    const antenna = R() < 0.45;
    const extra = (tier ? tier.h : 0) + (antenna ? 7 : 1);
    const hgt = fitHeight(x, w, yb, d, 12 + ((k * 26 + R() * 14) | 0), extra, 6);
    const b = { x, y: yb - hgt - d, w, d, hgt, glass, wall: glass ? pick(R, SKY_GLASS) : pick(R, SKY_STONE), seed: (R() * 1e9) | 0, tier, antenna: antenna && hgt > 20 };
    addStamp(B, yb, x - 1, b.y - extra - 2, x + w + 8, yb + 2, P => paintSkyscraper(P, b));
  }
}

function genIndustry(B) {
  const { R, ix, iy, iw, ih, t } = B;
  const yb = iy + ih - 1, kind = R();
  if (kind < 0.5) {
    const w = 11 + ((R() * 2) | 0), d = 5 + ((R() * 2) | 0), hgt = 3 + (R() < 0.4 ? 1 : 0), x = ix + 1;
    const b = { x, y: yb - hgt - d, w, d, hgt, roof: pick(R, ['#9fb2c4', '#b9c3cc', '#c79f6e', '#8fa7a0', '#c46a52']), wall: pick(R, ['#d9d4c7', '#cfd8de', '#e4d8c0']) };
    addStamp(B, yb, x - 2, b.y - 2, x + w + 3, yb + 2, P => paintWarehouse(P, b));
  } else if (kind < 0.78) {
    const col = pick(R, ['#e8e6ee', '#d8dee6', '#efe4cf']);
    let x = ix + 3;
    while (x < ix + iw - 2) {
      const r = 2 + R() * 0.8, h = 3 + R() * 2;
      if (x + r > ix + iw - 0.5) break;
      const cx = x, by = yb;
      addStamp(B, by, cx - r - 1, by - r - h - 2, cx + r + 3, by + 2, P => paintTank(P, cx, by, r, h, col));
      x += 2 * r + 1.2;
    }
    if (R() < 0.6) {
      const sx = ix + 1 + ((R() * (iw - 3)) | 0), sy = iy + 4, h = 8 + R() * 6;
      addStamp(B, sy, sx - 1, sy - h - 2, sx + 4, sy + 2, P => paintStack(P, sx, sy, h));
      t.dyn.smoke.push({ x: sx + 0.7, y: sy - h - 0.5, seed: R() * 10 });
    }
  } else {
    const cols = ['#e0473f', '#3f7fd1', '#39a68e', '#f0b043', '#8b62d1'];
    for (const oy of [iy + 1, iy + 6]) for (const ox of [ix + 0.5, ix + 7.5]) {
      if (R() < 0.2) continue;
      const c1 = pick(R, cols), c2 = R() < 0.5 ? pick(R, cols) : null;
      addStamp(B, oy + 4, ox - 1, oy - 4, ox + 8, oy + 5, P => {
        paintContainer(P, ox, oy, c1);
        if (c2) paintContainer(P, ox, oy - 3, c2);
        P.outline(P_OUT);
      });
    }
  }
}

function genPark(B) {
  const { R, ix, iy, iw, ih } = B;
  for (let gy = iy + 3; gy < iy + ih; gy += 4) for (let gx = ix + 1.5; gx < ix + iw - 1; gx += 4.2) {
    if (R() < 0.35) continue;
    const x = Math.round(gx + R() * 1.5), y = Math.round(gy + R() * 1.2);
    if (Math.abs(x - (ix + iw / 2)) < 1.5 || Math.abs(y - (iy + ih / 2)) < 1.5) continue; // keep the paths clear
    addTree(B, R() < 0.15 ? pick(R, BLOSSOM) : pick(R, TREES), x, y);
  }
}

function genCityPlaza(B) {
  const { R, ix, iy, iw, ih, t } = B;
  const fx = ix + (iw >> 1) - 1, fy = iy + (ih >> 1) + 1;
  addStamp(B, fy + 1, fx - 3, fy - 2, fx + 4, fy + 2, P => paintFountain(P, fx, fy));
  t.dyn.fountains.push({ x: fx + 0.5, y: fy - 0.9 });
  for (const [x, y] of [[ix + 1, iy + 3], [ix + iw - 2, iy + 3], [ix + 1, iy + ih - 1], [ix + iw - 2, iy + ih - 1]]) {
    if (R() < 0.7) addTree(B, pick(R, TREES.slice(0, 6)), x, y);
  }
}

function genFarm(B) {
  const { R, ix, iy, iw, ih, bi, bj } = B;
  if (R() < 0.05) {
    const yb = iy + ih - 2, x = ix + 1;
    addHouse(B, { x, y: yb - 7, w: 5, d: 4, hgt: 3, roof: pick(R, PAL.roofs), wall: pick(R, PAL.walls), seed: (R() * 1e9) | 0, siding: true }, 'gable');
    addHouse(B, { x: x + 7, y: yb - 8, w: 6, d: 4, hgt: 4, roof: '#7a5a4a', wall: '#c2513f', seed: (R() * 1e9) | 0, siding: true }, 'gable');
    return;
  }
  // a few trees along the hedgerows between fields (fields are 2x2 blocks)
  if ((bj & 1) === 0) {
    for (let x = bi * CITY.SX + 2; x < (bi + 1) * CITY.SX; x += 5) if (R() < 0.16) addTree(B, pick(R, TREES), x, bj * CITY.SY + 1);
  }
}

function genForest(B) {
  const { R, bi, bj, t } = B;
  const { SX, SY, RW } = CITY;
  const x0 = bi * SX, y0 = bj * SY;
  const roadL = isAve(bi) || isBuilt(blockZone(bi - 1, bj)), roadT = isAve(bj) || isBuilt(blockZone(bi, bj - 1));
  const pines = zsamp(t, t.ZH, x0 + 8, y0 + 6) > 0.45 || vnoise(x0 / 700, y0 / 700, 7530) > 0.62;
  for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) {
    if (R() < 0.15) continue;
    const x = Math.round(x0 + gx * 4 + 0.5 + R() * 3), y = Math.round(y0 + gy * 3.25 + 1 + R() * 2.2);
    if ((roadL && x - x0 < RW + 1) || (roadT && y - y0 < RW + 2)) continue;
    const spec = pines ? (R() < 0.85 ? pick(R, PINES) : pick(R, TREES)) : (R() < 0.8 ? pick(R, TREES) : pick(R, PINES));
    addTree(B, spec, x, y);
  }
}

function genMeadow(B) {
  const { R, ix, iy, iw, ih, d } = B;
  const n = d >= 0.16 ? 2 : 1, p = d >= 0.16 ? 0.6 : 0.2; // town greens get more trees
  for (let k = 0; k < n; k++) {
    if (R() < p) addTree(B, R() < 0.4 ? pick(R, BUSHES) : pick(R, d >= 0.16 && R() < 0.2 ? BLOSSOM : TREES), ix + ((R() * iw) | 0), iy + 2 + ((R() * (ih - 2)) | 0));
  }
}

// A pier from the block out into the water, with moored boats and channel buoys.
function genPort(B) {
  const { R, bi, bj, ix, iy, t } = B;
  const cx = ix + 7, cy = iy + 5;
  const keep = CONT_FINEST;
  CONT_FINEST = 2;
  const wet = (x, y) => contDist(x, y) < -2;
  let best = null;
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
    let t0 = -1;
    for (let k = 4; k < 60; k++) if (wet(cx + dx * k, cy + dy * k)) { t0 = k; break; }
    if (t0 < 0) continue;
    const L = 12 + ((R() * 16) | 0);
    let ok = true;
    for (let k = t0 + 1; k < t0 + L + 10 && ok; k += 2) for (const o of (k < t0 + 5 ? [0] : [-6, 0, 6])) {
      if (!wet(cx + dx * k + dy * o, cy + dy * k + dx * o)) { ok = false; break; }
    }
    if (ok && (!best || t0 < best.t0)) best = { dx, dy, t0, L };
  }
  CONT_FINEST = keep;
  if (!best) return;
  const { dx, dy, t0, L } = best;
  // space piers out along the shore (every third block column / fourth block row)
  if (dy !== 0 ? ((bi % 3) + 3) % 3 !== 0 : ((bj % 4) + 4) % 4 !== 0) return;
  if (isBuilt(blockZone(bi + dx, bj + dy))) return; // the block nearer the water owns this stretch
  const len = L + 4, horiz = dx !== 0;
  const sx = cx + dx * (t0 - 4), sy = cy + dy * (t0 - 4);
  let rx, ry, rw, rh;
  if (horiz) { rx = dx > 0 ? sx : sx - len + 1; ry = sy - 1; rw = len; rh = 3; }
  else { rx = sx - 1; ry = dy > 0 ? sy : sy - len + 1; rw = 3; rh = len; }
  const id = 'c' + bi + ',' + bj;
  const pid = id + ':pier';
  const S = { x0: 0, y0: 0, decal: (x, y, w, h, fn, i) => t.decals.push({ x0: x, y0: y, x1: x + w, y1: y + h, fn, id: i }) };
  t.piers.push({ x: rx, y: ry, w: rw, h: rh, id: pid });
  pierDecal(S, rx, ry, rw, rh, horiz, pid);
  let tw = 0;
  const endX = sx + dx * (len - 1), endY = sy + dy * (len - 1);
  if (len > 18) {
    let tx, ty, th;
    if (horiz) { tw = 3; th = 12; tx = endX - (dx > 0 ? 2 : 0); ty = endY - 6; }
    else { tw = 12; th = 3; tx = endX - 5; ty = endY - (dy > 0 ? 2 : 0); }
    t.piers.push({ x: tx, y: ty, w: tw, h: th, id: pid });
    pierDecal(S, tx, ty, tw, th, !horiz, pid);
  }
  t.pierInfo.push({ id: pid, kind: tw ? 'dock' : 'pier', fit: len + (tw ? 6 : 0), mass: 4 * len + (tw ? 36 : 0), rects: t.piers.filter(p => p.id === pid) });
  t.dyn.lamps.push({ x: endX + (horiz ? 0.5 : 1.5), y: endY + (horiz ? -0.5 : 0.5), small: true, seed: R() * 6, id: pid });
  const nb = 1 + ((R() * 3) | 0);
  for (let i = 0; i < nb; i++) {
    const k = 6 + i * 6 + ((R() * 2) | 0);
    if (k >= len - (tw ? 7 : 3)) break;
    const side = (i & 1) ? -1 : 1;
    const bx = sx + dx * k + (horiz ? 0.5 : side * 5.5 + 1.5);
    const by = sy + dy * k + (horiz ? side * 5.5 + 1.5 : 0.5);
    t.dyn.boats.push({ x: bx, y: by, a: Math.atan2(dy, dx) + (R() < 0.5 ? Math.PI : 0), kind: R() < 0.6 ? 'motor' : 'sail', v: (R() * 3) | 0, seed: R() * 6, id: id + ':m' + i });
  }
  for (const side of [-1, 1]) {
    const bx = endX + dx * 6 + (horiz ? 0.5 : side * 9 + 1), by = endY + dy * 6 + (horiz ? side * 9 + 1 : 0.5);
    if (contDist(bx, by) < -3) t.dyn.buoys.push({ x: bx, y: by, red: side < 0, seed: R() * 6, id: id + ':u' + side });
  }
}

// ---- chunk painting ---------------------------------------------------------------------
// Everything a terrain chunk needs from the cities, or null when there are none.
function cityChunkCtx(wx0, wy0, wx1, wy1) {
  const T = CITY.TILE, { SX, SY } = CITY;
  const tl = [];
  let any = false;
  for (let ty = Math.floor((wy0 - 4) / T); ty <= Math.floor((wy1 + CITY.REACH_UP) / T); ty++)
    for (let tx = Math.floor((wx0 - CITY.REACH_X) / T); tx <= Math.floor((wx1 + CITY.REACH_X) / T); tx++) {
      const t = getTile(tx, ty);
      if (!t.empty) { any = true; tl.push(t); }
    }
  if (!any) return null;
  const bi0 = Math.floor(wx0 / SX) - 1, bj0 = Math.floor(wy0 / SY) - 1;
  const nbi = Math.floor(wx1 / SX) + 2 - bi0, nbj = Math.floor(wy1 / SY) + 2 - bj0;
  const z = new Uint8Array(nbi * nbj);
  for (let j = 0; j < nbj; j++) for (let i = 0; i < nbi; i++) z[j * nbi + i] = blockZone(bi0 + i, bj0 + j);
  return { tiles: tl, bi0, bj0, nbi, nbj, z };
}

const ASPH = SS('#85829a'), AVEC = SS('#76738c'), KERB = pk('#c4bfcc'), LINE_W = pk('#efedf4'), LINE_Y = pk('#f2d45c');
const LAWN = SS('#73c157'), PAVE = SS('#ddd5c3'), DPAVE = SS('#d0ccd8'), CONC = SS('#bfb8a8'), WALK = SS('#d9d3c8');
const PARKG = SS('#5fb24c'), PATH = SS(PAL.road), FLOOR = SS('#3f8743'), PLZ = SS(PAL.plaza), PLZD = SS(PAL.plazaDark);
const PASTURE = ['#9ad06a', '#7fbf5c'];
const FAR_CROPS = ['#a9cf6a', '#c6d27a', '#d9c26a', '#8fbf5c', '#b9a06a', '#9ad06a', '#d6b85e', '#b7c96e'];

function cityRoad(C, bi, bj, onV, onH) {
  const zone = (i, j) => C.z[(j - C.bj0) * C.nbi + (i - C.bi0)];
  const z = zone(bi, bj);
  let v = 0, h = 0;
  if (onV) v = roadV(zone(bi - 1, bj), z, bi);
  if (onH) h = roadV(zone(bi, bj - 1), z, bj);
  if (onV && onH) {
    return Math.max(v, h, roadV(zone(bi - 1, bj - 1), zone(bi, bj - 1), bi), roadV(zone(bi - 1, bj - 1), zone(bi - 1, bj), bj));
  }
  return onV ? v : h;
}

// Ground colour of a continent land pixel, or 0 to keep the terrain.
function cityGround(C, wx, wy, ax, ay, R) {
  const { SX, SY, RW } = CITY;
  const bi = Math.floor(wx / SX), bj = Math.floor(wy / SY);
  const u = wx - bi * SX, v = wy - bj * SY;
  const rw = Math.max(RW, 1 / R); // roads never fall between pixels
  const onV = u < rw, onH = v < rw;
  if (onV || onH) {
    const r = cityRoad(C, bi, bj, onV, onH);
    if (r) {
      const A = r === 2 ? AVEC : ASPH;
      if (R < 2) return hash01(ax, ay, 7700) < 0.08 ? A.d1 : A.base;
      const e = 1 / R;
      if (onV && !onH) {
        if (u < e || u > rw - e) return KERB;
        if (Math.abs(u - rw / 2) < e * 0.6) return r === 2 ? LINE_Y : ((Math.floor(wy / 1.5) & 1) ? LINE_W : A.base);
      } else if (onH && !onV) {
        if (v < e || v > rw - e) return KERB;
        if (Math.abs(v - rw / 2) < e * 0.6) return r === 2 ? LINE_Y : ((Math.floor(wx / 1.5) & 1) ? LINE_W : A.base);
      } else if (R >= 4 && ((onV && v > rw - 0.5) || (onH && u > rw - 0.5))) {
        return (Math.floor((onV && v > rw - 0.5 ? u : v) * 3) & 1) ? LINE_W : A.base; // zebra crossing
      }
      return hash01(ax, ay, 7700) < 0.06 ? A.d1 : A.base;
    }
  }
  const z = C.z[(bj - C.bj0) * C.nbi + (bi - C.bi0)];
  if (!z || z === Z_MEADOW) return 0;
  const hi = R >= 3;
  if (z === Z_FARM) {
    const fi = Math.floor(bi / 2), fj = Math.floor(bj / 2);
    const fu = wx - fi * 2 * SX, fv = wy - fj * 2 * SY, e = Math.max(0.7, 1 / R);
    if (fu < e || fv < e) return (hi && hash01(ax, ay, 67) < 0.2) ? HEDGE.l1 : HEDGE.base;
    const fh = ihash(fi, fj, 7710);
    if ((fh & 7) < 2) { // pasture
      const P = SS(PASTURE[(fh >>> 3) & 1]);
      return hash01(ax, ay, 7711) < 0.06 ? P.l1 : P.base;
    }
    const [a, b] = CROPS[(fh >>> 4) % CROPS.length], A = SS(a), Bc = SS(b);
    if (R < 1.5) return ((((fh >>> 9) & 1 ? ax : ay) >> 1) & 1) ? A.d1 : (hash01(ax, ay, 7712) < 0.08 ? A.l1 : A.base);
    const along = (fh >>> 9) & 1 ? wx : wy, row = Math.floor(along);
    if (!hi) return (row & 1) ? Bc.base : A.base;
    const q = along - row;
    if (q < 0.22 || q > 0.78) return (row & 1) ? SOIL.d1 : SOIL.base;
    const Cc = (row & 1) ? Bc : A, hv = hash01(ax, ay, 68);
    return hv < 0.18 ? Cc.l1 : hv > 0.88 ? Cc.d1 : Cc.base;
  }
  if (z === Z_FOREST) {
    const n = vnoise(wx / 2.5, wy / 2.5, 7720);
    return n > 0.68 ? FLOOR.l1 : n < 0.3 ? FLOOR.d1 : FLOOR.base;
  }
  // built blocks: a sidewalk all round, then the lot
  const sw = 0.7;
  if (R >= 1.5 && (u < RW + sw || v < RW + sw || u > SX - sw || v > SY - sw)) {
    if (hi && (Math.floor(u) + Math.floor(v)) % 2 === 0 && (u - Math.floor(u) < 1 / R || v - Math.floor(v) < 1 / R)) return WALK.d1;
    return WALK.base;
  }
  switch (z) {
    case Z_SUB: {
      if (!hi) return hash01(ax, ay, 7730) < 0.07 ? LAWN.l1 : LAWN.base;
      return (Math.floor(u * 1.25) & 1) ? LAWN.base : LAWN.l1; // mowing stripes
    }
    case Z_MID: case Z_DOWN: {
      const P = z === Z_MID ? PAVE : DPAVE;
      if (!hi) return P.base;
      const g = Math.max(3, Math.round(R * 1.5));
      return (ax % g === 0 || ay % g === 0) ? P.d1 : (hash01(ax, ay, 7740) < 0.1 ? P.l1 : P.base);
    }
    case Z_IND: {
      if (hash01(Math.floor(wx / 2), Math.floor(wy / 2), 7750) < 0.05) return CONC.d1;
      if (hi && Math.abs(v - (RW + 5.5)) < 2 && (Math.floor(u * 0.4) !== Math.floor((u + 1 / R) * 0.4))) return pk('#f2f0e6');
      return CONC.base;
    }
    case Z_PARK: {
      const cu = Math.abs(u - (RW + (SX - RW) / 2)), cv = Math.abs(v - (RW + (SY - RW) / 2));
      if (cu < 0.9 || cv < 0.9) return hi && hash01(ax, ay, 7760) < 0.15 ? PATH.d1 : PATH.base;
      return hash01(ax, ay, 7761) < 0.08 ? PARKG.l1 : PARKG.base;
    }
    case Z_PLAZA: {
      const border = u < RW + 1 || v < RW + 1 || u > SX - 1 || v > SY - 1;
      if (!hi) return border ? PLZD.base : ((Math.floor(wx) + Math.floor(wy)) & 3) === 0 ? PLZD.base : PLZ.base;
      const s = Math.max(3, Math.round(R * (border ? 0.5 : 1)));
      if (ax % s === 0 || ay % s === 0) return border ? PLZD.d1 : PLZD.base;
      const h = hash01(Math.floor(ax / s), Math.floor(ay / s), 64);
      return border ? (h < 0.5 ? PLZD.l1 : PLZD.base) : h < 0.2 ? PLZ.d1 : h > 0.85 ? PLZ.l1 : PLZ.base;
    }
  }
  return 0;
}

// Tree sprites are shared by every tree of a kind (per zoom), split into colour and shadow.
const _treeSpr = new Map();
let _treeId = 1;
function treeSprite(spec, R) {
  if (!spec._id) spec._id = _treeId++;
  const key = R + ':' + spec._id;
  let s = _treeSpr.get(key);
  if (!s) {
    if (_treeSpr.size > 300) _treeSpr.clear();
    const [bx, by, bw, bh] = treeBox(spec, 0, 0);
    const P = new Painter(R, bx, by, bx + bw, by + bh);
    paintTree(P, spec, 0, 0);
    s = { c: P.c, s: P.s, W: P.W, H: P.H, x: P.ax0, y: P.ay0 };
    _treeSpr.set(key, s);
  }
  return s;
}

function blendPx(d, s) {
  const a = (s >>> 24) / 255, ia = 1 - a;
  const r = ((d & 255) * ia + (s & 255) * a) | 0;
  const g = (((d >>> 8) & 255) * ia + ((s >>> 8) & 255) * a) | 0;
  const b = (((d >>> 16) & 255) * ia + ((s >>> 16) & 255) * a) | 0;
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}

function blitStamp(buf, c, sh, W, H, dx, dy) {
  const i0 = Math.max(0, -dx), i1 = Math.min(W, CS - dx), j0 = Math.max(0, -dy), j1 = Math.min(H, CS - dy);
  for (let j = j0; j < j1; j++) {
    let o = (j + dy) * CS + i0 + dx, k = j * W + i0;
    for (let i = i0; i < i1; i++, o++, k++) {
      const v = c[k];
      if (v) buf[o] = (v >>> 24) === 255 ? v : blendPx(buf[o], v);
      else if (sh[k]) buf[o] = blendPx(buf[o], sh[k]);
    }
  }
}

// Stamp every building and tree touching the chunk, back to front.
function stampCity(C, buf, R, ax0, ay0, wx0, wy0, wx1, wy1) {
  const list = [];
  for (const t of C.tiles) for (const s of t.stamps) {
    if (s.x1 > wx0 && s.x0 < wx1 && s.y1 > wy0 && s.y0 < wy1 && !EATEN.has(s.ck)) list.push(s);
  }
  list.sort((a, b) => a.by - b.by || a.x0 - b.x0);
  for (const s of list) {
    if (s.tree) {
      const sp = treeSprite(s.tree, R);
      blitStamp(buf, sp.c, sp.s, sp.W, sp.H, sp.x + Math.round(s.tx * R) - ax0, sp.y + Math.round(s.ty * R) - ay0);
    } else {
      const P = new Painter(R, s.x0, s.y0, s.x1, s.y1);
      s.paint(P);
      blitStamp(buf, P.c, P.s, P.W, P.H, P.ax0 - ax0, P.ay0 - ay0);
    }
  }
}

// Non-empty tiles overlapping a world rect (generating them as needed).
function tilesInRect(x0, y0, x1, y1) {
  const T = CITY.TILE, out = [];
  for (let ty = Math.floor(y0 / T); ty <= Math.floor(y1 / T); ty++)
    for (let tx = Math.floor(x0 / T); tx <= Math.floor(x1 / T); tx++) {
      const t = getTile(tx, ty);
      if (!t.empty) out.push(t);
    }
  return out;
}

// Is any continent close enough to this rect to hold cities? (cheap)
function continentNear(x0, y0, x1, y1) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = Math.hypot(x1 - x0, y1 - y0) / 2;
  return contBase(cx, cy) > CONT.thr - (CONT.maxD + 900 + r * 1.5) * CONT.G;
}

function evictTiles(camx, camy, keep) {
  if (tiles.size < 200) return;
  for (const [k, t] of tiles) {
    if (Math.abs(t.wx0 + CITY.TILE / 2 - camx) > keep || Math.abs(t.wy0 + CITY.TILE / 2 - camy) > keep) tiles.delete(k);
  }
  if (_centres.size > 4000) _centres.clear();
}
