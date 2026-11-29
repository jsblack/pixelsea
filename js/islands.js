'use strict';
// ---------------------------------------------------------------------------
// Island content: each island is rasterised once into its own transparent
// canvas holding roads, fields, piers, buildings and trees (sorted back to
// front). Animated bits (smoke, lamps, windmill sails, moored boats, buoys)
// are recorded as "dyn" entries and drawn live every frame.
// ---------------------------------------------------------------------------

function fr(g, c, x, y, w, h) { g.fillStyle = c; g.fillRect(x, y, w, h); }

const SHADOW = 'rgba(34,24,76,0.24)';

function ensureContent(I) {
  if (!I.content) I.content = buildIsland(I);
  return I.content;
}

function buildIsland(I) {
  const x0 = I.bx0, y0 = I.by0, W = I.bw, H = I.bh, N = W * H;
  const HH = new Float32Array(N), CD = new Float32Array(N);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const wx = x0 + i, wy = y0 + j, k = j * W + i;
    const f = islandF(I, wx, wy);
    if (f > 0) { CD[k] = f * islandR; HH[k] = landHeight(I, f, wx, wy); }
    else { CD[k] = f > -8 ? f * islandR : -99; HH[k] = f; }
  }
  const S = {
    I, x0, y0, W, H, HH, CD,
    occ: new Uint8Array(N), road: new Uint8Array(N),
    R: rng(I.seed),
    decals: [], objs: [], piers: [],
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
    obj(by, x, y, w, h, draw) { S.objs.push({ by, x, y, w, h, draw }); },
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
  genTrees(S, city);

  const cv = makeCanvas(W, H);
  const g = cv.getContext('2d');
  drawRoads(S, g);
  for (const d of S.decals) d(g);
  S.objs.sort((a, b) => a.by - b.by);
  for (const o of S.objs) o.draw(g);

  // occluders: anything tall enough to hide a boat sailing behind it
  const occl = S.objs.filter(o => o.h > 5).map(o => ({
    x: o.x, y: o.y, w: o.w, h: o.h, by: o.by + y0,
  }));
  return { x0, y0, W, H, canvas: cv, occl, dyn: S.dyn, piers: S.piers };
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
  // split block width into segments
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
    let d = Math.min(b.bh - hgt, 4 + ((R() * 3) | 0));
    const w = sw - 2;
    const bx = sx + 1, top = b.by + b.bh - (d + hgt);
    const roof = pick(R, city ? city.roofSet : PAL.roofs);
    const wall = pick(R, PAL.walls);
    const flat = tall && hgt >= 6 && R() < 0.6;
    const bld = { x: bx, y: top, w, d, hgt, roof, wall, seed: (R() * 1e9) | 0, awning: tall && R() < 0.5 ? pick(R, PAL.roofs) : null };
    addBuilding(S, bld, flat ? 'flat' : 'gable');
  }
}

function addBuilding(S, b, kind) {
  const R = S.R;
  if (kind === 'gable' && R() < 0.45) {
    b.chimney = b.x + 1 + ((R() * Math.max(1, b.w - 3)) | 0);
    S.dyn.smoke.push({ x: S.x0 + b.chimney, y: S.y0 + b.y - 2, seed: R() * 10 });
  }
  const draw = kind === 'flat' ? drawFlat : kind === 'tower' ? drawTower : drawGable;
  const top = kind === 'tower' ? b.y - 5 : b.y - 2;
  S.obj(b.y + b.d + b.hgt, b.x - 2, top, b.w + 5, b.y + b.d + b.hgt + 2 - top, g => draw(g, b));
}

function garden(S, x, y, w, h) {
  const R = S.R;
  S.decals.push(g => {
    fr(g, '#5aa64a', x, y + 1, w, h - 1);
    for (let i = x; i < x + w; i++) if ((i & 1) === 0) fr(g, '#4b9442', i, y + h - 1, 1, 1);
  });
  const t = pick(R, R() < 0.25 ? SPR.blossom : SPR.trees.slice(0, 6));
  placeTreeSprite(S, t, x + (w >> 1), y + h - 2);
  if (w >= 7) placeTreeSprite(S, pick(R, SPR.bushes), x + 1 + ((R() * (w - 3)) | 0), y + h - 1);
}

