// Show acts: the trick-shot show (mascot and hype crew at halftime), the plate stacker (the
// singer's other halftime act), and the trick the mascot does at timeouts for everybody else.
import * as T from 'three';
import { Drill } from './drill.js';
import { Shift, V, pickOne } from './shift.js';
import { Floor } from './walk.js';
import { Actor, npcSpec } from './people.js';
import { castOf } from './cast.js';
import { makeBall } from './arena.js';
import { M, add, cyl, rbox } from './venues.js';
import { C } from './sim.js';
import { clamp, lerp } from './anim.js';
import { TRICKS, trick, legs, along, total, propFor } from './tricks.js';
import { shuffle } from './shift.js';

// Two ways to fill halftime: say which one you feel like. acts: [{ icon, label, sub, make }]
export class HalfPick extends Floor {
  constructor(app, key, acts) {
    super(app, key);
    this.acts = acts;
  }
  get dur() {
    return 0;
  }
  setup() {
    this.title = 'Halftime';
    this.floor(castOf(this.app, this.app.day.role in { hype: 1, mascot: 1, singer: 1 } ? this.app.day.role : 'hype').a, { x: 0, z: 2.5, yaw: 0 });
    this.frozen = 1;
    this.m.arena.spots(0.6);
    this.task('Halftime is yours', 'Pick your act');
  }
  helpTick() {}
  controls() {
    return { choices: this.acts.map(({ icon, label, sub }) => ({ icon, label, sub })) };
  }
  choice(i) {
    const a = this.acts[i];
    if (!a || this.went) return;
    this.went = 1;
    this.app.beginShift(a.make(this.app, this.key), this.role);
  }
  pilot(P) {
    if (P.ready(1.5)) this.choice(Math.floor(Math.random() * this.acts.length));
    return true;
  }
  run() {
    this.me.play('wave', {}, true);
  }
  close() {
    super.close?.();
    this.m.arena.spots(0);
  }
  result() {
    return { grade: 0, lines: [] };
  }
}

