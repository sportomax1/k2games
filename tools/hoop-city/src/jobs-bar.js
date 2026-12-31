// Behind the bar at The Baseline. Nobody gets a draft without a wristband: read the ID,
// give the right band, pour with a steady hand, and know when it is time for water.
import * as T from 'three';
import { clamp } from './anim.js';
import { h } from './ui.js';
import { Actor, npc, npcSpec } from './people.js';
import { M, add, cyl } from './venues.js';
import { Walk, detour } from './walk.js';
import { Restaurant, STOOLS, TAPS, REST_BLOCKS } from './places.js';
import { V, pickOne } from './shift.js';

const DRINK = [
  ['🍺', 'draft', 0xd8a640],
  ['🍎', 'cider', 0xc8552c],
  ['🥤', 'soda', 0x4a1c10],
  ['💧', 'water', 0xbfe3f5],
];
export const glass = c => {
  const g = new T.Group();
  add(g, cyl(0.045, 0.036, 0.15, 24), M(0xdfeef7, 0.08, 0, { transparent: true, opacity: 0.35 }), 0, 0.075, 0);
  add(g, cyl(0.04, 0.033, 0.12, 24), M(c, 0.2), 0, 0.065, 0);
  if (c === 0xd8a640) add(g, cyl(0.042, 0.04, 0.02, 24), M(0xffffff, 0.9), 0, 0.133, 0);
  g.scale.setScalar(1.3);
  return g;
};
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const date = d => `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
const back = (years, days) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  d.setDate(d.getDate() + days);
  return d;
};
// An ID card. ok: old enough, and still valid.
export const card = () => {
  const r = Math.random(),
    r2 = Math.random();
  // Close calls are the interesting ones: a birthday last week, or next month.
  const born = r < 0.3 ? back(21, 3 + Math.floor(r2 * 200)) : r < 0.5 ? back(21, -Math.floor(r2 * 200)) : back(23 + Math.floor(r2 * 30), -90),
    old = r > 0.85,
    ends = old ? back(0, -20 - Math.floor(r2 * 200)) : back(-1 - Math.floor(r2 * 4), 40);
  return { born, ends, ok: !old && born <= back(21, 0), old };
};
const CHORES = {
  pre: [
    [-5.4, -1, 'Polish the glasses', 'Spotless'],
    [-2.4, -1, 'Stock the shelves', 'Labels forward'],
    [0.6, 1, 'Slice the limes', 'Enough for the night'],
    [-3.8, 1, 'Wipe the counter', 'You can see your face in it'],
    [-0.9, -1, 'Run the taps', 'Clear and cold'],
  ],
  post: [
    [-5, 1, 'Wipe the counter', 'Clean'],
    [-1, 1, 'Wipe the counter', 'Clean'],
    [-3, -1, 'Rinse the taps', 'Done for the night'],
    [0.6, -1, 'Lock the shelves', 'Locked'],
  ],
};
export class Bartender extends Walk {
  setup() {
    const post = this.key === 'post';
    this.title = { pre: 'Set up the bar', half: 'Halftime rush', post: 'Close out' }[this.key] || 'Behind the bar';
    this.goal = post ? 'Water for the regulars, then close up.' : 'ID first, wristband, then pour. Two drinks is the limit.';
    this.target = Math.max(4, Math.round(this.dur / (this.key === 'half' ? 8 : 10)));
    this.timed = 1;
    this.venue(new Restaurant(this.app.sel.home, this.m.arena.color, this.app, 1));
    this.roam(new Actor({ ...npcSpec(2), cache: 'bartender', outfit: 'casual', top: 0x17191e, bottom: 0x17191e }), {
      x: -2.6,
      z: -6.1,
      yaw: 0,
      box: [-7.4, -7, 7.4, 3.6],
      blocks: [...REST_BLOCKS, [-2.6, -4.05, 6.4, 0.5]],
      speed: 3.9,
      cam: { h: 3.5, d: 5, f: 50, k: 0.7, cz: -5.4, ahead: 1.6, ly: 1.15, lim: [-4.4, 4], port: 1.4 },
    });
    this.C = [];
    this.seat = STOOLS.map(() => null);
    this.served = this.ids = 0;
    this.spawnT = 0.3;
    this.many = 0;
    this.seed = Math.floor(Math.random() * 60);
    STOOLS.forEach((x, i) =>
      this.spot({
        x,
        z: -5.72,
        fz: 1,
        r: 0.85,
        y: 1.9,
        i,
        first: 0.2,
        label: () => this.job(i)?.[0],
        tap: () => this.job(i)?.[1](),
      }),
    );
    TAPS.forEach((x, k) =>
      this.spot({
        x,
        z: -6.72,
        fz: -1,
        r: 0.8,
        y: 1.75,
        tap1: k,
        label: () => (this.glass == null ? `Hold to pour ${DRINK[k][1]}` : this.glass === k ? null : 'Pour it out'),
        tap: () => this.take(null),
        hold: () =>
          this.glass != null
            ? null
            : {
                t: 1.15,
                green: 1,
                at: 0.8,
                w: 0.12,
                pose: 'serve',
                // Watch the glass, not the meter: it fills in front of you, and it can run over.
                tick: (dt, p) => {
                  if (!this.pour) {
                    this.pour = glass(DRINK[k][2]);
                    this.pour.position.set(x, 1.06, -7.02);
                    this.v.group.add(this.pour);
                  }
                  this.pour.scale.set(1.25 + (p > 0.95 ? 0.2 : 0), 1.25 * clamp(p / 0.8, 0.06, 1.12), 1.25 + (p > 0.95 ? 0.2 : 0));
                  this.au.tone(260 + p * 340, 0.03, { v: 0.025 });
                },
                stop: () => {
                  this.pour?.removeFromParent();
                  this.pour = null;
                },
                done: (p, ok) => {
                  if (!ok) {
                    this.au.tone(170, 0.14, { v: 0.12 });
                    return this.ui.toast(p > 0.8 ? 'All over your hand. Pour again' : 'Half a glass. Pour again', 'bad');
                  }
                  this.au.ok();
                  this.take(k);
                },
              },
      }),
    );
    this.chores = (CHORES[this.key] || []).map(([x, s, label, yes]) => {
      const c = {
        s: this.spot({
          x,
          z: s > 0 ? -5.72 : -6.72,
          fz: s,
          r: 0.8,
          y: 1.8,
          first: -0.1,
          label: () => (c.did ? null : label),
          // Each chore is its own bit of handwork.
          tap: () =>
            this.quiz(
              /glasses|Wipe/.test(label)
                ? { k: 'mash', title: 'Round and round', label: 'Left', other: 'Right', n: 10, pose: 'desk' }
                : /limes/.test(label)
                  ? { k: 'time', title: 'Even slices', label: 'Slice', n: 4, pose: 'desk' }
                  : /taps/.test(label)
                    ? { k: 'fill', title: 'Run each tap to the line', label: 'Hold to run it', n: 2, pose: 'serve' }
                    : { k: 'seq', title: 'Everything in its place', moves: ['Top', 'Middle', 'Bottom', 'Turn'], n: 4, pose: 'serve' },
              ok => {
                if (!ok) return this.ui.toast('Not good enough for opening night', 'bad');
                c.did = 1;
                this.hit(yes, 10);
              },
            ),
        }),
      };
      return c;
    });
    this.mate({ seed: 6, top: 0x17191e, bottom: 0x17191e }, { x: 0.9, z: -6.1, yaw: 0, find: (now, m) => this.cover(now, m), idle: 'desk' });
  }
  way(x, z, fx = this.x, fz = this.z) {
    return detour(this.o.blocks, fx, fz, x, z, this.o.box);
  }
  take(k) {
    this.glass = k;
    this.carry(k == null ? null : glass(DRINK[k][2]), 0.02);
    this.act('serve', 0.3);
  }
  // Which drink is right for them: water once they have had two.
  right(c) {
    return c.had >= 2 && c.want < 2 ? 3 : c.want;
  }
  // What to do with whoever sits at stool i.
  job(i) {
    const c = this.seat[i];
    if (!c?.sat || c.by) return null;
    if (c.st === 'id')
      return [
        'Check their ID',
        () => {
          const q = c.card;
          c.a.play('ticket');
          this.quiz(
            {
              k: 'pick',
              title: 'Can they have a draft?',
              t: 14,
              card: [
                ['Born', date(q.born)],
                ['Card valid to', date(q.ends)],
                ['Tonight', date(new Date())],
              ],
              opts: ['Over-21 band', 'Soft drinks band'],
              ans: q.ok ? 0 : 1,
            },
            ok => {
              if (!this.C.includes(c)) return;
              this.ids++;
              ok
                ? this.hit(q.ok ? 'Good to go. Band on' : q.old ? 'That card has expired. Good eye' : 'Not 21 yet. Good eye', 9)
                : this.miss(q.ok ? 'They were old enough' : 'That one should not have a draft');
              c.band = q.ok ? 1 : 2;
              c.want = q.ok ? Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 2);
              c.st = 'order';
              c.p = 1;
              this.pins();
            },
          );
        },
      ];
    if (c.st === 'order' && this.glass != null)
      return [
        `Hand over the ${DRINK[this.glass][1]}`,
        () => {
          const k = this.glass,
            r = this.right(c);
          this.take(null);
          if (k !== r) {
            c.p -= 0.25;
            return this.miss(c.had >= 2 && k < 2 ? 'They have had enough: water' : `They asked for ${DRINK[c.want][1]}`);
          }
          this.served++;
          this.hit(r === 3 && c.want < 2 ? 'Water instead. Good call' : pickOne(['Cheers!', 'Enjoy', 'Perfect pour']), 10 + Math.round(c.p * 7));
          this.enjoy(c, k);
        },
      ];
    return null;
  }
  enjoy(c, k) {
    c.st = 'drink';
    c.a.play('drink');
    if (k < 2) c.had++;
    c.cup = glass(DRINK[k][2]);
    c.cup.position.set(STOOLS[c.i], 1.1, -4.82);
    this.v.group.add(c.cup);
    this.pins();
    this.after(5 + Math.random() * 5, () => {
      c.cup?.removeFromParent();
      c.cup = null;
      if (!this.C.includes(c)) return;
      // Some stay for another. After two it had better be water.
      if (c.rounds++ < 2 && Math.random() < 0.6 && this.key !== 'post') {
        c.st = 'order';
        c.p = 1;
        c.want = c.band === 1 ? Math.floor(Math.random() * 2) : 2;
        c.a.play('wave');
        this.pins();
      } else this.bye(c);
    });
  }
  arrive() {
    const i = this.seat.findIndex(c => !c);
    if (i < 0) return;
    const a = this.v.actor(npc(this.seed++ * 5 + 700)),
      post = this.key === 'post',
      c = { a, i, st: 'id', p: 1, had: post ? 2 : 0, rounds: 0, card: card(), want: 0, band: 0 };
    if (post) Object.assign(c, { st: 'order', band: 1, want: Math.random() < 0.6 ? 0 : 3 });
    a.at(4, 4.4, Math.PI);
    this.seat[i] = c;
    this.C.push(c);
    this.walk(
      c,
      [
        [3.4, -2.6],
        [STOOLS[i], -3.5],
      ],
      () => {
        a.at(STOOLS[i], -4.05, Math.PI, 0.24);
        a.a.seated = true;
        a.a.seat = 0.5;
        c.sat = 1;
        a.play('talk');
        this.pins();
      },
    );
  }
  walk(c, L, done) {
    c.a.a.stop();
    c.a.go(L, 2.4, done);
  }
  bye(c, cross) {
    this.seat[c.i] = null;
    this.C = this.C.filter(q => q !== c);
    c.cup?.removeFromParent();
    const a = c.a;
    a.a.seated = false;
    a.at(STOOLS[c.i], -3.5, 0, 0);
    a.play(cross ? 'dejected' : 'wave');
    this.after(0.7, () =>
      this.walk(
        c,
        [
          [3.4, -2.6],
          [4, 4.6],
        ],
        () => this.v?.drop(a),
      ),
    );
    this.pins();
  }
  cover(now, m) {
    const c = this.C.filter(
      q => q.sat && !q.by && ['id', 'order'].includes(q.st) && q.p < (now ? 1 : 0.6) && Math.abs(STOOLS[q.i] - this.x) > 1.3,
    ).sort((a, b) => a.p - b.p)[0];
    if (!c) return null;
    c.by = m.name;
    this.pins();
    const k = c.st === 'id' ? 2 : this.right(c);
    return {
      ok: () => this.C.includes(c) && c.by,
      off: () => ((c.by = null), this.pins()),
      steps: [
        { x: TAPS[k], z: -6.6, t: 1.6, act: 'serve', do: () => m.carry(glass(DRINK[k][2])) },
        {
          x: STOOLS[c.i],
          z: -5.75,
          fz: 1,
          t: 0.7,
          act: 'serve',
          do: () => {
            m.helped();
            c.by = null;
            c.band ||= 2;
            this.enjoy(c, k);
          },
        },
      ],
    };
  }
  pins() {
    this.ui.pinSet(
      this.C.filter(c => c.sat && c.st !== 'drink').map(c => {
        c.tag = this.tag(
          h('b', {}, c.st === 'id' ? '🪪' : DRINK[c.want][0]),
          h('small', {}, c.by ? c.by + ' has it' : c.st === 'id' ? 'New guest' : c.had ? `${c.had} so far` : c.band === 1 ? '21+' : 'Soft drinks'),
        );
        return { pos: () => V.copy(c.a.root.position).setY(1.95), node: c.tag.node };
      }),
    );
  }
  want() {
    const c = this.next;
    if (this.glass != null) {
      const q = this.C.filter(q => q.sat && !q.by && q.st === 'order' && this.right(q) === this.glass).sort((a, b) => a.p - b.p)[0];
      if (q) return this.spots[q.i];
      return this.spots.find(s => s.tap1 != null && s.tap1 !== this.glass);
    }
    if (!c) return this.chores.find(q => !q.did)?.s;
    return c.st === 'id' ? this.spots[c.i] : this.spots.find(s => s.tap1 === this.right(c));
  }
  run(dt) {
    const every = { pre: 11, half: 3.8, post: 12 }[this.key] || 7;
    if ((this.spawnT -= dt) < 0) {
      this.arrive();
      // A rush arrives together: two straight away, then a steady line.
      this.spawnT = this.key === 'half' && !this.many++ ? 0.6 : every / this.rush / this.app.vibe.here;
    }
    for (const c of [...this.C]) {
      if (!c.sat || c.st === 'drink' || c.by || (this.qm && c === this.next)) continue;
      c.p -= (dt / (this.key === 'half' ? 26 : 32)) * this.rush;
      this.gauge(c.tag?.bar, c.p);
      if (c.p < 0) {
        this.miss('They gave up and left');
        this.bye(c, 1);
      }
    }
    this.next = this.C.filter(c => c.sat && !c.by && c.st !== 'drink').sort((a, b) => a.p - b.p)[0];
    const c = this.next;
    this.task(
      this.glass != null
        ? `Hand over the ${DRINK[this.glass][1]}`
        : !c
          ? this.chores.some(q => !q.did)
            ? 'Get the bar ready'
            : 'All served'
          : c.st === 'id'
            ? 'Check the new guest’s ID'
            : this.right(c) !== c.want
              ? 'They have had two: pour water'
              : `Pour ${DRINK[c.want][1]}`,
      this.tipJar ? `$${this.tipJar} in tips` : 'Two drinks is the limit',
    );
  }
  status() {
    return `${this.served} served`;
  }
  result() {
    return {
      grade: this.grade(),
      lines: [
        ['Drinks served', this.served],
        ['IDs checked', this.ids],
        ['Mistakes', this.bad],
        ['Best streak', this.best],
      ],
    };
  }
}
