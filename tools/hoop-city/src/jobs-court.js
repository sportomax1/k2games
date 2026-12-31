// Off-the-ball work for the player, coach and referee: locker-room recovery,
// autographs, the tactics board, the handshake line, equipment checks and
// replay review. Everything is done by hand rather than picked from a list.
import * as T from 'three';
import { h, css } from './ui.js';
import { abbr } from './data.js';
import { Actor, npc, coachSpec, boss } from './people.js';
import { clamp, lerp } from './anim.js';
import { C } from './sim.js';
import { V, pickOne, shuffle, userLook } from './shift.js';
import { Station, panel, label } from './station.js';
import { Pen, path } from './hands.js';
import { Locker, Tunnel, BoardRoom, PROP, magnet } from './sets.js';
import { M, rbox } from './venues.js';

// ================= PLAYER: HALFTIME =================================================
const NEED = {
  bottle: [['head', 0.02, '💧 Thirsty']],
  ice: [
    ['shinL', 0.05, '🧊 Sore knee'],
    ['shinR', 0.05, '🧊 Knee took a knock'],
    ['uarmL', 0, '🧊 Tight shoulder'],
  ],
  towel: [['neck', 0.05, '🔥 Overheating']],
  tape: [
    ['footL', 0.06, '🩹 Rolled ankle'],
    ['farmR', 0, '🩹 Jammed wrist'],
  ],
  banana: [['handR', 0.04, '🍌 Low on fuel']],
};
export class Recovery extends Station {
  get dur() {
    return Math.min(45, this.app.opt.shift);
  }
  setup() {
    this.title = 'Locker room';
    this.goal = 'Get your player ready for the second half.';
    this.target = 9;
    const top = [...this.sim.box(0)].sort((a, b) => b.min - a.min || b.pts - a.pts)[0]?.i ?? 0;
    this.star = new Actor({ ...userLook(this.app, top) });
    const H = this.open(new Locker(this.app.sel.mine, this.m.kits[0].court, this.star));
    this.needs = [];
    ['bottle', 'ice', 'towel', 'tape', 'banana'].forEach((k, i) => {
      const o = PROP[k](this.m.kits[0].court);
      o.position.set(-0.84 + i * 0.42, 0.77, 0.72);
      o.scale.setScalar(1.25);
      this.v.group.add(o);
      H.add({ obj: o, kind: k, grab: true, r: 48, y: 0.06 });
    });
    this.task('Drag each item to where it is needed');
    this.nT = 0.3;
  }
  bone(b, y, out = new T.Vector3()) {
    this.star.h.b[b].getWorldPosition(out);
    out.y += y;
    out.z += 0.07;
    return out;
  }
  ask() {
    const free = Object.keys(NEED).filter(k => !this.needs.some(n => n.k === k));
    const k = pickOne(free);
    const [b, y, text] = pickOne(NEED[k]);
    const n = { k, b, y, t: 1, tag: this.tag(h('span', {}, text)) };
    n.d = this.hands.drop({
      at: () => this.bone(b, y),
      r: 62,
      take: q => q.kind === k,
      put: q => this.treat(n, q),
      no: () => this.miss('That will not help there'),
    });
    this.needs.push(n);
    this.pins();
  }
  pins() {
    this.ui.pinSet(this.needs.map((n, i) => ({ pos: () => this.bone(n.b, n.y).add(V.set(i % 2 ? 0.52 : -0.52, 0.08, 0)), node: n.tag.node })));
  }
  treat(n, q) {
    this.hands.remove(n.d);
    this.needs = this.needs.filter(x => x !== n);
    this.pins();
    // The item stays in place for a moment while the player uses it.
    const o = q.obj.clone();
    this.bone(n.b, n.y, o.position);
    this.v.group.add(o);
    this.after(2.2, () => o.removeFromParent());
    this.hit({ bottle: 'Hydrated', ice: 'Iced', towel: 'Cooled down', tape: 'Taped up', banana: 'Refueled' }[n.k], 9 + Math.round(n.t * 7));
    this.star.play(n.k === 'bottle' ? 'drink' : 'sit', {});
    this.after(1.6, () => this.star.play('sit'));
    // One hand on each job: two in quick time and the player is grateful.
    if (this.t - (this.lastT ?? -9) < 2.2) {
      this.pts += 8;
      this.ui.toast('Both hands busy. “You are the best”', 'good');
    }
    this.lastT = this.t;
    if (this.good % 4 === 0 && !this.br) this.breathe();
    return false;
  }
  breathe() {
    this.needs.forEach(n => this.hands.remove(n.d));
    this.needs = [];
    this.pins();
    this.br = { c: 0, on: false };
    this.task('Deep breath: press and hold, let go in the green');
    this.brt = this.hands.add({
      at: () => this.bone('chest', 0.02),
      r: 90,
      call: true,
      hold: () => (this.br.on = true),
      up: () => {
        const c = this.br.c;
        this.br = null;
        this.hands.remove(this.brt);
        this.app.meter(null);
        this.task('Drag each item to where it is needed');
        Math.abs(c - 0.82) < 0.1 ? this.hit('Heart rate down', 16) : this.miss(c < 0.72 ? 'Let go too soon' : 'Held it too long');
        this.nT = 0.5;
      },
    });
  }
  run(dt) {
    if (this.br) {
      if (this.br.on) this.br.c = Math.min(1.12, this.br.c + dt * 0.42);
      this.star.h.b.chest.scale.setScalar(1 + this.br.c * 0.05);
      return this.app.meter(this.bone('chest', 0.1), this.br.c, 0.82, 0.1);
    }
    this.star.h.b.chest.scale.setScalar(1);
    this.nT -= dt;
    if (this.nT < 0 && this.needs.length < 2) {
      this.ask();
      this.nT = 1.6;
    }
    for (const n of [...this.needs]) {
      n.t -= (dt / 10) * this.rush;
      this.gauge(n.tag.bar, n.t);
      if (n.t < 0) {
        this.hands.remove(n.d);
        this.needs = this.needs.filter(x => x !== n);
        this.pins();
        this.miss('Too slow, still sore');
      }
    }
  }
  hint() {
    if (this.br) return { a: this.bone('chest', 0.02), how: 'hold', until: () => !this.br || this.br.c >= 0.82 };
    const n = this.needs[0],
      q = n && this.hands.things.find(t => t.kind === n.k);
    return q && { a: this.hands.where(q, new T.Vector3()), b: this.bone(n.b, n.y), how: 'drag' };
  }
  close() {
    const k = Math.min(0.16, this.good * 0.018);
    this.sim.lift(null, k);
    this.gain = k;
  }
  result() {
    return {
      grade: this.grade(),
      lines: [
        ['Treated', this.good],
        ['Missed', this.bad],
        ['Team energy', '+' + Math.round(Math.min(16, this.good * 1.8)) + '%'],
      ],
    };
  }
}

