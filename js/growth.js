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
//   floating island - flies over it all: gouges a trench through lowland, and
//              swallows whole cities and mountain massifs that fit (isle.js)
//   planetoid - in orbit (its own realm, in km: space.js), rolling the planet
//              under it: its cities, volcanoes, hurricanes, satellites
//              (surface.js), continents and pieces of ice cap; then it falls
//              in, crushed into a ball of iron
// From here on it's 3D:
//   wrecking ball - tunnels through the planet, eating it from the inside
//              (wreck.js), then the moon, and the planet shatters
//   wrecking ball, in the star system - moons, planets, swarms of rock, the
//              giants, and the impossibly huge Sun, which it punches into and
//              collapses into a black hole (sol.js)
//   black hole - eats the spiral arms of a galaxy, merges with the black hole
//              at its core and swallows the rest (hole.js)
//   the end    - the black hole loose in the cosmic web, the whole universe,
//              which it swallows; then a new world (web.js)
// ---------------------------------------------------------------------------

// screen: how long (px) the form likes to look; minZoom: the camera never
// zooms out further than this while in that form.
const STAGES = [
  { def: 'raft', pace: 0.7, par: 175, len0: 2.3, evolveAt: 4.6, screen: 20, minZoom: 1 },
  { def: 'tug', pace: 0.87, par: 160, len0: 8, evolveAt: 20, screen: 22, minZoom: 1 },
  { def: 'ship', pace: 1, par: 145, len0: 24, evolveAt: 45, screen: 24, minZoom: 1 },
  { def: 'carrier', pace: 0.8, par: 125, len0: 55, evolveAt: 160, screen: 44, minZoom: 0.1 },
  { def: 'sky', pace: 1.45, par: 112, len0: 200, evolveAt: 700, screen: 48, minZoom: 0.02 },
  { def: 'isle', pace: 1, par: 95, len0: 1200, evolveAt: Infinity, maxLen: 18000, screen: 52, minZoom: 0.002, finale: 'moon' },
  // (lengths in km from here on: the orbit realm has its own units)
  { def: 'planetoid', pace: 1.25, par: 66, len0: 25, evolveAt: Infinity, maxLen: 120, screen: 40, minZoom: () => planetoidMinZoom(), finale: 'drop' },
  // the wrecking ball: the planet in 3D, tunnelled through (wreck.js); still km
  { def: 'wreck', pace: 1, par: 50, len0: 12, evolveAt: Infinity, maxLen: 140, screen: 40, minZoom: 1e-9, finale: 'shatter' },
  // the wrecking ball in the star system, growing by orders of magnitude (sol.js); still km
  { def: 'sol', pace: 1, par: 42, len0: 140, evolveAt: Infinity, maxLen: 10500, screen: 40, minZoom: 1e-9, finale: 'collapse', log: true },
  // (light-years from here on) the black hole, eating the galaxy in 3D (hole.js)
  { def: 'hole', pace: 1, par: 35, len0: 300, evolveAt: Infinity, maxLen: 9000, screen: 40, minZoom: 1e-9, finale: 'merge', log: true },
  // (millions of light-years from here on) the end: the black hole loose in the cosmic web, in 3D (web.js)
  { def: 'end', len0: 800, evolveAt: Infinity, maxLen: 36000, screen: 40, minZoom: 1e-9, finale: 'end', log: true },
];
// (a stage with a finale plays it at full size and evolves when it ends: the moon passing
// (planet.js), the drop into the planet (space.js), the planet shattering (wreck.js), the
// collapse (sol.js), the merger (hole.js); the end's implodes and starts a new world (web.js). log: progress counts in doublings, not length)
// The run's times fall from stage to stage: a slow start, each form quicker than the last, and the
// three before the end over in a rush. pace: what this form's food is worth, against its mass. par:
// how long the stage should take, near enough (s): fall behind it (a sparse corner of the sea) and
// what you eat is worth more and more, up to PACE_MAX times; run ahead and it's worth a little less,
// down to PACE_MIN (not with powerups on: skills are meant to put you ahead).
const PACE_MAX = 10, PACE_MIN = 0.45, PACE_UP = 6, PACE_DOWN = 1.6;
let stageT = 0; // how long you've been in this form (s)
function paceBoost() {
  const S = STAGES[boat.stage];
  if (!S.par) return 1;
  const behind = stageT / S.par - growthProgress();
  return S.pace * (behind > 0 ? Math.min(PACE_MAX, 1 + PACE_UP * behind) : POWERUPS.on ? 1 : Math.max(PACE_MIN, 1 + PACE_DOWN * behind));
}
// first stage that can eat each kind of thing
const EAT_STAGE = {
  part: 0, fish: 0,
  rock: 1, pier: 1, raft: 1, canoe: 1, kayak: 1, bigfish: 1,
  buoy: 2, dock: 2, moored: 2, sail: 2, motor: 2,
  island: 3, bird: 3,
  meadow: 4, forest: 4, farm: 4, suburb: 4, midtown: 4, industry: 4, park: 4, plane: 4, balloon: 4,
  drone: 4, airship: 4, cloud: 4, // (clouds only from 30% grown: see weather.js)
  downtown: 5, storm: 5, city: 5, massif: 5,
  hurricane: 6, continent: 6, icecap: 6, station: 6, asteroid: 6,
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
  const from = (boat.cls && boat.cls.space) || '';
  boat.stage = i;
  stageT = 0;
  boat.len = boat.lenTarget = len || STAGES[i].len0;
  boat.cls = makeClass();
  syncLevelUps(); // (a new form starts its own level-ups)
  // crossing between realms: the world, orbit ('orbit'), the planet in 3D ('core'), the star system
  // ('sol'), the galaxy ('galaxy'), the end ('web')
  const to = boat.cls.space || '';
  if (from === to) return;
  if (from === 'orbit') spaceLeave(to);
  if (from === 'core') wreckLeave();
  if (from === 'sol') solLeave();
  if (from === 'galaxy') holeLeave();
  if (from === 'web') webLeave();
  if (to === 'orbit') { if (from === 'core' || from === 'sol') spaceResume(); else spaceEnter(boat.x, boat.y); }
  if (to === 'core') wreckEnter();
  if (to === 'sol') solEnter();
  if (to === 'galaxy') holeEnter();
  if (to === 'web') webEnter();
}

