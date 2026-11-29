'use strict';
// ---------------------------------------------------------------------------
// Island content. Layout is decided once per island on a 1-unit grid; the
// result is resolution independent:
//   decals  - flat ground (roads, plazas, fields, gardens, piers) that terrain
//             chunks paint per pixel at whatever zoom they are built for;
//   objs    - standing things (buildings, trees, cranes...) each with a paint
//             function, rasterised lazily per zoom and depth-sorted with boats;
//   dyn     - animated bits (smoke, lamps, windmill sails, flags, moored
//             boats, buoys) drawn live every frame.
// ---------------------------------------------------------------------------

function ensureContent(I) {
  if (!I.content) I.content = buildIsland(I);
  return I.content;
}

// Sprite of an island object at zoom R (cached for the current zoom only).
function objSprite(C, o, R) {
  if (o.sprR === R) return o.spr;
  const P = new Painter(R, o.x - 2, o.y - 2, o.x + o.w + 2, o.y + o.h + 2, C.x0, C.y0);
  o.paint(P);
  o.spr = P.sprite();
  o.sprR = R;
  return o.spr;
}

function buildIsland(I) {
  const x0 = I.bx0, y0 = I.by0, W = I.bw, H = I.bh, N = W * H;
  const HH = new Float32Array(N), CD = new Float32Array(N);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const wx = x0 + i + 0.5, wy = y0 + j + 0.5, k = j * W + i;
    const f = islandF(I, wx, wy);
    if (f > 0) { CD[k] = f * islandR; HH[k] = landHeight(I, f, wx, wy); }
    else { CD[k] = f > -8 ? f * islandR : -99; HH[k] = f; }
  }
  const S = {
    I, x0, y0, W, H, HH, CD,
    occ: new Uint8Array(N), road: new Uint8Array(N),
    R: rng(I.seed),
    decals: [], objs: [], piers: [], pierInfo: [],
    dyn: { smoke: [], lamps: [], mills: [], flags: [], boats: [], buoys: [], fountains: [] },
    cd(x, y) {
      x |= 0; y |= 0;
      if (x < 0 || y < 0 || x >= W || y >= H) return -99;
      return CD[y * W + x];
    },
    h(x, y) {
      x |= 0; y |= 0;
      if (x < 0 || y < 0 || x >= W || y >= H) return -9;
      return HH[y * W + x];
    },
    free(x, y, w, h, minCd, maxH) {
      x |= 0; y |= 0;
      if (x < 0 || y < 0 || x + w > W || y + h > H) return false;
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
        const k = j * W + i;
        if (S.occ[k] || CD[k] < minCd || HH[k] > maxH) return false;
      }
      return true;
    },
    mark(x, y, w, h, v = 1) {
      for (let j = Math.max(0, y); j < Math.min(H, y + h); j++)
        for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) S.occ[j * W + i] = v;
    },
    // local-coordinate object; by = local base line used for depth sorting
    obj(by, x, y, w, h, paint) {
      S.objs.push({ by: by + y0, x, y, w, h, wx0: x + x0, wy0: y + y0, wx1: x + w + x0, wy1: y + h + y0, paint, spr: null, sprR: 0 });
    },
    // local-coordinate decal; fn(lx, ly, ax, ay, R) -> packed colour or 0
    decal(x, y, w, h, fn, id) {
      S.decals.push({ x0: x + x0, y0: y + y0, x1: x + w + x0, y1: y + h + y0, fn, id });
    },
  };

  let city = null;
  if (I.city) city = genCity(S);
  if (city) {
    genHarbour(S, city);
    if (S.R() < 0.5) genWindmill(S, city);
    genFields(S, city);
  } else if (I.kind === 'main') {
    genVillage(S);
  } else if (I.r > 8 && S.R() < 0.3) {
    genVillage(S, 1);
  }
  if ((city && S.R() < 0.65) || (!city && I.r > 8 && S.R() < 0.16)) genLighthouse(S, city);
  genRocks(S);
  genSeaRocks(S);
  genTrees(S, city);
  roadDecal(S);
  S.objs.sort((a, b) => a.by - b.by);
  return { x0, y0, W, H, objs: S.objs, decals: S.decals, dyn: S.dyn, piers: S.piers, pierInfo: S.pierInfo };
}

