// Skill contests on the main floor: three-point racks and a dunk contest, each
// against three rivals, with the crowd and scoreboard live.
import * as T from 'three';
import { Drill } from './drill.js';
import { Shift, userLook } from './shift.js';
import { Human } from './human.js';
import { Animator, clamp, lerp, ss } from './anim.js';
import { Actor } from './people.js';
import { M, rbox } from './venues.js';
import { C } from './sim.js';
import { rosters, kit, look, abbr } from './data.js';
import { h } from './ui.js';

const V = new T.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);
const last = name => name.split(' ').pop();

// Best players in the country for a skill, skipping the user's own club.
export function field(app, skill, count) {
  const all = [];
  rosters.forEach((R, t) => t !== app.sel.mine && R.slice(0, 5).forEach((p, i) => all.push({ t, i, p, v: skill(p.r) })));
  all.sort((a, b) => b.v - a.v);
  const pool = all.slice(0, 24);
  const out = [];
  while (out.length < count) {
    const x = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    if (!out.some(o => o.t === x.t)) out.push(x);
  }
  return out;
}

class Contest extends Shift {
  constructor(app, pick) {
    super(app, 'pre');
    this.pick = pick;
    this.props = [];
    this.guests = [];
  }

  get dur() {
    return 0;
  }

  rivals(list, places) {
    this.field = [{ me: 1, name: rosters[this.app.sel.mine][this.pick].name, club: this.app.sel.mine, total: 0 }];
    list.forEach((r, i) => {
      const L = look(r.t, r.i, r.p.pos);
      const K = kit(r.t, true);
      const a = new Actor({
        ...L,
        headband: L.headband ? K.alt : null,
        uniform: { ...K, team: abbr(r.t) },
        name: last(r.p.name),
        number: r.p.number,
      });
      const [x, z] = places[i];
      a.at(x, z, Math.atan2(9 - x, -z));
      a.play(['hips', 'fold', 'clap'][i % 3]);
      this.m.group.add(a.root);
      this.guests.push(a);
      this.field.push({ name: r.p.name, club: r.t, total: 0, r: r.p.r });
    });
  }

  stageFloor() {
    this.app.pose('idle', S => S.pl.forEach((p, i) => ((p.x = 60 + i), (p.z = 60))));
    this.m.showRefs = false;
    this.m.ballLock = true;
    this.m.staff.slice(0, 2).forEach(s => (s.root.visible = false));
    this.m.boardLock = 1;
  }

  table(title, note) {
    this.node?.remove();
    const rows = [...this.field].sort((a, b) => b.total - a.total);
    this.node = h(
      'div.standing',
      {},
      h('b', {}, title),
      rows.map(r =>
        h(
          'div' + (r.me ? '.me' : ''),
          {},
          h('span', {}, last(r.name)),
          h('i', {}, abbr(r.club)),
          h('b', {}, r.shown === false ? '–' : String(r.total)),
        ),
      ),
      note ? h('small', {}, note) : null,
    );
    this.ui.root.insertBefore(this.node, this.ui.touch);
  }

  end() {
    this.dead = 1;
    this.node?.remove();
    this.cards?.remove();
    this.guests.forEach(g => g.dispose());
    this.props.forEach(p => p.removeFromParent());
    this.m.boardLock = 0;
    this.m.ballLock = false;
    this.app.meter(null);
    this.app.poseClear();
  }

  finish(name, trophy) {
    const rows = [...this.field].sort((a, b) => b.total - a.total);
    const place = rows.findIndex(r => r.me) + 1;
    this.won = place === 1;
    if (this.won) {
      this.app.trophy(trophy);
      this.app.party();
      this.au.roar(1);
      this.m.arena.cheer(1.1, 6);
    }
    this.m.arena.board({ big: this.won ? 'CHAMPION' : last(rows[0].name).toUpperCase(), line: name });
    this.lines = rows.map((r, i) => [`${i + 1}. ${r.name}`, r.total]);
    this.grade_ = [100, 80, 62, 45][place - 1];
    this.fin = true;
  }

  result() {
    return { grade: this.grade_ ?? 0, lines: this.lines, place: this.won ? 1 : 2 };
  }
}

const RACKS = [
  [11.9, 7.05],
  [7.3, 5.35],
  [5.15, 0],
  [7.3, -5.35],
  [11.9, -7.05],
];

