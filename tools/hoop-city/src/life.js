// The building is never still. Famous faces at courtside, people up and down the aisles,
// lines at the counters, and moments that invite you to join in.
import { askLegend } from './rafters.js';
import { Actor, npc, npcSpec } from './people.js';
import { spotAt, KIOSKS, SHOPS, STANDS } from './concourse.js';
import { FRONTS, SKY, HALL, BANKS, SECTIONS, EATS } from './ring.js';
import { Body, place } from './world.js';
import { snack } from './rooms.js';
import { STARS, star } from './stars.js';
import { isCounter } from './amenities.js';
import { Line, few } from './crowd.js';
import { pickOne } from './shift.js';
import { rest } from './crew.js';
import { teams, city } from './data.js';

// ---- always there: attached to the match ----------------------------------------------
const SEAT = [
  [-9.6, 10.3, Math.PI],
  [-8.7, 10.3, Math.PI],
  [8.7, 10.3, Math.PI],
  [16.9, -5.2, -Math.PI / 2],
  [9.6, 10.3, Math.PI],
  [16.9, 5.2, -Math.PI / 2],
];
const aisles = [...Array(SECTIONS).keys()].filter(q => !BANKS.includes(q));
export class Life {
  constructor(app, m) {
    this.app = app;
    this.m = m;
    const n = { high: 6, med: 4, low: 2 }[app.q] || 4;
    this.stars = SEAT.slice(0, n).map(([x, z, yaw], i) => {
      const a = star(i);
      a.at(x, z, yaw);
      a.a.seated = true;
      a.a.seat = 0.5;
      a.play('sit', { ph: i });
      m.group.add(a.root);
      a.root.traverse(o => o.layers.disable(1));
      return { a, x, z, yaw, i, name: STARS[i][0] };
    });
    this.w = { m };
    // Ushers' nightmare: people going for food, and one with a tray of it.
    this.go = [...Array(few(app, 7))].map((_, i) => {
      const seller = !i,
        a = seller
          ? new Actor({ ...npcSpec(6), cache: 'seller', outfit: 'casual', top: m.arena.color, bottom: 0x1c2027, cap: m.arena.color })
          : npc(620 + i * 5, i % 2 ? { top: m.arena.color } : {}),
        k = aisles[(i * 7 + 3) % aisles.length],
        b = new Body(this.w, a, place('bowl', 1.6 + (i % 4) * 2, k));
      b.k = k;
      b.v = 1.3 + (i % 3) * 0.2;
      b.seller = seller;
      b.wait = i * 1.5;
      if (seller || i % 2) {
        b.food = snack(seller ? 'popcorn' : 'soda');
        m.group.add(b.food);
      }
      return b;
    });
    this.n = 0;
  }
  // Down the steps to a row, or up and out for a while.
  next(b) {
    const r = Math.random();
    b.k = aisles[(aisles.indexOf(b.k) + (r < 0.5 ? 0 : r < 0.75 ? 1 : aisles.length - 1)) % aisles.length];
    b.to = place('bowl', b.out && !b.seller ? 11.9 : 1.2 + Math.random() * 8.6, b.k);
    b.out = !b.out;
  }
  update(dt, open = true) {
    if (!this.m.group.visible) return;
    // Nobody is in before the doors open.
    if (open !== this.open) {
      this.open = open;
      [...this.stars.map(s => s.a.root), ...this.go.flatMap(b => [b.a.root, b.food])].forEach(o => o && (o.visible = open));
    }
    if (!open) return;
    // Every other frame is plenty for people in the background.
    this.acc = (this.acc || 0) + dt;
    if (++this.n % 2) return;
    dt = this.acc;
    this.acc = 0;
    const A = this.m.arena;
    for (const s of this.stars) {
      s.say = (s.say || 0) - dt;
      s.t = (s.t ?? s.i) - dt;
      if (s.say <= 0 && s.t < 0) {
        s.t = 3 + Math.random() * 4;
        s.a.play(A.ex > 0.6 ? 'clap' : pickOne(['sit', 'sit', 'phone', 'clap', 'talk']), { ph: s.i });
      }
      s.a.update(dt);
    }
    for (const b of this.go) {
      if (b.wait > 0) {
        b.wait -= dt;
        b.go(b.p, 1, dt);
        if (b.seller && b.wait > 0) b.a.play('carry', {}, true);
        if (b.wait <= 0) this.next(b);
      } else if (!b.to) this.next(b);
      else if (b.go(b.to, b.v, dt, 0.35)) b.wait = 2 + Math.random() * 6;
      if (b.food) {
        b.a.play('carry', {}, true);
        rest(b.a, b.food, 0.02);
      }
    }
  }
  end() {
    this.stars.forEach(s => s.a.dispose());
    this.go.forEach(b => {
      b.end();
      b.food?.removeFromParent();
    });
  }
}

