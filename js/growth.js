'use strict';
// ---------------------------------------------------------------------------
// Katamari-style growth. Sail into things you are allowed to eat and that are
// not too big for you: they are absorbed and you grow. Grow enough and you
// evolve into the next boat, which can eat bigger things. Growth is also XP:
// each form has level-ups along the way (levelup.js), where you pick skills
// (skills.js) that change the rules below.
//
//   raft  - derelict ship parts floating at sea
//   tug   - + rocks, short piers, rafts and canoes
//   ship  - + sailboats, motorboats, moored boats, buoys and docks
//   carrier - + whole small islands and the birds it is now tall enough to hit
//   sky ship - lifts off: + everything on continent land beneath it (suburbs,
//              industry, farms, forests...), planes and balloons. Mountains
//              and downtown towers stop it.
// ---------------------------------------------------------------------------

// screen: how long (px) the form likes to look; minZoom: the camera never
// zooms out further than this while in that form.
const STAGES = [
  { def: 'raft', len0: 2.3, evolveAt: 4.6, screen: 20, minZoom: 1 },
  { def: 'tug', len0: 8, evolveAt: 20, screen: 22, minZoom: 1 },
  { def: 'ship', len0: 24, evolveAt: 45, screen: 24, minZoom: 1 },
  { def: 'carrier', len0: 55, evolveAt: 160, screen: 44, minZoom: 0.1 },
  { def: 'sky', len0: 200, evolveAt: Infinity, maxLen: 700, screen: 48, minZoom: 0.02 },
];
// first stage that can eat each kind of thing
const EAT_STAGE = {
  part: 0, fish: 0,
  rock: 1, pier: 1, raft: 1, canoe: 1, bigfish: 1,
  buoy: 2, dock: 2, moored: 2, sail: 2, motor: 2,
  island: 3, bird: 3,
  meadow: 4, forest: 4, farm: 4, suburb: 4, midtown: 4, industry: 4, park: 4, plane: 4, balloon: 4,
  drone: 4, airship: 4, cloud: 4, // (clouds only from 30% grown: see weather.js)
  downtown: 5, storm: 5,
};
const GROW_K = 1.35;      // length^2 gained per unit of eaten mass
const FIT_SLACK = 1.15;   // you can eat things up to this many times your length

const GONE = new Set();   // ids of eaten world things (piers, rocks, buoys, parts...)
const absorbing = [];     // eaten things flying into the boat
let lastMouths = [];      // this frame's mouths (see tryCaptures), for the dev hitboxes

// Things much smaller than you stop mattering: they fade out between 8% and
// 4% of your length and can no longer be picked up.
function smallFade(fit) { return clamp((fit / boat.len - 0.04) / 0.04, 0, 1); }

function canEat(kind, fit) {
  return EAT_STAGE[kind] <= boat.stage && fit <= boat.lenTarget * fitSlack() && smallFade(fit) > 0;
}

function setStage(i, len) {
  boat.stage = i;
  boat.len = boat.lenTarget = len || STAGES[i].len0;
  boat.cls = makeClass();
  syncLevelUps();
}

// (x, y): where the food was, for skill effects such as a lucky catch.
function grow(mass, x = boat.x, y = boat.y) {
  const S = STAGES[boat.stage];
  mass *= growthBoost(x, y);
  boat.lenTarget = Math.min(S.maxLen || Infinity, Math.sqrt(boat.lenTarget * boat.lenTarget + GROW_K * mass));
  boat.flash = 0.12;
  checkLevelUps(); // (before evolving, so the old form's level-ups still count)
  if (boat.lenTarget >= S.evolveAt && boat.stage < STAGES.length - 1) evolve();
}

function evolve() {
  setStage(boat.stage + 1);
  if (hullHits(boat.x, boat.y, boat.a)) [boat.x, boat.y] = findWater(boat.x, boat.y, -0.05);
  const L = boat.cls.len;
  sparkle(boat.x, boat.y, 40, L * 0.9, L * 1.6);
  splash(boat.x, boat.y, 14, L);
  boat.flash = 0.6;
}