export class ThreeContest extends Contest {
  setup() {
    this.title = 'Three-point contest';
    this.stageFloor();
    const m = this.m;
    const me = rosters[this.app.sel.mine][this.pick];
    this.rivals(
      field(this.app, r => r.threePointer, 3),
      [
        [1.5, 5.6],
        [0.6, 6.4],
        [1.4, -5.8],
      ],
    );
    this.d = new Drill(this, m.group, m.arena.hoops[1], 1, { look: userLook(this.app, this.pick), r: me.r, ball: m.ball });
    const wood = M(0x9aa3ae, 0.35, 0.7);
    const ballM = m.ball.material;
    this.gold = ballM.clone();
    this.gold.color.set(0xffd34d);
    this.gold.map = null;
    this.gold.emissive.set(0x553300);
    this.plain = ballM;
    this.racks = RACKS.map(([x, z]) => {
      const g = new T.Group();
      const a = Math.atan2(C.RX - x, -z);
      g.position.set(x + Math.sin(a + 1.57) * 0.95, 0, z + Math.cos(a + 1.57) * 0.95);
      g.rotation.y = a;
      for (const s of [-1, 1]) {
        const rail = new T.Mesh(rbox(0.03, 0.03, 1.5, 0.01), wood);
        rail.position.set(s * 0.09, 0.86, 0);
        const leg = new T.Mesh(rbox(0.04, 0.86, 0.04, 0.01), wood);
        leg.position.set(0, 0.43, s * 0.68);
        const foot = new T.Mesh(rbox(0.5, 0.04, 0.05, 0.01), wood);
        foot.position.set(0, 0.03, s * 0.68);
        g.add(rail, leg, foot);
      }
      const balls = [...Array(5)].map((_, i) => {
        const b = new T.Mesh(m.ball.geometry, i === 4 || (x === RACKS[4][0] && z === RACKS[4][1]) ? this.gold : ballM);
        b.position.set(0, 0.99, -0.56 + i * 0.28);
        b.rotation.set(i, i * 2, 0);
        b.castShadow = true;
        g.add(b);
        return b;
      });
      g.traverse(o => o.layers.enable(1));
      m.group.add(g);
      this.props.push(g);
      return balls;
    });
    // The next ball comes off the rack, not from a rebounder.
    this.d.source = () => {
      this.arm();
      const k = Math.min(24, this.n);
      return this.racks[Math.floor(k / 5)][k % 5].getWorldPosition(new T.Vector3());
    };
    this.round = 1;
    this.begin();
  }

  begin() {
    this.n = 0;
    this.pts = 0;
    this.clock = 60;
    this.wait = 0;
    this.phase = 'shoot';
    this.racks.forEach(r => r.forEach(b => (b.visible = true)));
    this.d.x = 4.6;
    this.d.z = 7;
    this.d.st = 'ready';
    this.d.run = 0;
    this.d.spot(...RACKS[0]);
    this.arm();
    this.ui.big(this.round === 1 ? 'ROUND ONE' : 'FINAL', this.round === 1 ? 'Top two go through' : 'Winner takes it', 1900);
    this.field.forEach(f => {
      f.total = 0;
      f.shown = f.me ? undefined : false;
    });
    this.table(this.round === 1 ? 'Round one' : 'Final', 'Gold counts double, and the last rack is all gold');
  }

  arm() {
    const k = this.n % 5;
    const rack = this.racks[Math.floor(this.n / 5)];
    if (!rack) return;
    rack[k].visible = false;
    this.d.fx.paint(this.m.ball, 0);
    // The last rack is all gold, so nobody is out of it until the end.
    this.m.ball.material = k === 4 || this.n > 19 ? this.gold : this.plain;
    for (const key of ['own', 'base', 'level']) delete this.m.ball.userData[key];
  }

  controls() {
    return this.phase === 'shoot' ? { slots: { shoot: 'Shoot' } } : { slots: { shoot: 'Continue' } };
  }

  down(s) {
    if (s !== 'shoot') return;
    if (this.phase === 'shoot') this.d.press();
    else if (this.wait > 1) this.advance();
  }

  up(s) {
    if (s === 'shoot') this.d.release();
  }

  shot(q, early) {
    this.d.last.money = this.n % 5 === 4 || this.n > 19;
    this.n++;
    if (q >= 1) this.app.input.rumble(0.4, 80);
    else this.ui.toast(early ? 'Early' : 'Late');
    if (this.n % 5 === 0 && this.n < 25) this.walkTo(this.n / 5);
  }

  walkTo(rack) {
    setTimeout(() => !this.dead && this.d.spot(...RACKS[rack]), 260);
  }

