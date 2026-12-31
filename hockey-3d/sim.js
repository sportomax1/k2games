// Pure hockey simulation: no rendering, no DOM. Runs headless for balancing.
// World: x across the rink, z along it, y up (metres). Team 0 attacks -z, team 1 +z.
export const RINK = { hx: 13, hz: 30, corner: 7.5, goalZ: 26, gw: 1.3, gh: 1.45, gd: 1.15, blue: 8 };
const { hx, hz, corner, goalZ, gw, gh, gd } = RINK;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hyp = Math.hypot;
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const PUCK_R = .1;

export const DIFFICULTY = [
  { name: 'Rookie', speed: .86, steal: .55, shot: .7, goalie: .8, think: .5 },
  { name: 'Pro', speed: .95, steal: .85, shot: .9, goalie: .94, think: .3 },
  { name: 'All-Star', speed: 1.03, steal: 1.15, shot: 1.05, goalie: 1.05, think: .18 },
];
// Even-strength home positions, as attack-space (x, distance ahead of the puck)
const LANES = [null, { x: 0, a: 1 }, { x: -7, a: 4 }, { x: 7, a: 4 }, { x: -4.5, a: -8 }, { x: 4.5, a: -8 }];
const DEF = [null, { x: 0, a: .45 }, { x: -6, a: .62 }, { x: 6, a: .62 }, { x: -2.8, a: .2 }, { x: 2.8, a: .2 }];
export const FACEOFF_SPOTS = [[0, 0], [-6.7, -20], [6.7, -20], [-6.7, 20], [6.7, 20], [-6.7, -6.5], [6.7, -6.5], [-6.7, 6.5], [6.7, 6.5]];

