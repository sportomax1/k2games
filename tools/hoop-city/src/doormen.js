// The people on the staff doors. They nod at a badge that fits, and turn everybody else away.
import { ROOMS } from './rooms.js';
import { FRONTS, SECTIONS, EATS } from './ring.js';
import { guard, place } from './world.js';
import { wrap, pickOne } from './shift.js';

const NO = {
  kitchen: '“Kitchen staff only. The counter is right there”',
  control: '“Employees only past this door”',
  office: '“You need an office badge for this one”',
  press: '“Press passes only, sorry”',
  club: '“Suite level is private. Pass holders only”',
  pressbox: '“Press box credentials, please. No? Then no”',
  locker: '“Players and staff only”',
  meeting: '“Team meeting. Players and coaches only”',
  dock: '“Trucks and crew only back here”',
};
const POSTS = [
  ['kitchen', 0],
  ['locker', 2],
  ['control', 3],
  ['kitchen', 4],
  ['office', 5],
  ['press', 6],
  ['locker', 8],
  ['press', 9],
  ['dock', -1],
  ['club', -2],
];
// Posted on the inner wall of the concourse, facing out. Everybody else faces the court.
const n0 = q => q.p.lv === 'hall' && q.k !== 'dock';
export class Doormen {
  constructor(w) {
    this.w = w;
    this.pass = w.app.day.suite ? { club: 2 } : {};
    this.n = {};
    this.on = [];
  }
  // Would somebody stop you at this door?
  stops(k) {
    return !!ROOMS[k]?.staff && !this.w.staffOf(k) && !this.pass[k];
  }
  // What a door offers: the way in, a chance to talk your way past, or a firm no.
  door(k, n) {
    const w = this.w,
      tried = () => (w.app.day.asked ??= {});
    return {
      label: () =>
        w.busy ? null : w.mine?.(k) || (!this.stops(k) ? `Enter ${ROOMS[k].name}` : tried()[k] ? 'Employees only' : 'Hold to talk your way in'),
      tap: () => (w.mine?.(k) ? w.home(k) : w.enter(k, n)),
      hold: () =>
        w.mine?.(k) || !this.stops(k) || tried()[k]
          ? null
          : {
              t: 0.85,
              green: 1,
              at: 0.74,
              w: 0.05,
              pose: 'talk',
              done: (p, ok) => {
                tried()[k] = 1;
                if (!ok) return this.refuse(k);
                this.pass[k] = 1;
                w.au.ok();
                w.ui.toast('“Fine. One minute, and touch nothing”', 'good');
                this.near()?.a.play('point');
              },
            },
    };
  }
  near() {
    const w = this.w;
    return this.on.sort((a, b) => Math.hypot(a.p.x - w.x, a.p.z - w.z) - Math.hypot(b.p.x - w.x, b.p.z - w.z))[0];
  }
  refuse(k) {
    const w = this.w,
      n = (this.n[k] = (this.n[k] || 0) + 1),
      g = this.near();
    w.thru = 1;
    w.vx *= -0.8;
    w.vz *= -0.8;
    if (g) {
      g.a.play('noscore');
      g.say = 1.4;
    }
    if (n === 3) return w.mark1('staff', '“Last time I’m telling you: staff only”');
    if (n > 4) {
      this.n[k] = 0;
      return w.strike('Kept trying a staff door');
    }
    w.ui.toast(NO[k], 'bad');
    w.au.bad();
  }
  tick(dt) {
    const w = this.w;
    // Only the ones close enough to see are really there.
    if (!w.v && !(this.t-- > 0)) {
      this.t = 20;
      const d = q => (q.lv === w.p.lv ? Math.hypot(q.x - w.x, q.z - w.z) : 99),
        L = POSTS.map(([k, n], i) => {
          const p =
            (this.at ??= {})[i] ||
            (this.at[i] =
              n < 0
                ? n < -1
                  ? place('up', 29.8, 12, 2.4)
                  : place('hall', 23.3, 12.3, 2.2)
                : n < 8
                  ? k === 'kitchen'
                    ? place('hall', 17, FRONTS[n], EATS.door - 1.35)
                    : place('hall', 14.5, FRONTS[n], 2)
                  : place('bowl', -0.95, 12 + (n === 8 ? -1 : 1) * 0.145 * SECTIONS, 2.1));
          return { k, i, p, d: d(p) };
        })
          .filter(q => q.d < 19)
          .sort((a, b) => a.d - b.d)
          .slice(0, 2);
      this.on = this.on.filter(g => {
        if (L.some(q => q.i === g.i)) return true;
        g.a.dispose();
        return false;
      });
      for (const q of L)
        if (!this.on.some(g => g.i === q.i)) {
          const a = guard(1 + (q.i % 4) * 8),
            yaw = n0(q) ? Math.atan2(q.p.x, q.p.z) : Math.atan2(-q.p.x, -q.p.z);
          a.at(q.p.x, q.p.z, yaw, q.p.y);
          w.m.group.add(a.root);
          this.on.push({ ...q, a, yaw });
        }
    }
    for (const g of this.on) {
      const dx = w.x - g.p.x,
        dz = w.z - g.p.z,
        by = !w.v && w.p.lv === g.p.lv && Math.hypot(dx, dz) < 4.5,
        r = g.a.root.rotation,
        dy = wrap((by ? Math.atan2(dx, dz) : g.yaw) - r.y) * Math.min(1, dt * 5);
      r.y += dy;
      g.say = (g.say || 0) - dt;
      if (by && !g.met) {
        g.met = 1;
        if (!this.stops(g.k) && w.staffOf(g.k)) {
          g.a.play('wave');
          g.say = 1.2;
          if (!this.hi) w.ui.toast(pickOne(['“Evening. Go right in”', '“Badge is good”', '“Good to see you”']));
          this.hi = 1;
        }
      }
      if (!by) g.met = 0;
      if (g.say <= 0) g.a.play('fold', {}, true);
      g.a.a.update(dt, 0, 0, dy / Math.max(dt, 0.001));
    }
  }
  end() {
    this.on.forEach(g => g.a.dispose());
    this.on = [];
  }
}
