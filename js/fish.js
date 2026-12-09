'use strict';
// ---------------------------------------------------------------------------
// Fish swim just under the surface. Little fish travel in schools that scatter
// when you come close; the raft can scoop them up. Tuna and sharks cruise on
// their own and are too big for the raft: they bump it away and dart off.
// Once you're a tug they're food too.
// ---------------------------------------------------------------------------

const FISH_TYPES = {
  minnow: { kind: 'fish', len: 0.5, wid: 0.17, mass: 0.3, speed: 2.4, cols: [['#f08a3c', '#ffd08a'], ['#f2c94c', '#fff1a8'], ['#8fb8d8', '#e8f6ff']] },
  tuna: { kind: 'bigfish', len: 2.8, wid: 0.7, mass: 7, speed: 2.6, cols: [['#3d5a80', '#9fb7cf']] },
  shark: { kind: 'bigfish', len: 4.6, wid: 0.95, mass: 12, speed: 2.1, cols: [['#7d8a99', '#c9d2dc']] },
};
const FISH_DIRS = 16;
const schools = [];
const bigFish = [];

// ---- sprites -------------------------------------------------------------------------
const _fishSpr = new Map();
function fishSprite(type, ci, dir, frame, R) {
  const key = type + ci + ':' + dir + ':' + frame + ':' + R;
  let s = _fishSpr.get(key);
  if (s) return s;
  const F = FISH_TYPES[type], L = F.len, Wd = F.wid, hi = R >= 3;
  const a = (dir / FISH_DIRS) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
  const BACK = SS(F.cols[ci][0]), SIDE = SS(F.cols[ci][1]);
  const wig = (frame ? 1 : -1) * 0.09 * L;
  const ext = L * 0.75 + Wd;
  const P = new Painter(R, -ext, -ext, ext, ext);
  P.each(-ext, -ext, ext, ext, (lx, ly, ax, ay) => {
    const u = lx * ca + ly * sa, v = -lx * sa + ly * ca;
    // body: a tapered spindle from snout (+L/2) to tail root (-L/2)
    const t = u / (L / 2);
    if (t > -1 && t < 1) {
      const half = (Wd / 2) * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.15) / 1.15, 2))) * (t < -0.5 ? 0.6 + (t + 1) * 0.8 : 1);
      if (Math.abs(v) < half) {
        if (hi && t > 0.55 && Math.abs(Math.abs(v) - half * 0.55) < 0.6 / R && t < 0.75) return pk('#1e1b2b'); // eyes
        if (type === 'tuna' && hi && t < -0.35 && Math.abs(v) < 0.5 / R + 0.02 && (Math.floor((t + 1) * 9) & 1)) return pk('#f2c14e');
        return Math.abs(v) < half * 0.45 ? BACK.base : (Math.abs(v) < half * 0.8 ? BACK.l1 : SIDE.base);
      }
      // pectoral fins on the big fish
      if (type !== 'minnow' && t > 0.05 && t < 0.4 && Math.abs(v) < half + Wd * (type === 'shark' ? 0.9 : 0.45) * (0.4 - t) / 0.35) return BACK.d1;
    }
    // forked tail, swishing
    const tu = -(u + L / 2), tv = v - wig * Math.min(1, tu / (L * 0.25));
    if (tu > -0.02 && tu < L * 0.28) {
      const fan = 0.03 + tu * 0.9;
      if (Math.abs(tv) < fan && !(tu > L * 0.16 && Math.abs(tv) < fan * 0.35)) return BACK.d1;
    }
    return 0;
  });
  if (R * L >= 4) P.outline(pk('#1d2a4a'));
  s = P.sprite();
  _fishSpr.set(key, s);
  if (_fishSpr.size > 900) _fishSpr.clear();
  return s;
}

