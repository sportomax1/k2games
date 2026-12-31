// The rooms behind the doors: every workplace in the building, open to visitors.
// box: where you can walk. start and exit are inside the room. staff: roles that belong there.
import { Arcade, ARCADE_BOX, ARCADE_BLOCKS, ARCADE_ACTS } from './arcade.js';
import { LOCKER_FUN } from './lockerfun.js';
import * as T from 'three';
import { Actor, coachSpec, npcSpec } from './people.js';
import { stand } from './eats.js';
import { Shop, Gate, Lot, Press, FOOD, M, rbox, add, car, cyl, sign, glow, Gym, treeX } from './venues.js';
import { nick, logo, teams } from './data.js';
import { css } from './arena.js';
import { Locker } from './sets.js';
import { Office } from './office.js';
import { AISLES } from './aisles.js';
import { Control } from './jobs-crew.js';
import { userLook } from './shift.js';
import { Restaurant, Patio, Dock, Car, PATIO_BLOCKS, DOCK_BLOCKS, LANES, REST_BLOCKS } from './places.js';
import { Suite, Club, PressBox, SUITE_BLOCKS, CLUB_BLOCKS, PRESSBOX_BLOCKS, CLUB_DOORS } from './suites.js';
import { Plaza, PLAZA_BLOCKS } from './plaza.js';
import { adSign, arenaName, house, nameSign, partners } from './sponsors.js';
import { Regular } from './courtgames.js';
import { orderFood, drink, tryOn, yard, tower, court, pep } from './amenities.js';
import { mill, few, queue } from './crowd.js';
import { Lanes } from './lanes.js';
import { Meeting, Clip, MEETING_BLOCKS } from './film.js';

