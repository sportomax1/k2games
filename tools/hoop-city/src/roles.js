// Every job in the building. A shift is one phase of one job: it owns its
// camera, prompts and scoring, and reports a 0-100 grade when it ends.
import * as T from 'three';
import { h, css } from './ui.js';
import { teams, rosters, abbr, nick, city, logo, roles, look, kit, HEIGHTS } from './data.js';
import { Kitchen, Lot, Shop, Gate, Gym, Press, car, M, rbox } from './venues.js';
import { Actor, npc, npcSpec, mascot, coachSpec, refSpec } from './people.js';
import { Human } from './human.js';
import { Animator, clamp, lerp } from './anim.js';
import { SECTIONS } from './arena.js';
import { C } from './sim.js';
import { BallFX, HEAT, heat, nextRun } from './ballfx.js';
import { PRESS } from './content.js';
import { keyName } from './input.js';

const W = new T.Vector3();
const V = new T.Vector3(),
  pickOne = a => a[Math.floor(Math.random() * a.length)],
  shuffle = a =>
    a
      .map(x => [Math.random(), x])
      .sort((p, q) => p[0] - q[0])
      .map(x => x[1]),
  wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const letter = g => (g >= 97 ? 'A+' : g >= 90 ? 'A' : g >= 84 ? 'B+' : g >= 76 ? 'B' : g >= 68 ? 'C+' : g >= 58 ? 'C' : g >= 45 ? 'D' : 'F');

export class Shift {
  constructor(app, key) {
    this.app = app;
    this.key = key;
    this.live = key.startsWith('live');
    this.t = 0;
    this.good = 0;
    this.bad = 0;
    this.pts = 0;
    this.streak = 0;
    this.best = 0;
    this.lines = [];
  }
  get dur() {
    return this.app.opt.shift;
  }
  get m() {
    return this.app.match;
  }
  get sim() {
    return this.app.sim;
  }
  get S() {
    return this.app.sim.S;
  }
  get ui() {
    return this.app.ui;
  }
  get au() {
    return this.app.audio;
  }
  setup() {}
  update() {}
  down() {}
  up() {}
  choice() {}
  event() {}
  camera() {}
  end() {}
  controls() {
    return {};
  }
  venue(v) {
    this.v = v;
    this.app.showVenue(v);
    return v;
  }
  venueCam(dt) {
    const c = this.v.cam,
      cam = this.app.stage.camera,
      port = innerHeight > innerWidth,
      o = this.app.orbit;
    const s = (this.cs ??= { p: new T.Vector3(...c.p), l: new T.Vector3(...c.l), f: c.f });
    const e = 1 - Math.exp(-dt * 4);
    s.p.lerp(V.set(...c.p), e);
    s.l.lerp(V.set(...c.l), e);
    s.f += (c.f - s.f) * e;
    cam.position.copy(s.p);
    if (o.x || o.y) {
      V.subVectors(s.p, s.l).applyAxisAngle(new T.Vector3(0, 1, 0), clamp(o.x, -0.5, 0.5));
      cam.position.copy(s.l).add(V);
      cam.position.y += clamp(o.y, -0.3, 0.6) * V.length() * 0.3;
    }
    cam.position.lerp(s.l, clamp(1 - this.app.zoom, -0.25, 0.4));
    cam.lookAt(s.l);
    cam.fov = port ? Math.min(92, (2 * Math.atan(Math.tan((s.f * Math.PI) / 360) * (this.v.portK || 1.5)) * 180) / Math.PI) : s.f;
    cam.updateProjectionMatrix();
  }
  hit(txt, n = 10) {
    this.good++;
    this.streak++;
    this.best = Math.max(this.best, this.streak);
    this.pts += n + Math.min(10, this.streak);
    this.ui.toast(txt, 'good');
    this.au.ok();
    this.app.input.rumble(0.3, 80);
  }
  miss(txt) {
    this.bad++;
    this.streak = 0;
    this.ui.toast(txt, 'bad');
    this.au.bad();
    this.app.input.rumble(0.7, 160);
  }
  grade() {
    const n = this.good + this.bad;
    return n ? clamp(Math.round(((100 * this.good) / n) * Math.min(1, 0.55 + (this.good / (this.target || 8)) * 0.5)), 0, 100) : 0;
  }
  result() {
    return { grade: this.grade(), lines: [['Handled', this.good], ['Missed', this.bad], ['Best streak', this.best], ...this.lines] };
  }
  // what the building needs right now; drives the DJ, mascot and fan prompts
  cue() {
    const S = this.S,
      H = this.m.homeT;
    if (S.phase === 'timeout' || S.phase === 'break') return 'break';
    if (S.phase === 'dead' && S.reason === 'score' && this.lastScore === H) return 'celebrate';
    if (S.phase === 'live' && S.poss !== H) return 'defense';
    if (S.score[H] < S.score[1 - H] - 5 || S.mom * (H ? -1 : 1) < -0.3) return 'lift';
    return S.phase === 'live' ? 'play' : 'lift';
  }
}

// ---- falling-note rhythm lane shared by DJ sets, mascot shows and fan cam ------
export class Rhythm {
  constructor(app, { labels, bpm = 112, style = 'hype', beats = 96, onHit, density = 0.62 }) {
    this.app = app;
    this.labels = labels;
    this.bpm = bpm;
    this.onHit = onHit;
    app.audio.loop(style, bpm);
    this.notes = [];
    let last = -1;
    for (let b = 6; b < beats; b++) {
      if (Math.random() < density + (b % 4 === 0 ? 0.4 : 0)) {
        let l;
        do l = Math.floor(Math.random() * 4);
        while (l === last && Math.random() < 0.7);
        last = l;
        this.notes.push({ b, l });
        if (b > beats * 0.5 && Math.random() < 0.2) this.notes.push({ b: b + 0.5, l: (l + 1 + Math.floor(Math.random() * 3)) % 4 });
      }
    }
    this.cv = h('canvas.lane');
    app.ui.hud.append(this.cv);
    this.combo = 0;
    this.p = 0;
    this.g = 0;
    this.m = 0;
    this.fl = [0, 0, 0, 0];
    this.size();
  }
  size() {
    const w = Math.min(420, innerWidth * 0.86),
      hh = Math.min(300, innerHeight * 0.38),
      d = Math.min(2, devicePixelRatio);
    this.cv.width = w * d;
    this.cv.height = hh * d;
    this.cv.style.width = w + 'px';
    this.cv.style.height = hh + 'px';
  }
  get beat() {
    return this.app.audio.beat;
  }
  press(l) {
    const b = this.beat,
      s = 60 / this.bpm;
    let best = null,
      m = 0.19;
    for (const n of this.notes)
      if (!n.d && n.l === l) {
        const d = Math.abs(n.b - b) * s;
        if (d < m) {
          m = d;
          best = n;
        }
      }
    this.fl[l] = 1;
    if (!best) {
      this.combo = 0;
      this.j = ['Early', '#ff7a6b', 1];
      this.onHit?.(l, 0);
      return;
    }
    best.d = 1;
    const q = m < 0.075 ? 2 : 1;
    q === 2 ? this.p++ : this.g++;
    this.combo++;
    this.max = Math.max(this.max || 0, this.combo);
    this.j = [q === 2 ? 'PERFECT' : 'GOOD', q === 2 ? '#7dffb0' : '#ffd34d', 1];
    this.app.input.rumble(0.25, 50);
    this.onHit?.(l, q);
  }
  update(dt) {
    const b = this.beat,
      x = this.cv.getContext('2d'),
      W = this.cv.width,
      H = this.cv.height,
      s = 60 / this.bpm;
    for (const n of this.notes)
      if (!n.d && (b - n.b) * s > 0.19) {
        n.d = 2;
        this.m++;
        this.combo = 0;
        this.j = ['MISS', '#ff7a6b', 1];
        this.onHit?.(n.l, -1);
      }
    x.clearRect(0, 0, W, H);
    const top = 0.5,
      X = (l, u) => W / 2 + (l - 2) * W * 0.235 * lerp(top, 1, u),
      Y = u => H * (0.04 + 0.8 * u * u * 0.4 + 0.8 * u * 0.6);
    x.beginPath();
    x.moveTo(X(0, 0), Y(0));
    x.lineTo(X(4, 0), Y(0));
    x.lineTo(X(4, 1.12), Y(1.12));
    x.lineTo(X(0, 1.12), Y(1.12));
    x.fillStyle = 'rgba(6,10,18,.72)';
    x.fill();
    const col = ['#ff6a5a', '#ffd34d', '#5ec8ff', '#7dffb0'];
    for (let l = 0; l < 4; l++) {
      this.fl[l] = Math.max(0, this.fl[l] - dt * 5);
      if (this.fl[l]) {
        x.globalAlpha = this.fl[l] * 0.35;
        x.fillStyle = col[l];
        x.beginPath();
        x.moveTo(X(l, 0.1), Y(0.1));
        x.lineTo(X(l + 1, 0.1), Y(0.1));
        x.lineTo(X(l + 1, 1.1), Y(1.1));
        x.lineTo(X(l, 1.1), Y(1.1));
        x.fill();
        x.globalAlpha = 1;
      }
      x.strokeStyle = 'rgba(255,255,255,.18)';
      x.lineWidth = 2;
      x.beginPath();
      x.moveTo(X(l, 0), Y(0));
      x.lineTo(X(l, 1.12), Y(1.12));
      x.stroke();
      x.strokeStyle = col[l];
      x.lineWidth = W * 0.009;
      x.beginPath();
      x.ellipse(X(l + 0.5, 1), Y(1), W * 0.095, H * 0.05, 0, 0, 7);
      x.stroke();
    }
    for (const n of this.notes) {
      const u = 1 - (n.b - b) / 5;
      if (n.d === 1 || u < 0 || u > 1.12) continue;
      const k = lerp(top, 1, u);
      x.globalAlpha = Math.min(1, u * 5) * (n.d ? 0.3 : 1);
      x.fillStyle = col[n.l];
      x.beginPath();
      x.ellipse(X(n.l + 0.5, u), Y(u), W * 0.088 * k, H * 0.046 * k, 0, 0, 7);
      x.fill();
      x.fillStyle = 'rgba(255,255,255,.75)';
      x.beginPath();
      x.ellipse(X(n.l + 0.5, u), Y(u) - H * 0.012 * k, W * 0.05 * k, H * 0.018 * k, 0, 0, 7);
      x.fill();
      x.globalAlpha = 1;
    }
    if (this.j && (this.j[2] -= dt * 1.6) > 0) {
      x.globalAlpha = Math.min(1, this.j[2] * 2);
      x.fillStyle = this.j[1];
      x.textAlign = 'center';
      x.font = `800 ${H * 0.13}px "Barlow Condensed"`;
      x.fillText(this.j[0] + (this.combo > 3 ? '  ×' + this.combo : ''), W / 2, H * 0.5);
      x.globalAlpha = 1;
    }
  }
  acc() {
    const n = this.p + this.g + this.m;
    return n ? (this.p + this.g * 0.7) / n : 0;
  }
  stop() {
    this.cv.remove();
    this.app.audio.stopLoop();
  }
}
const LANES = ['steal', 'pass', 'skill', 'shoot'];

// ---- shooting drill used by practice and by the player's warm-up ----------------
export class Drill {
  constructor(shift, group, hoop, dir, spec) {
    this.s = shift;
    this.dir = dir;
    this.hoop = hoop;
    this.r = spec.r;
    this.h = new Human(spec.look);
    this.a = new Animator(this.h);
    this.h.root.traverse(o => o.layers.enable(1));
    group.add(this.h.root);
    this.ball = spec.ball;
    // Shots in the air use spare balls, so the next one can already be in hand.
    this.spare = [0, 1, 2, 3].map(() => {
      const b = spec.ball.clone();
      b.visible = false;
      group.add(b);
      return b;
    });
    this.flights = [];
    this.feed = null;
    this.fx = new BallFX(group);
    this.fx.paint(this.ball, 0);
    this.run = 0;
    this.x = dir * 7;
    this.z = 0;
    this.c = -1;
    this.made = 0;
    this.shots = 0;
    this.st = 'ready';
    this.y = 0;
    this.vy = 0;
    this.tw = 0;
    this.ang = 0;
  }
  spot(x, z) {
    this.tx = x;
    this.tz = z;
  }
  press() {
    if (this.st === 'ready' && !this.moving) {
      this.st = 'charge';
      this.c = 0;
      this.rel = null;
      this.jp = 0;
    }
  }
  release() {
    if (this.st === 'charge' && this.rel == null) this.rel = this.c;
  }
  // True while any shot is still on its way to the rim.
  get fly() {
    return this.flights.some(f => !f.dn);
  }
  get level() {
    return heat(this.run);
  }
  // Move the ball from a point to the player's hands.
  give(from, wait = 0) {
    this.feed = { t: -wait, from: from.clone() };
  }
  streak(made) {
    const before = this.level;
    this.run = nextRun(this.run, made);
    const L = HEAT[this.level];
    const app = this.s.app;
    if (this.level !== before && L) {
      if (Math.abs(this.level) === 2)
        this.s.ui.big(
          L.name.toUpperCase() + (this.level > 0 ? '!' : ''),
          this.level > 0 ? 'Bigger release window until you miss' : 'Make one to thaw out',
          1300,
        );
      else this.s.ui.toast(`${L.icon} ${L.name}`, this.level > 0 ? 'good' : '');
      if (this.level === 2) {
        app.audio.boom();
        app.input.rumble(0.7, 160);
      }
    } else if (before === 2 && this.level < 1) this.s.ui.toast('Cooled off');
  }
  win() {
    return (1 + this.level * 0.12) * lerp(0.055, 0.12, clamp((this.r.shotConsistency - 40) / 60)) * [1.5, 1, 0.72][this.s.app.opt.level];
  }
  dist() {
    return Math.hypot(this.dir * C.RX - this.x, this.z);
  }
  go(q) {
    const three = this.dist() > C.R3 - 0.15 || Math.abs(this.z) > C.C3 - 0.1,
      b = 0.3 + ((three ? this.r.threePointer : this.dist() < 4.8 && this.ft ? this.r.freeThrow : this.r.midrange) - 70) * 0.008,
      ok = Math.random() < (q >= 1 ? 0.985 : clamp(b + (q - 0.5) * 0.55, 0.03, 0.9)),
      a = Math.random() * 6.28,
      k = ok ? 0 : 0.23 + (1 - q) * 0.12,
      hx = this.x + Math.sin(this.ang) * 0.3,
      hz = this.z + Math.cos(this.ang) * 0.3;
    const mesh = this.spare.find(b => !b.visible) || this.spare[this.shots % 4];
    this.flights = this.flights.filter(f => f.mesh !== mesh);
    mesh.visible = true;
    if (mesh.userData.own) mesh.material.dispose();
    mesh.material = this.ball.material;
    mesh.userData = { base: this.ball.userData.base };
    mesh.rotation.copy(this.ball.rotation);
    this.last = {
      mesh,
      t: 0,
      T: 0.55 + this.dist() * 0.075,
      x0: hx,
      y0: 2.35 + this.y,
      z0: hz,
      x1: this.dir * C.RX + Math.cos(a) * k,
      z1: Math.sin(a) * k,
      ok,
      three,
    };
    this.flights.push(this.last);
    this.ball.visible = false;
    this.shots++;
  }
  // Shots in flight, then dropping through or off the rim, then rolling away.
  flight(f, dt) {
    const b = f.mesh.position;
    f.t += dt;
    if (!f.dn) {
      const u = Math.min(1, f.t / f.T);
      const vy = (C.RY + (f.ok ? 0 : 0.1) - f.y0 + (C.G * f.T * f.T) / 2) / f.T;
      const t = u * f.T;
      b.set(lerp(f.x0, f.x1, u), f.y0 + vy * t - (C.G * t * t) / 2, lerp(f.z0, f.z1, u));
      f.mesh.rotation.x -= dt * 9;
      if (u < 1) return;
      f.dn = 1;
      f.v = f.ok ? [0, -3, 0] : [(Math.random() - 0.7) * 3 * this.dir, 2.6, (Math.random() - 0.5) * 4];
      if (f.ok) {
        this.made++;
        this.hoop.swish();
        this.s.au.swish();
      } else {
        this.hoop.rattle(0.7);
        this.s.au.rim();
      }
      this.streak(f.ok);
      this.s.landed?.(f.ok, f.three, f);
      return;
    }
    f.v[1] -= C.G * dt;
    b.x += f.v[0] * dt;
    b.y += f.v[1] * dt;
    b.z += f.v[2] * dt;
    if (b.y < 0.121) {
      b.y = 0.121;
      if (Math.abs(f.v[1]) > 1) this.s.au.bounce(0.5);
      f.v[1] *= -0.6;
      f.v[0] *= 0.8;
      f.v[2] *= 0.8;
    }
    if (f.t > f.T + 1.7) f.mesh.visible = false;
  }
  update(dt) {
    const dx = (this.tx ?? this.x) - this.x,
      dz = (this.tz ?? this.z) - this.z,
      d = Math.hypot(dx, dz);
    this.moving = d > 0.1;
    let vx = 0,
      vz = 0;
    if (this.moving && this.st === 'ready') {
      const v = Math.min(5.5, d * 5);
      vx = (dx / d) * v;
      vz = (dz / d) * v;
      this.x += vx * dt;
      this.z += vz * dt;
    }
    const face = this.moving && this.st === 'ready' && d > 0.8 ? Math.atan2(vx, vz) : Math.atan2(this.dir * C.RX - this.x, -this.z);
    this.ang += wrap(face - this.ang) * Math.min(1, dt * 12);
    if (this.st === 'charge') {
      this.c += dt / 0.78;
      if (!this.jp && this.c > 0.5) {
        this.jp = 1;
        this.vy = this.ft ? 0 : 2.5;
      }
      if (this.rel == null && this.c > 1.12) this.rel = 1.12;
      if (this.rel != null && this.c > 0.55) {
        const e = Math.abs(this.rel - 0.78),
          w = this.win(),
          q = e < w ? 1 : clamp(1 - (e - w) / 0.36, 0, 0.95);
        this.go(q);
        this.st = 'after';
        this.ra = 0;
        this.q = q;
        this.s.shot?.(q, this.rel < 0.78);
      }
    }
    if (this.st === 'after') {
      this.ra += dt;
      if (!this.feed && !this.ball.visible && this.ra > 0.3)
        this.give(this.source?.() || V.set(this.dir * C.RX * 0.94, 1.3, this.z > 0 ? 1.4 : -1.4));
      if (this.ra > 0.75) {
        this.st = this.hold ? 'wait' : 'ready';
      }
    }
    if (this.vy || this.y > 0) {
      this.vy -= C.G * dt;
      this.y = Math.max(0, this.y + this.vy * dt);
      if (!this.y) this.vy = 0;
    }
    const a = this.a,
      R = this.h.root;
    R.position.set(this.x, this.y, this.z);
    R.rotation.y = this.ang;
    a.y = this.y;
    const c = Math.cos(this.ang),
      s = Math.sin(this.ang);
    a.dribble = null;
    if (this.st === 'charge') {
      a.action = this.ft ? 'freethrow' : 'shoot';
      a.at = 0;
      a.opt = { c: Math.min(1, this.c), air: this.y > 0.05 };
    } else if (this.st === 'after') {
      a.action = 'shoot';
      a.at = 0;
      a.opt = { c: 1, r: this.ra, air: this.y > 0.05 };
    } else if (this.st === 'ready' && !this.over) {
      if (this.moving) {
        this.df = (this.df || 0) + dt * 1.8;
        a.dribble = { f: this.df, side: 1 };
        a.stop();
      } else a.play('triple', {}, true);
    } else if (this.over) a.play(this.over, {}, true);
    else a.stop();
    a.update(dt, vx * c - vz * s, vx * s + vz * c, 0);
    this.flights.forEach(f => this.flight(f, dt));
    this.flights = this.flights.filter(f => f.mesh.visible);
    const b = this.ball.position;
    if (!this.noBall && (this.ball.visible || this.feed)) {
      R.updateMatrixWorld(true);
      a.ballWorld(b);
      b.y = Math.max(0.121, b.y);
      if (this.feed) {
        const g = this.feed;
        g.t += dt / 0.42;
        this.ball.visible = g.t > 0;
        const u = clamp(g.t);
        b.lerpVectors(g.from, W.copy(b), u);
        b.y += Math.sin(u * Math.PI) * 0.35;
        if (g.t >= 1) this.feed = null;
      }
    }
    // The newest shot carries the effect until it lands, then the ball in hand does.
    const hot = this.last && !this.last.dn ? this.last.mesh : this.ball;
    for (const f of this.flights) if (f.mesh !== hot) this.fx.paint(f.mesh, 0);
    if (hot !== this.ball) this.fx.paint(this.ball, this.level);
    this.fx.update(dt, hot, this.level, hot.visible && !this.noBall);
    if (this.st === 'charge') this.s.app.meter(V.set(this.x, this.y + 1.5, this.z), this.c, 0.78, this.win());
    else this.s.app.meter(null);
  }
  // behind the shooter, on the line to the rim, kept inside the building
  view(lim = 9.7) {
    const dx = this.x - this.dir * C.RX,
      dz = this.z,
      L = Math.hypot(dx, dz) || 1,
      ux = dx / L,
      uz = dz / L,
      s = this.z > 3 ? -1 : 1;
    return {
      p: [this.x + ux * 4 - uz * s * -1.1, 2.45, clamp(this.z + uz * 4 + ux * s * -1.1, -lim, lim)],
      l: [lerp(this.x, this.dir * C.RX, 0.5), 1.75, this.z * 0.5],
      f: 50,
    };
  }
  dispose() {
    this.fx.paint(this.ball, 0);
    this.fx.dispose();
    this.ball.visible = true;
    this.spare.forEach(b => b.removeFromParent());
    this.h.dispose();
    this.s.app.meter(null);
  }
}
export const userLook = (app, i = 0, t = app.sel.mine) => {
  const p = app.rosters[t][i],
    L = look(t, i, p.pos),
    K = t === app.sel.mine && !app.preview ? app.match.kits[0] : kit(t, false);
  return {
    ...L,
    headband: L.headband ? K.alt : null,
    uniform: { ...K, team: abbr(t) },
    name: p.name.split(' ').pop(),
    number: p.number,
    shoeAccent: K.alt,
  };
};

