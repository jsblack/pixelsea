'use strict';
// ---------------------------------------------------------------------------
// Moving-thing sprites, all rasterised for the current zoom and cached:
// boats (layered 3D hulls at 32 headings), buoys, smoke puffs, gulls, cloud
// shapes and windmill sails.
// ---------------------------------------------------------------------------

const BOAT_DIRS = 32;
const BOAT_DEFS = {};
let SPRITE_BUDGET = 2; // boat headings we may rasterise this frame
// How full each form looks (its in-world progress cue: js/cues.js sets these and drops the
// form's cached sprites when they change): containers stacked on the small ship, jets
// parked on the carrier's deck, the heap of eaten city on the sky ship's.
const CUE = { ship: 3, carrier: 2, sky: 0 };
const W_SHADOW = pk('#0c1646', 56);
const LIGHT = (() => { const l = Math.hypot(0.45, 0.6, 0.66); return [-0.45 / l, -0.6 / l, 0.66 / l]; })();

function hullHW(u, len, bowLen, width) {
  if (u < -len || u > bowLen) return -1;
  const mid = bowLen - bowLen * 0.75;
  if (u > mid) { const t = (u - mid) / (bowLen - mid); return width * Math.sqrt(Math.max(0, 1 - t * t)); }
  if (u < -len + 1.5) return width - (-len + 1.5 - u) * 0.8;
  return width;
}

// def: { rad, zmax, layers: [{z0, z1, fn(u, v, ca, sa, top, R)}], foot(u, v), extra(set, R, ca, sa) }
// Each layer is extruded through its height in 1px steps, so hull sides
// appear naturally below the decks. A layer may give skip() (nothing to draw
// right now) and rz(z): how far from the middle it reaches (at height z).
function rasterBoat(def, R, k) {
  const a = (k / BOAT_DIRS) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
  const rpx = def.rad * R;
  const W = Math.ceil(2 * rpx) + 6, H = Math.ceil(2 * rpx + def.zmax * R) + 6;
  const cx = W / 2, cy = H - rpx - 3;
  const c = new Uint32Array(W * H), s = new Uint32Array(W * H);
  const iR = 1 / R;
  // shadow on the water, nudged down-right (flyers cast theirs separately)
  const shx = Math.max(1, Math.round(R * 0.25)), shy = Math.max(2, Math.round(R * 0.45));
  for (let py = Math.max(0, Math.floor(cy - rpx)); py < Math.min(H, Math.ceil(cy + rpx + shy + 1)); py++) {
    const wy = (py - shy + 0.5 - cy) * iR;
    for (let px = Math.max(0, Math.floor(cx - rpx)); px < Math.min(W, Math.ceil(cx + rpx + shx + 1)); px++) {
      const wx = (px - shx + 0.5 - cx) * iR;
      if (!def.noShadow && def.foot(wx * ca + wy * sa, -wx * sa + wy * ca)) s[py * W + px] = W_SHADOW;
    }
  }
  for (const L of def.layers) {
    if (L.skip && L.skip()) continue;
    const steps = Math.max(1, Math.round((L.z1 - L.z0) * R)), fn = L.fn;
    if (!L.zdep) {
      // each step lifts the same footprint by exactly 1px: evaluate the side
      // and top colours once per pixel and extrude the column
      const zpx = L.z0 * R, rr = L.rz ? Math.min(rpx, L.rz(L.z0) * R) : rpx;
      const y0 = Math.max(0, Math.floor(cy - zpx - rr - 1)), y1 = Math.min(H, Math.ceil(cy - zpx + rr + 1));
      const x0 = Math.max(0, Math.floor(cx - rr - 1)), x1 = Math.min(W, Math.ceil(cx + rr + 1));
      const zt = L.z0 + (steps - 1) * iR;
      for (let py = y0; py < y1; py++) {
        const wy = (py + 0.5 - cy) * iR + L.z0;
        for (let px = x0; px < x1; px++) {
          const wx = (px + 0.5 - cx) * iR, u = wx * ca + wy * sa, v = -wx * sa + wy * ca;
          const side = steps > 1 ? fn(u, v, ca, sa, false, R, L.z0) : 0;
          const topc = fn(u, v, ca, sa, true, R, zt);
          if (!side && !topc) continue;
          for (let st = 0; st < steps; st++) {
            const yy = py - st;
            if (yy < 0) break;
            const col = st === steps - 1 ? topc : side;
            if (col) c[yy * W + px] = col;
          }
        }
      }
      continue;
    }
    for (let st = 0; st < steps; st++) {
      const z = L.z0 + st * iR, zpx = z * R, top = st === steps - 1, rr = L.rz ? Math.min(rpx, L.rz(z) * R) : rpx;
      const y0 = Math.max(0, Math.floor(cy - zpx - rr - 1)), y1 = Math.min(H, Math.ceil(cy - zpx + rr + 1));
      const x0 = Math.max(0, Math.floor(cx - rr - 1)), x1 = Math.min(W, Math.ceil(cx + rr + 1));
      for (let py = y0; py < y1; py++) {
        const wy = (py + 0.5 - cy) * iR + z, row = py * W;
        for (let px = x0; px < x1; px++) {
          const wx = (px + 0.5 - cx) * iR;
          const col = fn(wx * ca + wy * sa, -wx * sa + wy * ca, ca, sa, top, R, z);
          if (col) c[row + px] = col;
        }
      }
    }
  }
  if (def.extra) {
    def.extra((u, v, z, col) => {
      const x = Math.floor(cx + (u * ca - v * sa) * R), y = Math.floor(cy + (u * sa + v * ca - z) * R);
      if (x >= 0 && y >= 0 && x < W && y < H) c[y * W + x] = col;
    }, R, ca, sa);
  }
  if (def.post) def.post(c, W, H, cx, cy, R, ca, sa); // stamp extra pieces straight into the pixels
  outlineBuf(c, W, H, P_OUT);
  for (let i = 0; i < c.length; i++) if (!c[i]) c[i] = s[i];
  return { cv: bufToCanvas(c, W, H), ax: cx, ay: cy };
}

// exact: always the true heading (the player), never a neighbour while the budget is spent
function boatSprite(def, R, k, exact = false) {
  let arr = def.cache.get(R);
  if (!arr) { arr = new Array(BOAT_DIRS).fill(null); def.cache.set(R, arr); }
  arr.used = FRAME;
  if (arr[k]) return arr[k];
  if (SPRITE_BUDGET <= 0 && !exact) {
    for (let d = 1; d <= BOAT_DIRS / 2; d++) {
      const a = arr[(k + d) % BOAT_DIRS], b = arr[(k - d + BOAT_DIRS) % BOAT_DIRS];
      if (a) return a;
      if (b) return b;
    }
  }
  SPRITE_BUDGET--;
  arr[k] = rasterBoat(def, R, k);
  return arr[k];
}

