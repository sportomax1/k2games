// Rooms for a night out, and the ones nobody sees: the restaurant and its bar, the private
// suites, the rooftop patio, the loading dock and the elevator car.
import * as T from 'three';
import { Venue, FOOD, M, rbox, add, cyl, sign, glow, room, tiles } from './venues.js';
import { Actor, npcSpec } from './people.js';
import { css } from './arena.js';
import { shade } from './human.js';
import { label, panel } from './station.js';
import { mill, few, queue } from './crowd.js';
import { PEGS } from './fun.js';
import { STARS, star } from './stars.js';

const PI = Math.PI;
const flat = (g, w, d, m, x, z, y = 0.012) => {
  const q = add(g, new T.PlaneGeometry(w, d), m, x, y, z, -PI / 2);
  q.castShadow = false;
  return q;
};
const sit = (v, seed, x, z, yaw, act = 'sit', over = {}) => {
  const a = v.actor(new Actor({ ...npcSpec(seed), cache: 'sit' + seed, ...over }));
  a.at(x, z, yaw);
  a.a.seated = true;
  a.a.seat = 0.5;
  a.play(act);
  return a;
};
const stand = (v, seed, x, z, yaw, act, over = {}) => {
  const a = v.actor(new Actor({ ...npcSpec(seed), cache: 'std' + seed, outfit: 'casual', ...over }));
  a.at(x, z, yaw).play(act);
  return a;
};
const chair = (g, x, z, yaw, c = 0x2a2f38) => {
  const q = new T.Group();
  add(q, rbox(0.46, 0.06, 0.44, 0.02), M(c, 0.7), 0, 0.46, 0);
  add(q, rbox(0.46, 0.5, 0.05, 0.02), M(c, 0.7), 0, 0.76, -0.22);
  for (const a of [-0.19, 0.19]) for (const b of [-0.18, 0.18]) add(q, cyl(0.016, 0.016, 0.45, 8), M(0xc9ced6, 0.3, 0.8), a, 0.22, b);
  q.position.set(x, 0, z);
  q.rotation.y = yaw;
  g.add(q);
};
const table = (g, x, z, r = 0.55, top = 0xf2f0ea) => {
  add(g, cyl(r, r, 0.05, 36), M(top, 0.35), x, 0.76, z);
  add(g, cyl(0.04, 0.05, 0.74, 14), M(0x20252d, 0.4, 0.6), x, 0.38, z);
  add(g, cyl(0.28, 0.3, 0.03, 24), M(0x20252d, 0.4, 0.6), x, 0.02, z);
};
const put = (g, o, x, y, z, s = 1.2) => {
  o.position.set(x, y, z);
  o.scale.setScalar(s);
  g.add(o);
};

