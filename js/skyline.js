'use strict';
// ---------------------------------------------------------------------------
// Metro skylines. Every metro's downtown is crowned by one colossal arcology
// (1-2 km tall) and a ring of absurdly tall towers. They are live sprites
// rather than terrain, so they rise high above the city at any zoom and sort
// properly with boats and the sky ship (which can't fly through downtown).
//
// The arcologies are built from a small grammar, so no two metros match:
//
//   Arcology -> Podium Core
//   Podium   -> one or two terraced steps; garden roof; little glass domes
//   Core     -> Monolith | Twin + Hoop + SkyBridge+ | Triad + Halo
//   Shaft    -> Section+ Ring* Crown          (a box or a cylinder)
//   Section  -> a glass tier, stepping in: plain, garden terraces, or (on a
//               cylinder) a green helix of hanging gardens winding up it;
//               the break below it may be a hanging garden (green roof,
//               vines trailing down the glass)
//   Crown    -> Spire | GardenSpire | Dome | HaloSpire | Needles | Hoop
//   Hoop     -> a giant vertical ring threaded through twin shafts
//   Tower    -> Shaft                          (the supertalls)
//
// Everything is painted in world units in the game's oblique view (a point
// at height z is drawn z units higher), back to front: podium, the back
// halves of halos, then each shaft (its back ring halves, its sections and
// gardens, its crown, its front ring halves), then halo fronts and loops.
// ---------------------------------------------------------------------------

const SKYLINE_MAX_R = 0.8; // zoomed in further they are many screens tall: not drawn
const SKY_GARDEN = SS('#5fb24c'), SPIRE = SS('#c9cdd8'), VINE = SS('#4c9a4a');
const RING_COLS = ['#f0c15a', '#eef1f6', '#7fd8ee', '#f39ac0'];

function wpick(R, weights) {
  let sum = 0;
  for (const k in weights) sum += weights[k];
  let r = R() * sum;
  for (const k in weights) { r -= weights[k]; if (r < 0) return k; }
  return Object.keys(weights)[0];
}

// ---- the grammar ---------------------------------------------------------------------------
// A shaft standing at ground point (X, Y) from height z0, h tall; size is its
// width (box) or diameter (cylinder).
function planShaft(R, X, Y, size, z0, h, opts = {}) {
  const cyl = R() < (opts.cyl ?? 0.5);
  const sh = { X, Y, cyl, size, z0, tiers: [], rings: [], crown: null, glass: opts.glass || pick(R, SKY_GLASS), seed: (R() * 1e9) | 0 };
  const n = 2 + ((R() * 3) | 0);
  let z = z0, s = size, left = h;
  for (let i = 0; i < n; i++) {
    const th = i === n - 1 ? left : left * (0.3 + R() * 0.25);
    const style = cyl && R() < 0.35 ? 'helix' : R() < 0.3 ? 'terraces' : 'plain';
    sh.tiers.push({ z0: z, z1: z + th, s, garden: false, style, pitch: s * (0.9 + R() * 0.6) });
    if (i > 0 && R() < 0.6) sh.tiers[i - 1].garden = true; // the break below this section is a hanging garden
    z += th; left -= th; s *= 0.78 + R() * 0.14;
  }
  const nr = cyl ? (R() < 0.8 ? 1 + ((R() * 2) | 0) : 0) : (R() < 0.35 ? 1 : 0);
  for (let i = 0; i < nr; i++) {
    const zr = z0 + h * (0.3 + R() * 0.55);
    const t = sh.tiers.find(q => zr >= q.z0 && zr <= q.z1) || sh.tiers[sh.tiers.length - 1];
    sh.rings.push({ z: zr, r: t.s * (0.8 + R() * 0.35), rt: t.s * 0.17 + 2, bz: h * 0.025 + 3, col: pick(R, RING_COLS) });
  }
  const top = sh.tiers[sh.tiers.length - 1];
  sh.crown = { kind: opts.crown || wpick(R, { spire: 3, garden: 3, dome: 2, halo: 2, needles: 2, hoop: 2 }), z: top.z1, s: top.s, h: h * (0.1 + R() * 0.12) };
  return sh;
}