// Forget sprite sets (per scale) that have not been drawn for a while.
function pruneBoatCaches(age = 300) {
  for (const d of Object.values(BOAT_DEFS)) for (const [r, arr] of [...d.cache]) if (FRAME - (arr.used || 0) > age) d.cache.delete(r);
}
function dropBoatCaches() { pruneBoatCaches(30); }

function dirIndex(a) {
  let k = Math.round((a / (Math.PI * 2)) * BOAT_DIRS) % BOAT_DIRS;
  if (k < 0) k += BOAT_DIRS;
  return k;
}

function defBoat(name, d) { d.cache = new Map(); d.name = name; BOAT_DEFS[name] = d; return d; }

// ---- the raft: barrels lashed under a few boards --------------------------------
(function () {
  const BAR = SS('#b0703f'), HOOP = SS('#5a5470'), END = SS('#93582f');
  const ROPE = pk('#e6d6a4'), ROPE_D = pk('#b7a06a'), NAIL = pk('#4a4458');
  const CRATE = SS('#c08a50'), POLE = SS('#6b4a33');
  const SAIL = pk('#efe4c8'), SAIL_S = pk('#cfc1a0'), PATCH = pk('#d67f5c'), PATCH_S = pk('#b2654a');
  const barV = [-0.6, 0.6], rb = 0.4, bl = 1.22, deckZ = 0.36;
  const rr = rng(4242);
  const planks = [];
  const pw = 0.33, gap = 0.05;
  for (let i = 0; i < 5; i++) {
    const u0 = -0.93 + i * (pw + gap);
    planks.push({
      i, u0, u1: u0 + pw, vl: -0.9 + (rr() - 0.5) * 0.2, vr: 0.9 + (rr() - 0.5) * 0.2,
      S: SS(pick(rr, ['#c8a06a', '#b98d5a', '#d4b07c', '#a97f52'])),
    });
  }
  const mu = 0.12, mv = -0.2; // mast
  defBoat('raft', {
    rad: 1.75, zmax: 2.9,
    foot: (u, v) => (Math.abs(u) < bl && Math.abs(Math.abs(v) - 0.6) < rb) || (Math.abs(u) < 0.95 && Math.abs(v) < 0.9),
    layers: [
      // two barrels floating half-submerged: footprint narrows with height
      { z0: 0, z1: rb, zdep: true, fn(u, v, ca, sa, top, R, z) {
        const hw = Math.sqrt(Math.max(0, rb * rb - z * z));
        for (const vc of barV) {
          const dv = v - vc;
          if (Math.abs(dv) >= hw || Math.abs(u) > bl) continue;
          const nv = dv / rb, nz = Math.sqrt(Math.max(0, 1 - nv * nv));
          const I = nv * -sa * LIGHT[0] + nv * ca * LIGHT[1] + nz * LIGHT[2];
          const au = Math.abs(u);
          const S = au > bl - 0.1 ? END : (Math.abs(au - 0.75) < 0.07 || Math.abs(au - (bl - 0.2)) < 0.06) ? HOOP : BAR;
          if (R >= 4 && S === BAR && Math.abs(nv * 4 - Math.round(nv * 4)) < 0.6 / (rb * R) * 4 && Math.abs(nv) < 0.9) return S.d1; // staves
          return I > 0.85 ? S.l2 : I > 0.55 ? S.base : I > 0.25 ? S.d1 : S.d2;
        }
        return 0;
      } },
      { z0: deckZ, z1: deckZ + 0.16, fn(u, v, ca, sa, top, R) {
        for (const p of planks) {
          if (u < p.u0 || u >= p.u1 || v < p.vl || v > p.vr) continue;
          if (!top) return p.S.d2;
          const e = 1 / R;
          if (R >= 4 && u - p.u0 < e) return p.S.l1;
          if (p.u1 - u < e) return p.S.d1;
          if (R >= 5 && Math.abs(Math.abs(v) - 0.6) < 0.6 * e && Math.abs(u - (p.u0 + p.u1) / 2) < 0.6 * e) return NAIL;
          if (R >= 4 && hash01(Math.floor(v * R * 0.5), p.i, 91) < 0.2) return p.S.d1;
          return p.S.base;
        }
        return 0;
      } },
      { z0: deckZ + 0.16, z1: deckZ + 0.24, fn(u, v, ca, sa, top, R) {
        if (Math.abs(u) > 1.0) return 0;
        for (const vc of barV) {
          if (Math.abs(v - vc) < Math.max(0.07, 0.5 / R)) return (Math.floor(u * R / 1.5 + 50) & 1) ? ROPE : ROPE_D;
        }
        return 0;
      } },
      { z0: deckZ + 0.16, z1: deckZ + 0.62, fn(u, v, ca, sa, top, R) {
        if (u < -0.88 || u > -0.36 || v < 0.12 || v > 0.62) return 0;
        if (!top) return CRATE.d2;
        if (R >= 4 && (Math.abs(u + 0.62) < 0.5 / R || u + 0.88 < 1 / R || -0.36 - u < 1 / R)) return CRATE.d1;
        return CRATE.base;
      } },
      { z0: deckZ + 0.16, z1: 2.55, fn(u, v, ca, sa, top, R) {
        const r = Math.max(0.06, 0.55 / R);
        return (u - mu) ** 2 + (v - mv) ** 2 < r * r ? (top ? POLE.l1 : POLE.base) : 0;
      } },
    ],
    // a tattered, patched rag of a sail hanging off the mast
    extra(set, R, ca, sa) {
      let nx = -sa, ny = ca;
      if (ny < 0) { nx = -nx; ny = -ny; }
      const lit = nx * -0.7 + ny * -0.2 > -0.25;
      const step = 0.4 / R;
      for (let z = 1.0; z <= 2.5; z += step) for (let u = mu - 0.98; u <= mu - 0.04; u += step) {
        const bottom = 1.1 + Math.sin(u * 17) * 0.06 + (hash01(Math.floor(u * 12), 3, 92) - 0.5) * 0.16;
        if (z < bottom || z > 2.45 - (mu - u) * 0.12) continue;
        const patch = u > mu - 0.66 && u < mu - 0.36 && z > 1.45 && z < 1.75;
        set(u, mv, z, patch ? (lit ? PATCH : PATCH_S) : (lit ? SAIL : SAIL_S));
      }
    },
  });
})();

