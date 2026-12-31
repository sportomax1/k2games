// Pure hockey simulation: no rendering, no DOM. Runs headless for balancing.
// World: x across the rink, z along it, y up (metres). Team 0 attacks -z, team 1 +z.
export const RINK = { hx: 13, hz: 30, corner: 7.5, goalZ: 26, gw: 1.3, gh: 1.45, gd: 1.15, blue: 8 };
const { hx, hz, corner, goalZ, gw, gh, gd } = RINK;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hyp = Math.hypot;
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const PUCK_R = .1;
const force = (v) => 82 + (v - 82) * 1.35; // spreads the ratings out on the ice, so a hockey state plays like one

export const DIFFICULTY = [
  { name: 'Rookie', speed: .86, steal: .55, shot: .7, goalie: .8, think: .5 },
  { name: 'Pro', speed: .95, steal: .85, shot: .9, goalie: .94, think: .3 },
  { name: 'All-Star', speed: 1.03, steal: 1.15, shot: 1.05, goalie: 1.05, think: .18 },
];
// Even-strength home positions, as attack-space (x, distance ahead of the puck)
const LANES = [null, { x: 0, a: 1 }, { x: -7, a: 4 }, { x: 7, a: 4 }, { x: -4.5, a: -8 }, { x: 4.5, a: -8 }, { x: -2.5, a: 6 }];
const DEF = [null, { x: 0, a: .45 }, { x: -6, a: .62 }, { x: 6, a: .62 }, { x: -2.8, a: .2 }, { x: 2.8, a: .2 }, { x: 0, a: .7 }];
export const FACEOFF_SPOTS = [[0, 0], [-6.7, -20], [6.7, -20], [-6.7, 20], [6.7, 20], [-6.7, -6.5], [6.7, -6.5], [-6.7, 6.5], [6.7, 6.5]];

export class Sim {
  constructor(teams, { difficulty = 1, periodSeconds = 120, human = true, random = Math.random, mode = '5v5', fights = true, job = 'team', pos = 1 } = {}) {
    this.job = job; this.lock = pos;
    this.teams = teams; this.human = human; this.rnd = random;
    this.diff = human ? [{ ...DIFFICULTY[1], speed: 1, goalie: .97 }, DIFFICULTY[difficulty]] : [DIFFICULTY[1], DIFFICULTY[1]];
    this.periodSeconds = periodSeconds; this.period = 1; this.clock = periodSeconds; this.time = 0;
    this.score = [0, 0]; this.over = false;
    this.stats = [0, 1].map(() => ({ shots: 0, hits: 0, saves: 0, faceoffs: 0, poss: 0, goals: [] }));
    this.events = []; this.mode = mode; this.fights = fights; this.fightN = 0; this.so = null; this.fight = null; this.autoLines = true;
    this.pim = clamp(periodSeconds / 6, 14, 30); this.per = new Map(); // per-man stats, keyed by roster entry
    this.line = [0, 0]; this.en = teams.map((t) => t.roster.map(() => 1));
    this.puck = { x: 0, y: .03, z: 0, vx: 0, vy: 0, vz: 0, owner: null, last: null, chain: [], passTo: null, shot: null, inNet: 0, leak: 0 };
    this.input = { mx: 0, mz: 0 }; this.ctrl = -1; this.base = { ...this.diff[0] };
    this.build(mode === '3v3' ? [0, 1, 3, 4] : [0, 1, 2, 3, 4, 5]);
    if (mode === 'shootout') this.startShootout(); else this.faceoff(0);
  }
  /** Who the main player steers. Some jobs hold one position, others steer nobody; shootouts always use the shooter. */
  get ctrl() { return this.so || this.job === 'team' ? this._c : this.job === 'skater' ? (this.mine()?.id ?? -1) : -1; }
  set ctrl(v) { this._c = v; }
  mine() { const w = this.roles.includes(this.lock) ? this.lock : 3; return this.players.find((p) => !p.team && p.role === w); }
  /** Coach's dial: -1 protect, 0 balanced, 1 attack. */
  tactic(v) { this.tac = v; const b = this.base; this.diff[0] = { ...b, speed: b.speed * (1 + .03 * v), steal: b.steal * (1 + .2 * v), shot: b.shot * (1 + .09 * v), goalie: b.goalie * (1 - .05 * v), think: b.think * (1 - .25 * v) }; }
  /** Put a fresh set of skaters on the ice; roles index LANES/DEF. */
  build(roles) {
    this.players = []; this.roles = roles;
    for (let t = 0; t < 2; t++) for (const i of roles) {
      const ri = i ? (this.job === 'skater' && !t && i === (roles.includes(this.lock) ? this.lock : 3) ? i : this.line[t] * 5 + i) : 0, r = this.teams[t].roster[ri];
      this.players.push({ id: this.players.length, team: t, role: i, ri, next: 0, hopT: 0, hop: 0, side: -1, out: 0, energy: 1, fight: 0, punch: 0, fist: 1, hurt: 0, block: 0, oneT: 0, celly: 0, dir: t ? 1 : -1, info: r, hand: r.hand,
        x: 0, z: 0, vx: 0, vz: 0, rot: 0, charge: 0, shotT: 0, passT: 0, checkT: 0, down: 0, stun: 0, stamina: 1, celeb: 0, bfly: 0,
        noPick: 0, think: this.rnd(), wx: 0, wz: 0, sprint: false, react: 0, reach: 0, reachY: 0, contested: 0 });
    }
    this.on = this.players; this.emit('rebuild');
  }
  g(t) { return this.players.find((p) => p.team === t && !p.role); }
  lead(t) { return this.players.find((p) => p.team === t && p.role && !p.out); }
  stat(info, team, k) { const s = this.per.get(info) || { info, team, goals: 0, assists: 0, hits: 0, saves: 0, shots: 0, fights: 0 }; s[k]++; this.per.set(info, s); }
  refresh() { this.on = this.players.filter((p) => !p.out && !p.hopT); }

  /* ---- line changes ---- */
  off(p) { return p.next && this.puck.owner !== p; }
  swap(p, ri) { p.ri = ri; p.info = this.teams[p.team].roster[ri]; p.hand = p.info.hand; p.next = 0; p.charge = 0; this.emit('swap', { p }); }
  changeLine(t) {
    if (this.so || this.players.some((p) => p.team === t && p.next)) return false;
    this.line[t] = (this.line[t] + 1) % 3; for (const p of this.players) if (p.team === t && p.role && p.role < 6 && !(this.job === 'skater' && p === this.mine())) p.next = this.line[t] * 5 + p.role;
    this.emit('change', { team: t, line: this.line[t] }); return true;
  }
  /** Pull the goalie for an extra attacker, or send him back. */
  pullGoalie(t) {
    if (this.so || this.phase === 'fight' || this.over) return false; const g = this.g(t);
    if (g) { g.role = 6; g.pulled = true; g.x = -hx + .55; g.z = t ? -7 : 7; g.ri = 0; this.swap(g, ((this.line[t] + 1) % 3) * 5 + 1); g.side = -1; g.hopT = .5; g.bfly = 0; g.reach = 0; if (this.puck.owner === g) this.puck.owner = null; this.emit('pull', { team: t, on: true }); return true; }
    const x = this.players.find((p) => p.team === t && p.pulled); if (!x) return false; if (this.puck.owner === x) return false; x.role = 0; x.pulled = false; x.next = 0; x.hopT = x.hop = 0; x.x = 0; x.z = -x.dir * (goalZ - 5); this.swap(x, 0); if (this.ctrl === x.id) this.switchPlayer(); this.emit('pull', { team: t, on: false }); return true;
  }
  tired(t) { const a = this.players.filter((p) => p.team === t && p.role); return a.reduce((s, p) => s + p.energy, 0) / a.length; }
  lines(dt) {
    for (let t = 0; t < 2; t++) { const on = new Set(this.players.filter((p) => p.team === t && !p.out).map((p) => p.ri)); this.en[t].forEach((e, i) => { this.en[t][i] = clamp(e + (on.has(i) && i ? -dt / 44 : dt / 26), 0, 1); }); }
    const k = this.puck;
    for (const p of this.players) {
      p.energy = this.en[p.team][p.ri];
      if (p.hopT > 0) { // over the boards, swap, and back over
        const b = p.hopT; p.hopT = Math.max(0, p.hopT - dt / .95); if (b > .5 && p.hopT <= .5 && p.next) this.swap(p, p.next);
        const f = Math.abs(p.hopT - .5) * 2, X = hx + (p.side < 0 ? 0 : 0); p.x = p.side * (X - .55 * f + 1.2 * (1 - f)); p.hop = 1.3 * Math.sin(Math.PI * (1 - f)); p.rot = p.hopT > .5 ? p.side * Math.PI / 2 : -p.side * Math.PI / 2; p.vx = p.vz = p.wx = p.wz = 0; if (!p.hopT) p.hop = 0;
      } else if (p.out > 0 && !this.so) { p.out -= dt; if (p.out <= 0) this.unbox(p); }
    }
    if (this.so) return;
    if (this.period === 3 && this.clock > 1) for (let t = this.human ? 1 : 0; t < 2; t++) { // the bench coach pulls his goalie when chasing late
      const down = this.score[1 - t] - this.score[t], late = this.clock < Math.min(35, this.periodSeconds * .25); if (this.g(t) ? late && (down === 1 || down === 2) && k.owner && k.owner.team === t && k.z * (t ? 1 : -1) > -4 : down < 1 || down > 2) this.pullGoalie(t);
    }
    for (let t = 0; t < 2; t++) {
      const lim = this.human && !t ? (this.autoLines ? .3 : -1) : .42, d = t ? 1 : -1, safe = (k.owner && k.owner.team === t && k.z * d > -9) || (!k.owner && k.z * d > 8);
      if (this.tired(t) < lim && safe) this.changeLine(t);
    }
  }
  /** A changing player heads for the bench; defence waits for the forwards. */
  toBench(p) {
    const k = this.puck, t = p.team; if (p.role > 3 && this.players.some((q) => q.team === t && q.next && q.role < 4 && !q.out)) return false;
    if (k.passTo === p || (k.owner && k.owner.team !== t && k.z * p.dir < -6)) return false;
    const bz = (t ? -7 : 7) + (p.role - 3) * .9; this.seek(p, -hx + .5, bz, 1); p.sprint = true; if (p.x < -hx + 1 && Math.abs(p.z - bz) < 1.2) { p.side = -1; p.hopT = 1; p.charge = 0; } return true;
  }
  unbox(p) { p.out = 0; p.side = 1; p.hopT = .5; p.z = p.team ? -3 : 3; this.emit('unbox', { p }); }
  penalty(p, name) { if (this.so || this.players.some((q) => q.team === p.team && (q.out || q.pen))) return; if (this.job === 'ref' && !this.calling) { this.emit('foul', { p, name }); return; } p.pen = name; this.whistle('PENALTY'); this.emit('penalty', { p, name, secs: this.pim }); }

