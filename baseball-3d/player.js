// A ballplayer: body, uniform, cap or helmet, glove, bat and catcher's gear, plus the animator that moves it all.
import * as T from 'three';
import { Human } from './human.js';
import { Animator } from './anim.js';
import { badge } from './uniform.js';
import { merge, part, cap, ball, cyl, boxg, vmat } from './geo.js';
import { umat } from './pbr.js';

const memo = {}, once = (k, f) => (memo[k] ??= f());
const PI = Math.PI;
const BODYF = [{ asian: 0.5, fA: 0.6 }, { heavy: 0.3, fB: 0.6 }, { fA: 0.4, fB: 0.3 }, { heavy: 0.5, african: 0.5 }];
const BODY = [{ cauc: 0.6, lean: 0.25, fA: 0.7 }, { heavy: 0.35, fB: 0.8 }, { lean: 0.55, fC: 0.8 }, { heavy: 0.7, asian: 0.5, fD: 0.7 }];

const leather = () => once('leather', () => umat('leather', [3, 2], { vertexColors: true, roughness: 0.8, bump: 0.9, clearcoat: 0.12, clearcoatRoughness: 0.55 }));
function gloveGeo(kind) { // fingers point down -y, pocket faces +z
  return once('glove' + kind, () => {
    const L = kind === 'c' ? 0x4a2a17 : 0x8a4f26, D = kind === 'c' ? 0x2c180d : 0x5b3217, w = kind === 'c' ? 1.18 : 1, P = [];
    P.push(part(ball(0.1), L, [0, -0.1, -0.015], [0, 0, 0], [0.95 * w, 1.05, 0.4]));
    for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.17; P.push(part(cap(0.027, 0.13), i % 2 ? L : 0x7d4722, [-Math.sin(a) * -0.2 * w, -0.215 + Math.abs(i - 1.5) * 0.012, 0.008], [0.22, 0, a * 0.8], [1.12 * w, 1, 0.85])); }
    P.push(part(cap(0.03, 0.12), L, [-0.115 * w, -0.13, 0.035], [0.25, 0, -0.42], [1, 1, 0.9]));
    P.push(part(boxg(0.075 * w, 0.12, 0.012), D, [-0.085 * w, -0.2, 0.035], [0.25, 0.3, -0.25]));
    P.push(part(new T.TorusGeometry(0.062, 0.016, 6, 18), D, [0, -0.005, 0], [PI / 2, 0, 0], [1, 0.85, 1]));
    if (kind === 'c') P.push(part(new T.TorusGeometry(0.115, 0.03, 8, 20), L, [0, -0.15, 0.012], [0.1, 0, 0], [1, 1.12, 0.8]));
    return merge(P);
  });
}
const batGeo = () => once('bat', () => {
  const r = [[0, 0.0], [0.016, 0.001], [0.0165, 0.012], [0.0125, 0.024], [0.0125, 0.2], [0.0145, 0.34], [0.022, 0.5], [0.0305, 0.64], [0.033, 0.72], [0.033, 0.83], [0.028, 0.862], [0, 0.866]].map(p => new T.Vector2(p[0] * 1.08, p[1]));
  return new T.LatheGeometry(r, 20);
});
function batMat(c) { return once('bat' + c, () => { const k = document.createElement('canvas'); k.width = 64; k.height = 256; const x = k.getContext('2d'); const base = ['#b88a55', '#1b1512', '#7a4122'][c % 3]; x.fillStyle = base; x.fillRect(0, 0, 64, 256); for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${c % 3 === 1 ? '255,255,255' : '60,30,10'},${0.03 + (i % 5) * 0.015})`; x.fillRect((i * 37) % 64, 0, 1 + (i % 3), 256); } x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, 196, 64, 60); x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect(22, 62, 20, 9); const t = new T.CanvasTexture(k); t.colorSpace = T.SRGBColorSpace; return umat('wood', [1, 1], { map: t, roughness: 0.75, bump: 0.35, tint: 0.2, clearcoat: 0.75, clearcoatRoughness: 0.16 }); }); }

export class Player {
  constructor(p, uni, o = {}) {
    const L = p.look || {}; this.p = p; this.uni = uni;
    const base = o.ump ? { outfit: 'casual', top: 0x15171c, bottom: 0x3a3d44 } : { outfit: 'base', uniform: uni, number: p.no, name: p.last };
    this.h = new Human({ ...base, sex: L.sex || 'm', skin: L.skin || 'ma', tone: L.tone, hair: L.sex === 'f' ? 'pony' : 'crop', hairColor: L.hairColor, beard: L.beard, morphs: (L.sex === 'f' ? BODYF : BODY)[L.body || 0], cache: (L.sex || 'm') + (L.body || 0), sleeve: uni ? uni.main : 0x111111, sleeveSide: L.sleeveSide || 0, shoeBase: 0x26262a, shoeAccent: uni ? uni.main : 0x111111, scale: 0.845 + (L.big ?? 0.5) * 0.055 });
    this.root = this.h.root; this.a = new Animator(this.h); this.lefty = p.throws === 'L'; this.a.lefty = this.lefty;
    this.head(o); this.hat = 'cap'; this.wear('cap');
    const gl = (this.glove = new T.Mesh(gloveGeo(o.catcher ? 'c' : 'f'), leather())); gl.castShadow = true; gl.scale.set(this.lefty ? -1.12 : 1.12, 1.12, 1.12);
    this.h.b['hand' + (this.lefty ? 'R' : 'L')].add(gl); gl.rotation.y = this.lefty ? PI / 2 : -PI / 2; gl.position.set(0, -0.02, 0);
    const b = (this.bat = new T.Mesh(batGeo(), batMat(p.no || 0))); b.castShadow = true; b.scale.setScalar(1.17); b.visible = false; this.root.add(b); b.frustumCulled = false;
    if (o.catcher) this.armor(uni ? uni.main : 0x222222, uni ? uni.alt : 0x444444);
    this.pos = this.root.position; this.yaw = 0; this.lx = this.lz = 0;
  }
  head(o) {
    const H = this.h.jp.headT.y - this.h.jp.head.y, u = this.uni, c = u ? u.main : 0x15171c, g = (this.capG = new T.Group()), k = H / 0.17;
    const crown = once('crown', () => { const s = new T.SphereGeometry(0.1, 28, 14, 0, PI * 2, 0, PI * 0.52), P = s.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), z = P.getZ(i); P.setY(i, y * (z > 0 ? 1.06 : 0.98) + (z > 0 ? 0.006 : 0)); } s.computeVertexNormals(); return s; });
    const brim = once('brim', () => { const s = new T.CylinderGeometry(0.083, 0.086, 0.006, 26, 1, false, -1.2, 2.4), P = s.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i); P.setY(i, P.getY(i) - x * x * 3.6); } s.computeVertexNormals(); return s; });
    const m = once('capm' + c, () => umat('pad', [3, 0.01], { color: c, roughness: 1.3, side: T.DoubleSide, bump: 0.25, tint: 0.08 })), m2 = u ? once('capb' + u.alt, () => new T.MeshStandardMaterial({ color: u.home === undefined ? c : u.team && u.alt === 0xf0e2c0 ? c : u.alt, roughness: 0.85 })) : m;
    const d = new T.Mesh(crown, m), b = new T.Mesh(brim, u && (/^(TX|GA|MI|MD|OH|CT|NM|HI|VT|LA)/.test(u.key)) ? m2 : m); d.scale.set(0.97, 1.02, 1.17); b.position.set(0, 0.012, 0.075); b.scale.set(1, 1, 1.12); b.rotation.x = 0.14; g.add(d, b);
    const btn = new T.Mesh(ball(0.008, 8, 6), m); btn.position.set(0, 0.106, 0); g.add(btn);
    if (u) { const t = once('badge' + u.key, () => { const q = new T.CanvasTexture(badge(o.team, 128, false)); q.colorSpace = T.SRGBColorSpace; return new T.MeshStandardMaterial({ map: q, transparent: true, alphaTest: 0.3, roughness: 0.7 }); }); const q = new T.Mesh(new T.PlaneGeometry(0.062, 0.062), t); q.position.set(0, 0.062, 0.1065); q.rotation.x = -0.42; g.add(q); }
    g.scale.setScalar(k); g.position.set(0, H * 0.53, 0.024); g.rotation.x = -0.1; g.traverse(q => (q.castShadow = true)); this.h.b.head.add(g);
    if (u) {
      const h = (this.helmG = new T.Group()), hm = once('helm' + c, () => new T.MeshPhysicalMaterial({ color: c, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.15, side: T.DoubleSide }));
      const sh = new T.Mesh(once('shell', () => new T.SphereGeometry(0.113, 32, 18, 0, PI * 2, 0, PI * 0.56)), hm); sh.scale.set(0.98, 1.04, 1.16); const br = new T.Mesh(brim, hm); br.position.set(0, 0.012, 0.085); br.scale.set(1.05, 1.3, 1.05); br.rotation.x = 0.16; h.add(sh, br);
      for (const s of [-1, 1]) { const e = new T.Mesh(once('ear', () => new T.SphereGeometry(0.052, 18, 12, 0, PI)), hm); e.position.set(s * 0.093, -0.045, -0.004); e.rotation.y = s > 0 ? PI / 2 : -PI / 2; e.scale.set(1, 1.25, 0.45); e.rotation.order = 'YXZ'; h.add(e); e.name = s > 0 ? 'L' : 'R'; e.visible = (this.p.bats === 'R') === (s > 0); }
      const q = g.children[g.children.length - 1].clone(); q.position.set(0, 0.066, 0.1245); q.rotation.x = -0.4; h.add(q);
      h.scale.setScalar(k); h.position.set(0, H * 0.5, 0.02); h.rotation.x = -0.06; h.traverse(x => (x.castShadow = true)); this.h.b.head.add(h);
    }
    if (o.catcher || o.ump) {
      const h = (this.maskG = new T.Group()), wire = once('wire', () => new T.MeshStandardMaterial({ color: 0x8e949c, metalness: 0.8, roughness: 0.35 })), pad = once('pad', () => new T.MeshStandardMaterial({ color: 0x1c1d21, roughness: 0.7 }));
      const sh = new T.Mesh(once('shell2', () => new T.SphereGeometry(0.118, 28, 18, 0, PI * 2, 0, PI * 0.6)), once('mh' + c, () => new T.MeshPhysicalMaterial({ color: c, roughness: 0.3, clearcoat: 0.7 }))); sh.scale.set(1, 1.02, 1.15); sh.rotation.x = -0.35; h.add(sh);
      for (let i = 0; i < 5; i++) { const w = new T.Mesh(once('bar', () => new T.TorusGeometry(0.1, 0.0042, 5, 20, PI)), wire); w.rotation.x = PI / 2; w.position.set(0, 0.012 - i * 0.031, 0.035); w.scale.set(1 - i * 0.05, 1.12 - Math.abs(i - 2) * 0.05, 1); h.add(w); }
      for (const s of [-1, 0, 1]) { const w = new T.Mesh(once('vbar', () => new T.TorusGeometry(0.075, 0.0042, 5, 12, PI * 0.9)), wire); w.rotation.set(0, PI / 2 - s * 0.55, 0); w.rotation.z = 0; w.position.set(s * 0.045, -0.052, 0.072); w.rotation.order = 'YXZ'; w.rotation.z = -PI / 2 + 0.16; h.add(w); }
      const j = new T.Mesh(once('chin', () => new T.TorusGeometry(0.07, 0.016, 8, 18, PI)), pad); j.rotation.x = PI / 2; j.position.set(0, -0.132, 0.06); h.add(j);
      h.scale.setScalar(k); h.position.set(0, H * 0.5, 0.02); h.traverse(x => (x.castShadow = true)); this.h.b.head.add(h);
    }
  }
  wear(k) { this.hat = k; this.capG.visible = k === 'cap'; if (this.helmG) this.helmG.visible = k === 'helm'; if (this.maskG) this.maskG.visible = k === 'mask'; if (this.h.meshes.hair) this.h.meshes.hair.visible = true; if (this.gearG) this.gearG.forEach(g => (g.visible = k === 'mask')); }
  armor(c, alt) {
    const m = vmat({ roughness: 0.5 }), P = [];
    for (let i = 0; i < 5; i++) P.push(part(cap(0.04, 0.24 - Math.abs(i - 1.5) * 0.02), i % 2 ? c : c, [0, 0.25 - i * 0.085, 0.2 + (i === 0 ? -0.03 : 0)], [0, 0, PI / 2], [1.05, 1.15, 0.65]));
    for (const s of [-1, 1]) P.push(part(ball(0.075), c, [s * 0.13, 0.27, 0.13], [0, 0, 0], [1.1, 0.8, 0.8]));
    P.push(part(boxg(0.014, 0.33, 0.012), alt, [0, 0.1, 0.23]));
    const v = new T.Mesh(merge(P), m); v.position.y = -0.07; this.h.b.chest.add(v); this.gearG = [v];
    for (const s of 'LR') {
      const g = merge([part(cap(0.062, 0.24), c, [0, -0.25, 0.05], [0, 0, 0], [1, 1, 0.75]), part(ball(0.075), c, [0, -0.02, 0.06], [0, 0, 0], [1, 1.15, 0.8]), part(boxg(0.03, 0.3, 0.02), alt, [0, -0.24, 0.093]), part(ball(0.06), c, [0, -0.45, 0.075], [0.5, 0, 0], [1, 0.6, 1.3])]);
      const q = new T.Mesh(g, m); this.h.b['shin' + s].add(q); this.gearG.push(q);
    }
    this.gearG.forEach(q => (q.castShadow = true));
  }
  role(r) { // 'field', 'bat', 'run', 'catch'
    this.glove.visible = r === 'field' || r === 'catch'; this.wear(r === 'catch' ? 'mask' : r === 'bat' || r === 'run' ? 'helm' : 'cap'); this.bat.visible = r === 'bat'; this.batOn = r === 'bat';
  }
  play(n, o, keep) { this.a.play(n, { ...(o || {}), mirror: o?.mirror ?? this.lefty }, keep); return this; }
  at(x, z, yaw) { this.pos.x = x; this.pos.z = z; this.lx = x; this.lz = z; if (yaw !== undefined) this.yaw = this.root.rotation.y = yaw; return this; }
  face(x, z) { this.yaw = Math.atan2(x - this.pos.x, z - this.pos.z); return this; }
  update(dt, turn = 9) {
    if (dt <= 0) return; const r = this.root, p = this.pos; let d = this.yaw - r.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); const s = d * Math.min(1, dt * turn); r.rotation.y += s;
    let wx = (p.x - this.lx) / dt, wz = (p.z - this.lz) / dt; const v = Math.hypot(wx, wz); if (v > 14) wx = wz = 0; this.lx = p.x; this.lz = p.z;
    const c = Math.cos(r.rotation.y), n = Math.sin(r.rotation.y); this.a.update(dt, wx * c - wz * n, wx * n + wz * c, s / dt);
    if (this.batOn) this.holdBat();
  }
  hand(out, side = this.lefty ? 'L' : 'R', d = 0.09) { const b = this.h.b['hand' + side]; b.updateWorldMatrix(true, false); return out.set(0, -d, 0).applyMatrix4(b.matrixWorld); }
  grip(out, side) { const b = this.h.b['hand' + side]; b.updateWorldMatrix(true, false); return out.set(side === 'L' ? -0.03 : 0.03, -0.085, 0).applyMatrix4(b.matrixWorld); }
  gloveAt(out) { return this.hand(out, this.lefty ? 'R' : 'L', 0.17); }
  holdBat() {
    const g = this.a.bat; if (!g) { this.bat.visible = false; return; } this.bat.visible = true;
    const m = this.a.opt.mirror ? 'R' : 'L', o = m === 'L' ? 'R' : 'L', A = this.grip(this._a ??= new T.Vector3(), o), d = (this._d ??= new T.Vector3()).set(...g.d).normalize();
    this.root.worldToLocal(A); if (!g.one) A.lerp(this.root.worldToLocal(this.grip(this._b ??= new T.Vector3(), m)), 0.5);
    this.bat.position.copy(A).addScaledVector(d, -0.13); this.bat.quaternion.setFromUnitVectors(this._u ??= new T.Vector3(0, 1, 0), d);
  }
  barrel(out) { out.set(0, 0.74, 0); this.bat.updateWorldMatrix(true, false); return out.applyMatrix4(this.bat.matrixWorld); }
}
