// The rooms behind the doors: every workplace in the building, open to visitors.
// box: where you can walk. start and exit are inside the room. staff: roles that belong there.
import * as T from 'three';
import { Actor, npcSpec, coachSpec } from './people.js';
import { Kitchen, Shop, Gate, Lot, Press, FOOD, M, rbox, add, car, sign, glow } from './venues.js';
import { Locker } from './sets.js';
import { Office } from './office.js';
import { AISLES } from './aisles.js';
import { Control } from './jobs-crew.js';
import { userLook } from './shift.js';

const worker = (v, seed, top, x, z, yaw, act) => {
  const a = v.actor(new Actor({ ...npcSpec(seed), cache: 'room' + seed, outfit: 'casual', top, bottom: 0x20242c }));
  a.at(x, z, yaw).play(act);
  return a;
};
const cam = { h: 4.4, d: 5.6, f: 48, k: 0.6, cz: -1.5, ahead: 1.4, lim: [-2.6, 2.6], port: 1.4 };
// Where the doors are. s: 1 on the near side, -1 on the far side. to: the room behind it, or the concourse.
export const doorsOf = k => {
  const R = ROOMS[k];
  return (R.doors ??= [
    { x: R.exit[0], z: R.box[3], s: 1, to: 'hall', label: R.tunnel ? 'Out to the concourse' : null },
    ...(R.tunnel ? [{ x: R.tunnel, z: R.box[3], s: 1, to: 'court', label: 'Out to the court' }] : []),
  ]);
};
export const ROOMS = {
  kitchen: {
    name: 'the kitchen',
    job: 'concessions',
    staff: ['concessions', 'cfo', 'gm'],
    make(app, c) {
      const v = new Kitchen(app.sel.home, c);
      worker(v, 6, c, -1.4, 0.7, Math.PI, 'serve');
      worker(v, 4, c, 1.4, 0.9, Math.PI, 'desk');
      return v;
    },
    box: [-6, -6.2, 6, 3.6],
    blocks: [
      [-0.6, -0.45, 7.4, 1],
      [-4.45, 1.8, 0.9, 3.7],
      [4.45, 1.8, 0.9, 3.7],
      [0, 2.1, 2.7, 0.8],
      [-4.2, -4.5, 0.6, 0.6],
      [4.2, -4.5, 0.6, 0.6],
    ],
    exit: [3, 3.6],
    cam: { ...cam, cz: -1.8 },
    acts: [
      { x: 2.2, z: 0.6, r: 1.2, label: 'Help yourself', bad: 'That was somebody’s order', do: w => w.eat('hotdog') },
      { x: 0, z: -1.4, r: 1.6, label: 'Buy a snack', do: w => w.buy() },
    ],
    off: (x, z) => z > -0.1,
  },
  store: {
    name: 'the team store',
    job: 'store',
    make(app, c) {
      const v = new Shop(app.sel.home, c, 0xffc72c);
      worker(v, 5, c, 5.2, 2.1, Math.PI, 'serve');
      for (let i = 0; i < 4; i++)
        worker(v, 40 + i, 0x3f7a55 + i * 0x152030, -5 + i * 3.6, i % 2 ? -8.4 : -4.2, Math.PI + i * 0.3, i % 2 ? 'fold' : 'talk');
      return v;
    },
    box: AISLES.box,
    blocks: AISLES.blocks,
    exit: [-3, 3.4],
    cam: AISLES.cam,
    acts: [
      { x: -6, z: -4.4, r: 1.4, label: 'Try on a tee', do: w => w.happy('It fits') },
      { x: 5, z: 0.4, r: 1.5, label: 'Chat to the cashier', do: w => w.happy('Best seller tonight: the home jersey') },
      { x: 6, z: -4.4, r: 1.4, label: 'Wave a foam finger', do: w => w.happy('Number one!') },
      { x: 7, z: -9, r: 1.4, label: 'Spin a ball', do: w => w.happy('Still got it') },
    ],
  },
  gate: {
    name: 'the main entrance',
    job: 'tickets',
    make(app, c) {
      const v = new Gate(app.sel.home, c);
      worker(v, 1, 0x14181f, -3.4, 0.4, Math.PI, 'hips');
      worker(v, 5, c, 5.4, 0.8, Math.PI, 'desk');
      for (let i = 0; i < 4; i++)
        worker(v, 30 + i, 0x3f7a55 + i * 0x102040, -5 + i * 0.9 + (i > 1 ? 6.6 : 0), -6 - (i % 2), 0, i % 2 ? 'phone' : 'talk');
      worker(v, 9, 0x14181f, 1.75, -0.6, Math.PI, 'wand');
      // Nobody goes round the scanners: glass between them, and the street doors at the back.
      for (const [x, w] of FENCE) {
        add(v.group, rbox(w, 1.15, 0.06, 0.02), M(0x9fc4dc, 0.1, 0.1, { transparent: true, opacity: 0.35 }), x, 0.62, -1.6);
        add(v.group, rbox(w, 0.06, 0.1, 0.02), M(0xc9ced6, 0.25, 0.9), x, 1.2, -1.6);
      }
      for (const x of [-0.72, 0.72]) add(v.group, rbox(1.36, 2.5, 0.06, 0.02), new T.MeshBasicMaterial({ color: 0x35506b }), x, 1.27, -10.86);
      const s = sign(['PARKING LOT  ▲'], 2.6, 0.4, '#1d7a45');
      s.position.set(0, 2.85, -10.8);
      v.group.add(s);
      return v;
    },
    box: [-7, -10.2, 7, 3],
    get blocks() {
      return FENCE.map(([x, w]) => [x, -1.6, w, 0.2]);
    },
    doors: [
      { x: 0, z: 3, s: 1, to: 'hall', label: 'Into the arena' },
      { x: 0, z: -10.2, s: -1, to: 'lot', label: 'Out to the parking lot' },
    ],
    exit: [0, 3],
    cam: { ...cam, k: 0.8, cz: -2 },
    acts: [
      { x: -3.4, z: -0.9, r: 1.1, label: 'Walk through the scanner', do: w => (w.v.light(0, 0), w.happy('All clear')) },
      { x: 5.4, z: -0.2, r: 1.2, label: 'Ask about seats', do: w => w.happy('A few left up top') },
    ],
  },
  control: {
    name: 'building control',
    job: 'operations',
    staff: ['operations', 'maintenance', 'cfo'],
    make(app, c) {
      const v = new Control(app.sel.home, c, w => app.tvSet(w));
      worker(v, 6, 0x2f7a55, 3.4, -4.1, Math.PI, 'console');
      return v;
    },
    box: [-6, -5, 6, 2.4],
    blocks: [
      [-4.9, -4.6, 1.4, 0.5],
      [-2.6, -5.1, 1.3, 0.6],
      [2.6, -5.1, 1.3, 0.6],
      [4.9, -4.6, 1.4, 0.6],
      [-5.2, 0.4, 1.2, 0.9],
      [5.2, 0.4, 1.2, 0.9],
      [0, 2.6, 1.5, 0.6],
    ],
    exit: [2.6, 2.4],
    cam,
    acts: [
      { x: -4.1, z: 0.4, r: 1, label: 'Flick the court lights', bad: 'You turned the lights off mid-game', do: w => w.lights() },
      { x: 4.1, z: 0.4, r: 1, label: 'Say hello on the radio', do: w => w.happy('“Who is this?”') },
    ],
  },
  office: {
    name: 'the front office',
    job: 'cfo',
    staff: ['gm', 'cfo', 'coach', 'operations', 'marketing'],
    make: (app, c) => new Office(app.sel.home, c, w => app.tvSet(w)),
    box: [-6, -2.85, 6, 1.6],
    exit: [4.4, 1.6],
    cam: { h: 3.5, d: 5.4, f: 50, k: 0.5, cz: -1.4, ahead: 2.6, ly: 1.6, lim: [-3.2, 3.2], port: 1.5 },
    acts: [
      { x: -1.5, z: -2.6, r: 1.2, label: 'Change a price', bad: 'Hands off the prices', do: w => w.happy('Hot dogs for a dollar!') },
      { x: 1.5, z: -2.6, r: 1.2, label: 'Ask for a raise', do: w => w.happy('“Ask me after the game”') },
    ],
  },
  press: {
    name: 'the media room',
    job: 'broadcaster',
    staff: ['broadcaster', 'photographer', 'player', 'coach', 'gm', 'replay', 'jumbotron'],
    make: (app, c) => new Press(app.sel.home, c, new Actor(coachSpec(1, 0x1d2533))),
    box: [-5.4, -2.9, 5.4, 4],
    blocks: [
      [0, -1.55, 3.3, 0.9],
      [0, 1.4, 5, 1.4],
    ],
    exit: [-4.6, 4],
    tunnel: 4.4,
    cam: { ...cam, cz: 0 },
    acts: [
      { x: 2.2, z: -1.8, r: 1.1, label: 'Grab the microphone', bad: 'The press conference stops', do: w => w.happy('“No further questions!”') },
      { x: -3.4, z: 0.4, r: 1.2, label: 'Ask a question', do: w => w.happy('“Great question”') },
    ],
  },
  locker: {
    name: 'the locker room',
    job: 'player',
    staff: ['player', 'coach', 'assistant', 'gm', 'mascot'],
    make(app, c) {
      const v = new Locker(app.sel.home, c, new Actor(userLook(app, 6 % app.rosters[app.sel.mine].length, app.sel.mine)));
      worker(v, 4, 0x1f5f8a, 3.4, -1.6, -1, 'talk');
      return v;
    },
    box: [-4.9, -2.3, 4.9, 2.9],
    blocks: [
      [0, -1.1, 2.5, 0.9],
      [0, 0.72, 2.4, 0.6],
    ],
    exit: [4.2, 2.9],
    tunnel: -4,
    cam: { ...cam, h: 3.7, d: 4.6, cz: 0 },
    acts: [
      {
        x: 1.6,
        z: -0.6,
        r: 1.2,
        label: 'Give a pep talk',
        do: w => {
          if (!w.app.day.pep) w.sim.shift(0, 0.06);
          w.happy(w.app.day.pep ? 'They have heard that one' : 'The team is fired up');
          w.app.day.pep = 1;
        },
      },
      { x: -1.6, z: 0.7, r: 1, label: 'Take a sports drink', do: w => w.eat('soda') },
    ],
  },
  lot: {
    name: 'the parking lot',
    job: 'parking',
    make: (app, c) => {
      const v = new Lot(app.sel.home, c);
      worker(v, 3, 0xd8ff2f, 5, -2, 0, 'traffic');
      const g = v.group;
      CARS.forEach(([x, z], i) => {
        const c = car([0x9b2226, 0x2b4f86, 0xe9ebee, 0x20242c, 0x4a7a55, 0xc9ced6, 0xd8a640][i % 7], i % 3 === 1 ? 1 : 0);
        c.position.set(x, 0, z);
        c.rotation.y = x < 0 ? 0 : Math.PI;
        g.add(c);
        for (const d of [-1.45, 1.45]) add(g, new T.PlaneGeometry(5, 0.1), M(0xf1f1ea, 0.8), x, 0.012, z + d, -Math.PI / 2).castShadow = false;
      });
      // The way in: lit doors in the front of the building, and a path up to them.
      add(g, rbox(6.4, 4, 0.3, 0.05), M(c, 0.5), 0, 2, -21.95);
      for (const x of [-1.05, 1.05]) add(g, rbox(2, 2.9, 0.06, 0.02), glow(0xffe3ae, 1.15), x, 1.5, -21.78);
      const s = sign(['MAIN ENTRANCE', 'SECURITY CHECK'], 5.4, 0.95, '#11151c');
      s.position.set(0, 3.5, -21.76);
      g.add(s);
      const path = add(g, new T.PlaneGeometry(4.4, 21), M(0x8b919b, 0.9), 0, 0.01, -10.5, -Math.PI / 2);
      path.castShadow = false;
      for (let i = 0; i < 5; i++) add(g, new T.PlaneGeometry(4.4, 0.55), M(0xf1f1ea, 0.8), 0, 0.02, 3 + i * 1.1, -Math.PI / 2).castShadow = false;
      // The city on the other side of the road.
      add(g, new T.PlaneGeometry(90, 7), M(0x24272c, 0.95), 0, 0.014, 18, -Math.PI / 2).castShadow = false;
      for (let i = 0; i < 18; i++) add(g, new T.PlaneGeometry(2.4, 0.16), M(0xe8c23a, 0.8), -40 + i * 4.8, 0.02, 18, -Math.PI / 2).castShadow = false;
      for (let i = 0; i < 13; i++) {
        const w = 4 + ((i * 7) % 4),
          h = 7 + ((i * 11) % 13),
          b = add(
            g,
            new T.PlaneGeometry(w, h),
            new T.MeshBasicMaterial({ color: [0x182234, 0x1d2a40, 0x141c2b][i % 3] }),
            -36 + i * 6,
            h / 2,
            30 + (i % 3) * 2,
            0,
            Math.PI,
          );
        b.castShadow = false;
        for (let q = 0; q < 14; q++)
          if ((q * 5 + i) % 3)
            add(
              g,
              new T.PlaneGeometry(0.5, 0.6),
              new T.MeshBasicMaterial({ color: q % 4 ? 0xffd98a : 0xbfd8ff }),
              -36 + i * 6 + ((q % 4) - 1.5) * (w / 4.6),
              1.6 + Math.floor(q / 4) * (h / 4.6),
              29.9 + (i % 3) * 2,
              0,
              Math.PI,
            ).castShadow = false;
      }
      return v;
    },
    box: [-17, -20.6, 17, 13.5],
    get blocks() {
      return [
        ...CARS.map(([x, z]) => [x, z, 4.6, 2]),
        ...TREES,
        [-16, -9, 0.4, 0.4],
        [16, -9, 0.4, 0.4],
        [-16, 9, 0.4, 0.4],
        [16, 9, 0.4, 0.4],
        [6.4, -16.5, 0.4, 0.4],
      ];
    },
    doors: [{ x: 0, z: -20.6, s: -1, to: 'gate', label: 'Go in through security' }],
    exit: [0, -20.6],
    wide: 1,
    cam: { h: 5.6, d: 8.4, f: 48, k: 0.9, cz: 1, ly: 1.6, ahead: 3.6, lim: [-9, 9], port: 1.35 },
    acts: [{ x: 5, z: -0.8, r: 1.5, label: 'Direct a car', do: w => w.happy('Right this way') }],
  },
};
const FENCE = [
  [-5.6, 2.9],
  [-1.7, 2.1],
  [1.7, 2.1],
  [5.6, 2.9],
];
const CARS = [-9.4, 9.4].flatMap(x => [-13, -10, -7, -4, -1, 5, 8, 11].filter(z => !(x > 0 && z > -5 && z < 0)).map(z => [x, z]));
const TREES = [...Array(10).keys()].map(i => [-20 + i * 4.4, -18.6, 0.6, 0.6]);
// A snack or a drink you carry about for a while.
export const snack = k => {
  const g = new T.Group();
  add(g, rbox(0.2, 0.012, 0.16, 0.005), M(0xf2f4f7, 0.6));
  g.add(FOOD[k](1));
  g.scale.setScalar(1.25);
  return g;
};
