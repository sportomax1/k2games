// Concession stand and team store: run the floor, carry orders, serve people.
import * as T from 'three';
import { h } from './ui.js';
import { Actor, npc, npcSpec } from './people.js';
import { Kitchen, Shop, FOOD, M, rbox, add, cyl, sign } from './venues.js';
import { makeBall } from './arena.js';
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
    const v = this.venue(new Kitchen(this.app.sel.home, this.m.arena.color)),
      g = v.group;
    this.price = Object.fromEntries(Object.entries(PRICE).map(([k, p]) => [k, Math.max(1, Math.round(p * rate(this.app, 'food')))]));
    v.prices(this.price);
    const tv = this.app.tvSet(1.5);
    tv.position.set(-1.9, 2.75, -1.35);
    const tv2 = this.app.tvSet(1.5);
    tv2.position.set(1.9, 2.75, -1.35);
    for (const x of [-1.9, 1.9]) add(g, cyl(0.02, 0.02, 1.2, 8), M(0x20252d, 0.5), x, 3.7, -1.4);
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
      cam: { h: 4.6, d: 5.1, f: 50, k: 0.5, cz: 1.4, ahead: 2.2, lim: [-1.7, 1.7], port: 1.45 },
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
      c.a.go([[s.x > 0 ? 8 : -8, -3.4]], 2.3, a => this.v?.drop(a));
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

