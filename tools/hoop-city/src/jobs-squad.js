// The cheer squad and the pep band: you are one of a group, and the group follows you.
import * as T from 'three';
import { h } from './ui.js';
import { Actor, npcSpec } from './people.js';
import { M, rbox, add, cyl, sign } from './venues.js';
import { V, pickOne } from './shift.js';
import { Walk, Floor } from './walk.js';
import { clamp, lerp } from './anim.js';

// ---- things they hold -------------------------------------------------------------
let burst;
const pom = (a, b) => {
  if (!burst) {
    // A pom is a ball of thin strips: spikes in every direction, built once.
    const P = [],
      N = [];
    for (let i = 0; i < 260; i++) {
      const y = 1 - (2 * (i + 0.5)) / 260,
        r = Math.sqrt(1 - y * y),
        t = i * 2.39996,
        d = new T.Vector3(Math.cos(t) * r, y, Math.sin(t) * r),
        s = new T.Vector3(-d.z, 0.3, d.x).normalize().multiplyScalar(0.013),
        L = 0.105 + ((i * 7) % 10) * 0.005,
        e = d.clone().multiplyScalar(L);
      e.y -= 0.02;
      for (const v of [s, s.clone().negate(), e]) {
        P.push(v.x, v.y, v.z);
        N.push(d.x, d.y, d.z);
      }
    }
    burst = new T.BufferGeometry();
    burst.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    burst.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  }
  const g = new T.Group();
  [a, b].forEach((c, i) => {
    const m = new T.Mesh(burst, new T.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.15, side: T.DoubleSide }));
    m.rotation.set(i * 1.1, i * 0.7, 0);
    m.castShadow = !i;
    m.layers.enable(1);
    g.add(m);
  });
  return g;
};
const poms = (a, c1, c2) => {
  a.gear = n => poms(n, c1, c2);
  for (const s of ['handL', 'handR']) {
    const p = pom(c1, c2);
    p.position.set(0, -0.09, 0.02);
    a.h.b[s].add(p);
  }
  return a;
};
const GOLD = () => M(0xe2b03c, 0.22, 0.95);
const tube = (pts, r, m) => new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), 60, r, 14), m);
const bell = (r, L, m) =>
  new T.Mesh(
    new T.LatheGeometry(
      [...Array(16)].map((_, i) => new T.Vector2(0.012 + r * Math.pow(i / 15, 3.2), (i / 15) * L)),
      44,
    ),
    m,
  );
