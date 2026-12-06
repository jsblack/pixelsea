'use strict';
// ---------------------------------------------------------------------------
// The curve of the planet. Once the floating island is big enough, the world
// is rendered flat into a larger canvas and warped onto a sphere seen from
// above: the middle stays as it is, the edges are squeezed toward the horizon,
// fade into a hazy blue atmosphere, and past the limb there is a thin glow and
// black space with a few stars. The curve tightens as the island grows, until
// the corners of the screen dip below the horizon, where the moon comes up.
//
// The warp works on the low-resolution frame, pixel for pixel, so the pixel
// art stays crisp. Lookup tables (which flat pixel lands where, how hazy it
// is, what space looks like) are rebuilt only when the curve or the screen
// size changes.
// ---------------------------------------------------------------------------

const PLANET = { P: 0, w: 0, h: 0, fw: 0, fh: 0, map: null, haze: null, space: null, img: null, flat: null, g: null };
const PLANET_HAZE = [159, 212, 255];   // the atmosphere at the limb
const PLANET_LIMB = 0.97;              // beyond this fraction of the radius the haze hides everything

// The planet's apparent radius in screen pixels, or 0 while the world still looks flat.
function planetRadius(w, h) {
  if (!boat.cls || boat.cls.def !== 'isle') return 0;
  const t = clamp((Math.log(boat.len) - Math.log(2500)) / (Math.log(18000) - Math.log(2500)), 0, 1);
  const k = 1.09 * Math.pow(t, 1.1); // half-diagonals of screen per planet radius
  if (k < 0.2) return 0;
  const hd = Math.hypot(w, h) / 2;
  return Math.round((hd / k) / 2) * 2; // in 2px steps, so the tables rebuild only now and then
}

// Where the flat frame's pixel for screen offset (dx, dy) from the middle is.
function planetSrc(dx, dy, P) {
  const r = Math.hypot(dx, dy);
  if (r < 1e-6) return [0, 0];
  const s = P * Math.asin(Math.min(r / P, PLANET_LIMB)) / r;
  return [dx * s, dy * s];
}

function planetTables(w, h, P) {
  if (PLANET.P === P && PLANET.w === w && PLANET.h === h) return;
  // how big the flat frame must be to cover every screen pixel
  let mx = 0, my = 0;
  for (let i = 0; i <= w; i++) for (const j of [0, h]) { const [x, y] = planetSrc(i - w / 2, j - h / 2, P); mx = Math.max(mx, Math.abs(x)); my = Math.max(my, Math.abs(y)); }
  for (let j = 0; j <= h; j++) for (const i of [0, w]) { const [x, y] = planetSrc(i - w / 2, j - h / 2, P); mx = Math.max(mx, Math.abs(x)); my = Math.max(my, Math.abs(y)); }
  const fw = 2 * Math.ceil(mx) + 4, fh = 2 * Math.ceil(my) + 4;
  const n = w * h, map = new Int32Array(n), haze = new Uint8Array(n), space = new Uint32Array(n);
  const [hr, hg, hb] = PLANET_HAZE;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, dx = i + 0.5 - w / 2, dy = j + 0.5 - h / 2, r = Math.hypot(dx, dy) / P;
    if (r < 1) {
      const [sx, sy] = planetSrc(dx, dy, P);
      map[k] = clamp(Math.floor(fh / 2 + sy), 0, fh - 1) * fw + clamp(Math.floor(fw / 2 + sx), 0, fw - 1);
      // haze thickens toward the horizon, in dithered steps
      const a = Math.pow(smooth01(0.5, 1, r), 1.7) * 0.92 + bayer(i, j) * 0.12 - 0.06;
      haze[k] = clamp(Math.round(a * 6), 0, 6) * 42;
    } else {
      map[k] = -1;
      // a thin glow over the limb, then space
      const g = r < 1.035 ? 1 - (r - 1) / 0.035 : 0, q = clamp(g + (bayer(i, j) - 0.5) * 0.25, 0, 1);
      const sp = [7, 11, 31], st = hash01(i, j, 7990) < 0.004;
      const c = st ? [230, 236, 255] : sp;
      const R = Math.round(c[0] + (hr - c[0]) * q), G2 = Math.round(c[1] + (hg - c[1]) * q), B = Math.round(c[2] + (hb - c[2]) * q);
      space[k] = (255 << 24 | B << 16 | G2 << 8 | R) >>> 0;
    }
  }
  if (!PLANET.flat || PLANET.flat.width !== fw || PLANET.flat.height !== fh) {
    PLANET.flat = makeCanvas(fw, fh);
    PLANET.g = PLANET.flat.getContext('2d', { alpha: false, willReadFrequently: true });
    PLANET.g.imageSmoothingEnabled = false;
  }
  Object.assign(PLANET, { P, w, h, fw, fh, map, haze, space, img: new ImageData(w, h) });
}

