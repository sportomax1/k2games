// Walking anywhere. Any job can leave its post and go onto the court, up into the
// seats, out to the concourse, up the escalators or through any door. The building
// reacts: whistles, technical fouls, annoyed fans, security, and a mark on your grade.
import * as T from 'three';
import { Actor, npc, npcSpec } from './people.js';
import { castOf } from './cast.js';
import { sign } from './venues.js';
import { V, wrap } from './shift.js';
import { clamp, lerp } from './anim.js';
import { Walk, Floor, detour } from './walk.js';
import { ringAt, ringOf, ringLen, step, grade, guide, off, near, TIERS, BANKS, SECTIONS, FRONTS } from './ring.js';
import { SHOPS, spotAt } from './concourse.js';
import { ROOMS, snack } from './rooms.js';
import { nick } from './data.js';

const guard = seed => new Actor({ ...npcSpec(seed), cache: 'guard' + seed, top: 0x14181f, bottom: 0x14181f, cap: 0x14181f, outfit: 'casual' });
export const place = (lv, o, i, d = 0) => {
  const p = spotAt(o, i, d);
  return grade({ lv, x: p.x, z: p.z, row: null });
};
// Somebody who can find their own way round the building.
export class Body {
  constructor(w, actor, p, yaw = 0) {
    this.w = w;
    this.a = actor;
    this.p = grade({ row: null, ...p });
    actor.at(p.x, p.z, yaw, this.p.y);
    w.m.group.add(actor.root);
  }
  // Head for q at speed v. Returns true on arrival.
  go(q, v, dt, r = 0.4) {
    const p = this.p,
      a = this.a,
      ox = p.x,
      oz = p.z;
    let there = p.lv === q.lv && Math.hypot(q.x - p.x, q.z - p.z) < r;
    if (!there) {
      const [x, z] = guide(p, q),
        dx = x - p.x,
        dz = z - p.z,
        d = Math.hypot(dx, dz) || 1,
        s = Math.min(d, v * dt);
      step(p, p.x + (dx / d) * s, p.z + (dz / d) * s);
      a.yaw = Math.atan2(dx, dz);
    }
    const f = Math.max(dt, 0.001),
      vx = (p.x - ox) / f,
      vz = (p.z - oz) / f,
      dy = wrap(a.yaw - a.root.rotation.y) * Math.min(1, dt * 9);
    a.root.rotation.y += dy;
    a.root.position.set(p.x, lerp(a.root.position.y, p.y, Math.min(1, dt * 12)), p.z);
    if (Math.hypot(vx, vz) > 0.3 && a.a.action) a.a.stop();
    const c = Math.cos(a.root.rotation.y),
      n = Math.sin(a.root.rotation.y);
    a.a.update(dt, vx * c - vz * n, vx * n + vz * c, dy / f);
    return there;
  }
  end() {
    this.a.dispose();
  }
}