function genPlaza(S, b, city) {
  const R = S.R;
  const { bx, by, bw, bh } = b;
  S.decals.push(g => {
    fr(g, PAL.plazaDark, bx, by, bw, bh);
    fr(g, PAL.plaza, bx + 1, by + 1, bw - 2, bh - 2);
    for (let y = by + 1; y < by + bh - 1; y++) for (let x = bx + 1; x < bx + bw - 1; x++) {
      if (((x + y) & 3) === 0) fr(g, PAL.plazaDark, x, y, 1, 1);
    }
  });
  // landmark tower at the back of the plaza
  const tw = 5, td = 3, th = Math.min(bh - 4, 9 + ((R() * 3) | 0));
  const tx = bx + ((bw - tw) >> 1);
  const tower = { x: tx, y: by + 2, w: tw, d: td, hgt: th - 2, roof: pick(R, ['#4a63a8', '#3aa58f', '#d8577f', '#e2574c']), wall: '#f4e9cf', clock: true };
  addBuilding(S, tower, 'tower');
  S.dyn.flags.push({ x: S.x0 + tx + 2, y: S.y0 + by + 2 - 3, c: pick(R, ['#e0473f', '#f0b043', '#3f7fd1']) });
  // fountain in front
  const fx = bx + (bw >> 1), fy = by + bh - 3;
  if (fy - (by + 2 + td + th) >= 0 || true) {
    S.obj(fy + 1, fx - 3, fy - 2, 7, 4, g => {
      fr(g, PAL.outline, fx - 3, fy - 1, 7, 3);
      fr(g, PAL.outline, fx - 2, fy - 2, 5, 5);
      fr(g, '#c9c0b0', fx - 2, fy - 1, 5, 3);
      fr(g, '#6fd0e8', fx - 1, fy - 1, 3, 2);
      fr(g, '#a6ecf6', fx - 1, fy - 1, 1, 1);
      fr(g, '#a39a8c', fx - 2, fy + 1, 5, 1);
    });
    S.dyn.fountains.push({ x: S.x0 + fx, y: S.y0 + fy - 2 });
  }
  // market stalls
  for (const sx of [bx + 1, bx + bw - 5]) {
    if (R() < 0.75) {
      const c = pick(R, PAL.roofs), sy = by + bh - 4;
      S.obj(sy + 3, sx - 1, sy - 1, 6, 5, g => {
        fr(g, PAL.outline, sx - 1, sy - 1, 6, 5);
        for (let i = 0; i < 4; i++) fr(g, (i & 1) ? '#fbf6ea' : c, sx + i, sy, 1, 2);
        fr(g, '#8a5634', sx, sy + 2, 4, 1);
        fr(g, '#f0b043', sx + 1, sy + 2, 1, 1);
      });
    }
  }
}

// ---- building painters -------------------------------------------------------
function wallDetails(g, b, yw, yb, opts) {
  const R = rng(b.seed || 1);
  const { x, w } = b;
  const doorX = x + ((w - 1) >> 1);
  for (let r = yw + 1; r <= yb - 2; r += 2) {
    for (let c = x + 1; c < x + w - 1; c += 2) {
      if (r >= yb - 2 && Math.abs(c - doorX) < 1) continue;
      if (opts && opts.shop && r >= yb - 3) continue;
      fr(g, R() < 0.12 ? PAL.windowLit : PAL.window, c, r, 1, 1);
    }
  }
  if (opts && opts.shop) {
    for (let c = x; c < x + w; c++) fr(g, (c & 1) ? '#fbf6ea' : b.awning, c, yb - 3, 1, 1);
    for (let c = x + 1; c < x + w - 1; c++) if (Math.abs(c - doorX) > 0) fr(g, '#8fc3e8', c, yb - 2, 1, 1);
  }
  fr(g, PAL.door, doorX, yb - 2, 1, 2);
}

