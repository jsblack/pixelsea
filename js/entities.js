'use strict';
// ---------------------------------------------------------------------------
// Moving things, all simulated in world units: the player's boat (whose form
// and length set the physics and the camera zoom), wandering NPC craft, wake
// & smoke particles, gulls.
// ---------------------------------------------------------------------------

const keys = {};
const touch = { active: false, x: 0, y: 0 };
let activePiers = [];
let activeObstacles = []; // [x, y, r] circles: moored boats, buoys, sea rocks

// Hull handling per boat design, given at the design's own length (baseLen).
// Everything scales with the boat's current length; speed is in boat lengths
// per second so a growing boat keeps a similar pace on screen.
const HULLS = {
  raft: {
    baseLen: 2.3, beam: 2.1, speed: 2.6, accel: 0.7, brake: 1.33, rev: 0.3, revMax: 0.25, turn0: 1.25, turn1: 0.75,
    sternU: 1.2, half: 0.6, smoke: null, radar: null, spray: false,
    probes: [[1.2, -0.6], [1.2, 0.6], [0.9, 0], [0, -1.0], [0, 1.0], [-1.2, -0.6], [-1.2, 0.6], [-0.9, 0]],
  },
  tug: {
    baseLen: 19.5, beam: 9.6, speed: 3.4, accel: 1.18, brake: 1.4, rev: 0.44, revMax: 0.26, turn0: 1.4, turn1: 0.9,
    sternU: 9, half: 3.8, smoke: { u: -6.4, z: 11 }, radar: { u: -0.2, z: 9 }, spray: true,
    probes: [[10.5, 0], [8, -3], [8, 3], [3, -4.8], [3, 4.8], [-5, -4.8], [-5, 4.8], [-9, -3], [-9, 3], [-9, 0]],
  },
  carrier: {
    baseLen: 60, beam: 11, speed: 3.2, accel: 0.7, brake: 1.0, rev: 0.25, revMax: 0.15, turn0: 0.75, turn1: 0.55,
    sternU: 28, half: 3.8, smoke: null, radar: { u: 1.2, z: 15.4 }, spray: true,
    probes: [[31, 0], [26, -3.2], [26, 3.2], [15, -4.8], [15, 4.8], [0, -5], [0, 5], [-15, -4.8], [-15, 4.8], [-28, -4], [-28, 4], [-29.5, 0]],
  },
  // the sky ship flies: no wake, and only mountains and downtown towers stop it
  sky: {
    baseLen: 60, beam: 28, speed: 2.4, accel: 0.8, brake: 1.0, rev: 0.3, revMax: 0.2, turn0: 0.85, turn1: 0.5,
    sternU: 28, half: 4, smoke: null, radar: null, spray: false, fly: true,
    probes: [[31, 0], [24, -4.5], [24, 4.5], [0, -5.2], [0, 5.2], [-27, 0], [-24, -4], [-24, 4],
      [17, -14.2], [17, 14.2], [20.6, -10.5], [20.6, 10.5], [-15, -14.2], [-15, 14.2], [-18.6, -10.5], [-18.6, 10.5]],
  },
  // the floating island: a chunk of land torn out of a continent, flying high
  // above everything. Probes ring its rim; only too-big mountains and downtowns stop it.
  isle: {
    baseLen: 60, beam: 44, speed: 2.0, accel: 0.75, brake: 1.0, rev: 0.3, revMax: 0.2, turn0: 0.7, turn1: 0.45,
    sternU: 28, half: 4, smoke: null, radar: null, spray: false, fly: true, alt: 0.2, deck: 58.6,
    probes: [[0, 0], ...Array.from({ length: 16 }, (_, k) => [Math.cos(k * Math.PI / 8) * 28, Math.sin(k * Math.PI / 8) * 20])],
  },
  // the planetoid, in orbit (km): a ball of rock. In space there's no rudder: you push the way
  // you want to go, and its velocity swings toward that at `push` per second (and coasts to a
  // stop at `drag` per second when you let go)
  planetoid: {
    baseLen: 60, beam: 60, speed: 1.1, accel: 0.7, brake: 0.9, rev: 0.4, revMax: 0.3, turn0: 1.6, turn1: 0.6,
    sternU: 0, half: 0, smoke: null, radar: null, spray: false, fly: true, space: 'orbit', alt: 0, deck: 0, push: 2.4, drag: 0.6,
    probes: [],
  },
  // the wrecking ball, in and round the planet (km, wreck.js): it rides an orbit through the planet
  // (ball.js), so `speed` only sets the feel of speed (the camera pulling back, streaks)
  wreck: {
    baseLen: 60, beam: 60, speed: 2.0, accel: 0.6, brake: 0.8, rev: 0.4, revMax: 0.3, turn0: 1.4, turn1: 0.5,
    sternU: 0, half: 0, smoke: null, radar: null, spray: false, fly: true, space: 'core', alt: 0, deck: 0, push: 1, drag: 1,
    probes: [],
  },
  // the wrecking ball in the star system (km, sol.js), a comet slung round the Sun from world to world:
  // the same, growing by orders of magnitude (`speed` also sets how fast the rocks drift)
  sol: {
    baseLen: 60, beam: 60, speed: 2.2, accel: 0.6, brake: 0.8, rev: 0.4, revMax: 0.3, turn0: 1.4, turn1: 0.5,
    sternU: 0, half: 0, smoke: null, radar: null, spray: false, fly: true, space: 'sol', alt: 0, deck: 0, push: 1, drag: 1,
    probes: [],
  },
  // the black hole, in the galaxy in 3D (light-years, hole.js): orbits the core as the wrecking ball does
  hole: {
    baseLen: 60, beam: 60, speed: 2.2, accel: 0.6, brake: 0.8, rev: 0.4, revMax: 0.3, turn0: 1.4, turn1: 0.5,
    sternU: 0, half: 0, smoke: null, radar: null, spray: false, fly: true, space: 'galaxy', alt: 0, deck: 0, push: 1, drag: 1,
    probes: [],
  },
  // the end: the black hole in the cosmic web in 3D (millions of light-years, web.js), on rails as in the galaxy
  end: {
    baseLen: 60, beam: 60, speed: 0, accel: 0, brake: 0, rev: 0, revMax: 0, turn0: 0, turn1: 0,
    sternU: 0, half: 0, smoke: null, radar: null, spray: false, fly: true, space: 'web', alt: 0, deck: 0, push: 1, drag: 1,
    probes: [],
  },
  ship: {
    baseLen: 24, beam: 7, speed: 2.6, accel: 0.8, brake: 1.2, rev: 0.3, revMax: 0.2, turn0: 0.9, turn1: 0.7,
    sternU: 11, half: 3, smoke: { u: -9.3, z: 7.6 }, radar: { u: -7, z: 5.7 }, spray: true,
    probes: [[12.5, 0], [10, -2.5], [10, 2.5], [5, -3.5], [5, 3.5], [-3, -3.5], [-3, 3.5], [-11, -3], [-11, 3], [-11.5, 0]],
  },
};

