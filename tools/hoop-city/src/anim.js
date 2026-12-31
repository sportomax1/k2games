// Procedural animation. A pose is a flat set of channels (trunk angles, foot
// targets, arm angles or hand targets). Locomotion writes a base pose, the
// current action writes over it, channels are smoothed, then legs and arms are
// solved with two-bone IK so feet stay planted and hands stay on the ball.
import * as T from 'three';
import { TR, CH, DATA } from './mocap.js';

const KEYS = [
  'hx',
  'hy',
  'hz',
  'hrx',
  'hry',
  'hrz',
  'sx',
  'sy',
  'sz',
  'nx',
  'ny',
  'nz',
  'lfx',
  'lfy',
  'lfz',
  'lfp',
  'lfw',
  'rfx',
  'rfy',
  'rfz',
  'rfp',
  'rfw',
  'lk',
  'rk',
  'lax',
  'lay',
  'laz',
  'le',
  'lw',
  'lt',
  'lc',
  'rax',
  'ray',
  'raz',
  're',
  'rw',
  'rt',
  'rc',
  'ltx',
  'lty',
  'ltz',
  'wl',
  'rtx',
  'rty',
  'rtz',
  'wr',
  'lpo',
  'rpo',
  'cl',
  'cr',
];
// ---- captured movement (see bake/mocap.mjs)
const unpack = b => {
  const s = atob(b),
    u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return Float32Array.from(new Int16Array(u.buffer), v => v / 5000);
};
const GAIT = [DATA.gait.walk, DATA.gait.run].map(g => ({ t: unpack(g.t), f: unpack(g.f) }));
// Channel k of a stride at phase u, r of the way from the walk to the run.
const stride = (k, u, r) => {
  const x = (u - Math.floor(u)) * 32,
    i = Math.floor(x) % 32,
    f = x - Math.floor(x),
    o = TR.indexOf(k) * 32,
    [a, b] = GAIT.map(g => g.t[o + i] + (g.t[o + ((i + 1) % 32)] - g.t[o + i]) * f);
  return a + (b - a) * r;
};
// The foot: c 0 height, 1 roll, 2 how far through the step; air 1 while it swings.
const footAt = (air, u, c, r) => {
  const x = Math.min(15.999, Math.max(0, u * 16)),
    i = Math.floor(x),
    o = (air * 17 + i) * 3 + c,
    [a, b] = GAIT.map(g => g.f[o] + (g.f[o + 3] - g.f[o]) * (x - i));
  return a + (b - a) * r;
};
const CLIPS = Object.fromEntries(Object.entries(DATA.clip).map(([k, c]) => [k, { n: c.n, v: unpack(c.b) }]));
const captured = k => (p, t) => {
  const c = CLIPS[k],
    x = Math.min(c.n - 1.001, t * 15),
    i = Math.floor(x),
    f = x - i,
    w = ss(0, 0.2, t) * (1 - ss((c.n - 1) / 15 - 0.25, (c.n - 1) / 15, t));
  CH.forEach((n, j) => {
    const a = c.v[i * CH.length + j],
      v = a + (c.v[(i + 1) * CH.length + j] - a) * f;
    // Hands are aimed outright and faded by weight; everything else blends from the resting pose.
    p[n] = j < 21 ? lerp(p[n], v, w) : v;
  });
  p.wl = p.wr = w;
  p.lc = p.rc = 0.5;
};
const FAST = new Set(['lfx', 'lfy', 'lfz', 'lfp', 'rfx', 'rfy', 'rfz', 'rfp']);
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => {
  x = clamp((x - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const bump = (x, a, b, c, d) => ss(a, b, x) * (1 - ss(c, d, x));
const PI = Math.PI,
  sin = Math.sin,
  cos = Math.cos;
// Key-framed track: K(t, t0,v0, t1,v1, ...), smooth between keys.
const K = (t, ...k) => {
  if (t <= k[0]) return k[1];
  for (let i = 2; i < k.length; i += 2) if (t < k[i]) return lerp(k[i - 1], k[i + 1], ss(k[i - 2], k[i], t));
  return k[k.length - 1];
};

const blank = () => {
  const o = {};
  for (const k of KEYS) o[k] = 0;
  return o;
};
const hands2 = (p, a, x, y, z, w = 1, gap = 0.13) => {
  p.ltx = x + gap;
  p.lty = y - 0.05;
  p.ltz = z - 0.09;
  p.rtx = x - gap;
  p.rty = y - 0.05;
  p.rtz = z - 0.09;
  p.wl = p.wr = w;
  p.lw = p.rw = 0.1;
  p.lc = p.rc = 0.25;
  p.lt = 0.5;
  p.rt = -0.5;
  a.ball = [x, y, z];
};
const handR = (p, a, x, y, z, w = 1) => {
  p.rtx = x;
  p.rty = y - 0.2;
  p.rtz = z - 0.02;
  p.wr = w;
  p.rw = -0.5;
  p.rc = 0.3;
  a.ball = [x, y, z];
};
const handL = (p, a, x, y, z, w = 1) => {
  p.ltx = x;
  p.lty = y - 0.2;
  p.ltz = z - 0.02;
  p.wl = w;
  p.lw = -0.5;
  p.lc = 0.3;
  a.ball = [x, y, z];
};

// ---- action library: f(p, t, a, o) --  t seconds since start, o options -----
export const ACTIONS = {
  ready(p, t, a) {
    p.hy -= 0.1;
    p.sx += 0.22;
    p.hrx += 0.08;
    hands2(p, a, 0, 1.28, 0.42);
    p.lfx += 0.07;
    p.rfx -= 0.07;
  },
  hold(p, t, a, o) {
    const s = sin(t * 1.3) * 0.03,
      side = o.side || 1;
    p.hy -= 0.13;
    p.sx += 0.25;
    p.hrx += 0.1;
    hands2(p, a, -0.16 * side + s, 1.17, 0.36);
    p.lfx += 0.1;
    p.rfx -= 0.1;
  },
  triple(p, t, a) {
    p.hy -= 0.16;
    p.sx += 0.3;
    hands2(p, a, -0.2, 1.2, 0.3);
    p.lfz += 0.12;
    p.rfz -= 0.1;
    p.lfx += 0.08;
    p.rfx -= 0.08;
  },
  pumpfake(p, t, a) {
    const k = bump(t, 0, 0.16, 0.22, 0.5);
    p.hy -= 0.14 - 0.08 * k;
    p.sx += 0.22 - 0.2 * k;
    hands2(p, a, -0.1, lerp(1.2, 2.02, k), lerp(0.34, 0.2, k));
  },
  // o.c: charge 0..1 while held; o.r: seconds since release (<0 while charging)
  shoot(p, t, a, o) {
    const c = clamp(o.c ?? 0),
      r = o.r ?? -1,
      up = r >= 0 ? 1 : ss(0.25, 0.8, c),
      dip = bump(c, 0, 0.22, 0.4, 0.75),
      ext = r >= 0 ? ss(0, 0.09, r) : 0,
      fade = o.fade || 0;
    p.hy += -0.2 * dip - 0.1 * (1 - up) * ss(0, 0.2, c);
    p.sx += 0.24 * dip - 0.08 * up - 0.25 * fade;
    p.sy = lerp(0, 0.12, up);
    p.nx = -0.16 * up;
    const bx = lerp(-0.13, -0.12, up),
      by = lerp(1.12, 2.07, up),
      bz = lerp(0.34, 0.2, up);
    if (r < 0) {
      hands2(p, a, bx, by, bz, 1, lerp(0.13, 0.11, up));
      p.rtx = bx - lerp(0.13, 0.015, up);
      p.rty = by - lerp(0.05, 0.16, up);
      p.rtz = bz - lerp(0.09, 0.06, up);
      p.rw = lerp(0.1, -1, up);
      p.rpo = up;
    } else {
      const h = 1 - ss(0.55, 0.85, r);
      p.rtx = -0.14;
      p.rty = lerp(1.93, 2.36, ext);
      p.rtz = lerp(0.14, 0.34, ext);
      p.wr = h;
      p.rw = lerp(-1, 1.15, ext);
      p.rc = 0.25;
      p.rpo = 1;
      p.ltx = lerp(0.02, 0.12, ext);
      p.lty = lerp(2, 1.96, ext) - 0.3 * ss(0.2, 0.6, r);
      p.ltz = 0.24;
      p.wl = h;
      p.lc = 0.1;
      a.ball = [-0.13, 2.45, 0.42];
    }
    if (o.air) {
      p.lfy += 0.02;
      p.lfp = p.rfp = 0.55;
      p.lfz -= 0.05;
      p.rfz += 0.04;
      if (fade) {
        // Leaning away, the lead leg kicks out to keep the balance.
        p.rfz += 0.34 * fade;
        p.rfy += 0.2 * fade;
        p.rk += 0.1 * fade;
        p.hrx -= 0.16 * fade;
        p.lfz += 0.1 * fade;
      }
    } else if (r < 0) {
      // Feet set one, two under the shoulders on the way down into the shot.
      p.rfz += 0.07;
      p.lfx += 0.035;
      p.rfx -= 0.035;
    }
  },
  freethrow(p, t, a, o) {
    ACTIONS.shoot(p, t, a, { ...o, air: 0 });
    p.rfz += 0.06;
    if ((o.r ?? -1) >= 0) {
      const e = bump(o.r, 0, 0.1, 0.5, 0.8);
      p.lfp = p.rfp = 0.5 * e;
    }
  },
  // o.u: -1..0 taking the two steps, 0..1 in the air. o.style: see sim.js.
  layup(p, t, a, o) {
    const s = o.side || 1,
      st = o.style,
      g = (o.u ?? 0) < 0 ? 1 + o.u : 1,
      u = (o.u ?? 0) < 0 ? 0 : (o.u ?? clamp(t / 0.62));
    if (g < 1) {
      // The gather: ball secured in both hands and swung away from the defender.
      const w = st === 'euro' ? sin(g * PI * 2) * 0.3 : -0.2 * s;
      p.hy -= 0.1;
      p.sx += 0.22;
      p.sz += st === 'euro' ? -w * 0.5 : 0;
      p.sy += -w * 0.9;
      p.nx = -0.25;
      hands2(p, a, w, lerp(1.1, 1.3, g), 0.34);
      return;
    }
    const rev = st === 'reverse',
      flo = st === 'floater',
      pow = st === 'power';
    p.sx += (rev ? -0.22 * u : 0.1 - 0.12 * u) + (pow ? 0.08 : 0);
    p.hrz = -0.12 * s * u;
    p.nx = rev ? -0.6 * u : -0.35;
    let x = K(u, 0, -0.2, 0.35, -0.18, 0.75, -0.2, 1, -0.18) * s,
      y = K(u, 0, 1.15, 0.35, 1.55, 0.75, 2.5, 1, 2.55),
      z = K(u, 0, 0.35, 0.4, 0.3, 0.8, 0.42, 1, 0.4);
    if (rev) {
      // Under the ring and back up on the other side, over the head.
      x = K(u, 0, -0.2, 0.4, -0.05, 0.8, 0.16, 1, 0.16) * s;
      z = K(u, 0, 0.35, 0.4, 0.46, 0.8, 0.06, 1, -0.06);
      p.sy += 0.5 * s * u;
    }
    if (flo) {
      y = K(u, 0, 1.2, 0.4, 1.8, 0.75, 2.24, 1, 2.5);
      z = K(u, 0, 0.35, 0.5, 0.26, 1, 0.4);
    }
    if (u < (pow ? 0.8 : 0.38)) hands2(p, a, pow ? x * 0.4 : x, y, z);
    else if (s > 0) {
      handR(p, a, x, y, z);
      p.lax = pow ? -1.5 : -1.1;
      p.laz = 0.5;
      p.le = 1;
    } else {
      handL(p, a, x, y, z);
      p.rax = pow ? -1.5 : -1.1;
      p.raz = -0.5;
      p.re = 1;
    }
    const lead = s > 0 ? 'rf' : 'lf',
      tr = s > 0 ? 'lf' : 'rf',
      k = bump(u, 0.02, 0.4, 0.85, 1);
    if (pow || flo) {
      // Off two feet.
      p[lead + 'y'] += 0.2 * k;
      p[lead + 'p'] = p[tr + 'p'] = 0.75 * k;
      p[tr + 'y'] += 0.14 * k;
      p[lead + 'z'] -= 0.08 * k;
      p[tr + 'z'] -= 0.12 * k;
    } else {
      p[lead + 'y'] += 0.52 * k;
      p[lead + 'z'] += 0.3 * k;
      p[lead + 'p'] = 0.5 * k;
      p[tr + 'z'] -= 0.16 * k;
      p[tr + 'p'] = 0.85 * k;
    }
    if (u >= 1) {
      a.ball = [x, y, z];
      // Off the fingertips, or pushed up high for a floater.
      p[(s > 0 ? 'r' : 'l') + 'w'] = flo ? 1.1 : 0.7;
    }
  },
  dunk(p, t, a, o) {
    const u = clamp(t / 0.72),
      st = o.style,
      two = o.two || st === 'tomahawk' || st === 'reverse',
      hang = t > 0.72 ? 1 - ss(0.35, 0.6, t - 0.72) : 1;
    p.nx = -0.25;
    p.sx += K(u, 0, 0.2, 0.45, -0.28, 0.8, 0.1, 1, 0.42) * hang;
    let x = K(u, 0, -0.1, 0.4, -0.26, 0.8, -0.12, 1, -0.1),
      y = K(u, 0, 1.2, 0.42, 2.35, 0.72, 2.62, 1, 2.32),
      z = K(u, 0, 0.35, 0.42, -0.12, 0.75, 0.2, 1, 0.58);
    if (st === 'windmill') {
      x = K(u, 0, -0.1, 0.22, -0.38, 0.42, -0.5, 0.6, -0.42, 0.8, -0.16, 1, -0.1);
      y = K(u, 0, 1.2, 0.22, 1.35, 0.42, 0.92, 0.6, 1.85, 0.8, 2.66, 1, 2.32);
      z = K(u, 0, 0.35, 0.22, 0.42, 0.42, -0.3, 0.6, -0.46, 0.8, 0.12, 1, 0.58);
    }
    if (st === 'tomahawk') {
      y = K(u, 0, 1.2, 0.3, 2.2, 0.6, 2.12, 0.84, 2.64, 1, 2.3);
      z = K(u, 0, 0.35, 0.3, 0.05, 0.6, -0.36, 0.84, 0.14, 1, 0.6);
    }
    if (st === 'legs') {
      x = K(u, 0, -0.15, 0.28, -0.2, 0.46, 0.1, 0.62, 0.42, 0.84, 0.16, 1, 0.1);
      y = K(u, 0, 1.2, 0.28, 1.1, 0.46, 0.74, 0.62, 1.5, 0.84, 2.64, 1, 2.32);
      z = K(u, 0, 0.35, 0.28, 0.42, 0.46, 0.3, 0.62, 0.3, 0.84, 0.22, 1, 0.58);
    }
    if (st === 'cradle') {
      // Cupped against the forearm and rocked down past the hip, then up and over.
      x = K(u, 0, -0.1, 0.25, -0.3, 0.5, -0.44, 0.7, -0.34, 1, -0.1);
      y = K(u, 0, 1.2, 0.25, 1.72, 0.5, 1.02, 0.7, 2.0, 0.86, 2.66, 1, 2.32);
      z = K(u, 0, 0.35, 0.25, 0.3, 0.5, -0.12, 0.7, 0.02, 1, 0.58);
    }
    if (st === '360') {
      x = K(u, 0, -0.1, 0.35, -0.24, 0.7, -0.3, 1, -0.1);
      y = K(u, 0, 1.2, 0.35, 1.3, 0.62, 2.0, 0.84, 2.66, 1, 2.32);
      z = K(u, 0, 0.35, 0.35, 0.36, 0.7, 0.1, 1, 0.58);
    }
    if (st === 'reverse') {
      // Back to the basket: both hands over and behind the head.
      y = K(u, 0, 1.2, 0.4, 1.7, 0.78, 2.6, 1, 2.42);
      z = K(u, 0, 0.35, 0.4, 0.4, 0.78, 0.02, 1, -0.42);
      p.nx = -0.7 * ss(0.4, 0.9, u) * hang;
      p.sx -= 0.5 * ss(0.5, 1, u) * hang;
    }
    if (two || u < 0.2) {
      hands2(p, a, two ? 0 : x, y, z);
    } else if (st === 'legs' && u > 0.46) {
      handL(p, a, x, y, z);
      p.rax = -1.4;
      p.raz = -0.8;
      p.re = 0.6;
    } else {
      handR(p, a, x, y, z);
      p.lax = -1.9;
      p.laz = 0.7;
      p.le = 0.7;
    }
    p.wr *= hang;
    if (two || st === 'legs') p.wl *= hang;
    if (u >= 1 && st === 'reverse') p.lw = p.rw = -0.9;
    else if (u >= 1 && st !== 'legs') {
      p.rw = 0.9;
      p.rtz = 0.5;
      p.rty = 2.3;
    }
    const k = bump(u, 0.1, 0.5, 1.2, 1.4) * hang;
    p.rfy += 0.42 * k;
    p.rfz -= 0.2 * k;
    p.lfy += 0.5 * k;
    p.lfz += 0.16 * k;
    p.lk = 0.4 * k;
    p.rk = 0.4 * k;
    p.rfp = 0.9 * k;
    p.lfp = 0.5 * k;
    if (st === 'legs') {
      const g = bump(u, 0.16, 0.4, 0.54, 0.76);
      p.lfy += 0.42 * g;
      p.lfz += 0.34 * g;
      p.lk += 0.3 * g;
      p.sx += 0.3 * g;
    }
  },
  hook(p, t, a) {
    const u = clamp(t / 0.5);
    p.sy = -0.9 * u;
    p.hry = -0.5 * u;
    p.nx = -0.2;
    const y = K(u, 0, 1.3, 1, 2.55),
      x = K(u, 0, -0.1, 0.5, -0.55, 1, -0.2);
    if (u < 0.3) hands2(p, a, x, y, 0.3);
    else {
      handR(p, a, x, y, 0.15);
      p.lax = -1.2;
      p.laz = 0.6;
      p.le = 1.4;
    }
  },
  // ---- trick shots. o.c: 0..1 winding up; o.r: seconds since the ball left
  behindback(p, t, a, o) {
    const c = clamp(o.c ?? 0),
      r = o.r ?? -1,
      u = r >= 0 ? 1 : ss(0.1, 0.8, c),
      f = r >= 0 ? ss(0, 0.12, r) : 0,
      h = 1 - ss(0.5, 0.8, Math.max(0, r));
    p.hy -= 0.14 - 0.1 * f;
    p.sx += 0.2 - 0.12 * f;
    // The chest opens to the ball side, then whips back round.
    p.sy = lerp(-0.7 * bump(u, 0, 0.45, 0.6, 1), 0.45, f) * h;
    p.nx = -0.2;
    const x = K(u, 0, -0.2, 0.4, -0.42, 0.75, -0.12, 1, 0.16),
      y = K(u, 0, 1.12, 0.4, 0.98, 1, 1.06),
      z = K(u, 0, 0.32, 0.4, -0.05, 0.7, -0.27, 1, -0.24);
    if (r < 0 && u < 0.16) hands2(p, a, x, y, z);
    else {
      p.rtx = lerp(x - 0.05, 0.14, f);
      p.rty = lerp(y - 0.04, 1.3, f);
      p.rtz = lerp(z + 0.02, -0.2, f);
      p.wr = h;
      p.rt = 1.2;
      p.rc = 0.35;
      p.lax = -0.5 - 0.5 * f;
      p.laz = 0.75;
      p.le = 0.5;
      a.ball = [lerp(x, 0.34, f), lerp(y, 1.5, f), lerp(z, -0.05, f)];
    }
    p.lfz += 0.12;
    p.rfz -= 0.1;
  },
  overhead(p, t, a, o) {
    const c = clamp(o.c ?? 0),
      r = o.r ?? -1,
      u = r >= 0 ? 1 : c,
      dip = bump(c, 0, 0.3, 0.42, 0.72) * (r < 0),
      f = r >= 0 ? ss(0, 0.14, r) : 0,
      h = 1 - ss(0.55, 0.9, Math.max(0, r)),
      up = ss(0.4, 0.82, u);
    p.hy -= 0.3 * dip;
    p.sx += 0.5 * dip - 0.3 * up * h;
    p.nx = -0.55 * up * h;
    hands2(p, a, 0, lerp(lerp(1.1, 0.72, dip), 2.12, up), lerp(0.36, -0.02, up) - 0.26 * f, h);
    p.lfp = p.rfp = 0.4 * up * h;
  },
  granny(p, t, a, o) {
    const c = clamp(o.c ?? 0),
      r = o.r ?? -1,
      dip = r >= 0 ? 0 : bump(c, 0, 0.42, 0.5, 0.82),
      up = r >= 0 ? 1 : ss(0.5, 0.85, c),
      f = r >= 0 ? ss(0, 0.16, r) : 0,
      h = 1 - ss(0.6, 0.95, Math.max(0, r));
    p.hy -= 0.34 * dip;
    p.sx += 0.55 * dip - 0.06 * up;
    p.nx = -0.2 * dip - 0.12 * up;
    p.lk = p.rk = 0.5 * dip;
    p.lfx += 0.12;
    p.rfx -= 0.12;
    hands2(p, a, 0, lerp(lerp(1.05, 0.5, dip), 1.55, up) + 0.45 * f, lerp(lerp(0.38, 0.2, dip), 0.55, up), h);
  },
  floorshot(p, t, a, o) {
    const c = clamp(o.c ?? 0),
      r = o.r ?? -1,
      u = r >= 0 ? 1 : ss(0.15, 0.7, c),
      f = r >= 0 ? ss(0, 0.12, r) : 0,
      h = 1 - ss(0.45, 0.75, Math.max(0, r));
    p.hy -= 0.06 + 0.16 * f * h;
    p.sx += 0.1 + 0.4 * f * h - 0.1 * u * (1 - f);
    hands2(p, a, 0, lerp(lerp(1.2, 1.85, u), 0.95, f), lerp(lerp(0.36, 0.25, u), 0.62, f), h);
  },
  chairshot(p, t, a, o) {
    ACTIONS.shoot(p, t, a, { ...o, air: 0, fade: 0 });
    a.sit = 1;
    p.hy = 0;
    p.lfp = p.rfp = 0;
    p.lty -= 0.44;
    p.rty -= 0.44;
    if (a.ball) a.ball[1] -= 0.44;
  },
  dropkick(p, t, a, o) {
    const c = clamp(o.c ?? 0),
      r = o.r ?? -1,
      dn = r >= 0 ? 1 : ss(0.45, 0.85, c),
      wind = r >= 0 ? 0 : bump(c, 0.2, 0.55, 0.62, 0.95),
      f = r >= 0 ? ss(0, 0.13, r) * (1 - ss(0.45, 0.85, r)) : 0;
    if (r < 0) hands2(p, a, -0.1, lerp(1.1, 0.62, dn), lerp(0.42, 0.55, dn), 1 - ss(0.3, 0.8, dn));
    p.sx += 0.18 * dn - 0.4 * f;
    p.rfz -= 0.42 * wind;
    p.rfy += 0.22 * wind + 0.95 * f;
    p.rfz += 0.75 * f;
    p.rfp = 0.5 * wind + 0.4 * f;
    p.lax = 0.3 * f;
    p.laz = 0.8 * dn;
    p.raz = -0.8 * dn;
    p.le = p.re = 0.35;
  },
  // Both arms out, small steps under a load on the head. o.k: which way it is going, -1..1
  balance(p, t, a, o) {
    const k = o.k || 0,
      s = sin(t * 3.1) * 0.04;
    p.hrz = -0.1 * k;
    p.sz = 0.16 * k;
    p.hy -= 0.05 + Math.abs(k) * 0.07;
    p.laz = 1.35 + 0.35 * k + s;
    p.raz = -1.35 + 0.35 * k + s;
    p.le = p.re = 0.2;
    p.lfx += 0.06;
    p.rfx -= 0.06;
    // On one leg, for the brave.
    if (o.leg) {
      const u = ss(0, 0.4, o.leg);
      p.rfy += 0.42 * u;
      p.rfz -= 0.12 * u;
      p.rfp = 0.5 * u;
      p.rk = 0.6 * u;
    }
  },
  pass(p, t, a, o) {
    const e = ss(0.05, 0.17, t),
      b = ss(0.3, 0.55, t);
    p.sx += 0.1 + 0.14 * e * (1 - b);
    p.hy -= 0.08;
    p.lfz += 0.16 * e * (1 - b);
    if (o.kind === 'overhead') {
      hands2(p, a, 0, lerp(2.15, 2.05, e), lerp(-0.02, 0.5, e), 1 - b);
    } else if (o.kind === 'bounce') hands2(p, a, 0, lerp(1.25, 1.0, e), lerp(0.3, 0.72, e), 1 - b);
    else hands2(p, a, 0, lerp(1.38, 1.45, e), lerp(0.28, 0.74, e), 1 - b);
    p.lw = p.rw = lerp(0, 0.7, e);
    p.lt = lerp(0.5, -1, e);
    p.rt = -p.lt;
  },
  catch(p, t, a) {
    const e = ss(0, 0.18, t);
    p.hy -= 0.08;
    p.sx += 0.15;
    hands2(p, a, 0, lerp(1.42, 1.3, e), lerp(0.6, 0.36, e));
  },
  call4ball(p, t) {
    p.hy -= 0.08;
    p.sx += 0.12;
    p.ltx = 0.16;
    p.lty = 1.5;
    p.ltz = 0.42;
    p.rtx = -0.16;
    p.rty = 1.5;
    p.rtz = 0.42;
    p.wl = p.wr = 0.85;
    p.lw = p.rw = -0.7;
    p.lt = -0.9;
    p.rt = 0.9;
  },
  guard(p, t, a, o) {
    const w = sin(t * 5.2) * 0.05;
    p.hy -= 0.2;
    p.sx += 0.3;
    p.hrx += 0.14;
    p.nx = -0.25;
    p.lfx += 0.16;
    p.rfx -= 0.16;
    if (!o.tight) {
      p.lax = -0.62 + w;
      p.laz = 0.95;
      p.le = 0.75;
      p.rax = -0.62 - w;
      p.raz = -0.95;
      p.re = 0.75;
      p.lt = p.rt = 0;
    } else {
      p.lax = -1.25 + w * 2;
      p.laz = 0.5;
      p.le = 0.7;
      p.rax = -0.8 - w;
      p.raz = -1;
      p.re = 0.5;
    }
    p.lw = p.rw = -0.4;
  },
  contest(p, t, a, o) {
    const s = o.side || 1,
      k = bump(t, 0, 0.12, 0.4, 0.65),
      A = s > 0 ? 'r' : 'l',
      B = s > 0 ? 'l' : 'r';
    p.nx = -0.2;
    p.sx -= 0.05 * k;
    p[A + 'tx'] = -0.2 * s;
    p[A + 'ty'] = 2.35;
    p[A + 'tz'] = 0.4;
    p['w' + A] = k;
    p[A + 'c'] = 0;
    p[B + 'ax'] = -0.8;
    p[B + 'az'] = (s > 0 ? 1 : -1) * 0.9;
    p[B + 'e'] = 0.6;
  },
  block(p, t, a, o) {
    const k = bump(t, 0, 0.16, 0.42, 0.8),
      sw = ss(0.2, 0.34, t);
    p.nx = -0.35;
    p.sx += lerp(-0.18, 0.25, sw) * k;
    p.rtx = lerp(-0.24, 0.0, sw);
    p.rty = 2.42;
    p.rtz = lerp(0.05, 0.55, sw);
    p.wr = k;
    p.rw = lerp(-0.6, 0.8, sw);
    p.lax = -2.1 * k;
    p.laz = 0.5;
    p.le = 0.5;
    p.lfp = p.rfp = 0.7 * k;
    p.rfz -= 0.15 * k;
    p.rfy += 0.1 * k;
  },
  steal(p, t, a, o) {
    const s = o.side || 1,
      k = bump(t, 0, 0.1, 0.2, 0.45),
      A = s > 0 ? 'r' : 'l';
    p.hy -= 0.2;
    p.sx += 0.42 * k + 0.1;
    p.sy = 0.35 * s * k;
    p[A + 'tx'] = -0.05 * s;
    p[A + 'ty'] = 1.0;
    p[A + 'tz'] = 0.85;
    p['w' + A] = k;
    p[A + 'fz'] += 0.3 * k;
  },
  rebound(p, t, a, o) {
    const k = ss(0, 0.15, t),
      d = ss(0.42, 0.75, t);
    p.nx = -0.45 * (1 - d);
    hands2(p, a, 0, lerp(2.45, 1.45, d), lerp(0.2, 0.32, d), k);
    p.lfp = p.rfp = 0.6 * (1 - d);
    p.lk = p.rk = 0.3;
    p.lfx += 0.1;
    p.rfx -= 0.1;
  },
  boxout(p, t) {
    p.hy -= 0.2;
    p.sx += 0.3;
    p.lax = -0.2;
    p.laz = 1.15;
    p.le = 0.9;
    p.rax = -0.2;
    p.raz = -1.15;
    p.re = 0.9;
    p.lfx += 0.2;
    p.rfx -= 0.2;
  },
  screen(p, t) {
    p.hy -= 0.08;
    p.lfx += 0.18;
    p.rfx -= 0.18;
    p.ltx = -0.05;
    p.lty = 1.18;
    p.ltz = 0.22;
    p.rtx = 0.05;
    p.rty = 1.16;
    p.rtz = 0.27;
    p.wl = p.wr = 1;
  },
  stumble(p, t) {
    const k = bump(t, 0, 0.12, 0.35, 0.9);
    p.sx -= 0.5 * k;
    p.hrx -= 0.22 * k;
    p.hy -= 0.18 * k;
    p.hz -= 0.15 * k;
    p.lax = -1.2 * k;
    p.laz = 1 * k;
    p.rax = -1 * k;
    p.raz = -1.1 * k;
    p.rfz -= 0.4 * k;
  },
  fall(p, t) {
    const k = bump(t, 0, 0.4, 1.4, 2.3);
    p.hy -= 0.82 * k;
    p.hrx -= 0.75 * k;
    p.sx += 0.3 * k;
    p.hz -= 0.25 * k;
    p.lax = 0.6 * k;
    p.laz = 0.5 * k;
    p.rax = 0.6 * k;
    p.raz = -0.5 * k;
    p.le = p.re = 0.3;
    p.lfz += 0.55 * k;
    p.rfz += 0.4 * k;
  },
  jumpball(p, t) {
    const k = bump(t, 0.0, 0.3, 0.9, 1.4);
    p.rtx = -0.1;
    p.rty = 2.48;
    p.rtz = 0.22;
    p.wr = k;
    p.nx = -0.5 * k;
    p.lfp = p.rfp = 0.7 * k;
    p.lax = 0.4 * k;
  },
  // reactions
  fistpump(p, t) {
    const k = bump(t, 0, 0.15, 0.9, 1.3),
      j = Math.abs(sin(t * 7)) * k;
    p.hy -= 0.1 * k;
    p.sx += 0.15 * k - 0.1 * j;
    p.rax = -1.0 * k - 0.3 * j;
    p.re = 2.1 * k;
    p.rc = 1.3;
    p.lc = 1.2;
    p.lax = -0.5 * k;
    p.le = 1.7 * k;
    p.raz = -0.25;
  },
  flex(p, t) {
    const k = bump(t, 0, 0.25, 1.5, 1.9);
    p.sx -= 0.12 * k;
    p.nx = -0.1 * k;
    for (const [s, q] of [
      ['l', 1],
      ['r', -1],
    ]) {
      p[s + 'ax'] = -0.25 * k;
      p[s + 'az'] = q * 1.35 * k;
      p[s + 'e'] = 2.2 * k;
      p[s + 't'] = -q * 1.5 * k;
      p[s + 'c'] = 1.4;
    }
  },
  threes(p, t) {
    const k = bump(t, 0, 0.2, 1.5, 1.9);
    p.rtx = -0.42;
    p.rty = 2.1;
    p.rtz = 0.25;
    p.wr = k;
    p.rc = 0.15;
    p.nx = -0.12 * k;
    p.sy = -0.15 * k;
  },
  shush(p, t) {
    const k = bump(t, 0, 0.2, 1.1, 1.5);
    p.rtx = -0.02;
    p.rty = 1.78;
    p.rtz = 0.27;
    p.wr = k;
    p.rc = 0.5;
  },
  chest(p, t) {
    const b = Math.max(0, sin(t * 10)) * bump(t, 0, 0.1, 1, 1.3);
    p.rtx = 0.03;
    p.rty = 1.52;
    p.rtz = 0.24 + 0.12 * b;
    p.wr = bump(t, 0, 0.15, 1, 1.4);
    p.rc = 1.3;
  },
  handsup(p, t) {
    const k = ss(0, 0.3, t),
      w = sin(t * 5) * 0.1;
    p.lax = -2.9 * k;
    p.laz = (0.35 + w) * k;
    p.rax = -2.9 * k;
    p.raz = (-0.35 + w) * k;
    p.le = p.re = 0.2;
    p.nx = -0.2 * k;
  },
  capjoy: captured('capjoy'),
  jumpjoy(p, t) {
    ACTIONS.handsup(p, t);
    const j = Math.abs(sin(t * 6.5));
    a_jump(p, j * 0.28);
    p.rc = p.lc = 1.2;
  },
  clap(p, t) {
    const c = Math.abs(sin(t * 8));
    p.ltx = 0.035 + 0.13 * c;
    p.rtx = -0.035 - 0.13 * c;
    p.lty = p.rty = 1.45;
    p.ltz = p.rtz = 0.36;
    p.wl = p.wr = 1;
    p.lt = 0.2;
    p.rt = -0.2;
    p.lw = p.rw = -0.25;
  },
  highfive(p, t, a, o) {
    const k = bump(t, 0, 0.2, 0.4, 0.7);
    p.rtx = -0.2;
    p.rty = 2.0;
    p.rtz = lerp(0.2, 0.5, k);
    p.wr = k;
    p.rw = -0.3;
  },
  dejected(p, t) {
    const k = ss(0, 0.5, t);
    p.sx += 0.25 * k;
    p.nx = 0.4 * k;
    p.ltx = 0.03;
    p.lty = 2.03;
    p.ltz = 0.12;
    p.rtx = -0.03;
    p.rty = 2.03;
    p.rtz = 0.12;
    p.wl = p.wr = k * 0.95;
    p.lpo = p.rpo = -0.6;
  },
  hips(p, t) {
    p.lax = 0.35;
    p.laz = 0.95;
    p.le = 1.75;
    p.lt = 1.2;
    p.rax = 0.35;
    p.raz = -0.95;
    p.re = 1.75;
    p.rt = -1.2;
    p.sz += sin(t * 0.8) * 0.03;
  },
  fold(p) {
    p.ltx = -0.14;
    p.lty = 1.43;
    p.ltz = 0.27;
    p.rtx = 0.14;
    p.rty = 1.36;
    p.rtz = 0.24;
    p.wl = p.wr = 1;
    p.lt = 1;
    p.rt = -1;
    p.lc = p.rc = 0.4;
  },
  wave(p, t) {
    const k = ss(0, 0.25, t);
    p.rax = -0.3 * k;
    p.raz = -2.45 * k;
    p.re = 0.35 + 0.35 * sin(t * 8);
    p.rt = 1.2 * k;
    p.rc = 0;
  },
  point(p, t, a, o) {
    const k = bump(t, 0, 0.18, o.hold ?? 0.9, (o.hold ?? 0.9) + 0.3);
    p.rtx = -0.25;
    p.rty = 1.72;
    p.rtz = 0.72;
    p.wr = k;
    p.rc = 0.7;
    p.sy = 0.2 * k;
  },
  talk(p, t) {
    const s = sin(t * 2.3),
      c = sin(t * 3.1 + 1);
    p.ltx = 0.24 + 0.06 * s;
    p.lty = 1.24 + 0.1 * c;
    p.ltz = 0.36;
    p.rtx = -0.24 + 0.05 * c;
    p.rty = 1.28 + 0.13 * s;
    p.rtz = 0.38;
    p.wl = p.wr = 0.9;
    p.lt = -0.7;
    p.rt = 0.7;
    p.nx = 0.06 * sin(t * 4);
    p.ny = 0.12 * sin(t * 1.1);
    p.lc = p.rc = 0.2;
  },
  yell(p, t) {
    p.sx += 0.16;
    p.ltx = 0.09;
    p.lty = 1.9;
    p.ltz = 0.27;
    p.rtx = -0.09;
    p.rty = 1.9;
    p.rtz = 0.27;
    p.wl = p.wr = ss(0, 0.2, t);
    p.lt = -0.8;
    p.rt = 0.8;
    p.nx = -0.12;
  },
  board(p, t) {
    p.sx += 0.32;
    p.hy -= 0.3;
    p.ltx = 0.2;
    p.lty = 1.15;
    p.ltz = 0.32;
    p.wl = 1;
    p.lt = -1;
    p.rtx = -0.06 + 0.1 * sin(t * 3);
    p.rty = 1.27 + 0.05 * cos(t * 4);
    p.rtz = 0.42;
    p.wr = 1;
    p.rc = 0.8;
    p.nx = 0.32;
  },
  mic(p, t, a, o) {
    p.rtx = -0.04;
    p.rty = 1.76;
    p.rtz = 0.27;
    p.wr = 1;
    p.rc = 1.1;
    p.nx = 0.05 * sin(t * 5);
    if (o.gest) {
      p.ltx = 0.3 + 0.08 * sin(t * 1.7);
      p.lty = 1.35 + 0.12 * sin(t * 2.3);
      p.ltz = 0.42;
      p.wl = 1;
      p.lt = -0.6;
    }
  },
  sit(p, t, a, o) {
    a.sit = 1;
    p.sx += 0.1 + sin(t * 0.7 + (o.ph || 0)) * 0.02;
    const m = o.mood || 0;
    if (m > 0) ACTIONS.clap(p, t + (o.ph || 0));
    else {
      p.ltx = 0.17;
      p.lty = a.seatY + 0.17;
      p.ltz = 0.33;
      p.rtx = -0.17;
      p.rty = a.seatY + 0.17;
      p.rtz = 0.33;
      p.wl = p.wr = 1;
      p.lt = 0.4;
      p.rt = -0.4;
    }
  },
  desk(p, t, a, o) {
    a.sit = 1;
    p.sx += 0.12;
    const k = sin(t * 9) * 0.02;
    p.ltx = 0.15;
    p.lty = 0.98 + k;
    p.ltz = 0.5;
    p.rtx = -0.15;
    p.rty = 0.98 - k;
    p.rtz = 0.5;
    p.wl = p.wr = 1;
    p.nx = 0.1;
  },
  console(p, t, a, o) {
    p.sx += 0.18;
    const k = sin(t * 3);
    p.ltx = 0.24;
    p.lty = 1.12;
    p.ltz = 0.52;
    p.rtx = -0.2 + 0.08 * k;
    p.rty = 1.12 + 0.03 * Math.abs(sin(t * 8));
    p.rtz = 0.54;
    p.wl = p.wr = 1;
    p.lt = -1.1;
    p.rt = 1.1;
    p.hy += -0.015 + 0.02 * sin((t * 4 * PI) / 2);
    p.nx = 0.16;
  },
  serve(p, t) {
    const k = bump(t, 0, 0.25, 0.7, 1);
    p.sx += 0.15 * k;
    p.ltx = 0.15;
    p.lty = 1.22;
    p.ltz = 0.32 + 0.4 * k;
    p.rtx = -0.15;
    p.rty = 1.22;
    p.rtz = 0.32 + 0.4 * k;
    p.wl = p.wr = Math.max(0.4, k);
    p.lt = -1;
    p.rt = 1;
  },
  carry(p) {
    p.ltx = 0.2;
    p.lty = 1.2;
    p.ltz = 0.36;
    p.rtx = -0.2;
    p.rty = 1.2;
    p.rtz = 0.36;
    p.wl = p.wr = 1;
    p.lt = -0.9;
    p.rt = 0.9;
  },
  lens(p) {
    hands2(p, {}, 0.02, 1.86, 0.36, 1, 0.1);
    p.lc = p.rc = 0.9;
    p.lt = 1.2;
    p.rt = -1.2;
    p.nx = -0.02;
  },
  drink(p, t) {
    const k = bump(t % 4, 0.3, 0.8, 1.7, 2.2);
    p.rtx = lerp(-0.24, -0.05, k);
    p.rty = lerp(1.2, 1.76, k);
    p.rtz = lerp(0.32, 0.24, k);
    p.wr = 1;
    p.rc = 1;
    p.nx = -0.2 * k;
  },
  phone(p, t) {
    p.rtx = -0.08;
    p.rty = 1.42;
    p.rtz = 0.33;
    p.wr = 1;
    p.rc = 0.8;
    p.nx = 0.4;
  },
  ticket(p, t) {
    const k = ss(0, 0.3, t);
    p.rtx = -0.12;
    p.rty = 1.35;
    p.rtz = 0.3 + 0.28 * k;
    p.wr = 1;
    p.rc = 0.7;
  },
  armsout(p, t) {
    const k = ss(0, 0.4, t);
    p.laz = 1.5 * k;
    p.raz = -1.5 * k;
    p.lfx += 0.13 * k;
    p.rfx -= 0.13 * k;
    p.le = p.re = 0.08;
    p.lc = p.rc = 0;
  },
  broom(p, t) {
    const k = sin(t * 3.2);
    p.sx += 0.22;
    p.hry = 0.3;
    p.ltx = 0.12 + 0.08 * k;
    p.lty = 1.42;
    p.ltz = 0.32;
    p.rtx = -0.06 + 0.14 * k;
    p.rty = 1.02;
    p.rtz = 0.36;
    p.wl = p.wr = 1;
    p.lc = p.rc = 1.2;
  },
  crouchwork(p, t) {
    p.hy -= 0.5;
    p.sx += 0.5;
    p.lfz += 0.2;
    p.rfz -= 0.18;
    p.rfp = 0.6;
    const k = sin(t * 7) * 0.05;
    p.ltx = 0.14;
    p.lty = 0.72 + k;
    p.ltz = 0.5;
    p.rtx = -0.14;
    p.rty = 0.72 - k;
    p.rtz = 0.5;
    p.wl = p.wr = 1;
  },
  wand(p, t) {
    const k = sin(t * 3);
    p.rtx = -0.15;
    p.rty = 1.25 + 0.35 * k;
    p.rtz = 0.55;
    p.wr = 1;
    p.rc = 1.2;
    p.lax = -0.3;
    p.le = 0.4;
  },
  // traffic control: o.dir = 'stop' | 'go' | 'left' | 'right'
  traffic(p, t, a, o) {
    if (o.dir === 'stop') {
      p.rtx = -0.15;
      p.rty = 1.8;
      p.rtz = 0.66;
      p.wr = 1;
      p.rw = -1.1;
      p.lax = 0;
    } else if (o.dir === 'left') {
      p.laz = 1.5;
      p.le = 0.05;
      p.rtx = 0.1 + 0.35 * sin(t * 5);
      p.rty = 1.62;
      p.rtz = 0.4;
      p.wr = 1;
    } else {
      p.raz = -1.5;
      p.re = 0.05;
      p.ltx = -0.1 + 0.35 * sin(t * 5);
      p.lty = 1.62;
      p.ltz = 0.4;
      p.wl = 1;
    }
  },
  cannon(p, t) {
    const k = t < 0.12 ? -t : -0.12 * (1 - ss(0.12, 0.5, t));
    p.lfz += 0.16;
    p.rfz -= 0.16;
    p.ltx = 0.1;
    p.lty = 1.62;
    p.ltz = 0.62 + k;
    p.rtx = -0.17;
    p.rty = 1.5;
    p.rtz = 0.28 + k;
    p.wl = p.wr = 1;
    p.lc = p.rc = 1;
    p.sy = 0.3;
    p.sx -= 0.1 - k;
  },
  throwT(p, t) {
    const u = clamp(t / 0.5);
    p.sy = lerp(-0.5, 0.5, ss(0.3, 0.7, u));
    p.rtx = -0.28;
    p.rty = K(u, 0, 1.5, 0.4, 2.1, 1, 1.8);
    p.rtz = K(u, 0, 0.1, 0.4, -0.25, 1, 0.6);
    p.wr = 1;
  },
  // referee signals
  refIdle(p, t) {
    p.lax = 0.22;
    p.laz = 0.2;
    p.rax = 0.22;
    p.raz = -0.2;
    p.le = p.re = 0.3;
  },
  whistle(p, t) {
    p.rax = -0.2;
    p.raz = -2.85;
    p.re = 0.05;
    p.rc = 1.4;
    p.ltx = 0.02;
    p.lty = 1.82;
    p.ltz = 0.24;
    p.wl = 1;
  },
  foulcall(p, t) {
    ACTIONS.whistle(p, t);
    if (t > 0.7) {
      p.raz = -0.4;
      p.rax = -0.4;
      p.re = 1.8;
      p.wl = 0;
      p.lax = -0.5;
      p.le = 1.7;
      p.lt = -0.8;
      p.rtx = -0.05;
      p.rty = 1.42;
      p.rtz = 0.32;
      p.wr = 1;
    }
  },
  travelcall(p, t) {
    p.lax = -1.1;
    p.rax = -1.1;
    p.le = p.re = 1.25;
    const c = t * 9;
    p.ltx = 0.1;
    p.lty = 1.42 + 0.1 * sin(c);
    p.ltz = 0.36 + 0.1 * cos(c);
    p.rtx = -0.1;
    p.rty = 1.42 - 0.1 * sin(c);
    p.rtz = 0.36 - 0.1 * cos(c);
    p.wl = p.wr = 1;
    p.lc = p.rc = 1.3;
  },
  threeAtt(p) {
    p.rax = -0.15;
    p.raz = -2.6;
    p.re = 0.1;
    p.rc = 0.15;
  },
  threeGood(p) {
    p.lax = -0.1;
    p.laz = 2.8;
    p.rax = -0.1;
    p.raz = -2.8;
    p.le = p.re = 0.08;
  },
  pointdir(p, t, a, o) {
    const s = o.side || 1;
    if (s > 0) {
      p.laz = 1.55;
      p.le = 0;
      p.lc = 0.4;
    } else {
      p.raz = -1.55;
      p.re = 0;
      p.rc = 0.4;
    }
    p.ny = s * 0.8;
  },
  noscore(p, t) {
    const k = sin(t * 7);
    p.lax = p.rax = -1;
    p.laz = 0.15 - 0.55 * k;
    p.raz = -0.15 + 0.55 * k;
    p.le = p.re = 0.1;
    p.lt = -1.4;
    p.rt = 1.4;
  },
  timeoutT(p) {
    p.ltx = 0.0;
    p.lty = 1.62;
    p.ltz = 0.36;
    p.rtx = -0.02;
    p.rty = 1.5;
    p.rtz = 0.36;
    p.wl = p.wr = 1;
    p.lt = -1.5;
  },
  tossup(p, t, a) {
    const k = bump(t, 0, 0.25, 0.5, 1.1);
    handR(p, a, -0.05, lerp(1.45, 2.4, k), 0.42);
    p.lax = 0.4;
    p.hy -= 0.08 * (1 - k);
  },
  // dances, 8 counts at ~2 beats/s; o.b is the beat clock
  // ---- cheer squad. o.b = beat
  vee(p, t, a, o) {
    const b = (o.b ?? t * 2) * PI,
      c = Math.abs(sin(b));
    p.lax = p.rax = -0.25;
    p.laz = 2.35 + 0.12 * c;
    p.raz = -2.35 - 0.12 * c;
    p.le = p.re = 0.06;
    p.lfx += 0.14;
    p.rfx -= 0.14;
    p.hy -= 0.05 * c;
    p.nx = -0.12;
  },
  pump(p, t, a, o) {
    // one fist up on the beat, the other on the hip
    const c = Math.pow(Math.abs(sin((o.b ?? t * 2) * PI)), 0.6);
    p.rax = -0.2;
    p.raz = -2.6 * c - 0.5;
    p.re = 1.7 * (1 - c);
    p.laz = 0.85;
    p.lax = 0.25;
    p.le = 1.75;
    p.lfx += 0.1;
    p.rfx -= 0.1;
    p.hy -= 0.07 * (1 - c);
    p.sy = -0.18 * c;
  },
  kick(p, t, a, o) {
    const b = o.b ?? t * 2,
      k = Math.pow(Math.max(0, sin((b % 1) * PI)), 1.4),
      l = Math.floor(b) % 2;
    if (l) {
      p.lfz += 0.72 * k;
      p.lfy += 0.86 * k;
      p.lfp = -0.5 * k;
    } else {
      p.rfz += 0.72 * k;
      p.rfy += 0.86 * k;
      p.rfp = -0.5 * k;
    }
    p.lax = p.rax = -0.2;
    p.laz = 1.45;
    p.raz = -1.45;
    p.le = p.re = 0.05;
    p.sx -= 0.1 * k;
  },
  // Bases under a stunt: o.k = 0 crouched, 1 arms overhead.
  lift(p, t, a, o) {
    const k = clamp(o.k ?? 0);
    p.hy -= 0.24 * (1 - k);
    p.ltx = 0.15;
    p.rtx = -0.15;
    p.lty = p.rty = lerp(0.86, 1.95, k);
    p.ltz = p.rtz = 0.42 - 0.1 * k;
    p.wl = p.wr = 1;
    p.lt = -0.9;
    p.rt = 0.9;
    p.lfx += 0.1;
    p.rfx -= 0.1;
    p.nx = -0.3 * k;
  },
  // Flyer at the top of a toss: o.k = 0 straight, 1 full toe touch.
  toetouch(p, t, a, o) {
    const k = clamp(o.k ?? 0);
    p.lfx += 0.62 * k;
    p.rfx -= 0.62 * k;
    p.lfy += 0.72 * k;
    p.rfy += 0.72 * k;
    p.lfz += 0.2 * k;
    p.rfz += 0.2 * k;
    p.laz = lerp(2.7, 1.5, k);
    p.raz = -p.laz;
    p.lax = p.rax = -0.35 * k;
    p.le = p.re = 0.05;
    p.sx += 0.22 * k;
  },
  // ---- pep band. o.b = beat, o.hit = 0..1 how hard they are playing
  brass(p, t, a, o) {
    const b = o.b ?? t * 2,
      s = sin(b * PI),
      k = o.hit ?? 1;
    p.ltx = 0.07;
    p.rtx = -0.05;
    p.lty = 1.66;
    p.rty = 1.7;
    p.ltz = 0.36;
    p.rtz = 0.46 + (o.slide ? 0.14 * sin(b * PI * 0.5) : 0);
    p.wl = p.wr = 1;
    p.lc = p.rc = 0.9;
    p.lt = 0.4;
    p.rt = -0.4;
    p.sy = 0.14 * s * k;
    p.sx = -0.09 * k;
    p.hy -= 0.035 * Math.abs(s) * k;
  },
  tuba(p, t, a, o) {
    const s = sin((o.b ?? t * 2) * PI * 0.5),
      k = o.hit ?? 1;
    p.ltx = 0.24;
    p.lty = 1.36;
    p.ltz = 0.36;
    p.rtx = -0.1;
    p.rty = 1.22;
    p.rtz = 0.4;
    p.wl = p.wr = 1;
    p.lc = p.rc = 0.8;
    p.sz = 0.09 * s * k;
    p.sy = 0.12 * s * k;
    p.hy -= 0.03 * Math.abs(s) * k;
  },
  sticks(p, t, a, o) {
    const b = (o.b ?? t * 2) * 2,
      k = o.hit ?? 1,
      up = q => Math.pow(Math.abs(cos((q * PI) / 2)), 0.7) * 0.2 * k;
    p.ltx = 0.1;
    p.lty = 1.13 + up(b);
    p.ltz = 0.4;
    p.rtx = -0.1;
    p.rty = 1.13 + up(b + 1);
    p.rtz = 0.4;
    p.wl = p.wr = 1;
    p.lc = p.rc = 1.1;
    p.hy -= 0.03 * Math.abs(sin(b * PI * 0.5)) * k;
    p.nx = 0.2;
  },
  crash(p, t, a, o) {
    const b = (o.b ?? t * 2) % 2,
      k = o.hit ?? 1,
      g = (1 - bump(b, 0, 0.12, 0.2, 0.8)) * 0.24 * k;
    p.ltx = 0.06 + g;
    p.rtx = -0.06 - g;
    p.lty = p.rty = 1.45 + g * 0.6;
    p.ltz = p.rtz = 0.42;
    p.wl = p.wr = 1;
    p.lc = p.rc = 1;
    p.lt = 1.4;
    p.rt = -1.4;
  },
  dance1(p, t, a, o) {
    const b = (o.b ?? t * 2) * PI,
      s = sin(b),
      c = Math.abs(sin(b));
    p.hx = 0.09 * s;
    p.hy -= 0.1 + 0.05 * c;
    p.hrz = 0.1 * s;
    p.sz = -0.16 * s;
    p.sy = 0.3 * s;
    p.lax = -1 - 0.6 * s;
    p.le = 1.4;
    p.laz = 0.5;
    p.rax = -1 + 0.6 * s;
    p.re = 1.4;
    p.raz = -0.5;
    p.lc = p.rc = 1;
    p.lfx += 0.1;
    p.rfx -= 0.1;
    p.lfp = s > 0 ? 0 : 0.4 * c;
    p.rfp = s > 0 ? 0.4 * c : 0;
    p.nx = 0.15 * cos(b * 2);
  },
  dance2(p, t, a, o) {
    const b = (o.b ?? t * 2) * PI,
      s = sin(b),
      up = s > 0;
    p.hy -= 0.08;
    p.hx = 0.06 * s;
    p.sz = 0.12 * s;
    p.sy = -0.25 * s;
    if (up) {
      p.rax = -0.2;
      p.raz = -2.5;
      p.re = 0.2;
      p.lax = -0.3;
      p.le = 1.8;
      p.laz = 0.8;
    } else {
      p.lax = -0.2;
      p.laz = 2.5;
      p.le = 0.2;
      p.rax = -0.3;
      p.re = 1.8;
      p.raz = -0.8;
    }
    p.lfx += 0.14;
    p.rfx -= 0.14;
    p.lfy += up ? 0 : 0.1;
    p.rfy += up ? 0.1 : 0;
  },
  dance3(p, t, a, o) {
    const b = (o.b ?? t * 2) * PI,
      s = sin(b * 2);
    p.sx += 0.3;
    p.hy -= 0.16;
    p.nx = -0.15;
    p.hx = 0.05 * sin(b);
    p.ltx = 0.28 * s;
    p.lty = 1.1;
    p.ltz = 0.35;
    p.rtx = 0.28 * s;
    p.rty = 1.02;
    p.rtz = 0.32;
    p.wl = p.wr = 1;
    p.hrz = -0.12 * s;
    p.sz = 0.1 * s;
    p.lc = p.rc = 1.3;
  },
  spin(p, t, a, o) {
    p.hry = (-t * PI * 2) / 0.8;
    p.lax = -1.4;
    p.laz = 0.8;
    p.rax = -1.4;
    p.raz = -0.8;
    p.le = p.re = 0.9;
    p.lfx -= 0.04;
    p.rfx += 0.04;
    p.lfp = p.rfp = 0.5;
    a.noSmooth = 1;
  },
  bow(p, t) {
    const k = bump(t, 0, 0.4, 0.9, 1.4);
    p.sx += 1 * k;
    p.hz -= 0.16 * k;
    p.nx = 0.3 * k;
    p.rtx = 0.05;
    p.rty = 1.15;
    p.rtz = 0.35;
    p.wr = k;
    p.laz = 0.7 * k;
    p.lax = 0.5 * k;
  },
  trophy(p, t, a) {
    const k = ss(0, 0.8, t),
      b = sin(t * 5) * 0.05;
    hands2(p, a, 0, lerp(1.35, 2.42, k) + b, lerp(0.36, 0.14, k), 1, 0.15);
    p.nx = -0.3 * k;
  },
};
function a_jump(p, y) {
  p.hy += y;
  p.lfy += y;
  p.rfy += y;
  p.lfp = p.rfp = 0.5 * Math.min(1, y * 5);
}
export const ACTION_LEN = {
  capjoy: (DATA.clip.capjoy.n - 1) / 15,
  pass: 0.55,
  catch: 0.3,
  steal: 0.5,
  block: 0.85,
  contest: 0.7,
  rebound: 0.8,
  pumpfake: 0.55,
  stumble: 0.9,
  fall: 2.3,
  fistpump: 1.35,
  flex: 1.9,
  threes: 1.9,
  shush: 1.5,
  chest: 1.4,
  highfive: 0.75,
  layup: 1.35,
  dunk: 1.35,
  hook: 0.8,
  bow: 1.4,
  spin: 0.8,
  throwT: 0.6,
  jumpball: 1.4,
  tossup: 1.1,
  serve: 1,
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
    this.ball = null;
    this.seat = 0.47;
    this.y = 0;
    this.opt = {};
    this.dribble = null;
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
    this.ball = null;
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
      // Out of breath: faster, deeper, from the shoulders.
      tired = this.tired || 0,
      br = sin((this.air = (this.air || 0) + dt * (1.7 + tired * 3.4))) * (1 + tired * 2.6);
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
    // Going forward, the stride is a captured one: cap is how much of it, gr from walk to run.
    const cap = def || back ? 0 : act * clamp((dz - 0.55) * 3) * clamp(v / 1.1),
      gr = ss(1.7, 4.4, v);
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
      if (cap > 0) {
        const air = ph < D ? 0 : 1,
          u = air ? (ph - D) / (1 - D) : ph / D;
        if (air) {
          a = lerp(a, footAt(1, u, 2, gr) * S, cap);
          y = lerp(y, footAt(1, u, 0, gr), cap);
        }
        pt = lerp(pt, footAt(air, u, 1, gr), cap);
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
    p.cl = p.cr = br * 0.01 + tired * br * 0.012;
    const sw = c1 * lerp(0.42, 0.95, run) * act * clamp(v / 1.2) * (0.35 + 0.65 * Math.abs(dz)) * Math.sign(dz || 1);
    if (cap > 0)
      for (const k of ['hx', 'hy', 'hrx', 'hry', 'hrz', 'sx', 'sy', 'sz'])
        p[k] = lerp(p[k], stride(k, this.phase, gr) + (k === 'sx' ? br * 0.008 : 0), cap);
    // Weight goes into the push: lean into a start, sit back to brake, bank through a turn.
    const [ax, az] = this.acc,
      ln = this.action || this.dribble ? 0.6 : 1;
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
    if (cap > 0) {
      for (const [n, sg, o] of [
        ['l', 1, 0],
        ['r', -1, 0.5],
      ]) {
        p[n + 'ax'] = lerp(p[n + 'ax'], stride('ax', this.phase + o, gr), cap);
        p[n + 'az'] = lerp(p[n + 'az'], sg * Math.max(0.1, stride('az', this.phase + o, gr)), cap);
        p[n + 'e'] = lerp(p[n + 'e'], stride('e', this.phase + o, gr) + 0.45 * run, cap);
      }
      p.nx = lerp(p.nx, stride('nx', this.phase, gr), cap * 0.7);
    }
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
    if (def) ACTIONS.guard(p, this.t, this, this.opt);
    if (this.stance === 'post') ACTIONS.boxout(p, this.t);
    // ---- dribble: {f: 0..1 bounce phase, side: 1 right / -1 left, cross: 0..1 blend across}
    if (this.dribble && (!this.action || this.action === 'point')) {
      const d = this.dribble,
        lo = d.low || 0,
        H = lerp(1.12, 0.72, lo) - 0.1 * run,
        b = Math.abs(cos(d.f * PI)),
        y = 0.125 / this.k / h.scale + (H - 0.13) * Math.pow(b, 0.62),
        sd = d.side,
        x = -sd * lerp(0.4, 0.34, run) * (d.x ?? 1),
        z = lerp(0.24, 0.52, run) - (d.behind || 0) * 0.5;
      this.ball = [x, y, z];
      if (d.mv) this.dribbleMove(p, d, run);
      const hy = Math.max(y + 0.1, H - 0.12),
        A = sd > 0 ? 'r' : 'l',
        O = sd > 0 ? 'l' : 'r',
        w = this.h.jp['uarm' + (sd > 0 ? 'R' : 'L')];
      if (!d.mv) {
        p[A + 'tx'] = x * 0.97;
        p[A + 'ty'] = hy + 0.03;
        p[A + 'tz'] = z - 0.12;
        p['w' + A] = 1;
        p[A + 'w'] = lerp(-0.5, 0.35, 1 - b);
        p[A + 'c'] = 0.15;
        p[A + 't'] = (sd > 0 ? 1 : -1) * 1.35;
        p[A + 'po'] = -0.25;
        p[O + 'ax'] = -0.55 + (O === 'l' ? sw : -sw) * 0.4;
        p[O + 'az'] = (O === 'l' ? 1 : -1) * 0.6;
        p[O + 'e'] = 1.15;
        p.hy -= lerp(0.1, 0.19, lo);
        p.sx += lerp(0.16, 0.3, lo);
        p.lfx += 0.05;
        p.rfx -= 0.05;
        p.nx -= 0.2;
      }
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
    // Reach for a ball on its way: this.reach = {x, y, z, w} in the character's own frame.
    const re = this.reach;
    if (re) {
      const L = [re.x / sc, re.y / sc, re.z / sc],
        w = re.w,
        one = L[1] > 2.05 || Math.abs(L[0]) > 0.55;
      for (const [s, sg] of [
        ['l', 1],
        ['r', -1],
      ]) {
        if (one && L[0] * sg < -0.05) continue;
        const h0 = p['w' + s] ? [p[s + 'tx'], p[s + 'ty'], p[s + 'tz']] : null,
          q = [L[0] + sg * 0.13, L[1] - 0.05, L[2] - 0.08];
        ['x', 'y', 'z'].forEach((a, i) => (p[s + 't' + a] = h0 ? lerp(h0[i], q[i], w) : q[i]));
        p['w' + s] = Math.max(p['w' + s], w);
        p[s + 'c'] = lerp(p[s + 'c'], 0.12, w);
        p[s + 'w'] = lerp(p[s + 'w'], -0.35, w);
      }
      p.sx += clamp(L[2] - 0.5, 0, 0.5) * 0.4 * w;
      this.reach = null;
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
    // The ball trails its target exactly as the hands do, so it stays in them.
    const B = this.ball;
    if (B) {
      const s = (this.bs ??= [...B]);
      if (this.dribble && (!this.action || this.action === 'point')) {
        this.bo = this.bd ? this.bo.map(v => v * Math.exp(-dt * 16)) : B.map((v, i) => s[i] - v);
        this.bd = 1;
        this.bv = null;
        B.forEach((v, i) => (s[i] = v + this.bo[i]));
      } else {
        this.bd = 0;
        const bv = (this.bv ??= [0, 0, 0]);
        B.forEach((v, i) => {
          const d = s[i] - v,
            j = (bv[i] + W * d) * dt;
          s[i] = kA === 1 ? v : v + (d + j) * eW;
          bv[i] = kA === 1 ? 0 : (bv[i] - W * j) * eW;
        });
      }
      this.ball = s;
    } else {
      this.bs = null;
      this.bv = null;
      this.bd = 0;
    }
    this.armK = 1 - Math.exp(-dt * 13);
    this.plant(dt, mv, D);
    this.solve(c);
  }
  // One dribble move: d.mv = {k: which, u: 0..1}. The ball goes from hand to hand on a path of its
  // own and both arms, the hips and the feet work around it.
  dribbleMove(p, d, run) {
    const { k, u } = d.mv,
      flip = k !== 'step' && k !== 'hesi',
      to = d.side,
      fr = flip ? -to : to,
      e = ss(0.1, 0.9, u),
      floor = 0.125 / this.k / this.h.scale,
      // Down to the floor halfway across, and up into the other hand.
      drop = (top, at = 0.5) => floor + (top - floor) * (1 - Math.pow(1 - clamp(Math.abs(u - at) / Math.max(at, 1 - at)), 2));
    let x = lerp(-fr * 0.4, -to * 0.4, e),
      y = drop(0.74),
      z = 0.44,
      give = 1 - ss(0.3, 0.5, u),
      take = ss(0.5, 0.7, u);
    p.hy -= 0.2;
    p.sx += 0.3;
    p.nx -= 0.24;
    const rock = u < 0.4 ? bump(u, 0, 0.18, 0.28, 0.42) : 0,
      go = bump(u, 0.34, 0.62, 0.8, 1.1);
    if (k === 'cross') {
      // Sell it with the shoulders, then snap it low the other way.
      p.hx += -fr * 0.09 * rock + -to * 0.12 * go;
      p.sz += fr * 0.2 * rock + to * 0.2 * go;
      p.sy += fr * 0.24 * rock - fr * 0.2 * go;
      p[(fr > 0 ? 'rf' : 'lf') + 'x'] += -fr * 0.17 * bump(u, 0.05, 0.25, 0.5, 0.75);
      p[(to > 0 ? 'rf' : 'lf') + 'x'] += -to * 0.14 * go;
    } else if (k === 'legs') {
      // A split stance, and the ball between the feet.
      const w = bump(u, 0, 0.28, 0.7, 1),
        A = fr > 0 ? 'lf' : 'rf',
        B = fr > 0 ? 'rf' : 'lf';
      z = 0.36 - 0.34 * bump(u, 0.1, 0.45, 0.55, 0.9);
      y = drop(0.7);
      p[A + 'z'] += 0.32 * w;
      p[B + 'z'] -= 0.26 * w;
      p[B + 'p'] = Math.max(p[B + 'p'], 0.45 * w);
      p.hy -= 0.06 * w;
      p.sy += fr * 0.25 * (1 - e) - fr * 0.18 * e;
    } else if (k === 'behind') {
      // Round the back of the hips.
      const w = sin(PI * clamp(u * 1.05));
      z = 0.3 - 0.64 * w;
      x = lerp(-fr * 0.38, -to * 0.38, ss(0.25, 0.85, u));
      y = u < 0.3 ? lerp(0.8, 0.86, u / 0.3) : floor + (0.86 - floor) * Math.pow(Math.abs(clamp((u - 0.3) / 0.7) - 0.45) / 0.55, 0.7);
      give = 1 - ss(0.42, 0.58, u);
      take = ss(0.66, 0.84, u);
      p.sx -= 0.12 * w;
      p.sy += -fr * 0.42 * bump(u, 0.05, 0.3, 0.5, 0.8);
      p.hrx -= 0.06 * w;
    } else if (k === 'spin') {
      // Wrapped tight on the hip all the way round, then out in the other hand.
      const s = ss(0.62, 0.86, u);
      x = lerp(-fr * 0.3, -to * 0.38, s);
      y = u < 0.62 ? 0.86 + 0.08 * sin(u * 8) : drop(0.84, 0.8);
      z = lerp(0.2, 0.36, s);
      give = 1 - ss(0.62, 0.72, u);
      take = ss(0.76, 0.9, u);
      p.sy += -fr * 0.3 * (1 - s);
      p.sz += fr * 0.12 * (1 - s);
      const o = fr > 0 ? 'l' : 'r';
      p[o + 'ax'] = -0.9;
      p[o + 'az'] = (o === 'l' ? 1 : -1) * 0.9;
      p[o + 'e'] = 1.3;
      p.ny += to * 0.6 * bump(u, 0.25, 0.5, 0.75, 1);
    } else if (k === 'step') {
      // One hard dribble into the plant, then both feet go back under you.
      const w = ss(0.28, 0.62, u);
      y = lerp(drop(0.8, 0.24), 1.14, w);
      x = lerp(x, -0.12, w);
      z = lerp(0.42, 0.34, w);
      give = 1;
      take = 0;
      p.sx += 0.14 * (1 - w) - 0.26 * bump(u, 0.3, 0.5, 0.8, 1);
      const L = to > 0 ? 'rf' : 'lf',
        O = to > 0 ? 'lf' : 'rf';
      p[L + 'z'] += 0.3 * bump(u, 0, 0.2, 0.34, 0.6);
      p[O + 'z'] -= 0.2 * bump(u, 0.2, 0.42, 0.66, 0.9);
      p.lfy += 0.05 * bump(u, 0.34, 0.5, 0.6, 0.8);
      p.rfy += 0.07 * bump(u, 0.42, 0.58, 0.68, 0.86);
      if (w > 0.5) take = 0;
      const ow = to > 0 ? 'l' : 'r';
      p[ow + 'tx'] = x + (ow === 'l' ? 0.13 : -0.13);
      p[ow + 'ty'] = y - 0.05;
      p[ow + 'tz'] = z - 0.08;
      p['w' + ow] = w;
      p[ow + 'c'] = 0.3;
    } else {
      // Up tall as if to pull up, eyes on the ring, then low and gone.
      const w = bump(u, 0, 0.2, 0.46, 0.66);
      y = lerp(drop(0.84, 0.8), 1.2, w);
      z = 0.36;
      p.hy += 0.17 * w;
      p.sx -= 0.24 * w;
      p.nx += 0.16 * w;
      give = 1;
      take = 0;
    }
    this.ball = [x, y, z];
    const hand = (s, w) => {
      if (w <= 0) return;
      const n = s > 0 ? 'r' : 'l',
        top = k === 'spin' && u < 0.62;
      p[n + 'tx'] = x * 0.97 + (top ? -s * 0.1 : 0);
      p[n + 'ty'] = Math.max(top ? y : y + 0.13, k === 'step' || k === 'hesi' ? 0.7 : 0.56);
      p[n + 'tz'] = z - 0.08;
      p['w' + n] = Math.max(p['w' + n], w);
      p[n + 'w'] = -0.2;
      p[n + 'c'] = 0.15;
      p[n + 't'] = s * 1.2;
      p[n + 'po'] = -0.25;
    };
    hand(fr, give);
    if (flip) {
      hand(to, take);
      // The free arm stays up as a guard until the ball gets there.
      const n = to > 0 ? 'r' : 'l';
      p[n + 'ax'] += -0.5 * (1 - take);
      p[n + 'az'] = (n === 'l' ? 1 : -1) * 0.5;
      p[n + 'e'] = 1;
    }
    p.lfx += 0.05;
    p.rfx -= 0.05;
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
          this.landed = i + 1;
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
  // world position of the ball for the current pose, if this pose holds one
  ballWorld(out) {
    if (!this.ball) return null;
    out.set(this.ball[0] * this.k, this.ball[1] * this.k, this.ball[2] * this.k);
    return this.h.root.localToWorld(out);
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