  call(p, name) { this.calling = true; this.penalty(p, name); this.calling = false; }
  breakaway(dt) {
    const o = this.puck.owner; this.brkT = Math.max(0, (this.brkT || 0) - dt); if (!o || !o.role || o.z * o.dir < -6 || o.z * o.dir > goalZ - 2 || !this.g(1 - o.team)) { this.brk = -1; return; } if (this.on.some((q) => q.team !== o.team && q.role && q.down < .1 && (q.z * q.dir) * -1 > o.z * o.dir - 1.2)) { this.brk = -1; return; }
    if (this.brk !== o.id && !this.brkT) { this.brkT = 8; this.emit('breakaway', { p: o }); } this.brk = o.id;
  }
  crunch(p, v, nx, nz) { if (v > 4.2 && (p.down > .3 || p.stun > 0 || v > 6.5) && !(this.time - p.crT < 1)) { p.crT = this.time; this.emit('crunch', { p, speed: v, nx, nz }); } }

  /* ---- fights ---- */
  startFight(a, b) {
    this.phase = 'fight'; this.fightN++; this.fight = { a, b, hp: [1, 1], t: 0, ang: 0, ai: 1.2 }; const mx = clamp((a.x + b.x) / 2, -9, 9), mz = clamp((a.z + b.z) / 2, -22, 22); Object.assign(this.fight, { x: mx, z: mz });
    for (const p of [a, b]) { p.down = p.stun = p.checkT = p.punch = p.hurt = p.block = 0; p.fight = 1; this.stat(p.info, p.team, 'fights'); }
    for (const p of this.on) if (!p.fight && hyp(p.x - mx, p.z - mz) < 4.5) { const s = Math.atan2(p.x - mx, p.z - mz); p.x = clamp(mx + Math.sin(s) * 5, -hx + .6, hx - .6); p.z = mz + Math.cos(s) * 5; }
    this.emit('fight', { a, b });
  }
  swing(i) {
    const f = this.fight, p = i ? f.b : f.a, o = i ? f.a : f.b; if (p.punch > 0 || p.hurt > .25 || p.block > 0) return; p.punch = 1; p.fist = -p.fist; p.hitDone = false;
  }
  stepFight(dt) {
    const f = this.fight, i = this.input; f.t += dt; f.ang += dt * .35;
    [f.a, f.b].forEach((p, n) => {
      const s = n ? -1 : 1, d = .5 + (p.hurt > 0 ? p.hurt * .12 : 0) - (p.punch > .3 ? .06 : 0), q = 1 - Math.exp(-dt * 9), ox = p.x, oz = p.z; p.x += (f.x + Math.sin(f.ang) * d * s - p.x) * q; p.z += (f.z + Math.cos(f.ang) * d * s - p.z) * q; p.vx = (p.x - ox) / dt * .4; p.vz = (p.z - oz) / dt * .4; p.wx = p.wz = 0; p.rot = f.ang + (n ? 0 : Math.PI);
      p.hurt = Math.max(0, p.hurt - dt * 2.2); p.block = Math.max(0, p.block - dt); const before = p.punch; p.punch = Math.max(0, p.punch - dt / .42);
      if (before > .55 && p.punch <= .55 && !p.hitDone) { p.hitDone = true; const o = n ? f.a : f.b, blocked = o.block > 0; const dmg = blocked ? .02 : (.09 + this.rnd() * .07) * (n && this.human ? DIFFICULTY[1].steal * (.7 + this.diff[1].steal * .35) : 1); f.hp[1 - n] = Math.max(0, f.hp[1 - n] - dmg); if (!blocked) { o.hurt = 1; o.punch = 0; } else p.hurt = .45; this.emit('punch', { p, o, blocked }); }
    });
    if (f.t > .8) {
      if (this.human) { if (i.shootDown) this.swing(0); if (i.passTap && f.a.punch <= 0) f.a.block = .45; } else if (this.rnd() < dt * 1.6) this.swing(0);
      f.ai -= dt; if (f.ai <= 0) { f.ai = (.75 - (this.human ? this.diff[1].steal * .22 : .2)) * (.6 + this.rnd()); if (this.rnd() < .22) f.b.block = .4; else this.swing(1); }
    }
    if (Math.min(...f.hp) <= 0 || f.t > 22) {
      const w = f.hp[0] >= f.hp[1] ? 0 : 1, lose = w ? f.a : f.b, win = w ? f.b : f.a; lose.down = 1; lose.fight = 0; win.fight = 0; win.celeb = 1; this.en[w] = this.en[w].map((e) => Math.min(1, e + .4));
      this.fight = null; this.phase = 'dead'; this.phaseT = 3.2; this.hero = null; this.emit('fightEnd', { winner: w, p: win });
    }
  }

