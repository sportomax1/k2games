// Turns body geometry + kit + pose into on-pitch figures, with two levels of detail sharing one skeleton.
import * as THREE from 'three';
import { JOINTS, PARENT, buildBody, buildHair, hairMaterial, kitMaterial, kitTexture } from './body.js';
import { SN, STATE, pose } from './anim.js';
import { ACT_ID } from './acts.js';
const G = {};
/** Mesh every shared geometry once, yielding between parts so the loading screen can breathe. */
export async function sculptAll(q, tick) {
  const jobs = [['p1', () => buildBody('player', .0245)], ['g1', () => buildBody('gk', .0245)]]; if (q > 0) jobs.unshift(['p0', () => buildBody('player', q > 1 ? .0095 : .012)], ['g0', () => buildBody('gk', q > 1 ? .0095 : .012)]); for (let i = 1; i < 6; i++) jobs.push(['h' + i, () => buildHair(i, q > 0 ? .0062 : .009)]);
  for (let i = 0; i < jobs.length; i++) { if (!G[jobs[i][0]]) G[jobs[i][0]] = jobs[i][1](); await tick(i / jobs.length); }
}
const v = new THREE.Vector3();
export class Figure {
  constructor(scene, p, kit, abbr, q) {
    this.p = p; this.id = p.id; this.k = (p.info.height || 1.8) / 1.8; this.root = new THREE.Group(); scene.add(this.root); this.bones = JOINTS.map(() => new THREE.Bone()); JOINTS.forEach((j, i) => { const u = PARENT[i]; this.bones[i].position.set(...(u < 0 ? j : j.map((c, a) => c - JOINTS[u][a]))); if (u >= 0) this.bones[u].add(this.bones[i]); }); this.root.add(this.bones[0]); this.root.updateMatrixWorld(true);
    const inv = JOINTS.map((j) => new THREE.Matrix4().makeTranslation(-j[0], -j[1], -j[2])), sk = new THREE.Skeleton(this.bones, inv), g = p.gk ? 'g' : 'p'; this.tex = kitTexture(kit, p.info, abbr, q > 0 ? 1 : .5); this.mesh = [];
    for (const l of [0, 1]) { if (!G[g + l]) { this.mesh.push(null); continue; } const m = new THREE.SkinnedMesh(G[g + l], kitMaterial(kit, p.info, this.tex, !l)); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = q > 0; m.bind(sk, new THREE.Matrix4()); m.visible = false; this.root.add(m); this.mesh.push(m); }
    const h = G['h' + p.info.hair]; if (h) { const m = new THREE.Mesh(h, hairMaterial(p.info.hairC)); m.castShadow = q > 0; this.bones[4].add(m); } this.S = {}; this.lod(1);
  }
  lod(l) { if (!this.mesh[l]) l = 1 - l; this.mesh.forEach((m, i) => { if (m) m.visible = i === l; }); }
  apply(S, time, cam, fine) { this.S = S; pose(this.bones, this.root, S, time, this.id, this.k); const d = v.set(S.x, 1, S.z).distanceTo(cam.position) * cam.fov / 40; this.lod(d < fine ? 0 : 1); }
  hands(out) { this.root.updateMatrixWorld(true); this.bones[7].getWorldPosition(out); this.bones[10].getWorldPosition(v); out.add(v).multiplyScalar(.5); return out; }
  setKit(kit, abbr) { const t = kitTexture(kit, this.p.info, abbr); this.mesh.forEach((m, i) => { if (m) m.material = kitMaterial(kit, this.p.info, t, !i); }); }
  dispose() { this.root.removeFromParent(); this.tex.dispose(); this.mesh.forEach((m) => m?.material.dispose()); }
}
const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
/** Write a simulated player into a snapshot buffer. */
export function snap(buf, o, p, sim) {
  const b = sim.ball, mv = p.v > .2 ? wrap(Math.atan2(p.vx, p.vz) - p.rot) : 0, look = wrap(Math.atan2(b.x - p.x, b.z - p.z) - p.rot), d = Math.hypot(b.x - p.x, b.z - p.z), near = sim.phase === 'play' ? Math.max(0, 1 - d / 22) : sim.phase === 'set' ? .5 : 0;
  p.dirS = (p.dirS ?? 0) + wrap(mv - (p.dirS ?? 0)) * .2; p.lookS = (p.lookS ?? 0) + (Math.max(-1.3, Math.min(1.3, look)) - (p.lookS ?? 0)) * .12; p.rdyS = (p.rdyS ?? 0) + ((p.gk && p.team < 2 ? Math.max(.6 * (sim.phase === 'play'), near) : p.team > 1 ? 0 : near * .8) - (p.rdyS ?? 0)) * .08;
  const hold = b.held === p ? (p.act === 'throwin' || (sim.phase === 'set' && sim.setp?.type === 'throw') ? 2 : 1) : 0;
  const s = [p.x, p.y, p.z, p.rot, p.v, p.ph, p.dirS, p.acc, p.lean, ACT_ID[p.act] || 0, p.at, p.ad, p.am, p.c[0], p.c[1], p.c[2], p.lookS, hold, p.rdyS, p.out ? 1 : 0]; for (let i = 0; i < SN; i++) buf[o + i] = s[i];
}
const WRAP = new Set(['rot', 'dir']), STEP = new Set(['act', 'at', 'ad', 'am', 'cx', 'cy', 'cz', 'hold', 'ex']);
/** Blend two snapshots. Action time advances linearly inside one action and snaps between different ones. */
export function unsnap(a, b, o, t, S) {
  const same = a[o + 9] === b[o + 9] && b[o + 10] >= a[o + 10], jump = Math.hypot(a[o] - b[o], a[o + 2] - b[o + 2]) > 1.5; if (jump) t = t < .5 ? 0 : 1;
  for (let i = 0; i < SN; i++) { const k = STATE[i], x = a[o + i], y = b[o + i]; S[k] = WRAP.has(k) ? x + wrap(y - x) * t : k === 'ph' ? (x + wrap((y - x) * 2 * Math.PI) / (2 * Math.PI) * t + 1) % 1 : STEP.has(k) && !(same && k === 'at') ? (t < .5 ? x : y) : x + (y - x) * t; } return S;
}
