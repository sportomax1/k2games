// Office Empire campus: six backdrops, the building shell, parking lot, cars, sky and reflective water.
import * as T from "../vendor/three-r170.module.min.js";
import { mergeGeometries } from "../vendor/three-r170-addons.min.js";
import { Kit, lit, BOX, CYL, BALL, CUP, GEM, CONE, SLAB, METAL, GLOW, GLASS, MIRROR, WOOD, STONE, LEAF } from "./kit.js";

export const BACKDROPS = [
  ["Willow Pond", "Fountain, ducks and willows"], ["Crystal Lake", "Open water, docks and sailboats"],
  ["Fairway Nine", "Greens, bunkers and a water hazard"], ["Summit Ridge", "Snowy peaks and pine forest"],
  ["Harbor City", "Skyline across the river"], ["Ocean Coast", "Beach, palms and a lighthouse"],
];
export const STORY = 3.6, WATER = -0.55;
export const LOT = {
  road: { x0: -75, x1: 75, z0: 57, z1: 65 },
  drive: [[-75, 75, 57, 65], [23, 31, 30, 58], [-29, 31, 26.6, 33.9], [-29, 31, 40, 46.6], [-29, 23, 33.5, 40.1], [-29, 23, 46.5, 52.6]],
  bays: [],
};
for (let i = 0; i < 16; i++) { const x = -27 + i * 3.2; if (Math.abs(x) > 2.3) LOT.bays.push({ x, z: 36.9, a: Math.PI }); LOT.bays.push({ x, z: 49.5, a: 0 }); }
export const reservedBay = (floor) => LOT.bays.filter((b) => b.z < 40 && b.x > 3)[[3, 2, 1, 0][floor]];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, e = a * a * (3 - 2 * a), g = b * b * (3 - 2 * b); return (hash(i, j) * (1 - e) + hash(i + 1, j) * e) * (1 - g) + (hash(i, j + 1) * (1 - e) + hash(i + 1, j + 1) * e) * g; };
const oval = (x, z, cx, cz, rx, rz) => Math.hypot((x - cx) / rx, (z - cz) / rz);

// Water shoreline: below 1 is wet.
const shore = [
  (x, z) => Math.min(oval(x, z, -48, -16, 17, 25), oval(x, z, -12, -47, 46, 16)),
  (x, z) => Math.min((z + 128) / 92 + 0.07 * Math.sin(x * 0.07), x < -38 ? oval(x, z, -84, -34, 46, 52) : 9),
  (x, z) => Math.min(oval(x, z, 24, -44, 20, 9), oval(x, z, -47, 16, 11, 15)),
  (x, z) => oval(x, z, -6, -50, 46, 15) + 0.06 * Math.sin(x * 0.3),
  (x, z) => Math.abs(z + 52 + 4 * Math.sin(x * 0.03)) / 17,
  (x, z) => (z + 170) / 132 + 0.025 * Math.sin(x * 0.06),
];
function height(type, x, z) {
  const campus = Math.max(1 - step(6, 15, Math.abs(z - 61)), (1 - step(36, 62, Math.abs(x))) * (1 - step(68, 86, z)) * (1 - step(24, 44, -z)));
  const far = step(70, 170, Math.hypot(x, z));
  let h = (noise(x * 0.035, z * 0.035) - 0.35) * 5 + (noise(x * 0.1, z * 0.1) - 0.5) * 1.1;
  if (type === 3) { const r = Math.hypot(x, z * 1.1); h += step(74, 165, r) * (20 + 62 * noise(x * 0.021 + 7, z * 0.021 + 3)) * (0.55 + 0.45 * step(20, -60, z)) + step(70, 120, r) * 17 * Math.abs(noise(x * 0.07, z * 0.07) - 0.5) * 2; }
  else if (type === 4) h *= 0.15;
  else if (type === 5) h = h * 0.5 + far * (z > 0 ? 7 : 1);
  else h += far * (type === 2 ? 6 : 12) * noise(x * 0.02, z * 0.02);
  h = h * (1 - campus) - 0.13;
  const s = shore[type](x, z);
  if (s < 1.45) h = Math.min(Math.max(h, -0.13) * step(1, 1.45, s) + (1 - step(0.93, 1.16, s)) * -1.5 - 0.13 * (1 - step(1, 1.45, s)), 40);
  return h;
}

function terrain(type) {
  const n = 132, size = 380; let g = new T.PlaneGeometry(size, size, n, n); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i);
    if (Math.abs(x) < 185 && Math.abs(z) < 185) { x += (hash(x, z) - 0.5) * 1.4; z += (hash(z, x) - 0.5) * 1.4; }
    p.setXYZ(i, x, height(type, x, z), z);
  }
  g = g.toNonIndexed(); g.computeVertexNormals();
  const q = g.attributes.position, c = new Float32Array(q.count * 3), col = new T.Color(), b = new T.Color();
  for (let i = 0; i < q.count; i += 3) {
    const x = (q.getX(i) + q.getX(i + 1) + q.getX(i + 2)) / 3, y = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3, z = (q.getZ(i) + q.getZ(i + 1) + q.getZ(i + 2)) / 3, s = shore[type](x, z), k = noise(x * 0.06, z * 0.06), ny = g.attributes.normal.getY(i);
    col.set(type === 3 ? 0x5d7a42 : type === 5 ? 0x86975a : 0x648f45).lerp(b.set(type === 2 ? 0x7cb04f : 0x7f9f52), k);
    if (type === 2) { const d = Math.sin(x * 0.62 + z * 0.25) > 0; col.lerp(b.set(d ? 0x5f9f43 : 0x7cba55), step(0.35, 0.6, noise(x * 0.025 + 4, z * 0.025)) * 0.9); for (const [gx, gz, r] of GREENS) if (oval(x, z, gx, gz, r, r * 0.8) < 1) col.set(0x8fd066); for (const [gx, gz, r] of BUNKERS) if (oval(x, z, gx, gz, r, r * 0.7) < 1) col.set(0xe9d9a6); }
    if (type === 3 && y > 9) { col.lerp(b.set(0x77777a), step(9, 20, y) * (ny < 0.9 ? 1 : 0.6)); if (y > 34 + 14 * k && ny > 0.4) col.set(0xf3f7fb); }
    if (type === 5) col.lerp(b.set(0xe7d2a0), 1 - step(1.02, 1.2, s));
    else if (s < 1.13) col.lerp(b.set(type === 4 ? 0x8d8f8b : 0xa99c73), 1 - step(1.0, 1.13, s));
    if (y < WATER - 0.2) col.set(type === 5 ? 0x7fb7a8 : 0x4d6650);
    const v = 0.93 + 0.14 * hash(i, 3);
    for (let j = 0; j < 3; j++) c.set([col.r * v, col.g * v, col.b * v], (i + j) * 3);
  }
  g.setAttribute("color", new T.BufferAttribute(c, 3));
  const m = new T.Mesh(g, lit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { detail: ["rough", 2.4] }));
  m.receiveShadow = true;
  return m;
}
const GREENS = [[-20, -40, 9], [46, -24, 9], [-58, -34, 10], [60, 22, 9]], BUNKERS = [[-9, -36, 4.2], [-32, -45, 4.6], [38, -32, 4], [-50, -24, 4.4], [54, 11, 4], [57, -16, 3.6]];

