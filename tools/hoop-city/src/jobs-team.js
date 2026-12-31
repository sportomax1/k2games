// The people who keep a team and its fans going: the team assistant (water, towels,
// ice, tape), the hype crew, and the running-around jobs both share.
import * as T from 'three';
import { h } from './ui.js';
import { Actor, coachSpec, npcSpec } from './people.js';
import { M, rbox, add, cyl, sign, FOOD } from './venues.js';
import { pickOne, shuffle, V } from './shift.js';
import { Floor } from './walk.js';
import { MascotLive } from './jobs-show.js';
import { PROP } from './sets.js';
import { makeBall } from './arena.js';

const staff = (seed, cache, over) => new Actor({ ...npcSpec(seed), cache, bottom: 0x20242c, outfit: 'casual', ...over });
const tee = c => {
  const g = new T.Group();
  add(g, rbox(0.3, 0.12, 0.22, 0.05), M(c, 0.8));
  add(g, rbox(0.03, 0.125, 0.225, 0.01), M(0xffffff, 0.7));
  return g;
};
const sheet = () => {
  const g = new T.Group();
  add(g, rbox(0.24, 0.02, 0.32, 0.004), M(0xffffff, 0.8));
  for (let i = 0; i < 6; i++) add(g, rbox(0.18, 0.004, 0.012, 0.001), M(0x30405a, 0.8), 0, 0.013, -0.1 + i * 0.04);
  return g;
};
const stick = c => {
  const g = new T.Group();
  for (const x of [-0.05, 0.05]) add(g, cyl(0.035, 0.035, 0.5, 20), M(c, 0.4), x, 0.2, 0);
  return g;
};
const ball1 = () => {
  const g = new T.Group(),
    b = makeBall(0.121);
  b.position.y = 0.1;
  g.add(b);
  return g;
};
const make = (k, col) => (({ tee, sheet, stick, ball: ball1, food: () => FOOD.hotdog(1.6), snack: () => FOOD.popcorn(1.4) })[k] || PROP[k])(col);

// ================= RUNNING THINGS WHERE THEY ARE NEEDED ================================
// Tables hold supplies; people and places ask for them. Take the right thing, get it there.
const RUNS = {
  'assistant/pre': {
    title: 'Set up the bench',
    goal: 'Bottles, towels, balls and tape in place before warm-ups end.',
    top: 0x1f5f8a,
    piles: [
      ['bottle', 'Bottles', 12.6, 6.6],
      ['towel', 'Towels', 12.6, 3.4],
      ['ball', 'Balls', 0, 8.3],
      ['tape', 'Tape', -12.6, 5],
    ],
    asks: [
      ['bottle', '💧 Bench needs water', -7.4, -8],
      ['towel', '🧻 Towels on the seats', -9.6, -8],
      ['bottle', '💧 Visitors need water', 7.4, -8],
      ['ball', '🏀 Balls at the rim', -11.4, 1.5],
      ['ball', '🏀 Balls at the rim', 11.4, -1.5],
      ['tape', '🩹 Player needs tape', -4, 1, 'player'],
      ['tape', '🩹 Player needs tape', 5, -2, 'player'],
    ],
  },
  'assistant/post': {
    title: 'Recovery and pack-down',
    goal: 'Food, ice and shirts to the players, then the gear away.',
    top: 0x1f5f8a,
    piles: [
      ['ice', 'Ice', 12.6, 6.6],
      ['food', 'Food', 12.6, 3.4],
      ['bottle', 'Drinks', 0, 8.3],
      ['towel', 'Towels', -12.6, 5],
    ],
    asks: [
      ['ice', '🧊 Ice for the knees', -7, -7, 'player'],
      ['food', '🌭 Starving', -3, -3, 'player'],
      ['bottle', '💧 Needs a drink', 4, 0, 'player'],
      ['towel', '🧻 Wants a towel', 8, -5, 'player'],
      ['ice', '🧊 Ice for the ankle', -9, 0, 'player'],
      ['food', '🌭 Food for the bus', 2, -7, 'player'],
    ],
  },
  'stats/half': {
    title: 'Halftime sheets',
    goal: 'Print, collect and deliver. Everyone needs the numbers now.',
    top: 0x2b4f86,
    piles: [
      ['sheet', 'Printer', 0, -7.9],
      ['sheet', 'Printer', 0, 8.3],
    ],
    asks: [
      ['sheet', '📋 Home coach', -8, -7, 'coach'],
      ['sheet', '📋 Visiting coach', 8, -7, 'coach2'],
      ['sheet', '🎙️ Radio booth', 13.5, 4, 'press'],
      ['sheet', '📰 Press row', -13.5, 3, 'press'],
      ['sheet', '📺 TV reporter', 6, 7.4, 'press'],
      ['sheet', '🦓 Officials', -5, 5, 'press'],
    ],
  },
  'hype/pre': {
    title: 'Load up',
    goal: 'Shirts, noise sticks and snacks to every section before tip-off.',
    top: 0xe0532a,
    piles: [
      ['tee', 'Shirts', 0, -3],
      ['stick', 'Noise sticks', 5, -1],
      ['snack', 'Popcorn', -5, -1],
    ],
    asks: [
      ['tee', '👕 Shirts, section 101', -10, 8.4, 'fan'],
      ['stick', '🥁 Sticks, section 103', -4, 8.4, 'fan'],
      ['tee', '👕 Shirts, section 105', 3, 8.4, 'fan'],
      ['stick', '🥁 Sticks, section 107', 9.5, 8.4, 'fan'],
      ['snack', '🍿 Popcorn for the kids', 14.6, 3, 'kid'],
      ['tee', '👕 Load the cannon', -14.6, -2],
      ['snack', '🍿 Contest winner', -14.4, 4, 'kid'],
    ],
  },
};
RUNS['stats/post'] = { ...RUNS['stats/half'], title: 'Final box score', goal: 'The final numbers go out before anyone leaves.' };

