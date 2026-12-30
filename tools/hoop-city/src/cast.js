// One figure for each job, dressed and posed for the role selector.
import * as T from 'three';
import { Actor, npcSpec, mascot, coachSpec, refSpec } from './people.js';
import { FOOD, M, rbox, add } from './venues.js';
import { userLook } from './shift.js';
import { cheerer, bander, jam } from './jobs-squad.js';
import { mop } from './jobs-crew.js';
import { rest } from './crew.js';
import { makeBall } from './arena.js';

const staff = (seed, o) => new Actor({ ...npcSpec(seed), cache: null, outfit: 'casual', ...o });
const tray = () => {
  const g = new T.Group();
  add(g, rbox(0.52, 0.02, 0.34, 0.009), M(0xe7e9ec, 0.5));
  ['hotdog', 'popcorn', 'soda'].forEach((k, i) => {
    const f = FOOD[k](1);
    f.position.set(-0.16 + i * 0.16, 0.012, 0);
    g.add(f);
  });
  return g;
};
const box = c => {
  const g = new T.Group();
  add(g, rbox(0.42, 0.3, 0.3, 0.02), M(c, 0.8), 0, 0.12, 0);
  return g;
};
const board = () => {
  const g = new T.Group();
  add(g, rbox(0.34, 0.02, 0.44, 0.01), M(0xf2f4f7, 0.5));
  add(g, rbox(0.12, 0.03, 0.04, 0.008), M(0x8b929c, 0.3, 0.8), 0, 0.015, -0.2);
  return g;
};
const camera = () => {
  const g = new T.Group();
  add(g, rbox(0.2, 0.22, 0.42, 0.03), M(0x59616e, 0.45), 0, 0.14, 0);
  add(g, new T.CylinderGeometry(0.07, 0.08, 0.2, 32).rotateX(Math.PI / 2), M(0x23272e, 0.3, 0.4), 0, 0.15, 0.3);
  return g;
};
const ball = () => {
  const g = new T.Group(),
    b = makeBall(0.121);
  b.position.y = 0.06;
  g.add(b);
  return g;
};

// Returns { a, update(dt) }: the actor, any prop resting on its hands, and its loop.
export function castOf(app, role) {
  const K = app.match.kits[app.match.homeT],
    dark = { bottom: 0x20242c };
  const [a, act, prop] = {
    player: () => [new Actor(userLook(app)), 'carry', ball()],
    practice: () => [new Actor(userLook(app, 1)), 'triple', ball()],
    coach: () => [new Actor(coachSpec(0, 0x1d2533)), 'carry', board()],
    referee: () => [new Actor(refSpec(0)), 'whistle'],
    fan: () => [staff(5, { top: K.court, bottom: 0x2c3d5c }), 'jumpjoy'],
    dj: () => [staff(3, { top: 0x2b3240, headset: true, ...dark }), 'dance2'],
    mascot: () => [mascot(K.court, K.accent || K.alt, { ...K, team: '' }), 'dance1'],
    cheer: () => [cheerer(0, K), 'vee'],
    band: () => [bander(0, 'snare', K)],
    broadcaster: () => [staff(7, { top: 0x3c6a9c, headset: true, ...dark }), 'carry', camera()],
    concessions: () => [staff(6, { top: K.court, bottom: 0x1c2027, cap: K.court }), 'carry', tray()],
    parking: () => [staff(3, { top: 0xd8ff2f, cap: 0xff7a1f, ...dark }), 'traffic'],
    store: () => [staff(4, { top: K.court, ...dark }), 'carry', box(0xb98a55)],
    tickets: () => [staff(5, { top: K.court, bottom: 0x15171c }), 'point'],
    security: () => [staff(1, { top: 0x14181f, bottom: 0x14181f, cap: 0x14181f }), 'hips'],
    gm: () => [new Actor(coachSpec(1, 0x2a3346)), 'carry', board()],
    operations: () => [staff(2, { top: 0x2f7a55, cap: 0x2f7a55, ...dark }), 'carry', mop()],
  }[role]();
  let t = 0;
  return {
    a,
    prop,
    update(dt) {
      t += dt;
      if (role === 'band') jam(a, t * 1.9, 1);
      else {
        // One-shot gestures repeat with a breather between them.
        if (['whistle', 'jumpjoy', 'point'].includes(act)) {
          if (t % 3.2 < dt) a.play(act, {});
          else if (t % 3.2 > 1.7) a.a.stop();
        } else a.play(act, {}, true);
        a.a.opt.b = t * 1.9;
      }
      a.update(dt);
      if (prop) rest(a, prop, role === 'operations' ? 0.05 : 0);
    },
    dispose() {
      prop?.removeFromParent();
      a.dispose();
    },
  };
}