// ---- restaurant and bar --------------------------------------------------------------
export const STOOLS = [-5.6, -4.1, -2.6, -1.1, 0.4];
export const TABLES = [
  [4.4, -4.6],
  [4.4, -1.5],
  [-5, 0.4],
  [-1.8, 0.4],
];
export const TAPS = [-5, -3.1, -1.2, 0.7];
export class Restaurant extends Venue {
  // work: the bartender is you, so nobody else stands in the middle of the bar.
  constructor(club, color, app, work) {
    super(club);
    const g = this.group,
      wood = M(0x5b3a22, 0.45),
      steel = M(0xc4cad2, 0.25, 0.9);
    const fl = new T.MeshStandardMaterial({ map: tiles('#4a3524', '#523b28', 10), roughness: 0.6 });
    fl.map.repeat.set(4, 3);
    room(g, 16, 13, 4, fl, M(0x33272a, 0.9), -1.6);
    add(g, rbox(16, 0.4, 0.06, 0.02), M(color, 0.6), 0, 3.7, -8.05);
    // The bar: counter, a row of taps, bottles on lit shelves.
    add(g, rbox(8, 1.02, 0.55, 0.03), wood, -2.5, 0.51, -5);
    add(g, rbox(8.3, 0.07, 0.8, 0.03), M(0x1b1412, 0.2, 0.1), -2.5, 1.06, -5);
    add(g, rbox(8, 0.04, 0.03, 0.01), glow(color, 1.6), -2.5, 0.14, -4.71);
    add(g, rbox(8, 0.95, 0.5, 0.03), wood, -2.5, 0.47, -7.4);
    for (let r = 0; r < 3; r++) {
      add(g, rbox(7.6, 0.04, 0.3, 0.01), M(0x8a6238, 0.5), -2.5, 1.5 + r * 0.55, -7.8);
      add(g, rbox(7.6, 0.02, 0.02, 0.005), glow(0xffd9a0, 2), -2.5, 1.47 + r * 0.55, -7.68);
      for (let i = 0; i < 26; i++) {
        const h = 0.26 + ((i * 7 + r * 3) % 5) * 0.025;
        add(
          g,
          cyl(0.018, 0.042, h, 10),
          M([0x2f7a55, 0x8a5a1c, 0xb9382c, 0x23406b, 0xd8c9a0][(i * 3 + r) % 5], 0.15, 0, { transparent: true, opacity: 0.85 }),
          -6.1 + i * 0.29,
          1.52 + r * 0.55 + h / 2,
          -7.8,
        ).castShadow = false;
      }
    }
    // Four stations on the back counter: draft, cider, soda, water.
    this.taps = TAPS.map((x, i) => {
      const c = [0xd8a640, 0xb9382c, 0x4a1c10, 0x5ab0e0][i];
      add(g, cyl(0.05, 0.06, 0.4, 20), steel, x, 1.15, -7.35);
      add(g, rbox(0.06, 0.24, 0.06, 0.02), M(c, 0.4), x, 1.45, -7.3);
      const s = sign([['DRAFT', 'CIDER', 'SODA', 'WATER'][i]], 0.7, 0.2, css(c));
      s.position.set(x, 0.72, -7.14);
      g.add(s);
      return x;
    });
    for (const x of STOOLS) {
      add(g, cyl(0.2, 0.2, 0.07, 28), M(shade(color, 0.8), 0.6), x, 0.72, -4.05);
      add(g, cyl(0.03, 0.03, 0.7, 12), steel, x, 0.36, -4.05);
      add(g, cyl(0.22, 0.24, 0.03, 24), steel, x, 0.02, -4.05);
    }
    const s = sign(['THE BASELINE'], 4.2, 0.55, '#14100f', '#ffd9a0');
    s.position.set(4.6, 3.1, -8.04);
    g.add(s);
    const tv = app.tvSet(2.3);
    tv.position.set(4.6, 2, -8);
    g.add(tv);
    const tv2 = app.tvSet(1.5);
    tv2.position.set(-7.9, 2.4, -1.6);
    tv2.rotation.y = PI / 2;
    g.add(tv2);
    TABLES.forEach(([x, z], i) => {
      table(g, x, z, 0.6);
      for (const q of [0, 1]) chair(g, x + (q ? 0.95 : -0.95), z, q ? -PI / 2 : PI / 2);
      if (i !== 1) {
        sit(this, 60 + i * 2, x - 0.95, z, PI / 2, i % 2 ? 'talk' : 'drink');
        sit(this, 61 + i * 2, x + 0.95, z, -PI / 2, i % 2 ? 'drink' : 'talk');
        put(g, FOOD[['burger', 'nachos', 'nachos', 'hotdog'][i]](), x - 0.2, 0.79, z);
        put(g, FOOD.fries(), x + 0.22, 0.79, z + 0.12);
      }
      add(g, cyl(0.03, 0.03, 0.08, 14), glow(0xffc070, 1.6), x, 0.83, z - 0.25);
    });
    // The host stand.
    add(g, rbox(0.8, 1.1, 0.45, 0.03), wood, 2.4, 0.55, 1.5);
    this.host = stand(this, 7, 2.4, 0.9, 0, 'desk', { top: 0x17191e });
    if (!work) {
      stand(this, 2, -3.8, -6.2, 0, 'serve', { top: 0x17191e });
      STOOLS.slice(0, 4).forEach((x, i) => sit(this, 70 + i, x, -4.05, PI, i % 2 ? 'talk' : 'drink'));
      for (const a of this.actors.slice(-4)) a.root.position.y = 0.24;
    }
    // Waiting to be seated.
    queue(
      this,
      few(app, 3),
      i => ({ x: 1.5 - i * 0.85, z: 2.1, yaw: PI / 2 }),
      () => ({ x: 3.2, z: -3 }),
      { seed: 480, every: 6 },
    );
    // Waiters and guests who never sit still.
    mill(this, few(app, 3), {
      box: [2, -7, 6.8, 2.6],
      blocks: REST_BLOCKS,
      seed: 310,
      over: i => (i ? {} : { top: 0x17191e, bottom: 0x17191e }),
    });
  }
}
export const REST_BLOCKS = [[-2.5, -5, 8.3, 0.8], [-2.5, -7.4, 8, 0.6], [2.4, 1.5, 0.8, 0.5], ...TABLES.map(([x, z]) => [x, z, 2.3, 1])];

