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

// Connected continents (land, 4-neighbour, wrapping east-west) and ice caps.
// Each knows its texels, its area (km²) and its size across.
function globeLabels() {
  const G = GLOBE, TW = G.TW, TH = G.TH, n = TW * TH, lab = G.label;
  lab.fill(0);
  G.labels = [null];
  const stack = new Int32Array(n);
  for (let s0 = 0; s0 < n; s0++) {
    const kind = G.kind[s0];
    if (lab[s0] || (kind !== G_LAND && kind !== G_ICE)) continue;
    const id = G.labels.length, list = [];
    let sp = 0, area = 0, sx = 0, sy = 0, sz = 0;
    stack[sp++] = s0; lab[s0] = id;
    while (sp) {
      const t = stack[--sp], c = t % TW, r = (t / TW) | 0;
      list.push(t);
      const lat = Math.PI / 2 - ((r + 0.5) / TH) * Math.PI, lon = ((c + 0.5) / TW) * Math.PI * 2, cl = Math.cos(lat);
      area += cl; sx += cl * Math.cos(lon) * cl; sy += cl * Math.sin(lon) * cl; sz += cl * Math.sin(lat);
      const nb = [r * TW + (c + 1) % TW, r * TW + (c + TW - 1) % TW, r > 0 ? t - TW : -1, r < TH - 1 ? t + TW : -1];
      for (const u of nb) if (u >= 0 && !lab[u] && G.kind[u] === kind) { lab[u] = id; stack[sp++] = u; }
    }
    const km2 = area * GLOBE_TEXEL_KM * GLOBE_TEXEL_KM;
    G.labels.push({ id, kind, texels: Int32Array.from(list), km2, fit: Math.max(GLOBE_TEXEL_KM, 2.4 * Math.sqrt(km2 / Math.PI)), eaten: false, lat: Math.atan2(sz, Math.hypot(sx, sy)), lon: Math.atan2(sy, sx) - Math.PI });
  }
  const area = { [G_LAND]: 0, [G_ICE]: 0 };
  for (let t = 0; t < n; t++) { const k = G.kind[t]; if (k === G_LAND || k === G_ICE) area[k] += globeTexelKm2(t) * (G.city[t] ? 2 : 1); }
  for (const k of [G_LAND, G_ICE]) if (area[k] > 0) G_RHO[k] = G_WORTH[k] / area[k];
}

// What a texel is worth, and eating it (mass: km² of surface times density).
// The densities are set per planet (globeLabels), so that all its land, and
// both ice caps, are worth the same whatever the world: G_WORTH.
const G_RHO = { [G_LAND]: 0.085, [G_ICE]: 0.07 };
const G_WORTH = { [G_LAND]: 6000, [G_ICE]: 1600 };
function globeTexelKm2(t) {
  const r = (t / GLOBE.TW) | 0, lat = Math.PI / 2 - ((r + 0.5) / GLOBE.TH) * Math.PI;
  return GLOBE_TEXEL_KM * GLOBE_TEXEL_KM * Math.cos(lat);
}
function globeEatTexel(t) {
  const G = GLOBE, k = G.kind[t];
  if (k !== G_LAND && k !== G_ICE) return 0;
  const m = globeTexelKm2(t) * G_RHO[k] * (G.city[t] ? 2 : 1);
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
// The visible hemisphere through a lookup table over the unit disc: for each
// cell, the texture row, the longitude off the middle meridian (in texels),
// and how sunlit it is (the sun is up and to the left, a little behind us).
const GLUT_N = 512;
const G_LIGHT = pk('#d9a441'), G_LIGHT2 = pk('#fff2b0'); // city lights on the night side
let GLUT = null;
function globeLUT() {
  if (GLUT) return GLUT;
  const N = GLUT_N, row = new Int16Array(N * N), lon = new Float32Array(N * N), lit = new Float32Array(N * N), rim = new Float32Array(N * N);
  const L = [-0.52, -0.46, 0.72], ll = Math.hypot(...L);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N * 2 - 1, v = (j + 0.5) / N * 2 - 1, r2 = u * u + v * v, k = j * N + i;
    if (r2 > 1) { row[k] = -1; continue; }
    const z = Math.sqrt(1 - r2), lat = -Math.asin(v);
    row[k] = clamp(Math.floor((0.5 - lat / Math.PI) * GLOBE.TH), 0, GLOBE.TH - 1);
    lon[k] = Math.atan2(u, z) / (Math.PI * 2) * GLOBE.TW;
    lit[k] = (u * L[0] + v * L[1] + z * L[2]) / ll;
    rim[k] = Math.sqrt(r2);
  }
  return (GLUT = { N, row, lon, lit, rim });
}