// Camera zoom: each form wants to appear about STAGES[i].screen px long, so
// the view zooms out as you grow. Zoom moves along a ladder of gentle ~12%
// steps (rasterising everything per zoom), never below the form's minZoom.
const ZOOM_LADDER = [];
for (let k = -19; k <= 100; k++) { const z = Math.pow(0.885, k); if (z <= 9.1) ZOOM_LADDER.push(z >= 0.01 ? +z.toFixed(4) : +z.toPrecision(4)); }
function zoomFor(len) {
  const S = STAGES[boat.stage], mz = typeof S.minZoom === 'function' ? S.minZoom() : S.minZoom;
  const ideal = clamp(S.screen / len, mz || 0.1, 9.1);
  let best = 1, bd = 1e9;
  for (const z of ZOOM_LADDER) { const d = Math.abs(Math.log(z / ideal)); if (d < bd) { bd = d; best = z; } }
  return Math.max(best, mz || 0);
}

const boat = {
  x: 0, y: 0, vx: 0, vy: 0, a: -Math.PI / 2, wakeAcc: 0, smokeT: 0, bump: 0, thrust: 0,
  stage: 0,       // index into STAGES (growth.js)
  len: 2.3,       // current length (eases toward lenTarget)
  lenTarget: 2.3,
  flash: 0,       // growth bar flash after a pickup
  alt: 0,         // flying height in units (the sky ship lifts off; boats sit at 0)
  cls: null,
};

function makeClass() {
  const def = STAGES[boat.stage].def, H = HULLS[def], len = boat.len, s = len / H.baseLen;
  const maxSpd = Math.min(H.maxSpd || Infinity, H.speed * len) * speedMult(), turn = turnMult(); // (Full Steam skill)
  return {
    def, len, s, beam: H.beam * s, maxSpd,
    accel: maxSpd * H.accel, brake: maxSpd * H.brake, rev: maxSpd * H.rev, revMax: maxSpd * H.revMax,
    turn0: H.turn0 * turn, turn1: H.turn1 * turn, turnRef: maxSpd * 0.5,
    sternU: H.sternU * s, half: H.half * s, spray: H.spray, fly: !!H.fly,
    alt: (H.alt ?? (def === 'sky' ? 0.28 + 0.16 * growthProgress() : 0.32)) * len,  // flying height (flyers only; the sky ship climbs as it grows)
    deck: (H.deck ?? 4) * s,     // height of the deck / top surface above the hull's base
    space: H.space || false, drag: H.drag, grip: H.grip, push: H.push, // its realm in space ('orbit', 'core', 'sol', 'galaxy', 'web'); drag along the heading and grip across it; in space, how fast it answers a push
    smoke: H.smoke && { u: H.smoke.u * s, z: H.smoke.z * s },
    radar: H.radar && { u: H.radar.u * s, z: H.radar.z * s },
    probes: H.probes.map(([u, v]) => [u * s, v * s]),
  };
}

function solidAt(x, y) {
  return fieldPoint(x, y) > -0.004;
}

// How deep the hull (a capsule: hullCapsule) is into the piers: 0 clear of them, up to its
// radius for each one the keel lies across. (Not by the hull's probes: a pier is thin enough to
// slip between them, and then nothing let the boat off it again. Lying right across one you're
// as deep as you can be, so every way off is open: see updateBoat.)
function pierDepth(x, y, a) {
  if (!activePiers.length) return 0;
  const [ax, ay, bx, by, rb] = hullCapsule(x, y, a);
  let depth = 0;
  for (const p of activePiers) {
    const x0 = p.x, y0 = p.y, x1 = p.x + p.w, y1 = p.y + p.h + 0.8;
    if (Math.max(ax, bx) + rb < x0 || Math.min(ax, bx) - rb > x1 || Math.max(ay, by) + rb < y0 || Math.min(ay, by) - rb > y1) continue;
    depth += Math.max(0, rb - segRectDist(ax, ay, bx, by, x0, y0, x1, y1));
  }
  return depth;
}
// The distance from the segment a-b to a rectangle (0 if it touches or crosses it).
function segRectDist(ax, ay, bx, by, x0, y0, x1, y1) {
  if (ax >= x0 && ax <= x1 && ay >= y0 && ay <= y1) return 0;
  let d = Infinity;
  for (const [cx, cy, dx, dy] of [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]]) {
    const [px, py, qx, qy] = closestSegSeg(ax, ay, bx, by, cx, cy, dx, dy);
    d = Math.min(d, Math.hypot(px - qx, py - qy));
  }
  return d < 1e-6 ? 0 : d;
}

