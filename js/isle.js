'use strict';
// ---------------------------------------------------------------------------
// The floating island (form 6). At full size the sky ship tears a hillside out
// of the ground and flies off on it: a chunk of land with a rocky underside, a
// lake spilling over its rim in waterfalls, and a surface that rebuilds what
// it eats (towns, city towers, mountain peaks), which is its progress cue.
//
// It flies above everything and eats on three scales:
//   - the trench: lowland under the hull (countryside, suburbs, midtown,
//     industry, beaches) is gouged out as it passes
//   - whole cities: touch a town or metro that fits and all of it goes at
//     once, skyline included, leaving a city-shaped crater
//   - whole massifs: mountain ranges are split into massifs (warped ~3.6 km
//     cells); touch one that fits and its hills, crags and snow all go
// Whole cities and massifs go once they're up to WHOLE_SLACK times its length;
// bigger ones (downtowns, crags) are walls, which only happens early on.
// Everything eaten is a "cut", painted into the terrain chunks (and patched
// into cached ones), so the scars stay visible from far away. A cut joined to
// the sea floods: the water runs in along the trench, cut by cut, so the
// island can knife channels through the land and turn craters into bays.
// ---------------------------------------------------------------------------

// ---- the sprite -------------------------------------------------------------------------
// Hull units (baseLen 60): u along the heading, v across. Seen from above at
// the game's slant, so the underside is a tall inverted crag: rock from its
// tip (z = 0) up to ISLE_ZB, then soil, then the grass top.
const ISLE_ZB = 56, ISLE_ZS = 57.8, ISLE_ZT = 58.6;
const ISLE_LIM = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const th = (i / 256) * Math.PI * 2 - Math.PI;
  ISLE_LIM[i] = 1 + 0.07 * Math.sin(3 * th + 1.3) + 0.05 * Math.sin(5 * th + 0.4) + 0.035 * Math.sin(9 * th + 2.1);
}
const limAt = th => ISLE_LIM[(((th + Math.PI) / (Math.PI * 2)) * 256 | 0) & 255];
// normalised distance from the middle: < 1 inside the rim (cu shifts the centre back)
function isleRho(u, v, cu = 0) {
  const x = (u - cu) / 30, y = v / 21.5;
  return Math.hypot(x, y) / limAt(Math.atan2(y, x));
}
function isleRimPoint(th, k = 0.97) {
  const l = limAt(th) * k;
  return [Math.cos(th) * 30 * l, Math.sin(th) * 21.5 * l];
}

const ISLE_LAKE = { u: -4, v: 5, ru: 6, rv: 4 };
const ISLE_FALLS = [2.05, -2.3, 0.35].map(th => isleRimPoint(th));
// where eaten things rebuild on the surface, in the order they appear
const TOWN_PLOTS = [[9, -6], [15, 7], [-15, -9], [3, 12], [-21, 4], [21, -3], [-7, -14], [-12, 13], [23, 9], [-25, -4]];
const TOWER_PLOTS = [[6, -1], [-10, -3], [16, -10], [-2, -9], [12, 13], [-19, -12]];
const PEAK_PLOTS = [[-13, -1, 8, 5.5], [4, -13, 6.5, 4.5], [-21, 10, 5.5, 4], [13, 2, 8.5, 5.5], [-3, 15, 5, 3.8], [21, 13, 5, 3.6], [-27, -1, 4.5, 3.5], [25, -9, 5, 3.6]];
const ISLE_FED = { towns: 0, metros: 0, peaks: 0 };

let _plots = null;
function islePlots() {
  if (!_plots) _plots = {
    towns: TOWN_PLOTS.slice(0, ISLE_FED.towns),
    towers: TOWER_PLOTS.slice(0, ISLE_FED.metros),
    peaks: PEAK_PLOTS.slice(0, ISLE_FED.peaks),
  };
  return _plots;
}
function refreshIsleSprite() { _plots = null; if (BOAT_DEFS.isle) BOAT_DEFS.isle.cache.clear(); }
// Count something eaten; redraw the island only if it adds something to its top.
function feedIsle(kind) {
  ISLE_FED[kind]++;
  const room = { towns: TOWN_PLOTS, metros: TOWER_PLOTS, peaks: PEAK_PLOTS }[kind].length;
  if (ISLE_FED[kind] <= room) refreshIsleSprite();
}

// The underside, as stacked slabs of rock (each a ledge of strata), narrowing
// to a spike, with two smaller spikes hanging beside it: [u, v, tip z, size].
const ISLE_SLABS = 12;
const ISLE_SPIKES = [[13, -7, 20, 0.36], [-16, 8, 27, 0.3]];
function isleSlabs() {
  const RK = SS('#8a7f74'), RK2 = SS('#756a63'), MOSS = SS('#4b8c4a');
  const NB = 256, bucket = th => (((th + Math.PI) / (Math.PI * 2)) * NB | 0) & (NB - 1);
  const CREV = new Uint8Array(NB);
  for (let q = 0; q < NB; q++) CREV[q] = hash01(((q / NB * Math.PI * 2 - Math.PI) * 14) | 0, 0, 9302) < 0.22 ? 1 : 0;
  const out = [];
  for (let i = 0; i < ISLE_SLABS; i++) {
    const z0 = ISLE_ZB * i / ISLE_SLABS, z1 = ISLE_ZB * (i + 1) / ISLE_SLABS, t = (i + 1) / ISLE_SLABS;
    const k = Math.pow(t, 1.45), cu = -5 * (1 - t), S = i & 1 ? RK2 : RK;
    // this slab's craggy rim, by angle
    const RIM = new Float32Array(NB);
    for (let q = 0; q < NB; q++) {
      const th = q / NB * Math.PI * 2 - Math.PI;
      RIM[q] = ISLE_LIM[q] * k * (1 + 0.11 * Math.sin(th * 7 + i * 1.9) + (hash01((th * 10) | 0, i, 9301) - 0.5) * 0.16);
    }
    const spikes = ISLE_SPIKES.filter(sp => z1 > sp[2]).map(([su, sv, sz, ss]) => [su, sv, 30 * ss * Math.pow((z1 - sz) / (ISLE_ZB - sz), 1.2)]);
    const reach = Math.max(36 * k, ...spikes.map(([su, sv, sr]) => Math.hypot(su, sv) + sr)) + 3, rmax = k * 1.3 + 0.03;
    out.push({ z0, z1, rz: () => reach, fn(u, v, ca, sa, top) {
      const x = (u - cu) / 30, y = v / 21.5, r = Math.hypot(x, y);
      let q = -1;
      if (r < rmax) { const b = bucket(Math.atan2(y, x)); if (r < RIM[b]) q = b; }
      if (q < 0) for (const [su, sv, sr] of spikes) if ((u - su) ** 2 + (v - sv) ** 2 < sr * sr) { q = bucket(Math.atan2(v - sv, u - su)); break; }
      if (q < 0) return 0;
      let l = -(u * ca - v * sa) / (30 * k + 2);
      if (CREV[q]) l -= 0.5; // dark crevices running down
      if (i < 3) l -= 0.35;
      if (top) return hash01(Math.floor(u * 1.2), Math.floor(v * 1.2), 9309 + i) < 0.18 ? MOSS.d1 : l > -0.3 ? S.l2 : S.l1; // the ledge
      return l > 0.45 ? S.l1 : l > -0.1 ? S.base : l > -0.55 ? S.d1 : S.d2;
    } });
  }
  return out;
}