// ---- city -------------------------------------------------------------------
function genCity(S) {
  const { I, W, H, R } = S;
  const icx = I.cx - S.x0, icy = I.cy - S.y0;
  let best = null, bd = 1e9;
  for (let y = 2; y < H - 2; y += 2) for (let x = 2; x < W - 2; x += 2) {
    const cd = S.cd(x, y);
    if (cd < 9 || S.h(x, y) > 0.47) continue;
    const d = Math.hypot(x - icx, y - icy) - cd * 0.25;
    if (d < bd) { bd = d; best = [x, y]; }
  }
  if (!best) return null;
  const [ccx, ccy] = best;
  const SX = 15 + ((R() * 4) | 0), SY = 13 + ((R() * 3) | 0);
  const cityR = Math.max(14, I.r * (0.55 + R() * 0.3));
  const blocks = [];
  for (let ky = -6; ky <= 5; ky++) for (let kx = -6; kx <= 5; kx++) {
    const bx = ccx + kx * SX + 2, by = ccy + ky * SY + 2, bw = SX - 2, bh = SY - 2;
    const mx = bx + bw / 2, my = by + bh / 2;
    const dd = Math.hypot(mx - ccx, my - ccy);
    if (dd > cityR * (0.75 + 0.5 * hash01(kx, ky, I.ns))) continue;
    if (!S.free(bx - 2, by - 2, bw + 4, bh + 4, 2.6, 0.6)) continue;
    blocks.push({ bx, by, bw, bh, dd, kx, ky });
  }
  if (!blocks.length) return null;
  for (const b of blocks) {
    for (let y = b.by - 2; y < b.by + b.bh + 2; y++) for (let x = b.bx - 2; x < b.bx + b.bw + 2; x++) {
      if (x >= b.bx && x < b.bx + b.bw && y >= b.by && y < b.by + b.bh) continue;
      S.road[y * W + x] = 1;
    }
  }
  for (const b of blocks) S.mark(b.bx - 2, b.by - 2, b.bw + 4, b.bh + 4);
  blocks.sort((a, b) => a.dd - b.dd);
  const city = { ccx, ccy, SX, SY, cityR, blocks };
  const roofSet = [];
  const nr = 3 + ((R() * 3) | 0);
  for (let i = 0; i < nr; i++) roofSet.push(pick(R, PAL.roofs));
  city.roofSet = roofSet;
  const big = blocks.length >= 5;
  blocks.forEach((b, i) => {
    const central = 1 - clamp(b.dd / cityR, 0, 1);
    if (i === 0 && big) genPlaza(S, b, city);
    else fillBlock(S, b, central, city);
  });
  return city;
}

function fillBlock(S, b, central, city) {
  const R = S.R;
  const segs = [];
  let x = b.bx;
  const end = b.bx + b.bw;
  while (end - x >= 5) {
    let w = end - x;
    if (w > 9) {
      const opts = central > 0.45 ? [w] : [5 + ((R() * 3) | 0), 6 + ((R() * 3) | 0), w];
      w = Math.min(w, pick(R, opts));
      if (end - (x + w) < 5) w = end - x;
    }
    segs.push([x, w]);
    x += w;
  }
  for (const [sx, sw] of segs) {
    if (central < 0.4 && R() < 0.14) { garden(S, sx, b.by, sw, b.bh); continue; }
    const tall = central > 0.35 && R() < 0.4 + central * 0.4;
    let hgt = tall ? 5 + ((R() * (2 + central * 3)) | 0) : 3 + ((R() * 2) | 0);
    hgt = Math.min(hgt, b.bh - 4);
    const d = Math.min(b.bh - hgt, 4 + ((R() * 3) | 0));
    const w = sw - 2;
    const bx = sx + 1, top = b.by + b.bh - (d + hgt);
    const roof = pick(R, city ? city.roofSet : PAL.roofs);
    const wall = pick(R, PAL.walls);
    const flat = tall && hgt >= 6 && R() < 0.6;
    const bld = {
      x: bx, y: top, w, d, hgt, roof, wall, seed: (R() * 1e9) | 0, siding: R() < 0.5,
      awning: tall && R() < 0.5 ? pick(R, PAL.roofs) : null,
    };
    addBuilding(S, bld, flat ? 'flat' : 'gable');
  }
}

