// Sideline picture boards. Each play has a picture; one board shows the real call and the others are decoys.
import * as T from '../vendor/three-r170.module.min.js';
import { Athlete, jobKit } from './athlete.js';
import { OFF } from './data.js';
export const ICON = { off: ['🐂', '🔨', '🔄', '🦒', '🧹', '🎨', '📖', '🚀', '🔱', '🚦', '🎈', '🎩', '🍕', '🎣', '🏒', '🍔', '🏁', '🌊', '💪', '🎬', '📮', '🙏'], def: ['🎯', '🔒', '🔍', '🦈', '🌂', '⛺', '🍀', '🚧', '🌋', '🦅', '💣', '🏰'] };
const DECOY = ['🐔', '🦖', '🍩', '🤡', '👽', '🎸', '🧀', '🐙', '🌮', '🚁', '👑', '🦄', '🍉', '🐝', '👻', '🎲'], BG = ['#f4c531', '#e4473a', '#2f7fd6', '#35a35b', '#f2f2ee', '#8a55c4', '#f08a2c', '#14181d'], pick = a => a[Math.floor(Math.random() * a.length)], FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
export class Boards {
  constructor(scene, mat, level) { this.scene = scene; this.mat = mat; this.n = [[1, 1], [2, 1], [3, 2]][level]; this.list = []; this.geo = new T.BoxGeometry(2.3, 1.7, .05); this.edge = new T.MeshStandardMaterial({ color: '#22282d', roughness: .8 }); this.a = new T.Vector3(); this.b = new T.Vector3(); this.key = ''; }
  build(teams) {
    this.dispose(); for (const side of [0, 1]) for (let i = 0; i < this.n[0]; i++) { const k = side * 3 + i, p = { info: { id: k * 5 + 4, num: 30 + k, role: 'ST', skin: (k * 2 + 1) % 6 }, side: 2, on: true, x: 0, z: 0, vx: 0, vz: 0, face: 0, at: k, ad: 0, anim: 'lug' }, a = new Athlete(p, jobKit(teams[side]), this.mat, { staff: 'chain', bare: k % 2 }), c = document.createElement('canvas'); c.width = 256; c.height = 192; const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const face = new T.MeshStandardMaterial({ map: t, roughness: .7, emissive: '#fff', emissiveMap: t, emissiveIntensity: .22 }), m = new T.Mesh(this.geo, [this.edge, this.edge, this.edge, this.edge, face, this.edge]); m.castShadow = true; this.scene.add(a.mesh, m); a.fast = true; this.list.push({ side, i, p, a, m, c, t, face }); } this.key = ''; this.shuffle = 0;
  }
  dispose() { for (const b of this.list) { b.a.dispose(); b.m.removeFromParent(); b.t.dispose(); b.face.dispose(); } this.list = []; }
  draw(b, real, mine) { // four pictures; the live one sits in a gold frame on your own sideline only
    const g = b.c.getContext('2d'), at = real ? Math.floor(Math.random() * 4) : -1; b.real = real || null; b.gold = !!(real && mine); g.textAlign = 'center'; g.textBaseline = 'middle';
    if (b.gold) { g.fillStyle = '#ffd23f'; g.fillRect(0, 0, 256, 192); g.fillStyle = '#10212e'; g.fillRect(12, 12, 232, 168); g.font = `132px ${FONT}`; g.fillStyle = '#fff'; g.fillText(real, 128, 104); } else for (let i = 0; i < 4; i++) { const x = i % 2 * 128, y = (i >> 1) * 96; g.fillStyle = BG[(i + Math.floor(Math.random() * 2) * 4) % 8]; g.fillRect(x, y, 128, 96); g.font = `68px ${FONT}`; g.fillStyle = '#fff'; g.fillText(i === at ? real : pick(DECOY), x + 64, y + 53); } b.t.needsUpdate = true;
  }
  update(dt, time, sim, world, on) {
    const g = sim.g, pre = sim.phase === 'pre' && sim.kind === 'scrimmage', call = sim.phase === 'call', up = on && (pre || call), one = !(sim.human(0) && sim.human(1)), key = [pre, call, g.pos, g.plays, g.yard, g.down, sim.call[0].play, sim.call[1].play].join(); if (call) this.shuffle -= dt;
    if (up && (key !== this.key || call && this.shuffle < 0)) { this.key = key; this.shuffle = 1.1; const r = Math.floor(Math.random() * 99); for (const b of this.list) { const o = b.side === g.pos, n = this.n[o ? 0 : 1], real = pre && b.i === r % n; this.draw(b, real ? ICON[o ? 'off' : 'def'][sim.call[b.side].play] : null, one && sim.human(b.side)); } }
    for (const b of this.list) { const p = b.p, off = b.side === g.pos, vis = on && b.i < this.n[off ? 0 : 1] && ['call', 'pre', 'live', 'dead'].includes(sim.phase) && sim.kind === 'scrimmage'; b.a.mesh.visible = b.m.visible = vis; if (!vis) { b.was = false; continue; } const s = (b.side ? 1 : -1) * (world.flipped ? -1 : 1), z = Math.min(g.yard + 17, 97 - this.n[off ? 0 : 1] * 3) + b.i * 3, x = s * 27.8; if (call || !b.was) { p.x = x; p.z = z; p.face = Math.atan2(-x, g.yard - 9 - z); b.a.face = p.face; b.was = true; } const an = up ? 'sign' : 'lug'; if (p.anim !== an) { p.anim = an; p.at = 0; } p.at += dt; b.a.update(dt, time, { live: false, carrier: null, los: g.yard, t: sim.time }); b.a.hand(this.a, 'L'); b.a.hand(this.b, 'R'); this.a.add(this.b).multiplyScalar(.5); const k = b.k = (b.k || 0) + ((up ? 1 : 0) - (b.k || 0)) * Math.min(1, dt * 9); b.m.position.set(this.a.x + Math.sin(p.face) * .12, this.a.y + k * .5 - (1 - k) * .1, this.a.z + Math.cos(p.face) * .12); b.m.rotation.set(0, p.face, Math.sin(time * 3 + b.i * 2) * .07 * k); b.m.scale.setScalar(.55 + .45 * k); }
  }
}
// The controls a human needs for an option play, shown before the snap: [button, word on the touch button, what it does]
export function optionGuide(sim) {
  const p = sim.play; if (sim.phase !== 'pre' || p?.type !== 'option') return null; const th = Object.entries(sim.passButtons(p.rpo ? 1 : 0)), R = [];
  if (p.hbpass) { R.push([null, '', 'The back gets the ball himself'], [th.map(t => t[0]), th.map(t => t[1]).join(' '), 'Throw, before he crosses the line'], [null, '', 'Or keep running']); return { n: p.n, rows: R, tip: '' }; }
  if (p.mesh) { R.push([['A'], 'GIVE', 'Right after the snap: hand it off']); if (p.rpo) { R.push([th.map(t => t[0]), th.map(t => t[1]).join(' '), 'Or throw to that receiver']); if (p.keep.length > 1) R.push([null, '', 'Or just run with it']); } else R.push([['B'], 'KEEP', 'Or keep it and run outside']); }
  if (p.pitch) R.push([['L'], 'PITCH', p.mesh ? 'After keeping: pitch to the back' : 'Run wide, then pitch to the back']); return { n: p.n, rows: R, tip: p.tip };
}
export const isOption = i => OFF[i].type === 'option';