// ---- a private suite -----------------------------------------------------------------
export class Suite extends Venue {
  constructor(club, color, app) {
    super(club);
    const g = this.group;
    room(g, 13, 10, 3.6, M(0x3a3430, 0.95), M(0x2b2f38, 0.9), -1);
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
    sit(this, 81, -2.8, -4.05, PI, 'drink');
    sit(this, 82, -1.4, -4.05, PI, 'clap');
    sit(this, 83, 2.8, -4.05, PI, 'phone');
    this.vip = this.actor(star(4));
    this.vip.at(3.2, 0.9, -0.9).play('talk');
    this.vip.name = STARS[4][0];
    stand(this, 9, -4.4, 0.6, 1.3, 'serve', { top: 0x17191e, bottom: 0x17191e });
    mill(this, few(app, 2), { box: [-4.5, -2.8, 3.2, 2.2], blocks: SUITE_BLOCKS, seed: 330, acts: ['drink', 'talk', 'clap', 'phone'] });
  }
}
export const SUITE_BLOCKS = [
  [-5.7, -1.4, 1, 4.5],
  [5.5, -1, 1.3, 3],
  [4, -1, 0.8, 1.5],
  [0, -4, 6.6, 0.9],
  [3.2, 0.9, 0.4, 0.4],
];

// ---- the city after dark, for anywhere outside ---------------------------------------
export function skyline(g, z = -34, w = 110, face = 0) {
  const lit = [new T.MeshBasicMaterial({ color: 0xffd98a }), new T.MeshBasicMaterial({ color: 0xbfd8ff })],
    dark = [0x182234, 0x1d2a40, 0x141c2b].map(c => new T.MeshBasicMaterial({ color: c })),
    n = Math.round(w / 6);
  const W = [[], []];
  for (let i = 0; i < n; i++) {
    const bw = 4 + ((i * 7) % 4),
      h = 9 + ((i * 11) % 17),
      x = -w / 2 + i * 6 + 3,
      zz = z - (i % 3) * 3;
    add(g, new T.PlaneGeometry(bw, h), dark[i % 3], x, h / 2 - 6, zz, 0, face).castShadow = false;
    for (let q = 0; q < 28; q++)
      if ((q * 5 + i) % 3) W[q % 4 ? 0 : 1].push([x + ((q % 4) - 1.5) * (bw / 4.6), Math.floor(q / 4) * (h / 7.6) - 4.6, zz + (face ? -0.1 : 0.1)]);
  }
  W.forEach((L, k) => {
    const im = new T.InstancedMesh(new T.PlaneGeometry(0.55, 0.7), lit[k], L.length),
      m = new T.Matrix4().makeRotationY(face);
    L.forEach((p, i) => im.setMatrixAt(i, m.setPosition(...p)));
    im.frustumCulled = false;
    g.add(im);
  });
  const sky = add(g, new T.PlaneGeometry(w * 1.6, 70), new T.MeshBasicMaterial({ color: 0x0b1322 }), 0, 18, z - 12, 0, face);
  sky.castShadow = sky.receiveShadow = false;
}
// Bulbs on a wire.
export const bulbs = (g, x0, z0, x1, z1, y = 3.3, n = 14) => {
  const im = new T.InstancedMesh(new T.SphereGeometry(0.055, 12, 8), glow(0xffd9a0, 2.4), n),
    m = new T.Matrix4();
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    im.setMatrixAt(i, m.makeTranslation(x0 + (x1 - x0) * u, y - Math.sin(u * PI) * 0.5, z0 + (z1 - z0) * u));
  }
  im.frustumCulled = false;
  g.add(im);
};