// ================= COURT ===========================================================
export class PlayerLive extends Shift {
  setup() {
    this.title = this.app.day.two === 'versus' ? 'Head to head' : this.app.day.two ? 'Same team' : 'Play';
    this.sim.user.on = true;
    this.ring = true;
    this.s0 = this.sim.box(0);
    this.quality = [];
    this.perfect = 0;
    this.sim.seat();
    if (!this.app.opt.tips && !this.app.day.two && !this.app.day.event) this.tips = new Tips(this);
  }
  controls() {
    const S = this.S,
      o = S.poss === 0,
      ft = S.phase === 'ft' && S.pl[S.ft.p].t === 0;
    return {
      stick: true,
      slots: ft
        ? { shoot: 'Shoot' }
        : S.phase === 'tip'
          ? { shoot: 'Jump' }
          : o
            ? { shoot: 'Shoot', pass: 'Pass', steal: 'Fake', skill: 'Skill', timeout: 'Tactics' }
            : { shoot: 'Block', pass: 'Switch', steal: 'Steal', skill: 'Contest', timeout: 'Tactics' },
      choices: this.app.opt.chips
        ? S.pl.slice(0, 5).map((p, i) => ({ icon: '#' + this.sim.info(p).number, label: this.sim.info(p).name.split(' ').pop(), on: S.active === i }))
        : [],
    };
  }
  down(s, n = 0) {
    if (s === 'timeout') return n ? null : this.app.tactics();
    if (!n) this.tips?.did(s);
    this.sim.cmd(s, undefined, n);
  }
  up(s, n = 0) {
    if (s === 'shoot') this.sim.cmd('release', undefined, n);
  }
  choice(i) {
    this.sim.cmd('sel', i);
  }
  update(dt) {
    const I = this.app.input,
      c = this.app.stage.camera;
    V.set(0, 0, -1).applyQuaternion(c.quaternion);
    const a = Math.abs(V.y) > 0.97 ? Math.PI : Math.atan2(V.x, V.z);
    const steer = (inp, src) => {
      const x = src.move.x,
        y = -src.move.y;
      inp.x = Math.sin(a) * y - Math.cos(a) * x;
      inp.z = Math.cos(a) * y + Math.sin(a) * x;
      inp.sprint = src.sprint;
    };
    steer(this.sim.inp, I);
    if (this.sim.p2) steer(this.sim.inp2, I.p2);
    this.tips?.update(dt);
    const S = this.S,
      hs = this.sim.humans;
    hs.forEach(u => {
      const p = S.pl[S[u.k]],
        n = u.n;
      if (!this.app.opt.meter || this.m.rep) return this.app.meter(null, 0, 0.78, 0.08, n);
      if (p?.shot && p.shot.kind === 'jump' && p.shot.q == null && p.o.c != null)
        this.app.meter(V.set(p.x, p.y + 1.5, p.z), p.o.c, 0.78, this.sim.window(p), n);
      else if (S.phase === 'ft' && S.ft.held && S.pl[S.ft.p].t === u.t && (n === 0 || u.t))
        this.app.meter(V.set(S.pl[S.ft.p].x, 1.5, 0), S.ft.c, 0.78, this.sim.window(S.pl[S.ft.p]) * 1.15, n);
      else if (S.phase === 'tip' && S.ph > 0.6 && S.ph < 1.6) this.app.meter(V.set(0, 2.5, n ? 0.5 : 0), S.ph / 1.82, 0.78, 0.09, n);
      else this.app.meter(null, 0, 0.78, 0.08, n);
    });
  }
  event(e) {
    if (e.k === 'timing') {
      const n = e.u || 0,
        two = !!this.sim.p2,
        t = e.q >= 1 ? 'Perfect release' : e.early ? 'Early' : 'Late';
      if (!n) {
        this.quality.push(e.q);
        if (e.q >= 1 && ++this.perfect === 5) this.app.trophy('perfect5');
      }
      if (this.app.opt.meter) this.ui.toast(two ? `Player ${n + 1}: ${t.toLowerCase()}` : t, e.q >= 1 ? 'good' : '');
      if (e.q >= 1) this.app.input.rumble(0.5, 90, n);
    }
    if (e.k === 'score' && e.team === 0 && e.kind === 'dunk') {
      this.app.day.dunks = (this.app.day.dunks || 0) + 1;
      if (this.app.day.dunks === 3) this.app.trophy('poster');
    }
    if ((e.k === 'steal' || e.k === 'block') && this.S.pl[e.p].t === 0) {
      this.app.day.stops = (this.app.day.stops || 0) + 1;
      if (this.app.day.stops === 5) this.app.trophy('stopper');
    }
  }
  camera(dt) {
    this.m.camera(this.app.stage.camera, dt, this.sim);
  }
  end() {
    this.sim.user.on = false;
    this.sim.inp.x = this.sim.inp.z = 0;
    if (this.sim.p2) this.sim.inp2.x = this.sim.inp2.z = 0;
    this.tips?.end();
    this.app.meter(null);
    this.app.meter(null, 0, 0.78, 0.08, 1);
  }
  result() {
    const b = this.sim.box(0),
      S = this.S,
      sum = k => b.reduce((a, x) => a + x[k], 0) - this.s0.reduce((a, x) => a + x[k], 0),
      d = S.score[0] - S.score[1],
      fg = sum('fga') ? sum('fgm') / sum('fga') : 0,
      q = this.quality.length ? this.quality.reduce((a, x) => a + x, 0) / this.quality.length : 0.5;
    return {
      grade: clamp(Math.round(52 + d * 1.6 + fg * 30 + q * 14 + sum('stl') * 2 + sum('blk') * 2 - sum('to') * 1.5), 5, 100),
      lines: [
        ['Points', sum('pts')],
        ['Field goals', `${sum('fgm')}/${sum('fga')}`],
        ['Assists', sum('ast')],
        ['Rebounds', sum('reb')],
        ['Release quality', Math.round(q * 100) + '%'],
      ],
    };
  }
}
// First-game coaching: one instruction at a time, cleared by doing it.
class Tips {
  constructor(s) {
    this.s = s;
    this.i = 0;
    this.t = 0;
    this.show();
  }
  get list() {
    const I = this.s.app.input,
      k = x => (I.dev === 'touch' ? { shoot: 'the Shoot button', pass: 'Pass', steal: 'Steal' }[x] : I.hint(x)),
      mv =
        I.dev === 'touch'
          ? 'your left thumb'
          : I.dev === 'pad'
            ? 'the left stick'
            : [I.keys.up, I.keys.left, I.keys.down, I.keys.right].map(q => keyName(q[0])).join(' ');
    return [
      ['move', `Move with ${mv}`],
      ['pass', `Tap ${k('pass')} to pass. On defence it switches player`],
      ['shoot', `Hold ${k('shoot')}, let go when the bar is in the green`],
      ['steal', `On defence, get close and tap ${k('steal')} to steal`],
    ];
  }
  show() {
    this.node?.remove();
    const L = this.list[this.i];
    if (!L) {
      this.s.app.set('tips', true);
      this.s.ui.toast('You’re set. Tactics and help are in the pause menu.', 'good');
      this.node = null;
      return;
    }
    this.node = h('div.tip', {}, h('small', {}, `Basics, ${this.i + 1} of ${this.list.length}`), h('b', {}, L[1]));
    this.s.ui.root.insertBefore(this.node, this.s.ui.touch);
  }
  did(k) {
    if (this.node && this.list[this.i]?.[0] === k) {
      this.i++;
      this.s.au.click();
      this.show();
    }
  }
  update(dt) {
    if (this.list[this.i]?.[0] === 'move') {
      this.t += Math.hypot(this.s.app.input.move.x, this.s.app.input.move.y) * dt;
      if (this.t > 1) this.did('move');
    }
  }
  end() {
    this.node?.remove();
    this.node = null;
  }
}
class PlayerPre extends Shift {
  // shootaround on the main floor, then starting line-ups
  setup() {
    this.title = 'Warm-up';
    this.goal = 'Get hot before tip-off: hold, then release in the green.';
    const m = this.m;
    this.app.poseWarmup(true);
    m.ballLock = true;
    this.d = new Drill(this, m.group, m.arena.hoops[1], 1, { look: userLook(this.app), r: this.app.rosters[this.app.sel.mine][0].r, ball: m.ball });
    this.sp = [
      [5.6, 0],
      [7.4, 4.6],
      [7.4, -4.6],
      [11.8, 7.1],
      [11.8, -7.1],
      [8.8, 0],
      [9.6, 3],
      [9.6, -3],
    ];
    this.i = 0;
    this.d.spot(...this.sp[0]);
  }
  get dur() {
    return Math.min(60, this.app.opt.shift);
  }
  controls() {
    return { slots: { shoot: 'Shoot' } };
  }
  down(s) {
    if (s === 'shoot') this.d.press();
  }
  up(s) {
    if (s === 'shoot') this.d.release();
  }
  shot(q, e) {
    this.ui.toast(q >= 1 ? 'Perfect release' : e ? 'Early' : 'Late', q >= 1 ? 'good' : '');
    this.i = (this.i + 1) % this.sp.length;
    setTimeout(() => this.d?.spot(...this.sp[this.i]), 600);
  }
  landed(ok) {
    ok ? this.good++ : this.bad++;
    this.best = Math.max(this.best, this.d.run);
  }
  update(dt) {
    this.d.update(dt);
  }
  camera(dt) {
    const d = this.d;
    this.m.camera(this.app.stage.camera, dt, this.sim, { mode: 'Custom', pose: (v => [v.p, v.l, v.f, 3])(d.view(9.2)) });
  }
  end() {
    this.d.dispose();
    this.d = null;
    this.m.ballLock = false;
    this.app.day.hot = clamp(this.good / 12);
  }
  result() {
    return {
      grade: clamp(Math.round(45 + (60 * this.good) / Math.max(8, this.good + this.bad)), 0, 100),
      lines: [
        ['Made', `${this.good}/${this.good + this.bad}`],
        ['Best streak', this.best],
        ['Tip-off boost', this.good > 7 ? 'Hot start' : this.good > 3 ? 'Loose' : 'Cold'],
      ],
    };
  }
}
class CoachLive extends Shift {
  setup() {
    this.title = 'Coach';
    this.goal = 'Read the floor. Set the scheme, manage legs, spend timeouts well.';
    this.sim.user.on = false;
    this.sim.coach = true;
    this.d0 = this.S.score[0] - this.S.score[1];
    this.moves = 0;
    this.cd = 0;
    this.c = this.m.staff[0];
    this.c.locked = true;
    this.ex = teams[this.app.sel.mine][3] - teams[this.app.sel.opp][3];
  }
  controls() {
    const o = this.sim.o,
      N = {
        man: 'Man',
        '2-3': '2-3 zone',
        '3-2': '3-2 zone',
        '1-3-1': '1-3-1',
        normal: 'Normal',
        tight: 'Tight',
        gap: 'Gap',
        spread: 'Spread',
        cut: 'Cutting',
      };
    return {
      slots: { shoot: 'Encourage', pass: 'Board', timeout: 'Timeout' },
      choices: [
        { icon: '🛡️', label: N[o.defense], sub: 'Defence' },
        { icon: '🔥', label: N[o.pressure], sub: 'Pressure' },
        { icon: '📐', label: o.play === 'normal' ? 'Balanced' : N[o.play], sub: 'Offence' },
        { icon: '⏱️', label: { 0.8: 'Slow', 1: 'Normal', 1.2: 'Push' }[o.tempo], sub: 'Tempo' },
        { icon: '🔁', label: 'Subs', sub: Math.round(100 * Math.min(...this.S.lineup[0].map(r => this.sim.bench[0][r].energy))) + '% low' },
      ],
    };
  }
  choice(i) {
    const o = this.sim.o,
      cyc = (k, L) => {
        o[k] = L[(L.indexOf(o[k]) + 1) % L.length];
        this.moves++;
        this.au.click();
        this.c.play('point', { hold: 0.6 });
      };
    [
      () => cyc('defense', ['man', '2-3', '3-2', '1-3-1']),
      () => cyc('pressure', ['normal', 'tight', 'gap']),
      () => cyc('play', ['normal', 'spread', 'cut']),
      () => cyc('tempo', [0.8, 1, 1.2]),
      () => this.app.tactics('subs'),
    ][i]?.();
  }
  down(s) {
    if (s === 'timeout') {
      if (this.sim.timeout(0)) {
        this.ui.big('TIMEOUT', nick(this.app.sel.mine));
        this.au.whistle(2);
        this.app.tactics('huddle');
      } else this.ui.toast('Timeout only at a stoppage or with the ball', '');
    }
    if (s === 'pass') this.app.tactics();
    if (s === 'shoot') {
      if (this.cd > 0) return;
      this.cd = 9;
      this.c.play(pickOne(['clap', 'yell', 'fistpump']));
      this.S.lineup[0].forEach(r => {
        const b = this.sim.bench[0][r];
        b.energy = Math.min(1, b.energy + 0.05);
      });
      this.sim.shift(0, 0.05);
      this.m.benchHype = [2, 0];
      this.ui.toast('Bench is up: +5% energy', 'good');
    }
  }
  update(dt) {
    this.cd -= dt;
    const c = this.c;
    c.tw = (c.tw || 0) - dt;
    const mv = this.app.input.move.x;
    if (Math.abs(mv) > 0.2) {
      c.root.position.x = clamp(c.root.position.x + mv * dt * 2, -11.5, -3.9);
      c.yaw = mv > 0 ? Math.PI / 2 : -Math.PI / 2;
      c.a.stop();
    } else c.face(this.m.ball.position.x, this.m.ball.position.z);
  }
  camera(dt) {
    const b = this.m.ball.position,
      c = this.c.root.position,
      S = this.S;
    const hud = S.phase === 'timeout';
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      look: 1,
      pose: hud ? [[-4.2, 2.7, -4.6], [-7.4, 1.2, -7.9], 46, 3] : [[c.x - 1.5, 2.75, -11.1], [lerp(c.x, b.x, 0.72), 1.05, lerp(-6, b.z, 0.8)], 54, 3],
    });
  }
  end() {
    this.c.locked = false;
    this.sim.coach = false;
  }
  result() {
    const d = this.S.score[0] - this.S.score[1] - this.d0,
      low = Math.min(...this.S.lineup[0].map(r => this.sim.bench[0][r].energy));
    return {
      grade: clamp(Math.round(66 + (d - this.ex * 0.25) * 2.4 + low * 16 + Math.min(8, this.moves)), 5, 100),
      lines: [
        ['Margin on your watch', (d > 0 ? '+' : '') + d],
        ['Adjustments', this.moves],
        ['Lowest legs', Math.round(low * 100) + '%'],
        ['Timeouts left', this.S.to[0]],
      ],
    };
  }
}
// Card decisions in a 3D setting: coach's plan, halftime adjustments, GM desk, interviews.
class Cards extends Shift {
  constructor(app, key, o) {
    super(app, key);
    Object.assign(this, o);
    this.i = -1;
  }
  get dur() {
    return 0;
  }
  setup() {
    this.make?.();
    this.next();
  }
  next() {
    this.i++;
    this.node?.remove();
    if (this.i >= this.deck.length) {
      this.fin = true;
      return;
    }
    const c = this.deck[this.i];
    this.star?.play(c.anim || 'talk');
    this.node = h(
      'div.ask',
      {},
      h('small', {}, `${c.who || this.who} · ${this.i + 1} of ${this.deck.length}`),
      h('p', {}, c.q),
      this.budget != null ? h('em', {}, `Budget left $${this.budget}k`) : null,
    );
    this.ui.hud.append(this.node);
    this.t0 = this.t;
  }
  controls() {
    const c = this.deck[this.i];
    return c ? { choices: c.a.map(a => ({ label: a.t, sub: a.sub, off: this.budget != null && a.cost > this.budget })) } : {};
  }
  choice(i) {
    const a = this.deck[this.i]?.a[i];
    if (!a || this.lock || this.t - this.t0 < 0.25 || (this.budget != null && a.cost > this.budget)) return;
    if (a.cost) this.budget -= a.cost;
    a.fx?.();
    this.pts += a.v;
    this.star?.play(a.act || 'talk');
    const cl = a.v >= 8 ? 'good' : a.v < 4 ? 'bad' : '';
    this.ui.toast(a.r || (a.v >= 8 ? 'Sharp call' : a.v >= 5 ? 'Solid' : 'That may cost you'), cl);
    a.v >= 5 ? (this.good++, this.au.ok()) : (this.bad++, this.au.bad());
    this.lock = 1;
    setTimeout(() => {
      this.lock = 0;
      if (!this.dead) this.next();
    }, 900);
  }
  camera(dt) {
    if (this.v) this.venueCam(dt);
    else this.m.camera(this.app.stage.camera, dt, this.sim, { mode: 'Custom', pose: this.pose(this.t) });
  }
  end() {
    this.dead = 1;
    this.node?.remove();
    this.done?.();
  }
  result() {
    return {
      grade: clamp(Math.round((this.pts / Math.max(1, this.deck.length)) * 10), 0, 100),
      lines: [
        ['Strong calls', `${this.good}/${this.deck.length}`],
        ...(this.budget != null ? [['Budget left', `$${this.budget}k`]] : []),
        ...this.lines,
      ],
    };
  }
}
function coachPlan(app, key, half) {
  const S = app.sim.S,
    o = app.sim.o,
    opp = rosters[app.sel.opp].slice(0, 5),
    best = [...opp].sort((a, b) => b.r.threePointer - a.r.threePointer)[0],
    big = [...opp].sort((a, b) => b.r.closeShot + b.r.drivingDunk - a.r.closeShot - a.r.drivingDunk)[0],
    shooters = opp.filter(p => p.r.threePointer > 82).length,
    d = S.score[0] - S.score[1],
    set = (k, v) => () => (o[k] = v),
    en = k => () => app.sim.bench[0].forEach(b => (b.energy = Math.min(1, b.energy + k)));
  const deck = [
    {
      q: half
        ? `We’re ${d === 0 ? 'level' : d > 0 ? `up ${d}` : `down ${-d}`}. How do we defend after the break?`
        : `They have ${shooters} real shooters, led by ${best.name}. How do we guard?`,
      a: [
        {
          t: 'Man-to-man, tight',
          sub: 'Runs shooters off the line',
          v: shooters > 2 ? 10 : 6,
          fx: () => {
            o.defense = 'man';
            o.pressure = 'tight';
          },
        },
        {
          t: '2-3 zone',
          sub: 'Protects the paint',
          v: shooters > 2 ? 4 : 9,
          fx: () => {
            o.defense = '2-3';
            o.pressure = 'normal';
          },
        },
        {
          t: '1-3-1 trap',
          sub: 'Risky, forces turnovers',
          v: 6,
          fx: () => {
            o.defense = '1-3-1';
            o.pressure = 'tight';
          },
        },
      ],
    },
    {
      q: half ? 'Our offence needs a shape for the second half.' : `${big.name} owns their paint. Where do we attack?`,
      a: [
        { t: 'Spread the floor', sub: 'Five out, more threes', v: 8, fx: set('play', 'spread') },
        { t: 'Baseline cuts', sub: 'Layups off movement', v: 8, fx: set('play', 'cut') },
        { t: 'Stay balanced', sub: 'Take what they give', v: 6, fx: set('play', 'normal') },
      ],
    },
    {
      q: half ? 'Legs are heavy in here. Pace?' : 'What pace do we play at?',
      a: [
        { t: 'Push it', sub: 'Fast, tiring', v: d < -6 ? 9 : 6, fx: set('tempo', 1.2) },
        { t: 'Normal', sub: 'Even tempo', v: 7, fx: set('tempo', 1) },
        { t: 'Slow it down', sub: 'Saves legs, long possessions', v: d > 6 ? 9 : 5, fx: set('tempo', 0.8) },
      ],
    },
    {
      q: half ? 'Last word before we go back out.' : 'The room is quiet. What do they hear from you?',
      a: [
        { t: '“Trust each other.”', sub: 'Calm, +energy', v: 9, fx: en(0.12), act: 'talk' },
        { t: '“Punch first!”', sub: 'Momentum to start', v: 8, fx: () => app.sim.shift(0, 0.25), act: 'fistpump' },
        {
          t: 'Let the captains talk',
          sub: 'A bit of both',
          v: 7,
          fx: () => {
            en(0.05)();
            app.sim.shift(0, 0.1);
          },
          act: 'fold',
        },
      ],
    },
  ];
  return new Cards(app, key, {
    title: half ? 'Halftime adjustments' : 'Game plan',
    goal: 'Pick the plan. It carries straight into the game.',
    who: half ? 'Assistant coach' : 'Scouting report',
    deck,
    make() {
      this.app.poseHuddle();
      this.star = this.m.staff[0];
      this.star.locked = true;
      this.star.at(-7.4, -6.7, Math.PI);
      this.star.play('board');
    },
    pose: t => [[-7.4 + Math.sin(t * 0.15) * 2.6, 2.15, -4.5 - Math.cos(t * 0.15) * 0.4], [-7.4, 1.25, -7.4], 46, 2],
    done() {
      this.star.locked = false;
      this.app.poseClear();
    },
  });
}
function interview(app, key, coach) {
  const S = app.sim.S,
    w = S.score[0] > S.score[1],
    pre = key === 'pre',
    half = key === 'half',
    b = app.sim.box(0),
    top = [...b].sort((x, y) => y.pts - x.pts)[0],
    opp = city(app.sel.opp),
    sc = `${S.score[0]}–${S.score[1]}`;
  const Q = (q, ...a) => ({
    q,
    who: pickOne(['City Courier', 'Hoop City Radio', 'The Baseline', 'Channel 8 Sports', 'Fast Break Weekly']),
    a: shuffle(a.map(([t, v, r, act]) => ({ t, v, r, act }))),
  });
  const deck = half
    ? [
        Q(
          `${sc} at the half. What’s the story so far?`,
          [w ? '“We’re sharing it.”' : '“We’re one run away.”', 9, 'Calm and clear'],
          ['“Ask me after.”', 4, 'A little short'],
          ['“They can’t guard us.”', 5, 'That will be on their wall'],
        ),
        Q(
          `${top.p.name.split(' ')[0]} has ${top.pts}. Do you keep feeding that?`,
          ['“If the look is there.”', 9, 'Good answer'],
          ['“Every single time.”', 6, 'Bold'],
          ['“No comment.”', 3, 'Awkward silence'],
        ),
      ]
    : [
        Q(
          w ? `${sc}. What won it tonight?` : `${sc}. Where did it get away?`,
          [w ? '“Defence travelled.”' : '“That’s on me first.”', 10, 'The room nods'],
          [w ? '“We’re just better.”' : '“Ask the referees.”', 2, 'Headline material, not the good kind', 'fold'],
          ['“Credit to both sides.”', 7, 'Gracious'],
        ),
        Q(
          top.p.name + ` finished with ${top.pts}. Thoughts?`,
          ['“Earned every one.”', 9, 'A lift for the locker room'],
          ['“Everybody ate tonight.”', 8, 'Team first'],
          ['“Could have had more.”', 5, 'Half a joke'],
        ),
        Q(
          `What do you say to the fans in ${city(app.sel.mine)}?`,
          ['“You were the sixth man.”', 10, 'They’ll replay that one', 'point'],
          ['“Come back louder.”', 8, 'Fair enough'],
          ['“Thanks, I guess.”', 3, 'Oof'],
        ),
        Q(
          `Next time you see ${opp}?`,
          ['“Same respect, same work.”', 9, 'Classy'],
          ['“They know what’s coming.”', 6, 'Spicy'],
          ['“Who?”', 3, 'That’ll travel'],
        ),
      ];
  return new Cards(app, key, {
    title: half ? 'Halftime hit' : 'Press conference',
    goal: 'Answer like a pro. Tone matters.',
    who: 'Press',
    deck,
    make() {
      const K = this.m.kits[0],
        L = userLook(this.app, top.i);
      this.star = coach ? new Actor(coachSpec(0, 0x1d2533)) : new Actor({ ...L });
      this.venue(new Press(this.app.sel.mine, K.court, this.star));
    },
  });
}
class RefLive extends Shift {
  setup() {
    this.title = 'Officiate';
    this.goal = 'Stay near the play. Call the violation you see, fast.';
    this.sim.ref = true;
    this.r = this.m.refs[0];
    this.m.userRef = 0;
    this.r.at(0, 5.5, Math.PI);
    this.r.play('refIdle');
    this.rx = [];
  }
  controls() {
    return { stick: true, slots: { shoot: 'Foul', pass: 'Travel', skill: '3 seconds' } };
  }
  down(s) {
    const type = { shoot: 'foul', pass: 'travel', skill: '3sec' }[s];
    if (!type || this.cd > 0) return;
    const r = this.sim.refCall(type);
    if (!r) return;
    this.cd = 1.6;
    this.au.whistle();
    this.r.play({ foul: 'foulcall', travel: 'travelcall', '3sec': 'whistle' }[type]);
    this.sig = 1.7;
    if (r.ok) {
      this.rx.push(r.react);
      this.hit(`Good call: ${{ foul: 'foul', travel: 'travelling', '3sec': 'three in the key' }[type]} · ${r.react.toFixed(1)}s`, 14 - r.react * 3);
    } else
      this.miss(r.was ? `Wrong call, that was ${{ foul: 'a foul', travel: 'a travel', '3sec': 'three seconds' }[r.was]}` : 'Inadvertent whistle');
  }
  event(e) {
    if (e.k === 'missedcall')
      this.miss(`Missed: ${{ foul: 'foul', travel: 'travel', '3sec': 'three seconds' }[e.type]} on #${this.sim.info(this.S.pl[e.by]).number}`);
    if (e.k === 'infraction') this.hintT = 0;
  }
  update(dt) {
    this.cd = (this.cd || 0) - dt;
    const I = this.app.input,
      c = this.app.stage.camera,
      r = this.r,
      p = r.root.position;
    V.set(0, 0, -1).applyQuaternion(c.quaternion);
    const a = Math.atan2(V.x, V.z),
      mx = I.move.x,
      my = -I.move.y;
    let vx = Math.sin(a) * my - Math.cos(a) * mx,
      vz = Math.cos(a) * my + Math.sin(a) * mx;
    const m = Math.hypot(vx, vz),
      sp = I.sprint ? 6.4 : 4.2;
    if ((this.sig = (this.sig || 0) - dt) > 0) {
      vx *= 0.3;
      vz *= 0.3;
    } else if (r.a.action !== 'refIdle') r.play('refIdle');
    if (m > 0.12) {
      r.go([[clamp(p.x + vx * 1.2, -14.8, 14.8), clamp(p.z + vz * 1.2, -8.2, 8.2)]], m * sp);
      if (r.a.action === 'refIdle') r.a.stop();
    } else {
      r.path = [];
      r.face(this.m.ball.position.x, this.m.ball.position.z);
    }
    for (const q of this.S.pl) {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < 0.8) {
        p.x += ((p.x - q.x) / d) * (0.8 - d);
        p.z += ((p.z - q.z) / d) * (0.8 - d);
      }
    }
  }
  camera(dt) {
    const p = this.r.root.position,
      b = this.m.ball.position,
      a = (this._a = (this._a ?? 0) + wrap(Math.atan2(b.x - p.x, b.z - p.z) - (this._a ?? 0)) * Math.min(1, dt * 2.2));
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      look: 1,
      pose: [[p.x - Math.sin(a) * 3.7, 2.75, p.z - Math.cos(a) * 3.7], [p.x + Math.sin(a) * 4, 1.25, p.z + Math.cos(a) * 4], 56, 7],
    });
  }
  end() {
    this.sim.ref = false;
    this.m.userRef = null;
    this.r.a.stop();
    this.app.day.calls = (this.app.day.calls || []).concat([[this.good, this.bad]]);
  }
  result() {
    const r = this.rx;
    return {
      grade: this.grade(),
      lines: [
        ['Correct calls', this.good],
        ['Missed or wrong', this.bad],
        ['Average reaction', r.length ? (r.reduce((a, x) => a + x, 0) / r.length).toFixed(1) + 's' : '–'],
      ],
    };
  }
}
class Practice extends Shift {
  constructor(app, key, drill = 0) {
    super(app, key);
    this.di = drill;
  }
  get dur() {
    return 0;
  }
  setup() {
    this.title = 'Practice';
    const K = this.m.kits[0];
    this.venue(new Gym(this.app.sel.mine, K.court, K.accent || K.alt, this.app.q));
    this.res = [];
    this.begin();
  }
  begin() {
    const v = this.v,
      g = v.group;
    this.clean();
    this.ui.pinSet([]);
    this.open = null;
    this.dt = 0;
    this.n = 0;
    this.ok = 0;
    const L = userLook(this.app),
      r = this.app.rosters[this.app.sel.mine][0].r;
    this.d = new Drill(this, g, v.hoop, 1, { look: L, r, ball: v.ball });
    const D = ['Shooting rack', 'Passing', 'One-on-one defence', 'Free throws'][this.di];
    this.ui.big(
      D.toUpperCase(),
      [
        '25 balls, 5 spots, 60 seconds',
        'Hit the open teammate: 1, 2 or 3',
        'Stay between your player and the rim, contest the shot',
        'Ten at the line',
      ][this.di],
      2200,
    );
    this.lab = D;
    if (this.di === 0) {
      this.sp = [
        [11.9, 7.0],
        [7.5, 5.2],
        [5.4, 0],
        [7.5, -5.2],
        [11.9, -7.0],
      ];
      this.d.spot(...this.sp[0]);
      this.lim = 60;
    }
    if (this.di === 3) {
      this.d.ft = 1;
      this.d.x = C.FT - 0.12;
      this.d.z = 0;
      this.d.spot(this.d.x, 0);
      this.lim = 90;
    }
    if (this.di === 1) {
      this.lim = 45;
      this.d.noBall = 0;
      this.d.x = 4;
      this.d.spot(4, 0);
      this.mates = [
        [9.4, 5.4],
        [11.6, 0.2],
        [9.4, -5.4],
      ].map(([x, z], i) => {
        const a = new Actor(userLook(this.app, i + 1));
        a.at(x, z, Math.atan2(4 - x, -z));
        g.add(a.root);
        v.actors.push(a);
        return a;
      });
      this.openT = 1;
    }
    if (this.di === 2) {
      this.lim = 50;
      this.d.x = 8;
      this.att = new Actor({ ...userLook(this.app, 2), uniform: { ...this.m.kits[1], team: abbr(this.app.sel.opp) } });
      this.att.at(6, 0, 0);
      g.add(this.att.root);
      this.ax = 5.4;
      this.az = 0;
      this.aT = 4;
      this.cover = 0;
      this.ct = 0;
      this.d.noBall = 1;
    }
  }
  clean() {
    this.d?.dispose();
    this.d = null;
    if (this.mates) {
      this.mates.forEach(a => this.v.drop(a));
      this.mates = null;
    }
    this.att?.dispose();
    this.att = null;
    this.fly = this.shotT = null;
  }
  // Jump to the next drill without a score for this one.
  skip() {
    if (this.di >= 3) this.fin = true;
    else {
      this.di++;
      this.begin();
    }
  }
  controls() {
    return this.di === 1
      ? { choices: ['Left', 'Middle', 'Right'].map((l, i) => ({ label: l, icon: '🏀', on: this.open === i })) }
      : this.di === 2
        ? { stick: true, slots: { shoot: 'Contest', sprint: 'Sprint' } }
        : { slots: { shoot: 'Shoot' } };
  }
  down(s) {
    if (this.di === 2) {
      if (s === 'shoot' && !this.jump) {
        this.jump = 0.6;
        this.d.vy = 2.6;
        if (this.aS > 0 && Math.hypot(this.d.x - this.ax, this.d.z - this.az) < 1.9) {
          this.ok++;
          this.n++;
          this.hit('Clean contest');
          this.shootAt(false);
        }
      }
    } else if (s === 'shoot') this.d?.press();
  }
  up(s) {
    if (s === 'shoot' && this.di !== 2) this.d?.release();
  }
  // The attacker's shot: good when open, off the rim when contested.
  shootAt(ok) {
    this.shotT = { t: 0, from: this.v.ball.position.clone(), ok };
    this.reset2();
  }
  shotTick(dt) {
    const f = this.shotT;
    const b = this.v.ball.position;
    f.t += dt;
    const T_ = 0.85;
    const x1 = C.RX - (f.ok ? 0 : 0.28);
    if (f.t < T_) {
      const vy = (C.RY - f.from.y + (C.G * T_ * T_) / 2) / T_;
      b.set(lerp(f.from.x, x1, f.t / T_), f.from.y + vy * f.t - (C.G * f.t * f.t) / 2, lerp(f.from.z, 0, f.t / T_));
      return;
    }
    if (!f.v) {
      f.v = f.ok ? [0, -3, 0] : [-2.6, 2.4, 1.5];
      f.ok ? (this.v.hoop.swish(), this.au.swish()) : (this.v.hoop.rattle(0.7), this.au.rim());
    }
    f.v[1] -= C.G * dt;
    b.set(b.x + f.v[0] * dt, b.y + f.v[1] * dt, b.z + f.v[2] * dt);
    if (b.y < 0.121) {
      b.y = 0.121;
      f.v[1] *= -0.6;
      this.au.bounce(0.4);
    }
    if (f.t > 1.7) this.shotT = null;
  }
  reset2() {
    this.aT = 3 + Math.random() * 2;
    this.aS = 0;
    this.ax = 5 + Math.random();
    this.az = (Math.random() - 0.5) * 6;
  }
  shot(q, e) {
    this.ui.toast(q >= 1 ? 'Perfect release' : e ? 'Early' : 'Late', q >= 1 ? 'good' : '');
    this.n++;
    if (this.di === 0 && this.n % 5 === 0 && this.n < 25) {
      const s = this.sp[this.n / 5];
      setTimeout(() => this.d?.spot(...s), 300);
    }
  }
  landed(ok) {
    if (ok) {
      this.ok++;
      this.good++;
    } else this.bad++;
  }
  choice(i) {
    if (this.di !== 1 || this.fly || i > 2) return;
    const m = this.mates[i].root.position;
    this.fly = { t: 0, i, x: m.x, z: m.z, ok: i === this.open };
    this.d.over = 'pass';
    this.d.a.play('pass', {});
    this.d.noBall = 1;
    this.n++;
    if (i === this.open) {
      this.ok++;
      this.hit('On target');
    } else this.miss('Covered');
    this.open = null;
  }
  update(dt) {
    this.dt += dt;
    const d = this.d,
      b = this.v.ball;
    if (!d) return;
    if (this.di === 1) {
      this.openT -= dt;
      if (this.open == null && this.openT < 0 && !this.fly) {
        this.open = Math.floor(Math.random() * 3);
        this.openT = 1.7 - Math.min(0.7, this.ok * 0.05);
        this.mates.forEach((m, i) => (i === this.open ? m.play('call4ball') : m.play('guard')));
        this.ui.pinSet([{ pos: V.clone().copy(this.mates[this.open].root.position).setY(2.5), label: 'OPEN', cls: 'hot' }]);
      } else if (this.open != null && this.openT < 0) {
        this.open = null;
        this.openT = 0.5;
        this.n++;
        this.miss('Too slow');
        this.ui.pinSet([]);
      }
      if (this.fly) {
        const f = this.fly;
        f.t += dt / 0.42;
        b.position.set(lerp(4.4, f.x, f.t), 1.4 + Math.sin(f.t * 3) * 0.15, lerp(0, f.z, f.t));
        if (f.t >= 1) {
          this.mates[f.i].play('catch');
          this.fly = null;
          d.noBall = 0;
          d.over = null;
          d.give(b.position, 0.35);
          this.openT = 0.5;
          this.ui.pinSet([]);
        }
      }
    }
    if (this.di === 2) {
      const I = this.app.input,
        sp = I.sprint ? 5.8 : 4.2;
      d.x = clamp(d.x + I.move.y * dt * sp, 3, 12);
      d.z = clamp(d.z - I.move.x * dt * sp, -7, 7);
      d.tx = d.x;
      d.tz = d.z;
      this.jump = Math.max(0, (this.jump || 0) - dt) || 0;
      const a = this.att,
        rx = C.RX,
        ux = rx - this.ax,
        uz = -this.az,
        L = Math.hypot(ux, uz),
        ex = d.x - this.ax,
        ez = d.z - this.az,
        along = (ex * ux + ez * uz) / L,
        off = Math.abs(ex * uz - ez * ux) / L,
        good = along > 0.3 && along < 2.4 && off < 0.75;
      this.ct += dt;
      if (good) this.cover += dt;
      if (!this.shotT) this.aT -= dt;
      const tz = Math.sin(this.dt * 1.7) * 4.2 + Math.sin(this.dt * 0.9) * 1.8,
        vz = clamp(tz - this.az, -1, 1) * 3.6,
        vx = good ? 0.15 : 2.4;
      if (this.aS > 0) {
        this.aS -= dt;
        a.a.action = 'shoot';
        a.a.at = 0;
        a.a.opt = { c: clamp(1.15 - this.aS) };
        if (this.aS <= 0) {
          this.n++;
          this.miss('Uncontested');
          this.shootAt(true);
        }
      } else {
        if (!this.shotT) {
          this.az += vz * dt;
          this.ax = Math.min(11, this.ax + vx * dt);
        }
        a.a.stop();
        if (this.aT < 0 || this.ax > 10.6) this.aS = 1.05;
        a.a.dribble = this.shotT ? null : { f: this.dt * 1.7, side: ez > 0 ? -1 : 1 };
        if (this.aS > 0) a.a.dribble = null;
      }
      const yaw = Math.atan2(ux, uz),
        c = Math.cos(yaw),
        s = Math.sin(yaw),
        mv = this.aS > 0 || this.shotT ? 0 : 1;
      a.root.position.set(this.ax, 0, this.az);
      a.root.rotation.y = yaw;
      a.a.update(dt, mv * (vx * c - vz * s), mv * (vx * s + vz * c));
      a.root.updateMatrixWorld(true);
      if (this.shotT) this.shotTick(dt);
      else a.a.ballWorld(b.position);
      d.over = this.jump ? 'contest' : null;
      if (!this.jump) {
        d.a.stance = 'def';
        d.st = 'wait';
      }
      d.ang = Math.atan2(this.ax - d.x, this.az - d.z);
    }
    if (this.di === 2) {
      const a = d.a,
        R = d.h.root;
      if (d.vy || d.y > 0) {
        d.vy -= C.G * dt;
        d.y = Math.max(0, d.y + d.vy * dt);
        if (!d.y) d.vy = 0;
      }
      R.position.set(d.x, d.y, d.z);
      R.rotation.y = d.ang;
      a.y = d.y;
      if (this.jump) a.play('contest', {}, true);
      else a.stop();
      const I = this.app.input,
        c = Math.cos(d.ang),
        s = Math.sin(d.ang),
        vx = I.move.y * 4,
        vz = -I.move.x * 4;
      a.update(dt, vx * c - vz * s, vx * s + vz * c);
    } else d.update(dt);
    if (this.dt > this.lim || (this.di === 0 && this.n >= 25 && !d.fly) || (this.di === 3 && this.n >= 10 && !d.fly)) {
      const pct =
        this.di === 2
          ? clamp((this.cover / this.ct) * 0.7 + (this.ok / Math.max(4, this.n)) * 0.4)
          : this.ok / Math.max(this.di === 0 ? 14 : this.di === 3 ? 10 : 12, this.n);
      this.res.push([this.lab, Math.round(clamp(pct * (this.di === 0 ? 1.6 : 1.12)) * 100)]);
      this.ui.pinSet([]);
      if (this.di >= 3 || this.single) {
        this.fin = true;
        this.clean();
      } else {
        this.di++;
        this.begin();
      }
    }
  }
  status() {
    return `${this.ok}/${this.n}   ${Math.max(0, Math.ceil(this.lim - this.dt))}s`;
  }
  camera(dt) {
    const d = this.d;
    if (d) {
      this.v.cam =
        this.di === 2 ? { p: [15.4, 6, 0], l: [6.8, 0.8, 0], f: 50 } : this.di === 1 ? { p: [-0.8, 2.7, 0.1], l: [9, 1.3, 0], f: 54 } : d.view();
      if (this.di === 2) {
        this.v.cam = { p: [12, 4.7, 0], l: [4.6, 0.5, 0], f: 62 };
      }
    }
    this.venueCam(dt);
  }
  end() {
    this.clean();
  }
  result() {
    const r = this.res;
    return { grade: r.length ? Math.round(r.reduce((a, x) => a + x[1], 0) / r.length) : 0, lines: r.map(([a, b]) => [a, b + '%']) };
  }
}