function addBuilding(S, b, kind) {
  const R = S.R;
  if (kind === 'gable' && R() < 0.45) {
    b.chimney = b.x + 1 + ((R() * Math.max(1, b.w - 3)) | 0);
    S.dyn.smoke.push({ x: S.x0 + b.chimney + 0.5, y: S.y0 + b.y - 1.2, seed: R() * 10 });
  }
  const paint = kind === 'flat' ? paintFlat : kind === 'tower' ? paintTower : paintGable;
  const top = kind === 'tower' ? b.y - 6 : b.y - 3;
  S.obj(b.y + b.d + b.hgt, b.x - 2, top, b.w + 5, b.y + b.d + b.hgt + 2 - top, P => paint(P, b));
}

function garden(S, x, y, w, h) {
  const R = S.R;
  const G = SS('#5aa64a');
  S.decal(x, y + 1, w, h - 1, (lx, ly, ax, ay, Z) => {
    const j = ly - (y + 1);
    if (Z < 3) return (ly >= y + h - 1 && (Math.floor(lx) & 1) === 0) ? G.d1 : G.base;
    if (j > h - 2) return G.d2;
    return (Math.floor(lx * 2) & 1) ? G.base : G.l1;
  });
  const t = pick(R, R() < 0.25 ? BLOSSOM : TREES.slice(0, 6));
  placeTree(S, t, x + (w >> 1), y + h - 2);
  if (w >= 7) placeTree(S, pick(R, BUSHES), x + 1 + ((R() * (w - 3)) | 0), y + h - 1);
}

function genPlaza(S, b, city) {
  const R = S.R;
  const { bx, by, bw, bh } = b;
  const PL = SS(PAL.plaza), PD = SS(PAL.plazaDark);
  S.decal(bx, by, bw, bh, (lx, ly, ax, ay, Z) => {
    const i = lx - bx, j = ly - by;
    const border = i < 1 || j < 1 || i >= bw - 1 || j >= bh - 1;
    if (Z < 3) {
      if (border) return PD.base;
      return ((Math.floor(lx) + Math.floor(ly)) & 3) === 0 ? PD.base : PL.base;
    }
    const s = Math.max(3, Math.round(Z * (border ? 0.5 : 1)));
    if (ax % s === 0 || ay % s === 0) return border ? PD.d1 : PD.base;
    const h = hash01(Math.floor(ax / s), Math.floor(ay / s), 64);
    if (border) return h < 0.5 ? PD.l1 : PD.base;
    return h < 0.2 ? PL.d1 : h > 0.85 ? PL.l1 : PL.base;
  });
  // landmark tower at the back of the plaza
  const tw = 5, td = 3, th = Math.min(bh - 4, 9 + ((R() * 3) | 0));
  const tx = bx + ((bw - tw) >> 1);
  const tower = { x: tx, y: by + 2, w: tw, d: td, hgt: th - 2, roof: pick(R, ['#4a63a8', '#3aa58f', '#d8577f', '#e2574c']), wall: '#f4e9cf', clock: true };
  addBuilding(S, tower, 'tower');
  const apex = tower.y + td - (tw + 3) / 2 - 0.6;
  S.dyn.flags.push({ x: S.x0 + tx + 2.5, y: S.y0 + apex - 1.4, c: pick(R, ['#e0473f', '#f0b043', '#3f7fd1']) });
  // fountain in front, when the plaza is deep enough to show it
  const fx = bx + (bw >> 1), fy = by + bh - 3;
  if (fy - 2 >= tower.y + td + tower.hgt) {
    S.obj(fy + 1, fx - 3, fy - 2, 7, 4, P => paintFountain(P, fx, fy));
    S.dyn.fountains.push({ x: S.x0 + fx + 0.5, y: S.y0 + fy - 0.9 });
  }
  // market stalls
  for (const sx of [bx + 1, bx + bw - 5]) {
    if (R() < 0.75) {
      const c = pick(R, PAL.roofs), sy = by + bh - 4;
      S.obj(sy + 3, sx - 1, sy - 1, 6, 5, P => paintStall(P, sx, sy, c));
    }
  }
}

