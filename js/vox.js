'use strict';
// ---------------------------------------------------------------------------
// Volumetric 3D: the engine under the wrecking ball (forms 8 and 9, and the galaxy's camera).
//
// Worlds you can tunnel through are voxel bodies: a sphere cut into an N³
// grid of signed distances (positive in rock, negative where it's been carved
// away). Carving a capsule (the ball's path this frame) lowers the distances
// round it, and counts the rock it removes, by layer: crust, mantle, core.
// The view is ray-marched per pixel at the game's own low resolution: rays
// enter each body's sphere, and if the rock there is whole the sphere's own
// surface is shaded (so the outside stays smooth and textured, the planet
// looking just as it did from orbit); if it's been carved, the ray walks the
// grid (a 3D DDA, skipping blocks of 8³ that are carved right out) until it
// meets rock, shaded by its layer, lit by the sun near the surface, by its own
// heat deeper down, and by the glowing ball beside it.
// The camera is free in 3D (any heading, any way up, through the planet, even in the ball). If
// rock comes between it and the ball, a cut-away plane just behind the ball
// slices the world open, so you see the ball in its tunnel and the strata and
// glowing layers in cross-section round it.
// Also here: the starfield, a sun at infinity, debris in 3D, streaks of dust
// that show your speed, and drawing the ball.
// ---------------------------------------------------------------------------

// ---- vectors (arrays of 3) and 3x3 rotations (row-major, body → world) ------------------------
function vdot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function vlen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vnorm(a) { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
function vcross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function vadd(a, b, k = 1) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
function vsub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vscale(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
function vlerp(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
// v turned about the unit axis k by ang (Rodrigues)
function vrot(v, k, ang) {
  const c = Math.cos(ang), s = Math.sin(ang), d = vdot(k, v) * (1 - c), x = vcross(k, v);
  return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d];
}
// world = M·b, body = Mᵀ·w
function m3v(M, b) { return [M[0] * b[0] + M[1] * b[1] + M[2] * b[2], M[3] * b[0] + M[4] * b[1] + M[5] * b[2], M[6] * b[0] + M[7] * b[1] + M[8] * b[2]]; }
function m3tv(M, w) { return [M[0] * w[0] + M[3] * w[1] + M[6] * w[2], M[1] * w[0] + M[4] * w[1] + M[7] * w[2], M[2] * w[0] + M[5] * w[1] + M[8] * w[2]]; }
// a random unit vector, and one perpendicular to v
function vrand(R = Math.random) { const u = R() * 2 - 1, a = R() * Math.PI * 2, s = Math.sqrt(1 - u * u); return [s * Math.cos(a), s * Math.sin(a), u]; }
function vperp(v) { return vnorm(Math.abs(v[0]) < 0.8 ? vcross(v, [1, 0, 0]) : vcross(v, [0, 1, 0])); }

// ---- the camera --------------------------------------------------------------------------------
// C: where it is; F forward, R right and U up on screen; f: focal length in px; cx, cy: the
// middle of the screen; clip: the cut-away plane's distance along F (0: none); coarse: a body
// the camera is inside is drawn in 2x2 pixels (from in the ball, where every pixel is rock).
const VCAM = { C: [0, 0, 0], F: [0, 0, -1], R: [1, 0, 0], U: [0, 1, 0], f: 200, cx: 0, cy: 0, clip: 0, near: 0.01, coarse: false };
function vcamSet(C, F, U, f, near) {
  F = vnorm(F);
  let R = vcross(F, U);
  if (vlen(R) < 1e-6) R = vperp(F);
  R = vnorm(R);
  Object.assign(VCAM, { C: C.slice(), F, R, U: vcross(R, F), f, cx: VW / 2, cy: VH / 2, near: near || 0.01 });
}
// World point to screen: [x, y, depth along the ray, px per unit there], or null behind the camera.
function vproj(p) {
  const C = VCAM.C, vx = p[0] - C[0], vy = p[1] - C[1], vz = p[2] - C[2], F = VCAM.F;
  const d = vx * F[0] + vy * F[1] + vz * F[2];
  if (d < VCAM.near) return null;
  const k = VCAM.f / d, R = VCAM.R, U = VCAM.U;
  return [VCAM.cx + (vx * R[0] + vy * R[1] + vz * R[2]) * k, VCAM.cy - (vx * U[0] + vy * U[1] + vz * U[2]) * k, Math.sqrt(vx * vx + vy * vy + vz * vz), k];
}
// The on-screen direction toward a world point (for markers at the edge), even behind you.
function vdirOnScreen(p) {
  const v = vsub(p, VCAM.C), x = vdot(v, VCAM.R), y = -vdot(v, VCAM.U), z = vdot(v, VCAM.F);
  return Math.atan2(z < 0 ? -y : y, z < 0 ? -x : x);
}

// ---- the frame -----------------------------------------------------------------------------------
const VX = { img: null, buf: null, zb: null, idb: null, w: 0, h: 0, sky: null, parts: [], bits: [], dust: null, flash: 0, flashCol: [255, 246, 224] };
function vxFrame() {
  const w = VW, h = VH;
  if (!VX.img || VX.w !== w || VX.h !== h) {
    VX.img = new ImageData(w, h); VX.buf = new Uint32Array(VX.img.data.buffer); VX.zb = new Float32Array(w * h); VX.idb = new Uint8Array(w * h);
    VX.w = w; VX.h = h;
  }
  VX.zb.fill(Infinity);
  VX.idb.fill(0); // (which body each pixel shows: its idx, 0 for none)
}

// ---- the sky: stars and the Milky Way, at infinity --------------------------------------------
function vxSky() {
  if (!VX.sky) {
    const R = rng(9333), n = 2200, d = new Float32Array(n * 3), c = new Uint32Array(n);
    const cols = ['#ffffff', '#9aa6d6', '#c8d4ff', '#ffe6c0', '#6f7fb0', '#4a5684'].map(h => pk(h));
    for (let i = 0; i < n; i++) {
      let v;
      if (i < 1100) v = vrand(R);
      else { // the Milky Way: a band tilted across the sky, thick with faint stars
        const a = R() * Math.PI * 2, wv = (R() + R() + R() - 1.5) * 0.13;
        v = vnorm([Math.cos(a), Math.sin(a) * 0.8 + wv * 0.6, Math.sin(a) * 0.6 + wv]);
      }
      d.set(v, i * 3);
      c[i] = i < 1100 ? (R() < 0.15 ? cols[0] : cols[1 + ((R() * 3) | 0)]) : cols[R() < 0.2 ? 1 : R() < 0.5 ? 4 : 5];
    }
    VX.sky = { n, d, c };
  }
  const sky = VX.sky, buf = VX.buf, w = VX.w, h = VX.h, F = VCAM.F, R = VCAM.R, U = VCAM.U, f = VCAM.f, cx = VCAM.cx, cy = VCAM.cy;
  buf.fill(pk('#060918'));
  for (let i = 0; i < sky.n; i++) {
    const x = sky.d[i * 3], y = sky.d[i * 3 + 1], z = sky.d[i * 3 + 2], dd = x * F[0] + y * F[1] + z * F[2];
    if (dd < 0.05) continue;
    const sx = Math.round(cx + (x * R[0] + y * R[1] + z * R[2]) / dd * f), sy = Math.round(cy - (x * U[0] + y * U[1] + z * U[2]) / dd * f);
    if (sx >= 0 && sy >= 0 && sx < w && sy < h) buf[sy * w + sx] = sky.c[i];
  }
}

// A sun at infinity in direction L (unit): a white-hot disc and a dithered glow.
function vxSunAt(L, ang = 0.05) {
  const F = VCAM.F, dd = vdot(L, F);
  if (dd < 0.02) return;
  const sx = VCAM.cx + vdot(L, VCAM.R) / dd * VCAM.f, sy = VCAM.cy - vdot(L, VCAM.U) / dd * VCAM.f, P = Math.max(2, ang * VCAM.f), buf = VX.buf, w = VX.w, h = VX.h;
  const ext = P * 5, x0 = Math.max(0, Math.floor(sx - ext)), x1 = Math.min(w, Math.ceil(sx + ext)), y0 = Math.max(0, Math.floor(sy - ext)), y1 = Math.min(h, Math.ceil(sy + ext));
  const core = pk('#fffbe6'), rim = pk('#ffe08a'), glow = pk('#ffb347');
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
    const r = Math.hypot(i + 0.5 - sx, j + 0.5 - sy) / P, o = j * w + i;
    if (VX.zb[o] < Infinity) continue;
    if (r < 0.8) buf[o] = core;
    else if (r < 1) buf[o] = rim;
    else { const q = Math.pow(1 - (r - 1) / 4, 3) * 0.7; if (q > bayer(i, j)) buf[o] = r < 2 ? rim : glow; }
  }
}

// ---- voxel bodies -------------------------------------------------------------------------------
// A body: a sphere of radius R (its units are the realm's: km), centre (x, y, z), turned by rot
// (body → world), its rock in an N³ grid (N a multiple of 8) of signed distances, in eighths of
// a voxel, clamped to ±127: > 0 rock, <= 0 carved (or outside the sphere). bEmpty counts the
// voxels in each 8³ block that are empty, so a ray skips blocks carved right out.
//   layers: [{ r: outer radius fraction, pal: [packed colours, dark → bright], emis, dens }],
//           outermost first
//   surf(B, bx, by, bz, lit, i, j, mu): the colour of the untouched surface at body direction
//           (bx, by, bz), lit (n·L), at pixel (i, j), seen at cosine mu
//   atmo:   [r, g, b] for a glow over the limb, or null
//   hard:   radius fraction inside which the rock can't be carved yet (or 0)
function voxBody(o) {
  const N = o.N, R = o.R, E = R / (1 - 3 / N), h = 2 * E / N, NB = N / 8;
  const sdf = new Int8Array(N * N * N), bEmpty = new Uint16Array(NB * NB * NB), rin = (R / h + 0.9) ** 2;
  let vol = 0;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const cx = x + 0.5 - N / 2, cy = y + 0.5 - N / 2, cz = z + 0.5 - N / 2, i = (z * N + y) * N + x;
    if (cx * cx + cy * cy + cz * cz < rin) { sdf[i] = 127; vol++; }
    else { sdf[i] = -127; bEmpty[((z >> 3) * NB + (y >> 3)) * NB + (x >> 3)]++; }
  }
  const layers = o.layers.map((L, i) => ({ ...L, i, pal: L.pal.map(c => typeof c === 'string' ? pk(c) : c) }));
  return Object.assign({
    x: 0, y: 0, z: 0, rot: m3id(), atmo: null, hard: 0, gone: false, glow: 0,
    surf: null, id: 'b', mass0: 0, eaten: 0,
  }, o, { N, R, E, h, NB, sdf, bEmpty, vol0: vol, vol, layers, lAte: new Float64Array(layers.length) }); // (lAte: volume carved out of each layer, for the record)
}

