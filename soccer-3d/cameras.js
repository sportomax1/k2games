// The gantry: a smoothed broadcast camera plus the angles a director cuts to.
import * as THREE from 'three';
import { F } from './ball.js';
const { sin, cos, PI, abs, min, max, hypot, atan2, sign, exp } = Math, clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
export const VIEWS = ['Broadcast', 'Tele', 'End to End', 'Player'];
export class Rig {
  constructor(cam) { this.cam = cam; this.p = new THREE.Vector3(0, 20, 60); this.t = new THREE.Vector3(); this.f = 30; this.shake = 0; this.view = +(localStorage.getItem('k2-soccer-view') || 0); this.fx = 0; this.fz = 0; this.shot = ''; this.time = 0; this.dof = 0; this.zoom = min(innerWidth, innerHeight) < 500 ? .86 : 1; }
  next() { this.view = (this.view + 1) % VIEWS.length; localStorage.setItem('k2-soccer-view', this.view); return VIEWS[this.view]; }
  /** One frame. shot names an angle; c holds { ball, player, dir, target, sim }. */
  update(dt, shot, c) {
    const cut = shot !== this.shot || c.cut; if (cut) { this.time = 0; this.shot = shot; } this.time += dt; const T = this.time, b = c.ball, P = new THREE.Vector3(), L = new THREE.Vector3(); let f = 30, k = 6, dof = 0; const asp = this.cam.aspect, nar = asp < 1 ? 1.5 : asp < 1.4 ? 1.2 : 1, pl = c.player || b;
    if (shot === 'play') {
      const v = this.view; const px = c.owner ? c.owner : b, lead = clamp((b.vx || 0) * .34, -7, 7); const gx = lerp(b.x, px.x, .35) + lead, near = clamp((abs(b.x) - 26) / 20, 0, 1);
      if (cut) { this.fx = gx; this.fz = b.z; } const kk = 1 - exp(-dt * 2.6); this.fx += (clamp(gx, -43, 43) - this.fx) * kk; this.fz += (clamp(b.z, -31, 31) - this.fz) * (1 - exp(-dt * 2.2)); const h = clamp(b.y - 4, 0, 10);
      if (v === 0) { P.set(this.fx * .86, 17.5 + h * .3, 47 + this.fz * .16); L.set(this.fx, .6 + h * .28, this.fz * .74 - 2.2); f = (22.4 - near * 2.2 + abs(lead) * .34 + h * .7) * nar * this.zoom; } else if (v === 1) { P.set(this.fx * .8, 30, 58); L.set(this.fx, 0, this.fz * .5); f = 28 * nar; }
      else if (v === 2) { const d = c.dir; P.set(this.fx - d * 27, 13.5 + h * .3, this.fz * .7); L.set(this.fx + d * 9, 0, this.fz * .86); f = 38 * nar; } else { const q = c.ctrl || b, d = c.dir; P.set(q.x - d * 12, 5.4, this.fz * .55 + q.z * .35); L.set(q.x + d * 11, .6, lerp(q.z, b.z, .4)); f = 46 * nar; } k = 9;
    } else if (shot === 'freekick' || shot === 'penalty') { // low behind the ball, goal framed ahead
      const d = c.dir, gx = d * F.hl, dx = gx - b.x, dz = -b.z, l = hypot(dx, dz), ux = dx / l, uz = dz / l, back = shot === 'penalty' ? 7.4 : 6.6; P.set(b.x - ux * back - uz * .9, shot === 'penalty' ? 2.1 : 2.25, b.z - uz * back + ux * .9); L.set(b.x + ux * l * .72, 1.0, b.z + uz * l * .72); f = clamp(shot === 'penalty' ? 46 : 41, 30, 60) * nar; k = 4; dof = .15;
    } else if (shot === 'strike') { const d = c.dir; P.set(lerp(c.from.x, d * F.hl, .12) - d * 5, 2.4 + T * .4, c.from.z * .82 + 1); L.set(lerp(b.x, d * F.hl, .4), max(.8, b.y * .7), b.z); f = 40 * nar; k = 12; }
    else if (shot === 'corner') { const d = c.dir, s = sign(b.z || 1); P.set(b.x - d * 9.5, 6.2, b.z + s * 5.5); L.set(d * (F.hl - 7), .6, s * 3); f = 44 * nar; k = 5; }
    else if (shot === 'celebrate') { const a = c.a0 + T * .28, r = 4.6 - min(1.4, T * .25); P.set(pl.x + sin(a) * r, .85 + T * .13, pl.z + cos(a) * r); L.set(pl.x, 1.15, pl.z); f = 38 * nar; k = 5; dof = .8; }
    else if (shot === 'run') { const r = pl.rot || 0; P.set(pl.x + sin(r + .5) * 6, 1.4, pl.z + cos(r + .5) * 6); L.set(pl.x, 1.15, pl.z); f = 32 * nar; k = 5; dof = .7; }
    else if (shot === 'face') { const r = (pl.rot || 0) + (c.side || .35) + T * .04; P.set(pl.x + sin(r) * 3.6, 1.62, pl.z + cos(r) * 3.6); L.set(pl.x, 1.42, pl.z); f = 30 * nar; k = 8; dof = .9; }
    else if (shot === 'ref') { const r = pl.rot + .4; P.set(pl.x + sin(r) * 5.4, 1.5, pl.z + cos(r) * 5.4); L.set(pl.x, 1.35, pl.z); f = 34 * nar; k = 7; dof = .6; }
    else if (shot === 'behind') { const d = c.dir; P.set(d * (F.hl + 6.4), 2.7, clamp(b.z * .45, -3, 3) + 1.4); L.set(b.x * .55 + d * F.hl * .45, 1 + b.y * .45, b.z * .8); f = 36 * nar; k = 7; }
    else if (shot === 'netcam') { const d = c.dir; P.set(d * (F.hl + 1.75), 2.15, b.z > 0 ? -2.9 : 2.9); L.set(b.x, b.y, b.z); f = 62; k = 14; }
    else if (shot === 'low') { const d = c.dir, z = c.from.z + (c.from.z > 0 ? 7 : -7) || 7; P.set(c.from.x - d * 2.5, .75, clamp(z, -36, 36)); L.set(lerp(c.from.x, b.x, .55), .9 + b.y * .4, lerp(c.from.z, b.z, .55)); f = 38 * nar; k = 9; dof = .35; }
    else if (shot === 'chase') { const d = c.dir; P.set(b.x - d * 5.2, b.y + 1.15, b.z * 1.02); L.set(b.x + d * 3, b.y * .8 + .25, b.z); f = 48 * nar; k = 11; dof = .3; }
    else if (shot === 'keeper') { const g = c.gk, d = c.dir; P.set(d * (F.hl - 5.5), 1.1, clamp(g.z * 1 + (b.z > g.z ? -3.2 : 3.2), -7, 7)); L.set(lerp(g.x, b.x, .15), 1 + b.y * .25, lerp(g.z, b.z, .4)); f = 46 * nar; k = 10; dof = .3; }
    else if (shot === 'over') { const d = c.dir; P.set(d * (F.hl - 5), 15, .01); L.set(d * (F.hl - 5.2), 0, 0); f = 52; k = 6; }
    else if (shot === 'fly') { const a = -.9 + T * .13; P.set(sin(a) * (66 - T * 3), 27 - T * 2.1, cos(a) * (50 - T * 2)); L.set(0, 5 - T * .6, 0); f = 48 * nar; k = 60; }
    else if (shot === 'lineup') { const q = min(1, T / 9.5); P.set(lerp(-9.5, 9.5, q), 1.7, 5.4); L.set(lerp(-7.5, 7.5, q), 1.25, 0); f = 34 * nar; k = 60; dof = .5; }
    else if (shot === 'menu') { const a = T * .05 + .6; P.set(sin(a) * 40, 13 + 3 * sin(T * .1), cos(a) * 34); L.set(0, 2, 0); f = 44; k = 60; }
    else if (shot === 'crowd') { const s = c.dir; P.set(s * (F.hl - 6), 5.5, 6 - T * 1.2); L.set(s * (F.hl + 20), 10, -4 + T * .6); f = 34; k = 60; }
    P.y = max(.35, P.y); if (cut) { this.p.copy(P); this.t.copy(L); this.f = f; } else { const q = 1 - exp(-dt * k); this.p.lerp(P, q); this.t.lerp(L, min(1, q * 1.25)); this.f += (f - this.f) * (1 - exp(-dt * 3)); } this.dof = dof;
    this.shake *= exp(-dt * 4.5); const s = this.shake, w = performance.now() * .001; this.cam.position.set(this.p.x + sin(w * 37) * s * .16, this.p.y + sin(w * 43 + 1) * s * .13, this.p.z + sin(w * 31 + 2) * s * .16); this.cam.fov = clamp(this.f, 12, 78); this.cam.lookAt(this.t); this.cam.rotateZ(sin(w * 29) * s * .006); this.cam.updateProjectionMatrix(); this.focus = this.cam.position.distanceTo(this.t); void PI; void cos; void atan2;
  }
}
