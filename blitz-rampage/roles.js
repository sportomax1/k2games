// Game day jobs: the rules of each one, with no rendering, so they run in Node.
// Positions are stadium coordinates: x across, z from the home end zone (-10) to the far one (110).
// They stay put when possession changes; `a.at` and `a.sc` convert from and to the simulation's frame.
import { OFF, DEF } from './data.js';
const { PI, sin, cos, abs, hypot, min, max } = Math, clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
export const W = 26.667;
export function path(t, off) { // rounded rectangle around the field, t in 0..1; returns x, z and the outward angle
  const a = 33.5 + off, b = 66 + off, r = 17 + off, sx = a - r, sz = b - r, L = [2 * sz, r * PI / 2, 2 * sx, r * PI / 2, 2 * sz, r * PI / 2, 2 * sx, r * PI / 2], tot = L.reduce((p, c) => p + c); let d = ((t % 1) + 1) % 1 * tot, i = 0; while (d > L[i]) d -= L[i++]; const k = d / L[i], q = i >> 1, C = [[sx, sz], [-sx, sz], [-sx, -sz], [sx, -sz]][q];
  let x, z, n; if (i % 2 === 0) { n = q * PI / 2; const e = [[a, -sz, a, sz], [sx, b, -sx, b], [-a, sz, -a, -sz], [-sx, -b, sx, -b]][q]; x = lerp(e[0], e[2], k); z = lerp(e[1], e[3], k); } else { n = (q + k) * PI / 2; x = C[0] + cos(n) * r; z = C[1] + sin(n) * r; } return [x, z + 50, n];
}
export const PERIM = 355; // yards around the track in front of the wall
export const seatAt = (t, row, up) => { const [x, z, n] = path(t, up ? 15.2 + row + .5 : .5 + row * 1.05 + .55); return { x, y: up ? 14.6 + (row + 1) * .74 : 1 + (row + 1) * .56, z, n }; };

// name, place, what to do, par: points for three stars, secs: length of a shift
export const ROLES = {
  coach: { name: 'Head coach', place: 'Home sideline', goal: 'Pick the play on both sides of the ball.', par: 420, secs: 150 },
  referee: { name: 'Referee', place: 'Behind the offense', goal: 'Throw the flag when someone jumps early. Signal every play.', par: 1100, secs: 130 },
  chains: { name: 'Chain crew', place: 'Sideline', goal: 'Run the down marker to the ball and plant it on the right yard.', par: 1100, secs: 130 },
  grounds: { name: 'Grounds crew', place: 'All over the turf', goal: 'Fix the divots, then get out of the way before the snap.', par: 700, secs: 130 },
  mascot: { name: 'Mascot', place: 'Around the field', goal: 'Find the quiet sections and dance them awake. Push-ups after a touchdown.', par: 1500, secs: 120 },
  band: { name: 'Drum major', place: 'Halftime show', goal: 'Hit the beat. The band spells out your state.', par: 6000, secs: 66 },
  cannon: { name: 'T-shirt cannon', place: 'Behind the end zone', goal: 'Land shirts on the fans who are waving.', par: 650, secs: 100 },
  tailgate: { name: 'Tailgate grill', place: 'Parking lot', goal: 'Grill it, flip it, serve it before it burns.', par: 1100, secs: 100 },
  vendor: { name: 'Stadium vendor', place: 'Lower bowl', goal: 'Climb to the fans who are calling and toss the right thing.', par: 1700, secs: 100 },
  photo: { name: 'Photographer', place: 'Edge of the field', goal: 'Frame the ball and shoot the exact moment. 24 shots.', par: 1100, secs: 130 },
  director: { name: 'TV director', place: 'Broadcast truck', goal: 'Put the right camera on the air.', par: 1700, secs: 120 },
};
export const stars = (k, pts) => clamp(Math.floor(pts / ROLES[k].par * 3), 0, 3);
export const LIVE = ['coach', 'referee', 'chains', 'grounds', 'mascot', 'cannon', 'vendor', 'photo', 'director'];
export const dayPlan = (rnd = Math.random) => { const l = [...LIVE], one = () => l.splice(Math.floor(rnd() * l.length), 1)[0]; return ['tailgate', one(), 'band', one()]; };
const KEYS = ['X', 'A', 'B', 'Y'];

class Job { // shared by every shift: score, streak, clock and a stand-up or fall for whoever is on their feet
  constructor(a) { this.a = a; this.t = 0; this.pts = 0; this.good = 0; this.bad = 0; this.run = 0; this.best = 0; this.me = { x: 0, z: 0, vx: 0, vz: 0, face: 0, anim: 'idle', at: 0, ad: 0 }; this.on = null; this.uses = true; this.init?.(); }
  rnd(a = 1, b) { const r = this.a.rnd(); return b === undefined ? r * a : a + r * (b - a); }
  pick(l) { return l[Math.floor(this.rnd() * l.length)]; }
  win(p, msg) { this.run++; this.best = max(this.best, this.run); this.good++; const n = Math.round(p * (1 + min(5, this.run - 1) * .1)); this.pts += n; if (msg) this.a.note(msg + '  +' + n, 1); this.a.sfx('ok'); return n; }
  miss(msg, p = 0) { this.run = 0; this.bad++; this.pts = max(0, this.pts - p); if (msg) this.a.note(msg, 0); this.a.sfx('int', .5); }
  pose(n, d = 0) { const m = this.me; m.anim = n; m.at = 0; m.ad = d; }
  body(dt) { const m = this.me; m.at += dt; if (m.ad && m.at > m.ad) { if (m.anim === 'fall') this.pose('getup', .5); else this.pose('idle'); } }
  get down() { return ['fall', 'getup'].includes(this.me.anim); }
  walk(i, dt, top) { const m = this.me, l = hypot(i.mx, i.mz), s = this.down || l < .12 ? 0 : top * (i.turbo ? 1.25 : 1), k = min(1, dt * 9); m.vx += ((l ? i.mx / max(1, l) : 0) * s - m.vx) * k; m.vz += ((l ? i.mz / max(1, l) : 0) * s - m.vz) * k; m.x += m.vx * dt; m.z += m.vz * dt; if (hypot(m.vx, m.vz) > .4) m.face = Math.atan2(m.vx, m.vz); }
  step(dt, i) { this.t += dt; this.body(dt); this.tick(dt, i); }
  event() {} buttons() { return {}; } marks() { return []; } hint() { return ''; }
}

