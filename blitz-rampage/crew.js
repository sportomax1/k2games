// Everyone on the field who is not playing: officials, coaches and the chain crew.
// They share the player mesh and animator and read the simulation; they never change it.
import { Athlete, staffKit } from './athlete.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), W = 26.667;
const OFFICIALS = [ // x and z relative to the line of scrimmage, how closely each follows the ball
  { k: 'ref', x: 4.5, z: -13, f: .55 }, { k: 'line', x: W + .7, z: 0, f: .85 }, { k: 'line', x: -W - .7, z: .3, f: .85 }, { k: 'umpire', x: -5.5, z: 9, f: .5 }, { k: 'back', x: 3, z: 25, f: .7 }];
export class Crew {
  constructor(scene, mat, level) { this.scene = scene; this.mat = mat; this.level = level; this.list = []; this.sig = null; }
  build(teams) {
    this.dispose(); const add = (kind, o, team) => { const i = this.list.length, p = { info: { id: i * 5 + 2, num: 11 + i * 7, role: 'ST', skin: (i * 2 + 1) % 6 }, side: 2, on: true, x: 0, z: -40, vx: 0, vz: 0, face: 0, at: 0, ad: 0, anim: 'idle' }, a = new Athlete(p, staffKit(kind, team), this.mat, { staff: kind, bare: kind === 'chain' && i % 2 }); this.scene.add(a.mesh); a.fast = true; this.list.push({ ...o, kind, p, a, clock: i * 1.7 }); };
    const n = [2, 4, 5][this.level]; OFFICIALS.slice(0, n).forEach(o => add(o.k, { off: o }));
    if (this.level) for (let i = 0; i < 3; i++) add('chain', { chain: i });
    if (this.level) for (const s of [0, 1]) for (let i = 0; i < this.level; i++) add('coach', { side: s, i }, teams[s]);
    this.cut = true;
  }
  dispose() { for (const m of this.list) m.a.dispose(); this.list = []; }
  signal(kind, d = 2.6) { this.sig = { kind, t: d }; }
  // move someone towards a spot, facing the ball once there
  walk(p, x, z, dt, look, top) {
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), v = d < .25 ? 0 : Math.min(top, d * 2.2), k = Math.min(1, dt * 5); p.vx += (d ? dx / d * v - p.vx : -p.vx) * k; p.vz += (d ? dz / d * v - p.vz : -p.vz) * k; p.x += p.vx * dt; p.z += p.vz * dt;
    const sp = Math.hypot(p.vx, p.vz), want = sp > 3.4 ? Math.atan2(p.vx, p.vz) : Math.atan2(look.x - p.x, look.z - p.z), df = Math.atan2(Math.sin(want - p.face), Math.cos(want - p.face)); p.face += df * Math.min(1, dt * 7);
  }
  update(dt, time, sim, world, focus, show) {
    if (this.sig && (this.sig.t -= dt) <= 0) this.sig = null; const b = sim.ball, live = sim.phase === 'live' || sim.phase === 'dead', los = sim.g.yard, kick = sim.kick && sim.phase.startsWith('kick'), fg = kick && sim.kick.fg, flip = world.flipped, first = sim.kind === 'scrimmage' && sim.g.marker < sim.G1 ? sim.g.marker : null;
    this.poles = []; const S = world.S, hw = S.hw, tight = hw < 20, pz = sim.PZ;
    for (const m of this.list) {
      const p = m.p; let vis = show && !this.hide?.(m), anim = 'idle', x = 0, z = 0, top = 7.5, look = b;
      if (m.off) {
        const o = m.off, side = Math.abs(o.x) > 20; x = side && tight ? Math.sign(o.x) * (hw - .7) : o.x; z = los + o.z + (live ? (b.z - los) * o.f : 0); if (live && !side) x += b.x * .35;
        if (fg) { if (o.k === 'line') { x = Math.sign(o.x) * 3.9; z = pz + (tight ? -.6 : 1.6); look = { x: b.x, z: b.z - 1 }; } else if (o.k === 'back') { z = los + 8; x = 12; } } else if (kick) z = los + o.z * 1.5 + (o.k === 'back' ? 22 : 0);
        z = tight ? clamp(z, 51 - S.hl, 49 + S.hl) : clamp(z, -9, 111.8); if (!side && live) { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz); if (d < 5) { x = b.x + (d ? dx / d : 1) * 5; z = b.z + (d ? dz / d : 0) * 5; } }
        const s = this.sig; if (s && (s.kind !== 'sigFirst' || o.k === 'ref') && (s.kind !== 'sigDown' || side) && !(s.kind === 'sigTD' && o.k === 'umpire')) { anim = s.kind; if (anim === 'sigFirst') look = { x: p.x, z: p.z + 9 }; } else if (sim.phase === 'pre' && o.k === 'ref') anim = 'crossed';
      } else if (m.chain !== undefined) {
        z = m.chain === 0 ? los : first === null ? null : m.chain === 1 ? first : first - 10; x = -W - 2.35 - (m.chain ? 0 : .75); vis &&= !tight && z !== null && !sim.g.conversion && !fg; top = 4.6; if (live) z = p.z; anim = 'pole'; look = { x: 0, z: p.z };
      } else { // coaches pace their own sideline
        const s = (m.side ? 1 : -1) * (flip ? -1 : 1), by = flip ? 100 - b.z : b.z, lane = clamp(by + (m.i ? 7 : -5) + Math.sin(time * .23 + m.i * 2 + m.side) * 3, 37, 63); x = s * ((tight ? S.bench - .3 : 28.9) + m.i * .3); z = flip ? 100 - lane : lane; top = 2.1; const mood = sim.phase === 'dead' && sim.result; m.clock -= dt; if (m.clock < 0) { m.clock = 3 + Math.abs(Math.sin(time * 7 + m.side * 3 + m.i)) * 5; m.pose = ['clipboard', 'crossed', 'clap', 'shout', 'idle'][Math.floor(Math.abs(Math.sin(time * 3.1 + m.i * 5 + m.side)) * 4.99)]; }
        anim = mood?.side === m.side && ['td', 'turnover'].includes(mood.kind) ? 'celebrate' : live && sim.phase === 'live' ? 'shout' : m.pose || 'crossed';
      }
      if (z !== null) { if (this.cut || Math.hypot(x - p.x, z - p.z) > 45) { p.x = x; p.z = z; p.vx = p.vz = 0; p.face = Math.atan2(look.x - x, look.z - z); m.a.face = p.face; m.a.fast = true; } else this.walk(p, x, z, dt, look, top); }
      if (p.anim !== anim) { p.anim = anim; p.at = 0; } p.at += dt; vis &&= Math.abs(p.z - focus.z) < 50; m.a.mesh.visible = vis; if (vis) m.a.update(dt, time, { live: false, carrier: null, los, t: sim.time });
      if (m.chain !== undefined && z !== null) this.poles[m.chain] = { x: p.x + Math.sin(p.face) * .42 - Math.cos(p.face) * .3, z: p.z + Math.cos(p.face) * .42 + Math.sin(p.face) * .3 };
    }
    this.cut = false;
  }
}