// What it has eaten, rebuilt on its top: little sprites stamped onto the
// island after it is rasterised (they look the same from any heading).
const _isleBits = new Map();
function isleBit(kind, a, b, R) {
  const key = kind + a + ',' + b + ':' + R;
  let s = _isleBits.get(key);
  if (s) return s;
  const RK = SS('#8a7f74'), SNOW = SS('#e6edf8'), GLASS = SS('#5f8fd0'), ROOF = SS('#e2574c'), ROOF2 = SS('#ee7d47'), WALL = SS('#f7f0e2');
  const lit4 = (S, l) => l > 0.45 ? S.l1 : l > -0.1 ? S.base : l > -0.55 ? S.d1 : S.d2;
  // a solid of revolution / boxes, in screen-aligned units: x right, y toward the viewer, z up
  const span = kind === 'peak' ? b * 1.25 : kind === 'towers' ? 2.6 : 3.6, top = kind === 'peak' ? a : kind === 'towers' ? 7.5 : 1.2;
  const W = Math.ceil(2 * span * R) + 3, H = Math.ceil((2 * span + top) * R) + 3, ox = W / 2, oy = H - span * R - 1.5;
  const c = new Uint32Array(W * H);
  const steps = Math.max(1, Math.round(top * R)), iR = 1 / R;
  for (let st = 0; st < steps; st++) {
    const z = st * iR, last = st === steps - 1;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = (i + 0.5 - ox) * iR, y = (j + 0.5 - oy) * iR; // ground position; drawn z higher
      let col = 0;
      if (kind === 'peak') {
        const rad = b * Math.pow(1 - z / a, 0.85) * (1 + 0.16 * Math.sin(Math.atan2(y, x) * 5 + a));
        if (x * x + y * y < rad * rad) {
          const l = -x / (b + 0.5);
          col = z > a * 0.58 ? (last ? SNOW.l1 : lit4(SNOW, l + 0.3)) : (last ? RK.l1 : lit4(RK, l));
        }
      } else if (kind === 'towers') {
        for (const [du, dv, th] of [[0, 0, 7.5], [1.8, 1.2, 5], [-1.5, 1.6, 4]]) {
          if (z > th || Math.abs(x - du) > 0.8 || Math.abs(y - dv) > 0.8) continue;
          col = st === Math.round(th * R) - 1 || last ? GLASS.l2 : x - du < 0 ? GLASS.l1 : (Math.floor(z * 2) & 1 ? GLASS.d1 : GLASS.base);
        }
      } else { // a cluster of houses
        const cu = Math.floor(x * 0.8 + 9), cv = Math.floor(y * 0.8 + 9), h = hash01(cu, cv, 9308 + a);
        if (x * x + y * y < 10 && h > 0.45 && x * 0.8 + 9 - cu > 0.25 && y * 0.8 + 9 - cv > 0.25) col = last ? (h > 0.75 ? ROOF2.base : ROOF.base) : WALL.base;
      }
      const yy = Math.floor(j - z * R);
      if (col && yy >= 0) c[yy * W + i] = col;
    }
  }
  s = { c, W, H, ox, oy };
  if (_isleBits.size > 200) _isleBits.delete(_isleBits.keys().next().value);
  _isleBits.set(key, s);
  return s;
}

function stampIsleBits(c, W, H, cx, cy, R, ca, sa) {
  const P = islePlots(), list = [];
  P.towns.forEach(([u, v], k) => list.push(['town', k, 0, u, v]));
  for (const [u, v] of P.towers) list.push(['towers', 0, 0, u, v]);
  for (const [u, v, ph, pr] of P.peaks) list.push(['peak', ph, pr, u, v]);
  const placed = list.map(([kind, a, b, u, v]) => [kind, a, b, cx + (u * ca - v * sa) * R, cy + (u * sa + v * ca - ISLE_ZT) * R]);
  placed.sort((p, q) => p[4] - q[4]); // back to front
  for (const [kind, a, b, x, y] of placed) {
    const s = isleBit(kind, a, b, R), dx = Math.round(x - s.ox), dy = Math.round(y - s.oy);
    for (let j = 0; j < s.H; j++) {
      const yy = dy + j;
      if (yy < 0 || yy >= H) continue;
      for (let i = 0; i < s.W; i++) {
        const v = s.c[j * s.W + i], xx = dx + i;
        if (v && xx >= 0 && xx < W) c[yy * W + xx] = v;
      }
    }
  }
}