// ---- the tug ----------------------------------------------------------------------
// What it's dressed overall on (cues.js strings the flags): a mast on the wheelhouse roof, a
// jackstaff at the bow and an ensign staff at the stern; and the funnel, which hides the line
// where it passes behind.
const TUG_RIG = {
  mast: { u: 1.6, z0: 8, z1: 16.5 }, jack: { u: 9.6, z0: 3, z1: 5.6 }, ensign: { u: -8.6, z0: 3, z1: 7.5 },
  funnel: { u: -6.4, r2: 2.4, top: 10 },
};
(function () {
  const tugHW = u => hullHW(u, 9, 10.5, 4.8);
  const inCab = (u, v) => u > -4.6 && u < 2.9 && Math.abs(v) < 3.1;
  const inWh = (u, v) => u > -2.3 && u < 1.9 && Math.abs(v) < 2.3;
  const F = TUG_RIG.funnel, funnel = (u, v) => (u - F.u) ** 2 + v * v < F.r2;
  const C = {};
  for (const [k, h] of Object.entries({
    hull0: '#a8323a', hull1: '#e0554a', tyre: '#3a3346', white: '#f7f2e8', plankA: '#d79d5f', plankB: '#c68a4f',
    cab0: '#ddd1bf', ring: '#f07f3c', glass: '#3d5488', roofA: '#5cc4ad', roofB: '#39a68e', yel: '#f2c14e',
    whA: '#ff7a66', soot: '#2a2340', yel2: '#ffd86a',
  })) C[k] = pk(h);
  defBoat('tug', {
    rad: 11, zmax: 17,
    foot: (u, v) => Math.abs(v) < tugHW(u),
    layers: [
      { z0: 0, z1: 1, fn: (u, v) => Math.abs(v) < tugHW(u) ? C.hull0 : 0 },
      { z0: 1, z1: 2, fn: (u, v) => {
        const hw = tugHW(u);
        if (Math.abs(v) >= hw) return 0;
        if (u > 9.4 && Math.abs(v) < 1.8) return C.tyre;
        if (Math.abs(v) > hw - 1 && u > -7 && u < 7 && (Math.floor(u + 40) % 3) === 0) return C.tyre;
        return C.hull1;
      } },
      { z0: 2, z1: 3, fn: (u, v) => {
        const hw = tugHW(u);
        if (Math.abs(v) >= hw) return 0;
        if (Math.abs(v) < hw - 1.2 && u > -8 && u < 9) return (Math.floor(u + 40) & 1) ? C.plankA : C.plankB;
        return C.white;
      } },
      { z0: 3, z1: 4, fn: (u, v) => inCab(u, v) ? C.cab0 : (u > -8.6 && u < -7.4 && Math.abs(v) < 1.1 ? C.ring : 0) },
      { z0: 4, z1: 5, fn: (u, v) => {
        if (!inCab(u, v)) return 0;
        if (u > 2.3) return C.glass;
        if (Math.abs(v) > 2.5 && (Math.floor(u + 40) % 3) === 0) return C.glass;
        return C.white;
      } },
      { z0: 5, z1: 6, fn: (u, v) => (u > -5.1 && u < 3.4 && Math.abs(v) < 3.5) ? ((u > 2.6 || v < -2.8) ? C.roofA : C.roofB) : 0 },
      { z0: 6, z1: 7, fn: (u, v) => inWh(u, v) ? (Math.abs(v) > 1.7 || u > 1.3 ? C.glass : C.white) : (funnel(u, v) ? C.yel : 0) },
      { z0: 7, z1: 8, fn: (u, v) => (u > -2.7 && u < 2.3 && Math.abs(v) < 2.7) ? ((u > 1.7 || v < -2.1) ? C.whA : C.hull1) : (funnel(u, v) ? C.hull1 : 0) },
      { z0: 8, z1: 9, fn: (u, v) => funnel(u, v) ? C.yel : 0 },
      { z0: 9, z1: 10, fn: (u, v) => funnel(u, v) ? (((u - F.u) ** 2 + v * v < 0.8) ? C.soot : C.yel2) : 0 },
    ],
    // the mast and the two staffs
    extra(set, R) {
      const step = 0.4 / R;
      for (const p of [TUG_RIG.mast, TUG_RIG.jack, TUG_RIG.ensign]) for (let z = p.z0; z <= p.z1; z += step) set(p.u, 0, z, C.white);
    },
  });
})();