export class Runner extends Floor {
  setup() {
    const D = (this.D = RUNS[`${this.role1}/${this.key}`]),
      col = this.m.arena.color;
    this.title = D.title;
    this.goal = D.goal;
    this.target = 9;
    if (this.key === 'pre') this.m.arena.setFill(0.45);
    this.floor(staff(4, 'run' + this.role1, { top: D.top }), {
      x: 0,
      z: 2,
      speed: 5.6,
      cam: { h: 6.2, d: 7.8, f: 46, sx: 0.94, k: 1, ahead: 1.3, lim: [-13, 13] },
    });
    this.col = col;
    this.asks = [];
    this.blocks0 = [];
    for (const [k, n, x, z] of D.piles) {
      const g = new T.Group();
      add(g, rbox(1.2, 0.06, 0.6, 0.02), M(0xc9ced6, 0.4, 0.5), 0, 0.82, 0);
      for (const a of [-0.52, 0.52]) for (const b of [-0.22, 0.22]) add(g, cyl(0.02, 0.02, 0.8, 10), M(0x30353d, 0.4, 0.5), a, 0.4, b);
      for (let i = 0; i < 5; i++) {
        const o = make(k, col);
        o.position.set(-0.4 + i * 0.2, 0.86, (i % 2) * 0.14 - 0.07);
        g.add(o);
      }
      const s = sign([n.toUpperCase()], 1, 0.24, '#0f1318', '#ffd34d');
      s.position.set(0, 1.55, 0);
      g.add(s);
      this.prop(g, x, z);
      this.blocks0.push([x, z, 1.2, 0.6]);
      this.spot({ x, z, r: 1.5, y: 1.9, k, first: -0.2, label: () => (this.held === k ? null : `Take ${n.toLowerCase()}`), tap: () => this.take(k) });
    }
    this.o.blocks = this.blocks0;
    this.gT = 0;
    for (const s of [-1, 1])
      this.mate(
        { seed: 5 + s, top: D.top },
        {
          x: 6 * s,
          z: 3,
          v: 2.7,
          find: now => {
            // Coworkers take whatever you are furthest from.
            const a = this.asks.filter(q => !q.by && q.k !== this.held && (now || q.p < 0.72)).sort((p, q) => this.dist(q.s) - this.dist(p.s))[0],
              pl = a && this.spots.filter(q => q.k === a.k && !q.ask).sort((p, q) => Math.hypot(p.x - 6 * s, p.z) - Math.hypot(q.x - 6 * s, q.z))[0];
            if (!a) return null;
            a.by = 1;
            return {
              ok: () => this.asks.includes(a),
              off: () => (a.by = 0),
              steps: [
                { x: pl.x, z: pl.z + 0.75, t: 0.6, act: 'serve', do: m => m.carry(make(a.k, col)) },
                {
                  x: a.x,
                  z: a.z + 0.7,
                  r: 0.5,
                  t: 0.6,
                  act: 'serve',
                  do: m => {
                    m.carry(null);
                    this.done1(a);
                    m.helped();
                  },
                },
              ],
            };
          },
        },
      );
  }
  way(x, z) {
    return [x, z];
  }
  take(k) {
    this.held = k;
    this.carry(make(k, this.col));
    this.act('serve', 0.3);
    this.au.click();
  }
  ask() {
    const D = this.D,
      L = D.asks.filter(a => !this.asks.some(q => q.x === a[2] && q.z === a[3]) && a !== this.last);
    const A = (this.last = pickOne(L)),
      [k, text, x, z, who] = A,
      a = { k, x, z, p: 1, text };
    if (who) {
      const n = Math.floor(Math.random() * 60);
      if (who === 'coach' || who === 'coach2') {
        a.a = new Actor(coachSpec(who === 'coach' ? 0 : 1, 0x2a3346));
        a.a.at(x, z, 0);
        this.m.group.add(a.a.root);
        (this.crowd ??= []).push(a.a);
      } else
        a.a = this.person(
          20 + n,
          x,
          z,
          0,
          who === 'player' ? { top: this.m.kits[0].court, bottom: this.m.kits[0].court, outfit: 'sport' } : who === 'kid' ? { scale: 0.68 } : {},
        );
      a.a.face(this.x, this.z);
      a.a.play(who === 'fan' || who === 'kid' ? 'handsup' : 'talk');
    }
    a.tag = this.tag(h('span', {}, text));
    a.s = this.spot({
      x,
      z,
      r: 1.6,
      y: 2.2,
      ask: a,
      first: 0.3,
      label: () => (this.held === k ? (who ? 'Hand it over' : 'Put it down') : null),
      tap: () => {
        this.hit(pickOne(['Just in time', 'Exactly what they needed', 'Sorted']), 9 + Math.round(a.p * 8));
        this.act('serve', 0.4);
        this.carry(null);
        this.held = null;
        this.done1(a);
      },
    });
    this.asks.push(a);
    this.pin1();
  }
  // Close enough to throw it? Feet still, or it goes over their head.
  far1() {
    return this.asks.find(a => a.k === this.held && a.a && this.dist(a) > 1.6 && this.dist(a) < 6.5);
  }
  second() {
    return this.held && this.far1() ? 'Toss it' : null;
  }
  second2() {
    const a = this.far1();
    if (!a) return;
    const ok = Math.hypot(this.vx, this.vz) < 2.2,
      k = this.held;
    this.held = null;
    this.lob(make(k, this.col), a.x, ok ? 1.3 : 2.6, a.z, () => {
      if (!this.asks.includes(a)) return;
      if (!ok) return this.miss('Over their head. Set your feet first');
      this.hit('Nice throw, right in the hands', 13 + Math.round(a.p * 8));
      this.done1(a);
    });
  }
  pin1() {
    this.ui.pinSet(this.asks.map(a => ({ pos: new T.Vector3(a.x, 2.25, a.z), node: a.tag.node })));
  }
  done1(a) {
    this.asks = this.asks.filter(q => q !== a);
    this.unspot(a.s);
    if (a.a) {
      a.a.play('clap');
      this.after(1.1, () => this.part(a.a));
    } else {
      const o = this.prop(make(a.k, this.col), a.x, a.z, 0.02);
      this.after(9, () => o.removeFromParent());
    }
    this.pin1();
  }
  tick(dt) {
    if ((this.gT -= dt) < 0 && this.asks.length < 3) {
      this.ask();
      this.gT = 3.4 / this.rush;
    }
    for (const a of [...this.asks]) {
      if (!a.by) a.p -= (dt / 22) * this.rush;
      this.gauge(a.tag.bar, a.p);
      if (a.p < 0) {
        this.miss('Too late for that one');
        this.done1(a);
      }
    }
    const near = L => L.sort((p, q) => this.dist(p) - this.dist(q))[0];
    const t = this.asks.filter(a => !a.by).sort((p, q) => p.p - q.p),
      mine = t.find(a => a.k === this.held);
    this.aim = mine ? mine.s : t[0] ? near(this.spots.filter(s => s.k === t[0].k && !s.ask)) : null;
    this.task(
      mine ? mine.text.replace(/^\S+ /, '') : t[0] ? `Fetch the ${this.D.piles.find(p => p[0] === t[0].k)[1].toLowerCase()}` : 'All covered for now',
      t[0] && !mine ? t[0].text : '',
    );
  }
  status() {
    return `${this.good} delivered`;
  }
  close() {
    super.close();
    if (this.key === 'pre') this.m.arena.setFill(this.app.day.fill);
  }
}

