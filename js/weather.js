'use strict';
// ---------------------------------------------------------------------------
// Weather and heavy traffic at the sky ship's height.
//   - huge cargo drones and cargo airships: food (airships once you're big
//     enough to fit them)
//   - thunderstorms (towering cumulonimbus with anvil tops, rain curtains and
//     lightning) and the odd supercell (a rotating spiral with a tornado):
//     far too big for now, they're the sky fortress's meal
//   - from 30% grown, the small clouds themselves
// All of it lives in world units; drones and airships fly at the ship's
// height, storms tower above it.
// For the floating island the storms come sized to it, so some are food, and
// hurricanes (far too big: the floating continent's) wheel past high above.
// ---------------------------------------------------------------------------

const drones = [], airships = [], storms = [];
const DRONE_COLS = ['#f0b043', '#e0473f', '#3f7fd1', '#39a68e', '#eef1f6'];
const AIRSHIP_COLS = [['#eef1f6', '#e0473f'], ['#f7d046', '#3f7fd1'], ['#d6dbe6', '#39a68e'], ['#f39ac0', '#8b62d1']];
const CLOUD_EAT_AT = 0.3; // fraction of the way to full size before clouds are fair game

// ---- sprites ----------------------------------------------------------------------------
const _wxSpr = new Map();
function wxCache(key, make) {
  let s = _wxSpr.get(key);
  if (!s) {
    if (_wxSpr.size > 400) _wxSpr.delete(_wxSpr.keys().next().value); // forget the oldest
    s = make();
    _wxSpr.set(key, s);
  }
  return s;
}

// A quad-rotor cargo drone of span S carrying a shipping container.
function droneSprite(d, R) {
  return wxCache('d' + d.ci + ':' + Math.round(d.S) + ':' + R, () => {
    const S = d.S, P = new Painter(R, -S * 0.75, -S * 0.75, S * 0.75, S * 0.75);
    const C = SS(DRONE_COLS[d.ci]), ARM = SS('#5a5470'), DISC = pk('#e4ecf5', 120), RIM = pk('#b9c3d6', 200);
    P.line(-S * 0.45, -S * 0.45, S * 0.45, S * 0.45, S * 0.07, ARM.base);
    P.line(S * 0.45, -S * 0.45, -S * 0.45, S * 0.45, S * 0.07, ARM.base);
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      P.ellipse(u * S * 0.45, v * S * 0.45, S * 0.24, S * 0.24, (nx, ny) => nx * nx + ny * ny > 0.78 ? RIM : DISC);
      P.ellipse(u * S * 0.45, v * S * 0.45, S * 0.05, S * 0.05, ARM.d1);
    }
    P.rect(-S * 0.32, -S * 0.22, S * 0.64, S * 0.3, (i, j, iw, ih) => j === 0 ? C.l2 : i % Math.max(2, Math.round(S * R * 0.08)) === 0 ? C.d1 : C.l1);
    P.rect(-S * 0.32, S * 0.08, S * 0.64, S * 0.14, (i, j, iw) => i >= iw - Math.max(1, iw >> 3) ? C.d2 : C.d1);
    P.rect(-S * 0.04, -S * 0.3, S * 0.08, S * 0.08, pk('#e0473f'));
    P.outline(P_OUT);
    return P.sprite();
  });
}

// A cargo airship L long, heading dir (of 16).
function airshipSprite(a, dir, R) {
  return wxCache('a' + a.ci + ':' + Math.round(a.L) + ':' + dir + ':' + R, () => {
    const L = a.L, Wd = L * 0.28, ang = (dir / 16) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
    const [c1, c2] = AIRSHIP_COLS[a.ci].map(c => SS(c));
    const P = new Painter(R, -L * 0.62, -L * 0.62, L * 0.62, L * 0.62);
    P.each(-L * 0.62, -L * 0.62, L * 0.62, L * 0.62, (lx, ly) => {
      const u = lx * ca + ly * sa, v = -lx * sa + ly * ca;
      const e = (u / (L / 2)) ** 2 + (v / (Wd / 2)) ** 2;
      if (e <= 1) {
        const lit = -(lx * 0.5 + ly) / (Wd / 2) - e * 0.5;
        if (Math.abs(v) < Wd * 0.09 && u > -L * 0.3) return lit > 0 ? c2.l1 : c2.base; // livery stripe
        if (Math.abs(u % (L * 0.12)) < L * 0.006) return c1.d1;                        // envelope panels
        return lit > 0.35 ? c1.l2 : lit > -0.2 ? c1.base : lit > -0.6 ? c1.d1 : c1.d2;
      }
      // four tail fins
      if (u < -L * 0.32 && u > -L * 0.5) {
        const k = (-L * 0.32 - u) / (L * 0.18);
        if (Math.abs(v) < Wd * (0.5 + k * 0.55) && Math.abs(v) > Wd * 0.4) return c2.d1;
      }
      return 0;
    });
    P.outline(P_OUT);
    return P.sprite();
  });
}