// A lit mat in front of a way out.
export const mat = (v, x, z) => {
  const s = sign(['EXIT  ▼'], 1.5, 0.42, '#0f3a26', '#c8ffe0');
  s.rotation.x = -Math.PI / 2;
  s.position.set(x, 0.015, z - 0.05);
  v.group.add(s);
  return v;
};
// Jobs in a room of their own: walk out of the door and you are on the concourse.
const JOB_DOOR = { concessions: 3, store: -3, cfo: 4.4, operations: 2.6, parking: 0, security: 2.6 };
export const exitOf = s => {
  if (!s.v || !s.o?.box || s instanceof World || JOB_DOOR[s.role] == null) return;
  s.o.exit = JOB_DOOR[s.role];
  mat(s.v, s.o.exit, s.o.box[3]);
};
export class World extends Floor {
  // p: { lv, x, z }. The actor may already be standing there.
  out(actor, p, yaw) {
    this.p = grade({ row: null, ...p });
    Walk.prototype.roam.call(this, actor, { x: p.x, z: p.z, y: this.p.y, yaw, speed: 5.2, box: [-60, -60, 60, 60] });
    this.thru = 1;
    this.rc = {};
    this.hh = this.lh = 0;
    this.face0 = this.kind;
    this.walkers = [];
    this.onT = 0;
    this.doors();
  }
  get kind() {
    return this.v ? 'room' : this.p.lv === 'bowl' && this.p.o < -0.4 ? 'floor' : 'ring';
  }
  hid(s) {
    return this.v ? s.rm !== this.room : !!s.rm || (s.lv || 'bowl') !== this.p.lv;
  }
  route(x, z, s) {
    if (this.v) return detour(this.o.blocks, this.x, this.z, x, z, this.o.box);
    if (!s) return [x, z];
    return guide(this.p, { lv: s.lv || 'bowl', x, z });
  }
  // A spot anywhere in the building, on ring coordinates or plain x and z.
  put(lv, o, i, d, s) {
    const p = place(lv, o, i, d);
    return this.spot({ lv, x: p.x, z: p.z, gy: p.y, ...s });
  }
  doors() {
    SHOPS.forEach((s, n) => {
      const kit = s.to === 'kitchen';
      this.put('hall', 14.9, FRONTS[n], kit || s.to === 'store' ? 2.55 : 0, {
        r: 1.5,
        y: 2.1,
        to: s.to,
        label: () => (this.busy ? null : this.mine?.(s.to) || `Enter ${ROOMS[s.to].name}`),
        tap: () => (this.mine?.(s.to) ? this.home() : this.enter(s.to, n)),
      });
      if (kit) this.put('hall', 14.9, FRONTS[n], -1.2, { r: 1.7, y: 1.7, label: () => (this.load ? null : 'Buy a snack'), tap: () => this.buy() });
    });
    // The two dark tunnels at floor level: the locker room and the media room.
    [-1, 1].forEach((k, i) =>
      this.put('bowl', -1, 12 + k * 0.145 * SECTIONS, 0, {
        r: 1.6,
        y: 2.2,
        to: i ? 'press' : 'locker',
        label: () => (this.busy ? null : `Enter ${ROOMS[i ? 'press' : 'locker'].name}`),
        tap: () => this.enter(i ? 'press' : 'locker', 8 + i),
      }),
    );
    for (const k in ROOMS) {
      const R = ROOMS[k];
      this.spot({
        rm: k,
        x: R.exit[0],
        z: R.exit[1],
        r: 1.3,
        y: 1.7,
        first: -0.2,
        label: () => (this.busy ? null : 'Leave the room'),
        tap: () => this.leave(),
      });
      for (const a of R.acts)
        this.spot({
          rm: k,
          x: a.x,
          z: a.z,
          r: a.r,
          y: 1.6,
          label: () => (a.done > this.t ? null : a.label),
          tap: () => {
            a.done = this.t + 3;
            this.act('serve', 0.6);
            a.do(this);
            if (a.bad && !this.staffOf(k)) this.mark1('staff', a.bad);
          },
        });
      for (const a of R.acts) a.done = 0;
    }
  }
  // ---- rooms
  staffOf(k) {
    const R = ROOMS[k];
    return (
      R.job === this.role || !!R.staff?.includes(this.role) || ['security', 'maintenance', 'intern', 'operations', 'marketing'].includes(this.role)
    );
  }
  regroup() {
    const g = this.v ? this.v.group : this.m.group;
    g.add(this.me.root, this.arrow, this.disc, this.comp);
    if (this.load) g.add(this.load);
    this.goal2 = null;
    this.at = null;
  }
  async enter(k, n) {
    if (this.busy) return;
    this.busy = 1;
    this.frozen = 1;
    this.au.click();
    await this.app.cut(() => {
      if (!this.gone) this.goRoom(k, n);
    });
  }
  // Rooms stay built once you have been in, so going back is instant.
  goRoom(k, n) {
    const R = ROOMS[k],
      v = (this.rc[k] ??= mat(R.make(this.app, this.m.arena.color), R.exit[0], R.box[3]));
    this.app.swapVenue(v, 1);
    this.v = v;
    this.room = k;
    this.from = n;
    this.away1 = 0;
    Object.assign(this.o, { box: R.box, blocks: R.blocks || [], cam: R.cam, y: 0 });
    this.cs = null;
    this.x = R.start[0];
    this.z = R.start[1];
    // Keep your stride through the doorway.
    this.vz = -Math.min(5, Math.hypot(this.vx, this.vz));
    this.vx = 0;
    this.thru = 1;
    this.me.at(this.x, this.z, R.start[2]);
    this.regroup();
    this.entered?.(k);
    this.frozen = 0;
    this.busy = 0;
  }
  // Doors work by walking at them. `thru` stops you bouncing straight back out.
  doorway() {
    const I = this.app.input.move,
      push = Math.hypot(I.x, I.y) > 0.35 || this.goal2;
    if (!push) this.thru = 0;
    if (this.busy || this.frozen || this.caught) return;
    if (this.v) {
      const R = ROOMS[this.room],
        dx = Math.abs(this.x - R.exit[0]),
        dz = R.box[3] - this.z;
      if (dx > 1.8 || dz > 1.8 || I.y < -0.3) this.thru = 0;
      if (!this.thru && push && this.vz > 1 && dz < 0.08 && dx < 1.15) this.leave();
      return;
    }
    const p = this.p,
      c = ringOf(p.x, p.z),
      [ax, az] = ringAt(c.o + 0.1, c.u),
      out = ((ax - p.x) * this.vx + (az - p.z) * this.vz) * 10;
    this.door1 = -1;
    if (p.lv === 'hall') {
      const n = FRONTS.reduce((m, f, i) => (Math.abs(off(c.o, c.u, f)) < Math.abs(off(c.o, c.u, FRONTS[m])) ? i : m), 0),
        to = SHOPS[n].to,
        d = Math.abs(off(c.o, c.u, FRONTS[n]) - (to === 'kitchen' || to === 'store' ? 2.55 : 0));
      if (c.o < 17.4 && d < 2) this.door1 = n;
      if (c.o > 16.4 || d > 2) this.thru = 0;
      if (!this.thru && push && c.o < 14.72 && d < 0.95 && out < -1) {
        this.thru = 1;
        this.mine?.(to) ? this.home(to) : this.enter(to, n);
      }
    } else if (p.lv === 'bowl' && c.o < -0.3) {
      if (c.o < -1.8) this.thru = 0;
      if (c.o < -0.75 || out < 1 || !push || this.thru) return;
      const i = [-1, 1].findIndex(k => Math.abs(off(c.o, c.u, 12 + k * 0.145 * SECTIONS)) < 1.3);
      if (i >= 0) {
        this.thru = 1;
        this.enter(i ? 'press' : 'locker', 8 + i);
      }
    }
  }
  async leave(note) {
    if (this.busy) return;
    this.busy = 1;
    const sp = Math.min(5, Math.hypot(this.vx, this.vz));
    await this.app.cut(() => {
      if (this.gone) return;
      this.step0(
        this.from > 7
          ? place('bowl', -1.2, 12 + (this.from === 8 ? -1 : 1) * 0.145 * SECTIONS)
          : place('hall', 14.9, FRONTS[this.from], ['kitchen', 'store'].includes(this.room) ? 2.55 : 0),
      );
      // Out the door at the same pace, heading away from it.
      const [ax, az] = ringAt(ringOf(this.x, this.z).o + (this.from > 7 ? -1 : 1), ringOf(this.x, this.z).u),
        L = Math.hypot(ax - this.x, az - this.z) || 1;
      this.vx = ((ax - this.x) / L) * sp;
      this.vz = ((az - this.z) / L) * sp;
      this.me.yaw = this.me.root.rotation.y = Math.atan2(ax - this.x, az - this.z);
      this.thru = 1;
      if (note) this.ui.toast(note, 'bad');
      this.busy = 0;
    });
  }
  // Put yourself somewhere in the building, out of any room.
  step0(p, yaw) {
    if (this.v) {
      this.v = null;
      this.regroup();
      this.app.swapVenue(null, 1);
    }
    this.room = null;
    this.p = grade({ row: null, ...p });
    Object.assign(this.o, { box: [-60, -60, 60, 60], blocks: [], cam: null, y: this.p.y });
    this.x = p.x;
    this.z = p.z;
    this.vx = this.vz = 0;
    this.me.at(p.x, p.z, yaw ?? this.me.yaw, this.p.y);
    this.regroup();
    this.hh = this.lh = this.head();
    this.m.cutTo = 1;
    this.frozen = 0;
  }
  // ---- things to do on the way
  happy(t) {
    this.ui.toast(t, 'good');
    this.act('clap', 0.8);
    this.fun = (this.fun || 0) + 1;
  }
  eat(k) {
    this.carry(snack(k), 0.02);
    this.after(7, () => {
      if (this.load) this.carry(null);
      this.pep = 25;
      this.ui.toast('That hit the spot: a spring in your step', 'good');
    });
    this.fun = (this.fun || 0) + 1;
  }
  buy() {
    if (this.load) return;
    if (this.app.credits() < 10) return this.ui.toast('A snack costs 10 credits');
    this.app.setCredits(this.app.credits() - 10);
    this.au.cash();
    this.eat(['hotdog', 'popcorn', 'pretzel', 'soda'][Math.floor(Math.random() * 4)]);
  }
  lights() {
    this.au.boom();
    this.m.arena.led('LIGHTS OUT', 0x222222);
    if (this.live) this.sim.interrupt(3);
    this.fun = (this.fun || 0) + 1;
  }
  // Which way is the camera, seen from you: 0 looks across from the near side.
  head() {
    if (this.kind !== 'ring') return 0;
    const c = ringOf(this.p.x, this.p.z);
    return ringAt(c.o, c.u)[2] + Math.PI;
  }
  stick(I) {
    if (this.v) return [I.move.x, I.move.y];
    // Moving from the floor to the stands turns the camera; hold your line until you let go.
    if (Math.hypot(I.move.x, I.move.y) < 0.15) {
      this.held = null;
      this.lh = this.hh;
    } else {
      this.held ??= this.kind;
      if (this.held === this.kind) this.lh = this.hh;
    }
    const c = Math.cos(this.lh),
      s = Math.sin(this.lh);
    return [I.move.x * c + I.move.y * s, -I.move.x * s + I.move.y * c];
  }
  place(dt, ox, oz) {
    this.ride = null;
    if (this.v) return Walk.prototype.place.call(this, dt, ox, oz);
    const p = this.p,
      was = p.lv;
    step(p, this.x + this.vx * dt, this.z + this.vz * dt);
    if (p.lv === 'ramp') {
      // Outer lanes move: up on one side, down on the other, with stairs between.
      const e = off(ringOf(p.x, p.z).o, ringOf(p.x, p.z).u, p.bank),
        k = this.m.arena.esc.find(q => q.i === p.bank),
        d = !k.on || Math.abs(e) < 0.6 ? 0 : e < 0 ? -1 : 1;
      if (d) {
        const c = ringOf(p.x, p.z),
          [x, z] = ringAt(c.o + d * dt * 1.5, c.u),
          bx = p.x,
          bz = p.z;
        step(p, x, z);
        this.ride = [p.x - bx, p.z - bz];
      }
    }
    if (p.lv !== was && [p.lv, was].includes('up')) this.m.cutTo = 1;
    this.x = p.x;
    this.z = p.z;
    this.slow = (p.slow || 1) * (this.pep > 0 ? 1.18 : 1);
    this.o.y = lerp(this.o.y, p.y, Math.min(1, dt * 14));
  }
  camera(dt) {
    if (this.v) return Walk.prototype.camera.call(this, dt);
    const p = this.p,
      z = this.app.zoom,
      k = this.kind;
    this.hh += wrap(this.head() - this.hh) * (1 - Math.exp(-dt * 3.2));
    let h = 5.6,
      d = 7.4,
      a = 1.4;
    if (k === 'ring') {
      a = 1.6;
      if (p.lv === 'bowl') [h, d] = [4.9, 5.4];
      else if (p.lv === 'up') [h, d] = [6, 4.8];
      else if (p.lv === 'ramp') [h, d] = [3.1, 5];
      else [h, d] = [3, 6];
    }
    if (this.sat) [h, d, a] = [2.5, 2.3, 5];
    const c = this.app.orbit,
      s = Math.sin(this.hh + c.x),
      q = Math.cos(this.hh + c.x);
    let cx = this.x + s * d * z,
      cz = this.z + q * d * z,
      cy = this.o.y + (h + clamp(c.y, -0.4, 0.9) * 3) * z;
    const o = ringOf(cx, cz).o;
    // Under the upper deck, and inside the glass.
    if (p.lv === 'bowl' && o > 11.5) cy = Math.min(cy, 8.2 + Math.max(0, o - 13.4) * 0.6);
    if (p.lv === 'up' && o > 24.1) {
      const w = ringAt(24.1, ringOf(cx, cz).u);
      cx = w[0];
      cz = w[1];
    }
    this.m.arena.inner.visible = !(p.lv === 'bowl' && p.o > 2);
    const b = this.sat ? this.m.ball.position : null;
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      pose: [
        [cx, cy, cz],
        b ? [b.x * 0.8, 1.2, b.z * 0.8] : [this.x - s * a, this.o.y + (k === 'ring' ? 1.1 : 0.9), this.z - q * a],
        k === 'ring' ? 52 : 46,
        6,
      ],
    });
  }
  // ---- seats
  seat() {
    if (this.v || this.p.row == null || this.sat) return null;
    const A = this.m.arena,
      ti = this.p.lv === 'up' ? 1 : 0,
      n = A.crowds[ti];
    let best = null,
      m = 1.2;
    for (const s of A.seats) {
      if (s.tier !== ti || s.row !== this.p.row) continue;
      const d = Math.hypot(s.x - this.x, s.z - this.z);
      if (d < m && !(s.occupied * n.userData.max < n.count)) {
        m = d;
        best = s;
      }
    }
    return best;
  }
  idleAct() {
    if (this.sat) return 'Stand up';
    if (this.ballIn) return 'Hold to shoot';
    if (this.nearBall()) return 'Grab the ball';
    return this.seat() ? 'Sit down' : 'Wave';
  }
  idleUse() {
    if (this.sat) return this.stand();
    if (this.ballIn) return this.windUp();
    if (this.nearBall()) return this.snatch();
    const s = this.seat();
    if (!s) return this.wave();
    this.sat = s;
    this.frozen = 1;
    this.vx = this.vz = 0;
    this.x = s.x;
    this.z = s.z;
    this.me.a.seated = true;
    this.me.a.seat = 0.5;
    this.me.yaw = s.ry;
    this.ui.toast('Best seat in the house');
  }
  stand() {
    const s = this.sat;
    this.sat = null;
    this.frozen = 0;
    this.me.a.seated = false;
    const [x, z] = ringAt(TIERS[s.tier].o + s.row * TIERS[s.tier].d + 0.14, s.u);
    this.x = this.p.x = x;
    this.z = this.p.z = z;
    this.p.row = s.row;
  }
  wave() {
    this.act(['wave', 'handsup', 'dance1'][(this.wv = (this.wv ?? -1) + 1) % 3], 1);
    this.m.arena.exT = Math.min(1, this.m.arena.exT + 0.12);
    this.m.arena.hold = 1;
  }
  second() {
    return this.sat ? 'Cheer' : null;
  }
  second2() {
    if (this.sat) this.wave();
  }
  up(s) {
    if (s === 'shoot' && this.shotP != null) return this.letFly();
    super.up(s);
  }
  // ---- the ball: you can, but you really should not
  nearBall() {
    if (this.v || !this.live || this.ballIn || this.p.lv !== 'bowl' || this.p.o > -0.5) return false;
    const b = this.m.ball.position;
    return this.S.phase === 'live' && b.y < 2 && Math.hypot(b.x - this.x, b.z - this.z) < 1.25;
  }
  snatch() {
    if (!this.sim.interrupt(99)) return;
    this.ballIn = 1;
    this.m.ballLock = 1;
    this.act('serve', 0.3);
    this.au.boom();
    this.m.arena.exT = 1;
    this.m.arena.hold = 4;
    this.ui.big('They’ve got the ball!', 'Security is on the way', 1700);
    this.chase();
  }
  windUp() {
    this.shotP = 0;
    this.me.play('shoot');
  }
  letFly() {
    const p = this.shotP,
      s = Math.sign(this.x || 1),
      d = Math.hypot(s * 12.73 - this.x, this.z),
      ok = Math.abs(p - 0.78) < 0.09 && d < 13;
    this.shotP = null;
    this.app.meter(null);
    this.ballIn = 0;
    const b = this.m.ball.position.clone();
    this.fly = { b, t: 0, T: 0.55 + d * 0.06, ok, x: s * 12.73 + (ok ? 0 : 0.3), z: ok ? 0 : 0.3 };
  }
  dropBall() {
    this.ballIn = this.fly = null;
    this.shotP = null;
    this.app.meter(null);
    this.m.ballLock = 0;
    if (this.S.phase === 'dead' && this.S.delay > 50) this.S.delay = this.S.ph + 1.4;
  }
  ballTick(dt) {
    const b = this.m.ball.position;
    if (this.shotP != null) {
      this.shotP += dt / 0.95;
      this.app.meter(V.set(this.x, 1.5, this.z), this.shotP, 0.78, 0.09);
      if (this.shotP > 1.1) this.letFly();
    }
    if (this.ballIn) {
      const h = this.me.h.b,
        a = h.handL.getWorldPosition(new T.Vector3()).add(h.handR.getWorldPosition(V)).multiplyScalar(0.5),
        y = this.me.root.rotation.y;
      b.set(a.x + Math.sin(y) * 0.12, a.y + 0.06, a.z + Math.cos(y) * 0.12);
      if (this.shotP == null && this.actT <= 0) this.me.play('carry', {}, true);
    }
    const f = this.fly;
    if (f) {
      f.t += dt / f.T;
      const u = Math.min(1, f.t);
      b.set(lerp(f.b.x, f.x, u), lerp(f.b.y, 3.05, u) + Math.sin(u * Math.PI) * 2, lerp(f.b.z, f.z, u));
      if (f.t >= 1) {
        f.ok ? this.au.swish() : this.au.rim();
        if (f.ok) {
          this.ui.big('It counts for nothing', 'But the crowd loved it', 1600);
          this.au.roar(1);
          this.m.arena.exT = 1;
          this.m.arena.hold = 3;
          this.trouble.shot = 1;
        } else this.au.aww();
        this.dropBall();
      }
    }
  }
  // ---- the rules of the building
  mark1(k, why) {
    const n = ++this.trouble[k];
    this.miss1(why);
    if (k === 'view' && n % 4 === 0) this.strike('The usher has had enough');
    if (k === 'staff' && this.v) {
      if (n >= 3) return this.chase();
      this.leave(`Staff show you out of ${ROOMS[this.room].name}`);
    }
  }
  miss1(t) {
    this.ui.toast(t, 'bad');
    this.au.bad();
    this.app.input.rumble(0.6, 140);
  }
  strike(why) {
    const T1 = this.trouble;
    T1.n = (T1.n || 0) + 1;
    this.au.whistle();
    if (T1.n === 1) {
      T1.warn++;
      return this.ui.big('Warning', why, 1700);
    }
    this.tech(why);
    if (T1.n > 2) this.chase();
  }
  tech(why) {
    this.owed = why;
  }
  get allowed() {
    return this.role === 'referee' || (this.role === 'player' && this.playing);
  }
  law(dt) {
    const S = this.S,
      p = this.p,
      T1 = this.trouble,
      open = !this.live || ['timeout', 'break', 'final', 'idle'].includes(S.phase);
    this.bumpT = (this.bumpT || 0) - dt;
    if (this.owed && this.sim.technical(0)) {
      T1.tech++;
      this.au.whistle(2);
      this.ui.big('Technical foul', `${nick(this.app.sel.mine)}: ${this.owed}`, 2000);
      this.owed = null;
    }
    const on = !this.v && p.lv === 'bowl' && Math.abs(this.x) < 14.6 && Math.abs(this.z) < 7.9;
    if (!on || open || this.allowed || this.caught) {
      this.onT = 0;
      this.called = 0;
    } else {
      this.onT += dt * (this.called ? this.rush : 1);
      if (!this.called && this.onT > 0.6 && ['live', 'inbound', 'dead'].includes(S.phase)) {
        this.sim.interrupt(2.6);
        this.called = 1;
        this.onT = 0;
        this.strike('Somebody is on the court');
      } else if (this.called && this.onT > 5) {
        this.onT = 0;
        this.strike('Still on the court');
      }
      if (S.phase === 'live' && this.bumpT < 0 && !this.ballIn)
        for (const q of S.pl) {
          const d = Math.hypot(q.x - this.x, q.z - this.z);
          if (d > 0.62) continue;
          this.bumpT = 3;
          this.sim.act(q, 'stumble');
          this.act('stumble', 0.7);
          this.au.boom();
          this.called = 1;
          T1.n = Math.max(1, T1.n || 0);
          this.strike(`Ran into #${this.sim.info(q).number}`);
          break;
        }
    }
    // Standing in front of people while the ball is live.
    const block = this.live && !this.v && !this.sat && p.lv !== 'hall' && p.lv !== 'ramp' && p.o > 0 && p.o < 23 && !(p.lv === 'bowl' && p.o > 11.2);
    if (
      block &&
      S.phase === 'live' &&
      !['usher', 'security', 'hype', 'mascot', 'concessions', 'maintenance', 'marketing', 'photographer'].includes(this.role)
    ) {
      this.viewT = (this.viewT || 0) + dt;
      if (this.viewT > 9) {
        this.viewT = 2;
        this.mark1('view', ['Down in front!', 'We can’t see!', 'Sit down, please!'][T1.view % 3]);
      }
    } else this.viewT = Math.max(0, (this.viewT || 0) - dt);
    // Rooms that are not for you.
    if (this.v && ROOMS[this.room].staff && !this.staffOf(this.room) && !this.busy) {
      const was = this.away1;
      this.away1 += dt;
      if (was < 5 && this.away1 >= 5) this.ui.toast('“You can’t be in here”', 'bad');
      if (this.away1 > 14) {
        this.away1 = 0;
        this.mark1('staff', 'This room is for staff');
      }
    }
  }
  // Two guards come for you. You can run for a while.
  chase() {
    if (this.guards || this.caught) return;
    if (this.v) return this.leave().then(() => this.chase());
    const p = this.p,
      c = ringOf(p.x, p.z),
      L = [-1, 1].map(k =>
        p.lv === 'hall' || p.lv === 'ramp'
          ? place('hall', 16, (c.u + (k * 12) / ringLen(16)) * SECTIONS)
          : p.lv === 'up'
            ? place('hall', 23.5, near(c.u, BANKS), k)
            : place('bowl', -1.2, 12 + k * 0.145 * SECTIONS),
      );
    this.guards = L.map((q, i) => new Body(this, guard(1 + i * 8), q));
    this.gT = 0;
    this.ui.toast('Security is coming for you', 'bad');
  }
  guardTick(dt) {
    if (!this.guards) return;
    this.gT += dt;
    if (this.caught) {
      this.guards.forEach((g, i) => {
        const y = this.me.root.rotation.y + (i ? 1.57 : -1.57);
        if (g.go({ lv: this.p.lv, x: this.x + Math.sin(y) * 0.7, z: this.z + Math.cos(y) * 0.7 }, 3, dt, 0.25)) g.a.yaw = this.me.root.rotation.y;
      });
      return;
    }
    if (this.v || this.busy) return;
    for (const g of this.guards) {
      g.go(this.p, Math.min(9, 5.4 + this.gT * 0.09), dt, 0.7);
      if (g.p.lv === this.p.lv && Math.hypot(g.p.x - this.x, g.p.z - this.z) < 0.95) return this.nab();
    }
  }
  nab() {
    this.caught = 1;
    this.frozen = 1;
    if (this.sat) this.stand();
    this.frozen = 1;
    if (this.ballIn || this.fly) this.dropBall();
    this.vx = this.vz = 0;
    this.me.play('dejected');
    this.actT = 9;
    this.trouble.out = 1;
    this.au.whistle(2);
    this.ui.big('Ejected', this.gT > 20 ? `Security needed ${Math.round(this.gT)} seconds to catch you` : 'Security walks you out', 2400);
    this.after(2.6, () => {
      this.app.day.banned = this.key;
      (this.base || this).fin = true;
    });
  }
  // ---- other people on the concourse
  walkTick(dt) {
    const want = !this.v && ['hall', 'ramp'].includes(this.p.lv);
    if (want && !this.walkers.length) {
      const n = { high: 9, med: 6, low: 3 }[this.app.q] || 6,
        c = ringOf(this.p.x, this.p.z);
      for (let i = 0; i < n; i++) {
        const d = (i % 2 ? 1 : -1) * (4 + i * 3.2),
          b = new Body(
            this,
            npc(120 + i * 3, i % 3 ? {} : { top: this.m.arena.color }),
            place('hall', 15.4 + ((i * 7) % 5) * 1.1, c.u * SECTIONS, d),
          );
        b.v = 1.2 + (i % 4) * 0.2;
        b.dir = i % 2 ? -1 : 1;
        b.o = 15.6 + ((i * 7) % 5) * 1.05;
        this.walkers.push(b);
      }
    } else if (!want && this.walkers.length) {
      this.walkers.forEach(b => b.end());
      this.walkers = [];
    }
    const L = ringLen(16);
    for (const b of this.walkers) {
      const c = ringOf(b.p.x, b.p.z),
        me = Math.hypot(b.p.x - this.x, b.p.z - this.z);
      if (b.wait > 0) {
        b.wait -= dt;
        b.go(b.p, 1, dt);
        continue;
      }
      const [x, z] = ringAt(b.o, c.u + (b.dir * 2.5) / L);
      if (Math.abs(b.p.x - x) + Math.abs(b.p.z - z) > 0.1) b.go({ lv: 'hall', x, z }, b.v, dt);
      // Drift far behind and they come back round from the other side.
      if (me > 34) b.dir *= -1;
      if (me < 0.6 && !(b.wait > 0)) {
        b.wait = 1.5;
        b.a.face(this.x, this.z);
        b.a.play('wave');
      }
    }
  }
  run(dt) {
    this.doorway();
    this.m.arena.doorTick(this.v ? -1 : this.door1, dt);
    this.pep = (this.pep || 0) - dt;
    this.crowd?.forEach(a => a.update(dt));
    if (this.sat) {
      const s = this.sat;
      this.o.y = s.y - 0.02;
      this.me.root.position.set(s.x, s.y - 0.02, s.z);
    }
    this.ballTick(dt);
    this.law(dt);
    this.guardTick(dt);
    this.walkTick(dt);
    this.tick(dt);
  }
  tick() {}
  end() {
    this.dropBall?.();
    this.guards?.forEach(g => g.end());
    this.walkers?.forEach(g => g.end());
    this.guards = null;
    this.walkers = [];
    this.m.arena.inner.visible = true;
    super.end();
    for (const k in this.rc) {
      if (this.app.venue === this.rc[k]) this.app.swapVenue(null, 1);
      this.rc[k].dispose();
    }
    this.rc = {};
  }
}

