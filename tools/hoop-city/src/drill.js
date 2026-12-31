// A shooter: feet, jump, release, and the ball all the way to the floor. Used by the
// drills, the contests, and the games in the practice gym.
import { perfect, tight } from './shots.js';
import * as T from 'three';
import { Human } from './human.js';
import { Animator, clamp, lerp } from './anim.js';
import { C } from './sim.js';
import { BallFX, HEAT, heat, nextRun } from './ballfx.js';
import { V, wrap } from './shift.js';
import { trick, legs, along, total, propFor } from './tricks.js';

const W = new T.Vector3();
// ---- shooting drill used by practice and by the player's warm-up ----------------
export class Drill {
  constructor(shift, group, hoop, dir, spec) {
    this.s = shift;
    this.dir = dir;
    this.hoop = hoop;
    this.r = spec.r;
    // A look to build somebody from, or an actor who already exists.
    this.h = spec.actor?.h || new Human(spec.look);
    this.a = spec.actor?.a || new Animator(this.h);
    this.t0 = trick('normal');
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
  // Which way the next one goes up. Brings the prop out, puts the last one away.
  get trick() {
    return this.t0.k;
  }
  set trick(k) {
    if (k === this.t0.k) return;
    this.t0 = trick(k);
    this.prop?.removeFromParent();
    this.prop = null;
    const p = this.t0.prop;
    if (!p) return;
    this.prop = propFor(p);
    if (p === 'blind') {
      this.h.b.head.add(this.prop);
      this.prop.position.set(0, 0.105, 0.028);
    } else this.h.root.parent.add(this.prop);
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
      this.from = { x: this.x, z: this.z };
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
        app.input.feel('good');
      }
    } else if (before === 2 && this.level < 1) this.s.ui.toast('Cooled off');
  }
  win() {
    return (
      this.t0.w *
      (1 + this.level * 0.12) *
      tight(this.dist(), 0, this.s.app.opt.level) *
      lerp(0.055, 0.12, clamp((this.r.shotConsistency - 40) / 60)) *
      [1.5, 1, 0.72][this.s.app.opt.level]
    );
  }
  dist() {
    // A dunk is a dunk, wherever the run started.
    if (this.t0.near) return 2;
    return Math.hypot(this.dir * C.RX - this.x, this.z);
  }
  go(q) {
    const three = this.dist() > C.R3 - 0.15 || Math.abs(this.z) > C.C3 - 0.1,
      R = three ? this.r.threePointer : this.dist() < 4.8 && this.ft ? this.r.freeThrow : this.r.midrange,
      lv = this.s.app.opt.level,
      b = 0.3 + ((three ? this.r.threePointer : this.dist() < 4.8 && this.ft ? this.r.freeThrow : this.r.midrange) - 70) * 0.008,
      T0 = this.t0,
      // Every trick costs something, and more when you try it from too far out.
      hard = T0.odds * clamp(1 - Math.max(0, this.dist() - T0.far) * 0.16, 0.1),
      ok =
        Math.random() / hard < // Feet set and nobody near you: a little safer than the same shot in a game.
        (q >= 1
          ? Math.min(0.985, perfect(this.dist(), R, lv) + 0.08)
          : clamp(b + (q - 0.5) * 0.55 + 0.04 - lv * 0.04 - Math.max(0, this.dist() - 7.9) * 0.065, 0.03, 0.9)),
      a = Math.random() * 6.28,
      k = ok ? 0 : 0.23 + (1 - q) * 0.12,
      hx = this.x + Math.sin(this.ang) * 0.3,
      hz = this.z + Math.cos(this.ang) * 0.3;
    const plain = !T0.act || T0.k === 'blind' || T0.fade;
    if (!plain) this.a.ballWorld(W) && this.ball.position.copy(W);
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
    const F = this.last,
      p = this.ball.position;
    F.legs = legs(T0.via, plain ? [F.x0, F.y0, F.z0] : [p.x, p.y, p.z], [F.x1, C.RY + (ok ? 0 : 0.1), F.z1], this.dir);
    F.T = total(F.legs);
    F.i = 0;
    this.flights.push(this.last);
    this.ball.visible = false;
    this.shots++;
  }
  // Shots in flight, then dropping through or off the rim, then rolling away.
  flight(f, dt) {
    const b = f.mesh.position;
    f.t += dt;
    if (!f.dn) {
      const i = along(f.legs, f.t, b);
      if (i !== f.i) {
        f.i = i;
        if (b.y < 1) this.s.au.bounce(0.9);
        else {
          this.s.au.rim();
          this.hoop.rattle(0.3);
        }
      }
      f.mesh.rotation.x -= dt * 9;
      if (f.t < f.T) return;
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
    // Some drills have you looking at a coach, not at the rim.
    const T0 = this.t0,
      eye = this.eye && (this.noBall || !this.moving) ? Math.atan2(this.eye[0] - this.x, this.eye[1] - this.z) : null,
      back = T0.back && !(this.moving && this.st === 'ready') ? Math.PI : 0;
    this.ang += wrap((eye ?? face + back) - this.ang) * Math.min(1, dt * 12);
    if (this.st === 'charge') {
      this.c += dt / (T0.near ? 1.15 : 0.78);
      if (T0.near) this.bounce();
      else if (!this.jp && this.c > 0.5) {
        this.jp = 1;
        this.vy = this.ft || T0.feet ? 0 : T0.turn ? 3.1 : 2.5;
      }
      // Falling away as you go up.
      if (T0.fade && this.y > 0) {
        this.x -= Math.sin(this.ang) * dt * 1.5;
        this.z -= Math.cos(this.ang) * dt * 1.5;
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
    if ((this.vy || this.y > 0) && !(T0.near && this.st === 'charge')) {
      this.vy -= C.G * dt;
      this.y = Math.max(0, this.y + this.vy * dt);
      if (!this.y) this.vy = 0;
    }
    const a = this.a,
      R = this.h.root;
    R.position.set(this.x, this.y, this.z);
    R.rotation.y = this.ang + (T0.turn && this.st === 'charge' ? clamp((this.c - 0.42) / 0.34) * Math.PI * 2 : 0);
    if (this.prop && T0.prop !== 'blind') {
      const q = this.st === 'ready' || !this.from ? this : this.from;
      if (T0.near) this.prop.position.set(this.dir * (C.RX - 2.3), 0, 0);
      else {
        // Behind you until you sit down.
        const up = this.st === 'ready' ? 0.55 : 0.06;
        this.pb = lerp(this.pb ?? up, up, Math.min(1, dt * 9));
        this.prop.position.set(q.x - Math.sin(this.ang) * this.pb, 0, q.z - Math.cos(this.ang) * this.pb);
      }
      this.prop.rotation.y = this.ang;
      this.prop.visible = !(this.moving && this.st === 'ready' && !T0.near);
    }
    a.y = this.y;
    const c = Math.cos(this.ang),
      s = Math.sin(this.ang);
    a.dribble = null;
    if (this.st === 'charge') {
      a.action = this.ft ? 'freethrow' : T0.act || 'shoot';
      a.at = T0.run
        ? clamp((this.c - 0.35) / 0.43) * 0.62
        : T0.near
          ? 0.12 + clamp((this.c - 0.35) / 0.5) * 0.24
          : T0.k === 'hook'
            ? Math.min(0.42, this.c * 0.5)
            : 0;
      a.opt = { c: Math.min(1, this.c), air: this.y > 0.05, fade: T0.fade, two: 1 };
      if (T0.near && this.c < 0.35) {
        a.stop();
        a.dribble = { f: this.c * 2.4, side: 1 };
      }
    } else if (this.st === 'after') {
      a.action = T0.act || 'shoot';
      a.at = T0.near ? (T0.run ? 0.62 : 0.42) + this.ra : T0.k === 'hook' ? 0.42 + this.ra * 0.5 : 0;
      a.opt = { c: 1, r: this.ra, air: this.y > 0.05, fade: T0.fade, two: 1 };
    } else if (this.st === 'ready' && !this.over) {
      if (this.noBall) a.stop();
      else if (this.moving) {
        this.df = (this.df || 0) + dt * 1.8;
        a.dribble = { f: this.df, side: 1 };
        a.stop();
      } else a.play('triple', {}, true);
    } else if (this.over) a.play(this.over, {}, true);
    else a.stop();
    if (T0.near && this.st === 'charge' && this.c < 0.35) a.update(dt, 0, 5, 0);
    else a.update(dt, vx * c - vz * s, vx * s + vz * c, 0);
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
    // Blindfolded, you start it by eye and finish it by feel.
    if (this.st === 'charge' && !(T0.k === 'blind' && this.c > 0.3)) this.s.app.meter(V.set(this.x, this.y + 1.5, this.z), this.c, 0.78, this.win());
    else this.s.app.meter(null);
  }
  // The last two steps of a layup: in at an angle, up off one foot, laid over the rim.
  drive() {
    const f = this.from,
      c = this.c,
      s = f.z > 0 ? 1 : -1,
      e = [this.dir * (C.RX - 0.62), s * 0.5],
      u = clamp(c / 0.92),
      v = clamp((c - 0.35) / 0.75);
    this.x = lerp(f.x, e[0], u);
    this.z = lerp(f.z, e[1], u);
    this.y = c < 0.35 ? 0 : 3 * v * (1 - v);
    this.ang += wrap(Math.atan2(e[0] - this.x + this.dir * 0.3, e[1] - this.z) - this.ang) * 0.3;
    if (c >= 0.35 && !this.jp) {
      this.jp = 1;
      this.s.au.step(1, 1, 1);
    }
    this.vy = 0;
  }
  // Run up, off the trampoline, up to the rim. The slam is the release.
  bounce() {
    if (this.t0.run) return this.drive();
    const c = this.c,
      r = this.dir * (C.RX - 2.3),
      e = this.dir * (C.RX - 0.52),
      f = this.from,
      u = clamp(c / 0.35),
      v = clamp((c - 0.35) / 0.62);
    this.x = c < 0.35 ? lerp(f.x, r, u) : lerp(r, e, Math.min(1, v * 1.35));
    this.z = lerp(f.z, 0, u);
    this.y = c < 0.35 ? 0 : 0.34 + 4 * 0.45 * v * (1 - v * 0.62);
    if (this.prop?.bed) this.prop.bed.position.y = 0.34 - Math.sin(clamp((c - 0.31) / 0.14) * Math.PI) * 0.16;
    if (c >= 0.35 && !this.jp) {
      this.jp = 1;
      this.s.au.boom();
    }
    this.vy = 0;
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
    this.trick = 'normal';
    this.fx.paint(this.ball, 0);
    this.fx.dispose();
    this.ball.visible = true;
    this.spare.forEach(b => b.removeFromParent());
    this.h.dispose();
    this.s.app.meter(null);
  }
}
