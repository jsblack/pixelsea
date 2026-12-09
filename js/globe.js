'use strict';
// ---------------------------------------------------------------------------
// The globe: the planet seen from orbit, drawn from the real world.
//
// The planet is small (a storybook world 134 km in radius). Its map is the
// stretch of the world around where the floating island flew, wrapped onto a
// sphere: an equirectangular texture whose texels are sampled from the same
// terrain (continents, shelves, hills, snow, cities) and the same cuts (the
// island's trenches, craters and the water that flooded them). East and west
// are blended where the map wraps round; polar ice caps cover the far north
// and south. Land is split into connected continents (and the two ice caps),
// so the planetoid can swallow one whole.
//
// The texture is filled in a little each frame while the floating island
// grows; cuts made after that are painted in as they happen.
// ---------------------------------------------------------------------------

const UNIT_KM = 0.0014; // a world unit is 1.4 m
const PLANET_KM = 134;  // the planet's radius
const G_SEA = 0, G_LAND = 1, G_ICE = 2, G_SCAR = 3, G_EATEN = 4;
const GLOBE = {
  TW: 1024, TH: 512, RU: PLANET_KM / UNIT_KM, // texture size; radius in world units
  x0: 0, y0: 0,       // the world point at longitude 0, latitude 0
  col: null,          // texel colours (packed)
  kind: null,         // G_SEA, G_LAND, G_ICE, G_SCAR (dug out by the island), G_EATEN (by the planetoid)
  land: null,         // 1 where the texel was land before anything was eaten
  city: null,         // 1 for city texels (lights on the night side)
  hot: null,          // lava glowing (0..255): volcanoes' craters, and the cracks at the planet's end
  cloud: null,        // cloud over the surface (0..255): hurricanes, volcanoes' ash
  burn: 0,            // how scorched the whole planet looks (0..1), at its end
  label: null,        // continent / ice cap id per texel (0: none)
  labels: [null],
  next: -1,           // next texel to sample (-1: not started)
  cityNext: 0,        // next city cell to stamp
  done: false,
};
const GLOBE_TEXEL_KM = 2 * Math.PI * PLANET_KM / GLOBE.TW;
const G_ICE_LAT = 60 * Math.PI / 180;

const GC = {
  surf: pk(PAL.water[5]), lagoon: pk(PAL.water[4]), shallow: pk(PAL.water[3]), mid: pk(PAL.water[2]), deep: pk(PAL.water[1]), abyss: pk(PAL.water[0]),
  sand: pk(PAL.sand), grass: pk(PAL.grass[1]), grass2: pk(PAL.grass[0]), forest: pk('#3f8743'), farm: pk('#a9cf6a'), farm2: pk('#d9c26a'),
  hill: pk(PAL.hill[1]), rock: pk(PAL.rock[1]), snow: pk(PAL.snow[1]),
  ice: pk('#eef3fb'), ice2: pk('#d4e0f2'), ice3: pk('#ffffff'),
  dirt: pk('#8f6a47'), flood: pk(PAL.water[2]),
  roof: pk('#e2574c'), mid2: pk('#d8d0c4'), glass: pk('#7f9fd0'), lawn: pk('#73c157'),
  eaten: pk('#151c4a'), eatenIce: pk('#1d2c66'),
};

// texel <-> world
function globeTexWorld(t) {
  const c = t % GLOBE.TW, r = (t / GLOBE.TW) | 0;
  const lon = ((c + 0.5) / GLOBE.TW) * Math.PI * 2 - Math.PI, lat = Math.PI / 2 - ((r + 0.5) / GLOBE.TH) * Math.PI;
  return [GLOBE.x0 + lon * GLOBE.RU, GLOBE.y0 - lat * GLOBE.RU, lon, lat];
}
function globeLonLat(x, y) {
  let lon = (x - GLOBE.x0) / GLOBE.RU;
  lon -= Math.floor((lon + Math.PI) / (Math.PI * 2)) * Math.PI * 2;
  return [lon, -(y - GLOBE.y0) / GLOBE.RU];
}

