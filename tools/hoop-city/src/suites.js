// The third level, private: a carpeted hall with the suites on one side and the press box at
// the end. The press box also hangs in the bowl itself, so the people who work there look down
// on the real game.
import * as T from 'three';
import { Venue, FOOD, M, rbox, add, cyl, sign, glow, room } from './venues.js';
import { shade } from './human.js';
import { mill, few } from './crowd.js';
import { flat, sit, stand, put } from './places.js';
import { STARS, star } from './stars.js';

const PI = Math.PI;
// Where the press box hangs: over the upper deck, in the middle of the near side.
export const BOX3 = { y: 16.6, z: 27.6 };

// The furniture of the press box, around the place where you stand (z 0, facing -z).
export function gallery(color) {
  const g = new T.Group(),
    dark = M(0x1a1f28, 0.6),
    steel = M(0x8b94a1, 0.3, 0.8);
  add(g, rbox(12.6, 0.35, 4.3, 0.03), M(0x2a303a, 0.9), 0, -0.18, 0.55);
  add(g, rbox(12.6, 0.9, 0.12, 0.02), M(color, 0.6), 0, -0.45, -1.62);
  // One long desk, monitors along it, a rail in front.
  add(g, rbox(11.8, 0.06, 0.72, 0.02), M(0x5b3a22, 0.4), 0, 0.8, -1.05);
  add(g, rbox(11.8, 0.76, 0.05, 0.01), dark, 0, 0.4, -1.36);
  for (const x of [-6.2, 6.2]) {
    add(g, rbox(0.06, 1.05, 4.2, 0.02), M(0x9fc4dc, 0.1, 0.1, { transparent: true, opacity: 0.3 }), x, 0.52, 0.55);
    for (const z of [-1.5, 2.6]) add(g, cyl(0.045, 0.045, 5.6, 12), steel, x, 2.8, z);
  }
  // Back wall: the door, a rack of blinking gear, tonight's run sheet.
  add(g, rbox(12.6, 2.7, 0.1, 0.02), M(0x343c49, 0.9), 0, 1.35, 2.72);
  add(g, rbox(1.3, 2.2, 0.06, 0.02), glow(0xffe3ae, 1), 4.6, 1.1, 2.66);
  for (let i = 0; i < 3; i++) {
    add(g, rbox(0.7, 1.9, 0.5, 0.03), dark, -5 + i * 0.8, 0.95, 2.4);
    for (let q = 0; q < 6; q++)
      add(g, rbox(0.5, 0.03, 0.01, 0.004), glow([0x5ad27a, 0xffb13d, 0x5ab0e0][(i + q) % 3], 1.6), -5 + i * 0.8, 0.35 + q * 0.27, 2.14);
  }
  const s = sign(['SUITE LEVEL'], 1.8, 0.32, '#1d7a45');
  s.position.set(4.6, 2.42, 2.62);
  s.rotation.y = PI;
  g.add(s);
  const r = sign(['TONIGHT', 'WHEELS UP AT TIP-OFF'], 1.9, 0.9, '#f1efe8', '#20252d');
  r.position.set(0.6, 1.6, 2.62);
  r.rotation.y = PI;
  g.add(r);
  const f = sign(['PRESS BOX'], 3.4, 0.6, '#11151c', '#ffd34d');
  f.position.set(0, -0.45, -1.7);
  f.rotation.y = PI;
  g.add(f);
  return g;
}
const monitor = (g, app, x, y, z, w, yaw = 0, tilt = 0) => {
  const t = app.tvSet(w);
  t.position.set(x, y, z);
  t.rotation.set(tilt, yaw, 0);
  g.add(t);
};
// The same room for a visitor, with the glass showing the game.
export class PressBox extends Venue {
  constructor(club, color, app) {
    super(club);
    const g = this.group;
    room(g, 13, 8, 3.8, M(0x2a303a, 0.95), M(0x272d37, 0.95), -0.6);
    const q = gallery(color);
    // The room has its own floor, back wall and doors.
    q.children
      .filter(o => o.position.y < 0 || o.position.z > 2.6 || o.position.y > 2.5 || Math.abs(o.position.x) > 6)
      .forEach(o => (o.visible = false));
    g.add(q);
    const t = app.tvSet(9);
    t.scale.y = 0.6;
    t.position.set(0, 2.15, -4.4);
    g.add(t);
    for (const x of [-4.6, -1.55, 1.55, 4.6]) add(g, rbox(0.08, 3.2, 0.1, 0.02), M(0x14181f, 0.4, 0.6), x, 2.1, -4.32);
    for (let i = 0; i < 5; i++) monitor(g, app, -4.6 + i * 2.3, 1.12, -1.12, 0.72, 0, -0.18);
    for (const [i, [x, act]] of [
      [-4.9, 'talk'],
      [-4, 'point'],
      [-1.2, 'desk'],
      [1.1, 'phone'],
      [3.2, 'desk'],
    ].entries())
      sit(this, 130 + i, x, -0.35, PI, act, i < 2 ? { headset: true, top: 0x1c2740 } : {});
    stand(this, 7, 5.2, 0.3, PI + 0.5, 'phone', { top: 0x20303c, headset: true });
  }
}
export const PRESSBOX_BLOCKS = [[0, -1.05, 11.8, 0.75], [-4.2, 2.4, 2.4, 0.6], ...[-4.9, -4, -1.2, 1.1, 3.2].map(x => [x, -0.35, 0.5, 0.5])];

