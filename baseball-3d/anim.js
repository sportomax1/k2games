// Procedural animation core adapted from tools/hoop-city/src/anim.js: locomotion with planted feet,
// smoothed pose channels and two-bone IK. The baseball moves live in moves.js.
import * as T from 'three';
import { ACTIONS, ACTION_LEN, mirror } from './moves.js';
const KEYS = 'hx hy hz hrx hry hrz sx sy sz nx ny nz lfx lfy lfz lfp lfw rfx rfy rfz rfp rfw lk rk lax lay laz le lw lt lc rax ray raz re rw rt rc ltx lty ltz wl rtx rty rtz wr lpo rpo cl cr'.split(' ');
const FAST = new Set(['lfx', 'lfy', 'lfz', 'lfp', 'rfx', 'rfy', 'rfz', 'rfp']);
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => {
  x = clamp((x - a) / (b - a));
  return x * x * (3 - 2 * x);
};
export const bump = (x, a, b, c, d) => ss(a, b, x) * (1 - ss(c, d, x));
const PI = Math.PI,
  sin = Math.sin,
  cos = Math.cos;
// Key-framed track: K(t, t0,v0, t1,v1, ...), smooth between keys.
export const K = (t, ...k) => {
  if (t <= k[0]) return k[1];
  for (let i = 2; i < k.length; i += 2) if (t < k[i]) return lerp(k[i - 1], k[i + 1], ss(k[i - 2], k[i], t));
  return k[k.length - 1];
};

const blank = () => {
  const o = {};
  for (const k of KEYS) o[k] = 0;
  return o;
};
const DOWN = new T.Vector3(0, -1, 0);
const V = Array.from({ length: 12 }, () => new T.Vector3()),
  Q = Array.from({ length: 10 }, () => new T.Quaternion()),
  E = new T.Euler(),
  M4 = new T.Matrix4();