  landed(ok, three, f) {
    if (ok) {
      const v = f.money ? 2 : 1;
      this.pts += v;
      this.good++;
      this.m.arena.cheer(0.5 + v * 0.2, 1);
      if (f.money) this.ui.toast('Money ball', 'good');
    } else this.bad++;
    const me = this.field[0];
    me.total = this.pts;
    this.table(this.round === 1 ? 'Round one' : 'Final', `${25 - this.n} balls left`);
  }

  update(dt) {
    this.d.update(dt);
    this.guests.forEach(g => g.update(dt));
    if (this.phase === 'shoot') {
      this.clock -= dt;
      this.m.arena.board({ big: String(this.pts), line: `${Math.max(0, Math.ceil(this.clock))} SECONDS` });
      if ((this.clock <= 0 || this.n >= 25) && !this.d.fly && this.d.st !== 'charge') {
        this.phase = 'board';
        this.au.horn();
        this.reveal();
      }
    } else this.wait += dt;
  }

  reveal() {
    this.wait = 0;
    this.field.slice(1).forEach(f => {
      f.shown = false;
      const p = clamp(0.5 + (f.r.threePointer - 80) * 0.009 + [-0.09, 0, 0.07][this.app.opt.level], 0.3, 0.82);
      f.total = [...Array(25)].reduce((a, _, i) => a + (Math.random() < p ? (i % 5 === 4 || i > 19 ? 2 : 1) : 0), 0);
    });
    this.field.slice(1).forEach((f, i) =>
      setTimeout(
        () => {
          if (this.dead) return;
          f.shown = true;
          this.au.click();
          this.table(this.round === 1 ? 'Round one' : 'Final', i === this.field.length - 2 ? 'Press shoot to continue' : 'Rivals shooting');
        },
        500 + i * 650,
      ),
    );
  }

  advance() {
    if (this.field.some(f => f.shown === false)) return;
    if (this.round === 2) return this.finish('THREE-POINT CONTEST', 'three');
    const rows = [...this.field].sort((a, b) => b.total - a.total || (a.me ? -1 : 1));
    if (!rows.slice(0, 2).some(r => r.me)) {
      this.ui.toast('Not enough to reach the final', 'bad');
      return this.finish('THREE-POINT CONTEST', 'three');
    }
    this.field = [rows.find(r => r.me), rows.find(r => !r.me)];
    this.round = 2;
    this.begin();
  }

  status() {
    return this.phase === 'shoot' ? `${this.pts} points, ${Math.max(0, Math.ceil(this.clock))}s` : 'Scores are in';
  }

  camera(dt) {
    const v = this.d.view(9.2);
    this.m.camera(this.app.stage.camera, dt, this.sim, { mode: 'Custom', pose: [v.p, v.l, v.f, 3] });
  }

  end() {
    this.d.dispose();
    this.m.ball.material = this.plain;
    for (const key of ['own', 'base', 'level']) delete this.m.ball.userData[key];
    this.gold.dispose();
    super.end();
  }
}

export const DUNKS = [
  { id: 'power', name: 'Two-hand', icon: '💪', d: 0.5, two: true, win: 0.1 },
  { id: 'tomahawk', name: 'Tomahawk', icon: '🪓', d: 0.62, win: 0.085 },
  { id: 'windmill', name: 'Windmill', icon: '🌀', d: 0.76, win: 0.07 },
  { id: 'spin', name: '360', icon: '🔄', d: 0.86, win: 0.06, turn: Math.PI * 2 },
  { id: 'legs', name: 'Between the legs', icon: '⚡', d: 1, win: 0.05 },
];

export class DunkContest extends Contest {
  setup() {
    this.title = 'Dunk contest';
    this.stageFloor();
    const m = this.m;
    this.rivals(
      field(this.app, r => r.drivingDunk, 3),
      [
        [4.6, -6.2],
        [3.6, -6.5],
        [2.6, -6.2],
      ],
    );
    const L = userLook(this.app, this.pick);
    this.h = new Human(L);
    this.a = new Animator(this.h);
    this.h.root.traverse(o => o.layers.enable(1));
    m.group.add(this.h.root);
    this.top = clamp(3.32 - this.h.height * 1.235, 0.4, 1.2);
    this.round = 0;
    this.used = [];
    this.table('Dunk contest', 'Three dunks each');
    this.idle();
  }

  idle() {
    this.st = 'pick';
    this.x = 1.2;
    this.z = -0.6;
    this.y = 0;
    this.v = 0;
    this.f = 0;
    this.k = 0;
    this.cards?.remove();
    this.cards = null;
    this.a.stop();
    this.ui.big(`DUNK ${this.round + 1} OF 3`, 'Pick your dunk', 1500);
  }