// A shark's dorsal fin cutting the surface, for heading dir (of FISH_DIRS): a thin
// blade along the body, swept back from its leading edge to a tip, its trailing edge
// curved in. It's drawn as a slab in 3D (height goes up the screen), so it's seen side
// on when the shark crosses the screen and as a sliver when it swims up or down it.
// Foam peels off its leading edge, with a little V of wake behind.
const _finSpr = new Map();
const FIN_PROFILE = [[0.42, 0], [0.3, 0.25], [0.1, 0.55], [-0.12, 0.78], [-0.3, 0.92], [-0.24, 0.62], [-0.24, 0.3], [-0.38, 0]]; // (along the body, up), units
function finSprite(R, dir) {
  const key = R + ':' + dir;
  let s = _finSpr.get(key);
  if (s) return s;
  const a = (dir / FISH_DIRS) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
  const W = Math.ceil(2.6 * R) + 4, H = Math.ceil(2.4 * R) + 4, cx = W / 2, cy = Math.ceil(1.3 * R) + 2;
  const foam = new Uint32Array(W * H), fin = new Uint32Array(W * H);
  // foam round the base, stretched along the heading, and a V of wake behind
  const F1 = pk('#e8fbff'), F2 = pk('#bfe9f5');
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5 - cx) / R, y = (j + 0.5 - cy) / R, u = x * ca + y * sa, v = -x * sa + y * ca;
    const e = (u / 0.62) ** 2 + (v / 0.2) ** 2, wake = u < -0.3 && u > -1.05 && Math.abs(Math.abs(v) - (-u - 0.3) * 0.38) < 0.06 + 0.4 / R;
    if ((e < 1 && e > 0.45) || (e <= 0.45 && u > 0.15)) foam[j * W + i] = F1;
    else if (wake) foam[j * W + i] = F2;
  }
  // the blade: splat both faces, the far one first, lit by how they face the light (upper left)
  const inside = (px, py) => { let c = false; for (let k = 0, m = FIN_PROFILE.length - 1; k < FIN_PROFILE.length; m = k++) { const [xk, yk] = FIN_PROFILE[k], [xm, ym] = FIN_PROFILE[m]; if ((yk > py) !== (ym > py) && px < (xm - xk) * (py - yk) / (ym - yk) + xk) c = !c; } return c; };
  const th = Math.max(0.04, 0.55 / R), near = ca >= 0 ? 1 : -1, step = 0.3 / R;
  const LIT = SS('#97a3b2'), DRK = SS('#6c7787');
  for (const side of [-near, near]) {
    const nx = -sa * side, ny = ca * side, lit = nx * -0.6 + ny * -0.8, S = lit > 0 ? LIT : DRK;
    for (let su = -0.4; su <= 0.45; su += step) for (let h = 0; h <= 0.93; h += step) {
      if (!inside(su, h)) continue;
      const i = Math.floor(cx + (su * ca + nx * th) * R), j = Math.floor(cy + (su * sa + ny * th - h) * R);
      if (i < 0 || j < 0 || i >= W || j >= H) continue;
      const edge = !inside(su + step * 2, h); // the leading edge catches the light
      fin[j * W + i] = edge ? S.l1 : h > 0.7 ? S.d1 : S.base;
    }
  }
  outlineBuf(fin, W, H, pk('#1d2a4a'));
  for (let k = 0; k < fin.length; k++) if (fin[k]) foam[k] = fin[k];
  s = { cv: bufToCanvas(foam, W, H), x: -Math.round(cx), y: -cy };
  _finSpr.set(key, s);
  if (_finSpr.size > 300) _finSpr.clear();
  return s;
}

// ---- spawning ------------------------------------------------------------------------
function fishTargets() {
  return [[4, 2], [2, 4], [0, 1], [0, 0]][Math.min(boat.stage, 3)]; // [schools, big fish]
}

function spawnSpot(margin) {
  const [vw, vh] = viewUnits(), diag = Math.hypot(vw, vh);
  for (let tries = 0; tries < 8; tries++) {
    const a = Math.random() * Math.PI * 2, d = diag * (0.55 + Math.random() * 0.4) + margin;
    const x = boat.x + Math.cos(a) * d, y = boat.y + Math.sin(a) * d;
    if (Math.abs(x - cam.x) < vw / 2 + margin && Math.abs(y - cam.y) < vh / 2 + margin) continue;
    if (fieldPoint(x, y) > -0.15) continue;
    return [x, y];
  }
  return null;
}

function spawnSchool() {
  const p = spawnSpot(3);
  if (!p) return;
  const n = 5 + ((Math.random() * 8) | 0), members = [];
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt(Math.random()) * 1.6, t = Math.random() * Math.PI * 2;
    members.push({ ox: Math.cos(t) * r * 1.3, oy: Math.sin(t) * r * 0.8, ph: Math.random() * 6 });
  }
  schools.push({ x: p[0], y: p[1], a: Math.random() * 7, ta: 0, spd: 1.6 + Math.random(), ci: (Math.random() * 3) | 0, members, wander: 0, flee: 0 });
}