// The layer at radius fraction rf.
function voxLayer(B, rf) {
  const Ls = B.layers;
  for (let k = Ls.length - 1; k >= 0; k--) if (rf <= Ls[k].r) return Ls[k];
  return Ls[0];
}

// Carve a capsule from world point a to b, radius r, out of body B. Returns the mass removed
// (voxels' volume times their layer's density; the volume left is kept in B.vol).
function voxCarve(B, a, b, r) {
  B.cut = 0;
  if (B.gone) return 0;
  const c = [B.x, B.y, B.z];
  const pa = m3tv(B.rot, vsub(a, c)), pb = m3tv(B.rot, vsub(b, c)), h = B.h, N = B.N, E = B.E;
  // (not even touching it)
  const mid = vlerp(pa, pb, 0.5), half = vlen(vsub(pb, pa)) / 2;
  if (vlen(mid) > B.R + r + half + 2 * h) return 0;
  const ax = (pa[0] + E) / h, ay = (pa[1] + E) / h, az = (pa[2] + E) / h, bx = (pb[0] + E) / h, by = (pb[1] + E) / h, bz = (pb[2] + E) / h;
  const rv = r / h, pad = rv + 2;
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - pad)), x1 = Math.min(N - 1, Math.ceil(Math.max(ax, bx) + pad));
  const y0 = Math.max(0, Math.floor(Math.min(ay, by) - pad)), y1 = Math.min(N - 1, Math.ceil(Math.max(ay, by) + pad));
  const z0 = Math.max(0, Math.floor(Math.min(az, bz) - pad)), z1 = Math.min(N - 1, Math.ceil(Math.max(az, bz) + pad));
  const ex = bx - ax, ey = by - ay, ez = bz - az, ee = ex * ex + ey * ey + ez * ez, sdf = B.sdf, NB = B.NB, bE = B.bEmpty;
  const hard2 = B.hard > 0 ? (B.hard * B.R / h) ** 2 : -1, half0 = N / 2, h3 = h * h * h;
  let mass = 0, n = 0;
  for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) {
    const row = (z * N + y) * N;
    for (let x = x0; x <= x1; x++) {
      const i = row + x, s = sdf[i];
      if (s <= -120) continue; // (long gone)
      const px = x + 0.5 - ax, py = y + 0.5 - ay, pz = z + 0.5 - az;
      let t = ee > 0 ? (px * ex + py * ey + pz * ez) / ee : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = px - ex * t, qy = py - ey * t, qz = pz - ez * t, d = Math.sqrt(qx * qx + qy * qy + qz * qz) - rv;
      if (d > 16) continue;
      const v = d * 8 < -127 ? -127 : Math.round(d * 8);
      if (v >= s) continue;
      if (hard2 > 0) { const cx = x + 0.5 - half0, cy = y + 0.5 - half0, cz = z + 0.5 - half0; if (cx * cx + cy * cy + cz * cz < hard2) continue; }
      if (s > 0 && v <= 0) {
        const cx = x + 0.5 - half0, cy = y + 0.5 - half0, cz = z + 0.5 - half0, rf = Math.sqrt(cx * cx + cy * cy + cz * cz) * h / B.R;
        const Ly = voxLayer(B, rf);
        mass += Ly.dens * h3; B.lAte[Ly.i] += h3;
        bE[((z >> 3) * NB + (y >> 3)) * NB + (x >> 3)]++;
        n++;
      }
      sdf[i] = v;
    }
  }
  B.vol -= n;
  B.eaten += mass;
  B.cut = n * h3; // (the volume carved, for how hard it was going)
  return mass;
}

