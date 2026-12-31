// Puts the simulation on screen: ballpark, both squads, umpires, the ball, effects and cameras.
import * as T from 'three';
import { Park, LIGHTS, makeSky, MOUND } from './park.js';
import { Player } from './player.js';
import { kit } from './uniform.js';
import { HOME, ZONE, RUBBER, BAGS, pathAt, foulGap } from './sim.js';
import { RELEASE } from './moves.js';
const PI = Math.PI, V = () => new T.Vector3(), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const tmp = V(), tmp2 = V(), S2 = Math.SQRT2;
export const moundY = (x, z) => MOUND * (1 - T.MathUtils.smoothstep(Math.hypot(x, z - RUBBER), 0.75, 2.85));
const RUBZ = RUBBER + 0.12;

export class World {
  constructor(stage) {
    this.st = stage; const s = (this.scene = stage.scene); this.squads = [new Map(), new Map()]; this.t = 0; this.hype = 0.15; this.cam = { p: new T.Vector3(0, 12, 26), l: new T.Vector3(0, 2, -30), f: 40, tp: V(), tl: V(), tf: 40, k: 4 }; this.shake = 0;
    const bt = document.createElement('canvas'); bt.width = 128; bt.height = 64; const x = bt.getContext('2d'); x.fillStyle = '#f4f2ea'; x.fillRect(0, 0, 128, 64); x.strokeStyle = '#c4242b'; x.lineWidth = 2.4; x.setLineDash([3, 2]); for (const o of [0, 1]) { x.beginPath(); for (let i = 0; i <= 128; i += 2) x.lineTo(i, 32 + (o ? 1 : -1) * (12 + 9 * Math.cos(i / 128 * PI * 4))); x.stroke(); }
    const tx = new T.CanvasTexture(bt); tx.colorSpace = T.SRGBColorSpace; this.ball = new T.Mesh(new T.SphereGeometry(0.037, 20, 14), new T.MeshStandardMaterial({ map: tx, roughness: 0.55, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.12 })); this.ball.castShadow = true; s.add(this.ball); this.ballP = V();
    const line = new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthTest: false }), zg = new T.BufferGeometry(), w = ZONE.w - 0.03, P = []; const L = (a, b, c, d) => P.push(a, b, 0, c, d, 0); for (const X of [-w, w]) L(X, ZONE.lo, X, ZONE.hi); for (const Y of [ZONE.lo, ZONE.hi]) L(-w, Y, w, Y); zg.setAttribute('position', new T.Float32BufferAttribute(P, 3)); this.zone = new T.LineSegments(zg, line); this.zone.position.z = ZONE.z; this.zone.renderOrder = 20; s.add(this.zone);
    const flat = (g, c, o = 0.9) => { const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, side: T.DoubleSide, fog: false, toneMapped: false })); m.renderOrder = 21; m.visible = false; m.position.z = ZONE.z; s.add(m); return m; };
    this.pci = flat(new T.RingGeometry(0.9, 1, 48), 0xf4c34a); this.pciDot = flat(new T.CircleGeometry(0.018, 16), 0xf4c34a); this.mark = flat(new T.CircleGeometry(0.038, 24), 0xff5a3c); this.meter = flat(new T.RingGeometry(0.94, 1, 48), 0xffffff);
    this.spot = new T.Mesh(new T.RingGeometry(0.75, 1, 40).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: 0xf4c34a, transparent: true, opacity: 0.8, depthWrite: false })); this.spot.visible = false; this.spot.position.y = 0.04; s.add(this.spot);
    const bg = document.createElement('canvas'); bg.width = bg.height = 64; const q = bg.getContext('2d'), gr = q.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = gr; q.fillRect(0, 0, 64, 64); this.blob = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(bg), transparent: true, depthWrite: false })); s.add(this.blob);
    const N = (this.tn = 46), tg = new T.BufferGeometry(); this.tp = new Float32Array(N * 6); this.tc = new Float32Array(N * 8); tg.setAttribute('position', new T.BufferAttribute(this.tp, 3)); tg.setAttribute('color', new T.BufferAttribute(this.tc, 4)); const ix = []; for (let i = 0; i < N - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); tg.setIndex(ix); this.trail = new T.Mesh(tg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: false })); this.trail.frustumCulled = false; s.add(this.trail); this.hist = [];
    this.dust = new Parts(s, 260, 'rgba(255,255,255,1)', T.NormalBlending); this.sparks = new Parts(s, 900, 'rgba(255,255,255,1)', T.AdditiveBlending); this.conf = [];
    this.lost = new T.Mesh(new T.CylinderGeometry(0.034, 0.014, 0.86, 10), new T.MeshStandardMaterial({ color: 0xb88a55, roughness: 0.4 })); this.lost.visible = false; this.lost.castShadow = true; s.add(this.lost);
  }
  setPark(home, away, tod, q) {
    const key = home.id + away.id + tod + q; if (key === this.pkey) return; this.pkey = key; this.park?.dispose(); if (this.sky) { this.sky.removeFromParent(); this.sky.geometry.dispose(); this.sky.material.dispose(); } this.env?.dispose();
    const L = LIGHTS[tod]; this.sky = makeSky(L); const pm = new T.PMREMGenerator(this.st.r), es = new T.Scene(); es.add(this.sky); this.env = pm.fromScene(es, 0.02, 1, 2000); pm.dispose(); this.scene.add(this.sky); this.st.light({ ...L, env: this.env.texture }); this.park = new Park(home, away, tod, q); this.scene.add(this.park.group); this.tod = tod;
  }
  clearSquads() { for (const m of this.squads) { for (const p of m.values()) p.h.dispose(); m.clear(); } this.umps?.forEach(u => u.h.dispose()); this.umps = null; }
  // Builds both clubs a few people at a time so the loading bar can move.
  async build(rosters, tick = () => {}) {
    this.clearSquads(); this.homeKit = kit(rosters[1].team, true); this.roadKit = kit(rosters[0].team, false); let n = 0;
    for (const t of [0, 1]) { const R = rosters[t], u = t ? this.homeKit : this.roadKit; for (const p of [...R.order, R.arms[0]]) { const a = new Player(p, u, { team: R.team, catcher: p.pos === 'C' }); a.root.visible = false; this.scene.add(a.root); this.squads[t].set(p.pos === 'P' ? 'P' : p.id, a); if (++n % 2 === 0) { tick(n / 22); await new Promise(r => setTimeout(r)); } } }
    this.umps = [0, 1].map(i => { const a = new Player({ no: 0, look: { skin: i ? 'mc' : 'mb', body: 1, big: 0.6, hairColor: 0x2a2018 }, throws: 'R' }, null, { ump: 1 }); a.role('run'); a.wear(i ? 'cap' : 'mask'); a.glove.visible = false; this.scene.add(a.root); return a; }); this.reset();
  }
  who(t, p) { return this.squads[t].get(p.pos === 'P' ? 'P' : p.id); }
  reset() { for (const m of this.squads) for (const a of m.values()) { a.root.visible = false; a.on = 0; } this.umps?.[0].at(-0.25, 2.35, PI); this.umps?.[1].at(21.6, -25, -PI / 2 - 0.5); this.out = []; this.hist.length = 0; this.lost.visible = false; }
  // ---- one frame
  sync(g, dt, o = {}) {
    this.t += dt; const def = 1 - g.half, ph = g.phase, pt = g.pt, live = ph === 'play' || ph === 'derby', used = new Set(), k = g.ball, home = 1 - Math.exp(-dt * 12), pitching = ph === 'windup' || ph === 'pitch';
    const put = (a, x, z, r = home) => { if (!a.on) { a.at(x, z); a.on = 1; a.a.first = true; a.root.visible = true; } a.pos.x += (x - a.pos.x) * r; a.pos.z += (z - a.pos.z) * r; a.pos.y = moundY(a.pos.x, a.pos.z); used.add(a); };
    // ---- fielders
    if (!g.derby) for (const F of g.fielders) {
      const a = this.who(def, F.p); if (!a) continue; F.actor = a; const isP = F.pos === 'P', isC = F.pos === 'C'; if (a.r !== (isC ? 'catch' : 'field')) { a.r = isC ? 'catch' : 'field'; a.role(a.r); a.a.stop(); }
      let x = F.x, z = F.z; if (isP && !live && ph !== 'dead') { z = RUBZ; x = 0; if (a.onMound !== 1) a.onMound = 1; }
      const throwing = isP && a.a.action === 'pitch' && a.a.busy; if (isP && (throwing || (pitching && pt < 3))) { x = 0; z = RUBZ; } else if (isP && a.wasP) { const s = a.h.scale * 1.05; a.pos.z += s; a.lz += s; } a.wasP = throwing; if (isC && !live && ph !== 'dead') { x = 0; z = HOME.C[1]; }
      const vx = F.x - (F.px ?? F.x), vz = F.z - (F.pz ?? F.z), mv = Math.hypot(vx, vz) / Math.max(dt, 0.001); F.px = F.x; F.pz = F.z; put(a, x, z); const P = g.play?.plan, near = live && k.s === 'air' ? Math.hypot(k.x - F.x, k.z - F.z) : 99; a.a.glove = null;
      if (throwing) a.yaw = 0; else if (F.act && this.t < F.act) { /* finishing a throw or dive */ }
      else if (live) {
        if (mv > 1.2) { a.yaw = Math.atan2(vx, vz); if (a.a.action !== 'dive') a.a.stop(); } else { a.face(k.x, k.z); if (F.has || k.s === 'throw' || a.a.action === 'crouch' || a.a.action === 'rest') a.a.stop(); else if (!a.a.action) a.play('field', { k: 0.6, ph: F.x }, true); }
        if (F === P?.F && near < 3.2 && k.y < 2.7) this.reach(a, k, 1 - clamp((near - 1) / 2.2)); if (k.s === 'throw' && k.rec === F && k.tt > k.T - 0.45) { this.reach(a, { x: k.x, y: Math.max(1, k.y), z: k.z }, clamp((k.tt - k.T + 0.45) * 5)); if (F.pos === '1B' && k.b === 1 && a.a.action !== 'stretch') a.play('stretch'); }
      } else if (isC) { a.yaw = PI; const c = g.call, m = ph === 'pitch' ? g.pitch : null; let tx = c ? c.tx : 0, ty = c ? c.ty : 0.7; if (m) { const u = clamp((pt / m.T - 0.35) * 2); tx = lerp(tx, m.tx, u); ty = lerp(ty, m.ty, u); } a.play('crouch', { x: -tx / a.h.scale, y: clamp(ty, 0.3, 1.5) / a.h.scale, mirror: false }, true); }
      else if (isP) { a.yaw = 0; if (!a.a.busy) a.play('set', {}, true); } else { a.face(0, 0); if (pitching) a.play('field', { ph: F.x * 3 }, true); else if (mv > 1) { a.yaw = Math.atan2(vx, vz); a.a.stop(); } else if (/F$/.test(F.pos) ? this.t % 14 < 5 : this.t % 11 < 4) a.play('rest', {}, true); else if (a.a.action === 'rest' || a.a.action === 'field') a.a.stop(); }
    } else { const a = this.who(def, g.pitcher); if (a.r !== 'field') { a.r = 'field'; a.role('field'); } put(a, 0, RUBZ); a.yaw = 0; if (!a.a.busy) a.play('set', {}, true); }
    // ---- the batter and runners
    const run = live && !g.derby ? g.runners : g.trotters || g.on.filter(Boolean), bp = (ph === 'dead' && this.hold) || (this.hold = null, g.batter), bat = this.who(g.half, bp), inBox = ph === 'ready' || pitching || ph === 'call' || g.derby || (ph === 'dead' && !g.trotters);
    for (const r of run || []) {
      const a = this.who(g.half, r.p); if (!a || (inBox && a === bat && !live)) continue; if (r.out) { if (!r.gone) { r.gone = 1; const p = pathAt(r.s); this.out.push({ a, x: a.pos.x, z: a.pos.z, t: 0, s: p }); } continue; } if (r.home && r.s >= 4) { if (!r.gone) { r.gone = 1; this.out.push({ a, x: a.pos.x, z: a.pos.z, t: 0 }); if (r.hr || g.play?.hr) a.play('joy', { ph: a.pos.x }); } continue; }
      if (r === g.play?.batter && (a.a.action === 'swing' || a.a.action === 'bunt') && a.a.at < (r.hr ? 1.3 : 0.62)) { used.add(a); continue; } if (a.r !== 'run') { if (a.r === 'bat' && a.bat.visible) this.drop(a); a.r = 'run'; a.role('run'); a.a.stop(); }
      const [x, z] = pathAt(r.s), mv = Math.abs(r.s - r.tgt) > 0.01 && r.s !== a.ls; a.ls = r.s; put(a, x, z, 1 - Math.exp(-dt * 16)); if (mv && !(r.wait > 0)) { const q = pathAt(clamp(r.s + (r.tgt > r.s ? 0.02 : -0.02), 0, 4)); a.yaw = Math.atan2(q[0] - x, q[1] - z); if (a.a.action === 'leadoff') a.a.stop(); if (live && Math.abs(r.tgt - r.s) < 0.115 && r.tgt > r.s && r.tgt !== 1 && k.s !== 'air' && a.a.action !== 'slide' && this.near(g, r.tgt)) { a.play('slide', { mirror: false }); this.puff(x, z, 14); } } else if (a.a.action !== 'slide') { a.face(0, -8); if (pitching) a.play('leadoff', {}, true); else if (a.a.action === 'leadoff') a.a.stop(); }
    }
    if (inBox) {
      if (bat.r !== 'bat') { bat.r = 'bat'; bat.role('bat'); bat.a.stop(); bat.on = 0; } const s = bp.bats === 'L' ? 1 : -1; put(bat, s * 0.93, -0.06); bat.yaw = -s * PI / 2; if (!bat.on) bat.root.rotation.y = bat.yaw; const m = s > 0;
      if (bat.a.action !== 'swing' && bat.a.action !== 'bunt') { if (ph === 'ready' && this.t - (this.boxT || 0) < 0 ) bat.play('batshoulder', { mirror: m }, true); else bat.play('stance', { mirror: m, load: ph === 'windup' ? clamp((pt - 0.6) * 2.2) : ph === 'pitch' ? 1 : 0 }, true); } else if (bat.a.at > 1.5 && !live) bat.a.stop();
    }
    for (const o of this.out) { const a = o.a; o.t += dt; if (used.has(a)) { o.t = 99; continue; } const sd = g.half ? 1 : -1, tx = sd * 26, tz = -4, d = Math.hypot(tx - a.pos.x, tz - a.pos.z), v = o.t < 0.9 ? 0 : 3.4; if (o.t > 0.9 && a.a.action) a.a.stop(); if (d > 1) { a.pos.x += (tx - a.pos.x) / d * v * dt; a.pos.z += (tz - a.pos.z) / d * v * dt; if (v) a.face(tx, tz); } a.pos.y = moundY(a.pos.x, a.pos.z); used.add(a); if (o.t > 9 || d < 1) { o.t = 99; used.delete(a); } } this.out = this.out.filter(o => o.t < 90);
    for (const m of this.squads) for (const a of m.values()) { if (used.has(a)) { a.root.visible = !(o.hide && o.hide(a)); a.update(dt); } else if (a.on) { a.on = 0; a.root.visible = false; a.r = null; } }
    if (this.umps) { const [u, b] = this.umps; u.root.visible = !o.noUmp && !g.derby; b.root.visible = !g.derby; if (!u.a.busy) { if (pitching || ph === 'call') u.play('umpset', { mirror: false }, true); else u.a.stop(); } u.yaw = PI; b.face(k.x || 0, k.z || 0); u.update(dt); b.update(dt); }
    this.moveBall(g, dt); this.dust.step(dt, -0.4); this.sparks.step(dt, -3.2); this.fly(dt);
  }
  near(g, b) { const B = BAGS[b % 4], h = g.holder; return (h && Math.hypot(h.x - B[0], h.z - B[1]) < 5) || (g.ball.s === 'throw' && g.ball.b === b % 4); }
  reach(a, k, w) { a.root.updateMatrixWorld(); a.root.worldToLocal(tmp.set(k.x, k.y, k.z)); const s = a.h.scale; a.a.glove = { x: tmp.x * s, y: clamp(tmp.y * s, 0.12, 2.5), z: Math.max(0.25, tmp.z * s), w }; }
  drop(a) { const b = a.bat; b.updateWorldMatrix(true, false); this.lost.visible = true; b.getWorldPosition(this.lost.position); this.lost.material = b.material; this.lost.rotation.set(1.2, a.yaw, 0.4); this.lv = [a.p.bats === 'L' ? 1.4 : -1.4, 1.2, 0.6]; }
  moveBall(g, dt) {
    const k = g.ball, b = this.ball, p = this.ballP; b.visible = true; let trail = false, big = 1.15;
    const P = this.who(1 - g.half, g.pitcher); if (k.s === 'hand' || (g.phase === 'windup')) { P?.hand(p, undefined, 0.11); if (!P?.on) b.visible = false; }
    else if (k.s === 'pitch') { p.set(k.x, k.y + MOUND * clamp(1 - g.pt / 0.25) * 0, k.z); const u = clamp(g.pt / 0.1); if (u < 1 && P) { P.hand(tmp, undefined, 0.11); p.lerp(tmp, (1 - u) * 0.8); } b.rotation.x += dt * 60; trail = true; big = 1.3; }
    else if (k.s === 'air') { p.set(k.x, k.y, k.z); b.rotation.x -= dt * 40; trail = true; big = 1.7 + clamp(this.st.camera.position.distanceTo(p) / 45, 0, 2.2); }
    else if (k.s === 'throw') { if (k.tt < 0) { const a = k.F ?? g.fielders.find(f => f.x === k.from[0] && f.z === k.from[2])?.actor; if (a) a.hand(p, undefined, 0.1); else p.set(...k.from); } else { p.set(k.x, k.y, k.z); trail = true; } big = 1.7 + clamp(this.st.camera.position.distanceTo(p) / 60, 0, 1.2); }
    else if (k.s === 'held' && g.holder?.actor) { g.holder.actor.gloveAt(p); big = 1.2; } else if (k.s === 'mitt') { const c = this.who(1 - g.half, g.fielders[1].p); c.gloveAt(p); } else if (k.s === 'gone') { p.y -= dt * 12; if (p.y < 0) b.visible = false; }
    b.position.copy(p); b.scale.setScalar(big); this.blob.visible = b.visible && (k.s === 'air' || k.s === 'throw' || k.s === 'pitch'); this.blob.position.set(p.x, 0.03, p.z); this.blob.scale.setScalar(0.35 * big * (1 + p.y * 0.05)); this.blob.material.opacity = clamp(1 - p.y / 45, 0.25, 1);
    const H = this.hist; if (trail) { H.push(p.clone()); if (H.length > this.tn) H.shift(); } else if (H.length) H.splice(0, 3); this.ribbon(k.s === 'pitch' ? 0.024 : 0.05 * big, k.s === 'air' ? 0.5 : 0.28);
  }
  ribbon(w, al) { const H = this.hist, n = H.length, c = this.st.camera.position, P = this.tp, C = this.tc; for (let i = 0; i < this.tn; i++) { const j = Math.min(i, n - 1), a = H[j]; if (!a) { P.fill(0); C.fill(0); break; } const b = H[Math.min(j + 1, n - 1)], q = H[Math.max(0, j - 1)]; tmp.subVectors(b, q); tmp2.subVectors(c, a).cross(tmp).normalize().multiplyScalar(w * (0.15 + 0.85 * j / n)); P.set([a.x + tmp2.x, a.y + tmp2.y, a.z + tmp2.z, a.x - tmp2.x, a.y - tmp2.y, a.z - tmp2.z], i * 6); const o = Math.pow(j / n, 2) * al; C.set([1, 0.97, 0.88, o, 1, 0.97, 0.88, o], i * 8); } const g = this.trail.geometry; g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; }
  fly(dt) { const l = this.lost; if (l.visible && this.lv) { const v = this.lv; v[1] -= 9.8 * dt; l.position.x += v[0] * dt; l.position.y += v[1] * dt; l.position.z += v[2] * dt; l.rotation.x += dt * 9; if (l.position.y < 0.04) { l.position.y = 0.04; l.rotation.set(PI / 2, 0, 0.7); this.lv = null; } } if (this.fw > 0) { this.fw -= dt; this.fn = (this.fn || 0) - dt; if (this.fn <= 0) { this.fn = 0.28; const x = (Math.random() - 0.5) * 130, y = 42 + Math.random() * 26, z = -150 - Math.random() * 20, c = new T.Color().setHSL(Math.random(), 0.8, 0.6).multiplyScalar(3); for (let i = 0; i < 70; i++) { const a = Math.random() * PI * 2, b = Math.acos(2 * Math.random() - 1), s = 15 + Math.random() * 3; this.sparks.add(x, y, z, Math.sin(b) * Math.cos(a) * s, Math.cos(b) * s, Math.sin(b) * Math.sin(a) * s, 1.5 + Math.random() * 0.5, 1.6, c); } this.onBoom?.(); } } }
  puff(x, z, n = 10, y = 0.1) { const c = new T.Color(0.55, 0.36, 0.23); for (let i = 0; i < n; i++) this.dust.add(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 2.4, 0.6 + Math.random() * 1.2, (Math.random() - 0.5) * 2.4, 0.5 + Math.random() * 0.6, 0.7, c); }
  fireworks(s = 5) { this.fw = s; }
  // Camera: name the shot, the camera eases there (or cuts).
  shot(p, l, f, k = 4, cut = false) { const c = this.cam; c.tp.set(...p); c.tl.set(...l); c.tf = f; c.k = k; if (cut) { c.p.copy(c.tp); c.l.copy(c.tl); c.f = f; } }
  camera(dt) {
    const c = this.cam, e = 1 - Math.exp(-dt * c.k), cam = this.st.camera, a = cam.aspect; c.p.lerp(c.tp, e); c.l.lerp(c.tl, e); c.f += (c.tf - c.f) * e; this.shake *= Math.exp(-dt * 7); const s = this.shake; cam.position.set(c.p.x + (Math.random() - 0.5) * s, c.p.y + (Math.random() - 0.5) * s, c.p.z); const f = a < 1.35 ? 2 * Math.atan(Math.tan(c.f * PI / 360) * Math.min(1.75, Math.pow(1.35 / a, 0.85))) * 180 / PI : c.f; if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); } cam.lookAt(c.l); cam.updateMatrixWorld(); const d = c.p.distanceTo(c.l), near = Math.min(d, 60); void near;
  }
  light(g, close) { const b = this.ballP; if (close) this.st.focus(0, -8.5, 13); else { const c = this.cam; const x = lerp(c.l.x, b.x, 0.4), z = lerp(c.l.z, b.z, 0.4); this.st.focus(clamp(x, -45, 45), clamp(z, -95, 5), 46); } }
  aimAt(px, py, out) { const cam = this.st.camera; tmp.set(px * 2 - 1, 1 - py * 2, 0.5).unproject(cam).sub(cam.position); const t = (ZONE.z - cam.position.z) / tmp.z; out[0] = cam.position.x + tmp.x * t; out[1] = cam.position.y + tmp.y * t; return out; }
  // A seat in the stands: along: meters up the first base line, row 0 at the rail.
  seat(along, row, side = 1) { const o = foulGap(along) + 0.92 + row * 0.86; return [side * (along + o) / S2, 1.05 + row * 0.4, (-along + o) / S2]; }
}
class Parts {
  constructor(s, n, col, blend) { this.n = n; this.i = 0; this.P = new Float32Array(n * 3); this.C = new Float32Array(n * 4); this.S = new Float32Array(n); this.V = new Float32Array(n * 3); this.L = new Float32Array(n * 2); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.P, 3)); g.setAttribute('color', new T.BufferAttribute(this.C, 4)); g.setAttribute('size', new T.BufferAttribute(this.S, 1)); void col; this.m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: blend, vertexColors: true, vertexShader: 'attribute float size;varying vec4 k;void main(){k=color;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=size*620./max(.1,-p.z);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec4 k;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(k.rgb,k.a*smoothstep(.5,.1,d));}' })); this.m.frustumCulled = false; s.add(this.m); }
  add(x, y, z, vx, vy, vz, life, size, c) { const i = (this.i = (this.i + 1) % this.n); this.P.set([x, y, z], i * 3); this.V.set([vx, vy, vz], i * 3); this.L[i * 2] = this.L[i * 2 + 1] = life; this.S[i] = size; this.C.set([c.r, c.g, c.b, 0.6], i * 4); }
  step(dt, g) { let any = 0; for (let i = 0; i < this.n; i++) { if (this.L[i * 2] <= 0) { this.C[i * 4 + 3] = 0; continue; } any = 1; this.L[i * 2] -= dt; const d = Math.exp(-dt * 1.5); for (let c = 0; c < 3; c++) { this.V[i * 3 + c] *= d; this.P[i * 3 + c] += this.V[i * 3 + c] * dt; } this.V[i * 3 + 1] += g * dt; this.C[i * 4 + 3] = 0.65 * Math.max(0, this.L[i * 2] / this.L[i * 2 + 1]); } this.m.visible = !!any; const A = this.m.geometry.attributes; A.position.needsUpdate = A.color.needsUpdate = A.size.needsUpdate = true; }
}
export { RELEASE };
