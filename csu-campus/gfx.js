// Procedural PBR texture arrays, the shared "uber" material and a small geometry builder.
import * as T from 'three';

export const L = { plain: 0, brick: 1, ashlar: 2, conc: 3, siding: 4, metal: 5, gravel: 6, shingle: 7, tile: 8, bark: 9,
  fPunch: 10, fTall: 11, fRibbon: 12, fCurtain: 13, fGarage: 14, fHouse: 15, asphalt: 16, paving: 17, grass: 18, rubber: 19, shiny: 20, chrome: 21, soil: 22 };
const N_LAYERS = 23;
// metres covered by one repeat of each material layer
export const SCALE = { 0: 2, 1: 2, 2: 3.2, 3: 4, 4: 1.6, 5: 2.4, 6: 3, 7: 2, 8: 2, 9: 1.2, 16: 3.2, 17: 3, 18: 4, 19: 2, 20: 2, 21: 2, 22: 2 };
export const lin = (hex) => new T.Color(hex);           // THREE.Color is linear internally
export function rng(s) { s = (s >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function noiseField(n, cells, seed, oct = 4) {        // tileable fbm value noise in 0..1
  const out = new Float32Array(n * n); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++, cells *= 2, amp *= .5) {
    if (cells > n / 2) break;
    const r = rng(seed + o * 101), g = new Float32Array(cells * cells).map(() => r()); tot += amp;
    for (let y = 0; y < n; y++) {
      const fy = y / n * cells, y0 = fy | 0, y1 = (y0 + 1) % cells; let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < n; x++) {
        const fx = x / n * cells, x0 = fx | 0, x1 = (x0 + 1) % cells; let tx = fx - x0; tx = tx * tx * (3 - 2 * tx);
        const a = g[y0 * cells + x0], b = g[y0 * cells + x1], c = g[y1 * cells + x0], d = g[y1 * cells + x1];
        out[y * n + x] += amp * (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty);
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

export function buildTextures(renderer, n) {
  const A = new Uint8Array(n * n * 4 * N_LAYERS), B = new Uint8Array(n * n * 4 * N_LAYERS);
  const nA = noiseField(n, 8, 3), nF = noiseField(n, 48, 9, 3), nC = noiseField(n, 4, 21, 5), rs = rng(5);
  const white = new Float32Array(n * n).map(() => rs());
  const H = new Float32Array(n * n);
  // f(u,v,i) -> [r,g,b (sRGB 0..1), tintMask, height, roughness, metal]
  function layer(k, strength, f) {
    const oa = k * n * n * 4, px = new Float32Array(7);
    for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      f((x + .5) / n, (y + .5) / n, i, px); const o = oa + i * 4;
      A[o] = T.MathUtils.clamp(px[0] * 255, 0, 255); A[o + 1] = T.MathUtils.clamp(px[1] * 255, 0, 255); A[o + 2] = T.MathUtils.clamp(px[2] * 255, 0, 255); A[o + 3] = px[3] * 255;
      H[i] = px[4]; B[o + 2] = T.MathUtils.clamp(px[5] * 255, 8, 255); B[o + 3] = px[6] * 255;
    }
    const s = strength * n / 512;
    for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      const dx = (H[y * n + (x + 1) % n] - H[y * n + (x + n - 1) % n]) * s, dy = (H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x]) * s;
      const q = 1 / Math.hypot(dx, dy, 1), o = oa + i * 4; B[o] = (-dx * q * .5 + .5) * 255; B[o + 1] = (-dy * q * .5 + .5) * 255;
    }
  }
  const set = (p, r, g, b, t, h, ro, m = 0) => { p[0] = r; p[1] = g; p[2] = b; p[3] = t; p[4] = h; p[5] = ro; p[6] = m; };
  const grey = (p, v, h, ro, m) => set(p, v, v, v, 1, h, ro, m);
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const edge = (d, w) => Math.min(1, Math.max(0, d / w));

  layer(L.plain, 1, (u, v, i, p) => grey(p, .93 + nF[i] * .07, nF[i] * .3, .74));
  layer(L.brick, 5, (u, v, i, p) => {
    const ry = v * 26, row = ry | 0, bx = u * 8 + (row % 2 ? .5 : 0), c = (bx | 0) % 8, fx = bx - (bx | 0), fy = ry - row;
    const e = Math.min(edge(Math.min(fx, 1 - fx) * .25, .012), edge(Math.min(fy, 1 - fy) * .077, .01));
    const t = .74 + hash(c, row) * .22 + (nF[i] - .5) * .16 + (nA[i] - .5) * .12; const m = .86 + nF[i] * .08;
    const k = e < .6 ? m : t; grey(p, k, e * .8 + nF[i] * .25, .88);
  });
  const courses = [0, .11, .2, .34, .42, .56, .65, .78, .87, 1];
  layer(L.ashlar, 2.6, (u, v, i, p) => {
    let c = 0; while (courses[c + 1] <= v) c++; const h0 = courses[c], h1 = courses[c + 1], nb = 3 + (hash(c, 4) * 4 | 0), off = hash(c, 9), bx = ((u + off) % 1) * nb, b = bx | 0, fx = bx - b;
    const e = Math.min(edge(Math.min(fx, 1 - fx) / nb, .0045), edge(Math.min(v - h0, h1 - v), .0045)), s = hash(c * 7 + b, 3);
    const t = .72 + s * .22 + (nA[i] - .5) * .24 + (nF[i] - .5) * .18;
    if (e < .7) grey(p, .66, 0, .95); else set(p, t * 1.02, t * (.97 + s * .03), t * (.9 + s * .08), 1, .6 + nF[i] * .7 + nC[i] * .5, .9);
  });
  layer(L.conc, 3, (u, v, i, p) => {
    const e = Math.min(edge(Math.min(u, 1 - u), .0035), edge(Math.min(v, 1 - v, Math.abs(v - .5)), .0035)), hx = Math.hypot(((u * 2) % 1) - .12, ((v * 2) % 1) - .2);
    const t = .8 + (nC[i] - .5) * .2 + (nF[i] - .5) * .1 - (1 - e) * .25 - (hx < .012 ? .25 : 0); grey(p, t, e + nF[i] * .22 - (hx < .012 ? .5 : 0), .84);
  });
  layer(L.siding, 5, (u, v, i, p) => { const f = (v * 10) % 1; grey(p, .9 - (f < .1 ? .28 : 0) + (nF[i] - .5) * .05, f < .1 ? 0 : 1 - f * .55, .72); });
  layer(L.metal, 4, (u, v, i, p) => { const f = (u * 6) % 1, r = f < .08 ? 1 : 0; grey(p, .86 + r * .1 + (nC[i] - .5) * .07, r, .42, .55); });
  layer(L.gravel, 5, (u, v, i, p) => grey(p, .62 + white[i] * .3 + (nC[i] - .5) * .25, white[i] * .5 + nF[i], .96));
  layer(L.shingle, 4, (u, v, i, p) => { const ry = v * 14, r = ry | 0, bx = u * 7 + hash(r, 2), b = bx | 0, f = ry - r, g = bx - b; grey(p, .62 + hash(b % 7, r) * .3 + white[i] * .1 - (f < .12 || g < .05 ? .3 : 0), (1 - f) * .8 - (g < .05 ? .5 : 0), .93); });
  layer(L.tile, 7, (u, v, i, p) => { const ry = v * 7, r = ry | 0, f = ry - r, bx = u * 9, g = bx - (bx | 0), c = Math.sin(g * Math.PI); grey(p, .62 + c * .28 + hash(bx | 0, r) * .14 - (f < .1 ? .25 : 0), c * 1.3 + (1 - f) * .7, .8); });
  layer(L.bark, 7, (u, v, i, p) => { const s = Math.abs(Math.sin((u * 9 + nA[i] * 1.6) * Math.PI)); const t = .45 + s * .4 + (nF[i] - .5) * .3; grey(p, t, s + nF[i], .97); });

  // Distance facades: one bay x one storey. tintMask 0 keeps glass and frames their own colour.
  const facade = (k, x0, x1, y0, y1, mull, opts = {}) => layer(k, 4, (u, v, i, p) => {
    const inx = u > x0 && u < x1, iny = v > y0 && v < y1;
    if (inx && iny) {
      if (opts.open) return set(p, .05, .05, .055, 0, 0, 1);
      const gx = (u - x0) / (x1 - x0), gy = (v - y0) / (y1 - y0), fr = Math.min(gx * (x1 - x0), (1 - gx) * (x1 - x0), gy * (y1 - y0), (1 - gy) * (y1 - y0)) < .016 || mull.some((m) => Math.abs(gx - m) * (x1 - x0) < .01);
      if (fr) return set(p, .62, .63, .64, 0, .4, .5);
      const s = .16 + gy * .2; return set(p, s * .78, s * .95, s * 1.12, 0, 0, .1, .8);
    }
    const sill = inx && v <= y0 && v > y0 - .03; grey(p, sill ? .98 : .8 + (nF[i] - .5) * .1 + (nC[i] - .5) * .1 - (v > .985 || v < .012 ? .14 : 0), 1, .87);
  });
  facade(L.fPunch, .22, .78, .26, .8, [.5]); facade(L.fTall, .32, .68, .2, .84, [.5]); facade(L.fRibbon, -.01, 1.01, .32, .78, [0, .5, 1]);
  facade(L.fCurtain, .0, 1, .1, .97, [.5]); facade(L.fGarage, .02, .98, .36, .86, [], { open: true }); facade(L.fHouse, .36, .64, .36, .8, [.5]);

  layer(L.asphalt, 1.1, (u, v, i, p) => { const c = Math.abs(nC[i] - .5) < .006 ? .1 : 0; grey(p, .84 + (white[i] - .5) * .2 + (nA[i] - .5) * .22 - c, white[i] * .5 - c * 3, .93); });
  layer(L.paving, 3, (u, v, i, p) => { const e = Math.min(edge(Math.min((u * 2) % 1, 1 - (u * 2) % 1), .016), edge(Math.min((v * 2) % 1, 1 - (v * 2) % 1), .016)); grey(p, .86 + (nC[i] - .5) * .2 + (white[i] - .5) * .07 - (1 - e) * .3, e + nF[i] * .15, .9); });
  const blade = noiseField(n, 64, 33, 3);
  layer(L.grass, 2.2, (u, v, i, p) => { const t = .74 + (blade[i] - .5) * .5 + (white[i] - .5) * .2 + (nA[i] - .5) * .2; set(p, t * (1 + (nC[i] - .5) * .35), t, t * .92, 1, blade[i] * 1.6, .97); });
  layer(L.rubber, 2, (u, v, i, p) => grey(p, .84 + (white[i] - .5) * .16, white[i] * .4, .9));
  layer(L.shiny, 0, (u, v, i, p) => grey(p, 1, 0, .2, .1));
  layer(L.chrome, 0, (u, v, i, p) => grey(p, 1, 0, .24, .95));
  layer(L.soil, 6, (u, v, i, p) => grey(p, .6 + nF[i] * .4 + (white[i] - .5) * .3, nF[i] * 2 + white[i], 1));

  const mk = (data, srgb) => {
    const t = new T.DataArrayTexture(data, n, n, N_LAYERS); t.format = T.RGBAFormat; t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t;
  };
  return { albedo: mk(A, true), surf: mk(B, false) };
}

export const shared = { uNight: { value: 0 }, uTime: { value: 0 }, uWet: { value: 0 } };

export function uberMaterial(tex, { ground = false, ...opts } = {}) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, ...opts });
  m.onBeforeCompile = (s) => {
    s.uniforms.tA = { value: tex.albedo }; s.uniforms.tN = { value: tex.surf };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float layer; varying float vLayer; varying vec2 vU;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLayer = layer; vU = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray tA, tN; varying float vLayer; varying vec2 vU; vec4 surfT;')
      .replace('#include <color_fragment>', `float lay = floor(vLayer + .5); vec4 alb = texture(tA, vec3(vU, lay)); surfT = texture(tN, vec3(vU, lay));
        ${ground ? `vec3 mac = texture(tA, vec3(vU * .083 + .31, lay)).rgb; vec3 mac2 = texture(tA, vec3(vU * .017, lay)).rgb;
        alb.rgb *= mix(vec3(1.), clamp(mac / .36, .55, 1.6) , .38) * mix(vec3(1.), clamp(mac2 / .36, .5, 1.7), lay == 18. ? .42 : .2);` : ''}
        diffuseColor.rgb = alb.rgb * mix(vec3(1.), vColor, alb.a);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = surfT.b;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = surfT.a;')
      .replace('#include <normal_fragment_maps>', `{ vec3 mn = vec3(surfT.rg * 2. - 1., 0.); mn.z = sqrt(max(.05, 1. - dot(mn.xy, mn.xy)));
        vec3 e1 = dFdx(-vViewPosition), e2 = dFdy(-vViewPosition); vec2 d1 = dFdx(vU), d2 = dFdy(vU); vec3 p2 = cross(e2, normal), p1 = cross(normal, e1);
        vec3 tt = p2 * d1.x + p1 * d2.x, bb = p2 * d1.y + p1 * d2.y; float q = max(dot(tt, tt), dot(bb, bb)); if (q > 1e-14) { q = inversesqrt(q); normal = normalize(tt * q * mn.x + bb * q * mn.y + normal * mn.z); } }`);
  };
  m.customProgramCacheKey = () => 'uber' + ground;
  return m;
}

// Window glass: reflective by day, randomly lit at night ("layer" carries a 0..255 random seed).
export function glassMaterial() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: .07, metalness: .82, envMapIntensity: 1.25 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = shared.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float layer; varying float vLayer; varying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLayer = layer; vU = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; varying float vLayer; varying vec2 vU;')
      .replace('#include <emissivemap_fragment>', `float lit = step(vLayer / 255., .42) * uNight; float warm = fract(vLayer * .137);
        totalEmissiveRadiance += lit * mix(vec3(1., .62, .28), vec3(.85, .92, 1.), step(.7, warm)) * (.55 + .5 * vU.y) * .9;`);
  };
  return m;
}

const _v = new T.Vector3(), _n = new T.Vector3(), _m3 = new T.Matrix3(), _w = new T.Color(1, 1, 1);
export class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.l = []; this.i = []; }
  get count() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, u, v, c, l) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c.r, c.g, c.b); this.l.push(l); return this.count - 1; }
  // a,b,c,d: [x,y,z] counter clockwise; uv rect
  quad(a, b, c, d, n, u0, v0, u1, v1, col, l) {
    const k = this.count; this.v(...a, ...n, u0, v0, col, l); this.v(...b, ...n, u1, v0, col, l); this.v(...c, ...n, u1, v1, col, l); this.v(...d, ...n, u0, v1, col, l);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // flat polygon at height y facing up; rings are [[x,z],...]
  flat(rings, y, col, l, scale = SCALE[l] || 2, down = false) {
    const V = rings.map((r) => r.map((p) => new T.Vector2(p[0], p[1]))); let f;
    try { f = T.ShapeUtils.triangulateShape(V[0], V.slice(1)); } catch { return; }
    const k = this.count, ny = down ? -1 : 1;
    for (const r of rings) for (const p of r) this.v(p[0], y, p[1], 0, ny, 0, p[0] / scale, -p[1] / scale, col, l);
    const P = rings.flat();
    for (const t of f) { const [a, b, c] = t, s = (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]); if ((s > 0) === !down) this.i.push(k + a, k + c, k + b); else this.i.push(k + a, k + b, k + c); }
  }
  add(g, m, col = _w, l = 0, su = 1, sv = su) {
    const k = this.count, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, ly = g.attributes.layer; if (m) _m3.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i); _n.fromBufferAttribute(N, i); if (m) { _v.applyMatrix4(m); _n.applyMatrix3(_m3).normalize(); }
      this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.u.push(U ? U.getX(i) * su : 0, U ? U.getY(i) * sv : 0);
      if (C) this.c.push(C.getX(i) * col.r, C.getY(i) * col.g, C.getZ(i) * col.b); else this.c.push(col.r, col.g, col.b); this.l.push(ly ? ly.getX(i) : l);
    }
    const flip = m && m.determinant() < 0;
    if (g.index) for (let i = 0; i < g.index.count; i += 3) { const a = g.index.getX(i), b = g.index.getX(i + 1), c = g.index.getX(i + 2); this.i.push(k + a, k + (flip ? c : b), k + (flip ? b : c)); }
    else for (let i = 0; i < P.count; i += 3) this.i.push(k + i, k + i + (flip ? 2 : 1), k + i + (flip ? 1 : 2));
    return this;
  }
  box(x, y, z, w, h, d, col, l = 0, ry = 0, rx = 0, rz = 0) { return this.add(BOX, mat(x, y, z, rx, ry, rz, w, h, d), col, l, Math.max(w, d) / (SCALE[l] || 2), h / (SCALE[l] || 2)); }
  cyl(x, y, z, r0, r1, h, col, l = 0, seg = 10, rx = 0, ry = 0, rz = 0) { return this.add(new T.CylinderGeometry(r1, r0, h, seg), mat(x, y, z, rx, ry, rz), col, l); }
  // straight tube between two points
  rod(a, b, r, col, l = 0, seg = 8, r1 = r) { const d = new T.Vector3().subVectors(b, a), len = d.length(); const m = new T.Matrix4().compose(new T.Vector3().addVectors(a, b).multiplyScalar(.5), new T.Quaternion().setFromUnitVectors(UP, d.normalize()), ONE); return this.add(new T.CylinderGeometry(r1, r, len, seg), m, col, l); }
  ball(x, y, z, rx, ry, rz, col, l = 0, a = 12, b = 9) { return this.add(new T.SphereGeometry(1, a, b), mat(x, y, z, 0, 0, 0, rx, ry, rz), col, l); }
  build() {
    const g = new T.BufferGeometry(), n = this.count; if (!n) return null;
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    const N = new Int8Array(n * 3), C = new Uint8Array(n * 3); for (let i = 0; i < n * 3; i++) { N[i] = Math.round(this.n[i] * 127); C[i] = Math.min(255, Math.max(0, Math.round(this.c[i] * 255))); }
    g.setAttribute('normal', new T.BufferAttribute(N, 3, true)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new T.BufferAttribute(C, 3, true));
    g.setAttribute('layer', new T.BufferAttribute(new Uint8Array(this.l), 1)); g.setIndex(n > 65535 ? new T.Uint32BufferAttribute(this.i, 1) : new T.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
const UP = new T.Vector3(0, 1, 0), ONE = new T.Vector3(1, 1, 1), BOX = new T.BoxGeometry(1, 1, 1), _q = new T.Quaternion(), _e = new T.Euler();
export function mat(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { return new T.Matrix4().compose(new T.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), new T.Vector3(sx, sy, sz)); }
export const V3 = (x, y, z) => new T.Vector3(x, y, z);

export function decode(a, k = .1) { const o = []; let x = 0, z = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; o.push([x * k, z * k]); } return o; }

export function textTexture(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