// Growth toward the next evolution, 0..1, by length (what you see grow).
function growthProgress() {
  const S = STAGES[boat.stage], top = isFinite(S.evolveAt) ? S.evolveAt : S.maxLen;
  return clamp((boat.lenTarget - S.len0) / (top - S.len0), 0, 1);
}

// Sprite + pixel offset from the eaten thing's world point, at zoom RZ.
function relSpr(cv, ox, oy) { return { cv, x: ox, y: oy }; }
function boatRel(s) { return relSpr(s.cv, -s.ax, -s.ay); }
function objRel(spr, wx, wy) { return relSpr(spr.cv, spr.x - wx * RZ, spr.y - wy * RZ); }

// Something gets eaten: remember it, fly its sprite into the boat, grow.
function absorb(id, x, y, mass, spr, quiet) {
  if (id) GONE.add(id);
  if (spr) absorbing.push({ spr, x, y, t: 0, R: RZ });
  if (!quiet) sparkle(x, y, 6, boat.cls.len * 0.2, boat.cls.len * 0.8);
  grow(mass, x, y);
}


// ---- derelict ship parts ---------------------------------------------------------
const PART_TYPES = [
  { t: 'plank', fit: 1.3, mass: 0.42, w: 6 },
  { t: 'barrel', fit: 0.9, mass: 0.5, w: 4 },
  { t: 'crate', fit: 0.85, mass: 0.6, w: 4 },
  { t: 'ring', fit: 0.75, mass: 0.35, w: 3 },
  { t: 'spar', fit: 1.7, mass: 0.4, w: 3 },
  { t: 'wheel', fit: 0.95, mass: 0.45, w: 2 },
  { t: 'oar', fit: 1.5, mass: 0.28, w: 2 },
  { t: 'bottle', fit: 0.45, mass: 0.12, w: 2 },
];
const PART_W = PART_TYPES.reduce((a, p) => a + p.w, 0);
const PART_CELL = 20, WRECK_CELL = 150;
const partCells = new Map();

function makePart(id, x, y, h) {
  if (fieldPoint(x, y) > -0.08) return null;
  let r = h * PART_W, T = PART_TYPES[0];
  for (const p of PART_TYPES) { if (r < p.w) { T = p; break; } r -= p.w; }
  return { id, x, y, t: T.t, fit: T.fit, mass: T.mass, ang: (hash01(x * 7 | 0, y * 7 | 0, 210) * 8) | 0, seed: hash01(x | 0, y | 0, 211) * 6 };
}

// Lone pieces scattered on a fine grid, plus wreck fields of 6-12 pieces.
function partsInCell(kind, cx, cy) {
  const key = kind + cx + ',' + cy;
  let c = partCells.get(key);
  if (c) return c;
  c = [];
  if (kind === 'p') {
    if (hash01(cx, cy, 201) < 0.38) {
      const p = makePart('p' + cx + ',' + cy, (cx + 0.1 + hash01(cx, cy, 202) * 0.8) * PART_CELL, (cy + 0.1 + hash01(cx, cy, 203) * 0.8) * PART_CELL, hash01(cx, cy, 204));
      if (p) c.push(p);
    }
  } else if (hash01(cx, cy, 221) < 0.35) {
    const wx = (cx + 0.2 + hash01(cx, cy, 222) * 0.6) * WRECK_CELL, wy = (cy + 0.2 + hash01(cx, cy, 223) * 0.6) * WRECK_CELL;
    const n = 6 + ((hash01(cx, cy, 224) * 7) | 0);
    for (let k = 0; k < n; k++) {
      const a = hash01(cx * 31 + k, cy, 225) * Math.PI * 2, d = 2 + hash01(cx, cy * 31 + k, 226) * 12;
      const p = makePart('w' + cx + ',' + cy + ',' + k, wx + Math.cos(a) * d, wy + Math.sin(a) * d, hash01(cx + k, cy - k, 227));
      if (p) c.push(p);
    }
  }
  partCells.set(key, c);
  if (partCells.size > 4000) partCells.clear();
  return c;
}