(function () {
  const SOIL = SS('#7a5236'), ROOT = pk('#4e3424');
  const GR = SS('#66b552'), FOR = SS('#3f8743'), WAT = SS('#3ea7d8'), SAND = pk('#f1d79e');
  const FALL = pk('#e8fbff'), FALL2 = pk('#a6ecf6'), ROAD = pk(PAL.road);
  const lit4 = (S, l) => l > 0.45 ? S.l1 : l > -0.1 ? S.base : l > -0.55 ? S.d1 : S.d2;
  // screen-left is lit: how far left of the middle this point shows on screen
  const litAt = (u, v, ca, sa, k) => -(u * ca - v * sa) / (30 * k + 2);
  const inTown = (u, v, P) => P.towns.find(([pu, pv]) => (u - pu) ** 2 + (v - pv) ** 2 < 11);
  defBoat('isle', {
    rad: 35, zmax: ISLE_ZT + 10, noShadow: true,
    foot: (u, v) => isleRho(u, v) < 1,
    layers: [
      // the underside: an inverted crag in stacked strata (see ISLE_SLABS below)
      ...isleSlabs(),
      // soil, roots poking out
      { z0: ISLE_ZB, z1: ISLE_ZS, fn(u, v, ca, sa, top) {
        if (isleRho(u, v) > 1) return 0;
        if (hash01(Math.floor(u * 1.3), Math.floor(v * 1.3), 9303) < 0.12) return ROOT;
        return lit4(SOIL, litAt(u, v, ca, sa, 1));
      } },
      // the grass top: lake, streams to the falls, woods, meadow, rebuilt towns
      { z0: ISLE_ZS, z1: ISLE_ZT, fn(u, v, ca, sa, top, R) {
        const rho = isleRho(u, v);
        if (rho > 1) return 0;
        if (!top) return GR.d2;
        const P = islePlots(), L = ISLE_LAKE;
        const lk = ((u - L.u) / L.ru) ** 2 + ((v - L.v) / L.rv) ** 2;
        if (lk < 1) return lk > 0.6 ? WAT.l2 : lk < 0.25 && hash01(Math.floor(u), Math.floor(v), 9304) < 0.2 ? WAT.l1 : WAT.base;
        if (lk < 1.35) return SAND;
        for (const [fu, fv] of ISLE_FALLS) if (segDist2(u, v, L.u, L.v, fu, fv) < 0.7) return WAT.l1;
        if (inTown(u, v, P)) return (Math.floor(u * 1.4) + Math.floor(v * 1.4)) & 1 ? ROAD : GR.d1;
        if (rho > 0.95) return GR.l2; // the rim catches the light
        if (vnoise(u / 7, v / 7, 9305) > 0.57) {
          const h = hash01(Math.floor(u * 1.1), Math.floor(v * 1.1), 9306);
          return h < 0.3 ? FOR.d1 : h > 0.85 ? FOR.l1 : FOR.base;
        }
        const n = hash01(Math.floor(u * 1.5), Math.floor(v * 1.5), 9307);
        return n < 0.08 ? GR.d1 : n > 0.93 ? GR.l1 : GR.base;
      } },
    ],
    post: stampIsleBits,
    // waterfalls pouring off the rim, on the side facing the viewer
    extra(set, R, ca, sa) {
      const e = 0.5 / R;
      for (const [fu, fv] of ISLE_FALLS) {
        if (fu * sa + fv * ca < 6) continue;
        const nu = fu / 30, nv = fv / 21.5, nl = Math.hypot(nu, nv), ou = nu / nl * 0.6, ov = nv / nl * 0.6; // a little outside the rim
        for (let z = ISLE_FALL_END; z <= ISLE_ZT; z += e) {
          if (z < ISLE_FALL_END + 5 && (Math.floor(z * R) & 1)) continue; // breaking up into spray
          set(fu + ou, fv + ov, z, (Math.floor(z * 0.7) & 1) ? FALL : FALL2);
          if (R > 0.6 && z > ISLE_FALL_END + 5) set(fu + ou - sa * 0.9, fv + ov - ca * 0.9, z, FALL2);
        }
      }
    },
  });
})();
const ISLE_FALL_END = 24; // the falls turn to spray on the way down

// The shadow on the ground: just the island's outline (cached per scale and heading).
const _isleSh = new Map();
function isleShadow(Rs, k) {
  const key = Rs + ':' + k;
  let s = _isleSh.get(key);
  if (s) return s;
  const a = (k / BOAT_DIRS) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), r = Math.ceil(36 * Rs) + 1, W = 2 * r;
  const c = new Uint32Array(W * W), col = pk('#0c1646');
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5 - r) / Rs, y = (j + 0.5 - r) / Rs;
    if (isleRho(x * ca + y * sa, -x * sa + y * ca) < 1) c[j * W + i] = col;
  }
  s = { cv: bufToCanvas(c, W, W), r };
  if (_isleSh.size > 40) _isleSh.delete(_isleSh.keys().next().value);
  _isleSh.set(key, s);
  return s;
}

// Live bits on top of the cached sprite: water sliding down the falls.
function drawIsleLife(cx, cy, Rs, ca, sa) {
  for (const [fu, fv] of ISLE_FALLS) {
    if (fu * sa + fv * ca < 6) continue;
    const nu = fu / 30, nv = fv / 21.5, nl = Math.hypot(nu, nv), u = fu + nu / nl * 0.6, v = fv + nv / nl * 0.6;
    const x = cx + Math.floor((u * ca - v * sa) * Rs), y0 = cy + Math.floor((u * sa + v * ca) * Rs);
    G.fillStyle = '#ffffff';
    for (let k = 0; k < 3; k++) {
      const z = ISLE_ZT - ((T * 12 + k * 8.3 + fu) % (ISLE_ZT - ISLE_FALL_END));
      G.fillRect(x, y0 - Math.round(z * Rs), 1, Math.max(1, Math.round(Rs * 1.5)));
    }
    G.fillStyle = 'rgba(232,251,255,0.55)';
    for (let k = 0; k < 4; k++) {
      const a = T * 2 + k * 1.7 + fv;
      G.fillRect(x + Math.round(Math.cos(a) * Rs * 2.5), y0 - Math.round((ISLE_FALL_END - 1 + Math.sin(a * 1.3)) * Rs), 1, 1);
    }
  }
}

// ---- cuts ---------------------------------------------------------------------------------
// Everything torn out of the land: trench segments ('sw': a capsule from a to
// b, radius r), whole cities ('city') and whole massifs ('mtn'), indexed on a
// coarse grid. A cut only marks the land; water stays water.
const CUTS = [];
const CUT_G = 8192;
const cutGrid = new Map();
let cutStamp = 0;
const cutCellKey = (gx, gy) => (gx + 32768) * 65536 + (gy + 32768);

function indexCut(c) {
  if (!c.cells) c.cells = new Set();
  for (let gy = Math.floor(c.y0 / CUT_G); gy <= Math.floor(c.y1 / CUT_G); gy++)
    for (let gx = Math.floor(c.x0 / CUT_G); gx <= Math.floor(c.x1 / CUT_G); gx++) {
      const k = cutCellKey(gx, gy);
      if (c.cells.has(k)) continue;
      c.cells.add(k);
      let l = cutGrid.get(k);
      if (!l) cutGrid.set(k, l = []);
      l.push(c);
    }
}

function cutsIn(x0, y0, x1, y1) {
  const out = [], st = ++cutStamp;
  for (let gy = Math.floor(y0 / CUT_G); gy <= Math.floor(y1 / CUT_G); gy++)
    for (let gx = Math.floor(x0 / CUT_G); gx <= Math.floor(x1 / CUT_G); gx++) {
      const l = cutGrid.get(cutCellKey(gx, gy));
      if (l) for (const c of l) {
        if (c.st === st || c.x1 < x0 || c.x0 > x1 || c.y1 < y0 || c.y0 > y1) continue;
        c.st = st;
        out.push(c);
      }
    }
  return out;
}