// Modeled in the wearer's own space, so each one sits right for every height.
const INST = {
  trumpet(g) {
    const m = GOLD();
    m.side = T.DoubleSide;
    g.add(
      tube(
        [
          [0, 1.75, 0.2],
          [0, 1.75, 0.62],
          [0, 1.72, 0.68],
          [0, 1.66, 0.66],
          [0, 1.655, 0.36],
          [0, 1.69, 0.3],
          [0, 1.72, 0.34],
          [0, 1.72, 0.6],
        ],
        0.0085,
        m,
      ),
    );
    for (const z of [0.42, 0.455, 0.49]) add(g, cyl(0.013, 0.013, 0.12, 18), m, 0, 1.7, z);
    const b = bell(0.075, 0.24, m);
    b.rotation.x = Math.PI / 2;
    b.position.set(0, 1.72, 0.58);
    g.add(b);
  },
  trombone(g) {
    const m = GOLD();
    m.side = T.DoubleSide;
    g.add(
      tube(
        [
          [0, 1.75, 0.2],
          [0, 1.75, 0.98],
          [0, 1.72, 1.02],
          [0, 1.68, 0.98],
          [0, 1.68, 0.3],
        ],
        0.0085,
        m,
      ),
    );
    g.add(
      tube(
        [
          [0.05, 1.75, 0.3],
          [0.05, 1.8, 0],
          [0.05, 1.86, -0.1],
          [0.05, 1.9, 0],
          [0.05, 1.88, 0.4],
        ],
        0.01,
        m,
      ),
    );
    const b = bell(0.115, 0.34, m);
    b.rotation.x = Math.PI / 2;
    b.position.set(0.05, 1.88, 0.38);
    g.add(b);
  },
  sousa(g) {
    const m = GOLD();
    m.side = T.DoubleSide;
    const P = [];
    for (let i = 0; i <= 22; i++) {
      const t = 0.5 + (i / 22) * 6.1;
      P.push([Math.cos(t) * 0.36 + 0.02, 1.36 + Math.sin(t) * 0.42, Math.sin(t) * -0.2 + 0.02]);
    }
    g.add(tube(P, 0.036, m));
    g.add(
      tube(
        [
          [0.32, 1.5, -0.06],
          [0.33, 1.85, -0.16],
          [0.24, 2.1, -0.16],
          [0.12, 2.2, -0.05],
        ],
        0.048,
        m,
      ),
    );
    g.add(
      tube(
        [
          [0.3, 1.4, 0.16],
          [0.16, 1.62, 0.3],
          [0.02, 1.75, 0.2],
        ],
        0.014,
        m,
      ),
    );
    const b = bell(0.33, 0.42, m);
    b.rotation.x = 1.15;
    b.position.set(0.12, 2.16, -0.1);
    g.add(b);
  },
  snare(g, c) {
    add(g, cyl(0.2, 0.2, 0.17, 48), M(c, 0.3, 0.25), 0, 0.98, 0.42);
    for (const y of [0.9, 1.06]) add(g, new T.TorusGeometry(0.2, 0.009, 10, 48), M(0xdfe3e8, 0.2, 0.95), 0, y, 0.42, Math.PI / 2);
    add(g, cyl(0.196, 0.196, 0.006, 48), M(0xf7f5ee, 0.55), 0, 1.066, 0.42);
    for (const s of [-1, 1])
      g.add(
        tube(
          [
            [s * 0.17, 1.02, 0.34],
            [s * 0.19, 1.4, 0.17],
            [s * 0.13, 1.63, 0.02],
            [s * 0.1, 1.5, -0.14],
          ],
          0.014,
          M(0xffffff, 0.7),
        ),
      );
  },
  cymbals() {},
};
// Give someone an instrument and the pose that goes with it.
function equip(a, k, c) {
  a.gear = n => equip(n, k, c);
  const g = new T.Group();
  INST[k](g, c);
  g.scale.setScalar(a.a.k);
  a.root.add(g);
  const stick = (s, o) => a.h.b[s].add(o);
  if (k === 'snare')
    for (const s of ['handL', 'handR']) {
      const o = new T.Mesh(cyl(0.007, 0.01, 0.36, 12), M(0xe6cfa0, 0.6));
      o.position.set(0, -0.09, 0.13);
      o.rotation.x = 1.25;
      stick(s, o);
    }
  if (k === 'cymbals')
    for (const s of ['handL', 'handR']) {
      const o = new T.Mesh(new T.SphereGeometry(0.42, 44, 8, 0, 7, 0, 0.42).translate(0, -0.4, 0), M(0xe2b03c, 0.25, 0.95));
      o.material.side = T.DoubleSide;
      o.rotation.z = (s === 'handL' ? 1 : -1) * 1.45;
      o.position.set(0, -0.1, 0);
      stick(s, o);
    }
  g.traverse(o => ((o.castShadow = true), o.layers.enable(1)));
  a.play1 = { trumpet: 'brass', trombone: 'brass', sousa: 'tuba', snare: 'sticks', cymbals: 'crash' }[k];
  a.slide = k === 'trombone';
  return a;
}
export const jam = (a, b, hit = 1) => a.play(a.play1, { b, hit, slide: a.slide }, true);

export const cheerer = (i, K) =>
  poms(
    new Actor({
      ...npcSpec([4, 6, 5, 7, 2, 4, 6, 8][i % 8]),
      cache: null,
      outfit: 'sport',
      top: K.court,
      bottom: i % 2 ? K.court : 0x15171c,
      beard: 0,
    }),
    K.court,
    K.alt || 0xffffff,
  );
export const bander = (i, k, K) =>
  equip(
    new Actor({ ...npcSpec([5, 0, 3, 7, 2, 8, 6, 1][i % 8]), cache: 'band' + i, outfit: 'casual', top: K.court, bottom: 0x15171c, cap: K.court }),
    k,
    K.court,
  );

