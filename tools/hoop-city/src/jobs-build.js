// Jobs that use the whole building: maintenance, the intern, and the business office.
import * as T from 'three';
import { h } from './ui.js';
import { Actor, npc, coachSpec, npcSpec } from './people.js';
import { M, rbox, add, cyl, glow } from './venues.js';
import { label } from './station.js';
import { DEPT, Office } from './office.js';
import { Walk, Floor } from './walk.js';
import { World, Body, place, conduct, exitOf, VIA, WAYS } from './world.js';
import { ringOf, SECTIONS, BANKS, PORTS, FRONTS, GATE, SKY, EATS } from './ring.js';
import { PLACES, SHOPS } from './concourse.js';
import { mop } from './jobs-crew.js';
import { pickOne, letter, shuffle } from './shift.js';
import { clamp } from './anim.js';
import { roles } from './data.js';
import { makeShift } from './roles.js';
import { GAMES, isDown, breakGame, mendGame } from './arcade.js';

const steel = () => M(0xc9ced6, 0.25, 0.9);
// ================= MAINTENANCE ======================================================
export const GEAR = [
  ['🔧', 'Wrench'],
  ['🧹', 'Mop'],
  ['💡', 'Bulb'],
  ['⚡', 'Tester'],
];
const tool = k => {
  const g = new T.Group();
  if (k === 1) return mop();
  if (k === 0) {
    add(g, rbox(0.05, 0.4, 0.03, 0.01), steel(), 0, 0.05, 0.06, 0, 0, 0.7);
    add(g, new T.TorusGeometry(0.055, 0.02, 10, 24, 4.6), steel(), -0.15, 0.2, 0.06);
  } else if (k === 2) {
    add(g, new T.SphereGeometry(0.07, 26, 18), glow(0xfff1c8, 2.4), 0, 0.16, 0.05);
    add(g, cyl(0.03, 0.03, 0.08, 18), steel(), 0, 0.07, 0.05);
  } else {
    add(g, rbox(0.14, 0.22, 0.06, 0.02), M(0xf2c21a, 0.5), 0, 0.1, 0.06);
    add(g, rbox(0.1, 0.07, 0.01, 0.004), glow(0x4ef08a, 1.6), 0, 0.15, 0.095);
  }
  return g;
};
// name, tool, how it is fixed, where it can be
const JOBS = {
  esc: ['Escalator stopped', 0, 'turn'],
  spill: ['Spill on the concourse', 1, 'wipe'],
  seat: ['Broken seat', 0, 'turn'],
  bulb: ['Light is out', 2, 'screw'],
  up: ['Upper deck seat', 0, 'turn'],
  door: ['Doorway sign is dead', 3, 'test'],
  led: ['Courtside board is down', 3, 'test'],
  rim: ['Rim is loose', 0, 'turn'],
  game: ['Arcade machine down', 3, 'open'],
};
export class Maintenance extends World {
  setup() {
    if (!this.live) this.app.poseIdle();
    this.title = 'Fix the building';
    this.goal = 'Follow the arrow. Pick the right tool, then fix it.';
    this.target = Math.max(3, Math.round(this.dur / 17));
    this.timed = 1;
    const a = new Actor({ ...npcSpec(2), cache: 'maint', top: 0xe58a2b, bottom: 0x2b3950, cap: 0xe58a2b, outfit: 'casual' });
    this.out(a, place('hall', 15.6, 4.6));
    this.tl = 0;
    this.carry(tool(0));
    this.f = [];
    this.fT = 0.2;
    this.no = 0;
    this.pal = new Body(
      this,
      new Actor({ ...npcSpec(3), cache: 'maint2', top: 0xe58a2b, bottom: 0x2b3950, outfit: 'casual' }),
      place('hall', 16.4, 7),
    );
    this.pal.name = pickOne(['Sam', 'Rosa', 'Kai', 'Priya']);
  }
  controls() {
    const c = super.controls();
    if (this.sub) return c;
    c.choices ??= GEAR.map(([icon, l], i) => ({ icon, label: l, on: i === this.tl }));
    if (this.pal && !this.pal.job && this.f.length > 1) c.slots.skill = `Radio ${this.pal.name}`;
    return c;
  }
  choice(i) {
    if (super.choice(i) || this.work || i > 3) return;
    this.tl = i;
    this.au.click();
    this.carry(tool(i));
  }
  down(s) {
    if (s !== 'skill') return super.down(s);
    const L = this.f.filter(q => !q.by && !q.room && q !== this.next);
    if (this.pal.job || !L.length) return;
    this.pal.job = L.sort((a, b) => a.t - b.t)[0];
    this.pal.job.by = this.pal.name;
    this.pal.k = 0;
    this.act('phone', 0.7);
    this.ui.toast(`${this.pal.name}: “On my way”`, 'good');
    this.pins();
  }
  // Somewhere new to go, never too far round from where you are.
  fault() {
    const A = this.m.arena,
      u = ringOf(this.x, this.z).u * SECTIONS,
      by = (L, o) => shuffle(L).sort((p, q) => Math.abs(wr(p - u)) - Math.abs(wr(q - u)))[Math.min(L.length - 1, o)],
      wr = d => ((d + SECTIONS * 1.5) % SECTIONS) - SECTIONS / 2,
      order = (this.order ??= shuffle(['spill', 'game', 'esc', 'seat', 'bulb', 'up', 'door', 'led', ...(this.live ? ['seat'] : ['rim'])])),
      k = order[this.no++ % order.length],
      n = { k, t: 1, n: 0, by: null };
    let lv = 'hall',
      o = 16,
      i = 0,
      d = 0,
      y = 1.3;
    const g = (n.g = new T.Group());
    if (k === 'esc') {
      i = by(BANKS, 0);
      n.esc = A.esc.find(q => q.i === i);
      if (!n.esc.on) return;
      n.esc.on = false;
      o = 23.2;
    } else if (k === 'spill') {
      i = by(
        [...Array(SECTIONS).keys()].filter(q => !BANKS.some(b => Math.abs(b - q) < 1)),
        1,
      );
      o = 16.8;
      const m = add(g, new T.CircleGeometry(0.75, 40), M(0x7a4a22, 0.05, 0.1, { transparent: true, opacity: 0.75 }), 0, 0.02, 0, -Math.PI / 2);
      m.scale.set(1.25, 0.8, 1);
      n.wet = m;
      y = 0.7;
    } else if (k === 'seat' || k === 'up') {
      lv = k === 'up' ? 'up' : 'bowl';
      i = by(
        [...Array(SECTIONS).keys()].filter(q => !BANKS.includes(q)),
        2,
      );
      o = k === 'up' ? 15.2 : 5.1;
      d = 0.5;
      add(g, rbox(0.46, 0.07, 0.42, 0.03), M(this.m.arena.color, 0.6), 0, 0.3, 0.1, 0.5, 0.3, 0.4);
    } else if (k === 'bulb') {
      i = by(PORTS, 0) + 0.55;
      o = 14.2;
      n.lamp = add(g, new T.SphereGeometry(0.1, 24, 16), M(0x3a3f47, 0.4), 0, 2.4, 0);
      add(g, cyl(0.02, 0.02, 0.5, 8), M(0x20252d, 0.5), 0, 2.7, 0);
      for (const x of [-0.2, 0.2]) add(g, rbox(0.04, 1.3, 0.04, 0.01), M(0xd8a640, 0.5), x, 0.65, 0.3);
      for (let q = 0; q < 4; q++) add(g, rbox(0.4, 0.03, 0.08, 0.01), M(0xd8a640, 0.5), 0, 0.25 + q * 0.3, 0.3);
      y = 1.6;
    } else if (k === 'door') {
      i = by(PORTS, 1) + 0.02;
      o = 14;
      add(g, rbox(0.4, 0.55, 0.14, 0.02), M(0x4a5563, 0.5, 0.4), 0, 1.2, 0);
    } else if (k === 'led') {
      lv = 'bowl';
      i = by([7.5, 8.5, 9.5, 14.5, 15.5, 3.5, 20.5, 4.5], 0);
      o = -0.9;
      add(g, rbox(0.4, 0.3, 0.3, 0.02), M(0x4a5563, 0.5, 0.4), 0, 0.15, 0.2);
    }
    if (k === 'game') {
      // Inside the arcade: the way there is through its door, and the machine has its own spot.
      if (this.f.some(q => q.room)) return;
      n.room = 'arcade';
      n.game = pickOne(GAMES.map((_, q) => q).filter(q => !isDown(this.app, q)));
      breakGame(this.app, n.game);
      o = 14.9;
      i = FRONTS[SHOPS.findIndex(q => q.to === 'arcade')];
    }
    let p = place(lv, o, i, d);
    if (k === 'rim') lv = 'bowl';
    if (k === 'rim') p = { lv: 'bowl', x: this.x > 0 ? 12.2 : -12.2, y: 0, z: 0.6 };
    if (!n.room && this.f.some(q => q.p.lv === p.lv && Math.hypot(q.p.x - p.x, q.p.z - p.z) < 3)) {
      if (n.esc) n.esc.on = true;
      return;
    }
    n.p = p;
    n.lv = lv;
    g.position.set(p.x, p.y, p.z);
    g.lookAt(p.x * 2, p.y, p.z * 2);
    this.m.group.add(g);
    const [name, tl, how] = JOBS[k];
    if (!n.room)
      n.s = this.spot({
        lv,
        x: p.x,
        z: p.z,
        gy: p.y,
        r: k === 'spill' ? 1.3 : 1.2,
        y,
        first: 0.2,
        label: () =>
          n.by
            ? null
            : this.tl !== tl
              ? null
              : { turn: ['Hold to loosen', 'Hold to tighten'][n.n], wipe: 'Hold to mop', screw: 'Hold to screw it in', test: 'Trace the fault' }[how],
        tap: () => {
          // Probe along the wires until the meter jumps, then hold it there.
          this.ask({ k: 'aim', title: 'Follow the short: hold the probe on it', icon: '⚡', hold: 1.4, pose: 'serve' }, ok => {
            if (!this.f.includes(n)) return;
            ok ? this.fixed(n) : this.ui.toast('Lost the signal. Try again', 'bad');
          });
        },
        hold: () => {
          if (how === 'test') return null;
          if (how === 'wipe')
            return {
              t: 2.2,
              pose: 'crouchwork',
              tick: (dt, q) => n.wet.scale.set(1.25 * (1 - q), 0.8 * (1 - q), 1),
              stop: () => n.wet.scale.set(1.25, 0.8, 1),
              done: () => this.fixed(n),
            };
          return {
            t: how === 'screw' ? 1.5 : 1.1,
            green: 1,
            at: how === 'screw' ? 0.84 : n.n ? 0.86 : 0.7,
            w: 0.11,
            pose: how === 'screw' ? 'serve' : 'crouchwork',
            tick: (dt, q) => {
              const c = Math.floor(q * 7);
              if (c !== this.clk) this.au.click();
              this.clk = c;
            },
            done: (q, ok) => {
              if (!ok) return this.ui.toast(q > 0.8 ? 'Too far, ease off' : 'Not far enough', 'bad');
              if (how === 'turn' && ++n.n < 2) return this.au.ok();
              this.fixed(n);
            },
          };
        },
      });
    n.name = name;
    n.tool = tl;
    this.f.push(n);
    this.pins();
    return 1;
  }
  fixed(n, pal) {
    if (!this.f.includes(n)) return;
    if (pal) this.team = (this.team || 0) + 1;
    else {
      // Fixed before anybody noticed is the best kind of fixed.
      const early = n.t > 0.8;
      if (early) this.pts += 6;
      this.hit(n.k === 'esc' ? 'Escalator running again' : early ? 'Fixed before anyone noticed' : 'Fixed', 11 + Math.round(n.t * 8));
    }
    this.drop(n);
  }
  // A machine in the arcade is running again (arcade.js).
  mended(i) {
    const n = this.f.find(q => q.game === i);
    if (n) this.fixed(n);
    else this.happy('Working again');
  }
  drop(n) {
    this.f = this.f.filter(q => q !== n);
    if (n.s) this.unspot(n.s);
    if (n.room) mendGame(this.app, n.game);
    if (n.esc) n.esc.on = true;
    if (this.pal?.job === n) this.pal.job = null;
    n.g.removeFromParent();
    this.pins();
  }
  pins() {
    this.ui.pinSet(
      this.v
        ? this.f
            .filter(n => n.room === this.room)
            .map(n => {
              const q = GAMES[n.game];
              n.tag = this.tag(h('span', {}, `${GEAR[n.tool][0]} ${q.name}`));
              return { pos: new T.Vector3(q.x, 2.5, q.z), node: n.tag.node };
            })
        : this.f
            .filter(n => n.lv === this.p.lv || n === this.next)
            .map(n => {
              n.tag = this.tag(h('span', {}, `${GEAR[n.tool][0]} ${n.name}`), n.by ? h('small', {}, n.by + ' has it') : null);
              return { pos: new T.Vector3(n.p.x, n.p.y + 1.9, n.p.z), node: n.tag.node };
            }),
    );
  }
  entered() {
    this.pins();
  }
  want() {
    const n = this.next;
    if (n?.room) return this.room === n.room ? this.spots.find(q => q.game === n.game) : this.toward(n.room);
    return this.v ? null : n?.s;
  }
  tick(dt) {
    if ((this.fT -= dt) < 0 && this.f.length < 3) {
      this.fault();
      this.fT = this.f.length < 2 ? 0.5 : 9 / this.rush;
    }
    for (const n of [...this.f]) {
      n.t -= (dt / 62) * this.rush * (n.by ? 0.3 : 1);
      this.gauge(n.tag?.bar, n.t);
      if (n.t < 0) {
        this.miss(`${n.name}: a guest complained`);
        this.drop(n);
      }
    }
    // Stay on one job until it is done, unless something else is far more urgent.
    const L = this.f.filter(n => !n.by),
      cost = n => (n.lv === this.p.lv ? 0 : 0.35) + Math.hypot(n.p.x - this.x, n.p.z - this.z) / 60 + n.t * 0.5 - (n === this.next ? 0.3 : 0),
      best = L.sort((a, b) => cost(a) - cost(b))[0];
    if (best !== this.next || this.lvl !== this.p.lv + !!this.v) {
      this.next = best;
      this.lvl = this.p.lv + !!this.v;
      this.pins();
    }
    const pal = this.pal;
    if (pal.job) {
      if (pal.go(pal.job.p, 3.4, dt, 0.8)) {
        pal.a.play('crouchwork', {}, true);
        if ((pal.k += dt) > 4) this.fixed(pal.job, 1);
      }
    } else pal.go(pal.p, 1, dt);
    const n = this.next;
    if (this.guards || this.called) return this.task(this.guards ? 'Security is after you' : 'Get off the court');
    this.task(
      n
        ? this.tl !== n.tool
          ? `Take the ${GEAR[n.tool][1].toLowerCase()}`
          : this.v && n.room !== this.room
            ? 'Head back out'
            : n.name
        : 'All quiet',
      n?.room
        ? this.room === n.room
          ? `Open up ${GAMES[n.game].name}`
          : 'In the arcade, lower concourse'
        : n && !this.v
          ? { hall: 'On the concourse', up: 'Upper level, take the escalator', bowl: 'Down in the bowl' }[n.lv]
          : '',
    );
  }
  home() {}
  close() {
    this.m.arena.esc.forEach(e => (e.on = true));
    this.f.forEach(n => n.g.removeFromParent());
    this.pal.end();
    if (!this.live) this.app.poseClear();
  }
  status() {
    return `${this.good} fixed`;
  }
  result() {
    return {
      grade: this.grade(),
      lines: [
        ['Repairs', this.good],
        ['Complaints', this.bad],
        ['Best streak', this.best],
      ],
    };
  }
}

