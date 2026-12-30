// Coworkers. A mate looks for something useful to do, walks there and does it,
// so a shift feels staffed. They take the calmer work and leave the urgent things
// to you, unless you call for help.
import * as T from 'three';
import { Actor, npcSpec } from './people.js';
import { clamp } from './anim.js';

const A = new T.Vector3();
const B = new T.Vector3();
const NAMES = ['Sam', 'Rosa', 'Kai', 'Priya', 'Andre', 'Mia', 'Leo', 'Nadia', 'Theo', 'June'];

// Rest a carried object on someone's palms: follow the real hand bones, so it never floats.
export function rest(actor, obj, dy = 0) {
  actor.root.updateMatrixWorld(true);
  const y = actor.root.rotation.y;
  actor.h.b.handL.getWorldPosition(A).add(actor.h.b.handR.getWorldPosition(B)).multiplyScalar(0.5);
  obj.position.set(A.x + Math.sin(y) * 0.1, A.y + 0.05 + dy, A.z + Math.cos(y) * 0.1);
  obj.rotation.y = y;
}

export class Mate {
  // find(urgent) returns null or { steps: [{ x, z, fx, fz, act, t, r, on, tick, do }], ok(), off() }
  constructor(shift, spec, { x, z, yaw = Math.PI, y = 0, v = 2.6, find, idle }) {
    this.s = shift;
    const n = shift.mates?.length || 0;
    this.name = NAMES[(Math.floor(shift.app.time * 7) + n * 3) % NAMES.length];
    this.a = new Actor({ ...npcSpec(spec.seed ?? 4 + n), cache: 'mate' + (spec.seed ?? n), outfit: 'casual', ...spec });
    this.a.at(x, z, yaw, y);
    this.home = [x, z, yaw];
    this.v = v;
    this.find = find;
    this.idle = idle;
    this.wait = 1.5 + n;
    this.done = 0;
    (shift.v ? shift.v.group : shift.m.group).add(this.a.root);
    (shift.mates ??= []).push(this);
  }
  get x() {
    return this.a.root.position.x;
  }
  get z() {
    return this.a.root.position.z;
  }
  carry(o, dy = 0) {
    this.load?.removeFromParent();
    this.load = o;
    this.ldy = dy;
    if (o) (this.s.v ? this.s.v.group : this.s.m.group).add(o);
  }
  // Something of theirs is finished: it helps the building, not your grade.
  helped(n = 1) {
    this.done += n;
    this.s.team = (this.s.team || 0) + n;
  }
  call() {
    this.urge = 1;
    if (!this.job) this.wait = 0;
    this.a.play('wave');
    this.wv = 0.5;
  }
  stop() {
    const j = this.job;
    this.job = null;
    this.carry(null);
    this.a.path = [];
    this.a.a.stop();
    this.wait = 0.6;
    j?.off?.();
  }
  update(dt) {
    const a = this.a;
    this.wv = (this.wv || 0) - dt;
    if (this.job && this.job.ok && !this.job.ok()) this.stop();
    if (!this.job && (this.wait -= dt) < 0) {
      this.job = this.find(this.urge, this);
      this.wait = 0.5;
      if (this.job) {
        this.urge = 0;
        this.i = 0;
        this.k = 0;
        this.stuck = 0;
      }
    }
    const st = this.job?.steps[this.i];
    let tx = this.home[0],
      tz = this.home[1];
    if (st) {
      tx = typeof st.x === 'function' ? st.x() : st.x;
      tz = typeof st.z === 'function' ? st.z() : st.z;
    }
    const d = Math.hypot(tx - this.x, tz - this.z);
    const busy = st && this.k > 0;
    if (d > (busy ? 0.7 : st?.r || 0.3)) {
      const [wx, wz] = this.s.way(tx, tz, this.x, this.z);
      a.go([[wx, wz]], (st ? this.v : 1.6) * (this.urge ? 1.3 : 1));
      if (this.wv < 0) this.load ? a.play('carry', {}, true) : a.a.stop();
      this.stuck += dt;
      if (this.stuck > 14 && st) return this.stop();
    } else {
      a.path = [];
      if (st) {
        if (!this.k) st.on?.(this);
        this.k += dt;
        this.stuck = 0;
        a.yaw = Math.atan2(st.fx || 0, st.fz ?? (st.fx ? 0 : -1));
        a.play(st.act || 'serve', {}, true);
        st.tick?.(dt, clamp(this.k / (st.t || 1)), this);
        if (this.k > (st.t || 1)) {
          a.a.stop();
          st.do?.(this);
          this.k = 0;
          if (this.job && ++this.i >= this.job.steps.length) {
            this.job = null;
            this.wait = 0.8 + Math.random();
            this.carry(null);
          }
        }
      } else {
        a.yaw = this.home[2];
        if (this.wv < 0) this.idle ? a.play(this.idle, {}, true) : a.a.stop();
      }
    }
    a.update(dt);
    // Walk around furniture and around you.
    const p = a.root.position,
      push = (x, z, w, h, r) => {
        const qx = clamp(p.x, x - w / 2, x + w / 2),
          qz = clamp(p.z, z - h / 2, z + h / 2),
          dx = p.x - qx,
          dz = p.z - qz,
          L = Math.hypot(dx, dz);
        if (L >= r || L < 1e-4) return;
        // Slide past rather than stop dead.
        const s = this.v * dt * 0.6 * (dx * (tz - p.z) - dz * (tx - p.x) > 0 ? -1 : 1);
        p.x = qx + (dx / L) * r - (dz / L) * s;
        p.z = qz + (dz / L) * r + (dx / L) * s;
      };
    for (const [x, z, w, h] of this.s.o.blocks) push(x, z, w, h, 0.3);
    push(this.s.x, this.s.z, 0, 0, 0.6);
    for (const m of this.s.mates) if (m !== this) push(m.x, m.z, 0, 0, 0.55);
    if (this.load) rest(a, this.load, this.ldy);
  }
  dispose() {
    this.load?.removeFromParent();
    this.a.dispose();
  }
}