// Elevation at a world point: land height (> 0) or sea depth (< 0), and the
// distance to the coast (units, + inland).
function globeElev(x, y) {
  const far = -0.79 + (fbm(x / 30000, y / 30000, 998, 2) - 0.5) * 0.42;
  const b = contBase(x, y);
  if (b < CONT_REACH) return [far, -1e9];
  const keep = CONT_FINEST;
  CONT_FINEST = 300;
  const s = contDist(x, y, b);
  CONT_FINEST = keep;
  if (s > 0) return [contLand(x, y, s), s];
  return [Math.max(far, s * CONT.shelf), s];
}

// Sample texel t from the world (and paint any cut over it).
function globeSample(t) {
  const [x, y, lon, lat] = globeTexWorld(t), G = GLOBE;
  let [e, s] = globeElev(x, y);
  // the map wraps east to west: blend the far east into what lies past the west edge
  const SEAM = 0.82 * Math.PI;
  if (lon > SEAM) {
    const w = smooth01(SEAM, Math.PI, lon), [e2, s2] = globeElev(x - G.RU * Math.PI * 2, y);
    e = e + (e2 - e) * w; s = w > 0.5 ? s2 : s;
  }
  let col, kind = G_SEA;
  if (e < 0) {
    col = s > -700 ? GC.surf : e > -0.17 ? GC.lagoon : e > -0.4 ? GC.shallow : e > -0.68 ? GC.mid : e > -0.95 ? GC.deep : GC.abyss;
  } else {
    kind = G_LAND;
    if (s < 900) col = GC.sand;
    else if (e >= 0.9) col = GC.snow;
    else if (e >= 0.68) col = GC.rock;
    else if (e >= 0.5) col = GC.hill;
    else if (fbm(x / 7000, y / 7000, 7520, 3) > 0.56) col = GC.forest;
    else { const n = vnoise(x / 2600, y / 2600, 7530); col = n > 0.72 ? GC.farm2 : n > 0.5 ? GC.farm : hash01(t, 0, 7531) < 0.5 ? GC.grass : GC.grass2; }
  }
  G.land[t] = kind === G_LAND ? 1 : 0;
  // the polar ice caps
  const cap = G_ICE_LAT + (vnoise(lon * 4 + 9, lat > 0 ? 1 : 7, 7540) - 0.5) * 0.12;
  if (Math.abs(lat) > cap) {
    kind = G_ICE;
    const n = hash01(t, 1, 7541);
    col = n < 0.15 ? GC.ice2 : n > 0.9 ? GC.ice3 : GC.ice;
  }
  G.col[t] = col; G.kind[t] = kind;
  if (kind === G_LAND && CUTS.length) globeCutTexel(t, x, y);
}

// The island's cuts over a land texel: dug-out earth, or water once flooded.
function globeCutTexel(t, x, y) {
  let hit = false, wet = false;
  for (const c of cutsIn(x, y, x, y)) {
    if (!cutCovers(c, x, y)) continue;
    hit = true;
    if (c.wet) { wet = true; break; }
  }
  if (!hit) return;
  GLOBE.kind[t] = wet ? G_SEA : G_SCAR;
  GLOBE.col[t] = wet ? GC.flood : GC.dirt;
}

// A new (or newly flooded) cut: paint it onto texels already sampled.
function globeCut(c) {
  const G = GLOBE;
  if (G.next < 0) return;
  const TW = G.TW, TH = G.TH, k = TW / (Math.PI * 2);
  const c0 = Math.floor(((c.x0 - G.x0) / G.RU + Math.PI) * k), c1 = Math.ceil(((c.x1 - G.x0) / G.RU + Math.PI) * k);
  const r0 = Math.floor(((c.y0 - G.y0) / G.RU + Math.PI / 2) * k), r1 = Math.ceil(((c.y1 - G.y0) / G.RU + Math.PI / 2) * k);
  for (let r = Math.max(0, r0); r < Math.min(TH, r1); r++) for (let cc = Math.max(0, c0); cc < Math.min(TW, c1); cc++) {
    const t = r * TW + cc;
    if ((G.done || t < G.next) && G.land[t] && (G.kind[t] === G_LAND || G.kind[t] === G_SCAR)) {
      const [x, y] = globeTexWorld(t);
      globeCutTexel(t, x, y);
    }
  }
}