// Is the world point p in rock of body B?
function voxSolid(B, p) {
  if (B.gone) return false;
  const q = m3tv(B.rot, [p[0] - B.x, p[1] - B.y, p[2] - B.z]), N = B.N;
  const x = Math.floor((q[0] + B.E) / B.h), y = Math.floor((q[1] + B.E) / B.h), z = Math.floor((q[2] + B.E) / B.h);
  if (x < 0 || y < 0 || z < 0 || x >= N || y >= N || z >= N) return false;
  return B.sdf[(z * N + y) * N + x] > 0;
}
// Is there rock on the straight line from a to b (sampled every half voxel)?
function voxBlocked(B, a, b) {
  const d = vlen(vsub(b, a)), n = Math.min(400, Math.ceil(d / (B.h * 0.5)));
  for (let k = 1; k < n; k++) if (voxSolid(B, vlerp(a, b, k / n))) return true;
  return false;
}

// ---- ray marching --------------------------------------------------------------------------------
let VHIT_I = 0, VHIT_AX = 0; // the voxel a march stopped in, and the axis it stepped across into it
// Walk the grid along body-frame ray o + d t (d unit) from t to tEnd; the t where it meets rock, or -1.
// Deep in carved space it leaps: a carved voxel's distance is how far it is from rock at least
// (less a voxel, for where in the voxel the ray is), so it jumps that far (down a tunnel, say).
// (Outside the sphere, -127 means nothing of the kind: there it only leaps inside the sphere.)
function voxMarch(B, ox, oy, oz, dx, dy, dz, t, tEnd) {
  const N = B.N, h = B.h, E = B.E, sdf = B.sdf, bE = B.bEmpty, NB = B.NB, deep2 = (B.R / h - 2) ** 2, hN = N / 2;
  const gx0 = (ox + E) / h, gy0 = (oy + E) / h, gz0 = (oz + E) / h, vx = dx / h, vy = dy / h, vz = dz / h;
  const sx = vx > 0 ? 1 : -1, sy = vy > 0 ? 1 : -1, sz = vz > 0 ? 1 : -1;
  const tdx = vx !== 0 ? Math.abs(1 / vx) : Infinity, tdy = vy !== 0 ? Math.abs(1 / vy) : Infinity, tdz = vz !== 0 ? Math.abs(1 / vz) : Infinity;
  let ix = 0, iy = 0, iz = 0, tmx = 0, tmy = 0, tmz = 0, ax = 0, re = true;
  for (let n = 0; n < N * 4; n++) {
    if (re) { // (where the ray is at t: its voxel, and where it next crosses each axis)
      const gx = gx0 + vx * t, gy = gy0 + vy * t, gz = gz0 + vz * t;
      ix = Math.floor(gx); iy = Math.floor(gy); iz = Math.floor(gz);
      tmx = vx > 0 ? t + (ix + 1 - gx) * tdx : vx < 0 ? t + (gx - ix) * tdx : Infinity;
      tmy = vy > 0 ? t + (iy + 1 - gy) * tdy : vy < 0 ? t + (gy - iy) * tdy : Infinity;
      tmz = vz > 0 ? t + (iz + 1 - gz) * tdz : vz < 0 ? t + (gz - iz) * tdz : Infinity;
      re = false;
    }
    if (ix < 0 || iy < 0 || iz < 0 || ix >= N || iy >= N || iz >= N) return -1;
    const bi = ((iz >> 3) * NB + (iy >> 3)) * NB + (ix >> 3);
    if (bE[bi] === 512) { // a block carved right out: jump to where the ray leaves it
      const ex = vx > 0 ? ((ix >> 3) + 1) * 8 : (ix >> 3) * 8, ey = vy > 0 ? ((iy >> 3) + 1) * 8 : (iy >> 3) * 8, ez = vz > 0 ? ((iz >> 3) + 1) * 8 : (iz >> 3) * 8;
      const tx = vx !== 0 ? (ex - gx0) / vx : Infinity, ty = vy !== 0 ? (ey - gy0) / vy : Infinity, tz = vz !== 0 ? (ez - gz0) / vz : Infinity;
      t = Math.min(tx, ty, tz) + 1e-4 * h;
      ax = tx <= ty && tx <= tz ? 0 : ty <= tz ? 1 : 2;
      if (t > tEnd) return -1;
      re = true;
      continue;
    }
    const i = (iz * N + iy) * N + ix, sv = sdf[i];
    if (sv > 0) { VHIT_I = i; VHIT_AX = ax; return t; }
    if (sv <= -16) {
      let jump = -sv / 8 - 0.9;
      if (sv <= -120) { const cx = ix + 0.5 - hN, cy = iy + 0.5 - hN, cz = iz + 0.5 - hN; if (cx * cx + cy * cy + cz * cz > deep2) jump = 0; }
      if (jump > 0.5) { t += jump * h; if (t > tEnd) return -1; ax = 3; re = true; continue; }
    }
    if (tmx < tmy) {
      if (tmx < tmz) { t = tmx; ix += sx; tmx += tdx; ax = 0; } else { t = tmz; iz += sz; tmz += tdz; ax = 2; }
    } else if (tmy < tmz) { t = tmy; iy += sy; tmy += tdy; ax = 1; } else { t = tmz; iz += sz; tmz += tdz; ax = 2; }
    if (t > tEnd) return -1;
  }
  return -1;
}

