// The scorer's table: game clock and shot clock, statistician, jumbotron and the
// replay desk. You work on your feet behind the table with the game in front of you.
import * as T from 'three';
import { h } from './ui.js';
import { abbr, nick } from './data.js';
import { Actor, npcSpec } from './people.js';
import { M, rbox, add, cyl } from './venues.js';
import { pickOne } from './shift.js';
import { panel, label } from './station.js';
import { Floor } from './walk.js';
import { clamp } from './anim.js';

const crew = (seed, cache, over) => new Actor({ ...npcSpec(seed), cache, bottom: 0x20242c, outfit: 'casual', ...over });

export class Table extends Floor {
  // Stand behind the table. The regular crew give up their chairs for you.
  desk(actor, o = {}) {
    this.m.arena.tableChairs(false);
    this.floor(actor, {
      x: 0,
      z: -10,
      yaw: 0,
      flip: 1,
      speed: 4.4,
      box: [-4.05, -10.5, 4.05, -9.9],
      cam: { h: 3.3, d: 3.6, f: 54, sx: 0.8, k: 1, ahead: 6, ly: 1.3, lim: [-4, 4] },
      ...o,
    });
    this.bound = () => {
      // The table and the coaches keep you off the floor while the ball is live.
      if (this.closed && this.z > -8 && Math.abs(this.x) < 14.75) this.z = Math.max(-8, this.z - 0.16);
    };
  }
  // Behind the table and in front of it are joined by a gap at each end.
  way(x, z, fx = this.x, fz = this.z) {
    const a = fz < -9.6,
      b = z < -9.6;
    if (a === b) return [x, z];
    const g = Math.sign(x || fx || 1) * 4.05;
    if (Math.abs(fx - g) > 0.2) return [g, a ? -10 : Math.min(fz, -8.2)];
    return [g, b ? -10 : -8.2];
  }
  // A screen on the table, facing you.
  unit(x, w = 0.9, hh = 0.46) {
    const g = new T.Group(),
      p = panel(w, hh, 300);
    add(g, rbox(w + 0.08, hh + 0.08, 0.07, 0.02), M(0x14181f, 0.4, 0.4), 0, hh / 2 + 0.1, 0.045);
    p.m.position.set(0, hh / 2 + 0.1, 0);
    p.m.rotation.y = Math.PI;
    add(g, rbox(0.3, 0.1, 0.16, 0.02), M(0x23272e, 0.5), 0, 0.05, 0.05);
    g.add(p.m);
    g.rotation.x = 0.3;
    this.prop(g, x, -9.02, 0.83);
    p.say = (big, small = '', bg = '#0d1420', ink = '#fff') => {
      const k = big + small + bg;
      if (k === p.k) return;
      p.k = k;
      p.x.fillStyle = bg;
      p.x.fillRect(0, 0, p.c.width, p.c.height);
      label(p.x, big, p.c.width / 2, p.c.height * (small ? 0.4 : 0.52), p.c.height * 0.42, ink, 'center', p.c.width * 0.94);
      if (small) label(p.x, small, p.c.width / 2, p.c.height * 0.8, p.c.height * 0.2, '#ffd34d', 'center', p.c.width * 0.94);
      p.t.needsUpdate = true;
    };
    return p;
  }
  run(dt) {
    for (const s of this.m.staff.slice(2)) s.root.visible = false;
    super.run(dt);
  }
  close() {
    super.close();
    this.m.arena.tableChairs(true);
    for (const s of this.m.staff.slice(2)) s.root.visible = true;
  }
  name(i) {
    const p = this.sim.info(this.S.pl[i]);
    return `#${p.number} ${p.name.split(' ').pop()}`;
  }
}

// ================= SCOREKEEPER: BEFORE THE GAME ====================================
export class ClockTest extends Floor {
  setup() {
    this.title = 'Clock test';
    this.goal = 'Run every clock in the building and stop it on the mark.';
    this.target = 6;
    this.floor(crew(2, 'clock', { top: this.m.arena.color }), { x: 0, z: 4, speed: 5.4 });
    this.list = [
      [12.6, 0, 'the right basket', 2, 1],
      [-12.6, 0, 'the left basket', 3, -1],
      [0, -7.8, 'the scorer’s table', 5, 0],
      [12.6, 0, 'the right basket', 1.5, 1],
      [-12.6, 0, 'the left basket', 4, -1],
      [0, -7.8, 'the scorer’s table', 1, 0],
    ].map(([x, z, n, stop, s]) => ({ x, z, n, stop, s }));
    this.next();
  }
  next() {
    if (this.sp) this.unspot(this.sp);
    const j = (this.j = this.list.shift());
    if (!j) return (this.fin = true);
    this.m.shotOver = '10.0';
    this.sp = this.spot({
      x: j.x,
      z: j.z,
      fx: j.s,
      fz: j.s ? 0 : -1,
      r: 1.5,
      y: 2,
      label: () => 'Hold to run the clock',
      hold: () => ({
        t: 5,
        green: 1,
        at: 1 - j.stop / 10,
        w: 0.045,
        pose: 'point',
        tick: (dt, p) => {
          this.m.shotOver = Math.max(0, 10 * (1 - p)).toFixed(1);
          const s = Math.floor(p * 10);
          if (s !== this.ls) this.au.click();
          this.ls = s;
        },
        done: (p, ok) => {
          const off = Math.abs(10 * (1 - p) - j.stop);
          this.au.horn();
          ok ? this.hit(off < 0.15 ? 'Dead on' : `${off.toFixed(1)}s off, that passes`, 12) : this.miss(`${off.toFixed(1)}s off the mark`);
          this.after(0.9, () => this.next());
          this.unspot(this.sp);
        },
      }),
    });
    this.aim = this.sp;
  }
  tick() {
    const j = this.j;
    if (!j) return;
    this.task(
      this.work ? `Let go at ${j.stop.toFixed(1)}` : `Test ${j.n}`,
      this.work ? `${this.m.shotOver}` : `Hold the button, let go when it reads ${j.stop.toFixed(1)}`,
    );
  }
  close() {
    super.close();
    this.m.shotOver = null;
  }
}

