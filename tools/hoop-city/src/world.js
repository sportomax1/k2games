// Walking anywhere. Any job can leave its post and go onto the court, up into the
// seats, out to the concourse, up the escalators or through any door. The building
// reacts: whistles, technical fouls, annoyed fans, security, and a mark on your grade.
import { perfect } from './shots.js';
import { Phone } from './phone.js';
import * as T from 'three';
import { Actor, npc, npcSpec } from './people.js';
import { castOf } from './cast.js';
import { sign, M, add, glow } from './venues.js';
import { makeBall } from './arena.js';
import { V, wrap } from './shift.js';
import { clamp, lerp } from './anim.js';
import { Walk, Floor, detour } from './walk.js';
import {
  HALL,
  ringAt,
  ringOf,
  ringLen,
  step,
  grade,
  guide,
  off,
  near,
  TIERS,
  BANKS,
  SECTIONS,
  FRONTS,
  GATE,
  SKY,
  EATS,
  RAMP,
  eatsBy,
  escAt,
  escOf,
  overRamp,
  rampY,
  inner,
  outer,
} from './ring.js';
import { eats, around } from './eats.js';
import { SHOPS, STANDS, PLACES, RIDE, spotAt } from './concourse.js';
import { ROOMS, BOX, doorsOf, snack } from './rooms.js';
import { Doormen } from './doormen.js';
import { nick, hoops } from './data.js';
import { outside, isCounter, Ride } from './amenities.js';
import { Stalls, Moments } from './life.js';
import { Ask } from './fun.js';
import { FLOORS } from './places.js';