// ---- NPC sailboats and motorboats -------------------------------------------------------
(function () {
  const sailHW = u => hullHW(u, 5.5, 6.5, 2.7);
  const white = SS('#f4efe6'), rim = pk('#f9f6ef');
  const sailHull = (stripe, deck) => {
    const ST = SS(stripe), DK = SS(deck);
    return [
      { z0: 0, z1: 0.8, fn: (u, v) => Math.abs(v) < sailHW(u) ? ST.base : 0 },
      { z0: 0.8, z1: 1.6, fn: (u, v) => Math.abs(v) < sailHW(u) ? white.base : 0 },
      { z0: 1.6, z1: 2, fn(u, v, ca, sa, top, R) {
        const w = sailHW(u);
        if (Math.abs(v) >= w) return 0;
        if (!top) return white.d1;
        const rimW = R >= 3 ? 0.35 : 1;
        if (Math.abs(v) >= w - rimW || u <= -4.6 || u >= 5) return rim;
        if (R >= 3 && u > -4.2 && u < -1.6 && Math.abs(v) < 1.2) return DK.d2; // cockpit
        if (R >= 4) return (Math.floor(v * 2.5 + 100) & 1) ? DK.base : DK.d1;
        return DK.base;
      } },
      { z0: 2, z1: 2.6, fn(u, v, ca, sa, top, R) {
        if (R < 3 || u < -1.2 || u > 1.0 || Math.abs(v) > 1.3) return 0;
        if (!top) return Math.abs(Math.floor(u * 2)) % 2 ? pk('#3d5488') : white.base;
        return white.l1;
      } },
    ];
  };
  const sailFn = (cl, cs, stripe) => {
    const CL = pk(cl), CSd = pk(cs), CSD = pk(dark(cs, 0.1)), STR = stripe ? pk(stripe) : 0, MAST = pk('#5b4636');
    return (set, R, ca, sa) => {
      let nx = -sa, ny = ca;
      if (ny < 0) { nx = -nx; ny = -ny; }
      const lit = nx * -0.7 + ny * -0.2 > -0.25;
      const step = 0.4 / R, mast = 1.3, seam = 0.6 / R;
      const mainC = lit ? CL : CSd, jibC = lit ? CSd : CL, seamC = lit ? CSd : CSD;
      for (let z = 3.4; z <= 14; z += step) {         // mainsail, aft of the mast
        const striped = STR && z > 6 && z < 7.2, sm = R >= 4 && ((z - 3.4) % 1.6) < seam;
        const c = striped ? STR : sm ? seamC : mainC;
        for (let u = mast - (14 - z) * 0.42; u <= mast; u += step) set(u, 0, z, c);
      }
      for (let z = 3.6; z <= 12.5; z += step) {       // jib, forward of the mast
        const c = STR && z > 6 && z < 7.2 ? STR : jibC;
        const u1 = mast + 0.2 + (12.5 - z) * 0.38;
        for (let u = mast + 0.2 + step; u <= u1; u += step) set(u, 0, z, c);
      }
      for (let z = 1.6; z <= 15; z += Math.min(0.5, step)) set(mast, 0, z, MAST);
    };
  };
  const defs = [['#3f6fb0', '#c99358', '#fbf8f0', '#d4d9e6', null], ['#d8473f', '#c99358', '#fbf8f0', '#d4d9e6', '#e0473f'], ['#2f8f7a', '#d4a066', '#ffe9a8', '#e8c77e', null]];
  defs.forEach(([stripe, deck, cl, cs, st], i) => defBoat('sail' + i, {
    rad: 7.2, zmax: 15.5, foot: (u, v) => Math.abs(v) < sailHW(u), layers: sailHull(stripe, deck), extra: sailFn(cl, cs, st),
  }));

  const mHW = u => hullHW(u, 5.5, 6.8, 2.9);
  const motor = (hull, seat) => {
    const H = SS(hull), SE = SS(seat), OB = pk('#3a3346'), OB2 = pk('#5a5470');
    return [
      { z0: 0, z1: 0.8, fn: (u, v) => Math.abs(v) < mHW(u) ? H.d2 : (u > -6.4 && u < -5.3 && Math.abs(v) < 0.9 ? OB : 0) },
      { z0: 0.8, z1: 1.5, fn: (u, v) => Math.abs(v) < mHW(u) ? H.base : (u > -6.4 && u < -5.3 && Math.abs(v) < 0.9 ? OB2 : 0) },
      { z0: 1.5, z1: 1.8, fn(u, v, ca, sa, top, R) {
        const w = mHW(u);
        if (Math.abs(v) >= w) return 0;
        const rimW = R >= 3 ? 0.35 : 1.1;
        if (Math.abs(v) < w - rimW && u > -4.6 && u < 4.2) return u < -1.6 ? SE.base : pk('#e9e1d2');
        return rim;
      } },
      { z0: 1.8, z1: 2.6, fn: (u, v, ca, sa, top) => (u > 0.4 && u < 1.6 && Math.abs(v) < 2.1) ? (top ? pk('#9fd3f0') : pk('#6fa9cf')) : (u > -1.4 && u < 0.4 && Math.abs(v) < 1.1 ? rim : 0) },
    ];
  };
  [['#3f7fd1', '#f0b043'], ['#e2574c', '#3fa7a3'], ['#39a68e', '#e2574c']].forEach(([h, s], i) => defBoat('motor' + i, {
    rad: 7.2, zmax: 3, foot: (u, v) => Math.abs(v) < mHW(u), layers: motor(h, s),
  }));
})();

// ---- canoes (a paddler in a slim hull) ------------------------------------------------
(function () {
  const cHW = u => { const t = Math.abs(u) / 2.2; return t >= 1 ? -1 : 0.46 * Math.sqrt(1 - t ** 4); };
  const SKIN = pk('#f0c9a0'), HAT = SS('#e8c86a'), WOOD = SS('#a5683c'), PADDLE = pk('#7a4e33');
  [['#d8573f', '#3f7fd1'], ['#3aa58f', '#f0b043'], ['#f0b043', '#8b62d1']].forEach(([hull, shirt], i) => {
    const H = SS(hull), SH = SS(shirt);
    defBoat('canoe' + i, {
      rad: 2.6, zmax: 1.5, foot: (u, v) => Math.abs(v) < cHW(u),
      layers: [
        { z0: 0, z1: 0.3, fn: (u, v, ca, sa, top) => Math.abs(v) < cHW(u) ? (top ? H.l1 : H.base) : 0 },
        { z0: 0.3, z1: 0.38, fn(u, v, ca, sa, top, R) {
          const w = cHW(u);
          if (Math.abs(v) >= w) return 0;
          return Math.abs(v) > w - Math.max(0.09, 0.6 / R) ? H.l2 : (Math.abs(u) > 1.6 ? H.base : WOOD.d1);
        } },
        { z0: 0.38, z1: 0.85, fn: (u, v, ca, sa, top) => (u + 0.3) ** 2 + v * v < 0.05 ? (top ? SH.l1 : SH.base) : 0 },
        { z0: 0.85, z1: 1.1, fn: (u, v, ca, sa, top) => (u + 0.3) ** 2 + v * v < 0.025 ? (top ? HAT.base : SKIN) : 0 },
        { z0: 1.1, z1: 1.16, fn: (u, v) => (u + 0.3) ** 2 + v * v < 0.045 ? HAT.l1 : 0 },
      ],
      extra(set, R) {
        const st = 0.4 / R;
        for (let v = -0.8; v <= 0.8; v += st) set(-0.3, v, 0.62 + v * 0.1, PADDLE);
        for (let v = 0.62; v <= 0.86; v += st) for (let u = -0.4; u <= -0.2; u += st) set(u, v, 0.7, WOOD.base);
      },
    });
  });
})();

// ---- kayaks (a paddler in a slim decked hull, a double paddle): they go about in flotillas --
(function () {
  const kHW = u => { const t = Math.abs(u) / 2; return t >= 1 ? -1 : 0.34 * Math.pow(1 - t * t, 0.7); };
  const SKIN = pk('#f0c9a0'), SHAFT = pk('#4a4458'), DECK = SS('#f4efe6');
  [['#f0b043', '#e0473f', '#3f7fd1'], ['#e0473f', '#f0b043', '#39a68e'], ['#39a68e', '#f39ac0', '#f0b043'], ['#3f7fd1', '#f0b043', '#e0473f']].forEach(([hull, vest, helm], i) => {
    const H = SS(hull), V = SS(vest), HM = SS(helm), BL = SS(helm);
    defBoat('kayak' + i, {
      rad: 2.3, zmax: 1.3, foot: (u, v) => Math.abs(v) < kHW(u),
      layers: [
        { z0: 0, z1: 0.22, fn: (u, v, ca, sa, top) => Math.abs(v) < kHW(u) ? (top ? H.l1 : H.d1) : 0 },
        { z0: 0.22, z1: 0.3, fn(u, v, ca, sa, top, R) {
          const w = kHW(u);
          if (Math.abs(v) >= w) return 0;
          if (Math.abs(u + 0.1) < 0.42 && Math.abs(v) < 0.24) return pk('#2a2340'); // the cockpit
          return Math.abs(v) < Math.max(0.05, 0.5 / R) && Math.abs(u) > 0.6 ? DECK.base : H.base;
        } },
        { z0: 0.3, z1: 0.72, fn: (u, v, ca, sa, top) => (u + 0.1) ** 2 + v * v < 0.045 ? (top ? V.l1 : V.base) : 0 },
        { z0: 0.72, z1: 0.92, fn: (u, v, ca, sa, top) => (u + 0.1) ** 2 + v * v < 0.022 ? (top ? HM.l1 : SKIN) : 0 },
      ],
      extra(set, R) { // the double paddle across the cockpit, a blade at each end
        const st = 0.35 / R;
        for (let v = -1.15; v <= 1.15; v += st) set(0.05 + v * 0.22, v, 0.55 + v * 0.12, SHAFT);
        for (const e of [-1, 1]) for (let v = 0.85; v <= 1.2; v += st) for (let du = -0.09; du <= 0.09; du += st) set(0.05 + e * v * 0.22 + du, e * v, 0.55 + e * v * 0.12, e > 0 ? BL.base : BL.d1);
      },
    });
  });
})();

