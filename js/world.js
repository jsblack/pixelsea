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
  const R = rng(ihash(cx, cy, 101));
  const ox = cx * CELL, oy = cy * CELL;
  const islands = [];
  const origin = cx === 0 && cy === 0;
  if (origin || R() < 0.72) {
    const r = origin ? 50 : 21 + R() * 35;
    const I = makeIsland(ox + 104 + R() * 112, oy + 104 + R() * 112, r, R, 'main', cx + ',' + cy + ',0');
    if (origin) {
      I.cx = ox + 160; I.cy = oy + 150; I.mtn = null; I.landScale = 0.46;
      setBounds(I);
    }
    islands.push(I);
  }
  const nIslets = R() < 0.45 ? 0 : 1 + Math.floor(R() * 3);
  for (let k = 0; k < nIslets; k++) {
    for (let tries = 0; tries < 8; tries++) {
      const r = 4 + R() * 9;
      const m = r * 1.75 + 3;
      const x = ox + m + R() * (CELL - 2 * m), y = oy + m + R() * (CELL - 2 * m);
      const I = makeIsland(x, y, r, R, 'islet', cx + ',' + cy + ',' + (k + 1));
      let ok = true;
      for (const J of islands) {
        const d = Math.hypot(J.cx - x, J.cy - y);
        if (d < J.Rmax + I.Rmax + 10) { ok = false; break; }
      }
      if (ok) { islands.push(I); break; }
    }
  }
  return { cx, cy, islands };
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
  };
  if (kind === 'main' && r > 33 && R() < 0.42) {
    const a = R() * Math.PI * 2, dd = r * (0.15 + R() * 0.25);
    I.mtn = { x: x + Math.cos(a) * dd, y: y + Math.sin(a) * dd, r: r * (0.6 + R() * 0.25), amp: 0.45 + R() * 0.22 };
  }
  setBounds(I);
  return I;
}

function setBounds(I) {
  I.Rmax = I.r * 1.3 * I.sx;
  I.Rinf = I.r * 2.8 * I.sx;
  const pad = 26;
  I.bx0 = Math.floor(I.cx - I.Rmax - pad);
  I.by0 = Math.floor(I.cy - I.Rmax - pad - 14);
  I.bw = Math.ceil(2 * (I.Rmax + pad));
  I.bh = Math.ceil(2 * (I.Rmax + pad) + 14);
}

// ---- the field --------------------------------------------------------------
let F_cd = 0;       // signed distance-to-coast (px, + inland) of last fieldAt call
let F_isl = null;   // dominating island of last fieldAt call
let islandR = 1;

function islandF(I, x, y) {
  const dx = x - I.cx, dy = y - I.cy;
  const u = (dx * I.cos + dy * I.sin) / I.sx;
  const v = (-dx * I.sin + dy * I.cos) / I.sy;
  const d = Math.sqrt(u * u + v * v);
  if (d > I.r * 2.75) return -9;
  const n = fbm(x * I.nf, y * I.nf, I.ns, 4);
  const R = I.r * (0.72 + 0.56 * n);
  islandR = R;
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

function baseDepth(x, y) {
  // domain-warped so the deep-sea basins get organic, wandering edges
  const qx = x * 0.0034 + (fbm(x * 0.006, y * 0.006, 555, 2) - 0.5) * 2.2;
  const qy = y * 0.0034 + (fbm(x * 0.006 + 40, y * 0.006, 556, 2) - 0.5) * 2.2;
  return -1.3 + 0.9 * fbm(qx, qy, 999, 3);
}

function fieldAt(x, y, list) {
  let best = -9, bestI = null, bestR = 1;
  for (let i = 0; i < list.length; i++) {
    const f = islandF(list[i], x, y);
    if (f > best) { best = f; bestI = list[i]; bestR = islandR; }
  }
  if (best > -0.45) { // islands dominate near their coasts; skip base noise
    F_cd = best * bestR; F_isl = bestI;
    return best > 0 ? landHeight(bestI, best, x, y) : best;
  }
  const base = baseDepth(x, y);
  if (best > base) {
    F_cd = best * bestR; F_isl = bestI;
    return best;
  }
  F_cd = -999; F_isl = null;
  return base;
}

function islandsNear(x0, y0, x1, y1) {
  const M = 260;
  const cx0 = Math.floor((x0 - M) / CELL), cx1 = Math.floor((x1 + M) / CELL);
  const cy0 = Math.floor((y0 - M) / CELL), cy1 = Math.floor((y1 + M) / CELL);
  const out = [];
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const c = getCell(cx, cy);
    for (const I of c.islands) {
      const dx = Math.max(x0 - I.cx, 0, I.cx - x1), dy = Math.max(y0 - I.cy, 0, I.cy - y1);
      if (dx * dx + dy * dy < I.Rinf * I.Rinf) out.push(I);
    }
  }
  return out;
}