export class Sim {
  constructor(teams, { difficulty = 1, periodSeconds = 120, human = true, random = Math.random } = {}) {
    this.teams = teams; this.human = human; this.rnd = random;
    this.diff = human ? [{ ...DIFFICULTY[1], speed: 1, goalie: .97 }, DIFFICULTY[difficulty]] : [DIFFICULTY[1], DIFFICULTY[1]];
    this.periodSeconds = periodSeconds; this.period = 1; this.clock = periodSeconds; this.time = 0;
    this.score = [0, 0]; this.over = false;
    this.stats = [0, 1].map(() => ({ shots: 0, hits: 0, saves: 0, faceoffs: 0, poss: 0, goals: [] }));
    this.events = []; this.players = [];
    for (let t = 0; t < 2; t++) for (let i = 0; i < 6; i++) {
      const r = teams[t].roster[i];
      this.players.push({ id: t * 6 + i, team: t, role: i, dir: t ? 1 : -1, info: r, hand: r.hand,
        x: 0, z: 0, vx: 0, vz: 0, rot: 0, charge: 0, shotT: 0, passT: 0, checkT: 0, down: 0, stun: 0, stamina: 1, celeb: 0, bfly: 0,
        noPick: 0, think: this.rnd(), wx: 0, wz: 0, sprint: false, react: 0, reach: 0, reachY: 0, contested: 0 });
    }
    this.puck = { x: 0, y: .03, z: 0, vx: 0, vy: 0, vz: 0, owner: null, last: null, chain: [], passTo: null, shot: null, inNet: 0, leak: 0 };
    this.ctrl = human ? 1 : -1; this.input = { mx: 0, mz: 0 };
    this.faceoff(0);
  }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  bladePos(p) { // where the stick blade meets the ice
    const s = Math.sin(p.rot), c = Math.cos(p.rot), lx = p.hand * .42, lz = 1.22;
    return [p.x + c * lx + s * lz, p.z - s * lx + c * lz];
  }
  faceoff(spot) {
    const [fx, fz] = FACEOFF_SPOTS[spot];
    this.spot = spot; this.phase = 'faceoff'; this.phaseT = 2.4; this.foPress = null;
    for (const p of this.players) {
      const d = p.dir, back = -d;
      const at = [[0, back * (goalZ - .9), true], [fx, fz + back * 1.55], [fx - 5, fz + back * 1.9], [fx + 5, fz + back * 1.9], [fx - 3.6, fz + back * 6], [fx + 3.6, fz + back * 6]][p.role];
      p.x = at[2] ? 0 : clamp(at[0], -hx + 1, hx - 1); p.z = clamp(at[1], -goalZ + .9, goalZ - .9);
      p.vx = p.vz = 0; p.rot = d > 0 ? 0 : Math.PI; p.charge = p.shotT = p.passT = p.checkT = p.down = p.stun = p.celeb = p.bfly = p.noPick = 0; p.stamina = 1;
    }
    Object.assign(this.puck, { x: fx, y: 1.1, z: fz, vx: 0, vy: 0, vz: 0, owner: null, passTo: null, shot: null, inNet: 0, leak: 0, last: null, chain: [] });
    if (this.human) this.ctrl = 1;
    this.emit('faceoff');
  }
  whistle(reason) {
    if (this.phase !== 'play') return;
    this.phase = 'dead'; this.phaseT = 1.5; this.emit('whistle', { reason });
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
  }
  release(p, vx, vy, vz, wait = .35) {
    const k = this.puck; k.owner = null; k.last = p; p.noPick = wait; p.charge = 0;
    const [bx, bz] = this.bladePos(p);
    k.x = clamp(bx, -hx + .2, hx - .2); k.z = bz; k.y = .05; k.vx = vx; k.vy = vy; k.vz = vz;
  }
  shoot(p, power, aimX = null, aimY = null) {
    const k = this.puck, gz = p.dir * goalZ, rate = this.teams[p.team].shot / 100, d = this.diff[p.team];
    const dist = Math.max(1.5, hyp(p.x, gz - p.z)), goalie = this.players[(1 - p.team) * 6];
    if (aimX === null) aimX = (goalie.x > p.x * .12 ? -1 : 1) * (gw - .22);
    if (aimY === null) aimY = this.rnd() < .45 ? .2 : .75 + this.rnd() * .45;
    const err = (.16 + dist * .032) * (1.75 - rate) * (1 + power * .35) / d.shot;
    const tx = aimX + (this.rnd() + this.rnd() - 1) * err * 1.5, ty = clamp(aimY + (this.rnd() + this.rnd() - 1) * err * .7, .05, 2.1);
    const speed = 23 + power * 15 + rate * 3, [bx, bz] = this.bladePos(p);
    const dx = tx - bx, dz = gz - bz, L = hyp(dx, dz) || 1, t = L / speed;
    this.release(p, dx / L * speed, (ty + 4.9 * t * t) / t * (ty > .3 ? 1 : .2), dz / L * speed, .5);
    k.passTo = null; p.shotT = .5; p.shotPower = power;
    k.shot = { by: p, tx, ty, t: 0, counted: false, chain: k.chain.slice() };
    goalie.react = .24 - this.teams[1 - p.team].goalie * .0012 + this.rnd() * .06;
    goalie.guess = tx + (this.rnd() - .5) * (1.15 / d.shot);
    this.emit('shot', { p, power });
  }
  bestPass(p, ix, iz, human) {
    let best = null, bs = -1e9;
    for (const m of this.players) {
      if (m.team !== p.team || m === p || !m.role || m.down > .1) continue;
      const dx = m.x - p.x, dz = m.z - p.z, d = hyp(dx, dz); if (d < 2.5 || d > 34) continue;
      let s = -Math.abs(d - 10) * .12;
      if (human && (ix || iz)) s += (dx * ix + dz * iz) / d * 7; else s += dz * p.dir * .22;
      for (const o of this.players) if (o.team !== p.team) { // interception lane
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
    for (const p of this.players) if (!p.team && p.role && p.id !== this.ctrl && p.down < .1) {
      const d = hyp(p.x - k.x - k.vx * .3, p.z - k.z - k.vz * .3) + (p.z < k.z ? 3 : 0); if (d < bd) { bd = d; best = p; }
    }
    if (best) { this.players[this.ctrl].charge = 0; this.ctrl = best.id; }
  }

  /* input: {mx,mz (-1..1 world), sprint, shoot (held), shootUp, passTap, checkTap, switchTap} */
  step(dt, input) {
    this.time += dt; this.input = input || { mx: 0, mz: 0 };
    if (this.over) { this.move(dt, true); return; }
    if (this.phase === 'faceoff') { this.stepFaceoff(dt); return; }
    if (this.phase === 'dead') {
      this.phaseT -= dt; this.move(dt, true); this.stepPuck(dt);
      if (this.phaseT <= 0 && this.nextSpot !== null) this.faceoff(this.nextSpot);
      return;
    }
    this.clock -= dt;
    if (this.puck.owner) this.stats[this.puck.owner.team].poss += dt;
    // Let a shot already on its way finish before the horn.
    if (this.clock <= 0 && !(this.puck.shot && this.clock > -.8)) { this.clock = 0; this.endPeriod(); return; }
    if (this.human) this.control(dt);
    this.ai(dt); this.move(dt, false); this.contact(dt);
    for (let i = 0; i < 3; i++) if (this.phase === 'play') this.stepPuck(dt / 3);
  }
  endPeriod() {
    if (this.period >= 3 && this.score[0] !== this.score[1]) { this.finish(); return; }
    this.phase = 'dead'; this.phaseT = 1e9; this.nextSpot = null; this.emit('periodEnd', { period: this.period });
  }
  nextPeriod() { this.period++; this.clock = this.period > 3 ? Math.max(60, this.periodSeconds / 2) : this.periodSeconds; this.faceoff(0); }
  finish() {
    this.over = true; this.phase = 'dead'; const w = this.score[0] > this.score[1] ? 0 : 1;
    for (const p of this.players) p.celeb = p.team === w ? 1 : 0;
    this.emit('final', { winner: w });
  }
  stepFaceoff(dt) {
    this.phaseT -= dt; const i = this.input, k = this.puck;
    if (this.human && this.phaseT < 1.6 && (i.passTap || i.shootDown) && this.foPress === null) this.foPress = this.phaseT;
    k.y = this.phaseT > .35 ? 1.1 : Math.max(.03, 1.1 * (this.phaseT / .35));
    if (this.phaseT > 0) return;
    let win = .5 + (this.teams[0].ovr - this.teams[1].ovr) * .006;
    if (this.human && this.foPress !== null) win = this.foPress < .45 ? .9 : .25;
    const t = this.rnd() < win ? 0 : 1, c = this.players[t * 6 + 1], d = this.players[t * 6 + (this.rnd() < .5 ? 4 : 5)];
    this.stats[t].faceoffs++; this.phase = 'play';
    const L = hyp(d.x - k.x, d.z - k.z) || 1; k.vx = (d.x - k.x) / L * 11; k.vz = (d.z - k.z) / L * 11; k.y = .03; k.last = c; k.passTo = d; k.chain = [c];
    this.players[1].passT = this.players[7].passT = .3; this.players[1].noPick = this.players[7].noPick = .6;
    if (this.human && t === 0) this.ctrl = d.id;
    this.emit('drop', { team: t, timed: this.foPress !== null && this.foPress < .45 });
  }

  control(dt) {
    const p = this.players[this.ctrl], i = this.input, k = this.puck; if (!p) return;
    p.wx = i.mx; p.wz = i.mz; p.sprint = !!i.sprint;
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
      p.charge = 0;
      if (i.checkTap || i.shootDown) this.tryCheck(p);
      if (i.switchTap || (i.passTap && !(k.passTo === p))) this.switchPlayer();
      else if (k.owner ? k.owner.team === 1 : !k.passTo) { // hand control over once clearly out of the play
        const d = hyp(p.x - k.x, p.z - k.z); p.away = d > 11 ? (p.away || 0) + dt : 0; if (p.away > .9) { p.away = 0; this.switchPlayer(); }
      }
      // Gentle magnetism onto a pass so receiving feels natural.
      if (k.passTo === p && hyp(i.mx, i.mz) < .2) this.seek(p, ...this.intercept(p), 1);
    }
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
    const k = this.puck, own = k.owner, order = [0, 1].map((t) => this.players.filter((p) => p.team === t && p.role && p.down < .1)
      .map((p) => { const [x, z] = own ? [k.x, k.z] : this.intercept(p); return [hyp(p.x - x, p.z - z), p]; }).sort((a, b) => a[0] - b[0]).map((a) => a[1]));
    for (const p of this.players) {
      if (!p.role) { this.goalie(p, dt); continue; }
      if (p.id === this.ctrl) continue;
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
            let m = null, md = 9; for (const o of this.players) if (o.team !== p.team && o.role && o !== own) { const d = hyp(o.x - tx, o.z - tz); if (d < md) { md = d; m = o; } }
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
    for (const o of this.players) if (o.team !== p.team && o.role && o.down < .1) { const d = hyp(o.x - p.x, o.z - p.z) + ((o.z - p.z) * p.dir < -.5 ? 1.5 : 0); if (d < nd) { nd = d; near = o; } }
    if (p.charge > 0) { p.charge += dt * 1.7; p.wx *= .9; p.wz *= .9; if (p.charge >= p.windup) this.shoot(p, clamp(p.windup, .1, 1)); return; }
    let tx = p.x * .35, tz = gz - p.dir * 3;
    if (p.z * p.dir > goalZ - 2.2) { tx = p.x > 0 ? 5 : -5; tz = gz - p.dir * 6; if (Math.abs(p.x) < 3.4) { tx = Math.sign(p.x || 1) * 5; tz = p.z; } }
    if (near && nd < 5.5 && (near.z - p.z) * p.dir > -.6) tx = p.x + (p.x > near.x ? 1 : -1) * 4.5 * (Math.abs(p.x) > 9.5 ? -1 : 1);
    this.seek(p, clamp(tx, -11, 11), tz, .95 * D.speed); p.sprint = nd > 5;
    if (p.think > 0) return; p.think = D.think * (.6 + this.rnd() * .8);
    const front = (gz - p.z) * p.dir > 1.6, angle = Math.abs(p.x) / Math.max(1, (gz - p.z) * p.dir);
    if (front && angle < 1.5) {
      const want = dist < 6 ? .62 : dist < 11 ? .3 : dist < 17 ? .1 : 0;
      if (this.rnd() < want) { p.charge = .02; p.windup = dist < 6 ? .15 : .25 + this.rnd() * .5; return; }
    }
    const [m, s] = this.bestPass(p, 0, 0, false);
    if (m && s > -.5 && this.rnd() < (nd < 2.6 ? .55 : nd < 5 ? .16 : .05) + (m.role < 4 && (m.z - p.z) * p.dir > 5 ? .1 : 0)) this.pass(p, m);
  }
  goalie(g, dt) {
    const k = this.puck, gz = -g.dir * goalZ, D = this.diff[g.team], rate = this.teams[g.team].goalie / 100;
    if (g.down > .05) return;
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
      const crowd = this.players.some((o) => o.team !== g.team && hyp(o.x - g.x, o.z - g.z) < 3.4);
      if (crowd) { g.bfly = 1; k.vx = k.vz = 0; this.whistle('COVERED'); } else { this.setOwner(g); g.think = .35; }
    }
  }

  move(dt, dead) {
    const k = this.puck;
    for (const p of this.players) {
      p.noPick = Math.max(0, p.noPick - dt); p.shotT = Math.max(0, p.shotT - dt); p.passT = Math.max(0, p.passT - dt); p.checkT = Math.max(0, p.checkT - dt); p.stun = Math.max(0, p.stun - dt);
      if (p.down > 0) p.down = Math.max(0, p.down - dt * .62);
      if (!p.role && !(dead && p.celeb)) { if (dead) p.vx = p.vz = 0; continue; }
      if (dead) {
        if (p.celeb && this.hero) { const a = p.id * 1.1; p === this.hero ? (p.wx = Math.sin(this.time * .8) * .5, p.wz = -p.dir * .35) : this.seek(p, this.hero.x + Math.sin(a) * 1.5, this.hero.z + Math.cos(a) * 1.5, .8); if (!p.role) { p.wx = p.wz = 0; } }
        else if (p.celeb) { const a = p.id * 1.05 + this.time * .12; p.role ? this.seek(p, Math.sin(a) * 3, Math.cos(a) * 3, .55) : (p.wx = p.wz = 0); } else { p.wx *= .96; p.wz *= .96; p.wx *= .5; p.wz *= .5; }
      }
      const rate = .82 + this.teams[p.team].speed * .0021, D = this.diff[p.team];
      const canSprint = p.sprint && p.stamina > .03; p.stamina = clamp(p.stamina + (canSprint && hyp(p.wx, p.wz) > .3 ? -dt * .2 : dt * .16), 0, 1);
      let max = 9.1 * rate * D.speed * (canSprint ? 1.27 : 1) * (k.owner === p ? .93 : 1) * (p.charge > .15 ? .72 : 1);
      if (p.down > .05) max = 0; if (p.stun > 0) max *= .45; if (p.checkT > 0) max *= 1.25;
      const wl = Math.max(1, hyp(p.wx, p.wz)), tx = p.wx / wl * max, tz = p.wz / wl * max, dx = tx - p.vx, dz = tz - p.vz, L = hyp(dx, dz);
      const acc = p.down > .05 ? 7 : hyp(p.wx, p.wz) < .1 ? 8 : 21, m = Math.min(L, acc * dt);
      if (L > 1e-5) { p.vx += dx / L * m; p.vz += dz / L * m; }
      p.x += p.vx * dt; p.z += p.vz * dt; this.bound(p);
      const sp = hyp(p.vx, p.vz); let face = p.rot;
      const toPuck = Math.atan2(k.x - p.x, k.z - p.z);
      if (p.charge > 0 && k.owner === p && p.id === this.ctrl || p.charge > 0) face = Math.atan2(-p.x * .9, p.dir * goalZ - p.z);
      else if (k.owner === p) face = hyp(p.wx, p.wz) > .15 ? Math.atan2(p.wx, p.wz) : p.rot;
      else if (!dead && (sp < 3 || (k.owner && k.owner.team !== p.team && sp < 6.5 && hyp(k.x - p.x, k.z - p.z) < 7))) face = toPuck;
      else if (sp > .6) face = Math.atan2(p.vx, p.vz);
      if (p.down <= .05 && p.shotT < .2) p.rot += clamp(angDiff(face, p.rot), -dt * 9, dt * 9);
    }
    const P = this.players;
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) {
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
      this.stats[h.team].hits++; this.emit('hit', { p: h, victim: v, big });
      if (this.puck.owner === v) { v.noPick = .9; this.puck.owner = null; this.puck.last = v; v.charge = 0; this.puck.vx = nx * s * 5 + (this.rnd() - .5) * 5; this.puck.vz = nz * s * 5 + (this.rnd() - .5) * 5; this.puck.y = .04; }
      return;
    }
  }
  bound(p) {
    const r = .48, bx = hx - r, bz = hz - r, cx = hx - corner, cz = hz - corner, c = corner - r;
    if (Math.abs(p.x) > cx && Math.abs(p.z) > cz) {
      const sx = Math.sign(p.x), sz = Math.sign(p.z), dx = p.x - sx * cx, dz = p.z - sz * cz, d = hyp(dx, dz);
      if (d > c) { const n = [dx / d, dz / d], v = p.vx * n[0] + p.vz * n[1]; p.x = sx * cx + n[0] * c; p.z = sz * cz + n[1] * c; if (v > 0) { p.vx -= n[0] * v; p.vz -= n[1] * v; } }
    } else { if (Math.abs(p.x) > bx) { p.x = Math.sign(p.x) * bx; p.vx = 0; } if (Math.abs(p.z) > bz) { p.z = Math.sign(p.z) * bz; p.vz = 0; } }
    if (p.role) for (const s of [-1, 1]) { // skaters go around the net
      const x0 = gw + .35, za = goalZ - .25, zb = goalZ + gd + .35, z = p.z * s;
      if (Math.abs(p.x) < x0 && z > za && z < zb) { const e = [x0 - Math.abs(p.x), z - za, zb - z], m = Math.min(...e); if (m === e[0]) p.x = (p.x < 0 ? -1 : 1) * x0; else p.z = s * (m === e[1] ? za : zb); }
    }
  }
  contact(dt) { // poke checks and loose-puck pickups
    const k = this.puck, own = k.owner;
    for (const p of this.players) if (p.checkT <= 0) p.landed = false;
    if (own) {
      own.contested = 0; if (!own.role) return;
      for (const p of this.players) if (p.team !== own.team && p.role && p.down < .1 && p.noPick <= 0 && p.stun <= 0) {
        const [bx, bz] = this.bladePos(p), d = Math.min(hyp(bx - k.x, bz - k.z), hyp(p.x - k.x, p.z - k.z)); if (d > .95) continue;
        own.contested = 1; const user = p.id === this.ctrl, D = this.diff[p.team], prot = own.id === this.ctrl ? .8 : 1;
        if (this.rnd() < dt * (user ? 2.4 : .75 * D.steal) * prot * (this.teams[p.team].defense / 82)) {
          own.noPick = .7; own.charge = 0; k.owner = null; k.last = p; k.vx = (this.rnd() - .5) * 6 + p.vx * .5; k.vz = (this.rnd() - .5) * 6 + p.vz * .5; this.emit('poke', { p }); return;
        }
      }
      return;
    }
    if (k.inNet || k.y > .55) return;
    const sp = hyp(k.vx, k.vz); let best = null, bd = .85;
    for (const p of this.players) if (p.role && p.down < .1 && p.noPick <= 0) {
      const [bx, bz] = this.bladePos(p); let d = Math.min(hyp(bx - k.x, bz - k.z), hyp(p.x - k.x, p.z - k.z) + .1);
      if (k.passTo === p) d -= .45; if (sp > 21 && k.passTo !== p) d += .45; if (d < bd) { bd = d; best = p; }
    }
    if (!best) return;
    if (sp > 21 && k.shot) { if (k.shot.by.team !== best.team && this.rnd() < .35) { k.vx *= -.25; k.vz *= -.25; k.vx += (this.rnd() - .5) * 8; k.shot = null; best.noPick = .25; this.emit('block', { p: best }); } else best.noPick = .2; return; }
    this.setOwner(best);
  }
  goal(z) {
    const k = this.puck, t = z < 0 ? 0 : 1; this.score[t]++;
    let chain = (k.shot ? k.shot.chain : k.chain).filter((p) => p.team === t && p.role), by = k.shot && k.shot.by.team === t ? k.shot.by : chain[chain.length - 1];
    if (!by || !by.role) by = this.players[t * 6 + 1];
    if (k.shot && !k.shot.counted) this.stats[t].shots++;
    const assists = chain.filter((p) => p !== by).slice(-2).reverse(); this.stats[t].goals.push({ by, assists, period: this.period, clock: this.clock });
    this.phase = 'dead'; this.phaseT = 1e9; this.nextSpot = null; this.hero = by; k.inNet = Math.sign(z); k.shot = null; k.passTo = null;
    for (const p of this.players) { p.celeb = p.team === t ? 1 : 0; p.charge = 0; }
    this.emit('goal', { team: t, by, assists });
  }
  afterGoal() { this.hero = null; if (this.period > 3) this.finish(); else this.faceoff(0); }