// ---- the hall of the suite level ------------------------------------------------------
export const CLUB_DOORS = [
  [-5, 'suite', 'SUITE 301', 0x8a6a1f],
  [0, 'owner', 'OWNER’S SUITE', 0x5b3a22],
  [5, 'pressbox', 'PRESS BOX', 0x5b3a78],
];
export class Club extends Venue {
  constructor(club, color, app) {
    super(club);
    const g = this.group,
      wood = M(0x5b3a22, 0.4),
      brass = M(0xd8a640, 0.25, 0.9);
    room(g, 16, 10, 3.8, M(0x2c2438, 0.98), M(0x39323f, 0.9), -0.6);
    flat(g, 14.4, 1.7, M(shade(color, 0.7), 0.95), 0, -1.6);
    add(g, rbox(16, 0.9, 0.06, 0.02), wood, 0, 0.45, -5.55);
    add(g, rbox(16, 0.05, 0.08, 0.02), brass, 0, 0.92, -5.53);
    for (const [x, to, name, c] of CLUB_DOORS) {
      for (const s of [-0.48, 0.48]) {
        add(g, rbox(0.94, 2.35, 0.07, 0.02), to === 'pressbox' ? M(0x3b4656, 0.5) : wood, x + s, 1.18, -5.5);
        add(g, cyl(0.02, 0.02, 0.5, 10), brass, x + s * 0.3, 1.1, -5.43);
      }
      add(g, rbox(2.15, 0.1, 0.12, 0.02), brass, x, 2.42, -5.5);
      const q = sign([name], 2.3, 0.42, '#' + c.toString(16).padStart(6, '0'));
      q.position.set(x, 2.76, -5.44);
      g.add(q);
      if (to === 'pressbox') {
        const z = sign(['CREDENTIALS ONLY'], 1.7, 0.24, '#8d2a22');
        z.position.set(x, 2, -5.44);
        g.add(z);
      }
    }
    for (const x of [-2.5, 2.5]) monitor(g, app, x, 1.95, -5.5, 1.9);
    // The host stand, two couches with a table between, a few pieces from the trophy room.
    add(g, rbox(1.5, 1.08, 0.6, 0.04), wood, 0, 0.54, 0.7);
    add(g, rbox(1.65, 0.05, 0.75, 0.02), M(0xe9e6df, 0.25), 0, 1.1, 0.7);
    stand(this, 12, 0, 0, 0, 'desk', { top: 0x17191e, bottom: 0x17191e });
    for (const s of [-1, 1]) {
      add(g, rbox(0.95, 0.42, 2.4, 0.1), M(color, 0.8), s * 7, 0.21, -1.6);
      add(g, rbox(0.3, 0.85, 2.4, 0.1), M(shade(color, 0.85), 0.8), s * 7.45, 0.5, -1.6);
      add(g, cyl(0.32, 0.26, 0.5, 24), M(0xd9dde2, 0.6), s * 7.2, 0.25, 1.6);
      add(g, new T.IcosahedronGeometry(0.5, 2), M(0x3f7a45, 0.8), s * 7.2, 0.95, 1.6);
      add(g, cyl(0.25, 0.25, 0.04, 28), glow(0xffe0b0, 1.8), s * 4, 3.7, -2);
    }
    sit(this, 141, -6.85, -2.1, PI / 2, 'drink');
    sit(this, 142, 6.85, -1.2, -PI / 2, 'phone');
    // The one who checks credentials.
    stand(this, 9, 6.7, -4.6, -0.5, 'fold', { top: 0x14181f, bottom: 0x14181f, cap: 0x14181f });
    mill(this, few(app, 4), { box: [-6, -4, 6, 2.6], blocks: CLUB_BLOCKS, seed: 420, acts: ['drink', 'talk', 'phone', 'hips'] });
  }
}
export const CLUB_BLOCKS = [
  [0, 0.7, 1.6, 0.7],
  [0, 0, 0.4, 0.4],
  [-7.1, -1.6, 1.2, 2.5],
  [7.1, -1.6, 1.2, 2.5],
  [-7.2, 1.6, 0.7, 0.7],
  [7.2, 1.6, 0.7, 0.7],
  [6.7, -4.6, 0.4, 0.4],
];

