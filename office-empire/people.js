// Office Empire people: one lofted, skinned low-poly mesh per employee, dressed by floor.
import * as T from "../vendor/three-r170.module.min.js";
import { lit } from "./kit.js";

export const SKIN = [0xf6cfae, 0xe5ae82, 0xc98a5c, 0xa26a43, 0x7a4a2e, 0x52301f];
export const HAIR = [0x1e1a1c, 0x3d2619, 0x6f4226, 0xa8642f, 0xd9b168, 0x8d8b8a, 0xb0432a];
export const HAIRSTYLES = [
  ["Short crop", "Side part", "Curly top", "Buzz cut", "Swept back", "Long & tied"],
  ["Long", "Bob", "Ponytail", "Bun", "Curly", "Pixie", "Headscarf"],
];
export const EXTRAS = [["None", "Glasses", "Beard", "Beard & glasses"], ["None", "Glasses", "Earrings", "Glasses & earrings"]];
const DENIM = 0x36506f, CHARCOAL = 0x2c3138;
// Dress code: [floor][0 male | 1 female]
export const OUTFITS = [
  [
    [{ n: "Polo, jeans & work boots", top: "polo", leg: DENIM, shoe: "boot" }, { n: "Maintenance uniform & work boots", top: "uniform", shoe: "boot" }],
    [{ n: "Polo, jeans & work shoes", top: "polo", leg: DENIM, shoe: "work" }, { n: "Maintenance uniform & work shoes", top: "uniform", shoe: "work" }],
  ],
  [
    [{ n: "Button-down & chinos", top: "shirt", leg: 0xb79b6f, shoe: "casual" }, { n: "Polo & chinos", top: "polo", leg: 0x8c7a5c, shoe: "casual" }],
    [{ n: "Blouse, slacks & flats", top: "blouse", leg: 0x4a4f5e, shoe: "flat" }, { n: "Casual dress & flats", top: "dress", shoe: "flat" }],
  ],
  [
    [{ n: "Blazer, tie & dress pants", top: "blazer", tie: 1, leg: CHARCOAL, shoe: "dress" }, { n: "Blazer, open collar", top: "blazer", leg: 0x4b4a50, shoe: "dress" }, { n: "Button-down, tie & dress pants", top: "shirt", tie: 1, leg: CHARCOAL, shoe: "dress" }],
    [{ n: "Blazer & dress pants", top: "blazer", leg: CHARCOAL, shoe: "flat" }, { n: "Blazer & pencil skirt", top: "blazer", skirt: 0x2f333d, shoe: "heel" }, { n: "Professional dress", top: "sheath", shoe: "heel" }],
  ],
  [
    [{ n: "Tailored suit & tie", top: "suit", tie: 1, shoe: "polished" }, { n: "Three-piece suit & tie", top: "suit", tie: 1, vest: 1, shoe: "polished" }],
    [{ n: "Tailored pantsuit", top: "suit", shoe: "heel" }, { n: "Skirt suit", top: "suit", skirt: 1, shoe: "heel" }, { n: "Formal business dress", top: "sheath", jacket: 1, shoe: "heel" }],
  ],
];
export const TOPS = [
  [0x1f6f78, 0xb5562f, 0x3c5a8a, 0x5b6b3a, 0x6a4470],
  [0xeaf0f4, 0x7fb2d6, 0xc9605a, 0xe0a640, 0x5f9c86, 0x9a86c2],
  [0x34425e, 0x5a4a42, 0x40584f, 0x6b3540, 0x50545c],
  [0x1f2a40, 0x24262b, 0x4a4e57, 0x3c2733, 0x1e3a38],
];
const TIES = [0x9c2f35, 0x2c5a8c, 0x3f7a5c, 0xc28a2c, 0x6b4a86];
const pickOf = (a, i) => a[((i % a.length) + a.length) % a.length];
export const outfitOf = (floor, look) => pickOf(OUTFITS[floor][look.g], look.o);
export const DRESS = ["Casual / uniform", "Business casual", "Business professional", "Executive formal"];

// Bones: parent index and rest position.
const B = [
  [-1, 0, 0.95, 0], [0, 0, 1.12, 0], [1, 0, 1.52, 0.005],
  [1, 0.195, 1.425, 0], [3, 0.228, 1.16, 0], [1, -0.195, 1.425, 0], [5, -0.228, 1.16, 0],
  [0, 0.09, 0.93, 0], [7, 0.096, 0.5, 0], [0, -0.09, 0.93, 0], [9, -0.096, 0.5, 0],
  [8, 0.098, 0.1, 0], [10, -0.098, 0.1, 0],
];
const HC = 1.685;
const shade = (c, k) => new T.Color(c).multiplyScalar(k).getHex();

// Surface classes: roughness, metalness, weave strength
const CLOTH = [0.86, 0, 1], KNIT = [0.93, 0, 1.6], SUIT = [0.7, 0, 0.7], SILK = [0.38, 0, 0.3], SKINM = [0.52, 0, 0], HAIRM = [0.58, 0, 0.9], LEATHER = [0.4, 0, 0], GLOSS = [0.1, 0, 0], GOLD = [0.22, 1, 0];