function globeStart(x, y) {
  const G = GLOBE, n = G.TW * G.TH;
  Object.assign(G, {
    x0: x, y0: y, next: 0, cityNext: 0, done: false, labels: [null],
    col: new Uint32Array(n), kind: new Uint8Array(n), land: new Uint8Array(n), city: new Uint8Array(n), label: new Int32Array(n),
    hot: new Uint8Array(n), cloud: new Uint8Array(n), burn: 0,
  });
}

// Cities: every metro and town on the map, stamped where they are built up.
function globeCityCells() {
  const G = GLOBE, x0 = G.x0 - G.RU * Math.PI, x1 = G.x0 + G.RU * Math.PI, y0 = G.y0 - G.RU * Math.PI / 2, y1 = G.y0 + G.RU * Math.PI / 2;
  const cells = [];
  for (const [cell, metro] of [[CITY.METRO, true], [CITY.TOWN, false]])
    for (let cy = Math.floor(y0 / cell); cy <= Math.floor(y1 / cell); cy++)
      for (let cx = Math.floor(x0 / cell); cx <= Math.floor(x1 / cell); cx++) cells.push([cx, cy, metro]);
  return cells;
}
function globeStampCity(c) {
  const G = GLOBE, TW = G.TW, k = TW / (Math.PI * 2), R = c.r + 1300;
  const c0 = Math.floor(((c.x - R - G.x0) / G.RU + Math.PI) * k), c1 = Math.ceil(((c.x + R - G.x0) / G.RU + Math.PI) * k);
  const r0 = Math.floor(((c.y - R - G.y0) / G.RU + Math.PI / 2) * k), r1 = Math.ceil(((c.y + R - G.y0) / G.RU + Math.PI / 2) * k);
  for (let r = Math.max(0, r0); r < Math.min(G.TH, r1); r++) for (let cc = Math.max(0, c0); cc < Math.min(TW, c1); cc++) {
    const t = r * TW + cc;
    if (G.kind[t] !== G_LAND) continue;
    const [x, y] = globeTexWorld(t), d = cityOwnDensity(c, x, y);
    if (d < CITY_TOUCH) continue;
    const h = hash01(t, 2, 7550);
    G.col[t] = d > 0.7 ? (h < 0.6 ? GC.glass : GC.mid2) : d > 0.42 ? (h < 0.55 ? GC.mid2 : GC.roof) : (h < 0.45 ? GC.roof : h < 0.7 ? GC.mid2 : GC.lawn);
    G.city[t] = 1;
  }
}

// Fill in the texture, for at most `ms` milliseconds (Infinity: all of it).
function globeBuild(ms) {
  const G = GLOBE, n = G.TW * G.TH, t0 = performance.now();
  if (G.next < 0 || G.done) return;
  while (G.next < n) {
    const end = Math.min(n, G.next + 256);
    for (; G.next < end; G.next++) globeSample(G.next);
    if (performance.now() - t0 > ms) return;
  }
  if (!G.cells) G.cells = globeCityCells();
  while (G.cityNext < G.cells.length) {
    const [cx, cy, metro] = G.cells[G.cityNext++], c = centreOf(cx, cy, metro);
    if (c && !GONE.has(c.id)) globeStampCity(c);
    if ((G.cityNext & 63) === 0 && performance.now() - t0 > ms) return;
  }
  G.done = true; G.cells = null;
}

// Called each frame while the floating island flies: start the map where it
// is, then fill it in, about a millisecond at a time.
function globeTick() {
  if (GLOBE.next < 0) globeStart(boat.x, boat.y);
  if (!GLOBE.done) globeBuild(1.2);
}

