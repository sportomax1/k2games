// The parts an arena is put together from: trusses, lamp cans, line-array speakers, a catwalk,
// aisle rails and player tunnels. Each part is a list of boxes; a whole set is merged into one mesh.
import * as T from 'three';
import { ringAt, ringLen, TIERS, SECTIONS } from './ring.js';
import { mergeBoxes, cv, ctex, css } from './arena.js';

const PI = Math.PI,
  box = (w, h, d, x = 0, y = 0, z = 0) => new T.BoxGeometry(w, h, d).translate(x, y, z);

// A box between two points.
function bar(a, b, r) {
  const v = new T.Vector3().subVectors(b, a),
    g = new T.BoxGeometry(r, r, v.length());
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), v.clone().normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
// Square lattice truss along x, `len` long.
function truss(len, s = 0.42, r = 0.045) {
  const L = [],
    h = s / 2,
    n = Math.round(len / 0.9),
    V = (x, y, z) => new T.Vector3(x, y, z);
  for (const y of [-h, h]) for (const z of [-h, h]) L.push(box(len, r, r, 0, y, z));
  for (let i = 0; i < n; i++) {
    const a = -len / 2 + (i * len) / n,
      b = a + len / n,
      f = i % 2 ? 1 : -1;
    for (const z of [-h, h]) L.push(bar(V(a, -h * f, z), V(b, h * f, z), r * 0.6));
    L.push(bar(V(a, -h, -h * f), V(b, -h, h * f), r * 0.6));
  }
  return L;
}
// A curved hang of speaker cabinets, facing +z.
function array(n = 8) {
  const L = [box(1.0, 0.1, 0.7, 0, 0.2, 0), box(0.04, 5, 0.04, -0.3, 2.7, 0), box(0.04, 5, 0.04, 0.3, 2.7, 0)];
  let y = 0,
    z = 0,
    a = 0;
  for (let i = 0; i < n; i++) {
    const g = box(1.05, 0.29, 0.52);
    g.rotateX(a);
    L.push(g.translate(0, y, z));
    y -= 0.31 * Math.cos(a);
    z -= 0.31 * Math.sin(a);
    a += 0.012 + i * 0.013;
  }
  return L;
}
const place = (L, x, y, z, ry = 0) => L.map(g => g.rotateY(ry).translate(x, y, z));

export function kit(ar, low) {
  const steel = [],
    black = [],
    rail = [],
    g = ar.group;
  // The lighting grid: two long trusses either side and three across, with a can under every lamp.
  for (const z of [-13, -8, 8, 13]) steel.push(...place(truss(low ? 20 : 36), 0, 21.95, z));
  if (!low) {
    for (const x of [-17.6, 17.6]) steel.push(...place(truss(26), x, 21.95, 0, PI / 2));
    // A catwalk down the middle, above the scoreboard.
    steel.push(box(44, 0.08, 1.3, 0, 20.6, 0));
    for (const z of [-0.65, 0.65]) {
      for (const y of [21.1, 21.6]) steel.push(box(44, 0.04, 0.04, 0, y, z));
      for (let i = -11; i <= 11; i++) steel.push(box(0.04, 1, 0.04, i * 2, 21.1, z));
    }
    // Follow-spot perches at the corners.
    for (const x of [-15, 15])
      for (const z of [-10.6, 10.6]) black.push(box(0.5, 0.45, 0.95, x, 21.2, z), box(1.4, 0.07, 1.4, x, 20.7, z), box(0.1, 1.2, 0.1, x, 21.4, z));
  }
  for (const [x, z] of [
    [-9.5, -9.6],
    [9.5, -9.6],
    [-9.5, 9.6],
    [9.5, 9.6],
    [-18.6, 0],
    [18.6, 0],
  ])
    black.push(...place(array(low ? 5 : 9), x, 18.6, z, Math.atan2(x, z)));
  // A hand rail down the side of every other aisle in the lower bowl.
  if (!low) {
    const t = TIERS[0],
      V = (o, u, y) => {
        const [x, z] = ringAt(o, u);
        return new T.Vector3(x, y, z);
      };
    for (let k = 0; k < SECTIONS; k += 2) {
      const at = o => k / SECTIONS + 0.5 / ringLen(o),
        a = V(t.o + 0.5, at(t.o), t.y + 0.95),
        o1 = t.o + (t.rows - 1) * t.d,
        b = V(o1 + 0.5, at(o1), t.y + (t.rows - 1) * t.h + 0.95);
      rail.push(bar(a, b, 0.045));
      for (let r = 0; r < t.rows; r += 3) {
        const f = r / (t.rows - 1),
          p = a.clone().lerp(b, f);
        rail.push(box(0.04, 0.95, 0.04, p.x, p.y - 0.475, p.z));
      }
    }
  }
  const add = (L, m) => {
    if (!L.length) return;
    const o = new T.Mesh(mergeBoxes(L), m);
    L.forEach(q => q.dispose());
    g.add(o);
    return o;
  };
  add(steel, new T.MeshStandardMaterial({ color: 0x565d68, metalness: 0.75, roughness: 0.42 }));
  add(black, new T.MeshStandardMaterial({ color: 0x14161b, metalness: 0.2, roughness: 0.6 }));
  add(rail, new T.MeshStandardMaterial({ color: 0x8a919b, metalness: 0.4, roughness: 0.75, envMapIntensity: 0.5 }));
}