// ================= TEAM ASSISTANT: ON THE BENCH ======================================
const CARE = {
  bottle: ['💧 Thirsty', 'Hand them water', 0.09],
  towel: ['🥵 Soaked', 'Hand them a towel', 0.05],
  ice: ['🧊 Sore knee', 'Put ice on it', 0.07],
  tape: ['🩹 Jammed finger', 'Tape it up', 0.05],
};
export class Assist extends Floor {
  setup() {
    this.title = 'Bench duty';
    // Low graphics leaves the bench empty, but here the bench is the job.
    this.m.bench1 = true;
    for (let i = 5; i < 9; i++) this.m.man(0, i);
    this.goal = 'Water, towels, ice and tape. Fresh legs win fourth quarters.';
    this.target = 12;
    this.stage = true;
    this.floor(staff(4, 'assist', { top: 0x1f5f8a }), {
      x: -7,
      z: -8.35,
      yaw: 0,
      flip: 1,
      speed: 4.8,
      box: [-13.4, -8.75, -1.4, 7],
      cam: { h: 3.9, d: 5.2, f: 52, sx: 1, k: 1, ahead: 5, ly: 1, lim: [-12, -3] },
    });
    this.bound = () => {
      if (this.closed && this.z > -7.95 && Math.abs(this.x) < 14.75) this.z = Math.max(-7.95, this.z - 0.16);
      // The bench itself is solid.
      if (this.x > -10.9 && this.x < -4.2) this.z = Math.max(this.z, -8.62);
    };
    const col = this.m.kits[0].court;
    // Hydration at the far end of the bench, medical by the scorer's table.
    const cart = (x, name, kinds) => {
      const g = new T.Group();
      add(g, rbox(1.3, 0.72, 0.42, 0.04), M(0x1f5f8a, 0.5), 0, 0.42, 0);
      add(g, rbox(1.36, 0.05, 0.48, 0.02), M(0xe9ebee, 0.4), 0, 0.8, 0);
      for (const w of [-0.5, 0.5]) add(g, cyl(0.07, 0.07, 0.05, 20), M(0x15181d, 0.6), w, 0.07, 0.2, Math.PI / 2);
      const s = sign([name], 1.2, 0.24, '#0f1318', '#cfe2f5');
      s.position.set(0, 1.45, 0);
      s.rotation.y = Math.PI;
      g.add(s);
      kinds.forEach((k, i) => {
        for (let j = 0; j < 3; j++) {
          const o = make(k, col);
          o.position.set(-0.45 + i * 0.6 + j * 0.14, 0.83, 0);
          g.add(o);
        }
        this.spot({
          x: x - 0.33 + i * 0.66,
          z: -8.4,
          fz: -1,
          r: 0.72,
          y: 1.5,
          k,
          label: () => (this.held === k ? null : `Take ${{ bottle: 'water', towel: 'a towel', ice: 'an ice pack', tape: 'tape' }[k]}`),
          tap: () => {
            this.held = k;
            this.carry(make(k, col));
            this.act('serve', 0.3);
            this.au.click();
          },
        });
      });
      this.prop(g, x, -9.05);
    };
    cart(-12.1, 'HYDRATION', ['bottle', 'towel']);
    cart(-2.6, 'TREATMENT', ['ice', 'tape']);
    this.needs = [];
    this.gT = 1.5;
    this.gave = 0;
    this.mate(
      { seed: 6, top: 0x1f5f8a },
      {
        x: -3.7,
        z: -8.5,
        yaw: 0,
        v: 2.6,
        find: now => {
          const n = this.needs.filter(q => !q.by && q.k !== this.held && (now || q.p < 0.6)).sort((a, b) => this.dist(b.s) - this.dist(a.s))[0];
          if (!n) return null;
          n.by = 1;
          const c = this.spots.find(s => s.k === n.k && !s.need);
          return {
            ok: () => this.needs.includes(n),
            off: () => (n.by = 0),
            steps: [
              { x: c.x, z: -8.3, fz: -1, t: 0.6, act: 'serve', do: m => m.carry(make(n.k, col)) },
              {
                x: () => this.sx(n.s),
                z: () => this.sz(n.s) + 0.15,
                r: 0.6,
                fz: -1,
                t: 0.7,
                act: 'serve',
                do: m => {
                  m.carry(null);
                  this.treat(n);
                  m.helped();
                },
              },
            ],
          };
        },
      },
    );
  }
  // Seats fill in the same order the match puts players on them.
  sitters() {
    const st = this.m.arena.benchSeats(-1);
    return [...this.m.men.values()]
      .filter(m => m.t === 0 && !this.m.on.includes(m))
      .slice(0, st.length)
      .map((m, i) => ({ r: m.r, x: st[i][0] }));
  }
  ask(kind) {
    const S = this.S,
      brk = S.phase === 'timeout' || S.phase === 'break',
      busy = this.needs.map(n => n.r);
    let who;
    if (brk) {
      // The five on the floor come to you in a timeout.
      const i = pickOne([0, 1, 2, 3, 4].filter(i => !busy.includes(S.pl[i].r)));
      if (i == null) return;
      who = { r: S.pl[i].r, x: () => this.m.on[i].h.root.position.x, z: () => this.m.on[i].h.root.position.z - 0.55 };
    } else {
      const L = this.sitters().filter(s => !busy.includes(s.r));
      if (!L.length) return;
      // Whoever is most tired asks first.
      const E = this.sim.bench[0],
        s = L.sort((a, b) => E[a.r].energy + Math.random() * 0.4 - E[b.r].energy - Math.random() * 0.4)[0];
      who = { r: s.r, x: s.x, z: -8.5 };
    }
    const k = kind || pickOne(brk ? ['bottle', 'bottle', 'towel'] : ['bottle', 'towel', 'ice', 'tape']),
      [text, act, en] = CARE[k],
      p = this.m.rosters[0][who.r],
      n = { k, r: who.r, p: 1, en, brk, name: `#${p.number} ${p.name.split(' ').pop()}` };
    n.tag = this.tag(h('span', {}, `${text}: #${p.number}`));
    n.s = this.spot({
      x: who.x,
      z: who.z,
      fz: brk ? 0.6 : -1,
      r: brk ? 1.1 : 0.85,
      y: brk ? 2.4 : 1.7,
      need: n,
      first: 0.3,
      label: () => (this.held === k ? act : null),
      tap: () => {
        this.hit(`${n.name} is good to go`, 9 + Math.round(n.p * 8));
        this.act('serve', 0.4);
        this.held = null;
        this.carry(null);
        this.gave++;
        this.treat(n);
      },
    });
    this.needs.push(n);
    this.pin1();
  }
  far1() {
    return this.needs.find(n => n.k === this.held && this.dist(n.s) > 1.4 && this.dist(n.s) < 6);
  }
  second() {
    return this.held && this.far1() ? 'Toss it' : null;
  }
  second2() {
    const n = this.far1();
    if (!n) return;
    const ok = Math.hypot(this.vx, this.vz) < 2,
      k = this.held;
    this.held = null;
    this.lob(make(k, this.m.kits[0].court), this.sx(n.s), ok ? 1.1 : 2.4, this.sz(n.s), () => {
      if (!this.needs.includes(n)) return;
      if (!ok) return this.miss('Sailed over the bench. Set your feet first');
      this.hit(`${n.name} catches it one-handed`, 13 + Math.round(n.p * 8));
      this.gave++;
      this.treat(n);
    });
  }
  pin1() {
    this.ui.pinSet(
      this.needs.map((n, i) => ({ pos: () => V.set(this.sx(n.s), n.s.y + (i % 2) * 0.5, n.brk ? this.sz(n.s) + 0.5 : -9.2), node: n.tag.node })),
    );
  }
  treat(n) {
    this.sim.lift(n.r, n.en);
    if (!n.brk) {
      const o = this.prop(make(n.k, this.m.kits[0].court), this.sx(n.s), -9.0, 0.62);
      this.after(3, () => o.removeFromParent());
    }
    this.lose(n);
  }
  lose(n) {
    this.needs = this.needs.filter(q => q !== n);
    this.unspot(n.s);
    this.pin1();
  }
  tick(dt) {
    const S = this.S,
      brk = S.phase === 'timeout';
    if (brk !== this.wasB) {
      this.wasB = brk;
      // Everyone changes places when a timeout starts or ends.
      this.needs.filter(n => n.brk !== brk).forEach(n => this.lose(n));
      if (brk) {
        this.ask('bottle');
        this.ask('towel');
        this.ask('bottle');
      }
    }
    if ((this.gT -= dt) < 0 && this.needs.length < (brk ? 3 : 2)) {
      this.ask();
      this.gT = (brk ? 2 : 4.2) / this.rush;
    }
    const sit = this.sitters();
    for (const n of [...this.needs]) {
      // A substitute who checks in takes the problem onto the floor.
      if (!n.brk && !sit.some(s => s.r === n.r)) {
        this.lose(n);
        continue;
      }
      if (!n.brk) n.s.x = sit.find(s => s.r === n.r).x;
      if (!n.by) n.p -= (dt / (n.brk ? 13 : 19)) * this.rush;
      this.gauge(n.tag.bar, n.p);
      if (n.p < 0) {
        this.miss(`${n.name} never got ${{ bottle: 'a drink', towel: 'a towel', ice: 'any ice', tape: 'taped' }[n.k]}`);
        this.lose(n);
      }
    }
    const t = this.needs.filter(n => !n.by).sort((a, b) => a.p - b.p),
      m = t.find(n => n.k === this.held);
    this.aim = m ? m.s : t[0] ? this.spots.find(s => s.k === t[0].k && !s.need) : null;
    this.task(
      m
        ? `Take it to ${m.name}`
        : t[0]
          ? `${t[0].name}: fetch ${{ bottle: 'water', towel: 'a towel', ice: 'ice', tape: 'tape' }[t[0].k]}`
          : 'Bench is happy. Watch the game',
      brk ? 'Timeout: they all want something' : '',
    );
  }
  status() {
    const L = this.sim.bench[0].slice(0, 5);
    return `Legs ${Math.round((100 * L.reduce((a, b) => a + b.energy, 0)) / 5)}%`;
  }
  result() {
    return {
      grade: this.grade(),
      lines: [
        ['Players looked after', this.good],
        ['Left waiting', this.bad],
        ['Helped by the crew', this.team || 0],
        ['Best streak', this.best],
      ],
    };
  }
}