// ================= PLAYER: AUTOGRAPH LINE ===========================================
const ART = {
  ball(x, W, H) {
    const g = x.createRadialGradient(W * 0.42, H * 0.36, 20, W / 2, H / 2, H * 0.52);
    g.addColorStop(0, '#f08a3c');
    g.addColorStop(1, '#a8501c');
    x.fillStyle = g;
    x.beginPath();
    x.arc(W / 2, H / 2, H * 0.48, 0, 7);
    x.fill();
    x.strokeStyle = '#2a1509';
    x.lineWidth = 6;
    x.stroke();
    for (const s of [-1, 1]) {
      x.beginPath();
      x.arc(W / 2 + s * H * 0.62, H / 2, H * 0.44, 0, 7);
      x.save();
      x.beginPath();
      x.arc(W / 2, H / 2, H * 0.48, 0, 7);
      x.clip();
      x.beginPath();
      x.arc(W / 2 + s * H * 0.66, H / 2, H * 0.42, 0, 7);
      x.stroke();
      x.restore();
    }
  },
  jersey(x, W, H, o) {
    x.fillStyle = css(o.color);
    x.beginPath();
    for (const [i, [a, b]] of [
      [0.24, 0.02],
      [0.36, 0.02],
      [0.42, 0.16],
      [0.58, 0.16],
      [0.64, 0.02],
      [0.76, 0.02],
      [0.8, 0.34],
      [0.88, 0.46],
      [0.88, 0.98],
      [0.12, 0.98],
      [0.12, 0.46],
      [0.2, 0.34],
    ].entries())
      x[i ? 'lineTo' : 'moveTo'](a * W, b * H);
    x.fill();
    label(x, o.team, W / 2, H * 0.28, H * 0.11);
    label(x, String(o.num), W / 2, H * 0.84, H * 0.24, 'rgba(255,255,255,.4)');
  },
  card(x, W, H, o) {
    x.fillStyle = '#f5f1e6';
    x.beginPath();
    x.roundRect(W * 0.1, H * 0.03, W * 0.8, H * 0.94, 18);
    x.fill();
    x.fillStyle = css(o.color);
    x.fillRect(W * 0.13, H * 0.07, W * 0.74, H * 0.2);
    label(x, o.name.toUpperCase(), W / 2, H * 0.17, H * 0.13, '#fff', 'center', W * 0.7);
    label(x, `#${o.num}   ${o.team}`, W / 2, H * 0.88, H * 0.09, '#333');
  },
  poster(x, W, H, o) {
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#fff');
    g.addColorStop(1, '#dfe6ee');
    x.fillStyle = g;
    x.fillRect(W * 0.04, H * 0.03, W * 0.92, H * 0.94);
    x.fillStyle = css(o.color);
    x.fillRect(W * 0.04, H * 0.03, W * 0.92, H * 0.16);
    label(x, 'HOOP CITY', W / 2, H * 0.115, H * 0.11);
    x.globalAlpha = 0.14;
    label(x, String(o.num), W / 2, H * 0.58, H * 0.6, css(o.color));
    x.globalAlpha = 1;
  },
};
export class Autographs extends Station {
  get dur() {
    return Math.min(50, this.app.opt.shift);
  }
  setup() {
    this.title = 'Autograph line';
    this.goal = 'Sign for the fans along the tunnel.';
    this.verb = 'Pen down';
    this.target = 6;
    const K = this.m.kits[0],
      p = this.app.rosters[this.app.sel.mine][0];
    const H = this.open(new Tunnel(this.app.sel.mine, K.court));
    this.o = { color: K.court, team: abbr(this.app.sel.mine), num: p.number, name: p.name.split(' ').pop() };
    this.p = panel(0.92, 0.69, 700, { clear: 1 });
    this.v.group.add(this.p.m);
    this.pen = new Pen({ canvas: this.p.c, texture: this.p.t, aspect: 0.92 / 0.69, width: 11, reach: 0.05, color: '#15171c' });
    H.board(this.p.m, (k, u, v) => {
      if (!this.on) return;
      this.pen.stroke(k, u, v);
      if (this.pen.done >= 0.94) this.signed();
    });
    this.task('Trace the dotted signature');
    this.next();
  }
  // A signature: a few loops with an underline that sweeps back.
  sig() {
    const n = 2 + Math.floor(Math.random() * 2),
      P = [[0.24, 0.42]];
    for (let i = 0; i < n; i++) {
      const x = 0.28 + (i * 0.44) / n,
        w = 0.44 / n;
      P.push([x + w * 0.3, 0.68 - Math.random() * 0.08], [x + w * 0.62, 0.55], [x + w * 0.42, 0.42], [x + w * 0.95, 0.48]);
    }
    P.push([0.78, 0.5], [0.72, 0.36], [0.32, 0.33]);
    return path(P, 46);
  }
  next() {
    this.kind = pickOne(Object.keys(ART).filter(k => k !== this.kind));
    this.pen.base = (x, W, H) => {
      x.clearRect(0, 0, W, H);
      ART[this.kind](x, W, H, this.o);
    };
    this.pen.color = this.kind === 'jersey' ? '#f4f6f8' : '#15171c';
    this.pen.reset(this.sig());
    this.on = true;
    this.k = 0;
    this.wait = 1;
    this.who = pickOne(this.v.fans.slice(0, 5));
    this.tg = this.tag(
      h('span', {}, pickOne(['“For my sister!”', '“Biggest fan here!”', '“Could you sign this?”', '“We drove four hours!”', '“My first game!”'])),
    );
    this.ui.pinSet([{ pos: () => V.set(0, 1.98, 0.35), node: this.tg.node }]);
  }
  signed() {
    this.on = false;
    const q = this.pen.neat;
    this.hands.pen = null;
    q > 0.72
      ? this.hit(q > 0.9 ? 'Beautiful signature' : 'Signed', 10 + Math.round(q * 10))
      : (this.good++, (this.pts += 5), this.ui.toast('Signed, a bit wobbly'));
    this.who.play('jumpjoy');
    // Three clean ones in a row and the line takes heart: they will wait longer for you.
    this.fine = q > 0.85 ? (this.fine || 0) + 1 : 0;
    if (this.fine && this.fine % 3 === 0) {
      this.pts += 12;
      this.calm1 = 12;
      this.v.fans.forEach(a => a.play('clap'));
      this.ui.big('Neat hand', 'The whole line is watching', 1100);
    }
    this.after(0.75, () => this.next());
  }
  run(dt) {
    this.k = clamp(this.k + dt * 3.2);
    const m = this.p.m;
    m.position.set(0, lerp(1.0, 1.36, this.k), lerp(-0.5, 0.42, this.k) - (this.on ? 0 : dt * 6));
    m.scale.setScalar(lerp(0.4, 1, this.k));
    if (!this.on) return;
    this.calm1 = (this.calm1 || 0) - dt;
    this.wait -= (dt / (this.calm1 > 0 ? 24 : 15)) * this.rush;
    this.gauge(this.tg.bar, this.wait);
    if (this.wait < 0) {
      this.on = false;
      this.miss('They had to go');
      this.after(0.5, () => this.next());
    }
  }
  spotAt(g) {
    return this.p.m.localToWorld(new T.Vector3((g.u - 0.5) * this.p.w, (g.v - 0.5) * this.p.h, 0));
  }
  hint() {
    const n = this.on && this.pen.next(12);
    return n && { a: this.spotAt(n[0]), b: this.spotAt(n[1]), how: 'trace', path: () => this.pen.guide.filter(g => !g.on).map(g => this.spotAt(g)) };
  }
  result() {
    return {
      grade: this.grade(),
      lines: [
        ['Signed', this.good],
        ['Left waiting', this.bad],
        ['Best streak', this.best],
      ],
    };
  }
}

