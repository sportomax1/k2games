// Everything placed in the world: people, vehicles, boats, camp gear, canyon walls, plants and wildlife.
import { T, V, PI, clamp, mix, smooth, world, rand, emit } from './world.js';
import { cliffMat, rockMat, sandMat } from './gfx.js';

export const M = (color, roughness = 0.7, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness });
export const mats = {
  sand: sandMat,
  road: M(0x54575a, 0.95),
  white: M(0xf3eedf),
  wood: M(0x9c6a44, 0.8),
  dark: M(0x253840),
  rubber: M(0x263237),
  metal: M(0xc3ccd0, 0.24, 0.85),
  glass: M(0x35525c, 0.08, 0.55),
  red: M(0xad5540),
  teal: M(0x387c7b),
  blue: M(0x376f91),
  green: M(0x6b7750),
  orange: M(0xd09a58),
  tan: M(0xc9a57a, 0.85),
  skin: M(0xd6a379),
  black: M(0x111b1f),
  gold: M(0xd7b77b),
  lips: M(0x8c4a3c, 0.6),
  straw: M(0xd9bd83, 0.95),
  yucca: new T.MeshStandardMaterial({ color: 0x7d9159, roughness: 0.8, side: T.DoubleSide }),
  grass: new T.MeshStandardMaterial({ color: 0xc2a866, roughness: 0.95, side: T.DoubleSide }),
  sage: M(0x8b9a7c, 1),
  juniper: M(0x4a5f3a, 1),
  bark: M(0x6a5040, 1),
  kayak: M(0xe0682f, 0.32),
  heron: M(0x7f93a3, 0.8),
  sheep: M(0xa07f5e, 0.95),
  horn: M(0xcdb48a, 0.7),
  paintRed: M(0x9c3322, 0.28, 0.35),
  paintBlue: M(0x2c5f85, 0.28, 0.35),
  hull: M(0xf6f3ea, 0.22, 0.05),
  bulb: new T.MeshStandardMaterial({ color: 0xffe0a8, emissive: 0xffb75a, emissiveIntensity: 0.2 }),
  cabinGlass: new T.MeshStandardMaterial({
    color: 0x4d7a86,
    roughness: 0.08,
    metalness: 0.4,
    emissive: 0xffb15c,
    emissiveIntensity: 0,
  }),
};
// Materials reused between environments must survive when one is disposed
export const shared = (m) => ((m.userData.shared = true), m);
Object.values(mats).forEach(shared);
// Lamps and cabin windows come on after sunset
export function updateNightLights(night) {
  mats.bulb.emissiveIntensity = 0.15 + night * 2.6;
  mats.cabinGlass.emissiveIntensity = night * 0.75;
}

export function G(parent = world.root, x = 0, y = 0, z = 0) {
  const o = new T.Group();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

export function mesh(geo, mat, x = 0, y = 0, z = 0, p = world.root, shadow = true) {
  const o = new T.Mesh(geo, mat);
  o.position.set(x, y, z);
  o.castShadow = shadow;
  o.receiveShadow = true;
  p.add(o);
  return o;
}

export function sphere(w, h, d, mat, x, y, z, p = world.root) {
  const o = mesh(new T.SphereGeometry(1, 22, 14), mat, x, y, z, p);
  o.scale.set(w, h, d);
  return o;
}

export function cylinder(rt, rb, h, mat, x, y, z, p = world.root, n = 24) {
  return mesh(new T.CylinderGeometry(rt, rb, h, n), mat, x, y, z, p);
}

export function link(a, b, r, mat, p = world.root) {
  const d = b.clone().sub(a),
    o = cylinder(r, r, d.length(), mat, 0, 0, 0, p, 12);
  o.position.copy(a).add(b).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  return o;
}

export function label(text, w = 3, h = 0.75, background = '#ead0a1', foreground = '#273e3e') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const x = c.getContext('2d');
  x.fillStyle = background;
  x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = foreground;
  x.font = 'bold ' + Math.min(72, c.height * 0.56) + 'px system-ui';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, c.width / 2, c.height / 2, c.width - 20);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide });
}

export function sign(text, x, y, z, w = 3, h = 0.7, p = world.root) {
  return mesh(new T.PlaneGeometry(w, h), label(text, w, h), x, y, z, p, false);
}

export function ground(w = 180, d = 180, color = mats.sand, x = 0, z = 0) {
  return box(w, 0.4, d, color, x, -0.23, z, world.root, false);
}

export function block(w, h, d, x, z, color = mats.tan, p = world.root) {
  return box(w, h, d, color, x, h / 2, z, p);
}

export function bounds(x, z, w, d) {
  world.obstacles.push({ x, z, w, d });
}

export function crate(x, y, z, p = world.root, color = mats.wood) {
  const g = G(p, x, y, z);
  box(0.84, 0.58, 0.62, color, 0, 0.29, 0, g);
  for (const a of [-1, 1]) box(0.055, 0.6, 0.64, mats.tan, a * 0.32, 0.29, 0, g);
  box(0.86, 0.06, 0.64, mats.tan, 0, 0.57, 0, g);
  return g;
}

export function cooler(x, y, z, p = world.root) {
  let g = G(p, x, y, z);
  box(1, 0.55, 0.65, mats.blue, 0, 0.28, 0, g);
  box(1.05, 0.11, 0.7, mats.white, 0, 0.6, 0, g);
  for (let a of [-1, 1]) box(0.16, 0.1, 0.27, mats.dark, a * 0.56, 0.4, 0, g);
  return g;
}

export function truck(color = mats.paintRed, p = world.root) {
  let g = G(p);
  box(2.15, 0.58, 4.9, color, 0, 0.76, 0, g);
  box(2.04, 0.53, 1.55, color, 0, 1.25, -1.51, g);
  box(1.99, 0.8, 1.8, color, 0, 1.61, -0.17, g);
  box(1.88, 0.61, 0.08, mats.glass, 0, 1.69, -1.1, g);
  box(1.88, 0.59, 0.08, mats.glass, 0, 1.69, 0.76, g);
  for (let s of [-1, 1]) {
    box(0.07, 0.54, 1.51, mats.glass, s * 1.01, 1.71, -0.17, g);
    box(0.07, 0.65, 0.08, color, s * 1.055, 1.65, -0.12, g);
    box(0.12, 0.25, 0.29, mats.dark, s * 1.17, 1.49, -0.94, g);
    box(0.12, 0.6, 1.6, color, s * 1.01, 1.23, 1.57, g);
    box(0.38, 0.23, 0.09, mats.white, s * 0.76, 1.26, -2.33, g);
    box(0.25, 0.36, 0.12, mats.red, s * 0.82, 1.16, 2.43, g);
    for (let z of [-1.5, 1.55]) {
      let o = cylinder(0.61, 0.61, 0.36, mats.rubber, s * 1.04, 0.61, z, g, 32);
      o.rotation.z = PI / 2;
      let hub = cylinder(0.3, 0.3, 0.39, mats.metal, s * 1.05, 0.61, z, g, 24);
      hub.rotation.z = PI / 2;
      for (let k = 0; k < 8; k++) {
        let a = (k * PI) / 4;
        let sp = box(0.035, 0.22, 0.065, mats.dark, s * 1.25, 0.61 + Math.sin(a) * 0.1, z + Math.cos(a) * 0.1, g);
        sp.rotation.x = a;
      }
    }
  }
  box(1.93, 0.51, 0.12, color, 0, 1.24, 2.34, g);
  box(1.8, 0.12, 1.65, mats.dark, 0, 1.03, 1.56, g);
  box(2.22, 0.19, 0.18, mats.metal, 0, 0.73, -2.49, g);
  box(2.14, 0.2, 0.17, mats.metal, 0, 0.76, 2.49, g);
  box(1.24, 0.35, 0.09, mats.dark, 0, 1.02, -2.4, g);
  return g;
}