function partsInRect(x0, y0, x1, y1, out = []) {
  for (let cy = Math.floor(y0 / PART_CELL); cy <= Math.floor(y1 / PART_CELL); cy++)
    for (let cx = Math.floor(x0 / PART_CELL); cx <= Math.floor(x1 / PART_CELL); cx++)
      for (const p of partsInCell('p', cx, cy)) if (!GONE.has(p.id) && p.x >= x0 && p.x < x1 && p.y >= y0 && p.y < y1) out.push(p);
  for (let cy = Math.floor((y0 - 16) / WRECK_CELL); cy <= Math.floor((y1 + 16) / WRECK_CELL); cy++)
    for (let cx = Math.floor((x0 - 16) / WRECK_CELL); cx <= Math.floor((x1 + 16) / WRECK_CELL); cx++)
      for (const p of partsInCell('w', cx, cy)) if (!GONE.has(p.id) && p.x >= x0 && p.x < x1 && p.y >= y0 && p.y < y1) out.push(p);
  return out;
}

// Part sprites: painted in world units around the origin, cached per zoom.
const _partSpr = new Map();
function partSprite(t, ang, R) {
  const key = t + ang + ':' + R;
  let s = _partSpr.get(key);
  if (s) return s;
  const P = new Painter(R, -1.2, -1.2, 1.2, 1.2);
  const hi = R >= 3, a = (ang / 8) * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
  const rot = (u, v) => [u * ca - v * sa, u * sa + v * ca];
  const box = (u0, v0, u1, v1) => [rot(u0, v0), rot(u1, v0), rot(u1, v1), rot(u0, v1)];
  const W = SS('#b98d5a'), WL = SS('#d4b07c'), RED = SS('#e0473f'), WHITE = SS('#f7f2e8');
  // a faint ripple where it sits in the water
  P.ellipse(0, 0.1, 0.75, 0.42, pk('#cfeefa', 70), P.s);
  const shade = (lx, ly, S) => (lx * ca + ly * sa < 0) === (sa > 0) ? S.base : S.l1;
  switch (t) {
    case 'plank':
      P.poly(box(-0.62, -0.15, 0.62, 0.15), (lx, ly, ax, ay) => {
        const along = lx * ca + ly * sa, across = -lx * sa + ly * ca;
        if (hi && Math.abs(across) < 0.04) return W.d1;
        return across < 0 ? WL.base : WL.d1;
      });
      if (hi) P.poly(box(0.5, -0.15, 0.65, 0.02), W.d2);
      break;
    case 'barrel':
      P.poly(box(-0.42, -0.26, 0.42, 0.26), (lx, ly) => {
        const along = lx * ca + ly * sa, across = -lx * sa + ly * ca;
        if (Math.abs(Math.abs(along) - 0.24) < 0.06) return pk('#5a5470');
        return across < -0.08 ? SS('#b0703f').l1 : across > 0.12 ? SS('#b0703f').d1 : SS('#b0703f').base;
      });
      break;
    case 'crate':
      P.poly(box(-0.34, -0.34, 0.34, 0.34), (lx, ly) => {
        const u = lx * ca + ly * sa, v = -lx * sa + ly * ca;
        if (Math.abs(u) > 0.27 || Math.abs(v) > 0.27) return W.d1;
        if (hi && (Math.abs(u - v) < 0.06 || Math.abs(u + v) < 0.06)) return W.d1;
        return W.base;
      });
      break;
    case 'ring':
      P.ellipse(0, 0, 0.37, 0.37, (nx, ny) => {
        if (nx * nx + ny * ny < 0.28) return 0;
        return (Math.floor((Math.atan2(ny, nx) + Math.PI) / (Math.PI / 2)) & 1) ? RED.base : WHITE.base;
      });
      break;
    case 'spar': {
      const [x0, y0] = rot(-0.85, 0), [x1, y1] = rot(0.85, 0);
      P.line(x0, y0, x1, y1, 0.17, SS('#8a5a3a').base);
      const [c0, c1, c2] = [rot(-0.3, 0.05), rot(0.35, 0.05), rot(0.05, 0.45)];
      P.poly([c0, c1, c2], WHITE.d1);
      break;
    }
    case 'wheel':
      for (let k = 0; k < 8; k++) {
        const b = (k / 8) * Math.PI * 2 + a;
        P.line(0, 0, Math.cos(b) * 0.48, Math.sin(b) * 0.48, 0.07, W.d2);
      }
      P.ellipse(0, 0, 0.36, 0.36, (nx, ny) => nx * nx + ny * ny > 0.62 ? W.base : 0);
      P.ellipse(0, 0, 0.09, 0.09, W.d2);
      break;
    case 'oar': {
      const [x0, y0] = rot(-0.72, 0), [x1, y1] = rot(0.3, 0);
      P.line(x0, y0, x1, y1, 0.09, WL.base);
      P.poly(box(0.25, -0.12, 0.75, 0.12), WL.l1);
      break;
    }
    default: { // a bottle with a note inside
      P.poly(box(-0.18, -0.07, 0.16, 0.07), (lx, ly) => (-lx * sa + ly * ca) < 0 ? pk('#8fd0a8') : pk('#5fa47c'));
      P.poly(box(0.16, -0.035, 0.24, 0.035), pk('#b98d5a'));
      if (hi) P.poly(box(-0.1, -0.03, 0.08, 0.03), pk('#f7f2e8'));
    }
  }
  P.outline(P_OUT);
  s = P.sprite();
  _partSpr.set(key, s);
  if (_partSpr.size > 600) _partSpr.clear();
  return s;
}

