// The match: rules, players, tactics, goalkeeping and set pieces. No rendering; main.js reads its state and events.
import { Ball, F, aim, loft, rollSpeed, fly } from './ball.js';
import { ACTS, CELEBS, strideLen } from './acts.js';
import { FORMATIONS, TEAMS } from './data.js';
export { F };
const { hypot, abs, sign, min, max, sin, cos, atan2, PI, random, exp, floor } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, rnd = (a = 1, b) => (b === undefined ? random() * a : a + random() * (b - a));
const gauss = () => (random() + random() + random() + random() - 2) * 1.0, wrap = (a) => a - 2 * PI * Math.round(a / (2 * PI)), pick = (a) => a[floor(random() * a.length)];
export const LEVELS = [ // cpu: decision quality, reaction, tackling, speed; assist: human help
  { name: 'Amateur', q: .62, react: .34, tackle: .5, speed: .93, assist: 1, gk: .84 }, { name: 'Pro', q: .85, react: .2, tackle: .75, speed: .98, assist: .7, gk: .97 }, { name: 'World Class', q: 1.05, react: .1, tackle: 1, speed: 1.02, assist: .45, gk: 1.05 },
];
const KICKS = { pass: 1, shot: 1, finesse: 1, lob: 1, volley: 1, bike: 1, head: 1, divehead: 1, gkkick: 1, gkthrow: 1, throwin: 1 };
const BUSY = new Set(['slide', 'stumble', 'fall', 'dive', 'bike', 'divehead', 'throwin', 'gkkick', 'gkthrow', ...Object.values(CELEBS)]);

export class Sim {
  /** opt: { teams:[i,i], human: 0|1|-1, level, half: seconds, mode: match|pens|freekick|late, weather, knockout } */
  constructor(opt) {
    this.opt = opt; this.level = LEVELS[opt.level ?? 1]; this.T = opt.teams.map((i) => TEAMS[i]); this.human = opt.human ?? 0; this.ev = []; this.ball = new Ball(); this.time = 0; this.score = [0, 0]; this.goals = [];
    const w = opt.weather || 'clear'; this.env = { wet: w === 'rain', snow: w === 'snow', roll: w === 'rain' ? .42 : w === 'snow' ? 1.5 : .72, wx: rnd(-1, 1) * (w === 'clear' ? 1 : 2.4), wz: rnd(-1, 1) * (w === 'clear' ? 1 : 2.4) };
    this.stat = [0, 1].map(() => ({ shots: 0, sot: 0, poss: 1, pass: 0, comp: 0, corners: 0, fouls: 0, saves: 0, cards: 0, offs: 0 }));
    this.dir = [1, -1]; this.half = 1; this.clock = 0; this.added = 0; this.lost = 0; this.rate = 2700 / (opt.half || 150); this.pens = null;
    this.P = []; for (const t of [0, 1]) FORMATIONS[this.T[t].form].forEach(([role, u, v], i) => this.P.push(this.makePlayer(t, i, role, u, v, this.T[t].players[i])));
    this.off = [this.makePlayer(2, 0, 'REF', 0, 0, { name: 'Referee', pace: 80, height: 1.8, skin: 2, hair: 2, hairC: 0 }), this.makePlayer(2, 1, 'AR', 0, 0, { name: 'Assistant', pace: 80, height: 1.76, skin: 1, hair: 0, hairC: 1 }), this.makePlayer(2, 2, 'AR', 0, 0, { name: 'Assistant', pace: 80, height: 1.78, skin: 4, hair: 1, hairC: 0 })];
    this.ref = this.off[0]; this.all = [...this.P, ...this.off]; this.owner = null; this.last = null; this.lastTouch = 0; this.receiver = null; this.kickTeam = 0; this.ctrl = null; this.charge = null; this.pred = []; this.predT = 0; this.tick = 0; this.phase = 'pre'; this.pt = 0; this.setp = null; this.aim = { z: 0, y: 1.2 }; this.runs = [{}, {}];
    this.first = 0;
    this.kickoffPos(0, true);
    if (this.human >= 0) this.ctrl = this.P[this.human * 11 + 9];
    if (opt.mode === 'late') { this.half = 2; this.dir = [-1, 1]; this.clock = 5280; this.added = 4; const h = max(0, this.human); this.score[1 - h] = 1; this.goals.push({ team: 1 - h, name: this.T[1 - h].players[9].name, min: 31 }); this.kickoffPos(h, true); }
  }
  makePlayer(team, i, role, u, v, info) {
    return { id: team * 11 + i, team, i, role, u, w: v, info, gk: role === 'GK', x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, rot: 0, v: 0, ph: random(), lean: 0, act: '', at: 0, ad: 0, am: 0, dir: 0, c: [0, .11, .5], did: false, cd: 0, tt: 0, stam: 1, think: random() * .3, tx: 0, tz: 0, urg: 0, face: null, sprint: false, out: false, yc: 0, acc: 0, foot: 1, queue: null, freeze: 0, offs: false, job: '', look: 0, run: 0 };
  }
  emit(type, d = {}) { this.ev.push({ type, t: this.time, ...d }); }
  team(t) { return this.P.slice(t * 11, t * 11 + 11); }
  live(t) { return this.P.filter((p) => p.team === t && !p.out); }
  gk(t) { return this.P[t * 11]; }
  prog(t, x) { return (x * this.dir[t] + F.hl) / (2 * F.hl); }
  isUser(p) { return p === this.ctrl && this.human >= 0; }
  nearest(x, z, team, f) { let b = null, d = 1e9; for (const p of this.P) if (!p.out && (team < 0 || p.team === team) && (!f || f(p))) { const q = hypot(p.x - x, p.z - z); if (q < d) { d = q; b = p; } } return [b, d]; }
  spot(p, x, z, rot) { p.x = p.tx = x; p.z = p.tz = z; p.y = 0; p.vx = p.vz = p.vy = p.v = 0; if (rot !== undefined) p.rot = rot; p.act = ''; p.queue = null; p.cd = 0; p.freeze = 0; p.job = ''; p.recv = false; }
  faceBall(p) { p.rot = atan2(this.ball.x - p.x, this.ball.z - p.z); }

  /* ---------- actions ---------- */
  start(p, act, o = {}) { const a = ACTS[act]; p.act = act; p.at = 0; p.ad = o.dur || a[0]; p.did = false; p.am = o.mirror ?? (p.foot < 0 ? 1 : 0); p.o = o; if (o.c) p.c = o.c; }
  local(p, x, y, z) { const dx = x - p.x, dz = z - p.z, s = sin(p.rot), c = cos(p.rot); return [dx * c - dz * s, y - p.y, dx * s + dz * c]; }
  release(p, v, w = [0, 0, 0], kn = 0) {
    const b = this.ball; b.kick(...v, ...w, kn, random() * 9); this.owner = null; this.last = p; this.lastTouch = this.time; this.kicker = p; this.kickT = this.time; this.kickTeam = p.team; p.cd = .38; this.predict();
  }
  offsideMark(p) {
    const d = this.dir[p.team], opp = this.P.filter((q) => q.team !== p.team && !q.out).map((q) => q.x * d).sort((a, b) => b - a), line = max(opp[1] ?? 0, this.ball.x * d, 0);
    for (const q of this.P) q.offs = q.team === p.team && q !== p && q.x * d > line + .25;
  }
  /** Begin a kick. The ball leaves on the contact frame, using whatever state the world is in then. */
  kick(p, kind, o = {}) {
    const b = this.ball, l = this.local(p, b.x, b.y, b.z); if (!o.keepRot && o.face !== undefined) { const d = wrap(o.face - p.rot); p.rot += clamp(d, -1.5, 1.5); }
    this.start(p, kind, { ...o, mirror: o.mirror ?? (abs(l[0]) > .12 && !o.air ? (l[0] > 0 ? 1 : 0) : p.info.left ? 1 : 0), c: this.local(p, b.x, b.y, b.z) });
  }
  contact(p) {
    const b = this.ball, o = p.o || {}, k = p.act; if (b.held && b.held !== p) return;
    const far = hypot(b.x - p.x, b.z - p.z); if (b.held !== p && (far > (k === 'bike' || k === 'divehead' ? 2 : 1.55) || abs(b.y - (o.y ?? b.y)) > 1.2)) { p.freeze = .15; this.emit('miss', { p }); return; }
    if (o.type === 'shot') this.shoot(p, o); else if (o.type === 'clear') { const d = this.dir[p.team], v = [d * rnd(15, 21), rnd(8, 12), rnd(-7, 7) + (abs(p.z) > 8 ? sign(p.z) * 6 : 0)]; this.offsideMark(p); this.release(p, v, [0, 0, 0]); this.emit('kick', { p, kind: 'clear', pow: .8, act: k }); }
    else this.passTo(p, o);
  }
  shoot(p, o) {
    const b = this.ball, d = this.dir[p.team], s = p.info.shoot / 100, D = hypot(F.hl - b.x * d, b.z), k = p.act, air = k === 'volley' || k === 'bike' || k === 'head' || k === 'divehead', headed = k === 'head' || k === 'divehead';
    let sp = headed ? 11 + o.power * 9 : o.finesse ? 18.5 + o.power * 8 : 19 + o.power * 14 * (.75 + s * .3); if (o.knuckle) sp = max(sp, 27); if (k === 'bike') sp = 19 + o.power * 7; if (o.pen) sp = 18 + o.power * 10;
    let tz = o.tz, ty = o.ty; if (ty === undefined) ty = headed ? .5 + o.power * 1.2 : .25 + (o.power ** 1.6) * 2.3 + (o.power > .93 ? (o.power - .93) * 12 : 0);
    const [, near] = this.nearest(p.x, p.z, 1 - p.team), press = clamp(1.6 - near, 0, 1), bal = clamp(p.v / 9, 0, 1);
    const err = (o.sure ? .35 : 1) * ((1.12 - s) * .19 + press * .055 + bal * .03 + (air ? .05 : 0) + (k === 'bike' ? .05 : 0) + max(0, o.power - .8) * .07) * (this.isUser(p) ? 1 - this.level.assist * .35 : 1);
    tz += gauss() * err * D * 2.3; ty = max(.13, ty + gauss() * err * D * .75 + abs(gauss()) * err * D * .55);
    const side = sign(tz - b.z * .15) || 1; let w = [0, 0, 0], kn = 0; const lift = k === 'head' ? 0 : 1;
    if (o.finesse) w = [0, side * d * (o.pen ? 25 : 62), -d * 14]; else if (o.knuckle) kn = 1; else if (!headed) w = [0, side * d * rnd(4, 16), -d * rnd(5, 34) * lift * (o.power > .55 ? 1 : .3)];
    if (o.curl) w[1] = o.curl;
    const v = aim(b, d * F.hl, ty, tz, sp, w, this.env); this.offsideMark(p); for (const q of this.P) q.offs = q.offs && false;
    this.release(p, v, w, kn); this.stat[p.team].shots++; this.shot = { p, team: p.team, t: this.time, D, kind: k, on: false, late: this.clock > 5280, pow: sp, done: false, fk: o.fk, pen: o.pen, finesse: o.finesse, knuckle: o.knuckle };
    const h = fly(b, this.env, 3, (q) => q.x * d > F.hl); if (h && abs(h.z) < F.gw && h.y < F.gh) { this.shot.on = true; this.stat[p.team].sot++; }
    this.shot.miss = h ? max(abs(h.z) - F.gw, h.y - F.gh) : 9; this.gkRead(1 - p.team, (1.12 - this.gk(1 - p.team).info.gk / 100) * .5 + (D < 9 ? .05 : .1)); this.emit('kick', { p, kind: 'shot', pow: sp / 33, act: k, D, shot: this.shot });
  }
  passTo(p, o) {
    const b = this.ball, q = o.to, skill = p.info.pass / 100, kind = o.type; let tx = o.x, tz = o.z; this.offsideMark(p);
    if (q) { // lead the receiver: solve where he will be when the ball gets there
      const lead = kind === 'thru' ? 1 : .55, d = this.dir[p.team]; let T = .8;
      for (let i = 0; i < 4; i++) { let vx = q.vx * lead, vz = q.vz * lead; if (kind === 'thru') { vx = d * 6.2 + q.vx * .15; vz = q.vz * .35 + (abs(q.z) > 22 ? 0 : 0); } if (o.set) vx = vz = 0; tx = q.x + vx * T; tz = q.z + vz * T; if (kind === 'cross') { tx = o.x; tz = o.z; } tx = clamp(tx, -F.hl + 1, F.hl - (kind === 'thru' ? 5 : 1)); tz = clamp(tz, -F.hw + 1, F.hw - 1); const D = hypot(tx - b.x, tz - b.z); T = kind === 'lob' || kind === 'cross' ? .5 + D / 21 : D / 14; }
    }
    const D = max(1.5, hypot(tx - b.x, tz - b.z)), [, near] = this.nearest(p.x, p.z, 1 - p.team), e = (1.06 - skill) * .16 + clamp(1.4 - near, 0, 1) * .035, hum = this.isUser(p) ? 1 - this.level.assist * .5 : 1 / max(.6, this.level.q);
    tx += gauss() * e * D * .62 * hum; tz += gauss() * e * D * .62 * hum; const ux = (tx - b.x) / D, uz = (tz - b.z) / D; let v, w = [0, 0, 0];
    if (p.act === 'throwin' || p.act === 'gkthrow') { v = loft(b, tx, tz, p.act === 'throwin' ? .42 : .5, w, this.env); const s = hypot(...v), m = p.act === 'throwin' ? 16 : 24; if (s > m) v = v.map((c) => c * m / s); }
    else if (p.act === 'head' || p.act === 'divehead') { const s = min(13, 5 + D * .55); v = [ux * s, D > 9 ? 3 : 1, uz * s]; }
    else if (kind === 'lob' || kind === 'cross') { const el = o.el ?? (kind === 'cross' ? .42 : D > 28 ? .6 : .72), curl = kind === 'cross' ? sign(b.z) * this.dir[p.team] * -26 : 0; w = [0, curl, 0]; w[0] = -uz * 24; w[2] = ux * 24; v = loft(b, tx, tz, el, w, this.env); }
    else { const s = rollSpeed(D, kind === 'thru' ? 3.2 : 5.5 + min(3, D * .1), this.env) * (o.zip || 1); v = [ux * s, s > 14 ? .9 : .25, uz * s]; w = [uz * s / F.r * .6, gauss() * 6, -ux * s / F.r * .6]; }
    this.release(p, v, w); this.stat[p.team].pass++; this.passFrom = p; this.receiver = q || null; if (q) { q.recv = true; q.run = 0; if (q.team === this.human && !q.gk) this.setCtrl(q); }
    this.emit('kick', { p, to: q, kind, pow: clamp(hypot(...v) / 30, .15, 1), act: p.act, D });
  }