function planArcology(R, cx, cy, W, D, H) {
  const A = { kind: 'mega', cx, cy, W, D, podium: { h: H * (0.04 + R() * 0.03), steps: R() < 0.6 ? 2 : 1 }, shafts: [], loops: [], halos: [], hoops: [], domes: [] };
  const z0 = A.podium.h * (A.podium.steps === 2 ? 1.6 : 1);
  const glass = pick(R, SKY_GLASS);
  const core = wpick(R, { mono: 3, twin: 3, triad: 2 });
  A.core = core;
  if (core === 'mono') {
    A.shafts.push(planShaft(R, cx, cy - D * 0.05, W * 0.58, z0, H, { glass }));
  } else if (core === 'twin') {
    const dx = W * 0.26, s = W * 0.36;
    const a = planShaft(R, cx - dx, cy, s, z0, H, { glass });
    const b = planShaft(R, cx + dx, cy, s, z0, H * (0.72 + R() * 0.22), { glass, cyl: a.cyl ? 1 : 0 });
    A.shafts.push(a, b);
    const zTop = Math.min(a.tiers[a.tiers.length - 1].z1, b.tiers[b.tiers.length - 1].z1);
    // a giant hoop threaded through both, and a sky bridge arching between them
    A.hoops.push({ X: cx, Y: cy, z: z0 + (zTop - z0) * (0.55 + R() * 0.2), r: dx * (2.5 + R() * 0.6), rt: s * 0.3 + 3, col: pick(R, RING_COLS) });
    // and sky bridges across the gap
    const nb = 1 + ((R() * 2) | 0);
    for (let i = 0; i < nb; i++) A.loops.push({ a: 0, b: 1, z: z0 + (zTop - z0) * (0.2 + i * 0.22 + R() * 0.08), rise: -dx * 0.08, w: s * 0.16 + 2, col: pick(R, RING_COLS) });
  } else {
    const s = W * 0.3;
    A.shafts.push(
      planShaft(R, cx - W * 0.25, cy - D * 0.16, s, z0, H * (0.7 + R() * 0.2), { glass }),
      planShaft(R, cx + W * 0.25, cy - D * 0.16, s, z0, H * (0.7 + R() * 0.2), { glass }),
      planShaft(R, cx, cy + D * 0.14, s * 1.15, z0, H, { glass }));
    A.halos.push({ X: cx, Y: cy, z: z0 + H * (0.35 + R() * 0.3), r: W * 0.56, rt: W * 0.09 + 2, bz: H * 0.03 + 4, col: pick(R, RING_COLS) });
  }
  const nd = (R() * 4) | 0;
  for (let i = 0; i < nd; i++) {
    const sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1;
    A.domes.push({ X: cx + sx * W * 0.38, Y: cy + sy * D * 0.32, r: W * (0.05 + R() * 0.04) });
  }
  A.shafts.sort((p, q) => p.Y - q.Y); // back to front
  return A;
}

function planTower(R, cx, cy, w, h) {
  return { kind: 'tall', cx, cy, W: w, D: w * 0.8, podium: null, shafts: [planShaft(R, cx, cy, w, 0, h)], loops: [], halos: [], hoops: [], domes: [] };
}