// A towering thunderstorm: billowing blobs rising from a flat dark base to an anvil.
function makeStorm(x, y, W, seed) {
  const R = rng(seed), blobs = [];
  const H = W * (0.5 + R() * 0.2);
  for (let i = 0; i < 7; i++) blobs.push([(i / 6 - 0.5) * W * 0.8 + (R() - 0.5) * W * 0.08, -W * 0.08 - R() * W * 0.06, W * (0.12 + R() * 0.06)]);
  for (let i = 0; i < 8; i++) { const t = i / 7; blobs.push([(R() - 0.5) * W * 0.3 * (1 - t * 0.5), -W * 0.12 - t * H * 0.8, W * (0.13 - t * 0.04 + R() * 0.03)]); }
  return { kind: 'storm', x, y, W, H, blobs, anvil: { w: W * (0.7 + R() * 0.25), h: W * 0.17, dx: W * (0.08 + R() * 0.1), y: -H - W * 0.02 }, seed, bolt: null, nextBolt: 1 + R() * 3 };
}

function stormSprite(st, R) {
  return wxCache('s' + st.seed + ':' + R, () => {
    const { W, H, blobs, anvil } = st, x0 = -W * 0.8, x1 = W * 0.8, y0 = anvil.y - anvil.h * 1.4, y1 = W * 0.06;
    const Wp = Math.ceil((x1 - x0) * R) + 2, Hp = Math.ceil((y1 - y0) * R) + 2;
    const c = new Uint32Array(Wp * Hp);
    const TOP = pk('#f4f6fb'), LIT = pk('#dde2ee'), MID = pk('#b6bdd1'), DIM = pk('#8d95b0'), BASE = pk('#646b88'), DEEP = pk('#4e5470');
    for (let j = 0; j < Hp; j++) for (let i = 0; i < Wp; i++) {
      const wx = x0 + (i + 0.5) / R, wy = y0 + (j + 0.5) / R;
      // the anvil: a wide flat sheet sheared downwind
      const ax = (wx - anvil.dx) / anvil.w, ay = (wy - anvil.y) / anvil.h, an = vnoise(wx / W * 9, wy / W * 9, st.seed & 1023);
      const ae = ax * ax + ay * ay * (ay > 0 ? 3 : 1) - (an - 0.5) * 0.7 - Math.max(0, -ay) * 0.15; // a billowing, ragged sheet
      if (ae <= 1) { const lt = -ay * 0.8 - ax * 0.25 + (an - 0.5) * 0.9; c[j * Wp + i] = ay > 0.35 ? DIM : lt > 0.45 ? TOP : lt > -0.1 ? LIT : MID; continue; }
      let bd = -1e9, bx = 0, by = 0, br = 1;
      for (const b of blobs) { const k = b[2] - Math.hypot(wx - b[0], (wy - b[1]) * 1.1); if (k > bd) { bd = k; bx = wx - b[0]; by = wy - b[1]; br = b[2]; } }
      if (bd < 0 || wy > 0) continue;
      const lit = (-bx * 0.45 - by) / br + (hash01(i, j, st.seed & 1023) - 0.5) * 0.25, hy = -wy / (H + W * 0.1);
      c[j * Wp + i] = wy > -W * 0.04 ? DEEP : lit > 0.45 ? (hy > 0.5 ? TOP : LIT) : lit > -0.1 ? (hy > 0.35 ? LIT : MID) : hy > 0.3 ? MID : hy > 0.12 ? DIM : BASE;
    }
    outlineBuf(c, Wp, Hp, pk('#7d86a3'));
    return { cv: bufToCanvas(c, Wp, Hp), x: Math.floor(x0 * R), y: Math.floor(y0 * R) };
  });
}

