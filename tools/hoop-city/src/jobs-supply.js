// Logistics: crates in from the trucks, out to every stand in the building. Load the hand
// truck at the dock, take the elevator, unload. After the game it all comes back empty.
import * as T from 'three';
import { h } from './ui.js';
import { Actor, npcSpec } from './people.js';
import { castOf } from './cast.js';
import { World, Body, place } from './world.js';
import { PLACES, KIOSKS, STANDS } from './concourse.js';
import { GOODS, PALLET, crate, truck } from './places.js';
import { SKY, FRONTS, EATS } from './ring.js';
import { shuffle } from './shift.js';

const DOCK = PLACES.find(p => p.to === 'dock').i;
// Everywhere that needs stock: what it takes, and where you unload.
const NEED = { pop: [0], grill: [0, 1], scoops: [0], bar: [1], merch: [2], paint: [3], signs: [3], info: [3], kids: [2] };
const TO = [
  ...KIOSKS.filter(s => NEED[s.k]).map(s => ({ name: s.name, k: NEED[s.k], at: ['hall', 22.5, s.i, 1.5] })),
  ...STANDS.filter(s => NEED[s.k]).map(s => ({ name: s.name, k: NEED[s.k], at: ['up', SKY.lim - 0.5, s.i, 1.6] })),
  { name: 'HOOP CITY EATS', k: [0, 1], at: ['hall', 17.3, FRONTS[0], EATS.d] },
  { name: 'TEAM STORE', k: [2], at: ['hall', 15.2, FRONTS[1], 0.6] },
  { name: 'CORNER GRILL', k: [0, 1], at: ['hall', 17.3, FRONTS[4], EATS.d] },
  { name: 'THE BASELINE', k: [1, 0], at: ['up', SKY.lim - 0.5, 6, 1.9] },
];
const nice = s => s.toLowerCase().replace(/(^|\s|-)\S/g, c => c.toUpperCase());
export class Logistics extends World {
  setup() {
    if (!this.live) this.app.poseIdle();
    const post = (this.post = this.key === 'post');
    this.title = post ? 'Collect the empties' : 'Restock run';
    this.goal = post ? 'Pick up empty crates and bring them back to the dock.' : 'Load the right crate, take the elevator, unload.';
    this.target = Math.max(2, Math.round(this.dur / 26));
    this.timed = 1;
    this.out(castOf(this.app, 'logistics').a, place('hall', 23, DOCK));
    this.o.speed *= 1.3;
    this.f = [];
    this.on = [];
    this.fT = 0;
    this.no = Math.floor(Math.random() * 9);
    this.tk = truck();
    this.carry(this.tk);
    // Loading and unloading inside the dock.
    GOODS.forEach(([, n], k) =>
      this.spot({
        rm: 'dock',
        x: PALLET[k],
        z: -3.3,
        r: 1.2,
        y: 1.8,
        k,
        first: 0.4,
        label: () => (post || this.on.length > 2 ? null : `Hold to load ${n.toLowerCase()}`),
        hold: () => ({ t: 0.75, pose: 'crouchwork', done: () => this.add1(k) }),
      }),
    );
    this.sOut = this.spot({
      rm: 'dock',
      x: 4.9,
      z: 0.4,
      r: 1.3,
      y: 1.6,
      first: 0.4,
      label: () => (this.on.length ? (post ? 'Hold to unload the empties' : 'Put it all back') : null),
      tap: () => ((this.on = []), this.stack()),
      hold: () =>
        post
          ? {
              t: 1,
              pose: 'crouchwork',
              done: () => {
                this.on.forEach(() => this.hit('Back at the dock', 14));
                this.runs = (this.runs || 0) + this.on.length;
                this.on = [];
                this.stack();
              },
            }
          : null,
    });
    // Two more movers with crates of their own.
    this.pals = [0, 1].map(i => {
      const b = new Body(
        this,
        new Actor({ ...npcSpec(1 + i * 5), cache: 'mover' + i, outfit: 'casual', top: 0xe08a1e, bottom: 0x2b3950 }),
        place('hall', 21, DOCK, i ? 5 : -6),
      );
      b.box = crate(i + 1, 0.85);
      this.m.group.add(b.box);
      b.wait = 5 + i * 9;
      return b;
    });
    for (let i = 0; i < 3; i++) this.order();
    if (!post) {
      this.goRoom('dock', 24, 'hall');
      this.x = 0;
      this.z = 1.4;
      this.thru = 0;
    }
  }
  add1(k) {
    this.on.push(k);
    this.row = 0;
    this.stack();
    this.au.tone(200, 0.08, { v: 0.14 });
    if (this.on.length < 2 || this.sub) return;
    // Each slip teaches you something: the next try needs less.
    this.ask({ k: 'steer', title: 'Tip it back and find the balance', hold: Math.max(0.7, 1.6 - (this.slip || 0) * 0.35) }, ok => {
      if (ok) return this.ui.toast('Loaded and level', 'good');
      this.slip = (this.slip || 0) + 1;
      this.on.pop();
      this.stack();
      this.au.boom();
      this.ui.toast('One slid off the top', 'bad');
    });
  }
  stack() {
    this.cr?.removeFromParent();
    this.cr = new T.Group();
    this.on.forEach((k, i) => {
      const c = crate(k, 0.95);
      c.position.set(0, 0.24 + i * 0.35, 0.3);
      this.cr.add(c);
    });
    this.tk.add(this.cr);
  }
  order() {
    const L = shuffle(TO).filter(q => !this.f.some(f => f.q === q)),
      // Every other one is upstairs.
      q = L.find(q => (q.at[0] === 'up') === !!(this.no % 2)) || L[0];
    const p = place(...q.at),
      k = q.k[this.no++ % q.k.length],
      n = { q, k, p, t: 1 };
    n.s = this.spot({
      lv: q.at[0],
      x: p.x,
      z: p.z,
      gy: p.y,
      r: 1.6,
      y: 1.9,
      first: 0.6,
      label: () =>
        n.by
          ? null
          : this.post
            ? this.on.length < 3
              ? 'Hold to load the empties'
              : null
            : this.on.includes(k)
              ? `Hold to unload ${GOODS[k][1].toLowerCase()}`
              : null,
      hold: () => ({
        t: 1.1,
        pose: 'crouchwork',
        done: () => {
          if (this.post) (this.on.push(k), this.hit('On the truck', 5));
          else this.on.splice(this.on.indexOf(k), 1);
          this.stack();
          this.runs = (this.runs || 0) + (this.post ? 0 : 1);
          // Three stands off one load, no trip back: that is a route.
          this.row = this.post ? 0 : (this.row || 0) + 1;
          if (this.row === 3) {
            this.pts += 18;
            this.ui.big('Full route', 'Three stops on one load', 1200);
          }
          this.post || this.hit(`${nice(q.name)} is stocked`, 16 + Math.round(n.t * 10));
          this.drop(n);
        },
      }),
    });
    n.g = new T.Group();
    n.g.position.set(p.x, p.y, p.z);
    if (this.post) {
      const c = crate(k);
      c.position.set(0.6, 0.18, 0);
      n.g.add(c);
    }
    this.m.group.add(n.g);
    this.f.push(n);
    this.pins();
  }
  drop(n) {
    this.f = this.f.filter(q => q !== n);
    this.unspot(n.s);
    n.g.removeFromParent();
    if (this.next === n) this.next = null;
    this.pins();
  }
  pins() {
    this.ui.pinSet([
      ...(this.v
        ? []
        : this.f
            .filter(n => n.q.at[0] === this.p.lv)
            .map(n => {
              n.tag = this.tag(h('span', {}, `${this.post ? '♻️' : GOODS[n.k][0]} ${nice(n.q.name)}`), n.by ? h('small', {}, n.by) : null);
              return { pos: new T.Vector3(n.p.x, n.p.y + 2.4, n.p.z), node: n.tag.node };
            })),
    ]);
  }
  entered() {
    this.pins();
  }
  // No loaded hand trucks on the escalators.
  place(dt, ox, oz) {
    const was = { ...this.p };
    super.place(dt, ox, oz);
    if (this.v || this.p.lv !== 'ramp' || !this.on.length) return;
    this.p = was;
    this.x = ox;
    this.z = oz;
    this.vx *= -0.4;
    this.vz *= -0.4;
    if (this.t > (this.told || 0)) this.ui.toast('Too heavy for the escalator: take the elevator', 'bad');
    this.told = this.t + 4;
  }
  // The elevator buttons light up the floor you need.
  floor1() {
    const lv = this.goal4?.lv;
    return lv === 'up' ? 1 : lv ? 0 : -1;
  }
  // An order nobody has loaded for yet.
  missing() {
    const on = [...this.on];
    return this.f.find(f => {
      if (f.by) return false;
      const i = on.indexOf(f.k);
      if (i >= 0) on.splice(i, 1);
      return i < 0;
    });
  }
  want() {
    const n = this.next,
      full = this.on.length > 2 || (this.on.length && !this.f.some(f => !f.by)),
      // At the dock, load for every order you can carry before heading out.
      more = !this.post && this.room === 'dock' && this.on.length < 3 && this.missing(),
      toDock = this.post ? full : more || (n && !this.on.includes(n.k));
    this.goal4 = toDock ? { lv: 'hall' } : n?.s;
    if (this.room === 'dock' && toDock) return this.post ? this.sOut : this.spots.find(s => s.rm === 'dock' && s.k === (more || n).k);
    if (this.v) return this.room === 'car' ? this.spots.find(s => s.rm === 'car') : this.toward('hall');
    const g = this.goal4;
    if (!g) return null;
    if (g.lv !== this.p.lv) {
      const d = s => Math.hypot(s.x - this.x, s.z - this.z);
      return this.spots.filter(s => s.lift && s.lv === this.p.lv).sort((a, b) => d(a) - d(b))[0];
    }
    return toDock ? this.toward('dock') : g;
  }
  tick(dt) {
    if ((this.fT -= dt) < 0 && this.f.length < 3) {
      this.order();
      this.fT = 8 / this.rush;
    }
    for (const n of [...this.f]) {
      n.t -= (dt / 95) * this.rush * (n.by ? 0.2 : 1);
      this.gauge(n.tag?.bar, n.t);
      if (n.t < 0) {
        this.miss(`${nice(n.q.name)} ran out`);
        this.drop(n);
      }
    }
    // Do whatever is already on the truck first.
    const L = this.f.filter(n => !n.by),
      cost = n =>
        (this.on.includes(n.k) ? -2 : 0) +
        (n.q.at[0] === this.p.lv ? 0 : 0.4) +
        Math.hypot(n.p.x - this.x, n.p.z - this.z) / 70 +
        n.t * 0.4 -
        (n === this.next ? 0.3 : 0);
    this.next = L.sort((a, b) => cost(a) - cost(b))[0];
    if (this.lvl !== this.p.lv + !!this.v) {
      this.lvl = this.p.lv + !!this.v;
      this.pins();
    }
    this.pals.forEach(b => this.pal(b, dt));
    if (this.load === this.tk) {
      const y = this.me.root.rotation.y;
      this.tk.position.set(this.x + Math.sin(y) * 0.42, this.o.y || 0, this.z + Math.cos(y) * 0.42);
      this.tk.rotation.y = y;
      this.tk.visible = !this.sat;
    } else if (!this.load) this.carry(this.tk);
    if (this.guards || this.called) return this.task(this.guards ? 'Security is after you' : 'Get off the court');
    const n = this.next,
      has = n && this.on.includes(n.k),
      g = this.goal4;
    this.task(
      this.ride1
        ? this.ride1.go
          ? 'Going...'
          : this.ride1.at === this.floor1() && this.ride1.k
            ? 'Roll it out'
            : `Press ${this.floor1() === 1 ? '2: upper concourse' : '1: lower concourse'}`
        : this.post
          ? this.on.length > 2
            ? 'Back to the dock with these'
            : n
              ? `Empties at ${nice(n.q.name)}`
              : 'All clear'
          : !n
            ? 'Every stand is stocked'
            : has
              ? `Deliver to ${nice(n.q.name)}`
              : `Load ${GOODS[n.k][1].toLowerCase()} for ${nice(n.q.name)}`,
      g && !this.v && g.lv !== this.p.lv ? 'Take the elevator' : `${this.on.length} of 3 on the truck`,
    );
  }
  pal(b, dt) {
    if (b.job && !this.f.includes(b.job)) b.job = null;
    if (!b.job) {
      b.go(b.p, 1, dt);
      if ((b.wait -= dt) < 0) {
        b.job = this.f.filter(n => !n.by && n !== this.next && !this.on.includes(n.k))[0];
        b.wait = 5;
        if (b.job) ((b.job.by = 'A mover has it'), this.pins());
      }
    } else if (b.go(b.job.p, 3, dt, 1)) {
      this.team = (this.team || 0) + 1;
      this.drop(b.job);
      b.job = null;
      b.wait = 9;
    }
    b.a.play('carry', {}, true);
    const r = b.a.root,
      y = r.rotation.y;
    b.box.position.set(r.position.x + Math.sin(y) * 0.42, r.position.y + 1.12, r.position.z + Math.cos(y) * 0.42);
    b.box.rotation.y = y;
  }
  home() {}
  close() {
    this.f.forEach(n => n.g.removeFromParent());
    this.pals.forEach(b => {
      b.end();
      b.box.removeFromParent();
    });
    if (!this.live) this.app.poseClear();
  }
  status() {
    return `${this.runs || 0} delivered`;
  }
  result() {
    return {
      grade: this.grade(),
      lines: [
        [this.post ? 'Crates returned' : 'Deliveries', this.runs || 0],
        ['Ran out', this.bad],
        ['Best streak', this.best],
      ],
    };
  }
}
