// Things that share the ice with the players: officials, crew, mascot, resurfacer, flag, trophy, benches.
import * as THREE from 'three';
import { mesh, smin, smax, box, capsule, ellipsoid } from './sculpt.js';
import { Athlete, animate, bakeGeometry, newAnim, uniformMaterial, SCALE } from './athlete.js';
import { sponsorCanvas, SPONSORS } from './sponsors.js';
import { crestCanvas } from './athlete.js';
const std = (o) => new THREE.MeshStandardMaterial(o), tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const geo = (m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3)); g.setIndex(m.idx); return g; };

/** A scripted skater: steer it with go(), it handles momentum, facing and pose. */
export class Actor {
  constructor(scene, bodies, team, info, opt) {
    this.ath = new Athlete(bodies, team, info, opt); scene.add(this.ath.root); this.a = newAnim();
    this.p = { x: 0, z: 0, vx: 0, vz: 0, wx: 0, wz: 0, rot: 0, role: 1, dir: 1, charge: 0, shotT: 0, passT: 0, checkT: 0, down: 0, celeb: 0, bfly: 0, reach: 0, reachY: 0 }; this.speed = 5; this.t = null; this.show(false); this.phase = Math.random() * 9;
  }
  show(v) { this.ath.root.visible = this.on = v; }
  put(x, z, rot = 0) { Object.assign(this.p, { x, z, rot, vx: 0, vz: 0 }); this.a.rot = rot; this.t = null; this.path = null; this.face = null; this.show(true); return this; }
  go(x, z, speed = this.speed, face = null) { this.t = [x, z]; this.speed = speed; this.face = face; return this; }
  follow(path, speed) { this.path = path.slice(); this.speed = speed; this.t = this.path.shift(); this.face = null; return this; }
  get idle() { return !this.t; }
  step(dt, now, puck) {
    if (!this.on) return; const p = this.p; let wx = 0, wz = 0;
    if (this.t) { const dx = this.t[0] - p.x, dz = this.t[1] - p.z, d = Math.hypot(dx, dz), near = this.path?.length ? 1.2 : .15; if (d < near) { this.t = this.path?.length ? this.path.shift() : null; } else { const s = Math.min(this.speed, this.path?.length ? this.speed : d * 2.4); wx = dx / d * s; wz = dz / d * s; } }
    const k = 1 - Math.exp(-dt * 4.5); p.vx += (wx - p.vx) * k; p.vz += (wz - p.vz) * k; p.x += p.vx * dt; p.z += p.vz * dt; p.wx = wx / 9; p.wz = wz / 9; const sp = Math.hypot(p.vx, p.vz), want = sp > 1.1 && this.face === null ? Math.atan2(p.vx, p.vz) : this.face; if (want !== null && want !== undefined) { const d = Math.atan2(Math.sin(want - p.rot), Math.cos(want - p.rot)); p.rot += THREE.MathUtils.clamp(d, -dt * 6, dt * 6); }
    animate(this.a, p, puck || { x: p.x + Math.sin(p.rot) * 9, z: p.z + Math.cos(p.rot) * 9 }, dt); this.ath.pose(this.a, now + this.phase);
  }
  dispose() { this.ath.dispose(); }
}