// ================= COACH: TACTICS BOARD =============================================
export const COURT_SPOTS = [
  [0.5, 0.4],
  [0.24, 0.5],
  [0.76, 0.5],
  [0.34, 0.68],
  [0.62, 0.74],
];
const PLAYS = [
  {
    n: 'Backdoor cut',
    set: 'cut',
    p: [
      [0.24, 0.5],
      [0.2, 0.6],
      [0.3, 0.8],
      [0.48, 0.86],
    ],
  },
  {
    n: 'Drive and kick',
    set: 'spread',
    p: [
      [0.5, 0.36],
      [0.56, 0.58],
      [0.52, 0.74],
      [0.7, 0.8],
      [0.88, 0.84],
    ],
  },
  {
    n: 'Curl off the screen',
    set: 'cut',
    p: [
      [0.84, 0.84],
      [0.7, 0.7],
      [0.56, 0.62],
      [0.44, 0.7],
      [0.48, 0.84],
    ],
  },
  {
    n: 'Pick and roll',
    set: 'normal',
    p: [
      [0.5, 0.38],
      [0.36, 0.46],
      [0.36, 0.62],
      [0.5, 0.76],
      [0.5, 0.86],
    ],
  },
  {
    n: 'Skip pass, corner three',
    set: 'spread',
    p: [
      [0.16, 0.5],
      [0.4, 0.46],
      [0.66, 0.62],
      [0.88, 0.84],
    ],
  },
];
const SCHEMES = [
  [
    'man',
    'Man-to-man',
    [
      [0.5, 0.48],
      [0.3, 0.54],
      [0.7, 0.54],
      [0.38, 0.72],
      [0.6, 0.76],
    ],
  ],
  [
    '2-3',
    '2-3 zone',
    [
      [0.38, 0.56],
      [0.62, 0.56],
      [0.24, 0.78],
      [0.5, 0.8],
      [0.76, 0.78],
    ],
  ],
  [
    '3-2',
    '3-2 zone',
    [
      [0.24, 0.52],
      [0.5, 0.5],
      [0.76, 0.52],
      [0.38, 0.78],
      [0.62, 0.78],
    ],
  ],
];
export const drawCourt = (x, W, H) => {
  x.fillStyle = '#f7f9fb';
  x.fillRect(0, 0, W, H);
  x.strokeStyle = '#b9c4d2';
  x.lineWidth = 5;
  const L = W * 0.06,
    R = W * 0.94,
    top = H * 0.05;
  x.strokeRect(L, top, R - L, H * 0.8);
  x.strokeRect(W * 0.41, top, W * 0.18, H * 0.34);
  x.beginPath();
  x.arc(W / 2, top + H * 0.34, W * 0.075, 0, Math.PI);
  x.moveTo(W * 0.13, top);
  x.lineTo(W * 0.13, H * 0.2);
  x.quadraticCurveTo(W * 0.2, H * 0.62, W / 2, H * 0.63);
  x.quadraticCurveTo(W * 0.8, H * 0.62, W * 0.87, H * 0.2);
  x.lineTo(W * 0.87, top);
  x.stroke();
  x.beginPath();
  x.arc(W / 2, H * 0.12, 13, 0, 7);
  x.strokeStyle = '#ff7a1f';
  x.stroke();
};
export class Board extends Station {
  // coach: pre-game plan, halftime adjustments
  get dur() {
    return Math.max(60, this.app.opt.shift);
  }
  setup() {
    const half = this.key === 'half';
    this.title = half ? 'Halftime adjustments' : 'Game plan';
    this.goal = 'Work the board. What you set carries into the game.';
    const K = this.m.kits;
    this.v0 = new BoardRoom(this.app.sel.mine, K[0].court, new Actor(this.host || boss(0, 0x1d2533, this.app.sel.mine)));
    this.open(this.v0);
    const b = this.v.b;
    this.pen = new Pen({ canvas: b.c, texture: b.t, aspect: 3.4 / 2.05, width: 12, reach: 0.034, color: '#c9252d' });
    this.mag = [];
    this.steps = this.plan?.() || (half ? ['subs', 'play', 'scheme', 'play'] : ['match', 'play', 'scheme', 'play']);
    this.plays = shuffle(PLAYS);
    this.step();
  }
  step() {
    this.mag.forEach(o => o.removeFromParent());
    this.mag = [];
    this.hands.clear();
    this.mode = this.steps.shift();
    if (!this.mode) {
      this.fin = true;
      return;
    }
    this[this.mode]();
  }
  put(num, color, u, v, ink) {
    const o = magnet(num, color, ink);
    o.position.copy(this.v.at(u, v));
    this.v.group.add(o);
    this.mag.push(o);
    return o;
  }
  note2(x, W, H, L) {
    for (const [s, u, v, size, c] of L) label(x, s, u * W, (1 - v) * H, size, c || '#33404f');
  }
  // Match-ups: defenders onto attackers, by size and quality.
  match() {
    const K = this.m.kits,
      A = this.sim.S.lineup[0].map(r => ({ p: this.m.rosters[0][r], h: this.m.heights(0)[r] })),
      B = this.sim.S.lineup[1].map(r => ({ p: this.m.rosters[1][r], h: this.m.heights(1)[r] })),
      cm = q => Math.round(q.h * 100) + ' cm';
    this.pen.base = (x, W, H) => {
      drawCourt(x, W, H);
      this.note2(x, W, H, [
        ...B.map((q, i) => [
          `${cm(q)} · ${this.threat(q.p)}`,
          COURT_SPOTS[i][0],
          COURT_SPOTS[i][1] - 0.088,
          30,
          { shooter: '#c2410c', inside: '#7c3aed' }[this.threat(q.p)] || '#5a6675',
        ]),
        ...A.map((q, i) => [cm(q), 0.14 + i * 0.18, 0.022, 30, '#1d5bb8']),
      ]);
    };
    this.pen.reset();
    this.task('Drag each defender onto a matchup', 'Closest in height guards best');
    let left = 5;
    B.forEach((q, i) => {
      const o = this.put(q.p.number, K[1].court, ...COURT_SPOTS[i]);
      const d = this.hands.drop({
        obj: o,
        r: 56,
        put: t => {
          const gap = Math.abs(t.data.h - q.h) * 100,
            best = Math.min(...this.hands.things.map(z => Math.abs(z.data.h - q.h) * 100));
          this.hands.remove(d);
          this.hands.remove(t);
          t.obj.position.copy(this.v.at(COURT_SPOTS[i][0] + 0.05, COURT_SPOTS[i][1] + 0.05, 0.05));
          gap <= Math.max(7, best + 3) ? this.hit('Good matchup', 10) : this.miss(`${Math.round(gap)} cm mismatch`);
          this.sim.shift(0, 0.01);
          if (!--left) this.after(0.8, () => this.step());
        },
      });
    });
    A.forEach((q, i) => this.hands.add({ obj: this.put(q.p.number, K[0].court, 0.14 + i * 0.18, 0.085), grab: true, r: 48, data: q }));
    this.auto = () => {
      const d = this.hands.drops[0];
      if (!d) return null;
      const q = B[this.mag.indexOf(d.obj)],
        t = [...this.hands.things].sort((a, b) => Math.abs(a.data.h - q.h) - Math.abs(b.data.h - q.h))[0];
      return { a: this.hands.where(t, new T.Vector3()), b: this.hands.where(d, new T.Vector3()), how: 'drag' };
    };
  }
  threat(p) {
    return p.r.threePointer > 84 ? 'shooter' : p.r.closeShot > 84 ? 'inside' : p.r.drivingDunk > 82 ? 'slasher' : 'balanced';
  }
  // Draw the play along the dotted route, then watch the magnet run it.
  play() {
    const P = this.plays.pop(),
      g = path(P.p, 44);
    this.pen.base = (x, W, H) => {
      drawCourt(x, W, H);
      this.note2(x, W, H, [[P.n, 0.5, 0.07, 62, '#1d2733']]);
    };
    this.pen.reset(g);
    this.task('Draw the play: ' + P.n.toLowerCase(), 'Start at the orange dot');
    const o = this.put(1, this.m.kits[0].court, ...P.p[0]);
    o.scale.setScalar(0.8);
    o.position.y += 0.13;
    let done = false;
    const b = this.hands.board(this.v.b.m, (k, u, v) => {
      if (done) return;
      this.pen.stroke(k, u, v);
      if (this.pen.done < 0.93) return;
      done = true;
      const q = this.pen.neat;
      this.hands.pen = null;
      this.hands.remove(b);
      this.anim = { o, g, t: 0 };
      this.sim.o.play = P.set;
      this.sim.shift(0, 0.03 * q);
      this.v.star.play('point');
      q > 0.7 ? this.hit(`${P.n} is in`, 10 + Math.round(q * 10)) : ((this.good++, (this.pts += 5)), this.ui.toast('They get the idea'));
      this.after(1.7, () => this.step());
    });
    this.auto = () => {
      const n = !done && this.pen.next(8);
      const at = q => this.v.at(q.u, q.v, 0.01);
      return n && { a: at(n[0]), b: at(n[1]), how: 'trace', path: () => this.pen.guide.filter(q => !q.on).map(at) };
    };
  }
  // Clip tonight's defense to the board.
  scheme() {
    const opp = this.sim.S.lineup[1].map(r => this.m.rosters[1][r]),
      n = opp.filter(p => p.r.threePointer > 82).length,
      good = n > 2 ? ['man', '3-2'] : ['2-3', 'man'];
    this.pen.base = (x, W, H) => {
      drawCourt(x, W, H);
      x.fillStyle = 'rgba(255,170,40,.16)';
      x.fillRect(W * 0.36, H * 0.12, W * 0.28, H * 0.5);
      this.note2(x, W, H, [
        ['TONIGHT', 0.5, 0.63, 52, '#c98a1c'],
        [`They start ${n} three-point shooter${n === 1 ? '' : 's'}`, 0.5, 0.95, 40, '#5a6675'],
      ]);
    };
    this.pen.reset();
    this.task('Clip a defense to the board', n > 2 ? 'Lots of shooting: stay out on the arc' : 'Little shooting: pack the paint');
    const slot = this.v.at(0.5, 0.63, 0.02);
    const drop = this.hands.drop({
      at: slot,
      r: 110,
      put: t => {
        t.obj.position.copy(slot);
        this.hands.clear();
        this.sim.o.defense = t.data;
        this.au.cash();
        good.includes(t.data) ? this.hit('That fits the scouting report', 14) : this.miss('They will like that matchup');
        this.after(1.1, () => this.step());
      },
    });
    SCHEMES.forEach(([k, name, pts], i) => {
      const p = panel(0.66, 0.46, 420, { lit: 1 });
      p.x.fillStyle = '#fffdf4';
      p.x.fillRect(0, 0, p.c.width, p.c.height);
      label(p.x, name, p.c.width / 2, 26, 38, '#1d2733');
      p.x.fillStyle = css(this.m.kits[0].court);
      for (const [u, v] of pts) {
        p.x.beginPath();
        p.x.arc(u * p.c.width, (1.13 - v) * p.c.height * 1.1, 13, 0, 7);
        p.x.fill();
      }
      p.t.needsUpdate = true;
      p.m.position.copy(this.v.at(0.2 + i * 0.3, 0.2, 0.05));
      this.v.group.add(p.m);
      this.mag.push(p.m);
      this.hands.add({ obj: p.m, grab: true, r: 74, data: k });
    });
    this.auto = () => {
      const t = this.hands.things.find(q => good.includes(q.data));
      return t && { a: this.hands.where(t, new T.Vector3()), b: this.hands.where(drop, new T.Vector3()), how: 'drag' };
    };
  }
  // Halftime: fresh legs onto tired ones.
  subs() {
    const B = this.sim.bench[0],
      col = e => (e > 0.7 ? '#2fae6a' : e > 0.45 ? '#e0a52f' : '#e0443c');
    const on = [...this.sim.S.lineup[0]],
      off = B.map(b => b.i)
        .filter(i => !on.includes(i) && !B[i].out)
        .sort((a, b) => B[b].energy - B[a].energy)
        .slice(0, 4);
    const tired = [...on].sort((a, b) => B[a].energy - B[b].energy).slice(0, 2);
    const at = i => COURT_SPOTS[i];
    this.pen.base = (x, W, H) => {
      drawCourt(x, W, H);
      const bar = (u, v, e) => {
        x.fillStyle = '#d5dce5';
        x.fillRect((u - 0.045) * W, (1 - v) * H, 0.09 * W, 14);
        x.fillStyle = col(e);
        x.fillRect((u - 0.045) * W, (1 - v) * H, 0.09 * W * e, 14);
      };
      on.forEach((r, i) => bar(at(i)[0], at(i)[1] - 0.075, B[r].energy));
      off.forEach((r, i) => bar(0.2 + i * 0.2, 0.018, B[r].energy));
    };
    this.pen.reset();
    this.task('Drag fresh legs onto the two most tired', 'Bars show energy');
    let left = 2;
    on.forEach((r, i) => {
      const o = this.put(this.m.rosters[0][r].number, this.m.kits[0].court, ...at(i));
      const d = this.hands.drop({
        obj: o,
        r: 56,
        put: t => {
          this.hands.remove(d);
          this.hands.remove(t);
          o.removeFromParent();
          t.obj.position.copy(this.v.at(...at(i)));
          this.sim.sub(0, i, t.data);
          tired.includes(r) ? this.hit('Fresh legs', 12) : this.miss('They still had plenty left');
          if (--left) return;
          this.hands.clear();
          this.after(0.8, () => this.step());
        },
      });
      d.tired = tired.includes(r);
    });
    off.forEach((r, i) => this.hands.add({ obj: this.put(this.m.rosters[0][r].number, 0x2b6cb0, 0.2 + i * 0.2, 0.085), grab: true, r: 48, data: r }));
    if (off.length < 2) this.after(0.1, () => this.step());
    this.auto = () => {
      const t = this.hands.things[0],
        d = this.hands.drops.find(q => q.tired) || this.hands.drops[0];
      return t && d && { a: this.hands.where(t, new T.Vector3()), b: this.hands.where(d, new T.Vector3()), how: 'drag' };
    };
  }
  run(dt) {
    const a = this.anim;
    if (!a) return;
    a.t += dt / 1.3;
    const i = Math.min(a.g.length - 1, Math.floor(clamp(a.t) * (a.g.length - 1)));
    a.o.position.copy(this.v.at(...a.g[i], 0.05));
    if (a.t > 1) this.anim = null;
  }
  hint() {
    return this.auto?.();
  }
  result() {
    const n = this.good + this.bad;
    return {
      grade: n ? clamp(Math.round((100 * this.good) / Math.max(n, this.key === 'half' ? 5 : 8)) + 2, 0, 100) : 0,
      lines: [
        ['Good calls', `${this.good}/${n}`],
        ['Defense', { man: 'Man-to-man', '2-3': '2-3 zone', '3-2': '3-2 zone', '1-3-1': '1-3-1' }[this.sim.o.defense]],
        ['Offense', { normal: 'Balanced', spread: 'Spread', cut: 'Cutting' }[this.sim.o.play]],
      ],
    };
  }
}