// ---- the small ship: a little coastal freighter --------------------------------------
(function () {
  const hw = u => {
    if (u < -11.5 || u > 12.5) return -1;
    if (u > 6) { const t = (u - 6) / 6.5; return 3.5 * Math.sqrt(Math.max(0, 1 - t * t)); }
    if (u < -10) return 3.5 - (-10 - u) * 0.9;
    return 3.5;
  };
  const inBridge = (u, v) => u > -10.2 && u < -4.6 && Math.abs(v) < 3.0;
  const inWheel = (u, v) => u > -8.6 && u < -5.3 && Math.abs(v) < 2.5;
  const funnel = (u, v) => (u + 9.3) ** 2 + v * v < 1.15;
  const RED = SS('#b8393c'), NAVY = SS('#2c4a86'), WHITE = SS('#f2efe6'), DECK = SS('#6f8a78');
  const GLASS = SS('#3d5488'), FUN = SS('#f2c14e'), SOOT = pk('#2a2340'), POST = SS('#f3b833');
  const BOXC = ['#e0473f', '#3f7fd1', '#39a68e', '#f0b043', '#8b62d1', '#e2e0ea'].map(c => SS(c));
  // container grid on the foredeck: 5 bays x 3 rows, 1-2 high
  // (they're loaded as it grows: CUE.ship of them, a bay at a time from the bridge forward,
  // the first tier, then the second, then the third)
  const rr = rng(777), box = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    box.push({ u0: -3.6 + i * 2.6, u1: -3.6 + i * 2.6 + 2.45, v0: -2.6 + j * 1.75, v1: -2.6 + j * 1.75 + 1.6, C: pick(rr, BOXC), C2: pick(rr, BOXC), C3: pick(rr, BOXC), k: i * 3 + [1, 0, 2][j] });
  }
  const boxAt = (u, v, tier) => { for (const b of box) if (u >= b.u0 && u < b.u1 && v >= b.v0 && v < b.v1) return b.k + tier * 15 < CUE.ship ? b : null; return null; };
  const ribbed = (C, u, R) => (R >= 2 && Math.floor(u * R * 0.8) % 2 === 0) ? C.d1 : C.base;
  defBoat('ship', {
    rad: 13, zmax: 8,
    foot: (u, v) => Math.abs(v) < hw(u),
    layers: [
      { z0: 0, z1: 1, fn: (u, v) => Math.abs(v) < hw(u) ? RED.base : 0 },
      { z0: 1, z1: 2.2, fn: (u, v, ca, sa, top) => Math.abs(v) < hw(u) ? (top ? WHITE.base : NAVY.base) : 0 },
      { z0: 2.2, z1: 2.5, fn(u, v, ca, sa, top, R) {
        const w = hw(u);
        if (Math.abs(v) >= w) return 0;
        if (!top) return NAVY.d1;
        if (Math.abs(v) > w - Math.max(0.35, 1 / R) || u > 9.6) return WHITE.base;
        return DECK.base;
      } },
      { z0: 2.5, z1: 3.7, fn(u, v, ca, sa, top, R) {
        const b = boxAt(u, v, 0);
        if (b) return top ? b.C.l1 : ribbed(b.C, u + v, R);
        return 0;
      } },
      { z0: 3.7, z1: 4.9, skip: () => CUE.ship <= 15, fn(u, v, ca, sa, top, R) {
        const b = boxAt(u, v, 1);
        if (b) return top ? b.C2.l1 : ribbed(b.C2, u + v, R);
        return 0;
      } },
      { z0: 4.9, z1: 6.1, skip: () => CUE.ship <= 30, fn(u, v, ca, sa, top, R) {
        const b = boxAt(u, v, 2);
        if (b) return top ? b.C3.l1 : ribbed(b.C3, u + v, R);
        return 0;
      } },
      // superstructure: two decks with window bands, then the wheelhouse
      { z0: 2.5, z1: 4.1, zdep: true, fn(u, v, ca, sa, top, R, z) {
        if (!inBridge(u, v)) return 0;
        if (top) return WHITE.l1;
        return (z > 3.1 && z < 3.6) ? GLASS.base : WHITE.base;
      } },
      { z0: 4.1, z1: 5.5, zdep: true, fn(u, v, ca, sa, top, R, z) {
        if (!inWheel(u, v)) return 0;
        if (top) return WHITE.l2;
        return (z > 4.6 && z < 5.2) ? (u > -5.9 ? GLASS.l1 : GLASS.base) : WHITE.base;
      } },
      { z0: 4.1, z1: 7.4, zdep: true, fn(u, v, ca, sa, top, R, z) {
        if (!funnel(u, v)) return 0;
        if (top) return SOOT;
        return z > 6.9 ? SOOT : (z > 5.6 && z < 6.2) ? RED.base : FUN.base;
      } },
      { z0: 2.5, z1: 6.4, fn(u, v, ca, sa, top, R) {
        const r = Math.max(0.25, 0.55 / R);
        return (u - 10.4) ** 2 + v * v < r * r ? (top ? POST.l1 : POST.base) : 0;
      } },
    ],
  });
})();