// screen-space bounds of a plan (world units): x0, x1, top, and the light on its highest tip
function planBounds(A) {
  let x0 = A.cx - A.W / 2, x1 = A.cx + A.W / 2, top = A.cy + A.D / 2, light = null;
  const up = (x, y) => { if (y < top) { top = y; light = { x, y }; } };
  for (const sh of A.shafts) {
    const t = sh.tiers[sh.tiers.length - 1], c = sh.crown;
    const ch = c.kind === 'garden' ? c.h * 1.3 : c.kind === 'dome' ? c.s * 0.4 : c.kind === 'hoop' ? c.s * 1.9 : c.h;
    up(sh.X, sh.Y - c.z - ch - (sh.cyl ? 0 : t.s * 0.4));
    for (const r of sh.rings) { x0 = Math.min(x0, sh.X - r.r); x1 = Math.max(x1, sh.X + r.r); }
  }
  for (const h of A.halos) { x0 = Math.min(x0, h.X - h.r); x1 = Math.max(x1, h.X + h.r); }
  for (const h of A.hoops) { x0 = Math.min(x0, h.X - h.r); x1 = Math.max(x1, h.X + h.r); top = Math.min(top, h.Y - h.z - h.r); }
  for (const l of A.loops) { const a = A.shafts[l.a], b = A.shafts[l.b]; if (a && b) top = Math.min(top, Math.min(a.Y, b.Y) - l.z - l.rise - l.w); }
  return { x0, x1, top: top - 4, light };
}

function makeTower(kind, cx, cy, w, d, h, R) {
  const A = kind === 'mega' ? planArcology(R, cx, cy, w, d, h) : planTower(R, cx, cy, w, h);
  const b = planBounds(A);
  return {
    kind, cx, cy, w: A.W, d: A.D, h, plan: A, x0: b.x0, x1: b.x1, yb: cy + A.D / 2, top: b.top, light: b.light,
    seed: (R() * 1e9) | 0, shadow: Math.min(h * 0.22, 260), spr: null, sprR: 0,
  };
}

// ---- painting ------------------------------------------------------------------------------
// A box section: ground footprint w x d centred on (X, Y), from height z0 to z1.
function paintBoxSection(P, sh, X, Y, w, d, z0, z1) {
  const front = Y + d / 2 - z0, hgt = z1 - z0;
  skyBox(P, { wall: sh.glass, glass: true, seed: sh.seed }, X - w / 2, front - hgt - d, w, d, hgt);
}

// A cylinder section: ground circle of radius r centred on (X, Y), z0 to z1.
function paintCylSection(P, sh, X, Y, r, z0, z1, t) {
  const WS = SS(sh.glass), RC = SS('#b8bccb'), R = P.R, fl = Math.max(2, Math.round(R * 1.25));
  const base = Y - z0, topY = Y - z1, style = t ? t.style : 'plain', pitch = t ? t.pitch : 1;
  P.each(X - r, topY, X + r, base + r, (lx, ly, ax, ay) => {
    const nx = (lx - X) / r;
    if (nx < -1 || nx > 1 || ly > base + Math.sqrt(1 - nx * nx) * r) return 0;
    const lit = -nx;
    const zf = base + Math.sqrt(1 - nx * nx) * r - ly; // height of this point of the facade above the section's base
    if (style === 'helix') {
      // a terrace of hanging gardens spiralling up the tower
      const th = Math.asin(nx) / (Math.PI * 2), ph = (((zf / pitch - th) % 1) + 1) % 1;
      if (ph < 0.16) return hash01(ax, ay, 7965) < 0.3 ? SKY_GARDEN.d1 : lit > 0 ? SKY_GARDEN.l1 : SKY_GARDEN.base;
      if (ph < 0.22) return VINE.d1;
    } else if (style === 'terraces') {
      const ph = ((zf / pitch) % 1 + 1) % 1;
      if (ph < 0.12) return hash01(ax, ay, 7965) < 0.3 ? SKY_GARDEN.d1 : SKY_GARDEN.base;
      if (ph < 0.2 && hash01(Math.floor(lx * R), 3, 7966) < 0.5) return VINE.base;
    }
    if (ay % fl === 0) return lit > 0.2 ? WS.d1 : WS.d2; // floor slabs
    if (((ax - ay * 0.6 + (sh.seed % 29)) % 23 + 23) % 23 < 3 && lit > -0.4) return WS.l2; // sky reflection
    return lit > 0.45 ? WS.l1 : lit < -0.5 ? WS.d1 : WS.base;
  });
  P.ellipse(X, topY, r, r, (nx, ny) => nx * nx + ny * ny > 0.7 ? RC.l2 : (nx + ny < -0.4 ? RC.l1 : RC.base));
}