function swathBox(c) {
  const m = c.r * 1.15;
  c.x0 = Math.min(c.ax, c.bx) - m; c.x1 = Math.max(c.ax, c.bx) + m;
  c.y0 = Math.min(c.ay, c.by) - m; c.y1 = Math.max(c.ay, c.by) + m;
  return c;
}
function makeSwath(ax, ay, bx, by, r) { return swathBox({ kind: 'sw', ax, ay, bx, by, r, nl: r * 0.35 }); }

function addCut(c) {
  CUTS.push(c);
  indexCut(c);
  patchCut(c); // dug out first; if it reaches the sea, the water floods in a moment later
  globeCut(c);
  if (!c.wet && !c.fq && (cutTouchesSea(c) || touchesWet(c))) wetten(c);
}

// ---- flooding ------------------------------------------------------------------------------
const FLOOD_HOP = 0.09; // seconds for the water to run on into the next cut
const floodQ = [];

// A few points on a cut, to test what it touches: a trench's ends, middle and
// sides; a city's rim and middle, a massif's crags (kept when eaten).
function cutProbe(c) {
  if (c.kind !== 'sw') return c.probe || [];
  const dx = c.bx - c.ax, dy = c.by - c.ay, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, out = [];
  for (const t of [0, 0.5, 1]) for (const o of [-0.92, 0, 0.92]) out.push([c.ax + dx * t - uy * o * c.r, c.ay + dy * t + ux * o * c.r]);
  out.push([c.ax - ux * c.r * 0.92, c.ay - uy * c.r * 0.92], [c.bx + ux * c.r * 0.92, c.by + uy * c.r * 0.92]);
  return out;
}
// Does cut c take the land at (x, y)? (ignoring the torn edge)
function cutCovers(c, x, y) {
  if (c.kind === 'sw') return segDist2(x, y, c.ax, c.ay, c.bx, c.by) < c.r * c.r;
  if (c.kind === 'city') return cityOwnDensity(c, x, y) >= CITY_FOOT;
  const [mi, mj] = massifCellOf(x, y);
  return mi === c.mi && mj === c.mj;
}
function cutsTouch(a, b) {
  if (a.kind === 'sw' && b.kind === 'sw') {
    const [px, py, qx, qy] = closestSegSeg(a.ax, a.ay, a.bx, a.by, b.ax, b.ay, b.bx, b.by);
    return Math.hypot(px - qx, py - qy) < (a.r + b.r) * 0.95;
  }
  for (const [x, y] of cutProbe(b)) if (cutCovers(a, x, y)) return true;
  for (const [x, y] of cutProbe(a)) if (cutCovers(b, x, y)) return true;
  return false;
}
function cutTouchesSea(c) {
  for (const [x, y] of cutProbe(c)) if (landH(x, y) <= 0) return true;
  return false;
}
function touchesWet(c) {
  for (const d of cutsIn(c.x0, c.y0, c.x1, c.y1)) if (d !== c && (d.wet || d.fq) && cutsTouch(c, d)) return true;
  return false;
}
function wetten(c, delay = FLOOD_HOP) {
  if (c.wet || c.fq) return;
  c.fq = true;
  floodQ.push({ c, t: delay });
}
// The water arrives: repaint the cut as water and run on into dry cuts it touches.
function flood(c) {
  c.fq = false; c.wet = true;
  patchCut(c);
  globeCut(c);
  for (const d of cutsIn(c.x0, c.y0, c.x1, c.y1)) if (d !== c && !d.wet && !d.fq && cutsTouch(c, d)) wetten(d);
}
function updateFloods(dt) {
  for (let i = floodQ.length - 1; i >= 0; i--) {
    const f = floodQ[i];
    if ((f.t -= dt) > 0) continue;
    floodQ.splice(i, 1);
    flood(f.c);
  }
}

// A city's own density at a point (as in cityDensity, but for this city alone).
function cityOwnDensity(c, x, y) {
  const wx = x + (fbm(x / 2600, y / 2600, 7411, 2) - 0.5) * 2600;
  const wy = y + (fbm(x / 2600 + 17, y / 2600 - 9, 7412, 2) - 0.5) * 2600;
  const t = 1 - Math.hypot(wx - c.x, wy - c.y) / c.r;
  return t > 0 ? c.peak * Math.pow(t, c.pw) : 0;
}
const CITY_FOOT = 0.1;   // density at the edge of a city's footprint
const CITY_TOUCH = 0.16; // density where its built-up area starts
function cityFit(c) { return 2 * c.r * (1 - Math.pow(CITY_FOOT / c.peak, 1 / c.pw)); }

// How deep a cut goes at a world point, 0 (not cut) to 5. cl is the terrain
// class there, z its zone (far chunks only; 0 when unknown).
function cutShade(c, wx, wy, cl, z) {
  if (c.kind === 'sw') {
    if (cl < 6 || cl > 7 || z === Z_DOWN) return 0; // lowland only; downtowns too big to eat stay
    const r = c.r, d2 = segDist2(wx, wy, c.ax, c.ay, c.bx, c.by);
    if (d2 > r * r * 1.3) return 0;
    const d = Math.sqrt(d2) + (vnoise(wx / c.nl, wy / c.nl, 7651) - 0.5) * r * 0.28; // torn edges
    const q = 1 - d / r;
    return q <= 0 ? 0 : q < 0.1 ? 1 : q < 0.28 ? 2 : q < 0.5 ? 3 : q < 0.75 ? 4 : 5;
  }
  if (c.kind === 'city') {
    if (cl < 6 || cl > 8) return 0;
    if (Math.abs(wx - c.x) > c.r + 1300 || Math.abs(wy - c.y) > c.r + 1300) return 0;
    const d = cityOwnDensity(c, wx, wy);
    return d < CITY_FOOT ? 0 : d < 0.14 ? 1 : d < 0.25 ? 2 : d < 0.42 ? 3 : d < 0.65 ? 4 : 5;
  }
  // a massif: its hills, crags and snowfields, deepest where the peaks were
  if (cl < 8 || cl > 10) return 0;
  const [mi, mj] = massifCellOf(wx, wy);
  if (mi !== c.mi || mj !== c.mj) return 0;
  return cl === 8 ? 2 : cl === 9 ? 4 : 5;
}

