// Baseball moves. Each is f(p, t, a, o): write pose channels p at t seconds into the move.
// Units are meters on a 2.14 m tall reference body; +z is the way the player faces, +x is their left.
// Everything is written for a right-hander; o.mirror flips it.
import { clamp, lerp, ss, bump, K } from './anim.js';
const sin = Math.sin, cos = Math.cos;
const both = (p, lx, ly, lz, rx, ry, rz, w = 1) => { p.ltx = lx; p.lty = ly; p.ltz = lz; p.rtx = rx; p.rty = ry; p.rtz = rz; p.wl = p.wr = w; };

export const SWING_HIT = 0.15; // seconds from the start of a swing to contact
export const RELEASE = 1.12; // seconds from the first move to the ball leaving the pitcher's hand
export const THROW_AT = 0.3;

export const ACTIONS = {
  field(p, t, a, o) { // infielder's ready crouch, breathing with the pitch
    const k = o.k ?? 1, s = sin(t * 2.1 + (o.ph || 0)) * 0.015;
    p.hy -= 0.3 * k + s; p.hz -= 0.12 * k; p.hrx += 0.22 * k; p.sx += 0.42 * k; p.nx -= 0.42 * k;
    p.lfx += 0.2 * k; p.rfx -= 0.2 * k; p.lfw = 0.35; p.rfw = -0.35;
    both(p, 0.24, 0.86 - s, 0.46, -0.2, 0.84 - s, 0.44, k); p.lt = -0.8; p.rt = 0.8;
  },
  rest(p, t, a, o) { // hands on knees between pitches
    p.hy -= 0.14; p.hz -= 0.12; p.sx += 0.62; p.hrx += 0.2; p.nx -= 0.5; p.lfx += 0.1; p.rfx -= 0.1;
    both(p, 0.2, 0.83, 0.2, -0.2, 0.83, 0.2);
  },
  crouch(p, t, a, o) { // catcher; o.x, o.y: where the glove sets up, in the catcher's own frame
    p.hy -= 0.7; p.hz -= 0.16; p.hrx += 0.2; p.sx += 0.18; p.nx -= 0.22;
    p.lfx += 0.2; p.rfx -= 0.2; p.lfw = 0.6; p.rfw = -0.6; p.lk = p.rk = 0.75; p.lfp = p.rfp = 0.3;
    p.ltx = o.x ?? 0.05; p.lty = o.y ?? 0.8; p.ltz = 0.62; p.wl = 1; p.lt = -1; p.lw = -0.8; p.lc = 0;
    p.rtx = -0.2; p.rty = 0.62; p.rtz = 0.02; p.wr = 1; p.rc = 1.2;
  },
  umpset(p, t) {
    p.hy -= 0.34; p.hz -= 0.12; p.sx += 0.42; p.hrx += 0.15; p.nx -= 0.35; p.lfx += 0.16; p.rfx -= 0.16; p.rfz -= 0.18;
    both(p, 0.24, 0.84, 0.24, -0.24, 0.84, 0.2);
  },
  // Batting. a.bat = { p: grip, d: barrel direction } in reference units.
  stance(p, t, a, o) {
    const w = sin(t * 3.2) * 0.05, L = o.load || 0;
    p.hy -= 0.13 + 0.03 * L; p.hx -= 0.05 + 0.07 * L; p.sx += 0.22; p.hrx += 0.06; p.sy = -0.32 - 0.25 * L; p.hry = -0.08 - 0.12 * L;
    p.ny = 1.25 + 0.2 * L; p.nx = -0.02; p.nz = 0;
    p.lfx = 0.3 + 0.05 * L; p.rfx = -0.32; p.lfz = 0; p.rfz = -0.02; p.lfy = 0.12 * bump(L, 0.1, 0.5, 0.8, 1); p.lfw = 0.25; p.rfw = 0;
    a.bat = { p: [-0.24 - 0.1 * L, 1.52 + 0.05 * L, 0.27], d: [-0.42 + w, 0.86, -0.32 + w * 0.5] };
  },
  swing(p, t, a, o) {
    a.noSmooth = t > 0.04 ? 1 : 0;
    // The barrel turns about the body: 0 points back at the catcher, 90 over the plate, 230 wrapped round the front shoulder.
    const h = o.h ?? 0.9, u = t / SWING_HIT, fin = ss(0.2, 0.5, t), hold = 1 - ss(1.0, 1.5, t);
    const phi = K(u, 0, -0.55, 0.45, 0.15, 1, 1.52, 1.5, 2.7, 2.6, 4.0), up = K(u, 0, 0.9, 0.4, 0.42, 1, (h - 1.1) * 0.6, 1.6, 0.1, 2.6, 0.5);
    const c = Math.sqrt(Math.max(0.05, 1 - up * up * 0.8));
    a.bat = { p: [K(u, 0, -0.32, 0.5, -0.16, 1, 0.12, 1.7, 0.36, 2.8, 0.3), K(u, 0, 1.5, 0.5, 1.24, 1, lerp(1.12, h + 0.12, 0.5), 1.7, 1.3, 2.8, 1.62), K(u, 0, 0.26, 0.5, 0.4, 1, 0.56, 1.7, 0.4, 2.8, 0.2)], d: [-cos(phi) * c, up, sin(phi) * c] };
    p.hy -= 0.16 - 0.05 * fin; p.hx = K(u, 0, -0.1, 1, 0.09, 2.5, 0.14); p.sx += 0.24 - 0.12 * fin; p.sz = -0.12 * fin;
    p.hry = K(u, 0, -0.15, 0.7, 0.75, 1.2, 1.15, 2.6, 1.35); p.sy = K(u, 0, -0.55, 0.5, -0.25, 1, 0.2, 1.8, 0.7, 2.8, 0.85);
    p.ny = K(u, 0, 1.4, 1, -0.55, 2, -0.75, 3.4, 0.05) ; p.nx = 0.24 * (1 - fin);
    p.lfx = 0.42; p.rfx = -0.3 + 0.06 * fin; p.lfw = 0.7; p.rfw = 0.9 * ss(0.4, 1, u); p.rfp = 0.7 * ss(0.4, 1.1, u); p.rk = -0.1; p.lfz = 0.02;
    if (o.hold) p.hy -= 0;
    void hold;
  },
  bunt(p, t, a) {
    const k = ss(0, 0.2, t); p.hy -= 0.24; p.sx += 0.3; p.sy = 0.7 * k; p.hry = 0.5 * k; p.ny = 0.3; p.lfx = 0.3; p.rfx = -0.25;
    a.bat = { p: [0.02, 1.16, 0.42], d: [lerp(-0.4, 0.3, k), lerp(0.8, 0.12, k), 0.95] };
  },
  // Pitching. The body starts closed (o.set) and turns to the plate.
  set(p, t, a) {
    p.hry = -0.05; p.lfx += 0.02; p.nx = 0.02; both(p, 0.07, 1.42, 0.3, -0.04, 1.4, 0.27); p.sx += 0.05; p.rc = 1; p.lt = 0.6; p.lw = -0.4;
  },
  pitch(p, t, a) {
    a.noSmooth = t > 0.1 ? 1 : 0;
    const R = RELEASE, lift = bump(t, 0.12, 0.5, 0.62, 0.9), str = ss(0.6, R - 0.1, t), rel = ss(R - 0.16, R + 0.02, t), fol = ss(R, R + 0.28, t), end = ss(R + 0.45, R + 1, t), E = 1 - end;
    p.hry = K(t, 0, -0.05, 0.45, -1.15, 0.8, -1.2, R - 0.06, 0.1, R + 0.25, 0.45, R + 1, 0);
    p.sy = K(t, 0, 0, 0.5, -0.3, R - 0.22, -0.75, R, 0.35, R + 0.25, 0.75, R + 1, 0);
    p.sx = K(t, 0, 0.05, 0.5, 0.1, R - 0.25, -0.12, R, 0.4, R + 0.22, 1.0, R + 0.5, 0.75, R + 1, 0.1);
    p.sz = 0.18 * rel * (1 - fol); p.hrx = 0.1 + 0.25 * fol * E;
    p.hy = K(t, 0, -0.02, 0.5, 0, R - 0.1, -0.33, R + 0.2, -0.3, R + 1, -0.02); p.hz = K(t, 0, 0, 0.55, -0.05, R - 0.05, 0.86, R + 0.25, 1.12, R + 1, 1.05); p.hx = 0;
    p.ny = K(t, 0, 0, 0.45, 1.05, 0.8, 1.2, R - 0.05, 0, 2, 0); p.nx = K(t, 0, 0, R, -0.1, R + 0.2, -0.55, R + 1, 0);
    // stride leg
    p.lfx = lerp(0.12, 0.08, str); p.lfy = 0.95 * lift + 0.12 * bump(t, 0.6, 0.8, 0.9, 1.02); p.lfz = K(t, 0, 0.02, 0.45, 0.28, 0.68, 0.34, R - 0.12, 1.42, 3, 1.42); p.lfp = 0.35 * lift; p.lk = 0.1;
    // drive leg drags, then swings through
    p.rfx = K(t, 0, -0.1, R + 0.1, -0.12, R + 0.45, -0.38, 3, -0.3); p.rfz = K(t, 0, -0.03, R - 0.08, 0.02, R + 0.1, 0.4, R + 0.5, 1.25, 3, 1.2); p.rfy = 0.42 * bump(t, R - 0.05, R + 0.16, R + 0.25, R + 0.5); p.rfp = 1.0 * bump(t, 0.82, R - 0.05, R + 0.2, R + 0.5); p.rfw = -0.7 * (1 - ss(R - 0.15, R + 0.1, t));
    // throwing hand: together, down, back, up, over
    p.rtx = K(t, 0, -0.04, 0.55, -0.08, 0.72, -0.32, 0.86, -0.62, R - 0.12, -0.62, R, -0.46, R + 0.12, -0.02, R + 0.3, 0.32, R + 1, -0.24);
    p.rty = K(t, 0, 1.4, 0.45, 1.5, 0.72, 0.95, 0.88, 1.3, R - 0.12, 1.86, R, 2.0, R + 0.12, 1.1, R + 0.3, 0.62, R + 1, 1.05);
    p.rtz = K(t, 0, 0.27, 0.5, 0.18, 0.72, -0.1, 0.88, -0.35, R - 0.12, 0.3, R, 1.24, R + 0.12, 1.55, R + 0.3, 1.45, R + 1, 1.35);
    p.wr = 1; p.rc = t < R ? 0.9 : 0.2; p.rw = K(t, R - 0.12, -0.9, R + 0.03, 0.7, R + 0.4, 0.2);
    // glove arm leads and tucks
    p.ltx = K(t, 0, 0.07, 0.55, 0.02, 0.85, 0.4, R - 0.1, 0.28, R + 0.1, 0.34, R + 1, 0.3); p.lty = K(t, 0, 1.42, 0.45, 1.52, 0.85, 1.48, R - 0.05, 1.2, R + 0.3, 1.05, R + 1, 1.05);
    p.ltz = K(t, 0, 0.3, 0.55, 0.25, 0.85, 0.75, R - 0.1, 0.98, R + 0.1, 0.92, R + 1, 1.3); p.wl = 1;
  },
  throwb(p, t, a) { // overhand throw on the run or planted
    a.noSmooth = t > 0.06 ? 1 : 0; const R = THROW_AT, E = 1 - ss(R + 0.25, R + 0.55, t);
    p.hry += K(t, 0, -0.4, R - 0.12, -0.8, R, 0.2, R + 0.2, 0.4) * E; p.sy = K(t, 0, -0.2, R - 0.12, -0.6, R, 0.35, R + 0.2, 0.7) * E; p.sx += K(t, 0, 0.1, R - 0.1, -0.05, R, 0.3, R + 0.18, 0.7) * E;
    p.ny -= p.hry * 0.8 * E; p.lfz += 0.42 * ss(0.05, R - 0.04, t) * E; p.rfz -= 0.22 * E; p.hy -= 0.12 * E; p.hz += 0.18 * ss(0.1, R, t) * E; p.rfp = 0.7 * ss(R - 0.1, R, t) * E;
    p.rtx = K(t, 0, -0.25, R - 0.12, -0.58, R, -0.4, R + 0.12, 0.05, R + 0.3, 0.25); p.rty = K(t, 0, 1.2, R - 0.12, 1.85, R, 1.98, R + 0.12, 1.15, R + 0.3, 0.8); p.rtz = K(t, 0, -0.1, R - 0.12, -0.2, R, 0.55, R + 0.12, 0.75, R + 0.3, 0.55);
    p.wr = E; p.rc = t < R ? 0.9 : 0.2; p.rw = K(t, R - 0.1, -0.8, R + 0.04, 0.6); p.ltx = 0.32; p.lty = K(t, 0, 1.3, R - 0.1, 1.55, R + 0.1, 1.15); p.ltz = K(t, 0, 0.3, R - 0.1, 0.5, R + 0.1, 0.3); p.wl = E;
  },
  stretch(p, t, a, o) { // first baseman reaching for a throw
    const k = ss(0, 0.3, t); p.hy -= 0.42 * k; p.hz += 0.35 * k; p.sx += 0.35 * k; p.lfz += 0.95 * k; p.rfz -= 0.12 * k; p.rfp = 0.7 * k; p.ltx = 0.12; p.lty = 1.2; p.ltz = 1.15; p.wl = k; p.lt = -1; p.lc = 0; p.rax = 0.4 * k; p.raz = -0.7 * k;
  },
  dive(p, t, a, o) {
    a.noSmooth = 1; const k = ss(0, 0.22, t), up = ss(0.85, 1.25, t), D = k * (1 - up), s = o.side || 0;
    p.hy -= 0.86 * D; p.hrx += 1.25 * D; p.hz += 0.4 * D; p.sx += 0.1 * D; p.nx -= 0.9 * D; p.hry += s * 0.5 * D;
    p.lfz -= 0.85 * D; p.rfz -= 0.95 * D; p.lfp = p.rfp = 1.25 * D; p.lfy += 0.1 * D; p.rfy += 0.16 * D;
    p.ltx = 0.18 + s * 0.35; p.lty = lerp(1.1, 0.2, D); p.ltz = lerp(0.5, 1.35, D); p.wl = Math.max(D, 0.01); p.rtx = -0.25; p.rty = lerp(1.0, 0.15, D); p.rtz = lerp(0.3, 1.0, D); p.wr = Math.max(D, 0.01);
  },
  slide(p, t, a, o) {
    a.noSmooth = 1; const k = ss(0, 0.16, t), up = ss(0.75, 1.1, t), D = k * (1 - up);
    p.hy -= 0.86 * D; p.hrx -= 0.62 * D; p.sx += 0.1 * D; p.nx += 0.35 * D; p.lfz += 0.95 * D; p.lfy += 0.12 * D; p.rfz += 0.42 * D; p.rfx += 0.12 * D; p.rk = 0.9 * D; p.rfp = 0.5 * D;
    p.lax = -0.9 * D; p.laz = 0.9 * D; p.rax = 0.5 * D; p.raz = -0.9 * D; p.le = p.re = 0.5;
  },
  leadoff(p, t, a) { ACTIONS.field(p, t, a, { k: 0.75 }); p.wl = p.wr = 0; p.lax = p.rax = -0.7; p.laz = 0.5; p.raz = -0.5; p.le = p.re = 0.5; },
  strikecall(p, t) {
    const k = bump(t, 0.1, 0.3, 0.7, 1.05); ACTIONS.umpset(p, t); p.hy += 0.24 * k; p.sx -= 0.3 * k; p.sy = -0.6 * k; p.rtx = lerp(-0.24, -0.62, k); p.rty = lerp(0.84, 1.55, k); p.rtz = 0.25; p.rc = 1.2;
  },
  outcall(p, t) { const k = bump(t, 0, 0.18, 0.7, 1.1); p.rax = -0.9 * k; p.raz = -0.9 * k; p.re = 1.9 * k; p.rc = 1.3; p.hy -= 0.06 * k; p.sx += 0.1 * k; p.sy = -0.25 * k; },
  safecall(p, t) { const k = bump(t, 0, 0.12, 0.9, 1.3), s = ss(0.1, 0.35, t); p.hy -= 0.18 * k; p.sx += 0.25 * k; both(p, lerp(0.05, 0.7, s), 1.38, 0.35, lerp(-0.05, -0.7, s), 1.38, 0.35, k); p.lt = 1.4; p.rt = -1.4; },
  pump(p, t) { const k = bump(t, 0, 0.15, 0.9, 1.3), j = Math.abs(sin(t * 7)) * k; p.hy -= 0.1 * k; p.sx += 0.15 * k - 0.1 * j; p.rax = -1 * k - 0.3 * j; p.re = 2.1 * k; p.rc = 1.3; p.lax = -0.5 * k; p.le = 1.7 * k; p.raz = -0.25; },
  joy(p, t, a, o) {
    const j = Math.abs(sin(t * 6 + (o.ph || 0))) * 0.25, w = sin(t * 5) * 0.1; p.hy += j; p.lfy += j; p.rfy += j; p.lfp = p.rfp = 0.5 * Math.min(1, j * 5);
    p.lax = p.rax = -2.8; p.laz = 0.4 + w; p.raz = -0.4 + w; p.le = p.re = 0.2; p.nx = -0.15;
  },
  point(p, t) { const k = bump(t, 0, 0.25, 2.4, 2.8); p.rtx = -0.2; p.rty = 2.35; p.rtz = 0.3; p.wr = k; p.rc = 0.8; p.nx = -0.4 * k; },
  slump(p, t) { const k = ss(0, 0.5, t); p.sx += 0.22 * k; p.nx = 0.35 * k; p.lax = p.rax = 0; p.hy -= 0.02; },
  batshoulder(p, t, a) { a.bat = { p: [-0.12, 1.42, 0.2], d: [-0.5, 0.45, -0.75] }; p.sx += 0.02; p.ny = 0.2 * sin(t); },
  batdown(p, t, a) { a.bat = { p: [-0.3, 0.95, 0.16], d: [-0.1, -0.8, 0.35], one: 1 }; p.sx += 0.03; },
};
export const ACTION_LEN = { pitch: RELEASE + 1.05, throwb: THROW_AT + 0.55, dive: 1.3, slide: 1.15, strikecall: 1.1, outcall: 1.15, safecall: 1.35, pump: 1.35, point: 2.8 };

const PAIR = ['fx', 'fy', 'fz', 'fp', 'fw', 'k', 'ax', 'ay', 'az', 'e', 'w', 't', 'c', 'tx', 'ty', 'tz', 'po'], NEG = new Set(['fx', 'fw', 'ay', 'az', 't', 'tx']);
export function mirror(p, a) {
  for (const k of ['hx', 'hry', 'hrz', 'sy', 'sz', 'ny', 'nz']) p[k] = -p[k];
  for (const k of PAIR) { const l = p['l' + k], r = p['r' + k], s = NEG.has(k) ? -1 : 1; p['l' + k] = r * s; p['r' + k] = l * s; }
  [p.wl, p.wr] = [p.wr, p.wl]; [p.cl, p.cr] = [p.cr, p.cl];
  if (a.bat) { a.bat.p[0] *= -1; a.bat.d[0] *= -1; }
}