// The rock's normal at the voxel a march stopped in (pointing out of the rock), from the
// distances round it; or the face it was entered through.
const _vn = [0, 0, 0];
function voxNormal(B, i, dx, dy, dz) {
  const N = B.N, s = B.sdf, x = i % N, y = ((i / N) | 0) % N, z = (i / (N * N)) | 0, N2 = N * N;
  let nx = (x > 0 ? s[i - 1] : -127) - (x < N - 1 ? s[i + 1] : -127);
  let ny = (y > 0 ? s[i - N] : -127) - (y < N - 1 ? s[i + N] : -127);
  let nz = (z > 0 ? s[i - N2] : -127) - (z < N - 1 ? s[i + N2] : -127);
  const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (l < 8) { nx = ny = nz = 0; if (VHIT_AX === 0) nx = dx > 0 ? -1 : 1; else if (VHIT_AX === 1) ny = dy > 0 ? -1 : 1; else nz = dz > 0 ? -1 : 1; _vn[0] = nx; _vn[1] = ny; _vn[2] = nz; return _vn; }
  _vn[0] = nx / l; _vn[1] = ny / l; _vn[2] = nz / l;
  return _vn;
}

// ---- drawing a body ------------------------------------------------------------------------------
// sc: { L: the light's direction (world, unit) or a point light { pos }, ball: [x, y, z],
// ballR, heat (how much the ball lights the rock round it, 0..1) }
function voxDraw(B, sc) {
  if (B.gone) return;
  const w = VX.w, h = VX.h, buf = VX.buf, zb = VX.zb, C = VCAM.C, F = VCAM.F, Rr = VCAM.R, U = VCAM.U, f = VCAM.f, cx = VCAM.cx, cy = VCAM.cy;
  const M = B.rot, rel = [C[0] - B.x, C[1] - B.y, C[2] - B.z], dist = vlen(rel), R = B.R, Ra = B.atmo ? R * 1.06 : R;
  // where it is on screen: the box round it, projected (all of the screen if it reaches the camera)
  let x0 = 0, x1 = w, y0 = 0, y1 = h;
  const vc = [-rel[0], -rel[1], -rel[2]], dz = vdot(vc, F), Xc = vdot(vc, Rr), Yc = vdot(vc, U);
  if (dz + Ra < VCAM.near) return; // all behind
  if (dz - Ra > VCAM.near && dist > Ra) {
    let mx = Infinity, Mx = -Infinity, my = Infinity, My = -Infinity;
    for (const Z of [dz - Ra, dz + Ra]) for (const s of [-Ra, Ra]) {
      const sx = cx + f * (Xc + s) / Z, sy = cy - f * (Yc + s) / Z;
      if (sx < mx) mx = sx; if (sx > Mx) Mx = sx; if (sy < my) my = sy; if (sy > My) My = sy;
    }
    x0 = Math.max(0, Math.floor(mx) - 1); x1 = Math.min(w, Math.ceil(Mx) + 1); y0 = Math.max(0, Math.floor(my) - 1); y1 = Math.min(h, Math.ceil(My) + 1);
    if (x0 >= x1 || y0 >= y1) return;
  }
  const O = m3tv(M, rel), Fb = m3tv(M, F), Rb = m3tv(M, Rr), Ub = m3tv(M, U);
  const Lw = sc.L, Lb = Lw ? m3tv(M, Lw) : null, Lp = sc.Lpos ? m3tv(M, vsub(sc.Lpos, [B.x, B.y, B.z])) : null;
  const ball = sc.ball ? m3tv(M, vsub(sc.ball, [B.x, B.y, B.z])) : null, bR = sc.ballR || 0, heat = sc.heat || 0;
  const oo = vdot(O, O), R2 = R * R, Ra2 = Ra * Ra, iR = 1 / R, clip = VCAM.clip, near = VCAM.near;
  const atmo = B.atmo, iF = 1 / f, idb = VX.idb, idx = B.idx || 1;
  const Ls = B.layers, cs = VCAM.coarse && dist < R ? 2 : 1, ch = cs * 0.5;
  for (let j = y0; j < y1; j += cs) {
    const bv = (j + ch - cy) * iF;
    const rx0 = Fb[0] - Ub[0] * bv, ry0 = Fb[1] - Ub[1] * bv, rz0 = Fb[2] - Ub[2] * bv;
    for (let i = x0; i < x1; i += cs) {
      const av = (i + ch - cx) * iF;
      let dx = rx0 + Rb[0] * av, dy = ry0 + Rb[1] * av, dz = rz0 + Rb[2] * av;
      const il = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      dx *= il; dy *= il; dz *= il;
      const od = O[0] * dx + O[1] * dy + O[2] * dz;
      if (od * od - (oo - Ra2) < 0) continue;
      const o = j * w + i, z0 = zb[o];
      const disc2 = od * od - (oo - R2);
      if (disc2 < 0) { // over the limb: the atmosphere's glow
        if (atmo && -od > 0 && -od < z0) glowPx(o, i, j, Math.sqrt(oo - od * od), R, O, dx, dy, dz, od, Lb, atmo);
        continue;
      }
      const sq = Math.sqrt(disc2), ta = -od - sq, tb = -od + sq;
      if (tb < near) continue;
      // the cut-away plane (its distance along F, over this ray's cosine with F)
      const tc = clip > 0 ? clip / il : 0;
      let t = Math.max(ta, near, tc);
      if (t >= tb || t >= z0) continue;
      let px = O[0] + dx * t, py = O[1] + dy * t, pz = O[2] + dz * t;
      const N = B.N, hv = B.h, E = B.E;
      let vi = Math.floor((px + E) / hv), vj = Math.floor((py + E) / hv), vk = Math.floor((pz + E) / hv);
      vi = vi < 0 ? 0 : vi >= N ? N - 1 : vi; vj = vj < 0 ? 0 : vj >= N ? N - 1 : vj; vk = vk < 0 ? 0 : vk >= N ? N - 1 : vk;
      const s0 = B.sdf[(vk * N + vj) * N + vi];
      let col;
      if (s0 > 0 && t === ta) { // the untouched surface
        const nx = px * iR, ny = py * iR, nz = pz * iR, mu = -(nx * dx + ny * dy + nz * dz);
        const lit = Lb ? nx * Lb[0] + ny * Lb[1] + nz * Lb[2] : Lp ? (nx * (Lp[0] - px) + ny * (Lp[1] - py) + nz * (Lp[2] - pz)) / Math.hypot(Lp[0] - px, Lp[1] - py, Lp[2] - pz) : 1;
        col = B.surf(B, nx, ny, nz, lit, i, j, mu);
        // the ball's glow on the ground round it
        if (ball && heat > 0) col = ballLit(col, px, py, pz, nx, ny, nz, ball, bR, heat, i, j);
      } else {
        let nx, ny, nz;
        if (s0 > 0) { nx = -dx; ny = -dy; nz = -dz; } // a cut face (the cut-away, or the camera in rock)
        else {
          t = voxMarch(B, O[0], O[1], O[2], dx, dy, dz, t, Math.min(tb, z0));
          if (t < 0) continue;
          px = O[0] + dx * t; py = O[1] + dy * t; pz = O[2] + dz * t;
          const n = voxNormal(B, VHIT_I, dx, dy, dz);
          nx = n[0]; ny = n[1]; nz = n[2];
        }
        const r = Math.sqrt(px * px + py * py + pz * pz), rf = r * iR;
        let L = Ls[0];
        for (let k = Ls.length - 1; k >= 0; k--) if (rf <= Ls[k].r) { L = Ls[k]; break; }
        // sunlight reaches only the rock near the surface; deeper, the rock's own heat; and the ball's
        let l = 0.08 + L.emis;
        const sv = rf > 0.82 ? (rf - 0.82) / 0.18 : 0;
        if (sv > 0) {
          const ln = Lb ? nx * Lb[0] + ny * Lb[1] + nz * Lb[2] : Lp ? (nx * (Lp[0] - px) + ny * (Lp[1] - py) + nz * (Lp[2] - pz)) / Math.hypot(Lp[0] - px, Lp[1] - py, Lp[2] - pz) : 0;
          if (ln > 0) l += ln * sv * 0.9;
        }
        if (ball && heat > 0) {
          const bx = ball[0] - px, by = ball[1] - py, bz = ball[2] - pz, bd = Math.sqrt(bx * bx + by * by + bz * bz) + 1e-6, q = (nx * bx + ny * by + nz * bz) / bd;
          if (q > 0) l += heat * q * Math.min(1.2, (bR * 1.6 / bd) ** 2);
        }
        if (s0 > 0) l *= 0.82; // (cut faces read a touch darker)
        // strata: alternating bands in the rock
        const band = ((rf * 46 + vnoise(px * iR * 9, pz * iR * 9, 7700) * 1.6) | 0) & 1;
        const pal = L.pal, n = pal.length;
        const k = Math.floor(l * n + (bayer(i >> (cs - 1), j >> (cs - 1)) - 0.5) * 0.9 + (band ? 0.45 : -0.2));
        col = pal[k < 0 ? 0 : k >= n ? n - 1 : k];
      }
      buf[o] = col;
      zb[o] = t;
      idb[o] = idx;
      if (cs > 1) for (let q = 1; q < 4; q++) { // (the rest of the 2x2)
        const ii = i + (q & 1), jj = j + (q >> 1);
        if (ii >= x1 || jj >= y1) continue;
        const oo = jj * w + ii;
        if (t < zb[oo]) { buf[oo] = col; zb[oo] = t; idb[oo] = idx; }
      }
    }
  }
}