// Bare earth: a light torn rim down to the dark floor of the pit.
const CUT_COLS = ['#c9a77a', '#c9a77a', '#a8825a', '#8f6a47', '#77563a', '#5f4430'];
const CUT_PK = CUT_COLS.map(c => pk(c));
function cutColour(s, ax, ay) {
  const h = hash01(ax, ay, 7660);
  if (h < 0.12 && s > 1) s--;
  else if (h > 0.9 && s < 5) s++;
  return CUT_PK[s];
}

// Flooded: the torn rim becomes surf, then water deepening toward the middle.
const CUT_WATER = [PAL.water[5], PAL.water[5], PAL.water[4], PAL.water[3], PAL.water[2], PAL.water[1]].map(c => pk(c));
const CUT_FOAM = pk(PAL.foam2);
function cutPixel(s, wet, ax, ay) {
  if (!wet) return cutColour(s, ax, ay);
  if (s === 1) return hash01(ax, ay, 7661) < 0.5 ? CUT_FOAM : CUT_WATER[1];
  return CUT_WATER[s];
}

// Shade the pixels of chunk (R, ax0, ay0) that cut c covers, keeping the
// deepest per pixel in sh (and in wt whether any cut there has flooded).
// With P, changed pixels go into P.buf and the dirty box grows.
function shadeInto(c, R, ax0, ay0, cls, zmap, sh, wt, P) {
  const i0 = Math.max(0, Math.floor(c.x0 * R) - ax0), i1 = Math.min(CS, Math.ceil(c.x1 * R) - ax0);
  const j0 = Math.max(0, Math.floor(c.y0 * R) - ay0), j1 = Math.min(CS, Math.ceil(c.y1 * R) - ay0);
  if (i1 <= i0 || j1 <= j0) return;
  const inv = 1 / R;
  for (let j = j0; j < j1; j++) {
    const ay = ay0 + j, wy = (ay + 0.5) * inv;
    for (let i = i0; i < i1; i++) {
      const o = j * CS + i, cl = cls[o];
      if (cl < 6 || cl > 10) continue;
      const s = cutShade(c, (ax0 + i + 0.5) * inv, wy, cl, zmap ? zmap[o] : 0);
      if (!s || (s <= sh[o] && (!c.wet || wt[o]))) continue;
      if (s > sh[o]) sh[o] = s;
      if (c.wet) wt[o] = 1;
      if (P) {
        P.buf[o] = cutPixel(sh[o], wt[o], ax0 + i, ay);
        if (i < P.i0) P.i0 = i; if (i > P.i1) P.i1 = i;
        if (j < P.j0) P.j0 = j; if (j > P.j1) P.j1 = j;
      }
    }
  }
}

// Called by genChunk: paint every cut touching the chunk into its base pixels.
function cutChunk(R, ax0, ay0, cls, zmap, base) {
  if (!CUTS.length) return null;
  const inv = 1 / R, list = cutsIn(ax0 * inv, ay0 * inv, (ax0 + CS) * inv, (ay0 + CS) * inv);
  if (!list.length) return null;
  const sh = new Uint8Array(CS * CS), wt = new Uint8Array(CS * CS);
  for (const c of list) shadeInto(c, R, ax0, ay0, cls, zmap, sh, wt, null);
  for (let o = 0; o < sh.length; o++) if (sh[o]) base[o] = cutPixel(sh[o], wt[o], ax0 + (o % CS), ay0 + ((o / CS) | 0));
  return { sh, wt };
}

// A new cut: paint it into every cached chunk it touches (all their animation frames).
const _pbuf = new Uint32Array(CS * CS);
function patchCut(c) {
  for (const ch of chunks.values()) {
    const R = ch.R, ax0 = ch.kx * CS, ay0 = ch.ky * CS;
    if ((ax0 + CS) / R < c.x0 || ax0 / R > c.x1 || (ay0 + CS) / R < c.y0 || ay0 / R > c.y1) continue;
    if (!ch.cut) { ch.cut = new Uint8Array(CS * CS); ch.wet = new Uint8Array(CS * CS); }
    const P = { buf: _pbuf, i0: CS, j0: CS, i1: -1, j1: -1 };
    shadeInto(c, R, ax0, ay0, ch.cls, ch.zmap, ch.cut, ch.wet, P);
    if (P.i1 < 0) continue;
    const w = P.i1 - P.i0 + 1, h = P.j1 - P.j0 + 1, sub = new Uint32Array(w * h);
    for (let j = 0; j < h; j++) {
      const row = (P.j0 + j) * CS + P.i0;
      sub.set(_pbuf.subarray(row, row + w), j * w);
      _pbuf.fill(0, row, row + w);
    }
    const cv = bufToCanvas(sub, w, h);
    for (const f of ch.frames) f.getContext('2d').drawImage(cv, P.i0, P.j0);
  }
}

// ---- massifs ----------------------------------------------------------------------------
// Mountain land (height >= 0.5: hills, crags and snow) split into warped cells.
// The cells are warped hard and at a fine scale, so where a range is torn the
// edge is ragged rather than a straight cell boundary.
const MASSIF_S = 3600, MASSIF_W = 1500, MASSIF_N = 13, MASSIF_H = 0.5;
const _massifs = new Map();

function massifCellOf(x, y) {
  const qx = x + (fbm(x / 2300, y / 2300, 7601, 2) - 0.5) * 2 * MASSIF_W;
  const qy = y + (fbm(x / 2300 + 9.1, y / 2300 - 3.7, 7602, 2) - 0.5) * 2 * MASSIF_W;
  return [Math.floor(qx / MASSIF_S), Math.floor(qy / MASSIF_S)];
}

// Continent land height at a point (-1 off the land), without islands.
function landH(x, y) {
  const b = contBase(x, y);
  if (b < CONT_REACH) return -1;
  const keep = CONT_FINEST;
  CONT_FINEST = 64;
  const s = contDist(x, y, b);
  CONT_FINEST = keep;
  return s > 0 ? contLand(x, y, s) : -1;
}

