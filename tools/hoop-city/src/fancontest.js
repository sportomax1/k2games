// Contests for the fans: a dizzy race, musical chairs, a dance-off and a hunt through the
// rafters, plus the walk to half court. Played at halftime as a fan, or from the Contests menu.
import * as T from 'three';
import { Floor } from './walk.js';
import { npc } from './people.js';
import { M, rbox } from './venues.js';
import { clamp, lerp } from './anim.js';
import { pickOne, shuffle } from './shift.js';
import { legacy, askLegend } from './rafters.js';
import { city, nick, abbr } from './data.js';
import { load as read, save as write } from './store.js';
import { C } from './sim.js';

export const FANS = [
  { k: 'shot', icon: '🎯', label: 'Half-court challenge', sub: 'Four shots, $500 on the last' },
  { k: 'dizzy', icon: '🌀', label: 'Dizzy bat race', sub: 'Spin, stagger, score' },
  { k: 'chairs', icon: '🪑', label: 'Musical chairs', sub: 'Last one sitting wins' },
  { k: 'dance', icon: '🕺', label: 'Dance-off', sub: 'The crowd picks the winner' },
  { k: 'legends', icon: '🏟️', label: 'Rafter hunt', sub: 'Find the legends overhead' },
];
const BEST = 'k2-hoopcity-fan';
export const fanWins = () => read(BEST, {});
const TOP = [0xe4572e, 0x2e86ab, 0xf3a712, 0x7b2d8b, 0x37a35b, 0x1f3a5f];
const RIVAL = ['Dana', 'Theo', 'Priya', 'Marcus', 'Jo', 'Eli'];

