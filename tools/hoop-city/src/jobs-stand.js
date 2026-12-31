// Concession stand and team store: run the floor, carry orders, serve people.
import * as T from 'three';
import { h } from './ui.js';
import { Actor, npc, npcSpec } from './people.js';
import { stand } from './eats.js';
import { few } from './crowd.js';
import { FOOD, M, rbox, add, cyl } from './venues.js';
import { V, pickOne } from './shift.js';
import { Walk } from './walk.js';

const PRICE = { burger: 11, nachos: 9, fries: 6, icecream: 5, popcorn: 6, hotdog: 7, soda: 4, pretzel: 5 };
const NAME = {
  burger: 'burger',
  nachos: 'nachos',
  fries: 'fries',
  icecream: 'ice cream',
  popcorn: 'popcorn',
  hotdog: 'hot dog',
  soda: 'soda',
  pretzel: 'pretzel',
};
const ICON = { burger: '🍔', nachos: '🧀', fries: '🍟', icecream: '🍦', popcorn: '🍿', hotdog: '🌭', soda: '🥤', pretzel: '🥨' };
const MANY = ['nachos', 'fries', 'popcorn', 'soda', 'icecream'];
const LAYER = ['Put down a bun', 'Add the patty', 'Add cheese', 'Add lettuce and tomato', 'Close the burger'];
// What the business office charges tonight. See jobs-office.js.
const rate = (app, k) => app.day?.econ?.[k] || 1;

