'use strict';
// ---------------------------------------------------------------------------
// Jackpots, and markers at the edge of the screen.
//
// Now and then (every two minutes or so) something golden turns up just off
// screen and crosses the view: rare, and worth an eighth of the stage at one go. A golden chevron at the edge of the screen points to it while it's
// out of view, and it shies away from you when you close in, so it takes a
// little chasing. If you don't catch it, it slips away after half a minute.
//   on the water (raft to carrier)   a golden sailing boat, sized to you
//   in the air (sky ship, island)    a golden airship at your height
//   in orbit (the planetoid)         a seam of gold glinting on the planet: roll to it
// Nothing turns up during a set piece, in the 3D forms (the wrecking ball, the
// black hole), or at the very end.
//
// Also here: landfall. Out over open sea in the sky ship, a green chevron at the
// edge of the screen points the way to the nearest continent.
//
// Deprecated (2026-12-08): jackpots and the 2D forms' guide arrows (the jackpot's
// chevron and landfall's) are off by default. ?jackpots=1 brings jackpots back for a
// run and ?guides=1 the arrows; in dev mode J still sends one out either way. The
// landfall scan still runs (the sky ship's cargo drones head for the coast it finds),
// and the 3D forms' markers (ball.js, sol.js) are untouched.
// ---------------------------------------------------------------------------

const JACKPOTS = { on: /[?&]jackpots=1/.test(location.search) };
const GUIDES = { on: /[?&]guides=1/.test(location.search) };  // (the edge arrows in the 2D forms)

const JACK = { it: null, next: 50, fx: [], banner: 0, caught: 0 };
const JACK_LIFE = 34, JACK_WORTH = 0.12;
const JACK_GOLD = ['#3a2406', '#6a4410', '#a8721c', '#d9a22e', '#f5c84a', '#ffe27a', '#fff4c0', '#ffffff'].map(h => pk(h));

function jackKind() {
  const C = boat.cls;
  if (!C || C.def === 'end' || C.space === 'core' || C.space === 'sol' || C.space === 'galaxy') return null;
  if (C.space === 'orbit') return 'seam';
  return C.fly ? 'airship' : 'boat';
}

// A set piece is playing, or the title is up (no jackpots then, and level-ups wait).
function setPieceOn() {
  if (BEACH.on || (TITLE.on && TITLE.travel < 4)) return true;
  if (MOON.state === 1) return true;
  const sp = boat.cls.space;
  if (sp === 'orbit' && SPACE.planet && (SPACE.planet.state || SPACE.moon.state)) return true;
  if (sp === 'galaxy' && (BALL.intro || GAL3.merge)) return true;
  if (sp === 'web' && (BALL.intro || WEB.end)) return true;
  if (sp === 'core' && (BALL.intro || BALL.fin)) return true; // (the way in, the end of the world)
  if (sp === 'sol' && (SOL.intro || SOL.col)) return true; // (the zoom out, the collapse)
  return false;
}

// No jackpots during set pieces, while the title is up, or right at the end of a form.
function jackBusy() { return setPieceOn() || growthProgress() > 0.96; }

function jackGap() { return 90 + Math.random() * 60; }