  /* ---- shootout ---- */
  startShootout() { this.so = { turn: 0, res: [[], []], t: 0 }; this.build([0, 1]); this.soSetup(); this.emit('shootout'); }
  soSetup() {
    const s = this.so, t = s.turn, k = this.puck; for (const p of this.players) {
      Object.assign(p, { vx: 0, vz: 0, wx: 0, wz: 0, charge: 0, shotT: 0, down: 0, stun: 0, celeb: 0, bfly: 0, reach: 0, noPick: 0, stamina: 1, next: 0, hopT: 0, hop: 0 }); const act = p.role ? p.team === t : p.team !== t; p.out = act ? 0 : Infinity;
      if (p.role) { const ri = 1 + (s.res[p.team].length * 4) % 15; if (p.ri !== ri) this.swap(p, ri); }
      if (!act) { p.x = -hx + 1.1; p.z = (p.team ? -7 : 7) + (p.role ? 1.4 : 0); p.rot = Math.PI / 2; } else if (p.role) { p.x = 0; p.z = -p.dir * 2.2; p.rot = p.dir > 0 ? 0 : Math.PI; } else { p.x = 0; p.z = -p.dir * (goalZ - 1); p.rot = p.dir > 0 ? 0 : Math.PI; }
    }
    this.refresh(); const sh = this.lead(t); Object.assign(k, { x: 0, y: .03, z: 0, vx: 0, vy: 0, vz: 0, owner: null, passTo: null, shot: null, caught: null, inNet: 0, leak: 0, last: sh, chain: [sh] }); s.t = 0; s.shooter = sh; sh.think = .8; this.ctrl = this.human && !t ? sh.id : -1; this.phase = 'soready'; this.phaseT = 1.7; this.emit('soReady', { team: t, p: sh });
  }
  soDone(good) { if (this.phase !== 'play') return; const s = this.so; s.res[s.turn].push(good); if (good && this.mode === 'shootout') this.score[s.turn]++; this.phase = 'dead'; this.phaseT = 1e9; this.nextSpot = null; this.hero = null; for (const p of this.on) p.celeb = (good ? p === s.shooter : !p.role) ? 1 : 0; this.emit('soResult', { team: s.turn, good, p: s.shooter }); }
  soNext() {
    const s = this.so, [A, B] = s.res, sum = (a) => a.filter(Boolean).length, a = sum(A), b = sum(B), n = Math.max(3, A.length, B.length);
    if (a > b + n - B.length || b > a + n - A.length || (A.length === B.length && A.length >= 3 && a !== b)) { if (this.mode !== 'shootout') this.score[a > b ? 0 : 1]++; this.finish(); } else { s.turn = 1 - s.turn; this.soSetup(); }
  }
  stepSo(dt) { // one attempt is over once the puck is saved, stopped, past the net, or time runs out
    const s = this.so, k = this.puck, z = k.z * s.shooter.dir; s.t += dt; const sp = hyp(k.vx, k.vz); s.loose = !k.owner && s.shooter.noPick <= 0 && s.shot ? (s.loose || 0) + dt : 0; if (!k.owner && this.phase === 'play') s.shot = s.shot || !!k.shot; if (k.owner) s.shot = false;
    if (z > goalZ + .2 && !k.inNet || (s.shot && (sp < 3 || s.t > 14)) || s.t > 15 || (s.shot && !k.shot && s.loose > .5)) this.soDone(false);
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  bladePos(p) { // where the stick blade meets the ice
    const s = Math.sin(p.rot), c = Math.cos(p.rot), lx = p.hand * .42, lz = 1.22;
    return [p.x + c * lx + s * lz, p.z - s * lx + c * lz];
  }
  faceoff(spot) {
    const [fx, fz] = FACEOFF_SPOTS[spot];
    this.spot = spot; this.phase = 'faceoff'; this.phaseT = 2.4; this.foPress = null; this.fight = null; this.puck.caught = null; this.brk = -1;
    for (let t = 0; t < 2; t++) { // between whistles the bench can change freely
      if (this.tired(t) < .62 && !this.players.some((p) => p.team === t && p.next)) this.changeLine(t);
      for (const p of this.players) if (p.team === t && p.next && !p.out) this.swap(p, p.next);
    }
    for (const p of this.players) { p.hopT = p.hop = p.fight = p.punch = p.hurt = 0; if (p.pen) { p.out = this.pim; p.pen = null; } if (p.out) { p.x = hx + 1.2; p.z = p.team ? -3 : 3; p.rot = -Math.PI / 2; p.vx = p.vz = p.wx = p.wz = p.celeb = p.down = 0; } }
    this.refresh(); const leads = [this.lead(0), this.lead(1)];
    for (const p of this.on) {
      const d = p.dir, back = -d;
      const at = [[0, back * (goalZ - .9), true], [fx, fz + back * 1.55], [fx - 5, fz + back * 1.9], [fx + 5, fz + back * 1.9], [fx - 3.6, fz + back * 6], [fx + 3.6, fz + back * 6], [fx - 1.5, fz + back * 4]][leads.includes(p) ? 1 : p.role];
      p.x = at[2] ? 0 : clamp(at[0], -hx + 1, hx - 1); p.z = clamp(at[1], -goalZ + .9, goalZ - .9);
      p.vx = p.vz = 0; p.rot = d > 0 ? 0 : Math.PI; p.charge = p.shotT = p.passT = p.checkT = p.down = p.stun = p.celeb = p.bfly = p.noPick = 0; p.stamina = 1;
    }
    Object.assign(this.puck, { x: fx, y: 1.1, z: fz, vx: 0, vy: 0, vz: 0, owner: null, passTo: null, shot: null, inNet: 0, leak: 0, last: null, chain: [] });
    if (this.human) this.ctrl = leads[0].id;
    this.emit('faceoff');
  }
  whistle(reason) {
    if (this.phase !== 'play') return; if (this.so) { this.soDone(false); return; }
    this.phase = 'dead'; this.phaseT = reason === 'PENALTY' ? 2.8 : 1.5; this.emit('whistle', { reason });
    let best = 0, bd = 1e9;
    FACEOFF_SPOTS.forEach(([x, z], i) => { const d = hyp(x - this.puck.x, z - this.puck.z); if (d < bd) { bd = d; best = i; } });
    this.nextSpot = best;
  }
  setOwner(p) {
    const k = this.puck;
    if (k.owner === p) return;
    k.owner = p; k.passTo = null; k.shot = null;
    if (k.last !== p) {
      if (k.last && k.last.team !== p.team) k.chain = [];
      k.chain = k.chain.filter((q) => q !== p); k.chain.push(p); if (k.chain.length > 3) k.chain.shift();
    }
    k.last = p; p.contested = 0; p.think = .25 + this.rnd() * .3;
    if (this.human && p.team === 0 && p.role) this.ctrl = p.id;
    this.emit('pickup', { p });
    if (p.oneT > 0 && p.z * p.dir > 0 && p.z * p.dir < goalZ - 1) { p.oneT = 0; this.emit('onetimer', { p }); this.shoot(p, .85, Math.abs(this.input.mx) > .25 ? Math.sign(this.input.mx) * (gw - .2) : null, .3 + this.rnd() * .8); }
  }
  release(p, vx, vy, vz, wait = .35) {
    const k = this.puck; k.owner = null; k.last = p; p.noPick = wait; p.charge = 0;
    const [bx, bz] = this.bladePos(p);
    k.x = clamp(bx, -hx + .2, hx - .2); k.z = bz; k.y = .05; k.vx = vx; k.vy = vy; k.vz = vz;
  }
  shoot(p, power, aimX = null, aimY = null) {
    const k = this.puck, gz = p.dir * goalZ, rate = force(this.teams[p.team].shot) / 100, d = this.diff[p.team];
    const dist = Math.max(1.5, hyp(p.x, gz - p.z)), goalie = this.g(1 - p.team);
    if (aimX === null) aimX = !goalie ? 0 : (goalie.x > p.x * .12 ? -1 : 1) * (gw - .22);
    if (aimY === null) aimY = this.rnd() < .45 ? .2 : .75 + this.rnd() * .45;
    const err = (.16 + dist * .032) * (1.75 - rate) * (1 + power * .35) / d.shot;
    const tx = aimX + (this.rnd() + this.rnd() - 1) * err * 1.5, ty = clamp(aimY + (this.rnd() + this.rnd() - 1) * err * .7, .05, 2.1);
    const speed = 23 + power * 15 + rate * 3, [bx, bz] = this.bladePos(p);
    const dx = tx - bx, dz = gz - bz, L = hyp(dx, dz) || 1, t = L / speed;
    this.release(p, dx / L * speed, (ty + 4.9 * t * t) / t * (ty > .3 ? 1 : .2), dz / L * speed, .5);
    k.passTo = null; p.shotT = .5; p.shotPower = power;
    k.shot = { by: p, tx, ty, t: 0, counted: false, chain: k.chain.slice() };
    if (p.role) this.stat(p.info, p.team, 'shots');
    if (goalie) goalie.react = .24 - force(this.teams[1 - p.team].goalie) * .0012 + this.rnd() * .06;
    if (goalie) goalie.guess = tx + (this.rnd() - .5) * ((this.so ? 3.6 : 1.15) / d.shot);
    this.emit('shot', { p, power });
  }
  bestPass(p, ix, iz, human) {
    let best = null, bs = -1e9;
    for (const m of this.on) {
      if (m.team !== p.team || m === p || !m.role || m.down > .1 || m.next) continue;
      const dx = m.x - p.x, dz = m.z - p.z, d = hyp(dx, dz); if (d < 2.5 || d > 34) continue;
      let s = -Math.abs(d - 10) * .12;
      if (human && (ix || iz)) s += (dx * ix + dz * iz) / d * 7; else s += dz * p.dir * .22;
      for (const o of this.on) if (o.team !== p.team) { // interception lane
        const u = clamp(((o.x - p.x) * dx + (o.z - p.z) * dz) / (d * d), 0, 1), q = hyp(p.x + dx * u - o.x, p.z + dz * u - o.z);
        if (u > .08 && q < 1.7) s -= (1.7 - q) * 2.6;
      }
      if (s > bs) { bs = s; best = m; }
    }
    return [best, bs];
  }
  pass(p, m) {
    const sp = 19, d = hyp(m.x - p.x, m.z - p.z), t = d / sp;
    const tx = clamp(m.x + m.vx * t * .75, -hx + .8, hx - .8), tz = m.z + m.vz * t * .75, [bx, bz] = this.bladePos(p);
    const dx = tx - bx, dz = tz - bz, L = hyp(dx, dz) || 1;
    this.release(p, dx / L * sp, 0, dz / L * sp, .4);
    p.passT = .3; this.puck.passTo = m; this.puck.shot = null;
    if (this.human && p.team === 0) this.ctrl = m.id;
    this.emit('pass', { p });
  }
  tryCheck(p) { if (p.checkT > 0 || p.stun > 0 || p.down > 0) return; p.checkT = .55; const s = Math.sin(p.rot), c = Math.cos(p.rot); p.vx += s * 4; p.vz += c * 4; }
  switchPlayer() {
    let best = null, bd = 1e9; const k = this.puck;
    for (const p of this.on) if (!p.team && p.role && p.id !== this.ctrl && p.down < .1) {
      const d = (p.next ? 30 : 0) + hyp(p.x - k.x - k.vx * .3, p.z - k.z - k.vz * .3) + (p.z < k.z ? 3 : 0); if (d < bd) { bd = d; best = p; }
    }
    if (best) { if (this.players[this.ctrl]) this.players[this.ctrl].charge = 0; this.ctrl = best.id; }
  }

  /* input: {mx,mz (-1..1 world), sprint, shoot (held), shootUp, passTap, checkTap, switchTap} */
  step(dt, input) {
    this.time += dt; this.input = input || { mx: 0, mz: 0 };
    if (this.over) { this.move(dt, true); return; }
    this.refresh(); if (this.phase === 'play' && !this.so) this.breakaway(dt);
    if (this.phase === 'fight') { this.stepFight(dt); this.move(dt, true); return; }
    if (this.phase === 'soready') { this.phaseT -= dt; if (this.phaseT <= 0) { this.phase = 'play'; this.so.shot = false; this.setOwner(this.so.shooter); this.emit('soGo'); } return; }
    if (this.phase === 'faceoff') { this.stepFaceoff(dt); return; }
    if (this.phase === 'dead') {
      this.phaseT -= dt; this.move(dt, true); this.stepPuck(dt);
      if (this.phaseT <= 0 && this.nextSpot !== null) this.faceoff(this.nextSpot);
      return;
    }
    if (!this.so) this.clock -= dt; this.lines(dt); this.refresh();
    if (this.puck.owner) this.stats[this.puck.owner.team].poss += dt;
    // Let a shot already on its way finish before the horn.
    if (!this.so && this.clock <= 0 && !(this.puck.shot && this.clock > -.8)) { this.clock = 0; this.endPeriod(); return; }
    if (this.human) this.control(dt); if (this.guests) this.guestStep(dt);
    this.ai(dt); this.move(dt, false); this.contact(dt);
    for (let i = 0; i < 3; i++) if (this.phase === 'play') this.stepPuck(dt / 3);
    if (this.so && this.phase === 'play') this.stepSo(dt);
  }
  endPeriod() {
    if (this.period >= 3 && this.score[0] !== this.score[1]) { this.finish(); return; }
    this.phase = 'dead'; this.phaseT = 1e9; this.nextSpot = null; this.emit('periodEnd', { period: this.period });
  }
  nextPeriod() {
    for (const t of [0, 1]) if (!this.g(t)) this.pullGoalie(t);
    if (this.period >= 4) { this.startShootout(); return; }
    for (const p of this.players) { p.out = 0; p.pen = null; } this.en = this.en.map((a) => a.map(() => 1)); this.period++; if (this.period === 4 && this.mode === '5v5') this.build([0, 1, 3, 4]);
    this.clock = this.period > 3 ? Math.max(60, this.periodSeconds / 2) : this.periodSeconds; this.faceoff(0); }
  finish() {
    this.over = true; this.phase = 'dead'; const w = this.score[0] > this.score[1] ? 0 : 1;
    this.hero = null; for (const p of this.players) { p.celeb = p.team === w ? 1 : 0; p.celly = [0, 3, 4][p.id % 3]; p.out = p.hopT = p.hop = 0; if (Math.abs(p.x) > hx - .6) p.x = Math.sign(p.x) * (hx - .8); }
    this.emit('final', { winner: w });
  }
  stepFaceoff(dt) {
    this.phaseT -= dt; const i = this.input, k = this.puck;
    if (this.human && (this.job === 'team' || this.job === 'skater' && this.mine()?.role === 1) && this.phaseT < 1.6 && (i.passTap || i.shootDown) && this.foPress === null) this.foPress = this.phaseT;
    k.y = this.phaseT > .35 ? 1.1 : Math.max(.03, 1.1 * (this.phaseT / .35));
    if (this.phaseT > 0) return;
    let win = .5 + (this.teams[0].ovr - this.teams[1].ovr) * .006;
    if (this.human && this.foPress !== null) win = this.foPress < .45 ? .9 : .25;
    const t = this.rnd() < win ? 0 : 1, c = this.lead(t), ds = this.on.filter((p) => p.team === t && p.role && p !== c), dd = ds.filter((p) => p.role > 3), d = (dd.length ? dd : ds)[Math.floor(this.rnd() * (dd.length || ds.length))];
    this.stats[t].faceoffs++; this.phase = 'play';
    const L = hyp(d.x - k.x, d.z - k.z) || 1; k.vx = (d.x - k.x) / L * 11; k.vz = (d.z - k.z) / L * 11; k.y = .03; k.last = c; k.passTo = d; k.chain = [c];
    for (const q of [0, 1]) { const l = this.lead(q); l.passT = .3; l.noPick = .6; }
    if (this.human && t === 0) this.ctrl = d.id;
    this.emit('drop', { team: t, timed: this.foPress !== null && this.foPress < .45 });
  }

  control(dt) {
    const i = this.input, k = this.puck; if (i.lineTap) this.changeLine(0);
    let p = this.players[this.ctrl]; if (p && !this.so && (p.out || p.hopT || this.off(p))) { this.switchPlayer(); p = this.players[this.ctrl]; }
    if (!p || p.out || p.hopT || this.off(p)) return;
    p.wx = i.mx; p.wz = i.mz; p.sprint = !!i.sprint; if (this.job === 'skater') p.energy = Math.max(.42, p.energy);
    if (p.down > .05 || p.stun > 0) { p.charge = 0; return; }
    if (k.owner === p) {
      if (i.passTap) { const [m] = this.bestPass(p, i.mx, i.mz, true); if (m) { this.pass(p, m); return; } }
      if (i.shoot) p.charge = Math.min(1, p.charge + dt * 1.25 + (p.charge ? 0 : .06));
      if (i.shootUp && p.charge > 0) {
        if ((goalZ + p.z) < -.2 || p.z > 12) { // behind the net or deep in own end: rim it out
          const dx = p.wx || Math.sin(p.rot), dz = p.wz || Math.cos(p.rot), L = hyp(dx, dz) || 1, s = 16 + p.charge * 12;
          p.shotPower = p.charge; p.shotT = .45; this.release(p, dx / L * s, 1.5, dz / L * s, .5); this.emit('shot', { p, power: .3 });
        } else this.shoot(p, p.charge, Math.abs(i.mx) > .25 ? Math.sign(i.mx) * (gw - .2) : null, p.charge > .35 ? .35 + p.charge * .85 : .16);
      }
    } else {
      p.charge = 0; p.oneT = Math.max(0, p.oneT - dt); if (k.passTo === p && (i.shootDown || i.shoot)) { p.oneT = .5; return; }
      if (i.checkTap || i.shootDown) this.tryCheck(p);
      if (this.job === 'skater' && !this.so) { const o = k.owner; if (i.passTap && o && !o.team && o !== p && hyp(o.x - p.x, o.z - p.z) > 1.5) { this.emit('ask', { p }); this.pass(o, p); } }
      else if (i.switchTap || (i.passTap && !(k.passTo === p))) this.switchPlayer();
      else if (k.owner ? k.owner.team === 1 : !k.passTo) { // hand control over once clearly out of the play
        const d = hyp(p.x - k.x, p.z - k.z); p.away = d > 11 ? (p.away || 0) + dt : 0; if (p.away > .9) { p.away = 0; this.switchPlayer(); }
      }
      // Gentle magnetism onto a pass so receiving feels natural.
      if (k.passTo === p && hyp(i.mx, i.mz) < .2) this.seek(p, ...this.intercept(p), 1);
    }
  }
  /** Co-op/versus guests: each holds one role on a team; same verbs as the main player. */
  guestStep(dt) {
    const k = this.puck; for (const g of this.guests) {
      const i = g.input, p = this.guestPlayer(g); if (!p) { i.shootDown = i.shootUp = i.passTap = 0; continue; }
      p.wx = i.mx; p.wz = i.mz; p.sprint = !!i.sprint;
      if (p.down <= .05 && p.stun <= 0) { if (k.owner === p) {
        if (i.passTap) { const [m] = this.bestPass(p, i.mx, i.mz, true); if (m) this.pass(p, m); } else { if (i.shoot) p.charge = Math.min(1, p.charge + dt * 1.25 + (p.charge ? 0 : .06)); if (i.shootUp && p.charge > 0) this.shoot(p, p.charge, Math.abs(i.mx) > .25 ? Math.sign(i.mx) * (gw - .2) : null, p.charge > .35 ? .35 + p.charge * .85 : .16); }
      } else { p.charge = 0; if (i.shootDown) this.tryCheck(p); } } i.shootDown = i.shootUp = i.passTap = 0;
    }
  }
  guestPlayer(g) { // on the versus side a guest follows the puck like the main player does
    const ok = (p) => p && !p.out && !p.hopT && !this.off(p) && p.role && p.team === g.team && p.id !== this.ctrl && !this.guests.some((o) => o !== g && o.pid === p.id), k = this.puck, cur = this.players[g.pid];
    if (k.owner && k.owner !== cur && ok(k.owner)) { g.pid = k.owner.id; return k.owner; } if (k.passTo && ok(k.passTo)) { g.pid = k.passTo.id; return k.passTo; }
    if (ok(cur) && !(g.input.passTap && k.owner !== cur)) return cur;
    let b = null, bd = 1e9; for (const p of this.on) if (ok(p) && p !== cur) { const d = hyp(p.x - k.x, p.z - k.z); if (d < bd) { bd = d; b = p; } } if (b) { b.charge = 0; g.pid = b.id; g.input.passTap = 0; } return b || (ok(cur) ? cur : null);
  }
  seek(p, x, z, urgency = 1) {
    const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz), m = clamp(d / 1.6, 0, 1) * urgency;
    if (d < .12) { p.wx = p.wz = 0; } else { p.wx = dx / d * m; p.wz = dz / d * m; }
  }
  intercept(p) {
    const k = this.puck; let t = 0;
    for (let i = 0; i < 10; i++) { const x = k.x + k.vx * t, z = k.z + k.vz * t; if (hyp(x - p.x, z - p.z) < 8.5 * t + .6) break; t += .12; }
    return [clamp(k.x + k.vx * t, -hx + .6, hx - .6), clamp(k.z + k.vz * t, -hz + .6, hz - .6)];
  }
  ai(dt) {
    const k = this.puck, own = k.owner, order = [0, 1].map((t) => this.on.filter((p) => p.team === t && p.role && p.down < .1 && !(p.next && !p.stay))
      .map((p) => { const [x, z] = own ? [k.x, k.z] : this.intercept(p); return [hyp(p.x - x, p.z - z), p]; }).sort((a, b) => a[0] - b[0]).map((a) => a[1]));
    for (const p of this.on) {
      if (!p.role) { this.goalie(p, dt); continue; }
      if (this.off(p)) { p.stay = !this.toBench(p); if (!p.stay) { p.charge = 0; continue; } }
      if (p.id === this.ctrl || this.guests && this.guests.some((g) => g.pid === p.id && g.team === p.team)) continue;
      p.sprint = false;
      if (p === own) { this.carry(p, dt); continue; }
      p.charge = 0;
      const rank = order[p.team].indexOf(p), D = this.diff[p.team], userOnIt = this.human && p.team === 0 && this.ctrl >= 0;
      if (!own) {
        const chase = k.passTo ? k.passTo === p || (k.passTo.team !== p.team && rank === 0) : rank === 0 || (userOnIt && rank === 1);
        if (chase) { const [x, z] = this.intercept(p); this.seek(p, x, z, 1); p.sprint = true; continue; }
      }
      const attacking = own ? own.team === p.team : k.last && k.last.team === p.team;
      if (attacking) {
        const L = LANES[p.role], pz = k.z * p.dir; let a = clamp(pz + L.a, -goalZ + 4, p.role > 3 ? 11 : goalZ - 3), x = L.x;
        if (pz > 9 && p.role === 1 && own !== p) { x = -Math.sign(k.x || 1) * 1.4; a = goalZ - 3.2; } // net-front
        if (pz > 9 && p.role < 4 && p.role > 1) { a = goalZ - 7 + Math.sin(this.time * .6 + p.role) * 4; x = L.x * (.75 + .2 * Math.sin(this.time * .9 + p.id)); }
        this.seek(p, x + Math.sin(this.time * .7 + p.id * 2) * 1.1, a * p.dir, .95); p.sprint = p.z * p.dir < a - 7;
      } else {
        const pressure = rank === 0 || (userOnIt && rank === 1 && hyp(p.x - k.x, p.z - k.z) < 9);
        if (pressure) {
          const lead = own ? .3 : 0; let tx = k.x + (own ? own.vx * lead : 0), tz = k.z + (own ? own.vz * lead : 0);
          const gap = hyp(p.x - tx, p.z - tz); if (p.z * p.dir > k.z * p.dir && gap > 2) tz += -p.dir * 1.6; // stay goal side
          this.seek(p, tx, tz, D.speed); p.sprint = gap > 4;
          if (own && gap < 1.9 && this.rnd() < dt * .8 * D.steal && hyp(p.vx, p.vz) > 4) { p.rot = Math.atan2(own.x - p.x, own.z - p.z); this.tryCheck(p); }
        } else {
          const F = DEF[p.role], own_g = -p.dir * goalZ; let tz = own_g + (k.z - own_g) * F.a, tx = F.x * .75 + k.x * .35;
          if ((k.z - own_g) * p.dir < 14) { // mark a man in our own end
            let m = null, md = 9; for (const o of this.on) if (o.team !== p.team && o.role && o !== own) { const d = hyp(o.x - tx, o.z - tz); if (d < md) { md = d; m = o; } }
            if (m) { tx = m.x * .85 + k.x * .05; tz = m.z - p.dir * .9; }
          }
          this.seek(p, tx, tz, .92 * D.speed); p.sprint = hyp(p.x - tx, p.z - tz) > 8;
        }
      }
    }
  }
  carry(p, dt) {
    const D = this.diff[p.team], gz = p.dir * goalZ, dist = hyp(p.x, gz - p.z); p.think -= dt;
    let near = null, nd = 1e9;
    for (const o of this.on) if (o.team !== p.team && o.role && o.down < .1) { const d = hyp(o.x - p.x, o.z - p.z) + ((o.z - p.z) * p.dir < -.5 ? 1.5 : 0); if (d < nd) { nd = d; near = o; } }
    if (p.charge > 0) { p.charge += dt * 1.7; p.wx *= .9; p.wz *= .9; if (p.charge >= p.windup) this.shoot(p, clamp(p.windup, .1, 1)); return; }
    let tx = p.x * .35, tz = gz - p.dir * 3;
    if (p.z * p.dir > goalZ - 2.2) { tx = p.x > 0 ? 5 : -5; tz = gz - p.dir * 6; if (Math.abs(p.x) < 3.4) { tx = Math.sign(p.x || 1) * 5; tz = p.z; } }
    if (near && nd < 5.5 && (near.z - p.z) * p.dir > -.6) tx = p.x + (p.x > near.x ? 1 : -1) * 4.5 * (Math.abs(p.x) > 9.5 ? -1 : 1);
    if (this.so) tx = Math.sin(this.time * 2.1) * (dist > 9 ? 2.4 : 1.1);
    this.seek(p, clamp(tx, -11, 11), tz, .95 * D.speed); p.sprint = nd > 5;
    if (p.think > 0) return; p.think = D.think * (.6 + this.rnd() * .8);
    const front = (gz - p.z) * p.dir > 1.6, angle = Math.abs(p.x) / Math.max(1, (gz - p.z) * p.dir);
    if (front && angle < 1.5) {
      const want = !this.g(1 - p.team) && dist < 45 ? .5 : dist < 6 ? .62 : dist < 11 ? .3 : dist < 17 ? .1 : 0;
      if (this.rnd() < want) { p.charge = .02; p.windup = dist < 6 ? .15 : .25 + this.rnd() * .5; return; }
    }
    const [m, s] = this.bestPass(p, 0, 0, false);
    if (m && s > -.5 && this.rnd() < (nd < 2.6 ? .55 : nd < 5 ? .16 : .05) + (m.role < 4 && (m.z - p.z) * p.dir > 5 ? .1 : 0)) this.pass(p, m);
  }
  goalie(g, dt) {
    const k = this.puck, gz = -g.dir * goalZ, D = this.diff[g.team], rate = force(this.teams[g.team].goalie) / 100;
    if (g.down > .05) return;
    if (this.so && this.human && !g.team) { // you play the goalie against their shooters
      const i = this.input, ox = g.x; g.x = clamp(g.x + i.mx * 5.6 * dt, -gw - .2, gw + .2); g.z = gz + g.dir * 1.05; g.vx = (g.x - ox) / dt; g.vz = 0; g.bfly += clamp((i.shoot ? 1 : 0) - g.bfly, -dt * 4, dt * 8); g.reach += (i.mx - g.reach) * Math.min(1, dt * 8); g.reachY = k.shot ? clamp(k.shot.ty, .2, 1.5) : .7;
      const b = g.dir > 0 ? 0 : Math.PI; g.rot = b + clamp(angDiff(Math.atan2(k.x - g.x, k.z - g.z), b), -1, 1); return;
    }
    if (this.job === 'goalie' && !g.team && !this.so) { // yours: slide, challenge, drop, and move the puck
      const i = this.input, ox = g.x, oz = g.z, idle = Math.abs(i.mx) < .15, A = Math.atan2(k.x, (k.z - gz) * g.dir), ax = clamp(Math.sin(A) * 1.25, -gw + .1, gw - .1); if (k.owner === g) { g.hold = (g.hold || 0) + dt; if (i.passTap || g.hold > 2.6) { const [m] = this.bestPass(g, i.mx, i.mz, true); if (m) this.pass(g, m); } } else g.hold = 0;
      g.x = clamp(g.x + (idle ? clamp(ax - g.x, -1, 1) * 2.1 : i.mx * 6.2) * dt, -gw - .4, gw + .4); const wz = gz + g.dir * (.95 + Math.max(0, -i.mz) * 1.5); g.z += clamp(wz - g.z, -4 * dt, 4 * dt); g.vx = (g.x - ox) / dt; g.vz = (g.z - oz) / dt; g.bfly += clamp((i.shoot ? 1 : 0) - g.bfly, -dt * 3.6, dt * 8); const lx = k.shot ? clamp((k.shot.tx ?? 0) - g.x, -1, 1) * Math.cos(g.rot) : 0; g.reach += ((k.shot && k.z * -g.dir > 8 ? lx : i.mx * Math.cos(g.rot) * .5) - g.reach) * Math.min(1, dt * 9); g.reachY = k.shot ? clamp(k.shot.ty, .2, 1.5) : .7;
      const b = g.dir > 0 ? 0 : Math.PI; g.rot = b + clamp(angDiff(Math.atan2(k.x - g.x, k.z - g.z), b), -1, 1); return;
    }
    if (k.owner === g) { g.think -= dt; if (g.think < 0) { const [m] = this.bestPass(g, 0, 0, false); if (m) this.pass(g, m); } return; }
    const dz = Math.max(.6, (k.z - gz) * g.dir), a = Math.atan2(k.x, dz), out = clamp(1.25 - dz * .012, .7, 1.2);
    let tx = clamp(Math.sin(a) * 1.35, -gw + .1, gw - .1), tz = gz + g.dir * Math.max(.45, Math.cos(a) * out), want = 0, sp = 4.6 * (.55 + rate * .5) * D.goalie;
    if ((k.z - gz) * g.dir < 0) { tx = Math.sign(k.x) * (gw - .25); tz = gz + g.dir * .4; }
    const sh = k.shot; g.reach *= .9;
    if (sh && sh.by.team !== g.team) {
      g.react -= dt;
      if (g.react < 0) {
        const f = clamp((tz - k.z) / ((gz - k.z) || 1), 0, 1), bx = k.x; tx = clamp(bx + (g.guess - bx) * f, -gw, gw); sp *= 1.45; want = sh.ty < .8 || dz < 5 ? 1 : .25;
        g.reach = clamp((tx - g.x) * 1.6, -1, 1); g.reachY = clamp(sh.ty, .2, 1.5);
      }
    } else if (dz < 4 && Math.abs(k.x) < 2.5) want = .55;
    g.bfly += clamp(want - g.bfly, -dt * 3, dt * 7);
    const dx = tx - g.x, d2 = tz - g.z, L = hyp(dx, d2), m = Math.min(L, sp * dt); g.vx = L ? dx / L * m / dt : 0; g.vz = L ? d2 / L * m / dt : 0;
    if (L > 1e-4) { g.x += dx / L * m; g.z += d2 / L * m; }
    const face = Math.atan2(k.x - g.x, k.z - g.z), base = g.dir > 0 ? 0 : Math.PI; g.rot = base + clamp(angDiff(face, base), -1.15, 1.15);
    // Smother or play a loose puck in the crease
    if (!k.owner && !sh && this.phase === 'play' && hyp(k.x - g.x, k.z - g.z) < .95 && hyp(k.vx, k.vz) < 9 && k.y < .5 && g.noPick <= 0) {
      const crowd = this.on.some((o) => o.team !== g.team && hyp(o.x - g.x, o.z - g.z) < 3.4);
      if (crowd) { g.bfly = 1; k.vx = k.vz = 0; this.whistle('COVERED'); } else { this.setOwner(g); g.think = .35; }
    }
  }

