// Everything a visitor walks through: the steps up the aisles, the doorways, the
// concourse with its shops and offices, and the escalators to the upper deck.
import { mirror } from './post.js';
import * as T from 'three';
import { mergeBoxes } from './arena.js';
import { ringAt, ringLen, TIERS, SECTIONS, PORTS, BANKS, PORT_W, RAMP, HALL, FRONTS, SKY, GATE, LIFTS, EATS } from './ring.js';
import { sign, tiles, cyl, glow } from './venues.js';
import { shade } from './human.js';
import { gallery, BOX3 } from './suites.js';
import { arenaName } from './sponsors.js';

const PI = Math.PI;
const css = c => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
// What stands along the concourse wall. `to` names the room behind the door (see rooms.js).
export const SHOPS = [
  { to: 'kitchen', name: 'HOOP CITY EATS', c: 0xb9382c },
  { to: 'store', name: 'TEAM STORE', c: 0 },
  { to: 'locker', name: 'PLAYERS ONLY', c: 0x2b4f86, staff: 1 },
  { to: 'control', name: 'BUILDING CONTROL', c: 0x2f7a55, staff: 1 },
  { to: 'kitchen', name: 'CORNER GRILL', c: 0xc9792b },
  { to: 'office', name: 'FRONT OFFICE', c: 0x3a3f58, staff: 1 },
  { to: 'press', name: 'MEDIA ROOM', c: 0x5b3a78, staff: 1 },
  { to: 'arcade', name: 'THE ARCADE', c: 0x7a2f8a },
];
// The stands of the upper concourse, against its outer wall.
export const STANDS = [
  { i: 1.5, k: 'grill', name: 'SKYLINE GRILL', c: 0xb9382c, label: 'Buy a snack' },
  { i: 4.5, k: 'hoops', name: 'HOOP SHOT', c: 0x7a2f8a, label: 'Hold to shoot' },
  { i: 7.5, k: 'photo', name: 'PHOTO WALL', c: 0xd6336c, label: 'Strike a pose' },
  { i: 10.5, k: 'scoops', name: 'SCOOPS', c: 0x2f8fa8, label: 'Buy ice cream' },
  { i: 13.5, k: 'grill', name: 'TOP ROW TACOS', c: 0xc9792b, label: 'Buy a snack' },
  { i: 16.5, k: 'wheel', name: 'LUCKY SPIN', c: 0x2f7a55, label: 'Hold to spin the wheel' },
  { i: 19.5, k: 'champs', name: 'HALL OF CHAMPIONS', c: 0x8a6a1f, label: 'Look at the trophies' },
  { i: 22.5, k: 'hoops', name: 'HOOP SHOT', c: 0x7a2f8a, label: 'Hold to shoot' },
];
// Smaller stands between them, and rooms behind a door. `w` is the width of the front.
STANDS.push(
  { i: 3, w: 3.8, k: 'bar', name: 'SKY BAR', c: 0x23406b },
  { i: 9, w: 3.8, k: 'merch', name: 'MERCH CART', c: 0 },
  { i: 15, w: 3.8, k: 'paint', name: 'FACE PAINT', c: 0xd6336c },
  { i: 21, w: 3.8, k: 'kids', name: 'KIDS ZONE', c: 0xe08a1e },
  ...[5.25, 12.75, 17.25].map(i => ({ i, w: 3.8, k: 'wc', name: 'RESTROOMS', c: 0x3a4a63 })),
);
// Stands on the lower concourse, with their backs to the glass. No room, just a counter.
export const KIOSKS = [
  { i: 0.6, k: 'merch', name: 'MERCH CART', c: 0 },
  { i: 5.6, k: 'info', name: 'GUEST SERVICES', c: 0x2b4f86 },
  { i: 10.7, k: 'pop', name: 'POPCORN WAGON', c: 0xb9382c },
  { i: 17.6, k: 'bar', name: 'TIP-OFF TAP', c: 0x23406b },
  { i: 18.7, k: 'paint', name: 'FACE PAINT', c: 0xd6336c },
  { i: 22.7, k: 'signs', name: 'MAKE A SIGN', c: 0x2f7a55 },
  ...[4.55, 11.5, 16.55].map(i => ({ i, k: 'wc', name: 'RESTROOMS', c: 0x3a4a63 })),
].map(k => ({ ...k, w: 3.8 }));
// Doors in the outer walls of both concourses.
export const PLACES = [
  { to: 'patio', lv: 'up', i: 0, name: 'ROOFTOP PATIO', c: 0x2f7a55 },
  { to: 'restaurant', lv: 'up', i: 6, name: 'THE BASELINE', sub: 'RESTAURANT & BAR', c: 0x8a3a24 },
  { to: 'club', lv: 'up', i: 12, name: 'STAIRS TO SUITE LEVEL', sub: 'LEVEL 3: PASS HOLDERS ONLY', c: 0x8a6a1f },
  { to: 'gym', lv: 'up', i: 18, name: 'PRACTICE GYM', sub: 'OPEN RUN: EVERYBODY PLAYS', c: 0 },
  { to: 'dock', lv: 'hall', i: 12.3, name: 'LOADING DOCK', c: 0x6b4a1f, staff: 1 },
  { to: 'plaza', lv: 'hall', i: 6.35, name: 'EVENT PLAZA', c: 0x5b3a78 },
];
export const spotAt = (o, i, d = 0) => {
  const [x, z, a] = ringAt(o, i / SECTIONS + d / ringLen(o));
  return { x, z, a };
};
const box0 = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);
// Two shooting machines: a ramp, a backboard and a rim each.
const arcade = (box, lam, col) =>
  [-1.5, 1.5].flatMap(x => {
    const rim = new T.Mesh(new T.TorusGeometry(0.2, 0.022, 10, 36).rotateX(PI / 2), new T.MeshBasicMaterial({ color: 0xff6a1f }));
    rim.position.set(x, 1.95, 0.55);
    return [
      new T.Mesh(box(1.5, 0.75, 1, x, 0.37, 0.75), lam(0x20252d)),
      new T.Mesh(box(1.5, 0.06, 1, x, 0.78, 0.75), lam(shade(col, 0.9))),
      new T.Mesh(box(1.1, 0.8, 0.05, x, 2.2, 0.3), lam(0xf2f4f7)),
      new T.Mesh(box(0.42, 0.3, 0.06, x, 2.12, 0.31), lam(shade(col, 0.9))),
      rim,
    ];
  });