// how: undefined for a pickup (it counts toward the combo, and the combo multiplies it),
// 'flow' for continuous eating (a trench, the hoover, a nebula drunk, the planet rolled up:
// no combo, or it would never lapse), 'raw' for set pieces (no combo either way, and no
// skills). (x, y): where the food was, for skill effects such as a lucky catch.
function grow(mass, how, x = boat.x, y = boat.y) {
  const S = STAGES[boat.stage];
  if (!how) { comboHit(); mass *= COMBO.mult; }
  if (how !== 'raw') mass *= growthBoost(x, y) * paceBoost();
  boat.lenTarget = Math.min(S.maxLen || Infinity, Math.sqrt(boat.lenTarget * boat.lenTarget + GROW_K * mass));
  boat.flash = 0.12;
  checkLevelUps(); // (before evolving, so the old form's level-ups still count)
  if (boat.lenTarget >= S.evolveAt && boat.stage < STAGES.length - 1 && !S.finale) evolve();
}

// ---- the combo: eat in quick succession and each pickup is worth more ------------------------
// Each pickup within the combo window of the last adds to the streak (pickups in the same
// instant, like a whole school of fish, count once per COMBO_MERGE s); the multiplier climbs
// 10% a step to its cap. The Feeding Frenzy skill widens the window and raises the cap.
const COMBO = { n: 0, t: 99, mult: 1, pop: 0, best: 0 };
const COMBO_WIN = 1.8, COMBO_MERGE = 0.12, COMBO_STEP = 0.1, COMBO_MAX = 2;
function comboHit() {
  if (COMBO.t < COMBO_MERGE && COMBO.n) { COMBO.t = 0; return; }
  COMBO.n = COMBO.t < comboWin() ? COMBO.n + 1 : 1;
  COMBO.t = 0;
  const m = Math.min(comboMax(), 1 + (COMBO.n - 1) * COMBO_STEP);
  if (m > COMBO.mult + 1e-6) COMBO.pop = 0.5;
  COMBO.mult = m;
  COMBO.best = Math.max(COMBO.best, m);
}
function updateCombo(dt) {
  COMBO.t += dt;
  COMBO.pop = Math.max(0, COMBO.pop - dt);
  if (COMBO.t > comboWin()) { COMBO.n = 0; COMBO.mult = 1; }
}

function evolve() {
  setStage(boat.stage + 1);
  if (boat.cls.def === 'isle') isleBorn();
  if (hullHits(boat.x, boat.y, boat.a)) [boat.x, boat.y] = findWater(boat.x, boat.y, -0.05);
  const L = boat.cls.len;
  sparkle(boat.x, boat.y, 40, L * 0.9, L * 1.6);
  splash(boat.x, boat.y, 14, L);
  boat.flash = 0.6;
}