// The canvas to render the flat world into this frame, or null for no curve.
function planetFrame(w, h) {
  const P = planetRadius(w, h);
  if (!P) return null;
  planetTables(w, h, P);
  return PLANET;
}

// Warp the flat frame onto the screen.
function planetWarp() {
  const { w, h, fw, fh, map, haze, space, img } = PLANET;
  const src = new Uint32Array(PLANET.g.getImageData(0, 0, fw, fh).data.buffer), dst = new Uint32Array(img.data.buffer);
  const [hr, hg, hb] = PLANET_HAZE;
  for (let k = 0, n = w * h; k < n; k++) {
    const m = map[k];
    if (m < 0) { dst[k] = space[k]; continue; }
    const c = src[m], a = haze[k];
    if (!a) { dst[k] = c; continue; }
    const b = 255 - a;
    const R = ((c & 255) * b + hr * a) >> 8, G2 = (((c >>> 8) & 255) * b + hg * a) >> 8, B = (((c >>> 16) & 255) * b + hb * a) >> 8;
    dst[k] = (255 << 24 | B << 16 | G2 << 8 | R) >>> 0;
  }
  moonInSpace(dst, w, h, map);
  ctx.putImageData(img, 0, 0);
}

// ---- the moon ---------------------------------------------------------------------------
// Once space shows past the limb, the moon peeks out from behind the planet in
// the top-right corner. When the floating island is full grown it comes
// around: it clears the limb, swings toward the camera and sweeps across the
// whole view, blotting it out for a moment while the world darkens in its
// shadow, then it's gone. A stage with `finale` evolves while the moon covers
// the view, so the next form is there when it has passed.
// It is drawn in screen pixels; the big one is painted a few rows per frame
// during the last stretch of growth.
const MOON = { state: 0, t: 0, big: null, gen: null, small: new Map(), craters: null };
const MOON_RISE = 1.6, MOON_PASS = 4.6; // seconds clearing the limb, then sweeping across
const MOON_COLS = ['#151722', '#2c2f3e', '#4d5062', '#73768a', '#9a9daf', '#bfc2cf', '#dfe1e9', '#f6f7fb'].map(c => pk(c));

function moonCraters() {
  if (MOON.craters) return MOON.craters;
  const Rg = rng(ihash(7, 7, 8800)), out = [];
  for (let i = 0; i < 110; i++) {
    const cr = 0.012 + Math.pow(Rg(), 3) * 0.12, a = Rg() * Math.PI * 2, d = Math.sqrt(Rg()) * (1 - cr);
    out.push([Math.cos(a) * d, Math.sin(a) * d, cr]);
  }
  return (MOON.craters = out);
}