// The atmosphere's thin glow over the limb, brighter on the sunlit side (as the globe draws it).
const VX_GLOW = [90, 160, 255];
function glowPx(o, i, j, b, R, O, dx, dy, dz, od, Lb, atmo) {
  if (b > R * 1.06) return;
  const tcl = -od, nx = (O[0] + dx * tcl) / b, ny = (O[1] + dy * tcl) / b, nz = (O[2] + dz * tcl) / b;
  const sun = Lb ? clamp(0.6 + nx * Lb[0] + ny * Lb[1] + nz * Lb[2], 0.2, 1.1) : 0.8, q = (1 - (b - R) / (R * 0.06)) * sun * 0.8;
  if (q + (bayer(i, j) - 0.5) * 0.3 < 0.25) return;
  const c = VX.buf[o], a = Math.min(255, (q * 200) | 0), bb = 255 - a;
  VX.buf[o] = (255 << 24 | (((c >>> 16) & 255) * bb + atmo[2] * a) >> 8 << 16 | (((c >>> 8) & 255) * bb + atmo[1] * a) >> 8 << 8 | ((c & 255) * bb + atmo[0] * a) >> 8) >>> 0;
}

// The glowing ball lights the ground round it (orange, falling off fast).
function ballLit(col, px, py, pz, nx, ny, nz, ball, bR, heat, i, j) {
  const bx = ball[0] - px, by = ball[1] - py, bz = ball[2] - pz, bd = Math.sqrt(bx * bx + by * by + bz * bz) + 1e-6, q = (nx * bx + ny * by + nz * bz) / bd;
  if (q <= 0) return col;
  const k = heat * q * Math.min(1, (bR * 1.4 / bd) ** 2) * 0.8 + (bayer(i, j) - 0.5) * 0.12;
  if (k < 0.08) return col;
  const A = Math.min(0.85, k);
  const r = (col & 255) + (255 - (col & 255)) * A, g = ((col >>> 8) & 255) + (150 - ((col >>> 8) & 255)) * A * 0.8, b = ((col >>> 16) & 255) * (1 - A * 0.7);
  return (255 << 24 | (b | 0) << 16 | (Math.max(0, g) | 0) << 8 | (r | 0)) >>> 0;
}