export function hull(w, l, h, material, p) {
  const shape = new T.Shape();
  shape.moveTo(-w / 2, -l * 0.43);
  shape.quadraticCurveTo(-w * 0.57, l * 0.25, 0, l * 0.56);
  shape.quadraticCurveTo(w * 0.57, l * 0.25, w / 2, -l * 0.43);
  shape.lineTo(-w / 2, -l * 0.43);
  const geo = new T.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: 0.13,
    bevelSize: 0.13,
    bevelSegments: 4,
    curveSegments: 24,
    steps: 1,
  });
  geo.rotateX(-PI / 2);
  return mesh(geo, material, 0, 0.1, 0, p);
}

export function rail(x1, z1, x2, z2, y, p) {
  link(V(x1, y, z1), V(x2, y, z2), 0.043, mats.metal, p);
  let len = Math.hypot(x2 - x1, z2 - z1),
    n = Math.ceil(len / 1.2);
  for (let i = 0; i <= n; i++) {
    let x = mix(x1, x2, i / n),
      z = mix(z1, z2, i / n);
    link(V(x, y - 0.64, z), V(x, y, z), 0.045, mats.metal, p);
  }
}

export function skiBoat(p = world.root) {
  let g = G(p);
  hull(2.6, 6.4, 0.47, mats.hull, g);
  hull(2.5, 6.3, 0.14, mats.blue, g);
  box(2.17, 0.12, 4.8, mats.tan, 0, 0.59, 0.12, g);
  sphere(0.92, 0.25, 0.8, mats.white, 0, 0.76, -1.55, g);
  for (let x of [-0.76, 0.76]) {
    box(0.65, 0.23, 1.8, mats.white, x, 0.86, 0.83, g);
    box(0.22, 0.52, 1.8, mats.white, x * 1.25, 1.06, 0.83, g);
    box(0.5, 0.34, 0.6, mats.white, x, 0.89, -0.2, g);
  }
  box(1.85, 0.42, 0.12, mats.glass, 0, 1.22, -1.0, g);
  box(0.65, 0.2, 0.52, mats.dark, 0.68, 0.88, -0.83, g);
  let wheel = mesh(new T.TorusGeometry(0.21, 0.035, 10, 24), mats.dark, 0.68, 1.19, -0.55, g);
  wheel.rotation.x = -0.4;
  for (let x of [-1.08, 1.08]) {
    link(V(x, 0.9, 0.45), V(x, 2.25, -0.05), 0.065, mats.metal, g);
    link(V(x, 2.25, -0.05), V(x, 1.05, -1.03), 0.065, mats.metal, g);
  }
  link(V(-1.1, 2.25, -0.05), V(1.1, 2.25, -0.05), 0.06, mats.metal, g);
  box(1.76, 0.1, 0.72, mats.wood, 0, 0.42, 3.1, g);
  return g;
}

export function jetSki(p = world.root) {
  let g = G(p);
  hull(1.18, 3.05, 0.28, mats.hull, g);
  hull(1.12, 2.95, 0.12, mats.orange, g);
  sphere(0.49, 0.26, 0.91, mats.orange, 0, 0.5, -0.5, g);
  sphere(0.31, 0.18, 0.77, mats.dark, 0, 0.62, 0.42, g);
  link(V(0, 0.55, -0.72), V(0, 1.02, -0.49), 0.075, mats.dark, g);
  link(V(-0.36, 1.02, -0.5), V(0.36, 1.02, -0.5), 0.055, mats.dark, g);
  box(0.7, 0.07, 0.7, mats.dark, 0, 0.4, 1.04, g);
  return g;
}

export function trailer(craft, p = world.root) {
  const g = G(p, 0, 0, 5.4);
  let len = craft === 'Ski boat' ? 6.5 : 4.1;
  for (let s of [-1, 1]) {
    box(0.12, 0.18, len, mats.metal, s * 0.75, 0.5, 0, g);
    let tire = cylinder(0.4, 0.4, 0.28, mats.rubber, s * 0.94, 0.4, 0.9, g, 22);
    tire.rotation.z = PI / 2;
    link(V(s * 0.75, 0.55, -len * 0.45), V(0, 0.62, -len * 0.65), 0.08, mats.metal, g);
  }
  for (let z of [-len * 0.32, len * 0.05, len * 0.35]) box(1.6, 0.13, 0.13, mats.metal, 0, 0.53, z, g);
  link(V(0, 0.62, -len * 0.65), V(0, 0.65, -len * 0.71), 0.1, mats.metal, g);
  const b = craft === 'Ski boat' ? skiBoat(g) : jetSki(g);
  b.position.y = 0.58;
  g.userData.craft = b;
  return g;
}