const COOK = new T.Color(0x3c1c10);
export class Concessions extends Walk {
  setup() {
    const rush = (this.busy = this.key === 'half');
    this.title = rush ? 'Halftime rush' : 'Concession stand';
    this.goal = 'Load your tray, then run it to the right customer.';
    this.target = rush ? 9 : 7;
    const v = this.venue(stand(this.app.sel.home, this.m.arena.color)),
      g = v.group;
    this.price = Object.fromEntries(Object.entries(PRICE).map(([k, p]) => [k, Math.max(1, Math.round(p * rate(this.app, 'food')))]));
    v.prices(this.price);
    const tv = this.app.tvSet(1.5);
    tv.position.set(-1.9, 2.75, -0.7);
    const tv2 = this.app.tvSet(1.5);
    tv2.position.set(1.9, 2.75, -0.7);
    g.add(tv, tv2);
    this.trash = new T.Group();
    add(this.trash, cyl(0.24, 0.2, 0.7, 30), M(0x2f6b45, 0.6), 0, 0.35, 0);
    add(this.trash, cyl(0.25, 0.25, 0.05, 30), M(0x1c2027, 0.5), 0, 0.72, 0);
    this.trash.position.set(2.1, 0, 3.75);
    g.add(this.trash);
    const me = new Actor({ ...npcSpec(6), cache: 'chef', top: this.m.arena.color, bottom: 0x1c2027, cap: this.m.arena.color, outfit: 'casual' });
    this.roam(me, {
      x: 0,
      z: 1,
      box: [-3.7, 0.32, 3.7, 3.6],
      blocks: [
        [0, 2.1, 2.7, 0.8],
        [2.1, 3.75, 0.4, 0.4],
      ],
      speed: 4,
      cam: { h: 3.7, d: 5, f: 52, k: 0.5, cz: 1.4, ly: 1, ahead: 2.6, lim: [-1.7, 1.7], port: 1.45 },
    });
    this.tray = [];
    this.trayM = new T.Group();
    add(this.trayM, rbox(0.52, 0.02, 0.34, 0.009), M(this.m.arena.color, 0.5));
    this.items = new T.Group();
    this.trayM.add(this.items);
    this.carry(this.trayM, 0.02);
    this.pops = 4;
    this.rev = 0;
    this.seed = Math.floor(Math.random() * 60);
    this.slots = [-3.3, -1.5, 0.3, 2.1].map((x, i) => ({ x, c: null, t: i * 1.4 }));
    this.slots.forEach(s =>
      this.spot({
        x: s.x,
        z: 0.3,
        fz: -1.2,
        r: 0.85,
        y: 2.05,
        s,
        first: 0.1,
        label: () => (s.c?.ready && this.match2(s.c).length ? 'Serve' : null),
        tap: () => this.serve(s),
      }),
    );
    const st = (id, x, z, y, label, o) => (this[id] = this.spot({ x, z, fx: Math.sign(x) * 0.8, y, r: 0.95, label, ...o }));
    const room = () => this.tray.length < 4;
    // Burgers: grill one side, flip, grill the other, then build it up.
    this.pats = [0, 1].map(i => {
      const m = add(
        v.griddle,
        cyl(0.075, 0.075, 0.024, 30),
        new T.MeshStandardMaterial({ color: 0xb0574e, roughness: 0.6 }),
        -0.36 + i * 0.27,
        0.125,
        0,
      );
      m.visible = false;
      return { m, s: 0, d: 0 };
    });
    this.bun = 0;
    this.sBur = this.spot({
      x: -0.75,
      z: 2.1,
      r: 1.3,
      y: 1.7,
      label: () => {
        const [k, q] = this.grillJob();
        return k === 'burnt'
          ? 'Scrape off the burnt patty'
          : k === 'flip'
            ? 'Flip the patty'
            : k === 'build'
              ? this.bun < 4 || room()
                ? LAYER[this.bun]
                : null
              : k === 'drop'
                ? 'Grill a patty'
                : null;
      },
      tap: () => this.grill(),
    });
    // Nachos: chips, warm cheese, jalapeños.
    this.nac = 0;
    this.sNac = this.spot({
      x: 0.75,
      z: 2.1,
      r: 1.3,
      y: 1.8,
      label: () => (this.nac === 0 ? 'Scoop chips' : this.nac === 1 ? 'Hold to pump cheese' : room() ? 'Add jalapeños' : null),
      tap: () => {
        this.act('serve', 0.4);
        this.au.click();
        if (this.nac) {
          this.nac = 0;
          v.dish.clear();
          return this.put('nachos');
        }
        this.nac = 1;
        v.dish.add(FOOD.nachos(0, 0));
      },
      hold: () =>
        this.nac !== 1
          ? null
          : {
              t: 1.4,
              green: 1,
              w: 0.13,
              tick: (dt, p) => {
                v.pump.position.y = 0.39 - Math.abs(Math.sin(p * 9)) * 0.05;
                const q = Math.floor(p * 8);
                if (q !== this.nq) {
                  this.nq = q;
                  v.dish.clear();
                  v.dish.add(FOOD.nachos(Math.min(1.15, p * 1.2), 0));
                }
              },
              stop: () => (v.pump.position.y = 0.39),
              done: (p, ok) => {
                if (ok) return (this.nac = 2);
                v.dish.clear();
                v.dish.add(FOOD.nachos(0, 0));
                this.ui.toast(p > 0.9 ? 'Cheese everywhere, start again' : 'More cheese than that', 'bad');
              },
            },
    });
    // Fries: down into the oil, up when golden.
    this.fr = { s: 0, d: 0, n: 2 };
    st('sDog', -3.65, 1.85, 1.45, () => (room() ? (this.cooked() ? 'Take hot dog' : 'Turn the grill') : null), { tap: () => this.dog() });
    st('sPop', -3.65, 0.6, 2.0, () => (!this.pops ? 'Scoop a new batch' : room() ? 'Take popcorn' : null), {
      tap: () => {
        this.pops--;
        this.put('popcorn');
      },
      hold: () =>
        this.pops
          ? null
          : {
              t: 1.6,
              pose: 'crouchwork',
              tick: () => (v.popping = true),
              stop: () => (v.popping = false),
              done: () => ((this.pops = 5), this.ui.toast('Fresh batch', 'good')),
            },
    });
    st('sSoda', 3.65, 0.6, 1.9, () => (room() ? 'Hold to pour' : null), {
      hold: () => ({
        t: 1.5,
        green: 1,
        w: 0.13,
        tick: (dt, p) => {
          v.stream.visible = true;
          v.setCup(p * 1.12);
          if (Math.random() < dt * 9) this.au.pour();
        },
        stop: () => {
          v.stream.visible = false;
          v.setCup(0);
        },
        done: (p, ok) => (ok ? this.put('soda') : this.ui.toast(p > 0.9 ? 'Overflowed, pour again' : 'Half empty, pour again', 'bad')),
      }),
    });
    st(
      'sFry',
      -3.65,
      3.1,
      1.75,
      () => {
        const f = this.fr;
        return f.s
          ? f.d < 0.7
            ? null
            : f.d > 1.35
              ? 'Dump the burnt fries'
              : 'Lift the basket'
          : f.n
            ? room()
              ? 'Take fries'
              : null
            : 'Drop the fries';
      },
      {
        tap: () => {
          const f = this.fr;
          this.act('serve', 0.4);
          if (!f.s) {
            if (f.n) return (f.n--, this.put('fries'));
            f.s = 1;
            f.d = 0;
            return this.au.sizzle();
          }
          f.s = 0;
          if (f.d > 1.35) return this.miss('Burnt fries');
          f.n = 3;
          this.ui.toast('Golden: three portions', 'good');
        },
      },
    );
    st('sIce', 3.65, 3.1, 1.95, () => (room() ? 'Hold to swirl' : null), {
      hold: () => ({
        t: 1.3,
        green: 1,
        w: 0.12,
        tick: (dt, p) => {
          const q = Math.floor(p * 9);
          if (q === this.iq) return;
          this.iq = q;
          v.cone.clear();
          v.cone.add(FOOD.icecream(Math.min(1, p * 1.15)));
        },
        stop: () => v.cone.clear(),
        done: (p, ok) => (ok ? this.put('icecream') : this.ui.toast(p > 0.9 ? 'It toppled over' : 'Too small, try again', 'bad')),
      }),
    });
    st('sPre', 3.65, 1.85, 1.8, () => (room() ? 'Take pretzel' : null), { tap: () => this.put('pretzel') });
    this.sBin = this.spot({
      x: 2.1,
      z: 3.3,
      fz: 0.6,
      y: 1,
      r: 0.75,
      label: () => (this.tray.length ? 'Bin the tray' : null),
      tap: () => ((this.tray = []), this.show(), this.au.click()),
    });
    v.setCup(0);
    this.src = {
      popcorn: this.sPop,
      hotdog: this.sDog,
      soda: this.sSoda,
      pretzel: this.sPre,
      burger: this.sBur,
      nachos: this.sNac,
      fries: this.sFry,
      icecream: this.sIce,
    };
    // Everybody else on the concourse, going by behind the line.
    for (let i = 0; i < few(this.app, 6); i++) {
      const a = v.actor(npc(200 + i * 3)),
        z = -4.4 - (i % 4) * 0.75,
        pace = 1.15 + (i % 3) * 0.15,
        walk = s =>
          a.go(
            [[s > 0 ? 11 : -6.9, z]],
            pace,
            () => a.play(pickOne(['phone', 'talk', 'drink'])) && this.after(1 + Math.random() * 4, () => (a.a.stop(), walk(-s))),
          );
      a.at(-6 + i * 3, z, i % 2 ? Math.PI / 2 : -Math.PI / 2);
      walk(i % 2 ? 1 : -1);
    }
    this.mate({ top: this.m.arena.color, bottom: 0x1c2027, cap: 0xffffff }, { x: 2.4, z: 1.2, find: (now, m) => this.cover(now, m) });
  }
  // Round the island, not through it.
  way(x, z, fx = this.x, fz = this.z) {
    const hit = (ax, az, bx, bz) => {
      for (let i = 1; i < 12; i++) {
        const u = i / 12,
          px = ax + (bx - ax) * u,
          pz = az + (bz - az) * u;
        if (Math.abs(px) < 1.62 && Math.abs(pz - 2.1) < 0.66) return 1;
      }
      return 0;
    };
    // The island itself is a workplace: stop at its edge.
    if (Math.abs(x) < 1.4 && Math.abs(z - 2.1) < 0.45) z = fz > 2.1 ? 2.85 : 1.35;
    if (!hit(fx, fz, x, z)) return [x, z];
    let best = [x, z],
      m = 99;
    for (const cx of [-1.75, 1.75])
      for (const cz of [1.3, 2.9]) {
        const d = Math.hypot(cx - fx, cz - fz) + Math.hypot(cx - x, cz - z) + (hit(cx, cz, x, z) ? 4 : 0);
        if (d < m && Math.hypot(cx - fx, cz - fz) > 0.25 && !hit(fx, fz, cx, cz)) {
          m = d;
          best = [cx, cz];
        }
      }
    return best;
  }
  // The most urgent thing to do at the griddle.
  grillJob() {
    const P = this.pats,
      by = f => P.find(f);
    let q;
    if ((q = by(p => p.s && p.d > 1.35))) return ['burnt', q];
    if ((q = by(p => p.s === 1 && p.d > 0.7))) return ['flip', q];
    if (this.bun > 1) return ['build'];
    if ((q = by(p => p.s === 2 && p.d > 0.7))) return ['build', q];
    if ((q = by(p => !p.s))) return ['drop', q];
    return ['wait'];
  }
  grill() {
    const [k, q] = this.grillJob();
    this.act('serve', 0.35);
    if (k === 'burnt') {
      q.s = 0;
      return this.miss('Burnt patty');
    }
    if (k === 'drop' || k === 'flip') {
      q.s = k === 'drop' ? 1 : 2;
      q.d = 0;
      q.hop = k === 'flip' ? 1 : 0;
      return this.au.sizzle();
    }
    if (k !== 'build') return;
    this.au.click();
    if (this.bun === 1) q.s = 0;
    this.bun++;
    this.v.build.clear();
    if (this.bun < 5) return this.v.build.add(FOOD.burger(this.bun));
    this.bun = 0;
    this.put('burger');
  }
  // What a coworker does: take the calmest order, collect it, serve it.
  cover(now, m) {
    const L = this.slots.filter(s => s.c?.ready && !s.c.by && !this.match2(s.c).length).sort((a, b) => b.c.p - a.c.p);
    if (!L.length || (!now && this.slots.filter(s => s.c?.ready).length < 2)) return null;
    const s = now ? L.at(-1) : L[0],
      c = s.c,
      need = [...new Set(c.o.filter(q => !q[1]).map(q => q[0]))],
      at = this.src,
      tray = new T.Group();
    add(tray, rbox(0.52, 0.02, 0.34, 0.009), M(0xe7e9ec, 0.5));
    c.by = m.name;
    this.pins();
    return {
      ok: () => s.c === c && c.ready,
      off: () => ((c.by = null), this.pins()),
      steps: [
        ...need.map((k, i) => ({
          x: at[k].x,
          z: at[k].z,
          fx: at[k].fx,
          fz: 0,
          r: k === 'burger' || k === 'nachos' ? 0.85 : 0.3,
          t: { burger: 4, nachos: 2.4, soda: 1.7, popcorn: 1.7, fries: 2, icecream: 1.6 }[k] || 1.1,
          do: () => {
            if (k === 'hotdog') this.v.dogs.reduce((a, b) => (b.d > a.d ? b : a)).d = 0;
            const f = FOOD[k](1);
            f.position.set(-0.15 + i * 0.16, 0.012, 0);
            tray.add(f);
            if (!i) m.carry(tray, 0.02);
          },
        })),
        {
          x: s.x,
          z: 0.55,
          fz: -1,
          t: 0.8,
          do: () => {
            c.o.forEach(q => (q[1] = 1));
            this.rev += c.o.reduce((a, q) => a + this.price[q[0]], 0);
            m.helped();
            this.au.cash();
            this.leave(s, 'wave');
          },
        },
      ],
    };
  }
  cooked() {
    return this.v.dogs.some(d => d.d > 0.8 && d.d < 1.3);
  }
  dog() {
    const d = this.v.dogs.reduce((a, b) => (b.d > a.d ? b : a));
    this.act('serve', 0.4);
    if (d.d > 1.3) {
      d.d = 0;
      return this.miss('Burnt, thrown away');
    }
    if (d.d < 0.8) {
      this.v.dogs.forEach(q => (q.d = Math.min(1.1, q.d + 0.12)));
      return this.au.sizzle();
    }
    d.d = 0;
    this.au.sizzle();
    this.put('hotdog');
  }
  put(k) {
    this.tray.push(k);
    this.show();
    this.au.click();
    this.act('serve', 0.35);
  }
  show() {
    this.items.clear();
    this.tray.forEach((k, i) => {
      const f = FOOD[k](1);
      f.position.set(-0.17 + (i % 2) * 0.18 + (i > 1 ? 0.16 : 0), 0.012, i > 1 ? 0.07 : -0.07);
      this.items.add(f);
    });
    this.pins();
  }
  // Which of the customer's missing items are on the tray.
  match2(c) {
    const L = [...this.tray];
    return c.o.filter(([k, ok]) => {
      const i = ok ? -1 : L.indexOf(k);
      if (i >= 0) L.splice(i, 1);
      return i >= 0;
    });
  }
  serve(s) {
    const c = s.c;
    for (const q of this.match2(c)) {
      q[1] = 1;
      this.tray.splice(this.tray.indexOf(q[0]), 1);
      const f = FOOD[q[0]](1);
      f.position.set(s.x - 0.22 + c.n++ * 0.2, 1.01, -0.5);
      this.v.group.add(f);
      c.f.push(f);
    }
    this.act('serve', 0.5);
    this.show();
    if (c.o.some(q => !q[1])) return this.ui.toast('Part of the order is there');
    const v = c.o.reduce((a, q) => a + this.price[q[0]], 0);
    this.rev += v;
    // Two tables of orders from one trip: that is how a rush gets beaten.
    if (this.t - (this.lastS ?? -9) < 4) {
      this.pts += 12;
      this.rev += 2;
      this.ui.toast('Two orders, one trip', 'good');
    }
    this.lastS = this.t;
    this.hit(`Order up, $${v}`, 8 + c.o.length * 3 + Math.round(c.p * 8));
    this.au.cash();
    this.leave(s, 'wave');
  }
  leave(s, act) {
    const c = s.c;
    c.ready = false;
    c.a.play(act);
    this.after(0.7, () => {
      c.f.forEach(f => f.removeFromParent());
      c.a.a.stop();
      c.a.go([[s.x > 0 ? 7 : -6.8, -3.4]], 2.3, a => this.v?.drop(a));
      s.c = null;
      s.t = this.busy ? 0.4 : 1.4;
      this.pins();
    });
    this.pins();
  }
  arrive(s) {
    const a = npc(this.seed++ * 5 + 3);
    a.at(s.x > 0 ? 6 : -6, -4.6).go(
      [
        [s.x, -3.2],
        [s.x, -1.45],
      ],
      2.3,
      q => {
        q.yaw = 0;
        const n = 1 + Math.floor(Math.random() * (this.busy ? 2.5 : 2.1));
        // Something to eat, then a side or a drink. Nobody waits for two burgers.
        s.c.o = [...Array(n)].map((_, i) => [
          pickOne(
            i
              ? ['soda', 'fries', 'popcorn', 'icecream', 'pretzel']
              : ['burger', 'burger', 'nachos', 'nachos', 'hotdog', 'fries', 'popcorn', 'pretzel', 'icecream'],
          ),
          0,
        ]);
        s.c.ready = true;
        a.play('point', { hold: 0.5 });
        this.pins();
      },
    );
    this.v.actor(a);
    s.c = { a, o: [], p: 1, n: 0, f: [], tag: null };
  }
  pins() {
    this.ui.pinSet(
      this.slots
        .filter(s => s.c?.ready)
        .map(s => {
          s.c.tag = this.tag(
            s.c.o.map(([k, ok]) => h('b' + (ok ? '.ok' : ''), {}, ICON[k])),
            s.c.by ? h('small', {}, s.c.by + ' has it') : null,
          );
          return { pos: () => V.set(s.x, 2.12, -1.4), node: s.c.tag.node };
        }),
    );
  }
  run(dt) {
    const v = this.v;
    v.dogs.forEach(d => (d.d = Math.min(1.6, d.d + dt * 0.062)));
    v.heap.scale.y = 0.15 + this.pops * 0.16;
    for (const p of this.pats) {
      p.m.visible = !!p.s;
      if (!p.s) continue;
      p.d += dt / 5.2;
      p.hop = Math.max(0, (p.hop || 0) - dt * 2.4);
      p.m.position.y = 0.125 + Math.sin(p.hop * Math.PI) * 0.3;
      p.m.rotation.x = p.hop * Math.PI;
      p.m.material.color.setHex(0xb0574e).lerp(COOK, Math.min(1, p.d * (p.s === 2 ? 0.5 : 0.7) + (p.s === 2 ? 0.45 : 0)));
      if (p.d > 1.35) p.m.material.color.setHex(0x120c0a);
    }
    const f = this.fr;
    if (f.s) f.d += dt / 5.5;
    v.basket.position.y += ((f.s ? 0.21 : 0.4) - v.basket.position.y) * Math.min(1, dt * 7);
    v.chips.visible = !!(f.s || f.n);
    v.chips.scale.y = f.s ? 1 : Math.max(0.2, f.n / 3);
    v.chips.material.color.setHex(f.s && f.d < 0.7 ? 0xf6e3a1 : f.s && f.d > 1.35 ? 0x3a2412 : 0xe8a93a);
    for (const s of this.slots) {
      if (!s.c) {
        if ((s.t -= dt) < 0) this.arrive(s);
        continue;
      }
      if (!s.c.ready) continue;
      s.c.p -= (dt / (this.busy ? 34 : 42)) * this.rush * (0.6 + 0.4 * rate(this.app, 'food')) * (s.c.by ? 0.35 : 1);
      this.gauge(s.c.tag?.bar, s.c.p);
      if (s.c.p < 0) {
        this.miss('They walked away');
        this.leave(s, 'dejected');
      }
    }
    this.lack = null;
    const c = this.slots.filter(s => s.c?.ready && !s.c.by).sort((a, b) => a.c.p - b.c.p)[0];
    if (c) {
      const have = this.match2(c.c),
        need = c.c.o.filter(q => !q[1] && !have.includes(q))[0];
      this.task(need ? this.how(need[0]) : 'Take it to the counter', need ? 'For the most impatient customer' : '');
      this.lack = need ? this.src[need[0]] : this.spots.find(q => q.s === c);
      if (need && this.tray.length > 3) this.lack = this.sBin;
      // Something on the heat is about to burn: that comes first.
      const hot = this.pats.some(p => p.s && p.d > 0.95) ? this.sBur : f.s && f.d > 0.95 ? this.sFry : null;
      if (hot) {
        this.lack = hot;
        this.task(hot === this.sBur ? 'The patty is ready' : 'The fries are golden', 'Before it burns');
      }
    } else this.task('Customers are on the way');
  }
  // The next step of a dish, in words.
  how(k) {
    if (k === 'burger') {
      const [j] = this.grillJob();
      return j === 'build'
        ? `Burger: ${LAYER[this.bun].toLowerCase()}`
        : j === 'flip'
          ? 'Burger: flip the patty'
          : this.pats.some(p => p.s)
            ? 'Burger: patty on the grill'
            : 'Burger: grill a patty';
    }
    if (k === 'nachos') return 'Nachos: ' + ['scoop the chips', 'pump the cheese', 'jalapeños on top'][this.nac];
    if (k === 'fries') return this.fr.s ? 'Fries: wait for golden' : this.fr.n ? 'Get fries' : 'Fries: drop a basket';
    return `Get ${MANY.includes(k) ? '' : 'a '}${NAME[k]}`;
  }
  want() {
    return this.lack;
  }
  status() {
    return `$${this.rev}`;
  }
  result() {
    return {
      grade: this.grade(),
      lines: [
        ['Orders served', this.good],
        ['Lost or wasted', this.bad],
        ['Takings', '$' + this.rev],
      ],
    };
  }
}
