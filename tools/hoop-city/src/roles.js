// Every job in the building. A shift is one phase of one job: it owns its
// camera, prompts and scoring, and reports a 0-100 grade when it ends.
import { crowdedness, feet } from './shots.js';
import { Beat, AisleRun, Vendor, Owner, MeetGreet, Memories, March } from './jobs-roam.js';
import { Maintenance, CFO, Intern } from './jobs-build.js';
import * as T from 'three';
import { h } from './ui.js';
import { teams, abbr, nick, city } from './data.js';
import { Gym, Press, M, rbox } from './venues.js';
import { Actor, npc, boss, mine, coachSpec, refSpec, npcSpec } from './people.js';
import { mascot } from './mascots.js';
import { clamp, lerp } from './anim.js';
import { C } from './sim.js';
import { Drill } from './drill.js';
import { Bartender } from './jobs-bar.js';
import { Logistics } from './jobs-supply.js';
import { PlazaGig } from './plaza.js';
import { Rhythm } from './rhythm.js';
import { Custodian } from './jobs-clean.js';
import { Scout } from './jobs-scout.js';
import { Moments } from './life.js';
import { SetUp } from './setup.js';
import { Mini } from './mini.js';
import { PRESS, objectives } from './content.js';
import { FilmRoom, TeamPhoto } from './film.js';
import { Cheer, BandLive, shows, CHEER_PADS, BAND_PADS } from './jobs-squad.js';
import { ParkingIn, ParkingOut, GateShift, Patrol, Usher, BoxOffice, ControlRoom, FloorCrew } from './jobs-crew.js';
import { Concessions } from './jobs-stand.js';
import { Store } from './jobs-store.js';
import { Marketing } from './jobs-promo.js';
import { Couch } from './jobs-home.js';
import { FanShow } from './fancontest.js';
import { FanPre, halfCourt, DJLive, MascotLive, Trampoline, CamOp, Studio, Stars, Rounds } from './jobs-show.js';
import { Recovery, Autographs, Board, Handshakes, RefCheck, ReplayRoom } from './jobs-court.js';
import { keyName } from './input.js';
import { Phone } from './phone.js';
import { ClockTest, ClockLive, StatsLive } from './jobs-table.js';
import { Director, JumboLive, TapeLive } from './jobs-booth.js';
import { Photo } from './jobs-media.js';
import { Runner, Assist, Hype } from './jobs-team.js';
import { HalfPick, TrickShow, Plates } from './acts.js';
import { Workout, Crew, mates, work } from './workout.js';
import { Sing } from './jobs-sing.js';
import { Shift, V, pickOne, shuffle, wrap, userLook, mySpot, others } from './shift.js';

const LANES = ['steal', 'pass', 'skill', 'shoot'];