// islands whose content box intersects a rect
function islandsInRect(x0, y0, x1, y1) {
  const cx0 = Math.floor((x0 - 140) / CELL), cx1 = Math.floor((x1 + 140) / CELL);
  const cy0 = Math.floor((y0 - 140) / CELL), cy1 = Math.floor((y1 + 140) / CELL);
  const out = [];
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    for (const I of getCell(cx, cy).islands) {
      if (I.bx0 < x1 && I.bx0 + I.bw > x0 && I.by0 < y1 && I.by0 + I.bh > y0) out.push(I);
    }
  }
  return out;
}

function fieldPoint(x, y) {
  return fieldAt(x, y, islandsNear(x, y, x, y));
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
  if (cd < 2.4 + hash01(x >> 1, y >> 1, 3) * 1.6) return 6;
  if (h < 0.5) return 7;
  if (h < 0.68) return 8;
  if (h < 0.9) return 9;
  return 10;
}

const WATERP = PAL.water.map(pack);
const CONTOURP = [0, 1, 2, 3].map(b => pack(mix(PAL.water[b], PAL.water[b + 1], 0.42)));
const GLYPHP = [0, 1, 2, 3].map(b => pack(mix(PAL.water[b], PAL.water[b + 1], 0.62)));
const RAMPS = {
  7: PAL.grass.map(pack), 8: PAL.hill.map(pack), 9: PAL.rock.map(pack), 10: PAL.snow.map(pack),
};
const P_SANDWET = pack(PAL.sandWet), P_SAND = pack(PAL.sand), P_SANDL = pack(PAL.sandLight);
const P_FOAM = pack(PAL.foam), P_FOAM2 = pack(PAL.foam2), P_SPARK = pack(PAL.sparkle);
const P_FLOWER = [pack('#fff3a8'), pack('#ffb3c7'), pack('#ffffff')];

// 3x5 digits for chart soundings
const DIGITS = [
  '111101101101111', '010110010010111', '111001111100111', '111001011001111', '101101111001001',
  '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111',
];

const chunks = new Map();

function chunkKey(kx, ky) { return kx + ',' + ky; }

function getChunk(kx, ky) {
  const key = chunkKey(kx, ky);
  let c = chunks.get(key);
  if (!c) { c = genChunk(kx, ky); chunks.set(key, c); }
  c.used = FRAME;
  return c;
}

function genChunk(kx, ky) {
  const x0 = kx * CS, y0 = ky * CS, N = CS + 2;
  const list = islandsNear(x0 - 1, y0 - 1, x0 + CS + 1, y0 + CS + 1);
  const Hf = new Float32Array(N * N), CDf = new Float32Array(N * N);
  const B = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const wx = x0 - 1 + i, wy = y0 - 1 + j, k = j * N + i;
    const h = fieldAt(wx, wy, list);
    Hf[k] = h; CDf[k] = F_cd;
    B[k] = classify(h, F_cd, wx, wy);
  }

  const base = new Uint32Array(CS * CS);
  const cls = new Uint8Array(CS * CS);
  const animI = [], animCd = [], animS = [];
  for (let j = 0; j < CS; j++) for (let i = 0; i < CS; i++) {
    const k = (j + 1) * N + (i + 1), o = j * CS + i;
    const b = B[k], wx = x0 + i, wy = y0 + j;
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
      col = cd < 1.2 ? P_SANDWET : (hash01(wx, wy, 5) < 0.07 ? P_SANDL : P_SAND);
    } else {
      const ramp = RAMPS[b];
      const gx = Hf[k + 1] - Hf[k - 1], gy = Hf[k + N] - Hf[k - N];
      const sh = (gx + gy) * 16 + (bayer(wx, wy) - 0.5) * 0.9;
      let lvl = sh > 0.42 ? 2 : sh < -0.42 ? 0 : 1;
      if (b === 7) {
        const hh = hash01(wx, wy, 9);
        if (hh < 0.035) lvl = Math.min(2, lvl + 1);
        else if (hh < 0.07) lvl = Math.max(0, lvl - 1);
        col = ramp[lvl];
        if (hh > 0.996) col = P_FLOWER[(hh * 1000 | 0) % 3];
      } else {
        col = ramp[lvl];
        // topographic contour lines on the high ground
        const c0 = Math.floor(Hf[k] / 0.09);
        if (c0 !== Math.floor(Hf[k + 1] / 0.09) || c0 !== Math.floor(Hf[k + N] / 0.09)) col = ramp[0];
      }
    }
    base[o] = col;
  }

  stampChart(base, cls, x0, y0);

  const animated = animI.length > 0;
  const frames = [];
  const nfr = animated ? NF : 1;
  for (let f = 0; f < nfr; f++) {
    const buf = animated ? base.slice() : base;
    if (animated) {
      const ph = f / NF;
      const ring1 = 6.6 * (1 - ph);
      const ring2 = 6.6 * (1 - ((ph + 0.5) % 1));
      for (let a = 0; a < animI.length; a++) {
        const o = animI[a], cdw = animCd[a];
        const wx = x0 + (o % CS), wy = y0 + ((o / CS) | 0);
        let c = 0;
        if (cdw < 7.2) {
          const gap = hash01(wx >> 2, wy >> 2, 17) < 0.22;
          if (!gap && Math.abs(cdw - ring1) < 0.5) c = ring1 < 2.6 ? P_FOAM : P_FOAM2;
          else if (!gap && ring2 > 2 && Math.abs(cdw - ring2) < 0.42 && hash01(wx >> 1, wy >> 1, 18) < 0.6) c = P_FOAM2;
          if (cdw < 1.3 && ring1 < 1.8) c = P_FOAM;
        }
        if (!c && (animS[a] === 3 || animS[a] === 4)) {
          const hs = hash01(wx, wy, 21);
          if (hs < 0.022 && ((hash01(wx, wy, 22) * NF) | 0) === f) c = P_SPARK;
        }
        if (c) buf[o] = c;
      }
    }
    const cv = makeCanvas(CS, CS);
    const g = cv.getContext('2d');
    g.putImageData(new ImageData(new Uint8ClampedArray(buf.buffer.slice(0)), CS, CS), 0, 0);
    frames.push(cv);
  }
  return { kx, ky, frames, cls, animated, used: 0 };
}