// ================= COACH: HANDSHAKE LINE ============================================
const GREET = [
  ['shoot', '🤝', 'Handshake', 'talk'],
  ['pass', '👊', 'Fist bump', 'point'],
  ['skill', '🖐️', 'High five', 'highfive'],
];
export class Handshakes extends Station {
  get dur() {
    return 45;
  }
  setup() {
    this.title = 'Handshake line';
    this.goal = 'Match each greeting as they reach you.';
    this.target = 9;
    this.app.poseIdle();
    const K = this.m.kits[1];
    this.me = new Actor(boss(0, 0x1d2533, this.app.sel.mine));
    this.me.at(0, 0.42, Math.PI);
    this.m.group.add(this.me.root);
    this.line = [];
    for (let i = 0; i < 12; i++) {
      const a =
        i === 5
          ? new Actor(coachSpec(1, 0x3a2d28))
          : i < 10
            ? new Actor(userLook(this.app, i % 9, this.app.sel.opp))
            : npc(71 + i, { outfit: 'suit' });
      a.at(-4 - i * 1.75, -0.42, Math.PI / 2);
      this.m.group.add(a.root);
      this.line.push({ a, g: Math.floor(Math.random() * 3), st: 0 });
    }
    this.kit = K;
    this.pins();
  }
  pins() {
    this.ui.pinSet(
      this.line
        .filter(l => !l.st)
        .slice(0, 3)
        .map((l, i) => ({
          pos: () => V.copy(l.a.root.position).setY(2.42),
          icon: GREET[l.g][1],
          label: i ? '' : GREET[l.g][2],
          cls: i ? '' : 'hot',
        })),
    );
  }
  controls() {
    return { slots: Object.fromEntries(GREET.map(([s, i, l]) => [s, `${i} ${l}`])) };
  }
  down(s) {
    const i = GREET.findIndex(g => g[0] === s),
      l = this.line.find(q => !q.st);
    if (i < 0 || !l) return;
    const d = Math.abs(l.a.root.position.x);
    if (d > 1.15) return this.ui.toast('Wait for them');
    this.au.tone(392 * 2 ** (Math.min(12, this.streak) / 12), 0.09, { v: 0.12 });
    l.st = 1;
    this.me.play(i === 2 ? 'highfive' : 'serve');
    l.a.play(i === 2 ? 'highfive' : 'serve');
    if (i !== l.g) this.miss('Awkward, they went for a ' + GREET[l.g][2].toLowerCase());
    else this.hit(d < 0.4 ? 'Right on time' : 'Good game', d < 0.4 ? 15 : 9);
    if (i === l.g && this.streak && this.streak % 4 === 0) {
      this.pts += 10;
      this.ui.big(`${this.streak} in a row`, 'Class act', 900);
      this.line.filter(q => !q.st).forEach(q => q.a.play('clap'));
    }
    this.pins();
    this.after(0.8, () => l.a.a.stop());
  }
  run(dt) {
    const v = 1.25 + this.t * 0.022 * this.rush;
    this.me.update(dt);
    for (const l of this.line) {
      const p = l.a.root.position;
      p.x += v * dt;
      l.a.yaw = Math.PI / 2;
      l.a.a.update(dt, 0, v, 0);
      l.a.root.rotation.y = Math.PI / 2;
      // The late ones like to change their mind on the way over.
      if (!l.st && !l.sw && this.app.opt.level && this.line.indexOf(l) % 4 === 3 && p.x > -2.3) {
        l.sw = 1;
        l.g = (l.g + 1) % 3;
        this.au.tone(660, 0.07, { v: 0.1 });
        this.pins();
      }
      if (!l.st && p.x > 1.2) {
        l.st = 2;
        this.miss('Walked right past');
        this.pins();
      }
      l.a.root.visible = p.x < 9;
    }
    this.me.a.stop?.call && this.me.a.action === 'serve' && (this.mt = (this.mt || 0) + dt) > 0.9 && ((this.mt = 0), this.me.a.stop());
    if (this.line.every(l => l.st) && this.line.at(-1).a.root.position.x > 2.4) this.fin = true;
  }
  view() {
    return [[1.7, 1.95, 3.7], [-0.9, 1.25, -0.4], 48, 3];
  }
  close() {
    this.me.dispose();
    this.line.forEach(l => l.a.dispose());
    this.app.poseClear();
  }
  result() {
    return {
      grade: clamp(Math.round((100 * this.good) / 12), 0, 100),
      lines: [
        ['Greeted', `${this.good}/12`],
        ['Mix-ups', this.bad],
        ['Best streak', this.best],
      ],
    };
  }
}

