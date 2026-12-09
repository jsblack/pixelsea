'use strict';
// ---------------------------------------------------------------------------
// The sky above the carrier: airliners and hot-air balloons, far out of reach.
// They live in world units but are drawn with parallax (k > 1), so being
// higher up they slide faster than the sea as you move and look bigger; their
// shadows fall on the water directly below them.
//
// Once the sky ship lifts off they share its flight level instead: drawn to
// world scale at its altitude, shadows straight below, and edible.
// ---------------------------------------------------------------------------

const planes = [];
const balloons = [];
const PLANE_K = 1.9, BALLOON_K = 1.35;
const SKY_DIRS = 16;
const FLY_PLANE = 1.6, FLY_BALLOON = 1.25; // world units per sprite pixel at flight level
let skyLevel = false; // planes and balloons are at the flyer's level (and edible)

// world point -> screen at parallax k
function skyScreen(x, y, k, R) {
  return [GW / 2 + (x - cam.x) * R * k, GH / 2 + (y - cam.y) * R * k];
}

// ---- sprites (fixed pixel size: they are close to the camera) -------------------------
const _planeSpr = new Map();
function planeSprite(dir, shadow, Rs = 1) {
  const key = dir + (shadow ? 's' : '') + Rs;
  let s = _planeSpr.get(key);
  if (s) return s;
  if (_planeSpr.size > 200) _planeSpr.clear();
  const a = (dir / SKY_DIRS) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
  const rot = pts => pts.map(([u, v]) => [u * ca - v * sa, u * sa + v * ca]);
  const P = new Painter(Rs, -20, -20, 20, 20);
  const W = shadow ? pk('#0c1646', 60) : pk('#f4f6fa'), Wd = shadow ? W : pk('#cfd5df');
  const BL = shadow ? W : pk('#3f7fd1'), EN = shadow ? W : pk('#8d94a2');
  const layer = shadow ? P.s : undefined;
  P.poly(rot([[2, -1], [-3, -15], [-6, -15], [-3, -1]]), Wd, layer);            // port wing
  P.poly(rot([[2, 1], [-3, 15], [-6, 15], [-3, 1]]), W, layer);                 // starboard wing
  P.poly(rot([[-13, -0.6], [-16.5, -6], [-17.5, -6], [-16, -0.6]]), Wd, layer); // tailplane
  P.poly(rot([[-13, 0.6], [-16.5, 6], [-17.5, 6], [-16, 0.6]]), W, layer);
  P.poly(rot([[17, 0], [15, -2], [-16, -1.6], [-17.5, 0], [-16, 1.6], [15, 2]]), W, layer); // fuselage
  if (!shadow) {
    P.poly(rot([[14, -0.5], [-15, -0.5], [-15, 0.5], [14, 0.5]]), BL);           // livery stripe
    for (const sv of [-7, 7]) P.ellipse(...rot([[-0.5, sv]])[0], 1.2, 1.2, EN);   // engines
    P.ellipse(...rot([[15.6, 0]])[0], 0.8, 0.8, pk('#2f3b52'));                   // cockpit
    P.outline(pk('#6a7285'));
  }
  s = P.sprite();
  _planeSpr.set(key, s);
  return s;
}

const BALLOON_COLS = [['#e0473f', '#f7d046'], ['#3f7fd1', '#f4f6fa'], ['#8b62d1', '#f39ac0'], ['#39a68e', '#f0b043']];
const _balloonSpr = new Map();
function balloonSprite(ci, Rs = 1) {
  const key = ci + ':' + Rs;
  let s = _balloonSpr.get(key);
  if (s) return s;
  if (_balloonSpr.size > 100) _balloonSpr.clear();
  const [c1, c2] = BALLOON_COLS[ci].map(c => SS(c));
  const P = new Painter(Rs, -9, -20, 9, 4);
  P.ellipse(0, -11, 7, 7.8, (nx, ny) => {
    const gore = Math.floor((Math.asin(clamp(nx, -1, 1)) / Math.PI + 0.5) * 6) & 1;
    const C = gore ? c1 : c2;
    const l = -(nx * 0.7 + ny * 0.5);
    return l > 0.35 ? C.l2 : l < -0.35 ? C.d2 : C.base;
  });
  P.poly([[-4, -5], [4, -5], [2, -2.5], [-2, -2.5]], c1.d2);
  P.line(-2, -2.5, -1.4, 0.5, 0.3, pk('#5b4636'));
  P.line(2, -2.5, 1.4, 0.5, 0.3, pk('#5b4636'));
  P.rect(-1.6, 0.5, 3.2, 2.2, (i, j) => j === 0 ? pk('#c69a62') : pk('#8a5a3a'));
  P.outline(P_OUT);
  s = P.sprite();
  _balloonSpr.set(key, s);
  return s;
}