// ---- rooftop patio -------------------------------------------------------------------
export const LANES = {
  bags: { kind: 'bags', x: -7, z: 0.6, tz: -5.2 },
  rings: { kind: 'rings', x: 7, z: 0.4, tz: -3.8 },
};
export const PATIO_BLOCKS = [
  [-7, -5.2, 0.8, 1.4],
  [7, -4, 1.7, 1.8],
  [-1.6, -3.4, 1.3, 1.3],
  [2.7, -3.2, 0.7, 0.7],
  [-10.4, 2, 1, 2.2],
];
export class Patio extends Venue {
  constructor(club, color, app) {
    super(club);
    const g = this.group,
      deck = new T.MeshStandardMaterial({ map: tiles('#6b5138', '#735a40', 8), roughness: 0.85 });
    deck.map.repeat.set(6, 4);
    const f = flat(g, 24, 15, deck, 0, -1.4, 0);
    f.receiveShadow = true;
    skyline(g);
    // A glass rail between you and the drop.
    for (let i = 0; i < 8; i++)
      add(g, rbox(2.9, 1, 0.04, 0.01), M(0x9fc4dc, 0.1, 0.1, { transparent: true, opacity: 0.25 }), -10.5 + i * 3, 0.55, -8.3).castShadow = false;
    add(g, rbox(24, 0.07, 0.1, 0.03), M(0xc9ced6, 0.25, 0.9), 0, 1.08, -8.3);
    for (const x of [-11.8, 11.8]) add(g, rbox(0.08, 1.05, 14, 0.02), M(0x2b3038, 0.6), x, 0.52, -1.4);
    for (const [x, z] of [
      [-11.4, -7.8],
      [-3.8, -7.8],
      [3.8, -7.8],
      [11.4, -7.8],
      [-11.4, 3.6],
      [11.4, 3.6],
    ])
      add(g, cyl(0.05, 0.05, 3.4, 12), M(0x20252d, 0.5), x, 1.7, z);
    bulbs(g, -11.4, -7.8, -3.8, -7.8);
    bulbs(g, -3.8, -7.8, 3.8, -7.8);
    bulbs(g, 3.8, -7.8, 11.4, -7.8);
    bulbs(g, -11.4, 3.6, -3.8, -7.8, 3.3, 20);
    bulbs(g, 11.4, 3.6, 3.8, -7.8, 3.3, 20);
    // Cornhole, both ends.
    const L = LANES.bags;
    flat(g, 1.6, 8.4, M(0x3f7a45, 0.95), L.x, -2.4);
    for (const [z, s] of [
      [L.tz, 1],
      [L.z + 1.6, -1],
    ]) {
      const b = new T.Group();
      add(b, rbox(0.66, 0.05, 1.26, 0.015), M(s > 0 ? color : 0xf2f3f5, 0.5), 0, 0, 0);
      add(b, cyl(0.095, 0.095, 0.056, 28), M(0x0c0e12, 0.9), 0, 0, -0.38);
      b.rotation.x = 0.16;
      b.position.set(L.x, 0.16, z);
      if (s < 0) (b.rotation.set(0, PI, 0), (b.rotation.x = 0.16));
      g.add(b);
    }
    // Ring toss: five pegs, the far one is worth most.
    const R = LANES.rings;
    add(g, rbox(1.7, 0.05, 1.8, 0.02), M(0x8a6238, 0.7), R.x, 0.025, R.tz - 0.15);
    for (const [x, z, p] of PEGS) add(g, cyl(0.022, 0.022, 0.34, 14), M([0, 0xf2f3f5, 0xffc72c, 0xe0453a][p], 0.5), R.x + x, 0.2, R.tz + z);
    // The giant block tower.
    this.tower = new T.Group();
    this.tower.position.set(2.7, 0, -3.2);
    g.add(this.tower);
    this.stack();
    // Fire pit, stools round it, and a telescope at the rail.
    add(g, cyl(0.6, 0.66, 0.42, 36), M(0x6b7079, 0.9), -1.6, 0.21, -3.4);
    this.fire = [0, 1, 2].map(i =>
      add(g, new T.ConeGeometry(0.16 - i * 0.03, 0.5 - i * 0.1, 14), glow([0xff7a1f, 0xffb02e, 0xffe27a][i], 1.8), -1.6 + (i - 1) * 0.13, 0.62, -3.4),
    );
    for (const [i, a] of [0.5, 2.1, 3.9].entries())
      sit(this, 90 + i, -1.6 + Math.sin(a) * 1.35, -3.4 + Math.cos(a) * 1.35, a + PI, ['talk', 'drink', 'phone'][i]);
    add(g, cyl(0.05, 0.07, 1.1, 14), M(0x4a5563, 0.4, 0.7), 5, 0.55, -7.8);
    add(g, cyl(0.08, 0.11, 0.6, 20), M(0xc9ced6, 0.3, 0.8), 5, 1.2, -7.9, PI / 2 - 0.1);
    // Drinks cart.
    add(g, rbox(0.9, 1, 2.1, 0.04), M(color, 0.6), -10.4, 0.5, 2);
    add(g, rbox(1, 0.06, 2.2, 0.02), M(0xe7e9ec, 0.4), -10.4, 1.03, 2);
    for (let i = 0; i < 4; i++) put(g, FOOD.soda(1), -10.3, 1.07, 1.3 + i * 0.4);
    stand(this, 3, -11, 2, PI / 2, 'serve', { top: color });
    const s = sign(['ROOFTOP PATIO'], 3.4, 0.5, '#11151c', '#ffd9a0');
    s.position.set(0, 2.9, -8.2);
    g.add(s);
    mill(this, few(app, 5), { box: [-10, -7.2, 10, 3], blocks: [...PATIO_BLOCKS, [-7, -2.4, 1.8, 8], [7, -2, 2, 5]], seed: 350 });
  }
  stack() {
    const g = this.tower;
    g.clear();
    this.b = [];
    for (let r = 0; r < 12; r++)
      for (let i = 0; i < 3; i++) {
        const m = add(g, rbox(0.2, 0.11, 0.62, 0.012), M([0xd9b27a, 0xcfa56a, 0xe0bd88][(r + i) % 3], 0.8), 0, 0.06 + r * 0.115, 0);
        if (r % 2) m.rotation.y = PI / 2;
        m.position[r % 2 ? 'z' : 'x'] = (i - 1) * 0.208;
        this.b.push(m);
      }
  }
  // Slide a block out and lay it on top. ok: false brings the whole thing down.
  pull(n, ok) {
    const L = this.b;
    if (ok) {
      const m = L[(n * 7 + 4) % 24];
      m.position.set(((n % 3) - 1) * 0.208, 0.06 + (12 + Math.floor(n / 3)) * 0.115, 0);
      m.rotation.y = 0;
      return;
    }
    for (const m of L) {
      m.position.set((Math.random() - 0.5) * 1.6, 0.06 + Math.random() * 0.1, (Math.random() - 0.5) * 1.6);
      m.rotation.set(0, Math.random() * 6, 0);
    }
  }
  tick() {
    this.fire.forEach((f, i) => f.scale.set(1, 0.85 + Math.sin(this.t * (7 + i * 3) + i) * 0.22, 1));
  }
}