// ================= SCOREKEEPER: THE GAME ==========================================
// The real clock listens to you: start it late and it stays frozen, stop it late and it leaks.
export class ClockLive extends Table {
  setup() {
    this.title = 'Clock and score';
    this.goal = 'Start on the catch, stop on the whistle, post every basket.';
    this.target = 18;
    this.desk(crew(2, 'clock', { top: this.m.arena.color }));
    // Screens stand either side of you, so your own back never hides them.
    this.scr = this.unit(0.95, 1.05, 0.5);
    this.u2 = this.unit(-0.8, 0.75, 0.46);
    const horn = new T.Group();
    add(horn, cyl(0.12, 0.14, 0.08, 34), M(0x23272e, 0.4));
    add(horn, cyl(0.085, 0.085, 0.07, 34), M(0xd8302a, 0.3), 0, 0.05, 0);
    this.prop(horn, 3, -9.2, 0.87);
    const pads = new T.Group();
    add(pads, rbox(0.5, 0.05, 0.3, 0.02), M(0x23272e, 0.5));
    this.prop(pads, -3, -9.2, 0.86);
    // The board shows what you have posted, not what has happened.
    this.m.posted = [...this.S.score];
    this.owe = [];
    this.hung = 0;
    this.going = false;
    this.lag = 0;
    this.lost = 0;
    this.rx = [];
    this.sh = this.was = this.S.shot;
    this.sMain = this.spot({
      x: 0,
      z: -10,
      fz: 1,
      r: 1.05,
      y: 1.75,
      label: () => (this.going ? 'Stop clock' : 'Start clock'),
      tap: () => this.toggle(),
    });
    this.sHorn = this.spot({
      x: 3,
      z: -10,
      fz: 1,
      r: 0.85,
      y: 1.75,
      label: () => (this.side?.k === 'horn' ? 'Sound the horn' : null),
      tap: () => {
        this.act('desk', 0.5);
        this.au.horn();
        this.finish('Horn on time');
      },
    });
    this.sFoul = this.spot({
      x: -3,
      z: -10,
      fz: 1,
      r: 0.85,
      y: 1.75,
      label: () => (this.side?.k === 'foul' ? 'Show the foul paddle' : null),
      tap: () => {
        this.act('handsup', 1.4);
        const p = panel(0.3, 0.3, 300);
        p.x.fillStyle = '#f4f4f4';
        p.x.fillRect(0, 0, p.c.width, p.c.height);
        label(p.x, String(this.side.n), p.c.width / 2, p.c.height * 0.54, p.c.height * 0.8, '#c8201c');
        p.m.material.side = T.DoubleSide;
        const o = this.prop(p.m, this.x, this.z + 0.1, 2.25);
        this.after(1.3, () => o.removeFromParent());
        this.finish(`Foul number ${this.side.n} shown`);
      },
    });
    // Your deputy keeps the clock honest while you deal with the horn or the paddles.
    this.mate({ seed: 6, top: this.m.arena.color }, { x: 1.75, z: -10.25, yaw: 0, find: () => null, idle: 'desk' });
  }
  get on() {
    return Math.abs(this.x) < 1.6;
  }
  second() {
    return this.on ? 'Reset 24' : null;
  }
  extra() {
    return this.on ? { skill: 'Reset 14' } : { skill: null };
  }
  controls() {
    const c = super.controls();
    if (!this.on) delete c.slots.skill;
    const o = this.owe[0];
    if (this.on) c.choices = [1, 2, 3].map(n => ({ label: '+' + n, sub: o ? abbr(this.m.clubs[o.team]) : 'Points', on: !!o }));
    return c;
  }
  // Post points for the team that just scored.
  choice(i) {
    const o = this.owe[0];
    if (!this.on) return;
    this.au.click();
    this.act('desk', 0.35);
    if (!o) return this.miss('Nothing to post');
    if (o.pts !== i + 1) return this.miss(`That was worth ${o.pts}`);
    this.owe.shift();
    this.m.posted[o.team] += o.pts;
    this.hung++;
    this.hit(`${abbr(this.m.clubs[o.team])} ${this.m.posted[o.team]}`, 9 + Math.round(Math.max(0, 1 - o.t / 3) * 7));
  }
  down(s) {
    if (this.on && s === 'pass') return this.reset(24);
    if (s === 'skill') return this.on ? this.reset(14) : null;
    super.down(s);
  }
  react(t, what) {
    this.rx.push(t);
    this.act('desk', 0.35);
    this.hit(t < 0.35 ? `${what} instantly` : `${what} in ${t.toFixed(1)}s`, 10 + Math.round(Math.max(0, 1 - t) * 8));
  }
  toggle() {
    const live = this.S.phase === 'live';
    this.au.click();
    if (live === this.going) return this.miss(live ? 'The ball is live: keep it running' : 'Wait for the catch');
    this.going = live;
    this.react(this.lag, live ? 'Started' : 'Stopped');
    this.lag = 0;
  }
  reset(n) {
    this.au.click();
    const w = this.need;
    if (!w) return this.miss('No reset there');
    if (w.n !== n) return this.miss(`That one was ${w.n}`);
    this.need = null;
    this.sh = this.S.shot;
    this.react(w.t, `Reset to ${n}`);
  }
  finish(t) {
    this.hit(t, 12);
    this.side = null;
    this.ui.pinSet([]);
  }
  ask(k, text, n) {
    if (this.side) return;
    const tg = this.tag(h('span', {}, text));
    this.side = { k, n, t: 1, tg };
    this.ui.pinSet([{ pos: new T.Vector3(k === 'horn' ? 3 : -3, 1.9, -9.4), node: tg.node }]);
  }
  event(e) {
    if (e.k === 'score') this.owe.push({ team: e.team, pts: e.pts, t: 0 });
    if (e.k === 'foul') this.ask('foul', `✋ Foul ${e.n} on ${this.name(e.p)}`, e.n);
    if (e.k === 'timeout') this.ask('horn', '📯 Timeout');
    if (e.k === 'sub' && this.S.phase !== 'live') this.ask('horn', '📯 Substitution');
  }
  tick(dt) {
    const S = this.S,
      live = S.phase === 'live';
    // Any jump upwards in the true shot clock is a reset you have to make.
    if (S.shot > this.was + 0.4) this.need = { n: S.shot > 14.5 ? 24 : 14, t: 0 };
    this.was = S.shot;
    if (this.going) this.sh = Math.max(0, this.sh - dt);
    if (live !== this.going) {
      this.lag += dt;
      if (!this.on && this.lag > 0.25) {
        this.going = live;
        this.lag = 0;
      } else if (this.lag > 2.4 / this.rush) {
        this.miss(live ? 'The clock never started' : 'The clock was left running');
        this.lost += this.lag;
        this.going = live;
        this.lag = 0;
      }
    } else {
      this.lost += this.lag;
      this.lag = 0;
    }
    this.sim.held = live && !this.going;
    if (!live && this.going && ['dead', 'ft', 'inbound', 'timeout'].includes(S.phase) && S.clock > 1) S.clock -= dt;
    if (this.need) {
      this.need.t += dt;
      if (!this.on || this.need.t > 3 / this.rush) {
        if (this.on) this.miss(`Shot clock needed ${this.need.n}`);
        this.sh = S.shot;
        this.need = null;
      }
    } else if (Math.abs(this.sh - S.shot) > 1.2) this.sh = S.shot;
    this.m.shotOver = Math.ceil(this.sh);
    for (const o of [...this.owe]) {
      o.t += dt;
      // Away from the console your deputy posts it, a little late.
      if (!this.on ? o.t < 1.5 : o.t < 6 / this.rush) continue;
      if (this.on) this.miss('The score is wrong on the board');
      this.owe.splice(this.owe.indexOf(o), 1);
      this.m.posted[o.team] += o.pts;
    }
    if (!this.owe.length) this.m.posted = [...S.score];
    if (this.side) {
      this.side.t -= (dt / 9) * this.rush;
      this.gauge(this.side.tg.bar, this.side.t);
      if (this.side.t < 0) {
        this.miss(this.side.k === 'horn' ? 'Nobody heard the horn' : 'The benches never saw the foul count');
        this.side = null;
        this.ui.pinSet([]);
      }
    }
    this.scr.say(this.m.clk || '0:00', this.going ? 'RUNNING' : 'STOPPED', this.going ? '#0d3a22' : '#4a1414');
    this.u2.say(String(Math.ceil(this.sh)), this.need ? `RESET ${this.need.n}` : 'SHOT CLOCK', this.need ? '#5a4310' : '#0d1420', '#ff6a4a');
    const dead = !live && !this.need && live === this.going;
    this.aim = this.side && dead ? (this.side.k === 'horn' ? this.sHorn : this.sFoul) : this.on ? null : this.sMain;
    const o = this.on && live === this.going && this.owe[0];
    this.task(
      this.need
        ? `Reset the shot clock to ${this.need.n}`
        : o
          ? `Post ${o.pts} for ${nick(this.m.clubs[o.team])}`
          : live !== this.going
            ? live
              ? 'Caught! Start the clock'
              : 'Whistle! Stop the clock'
            : this.side && dead
              ? this.side.k === 'horn'
                ? 'Run to the horn'
                : `Hold up foul paddle ${this.side.n}`
              : live
                ? 'Clock running. Watch for the whistle'
                : 'Clock stopped. Watch for the catch',
      this.on ? '' : `${this.mates[0].name} has the clock`,
    );
  }
  close() {
    super.close();
    this.sim.held = false;
    this.m.shotOver = this.m.posted = null;
  }
  status() {
    return `${this.lost.toFixed(1)}s lost`;
  }
  result() {
    const r = this.rx;
    return {
      grade: this.grade(),
      lines: [
        ['Good calls', this.good],
        ['Baskets posted', this.hung],
        ['Mistakes', this.bad],
        ['Average reaction', r.length ? (r.reduce((a, x) => a + x, 0) / r.length).toFixed(2) + 's' : '–'],
        ['Time lost', this.lost.toFixed(1) + 's'],
      ],
    };
  }
}

