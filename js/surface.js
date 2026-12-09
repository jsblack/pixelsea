'use strict';
// ---------------------------------------------------------------------------
// Things on the planet to suck up as the planetoid rolls it (form 7):
//   - cities: every built-up patch on the map, taken whole, lights and all
//   - volcanoes: in the mountains, smoking, their craters glowing
//   - hurricanes: wheeling slowly over the warm seas
//   - satellites: on orbits of their own, passing over and behind the planet
// Each goes whole once it fits (up to FEAT_SLACK times the planetoid's size)
// and leaves its mark: a city's ground and a volcano's crater are dug out.
// Positions are on the planet (body frame, see globe.js), so they roll with it.
// Volcanoes and hurricanes are part of the planet's own picture: a volcano is
// painted into its map (cone, crater, lava, which glows) with an ash plume in
// its cloud layer, and a hurricane is painted into the cloud layer as it turns
// and drifts, so both curve, darken and haze with the planet.
// ---------------------------------------------------------------------------

const FEAT_SLACK = 1.15;
const FEAT_K = { volcano: 0.4, storm: 0.1, sat: 1.1 }; // mass per km² of size (a city is worth its land)
const SURF = { feats: [], sats: [] };

function texLatLon(t) {
  const TW = GLOBE.TW, TH = GLOBE.TH;
  return [Math.PI / 2 - (((t / TW) | 0) + 0.5) / TH * Math.PI, ((t % TW) + 0.5) / TW * Math.PI * 2 - Math.PI];
}