// ---------- on the field ----------
class Coach extends Job {
  init() { this.a.sim.coach = 0; this.me.x = -W - 2.6; this.me.face = PI / 2; this.wait = 0; this.cards = null; }
  tick(dt) {
    const s = this.a.sim, g = s.g, b = this.a.at(s.ball), m = this.me; m.vz = clamp((clamp(b.z - 3, 22, 78) - m.z) * 1.2, -3, 3); m.z += m.vz * dt; if (abs(m.vz) < .4) m.vz = 0; m.face = m.vz ? Math.atan2(0, m.vz) : Math.atan2(b.x - m.x, b.z - m.z); if (!m.ad) m.anim = s.phase === 'live' ? 'shout' : 'clipboard';
    if (s.phase === 'call' && !s.call[0].ready) {
      if (!this.cards) { this.off = g.pos === 0; const n = new Set(); let k = 0; while (n.size < 3 && k++ < 60) n.add(s.aiCall(0)); for (let i = 1; n.size < 3; i++) n.add(i); this.cards = [...n].sort((a, b) => a - b).map((p, i) => ({ k: KEYS[i], play: p, name: (this.off ? OFF : DEF)[p].n, def: !this.off })); this.wait = 0; this.kick = this.off && g.down === 4 ? g.yard >= 58 ? 'fg' : 'punt' : null; this.need = g.marker - g.yard; this.from = g.yard; this.a.ui(); }
      this.wait += dt;
    } else if (this.cards) { this.cards = null; this.a.ui(); }
  }
  choose(k) { const s = this.a.sim; if (!this.cards) return; if (k === 'Y' && this.kick) { const n = this.kick; this.cards = null; this.a.ui(); s.specialTeams(0, n); return; } const c = this.cards.find(c => c.k === k); if (!c) return; this.called = c.name; this.asleep = false; this.cards = null; this.a.ui(); this.a.sfx('ok'); this.pose('shout', 1); s.choose(0, c.play, s.call[0].flip); }
  step(dt, i) { super.step(dt, i); if (this.cards) { for (const k of KEYS) if (i.press[k]) { this.choose(k); return; } if (this.wait > 14) { this.choose('A'); this.asleep = true; } } }
  event(e) {
    if (this.asleep) return; const s = this.a.sim, r = s.result; if (e.type === 'td') { if (e.side === 0) { this.win(200, 'Touchdown'); this.pose('celebrate', 3); } else this.miss('They scored'); } else if (e.type === 'good' && s.g.pos === 0 && !e.xp) this.win(120, 'Field goal is good'); else if (e.type === 'turnover') { if (e.side === 0) this.win(120, 'Takeaway'); else this.miss('Turnover'); }
    else if (e.type === 'whistle' && s.kind === 'scrimmage' && r && ['gain', 'incomplete'].includes(r.kind) && !s.g.conversion) { const n = r.kind === 'gain' ? Math.round(r.spot - s.g.yard) : 0; if (s.g.pos === 0) { if (r.kind === 'gain' && r.spot >= s.g.marker) this.win(70, `${this.called}: first down`); else if (n >= 7) this.win(40, `${this.called}: ${n} yards`); else if (n > 2) this.win(15, `${n} yards`); else this.miss(n < 0 ? `Lost ${-n}` : 'No gain'); } else if (r.sack) this.win(80, 'Sack'); else if (n < 4) this.win(40, r.kind === 'gain' ? `Held to ${n}` : 'Pass broken up'); else this.miss(`Gave up ${n}`); }
  }
  buttons() { return this.cards ? Object.fromEntries([...this.cards.map(c => [c.k, c.name]), ...(this.kick ? [['Y', this.kick === 'fg' ? 'FIELD GOAL' : 'PUNT']] : [])]) : {}; }
  hint() { const g = this.a.sim.g; return this.cards ? this.off ? `Need ${max(1, Math.round(this.need))}. Your call.` : 'Pick a defense.' : g.pos === 0 ? 'Offense is on the field' : 'Defense is on the field'; }
}
class Referee extends Job {
  init() { this.held = []; this.ask = null; this.foul = null; }
  filter(e) { // the crowd, the booth and the scoreboard wait for the signal
    if (this.free || !['say', 'td', 'nogood', 'play'].includes(e.type)) return false; if (e.type === 'say' && this.a.sim.phase !== 'live' && this.a.sim.phase !== 'dead') return false; this.held.push(e); return true;
  }
  get mute() { return !!this.ask; }
  event(e) {
    const s = this.a.sim; if (e.type === 'pre') { this.foul = null; if (this.rnd() < .42) { const off = this.rnd() < .35, l = (off ? s.off : s.def).filter(p => p.info.role === (off ? 'OL' : 'DL')), p = this.pick(l); if (p) { this.foul = { p, off, t: -this.rnd(.7, 1.5), z: p.z, done: false }; s.snapAt = max(s.snapAt, -this.foul.t + 1.7); } } else s.snapAt += .5; }
    if (e.type === 'whistle') { const r = s.result; if (s.kind !== 'scrimmage' || !r || s.g.conversion || !['td', 'incomplete', 'gain'].includes(r.kind)) { this.let(); return; } this.ask = { want: r.kind === 'td' ? 'A' : r.kind === 'incomplete' ? 'X' : r.spot >= s.g.marker ? 'Y' : 'B', t: 0 }; s.hold = true; }
  }
  let() { const q = this.held; this.held = []; this.free = true; for (const e of q) this.a.emit(e); this.free = false; }
  settle(k) { const q = this.ask, s = this.a.sim; this.ask = null; s.hold = false; s.t = 0; s.deadFor = 1.5; const N = { A: 'Touchdown', X: 'Incomplete', Y: 'First down', B: 'Down, short of the line' }; if (k === q.want) { this.win(60 + Math.round(40 * max(0, 1 - q.t / 2.2)), N[k]); } else this.miss(k ? `Wrong. ${N[q.want]}` : `Too slow. ${N[q.want]}`); this.a.signal({ A: 'sigTD', X: 'sigNo', Y: 'sigFirst', B: 'sigDown' }[q.want], 1.6); this.a.sfx('whistle'); this.let(); }
  tick(dt, i) {
    const s = this.a.sim, f = this.foul;
    if (f) { f.t += dt; if (f.t > 0 && s.phase === 'pre') { const k = clamp(f.t / .16, 0, 1) * (f.t > 1 ? clamp(1.35 - f.t, 0, .35) / .35 : 1); f.p.z = f.z - k * (f.off ? -.55 : 1.7) * (f.off ? -1 : 1); if (f.off) f.p.anim = k > .1 ? 'idle' : 'stance'; } if (f.t > 1.75 && !f.done) { f.done = true; this.miss(f.off ? 'Missed a false start' : 'Missed an offside'); } }
    if (this.ask) { this.ask.t += dt; for (const k of ['A', 'X', 'Y', 'B']) if (i.press[k]) { this.settle(k); return; } if (this.ask.t > 3.6) this.settle(null); return; }
    if (i.press.B && ['pre', 'live'].includes(s.phase)) { if (f && f.t > 0 && !f.done) { f.done = true; this.win(70 + Math.round(40 * max(0, 1 - f.t)), f.off ? 'False start' : 'Offside'); this.a.flag(); } else if (!(f && f.done)) { this.miss('No foul on that one', 30); this.a.flag(); if (f) f.done = f.t > 0; } }
  }
  buttons() { return this.ask ? { A: 'TOUCHDOWN', Y: 'FIRST DOWN', X: 'INCOMPLETE', B: 'SHORT' } : ['pre', 'live'].includes(this.a.sim.phase) ? { B: 'THROW FLAG' } : {}; }
  hint() { return this.ask ? 'Make the call' : this.a.sim.phase === 'pre' ? 'Watch the line' : ''; }
  end() { this.a.sim.hold = false; }
}
class Chains extends Job {
  init() { this.me.x = -W - 2.4; this.me.z = this.a.at({ x: 0, z: this.a.sim.g.yard }).z + 6; this.me.face = PI / 2; this.todo = null; }
  event(e) {
    const s = this.a.sim, g = s.g; if (e.type === 'snap') { if (this.todo) { this.miss('Late. They snapped it'); this.todo = null; } return; } if (e.type !== 'pre' || g.conversion) return;
    const z = this.a.at({ x: 0, z: g.yard }).z, two = g.down === 1 && g.marker < 100; this.todo = [{ z, n: 'the ball' }, ...(two ? [{ z: this.a.at({ x: 0, z: g.marker }).z, n: `${Math.round(g.marker - g.yard)} yards downfield` }] : [])]; this.left = this.limit = 5 + abs(z - this.me.z) / 9 + (two ? 2 + (g.marker - g.yard) / 9 : 0); s.snapAt = 99;
  }
  tick(dt, i) {
    const s = this.a.sim, m = this.me; this.walk({ ...i, mx: 0, mz: i.mx }, dt, 9.5); m.z = clamp(m.z, -9, 109); if (abs(m.vz) < .4) m.face = PI / 2; if (!this.todo || s.phase !== 'pre') { return; } this.left -= dt; if (this.left < 0) { s.snapAt = 0; return; }
    if (i.press.A) { const q = this.todo.shift(), d = abs(m.z - q.z); this.pose('pole', .7); this.a.sfx('thud', 1); if (d < 2.6) this.win(d < .6 ? 100 : d < 1.3 ? 65 : 30, d < .6 ? 'On the spot' : `Off by ${d.toFixed(1)} yards`); else this.miss(`Off by ${d.toFixed(1)} yards`); if (q.n === 'the ball') this.stick = m.z; if (!this.todo.length) { this.todo = null; s.snapAt = s.t + .8; } }
  }
  buttons() { return this.todo ? { A: 'PLANT IT' } : {}; }
  hint() { return this.todo ? `Line up with ${this.todo[0].n}. ${Math.ceil(max(0, this.left))}` : 'Wait for the whistle'; }
}
class Grounds extends Job {
  init() { this.me.x = -20; this.me.z = this.a.at({ x: 0, z: this.a.sim.g.yard }).z - 8; this.holes = []; this.add(4); this.fix = 0; }
  add(n) { const c = this.a.at(this.a.sim.ball); while (n-- && this.holes.length < 9) this.holes.push({ x: clamp(c.x + this.rnd(-13, 13), -W + 1, W - 1), z: clamp(c.z + this.rnd(-14, 14), 2, 98), id: this.id = (this.id || 0) + 1 }); }
  event(e) { const s = this.a.sim; if (e.type === 'whistle') this.add(3); else if (e.type === 'pre') s.snapAt = this.rnd(6, 8.5); else if (e.type === 'snap' && this.inWay()) this.a.note('Get off the field!', 0); }
  inWay() { const m = this.me, b = this.a.at(this.a.sim.ball); return abs(m.x) < W && abs(m.z - b.z) < 22; }
  tick(dt, i) {
    const s = this.a.sim, m = this.me; this.walk({ ...i, mx: this.fix ? 0 : i.mz, mz: this.fix ? 0 : i.mx }, dt, 8.2); m.x = clamp(m.x, -31, 31); m.z = clamp(m.z, -14, 114); const h = this.near();
    if (h && i.down.A && !this.down) { if (!this.fix) this.pose('ready', 9); this.fix += dt; if (this.fix > .55) { this.fix = 0; this.pose('idle'); this.holes.splice(this.holes.indexOf(h), 1); this.a.sfx('thud', 1.2); this.win(35, 'Good as new'); } } else if (this.fix) { this.fix = 0; if (!this.down) this.pose('idle'); }
    if (s.phase === 'live' && !this.down) for (const p of [...s.off, ...s.def]) { const q = this.a.at(p); if (hypot(p.vx, p.vz) > 2.5 && hypot(q.x - m.x, q.z - m.z) < 1.1) { const v = this.a.at({ x: p.x + p.vx, z: p.z + p.vz }); m.fk = 'launch'; m.roll = 1; m.fallDir = 1; this.pose('fall', 2.1); m.vx = (v.x - q.x) * .7; m.vz = (v.z - q.z) * .7; this.fix = 0; this.a.sfx('hit', 1.6); this.a.sfx('gasp', 1); this.miss('Run over!', 40); this.a.shake(.6); break; } }
  }
  near() { return this.holes.find(h => hypot(h.x - this.me.x, h.z - this.me.z) < 1.5); }
  buttons() { return this.near() && !this.down ? { A: 'HOLD TO FIX' } : {}; }
  marks() { return this.holes.map(h => ({ id: 'h' + h.id, x: h.x, y: .5, z: h.z, html: '<span class="mk">FIX</span>' })); }
  hint() { const s = this.a.sim, n = Math.ceil(s.snapAt - s.t); return s.phase === 'pre' ? n < 4 && this.inWay() ? `Snap in ${max(1, n)}. Clear out!` : `Snap in ${max(1, n)}` : s.phase === 'live' ? 'Ball is live' : 'Go, go, go'; }
}

