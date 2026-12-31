// Third-person jobs: walk or run around a place, carry things, and press one
// button to do whatever makes sense where you are standing. Clicking or tapping
// the floor walks there too.
import * as T from 'three';
import { V, wrap } from './shift.js';
import { Station } from './station.js';
import { clamp, lerp } from './anim.js';
import { npc, mine } from './people.js';
import { Mate, rest } from './crew.js';
import { Mini } from './mini.js';
import { Quiet } from './quiet.js';
const W1 = new T.Vector3();

const R = new T.Raycaster();
const P = new T.Vector2();
const FLOOR = new T.Plane(new T.Vector3(0, 1, 0), 0);
const OUT = new T.Vector3();
const CP = new T.Vector3();
const CL = new T.Vector3();

// Next point on the way round furniture: the best corner of whatever blocks the straight line.
export function detour(blocks, fx, fz, x, z, box) {
  const R = 0.42,
    hit = ([bx, bz, w, d], x0, z0, x1, z1, r) => {
      let a = 0,
        b = 1;
      for (const [p, q, lo, hi] of [
        [x0, x1 - x0, bx - w / 2 - r, bx + w / 2 + r],
        [z0, z1 - z0, bz - d / 2 - r, bz + d / 2 + r],
      ]) {
        if (Math.abs(q) < 1e-6) {
          if (p < lo || p > hi) return null;
          continue;
        }
        const u = (lo - p) / q,
          v = (hi - p) / q;
        a = Math.max(a, Math.min(u, v));
        b = Math.min(b, Math.max(u, v));
      }
      return a < b - 1e-6 ? a : null;
    },
    any = (x0, z0, x1, z1) => blocks.some(k => hit(k, x0, z0, x1, z1, 0.24) != null),
    first = blocks.map(k => [hit(k, fx, fz, x, z, 0.24), k]).filter(q => q[0] != null);
  if (!first.length) return [x, z];
  let best = null,
    m = 1e9;
  for (const [, [bx, bz, w, d]] of first)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const cx = bx + sx * (w / 2 + R),
          cz = bz + sz * (d / 2 + R),
          near = Math.hypot(cx - fx, cz - fz);
        if (box && (cx < box[0] || cx > box[2] || cz < box[1] || cz > box[3])) continue;
        if (near < 0.15 || any(fx, fz, cx, cz)) continue;
        const L = near + Math.hypot(cx - x, cz - z) * (any(cx, cz, x, z) ? 1.6 : 1);
        if (L < m) {
          m = L;
          best = [cx, cz];
        }
      }
  return best || [x, z];
}