function massifInfo(mi, mj) {
  const id = 'mf' + mi + ',' + mj;
  let m = _massifs.get(id);
  if (m) return m;
  const S = MASSIF_S, W = MASSIF_W, step = (S + 2 * W) / MASSIF_N, x0 = mi * S - W, y0 = mj * S - W;
  const pts = [];
  for (let j = 0; j < MASSIF_N; j++) for (let i = 0; i < MASSIF_N; i++) {
    const x = x0 + (i + 0.5) * step, y = y0 + (j + 0.5) * step, [ci, cj] = massifCellOf(x, y);
    if (ci === mi && cj === mj && landH(x, y) >= MASSIF_H) pts.push(x, y);
  }
  const n = pts.length / 2;
  let cx = (mi + 0.5) * S, cy = (mj + 0.5) * S, rms = 0;
  if (n) {
    cx = 0; cy = 0;
    for (let k = 0; k < pts.length; k += 2) { cx += pts[k]; cy += pts[k + 1]; }
    cx /= n; cy /= n;
    for (let k = 0; k < pts.length; k += 2) rms += (pts[k] - cx) ** 2 + (pts[k + 1] - cy) ** 2;
    rms = Math.sqrt(rms / n);
  }
  const probe = [];
  for (let k = 0; k < pts.length; k += 2 * Math.max(1, Math.floor(n / 14))) probe.push([pts[k], pts[k + 1]]);
  m = {
    kind: 'mtn', id, mi, mj, n, x: cx, y: cy, fit: Math.max(500, rms * 3), mass: Math.max(1, n) * step * step * RHO.mtn, pts: probe,
    x0: x0 - step, y0: y0 - step, x1: x0 + S + 2 * W + step, y1: y0 + S + 2 * W + step,
  };
  if (_massifs.size > 20000) _massifs.clear();
  _massifs.set(id, m);
  return m;
}
function massifAt(x, y) { const [mi, mj] = massifCellOf(x, y); return massifInfo(mi, mj); }

// Whole cities and massifs can be swallowed when up to this many times the
// island's length (so only the first stretch of its growth meets walls).
const WHOLE_SLACK = 3.2;
function canEatWhole(kind, fit) { return EAT_STAGE[kind] <= boat.stage && fit <= boat.lenTarget * WHOLE_SLACK && smallFade(fit) > 0; }

// Walls for flyers (flySolidAt): crags of a massif nobody can eat yet, and
// downtowns of cities not eaten whole.
function massifWallAt(x, y) {
  const m = massifAt(x, y);
  if (GONE.has(m.id)) return false;
  return boat.stage < EAT_STAGE.massif || m.fit > boat.lenTarget * WHOLE_SLACK;
}
function cityEatenAt(x, y) {
  if (!CUTS.length) return false;
  for (const c of cutsIn(x, y, x, y)) if (c.kind === 'city' && cityOwnDensity(c, x, y) >= CITY_FOOT) return true;
  return false;
}

// ---- eating ------------------------------------------------------------------------------
// Mass per unit area (the trench by zone; whole cities and massifs by area),
// tuned so an island that keeps finding land fills up in about 6 minutes.
// (2026-12-01, after playtesting: a little more, and the pull reaches further once the planet
// curves (below), for a shorter stage: about 4 minutes)
const RHO = {
  zone: { [Z_NONE]: 0.006, [Z_MEADOW]: 0.0105, [Z_FOREST]: 0.016, [Z_FARM]: 0.0132, [Z_SUB]: 0.026, [Z_MID]: 0.037, [Z_IND]: 0.032, [Z_PARK]: 0.013, [Z_PLAZA]: 0.013 },
  city: 0.0195, mtn: 0.0158,
};

// Once the planet starts to curve away (planet.js), the island's pull grows: whole cities and
// massifs are torn in from further and further off (up to WARP_PULL times its reach), its
// trench widens, and dust streams in from all round.
const WARP_PULL = 2.5;
function isleWarpK() {
  if (boat.cls.def !== 'isle') return 0;
  const t = clamp((Math.log(boat.len) - Math.log(2500)) / (Math.log(18000) - Math.log(2500)), 0, 1);
  return smooth01(0.2, 0.95, t);
}

function isCutAt(x, y) {
  for (const c of cutsIn(x, y, x, y)) {
    if (c.kind === 'sw') { if (segDist2(x, y, c.ax, c.ay, c.bx, c.by) < c.r * c.r) return true; }
    else if (c.kind === 'city') { if (cityOwnDensity(c, x, y) >= CITY_FOOT) return true; }
    else { const [mi, mj] = massifCellOf(x, y); if (mi === c.mi && mj === c.mj) return true; }
  }
  return false;
}

// What a point of lowland is worth to the trench (0 if already eaten, not
// lowland, or a downtown it can't swallow).
function trenchDensity(x, y, h = landH(x, y)) {
  if (h <= 0 || h >= MASSIF_H || isCutAt(x, y)) return 0;
  const bi = Math.floor(x / CITY.SX), bj = Math.floor(y / CITY.SY), z = cellZone(bi, bj);
  if (z === Z_DOWN) return 0;
  const d = RHO.zone[z] ?? RHO.zone[Z_NONE];
  return EATEN.has(cellKey(bi, bj)) ? d * 0.3 : d;
}

const SW = { last: null, cut: null };
const ISLE_STATS = { trench: 0, city: 0, mtn: 0, storm: 0 }; // mass eaten by source (shown in the dev panel)

// The trench: each time the island has moved a little, the band it swept is
// sampled (for mass) and cut. A cut that carries straight on is extended.
function trenchStep() {
  const L = boat.cls.len, r = L * 0.4 * (1 + 0.3 * isleWarpK()), x = boat.x, y = boat.y;
  if (!SW.last) { SW.last = [x, y]; return; }
  const [lx, ly] = SW.last, d = Math.hypot(x - lx, y - ly);
  if (d < r * 0.25) return;
  SW.last = [x, y];
  if (d > L * 3) { SW.cut = null; return; } // a jump (dev keys): don't dig across the map
  const nx = (x - lx) / d, ny = (y - ly) / d;
  let mass = 0, land = 0;
  // the new ground is the crescent swept by the front of the cut: sample it
  // there (just past the old front, moved some way along)
  for (let k = 0; k < 6; k++) {
    const t = Math.random(), a = Math.atan2(ny, nx) + (Math.random() - 0.5) * Math.PI;
    const px = lx + Math.cos(a) * r * 1.001 + nx * d * t, py = ly + Math.sin(a) * r * 1.001 + ny * d * t, h = landH(px, py);
    if (h > 0) land++;
    const rho = trenchDensity(px, py, h);
    mass += rho;
    if (rho > 0 && Math.random() < 0.7) {
      const z = cellZone(Math.floor(px / CITY.SX), Math.floor(py / CITY.SY));
      addSuck(px, py, rpick(SUCK_COLS[z] || DUST_COLS), Math.random() < 0.3 ? 2 : 1, 0.6 + Math.random() * 0.5);
    }
  }
  // out over open sea there's nothing to dig (the next cut onto land starts from here)
  if (!land && landH(x, y) <= 0) { SW.cut = null; return; }
  mass *= (2 * r * d) / 6;
  ISLE_STATS.trench += mass;
  if (land && Math.random() < 0.25) addDust(x + nx * r * 0.6, y + ny * r * 0.6, r * 0.35);
  const c = SW.cut;
  if (c && c.bx === lx && c.by === ly && Math.abs(c.r - r) < c.r * 0.03) {
    const cl = Math.hypot(c.bx - c.ax, c.by - c.ay);
    // carry the cut straight on (but not too far, so water can be seen running along it)
    if (cl < r * 2.5 && (cl < 1e-6 || Math.abs((c.bx - c.ax) / cl * ny - (c.by - c.ay) / cl * nx) < 0.035)) {
      c.bx = x; c.by = y;
      swathBox(c);
      indexCut(c);
      const inc = makeSwath(lx, ly, x, y, c.r);
      inc.wet = c.wet;
      patchCut(inc); // only the new stretch needs painting
      globeCut(inc);
      if (!c.wet && !c.fq && (cutTouchesSea(inc) || touchesWet(inc))) wetten(c);
      if (mass > 0) grow(mass, 'flow');
      return;
    }
  }
  SW.cut = makeSwath(lx, ly, x, y, r);
  addCut(SW.cut);
  if (mass > 0) grow(mass, 'flow');
}