// The middle window of the box office.
export const BOX = { x: 8.6, z: -20.3 };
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
// Who has business on the third level.
const LEVEL3 = [
  ...['broadcaster', 'replay', 'jumbotron', 'photographer', 'scout', 'stats', 'player', 'team', 'coach'],
  ...['gm', 'cfo', 'marketing', 'bartender', 'concessions', 'vendor', 'logistics', 'custodian', 'usher'],
];
const suite = (name, k) => ({
  name,
  make: (app, c) => new Suite(app.sel.home, c, app, k),
  box: [-5.9, -5, 5.9, 3],
  blocks: SUITE_BLOCKS,
  doors: [{ x: 3, z: 3, s: 1, to: 'club', label: 'Back to the hallway' }],
  cam: { h: 3.4, d: 5.2, f: 50, k: 0.35, cz: -1.2, ahead: 1.8, ly: 1.2, lim: [-3, 3], port: 1.4 },
  acts: [
    { x: 0, z: -3.2, r: 1.5, label: 'Watch from the glass', do: w => w.happy('You can see every seat in the house from here') },
    {
      x: -4.7,
      z: -1.4,
      r: 1.5,
      label: 'Help yourself to the buffet',
      do: w => w.load || w.eat(['nachos', 'pretzel', 'burger'][Math.floor(Math.random() * 3)]),
    },
    {
      x: 3.2,
      z: 1.7,
      r: 1.2,
      label: w => `Chat with ${w.v.vip?.name}`,
      do: w => (w.v.vip.play('wave'), w.happy('“The nachos? Eight out of ten”')),
    },
    {
      x: 4.4,
      z: 0.9,
      r: 0.9,
      label: 'Toast the home team',
      do: w => (w.act('drink', 1.4), w.v.actors.forEach(a => a.a.seated || a.play('drink')), w.happy('Cheers all round')),
    },
  ],
});
export const ROOMS = {
  kitchen: {
    name: 'the kitchen',
    job: 'concessions',
    staff: ['concessions', 'cfo', 'gm'],
    make(app, c, n) {
      const v = stand(app.sel.home, c, n > 0 && n < 7 ? n : 0);
      worker(v, 6, c, -1.4, 0.7, Math.PI, 'serve');
      worker(v, 4, c, 1.4, 0.9, Math.PI, 'desk');
      return v;
    },
    box: [-3.85, -1, 3.85, 3.6],
    blocks: [
      [-0.85, -0.45, 6.9, 1],
      [-4.45, 1.8, 0.9, 3.7],
      [4.45, 1.8, 0.9, 3.7],
      [0, 2.1, 2.7, 0.8],
    ],
    doors: [{ x: 3.3, z: -1, s: -1, to: 'hall', label: 'Out to the concourse' }],
    shallow: 1,
    cam: { h: 4.2, d: 4.6, f: 52, k: 0.5, cz: 1.4, ahead: 2.6, lim: [-1.7, 1.7], port: 1.35 },
    acts: [{ x: 2.2, z: 0.6, r: 1.2, label: 'Help yourself', bad: 'That was somebody’s order', do: w => w.eat('hotdog') }],
    off: () => true,
  },
  store: {
    name: 'the team store',
    job: 'store',
    make(app, c) {
      const v = new Shop(app.sel.home, c, 0xffc72c);
      worker(v, 5, c, 5.2, 2.1, Math.PI, 'serve');
      mill(v, few(app, 4), { box: AISLES.box, blocks: AISLES.blocks, seed: 380, acts: ['serve', 'phone', 'hips', 'talk'] });
      for (let i = 0; i < 4; i++)
        worker(v, 40 + i, 0x3f7a55 + i * 0x152030, -5 + i * 3.6, i % 2 ? -8.4 : -4.2, Math.PI + i * 0.3, i % 2 ? 'fold' : 'talk');
      return v;
    },
    box: AISLES.box,
    blocks: AISLES.blocks,
    exit: [-3, 3.4],
    cam: AISLES.cam,
    acts: [
      { x: -8.6, z: -7.4, r: 1.6, label: 'Try something on', do: tryOn },
      { x: 5, z: 0.4, r: 1.5, label: 'Chat to the cashier', do: w => w.happy('Best seller tonight: the home jersey') },
      { x: 6, z: -4.4, r: 1.4, label: 'Wave a foam finger', do: w => w.happy('Number one!') },
      { x: 7, z: -9, r: 1.4, label: 'Spin a ball', do: w => w.happy('Still got it') },
    ],
  },
  gate: {
    name: 'the main entrance',
    job: 'security',
    make(app, c) {
      const v = new Gate(app.sel.home, c);
      worker(v, 1, 0x14181f, -5.1, 0.2, Math.PI, 'hips');
      worker(v, 5, c, 5.4, 0.8, Math.PI, 'desk');
      // Three lanes with real lines. One is kept for staff unless you came to watch.
      line = v.lanes = new Lanes(app, v, app.day.role === 'fan' ? -1 : 2);
      (v.mills ??= []).push(dt => v.lanes.update(dt));
      (v.ends ??= []).push(() => v.lanes.end());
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
      {
        x: () => line.tail.x,
        z: () => line.tail.z,
        r: 3,
        label: w => (w.role !== 'fan' || w.cleared || w.steps || line.me || w.z > -1.6 ? null : 'Join the shortest line'),
        do: w => line.join(w),
      },
      { x: 5.4, z: -0.2, r: 1.2, label: 'Ask for directions', do: w => w.happy('“Food both ways, elevators past the doors, gym upstairs”') },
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
    job: 'photographer',
    staff: ['broadcaster', 'player', 'team', 'coach', 'gm', 'replay', 'jumbotron'],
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
    staff: ['player', 'team', 'coach', 'assistant', 'gm', 'mascot'],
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
    doors: [
      { x: 4.2, z: 2.9, s: 1, to: 'hall', label: 'Out to the concourse' },
      { x: 0.4, z: 2.9, s: 1, to: 'meeting', label: 'Into the meeting room' },
      { x: -4, z: 2.9, s: 1, to: 'court', label: 'Out to the court' },
    ],
    cam: { ...cam, h: 3.7, d: 4.6, cz: 0 },
    acts: [
      ...LOCKER_FUN,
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
      { x: -3.9, z: -1.3, r: 1.1, label: 'Stretch', do: w => (w.act('toetouch', 1.6), w.happy('Loose')) },
      {
        x: 3.9,
        z: 0.8,
        r: 1.1,
        label: 'Turn the music up',
        do: w => (w.v.actors.forEach(a => a.a.seated || a.play('dance2')), w.happy('The room is bouncing')),
      },
      { x: -0.4, z: -2, r: 1, label: 'Draw up a play', do: pep },
    ],
  },
  meeting: {
    name: 'the team meeting room',
    job: 'team',
    staff: ['player', 'team', 'coach', 'assistant', 'gm', 'scout', 'mascot'],
    make: (app, c) => new Meeting(app, app.sel.home, c),
    box: [-5.6, -3.9, 5.6, 4.2],
    blocks: MEETING_BLOCKS,
    doors: [{ x: -4.4, z: 4.2, s: 1, to: 'locker', label: 'Back to the locker room' }],
    cam: { h: 4, d: 5.4, f: 50, k: 0.45, cz: 0, ahead: 1.6, ly: 1.2, lim: [-3, 3], port: 1.4 },
    acts: [
      { x: 0, z: -2.2, r: 1.5, label: 'Study a clip', do: w => w.play1(new Clip(w, ok => ok && w.staffOf('meeting') && w.sim.shift(0, 0.02))) },
      {
        x: 0,
        z: 0.4,
        r: 1.1,
        label: 'Slap hands down the row',
        do: w => (w.act('highfive', 0.8), w.v.mates.forEach(a => a.play('clap')), w.happy('Everybody is locked in')),
      },
      { x: 3.1, z: -2, r: 1, label: 'Ask coach for a tip', do: w => (w.v.coach.play('point'), w.happy('“Watch the weak side”')) },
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
      const s = nameSign(app.sel.home, 6.2, 0.95, { sub: 'MAIN ENTRANCE  ·  SECURITY CHECK' });
      s.position.set(0, 3.5, -21.76);
      g.add(s);
      // The box office: windows on the front of the building, beside the doors, each with a line.
      add(g, rbox(12, 3.6, 0.2, 0.05), M(0x23405c, 0.5), BOX.x, 1.8, -21.86);
      const bo = sign(['BOX OFFICE'], 5, 0.62, '#11151c', '#ffd34d');
      bo.position.set(BOX.x, 3.15, -21.72);
      g.add(bo);
      [4.6, BOX.x, 12.6].forEach((x, i) => {
        add(g, rbox(1.9, 1.35, 0.05, 0.02), glow(0xffe3ae, 0.9), x, 1.72, -21.74);
        add(g, rbox(2.1, 0.08, 0.45, 0.02), M(0xc9ced6, 0.3, 0.7), x, 1.02, -21.5);
        const n = sign([['WILL CALL', 'TICKETS', 'TICKETS'][i]], 1.7, 0.28, '#1d7a45');
        n.position.set(x, 2.55, -21.72);
        g.add(n);
        worker(v, 5 + i * 2, c, x, -21.72, 0, 'desk');
        queue(
          v,
          few(app, i === 1 ? 2 : 3),
          k => ({ x: x + (i === 1 ? 1.1 : 0), z: -20.5 + k * 0.85, yaw: Math.PI }),
          () => ({ x: x < 8 ? 1.4 : x - 3, z: -20 }),
          { seed: 560 + i * 40, every: 4 },
        );
      });
      const ep = sign(['EVENT PLAZA', 'LIVE MUSIC  ·  FOOD'], 4.2, 0.95, '#5b3a78');
      ep.position.set(-8.9, 3.4, -21.7);
      g.add(ep);
      for (const x of [-1.05, 1.05]) add(g, rbox(2, 2.7, 0.06, 0.02), glow(0xffe3ae, 1.1), -8.9 + x, 1.4, -21.8);
      // Fans on their way in, tailgates, people looking for their car.
      mill(v, few(app, 7), {
        box: [-7, -19.5, 7, 12],
        blocks: [...CARS.map(([x, z]) => [x, z, 4.6, 2]), ...TREES],
        seed: 600,
        over: i => (i % 2 ? { top: c } : {}),
        v0: 1.5,
      });
      frontage(g, app.sel.home, c);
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
        ...TOTEMS.map(([x, z]) => [x, z, 1.5, 0.6]),
        ...POLES.map(([x, z]) => [x, z, 0.3, 0.3]),
      ];
    },
    doors: [
      { x: 0, z: -20.6, s: -1, to: 'gate', label: 'Go in through security' },
      { x: -8.9, z: -20.6, s: -1, to: 'plaza', label: 'Go to the event plaza' },
    ],
    exit: [0, -20.6],
    // You come out with the front of the building in view, not from inside its wall.
    shallow: 1,
    wide: 1,
    cam: { h: 5.6, d: 8.4, f: 48, k: 0.06, cz: 1, ly: 1.6, ahead: 3.6, lim: [-9, 9], port: 1.35 },
    acts: [
      { x: 5, z: -0.8, r: 1.5, label: 'Direct a car', do: w => w.happy('Right this way') },
      {
        x: BOX.x,
        z: BOX.z,
        r: 1.3,
        label: w => (w.role === 'tickets' ? null : 'Ask at the box office'),
        do: w =>
          w.ask(
            {
              k: 'pick',
              title: 'Box office',
              card: [
                ['Your seat', { court: 'Courtside', upper: 'Upper deck' }[w.app.day.seat] || 'Lower bowl'],
                ['One courtside left', '60 cr'],
              ],
              opts: ['Upgrade', 'Not tonight'],
            },
            (_, i) => {
              if (i !== 0) return;
              if (w.app.credits() < 60) return w.ui.toast('That costs 60 credits', 'bad');
              w.app.setCredits(w.app.credits() - 60);
              w.app.day.seat = 'court';
              w.au.cash();
              w.happy('Courtside. You are next to somebody famous');
            },
          ),
      },
    ],
  },
};
Object.assign(ROOMS, {
  arcade: {
    name: 'the arcade',
    make: (app, c) => new Arcade(app.sel.home, c, app),
    box: ARCADE_BOX,
    blocks: ARCADE_BLOCKS,
    exit: [1.5, 3.6],
    cam: { h: 4, d: 5.6, f: 50, k: 0.3, cz: -2, ahead: 1.4, lim: [-4.6, 4.6], port: 1.35 },
    acts: ARCADE_ACTS,
  },
  restaurant: {
    name: 'The Baseline',
    job: 'bartender',
    make: (app, c) => new Restaurant(app.sel.home, c, app),
    box: [-7.4, -7, 7.4, 3.6],
    blocks: [...REST_BLOCKS, [-2.6, -4.05, 6.4, 0.5]],
    exit: [4, 3.6],
    cam: { h: 4.2, d: 5.6, f: 50, k: 0.3, cz: -2, ahead: 1.2, lim: [-4.5, 4.5], port: 1.35 },
    acts: [
      { x: 1.7, z: -4.2, r: 1.5, label: 'Order at the bar', do: drink },
      { x: 4.4, z: -0.5, r: 1.4, label: 'Take a table and order', do: orderFood },
      { x: -5, z: -6.1, r: 1, label: 'Pour your own', bad: '“Out from behind the bar, please”', do: w => w.eat('soda') },
      { x: 2.4, z: 2.4, r: 1, label: 'Talk to the host', do: w => w.happy('“Bar stools are first come, first served”') },
    ],
  },
  // The third level: private, and everything on it is behind this hallway.
  club: {
    name: 'the suite level',
    shallow: 1,
    staff: LEVEL3,
    make: (app, c) => new Club(app.sel.home, c, app),
    box: [-7, -4.9, 7, 3.4],
    blocks: CLUB_BLOCKS,
    doors: [
      { x: 3, z: 3.4, s: 1, to: 'hall', label: 'Down to the upper concourse' },
      { x: -3, z: 3.4, s: 1, to: 'car', label: 'Take the elevator' },
      ...CLUB_DOORS.map(([x, to]) => ({
        x,
        z: -4.9,
        s: -1,
        to,
        label: { suite: 'Into Suite 301', owner: 'Into the owner’s suite', pressbox: 'Into the press box' }[to],
      })),
    ],
    cam: { h: 3.6, d: 5.4, f: 50, k: 0.35, cz: -1.4, ahead: 1.8, ly: 1.2, lim: [-4.5, 4.5], port: 1.4 },
    acts: [
      { x: 0, z: 1.5, r: 1.3, label: 'Talk to the host', do: w => w.happy('“Suite 301 on the left, press box on the right”') },
      { x: -2.5, z: -4, r: 1, label: 'Check the score', do: w => w.happy('You can hear the building through the floor') },
    ],
  },
  suite: suite('Suite 301', 0),
  owner: suite('the owner’s suite', 1),
  pressbox: {
    name: 'the press box',
    job: 'broadcaster',
    staff: ['replay', 'jumbotron', 'photographer', 'scout', 'gm', 'marketing', 'stats'],
    make: (app, c) => new PressBox(app.sel.home, c, app),
    box: [-6, -0.6, 6, 2.6],
    blocks: PRESSBOX_BLOCKS,
    doors: [{ x: 4.6, z: 2.6, s: 1, to: 'club', label: 'Back to the hallway' }],
    cam: { h: 3.4, d: 4.8, f: 52, k: 0.3, cz: 0, ahead: 2.4, ly: 1.3, lim: [-3.4, 3.4], port: 1.4 },
    acts: [
      { x: 0, z: 0, r: 1.2, label: 'Look down at the court', do: w => w.happy('The best seat in the house, and nobody up here is allowed to cheer') },
      { x: -3.2, z: 0.4, r: 1, label: 'Say hello on the air', bad: 'You are live on air', do: w => w.happy('“And we have a visitor in the booth!”') },
    ],
  },
  gym: {
    name: 'the practice gym',
    job: 'practice',
    make(app, c) {
      const K = app.match.kits[app.match.homeT],
        v = new Gym(app.sel.home, c, K.accent || K.alt, app.q),
        R = [...Array(few(app, 3))].map((_, i) => new Regular(app, v, v.hoop2, -1, 230 + i));
      v.ball.visible = false;
      (v.mills ??= []).push(dt => R.forEach(r => r.update(dt)));
      (v.ends ??= []).push(() => R.forEach(r => r.dispose()));
      const s = sign(['OPEN RUN', 'PIG · HORSE · 21 · KNOCKOUT'], 4.6, 1.2, '#f4f6f8', '#1b2a44');
      s.position.set(0, 1.7, -10.4);
      v.group.add(s);
      mill(v, few(app, 3), { box: [-14, 6.6, 14, 8.6], seed: 390, acts: ['clap', 'talk', 'drink', 'phone'] });
      return v;
    },
    box: [-15, -8.6, 15, 8.9],
    exit: [0, 8.9],
    wide: 1,
    cam: { h: 4.8, d: 8, f: 48, k: 0.12, cz: 0, ly: 1.3, ahead: 1.4, lim: [-10, 10], port: 1.35 },
    acts: [
      { x: 6.5, z: 0, r: 3.4, label: 'Play PIG, HORSE or 21', do: w => court(w) },
      { x: 4, z: -8.2, r: 1.8, label: 'Take a ball and shoot around', do: w => court(w, 'shoot') },
      { x: -4, z: -8.2, r: 1.8, label: 'Take a ball and shoot around', do: w => court(w, 'shoot') },
    ],
  },
  patio: {
    name: 'the rooftop patio',
    make: (app, c) => new Patio(app.sel.home, c, app),
    box: [-11, -7.6, 11, 3.6],
    blocks: PATIO_BLOCKS,
    doors: [
      { x: 2.4, z: 3.6, s: 1, to: 'hall', label: 'Back inside' },
      { x: -2.4, z: 3.6, s: 1, to: 'car', label: 'Take the elevator' },
    ],
    wide: 1,
    cam: { h: 3.6, d: 6.6, f: 50, k: 0.15, cz: -1, ly: 1.5, ahead: 2, lim: [-8, 8], port: 1.35 },
    acts: [
      { x: -7, z: 0.6, r: 1.5, label: 'Play cornhole', do: w => yard(w, LANES.bags) },
      { x: 7, z: 0.4, r: 1.5, label: 'Play ring toss', do: w => yard(w, LANES.rings) },
      { x: 2.7, z: -2.2, r: 1.4, label: 'Pull a block from the tower', do: tower },
      {
        x: 5,
        z: -7.1,
        r: 1.2,
        label: 'Look through the telescope',
        do: w =>
          w.happy(['The harbor lights are on', 'You can see your own seat from here', 'Someone is waving back'][Math.floor(Math.random() * 3)]),
      },
      { x: -4.4, z: -7.2, r: 1.5, label: 'Take in the city', do: w => (w.act('phone', 1.2), w.happy('What a view')) },
      { x: -1.6, z: -2.1, r: 1.1, label: 'Warm your hands', do: w => w.happy('Toasty') },
      { x: -9.4, z: 2, r: 1.3, label: 'Get a lemonade', do: w => w.buy('soda') },
    ],
  },
  dock: {
    name: 'the loading dock',
    job: 'logistics',
    staff: ['logistics', 'concessions', 'vendor', 'store', 'bartender', 'cfo'],
    make: (app, c) => new Dock(app.sel.home, c, app),
    box: [-7, -5.8, 7, 4],
    blocks: DOCK_BLOCKS,
    exit: [0, 4],
    cam: { h: 4.3, d: 5.8, f: 50, k: 0.3, cz: -1, ahead: 1.4, lim: [-4, 4], port: 1.35 },
    acts: [
      { x: -5.2, z: 1.2, r: 1.1, label: 'Sign the delivery sheet', bad: '“That is not your signature”', do: w => w.act('desk', 0.8) },
      { x: 3.5, z: -5.6, r: 1.1, label: 'Look in the truck', do: w => w.happy('Four thousand hot dog buns') },
    ],
  },
  plaza: {
    name: 'the event plaza',
    job: 'band',
    make: (app, c) => new Plaza(app.sel.home, c, app),
    box: [-13, -7.2, 13, 6.6],
    blocks: PLAZA_BLOCKS,
    doors: [
      { x: 0, z: 6.6, s: 1, to: 'hall', label: 'Into the arena' },
      { x: 10, z: -7.2, s: -1, to: 'lot', label: 'Out to the parking lot' },
    ],
    wide: 1,
    cam: { h: 4.4, d: 7.6, f: 50, k: 0.12, cz: -1, ly: 1.5, ahead: 2.2, lim: [-9, 9], port: 1.35 },
    acts: [
      {
        x: 0,
        z: -3,
        r: 1.8,
        label: 'Dance to the band',
        do: w => (w.act(['dance1', 'dance2', 'dance3'][Math.floor(Math.random() * 3)], 2.4), w.happy('The drummer nods at you')),
      },
      {
        x: 3,
        z: -3.4,
        r: 1.1,
        label: 'Tip the band, 5 credits',
        do: w => w.app.credits() >= 5 && (w.app.setCredits(w.app.credits() - 5), w.au.cash(), w.happy('They play the next one for you')),
      },
      { x: -8.2, z: -1.9, r: 1.3, label: 'Order at the food truck', do: w => w.buy('nachos') },
      {
        x: 4,
        z: 3,
        r: 1.4,
        label: 'Take a photo with the letters',
        do: w => (w.act('threes', 1.4), w.au.tone(1200, 0.05, { v: 0.2 }), w.happy('Posted. Forty likes already')),
      },
      { x: 8.8, z: 2.7, r: 1.2, label: 'Toss in a coin', do: w => w.happy('You wished for a win') },
    ],
  },
  car: {
    name: 'the elevator',
    make: (app, c) => new Car(app.sel.home, c),
    box: [-1.25, -1.5, 1.25, 1.2],
    blocks: [[-1.1, -0.3, 0.3, 0.3]],
    doors: [{ x: 0, z: -1.5, s: -1, to: 'floor', label: 'Step out' }],
    cam: { h: 2.5, d: 3.9, f: 50, k: 0.4, cz: 0, ahead: 1.6, ly: 1.35, lim: [-0.4, 0.4], port: 1.2 },
    acts: [],
  },
});
// The lines at the front door, as of the last time somebody walked in.
let line;
const FENCE = [
  [-5.6, 2.9],
  [-1.7, 2.1],
  [1.7, 2.1],
  [5.6, 2.9],
];
const CARS = [-9.4, 9.4].flatMap(x => [-13, -10, -7, -4, -1, 5, 8, 11].filter(z => !(x > 0 && z > -5 && z < 0)).map(z => [x, z]));
const TREES = treeX.map(x => [x, -18.6, 0.6, 0.6]);
// On the walk up: the name of the place on two stone markers, banners on poles, and a billboard.
const TOTEMS = [-3.6, 3.6].map(x => [x, -8.6]);
const POLES = [-3.1, 3.1].flatMap(x => [-15.4, -2].map(z => [x, z]));
function frontage(g, club, c) {
  club = house.club ?? club;
  const L = partners(club);
  TOTEMS.forEach(([x, z], i) => {
    add(g, rbox(1.5, 2.5, 0.4, 0.06), M(0x1a1f28, 0.4, 0.3), x, 1.25, z);
    add(g, rbox(1.7, 0.14, 0.6, 0.04), M(c, 0.6), x, 0.07, z);
    const kind = arenaName(club).split(' ').pop(),
      a = adSign(L[0], 1.3, 1.62, { tag: kind });
    a.position.set(x, 1.52, z + 0.215);
    const b = sign([i ? 'WELCOME' : nick(club)], 1.3, 0.38, css(c));
    b.position.set(x, 0.42, z + 0.215);
    g.add(a, b);
  });
  POLES.forEach(([x, z], i) => {
    add(g, cyl(0.05, 0.07, 5, 12), M(0x59616c, 0.4, 0.7), x, 2.5, z);
    const s = Math.sign(x);
    for (const back of [0, Math.PI]) {
      const q = i % 2 ? adSign(L[1 + i], 0.9, 1.9) : sign([logo(teams[club][0])], 0.9, 1.9, css(c), '#fff', { size: 0.34 });
      q.position.set(x + s * 0.52, 3.9, z + (back ? -0.01 : 0.01));
      q.rotation.y = back;
      g.add(q);
    }
    add(g, cyl(0.02, 0.02, 1, 8), M(0x59616c, 0.4, 0.7), x + s * 0.5, 4.88, z, 0, 0, Math.PI / 2);
  });
  // Paid space over the box office windows and the plaza doors, and a billboard on the roof.
  [
    [12.8, L[1]],
    [-14, L[2]],
  ].forEach(([x, s]) => {
    const q = adSign(s, 7.4, 2);
    q.position.set(x > 0 ? 15.4 : -15.4, 5.2, -21.72);
    g.add(q);
  });
}
// A snack or a drink you carry about for a while.
export const snack = k => {
  const g = new T.Group();
  add(g, rbox(0.2, 0.012, 0.16, 0.005), M(0xf2f4f7, 0.6));
  g.add(FOOD[k](1));
  g.scale.setScalar(1.25);
  return g;
};