// A supercell: a vast rotating disc of cloud bands around a dark core.
function makeSupercell(x, y, r, seed) {
  return { kind: 'supercell', x, y, W: r * 2, r, seed, bolt: null, nextBolt: 0.5 + Math.random() * 2, tdx: r * 0.25, tdy: r * 0.12 };
}

const SC_FRAMES = 8;
// The spiral's look comes from two shared tables, both periodic in the bands' phase (so a
// storm's 8-frame turn loops seamlessly): the bands' profile, and a turbulent texture that
// tears them into feathers and cloud streets. Per storm and zoom, the geometry (band
// phase, distance out, the envelope) is worked out once; each frame is then lookups.
const SC_TAB = (() => {
  const NQ = 48, NP = 256, arms = new Float32Array(NP), noise = new Float32Array(NQ * NP);
  for (let p = 0; p < NP; p++) {
    const a = p / NP * Math.PI * 2;
    arms[p] = Math.pow(0.5 + 0.5 * Math.cos(a), 1.7);
    for (let q = 0; q < NQ; q++) noise[q * NP + p] = fbm(Math.cos(a) * 1.6 + q * 0.23, Math.sin(a) * 1.6 + q * 0.11, 9890, 4) - 0.5;
  }
  return { NQ, NP, arms, noise };
})();
const SC_COLS = ['#59617f', '#757e9c', '#9aa3bc', '#bfc7d8', '#dde3ee', '#f3f6fb', '#ffffff'].map(h => pk(h));
const SC_CORE = ['#5d6482', '#6c7491', '#7d86a3'].map(h => pk(h));

function supercellGrid(sc, R) {
  if (sc.grid && sc.grid.R === R) return sc.grid;
  const r = sc.r, Wp = Math.ceil(2.16 * r * R) + 4, n = Wp * Wp, half = Wp / 2, seed = sc.seed & 1023;
  const m = sc.eye ? 3 : 2, tight = sc.eye ? 4.4 : 3.4, wind = sc.eye ? 0.6 : 0.35;
  const base = new Float32Array(n), env = new Float32Array(n), core = new Float32Array(n), qi = new Uint8Array(n), kind = new Uint8Array(n);
  for (let j = 0; j < Wp; j++) for (let i = 0; i < Wp; i++) {
    const dx = (i + 0.5 - half) / R, dy = (j + 0.5 - half) / R, th = Math.atan2(dy, dx), q = Math.hypot(dx, dy) / r, k = j * Wp + i;
    const edge = 0.8 + 0.22 * vnoise(th * 2.2 + 3, 1.7, seed);
    if (q > edge * 1.1) continue;
    kind[k] = 1;
    base[k] = m * th - tight * Math.log(q + 0.04);
    qi[k] = Math.min(SC_TAB.NQ - 1, (q / 1.1 * SC_TAB.NQ) | 0);
    env[k] = smooth01(edge * 1.1, edge * 0.5, q) * (1 + 0.28 * Math.cos(th - wind)); // ragged rim, heavier downwind
    core[k] = smooth01(sc.eye ? 0.5 : 0.4, sc.eye ? 0.14 : 0.08, q);                    // the dense middle
    if (sc.eye) { if (q < 0.075) kind[k] = 3; else if (q < 0.125) kind[k] = 4; }       // a clear eye, its bright wall
    else if (q < 0.055) kind[k] = 5;                                                    // the darker wall cloud, turning
  }
  sc.grid = { R, Wp, base, env, core, qi, kind, D: new Float32Array(n) };
  return sc.grid;
}

