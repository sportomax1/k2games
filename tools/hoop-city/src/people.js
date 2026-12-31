// Everyone who is not one of the ten players: officials, coaches, staff, customers, mascot.
import { Human } from './human.js';
import { Animator } from './anim.js';
import { seeded, asSex, league } from './data.js';

// Everybody in the building right now, for anything that needs to know who is near.
export const everyone = new Set();

export class Actor {
  // a human plus animator that can walk to places
  constructor(o) {
    this.h = new Human(o);
    this.a = new Animator(this.h);
    this.root = this.h.root;
    this.root.traverse(m => m.layers.enable(1));
    this.v = 1.5;
    this.path = [];
    this.yaw = 0;
    this.lvx = this.lvz = 0;
    everyone.add(this);
  }
  at(x, z, yaw = 0, y = 0) {
    this.root.position.set(x, y, z);
    this.yaw = this.root.rotation.y = yaw;
    this.path = [];
    this.done = null;
    return this;
  }
  go(pts, v = 1.5, done) {
    this.path = pts.slice();
    this.v = v;
    this.done = done;
    return this;
  }
  face(x, z) {
    this.yaw = Math.atan2(x - this.root.position.x, z - this.root.position.z);
    return this;
  }
  play(n, o, keep) {
    this.a.play(n, o, keep);
    return this;
  }
  update(dt) {
    const p = this.root.position;
    let vx = 0,
      vz = 0;
    if (this.path.length) {
      const [tx, tz] = this.path[0],
        dx = tx - p.x,
        dz = tz - p.z,
        d = Math.hypot(dx, dz);
      if (d < this.v * dt * 1.5 + 0.03) {
        this.path.shift();
        if (!this.path.length) {
          const f = this.done;
          this.done = null;
          f?.(this);
        }
      } else {
        vx = (dx / d) * this.v;
        vz = (dz / d) * this.v;
        p.x += vx * dt;
        p.z += vz * dt;
        this.yaw = Math.atan2(vx, vz);
      }
    }
    let dy = this.yaw - this.root.rotation.y;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const r = dy * Math.min(1, dt * 9);
    this.root.rotation.y += r;
    const c = Math.cos(this.root.rotation.y),
      s = Math.sin(this.root.rotation.y);
    this.a.update(dt, vx * c - vz * s, vx * s + vz * c, r / Math.max(dt, 0.001));
  }
  dispose() {
    everyone.delete(this);
    this.h.dispose();
  }
}
const MORPH = [
  { sex: 'm', skin: 'ma', morphs: { fA: 0.8, heavy: 0.4 } },
  { sex: 'm', skin: 'mc', morphs: { cauc: 1, fB: 0.7, heavy: 0.6 }, hair: 'short' },
  { sex: 'm', skin: 'mb', morphs: { fC: 0.9, lean: 0.4 }, hair: 'afro' },
  { sex: 'm', skin: 'ms', morphs: { asian: 1, fD: 0.5 }, hair: 'crop' },
  { sex: 'f', skin: 'fc', morphs: { fA: 0.7 }, hair: 'bob' },
  { sex: 'f', skin: 'fa', morphs: { african: 1, fB: 0.4 }, hair: 'afro' },
  { sex: 'f', skin: 'fs', morphs: { asian: 1 }, hair: 'pony' },
  { sex: 'f', skin: 'fc', morphs: { heavy: 0.6, fB: 0.8 }, hair: 'pony' },
  { sex: 'm', skin: 'mc', morphs: { cauc: 1, lean: 0.6, fA: 0.5 }, hair: 'crop' },
];
const TOPS = [0x2f5f9e, 0x9b2f35, 0xd9d4c7, 0x3f7a55, 0x5a4a7d, 0xd08a2e, 0x2a2f38, 0x7f8c99],
  PANTS = [0x2b3950, 0x23262c, 0x4a4238, 0x37506e];
export function npcSpec(seed, over = {}) {
  const r = seeded(seed * 97 + 11);
  r();
  r();
  const k = Math.floor(r() * MORPH.length),
    b = MORPH[k],
    f = b.sex === 'f',
    dark = /a$|b$/.test(b.skin);
  return {
    ...b,
    cache: 'npc' + k,
    outfit: 'casual',
    top: TOPS[Math.floor(r() * TOPS.length)],
    bottom: PANTS[Math.floor(r() * PANTS.length)],
    hairColor: dark ? 0x17110e : [0x2a1a10, 0x6b4526, 0x8f6a3c, 0x17110e, 0x7a3a1c][Math.floor(r() * 5)],
    beard: f || r() > 0.5 ? 0 : 0.7,
    scale: f ? 0.98 + r() * 0.06 : 0.81 + r() * 0.05,
    ...over,
  };
}
export const npc = (seed, over) => new Actor(npcSpec(seed, over));
export const refSpec = i => ({
  ...[
    { sex: 'm', skin: 'mc', morphs: { cauc: 1, fB: 0.5 }, hair: 'crop', hairColor: 0x3a2a1e },
    { sex: 'f', skin: 'fa', morphs: { african: 1 }, hair: 'pony' },
    { sex: 'm', skin: 'mb', morphs: { fC: 0.8, heavy: 0.3 } },
  ][i % 3],
  cache: 'ref' + (i % 3),
  outfit: 'casual',
  stripe: true,
  top: 0xffffff,
  bottom: 0x121317,
  shoeBase: 0x15151a,
  shoeAccent: 0x222222,
  scale: i % 3 === 1 ? 1.03 : 0.865,
});
export const coachSpec = (i, suit) => ({
  sex: 'm',
  skin: i ? 'ma' : 'mc',
  morphs: i ? { fB: 0.8, heavy: 0.4 } : { cauc: 1, fD: 0.7, heavy: 0.3 },
  cache: 'coach' + i,
  hair: i ? null : 'short',
  hairColor: 0x6d675f,
  beard: i ? 0.8 : 0,
  outfit: 'suit',
  suit,
  scale: 0.87,
});

// The coach on each bench: you, if you picked a body, or whoever that club hired.
export const boss = (t, suit, club) =>
  asSex(coachSpec(t, suit), (!t && { f: 'f', m: 'm' }[league.you]) || { men: 'm', women: 'f' }[league.mode] || (club % 2 ? 'f' : 'm'), club);
// Your own body in every job that is not a player: man, woman, or whatever the job comes with.
export function mine(a) {
  const o = a.h.o,
    s = league.you;
  if (!'fm'.includes(s) || (o.sex || 'm') === s || a.fixed) return a;
  a.dispose();
  // An instrument or a pair of poms goes to whoever wears the uniform.
  const n = new Actor(asSex(o, s, 3));
  a.gear?.(n);
  n.gear = a.gear;
  return n;
}