// ---- the aircraft carrier ---------------------------------------------------------------
(function () {
  const hullHW = u => {
    if (u < -29 || u > 31) return -1;
    if (u > 22) { const t = (u - 22) / 9; return 4.6 * Math.sqrt(Math.max(0, 1 - t * t)); }
    if (u < -26) return 4.6 - (-26 - u) * 0.8;
    return 4.6;
  };
  // the flight deck overhangs the hull, bulging to port for the angled deck
  const deckIn = (u, v) => {
    if (u < -29.5 || u > 30.5) return false;
    let port = -5.4 - 2.4 * Math.max(0, 1 - Math.abs(u + 6) / 18), stbd = 5.8;
    if (u > 20) { const t = (u - 20) / 10.5; port *= 1 - t * 0.75; stbd *= 1 - t * 0.75; }
    return v > port && v < stbd;
  };
  // angled landing deck axis, stern to port bow
  const AX = -28, AY = -1.2, BX = 8, BY = -6.4, AL = Math.hypot(BX - AX, BY - AY), ux = (BX - AX) / AL, uy = (BY - AY) / AL;
  const inIsland = (u, v) => u > -4 && u < 6 && v > 3.4 && v < 5.5;
  const inIsland2 = (u, v) => u > -1.2 && u < 4.2 && v > 3.7 && v < 5.2;
  // parking spots, filled in this order as it grows (CUE.carrier of them): along the
  // starboard edge, the bow, then the port side, clear of the angled landing lane
  const JETS = [[-23, 3.6, 0.3], [14, 3.9, 2.6], [-20, 3.6, 0.3], [17, 3.9, 2.6], [-25, -3.2, 0], [12, -3, 3.1], [-17, 3.6, 0.3], [20, 3.6, 2.6],
    [23, 3.4, 2.6], [26, 2.4, 2.6], [-8, 3.9, 0.3], [9, 3.9, 2.6], [15.5, -2.6, 3.1], [19, -2.2, 3.1], [-27.5, 2.2, 0.3], [-14, 3.9, 0.3],
    [22.5, -1.6, 3.1], [-22, -3.5, 0], [-19, -3.9, 0], [6, 4.1, 2.6], [26, -0.8, 3.1], [-11, 4.2, 0.3], [11, 1.4, 2.6], [15, 1.4, 2.6], [19, 1.2, 2.6], [23, 1.0, 2.6]];
  const jetAt = (u, v) => {
    for (let k = 0; k < Math.min(CUE.carrier, JETS.length); k++) {
      const [ju, jv, ja] = JETS[k];
      const ca = Math.cos(ja), sa = Math.sin(ja), du = u - ju, dv = v - jv;
      const a = du * ca + dv * sa, b = -du * sa + dv * ca;
      if (Math.abs(b) < 0.28 && Math.abs(a) < 1.5) return true;
      if (Math.abs(a) < 0.65 - Math.abs(b) * 0.45 && Math.abs(b) < 1.2) return true;
      if (a > -1.5 && a < -1.0 && Math.abs(b) < 0.6) return true;
    }
    return false;
  };
  const HULL = SS('#4c515b'), SIDE = SS('#6f7580'), DECK = SS('#575c64'), WHITE = pk('#ece8dc'), YEL = pk('#e9c95a');
  const TRACK = pk('#3a3d44'), ISL = SS('#8b9099'), GLASS = SS('#2f3b52'), JET = SS('#dfe4ec'), MAST = SS('#5d626b');
  defBoat('carrier', {
    rad: 31.5, zmax: 16,
    foot: (u, v) => deckIn(u, v),
    layers: [
      { z0: 0, z1: 1.6, fn: (u, v) => Math.abs(v) < hullHW(u) ? HULL.base : 0 },
      { z0: 1.6, z1: 4.1, fn: (u, v) => Math.abs(v) < hullHW(u) ? SIDE.base : 0 },
      { z0: 4.1, z1: 4.6, fn(u, v, ca, sa, top, R) {
        if (!deckIn(u, v)) return 0;
        if (!top) return SIDE.d1;
        const e = Math.max(0.16, 0.55 / R);
        if (!deckIn(u, v - e) || !deckIn(u, v + e) || !deckIn(u + e, v) || !deckIn(u - e, v)) return WHITE;
        // angled deck: edge lines and a dashed yellow centreline
        const s2 = (u - AX) * ux + (v - AY) * uy, d2 = -(u - AX) * uy + (v - AY) * ux;
        if (s2 > 0 && s2 < AL) {
          if (Math.abs(Math.abs(d2) - 2.1) < e * 0.6) return WHITE;
          if (Math.abs(d2) < e * 0.6 && (Math.floor(s2 * 0.8) & 1)) return YEL;
        }
        // bow catapult tracks and the dashed bow centreline
        if (u > 11 && u < 28 && (Math.abs(v + 1.2) < e * 0.5 || Math.abs(v - 2.2) < e * 0.5)) return TRACK;
        if (u > 6 && Math.abs(v - 0.5) < e * 0.5 && (Math.floor(u * 0.7) & 1)) return WHITE;
        if (u > -15 && u < -10.5 && v > 3.9 && v < 5.6) return DECK.l1; // elevator
        return R >= 2 && hash01(Math.floor(u * 2), Math.floor(v * 2), 95) < 0.08 ? DECK.d1 : DECK.base;
      } },
      { z0: 4.6, z1: 5.1, fn: (u, v, ca, sa, top) => jetAt(u, v) ? (top ? JET.l1 : JET.d1) : 0 },
      { z0: 4.6, z1: 9.6, zdep: true, fn(u, v, ca, sa, top, R, z) {
        if (!inIsland(u, v)) return 0;
        if (top) return ISL.l1;
        return z > 8.3 && z < 8.9 ? GLASS.base : (v > 4.9 ? ISL.d1 : ISL.base);
      } },
      { z0: 9.6, z1: 11.2, zdep: true, fn(u, v, ca, sa, top, R, z) {
        if (!inIsland2(u, v)) return 0;
        if (top) return ISL.l2;
        return z > 10.2 && z < 10.8 ? GLASS.l1 : ISL.base;
      } },
      { z0: 11.2, z1: 15, fn(u, v, ca, sa, top, R) {
        const r = Math.max(0.35, 0.55 / R);
        return (u - 1.2) ** 2 + (v - 4.45) ** 2 < r * r ? (top ? MAST.l1 : MAST.base) : 0;
      } },
    ],
  });
})();