  /* ---------- the public control surface ---------- */
  setCtrl(p) { if (p && p !== this.ctrl) { this.ctrl = p; this.emit('switch', { p }); } }
  /** in: { x, z, sprint, finesse, knuckle, pass, shoot, lob, thru, skill } buttons are held states */
  handle(inp, dt) {
    if (this.human < 0) return; const h = this.human, was = this.was || {}; this.was = { ...inp }; const down = (k) => inp[k] && !was[k], up = (k) => !inp[k] && was[k]; const p = this.ctrl; if (!p) return;
    const mag = min(1, hypot(inp.x, inp.z)); this.stick = [inp.x, inp.z, mag];
    if (this.phase === 'set' && this.setp) return this.handleSet(inp, down, up, dt);
    if (this.phase !== 'play') { this.charge = null; return; }
    const ours = this.owner ? this.owner.team === h : this.kickTeam === h && !!this.receiver, theirs = this.owner && this.owner.team !== h;
    if (p.gk && this.owner === p && this.ball.held) { for (const k of ['pass', 'thru', 'lob', 'shoot']) if (up(k)) this.gkRelease(p, k === 'pass' || k === 'thru'); return; }
    if (theirs) {
      this.charge = null;
      if (down('pass')) this.switchBest(); if (down('shoot')) this.tackle(p); if (down('lob')) this.slide(p); this.pressCall = !!inp.thru; if (down('skill')) this.tackle(p);
      return;
    }
    this.pressCall = false; if (!ours && down('pass') && !this.owner && p.job !== 'ball' && this.kickTeam !== h) this.switchBest();
    if (down('skill') && this.owner === p) this.skill(p, inp);
    for (const k of ['pass', 'shoot', 'lob', 'thru']) {
      if (down(k)) this.charge = { k, t: 0 };
      if (this.charge?.k === k) { this.charge.t += dt; if (up(k) || this.charge.t > .95) { const pw = clamp(this.charge.t / .85, .06, 1); this.charge = null; this.command(p, k, pw, inp); } }
    }
  }
  command(p, k, power, inp) {
    const o = { k, power, x: inp.x, z: inp.z, finesse: inp.finesse, knuckle: inp.knuckle, t: this.time };
    if (this.owner === p && !BUSY.has(p.act)) this.execute(p, o); else if (!this.owner) p.queue = o;
  }
  execute(p, o, air) {
    const d = this.dir[p.team], mag = hypot(o.x, o.z), dir = mag > .25 ? atan2(o.x, o.z) : p.rot;
    if (o.k === 'shoot') {
      const D = hypot(F.hl - p.x * d, p.z); if (p.x * d < -8) return this.kick(p, air || 'lob', { type: 'clear', face: dir });
      const tz = mag > .25 ? clamp(o.z / max(mag, .7), -1, 1) * (F.gw - .42) : sign(-p.z || rnd(-1, 1)) * (F.gw - .7) * (abs(p.z) > 4 ? 1 : .8), face = atan2(d * F.hl - p.x, tz - p.z);
      return this.kick(p, air || (o.finesse ? 'finesse' : 'shot'), { type: 'shot', power: min(1, o.power + (D > 24 ? .12 : 0)), tz, finesse: o.finesse, knuckle: o.knuckle, face, keepRot: air === 'bike' });
    }
    if (o.k === 'lob' && p.x * d > 24 && abs(p.z) > 11) { // cross: far post on a long press, near post on a tap
      const tz = -sign(p.z) * (o.power > .5 ? rnd(2, 5) : -rnd(1, 3)), tx = d * (F.hl - rnd(7, 10)), [q] = this.nearest(tx, tz, p.team, (m) => m !== p && !m.gk); return this.kick(p, air || 'lob', { type: 'cross', to: q, x: tx, z: tz, face: atan2(tx - p.x, tz - p.z), el: o.finesse ? .3 : .42 });
    }
    const type = o.k === 'thru' ? 'thru' : o.k === 'lob' ? 'lob' : 'pass', q = this.findMate(p, dir, type, o.power), face = q ? atan2(q.x - p.x, q.z - p.z) : dir, L = 8 + o.power * (type === 'lob' ? 34 : 22);
    this.kick(p, air || (type === 'lob' ? 'lob' : 'pass'), q ? { type, to: q, face, zip: 1 + max(0, o.power - .5) * .5 } : { type, x: clamp(p.x + sin(dir) * L, -F.hl + 1, F.hl - 1), z: clamp(p.z + cos(dir) * L, -F.hw + 1, F.hw - 1), face: dir });
  }
  findMate(p, dir, type, power) {
    let b = null, s = 1e9; const want = type === 'lob' ? 12 + power * 32 : 7 + power * 24, d = this.dir[p.team];
    for (const q of this.live(p.team)) { if (q === p) continue; const lx = q.x + (type === 'thru' ? d * 5 : 0) - p.x, lz = q.z - p.z, D = hypot(lx, lz); if (D < 2.5 || D > 52) continue; const a = abs(wrap(atan2(lx, lz) - dir)); if (a > .75) continue; const open = this.lane(p, q.x, q.z, 15, p.team); const c = a * 26 + abs(D - want) * .32 + (type === 'lob' ? 0 : clamp(1 - open, 0, 3) * 2) + (q.gk ? 12 : 0) + (type === 'thru' && lx * d < 0 ? 10 : 0); if (c < s) { s = c; b = q; } }
    return b;
  }
  switchBest() { const b = this.ball; let best = null, s = 1e9; const own = -this.dir[this.human] * F.hl; for (const q of this.live(this.human)) { if (q === this.ctrl || q.gk) continue; const tx = this.owner ? this.owner.x + this.owner.vx * .6 : b.x, tz = this.owner ? this.owner.z + this.owner.vz * .6 : b.z; let c = hypot(q.x - tx, q.z - tz); if (abs(q.x - own) > abs(tx - own) + 1) c += 5; if (c < s) { s = c; best = q; } } this.setCtrl(best); }

  /* ---------- skills and duels ---------- */
  skill(p, inp, kind) {
    if (p.act && ACTS[p.act] && p.at < p.ad * .7) return; const d = p.info.dribble / 100, [q, near] = this.nearest(p.x + sin(p.rot) * 1.2, p.z + cos(p.rot) * 1.2, 1 - p.team, (m) => !m.gk && !BUSY.has(m.act)), ax = q ? q.x - p.x : 0, az = q ? q.z - p.z : 0, qd = hypot(ax, az), rel = q ? abs(wrap(atan2(ax, az) - p.rot)) : 9;
    const mag = hypot(inp.x, inp.z), turn = mag > .3 ? wrap(atan2(inp.x, inp.z) - p.rot) : 0;
    if (!kind) kind = q && qd < 2.6 && rel < .55 && abs(turn) < .5 ? 'nutmeg' : abs(turn) > 2 ? 'dragback' : abs(turn) > .8 || (inp.sprint && qd < 4) ? 'roulette' : 'stepover';
    const mirror = turn > 0 ? 1 : turn < 0 ? 0 : random() < .5 ? 1 : 0; this.start(p, kind, { mirror, turn }); this.emit('skill', { p, kind, v: q && qd < 3.4 ? q : null });
    if (kind === 'dragback') { p.rot = wrap(p.rot + PI * .98); p.vx *= .15; p.vz *= .15; this.ball.kick(sin(p.rot) * 3.4, 0, cos(p.rot) * 3.4); p.tt = .32; }
    else if (kind === 'nutmeg') {
      const win = random() < clamp(.42 + (d - q.info.defend / 100) * 1.1, .15, .85), L = hypot(ax, az) || 1, s = qd * 1.4 + 4.6; this.ball.kick(ax / L * s, .1, az / L * s); this.last = p; this.lastTouch = this.time; p.tt = .75; p.meg = .8; const sd = random() < .5 ? 1 : -1; p.megDir = [ax / L * .82 + -az / L * .57 * sd, az / L * .82 + ax / L * .57 * sd];
      if (win) { q.freeze = .7; q.meg = .8; this.start(q, 'stumble'); this.emit('nutmeg', { p, v: q }); } else { p.meg = 0; p.megDir = null; }
    } else if (q && qd < 3.6 && random() < clamp(.3 + (d - q.info.defend / 100) + (kind === 'roulette' ? .1 : 0), .1, .75)) { q.freeze = kind === 'roulette' ? .5 : .42; q.vx *= .4; q.vz *= .4; if (random() < .25) this.start(q, 'stumble'); }
  }
  tackle(p) { if (p.act && p.at < p.ad * .8) return; const b = this.ball, a = atan2(b.x - p.x, b.z - p.z); if (hypot(b.x - p.x, b.z - p.z) < 2.4) p.rot += clamp(wrap(a - p.rot), -1.2, 1.2); this.start(p, 'tackle', { c: this.local(p, b.x, b.y, b.z) }); }
  slide(p) {
    if (p.act && p.at < p.ad * .8) return; const b = this.ball, o = this.owner, tx = b.x + (o ? o.vx * .3 : b.vx * .25), tz = b.z + (o ? o.vz * .3 : b.vz * .25), D = hypot(tx - p.x, tz - p.z); if (D < 6) p.rot += clamp(wrap(atan2(tx - p.x, tz - p.z) - p.rot), -1.1, 1.1);
    const s = clamp(max(p.v + 1.4, D * 2.3), 5.5, 9.4); p.vx = sin(p.rot) * s; p.vz = cos(p.rot) * s; this.start(p, 'slide', { hit: null }); this.emit('slide', { p });
  }
  duel(p, slide) { // resolve a tackle while it is in its active window
    const b = this.ball, o = this.owner, s = sin(p.rot), c = cos(p.rot), fx = p.x + s * (slide ? .85 : .6), fz = p.z + c * (slide ? .85 : .6), bd = hypot(b.x - fx, b.z - fz), od = o && o.team !== p.team ? hypot(o.x - fx, o.z - fz) : 9;
    if (b.held) return; const reach = slide ? .85 : .72;
    if (bd < reach && b.y < .7 && (!o || o.team !== p.team)) {
      const def = p.info.defend / 100, dr = o ? o.info.dribble / 100 : 0, win = slide ? .7 + (def - dr) * .6 : .5 + (def - dr) * .8, cpu = this.isUser(p) ? 1 : this.level.tackle * .5 + .5; p.did = true;
      if (o && random() > win * cpu) { if (slide && od < .75) return this.foul(p, o, true); p.freeze = .35; return; }
      const pw = slide ? rnd(6, 11) : rnd(2.4, 5), a = p.rot + rnd(-.7, .7); b.kick(sin(a) * pw + p.vx * .3, slide ? rnd(0, 2) : 0, cos(a) * pw + p.vz * .3); this.owner = null; this.last = p; this.lastTouch = this.time; this.kickTeam = p.team; this.receiver = null; for (const q of this.P) q.offs = false; if (o) { o.cd = .55; if (slide || random() < .3) this.start(o, slide && random() < .5 ? 'fall' : 'stumble'); }
      if (!slide) p.cd = .12; else p.cd = .9; this.emit('tackle', { p, v: o, slide }); this.predict(); if (!slide && random() < .6) { b.vx *= .5; b.vz *= .5; } return;
    }
    if (slide && od < .62 && bd > reach) { p.did = true; this.foul(p, o, true); }
    else if (!slide && od < .45 && random() < .05) { p.did = true; this.foul(p, o, false); }
  }
  foul(p, v, slide) {
    this.start(v, 'fall'); this.owner = null; const d = this.dir[v.team], behind = abs(wrap(p.rot - v.rot)) < .8, box = v.x * d > F.hl - F.boxL && abs(v.z) < F.boxW; this.stat[p.team].fouls++;
    let card = null; if (this.opt.cards !== false) { const r = random() + (behind && slide ? .3 : 0) + (slide ? .12 : 0); if (r > 1.33) card = 'red'; else if (r > .8) card = 'yellow'; if (card === 'yellow' && ++p.yc > 1) card = 'red'; if (card) this.stat[p.team].cards++; }
    const x = clamp(v.x, -F.hl + .6, F.hl - .6), z = clamp(v.z, -F.hw + .5, F.hw - .5); this.emit('foul', { p, v, slide, card, box }); this.start(this.ref, 'whistle'); if (card === 'red') p.sent = true;
    this.dead(box ? 'pen' : 'fk', v.team, box ? d * (F.hl - F.spot) : x, box ? 0 : z, card ? 4.6 : 2.7, { card, off: p });
  }