function supercellSprite(sc, R, f) {
  return wxCache('c' + sc.seed + ':' + R + ':' + f, () => {
    const g = supercellGrid(sc, R), { Wp, base, env, core, qi, kind, D } = g, n = Wp * Wp, c = new Uint32Array(n);
    const { NP, arms, noise } = SC_TAB, kP = NP / (Math.PI * 2), ph = (f / SC_FRAMES) * Math.PI * 2; // (one turn of the band phase per loop)
    for (let k = 0; k < n; k++) {
      if (!kind[k]) { D[k] = 0; continue; }
      const pi = (((base[k] + ph) * kP) | 0) & (NP - 1) || 0, nz = noise[qi[k] * NP + pi];
      D[k] = core[k] * 1.2 + env[k] * (0.18 + 0.85 * arms[pi] + 0.75 * nz);
    }
    // relief: lit where the cloud rises toward the light (up and to the left), shadowed beyond
    const ul = 2 * (Wp + 1);
    for (let j = 0; j < Wp; j++) for (let i = 0; i < Wp; i++) {
      const k = j * Wp + i, t = kind[k];
      if (!t || t === 3) continue;
      if (t === 5) { c[k] = SC_CORE[(((((base[k] + ph) * 2) | 0) % 3) + 3) % 3]; continue; } // (striated as it turns)
      const d = D[k];
      if (d < 0.24 + bayer(i, j) * 0.3) continue; // a dithered, feathery fringe
      const s = d - (k >= ul ? D[k - ul] : 0), l = (t === 4 ? 0.9 : d * 0.62) + s * 2.6 + (bayer(i, j) - 0.5) * 0.12;
      c[k] = SC_COLS[clamp(Math.round(l * 6), 0, 6)];
    }
    return { cv: bufToCanvas(c, Wp, Wp), x: -Math.round(Wp / 2), y: -Math.round(Wp / 2) };
  });
}

// ---- behaviour ----------------------------------------------------------------------------
function stormBase(st) { return st.kind === 'storm' ? boat.alt * 0.7 : boat.alt * (st.kind === 'hurricane' ? 3 : 2.4); }

// A hurricane: a supercell-like spiral hundreds of km across, with a clear eye.
function makeHurricane(x, y, r, seed) {
  const s = makeSupercell(x, y, r, seed);
  s.kind = 'hurricane'; s.eye = true;
  return s;
}

function updateWeather(dt) {
  if (!boat.cls.fly) { drones.length = 0; airships.length = 0; storms.length = 0; return; }
  const [vw, vh] = viewUnits(), diag = Math.hypot(vw, vh), C = boat.cls, len = C.len, isle = C.def === 'isle';
  const around = (k) => { const a = Math.random() * Math.PI * 2, d = diag * k; return [cam.x + Math.cos(a) * d, cam.y + Math.sin(a) * d, a]; };
  if (drones.length < 4 && smallFade(130) > 0 && Math.random() < dt * 0.7) {
    let [x, y, a] = around(0.75), h = a + Math.PI + (Math.random() - 0.5) * 1.2;
    // out at sea, most of them are bound for the nearest coast: follow them to land
    if (LANDFALL.best && LANDFALL.t > 3 && Math.random() < 0.7) {
      const la = LANDFALL.best.a, side = (Math.random() - 0.5) * diag * 0.8;
      x = cam.x - Math.cos(la) * diag * 0.75 - Math.sin(la) * side; y = cam.y - Math.sin(la) * diag * 0.75 + Math.cos(la) * side; h = la + (Math.random() - 0.5) * 0.25;
    }
    drones.push({ x, y, a: h, spd: C.maxSpd * (0.2 + Math.random() * 0.25), S: 60 + Math.random() * 70, ci: (Math.random() * DRONE_COLS.length) | 0, ph: Math.random() * 6 });
  }
  if (airships.length < 2 && smallFade(400) > 0 && Math.random() < dt * 0.15) {
    const [x, y, a] = around(0.8);
    airships.push({ x, y, a: a + Math.PI + (Math.random() - 0.5) * 0.8, spd: C.maxSpd * (0.08 + Math.random() * 0.08), L: 170 + Math.random() * 230, ci: (Math.random() * AIRSHIP_COLS.length) | 0 });
  }
  const nStorm = storms.filter(s => s.kind === 'storm').length, nSuper = storms.filter(s => s.kind === 'supercell').length;
  if (nStorm < 2 && Math.random() < dt * 0.25) {
    const [x, y] = around(1.1);
    storms.push(makeStorm(x, y, isle ? len * (0.5 + Math.random() * 1.1) : Math.max(500, len * 2.2) * (0.8 + Math.random() * 0.5), (Math.random() * 1e9) | 0));
  }
  if (nSuper < 1 && Math.random() < dt * (isle ? 0.06 : 0.02)) {
    const [x, y] = around(1.4);
    storms.push(makeSupercell(x, y, isle ? len * (0.3 + Math.random() * 0.6) : Math.max(900, len * 3.5) * (0.8 + Math.random() * 0.4), (Math.random() * 1e9) | 0));
  }
  if (isle && growthProgress() > 0.3 && !storms.some(s => s.kind === 'hurricane') && Math.random() < dt * 0.04) {
    const [x, y, a] = around(1.5), h = makeHurricane(x, y, len * (2 + Math.random()), (Math.random() * 1e9) | 0);
    h.vx = -Math.cos(a) * len * 0.12; h.vy = -Math.sin(a) * len * 0.12; // wheeling slowly across
    storms.push(h);
  }
  for (const list of [drones, airships]) for (let i = list.length - 1; i >= 0; i--) {
    const v = list[i];
    v.x += Math.cos(v.a) * v.spd * dt; v.y += Math.sin(v.a) * v.spd * dt;
    if (Math.hypot(v.x - cam.x, v.y - cam.y) > diag * 1.5) list.splice(i, 1);
  }
  for (let i = storms.length - 1; i >= 0; i--) {
    const s = storms[i];
    s.x += (s.vx ?? WIND * 6) * dt; s.y += (s.vy ?? WIND * 2) * dt;
    s.nextBolt -= dt;
    if (s.bolt) { s.bolt.t -= dt; if (s.bolt.t <= 0) s.bolt = null; }
    if (s.nextBolt <= 0) {
      s.nextBolt = (s.kind === 'supercell' ? 0.6 : 1.2) + Math.random() * 3;
      const k = s.kind === 'supercell' ? s.r * 0.7 : s.W * 0.3, a = Math.random() * Math.PI * 2;
      s.bolt = { x: s.x + Math.cos(a) * k * Math.random(), y: s.y + Math.sin(a) * k * Math.random() * 0.6, seed: (Math.random() * 1e6) | 0, t: 0.18 };
    }
    if (Math.hypot(s.x - cam.x, s.y - cam.y) > diag * 2.6 + s.W) storms.splice(i, 1);
  }
}

