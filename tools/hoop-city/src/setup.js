// Before the doors open: an empty building, half the lights, and everything still to set up.
// Each job puts its own things in place by hand. When the list is done the doors open, the
// house lights come up and the first fans walk in.
import * as T from 'three';
import { h } from './ui.js';
import { castOf } from './cast.js';
import { M, rbox, add, cyl, glow, sign } from './venues.js';
import { World, place } from './world.js';
import { V } from './shift.js';
import { clamp } from './anim.js';
import { FRONTS, GATE } from './ring.js';
import { makeBall } from './arena.js';
import { crate } from './places.js';

// ---- things to put out -------------------------------------------------------------------
const G = f => (c, i) => {
  const g = new T.Group();
  f(g, c, i);
  return g;
};
const THING = {
  towel: G((g, c) => add(g, rbox(0.42, 0.05, 0.3, 0.02), M(c, 0.95), 0, 0.03, 0)),
  program: G((g, c) => {
    add(g, rbox(0.24, 0.02, 0.32, 0.006), M(0xf4f4f0, 0.7), 0, 0.02, 0);
    add(g, rbox(0.2, 0.012, 0.12, 0.004), M(c, 0.6), 0, 0.03, -0.06);
  }),
  sticks: G((g, c) => {
    for (const s of [-1, 1]) add(g, cyl(0.035, 0.035, 0.5, 16), M(s > 0 ? c : 0xf4f4f0, 0.4), s * 0.05, 0.05, 0, Math.PI / 2);
  }),
  post: G((g, c) => {
    add(g, cyl(0.16, 0.18, 0.03, 28), M(0x30353d, 0.4, 0.5), 0, 0.015, 0);
    add(g, cyl(0.024, 0.024, 0.95, 16), M(0xd9b45a, 0.25, 0.9), 0, 0.5, 0);
    add(g, rbox(0.1, 0.07, 0.1, 0.02), M(c, 0.5), 0, 0.96, 0);
  }),
  tripod: G(g => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      add(
        g,
        cyl(0.016, 0.02, 1.25, 10),
        M(0x20242c, 0.4, 0.4),
        Math.cos(a) * 0.2,
        0.6,
        Math.sin(a) * 0.2,
        Math.sin(a) * -0.32,
        0,
        Math.cos(a) * 0.32,
      );
    }
    add(g, rbox(0.2, 0.22, 0.42, 0.03), M(0x59616e, 0.4), 0, 1.32, 0);
    add(g, cyl(0.07, 0.08, 0.2, 28), M(0x0c0d10, 0.25), 0, 1.33, -0.3, Math.PI / 2);
  }),
  still: G(g => {
    add(g, rbox(0.3, 0.05, 0.26, 0.02), M(0x20242c, 0.5), 0, 0.03, 0);
    add(g, rbox(0.22, 0.15, 0.11, 0.02), M(0x14171c, 0.35), 0, 0.14, 0);
    add(g, cyl(0.055, 0.05, 0.2, 28), M(0xe4e6ea, 0.35), 0, 0.14, -0.13, Math.PI / 2);
  }),
  speaker: G(g => {
    add(g, rbox(0.56, 1, 0.46, 0.03), M(0x14171c, 0.6), 0, 0.5, 0);
    for (const [y, r] of [
      [0.32, 0.19],
      [0.72, 0.12],
    ])
      add(g, cyl(r, r, 0.03, 36), M(0x3a414c, 0.4, 0.3), 0, y, -0.235, Math.PI / 2);
  }),
  mat: G((g, c) => add(g, rbox(1.7, 0.09, 1.1, 0.03), M(c, 0.7), 0, 0.045, 0)),
  drum: G((g, c) => {
    add(g, cyl(0.27, 0.27, 0.3, 40), M(c, 0.35), 0, 0.5, 0);
    for (const y of [0.35, 0.65]) add(g, cyl(0.285, 0.285, 0.03, 40), M(0xe4e6ea, 0.25, 0.8), 0, y, 0);
    for (const s of [-1, 1]) add(g, cyl(0.012, 0.012, 0.62, 8), M(0x9aa2ad, 0.3, 0.8), s * 0.14, 0.28, 0, 0, 0, s * 0.5);
  }),
  micstand: G(g => {
    add(g, cyl(0.17, 0.19, 0.03, 28), M(0x20242c, 0.4, 0.4), 0, 0.015, 0);
    add(g, cyl(0.013, 0.013, 1.45, 12), M(0xc9ced6, 0.25, 0.9), 0, 0.75, 0);
    add(g, new T.SphereGeometry(0.04, 20, 16), M(0x9aa2ad, 0.35, 0.8), 0, 1.53, 0);
  }),
  laptop: G(g => {
    add(g, rbox(0.34, 0.02, 0.24, 0.008), M(0x8b929c, 0.3, 0.7), 0, 0.01, 0);
    add(g, rbox(0.34, 0.22, 0.015, 0.006), M(0x8b929c, 0.3, 0.7), 0, 0.12, -0.12);
    add(g, new T.PlaneGeometry(0.31, 0.19), glow(0x6fb7ff, 1.2), 0, 0.12, -0.11);
  }),
  rack: G((g, c) => {
    for (const s of [-1, 1]) add(g, cyl(0.02, 0.02, 1.5, 12), M(0x30353d, 0.3, 0.6), s * 0.5, 0.75, 0);
    add(g, cyl(0.02, 0.02, 1.02, 12), M(0x30353d, 0.3, 0.6), 0, 1.48, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 6; i++) add(g, rbox(0.05, 0.62, 0.4, 0.02), M(i % 2 ? c : 0xf4f4f0, 0.8), -0.38 + i * 0.15, 1.12, 0);
  }),
  ballrack: G(g => {
    for (const y of [0.3, 0.72]) add(g, rbox(1.1, 0.03, 0.26, 0.01), M(0x30353d, 0.4, 0.5), 0, y, 0);
    for (const s of [-1, 1]) add(g, cyl(0.02, 0.02, 0.9, 10), M(0x30353d, 0.4, 0.5), s * 0.54, 0.45, 0);
    for (let i = 0; i < 8; i++) {
      const b = makeBall(0.121);
      b.position.set(-0.38 + (i % 4) * 0.255, i > 3 ? 0.86 : 0.44, 0);
      g.add(b);
    }
  }),
  crate: (c, i) => crate(i % 3, 0.9),
};
const line = (n, x0, x1, z) => [...Array(n)].map((_, i) => [x0 + ((x1 - x0) * i) / Math.max(1, n - 1), z]);
const ring = (n, o, i, w) => [...Array(n)].map((_, k) => ['hall', o, i, (k - (n - 1) / 2) * w]);