  /* ---------- restarts ---------- */
  dead(type, team, x, z, wait, o = {}) {
    if (this.phase !== 'play') return; this.phase = 'dead'; this.pt = 0; this.next = { type, team, x, z, wait, ...o }; this.owner = null; this.receiver = null; this.charge = null; for (const p of this.P) { p.queue = null; p.recv = false; p.megDir = null; }
    this.emit('dead', { kind: type, team, x, z });
  }
  kickoffPos(team, snap) {
    this.first = team; this.ball.place(0, 0); this.ball.held = null; this.owner = null; const T = this.team(team).filter((p) => !p.out), a = T.filter((p) => p.role === 'ST')[0] || T[T.length - 1], b = [...T].filter((p) => p !== a && !p.gk).sort((p, q) => q.u - p.u)[0];
    for (const p of this.P) { if (p.out) continue; const d = this.dir[p.team]; if (p.gk) { this.spot(p, -d * (F.hl - 1.2), 0, d * PI / 2); continue; } let x = -d * lerp(33, p.team === team ? 5 : 10.2, p.u ** .9), z = p.w * d * 25 * (p.u > .8 ? .8 : 1); if (p === a) { x = -d * .35; z = -.35; } if (p === b) { x = -d * 2; z = 7; } this.spot(p, x, z, d * PI / 2); }
    this.setp = { type: 'ko', team, p: a, to: b }; if (snap) this.placeOfficials(); this.phase = 'set'; this.pt = 0; if (team === this.human) this.setCtrl(a); else if (this.human >= 0) this.setCtrl(this.P[this.human * 11 + 9].out ? this.live(this.human)[5] : this.P[this.human * 11 + 9]);
    this.ready = false;
  }
  placeOfficials() { const b = this.ball; this.spot(this.ref, b.x - 7 * this.dir[0], b.z + 9); this.faceBall(this.ref); [-1, 1].forEach((s, i) => { this.spot(this.off[1 + i], s * (i ? 14 : 14), i ? -F.hw - 1.4 : F.hw + 1.4); this.faceBall(this.off[1 + i]); }); }
  setup() { // teleport everybody into the set piece while the broadcast cuts
    const n = this.next, t = n.team, d = this.dir[t], b = this.ball, G = this.live(t), O = this.live(1 - t); if (n.off?.sent) { n.off.out = true; n.off.x = 0; n.off.z = 60; if (this.ctrl === n.off) this.switchBest(); }
    const gk = this.gk(1 - t), us = this.live(t), them = this.live(1 - t), out = us.filter((p) => !p.gk), opp = them.filter((p) => !p.gk); b.place(n.x, n.z); let p = null, to = null, taken = new Set();
    const shape = () => { for (const q of [...us, ...them]) { const [x, z] = this.shape(q, q.team === t); this.spot(q, x, z); } };
    const put = (q, x, z) => { this.spot(q, clamp(x, -F.hl + .2, F.hl - .2), clamp(z, -F.hw + .3, F.hw - .3)); taken.add(q); };
    shape(); const best = (k) => [...out].sort((a, c) => c.info[k] - a.info[k])[0];
    if (n.type === 'pen') { p = n.p || best('shoot'); put(p, n.x - d * 3.2, .9 * (p.info.left ? 1 : -1)); let i = 0; for (const q of [...out, ...opp]) if (q !== p) { const a = (i++ - 9) * .16; put(q, d * (F.hl - F.spot) - d * cos(a) * rnd(10.2, 11.5), sin(a) * 12 + rnd(-.3, .3)); } put(gk, d * (F.hl - .15), 0); }
    else if (n.type === 'fk') {
      const D = hypot(F.hl - n.x * d, n.z); n.direct = D < 32; p = n.direct ? best('shoot') : this.nearest(n.x, n.z, t, (q) => !q.gk)[0]; const gz = sign(n.z) * F.gw * .55 || 1, a = atan2(d * F.hl - n.x, gz - n.z), back = n.direct ? 3.2 : 1.4; put(p, n.x - sin(a + (p.info.left ? -.45 : .45)) * back, n.z - cos(a + (p.info.left ? -.45 : .45)) * back);
      if (n.direct) { const N = D < 21 ? 5 : D < 27 ? 4 : 3, wall = [...opp].sort((q, r) => r.info.height - q.info.height).slice(0, N), px = -cos(a), pz = sin(a); wall.forEach((q, i) => { put(q, n.x + sin(a) * 9.15 + px * (i - (N - 1) / 2) * -.56, n.z + cos(a) * 9.15 + pz * (i - (N - 1) / 2) * -.56); q.job = 'wall'; }); this.wall = wall; this.boxFill(out, opp, taken, d, p, n.z, 14); put(gk, d * (F.hl - .7), -gz * .45); }
    } else if (n.type === 'corner') { p = best('pass'); put(p, n.x + d * .9 - d * 1.4, n.z + sign(n.z) * 1.2); this.boxFill(out, opp, taken, d, p, n.z, 9); const [s] = this.nearest(n.x, n.z, t, (q) => !taken.has(q) && !q.gk); if (s) put(s, n.x - d * 9, n.z - sign(n.z) * 6); put(gk, d * (F.hl - 1), sign(n.z) * -.4); this.stat[t].corners++; }
    else if (n.type === 'throw') { [p] = this.nearest(n.x, n.z, t, (q) => !q.gk); put(p, n.x, sign(n.z) * (F.hw + .25)); p.z = p.tz = sign(n.z) * (F.hw + .25); const near = out.filter((q) => q !== p).sort((q, r) => hypot(q.x - n.x, q.z - n.z) - hypot(r.x - n.x, r.z - n.z)); [[d * 8, 3], [-d * 5, 7], [d * 2, 11]].forEach(([x, z], i) => near[i] && put(near[i], n.x + x, n.z - sign(n.z) * z)); b.held = p; const no = opp.sort((q, r) => hypot(q.x - n.x, q.z - n.z) - hypot(r.x - n.x, r.z - n.z)); near.slice(0, 2).forEach((q, i) => no[i] && put(no[i], q.x - d * -1.9, q.z)); }
    else if (n.type === 'gk') { p = this.gk(t); put(p, n.x - d * 2.6, n.z + .9); }
    for (const q of [...us, ...them]) this.faceBall(q); this.placeOfficials(); this.setp = { type: n.type, team: t, p, direct: n.direct, wait: rnd(1.1, 2) }; this.phase = 'set'; this.pt = 0; this.ready = true; this.aim = { z: n.type === 'pen' ? 0 : -sign(n.z || 1) * 2.4, y: 1.7 };
    for (const q of this.P) q.offs = false; if (t === this.human) this.setCtrl(p); else if (this.human >= 0) { if (n.type === 'pen') this.setCtrl(gk); else this.switchBest(); } this.last = p; this.emit('set', { kind: n.type, team: t, p, direct: n.direct });
  }
  boxFill(out, opp, taken, d, taker, side, deep) {
    const S = [[6, .5], [8.5, -3.5], [10, 3], [7, 5.5], [12.5, -1], [15, 5], [19, -6]], A = out.filter((q) => q !== taker && !taken.has(q)).sort((a, b) => b.info.heading - a.info.heading); A.slice(0, 7).forEach((q, i) => { const [x, z] = S[i]; this.spot(q, d * (F.hl - x - (deep > 10 ? 6 : 0)), z * -sign(side || 1) + rnd(-.5, .5)); taken.add(q); q.job = 'box'; });
    const D = opp.filter((q) => !taken.has(q)); D.forEach((q, i) => { const m = A[i]; if (i < 7 && m) { this.spot(q, m.x + d * 1.1, m.z + rnd(-.6, .6)); taken.add(q); } });
  }
  handleSet(inp, down, up, dt) {
    const s = this.setp, p = s.p; if (s.type === 'pen' && s.team !== this.human) { const g = this.gk(this.human); if (!g.guess && s.go && hypot(inp.x, inp.z) > .3) g.guess = { z: clamp(inp.z, -1, 1), t: this.time }; return; }
    if (s.team !== this.human || p.act || s.go || (s.type === 'ko' && !this.ready)) return; const d = this.dir[s.team], shot = s.type === 'pen' || (s.type === 'fk' && s.direct);
    if (shot) { const v = s.type === 'pen' ? 3.4 : 4.6; this.aim.z = clamp(this.aim.z + inp.z * v * dt, -F.gw - .6, F.gw + .6); this.aim.y = clamp(this.aim.y - inp.x * d * -v * .7 * dt, .2, 2.9); }
    else if (hypot(inp.x, inp.z) > .3) p.rot += clamp(wrap(atan2(inp.x, inp.z) - p.rot), -3 * dt, 3 * dt);
    for (const k of ['pass', 'shoot', 'lob', 'thru']) { if (down(k)) this.charge = { k, t: 0 }; if (this.charge?.k === k) { this.charge.t += dt; if (up(k) || this.charge.t > .98) { const pw = clamp(this.charge.t / .85, .06, 1); this.charge = null; this.take(k, pw, inp); return; } } }
  }
  take(k, power, inp = {}) { // start the run-up; the kick itself happens when the taker reaches the ball
    const s = this.setp, p = s.p, b = this.ball, d = this.dir[s.team]; if (s.go) return; const dir = hypot(inp.x || 0, inp.z || 0) > .3 ? atan2(inp.x, inp.z) : p.rot; let o;
    if (s.type === 'pen' || (s.type === 'fk' && s.direct && k === 'shoot')) { const D = hypot(d * F.hl - b.x, b.z); o = { act: inp.finesse ? 'finesse' : 'shot', type: 'shot', power, tz: this.aim.z, ty: this.aim.y + max(0, power - .9) * 5, finesse: s.type === 'pen' ? inp.finesse : !inp.knuckle, knuckle: inp.knuckle, pen: s.type === 'pen', fk: s.type === 'fk', sure: true }; if (o.fk && !o.knuckle) { o.curl = sign(this.aim.z - b.z * .2) * d * clamp(46 + (30 - D) * 1.5, 40, 66); } }
    else if (s.type === 'ko') o = { act: 'pass', type: 'pass', to: s.to };
    else if (s.type === 'corner') { const near = k === 'pass'; if (near) { const q = this.nearest(b.x, b.z, s.team, (m) => m !== p)[0]; o = { act: 'pass', type: 'pass', to: q }; } else { const tz = -sign(b.z) * lerp(-2.6, 3.6, power), tx = d * (F.hl - rnd(6.5, 9)), q = this.nearest(tx, tz, s.team, (m) => m !== p)[0]; o = { act: 'lob', type: 'cross', to: q, x: tx, z: tz, el: .4 }; } }
    else { const type = k === 'pass' ? 'pass' : k === 'thru' ? 'thru' : 'lob', q = this.findMate(p, dir, type, power) || this.nearest(p.x, p.z, s.team, (m) => m !== p)[0]; o = { act: s.type === 'throw' ? 'throwin' : s.type === 'gk' && type !== 'pass' ? 'gkkick' : type === 'lob' ? 'lob' : 'pass', type: s.type === 'throw' ? 'pass' : type, to: q, set: true }; }
    s.go = o; s.gt = 0; this.emit('runup', { p, kind: s.type });
  }
  cpuSet() {
    const s = this.setp, p = s.p, d = this.dir[s.team], sk = p.info.shoot / 100;
    if (s.type === 'pen') { this.aim = { z: pick([-1, 1]) * rnd(1.9, 3.3), y: rnd(.3, 1.9) }; if (random() < .12) this.aim.z = rnd(-.6, .6); return this.take('shoot', rnd(.35, .85), { finesse: random() < .4 }); }
    if (s.type === 'fk' && s.direct) { const D = hypot(d * F.hl - this.ball.x, this.ball.z); if (D < 30 && random() < .75) { this.aim = { z: pick([-1, 1]) * rnd(2.2, 3.4), y: rnd(1.4, 2.4) }; return this.take('shoot', clamp(D / 34, .4, .85), { knuckle: D > 25 && sk > .84 && random() < .5 }); } const q = p; this.setp.direct = false; }
    if (s.type === 'corner') return this.take(random() < .15 ? 'pass' : 'lob', rnd(.2, 1)); if (s.type === 'ko') return this.take('pass', .3);
    p.rot = atan2(d, -sign(p.z) * .6 * (s.type === 'throw' ? 2 : 1)); this.take(s.type === 'throw' ? 'pass' : random() < .55 ? 'lob' : 'pass', rnd(.3, .9));
  }
  stepSet(dt) {
    const s = this.setp, p = s.p, b = this.ball; this.pt += dt; if (!this.ready && s.type === 'ko') return;
    const mine = s.team === this.human; if (!s.go && ((!mine && this.pt > (s.wait ?? 1.4)) || (mine && this.pt > (s.type === 'ko' ? 9 : 14)))) this.cpuSet(); if (!s.go) return; s.gt += dt; const o = s.go;
    if (o.act === 'throwin') { if (!p.act) { this.start(p, 'throwin', { ...o, mirror: 0 }); if (o.to) p.rot = atan2(o.to.x - p.x, o.to.z - p.z); } return; }
    const D = hypot(b.x - p.x, b.z - p.z), aimTo = o.to ? [o.x ?? o.to.x, o.z ?? o.to.z] : o.type === 'shot' ? [this.dir[s.team] * F.hl, o.tz] : [o.x ?? b.x, o.z ?? b.z];
    if (p.act) return; const face = atan2(aimTo[0] - b.x, aimTo[1] - b.z); const slow = s.type === 'pen' ? min(4.6, 1.6 + s.gt * 3) : min(5.6, 1.5 + s.gt * 5);
    if (D > .78 && s.gt < 3) { p.tx = b.x; p.tz = b.z; p.script = slow; p.face = atan2(b.x - p.x, b.z - p.z); return; }
    p.script = 0; p.rot = face; if (s.type === 'pen') this.penGuess(); this.kick(p, o.act, { ...o, face, keepRot: true }); this.phase = 'play'; this.setp = null; this.live0 = this.time; if (s.type === 'ko') this.emit('kickoff', { team: s.team }); if (o.type === 'shot' && o.fk && this.wall) for (const q of this.wall) if (random() < .85) { q.hop = .26; }
  }
  penGuess() { const s = this.setp, g = this.gk(1 - s.team), q = this.level.gk; let z; if (g.team === this.human) z = g.guess ? g.guess.z : 0; else { const read = random() < .3 * q * (s.go.power < .4 ? 1.3 : 1); z = read ? sign(s.go.tz) : pick([-1, 1, 1, -1, 0]); } g.guess = null; g.penDive = { z, t: this.time + .2 }; }