// ---- the ball ------------------------------------------------------------------------------------
// The wrecking ball: dark iron, a hard highlight off the light, a rim of light when the light is
// behind it, and seams of molten metal glowing through when it's hot (from tunnelling). spin: its
// own turn (body → world), so the seams roll as it goes. alpha < 1: dithered away (the camera
// sliding into it).
const BALL_IRON = ['#0d0f16', '#1a1e2a', '#2a3040', '#3e4659', '#5a6580', '#8d99b8', '#d6def2', '#ffffff'].map(h => pk(h));
const BALL_HOT = ['#4a0e08', '#8e1e0a', '#d03a12', '#ff7a2a', '#ffb040', '#ffe08a', '#fff6d0'].map(h => pk(h));
function vxBall(c, r, L, heat, spin, Lpos, over, alpha = 1) {
  const p = vproj(c);
  if (!p) return null;
  const w = VX.w, h = VX.h, buf = VX.buf, zb = VX.zb, sr = r * p[3] * 1.15 + 2;
  const x0 = Math.max(0, Math.floor(p[0] - sr)), x1 = Math.min(w, Math.ceil(p[0] + sr)), y0 = Math.max(0, Math.floor(p[1] - sr)), y1 = Math.min(h, Math.ceil(p[1] + sr));
  const C = VCAM.C, O = vsub(C, c), oo = vdot(O, O), r2 = r * r, F = VCAM.F, Rr = VCAM.R, U = VCAM.U, iF = 1 / VCAM.f;
  if (Lpos) L = vnorm(vsub(Lpos, c));
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
    const av = (i + 0.5 - VCAM.cx) * iF, bv = (j + 0.5 - VCAM.cy) * iF;
    let dx = F[0] + Rr[0] * av - U[0] * bv, dy = F[1] + Rr[1] * av - U[1] * bv, dz = F[2] + Rr[2] * av - U[2] * bv;
    const il = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz); dx *= il; dy *= il; dz *= il;
    const od = O[0] * dx + O[1] * dy + O[2] * dz, disc = od * od - (oo - r2);
    if (disc < 0) continue;
    const t = -od - Math.sqrt(disc), o = j * w + i;
    if (t <= 0 || (!over && t >= zb[o]) || (alpha < 1 && bayer(i, j) >= alpha)) continue;
    const nx = (O[0] + dx * t) / r, ny = (O[1] + dy * t) / r, nz = (O[2] + dz * t) / r;
    const ln = nx * L[0] + ny * L[1] + nz * L[2], d = bayer(i, j) - 0.5;
    // reflection of the light: a hard highlight
    const rl = 2 * ln, hx = rl * nx - L[0], hy = rl * ny - L[1], hz = rl * nz - L[2], spec = Math.max(0, -(hx * dx + hy * dy + hz * dz));
    const rim = Math.pow(1 - Math.max(0, -(nx * dx + ny * dy + nz * dz)), 3) * Math.max(0, -(L[0] * dx + L[1] * dy + L[2] * dz) * 0.6 + 0.4);
    let k = 0.14 + Math.max(0, ln) * 0.55 + Math.pow(spec, 24) * 1.4 + rim * 0.6 + d * 0.12;
    let col = BALL_IRON[clamp(Math.floor(k * 7), 0, 7)];
    if (heat > 0.02) {
      // (noise on two crossing planes through the ball, so the seams have no poles to pinch at)
      const b = m3tv(spin, [nx, ny, nz]);
      const seam = Math.abs(vnoise(b[0] * 2.2 + 9, b[1] * 2.2, 7710) + vnoise(b[2] * 2.2 + 3, b[1] * 2.2 + 5, 7712) - 1) * 0.7 + Math.abs(vnoise(b[0] * 4.4, b[2] * 4.4 + 3, 7711) - 0.5) * 0.5;
      const glow = heat * (1 - seam * 3.2) + d * 0.2;
      if (glow > 0.12) col = BALL_HOT[clamp(Math.floor(glow * 7), 0, 6)];
      else if (heat > 0.5 && ln < 0.2) col = BALL_HOT[0]; // (dark side warm)
    }
    buf[o] = col;
    zb[o] = t;
    VX.idb[o] = 0;
  }
  return p;
}

// ---- debris --------------------------------------------------------------------------------------
// Bits of rock and magma in 3D, flying and fading (parts), and bits spiralling into the ball
// (bits: kept as an offset from it, so they follow it).
function vxPart(p, v, col, life, big) { if (VX.parts.length < 1500) VX.parts.push({ x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], col: typeof col === 'string' ? pk(col) : col, life, max: life, big: !!big }); }
function vxBit(off, col, dur, big) { if (VX.bits.length < 1000) VX.bits.push({ o: off, col: typeof col === 'string' ? pk(col) : col, t: -Math.random() * 0.12, dur: dur || 0.5 + Math.random() * 0.5, sw: (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 1.5), big: !!big }); }
function vxParticles(dt, drag = 1.5) {
  for (let i = VX.parts.length - 1; i >= 0; i--) {
    const q = VX.parts[i], k = Math.exp(-dt * drag);
    q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.vx *= k; q.vy *= k; q.vz *= k;
    if ((q.life -= dt) <= 0) VX.parts.splice(i, 1);
  }
  for (let i = VX.bits.length - 1; i >= 0; i--) { const b = VX.bits[i]; b.t += dt / b.dur; if (b.t >= 1) VX.bits.splice(i, 1); }
}
function vxPx(x, y, z, col, big) {
  const w = VX.w, h = VX.h, sx = Math.round(x), sy = Math.round(y);
  for (let k = 0; k < (big ? 4 : 1); k++) {
    const xx = sx + (k & 1), yy = sy + (k >> 1);
    if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
    const o = yy * w + xx;
    if (z < VX.zb[o]) VX.buf[o] = col;
  }
}
function vxDrawParticles(ball, over) {
  for (const q of VX.parts) {
    const p = vproj([q.x, q.y, q.z]);
    if (p && (q.life / q.max) > bayer(Math.round(p[0]), Math.round(p[1])) * 0.6) vxPx(p[0], p[1], p[2], q.col, q.big);
  }
  if (!ball) return;
  const F = VCAM.F;
  for (const b of VX.bits) {
    if (b.t < 0) continue;
    const e = Math.pow(b.t, 1.4), k = 1 - e, o = vrot(b.o, F, b.sw * b.t), p = vproj([ball[0] + o[0] * k, ball[1] + o[1] * k, ball[2] + o[2] * k]);
    if (p) vxPx(p[0], p[1], over ? 0 : p[2] * 0.98, b.col, b.big);
  }
}

// ---- dust: streaks that show how fast you're going ----------------------------------------------
// Specks in a box round the camera (they wrap round it), each drawn as a streak along your
// velocity, longer the faster you go (and fainter with distance).
function vxDust(vel, scale, amount = 1) {
  const n = 160, S = scale * 40;
  if (!VX.dust || VX.dust.length !== n * 3) { VX.dust = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) VX.dust[i] = Math.random(); }
  const C = VCAM.C, d = VX.dust, sp = vlen(vel), len = clamp(sp / scale * 0.06, 0, 6) * scale, u = sp > 1e-9 ? vscale(vel, 1 / sp) : VCAM.F;
  if (sp / scale < 0.3 || amount <= 0) return;
  const col = pk('#c8d8ff'), col2 = pk('#7f8fc0');
  for (let i = 0; i < n; i++) {
    // positions are fractions of a box that follows the camera, wrapped
    const p = [C[0] + (((d[i * 3] - C[0] / S) % 1 + 1) % 1 - 0.5) * S, C[1] + (((d[i * 3 + 1] - C[1] / S) % 1 + 1) % 1 - 0.5) * S, C[2] + (((d[i * 3 + 2] - C[2] / S) % 1 + 1) % 1 - 0.5) * S];
    const a = vproj(p), b = vproj(vadd(p, u, -len));
    if (!a || !b) continue;
    const fade = 1 - a[2] / (S * 0.5);
    if (fade <= 0 || fade * amount < hash01(i, 0, 7720) * 0.8) continue;
    const steps = Math.min(40, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])) + 1);
    for (let k = 0; k < steps; k++) { const q = k / steps; vxPx(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2], q < 0.3 ? col : col2, false); }
  }
}