// Growth toward the next evolution, 0..1, by length (what you see grow). A form that grows by
// orders of magnitude (log: true) measures it in doublings instead, so the bar moves steadily.
function growthProgress() {
  const S = STAGES[boat.stage], top = isFinite(S.evolveAt) ? S.evolveAt : S.maxLen;
  if (S.log) return clamp(Math.log(boat.lenTarget / S.len0) / Math.log(top / S.len0), 0, 1);
  return clamp((boat.lenTarget - S.len0) / (top - S.len0), 0, 1);
}
// The length at progress f (the other way round).
function lenAtProgress(f, S = STAGES[boat.stage]) {
  const top = isFinite(S.evolveAt) ? S.evolveAt : S.maxLen;
  return S.log ? S.len0 * Math.pow(top / S.len0, f) : S.len0 + (top - S.len0) * f;
}

// Sprite + pixel offset from the eaten thing's world point, at zoom RZ.
function relSpr(cv, ox, oy) { return { cv, x: ox, y: oy }; }
function boatRel(s) { return relSpr(s.cv, -s.ax, -s.ay); }
function objRel(spr, wx, wy) { return relSpr(spr.cv, spr.x - wx * RZ, spr.y - wy * RZ); }

// Something gets eaten: remember it, fly its sprite into the boat, grow.
function absorb(id, x, y, mass, spr, quiet) {
  if (id) GONE.add(id);
  if (spr) absorbing.push({ spr, x, y, t: 0, R: RZ, pull: magnetPulled(x, y) });
  if (!quiet) sparkle(x, y, 6, boat.cls.len * 0.2, boat.cls.len * 0.8);
  grow(mass, undefined, x, y);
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
// Pieces a hull has shoved aside: where each one is now and how it's drifting, by id (so it keeps its
// place when its cell drops out of the cache and is made again).
const PART_MOVED = new Map();
const PART_DRAG = 1.6;   // how fast a shoved piece slows in the water (1/s)
const PART_SHOVE = 0.7;  // how much of the hull's speed it takes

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
      if (p) c.push(partPlaced(p));
    }
  } else if (hash01(cx, cy, 221) < 0.35) {
    const wx = (cx + 0.2 + hash01(cx, cy, 222) * 0.6) * WRECK_CELL, wy = (cy + 0.2 + hash01(cx, cy, 223) * 0.6) * WRECK_CELL;
    const n = 6 + ((hash01(cx, cy, 224) * 7) | 0);
    for (let k = 0; k < n; k++) {
      const a = hash01(cx * 31 + k, cy, 225) * Math.PI * 2, d = 2 + hash01(cx, cy * 31 + k, 226) * 12;
      const p = makePart('w' + cx + ',' + cy + ',' + k, wx + Math.cos(a) * d, wy + Math.sin(a) * d, hash01(cx + k, cy - k, 227));
      if (p) c.push(partPlaced(p));
    }
  }
  partCells.set(key, c);
  if (partCells.size > 4000) partCells.clear();
  return c;
}

// (a piece that's been shoved may have drifted out of its own cell, so those come from PART_MOVED)
function partsInRect(x0, y0, x1, y1, out = []) {
  const keep = p => !GONE.has(p.id) && !PART_MOVED.has(p.id) && p.x >= x0 && p.x < x1 && p.y >= y0 && p.y < y1;
  for (let cy = Math.floor(y0 / PART_CELL); cy <= Math.floor(y1 / PART_CELL); cy++)
    for (let cx = Math.floor(x0 / PART_CELL); cx <= Math.floor(x1 / PART_CELL); cx++)
      for (const p of partsInCell('p', cx, cy)) if (keep(p)) out.push(p);
  for (let cy = Math.floor((y0 - 16) / WRECK_CELL); cy <= Math.floor((y1 + 16) / WRECK_CELL); cy++)
    for (let cx = Math.floor((x0 - 16) / WRECK_CELL); cx <= Math.floor((x1 + 16) / WRECK_CELL); cx++)
      for (const p of partsInCell('w', cx, cy)) if (keep(p)) out.push(p);
  for (const m of PART_MOVED.values()) { const p = m.p; if (!GONE.has(p.id) && p.x >= x0 && p.x < x1 && p.y >= y0 && p.y < y1) out.push(p); }
  return out;
}

// A piece as made, moved to wherever it was last shoved.
function partPlaced(p) {
  const m = PART_MOVED.get(p.id);
  if (m) { p.x = m.x; p.y = m.y; p.ang = m.ang; m.p = p; }
  return p;
}
const partRadius = p => 0.2 + p.fit * 0.22;