// ---- roads ------------------------------------------------------------------
function roadDecal(S) {
  const { W, H, road } = S;
  let mx0 = W, my0 = H, mx1 = 0, my1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!road[y * W + x]) continue;
    mx0 = Math.min(mx0, x); my0 = Math.min(my0, y); mx1 = Math.max(mx1, x + 1); my1 = Math.max(my1, y + 1);
  }
  if (mx1 <= mx0) return;
  const RD = SS(PAL.road), RDK = SS(PAL.roadDark);
  const ROAD_M = pk(mix(PAL.road, PAL.roadDark, 0.5));
  const x0 = S.x0, y0 = S.y0;
  S.decal(mx0, my0, mx1 - mx0, my1 - my0, (lx, ly, ax, ay, Z) => {
    const cx = Math.floor(lx), cy = Math.floor(ly);
    if (cx < 1 || cy < 1 || cx >= W - 1 || cy >= H - 1) return 0;
    const k = cy * W + cx;
    if (!road[k]) return 0;
    const L = !road[k - 1], Rr = !road[k + 1], U = !road[k - W], D = !road[k + W];
    if (Z < 3) {
      const hh = hash01(cx + x0, cy + y0, 61);
      return hh < 0.18 ? RDK.base : (L || Rr || U || D) && hh < 0.5 ? ROAD_M : RD.base;
    }
    const fx = lx - cx, fy = ly - cy, e = 1 / Z;
    if ((L && fx < e) || (Rr && fx > 1 - e) || (U && fy < e) || (D && fy > 1 - e)) return RDK.d1;
    const s = Math.max(2, Math.round(Z * 0.42));
    const row = Math.floor(ay / s), jr = ay - row * s;
    const sx = ax + (row & 1) * s, col = Math.floor(sx / (2 * s)), ir = sx - col * 2 * s;
    if (jr === 0 || ir === 0) return RDK.base;
    const hv = hash01(col, row, 63);
    return hv < 0.22 ? ROAD_M : hv > 0.82 ? RD.l1 : RD.base;
  });
}

// ---- harbour ----------------------------------------------------------------
function pierDecal(S, rx, ry, rw, rh, horiz, id) {
  const WD = SS(PAL.wood), post = pk('#4a3326');
  const lx0 = rx - S.x0, ly0 = ry - S.y0;
  S.decal(lx0 - 1, ly0 - 1, rw + 2, rh + 3, (lx, ly, ax, ay, Z) => {
    const e = 1 / Z, i = lx - lx0, j = ly - ly0;
    const side = Math.max(e, 0.6), postH = Math.max(e, 0.8), pw = Math.max(e, 0.6);
    if (i < -e || i >= rw + e || j < -e) return 0;
    if (j >= rh + side) {
      const isPost = i >= 0 && i < rw && (horiz ? (i > 0.5 && i % 4 < pw) : (i < pw || i >= rw - pw));
      if (isPost && j < rh + side + postH) return post;
      return j < rh + side + e ? P_OUT : 0;
    }
    if (i < 0 || i >= rw || j < 0) return P_OUT;
    if (j >= rh) return WD.d2;
    const along = horiz ? i : j;
    if (Z < 3) {
      const a = Math.floor(along) % 3;
      return a === 0 ? WD.d2 : a === 1 ? WD.l1 : WD.base;
    }
    const fa = along - Math.floor(along);
    if (fa < e) return WD.d2;
    if (fa < 2 * e) return WD.l1;
    const across = horiz ? j : i, span = horiz ? rh : rw;
    if (Z >= 5 && fa > 0.5 - e && fa < 0.5 && (Math.abs(across - 0.5) < e || Math.abs(across - (span - 0.5)) < e)) return pk('#4a4458');
    return hash01(Math.floor(along), Math.floor(across * Z / 3), 66) < 0.3 ? WD.d1 : WD.base;
  }, id);
}