// The hull as a capsule: a segment along the keel plus a radius.
function hullCapsule(x = boat.x, y = boat.y, a = boat.a) {
  const C = boat.cls, hl = Math.max(0, C.len / 2 - C.beam / 2), ca = Math.cos(a), sa = Math.sin(a);
  return [x - ca * hl, y - sa * hl, x + ca * hl, y + sa * hl, C.beam * 0.48];
}

function segDist2(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const t = L > 1e-9 ? clamp(((px - ax) * dx + (py - ay) * dy) / L, 0, 1) : 0;
  const ex = ax + dx * t - px, ey = ay + dy * t - py;
  return ex * ex + ey * ey;
}

// Closest points between segments p1-q1 and p2-q2.
function closestSegSeg(p1x, p1y, q1x, q1y, p2x, p2y, q2x, q2y) {
  const d1x = q1x - p1x, d1y = q1y - p1y, d2x = q2x - p2x, d2y = q2y - p2y, rx = p1x - p2x, ry = p1y - p2y;
  const a = d1x * d1x + d1y * d1y, e = d2x * d2x + d2y * d2y, f = d2x * rx + d2y * ry;
  let s = 0, t = 0;
  if (a <= 1e-9 && e <= 1e-9) { s = t = 0; }
  else if (a <= 1e-9) { t = clamp(f / e, 0, 1); }
  else {
    const c = d1x * rx + d1y * ry;
    if (e <= 1e-9) { s = clamp(-c / a, 0, 1); }
    else {
      const b = d1x * d2x + d1y * d2y, den = a * e - b * b;
      s = den !== 0 ? clamp((b * f - c * e) / den, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); }
      else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  return [p1x + d1x * s, p1y + d1y * s, p2x + d2x * t, p2y + d2y * t];
}

// Static obstacles of an island that have not been eaten.
function obstaclesOf(C) {
  const o = [];
  for (const b of C.dyn.boats) {
    if (GONE.has(b.id)) continue;
    const ca = Math.cos(b.a), sa = Math.sin(b.a);
    for (const u of [-3.8, 0, 3.8]) o.push([b.x + ca * u, b.y + sa * u, 2.7]);
  }
  for (const b of C.dyn.buoys) if (!GONE.has(b.id)) o.push([b.x, b.y - 0.3, 0.6]);
  for (const ob of C.objs) if (ob.capt && ob.capt.sea && !GONE.has(ob.capt.id)) o.push([ob.capt.x, ob.capt.y, ob.capt.r * 0.95]);
  return o;
}

function livePiers(C) { return C.piers.filter(p => !GONE.has(p.id)); }

// What stops a flyer: mountains above its flight band, and downtown towers
// (too tall to fly through, too big to eat yet). Mountains and cities the
// floating island has eaten whole are gone (isle.js).
const MTN_WALL = 0.68;
function flySolidAt(x, y) {
  const h = fieldPoint(x, y);
  if (!F_cont || h <= 0) return false;
  if (h > MTN_WALL) return massifWallAt(x, y);
  const bi = Math.floor(x / CITY.SX), bj = Math.floor(y / CITY.SY);
  return cellZone(bi, bj) === Z_DOWN && !EATEN.has(cellKey(bi, bj)) && !cityEatenAt(x, y);
}

function hullHits(x, y, a, pts = boat.cls.probes) {
  if (boat.cls.space) return false; // nothing solid in orbit (asteroids and the moon push back on their own)
  const ca = Math.cos(a), sa = Math.sin(a), fly = boat.cls.fly;
  for (const [u, v] of pts) {
    const px = x + u * ca - v * sa, py = y + u * sa + v * ca;
    if (fly ? flySolidAt(px, py) : solidAt(px, py)) return true;
  }
  if (!fly && pierDepth(x, y, a) > 0) return true;
  if (!fly && activeObstacles.length) {
    const [ax, ay, bx, by, rb] = hullCapsule(x, y, a);
    for (const [ox, oy, r] of activeObstacles) {
      if (segDist2(ox, oy, ax, ay, bx, by) < (r + rb) * (r + rb)) return true;
    }
  }
  return false;
}

// How badly the hull overlaps solid things (probes inside walls, obstacles touched, and how deep it is into piers).
function hullHitCount(x, y, a) {
  if (boat.cls.space) return 0;
  const ca = Math.cos(a), sa = Math.sin(a), fly = boat.cls.fly;
  let n = 0;
  for (const [u, v] of boat.cls.probes) {
    const px = x + u * ca - v * sa, py = y + u * sa + v * ca;
    if (fly ? flySolidAt(px, py) : solidAt(px, py)) n++;
  }
  if (!fly) n += pierDepth(x, y, a);
  if (!fly && activeObstacles.length) {
    const [ax, ay, bx, by, rb] = hullCapsule(x, y, a);
    for (const [ox, oy, r] of activeObstacles) if (segDist2(ox, oy, ax, ay, bx, by) < (r + rb) * (r + rb)) n++;
  }
  return n;
}

// Nearest open water to (sx, sy) that fits the current hull.
function findWater(sx, sy, minDepth) {
  const step = Math.max(0.5, boat.cls.len * 0.2);
  for (let r = 0; r < 600; r += step) {
    const n = Math.max(8, Math.ceil(r / step) * 2);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const x = sx + Math.cos(a) * r, y = sy + Math.sin(a) * r;
      if (fieldPoint(x, y) < minDepth && !hullHits(x, y, boat.a)) return [x, y];
    }
  }
  return [sx, sy];
}

