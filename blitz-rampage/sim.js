// Blitz Rampage rules, physics and AI. Pure logic: no DOM, no rendering, runs in Node for tests.
// The offence always attacks +z (own goal z=0, target goal z=100). x is sideline to sideline.
import { teams, LINEUP, OFF, DEF, HALF_W, formation, route, fits } from './data.js';
// Where the game is played. Short fields stay centred on z = 50, so turning the field round works the same everywhere.
export const VENUES = {
  open: { n: 'Open stadium', g0: 0, w: HALF_W, ez: 10, post: 3.08, bar: 3.33, punts: true, kicks: true },
  dome: { n: 'Dome', g0: 0, w: HALF_W, ez: 10, post: 3.08, bar: 3.33, punts: true, kicks: true, roof: true },
  arena: { n: 'Indoor arena', g0: 25, w: 14.6, ez: 8, post: 1.55, bar: 5, kicks: true, roof: true, walls: true, net: true, only: true },
  street: { n: 'Street lot', g0: 20, w: 19, ez: 7, post: 3.08, bar: 3.33, walls: true, cars: true, only: true },
  school: { n: 'School field', g0: 10, w: 20, ez: 10, post: 3.89, bar: 3.33, punts: true, kicks: true, only: true },
};
// The games on offer: field length and width in yards, players a side, yards for a first down and where each is played.
export const FORMATS = {
  sim: { n: 'Simulation', like: 'Full-size football', icon: '🏟️', len: 100, wide: '53⅓', w: HALF_W, size: 11, style: 'normal', toGo: 10, at: ['open', 'dome'] },
  street: { n: 'Street', like: 'Parking lot, no flags', icon: '🚧', len: 60, wide: '30', w: 15, size: 7, style: 'blitz', toGo: 20, at: ['street'], ez: 7 },
  arcade: { n: 'Arcade Blitz', like: 'Absurd hits, power-ups', icon: '💥', len: 100, wide: '53⅓', w: HALF_W, size: 7, style: 'blitz', toGo: 30, at: ['open', 'dome'] },
  arena: { n: 'Arena', like: 'Walls and rebound nets', icon: '🥅', len: 50, wide: '28⅓', w: 14.167, size: 8, style: 'normal', toGo: 10, at: ['arena'], ez: 8 },
  hs8: { n: 'High school 8-man', like: 'Friday night lights', icon: '🏫', len: 80, wide: '40', w: 20, size: 8, style: 'normal', toGo: 10, at: ['school', 'open', 'dome'] },
  hs6: { n: 'High school 6-man', like: '15 to go, kicks count double', icon: '🎒', len: 80, wide: '40', w: 20, size: 6, style: 'normal', toGo: 15, at: ['school', 'open', 'dome'], fg: 4, pat: [2, 1] },
  five: { n: '5-man', like: 'Small field, no kicking', icon: '✋', len: 50, wide: '25', w: 12.5, size: 5, style: 'normal', toGo: 10, at: ['school', 'open', 'dome'], ez: 7, rules: { kicks: false, punts: false } },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const PI = Math.PI, G = 10.7; // yards / s^2
export const BTN = ['A', 'B', 'X', 'Y', 'L', 'R'];
export const STATS = ['passAtt', 'passCmp', 'passYd', 'passTD', 'rush', 'rushYd', 'rec', 'recYd', 'TD', 'tackles', 'sacks', 'INT', 'fumble', 'FG', 'FGA', 'XP', 'XPA', 'punt', 'puntYd', 'retYd', 'first', 'turnovers'];
const blank = () => Object.fromEntries(STATS.map(k => [k, 0]));
export const MASS = { OL: 315, DL: 300, TE: 250, LB: 242, QB: 220, RB: 216, S: 205, WR: 194, CB: 190 }; // pounds; collisions run on momentum
const mass = p => MASS[p.info.role] || 210;
export const POWERS = { turbo: 'TURBO', giant: 'GIANT', hands: 'STICKY HANDS', freeze: 'FREEZE', hammer: 'HAMMER', shield: 'SHIELD' };
export const newInput = () => ({ mx: 0, mz: 0, turbo: false, down: {}, press: {}, rel: {} });

export const LADDER = [20, 25, 30, 35, 40, 43, 46, 49, 52, 54, 56, 58, 60, 62, 64]; // field goal distances, one step per kick
const STAGES = [[4, 120, 25, 3], [2, 90, 20, 3], [5, 105, 20, 2], [4, 90, 20, 2], [2, 60, 15, 1], [5, 75, 25, 1], [4, 60, 30, 1]]; // two-minute drill: deficit, seconds, own yard line, timeouts
const TAN = .9, COS2 = 1 / (1 + TAN * TAN), GUST = .44; // kick launch, crossbar height, half width of the uprights, wind strength
export const PARTY = { // captured dances and flips, with who joins in
  chicken: { lead: 'mc_chicken', len: 5.1, form: 'line' }, salsa: { lead: 'mc_salsa', len: 4.7, form: 'line' }, charleston: { lead: 'mc_charleston', len: 3, form: 'line' }, hops: { lead: 'mc_hops', len: 5.4, form: 'line', open: 'flex' }, happy: { lead: 'mc_happy', len: 4.8, form: 'ring' }, kazatsky: { lead: 'mc_kazatsky', len: 6, form: 'ring' }, breakdance: { lead: 'mc_breakdance', len: 4.2, form: 'ring', open: 'flex' }, backflip: { lead: 'mc_backflip', len: 1.4, form: 'ring' }, sideflip: { lead: 'mc_sideflip', len: 1.4, form: 'ring', open: 'flex' }, bowling: { lead: 'bowl', len: 2.4, form: 'pins', open: 'flex' } };
export class Sim {
  constructor(o) {
    this.venue = VENUES[o.venue] ? o.venue : 'open'; if (this.venue === 'street' && o.variant === 'kicks') this.venue = 'open'; const F = this.F = FORMATS[o.format] || null, base = VENUES[this.venue], V = this.V = F ? { ...base, g0: (100 - F.len) / 2, w: F.w, ez: F.ez || 10, ...F.rules } : base; this.format = F ? o.format : null; this.G0 = V.g0; this.G1 = 100 - V.g0; this.L = 100 - 2 * V.g0; this.EZ = V.ez; this.PZ = this.G1 + V.ez; this.W = V.w;
    this.mode = F ? F.size : { arena: 8, street: 7, school: 8 }[this.venue] || (o.mode === 11 ? 11 : 7); this.full = this.mode === 11; this.fgPts = F?.fg || 3; this.pat = F?.pat || [1, 2]; // points for kicking and for running the extra point
    this.team = [teams[o.home], teams[o.away]];
    this.difficulty = o.difficulty || 'Normal';
    this.style = o.style || F?.style || (this.mode === 7 ? 'blitz' : 'normal'); this.blitz = this.style === 'blitz'; this.powers = []; this.frozen = null; // blitz: 30 to go, power-ups, streaks and hits after the whistle
    this.toGo = o.toGo || (F && this.style === F.style ? F.toGo : this.blitz ? { arena: 15, street: 20, school: 20 }[this.venue] || (this.L < 70 ? 15 : this.L < 100 ? 20 : 30) : F?.size === 6 ? 15 : 10);
    this.quarterLen = (o.minutes || 2) * 60;
    this.variant = o.variant || (o.practice ? 'practice' : 'match'); // match | drill | kicks | tug | practice
    this.practice = this.variant === 'practice'; this.lesson = this.practice ? o.lesson || 'Offense' : null; this.spot = o.spot || 30; this.stageNo = Math.max(1, o.stage || 1);
    this.kickoffs = o.kickoffs !== false && this.V.kicks;
    this.auto = !!o.auto;
    this.wind = this.V.roof ? 0 : o.wind || 0;
    this.slick = this.V.roof ? 0 : o.slick || 0; // 0 dry .. 1 snow
    this.seed = (o.seed ?? Math.random() * 2 ** 31) | 0;
    this.users = [];
    this.events = [];
    this.time = 0;
    this.players = [];
    for (let side = 0; side < 2; side++) {
      const l = LINEUP[this.mode];
      for (const slot of [...l.off, ...l.def]) {
        const info = this.team[side].roster.find(r => r.slot === slot);
        this.players.push({ info, side, slot, unit: l.off.includes(slot) ? 'off' : 'def', x: 0, z: 0, vx: 0, vz: 0, face: 0, on: false, anim: 'idle', at: 0, ad: 0, stam: 100 });
      }
    }
    this.g = o.game || {
      scores: [0, 0], quarters: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], q: 1, clock: this.quarterLen, pos: 0, yard: this.own(25), down: 1, marker: this.own(25) + this.toGo,
      fire: [0, 0], onFire: [false, false], stats: [blank(), blank()], indiv: [0, 1].map(() => teams[0].roster.map(blank)), plays: 0, conversion: false, over: false, opening: 0, last: '',
    };
    this.call = [{ play: 0, flip: false, ready: false }, { play: 0, flip: false, ready: false }];
    this.ball = { x: 0, y: .16, z: 25, spin: 0 };
    this.phase = 'idle';
    this.off = []; this.def = [];
  }
  rnd(a = 0, b = 1) { this.seed = (this.seed + 0x6D2B79F5) | 0; let t = Math.imul(this.seed ^ this.seed >>> 15, 1 | this.seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return a + ((t ^ t >>> 14) >>> 0) / 4294967296 * (b - a); }
  own(n) { return this.V.g0 ? Math.round(this.G0 + n * (this.L >= 80 ? this.L / 100 : .32)) : n; } // a spot this deep in your own end, on any size of field
  zone(y) { return this.V.g0 ? Math.round(this.G0 + y * this.L / 100) : y; }
  fgd(y = this.g.yard) { return Math.round(this.PZ + 7 - y); } // field goal distance from a line of scrimmage
  wx(x) { const a = Math.abs(x); return this.W === HALF_W || a <= 4.6 ? x : Math.sign(x) * (4.6 + (a - 4.6) * (this.W - 4.6) / (HALF_W - 4.6)); } // squeeze a formation on to a narrow field
  gauss() { return (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.73; }
  pick(a) { return a[Math.floor(this.rnd() * a.length)]; }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  say(title, sub = '', big = false) { this.emit('say', { title, sub, big }); }
  stat(side, p, k, n = 1) { this.g.stats[side][k] += n; if (p) this.g.indiv[side][p.info.id][k] += n; }

  // ---------- users ----------
  setUsers(list) { // [{id, team}] keeps input objects for users that stay
    this.users = list.map(u => { const o = this.users.find(x => x.id === u.id); return o ? Object.assign(o, { team: u.team }) : { id: u.id, team: u.team, p: null, in: newInput(), idle: 9 }; });
    if (this.off.length && this.phase !== 'idle') this.assignUsers();
  }
  human(side) { return this.users.some(u => u.team === side); }
  userOf(p) { return p ? this.users.find(u => u.p === p) : null; }
  assignUsers() {
    for (const u of this.users) u.p = null;
    const g = this.g;
    for (const side of [0, 1]) {
      const us = this.users.filter(u => u.team === side), o = side === g.pos;
      const order = this.kind === 'return' ? (o ? ['R', 'X', 'Z', 'Y'] : ['ML', 'FS', 'WL', 'LC']) : o ? ['QB', 'X', 'Z', 'R'] : ['ML', 'FS', 'WL', 'LC'];
      us.forEach((u, i) => { u.p = (o ? this.off : this.def).find(p => p.slot === order[i]) || null; });
    }
  }
  give(p) { // the ball reached p: the user who drives that team's ball follows it
    const prev = this.carrier; this.carrier = p;
    if (!p || this.userOf(p)) return;
    const us = this.users.filter(u => u.team === p.side);
    const u = us.find(u => u.p === prev || u.p === this.passer || u.p === this.target) || us.sort((a, b) => (a.p ? dist(a.p, p) : 99) - (b.p ? dist(b.p, p) : 99))[0];
    if (u) u.p = p;
  }
  switchTo(u, target) {
    const list = this.def.includes(u.p) || u.p?.side !== this.g.pos ? this.def : this.off;
    const c = list.filter(p => p.on && !this.isDown(p) && !this.userOf(p)).sort((a, b) => dist(a, target) - dist(b, target));
    if (c[0]) { u.p = c[0]; u.idle = 0; this.emit('switch', { u: u.id }); }
  }

  // ---------- helpers ----------
  anim(p, name, d = 0) { if (name === 'fall') { p.fk = p.nfk || null; p.nfk = null; } p.anim = name; p.at = 0; p.ad = d; }
  isDown(p) { return p.anim === 'fall' || p.anim === 'divecatch' || p.anim === 'getup'; }
  acting(p) { return p.ad > 0 && p.at < p.ad; }
  maxSpeed(p) {
    let s = 7.1 + (p.info.speed - 75) * .052;
    if (!this.human(p.side)) s *= this.difficulty === 'Easy' ? .92 : this.difficulty === 'Hard' ? 1.035 : .985;
    if (this.g.onFire[p.side]) s *= 1.05; if (p.pow) s *= p.pow === 'turbo' ? 1.22 : p.pow === 'giant' ? .98 : 1; if (this.frozen && this.frozen.side === p.side && this.frozen.until > this.time) s *= .42;
    return s * (1 - this.slick * .06);
  }
  steer(p, dx, dz, speed, dt, acc = 24) { // accelerate velocity towards a heading
    const l = Math.hypot(dx, dz), k = l > 1e-4 ? speed / l : 0;
    let ax = dx * k - p.vx, az = dz * k - p.vz; const al = Math.hypot(ax, az), m = acc * (1.42 - .6 * clamp(Math.hypot(p.vx, p.vz) / 8, 0, 1)) * (1 - this.slick * .3) * (1.1 - mass(p) / 2200) * dt;
    if (al > m) { ax *= m / al; az *= m / al; }
    p.vx += ax; p.vz += az;
  }
  goTo(p, x, z, speed, dt, arrive = 1.1) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); this.steer(p, dx, dz, speed * clamp(d / arrive, 0, 1), dt); return d; }
  near(list, p, f) { let b = null, bd = 1e9; for (const q of list) { if (!q.on || q === p || (f && !f(q))) continue; const d = dist(q, p); if (d < bd) { bd = d; b = q; } } return b; }

  // ---------- flow ----------
  start() {
    if (this.variant === 'drill') { this.startDrill(); return; } if (this.variant === 'tug') { this.tug = { spot: 50, target: 3, pulls: 0 }; this.g.pos = this.g.opening = 0; this.tugPlay(); return; }
    if (this.variant === 'kicks' || this.lesson === 'Kicking') { this.startKicks(); return; }
    this.startMatch();
  }
  startMatch() { this.g.pos = 0; if (this.practice || !this.kickoffs) this.nextPlay(); else { this.g.pos = 1; this.startKick('kickoff'); } }
  begin(side, yard) { const g = this.g; g.pos = side; g.yard = clamp(Math.round(yard), this.G0 + 1, this.G1 - 1); g.down = 1; g.marker = Math.min(this.G1, g.yard + this.toGo); }
  nextPlay() {
    const g = this.g;
    if (this.practice) { g.pos = this.lesson === 'Defense' ? 1 : 0; this.begin(g.pos, this.zone(this.spot)); g.clock = this.quarterLen; }
    this.phase = 'call'; this.t = 0; this.kind = 'scrimmage';
    for (const s of [0, 1]) this.call[s] = { play: this.aiCall(s), flip: this.rnd() < .5, ready: (!this.human(s) || this.auto) && s !== this.coach };
    for (const s of [0, 1]) if (this.human(s) && !this.auto) this.call[s].flip = false;
    this.lineUp(); this.emit('call');
    if (this.call[0].ready && this.call[1].ready) this.toLine();
  }
  // ---------- two-minute drill: one drive to take the lead ----------
  startDrill() { const g = this.g, [down, secs, yard, tos] = STAGES[Math.min(this.stageNo, STAGES.length) - 1]; g.q = 4; g.clock = Math.max(45, secs - Math.max(0, this.stageNo - STAGES.length) * 5); g.scores = [20 - down, 20]; g.quarters[2] = [...g.scores]; this.timeouts = tos; this.clockRun = false; this.begin(0, this.zone(yard)); this.say('DOWN ' + down, down <= 2 && this.V.kicks ? 'A field goal wins it' : 'You need a touchdown', true); this.nextPlay(); }
  runClock(dt) { if (this.variant !== 'drill' || !this.clockRun || this.hold || !['call', 'pre', 'dead'].includes(this.phase)) return; const g = this.g; g.clock = Math.max(0, g.clock - dt); if (!g.clock && this.phase !== 'dead') this.close(false, 'Time ran out'); }
  canTimeout(side) { return this.variant === 'drill' && side === this.g.pos && this.timeouts > 0 && this.clockRun && ['call', 'pre', 'dead'].includes(this.phase) && this.g.clock > 0; }
  timeout(side) { if (!this.canTimeout(side)) return; this.timeouts--; this.clockRun = false; this.say('TIMEOUT', this.timeouts + ' left'); this.emit('clock'); }
  spike() { this.clockRun = false; this.anim(this.qb, 'spike', .7); this.result = { kind: 'incomplete', spot: this.g.yard }; this.say('SPIKED', 'Clock stopped'); this.whistle(.9); }
  close(win, why, side = win ? 0 : 1) { this.outcome = { win, why, side }; this.finish(); }
  afterDrill(r) {
    const g = this.g; if (r.kind === 'td') { this.close(g.scores[0] > g.scores[1], r.side ? 'The defense took it back for a score' : 'Touchdown with ' + clock(g.clock) + ' left'); return; }
    if (r.kind === 'safety') { this.close(false, 'Tackled in your own end zone'); return; } if (r.kind === 'turnover') { this.close(false, 'Turnover'); return; }
    if (r.kind === 'gain') g.yard = clamp(Math.round(r.spot), this.G0 + 1, this.G1 - 1);
    if (r.kind === 'gain' && r.spot >= g.marker) { g.down = 1; g.marker = Math.min(this.G1, g.yard + this.toGo); this.stat(0, null, 'first'); this.say('FIRST DOWN', this.team[0].abbr); this.emit('first'); } else if (++g.down > 4) { this.close(false, 'Turnover on downs'); return; }
    if (g.clock <= 0) { this.close(false, 'Time ran out'); return; } if (g.down === 4 && !this.human(0) && this.canKick(0, true) && this.fgd() <= 55) { this.startKick('fg'); return; } this.nextPlay();
  }
  // ---------- tug of war: one play each from a shared spot ----------
  tugPlay() { const g = this.g; this.begin(g.pos, g.pos ? 100 - this.tug.spot : this.tug.spot); g.marker = this.G1; this.nextPlay(); }
  tugAt() { const g = this.g, z = this.phase === 'live' && this.carrier ? this.carrier.z : this.phase === 'dead' && this.result ? this.result.kind === 'td' ? this.result.side === g.pos ? this.G1 : this.G0 : this.result.spot ?? g.yard : g.yard; return clamp(((g.pos ? 100 - z : z) - this.G0) / this.L * 100, 0, 100); } // home team's view
  afterTug(r) {
    const g = this.g, T = this.tug; T.pulls++; const win = r.kind === 'td' ? r.side : r.kind === 'safety' ? 1 - g.pos : -1;
    if (win >= 0) { if (g.scores[win] >= T.target) { this.close(win === 0, 'Won ' + g.scores[win] + ' of ' + (g.scores[0] + g.scores[1]) + ' rounds in ' + T.pulls + ' plays', win); return; } T.spot = 50; g.pos = 1 - win; this.say('BACK TO MIDFIELD', g.scores.join(' – ')); this.tugPlay(); return; }
    if (r.kind === 'gain' || r.kind === 'turnover') { const z = clamp(Math.round(r.spot), this.G0 + 1, this.G1 - 1); T.spot = g.pos ? 100 - z : z; } g.pos = 1 - g.pos; this.tugPlay();
  }
  // ---------- field goal challenge and kicking practice ----------
  startKicks() { this.ks = [0, 1].map(() => ({ n: 0, miss: 0, made: 0, run: 0, long: 0 })); this.duel = !this.practice && this.human(0) && this.human(1); this.pk = { d: 35, x: 0 }; this.g.pos = this.human(0) || !this.human(1) ? 0 : 1; if (this.practice) this.wind = 0; this.nextKick(); }
  nextKick() {
    const g = this.g, k = this.ks[g.pos]; let d, x; if (this.practice) { d = this.pk.d; x = this.pk.x; } else { const n = k.n; d = LADDER[Math.min(n, LADDER.length - 1)]; if (!this.duel || g.pos === 0) { x = n < 2 ? 0 : this.rnd(-1, 1) * Math.min(6.2, 1.5 + n * .8); this.wind = n < 1 || this.V.roof ? 0 : (this.rnd() < .5 ? -1 : 1) * this.rnd(.35, 1) * Math.min(2.3, .5 + n * .2); this.hash = x; } else x = this.hash; }
    d = Math.min(d, this.V.net ? 55 : 99); g.yard = this.PZ + 7 - d; g.down = 1; g.marker = this.G1; this.startKick('fg', x);
  }
  afterKicks(good) {
    const g = this.g, side = g.pos, k = this.ks[side], d = this.fgd(); if (this.practice) { this.nextKick(); return; }
    k.n++; if (good) { k.made++; k.run++; k.long = Math.max(k.long, d); const p = 3 + (d >= 50 ? 2 : 0) + (Math.abs(this.kick.cx) < .7 ? 1 : 0); this.score(side, p); this.lastPts = p; } else { k.miss++; k.run = 0; }
    if (this.duel) { if (side === 1 && this.ks.some(q => q.miss >= 3)) { const [a, b] = this.ks, w = a.miss >= 3 && b.miss >= 3 ? Math.sign(g.scores[0] - g.scores[1]) : a.miss >= 3 ? -1 : 1; this.outcome = { win: w > 0, tie: !w, side: w > 0 ? 0 : 1, why: 'Longest: ' + a.long + ' and ' + b.long + ' yards' }; this.finish(); return; } g.pos = 1 - side; }
    else if (k.miss >= 3) { this.outcome = { win: true, side, why: k.made + ' made, longest ' + k.long + ' yards' }; this.finish(); return; }
    this.nextKick();
  }
  aiCall(side) {
    const g = this.g, o = side === g.pos, need = g.marker - g.yard;
    if (o) {
      const late = g.q >= 4 && g.clock < 40 && g.scores[side] < g.scores[1 - side];
      const w = OFF.map(p => p.n === 'Hail Mary' ? (late || need > 24 && this.mode === 11 ? 2 : .1) * +fits(p, this.mode) : !fits(p, this.mode) ? 0 : p.type === 'run' ? (need < 5 ? 2.2 : need > 14 && g.down > 2 ? .2 : 1) : p.type === 'option' ? (need > 18 && g.down > 2 ? .4 : 1.1) : (need > 8 ? 1.7 : 1) * (late ? 2 : 1));
      let r = this.rnd() * w.reduce((a, b) => a + b); return Math.max(0, w.findIndex(v => (r -= v) <= 0));
    }
    const n = g.yard > this.G1 - 7 ? [11, 11, 0, 3] : need > 20 && g.down > 2 ? [4, 5, 6, 7, 0] : need < 4 ? [0, 8, 11, 3, 1] : [0, 1, 2, 3, 4, 5, 5, 4, 6, 8, 9, 10];
    return this.pick(n);
  }
  choose(side, i, flip) {
    if (this.phase !== 'call' && this.phase !== 'pre') return;
    Object.assign(this.call[side], { play: i, ready: true }); if (flip !== undefined) this.call[side].flip = flip;
    this.lineUp();
    if (this.phase === 'call' && this.call[0].ready && this.call[1].ready) this.toLine();
  }
  audible(side) { if (this.phase === 'pre') { this.phase = 'call'; this.call[side].ready = false; this.emit('call'); } }
  flip(side) { if (this.phase === 'pre' || this.phase === 'call') { this.call[side].flip = !this.call[side].flip; this.lineUp(); this.emit('flip'); } }
  toLine() { this.phase = 'pre'; this.t = 0; this.snapAt = this.rnd(1.3, 2.4); this.emit('pre'); }
  setPlayers() {
    const g = this.g;
    this.off = this.players.filter(p => p.side === g.pos && p.unit === 'off'); this.def = this.players.filter(p => p.side !== g.pos && p.unit === 'def');
    if (this.lesson === 'Routes') this.def = []; // air raid: no defence on the field
    for (const p of this.players) p.on = false;
    for (const p of [...this.off, ...this.def]) Object.assign(p, { on: true, vx: 0, vz: 0, eng: null, target: null, asn: null, wp: 0, path: null, beaten: 0, evade: 0, stumble: 0, stam: 100, tip: 0, read: false, react: 0, fired: false, stumbleT: 0, tackleCd: 0 });
    Object.assign(this, { carrier: null, passer: null, target: null, flight: null, loose: null, live: 0, passUsed: false, mesh: null, handed: false, decided: null, result: null, crossed: false, charge: null, lastCarrier: null, tackler: null, turned: false, runner: false, caughtAt: null, away: false, fancy: false, big: false });
  }
  // ---------- blitz extras ----------
  dropPowers() {
    this.powers = []; this.frozen = null; this.lateRun = null; this.lateHits = 0; for (const p of this.players) p.pow = null; const g = this.g; if (!this.blitz || g.conversion || g.yard > this.G1 - 10 || this.rnd() < .2) return;
    const n = this.rnd() < .45 ? 2 : 1, ks = Object.keys(POWERS), a = this.pick(ks); for (let i = 0; i < n; i++) this.powers.push({ k: i ? this.pick(ks.filter(k => k !== a)) : a, x: (i ? -1 : 1) * this.side0() * this.wx(this.rnd(2, 17)), z: Math.min(this.G1 - 2, g.yard + this.rnd(4, 9) + i * this.rnd(6, 13)) });
  }
  side0() { return this.powSide ??= this.rnd() < .5 ? 1 : -1, this.powSide *= -1; }
  grabPowers() {
    if (!this.powers.length) return; for (const p of [...this.off, ...this.def]) { if (this.isDown(p) || p.eng || p.pow || ['OL', 'DL'].includes(p.info.role) || p.side !== this.g.pos && !this.userOf(p) && p !== this.carrier) continue; const i = this.powers.findIndex(q => Math.hypot(q.x - p.x, q.z - p.z) < (this.userOf(p) ? 1.6 : 1.15)); if (i < 0) continue;
      const q = this.powers.splice(i, 1)[0]; if (q.k === 'freeze') this.frozen = { side: 1 - p.side, until: this.time + 3 }; else p.pow = q.k; p.stam = 100; this.say(POWERS[q.k] + '!', p.info.name); this.emit('power', { k: q.k, x: q.x, z: q.z, name: p.info.name, side: p.side, u: this.userOf(p)?.id }); }
  }
  lateStep(dt) { // the whistle has gone, nobody cares
    const all = [...this.off, ...this.def], foe = p => this.near(all, p, q => q.side !== p.side && q.lateAt === undefined), go = p => { const v = foe(p); if (!v || this.acting(p) || this.isDown(p)) return; const d = Math.max(.01, dist(v, p)); if (d < 7) p.face = Math.atan2(v.x - p.x, v.z - p.z); this.anim(p, this.isDown(v) ? 'elbow' : this.pick(['dropkick', 'dive', 'blastT']), .75); const s = Math.min(12, 5 + d * 1.6); p.vx = Math.sin(p.face) * s; p.vz = Math.cos(p.face) * s; p.late = true; this.emit('lunge'); };
    for (const u of this.users) { const p = u.p, i = u.in; if (!p || !p.on) continue; if (i.press.B) { const t = all.filter(q => q.side === u.team && q !== p && !this.isDown(q) && !this.userOf(q)).sort((a, b) => dist(a, foe(a) || a) - dist(b, foe(b) || b))[0]; if (t) u.p = t; continue; } if (p.anim === 'fall' && p.at > .7 && p.lateAt === undefined) this.anim(p, 'getup', .4); if (this.isDown(p) || p.late) continue; if (i.press.A) go(p); else if (Math.hypot(i.mx, i.mz) > .15) { p.eng = null; p.mood = null; if (['celebrate', 'dejected', 'flex', 'spike', 'clap', 'bowl'].includes(p.anim) || p.anim.startsWith('mc_')) this.anim(p, 'run'); this.steer(p, i.mx, i.mz, this.maxSpeed(p) * (i.turbo ? 1.25 : 1), dt); p.moving = this.time; } }
    if (this.lateRun === null) { const c = all.filter(p => !this.userOf(p) && !this.isDown(p) && foe(p) && dist(foe(p), p) < 7).sort((a, b) => dist(a, foe(a)) - dist(b, foe(b))); this.lateRun = this.t > .45 ? c.length && this.rnd() < .5 ? c[Math.floor(this.rnd() * Math.min(3, c.length))] : false : null; }
    if (this.lateRun && !this.lateRun.late && this.t > .6 && !this.userOf(this.lateRun)) { go(this.lateRun); this.lateRun = false; }
    for (const p of all) { if (!p.late) continue; if (!this.acting(p)) { p.late = false; continue; } const v = all.find(q => q.side !== p.side && q.lateAt === undefined && dist(q, p) < 1.3); if (v) this.lateHit(p, v); }
  }
  lateHit(d, v) {
    const flat = this.isDown(v), dx = v.x - d.x, dz = v.z - d.z, l = Math.max(.2, Math.hypot(dx, dz)), s = flat ? 2 : this.rnd(6, 10); d.late = false; v.lateAt = this.time; v.eng = null; v.late = false; v.fallDir = Math.cos(d.face - v.face) > 0 ? 1 : -1; v.roll = this.rnd() < .5 ? -1 : 1; v.nfk = flat ? 'bounce' : this.pick(['launch', 'heli', 'launch', 'flip', 'blast']); this.anim(v, 'fall', 9); v.vx = dx / l * s; v.vz = dz / l * s; d.vx *= .4; d.vz *= .4;
    this.lateHits++; this.deadFor = Math.min(5.2, Math.max(this.deadFor, this.t + 1.5)); this.emit('late', { x: v.x, z: v.z, by: d.info.name, name: v.info.name, kind: v.fk, u: [this.userOf(v)?.id, this.userOf(d)?.id] }); this.say(this.pick(flat ? ['PILE ON!', 'STAY DOWN!', 'ELBOW DROP!'] : ['LATE HIT!', 'LAUNCHED!', 'FLATTENED!', 'NO FLAGS!', 'GOODNIGHT!']), d.info.name, true);
  }
  lineUp() {
    const g = this.g, z0 = g.yard, o = this.call[g.pos], d = this.call[1 - g.pos];
    const keepReady = this.phase; this.setPlayers(); this.phase = keepReady;
    if (!fits(OFF[o.play], this.mode)) o.play = 0; // a play that needs somebody this team does not have
    const play = this.play = OFF[o.play], df = this.dplay = DEF[d.play], f = formation(play.form, this.mode, o.flip), m = o.flip ? -1 : 1;
    this.mir = m;
    this.keyRead = null;
    const meshSlot = !this.full && play.mesh7 || play.mesh;
    for (const p of this.off) {
      let [x, z] = f[p.slot]; x = this.wx(x); 
      const motion = this.V.net && p.slot === 'Y' && Math.abs(x) > 6 && play.routes?.Y && play.routes.Y !== 'block'; if (motion) z = -6.5; p.motion = motion;
      this.place(p, x, Math.max(z0 + z, this.G0 - this.EZ + 1), 0);
      p.home = { x: p.x, z: p.z };
      this.anim(p, p.info.role === 'OL' ? 'stance' : p.slot === 'QB' ? 'under' : p.slot === 'R' || p.slot === 'T' ? 'ready' : 'split');
      const r = play.routes?.[p.slot];
      if (r && r !== 'block') p.path = route(r, x || m).map(([a, b]) => ({ x: clamp(x + a * (this.V.g0 ? this.W / HALF_W : 1), -this.W + 1.2, this.W - 1.2), z: clamp(z0 + (motion ? -1.6 : z) + b, this.G0 - this.EZ + 2, this.PZ - (this.V.net ? 1.6 : 3)) }));
      p.job = r && r !== 'block' ? 'route' : 'block';
    }
    const abs = pts => pts.map(([a, b]) => ({ x: clamp(this.wx(a * m), -this.W + 1, this.W - 1), z: z0 + b }));
    const S = s => this.off.find(p => p.slot === s), qb = this.qb = S('QB');
    qb.job = 'qb'; this.giver = null; this.pitchMan = null;
    if (play.type === 'run') { const c = play.qb ? qb : S('R'); c.job = 'carry'; c.path = abs(play.path); this.runBack = c; }
    if (play.type === 'option') {
      if (play.hbpass) { const c = this.runBack = S('R'); c.job = 'carry'; c.path = abs(play.path); }
      else {
        this.runBack = null;
        if (play.mesh) { this.giver = S(meshSlot); this.giver.job = 'mesh'; this.giver.path = abs(play.give); }
        if (play.pitch) { this.pitchMan = S(play.pitch); this.pitchMan.job = 'pitch'; }
        qb.path = abs(play.keep);
      }
    }
    this.targets = this.off.filter(p => p.job === 'route').sort((a, b) => ['X', 'Y', 'T', 'Z', 'R'].indexOf(a.slot) - ['X', 'Y', 'T', 'Z', 'R'].indexOf(b.slot));
    if (this.def.length) this.setDefense(df, z0);
    if (play.mesh || play.pitch) { // the unblocked defender the option attacks
      const side = play.rpo ? 0 : m, cand = this.def.filter(p => play.rpo ? p.info.role === 'LB' : ['LE', 'RE', 'WL', 'SL'].includes(p.slot) && (!this.full || p.info.role === 'DL'));
      this.keyRead = cand.sort((a, b) => play.rpo ? Math.abs(a.x - 2) - Math.abs(b.x - 2) : b.x * side - a.x * side)[0] || null;
      if (this.keyRead) this.keyRead.read = true;
    }
    this.ball = { x: 0, y: .16, z: z0, spin: 0 }; for (const p of this.players) { p.late = false; p.lateAt = undefined; } this.dropPowers(); this.assignUsers();
  }
  place(p, x, z, face) { p.x = clamp(x, -this.W + .5, this.W - .5); p.z = clamp(z, this.G0 - this.EZ + .5, this.PZ - .5); p.face = face; p.vx = p.vz = 0; }
  setDefense(df, z0) {
    const D = this.def, by = s => D.find(p => p.slot === s), big = this.mode === 11, el = this.off.filter(p => ['X', 'Z', 'Y', 'T', 'R'].includes(p.slot));
    const deepZ = Math.min(df.soft ? 24 : 14, Math.max(4, this.PZ - 3 - z0)), t = df.tight ? .6 : 1;
    const pos = big ? { LE: [-3.9, 1], DT: [-1.2, .9], NT: [1.2, .9], RE: [3.9, 1], WL: [-5 * t, 4.4 * t], ML: [0, 4.6 * t], SL: [5 * t, 4.4 * t], FS: [-6, deepZ], SS: [7, df.tight ? 4 : 9] }
      : { LE: [this.mode === 8 ? -2.6 : -1.7, 1], RE: [this.mode === 8 ? 2.6 : 1.7, 1], NT: [0, .9], DT: [0, .9], ML: [this.mode === 5 ? 0 : 2.4, 4.6 * t], WL: [-2.8, 4.6 * t], FS: [0, df.tight ? 5 : deepZ] };
    const X = this.off.find(p => p.slot === 'X'), Z = this.off.find(p => p.slot === 'Z'), [lw, rw] = X.x < Z.x ? [X, Z] : [Z, X], cz = df.press ? 1.6 : df.soft ? 9 : df.tight ? 2.5 : 5.5;
    pos.LC = [lw.x + .8, cz]; pos.RC = [rw.x - .8, cz];
    for (const p of D) { this.place(p, pos[p.slot][0], z0 + pos[p.slot][1], Math.PI); p.asn = null; this.anim(p, p.info.role === 'DL' ? 'stance' : 'ready'); }
    const dl = D.filter(p => p.info.role === 'DL'); dl.forEach(p => p.asn = { k: 'rush', gap: p.x });
    const lb = D.filter(p => p.info.role === 'LB'), order = df.from === 'out' ? [...lb].sort((a, b) => Math.abs(b.x) - Math.abs(a.x)) : [...lb].sort((a, b) => Math.abs(a.x) - Math.abs(b.x));
    order.slice(0, Math.min(df.blitz, big ? 3 : 2)).forEach(p => { p.asn = { k: 'rush', gap: p.x * (df.from === 'out' ? 1.6 : .5), blitz: true }; p.z -= 1.4; });
    if (df.blitz === 3 && big) { const s = by('SS'); s.asn = { k: 'rush', gap: 5, blitz: true }; s.z -= 4; }
    let free = D.filter(p => !p.asn);
    if (df.spy) { const s = free.find(p => p.slot === 'ML'); if (s) s.asn = { k: 'spy' }; free = D.filter(p => !p.asn); }
    if (df.man) {
      const fs = by('FS'); if (df.deep && !fs.asn && (big || free.length > el.length)) fs.asn = { k: 'zone', x: 0, z: z0 + 17, deep: true };
      free = D.filter(p => !p.asn);
      const want = [...el].sort((a, b) => Math.abs(b.x) - Math.abs(a.x));
      for (const r of want) {
        const c = free.sort((a, b) => dist(a, r) - (b.info.role === 'CB' ? 6 : 0) + (a.info.role === 'CB' ? -6 : 0) - dist(b, r))[0]; if (!c) break;
        c.asn = { k: 'man', r }; free = free.filter(p => p !== c);
        if (c.info.role !== 'LB' && Math.abs(r.x) > 6) this.place(c, r.x + (r.x < 0 ? .7 : -.7), z0 + (df.press ? 1.6 : 5.5), Math.PI);
      }
    }
    free = D.filter(p => !p.asn);
    const rank = p => ({ FS: 0, SS: 1, LC: 2, RC: 2 }[p.slot] ?? 5), deep = Math.min(df.man ? 0 : df.deep, free.length);
    const dz = [...free].sort((a, b) => rank(a) - rank(b)).slice(0, deep).sort((a, b) => a.x - b.x);
    dz.forEach((p, i) => { const x = deep === 1 ? 0 : this.wx(lerp(-16.5, 16.5, i / (deep - 1))); p.asn = { k: 'zone', x, z: z0 + (df.soft ? 24 : 15), deep: true }; });
    const under = free.filter(p => !dz.includes(p)).sort((a, b) => a.x - b.x);
    under.forEach((p, i) => { const n = under.length, x = n === 1 ? 0 : this.wx(lerp(n > 3 ? -18 : -11, n > 3 ? 18 : 11, i / (n - 1))); p.asn = { k: 'zone', x: df.tight ? x * .5 : x, z: z0 + (df.tight ? 3 : 7) }; });
  }
  snap() {
    if (this.phase !== 'pre') return;
    const play = this.play; this.phase = 'live'; this.live = 0; this.startYard = this.g.yard; this.runner = false;
    for (const u of this.users) u.early = null; this.passer = play.hbpass ? this.runBack : this.qb; this.carrier = this.qb;
    this.fly('snap', { x: 0, y: .3, z: this.g.yard - .6 }, this.qb, .28);
    for (const p of [...this.off, ...this.def]) { p.react = p.side === this.g.pos ? 0 : this.rnd(.08, .24); this.anim(p, 'run'); if (p.motion) p.vz = this.maxSpeed(p) * .9; }
    this.assignBlocks();
    const k = this.keyRead; if (k) { k.crash = this.rnd() < .5; k.asn = { k: 'read' }; }
    this.clockRun = true; this.emit('snap');
  }
  assignBlocks() {
    const taken = new Set(), run = this.play.type !== 'pass', px = this.play.type === 'run' ? this.runBack?.path.at(-1).x ?? 0 : 0;
    const bl = this.off.filter(p => p.job === 'block').sort((a, b) => (a.info.role === 'OL' ? 0 : 1) - (b.info.role === 'OL' ? 0 : 1) || Math.abs(a.x) - Math.abs(b.x));
    const pull = bl.find(p => p.slot === this.play.pull);
    for (const p of bl) {
      const c = this.def.filter(d => !taken.has(d) && !d.read).sort((a, b) => cost(p, a) - cost(p, b))[0];
      if (c) { p.target = c; taken.add(c); }
      if (p === pull) { p.pullX = px; p.target = null; if (c) taken.delete(c); }
    }
    function cost(p, d) { return dist(p, d) + (d.info.role === 'DL' || d.asn?.blitz ? -3 : run ? 0 : 6) + (run ? Math.abs(d.x - px) * .12 : 0); }
  }

  // ---------- ball ----------
  fly(kind, from, to, dur, o = {}) { this.flight = { kind, from: { ...from }, to: { x: to.x, y: to.y ?? 1.2, z: to.z }, r: o.r ?? (to.info ? to : null), t: 0, dur, arc: o.arc ?? .15, tried: new Set(), ...o }; }
  canPass(p = this.carrier) { return this.phase === 'live' && this.kind === 'scrimmage' && p && p === this.passer && p === this.carrier && !this.passUsed && !this.flight && !this.turned && !this.crossed && this.targets.length > 0 && !(this.play.mesh && this.decided === null) || (this.play?.rpo && this.phase === 'live' && p === this.carrier && p === this.passer && !this.flight && !this.passUsed && !this.crossed && this.decided !== 'give'); }
  predict(r, T) { // follow the route for T seconds
    if (this.userOf(r) && this.userOf(r).idle < .3 || !r.path || r.wp >= r.path.length) return { x: r.x + r.vx * T * .8, z: r.z + r.vz * T * .8 };
    let x = r.x, z = r.z, w = r.wp, left = this.maxSpeed(r) * .97 * T; const sp = Math.hypot(r.vx, r.vz); left -= Math.max(0, this.maxSpeed(r) - sp) * .18;
    while (left > 0 && w < r.path.length) { const p = r.path[w], d = Math.hypot(p.x - x, p.z - z); if (d > left) { x += (p.x - x) / d * left; z += (p.z - z) / d * left; left = 0; } else { x = p.x; z = p.z; left -= d; w++; } }
    return { x, z };
  }
  throwTo(r, power = 'touch', lead = null) {
    const p = this.carrier; if (!r || !p || this.passUsed) return;
    const v = power === 'bullet' ? 33 : power === 'lob' ? 18.5 : 25; let T = dist(p, r) / v, a;
    for (let i = 0; i < 4; i++) { a = this.predict(r, T); T = Math.max(.28, Math.hypot(a.x - p.x, a.z - p.z) / v); }
    if (lead) { a.x += lead.x * 2.2; a.z += lead.z * 2.2; }
    const rush = this.def.filter(d => dist(d, p) < 2.6 && !d.eng).length, range = Math.hypot(a.x - p.x, a.z - p.z), run = Math.hypot(p.vx, p.vz) / 8;
    let err = clamp((104 - p.info.throwing) * .02 + range * .016 + rush * .5 + run * .35 + (power === 'bullet' ? .12 : 0) + this.slick * .3, .08, 3.2);
    if (this.g.onFire[p.side]) err *= .55; if (!this.human(p.side)) err *= this.difficulty === 'Easy' ? 1.5 : this.difficulty === 'Hard' ? .8 : 1.1;
    const to = { x: clamp(a.x + this.gauss() * err, -this.W - 3, this.W + 3), y: 1.5, z: clamp(a.z + this.gauss() * err, this.G0 - this.EZ + 1, this.PZ + (this.V.net ? -.3 : 2)) };
    to.x = clamp(to.x + this.wind * T * T * .22, -this.W - 3, this.W + 3); // wind carries long balls
    this.passUsed = true; this.target = r; p.face = Math.atan2(to.x - p.x, to.z - p.z); this.anim(p, 'throw', .5);
    this.stat(p.side, p, 'passAtt'); this.charge = null;
    this.fly('pass', { x: p.x, y: 2, z: p.z }, to, T, { r, arc: G * T * T / 8, power, wob: clamp(err * .11 + rush * .12 - (power === 'bullet' ? .06 : 0), 0, .5) }); this.lastCarrier = p;
    const u = this.userOf(p); this.carrier = null; if (u && !this.userOf(r)) u.p = r;
    for (const d of this.def) if (d.asn?.k !== 'rush') d.react = this.rnd(.12, .42) * (110 - d.info.coverage) / 30;
    this.emit('throw', { power, r: r.info.name, deep: range > 25 });
  }
  pitch(r) { // backwards toss
    const p = this.carrier; if (!p || !r || r.z > p.z + .4 || dist(p, r) > 15) return false;
    const T = clamp(dist(p, r) / 15, .22, .9); this.anim(p, 'throw', .35); this.lastCarrier = p;
    this.fly('pitch', { x: p.x, y: 1.1, z: p.z }, { x: r.x + r.vx * T, y: 1.2, z: Math.min(p.z, r.z + r.vz * T) }, T, { r, arc: .3 + T * .5 });
    const u = this.userOf(p); this.carrier = null; if (u && !this.userOf(r)) u.p = r; this.runner = true; this.decided = 'pitch'; this.emit('pitch'); return true;
  }
  handoff(r) { const q = this.carrier; this.handed = true; this.anim(q, 'handoff', .45); this.anim(r, 'run'); this.lastCarrier = q; this.give(r); this.runner = !this.play.hbpass; this.emit('handoff'); }
  drop(kind, p) { // ball on the ground
    const b = this.ball; this.flight = null; this.loose = { kind, a: this.rnd(0, 6), w: this.rnd(6, 16), vx: (p?.vx || 0) * .5 + this.rnd(-3, 3), vz: (p?.vz || 0) * .5 + this.rnd(-3, 3), vy: this.rnd(2, 4), t: 0, by: p }; b.y = Math.max(b.y, .4); this.carrier = null;
  }
  updateBall(dt) {
    const b = this.ball, f = this.flight, c = this.carrier;
    if (f) {
      f.t += dt; const u = clamp(f.t / f.dur, 0, 1); if (f.r && f.kind !== 'pass' && f.kind !== 'kick') { f.to.x = lerp(f.to.x, f.r.x, dt * 9); f.to.z = lerp(f.to.z, Math.min(f.r.z, f.from.z + .3), dt * 9); }
      b.x = lerp(f.from.x, f.to.x, u); b.z = lerp(f.from.z, f.to.z, u); b.y = lerp(f.from.y, f.to.y, u) + f.arc * 4 * u * (1 - u); b.dir = Math.atan2(f.to.x - f.from.x, f.to.z - f.from.z); b.pitch = Math.atan2((f.to.y - f.from.y) + f.arc * 4 * (1 - 2 * u), Math.hypot(f.to.x - f.from.x, f.to.z - f.from.z) || 1);
      if (f.kind === 'pass') this.passFlight(f, u); else if (u >= 1) this.landed(f);
      return;
    }
    if (c) { const s = c.slot === 'QB' && !this.crossed && c === this.passer ? .1 : .3; b.x = c.x + Math.cos(c.face) * -s + Math.sin(c.face) * .25; b.z = c.z + Math.sin(c.face) * s + Math.cos(c.face) * .25; b.y = this.isDown(c) ? .3 : 1.2; return; }
    const l = this.loose; if (!l) return;
    l.t += dt; l.vy -= G * dt; b.x += l.vx * dt; b.z += l.vz * dt; b.y += l.vy * dt; l.a += l.w * dt; b.tumble = l.a; if (l.kind === 'tip' && this.phase === 'live') { this.tipFlight(dt); return; } if (b.y < .16) { this.bounce(l, b); } if (b.y < .2 && !l.vy) { const q = Math.max(0, 1 - 2.6 * dt); l.vx *= q; l.vz *= q; l.w *= q; }
    if (l.kind !== 'fumble' || this.phase !== 'live') return;
    if (Math.abs(b.x) > this.W - .1) { if (this.V.walls) { b.x = Math.sign(b.x) * (this.W - .1); l.vx *= -.6; this.emit('wall', { x: b.x, z: b.z, v: 3 }); } else { this.recover(l.by, true); return; } }
    if (l.t > .35) for (const p of [...this.off, ...this.def]) if (!this.isDown(p) && !p.eng && b.y < 1.3 && Math.hypot(p.x - b.x, p.z - b.z) < .8) { if (this.rnd() < .75) { this.recover(p); return; } l.vx += this.rnd(-4, 4); l.vz += this.rnd(-4, 4); l.vy = 2.5; l.t = .1; return; }
  }
  recover(p, out) {
    const changed = p.side !== this.lastCarrier.side; this.loose = null; this.g.last = 'Fumble';
    if (changed) { this.stat(this.lastCarrier.side, null, 'turnovers'); this.turned = p.side !== this.g.pos; this.emit('turnover', { side: p.side }); }
    if (out) { this.carrier = p; this.endPlay('OUT OF BOUNDS', p.z); return; }
    this.give(p); this.runner = true;
    this.say(changed ? 'FUMBLE! RECOVERED' : 'FUMBLE KEPT', this.team[p.side].abbr + ' ball', changed);
    if (this.near([...this.off, ...this.def], p, q => q.side !== p.side && dist(q, p) < 2.5)) { this.anim(p, 'fall', 9); this.endPlay('RECOVERED', p.z); }
  }
  landed(f) {
    this.flight = null; const r = f.r;
    if (f.kind === 'snap') { this.give(this.qb); this.anim(this.qb, 'run'); return; }
    if (f.kind === 'pitch') { if (dist(r, this.ball) < 2.2 && !this.isDown(r) && this.rnd() < .97 - this.slick * .03) { this.give(r); this.emit('catch', { soft: true }); } else { this.lastCarrier ||= r; this.emit('fumble'); this.say('LOOSE BALL!'); this.drop('fumble', r); } return; }
    if (f.kind === 'kick') {
      if (f.to.z < this.G0 - this.EZ + (this.V.net ? 0 : 1.5) || Math.abs(f.to.x) > this.W) { this.touchback(); return; }
      const w = this.near(this.off, this.ball, p => !this.isDown(p));
      if (w && dist(w, this.ball) < 3) { w.x = lerp(w.x, this.ball.x, .6); w.z = lerp(w.z, this.ball.z, .6); this.give(w); this.anim(w, 'catch', .3); this.returnFrom = w.z; this.startYard = w.z; this.runner = true; this.emit('catch'); }
      else this.touchback();
    }
  }
  touchback() { this.kickReturn = false; this.result = { kind: 'touchback', spot: this.own(25) }; this.say('TOUCHBACK', this.team[this.g.pos].abbr + ' at the ' + yl(this.own(25), this.G0)); this.whistle(1.3); }
  passFlight(f, u) {
    const b = this.ball, r = f.r;
    if (u > .25) for (const d of this.def) {
      if (f.tried.has(d) || this.isDown(d) || d.eng || d === r) continue; const reach = d.anim === 'jump' ? 3.1 : 2.45, h = Math.hypot(d.x - b.x, d.z - b.z);
      if (h > (d.anim === 'jump' ? 1.25 : .8) || b.y > reach) continue;
      f.tried.add(d); const usr = this.userOf(d), roll = this.rnd(), q = (d.info.coverage - 78) * .006, tight = r && dist(r, b) < 1.4;
      const mul = this.human(d.side) ? 1 : this.difficulty === 'Easy' ? .5 : this.difficulty === 'Hard' ? 1.2 : .85, pi = ((usr && d.anim === 'jump' ? .3 : .085) + q * .5) * mul * (f.power === 'lob' ? 1.25 : 1) * (this.g.onFire[f.r ? f.r.side : 0] ? .6 : 1), ps = ((d.anim === 'jump' ? .55 : .27) + q) * (tight ? .8 : 1) * mul;
      if (roll < pi) { this.intercept(d); return; }
      if (roll < pi + ps) { this.anim(d, 'jump', .5); this.emit('swat', { name: d.info.name }); this.tip(d, f, .8); return; }
    }
    if (u < 1) return;
    const sticky = r?.pow === 'hands', gap = r ? dist(r, b) : 9, c = r && !this.isDown(r) && gap < (sticky ? 3.4 : 2.2) && Math.abs(b.x) < this.W && b.z < this.PZ - .4;
    if (!c && this.V.net && b.z > this.PZ - 1.6 && Math.abs(b.x) < 14) { this.flight = null; this.loose = { kind: 'tip', why: 'INCOMPLETE', by: null, net: true, tried: new Set(), t: 0, a: 0, w: 9, vx: this.rnd(-3, 3), vz: -this.rnd(5, 9), vy: this.rnd(3.5, 5.5) }; b.y = 2.4; b.z = this.PZ - .4; this.emit('net', { x: b.x, y: b.y, z: b.z }); this.say('OFF THE NET!', 'Still live'); return; }
    if (!c) { this.incomplete('INCOMPLETE'); return; }
    const cover = this.near(this.def, r, d => !this.isDown(d)), cd = cover ? dist(cover, r) : 9, usr = this.userOf(r), hands = usr && r.anim === 'jump';
    const prob = clamp(.93 + (r.info.catching - 85) * .004 - (gap > .95 ? .24 : gap > .5 ? .06 : 0) - (cd < 1.1 ? .3 : cd < 2 ? .13 : 0) - (f.power === 'bullet' && f.dur < .5 ? .07 : 0) - this.slick * .05 + (hands ? .08 : 0), .3, .98);
    if (this.rnd() > prob && !sticky) { this.anim(r, 'catch', .3); this.tip(r, f, .35, cd < 1.4 ? 'BROKEN UP' : 'DROPPED'); return; }
    this.complete(r, gap, usr); }
  complete(r, gap = 0) {
    const b = this.ball; this.flight = this.loose = null; const inTraffic = this.def.some(d => dist(d, r) < 1.5), how = gap > .95 ? 'dive' : b.y > 1 && (gap > .5 || inTraffic && this.rnd() < .3) ? 'one' : 'hands'; r.x = lerp(r.x, b.x, .5); r.z = lerp(r.z, b.z, .5); this.anim(r, how === 'dive' ? 'divecatch' : how === 'one' ? 'onehand' : b.y > 1.9 ? 'jump' : 'catch', how === 'dive' ? 9 : how === 'one' ? .5 : .32); this.caughtAt = r.z; this.receiver = r; this.give(r); this.runner = true;
    this.stat(r.side, this.lastCarrier, 'passCmp'); this.stat(r.side, r, 'rec'); for (const d of this.def) d.react = Math.max(d.react, this.rnd(0, .18));
    this.emit('catch', { name: r.info.name, deep: r.z - this.startYard > 20, how }); if (how === 'dive') { this.big = true; r.vx *= .5; r.vz *= .5; if (r.z >= this.G1) this.bounds(); else this.endPlay('DIVING CATCH!', r.z, { heavy: true }); return; } if (how === 'one') { this.fancy = true; this.say('ONE-HANDED!', r.info.name, true); } else if (r.z - this.startYard > 18) this.say('WHAT A CATCH!', r.info.name);
  }
  tip(by, f, lively, why = 'BROKEN UP') { // the ball pops loose and is live until it lands
    const b = this.ball, a = b.dir || 0, v = 25 * .16; this.flight = null; this.carrier = null; this.loose = { kind: 'tip', why, by, tried: new Set([by]), t: 0, a: 0, w: this.rnd(8, 18), vx: Math.sin(a) * v + this.rnd(-3.5, 3.5), vz: Math.cos(a) * v * this.rnd(-.4, 1) + this.rnd(-2, 2), vy: this.rnd(.5, 2.2) + (this.rnd() < lively ? this.rnd(1.5, 4.5) : 0) }; this.emit('tip');
  }
  tipFlight(dt) {
    const l = this.loose, b = this.ball; if (b.y <= .2) { this.incomplete(l.why, true); return; } if (l.t < .14) return;
    for (const p of [...this.def, ...this.off]) { if (l.tried.has(p) || this.isDown(p) || p.eng || p.info.role === 'OL') continue; const h = Math.hypot(p.x - b.x, p.z - b.z), jump = p.anim === 'jump'; if (h > (jump ? 1.25 : .85) || b.y > (jump ? 3.1 : 2.4) || b.y < .35) continue; l.tried.add(p); const mine = p.side === this.g.pos; if (this.rnd() > (p.info.catching - 40) * .008 + (this.userOf(p) && jump ? .3 : 0) + (mine ? .1 : -.3)) { l.vy = Math.max(l.vy, 1.5); l.vx += this.rnd(-2, 2); continue; } if (mine) { if (Math.abs(b.x) < this.W && b.z < this.PZ - .4) { this.say('TIPPED AND CAUGHT!', p.info.name, true); this.complete(p, .3); } } else this.intercept(p); return; }
  }
  bounce(l, b, k = .5) { // a prolate ball kicks forward, back or sideways depending on which part lands
    const v = Math.abs(l.vy), hit = Math.sin(l.a * 2), sp = Math.hypot(l.vx, l.vz), dx = sp > .3 ? l.vx / sp : Math.sin(l.a), dz = sp > .3 ? l.vz / sp : Math.cos(l.a); b.y = .16; l.vy = v * (k * .55 + .42 * Math.abs(hit) * this.rnd(.6, 1.1)); if (l.vy < .8) l.vy = 0; const kick = hit * v * .42, side = this.rnd(-1, 1) * v * .22; l.vx = l.vx * .74 + dx * kick - dz * side; l.vz = l.vz * .74 + dz * kick + dx * side; l.w = (l.w || 9) * .55 + kick * 2.2 + this.rnd(-3, 3); if (v > 2) this.emit('bounce', { x: b.x, z: b.z, v });
  }
  intercept(d) { this.flight = this.loose = null; this.stat(d.side, d, 'INT'); this.stat(1 - d.side, null, 'turnovers'); this.turned = true; this.passUsed = true; this.anim(d, 'catch', .3); this.give(d); this.runner = true; this.interceptor = d; this.g.last = 'Interception'; this.emit('turnover', { side: d.side, int: true }); this.say('INTERCEPTED!', d.info.name, true); }
  incomplete(why, keep) { this.clockRun = false; if (keep) this.loose.kind = 'dead'; else this.drop('dead'); this.result = { kind: 'incomplete', spot: this.startYard }; this.say(why, 'Pass incomplete'); this.emit('nogood', { why, name: this.target?.info.name }); this.whistle(1.2); }

  // ---------- step ----------
  step(dt) {
    this.time += dt; this.t = (this.t || 0) + dt; const g = this.g;
    for (const u of this.users) { const i = u.in; u.idle = Math.hypot(i.mx, i.mz) > .15 ? 0 : u.idle + dt; }
    for (const p of this.players) if (p.on) { p.at += dt; if (p.anim === 'fall' && p.at > p.ad) this.anim(p, 'getup', .45); else if (p.ad && p.at >= p.ad && p.anim !== 'fall') { p.anim = this.phase === 'dead' && p.mood ? p.mood : 'run'; p.at = 0; p.ad = 0; } }
    this.runClock(dt); if (this.phase === 'over') return;
    if (this.phase === 'call') this.menuInput(); else if (this.phase === 'pre') this.pre(dt); else if (this.phase === 'live') this.liveStep(dt); else if (this.phase === 'dead') this.dead(dt); else if (this.phase === 'kick') this.kickStep(dt); else if (this.phase === 'kickflight') this.kickFlight(dt); else if (this.phase === 'choice') this.choice();
    for (const u of this.users) { u.in.press = {}; u.in.rel = {}; }
  }
  menuInput() { /* play selection is driven by the UI through choose() */ }
  pre(dt) {
    const g = this.g;
    for (const p of this.off) if (p.slot !== 'QB') { p.vx = p.vz = 0; }
    for (const u of this.users) {
      const i = u.in;
      if (u.team === g.pos) { if (i.press.A) { this.snap(); return; } if (i.press.B) { this.audible(u.team); return; } if (i.press.X) this.flip(u.team); if (i.press.L) this.timeout(u.team); if (i.press.R && this.variant === 'drill' && this.clockRun && g.down < 4) { this.spike(); return; } }
      else { if (i.press.B) this.switchTo(u, { x: u.p.x, z: u.p.z }); if (i.press.X && !this.human(g.pos)) { this.audible(u.team); return; } if (u.p && u.idle < .1 && u.p.info.role !== 'DL') { this.steer(u.p, i.mx, i.mz, 5, dt); u.p.x = clamp(u.p.x + u.p.vx * dt, -this.W, this.W); u.p.z = clamp(u.p.z + u.p.vz * dt, g.yard + 1, this.PZ - 1); } }
    }
    if (!this.human(g.pos) && this.t > this.snapAt) this.snap();
    else if (this.human(g.pos) && this.t > 40) this.snap();
  }
  buttons(u) { // one source of truth for on-screen prompts, touch buttons, gamepads and phones
    const g = this.g, p = u.p, o = u.team === g.pos, c = this.carrier;
    if (this.phase === 'pre') return o ? { A: 'SNAP', B: 'AUDIBLE', X: 'FLIP', ...(this.canTimeout(u.team) ? { L: 'TIMEOUT', ...(g.down < 4 ? { R: 'SPIKE' } : {}) } : this.variant === 'drill' && this.clockRun && g.down < 4 ? { R: 'SPIKE' } : {}) } : { B: 'SWITCH', X: 'AUDIBLE' };
    if (this.phase === 'kick') return this.kicker === u.team && this.kick.stage < 2 ? { A: 'KICK', ...(this.practice && !this.kick.stage ? { B: 'WIND', X: 'HASH', L: 'CLOSER', R: 'FARTHER' } : {}) } : {};
    if (this.phase === 'choice') return u.team === g.pos ? this.V.kicks ? { A: this.pat[0] > 1 ? 'KICK FOR 2' : 'EXTRA PT', X: 'GO FOR ' + this.pat[1], ...(this.V.net ? { Y: 'DROP KICK 2' } : {}) } : { A: '1 PT FROM THE 2', X: '2 PTS FROM THE 6' } : {};
    if (this.phase === 'dead') return this.lateOk() ? { A: 'LATE HIT', B: 'SWITCH', Y: 'NEXT PLAY' } : { A: 'SKIP' };
    if (this.phase !== 'live' || !p) return {};
    if (c && c === p) {
      if (this.meshOpen()) return { A: 'GIVE', ...(this.play.rpo ? this.passButtons(1) : { B: 'KEEP' }) };
      if (this.canPass(p)) return { ...this.passButtons(this.play.rpo ? 1 : 0), L: 'LOB / HOLD' };
      return { A: 'SPIN', B: 'JUKE', X: 'STIFF', Y: 'HURDLE', L: this.pitchMan && p === this.qb ? 'PITCH' : 'LATERAL', R: 'DIVE' };
    }
    if (this.flight?.kind === 'kick') return o ? {} : { B: 'SWITCH' };
    if (c && c.side === u.team || !c && this.target?.side === u.team && this.flight) return this.flight ? { A: 'CATCH' } : { A: 'BLOCK' };
    return { A: 'TACKLE', B: 'SWITCH', X: this.flight?.kind === 'pass' ? 'PICK!' : 'JUMP' };
  }
  passKeys(off = 0) { return ['A', 'X', 'Y', 'B', 'R'].slice(off); }
  passButtons(off) { const k = this.passKeys(off), o = {}; this.targets.slice(0, k.length).forEach((t, i) => o[k[i]] = { X: 'WR1', Z: 'WR2', Y: 'WR3', T: 'TE', R: 'RB' }[t.slot]); return o; }
  keyFor(p) { if (!this.targets.includes(p)) return null; const pre = this.phase === 'pre' || this.phase === 'call'; if (!pre && !this.canPass() && !(this.meshOpen() && this.play.rpo)) return null; return this.passKeys(this.play.rpo ? 1 : 0)[this.targets.indexOf(p)] || null; }
  lateOk() { return this.blitz && this.kind === 'scrimmage' && !!this.off.length && !this.practiceSolo(); }
  practiceSolo() { return !this.def.length; }
  meshOpen() { return this.phase === 'live' && this.giver && this.decided === null && this.carrier === this.qb && this.live < 1.25; }

  liveStep(dt) {
    const g = this.g; this.live += dt; if (this.variant === 'drill') g.clock = Math.max(0, g.clock - dt); else if (this.variant === 'match' && g.q < 5 && !g.conversion) g.clock = Math.max(0, g.clock - dt * 1.6);
    const c = this.carrier;
    if (c && c.side === g.pos && c.z > this.startYard + .4 && !this.crossed && this.kind === 'scrimmage') { this.crossed = true; if (c === this.passer) this.runner = true; }
    if (c && this.runPhase() && !this.away) { const dir = this.dir(c), left = dir > 0 ? this.G1 - c.z : c.z - this.G0, foes = c.side === g.pos ? this.def : this.off; if (left > 12 && left < 80 && Math.abs(c.z - this.startYard) > 8 && !foes.some(d => d.on && !this.isDown(d) && (d.z - c.z) * dir > -1.2)) { this.away = true; this.emit('breakaway', { name: c.info.name, side: c.side }); } }
    this.option(dt);
    for (const u of this.users) this.userAct(u);
    if (this.phase !== 'live') return;
    const run = this.runPhase();
    for (const p of this.off) this.control(p, dt, run); for (const p of this.def) this.control(p, dt, run);
    this.engage(dt); this.move(dt); this.grabPowers(); this.updateBall(dt); if (this.phase !== 'live') return; this.contact(dt); if (this.phase !== 'live') return; this.bounds();
    if (this.phase === 'live' && this.live > 26) this.endPlay('PLAY OVER', this.carrier?.z ?? this.startYard);
  }
  runPhase() { return !!this.carrier && (this.runner || this.crossed || this.turned || this.kind === 'return' || this.kind === 'scrimmage' && this.play.type === 'option' && !this.play.rpo && !this.play.hbpass && this.live > (this.play.mesh ? 1.15 : .4)); }
  option(dt) { // handoffs, mesh reads, CPU quarterback decisions
    const q = this.qb, c = this.carrier, P = this.play; if (this.kind !== 'scrimmage' || c !== q || this.flight || this.handed) { if (this.play?.hbpass && c === this.runBack && c && !this.userOf(c) && this.canPass()) this.cpuPass(1.1); return; }
    const usr = this.userOf(q);
    if (P.type === 'run' && !P.qb || P.hbpass) { const r = this.runBack; if (P.toss) { if (this.live > .42) { if (!this.pitch(r)) this.handoff(r); else { this.runner = !P.hbpass; this.decided = null; this.handed = true; } } } else if (dist(r, q) < 1.25 || this.live > 1.15) this.handoff(r); return; }
    if (P.qb) { this.runner = this.live > .32; return; }
    if (this.meshOpen()) {
      const r = this.giver, k = this.keyRead;
      if (!usr && this.decided === null && this.live > .62) { const crash = k && (k.crash || P.rpo && k.z < this.startYard + 3.6); this.wantGive = !crash && this.rnd() < .9; if (!this.wantGive) this.decided = 'keep'; }
      if (this.wantGive && dist(r, q) < 1.6 || this.wantGive && this.live > .95) { this.wantGive = false; this.decided = 'give'; this.handoff(r); this.emit('read', { good: !(k && k.crash) }); return; }
      return;
    }
    if (this.giver && this.decided === null) { this.decided = 'keep'; }
    if (this.decided === 'keep' && !this.keepSaid && usr) { this.keepSaid = true; this.emit('read', { good: this.keyRead?.crash }); }
    if (P.rpo) { if (!usr && !this.crossed) this.cpuPass(.9); return; }
    if (P.pitch && !usr) { const d = this.near(this.def, q, d => !d.eng && !this.isDown(d)), r = this.pitchMan; if (d && dist(d, q) < 3 && d.z > q.z - 1 && r.z < q.z && !this.isDown(r)) { const e = this.near(this.def, r, d => !d.eng); if (!e || dist(e, r) > 3) this.pitch(r); } return; }
    if (P.type === 'pass' && !usr) this.cpuPass(P.pa ? 1.6 : 1.45);
  }
  cpuPass(min) {
    if (!this.canPass() || this.live < min) return; if (this.thinkAt > this.time) return; this.thinkAt = this.time + .12;
    const q = this.carrier, rush = this.near(this.def, q, d => !d.eng), hot = rush && dist(rush, q) < 3.2;
    let best = null, bs = -9; for (const r of this.targets) {
      const T = clamp(dist(q, r) / 25, .3, 2), a = this.predict(r, T); if (Math.abs(a.x) > this.W - .8) continue; const d = Math.min(...this.def.map(d => Math.hypot(d.x + d.vx * T * .8 - a.x, d.z + d.vz * T * .8 - a.z)));
      const s = Math.min(d, 5.5) + clamp(a.z - this.startYard, -4, 26) * .085 + (this.play.screen && r.slot === 'R' ? 2 : 0) + this.rnd(-.8, .8); if (s > bs) { bs = s; best = r; }
    }
    const patience = lerp(6, 2.3, clamp((this.live - min) / 3, 0, 1)) * (this.difficulty === 'Hard' ? 1.05 : 1);
    if (best && (bs > patience || hot && this.rnd() < .3)) { const far = dist(q, best) > 24; this.throwTo(best, far ? 'lob' : bs < 3.5 ? 'bullet' : 'touch'); }
  }
  userAct(u) {
    const p = u.p, i = u.in, c = this.carrier; if (!p) return;
    if (this.flight?.kind === 'snap' && p === c) { u.early = { ...u.early, ...i.press }; return; } if (u.early) { i.press = { ...u.early, ...i.press }; u.early = null; }
    if (p === c) {
      if (this.meshOpen()) {
        if (i.press.A) { this.wantGive = true; } else if (i.press.B && !this.play.rpo) this.decided = 'keep';
        if (this.wantGive) return; if (!this.play.rpo) return;
      }
      if (this.canPass(p)) {
        const keys = this.passKeys(this.play.rpo ? 1 : 0);
        for (let k = 0; k < keys.length; k++) { const r = this.targets[k]; if (r && i.press[keys[k]]) { if (this.decided === null && this.giver) this.decided = 'keep'; this.charge = { r, b: keys[k], t: this.time }; } }
        const ch = this.charge;
        if (ch) { const held = this.time - ch.t, up = i.rel[ch.b] || !i.down[ch.b]; if (up || held > .3) { const lead = Math.hypot(i.mx, i.mz) > .4 ? { x: i.mx, z: i.mz } : null; this.throwTo(ch.r, i.down.L ? 'lob' : held > .19 ? 'bullet' : 'touch', lead); } }
        return;
      }
      if (i.press.L) { const r = this.pitchMan && p === this.qb ? this.pitchMan : this.near(this.off.includes(p) ? this.off : this.def, p, q => q.z * this.dir(p) < p.z * this.dir(p) + .3 && !this.isDown(q) && q.info.role !== 'OL' && dist(p, q) < 14); if (!r || !(this.dir(p) > 0 ? this.pitch(r) : false)) this.say('NO LATERAL', 'Nobody is behind you'); return; }
      const mv = i.press.A ? 'spin' : i.press.B ? 'juke' : i.press.X ? 'stiff' : i.press.Y ? 'hurdle' : i.press.R ? 'dive' : null;
      if (mv && !this.acting(p)) this.special(p, mv, i.mx);
      return;
    }
    const mine = c ? c.side === p.side : this.target?.side === p.side && !!this.flight;
    if (mine) { if (i.press.A && !this.acting(p)) this.anim(p, this.flight ? 'jump' : 'block', .55); return; }
    if (i.press.B) this.switchTo(u, this.flight?.to || this.ball);
    else if (i.press.A && p.eng) { p.shed = (p.shed || 0) - .7; this.emit('grunt'); }
    else if (i.press.A && !this.acting(p) && !this.isDown(p)) { const t = c || this.ball, d = Math.hypot(t.x - p.x, t.z - p.z); this.anim(p, 'tackle', .5); if (d < 4.5) { p.face = Math.atan2(t.x + (t.vx || 0) * .15 - p.x, t.z + (t.vz || 0) * .15 - p.z); } p.vx = Math.sin(p.face) * 10.5; p.vz = Math.cos(p.face) * 10.5; p.lunge = true; this.emit('lunge'); }
    else if (i.press.X && !this.acting(p)) this.anim(p, 'jump', .6);
  }
  special(p, mv, mx = 0) {
    const cost = 22; if (p.stam < cost * .6 && !this.g.onFire[p.side]) { if (this.userOf(p)) this.emit('tired'); return; }
    p.stam = Math.max(0, p.stam - cost); const d = { spin: .5, juke: .36, stiff: .6, hurdle: .6, dive: .62 }[mv]; this.anim(p, mv, d); p.jd = Math.abs(mx) > .2 ? Math.sign(mx) : this.rnd() < .5 ? -1 : 1; p.evade = d * .75;
    if (mv === 'juke') { p.vx += p.jd * 7.5; p.vz *= .75; } if (mv === 'dive') { const s = Math.max(9, Math.hypot(p.vx, p.vz) * 1.15); p.vx = Math.sin(p.face) * s; p.vz = Math.cos(p.face) * s; } this.emit('move', { mv });
  }
  dir(p) { return p.side === this.g.pos ? 1 : -1; }

  control(p, dt, run) {
    if (p.beaten > 0) p.beaten -= dt; if (p.evade > 0) p.evade -= dt; if (p.tackleCd > 0) p.tackleCd -= dt; if (p.react > 0) p.react -= dt;
    if (this.isDown(p)) { p.vx *= 1 - 3.2 * dt; p.vz *= 1 - 3.2 * dt; if (p.anim === 'getup') p.vx = p.vz = 0; return; }
    if (p.stumble > 0) { p.stumble -= dt; p.vx *= 1 - 3 * dt; p.vz *= 1 - 3 * dt; return; }
    if (p.eng) return;
    if (p.anim === 'dive' || p.anim === 'tackle' && p.lunge && this.acting(p)) { p.vx *= 1 - 1.4 * dt; p.vz *= 1 - 1.4 * dt; return; } p.lunge = false;
    const u = this.userOf(p), c = this.carrier, ms = this.maxSpeed(p); let turbo = false;
    if (u && u.idle < .25) {
      const i = u.in; turbo = i.turbo && p.stam > 1; let s = ms * (turbo ? 1.25 : 1) * (p === c && this.passer === p && !this.runner && !turbo ? .84 : 1);
      if (this.meshOpen() && p === this.qb) { s *= .3; } if (p.anim === 'stiff' || p.anim === 'spin') s *= .93; if (this.charge && p === c) s *= .6;
      p.stam = clamp(p.stam + (turbo ? this.g.onFire[p.side] ? 0 : -27 : 14) * dt, 0, 100); const l = Math.min(1, Math.hypot(i.mx, i.mz));
      if (this.flight?.kind === 'pass' && this.flight.r === p) { const a = this.flight.to, tl = this.flight.dur - this.flight.t; if (tl < .75) { this.goTo(p, a.x + i.mx * .2, a.z + i.mz * .2, ms * 1.18, dt, .5); return; } }
      this.steer(p, i.mx, i.mz, s * l, dt, 34); return;
    }
    p.stam = clamp(p.stam + 13 * dt, 0, 100);
    if (p === c) { if (u && this.runPhase() && u.idle > .25 && !(this.kind === 'scrimmage' && this.live < 1.1)) { this.steer(p, 0, 0, 0, dt, 16); return; } this.aiCarrier(p, dt, ms, run); return; }
    if (this.loose?.kind === 'tip' && dist(p, this.ball) < 8 && p.info.role !== 'OL') { this.goTo(p, this.ball.x + this.loose.vx * .25, this.ball.z + this.loose.vz * .25, ms * 1.08, dt, .3); return; }
    if (this.loose?.kind === 'fumble') { if (dist(p, this.ball) < 18) this.goTo(p, this.ball.x, this.ball.z, ms * 1.1, dt, .4); else this.steer(p, 0, 0, 0, dt); return; }
    const f = this.flight; if (f?.r === p && f.kind !== 'snap') { const T = f.dur - f.t, d = Math.hypot(f.to.x - p.x, f.to.z - p.z); this.goTo(p, f.to.x, f.to.z, clamp(d / Math.max(T, .12), ms * .45, ms * 1.2), dt, .35); if (f.kind === 'pass' && T < .16 && p.anim === 'run') this.anim(p, f.to.y > 1.9 ? 'jump' : 'catch', .3); return; }
    if (f?.kind === 'kick' && p.side === this.g.pos) { if (p.slot === 'R') { this.goTo(p, f.to.x, Math.max(this.G0 - this.EZ + 1, f.to.z), ms * 1.15, dt); } else this.blockFor(p, { x: f.to.x, z: Math.max(this.G0, f.to.z), vx: 0, vz: 0, side: p.side }, dt, ms * .8); return; }
    const cs = c ? c.side : this.g.pos;
    if (p.side === cs) { if (run) this.support(p, c, dt, ms); else this.aiOffense(p, dt, ms); } else this.aiDefense(p, dt, ms, run);
  }
  aiCarrier(p, dt, ms, run) {
    const P = this.play, z0 = this.startYard, scr = this.kind === 'scrimmage' && !this.turned, usr = this.userOf(p);
    if (scr && p === this.qb && !run) {
      if (this.meshOpen()) { this.goTo(p, p.home.x, p.home.z + (p.home.z > z0 - 3 ? -1.4 : 0), ms * .5, dt); return; }
      if (P.type === 'option' && p.path && !P.hbpass && !usr) { this.follow(p, ms * .95, dt); return; }
      if (P.type === 'option' && p.path && usr && this.live < 1.5) { this.follow(p, ms * .8, dt); return; }
      if (P.type === 'run' && !P.qb || P.hbpass) { const r = this.runBack, dx = P.toss ? 0 : clamp(r.x - p.home.x, -1, 1); this.goTo(p, p.home.x + dx, p.home.z - (p.home.z > z0 - 3 ? 2.2 : -.2), ms * .7, dt); return; }
      const d = this.near(this.def, p, d => !d.eng && !this.isDown(d)); let x = 0, z = z0 - (P.pa ? 7.5 : 7); if (d && dist(d, p) < 4.5) { x = p.x + Math.sign(p.x - d.x || 1) * 5; z = p.z + (d.z > p.z ? -1 : 2); if (usr) x = p.x + Math.sign(p.x - d.x || 1) * 1.5; } this.goTo(p, clamp(x, -20, 20), clamp(z, z0 - 11, z0 - 1.5), ms * .72, dt); return;
    }
    if (scr && p.path && p.wp < p.path.length && (this.runBack === p || this.giver === p || p === this.qb) && p.z < z0 + 3) { this.follow(p, ms * (p.z < z0 ? .97 : 1.05), dt); if (this.near(this.def, p, d => !d.eng && dist(d, p) < 2.2)) p.wp = 9; return; }
    // open field: score headings by space and progress
    const dir = this.dir(p), foes = (p.side === this.off[0].side ? this.def : this.off).filter(d => !this.isDown(d) && !d.eng && dist(d, p) < 13);
    let best = 0, bs = -1e9; for (let k = -5; k <= 5; k++) { const a = k * .27, dx = Math.sin(a), dz = Math.cos(a) * dir; let s = Math.cos(a) * 3.1; const fx = p.x + dx * 5, fz = p.z + dz * 5; for (const d of foes) { const m = Math.hypot(d.x + d.vx * .35 - fx, d.z + d.vz * .35 - fz); s -= Math.max(0, 5.2 - m) * .75; } if (Math.abs(fx) > this.W - 1.2) s -= (Math.abs(fx) - this.W + 1.2) * 1.4; for (const q of p.side === this.g.pos ? this.off : this.def) if (q !== p && q.eng && Math.hypot(q.x - p.x - dx * 1.4, q.z - p.z - dz * 1.4) < 1.1) s -= 1.4; s -= Math.abs(k - (p.lastK || 0)) * .1; if (s > bs) { bs = s; best = k; } }
    p.lastK = best; const a = best * .27, close = this.near(foes, p), burst = p.stam > 30 && (!close || dist(close, p) > 2.4); if (burst) p.stam -= 24 * dt;
    this.steer(p, Math.sin(a), Math.cos(a) * dir, ms * (burst ? 1.12 : 1), dt, 27);
    if (close && dist(close, p) < 2.1 && !this.acting(p) && this.rnd() < dt * (this.difficulty === 'Hard' ? 3.6 : this.difficulty === 'Easy' ? 1.2 : 2.4)) { if (p.z * dir > (dir > 0 ? this.G1 - 3 : -this.G0 - 3)) this.special(p, 'dive'); else this.special(p, this.pick(['juke', 'spin', 'stiff', 'stiff', 'hurdle']), p.x - close.x); }
  }
  follow(p, s, dt) { const w = p.path[Math.min(p.wp, p.path.length - 1)]; if (!w) return false;
    if (p.job === 'route') { const n = p.path[p.wp + 1], q = Math.hypot(w.x - p.x, w.z - p.z); if (n && q < 1.7) { const turn = Math.abs(Math.atan2(Math.sin(Math.atan2(n.x - w.x, n.z - w.z) - Math.atan2(w.x - p.x, w.z - p.z)), Math.cos(Math.atan2(n.x - w.x, n.z - w.z) - Math.atan2(w.x - p.x, w.z - p.z)))); if (turn > .7) { s *= 1 - .4 * Math.min(1, turn / 1.6); if (q < .95) { p.cutT = this.time + .3 * Math.min(1.2, turn); p.burst = this.time + .7; } } } if (p.burst > this.time) s *= 1.08; } const last = p.wp >= p.path.length - 1, d = this.goTo(p, w.x, w.z, s, dt, last ? 1.2 : .01); if (d < .9) { if (!last) p.wp++; else return true; } return false; }
  aiOffense(p, dt, ms) {
    const P = this.play, q = this.qb;
    if (p.job === 'route' || (p.job === 'carry' && this.flight)) {
      if (!p.path) return; const lastPt = p.path.at(-1); if (p.job === 'route' && P.type === 'pass' && p.wp >= p.path.length - 1 && dist(p, lastPt) < 1.1 || p.done) { p.done = true; // route finished: drift into space
        const d = this.near(this.def, p); if (d && dist(d, p) < 5) { this.steer(p, clamp(p.x - d.x, -1, 1) - (Math.abs(p.x) > 22 ? Math.sign(p.x) : 0), clamp(p.z - d.z, -1, 1) * .5, ms * .6, dt); } else this.steer(p, 0, 0, 0, dt); return; }
      this.follow(p, ms * .97, dt); return;
    }
    if (p.job === 'mesh') { this.follow(p, ms * (this.live < .9 ? .9 : 1), dt); if (this.decided === 'keep' && this.live > 1) this.blockFor(p, this.carrier || q, dt, ms); return; }
    if (p.job === 'carry') { this.follow(p, ms * .95, dt); return; }
    if (p.job === 'pitch') { const s = this.mir, tx = clamp(q.x + s * 5, -this.W + 1, this.W - 1), hold = this.play.mesh && this.live < .45; if (hold) { this.steer(p, 0, 0, 0, dt); return; } this.goTo(p, tx, Math.min(q.z - 2, p.z + 3), ms * 1.12, dt, .8); return; }
    if (p.job === 'qb') { this.steer(p, 0, 0, 0, dt); return; }
    if (p.pullX !== undefined && p.z < this.startYard + .5 && Math.abs(p.x - p.pullX) > 1.5) { this.goTo(p, p.pullX, this.startYard - 1.6, ms, dt, .1); return; }
    const pass = P.type === 'pass', t = p.target; if (P.screen && p.info.role === 'OL' && this.live > 1) { this.blockFor(p, this.off.find(o => o.slot === 'R'), dt, ms); return; }
    if (!t || this.isDown(t) || t.eng && t.eng !== p) { p.target = this.near(this.def, p, d => !d.eng && !this.isDown(d) && !d.read && (!pass || d.asn?.k === 'rush' || dist(d, q) < 7)); if (!p.target) { if (pass) this.goTo(p, p.home.x * .9, this.startYard - 2.6, ms * .5, dt); else this.goTo(p, p.x, this.startYard + 6, ms * .7, dt); return; } }
    if (pass && p.info.role === 'OL' && this.live < .45 && dist(p.target, p) > 1.9) { const w = Math.sign(p.home.x) || 0, a = Math.abs(p.home.x); this.goTo(p, p.home.x + w * .35, this.startYard - 1.2 - a * .42, ms * .62, dt, .5); return; } // kick-slide into a cup around the passer
    const d = p.target; if (pass) { const k = dist(d, q) > 1 ? 1.6 / dist(d, q) : .5; this.goTo(p, lerp(d.x, q.x, clamp(k, .1, .5)), Math.min(lerp(d.z, q.z, clamp(k, .1, .5)), this.startYard + .4), ms * .92, dt, .5); } else this.goTo(p, d.x + d.vx * .15, d.z + d.vz * .15 - .3, ms, dt, .1);
  }
  support(p, c, dt, ms) { if (p === this.qb && c.side === this.g.pos && this.kind === 'scrimmage') { if (this.pitchMan === c) this.steer(p, 0, 0, 0, dt); else this.goTo(p, c.x * .4, c.z - 6, ms * .5, dt); return; } if (this.pitchMan === p && c === this.qb && this.decided !== 'give') { this.goTo(p, clamp(c.x + this.mir * 5, -this.W + 1, this.W - 1), c.z - 2.4, ms * 1.14, dt, .8); return; } this.blockFor(p, c, dt, ms); }
  blockFor(p, c, dt, ms) {
    const dir = this.dir(p), foes = p.side === this.off[0].side ? this.def : this.off; let best = null, bs = 1e9;
    for (const d of foes) { if (!d.on || this.isDown(d) || d.eng) continue; const dc = dist(d, c), dp = dist(d, p); if ((d.z - c.z) * dir < -2.5) continue; const taken = (p.side === this.off[0].side ? this.off : this.def).some(o => o !== p && o.btgt === d && dist(o, d) < dp); const s = dp + dc * .55 + (taken ? 7 : 0); if (s < bs) { bs = s; best = d; } }
    p.btgt = best; if (!best) { this.goTo(p, clamp(c.x + (p.x < c.x ? -3 : 3), -this.W + 1, this.W - 1), c.z + 5 * dir, ms, dt); return; }
    const k = clamp(1.2 / Math.max(1.3, dist(best, c)), .08, .5); this.goTo(p, lerp(best.x, c.x, k), lerp(best.z, c.z, k), ms * 1.02, dt, .1);
  }
  aiDefense(p, dt, ms, run) {
    const c = this.carrier, q = this.qb, f = this.flight, z0 = this.startYard, a = p.asn || { k: 'pursue' };
    if (p.react > 0 && this.live < 1.2 && a.k !== 'rush') { this.steer(p, 0, 0, 0, dt); return; }
    if (this.kind === 'return' && f) { const lane = p.home.x * .75 + f.to.x * .25; this.goTo(p, lane, Math.max(f.to.z + 6, this.G0 + 5), ms, dt); return; }
    if (run && c) {
      const fromPass = this.caughtAt !== null || this.turned || this.kind === 'return', wait = fromPass ? 0 : p.info.role === 'DL' ? .15 : p.info.role === 'LB' ? .5 : this.play.type === 'option' ? .5 : .85; p.runT = (p.runT || 0) + dt; if (p.runT < wait + (this.play.qb ? .5 : 0) && dist(p, c) > 4) { this.cover(p, a, dt, ms); return; }
      if (a.k === 'read' && !p.crash && c === this.giver && this.live < 1.3) { this.steer(p, 0, 0, 0, dt); return; }
      this.pursue(p, c, dt, ms); return;
    }
    if (f && f.kind === 'pass') { const d = Math.hypot(f.to.x - p.x, f.to.z - p.z), T = f.dur - f.t; if (p.react > 0 || a.k === 'rush') { if (a.k === 'rush' && d > 22) { this.steer(p, 0, 0, 0, dt); return; } if (p.react > 0) { this.cover(p, a, dt, ms); return; } } if (d < ms * (T + 1.2)) this.goTo(p, f.to.x, f.to.z + .25, ms * 1.04, dt, .3); else this.goTo(p, f.to.x, f.to.z + 4, ms, dt); if (d < 1.6 && T < .22 && p.anim === 'run' && this.rnd() < .6) this.anim(p, 'jump', .4); return; }
    if (a.k === 'rush') { const t = c || q; if (this.play.qb && this.live < 1.2) { this.goTo(p, Math.sign(a.gap || 1) * (Math.abs(a.gap) + 2.2), z0 - 3, ms * .85, dt, .3); return; } if (this.play.type !== 'pass' && !a.blitz && this.live < .75) { this.goTo(p, a.gap, z0 - .5, ms * .7, dt, .8); return; } const wide = Math.abs(a.gap) > 3.2 && p.z > z0 - 1.2; this.goTo(p, wide ? a.gap * 1.25 : t.x, wide ? z0 - 2.6 : t.z, ms * 1.04, dt, .1); return; }
    if (a.k === 'read') { // option key: attack the dive man or sit and force the edge
      const g = this.giver; if (this.play.rpo) { if (p.crash) this.goTo(p, g.x + .5, z0 + .6, ms, dt); else this.cover(p, { k: 'zone', x: Math.sign(p.x || 1) * 7, z: z0 + 6 }, dt, ms); return; }
      if (p.crash && g && this.live < 1.7 && this.decided !== 'pitch') { this.goTo(p, g.x, g.z + .4, ms * .95, dt, .1); return; } if (this.live < .9) this.goTo(p, this.mir * 4.6, z0 + .2, ms * .5, dt); else if (this.pitchMan && this.decided !== 'give') this.goTo(p, lerp(q.x, this.pitchMan.x, .22), Math.max(q.z + .4, z0 - 1), ms * .96, dt, .4); else this.pursue(p, c || q, dt, ms * .92); return;
    }
    // play action and option looks freeze linebackers
    if ((this.play.pa && this.live < 1.15 || this.play.type === 'option' && this.live < .8) && p.info.role === 'LB' && !p.fired) { this.goTo(p, p.x * .8, z0 + 2.2, ms * .5, dt); return; }
    this.cover(p, a, dt, ms);
  }
  cover(p, a, dt, ms) {
    const z0 = this.startYard, q = this.qb;
    if (a.k === 'man') { const r = a.r, lead = clamp((p.info.coverage - 60) / 200, .05, .2), fooled = r.cutT > this.time, over = fooled ? 1.5 : clamp((r.z - z0) * .05 + .7, .7, 1.6), inn = r.x < 0 ? .5 : -.5; if (this.dplay.press && this.live < .7 && dist(p, r) < 1.5) { r.vx *= 1 - 3 * dt; r.vz *= 1 - 3.5 * dt; } const tx = r.x + r.vx * lead + inn, tz = r.z + r.vz * lead + over; this.goTo(p, tx, tz, ms * (fooled ? .8 - (p.info.coverage - 90) * .006 : r.z > p.z - .5 ? 1.12 : dist(p, r) > 2.5 ? 1.05 : .98), dt, .8); return; }
    if (a.k === 'spy') { this.goTo(p, q.x * .8, Math.max(z0 + 4, q.z + 6), ms * .9, dt); return; }
    if (a.k === 'zone') { let tx = a.x, tz = a.z, best = null, bs = 1e9; for (const r of this.off) { if (r.job !== 'route') continue; const rd = a.deep ? Math.abs(r.x - a.x) * 1 + Math.max(0, a.z - 8 - r.z) : Math.hypot(r.x - a.x, (r.z - a.z) * 1.1); if (rd < (a.deep ? 13 : 8.5) && rd < bs) { bs = rd; best = r; } } if (a.deep) { const top = Math.max(a.z, ...this.off.filter(r => r.job === 'route' && Math.abs(r.x - a.x) < 14).map(r => r.z + 2.4)); tz = Math.min(top, this.PZ - 2); if (best) tx = lerp(a.x, best.x, .62); } else if (best) { tx = lerp(a.x, best.x + best.vx * .2, .72); tz = lerp(a.z, best.z + 1, .65); } this.goTo(p, tx, tz, ms * .97, dt, 1.4); return; }
    this.goTo(p, p.x, z0 + 6, ms * .5, dt);
  }
  pursue(p, c, dt, ms) { const d = dist(p, c), cs = Math.hypot(c.vx, c.vz); const T = clamp(d / (ms + cs * .35), 0, 1.5), dir = this.dir(c); let tx = c.x + c.vx * T, tz = c.z + c.vz * T; if ((p.z - c.z) * dir < 0) { tz += dir * .5; } else if (d > 7 && p.info.role !== 'DL') tz += dir * 1.2; this.goTo(p, clamp(tx, -this.W, this.W), tz, ms * (d > 3 && ['CB', 'S'].includes(p.info.role) ? 1.13 : 1.05), dt, .1); if (!this.userOf(p) && d < 1.9 && d > 1.05 && !this.acting(p) && p.tackleCd <= 0 && this.rnd() < dt * 3) { this.anim(p, 'tackle', .45); p.lunge = true; p.face = Math.atan2(tx - p.x, tz - p.z); p.vx = Math.sin(p.face) * 9.3; p.vz = Math.cos(p.face) * 9.3; p.tackleCd = 1.3; } }

  engage(dt) { // blocking pairs
    const cs = this.carrier ? this.carrier.side : this.flight?.kind === 'pitch' || !this.turned ? this.g.pos : 1 - this.g.pos, A = cs === this.g.pos ? this.off : this.def, B = cs === this.g.pos ? this.def : this.off, pass = !this.runPhase();
    for (const p of A) {
      if (p === this.carrier || p.eng || this.isDown(p) || p.stumble > 0 || this.flight?.r === p || p.job === 'route' && pass && this.kind === 'scrimmage' || p === this.qb || p === this.pitchMan && this.decided !== 'give' || p.job === 'mesh' && this.live < 1) continue;
      for (const d of B) { if (d.eng || d.beaten > 0 || this.isDown(d) || dist(p, d) > (pass ? 1.1 : 1.3)) continue; if (this.kind === 'scrimmage' && d.read && this.live < 1.6) continue; if (this.carrier && dist(d, this.carrier) < 1.25) continue; if (this.acting(d) && d.anim === 'jump') continue; const line = this.kind === 'scrimmage' && !pass && p.info.role === 'OL'; const edge = (line ? .25 : 0) + (p.info.blocking - d.info.strength) * .035 + (p.info.role === 'OL' ? .45 : -.5); d.shed = clamp((pass ? 2.9 : 3.3) * (1 + edge) * (.45 - Math.log(this.rnd(.05, 1)) * .62), .35, 6); if (this.anim(p, 'block', 0)) { } this.anim(d, 'engage', 0); p.eng = d; d.eng = p; p.lead = true; d.lead = false; break; }
    }
    const c = this.carrier || this.qb;
    for (const p of A) { const d = p.eng; if (!d || !p.lead) continue; d.shed -= dt; const push = (p.info.blocking - d.info.strength) * .02 + (mass(p) - mass(d)) * .003 + .12 + (pass ? -.75 : this.kind === 'scrimmage' ? 1.7 : .5), dx = c.x - d.x, dz = c.z - d.z, l = Math.hypot(dx, dz) || 1, wx = -dx / l * push, wz = -dz / l * push; for (const o of [p, d]) { o.vx = lerp(o.vx, wx, dt * 6); o.vz = lerp(o.vz, wz, dt * 6); }
      const m = dist(p, d); if (m > .01) { const e = (m - .82) * .5, ux = (d.x - p.x) / m, uz = (d.z - p.z) / m; p.x += ux * e; p.z += uz * e; d.x -= ux * e; d.z -= uz * e; } p.face = Math.atan2(d.x - p.x, d.z - p.z); d.face = p.face + Math.PI;
      if (d.shed <= 0 || m > 1.9 || this.isDown(p) || this.isDown(d) || this.flight?.kind === 'pass' && this.flight.t > .3 || dist(d, c) < 1.15 && c === this.carrier && this.rnd() < dt * 5) { const free = d.shed <= 0; p.eng = d.eng = null; d.beaten = 1.1; p.anim = d.anim = 'run'; p.at = d.at = 0; if (free) { const s = this.rnd() < .5 ? 1 : -1; d.x += Math.cos(d.face) * s * .5; if (this.rnd() < .16) { this.anim(p, 'fall', .9); this.emit('pancake'); } } } }
    for (const p of B) if (p.eng && !p.lead && p.eng.eng !== p) p.eng = null;
    for (const p of [...A, ...B]) if (!p.eng && (p.anim === 'engage' || p.anim === 'block' && !p.ad)) { p.anim = 'run'; p.at = 0; } else if (p.eng && p.eng.eng !== p) p.eng = null;
  }
  move(dt) {
    const all = [...this.off, ...this.def];
    for (const p of all) { p.x += p.vx * dt; p.z += p.vz * dt; const s = Math.hypot(p.vx, p.vz); if (s > .8 && !p.eng && !this.isDown(p) && p.anim !== 'throw') { let want = Math.atan2(p.vx, p.vz); if (p.slot === 'QB' && this.canPass(p) && s < 6.5) want = clamp(p.vx * .09, -.5, .5); const d = Math.atan2(Math.sin(want - p.face), Math.cos(want - p.face)); p.face += d * Math.min(1, dt * 13); } if (p !== this.carrier) { const e = this.V.walls ? -.35 : 1.6; p.x = clamp(p.x, -this.W - e, this.W + e); p.z = clamp(p.z, this.G0 - this.EZ + .2, this.PZ - .2); } else if (this.V.walls) { const a = this.W - .35, v = Math.hypot(p.vx, p.vz); if (Math.abs(p.x) > a) { const hard = Math.abs(p.vx); p.x = Math.sign(p.x) * a; p.vx *= -.15; p.vz *= 1 - Math.min(.25, hard * .03); if (hard > 3.5) this.emit('wall', { x: p.x, z: p.z, v: hard }); } const b = p.z < this.G0 - this.EZ + .3 ? this.G0 - this.EZ + .3 : p.z > this.PZ - .3 ? this.PZ - .3 : p.z; if (b !== p.z) { p.z = b; p.vz = 0; if (v > 4) this.emit('wall', { x: p.x, z: p.z, v }); } } }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j]; if (a.eng === b || this.isDown(a) || this.isDown(b) || a.anim === 'hurdle' || b.anim === 'hurdle') continue; const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz); if (d > .78 || d < 1e-3) continue; const c = this.carrier, k = (.78 - d) * (a.side === b.side ? .35 : .5) / d; if (c === a && b.side === a.side || c === b && a.side === b.side) continue; if ((c === a || c === b) && a.side !== b.side) continue; a.x += dx * k; a.z += dz * k; b.x -= dx * k; b.z -= dz * k; }
  }
  contact(dt) {
    const c = this.carrier; if (!c || this.flight || this.isDown(c)) return; const foes = c.side === this.g.pos ? this.def : this.off;
    for (const d of foes) {
      const r = d.lunge ? 1.35 : 1.02; if (this.isDown(d) || d.eng || d.stumble > 0 || d.tackled > this.time || dist(d, c) > r) continue;
      d.tackled = this.time + .55; const usr = this.userOf(d), rs = Math.hypot(d.vx - c.vx, d.vz - c.vz), head = Math.cos(Math.atan2(c.x - d.x, c.z - d.z) - d.face);
      let q = (this.kind === 'return' ? .86 : this.caughtAt === null && c !== this.passer ? .68 : .84) + (d.info.tackling - c.info.carrying) * .007 + (usr && d.anim === 'tackle' ? .14 : 0) + (rs > 11 ? .05 : 0) - (head < 0 ? .25 : 0) - (this.g.onFire[c.side] ? .1 : 0) + (c === this.passer && !this.runner ? .1 : 0);
      q += clamp((mass(d) * Math.max(0, d.vx * (c.x - d.x) + d.vz * (c.z - d.z)) / Math.max(.4, dist(c, d)) - mass(c) * Math.hypot(c.vx, c.vz) * .8) / 9000, -.13, .06); // whoever brings more momentum wins the collision
      if (this.human(c.side) !== this.human(d.side)) q += (this.human(d.side) ? 1 : -1) * (this.difficulty === 'Easy' ? .09 : this.difficulty === 'Hard' ? -.06 : .02);
      if (c.evade > 0) { q -= { spin: .5, juke: .52, stiff: .5, hurdle: d.anim === 'tackle' ? .75 : .4, dive: -.2 }[c.anim] ?? 0; if (c.anim === 'juke' && d.lunge) q -= .2; }
      if (c.pow === 'giant') q -= .45; if (d.pow === 'giant') q += .2; if (d.pow === 'hammer') q += .45;
      if (c.pow === 'shield') { c.pow = null; q = -1; this.emit('shield', { x: c.x, z: c.z }); }
      if (this.rnd() < q) { this.tackle(d, c, rs); return; }
      if (c.anim === 'stiff' || c.anim === 'hurdle' && d.anim === 'tackle' || q < 0 || this.rnd() < .5) { d.nfk = c.pow === 'giant' || q < 0 ? 'launch' : c.anim === 'stiff' ? 'blast' : this.pick(['side', 'trip']); d.roll = this.rnd() < .5 ? -1 : 1; this.anim(d, 'fall', .8); d.fallDir = 1; } else { d.stumble = .7; this.anim(d, 'stumble', .7); }
      c.vx *= .82; c.vz *= .82; c.evade = Math.max(c.evade, .25); this.emit('broken', { mv: c.anim, x: c.x, z: c.z }); if (this.userOf(c) || rs > 9) this.say('BROKEN TACKLE', c.info.name);
    }
  }
  tackle(d, c, rs) {
    const mc = mass(c), md = mass(d), force = rs * (mc * md) / (mc + md) / 100, heavy = d.pow === 'hammer' || force > 13.2 || d.info.strength > 90 && force > 11.6, behind = Math.cos(d.face - c.face) > .3, low = !!d.lunge && !heavy; this.stat(d.side, d, 'tackles'); this.lastCarrier = c; this.tackler = d; c.fallDir = Math.cos(d.face - c.face) > 0 ? 1 : -1;
    c.nfk = d.pow === 'hammer' || heavy && this.blitz && this.rnd() < .4 ? 'launch' : heavy ? low || this.rnd() < .35 ? 'flip' : 'blast' : low && behind ? 'trip' : mc * Math.hypot(c.vx, c.vz) > 1500 ? 'drag' : this.rnd() < .5 ? 'side' : 'drop'; c.roll = this.rnd() < .5 ? -1 : 1; this.anim(d, heavy ? 'blastT' : low ? 'dive' : 'wrap', 1.4);
    const wall = this.V.walls && this.W - Math.abs(c.x) < 1.9 && Math.hypot(c.vx, c.vz) + rs > 7, wild = this.venue === 'street' && !wall && this.rnd() < .55; if (wild || wall && this.V.cars) c.nfk = this.pick(['launch', 'heli', 'flip', 'blast']);
    const k = wild ? 1.45 : heavy ? 1.12 : c.nfk === 'drag' ? 1.05 : .85, mx = (d.vx * md + c.vx * mc) / (md + mc) * k, mz = (d.vz * md + c.vz * mc) / (md + mc) * k; c.vx = mx; c.vz = mz; d.vx = mx * .9; d.vz = mz * .9; if (wall) { const s = Math.sign(c.x); c.vx = s * 3; c.x = s * (this.W - .5); this.emit('boards', { x: c.x, z: c.z, side: s, v: rs, name: c.info.name, by: d.info.name }); } this.anim(c, 'fall', 9);
    for (const o of c.side === this.g.pos ? this.def : this.off) if (o !== d && !o.eng && !this.isDown(o) && !this.acting(o) && dist(o, c) < 1.7) { this.anim(o, 'wrap', 1.2); o.vx = mx * .7; o.vz = mz * .7; o.face = Math.atan2(c.x - o.x, c.z - o.z); } // gang tackle
    this.emit('hit', { heavy, force, kind: c.fk, by: d.info.name, name: c.info.name, x: c.x, z: c.z, u: [this.userOf(c)?.id, this.userOf(d)?.id] });
    if (this.rnd() < clamp(.022 + (d.info.tackling - c.info.carrying) * .0012 + (heavy ? .035 : 0) + (d.pow === 'hammer' ? .2 : 0) + this.slick * .015, .008, d.pow === 'hammer' ? .3 : .1) && c.z > this.G0 + 1 && c.z < this.G1 - 1 && !this.g.conversion) { c.ad = 1.3; this.stat(c.side, c, 'fumble'); this.emit('fumble'); this.say('FUMBLE!', 'Get on the ball', true); this.drop('fumble', c); return; }
    const spot = clamp(c.z + c.vz * .22, this.G0 - this.EZ + 1, this.PZ - 1), sack = c === this.passer && !this.runner && !this.crossed && this.kind === 'scrimmage'; if (sack) this.stat(d.side, d, 'sacks');
    this.endPlay(sack ? 'SACKED!' : wall ? this.V.cars ? this.pick(['INTO THE WINDSHIELD!', 'PARKED HIM!', 'SET OFF THE ALARM!']) : 'INTO THE BOARDS!' : wild ? this.pick(['SENT FLYING!', 'FOLDED UP!', 'ASPHALT NAP!', 'TIMBER!']) : heavy ? 'BIG HIT!' : 'TACKLED', spot, { heavy: heavy || sack || wall || wild, sack });
  }
  bounds() { const c = this.carrier; if (!c) return; if (c.side === this.g.pos ? c.z >= this.G1 : c.z <= this.G0) { this.touchdown(c); return; } if (this.V.walls) return; if (Math.abs(c.x) > this.W - .1 || c.z < this.G0 - this.EZ + .3 || c.z > this.PZ - .3) { this.endPlay('OUT OF BOUNDS', c.z); } }

  // ---------- results ----------
  whistle(d) { this.phase = 'dead'; this.t = 0; this.deadFor = this.lateOk() ? Math.max(d, 2.3) : d; this.lateRun = null; this.emit('whistle'); for (const p of [...this.off, ...this.def]) { p.eng = null; if (p.anim === 'block' || p.anim === 'engage') p.anim = 'run'; } }
  credit(c, spot) { // yardage
    const off = this.g.pos; if (c.side !== off) { this.stat(c.side, c, 'retYd', Math.max(0, Math.round((this.turnSpot ?? c.z) - spot))); return; } if (this.kind === 'return') { this.stat(off, c, 'retYd', Math.max(0, Math.round(spot - this.returnFrom))); return; }
    const gain = Math.round(spot - this.startYard); if (this.caughtAt !== null && this.receiver) { const pas = this.passer; this.stat(off, pas, 'passYd', gain); this.stat(off, this.receiver, 'recYd', gain); } else { this.stat(off, c, 'rushYd', gain); this.stat(off, c, 'rush'); }
  }
  heat(side, good) { const g = this.g; if (!this.blitz) return; if (good) { g.fire[side] = Math.min(3, g.fire[side] + 1); if (g.fire[side] >= 3 && !g.onFire[side]) { g.onFire[side] = true; this.emit('onfire', { side }); this.say('ON FIRE!', this.team[side].name, true); } } else { g.fire[side] = 0; g.onFire[side] = false; } }
  touchdown(c) {
    const g = this.g, own = c.side === g.pos; this.credit(c, own ? this.G1 : this.G0); if (g.conversion) { this.result = { kind: 'conv', good: own }; if (own) this.score(c.side, g.convPts || this.pat[1]); this.say(own ? g.convPts === 1 ? 'ONE POINT!' : 'TWO POINTS!' : 'NO GOOD', '', true); this.whistle(2); return; }
    this.score(c.side, this.variant === 'tug' ? 1 : 6); this.stat(c.side, c, 'TD'); if (this.caughtAt !== null && own) this.stat(c.side, this.passer, 'passTD'); this.heat(c.side, true); this.heat(1 - c.side, false);
    for (const p of [...this.off, ...this.def]) p.mood = p.side === c.side ? 'celebrate' : 'dejected'; this.startParty(c); this.result = { kind: 'td', side: c.side }; this.emit('td', { side: c.side, name: c.info.name, x: c.x, z: c.z, long: this.away, pass: this.caughtAt !== null, qb: this.passer?.info.name }); this.big = true; this.say('TOUCHDOWN!', c.info.name + ' · ' + this.team[c.side].abbr, true); this.whistle(5.8);
  }
  // ---------- touchdown celebrations: the scorer leads, nearby teammates run over and join in ----------
  startParty(c) {
    const kind = this.pick(Object.keys(PARTY)), P = PARTY[kind], near = [...this.off, ...this.def].filter(p => p.side === c.side && p !== c && !this.isDown(p)).sort((a, b) => dist(a, c) - dist(b, c)); this.anim(c, P.open || 'spike', 1.25);
    const cx = clamp(c.x, -this.W + 6, this.W - 6), cz = clamp(c.z, this.G0 - this.EZ + 3, this.PZ - 3), up = c.side === this.g.pos ? -1 : 1; this.party = { kind, P, c, x: cx, z: cz, up, go: false, mates: near.slice(0, 5).map((p, i) => { const s = i % 2 ? 1 : -1, r = (i >> 1) + 1; return { p, x: P.form === 'pins' ? cx + [0, -.8, .8, -1.6, 1.6][i] : P.form === 'line' && i < 4 ? cx + s * r * 1.75 : cx + Math.cos(i / 5 * 6.283 + .6) * 2.7, z: P.form === 'pins' ? cz - up * (3.4 + (i ? Math.ceil(i / 2) * .8 : 0)) : P.form === 'line' && i < 4 ? cz - up * r * .35 : cz - up * .5 + Math.sin(i / 5 * 6.283 + .6) * 2.4, dance: P.form === 'line' && i < 4 }; }) };
  }
  partyStep(dt) {
    const q = this.party; if (!q) return; const c = q.c, busy = p => this.isDown(p) || p.late || p.lateAt !== undefined || p.moving === this.time; if (busy(c)) { this.party = null; return; }
    if (!q.go) { if (Math.hypot(q.x - c.x, q.z - c.z) > .4 && c.at > .2) this.steer(c, (q.x - c.x) * .6, (q.z - c.z) * .6, 4, dt, 11); if (this.t > 1.3) { q.go = true; this.anim(c, q.P.lead, q.P.len); this.emit('party', { kind: q.kind, x: q.x, z: q.z, side: c.side, name: c.info.name }); } }
    else { this.steer(c, 0, 0, 0, dt, 11); if (c.anim !== q.P.lead && c.anim !== 'celebrate') this.anim(c, 'celebrate', 9); if (q.P.form === 'pins' && !q.hit && c.at > .95) { q.hit = true; for (const m of q.mates) if (!busy(m.p) && Math.hypot(m.x - m.p.x, m.z - m.p.z) < 2) { m.p.fallDir = -1; m.p.roll = m.x < q.x ? -1 : 1; this.anim(m.p, 'fall', 1.6 + Math.abs(m.x - q.x) * .1); m.p.vx = (m.x - q.x) * 1.5; m.p.vz = -q.up * 2; } this.emit('strike', { x: q.x, z: q.z - q.up * 3.6 }); } }
    c.face += Math.atan2(Math.sin((q.up < 0 ? Math.PI : 0) - c.face), Math.cos((q.up < 0 ? Math.PI : 0) - c.face)) * Math.min(1, dt * 6); if (q.P.form === 'pins') c.face = q.up < 0 ? 0 : Math.PI;
    for (const m of q.mates) { const p = m.p; if (busy(p) || p === c) continue; const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz); if (d > .35 && !(q.go && m.dance && d < .8)) { if (p.anim !== 'run') this.anim(p, 'run'); const v = Math.min(8.5, d * 3 + .6); this.steer(p, dx / d, dz / d, v, dt, 11); continue; } this.steer(p, 0, 0, 0, dt, 11); const want = m.dance ? q.up < 0 ? Math.PI : 0 : Math.atan2(q.x - p.x, q.z - p.z); p.face += Math.atan2(Math.sin(want - p.face), Math.cos(want - p.face)) * Math.min(1, dt * 9); const a = q.go && m.dance && c.anim === q.P.lead ? q.P.lead : q.hit ? 'celebrate' : m.dance && !q.go ? 'ready' : q.P.form === 'pins' ? 'idle' : 'clap'; if (p.anim !== a) { this.anim(p, a, a === q.P.lead ? q.P.len : 9); if (a === q.P.lead) p.at = c.at; } }
  }
  score(side, n) { this.g.scores[side] += n; this.g.quarters[Math.min(4, this.g.q - 1)][side] += n; }
  endPlay(text, spot, o = {}) {
    const g = this.g, c = this.carrier; if (this.phase !== 'live') return; if (text === 'OUT OF BOUNDS') this.clockRun = false;
    if (c && c.side === g.pos && spot <= this.G0 && this.kind === 'scrimmage') { this.score(1 - g.pos, this.variant === 'tug' ? 1 : 2); this.credit(c, this.G0); this.result = { kind: 'safety' }; this.say('SAFETY!', this.team[1 - g.pos].abbr + (this.variant === 'tug' ? ' takes the round' : ' +2'), true); this.emit('safety'); this.whistle(2.4); return; }
    if (g.conversion) { this.result = { kind: 'conv', good: false }; this.say('NO GOOD', 'The try failed'); this.whistle(1.8); return; }
    if (c) { if (c.side !== g.pos) { this.result = { kind: 'turnover', side: c.side, spot: spot >= this.G1 ? 100 - this.own(20) : spot }; this.credit(c, spot); this.heat(c.side, true); this.heat(1 - c.side, false); this.say(text, this.team[c.side].abbr + ' ball', false); this.whistle(1.9); return; } this.credit(c, spot); }
    if (this.kind === 'return') { this.result = { kind: 'return', spot: spot <= this.G0 ? this.own(25) : spot }; this.say(text, 'Return to the ' + yl(spot <= this.G0 ? this.own(25) : spot, this.G0)); this.whistle(1.6); return; }
    this.result = { kind: 'gain', spot, sack: o.sack }; const gain = Math.round(spot - this.startYard); this.say(text, (gain > 0 ? '+' : '') + gain + (Math.abs(gain) === 1 ? ' yard' : ' yards'), o.heavy); this.big = o.heavy || gain > 20 || this.fancy; this.emit('play', { gain, sack: !!o.sack, out: text === 'OUT OF BOUNDS', name: c?.info.name, by: this.tackler?.info.name, pass: this.caughtAt !== null, first: spot >= g.marker, qb: this.passer?.info.name, spot }); this.whistle(1.7);
  }
  dead(dt) {
    const late = this.lateOk(); if (late) this.lateStep(dt);
    for (const p of [...this.off, ...this.def]) { if (this.isDown(p)) { const k = p.lateAt !== undefined && p.at < .9 ? 1 : 5; p.vx *= 1 - k * dt; p.vz *= 1 - k * dt; } else if (late && (p.late || p.moving === this.time)) { /* still going */ } else this.steer(p, 0, 0, 0, dt, 11); }
    this.partyStep(dt); this.move(dt); this.updateBall(dt); if (this.t > .7 && this.users.some(u => u.in.press[late ? 'Y' : 'A'])) this.t = 99; if (this.t < this.deadFor || this.hold) return; this.after();
  }
  after() { // apply the result and move on
    const g = this.g, r = this.result || { kind: 'incomplete', spot: g.yard }; this.result = null; this.party = null; this.big = false; for (const p of this.players) p.mood = null;
    if (!['td', 'conv'].includes(r.kind)) g.plays++; if (this.practice) { this.nextPlay(); return; } if (this.variant === 'drill') { this.afterDrill(r); return; } if (this.variant === 'tug') { this.afterTug(r); return; }
    if (g.q === 5 && g.scores[0] !== g.scores[1]) { this.finish(); return; }
    switch (r.kind) {
      case 'td': if (g.pos !== r.side) g.pos = r.side; g.yard = this.G1 - 3; if (this.human(r.side)) { this.phase = 'choice'; this.kicker = r.side; this.setPlayers(); this.lineKick(); this.emit('choice'); } else if (g.q === 4 && g.scores[1 - r.side] - g.scores[r.side] === 2) this.goForTwo(); else if (!this.V.kicks) this.goForTwo(this.rnd() < .6 ? 1 : 2); else this.startKick('xp'); return;
      case 'conv': g.conversion = false; this.afterScore(g.pos); return;
      case 'safety': { const k = g.pos; g.pos = k; this.quarterCheck(() => this.kickoffs ? this.startKick('kickoff') : (this.begin(1 - k, this.own(35)), this.nextPlay())); return; }
      case 'turnover': this.begin(r.side, 100 - r.spot); break;
      case 'return': case 'touchback': this.begin(g.pos, r.spot); break;
      default: {
        const spot = clamp(Math.round(r.spot), this.G0 + 1, this.G1 - 1), gain = spot - g.yard, o = g.pos; if (r.kind === 'gain') g.yard = spot; const first = r.kind === 'gain' && r.spot >= g.marker; this.heat(o, first || gain >= Math.min(12, this.toGo * .6)); if (r.sack || gain < 0 && r.kind === 'gain') this.heat(1 - o, true); else if (gain > 8) this.heat(1 - o, false);
        if (first) { g.down = 1; g.marker = Math.min(this.G1, g.yard + this.toGo); this.stat(o, null, 'first'); this.say('FIRST DOWN', this.team[o].abbr); this.emit('first'); } else if (++g.down > 4) { this.stat(o, null, 'turnovers'); this.say('TURNOVER ON DOWNS', this.team[1 - o].abbr + ' ball', true); this.begin(1 - o, 100 - g.yard); }
      }
    }
    this.quarterCheck(() => { if (g.down === 4 && !this.human(g.pos) && g.pos !== this.coach) this.fourth(); else this.nextPlay(); });
  }
  quarterCheck(next) {
    const g = this.g; if (g.clock > 0 || g.q === 5) { next(); return; }
    if (g.q === 4) { if (g.scores[0] !== g.scores[1]) { this.finish(); return; } g.q = 5; g.clock = 0; this.say('OVERTIME', 'Next score wins', true); this.emit('quarter'); this.begin(this.rnd() < .5 ? 0 : 1, this.own(25)); this.nextPlay(); return; }
    g.q++; g.clock = this.quarterLen; this.emit('quarter'); if (g.q === 3) { this.say('HALFTIME', g.scores.join(' – '), true); g.pos = 1 - g.opening; if (this.kickoffs) { g.pos = g.opening; this.startKick('kickoff'); } else { this.begin(1 - g.opening, this.own(25)); this.nextPlay(); } return; } this.say('QUARTER ' + g.q); next();
  }
  finish() { this.g.over = true; this.phase = 'over'; this.emit('over'); }
  afterScore(side) { const g = this.g; if (g.q === 5 && g.scores[0] !== g.scores[1]) { this.finish(); return; } g.pos = side; this.quarterCheck(() => { if (this.kickoffs) { g.pos = side; this.startKick('kickoff'); } else { this.begin(1 - side, this.own(25)); this.nextPlay(); } }); }
  fourth() { const g = this.g, need = g.marker - g.yard, late = g.q >= 4 && g.clock < 45 && g.scores[g.pos] < g.scores[1 - g.pos], fg = this.fgd(); if (this.V.kicks && fg <= (this.V.net ? 42 : 52) && !(late && g.scores[1 - g.pos] - g.scores[g.pos] > 3)) this.startKick('fg'); else if (late || !this.V.punts || need <= 2 && g.yard > 45 || g.yard > 60 && need < 8) this.nextPlay(); else this.startKick('punt'); }
  goForTwo(pts = this.pat[1]) { const g = this.g; g.conversion = true; g.convPts = pts; g.yard = this.G1 - (this.V.kicks ? 3 : pts === 1 ? 2 : 6); g.down = 1; g.marker = this.G1; this.nextPlay(); }
  choice() { for (const u of this.users) if (u.team === this.g.pos) { if (u.in.press.A) { this.one(); return; } if (u.in.press.X) { this.goForTwo(); return; } if (u.in.press.Y && this.V.net) { this.startKick('xp', 0, 2); return; } } if (this.t > 15) this.one(); }
  one() { if (this.V.kicks) this.startKick('xp'); else this.goForTwo(1); }

  // ---------- kicks ----------
  startKick(k, x = 0, pts = 0) {
    this.kick = { pts, kind: k, stage: 0, t: 0, power: 0, acc: 0, aim: 0, x, fg: k === 'fg' || k === 'xp' }; this.flight = null; this.phase = 'kick'; this.t = 0; this.kicker = this.g.pos; this.kind = 'kick'; if (k === 'kickoff') this.g.yard = this.V.net ? this.G0 + 2 : Math.round(this.G0 + .35 * this.L); if (k === 'xp') this.g.yard = this.G1 - (this.V.net ? 8 : 15); if (k === 'fg') this.stat(this.g.pos, null, 'FGA'); this.lineKick(); this.emit('kickready', { k });
  }
  lineKick() {
    const air = this.lesson; this.lesson = null; this.setPlayers(); this.lesson = air; const g = this.g, z = g.yard, k = this.kick?.kind, bx = this.kick?.x || 0, place = k !== 'kickoff' && k !== 'punt'; this.play = OFF[0]; this.dplay = DEF[0]; const n = this.off.length; let i = 0;
    for (const p of this.off) { if (p.slot === 'QB') { this.place(p, k === 'punt' ? 0 : bx + 1.9, z - (k === 'punt' ? 12 : k === 'kickoff' ? 5 : 9.7), k === 'punt' ? 0 : -.5); this.anim(p, 'ready'); this.qb = p; continue; } if (place && p.slot === 'R') { this.place(p, bx - .62, z - 6.9, PI / 2); this.anim(p, 'hold'); p.home = { x: p.x, z: p.z }; continue; } const x = (i++ - (n - (place ? 3 : 2)) / 2); this.place(p, k === 'kickoff' ? x * (this.W * 2 - 7) / n : bx + x * 1.4, k === 'kickoff' ? z - 1 : z - 1, 0); this.anim(p, k === 'kickoff' ? 'ready' : 'stance'); p.home = { x: p.x, z: p.z }; }
    i = 0; for (const p of this.def) { const x = i++ - (n - 1) / 2; if (k === 'kickoff') this.place(p, x * (this.W * 2 - 11) / n, z + 11 + (i % 3) * 9, Math.PI); else this.place(p, bx + x * 1.4, z + 1, Math.PI); this.anim(p, k === 'kickoff' ? 'ready' : 'stance'); p.home = { x: p.x, z: p.z }; }
    this.ball = { x: k === 'kickoff' || k === 'punt' ? 0 : bx, y: .2, z: k === 'punt' ? z - 11.2 : k === 'kickoff' ? z : z - 7, spin: 0, tee: k !== 'punt' }; this.targets = []; this.assignUsers();
  }
  meter() { const k = this.kick; return k.stage === 0 ? (1 - Math.cos(k.t * 3)) / 2 : Math.sin(k.t * (k.pts ? 6.6 : 4.2)); }
  manual() { return this.human(this.kicker) && (this.kick.fg || !this.auto); } // automatic play calling still leaves field goals to the player
  kickStep(dt) {
    const k = this.kick; k.t += dt; if (k.stage === 3) { this.approach(dt); return; } const us = this.users.filter(u => u.team === this.kicker);
    if (!this.manual()) { if (k.t > .9) { const need = this.PZ - this.ball.z; k.power = clamp(this.needPower() + .1 + this.rnd(0, .12), .35, 1); if (k.fg) k.aim = -this.drift(k.power) / need * this.rnd(.7, 1.15); k.acc = this.gauss() * (this.V.net ? .15 : .2) * (this.difficulty === 'Hard' ? .7 : 1); this.launch(); } return; }
    if (k.fg) for (const u of us) { const i = u.in; if (Math.abs(i.mx) > .15) k.aim = clamp(k.aim + i.mx * dt * .16, -.34, .34); }
    if (this.practice && !k.stage) { const i = us[0].in, p = this.pk; let re = false; if (i.press.L || i.press.R) { p.d = clamp(p.d + (i.press.R ? 5 : -5), 20, 65); re = true; } else if (i.press.X) { p.x = p.x > 0 ? -5.5 : p.x < 0 ? 0 : 5.5; re = true; } else if (i.press.B) { this.wind = this.rnd(-2.2, 2.2); this.emit('wind'); } if (re) { this.nextKick(); return; } }
    if (!us.some(u => u.in.press.A)) return;
    if (k.stage === 0) { k.power = this.meter(); k.stage = 1; k.t = 0; if (!k.fg) { k.acc = this.rnd(-.4, .4) + (us[0].in.mx || 0) * .5; this.launch(); } else this.emit('tick'); } else if (k.stage === 1) { k.acc = this.meter(); this.launch(); }
  }
  launch() { const k = this.kick, p = this.qb, b = this.ball; k.stage = 3; k.t = 0; k.from = { x: p.x, z: p.z }; k.to = { x: b.x + .13, z: b.z - .62 }; k.swung = false; p.face = Math.atan2(k.to.x - p.x, k.to.z - p.z); this.anim(p, 'run'); }
  approach() { // run-up, plant, contact
    const k = this.kick, p = this.qb, run = k.kind === 'kickoff' ? .62 : .46, u = Math.min(1, k.t / run), e = u * u * (3 - 2 * u); const x = lerp(k.from.x, k.to.x, e), z = lerp(k.from.z, k.to.z, e), v = 6 * u * (1 - u) / run; p.x = x; p.z = z; p.vx = (k.to.x - k.from.x) * v; p.vz = (k.to.z - k.from.z) * v; if (u > .7) p.face = lerp(p.face, this.aimDir(), .25);
    if (!k.swung && u >= .82) { k.swung = true; this.anim(p, 'kick', .85); } if (k.t > run + .24) { p.vx = p.vz = 0; this.boot(); }
  }
  aimDir() { const k = this.kick, b = this.ball; return k.fg ? Math.atan2(-b.x, this.PZ - b.z) + k.aim : 0; }
  needPower() { const k = this.kick; return k.fg ? clamp((this.PZ - this.ball.z - 11) / 54, .1, 1) : .75; }
  speeds(power) { const R = 12 + power * 54, v2 = G * R * R / (2 * COS2 * (R * TAN - this.V.bar)), v = Math.sqrt(v2 * COS2); return { h: v, up: v * TAN }; } // clears the bar at exactly R yards
  drift(power) { const T = (this.PZ - this.ball.z) / this.speeds(power).h; return .5 * this.wind * GUST * T * T; }
  arc(power, acc = 0, wind = true, n = 22) { const b = this.ball, a = this.aimDir() + acc * .16, { h, up } = this.speeds(power), vx = Math.sin(a) * h, vz = Math.cos(a) * h, T = Math.min(2 * up / G, (this.PZ + 2 - b.z) / vz), out = []; for (let i = 1; i <= n; i++) { const t = T * i / n; out.push({ x: b.x + vx * t + (wind ? .5 * this.wind * GUST * t * t : 0), y: .2 + up * t - G * t * t / 2, z: b.z + vz * t }); } return out; }
  boot() {
    const p = this.qb, k = this.kick, b = this.ball, side = this.g.pos; this.phase = 'kickflight'; this.t = 0; this.emit('kick'); if (!k.fg) return;
    const a = this.aimDir() + k.acc * .16, { h, up } = this.speeds(k.power); Object.assign(k, { vx: Math.sin(a) * h, vz: Math.cos(a) * h, vy: up, good: null, cx: null, end: null }); this.flight = { kind: 'fg', from: { ...b }, to: { x: 0, y: 4, z: this.PZ + 2 }, t: 0, dur: 3, tried: new Set() };
    if (k.kind === 'xp') this.stat(side, p, 'XPA'); else this.g.indiv[side][p.info.id].FGA++;
    for (const o of this.off) if (o !== p && o.anim !== 'hold') this.anim(o, 'block', 1.6); this.def.forEach((d, i) => { if (i % 2) this.anim(d, 'jump', .75); else { this.anim(d, 'engage', 1.6); } });
  }
  flyKick(dt) { const POST = this.V.post, BAR = this.V.bar, PZ = this.PZ; // real flight: gravity, wind, uprights, crossbar and turf
    const k = this.kick, b = this.ball, z0 = b.z; b.x += k.vx * dt; b.y += k.vy * dt; b.z += k.vz * dt; k.vy -= G * dt; if (b.y > .5) k.vx += this.wind * GUST * dt * (k.cx === null ? 1 : .3); b.dir = 0; if (this.flight) this.flight.t += dt;
    if (b.y < .16) { b.y = .16; if (k.good === null) this.judge(false, 'SHORT'); const l = { vx: k.vx, vy: k.vy, vz: k.vz, a: this.t * 13, w: 9 }; this.bounce(l, b, .6); k.vx = l.vx; k.vy = l.vy; k.vz = l.vz; }
    if (k.good !== null && k.vz < 0 && b.z < PZ - 6) k.vz *= 1 - dt; if (this.V.net && b.z > PZ + .5 && Math.abs(b.x) > POST && b.y < 12 && !k.net) { k.net = true; b.z = PZ + .4; k.vz = -7; k.vx *= .4; k.vy = Math.min(k.vy, 1); this.emit('net', { x: b.x, y: b.y, z: b.z }); } if (b.z > PZ + 18) { b.z = PZ + 18; k.vz = 0; k.vx = 0; }
    if (k.cx !== null || z0 >= PZ || b.z < PZ) return; k.cx = b.x; k.cy = b.y; const ax = Math.abs(b.x), post = Math.abs(ax - POST) < .2 && b.y > BAR - .1 && b.y < BAR + 10, bar = ax < POST + .1 && Math.abs(b.y - BAR) < .19;
    if (post || bar) { const inn = post ? ax < POST - .02 || ax < POST + .06 && this.rnd() < .3 : b.y > BAR || this.rnd() < .25; this.emit('doink', { x: b.x, y: b.y }); if (post) { k.vx = -Math.sign(b.x) * (inn ? 2.5 : -4); k.vz *= inn ? .35 : -.3; } else { k.vy = inn ? 4 : -2; k.vz *= inn ? .3 : -.3; } this.judge(inn, inn ? 'OFF THE IRON AND IN!' : 'DOINK!'); return; }
    if (ax < POST && b.y > BAR) this.judge(true, 'IT\'S GOOD!'); else this.judge(false, ax < POST ? 'SHORT' : b.x > 0 ? 'WIDE LEFT' : 'WIDE RIGHT');
  }
  judge(good, text) {
    const k = this.kick, s = this.g.pos, d = this.fgd(); k.good = good; k.end = this.t + (good ? 1.5 : 1.3); const xp = k.kind === 'xp';
    if (good) { this.stat(s, this.qb, xp ? 'XP' : 'FG'); this.say(text, xp ? k.pts ? 'Drop kick, +2' : '+' + this.pat[0] : d + ' yards' + (this.variant === 'kicks' && Math.abs(k.cx) < .7 ? ' · dead center' : ''), true); this.emit('good', { d, xp, win: !xp && (this.variant === 'drill' || this.variant === 'match' && this.g.q >= 4 && this.g.clock < 30 && this.g.scores[s] <= this.g.scores[1 - s] && this.g.scores[s] + 3 > this.g.scores[1 - s]), name: this.qb.info.name }); for (const p of this.off) if (p !== this.qb) this.anim(p, 'celebrate', 2); this.qb.mood = 'celebrate'; } else { this.say(text, this.variant === 'kicks' ? ['', 'Two misses left', 'One miss left', 'That\'s three'][Math.min(3, this.ks[s].miss + 1)] : xp || this.practice ? 'No good' : this.team[1 - s].abbr + ' ball'); this.emit('miss'); this.qb.mood = 'dejected'; }
  }
  kickFlight(dt) {
    const k = this.kick, g = this.g; if (k.fg) {
      this.flyKick(dt); if (this.qb.mood && !this.qb.ad) this.qb.anim = this.qb.mood; if (k.good === null || this.t < k.end) { if (this.t > 6 && k.good === null) this.judge(false, 'SHORT'); return; }
      const s = g.pos; this.flight = null; this.qb.mood = null; if (this.variant === 'kicks' || this.practice) { this.afterKicks(k.good); return; } if (k.good) this.score(s, k.kind === 'xp' ? k.pts || this.pat[0] : this.fgPts);
      if (this.variant === 'drill') { this.close(g.scores[0] > g.scores[1], k.good ? 'Field goal with ' + clock(g.clock) + ' left' : 'The kick was no good'); return; }
      if (k.kind === 'fg' && !k.good && k.net && this.variant === 'match') { this.say('OFF THE NET!', this.team[1 - s].abbr + ' can run it back', true); this.returnKick(100 - this.ball.z, { x: clamp(this.ball.x, -11, 11), y: 1.3, z: this.G0 - this.EZ + this.rnd(2, 8) }, .95, this.ball.y); return; }
      if (k.kind === 'fg' && !k.good) this.quarterCheck(() => { this.begin(1 - s, Math.max(this.own(20), 100 - g.yard)); this.nextPlay(); }); else this.afterScore(s); return; }
    this.move(dt);
    if (this.t < .05) return; // kickoffs and punts become a live return, with the receiving team as the offence
    const from = 100 - this.ball.z, s = g.pos, isPunt = k.kind === 'punt'; const len = isPunt ? 26 + k.power * 26 : (44 + k.power * 30) * (this.L < 80 ? 1 : this.L / 100), zl = isPunt ? 100 - g.yard : 100 - this.g.yard, x = -k.acc * 16; if (isPunt) { this.stat(s, this.qb, 'punt'); this.stat(s, this.qb, 'puntYd', Math.round(clamp(from - len, 0, 100) - zl) * -1); }
    const back = this.G0 - this.EZ + .8, deep = from - len; if (this.V.net && deep < back) { this.returnKick(from, { x: clamp(x, -this.W + 2, this.W - 2), y: 1.3, z: back + this.rnd(1, 6) }, 2.5, 2.5, isPunt, zl, 9); this.flight.net = true; this.emit('netkick'); return; }
    this.returnKick(from, { x: clamp(x, -this.W + 6, this.W - 6), y: 1.3, z: Math.max(deep, this.G0 - this.EZ) }, isPunt ? 2.9 : 2.7, 2.5, isPunt, zl, 11);
  }
  returnKick(from, land, dur, y0, isPunt, zl = clamp(from + 14, 0, 72), arc = 1.5) { // the receiving side becomes the offence and the ball is live
    const g = this.g, s = g.pos, f0 = { x: this.ball.x * (arc > 5 ? 0 : -1), y: y0, z: from }; if (arc <= 5) land.x *= -1; const lo = this.G0 + 3;
    g.pos = 1 - s; this.setPlayers(); this.phase = 'live'; this.kind = 'return'; this.live = 0; this.startYard = this.G0; this.play = OFF[0]; this.targets = []; this.pitchMan = this.giver = null;
    let i = 0; for (const p of this.off) { if (p.slot === 'R') this.place(p, land.x * .5, clamp(land.z + 1, this.G0 - 5, 60), 0); else { const n = i++; this.place(p, (n - (this.off.length - 2) / 2) * 6 * this.W / HALF_W, clamp(isPunt ? zl - 5 - n % 3 * 7 : this.V.g0 ? 38 + n % 3 * 5 : 34 + n % 3 * 9, lo, this.G1 - 10), 0); } p.home = { x: p.x, z: p.z }; p.job = 'block'; this.anim(p, 'run'); }
    i = 0; for (const p of this.def) { this.place(p, (i++ - (this.def.length - 1) / 2) * (this.W * 2 - 9) / this.def.length, Math.min(this.G1 - 1, zl + (isPunt ? 1 : 0)), Math.PI); p.home = { x: p.x, z: p.z }; p.asn = { k: 'pursue' }; this.anim(p, 'run'); p.vz = -4; }
    this.fly('kick', f0, land, dur, { r: null, arc }); this.assignUsers(); this.emit('returnstart');
  }
  canKick(side, any) { return !!this.V.kicks && (any || this.phase === 'call' || this.phase === 'pre') && this.kind === 'scrimmage' && side === this.g.pos && !this.g.conversion && (this.variant === 'match' || this.variant === 'drill' && this.g.scores[1] - this.g.scores[0] <= 2); }
  specialTeams(side, k) { if (this.canKick(side) && (k === 'fg' || this.V.punts && this.variant === 'match')) this.startKick(k); }

  save() { return JSON.parse(JSON.stringify({ g: this.g, mode: this.mode, venue: this.venue })); }
}
const clock = t => Math.floor(Math.ceil(t) / 60) + ':' + String(Math.ceil(t) % 60).padStart(2, '0');
export function yl(y, g0 = 0) { y = Math.round(y); if (g0) { y -= g0; const h = 50 - g0; return String(y <= h ? y : 2 * h - y); } return y === 50 ? '50' : y < 50 ? String(y) : String(100 - y); }