// Connected continents (land, 4-neighbour, wrapping east-west) and pieces of
// the ice caps (each cap is cut into sectors: eight round its rim, three over
// the pole, so a run to the pole has bites of ice). Each knows its texels, its
// area (km²) and its size across.
function iceSector(t) {
  const r = (t / GLOBE.TW) | 0, lat = Math.PI / 2 - ((r + 0.5) / GLOBE.TH) * Math.PI, f = ((t % GLOBE.TW) + 0.5) / GLOBE.TW;
  const inner = Math.abs(lat) > 75 * Math.PI / 180, n = inner ? 3 : 8;
  return (lat > 0 ? 0 : 16) + (inner ? 8 : 0) + (Math.floor(f * n) % n);
}
function globeLabels() {
  const G = GLOBE, TW = G.TW, TH = G.TH, n = TW * TH, lab = G.label;
  lab.fill(0);
  G.labels = [null];
  const stack = new Int32Array(n);
  for (let s0 = 0; s0 < n; s0++) {
    const kind = G.kind[s0];
    if (lab[s0] || (kind !== G_LAND && kind !== G_ICE)) continue;
    const id = G.labels.length, list = [], sec = kind === G_ICE ? iceSector(s0) : -1;
    let sp = 0, area = 0, sx = 0, sy = 0, sz = 0;
    stack[sp++] = s0; lab[s0] = id;
    while (sp) {
      const t = stack[--sp], c = t % TW, r = (t / TW) | 0;
      list.push(t);
      const lat = Math.PI / 2 - ((r + 0.5) / TH) * Math.PI, lon = ((c + 0.5) / TW) * Math.PI * 2, cl = Math.cos(lat);
      area += cl; sx += cl * Math.cos(lon) * cl; sy += cl * Math.sin(lon) * cl; sz += cl * Math.sin(lat);
      const nb = [r * TW + (c + 1) % TW, r * TW + (c + TW - 1) % TW, r > 0 ? t - TW : -1, r < TH - 1 ? t + TW : -1];
      for (const u of nb) if (u >= 0 && !lab[u] && G.kind[u] === kind && (sec < 0 || iceSector(u) === sec)) { lab[u] = id; stack[sp++] = u; }
    }
    const km2 = area * GLOBE_TEXEL_KM * GLOBE_TEXEL_KM;
    G.labels.push({ id, kind, texels: Int32Array.from(list), km2, fit: Math.max(GLOBE_TEXEL_KM, 2.4 * Math.sqrt(km2 / Math.PI)), eaten: false, lat: Math.atan2(sz, Math.hypot(sx, sy)), lon: Math.atan2(sy, sx) - Math.PI });
  }
  const area = { [G_LAND]: 0, [G_ICE]: 0 };
  for (let t = 0; t < n; t++) { const k = G.kind[t]; if (k === G_LAND || k === G_ICE) area[k] += globeTexelKm2(t) * (G.city[t] ? G_CITY_W : 1); }
  for (const k of [G_LAND, G_ICE]) if (area[k] > 0) G_RHO[k] = G_WORTH[k] / area[k];
}

// What a texel is worth, and eating it (mass: km² of surface times density).
// The densities are set per planet (globeLabels), so that all its land, and
// both ice caps, are worth the same whatever the world: G_WORTH.
const G_RHO = { [G_LAND]: 0.085, [G_ICE]: 0.07 };
const G_WORTH = { [G_LAND]: 5600, [G_ICE]: 1800 }; // (tuned so rolling most of it up, with its cities, volcanoes and storms, brings the moon down: about 6 minutes)
const G_CITY_W = 0.6; // a city texel's worth against open land's (it's mostly roofs)
function globeTexelKm2(t) {
  const r = (t / GLOBE.TW) | 0, lat = Math.PI / 2 - ((r + 0.5) / GLOBE.TH) * Math.PI;
  return GLOBE_TEXEL_KM * GLOBE_TEXEL_KM * Math.cos(lat);
}
function globeEatTexel(t) {
  const G = GLOBE, k = G.kind[t];
  if (k !== G_LAND && k !== G_ICE) return 0;
  const m = globeTexelKm2(t) * G_RHO[k] * (G.city[t] ? G_CITY_W : 1);
  const L = G.labels[G.label[t]];
  if (L) { recordLand(L); if (k === G_LAND) recordLandSouls(L, globeTexelKm2(t), G.city[t]); } // (the record: record.js)
  G.kind[t] = G_EATEN;
  G.col[t] = k === G_ICE ? GC.eatenIce : GC.eaten;
  G.city[t] = 0;
  return m;
}
function globeEatLabel(L) {
  let m = 0;
  for (const t of L.texels) m += globeEatTexel(t);
  L.eaten = true;
  return m;
}
function globeLeft(kind) { // texels of land / ice still uneaten
  let n = 0;
  for (let t = 0; t < GLOBE.kind.length; t++) if (GLOBE.kind[t] === kind) n++;
  return n;
}