// Hulls shove the floating pieces aside, so nothing sails through them: the boats about (and the
// kayaks' flotillas), and you, for the pieces you can't eat yet. A shoved
// piece takes some of the hull's way, turns a little, and drifts to a stop.
function shoveParts(dt) {
  if (smallFade(1.7) > 0) {
    const hulls = [];
    for (const n of npcs) hulls.push([...npcSegment(n), n.beam * 0.48, Math.cos(n.a) * n.spd, Math.sin(n.a) * n.spd, false]);
    if (!boat.cls.fly && !boat.cls.space) hulls.push([...hullCapsule(), boat.vx, boat.vy, true]);
    for (const [ax, ay, bx, by, rb, hvx, hvy, you] of hulls) {
      const r = rb + 1.2;
      for (const p of partsInRect(Math.min(ax, bx) - r, Math.min(ay, by) - r, Math.max(ax, bx) + r, Math.max(ay, by) + r)) {
        if (you && canEat('part', p.fit)) continue; // (that one's food: it goes in, not aside)
        const minD = rb + partRadius(p);
        if (segDist2(p.x, p.y, ax, ay, bx, by) >= minD * minD) continue;
        // out from the nearest point along the hull (dead centre: off to one side)
        const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L > 1e-9 ? clamp(((p.x - ax) * dx + (p.y - ay) * dy) / L, 0, 1) : 0;
        let nx = p.x - (ax + dx * t), ny = p.y - (ay + dy * t), d = Math.hypot(nx, ny);
        if (d < 1e-6) { nx = -dy; ny = dx; d = Math.hypot(nx, ny); if (d < 1e-6) { nx = 1; ny = 0; d = 1; } }
        nx /= d; ny /= d;
        const pen = minD - Math.min(d, minD), x = p.x + nx * pen, y = p.y + ny * pen;
        if (fieldPoint(x, y) > -0.06) continue; // (not up the beach)
        let m = PART_MOVED.get(p.id);
        if (!m) PART_MOVED.set(p.id, m = { x: p.x, y: p.y, vx: 0, vy: 0, ang: p.ang, turned: -9, p });
        m.p = p; m.x = p.x = x; m.y = p.y = y;
        m.vx = hvx * PART_SHOVE + nx * 0.5; m.vy = hvy * PART_SHOVE + ny * 0.5;
        if (T - m.turned > 0.5) { m.ang = p.ang = (p.ang + ((dx * ny - dy * nx) > 0 ? 1 : 7)) % 8; m.turned = T; }
      }
    }
  }
  // drifting to a stop, and never up the beach
  const k = Math.exp(-dt * PART_DRAG);
  for (const [id, m] of PART_MOVED) {
    if (GONE.has(id)) { PART_MOVED.delete(id); continue; }
    if (m.vx * m.vx + m.vy * m.vy < 1e-4) { m.vx = m.vy = 0; continue; }
    m.vx *= k; m.vy *= k;
    const x = m.x + m.vx * dt, y = m.y + m.vy * dt;
    if (fieldPoint(x, y) > -0.06) { m.vx = m.vy = 0; continue; }
    m.x = x; m.y = y;
    if (m.p) { m.p.x = x; m.p.y = y; }
  }
  if (PART_MOVED.size > 3000) for (const id of PART_MOVED.keys()) { PART_MOVED.delete(id); if (PART_MOVED.size < 2000) break; }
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
// A mouth's pull reaches further for pickups (near, touches) but not for the
// ground it tears up (captureCells, captureIslands): the Suction skill's magnet.
function tryCaptures(dt = 1 / 60) {
  updateSkills(dt);
  const C = boat.cls;
  if (C.space) { ({ orbit: captureSpace, galaxy: () => 0, core: () => 0, sol: () => 0, web: () => 0 })[C.space](dt); return; } // (the wrecking ball eats as it moves: wreck.js)
  const [ax, ay, bx, by, rb] = hullCapsule();
  const reach = eatReach(rb);
  const mouths = [{ ax, ay, bx, by, r: reach, pull: reach + magnetExtra(), dx: Math.cos(boat.a), dy: Math.sin(boat.a) }, ...skillMouths()];
  lastMouths = mouths;
  for (const m of mouths) if (!m.pull) m.pull = m.r;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of mouths) {
    x0 = Math.min(x0, m.ax - m.pull, m.bx - m.pull); x1 = Math.max(x1, m.ax + m.pull, m.bx + m.pull);
    y0 = Math.min(y0, m.ay - m.pull, m.by - m.pull); y1 = Math.max(y1, m.ay + m.pull, m.by + m.pull);
  }
  // within pull of any mouth (a point), or touching any mouth (a segment of half-width r)
  const near = (x, y, r) => {
    if (x < x0 - r || x > x1 + r || y < y0 - r || y > y1 + r) return false;
    for (const m of mouths) if (segDist2(x, y, m.ax, m.ay, m.bx, m.by) < (m.pull + r) * (m.pull + r)) return true;
    return false;
  };
  const touches = (cx, cy, dx, dy, r) => {
    for (const m of mouths) {
      const [px, py, qx, qy] = closestSegSeg(m.ax, m.ay, m.bx, m.by, cx, cy, dx, dy);
      if (Math.hypot(px - qx, py - qy) <= m.pull + r) return true;
    }
    return false;
  };
  // floating parts (long gone once you're big)
  if (smallFade(1.7) > 0) for (const p of partsInRect(x0 - 3, y0 - 3, x1 + 3, y1 + 3)) {
    if (!near(p.x, p.y, p.fit * 0.45) || !canEat('part', p.fit)) continue;
    absorb(p.id, p.x, p.y, p.mass, partSprite(p.t, p.ang, RZ));
    ate('part', p.x, p.y, { id: p.id, sub: p.t });
  }
  // island things
  for (const Ct of visContents) {
    for (const o of Ct.objs) {
      const c = o.capt;
      // beach rocks sit a little way up the sand: give them some extra pull
      if (!c || GONE.has(c.id) || !near(c.x, c.y, c.r + (c.sea ? 0 : 2.5)) || !canEat(c.kind, c.fit)) continue;
      absorb(c.id, c.x, c.y, c.mass, objRel(objSprite(Ct, o, RZ), c.x, c.y));
      ate(c.kind, c.x, c.y, { id: c.id, sea: c.sea });
    }
    for (const b of Ct.dyn.buoys) {
      if (GONE.has(b.id) || !near(b.x, b.y - 0.3, 0.6) || !canEat('buoy', 3)) continue;
      absorb(b.id, b.x, b.y, 6, relSpr(buoySprite(RZ, b.red).cv, buoySprite(RZ, b.red).x, buoySprite(RZ, b.red).y));
      ate('buoy', b.x, b.y, { id: b.id });
    }
    for (const b of Ct.dyn.boats) {
      if (GONE.has(b.id) || !canEat('moored', 12) || !near(b.x, b.y, 6.5)) continue;
      const ca = Math.cos(b.a), sa = Math.sin(b.a);
      if (!touches(b.x - ca * 3.8, b.y - sa * 3.8, b.x + ca * 3.8, b.y + sa * 3.8, 2.7)) continue;
      const def = BOAT_DEFS[(b.kind === 'sail' ? 'sail' : 'motor') + b.v];
      absorb(b.id, b.x, b.y, 60, boatRel(boatSprite(def, RZ, dirIndex(b.a))));
      ate('moored', b.x, b.y, { id: b.id, sub: b.kind === 'sail' ? 'sail' : 'motor' });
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
      ate(pi.kind === 'dock' ? 'dock' : 'pier', pi.rects[0].x, pi.rects[0].y, { id: pi.id });
    }
  }
  captureFish(near, touches);
  if (boat.stage >= EAT_STAGE.island && smallFade(ISLAND_FIT_MAX) > 0 && RZ >= ISLAND_TERRAIN_R) captureIslands(mouths);
  if (boat.stage >= EAT_STAGE.bird) {
    for (let i = gulls.length - 1; i >= 0; i--) {
      const g = gulls[i];
      if (!near(g.x, g.y, 1)) continue;
      const span = clamp(Math.round(RZ * 1.4), 7, 15), s = gullSprites(span)[1];
      absorb(null, g.x, g.y, 2, relSpr(s.cv, s.x - (span >> 1), s.y - g.z * GH));
      ate('bird', g.x, g.y);
      gulls.splice(i, 1);
    }
  }
  if (C.fly) {
    if (C.def === 'isle') { captureLand(ax, ay, bx, by, reach, dt); captureStorms(near); }
    else for (const m of mouths) {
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
    ate(n.kind, n.x, n.y);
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
      ate('cell', cx, cy, { id: k, zone: E.kind });
      if (++n >= budget) break;
    }
  }
  if (mass > 0) grow(mass, 'flow');
  return n;
}