// ================= INTERN ===========================================================
// Walk up to any area, do its job for a bit, move on. Variety is the whole grade.
const DOOR = {
  kitchen: ['concessions'],
  store: ['store'],
  gate: ['security'],
  restaurant: ['bartender'],
  dock: ['logistics'],
  control: ['operations', 'maintenance', 'custodian'],
  office: ['cfo', 'marketing', 'gm'],
  pressbox: ['jumbotron', 'broadcaster', 'replay'],
  lot: ['parking', 'tickets'],
};
// Areas in the bowl: ring depth and section, or a place on the floor.
const AREA = {
  player: { x: -10.6, z: -8.6 },
  coach: { x: -5.4, z: -8.5 },
  assistant: { x: -14.4, z: -8.4 },
  clock: { x: -1.6, z: -8.3 },
  stats: { x: 1.8, z: -8.3 },
  referee: { x: 5.6, z: -8.5 },
  photographer: { x: 15.2, z: 4 },
  cheer: { x: -15.2, z: 4 },
  mascot: { x: 8, z: 8.8 },
  hype: { x: -8, z: 8.8 },
  dj: { x: 14.8, z: -7.6 },
  band: { o: 1.6, i: 0 },
  usher: { o: 12.1, i: 6 },
  vendor: { o: 12.1, i: 0 },
  scout: { x: 5.4, z: 8.8 },
  fan: { o: 3.4, i: 4 },
};
const door1 = to => {
  const q = PLACES.find(p => p.to === (VIA[to] || to));
  return place(q.lv, q.lv === 'hall' ? 23.5 : SKY.lim - 0.2, q.i);
};
export class Intern extends World {
  get dur() {
    return Math.max(240, this.app.opt.shift * 3);
  }
  get allowed() {
    return false;
  }
  setup() {
    if (!this.live) this.app.poseIdle();
    this.title = 'Intern';
    this.goal = 'Walk up to any area and pitch in. Try as many as you can.';
    this.target = 5;
    const K = this.m.arena.color;
    this.out(new Actor({ ...npcSpec(8), cache: 'intern', top: 0xffc72c, bottom: 0x2b3950, cap: K, outfit: 'casual' }), { lv: 'bowl', x: 0, z: 8.9 });
    this.log = [];
    this.areas = [];
    const ok = r => roles[r].phases[this.key];
    for (const r in AREA) {
      if (!ok(r)) continue;
      const a = AREA[r],
        p = a.o == null ? { lv: 'bowl', x: a.x, z: a.z, y: 0 } : place('bowl', a.o, a.i);
      const s = this.spot({
        lv: 'bowl',
        x: p.x,
        z: p.z,
        gy: p.y,
        r: 1.25,
        y: 1.9,
        first: 0.15,
        label: () => (this.tried(r) ? null : `Help out: ${roles[r].name}`),
        tap: () => this.pitch(r),
      });
      this.areas.push({ r, s });
    }
    SHOP.forEach(([to, n, side]) => {
      const p = n < 0 ? place('hall', 23.5, GATE.i) : n > 19 ? door1(to) : place('hall', to === 'kitchen' ? 17.2 : 14.9, FRONTS[n], side);
      for (const r of DOOR[to].filter(ok)) this.areas.push({ r, to, s: { lv: p.lv, x: p.x, z: p.z, gy: p.y, y: 2.1, r: 1.5 } });
    });
    this.pins();
  }
  tried(r) {
    return this.log.some(l => l.r === r);
  }
  // Doors put you to work first; once you have done what is behind one, it is just a door.
  mine(to) {
    const r = DOOR[to]?.find(q => roles[q].phases[this.key] && !this.tried(q));
    return (this.door = r) ? `Help out: ${roles[r].name}` : null;
  }
  home() {
    if (this.door) this.pitch(this.door);
  }
  async pitch(r) {
    if (this.busy || this.guards || this.dur - this.t < 8) return;
    this.busy = 1;
    this.frozen = 1;
    this.au.ok();
    await this.app.cut(() => {
      if (this.v && !this.gone) {
        const w = WAYS.find(q => q.to === (VIA[this.room] || this.room));
        this.step0(place(w.lv, w.lv === 'hall' ? 23.2 : SKY.lim - 0.6, w.i));
      }
      this.busy = 0;
      if (this.gone || this.app.shift !== this) return;
      this.away2 = { p: { ...this.p }, yaw: this.me.yaw };
      this.walkers.forEach(b => b.end());
      this.walkers = [];
      if (this.ballIn || this.fly) this.dropBall();
      this.sat = null;
      this.show(false);
      this.ui.pinSet([]);
      this.note && (this.note.style.display = 'none');
      const s = makeShift(this.app, r, this.key);
      s.internOf = this;
      s.role = r;
      this.app.shift = s;
      s.setup();
      exitOf(s);
      s.t = 0;
      this.now = r;
      this.ui.toast(s.goal || 'Pitch in');
      this.ui.root.classList.toggle('venue', !!s.v);
    });
  }
  show(v) {
    for (const o of [this.me.root, this.arrow, this.disc, this.comp, this.load]) if (o) o.visible = v;
    this.m.arena.inner.visible = true;
  }
  // A stint is over: write it down and carry on walking.
  async back(s) {
    const r = s.result() || { grade: 60 };
    conduct(r, s.trouble);
    const g = Math.round(clamp(r.grade, 0, 100));
    // Finished on foot: carry on from right where you are standing.
    if (s instanceof Floor && !s.v && !s.booth && Math.abs(s.x) < 16)
      this.away2 = { p: { lv: 'bowl', x: s.x, z: Math.max(-8.4, s.z), row: null }, yaw: s.me.yaw };
    await this.app.cut(() => {
      if (this.app.shift !== s) return;
      s.end();
      s.hands?.dispose();
      s.hands = null;
      s.note?.remove();
      this.app.showVenue(null);
      this.app.meter(null);
      this.au.stopLoop();
      this.app.match.rep = null;
      this.app.shakeOff?.();
      this.app.shift = this;
      this.ui.root.classList.remove('venue');
      if (!this.live) this.app.poseIdle();
      this.t += s.t;
      // Popping in and straight out again is not trying it.
      const real = s.t > 12 || s.fin;
      if (real) this.log.push({ r: s.role, g });
      // A department you have not seen yet teaches you the most.
      if (real && this.log.filter(l => roles[l.r].group === roles[s.role].group).length === 1) {
        this.pts += 15;
        this.ui.big('New department', `${roles[s.role].group}`, 1400);
      }
      this.show(true);
      this.frozen = 0;
      this.note && (this.note.style.display = '');
      this.step0(this.away2.p, this.away2.yaw);
      if (s.trouble.out) return void (this.fin = true);
      if (!real) this.ui.toast('Too quick to count: stay a little longer');
      else g >= 45 ? this.hit(`${roles[s.role].name}: ${letter(g)}`, 12) : this.miss(`${roles[s.role].name}: ${letter(g)}`);
      this.pins();
    });
  }
  pins() {
    this.lvl = this.p.lv + !!this.v;
    this.ui.pinSet(
      this.v
        ? []
        : this.areas
            .filter(
              a => !this.tried(a.r) && a.s.lv === this.p.lv && (a.to ? DOOR[a.to].find(q => roles[q].phases[this.key] && !this.tried(q)) === a.r : 1),
            )
            .map(a => ({
              pos: new T.Vector3(a.s.x, a.s.gy + (a.to ? 2.9 : 2.2), a.s.z),
              node: h('div.order.area', {}, h('b', {}, roles[a.r].icon)),
            })),
    );
  }
  want() {
    const g = this.goal3;
    return this.v ? this.toward(VIA[g?.to] ? g.to : 'hall') : g?.s;
  }
  tick() {
    if (this.lvl !== this.p.lv + !!this.v) this.pins();
    // Point at the nearest thing not yet tried, with a nudge towards other levels.
    const last = this.log.at(-1),
      L = this.areas.filter(a => !this.tried(a.r)),
      far = a =>
        Math.hypot(a.s.x - this.x, a.s.z - this.z) +
        (a.s.lv === this.p.lv ? 0 : 14) +
        (last && !!AREA[last.r] === !!AREA[a.r] ? 12 : 0) -
        (a === this.goal3 ? 4 : 0);
    this.goal3 = L.sort((a, b) => far(a) - far(b))[0];
    if (this.guards || this.called) return this.task(this.guards ? 'Security is after you' : 'Get off the court');
    this.task(
      this.goal3 ? `Next door: ${roles[this.goal3.r].name}` : 'You have tried everything',
      `${this.log.length} area${this.log.length === 1 ? '' : 's'} tried. Any order you like`,
    );
  }
  close() {
    if (!this.live) this.app.poseClear();
  }
  status() {
    return `${this.log.length} of ${this.target} areas`;
  }
  result() {
    const L = this.log,
      groups = new Set(L.map(l => roles[l.r].group)).size,
      avg = L.length ? L.reduce((a, l) => a + l.g, 0) / L.length : 0;
    return {
      grade: L.length ? Math.min(1, L.length / this.target) * 55 + Math.min(1, groups / 3) * 15 + avg * 0.33 : 0,
      lines: [['Areas tried', L.length], ['Departments', groups], ...L.map(l => [roles[l.r].name, letter(l.g)])],
    };
  }
}
const SHOP = [
  ['kitchen', 0, EATS.door],
  ['store', 1, 2.55],
  ['gate', -1, 0],
  ['control', 3, 0],
  ['office', 5, 0],
  ['pressbox', 22, 0],
  ['lot', -1, 0],
  ['restaurant', 21, 0],
  ['dock', 24, 0],
];