// ---- a private suite ------------------------------------------------------------------
export class Suite extends Venue {
  // k: 0 is Suite 301, 1 is the owner's.
  constructor(club, color, app, k = 0) {
    super(club);
    const g = this.group;
    room(g, 13, 10, 3.6, M(k ? 0x2b3048 : 0x3a3430, 0.95), M(k ? 0x3b2f2a : 0x2b2f38, 0.9), -1);
    // The glass over the court: the game, wall to wall.
    const t = app.tvSet(6.6);
    t.scale.y = 0.62;
    t.position.set(0, 1.95, -5.9);
    g.add(t);
    for (const x of [-3.42, -1.14, 1.14, 3.42]) add(g, rbox(0.07, 2.6, 0.1, 0.02), M(0x14181f, 0.4, 0.6), x, 1.95, -5.84);
    add(g, rbox(7.2, 0.12, 0.5, 0.03), M(0x8a6238, 0.4), 0, 0.98, -5.6);
    add(g, rbox(13, 0.3, 0.05, 0.02), M(color, 0.6), 0, 3.4, -5.95);
    for (let i = 0; i < 5; i++) {
      const x = -2.8 + i * 1.4;
      add(g, rbox(0.8, 0.22, 0.7, 0.07), M(0x4a2f1f, 0.5), x, 0.38, -4);
      add(g, rbox(0.8, 0.7, 0.18, 0.07), M(0x4a2f1f, 0.5), x, 0.7, -3.66);
      for (const s of [-0.4, 0.4]) add(g, rbox(0.1, 0.3, 0.7, 0.04), M(0x3a2417, 0.5), x + s, 0.55, -4);
    }
    // Buffet along the left wall, couch and low table on the right.
    add(g, rbox(0.9, 0.95, 4.4, 0.03), M(0x23262c, 0.4), -5.7, 0.47, -1.4);
    add(g, rbox(1, 0.05, 4.5, 0.02), M(0xe9e6df, 0.25), -5.7, 0.97, -1.4);
    ['nachos', 'burger', 'pretzel', 'hotdog', 'fries', 'popcorn', 'soda'].forEach((k, i) => {
      put(g, FOOD[k](1), -5.6 + (i % 2) * 0.24, 1, -3.1 + i * 0.58, 1.5);
    });
    add(g, rbox(0.95, 0.42, 3, 0.1), M(color, 0.8), 5.3, 0.21, -1);
    add(g, rbox(0.3, 0.85, 3, 0.1), M(shade(color, 0.85), 0.8), 5.75, 0.5, -1);
    add(g, rbox(0.8, 0.07, 1.5, 0.03), M(0x8a6238, 0.4), 4, 0.42, -1);
    for (const x of [-3, 0, 3]) add(g, cyl(0.25, 0.25, 0.04, 28), glow(0xffe0b0, 1.8), x, 3.5, -1.5);
    sit(this, 81 + k * 10, -2.8, -4.05, PI, 'drink');
    sit(this, 82 + k * 10, -1.4, -4.05, PI, 'clap');
    sit(this, 83 + k * 10, 2.8, -4.05, PI, 'phone');
    this.vip = this.actor(star(k ? 5 : 4));
    this.vip.at(3.2, 0.9, -0.9).play('talk');
    this.vip.name = STARS[k ? 5 : 4][0];
    stand(this, 9, -4.4, 0.6, 1.3, 'serve', { top: 0x17191e, bottom: 0x17191e });
    mill(this, few(app, 2), { box: [-4.5, -2.8, 3.2, 2.2], blocks: SUITE_BLOCKS, seed: 330 + k * 9, acts: ['drink', 'talk', 'clap', 'phone'] });
  }
}
export const SUITE_BLOCKS = [
  [-5.7, -1.4, 1, 4.5],
  [5.5, -1, 1.3, 3],
  [4, -1, 0.8, 1.5],
  [0, -4, 6.6, 0.9],
  [3.2, 0.9, 0.4, 0.4],
];
