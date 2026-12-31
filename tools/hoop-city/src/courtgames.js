// Playground games in the practice gym: shoot around, PIG, HORSE, Around the World,
// Knockout and 21, against whoever is in there. The same Drill does the shooting for you
// and for them.
import { npcSpec } from './people.js';
import { hoops } from './data.js';
import * as T from 'three';
import { Drill } from './drill.js';
import { Shift, userLook, mySpot, pickOne } from './shift.js';
import { makeBall } from './arena.js';
import { Gym } from './venues.js';
import { C } from './sim.js';
import { TRICKS, trick } from './tricks.js';
import { load as read } from './store.js';
import { clamp } from './anim.js';

export const COURT = [
  ['shoot', '🏀', 'Shoot around', 'No score, no clock'],
  ['pig', '🐷', 'PIG', 'Call a shot, trick shots too. Miss the match and take a letter: three and out'],
  ['horse', '🐴', 'HORSE', 'The same game to five letters: behind the back, off the floor, from a chair'],
  ['world', '🌍', 'Around the World', 'Make it from every spot, first one home wins'],
  ['knock', '💥', 'Knockout', 'Score before the shooter behind you does'],
  ['21', '🔢', '21', 'Two from the line, one from close. Exactly 21'],
];
// Which shots people may call in PIG and HORSE. Set on the gym menu.
export const RULES = [
  ['any', 'Anything goes'],
  ['plain', 'Normal shots'],
  ['props', 'Props only'],
];
export const rules = () => read('k2-hoopcity-gym', {}).shots || 'any';
const allowed = r => TRICKS.filter(t => (r === 'plain' ? t.k === 'normal' : r === 'props' ? t.prop : 1));
const FT = C.FT - 0.12;
// Seven spots round the key and one at the top.
const WORLD = [...Array(7)].map((_, i) => {
  const a = (-78 + i * 26) * (Math.PI / 180);
  return [C.RX - Math.cos(a) * 4.7, Math.sin(a) * 4.7];
});
WORLD.push([C.RX - 7.4, 0]);
const PICKS = [
  [FT, 0, 'the free-throw line'],
  [10.6, 3.6, 'the right elbow'],
  [10.6, -3.6, 'the left elbow'],
  [12.2, 5.4, 'the right baseline'],
  [12.2, -5.4, 'the left baseline'],
  [11.2, 1.4, 'close range'],
  [5.2, 0, 'the top of the arc'],
  [7, 5, 'the right wing, for three'],
];
const NAMES = ['Dee', 'Ro', 'Big Mike', 'Tasha', 'Flip', 'Coach B'];
const quiet = app =>
  Object.create(app, {
    meter: { value: () => {} },
    input: { value: { rumble() {}, feel() {}, move: { x: 0, y: 0 } } },
    ui: { value: { big() {}, toast() {} } },
  });
export const shooter = (app, group, hoop, dir, seed, on = {}, look = null) => {
  const ball = makeBall();
  group.add(ball);
  const q = quiet(app),
    d = new Drill({ app: q, ui: q.ui, au: app.audio, ...on }, group, hoop, dir, {
      look: look || { ...npcSpec(seed), cache: null, outfit: 'casual' },
      r: { shotConsistency: 60, threePointer: 66, midrange: 72, freeThrow: 75 },
      ball,
    }),
    end = d.dispose.bind(d);
  d.dispose = () => {
    end();
    ball.removeFromParent();
  };
  return d;
};
// Somebody working on their jump shot, for as long as you care to watch.
export class Regular {
  constructor(app, v, hoop, dir, seed) {
    this.d = shooter(app, v.group, hoop, dir, seed);
    this.dir = dir;
    this.t = 1 + Math.random() * 2;
    this.spot();
  }
  spot() {
    const p = pickOne(PICKS);
    this.d.spot(this.dir * p[0], p[1] + (Math.random() - 0.5));
  }
  update(dt) {
    const d = this.d;
    if (d.st === 'charge' && d.rel == null && d.c > 0.7 + Math.random() * 0.12) d.release();
    if ((this.t -= dt) < 0 && d.st === 'ready' && !d.moving) {
      if (this.shot) this.spot();
      else d.press();
      this.shot = !this.shot;
      this.t = 0.8 + Math.random() * 1.6;
    }
    d.update(dt);
  }
  dispose() {
    this.d.dispose();
  }
}