  stepPuck(dt) {
    const k = this.puck;
    if (k.owner) {
      const p = k.owner, [bx, bz] = this.bladePos(p), sp = hyp(p.vx, p.vz), w = Math.sin(this.time * 9) * (sp > 2 ? .16 : .05), f = 1 - Math.exp(-dt * 26);
      let tx = bx + Math.cos(p.rot) * w, tz = bz - Math.sin(p.rot) * w;
      if (p.charge > .1) { tx -= Math.sin(p.rot) * .35; tz -= Math.cos(p.rot) * .35; }
      const ox = k.x, oz = k.z; k.x += (tx - k.x) * f; k.z += (tz - k.z) * f; k.y = .03;
      const q = { x: k.x, z: k.z, vx: 0, vz: 0, role: 1 }; const r = PUCK_R; this.boards(q, r); k.x = q.x; k.z = q.z;
      if (Math.abs(k.z) > goalZ - .02 && Math.abs(k.z) < goalZ + gd && Math.abs(k.x) < gw) { // tuck-in / stay out of the cage
        if (Math.abs(oz) <= goalZ && p.role && p.dir === Math.sign(k.z)) { k.owner = null; k.shot = null; this.goal(k.z); return; } k.x = ox; k.z = Math.sign(k.z) * Math.min(Math.abs(oz), goalZ - .05);
      }
      k.vx = p.vx; k.vz = p.vz; k.vy = 0; return;
    }
    const ox = k.x, oy = k.y, oz = k.z, sp = hyp(k.vx, k.vz);
    if (k.shot) { k.shot.t += dt; if (k.shot.t > 1.6 || sp < 6) k.shot = null; }
    k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt; k.vy -= 9.8 * dt;
    if (k.y < .03) { k.y = .03; k.vy = k.vy < -1.5 ? -k.vy * .35 : 0; }
    if (k.y < .06) { const f = Math.exp(-dt * .42); k.vx *= f; k.vz *= f; const s = hyp(k.vx, k.vz); if (s > 0) { const n = Math.max(0, s - dt * .5) / s; k.vx *= n; k.vz *= n; } }
    if (k.inNet) { // rattling around in the twine
      const s = k.inNet, z = k.z * s, r = .12;
      if (Math.abs(k.x) > gw - r) { k.x = Math.sign(k.x) * (gw - r); k.vx *= -.25; k.vz *= .6; }
      if (z > goalZ + gd * .72 - k.y * .2) { k.z = s * (goalZ + gd * .72 - k.y * .2); k.vz *= -.12; k.vx *= .4; this.emit('net'); }
      if (z < goalZ + .15) { k.z = s * (goalZ + .15); k.vz = Math.abs(k.vz) * s * .2; }
      if (k.y > gh - .1) { k.y = gh - .1; k.vy = 0; } k.vx *= Math.exp(-dt * 3); k.vz *= Math.exp(-dt * 3); return;
    }
    // Goalie save test in the plane of the goalie
    for (const g of [this.players[0], this.players[6]]) {
      const rx = (oz - g.z), nx = (k.z - g.z); if (rx * nx > 0 && Math.abs(nx) > .22) continue; if (k.vz * g.dir > 0) continue; if (k.leak === g.id + 1) continue; if (g.down > .1) continue;
      const w = .4 + g.bfly * .42, h = 1.72 - g.bfly * .42, dx = Math.abs(k.x - g.x); const glove = g.reach * (k.x - g.x) > 0 ? .3 * Math.abs(g.reach) : 0;
      if (dx > w + glove + .06 || k.y > h) continue;
      const five = this.rnd() < (g.bfly < .5 && dx < .16 && k.y < .4 ? .4 : .14 / this.diff[g.team].goalie); if (five && sp > 10) { k.leak = g.id + 1; continue; }
      const sh = k.shot; if (sh && sh.by.team !== g.team) { if (!sh.counted) this.stats[1 - g.team].shots++; this.stats[g.team].saves++; this.emit('save', { p: g, speed: sp }); }
      k.shot = null; k.passTo = null; k.last = k.last || g;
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