// ---- drawing ----------------------------------------------------------------------------
// The planet is drawn at any orientation. M (9 numbers, row-major) turns a point
// on the planet (its body frame: x east at longitude 0, y south, z out of the
// planet at latitude 0, longitude 0) into the view (x right, y down, z toward
// us). Rolling the planet is turning M. The sun is given in the view too: it
// starts up and to the left, a little behind us (G_SUN), and turns with every
// roll, as if you were travelling round the planet under a sun fixed in space
// (space.js), so rolling far enough takes you round into the night. The planet
// turning on its own axis doesn't move it: that's the planet's day and night.
const G_LIGHT = pk('#d9a441'), G_LIGHT2 = pk('#fff2b0'); // city lights on the night side
const G_SUN = (() => { const L = [-0.52, -0.46, 0.72], l = Math.hypot(...L); return L.map(x => x / l); })();
const G_BOLT = pk('#e8f4ff'); // lightning
const G_MAGMA = ['#5a1206', '#a8260c', '#e8501a', '#ff8a2a', '#ffc85a', '#fff0b0'].map(h => pk(h));

function m3id() { return new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]); }
// M ← R · M, R a turn by `ang` about the unit axis (ax, ay, az) in the view
function m3turn(M, ax, ay, az, ang) {
  const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
  const R = [t * ax * ax + c, t * ax * ay - s * az, t * ax * az + s * ay,
    t * ax * ay + s * az, t * ay * ay + c, t * ay * az - s * ax,
    t * ax * az - s * ay, t * ay * az + s * ax, t * az * az + c];
  const N = new Float64Array(9);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) N[r * 3 + k] = R[r * 3] * M[k] + R[r * 3 + 1] * M[3 + k] + R[r * 3 + 2] * M[6 + k];
  M.set(N);
  m3fix(M);
}
// v ← R · v, the same turn applied to a vector in the view (the sun, as you roll)
function v3turn(v, ax, ay, az, ang) {
  const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c, [x, y, z] = v;
  v[0] = (t * ax * ax + c) * x + (t * ax * ay - s * az) * y + (t * ax * az + s * ay) * z;
  v[1] = (t * ax * ay + s * az) * x + (t * ay * ay + c) * y + (t * ay * az - s * ax) * z;
  v[2] = (t * ax * az - s * ay) * x + (t * ay * az + s * ax) * y + (t * az * az + c) * z;
  const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l;
}
// M ← M · Ry(ang): the planet turning on its own axis
function m3spin(M, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  for (let r = 0; r < 3; r++) { const a = M[r * 3], b = M[r * 3 + 2]; M[r * 3] = a * c - b * s; M[r * 3 + 2] = a * s + b * c; }
}
// keep M a rotation (rounding drifts it)
function m3fix(M) {
  let l = Math.hypot(M[0], M[1], M[2]); M[0] /= l; M[1] /= l; M[2] /= l;
  let d = M[0] * M[3] + M[1] * M[4] + M[2] * M[5]; M[3] -= d * M[0]; M[4] -= d * M[1]; M[5] -= d * M[2];
  l = Math.hypot(M[3], M[4], M[5]); M[3] /= l; M[4] /= l; M[5] /= l;
  M[6] = M[1] * M[5] - M[2] * M[4]; M[7] = M[2] * M[3] - M[0] * M[5]; M[8] = M[0] * M[4] - M[1] * M[3];
}
// atan2, fast (to about 1e-5 rad: well under a texel)
function fatan2(y, x) {
  const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y, mx = ax > ay ? ax : ay, mn = ax > ay ? ay : ax;
  if (mx === 0) return 0;
  const a = mn / mx, s = a * a;
  let r = ((-0.0464964749 * s + 0.15931422) * s - 0.327622764) * s * a + a;
  if (ay > ax) r = 1.57079637 - r;
  if (x < 0) r = 3.14159274 - r;
  return y < 0 ? -r : r;
}
// the haze toward the limb, by r² over the disc (from 0.38 to 1)
const G_HAZE = (() => { const n = 256, a = new Float32Array(n + 1); for (let k = 0; k <= n; k++) a[k] = Math.pow(smooth01(0.62, 1, Math.sqrt(0.38 + 0.62 * k / n)), 1.6); return a; })();
// a point on the planet (unit body vector) at latitude, longitude
function globeBody(lat, lon) { const c = Math.cos(lat); return [c * Math.sin(lon), -Math.sin(lat), c * Math.cos(lon)]; }
// ... in the view (z > 0: on the near side)
function globeView(M, b) { return [M[0] * b[0] + M[1] * b[1] + M[2] * b[2], M[3] * b[0] + M[4] * b[1] + M[5] * b[2], M[6] * b[0] + M[7] * b[1] + M[8] * b[2]]; }
// the texel seen along view direction (u, v, z) (a unit vector)
function globeTexAt(M, u, v, z) {
  const bx = M[0] * u + M[3] * v + M[6] * z, by = M[1] * u + M[4] * v + M[7] * z, bz = M[2] * u + M[5] * v + M[8] * z;
  const TW = GLOBE.TW, TH = GLOBE.TH, row = Math.min(TH - 1, ((Math.PI / 2 - Math.asin(by < -1 ? 1 : by > 1 ? -1 : -by)) * TH / Math.PI) | 0);
  return row * TW + Math.min(TW - 1, ((Math.atan2(bx, bz) + Math.PI) * TW / (Math.PI * 2)) | 0);
}