// ---- the carrier mows down islands ------------------------------------------------
// What an island is worth, times its radius squared, to the carrier and to the sky ship (which
// sweeps up so many that each is worth less: land is its real meal).
const ISLE_WORTH = 0.35, ISLE_WORTH_SKY = 0.1;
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
    absorb(null, I.cx, I.cy, I.Rmax * I.Rmax * (boat.cls.fly ? ISLE_WORTH_SKY : ISLE_WORTH), spr);
    ate('island', I.cx, I.cy, { id: I.id, city: !!I.city, r: I.r });
    sparkle(I.cx, I.cy, 30, I.Rmax, I.Rmax * 1.5);
    splash(I.cx, I.cy, 16, I.Rmax);
    if (boat.cls.fly) ripIsland(I);
  };
  // the skills' mouths (escort gulls, the foghorn): any lobe they reach
  for (let i = 1; i < mouths.length; i++) {
    const m = mouths[i], pad = m.r + 200;
    for (const I of islandsNear(Math.min(m.ax, m.bx) - pad, Math.min(m.ay, m.by) - pad, Math.max(m.ax, m.bx) + pad, Math.max(m.ay, m.by) + pad)) {
      if (GONE.has(I.id) || !islandShown(I, RZ)) continue;
      for (const lb of I.lobes) {
        const r = m.r + I.r * I.sx * lb.s * 0.75;
        if (segDist2(I.cx + lb.x, I.cy + lb.y, m.ax, m.ay, m.bx, m.by) < r * r) { eat(I); break; }
      }
    }
  }
  const { ax, ay, bx, by } = mouths[0];
  if (boat.cls.fly) {
    // it flies high above its shadow: an island passing under either the ship you see or its
    // shadow is eaten (each lobe of it tested, so a long island goes when you touch any of it)
    const up = boat.alt * 0.85, pad = reach * 1.2 + 200 + up;
    for (const I of islandsNear(Math.min(ax, bx) - pad, Math.min(ay, by) - pad - up, Math.max(ax, bx) + pad, Math.max(ay, by) + pad)) {
      if (GONE.has(I.id) || !islandShown(I, RZ)) continue;
      for (const lb of I.lobes) {
        const lx = I.cx + lb.x, ly = I.cy + lb.y, r = reach * 1.1 + I.r * I.sx * lb.s * 0.75;
        if (segDist2(lx, ly, ax, ay, bx, by) < r * r || segDist2(lx, ly + up, ax, ay, bx, by) < r * r) { eat(I); break; }
      }
    }
    return;
  }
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
  const sx0 = clamp(Math.floor((I.cx - r) * R - ox), 0, lastView.w), sy0 = clamp(Math.floor((I.cy - r) * R - oy), 0, lastView.h);
  const sx1 = clamp(Math.ceil((I.cx + r) * R - ox), 0, lastView.w), sy1 = clamp(Math.ceil((I.cy + r) * R - oy), 0, lastView.h);
  const w = sx1 - sx0, h = sy1 - sy0;
  if (w < 1 || h < 1) return null;
  const img = lastView.g.getImageData(sx0, sy0, w, h);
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