// ================= REFEREE: EQUIPMENT CHECK =========================================
export class RefCheck extends Station {
  get dur() {
    return Math.max(45, this.app.opt.shift);
  }
  setup() {
    this.title = 'Equipment check';
    this.goal = 'Ball, rim and clock have to be right before tip-off.';
    this.app.poseIdle();
    this.m.hideBall = false;
    this.m.ballLock = true;
    this.open();
    this.steps = shuffle(['pump', 'level', 'clock']).concat(shuffle(['pump', 'level', 'clock']));
    this.hoop = this.m.arena.hoops[1];
    // Spirit level laid across the rim.
    const g = (this.lv = new T.Group());
    const tube = new T.Mesh(
      new T.CapsuleGeometry(0.045, 0.5, 10, 24),
      new T.MeshStandardMaterial({ color: 0xc8ff5a, transparent: true, opacity: 0.55, roughness: 0.1 }),
    );
    tube.rotation.z = Math.PI / 2;
    const base = new T.Mesh(rbox(0.8, 0.09, 0.12, 0.02), M(0xe0a52f, 0.4));
    base.position.y = -0.07;
    this.bub = new T.Mesh(new T.SphereGeometry(0.036, 20, 14), new T.MeshBasicMaterial({ color: 0xffffff }));
    for (const x of [-0.07, 0.07]) {
      const l = new T.Mesh(new T.TorusGeometry(0.048, 0.004, 8, 28), M(0x111111, 0.5));
      l.rotation.y = Math.PI / 2;
      l.position.x = x;
      g.add(l);
    }
    g.add(tube, base, this.bub);
    g.rotation.y = Math.PI / 2;
    g.position.set(C.RX - 0.1, C.RY + 0.2, 0);
    this.m.group.add(g);
    // Pump and gauge on the scorer's side of the floor.
    this.pm = new T.Group();
    const add = (geo, m, x, y, z) => {
      const o = new T.Mesh(geo, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      this.pm.add(o);
      return o;
    };
    add(rbox(1.5, 0.72, 0.6, 0.03), M(this.m.arena.color, 0.6), 0, 0.36, 0);
    add(rbox(1.56, 0.05, 0.66, 0.02), M(0x2a3039, 0.75), 0, 0.74, 0);
    add(new T.CylinderGeometry(0.045, 0.05, 0.42, 26), M(0x2a5bd0, 0.35), 0.38, 0.97, 0);
    this.han = add(rbox(0.26, 0.035, 0.05, 0.012), M(0x15181d, 0.4), 0.38, 1.3, 0);
    add(new T.CylinderGeometry(0.01, 0.01, 0.2, 10), M(0xc9ced6, 0.2, 0.9), 0.38, 1.22, 0);
    this.gp = panel(0.42, 0.42, 420);
    this.gp.m.position.set(-0.42, 1.12, 0.1);
    this.gp.m.material.transparent = true;
    this.pm.add(this.gp.m);
    this.pm.position.set(10, 0, 5.4);
    this.m.group.add(this.pm);
    this.step();
  }
  step() {
    this.hands.clear();
    this.mode = this.steps.shift();
    this.lv.visible = this.mode === 'level';
    this.pm.visible = this.mode === 'pump';
    this.m.cutTo = 1;
    if (!this.mode) return (this.fin = true);
    this[this.mode]();
  }
  pass(ok, a, b) {
    ok ? this.hit(a, 14) : this.miss(b);
    this.hands.clear();
    this.st = 'done';
    this.after(1, () => this.step());
  }
  pump() {
    this.psi = 5.2 + Math.random();
    this.bnc = null;
    this.st = 'on';
    this.verb = 'Pump';
    this.task('Pump the ball to 7.5–8.5 psi', 'Tap the pump, then tap the ball to approve it');
    this.hands.add({
      at: () => this.pm.localToWorld(new T.Vector3(0.38, 1.12, 0)),
      r: 90,
      call: true,
      tap: () => {
        this.psi += 0.34 + Math.random() * 0.3;
        this.pk = 1;
        this.au.tone(120 + this.psi * 12, 0.09, { type: 'sawtooth', v: 0.06 });
        if (this.psi > 9.6) this.pass(false, '', 'Overinflated');
      },
    });
    this.hands.add({
      at: () => this.pm.localToWorld(new T.Vector3(0, 0.93, 0.1)),
      r: 60,
      tap: () => (
        (this.bnc = 0),
        this.pass(this.psi >= 7.5 && this.psi <= 8.5, 'Regulation bounce', this.psi < 7.5 ? 'That ball is flat' : 'Too hard')
      ),
    });
  }
  level() {
    this.tilt = (Math.random() > 0.5 ? 1 : -1) * (0.5 + Math.random() * 0.45);
    this.ho = 0;
    this.st = 'on';
    this.verb = 'Turn';
    this.task('Level the rim', 'Drag left or right until the bubble rests in the middle');
    let x0 = 0;
    this.hands.free = (k, x) => {
      if (this.st !== 'on') return;
      if (k === 'move') this.tilt = clamp(this.tilt + ((x - x0) / Math.min(innerWidth, 900)) * 2.4, -1, 1);
      x0 = x;
    };
  }
  clock() {
    this.hands.free = null;
    this.st = 'on';
    this.verb = 'Stop';
    this.keep = 5.5 + Math.random() * 2.5;
    this.tgt = 0;
    this.task('Stop the shot clock on 0.0', 'Tap the clock');
    this.hands.add({
      at: () => V.set(C.RX - 0.1, 4.38, 0),
      r: 130,
      tap: () =>
        this.pass(
          Math.abs(this.keep) < 0.28 / this.rush ** 0.5,
          'Clock and horn agree',
          this.keep > 0 ? `${this.keep.toFixed(1)} left on it` : 'Horn came late',
        ),
    });
  }
  run(dt) {
    const m = this.m,
      b = m.ball;
    this.hoop.rim.rotation.x = 0;
    if (this.mode === 'pump') {
      this.pk = Math.max(0, (this.pk || 0) - dt * 5);
      this.han.position.y = 1.3 - Math.sin(this.pk * Math.PI) * 0.1;
      this.pm.localToWorld(b.position.set(0, 0.88, 0.05));
      // Approve it and it gets one real bounce: a good ball comes back up.
      if (this.bnc != null) {
        const u = (this.bnc += dt),
          k = clamp((this.psi - 5) / 4);
        b.position.z += 0.62;
        b.position.y = 0.12 + Math.abs(Math.cos(Math.min(3, u / 0.32) * (Math.PI / 2))) * (u < 0.32 ? 1.1 : 0.35 + 0.75 * k);
        if (Math.floor(u / 0.32 + 1) !== this.bn && u < 1) this.au.bounce(0.6);
        this.bn = Math.floor(u / 0.32 + 1);
      }
      b.scale.setScalar(lerp(0.86, 1.06, clamp((this.psi - 5) / 4)));
      const { x, c, t } = this.gp;
      x.fillStyle = '#f4f6f8';
      x.beginPath();
      x.arc(88, 88, 86, 0, 7);
      x.fill();
      const A = p => Math.PI * (0.8 + ((p - 4) / 6) * 1.4);
      x.lineWidth = 16;
      for (const [a, z, col] of [
        [4, 7.5, '#e0a52f'],
        [7.5, 8.5, '#2fae6a'],
        [8.5, 10, '#e0443c'],
      ]) {
        x.strokeStyle = col;
        x.beginPath();
        x.arc(88, 88, 68, A(a), A(z));
        x.stroke();
      }
      x.strokeStyle = '#15181d';
      x.lineWidth = 7;
      x.beginPath();
      x.moveTo(88, 88);
      x.lineTo(88 + Math.cos(A(this.psi)) * 58, 88 + Math.sin(A(this.psi)) * 58);
      x.stroke();
      label(x, this.psi.toFixed(1), 88, 138, 34, '#15181d');
      t.needsUpdate = true;
    } else b.position.set(0, -3, 0);
    if (this.mode === 'level') {
      const mv = this.app.input.move.x;
      if (this.st === 'on') this.tilt = clamp(this.tilt + mv * dt * 0.8 + Math.sin(this.t * 1.7) * dt * 0.05, -1, 1);
      this.hoop.rim.rotation.x = this.tilt * 0.16;
      this.lv.rotation.x = 0;
      this.lv.rotation.z = -this.tilt * 0.16;
      this.bub.position.x = -this.tilt * 0.24;
      const ok = Math.abs(this.tilt) < 0.13;
      this.bub.material.color.setHex(ok ? 0x7dffb0 : 0xffffff);
      if (this.st === 'on') {
        this.ho = ok ? this.ho + dt : 0;
        if (this.ho > 0.9) {
          this.hands.free = null;
          this.pass(true, 'Rim is level', '');
        }
      }
    }
    if (this.mode === 'clock') {
      if (this.st === 'on') {
        const was = this.keep;
        this.keep -= dt;
        if (was > 0 && this.keep <= 0) this.au.horn();
        if (this.keep < -1.1) this.pass(false, '', 'Missed the horn');
      }
      m.arena.hoops.forEach(q => q.clock(Math.max(0, this.keep).toFixed(1), 'TEST', this.keep <= 0));
    }
  }
  view() {
    return this.mode === 'pump'
      ? [[10, 1.62, 7.5], [10, 0.95, 5.2], 42, 6]
      : this.mode === 'level'
        ? [[C.RX - 2.0, 3.5, 0.02], [C.RX, 3.12, 0], 42, 6]
        : [[C.RX - 4.4, 3.4, 1.2], [C.RX, 3.95, 0], 42, 6];
  }
  hint() {
    if (this.st !== 'on') return null;
    if (this.mode === 'pump') return { a: this.hands.where(this.hands.things[this.psi >= 7.55 ? 1 : 0], new T.Vector3()), how: 'tap' };
    if (this.mode === 'level') {
      const a = new T.Vector3(C.RX - 0.1, 2.9, 0);
      return {
        a,
        b: a.clone().add(new T.Vector3(0, 0, (this.tilt > 0 ? -1 : 1) * Math.abs(this.tilt) * 0.5)),
        how: 'nudge',
        sign: -Math.sign(this.tilt),
        left: Math.abs(this.tilt),
      };
    }
    return Math.abs(this.keep) < 0.2 ? { a: this.hands.where(this.hands.things[0], new T.Vector3()), how: 'tap' } : null;
  }
  close() {
    this.hoop.rim.rotation.x = 0;
    this.lv.removeFromParent();
    this.pm.removeFromParent();
    this.m.ball.scale.setScalar(1);
    this.m.ballLock = false;
    this.app.poseClear();
  }
  result() {
    return {
      grade: clamp(Math.round((100 * this.good) / 6), 0, 100),
      lines: [
        ['Checks passed', `${this.good}/6`],
        ['Redo', this.bad],
        ['Ready for tip', this.good > 3 ? 'Yes' : 'Barely'],
      ],
    };
  }
}

// ================= REFEREE: REPLAY ROOM =============================================
export class ReplayRoom extends Station {
  get dur() {
    return 90;
  }
  setup() {
    this.title = 'Replay review';
    this.goal = 'Scrub to the moment that matters, then rule on it.';
    this.keepShoot = true;
    this.app.poseIdle();
    this.m.hideBall = false;
    this.m.ballLock = true;
    this.open();
    this.hands.walk = true;
    this.a = new Actor(userLook(this.app, 0));
    this.b = new Actor(userLook(this.app, 4, this.app.sel.opp));
    this.m.group.add(this.a.root, this.b.root);
    this.hoop = this.m.arena.hoops[1];
    this.fill = h('i');
    this.knob = h('b');
    this.time = h('span');
    this.bar = h('div.scrub', {}, h('u', {}, this.fill, this.knob), this.time);
    this.ui.hud.append(this.bar);
    let x0 = 0;
    this.hands.free = (k, x) => {
      if (k === 'move') this.scrub(((x - x0) / Math.min(innerWidth, 1000)) * 1.3);
      x0 = x;
    };
    this.deck = shuffle(['buzzer', 'line', 'tend']).concat(shuffle(['buzzer', 'line', 'tend']).slice(0, 2));
    this.i = -1;
    this.next();
  }
  scrub(d) {
    this.u = clamp(this.u + d);
    this.moved = (this.moved || 0) + Math.abs(d);
  }
  next() {
    this.kind = this.deck[++this.i];
    if (!this.kind) return (this.fin = true);
    this.u = 0.12;
    this.moved = 0;
    this.lock = false;
    this.m.cutTo = 1;
    this.b.root.visible = this.kind === 'tend';
    const s = Math.random() > 0.5 ? 1 : -1;
    if (this.kind === 'buzzer') {
      this.light = 0.62 + s * (0.05 + Math.random() * 0.13);
      this.truth = s > 0 ? 0 : 1;
      this.opts = ['Count it', 'No basket'];
      this.why = s > 0 ? 'The ball was gone before the light' : 'Still in the hand when the light came on';
      this.task('Did it beat the buzzer?', 'Drag to scrub. The backboard lights up at zero');
      this.x = 5.6;
    }
    if (this.kind === 'line') {
      this.truth = s > 0 ? 0 : 1;
      this.opts = ['Three', 'Two'];
      this.why = s > 0 ? 'Both feet behind the line' : 'Toe on the line';
      this.task('Three or two?', 'Drag to scrub. Look at the feet as they leave the floor');
      // Place the shooter so the front toe is clearly either side of the line.
      this.x = C.RX - C.R3;
      this.pose(0);
      const toe = Math.max(...['toeL', 'toeR'].map(k => this.a.h.b[k].getWorldPosition(V).x)) + 0.09;
      this.x += this.x - toe - s * (0.05 + Math.random() * 0.06);
    }
    if (this.kind === 'tend') {
      this.truth = s > 0 ? 0 : 1; // touched on the way down = goaltending
      this.hitU = s > 0 ? 0.68 + Math.random() * 0.06 : 0.3 + Math.random() * 0.06;
      this.opts = ['Goaltending', 'Clean block'];
      this.why = s > 0 ? 'The ball was already coming down' : 'Still on its way up';
      this.task('Goaltending or a clean block?', 'Drag to scrub. Find the touch: was the ball rising or falling?');
      this.x = C.RX - 3.4;
    }
  }
  arc(w, out) {
    // Shot path from the hand to the rim; w 0-1.
    const y0 = this.kind === 'tend' ? 2.25 : 2.55,
      top = this.kind === 'tend' ? 1.1 : 1.9;
    return out.set(lerp(this.x + 0.32, C.RX, w), lerp(y0, C.RY, w) + top * 4 * w * (1 - w) * 0.62, 0);
  }
  pose(tau) {
    const a = this.a,
      rel = 0.62,
      r = tau - rel,
      tend = this.kind === 'tend';
    const jump = clamp((tau - 0.42) / 0.75),
      y = jump > 0 && jump < 1 ? Math.sin(jump * Math.PI) * 0.36 : 0;
    a.root.position.set(this.x, y, 0);
    a.yaw = a.root.rotation.y = Math.PI / 2;
    a.a.y = y;
    a.a.action = 'shoot';
    a.a.at = 0;
    a.a.opt = r < 0 ? { c: clamp(tau / 0.78), air: y > 0.05 } : { c: 1, r, air: y > 0.05 };
    a.a.update(1 / 60, 0, 0, 0);
    a.root.updateMatrixWorld(true);
    const b = this.m.ball.position;
    if (r < 0) a.a.ballWorld(b);
    else {
      const T0 = tend ? 0.75 : 0.95,
        w = clamp(r / T0);
      if (tend && w > this.hitU) {
        this.arc(this.hitU, b);
        const k = (w - this.hitU) * T0;
        b.x -= k * 4.6;
        b.y += k * 0.6 - k * k * 4.9;
        b.z += k * 2.2;
      } else this.arc(w, b);
    }
    if (tend) {
      const d = this.b,
        T0 = 0.75,
        at = rel + this.hitU * T0;
      this.arc(this.hitU, V);
      const k = clamp(1 - Math.abs(tau - at) / 0.38),
        yy = Math.max(0, V.y - 2.62) * Math.sin((k * Math.PI) / 2);
      d.root.position.set(V.x + 0.34, yy, -0.12);
      d.root.rotation.y = d.yaw = -Math.PI / 2;
      d.a.y = yy;
      d.a.action = 'block';
      d.a.at = clamp(tau - at + 0.3, 0, 0.6);
      d.a.update(0, 0, 0, 0);
      // Reach exactly the ball at the moment of contact.
      if (Math.abs(tau - at) < 0.05) b.y = Math.max(b.y, V.y - 0.05);
    }
  }
  controls() {
    return this.lock
      ? {}
      : { stick: this.app.input.dev === 'pad', slots: { shoot: this.opts[0], pass: this.opts[1], skill: this.zm ? 'Zoom out' : 'Zoom in' } };
  }
  down(s) {
    if (s === 'skill' && !this.lock) {
      this.zm = this.zm ? 0 : 1;
      return this.au.click();
    }
    const i = { shoot: 0, pass: 1 }[s];
    if (i == null || this.lock) return;
    if (this.moved < 0.12) return this.ui.toast('Scrub the replay first');
    this.lock = true;
    // Seen from close up, the call is worth more: nobody will argue.
    i === this.truth ? this.hit(this.zm ? `${this.why}. Clear as day` : this.why, this.zm ? 22 : 16) : this.miss(this.why);
    this.zm = 0;
    // Park the replay on the decisive frame.
    this.u = { buzzer: Math.min(0.62, this.light ?? 1) / 1.5, line: 0.28, tend: (0.62 + (this.hitU ?? 0) * 0.75) / 1.5 }[this.kind];
    this.after(2.1, () => this.next());
  }
  run(dt) {
    const mv = this.app.input.move.x;
    if (Math.abs(mv) > 0.15 && !this.lock) this.scrub(mv * dt * 0.34);
    const tau = this.u * 1.5;
    if (!this.kind) return;
    this.pose(tau);
    const lit = this.kind === 'buzzer' && tau >= this.light;
    this.hoop.clock(this.kind === 'buzzer' ? Math.max(0, this.light - tau).toFixed(1) : '14', this.kind === 'buzzer' ? 'Q2' : 'Q4', lit);
    this.hoop.light.material.opacity = lit ? 0.75 : 0;
    this.fill.style.width = this.u * 100 + '%';
    this.knob.style.left = this.u * 100 + '%';
    this.time.textContent = `${tau.toFixed(2)}s · frame ${Math.round(tau * 60)}`;
  }
  view() {
    const v = this.view0();
    if (this.zm) v[2] *= 0.58;
    return v;
  }
  view0() {
    if (this.kind === 'line') return [[this.x + 0.1, 0.85, 2.5], [this.x + 0.25, 0.45, 0], 38, 5];
    if (this.kind === 'tend') return [[C.RX - 2, 2.5, 5], [C.RX - 1.5, 2.45, 0], 42, 5];
    return [[this.x - 2.6, 2.1, 3.0], [this.x + 2.6, 2.5, -0.2], 54, 5];
  }
  hint() {
    if (this.moved > 0.2) return null;
    const p = this.hands.on(innerWidth * 0.4, innerHeight * 0.62, V.set(this.x, 1, 0).clone()),
      q = this.hands.on(innerWidth * 0.6, innerHeight * 0.62, V.set(this.x, 1, 0).clone());
    return { a: p, b: q, how: 'scrub' };
  }
  close() {
    this.bar.remove();
    this.a.dispose();
    this.b.dispose();
    this.hoop.light.material.opacity = 0;
    this.m.ballLock = false;
    this.app.poseClear();
  }
  result() {
    const c = this.app.day.calls || [],
      g = c.reduce((a, x) => a + x[0], 0),
      n = g + c.reduce((a, x) => a + x[1], 0);
    return {
      grade: clamp(Math.round((100 * this.good) / 5), 0, 100),
      lines: [
        ['Reviews right', `${this.good}/5`],
        ['Overturned', this.bad],
        ['Calls tonight', n ? `${g}/${n}` : '–'],
      ],
    };
  }
}
