// Things to stop and do anywhere in the building. Each one takes over the controls for a
// moment: { controls, down, up, choice, tick, camera, end }. World.play1() starts one.
import * as T from 'three';
import { Mini } from './mini.js';
import { makeBall } from './arena.js';
import { M, rbox, add, sign } from './venues.js';
import { npc } from './people.js';
import { clamp, lerp } from './anim.js';
import { V } from './shift.js';
import { dye } from './human.js';

// ---- a question, a menu, or any of the short tasks in mini.js ------------------------
export class Ask {
  constructor(w, g, done) {
    w.vx = w.vz = 0;
    w.goal2 = null;
    this.m = new Mini(w, { t: g.k === 'pick' ? 25 : undefined, ...g }, (ok, i) => {
      w.play1(null);
      done?.(ok, i);
    });
  }
  controls() {
    return this.m.controls();
  }
  down(s) {
    this.m.down(s);
  }
  tick(dt) {
    this.m.tick(dt);
  }
  end() {
    if (!this.m.over) this.m.close();
  }
}

// ---- yard games on the patio ---------------------------------------------------------
const bag = c => {
  const g = new T.Group();
  add(g, rbox(0.16, 0.05, 0.16, 0.02), M(c, 0.95), 0, 0.03, 0);
  return g;
};
const ring = c => {
  const g = new T.Group();
  add(g, new T.TorusGeometry(0.15, 0.018, 10, 36), M(c, 0.5), 0, 0.03, 0, Math.PI / 2);
  return g;
};
export const PEGS = [
  [0, 0, 1],
  [-0.55, -0.35, 2],
  [0.55, -0.35, 2],
  [0, -0.8, 3],
  [0, 0.55, 1],
];
const roll = () => {
  const g = new T.Group();
  add(g, new T.CylinderGeometry(0.075, 0.075, 0.3, 24).rotateZ(Math.PI / 2), M(0xf4f4f0, 1), 0, 0.08, 0);
  return g;
};
const NAME = { bags: 'Bag', rings: 'Ring', towels: 'Towel' };
export class YardToss {
  // o: { x, z, tz, kind: 'bags' | 'rings' | 'towels' }
  constructor(w, o, done) {
    Object.assign(this, { w, o, done, n: 0, me: 0, them: 0, aim: 0, c: -1, L: [], wait: 0.6, turn: 0 });
    this.max = o.kind === 'bags' ? 5 : 6;
    w.cs = null;
    w.x = o.x;
    w.z = o.z;
    w.me.yaw = w.me.root.rotation.y = Math.PI;
    this.mark = add(w.v.group, new T.PlaneGeometry(0.09, 1.5), new T.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.8 }));
    this.mark.geometry.rotateX(-Math.PI / 2).translate(0, 0.03, -1);
    this.mark.castShadow = false;
    if (o.kind === 'bags') {
      this.foe = npc(77, { top: 0x7a2f8a });
      this.foe.at(o.x + 1.3, o.z, Math.PI);
      w.v.group.add(this.foe.root);
    }
    this.say();
  }
  say() {
    const bags = this.o.kind === 'bags';
    this.w.task(
      bags ? `You ${this.me}, them ${this.them}` : `${this.me} points`,
      this.turn ? 'Their throw' : `${NAME[this.o.kind]} ${Math.min(this.n + 1, this.max)} of ${this.max}: aim left and right`,
    );
  }
  controls() {
    return { stick: true, slots: { shoot: this.turn ? 'Wait' : 'Hold, let go to throw', pass: 'Stop playing' } };
  }
  down(s) {
    if (s === 'pass') return this.stop();
    if (s === 'shoot' && !this.turn && this.wait <= 0 && this.c < 0) this.c = 0;
  }
  up(s) {
    if (s === 'shoot' && this.c >= 0) this.throw1();
  }
  throw1() {
    const o = this.o,
      D = o.z - o.tz;
    this.w.app.meter(null);
    this.w.act('throwT', 0.6);
    this.fly(0, o.x + Math.tan(this.aim) * D, o.z - D * (0.55 + this.c * 0.577));
    this.c = -1;
  }
  fly(who, x, z) {
    const o = this.o,
      m = { bags: bag, rings: ring, towels: roll }[o.kind](who ? 0x7a2f8a : this.w.m.arena.color);
    this.w.v.group.add(m);
    this.L.push(m);
    this.f = { m, t: 0, who, a: [o.x + (who ? 1.3 : 0.1), 1.1, o.z - 0.3], b: [x, 0.3, z] };
    this.w.au.tone(300, 0.08, { v: 0.08 });
  }
  land(f) {
    const o = this.o,
      [x, , z] = f.b,
      dx = x - o.x,
      dz = z - o.tz;
    let pt = 0,
      y = 0;
    if (o.kind === 'bags') {
      // Lands, then slides up the board. Dropping in the hole is worth three.
      const on = Math.abs(dx) < 0.36 && dz < 0.7 && dz > -0.66,
        end = dz - 0.22;
      if (on && Math.abs(dx) < 0.15 && dz > -0.5 && end < -0.2) {
        pt = 3;
        f.m.visible = false;
      } else if (on) pt = 1;
      if (pt === 1) y = 0.2 + (0.6 - end) * 0.16;
      f.m.position.set(x, y, o.tz + (on ? end : dz));
    } else if (o.kind === 'towels') {
      // Into the laundry cart, or onto the floor.
      if (Math.abs(dx) < 0.42 && Math.abs(dz) < 0.4) pt = 2;
      f.m.position.set(pt ? clamp(x, o.x - 0.25, o.x + 0.25) : x, pt ? 0.5 + this.L.length * 0.03 : 0, pt ? clamp(z, o.tz - 0.18, o.tz + 0.18) : z);
    } else {
      const p = PEGS.find(q => Math.hypot(q[0] - dx, q[1] - dz) < 0.2);
      if (p) {
        pt = p[2];
        f.m.position.set(o.x + p[0], 0.02, o.tz + p[1]);
      } else f.m.position.set(x, 0, z);
    }
    if (f.who) this.them += pt;
    else this.me += pt;
    pt ? this.w.au.ok() : this.w.au.tone(150, 0.1, { v: 0.12 });
    this.w.ui.toast(
      f.who
        ? pt
          ? `They score ${pt}`
          : 'They miss'
        : pt === 3
          ? o.kind === 'bags'
            ? 'In the hole! Three'
            : 'Back peg! Three'
          : pt
            ? o.kind === 'towels'
              ? 'In the cart!'
              : `${pt} on the board`
            : // A miss tells you what to change.
              f.who
              ? 'Off target'
              : Math.abs(dx) > Math.abs(dz)
                ? `Too far ${dx > 0 ? 'right' : 'left'}`
                : dz > 0
                  ? 'Too short: hold a little longer'
                  : 'Too long: let go sooner',
      pt && !f.who ? 'good' : '',
    );
    if (o.kind === 'bags') this.turn = f.who ? 0 : 1;
    if (!this.turn) this.n++;
    this.wait = 0.9;
    this.say();
    if (this.n >= this.max && !this.turn) this.fin = 1;
  }
  tick(dt) {
    const w = this.w,
      o = this.o;
    this.wait -= dt;
    this.foe?.update(dt);
    const f = this.f;
    if (f) {
      f.t += dt / 0.85;
      const u = Math.min(1, f.t);
      f.m.position.set(lerp(f.a[0], f.b[0], u), lerp(f.a[1], f.b[1], u) + Math.sin(u * Math.PI) * 1.5, lerp(f.a[2], f.b[2], u));
      f.m.rotation.y += dt * 6;
      if (u >= 1) {
        this.f = null;
        this.land(f);
      }
      return;
    }
    if (this.wait > 0) return;
    if (this.fin) {
      const m = this.me,
        t = this.them,
        bags = o.kind === 'bags';
      w.play1(null);
      return this.done?.(
        bags ? (m > t ? `You win ${m} to ${t}` : m === t ? `All square at ${m}` : `They take it ${t} to ${m}`) : `${m} points`,
        bags ? m > t : m >= 6,
      );
    }
    if (this.turn) {
      const e = [0.34, 0.24, 0.17][w.app.opt.level],
        r = () => (Math.random() + Math.random() - 1) * e * 2;
      this.foe.play('throwT');
      return this.fly(1, o.x + r() * 0.8, o.tz + r() * 1.6);
    }
    // Your arm sways a little, so aim and let go.
    this.sw = (this.sw || 0) + dt;
    this.aim = clamp(this.aim + w.app.input.move.x * dt * 0.3 + Math.sin(this.sw * 1.7) * dt * 0.035, -0.3, 0.3);
    this.mark.position.set(o.x, 0, o.z);
    this.mark.rotation.y = -this.aim;
    if (this.c >= 0) {
      this.c += dt / 1.05;
      w.app.meter(V.set(o.x, 1.5, o.z), this.c, 0.78, 0.06);
      if (this.c > 1.15) this.throw1();
    }
  }
  camera(dt) {
    const o = this.o;
    this.w.v.cam = { p: [o.x - 0.7, 2.3, o.z + 2.7], l: [o.x, 0.3, o.tz + 1], f: 46 };
    this.w.venueCam(dt);
  }
  stop() {
    this.w.play1(null);
  }
  end() {
    this.w.app.meter(null);
    this.w.cs = null;
    this.L.forEach(m => m.removeFromParent());
    this.f?.m.removeFromParent();
    this.mark.removeFromParent();
    this.foe?.dispose();
  }
}