class Mesh {
  p = []; c = []; si = []; sw = []; idx = [];
  pbr = [];
  k = CLOTH;
  col = new T.Color();
  v(x, y, z, color, w) {
    this.p.push(x, y, z);
    this.col.set(color); this.c.push(this.col.r, this.col.g, this.col.b);
    const b = typeof w === "number" ? [[w, 1]] : w;
    for (let i = 0; i < 4; i++) { this.si.push(b[i]?.[0] ?? 0); this.sw.push(b[i]?.[1] ?? 0); }
    this.pbr.push(...this.k);
    return this.p.length / 3 - 1;
  }
  // rings: {y|z, x, oz, rx, rz, w, c, pow, k(angle)->scale, gap}; axis "y" stands up, "z" runs forward
  loft(rings, n, color, { axis = "y", cap = 3, open = false } = {}) {
    const m = open ? n + 1 : n, start = this.p.length / 3;
    for (const r of rings)
      for (let j = 0; j < m; j++) {
        const gap = r.gap || 0, a = open ? gap + (j / n) * (Math.PI * 2 - 2 * gap) : (j / n) * Math.PI * 2;
        const e = 2 / (r.pow || 2), s = Math.sin(a), q = Math.cos(a), k = r.k ? r.k(a) : 1;
        const u = Math.sign(s) * Math.abs(s) ** e * r.rx * k, v = Math.sign(q) * Math.abs(q) ** e * r.rz * k;
        const w = typeof r.w === "function" ? r.w(u) : r.w, c = typeof r.c === "function" ? r.c(a) : r.c ?? color;
        if (axis === "y") this.v((r.x || 0) + u, r.y, (r.oz || 0) + v, c, w);
        else this.v((r.x || 0) + u, r.y + v, r.z, c, w);
      }
    const last = rings.at(-1), first = rings[0];
    const flip = axis === "y" ? last.y < first.y : last.z > first.z;
    const tri = (a, b, c) => (flip ? this.idx.push(a, c, b) : this.idx.push(a, b, c));
    for (let i = 0; i < rings.length - 1; i++)
      for (let j = 0; j < n; j++) {
        const a = start + i * m + j, b = start + i * m + ((j + 1) % m), c = a + m, d = b + m;
        tri(a, b, d); tri(a, d, c);
      }
    if (open) return;
    const end = (r, at, dir) => {
      const w = typeof r.w === "function" ? r.w(0) : r.w, c = typeof r.c === "function" ? r.c(0) : r.c ?? color;
      const o = axis === "y" ? this.v(r.x || 0, r.y, r.oz || 0, c, w) : this.v(r.x || 0, r.y, r.z, c, w);
      for (let j = 0; j < n; j++) dir ? tri(o, at + ((j + 1) % n), at + j) : tri(o, at + j, at + ((j + 1) % n));
    };
    if (cap & 1) end(first, start, true);
    if (cap & 2) end(last, start + (rings.length - 1) * m, false);
  }
  blob(x, y, z, rx, ry, rz, color, w, n = 8, m = 5) {
    const rings = [];
    for (let i = 0; i <= m; i++) { const a = (i / m) * Math.PI, s = Math.max(0.02, Math.sin(a)); rings.push({ y: y - Math.cos(a) * ry, x, oz: z, rx: rx * s, rz: rz * s, w }); }
    this.loft(rings, n, color);
  }
  box(x, y, z, w, h, d, color, b, ry = 0, rz = 0) {
    const s = this.p.length / 3, cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
      const a = (i * w) / 2, e = (j * h) / 2, f = (k * d) / 2, u = a * cz - e * sz, v = a * sz + e * cz;
      this.v(x + u * cy + f * sy, y + v, z - u * sy + f * cy, color, b);
    }
    for (const [a, b2, c, d2] of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) this.idx.push(s + a, s + b2, s + c, s + a, s + c, s + d2);
  }
  quad(pts, color, b) {
    const s = this.p.length / 3; for (const q of pts) this.v(...q, color, b);
    this.idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  // Smooth across gentle folds, keep hard creases above ~50 degrees.
  done() {
    const { p, idx } = this, F = idx.length / 3, n = p.length / 3, fn = new Float32Array(F * 3), near = Array.from({ length: n }, () => []);
    for (let f = 0; f < F; f++) {
      const [a, b, c] = [idx[f * 3] * 3, idx[f * 3 + 1] * 3, idx[f * 3 + 2] * 3];
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      fn.set([x, y, z], f * 3);
      for (let k = 0; k < 3; k++) near[idx[f * 3 + k]].push(f);
    }
    const P = new Float32Array(F * 9), N = new Float32Array(F * 9), C = new Float32Array(F * 9), M = new Float32Array(F * 9), SI = new Uint16Array(F * 12), SW = new Float32Array(F * 12);
    for (let f = 0; f < F; f++) {
      const ax = fn[f * 3], ay = fn[f * 3 + 1], az = fn[f * 3 + 2], al = Math.hypot(ax, ay, az) || 1;
      for (let k = 0; k < 3; k++) {
        const v = idx[f * 3 + k], o = f * 9 + k * 3; let x = 0, y = 0, z = 0;
        for (const g of near[v]) { const bx = fn[g * 3], by = fn[g * 3 + 1], bz = fn[g * 3 + 2], bl = Math.hypot(bx, by, bz) || 1; if ((ax * bx + ay * by + az * bz) / (al * bl) > 0.62) { x += bx; y += by; z += bz; } }
        const l = Math.hypot(x, y, z) || 1;
        N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l;
        for (let q = 0; q < 3; q++) { P[o + q] = p[v * 3 + q]; C[o + q] = this.c[v * 3 + q]; M[o + q] = this.pbr[v * 3 + q]; }
        for (let q = 0; q < 4; q++) { SI[f * 12 + k * 4 + q] = this.si[v * 4 + q]; SW[f * 12 + k * 4 + q] = this.sw[v * 4 + q]; }
      }
    }
    const g = new T.BufferGeometry(), add = (k, a, s) => g.setAttribute(k, new T.BufferAttribute(a, s));
    add("position", P, 3); add("normal", N, 3); add("color", C, 3); add("pbr", M, 3); add("skinIndex", SI, 4); add("skinWeight", SW, 4);
    return g;
  }
}