// Drones, airships and (from 30% grown) clouds the sky ship runs into.
// (x0, y0)-(x1, y1): the box around every mouth, for finding clouds
function captureWeather(near, x0, y0, x1, y1) {
  const R = RZ;
  for (let i = drones.length - 1; i >= 0; i--) {
    const d = drones[i];
    if (!near(d.x, d.y, d.S * 0.35) || !canEat('drone', d.S)) continue;
    const s = droneSprite(d, R);
    absorb(null, d.x, d.y - boat.alt, 110 * (d.S / 80) ** 2, relSpr(s.cv, s.x, s.y));
    ate('drone', d.x, d.y);
    drones.splice(i, 1);
  }
  for (let i = airships.length - 1; i >= 0; i--) {
    const a = airships[i];
    if (!near(a.x, a.y, a.L * 0.2) || !canEat('airship', a.L)) continue;
    const s = airshipSprite(a, dirIndexN(a.a, 16), R);
    absorb(null, a.x, a.y - boat.alt * 0.9, 650 * (a.L / 300) ** 2, relSpr(s.cv, s.x, s.y));
    ate('airship', a.x, a.y);
    airships.splice(i, 1);
  }
  if (growthProgress() < CLOUD_EAT_AT || smallFade(CLOUD_FIT) <= 0) return;
  const pad = boat.cls.len * 0.5;
  forEachCloud(x0 - pad, y0 - pad, x1 + pad, y1 + pad, (id, cl, wx, wy) => {
    const gx = wx + cl.W / 2, gy = wy + cl.H * 0.5; // where it is: the middle of its shadow
    if (!near(gx, gy, cl.W * 0.35) || !canEat('cloud', cl.W)) return;
    const s = cloudSprite(cl, R);
    absorb(id, wx - 34 + cl.W / 2, wy - 86 + cl.H / 2, 30, relSpr(s.cv, -Math.round(cl.W * R / 2), -Math.round(cl.H * R / 2)));
    ate('cloud', gx, gy, { id });
  });
}

