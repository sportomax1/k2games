import { perfect, tight } from './shots.js';
import { aim, fall, touch, H } from './physics.js';
import { MOVES, TURN, pickMove, signature } from './moves.js';
// Match simulation. No rendering and no DOM: it can be run headless, skipped
// forward, snapshotted and tested in Node. Units are meters and seconds.
export const C = { L: 14.3256, W: 7.62, RX: 12.7254, RY: 3.05, R3: 7.239, C3: 6.7056, FT: 8.5344, KEY: 2.4384, G: 9.81, BR: 0.121 };
const cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  mix = (a, b, t) => a + (b - a) * t,
  hyp = Math.hypot,
  wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const DEFAULTS = {
  format: 'quarters',
  period: 180,
  level: 1,
  shotClock: true,
  backcourt: true,
  fouls: true,
  defense: 'man',
  oppDefense: 'man',
  pressure: 'normal',
  oppPressure: 'normal',
  play: 'normal',
  tempo: 1,
  autoSubs: true,
  manualFT: true,
  quick: false,
};
const SPOTS = {
  // attack frame: u = meters out from the rim, v = lateral
  normal: [
    [8.9, 0],
    [6.2, 5.9],
    [6.2, -5.9],
    [1.2, -6.9],
    [1.3, 2.9],
  ],
  spread: [
    [9.3, 0],
    [6, 6.1],
    [6, -6.1],
    [0.7, 7],
    [0.7, -7],
  ],
  cut: [
    [8.9, 1],
    [6.4, 5.4],
    [4.2, -5.6],
    [1, -4.4],
    [4.3, 2.6],
  ],
};
const ZONES = {
  '2-3': [
    [7.4, 2.1],
    [7.4, -2.1],
    [3.2, 5],
    [3.2, -5],
    [1.7, 0],
  ],
  '3-2': [
    [7.8, 0],
    [6.4, 4.7],
    [6.4, -4.7],
    [2.2, 2.3],
    [2.2, -2.3],
  ],
  '1-3-1': [
    [8.4, 0],
    [4.9, 4.9],
    [4.6, 0],
    [4.9, -4.9],
    [1.3, 0],
  ],
};