function drawPart(p, ox, oy, R) {
  const a = smallFade(p.fit);
  if (a <= 0) return;
  const s = partSprite(p.t, p.ang, R);
  const bob = Math.sin(T * 2 + p.seed) > 0.4 ? -1 : 0;
  G.globalAlpha = a;
  G.drawImage(s.cv, Math.round(p.x * R) - ox + s.x, Math.round(p.y * R) - oy + s.y + bob);
  G.globalAlpha = 1;
}

// ---- eating -----------------------------------------------------------------------
// How far past the hull things get scooped in.
// (the sky ship's suction reaches further; the Suction skill adds to both)
function eatReach(rb) {
  const base = boat.cls.fly ? rb * 1.2 + boat.cls.len * 0.08 : rb * 1.08 + boat.cls.len * 0.04;
  return base + suctionExtra();
}

// Everything that eats this frame is a "mouth": a capsule from (ax, ay) to
// (bx, by) that takes what comes within r of it. The hull is always first;
// skills add more (escort gulls, the foghorn's ring), which are circles (a = b).
function tryCaptures(dt = 1 / 60) {
  updateSkills(dt);
  const C = boat.cls;
  const [ax, ay, bx, by, rb] = hullCapsule();
  const reach = eatReach(rb);
  const mouths = [{ ax, ay, bx, by, r: reach, dx: Math.cos(boat.a), dy: Math.sin(boat.a) }, ...skillMouths()];
  lastMouths = mouths;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of mouths) {
    x0 = Math.min(x0, m.ax - m.r, m.bx - m.r); x1 = Math.max(x1, m.ax + m.r, m.bx + m.r);
    y0 = Math.min(y0, m.ay - m.r, m.by - m.r); y1 = Math.max(y1, m.ay + m.r, m.by + m.r);
  }
  // within r of any mouth (a point), or touching any mouth (a segment of half-width r)
  const near = (x, y, r) => {
    if (x < x0 - r || x > x1 + r || y < y0 - r || y > y1 + r) return false;
    for (const m of mouths) if (segDist2(x, y, m.ax, m.ay, m.bx, m.by) < (m.r + r) * (m.r + r)) return true;
    return false;
  };
  const touches = (cx, cy, dx, dy, r) => {
    for (const m of mouths) {
      const [px, py, qx, qy] = closestSegSeg(m.ax, m.ay, m.bx, m.by, cx, cy, dx, dy);
      if (Math.hypot(px - qx, py - qy) <= m.r + r) return true;
    }
    return false;
  };
  // floating parts
  for (const p of partsInRect(x0 - 3, y0 - 3, x1 + 3, y1 + 3)) {
    if (!near(p.x, p.y, p.fit * 0.45) || !canEat('part', p.fit)) continue;
    absorb(p.id, p.x, p.y, p.mass, partSprite(p.t, p.ang, RZ));
  }
  // island things
  for (const Ct of visContents) {
    for (const o of Ct.objs) {
      const c = o.capt;
      // beach rocks sit a little way up the sand: give them some extra pull
      if (!c || GONE.has(c.id) || !near(c.x, c.y, c.r + (c.sea ? 0 : 2.5)) || !canEat(c.kind, c.fit)) continue;
      absorb(c.id, c.x, c.y, c.mass, objRel(objSprite(Ct, o, RZ), c.x, c.y));
    }
    for (const b of Ct.dyn.buoys) {
      if (GONE.has(b.id) || !near(b.x, b.y - 0.3, 0.6) || !canEat('buoy', 3)) continue;
      absorb(b.id, b.x, b.y, 6, relSpr(buoySprite(RZ, b.red).cv, buoySprite(RZ, b.red).x, buoySprite(RZ, b.red).y));
    }
    for (const b of Ct.dyn.boats) {
      if (GONE.has(b.id) || !canEat('moored', 12) || !near(b.x, b.y, 6.5)) continue;
      const ca = Math.cos(b.a), sa = Math.sin(b.a);
      if (!touches(b.x - ca * 3.8, b.y - sa * 3.8, b.x + ca * 3.8, b.y + sa * 3.8, 2.7)) continue;
      const def = BOAT_DEFS[(b.kind === 'sail' ? 'sail' : 'motor') + b.v];
      absorb(b.id, b.x, b.y, 60, boatRel(boatSprite(def, RZ, dirIndex(b.a))));
    }
    for (const pi of Ct.pierInfo) {
      if (GONE.has(pi.id) || !canEat(pi.kind, pi.fit)) continue;
      let hit = false;
      for (const m of mouths) {
        for (const r of pi.rects) {
          for (let k = 0; k <= 4 && !hit; k++) {
            const sx = m.ax + (m.bx - m.ax) * k / 4, sy = m.ay + (m.by - m.ay) * k / 4;
            const dx = Math.max(r.x - sx, 0, sx - (r.x + r.w)), dy = Math.max(r.y - sy, 0, sy - (r.y + r.h));
            if (dx * dx + dy * dy < m.r * m.r) hit = true;
          }
        }
        if (hit) break;
      }
      if (!hit) continue;
      // the pier comes apart plank by plank
      for (const r of pi.rects) {
        const n = Math.max(2, Math.round((r.w + r.h) / 3));
        for (let k = 0; k < n; k++) {
          const x = r.x + r.w * (r.w > r.h ? (k + 0.5) / n : 0.5), y = r.y + r.h * (r.w > r.h ? 0.5 : (k + 0.5) / n);
          absorbing.push({ spr: partSprite('plank', (k * 3) % 8, RZ), x, y, t: -k * 0.04, R: RZ });
        }
        invalidateChunks(r.x - 2, r.y - 2, r.x + r.w + 2, r.y + r.h + 3);
      }
      absorb(pi.id, pi.rects[0].x, pi.rects[0].y, pi.mass, null);
    }
  }
  captureFish(near, touches);
  if (boat.stage >= EAT_STAGE.island) captureIslands(mouths);
  if (boat.stage >= EAT_STAGE.bird) {
    for (let i = gulls.length - 1; i >= 0; i--) {
      const g = gulls[i];
      if (!near(g.x, g.y, 1)) continue;
      const span = clamp(Math.round(RZ * 1.4), 7, 15), s = gullSprites(span)[1];
      absorb(null, g.x, g.y, 2, relSpr(s.cv, s.x - (span >> 1), s.y - g.z * GH));
      gulls.splice(i, 1);
    }
  }
  if (C.fly) {
    for (const m of mouths) {
      const n = captureCells(m, m.landBudget === undefined ? Infinity : m.landBudget, m.rin || 0);
      if (m.landBudget !== undefined) m.ateCells(n);
    }
    captureSky(near);
    captureWeather(near, x0, y0, x1, y1);
    suctionField(dt, ax, ay, bx, by, reach);
    // over the sea it drinks the water too (slowly: islands and land are the real meal)
    if (terrainAt(boat.x, boat.y) <= T_SURF) {
      boat.lenTarget = Math.min(STAGES[boat.stage].maxLen || Infinity, boat.lenTarget * Math.sqrt(1 + 0.0008 * dt));
      checkLevelUps();
    }
  }
  // NPC craft
  for (let i = npcs.length - 1; i >= 0; i--) {
    const n = npcs[i];
    if (!canEat(n.kind, n.len)) continue;
    const [cx, cy, dx, dy] = npcSegment(n);
    if (!touches(cx, cy, dx, dy, n.beam * 0.48)) continue;
    npcs.splice(i, 1);
    absorb(null, n.x, n.y, n.mass, boatRel(boatSprite(n.def, RZ, dirIndex(n.a))));
  }
}