function treeMaker(K) {
  const r = (x, z, i) => hash(x * 1.3 + i * 7.7, z * 2.1 + i);
  return {
    leafy(x, y, z, s, tone = 0x4f8a3e) {
      K.box(x, y + 1.3 * s, z, 0.34 * s, 2.9 * s, 0.34 * s, 0x6a4a33, CUP + WOOD, 0, Math.PI);
      const c = new T.Color(tone);
      for (let i = 0; i < 6; i++) { const a = i * 2.4 + r(x, z, 1) * 6, q = i ? 0.85 * s : 0; K.box(x + Math.cos(a) * q, y + (3.2 + (i ? r(x, z, i) * 1.1 - 0.25 : 0.75)) * s, z + Math.sin(a) * q, (1.9 + r(x, z, i + 3) * 0.8) * s, (1.6 + r(x, z, i + 5) * 0.5) * s, 1.95 * s, c.clone().multiplyScalar(0.8 + 0.38 * r(x, z, i + 9)).getHex(), GEM + LEAF, a); }
    },
    pine(x, y, z, s, snow) {
      K.box(x, y + 0.6 * s, z, 0.3 * s, 1.5 * s, 0.3 * s, 0x553a28, CYL);
      for (let i = 0; i < 4; i++) K.box(x, y + (1.5 + i * 0.95) * s, z, (2.5 - i * 0.52) * s, 1.7 * s, (2.5 - i * 0.52) * s, snow && i > 1 ? 0xdfe9ea : [0x28533b, 0x2f5f42, 0x386b49, 0x417552][i], CONE + LEAF, i * 0.7 + x);
    },
    palm(x, y, z, s) {
      const l = (r(x, z, 2) - 0.5) * 0.9;
      for (let i = 0; i < 6; i++) K.box(x + l * (i / 6) ** 2 * 1.5, y + (0.45 + i * 0.85) * s, z, (0.4 - i * 0.025) * s, 0.95 * s, (0.4 - i * 0.025) * s, i % 2 ? 0x8d6a47 : 0x7b5b3c, CUP + WOOD, 0, 0, -l * i * 0.05);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; for (let j = 0; j < 3; j++) K.box(x + l * 1.5 + Math.cos(a) * (0.55 + j * 0.8) * s, y + (5.25 - j * j * 0.28 + 0.1) * s, z + Math.sin(a) * (0.55 + j * 0.8) * s, 1 * s, 0.07 * s, (0.5 - j * 0.11) * s, [0x3f8546, 0x4f9a4f, 0x66ab55][j], GEM + LEAF, -a, 0, -0.1 - j * 0.3); }
    },
    willow(x, y, z, s) {
      K.box(x, y + 1.5 * s, z, 0.5 * s, 3.2 * s, 0.5 * s, 0x5f4a36, CUP + WOOD, 0, Math.PI);
      K.box(x, y + 4 * s, z, 3.2 * s, 2.2 * s, 3.2 * s, 0x7ba24f, GEM + LEAF);
      for (let i = 0; i < 15; i++) { const a = i * 2.4, q = (1.1 + (i % 3) * 0.32) * s; K.box(x + Math.cos(a) * q, y + (2.9 - (i % 4) * 0.2) * s, z + Math.sin(a) * q, 0.5 * s, (2.6 + (i % 3) * 0.3) * s, 0.5 * s, [0x86ad55, 0x77a04a, 0x97bb62][i % 3], GEM + LEAF, a); }
    },
    bush(x, y, z, s, c = 0x477c3d) { for (let i = 0; i < 3; i++) K.box(x + (i - 1) * 0.5 * s, y + 0.34 * s, z + (i % 2) * 0.2, 0.95 * s, 0.85 * s, 0.9 * s, new T.Color(c).multiplyScalar(0.85 + i * 0.12).getHex(), GEM + LEAF, i); },
  };
}

function label(text, w, h, bg, fg, font = "800 92px system-ui,Arial") {
  const c = document.createElement("canvas"); c.width = 1024; c.height = Math.round((1024 * h) / w); const x = c.getContext("2d");
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, 1024, c.height); }
  x.fillStyle = fg; x.font = font; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 512, c.height / 2, 980);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, transparent: !bg, roughness: 0.4, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35 }));
}