function genHarbour(S, city) {
  const R = S.R;
  const { ccx, ccy } = city;
  const dirs = [[0, 1], [1, 0], [-1, 0], [0, -1]];
  let best = null;
  for (const [dx, dy] of dirs) {
    let L = 0;
    while (L < 220 && S.cd(ccx + dx * L, ccy + dy * L) > 0) L++;
    if (L >= 220) continue;
    const wx = S.x0 + ccx + dx * L, wy = S.y0 + ccy + dy * L;
    let ok = true;
    for (let t = 3; t < 28 && ok; t++) for (let o = -2; o <= 3; o++) {
      const px = wx + dx * t + (dy !== 0 ? o : 0), py = wy + dy * t + (dx !== 0 ? o : 0);
      if (fieldPoint(px + 0.5, py + 0.5) > -0.01) { ok = false; break; }
    }
    if (!ok) continue;
    const score = L - (dy === 1 ? 8 : 0) + R() * 4;
    if (!best || score < best.score) best = { dx, dy, L, score };
  }
  if (!best) return;
  const { dx, dy, L } = best;
  // road from centre to the coast
  for (let t = 0; t < L - 1; t++) {
    for (let o = 0; o < 2; o++) {
      const x = ccx + dx * t + (dy !== 0 ? o : 0), y = ccy + dy * t + (dx !== 0 ? o : 0);
      if (S.cd(x, y) > 0.8) { S.road[y * S.W + x] = 1; S.occ[y * S.W + x] = 1; }
    }
    for (let o = -2; o <= 3; o++) {
      const x = ccx + dx * t + (dy !== 0 ? o : 0), y = ccy + dy * t + (dx !== 0 ? o : 0);
      if (x >= 0 && y >= 0 && x < S.W && y < S.H) S.occ[y * S.W + x] = S.occ[y * S.W + x] || 2;
    }
  }
  // pier
  let len = 0;
  const startT = L - 3;
  const sx = S.x0 + ccx + dx * startT, sy = S.y0 + ccy + dy * startT;
  for (let t = 0; t < 30; t++) {
    const px = sx + dx * t + 0.5, py = sy + dy * t + 0.5;
    if (t > 4 && fieldPoint(px + dx * 3, py + dy * 3) > -0.02) break;
    len = t + 1;
    if (t > 12 && fieldPoint(px, py) < -0.3) break;
  }
  len = Math.max(len, 10);
  let rx, ry, rw, rh;
  if (dx !== 0) { rx = dx > 0 ? sx : sx - len + 1; ry = sy - 1; rw = len; rh = 4; }
  else { rx = sx - 1; ry = dy > 0 ? sy : sy - len + 1; rw = 4; rh = len; }
  const horiz = dx !== 0;
  const pid = S.I.id + ':pier';
  S.piers.push({ x: rx, y: ry, w: rw, h: rh, id: pid });
  pierDecal(S, rx, ry, rw, rh, horiz, pid);
  let tw = 0;
  const endX = sx + dx * (len - 1), endY = sy + dy * (len - 1);
  if (len > 13) {
    let tx, ty, th;
    if (horiz) { tw = 3; th = 12; tx = endX - (dx > 0 ? 2 : 0); ty = endY - 6; }
    else { tw = 12; th = 3; tx = endX - 5; ty = endY - (dy > 0 ? 2 : 0); }
    S.piers.push({ x: tx, y: ty, w: tw, h: th, id: pid });
    pierDecal(S, tx, ty, tw, th, !horiz, pid);
  }
  // a short jetty is a "pier" (tug food); one with a T-head is a "dock" (ship food)
  S.pierInfo.push({ id: pid, kind: tw ? 'dock' : 'pier', fit: len + (tw ? 6 : 0), mass: 4 * len + (tw ? 36 : 0), rects: S.piers.filter(p => p.id === pid) });
  S.dyn.lamps.push({ x: endX + (horiz ? 0.5 : 1.5), y: endY + (horiz ? -0.5 : 0.5), small: true, seed: R() * 6, id: pid });
  // moored boats along the pier
  const nb = 1 + ((R() * 3) | 0);
  for (let i = 0; i < nb; i++) {
    const t = 4 + i * 6 + ((R() * 2) | 0);
    if (t >= len - (tw ? 7 : 3)) break;
    const side = (i & 1) ? -1 : 1;
    const bx = sx + dx * t + (horiz ? 0.5 : side * 6 + 1.5);
    const by = sy + dy * t + (horiz ? side * 6 + 1.5 : 0.5);
    if (fieldPoint(bx, by) > -0.03) continue;
    S.dyn.boats.push({ x: bx, y: by, a: Math.atan2(dy, dx) + (R() < 0.5 ? Math.PI : 0), kind: R() < 0.6 ? 'motor' : 'sail', v: (R() * 3) | 0, seed: R() * 6, id: S.I.id + ':m' + i });
  }
  // channel buoys
  for (const side of [-1, 1]) {
    const bx = endX + dx * 6 + (horiz ? 0.5 : side * 9 + 1), by = endY + dy * 6 + (horiz ? side * 9 + 1 : 0.5);
    if (fieldPoint(bx, by) < -0.05) S.dyn.buoys.push({ x: bx, y: by, red: side < 0, seed: R() * 6, id: S.I.id + ':u' + side });
  }
  // harbour dressing: containers + crane on the quay
  const qx = ccx + dx * (L - 7), qy = ccy + dy * (L - 7);
  const perp = horiz ? [0, 1] : [1, 0];
  const cols = ['#e0473f', '#3f7fd1', '#39a68e', '#f0b043', '#8b62d1'];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const ox = qx + perp[0] * side * (5 + k * 7) - (horiz ? 0 : 3), oy = qy + perp[1] * side * (5 + k * 4) - 1;
      if (!S.free(ox - 1, oy - 2, 8, 6, 1.5, 0.55)) continue;
      S.mark(ox - 1, oy - 2, 8, 6);
      const c1 = pick(R, cols), c2 = R() < 0.5 ? pick(R, cols) : null;
      S.obj(oy + 4, ox - 1, oy - 4, 8, 9, P => {
        paintContainer(P, ox, oy, c1);
        if (c2) paintContainer(P, ox, oy - 3, c2);
        P.outline(P_OUT);
      });
    }
  }
  if (city.blocks.length >= 7) {
    const side = R() < 0.5 ? -1 : 1;
    const cx = ccx + dx * (L - 4) + perp[0] * side * 4, cy = ccy + dy * (L - 4) + perp[1] * side * 4;
    if (S.free(cx - 3, cy - 2, 6, 4, 0.5, 0.6)) {
      S.mark(cx - 3, cy - 2, 6, 4);
      const left = dx < 0 || (dx === 0 && side > 0);
      const ox = left ? cx - 14 : cx - 3, oy = cy - 15;
      S.obj(cy + 1, ox, oy, 17, 16, P => paintCrane(P, ox, oy, left));
    }
  }
}