// ---- a basket toss: load, throw, touch toes, catch ------------------------------------
class Toss {
  constructor(flyer, bases) {
    this.f = flyer;
    this.b = bases;
    this.st = 'idle';
  }
  load(p) {
    this.st = 'load';
    this.y = 0.15 + 0.75 * clamp(p / 0.4);
    this.p = p;
  }
  go(q) {
    this.st = 'air';
    this.t = 0;
    this.T = 1.05 + 0.42 * q;
    this.y0 = this.y;
  }
  get u() {
    return this.st === 'air' ? this.t / this.T : 0;
  }
  catch(ok) {
    this.st = 'land';
    this.ok = ok;
    this.t = 0;
    this.y0 = this.y;
  }
  // dt, then the bases and flyer take their poses.
  update(dt) {
    const f = this.f;
    if (this.st === 'idle') return false;
    this.t += dt;
    let lift = 0;
    if (this.st === 'load') {
      lift = clamp(this.p / 0.45) * 0.45;
      f.play('vee', { b: 0.5 }, true);
    }
    if (this.st === 'air') {
      this.y = this.y0 + 4.9 * this.T * this.t - 4.9 * this.t * this.t;
      const u = this.u;
      f.play('toetouch', { k: clamp(Math.sin(clamp(u) * Math.PI) * 1.5 - 0.5) }, true);
      lift = u < 0.25 ? 1 : 0.6;
      if (this.y < 0.5) this.y = 0.5;
    }
    if (this.st === 'land') {
      const k = clamp(this.t / 0.7);
      this.y = lerp(this.y0, 0, k * k * (3 - 2 * k));
      f.play(this.ok ? 'vee' : 'armsout', { b: 0.5 }, true);
      lift = 0.5 * (1 - k);
      if (k >= 1) {
        this.st = 'idle';
        this.y = 0;
        f.root.position.y = f.a.y = 0;
        this.b.forEach(a => a.a.stop());
        return false;
      }
    }
    f.root.position.y = f.a.y = this.y;
    this.b.forEach(a => a.play('lift', { k: lift }, true));
    return true;
  }
}

