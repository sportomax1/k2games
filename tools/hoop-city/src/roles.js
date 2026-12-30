// Every job in the building. A shift is one phase of one job: it owns its
// camera, prompts and scoring, and reports a 0-100 grade when it ends.
import { Beat, AisleRun, Vendor, Owner, MeetGreet, Memories, March } from './jobs-roam.js';
import { Maintenance, CFO, Intern } from './jobs-build.js';
import * as T from 'three';
import { h } from './ui.js';
import { teams, abbr, nick, city, look } from './data.js';
import { Gym, Press, M, rbox } from './venues.js';
import { Actor, npc, npcSpec, mascot, coachSpec, refSpec } from './people.js';
import { Human } from './human.js';
import { Animator, clamp, lerp } from './anim.js';
import { C } from './sim.js';
import { BallFX, HEAT, heat, nextRun } from './ballfx.js';
import { PRESS } from './content.js';
import { Cheer, BandLive, shows, CHEER_PADS, BAND_PADS } from './jobs-squad.js';
import { ParkingIn, ParkingOut, GateShift, Patrol, Usher, BoxOffice, ControlRoom, FloorCrew } from './jobs-crew.js';
import { Concessions } from './jobs-stand.js';
import { Store } from './jobs-store.js';
import { Marketing } from './jobs-promo.js';
import { Couch } from './jobs-home.js';
import { FanPre, halfCourt, DJLive, MascotLive, Trampoline, CamOp, Studio, Stars, Rounds } from './jobs-show.js';
import { Recovery, Autographs, Board, Handshakes, RefCheck, ReplayRoom } from './jobs-court.js';
import { keyName } from './input.js';
import { Phone, PHONE_APPS } from './phone.js';
import { ClockTest, ClockLive, StatsLive, JumboLive, TapeLive } from './jobs-table.js';
import { Photo } from './jobs-media.js';
import { Runner, Assist, Hype } from './jobs-team.js';
import { Sing } from './jobs-sing.js';
import { Shift, V, pickOne, shuffle, wrap, userLook } from './shift.js';