function placeBoatAtStart() {
  const I = getCell(0, 0).islands[0];
  const C = ensureContent(I);
  activePiers = livePiers(C);
  activeObstacles = obstaclesOf(C);
  const p = activePiers[0];
  if (p) {
    // moor beside the end of the home town's pier, pointing out to sea
    const px = p.x + p.w / 2, py = p.y + p.h / 2;
    const out = p.w > p.h ? [Math.sign(px - I.cx), 0] : [0, Math.sign(py - I.cy)];
    const ex = out[0] ? (out[0] > 0 ? p.x + p.w : p.x) : px, ey = out[1] ? (out[1] > 0 ? p.y + p.h : p.y) : py;
    boat.a = Math.atan2(out[1], out[0]);
    [boat.x, boat.y] = findWater(ex + out[0] * 2 + out[1] * 3.5, ey + out[1] * 2 + out[0] * 3.5, -0.05);
    return;
  }
  let y = I.cy;
  while (fieldPoint(I.cx, y) > -0.05 && y < I.cy + 400) y += 0.5;
  [boat.x, boat.y] = findWater(I.cx, y + 2, -0.05);
}

// W/S = throttle/brake, A/D = rudder. Holding the pointer steers toward it.
function controls() {
  let turn = 0, throttle = 0;
  if (BEACH.on) return { turn, throttle }; // (the opening of a new world: just watch)
  if (keys.KeyA || keys.ArrowLeft) turn -= 1;
  if (keys.KeyD || keys.ArrowRight) turn += 1;
  if (keys.KeyW || keys.ArrowUp) throttle += 1;
  if (keys.KeyS || keys.ArrowDown) throttle -= 1;
  if (!turn && !throttle && touch.active) {
    // steer from the boat itself (the camera leads it): aiming just ahead of a fast boat
    // used to land behind the middle of the screen and cut the throttle, so it lurched
    const [dx, dy] = pointerFromPlayer();
    if (Math.hypot(dx, dy) > 12) {
      const da = angDiff(Math.atan2(dy, dx), boat.a);
      turn = clamp(da * 3, -1, 1);
      throttle = clamp(Math.cos(da) * 2 + 0.6, 0, 1); // full ahead unless it's well behind you, easing off (never a hard cut)
    }
  }
  return { turn, throttle };
}

// In space: push the way you want to go. W/A/S/D (or the arrows) are up/left/down/right on
// screen, diagonals included; holding the pointer pushes toward it. A unit vector, or 0,0.
function spaceControls() {
  let x = 0, y = 0;
  if (keys.KeyA || keys.ArrowLeft) x -= 1;
  if (keys.KeyD || keys.ArrowRight) x += 1;
  if (keys.KeyW || keys.ArrowUp) y -= 1;
  if (keys.KeyS || keys.ArrowDown) y += 1;
  if (!x && !y && touch.active) { [x, y] = pointerFromPlayer(); if (Math.hypot(x, y) <= 12) x = y = 0; }
  const d = Math.hypot(x, y);
  return d ? [x / d, y / d] : [0, 0];
}

// Moving in space: the planetoid rolls the planet under it (space.js); the wrecking ball and the
// black hole ride their orbits (ball.js), and the end drifts about the screen (web.js).
function spaceMove(dt) {
  if (boat.cls.space === 'orbit') spaceRoll(dt);
}

// Rotate the hull, shuffling it slightly away from the coast if the swing
// would clip land, so the boat can always turn its way out. (A flyer just turns: if that
// swings it into a wall it's eased out again, below. Hemmed in between a downtown and a
// mountain it could hardly turn or move at all.)
function rotateBoat(na, stuck) {
  if (stuck || boat.cls.fly || !hullHits(boat.x, boat.y, na)) { boat.a = na; return; }
  const bx = Math.cos(na), by = Math.sin(na), step = boat.cls.len * 0.03;
  for (const [ux, uy] of [[-bx, -by], [-by, bx], [by, -bx], [bx, by]]) {
    if (!hullHits(boat.x + ux * step, boat.y + uy * step, na)) {
      boat.x += ux * step; boat.y += uy * step; boat.a = na; return;
    }
  }
}