// ================= CHEERLEADER ======================================================
const YELL = { go: ['GO!', 'FIGHT!', 'WIN!', 'TONIGHT!'], def: ['DE-', 'FENSE!', 'DE-', 'FENSE!'] };
export class Cheer extends Floor {
  setup() {
    const pre = !this.live;
    this.title = pre ? 'Stunt warm-up' : 'Sideline cheer';
    this.goal = pre ? 'Lead the squad through its stunts and counts.' : 'Lead the squad: chants, stunts and rolling waves.';
    this.target = 8;
    this.stage = 1;
    const K = (this.K = this.m.kits[this.m.homeT]);
    this.floor(cheerer(0, K), { x: 3, z: pre ? 3 : 8.7, speed: 5.8 });
    this.sq = [1, 2, 3, 4].map(i => {
      const a = cheerer(i, K);
      a.at(3 + (i - 2.5) * 1.1, pre ? 2 : 8.9, Math.PI);
      this.m.group.add(a.root);
      return a;
    });
    this.toss = new Toss(this.sq[0], [this.sq[1], this.sq[2]]);
    this.next();
  }
  zone() {
    const L = this.live
      ? [
          [-10, 8.75],
          [-5, 8.75],
          [5, 8.75],
          [10, 8.75],
        ]
      : [
          [-7, 3],
          [0, 0],
          [7, 3],
          [-5, -3],
          [5, -3],
        ];
    return pickOne(L.filter(p => Math.hypot(p[0] - this.x, p[1] - this.z) > 3));
  }
  next(k) {
    this.job?.s && this.unspot(this.job.s);
    k ??= pickOne(['chant', 'stunt', 'wave'].filter(q => q !== this.job?.k && (this.live || q !== 'wave')));
    const [x, z] = k === 'floor' ? [0, 0] : this.zone(),
      J = (this.job = { k, x, z, t: 1, n: 0 });
    if (k === 'wave') {
      J.x0 = this.x > 0 ? 11 : -11;
      J.s = this.spot({ x: J.x0, z: 8.75, r: 0, y: 2.2, label: () => null });
    } else if (k === 'stunt')
      J.s = this.spot({
        x,
        z,
        fz: -1,
        r: 1.2,
        y: 2.4,
        label: () => (this.toss.st === 'air' ? 'Catch!' : this.set ? 'Hold to load, let go to throw' : 'Squad, get set'),
        tap: () => {},
        hold: () =>
          this.toss.st !== 'idle' || !this.set || J.over
            ? null
            : {
                t: 1.15,
                green: 1,
                w: 0.14,
                pose: 'lift',
                tick: (dt, p) => this.toss.load(p),
                done: (p, ok) => {
                  this.toss.go(ok ? 1 : 0.35);
                  J.ok = ok;
                  this.au.tone(300, 0.4, { to: 900, v: 0.12 });
                },
              },
      });
    else J.s = this.spot({ x, z, fz: k === 'floor' ? 1 : -1, r: 1.4, y: 2.4, label: () => this.words(0), tap: () => this.yell(0) });
    this.tg = this.tag(
      h('span', {}, { chant: '📣 Start a chant', stunt: '🤸 Basket toss', wave: '🌊 Roll the wave', floor: '⭐ Take the floor' }[k]),
    );
    this.ui.pinSet([{ pos: () => V.set(this.sx(J.s), 2.9, this.sz(J.s)), node: this.tg.node }]);
  }
  words(i) {
    const k = this.job.k;
    if (!['chant', 'floor'].includes(k)) return null;
    return k === 'floor' ? (i ? null : 'Next count') : i ? 'De-fense!' : 'Go, fight, win!';
  }
  second() {
    return this.at === this.job?.s ? this.words(1) : null;
  }
  second2() {
    if (this.second()) this.yell(1);
  }
  // Right words for who has the ball, and on the beat.
  yell(i) {
    const J = this.job,
      b = (this.t * 2) % 1,
      on = Math.min(b, 1 - b) < 0.24,
      floor = J.k === 'floor',
      need = floor || !this.live ? i : this.S.poss === this.m.homeT ? 0 : 1;
    if (!this.live && !floor && J.n % 2 !== i) return this.ui.toast(`Your ${i ? 'left' : 'right'} side says it next`, 'bad');
    if (i !== need) {
      this.ui.toast(need ? 'They have the ball: defense!' : 'We have the ball: go, fight, win!', 'bad');
      return this.au.bad();
    }
    this.all(floor ? ['vee', 'kick', 'pump', 'dance2'][J.n % 4] : i ? 'pump' : 'vee', 0.6);
    this.au.tone(on ? 440 + J.n * 60 : 200, 0.12, { type: 'square', v: 0.1 });
    if (!on) {
      J.off = 1;
      return this.ui.toast('Off the beat');
    }
    this.m.arena.cheer(0.6 + J.n * 0.08, 1.2);
    this.ui.big((i ? YELL.def : YELL.go)[J.n % 4], '', 420);
    if (++J.n >= (floor ? 8 : 4) && !J.off) {
      // Not a word out of place, and the crowd gives it back to you.
      this.pts += 10;
      this.after(0.5, () => {
        this.ui.big((i ? YELL.def : YELL.go).join(' '), 'The crowd answers', 1200);
        this.m.arena.cheer(1, 2);
      });
    }
    if (J.n >= (floor ? 8 : 4)) this.win(floor ? 'They brought the house down' : 'The whole section joins in', floor ? 24 : 12);
  }
  all(k, s) {
    this.act(k, s);
    this.sqT = s;
    this.sqA = k;
  }
  win(t, n = 12) {
    this.hit(t, n + Math.round(this.job.t * 8));
    this.m.arena.cheer(0.95, 2);
    if (this.live) this.sim.shift(this.m.homeT, 0.014);
    this.job.over = 1;
    this.after(0.7, () => this.next());
  }
  use() {
    if (this.toss.st === 'air') return this.grab();
    super.use();
  }
  grab() {
    const u = this.toss.u,
      ok = Math.abs(u - 0.93) < 0.13;
    this.app.meter(null);
    if (u < 0.5) return;
    this.toss.catch(ok);
    if (!ok) {
      this.miss('Wobbly catch');
      if (++this.job.n > 1) this.after(0.8, () => this.next());
      return;
    }
    this.win(this.job.ok ? 'Sky high, and safe' : 'Good catch', this.job.ok ? 18 : 9);
  }
  tick(dt) {
    const J = this.job,
      b = this.t * 2;
    // A timeout is the squad's big moment.
    if (this.live && this.S.phase === 'timeout') {
      if (!this.tmo) {
        this.tmo = 1;
        if (this.toss.st === 'idle') this.next('floor');
      }
    } else {
      this.tmo = 0;
      if (J.k === 'floor' && !J.over) this.next();
    }
    // Let go of the load without throwing: set her down gently.
    if (this.toss.st === 'load' && !this.work) this.toss.catch(true);
    this.formation(dt, b);
    if (this.job.over) return;
    const Q = this.job;
    if (Q.k !== 'floor' && this.toss.st === 'idle') Q.t -= (dt / 18) * this.rush;
    this.gauge(this.tg.bar, Q.t);
    if (Q.t < 0) {
      this.miss('The moment passed');
      return this.next();
    }
    if (Q.k === 'wave') {
      // Reach the start, then run the rail end to end with the poms up.
      const d = Math.sign(Q.x0);
      if (!Q.on && Math.abs(this.x - Q.x0) < 1.2) {
        Q.on = 1;
        Q.s.x = -Q.x0;
        this.m.arena.wave();
      }
      if (Q.on) {
        if (Math.abs(this.vx) > 2) this.all('vee', 0.2);
        this.m.arena.cheer(0.7, 0.3);
        Q.w = (Q.w || 0) + dt;
        // Hold your speed and the wave keeps up with you.
        if ((this.x + Q.x0) * d < 1.2)
          this.win(Q.w < 4.6 ? 'Twice round! You never slowed down' : 'The wave goes all the way round', Q.w < 4.6 ? 22 : 14);
      }
    }
    this.tg.node.style.visibility = this.toss.st === 'idle' ? '' : 'hidden';
    if (this.toss.st === 'air') {
      const u = this.toss.u;
      this.app.meter(V.set(this.x, 1.5, this.z), Math.min(1, (u * 0.8) / 0.93), 0.8, 0.11);
      if (u > 1.07) this.grab();
    }
    this.aim = this.toss.st === 'idle' ? Q.s : null;
    const mine = this.S.poss === this.m.homeT;
    this.task(
      {
        chant:
          this.at !== Q.s
            ? 'Get the squad in place'
            : this.live
              ? mine
                ? 'We have the ball: go, fight, win!'
                : 'They have the ball: de-fense!'
              : 'Call and answer, on the beat',
        stunt:
          this.at !== Q.s
            ? 'Get the squad in place'
            : this.toss.st === 'air'
              ? 'Catch the flyer!'
              : this.set
                ? 'Load the basket and throw'
                : 'Squad, get set',
        wave: Q.on ? 'Run it all the way down' : 'Go to the end of the rail',
        floor: 'Timeout! Eight counts at center court',
      }[Q.k],
      Q.k === 'chant' || Q.k === 'floor' ? '●'.repeat(1 + (Math.floor(b) % 4)) : '',
    );
    if ((Q.k === 'chant' || Q.k === 'floor') && this.at === Q.s) {
      const n = Math.floor(b);
      if (n !== this.lb) this.au.tone(n % 4 ? 90 : 130, 0.05, { v: 0.2 });
      this.lb = n;
      this.disc.scale.setScalar(1.6 - (b % 1) * 0.5);
    } else this.disc.scale.setScalar(1);
  }
  // Where the others stand: around the stunt, in a line beside you, or strung out behind.
  formation(dt, b) {
    const J = this.job,
      near = this.at === J.s,
      st = J.k === 'stunt' && (near || this.toss.st !== 'idle');
    let ok = true;
    this.sqT = (this.sqT || 0) - dt;
    const up = this.toss.update(dt);
    this.sq.forEach((a, i) => {
      const [ox, oz, yaw] = st
        ? [
            [0, -0.95, 0],
            [0.62, -0.95, -Math.PI / 2],
            [-0.62, -0.95, Math.PI / 2],
            [1.75, -0.7, 0],
          ][i]
        : J.k === 'floor' && near
          ? [[-2.2, 1.1, 2.2, -1.1][i], [-1.5, -1.2, -1.5, -1.2][i], 0]
          : [[-1.1, 1.1, -2.2, 2.2][i], this.live ? 0.1 : -0.9, near ? Math.PI : null];
      let x = (st || near ? J.s.x : this.x) + ox,
        z = (st || near ? this.sz(J.s) : this.z) + oz;
      if (this.closed) {
        x = clamp(x, -15.4, 15.4);
        if (!st) z = Math.max(z, 8.5);
      }
      const p = a.root.position,
        d = Math.hypot(x - p.x, z - p.z);
      if (d > 0.16 && !(up && i < 3)) {
        const [wx, wz] = st ? [x, z] : this.way(x, z, p.x, p.z);
        a.go([[wx, wz]], clamp(d * 2.6, 1.3, 7));
        if (st && i < 3) ok = false;
        if (this.sqT < 0) a.a.stop();
      } else {
        a.path = [];
        if (yaw != null) a.yaw = yaw;
        else a.yaw = this.me.root.rotation.y;
        if (!(up && i < 3)) this.sqT > 0 ? a.play(this.sqA, { b }, true) : near ? a.play('pump', { b }, true) : a.a.stop();
      }
      if (this.sqT > 0 && a.a.action) a.a.opt.b = b;
      a.update(dt);
    });
    if (this.me.a.action && this.actT > 0) this.me.a.opt.b = b;
    this.set = st && ok;
  }
  // Stunts get a low angle that looks up with the flyer.
  camera(dt) {
    const J = this.job;
    if (J?.k !== 'stunt' || this.at !== J.s || J.over) return super.camera(dt);
    const y = this.toss.st === 'idle' ? 0 : this.sq[0].root.position.y;
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      look: 1,
      pose: this.live
        ? [[J.x + 1.4, 3, this.sz(J.s) + 4], [J.x + 0.3, 1.3 + y * 0.55, this.sz(J.s) - 1], 62, 5]
        : [[J.x + 1.6, 1.7, this.sz(J.s) + 6], [J.x + 0.3, 1.5 + y * 0.45, this.sz(J.s) - 1], 52, 5],
    });
  }
  close() {
    super.close();
    this.sq.forEach(a => a.dispose());
  }
}