// ---- the counters near you: somebody serving, and a line that moves ---------------------
export class Stalls {
  constructor(w) {
    this.w = w;
    this.on = [];
    this.all = [
      ...KIOSKS.map(s => ({ s, lv: 'hall', o: HALL.o + 0.14, y: HALL.y })),
      ...STANDS.filter(s => isCounter(s.k) || s.k === 'wheel').map(s => ({ s, lv: 'up', o: SKY.o - 0.1, y: SKY.y })),
      // The kitchens have counters of their own.
      ...SHOPS.map((s, n) => ({ s: { ...s, i: FRONTS[n], k: 'eats' }, lv: 'hall', o: 14.8, y: HALL.y, inn: 1, d: EATS.line, far: 2.55 })).filter(
        q => q.s.to === 'kitchen',
      ),
    ].map(q => ({ ...q, p: place(q.lv, q.o, q.s.i) }));
  }
  ahead(s) {
    const q = this.on.find(e => e.q.s === s);
    return q?.line?.n || 0;
  }
  near() {
    const w = this.w,
      d = q => (q.lv === w.p.lv ? Math.hypot(q.p.x - w.x, q.p.z - w.z) : 99);
    return this.all
      .map(q => [d(q), q])
      .filter(q => q[0] < 30)
      .sort((a, b) => a[0] - b[0])
      .slice(0, { high: 4, med: 3 }[w.app.q] || 1)
      .map(q => q[1]);
  }
  tick(dt) {
    const w = this.w;
    if (!w.v && !(this.t-- > 0)) {
      this.t = 24;
      const L = this.near();
      this.on = this.on.filter(e => {
        if (L.includes(e.q)) return true;
        this.drop(e);
        return false;
      });
      for (const q of L) if (!this.on.some(e => e.q === q)) this.on.push(this.open(q));
    }
    for (const e of this.on) {
      e.a?.play(e.act, {}, true);
      e.a?.update(dt);
      e.line?.update(dt);
    }
  }
  // Restrooms: a line for each door, walking in out of sight.
  loo(q) {
    const g = this.w.m.group,
      k = this.all.indexOf(q),
      at = (o, d) => {
        const p = spotAt(o, q.s.i, d);
        return { x: p.x, z: p.z, y: q.y };
      },
      n = few(this.w.app, 4);
    const L = [-1, 1].map(
      (s, i) =>
        new Line(
          g,
          n - i,
          j => {
            const p = at(q.o - 1.6, s * (1.1 + j * 0.85)),
              t = at(q.o - (j ? 1.6 : 0), s * (0.95 + Math.max(0, j - 1) * 0.85));
            return { ...p, yaw: Math.atan2(t.x - p.x, t.z - p.z) };
          },
          () => at(q.o + 0.2, s * 0.95),
          { seed: 760 + k * 13 + i * 50, every: 4.4 + i },
        ),
    );
    return { q, line: { n: L[0].n, update: dt => L.forEach(l => l.update(dt)), end: () => L.forEach(l => l.end()) } };
  }
  open(q) {
    if (q.s.k === 'wc') return this.loo(q);
    const g = this.w.m.group,
      sg = q.inn ? 1 : -1,
      k = this.all.indexOf(q),
      at = (o, d) => {
        const p = spotAt(o, q.s.i, d);
        return { x: p.x, z: p.z, y: q.y };
      },
      b = at(q.o + sg * 0.42, q.d || 0),
      f = at(q.o + sg * 4, q.d || 0),
      a = new Actor({ ...npcSpec(k + 2), cache: 'stall' + (k % 6), outfit: 'casual', top: this.w.m.arena.color, bottom: 0x20242c });
    a.at(b.x, b.z, Math.atan2(f.x - b.x, f.z - b.z), q.y);
    g.add(a.root);
    const n = few(this.w.app, 5),
      // Food and drink pull a crowd; the rest is quieter.
      m = ['info', 'merch', 'signs', 'wheel'].includes(q.s.k) ? Math.min(1, n - 1) : n - (k % 2),
      o1 = q.o + sg * (q.far || 1.75),
      line =
        m > 0 &&
        new Line(
          g,
          m,
          i => {
            const p = at(o1 + sg * (i ? 0.25 : 0), (q.d || 0) - 0.55 - i * 0.92),
              t = i ? at(o1, (q.d || 0) - 0.4) : b;
            return { ...p, yaw: Math.atan2(t.x - p.x, t.z - p.z) };
          },
          () => at(o1 + sg * 2.4, (q.d || 0) + 3 + Math.random() * 2),
          { seed: 520 + k * 9, every: 3.6 },
        );
    return { q, a, line, act: { bar: 'serve', eats: 'serve', paint: 'desk', info: 'talk', signs: 'desk' }[q.s.k] || 'serve' };
  }
  drop(e) {
    e.a?.dispose();
    e.line?.end();
  }
  end() {
    this.on.forEach(e => this.drop(e));
    this.on = [];
  }
}