// ---- spawning and moving ----------------------------------------------------------------
function jackSpawn(kind) {
  const L = boat.lenTarget, diag = Math.hypot(VW, VH) / ZOOM, sp = boat.cls.maxSpd;
  const J = { kind, stage: boat.stage, t: 0, fit: L * (kind === 'seam' ? 0.45 : 0.6), x: 0, y: 0, a: 0, spd: sp * 0.3, seed: (Math.random() * 1e6) | 0, vis: false, sx: 0, sy: 0, gone: 0, wake: 0 };
  if (kind === 'seam') {
    // on the planet, some way round from the point under you: roll to it
    const M = SPACE.rot, b0 = [M[6], M[7], M[8]], r = [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5];
    const d = r[0] * b0[0] + r[1] * b0[1] + r[2] * b0[2];
    let tx = r[0] - d * b0[0], ty = r[1] - d * b0[1], tz = r[2] - d * b0[2];
    const tl = Math.hypot(tx, ty, tz) || 1, th = 1.0 + Math.random() * 0.5;
    tx /= tl; ty /= tl; tz /= tl;
    J.b = [b0[0] * Math.cos(th) + tx * Math.sin(th), b0[1] * Math.cos(th) + ty * Math.sin(th), b0[2] * Math.cos(th) + tz * Math.sin(th)];
    J.fit = Math.max(J.fit, 14);
    JACK.it = J;
    return;
  }
  for (let k = 0; k < 16; k++) {
    const a = Math.random() * Math.PI * 2, d = diag * (0.58 + Math.random() * 0.12);
    const x = boat.x + Math.cos(a) * d, y = boat.y + Math.sin(a) * d;
    if (kind === 'boat' && !jackWet(x, y, J.fit)) continue;
    J.x = x; J.y = y;
    J.a = a + Math.PI + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.5); // across the view, not straight at you
    JACK.it = J;
    return;
  }
}
function jackWet(x, y, fit) {
  if (fieldPoint(x, y) > -0.2) return false;
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; if (fieldPoint(x + Math.cos(a) * fit * 0.7, y + Math.sin(a) * fit * 0.7) > -0.1) return false; }
  return true;
}