// ================= STATISTICIAN ======================================================
const LOG = { 2: '2 points', 3: '3 points', reb: 'Rebound', stop: 'Steal or block' };
export class StatsLive extends Table {
  setup() {
    this.title = 'Log the game';
    this.goal = 'Every play goes in the book: who did it, and what it was.';
    this.target = 14;
    this.desk(crew(5, 'stats', { top: 0x2b4f86 }), { x: 0.9, box: [-8, -10.5, 8, -7.85] });
    this.o.blocks = [[0, -9.15, 7.4, 0.8]];
    this.o.cam.lim = [-7, 7];
    this.q = [];
    this.pads = [0, 1].map(t => {
      const x = t ? 2.6 : -2.6,
        u = this.unit(x, 1.2, 0.56),
        s = this.spot({ x: x * 0.62, z: -10, fz: 1, r: 1.35, y: 1.8, t, label: () => (this.first(t) ? LOG[2] : null), tap: () => this.log(2) });
      return { t, u, s };
    });
    this.sCo = this.spot({
      x: -6.6,
      z: -8,
      r: 1.3,
      y: 2.2,
      first: 0.3,
      label: () => (this.sheet ? 'Hand over the stat sheet' : null),
      tap: () => {
        this.sheet = false;
        this.carry(null);
        this.act('point', 0.8);
        this.hit('Coach has the numbers', 16);
        this.sim.shift(0, 0.03);
      },
    });
    // A second statistician picks up what you cannot get to.
    this.mate(
      { seed: 7, top: 0x2b4f86 },
      {
        x: 0,
        z: -10.35,
        yaw: 0,
        find: now => {
          const e = this.q.find(e => !e.by && (now || (this.q.length > 2 && this.at?.t !== e.t)));
          if (!e) return null;
          e.by = 1;
          return {
            ok: () => this.q.includes(e),
            off: () => (e.by = 0),
            steps: [
              {
                x: e.t ? 2.9 : -2.9,
                z: -10.2,
                fz: 1,
                act: 'desk',
                t: 1.6,
                do: m => {
                  this.q = this.q.filter(x => x !== e);
                  m.helped();
                },
              },
            ],
          };
        },
      },
    );
  }
  first(t) {
    return this.q.find(e => e.t === t);
  }
  add(p, k, what) {
    const S = this.S,
      t = S.pl[p].t;
    this.q.push({ t, k: String(k), slot: p % 5, L: S.lineup[t].slice(), what, left: 1, num: this.name(p) });
    this.au.tone(520, 0.05, { v: 0.05 });
  }
  event(e) {
    if (e.k === 'score' && e.kind !== 'ft') this.add(e.p, e.pts > 2 ? 3 : 2, 'basket');
    if (e.k === 'rebound') this.add(e.p, 'reb', 'rebound');
    if (e.k === 'steal' || e.k === 'block') this.add(e.p, 'stop', e.k);
    if ((e.k === 'timeout' || e.k === 'period') && !this.sheet) {
      this.sheet = true;
      const g = new T.Group();
      add(g, rbox(0.24, 0.012, 0.32, 0.004), M(0xffffff, 0.8));
      for (let i = 0; i < 6; i++) add(g, rbox(0.18, 0.004, 0.012, 0.001), M(0x30405a, 0.8), 0, 0.01, -0.1 + i * 0.04);
      this.carry(g);
    }
  }
  controls() {
    const c = super.controls(),
      e = this.at?.t != null && this.first(this.at.t);
    if (!e) return c;
    c.slots = { shoot: LOG[2], pass: LOG[3], steal: LOG.reb, skill: LOG.stop };
    c.choices = e.L.map((r, i) => {
      const p = this.m.rosters[e.t][r];
      return { icon: '#' + p.number, label: p.name.split(' ').pop(), on: this.who === i };
    });
    return c;
  }
  choice(i) {
    this.who = i;
    this.au.click();
  }
  down(s) {
    const k = { shoot: 2, pass: 3, steal: 'reb', skill: 'stop' }[s];
    if (k && this.at?.t != null && this.first(this.at.t)) return this.log(k);
    if (s === 'shoot' || s === 'skill') super.down(s);
  }
  log(k) {
    const e = this.first(this.at.t);
    if (this.who == null) return this.ui.toast('Pick the player first');
    this.act('desk', 0.5);
    const a = this.who === e.slot,
      b = String(k) === e.k;
    a && b ? this.hit(`${e.num}, ${LOG[e.k].toLowerCase()}`, 10 + Math.round(e.left * 8)) : this.miss(`That was ${e.num}, ${LOG[e.k].toLowerCase()}`);
    this.q = this.q.filter(x => x !== e);
    this.who = null;
  }
  tick(dt) {
    if (this.lt !== this.at?.t) {
      this.lt = this.at?.t;
      this.who = null;
    }
    this.q.forEach((e, i) => (e.left -= i > 2 ? 0 : (dt / 15) * this.rush));
    const late = this.q.find(e => e.left < 0);
    if (late) {
      this.q = this.q.filter(e => e !== late);
      this.miss(`Never logged: ${late.num}`);
    }
    for (const { t, u } of this.pads) {
      const n = this.q.filter(e => e.t === t);
      u.say(
        n.length ? n[0].what.toUpperCase() : `${abbr(this.m.clubs[t])} ${this.S.score[t]}`,
        n.length ? `${abbr(this.m.clubs[t])}  WHO?${n.length > 1 ? `  +${n.length - 1} MORE` : ''}` : 'UP TO DATE',
        n.length ? (n[0].left < 0.35 ? '#5a1414' : '#5a4310') : '#0d2a1c',
      );
    }
    const e = this.q[0],
      brk = ['timeout', 'break'].includes(this.S.phase);
    this.aim = this.sheet && (brk || !e) ? this.sCo : e ? this.pads[e.t].s : null;
    const here = this.at?.t != null && this.first(this.at.t);
    this.task(
      here
        ? `Log the ${here.what}: ${this.app.opt.level === 0 ? here.num : 'who was it?'}`
        : e
          ? `${abbr(this.m.clubs[e.t])} ${e.what}: get to that screen`
          : this.sheet
            ? 'Take the stat sheet to the coach'
            : 'Watch the play. Numbers matter',
      here
        ? this.who == null
          ? 'Pick the player, then what they did'
          : 'Now what they did'
        : this.q.length > 1
          ? `${this.q.length} plays waiting`
          : '',
    );
  }
  status() {
    return `${this.good} logged`;
  }
  result() {
    const n = this.good + this.bad;
    return {
      grade: this.grade(),
      lines: [
        ['Accuracy', n ? Math.round((100 * this.good) / n) + '%' : '–'],
        ['Plays logged', this.good],
        ['Wrong or late', this.bad],
        ['Best streak', this.best],
      ],
    };
  }
}

