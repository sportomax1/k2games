// Everything a visitor walks through: the steps up the aisles, the doorways, the
// concourse with its shops and offices, and the escalators to the upper deck.
import * as T from 'three';
import { mergeBoxes } from './arena.js';
import { ringAt, ringLen, TIERS, SECTIONS, PORTS, BANKS, PORT_W, RAMP, HALL, FRONTS } from './ring.js';
import { sign, tiles, cyl, glow } from './venues.js';
import { shade } from './human.js';

const PI = Math.PI;
const css = c => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
// What stands along the concourse wall. `to` names the room behind the door (see rooms.js).
export const SHOPS = [
  { to: 'kitchen', name: 'HOOP CITY EATS', c: 0xb9382c },
  { to: 'store', name: 'TEAM STORE', c: 0 },
  { to: 'gate', name: 'MAIN ENTRANCE', c: 0x2b4f86 },
  { to: 'control', name: 'BUILDING CONTROL', c: 0x2f7a55, staff: 1 },
  { to: 'kitchen', name: 'CORNER GRILL', c: 0xc9792b },
  { to: 'office', name: 'FRONT OFFICE', c: 0x3a3f58, staff: 1 },
  { to: 'press', name: 'MEDIA ROOM', c: 0x5b3a78, staff: 1 },
  { to: 'lot', name: 'PARKING LOT', c: 0x4a5563 },
];
export const spotAt = (o, i, d = 0) => {
  const [x, z, a] = ringAt(o, i / SECTIONS + d / ringLen(o));
  return { x, z, a };
};
export function concourse(ar, band, low) {
  const g = new T.Group(),
    lam = (c, o) => new T.MeshLambertMaterial({ color: c, ...o }),
    col = ar.color,
    M4 = new T.Matrix4(),
    Q = new T.Quaternion(),
    Y = new T.Vector3(0, 1, 0),
    S1 = new T.Vector3(1, 1, 1),
    put = (im, i, x, y, z, a, s = S1) => im.setMatrixAt(i, M4.compose(new T.Vector3(x, y, z), Q.setFromAxisAngle(Y, a), s));
  ar.group.add(g);
  ar.hall = g;
  // Walls and shop fronts face outwards; hidden while you are inside the bowl looking in.
  const inn = (ar.inner = new T.Group());
  g.add(inn);
  // ---- steps up every aisle: a half step on each row, with a bright nosing
  const steps = [];
  TIERS.forEach((t, ti) => {
    for (let k = 0; k < t.rows; k++)
      for (let i = 0; i < SECTIONS; i++) {
        if (ti && (!k || k === 2 || (k < 6 && k > 2 && BANKS.includes(i)))) continue;
        const p = spotAt(t.o + k * t.d - 0.2, i);
        steps.push([p.x, t.y + k * t.h - t.h * 0.75, p.z, p.a, t.h]);
      }
  });
  const sg = new T.BoxGeometry(1.12, 1, 0.4),
    st = new T.InstancedMesh(sg, lam(0x59616e), steps.length),
    ns = new T.InstancedMesh(new T.BoxGeometry(1.12, 0.025, 0.05), new T.MeshBasicMaterial({ color: 0xd9b23c }), steps.length);
  steps.forEach(([x, y, z, a, h], i) => {
    put(st, i, x, y + 0.02, z, a, new T.Vector3(1, h / 2, 1));
    put(ns, i, x + Math.sin(a) * 0.19, y + h / 4 + 0.032, z + Math.cos(a) * 0.19, a);
  });
  st.receiveShadow = true;
  st.frustumCulled = ns.frustumCulled = false;
  g.add(st, ns);
  // ---- doorways: a lit frame and the section number, both sides
  PORTS.forEach((i, n) => {
    const p = spotAt(13, i),
      d = new T.Group();
    for (const s of [-1, 1])
      d.add(new T.Mesh(new T.BoxGeometry(0.16, 2.4, 0.4), lam(shade(col, 0.8))).translateX(s * (PORT_W + 0.06)).translateY(1.2));
    for (const s of [-1, 1]) {
      const b = sign([`SECTION ${101 + i}`], 2.6, 0.42, css(shade(col, 0.7)));
      b.position.set(0, 2.62, s * 0.16);
      b.rotation.y = s > 0 ? 0 : PI;
      d.add(b);
    }
    d.position.set(p.x, HALL.y, p.z);
    d.rotation.y = p.a;
    g.add(d);
  });
  // ---- concourse floor, inner wall, far wall of glass
  const N = low ? 72 : 144,
    fl = (o0, o1, y, mat, rep) => {
      const P = [],
        U = [],
        I = [];
      for (let i = 0; i <= N; i++)
        for (const o of [o0, o1]) {
          const [x, z] = ringAt(o, i / N);
          P.push(x, y, z);
          U.push(x / rep, z / rep);
          if (i < N && o === o0) I.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
        }
      const q = new T.BufferGeometry();
      q.setAttribute('position', new T.Float32BufferAttribute(P, 3));
      q.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
      q.setIndex(I);
      q.computeVertexNormals();
      const m = new T.Mesh(q, mat);
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
  const tile = tiles('#8d939c', '#838992', 8, 512);
  fl(13, HALL.o + 0.4, HALL.y - 0.005, lam(0xffffff, { map: tile, side: T.DoubleSide }), 6);
  fl(15.9, 16.2, HALL.y + 0.004, new T.MeshBasicMaterial({ color: shade(col, 0.9), side: T.DoubleSide }), 6);
  const back = m => ((m.side = T.BackSide), m);
  inn.add(band(13.02, HALL.y, 7.65, back(lam(0x59626f)), 1, PORTS, PORT_W + 0.14));
  inn.add(band(13.02, 7.6, 8.75, back(lam(shade(col, 0.55))), 1));
  band(HALL.o + 0.4, HALL.y, 15.2, new T.MeshBasicMaterial({ color: 0x16283c }), 1);
  // Mullions and a row of lights make the glass read as a window wall.
  const mu = new T.InstancedMesh(new T.PlaneGeometry(0.14, 9.9), lam(0x8b94a1), 120),
    lt = new T.InstancedMesh(new T.BoxGeometry(1.7, 0.05, 0.22), glow(0xfff0d8, 1.7), 96);
  for (let i = 0; i < 120; i++) {
    const [x, z, a] = ringAt(HALL.o + 0.3, i / 120);
    put(mu, i, x, HALL.y + 4.95, z, a);
  }
  for (let i = 0; i < 96; i++) {
    const [x, z, a] = ringAt(15.1, i / 96);
    put(lt, i, x, 9.25, z, a);
  }
  mu.frustumCulled = lt.frustumCulled = false;
  g.add(mu, lt);
  // ---- shop fronts
  const box = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);
  ar.shops = SHOPS.map((s, n) => {
    const p = spotAt(13.1, FRONTS[n]),
      c = s.c || col,
      f = new T.Group();
    f.position.set(p.x, HALL.y, p.z);
    f.rotation.y = p.a + PI;
    // Side piers, a canopy and a deep, bright recess with something to look at in it.
    f.add(
      new T.Mesh(
        mergeBoxes([box(0.35, 2.5, 1.25, -3.85, 1.25, 0.6), box(0.35, 2.5, 1.25, 3.85, 1.25, 0.6), box(8.05, 0.62, 1.45, 0, 2.78, 0.66)]),
        lam(c),
      ),
    );
    f.add(new T.Mesh(new T.PlaneGeometry(7.4, 2.5).translate(0, 1.25, 0.12), new T.MeshBasicMaterial({ color: shade(c, 0.6) })));
    const sg = sign([s.name], 5.6, 0.5, css(shade(c, 0.75)), '#ffffff');
    sg.position.set(0, 2.79, 1.4);
    f.add(sg);
    f.add(new T.Mesh(box(7.2, 0.05, 0.12, 0, 2.42, 1.2), glow(0xfff0d0, 2)));
    const door = (x, w = 1.5, out = 1) => {
      // A bright room behind, and a leaf that slides aside as you walk up.
      f.add(new T.Mesh(box(w, 2.2, 0.04, x, 1.1, 0.17), new T.MeshBasicMaterial({ color: 0xffe3ae })));
      const leaf = new T.Mesh(box(w, 2.2, 0.05, 0, 1.1, 0.23), lam(s.staff ? 0x3b4656 : 0xa9c3d2));
      leaf.position.x = x;
      f.add(leaf);
      (ar.leaves ??= []).push({ n, leaf, x, d: out * w * 0.92, k: 0 });
      f.add(
        new T.Mesh(
          mergeBoxes([
            box(0.08, 2.3, 0.1, x - w / 2 - 0.04, 1.15, 0.22),
            box(0.08, 2.3, 0.1, x + w / 2 + 0.04, 1.15, 0.22),
            box(w + 0.16, 0.08, 0.1, x, 2.26, 0.22),
          ]),
          lam(0xc4cad3),
        ),
      );
    };
    if (s.to === 'kitchen') {
      f.add(new T.Mesh(box(4.6, 1.02, 0.6, -1.2, 0.51, 0.95), lam(c)), new T.Mesh(box(4.75, 0.06, 0.75, -1.2, 1.05, 0.95), lam(0xe7e9ec)));
      const mb = sign(['BURGERS  NACHOS  FRIES', 'HOT DOGS  POPCORN  SODA'], 4.2, 0.72, '#11151c', '#ffe9b8');
      mb.position.set(-1.2, 1.95, 0.16);
      f.add(mb);
      door(2.55);
    } else if (s.to === 'store') {
      const L = [];
      for (let i = 0; i < 5; i++) {
        const t = new T.Mesh(
          mergeBoxes([box(0.46, 0.62, 0.05, 0, 0, 0), box(0.86, 0.2, 0.05, 0, 0.2, 0)]),
          lam([col, 0xf2f3f5, shade(col, 0.6)][i % 3]),
        );
        t.position.set(-3 + i * 0.95, 1.5, 0.3);
        L.push(t);
      }
      f.add(...L, new T.Mesh(box(4.9, 0.6, 0.6, -1.1, 0.3, 0.6), lam(0x8d6844)));
      door(2.55);
    } else {
      door(-0.62, 1.2, -1);
      door(0.62, 1.2, 1);
      if (s.staff) {
        const q = sign(['STAFF ONLY'], 1.3, 0.24, '#8d2a22');
        q.position.set(-2.9, 1.7, 0.2);
        f.add(q);
      }
    }
    inn.add(f);
    return { ...s, i: FRONTS[n], g: f };
  });
  // ---- benches, planters and bins round the outside
  const bench = [],
    pot = [];
  for (let i = 0; i < 24; i++) if (!BANKS.includes(i)) (i % 2 ? bench : pot).push(spotAt(21.6, i + 0.1));
  const im = (geo, mat, L, y) => {
    const m = new T.InstancedMesh(geo, mat, L.length);
    L.forEach((p, i) => put(m, i, p.x, y, p.z, p.a));
    m.frustumCulled = false;
    m.castShadow = true;
    g.add(m);
  };
  im(
    mergeBoxes([box(2.2, 0.09, 0.55, 0, 0.45, 0), box(0.1, 0.42, 0.45, -0.85, 0.21, 0), box(0.1, 0.42, 0.45, 0.85, 0.21, 0)]),
    lam(0x9a7550),
    bench,
    HALL.y,
  );
  im(cyl(0.42, 0.32, 0.6, 24), lam(0xd9dde2), pot, HALL.y + 0.3);
  im(new T.IcosahedronGeometry(0.55, 2).scale(1, 1.15, 1), lam(0x3f7a45), pot, HALL.y + 1.05);
  // ---- escalator up, stairs, escalator down: one bank at each of four places
  const run = RAMP.lo - RAMP.hi,
    rise = RAMP.y1 - HALL.y,
    len = Math.hypot(run, rise),
    n = 22;
  ar.esc = BANKS.map(i => {
    const lo = spotAt(RAMP.lo, i),
      hi = spotAt(RAMP.hi, i),
      b = new T.Group(),
      dx = hi.x - lo.x,
      dz = hi.z - lo.z,
      L = Math.hypot(dx, dz);
    b.position.set(lo.x, HALL.y, lo.z);
    b.rotation.y = Math.atan2(dx, dz);
    const sl = Math.atan2(rise, L),
      mid = (w, h, d, x, y, mat) => {
        const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
        m.position.set(x, rise / 2 + y, L / 2);
        m.rotation.x = -sl;
        b.add(m);
        return m;
      };
    const D = Math.hypot(L, rise);
    mid(3.7, 0.22, D, 0, -0.33, lam(0x39414d));
    const stair = new T.InstancedMesh(new T.BoxGeometry(1.12, rise / n + 0.03, L / n + 0.02), lam(0x9aa2ad), n);
    for (let k = 0; k < n; k++) stair.setMatrixAt(k, M4.makeTranslation(0, ((k + 0.5) * rise) / n - 0.09, ((k + 0.5) * L) / n));
    b.add(stair);
    const lanes = [-1, 1].map(s => {
      const m = new T.InstancedMesh(new T.BoxGeometry(1.0, 0.16, L / n - 0.02), lam(0x4b535f), n + 1);
      m.position.x = s * 1.2;
      m.frustumCulled = false;
      b.add(m);
      return { m, s, k: 0 };
    });
    for (const x of [-1.8, -0.6, 0.6, 1.8]) {
      mid(0.07, 0.72, D, x, 0.42, new T.MeshLambertMaterial({ color: 0xa9c4d8, transparent: true, opacity: 0.32, depthWrite: false }));
      mid(0.11, 0.09, D + 0.3, x, 0.82, lam(0x15181d));
    }
    const s = sign(['▲  UPPER DECK'], 2.6, 0.42, '#0f1318', '#ffd34d');
    s.position.set(0, 3.1, 0.6);
    s.rotation.y = PI;
    b.add(s);
    b.traverse(o => (o.frustumCulled = false));
    g.add(b);
    return { i, b, lanes, L, rise, n, on: true };
  });
  ar.escTick = dt => {
    for (const e of ar.esc) {
      if (!e.on) continue;
      for (const q of e.lanes) {
        q.k = (q.k + dt * 0.95 + 1) % 1;
        for (let k = 0; k <= e.n; k++) {
          const f = (k + (q.s < 0 ? q.k : 1 - q.k)) / (e.n + 1);
          q.m.setMatrixAt(k, M4.makeTranslation(0, f * e.rise - 0.05, f * e.L));
        }
        q.m.instanceMatrix.needsUpdate = true;
      }
    }
  };
  // Doors slide open for whoever is in front of them.
  ar.doorTick = (n, dt) => {
    for (const q of ar.leaves) {
      const w = q.n === n ? 1 : 0;
      if (q.k === w) continue;
      q.k = Math.abs(w - q.k) < 0.01 ? w : q.k + (w - q.k) * Math.min(1, dt * 7);
      q.leaf.position.x = q.x + q.d * q.k;
    }
  };
  ar.escTick(0.01);
}
