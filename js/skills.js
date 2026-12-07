'use strict';
// ---------------------------------------------------------------------------
// Skills, picked at level-ups (levelup.js). Each goes up to level 5 and lasts
// the whole run, through every evolution. Most bend the rules of eating and
// sailing (growth.js, entities.js); two eat on their own, like the weapons of
// a survivor game:
//   Gull Escort - gulls circle you and snatch whatever you could eat
//   Foghorn     - every few seconds a blast swallows everything edible nearby
// Everything scales with your length, so a skill means the same to every form.
// A skill is only offered in forms where it works (each one's `on`): out in
// space most of the old rules no longer apply. One you already have that
// doesn't work in this form sits dimmed on the HUD until it does again.
// ---------------------------------------------------------------------------

// Level-ups and skills are switched off by default (2026-12-06: too early, before the core of the
// game is done). ?powerups=1 turns them on for a run (so does ?skills=...), and in dev mode K
// toggles them. Off, nothing levels up, no picker opens, the HUD shows only the progress line, and
// skills already taken stop working (lv() reads 0) until they're switched back on.
const POWERUPS = { on: /[?&](powerups=1|skills=)/.test(location.search) };
function setPowerups(on) {
  if (POWERUPS.on === on) return;
  POWERUPS.on = on;
  if (on) syncLevelUps(); // (level-ups already behind you aren't handed out)
  else { LV.pick = null; LV.queue = 0; LV.snapped = false; }
}

const SKILL_MAX = 5;
const HORN_DUR = 0.6;     // seconds for the foghorn's ring to spread out
const HORN_LAND = 2400;   // continent cells one blast can tear up (it fades on land)
const HORN_LAND_FRAME = 240; // ...and at most this many per frame

// (C is a form, boat.cls: C.space names the realm out in space, C.def the form)
const onWater = C => !C.space && C.def !== 'isle'; // the sea and sky forms, where the weapons eat
const SKILLS = [
  { id: 'appetite', name: 'Appetite', on: () => true, desc: L => `Everything you eat is worth ${12 * L}% more growth.` },
  { id: 'suction', name: 'Suction', on: C => !C.space, desc: L => `A magnet: anything you can eat flies in to you from up to ${suctionLens(L).toFixed(1)} lengths off your hull (normally ${suctionLens(0).toFixed(1)}).` },
  { id: 'steam', name: 'Full Steam', on: C => !C.space || C.space === 'core' || C.space === 'sol' || C.space === 'galaxy' || C.space === 'web', desc: L => boat.cls.space ? `Speeding up, slowing down and aiming +${10 * L}%.` : `Top speed +${10 * L}% and turning +${8 * L}%.` },
  { id: 'gulp', name: 'Big Gulp', on: C => onWater(C), desc: L => `Swallow things up to ${fitSlack(L).toFixed(2)}x your length (normally ${FIT_SLACK}x).` },
  { id: 'lucky', name: 'Lucky Catch', on: () => true, desc: L => `${10 * L}% chance that a catch counts double.` },
  { id: 'frenzy', name: 'Feeding Frenzy', on: () => true, desc: L => `Combos last ${comboWin(L).toFixed(1)} s between catches (normally ${COMBO_WIN} s) and climb to x${comboMax(L).toFixed(1)}.` },
  { id: 'escort', name: 'Gull Escort', on: onWater, desc: L => (L > 1 ? `${L} gulls circle you and snatch` : 'A gull circles you and snatches') + ' anything you can eat.' },
  { id: 'foghorn', name: 'Foghorn', on: onWater, desc: L => `Every ${hornPeriod(L)} seconds a blast swallows everything edible within ${hornRadius(L).toFixed(1)} lengths.` },
];
const SKILL = Object.fromEntries(SKILLS.map(s => [s.id, s]));
const skillLv = {};      // id -> level (missing = not taken)
const skillOrder = [];   // ids in the order they were first taken

function lv(id) { return POWERUPS.on ? skillLv[id] || 0 : 0; }
// Does this skill do anything in the form you're in now?
function skillOn(id, C = boat.cls) { return !!C && SKILL[id].on(C); }

function skillUp(id) {
  if (!skillLv[id]) skillOrder.push(id);
  skillLv[id] = Math.min(SKILL_MAX, (skillLv[id] || 0) + 1);
  if (id === 'foghorn' && skillLv[id] === 1) horn.t = 2; // first blast soon after you take it
}

