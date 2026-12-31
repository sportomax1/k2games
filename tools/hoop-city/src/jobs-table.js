// The scorer's table, courtside: game clock and shot clock, and the statistician.
// You work on your feet behind the table with the game in front of you.
import * as T from 'three';
import { h } from './ui.js';
import { abbr, nick } from './data.js';
import { Actor, npcSpec } from './people.js';
import { M, rbox, add, cyl } from './venues.js';
import { panel, label } from './station.js';
import { Floor } from './walk.js';
import { Quiet } from './quiet.js';

export const crew = (seed, cache, over) => new Actor({ ...npcSpec(seed), cache, bottom: 0x20242c, outfit: 'casual', ...over });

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
        // Each one is held to a tighter mark than the last.
        w: 0.055 - (5 - this.list.length) * 0.004,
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
          this.dead = ok && off < 0.15 ? (this.dead || 0) + 1 : 0;
          if (this.dead > 1) this.pts += 8;
          ok
            ? this.hit(off < 0.15 ? (this.dead > 1 ? `Dead on, ${this.dead} in a row` : 'Dead on') : `${off.toFixed(1)}s off, that passes`, 12)
            : this.miss(`${off.toFixed(1)}s off the mark`);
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
    this.help1 = new Quiet(this, true);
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
    if (this.qm) return c;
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
    if (this.qm) return super.down(s);
    if (this.on && s === 'pass') return this.reset(24);
    if (s === 'skill') return this.on ? this.reset(14) : null;
    super.down(s);
  }
  react(t, what) {
    this.rx.push(t);
    // Quick hands, call after call.
    this.fast = t < 0.45 ? (this.fast || 0) + 1 : 0;
    if (this.fast > 2) {
      this.pts += this.fast * 2;
      this.ui.big(`Quick hands x${this.fast}`, '', 700);
    }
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
    this.help1.tick(dt, this.on && live && this.going && !this.need && !this.owe.length && !this.side && S.clock > 4);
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
    this.help1 = new Quiet(this, true);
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
    if (!e || this.qm) return c;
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
    if (!this.qm && k && this.at?.t != null && this.first(this.at.t)) return this.log(k);
    super.down(s);
  }
  log(k) {
    const e = this.first(this.at.t);
    if (this.who == null) return this.ui.toast('Pick the player first');
    this.act('desk', 0.5);
    const a = this.who === e.slot,
      b = String(k) === e.k;
    // Half right is a correction, not a disaster: fix the other half.
    if (a !== b && !e.fix) {
      e.fix = 1;
      if (!a) this.who = null;
      this.au.tone(200, 0.12, { v: 0.12 });
      return this.ui.toast(a ? 'Right player, wrong play. Fix it' : 'Right play, wrong player. Fix it', 'bad');
    }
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
    this.help1.tick(dt, !e && !(this.sheet && brk));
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