// ================= CROWD & SHOW ======================================================
class FanLive extends Shift {
  setup() {
    this.title = 'In the stands';
    this.goal = 'Match the moment: chant on defence, cheer the makes.';
    this.noise = 0.3;
    this.seatPick = this.app.day.seat || 'lower';
    this.pals = [];
    const [x, y, z] = (this.pos = { court: [2.2, 0, 9.9], lower: [2.2, 2.2, 15.6], upper: [1.6, 11.7, 27.2] }[this.seatPick]);
    if (this.seatPick !== 'upper')
      for (let i = 0; i < 5; i++) {
        const a = npc(80 + i, i % 2 ? { top: this.m.arena.color } : {});
        a.at(
          x + [-1.25, 1.25, -2.4, 2.5, 0.15][i],
          z - (this.seatPick === 'court' ? [0, 0, 0.1, 0.1, 0][i] : [0.8, 0.8, 0.8, 0.8, 1.6][i]),
          Math.PI,
          y - (this.seatPick === 'court' ? 0 : [0.4, 0.4, 0.4, 0.4, 0.76][i]),
        );
        if (this.seatPick === 'court' && i === 4) {
          a.dispose();
          continue;
        }
        a.a.seated = true;
        a.a.seat = 0.5;
        a.play('sit', { ph: i });
        this.m.group.add(a.root);
        this.pals.push(a);
      }
    this.yaw = 0;
    this.tk = [];
    this.shirt = null;
    this.sT = 22 + Math.random() * 10;
  }
  controls() {
    const c = this.cue();
    return {
      slots: this.shirt ? { shoot: 'Catch!' } : { shoot: 'Cheer', pass: 'De-fense', skill: 'Start wave', steal: 'Boo' },
      choices: [{ icon: '🎯', label: 'Picks', sub: this.app.credits() + ' cr' }],
    };
  }
  choice() {
    this.app.predictions();
  }
  down(s) {
    if (this.shirt) {
      if (s === 'shoot') {
        const u = this.shirt.t / this.shirt.T;
        if (Math.abs(u - 0.9) < 0.1) {
          this.hit('You caught the T-shirt!', 25);
          this.lines = [['T-shirts caught', (this.lines[0]?.[1] || 0) + 1]];
        } else this.miss('Just missed it');
        this.endShirt();
      }
      return;
    }
    if (this.cd > 0) return;
    this.cd = 0.45;
    const c = this.cue(),
      A = this.m.arena;
    if (s === 'shoot') {
      this.au.roar(0.7);
      A.cheer(0.85, 1.6);
      this.react('handsup');
      c === 'celebrate' || c === 'lift'
        ? this.hit(c === 'celebrate' ? 'Building is shaking' : 'You lifted them')
        : c === 'defense'
          ? this.miss('Try the “De-fense” chant')
          : (this.pts += 2);
      this.cd = 1.4;
    }
    if (s === 'pass') {
      this.au.tone(196, 0.22, { type: 'sawtooth', v: 0.1 });
      this.au.tone(165, 0.3, { type: 'sawtooth', v: 0.1, at: 0.26 });
      A.cheer(0.7, 1.3);
      this.react('clap');
      this.cd = 1.2;
      c === 'defense' ? this.hit('DE-FENSE!') : this.miss('We have the ball!');
      this.sim.shift(this.m.homeT, 0.01);
    }
    if (s === 'skill') {
      A.wave();
      this.cd = 9;
      this.pts += 5;
      this.ui.toast('Here comes the wave', 'good');
      this.react('handsup');
    }
    if (s === 'steal') {
      this.au.aww();
      this.cd = 1.4;
      this.S.poss !== this.m.homeT || (this.S.phase === 'ft' && this.S.pl[this.S.ft.p].t !== this.m.homeT)
        ? this.hit('Get in their heads', 6)
        : this.miss('That’s our team!');
    }
    this.noise = Math.min(1, this.noise + 0.22);
  }
  react(a) {
    this.pals.forEach((p, i) =>
      setTimeout(() => {
        p.a.seated = a !== 'clap';
        p.a.seated = a === 'clap';
        p.play(a);
        p.rt = 1.8;
      }, i * 90),
    );
  }
  event(e) {
    if (e.k === 'score') {
      this.lastScore = e.team;
      if (e.team === this.m.homeT) this.react('handsup');
    }
  }
  update(dt) {
    this.cd = (this.cd || 0) - dt;
    this.noise = Math.max(0.1, this.noise - dt * 0.08);
    this.pals.forEach((p, i) => {
      p.rt = (p.rt || 0) - dt;
      if (p.rt < 0 && p.a.action !== 'sit') {
        p.a.seated = true;
        p.play('sit', { ph: i });
      }
      p.update(dt);
    });
    this.sT -= dt;
    if (!this.shirt && this.sT < 0 && this.S.phase !== 'live') this.toss();
    const s = this.shirt;
    if (s) {
      s.t += dt;
      const u = s.t / s.T;
      s.m.position.set(lerp(-6, this.pos[0], u), lerp(1.8, this.pos[1] + 1.45, u) + Math.sin(u * Math.PI) * 6, lerp(4, this.pos[2] - 0.6, u));
      s.m.rotation.x += dt * 7;
      s.m.rotation.y += dt * 5;
      this.app.meter(s.m.position, u, 0.9, 0.1);
      if (u > 1.05) {
        this.miss('It sailed by');
        this.endShirt();
      }
    }
    if (this.app.input.dev === 'pad') this.app.orbit.x -= (this.app.input.look?.[0] || 0) * dt * 1.5;
    this.thinkT = (this.thinkT ?? 6) - dt;
    if (this.thinkT < 0 && this.app.opt.thoughts !== 'off') {
      this.thinkT = this.app.opt.thoughts === 'lively' ? 7 : 14;
      this.think();
    }
  }
  think() {
    const S = this.S,
      d = S.score[this.m.homeT] - S.score[1 - this.m.homeT],
      L =
        d > 8
          ? ['We’re cooking tonight', 'Start the bus for them', 'I told you this team was real']
          : d < -8
            ? ['Somebody get a stop, please', 'Still time. Still time.', 'My nachos are the only bright spot']
            : ['Can’t sit down for this one', 'That defence is tight', 'Who’s got the last shot?', 'Best seats I’ve ever had'];
    const p = pickOne(this.pals);
    if (!p) return;
    const n = h('div.bubble', {}, pickOne(L));
    this.ui.pinSet([{ pos: () => V.copy(p.root.position).setY(p.root.position.y + 1.65), node: n }]);
    setTimeout(() => this.ui.pinSet([]), 3600);
  }
  toss() {
    this.sT = 30;
    const m = new T.Mesh(rbox(0.3, 0.12, 0.22, 0.05), M(this.m.arena.color, 0.8));
    this.m.group.add(m);
    this.shirt = { m, t: 0, T: 2.1 };
    this.ui.toast('T-shirt coming your way: time the catch', '');
    this.au.boom();
  }
  endShirt() {
    this.shirt.m.removeFromParent();
    this.shirt = null;
    this.app.meter(null);
  }
  camera(dt) {
    const [x, y, z] = this.pos,
      b = this.m.ball.position,
      o = this.app.orbit;
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      pose: [
        [x, y + (this.seatPick === 'court' ? 1.38 : 1.5), z],
        [lerp(x, b.x, 0.8) - o.x * 12, lerp(1.4, b.y, 0.2) + o.y * 6, b.z * 0.5],
        this.seatPick === 'upper' ? 34 : this.seatPick === 'lower' ? 48 : 62,
        3,
      ],
    });
  }
  end() {
    this.pals.forEach(p => p.dispose());
    if (this.shirt) this.endShirt();
    this.ui.pinSet([]);
  }
  status() {
    return `Noise ${Math.round(this.noise * 100)}%`;
  }
}
class RhythmShow extends Shift {
  // DJ sets, mascot shows, fan cam
  constructor(app, key, o) {
    super(app, key);
    Object.assign(this, o);
  }
  setup() {
    this.app.poseClear();
    this.app.poseIdle();
    const A = this.m.arena,
      K = this.m.kits[this.m.homeT];
    A.spots(0.8);
    A.boardLock = 1;
    this.m.boardLock = 1;
    A.board({ big: this.bigText || 'SHOWTIME', line: city(this.app.sel.home) + ' · ' + nick(this.app.sel.home) });
    if (this.who === 'dj') {
      this.act = new Actor({ ...npcSpec(2), cache: 'dj', headset: 1, top: 0x15171c, bottom: 0x23262c, outfit: 'casual' });
      this.booth();
      this.act.at(0, 10.35, Math.PI, 0.3);
      this.act.play('console');
    } else if (this.who === 'mascot') {
      this.act = mascot(K.court, K.accent || K.alt, { ...K, team: abbr(this.app.sel.home) });
      this.act.at(0, 1.5, 0);
      this.dancers = [-2, 2, -3.6, 3.6].map((x, i) => {
        const a = npc(100 + i, { ...npcSpec([4, 6, 5, 7][i]), sex: 'f', outfit: 'sport', top: K.court, bottom: 0x15171c, cache: null });
        a.at(x, 0, 0);
        this.m.group.add(a.root);
        return a;
      });
    } else {
      this.act = npc(4, { top: K.court });
      this.act.at(0, 10.0, Math.PI);
      this.dancers = [-1.1, 1.1].map((x, i) => {
        const a = npc(82 + i, { top: i ? 0xffffff : K.court });
        a.at(x, 10.1, Math.PI);
        this.m.group.add(a.root);
        return a;
      });
    }
    this.m.group.add(this.act.root);
    this.R = new Rhythm(this.app, {
      labels: this.labels,
      bpm: this.bpm || 112,
      style: this.style || 'hype',
      beats: (this.dur * (this.bpm || 112)) / 60 - 2,
      density: [0.42, 0.58, 0.74][this.app.opt.level],
      onHit: (l, q) => this.onHit(l, q),
    });
  }
  booth() {
    const g = (this.bg = new T.Group()),
      k = this.m.arena.color;
    const bx = new T.Mesh(rbox(2.6, 1, 0.8, 0.05), M(k, 0.5));
    bx.position.y = 0.8;
    const top = new T.Mesh(rbox(2.7, 0.06, 0.9, 0.02), M(0x111419, 0.3, 0.4));
    top.position.y = 1.32;
    g.add(bx, top);
    this.pads = [];
    for (const s of [-0.75, 0.75]) {
      const d = new T.Mesh(new T.CylinderGeometry(0.27, 0.27, 0.035, 40), M(0x23272e, 0.25, 0.6));
      d.position.set(s, 1.37, 0);
      g.add(d);
      const dot = new T.Mesh(rbox(0.05, 0.02, 0.16, 0.008), new T.MeshBasicMaterial({ color: 0xffffff }));
      dot.position.set(0, 0.02, 0.15);
      d.add(dot);
      (this.decks ??= []).push(d);
    }
    for (let i = 0; i < 8; i++) {
      const p = new T.Mesh(rbox(0.11, 0.03, 0.11, 0.012), new T.MeshBasicMaterial({ color: 0x24303c }));
      p.position.set(-0.21 + (i % 4) * 0.14, 1.37, -0.08 + (i > 3 ? 0.16 : 0));
      g.add(p);
      this.pads.push(p);
    }
    g.position.set(0, 0, 9.55);
    this.m.group.add(g);
  }
  controls() {
    return { choices: this.labels.map(([icon, label]) => ({ icon, label })) };
  }
  choice(i) {
    this.R?.press(i);
  }
  down(s) {
    const i = LANES.indexOf(s);
    if (i >= 0) this.R?.press(i);
  }
  onHit(l, q) {
    const A = this.m.arena;
    if (q > 0) {
      this.good++;
      A.cheer(0.5 + Math.min(0.6, this.R.combo * 0.03), 1.2);
      if (this.who === 'mascot') {
        const mv = ['wave', 'dance1', 'highfive', 'flex'][l];
        this.act.play(mv, {});
        this.mt = 0.9;
      }
      if (this.pads) {
        const p = this.pads[l];
        p.material.color.set(['#ff6a5a', '#ffd34d', '#5ec8ff', '#7dffb0'][l]).multiplyScalar(2.2);
        setTimeout(() => p.material.color.set(0x24303c), 170);
      }
    } else if (q < 0) this.bad++;
  }
  update(dt) {
    const b = this.au.beat;
    this.R.update(dt);
    this.mt = (this.mt || 0) - dt;
    if (this.who !== 'dj' && this.mt < 0) this.act.play(['dance1', 'dance2', 'dance3'][Math.floor(b / 16) % 3], { b }, true);
    if (this.act.a.action?.startsWith('dance')) this.act.a.opt.b = b;
    this.act.update(dt);
    this.dancers?.forEach((d, i) => {
      d.play(['dance1', 'dance3', 'dance2'][Math.floor(b / 16) % 3], { b: b + (i % 2) }, true);
      d.a.opt.b = b;
      d.update(dt);
    });
    this.decks?.forEach(d => (d.rotation.y += dt * 2.4));
    const e = Math.pow(1 - (b % 1), 3);
    this.m.arena.U.uEx.value += e * 0.12;
    if (Math.floor(b / 32) !== this.wv) {
      this.wv = Math.floor(b / 32);
      if (this.wv % 2) this.m.arena.wave();
    }
  }
  status() {
    return `Combo ${this.R?.combo || 0}`;
  }
  camera(dt) {
    const t = this.t,
      p =
        this.who === 'dj'
          ? [[Math.sin(t * 0.13) * 1.1, 2.75, 12.1], [0, 1.1, 3], 58, 3]
          : this.who === 'mascot'
            ? [[Math.sin(t * 0.22) * 4.2, 1.7 + Math.sin(t * 0.1) * 0.5, 1.5 + Math.cos(t * 0.22) * 6.2], [0, 0.3, 0.6], 50, 3]
            : [[Math.sin(t * 0.2) * 0.9, 1.7, 5.6], [0, 0.45, 10.4], 46, 3];
    this.m.camera(this.app.stage.camera, dt, this.sim, { mode: 'Custom', look: 1, pose: p });
  }
  end() {
    this.R?.stop();
    this.act.dispose();
    this.dancers?.forEach(d => d.dispose());
    this.bg?.removeFromParent();
    this.m.arena.spots(0);
    this.m.boardLock = 0;
    this.app.poseClear();
    this.app.day.crowd = (this.app.day.crowd || 0) + (this.R?.acc() || 0) * 0.2;
  }
  result() {
    const R = this.R;
    return {
      grade: Math.round(clamp(R.acc() * 1.06) * 100),
      lines: [
        ['Perfect', R.p],
        ['Good', R.g],
        ['Missed', R.m],
        ['Longest combo', R.max || 0],
      ],
    };
  }
}
class DJLive extends Shift {
  setup() {
    this.title = 'Cue the crowd';
    this.goal = 'Fire the cue the moment calls for.';
    this.f = new RhythmShow(this.app, this.key, { who: 'dj' });
    this.f.booth();
    this.act = new Actor({ ...npcSpec(2), cache: 'dj', headset: 1, top: 0x15171c, bottom: 0x23262c, outfit: 'casual' });
    this.act.at(0, 10.35, Math.PI, 0.3);
    this.act.play('console');
    this.m.group.add(this.act.root);
    this.cd = 0;
    this.w = 0;
  }
  controls() {
    return {
      choices: [
        ['🛡️', 'Defence chant'],
        ['🎉', 'Celebrate'],
        ['⚡', 'Lift them'],
        ['🎵', 'Break beat'],
      ].map(([icon, label]) => ({ icon, label, off: this.cd > 0 })),
      slots: { shoot: 'Air horn' },
    };
  }
  down(s) {
    if (s === 'shoot' && !(this.hc > 0)) {
      this.hc = 6;
      this.au.pad(4);
      this.m.arena.cheer(0.6, 1);
    }
    const i = LANES.indexOf(s);
    if (i >= 0 && s !== 'shoot') this.choice(i);
  }
  choice(i) {
    if (this.cd > 0 || i > 3) return;
    this.cd = 3.4;
    const c = this.cue(),
      ok = [c === 'defense', c === 'celebrate', c === 'lift' || c === 'play', c === 'break' || (this.S.phase === 'dead' && c !== 'celebrate')][i];
    this.au.loop(['defense', 'house', 'organ', 'chill'][i], [104, 122, 112, 92][i]);
    setTimeout(() => {
      if (!this.over) this.au.stopLoop();
    }, 4200);
    const p = this.f.pads[i];
    p.material.color.set(['#ff6a5a', '#ffd34d', '#5ec8ff', '#7dffb0'][i]).multiplyScalar(2.2);
    setTimeout(() => p.material.color.set(0x24303c), 900);
    if (ok) {
      this.m.arena.cheer(0.95, 2.6);
      this.sim.shift(this.m.homeT, 0.025);
      this.hit(['The whole bowl is chanting', 'Perfect drop', 'You can feel it lift', 'Smooth break'][i]);
    } else
      this.miss(
        {
          defense: 'They needed a defence chant',
          celebrate: 'That was a celebration moment',
          break: 'Break in play: use the break beat',
          lift: 'Crowd needs a lift',
          play: 'We have the ball: lift them instead',
        }[c],
      );
  }
  event(e) {
    if (e.k === 'score') this.lastScore = e.team;
  }
  update(dt) {
    this.cd -= dt;
    this.hc = (this.hc || 0) - dt;
    this.act.update(dt);
    this.f.decks.forEach(d => (d.rotation.y += dt * 2));
  }
  camera(dt) {
    const b = this.m.ball.position,
      o = this.app.orbit;
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      look: 1,
      pose: [[0.0 - o.x, 3.0, 12.3], [b.x * 0.55, 0.8, b.z * 0.4 + 1], 60, 3],
    });
  }
  end() {
    this.over = 1;
    this.au.stopLoop();
    this.act.dispose();
    this.f.bg.removeFromParent();
  }
}
class MascotLive extends Shift {
  setup() {
    this.title = 'Work the floor';
    this.goal = 'Run to the glowing section and give them the move they want.';
    const K = this.m.kits[this.m.homeT];
    this.a = mascot(K.court, K.accent || K.alt, { ...K, team: abbr(this.app.sel.home) });
    this.a.at(10, 8.7, Math.PI);
    this.m.group.add(this.a.root);
    this.spot = new T.Mesh(new T.RingGeometry(0.55, 0.75, 48), new T.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.9 }));
    this.spot.material.color.multiplyScalar(1.6);
    this.spot.rotation.x = -Math.PI / 2;
    this.spot.position.y = 0.03;
    this.m.group.add(this.spot);
    this.nx();
    this.can = 1;
  }
  nx() {
    const P = [
      [10, 8.8],
      [5, 8.9],
      [-5, 8.9],
      [-10, 8.8],
      [15.3, 5.8],
      [15.3, -5.8],
      [-15.3, 5.8],
      [-15.3, -5.8],
    ];
    let p;
    do p = pickOne(P);
    while (p === this.p);
    this.p = p;
    this.mv = Math.floor(Math.random() * 4);
    this.pt = 14;
    this.spot.position.x = p[0];
    this.spot.position.z = p[1];
    this.ui.pinSet([
      {
        pos: new T.Vector3(p[0], 2.4, p[1]),
        icon: ['👋', '🕺', '🙌', '💪'][this.mv],
        label: ['Wave', 'Dance', 'High-five', 'Victory pose'][this.mv],
        cls: 'hot',
      },
    ]);
  }
  controls() {
    return {
      stick: true,
      choices: [
        ['👋', 'Wave'],
        ['🕺', 'Dance'],
        ['🙌', 'High-five'],
        ['💪', 'Victory pose'],
      ].map(([icon, label], i) => ({ icon, label, on: i === this.mv })),
      slots: { shoot: this.can > 0 ? 'T-shirt cannon' : 'Reloading' },
    };
  }
  choice(i) {
    if (this.mt > 0 || i > 3) return;
    const a = this.a;
    a.path = [];
    const x = a.root.position.x,
      z = a.root.position.z;
    if (Math.abs(x) > 14.4) a.face(x * 2, z);
    else a.face(x, 40 * Math.sign(z));
    a.play(['wave', 'dance1', 'highfive', 'flex'][i]);
    this.mt = 1.5;
    const near = Math.hypot(x - this.p[0], z - this.p[1]) < 1.5;
    if (near && i === this.mv) {
      this.hit('They love it');
      this.m.arena.cheer(0.9, 2);
      this.nx();
    } else if (near) this.miss('Not the move they asked for');
  }
  down(s) {
    if (s !== 'shoot' || this.can <= 0) return;
    this.can = -7;
    this.a.play('cannon');
    this.mt = 0.7;
    this.au.boom();
    this.m.arena.cheer(0.95, 2);
    const m = new T.Mesh(rbox(0.3, 0.12, 0.22, 0.05), M(this.m.arena.color, 0.8)),
      p = this.a.root.position,
      y = this.a.root.rotation.y;
    this.m.group.add(m);
    this.sh = { m, p: p.clone().setY(1.6), v: new T.Vector3(Math.sin(y) * 9, 8, Math.cos(y) * 9), t: 0 };
    this.pts += 4;
  }
  update(dt) {
    this.mt = (this.mt || 0) - dt;
    this.can += dt;
    this.pt -= dt;
    if (this.pt < 0) {
      this.miss('That section gave up waiting');
      this.nx();
    }
    const s = this.sh;
    if (s) {
      s.t += dt;
      s.v.y -= 9.8 * dt;
      s.p.addScaledVector(s.v, dt);
      s.m.position.copy(s.p);
      s.m.rotation.x += dt * 9;
      if (s.t > 1.7) {
        s.m.removeFromParent();
        this.sh = null;
      }
    }
    const a = this.a,
      I = this.app.input,
      p = a.root.position,
      m = Math.hypot(I.move.x, I.move.y);
    this.spot.material.opacity = 0.6 + 0.4 * Math.sin(this.t * 6);
    if (m > 0.15 && this.mt < 0) {
      a.a.stop();
      const nx = p.x + I.move.x * 1.3,
        nz = p.z + I.move.y * 1.3;
      let x = clamp(nx, -15.6, 15.6),
        z = clamp(nz, -9, 9.1);
      if (Math.abs(x) < 14.9 && Math.abs(z) < 8.3) {
        if (Math.abs(p.z) >= 8.3 && Math.abs(p.x) < 14.9) z = 8.7 * Math.sign(p.z);
        else x = 15.2 * Math.sign(p.x);
      }
      a.go([[x, z]], m * (I.sprint ? 6 : 4.4));
    } else if (this.mt < 0) {
      a.path = [];
      a.play('dance3', { b: this.t * 2 }, true);
    }
    a.update(dt);
  }
  camera(dt) {
    const p = this.a.root.position;
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      look: 1,
      pose: [[p.x * 0.82, 5.4, p.z + (p.z > 0 ? 7.2 : 8.5)], [p.x, 1.1, p.z - 1.4], 46, 4],
    });
  }
  end() {
    this.a.dispose();
    this.spot.removeFromParent();
    this.sh?.m.removeFromParent();
    this.ui.pinSet([]);
  }
}
class Director extends Shift {
  setup() {
    this.title = 'Direct the show';
    this.goal = 'Cut to the feed that tells the story. Replays win awards.';
    const st = this.app.stage,
      q = this.app.q;
    this.cams = [0, 1, 2, 3].map(() => {
      const c = new T.PerspectiveCamera(40, 16 / 9, 0.1, 150);
      c.layers.enable(0);
      return c;
    });
    this.names = ['Wide', 'Close-up', 'Rim', 'Bench & crowd'];
    this.on = 0;
    this.sm = this.cams.map(() => ({ p: new T.Vector3(0, 8, 16), l: new T.Vector3() }));
    const [w, hh] = q === 'high' ? [384, 216] : [256, 144];
    this.rt = this.cams.map(() => new T.WebGLRenderTarget(w, hh, { type: T.HalfFloatType, samples: q === 'low' ? 0 : 2 }));
    st.feeds = this.cams.map((c, i) => ({ camera: c, target: this.rt[i], every: q === 'high' ? 4 : 8, phase: i * (q === 'high' ? 1 : 2) }));
    this.lay = h(
      'div.feeds',
      {},
      this.names.map((n, i) =>
        h('button.feed', { type: 'button', tabindex: '-1', onpointerdown: () => this.choice(i) }, h('span', {}, `${i + 1} ${n}`)),
      ),
    );
    this.ui.hud.append(this.lay);
    this.air = 0;
    this.score = 0;
    this.time = 0;
    this.cutT = 0;
    this.hi = 0;
    this.cuts = 0;
  }
  want() {
    const S = this.S;
    if (this.hi > 0) return 'replay';
    if (S.phase === 'dead' || S.phase === 'ft') return S.phase === 'ft' ? 2 : 1;
    if (['timeout', 'break', 'idle', 'final'].includes(S.phase)) return 3;
    if (S.ball.mode === 'shot' || (this.m.ball.position.y > 2.6 && Math.abs(this.m.ball.position.x) > 10)) return 2;
    return 0;
  }
  controls() {
    return { choices: this.names.map((n, i) => ({ label: n, on: this.on === i })), slots: { shoot: 'Replay', pass: 'Stats' } };
  }
  choice(i) {
    if (i > 3 || i === this.on) return;
    this.on = i;
    this.cuts++;
    if (this.cutT < 1.1) this.ui.toast('Too quick: let it breathe', '');
    this.cutT = 0;
    this.m.cutTo = 1;
    this.au.click();
  }
  down(s) {
    if (s === 'shoot') {
      if (this.m.rep) return this.m.endReplay();
      if (this.hi > 0) {
        this.hit('Replay on the money', 20);
        this.hi = 0;
      } else if (this.S.phase === 'live') return this.miss('Live play! No replay now');
      this.m.replay(4.5);
    }
    if (s === 'pass') {
      const b = this.sim.potg();
      this.ui.big(`${b.p.name}`, `${b.pts} PTS · ${b.reb} REB · ${b.ast} AST`, 2600);
      this.S.phase !== 'live' ? this.hit('Good time for a graphic', 8) : this.ui.toast('Covering live play', 'bad');
    }
  }
  event(e) {
    if ((e.k === 'score' && (e.kind === 'dunk' || e.pts === 3)) || e.k === 'block' || e.k === 'ankle') {
      this.hi = 5.5;
      this.ui.toast('Producer: that’s a replay!', '');
    }
  }
  update(dt) {
    this.hi -= dt;
    this.cutT += dt;
    const b = this.m.ball.position,
      S = this.S,
      own = S.pl[S.ball.owner >= 0 ? S.ball.owner : (S.lastPass?.to ?? 0)],
      hx = (b.x > 0 ? 1 : -1) * C.RX,
      tb = Math.floor(this.app.time / 6) % 2;
    const P = [
      [[b.x * 0.6, 7.4, 18], [b.x * 0.82, 0.8, -0.6], 34],
      [[own.x + (own.x > 0 ? -3.6 : 3.6), 1.75, own.z + 4.4], [own.x, 1.45, own.z], 30],
      [[hx * 0.86, 3.9, 5.2], [hx * 0.98, 2.4, -0.2], 48],
      [tb ? [-3.2, 2, -5.2] : [6, 3.4, 4], tb ? [-7, 1.1, -9.4] : [9, 3.6, 16], 44],
    ];
    const e = 1 - Math.exp(-dt * 4);
    P.forEach(([p, l, f], i) => {
      const s = this.sm[i];
      if (this.t < 0.2) {
        s.p.set(...p);
        s.l.set(...l);
      }
      s.p.lerp(V.set(...p), e);
      s.l.lerp(V.set(...l), e);
      const c = this.cams[i];
      c.position.copy(s.p);
      c.lookAt(s.l);
      c.fov = f;
      c.updateProjectionMatrix();
      c.updateMatrixWorld();
    });
    if (this.S.phase !== 'break' || this.t > 1) {
      this.time += dt;
      const w = this.want();
      if (this.m.rep || w === this.on || w === 'replay') this.score += dt;
      else if (w === 0 && this.on === 1) this.score += dt * 0.6;
      else this.score += dt * 0.15;
    }
    const tl = [...this.lay.children];
    this.app.stage.tiles = tl.map((el, i) => {
      const r = el.getBoundingClientRect();
      el.classList.toggle('air', this.on === i && !this.m.rep);
      el.classList.toggle('want', this.want() === i && this.on !== i);
      return { tex: this.rt[i].texture, x: r.x + 2, y: r.y + 2, w: r.width - 4, h: r.height - 4 };
    });
  }
  camera(dt) {
    const c = this.app.stage.camera;
    if (this.m.rep) return this.m.camera(c, dt, this.sim);
    const s = this.cams[this.on];
    c.position.copy(s.position);
    c.quaternion.copy(s.quaternion);
    c.fov = s.fov * (innerHeight > innerWidth ? 1.35 : 1);
    c.updateProjectionMatrix();
  }
  status() {
    return `Story score ${Math.round((100 * this.score) / Math.max(1, this.time))}%`;
  }
  end() {
    this.app.stage.feeds = [];
    this.app.stage.tiles = [];
    this.rt.forEach(r => r.dispose());
    this.lay.remove();
    this.m.cutTo = 1;
  }
  result() {
    const s = this.score / Math.max(1, this.time);
    return {
      grade: clamp(Math.round(s * 88 + this.good * 4 - this.bad * 3), 0, 100),
      lines: [
        ['Right feed on air', Math.round(s * 100) + '%'],
        ['Cuts', this.cuts],
        ['Replays & graphics', this.good],
      ],
    };
  }
}