export class Sim {
  // teams: [{roster, idx}, {roster, idx}]; team 0 is the user's side
  constructor(teams, opts = {}, seed = Date.now() & 0xffff) {
    this.o = { ...DEFAULTS, ...opts };
    this.teams = teams;
    this.events = [];
    this.seed = seed >>> 0;
    this.inp = { x: 0, z: 0, sprint: false };
    this.user = { on: false, tap: false };
    this.ref = false;
    this.autoFT = false;
    this.periods = this.o.format === 'halves' ? 2 : 4;
    this.bench = [0, 1].map(t => teams[t].roster.map((p, i) => ({ i, energy: 1, fouls: 0, out: false, st: this._stat(), mins: 0 })));
    this.queue = [];
    this.rules = this.o;
    this.lastSnap = null;
    this.S = {
      score: [0, 0],
      line: [[], []],
      q: 1,
      clock: this.o.period,
      shot: 24,
      phase: 'idle',
      ph: 0,
      poss: 0,
      tf: [0, 0],
      to: [7, 7],
      mom: 0,
      t: 0,
      dirFlip: 0,
      ball: { x: 0, y: 1.2, z: 0, vx: 0, vy: 0, vz: 0, mode: 'dead', owner: -1, f: 0, side: 1 },
      active: 0,
      lineup: [
        [0, 1, 2, 3, 4],
        [0, 1, 2, 3, 4],
      ],
      arrow: 0,
      log: [],
      shots: [],
      active2: 5,
    };
    this.S.pl = [];
    for (let t = 0; t < 2; t++) for (let s = 0; s < 5; s++) this.S.pl.push(this._mk(t, s, s));
    this.place('tip');
  }
  _stat() {
    return { pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, pf: 0, pm: 0 };
  }
  _mk(t, s, r) {
    return {
      t,
      s,
      r,
      x: 0,
      z: 0,
      y: 0,
      vx: 0,
      vz: 0,
      vy: 0,
      ang: 0,
      act: null,
      at: 0,
      o: {},
      stun: 0,
      cd: 0,
      think: this.rnd() * 0.3,
      tx: 0,
      tz: 0,
      sp: 0,
      paint: 0,
      spot: s,
    };
  }
  rnd() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  ev(k, d = {}) {
    this.events.push({ k, t: this.S.t, ...d });
    const S = this.S,
      p = d.p >= 0 ? S.pl[d.p] : null;
    if (LOGGED[k] && !(k === 'score' && d.kind === 'ft'))
      S.log.push({
        k,
        q: S.q,
        c: Math.round(S.clock * 10) / 10,
        s: [...S.score],
        ...(p ? { t: p.t, r: p.r } : { t: d.team }),
        ...(k === 'score'
          ? { n: d.pts, kind: d.kind, a: d.ast >= 0 ? S.pl[d.ast].r : -1 }
          : k === 'ft'
            ? { made: d.made }
            : k === 'violation'
              ? { type: d.type }
              : k === 'sub'
                ? { r: d.in, out: d.out }
                : {}),
      });
  }
  R(p) {
    return this.teams[p.t].roster[p.r].r;
  }
  info(p) {
    return this.teams[p.t].roster[p.r];
  }
  rec(p) {
    return this.bench[p.t][p.r];
  }
  st(p) {
    return this.rec(p).st;
  }
  dir(t) {
    // Half court: everybody shoots at the same basket.
    if (this.o.half) return 1;
    return (t === 0 ? 1 : -1) * (this.S.dirFlip ? -1 : 1);
  }
  // Human controllers. The first always plays for team 0; the second (local
  // two-player) plays for `p2.t`, against or alongside the first.
  // `nets` (a lobby) is a list of seats instead: any number of people, each locked to one player.
  get humans() {
    if (this.nets) return this.nets;
    if (!this.user.on) return [];
    const a = [{ k: 'active', t: 0, inp: this.inp, n: 0 }];
    if (this.p2) a.push({ k: 'active2', t: this.p2.t, inp: this.inp2, n: 1 });
    return a;
  }
  human(p) {
    const i = this.idx(p);
    return this.humans.find(c => (c.i ?? (c.t === p.t ? this.S[c.k] : -1)) === i);
  }
  // Who is really steering this player now. Nobody, while the autopilot plays or while
  // auto-defense guards for you: it steps in when you let go of the stick without the ball.
  drives(p) {
    if (this.autopilot) return null;
    const c = this.human(p);
    return c && this.o.autoD && !this.nets && !c.n && this.S.poss !== p.t && this.S.t - (this.inT ?? -9) > 0.45 ? null : c;
  }
  // Locked to one spot in the lineup: control never moves to a teammate.
  get lock() {
    return this.o.lock != null && !this.p2 ? this.o.lock : null;
  }
  // Somebody is playing this one and nobody else.
  seated(i) {
    return this.nets ? this.nets.some(c => c.i === i) : this.user.on && this.lock === i;
  }
  take(c, i) {
    if (c.i != null) return;
    if (this.lock != null) i = this.lock;
    const S = this.S,
      o = this.humans.find(q => q !== c && q.t === c.t);
    if (o && S[o.k] === i) S[o.k] = S[c.k];
    S[c.k] = i;
  }
  // Control follows the ball: the passer keeps it unless a human already has the receiver.
  follow(i, from = -1) {
    if (this.nets) return;
    const S = this.S,
      p = S.pl[i],
      L = this.humans.filter(c => c.t === p.t);
    if (!L.length || L.some(c => S[c.k] === i)) return;
    const D = c => hyp(S.pl[S[c.k]].x - p.x, S.pl[S[c.k]].z - p.z);
    this.take(L.find(c => S[c.k] === from) || L.sort((a, b) => D(a) - D(b))[0], i);
  }
  seat() {
    if (this.nets) return;
    this.humans.forEach(c => {
      this.S[c.k] = this.lock ?? c.t * 5;
    });
    const h = this.humans;
    if (h[1]?.t === 0) this.S.active2 = 1;
  }
  joinSecond(mode) {
    this.p2 = { t: mode === 'coop' ? 0 : 1, mode };
    this.inp2 = { x: 0, z: 0, sprint: false };
    this.S.active2 = this.p2.t ? 5 : 1;
  }
  get owner() {
    return this.S.ball.owner >= 0 ? this.S.pl[this.S.ball.owner] : null;
  }
  idx(p) {
    return this.S.pl.indexOf(p);
  }
  rimD(p, t = p.t) {
    return hyp(p.x - this.dir(t) * C.RX, p.z);
  }
  isThree(p) {
    const u = (this.dir(p.t) * C.RX - p.x) * this.dir(p.t);
    return (Math.abs(p.z) > C.C3 && u < 2.75) || this.rimD(p) > C.R3;
  }
  act(p, name, o = {}) {
    p.act = name;
    p.at = 0;
    p.o = o;
  }
  spotXZ(t, u, v) {
    const d = this.dir(t);
    return [d * (C.RX - u), v * d];
  }
  // ---- setup ---------------------------------------------------------------
  place(kind) {
    const S = this.S;
    if (kind === 'tip')
      S.pl.forEach(p => {
        const d = this.dir(p.t),
          a = [
            [-3.4, 0],
            [-1.7, 3.6],
            [-1.7, -3.6],
            [1.9, 2.4],
            [-0.55, 0],
          ][p.s];
        p.x = d * a[0];
        p.z = a[1] * (p.t ? -1 : 1) + (p.s === 3 ? (p.t ? 0 : 0) : 0);
        p.ang = Math.atan2(-p.x, -p.z || 1e-6);
        p.vx = p.vz = p.y = 0;
        p.act = null;
      });
    if (kind === 'tip') {
      Object.assign(S.ball, { x: 0, y: 1.4, z: 0.55, mode: 'dead', owner: -1 });
    }
  }
  tip() {
    this.place('tip');
    this.S.phase = 'tip';
    this.S.ph = 0;
    this.S.tipQ = this.S.tipQ2 = null;
    this.ev('tipoff');
  }
  start() {
    this.tip();
  }
  dead(reason, next, delay = 1.6) {
    const S = this.S;
    S.phase = 'dead';
    S.ph = 0;
    S.delay = delay;
    S.next = next;
    S.reason = reason;
    S.pl.forEach(p => {
      if (p.act === 'shoot' && p.o.r == null) p.act = null;
    });
  }
  possession(t) {
    const S = this.S;
    if (S.poss !== t) S.changes = (S.changes || 0) + 1;
    // Half court: win the ball off them and it has to go back past the arc first.
    S.clear = this.o.half && S.phase === 'live' && S.poss !== t ? 1 : 0;
    S.poss = t;
    S.shot = this.pick ? 16 : 24;
    S.crossed = false;
    S.pl.forEach(p => (p.paint = 0));
    this.snap();
  }
  inbound(t, spot) {
    // spot: {x,z}; clock waits for the catch
    const S = this.S;
    if (S.phase === 'final' || S.phase === 'break') return;
    this.possession(t);
    this.subs();
    // Half court has no baseline pass: check it up at the top.
    if (this.o.half) spot = { x: C.RX - 8.8, z: 0, any: 1 };
    S.phase = 'inbound';
    S.ph = 0;
    S.spot = spot;
    const L = S.pl.filter(p => p.t === t && !p.off);
    let b = this.o.half ? L[0] : L[3];
    if (!spot.any)
      b = L.slice(1)
        .sort((a, c) => hyp(a.x - spot.x, a.z - spot.z) - hyp(c.x - spot.x, c.z - spot.z))
        .sort((a, c) => this.seated(this.idx(a)) - this.seated(this.idx(c)))[0];
    S.inb = this.idx(b);
    S.ball.mode = 'held';
    S.ball.owner = S.inb;
    L.forEach(p => (p.act = null));
    if (this.nets) return;
    for (const c of this.humans) S[c.k] = this.lock ?? c.t * 5 + (this.pick ? (c.t === t && this.o.half ? b.s : 0) : c.t === t ? 0 : b.s ? 0 : 1);
    const h = this.humans;
    if (h[1] && h[1].t === h[0].t) S.active2 = S.active ? 0 : b.s === 1 && t === 0 ? 2 : 1;
  }
  baseline(t) {
    const d = this.dir(t);
    return { x: -d * (C.L + 0.35), z: 2.4 * (this.rnd() < 0.5 ? -1 : 1) };
  }
  sideSpot(x) {
    return { x: cl(x, -C.L + 1, C.L - 1), z: -(C.W + 0.35) };
  }
  give(p) {
    const b = this.S.ball;
    b.mode = 'held';
    b.owner = this.idx(p);
    b.f = 0;
    b.held = 0;
    p.dribbled = 0;
    this.follow(b.owner);
  }
  // ---- snapshots (undo possession, tests) ------------------------------------
  snap() {
    this.lastSnap2 = this.lastSnap;
    this.lastSnap = JSON.stringify({ S: { ...this.S, next: null }, b: this.bench });
  }
  undo() {
    const s = this.lastSnap2 || this.lastSnap;
    if (!s) return false;
    const o = JSON.parse(s);
    this.S = o.S;
    this.bench = o.b;
    this.lastSnap2 = null;
    this.S.pl.forEach(p => {
      p.act = null;
      p.y = 0;
    });
    this.inbound(this.S.poss, this.baseline(this.S.poss));
    this.ev('undo');
    return true;
  }
  // ---- substitutions ---------------------------------------------------------
  sub(t, slot, r) {
    const S = this.S,
      B = this.bench[t][r];
    if (!B || B.out || S.lineup[t].includes(r)) return false;
    if (S.phase === 'live') {
      this.queue = this.queue.filter(q => !(q.t === t && q.slot === slot));
      this.queue.push({ t, slot, r });
      return 'queued';
    }
    const p = S.pl[t * 5 + slot],
      out = p.r;
    p.r = r;
    S.lineup[t][slot] = r;
    this.ev('sub', { team: t, slot, in: r, out });
    return true;
  }
  subs() {
    if (this.pick) return;
    const q = this.queue;
    this.queue = [];
    q.forEach(s => this.sub(s.t, s.slot, s.r));
    const late = this.S.q >= this.periods && this.S.clock < this.o.period * 0.3;
    for (let t = 0; t < 2; t++)
      for (let s = 0; s < 5; s++) {
        const p = this.S.pl[t * 5 + s],
          b = this.rec(p);
        // Locked to one player: they sit only when they foul out.
        const auto = (t === 1 || this.o.autoSubs || (!this.user.on && !this.coach)) && !this.seated(t * 5 + s);
        if (b.out || (auto && b.energy < (late ? 0.25 : 0.5))) {
          const c = this.bench[t]
            .filter(x => !x.out && !this.S.lineup[t].includes(x.i) && (x.energy > b.energy + 0.15 || b.out))
            .sort((a, c2) => Math.abs((a.i % 5) - s) - Math.abs((c2.i % 5) - s) || a.i - c2.i)[0];
          if (c) this.sub(t, s, c.i);
        } else if (auto && late && s !== p.r && !this.bench[t][s].out && this.bench[t][s].energy > 0.5 && !this.S.lineup[t].includes(s))
          this.sub(t, s, s);
        else if (auto && p.r > 4 && b.energy < 0.72 && !this.bench[t][s].out && this.bench[t][s].energy > 0.85 && !this.S.lineup[t].includes(s))
          this.sub(t, s, s);
      }
  }
  canTimeout(t) {
    const S = this.S;
    return !(
      S.to[t] <= 0 ||
      !['dead', 'inbound', 'live'].includes(S.phase) ||
      (S.phase === 'live' && (S.poss !== t || !['held', 'dribble'].includes(S.ball.mode))) ||
      S.reason === 'ft'
    );
  }
  timeout(t) {
    const S = this.S;
    if (!this.canTimeout(t)) return false;
    S.to[t]--;
    const n = S.phase === 'dead' && S.next ? S.next : { f: 'inbound', a: [S.poss, this.sideSpot(S.pl[0].x)] };
    S.phase = 'timeout';
    S.ph = 0;
    S.delay = 14;
    S.next = n;
    S.ball.mode = 'dead';
    S.ball.owner = -1;
    S.pl.forEach(p => {
      p.act = null;
      this.rec(p).energy = Math.min(1, this.rec(p).energy + 0.12);
    });
    this.ev('timeout', { team: t });
    return true;
  }
  // A rest, a drink or a pep talk: energy for one of the user's side, or all of them.
  lift(r, k) {
    for (const b of r == null ? this.bench[0] : [this.bench[0][r]]) b.energy = Math.min(1, b.energy + k);
  }
  resume() {
    const S = this.S;
    if (S.phase === 'timeout') S.ph = S.delay;
  }
  // ---- shooting ----------------------------------------------------------------
  contest(p) {
    let m = 0,
      more = 0,
      who = null;
    const tall = q => this.teams[q.t].h?.[q.r] || 2;
    for (const q of this.S.pl)
      if (q.t !== p.t) {
        const d = hyp(q.x - p.x, q.z - p.z),
          a = Math.atan2(this.dir(p.t) * C.RX - p.x, -p.z),
          front = Math.cos(wrap(Math.atan2(q.x - p.x, q.z - p.z) - a)),
          k =
            cl(1 - (d - 0.8) / 1.35) *
            (0.55 + 0.45 * Math.max(0, front)) *
            (0.62 + this.R(q).contest / 260) *
            (q.act === 'contest' || q.act === 'block' ? 1.15 : 0.85) *
            cl(1 + (tall(q) - tall(p)) * 0.6, 0.85, 1.15);
        if (k > m) {
          more += m;
          m = k;
          who = q;
        } else more += k;
      }
    // Everybody in the way counts, not only the nearest: a shot in traffic is a bad shot.
    return [cl(m + more * 0.15), who];
  }
  // level: whose hands it is in. The computer always shoots by the middle one.
  prob(p, kind, con, q, level = 1) {
    // q: release quality 0..1
    const r = this.R(p),
      e = this.rec(p).energy,
      d = this.rimD(p),
      x = (v, b, k) => b + (v - 80) * k;
    let b;
    if (kind === 'dunk') b = x(Math.max(r.drivingDunk, r.standingDunk), 0.93, 0.002) - con * 0.16;
    else if (kind === 'layup') b = x(r.layup, 0.77, 0.0055) - con * 0.3;
    else if (kind === 'hook') b = x(r.postHook, 0.5, 0.005) - con * 0.17;
    else if (d < 3) b = x(r.closeShot, 0.54, 0.005) - con * 0.24;
    else if (this.isThree(p)) b = x(r.threePointer, 0.38, 0.0048) - con * 0.31 - Math.max(0, d - 7.4) * 0.065;
    else b = x(r.midrange, 0.405, 0.005) - con * 0.3 - Math.max(0, d - 3) * 0.01;
    b += (e - 0.8) * 0.1;
    // With nobody to pass to, the defender knows it is coming.
    if (this.pick < 4) b -= (4 - this.pick) * 0.055;
    if (this.S.q >= this.periods && this.S.clock < 40) b += (r.clutch - 80) * 0.003;
    b += kind === 'dunk' ? 0 : (q - 0.6) * 0.42 + this.heat(p) * 0.035;
    if (kind !== 'dunk') {
      b += [0.05, 0, -0.05][level];
      const s = kind === 'layup' ? r.layup : kind === 'hook' ? r.postHook : d < 3 ? r.closeShot : this.isThree(p) ? r.threePointer : r.midrange;
      if (q > 0.97) b = Math.max(b, perfect(d, s, level, con));
    }
    return cl(b, 0.02, 0.985);
  }
  // How good a look the user has right now, with perfect timing.
  look(p) {
    return this.prob(p, 'jump', this.contest(p)[0], 1, this.o.level);
  }
  ideal(p) {
    return 0.78;
  }
  window(p, kind = 'jump') {
    const r = this.R(p),
      ft = this.S.phase === 'ft';
    return (
      (ft || kind !== 'jump' ? 1 : tight(p.shot?.d0 ?? this.rimD(p), this.contest(p)[0], p.shot && !p.shot.user ? 1 : this.o.level)) *
      mix(0.05, 0.115, cl((r.shotConsistency - 40) / 60)) *
      [1.5, 1, 0.72][this.o.level] *
      (kind === 'jump' ? 1 : 1.5) *
      (1 + this.heat(p) * 0.12)
    );
  }
  shootStart(p, user, oop) {
    const S = this.S,
      d = this.rimD(p),
      r = this.R(p);
    if (S.clear) return void (user && this.ev('takeback', { p: this.idx(p) }));
    const dx = this.dir(p.t) * C.RX - p.x,
      dz = -p.z,
      sp = hyp(p.vx, p.vz),
      toward = sp > 0.6 ? (p.vx * dx + p.vz * dz) / (sp * d) : 0;
    if (p.act && !['pumpfake', 'catch', 'call4ball'].includes(p.act)) return;
    let kind = 'jump';
    if (oop) kind = 'dunk';
    else if (d < 1.9 || (d < 4.2 && toward > 0.45 && sp > 2.2)) {
      const big = Math.max(r.drivingDunk * (sp > 2 ? 1 : 0.6), r.standingDunk * (d < 1.4 ? 1 : 0.5)),
        con = this.contest(p)[0];
      kind =
        big > 74 && this.rnd() < ((big - 62) / 50) * (1 - con * 0.6) && d > 0.5
          ? 'dunk'
          : d < 2.6 && p.s >= 3 && sp < 1.5 && r.postHook > 80 && this.rnd() < 0.55
            ? 'hook'
            : 'layup';
    }
    S.ball.mode = 'held';
    p.shot = {
      kind,
      x0: p.x,
      z0: p.z,
      d0: d,
      user: !!user,
      held: true,
      side: p.z * this.dir(p.t) > 0 ? -1 : 1,
      q: null,
      oop: oop ? 1 : 0,
      fade: toward < -0.5 && sp > 1.5 ? 1 : 0,
      sp,
      dur:
        kind === 'dunk'
          ? 0.72
          : kind === 'layup'
            ? 0.66
            : kind === 'hook'
              ? 0.56
              : mix(0.86, 0.68, cl((r.shotConsistency + r.acceleration - 100) / 100)),
    };
    p.mk = '';
    p.mv = 0;
    const s = p.shot,
      con0 = this.contest(p)[0];
    if (kind === 'layup') {
      // On the way from further out: two real steps, then up.
      const lane = Math.atan2(Math.abs(dz), Math.max(0.01, dx * this.dir(p.t))),
        lat = user ? this.human(p)?.inp : null,
        side = lat ? cl((lat.x * dz - lat.z * dx) / (d || 1), -1, 1) : con0 > 0.3 && this.rnd() < 0.55 ? (this.rnd() < 0.5 ? -1 : 1) : 0;
      if (d > 2.4) {
        s.steps = 0.44;
        s.dur = 0.92;
      }
      s.style =
        lane > 1.25 && d < 2.6
          ? 'reverse'
          : s.steps && Math.abs(side) > 0.55
            ? 'euro'
            : con0 > 0.42 && d > 1.7
              ? 'floater'
              : d < 1.3 && r.strength > 80
                ? 'power'
                : 'finger';
      s.bend = s.style === 'euro' ? -Math.sign(side || 1) : 0;
    }
    if (kind === 'dunk') {
      const open = con0 < 0.5 && r.drivingDunk > 74;
      s.style = oop
        ? this.rnd() < 0.5
          ? 'tomahawk'
          : 'two'
        : open && sp > 1.6
          ? signature(this.info(p), r)
          : r.strength > 84 && this.rnd() < 0.6
            ? 'two'
            : 'one';
      if (TURN[s.style] || s.style === 'windmill' || s.style === 'legs') s.dur = 0.8;
    }
    if (kind === 'jump' && this.S.t - (p.stepT ?? -9) < 1.1) {
      s.step = 1;
      s.fade = 0;
    }
    if (user && this.o.quick) p.shot.auto = this.ideal(p) + (this.rnd() - 0.5) * 0.22;
    if (!user) {
      const w = this.window(p, kind),
        e = (this.rnd() + this.rnd() + this.rnd() - 1.5) * [0.34, 0.24, 0.17][this.o.level];
      p.shot.auto = kind === 'jump' ? this.ideal(p) + e : 0.8;
    }
    this.act(p, kind === 'jump' ? 'shoot' : kind, {
      c: 0,
      side: p.shot.side,
      two: s.style === 'two' || (kind === 'dunk' && r.strength > 90 && d < 2),
      style: s.style || '',
      fade: s.fade,
      ...(kind === 'layup' ? { u: s.steps ? -1 : 0 } : {}),
    });
    p.stl = 0;
    if (kind !== 'jump') {
      p.vx *= 0.6;
      p.vz *= 0.6;
    }
    // Somebody sprinting back can run a breakaway down and pin it on the glass.
    if ((kind === 'layup' || kind === 'dunk') && !oop) {
      const D = this.dir(p.t),
        q = S.pl.find(
          q =>
            q.t !== p.t &&
            !q.act &&
            q.stun <= 0 &&
            q.y < 0.05 &&
            !this.drives(q) &&
            (q.x - p.x) * D < -0.25 &&
            hyp(q.x - p.x, q.z - p.z) < 3.4 &&
            hyp(q.vx, q.vz) > 2.6 &&
            this.R(q).block > 60,
        );
      if (q && this.rnd() < 0.02 + (this.R(q).block - 60) * 0.0035) {
        p.shot.doom = this.idx(q);
        q.chase = { x: q.x, z: q.z };
        this.ev('chase', { p: this.idx(q), on: this.idx(p) });
      }
    }
    this.ev('gather', {
      p: this.idx(p),
      kind,
      oop: p.shot.oop,
      doom: p.shot.doom,
      con: con0,
      style: s.style,
      step: this.S.t - (p.stepT ?? -9) < 1.1 ? 1 : 0,
    });
    // The two nearest defenders challenge; the rest hold their ground and box out.
    const near = S.pl.filter(q => q.t !== p.t).sort((a, c) => hyp(a.x - p.x, a.z - p.z) - hyp(c.x - p.x, c.z - p.z));
    for (const q of near.slice(0, 2))
      if (!this.drives(q)) {
        const dd = hyp(q.x - p.x, q.z - p.z),
          R = this.R(q);
        if (dd < (q === near[0] ? 2.6 : 1.7) && !q.act && q.y < 0.05)
          q.react = {
            t: 0.12 + (this.rnd() * 0.3 * (110 - R.defensiveIQ)) / 40,
            k: (R.block > 78 && kind !== 'jump') || this.rnd() < 0.16 ? 'block' : 'contest',
          };
      }
  }
  shootRelease(p, c) {
    const s = p.shot;
    if (!s || s.q != null) return;
    const w = this.window(p, s.kind),
      e = Math.abs(c - this.ideal(p));
    s.q = s.kind === 'dunk' ? 1 : e < w ? 1 : cl(1 - (e - w) / 0.36, 0, 0.95);
    s.c = c;
    if (s.user)
      this.ev('timing', {
        q: s.q,
        early: c < this.ideal(p),
        u: this.human(p)?.n || 0,
        i: this.idx(p),
        con: this.contest(p)[0],
        d: s.d0,
        jump: s.kind === 'jump',
      });
  }
  launch(p) {
    const S = this.S,
      b = S.ball,
      s = p.shot,
      d = this.dir(p.t),
      three = s.kind === 'jump' && this.isThree({ ...p, x: s.x0, z: s.z0 }),
      down = s.doom != null ? S.pl[s.doom] : null;
    let [con, who] = this.contest(p);
    p.shot = null;
    if (down) {
      who = down;
      con = Math.max(con, 0.6);
      delete down.chase;
    }
    const st = this.st(p);
    let q = s.q ?? 0.5;
    // block / foul at the moment of release
    let foul = null;
    if (who && !down && con > 0.35 && this.o.fouls) {
      const f =
        (0.05 + con * 0.1) * (s.kind === 'jump' ? 0.55 : 1.35) * (who.act === 'block' ? 1.7 : 1) * (this.o.level === 0 && who.t === 0 ? 0.5 : 1);
      if (this.rnd() < f) foul = who;
    }
    if (who && !foul && (down || (who.y > 0.1 && con > 0.4))) {
      const R = this.R(who),
        k = (who.act === 'block' ? 0.26 : 0.05) * (1 + (R.block - 75) / 45) * con * (s.kind === 'dunk' ? 0.45 : 1);
      if (down || this.rnd() < k) {
        this.st(who).blk++;
        st.fga++;
        if (three) st.tpa++;
        S.shots.push([p.t, p.r, Math.round((d * C.RX - s.x0) * d * 100) / 100, Math.round(s.z0 * d * 100) / 100, 0, three ? 3 : 2, S.q]);
        b.mode = 'loose';
        b.owner = -1;
        b.last = who.t;
        const a = Math.atan2(-d, (this.rnd() - 0.5) * 2) + (this.rnd() - 0.5);
        Object.assign(b, { x: p.x + d * 0.3, y: p.y + 2.5, z: p.z, vx: Math.sin(a) * 5, vz: Math.cos(a) * 5, vy: 1.5 });
        this.shift(who.t, 0.12);
        this.streak(p, false);
        const chase = !!down;
        // Pinned on the glass, then it drops back into play.
        if (chase) Object.assign(b, { x: d * (C.RX + 0.24), y: 3.18, z: p.z * 0.5, vx: -d * 2.6, vz: (this.rnd() - 0.5) * 3, vy: 0.6 });
        this.ev('block', { p: this.idx(who), on: this.idx(p), kind: s.kind, chase });
        p.o.r = 0;
        return;
      }
    }
    // On the run or leaning away, you are never quite balanced.
    const lv = s.user ? this.o.level : 1,
      off = s.kind === 'jump' ? (s.fade * 0.05 + cl((s.sp - 1.5) / 4) * 0.09) * [0.5, 1, 1.4][lv] : 0,
      pr = cl(this.prob({ ...p, x: s.x0, z: s.z0 }, s.kind, foul ? con + 0.25 : con, q, lv) - off, 0.02, 0.985),
      made = this.rnd() < pr;
    p.o.r = 0;
    if (!foul || made) {
      st.fga++;
      if (three) st.tpa++;
    }
    b.owner = -1;
    b.last = p.t;
    S.passer = S.lastPass && S.lastPass.to === this.idx(p) && S.t - S.lastPass.t < 4 ? S.lastPass.from : -1;
    const hx = p.x + Math.sin(p.ang) * 0.3,
      hz = p.z + Math.cos(p.ang) * 0.3,
      h = this.info(p) && (this.teams[p.t].h?.[p.r] || 2);
    const y0 = p.y + h * (s.kind === 'layup' ? 1.24 : 1.18);
    const sh = (b.sh = {
      p: this.idx(p),
      t: p.t,
      pts: (three ? 3 : 2) - (this.o.ones ? 1 : 0),
      three,
      made,
      foul: foul ? this.idx(foul) : -1,
      kind: s.kind,
      oop: s.oop,
      con,
      q,
      d: s.d0,
      tm: 0,
      x0: hx,
      y0,
      z0: hz,
    });
    if (s.kind === 'dunk') {
      b.mode = 'dunked';
      sh.T = 0.02;
      sh.tx = d * C.RX;
      sh.tz = 0;
    } else {
      b.mode = 'shot';
      const D = hyp(d * C.RX - hx, hz);
      this.throwIt(sh, d, s.kind === 'jump' || s.kind === 'hook' ? 0.55 + D * 0.075 : s.style === 'floater' ? 0.8 : 0.5, q, s.kind);
    }
    this.ev('shot', {
      p: sh.p,
      kind: s.kind,
      three,
      d: s.d0,
      made,
      q,
      con,
      team: p.t,
      fade: s.fade,
      step: s.step,
      style: s.style,
      oop: s.oop,
      T: sh.T,
      clock: S.clock,
    });
    // Going up in somebody's face and finishing anyway.
    if (
      s.kind === 'dunk' &&
      made &&
      who &&
      con > 0.6 &&
      s.sp > 1.5 &&
      hyp(who.x - p.x, who.z - p.z) < 1.4 &&
      this.rnd() < 0.3 + (this.R(p).vertical - 80) * 0.01
    ) {
      sh.poster = this.idx(who);
      const flat = this.rnd() < 0.45;
      this.act(who, flat ? 'fall' : 'stumble');
      who.vy = Math.min(0, who.vy);
      who.stun = flat ? 1.5 : 0.7;
      const a = Math.atan2(who.x - p.x, who.z - p.z);
      who.vx += Math.sin(a) * 2.6;
      who.vz += Math.cos(a) * 2.6;
      this.ev('poster', { p: sh.p, on: sh.poster, flat, style: s.style });
    }
    if (!foul || made)
      S.shots.push([p.t, p.r, Math.round((d * C.RX - s.x0) * d * 100) / 100, Math.round(s.z0 * d * 100) / 100, made ? 1 : 0, three ? 3 : 2, S.q]);
    if (foul) {
      sh.foulT = 1;
      const F = foul;
      if (this.ref) this.infract('foul', F, p, { shooting: true });
    }
  }
  // Work out the throw: physics.js finds one that really goes in, or really does not.
  throwIt(sh, d, T, q, kind) {
    // High enough to clear the front of the ring, even from right underneath.
    const up = C.RY + (kind === 'layup' ? 0.38 : 0.5) - sh.y0;
    if (up > 0) T = Math.max(T, Math.sqrt((2 * up) / C.G) + Math.sqrt((kind === 'layup' ? 0.76 : 1) / C.G));
    // Hands never start on the far side of the glass.
    if (Math.abs(sh.z0) < 1.1 && sh.x0 * d > 12.9) sh.x0 = 12.9 * d;
    const a = aim({ x: sh.x0 * d, y: sh.y0, z: sh.z0 }, { made: sh.made, q, kind, T, rnd: () => this.rnd() });
    sh.d = sh.d ?? 0;
    sh.n = 0;
    if (a) {
      Object.assign(sh, { vx: a.vx, vy: a.vy, vz: a.vz, N: a.N, F: a.F * H, T: a.N * H, clean: a.clean, air: a.air });
      // Where it will come down: what a good rebounder reads off the flight.
      sh.tx = (a.end.x + a.end.vx * 0.35) * d;
      sh.tz = a.end.z + a.end.vz * 0.35;
    } else {
      // No such throw from here (never seen in play): straight to the ring.
      const e = sh.made ? 0 : 0.3;
      Object.assign(sh, {
        N: Math.ceil(T / H),
        T,
        F: T,
        vx: (C.RX + e - sh.x0 * d) / T,
        vz: -sh.z0 / T,
        vy: (C.RY - sh.y0) / T + (C.G * T) / 2,
        clean: sh.made,
        free: 1,
      });
      sh.tx = d * C.RX;
      sh.tz = 0;
    }
  }
  score(t, n, p, o = {}) {
    const S = this.S;
    S.score[t] += n;
    S.line[t][S.q - 1] ??= 0;
    S.line[t][S.q - 1] += n;
    if (p) this.st(p).pts += n;
    for (const q of S.pl) this.st(q).pm += q.t === t ? n : -n;
    this.shift(t, n * 0.05 + (o.dunk ? 0.06 : 0));
  }
  // Consecutive makes (positive) or misses (negative) from the field.
  streak(p, made) {
    const r = this.rec(p);
    const was = r.run || 0;
    r.run = made ? Math.max(0, was) + 1 : Math.min(0, was) - 1;
    if (Math.abs(r.run) === 2 || Math.abs(r.run) === 3 || was >= 3 !== r.run >= 3) this.ev('streak', { p: this.idx(p), run: r.run, was });
  }
  // -2 ice cold, -1 going cold, 1 heating up, 2 on fire.
  heat(p) {
    const n = this.rec(p).run || 0;
    return n >= 3 ? 2 : n === 2 ? 1 : n <= -3 ? -2 : n === -2 ? -1 : 0;
  }
  shift(t, k) {
    this.S.mom = cl(this.S.mom + (t === 0 ? k : -k), -1, 1);
  }
  resolveShot() {
    const S = this.S,
      b = S.ball,
      sh = b.sh,
      p = S.pl[sh.p],
      F = sh.foul >= 0 && !this.ref ? S.pl[sh.foul] : null,
      d = this.dir(sh.t);
    if (sh.made) {
      const st = this.st(p);
      st.fgm++;
      if (sh.three) st.tpm++;
      if (S.passer >= 0 && S.pl[S.passer].t === sh.t) {
        this.st(S.pl[S.passer]).ast++;
      }
      this.score(sh.t, sh.pts, p, { dunk: sh.kind === 'dunk' });
      if (sh.kind === 'dunk') Object.assign(b, { mode: 'net', x: d * C.RX, y: C.RY - 0.05, z: 0, vx: 0, vy: -6, vz: 0 });
      else Object.assign(b, { mode: 'net', vx: b.vx * 0.3, vy: Math.max(-4.4, b.vy * 0.72), vz: b.vz * 0.3 });
      this.ev('score', {
        p: sh.p,
        team: sh.t,
        pts: sh.pts,
        kind: sh.kind,
        d: sh.d,
        ast: S.passer,
        q: sh.q,
        con: sh.con,
        oop: sh.oop,
        clean: sh.clean,
        poster: sh.poster ?? -1,
        late: S.clock <= 0,
      });
      this.streak(p, true);
      if (this.o.target && S.score[sh.t] >= this.o.target) this.dead('score', { f: 'finish', a: [] }, 1.6);
      else if (F) {
        this.foul(F, p, true, 1);
      } else {
        const o = 1 - sh.t;
        this.dead('score', { f: 'inbound', a: [o, this.baseline(o)] }, sh.kind === 'dunk' ? 1.9 : 1.35);
      }
    } else {
      if (sh.foul < 0) this.streak(p, false);
      if (sh.kind === 'dunk') {
        // Off the back iron, and a long way out.
        const v = 2.4 + this.rnd() * 2.4,
          a = (this.rnd() - 0.5) * 1.8;
        Object.assign(b, { x: d * (C.RX - 0.1), y: C.RY + 0.2, z: 0, vx: -d * Math.cos(a) * v, vz: Math.sin(a) * v, vy: 2.6 + this.rnd() * 2 });
      }
      b.mode = 'loose';
      b.last = sh.t;
      b.shotMiss = 1;
      this.ev('miss', { p: sh.p, team: sh.t, kind: sh.kind, three: sh.three, air: !!sh.air, late: S.clock <= 0 });
      if (F) this.foul(F, p, true, sh.pts);
      else S.shot = Math.max(S.shot, 14);
    }
  }
  // ---- fouls, violations --------------------------------------------------------
  foul(by, on, shooting, shots) {
    const S = this.S,
      B = this.rec(by),
      off = by.t === S.poss && !shooting;
    B.fouls++;
    B.st.pf++;
    if (!off) S.tf[by.t]++;
    this.ev('foul', { p: this.idx(by), on: this.idx(on), shooting, off, n: B.fouls });
    if (B.fouls >= 6) {
      B.out = true;
      this.ev('fouledout', { p: this.idx(by) });
    }
    if (!shooting) this.act(on, 'stumble');
    const bonus = S.tf[by.t] > 4 && !off;
    if (shooting || bonus) {
      const n = shooting ? shots : 2;
      this.dead('foul', { f: 'freeThrows', a: [this.idx(on), n] }, 1.9);
    } else {
      const o = off ? 1 - by.t : on.t;
      this.dead('foul', { f: 'inbound', a: [o, this.sideSpot(on.x)] }, 1.8);
      if (off) this.st(by).to++;
    }
    if (this.S.ball.mode !== 'net') {
      S.ball.mode = 'dead';
      S.ball.owner = -1;
    }
  }
  // Somebody who is not playing walks into the game: play stops and picks up where it was.
  interrupt(delay = 1.8) {
    const S = this.S;
    if (!['live', 'inbound'].includes(S.phase)) return S.phase === 'dead';
    this.ev('whistle', { why: 'court' });
    S.pl.forEach(p => (p.act = p.shot = null));
    S.ball.mode = 'dead';
    S.ball.owner = -1;
    S.ball.sh = null;
    this.dead('trespass', { f: 'inbound', a: [S.poss, this.sideSpot(S.ball.x)] }, delay);
    return true;
  }
  // One shot for the other team, then the game carries on from where it stopped.
  technical(t) {
    const S = this.S;
    if (S.phase !== 'dead' && !this.interrupt()) return false;
    if (S.phase !== 'dead' || S.next?.f === 'techShot') return false;
    const on = S.pl.filter(p => p.t !== t).sort((a, b) => this.R(b).freeThrow - this.R(a).freeThrow)[0];
    S.tf[t]++;
    this.ev('technical', { team: t });
    this.dead('foul', { f: 'techShot', a: [this.idx(on), S.next || { f: 'inbound', a: [S.poss, this.sideSpot(S.ball.x)] }] }, 2.2);
    return true;
  }
  techShot(shooter, keep) {
    this.freeThrows(shooter, 1);
    this.S.ft.keep = keep;
  }
  violation(type, p) {
    const S = this.S;
    this.st(p).to++;
    this.ev('violation', { type, p: this.idx(p), team: p.t });
    S.ball.mode = 'dead';
    S.ball.owner = -1;
    const o = 1 - p.t;
    this.shift(o, 0.04);
    this.dead('violation', { f: 'inbound', a: [o, this.sideSpot(p.x)] }, 1.8);
  }
  freeThrows(shooter, n) {
    const S = this.S;
    if (S.pl[shooter].t !== S.poss) S.poss = S.pl[shooter].t;
    S.phase = 'ft';
    S.ph = 0;
    S.ft = { p: shooter, n, k: 0, st: 'walk', c: 0, held: false };
    const p = S.pl[shooter],
      d = this.dir(p.t);
    S.ball.mode = 'held';
    S.ball.owner = shooter;
    const lanes = [
      [2.1, 1],
      [2.1, -1],
      [3.2, 1],
      [3.2, -1],
      [4.3, 1],
      [4.3, -1],
    ];
    let a = 0;
    const def = S.pl.filter(q => q.t !== p.t).sort((x, y) => y.s - x.s),
      of = S.pl.filter(q => q.t === p.t && q !== p).sort((x, y) => y.s - x.s),
      order = [def[0], def[1], of[0], of[1], def[2]];
    S.pl.forEach(q => {
      q.act = null;
      q.y = 0;
    });
    order.forEach((q, i) => {
      const [o, s] = lanes[i];
      q.tx = d * (C.L - o);
      q.tz = s * (C.KEY + 0.5);
    });
    [def[3], def[4], of[2], of[3]].forEach((q, i) => {
      q.tx = d * 4;
      q.tz = -4.5 + i * 3;
    });
    p.tx = d * (C.FT - 0.12);
    p.tz = 0;
    this.ev('ftstart', { p: shooter, n });
  }
  // Hidden infractions for the referee role: play goes on until someone whistles.
  infract(type, by, on, o = {}) {
    const S = this.S;
    if (S.inf && S.t - S.inf.t < 2.8) return;
    S.inf = { type, by: this.idx(by), on: on ? this.idx(on) : -1, t: S.t, ...o };
    this.ev('infraction', { ...S.inf });
  }
  refCall(type) {
    // returns {ok, type, late}
    const S = this.S,
      i = S.inf;
    if (!['live', 'dead'].includes(S.phase)) return null;
    const ok = i && S.t - i.t < (this.refT || 3.2) && i.type === type;
    S.inf = null;
    if (ok) {
      const by = S.pl[i.by];
      if (type === 'foul') {
        const on = S.pl[i.on];
        const sh = S.ball.sh && S.ball.mode === 'shot' ? S.ball.sh : null;
        const b = S.ball;
        if (i.shooting && S.phase === 'dead') {
          this.foul(by, on, true, 1);
        } else {
          b.sh = null;
          this.foul(by, on, !!i.shooting, 2);
        }
      } else this.violation(type, by);
      return { ok: true, react: S.t - i.t };
    }
    const x = S.pl[0].x;
    if (S.phase === 'live') {
      S.ball.mode = 'dead';
      S.ball.owner = -1;
      this.ev('whistle', {});
      this.dead('inadvertent', { f: 'inbound', a: [S.poss, this.sideSpot(x)] }, 1.6);
    }
    return { ok: false, was: i?.type };
  }
  // ---- passing -------------------------------------------------------------------
  pass(p, to, kind) {
    const S = this.S,
      b = S.ball;
    if (this.owner !== p || p === to || p.shot || !to) return false;
    const d = hyp(to.x - p.x, to.z - p.z),
      v = mix(9.5, 13.5, this.R(p).passAccuracy / 100),
      lob = !kind && this.lobTo(p, to, d),
      T = lob ? 0.55 + d * 0.035 : Math.max(0.18, d / v),
      lead = T * 0.75;
    if (lob) kind = 'lob';
    kind ??= d > 9 ? 'overhead' : this.rnd() < 0.3 ? 'bounce' : 'chest';
    let px = cl(to.x + to.vx * lead, -C.L + 0.4, C.L - 0.4),
      pz = cl(to.z + to.vz * lead, -C.W + 0.4, C.W - 0.4);
    if (lob) {
      // Up by the rim, on the side they are coming from.
      const rx = this.dir(p.t) * C.RX,
        q = 1.25 / Math.max(1.25, hyp(to.x - rx, to.z));
      px = rx + (to.x - rx) * q;
      pz = to.z * q;
    }
    p.ang = Math.atan2(px - p.x, pz - p.z);
    this.act(p, 'pass', { kind });
    b.mode = 'pass';
    b.owner = -1;
    b.last = p.t;
    b.ps = {
      from: this.idx(p),
      to: this.idx(to),
      T,
      tm: -0.09,
      x0: p.x + Math.sin(p.ang) * 0.55,
      z0: p.z + Math.cos(p.ang) * 0.55,
      y0: 1.35,
      x1: px,
      z1: pz,
      y1: lob ? 2.75 : 1.3,
      kind,
      chk: new Array(10).fill(0).map(() => 0),
    };
    S.lastPass = { from: this.idx(p), to: this.idx(to), t: S.t };
    this.follow(this.idx(to), this.idx(p));
    if (!this.human(to)) this.act(to, 'call4ball');
    this.ev('pass', { p: this.idx(p), to: this.idx(to), kind });
    return true;
  }
  // Somebody who can finish above the rim, close to it, with room: throw it up there.
  lobTo(p, to, d) {
    if (this.S.phase !== 'live' || this.S.clear || d < 3 || d > 11 || this.rimD(p) < 3.4 || to.y > 0.02 || to.stun > 0) return false;
    const R = this.R(to);
    return Math.max(R.drivingDunk, R.standingDunk) > 74 && this.rimD(to) < 4.4 && this.rimD(to) > 0.7 && this.open(to) > 0.95 && this.rnd() < 0.45;
  }
  bestPass(p, dirv) {
    let best = null,
      m = -9;
    for (const q of this.S.pl)
      if (q.t === p.t && q !== p && !q.off) {
        const dx = q.x - p.x,
          dz = q.z - p.z,
          d = hyp(dx, dz) || 1;
        let s = this.open(q) * 0.5 - d * 0.05 - this.lane(p, q) * 1.5;
        if (dirv && hyp(...dirv) > 0.3) s += ((dx * dirv[0] + dz * dirv[1]) / d / hyp(...dirv)) * 5;
        if (s > m) {
          m = s;
          best = q;
        }
      }
    return best;
  }
  lane(p, q) {
    let r = 0;
    const dx = q.x - p.x,
      dz = q.z - p.z,
      L = dx * dx + dz * dz || 1;
    for (const e of this.S.pl)
      if (e.t !== p.t) {
        const u = ((e.x - p.x) * dx + (e.z - p.z) * dz) / L;
        if (u > 0.08 && u < 0.95) {
          const d = hyp(p.x + dx * u - e.x, p.z + dz * u - e.z);
          r = Math.max(r, cl(1 - (d - 0.35) / 0.85));
        }
      }
    return r;
  }
  open(p) {
    let m = 9;
    for (const q of this.S.pl) if (q.t !== p.t) m = Math.min(m, hyp(q.x - p.x, q.z - p.z));
    return m;
  }
  // ---- user commands ----------------------------------------------------------------
  // n: which human. In a lobby, their player's number, and v is what they saw when they pressed.
  cmd(k, a, n = 0, v) {
    const S = this.S,
      c = this.nets ? this.nets.find(q => q.i === n) : this.humans[n];
    if (!c) return;
    const lock = c.i ?? this.lock,
      p = S.pl[c.i ?? S[c.k]],
      T = c.t,
      dv = [c.inp.x, c.inp.z];
    if (!p) return;
    const own = this.owner === p,
      mine = S.poss === T;
    if (S.phase === 'tip' && (k === 'shoot' || k === 'block')) {
      const q = (this.nets ? T : n) ? 'tipQ2' : 'tipQ',
        ph = v ?? S.ph;
      if (S[q] == null && ph > 0.7) {
        S[q] = cl(1 - Math.abs(ph - 1.42) / 0.5);
        this.ev('timing', { q: S[q], early: ph < 1.42, u: n, i: c.i });
      }
      return;
    }
    if (S.phase === 'ft') {
      const f = S.ft;
      if (S.pl[f.p].t === T && f.st === 'set' && (lock == null || lock === f.p)) {
        if (k === 'shoot' && !f.held) {
          f.held = true;
          f.c = 0;
        } else if (k === 'release' && f.held) this.ftShoot(v != null && Math.abs(v - f.c) < 0.35 ? v : f.c);
      }
      return;
    }
    if (S.phase === 'inbound' && mine && k === 'pass' && S.ph > 0.3) {
      const b = S.pl[S.inb];
      this.pass(b, a != null ? S.pl[T * 5 + a] : this.bestPass(b, dv));
      return;
    }
    if (S.phase !== 'live' || p.stun > 0) return;
    if (k === 'shoot') {
      if (own) this.shootStart(p, true);
      else if (!mine || S.ball.mode === 'loose') this.jump(p, 'block');
    } else if (k === 'release') {
      if (p.shot && p.shot.user && !this.o.quick) this.shootRelease(p, v != null && Math.abs(v - p.o.c) < 0.35 ? v : p.o.c);
    } else if (k === 'pass') {
      if (own) this.pass(p, a != null ? S.pl[T * 5 + a] : this.bestPass(p, dv));
      else if (mine && this.owner?.t === T) {
        if (lock != null) this.callFor(p);
        else if (this.human(this.owner)) this.act(p, 'call4ball');
        else this.take(c, S.ball.owner);
      } else this.switchDef(c);
    } else if (k === 'switch') {
      if (mine && this.owner?.t === T) return;
      this.switchDef(c, a);
    } else if (k === 'steal') {
      if (own) {
        if (!p.act) (this.act(p, 'pumpfake'), this.fake(p));
      } else this.steal(p);
    } else if (k === 'block') {
      if (own) {
        if (!p.act) (this.act(p, 'pumpfake'), this.fake(p));
      } else this.jump(p, 'block');
    } else if (k === 'skill') {
      if (own) this.skill(p, dv);
      else if (!mine) this.jump(p, 'contest');
    } else if (k === 'sel') {
      const q = S.pl[T * 5 + a];
      if (own && q !== p) this.pass(p, q);
      else if (!mine) this.take(c, T * 5 + a);
    }
  }
  // Ask for the ball. The handler looks up a moment later, unless you are smothered.
  callFor(p) {
    const S = this.S;
    if (S.call && S.t - S.call.t < 1.4) return;
    if (!p.act) this.act(p, 'call4ball');
    S.call = { i: this.idx(p), t: S.t };
    this.ev('callball', { p: S.call.i });
  }
  callTick() {
    const S = this.S,
      c = S.call;
    if (!c || c.done || S.t - c.t < 0.35) return;
    const o = this.owner,
      p = S.pl[c.i];
    if (S.phase !== 'live' || !o || o.t !== p.t || o === p) return void (c.done = 1);
    // Another person has it: they heard you, the pass is up to them.
    if (this.human(o)) return void (c.done = 1);
    if (S.t - c.t > 2.6) {
      c.done = 1;
      return this.ev('covered', { p: c.i });
    }
    if (o.shot || (o.act && o.act !== 'pumpfake')) return;
    // They will not force it: you have to be open, with nobody in the lane.
    const d = Math.min(...S.pl.filter(q => q.t !== p.t).map(q => hyp(q.x - p.x, q.z - p.z)));
    if (d < 0.9 || this.lane(o, p) > 0.25 || o.x * this.dir(o.t) < 0) return;
    c.done = 1;
    this.pass(o, p);
  }
  switchDef(c, a) {
    const S = this.S,
      b = S.ball;
    if (c.i != null || this.lock != null) return;
    if (a != null) {
      this.take(c, c.t * 5 + a);
      return;
    }
    const L = S.pl.filter(q => q.t === c.t && !q.off && !this.human(q)).sort((x, y) => hyp(x.x - b.x, x.z - b.z) - hyp(y.x - b.x, y.z - b.z));
    if (L.length) S[c.k] = this.idx(L[0]);
  }
  jump(p, k) {
    if ((p.act && !['guard'].includes(p.act)) || p.y > 0.05 || p.cd > 0) return;
    this.act(p, k, { side: this.rnd() < 0.5 ? 1 : -1 });
    p.jq = k === 'block' ? 0.13 : 0.1;
    p.jv = k === 'block' ? mix(2.6, 3.7, this.R(p).vertical / 100) : 1.7;
    p.cd = 0.7;
  }
  fake(p) {
    for (const q of this.S.pl)
      if (q.t !== p.t && hyp(q.x - p.x, q.z - p.z) < 1.9 && !this.human(q) && this.rnd() < 0.5 - (this.R(q).defensiveIQ - 75) * 0.008)
        (this.jump(q, 'contest'), (q.stun = 0.35));
  }
  // The stick (or, for the computer, the situation) picks the move. See moves.js.
  skill(p, dv, kind) {
    if (p.act || p.mv > 0 || p.shot || p.y > 0.05) return;
    const S = this.S,
      b = S.ball,
      dx = this.dir(p.t) * C.RX - p.x,
      dz = -p.z,
      d = hyp(dx, dz) || 1,
      sp = hyp(p.vx, p.vz),
      [mx, mz] = dv || [p.vx / 5, p.vz / 5],
      m = Math.min(1, hyp(mx, mz)),
      l = hyp(mx, mz) || 1,
      foes = S.pl.filter(q => q.t !== p.t && !q.off).map(q => [hyp(q.x - p.x, q.z - p.z), q]),
      near = Math.min(...foes.map(f => f[0])),
      lat = (mx * dz - mz * dx) / (l * d),
      k = kind || pickMove({ fwd: (mx * dx + mz * dz) / (l * d), lat, m, sp, near, rnd: this.rnd() }),
      M = MOVES[k];
    if (M.flip) b.side *= -1;
    p.mk = k;
    p.mv = M.T;
    b.low = 1;
    b.f = Math.floor(b.f);
    // Which way they go: where the stick points, or toward the hand the ball ends up in.
    const face = Math.atan2(dx, dz);
    p.ml = m > 0.25 && Math.abs(lat) > 0.3 ? Math.sign(lat) : b.side;
    p.ma = face;
    if (k === 'step') p.stepT = S.t + M.T * 0.6;
    this.ev('move', { p: this.idx(p), m: k, near });
    const h = this.R(p).handling;
    let shook = 0;
    for (const [D, q] of foes)
      if (D < (k === 'step' ? 2.3 : 1.9) && this.rnd() < (0.26 + (h - this.R(q).lateralQuickness) * 0.01) * M.k) {
        q.stun = 0.5 + this.rnd() * 0.35;
        shook = 1;
        if (this.rnd() < 0.1) {
          this.act(q, 'fall');
          q.stun = 1.5;
          this.ev('ankle', { p: this.idx(q), by: this.idx(p), m: k });
        } else this.act(q, 'stumble');
      } else if (k === 'step' && D < 1.9) q.stun = Math.max(q.stun, 0.16);
    return shook;
  }
  steal(p) {
    if (p.act || p.cd > 0) return;
    this.act(p, 'steal', { side: this.rnd() < 0.5 ? 1 : -1 });
    p.cd = 0.8;
    const o = this.owner;
    if (!o || o.t === p.t) return;
    const d = hyp(o.x - p.x, o.z - p.z);
    if (d > 1.65) return;
    const R = this.R(p),
      r = this.R(o),
      u = this.human(p);
    const k =
        cl((u ? 0.2 : 0.13) + (R.steal - r.handling) * 0.005 + (this.S.ball.low ? -0.05 : 0.02) + (o.shot ? -0.12 : 0)) *
        (u ? [1.4, 1, 0.8][this.o.level] : 1),
      f = 0.1 + (u ? 0.03 : 0);
    if (this.rnd() < k) {
      this.st(p).stl++;
      this.st(o).to++;
      o.shot = null;
      this.act(o, 'stumble');
      o.stun = 0.4;
      this.possession(p.t);
      this.give(p);
      p.act = null;
      this.shift(p.t, 0.1);
      this.ev('steal', { p: this.idx(p), on: this.idx(o) });
    } else if (this.o.fouls && this.rnd() < f) {
      if (this.ref) {
        this.act(o, 'stumble');
        this.infract('foul', p, o);
      } else this.foul(p, o, false);
    }
  }
  ftShoot(c) {
    const S = this.S,
      f = S.ft,
      p = S.pl[f.p],
      w = this.window(p) * 1.15,
      e = Math.abs(c - 0.78),
      q = e < w ? 1 : cl(1 - (e - w) / 0.34);
    f.held = false;
    f.st = 'fly';
    f.k++;
    f.tm = 0;
    const r = this.R(p).freeThrow,
      k = cl(0.68 + (r - 80) * 0.008 + (q - 0.7) * 0.45, 0.05, 0.99);
    f.made = q === 1 && this.o.level < 2 ? this.rnd() < 0.97 : this.rnd() < k;
    const hu = this.nets ? this.human(p) : this.humans.find(x => x.t === p.t);
    if (hu) this.ev('timing', { q, early: c < 0.78, u: hu.n, i: f.p });
    p.o.r = 0;
    const d = this.dir(p.t);
    Object.assign(S.ball, {
      mode: 'shot',
      owner: -1,
      last: p.t,
      sh: {
        p: f.p,
        t: p.t,
        ft: true,
        made: f.made,
        tm: 0,
        x0: p.x + d * 0.3,
        y0: 2.4,
        z0: 0,
      },
    });
    this.throwIt(S.ball.sh, d, 0.98, q, 'ft');
    this.st(p).fta++;
  }
  // ---- main step -------------------------------------------------------------------
  step(dt) {
    const S = this.S,
      b = S.ball;
    S.t += dt;
    S.ph += dt;
    if (hyp(this.inp.x, this.inp.z) > 0.2) this.inT = S.t;
    // Running the whole team, auto-defense keeps you on whoever is nearest the ball.
    else if (
      this.o.autoD &&
      !this.nets &&
      !this.autopilot &&
      this.lock == null &&
      this.user.on &&
      S.phase === 'live' &&
      S.poss === 1 &&
      S.t - (this.swT || 0) > 1.2
    ) {
      this.swT = S.t;
      const c = this.humans[0],
        D = q => hyp(q.x - b.x, q.z - b.z),
        q = S.pl.filter(q => !q.t && (S.pl[S.active] === q || !this.human(q))).sort((x, y) => D(x) - D(y))[0];
      if (c && q && D(q) + 1 < D(S.pl[S.active])) this.take(c, this.idx(q));
    }
    for (const p of S.pl) {
      p.at += dt;
      p.cd = Math.max(0, p.cd - dt);
      p.stun = Math.max(0, p.stun - dt);
      p.mv = Math.max(0, (p.mv || 0) - dt);
      if (p.mk && p.mv <= 0) p.mk = '';
      if (p.act && LEN[p.act] && p.at > LEN[p.act]) p.act = null;
      if (p.act === 'shoot' && p.o.r != null) {
        p.o.r += dt;
        if (p.o.r > 0.8 && p.y <= 0) p.act = null;
      }
      if (p.jq > 0 && (p.jq -= dt) <= 0) p.vy = p.jv;
      if (p.react && (p.react.t -= dt) <= 0) {
        const k = p.react.k;
        p.react = null;
        this.jump(p, k);
      }
    }
    if (b.low && !(this.owner?.mv > 0)) b.low = 0;
    if (S.call) this.callTick();
    switch (S.phase) {
      case 'tip':
        this.tipStep();
        break;
      case 'live':
        this.clockStep(dt);
        if (S.phase === 'live') {
          this.ai(dt);
          this.spread();
        }
        break;
      case 'inbound':
        this.ai(dt);
        this.spread();
        this.inbStep();
        break;
      case 'dead':
        this.ai(dt);
        this.spread();
        if (S.ph > S.delay && b.mode !== 'shot') this.go();
        break;
      case 'ft':
        this.ftStep(dt);
        break;
      case 'timeout':
        S.pl.forEach(p => {
          const bx = p.t ? 7.4 : -7.4,
            a = (p.s / 5) * 6.28;
          p.tx = bx + Math.sin(a) * 1.1;
          p.tz = -7.9 + Math.cos(a) * 0.8;
          p.sp = 0.5;
          p.face = Math.atan2(bx - p.x, -7.9 - p.z);
        });
        if (S.ph > S.delay) this.go();
        break;
      default:
        S.pl.forEach(p => {
          p.tx = p.x;
          p.tz = p.z;
          p.sp = 0;
        });
    }
    this.move(dt);
    this.ball(dt);
    return S.phase;
  }
  go() {
    const n = this.S.next;
    this.S.next = null;
    if (n) this[n.f](...n.a);
  }
  tipStep() {
    const S = this.S,
      b = S.ball,
      J = [S.pl[4], S.pl[9]],
      t = S.ph;
    S.pl.forEach(p => {
      p.tx = p.x;
      p.tz = p.z;
      p.sp = 0;
      p.face = Math.atan2(-p.x, -p.z || 1e-6);
    });
    if (t > 0.9) {
      const u = t - 0.9;
      b.mode = 'toss';
      b.x = 0;
      b.z = mix(0.45, 0, cl(u * 3));
      b.y = 1.6 + 6 * u - (C.G * u * u) / 2;
    }
    if (t > 1.22 && !S.jumped) {
      S.jumped = 1;
      J.forEach(p => {
        this.act(p, 'jumpball');
        p.vy = 3.1;
      });
    }
    if (t > 1.62) {
      S.jumped = 0;
      const a = this.R(J[0]),
        c = this.R(J[1]),
        q = this.nets
          ? 0.5 + ((S.tipQ ?? 0.4) - (S.tipQ2 ?? 0.4)) * 0.6
          : this.user.on
            ? (S.tipQ ?? 0.3) - (this.p2?.t ? (S.tipQ2 ?? 0.3) - 0.5 : 0)
            : 0.5;
      const w = this.rnd() < cl(0.5 + (a.vertical - c.vertical) * 0.006 + (q - 0.5) * 0.8, 0.08, 0.92) ? 0 : 1;
      S.phase = 'live';
      S.ph = 0;
      S.arrow = 1 - w;
      this.possession(w);
      const g = S.pl[w * 5];
      Object.assign(b, {
        mode: 'pass',
        owner: -1,
        last: w,
        ps: { from: w * 5 + 4, to: w * 5, T: 0.55, tm: 0, x0: 0, y0: b.y, z0: 0, x1: g.x, z1: g.z, y1: 1.3, kind: 'tip', chk: [] },
      });
      this.seat();
      this.ev('tipwon', { team: w });
    }
  }
  inbStep() {
    const S = this.S,
      p = S.pl[S.inb],
      at = hyp(p.x - S.spot.x, p.z - S.spot.z) < 0.5;
    p.tx = S.spot.x;
    p.tz = S.spot.z;
    p.sp = 0.85;
    if (at) p.face = Math.atan2(-Math.sign(S.spot.x) * (Math.abs(S.spot.x) > C.L ? 1 : 0), Math.abs(S.spot.z) > C.W ? -Math.sign(S.spot.z) : 0);
    if (this.o.half) {
      if ((at && S.ph > 1.3) || S.ph > 4) {
        S.phase = 'live';
        S.ph = 0;
        p.act = null;
        this.give(p);
        this.ev('check', { p: S.inb });
      }
      return;
    }
    if (at || S.ph > 3) {
      S.rdy = (S.rdy || 0) + 1 / 60;
      if (p.act !== 'hold' && !p.act) this.act(p, 'hold');
      const u = this.humans.some(c => c.t === S.poss);
      if (S.ph > (u ? 3.4 : 1.1)) {
        S.rdy = 0;
        const L = S.pl.filter(q => q.t === p.t && q !== p && !q.off),
          g = this.open(L[0]) > 1 || L[0] === p ? L[0] : this.bestPass(p);
        this.pass(p, g);
      }
    }
  }
  clockStep(dt) {
    const S = this.S,
      b = S.ball;
    const run = b.mode !== 'net';
    if (run && !this.held) S.clock -= dt;
    for (let t = 0; t < 2; t++)
      this.bench[t].forEach(x => {
        if (!S.lineup[t].includes(x.i)) x.energy = Math.min(1, x.energy + dt * 0.0022 * this.pace);
        else x.mins += dt;
      });
    if (this.o.shotClock && b.mode !== 'shot' && b.mode !== 'dunked') {
      S.shot -= dt;
      if (S.shot <= 0 && S.clock > 0) {
        const p = this.owner || S.pl.find(q => q.t === S.poss);
        if (!(this.owner?.shot && this.owner.y > 0.1)) {
          this.violation('shotclock', p);
          return;
        }
      }
    }
    if (S.clock <= 0) {
      S.clock = 0;
      if (b.mode === 'shot' || b.mode === 'dunked') return;
      this.endPeriod();
    }
  }
  get pace() {
    return 720 / this.o.period;
  }
  endPeriod() {
    const S = this.S;
    S.pl.forEach(p => {
      p.shot = null;
      p.act = null;
    });
    S.ball.mode = 'dead';
    S.ball.owner = -1;
    const fin = S.q >= this.periods && S.score[0] !== S.score[1];
    S.phase = fin ? 'final' : 'break';
    S.half = S.q === this.periods / 2;
    S.ph = 0;
    this.ev(fin ? 'final' : 'period', { q: S.q, half: S.half });
  }
  nextPeriod() {
    const S = this.S;
    if (S.phase !== 'break') return;
    if (S.half) S.dirFlip ^= 1;
    S.half = false;
    S.q++;
    S.clock = S.q > this.periods ? Math.max(30, this.o.period * 0.42) : this.o.period;
    S.tf = [0, 0];
    for (let t = 0; t < 2; t++) this.bench[t].forEach(x => (x.energy = Math.min(1, x.energy + 0.25)));
    if (S.q > this.periods) {
      S.phase = 'dead';
      this.tip();
      return;
    }
    S.phase = 'dead';
    const t = S.q === 4 ? 1 - S.arrow : S.arrow;
    S.pl.forEach(p => {
      const [x, z] = this.spotXZ(p.t === t ? p.t : 1 - p.t, 10 + p.s, SPOTS.normal[p.s][1] * 0.8);
      p.x = -x * 0.1;
      p.z = z;
    });
    this.inbound(t, { x: 0, z: -(C.W + 0.35) });
  }
  // A pickup game: n a side, half or full court, ones and twos, first to a number.
  // me, foe: who starts, by place in the roster.
  pickup({ n = 5, half = true, target = 11, me = 0, foe = 0 }) {
    const S = this.S;
    this.pick = n;
    Object.assign(this.o, { half, target, ones: true, fouls: false, shotClock: true, backcourt: false, defense: 'man', oppDefense: 'man' });
    this.held = true;
    S.pl.forEach(p => {
      const lead = p.t ? foe : me;
      // Your pick takes the first spot, the usual starters fill in behind.
      p.r = p.s ? [0, 1, 2, 3, 4, 5].filter(r => r !== lead)[p.s - 1] : lead;
      S.lineup[p.t][p.s] = p.r;
      p.off = p.s >= n;
      [p.x, p.z] = p.off ? [60 + p.s + p.t * 5, 60] : this.spotXZ(p.t, 6 + (p.t ? 0 : 2.4), SPOTS.normal[p.s][1] * 0.8);
    });
    this.inbound(this.rnd() < 0.5 ? 0 : 1, { x: 0, z: -(C.W + 0.35) });
  }
  finish() {
    this.S.phase = 'final';
    this.S.ph = 0;
    this.ev('final', { q: this.S.q });
  }
  // Drop straight into a moment: {q, clock, score, poss, tf, energy}
  scenario(o) {
    const S = this.S;
    S.q = o.q ?? this.periods;
    S.clock = o.clock;
    S.score = [...o.score];
    S.line = S.score.map(n => {
      const L = [],
        k = Math.floor(n / S.q);
      for (let i = 0; i < S.q; i++) L.push(i === S.q - 1 ? n - k * i : k);
      return L;
    });
    S.tf = o.tf ? [...o.tf] : [4, 4];
    S.to = o.to ? [...o.to] : [2, 2];
    if (S.q > this.periods / 2) S.dirFlip = 1;
    for (let t = 0; t < 2; t++)
      this.bench[t].forEach((b, i) => {
        b.energy = i < 5 ? (o.energy ?? 0.72) : 0.95;
      });
    S.pl.forEach(p => {
      const [x, z] = this.spotXZ(p.t === o.poss ? p.t : 1 - p.t, 9 + p.s, SPOTS.normal[p.s][1] * 0.8);
      p.x = x * 0.3;
      p.z = z;
    });
    S.phase = 'dead';
    this.inbound(o.poss, this.sideSpot(o.x ?? this.dir(o.poss) * 3));
  }
  // Fast-forward without rendering. until(S) stops it.
  skip(until, max = 1e5) {
    const u = this.user.on,
      r = this.ref;
    this.user.on = false;
    this.ref = false;
    let n = 0;
    while (!until(this.S) && this.S.phase !== 'final' && n++ < max) {
      if (this.S.phase === 'break') {
        if (until(this.S)) break;
        this.nextPeriod();
      } else if (this.S.phase === 'timeout') this.resume();
      this.step(1 / 30);
    }
    this.user.on = u;
    this.ref = r;
    if (u && this.owner) this.follow(this.S.ball.owner);
    return n;
  }
  ftStep(dt) {
    const S = this.S,
      f = S.ft,
      p = S.pl[f.p],
      b = S.ball,
      d = this.dir(p.t);
    S.pl.forEach(q => {
      q.sp = 0.5;
      q.face = Math.atan2(d * C.RX - q.x, -q.z);
    });
    f.tm = (f.tm || 0) + dt;
    if (f.st === 'walk') {
      p.face = (d * Math.PI) / 2;
      if ((hyp(p.x - p.tx, p.z - p.tz) < 0.12 && f.tm > 0.8) || f.tm > 4) {
        p.x = p.tx;
        p.z = p.tz;
        f.st = 'set';
        f.tm = 0;
        b.mode = 'held';
        b.owner = f.p;
        this.act(p, 'triple');
      }
    } else if (f.st === 'set') {
      const man =
        (this.nets ? this.seated(f.p) : this.humans.some(x => x.t === p.t) && (this.lock == null || this.lock === f.p)) &&
        this.o.manualFT &&
        !this.autoFT;
      if (man && !f.held) {
        if (f.tm > 9) {
          f.held = true;
          f.auto = 0.5;
        }
      } else if (!f.held && f.tm > 1) {
        f.held = true;
        f.c = 0;
        f.auto = 0.78 + (this.rnd() + this.rnd() - 1) * 0.22;
      }
      if (f.held) {
        if (p.act !== 'freethrow') this.act(p, 'freethrow', { c: 0 });
        f.c += dt / 0.95;
        p.o.c = Math.min(1, f.c / 0.9);
        if ((f.auto && f.c >= f.auto) || f.c > 1.15) {
          f.auto = 0;
          this.ftShoot(f.c);
        }
      }
    } else if (f.st === 'fly') {
      if (p.o.r != null) p.o.r += dt;
      if (b.mode !== 'shot' && !f.done) {
        f.done = 1;
        f.tm = 0;
        const st = this.st(p);
        if (f.made) {
          st.ftm++;
          this.score(p.t, 1, p);
          this.ev('ft', { made: true, p: f.p, team: p.t });
        } else this.ev('ft', { made: false, p: f.p, team: p.t });
        if (f.k >= f.n) {
          if (f.keep) {
            b.mode = 'dead';
            this.dead('trespass', f.keep, 1);
          } else if (f.made) {
            const o = 1 - p.t;
            this.dead('score', { f: 'inbound', a: [o, this.baseline(o)] }, 1.1);
          } else {
            S.phase = 'live';
            S.ph = 0;
            S.shot = 14;
            b.shotMiss = 1;
          }
          return;
        }
      }
      if (f.done && f.tm > 0.9) {
        f.st = 'walk';
        f.done = 0;
        f.tm = 0.3;
        p.act = null;
        b.mode = 'held';
        b.owner = f.p;
      }
    }
  }
  // ---- ball ---------------------------------------------------------------------------
  ball(dt) {
    const S = this.S,
      b = S.ball,
      o = this.owner;
    if (b.mode === 'held' || b.mode === 'dribble') {
      if (!o) return;
      const sp = hyp(o.vx, o.vz);
      b.held = (b.held || 0) + dt;
      if (S.phase === 'live' && !o.act && !o.shot && (sp > 0.5 || o.dribbled || b.held > 0.35)) {
        b.mode = 'dribble';
        o.dribbled = 1;
      } else if (o.act && o.act !== 'point') b.mode = 'held';
      if (b.mode === 'dribble') {
        const f0 = b.f;
        // One bounce to a move, in time with the hands.
        if (o.mk && o.mv > 0) b.f = Math.floor(f0 + 1e-6) + Math.min(0.999, 1 - o.mv / MOVES[o.mk].T);
        else b.f += dt * mix(1.45, 1.9, cl(sp / 6)) * (b.low ? 1.5 : 1);
        if (Math.floor(f0 - 0.5) !== Math.floor(b.f - 0.5)) this.ev('bounce', { v: b.low ? 0.7 : 0.4 + cl(sp / 7) * 0.25, own: 1 });
      }
      b.x = o.x + Math.sin(o.ang) * 0.4;
      b.z = o.z + Math.cos(o.ang) * 0.4;
      b.y = o.y + 1.1;
      if (S.phase === 'live') {
        if (Math.abs(o.x) > C.L + 0.02 || Math.abs(o.z) > C.W + 0.02) {
          this.violation('oob', o);
          return;
        }
        if (S.clear && this.isThree(o)) {
          S.clear = 0;
          this.ev('cleared', { p: b.owner });
        }
        const u = o.x * this.dir(o.t);
        if (u > 0.3) S.crossed = true;
        if (this.o.backcourt && S.crossed && u < -0.25) this.violation('backcourt', o);
      }
      return;
    }
    if (b.mode === 'pass') {
      const s = b.ps;
      s.tm += dt;
      const u = cl(s.tm / s.T),
        to = S.pl[s.to];
      if (s.tm < 0) {
        b.x = s.x0;
        b.z = s.z0;
        b.y = s.y0;
        return;
      }
      b.x = mix(s.x0, s.x1, u);
      b.z = mix(s.z0, s.z1, u);
      b.y =
        s.kind === 'bounce'
          ? u < 0.6
            ? mix(s.y0, C.BR, u / 0.6)
            : mix(C.BR, 1.05, (u - 0.6) / 0.4)
          : mix(s.y0, s.y1, u) + Math.sin(u * Math.PI) * (s.kind === 'overhead' ? 0.9 : s.kind === 'lob' ? 1.1 : s.kind === 'tip' ? 0.3 : 0.12);
      if (s.kind === 'bounce' && u > 0.6 && !s.bn) {
        s.bn = 1;
        this.ev('bounce', { v: 0.8 });
      }
      if (s.kind !== 'tip')
        for (const q of S.pl)
          if (q.t !== b.last && !s.chk[this.idx(q)] && q.stun <= 0) {
            const d = hyp(q.x - b.x, q.z - b.z);
            if (d < 0.95 && u > 0.1 && u < 0.97) {
              s.chk[this.idx(q)] = 1;
              const k = (0.085 + (this.R(q).steal - this.R(S.pl[s.from]).passAccuracy) * 0.004) * (1.2 - d) * (this.human(q) ? 1.8 : 1);
              if (this.rnd() < k) {
                this.st(q).stl++;
                this.st(S.pl[s.from]).to++;
                this.possession(q.t);
                this.give(q);
                this.act(q, 'catch');
                this.shift(q.t, 0.1);
                S.phase = 'live';
                this.ev('steal', { p: this.idx(q), on: s.from, pass: true });
                return;
              }
            }
          }
      if (s.kind === 'lob' && (1 - u) * s.T < 0.27 && !s.up) {
        s.up = 1;
        this.act(to, 'rebound');
        to.vy = 2.6;
      }
      if (u >= 1) {
        const d = hyp(to.x - b.x, to.z - b.z);
        if (d < 1.5) {
          if (S.phase === 'inbound') {
            S.phase = 'live';
            S.ph = 0;
          }
          this.give(to);
          if (s.kind === 'lob' && d < 1.2 && S.phase === 'live') {
            // Caught at the rim: there is only one thing to do with it.
            to.act = null;
            this.shootStart(to, false, 1);
            to.at = 0.25;
          } else this.act(to, 'catch');
          this.ev('catch', { p: s.to });
        } else {
          b.mode = 'loose';
          const k = 1 / s.T;
          b.vx = (s.x1 - s.x0) * k * 0.6;
          b.vz = (s.z1 - s.z0) * k * 0.6;
          b.vy = 0;
          if (S.phase === 'inbound') S.phase = 'live';
        }
      }
      return;
    }
    if (b.mode === 'shot' || b.mode === 'dunked') {
      const s = b.sh;
      s.tm += dt;
      const D = this.dir(s.t),
        dunk = b.mode === 'dunked';
      let u = cl(s.tm / s.T);
      if (dunk) {
        b.x = D * C.RX;
        b.z = 0;
        b.y = C.RY + 0.1;
      } else {
        // The same fixed steps the throw was worked out with, so it lands the same way.
        const q = (s.b ??= { x: s.x0 * D, y: s.y0, z: s.z0, vx: s.vx, vy: s.vy, vz: s.vz }),
          to = Math.min(s.N, Math.floor(s.tm / H + 1e-6));
        while (s.n < to) {
          s.n++;
          fall(q);
          const t = !s.free && touch(q);
          if (t && t[1] > 0.35) this.ev(t[0], { d: D, v: cl(t[1] / 5, 0.12, 1), at: 1 });
        }
        u = s.n >= s.N ? 1 : 0;
        const e = u ? 0 : s.tm - s.n * H;
        b.x = (q.x + q.vx * e) * D;
        b.y = q.y + q.vy * e;
        b.z = q.z + q.vz * e;
        b.vx = q.vx * D;
        b.vy = q.vy;
        b.vz = q.vz;
      }
      if (u >= 1) {
        if (s.made) this.ev('swish', { d: D, dunk: dunk ? 1 : 0, clean: s.clean ? 1 : 0, vx: dunk ? 0 : b.vx, vz: dunk ? 0 : b.vz });
        else if (dunk) this.ev('rim', { d: D, v: 1, at: 1 });
        if (s.ft) {
          if (s.made) Object.assign(b, { mode: 'net', vx: b.vx * 0.3, vz: b.vz * 0.3, vy: Math.max(-4, b.vy * 0.72) });
          else b.mode = 'loose';
        } else {
          const c0 = S.clock <= 0;
          this.resolveShot();
          if (c0 && S.phase !== 'final' && S.next?.f !== 'freeThrows') this.endPeriod();
        }
      }
      return;
    }
    if (b.mode === 'net') {
      // The cords hold it for a moment, then let go.
      const inNet = b.y > C.RY - 0.5;
      b.vy -= C.G * dt * (inNet ? 0.35 : 1);
      if (inNet) b.vy = Math.max(b.vy, -4.6);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (inNet) {
        const D = this.dir(b.sh?.t ?? S.poss) * C.RX;
        b.x += (D - b.x) * Math.min(1, dt * 14);
        b.z -= b.z * Math.min(1, dt * 14);
      }
      if (b.y < C.BR) {
        b.y = C.BR;
        if (Math.abs(b.vy) > 1) this.ev('bounce', { v: cl(-b.vy / 7, 0.2, 1) });
        b.vy *= -0.55;
      }
      return;
    }
    if (b.mode === 'loose') {
      // Off the iron or the glass again, if that is where it is going.
      const D = Math.sign(b.x) || 1,
        n = Math.max(1, Math.round(dt / H)),
        q = { x: b.x * D, y: b.y, z: b.z, vx: b.vx * D, vy: b.vy, vz: b.vz };
      for (let i = 0; i < n; i++) {
        fall(q, dt / n);
        const t = touch(q, 1);
        if (t && t[1] > 0.6) this.ev(t[0], { d: D, v: cl(t[1] / 5, 0.12, 1) });
      }
      Object.assign(b, { x: q.x * D, y: q.y, z: q.z, vx: q.vx * D, vy: q.vy, vz: q.vz });
      if (b.y < C.BR) {
        b.y = C.BR;
        if (b.vy < -1) this.ev('bounce', { v: cl(-b.vy / 7, 0.2, 1) });
        b.vy *= -0.68;
        b.vx *= 0.82;
        b.vz *= 0.82;
      }
      if (S.phase !== 'live') return;
      if (Math.abs(b.x) > C.L + 0.1 || Math.abs(b.z) > C.W + 0.1 || (this.o.half && b.x < -0.6)) {
        const o2 = 1 - (b.last ?? S.poss),
          k = Math.abs(b.x) > C.L;
        this.ev('violation', { type: 'oob', team: b.last, loose: 1 });
        b.mode = 'dead';
        this.dead('oob', { f: 'inbound', a: [o2, k ? { x: Math.sign(b.x) * (C.L + 0.35), z: Math.sign(b.z || 1) * 3 } : this.sideSpot(b.x)] }, 1.2);
        return;
      }
      let best = null,
        m = 0;
      for (const p of S.pl) {
        if (p.stun > 0.15) continue;
        const d = hyp(p.x - b.x, p.z - b.z),
          h = 2.42 + p.y;
        if (d < 1 && b.y < h && b.vy < 1.5) {
          const R = this.R(p),
            v =
              ((p.t === S.poss ? R.offensiveRebound * 0.86 : R.defensiveRebound) / 90 + 0.35) *
              (1.25 - d) *
              (p.act === 'rebound' ? 1.35 : 1) *
              (0.55 + this.rnd());
          if (v > m) {
            m = v;
            best = p;
          }
        } else if (d < 1.7 && b.y < 3.5 && b.y > 1.9 && b.vy < 0.5 && !p.act && p.y < 0.02 && b.shotMiss && !this.drives(p)) {
          this.act(p, 'rebound');
          p.vy = mix(2.2, 3.4, this.R(p).vertical / 100);
        }
      }
      if (best) {
        const R = b.shotMiss;
        b.shotMiss = 0;
        if (R) {
          this.st(best).reb++;
          const near = S.pl.filter(q => q !== best && hyp(q.x - best.x, q.z - best.z) < 2.1).length;
          this.ev('rebound', { p: this.idx(best), off: best.t === b.last, near });
        }
        if (best.t !== S.poss) this.possession(best.t);
        else if (R) S.shot = Math.max(S.shot, 14);
        this.give(best);
        if (b.y > 1.6 && best.act !== 'rebound') {
          this.act(best, 'rebound');
          best.at = 0.3;
        }
      }
    }
  }
  // ---- movement --------------------------------------------------------------------------
  // Flat-out running speed right now.
  topSpeed(p) {
    const R = this.R(p);
    return (
      mix(4.9, 7.3, cl((R.speed - 30) / 69)) * (0.8 + 0.2 * this.rec(p).energy) * (this.owner === p ? mix(0.84, 0.95, R.speedWithBall / 100) : 1)
    );
  }
  move(dt) {
    const S = this.S,
      b = S.ball;
    for (const p of S.pl) {
      if (p.off) continue;
      const i = this.idx(p),
        R = this.R(p),
        rec = this.rec(p),
        user = S.phase === 'live' ? this.drives(p) : null,
        inp = user?.inp,
        top = this.topSpeed(p);
      let wx, wz, face;
      if (user) {
        const m = Math.min(1, hyp(inp.x, inp.z)),
          v = m * (inp.sprint ? top : top * 0.66);
        const a = Math.atan2(inp.x, inp.z);
        wx = m > 0.1 ? Math.sin(a) * v : 0;
        wz = m > 0.1 ? Math.cos(a) * v : 0;
        const guard = S.poss !== p.t && this.owner;
        face =
          guard && !inp.sprint
            ? Math.atan2(b.x - p.x, b.z - p.z)
            : m > 0.1
              ? a
              : this.owner === p
                ? Math.atan2(this.dir(p.t) * C.RX - p.x, -p.z)
                : Math.atan2(b.x - p.x, b.z - p.z);
        if (m > 0.1 && inp.sprint) rec.energy -= dt * 0.0022 * this.pace;
      } else {
        const dx = p.tx - p.x,
          dz = p.tz - p.z,
          d = hyp(dx, dz),
          v = Math.min(top * (p.sp ?? 0.7), d * 4.2);
        wx = d > 0.06 ? (dx / d) * v : 0;
        wz = d > 0.06 ? (dz / d) * v : 0;
        face = p.face ?? (v > 0.7 ? Math.atan2(dx, dz) : p.ang);
        if ((p.sp ?? 0) > 0.85 && v > 3) rec.energy -= dt * 0.0014 * this.pace;
      }
      if (S.phase === 'live') rec.energy = cl(rec.energy - dt * 0.0006 * this.pace, 0.05, 1);
      if (user && !inp.sprint) rec.energy = Math.min(1, rec.energy + dt * 0.0012 * this.pace);
      if (p.stun > 0) {
        wx *= 0.1;
        wz *= 0.1;
      }
      if (p.act === 'pumpfake' || p.act === 'hold' || p.act === 'triple') {
        wx *= 0.15;
        wz *= 0.15;
      }
      const s = p.shot;
      if (s) {
        const rx = this.dir(p.t) * C.RX,
          u = p.at / s.dur;
        face = Math.atan2(rx - p.x, -p.z);
        if (s.kind === 'jump') {
          wx = wz = 0;
          const k = cl(u);
          p.o.c = u;
          if (u > 0.5 && !s.j) {
            s.j = 1;
            p.vy = mix(2.1, 3, R.vertical / 100) * (s.d0 > 8 ? 0.85 : 1);
            if (s.fade) {
              p.vx = -Math.sin(face) * 1.6;
              p.vz = -Math.cos(face) * 1.6;
            }
          }
          p.o.air = p.y > 0.05;
          if (s.auto != null && u >= s.auto && s.q == null) this.shootRelease(p, u);
          if (s.q != null || u >= 1.12) {
            if (s.q == null) this.shootRelease(p, 1.1);
            if (u > 0.55) this.launch(p);
          }
        } else {
          const d = this.dir(p.t),
            off = s.kind === 'dunk' ? 0.5 : 0.75,
            a = Math.atan2(s.z0, (rx - s.x0) * d),
            tx = rx - d * off * Math.cos(a),
            tz = Math.sin(a) * off,
            k = cl(u);
          const e = k * k * (3 - 2 * k) * 0.55 + k * 0.45,
            g0 = s.steps || 0,
            ox = p.x,
            oz = p.z;
          if (s.d0 > off) {
            p.x = mix(s.x0, tx, e);
            p.z = mix(s.z0, tz, e);
            if (s.bend) {
              // Step one way, then the other, round whoever is there.
              const w = 0.62 * s.bend * (k < 0.3 ? Math.sin((k / 0.3) * 1.57) : Math.cos(cl((k - 0.3) / 0.45) * 3.14)) * cl((1 - k) / 0.35);
              p.x += Math.cos(face) * w;
              p.z -= Math.sin(face) * w;
            }
          }
          if (s.doom != null) {
            // The chaser closes from behind and goes up with them.
            const q = S.pl[s.doom],
              w = q.chase;
            if (w) {
              q.x = mix(w.x, tx - d * 0.35, e);
              q.z = mix(w.z, tz + (w.z > s.z0 ? 0.55 : -0.55), e);
              q.ang = Math.atan2(rx - q.x, -q.z);
              if (u > 0.5 && !w.up) {
                w.up = 1;
                this.act(q, 'block', { side: 1 });
                q.vy = 3.6;
              }
            }
          }
          p.vx = p.vz = 0;
          p.o.c = u;
          const top2 = s.kind === 'dunk' ? cl(3.32 - (this.teams[p.t].h?.[p.r] || 2) * 1.235, 0.35, 1.15) : s.kind === 'hook' ? 0.25 : 0.5;
          const lift = g0 || 0.12;
          p.y = top2 * Math.sin(cl((u - lift) / (1 - lift)) * Math.PI * (s.kind === 'dunk' ? 0.56 : 0.62));
          if (s.kind === 'layup') {
            p.o.u = g0 && u < g0 ? u / g0 - 1.0001 : cl((u - g0) / (1 - g0));
            if (u < g0) {
              p.vx = cl((p.x - ox) / dt, -8, 8);
              p.vz = cl((p.z - oz) / dt, -8, 8);
            }
          }
          p.vy = 0;
          if (s.auto != null && u >= s.auto && s.q == null) this.shootRelease(p, s.auto);
          if (u >= 1) {
            if (s.q == null) this.shootRelease(p, 0.62);
            this.launch(p);
            if (s.kind === 'dunk') {
              p.hang = 0.42;
            }
          }
          const tw = TURN[s.style] ? TURN[s.style] * p.o.side * cl((u - 0.14) / 0.7) ** 1.3 : 0;
          p.ang += wrap(face + tw - p.ang) * Math.min(1, dt * (tw ? 26 : 14));
          continue;
        }
      }
      if (p.mk && p.mv > 0) {
        const M = MOVES[p.mk],
          u = 1 - p.mv / M.T,
          sx = Math.cos(p.ma),
          sz = -Math.sin(p.ma);
        if (p.mk === 'step') {
          // A hard plant, then back off it. Never over a line.
          const v = 5.6 * Math.sin(cl((u - 0.12) / 0.88) * Math.PI);
          wx = -Math.sin(p.ma) * v;
          wz = -Math.cos(p.ma) * v;
          if (Math.abs(p.x + wx * 0.12) > C.L - 0.35) wx = 0;
          if (Math.abs(p.z + wz * 0.12) > C.W - 0.35) wz = 0;
          p.vx = wx;
          p.vz = wz;
          face = p.ma;
        } else if (p.mk === 'hesi') {
          const k = u < 0.5 ? 0.3 : 1.28;
          wx *= k;
          wz *= k;
        } else {
          // Lean one way, go the other.
          const v = p.ml * (u < 0.36 ? -1.1 : 2.3);
          wx += sx * v;
          wz += sz * v;
          if (p.mk === 'spin') face = null;
          else face = p.ma;
        }
      }
      if (p.hang > 0) {
        p.hang -= dt;
        p.vy = 0;
        p.vx = p.vz = 0;
        continue;
      }
      // Planting a foot to change direction bites harder than speeding up does.
      const cut = user && p.y < 0.03 && wx * p.vx + wz * p.vz < -4 ? 1.3 : 1,
        ac = (p.y > 0.03 ? 2 : mix(16, 28, R.acceleration / 100) * cut) * dt,
        ax = wx - p.vx,
        az = wz - p.vz,
        al = hyp(ax, az);
      if (al > ac) {
        p.vx += (ax / al) * ac;
        p.vz += (az / al) * ac;
      } else {
        p.vx = wx;
        p.vz = wz;
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      if (p.y > 0 || p.vy > 0) {
        p.vy -= C.G * dt;
        p.y += p.vy * dt;
        if (p.y <= 0) {
          p.y = 0;
          p.vy = 0;
        }
      }
      if (p.mk === 'spin' && p.mv > 0) {
        const u = 1 - p.mv / MOVES.spin.T,
          e = u * u * (3 - 2 * u);
        p.ang = wrap(p.ma - p.ml * e * Math.PI * 2);
      } else if (face != null) p.ang += wrap(face - p.ang) * Math.min(1, dt * 10);
      const inb = S.phase === 'inbound' && i === S.inb,
        lim = S.phase === 'live' && this.owner === p && user ? 0.3 : S.phase === 'timeout' ? 2.4 : inb ? 0.7 : 0.1;
      p.x = cl(p.x, this.o.half ? -0.4 : -C.L - lim, C.L + lim);
      p.z = cl(p.z, -C.W - lim, C.W + lim);
      p.face = null;
    }
    for (let i = 0; i < 10; i++)
      for (let j = i + 1; j < 10; j++) {
        const p = S.pl[i],
          q = S.pl[j];
        let dx = q.x - p.x,
          dz = q.z - p.z,
          d = hyp(dx, dz) || 0.01;
        // Bodies never share a spot, in the air included.
        const m = p.y < 0.4 && q.y < 0.4 ? 0.88 : 0.66;
        if (d < m && Math.abs(p.y - q.y) < 1.2) {
          const k = ((m - d) / d) * 0.5;
          const a = p.shot ? 0 : q.shot ? 2 : 1;
          p.x -= dx * k * a;
          p.z -= dz * k * a;
          q.x += dx * k * (2 - a);
          q.z += dz * k * (2 - a);
        }
      }
  }
  // ---- AI ----------------------------------------------------------------------------------
  ai(dt) {
    const S = this.S,
      b = S.ball,
      o = this.owner,
      T = S.poss,
      D = 1 - T;
    if (S.phase === 'dead') {
      S.pl.forEach(p => {
        const off = S.next?.f === 'inbound' ? S.next.a[0] : T;
        const [x, z] =
          p.t === off
            ? this.spotXZ(p.t, this.o.half ? 7.6 : 13 + p.s * 1.2, SPOTS.normal[p.s][1] * 0.75)
            : this.spotXZ(1 - p.t, 5 + (p.s % 3), SPOTS.normal[p.s][1] * 0.6);
        p.tx = x;
        p.tz = z;
        p.sp = S.reason === 'score' ? 0.72 : 0.4;
      });
      return;
    }
    // offense
    const play = T === 0 ? this.o.play : 'normal',
      tempo = T === 0 ? this.o.tempo : 1,
      spots = SPOTS[play] || SPOTS.normal,
      mine = S.pl.filter(p => p.t === T && !p.off),
      foe = S.pl.filter(p => p.t === D && !p.off);
    S.rot = (S.rot || 0) + dt;
    if (S.rot > (play === 'cut' ? 2.4 : 4.2)) {
      S.rot = 0;
      const a = [1, 2, 3, 4];
      for (let i = 3; i > 0; i--)
        if (this.rnd() < 0.45) {
          const j = Math.floor(this.rnd() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
      const nb = mine.filter(p => p !== o);
      nb.forEach((p, i) => {
        p.spot = a[i % 4];
      });
      if (o) o.spot = 0;
      if (this.rnd() < (play === 'cut' ? 0.75 : 0.3)) {
        const c = nb[Math.floor(this.rnd() * 4)];
        if (c) c.cut = 1.4;
      }
      if (this.rnd() < 0.4 && nb.length) {
        const big = nb.sort((x, y) => y.s - x.s)[0];
        big.scr = 1.9;
      }
    }
    for (const p of mine) {
      const u = S.phase === 'live' && this.drives(p);
      p.cut = Math.max(0, (p.cut || 0) - dt);
      p.scr = Math.max(0, (p.scr || 0) - dt);
      const inPaint = Math.abs(p.z) < C.KEY && p.x * this.dir(T) > C.FT;
      p.paint = inPaint && this.rimD(p) > 0.5 ? p.paint + dt : 0;
      if (p === o) {
        if (!u) this.think(p, dt, tempo);
        continue;
      }
      if (S.phase === 'inbound' && this.idx(p) === S.inb) continue;
      let [su, sv] = spots[p.spot % 5];
      if (o && p.spot === 0) ((su = 7.5), (sv = o.z * this.dir(T) > 0 ? -3 : 3));
      if (p.cut > 0) {
        su = 0.9;
        sv *= 0.1;
      } else if (o && o.drive > 0 && p.spot === 4) sv = -Math.sign(o.z * this.dir(T) || 1) * 3;
      let [x, z] = this.spotXZ(T, su, sv);
      if (S.phase === 'live' && o && o !== p && !(p.cut > 0) && !(p.scr > 0) && !this.o.half) {
        const g = foe.reduce((a, c) => (hyp(c.x - p.x, c.z - p.z) < hyp(a.x - p.x, a.z - p.z) ? c : a), foe[0]),
          gd = hyp(g.x - p.x, g.z - p.z),
          far = this.rimD(p) > 5.6;
        if (far && gd < 1.25 && this.rimD(g) > this.rimD(p) - 0.45 && this.rnd() < dt * 0.9) p.cut = 1.25;
        // Somebody driving pulls the defense in: slide along the arc to where the pass can get through.
        else if (far && o.drive > 0 && gd < 2.6) {
          const k = Math.sign(p.z - g.z || p.z || 1) * 1.1;
          z = cl(z + k, -C.W + 0.8, C.W - 0.8);
        }
      }
      p.sp = p.cut > 0 ? 0.95 : 0.62 * tempo;
      if (S.phase === 'inbound' && !this.o.half) {
        if (p === mine[0] || (p === mine[1] && S.inb === this.idx(mine[0]))) {
          const s = S.spot;
          x = cl(s.x, -10.5, 10.5);
          z = cl(s.z, -4, 4);
          if (Math.abs(s.x) < 5) x += this.dir(T) * -1.5;
        }
        p.sp = 0.8;
      }
      if (p.scr > 0 && o && this.rimD(o) < 11) {
        const df = foe.reduce((a, c) => (hyp(c.x - o.x, c.z - o.z) < hyp(a.x - o.x, a.z - o.z) ? c : a));
        x = df.x + (df.x - o.x) * 0.1;
        z = df.z + (o.z > 0 ? -0.75 : 0.75);
        p.sp = 0.85;
        if (hyp(p.x - x, p.z - z) < 0.5 && !p.act) this.act(p, 'screen');
      }
      if (b.mode === 'pass' && b.ps.to === this.idx(p)) {
        x = b.ps.x1;
        z = b.ps.z1;
        p.sp = 1;
      }
      if (p.paint > 2.2 && !this.ref) {
        z += Math.sign(p.z || 1) * 2;
      }
      p.tx = x;
      p.tz = z;
      const back = p.x * this.dir(T) < 0;
      if (back) p.sp = Math.max(p.sp, 0.85);
      if (o && !back && hyp(p.vx, p.vz) < 2.5) p.face = Math.atan2(b.x - p.x, b.z - p.z);
    }
    // referee role: sprinkle visible infractions into play
    if (this.ref && S.phase === 'live' && o && !S.inf && S.t - (S.infT || 0) > 5) {
      if (this.rnd() < dt * 0.2) {
        S.infT = S.t;
        const r = this.rnd(),
          df = foe.reduce((a, c) => (hyp(c.x - o.x, c.z - o.z) < hyp(a.x - o.x, a.z - o.z) ? c : a));
        if (r < 0.34) {
          this.act(o, 'hold');
          o.trav = 1.1;
          this.infract('travel', o);
        } else if (r < 0.72 && hyp(df.x - o.x, df.z - o.z) < 2.2) {
          this.act(df, 'steal', { side: 1 });
          this.act(o, 'stumble');
          this.infract('foul', df, o);
        } else {
          const c = mine[4] === o ? mine[3] : mine[4];
          const [x, z] = this.spotXZ(T, 2, 0);
          c.x = mix(c.x, x, 0.3);
          c.camp = 4;
          this.infract('3sec', c);
        }
      }
    }
    if (S.inf && S.t - S.inf.t > (this.refT || 3.2)) {
      this.ev('missedcall', { ...S.inf });
      S.inf = null;
    }
    for (const p of mine) {
      if (p.camp > 0) {
        p.camp -= dt;
        [p.tx, p.tz] = this.spotXZ(T, 2, 0.3);
        if (!p.act) this.act(p, 'call4ball');
      }
      if (p.trav > 0) {
        p.trav -= dt;
        p.act = 'hold';
        const [x, z] = this.spotXZ(T, 2, 0);
        p.vx = (x - p.x) * 0.25;
        p.vz = (z - p.z) * 0.25;
        p.tx = x;
        p.tz = z;
      }
    }
    // defense
    const def = D === 0 ? this.o.defense : this.o.oppDefense,
      pr = { tight: 0.95, normal: 1.4, gap: 2 }[D === 0 ? this.o.pressure : this.o.oppPressure] || 1.4,
      rx = this.dir(T) * C.RX;
    let bh = o || (b.mode === 'pass' ? S.pl[b.ps.to] : null);
    const taken = {};
    // Whoever off the ball is closest to the rim rotates over when a driver gets loose.
    const helper = foe.filter(p => p.s !== bh?.s).sort((a, c) => this.rimD(a, T) - this.rimD(c, T))[0];
    for (const p of foe) {
      const u = S.phase === 'live' && this.drives(p);
      if (u) continue;
      const m = mine[p.s],
        zone = ZONES[def];
      let x,
        z,
        sp = 0.8,
        on = false;
      if (!zone || (m && m.x * this.dir(T) < 1)) {
        const md = hyp(rx - m.x, m.z) || 1;
        on = m === bh;
        // Nobody picks a shooter up chest to chest thirty feet out.
        const gap = on
          ? ((D === 0 && PRESS[this.o.press?.[m.s]]) || pr) + cl((md - 8) / 3) * 0.6
          : Math.min(3.4, 0.9 + md * 0.2) * (md > 6 ? 1.15 : 0.8);
        x = m.x + ((rx - m.x) / md) * gap;
        z = m.z - (m.z / md) * gap;
        if (!on && bh) {
          // The further somebody is from the ball, the more their defender sags into the lane to help.
          const away = cl((hyp(m.x - bh.x, m.z - bh.z) - 3.5) / 8);
          x = mix(x, bh.x, 0.12);
          z = mix(z, bh.z, 0.12);
          if (this.rimD(bh, T) < 11) {
            x = mix(x, rx - this.dir(T) * 2.4, away * 0.24);
            z = mix(z, 0, away * 0.3);
          }
        }
        if (on) sp = 0.92;
      } else {
        [x, z] = this.spotXZ(T, ...zone[p.s]);
        if (bh) {
          x += (bh.x - x) * 0.24;
          z += (bh.z - z) * 0.3;
          const near = foe.slice().sort((a, c) => {
            const A = this.spotXZ(T, ...zone[a.s]),
              Bq = this.spotXZ(T, ...zone[c.s]);
            return hyp(A[0] - bh.x, A[1] - bh.z) - hyp(Bq[0] - bh.x, Bq[1] - bh.z);
          })[0];
          if (near === p) {
            const md = hyp(rx - bh.x, bh.z) || 1;
            x = bh.x + ((rx - bh.x) / md) * pr;
            z = bh.z - (bh.z / md) * pr;
            on = true;
            sp = 0.95;
          }
        }
      }
      if (bh && !on && this.rimD(bh, T) < 4.2 && this.rimD(p, T) < 4.5 && (p.s >= 3 || (helper === p && bh.drive > 0))) {
        const md = this.rimD(bh, T);
        x = bh.x + ((rx - bh.x) / md) * 0.9;
        z = bh.z - (bh.z / md) * 0.9;
        on = true;
      }
      // The ball swung to somebody open: sprint at them, then short steps with a hand up.
      if (on && bh === o && o && !zone && !o.drive && !p.act && S.phase === 'live') {
        const g = hyp(p.x - o.x, p.z - o.z);
        if (g < 2.3 && g > 1.1 && this.rimD(o) < 8.6 && hyp(p.vx, p.vz) > 3.2 && b.mode !== 'dribble') this.act(p, 'contest');
      }
      p.tx = x;
      p.tz = z;
      const far = hyp(x - p.x, z - p.z);
      p.sp = far > 3 ? 1 : sp;
      p.on = on;
      if (far < 3) p.face = Math.atan2((on ? bh.x : b.x) - p.x, (on ? bh.z : b.z) - p.z);
      if (on && o && S.phase === 'live' && !this.ref && !o.shot) {
        const d = hyp(p.x - o.x, p.z - o.z);
        if (d < 1.4 && this.rnd() < dt * (p.t === 0 ? 0.1 : [0.06, 0.1, 0.14][this.o.level]) * (pr < 1 ? 1.7 : 1)) this.steal(p);
      }
    }
    if (b.mode === 'loose' || b.mode === 'shot') {
      const sh = b.mode === 'shot';
      const px = sh ? rx - this.dir(b.sh.t) * 1.3 : b.x + b.vx * 0.35,
        pz = sh ? b.sh.tz * 1.1 : b.z + b.vz * 0.35;
      const L = S.pl.slice().sort((a, c) => hyp(a.x - px, a.z - pz) - hyp(c.x - px, c.z - pz));
      let k = [0, 0];
      for (const p of L) {
        const n = k[p.t]++;
        if (n < (sh ? (p.t === D ? 3 : 2) : 2)) {
          // The closest goes for the spot itself, the next ones cover either side of it from where they are.
          p.tx = px + (sh ? [0, 0.8, -0.7][n] : 0);
          p.tz = pz + (sh ? (p.z > pz ? 1 : -1) * [0.4, 1.1, 1.5][n] : 0);
          p.sp = 1;
          p.face = null;
        }
      }
    }
  }
  // Teammates give each other room, so nobody ends up standing inside a crowd.
  spread() {
    const L = this.S.pl;
    for (let i = 0; i < 10; i++)
      for (let j = i + 1; j < 10; j++) {
        const p = L[i],
          q = L[j];
        if (p.t !== q.t || p.off || q.off || p.scr > 0 || q.scr > 0) continue;
        const dx = q.tx - p.tx,
          dz = q.tz - p.tz,
          d = hyp(dx, dz);
        if (d > 1.7) continue;
        const k = (1.7 - d) * 0.5,
          ux = d > 0.05 ? dx / d : 0.6,
          uz = d > 0.05 ? dz / d : i % 2 ? 0.8 : -0.8;
        p.tx -= ux * k;
        p.tz -= uz * k;
        q.tx += ux * k;
        q.tz += uz * k;
      }
  }
  think(p, dt, tempo) {
    const S = this.S,
      d = this.dir(p.t),
      D = this.rimD(p),
      R = this.R(p);
    if (S.phase === 'inbound' || p.shot || p.trav > 0) {
      p.tx = p.x;
      p.tz = p.z;
      return;
    }
    p.think -= dt;
    // Out past the arc first, away from whoever is chasing.
    if (S.clear) {
      const a = Math.atan2(p.z, C.RX - p.x) * 0.8,
        w = 8.3;
      p.tx = C.RX - Math.cos(a) * w;
      p.tz = cl(Math.sin(a) * w, -6.6, 6.6);
      p.sp = 0.95;
      p.drive = 0;
      return;
    }
    const adv = p.x * d,
      urg = cl(1 - Math.min(S.shot, S.clock) / 14);
    if (adv < 4.5 && !p.drive) {
      const [x, z] = this.spotXZ(p.t, 8.8, cl(p.z * d, -3.5, 3.5) * 0.6);
      p.tx = x;
      p.tz = z;
      p.sp = (S.t - (S.fast || 0) < 4 ? 1 : 0.74) * tempo;
      if (adv < 0 && Math.min(S.shot, S.clock) > 3) return;
    }
    if (p.think > 0) return;
    p.think = (0.22 + this.rnd() * 0.2) / tempo;
    const con = this.contest(p)[0],
      three = this.isThree(p),
      kd = D < 1.9 ? 'layup' : 'jump',
      ev = this.prob(p, kd, con, 0.62) * (three ? 3 : 2) * (D > 9.5 ? 0.4 : 1),
      thr = mix(1.5, 0.5, urg) - (con < 0.12 ? 0.08 : 0) + (three ? 0.05 : 0),
      left = Math.min(S.shot, S.clock);
    if (p.stepGo) {
      p.stepGo = 0;
      if (con < 0.6) return void this.shootStart(p, false);
    }
    if (
      left < 1.1 ||
      (D < 2.1 && con < 0.85) ||
      (p.drive > 0 && D < 3.7 && D > 2.3 && con < 0.62 && hyp(p.vx, p.vz) > 3 && this.rnd() < 0.5) ||
      (ev > thr && (S.shot < 21 || con < 0.1 || D < 3) && this.rnd() < 0.75)
    ) {
      p.drive = 0;
      this.shootStart(p, false);
      return;
    }
    let best = null,
      bv = ev + 0.16 + (this.rnd() - 0.5) * 0.2;
    for (const q of S.pl)
      if (q.t === p.t && q !== p && !q.off && q.x * d > -1) {
        const c2 = this.contest(q)[0],
          three2 = this.isThree(q),
          v =
            this.prob(q, this.rimD(q) < 2 ? 'layup' : 'jump', c2, 0.62) * (three2 ? 3 : 2) -
            this.lane(p, q) * 0.9 -
            (this.rimD(q) > 9.6 ? 0.5 : 0) +
            (q.cut > 0 && this.rimD(q) < 3 ? 0.3 : 0) -
            (three2 ? 0.05 : 0) +
            (R.passVision - 80) * 0.003;
        if (v > bv) {
          bv = v;
          best = q;
        }
      }
    if (best && this.rnd() < 0.5 && adv > 1 && p.dribbled !== 0) {
      p.drive = 0;
      this.pass(p, best);
      return;
    }
    if (p.drive > 0) {
      p.drive -= 0.26;
      const df = this.open(p);
      p.sp = 1;
      const [x, z] = this.spotXZ(p.t, 0.7, 0.2);
      p.tx = x;
      p.tz = z + (df < 1.3 ? (p.dv || 1) * 1.8 : 0);
      if (df < 1.35 && this.rnd() < 0.22) {
        const r = this.rnd();
        this.skill(p, null, r < 0.3 ? 'cross' : r < 0.55 ? 'behind' : r < 0.8 && D > 2.6 ? 'spin' : 'hesi');
      }
      return;
    }
    if (this.rnd() < 0.24 + urg * 0.25 + (R.layup - 80) * 0.006 && adv > 3.5) {
      p.drive = 1.8;
      p.dv = this.rnd() < 0.5 ? -1 : 1;
      return;
    }
    // Sizing somebody up, or making room for a jumper.
    if (this.open(p) < 1.9 && !p.mv) {
      const r = this.rnd();
      if (r < 0.07) this.skill(p, null, this.rnd() < 0.5 ? 'legs' : 'cross');
      else if (r < 0.07 + (R.handling - 68) * 0.006 && D > 3.4 && D < 6.8 && con > 0.3) {
        this.skill(p, null, 'step');
        p.stepGo = 1;
        p.think = MOVES.step.T;
        return;
      }
    }
    if (adv >= 4.5) {
      const [x, z] = this.spotXZ(p.t, 8 + this.rnd() * 1.4, (this.rnd() - 0.5) * 7);
      p.tx = x;
      p.tz = z;
      p.sp = 0.5;
    }
  }
  // ---- summaries ---------------------------------------------------------------------------
  box(t) {
    return this.bench[t].map(b => ({
      ...b.st,
      i: b.i,
      p: this.teams[t].roster[b.i],
      min: (b.mins * 12) / this.o.period,
      fouls: b.fouls,
      energy: b.energy,
      on: this.S.lineup[t].includes(b.i),
    }));
  }
  potg() {
    const w = this.S.score[0] >= this.S.score[1] ? 0 : 1,
      v = s => s.pts + s.reb * 1.2 + s.ast * 1.5 + s.stl * 3 + s.blk * 3 - s.to * 1.5 - (s.fga - s.fgm) * 0.7;
    return this.box(w)
      .map(s => ({ ...s, team: w, v: v(s) }))
      .sort((a, b) => b.v - a.v)[0];
  }
}
const PRESS = { tight: 0.95, normal: 1.4, gap: 2 },
  LOGGED = { score: 1, ft: 1, steal: 1, block: 1, rebound: 1, foul: 1, fouledout: 1, violation: 1, timeout: 1, sub: 1, period: 1, final: 1 };
const LEN = {
  pass: 0.45,
  catch: 0.22,
  steal: 0.5,
  block: 0.85,
  contest: 0.7,
  rebound: 0.7,
  pumpfake: 0.5,
  stumble: 0.8,
  fall: 2.1,
  jumpball: 1.3,
  layup: 1.3,
  dunk: 1.35,
  hook: 0.85,
  screen: 1.4,
  call4ball: 0.8,
  hold: 1.2,
  triple: 60,
  freethrow: 60,
};