// ---- moments: when play stops the building turns to the crowd ---------------------------
const QUIZ = [
  ['How long is a shot clock?', '24 seconds', '30 seconds', 0],
  ['Fouls to foul out?', 'Five', 'Six', 1],
  ['Players on the floor?', 'Ten', 'Twelve', 0],
  ['How high is the rim?', '10 feet', '11 feet', 0],
  ['A shot from behind the arc?', 'Two points', 'Three points', 1],
  ['Reset after an offensive rebound?', '24', '14', 1],
];
const KIND = {
  dance: {
    icon: '🕺',
    label: 'Dance cam',
    board: 'DANCE CAM',
    g: {
      k: 'seq',
      title: 'You are on the big screen: dance!',
      moves: ['Left', 'Right', 'Spin', 'Drop'],
      poses: ['dance1', 'dance2', 'spin', 'dance3'],
      n: 6,
      t: 8,
    },
    yes: 'The whole section is dancing',
  },
  noise: {
    icon: '📢',
    label: 'Noise meter',
    board: 'MAKE SOME NOISE',
    g: { k: 'mash', title: 'Louder!', label: 'Scream', pose: 'yell', n: 18 },
    yes: 'Off the scale',
  },
  wave: {
    icon: '🌊',
    label: 'The wave',
    board: 'HERE IT COMES',
    g: { k: 'time', title: 'Stand up as it reaches you', n: 3, pose: 'handsup' },
    yes: 'Three times round',
  },
  toss: {
    icon: '👕',
    label: 'T-shirt toss',
    board: 'T-SHIRT TOSS',
    g: { k: 'time', title: 'Jump as it comes down', pose: 'rebound' },
    yes: 'You caught a T-shirt',
  },
  quiz: { icon: '🧠', label: 'Arena trivia', board: 'TRIVIA TIME', yes: 'Correct! The section cheers' },
  lights: {
    icon: '🔦',
    label: 'Light show',
    board: 'LIGHTS UP',
    g: { k: 'time', title: 'Phone up on every flash', n: 4, pose: 'phone' },
    yes: 'Twenty thousand little stars',
  },
};
const ORDER = ['dance', 'toss', 'noise', 'quiz', 'wave', 'lights'];
export class Moments {
  // o: { play(mini, done), can(), won(text) }
  constructor(w, o) {
    this.w = w;
    this.o = o;
    this.no = Math.floor(Math.random() * 6);
    this.cd = 6;
  }
  get item() {
    return this.on ? { icon: this.on.icon, label: this.on.label, sub: `Join in, ${Math.ceil(this.left)}s` } : null;
  }
  tick(dt) {
    const w = this.w,
      S = w.S,
      dead = !w.live || ['timeout', 'break', 'dead', 'ft'].includes(S.phase);
    this.cd -= dt;
    if (this.on) {
      if ((this.left -= dt) < 0 || !this.o.can()) this.on = null;
      return;
    }
    if (this.cd > 0 || !dead || !this.o.can()) return;
    const k = ORDER[this.no++ % ORDER.length];
    this.on = { ...KIND[k], k };
    this.left = 9;
    this.cd = 26;
    w.m.arena.board({ big: this.on.board, line: city(w.app.sel.home) + '  ·  ' + teams[w.app.sel.home][1] });
    if (k === 'wave') w.m.arena.wave();
    // On a phone the button itself says it.
    if (w.app.input.dev !== 'touch') w.ui.toast(`${this.on.icon} ${this.on.label}: join in?`);
  }
  join() {
    const q = this.on,
      w = this.w;
    if (!q) return;
    this.on = null;
    let g = q.g;
    if (q.k === 'quiz') {
      const [t, a, b, ans] = pickOne(QUIZ);
      g = { k: 'pick', t: 8, title: t, card: [['For', '5 credits']], opts: [a, b], ans };
      if (Math.random() < 0.6) g = { ...g, ...askLegend(w.app.sel.home, pickOne) };
    }
    this.o.play(g, ok => {
      if (!ok) return (w.ui.toast('Next time'), w.au.aww());
      w.app.setCredits(w.app.credits() + 5);
      w.m.arena.cheer(0.95, 2.4);
      if (w.live) w.sim.shift(w.m.homeT, 0.02);
      this.o.won(`${q.yes}: 5 credits`);
      w.app.day.joined = (w.app.day.joined || 0) + 1;
    });
  }
}