// Where a trick looks its best.
const FROM = {
  fade: [8, 2.6],
  hook: [10, 1.6],
  granny: [C.FT, 0],
  glass: [9.6, 3],
  spin: [8.6, -2.2],
  floor: [7.6, 0],
  behind: [8.4, 1.2],
  backward: [7.4, -1.4],
  kick: [5.2, 0],
  chair: [C.FT, 0],
  blind: [C.FT, 0],
  tramp: [5.6, 1.5],
};
const SHOTS = 6;
// Six shots, your choice of three tricks each time. The wilder it is, the more it is worth.
export class TrickShow extends Shift {
  get dur() {
    return 0;
  }
  setup() {
    this.title = 'Trick shots';
    this.goal = 'Pick a trick, hold to wind up, let go in the green.';
    const m = this.m;
    this.app.poseIdle();
    m.ballLock = m.hideBall = true;
    m.boardLock = 1;
    m.arena.spots(0.6);
    m.arena.board({ big: 'TRICK SHOTS', line: 'SIX SHOTS, NO NORMAL ONES' });
    this.actor = castOf(this.app, this.role).a;
    this.ball1 = makeBall();
    m.group.add(this.ball1);
    this.d = new Drill(
      {
        app: this.app,
        ui: { big() {}, toast: (...a) => this.ui.toast(...a) },
        au: this.au,
        landed: ok => this.landed(ok),
        shot: (q, early) => this.ui.toast(q >= 1 ? 'Perfect' : early ? 'Early' : 'Late', q >= 1 ? 'good' : ''),
      },
      m.group,
      m.arena.hoops[1],
      1,
      { actor: this.actor, r: { shotConsistency: 72, threePointer: 80, midrange: 84, freeThrow: 84 }, ball: this.ball1 },
    );
    // Named so the autopilot leaves the picking to pilot().
    this.n = this.made = this.sum = this.run1 = 0;
    this.deck = shuffle(TRICKS.slice(1));
    m.cutTo = 1;
    this.deal();
  }
  deal() {
    if (this.n >= SHOTS) return this.finale();
    this.n++;
    this.t1 = null;
    this.d.over = null;
    // Always one from each end: something safe, something wild.
    const L = this.deck.splice(0, 3);
    if (this.deck.length < 3) this.deck = shuffle(TRICKS.slice(1).filter(t => !L.includes(t)));
    this.opts = L.sort((a, b) => a.pts - b.pts);
    this.d.trick = 'normal';
    this.d.spot(8, 0);
    this.task(`Shot ${this.n} of ${SHOTS}`, 'Pick your trick');
  }
  controls() {
    if (!this.t1) return this.wait1 > 0 || this.end1 ? {} : { choices: this.opts.map(t => ({ icon: t.icon, label: t.name, sub: `${t.pts} pts` })) };
    return {
      slots:
        this.d.st === 'ready' && !this.shot1
          ? { shoot: this.t1.near ? 'Hold, slam in the green' : 'Hold, let go in the green' }
          : this.d.st === 'charge'
            ? { shoot: 'Let go in the green' }
            : {},
    };
  }
  choice(i) {
    const t = this.opts?.[i];
    if (!t || this.t1 || this.wait1 > 0 || this.end1) return;
    this.t1 = t;
    this.shot1 = 0;
    this.d.trick = t.k;
    this.d.spot(...FROM[t.k]);
    this.au.click();
    this.m.arena.board({ big: t.name.toUpperCase(), line: `${t.pts} POINTS` });
    this.task(`${t.icon} ${t.name}`, `Worth ${t.pts}  ·  ${this.sum} so far`);
  }
  down(s) {
    if (s !== 'shoot' || !this.t1 || this.shot1) return;
    const d = this.d;
    if (Math.hypot(d.tx - d.x, d.tz - d.z) < 0.3) d.moving = false;
    d.press();
  }
  up(s) {
    if (s !== 'shoot' || this.d.st !== 'charge') return;
    this.d.release();
    this.shot1 = 1;
  }
  landed(ok) {
    const t = this.t1,
      A = this.m.arena;
    this.shot1 = 1;
    if (ok) {
      this.made++;
      this.run1++;
      const p = t.pts + (this.run1 > 1 ? 1 : 0);
      this.sum += p;
      this.ui.big(`+${p}`, this.run1 > 1 ? `${this.run1} in a row` : t.name, 1200);
      A.cheer(0.6 + t.pts * 0.09, 2.6);
      this.au.roar(0.4 + t.pts * 0.12);
    } else {
      this.run1 = 0;
      this.au.aww();
      this.ui.toast(pickOne(['So close', 'The crowd groans', 'They loved the idea']));
    }
    this.d.over = ok ? pickOne(['flex', 'armsout', 'jumpjoy']) : 'dejected';
    this.wait1 = 1.7;
    this.t1 = null;
  }
  finale() {
    this.end1 = 1;
    this.wait1 = 2.6;
    this.d.over = 'bow';
    this.m.arena.cheer(1, 4);
    this.ui.big(`${this.sum} points`, this.made > 4 ? 'They are on their feet' : this.made > 2 ? 'What a show' : 'Points for bravery', 2300);
  }
  pilot(P) {
    const d = this.d;
    if (!this.t1) return (P.ready(1.2) && this.choice(1), true);
    if (d.st === 'ready' && !d.moving && !this.shot1 && P.ready(0.5)) this.down('shoot');
    if (d.st === 'charge' && d.rel == null && d.c > 0.765) this.up('shoot');
    return true;
  }
  update(dt) {
    if (this.wait1 > 0 && (this.wait1 -= dt) <= 0) this.end1 ? (this.fin = true) : this.deal();
    // Holding it all the way through still lets go.
    if (this.d.st === 'after') this.shot1 = 1;
    this.d.update(dt);
  }
  camera(dt) {
    const d = this.d,
      near = d.t0.near,
      f = !near && (d.st === 'charge' || d.st === 'after') ? d.from || d : d,
      tall = innerHeight > innerWidth * 0.8,
      far = Math.abs(C.RX - f.x),
      // From the side and a little in front, so the trick itself is what you see.
      p = near ? [9.4, 2.4, 6.6] : [f.x + 0.5 + far * 0.12, 2.1, f.z + 5.6 + far * (tall ? 0.42 : 0.14)],
      l = near ? [lerp(f.x, C.RX, 0.5), 1.9 + d.y * 0.3, 0] : [lerp(f.x, C.RX, tall ? 0.36 : 0.42), 1.8, f.z * 0.4];
    this.m.camera(this.app.stage.camera, dt, this.sim, { mode: 'Custom', look: 1, pose: [p, l, innerHeight > innerWidth ? 58 : 46, 3] });
  }
  status() {
    return `${this.sum} points`;
  }
  end() {
    const m = this.m;
    this.d.dispose();
    this.ball1.removeFromParent();
    m.ballLock = m.hideBall = false;
    m.boardLock = 0;
    m.arena.spots(0);
    this.app.poseClear();
  }
  result() {
    return {
      grade: Math.round(clamp(0.22 + this.made / SHOTS / 2 + this.sum / 48) * 100),
      lines: [
        ['Tricks made', `${this.made} of ${SHOTS}`],
        ['Points', this.sum],
      ],
    };
  }
}