export class FanShow extends Floor {
  // kind: one of FANS, or nothing to let the player choose. Shot: the half-court class.
  constructor(app, key, kind, Shot) {
    super(app, key);
    this.kind = kind;
    this.Shot = Shot;
  }
  // A contest is over when somebody wins it.
  get dur() {
    return 0;
  }
  setup() {
    this.title = 'Fan contest';
    this.goal = this.kind ? '' : 'You got picked out of the crowd!';
    this.floor(npc(5, { top: this.m.kits[this.m.homeT].court }), {
      x: 0,
      z: 3,
      box: [-13.5, -6.8, 13.5, 7.4],
      cam: { h: 4.2, d: 7.2, f: 46, sx: 0.96, k: 1, ahead: 1.2, lim: [-13, 13] },
    });
    this.m.ballLock = true;
    this.m.hideBall = true;
    this.m.arena.spots(0.5);
    this.m.boardLock = 1;
    this.host = this.person(12, 1.6, 1.9, -0.6, { top: 0x15171c });
    this.host.play('mic');
    this.rows = [];
    this.wins = 0;
    if (this.kind) this.open1(this.kind);
    else {
      this.frozen = 1;
      this.m.arena.board({ big: 'FAN CONTEST', line: 'What will it be?' });
      this.task('You are on! Pick your contest', 'The whole building is watching');
    }
  }
  open1(k) {
    const F = FANS.find(f => f.k === k);
    if (k === 'shot') return this.app.beginShift(new this.Shot(this.app, this.key), this.role);
    this.kind = k;
    this.title = F.label;
    this.frozen = 0;
    this.m.arena.board({ big: F.label.toUpperCase(), line: F.sub });
    this.m.cutTo = 1;
    this[k]();
  }
  controls() {
    if (!this.kind) return { choices: FANS.map(({ icon, label, sub }) => ({ icon, label, sub })) };
    if (this.qm) return this.qm.controls();
    if (this.st === 'ring') return { slots: { shoot: 'Sit!' } };
    if (this.st === 'run') return { stick: true, eye: true, slots: this.near() ? { shoot: 'Lay it in' } : {} };
    return { eye: true, slots: {} };
  }
  choice(i) {
    if (!this.kind && FANS[i]) this.open1(FANS[i].k);
  }
  down(s) {
    if (this.qm) return this.qm.down(s);
    if (s !== 'shoot') return;
    if (this.st === 'ring') this.sitNow();
    else if (this.st === 'run' && this.near()) this.layup();
  }
  // How the autopilot plays this one.
  pilot(P) {
    if (!this.kind) return (P.ready(1.5) && this.choice(1 + Math.floor(Math.random() * (FANS.length - 1))), true);
    if (this.st === 'ring') {
      if (this.halt && !this.satMe && this.t - this.halt > 0.42) this.sitNow();
      return true;
    }
    if (this.st !== 'run' || !this.aim) return true;
    if (this.near()) return (P.ready(0.4) && this.layup(), true);
    const dx = this.aim.x - this.x,
      dz = this.aim.z - this.z - Math.sin(this.t * 2.2) * this.giddy * 0.9,
      d = Math.max(0.6, Math.hypot(dx, dz));
    P.push(this, dx / d, dz / d, 1);
    return true;
  }
  helpTick() {}
  // ---- dizzy bat race: best of three -------------------------------------------------------
  dizzy() {
    this.rival = this.person(21, -11.4, -1.6, Math.PI / 2, { top: 0x2e86ab });
    this.host.at(-13, 0.9, 1.2);
    const bat = z => {
      const b = new T.Mesh(
        new T.LatheGeometry(
          [
            [0, 0],
            [0.036, 0.01],
            [0.034, 0.3],
            [0.016, 0.62],
            [0.014, 0.84],
            [0.024, 0.86],
            [0, 0.88],
          ].map(p => new T.Vector2(...p)),
          20,
        ),
        M(0xc8965a, 0.5),
      );
      b.castShadow = true;
      return this.prop(b, -11.1, z);
    };
    this.bats = [bat(2.4), bat(-1.6)];
    this.line = this.prop(new T.Mesh(new T.PlaneGeometry(0.08, 9), new T.MeshBasicMaterial({ color: 0xffd34d })), -10.4, 0.4, 0.015);
    this.line.rotation.x = -Math.PI / 2;
    this.no = 0;
    this.lost = 0;
    this.spinUp();
  }
  spinUp() {
    this.no++;
    this.st = 'spin';
    this.x = -11.5;
    this.z = 2.4;
    this.me.yaw = this.me.root.rotation.y = Math.PI / 2;
    this.rival.at(-11.5, -1.6, Math.PI / 2);
    this.rSpin = 0;
    this.m.cutTo = 1;
    this.task(`Race ${this.no} of 3`, 'Ten spins around the bat, then run for the hoop');
    this.quiz({ k: 'mash', title: 'Spin around the bat!', label: 'Spin', pose: 'carry', n: 16, t: 6 }, ok => this.goRun(ok));
  }
  goRun(ok) {
    this.st = 'run';
    this.giddy = ok ? 1 : 1.35;
    this.t0 = this.t;
    // The other runner is every bit as dizzy.
    const pts = [];
    let z = -1.6;
    for (let x = -8.5; x < 11; x += 3.2) pts.push([x, (z = clamp(z + (Math.random() - 0.5) * 4.6, -5.8, 0))]);
    pts.push([11.4, -0.8]);
    this.rival.go(pts, (3.05 + this.no * 0.12) * (0.86 + this.rush * 0.14), () => this.theirs());
    this.au.whistle();
    this.task('Get to the hoop', 'Your legs have their own ideas: steer against the sway');
    this.aim = this.spot({ x: 11.3, z: 0.8, r: 1.25, y: 1.8 });
    if (!ok) this.ui.toast('Too many spins: extra dizzy', 'bad');
  }
  near() {
    return this.aim && this.dist(this.aim) < 1.3;
  }
  theirs() {
    if (this.st !== 'run' || this.gone) return;
    // Seeing two rims does not help the shooting.
    this.rival.face(C.RX, 0);
    this.rival.play('shoot');
    this.after(1.1, () => {
      if (this.st !== 'run') return;
      if (Math.random() < 0.52) this.raced(false);
      else {
        this.ui.toast('They missed! Go!', 'good');
        this.rival.play('dejected');
        this.after(1.5, () => this.theirs());
      }
    });
  }
  layup() {
    this.vx = this.vz = 0;
    this.quiz({ k: 'time', title: 'Pick a rim, any rim', label: 'Shoot', pose: 'shoot', n: 1 }, ok => {
      if (this.st !== 'run') return;
      if (ok) {
        this.m.arena.hoops[1].swish(1);
        this.au.swish();
        this.raced(true);
      } else {
        this.au.rim();
        this.ui.toast('Off the wrong rim. Again!', 'bad');
      }
    });
  }
  raced(won) {
    this.qm?.close();
    this.qm = null;
    this.frozen = 0;
    this.st = 'done';
    this.unspot(this.aim);
    this.aim = null;
    this.rival.path = [];
    if (won) {
      this.wins++;
      this.hit(`Race won in ${(this.t - this.t0).toFixed(1)}s`, 25);
      this.cheer(['flex', 'handsup']);
      this.rival.play('dejected');
    } else {
      this.lost++;
      this.miss('Beaten to it');
      this.rival.play('flex');
    }
    this.rows.push([`Race ${this.no}`, won ? 'Won' : 'Lost']);
    this.after(2.3, () => (this.wins > 1 || this.lost > 1 ? this.close1(this.wins > 1) : this.spinUp()));
  }
  // ---- musical chairs: six people, five chairs ---------------------------------------------
  chairs() {
    this.host.at(5.2, 3.6, -2);
    this.in = [];
    const names = shuffle(RIVAL);
    for (let i = 0; i < 5; i++) {
      const a = this.person(30 + i * 7, 0, 0, 0, { top: TOP[i] });
      a.nm = names[i];
      a.quick = 0.5 + Math.random() * 0.45;
      this.in.push(a);
    }
    this.seats = [];
    for (let i = 0; i < 5; i++) {
      const g = new T.Group(),
        m = M([0xe4572e, 0xf3a712, 0x37a35b, 0x2e86ab, 0x7b2d8b][i], 0.45);
      const part = (w, h, d, x, y, z) => {
        const o = new T.Mesh(rbox(w, h, d, 0.02), m);
        o.position.set(x, y, z);
        o.castShadow = true;
        g.add(o);
      };
      part(0.48, 0.06, 0.46, 0, 0.45, 0);
      part(0.48, 0.5, 0.05, 0, 0.76, -0.21);
      for (const x of [-0.2, 0.2]) for (const z of [-0.18, 0.18]) part(0.04, 0.44, 0.04, x, 0.22, z);
      this.seats.push(this.prop(g, 0, 0));
    }
    this.ang = 0;
    this.lap();
  }
  lap() {
    const n = this.in.length;
    this.st = 'ring';
    this.actT = 0;
    this.seats.forEach((g, i) => {
      g.visible = i < n;
      const a = (i / n) * Math.PI * 2;
      g.position.set(Math.sin(a) * 1.15, 0, Math.cos(a) * 1.15);
      g.rotation.y = a;
      g.who = null;
    });
    this.stopAt = this.t + 3 + Math.random() * 4.5;
    this.halt = 0;
    this.jail = 0;
    this.frozen = 1;
    this.in.forEach(a => (a.sat = 0));
    this.satMe = 0;
    this.au.loop('hype', 118);
    this.task(`${n + 1} people, ${n} chair${n > 1 ? 's' : ''}`, 'Wait for the music to stop, then sit');
  }
  sitNow() {
    if (this.satMe || this.t < this.jail) return;
    if (!this.halt) {
      this.jail = this.t + 0.8;
      this.slips = (this.slips || 0) + 1;
      this.ui.toast('The music is still going!', 'bad');
      this.au.tone(170, 0.14, { v: 0.14 });
      return;
    }
    this.react = this.t - this.halt;
    if (this.react < 0.4) {
      this.pts += 10;
      this.ui.toast(`${this.react.toFixed(2)}s. Cat-like`, 'good');
    }
    this.seat(null);
  }
  // Nearest free chair to whoever got there.
  seat(a) {
    const px = a ? a.root.position.x : this.x,
      pz = a ? a.root.position.z : this.z;
    const g = this.seats
      .filter(q => q.visible && !q.who)
      .sort((p, q) => Math.hypot(p.position.x - px, p.position.z - pz) - Math.hypot(q.position.x - px, q.position.z - pz))[0];
    if (!g) return;
    g.who = a || 'me';
    const y = g.rotation.y,
      x = g.position.x + Math.sin(y) * 0.06,
      z = g.position.z + Math.cos(y) * 0.06;
    this.au.thump(0.5);
    if (a) {
      a.sat = 1;
      a.at(x, z, y);
      a.play('sit', {}, true);
    } else {
      this.satMe = 1;
      this.x = x;
      this.z = z;
      this.me.yaw = this.me.root.rotation.y = y;
      this.me.play('sit', {}, true);
      this.actT = 99;
      this.app.input.feel('good');
    }
    if (this.seats.every(q => !q.visible || q.who)) this.called();
  }
  called() {
    this.st = 'called';
    const out = this.in.find(a => !a.sat);
    if (!this.satMe) {
      this.miss('No chair left');
      this.me.play('dejected', {}, true);
      this.actT = 2;
      this.rows.push(['Finished', `${this.in.length + 1} of 6`]);
      return this.after(2.4, () => this.close1(false));
    }
    this.hit(`Seated in ${this.react.toFixed(2)}s. ${out.nm} is out`, 12);
    out.play('dejected');
    this.after(1.5, () => {
      this.in = this.in.filter(a => a !== out);
      out.a.stop();
      out.go([[-3.4 - this.in.length * 0.1, 6.6 - this.in.length * 0.1]], 1.6, a => a.play('clap'));
      this.wins++;
      if (!this.in.length) {
        this.rows.push(['Finished', 'Last one sitting']);
        return this.close1(true);
      }
      this.in.forEach(a => a.a.stop());
      this.lap();
    });
  }
  ringTick(dt) {
    if (this.st !== 'ring') return;
    const n = this.in.length + 1;
    if (!this.halt) {
      this.ang += dt * 0.72;
      const put = i => {
        const a = this.ang + (i / n) * Math.PI * 2;
        return [Math.sin(a) * 2.15, Math.cos(a) * 2.15, a + Math.PI / 2];
      };
      const [x, z] = put(0);
      this.x += (x - this.x) * Math.min(1, dt * 5);
      this.z += (z - this.z) * Math.min(1, dt * 5);
      this.in.forEach((a, i) => {
        const [ax, az] = put(i + 1),
          p = a.root.position;
        if (Math.hypot(ax - p.x, az - p.z) > 0.12) a.go([[ax, az]], Math.hypot(ax - p.x, az - p.z) > 1 ? 3.4 : 1.7);
      });
      if (this.t >= this.stopAt) {
        this.halt = this.t;
        this.au.stopLoop();
        this.ui.big('SIT!', '', 700);
        this.app.input.feel('good');
        this.in.forEach(a => (a.path = []));
        // Fewer people left means sharper people left.
        const k = (0.7 + this.in.length * 0.09) / this.rush;
        this.in.forEach(a => (a.when = this.t + (a.quick + Math.random() * 0.35) * k));
      }
    } else for (const a of this.in) if (!a.sat && this.t >= a.when && this.st === 'ring') this.seat(a);
  }
  // ---- dance-off: three rounds, the crowd decides ------------------------------------------
  dance() {
    this.rival = this.person(41, 1.7, 1.2, 0, { top: 0xf3a712 });
    this.host.at(5, 3, -2);
    this.x = -1.7;
    this.z = 1.2;
    this.me.yaw = this.me.root.rotation.y = 0;
    this.no = 0;
    this.sum = [0, 0];
    this.m.arena.spots(0.75);
    this.au.loop('hype', 116);
    this.round();
  }
  round() {
    this.no++;
    this.st = 'floor';
    this.rival.play('clap');
    this.task(`Round ${this.no} of 3`, this.no > 2 ? 'Final round: scores count double' : 'Hit the moves, and hit them quickly');
    const t = 9.5 - this.no * 0.6,
      t0 = this.t;
    this.quiz(
      {
        k: 'seq',
        title: ['Warm it up', 'Now show them', 'Bring the house down'][this.no - 1],
        moves: ['Left', 'Right', 'Spin', 'Drop'],
        poses: ['dance1', 'dance2', 'spin', 'dance3'],
        n: 4 + this.no,
        t,
      },
      ok => {
        const mine = Math.round(ok ? clamp(66 + 34 * (1 - (this.t - t0) / t) + 6, 60, 100) : 34 + Math.random() * 12);
        // The last round is worth double, so nobody is out of it early.
        const x2 = this.no > 2 ? 2 : 1;
        this.sum[0] += mine * x2;
        if (ok) this.hit(`The crowd gives you ${mine}`, 15);
        else this.miss(`Lost the beat: ${mine}`);
        this.m.arena.cheer(ok ? 0.95 : 0.4, 2);
        this.actT = 0;
        this.st = 'theirs';
        this.after(0.8, () => {
          this.me.play('clap');
          this.actT = 3;
          this.rival.play(pickOne(['dance1', 'dance2', 'dance3']));
          this.task('Their turn', 'Your score: ' + this.sum[0]);
        });
        this.after(4, () => {
          const s = Math.round(clamp(58 + Math.random() * 26 + this.rush * 6, 40, 98));
          this.sum[1] += s * x2;
          this.m.arena.cheer(s / 110, 1.6);
          this.ui.toast(`The crowd gives them ${s}`);
          this.rows.push([`Round ${this.no}`, `${mine} to ${s}`]);
          this.after(1.2, () => (this.no < 3 ? this.round() : this.close1(this.sum[0] >= this.sum[1])));
        });
      },
    );
  }
  // ---- rafter hunt: find the banner, then answer from it -----------------------------------
  legends() {
    this.up = 0;
    this.x = 0;
    this.z = 4.6;
    this.me.yaw = this.me.root.rotation.y = Math.PI;
    this.host.at(2.2, 4, -1.2);
    this.app.lookReset?.();
    const L = legacy(this.app.sel.home),
      B = this.m.arena.rafters.list,
      hall = shuffle(B.filter(b => b.n != null)),
      won = B.filter(b => b.y);
    this.asks = [
      { find: hall[0], title: `Find ${hall[0].name}` },
      {
        q: () => {
          const o = L.hall.filter(p => p.n !== hall[0].n).map(p => p.n);
          const two = shuffle([hall[0].n, pickOne(o)]);
          return { title: `${hall[0].name} wore number…`, opts: two.map(n => '#' + n), ans: two.indexOf(hall[0].n) };
        },
      },
      won.length
        ? { find: pickOne(won), title: 'Find a championship banner' }
        : { find: B.find(b => b.conf) || hall[1], title: B.some(b => b.conf) ? 'Find the conference banner' : `Find ${hall[1].name}` },
      { q: () => askLegend(this.app.sel.home, pickOne) },
      { find: hall[1], title: `Find ${hall[1].name}` },
    ];
    this.no = 0;
    this.next1();
  }
  next1() {
    const A = this.asks[this.no++];
    if (!A) return this.close1(this.wins >= 4);
    this.st = 'hunt';
    this.task(`${this.no} of ${this.asks.length}`, A.find ? 'Look up and turn until it is in the ring' : 'The answer is hanging right there');
    const g = A.find ? { k: 'find', title: A.title, t: 16, target: () => A.find } : { k: 'pick', t: 12, card: [['For', '5 credits']], ...A.q() };
    this.quiz(g, ok => {
      if (ok) {
        this.wins++;
        this.hit(A.find ? `There it is${A.find.why ? `: ${A.find.why.toLowerCase()}` : ''}` : 'Right!', 15);
        this.m.arena.cheer(0.7, 1.6);
      } else this.miss(A.find ? 'It was up there the whole time' : 'Not that one');
      this.after(1.5, () => this.next1());
    });
    // Out of the way of what you are looking for.
    this.qm.node.classList.add('low');
  }
  // ---- shared ------------------------------------------------------------------------------
  cheer(poses) {
    this.me.play(pickOne(poses), {}, true);
    this.actT = 2;
    this.m.arena.cheer(1, 2.6);
  }
  close1(won) {
    this.st = 'over';
    this.won = won;
    this.au.stopLoop();
    const cash = won ? 25 : 5;
    this.app.setCredits(this.app.credits() + cash);
    this.m.arena.board({ big: won ? 'WINNER!' : 'WHAT AN EFFORT', line: `${city(this.app.sel.home)} ${nick(this.app.sel.home)}` });
    this.ui.big(won ? 'YOU WIN!' : 'SO CLOSE', `${cash} credits`, 2200);
    if (won) {
      this.m.arena.cheer(1.1, 5);
      this.au.roar(1);
      this.app.party?.();
      this.me.play('flex', {}, true);
      const b = fanWins();
      b[this.kind] = (b[this.kind] || 0) + 1;
      write(BEST, b);
      if (FANS.filter(f => f.k !== 'shot').every(f => b[f.k])) this.app.trophy('fanfav');
    } else {
      this.au.aww();
      this.me.play('clap', {}, true);
    }
    this.actT = 9;
    this.rows.push(['Credits', cash]);
    this.after(3, () => (this.fin = true));
  }
  tick(dt) {
    if (this.kind === 'chairs') this.ringTick(dt);
    if (this.kind === 'legends') this.up = Math.min(1, this.up + dt * 0.9);
    if (this.st === 'spin') {
      const k = this.qm?.p || 0;
      this.giro = (this.giro || 0) + dt * (2 + k * 9);
      this.me.yaw = this.me.root.rotation.y = this.giro;
      this.rSpin += dt * 8;
      this.rival.yaw = this.rival.root.rotation.y = this.rSpin;
    }
    if (this.st === 'run' && !this.qm) {
      this.giddy = Math.max(0.15, this.giddy - dt * 0.07);
      this.me.root.rotation.z = Math.sin(this.t * 3.1) * 0.16 * this.giddy;
    } else if (this.me) this.me.root.rotation.z = 0;
    if (this.kind === 'dance' && this.st !== 'over') this.me.yaw = 0;
  }
  // The floor slides about under somebody who has just been around a bat ten times.
  place(dt, ox, oz) {
    if (this.st === 'run' && !this.frozen) {
      const k = this.giddy * 3.1;
      this.z += Math.sin(this.t * 2.2) * k * dt;
      this.x += Math.cos(this.t * 1.7) * k * 0.35 * dt;
    }
    super.place(dt, ox, oz);
  }
  camera(dt) {
    if (this.kind === 'legends') {
      // Stand at center court and look up into the roof.
      const c = this.app.stage.camera,
        a = this.app.orbit.x,
        port = innerHeight > innerWidth,
        up = lerp(0.1, port ? 0.62 : 0.5, this.up) + clamp(this.app.orbit.y || 0, -0.4, 0.4);
      c.position.set(0, 1.9, 6.4);
      c.lookAt(-Math.sin(a) * 10, 1.9 + Math.tan(clamp(up, -0.1, 1.2)) * 10, 6.4 - Math.cos(a) * 10);
      c.fov = port ? 58 : 44;
      c.updateProjectionMatrix();
      return;
    }
    if (this.kind === 'chairs' || this.kind === 'dance' || !this.kind) {
      const d = this.kind === 'dance';
      return this.m.camera(this.app.stage.camera, dt, this.sim, {
        mode: 'Custom',
        look: 1,
        pose: [[0, d ? 1.9 : 4.6, d ? 7.4 : 8.6], [0, d ? 1.15 : 0.6, 0], innerHeight > innerWidth ? 50 : 42, 4],
      });
    }
    super.camera(dt);
  }
  status() {
    return (
      {
        dizzy: `${this.wins}–${this.lost || 0}`,
        dance: this.sum && `${this.sum[0]}–${this.sum[1]}`,
        chairs: this.in && `${this.in.length + 1} left`,
      }[this.kind] || (this.kind ? `${this.wins} right` : abbr(this.app.sel.home))
    );
  }
  close() {
    this.au.stopLoop();
    this.m.ballLock = false;
    this.m.hideBall = false;
    this.m.boardLock = 0;
    this.m.arena.spots(0);
    super.close();
  }
  result() {
    const part = { dizzy: this.wins / 2, chairs: this.wins / 5, dance: this.sum ? this.sum[0] / 400 : 0, legends: this.wins / 5 }[this.kind] || 0;
    return {
      grade: clamp(Math.round((this.won ? 84 : 38) + part * (this.won ? 16 : 34) - (this.slips || 0) * 3), 0, 100),
      place: this.won ? 1 : 2,
      lines: this.rows,
    };
  }
}