// ---- the jobs ----------------------------------------------------------------------------
// put:   carry `n` from a stack and set them down one by one where the rings are
// sweep: walk over the dusty patches with the broom
// game:  a short hands-on task (see mini.js) on the spot. fx runs when it is done
const seq = (title, moves, x) => ({ k: 'seq', title, moves, n: 4, t: 10, ...x });
const fill = (title, label, x) => ({ k: 'fill', title, label, n: 2, ...x });
const time = (title, label, x) => ({ k: 'time', title, label, n: 2, ...x });
const steer = (title, x) => ({ k: 'steer', title, hold: 2.2, ...x });
const aim = (title, icon, x) => ({ k: 'aim', title, icon, hold: 1.4, ...x });
const mash = (title, label, other, x) => ({ k: 'mash', title, label, other, n: 12, ...x });
const sort = (title, moves, items, x) => ({ k: 'sort', title, moves, items, n: 6, ...x });
const HALLX = FRONTS[4];
const JOBS = {
  operations: [
    {
      n: 'Main breakers',
      icon: '💡',
      at: [-15.6, 3],
      label: 'Bring up the first bank',
      game: seq('Breakers up, in order', ['Main', 'East', 'West', 'Center']),
      fx: s => s.lamp(0.4),
    },
    {
      n: 'East basket',
      icon: '🏀',
      at: [12.4, 2.2],
      label: 'Raise the basket',
      game: fill('Crank it up, stop at ten feet', 'Hold to raise', { n: 1 }),
      fx: s => s.rise(1),
    },
    {
      n: 'West basket',
      icon: '🏀',
      at: [-12.4, 2.2],
      label: 'Raise the basket',
      game: fill('Crank it up, stop at ten feet', 'Hold to raise', { n: 1 }),
      fx: s => s.rise(0),
    },
    { n: 'Drive the court', icon: '🧹', sweep: 9, z: [-5, 5] },
  ],
  maintenance: [
    { n: 'Level the east rim', icon: '📐', at: [12.2, 1.4], label: 'Put the level on it', game: steer('Keep the bubble in the middle') },
    {
      n: 'Bolt it down',
      icon: '🔧',
      at: [15.4, 1.2],
      label: 'Tighten the base',
      game: mash('Ratchet it tight', 'Pull', 'Push', { pose: 'crouchwork' }),
    },
    { n: 'West rim', icon: '📐', at: [-12.2, 1.4], label: 'Put the level on it', game: steer('Keep the bubble in the middle') },
    {
      n: 'Horn and lights',
      icon: '🚨',
      at: [-2, 9],
      label: 'Test the red light',
      game: time('Horn and light together', 'Test'),
      fx: s => (s.au.horn(), s.lamp(0.7)),
    },
  ],
  custodian: [
    { n: 'Dust the court', icon: '🧹', sweep: 12, z: [-6, 6] },
    {
      n: 'Front row seats',
      icon: '🧽',
      at: [-8.7, 9.3],
      label: 'Wipe down the seats',
      game: mash('Scrub, left and right', 'Left', 'Right', { pose: 'crouchwork' }),
    },
    {
      n: 'Other side',
      icon: '🧽',
      at: [8.7, 9.3],
      label: 'Wipe down the seats',
      game: mash('Scrub, left and right', 'Left', 'Right', { pose: 'crouchwork' }),
    },
  ],
  usher: [
    { n: 'Programs', icon: '📖', put: 'program', from: [0, 7], to: [...line(4, -10.4, -7, 9.9), ...line(4, 7, 10.4, 9.9)], y: 0.5 },
    { n: 'Rope off the floor', icon: '🚧', put: 'post', from: [-13, 7.4], to: line(4, -15.6, -13, 9.2).concat([[15.6, 9.2]]) },
    {
      n: 'Radio check',
      icon: '📻',
      at: [0, 8.9],
      label: 'Check in with the other aisles',
      game: seq('Answer them in order', ['Aisle 1', 'Aisle 2', 'Aisle 3', 'Aisle 4']),
    },
  ],
  security: [
    { n: 'Dark corner', icon: '🔦', at: [-15.4, -5.6], label: 'Shine a light in', game: aim('Keep the light on it', '🎒') },
    { n: 'Under the stands', icon: '🔦', at: [15.4, -5.6], label: 'Shine a light in', game: aim('Keep the light on it', '📦') },
    { n: 'Barriers', icon: '🚧', put: 'post', from: [13, 7.2], to: line(5, 12, 16, 9.2) },
    { n: 'Radio check', icon: '📻', at: [0, 8.9], label: 'Call every post', game: seq('Post by post', ['Gate', 'Tunnel', 'Floor', 'Roof']) },
  ],
  marketing: [
    { n: 'Rally towels', icon: '🧣', put: 'towel', from: [0, 7], to: [...line(5, -10.6, -7, 9.9), ...line(5, 7, 10.6, 9.9)], y: 0.5 },
    { n: 'Sponsor banner', icon: '🪧', at: [0, 9], label: 'Hang the banner', game: steer('Straight, straight… hold it there'), fx: s => s.banner() },
    {
      n: 'Test the board',
      icon: '📺',
      at: [5, 5],
      label: 'Run tonight’s ad',
      game: time('Start it on the count', 'Roll'),
      fx: s => s.m.arena.board({ big: 'TONIGHT', line: 'TEST: LOOKS GREAT' }),
    },
  ],
  hype: [
    { n: 'Thunder sticks', icon: '🥁', put: 'sticks', from: [0, 7], to: [...line(4, -10.4, -7, 9.9), ...line(4, 7, 10.4, 9.9)], y: 0.5 },
    { n: 'Charge the cannon', icon: '💨', at: [-4, 4], label: 'Fill the tank', game: fill('Into the green, not the red', 'Hold for air', { n: 3 }) },
    { n: 'Roll the shirts', icon: '👕', at: [4, 4], label: 'Roll them tight', game: seq('Roll a T-shirt', ['Fold', 'Tuck', 'Roll', 'Band']) },
  ],
  jumbotron: [
    {
      n: 'Sideline cameras',
      icon: '🎥',
      put: 'tripod',
      from: [0, 5],
      to: [
        [-11, 9],
        [0, 9.1],
        [11, 9],
      ],
    },
    {
      n: 'Line up the screen',
      icon: '📺',
      at: [0, 0],
      label: 'Calibrate the picture',
      game: aim('Bring the cross onto the mark', '➕'),
      fx: s => s.m.arena.board({ big: 'TEST', line: 'PICTURE OK' }),
    },
    {
      n: 'Roll the opener',
      icon: '🎬',
      at: [6, 4],
      label: 'Test the opening video',
      game: time('Hit the cue', 'Roll'),
      fx: s => s.m.arena.board({ big: 'WELCOME', line: 'DOORS OPEN SOON' }),
    },
  ],
  broadcaster: [
    {
      n: 'Place the cameras',
      icon: '🎥',
      put: 'tripod',
      from: [-3, 6],
      to: [
        [-13.5, 9],
        [0, 9.1],
        [13.5, 9],
        [16.2, -5.8],
      ],
    },
    { n: 'Focus', icon: '🔍', at: [0, 8.4], label: 'Find focus on the logo', game: aim('Hold the logo in the middle', '🏀') },
    { n: 'Mic check', icon: '🎙️', at: [5, 8.9], label: 'Check the levels', game: fill('Speak up to the line, never over', 'Hold and talk') },
  ],
  photographer: [
    {
      n: 'Remote cameras',
      icon: '📷',
      put: 'still',
      from: [9, 5],
      to: [
        [15.6, 1.6],
        [15.6, -1.6],
        [-15.6, 1.6],
      ],
    },
    { n: 'Frame the rim', icon: '🔍', at: [11, 0], label: 'Set the angle', game: aim('Rim in the corner of the frame', '🏀') },
    {
      n: 'Fire the strobes',
      icon: '⚡',
      at: [0, 5],
      label: 'Test the flash',
      game: time('Flash on the beep', 'Fire'),
      fx: s => (s.m.arena.snapT = 0.6),
    },
  ],
  replay: [
    {
      n: 'Extra angles',
      icon: '🎥',
      put: 'tripod',
      from: [0, 5],
      to: [
        [-15.8, 5.6],
        [15.8, 5.6],
        [0, 9.1],
      ],
    },
    { n: 'Sync the clocks', icon: '⏱️', at: [-2, 9], label: 'Sync every camera', game: time('Every camera on the same frame', 'Sync', { n: 3 }) },
    { n: 'Test clip', icon: '🎞️', at: [5, 8.9], label: 'Cut a test clip', game: seq('In, out, slow, save', ['In', 'Out', 'Slow', 'Save']) },
  ],
  dj: [
    {
      n: 'Speakers',
      icon: '🔊',
      put: 'speaker',
      from: [0, 5],
      to: [
        [-14.5, 9.2],
        [14.5, 9.2],
      ],
    },
    { n: 'Sound levels', icon: '🎚️', at: [3, 8.9], label: 'Set the levels', game: fill('Up to the line. No feedback', 'Hold to raise', { n: 3 }) },
    { n: 'Bass test', icon: '🎛️', at: [0, 0], label: 'Walk the room and test it', game: time('Drop it on the mark', 'Drop'), fx: s => s.au.boom?.() },
  ],
  clock: [
    { n: 'Set the table', icon: '💻', put: 'laptop', from: [-6, 7], to: line(3, -2.4, 2.4, 9), y: 0.75 },
    {
      n: 'Wire the clocks',
      icon: '🔌',
      at: [12.6, 3],
      label: 'Plug in the shot clock',
      game: seq('Cable by cable', ['Power', 'Data', 'Horn', 'Light']),
    },
    { n: 'Zero it', icon: '⏱️', at: [0, 8.9], label: 'Stop it on zero', game: time('Stop it dead on zero', 'Stop'), fx: s => s.au.horn() },
  ],
  stats: [
    { n: 'Laptops', icon: '💻', put: 'laptop', from: [6, 7], to: line(3, -2.4, 2.4, 9), y: 0.75 },
    {
      n: 'Roster sheets',
      icon: '📋',
      at: [4, 8.9],
      label: 'Sort the line-up cards',
      game: sort(
        'Whose card is it?',
        ['Guards', 'Forwards', 'Centers'],
        [
          ['PG card', 0],
          ['SG card', 0],
          ['SF card', 1],
          ['PF card', 1],
          ['C card', 2],
        ],
      ),
    },
    { n: 'Test entry', icon: '⌨️', at: [-3, 8.9], label: 'Log a test play', game: seq('Enter one play', ['Player', 'Shot', 'Made', 'Save']) },
  ],
  assistant: [
    {
      n: 'Ball racks',
      icon: '🏀',
      put: 'ballrack',
      from: [0, 3],
      to: [
        [-9, 5],
        [9, 5],
      ],
    },
    { n: 'Bench towels', icon: '🧣', put: 'towel', from: [-7, -5.6], to: line(6, -10.4, -4.6, -8.5), y: 0.5 },
    { n: 'Mix the drinks', icon: '🧃', at: [-12.4, -6.8], label: 'Fill the cooler', game: fill('Fill to the line', 'Hold to pour', { n: 3 }) },
  ],
  cheer: [
    {
      n: 'Practice mats',
      icon: '🟦',
      put: 'mat',
      from: [0, 7],
      to: [
        [-2, 2],
        [0, 2],
        [2, 2],
        [0, 0.6],
      ],
    },
    {
      n: 'Stretch',
      icon: '🤸',
      at: [0, 4],
      label: 'Lead the stretch',
      game: seq('Hold each one', ['Reach', 'Lunge', 'Split', 'Shake'], { poses: ['handsup', 'toetouch', 'toetouch', 'dance1'] }),
    },
    { n: 'Counts', icon: '👏', at: [0, -3], label: 'Walk through the counts', game: time('Clap on the eight', 'Clap', { n: 3, pose: 'clap' }) },
  ],
  band: [
    { n: 'Drums and cases', icon: '🥁', put: 'drum', from: [0, 5], to: line(5, -4, 4, 9.2) },
    { n: 'Tune up', icon: '🎺', at: [5, 8.2], label: 'Give them the note', game: aim('Hold the note in the middle', '🎵') },
    { n: 'Count it in', icon: '🎼', at: [0, 7.4], label: 'Count the band in', game: time('One, two, ready, go', 'Beat', { n: 3 }) },
  ],
  mascot: [
    { n: 'Brush the suit', icon: '🪮', at: [-6, 8.8], label: 'Fluff the fur', game: mash('Brush it out', 'Left', 'Right', { pose: 'hips' }) },
    { n: 'Giveaways', icon: '🎁', put: 'sticks', from: [0, 6], to: line(5, 7, 10.6, 9.9), y: 0.5 },
    {
      n: 'Practice the entrance',
      icon: '💫',
      at: [0, 0],
      label: 'Run through it',
      game: seq('No crowd, no pressure', ['Run', 'Spin', 'Slide', 'Pose'], { poses: ['wave', 'spin', 'dance1', 'flex'] }),
    },
  ],
  singer: [
    { n: 'Mic stand', icon: '🎤', put: 'micstand', from: [6, 7], to: [[0, 0]] },
    { n: 'Sound check', icon: '🔊', at: [0, 1.2], label: 'Sing to the back row', game: fill('Fill the room, do not shout', 'Hold and sing') },
    { n: 'Find the note', icon: '🎵', at: [0, 3.4], label: 'Warm up', game: aim('Slide onto the note and stay', '🎵') },
  ],
  concessions: [
    {
      n: 'Roll up the shutter',
      icon: '🪟',
      at: ['hall', 18.2, HALLX, -2],
      roll: ['hall', 16.95, HALLX, -2],
      wide: 9.6,
      fx: s => (s.sh.to = 1),
      label: 'Lift the shutter',
      game: mash('Heave!', 'Left arm', 'Right arm', { pose: 'lift' }),
    },
    { n: 'Stock crates', icon: '📦', put: 'crate', from: ['hall', 21.4, HALLX, 0], to: ring(4, 18.2, HALLX, 1.3) },
    {
      n: 'Ice and soda',
      icon: '🧊',
      at: ['hall', 17.6, HALLX, -1.4],
      label: 'Fill the machine',
      game: fill('Fill each bin to the line', 'Hold to pour', { n: 3 }),
    },
  ],
  vendor: [
    { n: 'Load the cart', icon: '📦', put: 'crate', from: ['hall', 21.4, 1.2, 0], to: ring(3, 18.4, 1.2, 1.3) },
    {
      n: 'Sort the tray',
      icon: '🍿',
      at: ['hall', 18.6, 1.2, 4],
      label: 'Sort the snacks',
      game: sort(
        'Hot side, cold side, or dry?',
        ['Hot', 'Cold', 'Dry'],
        [
          ['Hot dogs', 0],
          ['Pretzels', 0],
          ['Sodas', 1],
          ['Ice cream', 1],
          ['Peanuts', 2],
          ['Popcorn bags', 2],
        ],
      ),
    },
    {
      n: 'Practice the call',
      icon: '📣',
      at: ['hall', 18.6, 1.2, -4],
      label: 'Warm up your voice',
      game: time('Popcorn! On the beat', 'Shout', { pose: 'yell' }),
    },
  ],
  store: [
    { n: 'Roll-out racks', icon: '👕', put: 'rack', from: ['hall', 20.6, FRONTS[1], 0], to: ring(3, 18, FRONTS[1], 2.4) },
    {
      n: 'Price tags',
      icon: '🏷️',
      at: ['hall', 17, FRONTS[1], 4.4],
      label: 'Tag the new stock',
      game: sort(
        'Which tag?',
        ['$15', '$35', '$90'],
        [
          ['Foam finger', 0],
          ['Keychain', 0],
          ['Team cap', 1],
          ['T-shirt', 1],
          ['Jersey', 2],
          ['Warm-up jacket', 2],
        ],
      ),
    },
    {
      n: 'Open the shutter',
      icon: '🪟',
      at: ['hall', 16.4, FRONTS[1], 0],
      roll: ['hall', 14.7, FRONTS[1], 0.6],
      fx: s => (s.sh.to = 1),
      label: 'Lift the shutter',
      game: mash('Heave!', 'Left arm', 'Right arm', { pose: 'lift' }),
    },
  ],
  tickets: [
    { n: 'Rope the line', icon: '🚧', put: 'post', from: ['hall', 18, GATE.i, 0], to: ring(5, 21, GATE.i, 1.3) },
    {
      n: 'Count the drawer',
      icon: '💵',
      at: ['hall', 20, GATE.i, 4.4],
      label: 'Sort the cash',
      game: sort(
        'Which slot?',
        ['$5', '$10', '$20'],
        [
          ['Five dollars', 0],
          ['Two and three', 0],
          ['Ten dollars', 1],
          ['Two fives', 1],
          ['Twenty dollars', 2],
          ['Two tens', 2],
        ],
      ),
    },
    { n: 'Scanner test', icon: '📟', at: ['hall', 20, GATE.i, -4.4], label: 'Scan a test ticket', game: time('Line up the beam', 'Scan') },
  ],
};
export const SETUP = Object.keys(JOBS);