/** High-detail ice resurfacer, driving towards +z. */
export function resurfacer(home) {
  const g = new THREE.Group(), add = (ge, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(ge, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; o.layers.enable(1); g.add(o); return o; };
  const paint = std({ color: home.c1, roughness: .22, metalness: .1 }), white = std({ color: '#eef1f4', roughness: .3 }), dark = std({ color: '#15181d', roughness: .7 }), chrome = std({ color: '#cfd6dc', roughness: .15, metalness: 1 });
  const M = (f, b, h = .032) => geo(mesh(f, b, h));
  add(M((p) => smin(box(p, 0, .72, .1, .98, .24, 1.72, .1), box(p, 0, 1.0, -.95, .92, .28, .6, .12), .05), [-1.1, .4, -1.8, 1.1, 1.4, 1.95]), paint);
  add(M((p) => smax(smin(box(p, 0, 1.35, 1.02, .96, .62, .84, .13), ellipsoid(p, 0, 1.3, 1.82, .8, .4, .14), .1), -box(p, 0, 2.05, .95, .82, .34, .66, .06), .02), [-1.08, .64, .1, 1.08, 2.1, 2.05]), white);
  add(M((p) => box(p, 0, .3, -1.72, 1.12, .2, .42, .06), [-1.2, .05, -2.2, 1.2, .56, -1.25]), chrome); add(M((p) => smin(box(p, 0, 1.36, -.62, .3, .07, .28, .05), box(p, 0, 1.7, -.9, .3, .32, .06, .05), .05), [-.4, 1.2, -1.05, .4, 2.1, -.25], .022), dark);
  const tyre = new THREE.TorusGeometry(.32, .15, 18, 40).rotateY(Math.PI / 2), hub = new THREE.CylinderGeometry(.2, .2, .2, 28).rotateZ(Math.PI / 2); g.userData.wheels = []; for (const x of [-.95, .95]) for (const z of [-.95, 1.05]) { g.userData.wheels.push(add(tyre, dark, x, .47, z)); add(hub, chrome, x, .47, z); }
  add(new THREE.TorusGeometry(.2, .022, 10, 32).rotateX(-1), dark, 0, 1.62, -.02); add(new THREE.CylinderGeometry(.025, .025, .5, 10).rotateX(.5), chrome, 0, 1.44, .1); const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4d0').multiplyScalar(3) }); for (const x of [-.7, .7]) add(new THREE.SphereGeometry(.1, 20, 12).scale(1, 1, .4), lamp, x, .86, 1.83); add(new THREE.CylinderGeometry(.08, .1, .16, 18), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff9a1a').multiplyScalar(2.4) }), .75, 1.38, -1.2);
  const S = SPONSORS[Math.floor(Math.random() * SPONSORS.length)], dm = std({ map: tex(sponsorCanvas(S, 1024, 400)), roughness: .35 }); for (const s of [-1, 1]) { add(new THREE.PlaneGeometry(1.42, .62), dm, s * .975, 1.4, 1.0).rotation.y = s * Math.PI / 2; } const cr = add(new THREE.PlaneGeometry(.95, .95), std({ map: tex(crestCanvas(home, 512)), transparent: true, roughness: .4 }), 0, 1.38, 1.99); cr.receiveShadow = false;
  g.visible = false; g.userData.sponsor = S; return g;
}
/** Lane path that covers the sheet and stays clear of the nets. */
export function zamPath() { const P = []; for (let i = 0; i < 5; i++) { const x = 11.2 - i * 2.3, z = i === 0 ? 24 : i < 4 ? 25 - i * .6 : 22; P.push([x, z - 3], [x, -z + 3], [x * .55, -z - (i < 2 ? 2 : 0)], [-x * .55, -z - (i < 2 ? 2 : 0)], [-x, -z + 3], [-x, z - 3], [-x * .55, z + (i < 2 ? 2 : 0)], [x * .5, z + (i < 2 ? 2 : 0)]); } return P; }

