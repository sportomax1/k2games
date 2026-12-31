// Full Count: the ball game itself. No DOM or WebGL, so it runs in Node (tests/baseball-sim.test.mjs).
// Meters and seconds. Home plate is the origin, center field is -z, first base is +x.
export const BASE = 27.43, H = BASE / Math.SQRT2;
export const BAGS = [[0, 0], [H, -H], [0, -2 * H], [-H, -H], [0, 0]];
export const RUBBER = -18.44, ZONE = { w: 0.255, lo: 0.5, hi: 1.08, z: -0.3 }, MPH = 0.44704, FT = 3.2808;
export const HOME = { P: [0, -17.6], C: [0, 1.35], '1B': [15.6, -28.5], '2B': [8.8, -41], '3B': [-16.6, -28], SS: [-9.6, -40.5], LF: [-36, -80], CF: [0, -96], RF: [36, -80] };
export const SPOTS = Object.keys(HOME);
const DT = 1 / 60, R = 0.037, G = 9.81;
const hyp = Math.hypot, clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t;
export const gauss = r => (r() + r() + r() + r() - 2) * 1.73;

// ---- the ground ------------------------------------------------------------
// park.d: left line, left-center, center, right-center, right line. park.w: wall height left, center, right.
export function fenceAt(park, ang) { // distance to the wall at an angle from dead center (left is negative), |ang| <= 45 degrees
  const a = Math.min(1, Math.abs(ang) / (Math.PI / 4)), d = park.d, [line, gap] = ang < 0 ? [d[0], d[1]] : [d[4], d[3]];
  return a > 0.5 ? lerp(gap, line, (a - 0.5) * 2) : lerp(d[2], gap, Math.pow(a * 2, 1.4));
}
export const wallAt = (park, ang) => park.w[ang < -0.36 ? 0 : ang > 0.36 ? 2 : 1];
export const foulGap = d => (d < 30 ? 17 - d * 0.05 : Math.max(2.5, 15.5 - (d - 30) * 0.19)); // foul ground beyond the line, by distance out
export function inPark(park, x, z) {
  const d = hyp(x, z), ang = Math.atan2(x, -z);
  if (Math.abs(ang) <= Math.PI / 4) return d < fenceAt(park, ang);
  const s = Math.abs(x), along = (s - z) / Math.SQRT2, off = (s + z) / Math.SQRT2; // along and beyond the foul line
  if (along < 0) return hyp(x, z) < 17.5;
  return off < foulGap(along) && along < park.d[x < 0 ? 0 : 4];
}
const isFair = (x, z) => -z >= Math.abs(x) - 0.06;

// ---- ball flight -------------------------------------------------------------
// The whole path is worked out at contact, so fielders can judge it. Returns 60 frames a second.
export function flight(p0, v0, back, side, park, max = 14) {
  let [x, y, z] = p0, [vx, vy, vz] = v0, bounce = -1, hr = -1, dead = -1, fair = null, wall = 0, rolling = false, land = null;
  const P = [[x, y, z]], n = max * 60;
  for (let i = 1; i <= n; i++) {
    const v = hyp(vx, vy, vz), k = 0.0053 * v * (park.air || 1);
    if (!rolling) {
      const h = hyp(vx, vz) || 1, L = back * 0.0044 * v, ux = -vx / h * vy / v, uy = h / v, uz = -vz / h * vy / v;
      const f = Math.exp(-Math.max(0, i / 60 - 1.2) * 0.12);
      vx += (-k * vx + L * v * 0.42 * ux * f + side * 0.02 * v * (-vz / h)) * DT; vy += (-G - k * vy + L * v * 0.42 * uy * f) * DT; vz += (-k * vz + L * v * 0.42 * uz * f + side * 0.02 * v * (vx / h)) * DT;
    } else { const h = hyp(vx, vz), d = Math.max(0, h - (3 + h * 0.2) * DT); if (h > 0) { vx *= d / h; vz *= d / h; } vy = 0; }
    const ox = x, oz = z; x += vx * DT; y += vy * DT; z += vz * DT;
    if (y < R) {
      y = R; if (bounce < 0) { bounce = i; land = [x, z]; back = side = 0; }
      if (vy < -1.1) { const steep = clamp(-vy / (hyp(vx, vz) + 1)); vy = -vy * lerp(0.42, 0.27, steep); const f = lerp(0.84, 0.52, steep); vx *= f; vz *= f; } else { vy = 0; rolling = true; }
    } else if (rolling) y = R;
    // fair or foul is settled at the landing spot beyond the bases, or where a grounder passes them
    if (fair === null && bounce >= 0) { const out = Math.max(Math.abs(x), -z); if (out > H || hyp(vx, vz) < 0.4) fair = isFair(x, z); else if (!isFair(x, z) && hyp(x, z) > 24) fair = false; }
    if (!inPark(park, x, z)) {
      const F = isFair(x, z), h = F ? wallAt(park, Math.atan2(x, -z)) : 1.3;
      if (y > h) { if (F) { if (bounce < 0) hr = i; else dead = i; } else dead = i; if (fair === null) fair = F; if (F && bounce < 0) fair = true; }
      else { // off the wall
        wall = wall || i; const nx = -ox / hyp(ox, oz), nz = -oz / hyp(ox, oz), dn = vx * nx + vz * nz; x = ox; z = oz; if (dn < 0) { vx -= 1.42 * dn * nx; vz -= 1.42 * dn * nz; vx *= 0.75; vz *= 0.75; } if (rolling) { vx *= 0.5; vz *= 0.5; }
        if (fair === null) fair = F;
      }
    }
    P.push([x, y, z]);
    if (hr > 0) { for (let j = 0; j < 150; j++) { vy -= G * DT; vx *= 0.995; vz *= 0.995; vy *= 0.997; x += vx * DT; y += vy * DT; z += vz * DT; if (y < -1) break; P.push([x, y, z]); } break; }
    if (dead > 0) { for (let j = 0; j < 40; j++) { vy -= G * DT; x += vx * DT; y += vy * DT; z += vz * DT; if (y < 0) break; P.push([x, y, z]); } break; }
    if (rolling && hyp(vx, vz) < 0.05) break;
  }
  if (fair === null) fair = isFair(x, z);
  return { P, bounce, hr, dead, fair, wall, land: land || [x, z], back: hyp(land ? land[0] : x, land ? land[1] : z) };
}
// How far a home run would have carried with no seats in the way.
export function carry(p0, v0, back, air = 1) { const f = flight(p0, v0, back, 0, { d: [999, 999, 999, 999, 999], w: [99, 99, 99], air }, 9); return hyp(...f.land); }