// ---- behaviour ------------------------------------------------------------------------
function updateSky(dt) {
  // (none at all before the carrier, and once they'd be specks far below the floating island)
  if (boat.stage < 3 || smallFade(34 * FLY_PLANE) <= 0) { planes.length = 0; balloons.length = 0; return; }
  const level = boat.cls.fly;
  if (level !== skyLevel) { planes.length = 0; balloons.length = 0; skyLevel = level; }
  if (level) { updateSkyLevel(dt); return; }
  const R = ZOOM;
  const halfW = GW / 2 / (R * PLANE_K), halfH = GH / 2 / (R * PLANE_K);
  if (planes.length < 1 && Math.random() < dt * 0.3) {
    // enter from one side, cross the screen in ~6-8 s
    const a = Math.random() * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const d = Math.hypot(halfW, halfH) * 1.15;
    planes.push({ x: cam.x - ca * d, y: cam.y - sa * d, a, spd: (2 * d) / (6 + Math.random() * 2), trail: [], tt: 0 });
  }
  for (let i = planes.length - 1; i >= 0; i--) {
    const p = planes[i];
    p.x += Math.cos(p.a) * p.spd * dt; p.y += Math.sin(p.a) * p.spd * dt;
    p.tt -= dt;
    if (p.tt <= 0) { p.tt = 0.08; p.trail.push([p.x, p.y, T]); if (p.trail.length > 60) p.trail.shift(); }
    if (Math.hypot(p.x - cam.x, p.y - cam.y) > Math.hypot(halfW, halfH) * 2.6) planes.splice(i, 1);
  }
  const bw = GW / 2 / (R * BALLOON_K), bh = GH / 2 / (R * BALLOON_K);
  if (balloons.length < 3 && Math.random() < dt * 0.5) {
    const side = Math.random() < 0.5;
    balloons.push({
      x: cam.x + (side ? -bw * 1.2 : (Math.random() * 2 - 1) * bw), y: cam.y + (side ? (Math.random() * 2 - 1) * bh : -bh * 1.3),
      ci: (Math.random() * BALLOON_COLS.length) | 0, ph: Math.random() * 6, drift: 0.6 + Math.random() * 0.6,
    });
  }
  for (let i = balloons.length - 1; i >= 0; i--) {
    const b = balloons[i];
    b.x += WIND * b.drift * dt * 6 / R; b.y += WIND * 0.4 * b.drift * dt * 6 / R;
    if (Math.abs(b.x - cam.x) > bw * 2.5 || Math.abs(b.y - cam.y) > bh * 2.5) balloons.splice(i, 1);
  }
}

// At the flyer's level: a few planes cruising across (slower than you, so you
// can catch them) and balloons drifting on the wind.
function updateSkyLevel(dt) {
  const [vw, vh] = viewUnits(), diag = Math.hypot(vw, vh), C = boat.cls;
  if (planes.length < 3 && Math.random() < dt * 0.6) {
    const a = Math.random() * Math.PI * 2, d = diag * 0.75;
    const x = cam.x + Math.cos(a) * d, y = cam.y + Math.sin(a) * d;
    const head = a + Math.PI + (Math.random() - 0.5) * 1.2;
    planes.push({ x, y, a: head, spd: C.maxSpd * (0.3 + Math.random() * 0.3), trail: [], tt: 0 });
  }
  for (let i = planes.length - 1; i >= 0; i--) {
    const p = planes[i];
    p.x += Math.cos(p.a) * p.spd * dt; p.y += Math.sin(p.a) * p.spd * dt;
    p.tt -= dt;
    if (p.tt <= 0) { p.tt = 0.08; p.trail.push([p.x, p.y, T]); if (p.trail.length > 60) p.trail.shift(); }
    if (Math.hypot(p.x - cam.x, p.y - cam.y) > diag * 1.4) planes.splice(i, 1);
  }
  if (balloons.length < 5 && Math.random() < dt * 0.8) {
    const a = Math.random() * Math.PI * 2, d = diag * (0.6 + Math.random() * 0.2);
    balloons.push({ x: cam.x + Math.cos(a) * d, y: cam.y + Math.sin(a) * d, ci: (Math.random() * BALLOON_COLS.length) | 0, ph: Math.random() * 6, drift: 0.6 + Math.random() * 0.6 });
  }
  for (let i = balloons.length - 1; i >= 0; i--) {
    const b = balloons[i];
    b.x += WIND * b.drift * dt * C.len * 0.08; b.y += WIND * 0.4 * b.drift * dt * C.len * 0.08;
    if (Math.hypot(b.x - cam.x, b.y - cam.y) > diag * 1.3) balloons.splice(i, 1);
  }
}