export class CourtGame {
  // w: whoever hosts it, a World standing in the gym or a CourtShift.
  constructor(w, v, kind, done) {
    Object.assign(this, { w, v, kind, done, t: 0, wait: 0 });
    const app = w.app,
      g = v.group,
      info = COURT.find(q => q[0] === kind);
    this.name = info[2];
    w.cs = null;
    if (w.me) w.me.root.visible = false;
    this.ball = makeBall();
    g.add(this.ball);
    const base = userLook(app),
      mine = w.me?.h.o,
      look = mine && !mine.uniform && !hoops(w.role) && mine.outfit !== 'uni' ? { ...mine, cache: null } : base,
      r = { ...app.rosters[app.sel.mine][mySpot(app)].r };
    // Not everybody in the building is a pro.
    if (look !== base) Object.assign(r, { shotConsistency: 64, threePointer: 68, midrange: 74, freeThrow: 76 });
    this.p = [
      {
        name: 'You',
        me: 1,
        d: new Drill({ app, ui: w.ui, au: w.au, landed: (ok, three, f) => this.landed(0, ok, f), shot: (q, e) => this.shot(q, e) }, g, v.hoop, 1, {
          look,
          r,
          ball: this.ball,
        }),
      },
    ];
    const n = { shoot: 0, knock: 3 }[kind] ?? 1,
      o = Math.floor(Math.random() * 6);
    for (let i = 1; i <= n; i++)
      this.p.push({
        name: NAMES[(o + i) % 6],
        d: shooter(app, g, v.hoop, 1, 210 + o * 3 + i, { landed: (ok, th, f) => this.landed(i, ok, f) }),
      });
    for (const p of this.p) Object.assign(p, { letters: 0, at: 0, pts: 0, think: 0 });
    const dot = (this.dot = new T.Mesh(
      new T.RingGeometry(0.34, 0.46, 40).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.9 }),
    ));
    dot.visible = false;
    dot.position.y = 0.02;
    g.add(dot);
    this.made = this.shots = 0;
    w.ui.big?.(this.name.toUpperCase(), info[3], 2000);
    this.p.forEach((p, i) => this.stand(p, i));
    this.word = kind === 'pig' ? 'PIG' : 'HORSE';
    // Trick shots belong to the games where you make up the shot.
    this.can = ['pig', 'horse'].includes(kind) ? allowed(rules()) : kind === 'shoot' ? TRICKS : [TRICKS[0]];
    this.mine = this.can[0].k;
    if (kind === 'knock') {
      this.q = [...this.p].sort(() => Math.random() - 0.5);
      this.lineUp();
    } else this.turn(0);
  }
  get me() {
    return this.p[0];
  }
  // Off to the side with a ball under your arm.
  stand(p, i) {
    p.d.spot(5.4 - (i % 2) * 1.2, 7.1 - Math.floor(i / 2) * 1.1);
    p.live = 0;
  }
  put(p, x, z) {
    p.d.spot(x, z);
    p.live = 1;
    p.think = 0.7 + Math.random() * 0.8;
  }
  say(a, b = '') {
    this.w.task(a, b);
  }
  score(p) {
    return this.kind === 'world' ? `${Math.min(p.at, 8)} of 8` : this.kind === '21' ? p.pts : this.word.slice(0, p.letters) || '–';
  }
  line() {
    return this.p.map(p => `${p.name} ${this.score(p)}`).join('  ·  ');
  }
  // Next or previous kind of shot, for whoever is calling it.
  swap(n) {
    const L = this.can,
      i = L.findIndex(t => t.k === this.mine);
    this.mine = L[(i + n + L.length) % L.length].k;
    this.me.d.trick = this.mine;
    this.w.au.tone(480 + n * 60, 0.05, { v: 0.1 });
    this.ask1();
  }
  ask1() {
    const t = trick(this.mine),
      pct = Math.round(t.odds * 10) / 10,
      how = pct > 0.85 ? 'Easy' : pct > 0.65 ? 'Tricky' : 'Wild';
    this.say(
      this.can.length < 2 ? 'Your shot: pick a spot' : `Your call: ${t.icon} ${t.name}`,
      this.can.length < 2
        ? this.line()
        : `${how}${t.near ? '' : `, good to ${Math.round(t.far * 3.28)} ft`}  ·  ${this.kind === 'shoot' ? `${this.made} of ${this.shots}` : this.line()}`,
    );
  }
  // ---- whose go it is
  turn(i) {
    const p = this.p[i],
      k = this.kind;
    this.now = i;
    this.p.forEach((q, j) => j !== i && this.stand(q, j));
    this.dot.visible = false;
    this.free = 0;
    if (this.can.length > 1) p.d.trick = this.match?.k || (p.me ? this.mine : 'normal');
    if (k === 'shoot') {
      p.live = 1;
      this.free = 1;
      p.d.spot(FT, 0);
      return this.ask1();
    }
    if (k === 'world') {
      const [x, z] = WORLD[Math.min(7, p.at)];
      this.put(p, x, z);
      this.mark(x, z);
    } else if (k === '21') {
      this.close = 0;
      this.put(p, FT, 0);
    } else if (this.match) {
      this.put(p, this.match.x, this.match.z);
      this.mark(this.match.x, this.match.z);
    } else if (p.me) {
      p.live = 1;
      this.free = 1;
      p.d.spot(FT, 0);
    } else {
      const s = pickOne(PICKS.slice(0, 5 + this.w.app.opt.level)),
        // Half the fun is what they come up with.
        t = this.can.length > 1 && Math.random() < 0.7 ? pickOne(this.can) : this.can[0];
      p.d.trick = t.k;
      this.put(p, s[0], s[1]);
      this.call = t.near ? `a ${t.name.toLowerCase()}` : t.k === 'normal' ? s[2] : `${t.icon} ${t.name.toLowerCase()}, ${s[2]}`;
    }
    this.say(
      p.me
        ? k === 'world'
          ? `Spot ${p.at + 1} of 8`
          : k === '21'
            ? 'From the line, for two'
            : this.match
              ? this.match.k === 'normal'
                ? 'Match the shot'
                : `Match it: ${trick(this.match.k).icon} ${trick(this.match.k).name}`
              : 'Your shot: pick a spot'
        : this.match
          ? `${p.name} has to match it`
          : k === 'horse' || k === 'pig'
            ? `${p.name} calls ${this.call}`
            : `${p.name} is up`,
      this.line(),
    );
    if (this.free && !this.match) this.ask1();
  }
  mark(x, z) {
    this.dot.visible = true;
    this.dot.position.set(x, 0.02, z);
  }
  shot(q, early) {
    this.shots++;
    this.w.ui.toast(q >= 1 ? 'Perfect release' : early ? 'Early' : 'Late', q >= 1 ? 'good' : '');
  }
  landed(i, ok) {
    const p = this.p[i],
      k = this.kind;
    if (this.over) return;
    if (p.me && ok) this.made++;
    if (k === 'shoot') {
      // Something to chase, even when nobody is keeping score.
      this.run = ok ? (this.run || 0) + 1 : 0;
      if (this.run > (this.top || 0)) {
        this.top = this.run;
        if (this.run > 2) this.w.ui.toast(`${this.run} straight: your best today`, 'good');
      }
      return this.say(
        this.run > 1 ? `${this.run} in a row` : `${trick(this.mine).icon} ${trick(this.mine).name}`,
        `${this.made} of ${this.shots}  ·  best run ${this.top || 0}`,
      );
    }
    if (k === 'knock') return this.knock(p, ok);
    if (!p.live) return;
    const next = (s, f) => {
      this.wait = s;
      this.then = f;
      p.live = 0;
    };
    if (k === 'world') {
      if (ok) {
        p.at++;
        p.risk = 0;
        if (p.at >= 8) return this.finish(p);
        return next(0.7, () => this.turn(i));
      }
      if (p.risk) {
        p.at = 0;
        p.risk = 0;
        this.w.ui.toast(p.me ? 'Back to the start' : `${p.name} goes back to the start`, p.me ? 'bad' : 'good');
        return next(0.8, () => this.turn(1 - i));
      }
      if (p.me) {
        p.live = 0;
        this.ask = 1;
        return this.say('Take a second chance?', 'Miss again and you start over');
      }
      if (Math.random() < 0.35) {
        p.risk = 1;
        this.w.ui.toast(`${p.name} chances it`);
        return next(0.7, () => this.turn(i));
      }
      return next(0.7, () => this.turn(1 - i));
    }
    if (k === '21') {
      const v = this.close ? 1 : 2;
      if (ok) {
        p.pts += v;
        if (p.pts === 21) return this.finish(p);
        if (p.pts > 21) {
          p.pts = 13;
          this.w.ui.toast(p.me ? 'Over 21: back to 13' : `${p.name} goes over: back to 13`, p.me ? 'bad' : 'good');
        }
      }
      const both = this.close && ok && this.hitLong;
      if (this.close) return next(0.8, () => this.turn(both ? i : 1 - i));
      this.hitLong = ok;
      return next(0.5, () => {
        this.close = 1;
        this.put(p, C.RX - 1.7, 1.1);
        this.say(p.me ? 'From close, for one' : `${p.name} follows it in`, this.line());
      });
    }
    // PIG and HORSE
    if (!this.match) {
      if (!ok) {
        this.w.ui.toast(p.me ? 'Missed: they get to call it' : 'They missed: your call');
        return next(0.8, () => this.turn(1 - i));
      }
      // From where it was taken, not from where they landed.
      this.match = { x: p.d.from?.x ?? p.d.x, z: p.d.from?.z ?? p.d.z, by: i, k: p.d.trick };
      if (p.d.trick !== 'normal' && p.me) this.w.ui.toast(pickOne(['Now they have to do that', 'Top that!', 'Good luck matching it']), 'good');
      return next(0.8, () => this.turn(1 - i));
    }
    // Playground rules: on your last letter you get one more try to prove it.
    if (!ok && p.letters === this.word.length - 1 && !p.again) {
      p.again = 1;
      this.w.ui.toast(p.me ? 'Last letter: one more try to prove it' : `${p.name} gets one more try`);
      return next(0.8, () => this.turn(i));
    }
    p.again = 0;
    const by = this.match.by;
    this.match = null;
    if (!ok) {
      p.letters++;
      this.w.ui.toast(`${p.me ? 'You get' : p.name + ' gets'} the ${this.word[p.letters - 1]}`, p.me ? 'bad' : 'good');
      p.me ? this.w.au.bad() : this.w.au.ok();
      if (p.letters >= this.word.length) return this.finish(this.p[by]);
    } else this.w.ui.toast('Matched');
    next(0.9, () => this.turn(by));
  }
  // ---- Knockout: the two at the front race each other
  lineUp() {
    this.q.forEach((p, i) => {
      if (i < 2 && p.live) return;
      p.d.spot(FT - i * 1.35, i ? 0.7 : 0);
      if (i < 2) {
        p.live = 1;
        p.sh0 = p.d.shots;
        p.think = 0.9 + i * 1.1;
      } else p.live = 0;
    });
    // The second shooter waits for the first ball to go up.
    const [a, b] = this.q;
    b.hold = a.d.shots === a.sh0 ? 1 : 0;
    this.say(
      a.me ? 'You are up: shoot' : b.me ? `Beat ${a.name}: score before they do` : `${a.name} against ${b.name}`,
      `${this.q.length} left  ·  ${this.q.map(p => p.name).join(', ')}`,
    );
  }
  knock(p, ok) {
    if (!p.live) return;
    const [a, b] = this.q;
    if (!ok) {
      // Chase the rebound and shoot again from wherever it is.
      const an = Math.random() * 2.4 - 1.2,
        d = 1.7 + Math.random() * 1.7;
      p.d.spot(C.RX - Math.cos(an) * d, Math.sin(an) * d);
      p.think = 0.35 + Math.random() * [0.9, 0.55, 0.3][this.w.app.opt.level];
      return;
    }
    p.live = 0;
    if (p === a) {
      this.q.push(this.q.shift());
      b.hold = 0;
    } else {
      this.q = this.q.filter(x => x !== a && x !== b);
      this.q.push(b);
      a.live = 0;
      a.out = 1;
      a.d.spot(4 + this.p.indexOf(a) * 0.9, -7.4);
      this.w.ui.toast(a.me ? 'You are knocked out' : `${a.name} is out`, a.me ? 'bad' : 'good');
      a.me ? this.w.au.bad() : this.w.au.ok();
      if (a.me || this.q.length === 1) return this.finish(a.me ? b : this.q[0]);
    }
    this.lineUp();
  }
  finish(p) {
    this.over = 1;
    this.won = !!p.me;
    this.wait = 2.2;
    this.p.forEach(q => (q.live = 0));
    p.d.over = 'fistpump';
    this.w.ui.big(p.me ? 'You win' : `${p.name} wins`, this.kind === 'knock' ? 'Last one standing' : this.line(), 2200);
    p.me ? this.w.au.roar(0.7) : this.w.au.aww();
    this.then = () => this.done?.(this.won, this);
  }
  // ---- controls
  controls() {
    if (this.ask)
      return {
        slots: {},
        choices: [
          { icon: '🎲', label: 'Chance it' },
          { icon: '✋', label: 'Stay here' },
        ],
      };
    const p = this.me;
    return {
      stick: !!this.free,
      slots: {
        ...(p.live && !p.hold ? { shoot: p.d.trick === 'tramp' ? 'Hold, slam in the green' : 'Hold, let go in the green' } : {}),
        ...(this.free && p.live && !this.match && this.can.length > 1 ? { skill: 'Next trick', steal: 'Last trick' } : {}),
        pass: this.kind === 'shoot' ? 'Done' : 'Quit',
      },
    };
  }
  choice(i) {
    if (!this.ask || i > 1) return;
    this.ask = 0;
    this.w.au.click();
    if (!i) this.me.risk = 1;
    this.turn(i ? 1 : 0);
  }
  down(s) {
    if (s === 'pass') return this.done?.(null, this);
    const p = this.me,
      d = p.d;
    if ((s === 'skill' || s === 'steal') && this.free && p.live && !this.match && this.can.length > 1 && d.st === 'ready')
      return this.swap(s === 'skill' ? 1 : -1);
    if (s !== 'shoot' || !p.live || p.hold || this.ask) return;
    if (this.free || Math.hypot(d.tx - d.x, d.tz - d.z) < 0.25) {
      d.spot(d.x, d.z);
      d.moving = false;
    }
    d.press();
  }
  up(s) {
    if (s === 'shoot') this.me.d.release();
  }
  tick(dt) {
    this.t += dt;
    if (this.wait > 0 && (this.wait -= dt) <= 0) {
      const f = this.then;
      this.then = null;
      f?.();
      if (this.dead) return;
    }
    const p = this.me,
      d = p.d,
      I = this.w.app.input.move;
    if (this.free && p.live && d.st === 'ready' && Math.hypot(I.x, I.y) > 0.15) {
      const dx = C.RX - d.x,
        dz = -d.z,
        L = Math.hypot(dx, dz) || 1,
        fx = dx / L,
        fz = dz / L;
      const x = clamp(d.x - fx * I.y * 1.1 - fz * I.x * 1.1, 1, C.RX - 0.5),
        z = clamp(d.z - fz * I.y * 1.1 + fx * I.x * 1.1, -7.4, 7.4);
      d.spot(x, z);
    } else if (this.free && d.st === 'ready' && Math.hypot(d.tx - d.x, d.tz - d.z) < 1.2) d.spot(d.x, d.z);
    if (this.kind === 'knock' && this.q.length > 1 && this.q[1].hold && this.q[0].d.shots > this.q[0].sh0) this.q[1].hold = 0;
    for (const q of this.p) {
      const e = q.d;
      if (!q.me && q.live && !q.hold && !this.over) {
        if (e.st === 'charge') {
          if (e.rel == null && e.c >= q.rel) e.release();
        } else if (e.st === 'ready' && !e.moving && !e.fly && (q.think -= dt) < 0) {
          const good = Math.random() < [0.3, 0.45, 0.62][this.w.app.opt.level] - Math.max(0, e.dist() - 5) * 0.05;
          q.rel = 0.78 + (good ? 0 : pickOne([-1, 1]) * (0.12 + Math.random() * 0.12));
          q.think = 0.6;
          e.press();
        }
      }
      e.update(dt);
    }
  }
  get view() {
    const p = this.p[this.now ?? 0] || this.me;
    if (this.kind === 'knock' && !this.me.live) return { p: [FT - 5.4, 3.1, 4.2], l: [C.RX - 2.4, 1.5, 0], f: 50 };
    if (!p.me && this.kind !== 'knock') return { p: [FT - 4.6, 2.9, 4.4], l: [(p.d.x + C.RX) / 2, 1.5, p.d.z * 0.5], f: 50 };
    return this.me.d.view();
  }
  camera(dt) {
    this.v.cam = this.view;
    this.w.venueCam(dt);
  }
  end() {
    if (this.dead) return;
    this.dead = 1;
    this.p.forEach(p => p.d.dispose());
    this.ball.removeFromParent();
    this.dot.removeFromParent();
    if (this.w.me) this.w.me.root.visible = true;
    this.w.app.meter(null);
    this.w.cs = null;
  }
}