const mix = (a, b, t) => a + (b - a) * t;
const headRings = (f) => [
  [-0.17, 0.035, 0.035, 0.045], [-0.15, f ? 0.058 : 0.072, 0.065, 0.032], [-0.1, f ? 0.094 : 0.108, 0.1, 0.016],
  [-0.04, 0.12, 0.126, 0.006], [0.03, 0.13, 0.142, 0], [0.09, 0.128, 0.144, -0.004], [0.14, 0.1, 0.116, -0.006], [0.172, 0.05, 0.06, -0.006],
];
function headR(f, y) {
  const r = headRings(f);
  if (y <= r[0][0]) return r[0]; if (y >= r.at(-1)[0]) return r.at(-1);
  for (let i = 1; i < r.length; i++) if (y <= r[i][0]) { const t = (y - r[i - 1][0]) / (r[i][0] - r[i - 1][0]); return r[i].map((v, k) => mix(r[i - 1][k], v, t)); }
}
// Hair is a shell from crown to hairline; the hairline height varies around the head.
function hairShell(m, f, color, { front = 0.085, side = -0.01, back = -0.12, thick = 0.018, lift = 0.02, flare = 0, part = 0, wave = 0 }) {
  const n = 20, rows = 8, start = m.p.length / 3, top = 0.178 + lift;
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2, q = Math.cos(a), fr = Math.max(0, (q - 0.25) / 0.75) ** 0.45, bk = Math.max(0, (-q + 0.15) / 1.15) ** 0.6;
      let line = q > 0.25 ? mix(side, front + part * Math.sin(a) * 0.05, fr) : mix(side, back, bk);
      const t = i / rows, y = top - (top - line) * (1 - Math.cos(t * Math.PI * 0.5)) ** (line < -0.15 ? 1 : 0.9);
      const r = headR(f, Math.max(Math.min(y, 0.165), -0.02)), crown = Math.min(1, Math.sin(Math.min(1, t * 2.1) * Math.PI * 0.5) + 0.02);
      const tuck = y > 0.12 ? crown : 1, k = thick + flare * Math.max(0, -y) + wave * Math.sin(j * 2.7 + i * 1.9) + lift * 0.5 * Math.max(0, 1 - t * 1.4);
      m.v(Math.sin(a) * (Math.max(r[1], 0.09) + k) * tuck, HC + y, r[3] + q * (Math.max(r[2], 0.1) + k) * tuck, shade(color, 0.86 + 0.28 * ((j * 7 + i * 3) % 5) / 5), 2);
    }
  for (let i = 0; i < rows; i++) for (let j = 0; j < n; j++) {
    const a = start + i * n + j, b = start + i * n + ((j + 1) % n);
    m.idx.push(a, a + n, b + n, a, b + n, b);
  }
}
function hair(m, l) {
  const c = HAIR[l.hc % HAIR.length], s = l.h % HAIRSTYLES[l.g].length, f = l.g;
  const curls = (pts) => pts.forEach(([x, y, z, r], i) => m.blob(x * (1 + (i % 3) * 0.03), HC + y, z, r * 0.9, r * 0.78, r * 0.9, shade(c, 0.78 + (i % 5) * 0.09), 2, 7, 4));
  if (!f) {
    if (s === 0) hairShell(m, 0, c, { lift: 0.018 });
    if (s === 1) { hairShell(m, 0, c, { lift: 0.035, part: 1, front: 0.09 }); m.box(-0.03, HC + 0.155, 0.1, 0.17, 0.05, 0.08, shade(c, 1.15), 2, 0, 0.14); }
    if (s === 2) { hairShell(m, 0, c, { lift: 0.01 }); const a = []; for (let i = 0; i < 34; i++) { const t = i * 2.4, r = 0.02 + 0.105 * Math.sqrt(i / 34); a.push([Math.sin(t) * r, 0.205 - r * r * 5.2, Math.cos(t) * r * 1.12 + 0.005, 0.039]); } curls(a); }
    if (s === 3) hairShell(m, 0, c, { thick: 0.011, lift: 0.01, front: 0.1 });
    if (s === 4) { hairShell(m, 0, c, { lift: 0.045, front: 0.115, back: -0.15, thick: 0.02 }); }
    if (s === 5) { hairShell(m, 0, c, { lift: 0.015, front: 0.11 }); m.blob(0, HC + 0.07, -0.19, 0.05, 0.05, 0.05, c, 2); m.loft([{ y: HC + 0.05, oz: -0.2, rx: 0.028, rz: 0.026, w: 2 }, { y: HC - 0.07, oz: -0.205, rx: 0.036, rz: 0.03, w: 2 }, { y: HC - 0.17, oz: -0.18, rx: 0.012, rz: 0.012, w: 2 }], 7, c); }
  } else {
    if (s === 0) { hairShell(m, 1, c, { side: -0.2, back: -0.33, thick: 0.022, lift: 0.022, part: 1 }); }
    if (s === 1) { hairShell(m, 1, c, { side: -0.13, back: -0.16, thick: 0.028, flare: 0.1, front: 0.075 }); }
    if (s === 2) { hairShell(m, 1, c, { side: 0.0, back: -0.08, front: 0.1 }); m.blob(0, HC + 0.1, -0.165, 0.035, 0.035, 0.03, 0x8a3d4f, 2); m.loft([{ y: HC + 0.13, oz: -0.19, rx: 0.02, rz: 0.02, w: 2 }, { y: HC + 0.07, oz: -0.23, rx: 0.045, rz: 0.04, w: 2 }, { y: HC - 0.1, oz: -0.225, rx: 0.048, rz: 0.04, w: 2 }, { y: HC - 0.27, oz: -0.19, rx: 0.014, rz: 0.014, w: 2 }], 8, c); }
    if (s === 3) { hairShell(m, 1, c, { side: 0.0, back: -0.09, front: 0.1 }); m.blob(0, HC + 0.185, -0.09, 0.07, 0.06, 0.07, shade(c, 1.1), 2, 9, 6); }
    if (s === 4) { hairShell(m, 1, c, { side: -0.08, back: -0.15, lift: 0.02 }); const a = []; for (let i = 0; i < 64; i++) { const y = 0.21 - i * 0.0066, t = i * 2.4, k = y > 0.1 ? 0.075 + (0.21 - y) * 0.7 : 0.15; const z = Math.cos(t) * k - 0.02; if (z > 0.06 && y < 0.11) continue; a.push([Math.sin(t) * k, y, z, 0.043]); } curls(a); }
    if (s === 5) hairShell(m, 1, c, { lift: 0.03, side: -0.03, back: -0.1, part: -1, front: 0.07 });
    if (s === 6) {
      const k = pickOf([0x3c6e71, 0x7a4b6b, 0x2f4a73, 0xb98a58], l.c);
      hairShell(m, 1, k, { side: -0.19, back: -0.24, front: 0.1, thick: 0.02, lift: 0.012 });
      m.loft([{ y: 1.42, rx: 0.13, rz: 0.1, w: 1 }, { y: 1.5, rx: 0.1, rz: 0.095, oz: 0.008, w: [[1, 0.5], [2, 0.5]] }, { y: 1.545, rx: 0.085, rz: 0.09, oz: 0.012, w: 2 }], 12, k);
    }
  }
}