// Looking down a player tunnel: block walls in the club's color, a floor, and lights running away from you.
export function tunnelTex(color, word) {
  const [c, x] = cv(512, 492),
    vx = 256,
    vy = 235,
    at = (px, py, k) => [vx + (px - vx) * k, vy + (py - vy) * k],
    quad = (P, f) => {
      x.fillStyle = f;
      x.beginPath();
      P.forEach(p => x.lineTo(...p));
      x.fill();
    },
    n = 14,
    k = i => 1 / (1 + i * 0.36);
  for (let i = 0; i < n; i++) {
    const a = k(i),
      b = i === n - 1 ? 0 : k(i + 1),
      l = Math.max(0.16, 1 - i * 0.075),
      s = (v, m) => `rgb(${v.map(q => Math.round(q * l * m)).join()})`,
      w = [150, 154, 164],
      cl = [(color >> 16) & 255, (color >> 8) & 255, color & 255];
    for (const X of [0, 512]) {
      quad([at(X, 0, a), at(X, 0, b), at(X, 492, b), at(X, 492, a)], s(w, i % 2 ? 0.62 : 0.68));
      quad([at(X, 250, a), at(X, 250, b), at(X, 350, b), at(X, 350, a)], s(cl, 0.85));
    }
    quad([at(0, 492, a), at(512, 492, a), at(512, 492, b), at(0, 492, b)], s([70, 74, 84], i % 2 ? 0.8 : 0.9));
    quad([at(0, 0, a), at(512, 0, a), at(512, 0, b), at(0, 0, b)], s([52, 56, 64], 0.8));
    if (i % 2) quad([at(180, 0, a), at(332, 0, a), at(332, 0, b), at(180, 0, b)], '#fff4dc');
    if (i % 2) {
      x.globalAlpha = 0.16;
      quad([at(190, 492, a), at(322, 492, a), at(322, 492, b), at(190, 492, b)], '#fff4dc');
      x.globalAlpha = 1;
    }
  }
  const e = k(n - 1);
  x.fillStyle = css(color);
  x.fillRect(vx - 256 * e, vy - 235 * e, 512 * e, 492 * e);
  x.fillStyle = '#fff';
  x.font = '900 22px system-ui';
  x.textAlign = 'center';
  x.fillText(word, vx, vy + 14, 80);
  return ctex(c);
}
