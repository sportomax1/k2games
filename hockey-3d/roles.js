// Jobs you can hold on game night. Each one owns its camera, buttons and scoring, and is graded 0 to 100.
import { RINK } from './sim.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), pick = (a) => a[Math.floor(Math.random() * a.length)];
export const ROLES = {
  team: ['Whole team', 'Control whoever has the puck and switch freely.'],
  skater: ['One skater', 'Hold one position all game. Call for the puck and make your chances count.'],
  goalie: ['Goalie', 'Play the crease. Cut down the angle, drop, and stop everything.'],
  coach: ['Head coach', 'Run the bench: lines, tactics, one timeout, and when to pull the goalie.'],
  ref: ['Referee', 'Keep up with the play and call the fouls. Leave clean hits alone.'],
  camera: ['Broadcast director', 'Cut between four cameras and give the producer the right shot.'],
  mascot: ['Mascot', 'Keep the building loud. A hot crowd lifts the home team.'],
  zamboni: ['Ice resurfacer driver', 'Clean the whole sheet before the teams come back.'],
};
export const POSITIONS = { 1: 'Center', 2: 'Wing', 4: 'Defense' };
export const CUP_OK = ['team', 'skater', 'goalie', 'coach'];
const WORD = (g) => (g >= 90 ? 'Outstanding' : g >= 75 ? 'Great shift' : g >= 60 ? 'Solid' : g >= 40 ? 'Getting there' : 'Rough night');