function spawnBigFish() {
  const type = Math.random() < 0.6 ? 'tuna' : 'shark', F = FISH_TYPES[type];
  const p = spawnSpot(F.len);
  if (!p) return;
  const a = Math.random() * 7;
  bigFish.push({ type, kind: F.kind, x: p[0], y: p[1], a, ta: a, spd: F.speed * (0.7 + Math.random() * 0.5), len: F.len, wid: F.wid, mass: F.mass, wander: 0, flee: 0 });
}

// world position of a school member
function memberPos(s, m) {
  const ca = Math.cos(s.a), sa = Math.sin(s.a);
  const wob = Math.sin(T * 3 + m.ph) * 0.25;
  return [s.x + m.ox * ca - (m.oy + wob) * sa, s.y + m.ox * sa + (m.oy + wob) * ca];
}

// ---- behaviour -----------------------------------------------------------------------
function steerSwimmer(f, dt, look, turn) {
  f.wander -= dt;
  if (f.wander <= 0) { f.wander = 2 + Math.random() * 4; f.ta = f.a + (Math.random() - 0.5) * 2; }
  const probe = (ang, d) => fieldPoint(f.x + Math.cos(ang) * d, f.y + Math.sin(ang) * d);
  if (probe(f.a, look) > -0.12) f.ta = f.a + (probe(f.a - 0.8, look) < probe(f.a + 0.8, look) ? -1.4 : 1.4);
  f.a += clamp(angDiff(f.ta, f.a), -turn * dt, turn * dt);
  const sp = f.spd * (f.flee > 0 ? 2.4 : 1);
  const nx = f.x + Math.cos(f.a) * sp * dt, ny = f.y + Math.sin(f.a) * sp * dt;
  if (fieldPoint(nx, ny) < -0.08) { f.x = nx; f.y = ny; } else f.ta = f.a + Math.PI;
  f.flee = Math.max(0, f.flee - dt);
}

function updateFish(dt) {
  const [vw, vh] = viewUnits(), far = Math.hypot(vw, vh) * 2.2 + 30;
  const [ns, nb] = fishTargets();
  for (let i = schools.length - 1; i >= 0; i--) {
    const s = schools[i];
    if (!s.members.length || Math.hypot(s.x - boat.x, s.y - boat.y) > far) { schools.splice(i, 1); continue; }
    // scatter away from the boat
    const dx = s.x - boat.x, dy = s.y - boat.y, d = Math.hypot(dx, dy);
    if (d < boat.cls.len * 1.2 + 3) { s.ta = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.6; s.flee = 1.2; s.wander = 2; }
    steerSwimmer(s, dt, 3, 2.5);
  }
  for (let i = bigFish.length - 1; i >= 0; i--) {
    const f = bigFish[i];
    if (Math.hypot(f.x - boat.x, f.y - boat.y) > far) { bigFish.splice(i, 1); continue; }
    steerSwimmer(f, dt, f.len * 1.5, 1.2);
    if (!canEat(f.kind, f.len)) bumpFish(f);
  }
  if (Math.random() < dt * 1.2) {
    if (schools.length < ns) spawnSchool();
    else if (bigFish.length < nb) spawnBigFish();
  }
}

// A fish too big to scoop: shove the boat aside and dart away.
function bumpFish(f) {
  const [ax, ay, bx, by, rb] = hullCapsule();
  const ca = Math.cos(f.a), sa = Math.sin(f.a), hl = Math.max(0, f.len / 2 - f.wid / 2);
  const [px, py, qx, qy] = closestSegSeg(ax, ay, bx, by, f.x - ca * hl, f.y - sa * hl, f.x + ca * hl, f.y + sa * hl);
  let dx = px - qx, dy = py - qy, d = Math.hypot(dx, dy);
  const minD = rb + f.wid * 0.45;
  if (d >= minD) return;
  if (d < 1e-6) { dx = boat.x - f.x; dy = boat.y - f.y; d = Math.hypot(dx, dy) || 1; }
  const nx = dx / d, ny = dy / d, pen = minD - d;
  const closing = (boat.vx - ca * f.spd) * nx + (boat.vy - sa * f.spd) * ny;
  if (closing < 0) { boat.vx -= 1.4 * closing * nx; boat.vy -= 1.4 * closing * ny; }
  boat.vx += nx * 1.5; boat.vy += ny * 1.5;
  const sx = boat.x + nx * pen, sy = boat.y + ny * pen;
  if (!hullHits(sx, sy, boat.a)) { boat.x = sx; boat.y = sy; }
  f.ta = Math.atan2(-ny, -nx); f.flee = 1.5; f.wander = 2;
  if (Math.random() < 0.3) splash(f.x, f.y, 3, f.len);
}