// Points around and under the hull that count as touching (pushed a little
// past the rim, plus an inner ring and the middle).
function touchPoints() {
  const C = boat.cls, ca = Math.cos(boat.a), sa = Math.sin(boat.a), pts = [];
  for (const k of [1.2, 0.6]) {
    for (const [u, v] of C.probes) {
      if (!u && !v) continue;
      pts.push([boat.x + (u * ca - v * sa) * k, boat.y + (u * sa + v * ca) * k]);
    }
  }
  pts.push([boat.x, boat.y]);
  for (const p of pts) p.push(landH(p[0], p[1]));
  return pts;
}

function captureLand(ax, ay, bx, by, reach, dt) {
  trenchStep();
  const pts = touchPoints(), wk = isleWarpK(), pull = reach * (1 + (WARP_PULL - 1) * wk);
  // the long reach shows: dust and debris streaming in off the land all round
  if (wk > 0) for (let i = 0, n = Math.round(dt * 160 * wk); i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = reach * (1 + Math.random() * (pull / reach - 1)), x = boat.x + Math.cos(a) * r, y = boat.y + Math.sin(a) * r, h = landH(x, y);
    if (h <= 0) continue;
    addSuck(x, y, rpick(h > MASSIF_H ? ['#9b938c', '#c0b7aa', '#e6edf8'] : SUCK_COLS[cellZone(Math.floor(x / CITY.SX), Math.floor(y / CITY.SY))] || DUST_COLS), Math.random() < 0.3 ? 2 : 1, 0.9 + Math.random() * 0.6);
  }
  // whole massifs: any the rim touches, or whose middle passes under the hull
  for (const [x, y, h] of pts) {
    if (h < MASSIF_H) continue;
    const m = massifAt(x, y);
    if (!GONE.has(m.id) && canEatWhole('massif', m.fit)) eatMassif(m);
  }
  if (pull > MASSIF_S * 0.4) {
    const S = MASSIF_S, W = MASSIF_W;
    for (let mj = Math.floor((Math.min(ay, by) - pull - W) / S); mj <= Math.floor((Math.max(ay, by) + pull + W) / S); mj++)
      for (let mi = Math.floor((Math.min(ax, bx) - pull - W) / S); mi <= Math.floor((Math.max(ax, bx) + pull + W) / S); mi++) {
        if (GONE.has('mf' + mi + ',' + mj) || !continentNear(mi * S, mj * S, (mi + 1) * S, (mj + 1) * S)) continue;
        const m = massifInfo(mi, mj);
        if (m.n && segDist2(m.x, m.y, ax, ay, bx, by) < pull * pull && canEatWhole('massif', m.fit)) eatMassif(m);
      }
  }
  // whole cities
  const pad = pull + 6500;
  const x0 = Math.min(ax, bx) - pad, x1 = Math.max(ax, bx) + pad, y0 = Math.min(ay, by) - pad, y1 = Math.max(ay, by) + pad;
  if (!continentNear(x0, y0, x1, y1)) return;
  const near = centresNear(x0, y0, x1, y1);
  for (const c of near) {
    if (GONE.has(c.id) || Math.sqrt(segDist2(c.x, c.y, ax, ay, bx, by)) > pull + c.r + 1300) continue;
    if (partOfMetro(c, near)) continue;
    if (segDist2(c.x, c.y, ax, ay, bx, by) > pull * pull && !pts.some(([x, y, h]) => h > 0 && cityOwnDensity(c, x, y) >= CITY_TOUCH)) continue;
    const fit = cityFit(c);
    if (canEatWhole('city', fit)) eatCity(c, fit, near);
  }
}

// A town standing inside a metro's built-up area is one of its neighbourhoods:
// it goes when the metro goes.
function partOfMetro(c, list) {
  if (c.peak === 1) return null;
  for (const m of list) if (m.peak === 1 && !GONE.has(m.id) && cityOwnDensity(m, c.x, c.y) >= CITY_TOUCH) return m;
  return null;
}

function cityCut(c) {
  const R = c.r + 1300;
  const cut = { kind: 'city', id: c.id, x: c.x, y: c.y, r: c.r, peak: c.peak, pw: c.pw, x0: c.x - R, y0: c.y - R, x1: c.x + R, y1: c.y + R };
  // probes: the middle, and the edge of the footprint along 16 rays
  cut.probe = [[c.x, c.y]];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    let last = null;
    for (let d = c.r * 0.2; d < R; d += c.r * 0.08) {
      const x = c.x + ca * d, y = c.y + sa * d;
      if (cityOwnDensity(cut, x, y) < CITY_FOOT) break;
      last = [x, y];
    }
    if (last) cut.probe.push(last);
  }
  return cut;
}

