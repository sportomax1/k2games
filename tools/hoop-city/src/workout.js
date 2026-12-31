// The warm-up before a game, and the people who are always around when you practice: a coach
// who feeds you, somebody under the rim getting the rebounds, and teammates in the same drill.
import * as T from 'three';
import { Shift, V, pickOne, userLook, mySpot, others } from './shift.js';
import { Actor, npcSpec } from './people.js';
import { Drill } from './drill.js';
import { shooter } from './courtgames.js';
import { makeBall } from './arena.js';
import { M, add, cyl } from './venues.js';
import { C } from './sim.js';
import { clamp, lerp } from './anim.js';

const RIM = C.RX;
// Coach on the ball, assistant on the boards.
export class Crew {
  // d: () => the drill you are doing. more: other drills whose misses want collecting too.
  constructor(app, group, d, more = []) {
    Object.assign(this, { app, group, d, more, t: 0, has: 1, re: 0 });
    const K = app.match.kits[app.match.homeT],
      man = (seed, x, z, top) => {
        const a = new Actor({ ...npcSpec(seed), cache: null, outfit: 'casual', top, bottom: 0x20242c });
        a.at(x, z, 0);
        group.add(a.root);
        return a;
      };
    this.coach = man(4, 8.6, 2.6, 0x20242c);
    this.reb = man(2, RIM - 1, -1, K.court);
    this.cb = makeBall();
    this.rb = makeBall();
    this.rb.visible = false;
    group.add(this.cb, this.rb);
  }
  // Where the next pass comes from. The coach steps into it.
  feed() {
    const a = this.coach;
    this.has = 0;
    this.empty = 0;
    this.cb.visible = false;
    a.play('pass');
    this.busy = 0.5;
    return a.a.ballWorld(new T.Vector3()) || a.root.position.clone().setY(1.4);
  }
  // Somewhere useful: off to the side, between you and the basket, never in your way.
  place(d) {
    const ux = d.x - RIM,
      uz = d.z,
      L = Math.hypot(ux, uz) || 1,
      s = d.z > 0.5 ? -1 : 1;
    return [clamp(RIM + ux * 0.5 - (uz / L) * 2.3 * s, 4, 12), clamp(uz * 0.5 + (ux / L) * -2.3 * s, -6, 6)];
  }
  update(dt) {
    this.t += dt;
    const d = this.d(),
      a = this.coach,
      r = this.reb,
      p = a.root.position;
    if (d) {
      const [x, z] = this.stay || this.place(d);
      if (Math.hypot(x - p.x, z - p.z) > 0.9 && !a.path.length) a.go([[x, z]], 3.2);
      if (!a.path.length) a.face(d.x, d.z);
    }
    if ((this.busy = (this.busy || 0) - dt) <= 0) {
      if (this.pose) a.play(...this.pose);
      else if (this.has) a.play('triple', {}, true);
      else a.play('hips', {}, true);
    }
    // Nothing coming back? There is always another ball on the rack.
    if (!this.has && (this.empty = (this.empty || 0) + dt) > 1.6) this.has = 1;
    a.update(dt);
    this.cb.visible = !!this.has && !this.pose && this.busy <= 0;
    if (this.cb.visible) {
      a.root.updateMatrixWorld(true);
      a.a.ballWorld(this.cb.position);
    }
    // ---- the boards
    const q = r.root.position;
    if (!this.re) {
      let f = null,
        near = 9;
      for (const o of [d, ...this.more])
        for (const g of o?.flights || []) {
          if (!g.dn) continue;
          const m = g.mesh.position,
            k = Math.hypot(m.x - q.x, m.z - q.z);
          if (k < near) [near, f] = [k, g];
        }
      if (f) {
        const m = f.mesh.position;
        r.a.stop();
        r.path = near > 0.45 ? [[m.x, m.z]] : [];
        r.v = 4.6;
        if (near < 0.8 && m.y < 2.1) {
          f.mesh.visible = false;
          this.re = 0.001;
          this.rb.visible = true;
          r.path = [];
          r.play('triple', {}, true);
        }
      } else if (Math.hypot(RIM - 1 - q.x, -1 - q.z) > 0.5) {
        if (!r.path.length) r.go([[RIM - 1, -1]], 3.4);
      } else if (!r.path.length) {
        r.face(d?.x ?? 6, d?.z ?? 0);
        r.play('guard', {}, true);
      }
    } else {
      this.re += dt;
      r.face(p.x, p.z);
      if (this.re < 0.45) {
        r.root.updateMatrixWorld(true);
        r.a.ballWorld(this.rb.position);
        this.from = this.rb.position.clone();
      } else {
        if (!this.thrown) r.play('pass');
        this.thrown = 1;
        const u = clamp((this.re - 0.45) / 0.42);
        this.rb.position.set(lerp(this.from.x, p.x, u), lerp(this.from.y, 1.35, u) + Math.sin(u * Math.PI) * 0.3, lerp(this.from.z, p.z, u));
        if (u >= 1) {
          this.has = 1;
          this.re = this.thrown = 0;
          this.rb.visible = false;
          r.a.stop();
        }
      }
    }
    r.update(dt);
  }
  dispose() {
    this.coach.dispose();
    this.reb.dispose();
    this.cb.removeFromParent();
    this.rb.removeFromParent();
  }
}
// Three teammates who can shoot, run and pass.
export const mates = (app, group, hoop, dir = 1) =>
  others(app)
    .slice(0, 3)
    .map((i, n) => Object.assign(shooter(app, group, hoop, dir, 0, {}, userLook(app, i)), { n, id: i, wait: n * 0.9 + 0.4 }));