// ================= PEP BAND: LIVE ===================================================
const SEC = [
  ['drums', '🥁', 'drums', ['snare', 'snare']],
  ['brass', '🎺', 'trumpets', ['trumpet', 'trombone']],
  ['low', '📯', 'sousaphones', ['sousa', 'sousa']],
  ['cym', '💥', 'cymbals', ['cymbals']],
];
const TUNE = {
  defense: ['They have the ball: drums and sousaphones', ['drums', 'low']],
  celebrate: ['We scored! Trumpets and cymbals', ['brass', 'cym']],
  lift: ['Lift them: drums and trumpets', ['drums', 'brass']],
  break: ['Break in play: everybody', ['drums', 'brass', 'low', 'cym']],
  play: ['We have the ball: just the drums', ['drums']],
};
export class BandLive extends Walk {
  setup() {
    this.title = 'Stand tunes';
    this.goal = 'Lead the band: bring in the sections the moment needs.';
    this.target = 8;
    const g = (this.g = new T.Group()),
      K = this.m.kits[this.m.homeT];
    this.m.group.add(g);
    g.position.set(0, 0, 9.4);
    add(g, rbox(9.6, 0.3, 2.5, 0.04), M(0x1a1e25, 0.6), 0, 0.15, 1.15);
    const sg = sign(['HOOP CITY BAND'], 3.4, 0.5, '#' + (K.court >>> 0).toString(16).padStart(6, '0'));
    sg.position.set(0, 0.62, -0.18);
    sg.rotation.y = Math.PI;
    g.add(sg);
    this.roam(new Actor({ ...npcSpec(8), cache: 'major', outfit: 'casual', top: 0xf4f6f8, bottom: 0x15171c, cap: K.court }), {
      x: 0,
      z: 11.2,
      y: 0.3,
      yaw: Math.PI,
      box: [-4.5, 10.85, 4.5, 11.5],
      speed: 4.2,
    });
    this.lv = { drums: 0, brass: 0, low: 0, cym: 0 };
    this.on = {};
    this.mus = [];
    this.sp = SEC.map(([k, icon, name, L], i) => {
      const x = [-3.3, -1.1, 1.2, 3.4][i];
      L.forEach((q, j) => {
        const a = bander(i * 2 + j, q, K);
        a.at(x + (j - (L.length - 1) / 2) * 0.95, 10.15, Math.PI, 0.3);
        this.m.group.add(a.root);
        this.mus.push({ a, k });
      });
      return this.spot({
        x,
        z: 10.95,
        fz: -1,
        r: 0.95,
        y: 2.15,
        k,
        label: () => (this.on[k] ? `Quiet the ${name}` : `Bring in the ${name}`),
        tap: () => {
          this.on[k] = !this.on[k];
          if (this.on[k]) this.lv[k] = 1;
          this.act('point', 0.45);
          this.au.tone(this.on[k] ? 620 : 300, 0.08, { v: 0.1 });
          this.pins();
        },
      });
    });
    this.au.loop('band', 116);
    this.pt = 0;
    this.pins();
  }
  second() {
    return this.roll > 0 ? null : 'Fanfare';
  }
  // A quick flourish: worth it right after a basket or a stop in play.
  second2() {
    if (this.roll > 0) return;
    this.roll = 8;
    this.act('handsup', 0.7);
    [523, 659, 784, 1047].forEach((f, i) =>
      [1, 0.75].forEach(q => this.au.tone(f * q, i > 2 ? 0.6 : 0.13, { type: 'sawtooth', v: 0.07, at: i * 0.12, rev: 1 })),
    );
    const c = this.cue(),
      q = this.au.beat % 1;
    if (Math.min(q, 1 - q) < 0.2) {
      this.pts += 5;
      this.ui.toast('Right on the downbeat', 'good');
    }
    if (c === 'celebrate' || c === 'break') {
      this.pts += 10;
      this.m.arena.cheer(0.9, 2);
      this.ui.toast('Perfect fanfare', 'good');
    } else this.ui.toast('Save it for a basket or a break');
  }
  event(e) {
    if (e.k === 'score') this.lastScore = e.team;
  }
  pins() {
    this.ui.pinSet(
      SEC.map(([k, icon], i) => {
        const s = this.sp?.[i] || { x: 0 };
        s.tg = this.tag(h('b', {}, icon));
        s.tg.node.classList.toggle('need', !!this.need?.includes(k));
        return { pos: new T.Vector3([-3.3, -1.1, 1.2, 3.4][i], 2.75, 10.1), node: s.tg.node };
      }),
    );
  }
  run(dt) {
    this.roll = (this.roll || 0) - dt;
    let c = this.cue();
    // Let a cue settle for a moment so quick changes do not flicker.
    if (c !== this.cq) ((this.cq = c), (this.ct = 0));
    this.ct += dt;
    if (this.ct > 0.7 && c !== this.now) {
      this.now = c;
      this.need = TUNE[c][1];
      this.done = 0;
      this.late = 0;
      this.pins();
    }
    if (!this.need) return;
    for (const [k] of SEC) {
      if (this.on[k]) {
        this.lv[k] -= (dt / 15) * this.rush;
        if (this.lv[k] <= 0) {
          this.on[k] = false;
          this.pins();
        }
      }
    }
    this.sp.forEach(s => this.gauge(s.tg?.bar, this.on[s.k] ? this.lv[s.k] : 0));
    const L = this.au.lp;
    this.vol ??= { drums: 0, brass: 0, low: 0, cym: 0 };
    for (const [k] of SEC) this.vol[k] += ((this.on[k] ? 1 : 0) - this.vol[k]) * Math.min(1, dt * 6);
    if (L) L.mix = this.vol;
    const b = this.au.beat;
    this.mus.forEach(({ a, k }) => {
      jam(a, b, this.vol[k]);
      a.update(dt);
    });
    const off = this.sp.filter(s => !!this.on[s.k] !== this.need.includes(s.k)),
      right = !off.length;
    if (right) {
      this.pt += dt;
      this.m.arena.cheer(0.55, 0.4);
      if (!this.done && (this.done = 1)) {
        this.sim.shift(this.m.homeT, 0.02);
        this.m.arena.cheer(0.95, 2.4);
        if (this.late < 3.5) {
          this.pts += 8;
          this.ui.big('Tight change', '', 700);
        }
        this.hit(
          {
            defense: 'You can feel that drumbeat',
            celebrate: 'The house is rocking',
            lift: 'They are back on their feet',
            break: 'What a sound',
            play: 'A steady pulse',
          }[this.now],
        );
      }
    } else if (!this.done && (this.late += dt) > 11 / this.rush) {
      this.done = 1;
      this.miss('The moment passed');
    }
    this.aim = this.app.opt.level === 2 ? null : off.sort((p, q) => this.dist(p) - this.dist(q))[0];
    this.task(
      TUNE[this.now][0],
      SEC.filter(s => this.need.includes(s[0]))
        .map(s => s[1])
        .join(' '),
    );
  }
  want() {
    return this.aim;
  }
  camera(dt) {
    const b = this.m.ball.position,
      w = innerHeight > innerWidth ? 0.95 : 0.5;
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      look: 1,
      pose: [[this.x * w, 5.3, 14.2], [lerp(this.x * w, b.x, 0.2), 0.9, 6.9], 60, 4],
    });
  }
  close() {
    this.au.stopLoop();
    this.g.removeFromParent();
    this.mus.forEach(q => q.a.dispose());
  }
}