// ================= TEAM STORE =======================================================
const GOODS = {
  jersey: [90, '👕', 'jersey'],
  cap: [30, '🧢', 'cap'],
  scarf: [25, '🧣', 'scarf'],
  ball: [40, '🏀', 'basketball'],
  tee: [35, '🏆', 'game-day tee'],
};
export class Store extends Walk {
  cost(k) {
    return Math.round(GOODS[k][0] * rate(this.app, 'merch'));
  }
  setup() {
    this.title = 'Team store';
    this.goal = 'Fetch it from the shelf, then ring it up.';
    this.target = 7;
    const K = this.m.kits[this.m.homeT],
      post = this.key === 'post';
    const v = this.venue(new Shop(this.app.sel.home, this.m.arena.color, K.accent || 0xffc72c)),
      g = v.group;
    g.add(v.man.root);
    const tv = this.app.tvSet(1.7);
    tv.position.set(0, 2.35, -6.34);
    g.add(tv);
    // stockroom boxes
    this.boxes = new T.Group();
    for (let i = 0; i < 5; i++) this.box(this.boxes, (i % 2) * 0.62 - 0.3, 0.24 + Math.floor(i / 2) * 0.47, (i % 3) * 0.05);
    this.boxes.position.set(5.5, 0, -1.7);
    g.add(this.boxes);
    // heat press, used after the game to print the final score
    this.press = new T.Group();
    add(this.press, rbox(1, 0.8, 0.8, 0.03), M(0x2a3039, 0.5), 0, 0.4, 0);
    add(this.press, rbox(0.8, 0.06, 0.66, 0.02), M(0x15181d, 0.4), 0, 0.84, 0);
    this.arm = new T.Group();
    add(this.arm, rbox(0.78, 0.09, 0.64, 0.03), M(0xb9322b, 0.35, 0.3), 0, 0, 0.32);
    add(this.arm, cyl(0.02, 0.02, 0.6, 14), M(0x15181d, 0.4), 0, 0.09, 0.62, 0, 0, Math.PI / 2);
    this.arm.position.set(0, 0.98, -0.32);
    this.arm.rotation.x = -1;
    this.press.add(this.arm);
    this.press.position.set(-5.5, 0, -0.9);
    this.press.rotation.y = Math.PI / 2;
    this.press.visible = post;
    g.add(this.press);
    v.man.root.position.set(5.6, 0, -4.4);
    v.man.root.rotation.y = -0.6;
    const me = new Actor({ ...npcSpec(5), cache: 'clerk', top: this.m.arena.color, outfit: 'casual' });
    this.roam(me, {
      x: 0,
      z: -1,
      box: [-5.6, -5.6, 5.6, 0.15],
      blocks: [
        [-3.6, -4.4, 2.1, 0.5],
        [-1.2, -5.3, 1.95, 0.6],
        [1.2, -5.3, 1.95, 0.6],
        [3.6, -4.6, 1.8, 0.5],
        [5.5, -1.7, 1.2, 0.7],
        ...(post ? [[-5.5, -0.9, 0.9, 1.1]] : []),
      ],
      speed: 3.8,
      cam: { h: 4.2, d: 5.4, f: 48, k: 0.6, cz: -2.4, ahead: 1.2, lim: [-2.2, 2.2], port: 1.45 },
    });
    this.k = ['jersey', 'cap', 'scarf', 'ball'];
    this.n = Object.fromEntries(this.k.map(k => [k, 4]));
    this.k.forEach(k => {
      const s = v.shelf[k];
      v.stock(k, this.n[k]);
      this[k] = this.spot({
        x: s.pos.x,
        z: s.pos.z + (k === 'jersey' || k === 'ball' ? 0.72 : 0.78),
        fz: -0.8,
        r: 1.1,
        y: 2.15,
        label: () => (this.hold1 === 'box' ? (this.n[k] < 5 ? 'Restock' : null) : this.hold1 ? null : this.n[k] ? `Take ${GOODS[k][2]}` : null),
        tap: () => {
          v.stock(k, --this.n[k]);
          this.take(k);
        },
        hold: () =>
          this.hold1 === 'box'
            ? {
                t: 1.1,
                pose: 'serve',
                done: () => {
                  this.n[k] = 6;
                  v.stock(k, 6);
                  this.take(null);
                  this.pts += 6;
                  this.ui.toast('Shelf full', 'good');
                },
              }
            : null,
      });
    });
    this.sBox = this.spot({
      x: 4.75,
      z: -1.1,
      fx: 0.9,
      fz: -0.5,
      r: 1.0,
      y: 1.6,
      label: () => (this.hold1 ? null : 'Pick up stock box'),
      tap: () => this.take('box'),
    });
    this.sReg = this.spot({
      x: 1.15,
      z: 0.1,
      fz: 0.8,
      r: 1.0,
      y: 1.75,
      first: 0.15,
      label: () => (this.till ? 'Ring it up' : null),
      hold: () => ({ t: 0.8, pose: 'serve', tick: () => {}, done: () => this.pay() }),
    });
    if (post)
      this.tee = this.spot({
        x: -4.65,
        z: -0.9,
        fx: -0.9,
        r: 1.0,
        y: 1.7,
        label: () => (this.hold1 ? null : 'Hold to print a tee'),
        hold: () => ({
          t: 1.7,
          green: 1,
          pose: 'serve',
          tick: (dt, p) => (this.arm.rotation.x = -Math.max(0, 1 - p * 5)),
          stop: () => (this.arm.rotation.x = -1),
          done: (p, ok) => (ok ? this.take('tee') : this.ui.toast(p > 0.9 ? 'Scorched, try again' : 'The print did not set, try again', 'bad')),
        }),
      });
    this.spot({ x: -5, z: -2.8, r: 0.9, y: 1.3, label: () => (this.hold1 ? 'Put it back' : null), tap: () => this.giveBack() });
    const rail = sign(['RETURNS'], 0.9, 0.24, '#1c2027');
    rail.position.set(-6.4, 1.5, -2.8);
    rail.rotation.y = Math.PI / 2;
    g.add(rail);
    this.slots = [-2.4, -0.8, 0.8, 2.4].map((x, i) => ({ x, z: -2.1 + (i % 2) * 0.35, t: i * 1.7, c: null }));
    this.slots.forEach(s =>
      this.spot({
        x: s.x,
        z: s.z,
        r: 1.15,
        y: 2.05,
        s,
        first: 0.1,
        label: () => (s.c?.ready && s.c.k === this.hold1 ? 'Hand it over' : null),
        tap: () => this.give(s),
      }),
    );
    this.rev = 0;
    this.seed = Math.floor(Math.random() * 60);
    this.mate({ top: this.m.arena.color, bottom: 0x23262c }, { x: 3.2, z: -1.6, yaw: 0, find: (now, m) => this.cover(now, m) });
  }
  // A coworker on the shop floor: fetches for one customer, or fills a shelf when it is quiet.
  cover(now, m) {
    const L = this.slots.filter(s => s.c?.ready && !s.c.by && s.c.k !== this.hold1 && this.n[s.c.k]).sort((a, b) => b.c.p - a.c.p);
    const open = this.slots.filter(s => s.c?.ready).length;
    if (L.length && (now || open > 1)) {
      const s = now ? L.at(-1) : L[0],
        c = s.c,
        k = c.k;
      c.by = m.name;
      this.pins();
      return {
        ok: () => s.c === c && c.ready,
        off: () => ((c.by = null), this.pins()),
        steps: [
          {
            x: this[k].x,
            z: this[k].z,
            t: 1,
            do: () => {
              if (this.n[k]) this.v.stock(k, --this.n[k]);
              m.carry(this.item(k));
            },
          },
          {
            x: s.x + 0.75,
            z: s.z,
            fx: -1,
            t: 1.4,
            act: 'serve',
            do: () => {
              this.rev += this.cost(k);
              m.helped();
              this.au.cash();
              this.bye(s, 'wave');
            },
          },
        ],
      };
    }
    const low = this.k.filter(k => this.n[k] < 2).sort((a, b) => this.n[a] - this.n[b])[0];
    if (!low || this.hold1 === 'box') return null;
    return {
      steps: [
        { x: this.sBox.x, z: this.sBox.z, fx: 1, t: 0.6, do: () => m.carry(this.item('box')) },
        {
          x: this[low].x,
          z: this[low].z,
          t: 1.4,
          do: () => {
            this.n[low] = 6;
            this.v.stock(low, 6);
            m.helped();
            this.pins();
          },
        },
      ],
    };
  }
  box(g, x, y, z) {
    add(g, rbox(0.56, 0.44, 0.44, 0.015), M(0xb98a55, 0.9), x, y, z);
    add(g, rbox(0.57, 0.445, 0.07, 0.01), M(0xdcc9a0, 0.7), x, y, z);
  }
  item(k) {
    const g = new T.Group();
    if (k === 'box') this.box(g, 0, 0.18, 0.12);
    else if (k === 'ball') {
      const b = makeBall(0.12);
      b.position.y = 0.1;
      g.add(b);
    } else if (k === 'tee')
      (add(g, rbox(0.34, 0.05, 0.28, 0.02), M(0xf4f4f0, 0.95), 0, 0.03, 0.05),
        add(g, rbox(0.14, 0.012, 0.1, 0.004), M(this.m.arena.color, 0.7), 0, 0.06, 0.05));
    else {
      const o = this.v.shelf[k].items[0].clone();
      o.visible = true;
      o.position.set(0, k === 'jersey' ? 0.1 : 0.02, 0.05);
      o.rotation.set(k === 'jersey' ? -0.35 : 0, 0, 0);
      g.add(o);
    }
    return g;
  }
  take(k) {
    this.hold1 = k;
    this.carry(k ? this.item(k) : null);
    this.act('serve', 0.35);
    this.au.click();
  }
  giveBack() {
    const k = this.hold1;
    if (this.n[k] != null) this.v.stock(k, ++this.n[k]);
    this.take(null);
  }
  give(s) {
    s.c.ready = false;
    s.c.paid = 1;
    this.take(null);
    this.act('serve', 0.5);
    s.c.a.play('carry');
    this.ui.toast('Now ring them up at the till', 'good');
    // They head for the till; first come, first served.
    s.c.a.go(
      [
        [s.x, -0.9],
        [1.9, -0.75],
      ],
      2.2,
      a => {
        a.yaw = 0;
        (this.queue ??= []).push(s);
        this.till ??= this.queue.shift();
      },
    );
    this.pins();
  }
  pay() {
    const s = this.till,
      c = s.c;
    this.rev += this.cost(c.k);
    this.hit(`Sold, $${this.cost(c.k)}`, 10 + Math.round(c.p * 9));
    this.au.cash();
    this.till = null;
    this.bye(s, 'wave');
    this.till = this.queue?.shift() || null;
  }
  bye(s, act) {
    const c = s.c;
    c.ready = false;
    c.a.play(act);
    this.after(0.6, () => {
      c.a.a.stop();
      c.a.go([[-6.4, -1.9]], 2.4, a => this.v?.drop(a));
      s.c = null;
      s.t = 1;
      this.pins();
    });
    this.pins();
  }
  arrive(s) {
    const a = npc(this.seed++ * 7 + 1),
      L = this.key === 'post' ? [...this.k, 'tee', 'tee', 'tee'] : this.k;
    a.at(-6.4, -3.2).go([[s.x, s.z]], 2.2, () => {
      a.yaw = 0;
      s.c.ready = true;
      a.play('talk');
      this.after(1.3, () => a.a.stop());
      this.pins();
    });
    this.v.actor(a);
    s.c = { a, k: pickOne(L), p: 1 };
  }
  pins() {
    const L = this.slots
      .filter(s => s.c && (s.c.ready || s.c.paid))
      .map(s => {
        s.c.tag = this.tag(h('b', {}, s.c.paid ? '💳' : GOODS[s.c.k][1]), s.c.by && !s.c.paid ? h('small', {}, s.c.by + ' has it') : null);
        return { pos: () => V.copy(s.c?.a.root.position || V.set(0, -9, 0)).setY(2.1), node: s.c.tag.node };
      });
    for (const k of this.k) if (!this.n[k]) L.push({ pos: this.v.shelf[k].pos, label: 'Empty', cls: 'hot' });
    this.ui.pinSet(L);
  }
  run(dt) {
    for (const s of this.slots) {
      if (!s.c) {
        if ((s.t -= dt) < 0) this.arrive(s);
        continue;
      }
      if (!s.c.ready && !s.c.paid) continue;
      s.c.p -= (dt / 30) * this.rush * (s.c.paid ? 0.5 : s.c.by ? 0.35 : 1);
      this.gauge(s.c.tag?.bar, s.c.p);
      if (s.c.p < 0 && !this.gone) {
        this.miss('Customer left');
        if (this.till === s) this.till = this.queue?.shift() || null;
        this.queue = (this.queue || []).filter(q => q !== s);
        s.c.paid = 0;
        s.c.p = 9;
        this.bye(s, 'dejected');
      }
    }
    const c = this.slots.filter(s => s.c?.ready && !s.c.by).sort((a, b) => a.c.p - b.c.p)[0],
      low = this.k.find(k => !this.n[k]),
      H = this.hold1;
    let w = null,
      t = '';
    if (H === 'box') {
      w = this[[...this.k].sort((a, b) => this.n[a] - this.n[b])[0]];
      t = 'Fill the emptiest shelf';
    } else if (H) {
      w = this.spots.find(q => q.s?.c?.ready && q.s.c.k === H);
      t = w ? 'Hand it over' : 'Nobody wants that now: put it back';
      w ??= this.spots.find(q => q.label?.() === 'Put it back');
    } else if (this.till) {
      w = this.sReg;
      t = 'Ring up the customer at the register';
    } else if (c) {
      const k = c.c.k;
      w = k === 'tee' ? this.tee : this.n[k] ? this[k] : this.sBox;
      t = k === 'tee' ? 'Print a game-day tee' : this.n[k] ? `Fetch a ${GOODS[k][2]}` : 'Shelf is empty: fetch a stock box';
    } else if (low) {
      w = this.sBox;
      t = 'Quiet moment: restock';
    } else t = 'Customers are on the way';
    this.task(t);
    this.aim = w;
  }
  want() {
    return this.aim;
  }
  status() {
    return `$${this.rev}`;
  }
  close() {
    this.app.meter(null);
  }
  end() {
    const m = this.v?.man;
    super.end();
    m?.dispose();
  }
  result() {
    return {
      grade: this.grade(),
      lines: [
        ['Sales', this.good],
        ['Lost sales', this.bad],
        ['Revenue', '$' + this.rev],
      ],
    };
  }
}