  /* ---------- the clock, goals and match flow ---------- */
  get minute() { return min(this.half === 1 ? 45 : 90, floor(this.clock / 60) + 1); }
  goal(side) { // ball fully over the line at x = side * hl
    const t = this.dir[0] === side ? 0 : 1, sc = this.last, s = this.shot, own = sc && sc.team !== t && !(s && s.team === t && s.on && this.time - s.t < 4); if (!this.pens) this.score[t]++; const p = own ? (this.kicker?.team === t ? this.kicker : this.team(t)[9]) : sc?.team === t ? sc : s?.team === t ? s.p : this.team(t)[9];
    const g = { team: t, name: own ? sc.info.name : p.info.name, own, min: this.minute, plus: this.clock > this.half * 2700 ? floor((this.clock - this.half * 2700) / 60) + 1 : 0, p, kind: s && s.team === t && this.time - s.t < 4 ? s.kind : 'tap', D: s?.D || 5, shot: s && this.time - s.t < 4 ? s : null }; if (!this.pens) this.goals.push(g); if (own && this.shot?.team === t) this.shot.done = true;
    g.late = this.clock > 5220; g.lead = this.score[t] - this.score[1 - t]; g.hat = this.goals.filter((q) => q.name === g.name && q.team === t).length; this.scorer = p; this.phase = 'goal'; this.pt = 0; this.owner = null; this.receiver = null; this.charge = null; this.lost += 40; this.emit('goal', g); this.start(this.ref, 'whistle');
    const cz = clamp(p.z + sign(p.z || rnd(-1, 1)) * 10, -F.hw + 4, F.hw - 4); this.celeb = { p, t, x: this.dir[t] * (F.hl - 7), z: abs(cz) < 14 ? sign(cz || 1) * 22 : cz, own }; for (const q of this.P) q.queue = null;
  }
  stepGoal(dt) {
    this.pt += dt; const c = this.celeb, p = c.p, kind = CELEBS[p.info.celeb] || 'arms', d = hypot(p.x - c.x, p.z - c.z);
    for (const q of this.P) { if (q.out) continue; q.job = 'party'; if (q === p) { q.tx = c.x; q.tz = c.z; q.urg = 1; if (!c.go && (d < 3 || this.pt > 3) && !BUSY.has(q.act)) { c.go = true; this.start(q, kind); this.emit('celebrate', { p, kind }); if (kind === 'slideC') { q.vx = sin(q.rot) * 7; q.vz = cos(q.rot) * 7; } } else if (!c.go && this.pt > .7 && !q.act) this.start(q, 'airplane', { dur: 1.2 }); }
      else if (q.team === c.t && !q.gk) { const a = c.a0 === undefined ? q.i * 2.1 : c.a0 + .4 + PI + (q.i - 5.5) * .29, R = c.go ? 1.7 + (q.i % 3) * .5 : 3 + q.i % 4; q.tx = p.x + sin(a) * R; q.tz = p.z + cos(a) * R; q.urg = 1; if (c.go && this.pt > 4 && hypot(q.x - p.x, q.z - p.z) < 3.4 && !q.act) this.start(q, pick(['cheer', 'arms', 'cheer'])); }
      else if (q.team === c.t) { q.tx = q.x; q.tz = q.z; if (!q.act && this.pt > .5) this.start(q, 'cheer'); } else { q.tx = q.x + q.vx * .2; q.tz = q.z + q.vz * .2; q.urg = .1; if (!q.act && this.pt > .8 && random() < .02) this.start(q, 'sad'); } }
  }
  afterGoal() { if (this.pens) return this.nextPen(); if (this.opt.mode === 'freekick') return this.nextFK(); this.kickoffPos(1 - this.celeb.t, true); this.ready = true; }
  whistleEnd() {
    const h = this.half; this.owner = null; this.charge = null; this.start(this.ref, 'fulltime'); if (h === 1) { this.phase = 'half'; this.emit('half'); } else { const draw = this.score[0] === this.score[1]; this.phase = draw && this.opt.knockout !== false ? 'topens' : 'end'; this.emit(this.phase === 'end' ? 'full' : 'topens', { win: draw ? -1 : this.score[0] > this.score[1] ? 0 : 1 }); this.reactEnd(draw ? -1 : this.score[0] > this.score[1] ? 0 : 1); } this.pt = 0;
  }
  reactEnd(win) { for (const p of this.P) if (!p.out) { p.tx = p.x; p.tz = p.z; p.urg = 0; if (win >= 0) this.start(p, p.team === win ? pick(['arms', 'cheer', 'sky', 'dance']) : 'sad'); } }
  secondHalf() { this.half = 2; this.clock = 2700; this.lost = 0; this.added = 0; this.dir = [-1, 1]; for (const p of this.P) p.stam = min(1, p.stam + .35); this.kickoffPos(1 - (this.koFirst ?? 0), true); this.ready = true; }
  startPens() { this.pens = { n: 0, k: [[], []], first: random() < .5 ? 0 : 1 }; this.shot = null; this.nextPen(true); }
  nextPen(first) {
    const S = this.pens; if (!first) { const t = this.penTeam, a = S.k[0], b = S.k[1], g = [0, 1].map((i) => S.k[i].filter(Boolean).length), left = [0, 1].map((i) => max(0, 5 - S.k[i].length)); void t; const sudden = a.length >= 5 && b.length >= 5; const over = sudden ? a.length === b.length && g[0] !== g[1] : g[0] > g[1] + left[1] || g[1] > g[0] + left[0]; if (over) { const w = g[0] > g[1] ? 0 : 1; this.phase = 'end'; this.pt = 0; this.emit('full', { win: w, pens: g }); this.reactEnd(w); return; } }
    const t = (S.k[0].length + S.k[1].length) % 2 ? 1 - S.first : S.first; this.penTeam = t; this.dir[t] = 1; this.dir[1 - t] = -1; const order = [9, 10, 8, 7, 6, 5, 4, 3, 2, 1, 0], p = this.P[t * 11 + order[S.k[t].length % 11]]; this.phase = 'play'; this.dead('pen', t, F.hl - F.spot, 0, .01, { p: p.out ? null : p }); this.setup();
    // everybody else waits on the halfway line
    let i = 0; for (const q of this.P) if (!q.gk && q !== this.setp.p && !q.out) { this.spot(q, q.team ? 1.4 : -1.4, (i++ % 10 - 5) * .75 + (q.team ? 6 : -6), PI / 2); q.job = 'line'; } const g = this.gk(t); this.spot(g, F.hl - 8, -24, 0); g.job = 'line';
  }
  penDone(ok) { if (this.pens.k[this.penTeam].length > floor(this.pens.n / 2)) return; this.pens.k[this.penTeam].push(ok); this.pens.n++; this.emit('penres', { ok, team: this.penTeam, p: this.kicker, k: this.pens.k }); if (!ok) { this.phase = 'penwait'; this.pt = 0; } }
  nextFK() { const s = this.fk ||= { n: 0, pts: 0 }; s.n++; const t = this.human, d = this.dir[t]; this.phase = 'play'; const D = rnd(18, 30), a = rnd(-.85, .85); this.dead('fk', t, d * (F.hl - cos(a) * D), sin(a) * D, .01, {}); this.setup(); }

  out(b) {
    const s = sign(b.x); if (this.pens) { if (this.phase === 'play') this.penDone(false); return; } const lt = this.last?.team ?? 0;
    if (abs(b.x) > F.hl + F.r && !b.net) { const def = this.dir[0] === s ? 1 : 0; const sh = this.shot; if (sh && !sh.done && this.time - sh.t < 3.5) { sh.done = true; this.emit('wide', { p: sh.p, miss: sh.miss, on: sh.on }); } if (this.opt.mode === 'freekick') { this.phase = 'penwait'; this.pt = 0; return; } if (lt === def) { this.emit('cornerwon', { team: 1 - def }); this.dead('corner', 1 - def, s * (F.hl - .35), sign(b.z) * (F.hw - .35), 2.3); } else this.dead('gk', def, s * (F.hl - 5.5), sign(b.z) * 5, 2.3); }
    else if (abs(b.z) > F.hw + F.r) { if (this.opt.mode === 'freekick') { this.phase = 'penwait'; this.pt = 0; return; } const t = 1 - lt; const ar = this.off[b.z > 0 ? 1 : 2]; this.start(ar, 'flag', { dir: this.dir[t] }); this.dead('throw', t, clamp(b.x, -F.hl + 1, F.hl - 1), sign(b.z) * F.hw, 1.5); }
  }

