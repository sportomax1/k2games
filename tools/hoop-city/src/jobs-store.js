// Team store: you are the cashier. Scan, take payment, bag. Between customers,
// refill the racks and walk people to whatever they cannot find.
import * as T from 'three';
import { h } from './ui.js';
import { Actor, npc, npcSpec } from './people.js';
import { Shop, M, rbox, add, cyl, sign } from './venues.js';
import { V } from './shift.js';
import { Walk } from './walk.js';
import { SIZES, sizeOf } from './fun.js';
import { AISLES, RACKS, hop, path, reach } from './aisles.js';

const GOODS = {
  jersey: [90, '👕', 'jersey', 'jerseys'],
  cap: [30, '🧢', 'cap', 'caps'],
  scarf: [25, '🧣', 'scarf', 'scarves'],
  ball: [40, '🏀', 'basketball', 'basketballs'],
  tee: [35, '👚', 'tee', 'tees'],
  hoodie: [70, '🧥', 'hoodie', 'hoodies'],
  mug: [18, '☕', 'mug', 'mugs'],
  foam: [15, '☝️', 'foam finger', 'foam fingers'],
  print: [45, '🏆', 'game-day tee', 'game-day tees'],
};
const RACK = Object.keys(RACKS);
const LINE = i => (i ? [4.2 - i * 0.95, -0.35] : [4.1, 0.1]);
const TILL = [4.75, 1.98];
const PRESS = [-8.7, -2.2];
export class Store extends Walk {
  cost(k) {
    return Math.round(GOODS[k][0] * (this.app.day?.econ?.merch || 1));
  }
  setup() {
    const post = (this.post = this.key === 'post');
    this.title = 'Team store';
    this.goal = 'You are on the register. Scan, take payment, bag it.';
    this.target = Math.max(5, Math.round(this.dur / 9));
    this.timed = 1;
    const K = this.m.kits[this.m.homeT],
      v = this.venue(new Shop(this.app.sel.home, this.m.arena.color, K.accent || 0xffc72c)),
      g = v.group;
    const tv = this.app.tvSet(2.4);
    tv.position.set(5, 3.45, -10.85);
    g.add(tv);
    this.boxes = new T.Group();
    for (let i = 0; i < 6; i++) this.box(this.boxes, (i % 2) * 0.6 - 0.3, 0.24 + Math.floor(i / 2) * 0.47, (i % 3) * 0.06);
    this.boxes.position.set(8.7, 0, -1.6);
    g.add(this.boxes);
    if (post) {
      this.press = new T.Group();
      add(this.press, rbox(1, 0.8, 0.8, 0.03), M(0x2a3039, 0.5), 0, 0.4, 0);
      add(this.press, rbox(0.8, 0.06, 0.66, 0.02), M(0x15181d, 0.4), 0, 0.84, 0);
      this.arm = new T.Group();
      add(this.arm, rbox(0.78, 0.09, 0.64, 0.03), M(0xb9322b, 0.35, 0.3), 0, 0, 0.32);
      add(this.arm, cyl(0.02, 0.02, 0.6, 14), M(0x15181d, 0.4), 0, 0.09, 0.62, 0, 0, Math.PI / 2);
      this.arm.position.set(0, 0.98, -0.32);
      this.arm.rotation.x = -1;
      this.press.add(this.arm);
      this.press.position.set(PRESS[0], 0, PRESS[1]);
      this.press.rotation.y = Math.PI / 2;
      g.add(this.press);
      const s = sign(['PRINT A TEE'], 1.5, 0.3, '#b9322b');
      s.position.set(PRESS[0], 2.1, PRESS[1]);
      g.add(s);
    }
    this.roam(new Actor({ ...npcSpec(5), cache: 'clerk', top: this.m.arena.color, outfit: 'casual' }), {
      x: TILL[0],
      z: 2.3,
      box: AISLES.box,
      blocks: [...AISLES.blocks, ...(post ? [[...PRESS, 0.9, 1.1]] : [])],
      speed: 5,
      cam: AISLES.cam,
    });
    // stock on the racks: some are already getting low
    this.n = Object.fromEntries(RACK.map((k, i) => [k, [5, 2, 4, 1, 5, 3, 2, 4][i]]));
    this.rack = {};
    RACK.forEach(k => {
      const [x, z] = reach(k);
      v.stock(k, this.n[k]);
      this.rack[k] = this.spot({
        x,
        z,
        fz: -1,
        r: 1.25,
        y: 2.1,
        k,
        label: () => (this.hold1 === 'box' && this.n[k] < 6 ? `Restock ${GOODS[k][3]}` : null),
        hold: () => ({
          t: 0.9,
          pose: 'serve',
          done: () => {
            this.n[k] = 6;
            v.stock(k, 6);
            this.take(null);
            this.fills = (this.fills || 0) + 1;
            this.hit('Rack full', 5);
          },
        }),
      });
    });
    this.sBox = this.spot({
      x: 7.7,
      z: -1.6,
      fx: 1,
      r: 1.25,
      y: 1.9,
      label: () => (this.hold1 === 'box' ? 'Put the box back' : 'Pick up a stock box'),
      tap: () => this.take(this.hold1 === 'box' ? null : 'box'),
    });
    this.sReg = this.spot({
      x: TILL[0],
      z: TILL[1],
      fz: -1,
      r: 1.25,
      y: 1.9,
      first: 0.2,
      label: () => this.ring()?.[0],
      hold: () => this.ring()[1],
      tap: () => this.ring()[2](),
    });
    if (post)
      this.sTee = this.spot({
        x: PRESS[0] + 1,
        z: PRESS[1],
        fx: -1,
        r: 1.2,
        y: 1.7,
        first: 0.1,
        label: () => (this.L.some(c => c.st === 'print') ? 'Hold to print a tee' : null),
        hold: () => ({
          t: 1.5,
          green: 1,
          pose: 'serve',
          tick: (dt, p) => (this.arm.rotation.x = -Math.max(0, 1 - p * 5)),
          stop: () => (this.arm.rotation.x = -1),
          done: (p, ok) => {
            const c = this.L.find(q => q.st === 'print');
            if (!c) return;
            if (!ok) return this.ui.toast(p > 0.9 ? 'Scorched, try again' : 'The print did not set, try again', 'bad');
            this.hit('Fresh off the press', 6);
            c.have.push('print');
            this.next(c);
          },
        }),
      });
    // Fitting: run the tape round, then read the size off the chart.
    this.sFit = this.spot({
      x: 2,
      z: -2.2,
      r: 1.6,
      y: 1.9,
      first: 0.15,
      label: () => (this.hold1 || !this.L.some(c => c.st === 'fit') ? null : 'Hold to measure them'),
      hold: () => ({
        t: 1.2,
        green: 1,
        at: 0.78,
        w: 0.12,
        pose: 'desk',
        done: (p, ok) => {
          const c = this.L.find(q => q.st === 'fit');
          if (!c) return;
          if (!ok) return this.ui.toast(p > 0.78 ? 'Too tight, try again' : 'The tape slipped, try again', 'bad');
          const s = sizeOf(c.a.h.o);
          this.quiz(
            {
              k: 'pick',
              title: `Chest: ${[35, 39, 43, 47][s] + (this.seed % 2)} inches`,
              card: [
                ['S', '34 to 37'],
                ['M', '38 to 41'],
                ['L', '42 to 45'],
                ['XL', '46 to 49'],
              ],
              opts: SIZES,
              ans: s,
            },
            right => {
              if (!this.L.includes(c) || c.st !== 'fit') return;
              right ? this.hit(`Size ${SIZES[s]}. Fits like a glove`, 11) : this.miss(`That will not fit: they are a ${SIZES[s]}`);
              if (right) this.fits = (this.fits || 0) + 1;
              c.a.play(right ? 'flex' : 'noscore');
              if (!c.want.length && !c.have.length) c.want = ['tee'];
              this.after(0.9, () => this.next(c));
              this.pins();
            },
          );
        },
      }),
    });
    this.L = [];
    this.line = [];
    this.spawnT = 0.5;
    this.rev = 0;
    this.found = 0;
    this.seed = Math.floor(Math.random() * 60);
    // Someone is already waiting when you open up.
    [1, 2].forEach(i => {
      const c = this.shopper([5, -2.5 - i], 'shop');
      c.have = shuffleSome(i);
      c.want = [];
      this.next(c);
    });
    this.mate({ top: this.m.arena.color, bottom: 0x23262c }, { x: 7.3, z: 2.2, yaw: Math.PI, find: (now, m) => this.cover(now, m) });
    this.pins();
  }
  way(x, z, fx = this.x, fz = this.z) {
    return hop(x, z, fx, fz);
  }
  // ---- customers
  shopper(at, st) {
    const a = npc(this.seed++ * 7 + 1);
    a.at(at[0], at[1], Math.PI);
    this.v.actor(a);
    const c = { a, st, want: [], have: [], p: 1, n: 0 };
    this.L.push(c);
    return c;
  }
  arrive() {
    const c = this.shopper([-3, 4.6], 'shop'),
      n = 1 + Math.floor(Math.random() * 2.4),
      L = RACK.map(k => [Math.random() + (this.n[k] ? 0 : 0.35), k]).sort((a, b) => a[0] - b[0]);
    c.want = L.slice(0, n).map(q => q[1]);
    if (this.post && Math.random() < 0.45) c.want.push('print');
    // Every third one has no idea where anything is.
    if (this.seed % 3 === 0 && !this.L.some(q => ['lost', 'follow'].includes(q.st))) c.ask = c.want[0];
    // Now and then somebody has no idea what size they are.
    if (this.seed % 4 === 1 && !this.L.some(q => q.st === 'fit') && !c.ask) c.size = 1;
    this.next(c);
  }
  // On to the next thing on their list, or the queue.
  next(c) {
    if (c.ask) {
      c.st = 'walk';
      const x = [-6.6, -4.2, -1.6, 0.6][this.seed % 4];
      return this.send(c, [x, -1.9], () => {
        c.st = 'lost';
        c.p = 1;
        c.a.play('handsup');
        this.after(0.9, () => c.st === 'lost' && c.a.a.stop());
        this.pins();
      });
    }
    if (c.size) {
      c.size = 0;
      c.st = 'walk';
      return this.send(c, [2, -2.6], () => {
        c.st = 'fit';
        c.p = 1;
        c.a.play('armsout');
        this.pins();
      });
    }
    const k = c.want.shift();
    if (k === 'print') {
      c.st = 'walk';
      return this.send(c, [PRESS[0] + 1.6, PRESS[1] + 1.3], () => {
        c.st = 'print';
        c.p = 1;
        this.pins();
      });
    }
    if (k) {
      c.st = 'walk';
      const [x, z] = reach(k);
      return this.send(c, [x + ((this.seed + c.n++) % 3) * 0.5 - 0.5, z - 0.1], () => this.grab(c, k));
    }
    if (!c.have.length) return this.bye(c, 'dejected');
    c.st = 'queue';
    c.p = 1;
    c.scan = 0;
    c.cash = Math.random() < 0.4;
    this.line.push(c);
    this.shuffleUp();
    this.pins();
  }
  send(c, [x, z], done) {
    const p = c.a.root.position;
    c.a.go(path(p.x, p.z, x, z), 2.5, done);
  }
  grab(c, k) {
    c.a.yaw = Math.PI;
    if (this.n[k] > 0) {
      c.a.play('serve');
      this.v.stock(k, --this.n[k]);
      c.have.push(k);
      if (!this.n[k]) this.pins();
      return this.after(0.8, () => {
        c.a.a.stop();
        this.next(c);
      });
    }
    // An empty rack: they wait a while for you to fill it.
    c.st = 'empty';
    c.k = k;
    c.p = 1;
    c.a.play('hips');
    this.pins();
  }
  shuffleUp() {
    this.line.forEach((c, i) => {
      if (c.i === i) return;
      c.i = i;
      c.set = 0;
      this.send(c, LINE(i), () => {
        c.set = 1;
        c.a.yaw = i ? Math.PI / 2 : 0;
        if (!i) this.lay(c);
        this.pins();
      });
    });
  }
  bye(c, act) {
    c.st = 'bye';
    c.a.play(act);
    if (this.line.includes(c)) {
      this.line = this.line.filter(q => q !== c);
      this.shuffleUp();
    }
    this.after(0.6, () => {
      c.a.a.stop();
      this.send(c, [-3, 4.8], a => {
        this.v?.drop(a);
        this.L = this.L.filter(q => q !== c);
      });
    });
    this.pins();
  }
  // ---- the register
  head() {
    const c = this.line[0];
    return c?.set && !c.by ? c : null;
  }
  // Their things, laid out on the belt.
  lay(c) {
    c.m = c.have.map((k, i) => {
      const o = this.item(k);
      o.position.set(3.1 + i * 0.36, 1.08, 0.96);
      o.scale.multiplyScalar(0.85);
      this.v.group.add(o);
      return o;
    });
    c.a.play('serve');
    this.after(0.5, () => c.st === 'queue' && c.a.a.stop());
  }
  // What the register needs next: [label, hold, tap]
  ring() {
    const c = this.head();
    if (!c || this.hold1) return null;
    const n = c.have.length;
    if (c.scan < n) {
      const k = c.have[c.scan],
        o = c.m[c.scan];
      return [
        `Scan the ${GOODS[k][2]}`,
        {
          t: 0.75,
          green: 1,
          at: 0.7,
          w: 0.17,
          pose: 'serve',
          tick: (dt, p) => o.position.set(3.1 + (4.9 - 3.1) * Math.min(1, p * 1.4), 1.11, 1.06),
          done: (p, ok) => {
            if (!ok) {
              o.position.set(3.4, 1.08, 0.96);
              this.au.tone(180, 0.14, { v: 0.12 });
              c.p -= 0.05;
              return this.ui.toast('It did not read, scan again', 'bad');
            }
            // Clean first reads in a row speed the whole line up.
            this.run1 = Math.abs(p - 0.7) < 0.08 ? (this.run1 || 0) + 1 : 0;
            if (this.run1 > 2) {
              this.pts += 3;
              this.line.forEach(q => (q.p = Math.min(1, q.p + 0.05)));
              this.ui.toast(`Fast hands x${this.run1}`, 'good');
            }
            this.au.tone(1250 + Math.min(6, this.run1) * 60, 0.07, { v: 0.14 });
            o.position.set(6.6 + (c.scan % 2) * 0.24, 1.08, 1 + Math.floor(c.scan / 2) * 0.2);
            c.scan++;
            c.sum = (c.sum || 0) + this.cost(k);
            this.pins();
          },
        },
      ];
    }
    if (!c.paid) {
      const pay = () => {
        c.paid = 1;
        this.au.cash();
        this.pins();
      };
      if (!c.cash)
        return [
          `Take the card, $${c.sum}`,
          null,
          () => {
            this.act('serve', 0.35);
            c.a.play('serve');
            this.after(0.4, () => c.a.a.stop());
            pay();
          },
        ];
      return [
        `Give change from $${Math.ceil((c.sum + 1) / 20) * 20}`,
        null,
        () => {
          // Real change: pick the right bills out of the drawer.
          const due = Math.ceil((c.sum + 1) / 20) * 20 - c.sum,
            near = shuffle([due + 5, due - 5, due + 1, due - 1, due + 10].filter(q => q > 0 && q < 21)).slice(0, 2),
            bills = q => {
              const L = [];
              for (const b of [10, 5, 1]) while (q >= b) (L.push(b), (q -= b));
              return Object.entries(L.reduce((o, b) => ((o[b] = (o[b] || 0) + 1), o), {}))
                .sort((a, b) => b[0] - a[0])
                .map(([b, n]) => (n > 1 ? `${n} × $${b}` : `$${b}`))
                .join(' + ');
            };
          this.quiz(
            {
              k: 'pick',
              t: 12,
              title: 'Which pile is the right change?',
              card: [
                ['Total', '$' + c.sum],
                ['They gave you', '$' + (c.sum + due)],
              ],
              opts: [due, ...near].map(bills),
              ans: 0,
            },
            ok => {
              if (!this.L.includes(c) || c.paid) return;
              if (ok) {
                this.pts += 4;
                return pay();
              }
              c.p -= 0.1;
              this.ui.toast('That is not right. They are waiting', 'bad');
            },
          );
        },
      ];
    }
    return [
      'Bag it',
      {
        t: 0.45,
        pose: 'serve',
        done: () => {
          this.sold(c);
          this.hit(`Sold, $${c.sum}`, 9 + c.have.length * 2 + Math.round(c.p * 6));
        },
      },
    ];
  }
  sold(c) {
    c.m?.forEach(o => o.removeFromParent());
    this.rev += c.sum || c.have.reduce((a, k) => a + this.cost(k), 0);
    this.items = (this.items || 0) + c.have.length;
    const b = this.bag();
    c.bag = b;
    this.v.group.add(b);
    this.bye(c, 'wave');
  }
  bag() {
    const g = new T.Group();
    add(g, rbox(0.3, 0.36, 0.16, 0.02), M(this.m.arena.color, 0.7), 0, -0.24, 0);
    for (const z of [-0.05, 0.05]) add(g, new T.TorusGeometry(0.07, 0.008, 8, 20, Math.PI), M(0xf4f4f0, 0.7), 0, -0.06, z);
    return g;
  }
  // ---- coworker: racks first, and the register when you are away from it
  cover(now, m) {
    const c = this.line[0],
      away = Math.hypot(this.x - TILL[0], this.z - TILL[1]) > 2.6;
    if (c?.set && !c.by && !c.scan && (now ? away : away && this.line.length > 1)) {
      c.by = m.name;
      this.pins();
      return {
        ok: () => c.st === 'queue' && c.by,
        off: () => ((c.by = null), this.pins()),
        steps: [
          {
            x: TILL[0] + 0.5,
            z: TILL[1],
            t: 1.6 + c.have.length,
            act: 'desk',
            do: () => {
              this.sold(c);
              m.helped();
              this.au.cash();
            },
          },
        ],
      };
    }
    const low = RACK.filter(k => this.n[k] < 1).sort((a, b) => this.n[a] - this.n[b])[now ? 0 : 1];
    if (!low || this.hold1 === 'box') return null;
    const [x, z] = reach(low);
    return {
      steps: [
        { x: this.sBox.x, z: this.sBox.z, fx: 1, t: 0.6, do: () => m.carry(this.item('box')) },
        {
          x,
          z,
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
    else if (k === 'print')
      (add(g, rbox(0.34, 0.05, 0.28, 0.02), M(0xf4f4f0, 0.95), 0, 0.03, 0),
        add(g, rbox(0.14, 0.012, 0.1, 0.004), M(this.m.arena.color, 0.7), 0, 0.06, 0));
    else {
      const o = this.v.shelf[k].items[0].clone();
      o.visible = true;
      o.position.set(0, k === 'jersey' ? 0.04 : k === 'ball' ? 0.12 : 0.02, 0);
      o.rotation.set(k === 'jersey' ? -Math.PI / 2 : 0, 0, 0);
      if (k === 'jersey') o.scale.setScalar(0.6);
      g.add(o);
    }
    return g;
  }
  take(k) {
    this.hold1 = k;
    this.carry(k ? this.item(k) : null);
    this.act('serve', 0.35);
    this.au.click();
    this.pins();
  }
  pins() {
    if (!this.L) return;
    const L = this.L.filter(c => ['lost', 'follow', 'empty', 'print', 'fit'].includes(c.st) || (c.st === 'queue' && c.i === 0 && c.set)).map(c => {
      const T1 = {
        lost: () => [h('b', {}, '❓'), h('small', {}, `Where are the ${GOODS[c.ask]?.[3]}?`)],
        follow: () => [h('b', {}, GOODS[c.ask]?.[1]), h('small', {}, 'Following you')],
        empty: () => [h('b', {}, GOODS[c.k]?.[1]), h('small', {}, 'Rack is empty')],
        fit: () => [h('b', {}, '📏'), h('small', {}, 'What size am I?')],
        print: () => [h('b', {}, '🏆'), h('small', {}, 'Wants a print')],
        queue: () => [
          ...c.have.map((k, i) => h('b' + (i < c.scan ? '.ok' : ''), {}, GOODS[k][1])),
          c.by ? h('small', {}, c.by + ' has it') : c.scan >= c.have.length && !c.paid ? h('b', {}, c.cash ? '💵' : '💳') : null,
        ],
      }[c.st]();
      c.tag = this.tag(...T1);
      return { pos: () => V.copy(c.a.root.position).setY(2.1), node: c.tag.node };
    });
    for (const k of RACK) if (!this.n[k]) L.push({ pos: this.v.shelf[k].pos, label: 'Empty', cls: 'hot' });
    this.ui.pinSet(L);
  }
  run(dt) {
    const busy = this.key === 'pre' ? 0 : 1;
    if ((this.spawnT -= dt) < 0 && this.L.length < (this.app.q === 'low' ? 5 : 7)) {
      this.arrive();
      this.spawnT = (busy ? 5 : 6.5) / this.rush / (this.key === 'post' ? this.app.vibe.here : 1);
    }
    for (const c of [...this.L]) {
      if (c.bag) {
        c.a.h.b.handR.getWorldPosition(c.bag.position);
        c.bag.rotation.y = c.a.root.rotation.y;
        if (c.a.root.position.z > 4.6) c.bag.visible = false;
      }
      // Walk near somebody who is lost and they fall in behind you.
      if (c.st === 'lost' && Math.hypot(c.a.root.position.x - this.x, c.a.root.position.z - this.z) < 1.5) {
        c.st = 'follow';
        c.a.play('wave');
        this.ui.toast(`“Where are the ${GOODS[c.ask][3]}?” Lead the way`);
        this.pins();
      }
      if (c.st === 'follow') {
        const p = c.a.root.position,
          d = Math.hypot(p.x - this.x, p.z - this.z),
          [rx, rz] = reach(c.ask);
        c.fT = (c.fT || 0) - dt;
        if (d > 1.3 && c.fT < 0) {
          c.fT = 0.25;
          c.a.a.stop();
          c.a.go([hop(this.x, this.z, p.x, p.z)], Math.min(4.6, 2 + d * 0.6));
        } else if (d <= 1.1) c.a.path = [];
        if (Math.hypot(this.x - rx, this.z - rz) < 1.9 && Math.hypot(p.x - rx, p.z - rz) < 3.4) {
          this.found++;
          this.hit(`Found the ${GOODS[c.ask][3]}`, 9 + Math.round(c.p * 6));
          c.ask = null;
          this.next(c);
          this.pins();
        }
      }
      if (c.st === 'empty' && this.n[c.k]) {
        c.st = 'walk';
        this.grab(c, c.k);
        this.pins();
      }
      const wait = { lost: 34, follow: 60, empty: 32, print: 36, fit: 34, queue: 34 }[c.st];
      if (!wait || (c.st === 'queue' && !c.set)) continue;
      c.p -= (dt / wait) * this.rush * (c.by ? 0.3 : c.st === 'queue' && c.i ? 0.45 : 1);
      this.gauge(c.tag?.bar, c.p);
      if (c.p < 0) {
        if (this.qm && c.st === 'fit') continue;
        if (c.work || (c.i === 0 && this.work?.s === this.sReg)) continue;
        // No rack, no guide: they buy what they have, or leave with nothing.
        this.miss(
          {
            lost: 'Nobody helped them look',
            follow: 'They gave up looking',
            empty: 'The rack stayed empty',
            print: 'They skipped the tee',
            fit: 'They left without knowing their size',
            queue: 'Customer left the line',
          }[c.st],
        );
        c.m?.forEach(o => o.removeFromParent());
        c.ask = null;
        if (c.st !== 'queue' && c.have.length) this.next(c);
        else this.bye(c, 'dejected');
        this.pins();
      }
    }
    this.v.beam.visible = !!this.head() && this.t % 0.3 > 0.05;
    this.guideMe();
  }
  guideMe() {
    const c = this.head(),
      get = st => this.L.filter(q => q.st === st).sort((a, b) => a.p - b.p)[0],
      f = get('follow'),
      e = get('empty'),
      l = get('lost'),
      p = get('print'),
      z = get('fit'),
      low = [...RACK].sort((a, b) => this.n[a] - this.n[b])[0];
    let w = null,
      t = '',
      s = this.line.length > 1 ? `${this.line.length} in line` : '';
    if (this.hold1 === 'box') {
      w = this.rack[e ? e.k : low];
      t = `Refill the ${GOODS[e ? e.k : low][3]}`;
    } else if (f) {
      w = this.rack[f.ask];
      t = `Lead them to the ${GOODS[f.ask][3]}`;
    } else if (c && !(e && e.p < 0.35 && c.p > 0.6)) {
      w = this.sReg;
      t =
        c.scan < c.have.length
          ? 'Ring up the next customer'
          : c.paid
            ? 'Bag it and hand it over'
            : c.cash
              ? 'They are paying cash'
              : 'They are paying by card';
    } else if (e) {
      w = this.sBox;
      t = `Out of ${GOODS[e.k][3]}: fetch a stock box`;
    } else if (z) {
      w = this.sFit;
      t = 'Somebody needs measuring';
    } else if (p) {
      w = this.sTee;
      t = 'Print a game-day tee';
    } else if (l) {
      const q = l.a.root.position;
      w = { x: q.x, z: q.z, y: 2.2 };
      t = 'Somebody needs help finding an item';
    } else if (this.n[low] < 3) {
      w = this.sBox;
      t = 'Quiet moment: restock';
    } else {
      w = this.sReg;
      t = 'Customers are shopping';
    }
    this.task(t, s);
    this.aim = w;
  }
  want() {
    return this.aim;
  }
  status() {
    return `$${this.rev}`;
  }
  end() {
    super.end();
    this.gone = 1;
  }
  result() {
    return {
      grade: this.grade(),
      lines: [
        ['Items sold', this.items || 0],
        ['Revenue', '$' + this.rev],
        ['Racks filled', this.fills || 0],
        ['Fans helped', this.found],
        ['Lost customers', this.bad],
      ],
    };
  }
}
const shuffle = L => [...L].sort(() => Math.random() - 0.5);
const shuffleSome = n => [...RACK].sort(() => Math.random() - 0.5).slice(0, n);