// ---- putting it on the screen ----------------------------------------------------------------------
function vxPresent() {
  ctx.putImageData(VX.img, 0, 0);
  if (VX.flash > 0) {
    const [r, g, b] = VX.flashCol;
    ctx.fillStyle = `rgba(${r},${g},${b},${Math.min(1, VX.flash).toFixed(3)})`;
    ctx.fillRect(0, 0, VW, VH);
  }
}

// ---- textured surfaces -------------------------------------------------------------------------
// A body's surface as a little latitude-longitude texture (TW x TH), baked once from fn(n), n the
// unit body vector: the colour as packed. texSurf shades it in the light, in six steps, dithered.
const VTEX_W = 256, VTEX_H = 128;
function bakeTex(fn) {
  const t = new Uint32Array(VTEX_W * VTEX_H);
  for (let r = 0; r < VTEX_H; r++) {
    const lat = Math.PI / 2 - (r + 0.5) / VTEX_H * Math.PI, cl = Math.cos(lat);
    for (let c = 0; c < VTEX_W; c++) {
      const lon = (c + 0.5) / VTEX_W * Math.PI * 2 - Math.PI;
      t[r * VTEX_W + c] = fn([cl * Math.sin(lon), -Math.sin(lat), cl * Math.cos(lon)], lat, lon, c, r);
    }
  }
  return t;
}
function texAt(T, nx, ny, nz) {
  const row = Math.min(VTEX_H - 1, ((1.57079637 - fatan2(-ny, Math.sqrt(nx * nx + nz * nz))) * VTEX_H / Math.PI) | 0);
  return T[row * VTEX_W + Math.min(VTEX_W - 1, ((fatan2(nx, nz) + 3.14159274) * VTEX_W / (Math.PI * 2)) | 0)];
}
function shadeCol(c, s) {
  const R2 = Math.min(255, (c & 255) * s), G2 = Math.min(255, ((c >>> 8) & 255) * s), B2 = Math.min(255, ((c >>> 16) & 255) * s);
  return (255 << 24 | (B2 | 0) << 16 | (G2 | 0) << 8 | (R2 | 0)) >>> 0;
}
// (a texel baked with alpha below 255 glows by itself: lava, city lights)
function texSurf(B, nx, ny, nz, lit, i, j, mu) {
  const c = texAt(B.tex, nx, ny, nz);
  if (B.selfLit || (c >>> 24) !== 255) return (c | 0xff000000) >>> 0;
  const s = clamp(Math.floor((0.1 + Math.max(0, lit) * 1.05) * 6 + bayer(i, j) - 0.5) / 6, 0.08, 1.15);
  return shadeCol(c, s);
}
// Noise over a sphere without a seam: two value-noise fields on crossing planes.
function sphNoise(n, k, seed, oct = 3) {
  return 0.5 * fbm(n[0] * k + 3.1, n[1] * k + 7.3, seed, oct) + 0.5 * fbm(n[2] * k + 11.7, n[1] * k - 3.9, seed + 50, oct);
}
// Craters: a list of [unit centre, angular radius]; crater(n, list) gives -1 (floor) .. +1 (rim), 0 off them.
function craterList(seed, n, rmin, rmax) {
  const R = rng(seed), out = [];
  for (let k = 0; k < n; k++) out.push([vrand(R), rmin + Math.pow(R(), 3) * (rmax - rmin)]);
  return out;
}
function craterAt(n, list) {
  let v = 0;
  for (const [c, r] of list) {
    const d = Math.acos(clamp(n[0] * c[0] + n[1] * c[1] + n[2] * c[2], -1, 1)) / r;
    if (d < 0.85) v = Math.min(v, -1 + d * 0.5); else if (d < 1.15) v = Math.max(v, 1 - Math.abs(d - 1) / 0.15);
  }
  return v;
}

// ---- black holes ------------------------------------------------------------------------------
// A black hole at c with a horizon of radius r: the frame already drawn round it is bent by its
// gravity (each pixel at angle θ from it on screen shows what lies at θ - θE²/θ: the far side of
// whatever is behind wraps round it, into an Einstein ring), then the horizon is black, rimmed by
// a thin photon ring. glow 0..1: how bright the ring burns. Returns its projection.
let _lensTmp = null;
const HOLE_RING = ['#7a2a10', '#e8701e', '#ffc060', '#fff4d8'].map(x => pk(x)), HOLE_RING_V = ['#3a1478', '#b070f0', '#e0b0ff', '#f4e4ff'].map(x => pk(x));
const HOLE_GAS = ['#fff6e0', '#ffe08a', '#ffb040', '#f47a22', '#c8401a', '#7a2210'].map(x => pk(x)), HOLE_GAS_V = ['#ffffff', '#f4e4ff', '#e0b0ff', '#b070f0', '#7a38d0', '#3a1478'].map(x => pk(x));
function vxHole(c, r, glow = 1, over = false, ring = HOLE_RING) {
  const p = vproj(c);
  if (!p) return null;
  const w = VX.w, h = VX.h, buf = VX.buf, zb = VX.zb, th = Math.max(1.2, r * p[3]), tE = th * 1.7, ext = Math.min(Math.hypot(w, h), tE * 3.2);
  const x0 = Math.max(0, Math.floor(p[0] - ext)), x1 = Math.min(w, Math.ceil(p[0] + ext)), y0 = Math.max(0, Math.floor(p[1] - ext)), y1 = Math.min(h, Math.ceil(p[1] + ext));
  if (x0 >= x1 || y0 >= y1) return p;
  const rw = x1 - x0, rh = y1 - y0;
  if (!_lensTmp || _lensTmp.length < rw * rh) _lensTmp = new Uint32Array(rw * rh);
  const tmp = _lensTmp;
  for (let j = 0; j < rh; j++) tmp.set(buf.subarray((y0 + j) * w + x0, (y0 + j) * w + x1), j * rw);
  const black = pk('#020208'), tE2 = tE * tE, cx = p[0], cy = p[1], zh = over ? 0 : p[2] - r;
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
    const dx = i + 0.5 - cx, dy = j + 0.5 - cy, d = Math.sqrt(dx * dx + dy * dy), o = j * w + i;
    if (d > ext) continue;
    if (d < th) { buf[o] = black; zb[o] = zh; VX.idb[o] = 0; continue; }
    // the bend, fading out toward the edge of the lens so there's no seam
    const fade = 1 - smooth01(ext * 0.55, ext, d), s = 1 - tE2 / (d * d) * fade;
    const si = Math.floor(cx + dx * s - x0), sj = Math.floor(cy + dy * s - y0);
    if (si >= 0 && sj >= 0 && si < rw && sj < rh) buf[o] = tmp[sj * rw + si];
    // the photon ring, just outside the horizon
    const q = (d - th) / (th * 0.22);
    if (q < 1) { const k = (1 - q) * glow * 3.2 + (bayer(i, j) - 0.5) * 0.8; if (k > 0.4) buf[o] = ring[Math.min(3, k | 0)]; }
  }
  return p;
}