// ---------- the show ----------
export const SECS = 10;
class Mascot extends Job {
  init() { this.p = .63; this.loud = Array.from({ length: SECS }, () => this.rnd(.15, .7)); this.v = 0; this.place(); }
  place() { const [x, z, n] = path(this.p, -6), m = this.me; Object.assign(m, { x, z }); this.n = n; }
  lead() { const l = this.loud, s = this.sec; if (l[s] < .5) return 'This section is quiet. Wake it up'; let b = 0, bd = 99; for (let i = 0; i < SECS; i++) { let d = i - s; if (d > SECS / 2) d -= SECS; if (d < -SECS / 2) d += SECS; if (l[i] < .55 && abs(d) < abs(bd)) { b = i; bd = d; } } return bd === 99 ? 'The whole place is loud' : bd < 0 ? '← Quiet section this way' : 'Quiet section this way →'; }
  get sec() { return Math.floor(((this.p % 1) + 1) % 1 * SECS); }
  event(e) { if (e.type === 'td') { this.loud = this.loud.map(v => clamp(v + (e.side === 0 ? .25 : -.2), 0, 1)); if (e.side === 0) { this.dance = null; this.push = { n: max(6, this.a.sim.g.scores[0]), i: 0, t: 7 }; this.pose('pushup'); this.a.note('Touchdown! One push-up a point', 1); } } }
  tick(dt, i) {
    const m = this.me; for (let k = 0; k < SECS; k++) this.loud[k] = max(0, this.loud[k] - dt * .014);
    if (this.push) { const q = this.push; q.t -= dt; m.vx = m.vz = 0; m.face = -this.n - PI / 2; m.push = min(1, (m.push || 0) + dt * 5); if (i.press.A && m.push > .5) { q.i++; m.push = 0; this.pts += 12; this.a.sfx('thud', .8); this.a.excite(.8); if (q.i >= q.n) { this.win(80, `${q.n} push-ups`); this.push = null; this.pose('flex', 1.4); this.a.sfx('cheer', 1); return; } } if (q.t < 0) { this.push = null; this.miss(`${q.i} of ${q.n} push-ups`); this.pose('idle'); } return; }
    if (this.dance) { const d = this.dance; d.t -= dt; m.vx = m.vz = 0; for (const k of KEYS) if (i.press[k]) { if (k === d.seq[d.i]) { d.i++; this.pose('dance' + KEYS.indexOf(k), 1.2); this.a.beat(d.i); this.a.hot(this.sec, .35 + d.i * .15); this.pts += 8; if (d.i === d.seq.length) { this.loud[this.sec] = 1; this.win(50 + d.seq.length * 8, 'The section erupts'); this.a.hot(this.sec, 1.3); this.a.sfx('cheer', 1.1); this.a.excite(.75); this.pose('celebrate', 1.3); this.dance = null; } } else { this.miss('Wrong step'); this.dance = null; this.pose('dejected', .8); } return; } if (d.t < 0) { this.dance = null; this.miss('Lost the beat'); } return; }
    const s = abs(i.mx) > .15 && !m.ad ? i.mx * 10.5 * (i.turbo ? 1.25 : 1) : 0; this.v += (s - this.v) * min(1, dt * 8); const o = [m.x, m.z]; this.p = ((this.p + this.v * dt / PERIM) % 1 + 1) % 1; this.place(); m.vx = (m.x - o[0]) / dt; m.vz = (m.z - o[1]) / dt; m.face = abs(this.v) > 1 ? Math.atan2(m.vx, m.vz) : PI / 2 - this.n;
    if (i.press.A && !m.ad) { if (this.loud[this.sec] > .8) { this.a.note('This section is already loud. Find a quiet one', 0); return; } const n = 3 + min(3, Math.floor(this.good / 3)); this.dance = { seq: Array.from({ length: n }, () => this.pick(KEYS)), i: 0, t: 2.2 + n * .75 }; this.v = 0; this.pose('idle'); }
  }
  buttons() { return this.push ? { A: 'PUSH-UP' } : this.dance ? { X: 'DIP', A: 'STOMP', B: 'SPIN', Y: 'JUMP' } : { A: 'DANCE' }; }
  hint() { return this.push ? `Push-ups ${this.push.i} of ${this.push.n}` : this.dance ? '' : this.lead(); }
}
class Cannon extends Job {
  init() { this.p = .425; this.yaw = 0; this.pitch = .5; this.pow = 0; this.fly = []; this.fans = []; this.cool = 0; this.place(); for (let i = 0; i < 3; i++) this.fan(); }
  place() { const [x, z, n] = path(this.p, -5.5); this.me.x = x; this.me.z = z; this.n = n; }
  fan() { const up = this.rnd() < .28, s = seatAt(this.p + this.rnd(-.05, .05), Math.floor(up ? this.rnd(1, 9) : this.rnd(3, 14)), up); this.fans.push({ ...s, up, t: this.rnd(11, 17), id: this.id = (this.id || 0) + 1 }); }
  aim(pow) { const a = this.n + this.yaw, v = 13 + pow * 22, h = cos(this.pitch) * v; return { x: this.me.x + cos(a) * .9, y: 1.75, z: this.me.z + sin(a) * .9, vx: cos(a) * h, vy: sin(this.pitch) * v, vz: sin(a) * h, t: 0 }; }
  preview(n = 22) { const s = this.aim(this.charge ? this.pow : .55), o = []; for (let i = 0; i < n; i++) { const t = i * .06; o.push({ x: s.x + s.vx * t, y: s.y + s.vy * t - 5.4 * t * t, z: s.z + s.vz * t }); } return o; }
  event(e) { if (e.type === 'td' && e.side === 0) { this.fan(); this.fan(); } }
  tick(dt, i) {
    const m = this.me; m.face = PI / 2 - this.n - this.yaw; this.cool -= dt; this.yaw = clamp(this.yaw + i.mx * dt * 1.05, -1.15, 1.15); this.pitch = clamp(this.pitch + i.mz * dt * .6, .12, 1.15);
    if (i.press.A && this.cool <= 0) { this.charge = true; this.up = 0; } if (this.charge) { this.up += dt; this.pow = .5 - .5 * cos(this.up * 2.6); if (!i.down.A) { this.charge = false; this.fly.push(this.aim(this.pow)); this.cool = .45; this.pose('cannon', .4); this.a.sfx('boom', .7); this.a.sfx('whoosh', 1); this.a.shake(.18); this.a.puff(this.aim(.2)); } }
    for (const f of this.fans) f.t -= dt; const out = this.fans.length; this.fans = this.fans.filter(f => f.t > 0); if (this.fans.length < out) this.run = 0; while (this.fans.length < 3) this.fan();
    for (const s of this.fly) { s.t += dt; s.vy -= 10.8 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; const h = this.fans.find(f => hypot(f.x - s.x, f.y + .7 - s.y, f.z - s.z) < 2.1); if (h) { s.dead = true; this.fans.splice(this.fans.indexOf(h), 1); this.win(h.up ? 120 : 65, h.up ? 'Upper deck!' : 'Caught it'); this.a.sfx('catch'); this.a.sfx('cheer', .7); this.a.excite(.6); } else if (s.t > .3 && (s.y < this.floor(s) || s.t > 5)) { s.dead = true; this.miss(s.y < .3 ? 'Short' : 'Nobody there'); } } this.fly = this.fly.filter(s => !s.dead);
  }
  floor(s) { const dx = max(0, abs(s.x) - 33.5), dz = max(0, abs(s.z - 50) - 66), o = max(dx, dz); return o <= 0 ? 0 : o < 16 ? 1 + o * .53 : o < 31 ? 14 + (o - 15) * .74 : 40; }
  buttons() { return { A: this.charge ? 'LET GO TO FIRE' : 'HOLD FOR POWER' }; }
  marks() { return this.fans.map(f => ({ id: 'f' + f.id, x: f.x, y: f.y + 1.5, z: f.z, html: `<span class="mk${f.up ? ' far' : ''}">${f.up ? 'UP HERE!' : 'HERE!'}</span>` })); }
  hint() { return this.charge ? `Power ${Math.round(this.pow * 100)}` : 'Aim with the stick'; }
}
export const BPM = 126;
class Band extends Job {
  init() {
    this.uses = false; this.me.x = -20; this.me.z = 50; this.me.face = PI / 2; this.me.anim = 'major'; const b = this.beat = 60 / BPM, N = []; this.form = 0; this.acc = 1; this.hits = 0; this.seen = 0; const pats = [[0, 1, 2, 3], [0, 1, 2, 2.5, 3], [0, .5, 1, 2, 3], [0, 1, 1.5, 2, 3, 3.5], [0, .5, 1, 1.5, 2, 3]];
    for (let bar = 2; bar < 32; bar++) { const lvl = bar < 8 ? 1 : bar < 18 ? 3 : 5; let last = -1; for (const q of pats[Math.floor(this.rnd() * lvl)]) { let k; do k = Math.floor(this.rnd() * 4); while (k === last && this.rnd() < .7); last = k; N.push({ t: (bar * 4 + q) * b + .4, k: KEYS[k], step: N.length }); } } this.notes = N; this.b = -1;
  }
  event() {}
  tick(dt, i) {
    const b = Math.floor((this.t - .4) / this.beat * 2); if (b > this.b) { this.b = b; if (b >= 0) this.a.drum(b); }
    for (const k of KEYS) if (i.press[k]) { const n = this.notes.find(n => !n.done && n.k === k && abs(n.t - this.t) < .19); if (n) { const d = abs(n.t - this.t); n.done = 1; this.hit(d < .075 ? 50 : 30, d < .075 ? 'Perfect' : 'Good', n); } else if (this.notes.some(n => !n.done && abs(n.t - this.t) < .5)) { this.acc *= .9; this.run = 0; this.word = 'Miss'; } }
    for (const n of this.notes) if (!n.done && this.t - n.t > .19) { n.done = 2; this.seen++; this.acc = this.acc * .88; this.run = 0; this.bad++; this.word = 'Miss'; }
    const f = clamp(Math.floor((this.t - .4) / this.beat / 16), 0, 7); if (f !== this.form) { this.form = f; this.a.sfx('cheer', .4 + this.acc * .6); this.a.excite(.4 + this.acc * .5); }
  }
  hit(p, w, n) { this.seen++; this.hits++; this.good++; this.run++; this.best = max(this.best, this.run); this.pts += Math.round(p * (1 + min(10, this.run) * .05)); this.acc += (1 - this.acc) * .16; this.word = w; this.a.brass(n.step); }
  buttons() { return { X: 'X', A: 'A', B: 'B', Y: 'Y' }; }
  hint() { return this.word || 'Get ready'; }
}

