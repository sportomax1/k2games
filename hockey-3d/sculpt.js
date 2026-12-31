// Signed-distance sculpting -> smooth, high-density meshes (naive surface nets).
// Everything on the athletes is modelled here in code; no external model files.
export const V = {
  len: (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z),
  clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
  ss: (a, b, v) => { let u = (v - a) / (b - a); u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); },
};
const { len, clamp } = V;
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const sphere = (p, x, y, z, r) => len(p[0] - x, p[1] - y, p[2] - z) - r;
export const ellipsoid = (p, x, y, z, a, b, c) => {
  const X = p[0] - x, Y = p[1] - y, Z = p[2] - z, k0 = len(X / a, Y / b, Z / c), k1 = len(X / (a * a), Y / (b * b), Z / (c * c));
  return k1 < 1e-9 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1;
};
export const capsule = (p, ax, ay, az, bx, by, bz, r1, r2 = r1) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az, X = p[0] - ax, Y = p[1] - ay, Z = p[2] - az;
  const t = clamp((X * dx + Y * dy + Z * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return len(X - dx * t, Y - dy * t, Z - dz * t) - (r1 + (r2 - r1) * t);
};
export const box = (p, x, y, z, a, b, c, r) => {
  const X = Math.abs(p[0] - x) - a + r, Y = Math.abs(p[1] - y) - b + r, Z = Math.abs(p[2] - z) - c + r;
  return len(Math.max(X, 0), Math.max(Y, 0), Math.max(Z, 0)) + Math.min(Math.max(X, Y, Z), 0) - r;
};

/** Mesh sdf(p)=0 inside bounds [x0,y0,z0,x1,y1,z1] with cell size h. */
export function mesh(sdf, b, h) {
  const nx = Math.ceil((b[3] - b[0]) / h) + 1, ny = Math.ceil((b[4] - b[1]) / h) + 1, nz = Math.ceil((b[5] - b[2]) / h) + 1;
  const F = new Float32Array(nx * ny * nz).fill(1), p = [0, 0, 0], S = 4, at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k += S) for (let j = 0; j < ny; j += S) for (let i = 0; i < nx; i += S) { // coarse blocks, refined near the surface
    p[0] = b[0] + (i + S / 2) * h; p[1] = b[1] + (j + S / 2) * h; p[2] = b[2] + (k + S / 2) * h;
    const d = sdf(p), near = Math.abs(d) < h * S * 1.6;
    for (let c = k; c < Math.min(k + S, nz); c++) for (let e = j; e < Math.min(j + S, ny); e++) for (let a = i; a < Math.min(i + S, nx); a++) {
      if (near) { p[0] = b[0] + a * h; p[1] = b[1] + e * h; p[2] = b[2] + c * h; F[at(a, e, c)] = sdf(p); } else F[at(a, e, c)] = d;
    }
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], g = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let c = 0; c < 8; c++) { g[c] = F[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; if (g[c] < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) { const d = c | 1 << a; if (d === c || (m >> c & 1) === (m >> d & 1)) continue; const t = g[c] / (g[c] - g[d]); sx += (c & 1) + (a === 0 ? t : 0); sy += (c >> 1 & 1) + (a === 1 ? t : 0); sz += (c >> 2) + (a === 2 ? t : 0); n++; }
    id[at(i, j, k)] = pos.length / 3; pos.push(b[0] + (i + sx / n) * h, b[1] + (j + sy / n) * h, b[2] + (k + sz / n) * h);
  }
  const quad = (a, b2, c, d, f) => { if (a < 0 || b2 < 0 || c < 0 || d < 0) return; f ? idx.push(a, b2, c, a, c, d) : idx.push(a, c, b2, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = F[at(i, j, k)] < 0;
    if (v !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], v);
    if (v !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], v);
    if (v !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], v);
  }
  const N = new Float32Array(pos.length), e = Math.min(.0025, h * .4);
  for (let i = 0; i < pos.length; i += 3) { // snap onto the true surface, take analytic normals
    for (let it = 0; it < 2; it++) {
      p[0] = pos[i]; p[1] = pos[i + 1]; p[2] = pos[i + 2]; const d = sdf(p); let gx, gy, gz;
      p[0] += e; gx = sdf(p) - d; p[0] -= e; p[1] += e; gy = sdf(p) - d; p[1] -= e; p[2] += e; gz = sdf(p) - d; p[2] -= e;
      const L = len(gx, gy, gz) || 1; gx /= L; gy /= L; gz /= L; N[i] = gx; N[i + 1] = gy; N[i + 2] = gz;
      if (!it) { const s = clamp(d, -h * .5, h * .5); pos[i] -= gx * s; pos[i + 1] -= gy * s; pos[i + 2] -= gz * s; }
    }
  }
  return { pos: new Float32Array(pos), nor: N, idx };
}