// Nautical chart decorations baked into deep water: grid crosses, soundings.
function stampChart(base, cls, x0, y0) {
  const plot = (wx, wy) => {
    const i = wx - x0, j = wy - y0;
    if (i < 0 || j < 0 || i >= CS || j >= CS) return;
    const o = j * CS + i, b = cls[o];
    if (b <= 2) base[o] = GLYPHP[b];
  };
  const G = 64;
  for (let gx = Math.floor((x0 - 3) / G) * G; gx < x0 + CS + 3; gx += G) {
    for (let gy = Math.floor((y0 - 3) / G) * G; gy < y0 + CS + 3; gy += G) {
      if (hash01(gx / G, gy / G, 31) > 0.75) continue;
      plot(gx, gy);
      plot(gx - 1, gy); plot(gx + 1, gy); plot(gx, gy - 1); plot(gx, gy + 1);
      plot(gx - 2, gy); plot(gx + 2, gy); plot(gx, gy - 2); plot(gx, gy + 2);
    }
  }
  const S = 44;
  for (let sx = Math.floor((x0 - 12) / S); sx <= Math.floor((x0 + CS + 2) / S); sx++) {
    for (let sy = Math.floor((y0 - 8) / S); sy <= Math.floor((y0 + CS + 2) / S); sy++) {
      if (hash01(sx, sy, 41) > 0.16) continue;
      const px = sx * S + 6 + ((hash01(sx, sy, 42) * 28) | 0);
      const py = sy * S + 6 + ((hash01(sx, sy, 43) * 28) | 0);
      if (px + 8 < x0 || px > x0 + CS || py + 6 < y0 || py > y0 + CS) continue;
      const h = fieldPoint(px + 3, py + 2);
      if (h > -0.5) continue;
      const num = Math.min(99, Math.max(3, Math.round(-h * 26 + hash01(sx, sy, 44) * 4)));
      const str = String(num);
      for (let d = 0; d < str.length; d++) {
        const pat = DIGITS[+str[d]];
        for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) {
          if (pat[r * 3 + c] === '1') plot(px + d * 4 + c, py + r);
        }
      }
    }
  }
}

// Terrain class at a world pixel (uses cached chunks when available).
function terrainAt(x, y) {
  x = Math.floor(x); y = Math.floor(y);
  const kx = Math.floor(x / CS), ky = Math.floor(y / CS);
  const c = chunks.get(chunkKey(kx, ky));
  if (c) return c.cls[(y - ky * CS) * CS + (x - kx * CS)];
  const h = fieldPoint(x, y);
  return classify(h, F_cd, x, y);
}

function evictCaches(camx, camy) {
  if (chunks.size > 110) {
    const arr = [...chunks.values()].sort((a, b) => a.used - b.used);
    for (let i = 0; i < arr.length - 80; i++) chunks.delete(chunkKey(arr[i].kx, arr[i].ky));
  }
  if (cellCache.size > 260) {
    const ccx = camx / CELL, ccy = camy / CELL;
    for (const [k, c] of cellCache) {
      if (Math.abs(c.cx - ccx) > 6 || Math.abs(c.cy - ccy) > 6) cellCache.delete(k);
    }
  }
}