const BOARD = {
  grill: ['BURGERS  NACHOS', 'HOT DOGS  SODA'],
  scoops: ['VANILLA  CHOCOLATE', 'STRAWBERRY  MINT'],
  bar: ['DRAFT  CIDER  SODA', '21+ : ID PLEASE'],
  merch: ['FINGERS  PENNANTS', 'BASKETBALLS'],
  paint: ['GAME FACE', 'TEAM COLORS'],
  kids: ['BEAT THE COACH', 'FREE TO PLAY'],
  info: ['ASK US ANYTHING', 'FIRST GAME? TELL US'],
  pop: ['FRESH POPCORN', 'PEANUTS  PRETZELS'],
  signs: ['MARKERS  BOARDS', 'GET ON THE BIG SCREEN'],
};
// Something on the counter that says what it is.
const dress = (k, b, lam, col) => {
  const top = 1.08,
    z = 0.95;
  if (k === 'bar') for (let i = 0; i < 4; i++) b(0.06, 0.42, 0.06, -0.45 + i * 0.3, top + 0.21, z, lam([0xd8a640, 0xe9ebee, 0xb9382c, 0x2f7a55][i]));
  else if (k === 'merch')
    for (let i = 0; i < 5; i++) b(0.26, 0.2 + (i % 2) * 0.14, 0.24, -0.95 + i * 0.48, top + 0.14, z, lam([col, 0xf2f3f5, 0xffc72c][i % 3]));
  else if (k === 'pop') b(0.7, 0.75, 0.5, 0.6, top + 0.37, z, lam(0xf4c451));
  else if (k === 'paint')
    for (let i = 0; i < 5; i++) b(0.16, 0.09, 0.16, -0.5 + i * 0.25, top + 0.05, z, lam([0xe0453a, 0x3a6fd0, 0xf2b53a, 0x2f9a5a, 0xf2f3f5][i]));
  else if (k === 'signs') b(0.9, 0.5, 0.03, 0.4, top + 0.27, z, lam(0xffffff));
  else if (k === 'info') b(0.5, 0.34, 0.04, 0.5, top + 0.2, z, lam(0x20252d));
  else if (k === 'kids') b(0.3, 0.3, 0.3, 0.6, top + 0.16, z, lam(0xd8702a));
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
  ar.steps = [st, ns];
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
    (ar.frames ??= []).push(d);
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
  const tile = tiles('#8d939c', '#868c95', 8, 1024, 0.62),
    polish = mirror(new T.MeshStandardMaterial({ map: tile, side: T.DoubleSide, roughness: 0.42, envMapIntensity: 0.5 }), ar.hallRU, 0.15, 0.5, 1.4);
  fl(13, HALL.o + 0.4, HALL.y - 0.005, polish, 6);
  fl(15.9, 16.2, HALL.y + 0.004, new T.MeshBasicMaterial({ color: shade(col, 0.9), side: T.DoubleSide }), 6);
  const back = m => ((m.side = T.BackSide), m);
  // Cut for the doorways and for the two open kitchens.
  const mid = EATS.n.map(n => [FRONTS[n] + (EATS.d / ringLen(13)) * SECTIONS, 4.72]);
  inn.add(
    band(
      13.02,
      HALL.y,
      7.65,
      back(lam(0x59626f)),
      1,
      [...PORTS, ...mid].sort((a, b) => (a[0] ?? a) - (b[0] ?? b)),
      PORT_W + 0.14,
    ),
  );
  inn.add(band(13.02, 7.6, 8.75, back(lam(shade(col, 0.55))), 1));
  ar.glass = band(HALL.o + 0.4, HALL.y, 15.2, new T.MeshBasicMaterial({ color: 0x16283c }), 1);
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
    // Built out in full: see eats.js.
    if (s.to === 'kitchen') return { ...s, i: FRONTS[n] };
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
    if (s.to === 'store') {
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
      if (s.to === 'arcade') {
        // A machine either side of the doors, and light that draws you in.
        for (const x of [-2.5, 2.5])
          f.add(
            new T.Mesh(
              mergeBoxes([box(0.9, 0.9, 0.7, x, 0.45, 0.55), box(0.9, 1, 0.35, x, 1.4, 0.38), box(0.9, 0.26, 0.6, x, 1.95, 0.5)]),
              lam(0x2a1f4a),
            ),
            new T.Mesh(box(0.7, 0.7, 0.02, x, 1.38, 0.57), glow(x < 0 ? 0x3da5ff : 0xff3da5, 1.3)),
          );
        f.add(new T.Mesh(box(7.2, 0.06, 0.06, 0, 2.3, 1.26), glow(0xff3da5, 1.8)));
      }
      if (s.staff) {
        const q = sign(['STAFF ONLY'], 1.3, 0.24, '#8d2a22');
        q.position.set(-2.9, 1.7, 0.2);
        f.add(q);
      }
    }
    inn.add(f);
    return { ...s, i: FRONTS[n], g: f };
  });
  // ---- the main entrance, in the glass. Flat and facing in, so it never blocks a camera behind it.
  {
    const p = spotAt(GATE.o + 0.12, GATE.i),
      d = new T.Group(),
      face = (w, h, m, x, y, z = 0) => {
        const q = new T.Mesh(new T.PlaneGeometry(w, h), m);
        q.position.set(x, y, z);
        d.add(q);
        return q;
      };
    d.position.set(p.x, HALL.y, p.z);
    d.rotation.y = p.a;
    face(5.4, 3.5, lam(shade(col, 0.7)), 0, 1.75);
    for (const s of [-1, 1]) {
      face(1.45, 2.4, new T.MeshBasicMaterial({ color: 0xcfe2f2 }), s * 0.76, 1.2, 0.02);
      const leaf = face(1.42, 2.4, lam(0x5b7387), s * 0.76, 1.2, 0.05);
      (ar.leaves ??= []).push({ n: 'gate', leaf, x: s * 0.76, d: s * 1.35, k: 0 });
    }
    const a = sign(['MAIN ENTRANCE'], 4.8, 0.5, '#11151c', '#ffffff'),
      b = sign(['SECURITY  ·  PARKING LOT'], 4.8, 0.32, '#1d7a45', '#ffffff');
    a.position.set(0, 3.08, 0.04);
    b.position.set(0, 2.63, 0.04);
    d.add(a, b);
    g.add(d);
  }
  // ---- elevators: one shaft, a pair of doors on each concourse
  for (const i of LIFTS)
    for (const [o, y, up] of [
      [HALL.o + 0.12, HALL.y, 1],
      [SKY.o - 0.5, SKY.y, 0],
    ]) {
      const p = spotAt(o, i),
        d = new T.Group();
      d.position.set(p.x, y, p.z);
      d.rotation.y = p.a;
      const pl = (w, h, m, x, yy, z) => d.add(new T.Mesh(new T.PlaneGeometry(w, h).translate(x, yy, z), m));
      pl(2.5, 3.1, lam(0x39424f), 0, 1.55, 0);
      for (const s of [-1, 1]) pl(0.86, 2.2, lam(0xb8c0cb), s * 0.44, 1.1, 0.02);
      pl(0.02, 2.2, lam(0x20252d), 0, 1.1, 0.03);
      const s = sign(['ELEVATOR', up ? '1 · 2 · 3 SUITES · ROOF' : '2 · 1 · 3 SUITES · ROOF'], 2.3, 0.36, '#0f1318', '#ffd34d');
      s.position.set(0, 2.62, 0.03);
      d.add(s);
      g.add(d);
    }
  // ---- the upper concourse: floor, a rail behind the last row, lights and stands
  fl(SKY.i, SKY.o + 0.1, SKY.y - 0.005, polish, 6);
  fl(25, 25.25, SKY.y + 0.004, new T.MeshBasicMaterial({ color: shade(col, 0.9), side: T.DoubleSide }), 6);
  {
    const R1 = SECTIONS * 8,
      rail = new T.InstancedMesh(
        mergeBoxes([box0(0.96, 0.06, 0.06, 0, 0.98, 0), box0(0.96, 0.03, 0.03, 0, 0.55, 0), box0(0.05, 0.98, 0.05, 0, 0.49, 0)]),
        lam(0xaab3bf),
        R1,
      ),
      lamp = new T.InstancedMesh(new T.BoxGeometry(2.2, 0.06, 0.3), glow(0xffe9c4, 1.6), 72);
    for (let i = 0; i < R1; i++) {
      const u = ((i + 0.5) / R1) * SECTIONS,
        gap = Math.abs(u - Math.round(u)) < 0.1,
        [x, z, a] = ringAt(SKY.i - 0.02, u / SECTIONS);
      put(rail, i, x, SKY.y, z, a, gap ? new T.Vector3(0.001, 0.001, 0.001) : new T.Vector3(ringLen(SKY.i) / R1, 1, 1));
    }
    for (let i = 0; i < 72; i++) {
      const [x, z, a] = ringAt(27.6, i / 72);
      put(lamp, i, x, 20.4, z, a);
    }
    rail.frustumCulled = lamp.frustumCulled = false;
    g.add(rail, lamp);
  }
  // ---- the third level: lit suites all the way round, over the upper concourse, and the press box
  fl(24, SKY.o, 20.6, new T.MeshLambertMaterial({ color: 0x272d38, side: T.DoubleSide }), 6);
  band(24, 20.25, 21, new T.MeshLambertMaterial({ color: shade(col, 0.6), side: T.DoubleSide }), 1);
  band(24.5, 21, 23.2, ar.suites.material, 16);
  band(24.1, 23.2, 23.6, new T.MeshLambertMaterial({ color: 0x1b2028, side: T.DoubleSide }), 1);
  ar.booth = gallery(col);
  ar.booth.position.set(0, BOX3.y, BOX3.z);
  g.add(ar.booth);
  // One front: a back wall, a canopy, side piers and whatever it sells. Used on both levels.
  const front = (s, up) => {
    const p = spotAt(up ? SKY.o - 0.1 : HALL.o + 0.14, s.i),
      W = s.w || 6.6,
      c = s.c || col,
      f = new T.Group(),
      b = (w, h, d, x, y, z, m) => f.add(new T.Mesh(box0(w, h, d, x, y, z), m));
    f.position.set(p.x, up ? SKY.y : HALL.y, p.z);
    f.rotation.y = p.a;
    b(W, 3.3, 0.1, 0, 1.65, 0, lam(shade(c, 0.55)));
    b(W + 0.3, 0.7, 1.3, 0, 3.15, 0.6, lam(c));
    for (const x of [-W / 2, W / 2]) b(0.25, 2.9, 1.2, x, 1.45, 0.6, lam(c));
    b(W - 0.4, 0.05, 0.12, 0, 2.76, 1.15, glow(0xfff0d0, 2));
    const t = sign([s.name], Math.min(5.4, W - 0.3), 0.5, css(shade(c, 0.75)), '#ffffff');
    t.position.set(0, 3.15, 1.27);
    f.add(t);
    if (s.to) {
      // A pair of sliding doors with a bright room behind them.
      for (const q of [-1, 1]) {
        b(1.2, 2.3, 0.04, q * 0.62, 1.15, 0.12, new T.MeshBasicMaterial({ color: 0xffe3ae }));
        const leaf = new T.Mesh(box0(1.2, 2.3, 0.05, 0, 1.15, 0.2), lam(s.staff ? 0x3b4656 : 0xa9c3d2));
        leaf.position.x = q * 0.62;
        f.add(leaf);
        ar.leaves.push({ n: s.to, leaf, x: q * 0.62, d: q * 1.1, k: 0 });
      }
      const z = sign([s.staff ? 'STAFF ONLY' : s.sub || 'WALK RIGHT IN'], 3.4, 0.27, s.staff ? '#8d2a22' : '#11151c', '#ffffff');
      z.position.set(0, 2.52, 0.24);
      f.add(z);
    } else if (s.k === 'wc') {
      // Two dark openings round a corner. Nobody needs to see more than that.
      for (const q of [-1, 1]) b(1.1, 2.3, 0.04, q * 0.95, 1.15, 0.08, new T.MeshBasicMaterial({ color: 0x0d1218 }));
      b(0.5, 2.6, 0.7, 0, 1.3, 0.4, lam(0xe7e9ec));
      const z = sign(['ALL WELCOME'], 2, 0.26, '#11151c', '#ffffff');
      z.position.set(0, 2.55, 0.8);
      f.add(z);
    } else if (s.k === 'hoops') f.add(...arcade(box0, lam, col));
    else if (s.k === 'photo') {
      const w = sign([arenaName(ar.team), 'I WAS HERE'], 4.6, 1.9, css(col), '#ffffff');
      w.position.set(0, 1.45, 0.08);
      f.add(w);
    } else if (s.k === 'champs') {
      b(5.6, 0.9, 0.6, 0, 0.45, 0.5, lam(0x20252d));
      for (let k = 0; k < 5; k++) {
        const c = new T.Mesh(
          new T.LatheGeometry(
            [
              [0.12, 0],
              [0.12, 0.05],
              [0.03, 0.1],
              [0.03, 0.22],
              [0.1, 0.34],
              [0.15, 0.5],
              [0.13, 0.52],
              [0.0, 0.4],
            ].map(q => new T.Vector2(...q)),
            32,
          ),
          new T.MeshStandardMaterial({ color: 0xe0b23a, metalness: 0.9, roughness: 0.22, emissive: 0x4a3200 }),
        );
        c.position.set(-2.1 + k * 1.05, 0.92, 0.5);
        f.add(c);
      }
    } else if (s.k === 'wheel') {
      const w = (f.wheel = new T.Group());
      for (let k = 0; k < 10; k++)
        w.add(
          new T.Mesh(
            new T.CircleGeometry(1, 12, (k * PI) / 5, PI / 5),
            new T.MeshBasicMaterial({ color: [0xe0453a, 0xf2f3f5, 0xf2b53a, 0x3a6fd0, 0x2f9a5a][k % 5] }),
          ),
        );
      w.position.set(0, 1.5, 0.3);
      f.add(w, new T.Mesh(new T.ConeGeometry(0.1, 0.25, 16).rotateZ(PI).translate(0, 2.55, 0.34), lam(0xffffff)));
    } else {
      const w = W - 1;
      b(w, 1.02, 0.6, 0, 0.51, 0.95, lam(c));
      b(w + 0.15, 0.06, 0.75, 0, 1.05, 0.95, lam(0xe7e9ec));
      const m = sign(BOARD[s.k], Math.min(4.2, W - 0.8), 0.72, '#11151c', '#ffe9b8');
      m.position.set(0, 2.05, 0.08);
      f.add(m);
      dress(s.k, b, lam, col);
    }
    g.add(f);
    return { ...s, g: f };
  };
  ar.stands = STANDS.map(s => front(s, 1));
  KIOSKS.forEach(s => front(s));
  PLACES.forEach(s => front(s, s.lv === 'up'));
  // ---- benches, planters and bins round the outside
  const bench = [],
    pot = [];
  for (let i = 0; i < 24; i++) if (!BANKS.includes(i) && i !== 7 && i !== 6) (i % 2 ? bench : pot).push(spotAt(21.6, i + 0.1));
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
  // Seen in the polished floor (Stage.reflect).
  g.traverse(o => o.layers.enable(2));
}