// ---- lighthouse, windmill, fields, villages ---------------------------------
function genLighthouse(S, city) {
  const { W, H } = S;
  let best = null, bs = -1e9;
  const ox = city ? city.ccx : S.I.cx - S.x0, oy = city ? city.ccy : S.I.cy - S.y0;
  for (let y = 4; y < H - 4; y += 2) for (let x = 4; x < W - 4; x += 2) {
    const cd = S.cd(x, y);
    if (cd < 3 || cd > 7) continue;
    if (!S.free(x - 4, y - 3, 9, 4, 1.2, 0.7)) continue;
    const s = Math.hypot(x - ox, y - oy) + hash01(x, y, 71) * 6 + (y - oy) * 0.15;
    if (s > bs) { bs = s; best = [x, y]; }
  }
  if (!best) return;
  const [x, y] = best;
  S.mark(x - 5, y - 4, 11, 6);
  S.obj(y + 2, x - 5, y - 21, 16, 23, P => paintLighthouse(P, x, y));
  S.dyn.lamps.push({ x: S.x0 + x + 0.5, y: S.y0 + y + 2 - 17, seed: S.R() * 6 });
}

function genWindmill(S, city) {
  const { W, H, R } = S;
  for (let tries = 0; tries < 60; tries++) {
    const x = 6 + ((R() * (W - 12)) | 0), y = 6 + ((R() * (H - 12)) | 0);
    if (Math.hypot(x - city.ccx, y - city.ccy) < city.cityR + 6) continue;
    if (!S.free(x - 5, y - 3, 11, 5, 5, 0.55)) continue;
    S.mark(x - 6, y - 4, 13, 6);
    S.obj(y + 1, x - 5, y - 12, 14, 14, P => paintWindmillBody(P, x, y));
    S.dyn.mills.push({ x: S.x0 + x + 0.5, y: S.y0 + y + 1 - 9.6, seed: R() * 6 });
    return;
  }
}

