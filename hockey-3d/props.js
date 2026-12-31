// Things that share the ice with the players: officials, crew, mascot, resurfacer, flag, trophy, benches.
import * as THREE from 'three';
import { mesh, smin, smax, box, capsule, ellipsoid } from './sculpt.js';
import { Athlete, animate, DANCES, bakeGeometry, newAnim, uniformMaterial, SCALE } from './athlete.js';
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
    if (this.ath.kind === 'mascot' && !p.act) p.clip = p.dance > .5 ? DANCES[Math.floor((now + this.phase) / 5.2) % DANCES.length] : p.celeb ? 'happy' : null;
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
      const mat = uniformMaterial(t, t.roster[6], { white: i === 1, goalie: false, crest: crests[i] }), bm = mat.userData.baked(), m = new THREE.InstancedMesh(g, bm, 9), o = new THREE.Object3D(); for (let k = 0; k < 9; k++) { o.position.set(-14.35 - (k % 2) * .55, .28, (i ? -7 : 7) + (k - 4) * .92); o.rotation.y = Math.PI / 2 + Math.sin(k * 7) * .35; o.scale.setScalar(SCALE * (.95 + (k % 3) * .03)); o.updateMatrix(); m.setMatrixAt(k, o.matrix); } m.frustumCulled = false; m.receiveShadow = true; this.scene.add(m); m.userData.t = i;
      const tm = new Athlete(bodies, t, t.roster[6], { white: i === 1, goalie: false, crest: crests[i], detail: false, kind: 'ref' }), fa = newAnim(); fa.tap = 1; tm.pose(fa, i); const f = new THREE.InstancedMesh(bakeGeometry(tm), bm, 9); tm.dispose(); f.frustumCulled = false; f.visible = false; this.scene.add(f); this.items.push([m, mat, f]);
    });
  }
  /** Everyone up at the boards with a glove out; `near` is where each skater is along the bench. */
  fists(t, near, now) { const o = this.bo ||= new THREE.Object3D(); for (const [m, , f] of this.items) { const on = m.userData.t === t; m.visible = !on; f.visible = on; if (!on) continue; for (let k = 0; k < 9; k++) { const z = (t ? -7 : 7) + (k - 4) * .92, e = near.reduce((v, q) => Math.max(v, Math.exp(-((q - z) ** 2) * 9)), 0), w = Math.sin(now * (1.4 + k % 3 * .3) + k * 2); o.position.set(-13.98 + e * .16, .28 + Math.abs(Math.sin(now * 5 + k)) * .03, z); o.rotation.set(0, Math.PI / 2 + w * .1, -e * .07); o.scale.setScalar(SCALE * (.95 + (k % 3) * .03)); o.updateMatrix(); f.setMatrixAt(k, o.matrix); } f.instanceMatrix.needsUpdate = true; } }
  /** Lean in on a chance, jump up for a goal. */
  update(now, up) { const o = this.bo ||= new THREE.Object3D(); for (const [m] of this.items) { const e = up[m.userData.t]; for (let k = 0; k < 9; k++) { const w = Math.sin(now * (1.1 + k % 3 * .2) + k * 2.1), j = Math.abs(Math.sin(now * 7.5 + k * 1.7)); o.position.set(-14.35 - (k % 2) * .55 + e * .12, .28 + e * j * .2, (m.userData.t ? -7 : 7) + (k - 4) * .92); o.rotation.set(0, Math.PI / 2 + Math.sin(k * 7) * .35 + w * .14, w * .03 + e * Math.sin(now * 6 + k) * .06); o.scale.setScalar(SCALE * (.95 + (k % 3) * .03)); o.updateMatrix(); m.setMatrixAt(k, o.matrix); } m.instanceMatrix.needsUpdate = true; } }
  clear() { for (const [m, mat, f] of this.items) { f.removeFromParent(); f.geometry.dispose(); f.dispose(); m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose(); mat.userData.dispose(); } this.items = []; }
}