// ---------- stands and lot ----------
export const FOOD = { X: ['Hot dog', '#e0672f'], A: ['Popcorn', '#ffd98a'], B: ['Soda', '#4aa3ff'], Y: ['Nachos', '#ffb01f'] };
class Vendor extends Job {
  init() { this.p = .63; this.row = 0; this.fans = []; this.toss = []; this.wave = 0; for (let i = 0; i < 2; i++) this.call(); this.place(); }
  place() { const s = seatAt(this.p, this.row, false); Object.assign(this.me, { x: s.x, y: s.y, z: s.z }); this.n = s.n; }
  call() { const p = clamp(this.p + this.rnd(-.055, .055), .55, .715), r = Math.floor(this.rnd(1, 14)), s = seatAt(p, r, false), all = this.rnd(14, 20); this.fans.push({ ...s, p, r, k: this.pick(KEYS), t: all, all, id: this.id = (this.id || 0) + 1 }); }
  tick(dt, i) {
    const m = this.me, o = [m.x, m.z, m.y], v = 1.25 * (i.turbo ? 1 : .8), slow = this.row > .6 && this.row < 13.4 ? .62 : 1; this.p = clamp(this.p + (abs(i.mx) > .15 ? i.mx : 0) * 8.5 * slow * v * dt / PERIM, .54, .725); this.row = clamp(this.row + (abs(i.mz) > .15 ? i.mz : 0) * 5.2 * v * dt, 0, 14); this.place(); m.vx = (m.x - o[0]) / dt; m.vz = (m.z - o[1]) / dt; if (hypot(m.vx, m.vz) > .4) m.face = Math.atan2(m.vx, m.vz); else m.face = -PI / 2 - this.n;
    this.wave -= dt; if (this.wave < 0) { this.wave = max(2.4, 5.2 - this.t * .03); if (this.fans.length < 5) this.call(); }
    for (const f of [...this.fans]) { f.t -= dt; if (f.t < 0) { this.fans.splice(this.fans.indexOf(f), 1); this.miss('They gave up waiting'); } }
    for (const k of KEYS) if (i.press[k]) { const l = this.fans.filter(f => this.far(f) < 5.4).sort((a, b) => this.far(a) - this.far(b)), f = l.find(f => f.k === k) || l[0]; if (!f) { this.a.note('Get closer', 0); continue; } this.pose('throw', .4); this.toss.push({ x: m.x, y: m.y + 1.4, z: m.z, f, k, t: 0 }); this.a.sfx('throw'); if (f.k === k) { this.fans.splice(this.fans.indexOf(f), 1); this.win(45 + Math.round(45 * f.t / f.all), FOOD[k][0]); } else this.miss(`They wanted ${FOOD[f.k][0].toLowerCase()}`, 15); }
    for (const s of this.toss) s.t += dt * 2.6; this.toss = this.toss.filter(s => s.t < 1);
  }
  far(f) { return hypot(f.x - this.me.x, f.y - this.me.y, f.z - this.me.z); }
  buttons() { return Object.fromEntries(Object.entries(FOOD).map(([k, v]) => [k, v[0].toUpperCase()])); }
  marks() { return this.fans.map(f => ({ id: 'v' + f.id, x: f.x, y: f.y + 1.35, z: f.z, html: `<span class="mk food${this.far(f) < 5.4 ? ' near' : ''}" style="--k:${FOOD[f.k][1]}"><b data-k="${f.k}"></b>${FOOD[f.k][0]}<i style="width:${Math.round(f.t / f.all * 20) * 5}%"></i></span>` })); }
  hint() { return 'Up the aisle to climb'; }
}
export const MEAT = { A: ['Burger', 3.3], X: ['Brat', 2.7], Y: ['Corn', 3.9] };
class Tailgate extends Job {
  init() { this.uses = false; this.me.x = 108.3; this.me.z = 50; this.me.face = PI / 2; this.me.anim = 'grill'; this.sel = 0; this.slots = Array(6).fill(null); this.line = []; this.wave = 0; this.mv = false; }
  tick(dt, i) {
    this.wave -= dt; if (this.wave < 0 && this.line.length < 4) { this.wave = max(3.2, 6.5 - this.t * .035); const all = this.rnd(19, 25); this.line.push({ k: this.pick(['A', 'A', 'X', 'X', 'Y']), t: all, all, id: this.id = (this.id || 0) + 1, look: Math.floor(this.rnd(6)) }); }
    const go = hypot(i.mx, i.mz) > .5; if (go && !this.mv) { let c = this.sel % 3, r = this.sel >= 3 ? 1 : 0; if (abs(i.mx) > abs(i.mz)) c = clamp(c + Math.sign(i.mx), 0, 2); else r = i.mz > 0 ? 0 : 1; const n = r * 3 + c; if (n !== this.sel) { this.sel = n; this.a.sfx('ui'); } } this.mv = go;
    this.slots.forEach((s, n) => { if (!s) return; const was = this.state(s); s.t += dt; const now = this.state(s); if (was !== now) { if (now === 'burnt') { this.miss(`Burnt the ${MEAT[s.k][0].toLowerCase()}`); this.a.smoke(n, 1); } else if (now === 'ready') this.a.sfx('ui'); } });
    for (const f of [...this.line]) { f.t -= dt; if (f.t < 0) { this.line.splice(this.line.indexOf(f), 1); this.miss('They went inside hungry'); } }
    const s = this.slots[this.sel]; if (!s) { for (const k of ['A', 'X', 'Y']) if (i.press[k]) { this.slots[this.sel] = { k, t: 0, side: 0, q: 1 }; this.pose('grill'); this.a.sizzle(); return; } return; }
    if (i.press.B) { this.slots[this.sel] = null; this.a.sfx('thud'); return; } if (!i.press.A) return; const st = this.state(s); if (st === 'burnt') { this.slots[this.sel] = null; this.a.sfx('thud'); return; } if (st === 'raw') { this.a.note('Not yet', 0); return; }
    const L = MEAT[s.k][1], q = 1 - clamp((s.t - L) / 2.4, 0, 1) * .5; if (!s.side) { s.side = 1; s.t = 0; s.q = q; s.flip = this.t; this.a.sizzle(); return; }
    const f = this.line.filter(f => f.k === s.k)[0]; if (!f) { this.a.note(`No order for ${{ A: 'a burger', X: 'a brat', Y: 'corn' }[s.k]} yet`, 0); return; } this.line.splice(this.line.indexOf(f), 1); this.slots[this.sel] = null; const g = (s.q + q) / 2; this.win(Math.round(50 * g + 40 * f.t / f.all), g > .93 ? 'Perfect' : 'Served'); this.a.sfx('catch', .5);
  }
  state(s) { const L = MEAT[s.k][1]; return s.t < L ? 'raw' : s.t < L + 2.6 ? 'ready' : 'burnt'; }
  buttons() { const s = this.slots[this.sel]; return s ? { A: this.state(s) === 'burnt' ? 'TOSS' : s.side ? 'SERVE' : 'FLIP', B: 'TOSS' } : { A: 'BURGER', X: 'BRAT', Y: 'CORN' }; }
  hint() { const s = this.slots[this.sel]; return s ? `${MEAT[s.k][0]}: ${{ raw: 'cooking', ready: s.side ? 'serve it' : 'flip it', burnt: 'burnt' }[this.state(s)]}` : 'Empty spot'; }
}