// ================= AWAY FROM YOUR POST ==============================================
// Stands in for a job while its owner is wandering. The job waits; coworkers carry on.
const START = {
  concessions: 0,
  store: 1,
  tickets: 2,
  security: 2,
  operations: 3,
  broadcaster: 6,
  gm: 5,
  cfo: 5,
  parking: 7,
};
export class Rove extends World {
  constructor(app, base) {
    super(app, base.key);
    this.base = base;
    this.role = base.role;
    this.trouble = base.trouble;
    this.title = 'Off your post';
  }
  setup() {
    const b = this.base,
      app = this.app,
      M = this.m;
    this.hide = [];
    let p, a, yaw;
    this.venue0 = b.v || null;
    if (b instanceof Floor && !b.v) {
      a = b.me;
      this.lent = 1;
      p = { lv: 'bowl', x: b.x, z: b.z };
      yaw = a.root.rotation.y;
      this.load = b.load;
      this.ldy = b.ldy;
      this.hide.push(b.arrow, b.disc, b.comp);
    } else {
      a = castOf(app, b.role).a;
      const at = q => ({ lv: 'bowl', x: clamp(q.x, -13, 13), z: q.z });
      if (b.v) p = place('hall', 15.4, FRONTS[START[b.role] ?? 6], 2.55);
      else if (b.role === 'fan') {
        const s = b.seatPick;
        p = s === 'court' ? { lv: 'bowl', x: 2, z: 9.6 } : s === 'upper' ? place('up', 15.2, 1) : place('bowl', 4.5, 0);
      } else if (b.role === 'coach') {
        this.hide.push(M.staff[0].root);
        p = { lv: 'bowl', x: M.staff[0].root.position.x, z: -8.25 };
      } else if (b.role === 'referee') {
        this.hide.push(M.refs[0].root);
        this.sim.ref = false;
        p = at(M.refs[0].root.position);
      } else if (b.role === 'player') {
        const s = this.S.active,
          q = this.S.pl[s],
          B = this.sim.bench[0];
        this.slot = s;
        this.r = q.r;
        const n = B.filter(x => !x.out && !this.S.lineup[0].includes(x.i)).sort((x, y) => y.energy - x.energy)[0];
        this.sim.user.on = false;
        if (n && !B[this.r].out) {
          this.subbed = n.i;
          q.r = n.i;
          this.S.lineup[0][s] = n.i;
          B[this.r].out = this.sat1 = true;
          M.gone = this.r;
        }
        p = { lv: 'bowl', x: -11.2, z: -8.7 };
      } else if (b.me) {
        this.hide.push(b.me.root);
        p = { lv: 'bowl', x: b.x, z: 8.9 };
      } else p = place('hall', 15.4, FRONTS[6]);
    }
    if (this.venue0) app.swapVenue(null, 1);
    for (const k of ['arrow', 'disc', 'comp']) if (b[k] && !this.lent) this.hide.push(b[k]);
    this.hide.forEach(o => o && (o.visible = false));
    if (b.note) b.note.style.display = 'none';
    this.pins0 = this.ui.pinL;
    this.ui.pinSet([]);
    app.meter(null);
    this.sim.held = false;
    this.shot0 = this.m.shotOver;
    this.m.shotOver = null;
    const lx = [b.vx, b.vz];
    this.out(a, p, yaw);
    if (this.lent) [this.vx, this.vz] = lx;
    this.post = grade({ row: null, ...p });
    this.home1 = this.spot({
      lv: p.lv,
      x: p.x,
      z: p.z,
      gy: this.post.y,
      r: 1.3,
      y: 1.9,
      first: 0.1,
      label: () => (this.left && !this.lent ? 'Back to work' : null),
      tap: () => this.home(),
    });
    this.away = 0;
    this.ui.toast(app.opt.rove1 ? 'You left your post' : 'Go anywhere: court, seats, concourse, any door. Break the rules and it costs you.');
    if (!app.opt.rove1) app.set('rove1', true);
  }
  // Your own workplace is the way back in.
  mine(to) {
    return (this.venue0 && ROOMS[to].job === { security: 'tickets', gm: 'cfo' }[this.role]) || (ROOMS[to].job === this.role && this.venue0)
      ? 'Back to work'
      : null;
  }
  home() {
    this.app.roveHome();
  }
  want() {
    return this.v ? null : this.home1;
  }
  get cares() {
    return this.role !== 'fan';
  }
  tick(dt) {
    const b = this.base;
    b.crowd?.forEach(a => a.update(dt));
    b.mates?.forEach(m => m.update(dt));
    if (this.role === 'coach') this.m.staff[0].root.visible = false;
    if (this.role === 'referee') this.m.refs[0].root.visible = false;
    if (this.cares && !this.caught) {
      const was = this.away;
      this.away += dt;
      this.trouble.away += dt;
      if (was < 14 && this.away >= 14) this.ui.toast('Your post is empty: this counts against you', 'bad');
    }
    const n = this.trouble;
    this.task(
      this.caught
        ? 'Security has you'
        : this.guards
          ? 'Run! Security is after you'
          : this.called
            ? 'Get off the court'
            : this.v
              ? `You are in ${ROOMS[this.room].name}`
              : { bowl: this.p.o < -0.4 ? 'Courtside' : 'In the stands', hall: 'On the concourse', ramp: 'Escalator', up: 'Upper deck' }[this.p.lv],
      this.caught
        ? ''
        : [
            this.cares ? `Off post ${Math.floor(n.away)}s` : 'Look around',
            n.warn && 'warned',
            n.tech && `${n.tech} technical${n.tech > 1 ? 's' : ''}`,
          ]
            .filter(Boolean)
            .join('  ·  '),
    );
    // Walk back into the area where the job is done and you are simply back at work.
    if (this.lent && !this.v && !this.guards) {
      const z = this.p.lv === 'bowl' && this.p.o < -0.4 && b.zone(this.x, this.z);
      if (!z) this.left = 1;
      this.inT = z && !this.called ? (this.inT || 0) + dt : 0;
      if (this.inT > (this.left ? 0.12 : 3.5)) this.app.roveEnd(true);
    } else if (Math.hypot(this.x - this.post.x, this.z - this.post.z) > 2.5 || this.v) this.left = 1;
  }
  close() {}
  end() {
    const b = this.base;
    if (this.v) this.step0(this.post);
    if (this.sat) this.stand();
    if (this.lent) {
      // Hand the body back where it stands.
      if (b.zone(this.x, this.z) && this.p.lv === 'bowl') [b.x, b.z] = [this.x, this.z];
      b.vx = this.vx;
      b.vz = this.vz;
      b.goal2 = null;
      this.load !== b.load && this.load?.removeFromParent();
      if (b.load) this.m.group.add(b.load);
      this.load = null;
      this.me.root.position.set(b.x, b.o.y || 0, b.z);
      this.me = null;
    }
    if (this.subbed != null) {
      const q = this.S.pl[this.slot],
        s = this.S.lineup[0].includes(this.subbed) ? this.S.lineup[0].indexOf(this.subbed) : this.slot;
      this.sim.bench[0][this.r].out = false;
      this.S.pl[s].r = this.r;
      this.S.lineup[0][s] = this.r;
      if (q) this.m.gone = null;
    }
    if (this.role === 'player') this.sim.user.on = true;
    if (this.role === 'referee') this.sim.ref = true;
    super.end();
    this.m.gone = null;
    this.hide.forEach(o => o && (o.visible = true));
    this.m.shotOver = this.shot0;
    if (this.venue0) this.app.swapVenue(this.venue0);
    this.note?.remove();
    if (b.note) b.note.style.display = '';
    this.ui.pinL = this.pins0 || [];
    this.ui.pins.replaceChildren(...this.ui.pinL.map(p => p.e));
    this.m.cutTo = 1;
  }
  status() {
    return this.cares ? 'Off post' : 'Exploring';
  }
}