const CROPS = [
  ['#ecc65d', '#d4a940'], ['#8fd05a', '#5f9e3e'], ['#bb8654', '#9b6a3e'],
  ['#a98ee0', '#7f65c0'], ['#f39ac0', '#d4709b'], ['#d9e46a', '#a9bc45'],
];
const HEDGE = SS('#3f7f3c'), SOIL = SS('#9b6a3e');

function genFields(S, city) {
  const { W, H, R } = S;
  let n = 0;
  const want = (R() * 5) | 0;
  for (let tries = 0; tries < 50 && n < want; tries++) {
    const w = 9 + ((R() * 9) | 0), h = 7 + ((R() * 5) | 0);
    const x = 2 + ((R() * (W - w - 4)) | 0), y = 2 + ((R() * (H - h - 4)) | 0);
    if (Math.hypot(x + w / 2 - city.ccx, y + h / 2 - city.ccy) < city.cityR * 0.8) continue;
    if (!S.free(x - 1, y - 1, w + 2, h + 2, 3.2, 0.5)) continue;
    S.mark(x - 1, y - 1, w + 2, h + 2);
    const [a, b] = pick(R, CROPS);
    const A = SS(a), B = SS(b);
    const vert = R() < 0.5;
    S.decal(x - 1, y - 1, w + 2, h + 2, (lx, ly, ax, ay, Z) => {
      if (lx < x || lx >= x + w || ly < y || ly >= y + h) {
        return (Z >= 3 && hash01(ax, ay, 67) < 0.2) ? HEDGE.l1 : HEDGE.base;
      }
      const along = vert ? lx : ly;
      const row = Math.floor(along);
      if (Z < 3) return (row & 1) ? B.base : A.base;
      const q = along - row;
      if (q < 0.22 || q > 0.78) return (row & 1) ? SOIL.d1 : SOIL.base;
      const C = (row & 1) ? B : A;
      const hv = hash01(ax, ay, 68);
      return hv < 0.18 ? C.l1 : hv > 0.88 ? C.d1 : C.base;
    });
    n++;
  }
}

function genVillage(S, max) {
  const { W, H, R } = S;
  const n = max || 2 + ((R() * 3) | 0);
  let placed = 0;
  for (let tries = 0; tries < 80 && placed < n; tries++) {
    const w = 5 + ((R() * 3) | 0), d = 4 + ((R() * 2) | 0), hgt = 3;
    const x = 3 + ((R() * (W - w - 6)) | 0), y = 3 + ((R() * (H - d - hgt - 6)) | 0);
    if (!S.free(x - 2, y - 2, w + 5, d + hgt + 4, 3.5, 0.55)) continue;
    S.mark(x - 3, y - 3, w + 7, d + hgt + 6);
    addBuilding(S, { x, y, w, d, hgt, roof: pick(R, PAL.roofs), wall: pick(R, PAL.walls), seed: (R() * 1e9) | 0, siding: R() < 0.5 }, 'gable');
    placed++;
  }
}