function updateBoat(dt) {
  stageT += dt; // (the stage's clock, for its pace: growth.js)
  // ease toward the grown length; physics follow the current size
  boat.len += (boat.lenTarget - boat.len) * (1 - Math.exp(-dt * 4));
  boat.cls = makeClass();
  // lift off (or settle back onto the water)
  boat.alt += ((boat.cls.fly ? boat.cls.alt : 0) - boat.alt) * (1 - Math.exp(-dt * 1.1));
  boat.flash = Math.max(0, boat.flash - dt);
  const C = boat.cls;
  tryCaptures(dt);
  if (C.space) { spaceMove(dt); return; }
  updateCues(dt);
  const { turn, throttle } = controls();
  let fx = Math.cos(boat.a), fy = Math.sin(boat.a);
  let fwd = boat.vx * fx + boat.vy * fy, lat = -boat.vx * fy + boat.vy * fx;
  const stuck = hullHits(boat.x, boat.y, boat.a);
  if (turn) {
    const rate = C.turn0 + Math.min(1, Math.abs(fwd) / C.turnRef) * C.turn1; // rad/s, snappier when under way
    rotateBoat(boat.a + turn * rate * dt, stuck);
  }
  if (throttle > 0) fwd = Math.max(fwd, Math.min(fwd + C.accel * dt, C.maxSpd * throttle));
  else if (throttle < 0) {
    if (fwd > C.maxSpd * 0.015) fwd = Math.max(0, fwd - C.brake * dt); // brake
    else fwd -= C.rev * dt;                                            // stopped: ease astern
  }
  fwd *= Math.exp(-(C.drag ?? (throttle > 0 ? 0.6 : 0.7)) * dt);
  lat *= Math.exp(-(C.grip ?? 5) * dt);
  fwd = clamp(fwd, -C.revMax, C.maxSpd);
  fx = Math.cos(boat.a); fy = Math.sin(boat.a);
  boat.vx = fwd * fx - lat * fy;
  boat.vy = fwd * fy + lat * fx;
  const nx = boat.x + boat.vx * dt, ny = boat.y + boat.vy * dt;
  // Already overlapping something (e.g. grown into a wall): any move that
  // doesn't push in deeper is fine, so you can always back out but never through.
  let depth = stuck ? hullHitCount(boat.x, boat.y, boat.a) : 0;
  if (stuck && C.fly) {
    // a flyer that grew into walls is eased out toward the clearest side, so it never wedges
    const st = C.len * 0.02;
    let best = depth, mx = 0, my = 0;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, n = hullHitCount(boat.x + Math.cos(a) * st, boat.y + Math.sin(a) * st, boat.a);
      if (n < best) { best = n; mx = Math.cos(a) * st; my = Math.sin(a) * st; }
    }
    if (best < depth) { boat.x += mx; boat.y += my; depth = best; }
  }
  const ok = (x, y) => stuck ? hullHitCount(x, y, boat.a) <= depth + 1e-6 : !hullHits(x, y, boat.a);
  if (ok(nx, ny)) { boat.x = nx; boat.y = ny; }
  else if (ok(nx, boat.y)) { boat.x = nx; boat.vy *= 0.4; }
  else if (ok(boat.x, ny)) { boat.y = ny; boat.vx *= 0.4; }
  else {
    if (Math.hypot(boat.vx, boat.vy) > C.maxSpd * 0.2) { boat.bump = 0.25; splash(boat.x + fx * C.len * 0.5, boat.y + fy * C.len * 0.5, 6, C.len); }
    boat.vx *= -0.25; boat.vy *= -0.25;
  }
  boat.bump = Math.max(0, boat.bump - dt);

  const spd = Math.hypot(boat.vx, boat.vy);
  if (C.fly) return; // no wake, spray or smoke in the air
  // wake
  const spacing = C.len * 0.113;
  boat.wakeAcc += spd * dt;
  while (boat.wakeAcc > spacing) {
    boat.wakeAcc -= spacing;
    emitWake(boat.x, boat.y, boat.a, spd, C.sternU, C.half, C.len);
  }
  if (C.spray && spd > C.maxSpd * 0.6 && Math.random() < dt * 14) {
    const s = Math.random() < 0.5 ? -1 : 1, bu = C.len * 0.46, bv = C.len * 0.15;
    const px = boat.x + fx * bu - fy * s * bv, py = boat.y + fy * bu + fx * s * bv;
    const k = C.len * 0.7;
    addPart(px, py, -fy * s * k + boat.vx * 0.3, fx * s * k + boat.vy * 0.3, 0.5, 'spray', C.len * 0.1);
  }
  // funnel smoke
  if (C.smoke) {
    boat.smokeT -= dt;
    if (boat.smokeT <= 0) {
      boat.smokeT = throttle ? 0.16 : 0.42;
      addPart(boat.x + fx * C.smoke.u, boat.y + fy * C.smoke.u, boat.vx * 0.25, boat.vy * 0.25, 1.6 + Math.random() * 0.6, 'smoke', C.smoke.z);
    }
  }
}

// ---- particles (world units) --------------------------------------------------
const parts = [];
function addPart(x, y, vx, vy, life, kind, z) {
  if (parts.length > 900) return;
  parts.push({ x, y, vx, vy, life, max: life, kind, z: z || 0 });
}

function emitWake(x, y, a, spd, sternU, half, len) {
  const fx = Math.cos(a), fy = Math.sin(a);
  const sx = x - fx * sternU, sy = y - fy * sternU;
  const side = Math.min(len * 1.13, spd * 0.36), back = len * 0.1;
  for (const s of [-1, 1]) {
    const px = sx - fy * s * half, py = sy + fx * s * half;
    addPart(px, py, -fy * s * side - fx * back, fx * s * side - fy * back, 1.1 + Math.random() * 0.4, 'wake');
  }
  if (Math.random() < 0.8) {
    const j = len * 0.05;
    addPart(sx + (Math.random() - 0.5) * j, sy + (Math.random() - 0.5) * j, -fx * len * 0.15, -fy * len * 0.15, 0.9 + Math.random() * 0.4, 'trail');
  }
}

function splash(x, y, n, len) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = len * (0.4 + Math.random() * 0.7);
    addPart(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.4 + Math.random() * 0.4, 'spray', len * 0.1);
  }
}

// little gold/white sparkles that pop up and fall back (pickups, evolution)
function sparkle(x, y, n, spread, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.8);
    addPart(x + Math.cos(a) * spread * Math.random(), y + Math.sin(a) * spread * Math.random(), Math.cos(a) * s, Math.sin(a) * s, 0.5 + Math.random() * 0.5, 'spark', spread * 0.3);
  }
}

function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.kind === 'smoke') {
      p.z += dt * 9;
      p.vx += (WIND * 1.2 - p.vx) * dt * 0.8;
      p.vy *= Math.exp(-dt * 1.5);
    } else if (p.kind === 'spray' || p.kind === 'spark') {
      p.vx *= Math.exp(-dt * 3); p.vy *= Math.exp(-dt * 3);
    } else {
      p.vx *= Math.exp(-dt * 1.5); p.vy *= Math.exp(-dt * 1.5);
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    const onLand = p.kind !== 'smoke' && p.kind !== 'spark' && terrainAt(p.x, p.y) > T_SURF;
    if (p.life <= 0 || onLand) { parts[i] = parts[parts.length - 1]; parts.pop(); }
  }
}