// ---- the sky ship hoovers the land -------------------------------------------------
// Every continent cell (a block and its streets) whose centre passes within
// reach of a mouth is eaten, unless it is still too big (downtown). The
// ground underneath turns to bare earth, painted straight into the chunks.
// At most `budget` cells are taken, and cells closer than rin are skipped
// (the foghorn's ring only looks at the band it has just swept). Returns the
// number of cells eaten.
function captureCells(m, budget = Infinity, rin = 0) {
  const { SX, SY } = CITY, { ax, ay, bx, by } = m, reach = m.r;
  const x0 = Math.min(ax, bx) - reach, x1 = Math.max(ax, bx) + reach, y0 = Math.min(ay, by) - reach, y1 = Math.max(ay, by) + reach;
  if (budget <= 0 || !continentNear(x0, y0, x1, y1)) return 0;
  const r2 = reach * reach, rin2 = rin * rin;
  let mass = 0, g = null, n = 0;
  for (let bj = Math.floor(y0 / SY); bj <= Math.floor(y1 / SY) && n < budget; bj++) {
    const cy = (bj + 0.5) * SY;
    for (let bi = Math.floor(x0 / SX); bi <= Math.floor(x1 / SX); bi++) {
      const cx = (bi + 0.5) * SX;
      const d2 = segDist2(cx, cy, ax, ay, bx, by);
      if (d2 > r2 || d2 < rin2) continue;
      const k = cellKey(bi, bj);
      if (EATEN.has(k)) continue;
      const z = cellZone(bi, bj), E = z && CELL_EAT[z];
      if (!E || EAT_STAGE[E.kind] > boat.stage) continue;
      // everything a mouth tears up this frame shares one gouge: its track right
      // now, with its chevrons at a fresh phase (straight runs would otherwise
      // line up). The foghorn leaves a round crater rippled with rings.
      if (!g) g = m.round ? { x: ax, y: ay, round: true, hw: reach, per: Math.max(SX * 2, reach * 0.16), ph: Math.random() }
        : { x: ax, y: ay, dx: m.dx, dy: m.dy, hw: reach, per: reach * 0.6, ph: Math.random() };
      EATEN.set(k, g);
      patchEatenCell(bi, bj, g);
      mass += E.mass;
      ripCell(z, cx, cy);
      if (++n >= budget) break;
    }
  }
  if (mass > 0) grow(mass);
  return n;
}