// Planes and balloons the flyer runs into (ground positions; they share its level).
function captureSky(near) {
  const R = RZ;
  for (let i = planes.length - 1; i >= 0; i--) {
    const p = planes[i];
    if (!near(p.x, p.y, 8 * FLY_PLANE) || !canEat('plane', 34 * FLY_PLANE)) continue;
    const s = planeSprite(dirIndexN(p.a, SKY_DIRS), false, R * FLY_PLANE);
    absorb(null, p.x, p.y - boat.alt, 160, relSpr(s.cv, s.x, s.y));
    ate('plane', p.x, p.y);
    planes.splice(i, 1);
  }
  for (let i = balloons.length - 1; i >= 0; i--) {
    const b = balloons[i];
    if (!near(b.x, b.y, 8 * FLY_BALLOON) || !canEat('balloon', 22 * FLY_BALLOON)) continue;
    const s = balloonSprite(b.ci, R * FLY_BALLOON);
    absorb(null, b.x, b.y - boat.alt * 0.8, 60, relSpr(s.cv, s.x, s.y));
    ate('balloon', b.x, b.y);
    balloons.splice(i, 1);
  }
}

// ---- drawing ------------------------------------------------------------------------------
function drawSkyShadows(ox, oy, R) {
  if (skyLevel) {
    const dx = Math.round(boat.alt * R * 0.18);
    for (const p of planes) {
      const s = planeSprite(dirIndexN(p.a, SKY_DIRS), true, R * FLY_PLANE);
      G.drawImage(s.cv, Math.round(p.x * R) - ox + s.x + dx, Math.round(p.y * R) - oy + s.y + (dx >> 1));
    }
    G.fillStyle = 'rgba(12,22,70,0.18)';
    for (const b of balloons) G.fillRect(Math.round(b.x * R) - ox + dx - 1, Math.round(b.y * R) - oy, Math.max(2, Math.round(10 * R)), Math.max(1, Math.round(3 * R)));
    return;
  }
  for (const p of planes) {
    const s = planeSprite(dirIndexN(p.a, SKY_DIRS), true);
    G.drawImage(s.cv, Math.round(p.x * R) - ox + s.x + 10, Math.round(p.y * R) - oy + s.y + 16);
  }
  G.fillStyle = 'rgba(12,22,70,0.18)';
  for (const b of balloons) G.fillRect(Math.round(b.x * R) - ox + 4, Math.round(b.y * R) - oy + 12, 6, 2);
}

function drawBalloons() {
  const R = RZ;
  if (skyLevel) {
    const ox = lastViewOx(), oy = lastViewOy();
    for (const b of balloons) {
      const s = balloonSprite(b.ci, R * FLY_BALLOON);
      G.drawImage(s.cv, Math.round(b.x * R) - ox + s.x, Math.round((b.y - boat.alt * 0.8) * R + Math.sin(T * 0.8 + b.ph)) - oy + s.y);
    }
    return;
  }
  for (const b of balloons) {
    const s = balloonSprite(b.ci);
    const [x, y] = skyScreen(b.x, b.y, BALLOON_K, R);
    G.drawImage(s.cv, Math.round(x) + s.x, Math.round(y + Math.sin(T * 0.8 + b.ph) * 1.5) + s.y);
  }
}

// level: true for the pass with the flyer (planes at its height), false for the high pass
function drawPlanes(level = false) {
  const R = RZ;
  if (level !== skyLevel) return;
  if (level) {
    const ox = lastViewOx(), oy = lastViewOy(), alt = boat.alt;
    for (const p of planes) {
      const ca = Math.cos(p.a), sa = Math.sin(p.a);
      for (const [tx, ty, tt] of p.trail) {
        const age = T - tt;
        if (age > 3) continue;
        G.fillStyle = `rgba(255,255,255,${(0.5 * (1 - age / 3)).toFixed(2)})`;
        for (const sv of [-7, 7]) G.fillRect(Math.round((tx - sa * sv * FLY_PLANE) * R) - ox, Math.round((ty + ca * sv * FLY_PLANE - alt) * R) - oy, 1, 1);
      }
      const s = planeSprite(dirIndexN(p.a, SKY_DIRS), false, R * FLY_PLANE);
      G.drawImage(s.cv, Math.round(p.x * R) - ox + s.x, Math.round((p.y - alt) * R) - oy + s.y);
    }
    return;
  }
  for (const p of planes) {
    // contrails from both engines, fading behind
    for (const [tx, ty, tt] of p.trail) {
      const age = T - tt;
      if (age > 4) continue;
      const [x, y] = skyScreen(tx, ty, PLANE_K, R);
      G.fillStyle = `rgba(255,255,255,${(0.55 * (1 - age / 4)).toFixed(2)})`;
      const ca = Math.cos(p.a), sa = Math.sin(p.a);
      for (const sv of [-7, 7]) G.fillRect(Math.round(x - sa * sv - ca * 3), Math.round(y + ca * sv - sa * 3), 1, 1);
    }
    const s = planeSprite(dirIndexN(p.a, SKY_DIRS), false);
    const [x, y] = skyScreen(p.x, p.y, PLANE_K, R);
    G.drawImage(s.cv, Math.round(x) + s.x, Math.round(y) + s.y);
  }
}