  /* ---------- the main step ---------- */
  step(dt, inp) {
    this.time += dt; this.tick++; const b = this.ball; this.handle(inp || { x: 0, z: 0 }, dt); const ph = this.phase;
    if (ph === 'play') { this.play(dt); } else if (ph === 'set') { this.stepSet(dt); } else if (ph === 'dead') { this.pt += dt; if (this.next.card && this.pt > 1.4 && this.ref.act !== 'card' && !this.next.shown) { this.next.shown = true; this.start(this.ref, 'card', { red: this.next.card === 'red' }); this.emit('card', { p: this.next.off, card: this.next.card }); } else if (this.pt > .9 && !this.next.sig && !this.next.card) { this.next.sig = true; const d = this.dir[this.next.team]; this.ref.rot = this.next.type === 'pen' ? atan2(this.next.x - this.ref.x, this.next.z - this.ref.z) : d * PI / 2; if (['fk', 'pen', 'corner', 'gk'].includes(this.next.type)) this.start(this.ref, this.next.type === 'pen' ? 'spot' : 'point'); } this.lost += dt * 3; if (this.pt > this.next.wait) this.setup(); }
    else if (ph === 'goal') this.stepGoal(dt); else this.pt += dt;
    for (const p of this.all) if (!p.out) this.move(p, dt); this.separate();
    if (!b.held) { const N = 2; for (let i = 0; i < N; i++) { b.step(dt / N, this.env, (k, v) => this.emit(k, { v, x: b.x, y: b.y, z: b.z })); if (this.phase === 'play') { this.bodies(); this.lines(); } } if (abs(b.x) > 62) { b.x = sign(b.x) * 62; b.vx *= -.4; } if (abs(b.z) > 41) { b.z = sign(b.z) * 41; b.vz *= -.4; } }
    else { const p = b.held, s = sin(p.rot), c = cos(p.rot), h = p.act === 'throwin' || this.phase === 'set' ? 1.95 : 1.15; b.x = p.x + s * .3; b.z = p.z + c * .3; b.y = h; b.vx = p.vx; b.vz = p.vz; b.vy = 0; }
  }
  play(dt) {
    const b = this.ball; if (!this.pens && this.opt.mode !== 'freekick') { this.clock += dt * this.rate; const end = this.half * 2700; if (!this.added && this.clock > end - 60) { this.added = clamp(Math.round(this.lost / 70), 1, 5); this.emit('added', { n: this.added }); }
      if (this.clock > end + this.added * 60) { const t = this.owner?.team ?? this.kickTeam, hot = this.prog(t, b.x) > .7 && this.clock < end + this.added * 60 + 14 * this.rate; if (!hot && !(this.shot && this.time - this.shot.t < 2)) return this.whistleEnd(); } }
    if (this.owner) this.stat[this.owner.team].poss += dt;
    if (this.tick % 4 === 0) this.predict(); this.brain(dt); this.keepers(dt); this.touches(dt);
    if (this.pens || this.opt.mode === 'freekick') { const age = this.time - (this.live0 || 0); if (age > .5 && this.phase === 'play' && (age > 4.5 || b.held || (b.speed < .7 && age > 1.2) || (this.shot && b.x * this.dir[this.shot.team] < F.hl - 9 && age > 1.6))) { if (this.pens) this.penDone(false); else { this.phase = 'penwait'; this.pt = 0; } } }
  }
  predict() { const P = this.pred, t = (this.scratch ||= new Ball()); P.length = 0; t.copy(this.ball); for (let i = 0; i < 60; i++) { P.push([t.x, t.y, t.z]); t.step(1 / 40, this.env); t.step(1 / 40, this.env); } }
  at(t) { return this.pred[clamp(Math.round(t * 20), 0, this.pred.length - 1)] || [this.ball.x, this.ball.y, this.ball.z]; }
  reach(p, maxY = 1.1) { const sp = 5.2 + p.info.pace * .028; for (let i = 0; i < this.pred.length; i += 1) { const [x, y, z] = this.pred[i]; if (y > maxY) continue; const lead = .18, d = hypot(x - p.x - p.vx * lead, z - p.z - p.vz * lead) - .5; if (d / sp < i / 20 + .02) return [i / 20, x, z]; } const e = this.pred[59] || [this.ball.x, 0, this.ball.z]; return [3 + hypot(e[0] - p.x, e[2] - p.z) / sp, e[0], e[2]]; }

  /* ---------- touches: control, first-time finishes, blocks ---------- */
  touches(dt) {
    const b = this.ball; for (const p of this.P) { if (p.cd > 0) p.cd -= dt; if (p.meg > 0) p.meg -= dt; else p.megDir = null; }
    const o = this.owner;
    if (o && !b.held) { if (BUSY.has(o.act) || hypot(b.x - o.x, b.z - o.z) > (o.meg > 0 ? 6 : 2.7)) { this.owner = null; } else if (!KICKS[o.act]) this.dribble(o, dt); }
    if (b.held) return; let best = null, bd = 9;
    for (const p of this.P) {
      if (p.out || p.cd > 0 || BUSY.has(p.act) || p.freeze > 0 || KICKS[p.act] || p === this.owner) continue; const d = hypot(b.x - p.x, b.z - p.z);
      if (p.queue && !this.owner && this.time - p.queue.t < 1.6 && this.firstTime(p)) return;
      if (p.gk && this.inBox(p) && d < 1.35 && b.y < 2.4 && this.last?.team !== p.team && b.speed < 13 && !(this.owner && hypot(b.x - this.owner.x, b.z - this.owner.z) < d - .3)) { this.grab(p); return; }
      if (b.y > 1.45 || d > .85) continue; if (this.owner) { if (this.owner.team === p.team || this.owner.meg > 0) continue; const od = hypot(b.x - this.owner.x, b.z - this.owner.z); if (d > .62 || od < d + .12) continue; }
      if (d < bd) { bd = d; best = p; }
    }
    if (best) this.control(best);
  }
  inBox(p) { return p.x * -this.dir[p.team] > F.hl - F.boxL && abs(p.z) < F.boxW; }
  offsideCheck(p) { if (!p.offs || this.pens) return false; if (this.opt.offside === false) return false; this.stat[p.team].offs++; this.emit('offside', { p }); this.start(this.ref, 'whistle'); const ar = this.off[p.x > 0 ? 2 : 1]; this.start(ar, 'flag', {}); this.dead('fk', 1 - p.team, clamp(p.x, -F.hl + 6, F.hl - 6), p.z, 2.6); return true; }
  control(p) {
    const b = this.ball, rel = hypot(b.vx - p.vx, b.vy, b.vz - p.vz), sk = p.info.dribble / 100, steal = this.owner; if (this.offsideCheck(p)) return;
    for (const q of this.P) q.offs = false;
    if (this.passFrom && this.passFrom.team === p.team && this.passFrom !== p && this.last === this.passFrom) this.stat[p.team].comp++; else if (this.passFrom && this.passFrom.team !== p.team && this.last === this.passFrom) this.emit('intercept', { p, v: this.passFrom });
    this.passFrom = null; const err = max(0, rel - 7) * .11 * (1.35 - sk); if (steal) steal.cd = .5;
    if (rel > 17 && this.receiver !== p) { const n = atan2(b.x - p.x, b.z - p.z); b.kick(sin(n) * rel * .25 + b.vx * .1, rnd(1, 4), cos(n) * rel * .25 + b.vz * .1); this.last = p; this.lastTouch = this.time; p.cd = .4; this.kickTeam = p.team; this.start(p, 'block'); this.emit('block', { p }); return; }
    const high = b.y > .75; this.start(p, high ? 'chest' : 'trap', { c: this.local(p, b.x, b.y, b.z) }); b.kick(p.vx * .9 + sin(p.rot) * .8 + gauss() * err * 2, high ? -.4 : 0, p.vz * .9 + cos(p.rot) * .8 + gauss() * err * 2);
    this.owner = p; this.last = p; this.lastTouch = this.time; this.kickTeam = p.team; const was = this.receiver; this.receiver = null; p.recv = false; if (was) was.recv = false; p.tt = high ? .3 : .16; p.think = this.isUser(p) ? 0 : rnd(.1, .3) + this.level.react * .4; p.hold = 0; if (p.team === this.human) this.setCtrl(p); this.emit('control', { p, from: steal, rel });
    if (p.queue && !high) { const q = p.queue; p.queue = null; if (this.time - q.t < 1.2) this.execute(p, q); }
  }
  /** Buffered first-time strike: pick the technique from where the ball will be on the contact frame. */
  firstTime(p) {
    const b = this.ball, q = p.queue, d = this.dir[p.team]; if (b.speed < 2 && b.y < .3) return false; const shoot = q.k === 'shoot';
    const test = (act, lo, hi, r) => { const t = ACTS[act][1], [x, y, z] = this.at(t), dx = x - p.x - p.vx * t, dz = z - p.z - p.vz * t; return y > lo && y < hi && hypot(dx, dz) < r ? [x, y, z, t] : null; };
    const g = atan2(d * F.hl - p.x, -p.z), away = abs(wrap(p.rot - g)) > 1.75; let act, h;
    if (shoot && away && (h = test('bike', 1.05, 2.5, 1.35))) act = 'bike'; else if (shoot && (h = test('divehead', .55, 1.15, 1.9)) && p.v > 4.5 && random() < .5 && hypot(h[0] - p.x, h[2] - p.z) > 1.2) act = 'divehead'; else if ((h = test('head', 1.35, 2.75, 1.05))) act = 'head'; else if (shoot && (h = test('volley', .22, 1.3, 1.2))) act = 'volley'; else if ((h = test(shoot ? 'shot' : 'pass', 0, .5, 1.05))) act = shoot ? (q.finesse ? 'finesse' : 'shot') : 'pass';
    if (!act) return false; if (this.offsideCheck(p)) return true; p.queue = null; for (const m of this.P) m.offs = false; const [x, y, z, t] = h;
    if (act === 'head') { const n = max(0, y - p.info.height * 1.02); p.vy = n > .05 ? (n + 4.9 * t * t) / t : 0; p.y = .001; } if (act === 'bike') { p.y = .001; p.vy = 2.6 + (y - 1.2) * 1.1; } if (act === 'divehead') { const l = hypot(x - p.x, z - p.z); p.vx = (x - p.x) / l * 7; p.vz = (z - p.z) / l * 7; p.rot = atan2(p.vx, p.vz); p.vy = 1.6; p.y = .001; }
    const dx = (x - p.x) / t, dz = (z - p.z) / t, s = hypot(dx, dz); if (act !== 'divehead') { const k = min(1, 7 / max(s, .1)) * .75; p.vx = dx * k; p.vz = dz * k; }
    this.receiver = null; p.recv = false; if (q.k !== 'shoot' && act === 'head') { const m = this.findMate(p, hypot(q.x, q.z) > .2 ? atan2(q.x, q.z) : p.rot, 'pass', q.power); this.kick(p, 'head', m ? { type: 'pass', to: m, face: atan2(m.x - p.x, m.z - p.z), air: 1 } : { type: 'clear', air: 1 }); } else this.execute(p, q, act);
    p.o.y = y; const rr = p.rot; p.c = [(x - p.x - p.vx * t) * cos(rr) - (z - p.z - p.vz * t) * sin(rr), y, (x - p.x - p.vx * t) * sin(rr) + (z - p.z - p.vz * t) * cos(rr)]; p.air = true; this.emit('attempt', { p, act }); return true;
  }
  dribble(p, dt) {
    const b = this.ball; p.tt -= dt; if (p.at < .3 && (p.act === 'roulette' || p.act === 'dragback')) p.tt = min(p.tt, .2); const v = hypot(p.vx, p.vz), dx = b.x - p.x, dz = b.z - p.z, dist = hypot(dx, dz), wv = p.want || [0, 0], w = hypot(...wv);
    const hx = w > .4 ? wv[0] / w : sin(p.rot), hz = w > .4 ? wv[1] / w : cos(p.rot), turn = v > 1 ? 1 - (p.vx * hx + p.vz * hz) / v : 0; if (p.meg > 0 && p.megDir) return;
    if (p.tt <= 0 || (turn > .25 && p.tt < (p.T || .3) - .13) || dist > 1.7) {
      const spr = p.sprint && v > 6, T = v < 1.5 ? .16 : spr ? .4 : .26, lead = v < 1.5 ? .42 : spr ? .95 : .55, sk = p.info.dribble / 100, fx = (p.vx * .4 + wv[0] * .6), fz = (p.vz * .4 + wv[1] * .6); p.foot = -p.foot; const sd = p.foot * .09;
      const tx = p.x + fx * T + hx * lead + hz * sd, tz = p.z + fz * T + hz * lead - hx * sd, k = 1 + (this.env.roll + v * .05) * T * .5 / max(1, v), e = (1.05 - sk) * v * .06; let nx = (tx - b.x) / T * k + gauss() * e, nz = (tz - b.z) / T * k + gauss() * e; const s = hypot(nx, nz); if (s > 13) { nx *= 13 / s; nz *= 13 / s; }
      if (dist < 1.6) { b.vx = nx; b.vz = nz; if (b.y > F.r + .05) b.vy = min(b.vy, 0) - .5; b.wx = nz / F.r; b.wz = -nx / F.r; b.wy = 0; this.last = p; this.lastTouch = this.time; p.T = p.tt = T; p.touch = this.time; if (v > 2) this.emit('touch', { p, v: s }); }
      else { p.tt = .05; }
    }
  }
  bodies() { // deflections off legs, bodies and the wall
    const b = this.ball, s = hypot(b.vx, b.vz); if (s < 9 || b.held || this.owner) return;
    for (const p of this.P) {
      if (p.out || p === this.kicker && this.time - this.kickT < .5 || p.meg > 0 || p.act === 'dive' || p.act === 'catch' || (KICKS[p.act] && !p.did) || p === this.receiver || p.queue) continue; const slid = p.act === 'slide', ty = slid ? .45 : p.y + p.info.height; if (b.y > ty + .05 || b.y < p.y - .05) continue;
      const dx = b.x - p.x, dz = b.z - p.z, d = hypot(dx, dz), r = F.r + (slid ? .5 : b.y < .85 ? .17 : .23); if (d > r || d < 1e-4) continue; const vn = (b.vx * dx + b.vz * dz) / d; if (vn >= 0) continue; if (p.team === this.kickTeam && s < 14) continue;
      const nx = dx / d, nz = dz / d, j = -1.42 * vn; b.x = p.x + nx * r; b.z = p.z + nz * r; b.vx = (b.vx + j * nx) * .72; b.vz = (b.vz + j * nz) * .72; b.vy = b.vy * .6 + rnd(-.5, 4.5); b.wy += rnd(-30, 30); b.knuckle = 0; this.last = p; this.lastTouch = this.time; p.cd = .25; if (this.passFrom) this.passFrom = null; this.receiver = null; for (const q of this.P) q.offs = false; this.emit('deflect', { p, v: s, shot: !!this.shot && this.time - this.shot.t < 1.5 }); if (!p.act) this.start(p, 'block'); this.predict(); if (this.shot && this.time - this.shot.t < 1.5) this.gkRead(1 - this.shot.team, .2); return;
    }
  }
  lines() {
    const b = this.ball; if (this.phase !== 'play' || b.held) return; if (b.net && abs(b.x) > F.hl + F.r) { const sh = this.shot; if (sh) sh.done = true; if (this.pens) { this.last = this.kicker; const ok = this.penTeam; const k = this.pens.k[ok]; if (k.length > floor(this.pens.n / 2)) return; k.push(true); this.pens.n++; this.goal(sign(b.x)); this.emit('penres', { ok: true, team: ok, p: this.kicker, k: this.pens.k }); } else { if (this.opt.mode === 'freekick') this.fk.pts++; this.goal(sign(b.x)); } return; }
    if (!b.net && (abs(b.x) > F.hl + F.r || abs(b.z) > F.hw + F.r)) this.out(b);
  }