// ================= CFO ==============================================================
// Four desks, four markets. Price too high and nobody buys; too low and you give it away.
const NEWS = [
  ['tickets', 1.4, '🔥 The team is on a run: everyone wants a seat'],
  ['tickets', 0.7, '📺 Tonight is free on TV: fewer walk-ups'],
  ['food', 1.45, '🥶 Cold night: people want hot food'],
  ['food', 0.68, '🌮 Taco trucks are parked outside'],
  ['parking', 1.4, '🚇 The subway is down: everyone is driving'],
  ['parking', 0.68, '🌧️ Rain: people are staying in'],
  ['merch', 1.45, '🌟 Your star just made the All-Star team'],
  ['merch', 0.7, '🏷️ Knock-off shirts are on sale down the street'],
];
export class CFO extends Walk {
  setup() {
    this.title = 'Business office';
    this.goal = 'Walk desk to desk. Set prices to match demand and keep the shelves full.';
    this.target = Math.max(4, Math.round(this.dur / 13));
    this.timed = 1;
    const v = this.venue(new Office(this.app.sel.home, this.m.arena.color, w => this.app.tvSet(w)));
    this.roam(new Actor(coachSpec(1, 0x26324a)), {
      x: 0,
      z: -1,
      box: [-6, -2.85, 6, 1.6],
      speed: 4.8,
      cam: { h: 3.5, d: 5.4, f: 50, k: 0.5, cz: -1.4, ahead: 2.6, ly: 2.3, lim: [-3.2, 3.2], port: 1.5 },
    });
    const old = this.app.day.econ || {};
    this.D = DEPT.map((d, i) => {
      const o = {
        ...d,
        i2: i,
        icon: d.i,
        mul: 1,
        want: 1,
        // Yesterday's prices are never quite right for tonight.
        price: Math.round((d.fair * (old[d.k] || [1.45, 0.65, 0.7, 1.4][i])) / d.step) * d.step,
        stock: d.cap * [0.8, 0.45, 0.8, 0.4][i],
        sold: 0,
        eff: 0,
        rate: 0,
        way: 0,
        hist: [],
      };
      o.s = this.spot({ x: v.desks[i].x, z: -2.75, fz: -1, r: 1.35, y: 2.6, d: o, label: () => 'Raise the price', tap: () => this.set(o, 1) });
      const a = v.actor(npc(60 + i * 4, { top: d.c }));
      a.at(v.desks[i].x - 0.95, -4.4, 0.25);
      a.play(i % 2 ? 'fold' : 'talk');
      return o;
    });
    this.money = 0;
    this.best$ = 0;
    this.mood = 0.75;
    this.nT = 7;
    this.newsN = shuffle(NEWS);
    this.pT = 0;
    this.hot = null;
  }
  get desk() {
    return this.at?.d;
  }
  second() {
    return this.desk ? 'Lower the price' : null;
  }
  second2() {
    if (this.desk) this.set(this.desk, -1);
  }
  extra() {
    const d = this.desk;
    return d && !d.way && d.stock < d.cap * 0.75 ? { skill: ['food', 'merch'].includes(d.k) ? 'Order stock' : 'Open more ' + d.unit } : {};
  }
  other(s) {
    const d = this.desk;
    if (s !== 'skill' || !d || d.way || d.stock >= d.cap * 0.75) return;
    d.way = 7;
    this.money -= d.cap * 0.3 * d.cost * 0.5;
    this.act('phone', 0.9);
    this.au.tone(700, 0.08, { v: 0.1 });
    this.ui.toast(`${d.n}: order placed, seven seconds away`, 'good');
  }
  set(d, k) {
    d.price = clamp(d.price + k * d.step, d.step, d.fair * 3);
    this.act('desk', 0.35);
    this.au.click();
  }
  // Straight-line demand: the best price sits halfway between cost and the point nobody pays.
  ideal(d) {
    return (d.fair * 2 * d.mul ** 0.8 + d.cost) / 2 - d.cost / 2;
  }
  demand(d, p = d.price) {
    const top = this.ideal(d) * 2 - d.cost;
    return Math.max(0, 1 - p / top) * 2 * d.mul * d.w[this.key];
  }
  run(dt) {
    let eff = 0;
    for (const d of this.D) {
      const base = d.cap / 45,
        want = this.demand(d) * base,
        n = Math.min(d.stock, want * dt),
        id = this.ideal(d),
        top = this.demand(d, id) * (id - d.cost),
        got = this.demand(d) * (d.price - d.cost);
      d.stock -= n;
      d.sold += n;
      d.rate += (want - d.rate) * Math.min(1, dt * 2);
      this.money += n * (d.price - d.cost);
      this.best$ += (top * base * dt) / 1;
      d.off = d.price / id - 1;
      const out = d.stock < 1;
      d.eff = out ? 0 : clamp(got / Math.max(top, 0.01));
      eff += d.eff / 4;
      if (d.way && (d.way -= dt) <= 0) {
        d.way = 0;
        d.stock = Math.min(d.cap, d.stock + d.cap * 0.6);
        this.hit(`${d.n}: delivery is in`, 8);
      }
      if (out && !d.dry) {
        d.dry = 1;
        this.miss(`${d.n} sold out`);
      } else if (!out) d.dry = 0;
      // Hold a price that is right for the moment and it counts, once per change in the market.
      d.good = Math.abs(d.off) < 0.13 && !out ? (d.good || 0) + dt : 0;
      if (d.good > 1.6 && !d.paid) {
        d.paid = 1;
        // Reading the news before the line forms is the real skill.
        const fast = d.newsAt != null && this.t - d.newsAt < 7;
        d.newsAt = null;
        this.hit(fast ? `${d.n}: ahead of the market` : `${d.n}: right price`, fast ? 20 : 12);
        this.au.cash();
      }
    }
    this.effT = (this.effT || 0) + eff * dt;
    const pricey = this.D.reduce((a, d) => a + Math.max(0, d.off), 0) / 4;
    this.mood = clamp(this.mood + (0.85 - pricey * 1.3 - this.D.filter(d => d.dry).length * 0.15 - this.mood) * dt * 0.12);
    // The market moves.
    if ((this.nT -= dt * this.rush) < 0 && this.newsN.length) {
      const [k, m, t] = this.newsN.pop(),
        d = this.D.find(q => q.k === k);
      this.nT = 11;
      if (d.mul === 1) {
        d.mul = m;
        d.paid = 0;
        d.news = t;
        d.newsAt = this.t;
        this.ui.toast(t);
        this.au.tone(m > 1 ? 740 : 420, 0.14, { v: 0.12 });
        this.after(20, () => {
          d.mul = 1;
          d.paid = 0;
          d.news = null;
        });
      }
    }
    if ((this.pT -= dt) < 0) {
      this.pT = 0.2;
      this.D.forEach(d => this.draw(d));
    }
    const low = this.D.filter(d => d.stock < d.cap * 0.22 && !d.way)[0],
      bad = [...this.D].sort((a, b) => Math.abs(b.off) - Math.abs(a.off))[0];
    this.aim = low || (Math.abs(bad.off) > 0.13 ? bad : null);
    const a = this.aim;
    this.task(
      !a
        ? 'Prices are right. Watch the market'
        : a === low
          ? `${a.n} is running low: order more`
          : a.off > 0
            ? `${a.n}: price is too high, buyers are leaving`
            : `${a.n}: price is too low, the line is out the door`,
      `Profit $${Math.round(this.money).toLocaleString('en-US')}`,
    );
  }
  draw(d) {
    const { p, st } = this.v.desks[d.i2],
      x = p.x,
      W = p.c.width,
      H = p.c.height,
      k = d.stock / d.cap,
      q = clamp(d.rate / (d.cap / 45) / 2);
    d.hist.push(q);
    if (d.hist.length > 48) d.hist.shift();
    x.fillStyle = '#0d1420';
    x.fillRect(0, 0, W, H);
    x.fillStyle = '#' + d.c.toString(16).padStart(6, '0');
    x.fillRect(0, 0, W, H * 0.19);
    label(x, `${d.icon} ${d.n.toUpperCase()}`, W / 2, H * 0.105, H * 0.13, '#fff');
    label(x, '$' + d.price, W * 0.27, H * 0.41, H * 0.3, '#fff');
    label(
      x,
      d.off > 0.13 ? 'TOO HIGH' : d.off < -0.13 ? 'TOO LOW' : 'GOOD PRICE',
      W * 0.27,
      H * 0.62,
      H * 0.095,
      Math.abs(d.off) > 0.13 ? '#ff8a5c' : '#4ee08a',
    );
    // demand over the last few seconds
    x.strokeStyle = '#ffd34d';
    x.lineWidth = 4;
    x.beginPath();
    d.hist.forEach((v, i) => x[i ? 'lineTo' : 'moveTo'](W * 0.52 + (i / 47) * W * 0.44, H * 0.58 - v * H * 0.32));
    x.stroke();
    label(x, 'DEMAND', W * 0.74, H * 0.66, H * 0.075, '#9fb0c4');
    x.fillStyle = '#263243';
    x.fillRect(W * 0.05, H * 0.76, W * 0.9, H * 0.09);
    x.fillStyle = k < 0.22 ? '#ff5a4a' : '#4ea8ff';
    x.fillRect(W * 0.05, H * 0.76, W * 0.9 * clamp(k), H * 0.09);
    label(
      x,
      d.way ? `Delivery in ${Math.ceil(d.way)}` : `${Math.round(d.stock)} ${d.unit} left`,
      W / 2,
      H * 0.92,
      H * 0.09,
      d.way ? '#ffd34d' : '#cfd8e4',
    );
    p.t.needsUpdate = true;
    st.forEach((m, i) => (m.visible = i < Math.ceil(k * 6)));
  }
  want() {
    return this.aim && this.desk !== this.aim ? this.aim.s : null;
  }
  status() {
    return `Fans ${Math.round(this.mood * 100)}% happy`;
  }
  result() {
    const e = (this.effT || 0) / Math.max(1, this.t),
      day = this.app.day;
    // Tonight's prices follow you to the counter and the store.
    day.econ = Object.fromEntries(this.D.map(d => [d.k, clamp(d.price / d.fair, 0.4, 2.2)]));
    return {
      grade: clamp((e - 0.35) / 0.55) * 72 + clamp((this.mood - 0.3) / 0.45) * 28 - this.bad * 5,
      lines: [
        ['Profit', '$' + Math.round(this.money).toLocaleString('en-US')],
        ['Share of the best possible', Math.round(e * 100) + '%'],
        ['Happy fans', Math.round(this.mood * 100) + '%'],
        ['Right calls', this.good],
        ['Sell-outs', this.bad],
      ],
    };
  }
}