// ---- pitches -----------------------------------------------------------------
// Closed form: constant break and drag, aimed so the ball crosses the front of the plate at (tx, ty).
export function makePitch(kind, mph, hand, tx, ty, stuff = 1) {
  const v = mph * MPH, s = hand === 'L' ? 1 : -1, x0 = s * 0.56, y0 = 1.83, z0 = RUBBER + 1.75, d = ZONE.z - z0, drag = v * v * 0.0051, T = (v - Math.sqrt(v * v - 2 * drag * d)) / drag;
  const ax = s * kind.ax * stuff, ay = -G + kind.ay * (kind.ay < 0 || kind.ay > 3 ? stuff : 1);
  const vx = (tx - x0 - 0.5 * ax * T * T) / T, vy = (ty - y0 - 0.5 * ay * T * T) / T;
  return { T, tx, ty, mph, at: t => [x0 + vx * t + 0.5 * ax * t * t, Math.max(R, y0 + vy * t + 0.5 * ay * t * t), z0 + v * t - 0.5 * drag * t * t] };
}
export const inZone = (x, y) => Math.abs(x) < ZONE.w + 0.01 && y > ZONE.lo - 0.03 && y < ZONE.hi + 0.03;

// ---- contact -------------------------------------------------------------------
// late: seconds the barrel was behind the ball. ox, oy: where the bat was, relative to the ball.
export function contact(b, { late, ox, oy, power, ease = 1, bunt }, bx, by, rnd) {
  const win = (power ? 0.047 : 0.06) * (0.8 + b.con / 260) * ease, rad = (power ? 0.115 : 0.15) * (0.78 + b.con / 240) * ease, side = b.bats === 'L' ? -1 : 1;
  const d = hyp(ox / 1.7, oy) / rad, t = late / win;
  if (bunt) { if (d > 1.15) return null; const sp = 5.5 + rnd() * 5, a = (rnd() - 0.5) * 1.5 + side * -0.12; return { ev: sp / MPH, la: -18 + (d > 0.8 ? 50 : 0), v: [Math.sin(a) * sp, d > 0.8 ? 6 : -0.6, -Math.cos(a) * sp], back: 0, side: 0, q: 0.2, bunt: 1 }; }
  if (d > 1 || Math.abs(t) > 1.12) return null;
  const q = clamp((1 - d * d * 0.85) * (1 - t * t * 0.62)), top = (power ? 100.5 : 93) + b.pow * (power ? 0.17 : 0.125);
  let ev = lerp(52, top, Math.pow(q, 0.62)) + gauss(rnd) * 4.5;
  // Bat under the ball lifts it, over the ball drives it down.
  let la = 11 + (-oy / rad) * 46 + (power ? 5 : 0) + gauss(rnd) * 8.5, sp = side * (t * 54 - 2) + (bx * 16) + gauss(rnd) * 7;
  if (d > 0.55 && rnd() < 0.75) { // fouled straight back or off the end
    const a = (rnd() < 0.5 ? -1 : 1) * (2.1 + rnd() * 1.0), s = 16 + rnd() * 16; return { ev: s / MPH, la: 35, v: [Math.sin(a) * s, 9 + rnd() * 13, -Math.cos(a) * s], back: 0.3, side: 0, q: 0.05 };
  }
  la = clamp(la, -38, 82); if (la > 48) ev *= 1 - (la - 48) / 95; if (la < -8) ev *= 1 + (la + 8) / 110;
  const s = ev * MPH, a = sp * Math.PI / 180, l = la * Math.PI / 180;
  return { ev, la, spray: sp, v: [Math.sin(a) * Math.cos(l) * s, Math.sin(l) * s, -Math.cos(a) * Math.cos(l) * s], back: clamp(0.35 + la / 42, -0.2, 1.05), side: clamp(sp / 45, -1.2, 1.2) * 0.35, q };
}

// ---- the game ------------------------------------------------------------------
const line = p => ({ p, ab: 0, h: 0, hr: 0, d2: 0, d3: 0, rbi: 0, r: 0, bb: 0, k: 0, sb: 0 });
const pline = p => ({ p, n: 0, outs: 0, h: 0, r: 0, bb: 0, k: 0, hr: 0 });
// Skill of a side run by the computer: how sharp its bats and arms are.
export const LEVELS = [
  { n: 'Rookie', ease: 1.7, time: 0.55, cpuBat: 0.78, cpuPit: 0.72, zone: 0.62 },
  { n: 'Pro', ease: 1.35, time: 0.7, cpuBat: 0.92, cpuPit: 0.9, zone: 0.55 },
  { n: 'All-Star', ease: 1.1, time: 0.85, cpuBat: 1, cpuPit: 1, zone: 0.5 },
];

export class Game {
  // teams: [away, home] rosters. user: 0, 1, or -1 for a game the computer plays by itself.
  constructor(teams, { innings = 9, user = -1, level = 1, park, rnd = Math.random, throws = 'auto', field = 'auto', mine = { bat: true, pit: true }, orders = null, umpire = false, derby = 0 } = {}) {
    Object.assign(this, { teams, innings, user, park: park || teams[1].team.park, rnd, throws, field, mine, orders, umpire, L: LEVELS[level], level }); this.boost = [0, 0]; if (derby) this.derby = { n: 0, outs: 0, max: 10, best: 0, total: 0, goal: derby };
    this.side = teams.map(t => ({ t, runs: [], r: 0, h: 0, e: 0, up: 0, bat: t.order.map(line), arm: 0, arms: [pline(t.arms[0])], tired: 0 }));
    this.inn = 1; this.half = 0; this.outs = 0; this.balls = 0; this.strikes = 0; this.on = [null, null, null]; // runners on first, second, third
    this.ev = []; this.phase = 'ready'; this.over = false; this.t = 0; this.pitchN = 0; this.log = []; this.adv = 0;
    this.side[0].runs.push(0); this.fielders = SPOTS.map(pos => ({ pos, x: HOME[pos][0], z: HOME[pos][1], tx: HOME[pos][0], tz: HOME[pos][1], v: 0 })); this.manField(); this.ball = { s: 'hand', x: 0, y: 1, z: RUBBER };
  }
  emit(e, o = {}) { this.ev.push({ e, ...o }); }
  get bat() { return this.side[this.half]; } get def() { return this.side[1 - this.half]; }
  get batter() { return this.bat.bat[this.bat.up].p; } get pitcher() { return this.def.t.arms[this.def.arm]; } get pstat() { return this.def.arms[this.def.arms.length - 1]; }
  get energy() { return clamp(1 - this.pstat.n / this.pitcher.sta); }
  // mine: what the person at the controls does. bat: true, false or one player's id; pit: true or false.
  get userBats() { return this.user === this.half && (this.mine.bat === true || this.mine.bat === this.batter.id); } get userPitches() { return this.user === 1 - this.half && this.mine.pit; }
  sign(k) { return this.user === (k === 'bat' ? this.half : 1 - this.half) && this.orders ? this.orders[k] : null; }
  manField() { const T = this.def.t; for (const f of this.fielders) { f.p = f.pos === 'P' ? this.pitcher : T.order.find(p => p.pos === f.pos); f.spd = (/F$/.test(f.pos) ? 5.5 : 5.2) + f.p.spd * 0.018; f.arm = 31 + f.p.arm * 0.1; } }
  resetField() { for (const f of this.fielders) { [f.tx, f.tz] = HOME[f.pos]; f.has = false; f.dive = 0; } }
  bringIn(k) { const d = this.def; if (this.phase !== 'ready' || k === d.arm || d.used?.includes(k)) return false; (d.used ??= []).push(d.arm); d.arm = k; d.arms.push(pline(this.pitcher)); this.manField(); this.emit('reliever', { p: this.pitcher }); return true; }