export function houseboat(p = world.root) {
  const g = G(p);
  hull(5.7, 15.8, 0.78, mats.hull, g);
  box(5.7, 0.17, 14.85, mats.wood, 0, 0.9, -0.02, g);
  box(5.55, 0.26, 14.9, mats.dark, 0, 0.55, 0, g);
  box(5.57, 0.14, 14.95, mats.teal, 0, 0.71, 0, g);
  const cabin = G(g);
  box(4.7, 0.13, 9.7, mats.white, 0, 3.55, 0.3, cabin);
  for (const s of [-1, 1]) {
    box(0.15, 0.65, 9.5, mats.white, s * 2.3, 1.25, 0.33, cabin);
    box(0.12, 1.14, 9.2, mats.cabinGlass, s * 2.3, 2.22, 0.33, cabin);
    for (let z = -4.2; z < 5; z += 1.4) box(0.2, 2.43, 0.14, mats.white, s * 2.31, 2.25, z, cabin);
    box(0.16, 0.37, 9.4, mats.white, s * 2.3, 3.35, 0.33, cabin);
  }
  box(4.7, 0.67, 0.14, mats.white, 0, 1.26, -4.53, cabin);
  box(4.56, 1.47, 0.12, mats.cabinGlass, 0, 2.42, -4.53, cabin);
  for (let x of [-1.4, 0, 1.4]) box(0.11, 1.63, 0.2, mats.white, x, 2.4, -4.54, cabin);
  box(4.72, 2.52, 0.14, mats.white, 0, 2.24, 5.11, cabin);
  box(1.0, 1.96, 0.17, mats.cabinGlass, 0, 1.99, 5.21, cabin);
  const interior = G(g);
  box(1.25, 0.76, 2.2, mats.teal, -1.4, 1.35, -1, interior);
  box(0.32, 0.76, 2.2, mats.teal, -1.95, 1.76, -1, interior);
  box(1.06, 0.08, 1.15, mats.wood, 0.05, 1.52, -0.8, interior);
  cylinder(0.1, 0.1, 0.5, mats.metal, 0.05, 1.24, -0.8, interior);
  box(0.83, 0.88, 2.5, mats.white, 1.68, 1.43, 1.5, interior);
  box(0.84, 0.09, 2.5, mats.dark, 1.68, 1.92, 1.5, interior);
  box(1.44, 0.37, 2.2, mats.white, -0.55, 1.17, 3.5, interior);
  box(1.4, 0.16, 1.99, mats.blue, -0.55, 1.42, 3.5, interior);
  box(0.55, 0.13, 0.45, mats.white, -0.55, 1.52, 4.1, interior);
  box(0.64, 0.33, 0.7, mats.dark, 0.95, 1.35, -3.6, interior);
  box(0.7, 0.5, 0.18, mats.dark, 1.2, 1.88, -4.0, interior);
  let w = mesh(new T.TorusGeometry(0.18, 0.03, 9, 24), mats.metal, 1.2, 1.83, -3.8, interior);
  w.rotation.x = -0.4;
  const roof = G(g);
  box(5.2, 0.14, 10.0, mats.white, 0, 3.68, 0.35, roof);
  for (let s of [-1, 1]) {
    rail(s * 2.54, -4.6, s * 2.54, 5.2, 4.38, roof);
    rail(s * 2.77, -7, s * 2.77, -4.6, 1.67, g);
    rail(s * 2.77, 5.25, s * 2.77, 7.1, 1.67, g);
  }
  rail(-2.54, -4.6, 2.54, -4.6, 4.38, roof);
  rail(-2.54, 5.2, 2.54, 5.2, 4.38, roof);
  for (let x of [-1.8, 1.8]) for (let z of [0, 3.1]) link(V(x, 3.73, z), V(x, 5.35, z), 0.065, mats.metal, roof);
  box(4.1, 0.12, 3.65, mats.teal, 0, 5.35, 1.55, roof);
  for (let x of [-1.1, 1.1]) {
    box(0.78, 0.18, 1.94, mats.tan, x, 3.87, -2.6, roof);
    let back = box(0.78, 0.15, 0.9, mats.white, x, 4.12, -3.12, roof);
    back.rotation.x = 0.6;
  }
  for (let z of [-5.7, 6.1]) cylinder(0.15, 0.17, 0.3, mats.metal, 2.1, 1.19, z, g);
  for (let z of [-4, 3]) for (let s of [-1, 1]) sphere(0.21, 0.4, 0.21, mats.white, s * 2.94, 0.66, z, g);
  sign('POWELL PARADISE', 0, 1.22, 7.24, 3.6, 0.42, g);
  glowBulbs([V(-2.54, 4.75, -4.6), V(-2.54, 4.75, 5.2), V(2.54, 4.75, 5.2), V(2.54, 4.75, -4.6), V(-2.54, 4.75, -4.6)], roof);
  g.userData.roof = roof;
  g.userData.cabin = cabin;
  return g;
}

export function dock(x, z, len = 24, p = world.root) {
  const g = G(p, x, 0.25, z);
  box(3.3, 0.38, len, mats.wood, 0, 0, 0, g);
  for (let j = 0; j < Math.floor(len / 0.6); j++) box(3.28, 0.035, 0.022, mats.dark, 0, 0.21, -len / 2 + j * 0.6, g, false);
  for (let s of [-1, 1])
    for (let k = -len / 2 + 1; k < len / 2; k += 5) {
      cylinder(0.135, 0.135, 1.5, mats.wood, s * 1.52, 0.2, k, g);
      box(0.25, 0.12, 0.25, mats.white, s * 1.52, 0.96, k, g);
    }
  return g;
}

export function chair(x, z, p = world.root) {
  let g = G(p, x, 0, z);
  box(0.64, 0.1, 0.61, mats.teal, 0, 0.48, 0, g);
  let b = box(0.65, 0.68, 0.11, mats.teal, 0, 0.79, 0.28, g);
  b.rotation.x = -0.2;
  for (let a of [-1, 1]) {
    link(V(a * 0.28, 0, 0.24), V(a * 0.28, 0.64, -0.22), 0.033, mats.metal, g);
    link(V(a * 0.28, 0, -0.24), V(a * 0.28, 0.76, 0.24), 0.033, mats.metal, g);
    box(0.1, 0.1, 0.58, mats.dark, a * 0.32, 0.69, 0, g);
  }
  return g;
}

export function picnic(x, z) {
  let g = G(world.root, x, 0, z);
  box(2.1, 0.13, 0.9, mats.wood, 0, 0.85, 0, g);
  for (let a of [-1, 1]) {
    link(V(a * 0.65, 0, -0.42), V(a * 0.65, 0.85, 0.42), 0.08, mats.wood, g);
    link(V(a * 0.65, 0, 0.42), V(a * 0.65, 0.85, -0.42), 0.08, mats.wood, g);
    box(2.0, 0.14, 0.35, mats.wood, 0, 0.48, a * 0.76, g);
  }
  return g;
}

export function umbrella(x, z, p = world.root) {
  let g = G(p, x, 0, z);
  link(V(0, 0, 0), V(0, 2.4, 0), 0.055, mats.metal, g);
  let top = mesh(
    new T.ConeGeometry(1.65, 0.5, 48, 1, true),
    new T.MeshStandardMaterial({ color: 0xd7a362, side: T.DoubleSide }),
    0,
    2.4,
    0,
    g,
  );
  return g;
}

export function roadDecor(len = 800) {
  ground(150, len + 100, mats.sand, 0, -len / 2);
  box(14, 0.1, len + 75, mats.road, 0, 0.015, -len / 2, world.root, false);
  for (let z = 30; z > -len - 30; z -= 14) {
    box(0.15, 0.025, 6, mats.gold, 0, 0.085, z, world.root, false);
    for (let x of [-6.2, 6.2]) box(0.12, 0.025, 12, mats.white, x, 0.085, z, world.root, false);
  }
  for (let z = 20; z > -len; z -= 58) {
    for (let s of [-1, 1]) {
      mesa(s * (64 + rand() * 25), z, 25 + rand() * 20, 30 + rand() * 25, 18 + rand() * 30, z * 0.03 + s, rockMat);
      for (let i = 0; i < 3; i++) scrub(s * (14 + rand() * 15), z + rand() * 30);
    }
  }
}

export function canopy(x, z, w, d) {
  let g = G(world.root, x, 0, z);
  for (let a of [-1, 1]) for (let b of [-1, 1]) box(0.22, 4.1, 0.22, mats.white, a * w * 0.43, 2.05, b * d * 0.39, g);
  box(w, 0.38, d, mats.teal, 0, 4.2, 0, g);
  return g;
}

export function gasPump(x, z, p = world.root) {
  let g = G(p, x, 0, z);
  box(0.72, 1.5, 0.55, mats.white, 0, 0.75, 0, g);
  box(0.7, 0.43, 0.55, mats.teal, 0, 1.5, 0, g);
  box(0.51, 0.4, 0.04, mats.dark, 0, 1.2, 0.3, g);
  link(V(0.36, 1.1, 0), V(0.62, 0.3, 0), 0.04, mats.dark, g);
  link(V(0.62, 0.3, 0), V(0.43, 0.85, 0.02), 0.04, mats.dark, g);
  return g;
}