function drawGable(g, b) {
  const { x, y, w, d, hgt } = b, O = PAL.outline;
  const yw = y + d, yb = y + d + hgt;
  g.fillStyle = SHADOW;
  g.fillRect(x + w + 1, y + d + 1, 2, hgt);
  g.fillRect(x + 1, yb + 1, w + 2, 1);
  fr(g, O, x - 2, y - 1, w + 4, d + 1);
  fr(g, O, x - 1, yw, w + 2, hgt + 1);
  fr(g, b.wall, x, yw, w, hgt);
  fr(g, dark(b.wall, 0.15), x + w - 1, yw, 1, hgt);
  fr(g, dark(b.wall, 0.3), x, yw, w, 1);
  wallDetails(g, b, yw, yb, b.awning && hgt >= 5 ? { shop: true } : null);
  const rl = light(b.roof, 0.4), rm = light(b.roof, 0.16), rd = dark(b.roof, 0.3), rt = dark(b.roof, 0.12);
  for (let r = 0; r < d; r++) {
    const c = r === 0 ? rl : (r === 1 && d >= 5) ? rm : r === d - 1 ? rd : b.roof;
    fr(g, c, x - 1, y + r, w + 2, 1);
    if (r > 1 && r < d - 1 && (r & 1) === 0) {
      for (let i = (r >> 1) & 1; i < w + 2; i += 2) fr(g, rt, x - 1 + i, y + r, 1, 1);
    }
  }
  g.clearRect(x - 2, y - 1, 1, 1);
  g.clearRect(x + w + 1, y - 1, 1, 1);
  if (b.chimney !== undefined) {
    fr(g, O, b.chimney - 1, y - 2, 3, 3);
    fr(g, '#b85c48', b.chimney, y - 1, 1, 2);
  }
}

function drawFlat(g, b) {
  const { x, y, w, d, hgt } = b, O = PAL.outline;
  const R = rng((b.seed || 1) + 5);
  const yw = y + d, yb = y + d + hgt;
  g.fillStyle = SHADOW;
  g.fillRect(x + w + 1, y + 1, 2, d + hgt);
  g.fillRect(x + 1, yb + 1, w + 1, 1);
  fr(g, O, x - 1, y - 1, w + 2, d + hgt + 2);
  const rc = mix(b.roof, '#b8b3c9', 0.75);
  fr(g, dark(rc, 0.18), x, y, w, d);
  fr(g, light(rc, 0.15), x + 1, y + 1, w - 2, d - 2);
  fr(g, dark(rc, 0.35), x, y + d - 1, w, 1);
  // rooftop gear: AC box, water tank, antenna
  const ax = x + 1 + ((R() * Math.max(1, w - 4)) | 0);
  fr(g, '#eeebf5', ax, y + 1, 2, 1);
  fr(g, dark(rc, 0.45), ax, y + 2, 2, 1);
  if (w > 7 && d > 4) {
    const tx = x + w - 3;
    fr(g, '#9c7a5e', tx, y + d - 4, 2, 2);
    fr(g, '#6e4f3c', tx, y + d - 3, 2, 1);
  }
  if (R() < 0.6) {
    const an = x + 1 + ((R() * (w - 2)) | 0);
    fr(g, '#5a5470', an, y - 2, 1, 3);
    fr(g, '#e0473f', an, y - 3, 1, 1);
  }
  fr(g, b.wall, x, yw, w, hgt);
  fr(g, dark(b.wall, 0.15), x + w - 1, yw, 1, hgt);
  fr(g, dark(b.wall, 0.25), x, yw, w, 1);
  wallDetails(g, b, yw, yb, b.awning ? { shop: true } : null);
}

