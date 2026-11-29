'use strict';
// ---------------------------------------------------------------------------
// Continents: a very low-frequency landmass layer beneath the archipelago.
//
//   C(x, y) = contBase (smooth, domain-warped shape) + contDetail (bays and
//             headlands, octaves down to CONT_FINEST so coasts stay crunchy
//             at whatever zoom is being drawn)
//   land where C > CONT.thr. Offshore, (C - thr) becomes a continental shelf.
//
// The start is kept in open ocean (an ocean basin around the origin), so the
// first coasts are met tens of kilometres out.
// ---------------------------------------------------------------------------

const CONT = {
  thr: 0.555,          // land where contBase > thr
  f0: 1 / 26000,       // base shape frequency (world units)
  warpF: 1 / 60000,
  warpA: 0.8,
  oceanR: 14000,       // radius of the guaranteed ocean around the start
  G: 2.4e-5,           // median |grad contBase| at a coast: (b - thr) / G ~ distance in units
  detail0: 4000,       // longest coastline wavelength (bays, headlands)
  amp0: 1000,          // its amplitude, in units
  decay: 0.4,          // amplitude per halving of wavelength (< 0.5 keeps coasts readable)
  maxD: 1700,          // most the detail can move a coast (sum of amplitudes)
  taperEnd: 2600,      // detail fades out between maxD and this distance from the base coast
  shelf: 6e-4,         // offshore depth per unit of distance from the coast
};
// below this contBase the continent cannot affect the field (shelf deeper than any sea)
const CONT_REACH = CONT.thr - CONT.taperEnd * CONT.G;

let CONT_FINEST = 1;   // finest coastline wavelength for the current evaluation

function smooth01(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

function contBase(x, y) {
  const qx = x * CONT.f0 + (fbm(x * CONT.warpF, y * CONT.warpF, 7101, 2) - 0.5) * 2 * CONT.warpA;
  const qy = y * CONT.f0 + (fbm(x * CONT.warpF + 31.7, y * CONT.warpF - 8.3, 7102, 2) - 0.5) * 2 * CONT.warpA;
  let c = fbm(qx, qy, 7103, 4);
  const r = Math.hypot(x, y) / CONT.oceanR;
  if (r < 1.7) c -= 0.32 * (1 - smooth01(0.55, 1.7, r)); // open ocean around the start
  return c;
}

// Bays and headlands, in units: the detail octaves with wavelength in [lo, hi).
// (Chunks evaluate the long ones on a coarse grid and only the short ones per pixel.)
function contDetail(x, y, lo, hi = Infinity) {
  let sum = 0, amp = CONT.amp0, lam = CONT.detail0, s = 7200;
  while (lam >= lo) {
    if (lam < hi) sum += amp * (vnoise(x / lam, y / lam, s) - 0.5) * 2;
    amp *= CONT.decay; lam *= 0.5; s += 13;
  }
  return sum;
}

// how much of the detail applies at base distance s (it fades out far from the coast)
function contWeight(s) {
  const a = Math.abs(s);
  return a >= CONT.taperEnd ? 0 : a <= CONT.maxD ? 1 : 1 - smooth01(CONT.maxD, CONT.taperEnd, a);
}

// Roughly the signed distance to the coast in units (positive inland).
// base may be passed in when precomputed.
function contDist(x, y, base) {
  const b = base === undefined ? contBase(x, y) : base;
  const s = (b - CONT.thr) / CONT.G, w = contWeight(s);
  return w ? s + w * contDetail(x, y, CONT_FINEST) : s;
}

// Land height on a continent (s = distance inland): a coastal ramp up to
// lowland, rolling hills, and mountain ranges following long ridgelines.
// (mm: mountainMask here, if already known)
function contLand(x, y, s, mm) {
  const inland = clamp(s / 40, 0, 1);
  let h = Math.min(0.4, 0.01 + s * 0.0025);
  h += ((vnoise(x / 260, y / 260, 7301) - 0.5) * 0.14 + (vnoise(x / 70, y / 70, 7304) - 0.5) * 0.04) * inland;
  const m = (mm === undefined ? mountainMask(x, y) : mm) * clamp(s / 1500, 0, 1);
  if (m > 0.001) {
    let r = 0, amp = 0.5, lam = 1500;
    for (let i = 0; i < 4; i++) {
      const n = 1 - Math.abs(2 * vnoise(x / lam, y / lam, 7310 + i) - 1);
      r += amp * n * n; amp *= 0.5; lam *= 0.47;
    }
    h += m * (0.12 + r * 0.85);
  }
  return Math.max(0.001, h);
}

// 0..1: how much a point lies within a mountain range. Ranges run along a
// noise contour, so they form long chains that split continents into basins
// (about 17% of land; snow on about 4%).
function mountainMask(x, y) {
  const band = 1 - Math.abs(2 * fbm(x / 11000, y / 11000, 7302, 2) - 1);
  return smooth01(0.86, 0.985, band);
}
