// Everybody else at work. Whatever your job is, the other jobs are being done around you:
// posts along the floor, people crossing the concourses with a load, and visitors to the room
// you work in. They say who they are when you come close.
import { castOf } from './cast.js';
import { Body, place } from './world.js';
import { ringOf, SECTIONS, BANKS } from './ring.js';
import { detour } from './walk.js';
import { roles } from './data.js';
import { pickOne, shuffle } from './shift.js';

const NAMES = shuffle(['Rosa', 'Sam', 'Priya', 'Marcus', 'June', 'Theo', 'Lena', 'Omar', 'Kit', 'Dana', 'Felix', 'Noor', 'Gus', 'Ivy']);
const LINES = {
  photographer: ['Hold it… got it', 'Light is good tonight', 'Low angle for the dunks'],
  security: ['Eyes on section four', 'Aisles stay clear, please', 'All quiet on this side'],
  broadcaster: ['Camera three, ready', 'Tighter on the bench', 'We are back in ten'],
  hype: ['Make some noise!', 'Shirts are loaded', 'This side is louder!'],
  usher: ['Row twelve is this way', 'Watch your step', 'Tickets, please'],
  marketing: ['Sponsor read is next', 'Everybody gets a towel', 'Tag us tonight'],
  custodian: ['Careful, wet floor', 'Who eats popcorn like that?', 'Two more bins to go'],
  maintenance: ['That light again', 'Pass me the ladder', 'Fixed it. For now'],
  logistics: ['Coming through!', 'Crates for the grill', 'Mind the cart'],
  vendor: ['Popcorn! Hot popcorn!', 'Cold drinks here', 'Last pretzels'],
  operations: ['Lights at full', 'Doors are on time', 'Radio check'],
  mascot: ['*waves both arms*', '*big thumbs up*'],
  assistant: ['More towels', 'Bottles are full', 'Ice is on the way'],
  store: ['Restocking the caps', 'Medium is sold out', 'New jerseys are in'],
};
// Along the floor: where they stand, which way they look, and what they do.
const POSTS = [
  ['photographer', 16.4, 5.9, -1.9, ['lens', 'crouchwork']],
  ['security', -12.6, 9.75, 0, ['hips', 'fold', 'point']],
  ['broadcaster', 6.6, 9.8, Math.PI, ['carry']],
  ['hype', -5.6, 9.7, 0, ['jumpjoy', 'clap', 'handsup']],
  ['marketing', 12.6, 9.7, 0, ['phone', 'wave', 'talk']],
  ['maintenance', -16.6, -6.4, 1.6, ['crouchwork', 'carry']],
];
const ROUNDS = ['custodian', 'logistics', 'security', 'maintenance', 'usher', 'operations'];
const VISITS = ['maintenance', 'custodian', 'logistics', 'security', 'operations', 'marketing'];
const open = [...Array(SECTIONS).keys()].filter(q => !BANKS.some(b => Math.abs(b - q) < 1));

