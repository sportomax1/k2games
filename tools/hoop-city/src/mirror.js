// The game as a guest in a lobby sees it. The host's device plays the real game; this one
// receives it as a stream, a moment behind, and smooths out the gaps. Anything a job here does
// to the game (a timeout, a call, stopping the clock) is sent to the host instead.
import { Sim } from './sim.js';
import { MOVES } from './moves.js';

const cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
  hyp = Math.hypot;
export const SHARED = ['play', 'defense', 'pressure', 'tempo', 'autoSubs', 'press'];
const own = (o, k) => Object.hasOwn(o, k);
const BAD = new Set(['__proto__', 'constructor', 'prototype']);
export const put = (to, from) => {
  for (const k of Object.keys(from)) if (!BAD.has(k)) to[k] = from[k];
};

export class Mirror extends Sim {
  constructor(teams, opts, seed, room) {
    super(teams, opts, 1);
    this.room = room;
    this.buf = [];
    this.head = this.top = this.quiet = 0;
    this.delay = 0.1;
    this.off = [0, 0];
    this.pv = [0, 0];
    this.keep();
    this.o = new Proxy(this.o, {
      set: (o, k, v) => {
        if (SHARED.includes(k) && o[k] !== v) room.send({ k: 'o', n: k, v });
        o[k] = v;
        return true;
      },
    });
  }
  // ---- what jobs may do to the game
  get held() {
    return this._held;
  }
  set held(v) {
    v = !!v;
    if (v !== !!this._held) this.room.send({ k: 'held', v });
    this._held = v;
  }
  start() {}
  nextPeriod() {}
  skip() {
    return 0;
  }
  undo() {
    return false;
  }
  shift(t, k) {
    this.room?.send({ k: 'mood', t, v: k });
  }
  lift(r, v) {
    super.lift(r, v);
    this.room.send({ k: 'lift', r, v });
  }
  timeout(t) {
    if (!this.canTimeout(t)) return false;
    this.room.send({ k: 'timeout' });
    return true;
  }
  resume() {
    if (this.S.phase === 'timeout') this.room.send({ k: 'resume' });
  }
  sub(t, slot, r) {
    const B = this.bench[t][r];
    if (t || !B || B.out || this.S.lineup[t].includes(r)) return false;
    this.room.send({ k: 'sub', s: slot, r });
    return this.S.phase === 'live' ? 'queued' : true;
  }
  interrupt(d) {
    if (!['live', 'inbound'].includes(this.S.phase)) return this.S.phase === 'dead';
    this.room.send({ k: 'stop', v: d });
    return true;
  }
  technical() {
    if (!['dead', 'live', 'inbound'].includes(this.S.phase)) return false;
    this.room.send({ k: 'tech' });
    return true;
  }
  // Judged on what you saw, so a slow line cannot turn a good call into a late one.
  refCall(type) {
    const S = this.S,
      i = S.inf;
    if (!['live', 'dead'].includes(S.phase)) return null;
    const ok = !!i && S.t - i.t < (this.refT || 3.2) && i.type === type;
    this.room.send({ k: 'ref', v: type, ok });
    S.inf = null;
    return ok ? { ok: true, react: S.t - i.t } : { ok: false, was: i?.type };
  }
  // ---- the stream
  feed(d) {
    if (this.buf && d && typeof d === 'object' && Number.isFinite(d.T)) {
      if (d.full) {
        this.buf.length = 0;
        this.head = this.last = d.T - this.delay;
        this.ready = 1;
      }
      if (!this.ready) return;
      this.buf.push(d);
      if (d.T > this.top || d.full) this.quiet = 0;
      this.top = d.full ? d.T : Math.max(this.top, d.T);
    }
  }
  keep() {
    this.at = this.S.pl.map(p => [p.x, p.y, p.z, p.ang]);
    const b = this.S.ball;
    this.bat = [b.x, b.y, b.z];
  }
  apply(d, late) {
    const S = this.S;
    if (d.s) put(S, d.s);
    for (const [i, o] of d.p || []) if (S.pl[i]) put(S.pl[i], o);
    if (d.b) put(S.ball, d.b);
    for (const k of ['log', 'shots'])
      if (d[k]) {
        S[k].length = Math.min(S[k].length, d[k][0]);
        S[k].push(...d[k][1]);
      }
    for (const [t, i, o] of d.bn || []) if (this.bench[t]?.[i]) put(this.bench[t][i], o);
    if (d.queue) this.queue = d.queue;
    if (d.e && !late) this.events.push(...d.e);
    // What is written over it below is only for show.
    for (const [i, o] of d.p || []) {
      const p = S.pl[i],
        a = this.at[i];
      if (p) ['x', 'y', 'z', 'ang'].forEach((k, n) => own(o, k) && (a[n] = o[k]));
    }
    if (d.b) ['x', 'y', 'z'].forEach((k, n) => own(d.b, k) && (this.bat[n] = d.b[k]));
    this.last = d.T;
  }
  step(dt) {
    if (!this.ready) return this.S.phase;
    const S = this.S,
      B = this.buf;
    this.quiet += dt;
    // Stay a little behind the newest news: far enough that there is always a next frame to move toward.
    const err = this.top - this.delay - this.head;
    if (Math.abs(err) > 0.7 && this.quiet < 0.4) this.head = this.top - this.delay;
    else this.head = Math.min(this.top, this.head + dt + (this.quiet < 0.4 ? err * dt * 1.5 : 0));
    if (this.quiet > 0.4) this.head = this.top;
    while (B.length && B[0].T <= this.head + 1e-6) {
      const d = B.shift();
      this.apply(d, !d.full && this.top - d.T > 1.5);
    }
    if (S.phase === 'live')
      this.delay = B.length ? Math.max(0.07, this.delay - dt * 0.004) : this.quiet > 0.02 ? Math.min(0.35, this.delay + dt * 0.4) : this.delay;
    const n = B[0],
      u = n ? cl((this.head - this.last) / Math.max(0.001, n.T - this.last)) : 0,
      to = {};
    if (n) for (const [i, o] of n.p || []) to[i] = o;
    S.pl.forEach((p, i) => {
      const [x, y, z, a] = this.at[i],
        o = to[i];
      [p.x, p.y, p.z, p.ang] = [x, y, z, a];
      if (!o) return;
      const X = o.x ?? x,
        Z = o.z ?? z;
      if (hyp(X - x, Z - z) > 1.5) return;
      p.x += (X - x) * u;
      p.z += (Z - z) * u;
      p.y += ((o.y ?? y) - y) * u;
      p.ang += wrap((o.ang ?? a) - a) * u;
      if (p.act && !own(o, 'act')) p.at += Math.max(0, dt);
    });
    // Dribble moves run on a clock of their own here: only which one is sent.
    S.pl.forEach(p => {
      if (p.mk !== p.mk0) {
        p.mk0 = p.mk;
        p.mv = MOVES[p.mk]?.T || 0;
      } else if (p.mv > 0) p.mv -= dt;
    });
    const b = S.ball,
      q = n?.b;
    [b.x, b.y, b.z] = this.bat;
    if (q && !own(q, 'mode') && hyp((q.x ?? b.x) - b.x, (q.y ?? b.y) - b.y, (q.z ?? b.z) - b.z) < 3) {
      b.x += ((q.x ?? b.x) - b.x) * u;
      b.y += ((q.y ?? b.y) - b.y) * u;
      b.z += ((q.z ?? b.z) - b.z) * u;
    }
    if (b.mode === 'dribble' && !own(q || {}, 'f')) b.f += dt * 1.6;
    this.lead(dt);
    return S.phase;
  }
  // Your own player answers the stick at once; the host's word pulls them back into line.
  lead(dt) {
    const i = this.room.seat,
      p = this.S.pl[i],
      inp = this.room.inp;
    if (!p) return;
    const go = this.S.phase === 'live' && !p.shot && !(p.stun > 0) && !['hold', 'pumpfake', 'triple'].includes(p.act),
      m = Math.min(1, hyp(inp.x, inp.z)),
      v = go && m > 0.1 ? m * this.topSpeed(p) * (inp.sprint ? 1 : 0.66) : 0,
      a = Math.atan2(inp.x, inp.z),
      e = 1 - Math.exp(-dt * 11);
    this.pv[0] += (Math.sin(a) * v - this.pv[0]) * e;
    this.pv[1] += (Math.cos(a) * v - this.pv[1]) * e;
    const f = Math.exp(-dt * (go ? 2.5 : 8));
    [p.vx, p.vz].forEach((w, k) => (this.off[k] = cl((this.off[k] + (go ? this.pv[k] - w : 0) * dt) * f, -1.3, 1.3)));
    p.x += this.off[0];
    p.z += this.off[1];
    if (go) [p.vx, p.vz] = this.pv;
  }
}