// ---- the sky ship: the carrier, lifted on four ducted rotors -----------------------------
const SKY_PODS = [[17, -10.5], [17, 10.5], [-15, -10.5], [-15, 10.5]]; // rotor centres (u, v)
const SKY_POD_Z = 4.6, SKY_POD_R = 3.6, SKY_POD_IN = 2.7;
(function () {
  const hullHW = u => {
    if (u < -28 || u > 31) return -1;
    if (u > 15) { const t = (u - 15) / 16; return 5.2 * Math.sqrt(Math.max(0, 1 - t * t)); }
    if (u < -24) { const t = (-24 - u) / 4; return 5.2 * Math.sqrt(Math.max(0, 1 - t * t)); }
    return 5.2;
  };
  const inHull = (u, v, k = 1) => Math.abs(v) < hullHW(u) * k;
  const podD = (u, v) => {
    let best = 99;
    for (const [pu, pv] of SKY_PODS) best = Math.min(best, Math.hypot(u - pu, v - pv));
    return best;
  };
  const inArm = (u, v) => SKY_PODS.some(([pu, pv]) => Math.abs(u - pu) < 1.1 && v * pv > 0 && Math.abs(v) < Math.abs(pv));
  const inTower = (u, v) => u > -17 && u < -7 && Math.abs(v - 0.4) < 2.6;
  const inTower2 = (u, v) => u > -15 && u < -9.5 && Math.abs(v - 0.4) < 1.8;
  const WHITE = SS('#eef1f6'), BAND = SS('#3f7fd1'), UNDER = SS('#8a96a8'), DECK = SS('#c9d3e0');
  const GOLD = pk('#f0c15a'), DUCT = SS('#2b3346'), GLASS = SS('#2f3b52'), FIN = SS('#3f7fd1'), YEL = pk('#e9c95a');
  // the heap of eaten city on the deck, forward of the tower: blocks of roofs, trees, earth
  // and glass, higher in the middle, growing with CUE.sky
  const HEAP = ['#e2574c', '#ee7d47', '#4b8c4a', '#7cc15a', '#8f6a47', '#c9a77a', '#5f8fd0', '#d8d0c4'].map(c => SS(c));
  const heapH = (u, v) => {
    if (CUE.sky <= 0 || u < -5 || u > 27) return 0;
    const bu = Math.floor(u * 0.9), bv = Math.floor(v * 1.1), cu = (bu + 0.5) / 0.9, cv = (bv + 0.5) / 1.1; // blocky
    const f = 1 - ((cu - 11) / 16) ** 2 - (cv / 4.6) ** 2;
    if (f <= 0) return 0;
    return f * (0.6 + 6.5 * CUE.sky) * (0.7 + 0.6 * hash01(bu, bv, 97)) * Math.min(1, CUE.sky * 4);
  };
  defBoat('sky', {
    rad: 32, zmax: 12.5, noShadow: true,
    foot: (u, v) => inHull(u, v) || podD(u, v) < SKY_POD_R,
    layers: [
      { z0: 0, z1: 1.4, fn: (u, v) => inHull(u, v, 0.78) ? UNDER.base : 0 },
      { z0: 1.4, z1: 2.4, fn: (u, v) => inHull(u, v) ? WHITE.d1 : 0 },
      { z0: 2.4, z1: 3.1, fn: (u, v) => inHull(u, v) ? BAND.base : 0 },
      { z0: 3.1, z1: 3.9, fn: (u, v) => inHull(u, v) ? WHITE.base : 0 },
      // outrigger arms out to the rotor pods
      { z0: 3.3, z1: 3.9, fn: (u, v, ca, sa, top) => inArm(u, v) && !inHull(u, v) ? (top ? WHITE.l1 : WHITE.d2) : 0 },
      // ducted rotor rings; the fan disc is the dark top inside the ring
      { z0: 2.8, z1: SKY_POD_Z, fn(u, v, ca, sa, top) {
        const d = podD(u, v);
        if (d > SKY_POD_R) return 0;
        if (d > SKY_POD_IN) return top ? (d > SKY_POD_R - 0.35 ? GOLD : WHITE.l2) : (d > SKY_POD_R - 0.6 ? BAND.base : WHITE.d1);
        return top ? (d < 0.5 ? WHITE.d2 : DUCT.base) : 0;
      } },
      { z0: 3.9, z1: 4.4, fn(u, v, ca, sa, top, R) {
        if (!inHull(u, v)) return 0;
        if (!top) return WHITE.d1;
        const e = Math.max(0.16, 0.55 / R);
        if (!inHull(u, v - e) || !inHull(u, v + e) || !inHull(u + e, v)) return GOLD;
        if (Math.abs(v + 1.4) < e * 0.6 && u > -4 && u < 26 && (Math.floor(u * 0.8) & 1)) return YEL; // runway centreline
        if ((Math.abs(v + 1.4 - 2.4) < e * 0.5 || Math.abs(v + 1.4 + 2.4) < e * 0.5) && u > -4 && u < 26) return WHITE.l2;
        return R >= 2 && hash01(Math.floor(u * 2), Math.floor(v * 2), 96) < 0.06 ? DECK.d1 : DECK.base;
      } },
      { z0: 4.4, z1: 11.4, zdep: true, skip: () => CUE.sky <= 0, rz: () => 28, fn(u, v, ca, sa, top, R, z) {
        if (!inHull(u, v, 0.92)) return 0;
        const h = heapH(u, v);
        if (z - 4.4 > h || h < 0.3) return 0;
        const S = HEAP[(hash01(Math.floor(u * 0.9), Math.floor(v * 1.1), 98) * HEAP.length) | 0];
        return z - 4.4 > h - 0.7 / R ? S.l1 : S.d1;
      } },
      { z0: 4.4, z1: 8.6, zdep: true, fn(u, v, ca, sa, top, R, z) {
        if (!inTower(u, v)) return 0;
        if (top) return WHITE.l1;
        if (z > 7.1 && z < 7.9) return GLASS.base;
        return v > 2.4 ? WHITE.d1 : WHITE.base;
      } },
      { z0: 8.6, z1: 10.2, zdep: true, fn(u, v, ca, sa, top, R, z) {
        if (!inTower2(u, v)) return 0;
        if (top) return BAND.l1;
        return z > 9.1 && z < 9.7 ? GLASS.l1 : WHITE.base;
      } },
      // tail fin
      { z0: 4.4, z1: 9.5, zdep: true, fn(u, v, ca, sa, top, R, z) {
        const w = Math.max(0.35, 0.6 / R);
        if (u < -27.5 || u > -21.5 - (z - 4.4) * 0.5 || Math.abs(v) > w) return 0;
        return top ? FIN.l1 : (z > 8.2 ? GOLD : FIN.base);
      } },
      { z0: 10.2, z1: 12.4, fn(u, v, ca, sa, top, R) {
        const r = Math.max(0.35, 0.55 / R);
        return (u + 12) ** 2 + (v - 0.4) ** 2 < r * r ? (top ? pk('#e0473f') : WHITE.d2) : 0;
      } },
    ],
  });
})();

// ---- small sprites ----------------------------------------------------------------
const _buoys = new Map();
const BUOY_K = R => R >= 3 ? 0.7 : 1; // real-world scale when zoomed in, readable at 1x
function buoySprite(R, red) {
  const key = R + (red ? 'r' : 'g');
  let s = _buoys.get(key);
  if (s) return s;
  const C = SS(red ? '#e0473f' : '#3fbf6a');
  const k = BUOY_K(R);
  const P = new Painter(R, -1.5, -5.5, 1.5, 1);
  P.each(-0.8 * k, -3 * k, 0.8 * k, 0, (lx, ly) => {
    const S = ly > -1.8 * k && ly < -1.3 * k ? CREAM : C;
    return lx > 0.3 * k ? S.d1 : (R >= 3 && lx < -0.4 * k) ? S.l1 : S.base;
  });
  P.rect(-0.5 * k, -4.3 * k, k, 1.3 * k, (i, j, iw, ih) => (R >= 3 && (i === 0 || i === iw - 1 || j === 0)) ? DARKM : pk('#5a5470'));
  P.outline(P_OUT);
  s = P.sprite();
  _buoys.set(key, s);
  return s;
}