// What wandering and trouble cost, taken off the grade of any shift.
export function conduct(r, t) {
  const cost = t.warn * 5 + t.tech * 14 + t.view * 2 + t.staff * 5 + Math.min(25, Math.max(0, t.away - 14) * 0.35);
  if (!cost && !t.out) return;
  r.grade = clamp(r.grade - cost, 0, 100);
  if (t.out) r.grade = Math.min(r.grade * 0.4, 30);
  const L = [
    t.warn && `${t.warn} warning${t.warn > 1 ? 's' : ''}`,
    t.tech && `${t.tech} technical${t.tech > 1 ? 's' : ''}`,
    t.view && `${t.view} blocked view${t.view > 1 ? 's' : ''}`,
    t.staff && 'staff areas',
    t.out && 'ejected',
  ].filter(Boolean);
  if (L.length) (r.lines ??= []).push(['Conduct', L.join(', ')]);
  if (t.away > 14) (r.lines ??= []).push(['Time off post', Math.round(t.away) + 's']);
}

export const roveMixin = {
  get act() {
    return this.roving || this.shift;
  },
  canRove() {
    const s = this.shift;
    return (
      this.mode === 'day' &&
      !!s &&
      !this.day.two &&
      !this.day.event &&
      !this.intro &&
      !this.match?.rep &&
      !(s instanceof World) &&
      !s.internOf &&
      !s.closing &&
      !['practice', 'press', 'watch', 'couch'].includes(s.role)
    );
  },
  // Off you go. Jobs on foot flow straight into it; seated and indoor ones fade.
  rove() {
    if (this.shift?.internOf) return this.finishShift();
    if (this.roving || !this.canRove() || this.moving) return;
    const s = this.shift,
      go = () => {
        this.moving = 0;
        if (this.shift !== s || s.closing) return;
        if (s.work) s.stopWork?.();
        this.roving = new Rove(this, s);
        this.roving.setup();
      };
    if (s instanceof Floor && !s.v) return go();
    this.moving = 1;
    this.cut(go);
  },
  roveEnd() {
    const r = this.roving;
    if (!r) return;
    this.roving = null;
    r.end();
  },
  roveHome() {
    if (this.moving || !this.roving || this.roving.busy || this.roving.guards) return;
    this.moving = 1;
    this.cut(() => {
      this.moving = 0;
      this.roveEnd();
    });
  },
  roveKey() {
    if (this.shift?.internOf) this.finishShift();
    else if (this.roving) this.roveHome();
    else if (this.canRove()) this.rove();
  },
  // Change the room on screen. keep: the old one is only hidden, for later.
  swapVenue(v, keep) {
    const o = this.venue;
    this.venue = v;
    if (o && o !== v) {
      if (keep) o.group.visible = false;
      else o.dispose();
    }
    if (v) {
      v.group.visible = true;
      if (!v.group.parent) {
        this.stage.scene.add(v.group);
        v.group.traverse(q => {
          if (q.isMesh) q.frustumCulled = !q.isSkinnedMesh;
        });
      }
    }
    this.match.group.visible = !v;
    this.stage.venue(!!v);
    this.tvOff();
    if (v) this.tvOn();
    this.orbit.x = this.orbit.y = 0;
    this.ui.root.classList.toggle('venue', !!v);
  },
};