  controls() {
    if (this.st === 'pick')
      return {
        choices: DUNKS.map(d => ({ icon: d.icon, label: d.name, sub: this.used.includes(d.id) ? 'Used' : `Up to ${Math.round(40 + d.d * 10)}` })),
      };
    return this.st === 'run'
      ? { slots: { shoot: 'Take off' } }
      : this.st === 'air'
        ? { slots: { shoot: 'Slam' } }
        : this.st === 'score'
          ? { slots: { shoot: 'Continue' } }
          : {};
  }

  choice(i) {
    if (this.st !== 'pick' || !DUNKS[i]) return;
    this.dk = DUNKS[i];
    this.st = 'run';
    this.q1 = this.q2 = null;
    this.au.roar(0.4);
  }

  // 0..1 along the run-up; .78 is the ideal take-off spot.
  get gauge() {
    return clamp((this.x - 1.2) / (RUN - 1.2));
  }

  quality(c, w) {
    const e = Math.abs(c - 0.78);
    return e < w ? 1 : clamp(1 - (e - w) / 0.22);
  }

  down(s) {
    if (s !== 'shoot') return;
    if (this.st === 'run' && this.gauge > 0.3) this.jump();
    else if (this.st === 'air' && this.q2 == null) {
      this.e2 = this.u - 0.78;
      this.q2 = this.quality(this.u, this.dk.win * 1.25);
      this.au.click();
    } else if (this.st === 'score' && this.wait > 1.1) this.next();
  }

  jump() {
    this.e1 = this.gauge - 0.78;
    this.q1 = this.quality(this.gauge, this.dk.win);
    this.st = 'air';
    this.u = 0;
    this.x0 = this.x;
    this.z0 = this.z;
    this.app.input.rumble(0.4, 90);
  }

  land() {
    const good = this.q2 ?? 0;
    this.ok = good > 0.32 && this.q1 > 0.12;
    const hoop = this.m.arena.hoops[1];
    hoop.rattle(this.ok ? 1.8 : 0.8);
    this.fall = this.ok ? [0, -6, 0] : [-3.5, 3.2, 1.2];
    if (this.ok) {
      hoop.swish(1.7);
      this.au.boom();
      this.au.roar(1);
      this.m.arena.cheer(1.1, 4);
      this.m.shake = 0.4;
      this.app.input.rumble(1, 260);
    } else {
      this.au.rim();
      this.au.aww();
    }
    const repeat = this.used.includes(this.dk.id) ? 0.55 : 0;
    this.used.push(this.dk.id);
    const base = this.ok ? 7.1 + this.dk.d * 1.75 + (this.q1 + good) * 0.62 - repeat : 5.6 + this.dk.d * 0.6;
    this.marks = [...Array(5)].map(() => clamp(Math.round(base + rnd(-0.45, 0.45)), 5, 10));
    this.wait = 0;
    this.st = 'hang';
  }

  score() {
    this.st = 'score';
    this.wait = 0;
    const sum = this.marks.reduce((a, b) => a + b, 0);
    this.field[0].total += sum;
    this.field.slice(1).forEach(f => {
      const s = clamp((f.r.drivingDunk - 70) / 30) * 5 + [-2, 0, 2][this.app.opt.level];
      f.total += Math.round(clamp(38 + s + rnd(-3, 6), 28, 50));
    });
    if (sum >= 44) this.good++;
    else this.bad++;
    this.cards = h(
      'div.judges',
      {},
      this.marks.map((m, i) => h('b', { style: `animation-delay:${i * 0.13}s` }, String(m))),
      h('span', {}, `${this.dk.name}: ${sum}`),
    );
    // The judges tell you what cost you, so the next one can be better.
    const say = (q, e, a, b) => (q == null ? 'You never finished it' : q >= 1 ? null : e < 0 ? a : b),
      why = say(this.q1, this.e1, 'You took off too soon', 'You ran under the rim') || say(this.q2, this.e2, 'Slammed too early', 'Slammed too late');
    this.ui.toast(why || 'Perfect takeoff, perfect finish', why ? '' : 'good');
    this.ui.root.insertBefore(this.cards, this.ui.touch);
    this.m.arena.board({ big: String(sum), line: this.ok ? this.dk.name.toUpperCase() : 'MISSED' });
    this.table(`After dunk ${this.round + 1}`);
    this.a.play(sum >= 45 ? 'flex' : this.ok ? 'fistpump' : 'dejected');
    this.guests.forEach((g, i) => g.play(sum >= 44 ? ['handsup', 'clap', 'fistpump'][i % 3] : 'clap'));
  }