export class Workers {
  constructor(app, m) {
    Object.assign(this, { app, m, n: 0, acc: 0, L: [], room: null, hiT: 3 });
  }
  // Fresh faces for every shift, never a second one of you.
  cast(s) {
    this.clear();
    this.s = s;
    const role = s.role,
      k = { high: 4, med: 3, low: 1 }[this.app.q] || 3,
      w = { m: this.m };
    let id = 0;
    const add = (r, o) => {
      const c = castOf(this.app, r);
      if (r === 'photographer') c.act = 'lens';
      c.a.hush = 1e9;
      const q = { r, c, a: c.a, name: NAMES[(id++ + (this.no || 0)) % NAMES.length], t: Math.random() * 3, ...o };
      if (c.prop) this.m.group.add(c.prop);
      this.L.push(q);
      return q;
    };
    // The apron belongs to whoever works it: only stand where nobody is busy.
    for (const [r, x, z, yaw, acts] of POSTS.filter(p => p[0] !== role && p[0] !== (role === 'photographer' ? 'broadcaster' : '')).slice(0, k + 1)) {
      const q = add(r, { x, z, yaw, acts });
      q.a.at(x, z, yaw);
      this.m.group.add(q.a.root);
    }
    ROUNDS.filter(r => r !== role)
      .slice(0, k)
      .forEach((r, i) => {
        const q = add(r, { up: i % 3 === 2, v: 1.5 + i * 0.15 });
        q.b = new Body(w, q.a, this.near(q), 0);
      });
    this.no = (this.no || 0) + 3;
  }
  // Somewhere to be on their level, not far from you.
  near(q) {
    const s = this.app.act,
      i = s?.p ? ringOf(s.x, s.z).u * SECTIONS : 0,
      j = open.sort((a, b) => Math.abs(a - i) - Math.abs(b - i))[Math.floor(Math.random() * 9)];
    return q.up ? place('up', 28.4, j) : place('hall', 17.2 + Math.random() * 3.6, j);
  }
  update(dt) {
    const s = this.app.shift;
    if (this.app.mode === 'home' || !s) return void (this.L.length && this.clear());
    if (this.s !== s) this.cast(s);
    this.acc += dt;
    if (++this.n % 2) return;
    dt = this.acc;
    this.acc = 0;
    const me = this.app.act,
      pos = me?.me?.root.position,
      v = this.app.venue;
    this.visit(dt, me, v);
    if (v && !v.site) return;
    this.hiT -= dt;
    for (const q of this.L) {
      const p = q.a.root.position,
        d = pos ? Math.hypot(p.x - pos.x, p.z - pos.z) + Math.abs(p.y - pos.y) : 99;
      q.t -= dt;
      if (q.b) {
        if (q.t < 0 && !q.to) q.to = this.near(q);
        if (q.to && q.b.go(q.to, q.v, dt, 0.5)) {
          q.to = null;
          q.t = 2.5 + Math.random() * 5;
          q.do = pickOne(['crouchwork', 'talk', 'point', 'hips']);
        } else if (!q.to) q.b.go(q.b.p, 1, dt);
        if (q.c.prop) q.a.play('carry', {}, true);
        else if (!q.to && q.do) q.a.play(q.do, {}, true);
      } else {
        // On the floor they step back out of your way.
        const gone = d < 0.9;
        const tx = gone ? q.x + Math.sign(p.x - pos.x || 1) * 1.2 : q.x;
        if (Math.abs(tx - p.x) > 0.15) {
          q.a.go([[tx, q.z]], 2.2);
        } else if (!q.a.path.length) {
          q.a.yaw = q.yaw;
          if (q.t < 0) {
            q.t = 2 + Math.random() * 4;
            q.do = pickOne(q.acts);
          }
          q.a.play(q.do || q.acts[0], {}, true);
        }
        q.a.update(dt);
      }
      q.c.hold();
      if (d < 3 && this.hiT < 0 && !(q.hi > this.app.time)) this.greet(q, pos, d);
    }
  }
  greet(q, pos, d) {
    this.hiT = 5;
    const line = pickOne(LINES[q.r] || ['Good to see you']);
    // Their name and job the first time, small talk after that.
    this.app.chat.say(q.a, null, q.hi ? line : `${q.name}, ${roles[q.r].name.toLowerCase()}. ${line}`);
    q.hi = this.app.time + 22;
    q.a.hush = 1e9;
    if (d < 2.4 && !q.to && q.b) {
      q.a.face(pos.x, pos.z);
      q.a.play('wave', {}, true);
    }
  }
  // Somebody from another job drops in on the room you work in.
  visit(dt, me, v) {
    const R = this.room;
    if (R && (R.v !== v || !me?.o)) this.room = null;
    if (!v || v.site || me?.o?.exit == null || me !== this.app.shift || this.app.q === 'low') return;
    if (!this.room) {
      if ((this.vT = (this.vT ?? 5) - dt) > 0) return;
      this.vT = 16 + Math.random() * 14;
      const o = me.o,
        r = pickOne(VISITS.filter(q => q !== me.role)),
        c = castOf(this.app, r),
        a = v.actor(c.a);
      if (c.prop) v.group.add(c.prop);
      a.at(o.exit, o.box[3] + 0.3, Math.PI);
      let to = [o.exit, o.box[3] - 1.4];
      for (let i = 0; i < 12; i++) {
        const x = o.box[0] + 0.8 + Math.random() * (o.box[2] - o.box[0] - 1.6),
          z = o.box[3] - 0.7 - Math.random() * (o.box[3] - o.box[1]) * 0.4;
        if (!o.blocks.some(([bx, bz, w, h]) => Math.abs(x - bx) < w / 2 + 0.6 && Math.abs(z - bz) < h / 2 + 0.6)) {
          to = [x, z];
          break;
        }
      }
      this.room = { v, c, a, r, to, st: 'in', t: 0, name: pickOne(NAMES), out: [o.exit, o.box[3] + 0.3] };
      return;
    }
    const q = this.room,
      p = q.a.root.position;
    q.c.hold();
    if (q.st === 'work') {
      if ((q.t -= dt) < 0) q.st = 'out';
      return;
    }
    const to = q.st === 'in' ? q.to : q.out;
    if (Math.hypot(to[0] - p.x, to[1] - p.z) > 0.25) {
      q.a.go([detour(me.o.blocks, p.x, p.z, ...to)], 1.9);
      if (!q.c.prop) q.a.a.stop();
      else q.a.play('carry', {}, true);
    } else if (q.st === 'in') {
      q.st = 'work';
      q.t = 5 + Math.random() * 4;
      q.a.path = [];
      if (!q.c.prop) q.a.play('talk', {}, true);
      this.app.chat.say(q.a, null, `${q.name}, ${roles[q.r].name.toLowerCase()}. ${pickOne(LINES[q.r])}`);
    } else {
      q.c.prop?.removeFromParent();
      v.drop(q.a);
      this.room = null;
    }
  }
  clear() {
    this.L.forEach(q => {
      q.c.prop?.removeFromParent();
      q.a.dispose();
    });
    this.L = [];
    this.room = null;
    this.s = null;
  }
}