// ---- loading dock --------------------------------------------------------------------
export const GOODS = [
  ['🍔', 'Food', 0xb9382c],
  ['🥤', 'Drinks', 0x2f6fae],
  ['👕', 'Merch', 0x7a2f8a],
  ['🧻', 'Supplies', 0x8a929c],
];
export const PALLET = [-5.1, -1.8, 1.8, 5.1];
export const crate = (k, s = 1) => {
  const g = new T.Group();
  add(g, rbox(0.52 * s, 0.36 * s, 0.42 * s, 0.015), M(0xb98a55, 0.9));
  add(g, rbox(0.525 * s, 0.12 * s, 0.425 * s, 0.01), M(GOODS[k][2], 0.7));
  return g;
};
export const truck = () => {
  const g = new T.Group(),
    st = M(0xc4cad2, 0.3, 0.8);
  for (const x of [-0.2, 0.2]) add(g, cyl(0.018, 0.018, 1.2, 10), st, x, 0.68, 0.12, 0.14);
  for (const y of [0.35, 0.7, 1.05]) add(g, cyl(0.013, 0.013, 0.4, 8), st, 0, y, 0.09 + y * 0.12, 0, 0, PI / 2);
  add(g, rbox(0.5, 0.025, 0.34, 0.01), st, 0, 0.05, 0.28);
  for (const x of [-0.27, 0.27]) add(g, cyl(0.12, 0.12, 0.06, 22), M(0x15181d, 0.8), x, 0.12, 0.04, 0, 0, PI / 2);
  return g;
};
export const DOCK_BLOCKS = [...PALLET.map(x => [x, -4.4, 1.3, 1]), [-6.2, 1.2, 1, 1.8], [6, 0.4, 1.2, 2]];
export class Dock extends Venue {
  constructor(club, color, app) {
    super(club);
    const g = this.group;
    room(g, 16, 13, 4.6, M(0x5a5f66, 0.95), M(0x474d56, 0.95), -1);
    // Two bays, one of them open onto a truck.
    for (const [x, open] of [
      [-3.5, 0],
      [3.5, 1],
    ]) {
      add(g, rbox(3.6, 3.3, 0.06, 0.02), M(open ? 0x0c1018 : 0x9aa2ad, 0.6, open ? 0 : 0.5), x, 1.65, -7.44);
      if (!open) for (let i = 0; i < 9; i++) add(g, rbox(3.6, 0.03, 0.08, 0.01), M(0x7d858f, 0.6), x, 0.3 + i * 0.36, -7.4);
      else {
        add(g, rbox(2.7, 2.6, 0.3, 0.04), M(0xf2f3f5, 0.5), x, 1.5, -7.3);
        add(g, rbox(2.4, 2.3, 0.1, 0.03), M(0x2a2f38, 0.8), x, 1.45, -7.16);
        for (let i = 0; i < 7; i++) {
          const c = crate(i % 4, 1.15);
          c.position.set(x - 0.8 + (i % 3) * 0.75, 0.5 + Math.floor(i / 3) * 0.44, -7);
          g.add(c);
        }
      }
      for (const s of [-1.95, 1.95]) add(g, rbox(0.14, 3.4, 0.14, 0.02), M(0xf2c21a, 0.6), x + s, 1.7, -7.36);
    }
    GOODS.forEach(([, n, c], k) => {
      const x = PALLET[k];
      add(g, rbox(1.3, 0.12, 1, 0.02), M(0xa8804e, 0.9), x, 0.06, -4.4);
      for (let i = 0; i < 8; i++) {
        const b = crate(k);
        b.position.set(x + (i % 2 ? 0.29 : -0.29), 0.31 + Math.floor(i / 4) * 0.38, -4.4 + (Math.floor(i / 2) % 2 ? 0.23 : -0.23));
        g.add(b);
      }
      const s = sign([n.toUpperCase()], 1.3, 0.3, css(c));
      s.position.set(x, 1.4, -4.4);
      g.add(s);
    });
    flat(g, 14.5, 0.12, M(0xf2c21a, 0.8), 0, -3.2);
    flat(g, 14.5, 0.12, M(0xf2c21a, 0.8), 0, 1.6);
    // Dispatch desk, recycling cage.
    add(g, rbox(0.9, 0.95, 1.7, 0.03), M(0x3a4656, 0.6), -6.2, 0.47, 1.2);
    stand(this, 4, -6.9, 1.2, PI / 2, 'desk', { top: 0xe08a1e, cap: 0x23262c });
    add(g, rbox(1.2, 1.1, 1.9, 0.03), M(0x2f7a55, 0.7), 6, 0.55, 0.4);
    const rs = sign(['EMPTIES'], 1.4, 0.32, '#2f7a55');
    rs.position.set(5.38, 0.8, 0.4);
    rs.rotation.y = -PI / 2;
    g.add(rs);
    const b = sign(['LOADING DOCK', 'DELIVERIES ALL NIGHT'], 3.4, 0.8, '#11151c', '#ffd34d');
    b.position.set(0, 3.8, -7.4);
    g.add(b);
    const tv = app.tvSet(1.4);
    tv.position.set(-7.9, 2.5, -1.4);
    tv.rotation.y = PI / 2;
    g.add(tv);
    const crew = mill(this, few(app, 3), {
      box: [-4.8, -3, 4.8, 1.2],
      blocks: DOCK_BLOCKS,
      seed: 370,
      over: () => ({ top: 0xe08a1e, bottom: 0x2b3950 }),
      acts: ['carry', 'carry', 'phone', 'crouchwork'],
    });
    crew.forEach((a, i) => {
      const c = crate(i % 4, 0.8);
      c.position.set(0, 1.28 / a.root.scale.y, 0.42);
      a.root.add(c);
    });
  }
}