// ---- the plate stacker ------------------------------------------------------------------
const PLATE = 0.034,
  COLORS = [0xf4f6f8, 0xff5a5a, 0xffd34d, 0x4db8ff, 0x7be07b, 0xd58bff];
const plate = i => {
  const p = new T.Mesh(
    new T.LatheGeometry(
      [
        [0, 0],
        [0.07, 0],
        [0.09, 0.008],
        [0.15, 0.026],
        [0.152, 0.031],
        [0.088, 0.016],
        [0, 0.01],
      ].map(q => new T.Vector2(...q)),
      36,
    ),
    M(COLORS[i % 6], 0.18, 0, { side: T.DoubleSide }),
  );
  p.castShadow = true;
  p.layers.enable(1);
  return p;
};
const GOAL = 15,
  TIME = 62;
// A stack of plates on your head: walk under the lean, call for the next one while it is still.
export class Plates extends Floor {
  get dur() {
    return 0;
  }
  setup() {
    this.title = 'Plate stacking';
    this.goal = `Keep the stack under control and build it to ${GOAL}.`;
    this.floor(new Actor({ ...npcSpec(5), cache: null, outfit: 'casual', top: 0xd9b23c, bottom: 0x14181f }), {
      x: 0,
      z: 0.8,
      yaw: 0,
      box: [-3.2, 0.8, 3.2, 0.8],
    });
    this.frozen = 1;
    this.m.arena.spots(1);
    this.m.boardLock = 1;
    this.helper = this.person(14, 2.1, 1.3, -1.5, { top: 0x15171c });
    const cart = new T.Group();
    add(cart, rbox(0.8, 0.8, 0.5, 0.04), M(0x23272e, 0.5), 0, 0.42, 0);
    for (let i = 0; i < 6; i++) {
      const p = plate(i);
      p.position.set(0.05, 0.84 + i * PLATE, 0);
      cart.add(p);
    }
    this.prop(cart, 2.9, 1.1);
    this.stack = [];
    this.fall = [];
    this.lean = 0.02;
    this.lv = 0;
    this.left = TIME;
    this.top1 = this.drops = this.clean = this.brave = 0;
    for (let i = 0; i < 3; i++) this.put();
    this.board1();
  }
  helpTick() {}
  board1() {
    this.m.arena.board({
      big: `${this.stack.length} PLATE${this.stack.length === 1 ? '' : 'S'}`,
      line: this.stack.length >= GOAL ? 'UNBELIEVABLE' : 'HOW HIGH CAN IT GO?',
    });
  }
  put() {
    const p = plate(this.stack.length + this.drops);
    this.m.group.add(p);
    this.stack.push(p);
    this.top1 = Math.max(this.top1, this.stack.length);
  }
  controls() {
    if (this.end1) return {};
    return {
      stick: true,
      slots: { ...(this.fly || this.t < this.rdy ? {} : { shoot: 'Next plate!' }), skill: this.leg ? 'Foot down' : 'One leg: double' },
    };
  }
  down(s) {
    if (this.end1) return;
    if (s === 'skill') {
      this.leg = this.leg ? 0 : 0.01;
      return this.au.click();
    }
    if (s !== 'shoot' || this.fly || this.t < this.rdy) return;
    const p = plate(this.stack.length + this.drops);
    this.m.group.add(p);
    this.fly = { p, t: 0 };
    this.helper.play('serve');
    this.au.whoosh();
  }
  up() {}
  // Under the lean, and only ask for more when it stands still.
  pilot(P) {
    const k = clamp(this.lean * 7 + this.lv * 3.2, -1, 1);
    P.push(this, Math.sign(k) || 1, 0, 1);
    this.app.input.auto.x = k;
    this.app.input.auto.y = 0;
    if (!this.fly && Math.abs(this.lean) < 0.09 && Math.abs(this.lv) < 0.2 && P.ready(0.8)) this.down('shoot');
    return true;
  }
  catch1() {
    const { p } = this.fly,
      off = Math.abs(this.lean),
      ok = off < [0.24, 0.17, 0.12][this.app.opt.level];
    this.fly = null;
    // The helper needs a moment to pick up the next one.
    this.rdy = this.t + 0.9;
    if (!ok) {
      this.drop(p, 1);
      this.miss('It slid off: wait until the stack is still');
      this.lv += Math.sign(this.lean || 1) * 0.12;
      return;
    }
    this.stack.push(p);
    this.top1 = Math.max(this.top1, this.stack.length);
    this.lv += (Math.random() < 0.5 ? -1 : 1) * (0.16 + this.stack.length * 0.012);
    const best = off < 0.05;
    this.clean += best;
    this.brave += this.leg ? 1 : 0;
    this.hit(best ? 'Dead center' : `${this.stack.length} plates`, (best ? 12 : 8) * (this.leg ? 2 : 1));
    this.au.tone(1500 + this.stack.length * 70, 0.09, { v: 0.12 });
    this.m.arena.cheer(0.45 + this.stack.length * 0.05, 1.3);
    this.board1();
    if (this.stack.length >= GOAL) this.bow1();
  }
  drop(p, k) {
    this.fall.push({ p, v: new T.Vector3(Math.sign(this.lean || 1) * (0.8 + Math.random() * 1.4), 0.6 * k, (Math.random() - 0.3) * 1.2), t: 0 });
  }
  topple() {
    const n = Math.min(this.stack.length - 1, 3 + Math.floor(this.stack.length / 4));
    for (let i = 0; i < n; i++) this.drop(this.stack.pop(), 1 + i * 0.3);
    this.drops += n;
    this.lean *= 0.15;
    this.lv = 0;
    this.leg = 0;
    this.miss(n > 1 ? `${n} plates down!` : 'One down');
    this.au.aww();
    this.board1();
  }
  bow1() {
    this.end1 = this.t;
    this.leg = 0;
    this.task('Take a bow');
    this.ui.big(
      `${this.stack.length} plates`,
      this.stack.length >= GOAL ? 'The whole tower' : this.stack.length > 7 ? 'What a finish' : 'Still standing',
      2300,
    );
    this.m.arena.cheer(this.stack.length > 6 ? 1.1 : 0.7, 5);
    this.au.roar(this.stack.length > 6 ? 1 : 0.5);
  }
  tick(dt) {
    const I = clamp(this.app.input.move.x, -1, 1),
      n = this.stack.length;
    if (!this.end1) {
      this.left -= dt;
      // Taller leans faster; so do you on one leg. Moving under it brings it back.
      const g = (1.5 + n * 0.13) * (this.leg ? 1.45 : 1) * [0.7, 1, 1.25][this.app.opt.level];
      this.lv += (Math.sin(this.lean) * g * 2.2 - I * 2.3 + Math.sin(this.t * 1.7) * 0.32 + Math.sin(this.t * 0.63 + 2) * 0.36) * dt;
      this.lv *= 1 - 0.9 * dt;
      this.lean += this.lv * dt;
      this.x = clamp(this.x + I * dt * 1.1, -2.2, 1.3);
      if (this.leg) this.leg += dt;
      if (Math.abs(this.lean) > 0.42) this.topple();
      if (this.left <= 0) this.bow1();
    } else {
      this.lean *= 1 - 3 * dt;
      this.lv = 0;
      if (this.t - this.end1 > 3.4) this.fin = true;
    }
    this.me.yaw = 0;
    // Hold the pose: walking would drop the arms.
    this.actT = 1;
    this.me.play(this.end1 ? 'armsout' : 'balance', { k: clamp(this.lean * 2.4, -1, 1), leg: this.leg }, true);
    if (!this.end1) this.me.a.opt = { k: clamp(this.lean * 2.4, -1, 1), leg: this.leg };
    this.helper.face(this.x, this.z);
    if (this.fly) {
      const f = this.fly,
        H = this.crown(V);
      f.t += dt / 0.95;
      const u = Math.min(1, f.t);
      f.p.position.set(lerp(1.75, H.x + this.off(n), u), lerp(1.3, H.y + n * PLATE, u) + Math.sin(u * Math.PI) * 0.9, lerp(1.25, H.z, u));
      f.p.rotation.set(0, f.t * 9, (1 - u) * 0.5);
      if (u >= 1) this.catch1();
    }
    for (const f of [...this.fall]) {
      f.t += dt;
      f.v.y -= 9.8 * dt;
      f.p.position.addScaledVector(f.v, dt);
      f.p.rotation.x += dt * 5;
      f.p.rotation.z += dt * 4;
      if (f.p.position.y < 0.03 && f.v.y < 0) {
        f.v.set(f.v.x * 0.5, -f.v.y * 0.25, f.v.z * 0.5);
        f.p.position.y = 0.03;
        if (!f.hit) this.au.tone(900 + Math.random() * 900, 0.12, { v: 0.12 });
        f.hit = 1;
      }
      if (f.t > 1.8) {
        f.p.removeFromParent();
        this.fall = this.fall.filter(q => q !== f);
      }
    }
    this.aim = null;
    this.disc.visible = false;
    if (!this.end1)
      this.task(
        Math.abs(this.lean) > 0.2
          ? `It is going ${this.lean > 0 ? 'right' : 'left'}! Step under it`
          : `${n} plate${n === 1 ? '' : 's'}: call for the next one`,
        `${Math.ceil(this.left)} s  ·  goal ${GOAL}${this.leg ? '  ·  one leg, double points' : ''}`,
      );
  }
  off(i) {
    return Math.sin(this.lean) * i * i * 0.0065 + this.lean * i * 0.02;
  }
  crown(v) {
    const b = this.me.h.b.head;
    b.getWorldPosition(v);
    v.y = this.me.root.position.y + this.me.h.height * (this.leg ? 0.985 : 1) - 0.05;
    return v;
  }
  update(dt) {
    super.update(dt);
    if (this.gone || !this.me) return;
    // After the body has moved, so the stack sits on the head and not where it was.
    this.me.root.updateMatrixWorld(true);
    const H = this.crown(V);
    this.stack.forEach((p, i) => {
      p.position.set(H.x + this.off(i), H.y + i * PLATE, H.z);
      p.rotation.set(0, i, -this.lean * (0.5 + i * 0.07));
    });
  }
  camera(dt) {
    const x = this.x * 0.7;
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      look: 1,
      pose: [[x + 0.6, 1.9, 5.6], [x + 0.25, 1.45, 0.8], 38, 3],
    });
  }
  close() {
    super.close();
    [...this.stack, ...this.fall.map(f => f.p), this.fly?.p].forEach(p => p?.removeFromParent());
    this.m.arena.spots(0);
    this.m.boardLock = 0;
  }
  status() {
    return `${this.stack.length} plates`;
  }
  result() {
    return {
      grade: Math.round(clamp(0.2 + (this.top1 / GOAL) * 0.68 + this.clean * 0.012 + this.brave * 0.02 - this.drops * 0.008) * 100),
      lines: [
        ['Tallest stack', `${this.top1} plates`],
        ['Dead center', this.clean],
        ['On one leg', this.brave],
        ['Broken', this.drops],
      ],
    };
  }
}