export class SetUp extends World {
  setup() {
    this.empty = 1;
    this.app.poseIdle();
    this.L = JOBS[this.role];
    this.title = 'Before the doors open';
    this.goal = 'The building is empty. Get your side of it ready before the fans come in.';
    this.i = -1;
    this.total = this.L.length;
    this.slow1 = 0;
    this.keep = [];
    this.house = { v: 0.25, to: 0.25 };
    const A = this.m.arena,
      hall = this.L[0].at?.[0] === 'hall' || this.L[0].from?.[0] === 'hall',
      first = this.spotAt1(this.L[0].from || this.L[0].at || [0, 6]);
    A.setFill(0);
    this.m.noBench = true;
    this.y0 = A.hoops.map(q => q.group.position.y);
    if (this.role === 'operations') A.hoops.forEach(q => (q.group.position.y = -1.6));
    this.hy = A.hoops.map(() => 0);
    this.out(castOf(this.app, this.role).a, hall ? place('hall', 20.4, first.i ?? HALLX, 3) : { lv: 'bowl', x: 3, z: 8.9 });
    A.board({ big: 'DOORS CLOSED', line: 'SET-UP CREW ONLY' });
    this.next1();
  }
  // No clock to beat: it is over when the building is ready. Dawdling only costs the speed bonus.
  get dur() {
    return 0;
  }
  spotAt1(q) {
    if (q[0] === 'hall') return { ...place(...q), i: q[2] };
    return { lv: 'bowl', x: q[0], z: q[1], y: 0 };
  }
  lamp(v) {
    this.house.to = Math.max(this.house.to, v);
    this.au.boom?.();
  }
  // A roller door across the counter that you can see going up.
  shutter(at, w = 3.6) {
    const p = this.spotAt1(at),
      g = new T.Group();
    for (let i = 0; i < 9; i++) add(g, rbox(w, 0.26, 0.05, 0.015), M(i % 2 ? 0xaeb6c1 : 0x98a1ad, 0.35, 0.7), 0, 0.15 + i * 0.27, 0);
    g.position.set(p.x, p.y || 0, p.z);
    g.lookAt(0, p.y || 0, 0);
    this.m.group.add(g);
    this.keep.push(g);
    this.sh = { g, y: p.y || 0, to: 0, v: 0 };
  }
  rise(i) {
    this.hy[i] = 1;
  }
  banner() {
    const s = sign(['WELCOME TO GAME NIGHT'], 5.4, 0.7, '#' + this.m.arena.color.toString(16).padStart(6, '0'), '#ffffff');
    s.position.set(0, 1.5, 10.1);
    s.rotation.y = Math.PI;
    this.m.group.add(s);
    this.keep.push(s);
  }
  next1() {
    const J = (this.J = this.L[++this.i]);
    this.t1 = this.t || 0;
    if (!J) return this.open1();
    this.carried = 0;
    this.spots1 = [];
    const col = this.m.arena.color;
    if (J.sweep) {
      this.carryTool();
      this.dust = [...Array(J.sweep)].map((_, i) => {
        const o = new T.Mesh(new T.CircleGeometry(0.75, 32).rotateX(-Math.PI / 2), M(0x6b5b45, 1, 0, { transparent: true, opacity: 0.5 }));
        const x = -12 + (24 * i) / (J.sweep - 1),
          z = i % 2 ? J.z[1] - 1.4 * (i % 3) : J.z[0] + 1.4 * (i % 3);
        o.position.set(x, 0.012, z);
        o.scale.set(1.5, 1, 0.8);
        this.m.group.add(o);
        return { o, x, z };
      });
    } else if (J.put) {
      const f = this.spotAt1(J.from);
      this.stack1 = new T.Group();
      for (let i = 0; i < Math.min(4, J.to.length); i++) {
        const o = THING[J.put](col, i);
        o.position.set((i - 1) * 0.12, i * (J.y ? 0.08 : 0), i * 0.14);
        this.stack1.add(o);
      }
      this.stack1.position.set(f.x, f.y || 0, f.z);
      this.m.group.add(this.stack1);
      this.sFrom = this.spot({
        lv: f.lv,
        x: f.x,
        z: f.z,
        gy: f.y,
        r: 1.5,
        y: 1.6,
        label: () => (this.load1 || !this.left1.length ? null : `Pick up: ${J.n.toLowerCase()}`),
        tap: () => {
          this.load1 = 1;
          this.carry(THING[J.put](col, this.carried));
          this.act('lift', 0.35);
          this.au.click();
        },
      });
      this.left1 = J.to.map((q, i) => {
        const p = this.spotAt1(q),
          s = this.spot({
            lv: p.lv,
            x: p.x,
            z: p.z,
            gy: p.y,
            r: 1.15,
            y: 1.4,
            first: 0.3,
            label: () => (this.load1 ? 'Set it down here' : null),
            tap: () => this.setDown(e, i),
          }),
          m = new T.Mesh(
            new T.RingGeometry(0.3, 0.38, 36).rotateX(-Math.PI / 2),
            new T.MeshBasicMaterial({ color: 0x7ff0b0, transparent: true, opacity: 0.8 }),
          );
        m.position.set(p.x, (p.y || 0) + 0.03, p.z);
        this.m.group.add(m);
        const e = { p, s, m };
        return e;
      });
      this.spots1 = [this.sFrom, ...this.left1.map(e => e.s)];
    } else {
      if (J.roll) this.shutter(J.roll, J.wide);
      const p = this.spotAt1(J.at);
      this.sJob = this.spot({
        lv: p.lv,
        x: p.x,
        z: p.z,
        gy: p.y,
        r: 1.5,
        y: 1.9,
        first: 0.3,
        label: () => J.label,
        tap: () => this.play(J),
      });
      this.spots1 = [this.sJob];
    }
    this.pin();
  }
  carryTool() {
    const c = castOf(this.app, 'custodian');
    const o = c.prop;
    c.a.dispose();
    this.carry(o);
  }
  setDown(e, i) {
    const J = this.J,
      o = THING[J.put](this.m.arena.color, i);
    o.position.set(e.p.x, (e.p.y || 0) + (J.y || 0), e.p.z);
    if (e.p.lv === 'hall') o.lookAt(0, o.position.y, 0);
    this.m.group.add(o);
    this.keep.push(o);
    e.m.removeFromParent();
    this.unspot(e.s);
    this.left1 = this.left1.filter(q => q !== e);
    this.carry(null);
    this.load1 = 0;
    this.carried++;
    this.act('crouchwork', 0.35);
    this.au.drop?.();
    this.input1('drop');
    this.pts += 2;
    if (!this.left1.length) {
      this.stack1.removeFromParent();
      return this.did();
    }
    // Light things: the next one is already in your other hand.
    if (J.y && this.carried % 3) {
      this.load1 = 1;
      this.carry(THING[J.put](this.m.arena.color, i));
    }
    this.pin();
  }
  input1(k) {
    this.app.input.feel(k);
  }
  play(J) {
    this.ask({ ...J.game }, ok => {
      if (this.J !== J) return;
      if (!ok) {
        this.miss('Not quite. Have another go');
        return;
      }
      J.fx?.(this);
      this.did();
    });
  }
  did() {
    const J = this.J,
      quick = clamp(1 - (this.t - this.t1) / 40);
    this.spots1.forEach(s => this.unspot(s));
    this.hit(`${J.n}: ready`, 12 + Math.round(quick * 8));
    this.lamp(0.25 + (0.65 * (this.i + 1)) / this.total);
    if (J.sweep) this.carry(null);
    this.J = null;
    this.ui.pinSet([]);
    this.after(0.5, () => this.next1());
  }
  pin() {
    const J = this.J,
      s = this.want(),
      tg = this.tag(h('span', {}, `${J.icon} ${J.n}`));
    if (!s) return this.ui.pinSet([]);
    this.ui.pinSet([{ pos: () => V.set(this.want()?.x ?? 0, (this.want()?.gy || 0) + 2.3, this.want()?.z ?? 0), node: tg.node }]);
  }
  want() {
    const J = this.J;
    if (!J) return null;
    if (this.v) return this.toward('hall');
    const near = L => [...L].sort((a, b) => Math.hypot(a.x - this.x, a.z - this.z) - Math.hypot(b.x - this.x, b.z - this.z))[0];
    if (J.sweep) {
      const d = near(this.dust || []);
      return d && { lv: 'bowl', x: d.x, z: d.z, y: 0.6, gy: 0, r: 0.4 };
    }
    if (J.put) return this.load1 ? near(this.left1.map(e => e.s)) : this.sFrom;
    return this.sJob;
  }
  // The doors: lights up, music, and the first people through them.
  open1() {
    this.doors1 = this.t;
    this.frozen = 1;
    this.house.to = 1;
    this.ui.big('DOORS OPEN', 'Here they come', 2600);
    this.au.horn();
    this.m.arena.board({ big: 'WELCOME', line: 'DOORS ARE OPEN' });
    this.act('wave', 3);
    this.app.input.feel('perfect');
    this.after(5, () => (this.fin = true));
  }
  tick(dt) {
    const J = this.J,
      H = this.house,
      A = this.m.arena;
    H.v += (H.to - H.v) * Math.min(1, dt * 1.4);
    this.app.stage.house?.(H.v);
    A.hoops.forEach((q, i) => {
      if (this.role === 'operations' && this.hy[i]) q.group.position.y += (this.y0[i] - q.group.position.y) * Math.min(1, dt * 1.6);
    });
    if (this.doors1 != null) {
      const u = clamp((this.t - this.doors1) / 4.5);
      if (Math.floor(u * 12) !== this.uo) {
        this.uo = Math.floor(u * 12);
        A.setFill(u * 0.3);
        A.cheer(0.35, 0.6);
      }
      return this.task('Doors are open', 'Have a good night');
    }
    if (this.sh) {
      const u = this.sh;
      // It creeps up with every heave, and stays up at the end.
      const to = u.to || (J?.roll && this.sub?.m ? this.sub.m.p * 0.85 : 0);
      u.v += (to - u.v) * Math.min(1, dt * 6);
      u.g.scale.y = Math.max(0.04, 1 - u.v);
      u.g.position.y = u.y + 2.45 * u.v;
    }
    if (!J) return;
    if (J.sweep)
      for (const d of [...this.dust])
        if (Math.hypot(d.x - this.x, d.z - this.z) < 1.15) {
          this.dust.splice(this.dust.indexOf(d), 1);
          d.o.removeFromParent();
          this.pts += 1;
          this.au.tone(480 + (J.sweep - this.dust.length) * 40, 0.05, { v: 0.08 });
          this.input1('tick');
          if (!this.dust.length) return this.did();
          this.pin();
        }
    if (this.load1 !== this.was1) {
      this.was1 = this.load1;
      this.pin();
    }
    this.task(
      J.sweep
        ? 'Push the broom over every dusty patch'
        : J.put
          ? this.load1
            ? 'Set it down in a green ring'
            : 'Get the next one from the stack'
          : J.label,
      `${this.i + 1} of ${this.total}${J.put ? `, ${this.left1.length} to place` : J.sweep ? `, ${this.dust.length} left` : ''}`,
    );
  }
  status() {
    return `${Math.min(this.i, this.total)} of ${this.total} ready`;
  }
  home() {}
  close() {
    [...this.keep, this.stack1, ...(this.left1 || []).map(e => e.m), ...(this.dust || []).map(d => d.o)].forEach(o => o?.removeFromParent());
    this.m.arena.hoops.forEach((q, i) => (q.group.position.y = this.y0[i]));
    this.app.stage.house?.(1);
    this.m.noBench = false;
    this.app.poseClear();
  }
  result() {
    const done = Math.min(this.i, this.total) / this.total,
      pace = clamp(1.35 - this.t / (this.total * 55), 0.4, 1);
    return {
      grade: clamp(Math.round(done * (62 + 38 * pace) - this.bad * 4), 0, 100),
      lines: [
        ['Ready before doors', `${Math.min(this.i, this.total)} of ${this.total}`],
        ['Set-up time', `${Math.floor(this.t / 60)}:${String(Math.floor(this.t % 60)).padStart(2, '0')}`],
        ['Second tries', this.bad],
      ],
    };
  }
}