export function building(x, z, w, d, h, title) {
  let g = G(world.root, x, 0, z);
  box(w, h, d, mats.tan, 0, h / 2, 0, g);
  box(w + 0.4, 0.3, d + 0.4, mats.dark, 0, h + 0.15, 0, g);
  box(w * 0.9, 0.68, 0.16, mats.teal, 0, h - 0.45, d / 2 + 0.1, g);
  for (let xx = -w / 2 + 1.5; xx < w / 2 - 1; xx += 3) box(1.8, 1.6, 0.07, mats.cabinGlass, xx, 1.65, d / 2 + 0.05, g);
  sign(title, 0, h - 0.45, d / 2 + 0.22, w * 0.8, 0.65, g);
  return g;
}

export function roomFloor(w, d, x = 0, z = 0) {
  ground(w, d, mats.tan, x, z);
  for (let j = -w / 2; j < w / 2; j += 3) box(0.018, 0.022, d, mats.wood, x + j, 0.012, z, world.root, false);
}

export function bed(x, z) {
  let g = G(world.root, x, 0, z);
  box(2.0, 0.35, 3.2, mats.wood, 0, 0.2, 0, g);
  box(1.94, 0.25, 3.06, mats.white, 0, 0.48, 0, g);
  box(1.92, 0.16, 2.13, mats.teal, 0, 0.69, 0.38, g);
  for (let a of [-1, 1]) box(0.65, 0.2, 0.52, mats.white, a * 0.49, 0.7, -1.03, g);
  box(2.15, 1.25, 0.15, mats.wood, 0, 0.62, -1.65, g);
  return g;
}

export function castle(x, z) {
  let g = G(world.root, x, 0, z);
  for (let a of [-1, 1])
    for (let b of [-1, 1]) {
      cylinder(0.24, 0.29, 0.85, mats.sand, a * 0.64, 0.43, b * 0.64, g, 20);
      cylinder(0.3, 0.3, 0.15, mats.sand, a * 0.64, 0.91, b * 0.64, g, 20);
      for (let q = 0; q < 8; q++) {
        let r = (q * PI) / 4;
        box(0.11, 0.14, 0.11, mats.sand, a * 0.64 + Math.cos(r) * 0.23, 1.04, b * 0.64 + Math.sin(r) * 0.23, g);
      }
    }
  box(1.2, 0.62, 1.2, mats.sand, 0, 0.31, 0, g);
  cylinder(0.33, 0.42, 1.25, mats.sand, 0, 0.71, 0, g, 24);
  cylinder(0, 0.4, 0.5, mats.sand, 0, 1.55, 0, g, 24);
  return g;
}