  next() {
    this.cards?.remove();
    if (++this.round >= 3) return this.finish('DUNK CONTEST', 'dunk');
    this.idle();
  }

  update(dt) {
    const { a, h: man } = this;
    const R = man.root;
    const ball = this.m.ball;
    ball.visible = true;
    this.guests.forEach(g => g.update(dt));
    this.wait = (this.wait || 0) + dt;
    a.dribble = null;
    let vx = 0;
    let yaw = Math.PI / 2;
    if (this.st === 'pick') a.play('triple', {}, true);
    if (this.st === 'run') {
      a.stop();
      this.v = Math.min(6.4, this.v + dt * 5);
      vx = this.v;
      this.x += vx * dt;
      this.z = lerp(this.z, 0, dt);
      this.f += dt * 1.9;
      a.dribble = { f: this.f, side: 1 };
      this.app.meter(V.set(this.x, 1.5, this.z), this.gauge, 0.78, this.dk.win);
      if (this.x >= RUN) this.jump();
    }
    if (this.st === 'air') {
      this.u += (dt / 1.02) * (this.u > 0.42 ? 0.55 : 1);
      const u = Math.min(1, this.u);
      const e = u * 0.55 + ss(0, 1, u) * 0.45;
      this.x = lerp(this.x0, C.RX - 0.5, e);
      this.z = lerp(this.z0, 0, e);
      this.y = this.top * Math.sin(clamp(u * 0.57) * Math.PI) * (1 + 0.22 * Math.sin(u * Math.PI));
      yaw += (this.dk.turn || 0) * ss(0.12, 0.84, u);
      a.action = 'dunk';
      a.opt = { two: this.dk.two, style: this.dk.id };
      a.at = u * 0.72 - Math.min(dt, 0.1);
      if (this.u > 0.45) this.app.meter(V.set(this.x, this.y + 1.7, this.z), u, 0.78, this.dk.win * 1.25);
      else this.app.meter(null);
      if (u >= 1) this.land();
    }
    if (this.st === 'hang') {
      this.app.meter(null);
      a.action = 'dunk';
      const t = this.wait;
      a.at = 0.72 + Math.min(t, 0.6) - Math.min(dt, 0.1);
      if (t > (this.ok ? 0.55 : 0.05)) this.y = Math.max(0, this.y - dt * (2 + t * 5));
      if (t > 1.5) {
        a.stop();
        this.score();
      }
    }
    R.position.set(this.x, this.y, this.z);
    R.rotation.y = this.st === 'score' ? lerp(R.rotation.y, 0.4, dt * 4) : yaw;
    a.y = this.y;
    a.update(dt, 0, vx);
    if (this.st === 'hang' || this.st === 'score') {
      const f = this.fall;
      const b = ball.position;
      if (this.wait < 0.03 && this.st === 'hang') b.set(C.RX, 3.05, 0);
      f[1] -= C.G * dt;
      b.x += f[0] * dt;
      b.y += f[1] * dt;
      b.z += f[2] * dt;
      if (b.y < 0.121) {
        b.y = 0.121;
        if (Math.abs(f[1]) > 1) this.au.bounce(0.6);
        f[1] *= -0.6;
        f[0] += (Math.random() - 0.6) * 0.5;
      }
    } else {
      R.updateMatrixWorld(true);
      a.ballWorld(ball.position);
      ball.position.y = Math.max(0.121, ball.position.y);
    }
  }

  camera(dt) {
    const air = this.st === 'air' || this.st === 'hang';
    const port = innerHeight > innerWidth;
    const pose = air
      ? [[C.RX - 2.6, 1.5, 4.6], [this.x + 0.3, 1.5 + this.y * 0.9, 0], port ? 56 : 52, 5]
      : this.st === 'score'
        ? [[this.x - 1.4, 1.6, 4.2], [this.x, 1.3, 0], 44, 4]
        : port
          ? [[this.x - 4.6, 2.3, 1.5], [this.x + 2, 1.35, -0.2], 58, 4]
          : [[this.x - 3.4, 2.3, 4], [this.x + 2.4, 1.5, 0], 50, 4];
    this.m.camera(this.app.stage.camera, dt, this.sim, { mode: 'Custom', pose });
  }

  status() {
    return `Dunk ${Math.min(3, this.round + 1)} of 3, ${this.field[0].total} points`;
  }

  end() {
    this.h.dispose();
    super.end();
  }
}
const RUN = 9.6;