export class Walk extends Station {
  // actor: who you are. o: { x, z, yaw, box: [x0, z0, x1, z1], blocks: [[x, z, w, d]], speed }
  roam(actor, o) {
    actor = mine(actor);
    this.keepShoot = true;
    this.me = actor;
    this.o = { speed: 3.5, box: [-5, -5, 5, 5], blocks: [], ...o };
    this.x = o.x || 0;
    this.z = o.z || 0;
    this.vx = this.vz = 0;
    actor.at(this.x, this.z, o.yaw ?? Math.PI, o.y || 0);
    (this.v ? this.v.group : this.m.group).add(actor.root);
    this.spots = [];
    this.goal2 = null;
    const G = new T.Group();
    const gm = new T.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.95, depthWrite: false });
    gm.color.multiplyScalar(1.5);
    const cone = new T.Mesh(new T.ConeGeometry(0.15, 0.28, 24), gm);
    cone.rotation.x = Math.PI;
    G.add(cone);
    this.arrow = G;
    this.disc = new T.Mesh(new T.RingGeometry(0.42, 0.5, 44), gm.clone());
    this.disc.rotation.x = -Math.PI / 2;
    // Pointer at your feet for places that are out of view.
    const sh = new T.Shape();
    sh.moveTo(0, 0.95);
    sh.lineTo(0.2, 0.62);
    sh.lineTo(0, 0.71);
    sh.lineTo(-0.2, 0.62);
    this.comp = new T.Mesh(new T.ShapeGeometry(sh).rotateX(Math.PI / 2), gm.clone());
    this.comp.material.side = T.DoubleSide;
    (this.v ? this.v.group : this.m.group).add(G, this.disc, this.comp);
    // The same press path as the drag jobs, so taps on the floor become walking.
    let on = false;
    this.hands = {
      walk: true,
      cur: { x: 0, y: 0 },
      down: (x, y) => {
        on = true;
        this.goTo(x, y, true);
        return true;
      },
      move: (x, y) => on && this.goTo(x, y),
      up: () => (on = false),
      update: () => {},
      dispose: () => {},
    };
  }
  // spot: { x, z, r, y, label, sub, tap, hold, first } - label() returning null hides it.
  spot(s) {
    s = { r: 1.05, y: 1.5, ...s };
    this.spots.push(s);
    return s;
  }
  unspot(s) {
    this.spots = this.spots.filter(q => q !== s);
    if (this.at === s) this.at = null;
    if (this.goal2?.s === s) this.goal2 = null;
    if (this.work?.s === s) this.work = null;
  }
  goTo(x, y, act) {
    R.setFromCamera(P.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), this.app.stage.camera);
    FLOOR.constant = -(this.o.y || 0);
    if (!R.ray.intersectPlane(FLOOR, OUT)) return;
    const g = (this.goal2 = { x: OUT.x, z: OUT.z, t: 0 });
    // Clicking a station (or something standing on it) walks to it and uses it.
    let best = null,
      m = 90;
    for (const s of this.spots) {
      if (this.hid(s) || (s.label && !s.label())) continue;
      V.set(this.sx(s), s.y * 0.6 + (s.gy || 0), this.sz(s)).project(this.app.stage.camera);
      const d = Math.hypot((V.x * 0.5 + 0.5) * innerWidth - x, (0.5 - V.y * 0.5) * innerHeight - y);
      if (d < m) {
        m = d;
        best = s;
      }
    }
    if (best && act) {
      g.s = best;
      g.x = this.sx(best);
      g.z = this.sz(best);
    }
  }
  // Next point on the way to a place. Straight there unless something is in between.
  way(x, z, fx = this.x, fz = this.z) {
    return this.v && this.o.blocks.length ? detour(this.o.blocks, fx, fz, x, z, this.o.box) : [x, z];
  }
  // Take on a coworker. See crew.js for what find() returns.
  mate(spec, o) {
    return new Mate(this, spec, o);
  }
  callMates() {
    if (!this.mates || this.callT > 0) return;
    this.callT = 9;
    this.act('wave', 0.6);
    this.au.tone(620, 0.1, { v: 0.1 });
    this.mates.forEach(m => m.call());
    this.ui.toast(`${this.mates.map(m => m.name).join(' and ')} ${this.mates.length > 1 ? 'are' : 'is'} on it`, 'good');
  }
  // Spots on another level or in another room are out of reach.
  hid() {
    return false;
  }
  // Stick to world directions. Seen from the far side of the court, left and right swap over.
  stick(I) {
    const a = this.app.orbit.x + this.base0(),
      c = Math.cos(a),
      s = Math.sin(a);
    return [I.move.x * c + I.move.y * s, -I.move.x * s + I.move.y * c];
  }
  // Which way the camera looks before you turn it.
  base0() {
    return this.o.flip ? Math.PI : 0;
  }
  // Turn a camera around the person it follows. The further you turn, the closer it comes
  // in behind the shoulder, so any corner of a room can be looked at.
  swing(p, l) {
    const o = this.app.orbit;
    if (!o.x && !o.y) return;
    const y0 = this.o.y || 0,
      f = this.o.flip ? -1 : 1,
      k = Math.min(1, Math.abs(wrap(o.x)) / 0.8),
      K = k * k * (3 - 2 * k),
      z = this.app.zoom,
      c = Math.cos(o.x),
      s = Math.sin(o.x),
      w = this.o.wide ? 1.5 : 1,
      a = [lerp(p.x - this.x, 0, K), lerp(p.y - y0, 2.5 * z * w, K), lerp(p.z - this.z, 4.1 * z * w * f, K)],
      b = [lerp(l.x - this.x, 0, K), lerp(l.y - y0, 1.35, K), lerp(l.z - this.z, -2.4 * f, K)],
      B = this.o.box;
    p.set(this.x + a[0] * c + a[2] * s, y0 + Math.max(0.5, a[1] + o.y * 2.6), this.z - a[0] * s + a[2] * c);
    l.set(this.x + b[0] * c + b[2] * s, y0 + b[1] - o.y * 1.9, this.z - b[0] * s + b[2] * c);
    if (this.v && K > 0) {
      const m = this.o.wide ? 5 : 0.9;
      p.x = lerp(p.x, clamp(p.x, B[0] - m, B[2] + m), K);
      p.z = Math.max(p.z, B[1] - m);
    }
  }
  sx(s) {
    return typeof s.x === 'function' ? s.x() : s.x;
  }
  sz(s) {
    return typeof s.z === 'function' ? s.z() : s.z;
  }
  dist(s) {
    return Math.hypot(this.sx(s) - this.x, this.sz(s) - this.z);
  }
  // Carry something in both hands. Pass null to put it down.
  carry(obj, dy = 0) {
    this.load?.removeFromParent();
    this.load = obj;
    this.ldy = dy;
    if (obj) (this.v ? this.v.group : this.m.group).add(obj);
    this.me.a.stop();
  }
  act(name, s = 0.7) {
    this.me.play(name);
    this.actT = s;
  }
  // Stop and answer something, or do a short task, without leaving the job. See mini.js.
  quiz(g, done) {
    this.vx = this.vz = 0;
    this.goal2 = null;
    this.frozen = 1;
    this.qm = new Mini(this, g, (ok, i) => {
      this.qm = null;
      this.frozen = this.sat ? 1 : 0;
      done(ok, i);
    });
  }
  controls() {
    if (this.qm) return this.qm.controls();
    const s = this.at,
      l = s?.label?.();
    const q = this.second?.();
    return {
      stick: true,
      eye: true,
      slots: {
        ...(l ? { shoot: l } : this.idleAct && !this.at ? { shoot: this.idleAct() } : {}),
        ...(q ? { pass: q } : {}),
        ...(this.mates && !(this.callT > 0) ? { skill: `Ask ${this.mates[0].name}` } : {}),
        ...(this.help1?.label ? { timeout: this.help1.label } : this.lost1 ? { timeout: 'Walk me there' } : {}),
        ...this.extra?.(),
      },
    };
  }
  down(s) {
    if (this.qm) return this.qm.down(s);
    if (s === 'timeout' && this.help1?.label) return this.help1.take();
    if (s === 'timeout' && this.lost1) return this.lead();
    if (s === 'pass') return this.second2?.();
    if (s === 'skill' && this.mates) return this.callMates();
    if (s !== 'shoot') return this.other?.(s);
    this.use();
  }
  use() {
    const s = this.at;
    if (!s || !s.label?.()) {
      // Pressed a step too early: take that step, then do it.
      const w = this.want?.();
      if (w && !this.frozen && !this.hid(w) && w.label?.() && this.dist(w) < (w.r || 1) + 1.3)
        return void (this.goal2 = { s: w, x: this.sx(w), z: this.sz(w), t: 0 });
      return this.idleUse ? this.idleUse() : this.fidget();
    }
    this.used = (this.used || 0) + 1;
    const h = s.hold?.();
    // Let go too soon and you pick up where you left off.
    if (h) this.work = { s, h, p: h.green ? 0 : s.half || 0 };
    else s.tap?.(s);
  }
  // Nothing to use here: have a little fun instead, and somebody close by joins in.
  fidget() {
    if (this.load || this.actT > 0 || this.frozen) return;
    const k = ['wave', 'handsup', 'fistpump', 'dance1', 'flex'][(this.fd = (this.fd ?? -1) + 1) % 5];
    this.act(k, 1);
    this.au.tone(520 + (this.fd % 5) * 70, 0.06, { v: 0.07 });
    if (this.live && this.fd % 5 === 4) this.m.arena.cheer(0.55, 1.2);
  }
  up(s) {
    if (s === 'shoot' && this.work) this.stopWork();
  }
  stopWork() {
    const { h, p, s } = this.work;
    this.work = null;
    this.app.meter(null);
    h.stop?.();
    s.half = h.green || p < 0.15 ? 0 : p * 0.85;
    if (h.green) h.done(p, Math.abs(p - (h.at || 0.8)) < (h.w || 0.11), s);
  }
  update(dt) {
    this.steer(dt);
    super.update(dt);
    if (this.gone) return;
    this.callT = (this.callT || 0) - dt;
    this.mates?.forEach(m => m.update(dt));
    this.qm?.tick(dt);
    this.helpTick(dt);
    this.lostTick(dt);
    this.mark(dt);
  }
  // Nothing done for a while with somewhere to be: say what to press, and offer to walk you there.
  lostTick(dt) {
    const n = this.good + this.bad + (this.used || 0);
    if (n !== this.lostN || this.work || this.qm || this.sub || this.fin) {
      this.lostN = n;
      this.lostT = 0;
      this.lost1 = false;
      if (n !== this.leadN) this.led1 = false;
      return;
    }
    this.lostT = (this.lostT || 0) + dt;
    const w = this.want?.();
    if (this.led1) {
      const I = this.app.input.move;
      if (!w || Math.hypot(I.x, I.y) > 0.3 || this.frozen || this.guards) return (this.led1 = false);
      this.ready1?.();
      this.goal2 = { s: w, x: this.sx(w), z: this.sz(w), t: 0 };
      return;
    }
    const far = w && !this.frozen && !this.guards && (this.hid(w) || this.dist(w) > (w.r || 1));
    this.lost1 = !!far && this.lostT > [7, 12, 16][this.app.opt.level];
    if (this.lost1 && !(this.lostS > this.t - 40)) {
      this.lostS = this.t;
      this.ui.toast('Follow the yellow arrow, or use “Walk me there”');
    }
  }
  lead() {
    this.lost1 = false;
    this.led1 = true;
    this.leadN = this.lostN;
    this.lostT = 0;
    this.au.click();
  }
  // Something small to do while the arrow has nowhere to send you.
  helpTick(dt) {
    if (!this.live || this.app.shift !== this || this.fin) return;
    if (!this.help1) this.help1 = new Quiet(this);
    if (!this.help1.own) this.help1.tick(dt, !this.aim && !this.work && !this.sub && !this.held);
  }
  route(x, z) {
    return this.way(x, z);
  }
  // Walls, furniture and the edge of the job.
  place(dt, ox, oz) {
    const o = this.o;
    this.x = clamp(this.x + this.vx * dt, o.box[0], o.box[2]);
    this.z = clamp(this.z + this.vz * dt, o.box[1], o.box[3]);
    const r = 0.3;
    for (const [bx, bz, w, d] of o.blocks) {
      const qx = clamp(this.x, bx - w / 2, bx + w / 2),
        qz = clamp(this.z, bz - d / 2, bz + d / 2),
        dx = this.x - qx,
        dz = this.z - qz,
        L = Math.hypot(dx, dz);
      if (L >= r) continue;
      if (L > 1e-4) {
        this.x = qx + (dx / L) * r;
        this.z = qz + (dz / L) * r;
      } else {
        this.x = ox;
        this.z = oz;
      }
    }
    this.bound?.();
    if (o.exitTop != null) {
      const go = this.z <= o.box[1] + 0.05 && Math.abs(this.x - o.exitTop) < (o.exitW || 1.4) && this.stick(this.app.input)[1] < -0.5 && !this.work;
      this.outT = go ? (this.outT || 0) + dt : 0;
      if (this.outT > (o.exitT || 0.3)) {
        this.outT = 0;
        this.app.rove?.();
      }
    }
    // Out of the door of an indoor job.
    if (o.exit != null) {
      const go = this.z >= o.box[3] - 0.05 && Math.abs(this.x - o.exit) < 1.1 && this.stick(this.app.input)[1] > 0.5 && !this.work;
      this.outT = go ? (this.outT || 0) + dt : 0;
      if (this.outT > 0.3) {
        this.outT = 0;
        this.app.rove?.();
      }
    }
  }
  steer(dt) {
    const I = this.app.input,
      o = this.o,
      stop = this.work || this.frozen;
    let [x, z] = this.stick(I);
    if (Math.hypot(x, z) > 0.15) this.goal2 = null;
    else if (this.goal2 && !stop) {
      const g = this.goal2;
      if (g.s) {
        g.x = this.sx(g.s);
        g.z = this.sz(g.s);
      }
      const [wx, wz] = this.route(g.x, g.z, g.s),
        dx = wx - this.x,
        dz = wz - this.z,
        d = Math.hypot(dx, dz);
      g.t += dt;
      if (g.s && this.at === g.s && this.dist(g.s) < g.s.r * 0.8) {
        this.goal2 = null;
        this.use();
      } else if ((d < 0.12 && wx === g.x && wz === g.z) || g.t > 12) this.goal2 = null;
      else {
        x = dx / Math.max(d, 0.5);
        z = dz / Math.max(d, 0.5);
      }
    } else x = z = 0;
    const v = o.speed * (I.sprint ? 1.45 : 1) * (this.slow || 1) * (stop ? 0 : 1),
      // Quick off the mark, quicker to stop.
      e = 1 - Math.exp(-dt * (Math.hypot(x, z) * v < Math.hypot(this.vx, this.vz) ? 14 : 9));
    this.vx += (x * v - this.vx) * e;
    this.vz += (z * v - this.vz) * e;
    const ox = this.x,
      oz = this.z;
    this.place(dt, ox, oz);
    const m = this.me,
      ride = this.ride || [0, 0],
      rx = (this.x - ox - ride[0]) / Math.max(dt, 0.001),
      rz = (this.z - oz - ride[1]) / Math.max(dt, 0.001),
      sp = Math.hypot(rx, rz);
    // Face the way you are really going, evened out so a wall under your elbow does not shake you.
    const V2 = (this.sv ??= [0, 0]),
      ev = 1 - Math.exp(-dt * 14),
      ride1 = this.ride ? 1 / Math.max(dt, 0.001) : 0;
    V2[0] += (rx + ride[0] * ride1 - V2[0]) * ev;
    V2[1] += (rz + ride[1] * ride1 - V2[1]) * ev;
    const wx = V2[0] - ride[0] * ride1,
      wz = V2[1] - ride[1] * ride1;
    if (sp > 0.35 && Math.hypot(wx, wz) > 0.5 && !this.sub) m.yaw = Math.atan2(wx, wz);
    else if (!this.sub && this.at && (this.work || this.actT > 0))
      m.yaw = Math.atan2(this.sx(this.at) + (this.at.fx || 0) - this.x, this.sz(this.at) + (this.at.fz || 0) - this.z);
    const dy = wrap(m.yaw - m.root.rotation.y) * (1 - Math.exp(-dt * 12));
    m.root.rotation.y += dy;
    // Getting into and out of a seat is a movement, not a jump.
    const gl = this.glide;
    if (gl && (gl.t -= dt) <= 0) this.glide = null;
    m.root.position.set(this.x, o.y || 0, this.z);
    if (this.glide) this.slid(m.root.position);
    this.actT = (this.actT || 0) - dt;
    if (this.work?.h.pose) m.play(this.work.h.pose, {}, true);
    else if (this.actT <= 0) {
      if (this.load) m.play(this.eye ? 'lens' : 'carry', {}, true);
      else if (m.a.action) m.a.stop();
    }
    const c = Math.cos(m.root.rotation.y),
      s = Math.sin(m.root.rotation.y);
    m.a.update(dt, rx * c - rz * s, rx * s + rz * c, dy / Math.max(dt, 0.001));
    this.stepT = (this.stepT || 0) + sp * dt;
    // One sound per stride, longer when running.
    if (this.stepT > (sp > 3.4 ? 1.25 : 0.78)) {
      this.stepT = 0;
      if (!this.sub) {
        this.foot = !this.foot;
        this.au.step(sp > 3.4, this.v ? !this.v.soft : 1, this.foot);
        if (sp > 3.4) this.app.input.feel('step');
      }
    }
    if (this.load) {
      rest(m, this.load, this.ldy);
    }
    // The spot in reach that is in front of you wins.
    let best = null,
      bd = 9;
    for (const q of this.spots) {
      if (this.hid(q) || (q.label && !q.label())) continue;
      const dx = this.sx(q) - this.x,
        dz = this.sz(q) - this.z,
        d = Math.hypot(dx, dz);
      if (d > q.r) continue;
      const k = d / q.r - ((dx * s + dz * c) / Math.max(d, 0.2)) * 0.35 - (q === this.at ? 0.12 : 0) - (q.first || 0);
      if (k < bd) {
        bd = k;
        best = q;
      }
    }
    if (!this.work) this.at = best;
    const w = this.work;
    if (w) {
      w.p += dt / w.h.t;
      w.h.tick?.(dt, w.p);
      if (w.h.green) {
        this.app.meter(V.set(this.x, 1.3 + (o.y || 0), this.z), w.p, w.h.at || 0.8, w.h.w || 0.11);
        if (w.p > 1.12) this.stopWork();
      } else {
        this.app.meter(V.set(this.x, 1.3 + (o.y || 0), this.z), w.p * 1.12, 2, 0.01);
        if (w.p >= 1) {
          this.work = null;
          w.s.half = 0;
          this.app.meter(null);
          this.app.input.feel('good');
          w.h.stop?.();
          w.h.done(1, true, w.s);
        }
      }
    }
  }
  slid(p) {
    const g = this.glide,
      k = clamp(g.t / g.T),
      e = k * k * (3 - 2 * k);
    p.x += g.x * e;
    p.y += g.y * e;
    p.z += g.z * e;
  }
  // Start a glide from where the body is now to wherever it is put next.
  from1(T = 0.42) {
    const p = this.me.root.position;
    this.gl0 = [p.x, p.y, p.z, T];
  }
  to1(x, y, z) {
    const [a, b, c, T] = this.gl0;
    if (!this.app.opt.calm) this.glide = { x: a - x, y: b - y, z: c - z, t: T, T };
  }
  // Arrow over the next useful place, ring under the one in reach.
  mark() {
    const g = this.work ? null : this.want?.();
    this.arrow.visible = !!g;
    if (g) this.arrow.position.set(this.sx(g), (g.y || 1.5) + 0.25 + Math.sin(this.t * 5) * 0.07 + (g.gy ?? this.o.y ?? 0), this.sz(g));
    this.comp.visible = !!g && (this.hid(g) || this.dist(g) > 2.2);
    if (g) {
      const [x, z] = this.route(this.sx(g), this.sz(g), g);
      this.comp.position.set(this.x, 0.05 + (this.o.y || 0), this.z);
      this.comp.rotation.y = Math.atan2(x - this.x, z - this.z);
    }
    this.disc.visible = !!this.at;
    if (this.at) this.disc.position.set(this.sx(this.at), 0.02 + (this.o.y || 0), this.sz(this.at));
  }
  camera(dt) {
    const o = this.o,
      port = innerHeight > innerWidth,
      c = o.cam || { h: 4.3, d: 5.2, f: 46 },
      cam = this.app.stage.camera,
      zoom = this.app.zoom;
    const lim = c.lim || [o.box[0] * 0.55, o.box[2] * 0.55];
    const tx = clamp(this.x, ...lim),
      tz = lerp(this.z, c.cz ?? this.z, c.k ?? 0.35);
    if (!this.v) {
      CP.set(tx * (c.sx ?? 1), c.h * zoom + (o.y || 0), o.flip ? Math.max(-13.5, tz - c.d * zoom) : tz + c.d * zoom);
      CL.set(tx, (c.ly ?? 0.9) + (o.y || 0), tz - (c.ahead ?? 0.6) * (o.flip ? -1 : 1));
      this.swing(CP, CL);
      return this.m.camera(cam, dt, this.sim, { mode: 'Custom', pose: [CP.toArray(), CL.toArray(), c.f, lerp(5, 30, this.app.lookK)] });
    }
    const s = (this.cs ??= { x: tx, z: tz }),
      e = 1 - Math.exp(-dt * 5);
    s.x += (tx - s.x) * e;
    s.z += (tz - s.z) * e;
    const k = port ? c.port || 1.3 : 1;
    CP.set(s.x, c.h * zoom * k + (this.lean || 0), s.z + c.d * zoom * k);
    CL.set(s.x, c.ly ?? 0.9, s.z - (c.ahead ?? 0.6));
    this.swing(CP, CL);
    cam.position.copy(CP);
    cam.lookAt(CL);
    cam.fov = port ? Math.min(74, c.f * 1.3) : c.f;
    cam.updateProjectionMatrix();
  }
  // Nobody stands between you and yourself: people off the court step out of the picture.
  unblock(dt) {
    if ((this.ubT = (this.ubT || 0) - dt) > 0) return;
    this.ubT = 0.25;
    this.shy?.forEach(o => (o.visible = true));
    this.shy = [];
    if (this.sat || !this.me || this.app.venue) return;
    const c = this.app.stage.camera.position,
      dx = this.x - c.x,
      dz = this.z - c.z,
      L = dx * dx + dz * dz || 1,
      seen = new Set([this.me.root]);
    this.app.stage.scene.traverseVisible(o => {
      const r = o.isSkinnedMesh && o.parent;
      if (!r || seen.has(r)) return;
      seen.add(r);
      r.getWorldPosition(W1);
      if (Math.abs(W1.z) < 7.9 && Math.abs(W1.x) < 14.6) return;
      const k = ((W1.x - c.x) * dx + (W1.z - c.z) * dz) / L;
      if (k < 0.05 || k > 0.93 || Math.hypot(W1.x - c.x - dx * k, W1.z - c.z - dz * k) > 0.62) return;
      this.shy.push(r);
    });
    this.shy.forEach(o => (o.visible = false));
  }
  end() {
    super.end();
    this.shy?.forEach(o => (o.visible = true));
    this.qm?.close();
    this.load?.removeFromParent();
    this.arrow?.removeFromParent();
    this.disc?.removeFromParent();
    this.comp?.removeFromParent();
    this.me?.dispose();
    this.mates?.forEach(m => m.dispose());
  }
}