// ---- one trick, done by somebody with other things to do --------------------------------------
// body: an Actor already on the floor. Winds up, throws, and calls done(ok) when it lands.
export class OneTrick {
  constructor(m, au, body, k, ok, done) {
    Object.assign(this, { m, au, body, ok, done, t: 0, tk: trick(k) });
    this.ball = makeBall();
    m.group.add(this.ball);
    const p = body.root.position;
    this.dir = p.x < 0 ? -1 : 1;
    this.x = p.x;
    this.z = p.z;
    this.yaw = Math.atan2(this.dir * C.RX - p.x, -p.z);
    if (this.tk.near) {
      this.tramp = propFor('tramp');
      this.tramp.position.set(this.dir * (C.RX - 2.3), 0, 0);
      m.group.add(this.tramp);
    }
  }
  // Returns true once it is all over.
  update(dt) {
    const a = this.body,
      R = a.root,
      k = this.tk;
    this.t += dt;
    const c = Math.min(1, this.t / (k.near ? 1.25 : 0.95));
    a.yaw = this.yaw + (k.back ? Math.PI : 0);
    if (!this.L) {
      if (k.near) {
        const u = clamp(c / 0.35),
          v = clamp((c - 0.35) / 0.65),
          d = this.dir;
        R.position.set(
          c < 0.35 ? lerp(this.x, d * (C.RX - 2.3), u) : lerp(d * (C.RX - 2.3), d * (C.RX - 0.52), Math.min(1, v * 1.35)),
          c < 0.35 ? 0 : 0.34 + 1.8 * v * (1 - v * 0.62),
          lerp(this.z, 0, u),
        );
        if (c > 0.35 && !this.up) {
          this.up = 1;
          this.au.boom();
        }
        a.a.play('dunk', { two: 1 }, true);
        a.a.at = 0.12 + v * 0.26;
        a.a.y = R.position.y;
      } else a.a.play(k.act, { c }, true);
      a.a.opt = { c, two: 1, air: 0 };
      R.updateMatrixWorld(true);
      a.a.ballWorld(this.ball.position);
      if (c >= (k.near ? 0.94 : 0.8)) {
        const p = this.ball.position,
          e = this.ok ? 0 : 0.27;
        this.L = legs(k.via, [p.x, p.y, p.z], [this.dir * C.RX + e, C.RY + (this.ok ? 0 : 0.1), e * 0.6], this.dir);
        this.T = total(this.L);
        this.f = 0;
      }
      return false;
    }
    this.f += dt;
    a.a.opt = { c: 1, r: this.f, two: 1 };
    if (R.position.y > 0) a.a.y = R.position.y = Math.max(0, R.position.y - dt * (1.5 + this.f * 5));
    if (this.f < this.T) along(this.L, this.f, this.ball.position);
    else {
      const h = this.m.arena.hoops[this.dir > 0 ? 1 : 0];
      if (!this.hit1) {
        this.hit1 = 1;
        this.v = this.ok ? [0, -3, 0] : [-this.dir * 2.4, 2.4, 1.4];
        this.ok ? (h.swish(1.3), this.au.swish()) : (h.rattle(0.8), this.au.rim());
        this.done?.(this.ok);
      }
      this.v[1] -= C.G * dt;
      const b = this.ball.position;
      b.x += this.v[0] * dt;
      b.y = Math.max(0.121, b.y + this.v[1] * dt);
      b.z += this.v[2] * dt;
      if (b.y <= 0.121) this.v[1] *= -0.6;
    }
    return this.f > this.T + 1.2;
  }
  end() {
    this.ball.removeFromParent();
    this.tramp?.removeFromParent();
    if (this.body.root) this.body.root.position.y = this.body.a.y = 0;
  }
}
const FLOOR = ['behind', 'backward', 'floor', 'granny', 'tramp', 'tramp'];
// At a timeout the mascot takes the floor, whatever your own job is.
export class TimeoutTrick {
  constructor(app) {
    this.app = app;
    this.n = Math.floor(Math.random() * 6);
  }
  tick(dt) {
    const a = this.app,
      S = a.sim?.S,
      s = a.shift,
      on =
        S?.phase === 'timeout' &&
        a.day.live &&
        !a.sim.pick &&
        !a.day.event &&
        a.mode === 'day' &&
        !!s &&
        !['mascot', 'hype', 'cheer', 'band'].includes(s.role) &&
        !(a.venue && !a.venue.site);
    if (on && !this.b && !this.did) {
      this.did = 1;
      this.b = castOf(a, 'mascot').a;
      this.d = this.n++ % 2 ? 1 : -1;
      this.b.at(this.d * 13.5, 8.2, Math.PI);
      a.match.group.add(this.b.root);
      const k = FLOOR[this.n % FLOOR.length];
      this.b.go([[this.d * 8.4, 1.4]], 6.2, () => {
        this.o = new OneTrick(a.match, a.audio, this.b, k, Math.random() < 0.72, ok => {
          a.match.arena.cheer(ok ? 0.9 : 0.35, 2);
          if (ok) a.audio.roar(0.5);
          this.b?.a.play(ok ? 'jumpjoy' : 'dejected');
        });
      });
    }
    if (!S || S.phase !== 'timeout') this.did = 0;
    if (!this.b) return;
    if (this.o) {
      if (this.o.update(dt)) {
        this.o.end();
        this.o = null;
        this.b.a.stop();
        this.out();
      }
      if (this.o) {
        this.b.path = [];
      }
    } else if (S.phase !== 'timeout' && !this.off) this.out();
    this.b?.update(dt);
    // Play is back on: whatever is left happens off the floor.
    if (this.b && S.phase !== 'timeout' && this.o) {
      this.o.end();
      this.o = null;
      this.b.a.stop();
      this.out();
    }
  }
  out() {
    this.off = 1;
    this.b.go([[this.d * 14.6, 8.6]], 6.5, () => this.end());
  }
  end() {
    this.o?.end();
    const b = this.b;
    this.o = this.b = null;
    this.off = 0;
    // Not from inside its own update.
    if (b) setTimeout(() => (b.root.removeFromParent(), b.dispose()));
  }
}