export function buildGeometry(look, floor, role = -1) {
  const f = look.g, o = outfitOf(floor, look), m = new Mesh(), skin = SKIN[look.s % SKIN.length];
  const top = pickOf(TOPS[floor], look.c), tie = pickOf(TIES, look.c + 1), suit = o.top === "suit", blazer = o.top === "blazer" || suit;
  const white = pickOf([0xf5f3ec, 0xdbe7f2, 0xf1e6ea], look.c);
  const isDress = o.top === "dress" || o.top === "sheath", shirt = blazer ? white : o.top === "shirt" || o.top === "blouse" ? (floor === 2 ? white : top) : top;
  const leg = suit || o.top === "uniform" ? (suit ? shade(top, 0.96) : top) : o.leg, skirt = isDress ? top : o.skirt === 1 ? top : o.skirt;
  const chef = role >= 64 && role <= 67;
  // Torso
  const body = suit || blazer ? SUIT : o.top === "polo" ? KNIT : o.top === "blouse" ? SILK : CLOTH;
  m.k = blazer ? CLOTH : body;
  const T0 = f
    ? [[0.9, 0.158, 0.118], [0.97, 0.16, 0.115], [1.04, 0.136, 0.1], [1.11, 0.122, 0.093], [1.2, 0.14, 0.108], [1.28, 0.158, 0.122], [1.35, 0.166, 0.108], [1.405, 0.156, 0.094], [1.445, 0.125, 0.08], [1.475, 0.078, 0.066], [1.5, 0.054, 0.055]]
    : [[0.9, 0.152, 0.112], [0.97, 0.158, 0.113], [1.04, 0.154, 0.11], [1.11, 0.157, 0.109], [1.2, 0.176, 0.118], [1.28, 0.192, 0.126], [1.35, 0.2, 0.118], [1.41, 0.19, 0.102], [1.455, 0.15, 0.088], [1.487, 0.094, 0.074], [1.512, 0.066, 0.064]];
  const wT = (y) => { const t = Math.min(1, Math.max(0, (y - 0.95) / 0.2)); return [[0, 1 - t], [1, t]]; };
  const ring = ([y, rx, rz], g = 0, ex = {}) => ({ y, rx: rx + g, rz: rz + g, w: wT(y), pow: 2.35, ...ex });
  m.loft(T0.map((r) => ring(r, 0, { c: r[0] < 1.0 && !isDress && leg ? leg : shirt })), 16, shirt);
  // Neck & head
  m.k = SKINM;
  m.loft([{ y: 1.45, rx: f ? 0.052 : 0.064, rz: f ? 0.05 : 0.062, w: 1 }, { y: 1.52, rx: f ? 0.046 : 0.058, rz: f ? 0.048 : 0.058, oz: 0.004, w: [[1, 0.5], [2, 0.5]] }, { y: 1.58, rx: f ? 0.048 : 0.06, rz: 0.06, oz: 0.01, w: 2 }], 10, skin);
  m.loft(headRings(f).map(([y, rx, rz, oz]) => ({ y: HC + y, rx, rz, oz, w: 2, pow: 2.25 })), 16, skin);
  for (const s of [-1, 1]) {
    m.blob(s * 0.131, HC - 0.005, -0.005, 0.016, 0.034, 0.024, shade(skin, 0.93), 2, 6, 4);
    m.k = GLOSS;
    m.blob(s * 0.048, HC + 0.014, 0.125, 0.024, 0.0195, 0.014, 0xfdfbf6, 2, 8, 4);
    m.blob(s * 0.046, HC + 0.013, 0.134, 0.012, 0.0145, 0.0085, pickOf([0x33221a, 0x3f5d44, 0x35567a, 0x4a3020], look.s * 3 + look.hc), 2, 7, 4);
    m.k = SKINM;
    if (f) m.box(s * 0.05, HC + 0.034, 0.135, 0.05, 0.007, 0.014, 0x1c1516, 2, s * 0.35, s * -0.1);
    m.box(s * 0.05, HC + (f ? 0.058 : 0.053), 0.136, 0.05, f ? 0.007 : 0.013, 0.014, shade(HAIR[look.hc % HAIR.length], 0.75), 2, s * 0.32, s * -0.12);
  }
  const nz = HC - 0.035;
  m.loft([{ y: nz - 0.008, rx: 0.019, rz: 0.021, oz: 0.14, w: 2 }, { y: nz + 0.01, rx: 0.013, rz: 0.017, oz: 0.14, w: 2 }, { y: nz + 0.045, rx: 0.008, rz: 0.008, oz: 0.137, w: 2 }], 6, shade(skin, 0.97));
  m.box(0, HC - 0.087, 0.118, f ? 0.05 : 0.054, 0.008, 0.012, f ? 0xa8434a : shade(skin, 0.58), 2);
  for (const s of [-1, 1]) m.box(s * (f ? 0.027 : 0.029), HC - 0.083, 0.114, 0.014, 0.007, 0.012, f ? 0xa8434a : shade(skin, 0.58), 2, 0, s * 0.7);
  m.box(0, HC - 0.096, 0.114, f ? 0.036 : 0.034, 0.01, 0.014, f ? 0xc45a5e : shade(skin, 0.84), 2);
  m.k = f && look.h % 7 === 6 ? SILK : HAIRM;
  hair(m, look);
  m.k = GLOSS;
  const extra = look.x % 4;
  if (extra === 1 || extra === 3) for (const s of [-1, 1]) {
    const q = 8; for (let i = 0; i < q; i++) {
      const a = (i / q) * 6.283, b = ((i + 1) / q) * 6.283, R = 0.035, e = 0.028, X = s * 0.049, Y = HC + 0.012, z = 0.153, W = 1.12;
      m.quad([[X + Math.cos(a) * e * W, Y + Math.sin(a) * e, z], [X + Math.cos(a) * R * W, Y + Math.sin(a) * R, z], [X + Math.cos(b) * R * W, Y + Math.sin(b) * R, z], [X + Math.cos(b) * e * W, Y + Math.sin(b) * e, z]], 0x22262c, 2);
    }
    m.box(s * 0.112, HC + 0.02, 0.075, 0.006, 0.007, 0.16, 0x22262c, 2, s * -0.24);
    if (s > 0) m.box(0, HC + 0.018, 0.154, 0.024, 0.006, 0.005, 0x22262c, 2);
  }
  m.k = HAIRM;
  if (!f && extra >= 2) {
    const c = HAIR[look.hc % HAIR.length];
    m.loft([[-0.182, 0.045, 0.05, 0.05], [-0.155, 0.08, 0.078, 0.034], [-0.1, 0.116, 0.109, 0.016], [-0.045, 0.124, 0.1, 0.004]].map(([y, rx, rz, oz]) => ({ y: HC + y, rx, rz, oz, w: 2, pow: 2.25 })), 14, c, { cap: 1 });
    m.box(0, HC - 0.066, 0.133, 0.074, 0.016, 0.016, c, 2);
  }
  m.k = GOLD;
  if (f && extra >= 2) for (const s of [-1, 1]) m.blob(s * 0.136, HC - 0.052, 0, 0.009, 0.014, 0.009, 0xf0c35e, 2, 6, 4);

  // Arms and hands
  const short = (o.top === "polo" || o.top === "dress") && !chef, sleeve = blazer || o.jacket ? top : chef ? 0xf4f1e8 : shirt;
  const fat = (blazer || o.jacket ? 0.009 : 0) + (f ? -0.006 : 0.002);
  for (const s of [1, -1]) {
    const u = s > 0 ? 3 : 5, e = u + 1, X = (t) => s * t, blend = [[u, 0.5], [e, 0.5]];
    const arm = [[1.436, 0.168, 0.02, 1], [1.424, 0.178, 0.042, 1], [1.385, 0.192, 0.057, [[1, 0.3], [u, 0.7]]], [1.3, 0.206, 0.053, u], [1.24, 0.22, 0.05, u], [1.19, 0.226, 0.047, u], [1.16, 0.228, 0.046, blend], [1.13, 0.23, 0.045, e], [1.03, 0.238, 0.04, e], [0.935, 0.244, 0.034, e]];
    m.k = body;
    const cut = short ? 5 : 10;
    m.loft(arm.slice(0, cut).map(([y, x, r, w]) => ({ y, x: X(x), rx: r + fat, rz: r + fat + 0.004, w })), 10, sleeve);
    if (short) m.k = SKINM;
    if (short) m.loft(arm.slice(4).map(([y, x, r, w]) => ({ y, x: X(x), rx: r - 0.008 + fat, rz: r - 0.006 + fat, w })), 10, skin);
    else if (blazer || o.jacket || o.top === "shirt") m.loft([{ y: 0.945, x: X(0.243), rx: 0.036 + fat * 0.6, rz: 0.038 + fat * 0.6, w: e }, { y: 0.915, x: X(0.245), rx: 0.035, rz: 0.037, w: e }], 9, blazer || o.jacket ? white : shade(shirt, 0.9));
    m.k = SKINM;
    m.loft([{ y: 0.94, x: X(0.244), rx: 0.022, rz: 0.026, w: e }, { y: 0.89, x: X(0.247), rx: 0.021, rz: 0.036, oz: 0.004, w: e }, { y: 0.84, x: X(0.246), rx: 0.019, rz: 0.035, oz: 0.008, w: e }, { y: 0.795, x: X(0.238), rx: 0.012, rz: 0.024, oz: 0.012, w: e }], 8, skin);
    m.loft([{ y: 0.9, x: X(0.236), rx: 0.01, rz: 0.011, oz: 0.034, w: e }, { y: 0.855, x: X(0.226), rx: 0.009, rz: 0.01, oz: 0.05, w: e }], 6, skin);
    m.k = GOLD;
    if (s > 0 && floor > 1) m.loft([{ y: 0.925, x: X(0.245), rx: 0.031, rz: 0.034, w: e }, { y: 0.905, x: X(0.246), rx: 0.031, rz: 0.035, w: e }], 9, floor === 3 ? 0xd9b45a : 0x2a2d33);
  }

  // Legs, skirt and shoes
  const bare = skirt != null, stocking = floor > 1 ? shade(skin, 0.82) : skin;
  const shoeC = { boot: 0x8a5a31, work: 0x3b3f45, casual: 0x6d452b, flat: pickOf([0x2c2b31, 0x8a5a4a, 0x3a4763], look.c), dress: 0x2a2220, polished: 0x141214, heel: 0x1d1a20 }[o.shoe];
  for (const s of [1, -1]) {
    const t = s > 0 ? 7 : 9, k = t + 1, ft = s > 0 ? 11 : 12, c = bare ? stocking : leg, wide = bare ? -0.014 : 0.003;
    m.k = bare ? SKINM : body === KNIT ? CLOTH : body;
    m.loft([[0.99, 0.078, 0.074, 0.09, [[0, 1]]], [0.9, 0.084, 0.082, 0.096, [[0, 0.4], [t, 0.6]]], [0.78, 0.09, 0.078, 0.086, t], [0.64, 0.093, 0.068, 0.074, t], [0.55, 0.095, 0.061, 0.066, t], [0.5, 0.096, 0.059, 0.063, [[t, 0.5], [k, 0.5]]], [0.45, 0.096, 0.057, 0.061, k], [0.34, 0.097, 0.056, 0.064, k, -0.008], [0.2, 0.098, 0.047, 0.05, k], [bare ? 0.06 : 0.085, 0.098, bare ? 0.041 : 0.053, bare ? 0.046 : 0.06, k]].map(([y, x, rx, rz, w, oz]) => ({ y, x: s * x, rx: rx + wide, rz: rz + wide, oz, w })), 11, c);
    m.k = o.shoe === "polished" || o.shoe === "heel" ? [0.14, 0, 0] : LEATHER;
    const sx = s * 0.099, heel = o.shoe === "heel" ? 0.035 : 0, lo = o.shoe === "flat" || o.shoe === "heel";
    const H = o.shoe === "boot" ? 0.05 : lo ? 0.032 : 0.04, wd = lo ? 0.9 : o.shoe === "boot" ? 1.16 : 1;
    m.loft([[-0.075, 0.03, 0.8], [-0.055, 0.042, 1], [0.02, 0.044, 1], [0.09, 0.048, 0.8], [0.145, 0.04, 0.6], [0.172, 0.02, 0.35]].map(([z, r, h], i) => ({ z, x: sx, y: 0.018 + H * h * 0.75 + heel * Math.max(0, 1 - i * 0.3), rx: r * wd, rz: H * h, w: ft, pow: 2.6 })), 10, shoeC, { axis: "z" });
    if (!lo) { m.box(sx, 0.01, 0.042, 0.084 * wd, 0.02, 0.215, o.shoe === "boot" || o.shoe === "work" ? 0x1c1d1f : shade(shoeC, 0.6), ft); }
    if (heel) m.box(sx, 0.024, -0.052, 0.026, 0.05, 0.026, shoeC, ft);
    if (o.shoe === "boot") { m.loft([{ y: 0.06, x: sx, rx: 0.056, rz: 0.066, w: ft }, { y: 0.17, x: sx, rx: 0.06, rz: 0.066, w: [[ft, 0.4], [k, 0.6]] }], 10, shoeC); m.box(sx, 0.09, 0.075, 0.03, 0.05, 0.02, 0xe6d9b8, ft); }
  }
  m.k = body;
  if (bare) {
    const hem = o.top === "dress" ? 0.5 : 0.54, flare = o.top === "dress" ? 0.09 : 0, R = [];
    for (let i = 0; i <= 6; i++) {
      const q = i / 6, y = mix(1.06, hem, q), base = i < 1 ? [0.14, 0.104] : i < 2 ? [0.16, 0.118] : [0.17, 0.126];
      const tw = Math.min(1, Math.max(0, (0.98 - y) / 0.16));
      R.push({ y, rx: base[0] + flare * q * q + 0.004 - (flare ? 0 : 0.014 * q), rz: base[1] + flare * q * q * 0.8 + 0.004 - (flare ? 0 : 0.012 * q), pow: 2.3, k: flare ? (a) => 1 + 0.03 * q * Math.sin(a * 8) : undefined, w: (u) => { const z = Math.min(1, Math.max(0, 0.5 + u * 4.5)); return [[0, 1 - tw], [7, tw * z], [9, tw * (1 - z)]]; } });
    }
    m.loft(R, 18, skirt);
  }

  // Jacket, lapels, tie and collar
  const jacket = blazer || o.jacket;
  if (jacket) {
    const J = T0.filter((r) => r[0] > 0.95 && r[0] < 1.49), g = 0.015;
    const rows = [[f ? 0.9 : 0.86, T0[1][1] + (f ? 0.006 : 0.004), T0[1][2] + 0.006], ...J].map((r) => {
      const y = r[0], gap = y > 1.14 ? 0.08 + (y - 1.14) * 1.55 : 0.07 + Math.max(0, 1.08 - y) * 0.7;
      return ring(r, g, { gap, w: y < 0.95 ? [[0, 1]] : wT(y) });
    });
    m.loft(rows, 18, top, { open: true });
    for (const s of [-1, 1]) {
      const edge = (y, d) => { const r = T0.reduce((a, b) => (Math.abs(b[0] - y) < Math.abs(a[0] - y) ? b : a)), gp = y > 1.14 ? 0.08 + (y - 1.14) * 1.55 : 0.07, a = gp + d, e = 2 / 2.35; return [s * Math.sin(a) ** e * (r[1] + g + 0.007), y, Math.abs(Math.cos(a)) ** e * (r[2] + g + 0.007)]; };
      const lap = [edge(1.14, 0), edge(1.14, 0.06), edge(1.34, 0.36), edge(1.3, 0.02)], up = [edge(1.3, 0.0), edge(1.35, 0.3), edge(1.43, 0.12), edge(1.43, -0.06)];
      m.quad(s > 0 ? lap : lap.reverse(), shade(top, suit ? 1.35 : 1.25), 1); m.quad(s > 0 ? up : up.reverse(), shade(top, 1.15), 1);
      m.box(s * 0.1, 1.02, T0[2][2] + 0.008, 0.07, 0.014, 0.012, shade(top, 0.75), 1, s * 0.5);
    }
    m.k = GOLD;
    m.blob(0.012, 1.125, T0[3][2] + g + 0.008, 0.008, 0.008, 0.005, 0xc9b17a, 1, 6, 3);
    m.k = SILK;
    if (!f) m.box(0.105, 1.3, 0.125, 0.045, 0.02, 0.012, o.tie ? tie : 0xf3f0e6, 1, 0.55);
  }
  m.k = body;
  if (o.vest) m.loft(T0.filter((r) => r[0] > 1 && r[0] < 1.3).map((r) => ring(r, 0.006, { gap: r[0] > 1.25 ? 0.25 : 0.02 })), 16, shade(top, 1.4), { open: true });
  const collar = !f ? o.top !== "uniform" : o.top === "polo" || o.top === "blouse" || blazer, cc = blazer ? white : shade(shirt, o.top === "polo" ? 0.8 : 1.06);
  if (collar || o.top === "uniform") {
    const cy = f ? 1.478 : 1.492, r = f ? 0.06 : 0.072;
    m.loft([{ y: cy - 0.022, rx: r + 0.018, rz: r + 0.016, oz: 0.004, w: 1, gap: 0.34 }, { y: cy + 0.024, rx: r, rz: r, oz: 0.002, w: 1, gap: 0.2 }], 12, cc, { open: true });
    for (const s of [-1, 1]) { const q = [[s * 0.012, cy + 0.016, r + 0.008], [s * 0.05, cy + 0.02, r * 0.72], [s * 0.066, cy - 0.032, r + 0.022], [s * 0.026, cy - 0.052, r + 0.034]]; m.quad(s < 0 ? q : q.reverse(), cc, 1); }
  }
  m.k = SILK;
  if (o.tie && !f) {
    const z = (y) => T0.reduce((a, b) => (Math.abs(b[0] - y) < Math.abs(a[0] - y) ? b : a))[2] + 0.011;
    m.box(0, 1.463, 0.088, 0.036, 0.034, 0.024, shade(tie, 0.85), 1);
    m.loft([{ y: 1.05, rx: 0.006, rz: 0.005, oz: z(1.05), w: 1 }, { y: 1.09, rx: 0.033, rz: 0.006, oz: z(1.11), w: 1 }, { y: 1.28, rx: 0.026, rz: 0.006, oz: z(1.28), w: 1 }, { y: 1.44, rx: 0.014, rz: 0.008, oz: 0.096, w: 1 }], 6, tie);
  }
  if (o.top === "shirt" || o.top === "uniform" || o.top === "blouse") for (let i = 0; i < 5; i++) { const y = 1.06 + i * 0.075, r = T0.reduce((a, b) => (Math.abs(b[0] - y) < Math.abs(a[0] - y) ? b : a)); m.blob(0, y, r[2] + 0.004, 0.006, 0.006, 0.004, shade(shirt, 0.65), 1, 5, 3); }
  if (o.top === "blouse") m.box(0, 1.43, 0.095, 0.05, 0.03, 0.018, shade(shirt, 0.85), 1, 0, 0.2);
  m.k = LEATHER;
  if (!bare && o.top !== "uniform") { m.loft([ring([0.985, 0.16, 0.117], 0.004), ring([1.015, 0.158, 0.115], 0.004)], 14, 0x2b2320); m.box(0, 1, 0.124, 0.035, 0.03, 0.012, 0xc8b070, 0); }
  m.k = CLOTH;
  if (isDress) { m.loft([ring([1.06, 0.136, 0.1], 0.006), ring([1.095, 0.126, 0.095], 0.006)], 14, shade(top, 0.6)); m.loft([ring([1.455, 0.11, 0.078], 0.004, { w: 1 }), ring([1.478, 0.085, 0.068], 0.004, { w: 1 })], 14, floor === 3 ? 0xe9dfc8 : shade(top, 1.25)); }
  if (o.top === "uniform") {
    m.loft([ring([1.19, 0.18, 0.12], 0.004), ring([1.225, f ? 0.15 : 0.188, 0.125], 0.004)], 14, 0xe8e26a);
    m.loft([ring([0.975, 0.166, 0.122], 0.008), ring([1.03, 0.16, 0.118], 0.008)], 14, 0x6a4a2c);
    m.box(0.15, 0.95, 0.06, 0.05, 0.11, 0.08, 0x8a6238, 0); m.box(-0.155, 0.96, 0.02, 0.04, 0.09, 0.09, 0x8a6238, 0); m.box(0.155, 1.03, 0.06, 0.02, 0.1, 0.02, 0xc43d2c, 0);
    for (const s of [-1, 1]) m.box(s * 0.085, 1.31, 0.122, 0.07, 0.05, 0.012, shade(top, 0.8), 1, s * 0.3);
  }
  // Staff badge on a lanyard (on the belt for facilities)
  m.k = SILK;
  if (floor) {
    const z = jacket ? 0.152 : f ? 0.138 : 0.148;
    for (const s of [-1, 1]) { const q = [[s * 0.06, 1.455, f ? 0.084 : 0.1], [s * 0.074, 1.45, f ? 0.08 : 0.095], [s * 0.014, 1.235, z + 0.004], [s * 0.002, 1.235, z + 0.004]]; m.quad(s < 0 ? q : q.reverse(), pickOf([0x2b7a6c, 0x3a6aa6, 0xb2652d, 0x6d5596], floor), 1); }
    m.box(0, 1.2, z + 0.006, 0.05, 0.072, 0.006, 0xfafaf5, 1); m.box(0, 1.212, z + 0.01, 0.028, 0.028, 0.004, skin, 1); m.box(0, 1.18, z + 0.01, 0.036, 0.008, 0.004, 0x2b7a6c, 1);
  } else m.box(-0.1, 0.93, 0.118, 0.045, 0.065, 0.008, 0xfafaf5, 0);
  m.k = CLOTH;
  if (chef) {
    m.loft([0.78, 0.9, 1.0, 1.1, 1.2, 1.32].map((y) => { const r = T0.reduce((a, b) => (Math.abs(b[0] - y) < Math.abs(a[0] - y) ? b : a)); return { y, rx: r[1] + 0.014, rz: r[2] + 0.016, pow: 2.35, gap: 0, w: y < 0.95 ? 0 : wT(y), a: 1 }; }), 16, role === 64 ? 0xf6f3ea : 0x93452f, { open: true });
    if (role === 64) { m.loft([{ y: HC + 0.1, rx: 0.145, rz: 0.158, w: 2 }, { y: HC + 0.19, rx: 0.14, rz: 0.152, w: 2 }], 14, 0xffffff); m.blob(0, HC + 0.27, -0.005, 0.185, 0.1, 0.19, 0xfaf8f2, 2, 12, 6); }
    else { m.loft([{ y: HC + 0.1, rx: 0.147, rz: 0.16, w: 2 }, { y: HC + 0.18, rx: 0.142, rz: 0.152, w: 2 }, { y: HC + 0.215, rx: 0.08, rz: 0.09, w: 2 }], 14, 0x93452f); m.box(0, HC + 0.105, 0.2, 0.17, 0.012, 0.12, 0x7c3826, 2); }
  } else if (o.top === "uniform" && !(f && look.h === 6)) {
    m.loft([{ y: HC + 0.095, rx: 0.15, rz: 0.164, w: 2 }, { y: HC + 0.17, rx: 0.14, rz: 0.152, w: 2 }, { y: HC + 0.222, rx: 0.07, rz: 0.08, w: 2 }], 14, shade(top, 0.8)); m.box(0, HC + 0.105, 0.205, 0.17, 0.012, 0.13, shade(top, 0.65), 2);
  }
  return m.done();
}