// A hanging garden on the roof of a section, vines trailing down its glass.
function paintGarden(P, sh, X, Y, s, z0, z1) {
  const R = P.R, vw = Math.max(P.px, s / 14), hgt = z1 - z0;
  const leaf = (ax, ay) => { const hv = hash01(ax, ay, 7960); return hv < 0.25 ? SKY_GARDEN.d1 : hv > 0.85 ? SKY_GARDEN.l1 : SKY_GARDEN.base; };
  if (sh.cyl) {
    const r = s / 2, topY = Y - z1;
    P.ellipse(X, topY, r, r, (nx, ny, ax, ay) => leaf(ax, ay));
    P.each(X - r, topY, X + r, topY + r + hgt * 0.35, (lx, ly, ax, ay) => {
      const nx = (lx - X) / r;
      if (nx < -1 || nx > 1) return 0;
      const edge = topY + Math.sqrt(1 - nx * nx) * r, col = Math.floor((lx - X + r) / vw);
      const len = hash01(col, sh.seed & 1023, 7961) * hgt * 0.35;
      return ly >= edge && ly < edge + len ? (hash01(ax, ay, 7962) < 0.3 ? VINE.d1 : VINE.base) : 0;
    });
  } else {
    const w = s, d = s * 0.8, front = Y + d / 2 - z1;
    P.rect(X - w / 2, front - d, w, d, (i, j, iw, ih, ax, ay) => j === ih - 1 ? SKY_GARDEN.d2 : leaf(ax, ay));
    P.each(X - w / 2, front, X + w / 2, front + hgt * 0.35, (lx, ly, ax, ay) => {
      const col = Math.floor((lx - X + w / 2) / vw), len = hash01(col, sh.seed & 1023, 7961) * hgt * 0.35;
      return ly < front + len ? (hash01(ax, ay, 7962) < 0.3 ? VINE.d1 : VINE.base) : 0;
    });
  }
}

// Half of a ring: an annulus around (X, Y) at height z, band bz tall.
// The back half goes behind what it encircles, the front half in front.
function paintRingHalf(P, X, Y, rg, front) {
  const C = SS(rg.col), cy = Y - rg.z, rin = rg.r - rg.rt, step = P.px;
  P.each(X - rg.r, cy - rg.r - rg.bz, X + rg.r, cy + rg.r, (lx, ly) => {
    for (let dz = rg.bz; dz >= 0; dz -= step) {
      const gx = lx - X, gy = ly + dz - cy, d = Math.hypot(gx, gy);
      if (d < rin || d > rg.r) continue;
      if ((gy >= 0) !== front) return 0;
      if (dz > rg.bz - step) return d > rg.r - rg.rt * 0.4 ? C.l2 : C.l1; // top of the band
      return gy > 0 ? (gx > 0 ? C.d2 : C.d1) : C.base;
    }
    return 0;
  });
}