// An accretion disk round a black hole at c (horizon r), in the plane with normal nrm: n bits of
// gas on rings from 1.4 r to rOut, each going round at its own (Keplerian) pace, white-hot
// within, red without; drawn before the hole, so its far side is seen bent over the top.
// (In its own arrays, so it costs nothing to keep a thousand of them.) cols: hot to cool, packed.
function holeDisk(c, r, nrm, rOut, n, t, bright = 1, cols = HOLE_GAS) {
  const e1 = vperp(nrm), e2 = vcross(nrm, e1);
  for (let i = 0; i < n; i++) {
    const u = hash01(i, 1, 7810), rr = r * (1.4 + Math.pow(u, 1.6) * (rOut / r - 1.4)), w = 1.6 / Math.pow(rr / r, 1.5);
    const a = hash01(i, 2, 7811) * Math.PI * 2 + t * w, z = (hash01(i, 3, 7812) - 0.5) * rr * 0.04;
    const ca = Math.cos(a), sa = Math.sin(a);
    const P = [c[0] + (e1[0] * ca + e2[0] * sa) * rr + nrm[0] * z, c[1] + (e1[1] * ca + e2[1] * sa) * rr + nrm[1] * z, c[2] + (e1[2] * ca + e2[2] * sa) * rr + nrm[2] * z];
    const p = vproj(P);
    if (!p) continue;
    const k = Math.min(5, Math.floor(Math.pow(u, 0.7) * 6 / Math.max(0.3, bright) + hash01(i, 4, 7813) * 0.8));
    vxPx(p[0], p[1], p[2], cols[k], u < 0.25);
  }
}

// ---- rocks and suns ------------------------------------------------------------------------------
// A lumpy rock of radius rad at c, lit from the point Lpos, in a palette (packed, dark → bright).
function vxRock(c, rad, Lpos, pal, seed) {
  const p = vproj(c);
  if (!p) return null;
  const sr = rad * p[3];
  if (sr < 0.7) { vxPx(p[0], p[1], p[2], pal[Math.min(pal.length - 1, 3)], false); return p; }
  const w = VX.w, h = VX.h, buf = VX.buf, zb = VX.zb, e = sr * 1.1 + 1;
  const x0 = Math.max(0, Math.floor(p[0] - e)), x1 = Math.min(w, Math.ceil(p[0] + e)), y0 = Math.max(0, Math.floor(p[1] - e)), y1 = Math.min(h, Math.ceil(p[1] + e));
  const L = vnorm(vsub(Lpos, c)), Lx = vdot(L, VCAM.R), Ly = vdot(L, VCAM.U), Lz = -vdot(L, VCAM.F), n = pal.length, s7 = seed % 97;
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
    const x = (i + 0.5 - p[0]) / sr, y = -(j + 0.5 - p[1]) / sr, r2 = x * x + y * y, a = Math.atan2(y, x);
    const lim = 0.8 + 0.2 * vnoise(a * 1.6 + s7, s7, 8910);
    if (r2 > lim * lim) continue;
    const o = j * w + i, z = Math.sqrt(Math.max(0, lim * lim - r2)) / lim;
    if (p[2] - z * rad >= zb[o]) continue;
    const l = (Lx * x + Ly * y) / lim + Lz * z + (vnoise(x * 3 + s7, y * 3, 8911) - 0.5) * 0.5;
    buf[o] = pal[clamp(Math.floor((0.12 + Math.max(0, l) * 0.85) * n + bayer(i, j) - 0.5), 0, n - 1)];
    zb[o] = p[2] - z * rad;
  }
  return p;
}

// A star's corona: a dithered glow round its disc (centre c, radius R) over the empty sky. (Its
// glow is worked out once for each 2x2 block, and dithered pixel by pixel.)
function vxCorona(c, R, cols, reach = 1.3) {
  const p = vproj(c);
  if (!p) return;
  // (close by, skimming it, the glow draws in to a band over the horizon, dimmer, the sky dark above)
  const near = smooth01(1, 2.2, p[2] / R), q0 = 0.55 + 0.45 * near;
  reach *= 0.1 + 0.9 * near;
  const w = VX.w, h = VX.h, buf = VX.buf, zb = VX.zb, P = R * p[3], ext = P * (1 + reach), n = cols.length;
  const x0 = Math.max(0, Math.floor(p[0] - ext)) & ~1, x1 = Math.min(w, Math.ceil(p[0] + ext)), y0 = Math.max(0, Math.floor(p[1] - ext)) & ~1, y1 = Math.min(h, Math.ceil(p[1] + ext));
  for (let j = y0; j < y1; j += 2) for (let i = x0; i < x1; i += 2) {
    const o = j * w + i;
    if (zb[o] < Infinity && (i + 1 >= w || zb[o + 1] < Infinity) && (j + 1 >= h || zb[o + w] < Infinity)) continue;
    const d = Math.hypot(i + 1 - p[0], j + 1 - p[1]) / P;
    if (d < 1 - 2 / P || d > 1 + reach) continue;
    const e = 1 - (d - 1) / reach, q = q0 * (e > 1 ? 1 : e * e * Math.sqrt(e)) * (0.85 + 0.15 * vnoise(Math.atan2(j - p[1], i - p[0]) * 5, T * 0.3, 7830));
    for (let k = 0; k < 4; k++) {
      const ii = i + (k & 1), jj = j + (k >> 1);
      if (ii >= x1 || jj >= y1) continue;
      const oo = jj * w + ii;
      if (zb[oo] < Infinity || q <= bayer(ii, jj) * 0.95 + 0.03 || Math.hypot(ii + 0.5 - p[0], jj + 0.5 - p[1]) < P) continue;
      buf[oo] = cols[Math.min(n - 1, Math.floor((1 - q) * n))];
    }
  }
}