// ================= JUMBOTRON OPERATOR ================================================
const DESK = {
  card: [3, '🪪 Player card'],
  roll: [1, '🎞️ Replay'],
  fan: [-1, '🕺 Fan cam'],
  loud: [-3, '📢 Noise'],
};
export class JumboLive extends Table {
  setup() {
    this.title = 'Run the big screen';
    this.goal = 'The right thing on the board at the right moment.';
    this.target = 12;
    this.tape = true;
    this.desk(crew(4, 'jumbo', { top: 0x5a2f86, headset: 1 }));
    this.st = {};
    for (const [k, [x, n]] of Object.entries(DESK)) {
      const u = this.unit(x, 0.95, 0.46);
      this.st[k] = this.spot({
        x: x - 0.68,
        z: -10,
        fz: 1,
        r: 0.85,
        y: 1.8,
        u,
        k,
        n,
        label: () => (this.pan ? null : this.verb1(k)),
        tap: () => this.fire(k),
        hold: null,
      });
    }
    this.st.roll.hold = () => (this.cue1?.k === 'roll' ? { t: 1.1, green: 1, pose: 'desk', done: (p, ok) => this.roll(ok) } : null);
    this.app.finder();
    this.bv = 0;
    this.wait = 2;
    this.fans = [];
    // A graphics artist warms up the next card at the far end.
    this.mate({ seed: 3, top: 0x5a2f86 }, { x: 1.35, z: -10.4, yaw: 0, find: () => null, idle: 'desk' });
  }
  verb1(k) {
    if (k === 'loud' && this.cue1?.k === 'loud') return 'Tap on the beat';
    if (k === 'roll' && this.cue1?.k === 'roll') return 'Hold to cue the tape';
    return { card: 'Show player card', roll: 'Roll replay', fan: 'Go to fan cam', loud: 'Get loud' }[k];
  }
  call(k, text, o = {}) {
    if (this.pan) return;
    // A bigger moment pushes a routine one off the list without a penalty.
    if (this.cue1 && !(k === 'roll' && this.cue1.k !== 'fan')) return;
    this.cue1 = { k, text, t: 1, n: 0, ...o };
  }
  event(e) {
    const H = this.m.homeT;
    if (e.k === 'score' && e.kind !== 'ft') {
      const p = this.sim.info(this.S.pl[e.p]);
      if (e.kind === 'dunk' || e.pts === 3) this.call('roll', e.kind === 'dunk' ? 'What a dunk! Roll it again' : 'From deep! Show it again');
      else if (e.team === H) this.call('card', `${p.name} scores. Put up the card`, { p: e.p });
    }
    if (e.k === 'block' || e.k === 'ankle') this.call('roll', e.k === 'block' ? 'Huge block! Roll the tape' : 'Broken ankles! Show it again');
    if (e.k === 'timeout' || (e.k === 'period' && !e.half)) this.call('fan', 'Break in play. Find a dancer');
  }
  put(big, line, s = 4) {
    this.m.boardLock = 1;
    this.m.arena.board({ big, line });
    this.show = s;
  }
  fire(k) {
    this.act('desk', 0.5);
    this.au.click();
    const c = this.cue1;
    if (!c) return this.miss('Nothing to show yet');
    if (c.k !== k) return this.miss('Wrong screen for this moment');
    if (k === 'card') {
      const p = this.sim.info(this.S.pl[c.p]);
      this.put(`#${p.number} ${p.name.split(' ').pop().toUpperCase()}`, `${this.sim.st(this.S.pl[c.p]).pts} POINTS TONIGHT`);
      this.m.arena.cheer(0.8, 2);
      this.win('Card is up');
    }
    if (k === 'loud') {
      const b = (this.t * 2) % 1,
        on = Math.min(b, 1 - b) < 0.24;
      this.au.tone(on ? 520 : 200, 0.08, { v: 0.14 });
      if (!on) return this.ui.toast('Off the beat');
      c.n++;
      this.put(c.def ? 'DE-FENSE' : 'GET LOUD', '█'.repeat(c.n * 3) + '░'.repeat(12 - c.n * 3), 3);
      this.m.arena.cheer(0.55 + c.n * 0.14, 1.6);
      if (c.n >= 4) {
        this.sim.shift(this.m.homeT, 0.02);
        this.win('The roof is coming off');
      }
    }
    if (k === 'fan') this.pick();
  }
  roll(ok) {
    if (!ok) return this.miss('Cued to the wrong frame');
    this.put('REPLAY', 'HOOP CITY VISION', 4);
    this.win('Replay on the board');
    this.m.replay(3.6);
  }
  // Fan cam: pan along the front row until the dancer fills the frame.
  pick() {
    this.pan = { a: 0, v: 0, ok: 0 };
    this.frozen = true;
    const X = [-9, -5.4, 5.4, 9],
      w = pickOne([0, 1, 2, 3]);
    this.fans = X.map((x, i) => {
      const a = this.person(60 + Math.floor(Math.random() * 30), x, 9.5, Math.PI, i === w ? { top: this.m.arena.color } : {});
      a.play(i === w ? pickOne(['dance1', 'dance2', 'dance3']) : 'fold', {}, true);
      return a;
    });
    this.pan.x = X[w];
    this.pan.a = -X[w] * 0.4;
    // The board itself shows the camera picture.
    const f = this.app.stage.feeds[0],
      A = this.m.arena;
    f.before = () => (A.scr.map = A.jt);
    f.after = () => (A.scr.map = this.app.tvRt.texture);
  }
  unpan() {
    if (!this.pan) return;
    this.pan = null;
    this.frozen = false;
    this.fans.forEach(a => this.part(a));
    const f = this.app.stage.feeds[0];
    if (f) f.before = f.after = null;
    this.m.arena.scr.map = this.m.arena.jt;
  }
  win(t) {
    this.hit(t, 12 + Math.round((this.cue1?.t || 0) * 8));
    this.cue1 = null;
    this.wait = 1.2;
  }
  controls() {
    if (this.pan) return { stick: true, slots: { shoot: 'Go live' } };
    return super.controls();
  }
  down(s) {
    if (this.m.rep) return this.m.endReplay();
    if (this.pan) {
      if (s !== 'shoot') return;
      if (this.pan.good) {
        this.m.arena.cheer(1, 3);
        this.au.roar(0.8);
        this.win('Star of the night');
        const p = this.pan;
        p.live = 1.8;
      } else this.ui.toast('Find the dancer first');
      return;
    }
    super.down(s);
  }
  tick(dt) {
    const c = this.cue1,
      S = this.S,
      cam = this.app.finderCam;
    if (this.show > 0 && (this.show -= dt) <= 0) this.m.boardLock = 0;
    if (this.pan) {
      const p = this.pan;
      p.a = clamp(p.a - this.app.input.move.x * dt * 8, -11, 11);
      cam.position.set(0, 2.1, 2.2);
      cam.lookAt(p.a, 1.25, 9.5);
      cam.fov = 15;
      cam.updateProjectionMatrix();
      p.good = Math.abs(p.a - p.x) < 0.75;
      this.app.finderNote(p.live ? 'ON AIR' : p.good ? 'DANCER' : 'PAN', p.good, !!p.live);
      if (p.live && (p.live -= dt) < 0.05) return this.unpan();
      this.task(p.live ? 'You are on the big screen' : 'Pan to the fan who is dancing', p.good ? 'Go live' : 'Move left or right');
    } else {
      cam.position.set(0, 11.4, -15);
      cam.lookAt(0, 12.3, 0);
      cam.fov = 21;
      cam.updateProjectionMatrix();
      this.app.finderNote('ON THE BOARD', true, false);
    }
    if (!c) {
      // Quiet spells: ask the building for noise, on defense most of all.
      if ((this.wait -= dt) < 0 && S.phase === 'live' && !this.pan) {
        const def = S.poss !== this.m.homeT;
        if (def || S.score[this.m.homeT] < S.score[1 - this.m.homeT] - 4)
          this.call('loud', def ? 'They have the ball. Get the crowd up' : 'We need a lift. Get loud', { def });
        this.wait = 7;
      }
    } else if (!this.pan) {
      c.t -= (dt / 12) * this.rush;
      if (c.t < 0) {
        this.miss('The moment passed');
        this.cue1 = null;
        this.wait = 1;
      }
    }
    const say = { card: 'PLAYER CARD', roll: 'REPLAY', fan: 'FAN CAM', loud: 'NOISE' };
    for (const [k, s] of Object.entries(this.st))
      s.u.say(say[k], c?.k === k && c.t < this.help ? 'READY' : '', c?.k === k && c.t < this.help ? '#0d4a2a' : '#0d1420');
    this.aim = c && !this.pan && c.t < this.help ? this.st[c.k] : null;
    if (!this.pan)
      this.task(
        c ? c.text : 'Watch the game for the next moment',
        c?.k === 'loud' && this.at?.k === 'loud' ? '●'.repeat(1 + (Math.floor(this.t * 2) % 4)) : c ? `${Math.ceil(c.t * 12)}s` : '',
      );
    if (c?.k === 'loud' && this.at?.k === 'loud') {
      const b = Math.floor(this.t * 2);
      if (b !== this.lb) this.au.tone(b % 4 ? 90 : 130, 0.05, { v: 0.2 });
      this.lb = b;
    }
  }
  // How soon the right desk lights up, by difficulty.
  get help() {
    return [2, 0.8, 0.45][this.app.opt.level];
  }
  close() {
    this.unpan();
    super.close();
    this.m.boardLock = 0;
    this.app.finderOff();
  }
  status() {
    return `${this.good} on the board`;
  }
}