export class PlayerLive extends Shift {
  // Which side is yours, and the one player you are tied to, if any.
  get T() {
    return 0;
  }
  get lock() {
    return this.sim.lock;
  }
  setup() {
    this.title = this.sim.pick
      ? `${this.sim.pick} on ${this.sim.pick}`
      : this.app.day.room
        ? 'Play your game'
        : this.app.day.two === 'versus'
          ? 'Head to head'
          : this.app.day.two
            ? 'Same team'
            : this.sim.lock != null
              ? 'Play your game'
              : 'Play the team';
    this.sim.user.on = true;
    this.ring = true;
    this.s0 = this.sim.box(this.T);
    this.quality = [];
    this.perfect = 0;
    this.sim.seat();
    this.o0 = this.sim.box(1 - this.T);
    this.margin0 = this.S.score[this.T] - this.S.score[1 - this.T];
    this.me0 = this.lock != null ? this.S.lineup[this.T][this.lock % 5] : null;
    this.foe0 = this.lock != null ? this.S.lineup[1 - this.T][this.lock % 5] : null;
    this.goals = objectives(this.me0 != null ? 'player' : 'team', this.key, this.pos, this.long);
    if (!this.app.opt.tips && !this.app.day.two && !this.app.day.event) this.tips = new Tips(this);
  }
  // How much longer than the usual two-minute period this game runs.
  get long() {
    return this.app.opt.period / 120;
  }
  get pos() {
    return this.app.rosters[this.T ? this.app.sel.opp : this.app.sel.mine][this.me0]?.pos;
  }
  controls() {
    const S = this.S,
      o = S.poss === this.T,
      lock = this.lock,
      mine = S.ball.owner === S.active,
      ft = S.phase === 'ft' && S.pl[S.ft.p].t === this.T && (lock == null || lock === S.ft.p),
      n = this.sim.pick;
    if (n) return this.pickup(n, o, lock, mine);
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
          ? S.pl.slice(this.T * 5, this.T * 5 + 5).map((p, i) => ({
              icon: '#' + this.sim.info(p).number,
              label: this.sim.info(p).name.split(' ').pop(),
              sub: `Legs ${Math.round((this.sim.rec(p).energy * 100) / 5) * 5}%`,
              on: S.active === this.T * 5 + i,
            }))
          : [],
    };
  }
  // A pickup game: no timeouts, and nobody to pass to one on one.
  pickup(n, o, lock, mine) {
    const S = this.S,
      call = o && lock != null && !mine && S.phase === 'live' && n > 1;
    return {
      stick: true,
      slots: call
        ? { pass: 'Call for ball' }
        : o
          ? { shoot: S.clear ? 'Clear it first' : 'Shoot', ...(n > 1 ? { pass: 'Pass' } : {}), steal: 'Fake', skill: 'Skill' }
          : { shoot: 'Block', ...(lock == null && n > 1 ? { pass: 'Switch' } : {}), steal: 'Steal', skill: 'Contest' },
      choices:
        this.app.opt.chips && n > 1 && (lock == null || (mine && o))
          ? S.pl.slice(this.T * 5, this.T * 5 + n).map((p, i) => ({
              icon: '#' + this.sim.info(p).number,
              label: this.sim.info(p).name.split(' ').pop(),
              on: S.active === this.T * 5 + i,
            }))
          : [],
    };
  }
  down(s, n = 0) {
    if (s === 'timeout') return n || this.sim.pick ? null : this.app.tactics();
    if (!n) this.tips?.did(s);
    this.sim.cmd(s, undefined, n);
  }
  up(s, n = 0) {
    if (s === 'shoot') this.sim.cmd('release', undefined, n);
  }
  choice(i) {
    this.sim.cmd('sel', i);
  }
  // The stick, turned to match the view.
  steer(inp, src) {
    V.set(0, 0, -1).applyQuaternion(this.app.stage.camera.quaternion);
    const a = Math.abs(V.y) > 0.97 ? Math.PI : Math.atan2(V.x, V.z),
      x = src.move.x,
      y = -src.move.y;
    inp.x = Math.sin(a) * y - Math.cos(a) * x;
    inp.z = Math.cos(a) * y + Math.sin(a) * x;
    inp.sprint = src.sprint;
    return inp;
  }
  update(dt) {
    const I = this.app.input;
    this.steer(this.sim.inp, I);
    if (this.sim.p2) this.steer(this.sim.inp2, I.p2);
    this.tips?.update(dt);
    this.missions(dt);
    const S = this.S,
      hs = this.sim.humans;
    hs.forEach(u => {
      const p = S.pl[S[u.k]],
        n = u.n;
      if (!this.app.opt.meter || this.m.rep) return this.app.meter(null, 0, 0.78, 0.08, n);
      if (p?.shot && p.shot.kind === 'jump' && p.shot.q == null && p.o.c != null)
        this.app.meter(V.set(p.x, p.y + 1.5, p.z), p.o.c, 0.78, this.sim.window(p), n, this.sim.look(p));
      else if (S.phase === 'ft' && S.ft.held && S.pl[S.ft.p].t === u.t && (n === 0 || u.t))
        this.app.meter(V.set(S.pl[S.ft.p].x, 1.5, 0), S.ft.c, 0.78, this.sim.window(S.pl[S.ft.p]) * 1.15, n);
      else if (S.phase === 'tip' && S.ph > 0.6 && S.ph < 1.6) this.app.meter(V.set(0, 2.5, n ? 0.5 : 0), S.ph / 1.82, 0.78, 0.09, n);
      else this.app.meter(null, 0, 0.78, 0.08, n);
    });
  }
  event(e) {
    if (e.k === 'covered') this.ui.toast('You were covered: get open and call again');
    if (e.k === 'timing') {
      // Say what kind of shot it was too, so a miss makes sense.
      const read = e.con == null ? '' : `, ${crowdedness(e.con)}${e.jump ? ` from ${feet(e.d)}` : ' at the rim'}`;
      const n = e.u || 0,
        two = !!this.sim.p2,
        t = e.q >= 1 ? 'Perfect release' : e.early ? 'Early' : 'Late';
      if (!n) {
        this.quality.push(e.q);
        if (e.q >= 1 && ++this.perfect === 5) this.app.trophy('perfect5');
      }
      if (this.app.opt.meter) this.ui.toast((two ? `Player ${n + 1}: ${t.toLowerCase()}` : t) + read, e.q >= 1 ? 'good' : '');
      if (e.q >= 1) this.app.input.feel('perfect', n);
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
  // Two ways to be judged: by your own line, or by what all five did together.
  result() {
    const S = this.S,
      b = this.sim.box(this.T),
      gain = (B, A) => k => B.reduce((n, x) => n + x[k], 0) - A.reduce((n, x) => n + x[k], 0),
      sum = gain(b, this.s0),
      margin = S.score[this.T] - S.score[1 - this.T] - this.margin0,
      q = this.quality.length ? this.quality.reduce((a, x) => a + x, 0) / this.quality.length : 0.5,
      release = ['Release quality', Math.round(q * 100) + '%'];
    if (this.me0 != null) {
      const own = i => (B, A) =>
          gain(
            B.filter(x => x.i === i),
            A.filter(x => x.i === i),
          ),
        me = own(this.me0)(b, this.s0),
        foe = own(this.foe0)(this.sim.box(1 - this.T), this.o0),
        stops = me('stl') + me('blk'),
        missed = me('fga') - me('fgm'),
        value = me('pts') + me('reb') * 1.2 + me('ast') * 1.5 + stops * 3 - me('to') * 1.5 - missed * 0.7;
      return {
        // Mostly your box score, then your matchup. The team result is only a nudge.
        grade: clamp(
          Math.round(44 + (value * 3 + (me('pts') - foe('pts')) * 1.4) / Math.max(0.6, this.long) + q * 10 + clamp(margin, -8, 8) * 0.7),
          5,
          100,
        ),
        lines: [
          ['Player', b.find(x => x.i === this.me0).p.name],
          ['Your points', me('pts')],
          ['Your rebounds', me('reb')],
          ['Your assists', me('ast')],
          ['Your threes', me('tpm')],
          ['Steals and blocks', stops],
          ['Steals minus turnovers', me('stl') - me('to')],
          ['Beat your matchup by', me('pts') - foe('pts')],
          release,
        ],
      };
    }
    const scorers = b.filter(x => x.pts > (this.s0.find(z => z.i === x.i)?.pts || 0)).length,
      fg = sum('fga') ? sum('fgm') / sum('fga') : 0,
      stops = sum('blk') + gain(this.sim.box(1 - this.T), this.o0)('to');
    return {
      grade: clamp(
        Math.round(42 + margin * 1.8 + fg * 24 + scorers * 3 + (sum('ast') * 2 + stops * 1.8 - sum('to') * 1.5) / Math.max(0.6, this.long) + q * 8),
        5,
        100,
      ),
      lines: [
        ['Half margin', margin > 0 ? '+' + margin : margin],
        ['Points', sum('pts')],
        ['Players who scored', scorers],
        ['Assists', sum('ast')],
        ['Stops', stops],
        ['Rebounds', sum('reb')],
        ['Field goals', `${sum('fgm')}/${sum('fga')}`],
        release,
      ],
    };
  }
  // Say so the moment a mission is done, not only in the report.
  missions(dt) {
    if ((this.mT = (this.mT ?? 2) - dt) > 0 || this.app.day.event || this.app.day.two) return;
    this.mT = 1;
    const r = this.result();
    for (const g of this.goals)
      if (!g.said && g.climbs && g.test(r, this)) {
        g.said = 1;
        this.ui.toast(`Mission done: ${g.t}`, 'good');
        this.au.ok();
      }
  }
}
// First-game coaching: one instruction at a time, cleared by doing it.
// One player in a lobby game: somebody else may be playing any of the other nine.
class NetPlayer extends PlayerLive {
  get T() {
    return this.app.day.seat > 4 ? 1 : 0;
  }
  get lock() {
    return this.app.day.seat;
  }
  setup() {
    super.setup();
    this.sim.user.on = false;
    this.tips?.end();
    this.tips = null;
    this.goals = [];
    this.m.side = this.T;
    this.S.active = this.lock;
    this.inp = {};
    this.c = null;
  }
  controls() {
    const c = super.controls();
    delete c.slots.timeout;
    return c;
  }
  // The timing bar runs here, from your own press, so the distance to the host does not matter.
  down(s) {
    const S = this.S,
      p = S.pl[this.lock];
    if (s === 'timeout') return;
    if (s === 'shoot' && this.c == null) {
      if (S.phase === 'ft' && S.ft?.p === this.lock && S.ft.st === 'set') this.c = 0;
      else if (S.phase === 'live' && S.ball.owner === this.lock && !p.shot) this.c = 0;
      this.ft = S.phase === 'ft';
      const r = this.sim.R(p);
      this.len = this.ft ? 0.95 : 0.86 - 0.18 * clamp((r.shotConsistency + r.acceleration - 100) / 100);
    }
    this.app.room?.cmd(s, null, S.phase === 'tip' ? S.ph : null);
  }
  up(s) {
    if (s !== 'shoot') return;
    this.app.room?.cmd('release', null, this.c);
    this.c = null;
  }
  choice(i) {
    this.app.room?.cmd('sel', i);
  }
  update(dt) {
    const S = this.S,
      p = S.pl[this.lock];
    S.active = this.lock;
    this.app.room?.steer(this.steer(this.inp, this.app.input));
    if (this.c != null && (this.c += dt / this.len) > 1.15) this.c = null;
    // Close to the rim it turns into a layup or a dunk, which need no timing.
    const jump = this.ft || !p.shot || p.shot.kind === 'jump',
      w = this.sim.window(p) * (this.ft ? 1.15 : 1);
    if (!this.app.opt.meter) this.app.meter(null);
    else if (this.c != null && jump && (this.ft || this.sim.rimD(p) > 1.9))
      this.app.meter(V.set(p.x, p.y + 1.5, p.z), this.c, 0.78, w, 0, this.ft ? 1 : this.sim.look(p));
    else if (S.phase === 'tip' && S.ph > 0.6 && S.ph < 1.6) this.app.meter(V.set(0, 2.5, 0), S.ph / 1.82, 0.78, 0.09);
    else this.app.meter(null);
  }
  event(e) {
    if (e.k === 'timing' && e.i === this.lock) super.event({ ...e, u: 0 });
    else if (e.k === 'covered' && e.p === this.lock) super.event(e);
  }
  end() {
    super.end();
    this.m.side = 0;
    this.app.room?.steer({ x: 0, z: 0 });
  }
}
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
          ? 'your thumb, anywhere on the left half'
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
  // Somebody is on a run. Stopping it is what timeouts are for.
  onRun(t, n) {
    this.runs = t === 1 ? n : 0;
    if (t === 1) {
      this.ui.toast(`They have ${n} straight. Think about a timeout`, 'bad');
      this.app.input.feel('nope');
    }
  }
  choice(i) {
    const o = this.sim.o,
      cyc = (k, L) => {
        o[k] = L[(L.indexOf(o[k]) + 1) % L.length];
        // Changing everything at once is not coaching: give a call time to work.
        if (this.t - (this.lastMv ?? -9) > 5) {
          this.moves++;
          this.lastMv = this.t;
        } else this.fuss = (this.fuss || 0) + 1;
        this.au.click();
        this.c.play('point', { hold: 0.6 });
        // Every new defense gets a verdict twenty seconds later, so you learn what works.
        if (k === 'defense') this.trial = { t: this.t + 20, s: this.S.score[1], n: o.defense };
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
        if (this.runs) {
          this.sim.shift(0, 0.12);
          this.hit('Smart timeout: you broke up their run', 14);
          this.app.vibe.run = [0, 0];
          this.runs = 0;
        }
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
        this.sim.lift(w.p.r, 0.1);
        this.sim.shift(0, 0.035);
        this.told[w.p.r] = this.t;
        this.hit({ cold: `${w.n} shakes it off`, tired: `${w.n} digs in`, talk: `${w.n} locks in` }[w.k], 8);
        return;
      }
      this.cd = 9;
      this.c.play(pickOne(['clap', 'yell', 'fistpump']));
      this.S.lineup[0].forEach(r => this.sim.lift(r, 0.05));
      this.sim.shift(0, 0.05);
      this.m.benchHype = [2, 0];
      this.ui.toast('Bench is up: +5% energy', 'good');
    }
  }
  update(dt) {
    this.cd -= dt;
    const c = this.c,
      tr = this.trial;
    if (tr && this.t > tr.t) {
      const n = this.S.score[1] - tr.s;
      this.trial = null;
      n < 4 ? this.hit(`That defense gave up ${n}. It is working`, 8) : this.ui.toast(`They scored ${n} on that look. Change it`, 'bad');
    }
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
      grade: clamp(
        Math.round(
          46 +
            clamp((d - this.ex * 0.25) * 2, -24, 24) +
            low * 12 +
            Math.min(4, this.moves) * 4 +
            Math.min(4, this.good) * 4 -
            Math.min(12, (this.fuss || 0) * 2),
        ),
        5,
        100,
      ),
      lines: [
        ['Margin on your watch', (d > 0 ? '+' : '') + d],
        ['Adjustments', this.moves + (this.fuss > 2 ? ', and too many at once' : '')],
        ['Lowest legs', Math.round(low * 100) + '%'],
        ['Timeouts left', this.S.to[0]],
      ],
    };
  }
}
// Card decisions in a 3D setting: coach's plan, halftime adjustments, GM desk, interviews.
class Cards extends Shift {
  // How the autopilot plays this one.
  pilot(P) {
    const c = this.deck[this.i];
    if (!c || this.lock || this.t - this.t0 < 1.6 || !P.ready(0.5)) return true;
    const L = c.a.map((a, i) => [a.v, i, this.budget != null && a.cost > this.budget]).filter(q => !q[2]);
    if (L.length) this.choice(L.sort((a, b) => b[0] - a[0])[0][1]);
    return true;
  }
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
    // Say enough of the right things and the room is on your side.
    this.warm = a.v >= 8 ? (this.warm || 0) + 1 : 0;
    if (this.warm === 3) {
      this.pts += 4;
      this.au.roar(0.3);
      this.ui.big('They are with you', 'Three strong answers', 1000);
    }
    if (/^“/.test(a.t) && (!this.quote || Math.abs(a.v - 6) > Math.abs(this.quote.v - 6))) this.quote = a;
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
        ...(this.quote ? [['Tomorrow’s headline', this.quote.t]] : []),
        ...this.lines,
      ],
    };
  }
}
function interview(app, key, coach) {
  const S = app.sim.S,
    w = S.score[0] > S.score[1],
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
      this.star = coach ? new Actor(boss(0, 0x1d2533, this.app.sel.mine)) : new Actor({ ...L });
      this.venue(new Press(this.app.sel.mine, K.court, this.star));
    },
  });
}
class RefLive extends Shift {
  // How the autopilot plays this one.
  pilot(P) {
    const f = this.S.inf,
      b = this.m.ball.position,
      p = this.r.root.position,
      x = clamp(b.x - Math.sign(b.x) * 1.5, -13, 13) - p.x,
      z = clamp(b.z > 0 ? b.z - 5 : b.z + 5, -7.5, 7.5) - p.z;
    if (Math.hypot(x, z) > 1.6) P.lean(x, z, clamp(Math.hypot(x, z) / 3, 0.4, 1));
    if (f && this.S.t - f.t > 0.7 && !(this.cd > 0) && P.ready(0.5)) P.tap({ foul: 'shoot', travel: 'pass', '3sec': 'skill' }[f.type]);
    else if (this.beef && !f && P.ready(1.2)) P.tap('timeout');
    return true;
  }
  setup() {
    this.title = 'Officiate';
    this.goal = 'Stay near the play. Call the violation you see, fast.';
    this.sim.ref = true;
    // New officials get longer to make up their mind, and a nudge toward who did it.
    this.sim.refT = [5, 3.2, 2.8][this.app.opt.level];
    this.r = this.m.refs[0];
    this.m.userRef = 0;
    this.r.at(0, 5.5, Math.PI);
    this.r.play('refIdle');
    this.rx = [];
  }
  controls() {
    if (this.mini) return this.mini.controls();
    return { stick: true, slots: { shoot: 'Foul', pass: 'Travel', skill: '3 seconds', ...(this.beef ? { timeout: 'Talk to the coach' } : {}) } };
  }
  down(s) {
    if (this.mini) return this.mini.down(s);
    if (s === 'timeout' && this.beef) return this.talk();
    const type = { shoot: 'foul', pass: 'travel', skill: '3sec' }[s];
    if (!type || this.cd > 0) return;
    const f = this.S.inf,
      q = f && this.S.pl[f.by],
      near = q && Math.hypot(q.x - this.r.root.position.x, q.z - this.r.root.position.z) < 5;
    const r = this.sim.refCall(type);
    if (!r) return;
    this.cd = 1.6;
    this.au.whistle();
    this.r.play({ foul: 'foulcall', travel: 'travelcall', '3sec': 'whistle' }[type]);
    this.sig = 1.7;
    if (r.ok) {
      this.rx.push(r.react);
      // Being in the right place is what makes a call believable.
      if (near) {
        this.pts += 6;
        this.beefT = Math.max(this.beefT || 0, this.t + 12);
      }
      this.hit(`Good call: ${{ foul: 'foul', travel: 'traveling', '3sec': 'three in the key' }[type]} · ${r.react.toFixed(1)}s`, 14 - r.react * 3);
    } else
      this.miss(r.was ? `Wrong call, that was ${{ foul: 'a foul', travel: 'a travel', '3sec': 'three seconds' }[r.was]}` : 'Inadvertent whistle');
  }
  event(e) {
    if (e.k === 'missedcall')
      this.miss(`Missed: ${{ foul: 'foul', travel: 'travel', '3sec': 'three seconds' }[e.type]} on #${this.sim.info(this.S.pl[e.by]).number}`);
    if (e.k === 'foul' && this.t > (this.beefT ?? 12)) {
      this.beef = 9;
      this.beefT = this.t + 30;
    }
  }
  act(a) {
    this.r.play(a === 'phone' ? 'wave' : a);
  }
  // Every whistle upsets one bench. How you handle it is half the job.
  talk() {
    this.beef = 0;
    const [title, line, opts, ans, yes] = pickOne([
      ['“How is that a foul?!”', 'The coach stayed in the box', ['Explain it', 'Warn', 'Technical'], 0, 'Heard and settled'],
      ['“Call it at both ends!”', 'The coach is a step onto the floor', ['Ignore', 'Warn', 'Technical'], 1, 'Back in the box'],
      ['“You are a joke, ref!”', 'Already warned, and still shouting', ['Laugh', 'Explain it', 'Technical'], 2, 'Point made. The benches settle'],
      ['“What did you see?”', 'A fair question, asked calmly', ['Explain it', 'Walk away', 'Warn'], 0, 'The coach nods'],
    ]);
    this.mini = new Mini(this, { k: 'pick', t: 8, title, card: [['Coach', line]], opts, ans }, ok => {
      this.mini = null;
      ok ? this.hit(yes, 9) : this.ui.toast(`Better: ${opts[ans].toLowerCase()}`);
    });
  }
  update(dt) {
    this.cd = (this.cd || 0) - dt;
    this.beef = Math.max(0, (this.beef || 0) - dt);
    const bad = this.app.opt.level ? null : this.S.inf,
      see = bad && this.S.t - bad.t > 0.35 ? bad.by : -1;
    if (see !== (this.saw ?? -1)) {
      this.saw = see;
      this.ui.pinSet(see < 0 ? [] : [{ pos: () => V.set(this.S.pl[see].x, 2.5, this.S.pl[see].z), icon: '👀', label: 'What was that?', cls: 'hot' }]);
    }
    this.mini?.tick(dt);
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
    this.ui.pinSet([]);
    this.mini?.close();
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
// Where teammates shoot at the far basket.
const OWN = [
  [-C.FT, 0],
  [-10.4, 3.6],
  [-7, -4.8],
  [-10.4, -3.6],
  [-7, 4.8],
];
class Practice extends Shift {
  // How the autopilot plays this one.
  pilot(P) {
    const d = this.d,
      m = P.app.input.auto;
    if (!d) return true;
    if (this.di === 1) return (this.open != null && !this.fly && P.ready(0.45) && this.choice(this.open), true);
    if (this.di !== 2) return false;
    const ux = C.RX - this.ax,
      L = Math.hypot(ux, this.az),
      x = this.ax + (ux / L) * 1.25,
      z = this.az - (this.az / L) * 1.25;
    m.y = clamp((x - d.x) * 2.5, -1, 1);
    m.x = clamp((d.z - z) * 2.5, -1, 1);
    m.run = Math.hypot(x - d.x, z - d.z) > 1;
    if (this.aS > 0 && this.aS < 0.75 && !this.jump && P.ready(0.3)) P.tap('shoot');
    return true;
  }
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
    // You are never the only one in there: a coach feeds you, somebody rebounds, and three
    // teammates work at the other end.
    this.crew = new Crew(this.app, this.v.group, () => this.d);
    this.pals = mates(this.app, this.v.group, this.v.hoop2, -1);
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
      r = this.app.rosters[this.app.sel.mine][mySpot(this.app)].r;
    this.d = new Drill(this, g, v.hoop, 1, { look: L, r, ball: v.ball });
    if (this.di % 3 === 0) this.d.source = () => this.crew.feed();
    Object.assign(this.crew, this.di % 3 ? { stay: [3.4, 6], pose: ['clap', {}, true] } : { stay: null, pose: null });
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
        const a = new Actor(userLook(this.app, others(this.app)[i]));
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
          // Go up late, right at the release, and it is a block.
          const blk = this.aS < 0.42;
          if (blk) this.pts += 8;
          this.hit(blk ? 'Blocked at the release!' : 'Clean contest');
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
      const fast = this.dt - (this.opAt ?? -9) < 0.6;
      if (fast) this.pts += 5;
      this.hit(fast ? 'Saw it before they did' : 'On target');
    } else this.miss('Covered');
    this.open = null;
  }
  update(dt) {
    this.dt += dt;
    const d = this.d,
      b = this.v.ball;
    this.pals.forEach(p => {
      work(p, dt, OWN, 1.6);
      p.update(dt);
    });
    this.crew.update(dt);
    if (!d) return;
    if (this.di === 1) {
      this.openT -= dt;
      if (this.open == null && this.openT < 0 && !this.fly) {
        this.open = Math.floor(Math.random() * 3);
        this.opAt = this.dt;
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
    this.crew.dispose();
    this.pals.forEach(p => p.dispose());
    this.clean();
  }
  result() {
    const r = this.res;
    return {
      grade: r.length ? Math.round(r.reduce((a, x) => a + x[1], 0) / r.length) : 0,
      lines: [...r.map(([a, b]) => [a, b + '%']), ...(r.length > 1 ? [['Work on next', [...r].sort((a, b) => a[1] - b[1])[0][0]]] : [])],
    };
  }
}

// ================= CROWD & SHOW ======================================================
class FanLive extends Shift {
  // How the autopilot plays this one.
  pilot(P) {
    const f = this.shirt,
      c = this.cue();
    if (this.ph.open && !f) return (P.ready(0.5) && P.tap('pass'), true);
    if (f) {
      P.app.input.auto.x = clamp((f.x - this.pos[0]) * 2, -1, 1);
      if (f.t / f.T > 0.88 && P.ready(0.4)) P.tap('shoot');
    } else if (!(this.cd > 0) && P.ready(0.5)) {
      if (c === 'celebrate' || c === 'lift') P.tap('shoot');
      else if (c === 'defense') P.tap('pass');
      else if (this.t % 40 < 1) P.tap('skill');
    }
    return true;
  }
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
    this.fun1 = new Moments(this, {
      can: () => !this.mini && !this.shirt && !this.ph.open && !this.app.fancam.on && !(this.app.fancam.due > 0),
      play: (g, done) => {
        this.mini = new Mini(this, g, (ok, i) => {
          this.mini = null;
          done(ok, i);
        });
      },
      won: q => this.hit(q, 12),
    });
  }
  // Enough of a body for the short tasks in mini.js.
  act(a) {
    this.react(a === 'phone' ? 'wave' : a);
  }
  controls() {
    const p = this.ph;
    if (this.mini) return this.mini.controls();
    // With the phone out the buttons drive the phone; a flying shirt always wins.
    if (p.open && !this.shirt) return { stick: true, slots: { shoot: 'Select', pass: 'Put away' }, choices: p.choices };
    return {
      stick: true,
      slots: this.shirt
        ? { shoot: 'Jump and catch!' }
        : {
            shoot: 'Cheer',
            pass: 'De-fense',
            skill: 'Start wave',
            steal: 'Boo',
            ...(this.app.vibe.leaving && !this.stayed ? { timeout: 'Stay or go?' } : {}),
          },
      choices: [
        { icon: '📱', label: 'Phone', sub: p.ord?.here ? 'Food is here' : p.new ? `${p.new} new` : this.app.credits() + ' cr' },
        ...(this.fun1.item ? [this.fun1.item] : []),
      ],
    };
  }
  choice(i) {
    if (this.mini) return;
    if (i === 1 && !this.ph.open && this.fun1.item) return this.fun1.join();
    this.ph.open ? this.ph.go(i) : this.ph.toggle(true);
  }
  down(s) {
    if (this.mini) return this.mini.down(s);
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
    if (s === 'timeout') return this.app.vibe.leaving && !this.stayed ? this.stay() : null;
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
      if (c === 'defense') {
        // Keep it going in rhythm and the section takes over from you.
        this.chain = this.t - (this.chT ?? -9) < 2.6 ? (this.chain || 0) + 1 : 1;
        this.chT = this.t;
        if (this.chain % 3 === 0) {
          this.pts += 12;
          this.sim.shift(this.m.homeT, 0.02);
          A.cheer(1, 2.4);
          this.ui.big('DE-FENSE! DE-FENSE!', 'The whole section', 1100);
          this.app.input.feel('good');
        }
        this.hit('DE-FENSE!');
      } else this.miss('We have the ball!');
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
  // Your row is picking up its coats.
  stay() {
    this.stayed = 1;
    this.mini = new Mini(
      this,
      {
        k: 'pick',
        t: 9,
        title: 'Your friends want to beat the traffic',
        card: [
          ['The game', 'Looks over'],
          ['The parking lot', 'Filling up'],
        ],
        opts: ['Stay to the end', 'Beat the traffic'],
      },
      (ok, i) => {
        this.mini = null;
        if (i === 1) {
          this.ui.big('Off you go', 'Home before the highlights');
          this.fin = true;
          return;
        }
        this.lines.push(['Stayed to the end', 'True fan']);
        this.app.vibe.boost(0.08);
        this.hit('True fan. Your row sits back down', 16);
      },
    );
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
    this.fun1.tick(dt);
    this.mini?.tick(dt);
    if (this.gone) return;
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
    if (!this.shirt && !this.mini && this.sT < 0 && this.S.phase !== 'live') this.toss();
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
        : mascot(K.court, K.accent || K.alt, { ...K, team: abbr(this.app.sel.home) }, this.app.sel.home);
      this.act.at(0, 1.5, 0);
      // The hype crew dances with fans pulled out of the crowd.
      this.dancers = [-2, 2, -3.6, 3.6].map((x, i) => {
        const a = hype
          ? npc(61 + i * 5, i % 2 ? { top: K.court } : {})
          : npc(100 + i, { ...npcSpec([4, 1, 5, 7][i]), outfit: 'sport', top: K.court, bottom: 0x15171c, cache: null });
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
      // Every twelve in a row the whole building goes with you.
      if (this.R.combo && this.R.combo % 12 === 0) {
        A.wave();
        A.exT = 1;
        this.ui.big(`${this.R.combo} in a row`, 'The building is moving', 900);
        this.app.input.feel('good');
      }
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
  if (post && ['player', 'team', 'coach'].includes(role)) return interview(app, key, role === 'coach');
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
          ? new Actor(boss(0, 0x1d2533, app.sel.mine))
          : role === 'referee'
            ? mine(new Actor(refSpec(0)))
            : ['player', 'team', 'practice'].includes(role)
              ? new Actor(userLook(app))
              : mine(npc(Object.keys(PRESS).indexOf(role) * 7 + 3, { top: this.m.arena.color }));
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
export const halfShot = () => (HalfCourt ??= halfCourt(Drill));
export function makeShift(app, role, key) {
  if (role === 'player' && app.day.room) return new NetPlayer(app, key);
  const live = key.startsWith('live');
  app.lockTo(role);
  if (key === 'setup') return new SetUp(app, key);
  switch (role) {
    case 'team':
      return live ? new PlayerLive(app, key) : new (key === 'post' ? TeamPhoto : FilmRoom)(app, key);
    case 'player':
      return live ? new PlayerLive(app, key) : new { pre: Workout, half: Recovery, post: Autographs }[key](app, key);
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
      if (key === 'half') return new FanShow(app, key, null, halfShot());
      break;
    case 'dj':
      if (live) return new DJLive(app, key);
      break;
    case 'mascot':
      if (live) return new MascotLive(app, key);
      if (key === 'pre') return new MeetGreet(app, key);
      if (key === 'half')
        return new HalfPick(app, key, [
          { icon: '🚀', label: 'Trampoline dunks', sub: 'Sprint, flip, slam', make: (a, k) => new Trampoline(a, k) },
          { icon: '🎩', label: 'Trick shots', sub: 'Behind the back and worse', make: (a, k) => new TrickShow(a, k) },
        ]);
      break;
    case 'broadcaster':
      return live ? new Director(app, key) : key === 'pre' ? new CamOp(app, key) : new Studio(app, key);
    case 'concessions':
      return new Concessions(app, key);
    case 'vendor':
      return new Vendor(app, key);
    case 'bartender':
      return new Bartender(app, key);
    case 'custodian':
      return new Custodian(app, key);
    case 'scout':
      return new Scout(app, key);
    case 'logistics':
      return new Logistics(app, key);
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
      return key === 'half'
        ? new HalfPick(app, key, [
            { icon: '🎤', label: 'Sing the show', sub: 'Marks, melody, big finish', make: (a, k) => new Sing(a, k) },
            { icon: '🍽️', label: 'Stack plates', sub: 'On your head, as high as it goes', make: (a, k) => new Plates(a, k) },
          ])
        : new Sing(app, key);
    case 'hype':
      if (live) return new Hype(app, key);
      if (key === 'half' && !app.day.dance)
        return new HalfPick(app, key, [
          { icon: '🎩', label: 'Trick shots', sub: 'Six shots, no normal ones', make: (a, k) => new TrickShow(a, k) },
          {
            icon: '🕺',
            label: 'Fan dance-off',
            sub: 'Hit the pads on the beat',
            make: (a, k) => {
              a.day.dance = 1;
              const s = makeShift(a, 'hype', k);
              a.day.dance = 0;
              return s;
            },
          },
        ]);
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
  if (role === 'band' && key === 'pre') return new PlazaGig(app, key);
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