// The same games straight from the main menu.
export class CourtShift extends Shift {
  constructor(app, key, kind) {
    super(app, key);
    this.kind = kind;
  }
  get dur() {
    return 0;
  }
  setup() {
    const K = this.m.kits[0];
    this.title = 'Practice gym';
    this.venue(new Gym(this.app.sel.mine, K.court, K.accent || K.alt, this.app.q));
    this.v.ball.visible = false;
    this.pals = [0, 1].map(i => new Regular(this.app, this.v, this.v.hoop2, -1, 230 + i));
    this.start();
  }
  start() {
    this.g = new CourtGame(this, this.v, this.kind, (won, g) => {
      this.won = won;
      this.sum = [g.made, g.shots];
      this.fin = true;
    });
  }
  controls() {
    return this.g.controls();
  }
  down(s) {
    this.g.down(s);
  }
  up(s) {
    this.g.up(s);
  }
  choice(i) {
    this.g.choice(i);
  }
  update(dt) {
    if (this.fin) return;
    this.pals.forEach(p => p.update(dt));
    this.g.tick(dt);
  }
  camera(dt) {
    this.g.camera(dt);
  }
  status() {
    return this.kind === 'shoot' ? `${this.g.made}/${this.g.shots}` : this.g.name;
  }
  end() {
    this.g?.end();
    this.pals?.forEach(p => p.dispose());
    this.note?.remove();
  }
  result() {
    const [m, s] = this.sum || [this.g.made, this.g.shots],
      pct = s ? m / s : 0;
    return {
      grade: Math.round(clamp(pct * 1.25 + (this.won ? 0.25 : 0)) * 100),
      lines: [
        ['Game', this.g.name],
        ['Result', this.won == null ? 'Stopped early' : this.won ? 'You won' : 'Lost'],
        ['Shots made', `${m} of ${s}`],
      ],
    };
  }
}