// ================= HYPE CREW ==========================================================
const flag = c => {
  const g = new T.Group();
  add(g, cyl(0.018, 0.018, 2.6, 12), M(0xd9dde3, 0.3, 0.7), 0, 0.9, 0);
  const f = new T.Mesh(new T.PlaneGeometry(1.5, 0.95, 18, 6).translate(0.76, 0, 0), M(c, 0.8, 0, { side: T.DoubleSide }));
  f.position.y = 1.7;
  g.add(f);
  const s = sign(['HYPE'], 1, 0.4, '#' + c.toString(16).padStart(6, '0'));
  s.position.set(0.76, 0, 0.01);
  f.add(s);
  g.userData.f = f;
  return g;
};
const cannon = () => {
  const g = new T.Group();
  add(g, cyl(0.085, 0.085, 0.75, 36), M(0xe0532a, 0.35), 0, 0.12, 0.16, 1.25);
  add(g, cyl(0.097, 0.097, 0.05, 36), M(0x20242c, 0.4), 0, 0.235, 0.51, 1.25);
  add(g, cyl(0.06, 0.06, 0.34, 28), M(0xc9ced6, 0.3, 0.8), 0, 0, 0.04, 1.25);
  add(g, rbox(0.04, 0.15, 0.06, 0.01), M(0x20242c, 0.5), 0, 0, 0.22);
  return g;
};
const ROWS = [
  ['lower rows', 0.45, 12, 1.4],
  ['middle rows', 0.67, 16, 3.4],
  ['upper deck', 0.9, 21, 8],
];
export class Hype extends MascotLive {
  setup() {
    this.stage = true;
    super.setup();
    this.title = 'Hype crew';
    this.goal = 'Shirts to every row, sticks in every hand, the flag round the floor.';
    this.target = 10;
    const col = this.m.arena.color;
    for (const s of [-1, 1])
      this.mate(
        { seed: 4 + s, top: 0xe0532a, cap: 0xe0532a },
        {
          x: 6 * s,
          z: 8.95,
          v: 3.4,
          idle: 'clap',
          find: () => {
            // They work their own end of the rail with hand throws.
            const x = s * (4 + Math.random() * 9);
            return {
              steps: [
                {
                  x,
                  z: 8.8,
                  fz: 1,
                  act: 'cannon',
                  t: 0.9,
                  on: m => m.carry(tee(col)),
                  do: m => {
                    m.carry(null);
                    this.shoot(m.x, m.z, 0, 6 + Math.random() * 4, 1);
                    m.helped();
                    m.wait = 5;
                  },
                },
              ],
            };
          },
        },
      );
  }
  body() {
    return staff(6, 'hype', { top: 0xe0532a, cap: 0xe0532a });
  }
  // The home side hit a three: shirts are on the crew.
  three() {
    this.tee3 = 1;
    this.ui.toast('👕 Home three! Load the cannon', 'good');
    if (this.job && !this.job.over && this.job.k !== 'rows') this.next();
  }
  get kinds() {
    return this.tee3 ? ['rows'] : this.S.phase === 'timeout' ? ['flag', 'trick'] : ['rows', 'five', 'rows', 'flag', 'dance'];
  }
  get signs() {
    return { five: '🥁 Hand out sticks', rows: '👕 They want shirts', flag: '🚩 Flag run', trick: '🎩 Trick shot', dance: '🕺 Lead a dance' };
  }
  event(e) {
    // A timeout belongs to you: drop everything and take the floor.
    if (e.k === 'timeout' && !['flag', 'trick'].includes(this.job?.k) && !this.tk) this.next();
  }
  rig(J) {
    const c = this.m.arena.color;
    if (this.fl) {
      this.fl = null;
      this.carry(null);
    }
    if (J.k === 'five')
      J.kids.forEach(a => {
        a.gift = stick(c);
      });
    if (J.k === 'rows') {
      this.fl = cannon();
      this.carry(this.fl, 0.12);
      const [n, at, z, y] = pickOne(ROWS);
      J.row = n;
      const side = J.side;
      J.mark = this.prop(
        new T.Mesh(
          new T.RingGeometry(0.7, 0.95, 44),
          new T.MeshBasicMaterial({ color: 0xffd34d, side: T.DoubleSide, transparent: true, opacity: 0.9, depthTest: false }),
        ),
        side ? side * (z + 5.6) : J.x,
        side ? J.z : z,
        y + 1,
      );
      J.mark.lookAt(this.app.stage.camera.position);
      J.s = this.spot({
        x: J.x,
        z: J.z,
        fx: side ? side : 0,
        fz: side ? 0 : 1,
        r: 1.4,
        y: 2.3,
        label: () => `Hold: aim for the ${n}`,
        hold: () => ({ t: 1.5, green: 1, at, w: 0.09, pose: 'cannon', done: (p, ok) => this.launch(p, ok, at) }),
      });
    }
    if (J.k === 'flag') {
      this.fl = flag(c);
      this.carry(this.fl, 0.1);
      const open = this.S.phase === 'timeout';
      J.pts = open
        ? [
            [9, 3],
            [0, -3],
            [-9, 3],
            [0, 5],
          ]
        : shuffle([-13, 13])
            .concat([0])
            .map(x => [x, 8.8]);
      J.i = 0;
      J.s = this.spot({ x: J.pts[0][0], z: J.pts[0][1], r: 0, y: 2.6, label: () => null });
      J.open = open;
    }
  }
  launch(p, ok, at) {
    const J = this.job;
    this.shoot(this.x, this.z, this.me.root.rotation.y, 6 + p * 7.5, 3);
    if (ok && this.tee3) {
      this.pts += 10;
      this.tee3 = 0;
      return this.win('Tees for three! The building goes up');
    }
    if (ok) {
      // Lower, middle and upper in one shift: nobody was left out.
      const R = (this.lv3 ??= new Set()).add(J.row);
      if (R.size === 3) {
        R.clear();
        this.pts += 15;
        return this.win('Every level has a shirt now!');
      }
      return this.win(`Straight into the ${J.row}`);
    }
    this.tee3 = 0;
    this.miss(p > at ? 'Over their heads' : 'Dropped short');
    if (++J.n > 1) this.next();
  }
  text1(J) {
    if (J.k === 'rows') return [`Fire shirts into the ${J.row}`, 'Let go in the green'];
    if (J.k === 'flag') return [J.open ? 'Timeout! Run the flag round the floor' : 'Run the flag along the rail', `${J.i} of ${J.pts.length}`];
    if (J.k === 'five') return ['Run along the line and hand out noise sticks', `${J.n} of 6`];
    if (J.k === 'trick') return [`Timeout! ${J.tk?.name} from the spot`, 'Let go in the green'];
    return ['Get there and dance on the beat', '●'.repeat(1 + (Math.floor(this.t * 2) % 4))];
  }
  slap(a) {
    a.root.add(a.gift);
    a.gift.position.set(0, 1.62, 0.12);
    a.gift.scale.setScalar(1.3);
  }
  tick(dt) {
    super.tick(dt);
    const J = this.job;
    if (this.fl?.userData.f) {
      const f = this.fl.userData.f,
        p = f.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(this.t * 9 - p.getX(i) * 4) * 0.09 * p.getX(i));
      p.needsUpdate = true;
    }
    if (J.k !== 'flag' || J.over) return;
    if (Math.hypot(J.s.x - this.x, J.s.z - this.z) < 1.1) {
      J.i++;
      this.au.tone(500 + J.i * 90, 0.08, { v: 0.12 });
      this.m.arena.cheer(0.6 + J.i * 0.1, 1.5);
      if (J.i >= J.pts.length) {
        this.fl = null;
        this.carry(null);
        this.act('jumpjoy', 1);
        return this.win('The whole place is waving back');
      }
      [J.s.x, J.s.z] = J.pts[J.i];
    }
  }
  status() {
    return `${this.good} big moments`;
  }
  result() {
    const r = super.result();
    r.lines.push(['Shirts from the crew', this.team || 0]);
    return r;
  }
}