function drawTower(g, b) {
  const { x, y, w, d, hgt } = b, O = PAL.outline;
  const yw = y + d, yb = y + d + hgt;
  g.fillStyle = SHADOW;
  g.fillRect(x + w + 1, y + d, 3, hgt + 1);
  g.fillRect(x + 1, yb + 1, w + 2, 1);
  // pyramid roof
  const rows = (w + 3) >> 1;
  for (let i = 0; i < rows; i++) {
    const ry = y + d - 1 - i, rx = x - 1 + i, rw = w + 2 - 2 * i;
    fr(g, O, rx - 1, ry - 1, rw + 2, 2);
  }
  fr(g, O, x - 1, yw - 1, w + 2, hgt + 2);
  fr(g, O, x + ((w - 1) >> 1), y + d - rows - 2, 1, 2);
  for (let i = 0; i < rows; i++) {
    const ry = y + d - 1 - i, rx = x - 1 + i, rw = w + 2 - 2 * i;
    fr(g, b.roof, rx, ry, rw, 1);
    fr(g, light(b.roof, 0.35), rx, ry, Math.max(1, rw >> 1), 1);
  }
  fr(g, b.wall, x, yw, w, hgt);
  fr(g, dark(b.wall, 0.15), x + w - 1, yw, 1, hgt);
  fr(g, dark(b.wall, 0.3), x, yw, w, 1);
  if (b.clock) {
    const cx = x + ((w - 1) >> 1);
    fr(g, '#4a4560', cx - 1, yw + 1, 3, 3);
    fr(g, '#fdfaf0', cx - 1, yw + 1, 3, 3);
    fr(g, '#2a2340', cx, yw + 1, 1, 2);
    fr(g, '#2a2340', cx + 1, yw + 2, 1, 1);
    for (let r = yw + 5; r < yb - 2; r += 3) fr(g, PAL.window, cx, r, 1, 2);
    fr(g, PAL.door, cx, yb - 2, 1, 2);
  }
}

// ---- roads ------------------------------------------------------------------
function drawRoads(S, g) {
  const { W, H, road } = S;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!road[y * W + x]) continue;
    const wx = S.x0 + x, wy = S.y0 + y;
    const edge = !road[y * W + x - 1] || !road[y * W + x + 1] || !road[(y - 1) * W + x] || !road[(y + 1) * W + x];
    const hh = hash01(wx, wy, 61);
    fr(g, hh < 0.18 ? PAL.roadDark : edge && hh < 0.5 ? mix(PAL.road, PAL.roadDark, 0.5) : PAL.road, x, y, 1, 1);
  }
}