// ================= ON-BEAT SHOWS ====================================================
export const CHEER_PADS = [
  ['🙌', 'High V'],
  ['🦵', 'Kick'],
  ['✊', 'Punch'],
  ['🤸', 'Toss'],
];
export const BAND_PADS = [
  ['🥁', 'Left'],
  ['🪘', 'Right'],
  ['💥', 'Rim'],
  ['🎺', 'Hit'],
];
// Marching and dancing shapes for eight people, you at the front.
const SHAPES = [
  [
    [0, 2.2],
    [-1.3, 1.2],
    [1.3, 1.2],
    [-2.6, 0.2],
    [2.6, 0.2],
    [-3.9, -0.8],
    [3.9, -0.8],
    [0, -0.4],
  ],
  [
    [0, 1.6],
    [-1.2, 1.6],
    [1.2, 1.6],
    [-2.4, 1.6],
    [2.4, 1.6],
    [-3.6, 1.6],
    [3.6, 1.6],
    [0, 0],
  ],
  [
    [0, 2],
    [-1.6, 1.4],
    [1.6, 1.4],
    [-2.2, 0],
    [2.2, 0],
    [-1.6, -1.4],
    [1.6, -1.4],
    [0, -2],
  ],
  [
    [0, 2],
    [-1.5, 2],
    [1.5, 2],
    [-0.75, 0.6],
    [0.75, 0.6],
    [-2.25, 0.6],
    [2.25, 0.6],
    [0, -0.8],
  ],
];
export const shows = Base => {
  class Troupe extends Base {
    place(K, make) {
      this.act = make(0, K);
      this.act.at(...SHAPES[0][0], 0);
      this.dancers = SHAPES[0].slice(1).map((p, i) => {
        const a = make(i + 1, K);
        a.at(p[0], p[1], 0);
        this.m.group.add(a.root);
        return a;
      });
      this.shape = 0;
    }
    // Everyone drifts to their next mark every sixteen beats, still in step.
    move(b) {
      const n = Math.floor(b / 16) % SHAPES.length;
      this.shape = n;
      const k = this.march ? Math.sin((b / 16) * Math.PI * 0.5) * 1.3 : 0;
      [this.act, ...this.dancers].forEach((a, i) => {
        if (this.trio?.includes(a)) return;
        const [x, z] = SHAPES[n][i],
          p = a.root.position,
          tx = x + k,
          d = Math.hypot(tx - p.x, z - p.z);
        if (d > 0.12) a.go([[tx, z]], clamp(d * 1.8, 0.5, 2.4));
        else {
          a.path = [];
          a.yaw = 0;
        }
      });
    }
    camera(dt) {
      const t = this.t,
        port = innerHeight > innerWidth;
      this.m.camera(this.app.stage.camera, dt, this.sim, {
        mode: 'Custom',
        look: 1,
        pose: [[Math.sin(t * 0.18) * 3.4, 2.5, port ? 11 : 9.6], [0, port ? -0.5 : -0.55, 0.8], 46, 3],
      });
    }
  }
  return {
    cheer: class extends Troupe {
      cast(K) {
        this.place(K, cheerer);
        this.toss = new Toss(this.dancers[6], [this.dancers[0], this.dancers[1]]);
      }
      onHit(l, q) {
        super.onHit(l, q);
        if (q <= 0) return;
        this.pose1 = ['vee', 'kick', 'pump', 'vee'][l];
        this.mt = 0.85;
        if (l === 3 && this.R.combo > 3 && !this.trio) {
          this.trio = this.dancers.filter((_, i) => i === 6 || i < 2);
          this.lt = 0;
        }
      }
      dance(d, i, b, dt) {
        if (!i) {
          this.move(b);
          if (this.trio) this.throw(dt);
          if (this.mt > 0) this.act.play(this.pose1, { b }, true);
        }
        if (!this.trio?.includes(d)) d.play(this.mt > 0 ? this.pose1 : ['dance1', 'dance3', 'dance2'][Math.floor(b / 16) % 3], { b }, true);
        d.a.opt.b = this.trio?.includes(d) ? d.a.opt.b : b;
        d.update(dt);
      }
      throw(dt) {
        const [l, r, f] = this.trio,
          at = [
            [l, -0.62, Math.PI / 2],
            [r, 0.62, -Math.PI / 2],
            [f, 0, 0],
          ];
        this.lt += dt;
        if (this.lt < 0.9) {
          at.forEach(([a, x, y]) => {
            const p = a.root.position;
            Math.hypot(x - p.x, 0 - p.z) > 0.12 ? a.go([[x, 0]], 4) : ((a.path = []), (a.yaw = y));
          });
          return;
        }
        at.forEach(([a, x, y]) => {
          a.path = [];
          a.root.position.x = x;
          a.root.position.z = 0;
          a.yaw = y;
        });
        if (this.toss.st === 'idle') this.toss.load(0);
        if (this.toss.st === 'load') {
          this.toss.load(Math.min(0.8, (this.lt - 0.9) * 1.5));
          if (this.lt > 1.45) this.toss.go(1);
        }
        if (this.toss.st === 'air' && this.toss.u > 0.95) {
          this.toss.catch(true);
          this.m.arena.cheer(1, 2);
        }
        if (!this.toss.update(dt) && this.lt > 1.6) this.trio = null;
      }
    },
    band: class extends Troupe {
      cast(K) {
        this.march = this.key !== 'pre';
        const kit = ['snare', 'trumpet', 'trumpet', 'sousa', 'sousa', 'trombone', 'trombone', 'cymbals'];
        this.place(K, i => bander(i, kit[i], K));
        this.hitK = 0.4;
      }
      onHit(l, q) {
        super.onHit(l, q);
        this.hitK = q > 0 ? 1 : 0.2;
        if (q > 0)
          [
            () => this.au.burst(2300, 0.7, 0.1, 0.5),
            () => this.au.burst(1500, 0.7, 0.12, 0.5),
            () => this.au.tone(900, 0.05, { type: 'square', v: 0.12 }),
            () => this.au.pad(2),
          ][l]();
      }
      dance(d, i, b, dt) {
        if (!i) {
          this.move(b);
          this.hitK += (0.55 - this.hitK) * dt;
          // Your playing leads the mix: miss and the band thins out.
          const n = clamp(0.35 + this.R.combo * 0.09);
          if (this.au.lp) this.au.lp.mix = { drums: this.hitK, brass: n, low: n, cym: n };
          jam(this.act, b, this.hitK + 0.2);
        }
        jam(d, b, clamp(0.4 + this.R.combo * 0.08));
        d.update(dt);
      }
    },
  };
};