// Where something being eaten is at time t of its flight in (0 to 1).
function absorbPos(a, t) {
  const e = t * t;
  if (boat.cls.fly) { // spiral up into the sky ship, turning about it like the debris
    if (a.dx === undefined) { a.dx = a.x - boat.x; a.dy = a.y - boat.y; }
    const th = 1.6 * t, c = Math.cos(th), s = Math.sin(th), k = 1 - e;
    return [boat.x + (a.dx * c - a.dy * s) * k, boat.y + (a.dy * c + a.dx * s) * k - (boat.alt + boat.cls.deck) * Math.pow(t, 0.8)];
  }
  return [a.x + (boat.x - a.x) * e, a.y + (boat.y - boat.alt - a.y) * e - Math.sin(t * Math.PI) * boat.cls.len * 0.3];
}

function drawAbsorbing(ox, oy, R) {
  for (const a of absorbing) {
    if (a.t < 0) continue;
    const [x, y] = absorbPos(a, a.t);
    if (a.pull) { // brought in by the Suction skill's magnet: a fading trail behind it
      G.fillStyle = '#c8f4ff';
      for (let k = 1; k <= 6; k++) {
        const tt = a.t - k * 0.045;
        if (tt < 0) break;
        const [tx, ty] = absorbPos(a, tt);
        G.globalAlpha = (0.75 - k * 0.11) * (1 - a.t * 0.5);
        G.fillRect(Math.round(tx * R) - ox, Math.round(ty * R) - oy, 1, 1);
      }
    }
    G.globalAlpha = 1 - a.t * 0.6;
    const sc = R / a.R;
    if (a.spr.cv.width) G.drawImage(a.spr.cv, Math.round(x * R) - ox + Math.round(a.spr.x * sc), Math.round(y * R) - oy + Math.round(a.spr.y * sc), Math.round(a.spr.cv.width * sc), Math.round(a.spr.cv.height * sc));
  }
  G.globalAlpha = 1;
}

