// Everything a visitor walks through: the steps up the aisles, the doorways, the
// concourse with its shops and offices, and the escalators to the upper concourse.
import { mirror } from './post.js';
import * as T from 'three';
import { mergeBoxes } from './arena.js';
import {
  ringAt,
  ringLen,
  TIERS,
  SECTIONS,
  PORTS,
  BANKS,
  PORT_W,
  RAMP,
  HALL,
  FRONTS,
  SKY,
  GATE,
  LIFTS,
  EATS,
  OUTS,
  escAt,
  ringOf,
  near,
  off,
} from './ring.js';
import { sign, tiles, cyl, glow } from './venues.js';
import { shade } from './human.js';
import { gallery, BOX3 } from './suites.js';
import { arenaName } from './sponsors.js';

const PI = Math.PI;
// How fast the steps move, in meters a second.
export const RIDE = 2.1;
const cl = s => Math.max(0, Math.min(RAMP.run, s));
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
// Benches and planters stand against the glass, wherever nothing else does.
const SITS = [1.1, 5, 6.15, 7.05 + 0.9, 10.1, 11.95, 13.05, 16.1, 17.15, 18.15, 22.1, 23.25, 0.05, 23.8].map((i, n) => ({ i, bench: n % 2 === 0 }));
OUTS.push(...KIOSKS.map(k => ({ i: k.i, w: 2.1, o: 22.75 })), ...SITS.map(q => ({ i: q.i, w: q.bench ? 1.3 : 0.7, o: 23 })));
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
        if (ti && (!k || k === 2)) continue;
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
    // cuts: [from, to] in meters along each escalator bank, left open. only: just those stretches instead.
    fl = (o0, o1, y, mat, rep, cuts, only) => {
      const P = [],
        U = [],
        I = [],
        row = at => {
          for (const o of [o0, o1]) {
            const [x, z] = at(o);
            P.push(x, y, z);
            U.push(x / rep, z / rep);
          }
        },
        join = () => {
          const k = P.length / 3;
          I.push(k - 4, k - 2, k - 3, k - 3, k - 2, k - 1);
        };
      if (only)
        for (const b of BANKS)
          for (let k = 0; k <= 12; k++) {
            row(o => escAt(b, o, only[1] + ((only[0] - only[1]) * k) / 12));
            if (k) join();
          }
      else {
        const u1 = (b, s) => {
            const [x, z] = escAt(b, (o0 + o1) / 2, s);
            return ringOf(x, z).u;
          },
          gaps = cuts ? BANKS.map(b => [u1(b, cuts[1]), u1(b, cuts[0]), b]) : [];
        for (let i = 0; i <= N; i++) {
          const g = gaps.find(q => i / N > q[0] && i / N < q[1]),
            was = gaps.find(q => (i - 1) / N > q[0] && (i - 1) / N < q[1]),
            into = gaps.find(q => q[0] >= (i - 1) / N && q[0] <= i / N);
          // Close the floor at the near edge of an opening, start again at the far one.
          if (into) {
            row(o => escAt(into[2], o, cuts[1]));
            join();
          }
          if (g) continue;
          const b = was || (into && into[1] <= i / N ? into : null);
          if (b) row(o => escAt(b[2], o, cuts[0]));
          row(o => ringAt(o, i / N));
          if (i) join();
        }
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
  // The escalator bays carry on through the glass.
  const BO = RAMP.o + RAMP.w + 0.25;
  fl(HALL.o + 0.4, BO, HALL.y - 0.005, polish, 6, null, [-RAMP.land, RAMP.run]);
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
  const inBay = (u, m = 0) => {
      const i = near(u, BANKS),
        d = off(HALL.o + 0.4, u, i);
      return d < RAMP.land + m && d > -RAMP.run - m;
    },
    bayMid = BANKS.map(i => [i + ((RAMP.land - RAMP.run) / 2 / ringLen(HALL.o + 0.4)) * SECTIONS, (RAMP.land + RAMP.run) / 2]);
  ar.glass = band(HALL.o + 0.4, HALL.y, 15.2, new T.MeshBasicMaterial({ color: 0x16283c }), 1, bayMid, 0);
  // Mullions and a row of lights make the glass read as a window wall.
  const mu = new T.InstancedMesh(new T.PlaneGeometry(0.14, 9.9), lam(0x8b94a1), 120),
    lt = new T.InstancedMesh(new T.BoxGeometry(1.7, 0.05, 0.22), glow(0xfff0d8, 1.7), 96);
  for (let i = 0; i < 120; i++) {
    const [x, z, a] = ringAt(HALL.o + 0.3, i / 120);
    put(mu, i, x, HALL.y + 4.95, z, a, inBay(i / 120) ? new T.Vector3(0.001, 0.001, 0.001) : S1);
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
  fl(SKY.i, BO, SKY.y - 0.005, polish, 6, [RAMP.run - RAMP.hole, RAMP.run]);
  fl(BO, SKY.o + 0.1, SKY.y - 0.005, polish, 6);
  fl(BO + 0.15, BO + 0.4, SKY.y + 0.004, new T.MeshBasicMaterial({ color: shade(col, 0.9), side: T.DoubleSide }), 6);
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
  // ---- benches and planters against the glass, clear of where people walk
  const bench = SITS.filter(q => q.bench).map(q => spotAt(23.75, q.i)),
    pot = SITS.filter(q => !q.bench).map(q => spotAt(23.7, q.i));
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
  // ---- escalator up, stairs, escalator down: a bank in each bay, curving up with the building
  const n = 46,
    seg = RAMP.run / n,
    rise = (SKY.y - HALL.y) / n,
    tilt = Math.atan2(SKY.y - HALL.y, RAMP.run),
    lane = 1.08,
    Q2 = new T.Quaternion(),
    // At s along bank i, o out; tipped to the slope or level. Local -x is up the bank.
    pose = (i, o, s, y, tip, sc = S1) => {
      const [x, z, a] = escAt(i, o, s);
      Q.setFromAxisAngle(Y, a);
      if (tip) Q.multiply(Q2.setFromAxisAngle(Z, -tip * tilt));
      return M4.compose(new T.Vector3(x, y, z), Q, sc);
    },
    Z = new T.Vector3(0, 0, 1),
    yAt = s => HALL.y + (s / RAMP.run) * (SKY.y - HALL.y),
    many = (geo, mat, L) => {
      const m = new T.InstancedMesh(geo, mat, L.length);
      L.forEach((q, i) => m.setMatrixAt(i, q));
      m.frustumCulled = false;
      g.add(m);
      return m;
    },
    // A strip that follows the curve: pts(s) gives [o, y] of its two edges.
    ribbon = (i, s0, s1, pts, mat, k = 24) => {
      const P = [],
        I = [];
      for (let q = 0; q <= k; q++) {
        const s = s0 + ((s1 - s0) * q) / k;
        for (const [o, y] of pts(s)) {
          const [x, z] = escAt(i, o, s);
          P.push(x, y, z);
        }
        if (q) {
          const v = q * 2;
          I.push(v - 2, v - 1, v, v, v - 1, v + 1);
        }
      }
      const b = new T.BufferGeometry();
      b.setAttribute('position', new T.Float32BufferAttribute(P, 3));
      b.setIndex(I);
      b.computeVertexNormals();
      const m = new T.Mesh(b, mat);
      m.frustumCulled = false;
      g.add(m);
      return m;
    },
    two = o => ({ side: T.DoubleSide, ...o }),
    clad = lam(shade(col, 0.6), two({ emissive: shade(col, 0.34) })),
    dark = lam(0x4a5462, two({ emissive: 0x20262f })),
    pane = new T.MeshLambertMaterial({ color: 0xa9c4d8, transparent: true, opacity: 0.26, depthWrite: false, side: T.DoubleSide }),
    rail = lam(0x15181d, two()),
    wallM = new T.MeshBasicMaterial({ color: 0x1b3049, side: T.DoubleSide }),
    LO = [RAMP.o - lane, RAMP.o + lane];
  // Treads of the fixed stairs, and the bright edge on each.
  many(
    new T.BoxGeometry(seg + 0.04, rise + 0.03, 0.98),
    lam(0x9aa2ad),
    BANKS.flatMap(i => [...Array(n)].map((_, k) => pose(i, RAMP.o, (k + 0.5) * seg, HALL.y + (k + 0.5) * rise).clone())),
  );
  many(
    new T.BoxGeometry(0.05, 0.03, 0.98),
    new T.MeshBasicMaterial({ color: 0xd9b23c }),
    BANKS.flatMap(i => [...Array(n)].map((_, k) => pose(i, RAMP.o, k * seg + 0.02, HALL.y + (k + 1) * rise + 0.012).clone())),
  );
  const step = new T.BoxGeometry(seg - 0.02, 0.2, 0.94),
    lip = new T.BoxGeometry(0.03, 0.21, 0.94),
    lit = new T.MeshBasicMaterial({ color: 0xd9b23c });
  ar.esc = BANKS.map(i => {
    const lanes = LO.map((o, k) => {
      const m = many(step, lam(0x4b535f), Array(n + 1).fill(new T.Matrix4())),
        e = many(lip, lit, Array(n + 1).fill(new T.Matrix4()));
      return { m, e, o, s: k ? -1 : 1, k: 0 };
    });
    // The underside, clad down to the floor on the side you walk past.
    const inn = RAMP.o - RAMP.w,
      out = RAMP.o + RAMP.w;
    ribbon(
      i,
      0,
      RAMP.run,
      s => [
        [inn, yAt(s) - 0.12],
        [out, yAt(s) - 0.12],
      ],
      dark,
    );
    ribbon(
      i,
      0,
      RAMP.run,
      s => [
        [inn, HALL.y],
        [inn, yAt(s) + 0.1],
      ],
      clad,
    );
    ribbon(
      i,
      0,
      RAMP.run,
      s => [
        [inn - 0.02, yAt(s) - 0.02],
        [inn - 0.02, yAt(s) + 0.12],
      ],
      glow(0xfff0d0, 1.2),
    );
    // What is up there, in big letters along the side.
    {
      const q = sign([`UPPER CONCOURSE  ▲`], 5.4, 0.62, css(shade(col, 0.6)), '#ffffff'),
        [x, z, a] = escAt(i, inn - 0.12, RAMP.run - 4);
      q.position.set(x, HALL.y + 2.1, z);
      q.rotation.y = a;
      g.add(q);
    }
    // Glass balustrades with a black handrail, between the lanes and outside them.
    for (const o of [inn, RAMP.o - 0.53, RAMP.o + 0.53, out]) {
      ribbon(
        i,
        -0.5,
        RAMP.run + 0.5,
        s => [
          [o, yAt(cl(s)) + 0.05],
          [o, yAt(cl(s)) + 0.95],
        ],
        pane,
      );
      ribbon(
        i,
        -0.5,
        RAMP.run + 0.5,
        s => [
          [o - 0.05, yAt(cl(s)) + 0.98],
          [o + 0.05, yAt(cl(s)) + 0.98],
        ],
        rail,
      );
      ribbon(
        i,
        -0.5,
        RAMP.run + 0.5,
        s => [
          [o - 0.05, yAt(cl(s)) + 0.9],
          [o - 0.05, yAt(cl(s)) + 0.99],
        ],
        rail,
      );
    }
    // The bay: a curved wall of glass behind, lights up it, and an end wall either side.
    ribbon(
      i,
      -RAMP.land,
      RAMP.run,
      () => [
        [BO, HALL.y],
        [BO, SKY.y],
      ],
      wallM,
    );
    for (const s of [-RAMP.land, RAMP.run]) {
      const [x, z, a] = escAt(i, (HALL.o + 0.4 + BO) / 2, s),
        w = new T.Mesh(new T.PlaneGeometry(BO - HALL.o - 0.4, SKY.y - HALL.y), clad);
      w.position.set(x, (SKY.y + HALL.y) / 2, z);
      w.rotation.y = a + PI / 2;
      g.add(w);
    }
    many(
      new T.BoxGeometry(0.12, SKY.y - HALL.y, 0.08),
      lam(0x8b94a1),
      [...Array(11)].map((_, k) => pose(i, BO - 0.05, -RAMP.land + 0.3 + (k * (RAMP.run + RAMP.land - 0.6)) / 10, (SKY.y + HALL.y) / 2).clone()),
    );
    many(
      new T.BoxGeometry(0.7, 0.05, 0.06),
      glow(0xffe6c0, 0.9),
      [...Array(7)].map((_, k) => pose(i, BO - 0.12, 1 + k * 1.8, yAt(1 + k * 1.8) + 2.5, 1).clone()),
    );
    // Upstairs: a rail round the opening.
    const h0 = RAMP.run - RAMP.hole;
    for (const [y0, y1, m] of [
      [0.08, 0.95, pane],
      [0.95, 1.05, rail],
    ]) {
      ribbon(
        i,
        h0,
        RAMP.run,
        () => [
          [BO, SKY.y + y0],
          [BO, SKY.y + y1],
        ],
        m,
        8,
      );
      const [x, z, a] = escAt(i, (SKY.i + BO) / 2, h0),
        e = new T.Mesh(new T.PlaneGeometry(BO - SKY.i, y1 - y0), m);
      e.position.set(x, SKY.y + (y0 + y1) / 2, z);
      e.rotation.y = a + PI / 2;
      g.add(e);
    }
    // Signs: over the way in from the walkway, over the steps, and at the top.
    const hang = (L, w, hh, o, s, y, turn, c = '#0f1318', t = '#ffd34d') => {
      const q = sign(L, w, hh, c, t),
        [x, z, a] = escAt(i, o, s);
      q.position.set(x, y, z);
      q.rotation.y = a + turn;
      g.add(q);
    };
    hang(['▲ UPPER CONCOURSE', 'ESCALATOR  ·  STAIRS'], 3.5, 0.95, HALL.o + 0.35, -RAMP.land / 2, HALL.y + 3.3, 0, css(shade(col, 0.75)), '#ffffff');
    hang(['▲ UP'], 0.95, 0.3, LO[0], 0.1, HALL.y + 2.35, -PI / 2);
    hang(['STAIRS'], 0.95, 0.3, RAMP.o, 0.1, HALL.y + 2.35, -PI / 2, '#0f1318', '#ffffff');
    hang(['NO ENTRY'], 0.95, 0.3, LO[1], 0.1, HALL.y + 2.35, -PI / 2, '#8d2a22', '#ffffff');
    hang(['▼ LOWER CONCOURSE'], 2.6, 0.4, RAMP.o, RAMP.run + 0.05, SKY.y + 2.5, PI / 2);
    return { i, lanes, on: true };
  });
  ar.escTick = dt => {
    for (const e of ar.esc) {
      if (!e.on) continue;
      for (const q of e.lanes) {
        q.k = (q.k + (dt * RIDE) / seg) % 1;
        for (let k = 0; k <= n; k++) {
          const s = Math.min(RAMP.run, Math.max(0, (k - 0.5 + (q.s > 0 ? q.k : 1 - q.k)) * seg)),
            y = yAt(s) + 0.02;
          q.m.setMatrixAt(k, pose(e.i, q.o, s, y));
          q.e.setMatrixAt(k, pose(e.i, q.o, s - seg / 2 + 0.03, y + 0.005));
        }
        q.m.instanceMatrix.needsUpdate = q.e.instanceMatrix.needsUpdate = true;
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