// ---- the fitting room ----------------------------------------------------------------
export const SIZES = ['S', 'M', 'L', 'XL'];
const CHEST = [36, 40, 44, 48];
export const sizeOf = o => {
  const m = o.morphs || {};
  return (m.heavy || 0) > 0.7 ? 3 : (m.heavy || 0) > 0.25 ? 2 : (m.lean || 0) > 0.3 ? 0 : 1;
};
// How a size sits on a body: puff the shirt out for loose, pull it in for snug.
const FIT = ['Two sizes too small', 'A bit tight', 'Fits just right', 'A bit loose', 'You could camp in this'];
const cloth = C => [
  ['Home tee', C, 35],
  ['Away tee', 0xf2f3f5, 35],
  ['Gold hoodie', 0xd8a01f, 70],
  ['Blackout hoodie', 0x17191e, 70],
  ['City green tee', 0x2f7a55, 40],
  ['Throwback', 0x7a2f8a, 90],
];
export class Fitting {
  constructor(w, at) {
    this.w = w;
    this.at = at;
    this.i = 0;
    this.s = 1;
    this.L = cloth(w.m.arena.color);
    const me = w.me,
      m = me.h.meshes.outfit;
    this.mesh = m;
    this.g0 = m.geometry;
    this.top0 = me.h.o.top;
    this.fits = sizeOf(me.h.o);
    this.g = m.geometry.clone();
    m.geometry = this.g;
    w.x = at[0];
    w.z = at[1];
    w.vx = w.vz = 0;
    w.cs = null;
    me.yaw = me.root.rotation.y = 0;
    this.show();
  }
  get off() {
    return this.s - this.fits;
  }
  show() {
    const [name, c, $] = this.L[this.i],
      k = clamp(this.off, -2, 2),
      P = this.g.attributes.position,
      N = this.g.attributes.normal,
      P0 = this.g0.attributes.position,
      y0 = this.w.me.h.jp.hips.y + 0.02;
    dye(this.w.me.h, c);
    for (let i = 0; i < P.count; i++) {
      const y = P0.getY(i),
        q = y > y0 - (k > 0 ? 0.05 * k : 0) ? (k > 0 ? k * 0.016 : k * 0.0028) : 0;
      P.setXYZ(i, P0.getX(i) + N.getX(i) * q, y + Math.min(0, N.getY(i) * q), P0.getZ(i) + N.getZ(i) * q);
    }
    P.needsUpdate = true;
    this.w.task(
      `${name}, size ${SIZES[this.s]}, $${$}`,
      `${FIT[k + 2]}${this.known ? `  ·  your chest is ${CHEST[this.fits]} in: size ${SIZES[this.fits]}` : ''}`,
    );
    this.w.act(k ? (k < 0 ? 'armsout' : 'noscore') : 'flex', 1.1);
  }
  controls() {
    return {
      stick: true,
      eye: true,
      slots: { shoot: `Buy it, $${this.L[this.i][2]}`, pass: 'Leave it', steal: 'Next size', skill: 'Next item' },
      choices: this.known ? [] : [{ icon: '📏', label: 'Measure me' }],
    };
  }
  choice(i) {
    if (i || this.known) return;
    this.known = 1;
    this.w.au.ok();
    this.w.act('armsout', 1.6);
    this.w.ui.toast(`Chest ${CHEST[this.fits]} inches: you are a ${SIZES[this.fits]}`, 'good');
    this.show();
  }
  down(s) {
    const w = this.w;
    if (s === 'pass') return w.play1(null);
    if (s === 'steal') this.s = (this.s + 1) % 4;
    else if (s === 'skill') this.i = (this.i + 1) % this.L.length;
    if (s === 'steal' || s === 'skill') {
      w.au.click();
      return this.show();
    }
    if (s !== 'shoot') return;
    const [name, c, $] = this.L[this.i];
    if (w.app.credits() < $) return w.ui.toast(`You have ${w.app.credits()} credits`, 'bad');
    w.app.setCredits(w.app.credits() - $);
    w.au.cash();
    this.kept = 1;
    w.app.day.wear = { top: c, name };
    w.play1(null);
    if (this.off) w.ui.toast(`Sold. ${this.off > 0 ? 'It will keep the rain off' : 'Try not to breathe in'}`);
    else w.happy(`${name}: a perfect fit`);
  }
  // Turn round and check the back, like anybody would.
  tick(dt) {
    const me = this.w.me,
      m = this.w.app.input.move.x;
    me.yaw = Math.abs(m) > 0.15 ? me.yaw + m * dt * 2.6 : me.yaw * Math.exp(-dt * 1.2);
    me.root.rotation.y = me.yaw;
  }
  camera(dt) {
    const [x, z] = this.at;
    this.w.v.cam = { p: [x + 0.35, 1.55, z + 2.5], l: [x, 1.12, z], f: 44 };
    this.w.venueCam(dt);
  }
  end() {
    this.mesh.geometry = this.g0;
    this.g.dispose();
    if (!this.kept) dye(this.w.me.h, this.top0);
    this.w.cs = null;
  }
}