  // ---- pitching
  // The computer's choice of pitch and spot.
  callPitch() {
    if (this.derby) return { kind: 'FF', tx: (this.rnd() - 0.5) * 0.3, ty: 0.8 + (this.rnd() - 0.5) * 0.28, acc: 0.9, cpu: 1, bp: 1 };
    const sg = this.sign('pit'); if (sg === 'ibb') return { kind: 'FF', tx: this.batter.bats === 'L' ? -1.05 : 1.05, ty: 1.2, acc: 0.95, cpu: 1 };
    const r = this.rnd, p = this.pitcher, K = p.kinds, ahead = this.strikes > this.balls, behind = this.balls > this.strikes + 1;
    const k = behind && r() < 0.7 ? 'FF' : ahead && r() < 0.62 ? K[1 + ((r() * (K.length - 1)) | 0)] : K[(r() * K.length) | 0];
    const waste = this.strikes === 2 && this.balls < 3 && r() < 0.42, m = sg === 'attack' ? 0.5 : sg === 'nibble' ? 1.15 : behind || this.balls === 3 ? 0.55 : waste ? 1.45 : 0.86, a = r() * Math.PI * 2;
    return { kind: k, tx: clamp(Math.cos(a) * 1.25, -1, 1) * ZONE.w * m, ty: (ZONE.lo + ZONE.hi) / 2 + clamp(Math.sin(a) * 1.25, -1, 1) * 0.29 * m, acc: 0.5 + r() * 0.35, cpu: 1 };
  }
  // acc: 0 wild to 1 perfect release
  windup(c, PITCHES) {
    if (this.phase !== 'ready' || this.over) return false; const p = this.pitcher, e = this.energy, r = this.rnd, kind = PITCHES[c.kind];
    this.call = c; this.phase = 'windup'; this.pt = 0; this.kind = kind; this.kindId = c.kind; this.swung = null; this.pitchN++; this.pstat.n++;
    for (const F of this.fielders) { [F.x, F.z] = HOME[F.pos]; F.stun = 0; F.sp = 0.4; F.hold = 0; F.go = F.next = null; } this.want = null;
    this.release = () => {
      const lv = c.cpu && this.user === this.half ? this.L.cpuPit : 1, acc = clamp(c.acc), sd = (0.26 - p.ctl * 0.0011) * (1.5 - acc) * (1 + (1 - e) * 0.5) * (c.cpu && this.user >= 0 ? 1.12 - lv * 0.12 : 1);
      const tx = c.tx + gauss(r) * sd * 0.92, ty = Math.max(0.05, c.ty + gauss(r) * sd), mph = kind.mph + (p.velo - 78) * 0.13 + gauss(r) * 0.9 - (1 - e) * 3 + (acc > 0.9 ? 1 : 0) - (c.cpu ? (1 - lv) * 8 : 0);
      this.pitch = makePitch(kind, c.bp ? 72 + r() * 6 : mph, p.throws, tx, ty, 0.72 + p.stuff * 0.0036); this.phase = 'pitch'; this.pt = 0; this.emit('release', { mph, kind: kind.n });
      if (!this.userBats) this.cpuEye();
    };
    if (!this.userBats && this.on[0] && !this.on[1] && !this.on[0].go && this.outs < 3 && r() < (this.on[0].p.spd - 66) * 0.0035) this.steal();
    for (const q of this.on) if (q) q.s = Math.max(q.s, q.base + 0.13);
    this.emit('windup', { kind: kind.n }); return true;
  }
  cpuEye() {
    const r = this.rnd, b = this.batter, P = this.pitch, lv = this.user === 1 - this.half ? this.L.cpuBat : 1, sg = this.sign('bat'), w = { ...ZONE };
    const edge = Math.max(Math.abs(P.tx) - w.w, w.lo - P.ty, P.ty - w.hi), eye = b.con * 0.0024; // > 0: outside
    let go = edge < -0.09 ? 0.76 : edge < 0 ? 0.62 : edge < 0.07 ? 0.5 - eye * 0.7 : edge < 0.17 ? 0.38 - eye : 0.17 - eye * 0.5;
    if (this.strikes === 2) go += 0.13; if (this.balls === 3 && this.strikes < 2) go -= 0.24; if (this.balls === 0 && this.strikes === 0) go -= 0.18;
    if (sg === 'take') go = 0; else if (sg === 'swing') go += 0.15; else if (sg === 'bunt') { if (edge < 0.12) this.plan = { at: P.T - 0.12, ox: gauss(r) * 0.06, oy: gauss(r) * 0.05, bunt: true }; return; }
    if (r() > go) return;
    const bk = (Math.abs(this.kind.ax) + Math.abs(this.kind.ay - 3)) * 0.0011, hard = 1 + Math.max(0, P.mph - 90) * 0.02 + (edge > 0 ? 0.4 : 0), sk = hard * (1.34 - b.con * 0.0045) / Math.max(0.5, lv) / (1 + this.boost[this.half] * 0.12);
    this.plan = { at: P.T - 0.15 + gauss(r) * 0.025 * sk, ox: gauss(r) * (0.09 + bk * 4) * sk, oy: gauss(r) * (0.063 + bk * 4.6) * sk - 0.004, power: sg === 'power' || (sg !== 'contact' && b.pow > 70 && this.strikes < 2 && r() < 0.3) }; if (sg === 'contact') { this.plan.ox *= 0.86; this.plan.oy *= 0.86; }
  }
  // The user's swing starts now; the barrel arrives 0.15 s later. x, y: where the bat is aimed.
  swing(x, y, { power = false, bunt = false } = {}) {
    if (this.phase !== 'pitch' && !(this.phase === 'windup' && bunt) || this.swung) return false; if (this.phase === 'windup') return false;
    const time = this.L.time; this.swung = { t: this.pt, x, y, power, bunt, hit: this.pt + 0.15 * time }; this.emit('swing', { power, bunt, h: y }); return true;
  }
  steal() { const l = [2, 1, 0].find(b => this.on[b] && !(b < 2 && this.on[b + 1]) && b < 2); if (l === undefined || this.phase === 'play') return false; const r = this.on[l]; if (r.go) { r.go = 0; return false; } r.go = 1; this.emit('lead', { r }); return true; }

