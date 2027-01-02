// One worker's whole game day: walk to where you are needed, do the job, move on, from before kickoff until the lights go out.
// Rules only, so it runs in Node. gameday.js and halls.js draw it; minis.js has the mini-games.
import { Intern, PLACES, POSTS, ROLES, TRY_SECS } from './roles.js';
import { CREW, SETS, PHASE, PHASES, parse } from './staff.js';
import { makeMini } from './minis.js';
import * as V from './venue.js';
const { PI, abs, hypot, min, max, atan2, sin, cos } = Math, clamp = (v, a, b) => max(a, min(b, v));
const SPAWN = { locker: [-13, -30, PI], bowl: [V.TUNNEL.x, V.TUNNEL.z + 3, 0], press: [67.8, 53, -PI / 2], lot: [72.4, 52, PI / 2] };
const POSE = { rhythm: 'clap', talk: 'shout', match: 'ready', mash: 'flex', order: 'clipboard', count: 'clipboard', judge: 'crossed', sort: 'ready', spot: 'crossed', aim: 'ready', fill: 'tray', balance: 'tray', stop: 'ready', trace: 'clipboard', catch: 'ready', scrub: 'pole', dodge: 'ready' };
export const PAY = 150; // points per task for three stars
export const tasks = (who, length = 'all') => { const P = CREW[who].phases, l = []; for (const ph of PHASES) { if (!P || !P[ph] || !['all', 'quick', ph].includes(length)) continue; for (const b of length === 'quick' ? P[ph].slice(0, 1) : P[ph]) l.push({ ph, ...parse(b) }); } return l; };
export const starsFor = (pts, n) => clamp(Math.floor(pts / (n * PAY) * 3 + .02), 0, 3);