// ---- Cars -------------------------------------------------------------------
export const CARS = ["Sedan", "SUV", "Pickup"], PAINT = [0xa3202a, 0x1d4f8c, 0xe8ecef, 0x1b1d22, 0x2f6f55, 0xd98b24, 0x8f979e, 0x5b3f7d];
const carCache = [];
function carParts(type) {
  if (carCache[type]) return carCache[type];
  const suv = type === 1, truck = type === 2, lift = suv || truck ? 0.1 : 0, W = suv || truck ? 1.86 : 1.76, wr = suv || truck ? 0.4 : 0.35;
  const ext = (pts, width, bevel, arches) => {
    const s = new T.Shape(); s.moveTo(...pts[0]);
    if (arches) for (const u of [-1.36, 1.36]) { s.lineTo(u - wr - 0.07, 0.28 + lift); s.absarc(u, 0.34 + lift * 0.6, wr + 0.07, Math.PI, 0, true); s.lineTo(u + wr + 0.07, 0.28 + lift); }
    for (const q of pts.slice(1)) s.lineTo(...q); s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 });
    g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(-Math.PI / 2); g.deleteAttribute("uv"); return g;
  };
  const body = [ext(truck ? [[-2.3, 0.4], [2.25, 0.4], [2.32, 0.72], [2.2, 0.98], [0.98, 1.08], [-2.3, 1.08]] : suv ? [[-2.12, 0.4], [2.15, 0.4], [2.22, 0.72], [2.1, 0.95], [0.95, 1.08], [-2.1, 1.1], [-2.18, 0.8]] : [[-2.12, 0.33], [2.15, 0.33], [2.22, 0.56], [2.05, 0.72], [0.98, 0.87], [-1.72, 0.91], [-2.14, 0.84], [-2.2, 0.6]], W, 0.09, true)];
  const cab = truck ? [[1.0, 1.04], [0.45, 1.66], [-0.5, 1.68], [-0.72, 1.04]] : suv ? [[1.0, 1.04], [0.42, 1.62], [-1.75, 1.64], [-2.02, 1.06]] : [[1.08, 0.84], [0.32, 1.33], [-0.85, 1.36], [-1.68, 0.88]];
  const glass = ext(cab, W - 0.24, 0.05);
  const [a, b] = [cab[1], cab[2]];
  body.push(ext([[a[0] + 0.03, a[1] + 0.02], [b[0] - 0.03, b[1] + 0.02], [b[0] + 0.05, b[1] + 0.055], [a[0] - 0.08, a[1] + 0.055]], W - 0.26, 0.03));
  const bx = (x, y, z, w, h, d, rx = 0) => { const g = new T.BoxGeometry(w, h, d); g.rotateX(rx); g.translate(x, y, z); g.deleteAttribute("uv"); return g; };
  const mid = (a[0] + b[0]) / 2 + 0.12, hy = (cab[0][1] + a[1]) / 2;
  for (const s of [-1, 1]) {
    body.push(bx(s * (W / 2 - 0.075), hy, mid, 0.05, a[1] - cab[0][1] + 0.06, 0.09), bx(s * (W / 2 + 0.07), cab[0][1] + 0.12, cab[0][0] - 0.28, 0.2, 0.13, 0.11));
    const run = Math.atan2(a[1] - cab[0][1], cab[0][0] - a[0]); body.push(bx(s * (W / 2 - 0.1), hy, (cab[0][0] + a[0]) / 2, 0.06, 0.07, Math.hypot(a[1] - cab[0][1], cab[0][0] - a[0]) + 0.08, run));
  }
  if (truck) body.push(bx(0, 1.07, -1.5, 0, 0, 0));
  const paintC = (g, c) => { const k = new T.Color(c), n = g.attributes.position.count, q = new Float32Array(n * 3); for (let i = 0; i < n; i++) q.set([k.r, k.g, k.b], i * 3); g.setAttribute("color", new T.BufferAttribute(q, 3)); return g.index ? g.toNonIndexed() : g; };
  const fy = suv || truck ? 0.78 : 0.6, trim = [];
  for (const s of [-1, 1]) trim.push(paintC(bx(s * 0.62, fy, 2.27, 0.42, 0.13, 0.07), 0xf7fbff), paintC(bx(s * 0.66, fy + 0.12, truck ? -2.38 : -2.24, 0.36, 0.14, 0.06), 0xc01b1b), paintC(bx(s * (W / 2 + 0.012), fy + 0.16, 0.05, 0.02, 0.03, 0.2), 0xb9c0c4), paintC(bx(s * (W / 2 + 0.005), 0.34 + lift, 0, 0.03, 0.1, 1.85), 0x15171a), paintC(bx(s * (W / 2 + 0.004), 0.68 + lift, 0.16, 0.012, 0.4, 0.014), 0x0c0d0f));
  trim.push(paintC(bx(0, fy - 0.16, 2.29, 1.1, 0.18, 0.06), 0x14171a), paintC(bx(0, fy - 0.1, truck ? -2.39 : -2.27, 0.48, 0.13, 0.03), 0xf2f0e4), paintC(bx(0, 0.4 + lift, truck ? -2.36 : -2.2, W - 0.24, 0.12, 0.12), 0x202327));
  if (truck) trim.push(paintC(bx(0, 1.1, -1.55, W - 0.3, 0.16, 1.42), 0x17191c));
  const tyre = new T.CylinderGeometry(wr, wr, 0.24, 20), rim = new T.CylinderGeometry(wr * 0.64, wr * 0.64, 0.25, 10), hub = [paintC((tyre.deleteAttribute("uv"), tyre), 0x16171a), paintC((rim.deleteAttribute("uv"), rim), 0xb9bec2)];
  for (let i = 0; i < 5; i++) { const g = new T.BoxGeometry(0.07, 0.262, wr * 0.9); g.translate(0, 0, wr * 0.36); g.rotateY((i / 5) * 6.283); g.deleteAttribute("uv"); hub.push(paintC(g, 0x5b6166)); }
  const wheel = mergeGeometries(hub); wheel.rotateZ(Math.PI / 2);
  const wheels = [-1, 1].flatMap((s) => [-1.36, 1.36].map((z) => [s * (W / 2 - 0.1), 0.34 + lift * 0.6, z]));
  return (carCache[type] = { body: mergeGeometries(body.map((g) => (g.index ? g.toNonIndexed() : g))), glass: glass.index ? glass.toNonIndexed() : glass, trim: mergeGeometries(trim), wheel, wheels, half: W / 2 });
}
const carMat = {
  body: () => new T.MeshPhysicalMaterial({ metalness: 0.55, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.04 }),
  glass: new T.MeshPhysicalMaterial({ color: 0x0d1418, metalness: 0.2, roughness: 0.04, clearcoat: 1 }),
  trim: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25 }),
};
export function makeCar(type, paint) {
  const p = carParts(type), g = new T.Group(), body = new T.Mesh(p.body, carMat.body()); body.material.color.set(PAINT[paint]);
  g.add(body, new T.Mesh(p.glass, carMat.glass), new T.Mesh(p.trim, carMat.trim));
  g.wheels = p.wheels.map(([x, y, z]) => { const s = new T.Group(), w = new T.Mesh(p.wheel, carMat.trim); s.position.set(x, y, z); s.add(w); g.add(s); return { s, w, front: z > 0 }; });
  g.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return g;
}