// ================= ARENA CREW =========================================================
const PRICE = { popcorn: 6, hotdog: 7, soda: 4, pretzel: 5 },
  FN = { popcorn: 'Popcorn', hotdog: 'Hot dog', soda: 'Soda', pretzel: 'Pretzel' },
  FI = { popcorn: '🍿', hotdog: '🌭', soda: '🥤', pretzel: '🥨' };
class Concessions extends Shift {
  setup() {
    const rush = this.key === 'half';
    this.title = rush ? 'Halftime rush' : 'Concession stand';
    this.goal = 'Fill the ticket exactly, then serve. Watch the grill.';
    this.target = rush ? 12 : 9;
    this.venue(new Kitchen(this.app.sel.home, this.m.arena.color));
    this.v.portK = 1.9;
    this.tray = [];
    this.cust = null;
    this.seed = 1;
    this.pour = -1;
    this.batch = 5;
    this.rev = 0;
    this.rush = rush;
    this.q = [];
    for (let i = 0; i < 2; i++) this.line();
    this.v.cup.visible = true;
  }
  line() {
    const a = npc(this.seed++ * 7 + Math.floor(Math.random() * 50));
    const i = this.q.length;
    a.at(3 + i * 1.2, -6.5).go([[0.1 + (i ? 1.1 * i : 0), i ? -3 - i * 0.7 : -1.62]], 1.9, q => (q.yaw = 0));
    this.v.actor(a);
    this.q.push(a);
  }
  order() {
    const n = 1 + Math.floor(Math.random() * (this.rush ? 3.4 : 2.8 + this.good * 0.08)),
      k = [];
    for (let i = 0; i < Math.min(4, n); i++) k.push(pickOne(['popcorn', 'hotdog', 'soda', 'pretzel']));
    return k;
  }
  card() {
    const c = this.cust;
    if (!c) return this.ui.pinSet([]);
    const left = [...this.tray],
      need = c.o.map(k => {
        const i = left.indexOf(k);
        if (i >= 0) {
          left.splice(i, 1);
          return [k, 1];
        }
        return [k, 0];
      });
    this.bar = h('i');
    this.ui.pinSet([
      {
        pos: () => V.copy(c.a.root.position).setY(2.08),
        node: h(
          'div.order',
          {},
          need.map(([k, ok]) => h('b' + (ok ? '.ok' : ''), {}, FI[k])),
          h('u', {}, this.bar),
        ),
      },
    ]);
  }
  controls() {
    return {
      choices: [
        { icon: '🍿', label: 'Popcorn', sub: this.v.popping ? 'popping' : this.batch + ' left' },
        { icon: '🌭', label: 'Hot dog', sub: this.ready() + ' ready' },
        { icon: '🥤', label: this.pour >= 0 ? 'Stop' : 'Pour soda', on: this.pour >= 0 },
        { icon: '🥨', label: 'Pretzel' },
        { icon: '🗑️', label: 'Clear' },
      ],
      slots: { shoot: 'Serve' },
    };
  }
  ready() {
    return this.v.dogs.filter(d => d.d > 0.8 && d.d < 1.3).length;
  }
  add(k) {
    if (this.tray.length >= 4) return this.ui.toast('Tray is full', '');
    this.tray.push(k);
    this.v.setItems(this.tray);
    this.card();
    this.au.click();
  }
  choice(i) {
    if (i === 0) {
      if (this.v.popping) return;
      if (this.batch <= 0) return;
      this.batch--;
      this.add('popcorn');
      if (!this.batch) {
        this.v.popping = true;
        this.v.heap.scale.y = 0.15;
        this.pp = 4;
        this.ui.toast('Popping a new batch', '');
      }
    }
    if (i === 1) {
      const d = this.v.dogs.reduce((a, b) => (b.d > a.d ? b : a));
      if (d.d > 1.3) {
        d.d = 0;
        this.miss('Burnt. Tossed it');
      } else if (d.d < 0.8) this.ui.toast('Still cold, give it a second', '');
      else {
        d.d = 0;
        this.add('hotdog');
        this.au.sizzle();
      }
    }
    if (i === 2) {
      if (this.pour < 0) {
        if (this.tray.length >= 4) return;
        this.pour = 0;
      } else {
        const f = this.pour;
        this.pour = -1;
        this.app.meter(null);
        if (f > 0.74 && f <= 1.02) {
          this.add('soda');
          if (Math.abs(f - 0.88) < 0.06) {
            this.pts += 3;
            this.ui.toast('Perfect pour', 'good');
          }
        } else this.ui.toast(f > 1.02 ? 'Overflowed' : 'Half empty: pour again', 'bad');
      }
    }
    if (i === 3) this.add('pretzel');
    if (i === 4) {
      this.tray = [];
      this.v.setItems([]);
      this.card();
    }
  }
  down(s) {
    if (s !== 'shoot' || !this.cust || this.cust.done) return;
    const c = this.cust,
      ok = c.o.slice().sort().join() === this.tray.slice().sort().join();
    if (!ok) return this.miss('That isn’t the order');
    const v = c.o.reduce((a, k) => a + PRICE[k], 0);
    this.rev += v;
    this.hit(`Served · $${v}`, 8 + c.o.length * 3 + Math.round(c.p * 8));
    this.au.cash();
    this.leave('wave');
  }
  leave(act) {
    const c = this.cust;
    c.done = 1;
    c.a.play(act);
    this.tray = [];
    this.v.setItems([]);
    this.ui.pinSet([]);
    setTimeout(() => {
      if (!this.v) return;
      c.a.a.stop();
      c.a.go([[-7, -5]], 2.2, a => this.v.drop(a));
      this.cust = null;
      this.q.shift();
      this.q.forEach((a, i) => a.go([[0.1 + (i ? 1.1 * i : 0), i ? -3 - i * 0.7 : -1.62]], 1.9, q => (q.yaw = 0)));
      this.line();
    }, 650);
  }
  update(dt) {
    const v = this.v;
    v.dogs.forEach(d => (d.d = Math.min(1.6, d.d + dt * 0.07)));
    if (v.popping && (this.pp -= dt) < 0) {
      v.popping = false;
      this.batch = 5;
      v.heap.scale.y = 0.9;
    }
    if (this.pour >= 0) {
      this.pour += dt * 0.52;
      v.stream.visible = true;
      v.setCup(this.pour);
      if (Math.random() < dt * 9) this.au.pour();
      v.soda.getWorldPosition(V).setY(1.5);
      this.app.meter(V, this.pour, 0.88, 0.14);
      if (this.pour > 1.15) this.choice(2);
    } else {
      v.stream.visible = false;
      v.setCup(0);
    }
    const a = this.q[0];
    if (!this.cust && a && !a.path.length && a.root.position.z > -2) {
      this.cust = { a, o: this.order(), p: 1 };
      a.play('point', { hold: 0.5 });
      this.card();
    }
    const c = this.cust;
    if (c && !c.done) {
      c.p -= (dt / (this.rush ? 19 : 25)) * [0.75, 1, 1.25][this.app.opt.level];
      if (this.bar) {
        this.bar.style.width = c.p * 100 + '%';
        this.bar.className = c.p < 0.3 ? 'low' : '';
      }
      if (c.p < 0) {
        this.miss('They walked away');
        this.leave('dejected');
      }
    }
  }
  camera(dt) {
    this.venueCam(dt);
  }
  status() {
    return `$${this.rev}`;
  }
  end() {
    this.v = null;
    this.app.meter(null);
    this.ui.pinSet([]);
  }
  result() {
    return {
      grade: this.grade(),
      lines: [
        ['Orders served', this.good],
        ['Lost or wrong', this.bad],
        ['Takings', '$' + this.rev],
      ],
    };
  }
}
const CARS = [0xb02a2a, 0x2a4fa8, 0xe9ebee, 0x1d2025, 0x8b929b, 0x2f7a55, 0xd09a2c, 0x6b3a7a];
class ParkingIn extends Shift {
  setup() {
    this.title = 'Arrivals';
    this.goal = 'Read the tag, send each car to the right zone.';
    this.target = 14;
    this.venue(new Lot(this.app.sel.home, this.m.arena.color, 'park'));
    this.q = [];
    this.mv = [];
    this.sp = 0;
    this.v.portK = 1.75;
    const Z = this.v.zones;
    for (const [i, s] of Z.general.slots.entries()) if (i % 4 === 1) this.fill(s);
    this.keys = ['general', 'access', 'ev', 'drop'];
    for (let i = 0; i < 2; i++) this.spawn();
    this.pins();
  }
  fill(s) {
    const c = car(pickOne(CARS), Math.random() < 0.5 ? 1 : 0);
    c.position.set(s.x, 0, s.z);
    c.rotation.y = s.ry;
    this.v.group.add(c);
    s.car = c;
  }
  spawn() {
    const k = pickOne(['general', 'general', 'general', 'access', 'ev', 'drop']),
      c = car(pickOne(CARS), Math.random() < 0.5 ? 1 : 0);
    c.position.set(-34, 0, -4);
    this.v.group.add(c);
    this.q.push({ c, k, p: 1, tag: { general: '🅿️ Fan', access: '♿ Permit', ev: '🔌 Electric', drop: '🚕 Rideshare' }[k] });
  }
  pins() {
    const Z = this.v.zones,
      L = this.keys.map((k, i) => ({ pos: Z[k].c, label: Z[k].name, cls: 'area', fn: () => this.choice(i) }));
    this.tagN = h('div.order.tag', {}, h('span'), h('u', {}, (this.bar = h('i'))));
    L.push({ pos: () => V.copy(this.q[0]?.c.position || V.set(-60, 0, 0)).setY(2.6), node: this.tagN });
    this.ui.pinSet(L);
  }
  controls() {
    const Z = this.v.zones;
    return {
      choices: this.keys.map((k, i) => ({
        icon: ['🅿️', '♿', '🔌', '🚕'][i],
        label: { general: 'General', access: 'Accessible', ev: 'EV', drop: 'Drop-off' }[k],
        sub: Z[k].slots.filter(s => !s.car).length + ' free',
      })),
    };
  }
  choice(i) {
    const q = this.q[0],
      k = this.keys[i];
    if (!q || q.c.position.x < -17 || !k) return;
    const s = this.v.zones[k].slots.find(s => !s.car);
    if (!s) return this.miss('That zone is full');
    if (k !== q.k) {
      this.miss(q.k === 'general' ? 'They have no permit for that zone' : 'Check the tag');
      return;
    }
    s.car = q.c;
    this.q.shift();
    this.hit('Parked', 10 + Math.round(q.p * 8));
    this.v.marshal.play('traffic', { dir: i > 1 ? 'left' : 'go' });
    setTimeout(() => this.v?.marshal.a.stop(), 1300);
    const y = -4;
    const path =
      k === 'drop'
        ? [
            [s.x - 5, y - 1],
            [s.x - 2.4, s.z],
            [s.x, s.z],
          ]
        : k === 'general' && s.z > 5
          ? [
              [-19.5, y],
              [-19.5, s.z + 5],
              [s.x, s.z + 5],
              [s.x, s.z],
            ]
          : [
              [s.x - 3, y],
              [s.x, y + 2.4],
              [s.x, s.z],
            ];
    this.mv.push({ c: q.c, path, s, k });
  }
  update(dt) {
    this.sp -= dt;
    if (this.sp < 0 && this.q.length < 5) {
      this.spawn();
      this.sp = Math.max(2.6, 5.4 - this.good * 0.13);
    }
    this.q.forEach((q, i) => {
      const tx = -15.2 - i * 5.4,
        d = tx - q.c.position.x,
        v = clamp(d * 1.6, 0, 9);
      q.c.position.x += v * dt;
      q.c.wheels.forEach(w => (w.rotation.z -= (v * dt) / 0.35));
    });
    const q = this.q[0];
    if (q) {
      this.tagN.firstChild.textContent = q.tag;
      q.p -= (dt / 15) * [0.75, 1, 1.25][this.app.opt.level];
      this.bar.style.width = Math.max(0, q.p * 100) + '%';
      if (q.p < 0) {
        this.miss('Driver got fed up and left');
        this.q.shift();
        this.mv.push({ c: q.c, path: [[40, -4]], gone: 1 });
      }
    }
    for (const m of [...this.mv]) {
      const [x, z] = m.path[0],
        p = m.c.position,
        dx = x - p.x,
        dz = z - p.z,
        d = Math.hypot(dx, dz),
        v = Math.min(m.gone ? 10 : 7.5, 1 + d * 2.2 + (m.path.length > 1 ? 4 : 0)),
        yaw = Math.atan2(-dz, dx);
      m.c.rotation.y += wrap(yaw - m.c.rotation.y) * Math.min(1, dt * 5.5);
      m.c.wheels.forEach(w => (w.rotation.z -= (v * dt) / 0.35));
      if (d < 0.25) {
        m.path.shift();
        if (!m.path.length) {
          this.mv = this.mv.filter(q => q !== m);
          if (m.gone) m.c.removeFromParent();
          else {
            m.t = (m.k === 'drop' ? 5 : m.k === 'general' ? 46 : 28) + Math.random() * 6;
            (this.st ??= []).push(m);
          }
        }
      } else {
        p.x += (dx / d) * Math.min(d, v * dt);
        p.z += (dz / d) * Math.min(d, v * dt);
      }
    }
    for (const m of [...(this.st || [])])
      if ((m.t -= dt) < 0) {
        this.st = this.st.filter(q => q !== m);
        m.s.car = null;
        this.mv.push({
          c: m.c,
          path: [
            [m.s.x + (m.k === 'drop' ? 4 : 0), -6],
            [40, -6],
          ],
          gone: 1,
        });
      }
  }
  camera(dt) {
    this.venueCam(dt);
  }
  status() {
    return `${this.good} parked`;
  }
  end() {
    this.v = null;
    this.ui.pinSet([]);
  }
}
class ParkingOut extends Shift {
  setup() {
    this.title = 'Exit traffic';
    this.goal = 'Wave out one lane at a time. Let people cross.';
    this.target = 26;
    this.venue(new Lot(this.app.sel.home, this.m.arena.color, 'exit'));
    this.go = -1;
    this.v.portK = 1.7;
    this.out = [];
    this.w = [0, 0, 0, 0];
    this.cross = [];
    this.walk = [];
    this.v.lanes.forEach((l, i) => {
      for (let k = 0; k < 4; k++) this.addCar(l, k);
    });
    this.bars = [0, 1, 2, 3].map(() => h('i'));
    this.ui.pinSet(
      [0, 1, 2, 3].map(i => ({
        pos: i < 3 ? new T.Vector3(-7 + i * 7, 2.8, 3.4) : new T.Vector3(16.5, 2.4, -4.4),
        node: h(
          'button.order.tag',
          { type: 'button', tabindex: '-1', onclick: () => this.choice(i) },
          h('span', {}, ['North lot', 'Main lot', 'South lot', 'Crossing'][i]),
          h('u', {}, this.bars[i]),
        ),
      })),
    );
    for (let i = 0; i < 3; i++) this.ped();
  }
  addCar(l, k) {
    const c = car(pickOne(CARS), Math.random() < 0.5 ? 1 : 0);
    c.rotation.y = Math.PI / 2;
    c.position.set(l.x, 0, 5.4 + k * 5.3 + (l.cars.length > k ? 6 : 0));
    this.v.group.add(c);
    l.cars.push(c);
  }
  ped() {
    const a = npc(300 + Math.floor(Math.random() * 60));
    a.at(14 + Math.random() * 2, 5 + this.walk.length * 1.1 + Math.random(), Math.PI);
    this.v.actor(a);
    this.walk.push(a);
  }
  controls() {
    return {
      choices: ['North lot', 'Main lot', 'South lot', 'Crossing'].map((l, i) => ({
        icon: i < 3 ? '🚗' : '🚶',
        label: l,
        on: this.go === i,
        sub: this.w[i] > 0.7 ? 'waiting!' : '',
      })),
    };
  }
  choice(i) {
    if (i > 3) return;
    this.go = i;
    this.au.whistle();
    this.v.marshal.play('traffic', { dir: ['go', 'stop', 'left', 'stop'][i] });
    this.v.marshal.yaw = [-0.6, 0, 0.6, 1.4][i];
    this.cd = 0.5;
  }
  update(dt) {
    this.cd = (this.cd || 0) - dt;
    const L = this.v.lanes;
    L.forEach((l, i) => {
      l.cars.forEach((c, k) => {
        const tz = 5.4 + k * 5.3,
          d = c.position.z - tz;
        if (d > 0.02) {
          const v = Math.min(6, d * 2);
          c.position.z -= v * dt;
          c.wheels.forEach(w => (w.rotation.z -= (v * dt) / 0.35));
        }
      });
      const f = l.cars[0];
      if (this.go === i && this.cd < 0 && f && f.position.z < 6) {
        l.cars.shift();
        this.out.push({ c: f, t: 0, x0: l.x });
        this.cd = 1.05;
        this.addCar(l, 4);
        this.good++;
        this.pts += 5;
        this.w[i] = Math.max(0, this.w[i] - 0.3);
      }
      if (this.go !== i) this.w[i] += (dt / 22) * [0.8, 1, 1.2][this.app.opt.level];
    });
    if (this.go !== 3) this.w[3] += dt / 18;
    else if (this.cd < 0 && this.walk.length) {
      const a = this.walk.shift();
      a.go(
        [
          [14.6 + Math.random(), -0.5],
          [14.6 + Math.random(), -11],
          [18, -17],
        ],
        2.1,
        q => this.v?.drop(q),
      );
      this.cd = 0.4;
      this.w[3] = Math.max(0, this.w[3] - 0.28);
      this.cross.push(a);
      setTimeout(() => this.cross.splice(this.cross.indexOf(a), 1), 5200);
      setTimeout(() => this.v && this.ped(), 2500);
      this.pts += 2;
    }
    for (const o of [...this.out]) {
      o.t += dt;
      const p = o.c.position,
        near = this.cross.some(a => a.root.position.z < 1 && a.root.position.z > -9) && p.x < 11 && p.x > 7;
      let v = near ? 0 : 8;
      if (this.out.some(q => q !== o && q.t > o.t && q.c.position.x - p.x < 5.4 && q.c.position.x > p.x && Math.abs(q.c.position.z - p.z) < 2)) v = 1;
      if (p.z > -1.5) {
        p.z -= Math.min(v, 6) * dt;
      } else if (p.z > -4.3 || o.c.rotation.y > 0.05) {
        o.c.rotation.y = Math.max(0, o.c.rotation.y - dt * 1.9);
        p.x += Math.cos(o.c.rotation.y) * v * 0.7 * dt;
        p.z -= Math.sin(o.c.rotation.y) * v * 0.7 * dt;
      } else p.x += v * dt;
      o.c.wheels.forEach(w => (w.rotation.z -= (v * dt) / 0.35));
      if (p.x > 42) {
        o.c.removeFromParent();
        this.out = this.out.filter(q => q !== o);
      }
    }
    this.w.forEach((w, i) => {
      this.bars[i].style.width = clamp(w) * 100 + '%';
      this.bars[i].className = w > 0.7 ? 'low' : '';
      if (w >= 1) {
        this.w[i] = 0.35;
        this.miss(i < 3 ? 'Horns! That lane waited too long' : 'Pedestrians are stuck');
      }
    });
  }
  camera(dt) {
    this.venueCam(dt);
  }
  status() {
    return `${this.good} cars out`;
  }
  end() {
    this.v = null;
    this.ui.pinSet([]);
  }
  result() {
    return {
      grade: clamp(Math.round((this.good / (this.dur / 2.6)) * 88 - this.bad * 7 + 8), 0, 100),
      lines: [
        ['Cars cleared', this.good],
        ['Backups', this.bad],
      ],
    };
  }
}
class Store extends Shift {
  setup() {
    this.title = 'Team store';
    this.goal = 'Find the item, get under budget, keep shelves full.';
    this.target = 9;
    const K = this.m.kits[this.m.homeT];
    this.venue(new Shop(this.app.sel.home, this.m.arena.color, K.accent || 0xffc72c));
    this.v.portK = 1.9;
    this.v.group.add(this.v.man.root);
    this.k = ['jersey', 'cap', 'scarf', 'ball'];
    this.P = { jersey: [90, 6], cap: [30, 6], scarf: [25, 6], ball: [40, 6] };
    this.sel = 0;
    this.rev = 0;
    this.seed = Math.floor(Math.random() * 90);
    this.nx();
    this.pn();
  }
  nx() {
    const a = npc(this.seed++ * 3);
    a.at(5.5, -1.2).go([[-0.1, -0.25]], 2, () => {
      a.yaw = 0;
      const k = pickOne(this.k),
        p = this.P[k][0];
      this.c = { a, k, b: Math.round((p * (0.72 + Math.random() * 0.55)) / 5) * 5, p: 1 };
      a.play('talk');
      setTimeout(() => a.a.stop(), 1400);
      this.pn();
    });
    this.v.actor(a);
  }
  pn() {
    const v = this.v,
      L = this.k.map((k, i) => ({
        pos: v.shelf[k].pos,
        label: `$${this.P[k][0]}  ·  ${this.P[k][1]}`,
        cls: this.sel === i ? 'hot' : 'area',
        fn: () => this.choice(i),
      }));
    if (this.c)
      L.push({
        pos: () => V.copy(this.c?.a.root.position || V.set(0, -9, 0)).setY(2.05),
        node: h(
          'div.order',
          {},
          h('span', {}, `${{ jersey: 'Jersey', cap: 'Cap', scarf: 'Scarf', ball: 'Basketball' }[this.c.k]}, up to $${this.c.b}`),
          h('u', {}, (this.bar = h('i'))),
        ),
      });
    this.ui.pinSet(L);
  }
  controls() {
    const k = this.k[this.sel];
    return {
      choices: ['Jersey', 'Cap', 'Scarf', 'Ball'].map((l, i) => ({
        icon: ['👕', '🧢', '🧣', '🏀'][i],
        label: l,
        on: this.sel === i,
        sub: `$${this.P[this.k[i]][0]}`,
      })),
      slots: { shoot: 'Sell', pass: 'Restock', steal: 'Price −', skill: 'Price +' },
    };
  }
  choice(i) {
    if (i < 4) {
      this.sel = i;
      this.pn();
      this.au.click();
    }
  }
  down(s) {
    const k = this.k[this.sel],
      P = this.P[k];
    if (this.rs > 0) return;
    if (s === 'steal') {
      P[0] = Math.max(10, P[0] - 5);
      this.pn();
      this.au.click();
    }
    if (s === 'skill') {
      P[0] += 5;
      this.pn();
      this.au.click();
    }
    if (s === 'pass') {
      this.rs = 1.3;
      this.ui.toast('Restocking…', '');
      setTimeout(() => {
        if (!this.v) return;
        P[1] = 6;
        this.v.stock(k, 6);
        this.pn();
      }, 1200);
    }
    if (s === 'shoot' && this.c) {
      const c = this.c;
      if (k !== c.k) return this.miss('Wrong item');
      if (!P[1]) return this.miss('Out of stock: restock first');
      if (P[0] > c.b) return this.miss('Over budget: lower the price');
      P[1]--;
      this.v.stock(k, P[1]);
      this.rev += P[0];
      const m = P[0] / c.b;
      this.hit(m > 0.9 ? `Sold at $${P[0]}. Great margin` : `Sold · $${P[0]}`, 8 + m * 10);
      this.au.cash();
      this.bye('wave');
    }
  }
  bye(act) {
    const c = this.c;
    this.c = null;
    c.a.play(act);
    this.pn();
    setTimeout(() => {
      if (!this.v) return;
      c.a.a.stop();
      c.a.go([[-6.4, -1.4]], 2.2, a => this.v?.drop(a));
      this.nx();
    }, 600);
  }
  update(dt) {
    this.rs = (this.rs || 0) - dt;
    const c = this.c;
    if (c) {
      c.p -= (dt / 17) * [0.75, 1, 1.25][this.app.opt.level];
      if (this.bar) {
        this.bar.style.width = c.p * 100 + '%';
        this.bar.className = c.p < 0.3 ? 'low' : '';
      }
      if (c.p < 0) {
        this.miss('Customer left');
        this.bye('dejected');
      }
    }
  }
  camera(dt) {
    this.venueCam(dt);
  }
  status() {
    return `$${this.rev}`;
  }
  end() {
    this.v.man.dispose();
    this.v = null;
    this.ui.pinSet([]);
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
class Tickets extends Shift {
  setup() {
    this.title = 'Box office';
    this.goal = 'Match group, taste and budget. See the view before you sell.';
    this.target = 9;
    this.app.poseIdle();
    this.m.arena.setFill(this.app.day.fill * 0.6);
    this.Z = [
      { n: 'Upper bowl', p: 28, sec: [SECTIONS + 1, SECTIONS + 12, SECTIONS + 22], t: 'cheap', y: 0 },
      { n: 'Lower bowl', p: 85, sec: [1, 12, 22], t: 'close' },
      { n: 'Courtside', p: 240, sec: [0, 23], t: 'best' },
      { n: 'Family zone', p: 45, sec: [6, 17], t: 'family' },
    ];
    this.left = [40, 26, 8, 30];
    this.sel = 1;
    this.rev = 0;
    this.look();
    this.nx();
  }
  look() {
    const z = this.Z[this.sel],
      s = pickOne(z.sec),
      A = this.m.arena;
    this.sec = s;
    A.highlight(s);
    const L = A.seats.filter(q => q.sec === s),
      q = L[Math.floor(L.length * (this.sel === 2 ? 0.04 : 0.45))];
    this.seat = q;
    const g = this.app.stage.camera;
    this.pv = [[q.x, q.y + 1.5, q.z], [q.x * 0.1, 0.6, q.z * 0.08], this.sel === 0 ? 40 : 56, 3.2];
    this.vt = 2.4;
    this.ui.pinSet([{ pos: new T.Vector3(q.x, q.y + 1.2, q.z), label: `Sec ${s >= SECTIONS ? 201 + s - SECTIONS : 101 + s} · $${z.p}`, cls: 'hot' }]);
  }
  nx() {
    const W = [
        ['cheap', 'just want to be in the building'],
        ['close', 'want to see the sweat'],
        ['best', 'are celebrating big tonight'],
        ['family', 'have two kids and need quick exits'],
      ][Math.floor(Math.random() * 4)],
      z = this.Z.findIndex(q => q.t === W[0]),
      n = W[0] === 'best' ? 2 : 1 + Math.floor(Math.random() * 5);
    this.g = { w: W, z, n, b: Math.round((this.Z[z].p * n * (1 + Math.random() * 0.3)) / 10) * 10, p: 1 };
    this.node?.remove();
    this.node = h('div.ask', {}, h('small', {}, `Party of ${n} · budget $${this.g.b}`), h('p', {}, `“We ${W[1]}.”`), h('u', {}, (this.bar = h('i'))));
    this.ui.hud.append(this.node);
  }
  controls() {
    return {
      choices: this.Z.map((z, i) => ({
        icon: ['🎈', '🏟️', '⭐', '👨‍👩‍👧'][i],
        label: z.n,
        sub: `$${z.p} · ${this.left[i]} left`,
        on: this.sel === i,
        off: this.left[i] <= 0,
      })),
      slots: { shoot: 'Sell seats', pass: 'View from seat' },
    };
  }
  choice(i) {
    if (i < 4) {
      this.sel = i;
      this.look();
      this.vt = 0;
      this.au.click();
    }
  }
  down(s) {
    if (s === 'pass') {
      this.vt = 2.6;
    }
    if (s === 'shoot' && this.g) {
      const g = this.g,
        z = this.Z[this.sel],
        c = z.p * g.n;
      if (c > g.b) return this.miss('Over their budget');
      if (this.left[this.sel] < g.n) return this.miss('Not enough seats together');
      this.left[this.sel] -= g.n;
      this.rev += c;
      if (this.sel === g.z) this.hit(`Sold ${g.n} · $${c}`, 14);
      else {
        this.good += 0.5;
        this.pts += 4;
        this.ui.toast('Sold, but not what they pictured', '');
        this.au.cash();
      }
      this.nx();
    }
  }
  update(dt) {
    this.vt -= dt;
    const g = this.g;
    g.p -= (dt / 16) * [0.75, 1, 1.25][this.app.opt.level];
    this.bar.style.width = g.p * 100 + '%';
    this.bar.className = g.p < 0.3 ? 'low' : '';
    if (g.p < 0) {
      this.miss('They left the window');
      this.nx();
    }
  }
  camera(dt) {
    const t = this.t,
      q = this.seat,
      a = Math.atan2(q.x, q.z) + Math.PI + Math.sin(t * 0.1) * 0.3 + this.app.orbit.x;
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      pose: this.vt > 0 ? this.pv : [[Math.sin(a) * 14, 8.4 * this.app.zoom, Math.cos(a) * 10], [q.x * 0.75, q.y * 0.75, q.z * 0.75], 50, 2.4],
    });
  }
  end() {
    this.node?.remove();
    this.m.arena.highlight(null);
    this.ui.pinSet([]);
    this.app.poseClear();
    this.good = Math.round(this.good);
  }
  status() {
    return `$${this.rev}`;
  }
  result() {
    return {
      grade: this.grade(),
      lines: [
        ['Groups seated', this.good],
        ['Lost', this.bad],
        ['Gate revenue', '$' + this.rev],
      ],
    };
  }
}
class GateShift extends Shift {
  setup() {
    this.title = 'Gate screening';
    this.goal = 'Check ticket, bag and body language, then respond.';
    this.target = 12;
    this.venue(new Gate(this.app.sel.home, this.m.arena.color));
    this.q = [];
    this.seed = Math.floor(Math.random() * 60);
    for (let i = 0; i < 4; i++) this.add();
  }
  add() {
    const a = npc(this.seed++),
      i = this.q.length;
    a.at(i % 2 ? 0.4 : -0.4, -9 - i, 0);
    this.v.actor(a);
    this.q.push(a);
    this.mv();
  }
  mv() {
    this.q.forEach((a, i) => a.go([[0, -2.35 - i * 1.25]], 1.8, q => (q.yaw = 0)));
  }
  case() {
    const r = Math.random(),
      N = [{ e: '📱' }, { e: '🔑' }, { e: '🧥' }, { e: '👛' }, { e: '🎫' }, { e: '🧢' }],
      it = shuffle(N).slice(0, 2 + (Math.random() < 0.5 ? 1 : 0)),
      s = `SEC ${101 + Math.floor(Math.random() * 24)}  ROW ${1 + Math.floor(Math.random() * 14)}`,
      c = { ticket: 'VALID', seat: s, items: it, k: 0 };
    if (r < 0.36) return c;
    if (r < 0.6) {
      it[0] = { e: pickOne(['✂️', '🍾', '🔧', '🥁']), bad: 1 };
      return { ...c, k: 1, say: null };
    }
    if (r < 0.8) return { ...c, ticket: pickOne(['USED', 'WRONG DATE', 'NOT FOUND']), k: 2 };
    return { ...c, k: 3, say: pickOne(['I can’t find my kids', 'Which way to the ramp?', 'I feel a bit dizzy', 'I lost my wallet inside']) };
  }
  controls() {
    return {
      choices: [
        ['✅', 'Welcome in'],
        ['🔎', 'Inspect bag'],
        ['🎟️', 'Ticket desk'],
        ['🤝', 'Guest assist'],
      ].map(([icon, label]) => ({ icon, label })),
    };
  }
  choice(i) {
    const c = this.c;
    if (!c || i > 3) return;
    const a = this.q.shift();
    this.c = null;
    this.v.screens(null);
    this.ui.pinSet([]);
    this.v.guard.play(['clap', 'wand', 'point', 'talk'][i]);
    if (i === c.k)
      this.hit(['Enjoy the game!', 'Item checked in at the desk', 'Sent to the box office', 'Help is on the way'][i], 9 + Math.round(c.p * 7));
    else this.miss(['All clear: that one could walk in', 'There was a flagged item', 'Look at the ticket screen', 'They needed help'][c.k]);
    a.a.stop();
    a.go(
      i === 2
        ? [
            [-1.4, -3],
            [-6, -6],
          ]
        : [
            [0, 1.4],
            [i === 3 ? -3 : 3, 5],
          ],
      2.4,
      q => this.v?.drop(q),
    );
    this.add();
  }
  update(dt) {
    const a = this.q[0];
    if (!this.c && a && !a.path.length && a.root.position.z > -2.7) {
      this.c = { ...this.case(), p: 1 };
      this.v.screens(this.c);
      const n = [
        h('span', {}, this.c.say ? `“${this.c.say}”` : pickOne(['“Evening!”', '“Big game tonight.”', '“Let’s go!”'])),
        h('u', {}, (this.bar = h('i'))),
      ];
      this.ui.pinSet([{ pos: () => V.copy(a.root.position).setY(2.12), node: h('div.order', {}, n) }]);
      if (this.c.say) a.play('talk');
      this.au.tone(this.c.k ? 330 : 880, 0.12, { v: 0.1 });
    }
    const c = this.c;
    if (c) {
      c.p -= (dt / 11) * [0.75, 1, 1.25][this.app.opt.level];
      this.bar.style.width = c.p * 100 + '%';
      this.bar.className = c.p < 0.3 ? 'low' : '';
      if (c.p < 0) {
        this.miss('The line is backing up');
        c.p = 0.6;
      }
    }
  }
  camera(dt) {
    this.venueCam(dt);
  }
  status() {
    return `${this.good} through`;
  }
  end() {
    this.v = null;
    this.ui.pinSet([]);
  }
}
class Dispatch extends Shift {
  // security patrol, safe exit and operations share one 3D bowl board
  constructor(app, key, ops) {
    super(app, key);
    this.ops = ops;
  }
  setup() {
    const post = this.key === 'post',
      A = this.m.arena;
    this.title = this.ops
      ? { pre: 'Building open', half: 'Halftime turnover', post: 'Clean-up' }[this.key] || 'Control room'
      : post
        ? 'Safe exit'
        : 'Aisle patrol';
    this.goal = this.ops ? 'Send crews before a backlog spills over.' : 'Tap an incident, send the right team.';
    this.target = this.ops ? 14 : 10;
    if (!this.live) this.app.poseIdle();
    if (post) A.setFill(0.35);
    this.cr = [];
    if (this.ops) {
      this.D = [
        ['🍔', 'Food service', [17, 6.6, 6]],
        ['🚗', 'Parking', [-17, 1, 13]],
        ['🎟️', 'Ticketing', [-17, 6.6, -6]],
        ['🧹', 'Guest services', [6, 4, -14]],
      ].map(([i, n, p]) => ({
        i,
        n,
        p: new T.Vector3(...p),
        b: 0.2 + Math.random() * 0.3,
        r: { pre: [0.8, 1.5, 1.4, 0.8], half: [1.8, 0.3, 0.4, 1.6], post: [0.7, 1.7, 0.2, 1.7] }[this.key]?.[(this.idx ??= 0)] ?? 1,
      }));
      const R = { pre: [0.8, 1.4, 1.4, 0.8], half: [1.8, 0.3, 0.4, 1.6], post: [0.6, 1.7, 0.2, 1.7] }[this.key] || [1.1, 0.5, 0.6, 1.1];
      this.D.forEach((d, i) => (d.r = R[i]));
      this.bars = this.D.map(() => h('i'));
      this.ui.pinSet(
        this.D.map((d, i) => ({
          pos: d.p,
          node: h(
            'button.order.tag',
            { type: 'button', tabindex: '-1', onclick: () => this.choice(i) },
            h('span', {}, d.i + ' ' + d.n),
            h('u', {}, this.bars[i]),
          ),
        })),
      );
    } else {
      this.inc = [];
      this.it = 0.5;
    }
    const n = this.ops ? 3 : 4;
    for (let i = 0; i < n; i++) {
      const m = new T.Group(),
        c = this.ops ? 0x5ec8ff : [0x5ec8ff, 0xffd34d, 0x7dffb0, 0xff8a5a][i],
        b = new T.Mesh(new T.SphereGeometry(0.38, 24, 16), new T.MeshBasicMaterial({ color: c }));
      b.material.color.multiplyScalar(1.7);
      const r = new T.Mesh(
        new T.CylinderGeometry(0.06, 0.6, 2.4, 20, 1, true),
        new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.3, depthWrite: false, side: T.DoubleSide }),
      );
      r.position.y = -1.2;
      m.add(b, r);
      m.position.set(-3 + i * 2, 2.4, 9.6);
      this.m.group.add(m);
      this.cr.push({ m, home: m.position.clone(), st: 0, tgt: null });
    }
  }
  controls() {
    return this.ops
      ? { choices: this.D.map((d, i) => ({ icon: d.i, label: d.n, sub: Math.round(d.b * 100) + '%' })), slots: {} }
      : {
          choices: [
            ['👮', 'Officer'],
            ['🧹', 'Clean-up'],
            ['🤝', 'Guest assist'],
            ['🩹', 'Medical'],
          ].map(([icon, label], i) => ({ icon, label, off: this.cr[i].st > 0 })),
        };
  }
  spawn() {
    const K = [
        ['🗣️', 'Seat dispute', 0],
        ['🥤', 'Spill in the aisle', 1],
        ['🧒', 'Lost child', 2],
        ['🤕', 'Fan feels faint', 3],
        ['🚧', 'Blocked stairs', 0],
        ['🍕', 'Slippery step', 1],
        ['🧭', 'Can’t find the exit', 2],
      ],
      k = pickOne(K),
      L = this.m.arena.seats,
      s = L[Math.floor(Math.random() * L.length)];
    if (s.z > 14) s.z;
    this.inc.push({ k, p: new T.Vector3(s.x, s.y + 1.4, s.z), t: 1, bar: h('i') });
    this.cur ??= this.inc[0];
    this.rp();
  }
  rp() {
    this.ui.pinSet(
      this.inc.map(n => ({
        pos: n.p,
        node: h(
          'button.order.tag' + (n === this.cur ? '.sel' : ''),
          {
            type: 'button',
            tabindex: '-1',
            onclick: () => {
              this.cur = n;
              this.rp();
            },
          },
          h('span', {}, n.k[0] + ' ' + (n === this.cur ? n.k[1] : '')),
          h('u', {}, n.bar),
        ),
      })),
    );
  }
  choice(i) {
    if (this.ops) {
      const d = this.D[i],
        c = this.cr.find(c => !c.st);
      if (!d) return;
      if (!c) return this.ui.toast('All crews are out', '');
      c.st = 1;
      c.tgt = d;
      c.pos = d.p;
      this.au.click();
      if (d.b > 0.55) this.hit('Crew on the way to ' + d.n.toLowerCase());
      else if (d.b < 0.2) {
        this.miss('Nothing to fix there yet');
      } else {
        this.good++;
        this.pts += 6;
      }
    } else {
      const n = this.cur,
        c = this.cr[i];
      if (!n || !c || c.st) return;
      if (n.k[2] !== i) return this.miss('Not the right team for that');
      c.st = 1;
      c.tgt = n;
      c.pos = n.p;
      n.done = 1;
      this.hit(n.k[1] + ' handled', 8 + Math.round(n.t * 8));
      this.inc = this.inc.filter(q => q !== n);
      this.cur = this.inc[0] || null;
      this.rp();
    }
  }
  down(s) {
    if (!this.ops && s === 'pass' && this.inc.length) {
      this.cur = this.inc[(this.inc.indexOf(this.cur) + 1) % this.inc.length];
      this.rp();
    }
  }
  update(dt) {
    for (const c of this.cr) {
      const t = c.st === 1 ? c.pos : c.st === 2 ? c.pos : c.home,
        d = V.subVectors(t, c.m.position),
        L = d.length();
      if (c.st === 2) {
        c.w -= dt;
        if (this.ops) c.tgt.b = Math.max(0, c.tgt.b - dt * 0.3);
        if (c.w < 0) c.st = 3;
      } else if (L > 0.3) c.m.position.addScaledVector(d, Math.min(1, (dt * 11) / L));
      else if (c.st === 1) {
        c.st = 2;
        c.w = 1.8;
      } else if (c.st === 3) c.st = 0;
    }
    const k = [0.8, 1, 1.25][this.app.opt.level];
    if (this.ops)
      this.D.forEach((d, i) => {
        d.b += dt * 0.028 * d.r * k * (0.6 + 0.8 * Math.abs(Math.sin(this.t * 0.13 + i * 2)));
        this.bars[i].style.width = clamp(d.b) * 100 + '%';
        this.bars[i].className = d.b > 0.7 ? 'low' : '';
        if (d.b >= 1) {
          d.b = 0.55;
          this.miss(d.n + ' overflowed');
        }
      });
    else {
      this.it -= dt;
      if (this.it < 0 && this.inc.length < 4) {
        this.spawn();
        this.it = 4.6 / k - Math.min(1.6, this.good * 0.1);
      }
      for (const n of [...this.inc]) {
        n.t -= (dt / 14) * k;
        n.bar.style.width = n.t * 100 + '%';
        n.bar.className = n.t < 0.3 ? 'low' : '';
        if (n.t < 0) {
          this.inc = this.inc.filter(q => q !== n);
          if (this.cur === n) this.cur = this.inc[0] || null;
          this.miss(n.k[1] + ' went unanswered');
          this.rp();
        }
      }
    }
  }
  camera(dt) {
    const a = this.t * 0.035 + this.app.orbit.x,
      z = this.app.zoom;
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      pose: [[Math.sin(a) * 21 * z, 24 * z, Math.cos(a) * 27 * z], [0, 2, 0], 52, 3],
    });
  }
  end() {
    this.cr.forEach(c => c.m.removeFromParent());
    this.ui.pinSet([]);
    this.app.poseClear();
    if (this.key === 'post') this.m.arena.setFill(this.app.day.fill);
  }
}