/** Caps thrown from the stands: they arc in, bounce, slide, settle, and get stacked on a shovel. */
export class Hats {
  constructor(scene, max) {
    const crown = new THREE.SphereGeometry(.16, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .82, 1.08), brim = new THREE.CylinderGeometry(.15, .15, .014, 20, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.15).translate(0, .012, .11), g = mergeHat(crown, brim);
    this.max = max; this.m = new THREE.InstancedMesh(g, std({ color: '#ffffff', roughness: .85, side: THREE.DoubleSide }), max); this.m.castShadow = true; this.m.frustumCulled = false; this.m.visible = false; this.m.layers.enable(1); scene.add(this.m); this.o = new THREE.Object3D(); this.list = [];
  }
  /** n hats from seats all round, aimed near (x, z). */
  rain(n, x, z, cols) {
    const c = new THREE.Color(); this.list = Array.from({ length: Math.min(n, this.max) }, (_, i) => {
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 9, tx = THREE.MathUtils.clamp(x + Math.sin(a) * r, -10.5, 10.5), tz = THREE.MathUtils.clamp(z + Math.cos(a) * r * 1.2, -23, 23), s = Math.random() < .5 ? -1 : 1, x0 = s * (16.5 + Math.random() * 5), y0 = 3 + (Math.abs(x0) - 16) * .5, z0 = tz + (Math.random() - .5) * 9, T = 1 + Math.random() * .5;
      this.m.setColorAt(i, c.set(cols[Math.floor(Math.random() * cols.length)])); return { tx, tz, x: x0, y: y0, z: z0, vx: (tx - x0) / T, vz: (tz - z0) / T, vy: 4.9 * T - y0 / T, ry: Math.random() * 6, rx: Math.random() * 6, wy: (Math.random() - .5) * 14, wx: 5 + Math.random() * 8, end: Math.random() < .3 ? Math.PI : 0, wait: Math.pow(Math.random(), 1.3) * 3.2, by: null };
    }); this.m.count = this.list.length; this.m.instanceColor.needsUpdate = true; this.m.visible = true; this.draw();
  }
  step(dt) {
    for (const h of this.list) {
      if (h.by) continue; if (h.wait > 0) { h.wait -= dt; continue; } h.x += h.vx * dt; h.z += h.vz * dt; h.y += h.vy * dt; const air = h.y > 0; h.vy -= 9.8 * dt;
      if (!air) { h.y = 0; h.vy = h.vy < -1.6 ? -h.vy * .24 : 0; const k = Math.exp(-dt * 2.6); h.vx *= h.vy ? .55 : k; h.vz *= h.vy ? .55 : k; h.wx = 0; h.wy *= k; }
      h.rx = h.y > .02 ? h.rx + h.wx * dt : h.rx + Math.atan2(Math.sin(h.end - h.rx), Math.cos(h.end - h.rx)) * (1 - Math.exp(-dt * 12)); h.ry += h.wy * dt;
    }
    this.draw();
  }
  /** Stack everything within reach of a shovel onto it. */
  scoop(c, r = 1) { const p = c.p, s = Math.sin(p.rot), k = Math.cos(p.rot), x = p.x + s * 1.05, z = p.z + k * 1.05; let n = 0; for (const h of this.list) if (!h.by && Math.hypot(h.x - x, h.z - z) < r) { h.by = c; h.k = c.hats = (c.hats || 0) + 1; n++; } return n; }
  carry() { for (const h of this.list) if (h.by) { const p = h.by.p, i = h.k - 1, s = Math.sin(p.rot), k = Math.cos(p.rot), a = (i % 3 - 1) * .3, f = 1.05 + (i % 2) * .16; h.x += (p.x + s * f + k * a - h.x) * .4; h.z += (p.z + k * f - s * a - h.z) * .4; h.y += (.05 + Math.floor(i / 3) * .085 - h.y) * .4; h.rx *= .7; h.ry = p.rot + i * 1.3; h.gone = !h.by.on; } }
  get left() { return this.list.filter((h) => !h.by); }
  draw() { this.list.forEach((h, i) => { this.o.position.set(h.x, h.y + (Math.abs(Math.cos(h.rx)) < .5 ? .08 : Math.cos(h.rx) < 0 ? .13 : 0), h.z); this.o.rotation.set(h.rx, h.ry, 0, 'YXZ'); this.o.scale.setScalar(h.wait > 0 || h.gone ? 0 : 1.15); this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix); }); this.m.instanceMatrix.needsUpdate = true; }
  clear() { this.list = []; this.m.count = 0; this.m.visible = false; }
}
function mergeHat(a, b) { const g = new THREE.BufferGeometry(), pa = a.attributes, pb = b.attributes, n = pa.position.count; for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array([...pa[k].array, ...pb[k].array]), 3)); g.setIndex([...a.index.array, ...[...b.index.array].map((i) => i + n)]); return g; }
