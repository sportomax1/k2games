// One figure for each job, dressed and posed for the role selector.
import * as T from 'three';
import { Actor, coachSpec, refSpec, boss, mine, npcSpec } from './people.js';
import { mascot } from './mascots.js';
import { FOOD, M, rbox, add } from './venues.js';
import { userLook } from './shift.js';
import { cheerer, bander, jam } from './jobs-squad.js';
import { mop } from './jobs-crew.js';
import { rest } from './crew.js';
import { PROP } from './sets.js';
import { makeBall } from './arena.js';
import { crate } from './places.js';
import { glass } from './jobs-bar.js';
import { facePaint } from './fun.js';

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
const still = () => {
  const g = new T.Group();
  add(g, rbox(0.22, 0.15, 0.11, 0.02), M(0x14171c, 0.35), 0, 0.12, 0);
  add(g, new T.CylinderGeometry(0.06, 0.05, 0.24, 32).rotateX(Math.PI / 2), M(0xe4e6ea, 0.35), 0, 0.12, 0.16);
  return g;
};
const bottles = () => {
  const g = new T.Group();
  add(g, rbox(0.42, 0.12, 0.26, 0.02), M(0x1f5f8a, 0.5), 0, 0.06, 0);
  for (let i = 0; i < 6; i++) {
    const b = PROP.bottle(0xe9ebee);
    b.position.set(-0.14 + (i % 3) * 0.14, 0.08, i > 2 ? 0.06 : -0.06);
    g.add(b);
  }
  return g;
};
const micro = () => {
  const g = new T.Group();
  add(g, new T.CylinderGeometry(0.02, 0.017, 0.16, 18), M(0x15181d, 0.4));
  add(g, new T.SphereGeometry(0.032, 20, 16), M(0x9aa2ad, 0.35, 0.8), 0, 0.1, 0);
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
export function castOf(app, role, slot = app.opt.slot) {
  const K = app.match.kits[app.match.homeT],
    dark = { bottom: 0x20242c };
  const [a0, act, prop] = {
    player: () => [new Actor(userLook(app, app.opt.slot)), 'carry', ball()],
    team: () => [new Actor(userLook(app, 0)), 'carry', ball()],
    practice: () => [new Actor(userLook(app, app.opt.slot)), 'triple', ball()],
    coach: () => [new Actor(boss(0, 0x1d2533, app.sel.mine)), 'carry', board()],
    referee: () => [new Actor(refSpec(0)), 'whistle'],
    fan: () => [staff(5, { top: app.day?.wear?.top ?? K.court, bottom: 0x2c3d5c }), 'jumpjoy'],
    dj: () => [staff(3, { top: 0x2b3240, headset: true, ...dark }), 'dance2'],
    mascot: () => [mascot(K.court, K.accent || K.alt, { ...K, team: '' }, app.sel.home), 'dance1'],
    cheer: () => [cheerer(0, K), 'vee'],
    band: () => [bander(0, 'snare', K)],
    broadcaster: () => [staff(7, { top: 0x3c6a9c, headset: true, ...dark }), 'carry', camera()],
    concessions: () => [staff(6, { top: K.court, bottom: 0x1c2027, cap: K.court }), 'carry', tray()],
    vendor: () => [staff(6, { top: 0xf4c451, bottom: 0x1c2027, cap: K.court }), 'carry', tray()],
    bartender: () => [staff(2, { top: 0x17191e, bottom: 0x17191e }), 'carry', glass(0xd8a640)],
    logistics: () => [staff(4, { top: 0xe08a1e, bottom: 0x2b3950, cap: 0x23262c }), 'carry', crate(0, 0.9)],
    custodian: () => [staff(4, { top: 0x2f8f8a, bottom: 0x20242c, cap: 0x2f8f8a }), 'carry', mop()],
    scout: () => [new Actor(coachSpec(2, 0x4a4238)), 'carry', board()],
    maintenance: () => [staff(2, { top: 0xe58a2b, cap: 0xe58a2b, bottom: 0x2b3950 }), 'carry', mop()],
    marketing: () => [staff(5, { top: 0xd6336c, bottom: 0x20242c }), 'phone'],
    couch: () => [staff(3, { top: K.court, bottom: 0x6b7280 }), 'carry', tray()],
    cfo: () => [new Actor(coachSpec(1, 0x26324a)), 'phone'],
    intern: () => [staff(8, { top: 0xffc72c, cap: K.court, bottom: 0x2b3950 }), 'carry', tray()],
    parking: () => [staff(3, { top: 0xd8ff2f, cap: 0xff7a1f, ...dark }), 'traffic'],
    store: () => [staff(4, { top: K.court, ...dark }), 'carry', box(0xb98a55)],
    tickets: () => [staff(5, { top: K.court, bottom: 0x15171c }), 'point'],
    security: () => [staff(1, { top: 0x14181f, bottom: 0x14181f, cap: 0x14181f }), 'hips'],
    assistant: () => [staff(4, { top: 0x1f5f8a, ...dark }), 'carry', bottles()],
    clock: () => [staff(2, { top: K.court, ...dark }), 'whistle'],
    stats: () => [staff(5, { top: 0x2b4f86, ...dark }), 'carry', board()],
    jumbotron: () => [staff(4, { top: 0x5a2f86, headset: true, ...dark }), 'point'],
    replay: () => [staff(8, { top: 0x20303c, headset: true, ...dark }), 'carry', camera()],
    photographer: () => [staff(6, { top: 0x66707f, bottom: 0x2a2f38, cap: 0x14181f }), 'carry', still()],
    hype: () => [staff(6, { top: 0xe0532a, cap: 0xe0532a, ...dark }), 'jumpjoy'],
    singer: () => [staff(5, { top: 0x1f3f8f, bottom: 0x14181f }), 'mic', micro()],
    usher: () => [staff(4, { top: K.court, bottom: 0x15171c }), 'point'],
    gm: () => [new Actor(coachSpec(1, 0x2a3346)), 'carry', board()],
    operations: () => [staff(2, { top: 0x2f7a55, cap: 0x2f7a55, ...dark }), 'carry', mop()],
  }[role]();
  const a = ['player', 'team', 'practice'].includes(role) ? a0 : mine(a0);
  if (role === 'fan' && app.day?.paint) facePaint(a.h, app.day.paint);
  // The team turns up together.
  const mates = role === 'team' ? [1, 2, 3, 4].map(i => new Actor(userLook(app, i))) : [];
  mates.forEach((q, i) => {
    q.at([-0.95, 0.95, -1.75, 1.75][i], i > 1 ? -1 : -0.55, [0.2, -0.2, 0.3, -0.3][i]);
    q.play(['fold', 'hips', 'hips', 'fold'][i], {}, true);
    a.root.add(q.root);
  });
  let t = 0;
  const hold = () => {
    if (prop && role === 'singer') {
      a.root.updateMatrixWorld(true);
      a.h.b.handR.getWorldPosition(prop.position).y += 0.05;
    } else if (prop) rest(a, prop, ['operations', 'maintenance'].includes(role) ? 0.05 : 0);
  };
  return {
    a,
    prop,
    act,
    hold,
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
      mates.forEach(q => q.update(dt));
      hold();
    },
    dispose() {
      prop?.removeFromParent();
      mates.forEach(q => q.dispose());
      a.dispose();
    },
  };
}