// ================= FRONT OFFICE =======================================================
function gmDesk(app, key) {
  const sim = app.sim,
    S = sim.S,
    d = S.score[0] - S.score[1],
    day = app.day,
    en = k => () => sim.bench[0].forEach(b => (b.energy = Math.min(1, b.energy + k))),
    crowd = k => () => {
      day.crowd = (day.crowd || 0) + k;
      app.match.arena.cheer(0.8, 2);
    },
    star = app.rosters[app.sel.mine][0].name,
    A = (t, sub, cost, v, fx, r) => ({ t, sub: `$${cost}k · ${sub}`, cost, v, fx, r });
  const D = {
    pre: [
      {
        q: 'Doors open in an hour. Where does the first spend go?',
        a: [
          A('Recovery & hydration', 'Fresher legs all night', 40, 9, en(0.1), 'Training staff approves'),
          A('Giveaway towels', 'Louder crowd', 30, 8, crowd(0.2), 'The bowl looks great'),
          A('Hold the money', 'Keep options open', 0, 5),
        ],
      },
      {
        q: `${star} wants a private chef on the road.`,
        a: [
          A('Agree', 'Happy star', 25, 7, () => sim.shift(0, 0.1)),
          A('Team-wide chef', 'Everyone eats well', 45, 9, en(0.06), 'Locker room loves it'),
          A('Not tonight', 'He’ll live', 0, 4),
        ],
      },
      {
        q: 'Walk-up sales are slow in the upper bowl.',
        a: [
          A(
            'Two-for-one offer',
            'More bodies',
            20,
            9,
            () => {
              day.fill = Math.min(1, day.fill + 0.1);
              app.match.arena.setFill(day.fill);
            },
            'Line at the box office',
          ),
          A('Send street team', 'Some bodies', 10, 7, () => {
            day.fill = Math.min(1, day.fill + 0.05);
            app.match.arena.setFill(day.fill);
          }),
          A('Leave it', 'Risk empty seats', 0, 3),
        ],
      },
    ],
    half: [
      {
        q: `Halftime, ${d >= 0 ? 'up' : 'down'} ${Math.abs(d)}. Sponsors want longer ads.`,
        a: [
          A('Sell one extra spot', 'Earns, dulls crowd', 0, 6, crowd(-0.05), 'Budget boosted'),
          A('Refuse', 'Keep the energy', 0, 8, crowd(0.05)),
          A('Fan contest instead', 'Win-win', 15, 9, crowd(0.15), 'Half-court heave, huge noise'),
        ],
      },
      {
        q: 'Medical asks for extra courtside ice and staff.',
        a: [
          A('Approve in full', 'Players recover', 30, 9, en(0.1)),
          A('Approve half', 'Partial help', 15, 7, en(0.05)),
          A('Decline', 'Save money', 0, 2),
        ],
      },
    ],
    live1: [
      {
        q: 'A scout says their bench can’t guard cutters.',
        a: [
          A('Text the coach', 'Offence leans on cuts', 0, 9, () => (sim.o.play = 'cut'), 'Coach nods at the suite'),
          A('Commission a full report', 'Better, later', 20, 6),
          A('Stay out of it', 'Trust the staff', 0, 6),
        ],
      },
      {
        q: 'The air handling is struggling. The crowd is warm.',
        a: [
          A('Emergency repair', 'Comfort fixed', 30, 8, crowd(0.1)),
          A('Free water', 'Goodwill', 12, 9, crowd(0.12)),
          A('Ignore', 'Complaints', 0, 2, crowd(-0.1)),
        ],
      },
    ],
    live2: [
      {
        q: d < 0 ? 'We need a spark for the fourth.' : 'Let’s close this out.',
        a: [
          A('Light show at the break', 'Crowd erupts', 25, 9, crowd(0.25)),
          A('Bonus for the bench', 'Energy', 30, 8, en(0.08)),
          A('Sit tight', 'No spend', 0, 5),
        ],
      },
      {
        q: 'A rival GM calls about a trade, mid-game.',
        a: [A('Call me tomorrow', 'Focus', 0, 9), A('Talk now', 'Distracting', 0, 4), A('Send the assistant GM', 'Delegate', 5, 8)],
      },
    ],
    post: [
      {
        q: `Final: ${S.score[0]}–${S.score[1]}. The owner is on the phone.`,
        a: [A('Give the credit away', 'Players and coach', 0, 9), A('Promise a title', 'Bold', 0, 5), A('Ask for more budget', 'Honest', 0, 6)],
      },
      {
        q: 'Free agency opens soon. What does this roster need?',
        a: [A('Shooting', 'Spacing', 0, 8), A('Rim protection', 'Defence', 0, 8), A('Keep continuity', 'Chemistry', 0, 8)],
      },
      {
        q: 'Community night proposal: free tickets for local schools.',
        a: [
          A('Fund it', 'City pride', 20, 10, null, 'Easiest yes of the year'),
          A('Match a sponsor', 'Shared cost', 10, 9),
          A('Not this season', 'Save money', 0, 3),
        ],
      },
    ],
  }[key];
  day.budget ??= 160;
  return new Cards(app, key, {
    title: 'The suite',
    goal: 'One budget for the whole night. Spend where it counts.',
    who: 'Chief of staff',
    deck: D,
    budget: day.budget,
    make() {
      if (!this.live) this.app.poseIdle();
      const g = (this.g = new T.Group()),
        y = 6;
      const add = (geo, m, x, yy, z) => {
        const o = new T.Mesh(geo, m);
        o.position.set(x, yy, z);
        g.add(o);
        o.castShadow = true;
        return o;
      };
      add(rbox(9, 0.12, 5, 0.04), M(0x3a2c22, 0.5), 0, -0.06, 2.2);
      add(rbox(9, 0.06, 0.08, 0.02), M(0xc9ced6, 0.2, 0.9), 0, 1.02, -0.2);
      add(rbox(9, 0.95, 0.03, 0.01), M(0xbfe3ff, 0.05, 0, { transparent: true, opacity: 0.14 }), 0, 0.5, -0.2);
      add(rbox(1.8, 0.1, 0.7, 0.03), M(0x5a4030, 0.4), 1.5, 0.92, 0.8);
      add(rbox(0.1, 0.9, 0.5, 0.02), M(0x2a2018, 0.5), 2.2, 0.45, 0.8);
      add(rbox(0.1, 0.9, 0.5, 0.02), M(0x2a2018, 0.5), 0.8, 0.45, 0.8);
      add(rbox(0.4, 0.02, 0.28, 0.01), M(0x10151c, 0.2), 1.4, 0.985, 0.8);
      g.position.set(0, y, 14.4);
      this.m.group.add(g);
      this.star = new Actor(coachSpec(1, 0x20304a));
      this.star.at(-0.95, 15.3, 0.35, y);
      this.m.group.add(this.star.root);
    },
    pose: t => {
      const b = app.match.ball.position;
      return [[0.85 + Math.sin(t * 0.2) * 0.15, 7.75, 17.7], [lerp(-0.35, b.x, 0.06), 6.55, 12.6], 52, 3];
    },
    done() {
      this.star.dispose();
      this.g.removeFromParent();
      day.budget = this.budget;
      this.app.poseClear();
    },
  });
}
{
  const u = Cards.prototype.update;
  Cards.prototype.update = function (dt) {
    if (!this.v && this.star && !this.star.locked) this.star.update(dt);
    u.call(this, dt);
  };
}