// ---- the carrier mows down islands ------------------------------------------------
// The hull probes, pushed out a little: any land they touch belongs to an island.
// The sky ship takes every island under or near its hull. The skills' mouths
// (escort gulls, the foghorn) take islands whose middle they reach.
function captureIslands(mouths) {
  const reach = mouths[0].r;
  const eat = I => {
    const fit = 2 * I.Rmax * 0.85;
    if (!canEat('island', fit)) return;
    const spr = islandSnapshot(I);
    GONE.add(I.id);
    I.content = null;
    invalidateChunks(I.cx - I.Rinf, I.cy - I.Rinf, I.cx + I.Rinf, I.cy + I.Rinf);
    absorb(null, I.cx, I.cy, I.Rmax * I.Rmax * (boat.cls.fly ? 0.24 : 0.35), spr); // the sky ship sweeps up so many: worth less each
    sparkle(I.cx, I.cy, 30, I.Rmax, I.Rmax * 1.5);
    splash(I.cx, I.cy, 16, I.Rmax);
    if (boat.cls.fly) ripIsland(I);
  };
  const around = (m, k, pad) => {
    for (const I of islandsNear(Math.min(m.ax, m.bx) - pad, Math.min(m.ay, m.by) - pad, Math.max(m.ax, m.bx) + pad, Math.max(m.ay, m.by) + pad)) {
      const r = m.r * k + I.Rmax * 0.6;
      if (!GONE.has(I.id) && segDist2(I.cx, I.cy, m.ax, m.ay, m.bx, m.by) < r * r) eat(I);
    }
  };
  for (let i = 1; i < mouths.length; i++) around(mouths[i], 1, mouths[i].r + 90);
  if (boat.cls.fly) { around(mouths[0], 1.15, reach * 1.2 + 90); return; }
  // (the probes reach as far past the hull as Suction pulls)
  const C = boat.cls, ca = Math.cos(boat.a), sa = Math.sin(boat.a), k = 1.12, ext = suctionExtra();
  for (const [u, v] of C.probes) {
    const d = Math.hypot(u, v) || 1, f = k + ext / d;
    const x = boat.x + (u * ca - v * sa) * f, y = boat.y + (u * sa + v * ca) * f;
    if (fieldPoint(x, y) <= -0.02 || !F_isl || GONE.has(F_isl.id)) continue;
    eat(F_isl);
  }
}