// Draw the globe into a Uint32 frame (w x h), centred at (cx, cy) with radius P
// px, turned by M, lit by the sun L (a unit vector in the view). tex: per frame
// pixel, the texel shown there (-1 elsewhere), for eating and snapshots.
function drawGlobe(buf, tex, w, h, cx, cy, P, M, L = G_SUN) {
  const G = GLOBE, TW = G.TW, TH = G.TH, [hr, hg, hb] = PLANET_HAZE, GLOW = [90, 160, 255], [Lx, Ly, Lz] = L;
  const x0 = Math.max(0, Math.floor(cx - P * 1.06)), x1 = Math.min(w, Math.ceil(cx + P * 1.06));
  const y0 = Math.max(0, Math.floor(cy - P * 1.06)), y1 = Math.min(h, Math.ceil(cy + P * 1.06));
  const blink = Math.floor(T * 2), flick = Math.floor(T * 9), burn = G.burn, iP = 1 / P, kR = TH / Math.PI, kC = TW / (Math.PI * 2);
  const M0 = M[0], M1 = M[1], M2 = M[2], M3 = M[3], M4 = M[4], M5 = M[5], M6 = M[6], M7 = M[7], M8 = M[8];
  for (let j = y0; j < y1; j++) {
    const v = (j + 0.5 - cy) * iP, v2 = v * v, vx = M3 * v, vy = M4 * v, vz = M5 * v;
    for (let i = x0; i < x1; i++) {
      const u = (i + 0.5 - cx) * iP, r2 = u * u + v2, o = j * w + i;
      if (r2 > 1) {
        // a thin glow over the limb, brighter on the sunlit side
        const r = Math.sqrt(r2);
        if (r > 1.06) continue;
        const sun = clamp(0.6 + (u * Lx + v * Ly) / r, 0.2, 1.1), q = (1 - (r - 1) / 0.06) * sun * 0.8;
        if (q + (bayer(i, j) - 0.5) * 0.3 < 0.25) continue;
        const c = buf[o], a = Math.min(255, (q * 200) | 0), b = 255 - a;
        buf[o] = (255 << 24 | (((c >>> 16) & 255) * b + GLOW[2] * a) >> 8 << 16 | (((c >>> 8) & 255) * b + GLOW[1] * a) >> 8 << 8 | ((c & 255) * b + GLOW[0] * a) >> 8) >>> 0;
        continue;
      }
      const z = Math.sqrt(1 - r2);
      const bx = M0 * u + vx + M6 * z, by = M1 * u + vy + M7 * z, bz = M2 * u + vz + M8 * z;
      const row = Math.min(TH - 1, ((1.57079637 - fatan2(-by, Math.sqrt(bx * bx + bz * bz))) * kR) | 0);
      const t = row * TW + Math.min(TW - 1, ((fatan2(bx, bz) + 3.14159274) * kC) | 0);
      tex[o] = t;
      const d = bayer(i, j) - 0.5;
      // magma glowing through the cracks (its own light, day or night)
      const ht = G.hot[t];
      if (ht) { buf[o] = G_MAGMA[Math.min(5, ((ht / 255) * 3.1 + hash01(t, flick, 7600) * 1.5 + d * 0.6) | 0)]; continue; }
      const c = G.col[t], lit = u * Lx + v * Ly + z * Lz;
      // night side: dark, with city lights
      if (lit < 0.1 && G.city[t]) { const hl = hash01(t, blink, 7560); if (hl < 0.3) { buf[o] = hl < 0.06 ? G_LIGHT2 : G_LIGHT; continue; } }
      const s = clamp(Math.floor((0.12 + Math.max(0, lit) * 1.05) * 6 + d) / 6, 0.1, 1.15);
      let R2 = Math.min(255, (c & 255) * s), G2 = Math.min(255, ((c >>> 8) & 255) * s), B2 = Math.min(255, ((c >>> 16) & 255) * s);
      // scorched, at the end: dark and reddened
      if (burn > 0) { const k = burn * (0.75 + d * 0.3); R2 += (R2 * 0.55 + 40 - R2) * k; G2 += (G2 * 0.3 + 8 - G2) * k; B2 += (B2 * 0.25 + 6 - B2) * k; }
      // cloud (hurricanes, ash), lit like the ground under it; lightning flickers in the thick of it at night
      const cl = G.cloud[t];
      if (cl) {
        const k = (cl / 255) * 1.3 * (1 - burn) + d * 0.35;
        if (k > 0.2) {
          if (lit < 0.15 && cl > 170 && hash01(t >> 2, flick, 7610) < 0.006) { buf[o] = G_BOLT; continue; }
          const A = k > 0.85 ? 1 : k * 0.9, cs = Math.min(1, s * 1.08);
          R2 += (236 * cs - R2) * A; G2 += (241 * cs - G2) * A; B2 += (250 * cs - B2) * A;
        }
      }
      // haze toward the limb on the day side (thinner over the poles, so the ice caps show)
      if (r2 > 0.38) {
        const a = G_HAZE[((r2 - 0.38) * 412.9) | 0] * clamp(lit + 0.35, 0, 1) * (0.85 - 0.45 * by * by) * (1 - burn) + d * 0.1;
        if (a > 0.05) { const A = Math.min(1, a); R2 += (hr - R2) * A; G2 += (hg - G2) * A; B2 += (hb - B2) * A; }
      }
      buf[o] = (255 << 24 | (B2 > 255 ? 255 : B2 | 0) << 16 | (G2 > 255 ? 255 : G2 | 0) << 8 | (R2 > 255 ? 255 : R2 | 0)) >>> 0;
    }
  }
}