class Job {
  constructor(key, J) { this.key = key; this.J = J; this.buttons = []; this.note = ''; this.t = 0; this.setup?.(); }
  get sim() { return this.J.sim(); }
  tick(dt) { this.t += dt; } on() {} press() {} cam() { return false; }
  say(t) { this.note = t; }
  get word() { return WORD(this.grade()); }
}
class Team extends Job {
  grade() { const s = this.sim, a = s.stats[0], b = s.stats[1]; return clamp(Math.round(55 + (s.score[0] - s.score[1]) * 11 + (a.shots - b.shots) * .8 + (a.hits - b.hits) * .5), 0, 100); }
}
class Skater extends Job {
  setup() { this.g = this.a = this.s = this.h = this.lost = this.won = 0; }
  on(e) { const me = this.sim.players[this.sim.ctrl]; if (!me) return; if (e.type === 'goal') { if (e.by.info === me.info) this.g++; else if (e.assists.some((p) => p.info === me.info)) this.a++; } if (e.p !== me) { if (e.type === 'poke' && this.had) this.lost++; if (e.type !== 'pickup' || e.p.team) return; } if (e.p === me) { if (e.type === 'shot') this.s++; if (e.type === 'hit') this.h++; if (e.type === 'poke' || e.type === 'block') this.won++; } }
  tick(dt) { super.tick(dt); const s = this.sim; this.had = s.puck.owner?.id === s.ctrl; this.note = `${this.g} G, ${this.a} A, ${this.s} ${this.s === 1 ? 'shot' : 'shots'}`; }
  grade() { return clamp(Math.round(50 + this.g * 16 + this.a * 11 + this.s * 2 + this.h * 1.5 + this.won * 1.5 - this.lost * 1.5 + (this.sim.score[0] - this.sim.score[1]) * 4), 0, 100); }
}
class Goalie extends Job {
  get own() { return true; }
  setup() { this.pad = ['Drop', 'Pass']; }
  tick(dt) { super.tick(dt); const s = this.sim; this.note = `${s.stats[0].saves} of ${s.stats[0].saves + s.score[1]} stopped`; }
  cam() { const k = this.sim.puck, g = this.sim.g(0), p = this.J.port(), x = g ? g.x : 0; this.J.show.aimAt(x * .45 + k.x * .06, p ? 4.7 : 3.7, RINK.goalZ + 3.5, k.x * .4, .5, Math.min(RINK.goalZ - 7, k.z * .35 + 11), p ? 66 : 50, 6); return true; }
  grade() { const n = this.sim.stats[0].saves, a = this.sim.score[1]; return clamp(Math.round(((n + 6) / (n + a + 7.2)) * 100 * 1.02 - Math.max(0, a - 3) * 3), 0, 100); }
}
class Coach extends Job {
  setup() { this.tac = 0; this.to = 1; this.fresh = 0; this.n = 0; this.mk(); }
  mk() { this.buttons = [{ k: 'def', l: 'Protect', on: this.tac < 0 }, { k: 'bal', l: 'Balanced', on: !this.tac }, { k: 'att', l: 'Attack', on: this.tac > 0 }, { k: 'line', l: 'Change lines' }, { k: 'time', l: 'Timeout', off: !this.to }]; this.dirty = true; }
  press(k) {
    const s = this.sim; if (k === 'line') s.changeLine(0); else if (k === 'time') { if (!this.to || s.so || s.phase !== 'play') return; this.to = 0; s.whistle('TIMEOUT'); s.en[0].fill(1); for (const p of s.players) if (!p.team) p.energy = 1; this.J.call('Timeout', 'Everyone gets their legs back', 1.6); this.J.timeout(); } else { this.tac = { def: -1, bal: 0, att: 1 }[k]; s.tactic(this.tac); this.J.call({ def: 'Protect the net', bal: 'Balanced', att: 'All-out attack' }[k], '', 1); } this.mk();
  }
  tick(dt) { super.tick(dt); const s = this.sim, e = s.tired(0); if (s.phase === 'play') { this.fresh += e * dt; this.n += dt; } this.note = `Line ${s.line[0] + 1}, legs ${Math.round(e * 100)}%`; this.warn = e < .4; }
  grade() { const s = this.sim, f = this.n ? this.fresh / this.n : .7; return clamp(Math.round(32 + f * 38 + (s.score[0] - s.score[1]) * 12 + (s.stats[0].shots - s.stats[1].shots) * .5), 0, 100); }
}
class Ref extends Job {
  get own() { return true; }
  setup() { this.right = this.missed = this.bad = 0; this.pos = 0; this.n = 0; this.cool = 0; this.pad = ['Call', '']; this.buttons = [{ k: 'call', l: 'Call penalty' }]; this.note = 'Watch for trips, hooks and late hits'; }
  on(e) { if (e.type === 'foul') { if (this.foul) this.miss(); const f = this.J.ref()?.p; this.foul = { ...e, t: 4, x: e.p.x, z: e.p.z, d: f ? Math.hypot(f.x - e.p.x, f.z - e.p.z) : 0 }; } }
  miss() { this.missed++; const f = this.foul; this.foul = null; this.say(`Missed ${f.name.toLowerCase()} by number ${f.p.info.num}`); this.J.sound.react(f.p.team ? 'boo' : 'ooh', .8); }
  press() {
    const s = this.sim; if (this.cool > 0 || s.phase !== 'play' || s.so) return; this.cool = 1.6; const f = this.foul;
    if (f && f.d < 17) { this.right++; this.foul = null; s.call(f.p, f.name); this.say(`Good call: ${f.name.toLowerCase()}`); } else { this.bad++; this.foul = null; s.whistle('NOTHING'); this.J.call(f ? 'Too far away' : 'No foul there', f ? 'You have to be close to sell the call' : 'The crowd lets you hear it', 1.7); this.J.sound.react('boo', 1.2); this.say(f ? 'Stay closer to the play' : 'That was a clean play'); }
  }
  tick(dt, i) {
    super.tick(dt); this.cool -= dt; const s = this.sim, r = this.J.ref(); this.J.show.steer = s.so ? null : [i.mx, i.mz]; if (i.shootDown) this.press(); if (this.foul && s.phase === 'play' && (this.foul.t -= dt) < 0) this.miss(); if (s.phase !== 'play') { if (this.foul && this.foul.t < 3) this.foul = null; return; }
    if (r) { const d = Math.hypot(r.p.x - s.puck.x, r.p.z - s.puck.z); this.n += dt; this.pos += (d > 3 && d < 14 ? 1 : d < 20 ? .5 : 0) * dt; }
  }
  cam() { const r = this.J.ref(), k = this.sim.puck, p = this.J.port(); if (!r || this.sim.so) return false; this.J.show.aimAt(r.p.x * (p ? .97 : .88) + k.x * .03, p ? 7.4 : 5.2, r.p.z + (p ? 9 : 7.6), r.p.x * (p ? .88 : .72) + k.x * (p ? .12 : .28), .7, r.p.z * .72 + k.z * .28 - 2.4, p ? 62 : 50, 5); return true; }
  grade() { const acc = (this.right + 1.4) / (this.right + this.missed + this.bad + 2); return clamp(Math.round(acc * 78 + (this.n ? this.pos / this.n : .7) * 22), 0, 100); }
}
const SHOTS = { wide: 'Wide', ice: 'Ice', close: 'Close-up', net: 'Net' };
class Director extends Job {
  get own() { return true; }
  setup() { this.cur = 'wide'; this.since = 9; this.ok = 0; this.n = 0; this.want = 'wide'; this.wt = 0; this.cuts = 0; this.quick = 0; this.mk(); }
  mk() { this.buttons = Object.entries(SHOTS).map(([k, l]) => ({ k, l, on: k === this.cur })); this.dirty = true; }
  press(k) { if (k === this.cur) return; if (this.since < 1.1) this.quick++; this.cur = k; this.since = 0; this.cuts++; this.J.cut(); this.mk(); }
  ideal() { const s = this.sim, k = s.puck, o = k.owner; if (s.phase !== 'play') return 'close'; if (Math.abs(k.z) > 15) return 'net'; if (this.big > 0) return 'close'; return o && Math.abs(o.vz) > 4.5 || Math.abs(k.vz) > 11 ? 'wide' : 'ice'; }
  on(e) { if (e.type === 'hit' && e.big || e.type === 'save' && e.kind === 'glove') this.big = 1.8; }
  tick(dt) {
    super.tick(dt); const s = this.sim; this.since += dt; this.big = Math.max(0, (this.big || 0) - dt); const w = this.ideal(); this.wt = w === this.cand ? this.wt + dt : 0; this.cand = w; if (this.wt > .45 && w !== this.want) { this.want = w; this.age = 0; } this.age = (this.age || 0) + dt;
    if (!s.over && this.age > .9) { this.n += dt; this.ok += (this.cur === this.want ? 1 : (this.want === 'ice' || this.want === 'wide') && (this.cur === 'ice' || this.cur === 'wide') ? .55 : .1) * dt; } this.note = `Producer wants: ${SHOTS[this.want]}`; this.warn = this.cur !== this.want;
  }
  cam() {
    const s = this.sim, k = s.puck, A = this.J.show, p = this.J.port(), z = clamp(k.z, -20, 20); if (s.so) return false; if (this.cur === 'wide') A.aimAt(RINK.hx + (p ? 13 : 8.5), 10, z * .85, k.x * .4 - 1, 0, z, p ? 62 : 46, 5); else if (this.cur === 'ice') A.aimAt(9.6, 2.1, z + 7.5, k.x * .8, .8, k.z, p ? 60 : 44, 5);
    else if (this.cur === 'close') { const q = k.owner || k.last || s.players[1]; A.aimAt(clamp(q.x + 3.9, -12, 12), 1.8, q.z + 2.8, q.x, 1.25, q.z, p ? 52 : 36, 7); } else { const d = Math.sign(k.z || 1); A.aimAt(-4.6, 4.4, d * 29.4, k.x * .6 + .5, .4, d * (RINK.goalZ - 4.5) + (k.z - d * RINK.goalZ) * .25, p ? 64 : 48, 5); } return true;
  }
  grade() { return clamp(Math.round((this.n ? this.ok / this.n : .6) * 112 - this.quick * 1.5), 0, 100); }
}
const MOVES = { dance: 'Dance', cheer: 'Cheer', jump: 'Jump' };
class Mascot extends Job {
  get own() { return true; }
  setup() { this.hype = .45; this.right = this.wrong = 0; this.sum = 0; this.n = 0; this.gap = 2; this.streak = 0; this.mk(); }
  mk() { this.buttons = Object.entries(MOVES).map(([k, l]) => ({ k, l, hot: k === this.cue })); this.dirty = true; }
  press(k) { const m = this.J.show.mascot; this.act = k; this.actT = 1.1; if (m) { m.p.act = 1; m.p.dance = 0; m.p.celeb = 0; m.p.clip = k === 'dance' ? ['salsa', 'charleston', 'chicken'][this.right % 3] : k === 'cheer' ? 'happy' : this.right % 2 ? 'sideflip' : 'backflip'; m.a.mc = 0; m.a.mw *= .4; if (k === 'jump') this.actT = 1.4; } if (this.cue === k) { this.right++; this.streak++; this.hype = Math.min(1, this.hype + .1 + this.streak * .01); this.J.boost(.5 + this.hype * .4); if (this.streak % 4 === 0) this.J.sound.react(this.streak % 8 ? 'clap' : 'cheer', .9); this.say(this.streak > 2 ? `${this.streak} in a row` : 'The crowd loves it'); } else { this.wrong++; this.streak = 0; this.hype = Math.max(0, this.hype - .08); this.say('Wrong move'); } this.cue = null; this.gap = .7 + Math.random() * 1.3; this.mk(); }
  tick(dt) {
    super.tick(dt); const s = this.sim, m = this.J.show.mascot; if (!m) return; if (!m.on || Math.abs(m.p.x - 15.1) > .1) m.put(15.1, -.5, Math.PI / 2); m.t = null; m.face = Math.PI / 2 + Math.sin(this.t * .8) * .4; this.actT = (this.actT || 0) - dt; m.p.act = 1; if (this.actT < 0) { m.p.clip = null; m.p.celeb = 0; m.p.dance = .4; }
    this.hype = Math.max(0, this.hype - dt * .022); this.sum += this.hype * dt; this.n += dt; s.diff[0].speed = this.base ??= s.diff[0].speed; s.diff[0].speed = this.base * (.98 + this.hype * .05); if (this.hype > .5) this.J.boost(this.hype * .55);
    if (this.cue) { if ((this.left -= dt) < 0) { this.cue = null; this.wrong++; this.streak = 0; this.hype = Math.max(0, this.hype - .06); this.say('Too slow'); this.gap = 1; this.mk(); } } else if ((this.gap -= dt) < 0) { this.cue = pick(Object.keys(MOVES)); this.left = clamp(1.9 - this.right * .02, 1.05, 1.9); this.say(`Crowd wants: ${MOVES[this.cue]}`); this.mk(); }
  }
  cam() { if (this.sim.so) return false; const p = this.J.port(), k = this.sim.puck; this.J.show.aimAt(p ? 20 : 19.2, p ? 4.2 : 3.5, p ? -.4 : .6, 11, .9, clamp(k.z * .07, -1.2, 1.2) - .3, p ? 64 : 54, 3); return true; }
  grade() { return clamp(Math.round((this.n ? this.sum / this.n : .4) * 72 + (this.right / Math.max(1, this.right + this.wrong)) * 32), 0, 100); }
}
/** Its own shift: 80 seconds to cover the sheet. */
export class Resurface extends Job {
  setup() { this.dur = 80; this.cells = new Map(); const { hx, hz, corner: c } = RINK; for (let x = -hx + .7; x < hx; x += 1.3) for (let z = -hz + .7; z < hz; z += 1.3) { const ax = Math.abs(x) - (hx - c), az = Math.abs(z) - (hz - c); if (ax > 0 && az > 0 && Math.hypot(ax, az) > c - .9) continue; this.cells.set(`${Math.round(x / 1.3)},${Math.round(z / 1.3)}`, [x, z, 0]); } this.done = 0; this.v = 0; this.steer = 0; }
  begin() { const a = this.J.arena, s = this.J.show; for (let i = 0; i < 90; i++) { for (let j = 0; j < 12; j++) { let x = (Math.random() - .5) * 23, z = (Math.random() - .5) * 54; const w = Math.random() * 6.3; a.mark('z' + j, x, z, 1); x += Math.cos(w) * 1.1; z += Math.sin(w) * 1.1; a.mark('z' + j, x, z, .9); } a.flushMarks(); } s.zam.visible = true; s.zam.position.set(9.6, 0, 24); s.zam.rotation.y = Math.PI; s.manual = true; s.driver.put(9.6, 24, 0); s.crews.forEach((c) => c.show(false)); }
  update(t, dt, i) {
    const s = this.J.show, z = s.zam, th = -i.mz, sn = () => Math.sin(z.rotation.y), cs = () => Math.cos(z.rotation.y); this.v += (clamp(th, -.45, 1) * 10.2 - this.v) * (1 - Math.exp(-dt * 1.7)); this.steer += (i.mx - this.steer) * (1 - Math.exp(-dt * 6)); z.rotation.y -= this.steer * clamp(this.v / 4, -1, 1) * 1.35 * dt;
    let x = z.position.x + sn() * this.v * dt, y = z.position.z + cs() * this.v * dt; const { hx, hz, corner: c } = RINK, m = 1.35, ax = Math.abs(x) - (hx - c), az = Math.abs(y) - (hz - c), lim = c - m; if (ax > 0 && az > 0 && Math.hypot(ax, az) > lim) { const k = lim / Math.hypot(ax, az); x = Math.sign(x) * (hx - c + ax * k); y = Math.sign(y) * (hz - c + az * k); this.v *= 1 - dt * 1.5; } const X = clamp(x, -hx + m, hx - m), Z = clamp(y, -hz + m, hz - m); if (X !== x || Z !== y) { if (this.v > 5) this.J.sound.play('boards', .5); this.v *= 1 - dt * 2.5; } z.position.x = X; z.position.z = Z; z.userData.wheels.forEach((q) => { q.rotation.x += this.v * dt / .47; });
    const bx = X - sn() * 1.8, bz = Z - cs() * 1.8; if (this.v > .6) this.J.arena.erase(bx, bz, z.rotation.y, 2.7, .8); for (const q of this.cells.values()) if (!q[2] && this.v > .6 && Math.hypot(q[0] - bx, q[1] - bz) < 1.55) { q[2] = 1; this.done++; } this.note = `${Math.round(this.done / this.cells.size * 100)}% clean, ${Math.max(0, Math.ceil(this.dur - t))} seconds left`; this.warn = this.dur - t < 15; return this.done >= this.cells.size * .985;
  }
  view() { const z = this.J.show.zam, r = z.rotation.y, p = this.J.port(), s = Math.sin(r), c = Math.cos(r); this.J.show.aimAt(z.position.x - s * (p ? 9 : 7.4), p ? 7.2 : 5.2, z.position.z - c * (p ? 9 : 7.4), z.position.x + s * 4, .5, z.position.z + c * 4, p ? 64 : 54, 5); }
  grade() { return clamp(Math.round(this.done / this.cells.size * 108), 0, 100); }
}
const KIND = { team: Team, skater: Skater, goalie: Goalie, coach: Coach, ref: Ref, camera: Director, mascot: Mascot, zamboni: Resurface };
export const makeJob = (key, J) => new (KIND[key] || Team)(key, J);