function jackUpdate(dt) {
  for (let i = JACK.fx.length - 1; i >= 0; i--) { const p = JACK.fx[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 40 * dt; if ((p.life -= dt) <= 0) JACK.fx.splice(i, 1); }
  JACK.banner = Math.max(0, JACK.banner - dt);
  const kind = jackKind();
  let J = JACK.it;
  if (J && (J.kind !== kind || J.stage !== boat.stage)) { JACK.it = J = null; JACK.next = Math.max(JACK.next, 30); } // a new form: it was sized for the old one
  if (!J) {
    if (!JACKPOTS.on || !kind || jackBusy()) return; // (off by default: only dev mode's J sends one out)
    if ((JACK.next -= dt) <= 0) { jackSpawn(kind); JACK.next = jackGap(); }
    return;
  }
  J.t += dt;
  if (J.gone) { if ((J.gone += dt) > 1.5) JACK.it = null; return; } // slipping away
  const far = J.kind !== 'seam' && Math.hypot(J.x - boat.x, J.y - boat.y) > Math.hypot(VW, VH) / ZOOM * 1.6;
  if (J.t > JACK_LIFE || far || jackBusy()) { J.gone = 0.001; return; }
  if (J.kind !== 'seam') {
    // drift across, wandering a little; shy away when you close in (you're faster)
    const dx = J.x - boat.x, dy = J.y - boat.y, d = Math.hypot(dx, dy), L = boat.cls.len;
    let want = J.a + Math.sin(J.t * 0.7 + J.seed) * 0.4 * dt, spd = boat.cls.maxSpd * 0.3;
    if (d < L * 4) { want = Math.atan2(dy, dx); spd = boat.cls.maxSpd * 0.55; }
    if (J.kind === 'boat') { // keep to open water
      const ahead = J.fit * 1.6;
      if (fieldPoint(J.x + Math.cos(want) * ahead, J.y + Math.sin(want) * ahead) > -0.12) {
        const l = fieldPoint(J.x + Math.cos(want - 0.8) * ahead, J.y + Math.sin(want - 0.8) * ahead), r = fieldPoint(J.x + Math.cos(want + 0.8) * ahead, J.y + Math.sin(want + 0.8) * ahead);
        want += l < r ? -1.3 : 1.3;
      }
    }
    J.a += clamp(angDiff(want, J.a), -1.6 * dt, 1.6 * dt);
    J.spd += (spd - J.spd) * (1 - Math.exp(-dt * 2));
    const nx = J.x + Math.cos(J.a) * J.spd * dt, ny = J.y + Math.sin(J.a) * J.spd * dt;
    if (J.kind !== 'boat' || fieldPoint(nx, ny) < -0.05) { J.x = nx; J.y = ny; }
    else J.a += Math.PI * 0.5;
    if (J.kind === 'boat') { J.wake += J.spd * dt; while (J.wake > J.fit * 0.12) { J.wake -= J.fit * 0.12; emitWake(J.x, J.y, J.a, J.spd * 1.6, J.fit * 0.45, J.fit * 0.18, J.fit); } }
  }
  if (jackTouching(J)) jackCatch(J);
}

// Within reach of the player?
function jackTouching(J) {
  const C = boat.cls, L = C.len;
  if (J.kind === 'seam') {
    if (!SPACE.view || SPACE.planet.state) return false;
    const v = globeView(SPACE.rot, J.b);
    return v[2] > 0.3 && Math.hypot(v[0], v[1]) * PLANET_KM < L * 0.5 + J.fit * 0.4;
  }
  if (!C.space) {
    const [ax, ay, bx, by, rb] = hullCapsule();
    return segDist2(J.x, J.y, ax, ay, bx, by) < (eatReach(rb) + magnetExtra() + J.fit * 0.4) ** 2; // (the Suction skill's magnet helps)
  }
  return Math.hypot(J.x - boat.x, J.y - boat.y) < L * 0.6 + J.fit * 0.4;
}

// Caught: an eighth of the way through the stage at one go (it counts toward the combo too).
function jackCatch(J) {
  const S = STAGES[boat.stage], top = isFinite(S.evolveAt) ? S.evolveAt : S.maxLen, L = boat.lenTarget;
  const L2 = Math.min(top, L + (top - S.len0) * JACK_WORTH);
  JACK.it = null;
  JACK.caught++;
  JACK.banner = 2.2;
  comboHit();
  const [sx, sy] = [J.vis ? J.sx : VW / 2, J.vis ? J.sy : VH / 2];
  for (let i = 0; i < 60; i++) { const a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 90; JACK.fx.push({ x: sx, y: sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0.6 + Math.random() * 0.8, c: Math.random() < 0.3 ? '#ffffff' : Math.random() < 0.5 ? '#ffe27a' : '#f5c84a' }); }
  if (!boat.cls.space) { sparkle(J.x, J.y, 40, J.fit, boat.cls.len * 1.4); if (J.kind === 'boat') splash(J.x, J.y, 14, J.fit); }
  grow((L2 * L2 - L * L) / GROW_K, 'raw');
  boat.flash = 0.6;
}

// ---- sprites ----------------------------------------------------------------------------
// Any sprite, gilded: its shading mapped onto a ramp of golds (outlines stay dark).
const _gilt = new Map();
function gild(cv, key) {
  let g = _gilt.get(key);
  if (g) return g;
  const w = cv.width, h = cv.height;
  if (!w || !h) return cv;
  const src = cv.getContext('2d').getImageData(0, 0, w, h), d = new Uint32Array(src.data.buffer), out = new Uint32Array(w * h);
  for (let i = 0; i < d.length; i++) {
    const c = d[i], a = c >>> 24;
    if (a < 40) continue;
    const l = ((c & 255) * 0.3 + ((c >>> 8) & 255) * 0.55 + ((c >>> 16) & 255) * 0.15) / 255;
    out[i] = l < 0.12 ? JACK_GOLD[0] : JACK_GOLD[clamp(1 + Math.floor(Math.pow(l, 0.8) * 6.4), 1, 7)];
  }
  g = bufToCanvas(out, w, h);
  if (_gilt.size > 60) _gilt.delete(_gilt.keys().next().value);
  _gilt.set(key, g);
  return g;
}

// A star, R px: a glowing ball, white-hot in the middle, in a little dithered corona, with
// diffraction spikes (longer on the bigger ones) that twinkle (frame tw of 2).
function starSprite(R, col, tw = 0) {
  return spaceSprite('st' + R + col + tw, () => {
    const E = 1.6, sp = Math.round(R * (2.2 + tw * 0.5) + 2), W = Math.max(Math.ceil(R * E), sp) * 2 + 1, c = new Uint32Array(W * W), S = SS(col), WH = pk('#ffffff');
    const C = (W - 1) / 2;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const dx = i - C, dy = j - C, r = Math.hypot(dx, dy) / R, o = j * W + i;
      if (r <= 1) { const l = Math.sqrt(1 - r * r) + (bayer(i, j) - 0.5) * 0.25; c[o] = l > 0.82 ? WH : l > 0.6 ? S.l2 : l > 0.35 ? S.l1 : S.base; continue; }
      if (r < E && Math.pow(1 - (r - 1) / (E - 1), 2) * 0.65 > bayer(i, j)) { c[o] = S.base; continue; }
      // the spikes: a cross, thinning out
      const ax = Math.abs(dx), ay = Math.abs(dy);
      if ((ax < 0.6 && ay < sp) || (ay < 0.6 && ax < sp)) { const q = Math.max(ax, ay) / sp; if (1 - q > bayer(i, j) * 0.9) c[o] = q < 0.4 ? WH : S.l1; }
    }
    return { cv: bufToCanvas(c, W, W), R: W / 2 };
  });
}