export class Animator {
  constructor(human) {
    this.h = human;
    this.cur = blank();
    this.tgt = blank();
    this.vel = blank();
    this.acc = [0, 0];
    this.land = 0;
    this.phase = Math.random();
    this.t = Math.random() * 50;
    this.first = true;
    this.k = human.jp.headT.y / 2.1406;
    this.vx = this.vz = 0;
    this.action = null;
    this.at = 0;
    this.stance = 'idle';
    this.look = [0, 0];
    this.seat = 0.47;
    this.y = 0;
    this.opt = {};
    this.feet = human.jp.footL.x * 0.62;
  }
  play(name, opt = {}, keep) {
    if (keep && this.action === name) {
      Object.assign(this.opt, opt);
      return;
    }
    this.action = name;
    this.opt = opt;
    this.at = 0;
  }
  stop() {
    this.action = null;
  }
  get busy() {
    return this.action && this.at < (ACTION_LEN[this.action] ?? Infinity);
  }
  // vx, vz: velocity in the character's own frame, meters per second
  update(dt, vx = 0, vz = 0, yawRate = 0) {
    dt = Math.min(dt, 0.1);
    const h = this.h,
      p = this.tgt,
      sc = h.scale * this.k;
    this.t += dt;
    this.at += dt;
    this.sit = 0;
    this.noSmooth = 0;
    this.seatY = this.seat / h.scale;
    this.bat = null;
    if (this.action && ACTION_LEN[this.action] && this.at > ACTION_LEN[this.action]) this.action = null;
    for (const k of KEYS) p[k] = 0;
    const ox = this.vx,
      oz = this.vz;
    this.vx += (vx / sc - this.vx) * Math.min(1, dt * 14);
    this.vz += (vz / sc - this.vz) * Math.min(1, dt * 14);
    // How hard they are speeding up, braking or cutting, sideways and forwards.
    const eA = 1 - Math.exp(-dt * 9),
      aim = [(this.vx - ox) / Math.max(dt, 0.004) + this.vz * yawRate, (this.vz - oz) / Math.max(dt, 0.004) - this.vx * yawRate];
    aim.forEach((v, i) => (this.acc[i] += (clamp(v, -14, 14) - this.acc[i]) * eA));
    if (this.y > 0.12) this.up = Math.max(this.up || 0, this.y);
    else if (this.up && this.y < 0.02) {
      this.land = Math.min(1, this.up * 1.6);
      this.up = 0;
    }
    this.land *= Math.exp(-dt * 7);
    const turn = Math.min(1.2, Math.abs(yawRate) * 0.22),
      v = Math.hypot(this.vx, this.vz),
      mv = Math.max(v, turn),
      run = clamp((v - 1.4) / 5),
      side = v > 0.1 ? Math.abs(this.vx) / v : 0,
      def = this.stance === 'def';
    const back = this.vz < -0.3 ? 1 : 0,
      br = sin(this.t * 1.7);
    // ---- locomotion
    let Tc = lerp(1.08, 0.6, clamp(v / 7)),
      D = lerp(0.64, 0.27, clamp((v - 0.8) / 5.6));
    if (def || side > 0.7 || back) {
      Tc = lerp(0.8, 0.46, clamp(v / 5));
      D = lerp(0.62, 0.46, clamp(v / 5));
    }
    if (mv > 0.06) this.phase = (this.phase + dt / Tc) % 1;
    const act = ss(0.04, 0.35, mv),
      dx = v > 0.05 ? this.vx / v : 0,
      dz = v > 0.05 ? this.vz / v : 0,
      S = v * Tc * D;
    const fx = this.feet * lerp(1.25, 0.55, run * (1 - side)) + (def ? 0.06 : 0);
    for (const [f, s, off] of [
      ['lf', 1, 0],
      ['rf', -1, 0.5],
    ]) {
      const ph = (this.phase + off) % 1;
      let a = 0,
        y = 0,
        pt = 0;
      if (ph < D) {
        const u = ph / D;
        a = (0.5 - u) * S;
        pt = run > 0.05 || v > 0.5 ? ss(0.62, 1, u) * lerp(0.35, 0.85, run) * (back ? 0 : 1) - (1 - ss(0, 0.2, u)) * 0.22 * (1 - run) : 0;
      } else {
        const u = (ph - D) / (1 - D),
          e = u * u * (3 - 2 * u);
        a = (e - 0.5) * S;
        y = sin(PI * Math.pow(u, lerp(0.9, 0.7, run))) * lerp(0.07, def || side > 0.7 ? 0.09 : 0.46, run);
        pt = lerp(0.55, 1.25, run) * (1 - ss(0.1, 0.75, u)) * (back ? 0 : 1) - 0.25 * ss(0.7, 1, u);
        if (def || side > 0.7) pt *= 0.3;
      }
      p[f + 'x'] = s * fx + dx * a * act;
      p[f + 'z'] = dz * a * act + (this.stance === 'idle' ? s * 0.025 : 0) - 0.03;
      p[f + 'y'] = y * act * (turn > v ? 0.6 : 1);
      p[f + 'p'] = pt * act * Math.max(0.25, Math.abs(dz));
      p[f + 'w'] = s * lerp(0.2, 0.04, run);
    }
    const c1 = cos(this.phase * 2 * PI),
      s1 = sin(this.phase * 2 * PI),
      amp = act * clamp(v / 3);
    p.hy = -0.012 - 0.02 * act - lerp(0, 0.07, run) + cos(this.phase * 4 * PI - lerp(0.4, 2.2, run)) * lerp(0.018, 0.045, run) * act;
    p.hx = -s1 * 0.02 * act;
    p.hry = c1 * 0.13 * amp * dz;
    p.hrz = s1 * 0.035 * act;
    p.hrx = lerp(0, 0.1, run) * dz + 0.02;
    p.sx = 0.02 + br * 0.008 + lerp(0, 0.16, run) * Math.max(0, dz) - 0.06 * back;
    p.sy = -c1 * 0.24 * amp * dz;
    p.sz = -dx * 0.1 * run - s1 * 0.03 * act;
    p.cl = p.cr = br * 0.01;
    const sw = c1 * lerp(0.42, 0.95, run) * act * clamp(v / 1.2) * (0.35 + 0.65 * Math.abs(dz)) * Math.sign(dz || 1);
    // Weight goes into the push: lean into a start, sit back to brake, bank through a turn.
    const [ax, az] = this.acc,
      ln = this.action ? 0.6 : 1;
    p.sx += clamp(az * 0.02, -0.13, 0.17) * ln;
    p.hrx += clamp(az * 0.008, -0.05, 0.07) * ln;
    p.hy -= Math.min(0.07, Math.hypot(ax, az) * 0.006) * ln + this.land * 0.13;
    p.sx += this.land * 0.16;
    p.sz -= clamp(ax * 0.016, -0.17, 0.17) * ln;
    p.hrz -= clamp(ax * 0.009, -0.09, 0.09) * ln;
    // Eyes and shoulders lead a turn.
    p.ny += clamp(yawRate * 0.09, -0.4, 0.4) * act;
    p.lax = 0.06 + sw - 0.12 * run;
    p.rax = 0.06 - sw - 0.12 * run;
    p.laz = lerp(0.17, 0.24, run);
    p.raz = -p.laz;
    p.le = lerp(0.28, 1.5, run) - Math.min(0, sw) * -0.25;
    p.re = lerp(0.28, 1.5, run) - Math.min(0, -sw) * -0.25;
    p.lc = p.rc = lerp(0.32, 0.75, run);
    p.lt = 0.15;
    p.rt = -0.15;
    p.nx = -lerp(0.02, 0.12, run);
    if (this.stance === 'idle' && !this.action) {
      p.hx += sin(this.t * 0.55) * 0.025;
      p.hrz += sin(this.t * 0.55) * 0.025;
      p.sz -= sin(this.t * 0.55) * 0.03;
      p.ny += sin(this.t * 0.37) * 0.2;
    }
    if (this.stance === 'ready') {
      p.hy -= 0.07;
      p.sx += 0.16;
      p.lax -= 0.35;
      p.rax -= 0.35;
      p.le += 0.6;
      p.re += 0.6;
      p.lfx += 0.05;
      p.rfx -= 0.05;
    }
    if (this.y > 0.02 && !this.action) {
      p.lfp = p.rfp = 0.6;
      p.lfz -= 0.08;
      p.lk = p.rk = 0.2;
    }
    if (this.action) ACTIONS[this.action]?.(p, this.at, this, this.opt);
    p.ny += this.look[0];
    p.nx += this.look[1];
    if (this.sit || this.seated) {
      this.seatY = this.seat / h.scale;
      p.hy = this.seatY + 0.11 - h.standY;
      p.hz = -0.1;
      p.lfz = 0.36;
      p.rfz = 0.36;
      p.lfx = 0.15;
      p.rfx = -0.15;
      p.lfy = p.rfy = 0;
      p.lfp = p.rfp = 0;
      p.hx = 0;
      p.hrx = -0.05;
    }
    if (this.opt.mirror && this.action) mirror(p, this);
    if (this.bat) {
      const { p: g, d, one } = this.bat, l = Math.hypot(...d), m = this.opt.mirror ? -1 : 1;
      d.forEach((v, i) => (d[i] = v / l));
      // right-hander: left hand at the knob, right hand above it
      const lo = m > 0 ? 'l' : 'r', hi = m > 0 ? 'r' : 'l';
      if (!one) ['x', 'y', 'z'].forEach((q, i) => (p[lo + 't' + q] = g[i] - d[i] * 0.1));
      ['x', 'y', 'z'].forEach((q, i) => (p[hi + 't' + q] = g[i] + (one ? 0 : d[i] * 0.03)));
      p['w' + hi] = 1;
      if (!one) p['w' + lo] = 1;
      p.lc = p.rc = 1.35;
    }
    // The glove hand reaches for a ball: this.glove = {x, y, z, w} in the character's own frame.
    const g = this.glove;
    if (g && g.w > 0.01) {
      const s = this.lefty ? 'r' : 'l', sg = this.lefty ? -1 : 1, w = Math.max(p['w' + s], g.w), old = p['w' + s];
      ['x', 'y', 'z'].forEach(a => (p[s + 't' + a] = old > 0.01 ? lerp(p[s + 't' + a], g[a] / sc, g.w) : g[a] / sc));
      p['w' + s] = w;
      p[s + 'w'] = lerp(p[s + 'w'], g.y / sc < 0.6 ? 0.5 : -0.5, g.w);
      p[s + 't'] = lerp(p[s + 't'], sg * -0.9, g.w);
      p.sx += clamp(0.8 - g.y / sc, 0, 0.8) * 0.75 * g.w;
      p.hy -= clamp(0.9 - g.y / sc, 0, 0.9) * 0.42 * g.w;
      p.nx += clamp(1.2 - g.y / sc, -0.9, 0.8) * 0.4 * g.w;
    }
    // ---- smoothing
    const c = this.cur;
    // An arm coming off a target keeps aiming where it was while the pose blends out,
    // and one going onto a target starts from there. Otherwise the hand would sweep
    // through the body on its way to or from the origin.
    for (const s of ['l', 'r'])
      for (const a of ['tx', 'ty', 'tz', 'po']) {
        if (p['w' + s] < 0.001) {
          p[s + a] = c[s + a];
          this.vel[s + a] = 0;
        } else if (c['w' + s] < 0.02) {
          c[s + a] = p[s + a];
          this.vel[s + a] = 0;
        }
      }
    const kA = this.first || this.noSmooth ? 1 : 1 - Math.exp(-dt * 15),
      kF = this.first ? 1 : 1 - Math.exp(-dt * 34);
    this.first = false;
    // Feet track closely. Everything else is a critically damped spring: the same lag as a plain
    // fade, but it eases into a new pose instead of starting with a jerk.
    const vl = this.vel,
      W = 29,
      eW = Math.exp(-W * dt);
    for (const k of KEYS) {
      if (FAST.has(k)) c[k] += (p[k] - c[k]) * kF;
      else if (kA === 1) {
        c[k] = p[k];
        vl[k] = 0;
      } else {
        const d = c[k] - p[k],
          j = (vl[k] + W * d) * dt;
        c[k] = p[k] + (d + j) * eW;
        vl[k] = (vl[k] - W * j) * eW;
      }
    }
    this.armK = 1 - Math.exp(-dt * 13);
    this.plant(dt, mv, D);
    this.solve(c);
  }
  // Pins a planted foot to the floor in world space. While a foot is in its stance
  // phase it keeps the spot it landed on; the difference to the walk cycle fades out
  // during the next swing. Standing still, a foot that is left behind takes a step.
  plant(dt, mv, D) {
    const h = this.h,
      R = h.root,
      c = this.cur,
      k = this.k,
      sc = R.scale.x || 1,
      px = R.position.x,
      pz = R.position.z,
      yw = R.rotation.y,
      cy = Math.cos(yw),
      sy = Math.sin(yw),
      P = (this.pl ??= [0, 0.5].map(off => ({ off, on: 0, x: 0, z: 0, ox: 0, oz: 0, st: 0 })));
    const jump = Math.hypot(px - (this.px ?? px), pz - (this.pz ?? pz)) > 0.8;
    this.px = px;
    this.pz = pz;
    P.forEach((f, i) => {
      const n = i ? 'rf' : 'lf',
        air = this.y > 0.02 || this.sit || this.seated || jump || Math.abs(R.rotation.x) > 0.01,
        lx = c[n + 'x'] * k * sc,
        lz = c[n + 'z'] * k * sc,
        nx = px + lx * cy + lz * sy,
        nz = pz - lx * sy + lz * cy,
        moving = mv > 0.12,
        stance = !air && c[n + 'y'] < 0.045 && (!moving || (this.phase + f.off) % 1 < D);
      if (air) {
        f.on = f.st = 0;
        f.ox *= Math.exp(-dt * 20);
        f.oz *= Math.exp(-dt * 20);
        if (jump) f.ox = f.oz = 0;
      } else if (f.on) {
        f.ox = f.x - nx;
        f.oz = f.z - nz;
        const L = Math.hypot(f.ox, f.oz),
          other = P[1 - i];
        if (!stance || L > (moving ? lerp(0.17, 0.36, clamp(mv / 3)) : 0.13 + (other.st > 0 ? 0.1 : 0)) * sc) {
          f.on = 0;
          if (!moving) f.st = 1;
        }
      } else {
        const e = Math.exp(-dt * (moving ? 13 : 11));
        f.ox *= e;
        f.oz *= e;
        f.st = Math.max(0, f.st - dt * 3.6);
        if (stance && f.st <= 0 && (moving || Math.hypot(f.ox, f.oz) < 0.03)) {
          f.on = 1;
          f.x = nx + f.ox;
          f.z = nz + f.oz;
        }
      }
      f.lx = (f.ox * cy - f.oz * sy) / (k * sc);
      f.lz = (f.ox * sy + f.oz * cy) / (k * sc);
      f.ly = f.on || air ? 0 : Math.min(0.075, Math.hypot(f.ox, f.oz) * 0.5);
    });
  }
  solve(c) {
    const h = this.h,
      b = h.b,
      k = this.k,
      R = h.rest,
      idx = n => h.bones.indexOf(b[n]);
    b.hips.position.set(c.hx * k, h.standY * 0.985 + c.hy * k, c.hz * k + h.jp.hips.z * 0.4);
    b.hips.rotation.set(c.hrx, c.hry, c.hrz, 'YXZ');
    b.spine.rotation.set(c.sx * 0.5, c.sy * 0.45, c.sz * 0.5, 'YXZ');
    b.chest.rotation.set(c.sx * 0.5, c.sy * 0.55, c.sz * 0.5, 'YXZ');
    b.neck.rotation.set(c.nx * 0.4 - (c.sx + c.hrx) * 0.32, c.ny * 0.4 - c.sy * 0.3, 0, 'YXZ');
    b.head.rotation.set(c.nx * 0.6 - (c.sx + c.hrx) * 0.38, c.ny * 0.6 - c.sy * 0.4 - c.hry * 0.4, c.nz - c.sz * 0.5, 'YXZ');
    // root-space transforms of the trunk
    const qH = Q[0].copy(b.hips.quaternion),
      qS = Q[1].copy(qH).multiply(b.spine.quaternion),
      qC = Q[2].copy(qS).multiply(b.chest.quaternion),
      pC = V[0].copy(b.spine.position).applyQuaternion(qH).add(b.hips.position);
    pC.add(V[1].copy(b.chest.position).applyQuaternion(qS));
    for (const s of ['L', 'R']) {
      const l = s === 'L' ? 'l' : 'r',
        sg = s === 'L' ? 1 : -1,
        w = clamp(c['w' + l]);
      // shoulders ride up as the arm goes overhead
      const hiFK = clamp((Math.abs(c[l + 'ax']) + Math.abs(c[l + 'az']) - 1.3) / 1.6),
        hiIK = clamp((c[l + 'ty'] - 1.7) / 0.6),
        raise = lerp(hiFK, hiIK, w);
      b['clav' + s].rotation.set(0, 0, sg * (raise * 0.42 - 0.05), 'XYZ');
      const qK = Q[3].copy(qC).multiply(b['clav' + s].quaternion),
        oS = V[1]
          .copy(b['clav' + s].position)
          .applyQuaternion(qC)
          .add(pC);
      oS.add(V[2].copy(b['uarm' + s].position).applyQuaternion(qK));
      E.set(c[l + 'ax'], c[l + 'ay'], c[l + 'az'], 'XZY');
      const qU = Q[4].copy(qC).multiply(Q[5].setFromEuler(E));
      const qF = Q[6].setFromAxisAngle(V[3].set(1, 0, 0), -Math.max(0.06, c[l + 'e']));
      if (w > 0.001) {
        const tg = V[4].set(c[l + 'tx'] * k, c[l + 'ty'] * k, c[l + 'tz'] * k),
          po = c[l + 'po'],
          pole = V[5]
            .set(sg * lerp(0.75, 0.25, clamp(po)), -0.75 + (po < 0 ? 1.2 * -po : 0), po > 0 ? lerp(-0.55, 0.9, po) : -0.55)
            .applyQuaternion(qC);
        // Blend where the hand is, not how the bones are turned: two far-apart arm
        // rotations have no sensible halfway point, two hand positions do.
        const el = V[10].set(0, -h.len.ua, 0).applyQuaternion(qU),
          hf = V[11].set(0, -h.len.fa, 0).applyQuaternion(qF).applyQuaternion(qU).add(el);
        if (w < 0.999) {
          tg.sub(oS)
            .lerp(hf, 1 - w)
            .add(oS);
          pole.normalize().lerp(el.addScaledVector(hf, -el.dot(hf) / Math.max(1e-6, hf.lengthSq())).normalize(), 1 - w);
        }
        twoBone(oS, tg, h.len.ua, h.len.fa, pole, -1, Q[7], Q[8], ((this.el ??= {})[s] ??= { v: new T.Vector3() }), this.armK ?? 1);
        Q[8].premultiply(Q[9].copy(Q[7]).invert());
        const u = Math.min(1, w / 0.2);
        qU.slerp(Q[7], u);
        qF.slerp(Q[8], u);
      }
      b['uarm' + s].quaternion.copy(Q[9].copy(qK).invert().multiply(qU));
      const tw = c[l + 't'];
      b['farm' + s].quaternion.copy(qF).multiply(Q[9].setFromAxisAngle(DOWN, -tw * 0.5));
      b['hand' + s].rotation.set(-c[l + 'w'] * 1, 0, 0, 'XZY');
      b['hand' + s].quaternion.premultiply(Q[9].setFromAxisAngle(DOWN, -tw * 0.5));
      const cu = c[l + 'c'];
      b['fingA' + s].rotation.z += -sg * cu * 0.8 - b['fingA' + s].rotation.z;
      b['fingB' + s].rotation.z += -sg * cu - b['fingB' + s].rotation.z;
      // ---- legs
      const f = l + 'f',
        oT = V[6]
          .copy(b['thigh' + s].position)
          .applyQuaternion(qH)
          .add(b.hips.position),
        pt = c[f + 'p'],
        yw = c[f + 'w'] + c.hry * 0.5,
        lift = pt > 0 ? sin(Math.min(pt, 1.4)) * 0.17 : -sin(pt) * 0.05;
      const pl = this.pl[s === 'L' ? 0 : 1];
      const an = V[7].set(
          (c[f + 'x'] + pl.lx) * k,
          h.len.ankle + (c[f + 'y'] + pl.ly + lift) * k,
          (c[f + 'z'] + pl.lz) * k + (pt > 0 ? (1 - cos(pt)) * 0.12 * k : 0),
        ),
        kp = V[8].set(sg * (0.16 + c[l + 'k']) + sin(yw) * 0.6, 0.1, 1).applyAxisAngle(V[9].set(0, 1, 0), c.hry * 0.5);
      twoBone(oT, an, h.len.th, h.len.sh, kp, 1, Q[7], Q[8]);
      b['thigh' + s].quaternion.copy(Q[9].copy(qH).invert().multiply(Q[7]));
      b['shin' + s].quaternion.copy(Q[9].copy(Q[7]).invert().multiply(Q[8]));
      E.set(pt, yw, 0, 'YXZ');
      b['foot' + s].quaternion.copy(Q[9].copy(Q[8]).invert().multiply(Q[7].setFromEuler(E)));
      b['toe' + s].rotation.x = pt > 0 && c[f + 'y'] < 0.05 ? -pt * 0.75 : 0;
    }
  }
}
// Aims bone A (origin o, length a) and bone B (length b) at target t. bend=+1 for
// knees (joint pushed toward pole), -1 for elbows. Outputs root-space rotations.
const tb = Array.from({ length: 8 }, () => new T.Vector3());
function twoBone(o, t, a, b, pole, bend, qa, qb, mem, rate) {
  const d = tb[0].subVectors(t, o);
  let L = d.length();
  const mx = (a + b) * 0.999,
    mn = Math.abs(a - b) + 0.02;
  if (L < 1e-5) (d.set(0, -1, 0), (L = 1e-5));
  d.divideScalar(L);
  L = Math.min(mx, Math.max(mn, L));
  const pp = tb[1].copy(pole).addScaledVector(d, -pole.dot(d));
  if (mem) {
    // Elbows swing to a new side instead of flipping, most of all when the arm points
    // almost straight along the hint and the hint says very little.
    const w = Math.min(1, pp.length() * 1.3);
    pp.normalize();
    if (mem.on) pp.multiplyScalar(rate * w + 0.001).addScaledVector(mem.v, 1 - rate * w);
    pp.addScaledVector(d, -pp.dot(d));
    if (pp.lengthSq() < 1e-4) pp.copy(pole).addScaledVector(d, -pole.dot(d));
    mem.on = 1;
  }
  if (pp.lengthSq() < 1e-6) pp.set(0, 0, 1);
  pp.normalize();
  if (mem) mem.v.copy(pp);
  const ca = (a * a + L * L - b * b) / (2 * a * L),
    sa = Math.sqrt(Math.max(0, 1 - ca * ca)),
    j = tb[2]
      .copy(d)
      .multiplyScalar(a * ca)
      .addScaledVector(pp, a * sa),
    e = tb[3].copy(d).multiplyScalar(L);
  const s1 = tb[4].copy(j).normalize(),
    s2 = e.sub(j).normalize(),
    fz = pp.multiplyScalar(bend);
  basis(s1, fz, qa);
  basis(s2, fz, qb);
}
function basis(seg, fwd, q) {
  const y = tb[5].copy(seg).negate(),
    x = tb[6].crossVectors(y, fwd).normalize(),
    z = tb[7].crossVectors(x, y);
  M4.makeBasis(x, y, z);
  q.setFromRotationMatrix(M4);
}