// ---- Sky and water ----------------------------------------------------------
export function makeSky() {
  const u = { top: { value: new T.Color(0x2b74c4) }, low: { value: new T.Color(0xcfe6ee) }, sun: { value: new T.Vector3(0, 1, 0) }, glow: { value: new T.Color(0xfff0cc) }, t: { value: 0 } };
  const m = new T.Mesh(new T.SphereGeometry(300, 32, 20), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: "varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: `varying vec3 d; uniform vec3 top, low, sun, glow; uniform float t;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ return 0.52*n(p) + 0.27*n(p*2.1) + 0.14*n(p*4.3) + 0.07*n(p*8.9); }
      void main(){ vec3 v = normalize(d); float y = max(v.y, 0.0);
        vec3 c = mix(low, top, pow(y, 0.55)); float s = max(dot(v, sun), 0.0);
        c += glow * (pow(s, 900.0) * 9.0 + pow(s, 12.0) * 0.22);
        if (v.y > 0.015) { vec2 p = v.xz / (v.y + 0.12) * 1.15 + t * 0.006; float a = fbm(p); float q = smoothstep(0.5, 0.78, a); float shade = smoothstep(0.35, 0.8, fbm(p + sun.xz * 0.16)); c = mix(c, mix(vec3(1.05), low * 0.72, shade * 0.6) * (0.7 + 0.5 * glow), q * 0.85 * smoothstep(0.015, 0.16, v.y)); }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = -10; m.u = u;
  return m;
}
export function makeWater() {
  const rt = new T.WebGLRenderTarget(640, 400, { type: T.HalfFloatType }), cam = new T.PerspectiveCamera(), mat4 = new T.Matrix4();
  const u = { map: { value: rt.texture }, m: { value: mat4 }, t: { value: 0 }, deep: { value: new T.Color(0x12455a) }, shallow: { value: new T.Color(0x2f8089) }, sun: { value: new T.Vector3(0, 1, 0) }, glow: { value: new T.Color(1, 1, 1) }, haze: { value: new T.Color(0xcfe6ee) }, waves: { value: 1 }, on: { value: 1 } };
  const mesh = new T.Mesh(new T.PlaneGeometry(380, 380).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    uniforms: u, fog: false,
    vertexShader: "uniform mat4 m; varying vec4 p; varying vec3 w; void main(){ vec4 a = modelMatrix * vec4(position, 1.0); w = a.xyz; p = m * a; gl_Position = projectionMatrix * viewMatrix * a; }",
    fragmentShader: `uniform sampler2D map; uniform float t, waves, on; uniform vec3 deep, shallow, sun, glow, haze; varying vec4 p; varying vec3 w;
      vec2 wave(vec2 q, vec2 d, float k, float s, float a){ float f = dot(q, d) * k + t * s; return d * cos(f) * a; }
      void main(){ vec3 v = normalize(cameraPosition - w); float dist = length(cameraPosition - w); vec2 q = w.xz;
        vec2 g = wave(q, vec2(0.8,0.6), 1.1, 1.3, 0.05) + wave(q, vec2(-0.5,0.86), 1.9, 1.7, 0.04) + wave(q, vec2(0.2,-0.98), 3.7, 2.3, 0.035) + wave(q + g1(q), vec2(0.93,-0.35), 6.3, 3.1, 0.03);
        g *= waves / (1.0 + dist * 0.016); vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec2 uv = p.xy / p.w + n.xz * 0.1; vec3 r = on > 0.5 ? texture2D(map, clamp(uv, 0.002, 0.998)).rgb : haze;
        float f = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec3 body = mix(deep, shallow, 0.35 + 0.5 * n.x + 0.25 * max(v.y, 0.0));
        vec3 hv = normalize(v + sun); float sp = pow(max(dot(n, hv), 0.0), 420.0) * 1.8;
        vec3 c = mix(body, r, clamp(f, 0.0, 0.94)) + glow * sp; c = mix(c, haze, smoothstep(110.0, 240.0, dist));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`.replace("vec2 wave(", "vec2 g1(vec2 q){ return vec2(sin(q.y * 0.9 + t), cos(q.x * 0.7 - t)) * 0.35; }\n vec2 wave("),
  }));
  mesh.u = u; mesh.rt = rt; mesh.renderOrder = 1;
  // Planar reflection: mirror the camera across the surface and clip everything beneath it.
  const N = new T.Vector3(0, 1, 0), pl = new T.Plane(), q4 = new T.Vector4(), cp = new T.Vector4(), look = new T.Vector3();
  mesh.reflect = (renderer, scene, camera) => {
    const y = mesh.getWorldPosition(look).y; if (camera.position.y <= y) return;
    cam.position.copy(camera.position); cam.position.y = 2 * y - camera.position.y;
    camera.getWorldDirection(look); look.y *= -1; cam.up.set(0, 1, 0).applyQuaternion(camera.quaternion); cam.up.y *= -1; cam.up.negate();
    look.add(cam.position); cam.up.set(0, 1, 0); cam.lookAt(look); cam.updateMatrixWorld(); cam.projectionMatrix.copy(camera.projectionMatrix);
    mat4.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    pl.setFromNormalAndCoplanarPoint(N, look.set(0, y - 0.02, 0)).applyMatrix4(cam.matrixWorldInverse); cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
    const e = cam.projectionMatrix.elements; q4.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q4)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const old = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; mesh.visible = false; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(old); mesh.visible = true; renderer.shadowMap.autoUpdate = auto;
  };
  return mesh;
}