// A seam of gold, r px: a glinting nugget cluster.
function seamSprite(r) {
  return gild(starSprite(Math.max(1, r), '#f0c15a').cv, 'seam' + r);
}

// a twinkle: a 4-point star, now and then, somewhere on it
function jackTwinkle(x, y, w, h, seed) {
  const ph = (T * 1.7 + seed * 0.001) % 1;
  if (ph > 0.35) return;
  const k = Math.floor(T * 1.7 + seed * 0.001), px = Math.round(x + (hash01(k, seed, 9900) - 0.5) * w * 0.8), py = Math.round(y + (hash01(k, seed, 9901) - 0.5) * h * 0.8), s = ph < 0.12 || ph > 0.24 ? 1 : 2;
  G.fillStyle = '#ffffff';
  G.fillRect(px - s, py, 2 * s + 1, 1); G.fillRect(px, py - s, 1, 2 * s + 1);
}
function jackHalo(x, y, r) {
  const q = 0.18 + 0.08 * Math.sin(T * 5);
  G.fillStyle = `rgba(255,214,110,${q.toFixed(3)})`;
  G.beginPath(); G.ellipse(x, y, r * 1.25, r * 0.8, 0, 0, Math.PI * 2); G.fill();
}
function jackAlpha(J) { return J.gone ? Math.max(0, 1 - J.gone / 1.5) : Math.min(1, J.t / 0.6); }