export const guard = seed => new Actor({ ...npcSpec(seed), cache: 'guard' + seed, top: 0x14181f, bottom: 0x14181f, cap: 0x14181f, outfit: 'casual' });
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
export const mat = (v, x, z, to = 'hall', s1 = 1, i = 0) => {
  const s = sign([ROOMS[to] && s1 < 0 && to !== 'lot' ? 'ENTER  ▲' : s1 > 0 ? 'EXIT  ▼' : 'EXIT  ▲'], 1.5, 0.42, '#0f3a26', '#c8ffe0');
  s.rotation.x = -Math.PI / 2;
  s.position.set(x, 0.015, z - 0.05 * s1);
  v.group.add(s);
  if (s1 < 0) return v;
  // The wall behind the camera, with the door in it. You only see it when you turn round.
  const wall = (w, h, m, px, y, q) => {
    const o = add(v.group, new T.PlaneGeometry(w, h), m, px, y, z + 0.75 - q, 0, Math.PI);
    o.castShadow = false;
  };
  if (!i) wall(26, 5, M(0x4a5462, 0.95), 0, 2.5, 0);
  wall(2.7, 2.8, M(0xc9ced6, 0.4, 0.6), x, 1.4, 0.02);
  wall(2.4, 2.6, glow(0xffe3ae, 1.1), x, 1.3, 0.04);
  const b = sign(
    [
      { court: 'TO THE COURT', car: 'ELEVATOR', lot: 'PARKING LOT', club: 'SUITE LEVEL', locker: 'LOCKER ROOM', meeting: 'MEETING ROOM' }[to] ||
        'CONCOURSE',
    ],
    2.4,
    0.42,
    '#1d7a45',
  );
  b.rotation.y = Math.PI;
  b.position.set(x, 3.1, z + 0.68);
  v.group.add(b);
  return v;
};
// Jobs in a room of their own: walk out of the door and you are on the concourse.
const JOB_DOOR = { concessions: 3, store: -3, cfo: 4.4, operations: 2.6, security: 2.6, bartender: 4 };
export const exitOf = s => {
  if (!s.v || !s.o?.box || s instanceof World) return;
  // An open stand: out through the gap beside the counter.
  if (s.v.site) return void Object.assign(s.o, { exitTop: 3.15, exitW: 0.6, exitT: 0.7 });
  if (s.role === 'parking') {
    // Marshals work outside: their way in is through security, like everybody else.
    s.o.exitTop = 0;
    s.o.wide = 1;
    return mat(s.v, 0, s.o.box[1], 'gate', -1);
  }
  if (JOB_DOOR[s.role] == null) return;
  s.o.exit = JOB_DOOR[s.role];
  mat(s.v, s.o.exit, s.o.box[3]);
};
// Rooms you can only reach through another one.
export const VIA = { lot: 'gate', suite: 'club', owner: 'club', pressbox: 'club', meeting: 'locker' };
// Everything with a door or a counter on the outer walls.
export const WAYS = [{ to: 'gate', lv: 'hall', i: GATE.i, n: 2 }, ...PLACES.map((p, n) => ({ ...p, n: 20 + n }))];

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
    this.men = new Doormen(this);
    this.stalls = new Stalls(this);
    this.sub = null;
    this.doors();
  }
  get kind() {
    return this.v ? 'room' : this.p.lv === 'bowl' && this.p.o < -0.4 ? 'floor' : 'ring';
  }
  hid(s) {
    if (this.sub) return true;
    return this.v ? s.rm !== this.room : !!s.rm || (s.lv || 'bowl') !== this.p.lv;
  }
  route(x, z, s) {
    if (this.v) return detour(this.o.blocks, this.x, this.z, x, z, this.o.box);
    if (!s) return [x, z];
    return guide(this.p, { lv: s.lv || 'bowl', x, z });
  }
  // ---- something that takes over the controls for a moment: a game, a question, a mirror.
  play1(s) {
    const o = this.sub;
    this.sub = null;
    o?.end?.();
    this.sub = s;
    this.cs = null;
    this.frozen = s ? 1 : 0;
    if (s) this.vx = this.vz = 0;
    this.goal2 = null;
  }
  ask(g, done) {
    this.play1(new Ask(this, g, done));
  }
  // Choices that come from where you are, not from your job: floors, games, crowd moments.
  menu() {
    if (this.ride1) return this.ride1.menu();
    if (this.pickGame) return this.pickGame;
    const m = this.fun1?.item;
    return m ? [{ ...m, go: () => this.fun1.join() }] : null;
  }
  controls() {
    if (this.sub) return this.sub.controls();
    const c = super.controls(),
      m = this.menu();
    if (m) c.choices = m;
    return c;
  }
  // Returns true when it was not meant for the job.
  choice(i) {
    if (this.sub) return (this.sub.choice?.(i), true);
    const m = this.menu();
    if (!m) return false;
    if (this.ride1) this.ride1.pick(i);
    else {
      this.pickGame = null;
      m[i]?.go();
    }
    return true;
  }
  down(s) {
    if (this.sub) return this.sub.down(s);
    super.down(s);
  }
  mark(dt) {
    super.mark(dt);
    if (this.sub) this.arrow.visible = this.comp.visible = this.disc.visible = false;
  }
  task(a, b) {
    if (!this.mute) super.task(a, b);
  }
  // A spot anywhere in the building, on ring coordinates or plain x and z.
  put(lv, o, i, d, s) {
    const p = place(lv, o, i, d);
    return this.spot({ lv, x: p.x, z: p.z, gy: p.y, ...s });
  }
  doors() {
    SHOPS.forEach((s, n) => {
      const kit = s.to === 'kitchen';
      this.put('hall', kit ? 17.2 : 14.9, FRONTS[n], kit ? EATS.door : s.to === 'store' ? 2.55 : 0, {
        r: kit ? 1.2 : 1.5,
        y: 2.1,
        to: s.to,
        ...this.men.door(s.to, n),
      });
      if (kit)
        this.put('hall', 17.3, FRONTS[n], EATS.line, { r: 1.7, y: 1.7, label: () => (this.load ? null : 'Buy a snack'), tap: () => this.buy() });
    });
    // The two dark tunnels at floor level: the locker room and the media room.
    [-1, 1].forEach((k, i) =>
      this.put('bowl', -1, 12 + k * 0.145 * SECTIONS, 0, {
        r: 1.6,
        y: 2.2,
        to: i ? 'press' : 'locker',
        ...this.men.door(i ? 'press' : 'locker', 8 + i),
      }),
    );
    // The main entrance, then everything along the outer walls.
    this.put('hall', 23.5, GATE.i, 0, { r: 1.7, y: 2.1, to: 'gate', ...this.men.door('gate', 2) });
    outside(this);
    for (const s of STANDS) {
      if (isCounter(s.k)) continue;
      if (s.k === 'hoops') {
        this.hoops('up', SKY.lim - 0.2, s.i);
        continue;
      }
      const at = { r: 1.7, y: 2 };
      if (s.k === 'wheel')
        this.put('up', SKY.lim - 0.2, s.i, 0, {
          ...at,
          label: () => (this.app.day.spun ? null : s.label),
          hold: () => ({ t: 1.2, green: 1, w: 0.12, pose: 'serve', done: (p, ok) => this.wheel(s, p, ok) }),
        });
      else
        this.put('up', SKY.lim - 0.2, s.i, 0, {
          ...at,
          label: () => s.label,
          tap: () => {
            if (s.k === 'photo')
              return (this.act('threes', 1.4), this.au.tone(1200, 0.05, { v: 0.2 }), this.happy('Great photo: sent to the big screen'));
            this.happy(
              ['Four banners and counting', 'The 1998 cup is a little dented', 'Room for one more'][(this.cups = ((this.cups ?? -1) + 1) % 3)],
            );
          },
        });
    }
    for (const k in ROOMS) {
      const R = ROOMS[k];
      for (const d of doorsOf(k))
        this.spot({
          rm: k,
          x: d.x,
          z: d.z,
          r: d.to === 'floor' ? 0.9 : 1.3,
          y: 1.7,
          first: -0.2,
          out: d.to,
          label: () =>
            this.busy || (d.to === 'floor' && !this.ride1?.open) ? null : (ROOMS[d.to] && this.mine?.(d.to)) || d.label || 'Leave the room',
          tap: () => this.through(d),
        });
      for (const a of R.acts)
        this.spot({
          rm: k,
          x: a.x,
          z: a.z,
          r: a.r,
          game: a.game,
          y: 1.6,
          label: () => (a.done > this.t ? null : typeof a.label === 'function' ? a.label(this) : a.label),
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
    return R.job === this.role || !!R.staff?.includes(this.role) || ['security', 'maintenance', 'intern', 'operations'].includes(this.role);
  }
  regroup() {
    const g = this.v ? this.v.group : this.m.group;
    g.add(this.me.root, this.arrow, this.disc, this.comp);
    if (this.load) g.add(this.load);
    this.goal2 = null;
    this.at = null;
  }
  // Which door to walk at to end up in room k, from wherever you are.
  toward(k) {
    if (this.v) {
      if (this.room === k) return null;
      const L = this.spots.filter(q => q.rm === this.room && q.out);
      return L.find(q => q.out === k) || L.find(q => q.out === (VIA[k] || (this.room === 'lot' ? 'gate' : 'hall'))) || L[0];
    }
    const to = VIA[k] || k,
      d = q => (q.lv === this.p.lv ? 0 : 20) + Math.hypot(q.x - this.x, q.z - this.z);
    return this.spots.filter(q => q.to === to).sort((a, b) => d(a) - d(b))[0];
  }
  // Through a door inside a room: out to the concourse, or straight on into the next room.
  through(d) {
    // The locker room and the media room open onto the concourse and onto the tunnel.
    const L = this.room === 'locker';
    if (d.to === 'court') this.from = L ? 8 : 9;
    else if (this.from > 7) this.from = L ? 2 : 6;
    if (d.to === 'floor') return this.ride1?.open ? this.alight() : undefined;
    if (d.to === 'car')
      return this.lift(
        null,
        FLOORS.findIndex(f => f[2] === this.room),
      );
    if (d.to === 'hall' || d.to === 'court') return this.leave();
    if (this.mine?.(d.to)) return this.home(d.to);
    this.enter(d.to, this.from, this.room);
  }
  // The floor button that gets you where you are going, if you are going somewhere.
  floor1() {
    return -1;
  }
  // Into an elevator car. The floor buttons are inside; the doors open when it gets there.
  async lift(i, at = this.p.lv === 'up' ? 1 : 0) {
    if (this.busy) return;
    this.busy = 1;
    this.frozen = 1;
    this.au.tone(880, 0.12, { v: 0.12 });
    if (i != null) this.liftI = i;
    await this.app.cut(() => {
      if (this.gone) return;
      this.goRoom('car', this.from ?? 0, 'none');
      this.x = 0;
      this.z = 0.5;
      this.vx = this.vz = 0;
      this.me.at(0, 0.5, Math.PI);
      this.app.orbit.x = 0;
      this.ride1 = new Ride(this, at);
    });
  }
  async alight() {
    if (this.busy) return;
    this.busy = 1;
    const [, name, to] = FLOORS[this.ride1.at];
    await this.app.cut(() => {
      if (this.gone) return;
      this.ride1 = null;
      if (ROOMS[to]) return this.goRoom(to, 20 + PLACES.findIndex(p => p.to === to), 'car');
      const i = this.liftI ?? 9.55;
      this.step0(to === 'up' ? place('up', SKY.lim - 0.6, i) : place('hall', 23.2, i));
      this.faceIn();
      this.busy = 0;
      this.ui.toast(name);
    });
  }
  // Out of a door in the outer wall: back to the wall, the building in front of you.
  faceIn() {
    const c = ringOf(this.p.x, this.p.z);
    this.me.yaw = this.me.root.rotation.y = ringAt(c.o, c.u)[2];
  }
  // Pop-a-shot: three balls, let go on the green.
  hoops(lv, o, i) {
    const g = { n: 0, ok: 0 };
    this.put(lv, o, i, 0, {
      r: 1.9,
      y: 2,
      label: () => (this.load || this.flyT ? null : g.n ? `Ball ${g.n + 1} of 3` : 'Hold to shoot some hoops'),
      hold: () => ({
        t: 1,
        green: 1,
        w: 0.09 - g.n * 0.012,
        pose: 'shoot',
        done: (p, ok) => {
          const b = makeBall(),
            y = this.o.y,
            q = place(lv, o + (lv === 'hall' ? -1.55 : 1.1), i, 1.5);
          b.scale.setScalar(0.75);
          this.m.group.add(b);
          this.flyT = { b, t: 0, a: [this.x, y + 1.9, this.z], c: [q.x + (ok ? 0 : 0.28), y + 1.95, q.z + (ok ? 0 : 0.28)], ok };
          g.n++;
          g.ok += ok ? 1 : 0;
          if (g.n < 3) return;
          this.after(0.9, () => this.happy(['Rusty', 'One for three', 'Two for three', 'Three for three!'][g.ok]));
          if (g.ok === 3) this.app.setCredits(this.app.credits() + 5);
          this.after(1, () => (g.n = g.ok = 0));
        },
      }),
    });
  }
  wheel(s, p, ok) {
    this.app.day.spun = 1;
    const w = this.m.arena.stands.find(q => q.i === s.i).g.wheel,
      n = ok ? 25 : 5 + Math.floor(Math.random() * 3) * 5;
    this.spinW = { w, t: 0, v: 9 + p * 6 };
    this.after(2.2, () => {
      this.app.setCredits(this.app.credits() + n);
      this.happy(`${n} credits`);
    });
  }
  playTick(dt) {
    const f = this.flyT;
    if (f) {
      f.t += dt / 0.75;
      const u = Math.min(1, f.t);
      f.b.position.set(lerp(f.a[0], f.c[0], u), lerp(f.a[1], f.c[1], u) + Math.sin(u * Math.PI) * 1.1, lerp(f.a[2], f.c[2], u));
      if (u >= 1) {
        f.ok ? this.au.swish() : this.au.rim();
        f.b.removeFromParent();
        this.flyT = null;
      }
    }
    const w = this.spinW;
    if (w) {
      w.t += dt;
      w.w.rotation.z += w.v * Math.max(0, 1 - w.t / 2.1) * dt;
      if (w.t > 2.2) this.spinW = null;
    }
  }
  async enter(k, n, src) {
    if (this.busy) return;
    if (this.men.stops(k)) return this.men.refuse(k);
    this.busy = 1;
    this.frozen = 1;
    this.au.click();
    await this.app.cut(() => {
      if (!this.gone) this.goRoom(k, n, src);
    });
  }
  // Rooms stay built once you have been in, so going back is instant.
  goRoom(k, n, src = n > 7 ? 'court' : 'hall') {
    const R = ROOMS[k],
      D = doorsOf(k),
      at = D.find(d => d.to === src) || D[0],
      // Two food stands, each in its own place; every other room there is one of.
      v = (this.rc[k === 'kitchen' ? k + n : k] ??= D.reduce(
        (q, d, i) => (q.at ? q : mat(q, d.x, d.z, d.to, d.s, i)),
        R.make(this.app, this.m.arena.color, n),
      ));
    if (this.sub) this.play1(null);
    this.pickGame = this.ride1 = null;
    this.app.swapVenue(v, 1);
    this.v = v;
    if (v.lanes) v.lanes.w = this;
    this.room = k;
    this.from = n;
    this.away1 = 0;
    Object.assign(this.o, { box: R.box, blocks: R.blocks || [], cam: R.cam, y: 0, wide: R.wide });
    this.cs = null;
    this.x = at.x;
    this.z = at.z - at.s * 0.6;
    // Keep your stride through the doorway, and the camera behind you.
    this.vz = -at.s * Math.min(5, Math.hypot(this.vx, this.vz));
    this.vx = 0;
    this.thru = 1;
    // A shallow room has no space behind you at the far wall: look at yourself coming in instead.
    this.app.orbit.x = at.s < 0 && !R.shallow ? Math.PI : 0;
    this.scan = this.z;
    this.me.at(this.x, this.z, at.s < 0 ? 0 : Math.PI);
    this.regroup();
    this.entered?.(k);
    this.frozen = 0;
    this.busy = 0;
  }
  // Doors work by walking at them. `thru` stops you bouncing straight back out.
  doorway(dt = 0.016) {
    const I = this.app.input.move,
      push = Math.hypot(I.x, I.y) > 0.35 || this.goal2;
    if (!push) this.thru = 0;
    if (this.busy || this.frozen || this.caught) return;
    if (this.v) {
      const go = this.stick(this.app.input)[1];
      let clear = 1;
      for (const d of doorsOf(this.room)) {
        const dx = Math.abs(this.x - d.x),
          dz = (d.z - this.z) * d.s;
        if (dx < 1.8 && dz < 1.8 && go * d.s > -0.3) clear = 0;
        if (!this.thru && push && this.vz * d.s > 1 && dz < 0.08 && dx < 1.35) return void this.through(d);
      }
      if (clear) this.thru = 0;
      // Through the scanners on the way in.
      if (this.room === 'gate') {
        if (this.scan < -1.6 && this.z >= -1.6 && this.v.lanes?.stops(this)) {
          this.z = -1.85;
          this.vz = 0;
          this.goal2 = null;
          if (!(this.cutT > this.t)) this.ui.toast('“Back of the line, please. The green one is shortest”', 'bad');
          this.cutT = this.t + 3;
        }
        if (this.scan < -1.6 && this.z >= -1.6) {
          this.v.light?.(
            [-3.4, 0, 3.4].reduce((a, x, i, L) => (Math.abs(x - this.x) < Math.abs(L[a] - this.x) ? i : a), 0),
            0,
          );
          this.au.tone(980, 0.09, { v: 0.12 });
          if (!this.cleared && !this.lined)
            this.ui.toast(this.role === 'fan' ? '“All clear. Enjoy the game”' : '“All clear. Have a good shift”', 'good');
          this.cleared = 1;
          this.lined?.();
        }
        this.scan = this.z;
      }
      return;
    }
    const p = this.p,
      c = ringOf(p.x, p.z),
      [ax, az] = ringAt(c.o + 0.1, c.u),
      out = ((ax - p.x) * this.vx + (az - p.z) * this.vz) * 10,
      // Straight at the door for a moment, not just brushing past it along the wall.
      at = Math.abs(out) > 0.72 * Math.hypot(this.vx, this.vz) && Math.abs(out) > 1;
    this.pushT = at ? (this.pushT || 0) + dt : 0;
    const go = this.pushT > 0.2;
    this.door1 = -1;
    if ((p.lv === 'hall' && c.o > 19.5) || (p.lv === 'up' && c.o > 26)) {
      // Doors in the outer wall: the main entrance and the places beyond it.
      const lim = p.lv === 'hall' ? 23.8 : SKY.lim,
        D = q => Math.abs(off(c.o, c.u, q.i)),
        q = WAYS.filter(w => w.lv === p.lv).sort((a, b) => D(a) - D(b))[0],
        d = D(q);
      if (c.o > lim - 2.4 && d < 2.4 && !this.men.stops(q.to)) this.door1 = q.to;
      if (c.o < lim - 1.4 || d > 2.4) this.thru = 0;
      if (!this.thru && push && go && c.o > lim - 0.2 && d < GATE.w && out > 1) {
        this.thru = 1;
        this.mine?.(q.to) ? this.home(q.to) : this.enter(q.to, q.n);
      }
    } else if (p.lv === 'hall') {
      const n = FRONTS.reduce((m, f, i) => (Math.abs(off(c.o, c.u, f)) < Math.abs(off(c.o, c.u, FRONTS[m])) ? i : m), 0),
        to = SHOPS[n].to,
        kit = to === 'kitchen',
        d = Math.abs(off(c.o, c.u, FRONTS[n]) - (kit ? EATS.door : to === 'store' ? 2.55 : 0));
      if (!to) return;
      if (c.o < 17.4 && d < 2 && !this.men.stops(to)) this.door1 = n;
      if (c.o > (kit ? 18.4 : 16.4) || d > 2) this.thru = 0;
      if (!this.thru && push && go && c.o < (kit ? EATS.front + 0.12 : 14.72) && d < 0.95 && out < -1) {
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
    const sp = Math.min(5, Math.hypot(this.vx, this.vz)),
      gate = WAYS.find(q => q.to === (this.room === 'lot' ? 'gate' : this.room));
    await this.app.cut(() => {
      if (this.gone) return;
      this.step0(
        gate
          ? place(gate.lv, gate.lv === 'hall' ? 23.3 : SKY.lim - 0.6, gate.i)
          : this.from > 7
            ? place('bowl', -1.2, 12 + (this.from === 8 ? -1 : 1) * 0.145 * SECTIONS)
            : this.room === 'kitchen'
              ? place('hall', 17.2, FRONTS[this.from], EATS.door)
              : place('hall', 14.9, FRONTS[this.from], this.room === 'store' ? 2.55 : 0),
      );
      // Out the door at the same pace, heading away from it.
      const [ax, az] = ringAt(ringOf(this.x, this.z).o + (this.from > 7 || gate ? -1 : 1), ringOf(this.x, this.z).u),
        L = Math.hypot(ax - this.x, az - this.z) || 1;
      this.vx = ((ax - this.x) / L) * sp;
      this.vz = ((az - this.z) / L) * sp;
      this.me.yaw = this.me.root.rotation.y = Math.atan2(ax - this.x, az - this.z);
      if (gate) this.faceIn();
      this.thru = 1;
      if (note) this.ui.toast(note, 'bad');
      this.busy = 0;
    });
  }
  // Put yourself somewhere in the building, out of any room.
  step0(p, yaw) {
    if (this.sub) this.play1(null);
    this.pickGame = this.ride1 = null;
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
    this.app.orbit.x = 0;
    this.begin0();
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
  buy(k) {
    if (this.load) return;
    if (this.app.credits() < 10) return this.ui.toast('A snack costs 10 credits');
    this.app.setCredits(this.app.credits() - 10);
    this.au.cash();
    this.eat(k || ['hotdog', 'popcorn', 'pretzel', 'soda'][Math.floor(Math.random() * 4)]);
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
  // On either concourse, or on the way between them, the camera looks along the building.
  get along() {
    const p = this.p;
    return !this.v && (p.lv === 'hall' || p.lv === 'ramp' || (p.lv === 'up' && p.o >= SKY.i));
  }
  // A fresh start somewhere: pick the way to look, and keep a stick that is already held meaning
  // "out of the door".
  begin0() {
    const p = this.p,
      c = ringOf(p.x, p.z),
      a = ringAt(c.o, c.u)[2],
      I = this.app.input.move;
    this.ra = null;
    this.hv = this.flipT = 0;
    this.sv = [0, 0];
    this.ct = 1;
    this.cs1 = 0;
    this.lookT = 9;
    this.side = this.swing1 = this.latch = this.blend = null;
    if (!this.along) return void (this.hh = this.lh = this.head());
    // Towards the job if there is one, else the way round that shows you the escalators.
    let k = -1;
    const g = this.aim;
    if (g) {
      const [x, z] = guide(p, { lv: g.lv || 'bowl', x: this.sx(g), z: this.sz(g) });
      k = (p.x - x) * Math.cos(a) + (z - p.z) * Math.sin(a) < -0.3 ? -1 : 1;
    }
    this.side = k;
    this.hh = this.lh = a + (k * Math.PI) / 2;
    if (Math.hypot(I.x, I.y) > 0.15) {
      this.latch = Math.atan2(I.x, I.y);
      this.lh = a + (c.o < 19 && p.lv === 'hall' ? Math.PI : 0) - this.latch;
    }
  }
  base0() {
    return this.v ? 0 : this.hh;
  }
  // Which way the stick sends you. The camera may swing round while you walk; as long as the stick
  // stays where it is you keep your line. Move it, and it means what you now see.
  stick(I) {
    if (this.v) return Walk.prototype.stick.call(this, I);
    const { x, y } = I.move;
    if (Math.hypot(x, y) < 0.15) {
      this.latch = this.blend = null;
      this.lh = this.hh;
    } else {
      const g = Math.atan2(x, y);
      this.latch ??= g;
      if (Math.abs(wrap(g - this.latch)) > 0.5) {
        this.latch = g;
        this.blend = 1;
      }
    }
    const a = this.lh + this.app.orbit.x,
      c = Math.cos(a),
      s = Math.sin(a);
    return [x * c + y * s, -x * s + y * c];
  }
  // Turn the camera: with the curve of the building, with you, and otherwise gently.
  turnCam(dt) {
    const p = this.p,
      ring = this.kind === 'ring',
      c = ringOf(p.x, p.z),
      a = ringAt(c.o, c.u)[2],
      on = this.along,
      O = this.app.orbit;
    // Round a corner everything turns together, so straight on stays straight on.
    if (ring && this.ra != null) {
      const d = wrap(a - this.ra);
      if (Math.abs(d) < 0.3) {
        this.hh += d;
        this.lh += d;
      }
    }
    this.ra = ring ? a : null;
    if (this.blend) {
      const d = wrap(this.hh - this.lh);
      this.lh += d * (1 - Math.exp(-dt * 10));
      if (Math.abs(d) < 0.04) this.blend = null;
    }
    let to = null,
      max = 2.4;
    if (on) {
      // Here the view is yours: a turn you make stays, and your steps turn with it.
      this.lookT = Math.abs(O.x) > 1e-4 ? 0 : (this.lookT ?? 9) + dt;
      this.hh += O.x;
      this.lh += O.x;
      O.x = 0;
      const [vx, vz] = this.sv || [0, 0],
        sp = Math.hypot(vx, vz),
        vt = vz * Math.sin(a) - vx * Math.cos(a),
        k = sp > 1 && Math.abs(vt) > 0.6 * sp ? Math.sign(vt) : 0,
        near1 = Math.abs(wrap(a + Math.PI / 2 - this.hh)) < Math.PI / 2 ? 1 : -1;
      // Walking back the way you came for a while brings the camera round behind you.
      if (k && k !== this.side) {
        this.flipT = (this.flipT || 0) + dt;
        if (!this.side || this.flipT > (this.app.opt.calm ? 1e9 : 0.8)) this.side = k;
      } else this.flipT = 0;
      if (this.lookT < 1.6) this.swing1 = null;
      else if (sp > 1) {
        const dev = Math.abs(wrap(Math.atan2(vx, vz) - this.hh - Math.PI));
        if ((k && k === this.side && dev > 0.6) || this.ct < 0.55) this.swing1 = 1;
      }
      const w = a + ((this.side || near1) * Math.PI) / 2;
      if (this.swing1 && sp > 0.6) {
        to = w;
        if (Math.abs(wrap(w - this.hh)) < 0.03) this.swing1 = null;
      }
      max = this.app.opt.calm ? 0.8 : 1.9;
    } else {
      this.side = this.swing1 = null;
      to = this.head();
    }
    // Ease in and out of a turn, and never faster than a person would look round.
    const want = to == null ? 0 : clamp(wrap(to - this.hh) * 3, -max, max);
    this.hv = (this.hv || 0) + (want - (this.hv || 0)) * (1 - Math.exp(-dt * 8));
    this.hh += this.hv * dt;
  }
  place(dt, ox, oz) {
    this.ride = null;
    if (this.v) return Walk.prototype.place.call(this, dt, ox, oz);
    const p = this.p;
    step(p, this.x + this.vx * dt, this.z + this.vz * dt);
    if (p.lv === 'ramp') {
      // The inner lane goes up and the outer one comes down, with stairs between.
      const e = escOf(p.x, p.z),
        k = this.m.arena.esc.find(q => q.i === p.bank),
        d = !k.on || Math.abs(e.o - RAMP.o) < 0.54 ? 0 : e.o < RAMP.o ? 1 : -1;
      if (d) {
        const [x, z] = escAt(e.i, e.o, e.s + d * dt * RIDE),
          bx = p.x,
          bz = p.z;
        step(p, x, z);
        this.ride = [p.x - bx, p.z - bz];
      }
    }
    this.x = p.x;
    this.z = p.z;
    this.slow = (p.slow || 1) * (this.pep > 0 ? 1.18 : 1);
    this.o.y = lerp(this.o.y, p.y, Math.min(1, dt * 14));
  }
  camera(dt) {
    if (this.sub?.camera) return this.sub.camera(dt);
    if (this.v) return Walk.prototype.camera.call(this, dt);
    const p = this.p,
      z = this.app.zoom,
      k = this.kind;
    // Jobs that begin out in the building never came through a door to set this up.
    if (this.ct == null) this.begin0();
    this.turnCam(dt);
    if (this.along && !this.sat) return this.follow(dt);
    let h = 5.6,
      d = 7.4,
      a = 1.4;
    if (k === 'ring') {
      a = 1.6;
      if (p.lv === 'bowl') [h, d] = [4.9, 5.4];
      else [h, d] = [6, 4.8];
    }
    if (this.sat) [h, d, a] = [2.5, 2.3, 5];
    const c = this.app.orbit,
      s = Math.sin(this.hh + c.x),
      q = Math.cos(this.hh + c.x);
    let cx = this.x + s * d * z,
      cz = this.z + q * d * z,
      cy = this.o.y + Math.max(0.6, h + clamp(c.y, -0.6, 0.9) * 3) * z;
    const o = ringOf(cx, cz).o;
    // Under the ceiling of the upper concourse, under the upper deck, and inside the glass.
    if (p.lv === 'up' && ringOf(cx, cz).o > 22.5) cy = Math.min(cy, 20.1);
    // The press box hangs right behind you there: step out of its way.
    this.m.arena.booth.visible = !(p.lv === 'up' && p.o < 24 && p.z > 0 && Math.abs(this.x) < 10);
    if (p.lv === 'bowl' && o > 11.5) cy = Math.min(cy, 8.2 + Math.max(0, o - 13.4) * 0.6);
    // Out through a doorway behind you: low enough to see under its sign and the lamps.
    if (p.lv === 'bowl' && o > 12.2) cy = Math.min(cy, HALL.y + 2.1);
    if (p.lv === 'up' && o > SKY.o - 0.5) {
      const w = ringAt(SKY.o - 0.5, ringOf(cx, cz).u);
      cx = w[0];
      cz = w[1];
    }
    this.m.arena.inner.visible = !(p.lv === 'bowl' && p.o > 2);
    // A door frame right at the lens would fill the picture.
    for (const f of this.m.arena.frames || []) f.visible = Math.hypot(f.position.x - cx, f.position.z - cz) > 2.4 || p.lv === 'up';
    const b = this.sat ? this.m.ball.position : null;
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      pose: [
        [cx, cy, cz],
        b ? [b.x * 0.8, 1.2, b.z * 0.8] : [this.x - s * a, this.o.y + (k === 'ring' ? 1.1 : 0.9) - c.y * 2.6, this.z - q * a],
        k === 'ring' ? 52 : 46,
        lerp(6, 30, this.app.lookK),
      ],
    });
  }
  // Behind you on a concourse or an escalator. Walls bring the camera closer; they never turn it.
  follow(dt) {
    const p = this.p,
      z = this.app.zoom,
      port = innerHeight > innerWidth,
      c = this.app.orbit,
      s = Math.sin(this.hh),
      q = Math.cos(this.hh),
      d = (port ? 6 : 5.4) * z,
      bay = p.lv === 'ramp' || p.o > 23.55,
      // Next to something that sticks out into the walkway: step the whole view out past it.
      near1 = ringOf(this.x, this.z),
      [ox, oz] = ringAt(near1.o + 1, near1.u),
      cam0 = ringOf(this.x + s * d, this.z + q * d),
      mid = ringOf(this.x + s * d * 0.5, this.z + q * d * 0.5),
      back = bay && p.lv !== 'up' ? escOf(this.x + s * d, this.z + q * d) : null,
      // At the foot of the escalators the end of the bay is right behind you: look past it from the hall.
      need = back
        ? back.s < 0.4 - RAMP.land && back.o > 23.2
          ? Math.max(23.2 - back.o, -3.8)
          : 0
        : p.lv !== 'hall'
          ? 0
          : clamp(Math.max(...[cam0, mid].map(m => (Math.abs(m.o - near1.o) < 3 ? inner(m.u) + (inner(m.u) > 15 ? 1.7 : 0.5) - m.o : 0))), 0, 2.2);
    this.cs1 = (this.cs1 || 0) + (need - (this.cs1 || 0)) * (1 - Math.exp(-dt * 3));
    const sx = (ox - this.x) * this.cs1,
      sz = (oz - this.z) * this.cs1,
      fits = (x, w) => {
        const { o, u } = ringOf(x, w);
        if (p.lv === 'up') return o > 20 && o < SKY.o - 1.2;
        const e = bay ? escOf(x, w) : null;
        if (e && e.s > -RAMP.land && e.s < RAMP.run + 9 && o > RAMP.o - RAMP.w + 0.1 && o < RAMP.o + RAMP.w + 0.1) return true;
        return p.lv === 'hall' && o > inner(u) + 0.3 && o < outer(u) + 0.15;
      };
    let t = 1;
    while (t > 0.2 && !(fits(this.x + sx + s * d * t, this.z + sz + q * d * t) && fits(this.x + sx + s * d * t * 0.6, this.z + sz + q * d * t * 0.6)))
      t -= 0.05;
    this.ct += (t - this.ct) * (1 - Math.exp(-dt * (t < this.ct ? 9 : 2.5)));
    const k = this.ct,
      cx = this.x + sx + s * d * k,
      cz = this.z + sz + q * d * k,
      e = escOf(cx, cz),
      tip = clamp(c.y, -0.6, 0.9) * 3;
    let cy = this.o.y + Math.max(0.6, 2.7 + (1 - k) * 0.7 + tip) * z,
      ly = this.o.y + 1.25;
    // Over the steps, go by their slope: looking up them on the way up, down them on the way down.
    if (
      overRamp(e) &&
      (p.lv === 'ramp' ||
        (p.lv === 'hall' && bay) ||
        (p.lv === 'up' && e.s > RAMP.run - 6 && this.o.y < SKY.y + 0.1 && overRamp(escOf((cx + this.x) / 2, (cz + this.z) / 2))))
    )
      cy = rampY(e.s) + Math.max(0.8, 2.2 + tip * 0.5);
    if (p.lv === 'up') cy = Math.min(cy, 20.1);
    this.m.arena.booth.visible = this.m.arena.inner.visible = true;
    for (const f of this.m.arena.frames || []) f.visible = Math.hypot(f.position.x - cx, f.position.z - cz) > 2.4 || p.lv === 'up';
    this.m.camera(this.app.stage.camera, dt, this.sim, {
      mode: 'Custom',
      pose: [
        [cx, cy, cz],
        [this.x + (this.cs1 > 0 ? sx : 0) - s * 2.4, ly - c.y * 2.6, this.z + (this.cs1 > 0 ? sz : 0) - q * 2.4],
        52 + this.rush1(dt),
        lerp(7, 30, this.app.lookK),
      ],
    });
  }
  // The view opens up a little when you run.
  rush1(dt) {
    const w = this.app.opt.calm ? 0 : clamp((Math.hypot(this.vx, this.vz) - 3.6) / 1.4) * 5;
    return (this.fv = (this.fv || 0) + (w - (this.fv || 0)) * (1 - Math.exp(-dt * 4)));
  }
  // ---- seats
  seat() {
    if (this.v || this.p.row == null || this.sat) return null;
    const A = this.m.arena,
      ti = this.p.lv === 'up' ? 1 : 0;
    let best = null,
      m = 1.2;
    for (const s of A.seats) {
      if (s.tier !== ti || s.row !== this.p.row) continue;
      const d = Math.hypot(s.x - this.x, s.z - this.z);
      if (d < m && !(s.occupied * A.crowds[s.of].userData.max < A.crowds[s.of].count)) {
        m = d;
        best = s;
      }
    }
    return best;
  }
  // The door you are standing at, for the action button.
  way1() {
    const d = this.door1;
    if (this.v || this.busy || this.caught || d == null || d === -1) return null;
    return typeof d === 'string' ? WAYS.find(q => q.to === d) : { to: SHOPS[d].to, n: d };
  }
  idleAct() {
    if (this.sat) return 'Stand up';
    if (this.way1()) return 'Go in';
    if (this.ballIn) return 'Hold to shoot';
    if (this.nearBall()) return 'Grab the ball';
    return this.seat() ? 'Sit down' : this.sign1 ? 'Wave your sign' : 'Wave';
  }
  idleUse() {
    if (this.sat) return this.stand();
    const go = this.way1();
    if (go) {
      this.thru = 1;
      return void (this.mine?.(go.to) ? this.home(go.to) : this.enter(go.to, go.n));
    }
    if (this.ballIn) return this.windUp();
    if (this.nearBall()) return this.snatch();
    const s = this.seat();
    if (!s) return this.wave();
    this.from1();
    this.sat = s;
    this.frozen = 1;
    this.vx = this.vz = 0;
    this.x = s.x;
    this.z = s.z;
    this.me.a.seated = true;
    this.me.a.seat = 0.5;
    this.me.yaw = s.ry;
    this.to1(s.x, s.y - 0.02, s.z);
    this.ui.toast('Best seat in the house');
  }
  stand() {
    this.from1(0.32);
    const s = this.sat;
    this.sat = null;
    this.frozen = 0;
    this.me.a.seated = false;
    const [x, z] = ringAt(TIERS[s.tier].o + s.row * TIERS[s.tier].d + 0.14, s.u);
    this.x = this.p.x = x;
    this.z = this.p.z = z;
    this.p.row = s.row;
    this.to1(x, this.o.y, z);
  }
  wave() {
    this.act(['wave', 'handsup', 'dance1'][(this.wv = (this.wv ?? -1) + 1) % 3], 1);
    this.m.arena.exT = Math.min(1, this.m.arena.exT + 0.12);
    this.m.arena.hold = 1;
    if (this.sign1 && this.p.lv !== 'hall' && !this.v) {
      this.m.arena.board({ big: this.sign1, line: 'FAN OF THE NIGHT' });
      this.sign1 = null;
      this.happy('Your sign is on the big screen');
      this.after(8, () => this.load && this.carry(null));
    }
  }
  second() {
    return this.sat ? 'Cheer' : null;
  }
  second2() {
    if (this.sat) this.wave();
  }
  up(s) {
    if (this.sub) return this.sub.up?.(s);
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
      ok = Math.abs(p - 0.78) < 0.09 && Math.random() < perfect(d, 60, this.app.opt.level);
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
    if (this.v) this.men.pass[this.room] = 0;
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
    // On Easy the referee just walks you back to the side: no fouls, nobody thrown out.
    if (this.app.opt.level === 0 && !this.v) {
      T1.n = 0;
      this.called = 0;
      this.onT = 0;
      this.step0({ lv: 'bowl', x: clamp(this.x, -12, 12), z: this.z < 0 ? -8.6 : 8.7 });
      return this.ui.big('Careful!', 'Stay off the court while they play', 1500);
    }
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
    return this.role === 'referee' || (hoops(this.role) && this.playing);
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
    const block =
      this.live && !this.v && !this.sat && p.lv !== 'hall' && p.lv !== 'ramp' && p.o > 0 && p.o < 23.4 && !(p.lv === 'bowl' && p.o > 11.2);
    if (
      block &&
      S.phase === 'live' &&
      ![
        'usher',
        'security',
        'hype',
        'mascot',
        'concessions',
        'maintenance',
        'marketing',
        'photographer',
        'vendor',
        'logistics',
        'custodian',
        'scout',
      ].includes(this.role)
    ) {
      this.viewT = (this.viewT || 0) + dt;
      if (this.viewT > 9) {
        this.viewT = 2;
        this.mark1('view', ['Down in front!', 'We can’t see!', 'Sit down, please!'][T1.view % 3]);
      }
    } else this.viewT = Math.max(0, (this.viewT || 0) - dt);
    // Rooms that are not for you.
    if (this.v && !this.sub && ROOMS[this.room].staff && !this.staffOf(this.room) && !this.busy) {
      const was = this.away1;
      this.away1 += dt;
      if (!this.men.pass[this.room] && was < 5 && this.away1 >= 5) this.ui.toast('“You can’t be in here”', 'bad');
      if (this.away1 > [14, 45, 1e9][this.men.pass[this.room] || 0]) {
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
  // The food stands along the lower concourse, built the first time you come near one.
  eatTick() {
    const p = this.p;
    if (this.v || (this.eT = (this.eT || 0) - 1) > 0) return;
    this.eT = 15;
    const c = ringOf(p.x, p.z);
    EATS.n.forEach(n => {
      const near = p.lv !== 'up' && !(p.lv === 'bowl' && p.o < 11) && Math.abs(off(16, c.u, FRONTS[n])) < 42;
      if (near || this.m.eats?.[n]) eats(this.m, this.app.sel.home, n).group.visible = near;
    });
  }
  walkTick(dt) {
    const sky = (this.p.lv === 'up' && this.p.o >= 22) || (this.p.lv === 'ramp' && this.p.y > 11),
      want = !this.v && !this.empty && (sky || ['hall', 'ramp'].includes(this.p.lv)),
      // Everybody keeps to one side, so nobody comes straight at you.
      lane = (i, dir) => (sky ? (dir > 0 ? 27.6 : 28.7) + (i % 3) * 0.3 : (dir > 0 ? 20 : 17.4) + (i % 3) * 0.65);
    if (this.walkers.length && this.walkers.sky !== sky) {
      this.walkers.forEach(b => b.end());
      this.walkers = [];
    }
    if (want && !this.walkers.length) {
      const n = { high: 9, med: 6, low: 3 }[this.app.q] || 6,
        c = ringOf(this.p.x, this.p.z);
      for (let i = 0; i < n; i++) {
        const d = (i % 2 ? 1 : -1) * (4 + i * 3.2),
          b = new Body(
            this,
            npc(120 + i * 3, i % 3 ? {} : { top: this.m.arena.color }),
            place(sky ? 'up' : 'hall', lane(i, i % 2 ? -1 : 1), c.u * SECTIONS, d),
          );
        b.v = 1.2 + (i % 4) * 0.2;
        b.dir = i % 2 ? -1 : 1;
        b.n = i;
        this.walkers.push(b);
      }
      this.walkers.sky = sky;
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
      // Give the line at a food stand some room.
      let o = lane(b.n, b.dir) + (!sky && b.dir < 0 && eatsBy(c.o, c.u, 1.5) != null ? 1.6 : 0);
      // You are in the way: step round you, on the side with more room.
      if (me < 3.2) {
        const m = ringOf(this.x, this.z);
        if (Math.abs(m.o - o) < 1) o = m.o + (o >= m.o ? 1.1 : -1.1);
      }
      const [x, z] = ringAt(o, c.u + (b.dir * 2.5) / L);
      if (Math.abs(b.p.x - x) + Math.abs(b.p.z - z) > 0.1) b.go({ lv: sky ? 'up' : 'hall', x, z }, b.v, dt);
      // Drift far behind and they come back round from the other side.
      if (me > 34) b.dir *= -1;
      // Stand still next to somebody and they say hello.
      if (me < 1.4 && Math.hypot(this.vx, this.vz) < 0.4 && !(b.wait > 0) && !(b.hi > this.t)) {
        b.hi = this.t + 20;
        b.wait = 1.5;
        b.a.face(this.x, this.z);
        b.a.play('wave');
      }
    }
  }
  // Other people on the escalators next to you, one lane up and one lane down.
  liftTick(dt) {
    const on = !this.v && !this.empty && this.app.q !== 'low' && ['hall', 'ramp', 'up'].includes(this.p.lv),
      e = on ? escOf(this.p.x, this.p.z) : null,
      near = e && Math.abs(e.s) < 34,
      L = (this.lifts ??= []);
    if (!near || (L.length && L[0].i !== e.i)) {
      L.splice(0).forEach(q => q.a.dispose());
      if (!near) return;
    }
    if (!L.length)
      for (let n = 0; n < 4; n++) {
        const a = npc(300 + n * 7 + e.i, n % 2 ? { top: this.m.arena.color } : {});
        this.m.group.add(a.root);
        L.push({ a, i: e.i, up: n % 2, s: ((n + 0.5) / 4) * RAMP.run + (n % 2) * 3 });
      }
    for (const q of L) {
      q.s += dt * RIDE * (q.up ? 1 : -1);
      // Off at the end: the next person steps on at the other.
      if (q.s > RAMP.run + 0.6) q.s = -0.6;
      if (q.s < -0.6) q.s = RAMP.run + 0.6;
      const [x, z] = escAt(q.i, RAMP.o + (q.up ? -1.1 : 1.1), q.s),
        [x2, z2] = escAt(q.i, RAMP.o + (q.up ? -1.1 : 1.1), q.s + (q.up ? 0.3 : -0.3)),
        k = this.m.arena.esc.find(b => b.i === q.i);
      // Never in the same step as you.
      q.a.root.visible = !!k?.on && Math.hypot(x - this.x, z - this.z) > 0.9;
      q.a.yaw = Math.atan2(x2 - x, z2 - z);
      q.a.root.position.set(x, rampY(q.s), z);
      q.a.root.rotation.y = q.a.yaw;
      if (!q.a.a.action && Math.random() < dt * 0.15) q.a.play(Math.random() < 0.5 ? 'phone' : 'talk');
      q.a.a.update(dt, 0, 0, 0);
    }
  }
  run(dt) {
    this.doorway(dt);
    this.liftTick(dt);
    this.m.arena.doorTick(this.v ? -1 : this.door1, dt);
    this.pep = (this.pep || 0) - dt;
    this.crowd?.forEach(a => a.update(dt));
    if (this.sat) {
      const s = this.sat;
      this.o.y = s.y - 0.02;
      this.me.root.position.set(s.x, s.y - 0.02, s.z);
      if (this.glide) this.slid(this.me.root.position);
    }
    this.ballTick(dt);
    this.law(dt);
    this.guardTick(dt);
    this.walkTick(dt);
    this.men.tick(dt);
    this.eatTick();
    for (const k in this.m.eats) if (this.m.eats[k].group.visible) this.m.eats[k].update(dt);
    if (!this.empty) this.stalls.tick(dt);
    this.playTick(dt);
    this.ride1?.tick(dt);
    this.fun1?.tick(dt);
    if (this.pickGame && Math.hypot(this.vx, this.vz) > 1.5) this.pickGame = null;
    this.sub?.tick(dt);
    this.mute = !!this.sub;
    this.tick(dt);
    this.mute = false;
  }
  tick() {}
  end() {
    this.lifts?.splice(0).forEach(q => q.a.dispose());
    this.dropBall?.();
    this.guards?.forEach(g => g.end());
    this.men?.end();
    this.stalls?.end();
    this.sub?.end?.();
    this.sub = null;
    this.flyT?.b.removeFromParent();
    this.walkers?.forEach(g => g.end());
    this.guards = null;
    this.walkers = [];
    this.m.arena.inner.visible = this.m.arena.booth.visible = true;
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
  store: 1,
  player: 2,
  team: 2,
  coach: 2,
  assistant: 2,
  operations: 3,
  photographer: 6,
  gm: 5,
  cfo: 5,
};
// Jobs that start somewhere other than the inner wall of the concourse.
const OUTSIDE = { security: 'gate', parking: 'gate', tickets: 'gate', bartender: 'restaurant', band: 'plaza' };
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
    let p, a, yaw, way;
    this.venue0 = b.v || null;
    if (b instanceof Floor && !b.v && !b.booth) {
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
      way = (b.v || b.booth || b.role === 'tickets') && WAYS.find(q => q.to === (b.booth ? 'club' : OUTSIDE[b.role]));
      if (way) p = place(way.lv, way.lv === 'hall' ? 23 : SKY.lim - 0.6, way.i);
      else if (b.v?.site) p = place('hall', 17.3, FRONTS[b.v.n], EATS.door);
      else if (b.v) p = place('hall', 15.4, FRONTS[START[b.role] ?? 6], 2.55);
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
      } else if (hoops(b.role)) {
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
      // The box office faces the street.
      ...(this.role === 'tickets' ? { rm: 'lot', ...BOX, gy: 0 } : {}),
      ...(b.booth ? { rm: 'none' } : {}),
      label: () => ((this.left && !this.lent && this.role !== 'parking') || this.role === 'tickets' ? 'Back to work' : null),
      tap: () => this.home(),
    });
    // Out of the press box and into its hallway.
    if (b.booth) {
      this.hide.push(b.me.root);
      b.me.root.visible = false;
      this.goRoom('club', way.n, 'pressbox');
    }
    // The parking lot leads into security, not onto the concourse.
    if (this.role === 'parking') this.goRoom('gate', 2, 'lot');
    if (this.role === 'tickets') {
      this.goRoom('lot', 2, 'gate');
      this.x = BOX.x - 1.8;
      this.z = BOX.z + 1.6;
    }
    this.fun1 = new Moments(this, {
      can: () => !this.sub && !this.busy && !this.guards && !this.v && !this.work,
      play: (g, done) => this.ask(g, done),
      won: q => this.happy(q),
    });
    if (this.role === 'fan') {
      this.ph = new Phone(this, ['fantasy', 'picks', 'chat', 'stats']);
      this.pos = [0, 1, 0];
      this.noise = 0.5;
    }
    this.away = 0;
    this.ui.toast(app.opt.rove1 ? 'You left your post' : 'Go anywhere: court, seats, concourse, any door. Break the rules and it costs you.');
    if (!app.opt.rove1) app.set('rove1', true);
  }
  // Fans keep their phone on them: fantasy, picks and the group chat from anywhere.
  controls() {
    if (this.ph?.open) return { stick: true, slots: { shoot: 'Select', pass: 'Put away' }, choices: this.ph.choices };
    const c = super.controls();
    if (this.ph && !this.sub && !this.busy)
      c.choices ??= [{ icon: '📱', label: 'Phone', sub: this.ph.new ? `${this.ph.new} new` : 'Fantasy, picks' }];
    return c;
  }
  choice(i) {
    if (this.ph?.open) return this.ph.go(i);
    if (super.choice(i) || !this.ph || i || this.busy || this.guards) return;
    this.vx = this.vz = 0;
    this.goal2 = null;
    this.frozen = 1;
    this.act('phone', 0.8);
    this.ph.toggle(true);
    return true;
  }
  down(s) {
    if (!this.ph?.open) return super.down(s);
    if (s === 'shoot') this.ph.press();
    if (s === 'pass') {
      this.ph.toggle(false);
      this.frozen = 0;
    }
  }
  event(e) {
    super.event?.(e);
    this.ph?.event(e);
  }
  // Your own workplace is the way back in.
  mine(to) {
    if (this.base.booth) return to === 'pressbox' ? 'Back to work' : null;
    return this.venue0 && ROOMS[to].job === (this.role === 'gm' ? 'cfo' : this.role) ? 'Back to work' : null;
  }
  home() {
    this.app.roveHome();
  }
  want() {
    if (this.role === 'tickets') return this.room === 'lot' ? this.home1 : this.toward('lot');
    if (this.base.booth) return this.room === 'club' || !this.v ? this.toward('pressbox') : null;
    if (this.role === 'team' && this.venue0) return this.toward('meeting');
    return this.role === 'parking' ? this.toward('lot') : this.v ? null : this.home1;
  }
  floor1() {
    return this.base.booth ? 2 : -1;
  }
  get cares() {
    return this.role !== 'fan';
  }
  tick(dt) {
    const b = this.base;
    this.ph?.update(dt);
    b.crowd?.forEach(a => a.update(dt));
    b.mates?.forEach(m => m.update(dt));
    if (this.role === 'coach') this.m.staff[0].root.visible = false;
    if (this.role === 'referee') this.m.refs[0].root.visible = false;
    if (this.cares && !this.caught) {
      const was = this.away;
      this.away += dt;
      this.trouble.away += dt;
      // Jumped in on the easy setting and strayed: somebody brings you back.
      if (this.app.day.jump && this.app.opt.level === 0) {
        if (this.away > 8) {
          this.trouble.away = 0;
          this.app.roveHome();
        }
      } else if (was < 14 && this.away >= 14) this.ui.toast('Your post is empty: this counts against you', 'bad');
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
              ? this.ride1
                ? this.ride1.go
                  ? 'Going...'
                  : this.ride1.k
                    ? 'Walk out'
                    : 'Pick a floor'
                : `You are in ${ROOMS[this.room].name}`
              : {
                  bowl: this.p.o < -0.4 ? 'Courtside' : 'In the stands',
                  hall: 'Lower concourse',
                  ramp: 'Between concourses',
                  up: this.p.o >= SKY.i ? 'Upper concourse' : 'Upper deck',
                }[this.p.lv],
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
    this.ph?.dispose();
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
    if (hoops(this.role)) this.sim.user.on = true;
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
      !(this.room && s.role === 'player') &&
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
        // Monitors and viewfinders belong to the job: put them away until you are back.
        if (!s.v && this.stage.feeds.length) {
          this.kept = this.stage.feeds;
          this.stage.feeds = [];
          this.stage.tiles = [];
          this.ui.root.classList.add('away');
        }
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
    if (this.kept) this.stage.feeds = this.kept;
    this.kept = null;
    this.ui.root.classList.remove('away');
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
    if (o !== v && this.mode !== 'home') {
      this.audio.door();
      this.input.feel('door');
    }
    if (o && o !== v) {
      if (keep) o.group.visible = false;
      else o.dispose();
    }
    if (v) {
      v.group.visible = true;
      if (!v.group.parent) {
        this.match.posters?.dress(v);
        this.stage.scene.add(v.group);
        v.group.traverse(q => {
          if (q.isMesh) q.frustumCulled = !q.isSkinnedMesh;
        });
      }
    }
    this.match.group.visible = !v || !!v.site;
    around(this.match, v);
    this.stage.venue(!!v && !v.site, Math.max(v?.group.userData.walls?.w || 34, v?.group.userData.walls?.d || 0));
    this.tvOff();
    if (v) this.tvOn();
    this.lookReset();
    this.ui.root.classList.toggle('venue', !!v);
  },
};