// One pixel of the moon, (x, y) in the unit disc; cs: the craters that may reach it.
// Each crater is a bowl with a raised rim; the slopes they add up to tilt the
// surface toward or away from the sun L (upper left unless given: in orbit it
// turns as you roll), so overlapping craters shade naturally: the sunward inner
// wall dark, the far wall and rim bright.
const MOON_SUN = [-0.55, -0.48, 0.68];
function moonPx(x, y, cs, i, j, L = MOON_SUN) {
  const r2 = x * x + y * y;
  if (r2 > 1) return 0;
  const nz = Math.sqrt(1 - r2);
  let gx = 0, gy = 0;
  for (const [cx, cy, cr] of cs) {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), q = d / cr;
    if (q >= 1.35 || d < 1e-9) continue;
    const dp = q < 1 ? 0.9 * q + 2 * Math.pow(q, 7) : -6 * (q - 1) * Math.exp(-((q - 1) ** 2) / 0.03); // d(profile)/dq
    gx += dp * dx / d; gy += dp * dy / d;
  }
  const lit = Math.max(0, L[0] * x + L[1] * y + L[2] * nz - 0.5 * (L[0] * gx + L[1] * gy) * nz);
  const f = fbm(x * 1.6 + 3, y * 1.6 - 2, 8801, 4);
  const alb = (0.74 + 0.26 * (1 - smooth01(0.5, 0.6, f))) * (0.92 + vnoise(x * 11, y * 11, 8802) * 0.16); // the dark seas
  return MOON_COLS[clamp(Math.floor((0.06 + lit * alb) * 7.6 + bayer(i, j) - 0.5), 0, 7)];
}

// Paint a moon of radius R into a Uint32 buffer, rows j0..j1.
function moonRows(buf, R, j0, j1, L) {
  const W = 2 * R, cs = moonCraters();
  for (let j = j0; j < j1; j++) {
    const y = (j + 0.5 - R) / R, row = cs.filter(([, cy, cr]) => Math.abs(y - cy) < cr * 1.35);
    for (let i = 0; i < W; i++) buf[j * W + i] = moonPx((i + 0.5 - R) / R, y, row, i, j, L);
  }
}

// (lit by the sun L if given, to the nearest eighth in each direction, so a moving sun
// redraws it now and then rather than every frame)
function smallMoon(R, L) {
  const q = L && L.map(c => Math.round(c * 8) / 8), key = q ? R + ':' + q.join(',') : R;
  let s = MOON.small.get(key);
  if (!s) {
    const buf = new Uint32Array(4 * R * R);
    moonRows(buf, R, 0, 2 * R, q && (l => q.map(c => c / l))(Math.hypot(...q) || 1));
    outlineBuf(buf, 2 * R, 2 * R, pk('#0b0d18'));
    s = { buf, R, cv: bufToCanvas(buf, 2 * R, 2 * R) };
    if (MOON.small.size > 80) MOON.small.delete(MOON.small.keys().next().value);
    MOON.small.set(key, s);
  }
  return s;
}

// Sizes and the corner it peeks from, for a screen w x h and planet radius P.
function moonGeom(w, h, P) {
  const hd = Math.hypot(w, h) / 2, rt = Math.max(8, Math.round(hd * 0.11));
  return { hd, rt, big: Math.round(hd * 1.28), dx: w / 2 / hd, dy: -h / 2 / hd, P };
}

