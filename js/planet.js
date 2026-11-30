'use strict';
// ---------------------------------------------------------------------------
// The curve of the planet. Once the floating island is big enough, the world
// is rendered flat into a larger canvas and warped onto a sphere seen from
// above: the middle stays as it is, the edges are squeezed toward the horizon,
// fade into a hazy blue atmosphere, and past the limb there is a thin glow and
// black space with a few stars. The curve tightens as the island grows, until
// the corners of the screen dip below the horizon.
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
  ctx.putImageData(img, 0, 0);
}