  step(dt) {
    this.t += dt; if (this.over) return;
    if (this.phase === 'dead' || this.phase === 'ready') for (const F of this.fielders) { const [x, z] = HOME[F.pos], d = hyp(x - F.x, z - F.z), v = Math.min(d, 5.5 * dt); F.has = false; if (d > 0.01) { F.x += (x - F.x) / d * v; F.z += (z - F.z) / d * v; } }
    if (this.phase === 'windup') {
      this.pt += dt; if (this.pt > 0.32) for (const r of this.on) if (r?.go) this.runTo(r, r.base + 1, dt);
      if (this.pt >= 1.12) this.release();
    } else if (this.phase === 'pitch') {
      const o = this.pt; this.pt += dt; for (const r of this.on) if (r?.go) this.runTo(r, r.base + 1, dt);
      const T = this.pitch.T; if (this.plan && this.pt >= this.plan.at && !this.swung) { const b = this.plan; this.swung = { t: b.at, x: this.pitch.tx + b.ox, y: this.pitch.ty + b.oy, power: b.power, bunt: b.bunt, hit: b.at + 0.15, cpu: 1 }; this.emit('swing', { power: b.power, bunt: b.bunt, h: this.pitch.ty }); }
      const [x, y, z] = this.pitch.at(Math.min(this.pt, T + 0.07)); Object.assign(this.ball, { s: 'pitch', x, y, z });
      if (o < T && this.pt >= T && !this.done) { this.done = 1; }
      if (this.pt >= T && this.swung && !this.swung.used && this.pt >= Math.max(T, Math.min(this.swung.hit, T + 0.03))) { this.swung.used = 1; if (this.tryHit()) return; }
      if (this.pt >= T + 0.07) this.caught();
    } else if (this.phase === 'play') this.stepPlay(dt);
    else if (this.phase === 'derby') {
      const p = this.play, f = p.f, k = this.ball; p.t += dt; const i = Math.min(f.P.length - 1, Math.floor(p.t * 60)); [k.x, k.y, k.z] = f.P[i]; const end = f.hr > 0 ? f.hr + 40 : f.bounce > 0 ? f.bounce + 25 : f.P.length - 1;
      if (f.hr > 0 && i >= f.hr && !p.gone) { p.gone = 1; const d = this.derby; d.n++; d.total += this.last.dist; d.best = Math.max(d.best, this.last.dist); this.emit('homer', { p: this.batter, n: 1, dist: this.last.dist, ev: this.last.ev, la: this.last.la }); }
      if (i >= Math.min(end, f.P.length - 1)) { if (!p.gone) this.derbyOut(); this.dead(0.7); }
    }
    else if (this.phase === 'call') { this.wait -= dt; if (this.wait <= 0) { const t = this.ask.truth; this.emit('nocall', {}); this.callIt(t); } }
    else if (this.phase === 'dead') { this.wait -= dt; this.trot(dt); if (this.wait <= 0 && !this.moving()) this.ready(); }
  }
  tryHit() {
    const s = this.swung, P = this.pitch, b = this.batter, L = this.L, user = !s.cpu;
    const late = (s.hit - P.T) / (user ? L.time : 1), c = contact(b, { late, ox: s.x - P.tx, oy: s.y - P.ty, power: s.power, bunt: s.bunt, ease: user ? L.ease : 1 }, P.tx * (b.bats === 'L' ? 1 : 1), P.ty, this.rnd);
    this.last = { late, dx: s.x - P.tx, dy: s.y - P.ty, hit: !!c }; if (!c) return false;
    const p0 = [P.tx, P.ty, ZONE.z], f = flight(p0, c.v, c.back, c.side, this.park);
    Object.assign(this.last, { ev: c.ev, la: c.la, dist: f.hr > 0 ? carry(p0, c.v, c.back, this.park.air) : hyp(...f.land) }); this.emit('contact', { ...this.last, power: s.power, bunt: s.bunt, foul: !f.fair });
    if (this.derby) { this.play = { f, c, t: 0 }; this.phase = 'derby'; this.ball.s = 'air'; this.pitch = null; this.done = 0; return true; }
    this.startPlay(f, c); return true;
  }
  caught() { // the pitch reaches the catcher
    const P = this.pitch, s = this.swung, going = this.on.some(r => r?.go); this.plan = this.pitch = null; this.ball.s = 'mitt'; this.last ??= null; this.done = 0;
    this.spot = { x: P.tx, y: P.ty, mph: P.mph, kind: this.kind.n };
    if (this.derby) { if (s) this.derbyOut(); this.dead(0.7); return; }
    const hbpX = this.batter.bats === 'L' ? 1 : -1;
    if (!s && P.tx * hbpX > 0.6 && P.ty > 0.3 && P.ty < 1.8) { this.emit('hbp', { p: this.batter }); this.walk(true); return; }
    if (!s && this.umpire) { this.phase = 'call'; this.wait = 2.6; this.ask = { x: P.tx, y: P.ty, truth: inZone(P.tx, P.ty), going }; this.emit('ask', this.ask); return; }
    this.rule(s, s || inZone(P.tx, P.ty), going);
  }
  callIt(strike) { const a = this.ask; if (this.phase !== 'call' || !a) return false; this.ask = null; this.emit('called', { strike, truth: a.truth, x: a.x, y: a.y }); this.rule(null, strike, a.going); return true; }
  rule(s, strike, going) {
    const b = this.bat.bat[this.bat.up]; if (strike) {
      this.strikes++; this.emit('strike', { swinging: !!s, n: this.strikes, last: s ? this.last : null });
      if (this.strikes === 3) { b.ab++; b.k++; this.pstat.k++; this.emit('strikeout', { swinging: !!s, p: this.batter }); this.out(); this.nextBatter(); if (this.outs >= 3) { this.dead(1.6); return; } }
    } else { this.balls++; this.emit('ball', { n: this.balls }); if (this.balls === 4) { b.bb++; this.pstat.bb++; this.emit('walk', { p: this.batter }); this.walk(); return; } }
    if (going) { this.startSteal(); return; } this.dead(this.strikes === 0 && this.balls === 0 ? 1.6 : 0.9);
  }
  derbyOut() { this.derby.outs++; this.emit('derbyout', { n: this.derby.outs }); }
  walk() {
    const r = this.newRunner(this.batter); let i = 0; while (i < 3 && this.on[i]) i++; // only runners who are pushed move
    for (let k = Math.min(i, 3) - 1; k >= 0; k--) { this.on[k].tgt = k + 2; this.on[k].walk = 1; } r.tgt = 1; r.walk = 1; this.trotters = [r, ...this.on.filter(Boolean)]; for (const q of this.trotters) { q.go = 0; q.tgt ??= q.base; }
    this.nextBatter(); this.dead(1.8);
  }
  newRunner(p) { return { p, base: 0, s: 0, tgt: 1, v: (6.35 + p.spd * 0.021) / BASE, wait: p.bats === 'L' ? 0.32 : 0.42, stat: this.bat.bat[this.bat.up], arm: this.pstat, user: 0 }; }
  runTo(r, tgt, dt) { r.sp = Math.min(1, (r.sp ?? 0.35) + dt * 2.4); r.s = Math.min(tgt, r.s + r.v * r.sp * dt); }
  nextBatter() { this.bat.up = (this.bat.up + 1) % 9; this.balls = this.strikes = 0; }
  out(n = 1) { this.outs += n; this.pstat.outs += n; }
  dead(wait) { this.phase = 'dead'; this.wait = wait; }
  moving() { return this.trotters?.some(r => !r.out && !r.home && r.s !== r.tgt); }
  trot(dt) {
    const T = this.trotters; if (!T) return;
    for (const r of T) { if (r.home || r.out) continue; const v = r.hr ? r.v * 0.62 : r.walk && r.s < r.tgt ? r.v * 0.42 : r.v * 0.5; if (r.wait > 0) { r.wait -= dt; continue; } r.s = r.s < r.tgt ? Math.min(r.tgt, r.s + v * dt) : Math.max(r.tgt, r.s - v * dt); if (r.s >= 4) { r.home = 1; this.score(r); } }
  }
  score(r) { if (r.home === 2) return; r.home = 2; this.bat.r++; this.bat.runs[this.inn - 1]++; r.stat.r++; r.arm.r++; if (this.rbi !== false) this.scorer.rbi++; this.emit('run', { p: r.p, n: this.bat.r }); }
  ready() { // settle everyone, then the next pitch, the next half or the end
    const T = this.trotters || this.on.filter(Boolean); this.on = [null, null, null]; for (const r of T) if (!r.out && !r.home && r.tgt >= 1 && r.tgt <= 3) { r.base = r.tgt; r.s = r.tgt; r.go = 0; r.walk = 0; r.sp = null; r.wait = 0; r.force = 0; r.user = 0; r.flips = 0; r.must = 0; this.on[r.tgt - 1] = r; }
    this.trotters = null; this.resetField(); this.ball.s = 'hand'; this.adv = 0; this.last = null; this.swung = null; this.plan = null;
    if (this.derby) { this.phase = 'ready'; if (this.derby.outs >= this.derby.max) this.finish(false); return; }
    const [a, h] = this.side, walkoff = this.half === 1 && this.inn >= this.innings && h.r > a.r;
    if (walkoff) return this.finish(true);
    if (this.outs >= 3) {
      if (this.inn >= this.innings && ((this.half === 0 && h.r > a.r) || (this.half === 1 && a.r !== h.r))) return this.finish(false);
      this.on = [null, null, null]; this.outs = this.balls = this.strikes = 0; if (this.half === 1) this.inn++; this.half = 1 - this.half; this.bat.runs[this.inn - 1] = 0; this.manField(); this.emit('half', { inn: this.inn, half: this.half });
    }
    this.scorer = this.bat.bat[this.bat.up]; this.phase = 'ready';
    if (!this.userPitches && !this.sign('pit')) this.bullpen(); else if (this.pstat.n > this.pitcher.sta * 1.15) this.bullpen(true);
  }
  bullpen(force) { const d = this.def, n = d.t.arms.length; if ((force || this.energy < 0.06 || (this.pstat.r >= 6 && this.pstat.n > 45)) && d.arm < n - 1) { let k = d.arm + 1; while (k < n && d.used?.includes(k)) k++; if (k < n) this.bringIn(k); } }
  finish(walkoff) { this.over = true; this.phase = 'over'; const w = this.side[1].r > this.side[0].r ? 1 : 0; this.emit('final', { walkoff, winner: w }); }