export class Shift extends Intern {
  init() { const o = this.a.shift; this.who = o.who; this.C = CREW[o.who]; this.list = tasks(o.who, o.length); this.i = -1; this.yaw = 0; this.log = []; this.done = []; this.runs = 0; this.hop = 0; this.has = false; this.lv = 'bowl'; this.mini = null; this.auto = false; this.ph = null; this.places = new Set(); for (const b of this.list) { if (b.kind === 'job') this.a.posts?.(b.place); else for (const p of (b.place || 'sideline').split('>')) this.places.add(p); } this.step1(); }
  get uses() { return this.ph === 'h1' || this.ph === 'h2'; } set uses(v) { /* follows the phase */ }
  get now() { return this.list[this.i] || this.list.at(-1); }
  get par() { return this.list.length * PAY; } get stars() { return starsFor(this.pts, this.list.length); } get post() { return null; }
  get goal() { const b = this.now; if (b.kind === 'job') return { ...POSTS[b.place], name: ROLES[b.place].name + ' spot' }; if (b.kind === 'bring') return PLACES[b.place.split('>')[this.has ? 1 : 0]]; return PLACES[b.place || 'sideline']; }
  next() {}
  step1() { // on to the next task, and into the next part of the day when this one is finished
    this.i++; this.has = false; this.mini = null; this.wait = 0; const b = this.list[this.i]; if (!b) { this.fin = true; this.a.finale?.(); return; } const g = this.goal;
    if (b.ph !== this.ph) { this.ph = b.ph; this.spawn(g); this.a.phase?.(b.ph, this.i === 0); }
    this.a.task?.(b, this.i);
  }
  spawn(g) { // start each part of the day on the right floor, a short walk from the first task
    let p = SPAWN[g.lv]; if (!p) { const u = V.unpath(g.x, g.z), o = { hall: 21, suite: 19.4, upper: 29.6 }[g.lv], t = u.t + 11 / V.around(o), q = V.path(t, o); p = [q[0], q[1], atan2(g.x - q[0], g.z - q[1])]; } this.lv = g.lv; Object.assign(this.me, { x: p[0], z: p[1], face: p[2], vx: 0, vz: 0 }); const w = V.wayTo(this.lv, this.me, g); this.me.face = this.yaw = atan2(w.x - p[0], w.z - p[1]); this.me.y = V.height(this.lv, p[0], p[1]); this.a.cut(); this.hop = .3;
  }
  steer() { // walk there on your own
    const m = this.me, g = this.goal, no = { mx: 0, mz: 0, press: {}, down: {} }; if (this.here(g, 1.9)) return no;
    if (g.lv !== this.lv) { if (this.gate && (this.lv === 'lot' || g.lv === 'lot')) return { ...no, press: { A: true } }; const d = V.door(this.lv, m, g); if (d.lift && this.lift) { const f = V.FLOORS, want = { lot: 'hall', locker: 'bowl' }[g.lv] || g.lv; if (want !== this.lv) return { ...no, press: { [f.indexOf(want) > f.indexOf(this.lv) ? 'A' : 'B']: true } }; } }
    const w = this.way, a = atan2(w.x - m.x, w.z - m.z) - this.yaw, e = atan2(sin(a), cos(a)); return { ...no, mx: clamp(-e * 2, -1, 1), mz: abs(e) < .6 ? 1 : .15, turbo: true };
  }
  tick(dt, i) {
    if (this.fin) { this.me.vx = this.me.vz = 0; return; } if (this.wait > 0) { this.me.vx = this.me.vz = 0; if ((this.wait -= dt) <= 0) this.step1(); return; }
    const M = this.mini; if (M) { this.me.vx = this.me.vz = 0; if (!this.me.ad) this.me.anim = POSE[M.key]; M.step(dt, i); for (const e of M.ev.splice(0)) this.sound(e); if (M.done) this.finish(M.score); return; }
    if (i.press.Y) { this.auto = !this.auto; i.press.Y = false; } if (this.auto) { if (hypot(i.mx, i.mz) > .45) this.auto = false; else if (this.here(this.goal, 1.9)) i = { ...i, mx: 0, mz: 0 }; else i = this.steer(); } super.tick(dt, i);
  }
  sound(e) { if (e.startsWith('beat')) { const n = +e.slice(4) || 0; if (['band', 'dj', 'singer'].includes(this.who)) this.a.brass(n % 6); this.a.drum(n % 2 ? 2 : 0); } else if (e === 'ok') { this.a.sfx('ok'); if (this.lv === 'bowl') this.a.excite(.45); } else if (e === 'no') this.a.sfx('int', .4); else this.a.sfx('ui', .5); }
  hand() { // at the right spot: start
    const b = this.now; if (b.kind === 'bring') { if (!this.has) { this.has = true; this.a.note('Picked up: ' + b.title.toLowerCase(), 1); this.a.sfx('ok'); this.t0 = this.t; return; } this.runs++; this.pose('celebrate', .8); this.finish(clamp(1.15 - (this.t - this.t0) / 110, .6, 1)); return; }
    if (b.kind === 'job') { this.a.help(b.place, TRY_SECS); return; } if (b.kind === 'play') { this.a.play(this.who); return; }
    const g = this.goal; this.mini = makeMini(b.kind, { ...SETS[b.set], rnd: () => this.a.rnd(), hard: { pre: 0, h1: .2, half: .3, h2: .5, post: .1 }[b.ph] }); this.me.vx = this.me.vz = 0; this.me.face = this.yaw; this.a.cut(); this.a.sfx('ui');
  }
  finish(q) { const b = this.now, n = Math.round(40 + 160 * q); b.score = q; this.mini = null; if (q < .25) { this.run = 0; this.bad++; } else { this.good++; this.run++; this.best = max(this.best, this.run); } this.pts += n; this.a.note(`${q > .85 ? 'Brilliant!' : q > .55 ? 'Good work' : q > .25 ? 'Done' : 'Rough one'}  +${n}`, q > .25); this.a.sfx(q > .55 ? 'ok' : 'ui'); if (q > .55) this.pose(this.C.pose === 'sigFirst' ? 'celebrate' : this.C.pose, 1.4); else this.pose('idle'); this.wait = 1.1; }
  helped(k, pts) { const q = clamp(pts / (ROLES[k].par * TRY_SECS / ROLES[k].secs), 0, 1); this.finish(q); return q; }
  played(q) { this.finish(q); }
  final() { if (this.fin || !this.uses || this.short) return; this.short = true; this.list = this.list.filter((b, j) => j <= this.i || b.ph === 'post'); if (this.wait <= 0) { this.list.splice(this.i, 1); this.i--; } this.mini = null; this.wait = .1; } // the match ended first: on to the last part of the day
  get way() { return V.wayTo(this.lv, this.me, this.goal); }
  buttons() {
    if (this.fin || this.wait > 0) return {}; if (this.mini) return this.mini.buttons(); const o = super.buttons(), b = this.now; delete o.Y; if (this.here(this.goal)) { o.A = b.kind === 'bring' ? this.has ? 'HAND IT OVER' : 'PICK UP' : b.kind === 'job' ? 'START' : b.kind === 'play' ? 'TAKE THE FIELD' : 'START'; delete o.B; } else o.Y = this.auto ? 'STOP' : 'AUTO WALK'; return o;
  }
  marks() {
    if (this.fin || this.mini || this.wait > 0) return []; const g = this.goal, b = this.now, d = { lv: this.lv, ...V.door(this.lv, this.me, g) }, w = V.wayTo(this.lv, this.me, g), tag = (p, t) => [{ id: 'go', x: p.x, y: V.height(this.lv, p.x, p.z) + 2.9, z: p.z, html: `<span class="mk far">${t}</span>` }];
    if (g.lv === this.lv) return tag(g, b.kind === 'bring' ? this.has ? b.title + ' here' : 'Get ' + b.title.toLowerCase() : b.title); return this.lv !== 'hall' && this.lv !== 'suite' || hypot(w.x - d.x, w.z - d.z) < 9 ? tag(d, d.lift ? 'Elevator' : d.gate ? this.lv === 'lot' ? 'Main gate' : 'Parking lot' : this.lv === 'bowl' && d.k === undefined ? 'Locker room' : this.lv === 'hall' ? 'To the field' : d.k !== undefined ? 'Concourse' : 'Tunnel') : [];
  }
  hint() { if (this.mini) return this.mini.hint(); if (this.fin || this.wait > 0) return ''; const b = this.now, g = this.goal; return `${b.title}${b.kind === 'bring' ? this.has ? ': deliver' : ': pick up' : ''} · ${g.name}${g.lv === this.lv ? '' : ', ' + V.LEVEL[g.lv].toLowerCase()}`; }
  get title() { return PHASE[this.ph]; }
}