// ---- Campus -----------------------------------------------------------------
export class Campus {
  constructor(scene) {
    this.group = new T.Group(); scene.add(this.group);
    this.water = makeWater(); this.water.position.y = WATER; this.group.add(this.water);
    this.doors = []; this.fixed = new T.Group(); this.group.add(this.fixed);
    this.stories = [0, 1, 2, 3].map(() => { const g = new T.Group(); this.fixed.add(g); return g; });
    this.obstacles = []; this.lot(); this.shell(); this.type = -1;
  }
  lot() {
    const K = new Kit(), tr = treeMaker(K), A = 0x3d4246, L = 0xe9ecea, Y = 0xe7b84a, C = 0xb9b7ae;
    const slab = (x0, x1, z0, z1, c, y = -0.055, g = SLAB + STONE) => K.box((x0 + x1) / 2, y - 0.06, (z0 + z1) / 2, x1 - x0, 0.12, z1 - z0, c, g);
    slab(-90, 90, 56.4, 65.6, 0x33373b); slab(22.6, 31.4, 30, 57, A, -0.058); slab(-29.6, 31.4, 26.2, 53, A, -0.062);
    for (const z of [56.3, 65.7]) z > 60 ? K.box(0, -0.03, z, 180, 0.16, 0.25, C, BOX + STONE) : (K.box(-33.5, -0.03, z, 112, 0.16, 0.25, C, BOX + STONE), K.box(60.8, -0.03, z, 58.5, 0.16, 0.25, C, BOX + STONE));
    for (let x = -88; x < 90; x += 5) K.box(x, 0.008, 61, 2.4, 0.01, 0.16, Y, SLAB);
    for (const z of [56.9, 65.1]) K.box(0, 0.008, z, 178, 0.01, 0.12, L, SLAB);
    K.box(-30, -0.02, 39.6, 0.3, 0.2, 27, C, BOX + STONE); K.box(0.8, -0.02, 53.3, 60, 0.2, 0.3, C, BOX + STONE);
    K.box(31.7, -0.02, 41, 0.3, 0.2, 30, C, BOX + STONE); K.box(0, -0.02, 25.9, 62, 0.2, 0.3, C, BOX + STONE);
    for (let i = 0; i <= 16; i++) { const x = -28.6 + i * 3.2; if (Math.abs(x) > 1 && i < 17) K.box(x, 0.005, 36.9, 0.11, 0.012, 5.8, L, SLAB); K.box(x, 0.005, 49.6, 0.11, 0.012, 5.8, L, SLAB); }
    for (const z of [34.05, 52.5]) for (const b of LOT.bays.filter((b) => (z < 40 ? b.z < 40 : b.z > 40))) K.box(b.x, 0.03, z, 1.9, 0.13, 0.2, 0xd8d6cc, BOX + STONE);
    // Crosswalk and walkway from the lot to the entrance
    for (let i = 0; i < 6; i++) { K.box(-1.5 + i * 0.6, 0.008, 30.2, 0.32, 0.012, 6.2, L, SLAB); K.box(-1.5 + i * 0.6, 0.008, 43.3, 0.32, 0.012, 5.6, L, SLAB); }
    slab(-1.9, 1.9, 33.6, 40.2, 0xc9c2b2, 0.03);
    slab(-31, 32, 21.6, 25.8, 0xcbc5b6, 0.0); slab(-9, 9, 17, 22, 0xd9d1bf, 0.012);
    for (let x = -30; x <= 30; x += 2) K.box(x, 0.004, 23.7, 0.03, 0.012, 4.1, 0x9f998b, SLAB);
    for (let i = -4; i <= 4; i++) for (let j = 0; j < 3; j++) K.box(i * 2, 0.014, 18 + j * 1.8, 1.9, 0.014, 1.7, (i + j) % 2 ? 0xcabfa9 : 0xded6c6, SLAB + STONE);
    // Planters, benches, lamps, flags
    for (const s of [-1, 1]) {
      for (const x of [7.6, 13.5, 20]) { K.box(s * x, 0.3, 20.1, 4, 0.66, 1.5, 0x8c857a, BOX + STONE); for (let i = -1; i <= 1; i++) tr.bush(s * x + i * 1.2, 0.5, 20.1, 0.75, [0x4b8142, 0x7b9a48, 0x9a5a68][(i + 1 + (x | 0)) % 3]); this.obstacles.push([s * x, 20.1, 2.2, 0.95]); }
      K.box(s * 11, 0.45, 24.9, 2.3, 0.1, 0.55, 0xa9713f, BOX + WOOD); K.box(s * 11, 0.78, 25.15, 2.3, 0.4, 0.08, 0xa9713f, BOX + WOOD); for (const u of [-0.9, 0.9]) K.box(s * 11 + u, 0.22, 24.9, 0.09, 0.44, 0.5, 0x2b3135, BOX + METAL); this.obstacles.push([s * 11, 24.9, 1.3, 0.45]);
      for (const z of [25.5, 43.3]) for (const x of [14.5, 28.5]) { if (z > 30 && s * x < 0 && x < 20) continue; const X = z > 30 ? s * (x > 20 ? 31.4 : 0) || 31.4 : s * x; if (z > 30 && x < 20) continue; K.box(z > 30 ? (s > 0 ? 32.3 : -30.6) : X, 2.6, z, 0.13, 5.2, 0.13, 0x2e3438, CYL + METAL); K.box(z > 30 ? (s > 0 ? 31.7 : -30) : X, 5.15, z + (z > 30 ? 0 : 0.5), z > 30 ? 1.4 : 0.3, 0.1, z > 30 ? 0.3 : 1.4, 0x2e3438, BOX + METAL); K.box(z > 30 ? (s > 0 ? 31.4 : -29.7) : X, 5.08, z + (z > 30 ? 0 : 0.8), 0.5, 0.05, 0.5, 0xfff2cf, SLAB + GLOW); }
      for (let i = 0; i < 3; i++) tr.leafy(s * (26.5 + i * 0.5), 0, 20.5 - i * 11, 1 + (i % 2) * 0.25, [0x5a8f40, 0x6f9c45, 0xb5793a][i]);
    }
    for (let x = -28; x <= 20; x += 2.1) if (x < 21) tr.bush(x, -0.1, 54.7, 0.95, 0x3f7140);
    for (let i = 0; i < 7; i++) { tr.leafy(-34 - (i % 2) * 2, -0.1, 27 + i * 4.6, 1.05 + (i % 3) * 0.16, [0x5a8f40, 0x6f9c45, 0x4d8246][i % 3]); if (i < 5) tr.leafy(36 + (i % 2) * 2, -0.1, 28 + i * 5.3, 1.1 + (i % 3) * 0.14, [0x4d8246, 0x77a24a, 0xc2853c][i % 3]); }
    for (let x = -84; x < 90; x += 11.5) tr.leafy(x, -0.1, 70.5 + (x % 3), 1.25, [0x5a8f40, 0x4d8246, 0x77a24a][Math.abs(x | 0) % 3]);
    // Monument sign
    K.box(18, 0.9, 54.3, 7, 2, 0.5, 0x54483c, BOX + STONE); K.box(18, 1.98, 54.3, 7.3, 0.16, 0.75, 0xa9713f, BOX + WOOD);
    K.flush(this.fixed);
    const s = label("OFFICE EMPIRE", 6.4, 1.2, null, "#fff3d8"); s.position.set(18, 1, 54.57); const v = s.clone(); v.position.z = 54.03; v.rotation.y = Math.PI; this.fixed.add(s, v);
    ["STAFF", "STUDIO", "MGMT", "EXEC"].forEach((t, f) => { const b = reservedBay(f), m = label(t, 2.2, 0.8, null, "#f4f6f2"); m.rotation.x = -Math.PI / 2; m.position.set(b.x, 0.02, b.z + 1.9); this.fixed.add(m); });
  }
  park(seed, skip) {
    if (this.parked) { this.fixed.remove(this.parked); this.parked.traverse((o) => o.isInstancedMesh && o.dispose()); }
    const g = (this.parked = new T.Group()); this.carRects = []; const lists = [[], [], []];
    LOT.bays.forEach((b, i) => { if (b === skip || hash(i * 3.1, seed + 1.7) > 0.66 || (b.z < 40 && Math.abs(b.x - skip.x) < 3.5 && hash(i, seed) > 0.5)) return; const nose = hash(i, seed + 9) > 0.8 ? b.a + Math.PI : b.a; lists[Math.floor(hash(i + 5, seed) * 3)].push([b, nose, Math.floor(hash(i + 2, seed + 4) * 8)]); this.carRects.push([b.x, b.z, 1.0, 2.35]); });
    const d = new T.Object3D(), c = new T.Color(), w = new T.Object3D();
    lists.forEach((list, t) => {
      if (!list.length) return; const p = carParts(t), body = new T.InstancedMesh(p.body, carMat.body(), list.length), gl = new T.InstancedMesh(p.glass, carMat.glass, list.length), tr = new T.InstancedMesh(p.trim, carMat.trim, list.length), wh = new T.InstancedMesh(p.wheel, carMat.trim, list.length * 4);
      list.forEach(([b, a, paint], i) => { d.position.set(b.x, 0, b.z); d.rotation.y = a; d.updateMatrix(); body.setMatrixAt(i, d.matrix); gl.setMatrixAt(i, d.matrix); tr.setMatrixAt(i, d.matrix); body.setColorAt(i, c.set(PAINT[paint])); p.wheels.forEach((q, k) => { w.position.set(...q); w.updateMatrix(); wh.setMatrixAt(i * 4 + k, w.matrix.clone().premultiply(d.matrix)); }); });
      for (const m of [body, gl, tr, wh]) { m.castShadow = m.receiveShadow = true; g.add(m); }
    });
    this.fixed.add(g);
  }
  shell() {
    const conc = 0xe6e0d4, metal = 0x2f373c, glassC = [0x86aebf, 0x7aa3b6, 0x93b7c4];
    for (let k = 0; k < 3; k++) {
      const K = new Kit(), y = k * STORY;
      for (let i = 0; i < 15; i++) {
        const x = -21 + i * 3;
        for (const z of [17.35, -17.35]) {
          const door = !k && z > 0 && Math.abs(x) < 2;
          if (!door) { K.box(x, y + 1.72, z, 2.95, 3.3, 0.08, glassC[(i * 7 + k) % 3], SLAB + MIRROR); K.box(x, y + 0.45, z + Math.sign(z) * 0.06, 2.95, 0.05, 0.07, metal, BOX + METAL); if (hash(i, k + z) > 0.8) K.box(x, y + 1.9, z + Math.sign(z) * 0.045, 2.9, 2.75, 0.012, 0xd3a868, SLAB + GLOW); }
          K.box(x - 1.5, y + 1.72, z + Math.sign(z) * 0.12, 0.1, 3.4, 0.26, i % 5 === 0 ? 0xa9713f : metal, i % 5 === 0 ? BOX + WOOD : BOX + METAL);
        }
      }
      for (let i = 0; i < 11; i++) for (const s of [-1, 1]) { const z = -15.4 + i * 3.08; K.box(s * 22.35, y + 1.72, z, 0.08, 3.3, 3.04, glassC[(i + k) % 3], SLAB + MIRROR); K.box(s * 22.5, y + 1.72, z - 1.54, 0.26, 3.4, 0.1, metal, BOX + METAL); }
      K.box(0, y + 3.46, 0, 45.9, 0.34, 35.9, conc, BOX + STONE); K.box(0, y + 1.7, 0, 44, 3.3, 33.9, 0x1d2428, SLAB);
      if (!k) {
        K.box(0, 3.42, 20, 12, 0.3, 5.6, conc, BOX + STONE); K.box(0, 3.24, 20, 11.6, 0.08, 5.2, 0xa9713f, BOX + WOOD);
        for (const s of [-1, 1]) for (const z of [22.2, 18.6]) { K.box(s * 5.4, 1.62, z, 0.3, 3.25, 0.3, 0xc9ced0, CYL + METAL); this.obstacles.push([s * 5.4, z, 0.2, 0.2]); }
        for (let i = -2; i <= 2; i++) K.box(i * 2, 3.18, 20.2, 0.9, 0.04, 0.9, 0xfff3d6, SLAB + GLOW);
        K.box(0, 1.6, 17.0, 5.8, 3.2, 0.1, 0xffe2b4, SLAB + GLOW); K.box(0, 1.1, 17.08, 2.6, 1.1, 0.06, 0x6c4a33, SLAB); K.box(0, 2.95, 17.5, 6, 0.3, 0.3, metal, BOX + METAL);
        for (const s of [-1, 1]) K.box(s * 2.55, 1.4, 17.45, 0.9, 2.8, 0.08, 0x86aebf, SLAB + GLASS);
        K.box(2.35, 0.6, 18.9, 0.34, 1.2, 0.3, 0x22282c, BOX + METAL); K.box(2.35, 1.2, 18.96, 0.3, 0.06, 0.34, 0x14181b, BOX, 0, 0.35); K.box(2.35, 1.245, 18.98, 0.2, 0.012, 0.2, 0x49e39a, SLAB + GLOW, 0, 0.35); this.obstacles.push([2.35, 18.9, 0.25, 0.25]);
        K.box(0, 0.03, 18.3, 3.6, 0.02, 1.4, 0x39434a, SLAB);
      }
      if (k === 2) {
        K.box(0, 10.95, 17.7, 45.9, 0.55, 0.3, conc, BOX + STONE); K.box(0, 10.95, -17.7, 45.9, 0.55, 0.3, conc, BOX + STONE); for (const s of [-1, 1]) K.box(s * 22.8, 10.95, 0, 0.3, 0.55, 35.6, conc, BOX + STONE);
        K.box(0, 10.83, 0, 45, 0.05, 35, 0x6f7a72, SLAB + STONE);
        for (const [x, z] of [[-14, -6], [-9, -6], [12, -8]]) { K.box(x, 11.6, z, 3.4, 1.5, 2.6, 0xaab2b3, BOX + METAL); K.box(x, 12.4, z, 1.5, 0.16, 1.5, 0x30383c, CYL + METAL); for (let i = 0; i < 5; i++) K.box(x, 11.15 + i * 0.22, z + 1.32, 3, 0.06, 0.03, 0x6c7678, SLAB); }
        for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { K.box(-14 + i * 4, 11.4, 5 + j * 4.4, 3.5, 0.08, 2.3, 0x1b2c52, SLAB + MIRROR, 0, 0.42); K.box(-14 + i * 4, 11.1, 4.6 + j * 4.4, 3.3, 0.5, 0.08, 0x9aa2a4, BOX + METAL); }
      }
      K.flush(this.stories[k]);
      if (!k) for (const s of [-1, 1]) { const d = new T.Mesh(new T.BoxGeometry(1.03, 2.75, 0.06), new T.MeshStandardMaterial({ color: 0xa9d0dc, transparent: true, opacity: 0.42, roughness: 0.03, metalness: 0.3 })); d.position.set(s * 0.52, 1.4, 17.5); const h = new T.Mesh(new T.BoxGeometry(0.04, 0.9, 0.05), new T.MeshStandardMaterial({ color: 0xd8dcdd, metalness: 1, roughness: 0.25 })); h.position.set(-s * 0.4, 0, 0.06); d.add(h); this.stories[0].add(d); this.doors.push({ d, s }); }
      if (k === 2) { const s = label("OFFICE EMPIRE", 17, 1.9, null, "#ffffff", "900 104px system-ui,Arial"); s.position.set(0, 9.05, 17.62); const b = new T.Mesh(new T.BoxGeometry(18.4, 2.3, 0.16), lit(new T.MeshStandardMaterial({ color: 0x17473f, roughness: 0.35, metalness: 0.4 }))); b.position.set(0, 9.05, 17.52); this.stories[2].add(b, s); }
    }
  }
  setBackdrop(type) {
    if (type === this.type) return; this.type = type;
    if (this.scenery) { this.group.remove(this.scenery); this.scenery.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh && o.userData.own) o.geometry.dispose(); }); }
    const S = (this.scenery = new T.Group()), K = new Kit(), tr = treeMaker(K); this.anim = []; this.group.add(S);
    const land = terrain(type); land.userData.own = true; S.add(land);
    const u = this.water.u; u.waves.value = [0.55, 1, 0.45, 0.6, 0.9, 1.7][type]; u.deep.value.set([0x1c4a44, 0x0f4460, 0x1d5148, 0x134a58, 0x1f4552, 0x0b4f78][type]); u.shallow.value.set([0x4d8068, 0x2f86a0, 0x4f9376, 0x3aa0a0, 0x4a7f88, 0x2fa9b8][type]);
    const y = (x, z) => height(type, x, z), clear = (x, z) => Math.abs(x) < 40 && z > -24 && z < 76, r = (i, k) => hash(i * 1.7, k * 3.3 + type);
    const part = (build) => { const k = new Kit(), g = new T.Group(); build(k, treeMaker(k)); k.flush(g); S.add(g); return g; };
    for (let i = 0; i < 420; i++) {
      const a = r(i, 1) * 6.283, d = 34 + r(i, 2) * (type === 3 ? 130 : 120), x = Math.sin(a) * d * 1.15, z = Math.cos(a) * d, s = 0.85 + r(i, 3) * 0.75, h = y(x, z);
      if (clear(x, z) || shore[type](x, z) < 1.16 || (z > 53 && z < 69) || h > 26) continue;
      if (type === 4 && (i % 4 || z < -35)) continue; if (type === 2 && (i % 3 || [...GREENS, ...BUNKERS].some(([gx, gz, q]) => Math.hypot(x - gx, z - gz) < q + 3))) continue;
      if (type === 5) { if (i % 3) continue; shore[5](x, z) < 1.35 ? tr.palm(x, h, z, s * 1.05) : i % 2 ? tr.palm(x, h, z, s) : tr.bush(x, h, z, s * 1.6, 0x7a9454); continue; }
      type === 3 || (type === 1 && i % 3 === 0) ? tr.pine(x, h, z, s * 1.35, type === 3 && h > 15) : tr.leafy(x, h, z, s * 1.15, [0x4f8a3e, 0x6b9a42, 0x3f7a3f, 0x8aa548, 0xc08a3a][i % (type < 2 ? 5 : 4)]);
    }
    for (let i = 0; i < 46; i++) { const a = i * 2.4, x = Math.sin(a) * (30 + i * 1.4), z = -30 - Math.abs(Math.cos(a)) * 45, s = shore[type](x, z); if (type < 4 && s > 1.02 && s < 1.25 && !clear(x, z)) { for (let j = 0; j < 5; j++) K.box(x + j * 0.24, y(x, z) + 0.7, z + (j % 2) * 0.3, 0.06, 1.5, 0.06, j % 2 ? 0x8b9a4a : 0x6c8540, SLAB, 0, 0.1 * (j - 2), 0.08 * (j - 2)); } if (type !== 4 && s > 0.98 && s < 1.1) K.box(x, WATER + 0.12, z, 1.3 + r(i, 4), 0.8, 1.1, 0x8c8a84, GEM + STONE, i); }
    const boat = (sail, hull) => part((k) => { k.box(0, 0.3, 0, 1.3, 0.5, 3.6, hull, BOX); k.box(0, 0.3, 2.05, 0.92, 0.48, 0.92, hull, BOX, 0.785); k.box(0, 0.57, 0, 1.05, 0.06, 3.1, 0xb9844f, BOX + WOOD); k.box(0, 3.1, 0.3, 0.08, 5.4, 0.08, 0xdfe3e4, CYL + METAL); for (let i = 0; i < 9; i++) k.box(0, 1.1 + i * 0.5, -0.35 - (1.5 - i * 0.16) / 2 + 0.55, 0.03, 0.5, 1.9 - i * 0.2, i === 6 ? sail : 0xfbfaf4, SLAB); });
    const float = (g, x, z, a, rad, sp) => { this.anim.push((t) => { const q = a + t * sp; g.position.set(x + Math.cos(q) * rad, WATER + 0.02 + Math.sin(t * 1.3 + a) * 0.05, z + Math.sin(q) * rad * 0.5); g.rotation.set(0, -q + (sp < 0 ? Math.PI : 0), Math.sin(t * 1.1 + a) * 0.05); }); };
    const duck = () => part((k) => { k.box(0, 0.16, 0, 0.42, 0.3, 0.68, 0x8a6a4c, GEM); k.box(0, 0.46, 0.27, 0.24, 0.25, 0.26, 0x23603f, GEM); k.box(0, 0.44, 0.46, 0.12, 0.05, 0.17, 0xe5a33a, BOX); k.box(0, 0.24, -0.34, 0.16, 0.1, 0.22, 0xf1ece0, BOX); });
    if (type === 0) {
      for (const [x, z, s] of [[-29, -36, 1.5], [-62, 2, 1.6], [26, -31, 1.4], [-34, 8, 1.3], [33, -53, 1.5]]) tr.willow(x, y(x, z), z, s);
      const jets = part((k) => { k.box(0, 0.05, 0, 2.6, 0.5, 2.6, 0x9a948a, CYL + STONE); for (let i = 0; i < 60; i++) { const a = i * 2.4, q = (i % 12) / 11, R = 0.3 + (i % 5) * 0.16; k.box(Math.cos(a) * R * q * 4, 0.3 + 11 * q * (1.05 - q) * (1 - R * 0.5), Math.sin(a) * R * q * 4, 0.16, 0.34, 0.16, 0xeefaff, BALL + GLOW); } }); jets.position.set(-4, WATER, -46); this.anim.push((t) => { jets.rotation.y = t * 0.9; jets.scale.y = 1 + 0.06 * Math.sin(t * 7); });
      for (let i = 0; i < 9; i++) float(duck(), i < 5 ? -20 + i * 8 : -47, i < 5 ? -46 : -14, i * 1.3, 4 + i * 0.7, i % 2 ? 0.08 : -0.07);
      for (let i = 0; i < 26; i++) { const x = -44 + r(i, 7) * 76, z = -36 - r(i, 8) * 22; if (shore[0](x, z) < 0.93) K.box(x, WATER + 0.03, z, 1, 0.03, 0.9, 0x4f8d47, CYL); if (i % 4 === 0 && shore[0](x, z) < 0.9) K.box(x, WATER + 0.16, z, 0.32, 0.26, 0.32, 0xf3b6cb, GEM); }
      for (let i = 0; i < 9; i++) K.box(-31 + i * 0.02, 0.05, -4 + i * 0.7 - 8, 4.4, 0.1, 0.62, 0xa77b4c, BOX + WOOD);
    }
    if (type === 1) {
      for (let i = 0; i < 5; i++) float(boat([0xd94f3f, 0x2f6fb0, 0xe5a33a, 0x3b8f6e, 0x8a5aa0][i], [0xf5f4ef, 0x274a6b, 0xb5382e][i % 3]), -50 + i * 26, -70 - (i % 3) * 16, i * 1.4, 15 + i * 2, i % 2 ? 0.035 : -0.03);
      for (const x of [-22, 20]) { for (let i = 0; i < 18; i++) K.box(x, 0.12, -28 - i * 0.8, 2.4, 0.12, 0.72, 0xa77b4c, BOX + WOOD); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) K.box(x + s * 1.1, -0.2, -28 - i * 2.7, 0.2, 1.7, 0.2, 0x6d4f35, CYL + WOOD); K.box(x + 2, WATER + 0.25, -38, 1.5, 0.5, 4.2, x > 0 ? 0xd94f3f : 0xf3f1ea, BOX); K.box(x + 2, WATER + 0.75, -37.6, 1.1, 0.6, 1.2, 0x9ac6d4, BOX + MIRROR); }
      for (let i = 0; i < 5; i++) { const x = 52 + i * 7, z = -30 + i * 6; K.box(x, y(x, z) + 1.6, z, 5, 3.2, 4.4, [0xb5543e, 0x4d6f86, 0xd7c49a][i % 3], BOX + WOOD); K.box(x, y(x, z) + 3.9, z, 4.2, 4.2, 4.9, 0x4a3c36, BOX + WOOD, 0, 0, 0.785); }
    }
    if (type === 2) {
      GREENS.forEach(([x, z], i) => { const h = y(x, z); K.box(x, h + 1.5, z, 0.06, 3.1, 0.06, 0xf4f4ee, CYL + METAL); const f = part((k) => { k.box(0.5, 0, 0, 1, 0.55, 0.03, [0xd9392f, 0xe5b23a, 0x2f6fb0, 0xd9392f][i], SLAB); }); f.position.set(x, h + 2.75, z); this.anim.push((t) => { f.rotation.y = 0.5 + 0.25 * Math.sin(t * 2.2 + i); }); K.box(x, h + 0.02, z, 0.25, 0.02, 0.25, 0x1c2420, CYL); });
      const cart = () => part((k) => { k.box(0, 0.55, 0, 1.25, 0.4, 2.3, 0xf6f5ef, BOX); k.box(0, 0.85, -0.25, 1.1, 0.16, 0.5, 0x6d4f35, BOX); k.box(0, 1.1, -0.55, 1.1, 0.5, 0.12, 0x6d4f35, BOX); k.box(0, 1.95, -0.1, 1.35, 0.08, 1.9, 0xf6f5ef, BOX); for (const s of [-1, 1]) { k.box(s * 0.58, 1.35, 0.7, 0.05, 1.2, 0.05, 0x30373b, BOX + METAL); k.box(s * 0.58, 1.35, -0.95, 0.05, 1.2, 0.05, 0x30373b, BOX + METAL); for (const z of [-0.75, 0.8]) k.box(s * 0.58, 0.28, z, 0.55, 0.2, 0.55, 0x17191b, CYL, 0, 0, 1.571); } });
      for (let i = 0; i < 2; i++) { const c = cart(); this.anim.push((t) => { const a = t * 0.05 + i * 2.6, x = Math.cos(a) * (i ? 50 : 30) + (i ? 0 : -6), z = -36 + Math.sin(a) * 9 - (i ? 12 : 0), b = a + 0.02, nx = Math.cos(b) * (i ? 50 : 30) + (i ? 0 : -6), nz = -36 + Math.sin(b) * 9 - (i ? 12 : 0); c.position.set(x, Math.max(WATER + 0.4, y(x, z) + 0.05), z); c.rotation.y = Math.atan2(nx - x, nz - z); c.visible = shore[2](x, z) > 1.05; }); }
      K.box(-34, y(-34, -58) + 2.2, -58, 15, 4.4, 8, 0xeee5d2, BOX); K.box(-34, y(-34, -58) + 5, -58, 6.2, 6.2, 9, 0x6b4a3a, BOX + WOOD, 1.571, 0, 0.785);
    }
    if (type === 3) { for (let i = 0; i < 3; i++) { const x = [-36, 38, 50][i], z = [-30, -32, -12][i], h = y(x, z); K.box(x, h + 1.5, z, 5, 3, 4, 0x6d4a30, BOX + WOOD); K.box(x, h + 3.5, z, 4.4, 4.4, 4.8, 0x35423d, BOX + WOOD, 0, 0, 0.785); K.box(x, h + 1.5, z + 2.04, 1.2, 1.1, 0.05, 0xffd58a, SLAB + GLOW); } for (let i = 0; i < 2; i++) float(duck(), 6 + i * 9, -48, i * 2, 6, 0.06); }
    if (type === 4) {
      for (let i = 0; i < 74; i++) { const back = i < 46, x = back ? -115 + i * 5.1 : (i % 2 ? 1 : -1) * (62 + r(i, 2) * 50), z = back ? -78 - r(i, 3) * 46 : -24 + r(i, 5) * 92, h = (back ? 14 : 9) + r(i, 4) ** 2 * 52, w = 6 + r(i, 6) * 5, c = [0x9fb3bf, 0xb9a893, 0x6f8796, 0xc8c3b8, 0x7c6b62][i % 5], m = i % 3 === 0 ? SLAB + MIRROR : SLAB; if (z > 52 && z < 72) continue; K.box(x, h / 2, z, w, h, w, m > 9 ? 0x6d93a6 : c, m); K.box(x, h + 0.5, z, w * 0.55, 1.4, w * 0.55, 0x59646a, SLAB); for (let q = 2.2; q < h; q += 2.4) m > 9 ? K.box(x, q, z, w + 0.1, 0.16, w + 0.1, 0x3f4f58, SLAB) : K.box(x, q, z, w + 0.08, 1.1, w - 1, 0x3c515d, SLAB + MIRROR); if (h > 40) K.box(x, h + 5, z, 0.3, 9, 0.3, 0xc9ced0, CYL + METAL); }
      for (const z of [-34.5, -70]) K.box(0, 0.25, z, 250, 0.9, 0.6, 0xb9b5aa, BOX + STONE);
      for (let i = -4; i <= 4; i++) { K.box(58, 4.5, -52 + i * 4.6, 7, 0.5, 4.6, 0x8d9a9c, BOX + STONE); if (Math.abs(i) === 2) for (const s of [-1, 1]) K.box(58 + s * 3.2, 7, -52 + i * 4.6, 0.8, 16, 0.8, 0xb5432f, BOX + METAL); }
      for (let i = 0; i < 3; i++) float(boat(0xd94f3f, 0xf5f4ef), -40 + i * 34, -52, i * 2, 12, 0.03);
    }
    if (type === 5) {
      for (let i = 0; i < 5; i++) float(boat([0xe5a33a, 0xd94f3f, 0x2f9fb0][i % 3], 0xf5f4ef), -60 + i * 28, -88 - (i % 2) * 24, i * 1.7, 18, i % 2 ? 0.03 : -0.026);
      for (let i = 0; i < 9; i++) { const x = -36 + i * 9, z = -31 - (i % 2) * 2.5, h = y(x, z); K.box(x, h + 1.1, z, 0.07, 2.3, 0.07, 0xf1ead8, CYL); for (let j = 0; j < 6; j++) K.box(x + Math.cos(j * 1.047) * 0.55, h + 2.15, z + Math.sin(j * 1.047) * 0.55, 1.15, 0.05, 0.95, j % 2 ? [0xd94f3f, 0x2f9fb0, 0xe5a33a][i % 3] : 0xfbf7ec, GEM, -j * 1.047, 0, -0.38); K.box(x + 1.3, h + 0.3, z, 0.7, 0.14, 1.9, 0xf7f2e4, BOX); }
      for (let i = 0; i < 7; i++) K.box(66, 1 + i * 2.3, -40, 4.4 - i * 0.3, 2.35, 4.4 - i * 0.3, i % 2 ? 0xd23f34 : 0xfaf7f0, CYL); K.box(66, 17.2, -40, 2.2, 1.6, 2.2, 0xffeaa8, CYL + GLOW); K.box(66, 18.7, -40, 3, 1.5, 3, 0x3a4146, CONE); for (let i = 0; i < 9; i++) K.box(66 + Math.cos(i * 2.4) * 4, WATER + 0.3, -40 + Math.sin(i * 2.4) * 4, 3.4, 2, 3, 0x7a766d, GEM + STONE, i);
      const gull = [0, 1, 2, 3].map((i) => { const g = part((k) => { k.box(0, 0, 0, 0.2, 0.18, 0.6, 0xffffff, GEM); k.box(0.5, 0.06, 0, 0.95, 0.03, 0.24, 0xf1f3f4, SLAB, 0, 0, 0.25); k.box(-0.5, 0.06, 0, 0.95, 0.03, 0.24, 0xf1f3f4, SLAB, 0, 0, -0.25); }); this.anim.push((t) => { const a = t * 0.16 + i * 1.6; g.position.set(Math.cos(a) * (28 + i * 7), 13 + i * 1.6 + Math.sin(t + i), -42 + Math.sin(a) * 14); g.rotation.set(0, -a, 0.3); }); return g; }); void gull;
    }
    K.flush(S);
    this.update(0);
  }
  update(t) { this.water.u.t.value = t; for (const f of this.anim || []) f(t); }
  // Interior views sit on top of the lower storeys, with the grounds dropped to match.
  view(f) {
    const inside = f != null;
    this.group.visible = f !== 0; this.group.position.y = inside ? -(Math.max(1, f) - 1) * STORY - (f > 1 ? 0.1 : 0.02) : 0;
    this.stories.forEach((g, k) => (g.visible = !inside || k < f - 1));
    this.group.updateMatrixWorld(true);
  }
  openDoors(v) { for (const { d, s } of this.doors) d.position.x = s * (0.52 + 0.98 * v); }
}