// Keeps a teammate shooting from the given spots.
export function work(d, dt, spots, pace = 1) {
  if (d.st === 'charge' && d.rel == null && d.c > 0.69 + ((d.shots * 7) % 5) * 0.03) d.release();
  if (d.st === 'ready' && !d.moving && !d.feed && (d.wait -= dt) < 0) {
    if (d.shot1) {
      d.at = (d.at ?? d.n) + 1;
      d.spot(...spots[d.at % spots.length]);
    } else d.press();
    d.shot1 = !d.shot1;
    d.wait = (0.5 + ((d.shots * 3 + d.n) % 4) * 0.25) * pace;
  }
}

const SPOTS = [
  [11.9, 6.9],
  [7.6, 5.1],
  [5.5, 0],
  [7.6, -5.1],
  [11.9, -6.9],
];
const GATES = [
  [2.6, 1.1],
  [4.4, -1.1],
  [6.2, 1.1],
  [8, -1.1],
  [9.8, 1.1],
  [8, -1.1],
  [6.2, 1.1],
  [4.4, -1.1],
];
// What a team does before a game, in the order it does it. want: a good count for the time.
const DRILLS = [
  { k: 'lay', name: 'Layup lines', how: 'Hold to drive, let go at the rim', want: 4 },
  { k: 'weave', name: 'Ball handling', how: 'Dribble through the cones', want: 13 },
  { k: 'slide', name: 'Defensive slides', how: 'Slide where Coach points', want: 8 },
  { k: 'pass', name: 'Passing', how: 'Hit the teammate calling for it', want: 7 },
  { k: 'shoot', name: 'Catch and shoot', how: 'Off the pass, up in rhythm', want: 4 },
  { k: 'ft', name: 'Free throws', how: 'Two dribbles, breathe, let go in the green', want: 6 },
];
const EACH = 14;
export class Workout extends Shift {
  get dur() {
    return 0;
  }
  setup() {
    this.title = 'Team warm-up';
    this.goal = 'Six short drills with the team. Get hot before tip-off.';
    const m = this.m,
      g = m.group;
    // Their team takes the far end; this end is ours.
    this.app.poseWarmup(2);
    m.ballLock = true;
    this.d = new Drill(this, g, m.arena.hoops[1], 1, {
      look: userLook(this.app),
      r: this.app.rosters[this.app.sel.mine][mySpot(this.app)].r,
      ball: m.ball,
    });
    this.pals = mates(this.app, g, m.arena.hoops[1]);
    this.crew = new Crew(this.app, g, () => this.d, this.pals);
    this.cones = GATES.slice(0, 5).map(() => {
      const c = new T.Group();
      add(c, cyl(0.03, 0.13, 0.3, 20), M(0xff7a1f, 0.6), 0, 0.16, 0);
      add(c, cyl(0.16, 0.16, 0.02, 20), M(0xff7a1f, 0.6), 0, 0.01, 0);
      g.add(c);
      return c;
    });
    this.disc = new T.Mesh(
      new T.RingGeometry(0.42, 0.56, 40).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0x3cff8a, transparent: true, opacity: 0.9 }),
    );
    g.add(this.disc);
    this.tally = DRILLS.map(() => 0);
    this.i = -1;
    this.skip();
  }
  // Do something a moment from now, in shift time.
  after(s, fn) {
    (this.jobs ??= []).push([this.t + s, fn]);
  }
  // On to the next one: also what "Skip ahead" does.
  skip() {
    if (this.i >= DRILLS.length - 1) return void (this.fin = true);
    this.i++;
    const D = (this.D = DRILLS[this.i]),
      k = D.k,
      d = this.d,
      crew = this.crew;
    this.left = EACH;
    this.go = 1.3;
    this.n = 0;
    this.fly = this.open = null;
    this.openT = 1.2;
    this.ui.pinSet([]);
    this.app.meter(null);
    if (this.i) this.au.whistle(1);
    this.ui.big(D.name, `${D.how}  ·  ${this.i + 1} of ${DRILLS.length}`, 1500);
    // Fresh start: whatever was being thrown up is over.
    for (const q of [d, ...this.pals]) {
      q.st = 'ready';
      q.c = -1;
      q.rel = q.over = q.eye = q.feed = null;
      q.y = q.vy = 0;
      q.noBall = 0;
      q.ball.visible = true;
      q.ft = 0;
      q.a.stance = 'idle';
      q.trick = k === 'lay' ? 'layup' : 'normal';
      q.shot1 = 0;
      q.step = 0;
    }
    d.ft = k === 'ft' ? 1 : 0;
    d.source = () => crew.feed();
    crew.pose = crew.stay = null;
    const put = L => this.pals.forEach((p, i) => p.spot(...L[i]));
    if (k === 'lay') {
      d.spot(6.4, 4.4);
      crew.stay = [6.6, 0];
      put([
        [4.6, 5.4],
        [4.6, -5.4],
        [6.4, -4.4],
      ]);
    }
    if (k === 'weave') {
      d.spot(0.8, 0);
      crew.stay = [6.2, 3];
      crew.pose = ['clap', {}, true];
      put([
        [2, 5],
        [2, -5],
        [4, 6.6],
      ]);
    }
    if (k === 'slide') {
      d.spot(7.4, 0);
      crew.stay = [11, 0];
      put([
        [9.2, 0],
        [9.2, 2.6],
        [9.2, -2.6],
      ]);
      for (const q of [d, ...this.pals]) {
        q.noBall = 1;
        q.ball.visible = false;
        q.a.stance = 'def';
        q.eye = [16, 0];
      }
    }
    if (k === 'pass') {
      d.spot(5, 0);
      crew.stay = [3.4, 3];
      crew.pose = ['hips', {}, true];
      put([
        [9.6, -5],
        [11.4, 0],
        [9.6, 5],
      ]);
      for (const p of this.pals) {
        p.noBall = 1;
        p.ball.visible = false;
        p.eye = [5, 0];
      }
    }
    if (k === 'shoot') d.spot(...SPOTS[0]);
    if (k === 'ft') {
      d.spot(C.FT - 0.12, 0);
      crew.stay = [6.8, 3.4];
      put([
        [10.4, 2.9],
        [11.6, -2.9],
        [10.2, -2.9],
      ]);
      for (const p of this.pals) {
        p.noBall = 1;
        p.ball.visible = false;
        p.eye = [RIM, 0];
        p.over = 'hips';
      }
    }
    this.cones.forEach((c, i) => {
      c.visible = k === 'weave' || (k === 'slide' && i < 2);
      if (k === 'weave') c.position.set(GATES[i][0], 0, 0);
      else c.position.set(7.4, 0, i ? 3.4 : -3.4);
    });
    this.side = 1;
  }
  get moves() {
    return this.D.k === 'weave' || this.D.k === 'slide';
  }
  controls() {
    const k = this.D.k;
    if (k === 'pass') return { choices: ['Left', 'Middle', 'Right'].map((label, i) => ({ label, icon: '🏀', on: this.open === i })) };
    if (this.moves) return { stick: true, slots: {} };
    return { slots: { shoot: k === 'lay' ? 'Hold to drive, let go at the rim' : 'Shoot' } };
  }
  down(s) {
    if (s !== 'shoot' || this.moves || this.D.k === 'pass' || this.go > 0) return;
    const d = this.d;
    if (d.st === 'ready' && !d.feed) this.quick = this.t - (this.got || 0) < 1.3;
    d.press();
  }
  up(s) {
    if (s === 'shoot') this.d.release();
  }
  shot() {
    this.n++;
    const k = this.D.k,
      d = this.d,
      i = this.i;
    this.after(k === 'lay' ? 0.7 : 0.45, () => {
      if (this.i !== i) return;
      if (k === 'lay') d.spot(6.4, this.n % 2 ? -4.4 : 4.4);
      if (k === 'shoot') d.spot(...SPOTS[this.n % 5]);
      this.got = this.t + 1;
    });
  }
  landed(ok) {
    if (!['lay', 'shoot', 'ft'].includes(this.D.k)) return;
    this.best = Math.max(this.best, this.d.run);
    if (!ok) return void this.bad++;
    this.good++;
    this.tally[this.i]++;
    if (this.D.k === 'shoot' && this.quick) this.hit('In rhythm', 6);
    else this.pts += 5;
    if (this.good % 3 === 0) this.pals[this.good % 3].over = null;
  }
  choice(i) {
    if (this.D.k !== 'pass' || this.fly || this.go > 0 || i > 2 || this.d.feed) return;
    const p = this.pals[i],
      d = this.d;
    this.fly = { i, t: 0, ok: i === this.open };
    d.over = 'pass';
    d.a.play('pass');
    d.noBall = 1;
    this.fly.y = d.ball.position.y;
    if (this.fly.ok) {
      const fast = this.t - this.opAt < 0.7;
      this.tally[this.i]++;
      this.good++;
      if (fast) this.hit('Saw it early', 6);
      else this.au.ok();
      p.over = 'catch';
    } else {
      this.bad++;
      this.miss('Wait for the call');
    }
    this.open = null;
    this.ui.pinSet([]);
  }
  pilot(P) {
    const d = this.d,
      m = P.app.input.auto,
      k = this.D.k;
    if (this.go > 0) return true;
    if (this.moves) {
      const [x, z] = this.aim2;
      m.y = clamp((x - d.x) * 2, -1, 1);
      m.x = clamp((z - d.z) * 2, -1, 1);
      return true;
    }
    if (k === 'pass') return (this.open != null && P.ready(0.35) && this.choice(this.open), true);
    if (d.st === 'ready' && !d.moving && !d.feed && P.ready(0.25)) this.down('shoot');
    if (d.st === 'charge' && d.rel == null && d.c > 0.765) this.up('shoot');
    return true;
  }
  // Where your feet should be going.
  get aim2() {
    return this.D.k === 'weave' ? GATES[this.d.step % GATES.length] : [7.4, 3.4 * this.side];
  }
  update(dt) {
    const d = this.d,
      k = this.D.k,
      crew = this.crew;
    if (!d) return;
    const due = this.jobs?.filter(j => j[0] <= this.t);
    if (due?.length) {
      this.jobs = this.jobs.filter(j => j[0] > this.t);
      due.forEach(j => j[1]());
    }
    if (this.go > 0) this.go -= dt;
    else if ((this.left -= dt) <= 0) {
      // Let a shot in the air come down first.
      if (this.left < -1.5 || (!d.fly && d.st !== 'charge')) return this.skip();
    }
    const I = this.app.input.move;
    this.disc.visible = this.moves;
    if (this.moves) {
      if (this.go <= 0) {
        const v = k === 'slide' ? 0.75 : 1;
        d.tx = clamp(d.x + I.y * v, 0, 11.5);
        d.tz = clamp(d.z + I.x * v, -6.5, 6.5);
        // Low and wide: slides go sideways, not for a run.
        if (k === 'slide') d.tx = clamp(d.tx, 6.8, 8);
      }
      const [x, z] = this.aim2;
      this.disc.position.set(x, 0.02, z);
      this.disc.scale.setScalar(1 + Math.sin(this.t * 7) * 0.06);
      if (Math.hypot(d.x - x, d.z - z) < 0.55 && this.go <= 0) {
        this.tally[this.i]++;
        this.good++;
        this.pts += 4;
        d.step++;
        this.au.tone(620 + (this.tally[this.i] % 6) * 70, 0.07, { v: 0.12 });
        if (k === 'slide') this.side = Math.random() < 0.78 ? -this.side : this.side;
        if (k === 'slide') d.step % 5 === 0 && this.ui.toast(pickOne(['Stay low!', 'Do not cross your feet', 'Hands up!']));
      }
      // Coach shows the way with an arm. He faces you, so his left is your right.
      if (k === 'slide') {
        crew.pose = ['point', { hold: 0.5 }, true];
        const a = crew.coach;
        if (!a.path.length) a.yaw = -Math.PI / 2 + this.side * 0.7;
      }
    }
    if (k === 'pass') this.passing(dt);
    // ---- the others, doing the same thing
    this.pals.forEach((p, i) => {
      if (this.go > 0.5) return;
      if (k === 'lay')
        work(
          p,
          dt,
          [
            [6, i === 1 ? -4.8 : 4.9],
            [5.4, i === 1 ? 5.2 : -5],
          ],
          2.2,
        );
      if (k === 'shoot') work(p, dt, SPOTS.map(([x, z]) => [RIM + (x - RIM) * 0.72, z * 0.72]).slice(i, i + 2), 1.5);
      if (k === 'weave' && !p.moving) p.spot(p.step++ % 2 ? 1.6 : 9.4, [5, -5, 6.6][i]);
      if (k === 'slide') p.spot(i ? 9 : 9.9, clamp(d.z * 0.9, -3.2, 3.2) + [-4.2, 2.4, -2.2][i]);
      if (k === 'ft') p.over = d.last?.ok && d.last.dn && d.last.t < d.last.T + 1.1 ? 'clap' : 'hips';
    });
    crew.update(dt);
    if (k === 'slide' && !crew.coach.path.length) crew.coach.yaw = -Math.PI / 2 + this.side * 0.7;
    d.update(dt);
    this.pals.forEach(p => p.update(dt));
    if (d.feed) this.got = this.t;
    this.task(
      this.go > 0 ? D1(this.D) : k === 'slide' ? `Slide ${this.side > 0 ? 'right' : 'left'}` : this.D.how,
      `${this.D.name}  ·  ${Math.max(0, Math.ceil(this.left))} s`,
    );
  }
  passing(dt) {
    const d = this.d,
      f = this.fly;
    if (this.go > 0) return;
    this.openT -= dt;
    if (this.open == null && this.openT < 0 && !f && !d.feed) {
      this.open = Math.floor(Math.random() * 3);
      this.opAt = this.t;
      this.openT = 1.9 - this.app.opt.level * 0.25;
      this.pals.forEach((p, i) => (p.over = i === this.open ? 'call4ball' : null));
      this.ui.pinSet([{ pos: V.clone().copy(this.pals[this.open].h.root.position).setY(2.5), label: 'HERE', cls: 'hot' }]);
    } else if (this.open != null && this.openT < 0) {
      this.pals[this.open].over = null;
      this.open = null;
      this.openT = 0.4;
      this.bad++;
      this.ui.pinSet([]);
    }
    if (!f) return;
    const p = this.pals[f.i];
    f.t += dt / 0.4;
    if (f.t < 1) return void d.ball.position.set(lerp(5.4, p.x - 0.35, f.t), 1.35 + Math.sin(f.t * Math.PI) * 0.2, lerp(0, p.z * 0.95, f.t));
    if (!f.got) {
      f.got = 1;
      p.over = 'catch';
      this.au.bounce(0.2);
    }
    if (f.t < 1.7) return;
    p.over = 'pass';
    this.after(0.4, () => this.D.k === 'pass' && p.over === 'pass' && (p.over = null));
    d.noBall = 0;
    d.over = null;
    d.give(d.ball.position, 0);
    this.fly = null;
    this.openT = 0.45;
  }
  camera(dt) {
    const d = this.d,
      k = this.D.k,
      v = d.view(9.2);
    let pose = [v.p, v.l, v.f, 3];
    if (k === 'lay') {
      const s = d.from && d.st !== 'ready' ? d.from.z : d.z;
      pose = [[Math.min(d.x - 4.2, 5), 2.6, clamp(s * 1.3, -6.5, 6.5)], [lerp(d.x, RIM, 0.55), 1.7, d.z * 0.4], 54, 3];
    }
    if (this.moves) pose = [[d.x - 5.4, 3.1, d.z * 0.55], [d.x + 3.5, 0.9, d.z * 0.4], 52, 4];
    if (k === 'pass') pose = [[1.2, 2.7, -0.9], [9.5, 1.3, 0], 52, 3];
    this.m.camera(this.app.stage.camera, dt, this.sim, { mode: 'Custom', look: 1, pose });
  }
  status() {
    return `Drill ${this.i + 1} of ${DRILLS.length}`;
  }
  // 0..1 for each drill, against a good count for the time.
  get marks() {
    const e = [0.75, 1, 1.15][this.app.opt.level];
    return DRILLS.map((q, i) => clamp(this.tally[i] / (q.want * e)));
  }
  end() {
    this.d.dispose();
    this.pals.forEach(p => p.dispose());
    this.crew.dispose();
    this.cones.forEach(c => c.removeFromParent());
    this.disc.removeFromParent();
    this.d = null;
    this.ui.pinSet([]);
    this.m.ballLock = false;
    this.app.day.hot = this.marks.reduce((a, b) => a + b, 0) / DRILLS.length;
  }
  result() {
    const k = this.marks.reduce((a, b) => a + b, 0) / DRILLS.length;
    return {
      grade: Math.round(clamp(0.3 + k * 0.72) * 100),
      lines: [...DRILLS.map((q, i) => [q.name, this.tally[i]]), ['Tip-off boost', k > 0.7 ? 'Hot start' : k > 0.35 ? 'Loose' : 'Cold']],
    };
  }
}
const D1 = D => `Next: ${D.name}`;