// ---- harbour ----------------------------------------------------------------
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
      if (fieldPoint(px, py) > -0.01) { ok = false; break; }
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
    // keep a margin clear of trees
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
    const px = sx + dx * t, py = sy + dy * t;
    if (t > 4 && fieldPoint(px + dx * 3, py + dy * 3) > -0.02) break;
    len = t + 1;
    if (t > 12 && fieldPoint(px, py) < -0.3) break;
  }
  len = Math.max(len, 10);
  // pier rect in world coords (4 px wide, centred on the 2px road)
  let rx, ry, rw, rh;
  if (dx !== 0) {
    rx = dx > 0 ? sx : sx - len + 1; ry = sy - 1; rw = len; rh = 4;
  } else {
    rx = sx - 1; ry = dy > 0 ? sy : sy - len + 1; rw = 4; rh = len;
  }
  const lx = rx - S.x0, ly = ry - S.y0;
  const horiz = dx !== 0;
  S.piers.push({ x: rx, y: ry, w: rw, h: rh });
  // T head
  let tx = 0, ty = 0, tw = 0, th = 0;
  const endX = sx + dx * (len - 1), endY = sy + dy * (len - 1);
  if (len > 13) {
    if (horiz) { tw = 3; th = 12; tx = endX - (dx > 0 ? 2 : 0); ty = endY - 6; }
    else { tw = 12; th = 3; tx = endX - 5; ty = endY - (dy > 0 ? 2 : 0); }
    S.piers.push({ x: tx, y: ty, w: tw, h: th });
  }
  S.decals.push(g => {
    const deck = (x, y, w, h, hz) => {
      fr(g, PAL.outline, x - 1, y - 1, w + 2, h + 3);
      fr(g, PAL.woodDark, x, y + h, w, 1);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const seam = hz ? (i % 3 === 0) : (j % 3 === 0);
        fr(g, seam ? PAL.woodDark : (((hz ? i : j) % 3 === 1) ? light(PAL.wood, 0.2) : PAL.wood), x + i, y + j, 1, 1);
      }
      // posts
      if (hz) { for (let i = 1; i < w; i += 4) fr(g, '#4a3326', x + i, y + h + 1, 1, 1); }
      else { fr(g, '#4a3326', x, y + h + 1, 1, 1); fr(g, '#4a3326', x + w - 1, y + h + 1, 1, 1); }
    };
    deck(lx, ly, rw, rh, horiz);
    if (tw) deck(tx - S.x0, ty - S.y0, tw, th, !horiz);
  });
  // bollards / lamp at the pier head
  S.dyn.lamps.push({ x: endX + (horiz ? 0 : 1), y: endY - 3 + (horiz ? 0 : 0), small: true, seed: R() * 6 });
  // moored boats along the pier
  const nb = 1 + ((R() * 3) | 0);
  for (let i = 0; i < nb; i++) {
    const t = 4 + i * 6 + ((R() * 2) | 0);
    if (t >= len - (tw ? 7 : 3)) break;
    const side = (i & 1) ? -1 : 1;
    const bx = sx + dx * t + (horiz ? 0 : side * 6) + (horiz ? 0 : 1);
    const by = sy + dy * t + (horiz ? side * 6 : 0) + (horiz ? 1 : 0);
    if (fieldPoint(bx, by) > -0.03) continue;
    S.dyn.boats.push({ x: bx, y: by, a: Math.atan2(dy, dx) + (R() < 0.5 ? Math.PI : 0), kind: R() < 0.6 ? 'motor' : 'sail', v: (R() * 3) | 0, seed: R() * 6 });
  }
  // channel buoys
  for (const side of [-1, 1]) {
    const bx = endX + dx * 6 + (horiz ? 0 : side * 9), by = endY + dy * 6 + (horiz ? side * 9 : 0);
    if (fieldPoint(bx, by) < -0.05) S.dyn.buoys.push({ x: bx, y: by, red: side < 0, seed: R() * 6 });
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
      S.obj(oy + 3, ox - 1, oy - 4, 8, 8, g => { drawContainer(g, ox, oy, c1); if (c2) drawContainer(g, ox, oy - 3, c2); });
    }
  }
  if (city.blocks.length >= 7) {
    const side = R() < 0.5 ? -1 : 1;
    const cx = ccx + dx * (L - 4) + perp[0] * side * 4, cy = ccy + dy * (L - 4) + perp[1] * side * 4;
    if (S.free(cx - 3, cy - 2, 6, 4, 0.5, 0.6)) {
      S.mark(cx - 3, cy - 2, 6, 4);
      const flip = dx < 0 || (dx === 0 && side > 0);
      const spr = flip ? SPR.crane : SPR.craneFlip;
      const sx2 = flip ? cx - 14 : cx - 3, sy2 = cy - 15;
      S.obj(cy + 1, sx2, sy2, spr.width, spr.height, g => g.drawImage(spr, sx2, sy2));
    }
  }
}