  // ---- ball in play ---------------------------------------------------------
  startPlay(f, c) {
    this.phase = 'play'; this.pt = 0; const r = this.newRunner(this.batter), st = this.bat.bat[this.bat.up]; this.scorer = st; this.rbi = true; this.plan = this.pitch = null; this.done = 0;
    this.play = { f, c, t: 0, batter: r, caught: false, foul: false, outsAt: this.outs, by: null, over: 0, st, runs0: this.bat.r, err: 0, fc: 0, throws: 0, ret: 0, voids: [] };
    this.runners = [r, ...this.on.filter(Boolean)]; for (const q of this.runners) if (q !== r) { q.tgt = q.base; q.must = 0; q.flips = 0; q.user = 0; }
    Object.assign(this.ball, { s: 'air', i: 0 }); if (f.hr > 0) this.play.hr = 1; this.assign();
  }
  startSteal() {
    this.phase = 'play'; this.pt = 0; this.rbi = false; this.scorer ??= this.bat.bat[this.bat.up]; const c = this.fielders.find(f => f.pos === 'C'); c.has = true; c.hold = 0;
    this.play = { f: null, t: 0, steal: 1, batter: null, caught: false, outsAt: this.outs, over: 0, runs0: this.bat.r, throws: 0, ret: 0, voids: [] }; this.runners = this.on.filter(Boolean); for (const r of this.runners) { r.tgt = r.go ? r.base + 1 : r.base; r.flips = 1; r.stole = r.go; } this.holder = c; this.ball.s = 'held'; this.cover(null);
  }
  // Work out who can get to the ball first, and when.
  assign(skip, noDive) {
    const { f, t } = this.play, i0 = Math.floor(t * 60) + 1; let best = null; const lunge = this.rnd() < 0.35;
    for (const F of this.fielders) {
      const down = F === skip ? this.play.whiff : null, X0 = down ? down.x : F.x, Z0 = down ? down.z : F.z, inf = !/F$/.test(F.pos), re = down ? down.i / 60 - t + 1 : t > 0.3 ? 0.05 : F.pos === 'P' ? 0.42 : F.pos === 'C' ? 0.5 : inf ? 0.36 : 0.62;
      let c = null, dv = null;
      for (let i = i0; i < f.P.length + 700; i++) {
        if ((f.hr > 0 && i >= f.hr) || (f.dead > 0 && i >= f.dead)) break; const [x, y, z] = f.P[Math.min(i, f.P.length - 1)]; if (y > 2.55) continue;
        const tt = (i - i0 + 1) / 60, d = hyp(x - X0, z - Z0), air = f.bounce < 0 || i <= f.bounce, reach = F.pos === 'P' ? 0.7 : 0.95, sharp = tt < 0.8 && F.pos !== 'C' ? 0.1 : 0;
        const mk = how => ({ F, i, how, air, d, x, y, z, score: i + (how === 2 ? 30 : 0) - (air ? 25 : 0) });
        if (Math.max(0, d - reach) / F.spd + (d > reach ? 0.12 : 0) + re + sharp <= tt) { c = mk(1); break; }
        if (!dv && !noDive && (inf || lunge) && y < 1.4 && d > reach && F.pos !== 'C' && Math.max(0, d - reach - 1.1) / F.spd + 0.14 + re + sharp <= tt) dv = mk(2);
      }
      // Leave your feet only for an out in the air, or to keep a hard grounder in the infield.
      if (dv && (!c || (dv.air && !c.air) || (inf && c.i - dv.i > 24))) if (!best || dv.score < best.score) best = dv;
      if (c && (!best || c.score < best.score)) best = c;
    }
    // A diving try can come up empty.
    if (best?.how === 2 && this.rnd() > 0.38 + best.F.p.fld * 0.004) { const F = best.F; this.play.whiff = { F, i: best.i, x: best.x, z: best.z }; const bx = best.x, bz = best.z, w = this.play.whiff; this.assign(F, true); if (this.play.plan?.F === F) { w.next = [F.tx, F.tz]; } F.tx = bx; F.tz = bz; return; }
    this.play.plan = best; if (best) { best.F.tx = best.x; best.F.tz = best.z; this.play.by = best.F; } this.cover(best?.F);
  }
  cover(by) {
    const g = p => this.fielders.find(f => f.pos === p), set = (f, b) => { if (f !== by) { const q = BAGS[b], a = b === 0 ? [0.3, -0.5] : b === 1 ? [-0.5, 0.1] : b === 2 ? [0, 0.4] : [0.5, 0.2]; f.tx = q[0] + a[0]; f.tz = q[1] + a[1]; f.cov = b; } };
    for (const f of this.fielders) f.cov = -1; const x = this.play.f ? this.play.f.land[0] : 1;
    set(by === g('1B') ? g('P') : g('1B'), 1); set(by === g('3B') ? g('SS') : g('3B'), 3); set(by === g('C') ? g('P') : g('C'), 0);
    set(by === g('SS') || (x < 0 && by !== g('2B')) || by === g('3B') ? g('2B') : g('SS'), 2);
    for (const f of this.fielders) if (f !== by && f.cov < 0 && this.play.f) { const l = this.play.plan || { x: this.play.f.land[0], z: this.play.f.land[1] }, k = /F$/.test(f.pos) ? 0.45 : 0.18; f.tx = lerp(HOME[f.pos][0], l.x, k); f.tz = lerp(HOME[f.pos][1], l.z, k); }
  }
  forced(r) { if (this.play.caught || !this.play.batter || r.out || r.home) return false; if (r.s >= r.base + 1 || this.play.batter.out) return false; if (r === this.play.batter) return true; for (let b = 0; b < r.base; b++) { const q = this.runners.find(k => k.base === b); if (!q || q.out) return false; } return true; }
  coverOf(b) { b %= 4; return this.fielders.find(f => f.cov === b && !f.has) || this.fielders.find(f => f.has && hyp(f.x - BAGS[b][0], f.z - BAGS[b][1]) < 3) || this.fielders.filter(f => !f.has).sort((p, q) => hyp(p.x - BAGS[b][0], p.z - BAGS[b][1]) - hyp(q.x - BAGS[b][0], q.z - BAGS[b][1]))[0]; }
  // Soonest the defense could have the ball at a bag, in seconds from now.
  ballAt(b) {
    b %= 4; const B = BAGS[b], pl = this.play, k = this.ball;
    if (this.holder) { const h = this.holder, d = hyp(h.x - B[0], h.z - B[1]), of = d > 45 ? 0.62 : 0.5; return Math.min(d / h.spd, of + d / h.arm + (d > 62 ? 0.6 : 0)); }
    if (k.s === 'throw') { const left = k.T - k.tt, d = hyp(k.to[0] - B[0], k.to[1] - B[1]); return left + (d < 2 ? 0 : 0.6 + d / 34); }
    const p = pl.plan; if (!p) return 9; const d = hyp(p.x - B[0], p.z - B[1]); return Math.max(0, p.i / 60 - pl.t) + 0.68 + (/F$/.test(p.F.pos) ? 0.15 : 0) + d / p.F.arm + (d > 62 ? 0.6 : 0);
  }
  think(r) { // a runner makes up their mind
    const pl = this.play, me = this.userBats && this.adv; if (r.out || r.home) return; const n = Math.floor(r.s + 1e-6) + 1, ahead = this.runners.filter(q => q !== r && !q.out && !q.home && q.base > r.base).sort((a, b) => a.base - b.base)[0], room = ahead ? ahead.tgt - 1 : 4;
    if (pl.f && !pl.caught && pl.f.fair !== false && this.forced(r) && !(pl.plan?.air && this.outs < 2 && r !== pl.batter)) { r.tgt = Math.max(r.tgt, r.base + 1); if (r.s < r.base + 0.55) return; }
    if (r === pl.batter && r.s < 1) { r.tgt = Math.max(1, r.tgt); if (r.s < 0.72) return; }
    if (r.must) { r.tgt = r.base; return; }
    if (pl.steal) { if (!(this.ball.s === 'air')) return; }
    const waitFly = pl.f && !pl.caught && pl.plan?.air && this.ball.s === 'air' && this.outs < 2; if (waitFly && r !== pl.batter) { r.tgt = r.base; return; }
    if (r.s > r.tgt - 0.3 || r.s === r.tgt) {
      const nx = r.tgt + 1; if (nx > 4 || nx > room) { return; }
      const run = (nx - r.s) / r.v + (r.sp > 0.8 ? 0 : 0.3), bt = this.ballAt(nx), two = this.outs === 2 ? 0.12 : 0, risk = nx === 4 ? 0.16 : nx === 3 ? 0.22 - two : 0.22 - two;
      const push = me > 0 ? 1 : 0; if (run + (push ? -0.7 : risk) < bt || (push && !r.pushed)) { if (push) r.pushed = 1; r.tgt = nx; r.user = push; return; }
    }
    // Turn back when the ball will be waiting.
    if (r.s < r.tgt && r.tgt > Math.max(1, r.base) && !this.forced(r) && r.flips < 2) {
      const bk = r.tgt - 1, run = (r.tgt - r.s) / r.v, back = (r.s - bk) / r.v; if (((!r.user && this.ballAt(r.tgt) + 0.12 < run) || me < 0) && r.s > bk && back + 0.1 < this.ballAt(bk) && !this.runners.some(q => q !== r && !q.out && !q.home && q.tgt === bk)) { r.tgt = bk; r.flips++; r.user = 0; r.sp = 0.3; }
    } void n;
  }
  retire(r, how, F, b) {
    if (r.out) return; r.out = 1; r.outAt = this.t; this.out(); this.play.outs = (this.play.outs || 0) + 1; const force = how === 'force' || how === 'fly' || (r === this.play.batter && r.s < 1); this.emit('out', { how, p: r.p, by: F?.p, pos: F?.pos, b, n: this.outs, dp: this.play.outs });
    if (how === 'force' && r !== this.play.batter) this.play.fc = 1; if (this.outs === 3 && force) this.play.noRuns = 1;
    if (this.outs >= 3) this.play.over = Math.max(this.play.over, 0.01);
  }
  tagTime(r) { const nx = r.tgt > r.s ? r.tgt : r.must ? r.base : Math.round(r.s); return [nx, Math.abs(nx - r.s) / r.v + (r.wait > 0 ? r.wait : 0)]; }
  decide() { // where should the ball go?
    const pl = this.play, h = this.holder, live = this.runners.filter(r => !r.out && !r.home && Math.abs(r.s - r.tgt) > 0.004); let best = null;
    if (this.userPitches && this.want != null) { const b = this.want; this.want = null; this.throwTo(b); return; }
    if (this.userPitches && this.throws === 'manual' && h.hold < 2.2 && live.length) return;
    for (const r of live) {
      const [b, eta] = this.tagTime(r), B = BAGS[b % 4], d = hyp(h.x - B[0], h.z - B[1]), c = this.coverOf(b), cv = c === h ? 0 : c ? hyp(c.x - B[0], c.z - B[1]) / c.spd : 9, fr = this.forced(r) || r.must;
      const self = Math.max(0, d - 0.9) / h.spd, thr = Math.max(0.36 + d / h.arm, cv), t = Math.min(self, thr) + (fr ? 0 : 0.14), m = eta - t; if (m < 0.03) continue;
      const v = this.outs === 2 ? Math.min(m, 1) * 3 + (fr ? 1 : 0) : [5, 1, 2.6, 3.4][b % 4] + Math.min(m, 0.5) * 2 + (fr ? 0.6 : 0) - (this.outs < 2 && b === 4 && this.runners.length > 2 && m < 0.3 ? 3 : 0);
      if (!best || v > best.v) best = { v, b, self: self <= thr || c === h };
    }
    if (best) { if (best.self) { h.tx = BAGS[best.b % 4][0]; h.tz = BAGS[best.b % 4][1]; h.go = best.b; } else this.throwTo(best.b); return; }
    if (hyp(h.x, h.z) > 50 && pl.ret < 1) { pl.ret++; const l = live.filter(r => r.tgt < 4 && r.tgt > 1).sort((a, b) => b.s - a.s)[0]; this.throwTo(l ? l.tgt : 2); }
  }
  throwTo(b) {
    const h = this.holder; if (!h) { this.want = b % 4; return; } b %= 4; const B = BAGS[b], c = this.coverOf(b); if (!c || c === h) { h.tx = B[0]; h.tz = B[1]; h.go = b; return; }
    const d = hyp(h.x - B[0], h.z - B[1]), need = hyp(c.x - B[0], c.z - B[1]) / c.spd, T = Math.max(d / h.arm + (d > 62 ? 0.45 : 0), need - 0.3, 0.16); if (h.hold < 0.12) { h.next = b; return; }
    h.has = false; this.holder = null; c.tx = B[0]; c.tz = B[1]; if (c.cov !== b) c.cov = b; this.play.throws++; Object.assign(this.ball, { s: 'throw', from: [h.x, 1.7, h.z], to: B, tt: -0.3, T, rec: c, b }); h.tx = h.x; h.tz = h.z; h.go = null; this.ball.F = h.actor; this.emit('throw', { from: h.pos, to: b, p: h.p, F: h, T });
  }
  stepPlay(dt) {
    const pl = this.play, k = this.ball; pl.t += dt; this.pt += dt; const f = pl.f;
    // fielders
    for (const F of this.fielders) {
      if (F.stun > 0) { F.stun -= dt; continue; } let dx = F.tx - F.x, dz = F.tz - F.z; const d = hyp(dx, dz), re = pl.t < (/F$/.test(F.pos) ? 0.55 : 0.3) && !pl.steal;
      if (this.userPitches && this.field === 'manual' && pl.plan?.F === F && k.s === 'air' && this.stick) { const [sx, sz] = this.stick, m = hyp(sx, sz); if (m > 0.2) { F.x += sx / Math.max(1, m) * F.spd * 1.05 * dt; F.z += sz / Math.max(1, m) * F.spd * 1.05 * dt; } }
      else if (!re && d > 0.02) { const s = Math.min(d, F.spd * (F.sp = Math.min(1, (F.sp || 0.4) + dt * 3)) * dt); F.x += dx / d * s; F.z += dz / d * s; } else F.sp = 0.4;
      if (F.has) F.hold += dt;
    }
    if (k.s === 'air') {
      const i = Math.floor(pl.t * 60); k.i = i; [k.x, k.y, k.z] = f.P[Math.min(i, f.P.length - 1)];
      if (i === f.bounce || (f.bounce > 0 && i > f.bounce && !pl.bounced)) { pl.bounced = 1; this.emit('bounce', { x: k.x, z: k.z }); }
      if (f.wall && i >= f.wall && !pl.walled) { pl.walled = 1; this.emit('wall', { x: k.x, z: k.z }); }
      if (f.hr > 0 && i >= f.hr && !pl.gone) { pl.gone = 1; this.homer(); return; }
      if (pl.whiff && i >= pl.whiff.i - 12) { const F = pl.whiff.F; F.stun = 1.1; F.dive = this.t; this.emit('dive', { F, ok: 0 }); if (pl.whiff.next) [F.tx, F.tz] = pl.whiff.next; pl.whiff = null; }
      const P = pl.plan, man = this.userPitches && this.field === 'manual';
      if (P && P.how === 2 && !P.dv && i >= P.i - 13 && !man) { P.dv = 1; P.F.dive = this.t; this.emit('dive', { F: P.F, ok: 1 }); }
      let got = null; if (man) got = this.fielders.find(F => !(F.stun > 0) && pl.t > 0.35 && k.y < 2.5 && hyp(F.x - k.x, F.z - k.z) < (F === P?.F ? 1.35 : 0.8)); if (!got && P && i >= P.i && (!man || P.F !== pl.plan?.F || hyp(P.F.x - k.x, P.F.z - k.z) < 1.4)) got = P.F; if (!got && man && P && i > P.i + 45) this.assign();
      if (got) this.gather(got, f.bounce < 0 || i <= f.bounce);
      else if (f.dead > 0 && i >= f.dead) { if (f.fair) this.groundRule(); else this.foul(); return; }
      else if (!f.fair && ((f.bounce > 0 && i > f.bounce + 14 && (Math.max(Math.abs(k.x), -k.z) > H || i > f.bounce + 50)) || i >= f.P.length - 1)) { this.foul(); return; }
      else if (i >= f.P.length - 1 && !P) this.assign();
    } else if (k.s === 'throw') {
      k.tt += dt; if (k.tt >= 0) { const u = clamp(k.tt / k.T), d = hyp(k.from[0] - k.to[0], k.from[2] - k.to[1]); k.x = lerp(k.from[0], k.to[0], u); k.z = lerp(k.from[2], k.to[1], u); k.y = lerp(k.from[1], 1, u) + d * d * 0.0011 * 4 * u * (1 - u); if (u >= 1) { this.holder = k.rec; k.rec.has = true; k.rec.hold = 0; k.rec.x = k.to[0]; k.rec.z = k.to[1]; k.rec.next = null; k.s = 'held'; this.emit('receive', { F: k.rec, b: k.b }); } }
    }
    if (this.holder) { const h = this.holder; k.x = h.x; k.z = h.z; k.y = 1.1; }
    // runners
    for (const r of this.runners) {
      if (r.out || r.home) continue; r.tk = (r.tk || 0) - dt; if (r.tk <= 0) { r.tk = 0.08; this.think(r); }
      if (r.wait > 0 && !pl.steal) { r.wait -= dt; continue; } const o = r.s;
      if (r.s < r.tgt) this.runTo(r, r.tgt, dt); else if (r.s > r.tgt) { r.s = Math.max(r.tgt, r.s - r.v * 0.85 * dt); r.sp = 0.35; if (r.must && r.s <= r.base) r.must = 0; } else r.sp = 0.35;
      if (r.s >= 4) { r.home = 1; r.when = this.t; this.emit('cross', { p: r.p }); } else if (Math.floor(o) !== Math.floor(r.s) && r.s >= 1 && o < r.s) this.emit('safe', { p: r.p, b: Math.floor(r.s), close: this.holder && hyp(this.holder.x - BAGS[Math.floor(r.s)][0], this.holder.z - BAGS[Math.floor(r.s)][1]) < 3 });
    }
    if (this.outs < 3) this.judge();
    if (this.holder && this.outs < 3 && this.holder.hold > 0.1) { const h = this.holder; if (h.next != null) { const b = h.next; h.next = null; this.throwTo(b); } else if (h.hold > 0.16) this.decide(); }
    const busy = this.runners.some(r => !r.out && !r.home && Math.abs(r.s - r.tgt) > 0.004); if (this.outs >= 3 || (this.holder && !busy && (pl.ret || hyp(this.holder.x, this.holder.z) < 50))) { pl.over += dt; if (pl.over > (this.outs >= 3 ? 0.9 : 0.6)) this.endPlay(); } else if (!busy || this.outs < 3) pl.over = 0;
    if (pl.t > 24 && this.phase === 'play') { for (const r of this.runners) if (!r.out && !r.home) r.tgt = r.s = Math.max(r.base || 1, Math.floor(r.s)); this.endPlay(); }
  }
  gather(F, air) {
    const pl = this.play, k = this.ball, r = this.rnd, hot = pl.c.ev > 98 ? 0.02 : 0, bad = air ? 0.004 : (/F$/.test(F.pos) ? 0.006 : 0.03 - F.p.fld * 0.0002 + hot), slip = r() < bad; pl.touched = 1;
    if (!air && !pl.f.fair && !isFair(k.x, k.z)) { this.foul(); return; }
    if (slip) { pl.err = 1; this.def.e++; F.stun = 0.55; F.hold = 0; this.emit('error', { p: F.p, F }); air = false; }
    if (air) { pl.caught = true; this.emit('catch', { F, p: F.p, foul: !isFair(k.x, k.z), dive: pl.plan?.how === 2 }); this.retire(pl.batter, 'fly', F); for (const q of this.runners) if (q !== pl.batter) { if (q.s > q.base + 0.03) q.must = 1; q.tgt = q.base; q.sp = 0.35; } }
    else this.emit('field', { F, p: F.p }); if (pl.plan?.how === 2) F.stun = Math.max(F.stun || 0, 0.75);
    F.has = true; F.hold = slip ? -1.0 : pl.plan?.how === 2 ? -0.65 : 0; F.go = null; F.next = null; this.holder = F; k.s = 'held'; F.tx = F.x; F.tz = F.z;
  }
  judge() { // forces, appeals and tags
    const h = this.holder; if (!h || h.hold < 0) return;
    for (let b = 0; b < 4; b++) {
      const B = BAGS[b]; if (hyp(h.x - B[0], h.z - B[1]) > 1.15) continue;
      for (const r of this.runners.slice().sort((a, c) => c.s - a.s)) {
        if (r.out || r.home || this.outs >= 3) continue; const nb = b === 0 ? 4 : b;
        if (r.must && r.base === b && b) this.retire(r, 'double', h, b); else if (this.forced(r) && r.base + 1 === nb && r.s < nb) this.retire(r, 'force', h, b);
        else if (Math.abs(r.s - nb) < 0.055 && Math.abs(r.s - nb) > 0.0001 && !(r === this.play.batter && nb === 1)) this.retire(r, 'tag', h, b);
      }
    }
    for (const r of this.runners) if (!r.out && !r.home && this.outs < 3 && Math.abs(r.s - Math.round(r.s)) > 0.02) { const p = pathAt(r.s); if (hyp(p[0] - h.x, p[1] - h.z) < 0.95) this.retire(r, 'tag', h, 0); }
  }
  foul() { const pl = this.play; if (pl.c.bunt && this.strikes === 2) { this.emit('foul', {}); this.strikes = 3; pl.st.ab++; pl.st.k++; this.pstat.k++; this.emit('strikeout', { p: pl.batter.p }); this.out(); this.nextBatter(); } else { if (this.strikes < 2) this.strikes++; this.emit('foul', { n: this.strikes }); } this.holder = null; this.trotters = this.runners.filter(r => r !== pl.batter); for (const r of this.trotters) { r.tgt = r.base; r.wait = 0; } this.dead(1.1); }
  bookHit(n) { const pl = this.play; pl.st.ab++; if (n) { pl.st.h++; this.bat.h++; this.pstat.h++; if (n === 2) pl.st.d2++; if (n === 3) pl.st.d3++; if (n === 4) { pl.st.hr++; this.pstat.hr++; } } }
  homer() { const n = this.runners.length; this.bookHit(4); this.emit('homer', { p: this.play.batter.p, n, dist: this.last.dist, ev: this.last.ev, la: this.last.la }); this.trotters = this.runners; for (const r of this.runners) { r.tgt = 4; r.hr = 1; r.wait = r === this.play.batter ? 0.6 : 0; if (r.home) this.score(r);  } this.ball.s = 'gone'; this.nextBatter(); this.dead(2.4); }
  groundRule() { this.bookHit(2); this.emit('double', { p: this.play.batter.p }); this.trotters = this.runners; for (const r of this.runners) { r.tgt = Math.min(4, r.base + 2); if (r.home) { if (r.tgt === 4) this.score(r); else { r.home = 0; r.s = 3; } } } this.nextBatter(); this.ball.s = 'gone'; this.dead(1.6); }
  endPlay() {
    const pl = this.play, b = pl.batter; this.holder = null; this.want = null; const scored = this.runners.filter(r => r.home); let runs = 0;
    if (!pl.noRuns) for (const r of scored.sort((a, c) => a.when - c.when)) { if (pl.err && r === b) this.rbi = false; this.score(r); runs++; }
    if (b) {
      const got = b.home ? 4 : b.out && b.s < 1 ? 0 : Math.floor(b.out ? b.s : b.tgt); let res;
      if (pl.caught) { if (runs) res = 'sacfly'; else { pl.st.ab++; res = 'fly'; } } else if (pl.err || pl.fc || got === 0) { pl.st.ab++; res = pl.err ? 'error' : pl.fc ? 'fc' : 'ground'; } else { this.bookHit(got); res = ['', 'single', 'double', 'triple', 'inside'][got]; }
      this.emit('result', { res, p: b.p, runs, dp: pl.outs >= 2, outs: this.outs }); this.nextBatter();
    } else for (const r of this.runners) if (r.stole && !r.out) { r.stat.sb++; this.emit('stolen', { p: r.p, b: r.tgt }); }
    this.trotters = this.runners; for (const r of this.runners) if (!r.out && !r.home) r.s = r.tgt; this.dead(this.outs >= 3 ? 1.5 : 1.1);
  }
}
// Where a runner at s (0 home, 1 first, ... 4 home) is standing, rounding the bags on the way through.
export function pathAt(s) {
  s = clamp(s, 0, 4); const i = Math.min(3, Math.floor(s)), u = s - i, a = BAGS[i], b = BAGS[i + 1], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, k = Math.sin(u * Math.PI) * 0.5, l = hyp(mx, mz + H) || 1;
  return [lerp(a[0], b[0], u) + (mx / l) * k, lerp(a[1], b[1], u) + ((mz + H) / l) * k];
}
// Plays a whole game with both sides on computer control.
export function autoplay(g, PITCHES, max = 4e6) { let n = 0; const all = []; while (!g.over && n++ < max) { if (g.phase === 'ready') g.windup(g.callPitch(), PITCHES); g.step(1 / 60); if (g.ev.length) all.push(...g.ev.splice(0)); } return all; }