function drawWater(ox, oy, R) {
  for (const p of parts) {
    if (p.kind !== 'wake' && p.kind !== 'trail') continue;
    const t = p.life / p.max;
    const x = Math.round(p.x * R) - ox, y = Math.round(p.y * R) - oy;
    if (p.kind === 'trail') {
      G.fillStyle = t > 0.6 ? 'rgba(242,253,255,0.85)' : t > 0.3 ? 'rgba(242,253,255,0.5)' : 'rgba(242,253,255,0.25)';
      G.fillRect(x, y, 1, 1);
    } else {
      G.fillStyle = t > 0.65 ? '#f2fdff' : t > 0.35 ? 'rgba(242,253,255,0.6)' : 'rgba(220,245,255,0.3)';
      G.fillRect(x, y, 1, 1);
      if (t > 0.75) G.fillRect(x + 1, y, 1, 1);
    }
  }
}

function drawAir(ox, oy, R) {
  for (const p of parts) {
    if (p.kind === 'smoke') {
      const t = p.life / p.max;
      const r = Math.max(0, Math.round((t > 0.55 ? 0.9 : t > 0.25 ? 0.7 : 0.45) * R * boat.cls.s));
      G.globalAlpha = t > 0.55 ? 1 : t > 0.25 ? 0.75 : 0.4;
      G.drawImage(puffSprite(r), Math.round(p.x * R) - ox - r, Math.round((p.y - p.z) * R) - oy - r);
      G.globalAlpha = 1;
    } else if (p.kind === 'spray') {
      G.fillStyle = '#f2fdff';
      G.fillRect(Math.round(p.x * R) - ox, Math.round((p.y - p.z) * R) - oy, 1, 1);
    } else if (p.kind === 'spark') {
      const t = p.life / p.max;
      G.fillStyle = t > 0.5 ? '#fffbe0' : '#ffd86a';
      const x = Math.round(p.x * R) - ox, y = Math.round((p.y - p.z * (1 - t)) * R) - oy;
      G.fillRect(x, y, 1, 1);
      if (t > 0.7) { G.fillRect(x - 1, y, 3, 1); G.fillRect(x, y - 1, 1, 3); }
    }
  }
}

// ---- boats rendering -------------------------------------------------------
// R places the boat in the world; Rs (default R) is the sprite's own scale.
function drawBoatDef(def, x, y, a, ox, oy, R, bob, Rs = R, exact = false) {
  const s = boatSprite(def, Rs, dirIndex(a), exact);
  G.drawImage(s.cv, Math.round(x * R) - Math.round(s.ax) - ox, Math.round(y * R) - Math.round(s.ay) - oy + bob);
}

// Sprite scale for the player: whole pixels of boat length at this zoom.
// (the floating island steps 2px at a time: it is slow to rasterise and grows fast)
function playerSpriteScale(R) {
  const px = boat.cls.def === 'isle' ? 2 * Math.round(R * boat.len / 2) : Math.round(R * boat.len);
  return Math.max(1, px) / HULLS[boat.cls.def].baseLen;
}