function genRocks(S) {
  const { W, H, R } = S;
  const n = 1 + ((R() * 4) | 0);
  for (let tries = 0; tries < 40; tries++) {
    const x = 3 + ((R() * (W - 6)) | 0), y = 3 + ((R() * (H - 6)) | 0);
    const cd = S.cd(x, y);
    if (cd < 0.8 || cd > 4) continue;
    if (!S.free(x - 3, y - 3, 7, 5, 0.5, 0.9)) continue;
    S.mark(x - 3, y - 3, 7, 5);
    placeTree(S, pick(R, ROCKS), x, y);
    S.objs[S.objs.length - 1].capt = { kind: 'rock', id: S.I.id + ':r' + tries, x: S.x0 + x + 0.5, y: S.y0 + y - 0.6, r: 1.8, fit: 4, mass: 10 };
    if (tries > n * 6) break;
  }
}

// Rocks standing in the shallows: obstacles for the raft, food for the tug.
function genSeaRocks(S) {
  const { W, H, R, I } = S;
  const want = I.kind === 'main' ? 2 + ((R() * 4) | 0) : (R() * 2.5) | 0;
  const placed = [];
  for (let tries = 0; tries < 80 && placed.length < want; tries++) {
    const x = 3 + R() * (W - 6), y = 3 + R() * (H - 6);
    const cd = S.cd(x, y);
    if (cd > -1.8 || cd < -7) continue;
    const r = I.kind === 'main' ? 1 + R() * 1.3 : 0.8 + R() * 0.8;
    const wx = S.x0 + x, wy = S.y0 + y;
    if (fieldPoint(wx, wy) > -0.05) continue;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 7)) continue;
    if (S.piers.some(p => wx > p.x - r - 3 && wx < p.x + p.w + r + 3 && wy > p.y - r - 3 && wy < p.y + p.h + r + 3)) continue;
    placed.push([x, y]);
    const seed = (R() * 1e6) | 0;
    S.obj(y + r * 0.4, x - r * 1.4 - 1, y - r * 1.8 - 1, r * 2.8 + 2, r * 2.4 + 2, P => paintSeaRock(P, x, y, r, seed));
    S.objs[S.objs.length - 1].capt = { kind: 'rock', id: I.id + ':s' + tries, x: wx, y: wy, r, fit: 2 * r + 0.6, mass: r * r * 4 + 3, sea: true };
  }
}

function placeTree(S, t, x, y) {
  const [bx, by, bw, bh] = treeBox(t, x, y);
  S.obj(y + 1, bx, by, bw, bh, P => paintTree(P, t, x, y));
}

function genTrees(S, city) {
  const { I, W, H, R } = S;
  const tropical = I.kind === 'islet' || hash01(I.ns, 1, 5) < 0.4;
  const dens = I.kind === 'islet' ? 0.35 : 0.08;
  for (let gy = 2; gy < H - 2; gy += 5) for (let gx = 2; gx < W - 2; gx += 5) {
    const x = gx + ((R() * 4) | 0), y = gy + ((R() * 4) | 0);
    const cd = S.cd(x, y);
    if (cd < 2.6) continue;
    const h = S.h(x, y);
    if (h > 0.8) continue;
    const n = fbm((S.x0 + x) * 0.045, (S.y0 + y) * 0.045, I.ns + 3, 2);
    let p = (n - 0.42) * 3 + dens;
    if (h > 0.5) p += 0.25;
    if (city && Math.hypot(x - city.ccx, y - city.ccy) < city.cityR + 8) p *= 0.3;
    if (R() > p) continue;
    if (!S.free(x - 2, y - 2, 5, 4, 2.4, 0.8)) continue;
    S.mark(x - 2, y - 2, 5, 4);
    let t;
    if (h > 0.5) t = pick(R, PINES);
    else if (tropical && cd < 9) t = pick(R, PALMS);
    else if (R() < 0.15) t = pick(R, BUSHES);
    else if (R() < 0.04) t = pick(R, BLOSSOM);
    else t = pick(R, TREES);
    placeTree(S, t, x, y);
  }
}