  move(dt, dead) {
    const k = this.puck;
    for (const p of this.on) {
      if (p.fight) continue;
      p.noPick = Math.max(0, p.noPick - dt); p.shotT = Math.max(0, p.shotT - dt); p.passT = Math.max(0, p.passT - dt); p.checkT = Math.max(0, p.checkT - dt); p.stun = Math.max(0, p.stun - dt);
      if (p.down > 0) p.down = Math.max(0, p.down - dt * .62);
      if (!p.role && !(dead && p.celeb)) { if (dead) p.vx = p.vz = 0; continue; }
      if (dead) {
        if (p.celeb && this.hero) { const a = p.id * 1.1; p === this.hero ? (p.wx = Math.sin(this.time * .8) * .5, p.wz = -p.dir * .35) : this.seek(p, this.hero.x + Math.sin(a) * 1.5, this.hero.z + Math.cos(a) * 1.5, .8); if (!p.role) { p.wx = p.wz = 0; } }
        else if (p.celeb) { const a = p.id * 1.05 + this.time * .12; p.role ? this.seek(p, Math.sin(a) * 3, Math.cos(a) * 3, .55) : (p.wx = p.wz = 0); } else { p.wx *= .96; p.wz *= .96; p.wx *= .5; p.wz *= .5; }
      }
      const rate = .82 + force(this.teams[p.team].speed) * .0021, D = this.diff[p.team];
      const canSprint = p.sprint && p.stamina > .03; p.stamina = clamp(p.stamina + (canSprint && hyp(p.wx, p.wz) > .3 ? -dt * .2 : dt * .16), 0, 1);
      let max = 9.1 * (.86 + .14 * Math.min(1, p.energy * 1.6)) * rate * D.speed * (canSprint ? 1.27 : 1) * (k.owner === p ? .93 : 1) * (p.charge > .15 ? .72 : 1);
      if (p.down > .05) max = 0; if (p.stun > 0) max *= .45; if (p.checkT > 0) max *= 1.25;
      const wl = Math.max(1, hyp(p.wx, p.wz)), tx = p.wx / wl * max, tz = p.wz / wl * max, dx = tx - p.vx, dz = tz - p.vz, L = hyp(dx, dz);
      const v0 = hyp(p.vx, p.vz), idle = hyp(p.wx, p.wz) < .1; let edge = 0, brake = 0;
      if (p.down > .05 || v0 < 1.4 || idle) { const m = Math.min(L, (p.down > .05 ? 7 : idle ? 6 : 21) * dt); if (L > 1e-5) { p.vx += dx / L * m; p.vz += dz / L * m; } }
      else { // blades: push along the glide, carve across it, or dig in and stop
        const ux = p.vx / v0, uz = p.vz / v0, al = dx * ux + dz * uz, lx = dx - ux * al, lz = dz - uz * al, l = hyp(lx, lz), hard = tx * ux + tz * uz < -.2 * max; brake = hard && v0 > 3 ? 1 : 0;
        const a = Math.sign(al) * Math.min(Math.abs(al), (al > 0 ? 19 * (1 - .35 * v0 / Math.max(1, max)) : hard ? 29 : 14) * dt), b = Math.min(l, (hard ? 16 : 25) * dt); p.vx += ux * a; p.vz += uz * a; if (l > 1e-5) { p.vx += lx / l * b; p.vz += lz / l * b; edge = (lx * uz - lz * ux) / l * Math.min(1, b / dt / 25) * Math.min(1, v0 / 6); }
      }
      p.edge = (p.edge || 0) + (edge - (p.edge || 0)) * Math.min(1, dt * 9); p.brake = (p.brake || 0) + (brake - (p.brake || 0)) * Math.min(1, dt * 12);
      p.x += p.vx * dt; p.z += p.vz * dt; this.bound(p);
      const sp = hyp(p.vx, p.vz); let face = p.rot;
      const toPuck = Math.atan2(k.x - p.x, k.z - p.z);
      if (p.charge > 0 && k.owner === p && p.id === this.ctrl || p.charge > 0) face = Math.atan2(-p.x * .9, p.dir * goalZ - p.z);
      else if (k.owner === p) face = hyp(p.wx, p.wz) > .15 ? Math.atan2(p.wx, p.wz) : p.rot;
      else if (!dead && (sp < 3 || (k.owner && k.owner.team !== p.team && sp < 6.5 && hyp(k.x - p.x, k.z - p.z) < 7))) face = toPuck;
      else if (sp > .6) face = Math.atan2(p.vx, p.vz);
      if (p.down <= .05 && p.shotT < .2) p.rot += clamp(angDiff(face, p.rot), -dt * 9, dt * 9);
    }
    const P = this.on;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const a = P[i], b = P[j]; if (a.down > .3 || b.down > .3) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = hyp(dx, dz), R = .84; if (d >= R || d < 1e-5) continue;
      const o = (R - d) / d, wa = !a.role ? 0 : !b.role ? 1 : .5; a.x -= dx * o * wa; a.z -= dz * o * wa; b.x += dx * o * (1 - wa); b.z += dz * o * (1 - wa);
      if (!dead) this.hit(a, b, dx / d, dz / d); this.bound(a); this.bound(b);
    }
  }
  hit(a, b, nx, nz) {
    if (a.team === b.team || !a.role || !b.role) return;
    const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    for (const [h, v, s] of [[a, b, 1], [b, a, -1]]) if (h.checkT > 0 && !h.landed) {
      const near = this.puck.owner === v || hyp(v.x - this.puck.x, v.z - this.puck.z) < 3; if (!near) continue;
      h.landed = true; setTimeoutSim(this, h); const big = rel > 6.5 || this.rnd() < .35;
      v.vx += nx * s * (big ? 7 : 3.5); v.vz += nz * s * (big ? 7 : 3.5); h.vx *= .4; h.vz *= .4;
      if (big) { v.down = 1; } else v.stun = .7;
      this.stats[h.team].hits++; this.stat(h.info, h.team, 'hits'); const late = this.puck.owner !== v && hyp(v.x - this.puck.x, v.z - this.puck.z) > 1.5; this.emit('hit', { p: h, victim: v, big });
      if (this.puck.owner === v) { v.noPick = .9; this.puck.owner = null; this.puck.last = v; v.charge = 0; this.puck.vx = nx * s * 5 + (this.rnd() - .5) * 5; this.puck.vz = nz * s * 5 + (this.rnd() - .5) * 5; this.puck.y = .04; }
      if (this.phase === 'play' && !this.so) {
        if (late && this.rnd() < .55) this.penalty(h, this.rnd() < .6 ? 'Interference' : 'Roughing');
        else if (big && this.fights && this.fightN < 2 && this.rnd() < .09) { const [x, y] = h.team ? [v, h] : [h, v]; this.whistle('SCRUM'); this.phaseT = 1e9; this.emit('challenge', { a: x, b: y }); }
      }
      return;
    }
  }
  bound(p) {
    const r = .48, bx = hx - r, bz = hz - r, cx = hx - corner, cz = hz - corner, c = corner - r;
    if (Math.abs(p.x) > cx && Math.abs(p.z) > cz) {
      const sx = Math.sign(p.x), sz = Math.sign(p.z), dx = p.x - sx * cx, dz = p.z - sz * cz, d = hyp(dx, dz);
      if (d > c) { const n = [dx / d, dz / d], v = p.vx * n[0] + p.vz * n[1]; p.x = sx * cx + n[0] * c; p.z = sz * cz + n[1] * c; if (v > 0) { this.crunch(p, v, ...n); p.vx -= n[0] * v; p.vz -= n[1] * v; } }
    } else { if (Math.abs(p.x) > bx) { this.crunch(p, Math.abs(p.vx), Math.sign(p.x), 0); p.x = Math.sign(p.x) * bx; p.vx = 0; } if (Math.abs(p.z) > bz) { this.crunch(p, Math.abs(p.vz), 0, Math.sign(p.z)); p.z = Math.sign(p.z) * bz; p.vz = 0; } }
    if (p.role) for (const s of [-1, 1]) { // skaters go around the net
      const x0 = gw + .35, za = goalZ - .25, zb = goalZ + gd + .35, z = p.z * s;
      if (Math.abs(p.x) < x0 && z > za && z < zb) { const e = [x0 - Math.abs(p.x), z - za, zb - z], m = Math.min(...e); if (m === e[0]) p.x = (p.x < 0 ? -1 : 1) * x0; else p.z = s * (m === e[1] ? za : zb); }
    }
  }
  contact(dt) { // poke checks and loose-puck pickups
    const k = this.puck, own = k.owner;
    for (const p of this.on) if (p.checkT <= 0) p.landed = false;
    if (own) {
      own.contested = 0; if (!own.role) return;
      for (const p of this.on) if (p.team !== own.team && p.role && p.down < .1 && p.noPick <= 0 && p.stun <= 0) {
        const [bx, bz] = this.bladePos(p), d = Math.min(hyp(bx - k.x, bz - k.z), hyp(p.x - k.x, p.z - k.z)); if (d > .95) continue;
        own.contested = 1; const user = p.id === this.ctrl, D = this.diff[p.team], prot = own.id === this.ctrl ? .8 : 1;
        if (this.rnd() < dt * (user ? 2.4 : .75 * D.steal) * prot * (force(this.teams[p.team].defense) / 82)) {
          own.noPick = .7; own.charge = 0; k.owner = null; k.last = p; k.vx = (this.rnd() - .5) * 6 + p.vx * .5; k.vz = (this.rnd() - .5) * 6 + p.vz * .5; this.emit('poke', { p }); if (this.rnd() < (this.job === 'ref' ? .045 : .012) && !this.so) { own.down = 1; this.penalty(p, this.rnd() < .5 ? 'Tripping' : 'Hooking'); } return;
        }
      }
      return;
    }
    if (k.inNet || k.y > .55) return;
    const sp = hyp(k.vx, k.vz); let best = null, bd = .85;
    for (const p of this.on) if (p.role && p.down < .1 && p.noPick <= 0 && !(p.next && !p.stay)) {
      const [bx, bz] = this.bladePos(p); let d = Math.min(hyp(bx - k.x, bz - k.z), hyp(p.x - k.x, p.z - k.z) + .1);
      if (k.passTo === p) d -= .45; if (sp > 21 && k.passTo !== p) d += .45; if (d < bd) { bd = d; best = p; }
    }
    if (!best) return;
    if (sp > 21 && k.shot && k.shot.by.team === best.team && best !== k.shot.by && !k.shot.tip && k.z * best.dir > goalZ - 7) { k.shot.tip = true; if (this.rnd() < .5) { k.vx += (this.rnd() - .5) * 7; k.vy += this.rnd() * 2.5; k.vz *= .9; const g = this.g(1 - best.team); if (g) g.react = Math.max(g.react, .1); this.emit('tip', { p: best }); } best.noPick = .3; return; }
    if (sp > 21 && k.shot) { if (k.shot.by.team !== best.team && this.rnd() < .35) { k.vx *= -.25; k.vz *= -.25; k.vx += (this.rnd() - .5) * 8; k.shot = null; best.noPick = .25; this.emit('block', { p: best }); } else best.noPick = .2; return; }
    this.setOwner(best);
  }
  goal(z) {
    const k = this.puck, t = z < 0 ? 0 : 1; if (this.so) { k.inNet = Math.sign(z); k.shot = null; k.owner = null; this.soDone(true); return; } this.score[t]++;
    let chain = (k.shot ? k.shot.chain : k.chain).filter((p) => p.team === t && p.role), by = k.shot && k.shot.by.team === t ? k.shot.by : chain[chain.length - 1];
    if (!by || !by.role) by = this.lead(t);
    if (k.shot && !k.shot.counted) this.stats[t].shots++;
    const snap = (p) => ({ info: p.info, team: p.team }), hero = by, assists = chain.filter((p) => p !== by).slice(-2).reverse().map(snap); by = snap(by); this.stat(by.info, t, 'goals'); assists.forEach((q) => this.stat(q.info, t, 'assists'));
    const pp = this.players.some((p) => p.team !== t && p.out > 0) && !this.players.some((p) => p.team === t && p.out > 0); if (pp) this.players.forEach((p) => { if (p.team !== t && p.out) p.out = .001; });
    hero.celly = Math.floor(this.rnd() * 5); this.stats[t].goals.push({ by, assists, pp, period: this.period, clock: this.clock });
    this.phase = 'dead'; this.phaseT = 1e9; this.nextSpot = null; this.hero = hero; k.inNet = Math.sign(z); k.shot = null; k.passTo = null;
    for (const p of this.players) { p.celeb = p.team === t ? 1 : 0; p.charge = 0; }
    this.emit('goal', { team: t, by, assists, pp });
  }
  afterGoal() { this.hero = null; for (const p of this.players) if (p.out && p.out < .01) p.out = 0; if (this.period > 3) this.finish(); else this.faceoff(0); }

  stepPuck(dt) {
    const k = this.puck;
    if (k.owner) {
      const p = k.owner, [bx, bz] = this.bladePos(p), sp = hyp(p.vx, p.vz), w = Math.sin(this.time * 9) * (sp > 2 ? .16 : .05), f = 1 - Math.exp(-dt * 26);
      let tx = bx + Math.cos(p.rot) * w, tz = bz - Math.sin(p.rot) * w;
      if (p.charge > .1) { tx -= Math.sin(p.rot) * .35; tz -= Math.cos(p.rot) * .35; }
      const ox = k.x, oz = k.z, W = 34; k.vx += ((tx - k.x) * W * W - 2 * W * .8 * (k.vx - p.vx)) * dt; k.vz += ((tz - k.z) * W * W - 2 * W * .8 * (k.vz - p.vz)) * dt; k.x += k.vx * dt; k.z += k.vz * dt; if (hyp(k.x - tx, k.z - tz) > 1.1) { k.x += (tx - k.x) * f; k.z += (tz - k.z) * f; } k.y = .03;
      const q = { x: k.x, z: k.z, vx: 0, vz: 0, role: 1 }; const r = PUCK_R; this.boards(q, r); k.x = q.x; k.z = q.z;
      if (Math.abs(k.z) > goalZ - .02 && Math.abs(k.z) < goalZ + gd && Math.abs(k.x) < gw) { // tuck-in / stay out of the cage
        if (Math.abs(oz) <= goalZ && p.role && p.dir === Math.sign(k.z)) { k.owner = null; k.shot = null; this.goal(k.z); return; } k.x = ox; k.z = Math.sign(k.z) * Math.min(Math.abs(oz), goalZ - .05);
      }
      k.vy = 0; return;
    }
    const ox = k.x, oy = k.y, oz = k.z, sp = hyp(k.vx, k.vz);
    if (k.shot) { k.shot.t += dt; if (k.shot.t > 1.6 || sp < 6) k.shot = null; }
    k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt; k.vy -= 9.8 * dt;
    if (k.y < .03) { k.y = .03; k.vy = k.vy < -1.5 ? -k.vy * .35 : 0; }
    if (k.y < .06) { const f = Math.exp(-dt * .42); k.vx *= f; k.vz *= f; const s = hyp(k.vx, k.vz); if (s > 0) { const n = Math.max(0, s - dt * .5) / s; k.vx *= n; k.vz *= n; } }
    if (k.inNet) { // rattling around in the twine
      const s = k.inNet, z = k.z * s, r = .12;
      if (Math.abs(k.x) > gw - r) { k.x = Math.sign(k.x) * (gw - r); k.vx *= -.25; k.vz *= .6; }
      if (z > goalZ + gd * .72 - k.y * .2) { if (k.vz * s > 2) this.emit('net', { side: s, x: k.x, y: k.y, speed: k.vz * s }); k.z = s * (goalZ + gd * .72 - k.y * .2); k.vz *= -.12; k.vx *= .4; }
      if (z < goalZ + .15) { k.z = s * (goalZ + .15); k.vz = Math.abs(k.vz) * s * .2; }
      if (k.y > gh - .1) { k.y = gh - .1; k.vy = 0; } k.vx *= Math.exp(-dt * 3); k.vz *= Math.exp(-dt * 3); return;
    }
    // Goalie save test in the plane of the goalie
    for (const g of this.on) {
      if (g.role) continue;
      const rx = (oz - g.z), nx = (k.z - g.z); if (rx * nx > 0 && Math.abs(nx) > .22) continue; if (k.vz * g.dir > 0) continue; if (k.leak === g.id + 1) continue; if (g.down > .1) continue;
      const w = .4 + g.bfly * .42, h = 1.72 - g.bfly * .42, dx = Math.abs(k.x - g.x); const glove = g.reach * (k.x - g.x) > 0 ? .3 * Math.abs(g.reach) : 0;
      if (dx > w + glove + .06 || k.y > h) continue;
      const five = this.rnd() < (g.bfly < .5 && dx < .16 && k.y < .4 ? .4 : (this.so ? .38 : .14) / this.diff[g.team].goalie); if (five && sp > 10) { k.leak = g.id + 1; continue; }
      const sh = k.shot; if (sh && sh.by.team !== g.team) { if (!sh.counted) this.stats[1 - g.team].shots++; this.stats[g.team].saves++; this.stat(g.info, g.team, 'saves'); const lx = (k.x - g.x) * Math.cos(g.rot) - (k.z - g.z) * Math.sin(g.rot), kind = k.y > .6 || sh.ty > .75 ? (lx * g.hand < .06 ? 'glove' : 'blocker') : 'pad'; g.snag = kind === 'glove' ? 1 : 0; this.emit('save', { p: g, speed: sp, kind }); if (kind === 'glove' && this.rnd() < .7) { k.shot = k.passTo = null; k.vx = k.vz = k.vy = 0; k.caught = g; if (this.so) { this.soDone(false); return; } if (this.phase === 'play') { this.whistle('SAVE'); return; } } }
      k.shot = null; k.passTo = null; k.last = k.last || g;
      if (this.so) { k.vx *= -.2; k.vz = g.dir * 5; this.soDone(false); return; }
      if (sp < 8 || this.rnd() < .34) { k.vx = k.vz = 0; k.z = g.z + g.dir * .5; k.y = .05; if (this.phase === 'play' && sh) { this.whistle('SAVE'); return; } }
      else { const side = Math.sign(k.x - g.x || this.rnd() - .5), q = 5 + this.rnd() * 6; k.vx = side * q * (.5 + this.rnd()); k.vz = g.dir * q * .7; k.vy = this.rnd() * 2; k.z = g.z + g.dir * .55; g.noPick = .35; }
      return;
    }
    // Goal frame
    for (const s of [-1, 1]) {
      const za = oz * s, zb = k.z * s;
      if (za < goalZ && zb >= goalZ) {
        const f = (goalZ - za) / (zb - za), x = ox + (k.x - ox) * f, y = oy + (k.y - oy) * f, ax = Math.abs(x);
        const post = Math.abs(ax - gw) < .13 && y < gh + .1, bar = Math.abs(y - gh) < .11 && ax < gw + .1;
        if (post || bar) { k.z = s * (goalZ - .12); k.vz *= -.55; k.vx = post ? k.vx * .5 + (ax > gw ? 1 : -1) * Math.sign(x) * 5 : k.vx; if (bar) k.vy = Math.abs(k.vy) * .4 + 1.5; k.leak = 0; if (k.shot) this.emit('post'); k.shot = null; return; }
        if (ax < gw && y < gh) { if (this.phase === 'play') this.goal(s); else k.inNet = s; return; }
      }
      const z = k.z * s; // outside of the cage
      if (Math.abs(k.x) < gw && z > goalZ && z < goalZ + gd && k.y < gh) {
        if (za >= goalZ + gd) { k.z = s * (goalZ + gd + .02); k.vz *= -.4; } else { k.x = Math.sign(ox || 1) * (gw + .02); k.vx *= -.4; }
      }
    }
    if (Math.abs(k.z) < goalZ - 3) k.leak = 0;
    const v = hyp(k.vx, k.vz); if (this.boards(k, PUCK_R) && v > 5) this.emit('boards', { speed: v });
  }
  boards(k, r) {
    const cx = hx - corner, cz = hz - corner, c = corner - r; let hit = false;
    if (Math.abs(k.x) > cx && Math.abs(k.z) > cz) {
      const sx = Math.sign(k.x), sz = Math.sign(k.z), dx = k.x - sx * cx, dz = k.z - sz * cz, d = hyp(dx, dz);
      if (d > c) { const nx = dx / d, nz = dz / d, v = k.vx * nx + k.vz * nz; k.x = sx * cx + nx * c; k.z = sz * cz + nz * c; if (v > 0) { k.vx -= nx * v * 1.55; k.vz -= nz * v * 1.55; hit = v > 3; } }
    } else {
      if (Math.abs(k.x) > hx - r) { hit = Math.abs(k.vx) > 3; k.x = Math.sign(k.x) * (hx - r); if (k.vx * k.x > 0) k.vx *= -.62; }
      if (Math.abs(k.z) > hz - r) { hit = Math.abs(k.vz) > 3; k.z = Math.sign(k.z) * (hz - r); if (k.vz * k.z > 0) k.vz *= -.62; }
    }
    return hit;
  }
}
function setTimeoutSim(sim, h) { h.checkT = Math.min(h.checkT, .25); }