// ---- the rules they bend ------------------------------------------------------------
// Suction, in units of extra reach past the hull: a little for everything, the land you
// tear up included (suctionExtra), and a lot more for things you pick up, like parts,
// fish, boats, birds and clouds (magnetExtra). Those fly in to you from where they were,
// so the magnet shows (drawAbsorbing gives them a trail).
const suctionOn = () => !!boat.cls && skillOn('suction');
// Was something at (x, y) only in reach thanks to the magnet? (for its trail)
function magnetPulled(x, y) {
  const m = lastMouths[0];
  if (!m || !(m.pull > m.r)) return false;
  const d2 = segDist2(x, y, m.ax, m.ay, m.bx, m.by);
  return d2 > m.r * m.r && d2 < m.pull * m.pull * 1.2;
}
function suctionExtra(L = lv('suction')) { return L && suctionOn() ? boat.cls.len * 0.07 * L : 0; }
function magnetExtra(L = lv('suction')) { return L && suctionOn() ? boat.cls.len * 0.1 * (1 + L) : 0; }
// ...how far off the hull pickups come from, in boat lengths (for the card; see eatReach)
function suctionLens(L) {
  const C = boat.cls, rb = C.beam * 0.48;
  const base = C.fly ? rb * 1.2 + C.len * 0.08 : rb * 1.08 + C.len * 0.04;
  return (base - rb + suctionExtra(L) + magnetExtra(L)) / C.len;
}
// Big Gulp: how many times your length you can swallow.
function fitSlack(L = lv('gulp')) { return FIT_SLACK + 0.07 * L; }
// Full Steam
function speedMult() { return 1 + 0.1 * lv('steam'); }
function turnMult() { return 1 + 0.08 * lv('steam'); }
// Foghorn: seconds between blasts, and its reach in boat lengths
function hornPeriod(L = lv('foghorn')) { return 9 - L; }
function hornRadius(L = lv('foghorn')) { return 1.1 + 0.15 * L; }

// Feeding Frenzy: the combo (growth.js) waits longer between catches and climbs higher.
function comboWin(L = lv('frenzy')) { return COMBO_WIN + 0.3 * L; }
function comboMax(L = lv('frenzy')) { return COMBO_MAX + 0.2 * L; }

// Appetite and Lucky Catch: how much more a catch at (x, y) grows you.
let luckyT = -99;
function growthBoost(x, y) {
  let k = 1 + 0.12 * lv('appetite');
  const Lk = lv('lucky');
  if (Lk && Math.random() < 0.1 * Lk) {
    k *= 2;
    // (the sky ship eats every frame: don't flood the screen; and out in space the
    // realms draw themselves, without the sea's popups and sparkles)
    if (T - luckyT > 0.35 && !boat.cls.space) {
      luckyT = T;
      popup(x, y, 'x2', '#ffd86a');
      sparkle(x, y, 10, boat.cls.len * 0.15, boat.cls.len * 0.6);
    }
  }
  return k;
}

// ---- Gull Escort -------------------------------------------------------------------
// Gulls circle the boat at a fixed share of its length, each snatching what
// comes within its own small reach.
const escort = { a: 0, pts: [] }; // pts: this frame's gulls { x, y (over the ground), dx, dy (heading), th (angle round the boat), ph }
function updateEscort(dt) {
  const n = skillOn('escort') ? lv('escort') : 0;
  escort.pts.length = 0;
  if (!n) return;
  escort.a += dt * 1.9;
  const r = boat.cls.len * 0.85;
  for (let i = 0; i < n; i++) {
    const th = escort.a + (i / n) * Math.PI * 2;
    escort.pts.push({ x: boat.x + Math.cos(th) * r, y: boat.y + Math.sin(th) * r, dx: -Math.sin(th), dy: Math.cos(th), th, ph: i * 1.7 });
  }
}
const escortReach = () => Math.max(0.5, boat.cls.len * 0.15);
const escortHeight = () => boat.cls.fly ? boat.alt + boat.cls.len * 0.12 : boat.cls.len * 0.35;

// ---- Foghorn -----------------------------------------------------------------------
// A ring spreads out from the boat and swallows whatever fits as it passes.
// On land it tears up a crater, up to HORN_LAND cells (and at most
// HORN_LAND_FRAME a frame, finishing late if it has to).
const horn = { t: 0, ring: null };
function updateHorn(dt) {
  const L = lv('foghorn');
  const ring = horn.ring;
  if (ring) {
    ring.age += dt / HORN_DUR;
    ring.r = ring.R * (1 - (1 - Math.min(1, ring.age)) ** 2);
    const landLeft = boat.cls.fly && ring.landR < ring.R && ring.cells < HORN_LAND;
    ring.live = ring.age < 1 + dt / HORN_DUR || (landLeft && ring.age < 3);
    if (ring.age > 1.5 && !ring.live) horn.ring = null;
  }
  if (!L || !skillOn('foghorn')) return;
  horn.t -= dt;
  if (horn.t <= 0) {
    horn.t = hornPeriod(L);
    horn.ring = { age: 0, r: 0, R: hornRadius(L) * boat.cls.len, cells: 0, landR: 0, live: true };
    const C = boat.cls;
    if (!C.fly) splash(boat.x, boat.y, 18, C.len);
    sparkle(boat.x, boat.y - boat.alt, 14, C.len * 0.3, C.len * 1.2);
  }
}

function hornMouth() {
  const ring = horn.ring;
  if (!ring || !ring.live || !skillOn('foghorn')) return null;
  const budget = Math.min(HORN_LAND_FRAME, HORN_LAND - ring.cells);
  const slack = CITY.SX * 2 + Math.hypot(boat.vx, boat.vy) / 30; // the boat moves under the ring
  return {
    ax: boat.x, ay: boat.y, bx: boat.x, by: boat.y, r: ring.r, round: true,
    rin: Math.max(0, ring.landR - slack), landBudget: budget,
    ateCells: n => { ring.cells += n; if (n < budget) ring.landR = ring.r; },
  };
}