// ---- drawing in each realm ------------------------------------------------------------------
// The world (render(), main.js): a boat goes in the depth-sorted list, an airship over it.
function jackWorldList(list, ox, oy, R) {
  const J = JACK.it;
  if (J && J.kind === 'boat') list.push({ y: J.y, d: () => drawJackBoat(J, ox, oy, R) });
}
function drawJackBoat(J, ox, oy, R) {
  const Rs = R * J.fit / 12, k = dirIndex(J.a), s = boatSprite(BOAT_DEFS.sail1, Rs, k, true);
  const cv = gild(s.cv, 'b' + Rs.toFixed(3) + ':' + k), x = Math.round(J.x * R) - ox, y = Math.round(J.y * R) - oy;
  G.globalAlpha = jackAlpha(J);
  jackHalo(x, y - s.cv.height * 0.25, s.cv.width * 0.45);
  G.drawImage(cv, x - Math.round(s.ax), y - Math.round(s.ay) + (Math.sin(T * 2.2) > 0.3 ? -1 : 0));
  jackTwinkle(x, y - s.cv.height * 0.3, s.cv.width, s.cv.height, J.seed);
  G.globalAlpha = 1;
  jackSeen(J, x, y);
}
function drawJackAir(ox, oy, R) {
  const J = JACK.it;
  if (!J || J.kind !== 'airship') return;
  const dir = dirIndexN(J.a, 16), A = { ci: 1, L: Math.round(J.fit) }, s = airshipSprite(A, dir, R), cv = gild(s.cv, 'a' + A.L + ':' + dir + ':' + R);
  const x = Math.round(J.x * R) - ox, y = Math.round((J.y - boat.alt * 0.9) * R) - oy;
  G.globalAlpha = 0.22 * jackAlpha(J);
  G.drawImage(spriteShadow(s), x + s.x + Math.round(boat.alt * R * 0.18), Math.round(J.y * R) - oy + s.y + Math.round(boat.alt * R * 0.09));
  G.globalAlpha = jackAlpha(J);
  jackHalo(x, y, cv.width * 0.4);
  G.drawImage(cv, x + s.x, y + s.y);
  jackTwinkle(x, y, cv.width * 0.8, cv.height * 0.5, J.seed);
  G.globalAlpha = 1;
  jackSeen(J, x, y);
}
// Orbit (renderSpace): the seam on the planet's face, rolling with it.
function drawJackOrbit(pcx, pcy, P) {
  const J = JACK.it;
  if (!J || J.kind !== 'seam') return;
  const v = globeView(SPACE.rot, J.b), x = pcx + v[0] * P, y = pcy + v[1] * P;
  J.dir = Math.atan2(v[1], v[0]);
  if (v[2] < 0.05) { J.vis = false; J.hid = true; return; } // round the back
  J.hid = false;
  const r = Math.max(2, Math.round(J.fit * ZOOM * 0.5 * Math.sqrt(v[2]))), sp = seamSprite(r);
  G = ctx;
  ctx.globalAlpha = jackAlpha(J);
  jackHalo(x, y, r * 1.6);
  ctx.drawImage(sp, Math.round(x - sp.width / 2), Math.round(y - sp.height / 2));
  jackTwinkle(x, y, sp.width, sp.height, J.seed);
  ctx.globalAlpha = 1;
  jackSeen(J, x, y);
}
// Where it was drawn (art px of the frame), so the edge marker knows whether to show.
function jackSeen(J, x, y) {
  const fx = (GW - VW) / 2, fy = (GH - VH) / 2; // (the world is drawn into a bigger frame while the planet curves)
  J.sx = x - (G === ctx ? 0 : fx); J.sy = y - (G === ctx ? 0 : fy);
  const [visW, visH] = titleVis();
  J.vis = J.sx > 4 && J.sy > 4 && J.sx < visW - 4 && J.sy < visH - 4;
  J.drawn = FRAME;
}

// On top of everything: the marker at the screen's edge while it's out of view, the burst
// when it's caught, and a word to say so.
function drawJackEdge() {
  const J = JACK.it;
  if (GUIDES.on && J && !J.gone && J.t > 0.3 && (!J.vis || J.hid || J.drawn !== FRAME)) {
    let a;
    if (J.kind === 'seam') a = J.dir ?? 0;
    else if (J.drawn === FRAME) a = Math.atan2(J.sy - VH / 2, J.sx - VW / 2);
    else a = Math.atan2(J.y - boat.y, J.x - boat.x);
    edgeChevron(a, '#f5c84a', '#fff4c0');
  }
  for (const p of JACK.fx) { ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1); }
  ctx.globalAlpha = 1;
  if (JACK.banner > 0) {
    const s = pixText('JACKPOT!', '#ffe27a'), [visW, visH] = titleVis(), u = 2.2 - JACK.banner;
    ctx.globalAlpha = Math.min(1, JACK.banner * 1.5);
    ctx.drawImage(s.cv, Math.round((visW - s.W) / 2), Math.round(visH * 0.22 - Math.min(1, u * 4) * 6));
    ctx.globalAlpha = 1;
  }
}