const mat = lit(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }), { person: true });
export class Figure {
  constructor(look, floor, role) {
    this.bones = B.map(() => new T.Bone());
    B.forEach(([p, x, y, z], i) => {
      const q = p < 0 ? [0, 0, 0, 0] : B[p];
      this.bones[i].position.set(x - q[1], y - q[2], z - q[3]);
      if (p >= 0) this.bones[p].add(this.bones[i]);
    });
    this.root = new T.Group();
    this.skeleton = new T.Skeleton(this.bones);
    this.dress(look, floor, role);
  }
  dress(look, floor, role) {
    const key = JSON.stringify([look, floor, role >= 64 && role < 68 ? role : 0]);
    if (key === this.key) return this;
    this.key = key; this.look = look;
    if (this.mesh) { this.root.remove(this.mesh); this.mesh.geometry.dispose(); }
    this.pose({});
    this.root.updateMatrixWorld(true);
    const saved = this.root.matrixWorld.clone();
    this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0); this.root.scale.setScalar(1);
    this.mesh = new T.SkinnedMesh(buildGeometry(look, floor, role), mat);
    this.mesh.add(this.bones[0]); this.root.add(this.mesh); this.root.updateMatrixWorld(true);
    this.skeleton.calculateInverses(); this.mesh.bind(this.skeleton, this.mesh.matrixWorld);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    saved.decompose(this.root.position, this.root.quaternion, this.root.scale);
    this.root.scale.setScalar((look.g ? 1.03 : 1.085) + ((look.s * 7 + look.hc * 5 + look.h) % 5) * 0.008);
    return this;
  }
  // kind: stand | walk | run | sit | eat | talk | drive | carry
  pose({ kind = "stand", t = 0, w = 0 }) {
    const b = this.bones, set = (i, x, y = 0, z = 0) => b[i].rotation.set(x, y, z);
    b[0].position.y = B[0][2]; b[0].position.z = 0;
    for (let i = 0; i < b.length; i++) set(i, 0);
    const breath = Math.sin(t * 1.7) * 0.012;
    if (kind === "walk" || kind === "run" || kind === "carry") {
      const k = kind === "run" ? 0.85 : 0.55, s = Math.sin(w), c = Math.cos(w);
      b[0].position.y = B[0][2] - 0.022 + 0.028 * Math.abs(c);
      set(0, kind === "run" ? 0.1 : 0.03, s * 0.07); set(1, 0.02, -s * 0.14); set(2, 0, s * 0.06);
      set(7, -s * k); set(9, s * k);
      set(8, Math.max(0, c) * k * 1.35 + 0.05); set(10, Math.max(0, -c) * k * 1.35 + 0.05);
      set(11, s * 0.2); set(12, -s * 0.2);
      if (kind === "carry") { set(3, -0.75, 0, 0.05); set(5, -0.75, 0, -0.05); set(4, -0.75); set(6, -0.75); }
      else { set(3, s * k * 0.85, 0, 0.07); set(5, -s * k * 0.85, 0, -0.07); set(4, -0.25 - Math.max(0, -s) * 0.45); set(6, -0.25 - Math.max(0, s) * 0.45); }
    } else if (kind === "sit" || kind === "eat" || kind === "drive") {
      b[0].position.y = 0.665; b[0].position.z = -0.03;
      set(0, -0.05); set(1, 0.1 + breath); set(2, 0.05 + Math.sin(t * 0.6) * 0.04, Math.sin(t * 0.37) * 0.3);
      set(7, -1.5, 0, 0.05); set(9, -1.5, 0, -0.05); set(8, 1.42); set(10, 1.42); set(11, 0.05); set(12, 0.05);
      const type = Math.sin(t * 9) * 0.05;
      if (kind === "eat") { const g = Math.max(0, Math.sin(t * 1.3)); set(3, -0.5, 0, 0.12); set(4, -1.1); set(5, -0.55 - g * 0.35, 0, -0.1); set(6, -1.2 - g * 1); }
      else { const up = kind === "drive" ? -0.3 : 0; set(3, -0.62 + up, 0, 0.02); set(5, -0.62 + up, 0, -0.02); set(4, -0.92 - up * 0.7 + (up ? 0 : type), 0, -0.12); set(6, -0.92 - up * 0.7 - (up ? 0 : type), 0, 0.12); }
    } else {
      const talk = kind === "talk";
      set(0, 0, 0, Math.sin(t * 0.5) * 0.015); set(1, breath); set(2, Math.sin(t * 0.7) * 0.04, Math.sin(t * 0.43) * 0.3);
      set(3, talk ? -0.35 + Math.sin(t * 3.1) * 0.15 : 0.03, 0, 0.08); set(4, talk ? -1.1 + Math.sin(t * 4.3) * 0.25 : -0.16);
      set(5, 0.03, 0, -0.08); set(6, -0.16); set(7, 0, 0, 0.03); set(9, 0, 0, -0.03);
    }
  }
  dispose() { this.root.removeFromParent(); this.mesh.geometry.dispose(); this.skeleton.dispose(); }
}