// ---------- media ----------
class Photo extends Job {
  init() { this.film = 24; this.yaw = 0; this.pitch = 0; this.z = 1; this.cool = 0; this.wait = []; this.last = []; this.shots = []; this.free = true; }
  event(e) { const w = { catch: ['The catch', 45], hit: [e.heavy ? 'Big hit' : 'The tackle', e.heavy ? 50 : 30], td: ['Touchdown', 60], late: ['Late hit', 45], turnover: ['Turnover', 55], broken: ['Broken tackle', 40], snap: ['The snap', 15], throw: ['The throw', 25], kick: ['The kick', 25] }[e.type]; if (w) this.last.push({ t: this.t, n: w[0], p: w[1] }); }
  tick(dt, i) { // yaw and pitch are offsets from the lens target; let go and the camera eases back to the ball
    this.cool -= dt; const f = [26, 17, 11][this.z] / 26; this.yaw += i.mx * dt * .55 * f; this.pitch += i.mz * dt * .4 * f; if (!i.mx && !i.mz) { const k = 1 - Math.exp(-dt * .9); this.yaw -= this.yaw * k; this.pitch -= this.pitch * k; } this.yaw = clamp(this.yaw, -.6, .6); this.pitch = clamp(this.pitch, -.2, .35);
    if (i.press.B) { this.z = (this.z + 1) % 3; this.a.sfx('ui'); } if (i.press.A && this.cool <= 0 && this.film > 0) { this.film--; this.cool = .3; this.a.sfx('shutter'); const s = { t: this.t, ...this.a.frame() }; this.wait.push(s); this.a.snap(s); }
    this.last = this.last.filter(l => this.t - l.t < 1.5); for (const s of this.wait) if (this.t - s.t > .4) { s.done = true; const m = this.last.filter(l => abs(l.t - s.t) < .42).sort((a, b) => b.p * (1 - abs(b.t - s.t)) - a.p * (1 - abs(a.t - s.t)))[0], fr = s.seen ? 1 - clamp(s.off / .55, 0, 1) : 0, size = clamp(s.size / .3, .25, 1); s.score = Math.round(40 * fr * size + (m && fr > .15 ? m.p * (1 - abs(m.t - s.t) * 1.1) : 0)); s.name = m && fr > .15 ? m.n : fr > .4 ? 'In frame' : 'Missed it'; this.shots.push(s); if (s.score >= 25) this.win(s.score, s.name); else this.miss(s.name === 'In frame' ? 'Nothing happening' : 'Ball out of frame'); } this.wait = this.wait.filter(s => !s.done);
    if (!this.film && !this.wait.length) this.over = true;
  }
  buttons() { return { A: 'SHOOT', B: ['WIDE', 'MEDIUM', 'TIGHT'][this.z] + ' LENS' }; }
  hint() { return `${this.film} shots left`; }
}
export const FEEDS = { X: 'Wide', A: 'Tight', B: 'Crowd', Y: 'Sky' };
class Director extends Job {
  init() { this.air = 'X'; this.since = 0; this.ok = 0; this.want = 'X'; }
  call() { const s = this.a.sim, r = s.result; if (['call', 'pre', 'choice'].includes(s.phase)) return 'X'; if (s.phase === 'kick') return 'X'; if (s.phase === 'kickflight') return 'Y'; if (s.phase === 'dead') return s.t < .9 ? this.want === 'X' ? 'A' : this.want : r && (['td', 'turnover'].includes(r.kind) || s.big || r.sack) ? 'B' : 'A'; return s.flight && s.flight.kind === 'pass' && s.flight.dur > .55 ? 'Y' : s.runPhase() ? 'A' : this.want === 'Y' ? 'Y' : 'X'; }
  tick(dt, i) {
    const w = this.call(); if (w !== this.want) { this.want = w; this.since = 0; this.paid = false; } this.since += dt; for (const k of KEYS) if (i.press[k] && k !== this.air) { this.air = k; this.a.cut(); this.a.sfx('ui'); if (k === this.want && !this.paid && this.since < 1.6) { this.paid = true; this.win(20 + Math.round(35 * (1 - this.since / 1.6)), this.since < .5 ? 'Great cut' : 'Good cut'); } else if (k !== this.want && this.since > .4) this.miss(`Should be ${FEEDS[this.want].toLowerCase()}`); }
    if (this.air === this.want) this.pts += dt * 6; else if (this.since > 2.2 && !this.late) { this.late = true; this.miss(`Go to ${FEEDS[this.want].toLowerCase()}!`); } if (this.air === this.want) this.late = false;
  }
  buttons() { return Object.fromEntries(Object.entries(FEEDS).map(([k, v]) => [k, v.toUpperCase()])); }
  hint() { return this.air === this.want ? 'On air' : this.since > 1 ? `Try ${FEEDS[this.want].toLowerCase()}` : ''; }
}
const JOBS = { coach: Coach, referee: Referee, chains: Chains, grounds: Grounds, mascot: Mascot, cannon: Cannon, band: Band, vendor: Vendor, tailgate: Tailgate, photo: Photo, director: Director };
export const makeJob = (k, a) => new JOBS[k](a);
