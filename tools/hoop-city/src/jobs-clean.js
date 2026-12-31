// The custodian. Litter you sweep up as you walk, spills to mop, bins to empty and sort,
// restrooms to check. After the final whistle: the stands, row by row.
import { KIOSKS, STANDS } from './concourse.js';
import * as T from 'three';
import { h } from './ui.js';
import { Actor, npcSpec } from './people.js';
import { M, rbox, add, cyl, sign } from './venues.js';
import { World, Body, place } from './world.js';
import { mop } from './jobs-crew.js';
import { rest } from './crew.js';
import { shuffle } from './shift.js';
import { castOf } from './cast.js';
import { BANKS, SECTIONS, SKY, ringOf } from './ring.js';

const LOOS = [...KIOSKS.map(s => ['hall', 22.5, s]), ...STANDS.map(s => ['up', SKY.lim - 0.5, s])].filter(q => q[2].k === 'wc');
const NAME = {
  litter: ['🍿', 'Popcorn everywhere'],
  spill: ['🥤', 'Spilled drink'],
  bin: ['🗑️', 'Bin is full'],
  loo: ['🧻', 'Restroom check'],
  row: ['🧹', 'Sweep this row'],
};
const PLAN = {
  pre: ['bin', 'loo', 'litter', 'bin', 'loo', 'spill'],
  live: ['spill', 'litter', 'bin', 'loo', 'litter', 'spill', 'bin'],
  post: ['row', 'row', 'litter', 'row', 'bin', 'row', 'loo'],
};
// What was in the bag, and where it goes.
const SORT = [
  ['A paper cup', 0],
  ['A plastic bottle', 0],
  ['Half a hot dog', 1],
  ['Popcorn kernels', 1],
  ['A broken foam finger', 2],
  ['A ketchup packet', 2],
];
const bag = () => {
  const g = new T.Group();
  add(g, new T.IcosahedronGeometry(0.24, 2).scale(1, 1.2, 1), M(0x20252d, 0.4), 0, 0.1, 0.05);
  add(g, cyl(0.03, 0.07, 0.1, 14), M(0xd9b23c, 0.6), 0, 0.42, 0.05);
  return g;
};
const SCRAP = [
  () => add(new T.Group(), cyl(0.045, 0.035, 0.12, 18), M(0xd23a2e, 0.7), 0, 0.045, 0, 0, 0, 1.57).parent,
  () => add(new T.Group(), rbox(0.16, 0.012, 0.12, 0.004), M(0xf2f3f5, 0.9), 0, 0.012, 0, 0, 0.6, 0).parent,
  () => {
    const g = new T.Group();
    for (let i = 0; i < 7; i++)
      add(
        g,
        new T.IcosahedronGeometry(0.022, 1),
        M(0xf6e3a1, 0.9),
        Math.cos(i * 2.4) * 0.05 * Math.sqrt(i),
        0.02,
        Math.sin(i * 2.4) * 0.05 * Math.sqrt(i),
      );
    return g;
  },
];
export class Custodian extends World {
  setup() {
    if (!this.live) this.app.poseIdle();
    const post = this.key === 'post';
    this.title = { pre: 'Open it up clean', half: 'Halftime rush', post: 'Clean the bowl' }[this.key] || 'Keep it spotless';
    this.goal = post
      ? 'Sweep the rows, bag the trash, check the restrooms.'
      : 'Follow the arrow. Walk through litter to sweep it up; hold for the rest.';
    this.target = Math.max(3, Math.round(this.dur / 13));
    this.timed = 1;
    this.out(castOf(this.app, 'custodian').a, place('hall', 18, 14.4));
    this.broom = mop();
    this.carry(this.broom);
    this.f = [];
    this.fT = 0.1;
    this.no = 0;
    // Two more on the crew, each with a patch of their own.
    this.pals = [0, 1].map(i => {
      const b = new Body(
        this,
        new Actor({ ...npcSpec(4 + i * 3), cache: 'clean' + i, outfit: 'casual', top: 0x2f8f8a, bottom: 0x20242c }),
        i ? place('up', 28, 13) : place('hall', 17, 16),
      );
      b.name = ['Rosa', 'Sam'][i];
      b.t = 3 + i * 5;
      b.mop = mop();
      this.m.group.add(b.mop);
      return b;
    });
  }
  mess() {
    const P = PLAN[this.key] || PLAN.live,
      k = P[this.no++ % P.length],
      u = ringOf(this.x, this.z).u * SECTIONS,
      wr = d => ((d + SECTIONS * 1.5) % SECTIONS) - SECTIONS / 2,
      near = (L, q) => shuffle(L).sort((a, b) => Math.abs(wr(a - u)) - Math.abs(wr(b - u)))[Math.min(q, L.length - 1)],
      open = [...Array(SECTIONS).keys()].filter(q => !BANKS.some(b => Math.abs(b - q) < 1)),
      up = this.no % 4 === 3,
      n = { k, t: 1, bits: [], g: new T.Group(), by: null };
    let p;
    if (k === 'loo') {
      const L = LOOS.filter(q => q[0] === (up ? 'up' : 'hall')),
        i = near(
          L.map(q => q[2].i),
          0,
        ),
        q = L.find(e => e[2].i === i);
      p = place(q[0], q[1], i, 1.4);
    } else if (k === 'row') p = place('bowl', 1.6 + (this.no % 4) * 2.2, near(open, 1), 1.6);
    else p = up ? place('up', 28, near(open, 1)) : place('hall', k === 'bin' ? 20.6 : 17 + (this.no % 3) * 0.9, near(open, 1), 1);
    if (this.f.some(q => q.p.lv === p.lv && Math.hypot(q.p.x - p.x, q.p.z - p.z) < 5)) return;
    n.p = p;
    n.g.position.set(p.x, p.y, p.z);
    this.m.group.add(n.g);
    if (k === 'litter' || k === 'row') {
      // Spread along the concourse, or along a row.
      const c = ringOf(p.x, p.z),
        R = k === 'row' ? 5 : 6;
      for (let i = 0; i < R; i++) {
        const q = place(p.lv, k === 'row' ? c.o : c.o + (Math.random() - 0.5) * 2, c.u * SECTIONS, (i - (R - 1) / 2) * (k === 'row' ? 0.75 : 0.8)),
          o = SCRAP[i % 3]();
        o.position.set(q.x - p.x, q.y - p.y, q.z - p.z);
        o.rotation.y = i * 2;
        n.g.add(o);
        n.bits.push({ o, x: q.x, z: q.z });
      }
    } else if (k === 'spill') {
      n.wet = add(n.g, new T.CircleGeometry(0.7, 40), M(0x7a3a22, 0.05, 0.1, { transparent: true, opacity: 0.7 }), 0, 0.02, 0, -Math.PI / 2);
      n.wet.scale.set(1.25, 0.8, 1);
    } else if (k === 'bin') {
      add(n.g, cyl(0.3, 0.26, 0.9, 30), M(0x2f7a55, 0.6), 0, 0.45, 0);
      n.top = new T.Group();
      for (let i = 0; i < 5; i++) {
        const o = SCRAP[i % 3]();
        o.position.set(Math.cos(i * 2.4) * 0.13, 0.92 + (i % 2) * 0.06, Math.sin(i * 2.4) * 0.13);
        o.scale.setScalar(1.6);
        n.top.add(o);
      }
      n.g.add(n.top);
    }
    n.s = this.spot({
      lv: p.lv,
      x: p.x,
      z: p.z,
      gy: p.y,
      r: 1.5,
      y: 1.8,
      first: 0.4,
      label: () =>
        n.by || n.bits.length
          ? null
          : {
              spill: n.sign ? 'Mop it up' : 'Put the wet floor sign out',
              bin: 'Hold to change the bag',
              loo: 'Check the restroom',
              row: null,
              litter: null,
            }[k],
      tap: () => {
        if (k === 'spill' && !n.sign) {
          n.sign = 1;
          for (const s of [-1, 1]) {
            const b = sign(['CAUTION', 'WET FLOOR'], 0.36, 0.55, '#ffd34d', '#14171d');
            b.position.set(1, 0.3, s * 0.09);
            b.rotation.set(-s * 0.28, s > 0 ? 0 : Math.PI, 0, 'YXZ');
            n.g.add(b);
          }
          this.act('crouchwork', 0.5);
          return this.au.tone(420, 0.07, { v: 0.1 });
        }
        if (k === 'spill')
          return this.ask({ k: 'mash', title: 'Mop side to side', label: 'Left', other: 'Right', n: 12, pose: 'broom' }, ok => {
            if (!this.f.includes(n)) return;
            ok ? this.done1(n, 'Dry and safe') : this.ui.toast('Still sticky. Go again', 'bad');
          });
        if (k === 'loo')
          this.ask(
            {
              k: 'seq',
              title: 'Soap, towels, paper, floor: refill what is low',
              moves: ['Soap', 'Towels', 'Paper', 'Mop'],
              poses: ['serve', 'desk', 'crouchwork', 'crouchwork'],
              n: 4,
              t: 9,
            },
            ok => {
              if (!this.f.includes(n)) return;
              if (!ok) return this.miss('Something is still empty in there');
              this.done1(n, 'Restroom is spotless');
            },
          );
      },
      hold: () => {
        if (k === 'bin')
          return {
            t: 1,
            pose: 'crouchwork',
            done: () => {
              n.top.visible = false;
              this.carry(bag(), 0.02);
              // The whole bag, piece by piece, not one question about the top of it.
              this.ask(
                {
                  k: 'sort',
                  t: 11,
                  title: 'Sort it as you go',
                  moves: ['Recycling', 'Compost', 'Trash'],
                  n: 4,
                  items: SORT,
                },
                ok => {
                  this.carry(this.broom);
                  if (!this.f.includes(n)) return;
                  if (!ok) this.miss('Wrong cart');
                  else this.hit('Sorted', 6);
                  this.done1(n, 'Fresh bag in');
                },
              );
            },
          };
        return null;
      },
    });
    this.f.push(n);
    this.pins();
  }
  done1(n, t) {
    this.hit(t, 9 + Math.round(n.t * 7));
    this.count = (this.count || 0) + 1;
    this.drop(n);
  }
  drop(n) {
    this.f = this.f.filter(q => q !== n);
    this.unspot(n.s);
    n.g.removeFromParent();
    if (this.next === n) this.next = null;
    this.pins();
  }
  pins() {
    this.ui.pinSet(
      this.v
        ? []
        : this.f
            .filter(n => n.p.lv === this.p.lv || n === this.next)
            .map(n => {
              n.tag = this.tag(h('span', {}, NAME[n.k].join(' ')), n.by ? h('small', {}, n.by + ' has it') : null);
              return { pos: new T.Vector3(n.p.x, n.p.y + 1.9, n.p.z), node: n.tag.node };
            }),
    );
  }
  entered() {
    this.pins();
  }
  want() {
    if (this.v) return null;
    const n = this.next;
    if (!n?.bits.length) return n?.s;
    // Straight at the nearest scrap.
    const b = n.bits.sort((a, c) => Math.hypot(a.x - this.x, a.z - this.z) - Math.hypot(c.x - this.x, c.z - this.z))[0];
    return { lv: n.p.lv, x: b.x, z: b.z, y: 0.6, gy: n.p.y, r: 0.3 };
  }
  tick(dt) {
    if ((this.fT -= dt) < 0 && this.f.length < 4) {
      this.mess();
      this.fT = this.f.length < 3 ? 0.4 : 7 / this.rush;
    }
    for (const n of [...this.f]) {
      n.t -= (dt / 70) * this.rush * (n.by ? 0.2 : 1);
      this.gauge(n.tag?.bar, n.t);
      if (n.bits.length && !n.by && this.p.lv === n.p.lv && !this.v)
        for (const b of [...n.bits])
          if (Math.hypot(b.x - this.x, b.z - this.z) < 0.75) {
            n.bits.splice(n.bits.indexOf(b), 1);
            b.o.removeFromParent();
            this.au.tone(520 + (6 - n.bits.length) * 60, 0.05, { v: 0.09 });
            this.pts += 1;
            // One pass without stopping is how the good ones do it.
            n.t0 ??= this.t;
            if (!n.bits.length) {
              const one = this.t - n.t0 < 5;
              if (one) this.pts += 6;
              this.done1(n, one ? 'One clean pass' : n.k === 'row' ? 'Row is clean' : 'Swept up');
            }
          }
      if (n.t < 0 && this.f.includes(n)) {
        this.miss(n.k === 'spill' ? 'Somebody slipped' : 'A guest noticed the mess');
        this.drop(n);
      }
    }
    const L = this.f.filter(n => !n.by),
      cost = n => (n.p.lv === this.p.lv ? 0 : 0.5) + Math.hypot(n.p.x - this.x, n.p.z - this.z) / 55 + n.t * 0.4 - (n === this.next ? 0.3 : 0),
      best = L.sort((a, b) => cost(a) - cost(b))[0];
    if (best !== this.next || this.lvl !== this.p.lv + !!this.v) {
      this.next = best;
      this.lvl = this.p.lv + !!this.v;
      this.pins();
    }
    for (const b of this.pals) {
      if (b.job && !this.f.includes(b.job)) b.job = null;
      if (!b.job) {
        b.go(b.p, 1, dt);
        if ((b.t -= dt) < 0) {
          b.job = this.f.filter(n => !n.by && n !== this.next)[0];
          b.t = 4;
          b.k = 0;
          if (b.job) ((b.job.by = b.name), this.pins());
        }
      } else if (b.go(b.job.p, 2.8, dt, 0.9) && (b.k += dt) > 2.5) {
        this.team = (this.team || 0) + 1;
        this.drop(b.job);
        b.job = null;
        b.t = 8;
      }
      b.a.play('carry', {}, true);
      rest(b.a, b.mop, 0.02);
    }
    if (this.guards || this.called) return this.task(this.guards ? 'Security is after you' : 'Get off the court');
    const n = this.next;
    this.task(
      !n ? 'Spotless. Keep an eye out' : n.bits.length ? `Walk over the litter: ${n.bits.length} left` : NAME[n.k][1],
      n && n.p.lv !== this.p.lv ? { hall: 'Lower concourse', up: 'Upper concourse', bowl: 'Down in the stands' }[n.p.lv] : '',
    );
  }
  home() {}
  close() {
    this.f.forEach(n => n.g.removeFromParent());
    this.pals.forEach(b => {
      b.end();
      b.mop.removeFromParent();
    });
    if (!this.live) this.app.poseClear();
  }
  status() {
    return `${this.count || 0} cleaned`;
  }
  result() {
    return {
      grade: this.grade(),
      lines: [
        ['Cleaned', this.count || 0],
        ['Complaints', this.bad],
        ['Best streak', this.best],
      ],
    };
  }
}