function drawContainer(g, x, y, c) {
  fr(g, PAL.outline, x - 1, y - 1, 8, 6);
  fr(g, light(c, 0.3), x, y, 6, 2);
  fr(g, c, x, y + 2, 6, 2);
  for (let i = 1; i < 6; i += 2) fr(g, dark(c, 0.25), x + i, y + 2, 1, 2);
  fr(g, SHADOW, x + 7, y, 1, 5);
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
  const spr = SPR.lighthouse;
  const sx = x - 4, sy = y - spr.height + 2;
  S.obj(y + 1, sx, sy, spr.width, spr.height, g => {
    g.fillStyle = SHADOW;
    g.fillRect(sx + spr.width - 1, y - 2, 5, 3);
    g.drawImage(spr, sx, sy);
  });
  S.dyn.lamps.push({ x: S.x0 + x, y: S.y0 + sy + 5, seed: S.R() * 6 });
}

function genWindmill(S, city) {
  const { W, H, R } = S;
  for (let tries = 0; tries < 60; tries++) {
    const x = 6 + ((R() * (W - 12)) | 0), y = 6 + ((R() * (H - 12)) | 0);
    if (Math.hypot(x - city.ccx, y - city.ccy) < city.cityR + 6) continue;
    if (!S.free(x - 5, y - 3, 11, 5, 5, 0.55)) continue;
    S.mark(x - 6, y - 4, 13, 6);
    const spr = SPR.windmill;
    const sx = x - 4, sy = y - spr.height + 1;
    S.obj(y + 1, sx, sy - 6, spr.width, spr.height + 6, g => {
      g.fillStyle = SHADOW;
      g.fillRect(sx + spr.width - 1, y - 3, 4, 4);
      g.drawImage(spr, sx, sy);
    });
    S.dyn.mills.push({ x: S.x0 + x, y: S.y0 + sy + 3, seed: R() * 6 });
    return;
  }
}

const CROPS = [
  ['#ecc65d', '#d4a940'], ['#8fd05a', '#5f9e3e'], ['#bb8654', '#9b6a3e'],
  ['#a98ee0', '#7f65c0'], ['#f39ac0', '#d4709b'], ['#d9e46a', '#a9bc45'],
];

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
    const vert = R() < 0.5;
    S.decals.push(g => {
      fr(g, '#3f7f3c', x - 1, y - 1, w + 2, h + 2);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        fr(g, ((vert ? i : j) & 1) ? b : a, x + i, y + j, 1, 1);
      }
      fr(g, '#3f7f3c', x - 1, y + h, w + 2, 1);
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
    addBuilding(S, { x, y, w, d, hgt, roof: pick(R, PAL.roofs), wall: pick(R, PAL.walls), seed: (R() * 1e9) | 0 }, 'gable');
    placed++;
  }
}

function genRocks(S) {
  const { W, H, R } = S;
  const n = 1 + ((R() * 4) | 0);
  for (let tries = 0; tries < 40; tries++) {
    if (S.decals.length > 400) break;
    const x = 3 + ((R() * (W - 6)) | 0), y = 3 + ((R() * (H - 6)) | 0);
    const cd = S.cd(x, y);
    if (cd < 0.8 || cd > 4) continue;
    if (!S.free(x - 3, y - 3, 7, 5, 0.5, 0.9)) continue;
    S.mark(x - 3, y - 3, 7, 5);
    placeTreeSprite(S, pick(R, SPR.rocks), x, y, true);
    if (tries > n * 6) break;
  }
}

function placeTreeSprite(S, t, x, y, noShadow) {
  const sx = x - t.ax, sy = y - t.ay;
  S.obj(y, sx, sy, t.cv.width, t.cv.height, g => {
    if (!noShadow) {
      g.fillStyle = SHADOW;
      g.fillRect(x - 1, y, 4, 1);
      g.fillRect(x + 1, y - 1, 3, 1);
    }
    g.drawImage(t.cv, sx, sy);
  });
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
    if (h > 0.5) t = pick(R, SPR.pines);
    else if (tropical && cd < 9) t = pick(R, SPR.palms);
    else if (R() < 0.15) t = pick(R, SPR.bushes);
    else if (R() < 0.04) t = pick(R, SPR.blossom);
    else t = pick(R, SPR.trees);
    placeTreeSprite(S, t, x, y);
  }
}