// A sprite's silhouette, for shadows cast on the ground.
function spriteShadow(s) {
  if (s.sh) return s.sh;
  const c = makeCanvas(s.cv.width, s.cv.height), g = c.getContext('2d');
  g.drawImage(s.cv, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#0c1646';
  g.fillRect(0, 0, c.width, c.height);
  s.sh = c;
  return c;
}

// The flyer's shadow on the ground, directly below it (drawn before anything airborne).
function drawPlayerShadow(ox, oy, R) {
  const dx = Math.round(boat.alt * R * 0.18);
  G.globalAlpha = 0.28 * clamp(boat.alt / (boat.len * 0.1), 0, 1);
  if (boat.cls.def === 'isle') { // the floating island's footprint
    const sh = isleShadow(playerSpriteScale(R), dirIndex(boat.a));
    G.drawImage(sh.cv, Math.round(boat.x * R) - ox - sh.r + dx, Math.round(boat.y * R) - oy - sh.r + Math.round(dx * 0.5));
    G.globalAlpha = 1;
    return;
  }
  const s = boatSprite(BOAT_DEFS[boat.cls.def], playerSpriteScale(R), dirIndex(boat.a), true);
  G.drawImage(spriteShadow(s), Math.round(boat.x * R) - Math.round(s.ax) - ox + dx, Math.round(boat.y * R) - Math.round(s.ay) - oy + Math.round(dx * 0.5));
  G.globalAlpha = 1;
}

function drawFlyer(ox, oy, R) {
  const C = boat.cls, Rs = playerSpriteScale(R), s = boatSprite(BOAT_DEFS[C.def], Rs, dirIndex(boat.a), true);
  const bob = Math.sin(T * 1.3) > 0.5 ? -1 : 0;
  const cx = Math.round(boat.x * R) - ox, cy = Math.round((boat.y - boat.alt) * R) - oy + bob;
  G.drawImage(s.cv, cx - Math.round(s.ax), cy - Math.round(s.ay));
  if (C.def === 'isle') { drawIsleLife(cx, cy, Rs, Math.cos(dirIndex(boat.a) * Math.PI * 2 / BOAT_DIRS), Math.sin(dirIndex(boat.a) * Math.PI * 2 / BOAT_DIRS)); return; }
  if (C.def !== 'sky') return;
  // spinning fans inside the four rotor ducts
  const ca = Math.cos(boat.a), sa = Math.sin(boat.a), r = SKY_POD_IN * Rs * 0.9;
  G.fillStyle = 'rgba(232,240,250,0.9)';
  SKY_PODS.forEach(([u, v], i) => {
    const px = cx + Math.round((u * ca - v * sa) * Rs), py = cy + Math.round((u * sa + v * ca - SKY_POD_Z) * Rs);
    if (r < 1.5) { if ((Math.floor(T * 20) + i) & 1) G.fillRect(px, py, 1, 1); return; }
    const th = T * 19 + i * 0.8;
    for (const b of [0, Math.PI / 2]) {
      const bx = Math.cos(th + b), by = Math.sin(th + b);
      for (let t = -r; t <= r; t += 0.7) G.fillRect(Math.round(px + bx * t), Math.round(py + by * t), 1, 1);
    }
  });
}

function drawPlayer(ox, oy, R) {
  const C = boat.cls;
  const bob = (Math.sin(T * 2.6) > 0.55 ? -1 : 0) + (boat.bump > 0 ? 1 : 0);
  drawBoatDef(BOAT_DEFS[C.def], boat.x, boat.y, boat.a, ox, oy, R, bob, playerSpriteScale(R), true);
  if (C.radar) {
    // spinning radar bar on the wheelhouse roof
    const ca = Math.cos(boat.a), sa = Math.sin(boat.a);
    const rx = Math.round((boat.x + ca * C.radar.u) * R) - ox, ry = Math.round((boat.y + sa * C.radar.u - C.radar.z) * R) - oy + bob;
    const ra = T * 5, L = 1.6 * R * C.s;
    const dx = Math.round(Math.cos(ra) * L), dy = Math.round(Math.sin(ra) * L * 0.5);
    G.fillStyle = PAL.outline;
    G.fillRect(rx, ry, 1, 2);
    G.fillStyle = '#f7f2e8';
    G.fillRect(rx - dx, ry - dy - 1, 1, 1);
    G.fillRect(rx + dx, ry + dy - 1, 1, 1);
    G.fillStyle = '#e0473f';
    G.fillRect(rx, ry - 1, 1, 1);
  }
  if (C.def === 'tug') drawDress(ox, oy, R, bob); // (its flags: cues.js)
}

// ---- NPC craft --------------------------------------------------------------
// kind decides who can eat it (see EAT_STAGE in growth.js); len/beam its hull.
const NPC_KINDS = {
  sail: { len: 12, beam: 5.4, spd: [5, 8], defs: ['sail0', 'sail1', 'sail2'], mass: 60 },
  motor: { len: 12.3, beam: 5.8, spd: [8, 12], defs: ['motor0', 'motor1', 'motor2'], mass: 60 },
  canoe: { len: 4.4, beam: 0.9, spd: [1.8, 3], defs: ['canoe0', 'canoe1', 'canoe2'], mass: 10 },
  raft: { len: 2.3, beam: 2.1, spd: [0.8, 1.4], defs: ['raft'], mass: 8 },
  kayak: { len: 4, beam: 0.7, spd: [2, 2.8], defs: ['kayak0', 'kayak1', 'kayak2', 'kayak3'], mass: 9 }, // (they come in flotillas: cues.js)
};
const npcs = [];

function viewUnits() { return [VW / ZOOM, VH / ZOOM]; }

// What sails around depends on what you can currently eat.
function npcMix() {
  if (boat.stage === 0) return { small: 2, big: 1 };
  if (boat.stage === 1) return { small: 5, big: 1 };
  if (boat.stage === 2) return { small: 2, big: 5 };
  return { small: 0, big: 7 };
}

function spawnNPC(kind) {
  const K = NPC_KINDS[kind];
  const [vw, vh] = viewUnits(), diag = Math.hypot(vw, vh);
  for (let tries = 0; tries < 6; tries++) {
    const a = Math.random() * Math.PI * 2, d = diag * (0.6 + Math.random() * 0.4) + K.len;
    const x = boat.x + Math.cos(a) * d, y = boat.y + Math.sin(a) * d;
    if (Math.abs(x - cam.x) < vw / 2 + K.len && Math.abs(y - cam.y) < vh / 2 + K.len) continue;
    if (fieldPoint(x, y) > (K.len > 6 ? -0.25 : -0.08)) continue;
    const n = {
      kind, x, y, a: Math.random() * Math.PI * 2, ta: 0, len: K.len, beam: K.beam, mass: K.mass,
      spd: K.spd[0] + Math.random() * (K.spd[1] - K.spd[0]),
      def: BOAT_DEFS[pick(Math.random, K.defs)], wander: 0, wakeAcc: 0,
    };
    n.ta = n.a;
    npcs.push(n);
    return;
  }
}

function npcSegment(n) {
  const ca = Math.cos(n.a), sa = Math.sin(n.a), hl = Math.max(0, n.len / 2 - n.beam / 2);
  return [n.x - ca * hl, n.y - sa * hl, n.x + ca * hl, n.y + sa * hl];
}

function updateNPCs(dt) {
  const [vw, vh] = viewUnits(), diag = Math.hypot(vw, vh);
  for (let i = npcs.length - 1; i >= 0; i--) {
    const n = npcs[i];
    if (Math.hypot(n.x - boat.x, n.y - boat.y) > diag * 2.2 + 60) npcs.splice(i, 1);
  }
  updateFlotillas(dt);
  const mix = npcMix();
  const small = npcs.filter(n => n.len < 6 && !n.flock).length, big = npcs.filter(n => n.len >= 6).length;
  if (Math.random() < dt * 1.5) {
    if (small < mix.small) spawnNPC(Math.random() < 0.6 ? 'canoe' : 'raft');
    else if (big < mix.big) spawnNPC(Math.random() < 0.6 ? 'sail' : 'motor');
  }
  for (const n of npcs) {
    if (n.flock) flockSteer(n, dt);
    else {
      n.wander -= dt;
      if (n.wander <= 0) { n.wander = 3 + Math.random() * 6; n.ta = n.a + (Math.random() - 0.5) * 1.8; }
    }
    const probe = Math.max(4, n.len * 2);
    const look = (ang, d) => fieldPoint(n.x + Math.cos(ang) * d, n.y + Math.sin(ang) * d);
    if (look(n.a, probe) > -0.08 || look(n.a, probe * 0.5) > -0.05) {
      const l = look(n.a - 0.7, probe * 0.9), r = look(n.a + 0.7, probe * 0.9);
      n.ta = n.a + (l < r ? -1.2 : 1.2);
    }
    const tr = n.flock ? 1.8 : 0.7;
    n.a += clamp(angDiff(n.ta, n.a), -tr * dt, tr * dt);
    const fx = Math.cos(n.a), fy = Math.sin(n.a);
    const nx = n.x + fx * n.spd * dt, ny = n.y + fy * n.spd * dt;
    if (fieldPoint(nx + fx * n.len * 0.5, ny + fy * n.len * 0.5) < -0.02) { n.x = nx; n.y = ny; }
    else n.ta = n.a + Math.PI * 0.6;
    collideNPC(n);
    n.wakeAcc += n.spd * dt;
    const sp = n.len * 0.12;
    while (n.wakeAcc > sp) { n.wakeAcc -= sp; emitWake(n.x, n.y, n.a, n.spd * 1.6, n.len * 0.45, n.beam * 0.4, n.len); }
  }
}

// Hull-to-hull contact with a craft too big to eat: separate and bounce.
function collideNPC(n) {
  if (boat.cls.fly) return;
  const [ax, ay, bx, by, rb] = hullCapsule();
  const [cx, cy, dx2, dy2] = npcSegment(n);
  const [px, py, qx, qy] = closestSegSeg(ax, ay, bx, by, cx, cy, dx2, dy2);
  let dx = px - qx, dy = py - qy, d = Math.hypot(dx, dy);
  const minD = rb + n.beam * 0.48;
  if (d >= minD) return;
  if (d < 1e-6) { dx = boat.x - n.x; dy = boat.y - n.y; d = Math.hypot(dx, dy) || 1; }
  const nx = dx / d, ny = dy / d, pen = minD - d;
  const ca = Math.cos(n.a), sa = Math.sin(n.a);
  const closing = (boat.vx - ca * n.spd) * nx + (boat.vy - sa * n.spd) * ny;
  if (closing < 0) { boat.vx -= 1.3 * closing * nx; boat.vy -= 1.3 * closing * ny; }
  const sx = boat.x + nx * pen, sy = boat.y + ny * pen;
  if (!hullHits(sx, sy, boat.a)) { boat.x = sx; boat.y = sy; }
  else { n.x -= nx * pen; n.y -= ny * pen; }
  n.ta = Math.atan2(-ny, -nx);
  n.wander = 3;
}

function drawNPC(n, ox, oy, R) {
  const a = smallFade(n.len);
  if (a <= 0) return;
  const bob = Math.sin(T * 2.3 + n.x * 0.1) > 0.6 ? -1 : 0;
  G.globalAlpha = a;
  drawBoatDef(n.def, n.x, n.y, n.a, ox, oy, R, bob);
  G.globalAlpha = 1;
}

// ---- gulls (positions in world units, behaviour scaled to the view) -----------
const gulls = [];
function updateGulls(dt) {
  if (boat.cls.def === 'isle') { gulls.length = 0; return; } // far below the floating island
  const [vw, vh] = viewUnits(), s = Math.hypot(vw, vh);
  while (gulls.length < (boat.stage >= 3 ? 10 : 5)) {
    const a = Math.random() * Math.PI * 2, d = s * (0.25 + Math.random() * 0.4);
    gulls.push({ x: cam.x + Math.cos(a) * d, y: cam.y + Math.sin(a) * d, z: 0.08 + Math.random() * 0.07,
      a: Math.random() * 7, w: (Math.random() - 0.5) * 1.6, spd: 0.04 + Math.random() * 0.025, ph: Math.random() * 10, glide: 0 });
  }
  for (const g of gulls) {
    g.ph += dt;
    const dx = cam.x - g.x, dy = cam.y - g.y, d = Math.hypot(dx, dy);
    let w = g.w + Math.sin(g.ph * 0.6) * 0.6;
    if (d > s * 0.5) w += angDiff(Math.atan2(dy, dx), g.a) * 1.5;
    if (d > s * 3) { g.x = cam.x - dx * 0.1; g.y = cam.y - dy * 0.1; }
    g.a += w * dt;
    g.x += Math.cos(g.a) * g.spd * s * dt;
    g.y += Math.sin(g.a) * g.spd * s * dt;
    g.glide -= dt;
    if (g.glide < -2.5 - Math.random() * 3) g.glide = 1 + Math.random() * 2;
  }
}
function drawGullShadows(ox, oy, R) {
  G.fillStyle = 'rgba(12,22,70,0.2)';
  const w = Math.max(3, Math.round(R * 0.6));
  for (const g of gulls) G.fillRect(Math.round(g.x * R) - ox - (w >> 1), Math.round(g.y * R) - oy, w, Math.max(1, w >> 2));
}
function drawGulls(ox, oy, R) {
  const span = clamp(Math.round(R * 1.4), 7, 15);
  const fr = gullSprites(span);
  for (const g of gulls) {
    const f = g.glide > 0 ? 1 : [0, 1, 2, 1][Math.floor(g.ph * 9) % 4];
    const s = fr[f];
    G.drawImage(s.cv, Math.round(g.x * R) - ox + s.x - (span >> 1), Math.round(g.y * R - g.z * GH) - oy + s.y);
  }
}
