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
// ---------------------------------------------------------------------------

const FEAT_SLACK = 1.15;
const FEAT_K = { volcano: 1.2, storm: 0.3, sat: 1.1 }; // mass per km² of size (a city is worth its land)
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
    vols.push({ kind: 'volcano', b, t0: t, fit: 3 + Math.pow(R(), 1.6) * 13, seed: (R() * 1e6) | 0, eaten: false });
  }
  // hurricanes: over warm seas, drifting west and poleward
  const storms = [];
  for (let k = 0; k < 400 && storms.length < 7; k++) {
    const t = (R() * n) | 0, [lat, lon] = texLatLon(t);
    if (G.kind[t] !== G_SEA || Math.abs(lat) < 0.14 || Math.abs(lat) > 0.7) continue;
    storms.push({ kind: 'storm', lat, lon, b: globeBody(lat, lon), fit: 16 + R() * 46, dlon: -(0.006 + R() * 0.01), dlat: Math.sign(lat) * 0.0015, hand: lat > 0 ? 1 : -1, seed: (R() * 1e6) | 0, eaten: false });
  }
  SURF.feats = feats.concat(vols, storms);
  // satellites: circles round the planet (normal n), a little above it
  SURF.sats = [];
  for (let k = 0; k < 14; k++) {
    const z = R() * 2 - 1, a = R() * Math.PI * 2, nr = [Math.sqrt(1 - z * z) * Math.cos(a), z, Math.sqrt(1 - z * z) * Math.sin(a)];
    const ref = Math.abs(nr[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let e1 = [nr[1] * ref[2] - nr[2] * ref[1], nr[2] * ref[0] - nr[0] * ref[2], nr[0] * ref[1] - nr[1] * ref[0]];
    const l = Math.hypot(...e1); e1 = e1.map(x => x / l);
    const e2 = [nr[1] * e1[2] - nr[2] * e1[1], nr[2] * e1[0] - nr[0] * e1[2], nr[0] * e1[1] - nr[1] * e1[0]];
    SURF.sats.push({ e1, e2, ph: R() * Math.PI * 2, w: (R() < 0.5 ? -1 : 1) * (0.18 + R() * 0.3), alt: 1.06 + R() * 0.18, s: 3 + R() * 6, b: [0, 0, 1], eaten: false });
  }
}

// Hurricanes drift and satellites go round.
function surfaceUpdate(dt) {
  for (const f of SURF.feats) {
    if (f.kind !== 'storm' || f.eaten) continue;
    f.lon += f.dlon * dt; f.lat = clamp(f.lat + f.dlat * dt, -1.1, 1.1);
    f.b = globeBody(f.lat, f.lon);
  }
  for (const s of SURF.sats) {
    s.ph += s.w * dt;
    const c = Math.cos(s.ph) * s.alt, n = Math.sin(s.ph) * s.alt;
    s.b = [s.e1[0] * c + s.e2[0] * n, s.e1[1] * c + s.e2[1] * n, s.e1[2] * c + s.e2[2] * n];
  }
}

// Gone with the land under it (a continent eaten whole takes its cities and volcanoes).
function featGone(f) {
  if (f.eaten) return true;
  if (f.t0 !== undefined && GLOBE.kind[f.t0] !== G_LAND) { const L = GLOBE.labels[GLOBE.label[f.t0]]; if (!L || L.eaten || f.kind === 'volcano') { f.eaten = true; return true; } }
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
    const x = v[0] * PLANET_KM, y = v[1] * PLANET_KM;
    if (f.kind === 'city') {
      const set = new Set(f.texels), cut = frameCut(t => set.has(t));
      if (cut) spaceFly(cut.cv, cut.x, cut.y);
      for (const t of f.texels) mass += globeEatTexel(t);
      for (let k = 0; k < 14; k++) spaceBit(x + (Math.random() - 0.5) * f.fit, y + (Math.random() - 0.5) * f.fit, rpick(['#fff2b0', '#d9a441', '#d8d0c4', '#7f9fd0']));
    } else if (f.kind === 'volcano') {
      spaceFly(volcanoSprite(Math.max(2, Math.round(f.fit * Z / 2)), f.seed & 3).cv, x, y);
      mass += FEAT_K.volcano * f.fit * f.fit + crater(f.t0, f.fit * 0.5);
      for (let k = 0; k < 24; k++) spaceBit(x + (Math.random() - 0.5) * f.fit, y + (Math.random() - 0.5) * f.fit, rpick(['#ff6a1c', '#ffc85a', '#5a4038', '#a8260c']));
    } else {
      spaceFly(hurricaneSprite(Math.max(3, Math.round(f.fit * Z / 2)), 0, f.hand).cv, x, y);
      mass += FEAT_K.storm * f.fit * f.fit;
      for (let k = 0; k < 20; k++) spaceBit(x + (Math.random() - 0.5) * f.fit, y + (Math.random() - 0.5) * f.fit, rpick(['#ffffff', '#dfe8f2', '#b8c8dc']));
    }
  }
  for (const s of SURF.sats) {
    if (s.eaten || !featFits(s.s)) continue;
    const v = globeView(M, s.b);
    if (v[2] < 0 || Math.hypot(v[0], v[1]) * P > rp + s.s * Z * 0.5) continue;
    s.eaten = true;
    spaceFly(stationSprite(Math.max(2, Math.round(s.s * Z / 2))).cv, v[0] * PLANET_KM, v[1] * PLANET_KM);
    mass += FEAT_K.sat * s.s * s.s;
  }
  if (mass > 0) grow(mass);
}