class SeatPick extends Shift {
  // fan, pre-game
  get dur() {
    return 0;
  }
  setup() {
    this.title = 'Find your seat';
    this.goal = 'Pick where you’ll watch from.';
    this.app.poseWarmup();
    this.sel = 1;
  }
  controls() {
    return {
      choices: [
        ['⭐', 'Courtside', 'Inches away'],
        ['🏟️', 'Lower bowl', 'Best all round'],
        ['🎈', 'Upper bowl', 'See it all'],
      ].map(([icon, label, sub], i) => ({ icon, label, sub, on: this.sel === i })),
      slots: { shoot: 'Sit here', pass: 'Make picks' },
    };
  }
  choice(i) {
    if (i < 3) {
      this.sel = i;
      this.au.click();
    }
  }
  down(s) {
    if (s === 'pass') this.app.predictions();
    if (s === 'shoot') {
      this.app.day.seat = ['court', 'lower', 'upper'][this.sel];
      this.good = 1;
      this.fin = true;
    }
  }
  camera(dt) {
    const [x, y, z] = [
        [2.2, 1.45, 10.1],
        [2.2, 4.2, 15.6],
        [1.6, 13.6, 27.4],
      ][this.sel],
      o = this.app.orbit;
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      pose: [[x, y, z], [Math.sin(this.t * 0.2) * 3 - o.x * 12, 1 + o.y * 6, 0], [60, 48, 34][this.sel], 2.4],
    });
  }
  end() {
    this.app.poseClear();
    this.app.day.seat ??= 'lower';
  }
  result() {
    return { grade: 85, lines: [['Seat', { court: 'Courtside', lower: 'Lower bowl', upper: 'Upper bowl' }[this.app.day.seat || 'lower']]] };
  }
}
export class Watch extends Shift {
  // spectator fallback: free camera on the live game
  setup() {
    this.title = 'Watching';
    this.goal = 'Free camera. Your next shift is coming.';
  }
  controls() {
    return { slots: { camera: 'Camera' } };
  }
  camera(dt) {
    this.m.camera(this.app.stage.camera, dt, this.sim);
  }
  result() {
    return null;
  }
}
// Optional interview, open to every job before the game and after it.
export function press(app, key) {
  const role = app.day.role,
    post = key !== 'pre';
  if (post && ['player', 'coach'].includes(role)) return interview(app, key, role === 'coach');
  const [qs, reps] = PRESS[role],
    Q = (q, ...a) => ({
      q,
      who: pickOne(['City Courier', 'Hoop City Radio', 'The Baseline', 'Channel 8 Sports', 'Fast Break Weekly']),
      a: shuffle(a.map(([t, v, r, act]) => ({ t, v, r, act }))),
    }),
    S = app.sim.S,
    win = S.score[0] > S.score[1],
    mine = (app.day.reports || []).filter(x => x.role === role),
    g = mine.length ? mine.reduce((a, x) => a + x.grade, 0) / mine.length : null;
  const deck = [
    Q(qs[post ? 1 : 0], [reps[0], 10, 'Clear and professional'], [reps[1], 5, 'They will quote that'], [reps[2], 2, 'Awkward silence', 'fold']),
    post
      ? Q(
          g == null ? 'How do you rate the night overall?' : g > 75 ? 'Strong night for you. What is next?' : 'A tough night at work. What changes?',
          ['“A few things to tidy up, then go again.”', 10, 'Honest answer'],
          ['“Ask my supervisor.”', 3, 'Not very helpful'],
          ['“The team around me did the work.”', 8, 'Generous'],
        )
      : Q(
          `${city(app.sel.opp)} are in town. How does the building feel?`,
          ['“Loud already. That helps everyone.”', 9, 'Nice colour for the preview'],
          ['“They won’t enjoy it here.”', 6, 'Spicy'],
          ['“Same as any other day.”', 4, 'Flat'],
        ),
    post
      ? Q(
          win ? 'And the result?' : 'Any words after that result?',
          [win ? '“Great for the city.”' : '“We’ll be back.”', 9, 'Good line'],
          ['“I didn’t see the score.”', 3, 'Really?'],
          ['“Credit to both teams.”', 8, 'Gracious'],
        )
      : null,
  ].filter(Boolean);
  return new Cards(app, key, {
    title: post ? 'Post-game press' : 'Pre-game press',
    goal: 'Answer like a pro. Tone matters.',
    who: 'Press',
    deck,
    make() {
      const K = this.m.kits[0];
      this.star =
        role === 'coach'
          ? new Actor(coachSpec(0, 0x1d2533))
          : role === 'referee'
            ? new Actor(refSpec(0))
            : ['player', 'practice'].includes(role)
              ? new Actor(userLook(app))
              : npc(Object.keys(PRESS).indexOf(role) * 7 + 3, { top: this.m.arena.color });
      this.venue(new Press(app.sel.mine, K.court, this.star));
    },
  });
}
const SHOW = {
  dj: { pre: ['Intro set', 'house', 118, 'WELCOME'], half: ['Halftime set', 'hype', 112, 'HALFTIME'] },
  mascot: { pre: ['Welcome show', 'hype', 108, 'HERE COMES HOOPY'], half: ['Halftime show', 'house', 120, 'HALFTIME SHOW'] },
  fan: { half: ['Fan cam', 'house', 116, 'FAN CAM'], post: ['Post-game party', 'hype', 112, 'THANK YOU FANS'] },
};
export function makeShift(app, role, key) {
  const live = key.startsWith('live');
  switch (role) {
    case 'player':
      return live ? new PlayerLive(app, key) : key === 'pre' ? new PlayerPre(app, key) : interview(app, key, false);
    case 'coach':
      return live ? new CoachLive(app, key) : key === 'post' ? interview(app, key, true) : coachPlan(app, key, key === 'half');
    case 'referee':
      return live ? new RefLive(app, key) : crewReport(app, key);
    case 'practice':
      return new Practice(app, key);
    case 'fan':
      if (live) return new FanLive(app, key);
      if (key === 'pre') return new SeatPick(app, key);
      break;
    case 'dj':
      if (live) return new DJLive(app, key);
      break;
    case 'mascot':
      if (live) return new MascotLive(app, key);
      break;
    case 'broadcaster':
      return live ? new Director(app, key) : studio(app, key);
    case 'concessions':
      return new Concessions(app, key);
    case 'parking':
      return key === 'post' ? new ParkingOut(app, key) : new ParkingIn(app, key);
    case 'store':
      return new Store(app, key);
    case 'tickets':
      return new Tickets(app, key);
    case 'security':
      return key === 'pre' ? new GateShift(app, key) : new Dispatch(app, key, false);
    case 'gm':
      return gmDesk(app, key);
    case 'operations':
      return new Dispatch(app, key, true);
  }
  const [title, style, bpm, bigText] = SHOW[role][key];
  return new RhythmShow(app, key, {
    who: role,
    title,
    style,
    bpm,
    bigText,
    goal: 'Hit the pads on the beat.',
    labels:
      role === 'dj'
        ? [
            ['🥁', 'Kick'],
            ['👏', 'Snare'],
            ['🎹', 'Keys'],
            ['🚀', 'Riser'],
          ]
        : [
            ['👋', 'Wave'],
            ['🕺', 'Dance'],
            ['🙌', role === 'fan' ? 'Hands up' : 'High-five'],
            ['💪', 'Pose'],
          ],
  });
}
function crewReport(app, key) {
  const c = app.day.calls || [[0, 0]],
    g = c.reduce((a, x) => a + x[0], 0),
    b = c.reduce((a, x) => a + x[1], 0),
    A = (t, v, r) => ({ t, v, r });
  return new Cards(app, key, {
    title: 'Crew report',
    goal: 'File the report. Honesty counts.',
    who: 'League office',
    deck: [
      {
        q: `You made ${g} correct calls and ${b} mistakes. How do you grade the crew?`,
        a: [A(g > b * 2 ? 'Strong night' : 'Room to improve', 10, 'Accurate self-assessment'), A('Flawless', b ? 3 : 9), A('Rough', g > b ? 4 : 8)],
      },
      {
        q: 'A coach is waiting in the hallway, unhappy.',
        a: [A('Listen, stay calm', 10, 'Handled'), A('Walk past', 6), A('Argue it out', 2, 'That gets written up')],
      },
      { q: 'What goes in the training notes?', a: [A('Positioning on drives', 9), A('Communication with crew', 9), A('Nothing', 2)] },
    ],
    make() {
      this.star = new Actor({ ...npcSpec(1), stripe: 1, top: 0xffffff, bottom: 0x121317, cache: 'ref0b' });
      this.venue(new Press(app.sel.home, app.match.arena.color, this.star));
    },
  });
}
function studio(app, key) {
  const S = app.sim.S,
    b = app.sim.potg(),
    A = (t, sub, v, r) => ({ t, sub, v, r }),
    me = abbr(app.sel.home),
    aw = abbr(app.sel.away),
    D = {
      pre: [
        {
          q: 'Ten seconds to air. How do we open?',
          a: [A('Arena flyover', 'Scale and noise', 10, 'Goosebumps'), A('Straight to desk', 'Safe', 6), A('Cold stats board', 'Dry', 4)],
        },
        {
          q: `${me} against ${aw}. What is the story?`,
          a: [
            A(
              'The star matchup',
              `${app.rosters[app.sel.home][0].name.split(' ').pop()} v ${app.rosters[app.sel.away][0].name.split(' ').pop()}`,
              10,
            ),
            A('League standings', 'Context', 6),
            A('Ticket prices', 'Hm', 2),
          ],
        },
        {
          q: 'Sideline reporter has 30 seconds. Who do they grab?',
          a: [A('The home coach', 'Game plan', 9), A('A superfan', 'Colour', 8), A('Nobody', 'Dead air', 2)],
        },
      ],
      half: [
        {
          q: `Halftime: ${S.score[0]}–${S.score[1]}. Lead package?`,
          a: [
            A(`${b.p.name}’s half`, `${b.pts} points`, 10, 'Edit bay had it ready'),
            A('Full box score', 'Numbers', 5),
            A('Commercials', 'Pays bills', 3),
          ],
        },
        {
          q: 'The analyst wants the touchscreen.',
          a: [A('Break down one play', 'Teach the viewer', 10), A('Let them ramble', 'Fun, long', 5), A('Skip it', 'Stay on time', 6)],
        },
      ],
      post: [
        {
          q: `Final. First shot of the wrap?`,
          a: [A('The celebration', 'Emotion first', 10), A('Desk two-shot', 'Clean', 6), A('Empty seats', 'Bleak', 2)],
        },
        {
          q: 'Player of the game graphic goes to…',
          a: [A(b.p.name, `${b.pts} pts, ${b.reb} reb`, 10, 'The numbers agree'), A('The mascot', 'Cute', 4), A('Bench unit', 'Unusual', 5)],
        },
        {
          q: 'Last word before credits.',
          a: [A('Tease the rematch', 'Keep them hooked', 9), A('Thank the crew', 'Classy', 9), A('Run long', 'Over time', 3)],
        },
      ],
    }[key];
  return new Cards(app, key, {
    title: { pre: 'Open the show', half: 'Studio segment', post: 'Wrap show' }[key],
    goal: 'Produce the segment.',
    who: 'Director',
    deck: D,
    make() {
      this.star = new Actor({ ...npcSpec(4), cache: 'anchor', top: app.match.arena.color, headset: 1 });
      this.venue(new Press(app.sel.home, app.match.arena.color, this.star));
    },
  });
}