// Cut the island out of the last frame (land plus its surf), for the fly-in.
let lastView = null;
function islandSnapshot(I) {
  if (!lastView || zoomTr) return null;
  const { ox, oy, R } = lastView;
  const r = I.Rmax + 4;
  const sx0 = clamp(Math.floor((I.cx - r) * R - ox), 0, VW), sy0 = clamp(Math.floor((I.cy - r) * R - oy), 0, VH);
  const sx1 = clamp(Math.ceil((I.cx + r) * R - ox), 0, VW), sy1 = clamp(Math.ceil((I.cy + r) * R - oy), 0, VH);
  const w = sx1 - sx0, h = sy1 - sy0;
  if (w < 1 || h < 1) return null;
  const img = ctx.getImageData(sx0, sy0, w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const wx = (sx0 + i + ox + 0.5) / R, wy = (sy0 + j + oy + 0.5) / R;
    if (islandF(I, wx, wy) < -0.12) img.data[(j * w + i) * 4 + 3] = 0;
  }
  const cv = makeCanvas(w, h);
  cv.getContext('2d').putImageData(img, 0, 0);
  return relSpr(cv, sx0 + ox - I.cx * R, sy0 + oy - I.cy * R);
}

function updateAbsorbing(dt) {
  for (let i = absorbing.length - 1; i >= 0; i--) {
    absorbing[i].t += dt / 0.4;
    if (absorbing[i].t >= 1) absorbing.splice(i, 1);
  }
}

function drawAbsorbing(ox, oy, R) {
  for (const a of absorbing) {
    if (a.t < 0) continue;
    const e = a.t * a.t;
    let x = a.x + (boat.x - a.x) * e, y = a.y + (boat.y - boat.alt - a.y) * e - Math.sin(a.t * Math.PI) * boat.cls.len * 0.3;
    if (boat.cls.fly) { // spiral up into the sky ship, turning about it like the debris
      if (a.dx === undefined) { a.dx = a.x - boat.x; a.dy = a.y - boat.y; }
      const th = 1.6 * a.t, c = Math.cos(th), s = Math.sin(th), k = 1 - e;
      x = boat.x + (a.dx * c - a.dy * s) * k; y = boat.y + (a.dx * s + a.dy * c) * k - (boat.alt + 4 * boat.cls.s) * Math.pow(a.t, 0.8);
    }
    G.globalAlpha = 1 - a.t * 0.6;
    const sc = R / a.R;
    if (a.spr.cv.width) G.drawImage(a.spr.cv, Math.round(x * R) - ox + Math.round(a.spr.x * sc), Math.round(y * R) - oy + Math.round(a.spr.y * sc), Math.round(a.spr.cv.width * sc), Math.round(a.spr.cv.height * sc));
  }
  G.globalAlpha = 1;
}

// One pixel tall along the bottom edge: how close you are to evolving.
function drawGrowthBar() {
  const dpr = window.devicePixelRatio || 1;
  const visW = (innerWidth * dpr) / SCALE, row = Math.floor((innerHeight * dpr) / SCALE) - 1;
  const w = Math.round(visW * growthProgress());
  if (w <= 0) return;
  ctx.fillStyle = boat.flash > 0 ? '#ffffff' : '#ffd86a';
  ctx.fillRect(0, row, w, 1);
}