// ---- the elevator car ----------------------------------------------------------------
export const FLOORS = [
  ['1', 'Lower concourse', 'hall'],
  ['2', 'Upper concourse', 'up'],
  ['S', 'Private suites', 'suite'],
  ['R', 'Rooftop patio', 'patio'],
];
export class Car extends Venue {
  constructor(club, color) {
    super(club);
    const g = this.group,
      wall = M(0x8d949e, 0.35, 0.6);
    flat(g, 3.4, 3.4, M(0x2b2f38, 0.7), 0, 0, 0);
    add(g, rbox(3.4, 3, 0.06, 0.02), wall, 0, 1.5, -1.95);
    for (const s of [-1, 1]) {
      const q = add(g, new T.PlaneGeometry(4, 3), wall, s * 1.7, 1.5, 0, 0, (-s * PI) / 2);
      q.castShadow = false;
      add(g, rbox(0.05, 0.06, 2.6, 0.02), M(0xd8a640, 0.25, 0.9), s * 1.62, 1, 0);
    }
    this.leaf = [-1, 1].map(s => add(g, rbox(0.86, 2.25, 0.04, 0.01), M(0xc4cad2, 0.22, 0.85), s * 0.44, 1.13, -1.86));
    this.light = add(g, rbox(1.72, 2.24, 0.02, 0.005), glow(0xffe3ae, 1.1), 0, 1.13, -1.91);
    this.p = panel(1.2, 0.36, 220);
    this.p.m.position.set(0, 2.55, -1.9);
    g.add(this.p.m);
    // The button panel, and a mirror strip in club colors.
    add(g, rbox(0.34, 0.9, 0.04, 0.02), M(0x20252d, 0.4, 0.5), 1.25, 1.25, -1.9);
    this.keys = FLOORS.map((_, i) =>
      add(g, cyl(0.05, 0.05, 0.03, 22), new T.MeshBasicMaterial({ color: 0xf2f3f5 }), 1.25, 0.95 + i * 0.2, -1.87, PI / 2),
    );
    add(g, rbox(3.3, 0.18, 0.04, 0.01), M(color, 0.6), 0, 0.35, -1.9);
    add(g, rbox(1.6, 0.03, 1.2, 0.01), glow(0xffffff, 1.3), 0, 2.98, 0);
    stand(this, 44, -1.1, -0.3, 1, 'phone');
    this.open(0);
    this.show('1');
  }
  open(k) {
    this.leaf.forEach((l, i) => (l.position.x = (i ? 1 : -1) * (0.44 + k * 0.84)));
  }
  show(t, on) {
    const { x, t: tx } = this.p;
    x.fillStyle = '#0c0f14';
    x.fillRect(0, 0, 400, 200);
    label(x, t, 132, 42, 52, '#ffb13d');
    tx.needsUpdate = true;
    this.keys.forEach((k, i) => k.material.color.setHex(i === on ? 0xffb13d : 0xf2f3f5));
  }
}
