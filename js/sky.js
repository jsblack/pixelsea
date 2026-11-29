'use strict';
// ---------------------------------------------------------------------------
// The sky above the carrier: airliners and hot-air balloons, far out of reach.
// They live in world units but are drawn with parallax (k > 1), so being
// higher up they slide faster than the sea as you move and look bigger; their
// shadows fall on the water directly below them.
// ---------------------------------------------------------------------------

const planes = [];
const balloons = [];
const PLANE_K = 1.9, BALLOON_K = 1.35;
const SKY_DIRS = 16;

// world point -> screen at parallax k
function skyScreen(x, y, k, R) {
  return [GW / 2 + (x - cam.x) * R * k, GH / 2 + (y - cam.y) * R * k];
}

// ---- sprites (fixed pixel size: they are close to the camera) -------------------------
const _planeSpr = new Map();
function planeSprite(dir, shadow) {
  const key = dir + (shadow ? 's' : '');
  let s = _planeSpr.get(key);
  if (s) return s;
  const a = (dir / SKY_DIRS) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
  const rot = pts => pts.map(([u, v]) => [u * ca - v * sa, u * sa + v * ca]);
  const P = new Painter(1, -20, -20, 20, 20);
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
function balloonSprite(ci) {
  let s = _balloonSpr.get(ci);
  if (s) return s;
  const [c1, c2] = BALLOON_COLS[ci].map(c => SS(c));
  const P = new Painter(1, -9, -20, 9, 4);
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
  _balloonSpr.set(ci, s);
  return s;
}

// ---- behaviour ------------------------------------------------------------------------
function updateSky(dt) {
  if (boat.stage < 3) { planes.length = 0; balloons.length = 0; return; }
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

// ---- drawing ------------------------------------------------------------------------------
function drawSkyShadows(ox, oy, R) {
  for (const p of planes) {
    const s = planeSprite(dirIndexN(p.a, SKY_DIRS), true);
    G.drawImage(s.cv, Math.round(p.x * R) - ox + s.x + 10, Math.round(p.y * R) - oy + s.y + 16);
  }
  G.fillStyle = 'rgba(12,22,70,0.18)';
  for (const b of balloons) G.fillRect(Math.round(b.x * R) - ox + 4, Math.round(b.y * R) - oy + 12, 6, 2);
}

function drawBalloons() {
  const R = RZ;
  for (const b of balloons) {
    const s = balloonSprite(b.ci);
    const [x, y] = skyScreen(b.x, b.y, BALLOON_K, R);
    G.drawImage(s.cv, Math.round(x) + s.x, Math.round(y + Math.sin(T * 0.8 + b.ph) * 1.5) + s.y);
  }
}

function drawPlanes() {
  const R = RZ;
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