// ---- what you can carry about ---------------------------------------------------------
export const holdable = {
  finger(c) {
    const g = new T.Group(),
      m = M(c, 0.95);
    add(g, rbox(0.22, 0.26, 0.1, 0.04), m, 0, 0.18, 0);
    add(g, rbox(0.085, 0.3, 0.09, 0.04), m, -0.05, 0.42, 0);
    return g;
  },
  pennant(c) {
    const g = new T.Group();
    add(g, new T.CylinderGeometry(0.01, 0.01, 0.7, 10), M(0xe6d3a8, 0.7), 0, 0.3, 0);
    const s = new T.Shape([new T.Vector2(0, 0), new T.Vector2(0, 0.24), new T.Vector2(0.5, 0.12)]);
    add(g, new T.ShapeGeometry(s), M(c, 0.8, 0, { side: T.DoubleSide }), 0, 0.4, 0);
    return g;
  },
  ball() {
    const g = new T.Group(),
      b = makeBall();
    b.scale.setScalar(0.8);
    b.position.y = 0.06;
    g.add(b);
    return g;
  },
  sign(c, text) {
    const g = new T.Group();
    add(g, rbox(0.9, 0.55, 0.03, 0.01), M(0xffffff, 0.8), 0, 0.5, 0.02);
    for (const s of [1, -1]) {
      const q = sign([text], 0.84, 0.48, '#ffffff', '#' + c.toString(16).padStart(6, '0'), { size: 0.5 });
      q.position.set(0, 0.5, 0.02 + s * 0.02);
      q.rotation.y = s > 0 ? 0 : Math.PI;
      g.add(q);
    }
    return g;
  },
};
// Two bars of team color on the cheeks.
export function facePaint(h, c) {
  h.paint?.removeFromParent();
  const g = (h.paint = new T.Group()),
    m = new T.MeshStandardMaterial({ color: c, roughness: 0.8 });
  for (const s of [-1, 1])
    for (let i = 0; i < 2; i++) {
      const q = new T.Mesh(rbox(0.026, 0.0065, 0.008, 0.003), m);
      q.position.set(s * 0.043, -0.012 * i, 0.006 - i * 0.002);
      q.rotation.y = s * 0.72;
      g.add(q);
    }
  const p = h.meshes.eyes.geometry;
  p.computeBoundingBox();
  // Sit it just below and in front of the eyes, whatever shape the face is.
  const e = p.boundingBox,
    j = h.jp.head;
  g.position.set(0, e.min.y - j.y - 0.028, e.max.z - j.z + 0.002);
  h.b.head.add(g);
}