// Rounded boxes catch the light along their edges, which makes every prop read as a real object.
function roundedBox(w, h, d) {
  const least = Math.min(w, h, d);
  if (least < 0.09 || Math.max(w, h, d) > 13) return new T.BoxGeometry(w, h, d);
  const r = Math.min(0.11, least * 0.28),
    g = new T.BoxGeometry(w, h, d, 4, 4, 4),
    p = g.attributes.position,
    n = g.attributes.normal,
    half = [w / 2, h / 2, d / 2],
    a = [0, 0, 0],
    c = [0, 0, 0];
  // Pull the outer rows into the corner arcs, then project them onto the rounded surface
  const steps = [-1, -0.5, 0, 0.5, 1];
  for (let i = 0; i < p.count; i++) {
    a[0] = p.getX(i);
    a[1] = p.getY(i);
    a[2] = p.getZ(i);
    for (let k = 0; k < 3; k++) {
      const s = steps[Math.round((a[k] / half[k]) * 2) + 2];
      a[k] = Math.abs(s) === 0.5 ? Math.sign(s) * (half[k] - r * 0.6) : s * half[k];
      c[k] = clamp(a[k], -half[k] + r, half[k] - r);
    }
    const v = V(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
    if (v.lengthSq() < 1e-9) v.set(n.getX(i), n.getY(i), n.getZ(i));
    v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    p.setXYZ(i, c[0] + v.x * r, c[1] + v.y * r, c[2] + v.z * r);
  }
  return g;
}
export function box(w, h, d, mat, x = 0, y = 0, z = 0, p = world.root, shadow = true) {
  return mesh(roundedBox(w, h, d), mat, x, y, z, p, shadow);
}
function capsule(r1, r2, len, mat, p, y = 0) {
  // Tapered limb hanging down from its joint
  const pts = [];
  for (let i = 0; i <= 5; i++)
    pts.push(new T.Vector2(Math.max(0.001, Math.sin((i / 5) * PI * 0.5) * r2), -len - Math.cos((i / 5) * PI * 0.5) * r2));
  for (let i = 0; i <= 5; i++)
    pts.push(new T.Vector2(Math.max(0.001, Math.cos((i / 5) * PI * 0.5) * r1), Math.sin((i / 5) * PI * 0.5) * r1));
  return mesh(new T.LatheGeometry(pts, 14), mat, 0, y, 0, p);
}
function lathe(points, mat, p, y = 0, sz = 1) {
  const o = mesh(
    new T.LatheGeometry(
      points.map(([r, h]) => new T.Vector2(r, h)),
      22,
    ),
    mat,
    0,
    y,
    0,
    p,
  );
  o.scale.z = sz;
  return o;
}

const SKIN = [0xe0ac86, 0x8d5a3b, 0xf0c5a2, 0xb97b52, 0x6b4129].map((c) => shared(M(c, 0.62)));
const HAIR = [0x2b1b12, 0x120e0d, 0xb98a4b, 0x55301b, 0x8d8a86].map((c) => shared(M(c, 0.85)));
const CLOTH = [0x2f4f63, 0xc9a26b, 0x7c3f35, 0x43614f, 0x33383f].map((c) => shared(M(c, 0.9)));
let people = 0;
export const resetPeople = () => (people = 0);

export function human(color = mats.teal, p = world.root, look = people++) {
  const g = G(p),
    body = G(g),
    skin = SKIN[look % 5],
    hair = HAIR[(look * 2 + 1) % 5],
    shorts = CLOTH[look % 5],
    long = look % 2 === 1;
  lathe(
    [
      [0.001, 0],
      [0.12, 0.005],
      [0.165, 0.04],
      [0.16, 0.14],
      [0.15, 0.22],
      [0.175, 0.36],
      [0.195, 0.47],
      [0.17, 0.54],
      [0.09, 0.585],
      [0.06, 0.6],
    ],
    color,
    body,
    0.9,
    0.68,
  );
  lathe(
    [
      [0.001, 0],
      [0.15, 0],
      [0.172, 0.05],
      [0.166, 0.14],
      [0.155, 0.17],
    ],
    shorts,
    body,
    0.8,
    0.74,
  );
  capsule(0.052, 0.055, 0.08, skin, body, 1.55);
  const head = G(body, 0, 1.68, 0);
  sphere(0.108, 0.135, 0.122, skin, 0, 0, 0, head);
  sphere(0.07, 0.06, 0.07, skin, 0, -0.075, -0.04, head);
  sphere(0.016, 0.026, 0.024, skin, 0, -0.012, -0.124, head);
  for (const s of [-1, 1]) {
    sphere(0.018, 0.03, 0.02, skin, s * 0.108, -0.005, 0.006, head);
    if (look % 3 === 0) sphere(0.036, 0.026, 0.014, mats.black, s * 0.043, 0.022, -0.114, head);
    else sphere(0.013, 0.016, 0.008, mats.black, s * 0.042, 0.02, -0.117, head);
  }
  box(0.05, 0.008, 0.01, mats.lips, 0, -0.06, -0.113, head, false);
  if (look % 3 === 0) box(0.21, 0.012, 0.012, mats.black, 0, 0.03, -0.1, head, false);
  // Hair, with a cap, sun hat or bare head on top
  sphere(0.118, 0.12, 0.128, hair, 0, 0.034, 0.018, head);
  if (long) sphere(0.105, 0.17, 0.06, hair, 0, -0.07, 0.09, head);
  sphere(0.099, 0.09, 0.06, skin, 0, 0.0, -0.068, head);
  if (look % 4 === 0) {
    const cap = lathe(
      [
        [0.128, 0],
        [0.126, 0.05],
        [0.09, 0.105],
        [0.001, 0.125],
      ],
      CLOTH[(look + 2) % 5],
      head,
      0.045,
      1.04,
    );
    cap.castShadow = true;
    const brim = sphere(0.1, 0.012, 0.1, CLOTH[(look + 2) % 5], 0, 0.058, -0.13, head);
    brim.rotation.x = 0.12;
  } else if (look % 4 === 1)
    lathe(
      [
        [0.27, 0],
        [0.26, 0.012],
        [0.13, 0.03],
        [0.12, 0.1],
        [0.08, 0.13],
        [0.001, 0.135],
      ],
      mats.straw,
      head,
      0.05,
    );
  const legs = [],
    arms = [],
    knees = [],
    elbows = [];
  for (const s of [-1, 1]) {
    const leg = G(g, s * 0.088, 0.87, 0);
    capsule(0.093, 0.085, 0.2, shorts, leg);
    capsule(0.075, 0.055, 0.4, skin, leg);
    const knee = G(leg, 0, -0.4, 0);
    capsule(0.058, 0.04, 0.37, skin, knee);
    sphere(0.053, 0.042, 0.12, CLOTH[(look + 4) % 5], 0, -0.415, -0.045, knee);
    legs.push(leg);
    knees.push(knee);
    const arm = G(g, s * 0.186, 1.4, 0);
    arm.rotation.z = s * 0.1;
    capsule(0.06, 0.055, 0.14, color, arm);
    capsule(0.048, 0.04, 0.26, skin, arm);
    const elbow = G(arm, 0, -0.27, 0);
    elbow.rotation.x = 0.22;
    capsule(0.041, 0.03, 0.22, skin, elbow);
    sphere(0.036, 0.055, 0.042, skin, 0, -0.27, -0.005, elbow);
    arms.push(arm);
    elbows.push(elbow);
  }
  // Small parts do not need to cost a shadow draw
  head.traverse((o) => (o.castShadow = false));
  g.userData = { legs, arms, knees, elbows, body, head };
  return g;
}
export function gait(g, t, amount) {
  const u = g.userData;
  if (!u.legs) return;
  const w = t * 8;
  u.legs.forEach((l, i) => (l.rotation.x = Math.sin(w + i * PI) * amount));
  u.knees.forEach((l, i) => (l.rotation.x = -Math.max(0, Math.cos(w + i * PI)) * amount * 1.5));
  u.arms.forEach((l, i) => (l.rotation.x = -Math.sin(w + i * PI) * amount * 0.8 + (amount ? 0 : Math.sin(t * 1.4) * 0.03)));
  u.elbows.forEach((l) => (l.rotation.x = 0.2 + amount * 0.8));
  u.body.position.y = Math.abs(Math.cos(w)) * amount * 0.05;
}
// Poses for things people do; any joint not listed relaxes
export function pose(g, { arm = [0, 0], elbow = [0.2, 0.2], leg = [0, 0], knee = [0, 0], spread = 0.1, lean = 0 } = {}) {
  const u = g.userData;
  for (let i = 0; i < 2; i++) {
    u.arms[i].rotation.set(arm[i], 0, (i ? 1 : -1) * spread);
    u.elbows[i].rotation.x = elbow[i];
    u.legs[i].rotation.set(leg[i], 0, 0);
    u.knees[i].rotation.x = -knee[i];
  }
  u.body.rotation.x = -lean;
}

// ---- Canyon ----
function gridMesh(cols, rows, at, mat, flip = false) {
  const verts = [],
    idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) verts.push(...at(i / cols, j / rows));
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i,
        b = a + cols + 1;
      flip ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return mesh(geo, mat, 0, 0, 0, world.root, false);
}
const wob = (x, s = 0) => Math.sin(x + s) * 0.5 + Math.sin(x * 2.17 + s * 1.7) * 0.3 + Math.sin(x * 4.9 + s * 2.3) * 0.2;
// Setback of a sandstone face: near-vertical walls broken by two eroded ledges and a rounded rim
const terrace = (v) => 1.6 * v + 3.2 * smooth(0.26, 0.31, v) + 4.6 * smooth(0.58, 0.64, v) + 9 * smooth(0.9, 1, v) ** 2;