// ---- eating ----------------------------------------------------------------------------
// near(x, y, r): within reach of a mouth; touches(segment, r): a mouth touches it.
function captureFish(near, touches) {
  for (let i = schools.length - 1; i >= 0; i--) {
    const s = schools[i], F = FISH_TYPES.minnow;
    if (!canEat('fish', F.len)) break;
    for (let j = s.members.length - 1; j >= 0; j--) {
      const [x, y] = memberPos(s, s.members[j]);
      if (!near(x, y, F.len * 0.4)) continue;
      const fr = Math.floor(T * 6 + s.members[j].ph) & 1;
      absorb(null, x, y, F.mass, fishSprite('minnow', s.ci, dirIndexN(s.a, FISH_DIRS), fr, RZ));
      ate('fish', x, y);
      s.members.splice(j, 1);
    }
  }
  for (let i = bigFish.length - 1; i >= 0; i--) {
    const f = bigFish[i];
    if (!canEat(f.kind, f.len)) continue;
    const ca = Math.cos(f.a), sa = Math.sin(f.a), hl = Math.max(0, f.len / 2 - f.wid / 2);
    if (!touches(f.x - ca * hl, f.y - sa * hl, f.x + ca * hl, f.y + sa * hl, f.wid * 0.45)) continue;
    absorb(null, f.x, f.y, f.mass, fishSprite(f.type, 0, dirIndexN(f.a, FISH_DIRS), 0, RZ));
    ate('bigfish', f.x, f.y, { sub: f.type });
    bigFish.splice(i, 1);
  }
}

function dirIndexN(a, n) {
  let k = Math.round((a / (Math.PI * 2)) * n) % n;
  return k < 0 ? k + n : k;
}

// ---- drawing ----------------------------------------------------------------------------
// Fish sit under the surface: drawn before wakes and boats, a little see-through.
function drawFish(ox, oy, R) {
  const fm = smallFade(FISH_TYPES.minnow.len);
  if (fm > 0) {
    for (const s of schools) {
      const k = dirIndexN(s.a, FISH_DIRS);
      for (const m of s.members) {
        const [x, y] = memberPos(s, m);
        const sp = fishSprite('minnow', s.ci, k, Math.floor(T * (s.flee > 0 ? 14 : 6) + m.ph) & 1, R);
        G.globalAlpha = 0.8 * fm;
        G.drawImage(sp.cv, Math.round(x * R) - ox + sp.x, Math.round(y * R) - oy + sp.y);
      }
    }
  }
  for (const f of bigFish) {
    const a = smallFade(f.len);
    if (a <= 0) continue;
    const sp = fishSprite(f.type, 0, dirIndexN(f.a, FISH_DIRS), Math.floor(T * (f.flee > 0 ? 9 : 4) + f.x) & 1, R);
    G.globalAlpha = 0.72 * a;
    G.drawImage(sp.cv, Math.round(f.x * R) - ox + sp.x, Math.round(f.y * R) - oy + sp.y);
  }
  G.globalAlpha = 1;
}

// shark fins poke out of the water, so they join the depth-sorted list
function fishFins(list, ox, oy, R) {
  for (const f of bigFish) {
    if (f.type !== 'shark' || smallFade(f.len) <= 0) continue;
    list.push({ y: f.y, d: () => {
      const dir = ((Math.round(f.a / (Math.PI * 2) * FISH_DIRS) % FISH_DIRS) + FISH_DIRS) % FISH_DIRS;
      const s = finSprite(R, dir), ca = Math.cos(f.a), sa = Math.sin(f.a);
      G.globalAlpha = smallFade(f.len);
      G.drawImage(s.cv, Math.round((f.x + ca * 0.3) * R) - ox + s.x, Math.round((f.y + sa * 0.3) * R) - oy + s.y);
      G.globalAlpha = 1;
    } });
  }
}