  /* ---------- goalkeepers ---------- */
  gkRead(t, react) { const g = this.gk(t); g.read = this.time + react; g.plan = null; }
  gkPlan(g) {
    const d = -this.dir[g.team], b = this.ball, px = clamp(g.x * d, F.hl - 12, F.hl - .1); let T = 0, h = null; const s = (this.s2 ||= new Ball()).copy(b); for (let i = 0; i < 200; i++) { s.step(1 / 100, this.env); T += .01; if (s.x * d >= px) { h = s; break; } } if (!h) return null;
    const g2 = fly(b, this.env, 2.5, (q) => q.x * d > F.hl), on = g2 && abs(g2.z) < F.gw + .7 && g2.y < F.gh + .5; return on ? { t: this.time + T, y: max(.12, h.y), z: h.z } : null;
  }
  keepers(dt) {
    const b = this.ball; for (const t of [0, 1]) {
      const g = this.gk(t), d = -this.dir[t], X = d * F.hl, sk = g.info.gk / 100 * (t === this.human ? 1 : this.level.gk); if (this.pens && t === this.penTeam) continue;
      if (b.held === g) { g.hold = (g.hold || 0) + dt; g.tx = d * (F.hl - 12); g.tz = g.z * .8; g.urg = .45; g.face = -d * PI / 2; if (g.act !== 'gkthrow' && g.act !== 'gkkick') { if (!g.act) this.start(g, 'hold'); if (g.hold > (this.isUser(g) ? 4.5 : 2.2)) this.gkRelease(g, random() < .55); } continue; }
      if (g.penDive) { if (this.time > g.penDive.t) { const q = g.penDive; g.penDive = null; const pl = this.gkPlan(g), right = pl && sign(pl.z) === q.z && abs(pl.z) > .5; if (q.z === 0) { if (pl && abs(pl.z) < 1.1) this.dive(g, pl); else g.plan = null; } else this.dive(g, right && random() < .42 + sk * .4 ? pl : { t: this.time + .5, y: rnd(.3, 1.3), z: q.z * rnd(1.8, 2.7) }); } this.gkHands(g, sk); continue; }
      if (g.act === 'dive' || g.act === 'catch') { this.gkHands(g, sk); continue; }
      const sh = this.shot, hot = sh && sh.team !== t && this.time - sh.t < 3 && !this.owner && !this.pens;
      if (hot && this.time > (g.read || 0)) { g.plan = this.gkPlan(g); const p = g.plan; if (p) { const left = p.t - this.time, lat = p.z - g.z, need = .16 + abs(lat) * .15; g.tx = g.x; g.tz = p.z; g.urg = .7; g.face = atan2(b.x - g.x, b.z - g.z); if (left < need + .14 && left > -.05) this.dive(g, p); this.gkHands(g, sk); continue; } }
      // positioning: on the ball-to-goal-centre line, further out as the danger grows distant, sweeping behind a high line
      const D = hypot(X - b.x, b.z), o = this.owner, a = atan2(b.z, (X - b.x) * d), out = clamp(D < 14 ? 1 + D * .16 : 2 + (D - 14) * .11, .6, 9); let tx = X - d * cos(a) * out, tz = clamp(sin(a) * out * 1.05, -F.gw * .85, F.gw * .85); g.urg = clamp(1.3 - D / 45, .3, 1); g.face = atan2(b.x - g.x, b.z - g.z);
      const one = o && o.team !== t && D < 17 && abs(b.z) < 13 && !this.live(t).some((q) => q !== g && hypot(q.x - X * .97, q.z * 1) < D && hypot(q.x - b.x, q.z - b.z) < 3.2); if (one) { tx = b.x + (X - b.x) * .35; tz = b.z * .7; g.urg = 1; if (hypot(b.x - g.x, b.z - g.z) < 1.9 && (!o.tt || o.tt > .08)) { this.dive(g, { t: this.time + .22, y: .2, z: b.z + b.vz * .2, x: 1 }); } }
      if (!o && !hot && D < 26) { const [tt, rx, rz] = this.reach(g, 2.5), foe = min(...this.live(1 - t).map((q) => this.reach(q, 2.2)[0])); const inb = abs(rx) > F.hl - 15 && sign(rx) === d && abs(rz) < 17 && abs(rx) < F.hl + .3; if (inb && tt < foe - .12 && !(this.last?.team === t && this.receiver)) { tx = rx; tz = rz; g.urg = 1; if (b.y > 1.7 && hypot(b.x - g.x, b.z - g.z) < 2 && b.vy < 1 && !g.act) { this.start(g, 'jump', { c: this.local(g, b.x, b.y, b.z) }); g.vy = 3; g.y = .001; } } }
      g.tx = tx; g.tz = tz; if (hypot(b.x - g.x, b.z - g.z) < 1.5 && b.y < 2.75 && !o && this.last?.team !== t && b.speed < 17 && g.cd <= 0 && !g.act.startsWith('gk')) this.grab(g);
    }
  }
  dive(g, p) {
    const lat = p.z - g.z, s = sin(g.rot), c = cos(g.rot); void s; const D = max(.18, p.t - this.time), stand = abs(lat) < .62 && p.y < 2.1; g.plan = p;
    if (stand) { this.start(g, 'catch', { y: p.y }); g.vz = lat / D * .8; g.vx *= .3; } else { const run = max(0, abs(lat) - 1.35), v = min(4.1 + g.info.gk * .024, run / D + .8); g.rot = -this.dir[g.team] * -PI / 2; this.start(g, 'dive', { y: p.y, dur: ACTS.dive[0], hit: D }); g.vz = sign(lat) * v; g.vx = 0; const hi = max(0, p.y - .7); g.vy = 1.1 + hi * 1.9; g.y = .001; g.am = lat * this.dir[g.team] > 0 ? 1 : 0; this.emit('dive', { p: g }); }
    g.c = this.local(g, g.x, p.y, p.z); g.dz = p.z;
  }
  gkHands(g, sk) {
    const b = this.ball; if (g.did || b.held || (this.last === g && this.time - this.lastTouch < .4) || b.net) return; const t = g.act === 'dive' ? clamp(g.at / .3, 0, 1) : .6, lat = b.z - g.z, dx = abs(b.x - g.x), R = g.act === 'dive' ? .45 + 1.35 * t : g.act === 'catch' ? .85 : .5; if (dx > .55 || abs(lat) > R || b.y > 2.55 + g.y * .5 || b.y > (g.act === 'dive' ? .9 + 1.6 * t : 2.4)) return;
    if (g.act === 'dive' && abs(lat) > .35 && sign(lat) !== sign(g.vz || lat)) return; const sp = b.speed, ext = abs(lat) / 1.8, p = clamp(sk * 1.14 - max(0, sp - 21) * .02 - ext * .42 - (b.knuckle ? .08 : 0) - (abs(b.y - 2.2) < .3 ? .06 : 0), .2, .985); g.did = true; if (random() > p) { this.emit('beaten', { p: g }); return; }
    this.last = g; this.lastTouch = this.time; this.receiver = null; const sh = this.shot, near = sh && sh.team !== g.team && !sh.done; if (sh) sh.done = true; if (near) this.stat[g.team].saves++;
    if (random() < clamp(1.08 - sp / 29 - ext * .55, .04, .95)) { this.emit('save', { p: g, kind: 'catch', big: sp > 20, shot: sh }); this.grab(g, true); }
    else { const s = sign(lat) || 1, d = this.dir[g.team]; b.kick(d * rnd(1.5, 6) * (ext > .22 ? -.7 : .8), b.y > 1.5 ? rnd(3, 5) : rnd(1, 3.4), s * rnd(5, 10)); this.kickTeam = g.team; this.kicker = g; this.kickT = this.time; this.owner = null; this.emit('save', { p: g, kind: b.y > 1.7 ? 'tip' : 'parry', big: true, shot: sh, ext }); this.predict(); g.cd = .5; }
  }
  grab(g, quiet) { const b = this.ball; b.held = g; b.wx = b.wy = b.wz = 0; b.knuckle = 0; this.owner = g; this.last = g; this.lastTouch = this.time; this.kickTeam = g.team; this.receiver = null; g.hold = 0; if (this.shot) this.shot.done = true; if (g.act !== 'dive' && g.act !== 'catch') this.start(g, 'catch', { y: b.y, c: this.local(g, b.x, b.y, b.z) }); g.did = true; for (const q of this.P) { q.offs = false; q.recv = false; } if (!quiet) this.emit('grab', { p: g }); if (g.team === this.human) this.setCtrl(g); }
  gkRelease(g, short) {
    const d = this.dir[g.team], st = this.stick, dir = this.isUser(g) && st && st[2] > .3 ? atan2(st[0], st[1]) : null; g.rot = d * PI / 2; let q; if (dir !== null) q = this.findMate(g, dir, short ? 'pass' : 'lob', short ? .5 : .9);
    if (!q) { const L = this.live(g.team).filter((m) => m !== g); q = short ? L.filter((m) => hypot(m.x - g.x, m.z - g.z) < 32).sort((a, b) => this.lane(g, b.x, b.z, 14, g.team) + this.space(b) * .5 - this.lane(g, a.x, a.z, 14, g.team) - this.space(a) * .5)[0] : L.sort((a, b) => b.u - a.u)[floor(rnd(3))]; }
    if (!q) return; g.rot = atan2(q.x - g.x, q.z - g.z); this.start(g, short ? 'gkthrow' : 'gkkick', { type: short ? 'pass' : 'lob', to: q, el: .62, mirror: 0 }); g.hold = -9;
  }