export function mesa(x, z, rx, rz, h, s = 0, mat = cliffMat) {
  const mean = (rx + rz) / 2;
  const o = gridMesh(
    72,
    30,
    (u, v) => {
      const a = u * PI * 2,
        lift = v < 0.93 ? v / 0.93 : 1,
        cap = v < 0.93 ? 1 : 1 - (v - 0.93) / 0.07,
        flute = 1 + 0.09 * wob(a * 3, s) + 0.035 * wob(a * 9 + lift, s * 2),
        inset = Math.max(0.12, 1 - (terrace(lift) * Math.min(1, mean / 26)) / mean);
      const r = flute * inset * (cap < 1 ? Math.sqrt(cap) : 1);
      const y = -2 + (h + 2) * (lift + 0.012 * wob(a * 4 + s, s)) + (1 - cap) * 0.6;
      return [x + Math.cos(a) * rx * r, y, z + Math.sin(a) * rz * r];
    },
    mat,
  );
  return o;
}
export function cliffs() {
  // Two continuous canyon walls with alcoves, buttresses and a flat rim
  for (const side of [-1, 1]) {
    const s = side * 3.1;
    gridMesh(
      230,
      30,
      (u, v) => {
        const z = 190 - u * 620,
          open = smooth(60, 190, z),
          h = (34 + 16 * wob(z * 0.017, s) + 7 * wob(z * 0.05, s)) * (1 - open * 0.55),
          lift = Math.min(1, v / 0.88),
          back = v > 0.88 ? ((v - 0.88) / 0.12) ** 2 * 150 : 0;
        const bays =
          9 + 13 * wob(z * 0.028, s) + 5 * wob(z * 0.09 + lift * 0.4, s * 2) + 1.5 * wob(z * 0.4, s) * (1 - lift * 0.5);
        const x = side * (66 + Math.max(-3, bays) + open * 40 + terrace(lift) * 1.35 + back);
        return [x, -2 + (h + 2) * lift + (back ? wob(z * 0.06 + back * 0.05, s) * 1.5 : 0), z];
      },
      cliffMat,
      side < 0,
    );
  }
  mesa(-46, -345, 56, 50, 55, 8);
  mesa(50, -348, 52, 55, 50, 9);
  mesa(0, -400, 74, 48, 66, 2);
  // Distant buttes above the rim
  mesa(-150, -210, 26, 22, 92, 4);
  mesa(165, -120, 30, 24, 84, 6);
  mesa(-170, 30, 34, 26, 78, 1);
  mesa(140, 150, 26, 30, 62, 3);
}
export function boulder(x, z, size = 1, p = world.root) {
  const geo = new T.IcosahedronGeometry(size, 3),
    a = geo.attributes.position,
    s = rand() * 9;
  for (let i = 0; i < a.count; i++) {
    const v = V(a.getX(i), a.getY(i), a.getZ(i)),
      k = 1 + 0.16 * Math.sin((v.x / size) * 3.1 + s) * Math.cos((v.z / size) * 2.7 + s) + 0.07 * Math.sin((v.y / size) * 9);
    a.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  geo.computeVertexNormals();
  const o = mesh(geo, rockMat, x, size * 0.3, z, p);
  o.scale.set(1.25, 0.68, 0.95);
  o.rotation.set(rand() * 0.3, rand() * PI, rand() * 0.3);
  return o;
}
function blades(count, height, spread, mat, p, width = 0.02) {
  const verts = [],
    idx = [];
  for (let i = 0; i < count; i++) {
    const a = rand() * PI * 2,
      r = rand() * spread * 0.25,
      out = spread * (0.35 + rand() * 0.75),
      h = height * (0.6 + rand() * 0.5),
      cx = Math.cos(a),
      sz = Math.sin(a),
      n = verts.length / 3;
    verts.push(cx * r - sz * width, 0, sz * r + cx * width, cx * r + sz * width, 0, sz * r - cx * width);
    verts.push(
      cx * (r + out * 0.4) - sz * width * 0.8,
      h * 0.65,
      sz * (r + out * 0.4) + cx * width * 0.8,
      cx * (r + out * 0.4) + sz * width * 0.8,
      h * 0.65,
      sz * (r + out * 0.4) - cx * width * 0.8,
    );
    verts.push(cx * (r + out), h, sz * (r + out));
    idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2, n + 2, n + 3, n + 4);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return mesh(g, mat, 0, 0, 0, p);
}
export function scrub(x, z, p = world.root) {
  const g = G(p, x, 0.12, z),
    kind = rand();
  if (kind < 0.35) blades(34, 0.75, 0.4, mats.yucca, g, 0.022);
  else if (kind < 0.7) blades(60, 0.55, 0.32, mats.grass, g, 0.01);
  else {
    // Sagebrush: a lumpy cloud of tiny leaves
    for (let i = 0; i < 5; i++) {
      const o = mesh(
        new T.IcosahedronGeometry(0.24 + rand() * 0.14, 1),
        mats.sage,
        (rand() - 0.5) * 0.55,
        0.24 + rand() * 0.18,
        (rand() - 0.5) * 0.55,
        g,
      );
      o.scale.y = 0.75;
    }
  }
  g.rotation.y = rand() * 6;
  g.scale.setScalar(0.8 + rand() * 0.8);
  return g;
}
export function juniper(x, z, y = 0, size = 1) {
  const g = G(world.root, x, y, z);
  g.scale.setScalar(size);
  link(V(0, 0, 0), V(0.18, 0.7, 0.05), 0.13, mats.bark, g);
  link(V(0.18, 0.7, 0.05), V(-0.15, 1.5, -0.1), 0.09, mats.bark, g);
  link(V(0.1, 0.55, 0), V(0.7, 1.25, 0.2), 0.06, mats.bark, g);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4,
      h = 1 + (i / 13) * 1.5,
      r = 0.85 * (1 - (i / 13) ** 2) + 0.1,
      geo = new T.IcosahedronGeometry(0.36 + rand() * 0.2, 2),
      q = geo.attributes.position;
    for (let k = 0; k < q.count; k++) {
      const j = 0.82 + 0.36 * Math.abs(Math.sin(q.getX(k) * 23 + i) * Math.cos(q.getZ(k) * 19 + q.getY(k) * 21));
      q.setXYZ(k, q.getX(k) * j, q.getY(k) * j * 0.85, q.getZ(k) * j);
    }
    geo.computeVertexNormals();
    mesh(geo, i % 6 ? mats.juniper : mats.sage, Math.cos(a) * r + 0.1, h, Math.sin(a) * r, g);
  }
  return g;
}
export function beach(x, z, w = 50, d = 44) {
  // Dry sand slopes away under the lake so the shoreline is a real edge
  const pad = 16,
    geo = new T.PlaneGeometry(w + pad, d + pad, 70, 64).rotateX(-PI / 2),
    a = geo.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const px = a.getX(i),
      pz = a.getZ(i),
      dx = Math.abs(px) - w / 2,
      dz = Math.abs(pz) - d / 2,
      out = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) + wob(px * 0.18 + pz * 0.21) * 0.9;
    a.setY(i, 0.23 + Math.sin(px * 0.25) * 0.05 * Math.sin(pz * 0.24) - 1.6 * smooth(-1.6, 7, out));
  }
  geo.computeVertexNormals();
  mesh(geo, mats.sand, x, 0, z, world.root, false);
  for (let i = 0; i < 34; i++) {
    const bx = x + (rand() - 0.5) * w * 0.94,
      bz = z + (rand() - 0.5) * d * 0.94;
    if (Math.abs(bx - x) > w * 0.36) boulder(bx, bz, 0.4 + rand() * 1.3);
    if (bz < z - 6 && rand() > 0.3) scrub(bx, bz);
  }
}
export function campfire(x, z, y = 0.2) {
  const g = G(world.root, x, y, z);
  for (let i = 0; i < 11; i++) boulder(Math.cos((i / 11) * PI * 2) * 0.68, Math.sin((i / 11) * PI * 2) * 0.68, 0.17, g);
  for (let i = 0; i < 5; i++) {
    const r = (i * PI * 2) / 5;
    link(V(Math.cos(r) * 0.46, 0.05, Math.sin(r) * 0.46), V(-Math.cos(r) * 0.08, 0.42, -Math.sin(r) * 0.08), 0.06, mats.bark, g);
  }
  const flames = [];
  for (let i = 0; i < 6; i++) {
    const m = new T.MeshBasicMaterial({
      color: i < 3 ? 0xff7a1e : 0xffd466,
      transparent: true,
      opacity: 0.8,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    flames.push(
      mesh(
        new T.ConeGeometry(i < 3 ? 0.24 : 0.13, i < 3 ? 0.95 : 0.6, 9, 1, true),
        m,
        Math.cos(i * 2.1) * 0.12,
        i < 3 ? 0.55 : 0.42,
        Math.sin(i * 2.1) * 0.12,
        g,
        false,
      ),
    );
  }
  const light = new T.PointLight(0xff8a3c, 0, 26, 1.7);
  light.position.set(0, 1.1, 0);
  g.add(light);
  let due = 0;
  world.animated.push((t, dt) => {
    flames.forEach((f, i) => {
      f.scale.set(1 + 0.12 * Math.sin(t * 9 + i * 2), 0.8 + 0.28 * Math.sin(t * 7.3 + i * 1.7), 1);
      f.rotation.set(0.14 * Math.sin(t * 5 + i), t * 0.7 + i, 0.14 * Math.cos(t * 6 + i));
    });
    light.intensity = (5 + world.night * 34) * (0.9 + 0.1 * Math.sin(t * 13) + 0.06 * Math.sin(t * 23));
    due -= dt;
    if (due < 0) {
      due = 0.1;
      const p = V(x + (Math.random() - 0.5) * 0.4, y + 0.7, z + (Math.random() - 0.5) * 0.4);
      emit(p, V((Math.random() - 0.5) * 0.5, 1.2 + Math.random(), (Math.random() - 0.5) * 0.5), {
        life: 1.5,
        size: 0.045,
        color: 0xffa040,
        gravity: -0.3,
        alpha: 1,
      });
      if (Math.random() < 0.35) emit(p, V(0.15, 0.8, 0.05), { life: 3.2, size: 0.8, color: 0x6e6a66, alpha: 0.09 });
    }
  });
  return g;
}

// ---- Camp gear ----
export function glowBulbs(points, p = world.root) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      n = Math.ceil(a.distanceTo(b) / 0.8);
    let last = a;
    for (let k = 1; k <= n; k++) {
      const q = a.clone().lerp(b, k / n);
      q.y -= Math.sin((k / n) * PI) * 0.45;
      link(last, q, 0.012, mats.dark, p).castShadow = false;
      if (k < n) sphere(0.055, 0.075, 0.055, mats.bulb, q.x, q.y - 0.07, q.z, p).castShadow = false;
      last = q;
    }
  }
}
export function guitar(p) {
  const g = G(p, 0.02, 1.08, -0.24);
  g.rotation.set(0, 0, 0.32);
  for (const [r, x] of [
    [0.2, 0.2],
    [0.155, -0.04],
  ]) {
    const o = cylinder(r, r, 0.09, mats.orange, x, 0, 0, g);
    o.rotation.x = PI / 2;
  }
  const hole = cylinder(0.05, 0.05, 0.094, mats.black, 0.03, 0, 0, g);
  hole.rotation.x = PI / 2;
  box(0.62, 0.05, 0.035, mats.bark, -0.42, 0, -0.045, g);
  box(0.14, 0.085, 0.03, mats.dark, -0.78, 0, -0.045, g);
  return g;
}
export function lantern(x, y, z, p = world.root) {
  const g = G(p, x, y, z);
  cylinder(0.09, 0.11, 0.05, mats.dark, 0, 0.03, 0, g);
  cylinder(0.07, 0.07, 0.2, mats.bulb, 0, 0.15, 0, g).castShadow = false;
  cylinder(0.03, 0.1, 0.06, mats.dark, 0, 0.28, 0, g);
  return g;
}
export function tent(x, z, ry, color) {
  const g = G(world.root, x, 0.2, z);
  g.rotation.y = ry;
  const m = new T.MeshStandardMaterial({ color, roughness: 0.75, side: T.DoubleSide, emissive: 0xffa648, emissiveIntensity: 0 });
  const o = mesh(new T.SphereGeometry(1.55, 6, 5, 0, PI * 2, 0, PI / 2), m, 0, 0, 0, g);
  o.scale.set(1, 0.92, 1.15);
  const door = mesh(new T.CircleGeometry(0.62, 3), mats.dark, 0, 0.42, 1.52, g, false);
  door.rotation.set(-0.42, 0, PI / 2);
  world.animated.push(() => (m.emissiveIntensity = world.night * 0.16));
  return g;
}
export function telescope(x, z, y = 0.22, p = world.root) {
  const g = G(p, x, y, z);
  for (let i = 0; i < 3; i++)
    link(V(0, 1.05, 0), V(Math.cos(i * 2.09) * 0.42, 0, Math.sin(i * 2.09) * 0.42), 0.028, mats.metal, g);
  const tube = G(g, 0, 1.18, 0);
  tube.rotation.x = 0.85;
  const barrel = cylinder(0.105, 0.09, 1.15, mats.white, 0, 0, -0.2, tube);
  barrel.rotation.x = PI / 2;
  const hood = cylinder(0.12, 0.12, 0.2, mats.dark, 0, 0, -0.8, tube);
  hood.rotation.x = PI / 2;
  cylinder(0.035, 0.035, 0.2, mats.dark, 0, 0.12, 0.33, tube);
  return g;
}
export function kayak(p = world.root) {
  const g = G(p),
    paint = shared(mats.kayak),
    geo = new T.SphereGeometry(1, 28, 14),
    a = geo.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const z = a.getZ(i),
      y = a.getY(i);
    a.setXYZ(i, a.getX(i) * 0.38 * (1 - Math.abs(z) ** 3 * 0.4), y * (y > 0 ? 0.13 : 0.22) + Math.abs(z) ** 4 * 0.2, z * 2.05);
  }
  geo.computeVertexNormals();
  mesh(geo, paint, 0, 0.16, 0, g);
  const rim = mesh(new T.TorusGeometry(0.3, 0.035, 8, 24), mats.dark, 0, 0.31, 0.15, g);
  rim.rotation.x = PI / 2;
  rim.scale.y = 1.55;
  const pit = mesh(new T.CircleGeometry(0.3, 20), mats.black, 0, 0.305, 0.15, g, false);
  pit.rotation.x = -PI / 2;
  pit.scale.y = 1.5;
  const paddle = G(g, 0, 0.78, -0.18);
  link(V(-1.05, 0, 0), V(1.05, 0, 0), 0.018, mats.dark, paddle);
  for (const s of [-1, 1]) sphere(0.2, 0.09, 0.02, mats.gold, s * 1.15, 0, 0, paddle);
  g.userData.paddle = paddle;
  return g;
}
export function tube(p = world.root) {
  const g = G(p),
    o = mesh(new T.TorusGeometry(0.72, 0.28, 16, 40), mats.kayak, 0, 0.2, 0, g);
  o.rotation.x = PI / 2;
  cylinder(0.7, 0.7, 0.08, mats.dark, 0, 0.18, 0, g);
  return g;
}