// ---- drawing ------------------------------------------------------------------------------
// On the ground: shadows of everything up there, and the rain under the storms.
function drawWeatherGround(ox, oy, R) {
  if (!boat.cls.fly) return;
  for (const s of storms) {
    const x = Math.round(s.x * R) - ox, y = Math.round(s.y * R) - oy, w = Math.round(s.W * R * 0.5);
    // a soft round shadow (a spiral storm's as wide as it is; a thunderhead's under its tower)
    const sw = s.kind === 'storm' ? w : Math.round(s.r * R * 0.85);
    G.fillStyle = 'rgba(16,20,56,0.12)';
    G.beginPath(); G.ellipse(x, y, sw, sw * (s.kind === 'storm' ? 0.5 : 0.8), 0, 0, Math.PI * 2); G.fill();
    G.beginPath(); G.ellipse(x, y, sw * 0.7, sw * (s.kind === 'storm' ? 0.35 : 0.56), 0, 0, Math.PI * 2); G.fill();
  }
  const dx = Math.round(boat.alt * R * 0.18);
  for (const d of drones) {
    const s = droneSprite(d, R);
    G.globalAlpha = 0.25;
    G.drawImage(spriteShadow(s), Math.round(d.x * R) - ox + s.x + dx, Math.round(d.y * R) - oy + s.y + (dx >> 1));
  }
  for (const a of airships) {
    const s = airshipSprite(a, dirIndexN(a.a, 16), R);
    G.globalAlpha = 0.25;
    G.drawImage(spriteShadow(s), Math.round(a.x * R) - ox + s.x + dx, Math.round(a.y * R) - oy + s.y + (dx >> 1));
  }
  G.globalAlpha = 1;
}

// At the ship's height (drawn before it): drones and airships.
function drawAirTraffic(ox, oy, R) {
  if (!boat.cls.fly) return;
  const alt = boat.alt;
  for (const a of airships) {
    const s = airshipSprite(a, dirIndexN(a.a, 16), R);
    G.drawImage(s.cv, Math.round(a.x * R) - ox + s.x, Math.round((a.y - alt * 0.9) * R) - oy + s.y);
  }
  for (const d of drones) {
    const s = droneSprite(d, R);
    const bob = Math.sin(T * 2 + d.ph) > 0.6 ? -1 : 0;
    G.drawImage(s.cv, Math.round(d.x * R) - ox + s.x, Math.round((d.y - alt) * R) - oy + s.y + bob);
    if (((T * 2 + d.ph) % 1) < 0.5) { // blinking beacon
      G.fillStyle = '#ff5a46';
      G.fillRect(Math.round(d.x * R) - ox, Math.round((d.y - alt - d.S * 0.26) * R) - oy + bob, 1, 1);
    }
  }
}

// Where a tornado touches down: over water a waterspout's spray, a ring of white mist
// whirling round its foot; over land a churning cloud of dust and debris.
function drawTouchdown(s, x, y, w, R) {
  const wet = terrainAt(s.x + s.tdx, s.y + s.tdy) <= T_SURF, rr = Math.max(3, w * 1.1), n = Math.round(10 + rr * 2);
  const cols = wet ? ['#ffffff', '#e8fbff', '#bfe9f5', '#a6c8de'] : ['#b8956a', '#9c7a52', '#7d6146', '#d4b88f'];
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2 + T * (wet ? 5 : 3.5), rad = rr * (0.45 + 0.55 * hash01(k, s.seed & 1023, 7980)), lift = hash01(k, 3, 7981) * rr * (wet ? 0.9 : 0.6);
    const px = Math.round(x + Math.cos(a) * rad), py = Math.round(y + Math.sin(a) * rad * 0.35 - lift * (0.5 + 0.5 * Math.sin(a * 2 + T * 4)));
    G.fillStyle = cols[k % cols.length];
    G.globalAlpha = wet ? 0.85 : 0.7;
    G.fillRect(px, py, k % 3 ? 1 : 2, 1);
  }
  G.globalAlpha = 1;
  if (wet) { G.fillStyle = 'rgba(232,251,255,0.35)'; G.beginPath(); G.ellipse(x, y, rr * 1.2, rr * 0.4, 0, 0, Math.PI * 2); G.fill(); } // the churned sea at its foot
}