  /* ---------- tactics ---------- */
  space(p) { return this.nearest(p.x, p.z, 1 - p.team)[1]; }
  /** Smallest margin (m) by which opponents miss a ball rolled from p to (x,z). Positive means the lane is open. */
  lane(p, x, z, speed, team) { const dx = x - p.x, dz = z - p.z, L = hypot(dx, dz) || 1, ux = dx / L, uz = dz / L; let m = 9; for (const q of this.P) { if (q.team === team || q.out) continue; const a = (q.x - p.x) * ux + (q.z - p.z) * uz; if (a < .5 || a > L + 1.5) continue; const lat = abs((q.x - p.x) * -uz + (q.z - p.z) * ux), t = a / speed; m = min(m, lat - .6 - max(0, t - .2) * 5); } return m; }
  line(t) { const d = this.dir[t]; const a = this.P.filter((q) => q.team !== t && !q.out).map((q) => q.x * d).sort((x, y) => y - x); return max(a[1] ?? 40, this.ball.x * d, 0); }
  shape(p, att) { // team block: slides, stretches and compacts around the ball
    const d = this.dir[p.team], b = this.ball, u = this.prog(p.team, b.x), T = this.T[p.team]; if (p.gk) return [-d * (F.hl - 3), 0]; const low = att ? clamp(u - .34, .13, .52) : clamp(u * .8 - .25 + (T.press - .6) * .1, .1, .42), len = att ? .46 : .42, width = att ? .92 : .6; const x = (low + len * p.u) * 2 * F.hl - F.hl, z = p.w * d * F.hw * width + b.z * (att ? .16 : .42) * (1 - abs(p.w) * .3); return [d * clamp(x, -F.hl + 4, F.hl - 4), clamp(z, -F.hw + 1.5, F.hw - 1.5)];
  }
  brain(dt) {
    const b = this.ball, o = this.owner, poss = o ? o.team : this.receiver ? this.kickTeam : -1;
    for (const t of [0, 1]) {
      const d = this.dir[t], L = this.live(t).filter((p) => !p.gk), att = poss === t || (poss < 0 && this.kickTeam === t), T = this.T[t], line = this.line(t), ownGoal = -d * F.hl;
      if (this.pens) { for (const p of this.live(t)) { p.tx = p.x; p.tz = p.z; p.urg = 0; } continue; }
      const free = !o && !b.held, near = L.map((p) => [this.reach(p, 1.3)[0] - (p === this.receiver ? .5 : 0), p]).sort((a, c) => a[0] - c[0]);
      if (free && t === this.human && poss !== t && !this.charge && !this.ctrl?.queue && this.time - (this.swT || 0) > .7 && near[0] && near[0][1] !== this.ctrl && near[0][0] < this.reach(this.ctrl, 1.3)[0] - .45) { this.swT = this.time; this.setCtrl(near[0][1]); }
      const zone = this.prog(t, b.x), rank = [...L].sort((p, q) => this.press(p, ownGoal) - this.press(q, ownGoal)), hotPress = this.time - (this.lostT?.[t] ?? -9) < 1.5 && T.press > .65;
      let nP = 0; const marked = new Set();
      for (const p of L) {
        if (p.act === 'fall' || p.job === 'wall' && this.time - (this.live0 || 0) < 1) { p.urg = 0; continue; } p.look = 0; p.face = null; const [sx, sz] = this.shape(p, att); let tx = sx, tz = sz, urg = clamp(hypot(sx - p.x, sz - p.z) / 14, .25, .85); p.job = 'shape';
        if (p === o) { if (!this.isUser(p)) this.onBall(p, dt); continue; }
        if (free && (p === this.receiver || p === near[0]?.[1] || (p === near[1]?.[1] && poss !== t))) { // go and meet it
          const [, x, z] = this.reach(p, this.nearest(p.x, p.z, 1 - t)[1] < 2.5 ? 2.2 : 1.1); tx = x; tz = z; urg = 1; p.job = 'ball'; this.aerial(p);
        } else if (att) {
          const w = abs(p.w) > .6, sidep = sign(p.w * d) || 1, ob = o || this.receiver || this.last; p.think -= dt;
          if (p.think < 0) { // re-plan: overlap, run in behind, or find a passing lane
            p.think = rnd(.5, 1); p.plan = null; const du = this.prog(t, p.x), bu = zone;
            if ((p.role === 'LB' || p.role === 'RB' || p.role === 'LM' && T.form === '3-5-2') && bu > .45 && ob && sign(ob.z) === sidep && abs(ob.z) > 14 && ob !== p && random() < .55) { p.plan = [d * min(F.hl - 6, b.x * d + 13), sidep * (F.hw - 2.2)]; p.run = 2.6; if (!p.over) { p.over = true; this.emit('overlap', { p }); } }
            else if (p.u > .7 && bu > .4 && random() < .5) { p.plan = [d * min(F.hl - 7, line + 9), clamp(p.z * .55 + rnd(-6, 6), -20, 20)]; p.run = 2.2; p.behind = true; p.early = random() < .3 ? rnd(.4, 1.3) : -.4; }
            else { p.over = p.behind = false; let best = -9; for (let i = 0; i < 6; i++) { const x = sx + rnd(-7, 7) + (i ? 0 : 0), z = clamp(sz + rnd(-7, 7), -F.hw + 2, F.hw - 2), q = ob ? this.lane(ob, x, z, 14, t) : 0, s = min(q, 2.5) + min(6, this.nearest(x, z, 1 - t)[1]) * .35 - hypot(x - sx, z - sz) * .07; if (s > best) { best = s; p.plan = [x, z]; } } }
          }
          if (p.run > 0) p.run -= dt; if (p.plan) { [tx, tz] = p.plan; if (p.run > 0) urg = 1; } if (zone > .72 && w && ob && sign(ob.z) !== sidep && p.u > .4) { tx = d * (F.hl - 9); tz = sidep * 5; urg = .8; } if (zone > .75 && p.role === 'ST' && abs(b.z) > 13) { tx = d * (F.hl - 8 - (p.i % 2) * 3); tz = -sign(b.z) * (p.i % 2 ? 1 : -2.5); urg = 1; }
          const edge = line + (p.run > 0 && p.behind ? p.early : -.4); if (tx * d > edge) tx = d * edge; // hold the line until the pass is played
          if (p.offs) { tx = p.x - d * 3; } this.aerial(p);
        } else {
          p.think -= dt; const r = rank.indexOf(p), ctrlIn = t === this.human && this.ctrl && !this.ctrl.gk, me = nP; const wantP = hotPress ? 3 : this.pressCall && t === this.human ? 3 : zone < .4 || T.press > .75 ? 2 : 1;
          if (o && r < wantP + (ctrlIn ? 1 : 0) && p !== this.ctrl && nP < wantP) { nP++; const gx = ownGoal - o.x, gz = -o.z, gl = hypot(gx, gz) || 1;
            if (me === (ctrlIn && !this.pressCall ? 1 : 0) || (hotPress && me < 2)) { const gap = this.prog(t, b.x) < .3 ? 1 : 1.7; tx = o.x + o.vx * .35 + gx / gl * gap; tz = o.z + o.vz * .35 + gz / gl * gap; urg = 1; p.job = 'press'; p.face = atan2(b.x - p.x, b.z - p.z); const D = hypot(b.x - p.x, b.z - p.z); p.cool = (p.cool || 0) - dt; if (D < 1.6 && p.cool < 0 && !p.act && p.freeze <= 0 && !b.held) { p.cool = rnd(.5, 1.2) * 1 + this.level.react; if (random() < this.level.tackle) this.tackle(p); } else if (D < 2.9 && D > 1.5 && p.cool < 0 && !p.act && p.v > 4.5 && !b.held && random() < .03 * this.level.tackle && !(this.inBox(p) && random() < .8)) this.slide(p); if (D < 1.7) { tx = b.x; tz = b.z; } }
            else { tx = o.x + gx / gl * 5.5 + (sx - o.x) * .15; tz = o.z + gz / gl * 5.5 + (sz - o.z) * .15; urg = .85; p.job = 'cover'; } }
          else { let m = null, md = zone < .35 ? 11 : 8; for (const q of this.P) if (q.team !== t && !q.gk && !q.out && q !== o && !marked.has(q)) { const e = hypot(q.x - sx, q.z - sz); if (e < md) { md = e; m = q; } } if (m && p.u < .6) { marked.add(m); const tight = zone < .35 ? .8 : .25, gx = ownGoal - m.x, gz = -m.z, gl = hypot(gx, gz) || 1, k = zone < .3 ? 1.1 : 2.2; tx = lerp(sx, m.x + gx / gl * k, tight); tz = lerp(sz, m.z + gz / gl * k, tight); if (m.run > 0 && m.behind) urg = 1; p.job = 'mark'; urg = max(urg, .6); p.face = atan2(b.x - p.x, b.z - p.z); }
            if (p.u < .15) { const cb = L.filter((q) => q.u < .15 && q !== p); const avg = cb.reduce((s, q) => s + q.x * d, 0) / (cb.length || 1); if (zone > .35) tx = d * lerp(tx * d, avg, .4); } this.aerial(p); }
        }
        p.tx = clamp(tx, -F.hl + .5, F.hl - .5); p.tz = clamp(tz, -F.hw + .5, F.hw - .5); p.urg = urg; if (urg < .5 && !p.face) p.face = null;
      }
    }
    if (o && this.prevOwn !== o.team) { this.lostT = this.lostT || [-9, -9]; if (this.prevOwn !== undefined) this.lostT[1 - o.team] = this.time; this.prevOwn = o.team; }
    // officials: referee on the diagonal, assistants with the second-last defender
    const r = this.ref; r.tx = clamp(b.x * .86 - sign(b.vx || 1) * 5, -44, 44); r.tz = clamp(b.z * .6 + (b.x > 0 ? 9 : -9), -26, 26); r.urg = clamp(hypot(r.tx - r.x, r.tz - r.z) / 16, .2, .95); r.face = hypot(r.vx, r.vz) < 4 ? atan2(b.x - r.x, b.z - r.z) : null; this.off.slice(1).forEach((a, i) => { const t = this.dir[0] === (i ? 1 : -1) ? 0 : 1; a.tx = this.dir[t] * this.line(t); a.tx = i ? max(0, a.tx) : min(0, a.tx); a.tz = i ? -F.hw - 1.4 : F.hw + 1.4; a.urg = .8; a.face = i ? 0 : PI; });
  }
  press(p, gx) { const b = this.ball, o = this.owner, x = o ? o.x : b.x, z = o ? o.z : b.z; return hypot(p.x - x, p.z - z) + (abs(p.x - gx) > abs(x - gx) + 1.5 ? 5 : 0); }
  aerial(p) { // cpu players buffer first-time headers, volleys and overheads when a chance or a danger drops from the sky
    if (this.isUser(p) || p.queue || p.act || this.owner || this.time - (p.qt || -9) < .4) return; const b = this.ball; if (this.time - this.kickT < .15) return; const d = this.dir[p.team], D = hypot(F.hl - p.x * d, p.z), [x, y, z] = this.at(.3), n = hypot(x - p.x, z - p.z); if (n > 2.4) return;
    if (y > 1.25 && y < 2.8) { p.qt = this.time; if (D < 17 && abs(p.z) < 15) p.queue = { k: 'shoot', power: rnd(.4, .9), x: 0, z: pick([-1, 1]), t: this.time }; else if (this.prog(p.team, p.x) < .35 || this.space(p) < 2) p.queue = { k: 'pass', power: .5, x: d, z: 0, t: this.time }; } else if (y > .2 && D < 15 && b.speed > 5 && random() < .7 * this.level.q) { p.qt = this.time; p.queue = { k: 'shoot', power: rnd(.35, .8), x: 0, z: pick([-1, 1]), t: this.time }; }
  }
  onBall(p, dt) { // cpu in possession: shoot, cross, thread, recycle or carry
    if (p.act && KICKS[p.act]) return; p.think -= dt; p.hold = (p.hold || 0) + dt; const d = this.dir[p.team], D = hypot(F.hl - p.x * d, p.z), near = this.space(p), Q = this.level.q * (p.team === this.human ? 1 / this.level.q * .9 : 1); this.carry(p);
    if (p.think > 0) return; p.think = rnd(.12, .3) + this.level.react * .3; const ang = atan2(F.gw, max(1, F.hl - p.x * d)) * cos(atan2(p.z, max(1, F.hl - p.x * d))) * 2;
    let block = 0; for (const q of this.P) if (q.team !== p.team && !q.gk && !q.out) { const L = this.lane(p, d * F.hl, 0, 26, p.team); void L; const ax = d * F.hl - p.x, az = -p.z, l = hypot(ax, az), a = ((q.x - p.x) * ax + (q.z - p.z) * az) / l; if (a > .4 && a < min(l, 9) && abs((q.x - p.x) * -az + (q.z - p.z) * ax) / l < .75) block++; }
    const xg = exp(-D / 10.5) * min(1, ang * 1.5) * (block ? .42 / block : 1) * (.6 + p.info.shoot / 230); if (D < 31 && (xg > rnd(.012, .085) || (D < 9 && block < 2) || (D < 27 && !block && random() < .45 * p.info.shoot / 80))) {
      const g = this.gk(1 - p.team), far = -sign(g.z - p.z * .2) || 1, wide = abs(p.z) > 5 && D > 12, fin = wide && D < 24 && random() < .5; return this.kick(p, fin ? 'finesse' : 'shot', { type: 'shot', power: clamp(D / 30 + rnd(-.1, .18), .18, .86), tz: (random() < .75 ? far : -far) * rnd(2.1, 3.5), ty: D < 10 ? rnd(.2, 1.3) : undefined, finesse: fin, knuckle: D > 26 && random() < .35, face: atan2(d * F.hl - p.x, -p.z) }); }
    if (p.x * d > 32 && abs(p.z) > 12) { const mates = this.live(p.team).filter((q) => q !== p && q.x * d > F.hl - 17 && abs(q.z) < 12); if (mates.length && random() < (near < 3 ? .6 : .5)) { const q = pick(mates); return this.kick(p, 'lob', { type: 'cross', to: q, x: q.x + d * 1, z: q.z, face: atan2(q.x - p.x, q.z - p.z), el: rnd(.32, .5) }); } }
    let best = null, s0 = -9, pr = this.prog(p.team, p.x); const line = this.line(p.team);
    for (const q of this.live(p.team)) { if (q === p) continue; const lx = q.x + q.vx * .5, lz = q.z + q.vz * .5, L = hypot(lx - p.x, lz - p.z); if (L < 4 || L > 42 || q.x * d > line + .1) continue; const open = this.lane(p, lx, lz, 15, p.team), sp = this.space(q), up = (lx - p.x) * d;
      for (const type of ['pass', 'thru', 'lob']) { let s; if (type === 'pass') { if (open < .9 || L > 32) continue; s = min(open, 2) * .5 + min(sp, 7) * .16 + up * .08 - L * .012 - (q.gk ? 1.6 : 0); } else if (type === 'thru') { if (q.u < .5 || up < 2 || pr < .35 || q.x * d > F.hl - 14) continue; const o2 = this.lane(p, lx + d * 8, lz, 15, p.team); if (o2 < .5) continue; s = .75 + min(o2, 2) * .5 + (q.run > 0 ? .7 : 0) + (F.hl - q.x * d > 18 ? .3 : 0) + up * .02; } else { if (L < 20 || sp < 6) continue; s = min(sp, 9) * .13 + up * .03 + (abs(lz - p.z) > 26 ? .4 : 0) - .55; } s += gauss() * .35 / Q; if (s > s0) { s0 = s; best = [q, type]; } } }
    const danger = pr < .22 && near < 2.2, bar = near < 2 ? .45 : near < 4 ? 1.4 : p.hold > 2.5 ? 1 : 1.75; if (best && s0 > bar) return this.kick(p, best[1] === 'lob' ? 'lob' : 'pass', { type: best[1], to: best[0], face: atan2(best[0].x - p.x, best[0].z - p.z) }); if (danger) return this.kick(p, 'lob', { type: 'clear', face: d * PI / 2 });
    if (near < 2.7 && pr > .3 && random() < .1 + (p.info.dribble - 74) * .014) this.skill(p, { x: sin(p.rot + (random() < .4 ? 1.1 : 0)), z: cos(p.rot + (random() < .4 ? 1.1 : 0)), sprint: true });
  }
  carry(p) { // steer into space
    const d = this.dir[p.team]; let best = -99, bx = 0, bz = 0; const wide = abs(p.w) > .6 && this.prog(p.team, p.x) < .84; for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI, x = sin(a), z = cos(a), fx = p.x + x * 5, fz = p.z + z * 5; if (abs(fz) > F.hw - 1.5 || abs(fx) > F.hl - 1.5) continue; let c = x * d * 1.8 - (wide ? 0 : abs(fz) * .035) + (x * sin(p.rot) + z * cos(p.rot)) * .5; for (const q of this.P) if (q.team !== p.team && !q.out) { const e = hypot(q.x + q.vx * .3 - p.x - x * 2.6, q.z + q.vz * .3 - p.z - z * 2.6); if (e < 4.2) c -= (4.2 - e) * .75; } if (c > best) { best = c; bx = x; bz = z; } } p.mx = bx; p.mz = bz; const n = this.space(p); p.sprint = n > 4 && this.prog(p.team, p.x) > .3 && p.stam > .2; p.mv = p.sprint ? 1 : .85;
  }

  /* ---------- locomotion ---------- */
  move(p, dt) {
    const b = this.ball, a = ACTS[p.act]; if (p.act) { p.at += dt; if (!p.did && a[1] && p.at >= a[1] && KICKS[p.act]) { p.did = true; const ph = this.phase; if (ph === 'play' || ph === 'set') { if (b.held === p) { const s = sin(p.rot), c = cos(p.rot); b.held = null; b.x = p.x + s * .5; b.z = p.z + c * .5; b.y = p.act === 'gkkick' ? .6 : 2; this.owner = null; } if (p.act === 'throwin') { this.phase = 'play'; this.setp = null; } this.contact(p); } } if ((p.act === 'tackle' && p.at > .1 && p.at < .28 || p.act === 'slide' && p.at > .08 && p.at < .75) && !p.did && this.phase === 'play') this.duel(p, p.act === 'slide'); if (p.at >= p.ad) { p.act = ''; p.air = false; } }
    if (p.hop > 0) { p.hop -= dt; if (p.hop <= 0 && !p.act) { this.start(p, 'jump'); p.vy = 2.6; p.y = .001; } } if (p.y > 0) { p.vy -= 9.81 * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; if (['dive', 'bike', 'divehead', 'slide'].includes(p.act)) this.emit('thud', { p }); } } if (p.freeze > 0) p.freeze -= dt;
    const user = this.isUser(p) && this.phase === 'play' && !p.gk && this.stick, carrier = this.owner === p && !b.held; let wx, wz, spd = 0, face = p.face, top = (6.1 + p.info.pace * .031) * (.82 + .18 * p.stam) * (p.team < 2 && p.team !== this.human ? this.level.speed : 1), jog = 5.3; p.sprintN = false;
    if (user && !(p.recv && !this.owner && this.stick[2] < .35)) { [wx, wz] = this.stick; spd = this.stick[2]; const l = hypot(wx, wz) || 1; wx /= l; wz /= l; p.sprint = this.was?.sprint && p.stam > .05; spd *= p.sprint ? top : jog; if (p.recv && !this.owner && this.receiver === p) { const [, x, z] = this.reach(p, 1.2), dx = x - p.x, dz = z - p.z, D = hypot(dx, dz) || 1, k = this.level.assist * .5 + .35; wx = wx * (1 - k) + dx / D * k; wz = wz * (1 - k) + dz / D * k; spd = top; } if (this.owner && this.owner.team !== p.team && !p.sprint) face = atan2(b.x - p.x, b.z - p.z); else face = null; }
    else if (carrier && !user && this.phase === 'play') { wx = p.mx || 0; wz = p.mz || 0; spd = (p.mv || .8) * (p.sprint ? top : jog); face = null; }
    else { const dx = p.tx - p.x, dz = p.tz - p.z, D = hypot(dx, dz); wx = dx / (D || 1); wz = dz / (D || 1); p.sprint = p.urg > .92 && D > 2.5; spd = p.script || min((p.sprint ? top : lerp(1.6, jog, p.urg)), D < .25 ? 0 : D * 3.2); if (this.phase === 'dead') spd = min(spd, 2.4); if (this.phase === 'set' && !p.script && D < 1) spd = 0; if (spd < .3 && !face && p.team < 3 && p.job !== 'party') face = p.job === 'line' ? null : atan2(b.x - p.x, b.z - p.z); }
    if (p.megDir) { [wx, wz] = p.megDir; spd = top; face = null; } if (carrier) spd *= p.sprint ? .93 : .97; if (p.freeze > 0) spd *= .15; if (p.gk && p.role === 'GK' && !carrier) spd = min(spd, p.urg > .9 ? 7 : 4.6);
    let grip = 1; const A = p.act; if (A) { if (A === 'slide') { const k = exp(-(this.env.wet ? 1.5 : 2.3) * dt); p.vx *= k; p.vz *= k; if (p.at > .9) { p.vx *= .8; p.vz *= .8; } grip = 0; } else if (A === 'dive' || A === 'divehead') { if (p.y <= 0) { const k = exp(-7 * dt); p.vx *= k; p.vz *= k; } grip = 0; } else if (A === 'fall' || A === 'bike') { const k = exp(-(p.y > 0 ? .3 : 5) * dt); p.vx *= k; p.vz *= k; grip = 0; } else if (A === 'slideC') { const k = exp(-1.5 * dt); p.vx *= k; p.vz *= k; grip = 0; } else if (A === 'airplane') { face = null; } else if (Object.values(CELEBS).includes(A) || ['cheer', 'sad', 'card', 'point', 'spot', 'whistle', 'fulltime', 'throwin', 'gkkick', 'catch', 'heart'].includes(A)) { spd = 0; } else if (KICKS[A]) { grip = p.air ? .1 : .55; spd *= .55; } else if (A === 'stumble') { spd *= .25; } else if (A === 'tackle') spd *= .6; else if (A === 'gkthrow') spd = min(spd, 1.5); else if (A === 'hold') spd = min(spd, 3); }
    if (p.y > 0) grip = 0; const v = hypot(p.vx, p.vz); p.want = [wx * spd, wz * spd];
    if (grip) { // sprint acceleration: explosive first steps that taper towards top speed; braking and cutting cost grip
      let ex = wx * spd - p.vx, ez = wz * spd - p.vz; const e = hypot(ex, ez), along = v > .5 ? (ex * p.vx + ez * p.vz) / v : e, ac = (along >= 0 ? (6.2 + p.info.pace * .045) * (1.12 - .72 * min(1, v / top)) : 12.5) * (this.env.wet ? .86 : this.env.snow ? .75 : 1) * grip * (carrier ? 1.12 : 1), k = min(1, max(ac, abs(along) < e * .7 ? 11 * grip : 0) * dt / (e || 1)); p.vx += ex * k; p.vz += ez * k; p.acc = lerp(p.acc, clamp((hypot(p.vx, p.vz) - v) / dt / 9, -1, 1), min(1, dt * 9));
    } else p.acc *= .95;
    p.x += p.vx * dt; p.z += p.vz * dt; p.v = hypot(p.vx, p.vz); if (p.team < 2 && this.phase !== 'goal') { p.x = clamp(p.x, -F.hl - 2, F.hl + 2); p.z = clamp(p.z, -F.hw - 2, F.hw + 2); if (abs(p.x) > F.hl - .1 && abs(p.z) < F.gw + .5 && abs(p.z) > F.gw - .4) p.z = sign(p.z) * (F.gw + .5); } else if (p.team < 2) { p.x = clamp(p.x, -F.hl - 4, F.hl + 4); p.z = clamp(p.z, -F.hw - 3.4, F.hw + 3.4); }
    p.stam = clamp(p.stam + (p.sprint && p.v > 6 ? -.011 : .012) * dt * (this.phase === 'play' ? 1 : 2), .1, 1);
    let want = face; if (want === null || want === undefined || (p.v > 5.2 && !p.gk)) want = p.v > .5 ? atan2(p.vx, p.vz) : p.rot; if (!A || grip === 1 && !KICKS[A] && !['card', 'point', 'spot', 'fulltime', 'throwin', 'tackle', 'roulette', 'dragback', ...Object.values(CELEBS)].includes(A) || A === 'airplane') { const w = wrap(want - p.rot), r = 11 * dt; const t = clamp(w * min(1, dt * 14), -r, r); p.rot = wrap(p.rot + t); p.lean = lerp(p.lean, clamp(t / dt * p.v * .012, -.4, .4), min(1, dt * 8)); } else p.lean *= .9;
    p.ph = (p.ph + (p.v > .15 ? p.v / strideLen(p.v) : 0) * dt) % 1;
  }
  separate() {
    const P = this.all; for (let i = 0; i < P.length; i++) { const p = P[i]; if (p.out) continue; for (let j = i + 1; j < P.length; j++) { const q = P[j]; if (q.out) continue; const dx = q.x - p.x, dz = q.z - p.z; if (abs(dx) > .7 || abs(dz) > .7) continue; const d = hypot(dx, dz) || .01, r = p.job === 'wall' && q.job === 'wall' ? .5 : .62; if (d >= r || p.act === 'slide' || q.act === 'slide' || p.y > .3 || q.y > .3 || p.act === 'fall' || q.act === 'fall' || p.meg > 0 && q.meg > 0) continue; const m = (r - d) * .5, sp = (p.info.strength || 70) / ((p.info.strength || 70) + (q.info.strength || 70)); p.x -= dx / d * m * 2 * (1 - sp); p.z -= dz / d * m * 2 * (1 - sp); q.x += dx / d * m * 2 * sp; q.z += dz / d * m * 2 * sp; } }
  }
}