function paintCrown(P, sh) {
  const c = sh.crown, X = sh.X, baseY = sh.Y - c.z - (sh.cyl ? 0 : c.s * 0.4), px = P.px;
  const G = SS(sh.glass);
  const needle = (x, w, h) => P.poly([[x - w / 2, baseY], [x + w / 2, baseY], [x, baseY - h]], (lx) => lx < x ? SPIRE.l1 : SPIRE.d1);
  switch (c.kind) {
    case 'spire': needle(X, Math.max(px * 2, c.s * 0.2), c.h); break;
    case 'needles':
      for (const [o, k] of [[-0.22, 0.7], [0.22, 0.82], [0, 1]]) needle(X + c.s * o, Math.max(px * 2, c.s * 0.12), c.h * k);
      break;
    case 'dome':
      P.ellipse(X, baseY, c.s * 0.42, c.s * 0.38, (nx, ny, ax) => ny > 0 ? 0 : (Math.abs(nx) > 0.85 || ax % Math.max(3, Math.round(c.s * 0.1 * P.R)) === 0) ? G.d1 : (nx < -0.2 && ny < -0.4 ? G.l2 : G.base));
      break;
    case 'garden': { // a glass spire wrapped in terraces of hanging gardens
      const h = c.h * 1.3, r0 = c.s * 0.42, band = Math.max(px * 2, h * 0.11);
      P.poly([[X - r0, baseY], [X + r0, baseY], [X, baseY - h]], (lx, ly, ax, ay) => {
        const k = Math.floor((baseY - ly) / band);
        if (k & 1) return hash01(ax, ay, 7963) < 0.3 ? SKY_GARDEN.d1 : SKY_GARDEN.base;
        return lx < X ? G.l1 : G.d1;
      });
      break;
    }
    case 'hoop': // a big upright ring standing on the roof
      paintHoop(P, { X, Y: sh.Y, z: c.z + c.s * 0.95, r: c.s * 0.95, rt: c.s * 0.2 + px, col: '#f0c15a' });
      break;
    case 'halo': {
      const rg = { z: c.z + c.h * 0.45, r: c.s * 0.75, rt: c.s * 0.12 + px, bz: c.h * 0.08 + px, col: '#f0c15a' };
      paintRingHalf(P, X, sh.Y, rg, false);
      needle(X, Math.max(px * 2, c.s * 0.16), c.h * 1.1);
      paintRingHalf(P, X, sh.Y, rg, true);
      break;
    }
  }
}

// A box section with garden terraces: green bands across the front every pitch.
function paintBoxTerraces(P, sh, X, Y, w, d, z0, z1, pitch) {
  const front = Y + d / 2 - z0;
  P.each(X - w / 2, front - (z1 - z0), X + w / 2, front, (lx, ly, ax, ay) => {
    const ph = (((front - ly) / pitch) % 1 + 1) % 1;
    if (ph < 0.1) return hash01(ax, ay, 7965) < 0.3 ? SKY_GARDEN.d1 : SKY_GARDEN.base;
    if (ph < 0.18 && hash01(Math.floor(lx * P.R), 5, 7966) < 0.5) return VINE.base;
    return 0;
  });
}

// A giant ring standing upright (facing us), threaded through what's behind it.
function paintHoop(P, hp) {
  const C = SS(hp.col), cx = hp.X, cy = hp.Y - hp.z, rin = hp.r - hp.rt;
  P.each(cx - hp.r, cy - hp.r, cx + hp.r, cy + hp.r, (lx, ly) => {
    const d = Math.hypot(lx - cx, ly - cy);
    if (d < rin || d > hp.r) return 0;
    const u = (d - rin) / hp.rt, lit = -((lx - cx) * 0.5 + (ly - cy)) / d;
    return u > 0.75 ? C.d1 : lit > 0.35 ? C.l2 : lit > -0.2 ? C.l1 : C.base;
  });
}

function paintShaft(P, sh) {
  for (const rg of sh.rings) paintRingHalf(P, sh.X, sh.Y, rg, false);
  for (const t of sh.tiers) {
    if (sh.cyl) paintCylSection(P, sh, sh.X, sh.Y, t.s / 2, t.z0, t.z1, t);
    else {
      paintBoxSection(P, sh, sh.X, sh.Y, t.s, t.s * 0.8, t.z0, t.z1);
      if (t.style === 'terraces') paintBoxTerraces(P, sh, sh.X, sh.Y, t.s, t.s * 0.8, t.z0, t.z1, t.pitch);
    }
    if (t.garden) paintGarden(P, sh, sh.X, sh.Y, t.s, t.z0, t.z1);
  }
  paintCrown(P, sh);
  for (const rg of sh.rings) paintRingHalf(P, sh.X, sh.Y, rg, true);
}