// ---- Wildlife ----
export function heron(x, z, y = 0) {
  const g = G(world.root, x, y, z);
  for (const s of [-1, 1]) link(V(s * 0.06, 0, 0), V(s * 0.05, 0.62, 0.03), 0.014, mats.dark, g);
  const b = sphere(0.14, 0.15, 0.32, mats.heron, 0, 0.76, 0.05, g);
  b.rotation.x = 0.35;
  const neck = G(g, 0, 0.86, -0.18);
  link(V(0, 0, 0), V(0, 0.2, -0.13), 0.04, mats.heron, neck);
  link(V(0, 0.2, -0.13), V(0, 0.42, -0.02), 0.032, mats.white, neck);
  link(V(0, 0.42, -0.02), V(0, 0.56, -0.1), 0.03, mats.white, neck);
  sphere(0.045, 0.045, 0.08, mats.white, 0, 0.58, -0.13, neck);
  const bill = mesh(new T.ConeGeometry(0.02, 0.24, 8), mats.gold, 0, 0.57, -0.3, neck);
  bill.rotation.x = -PI / 2;
  world.animated.push((t) => (neck.rotation.x = 0.3 * Math.max(0, Math.sin(t * 0.5 + x)) ** 8 * 2 - 0.02));
  return g;
}
export function bighorn(x, z, y = 0, ry = 0) {
  const g = G(world.root, x, y, z);
  g.rotation.y = ry;
  sphere(0.27, 0.3, 0.58, mats.sheep, 0, 0.92, 0, g);
  sphere(0.23, 0.27, 0.22, mats.white, 0, 0.95, 0.46, g);
  for (const s of [-1, 1]) for (const zz of [-0.36, 0.36]) link(V(s * 0.14, 0.75, zz), V(s * 0.15, 0, zz), 0.05, mats.sheep, g);
  const head = G(g, 0, 1.18, -0.52);
  link(V(0, -0.12, 0.12), V(0, 0.16, -0.08), 0.13, mats.sheep, head);
  const snout = sphere(0.1, 0.12, 0.2, mats.sheep, 0, 0.18, -0.2, head);
  snout.rotation.x = -0.4;
  sphere(0.07, 0.07, 0.06, mats.white, 0, 0.08, -0.36, head);
  for (const s of [-1, 1]) {
    const horn = mesh(new T.TorusGeometry(0.17, 0.05, 10, 24, PI * 1.45), mats.horn, s * 0.14, 0.24, 0.02, head);
    horn.rotation.set(0, PI / 2 + s * 0.35, 0.3);
  }
  world.animated.push((t) => (head.rotation.x = -0.5 * smooth(0.2, 0.7, Math.sin(t * 0.22 + x))));
  return g;
}
export function eagle(cx, cz, radius, height) {
  const g = G(world.root);
  sphere(0.17, 0.15, 0.48, mats.bark, 0, 0, 0, g);
  sphere(0.11, 0.1, 0.14, mats.white, 0, 0.04, -0.48, g);
  const tail = box(0.32, 0.03, 0.34, mats.white, 0, 0, 0.58, g);
  tail.castShadow = false;
  const wings = [-1, 1].map((s) => {
    const w = G(g, s * 0.12, 0.04, 0);
    box(1.15, 0.035, 0.44, mats.bark, s * 0.55, 0, 0, w);
    for (let i = 0; i < 4; i++)
      box(0.46, 0.02, 0.07, mats.dark, s * 1.28, 0, -0.16 + i * 0.11, w).rotation.y = s * (0.3 - i * 0.2);
    return w;
  });
  world.animated.push((t) => {
    const a = t * 0.17;
    g.position.set(cx + Math.cos(a) * radius, height + Math.sin(t * 0.3) * 2, cz + Math.sin(a) * radius * 0.7);
    g.rotation.set(0, -a, 0.22, 'YXZ');
    g.visible = world.night < 0.6;
    const flap = Math.max(0, Math.sin(t * 0.45)) ** 6 * Math.sin(t * 9) * 0.45 + 0.12;
    wings[0].rotation.z = -flap;
    wings[1].rotation.z = flap;
  });
  return g;
}
export function lizard(x, z, y) {
  const g = G(world.root, x, y, z);
  sphere(0.05, 0.035, 0.15, mats.juniper, 0, 0.05, 0, g);
  sphere(0.04, 0.032, 0.06, mats.gold, 0, 0.07, -0.18, g);
  const tail = mesh(new T.ConeGeometry(0.03, 0.34, 8), mats.juniper, 0, 0.04, 0.3, g);
  tail.rotation.x = PI / 2;
  for (const s of [-1, 1])
    for (const zz of [-0.09, 0.09]) link(V(s * 0.03, 0.05, zz), V(s * 0.12, 0, zz - 0.03), 0.012, mats.juniper, g);
  g.scale.setScalar(1.6);
  world.animated.push(
    (t) => (g.children[0].position.y = 0.05 + 0.015 * Math.abs(Math.sin(t * 5)) * (Math.sin(t * 0.6) > 0.4 ? 1 : 0)),
  );
  return g;
}
export function fishModel(color, belly, length = 0.5, p = world.root) {
  const g = G(p),
    m = M(color, 0.3, 0.25),
    b = M(belly, 0.35, 0.2);
  sphere(0.13, 0.26, 0.5, m, 0, 0, 0, g);
  sphere(0.12, 0.17, 0.44, b, 0, -0.08, -0.02, g);
  const fin = (w, h, x, y, z, rx = 0) => {
    const f = mesh(new T.ConeGeometry(w, h, 3), m, x, y, z, g);
    f.scale.x = 0.15;
    f.rotation.x = rx;
  };
  fin(0.2, 0.42, 0, 0, 0.6, -PI / 2);
  fin(0.2, 0.26, 0, 0.27, 0.05, 0.25);
  fin(0.09, 0.16, 0, -0.26, 0.15, PI);
  for (const s of [-1, 1]) sphere(0.02, 0.03, 0.03, mats.black, s * 0.09, 0.06, -0.35, g);
  g.scale.setScalar(length);
  return g;
}
export function petroglyphs(x, y, z, ry) {
  // Ancient-style carvings: sheep, spiral, hands and a sun pecked into dark desert varnish
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const k = c.getContext('2d'),
    g = k.createRadialGradient(512, 256, 120, 512, 256, 520);
  g.addColorStop(0, 'rgba(58,28,20,.94)');
  g.addColorStop(0.7, 'rgba(66,32,22,.85)');
  g.addColorStop(1, 'rgba(80,40,26,0)');
  k.fillStyle = g;
  k.fillRect(0, 0, 1024, 512);
  k.strokeStyle = '#dca273';
  k.lineWidth = 9;
  k.lineCap = 'round';
  const line = (...p) => {
    k.beginPath();
    p.forEach(([a, b], i) => (i ? k.lineTo(a, b) : k.moveTo(a, b)));
    k.stroke();
  };
  for (const [a, b, s] of [
    [250, 300, 1],
    [390, 360, 0.75],
    [560, 350, 0.9],
  ]) {
    line([a, b], [a + 95 * s, b]);
    line([a, b + 14 * s], [a + 95 * s, b + 14 * s]);
    for (const l of [5, 25, 72, 92]) line([a + l * s, b + 14 * s], [a + l * s, b + 62 * s]);
    line([a, b], [a - 24 * s, b - 24 * s]);
    k.beginPath();
    k.arc(a + 2 * s, b - 34 * s, 24 * s, PI * 0.9, PI * 1.95);
    k.stroke();
  }
  k.beginPath();
  for (let a = 0; a < 20; a += 0.15) k.lineTo(690 + Math.cos(a) * a * 3.3, 180 + Math.sin(a) * a * 3.3);
  k.stroke();
  k.beginPath();
  k.arc(400, 150, 34, 0, 7);
  k.stroke();
  for (let a = 0; a < 7; a += PI / 4)
    line([400 + Math.cos(a) * 48, 150 + Math.sin(a) * 48], [400 + Math.cos(a) * 72, 150 + Math.sin(a) * 72]);
  line([820, 230], [820, 330], [790, 400]);
  line([820, 330], [850, 400]);
  line([770, 220], [820, 262], [870, 220]);
  k.beginPath();
  k.arc(820, 202, 22, 0, 7);
  k.stroke();
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const o = mesh(
    new T.PlaneGeometry(8, 4),
    new T.MeshStandardMaterial({ map: tex, transparent: true, roughness: 1 }),
    x,
    y,
    z,
    world.root,
    false,
  );
  o.rotation.y = ry;
  return o;
}