// ================= REPLAY OPERATOR ===================================================
const KEY = {
  dunk: ['the slam', 1],
  three: ['the ball dropping in', 1],
  block: ['the block', 1],
  steal: ['the steal', 0.7],
  ankle: ['the crossover', 0.8],
  foul: ['the contact', 0.6],
};
export class TapeLive extends Table {
  setup() {
    this.title = 'Cut the tape';
    this.goal = 'Mark big plays as they happen, then find the exact frame.';
    this.target = 10;
    this.tape = true;
    this.desk(crew(8, 'tape', { top: 0x20303c, headset: 1 }));
    this.uM = this.unit(0.9, 1, 0.5);
    this.uP = this.unit(-2.7, 1, 0.5);
    this.uR = this.unit(3, 1, 0.5);
    this.ev = [];
    this.err = [];
    this.sM = this.spot({ x: 0, z: -10, fz: 1, r: 1.1, y: 1.8, label: () => (this.clip ? null : 'Mark the play'), tap: () => this.mark1() });
    const cut = (x, ref) =>
      this.spot({
        x,
        z: -10,
        fz: 1,
        r: 1,
        y: 1.8,
        first: 0.3,
        label: () => (this.clip && !!this.clip.ref === ref ? (this.S.phase === 'live' ? 'Wait for the whistle' : 'Cut the replay') : null),
        tap: () => (this.S.phase === 'live' ? this.ui.toast('Live play. Wait for a stop') : this.open1()),
      });
    this.sP = cut(-1.9, false);
    this.sR = cut(2.2, true);
    this.mate({ seed: 2, top: 0x20303c, headset: 1 }, { x: -1.3, z: -10.35, yaw: 0, find: () => null, idle: 'desk' });
    this.fill = h('i');
    this.knob = h('b');
    this.time = h('span');
    this.bar = h('div.scrub', { style: 'display:none' }, h('u', {}, this.fill, this.knob), this.time);
    this.ui.hud.append(this.bar);
  }
  event(e) {
    const k = e.k === 'score' ? (e.kind === 'dunk' ? 'dunk' : e.pts === 3 ? 'three' : null) : KEY[e.k] ? e.k : null;
    if (k) this.ev.push({ k, t: e.t, p: e.p, big: KEY[k][1] > 0.75 });
  }
  mark1() {
    this.act('desk', 0.4);
    this.au.click();
    const t = this.S.t,
      e = [...this.ev].reverse().find(e => !e.used && t - e.t < 2.4);
    if (!e) return this.miss('Nothing worth keeping there');
    e.used = 1;
    this.uM.say('MARKED', this.name(e.p));
    this.hit(`Marked ${KEY[e.k][0]}`, 8 + Math.round((1 - (t - e.t) / 2.4) * 8));
    this.pend = { e, at: this.t + 0.7 };
  }
  open1() {
    const c = this.clip;
    if (this.m.rep) return;
    this.m.rep = { f: c.f, i: 4, manual: 1, ang: 0.4, done: null };
    this.m.held = null;
    this.m.cutTo = 1;
    this.cut = { left: 1, a: 0 };
    this.bar.style.display = '';
    this.m.boardLock = 1;
    this.m.arena.board({ big: c.ref ? 'UNDER REVIEW' : 'REPLAY', line: 'HOOP CITY VISION' });
  }
  freeze() {
    const c = this.clip,
      off = Math.abs(this.m.rep.i - c.key) / 32;
    this.err.push(off);
    if (off < 0.13) this.hit(off < 0.05 ? 'Perfect frame' : 'Got it', 20);
    else if (off < 0.3) this.hit(`${off.toFixed(2)}s off, close enough`, 9);
    else this.miss(`${off.toFixed(2)}s away from ${KEY[c.k][0]}`);
    this.shut();
    // Then the building sees it, slowed down.
    this.m.rep.manual = 0;
    this.m.rep.i = Math.max(0, c.key - 26);
    this.m.rep.f = c.f.slice(0, Math.min(c.f.length, c.key + 24));
    if (off < 0.3) this.m.arena.cheer(0.9, 2.5);
    this.after(3.4, () => (this.m.boardLock = 0));
  }
  shut() {
    this.cut = null;
    this.clip = null;
    this.bar.style.display = 'none';
  }
  controls() {
    if (this.cut) return { stick: true, slots: { shoot: 'Freeze it here', pass: 'Other angle' } };
    if (this.m.rep) return { slots: { shoot: 'Skip replay' } };
    return super.controls();
  }
  down(s) {
    if (this.cut) {
      if (s === 'shoot') this.freeze();
      if (s === 'pass') {
        this.m.rep.ang += 1.5;
        this.m.cutTo = 1;
        this.au.click();
      }
      return;
    }
    if (this.m.rep) return this.m.endReplay();
    super.down(s);
  }
  tick(dt) {
    const S = this.S;
    this.frozen = !!this.cut;
    if (this.pend && this.t > this.pend.at && !this.m.rep) {
      const e = this.pend.e,
        f = this.m.rec.slice(-105);
      this.pend = null;
      const key = f.findIndex(x => x.t >= e.t);
      if (key > 3 && !this.clip) this.clip = { f, key, k: e.k, ref: e.k === 'foul', t: 1 };
    }
    const old = this.ev.find(e => !e.used && S.t - e.t > 2.6);
    if (old) {
      old.used = 1;
      if (old.big && !this.clip) this.miss(`Missed ${KEY[old.k][0]}`);
    }
    if (this.ev.length > 20) this.ev.splice(0, 10);
    const c = this.clip;
    if (this.cut) {
      const r = this.m.rep;
      if (!r) return this.shut();
      const mv = this.app.input.move.x;
      if (Math.abs(mv) > 0.12) {
        r.i = clamp(r.i + mv * dt * 30, 0, r.f.length - 3);
        if (Math.floor(r.i / 3) !== this.ck) this.au.tone(1400, 0.015, { v: 0.03 });
        this.ck = Math.floor(r.i / 3);
      }
      this.cut.left -= (dt / 14) * this.rush;
      const u = r.i / (r.f.length - 3);
      this.fill.style.width = this.knob.style.left = u * 100 + '%';
      this.time.textContent = `frame ${Math.round(r.i)} · ${Math.ceil(this.cut.left * 14)}s left`;
      if (this.cut.left < 0) this.freeze();
    } else if (c && S.phase !== 'live' && !this.m.rep) {
      c.t -= (dt / 16) * this.rush;
      if (c.t < 0) {
        this.miss('They moved on without the replay');
        this.clip = null;
      }
    }
    this.uP.say('PLAYOUT', c && !c.ref ? 'TAPE READY' : 'EMPTY', c && !c.ref ? '#0d4a2a' : '#0d1420');
    this.uR.say('OFFICIALS', c?.ref ? 'REVIEW WAITING' : 'EMPTY', c?.ref ? '#5a4310' : '#0d1420');
    if (!this.pend) this.uM.say('● REC', c ? 'TAPE LOADED' : 'WATCHING', '#2a1014');
    this.aim = this.cut ? null : c ? (c.ref ? this.sR : this.sP) : Math.abs(this.x) > 1 ? this.sM : null;
    this.task(
      this.cut
        ? `Find ${KEY[c.k][0]}`
        : c
          ? c.ref
            ? 'The officials want a look. Go to their screen'
            : 'Take it to the playout desk'
          : 'Watch the game. Mark any big play the moment it happens',
      this.cut ? 'Left and right move the tape' : c ? (S.phase === 'live' ? 'Cut it at the next stop' : '') : 'Dunks, threes, blocks, steals, fouls',
    );
  }
  hands1(x) {
    if (this.cut && this.m.rep) this.m.rep.i = clamp(this.m.rep.i + x, 0, this.m.rep.f.length - 3);
  }
  roam(a, o) {
    super.roam(a, o);
    // Dragging anywhere scrubs the tape while a cut is open.
    const H = this.hands,
      dn = H.down,
      mv = H.move;
    let x0 = null;
    H.down = (x, y) => {
      x0 = x;
      return this.cut ? true : dn(x, y);
    };
    H.move = (x, y) => {
      if (!this.cut) return mv(x, y);
      if (x0 != null) this.hands1(((x - x0) / Math.min(innerWidth, 1000)) * 110);
      x0 = x;
    };
    const up = H.up;
    H.up = () => {
      x0 = null;
      up();
    };
  }
  close() {
    this.bar.remove();
    super.close();
    if (this.m.rep) this.m.endReplay();
    this.m.boardLock = 0;
  }
  status() {
    return `Replays cut: ${this.err.length}`;
  }
  result() {
    const e = this.err;
    return {
      grade: this.grade(),
      lines: [
        ['Good marks and cuts', this.good],
        ['Missed', this.bad],
        ['Replays cut', e.length],
        ['Average miss', e.length ? (e.reduce((a, x) => a + x, 0) / e.length).toFixed(2) + 's' : '–'],
      ],
    };
  }
}