const W = new T.Vector3();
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
export class PlayerLive extends Shift {
  setup() {
    this.title =
      this.app.day.two === 'versus' ? 'Head to head' : this.app.day.two ? 'Same team' : this.sim.lock != null ? 'Play as one' : 'Play the team';
    this.sim.user.on = true;
    this.ring = true;
    this.s0 = this.sim.box(0);
    this.quality = [];
    this.perfect = 0;
    this.sim.seat();
    this.me0 = this.sim.lock != null ? this.S.lineup[0][this.sim.lock] : null;
    if (!this.app.opt.tips && !this.app.day.two && !this.app.day.event) this.tips = new Tips(this);
  }
  controls() {
    const S = this.S,
      o = S.poss === 0,
      lock = this.sim.lock,
      mine = S.ball.owner === S.active,
      ft = S.phase === 'ft' && S.pl[S.ft.p].t === 0 && (lock == null || lock === S.ft.p);
    return {
      stick: true,
      slots: ft
        ? { shoot: 'Shoot' }
        : S.phase === 'tip'
          ? { shoot: 'Jump' }
          : o && lock != null && !mine && S.phase === 'live'
            ? { pass: 'Call for ball', timeout: 'Tactics' }
            : o
              ? { shoot: 'Shoot', pass: 'Pass', steal: 'Fake', skill: 'Skill', timeout: 'Tactics' }
              : { shoot: 'Block', ...(lock == null ? { pass: 'Switch' } : {}), steal: 'Steal', skill: 'Contest', timeout: 'Tactics' },
      choices:
        this.app.opt.chips && (lock == null || (mine && o))
          ? S.pl
              .slice(0, 5)
              .map((p, i) => ({ icon: '#' + this.sim.info(p).number, label: this.sim.info(p).name.split(' ').pop(), on: S.active === i }))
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
    if (e.k === 'covered') this.ui.toast('You were covered: get open and call again');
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
        ...(this.sim.lock != null && this.me0 != null
          ? (() => {
              const a = b.find(x => x.i === this.me0),
                z = this.s0.find(x => x.i === this.me0);
              return [[a.p.name, `${a.pts - z.pts} pts, ${a.reb - z.reb} reb, ${a.ast - z.ast} ast`]];
            })()
          : []),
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
      [
        'pass',
        this.s.sim.lock != null ? `Tap ${k('pass')} to pass, or to call for the ball` : `Tap ${k('pass')} to pass. On defense it switches player`,
      ],
      ['shoot', `Hold ${k('shoot')}, let go when the bar is in the green`],
      ['steal', `On defense, get close and tap ${k('steal')} to steal`],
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
      stick: true,
      slots: { shoot: this.who ? `${this.who.icon} ${this.who.t} ${this.who.n}` : 'Fire up the bench', pass: 'Board', timeout: 'Timeout' },
      choices: [
        { icon: '🛡️', label: N[o.defense], sub: 'Defense' },
        { icon: '🔥', label: N[o.pressure], sub: 'Pressure' },
        { icon: '📐', label: o.play === 'normal' ? 'Balanced' : N[o.play], sub: 'Offense' },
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
      const w = this.who;
      if (w) {
        // One player, face to face from the sideline.
        this.cd = 3;
        this.c.play(w.k === 'cold' ? 'clap' : w.k === 'tired' ? 'point' : 'yell', { hold: 0.8 });
        const b = this.sim.bench[0][w.p.r];
        b.energy = Math.min(1, b.energy + 0.1);
        this.sim.shift(0, 0.035);
        this.told[w.p.r] = this.t;
        this.hit({ cold: `${w.n} shakes it off`, tired: `${w.n} digs in`, talk: `${w.n} locks in` }[w.k], 8);
        return;
      }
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
    // The camera looks out from behind the bench, so right on the stick is -x.
    const I = this.app.input,
      mv = -I.move.x,
      p = c.root.position;
    this.told ??= {};
    if (Math.abs(mv) > 0.2) {
      const v = mv * (I.sprint ? 5 : 3.4);
      c.go([[clamp(p.x + v * 0.4, -12.5, 12.5), -8.25]], Math.abs(v));
      if (c.a.action) c.a.stop();
    } else {
      c.path = [];
      c.face(this.m.ball.position.x, this.m.ball.position.z);
    }
    // Whoever needs a word and is close enough to hear it.
    this.who = null;
    let best = 6.5;
    if (this.S.phase !== 'timeout')
      for (const q of this.S.pl) {
        if (q.t !== 0 || this.t - (this.told[q.r] ?? -99) < 16) continue;
        const e = this.sim.bench[0][q.r].energy,
          k = this.sim.heat(q) < 0 ? 'cold' : e < 0.55 ? 'tired' : 'talk',
          d = Math.hypot(q.x - p.x, q.z - p.z) + (k === 'talk' ? 2.2 : 0);
        if (d < best) {
          best = d;
          this.who = {
            p: q,
            k,
            n: this.m.rosters[0][q.r].name.split(' ').pop(),
            icon: { cold: '🥶', tired: '😮‍💨', talk: '📣' }[k],
            t: { cold: 'Settle', tired: 'Push', talk: 'Coach' }[k],
          };
        }
      }
    const w = this.who,
      key = w ? w.k + w.p.r : '';
    if (key !== this.wk) {
      this.wk = key;
      this.ui.pinSet(w && w.k !== 'talk' ? [{ pos: () => V.set(w.p.x, 2.5, w.p.z), icon: w.icon, label: w.n, cls: 'hot' }] : []);
    }
  }
  camera(dt) {
    const b = this.m.ball.position,
      c = this.c.root.position,
      S = this.S;
    const hud = S.phase === 'timeout',
      tall = innerWidth / innerHeight < 0.8,
      // On a tall screen, line the camera up behind the coach and toward the ball.
      a = clamp(Math.atan2(b.x - c.x, b.z - c.z + 3), -0.95, 0.95),
      sx = Math.sin(a),
      sz = Math.cos(a);
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      look: 1,
      pose: hud
        ? [[-4.2, 2.7, -4.6], [-7.4, 1.2, -7.9], 46, 3]
        : tall
          ? [[c.x - sx * 4.4 + sz * 0.7, 3.1, c.z - sz * 4.4 - sx * 0.7], [c.x + sx * 5, 0.75, c.z + sz * 5], 60, 5]
          : [[c.x - 1.5, 2.75, -11.1], [lerp(c.x, b.x, 0.72), 1.05, lerp(-6, b.z, 0.8)], 54, 3],
    });
  }
  end() {
    this.c.locked = false;
    this.c.path = [];
    this.sim.coach = false;
    this.ui.pinSet([]);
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
          [w ? '“Defense traveled.”' : '“That’s on me first.”', 10, 'The room nods'],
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
      this.hit(`Good call: ${{ foul: 'foul', travel: 'traveling', '3sec': 'three in the key' }[type]} · ${r.react.toFixed(1)}s`, 14 - r.react * 3);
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
    const D = ['Shooting rack', 'Passing', 'One-on-one defense', 'Free throws'][this.di];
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
    this.goal = 'Match the moment: chant on defense, cheer the makes.';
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
    this.ph = new Phone(this);
  }
  controls() {
    const p = this.ph;
    // With the phone out the buttons drive the phone; a flying shirt always wins.
    if (p.open && !this.shirt) return { stick: true, slots: { shoot: 'Select', pass: 'Put away' }, choices: PHONE_APPS };
    return {
      stick: true,
      slots: this.shirt ? { shoot: 'Jump and catch!' } : { shoot: 'Cheer', pass: 'De-fense', skill: 'Start wave', steal: 'Boo' },
      choices: [{ icon: '📱', label: 'Phone', sub: p.ord?.here ? 'Food is here' : p.new ? `${p.new} new` : this.app.credits() + ' cr' }],
    };
  }
  choice(i) {
    this.ph.open ? this.ph.go(i) : this.ph.toggle(true);
  }
  down(s) {
    if (this.shirt) {
      if (s === 'shoot') {
        const u = this.shirt.t / this.shirt.T;
        if (Math.abs(this.shirt.x - this.pos[0]) > 0.8) this.miss('Out of reach: move along the row');
        else if (Math.abs(u - 0.9) < 0.1) {
          this.hit('You caught the T-shirt!', 25);
          this.lines = [['T-shirts caught', (this.lines[0]?.[1] || 0) + 1]];
        } else this.miss('Just missed it');
        this.endShirt();
      }
      return;
    }
    if (this.ph.open) {
      if (s === 'pass') return this.ph.toggle(false);
      if (s === 'shoot') this.ph.press();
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
    this.ph.event(e);
    if (e.k === 'score') {
      this.lastScore = e.team;
      if (e.team === this.m.homeT) this.react('handsup');
    }
  }
  update(dt) {
    this.cd = (this.cd || 0) - dt;
    // Shuffle along the row.
    this.base ??= [...this.pos];
    this.ph.update(dt);
    this.pos[0] = clamp(this.pos[0] + this.app.input.move.x * dt * 3.2, this.base[0] - 3.4, this.base[0] + 3.4);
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
      s.m.position.set(lerp(-6, s.x, u), lerp(1.8, this.pos[1] + 1.45, u) + Math.sin(u * Math.PI) * 6, lerp(4, this.pos[2] - 0.6, u));
      s.m.rotation.x += dt * 7;
      s.m.rotation.y += dt * 5;
      this.app.meter(s.m.position, Math.abs(s.x - this.pos[0]) < 0.8 ? u : 0, 0.9, 0.1);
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
            : ['Can’t sit down for this one', 'That defense is tight', 'Who’s got the last shot?', 'Best seats I’ve ever had'];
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
    const x0 = this.base[0];
    this.shirt = { m, t: 0, T: 2.6, x: clamp(this.pos[0] + (Math.random() > 0.5 ? 1 : -1) * (1.2 + Math.random() * 1.6), x0 - 3.2, x0 + 3.2) };
    if (this.ph.open) this.ph.toggle(false);
    this.ui.toast('T-shirt! Get under it, then jump', '');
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
    this.ph.dispose();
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
    this.cast(K);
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
  cast(K) {
    if (this.who === 'dj') {
      this.act = new Actor({ ...npcSpec(2), cache: 'dj', headset: 1, top: 0x15171c, bottom: 0x23262c, outfit: 'casual' });
      this.booth();
      this.act.at(0, 10.35, Math.PI, 0.3);
      this.act.play('console');
    } else if (this.who === 'mascot' || this.who === 'hype') {
      const hype = this.who === 'hype';
      this.act = hype
        ? new Actor({ ...npcSpec(6), cache: 'hype', outfit: 'casual', top: 0xe0532a, bottom: 0x20242c, cap: 0xe0532a })
        : mascot(K.court, K.accent || K.alt, { ...K, team: abbr(this.app.sel.home) });
      this.act.at(0, 1.5, 0);
      // The hype crew dances with fans pulled out of the crowd.
      this.dancers = [-2, 2, -3.6, 3.6].map((x, i) => {
        const a = hype
          ? npc(61 + i * 5, i % 2 ? { top: K.court } : {})
          : npc(100 + i, { ...npcSpec([4, 6, 5, 7][i]), sex: 'f', outfit: 'sport', top: K.court, bottom: 0x15171c, cache: null });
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
      if (this.who !== 'dj' && this.who !== 'fan') {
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
    this.dancers?.forEach((d, i) => this.dance(d, i, b, dt));
    this.decks?.forEach(d => (d.rotation.y += dt * 2.4));
    const e = Math.pow(1 - (b % 1), 3);
    this.m.arena.U.uEx.value += e * 0.12;
    if (Math.floor(b / 32) !== this.wv) {
      this.wv = Math.floor(b / 32);
      if (this.wv % 2) this.m.arena.wave();
    }
  }
  dance(d, i, b, dt) {
    d.play(['dance1', 'dance3', 'dance2'][Math.floor(b / 16) % 3], { b: b + (i % 2) }, true);
    d.a.opt.b = b;
    d.update(dt);
  }
  status() {
    return `Combo ${this.R?.combo || 0}`;
  }
  camera(dt) {
    const t = this.t,
      p =
        this.who === 'dj'
          ? [[Math.sin(t * 0.13) * 1.1, 2.75, 12.1], [0, 1.1, 3], 58, 3]
          : this.who !== 'fan'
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
class Director extends Shift {
  setup() {
    this.title = 'Direct the show';
    this.tape = true;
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
    return { slots: { shoot: 'Replay', pass: 'Stats', skill: 'Next feed' } };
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
    if (s === 'skill') return this.choice((this.on + 1) % 4);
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
          ['“Loud already. That helps everyone.”', 9, 'Nice color for the preview'],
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
  mascot: { half: ['Halftime show', 'house', 120, 'HALFTIME SHOW'] },
  cheer: { half: ['Halftime routine', 'hype', 116, 'CHEER SQUAD', CHEER_PADS] },
  band: {
    pre: ['Sound check', 'band', 112, 'WELCOME', BAND_PADS],
    half: ['Halftime march', 'band', 118, 'THE BAND', BAND_PADS],
  },
  hype: { half: ['Fan dance-off', 'hype', 118, 'DANCE-OFF'] },
  fan: { half: ['Fan cam', 'house', 116, 'FAN CAM'] },
};
let HalfCourt, Shows;
export function makeShift(app, role, key) {
  const live = key.startsWith('live');
  switch (role) {
    case 'player':
      return live ? new PlayerLive(app, key) : new { pre: PlayerPre, half: Recovery, post: Autographs }[key](app, key);
    case 'coach':
      return live ? new CoachLive(app, key) : key === 'post' ? new Handshakes(app, key) : new Board(app, key);
    case 'referee':
      return live ? new RefLive(app, key) : key === 'pre' ? new RefCheck(app, key) : new ReplayRoom(app, key);
    case 'practice':
      return new Practice(app, key);
    case 'fan':
      if (live) return new FanLive(app, key);
      if (key === 'pre') return new FanPre(app, key);
      if (key === 'post') return new Memories(app, key);
      if (key === 'half') return new (HalfCourt ??= halfCourt(Drill))(app, key);
      break;
    case 'dj':
      if (live) return new DJLive(app, key);
      break;
    case 'mascot':
      if (live) return new MascotLive(app, key);
      if (key === 'pre') return new MeetGreet(app, key);
      if (key === 'half') return new Trampoline(app, key);
      break;
    case 'broadcaster':
      return live ? new Director(app, key) : key === 'pre' ? new CamOp(app, key) : new Studio(app, key);
    case 'concessions':
      return key === 'live1' ? new Vendor(app, key) : new Concessions(app, key);
    case 'parking':
      return key === 'post' ? new ParkingOut(app, key) : new ParkingIn(app, key);
    case 'maintenance':
      return new Maintenance(app, key);
    case 'cfo':
      return new CFO(app, key);
    case 'intern':
      return new Intern(app, key);
    case 'marketing':
      return new Marketing(app, key);
    case 'couch':
      return new Couch(app, key);
    case 'store':
      return new Store(app, key);
    case 'tickets':
      return new BoxOffice(app, key);
    case 'usher':
      return key === 'live1' ? new AisleRun(app, key) : new Usher(app, key);
    case 'clock':
      return live ? new ClockLive(app, key) : new ClockTest(app, key);
    case 'stats':
    case 'assistant':
      if (live) return new (role === 'stats' ? StatsLive : Assist)(app, key);
      if (role === 'assistant' && key === 'half') return new Recovery(app, key);
      return new (class extends Runner {
        role1 = role;
      })(app, key);
    case 'jumbotron':
      return new JumboLive(app, key);
    case 'replay':
      return live ? new TapeLive(app, key) : key === 'post' ? new ReplayRoom(app, key) : new Studio(app, key);
    case 'photographer':
      return new Photo(app, key);
    case 'singer':
      return new Sing(app, key);
    case 'hype':
      if (live) return new Hype(app, key);
      if (key === 'pre')
        return new (class extends Runner {
          role1 = role;
        })(app, key);
      break;
    case 'security':
      return key === 'pre' ? new GateShift(app, key) : key === 'live1' ? new Beat(app, key) : new Patrol(app, key);
    case 'gm':
      return live ? new CamOp(app, key) : key === 'post' ? new Stars(app, key) : key === 'half' ? new Owner(app, key) : new Rounds(app, key);
    case 'operations':
      return live || key === 'pre' ? new ControlRoom(app, key) : new FloorCrew(app, key);
  }
  if (role === 'cheer' && key !== 'half') return new Cheer(app, key);
  if (role === 'band' && live) return new BandLive(app, key);
  if (role === 'band' && key === 'post') return new March(app, key);
  const [title, style, bpm, bigText, labels] = SHOW[role][key];
  if (labels)
    return new (Shows ??= shows(RhythmShow))[role](app, key, { who: role, title, style, bpm, bigText, labels, goal: 'Hit the pads on the beat.' });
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