// ---- every frame ------------------------------------------------------------------
function updateSkills(dt) {
  updateEscort(dt);
  updateHorn(dt);
  for (let i = popups.length - 1; i >= 0; i--) if ((popups[i].t += dt / 0.9) >= 1) popups.splice(i, 1);
}

// The extra mouths the skills add this frame (see tryCaptures).
function skillMouths() {
  const out = [];
  if (escort.pts.length) {
    const r = escortReach();
    for (const p of escort.pts) out.push({ ax: p.x, ay: p.y, bx: p.x, by: p.y, r, dx: p.dx, dy: p.dy });
  }
  const h = hornMouth();
  if (h) out.push(h);
  return out;
}

// ---- floating text (world space) ------------------------------------------------------
const popups = [];
function popup(x, y, text, col) {
  if (popups.length > 14) popups.shift();
  popups.push({ x, y, text, col, t: 0 });
}

// ---- drawing ------------------------------------------------------------------------
// One-pixel circle outline.
function pxCircle(cx, cy, r) {
  cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
  if (r < 1) { G.fillRect(cx, cy, 1, 1); return; }
  let x = r, y = 0, err = 1 - r;
  while (x >= y) {
    G.fillRect(cx - x, cy + y, 1, 1); G.fillRect(cx + x, cy + y, 1, 1);
    G.fillRect(cx - x, cy - y, 1, 1); G.fillRect(cx + x, cy - y, 1, 1);
    G.fillRect(cx - y, cy + x, 1, 1); G.fillRect(cx + y, cy + x, 1, 1);
    G.fillRect(cx - y, cy - x, 1, 1); G.fillRect(cx + y, cy - x, 1, 1);
    y++;
    if (err < 0) err += 2 * y + 1; else { x--; err += 2 * (y - x) + 1; }
  }
}

// On the ground (under everything standing on it): the foghorn's ring and the gulls' shadows.
function drawSkillsGround(ox, oy, R) {
  const ring = horn.ring;
  if (ring && ring.age < 1.5) {
    const cx = boat.x * R - ox, cy = boat.y * R - oy, a = clamp(1.5 - ring.age, 0, 1);
    const rp = ring.r * R;
    G.fillStyle = '#f2fdff';
    G.globalAlpha = 0.85 * a;
    pxCircle(cx, cy, rp);
    G.globalAlpha = 0.4 * a;
    pxCircle(cx, cy, rp * 0.9 - 1);
    G.globalAlpha = 0.2 * a;
    pxCircle(cx, cy, rp * 0.78 - 2);
    G.globalAlpha = 1;
  }
  if (escort.pts.length) {
    const w = clamp(Math.round(boat.cls.len * R * 0.12), 2, 7);
    G.fillStyle = 'rgba(12,22,70,0.22)';
    for (const p of escort.pts) G.fillRect(Math.round(p.x * R) - ox - (w >> 1), Math.round(p.y * R) - oy, w, Math.max(1, w >> 2));
  }
}

// In the air: the escort gulls (with a faint gold trail, so they read as
// yours rather than wild gulls), and floating text.
function drawSkillsAir(ox, oy, R) {
  if (escort.pts.length) {
    const span = clamp(Math.round(boat.cls.len * R * 0.28), 8, 14), fr = gullSprites(span), h = escortHeight();
    const r = boat.cls.len * 0.85, lift = Math.round(span * 0.25);
    G.fillStyle = '#fff2c0';
    for (const p of escort.pts) {
      for (let k = 1; k <= 4; k++) {
        const a = p.th - k * 0.11;
        G.globalAlpha = 0.55 - k * 0.11;
        G.fillRect(Math.round((boat.x + Math.cos(a) * r) * R) - ox, Math.round((boat.y + Math.sin(a) * r - h) * R) - oy + lift, 1, 1);
      }
    }
    G.globalAlpha = 1;
    for (const p of escort.pts) {
      const s = fr[[0, 1, 2, 1][Math.floor(T * 10 + p.ph) & 3]];
      G.drawImage(s.cv, Math.round(p.x * R) - ox + s.x - (span >> 1), Math.round((p.y - h) * R) - oy + s.y);
    }
  }
  for (const p of popups) {
    G.globalAlpha = p.t < 0.65 ? 1 : (1 - p.t) / 0.35;
    drawText(G, p.text, Math.round(p.x * R) - ox, Math.round(p.y * R) - oy - 8 - Math.round(p.t * 12), p.col, 1, 'c');
  }
  G.globalAlpha = 1;
}

// ?skills=escort:3,foghorn:2 starts with those skills (handy for trying them out).
(function () {
  const m = /[?&]skills=([\w:,]+)/.exec(location.search);
  if (!m) return;
  for (const part of m[1].split(',')) {
    const [id, n] = part.split(':');
    if (SKILL[id]) for (let i = 0; i < (+n || 1); i++) skillUp(id);
  }
})();