// Called every frame.
function updateMoon(dt) {
  const S = STAGES[boat.stage];
  if (MOON.state === 1 && S.finale !== 'moon') { // already handed over to the next form: let it finish crossing
    MOON.t += dt;
    if (MOON.t >= MOON_RISE + MOON_PASS) MOON.state = 2;
    return;
  }
  if (S.finale !== 'moon') { MOON.state = 0; MOON.t = 0; return; }
  const P = PLANET.P && planetRadius(VW, VH);
  if (!P) return;
  const g = moonGeom(VW, VH, P), prog = growthProgress();
  // paint the big moon in the background, a few rows a frame, once it's nearly time
  if (prog > 0.8 && (!MOON.big || MOON.big.R !== g.big) && (!MOON.gen || MOON.gen.R !== g.big)) MOON.gen = { R: g.big, j: 0, buf: new Uint32Array(4 * g.big * g.big) };
  if (MOON.gen) {
    const G2 = MOON.gen, t0 = performance.now(), sync = MOON.state === 1 && MOON.t >= MOON_RISE;
    while (G2.j < 2 * G2.R && (sync || performance.now() - t0 < 1.5)) { moonRows(G2.buf, G2.R, G2.j, Math.min(2 * G2.R, G2.j + 4)); G2.j += 4; }
    if (G2.j >= 2 * G2.R) { outlineBuf(G2.buf, 2 * G2.R, 2 * G2.R, pk('#0b0d18')); MOON.big = { R: G2.R, cv: bufToCanvas(G2.buf, 2 * G2.R, 2 * G2.R) }; MOON.gen = null; }
  }
  if (MOON.state === 2 && prog < 1) MOON.state = 0; // taken back down (dev keys): it can come round again
  if (MOON.state === 0 && prog >= 1) { MOON.state = 1; MOON.t = 0; }
  if (MOON.state !== 1) return;
  MOON.t += dt;
  // the next form begins while the moon blots out the view
  if (MOON.t >= MOON_RISE + MOON_PASS * 0.5 && boat.stage < STAGES.length - 1) { evolve(); return; }
  if (MOON.t >= MOON_RISE + MOON_PASS) MOON.state = 2;
}

// Behind the planet: the moon peeking out of the corner (called from planetWarp).
function moonInSpace(dst, w, h, map) {
  if (STAGES[boat.stage].finale !== 'moon' || MOON.state === 2 || growthProgress() < 0.75) return;
  if (MOON.state === 1 && MOON.t >= MOON_RISE) return;
  const g = moonGeom(w, h, PLANET.P), u = MOON.state === 1 ? MOON.t / MOON_RISE : 0;
  const D = g.P + g.rt * (0.25 + 0.77 * u * u * (3 - 2 * u)); // rising clear of the limb
  const s = smallMoon(g.rt), x0 = Math.round(w / 2 + g.dx * D) - g.rt, y0 = Math.round(h / 2 + g.dy * D) - g.rt, W = 2 * g.rt;
  for (let j = 0; j < W; j++) {
    const y = y0 + j;
    if (y < 0 || y >= h) continue;
    for (let i = 0; i < W; i++) {
      const x = x0 + i, c = s.buf[j * W + i];
      if (c && x >= 0 && x < w && map[y * w + x] < 0) dst[y * w + x] = c;
    }
  }
}

// In front of everything: the moon sweeping across the view (after the warp).
function drawMoonPass() {
  if (MOON.state !== 1 || MOON.t < MOON_RISE || !PLANET.P) return;
  const g = moonGeom(VW, VH, PLANET.P), u = (MOON.t - MOON_RISE) / MOON_PASS;
  const p = u - 0.06 * Math.sin(u * Math.PI * 2); // quick past the middle: it blots out the view for under a second
  const D0 = g.P + g.rt + 1, D1 = g.hd + g.big + 4;
  const d = p < 0.5 ? D0 * (1 - p / 0.5) : -D1 * ((p - 0.5) / 0.5), arc = g.hd * 0.3 * Math.sin(p * Math.PI);
  const cx = VW / 2 + g.dx * d - g.dy * arc, cy = VH / 2 + g.dy * d + g.dx * arc;
  const r = g.rt + (g.big - g.rt) * smooth01(0, 0.5, p);
  // the world darkens as the moon blots out the sun
  const dark = 0.55 * Math.sin(clamp((p - 0.15) / 0.7, 0, 1) * Math.PI);
  if (dark > 0.01) { ctx.fillStyle = `rgba(5,7,22,${dark.toFixed(3)})`; ctx.fillRect(0, 0, VW, VH); }
  const spr = MOON.big || smallMoon(g.rt), R = MOON.big ? MOON.big.R : g.rt;
  const rr = Math.round(r);
  ctx.drawImage(spr.cv, 0, 0, 2 * R, 2 * R, Math.round(cx) - rr, Math.round(cy) - rr, 2 * rr, 2 * rr);
}
