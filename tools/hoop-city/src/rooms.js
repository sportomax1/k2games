// The rooms behind the doors: every workplace in the building, open to visitors.
// box: where you can walk. start and exit are inside the room. staff: roles that belong there.
import * as T from 'three';
import { Actor, npcSpec, coachSpec } from './people.js';
import { Kitchen, Shop, Gate, Lot, Press, FOOD, M, rbox, add } from './venues.js';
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
export const ROOMS = {
  kitchen: {
    name: 'the kitchen',
    job: 'concessions',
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
    start: [3, 3, Math.PI],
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
    start: [-3, 2.8, Math.PI],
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
      for (let i = 0; i < 4; i++) worker(v, 30 + i, 0x3f7a55 + i * 0x102040, -2 + i * 1.6, -5 - (i % 2), 0, i % 2 ? 'phone' : 'talk');
      return v;
    },
    box: [-7, -9.8, 7, 3],
    blocks: [-3.4, 0, 3.4].flatMap(x => [
      [x - 0.55, -1.6, 0.16, 0.55],
      [x + 0.55, -1.6, 0.16, 0.55],
    ]),
    start: [0, 2.4, Math.PI],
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
    start: [2.6, 1.8, Math.PI],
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
    start: [4.4, 1, Math.PI],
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
    start: [-4.6, 3.4, Math.PI],
    exit: [-4.6, 4],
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
    start: [4.2, 2.3, Math.PI],
    exit: [4.2, 2.9],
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
      return v;
    },
    box: [-14, -10, 14, 12],
    start: [0, 11.4, Math.PI],
    exit: [0, 12],
    cam: { h: 8, d: 9, f: 46, k: 0.9, cz: 1, ahead: 1.4, lim: [-9, 9], port: 1.35 },
    acts: [{ x: 5, z: -0.8, r: 1.5, label: 'Direct a car', do: w => w.happy('Right this way') }],
  },
};
// A snack or a drink you carry about for a while.
export const snack = k => {
  const g = new T.Group();
  add(g, rbox(0.2, 0.012, 0.16, 0.005), M(0xf2f4f7, 0.6));
  g.add(FOOD[k](1));
  g.scale.setScalar(1.25);
  return g;
};