const _puffs = new Map();
function puffSprite(r) {
  let s = _puffs.get(r);
  if (s) return s;
  const A = pk('#f4f1ee'), B = pk('#d9d5df'), Cc = pk('#bdb8c8');
  if (r <= 1) {
    // tiny puffs stay square (a 3px circle would read as a "+")
    const n = r + 1, c = new Uint32Array(n * n).fill(A);
    if (r === 1) c[3] = B;
    s = bufToCanvas(c, n, n);
    _puffs.set(r, s);
    return s;
  }
  const n = r * 2 + 1, c = new Uint32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = x - r, dy = y - r;
    if (dx * dx + dy * dy > r * r + r * 0.4) continue;
    const l = -(dx + dy) / (r + 0.01);
    c[y * n + x] = r < 2 ? A : l > 0.3 ? A : l > -0.5 ? B : Cc;
  }
  s = bufToCanvas(c, n, n);
  _puffs.set(r, s);
  return s;
}

const _gulls = new Map();
function gullSprites(span) {
  let s = _gulls.get(span);
  if (s) return s;
  const R = span / 7;
  const Wh = pk('#ffffff'), Tip = pk('#7c849a'), Body = pk('#e3e8f1');
  const frames = [
    [[0.5, 0.4], [2.2, 1.6], [3.5, 2.3], [4.8, 1.6], [6.5, 0.4]],
    [[0.3, 1.5], [2, 1.2], [3.5, 1.5], [5, 1.2], [6.7, 1.5]],
    [[0.6, 2.7], [2.3, 1.6], [3.5, 1.4], [4.7, 1.6], [6.4, 2.7]],
  ];
  s = frames.map(pts => {
    const P = new Painter(R, 0, 0, 7, 3.2);
    for (let i = 0; i < 4; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const tip = i === 0 || i === 3;
      P.line(x0, y0, x1, y1, 0.55, (t) => tip && (i === 0 ? t < 0.45 : t > 0.55) ? Tip : Wh);
    }
    P.ellipse(3.5, pts[2][1] + 0.1, 0.55, 0.45, Body);
    return P.sprite();
  });
  _gulls.set(span, s);
  return s;
}

// Cloud shapes live in world units; they are rasterised per zoom.
const CLOUD_SHAPES = [];
for (let i = 0; i < 6; i++) {
  const R = rng((1000 + i) * 7919);
  const W = 72 + ((R() * 34) | 0), H = 40 + ((R() * 8) | 0), base = H * 0.78, blobs = [];
  const n = 4 + ((R() * 3) | 0);
  for (let k = 0; k < n; k++) {
    const r = 7 + R() * 4, t = (k + 0.5) / n;
    blobs.push([r + 3 + t * (W - 2 * r - 6), base - r * 0.55, r]);
  }
  const m = 1 + ((R() * 2) | 0) + (W > 90 ? 1 : 0);
  for (let k = 0; k < m; k++) {
    const r = 10 + R() * 5, t = (k + 0.5) / m;
    blobs.push([W * 0.28 + t * W * 0.44 + (R() - 0.5) * 8, base - r * 0.9 - 4, r]);
  }
  CLOUD_SHAPES.push({ W, H, base, blobs, seed: 1000 + i, cache: new Map() });
}

function cloudSprite(cl, R) {
  let s = cl.cache.get(R);
  if (s) return s;
  const Wp = Math.ceil(cl.W * R), Hp = Math.ceil(cl.H * R);
  const c = new Uint32Array(Wp * Hp), sh = new Uint32Array(Wp * Hp);
  const A = pk('#ffffff'), B = pk('#f3f7ff'), Cc = pk('#dde6f5'), D = pk('#c9d6ee'), SH = pk('#000000');
  for (let y = 1; y < Hp - 1; y++) for (let x = 1; x < Wp - 1; x++) {
    const wx = (x + 0.5) / R, wy = (y + 0.5) / R;
    if (wy > cl.base) continue;
    let bd = -1e9, best = null;
    for (const b of cl.blobs) {
      const dx = wx - b[0], dy = (wy - b[1]) * 1.15;
      const k = b[2] - Math.hypot(dx, dy);
      if (k > bd) { bd = k; best = [dx, dy, b[2]]; }
    }
    if (bd < 0) continue;
    const lit = (-best[0] * 0.45 - best[1]) / best[2] + (hash01(x, y, cl.seed) - 0.5) * 0.25;
    c[y * Wp + x] = wy > cl.base - 3 ? D : lit > 0.45 ? A : lit > -0.1 ? B : Cc;
    sh[y * Wp + x] = SH;
  }
  outlineBuf(c, Wp, Hp, pk('#aebfe0'));
  s = { cv: bufToCanvas(c, Wp, Hp), sh: bufToCanvas(sh, Wp, Hp) };
  cl.cache.set(R, s);
  return s;
}

// Windmill sails: four lattice blades, cached at 24 angles per quarter turn.
const _mills = new Map();
const MILL_STEPS = 24;
function millSprite(R, step) {
  const key = R + ':' + step;
  let s = _mills.get(key);
  if (s) return s;
  const hi = R >= 3, a0 = (step / MILL_STEPS) * Math.PI / 2;
  const P = new Painter(R, -8.6, -8.6, 8.6, 8.6);
  const cloth = pk('#f7f2e8'), clothS = pk('#ddd5c4'), spar = pk('#5b4636');
  const lat = Math.max(2, Math.round(R * 0.6));
  P.each(-8.2, -8.2, 8.2, 8.2, (lx, ly, ax, ay) => {
    for (let k = 0; k < 4; k++) {
      const a = a0 + k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
      const sAl = lx * ca + ly * sa, q = -lx * sa + ly * ca;
      if (sAl < 0.4 || sAl > 7.8) continue;
      if (Math.abs(q) < Math.max(0.2, 0.5 / R)) return spar;
      if (sAl > 2.4 && q > 0.15 && q < 1.45) {
        if (hi && (Math.round(sAl * R) % lat === 0 || Math.round(q * R) % lat === 0)) return spar;
        return k % 2 ? clothS : cloth;
      }
    }
    return 0;
  });
  if (hi) P.outline(P_OUT);
  P.ellipse(0, 0, 0.6, 0.6, pk('#9a5639'));
  s = P.sprite();
  _mills.set(key, s);
  return s;
}