// The progress bar along the bottom edge: how close you are to evolving. A slim bevelled
// bar (BAR_H art px, a row more on a hot streak) that runs hotter with the combo (gold,
// orange, pink, white), with the combo's multiplier riding its tip. It's alive: what you eat
// pours in at its front as a bright segment the colour then catches up with, a current flows
// along it toward the tip, a glint sweeps along it (more often on a streak), its tip pulses and
// throws sparks as you eat, and evolving bursts the whole bar white before the next form's
// starts afresh. Animated on the real clock, so it keeps moving under the skill picker.
const COMBO_COLS = ['#ffd86a', '#ffb347', '#ff8a5a', '#ff6aa0', '#ffc8f0'];
const BAR_H = 3;
const BAR = { last: 0, stage: -1, shown: 0, prev: 0, ct: 99, emit: 0, burst: 0, sparks: [], t: 0 };
function growthBarTop() { return Math.floor((innerHeight * (window.devicePixelRatio || 1)) / SCALE) - BAR_H; } // (top row of the bar, for the level-up ticks)
function drawGrowthBar() {
  const dpr = window.devicePixelRatio || 1, now = performance.now() / 1000;
  const dt = BAR.last ? clamp(now - BAR.last, 0, 0.05) : 0;
  BAR.last = now;
  const run = PAUSE.on ? 0 : dt; // (paused: nothing moves)
  BAR.t += run;
  const visW = (innerWidth * dpr) / SCALE, bottom = Math.floor((innerHeight * dpr) / SCALE) - 1;
  const p = growthProgress(), heat = clamp(Math.floor((COMBO.mult - 1) / (COMBO_MAX - 1) * (COMBO_COLS.length - 1) + 0.5), 0, COMBO_COLS.length - 1);
  // a new form: the old bar bursts white (only going up; stepping back down just resets)
  if (boat.stage !== BAR.stage) {
    if (BAR.stage >= 0 && boat.stage > BAR.stage) { BAR.burst = 1; barSparks(0, visW, 40, '#ffffff', bottom - BAR_H); }
    BAR.stage = boat.stage; BAR.shown = BAR.prev = p;
  }
  // what you ate: sparks off the tip, a few for a pickup, a trickle while you eat continuously
  const gain = Math.max(0, p - BAR.prev), pick = COMBO.t < BAR.ct;
  BAR.prev = p; BAR.ct = COMBO.t;
  BAR.emit = Math.min(12, BAR.emit + Math.min(8, gain * 500) + (pick ? 3 : 0));
  // the solid colour catches up with the front
  if (p < BAR.shown) BAR.shown = p;
  else BAR.shown += (p - BAR.shown) * (1 - Math.exp(-run * 4));
  const col = COMBO_COLS[heat], hot = COMBO.mult > 1.25, H = BAR_H + (hot ? 1 : 0), top = bottom - H + 1;
  const front = Math.round(visW * p), solid = Math.min(front, Math.round(visW * BAR.shown));
  const fl = clamp(boat.flash * 3, 0, 1) * 0.35, base = mix(col, '#ffffff', fl);
  if (BAR.emit >= 1) { const n = Math.floor(BAR.emit); BAR.emit -= n; barSparks(front, front, n, col, top); }
  // a faint track the length of the screen, so you can see how far there is to go
  ctx.fillStyle = 'rgba(8,14,46,0.28)';
  ctx.fillRect(0, top, Math.ceil(visW), H);
  if (solid > 0) {
    ctx.fillStyle = dark(base, 0.35); ctx.fillRect(0, bottom, solid, 1);           // (bevel: dark under,
    ctx.fillStyle = base; ctx.fillRect(0, top + 1, solid, H - 2);                  //  the colour,
    ctx.fillStyle = light(base, 0.55); ctx.fillRect(0, top, solid, 1);             //  light over)
    // the current: brighter flecks drifting toward the tip
    ctx.fillStyle = light(base, 0.75);
    ctx.globalAlpha = 0.55;
    const gap = 7, run0 = BAR.t * (14 + heat * 6), off = run0 % gap, id0 = Math.floor(run0 / gap);
    for (let x = Math.floor(off), k = 0; x < solid - 1; x += gap, k++) ctx.fillRect(x, top + 1 + ((k - id0) & 1) * (H - 3), 2, 1); // (on a streak, flecks alternate rows)
    // the glint: a slanted band of light sweeping along it
    const per = 2.6 / (1 + heat * 0.4), ph = (BAR.t % per) / per, gx = ph * (solid + 30) * 1.6 - 10;
    if (gx < solid + 6) for (let r = 0; r < H; r++) {
      const x0 = Math.round(gx - r);
      ctx.globalAlpha = 0.7; ctx.fillStyle = '#ffffff';
      ctx.fillRect(clamp(x0, 0, solid), top + r, clamp(x0 + 2, 0, solid) - clamp(x0, 0, solid), 1);
      ctx.globalAlpha = 0.3;
      ctx.fillRect(clamp(x0 - 2, 0, solid), top + r, clamp(x0, 0, solid) - clamp(x0 - 2, 0, solid), 1);
    }
    ctx.globalAlpha = 1;
  }
  // what's just poured in, bright, ahead of the colour
  if (front > solid) {
    ctx.fillStyle = light(col, 0.75); ctx.fillRect(solid, top, front - solid, H);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(solid, top, front - solid, 1);
  }
  // the tip: a pulsing spark, a pixel proud of the bar (two wide on a streak)
  const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(BAR.t * (8 + heat * 2)));
  const tx = clamp(front - 1, 0, Math.floor(visW) - 1), tw = hot ? 2 : 1;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(tx - (tw - 1), top - 1, tw, H + 1);
  ctx.globalAlpha = pulse * 0.45;
  ctx.fillRect(tx - tw, top, 1, H); ctx.fillRect(tx + 1, top, 1, H); ctx.fillRect(tx - (tw - 1), top - 2, tw, 1);
  ctx.globalAlpha = 1;
  // the burst on evolving: the full bar, white, swelling up and fading
  if (BAR.burst > 0) {
    BAR.burst = Math.max(0, BAR.burst - run / 0.7);
    const b = BAR.burst, up = Math.round((1 - b) * 4);
    ctx.globalAlpha = b; ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, top - up, Math.ceil(visW), H + up);
    ctx.globalAlpha = 1;
  }
  // sparks
  for (let i = BAR.sparks.length - 1; i >= 0; i--) {
    const q = BAR.sparks[i];
    q.x += q.vx * run; q.y += q.vy * run; q.vy += 160 * run;
    if ((q.life -= run) <= 0 || q.y > bottom) { BAR.sparks.splice(i, 1); continue; }
    ctx.globalAlpha = clamp(q.life / q.max * 1.5, 0, 1);
    ctx.fillStyle = q.c;
    ctx.fillRect(Math.round(q.x), Math.round(q.y), 1, 1);
  }
  ctx.globalAlpha = 1;
  // the combo's multiplier, riding the tip
  if (COMBO.n >= 2 && !PAUSE.on) {
    const s = pixText('x' + COMBO.mult.toFixed(1), col), lapse = clamp(1 - (COMBO.t - comboWin() * 0.6) / (comboWin() * 0.4), 0, 1);
    const x = clamp(front - (s.W >> 1), 1, Math.floor(visW) - s.W - 1), y = top - s.H - 2 - (COMBO.pop > 0.35 ? 2 : COMBO.pop > 0 ? 1 : 0);
    ctx.globalAlpha = lapse;
    ctx.drawImage(s.cv, x, y);
    ctx.globalAlpha = 1;
  }
}
// n sparks from somewhere between x0 and x1 along the bar's top, flung up and falling back.
function barSparks(x0, x1, n, col, y) {
  for (let i = 0; i < n && BAR.sparks.length < 80; i++) {
    const life = 0.3 + Math.random() * 0.45;
    BAR.sparks.push({ x: x0 + (x1 - x0) * Math.random(), y: y - Math.random(), vx: (Math.random() - 0.35) * 40, vy: -(25 + Math.random() * 45), life, max: life, c: Math.random() < 0.4 ? '#ffffff' : Math.random() < 0.5 ? light(col, 0.5) : col });
  }
}

// Little 1px-font labels (the title's hint font) in a colour, cached.
const _pixText = new Map();
function pixText(text, col) {
  const key = text + col;
  let s = _pixText.get(key);
  if (s) return s;
  const gl = [...text].map(c => HINT_FONT[c] || HINT_FONT[c.toUpperCase()] || HINT_FONT['?']);
  const W = gl.reduce((a, g) => a + g.w + 1, -1) + 2, H = 11, buf = new Uint32Array(W * H), c = pk(col);
  let x = 1;
  for (const g of gl) { g.rows.forEach((row, y) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') buf[(y + 1) * W + x + i] = c; }); x += g.w + 1; }
  outlineBuf(buf, W, H, P_OUT);
  s = { cv: bufToCanvas(buf, W, H), W, H };
  if (_pixText.size > 80) _pixText.delete(_pixText.keys().next().value);
  _pixText.set(key, s);
  return s;
}