function eatCity(c, fit, near) {
  GONE.add(c.id);
  const metro = c.peak === 1, cut = cityCut(c);
  const spr = cutSnapshot(cut);
  addCut(cut);
  if (metro) for (const t of near) if (t !== c && !GONE.has(t.id) && partOfMetro(t, [c])) { GONE.add(t.id); addCut(cityCut(t)); }
  const mass = RHO.city * Math.PI * (fit / 2) ** 2 * 0.75;
  ISLE_STATS.city += mass;
  absorb(null, c.x, c.y, mass, spr);
  ate('city', c.x, c.y, { id: c.id, metro });
  // it goes up in pieces: roofs, walls, glass and earth
  const cols = [...SUCK_COLS[metro ? Z_MID : Z_SUB], ...(metro ? ['#5f8fd0', '#9fc1ec', '#d0ccd8'] : [])];
  for (let k = 0, tries = 0; k < 70 && tries < 400; tries++) {
    const x = c.x + (Math.random() * 2 - 1) * c.r, y = c.y + (Math.random() * 2 - 1) * c.r;
    if (cityOwnDensity(c, x, y) < CITY_TOUCH) continue;
    addSuck(x, y, rpick(cols), Math.random() < 0.35 ? 2 : 1, 0.7 + Math.random() * 0.6);
    if (k++ % 10 === 0) addDust(x, y, fit * 0.12);
  }
  sparkle(c.x, c.y, 30, fit * 0.5, fit);
  feedIsle(metro ? 'metros' : 'towns');
}

function eatMassif(m) {
  GONE.add(m.id);
  const cut = { kind: 'mtn', id: m.id, mi: m.mi, mj: m.mj, x: m.x, y: m.y, x0: m.x0, y0: m.y0, x1: m.x1, y1: m.y1, probe: m.pts };
  const spr = cutSnapshot(cut);
  addCut(cut);
  ISLE_STATS.mtn += m.mass;
  absorb(null, m.x, m.y, m.mass, spr);
  ate('massif', m.x, m.y, { id: m.id });
  const cols = ['#77706f', '#9b938c', '#c0b7aa', '#e6edf8', '#ffffff', '#4b8c4a'];
  for (let k = 0, tries = 0; k < 50 && tries < 300; tries++) {
    const x = m.x0 + Math.random() * (m.x1 - m.x0), y = m.y0 + Math.random() * (m.y1 - m.y0), [mi, mj] = massifCellOf(x, y);
    if (mi !== m.mi || mj !== m.mj || landH(x, y) < MASSIF_H) continue;
    addSuck(x, y, rpick(cols), Math.random() < 0.4 ? 2 : 1, 0.7 + Math.random() * 0.6);
    if (k++ % 8 === 0) addDust(x, y, m.fit * 0.15);
  }
  feedIsle('peaks');
}

// Cut a city or massif out of the last frame (only its own pixels), for the fly-in.
function cutSnapshot(c) {
  const V = lastView;
  if (!V || zoomTr) return null;
  const { ox, oy, R } = V;
  const sx0 = clamp(Math.floor(c.x0 * R - ox), 0, V.w), sy0 = clamp(Math.floor(c.y0 * R - oy), 0, V.h);
  const sx1 = clamp(Math.ceil(c.x1 * R - ox), 0, V.w), sy1 = clamp(Math.ceil(c.y1 * R - oy), 0, V.h);
  const w = sx1 - sx0, h = sy1 - sy0;
  if (w < 1 || h < 1) return null;
  const img = V.g.getImageData(sx0, sy0, w, h), d = new Uint32Array(img.data.buffer);
  // where the frame cut it off, tear the edge (a straight one would fly in looking like a box)
  const cl = sx0 > c.x0 * R - ox, cr = sx1 < c.x1 * R - ox, ct = sy0 > c.y0 * R - oy, cb = sy1 < c.y1 * R - oy, F = 10;
  let any = false;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const e = Math.min(cl ? i : F, cr ? w - 1 - i : F, ct ? j : F, cb ? h - 1 - j : F);
    const wx = (sx0 + i + ox + 0.5) / R, wy = (sy0 + j + oy + 0.5) / R;
    if ((e >= F || bayer(i, j) < e / F) && cutShade(c, wx, wy, terrainAt(wx, wy), 0)) any = true;
    else d[j * w + i] = 0;
  }
  if (!any) return null;
  const cv = makeCanvas(w, h);
  cv.getContext('2d').putImageData(img, 0, 0);
  return relSpr(cv, sx0 + ox - c.x * R, sy0 + oy - c.y * R);
}

// Thunderstorms and supercells small enough to swallow (the island flies into them).
function captureStorms(near) {
  for (let i = storms.length - 1; i >= 0; i--) {
    const s = storms[i], fit = s.kind === 'storm' ? s.W : s.r * 2, kind = s.kind === 'hurricane' ? 'hurricane' : 'storm';
    if (!near(s.x, s.y, fit * 0.3) || !canEat(kind, fit)) continue;
    const spr = s.kind === 'storm' ? stormSprite(s, RZ) : supercellSprite(s, RZ, 0);
    ISLE_STATS.storm += 0.006 * fit * fit;
    absorb(null, s.x, s.y - stormBase(s), 0.006 * fit * fit, relSpr(spr.cv, spr.x, spr.y));
    ate('storm', s.x, s.y);
    storms.splice(i, 1);
  }
}

// The island is born: the land it tore itself out of is left as a crater.
function isleBorn() {
  SW.last = null; SW.cut = null;
  const r = boat.len * 0.42;
  addCut(makeSwath(boat.x - 1, boat.y, boat.x + 1, boat.y, r));
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    addDust(boat.x + Math.cos(a) * r, boat.y + Math.sin(a) * r * 0.8, r * 0.4);
  }
}

// ---- dev: hitboxes for whole cities and massifs near the view -----------------------------
function drawIsleHitboxes(x0, y0, x1, y1) {
  if (boat.stage < EAT_STAGE.city) return;
  for (const c of centresNear(x0, y0, x1, y1)) {
    if (GONE.has(c.id)) continue;
    const fit = cityFit(c);
    if (smallFade(fit) > 0) hbWorldCircle(c.x, c.y, fit / 2, canEatWhole('city', fit) ? HB.eat : HB.block);
  }
  const S = MASSIF_S;
  for (let mj = Math.floor(y0 / S) - 1; mj <= Math.floor(y1 / S) + 1; mj++)
    for (let mi = Math.floor(x0 / S) - 1; mi <= Math.floor(x1 / S) + 1; mi++) {
      if (!continentNear(mi * S, mj * S, (mi + 1) * S, (mj + 1) * S)) continue;
      const m = massifInfo(mi, mj);
      if (!m.n || GONE.has(m.id) || smallFade(m.fit) <= 0) continue;
      hbWorldCircle(m.x, m.y, m.fit / 2, canEatWhole('massif', m.fit) ? HB.eat : HB.block);
    }
}