function drawBolt(b, x0, y0, x1, y1) {
  const R = rng(b.seed), n = 7;
  let px = x0, py = y0;
  G.fillStyle = '#fffbe0';
  for (let i = 1; i <= n; i++) {
    const t = i / n, x = x0 + (x1 - x0) * t + (i < n ? (R() - 0.5) * 14 : 0), y = y0 + (y1 - y0) * t;
    const steps = Math.max(Math.abs(x - px), Math.abs(y - py)) | 0;
    for (let k = 0; k <= steps; k++) G.fillRect(Math.round(px + (x - px) * k / (steps || 1)), Math.round(py + (y - py) * k / (steps || 1)), 1, 1);
    px = x; py = y;
  }
}

// Above the ship: storms and supercells, with rain, lightning and tornadoes.
// Returns true when one covers the ship (so a ghost of it can be shown).
function drawStorms(ox, oy, R) {
  if (!boat.cls.fly || !storms.length) return false;
  let covers = false;
  const sx = Math.round(boat.x * R) - ox, sy = Math.round((boat.y - boat.alt) * R) - oy;
  for (const s of storms) {
    const base = stormBase(s), x = Math.round(s.x * R) - ox, gy = Math.round(s.y * R) - oy, by = Math.round((s.y - base) * R) - oy;
    if (s.kind === 'storm') {
      // rain curtain from the base to the ground, thinning as it falls
      const w = Math.round(s.W * R * 0.32);
      G.fillStyle = 'rgba(110,122,160,0.09)';
      for (let k = 0; k < 3; k++) {
        const ww = Math.round(w * (1 - k * 0.22)), hh = Math.round((gy - by) * (1 - k * 0.15));
        G.fillRect(x - ww + Math.round(WIND * k), by, 2 * ww, hh);
      }
      G.fillStyle = 'rgba(200,214,240,0.35)';
      for (let k = 0; k < 14; k++) {
        const rx = x - w + Math.round(hash01(k, s.seed & 1023, 7970) * 2 * w), off = Math.round(((T * 90 + k * 37) % 30));
        for (let yy = by + off; yy < gy; yy += 30) G.fillRect(rx, yy, 1, 4);
      }
      const spr = stormSprite(s, R);
      G.globalAlpha = 0.95;
      G.drawImage(spr.cv, x + spr.x, by + spr.y);
      G.globalAlpha = 1;
      if (sx > x + spr.x && sx < x + spr.x + spr.cv.width && sy > by + spr.y && sy < by) covers = true;
    } else {
      const spr = supercellSprite(s, R, Math.floor(T * (s.eye ? 1.5 : 3)) % SC_FRAMES);
      G.globalAlpha = 0.93;
      G.drawImage(spr.cv, x + spr.x, by + spr.y);
      G.globalAlpha = 1;
      if (s.eye) { if (Math.hypot(sx - x, sy - by) < s.r * R) covers = true; continue; }
      // tornado: a twisting funnel dropping from the wall cloud to the ground
      const top = by, ty = gy + Math.round(s.tdy * R), hp = Math.max(8, ty - top), wTop = Math.max(2, s.r * R * 0.035), wBot = Math.max(1, s.r * R * 0.008);
      for (let yy = 0; yy < hp; yy++) {
        const t = yy / hp, wv = wBot + (wTop - wBot) * (1 - t) * (1 - t), cx = x + Math.sin(T * 4 + t * 6) * s.r * R * 0.03 * t + s.tdx * R * t;
        G.fillStyle = (yy + Math.floor(T * 30)) % 6 < 2 ? '#a3aac2' : '#6c7390';
        G.fillRect(Math.round(cx - wv), top + yy, Math.max(1, Math.round(wv * 2)), 1);
      }
      drawTouchdown(s, x + Math.round(s.tdx * R), top + hp, wTop, R);
      G.fillRect(x + Math.round(s.tdx * R) - Math.round(wTop * 0.9), top + hp - 2, Math.round(wTop * 1.8), 3);
      if (Math.hypot(sx - x, sy - by) < s.r * R) covers = true;
    }
    if (s.bolt) {
      const bx = Math.round(s.bolt.x * R) - ox, bgy = Math.round(s.bolt.y * R) - oy, bby = Math.round((s.bolt.y - base) * R) - oy;
      G.fillStyle = 'rgba(255,250,220,0.25)';
      G.fillRect(bx - 6, bby - 4, 12, 8);
      drawBolt(s.bolt, bx, bby, bx + ((s.bolt.seed % 9) - 4), bgy);
    }
  }
  return covers;
}