// A chevron at the edge of the visible screen, pointing out along angle a, bobbing outward.
function edgeChevron(a, col, hi, label) {
  const [visW, visH] = titleVis(), cx = visW / 2, cy = visH / 2, ca = Math.cos(a), sa = Math.sin(a);
  const tx = Math.abs(ca) > 1e-6 ? ((ca > 0 ? visW - 9 : 9) - cx) / ca : Infinity, ty = Math.abs(sa) > 1e-6 ? ((sa > 0 ? visH - 12 : 9) - cy) / sa : Infinity;
  const t = Math.min(tx, ty), bob = Math.sin(T * 6) > 0 ? 1 : 0, x = cx + ca * (t - 2 + bob), y = cy + sa * (t - 2 + bob);
  for (const [c, w] of [[P_OUT_HEX, 3], [col, 1]]) { // a double chevron, outlined
    ctx.fillStyle = c;
    for (const back of [0, 4]) for (let k = -4; k <= 4; k++) for (let th = 0; th < 2; th++) {
      const u = -Math.abs(k) * 0.9 - th - back, v = k;
      const px = Math.round(x + ca * u - sa * v), py = Math.round(y + sa * u + ca * v);
      ctx.fillRect(px - (w >> 1), py - (w >> 1), w, w);
    }
  }
  ctx.fillStyle = hi;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  if (label) {
    const s = pixText(label, col);
    ctx.drawImage(s.cv, Math.round(clamp(x - ca * 24 - s.W / 2, 2, visW - s.W - 2)), Math.round(clamp(y - sa * 18 - s.H / 2 + (Math.abs(sa) < 0.7 ? 12 : 0), 2, visH - s.H - 2)));
  }
}
const P_OUT_HEX = '#1a1430';

// ---- landfall ----------------------------------------------------------------------------
// Out over open sea in the sky ship (no continent anywhere near the view) for a few seconds,
// a green chevron at the edge of the screen points to the nearest coast. The coast is found
// a couple of rays a frame, so it never costs a hitch.
const LANDFALL = { t: 0, show: 0, best: null, scan: null, k: 0, near: false, nt: 0 };
function updateLandfall(dt) {
  const L = LANDFALL;
  if (boat.cls.def !== 'sky') { L.t = 0; L.show = 0; L.best = null; L.scan = null; return; }
  if ((L.nt -= dt) <= 0) {
    L.nt = 0.5;
    const [vw, vh] = viewUnits();
    L.near = continentNear(cam.x - vw, cam.y - vh, cam.x + vw, cam.y + vh);
  }
  L.t = L.near ? 0 : L.t + dt;
  if (!L.scan) L.scan = { k: 0, best: null, x: boat.x, y: boat.y };
  const S = L.scan, keep = CONT_FINEST;
  CONT_FINEST = 64;
  for (let n = 0; n < 2 && S.k < 32; n++, S.k++) {
    const a = (S.k / 32) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    for (let r = 0; r < 160000 && (!S.best || r < S.best.r); r += Math.max(80, r * 0.03)) {
      if (contDist(S.x + ca * r, S.y + sa * r) > 0) { S.best = { r, a }; break; }
    }
  }
  CONT_FINEST = keep;
  if (S.k >= 32) { L.best = S.best; L.scan = null; }
  L.show += ((L.t > 5 && L.best ? 1 : 0) - L.show) * (1 - Math.exp(-dt * 2));
}
function drawLandfall() {
  const L = LANDFALL;
  if (!GUIDES.on || L.show < 0.05 || !L.best) return; // (the arrow is off by default; the scan still steers the drones)
  const x = boat.x + Math.cos(L.best.a) * L.best.r - boat.x, y = boat.y + Math.sin(L.best.a) * L.best.r - boat.y;
  ctx.globalAlpha = L.show;
  edgeChevron(Math.atan2(y, x), '#7cd65a', '#e8ffd0', (L.best.r * UNIT_KM).toFixed(0) + ' km to land');
  ctx.globalAlpha = 1;
}