function paintLoop(P, A, l) {
  const a = A.shafts[l.a], b = A.shafts[l.b];
  if (!a || !b) return;
  const ax = a.X + a.size * 0.3, bx = b.X - b.size * 0.3, ay = a.Y - l.z, by = b.Y - l.z, C = SS(l.col);
  let px0 = ax, py0 = ay;
  for (let i = 1; i <= 16; i++) {
    const t = i / 16, x = ax + (bx - ax) * t, y = ay + (by - ay) * t - Math.sin(t * Math.PI) * l.rise;
    P.line(px0, py0, x, y, l.w, C.base);
    P.line(px0, py0 - l.w * 0.3, x, y - l.w * 0.3, l.w * 0.3, C.l2);
    px0 = x; py0 = y;
  }
}

function paintPodium(P, A) {
  const pd = A.podium, sh = { glass: '#d8dce6', seed: 1 }, W = A.W, D = A.D;
  paintBoxSection(P, sh, A.cx, A.cy, W, D, 0, pd.h);
  let w = W, d = D, z = pd.h;
  if (pd.steps === 2) { w = W * 0.84; d = D * 0.8; paintBoxSection(P, sh, A.cx, A.cy - D * 0.04, w, d, z, z + pd.h * 0.6); z += pd.h * 0.6; }
  // garden roof with paths
  const front = A.cy + (pd.steps === 2 ? -D * 0.04 : 0) + d / 2 - z;
  P.rect(A.cx - w / 2, front - d, w, d, (i, j, iw, ih, ax, ay) => {
    if (j === ih - 1) return SKY_GARDEN.d2;
    if (Math.abs(i - iw / 2) < Math.max(1, iw * 0.04) || Math.abs(j - ih / 2) < Math.max(1, ih * 0.04)) return pk('#e5d8bb');
    return hash01(ax, ay, 7964) < 0.2 ? SKY_GARDEN.d1 : SKY_GARDEN.base;
  });
  const G = SS('#7fd8ee');
  for (const dm of A.domes) P.ellipse(dm.X, dm.Y - z, dm.r, dm.r * 0.85, (nx, ny) => ny > 0.1 ? 0 : (nx < -0.3 && ny < -0.3 ? G.l2 : Math.abs(nx) > 0.8 ? G.d1 : G.base));
}

function paintTowerSprite(P, t) {
  const A = t.plan;
  P.shadowRect(A.cx + A.W / 2, t.yb - A.D + 1, t.shadow, A.D);
  if (A.podium) paintPodium(P, A);
  for (const hp of A.hoops) paintHoop(P, hp); // behind the shafts it threads through
  for (const h of A.halos) paintRingHalf(P, h.X, h.Y, h, false);
  for (const sh of A.shafts) paintShaft(P, sh);
  for (const h of A.halos) paintRingHalf(P, h.X, h.Y, h, true);
  for (const l of A.loops) paintLoop(P, A, l);
  P.outline(P_OUT);
}