// ---- jobs on foot inside the bowl, around the edge of the court ----------------------
export class Floor extends Walk {
  // Walk the apron while the game is on; the whole floor when it is not.
  floor(actor, o = {}) {
    if (!this.live) this.app.poseIdle();
    this.roam(actor, {
      x: 0,
      z: 8.7,
      box: [-15.9, -7.4, 15.9, 9.15],
      speed: 5.2,
      cam: { h: 5.6, d: 7.4, f: 46, sx: 0.94, k: 1, ahead: 1.4, lim: [-15, 15] },
      ...o,
    });
    this.bound = () => {
      if (!this.closed) return;
      const X = 14.75,
        Z = 8.15;
      if (Math.abs(this.x) >= X || this.z >= Z) return;
      const a = X - Math.abs(this.x),
        b = Z - this.z;
      // Hustle off when play restarts; never jump there.
      const st = 0.16;
      if (a < b) this.x += Math.min(a, st) * Math.sign(this.x || 1);
      else this.z += Math.min(b, st);
    };
  }
  // Keep pushing at the edge of the job and you simply walk off it. See world.js.
  place(dt, ox, oz) {
    const nx = this.x + this.vx * dt,
      nz = this.z + this.vz * dt,
      [bx, bz, cx, cz] = this.o.box;
    super.place(dt, ox, oz);
    const I = this.app.input.move,
      out = nx < bx || nx > cx || nz < bz || nz > cz,
      line = this.closed && Math.hypot(this.x - nx, this.z - nz) > 0.02 && Math.abs(nx) < 14.75 && nz < 8.15 && !out;
    this.leanT = (out || line) && Math.hypot(I.x, I.y) > 0.6 && !this.work ? (this.leanT || 0) + dt : 0;
    // On Rookie it takes a real push, so nobody strays off by accident.
    if (this.leanT > (this.app.opt.level ? 0.45 : 2.5)) {
      this.leanT = 0;
      this.app.rove?.();
    }
  }
  // Is this where the job happens?
  zone(x, z) {
    const [bx, bz, cx, cz] = this.o.box;
    return x >= bx - 0.02 && x <= cx + 0.02 && z >= bz - 0.02 && z <= cz + 0.02 && !(this.closed && Math.abs(x) < 14.7 && z < 8.1 && z > -7.9);
  }
  // Shows may use the floor while play is stopped.
  get closed() {
    return this.live && !(this.stage && ['timeout', 'break'].includes(this.S.phase));
  }
  // While the ball is live the way round is along the sideline and the baselines.
  way(x, z, fx = this.x, fz = this.z) {
    if (!this.closed) return [x, z];
    const side = fz >= 8.1,
      b = Math.abs(fx) >= 14.7 ? Math.sign(fx) : 0,
      tb = Math.abs(x) >= 14.7 ? Math.sign(x) : 0;
    if (side) return z < 8.1 && b !== tb ? [tb * 15.2, 8.7] : [x, z];
    return z < 8.1 && b === tb ? [x, z] : [b * 15.2, 8.7];
  }
  // Throw something you hold to somebody a few steps away.
  lob(o, x, y, z, done) {
    this.carry(null);
    this.act('throwT', 0.45);
    const p = this.prop(o, this.x, this.z, 1.4),
      a = p.position.clone(),
      T0 = 0.28 + Math.hypot(x - a.x, z - a.z) * 0.05;
    let t = 0;
    (this.lobs ??= []).push(dt => {
      const u = clamp((t += dt) / T0);
      p.position.set(lerp(a.x, x, u), lerp(a.y, y, u) + Math.sin(u * Math.PI) * 0.7, lerp(a.z, z, u));
      p.rotation.x += dt * 7;
      if (u < 1) return true;
      p.removeFromParent();
      done();
    });
  }
  prop(o, x, z, y = 0) {
    o.position.set(x, y, z);
    this.m.group.add(o);
    (this.props ??= []).push(o);
    return o;
  }
  want() {
    return this.aim;
  }
  close() {
    this.props?.forEach(o => o.removeFromParent());
    this.crowd?.forEach(a => a.dispose());
    if (!this.live) this.app.poseClear();
  }
  person(seed, x, z, yaw, over) {
    const a = npc(seed, over);
    a.at(x, z, yaw);
    this.m.group.add(a.root);
    (this.crowd ??= []).push(a);
    return a;
  }
  part(a) {
    this.crowd = this.crowd.filter(q => q !== a);
    a.dispose();
  }
  run(dt) {
    if (this.lobs?.length) this.lobs = this.lobs.filter(q => q(dt));
    this.crowd?.forEach(a => a.update(dt));
    this.trail?.walk(this.x, this.z);
    this.trail?.people(5.4);
    this.tick(dt);
  }
}