function surfaceInit() {
  const G = GLOBE, TW = G.TW, TH = G.TH, n = TW * TH, R = rng(ihash(7, 7, 9100)), feats = [];
  // cities: connected built-up patches
  const seen = new Uint8Array(n), stack = new Int32Array(n);
  for (let s0 = 0; s0 < n; s0++) {
    if (!G.city[s0] || seen[s0] || G.kind[s0] !== G_LAND) continue;
    let sp = 0, area = 0, sx = 0, sy = 0, sz = 0;
    const list = [];
    stack[sp++] = s0; seen[s0] = 1;
    while (sp) {
      const t = stack[--sp], c = t % TW, r = (t / TW) | 0, [lat, lon] = texLatLon(t), b = globeBody(lat, lon);
      list.push(t);
      area += Math.cos(lat); sx += b[0]; sy += b[1]; sz += b[2];
      for (const u of [r * TW + (c + 1) % TW, r * TW + (c + TW - 1) % TW, r > 0 ? t - TW : -1, r < TH - 1 ? t + TW : -1])
        if (u >= 0 && !seen[u] && G.city[u] && G.kind[u] === G_LAND) { seen[u] = 1; stack[sp++] = u; }
    }
    if (list.length < 3) continue;
    const l = Math.hypot(sx, sy, sz), km2 = area * GLOBE_TEXEL_KM * GLOBE_TEXEL_KM;
    feats.push({ kind: 'city', b: [sx / l, sy / l, sz / l], fit: Math.max(2, 2.4 * Math.sqrt(km2 / Math.PI)), texels: Int32Array.from(list), t0: list[0], eaten: false });
  }
  // volcanoes: in the high mountains (or the hills, on flat worlds), spread apart
  let cand = [];
  for (let t = 0; t < n; t++) if (G.kind[t] === G_LAND && !G.city[t] && (G.col[t] === GC.rock || G.col[t] === GC.snow)) cand.push(t);
  if (cand.length < 400) for (let t = 0; t < n; t += 3) if (G.kind[t] === G_LAND && !G.city[t] && G.col[t] === GC.hill) cand.push(t);
  const vols = [];
  for (let k = 0; k < 600 && vols.length < 40 && cand.length; k++) {
    const t = cand[(R() * cand.length) | 0], [lat, lon] = texLatLon(t), b = globeBody(lat, lon);
    if (vols.some(v => v.b[0] * b[0] + v.b[1] * b[1] + v.b[2] * b[2] > 0.996)) continue; // (about 12 km apart)
    vols.push({ kind: 'volcano', b, lat, lon, t0: t, fit: 3 + Math.pow(R(), 1.6) * 13, seed: (R() * 1e6) | 0, eaten: false });
  }
  for (const v of vols) paintVolcano(v);
  // hurricanes: over warm seas, drifting west and poleward
  const storms = [];
  for (let k = 0; k < 400 && storms.length < 7; k++) {
    const t = (R() * n) | 0, [lat, lon] = texLatLon(t);
    if (G.kind[t] !== G_SEA || Math.abs(lat) < 0.14 || Math.abs(lat) > 0.7) continue;
    storms.push({ kind: 'storm', lat, lon, b: globeBody(lat, lon), fit: 16 + R() * 46, dlon: -(0.006 + R() * 0.01), dlat: Math.sign(lat) * 0.0015, hand: lat > 0 ? 1 : -1, seed: (R() * 1e6) | 0, cl: [], eaten: false });
  }
  for (const f of storms) paintStorm(f);
  SURF.feats = feats.concat(vols, storms);
  // satellites: circles round the planet (normal n), a little above it
  SURF.sats = [];
  for (let k = 0; k < 3; k++) { // (just a few: the planet's the thing)
    const z = R() * 2 - 1, a = R() * Math.PI * 2, nr = [Math.sqrt(1 - z * z) * Math.cos(a), z, Math.sqrt(1 - z * z) * Math.sin(a)];
    const ref = Math.abs(nr[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let e1 = [nr[1] * ref[2] - nr[2] * ref[1], nr[2] * ref[0] - nr[0] * ref[2], nr[0] * ref[1] - nr[1] * ref[0]];
    const l = Math.hypot(...e1); e1 = e1.map(x => x / l);
    const e2 = [nr[1] * e1[2] - nr[2] * e1[1], nr[2] * e1[0] - nr[0] * e1[2], nr[0] * e1[1] - nr[1] * e1[0]];
    SURF.sats.push({ e1, e2, ph: R() * Math.PI * 2, w: (R() < 0.5 ? -1 : 1) * (0.18 + R() * 0.3), alt: 1.06 + R() * 0.18, s: 3 + R() * 6, b: [0, 0, 1], eaten: false });
  }
}

// Hurricanes drift (and turn: one is painted again each frame) and satellites go round.
function surfaceUpdate(dt) {
  const storms = [];
  for (const f of SURF.feats) {
    if (f.kind !== 'storm' || f.eaten) continue;
    f.lon += f.dlon * dt; f.lat = clamp(f.lat + f.dlat * dt, -1.1, 1.1);
    f.b = globeBody(f.lat, f.lon);
    storms.push(f);
  }
  if (storms.length) paintStorm(storms[FRAME % storms.length]);
  for (const s of SURF.sats) {
    s.ph += s.w * dt;
    const c = Math.cos(s.ph) * s.alt, n = Math.sin(s.ph) * s.alt;
    s.b = [s.e1[0] * c + s.e2[0] * n, s.e1[1] * c + s.e2[1] * n, s.e1[2] * c + s.e2[2] * n];
  }
}

// Gone with the land under it (a continent eaten whole takes its cities and volcanoes).
function featGone(f) {
  if (f.eaten) return true;
  if (f.t0 !== undefined && GLOBE.kind[f.t0] !== G_LAND) { const L = GLOBE.labels[GLOBE.label[f.t0]]; if (!L || L.eaten || f.kind === 'volcano') { f.eaten = true; if (GLOBE.kind[f.t0] === G_EATEN) recordFeature(f, SURF.feats.indexOf(f)); return true; } } // (gone with its land: eaten too)
  return false;
}
function featFits(fit) { return fit <= boat.lenTarget * FEAT_SLACK && smallFade(fit) > 0; }

// ---- eating ---------------------------------------------------------------------------------
// Called while the planet is whole and under the planetoid: things within reach
// (rp px of the planetoid, at the middle of the planet's disc) that fit go.
function surfaceCapture(rp, P, Z) {
  const M = SPACE.rot;
  let mass = 0;
  for (const f of SURF.feats) {
    if (featGone(f) || !featFits(f.fit)) continue;
    const v = globeView(M, f.b);
    if (v[2] < 0.25 || Math.hypot(v[0], v[1]) * P > rp + f.fit * Z * 0.3) continue;
    f.eaten = true;
    recordFeature(f, SURF.feats.indexOf(f));
    const x = v[0] * PLANET_KM, y = v[1] * PLANET_KM;
    if (f.kind === 'city') {
      const set = new Set(f.texels), cut = frameCut(t => set.has(t));
      if (cut) spaceFly(cut.cv, cut.x, cut.y);
      for (const t of f.texels) mass += globeEatTexel(t);
      for (let k = 0; k < 14; k++) spaceBit(x + (Math.random() - 0.5) * f.fit, y + (Math.random() - 0.5) * f.fit, rpick(['#fff2b0', '#d9a441', '#d8d0c4', '#7f9fd0']));
    } else if (f.kind === 'volcano') {
      const set = new Set(f.cone), cut = frameCut(t => set.has(t));
      if (cut) spaceFly(cut.cv, cut.x, cut.y);
      mass += FEAT_K.volcano * f.fit * f.fit + crater(f.t0, f.fit * VOLC_BASE);
      for (const t of f.ash) GLOBE.cloud[t] = 0; // its plume goes with it (the crater still glows)
      for (let k = 0; k < 24; k++) spaceBit(x + (Math.random() - 0.5) * f.fit, y + (Math.random() - 0.5) * f.fit, rpick(['#ff6a1c', '#ffc85a', '#5a4038', '#a8260c']));
    } else {
      const set = new Set(f.cl), cut = frameCut(t => set.has(t) && GLOBE.cloud[t] > 90);
      if (cut) spaceFly(cut.cv, cut.x, cut.y);
      for (const t of f.cl) GLOBE.cloud[t] = 0;
      mass += FEAT_K.storm * f.fit * f.fit;
      for (let k = 0; k < 20; k++) spaceBit(x + (Math.random() - 0.5) * f.fit, y + (Math.random() - 0.5) * f.fit, rpick(['#ffffff', '#dfe8f2', '#b8c8dc']));
    }
  }
  for (const s of SURF.sats) {
    if (s.eaten || !featFits(s.s)) continue;
    const v = globeView(M, s.b);
    if (v[2] < 0 || Math.hypot(v[0], v[1]) * P > rp + s.s * Z * 0.5) continue;
    s.eaten = true;
    recordSat(s, SURF.sats.indexOf(s));
    spaceFly(stationSprite(Math.max(2, Math.round(s.s * Z / 2))).cv, v[0] * PLANET_KM, v[1] * PLANET_KM);
    mass += FEAT_K.sat * s.s * s.s;
  }
  if (mass > 0) grow(mass);
}

// Dig out a round crater (radius r km) about texel t0; returns what its land was worth.
function crater(t0, r) {
  const [lat, lon] = texLatLon(t0);
  let m = 0;
  forDisc(lat, lon, r, t => { m += globeEatTexel(t); });
  return m;
}

// Every texel within r km of (lat0, lon0): fn(t, x, y, q) with x east and y north of the
// centre (km) and q the distance over r.
const _colTrig = { sin: null, cos: null };
function forDisc(lat0, lon0, r, fn) {
  const G = GLOBE, TW = G.TW, TH = G.TH, rr = r / PLANET_KM, cosR = Math.cos(rr);
  if (!_colTrig.sin) { _colTrig.sin = new Float64Array(TW); _colTrig.cos = new Float64Array(TW); for (let c = 0; c < TW; c++) { const lon = (c + 0.5) / TW * Math.PI * 2 - Math.PI; _colTrig.sin[c] = Math.sin(lon); _colTrig.cos[c] = Math.cos(lon); } }
  const CS = _colTrig.sin, CC = _colTrig.cos, b0 = globeBody(lat0, lon0);
  const E = [Math.cos(lon0), 0, -Math.sin(lon0)], N = [-Math.sin(lat0) * Math.sin(lon0), -Math.cos(lat0), -Math.sin(lat0) * Math.cos(lon0)];
  const r0 = Math.floor((Math.PI / 2 - lat0) / Math.PI * TH), c0 = Math.floor((lon0 + Math.PI) / (Math.PI * 2) * TW);
  const dr = Math.ceil(rr / Math.PI * TH) + 1, dc = Math.min(TW >> 1, Math.ceil(dr / Math.max(0.08, Math.cos(lat0))) + 1);
  for (let row = Math.max(0, r0 - dr); row <= Math.min(TH - 1, r0 + dr); row++) {
    const lat = Math.PI / 2 - (row + 0.5) / TH * Math.PI, cl = Math.cos(lat), by = -Math.sin(lat);
    for (let k = -dc; k <= dc; k++) {
      const c = ((c0 + k) % TW + TW) % TW, bx = cl * CS[c], bz = cl * CC[c];
      if (bx * b0[0] + by * b0[1] + bz * b0[2] < cosR) continue;
      const x = (bx * E[0] + by * E[1] + bz * E[2]) * PLANET_KM, y = (bx * N[0] + by * N[1] + bz * N[2]) * PLANET_KM;
      fn(row * TW + c, x, y, Math.hypot(x, y) / r);
    }
  }
}

// A volcano, painted into the planet: a ragged cone of ridges and gullies (shaded as if lit
// from the north-west), a dark crater rim round glowing lava, a lava flow down one flank,
// and an ash plume drifting off west in the cloud layer.
const VOLC_BASE = 0.85; // the cone's radius, over the volcano's size
const VS = { ash: SS('#5a4f48'), rock: SS('#7a6a5c'), rim: pk('#2a1a16') };
function paintVolcano(f) {
  const G = GLOBE, rb = f.fit * VOLC_BASE, a0 = hash01(f.seed, 1, 9130) * Math.PI * 2, wob = f.seed & 255;
  f.cone = []; f.ash = [];
  forDisc(f.lat, f.lon, rb, (t, x, y, q) => {
    if (G.kind[t] !== G_LAND) return;
    const a = Math.atan2(y, x), r = q / (0.82 + 0.18 * vnoise(a * 1.8 + 4, wob, 9120));
    if (r > 1) return;
    f.cone.push(t);
    if (r < 0.17) { G.hot[t] = 230; return; }
    if (r < 0.24) { G.col[t] = VS.rim; return; }
    const da = Math.abs(((a - a0 - 0.35 * Math.sin(r * 7) + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI);
    if (r < 0.92 && da < 0.17 * (1.15 - r)) { G.hot[t] = Math.round(150 - r * 90); return; } // lava running down
    const ridge = Math.sin(a * 9 + vnoise(r * 3, a * 2, 9121 + wob) * 4), l = (-x * 0.6 + y * 0.8) / Math.max(0.05, Math.hypot(x, y)) * 0.75 + ridge * 0.3 * r + (hash01(t, 3, 9122) - 0.5) * 0.2;
    const P2 = r < 0.5 ? VS.ash : VS.rock;
    G.col[t] = l > 0.55 ? P2.l2 : l > 0.2 ? P2.l1 : l > -0.15 ? P2.base : l > -0.5 ? P2.d1 : P2.d2;
  });
  // the ash plume: a streak off to the west, widening and thinning as it goes
  const len = rb * 3.2, wx = -0.94, wy = 0.34;
  forDisc(f.lat, f.lon, len, (t, x, y) => {
    const u = x * wx + y * wy, v = -x * wy + y * wx;
    if (u < 0) return;
    const w = rb * (0.25 + 0.55 * u / len), k = 1 - u / len;
    if (Math.abs(v) > w) return;
    const d = Math.round(255 * Math.sqrt(k) * (1 - Math.abs(v) / w) * (0.75 + 0.5 * vnoise(u * 0.6, v * 0.6, 9131 + wob)));
    if (d > G.cloud[t]) { G.cloud[t] = Math.min(255, d); f.ash.push(t); }
  });
}

// A hurricane, painted into the cloud layer: two spiral arms round a clear eye, turning
// (one way in the north, the other in the south). Its last paint is wiped first.
function paintStorm(f) {
  const G = GLOBE, rad = f.fit / 2, rot = T * 0.5 * f.hand, wob = f.seed & 255;
  for (const t of f.cl) G.cloud[t] = 0;
  f.cl = [];
  forDisc(f.lat, f.lon, rad, (t, x, y, r) => {
    if (r < 0.08) return;
    const a = fatan2(y, x * f.hand) + rot, arm = Math.sin(2 * a + Math.log(r + 0.04) * 4.4) * 0.5 + 0.5;
    const dens = (arm * (1 - r * r) + (r < 0.3 ? 0.5 * (1 - r / 0.3) : 0)) * (0.7 + 0.6 * vnoise(x * 0.2 + wob, y * 0.2, 9140));
    if (dens < 0.12) return;
    const d = Math.min(255, Math.round(dens * 255));
    if (d > G.cloud[t]) { G.cloud[t] = d; f.cl.push(t); }
  });
}

// ---- drawing ----------------------------------------------------------------------------------
// Satellites over the planet's disc (centre cx, cy, radius P px), hidden when behind it.
function drawSurface(cx, cy, P, Z) {
  const M = SPACE.rot;
  for (const s of SURF.sats) {
    if (s.eaten) continue;
    const v = globeView(M, s.b);
    if (v[2] < 0 && v[0] * v[0] + v[1] * v[1] < 1) continue; // behind the planet
    const a = smallFade(s.s);
    if (a <= 0) continue;
    const sp = stationSprite(Math.max(2, Math.round(s.s * Z / 2)));
    ctx.globalAlpha = a;
    ctx.drawImage(sp.cv, Math.round(cx + v[0] * P - sp.R), Math.round(cy + v[1] * P - sp.R));
  }
  ctx.globalAlpha = 1;
}