// Draw the globe into a Uint32 frame (w x h), centred at (cx, cy) with radius
// P px, its middle meridian at longitude `spin`. tex: per frame pixel, the
// texel shown there (-1 elsewhere), for eating and snapshots.
function drawGlobe(buf, tex, w, h, cx, cy, P, spin) {
  const G = GLOBE, LUT = globeLUT(), N = LUT.N, TW = G.TW;
  const base = ((spin / (Math.PI * 2)) * TW) % TW + TW;
  const [hr, hg, hb] = PLANET_HAZE, GLOW = [90, 160, 255];
  const x0 = Math.max(0, Math.floor(cx - P * 1.06)), x1 = Math.min(w, Math.ceil(cx + P * 1.06));
  const y0 = Math.max(0, Math.floor(cy - P * 1.06)), y1 = Math.min(h, Math.ceil(cy + P * 1.06));
  const blink = Math.floor(T * 2);
  for (let j = y0; j < y1; j++) {
    const v = (j + 0.5 - cy) / P;
    for (let i = x0; i < x1; i++) {
      const u = (i + 0.5 - cx) / P, r2 = u * u + v * v, o = j * w + i;
      if (r2 > 1) {
        // a thin glow over the limb, brighter on the sunlit side
        const r = Math.sqrt(r2);
        if (r > 1.06) continue;
        const sun = clamp(0.6 - (u * 0.52 + v * 0.46) / r, 0.2, 1.1), q = (1 - (r - 1) / 0.06) * sun * 0.8;
        if (q + (bayer(i, j) - 0.5) * 0.3 < 0.25) continue;
        const c = buf[o], a = Math.min(255, (q * 200) | 0), b = 255 - a;
        buf[o] = (255 << 24 | (((c >>> 16) & 255) * b + GLOW[2] * a) >> 8 << 16 | (((c >>> 8) & 255) * b + GLOW[1] * a) >> 8 << 8 | ((c & 255) * b + GLOW[0] * a) >> 8) >>> 0;
        continue;
      }
      const k = (Math.min(N - 1, ((v + 1) * 0.5 * N) | 0)) * N + Math.min(N - 1, ((u + 1) * 0.5 * N) | 0);
      const rr = LUT.row[k];
      if (rr < 0) continue;
      const t = rr * TW + ((base + LUT.lon[k]) | 0) % TW;
      tex[o] = t;
      let c = G.col[t];
      const lit = LUT.lit[k], d = bayer(i, j) - 0.5;
      // night side: dark, with city lights
      if (lit < 0.1 && G.city[t]) { const hl = hash01(t, blink, 7560); if (hl < 0.3) { buf[o] = hl < 0.06 ? G_LIGHT2 : G_LIGHT; continue; } }
      const s = clamp(Math.floor((0.12 + Math.max(0, lit) * 1.05) * 6 + d) / 6, 0.1, 1.15);
      let R2 = Math.min(255, (c & 255) * s), G2 = Math.min(255, ((c >>> 8) & 255) * s), B2 = Math.min(255, ((c >>> 16) & 255) * s);
      // haze toward the limb on the day side
      // (thinner over the poles, so the ice caps show)
      const rim = LUT.rim[k], a = Math.pow(smooth01(0.62, 1, rim), 1.6) * clamp(lit + 0.35, 0, 1) * (0.85 - 0.45 * v * v) + d * 0.1;
      if (a > 0.05) { const A = Math.min(1, a); R2 += (hr - R2) * A; G2 += (hg - G2) * A; B2 += (hb - B2) * A; }
      buf[o] = (255 << 24 | (B2 | 0) << 16 | (G2 | 0) << 8 | (R2 | 0)) >>> 0;
    }
  }
}