// Dig out a round crater (radius r km) about texel t0; returns what its land was worth.
function crater(t0, r) {
  const G = GLOBE, TW = G.TW, TH = G.TH, [lat0, lon0] = texLatLon(t0), b0 = globeBody(lat0, lon0), ca = Math.cos(r / PLANET_KM);
  const dr = Math.ceil(r / GLOBE_TEXEL_KM) + 1, dc = Math.ceil(dr / Math.max(0.15, Math.cos(lat0))), r0 = (t0 / TW) | 0, c0 = t0 % TW;
  let m = 0;
  for (let rr = Math.max(0, r0 - dr); rr <= Math.min(TH - 1, r0 + dr); rr++) for (let k = -dc; k <= dc; k++) {
    const t = rr * TW + ((c0 + k) % TW + TW) % TW, [lat, lon] = texLatLon(t), b = globeBody(lat, lon);
    if (b[0] * b0[0] + b[1] * b0[1] + b[2] * b0[2] < ca) continue;
    m += globeEatTexel(t);
  }
  return m;
}

// ---- drawing ----------------------------------------------------------------------------------
// Volcanoes, hurricanes and satellites over the planet's disc (centre cx, cy, radius P px).
function drawSurface(cx, cy, P, Z) {
  const M = SPACE.rot;
  for (const f of SURF.feats) {
    if (f.kind === 'city' || featGone(f)) continue;
    const v = globeView(M, f.b);
    if (v[2] < 0.1) continue;
    const a = smallFade(f.fit) * clamp((v[2] - 0.1) / 0.2, 0, 1);
    if (a <= 0) continue;
    const R = Math.max(1, Math.round(f.fit * Z / 2 * Math.sqrt(v[2]))), x = Math.round(cx + v[0] * P), y = Math.round(cy + v[1] * P);
    ctx.globalAlpha = a;
    if (f.kind === 'volcano') {
      const s = volcanoSprite(R, f.seed & 3);
      ctx.drawImage(s.cv, x - s.R, y - s.R);
      // the crater flickers, and smoke drifts off it
      if (R >= 3) { ctx.fillStyle = hash01(f.seed, Math.floor(T * 6), 9110) < 0.5 ? '#ffe8a0' : '#ff8a2a'; ctx.fillRect(x, y, 1, 1); }
      for (let k = 0; k < 4; k++) {
        const u = (k + ((T * 0.35 + hash01(f.seed, 0, 9111)) % 1)) / 4, pr = Math.max(1, Math.round(R * (0.25 + u * 0.45)));
        ctx.globalAlpha = a * (1 - u) * 0.75;
        ctx.drawImage(plumeSprite(pr).cv, Math.round(x - u * R * 1.2) - pr, Math.round(y - u * R * 2.2) - pr);
      }
    } else {
      const s = hurricaneSprite(R, Math.floor(T * 3 + f.seed) % 16, f.hand);
      ctx.drawImage(s.cv, x - s.R, y - s.R);
    }
  }
  ctx.globalAlpha = 1;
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

// A volcano R px across its base, seen from above: a ragged cone of ridges and gullies lit
// from the upper left, a dark crater rim round glowing lava, and a lava flow down one
// flank (four of them, v = 0..3, differ in outline and where the lava runs).
function volcanoSprite(R, v) {
  return spaceSprite('v' + R + ':' + v, () => {
    const W = 2 * R + 2, c = new Uint32Array(W * W), S = SS('#7a6a5c'), ASH = SS('#5a4f48'), a0 = v * 1.7 + 0.6;
    const LAVA = pk('#e8501a'), LAVA2 = pk('#a8260c'), HOT = pk('#ffc85a'), WHITE = pk('#ffe8a0'), RIM = pk('#2a1a16');
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const x = (i + 0.5 - W / 2) / R, y = (j + 0.5 - W / 2) / R, a = Math.atan2(y, x);
      const r = Math.hypot(x, y) / (0.8 + 0.2 * vnoise(a * 1.8 + 4, v, 9120));
      if (r > 1) continue;
      const o = j * W + i;
      if (r < 0.1) { c[o] = WHITE; continue; }
      if (r < 0.17) { c[o] = HOT; continue; }
      if (r < 0.26) { c[o] = RIM; continue; }
      const da = Math.abs(((a - a0 - 0.35 * Math.sin(r * 7) + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI);
      if (r < 0.9 && da < 0.16 * (1.1 - r)) { c[o] = r < 0.6 ? LAVA : LAVA2; continue; }
      const ridge = Math.sin(a * 9 + vnoise(r * 3, a * 2, 9121 + v) * 4), l = -(x * 0.52 + y * 0.46) / Math.max(0.05, Math.hypot(x, y)) * 0.5 + ridge * 0.22 * r + (bayer(i, j) - 0.5) * 0.2;
      const P2 = r < 0.5 ? ASH : S;
      c[o] = l > 0.3 ? P2.l1 : l > 0 ? P2.base : l > -0.3 ? P2.d1 : P2.d2;
    }
    outlineBuf(c, W, W, pk('#3a2e28'));
    return { cv: bufToCanvas(c, W, W), R: W / 2 };
  });
}

// A puff of grey smoke, dithered thinner toward its edge.
function plumeSprite(R) {
  return spaceSprite('p' + R, () => {
    const W = 2 * R + 1, c = new Uint32Array(W * W), A = pk('#c9ccd6'), B = pk('#9fa3b2');
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const r = Math.hypot(i + 0.5 - W / 2, j + 0.5 - W / 2) / R;
      if (r < 1 && 1 - r > bayer(i, j) * 0.8) c[j * W + i] = r < 0.5 ? A : B;
    }
    return { cv: bufToCanvas(c, W, W), R: W / 2 };
  });
}

// A hurricane R px across: two spiral arms of cloud round a clear eye, frame k of 16
// of its turn (hand: 1 turns one way, -1 the other).
function hurricaneSprite(R, k, hand) {
  return spaceSprite('h' + R + ':' + k + ':' + hand, () => {
    const W = 2 * R + 1, c = new Uint32Array(W * W), WH = pk('#ffffff'), L1 = pk('#dfe8f2'), L2 = pk('#b8c8dc'), rot = (k / 16) * Math.PI * 2;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const x = (i + 0.5 - W / 2) / R * hand, y = (j + 0.5 - W / 2) / R, r = Math.hypot(x, y);
      if (r > 1 || r < 0.09) continue;
      const a = Math.atan2(y, x) + rot, arm = Math.sin(2 * a + Math.log(r + 0.04) * 4.4) * 0.5 + 0.5;
      const dens = arm * (1 - r * r) + (r < 0.3 ? 0.45 * (1 - r / 0.3) : 0);
      if (dens < 0.32 + bayer(i, j) * 0.3) continue;
      c[j * W + i] = dens > 0.75 ? WH : dens > 0.5 ? L1 : L2;
    }
    return { cv: bufToCanvas(c, W, W), R: W / 2 };
  });
}