export function starFlag() {
  const c = document.createElement('canvas'); c.width = 1140; c.height = 600; const x = c.getContext('2d'); for (let i = 0; i < 13; i++) { x.fillStyle = i % 2 ? '#f6f6f4' : '#b22234'; x.fillRect(0, i * 600 / 13, 1140, 600 / 13 + 1); } x.fillStyle = '#3c3b6e'; x.fillRect(0, 0, 456, 600 * 7 / 13); x.fillStyle = '#fff';
  const star = (a, b, r) => { x.beginPath(); for (let i = 0; i < 10; i++) { const t = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * .382 : r; x.lineTo(a + Math.cos(t) * q, b + Math.sin(t) * q); } x.fill(); }; for (let r = 0; r < 9; r++) for (let i = 0; i < (r % 2 ? 5 : 6); i++) star((i * 2 + 1 + r % 2) * 38, (r + 1) * 32.3, 18.5);
  const u = { value: 0 }, m = std({ map: tex(c), side: THREE.DoubleSide, roughness: .85, emissive: '#ffffff', emissiveIntensity: .32 }); m.emissiveMap = m.map; m.onBeforeCompile = (s) => { s.uniforms.uT = u; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z+=sin(position.x*.9+uT*1.4)*.22+sin(position.x*.5+position.y*.7+uT)*.18;'); };
  const f = new THREE.Mesh(new THREE.PlaneGeometry(15.2, 8, 60, 24), m); f.position.set(0, 9.2, -31.5); f.visible = false; f.userData.t = u; return f;
}
export function trophy() {
  const pts = [[0, 0], [.34, 0], [.34, .16], [.3, .18], [.3, .42], [.26, .44], [.26, .64], [.22, .66], [.2, .8], [.07, .88], [.06, 1.0], [.12, 1.06], [.27, 1.16], [.33, 1.34], [.34, 1.42], [.32, 1.42], [.25, 1.2], [0, 1.14]].map((p) => new THREE.Vector2(...p)), m = new THREE.Mesh(new THREE.LatheGeometry(pts, 72), std({ color: '#e6ebf0', metalness: 1, roughness: .14, envMapIntensity: 1.8 })); m.castShadow = true; m.layers.enable(1); m.visible = false; return m;
}

/** Row of waiting team-mates behind the boards, drawn as one call per club. */
export class Bench {
  constructor(scene) { this.scene = scene; this.items = []; }
  set(bodies, teams, crests) {
    this.clear(); teams.forEach((t, i) => {
      const tmp = new Athlete(bodies, t, t.roster[6], { white: i === 1, goalie: false, crest: crests[i], detail: false, kind: 'ref' }), a = newAnim(); tmp.pose(a, i); const g = bakeGeometry(tmp); tmp.dispose();
      const mat = uniformMaterial(t, t.roster[6], { white: i === 1, goalie: false, crest: crests[i] }), bm = mat.userData.baked(), m = new THREE.InstancedMesh(g, bm, 9), o = new THREE.Object3D(); for (let k = 0; k < 9; k++) { o.position.set(-14.35 - (k % 2) * .55, .28, (i ? -7 : 7) + (k - 4) * .92); o.rotation.y = Math.PI / 2 + Math.sin(k * 7) * .35; o.scale.setScalar(SCALE * (.95 + (k % 3) * .03)); o.updateMatrix(); m.setMatrixAt(k, o.matrix); } m.frustumCulled = false; m.receiveShadow = true; this.scene.add(m); this.items.push([m, mat]); m.userData.t = i;
    });
  }
  /** Lean in on a chance, jump up for a goal. */
  update(now, up) { const o = this.bo ||= new THREE.Object3D(); for (const [m] of this.items) { const e = up[m.userData.t]; for (let k = 0; k < 9; k++) { const w = Math.sin(now * (1.1 + k % 3 * .2) + k * 2.1), j = Math.abs(Math.sin(now * 7.5 + k * 1.7)); o.position.set(-14.35 - (k % 2) * .55 + e * .12, .28 + e * j * .2, (m.userData.t ? -7 : 7) + (k - 4) * .92); o.rotation.set(0, Math.PI / 2 + Math.sin(k * 7) * .35 + w * .14, w * .03 + e * Math.sin(now * 6 + k) * .06); o.scale.setScalar(SCALE * (.95 + (k % 3) * .03)); o.updateMatrix(); m.setMatrixAt(k, o.matrix); } m.instanceMatrix.needsUpdate = true; } }
  clear() { for (const [m, mat] of this.items) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose(); mat.userData.dispose(); } this.items = []; }
}