// ---- placement -----------------------------------------------------------------------------
// Generated once per metro: find its downtown cells, put the arcology on the
// densest spot that has room, then scatter supertall towers around it.
function metroSkyline(m) {
  if (m.sky) return m.sky;
  const out = [], one = [m], { SX, SY } = CITY;
  const R0 = m.r * 0.3 + 1100, step = 64, samples = [];
  for (let y = m.y - R0; y <= m.y + R0; y += step) for (let x = m.x - R0; x <= m.x + R0; x += step) {
    const d = cityDensity(x, y, one);
    if (d < 0.66) continue;
    const bi = Math.floor(x / SX), bj = Math.floor(y / SY);
    if (cellZone(bi, bj) === Z_DOWN) samples.push({ x: (bi + 0.5) * SX, y: (bj + 0.5) * SY, d });
  }
  m.sky = out;
  if (!samples.length) return out;
  samples.sort((a, b) => b.d - a.d);
  const R = rng(ihash(Math.round(m.x), Math.round(m.y), 7950));
  const isDown = (x, y) => cellZone(Math.floor(x / SX), Math.floor(y / SY)) === Z_DOWN;
  const fits = (cx, cy, w, d) => isDown(cx, cy) && isDown(cx - w / 2, cy - d / 2) && isDown(cx + w / 2, cy - d / 2) &&
    isDown(cx - w / 2, cy + d / 2) && isDown(cx + w / 2, cy + d / 2);
  for (const c of samples.slice(0, 6)) {
    let w = 220 + R() * 120;
    while (w > 80 && !fits(c.x, c.y, w, w * 0.75)) w *= 0.82;
    if (w > 80) { out.push(makeTower('mega', c.x, c.y, w, w * 0.75, Math.min(800 + R() * 500, w * 6), R)); break; }
  }
  for (const s of samples) {
    if (out.length >= 14) break;
    if (R() < 0.5) continue;
    const tw = 26 + R() * 26, td = tw * 0.8;
    if (out.some(t => Math.abs(t.cx - s.x) < (t.w + tw) / 2 + 24 && Math.abs(t.cy - s.y) < (t.d + td) / 2 + 24)) continue;
    if (!fits(s.x, s.y, tw, td)) continue;
    const k = clamp((s.d - 0.66) / 0.34, 0, 1);
    out.push(makeTower('tall', s.x, s.y, tw, td, 220 + (160 + R() * 280) * (0.5 + k), R));
  }
  out.sort((a, b) => a.yb - b.yb);
  return out;
}

// Towers whose sprite could show in a world rect (they rise far above their base).
// Metros eaten whole take their skyline with them; towers far smaller than the
// player fade out like everything else. Laying out a new metro's skyline is
// slow-ish, so only one is planned per frame.
const SKYLINE_FIT = 1300; // the tallest towers, for the fade-out rule
function skylineInRect(x0, y0, x1, y1) {
  const out = [];
  if (smallFade(SKYLINE_FIT) <= 0) return out;
  let plan = 1;
  for (const m of centresNear(x0 - 3000, y0 - 3000, x1 + 3000, y1 + 4500, true)) { // (towns have no downtown)
    if (GONE.has(m.id)) continue;
    if (m.x + m.r * 0.3 + 1500 < x0 || m.x - m.r * 0.3 - 1500 > x1 || m.y - m.r * 0.3 - 1500 > y1 + 2600 || m.y + m.r * 0.3 + 1500 < y0) continue;
    if (!m.sky && --plan < 0) continue;
    for (const t of metroSkyline(m)) {
      if (t.x1 + t.shadow < x0 || t.x0 > x1 || t.yb < y0 || t.top > y1 || smallFade(t.h) <= 0) continue;
      out.push(t);
    }
  }
  return out;
}

function towerSprite(t, R) {
  if (t.sprR === R) return t.spr;
  const P = new Painter(R, t.x0 - 4, t.top, Math.max(t.x1, t.cx + t.w / 2 + t.shadow) + 2, t.yb + 2);
  paintTowerSprite(P, t);
  t.spr = P.sprite();
  t.sprR = R;
  return t.spr;
}

function drawTower(t, ox, oy, R) {
  const s = towerSprite(t, R), a = smallFade(t.h);
  G.globalAlpha = a;
  G.drawImage(s.cv, s.x - ox, s.y - oy);
  G.globalAlpha = 1;
  if (a < 1) return;
  // aircraft warning light on the very top
  if (t.light && ((T + (t.seed % 7)) % 1.6) < 0.5) {
    G.fillStyle = 'rgba(255,90,70,0.9)';
    G.fillRect(Math.round(t.light.x * R) - ox - 1, Math.round(t.light.y * R) - oy - 1, 3, 3);
  }
}
