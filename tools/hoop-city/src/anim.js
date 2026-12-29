// Procedural animation. A pose is a flat set of channels (trunk angles, foot
// targets, arm angles or hand targets). Locomotion writes a base pose, the
// current action writes over it, channels are smoothed, then legs and arms are
// solved with two-bone IK so feet stay planted and hands stay on the ball.
import * as T from 'three';

const KEYS = ['hx', 'hy', 'hz', 'hrx', 'hry', 'hrz', 'sx', 'sy', 'sz', 'nx', 'ny', 'nz',
  'lfx', 'lfy', 'lfz', 'lfp', 'lfw', 'rfx', 'rfy', 'rfz', 'rfp', 'rfw', 'lk', 'rk',
  'lax', 'lay', 'laz', 'le', 'lw', 'lt', 'lc', 'rax', 'ray', 'raz', 're', 'rw', 'rt', 'rc',
  'ltx', 'lty', 'ltz', 'wl', 'rtx', 'rty', 'rtz', 'wr', 'lpo', 'rpo', 'cl', 'cr'];
const FAST = new Set(['lfx', 'lfy', 'lfz', 'lfp', 'rfx', 'rfy', 'rfz', 'rfp']);
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const bump = (x, a, b, c, d) => ss(a, b, x) * (1 - ss(c, d, x));
const PI = Math.PI, sin = Math.sin, cos = Math.cos;
// Key-framed track: K(t, t0,v0, t1,v1, ...), smooth between keys.
const K = (t, ...k) => { if (t <= k[0]) return k[1]; for (let i = 2; i < k.length; i += 2) if (t < k[i]) return lerp(k[i - 1], k[i + 1], ss(k[i - 2], k[i], t)); return k[k.length - 1]; };

const blank = () => { const o = {}; for (const k of KEYS) o[k] = 0; return o; };
const hands2 = (p, a, x, y, z, w = 1, gap = .13) => { p.ltx = x + gap; p.lty = y - .05; p.ltz = z - .09; p.rtx = x - gap; p.rty = y - .05; p.rtz = z - .09; p.wl = p.wr = w; p.lw = p.rw = .1; p.lc = p.rc = .25; p.lt = .5; p.rt = -.5; a.ball = [x, y, z]; };
const handR = (p, a, x, y, z, w = 1) => { p.rtx = x; p.rty = y - .2; p.rtz = z - .02; p.wr = w; p.rw = -.5; p.rc = .3; a.ball = [x, y, z]; };
const handL = (p, a, x, y, z, w = 1) => { p.ltx = x; p.lty = y - .2; p.ltz = z - .02; p.wl = w; p.lw = -.5; p.lc = .3; a.ball = [x, y, z]; };

// ---- action library: f(p, t, a, o) --  t seconds since start, o options -----
export const ACTIONS = {
  ready(p, t, a) { p.hy -= .1; p.sx += .22; p.hrx += .08; hands2(p, a, 0, 1.28, .42); p.lfx += .07; p.rfx -= .07; },
  hold(p, t, a, o) { const s = sin(t * 1.3) * .03, side = o.side || 1; p.hy -= .13; p.sx += .25; p.hrx += .1; hands2(p, a, -.16 * side + s, 1.17, .36); p.lfx += .1; p.rfx -= .1; },
  triple(p, t, a) { p.hy -= .16; p.sx += .3; hands2(p, a, -.2, 1.2, .3); p.lfz += .12; p.rfz -= .1; p.lfx += .08; p.rfx -= .08; },
  pumpfake(p, t, a) { const k = bump(t, 0, .16, .22, .5); p.hy -= .14 - .08 * k; p.sx += .22 - .2 * k; hands2(p, a, -.1, lerp(1.2, 2.02, k), lerp(.34, .2, k)); },
  // o.c: charge 0..1 while held; o.r: seconds since release (<0 while charging)
  shoot(p, t, a, o) {
    const c = clamp(o.c ?? 0), r = o.r ?? -1, up = r >= 0 ? 1 : ss(.25, .8, c), dip = bump(c, 0, .22, .4, .75), ext = r >= 0 ? ss(0, .09, r) : 0, fade = o.fade || 0;
    p.hy += -.2 * dip - .1 * (1 - up) * ss(0, .2, c); p.sx += .24 * dip - .08 * up - .25 * fade; p.sy = lerp(0, .12, up); p.nx = -.16 * up;
    const bx = lerp(-.13, -.12, up), by = lerp(1.12, 2.07, up), bz = lerp(.34, .2, up);
    if (r < 0) { hands2(p, a, bx, by, bz, 1, lerp(.13, .11, up)); p.rtx = bx - lerp(.13, .015, up); p.rty = by - lerp(.05, .16, up); p.rtz = bz - lerp(.09, .06, up); p.rw = lerp(.1, -1, up); p.rpo = up; }
    else { const h = 1 - ss(.55, .85, r); p.rtx = -.14; p.rty = lerp(1.93, 2.36, ext); p.rtz = lerp(.14, .34, ext); p.wr = h; p.rw = lerp(-1, 1.15, ext); p.rc = .25; p.rpo = 1; p.ltx = lerp(.02, .12, ext); p.lty = lerp(2, 1.96, ext) - .3 * ss(.2, .6, r); p.ltz = .24; p.wl = h; p.lc = .1; a.ball = [-.13, 2.45, .42]; }
    if (o.air) { p.lfy += .02; p.lfp = p.rfp = .55; p.lfz -= .05; p.rfz += .04; }
  },
  freethrow(p, t, a, o) { ACTIONS.shoot(p, t, a, { ...o, air: 0 }); p.rfz += .06; if ((o.r ?? -1) >= 0) { const e = bump(o.r, 0, .1, .5, .8); p.lfp = p.rfp = .5 * e; } },
  layup(p, t, a, o) {
    const s = o.side || 1, u = clamp(t / .62); p.sx += .1 - .12 * u; p.hrz = -.12 * s * u; p.nx = -.35;
    const x = K(u, 0, -.2, .35, -.18, .75, -.2, 1, -.18) * s, y = K(u, 0, 1.15, .35, 1.55, .75, 2.5, 1, 2.55), z = K(u, 0, .35, .4, .3, .8, .42, 1, .4);
    if (u < .38) hands2(p, a, x, y, z); else if (s > 0) { handR(p, a, x, y, z); p.lax = -1.1; p.laz = .5; p.le = 1; } else { handL(p, a, x, y, z); p.rax = -1.1; p.raz = -.5; p.re = 1; }
    const lead = s > 0 ? 'rf' : 'lf', tr = s > 0 ? 'lf' : 'rf', k = bump(u, .1, .45, .85, 1); p[lead + 'y'] += .5 * k; p[lead + 'z'] += .28 * k; p[lead + 'p'] = .5 * k; p[tr + 'z'] -= .14 * k; p[tr + 'p'] = .8 * k;
    if (t > .62) { a.ball = [x, y, z]; p.rw = .7; }
  },
  dunk(p, t, a, o) {
    const u = clamp(t / .72), two = o.two, hang = t > .72 ? 1 - ss(.35, .6, t - .72) : 1; p.nx = -.25; p.sx += K(u, 0, .2, .45, -.28, .8, .1, 1, .42) * hang;
    const x = K(u, 0, -.1, .4, -.26, .8, -.12, 1, -.1), y = K(u, 0, 1.2, .42, 2.35, .72, 2.62, 1, 2.32), z = K(u, 0, .35, .42, -.12, .75, .2, 1, .58);
    if (two || u < .2) { hands2(p, a, two ? 0 : x, y, z); } else { handR(p, a, x, y, z); p.lax = -1.9; p.laz = .7; p.le = .7; }
    p.wr *= hang; if (two) p.wl *= hang; if (u >= 1) { p.rw = .9; p.rtz = .5; p.rty = 2.3; }
    const k = bump(u, .1, .5, 1.2, 1.4) * hang; p.rfy += .42 * k; p.rfz -= .2 * k; p.lfy += .5 * k; p.lfz += .16 * k; p.lk = .4 * k; p.rk = .4 * k; p.rfp = .9 * k; p.lfp = .5 * k;
  },
  hook(p, t, a) { const u = clamp(t / .5); p.sy = -.9 * u; p.hry = -.5 * u; p.nx = -.2; const y = K(u, 0, 1.3, 1, 2.55), x = K(u, 0, -.1, .5, -.55, 1, -.2); if (u < .3) hands2(p, a, x, y, .3); else { handR(p, a, x, y, .15); p.lax = -1.2; p.laz = .6; p.le = 1.4; } },
  pass(p, t, a, o) {
    const e = ss(.05, .17, t), b = ss(.3, .55, t); p.sx += .1 + .14 * e * (1 - b); p.hy -= .08; p.lfz += .16 * e * (1 - b);
    if (o.kind === 'overhead') { hands2(p, a, 0, lerp(2.15, 2.05, e), lerp(-.02, .5, e), 1 - b); } else if (o.kind === 'bounce') hands2(p, a, 0, lerp(1.25, 1.0, e), lerp(.3, .72, e), 1 - b);
    else hands2(p, a, 0, lerp(1.38, 1.45, e), lerp(.28, .74, e), 1 - b); p.lw = p.rw = lerp(0, .7, e); p.lt = lerp(.5, -1, e); p.rt = -p.lt;
  },
  catch(p, t, a) { const e = ss(0, .18, t); p.hy -= .08; p.sx += .15; hands2(p, a, 0, lerp(1.42, 1.3, e), lerp(.6, .36, e)); },
  call4ball(p, t) { p.hy -= .08; p.sx += .12; p.ltx = .16; p.lty = 1.5; p.ltz = .42; p.rtx = -.16; p.rty = 1.5; p.rtz = .42; p.wl = p.wr = .85; p.lw = p.rw = -.7; p.lt = -.9; p.rt = .9; },
  guard(p, t, a, o) { const w = sin(t * 5.2) * .05; p.hy -= .2; p.sx += .3; p.hrx += .14; p.nx = -.25; p.lfx += .16; p.rfx -= .16; if (!o.tight) { p.lax = -.62 + w; p.laz = .95; p.le = .75; p.rax = -.62 - w; p.raz = -.95; p.re = .75; p.lt = p.rt = 0; } else { p.lax = -1.25 + w * 2; p.laz = .5; p.le = .7; p.rax = -.8 - w; p.raz = -1; p.re = .5; } p.lw = p.rw = -.4; },
  contest(p, t, a, o) { const s = o.side || 1, k = bump(t, 0, .12, .4, .65), A = s > 0 ? 'r' : 'l', B = s > 0 ? 'l' : 'r'; p.nx = -.2; p.sx -= .05 * k; p[A + 'tx'] = -.2 * s; p[A + 'ty'] = 2.35; p[A + 'tz'] = .4; p['w' + A] = k; p[A + 'c'] = 0; p[B + 'ax'] = -.8; p[B + 'az'] = (s > 0 ? 1 : -1) * .9; p[B + 'e'] = .6; },
  block(p, t, a, o) { const k = bump(t, 0, .16, .42, .8), sw = ss(.2, .34, t); p.nx = -.35; p.sx += lerp(-.18, .25, sw) * k; p.rtx = lerp(-.24, .0, sw); p.rty = 2.42; p.rtz = lerp(.05, .55, sw); p.wr = k; p.rw = lerp(-.6, .8, sw); p.lax = -2.1 * k; p.laz = .5; p.le = .5; p.lfp = p.rfp = .7 * k; p.rfz -= .15 * k; p.rfy += .1 * k; },
  steal(p, t, a, o) { const s = o.side || 1, k = bump(t, 0, .1, .2, .45), A = s > 0 ? 'r' : 'l'; p.hy -= .2; p.sx += .42 * k + .1; p.sy = .35 * s * k; p[A + 'tx'] = -.05 * s; p[A + 'ty'] = 1.0; p[A + 'tz'] = .85; p['w' + A] = k; p[A + 'fz'] += .3 * k; },
  rebound(p, t, a, o) { const k = ss(0, .15, t), d = ss(.42, .75, t); p.nx = -.45 * (1 - d); hands2(p, a, 0, lerp(2.45, 1.45, d), lerp(.2, .32, d), k); p.lfp = p.rfp = .6 * (1 - d); p.lk = p.rk = .3; p.lfx += .1; p.rfx -= .1; },
  boxout(p, t) { p.hy -= .2; p.sx += .3; p.lax = -.2; p.laz = 1.15; p.le = .9; p.rax = -.2; p.raz = -1.15; p.re = .9; p.lfx += .2; p.rfx -= .2; },
  screen(p, t) { p.hy -= .08; p.lfx += .18; p.rfx -= .18; p.ltx = -.05; p.lty = 1.18; p.ltz = .22; p.rtx = .05; p.rty = 1.16; p.rtz = .27; p.wl = p.wr = 1; },
  stumble(p, t) { const k = bump(t, 0, .12, .35, .9); p.sx -= .5 * k; p.hrx -= .22 * k; p.hy -= .18 * k; p.hz -= .15 * k; p.lax = -1.2 * k; p.laz = 1 * k; p.rax = -1 * k; p.raz = -1.1 * k; p.rfz -= .4 * k; },
  fall(p, t) { const k = bump(t, 0, .4, 1.4, 2.3); p.hy -= .82 * k; p.hrx -= .75 * k; p.sx += .3 * k; p.hz -= .25 * k; p.lax = .6 * k; p.laz = .5 * k; p.rax = .6 * k; p.raz = -.5 * k; p.le = p.re = .3; p.lfz += .55 * k; p.rfz += .4 * k; },
  jumpball(p, t) { const k = bump(t, .0, .3, .9, 1.4); p.rtx = -.1; p.rty = 2.48; p.rtz = .22; p.wr = k; p.nx = -.5 * k; p.lfp = p.rfp = .7 * k; p.lax = .4 * k; },
  // reactions
  fistpump(p, t) { const k = bump(t, 0, .15, .9, 1.3), j = Math.abs(sin(t * 7)) * k; p.hy -= .1 * k; p.sx += .15 * k - .1 * j; p.rax = -1.0 * k - .3 * j; p.re = 2.1 * k; p.rc = 1.3; p.lc = 1.2; p.lax = -.5 * k; p.le = 1.7 * k; p.raz = -.25; },
  flex(p, t) { const k = bump(t, 0, .25, 1.5, 1.9); p.sx -= .12 * k; p.nx = -.1 * k; for (const [s, q] of [['l', 1], ['r', -1]]) { p[s + 'ax'] = -.25 * k; p[s + 'az'] = q * 1.35 * k; p[s + 'e'] = 2.2 * k; p[s + 't'] = -q * 1.5 * k; p[s + 'c'] = 1.4; } },
  threes(p, t) { const k = bump(t, 0, .2, 1.5, 1.9); p.rtx = -.42; p.rty = 2.1; p.rtz = .25; p.wr = k; p.rc = .15; p.nx = -.12 * k; p.sy = -.15 * k; },
  shush(p, t) { const k = bump(t, 0, .2, 1.1, 1.5); p.rtx = -.02; p.rty = 1.78; p.rtz = .27; p.wr = k; p.rc = .5; },
  chest(p, t) { const b = Math.max(0, sin(t * 10)) * bump(t, 0, .1, 1, 1.3); p.rtx = .03; p.rty = 1.52; p.rtz = .24 + .12 * b; p.wr = bump(t, 0, .15, 1, 1.4); p.rc = 1.3; },
  handsup(p, t) { const k = ss(0, .3, t), w = sin(t * 5) * .1; p.lax = -2.9 * k; p.laz = (.35 + w) * k; p.rax = -2.9 * k; p.raz = (-.35 + w) * k; p.le = p.re = .2; p.nx = -.2 * k; },
  jumpjoy(p, t) { ACTIONS.handsup(p, t); const j = Math.abs(sin(t * 6.5)); a_jump(p, j * .28); p.rc = p.lc = 1.2; },
  clap(p, t) { const c = Math.abs(sin(t * 8)); p.ltx = .035 + .13 * c; p.rtx = -.035 - .13 * c; p.lty = p.rty = 1.45; p.ltz = p.rtz = .36; p.wl = p.wr = 1; p.lt = .2; p.rt = -.2; p.lw = p.rw = -.25; },
  highfive(p, t, a, o) { const k = bump(t, 0, .2, .4, .7); p.rtx = -.2; p.rty = 2.0; p.rtz = lerp(.2, .5, k); p.wr = k; p.rw = -.3; },
  dejected(p, t) { const k = ss(0, .5, t); p.sx += .25 * k; p.nx = .4 * k; p.ltx = .03; p.lty = 2.03; p.ltz = .12; p.rtx = -.03; p.rty = 2.03; p.rtz = .12; p.wl = p.wr = k * .95; p.lpo = p.rpo = -.6; },
  hips(p, t) { p.lax = .35; p.laz = .95; p.le = 1.75; p.lt = 1.2; p.rax = .35; p.raz = -.95; p.re = 1.75; p.rt = -1.2; p.sz += sin(t * .8) * .03; },
  fold(p) { p.ltx = -.14; p.lty = 1.43; p.ltz = .27; p.rtx = .14; p.rty = 1.36; p.rtz = .24; p.wl = p.wr = 1; p.lt = 1; p.rt = -1; p.lc = p.rc = .4; },
  wave(p, t) { const k = ss(0, .25, t); p.rax = -.3 * k; p.raz = -2.45 * k; p.re = .35 + (.35 * sin(t * 8)); p.rt = 1.2 * k; p.rc = 0; },
  point(p, t, a, o) { const k = bump(t, 0, .18, o.hold ?? .9, (o.hold ?? .9) + .3); p.rtx = -.25; p.rty = 1.72; p.rtz = .72; p.wr = k; p.rc = .7; p.sy = .2 * k; },
  talk(p, t) { const s = sin(t * 2.3), c = sin(t * 3.1 + 1); p.ltx = .24 + .06 * s; p.lty = 1.24 + .1 * c; p.ltz = .36; p.rtx = -.24 + .05 * c; p.rty = 1.28 + .13 * s; p.rtz = .38; p.wl = p.wr = .9; p.lt = -.7; p.rt = .7; p.nx = .06 * sin(t * 4); p.ny = .12 * sin(t * 1.1); p.lc = p.rc = .2; },
  yell(p, t) { p.sx += .16; p.ltx = .09; p.lty = 1.9; p.ltz = .27; p.rtx = -.09; p.rty = 1.9; p.rtz = .27; p.wl = p.wr = ss(0, .2, t); p.lt = -.8; p.rt = .8; p.nx = -.12; },
  board(p, t) { p.sx += .32; p.hy -= .3; p.ltx = .2; p.lty = 1.15; p.ltz = .32; p.wl = 1; p.lt = -1; p.rtx = -.06 + .1 * sin(t * 3); p.rty = 1.27 + .05 * cos(t * 4); p.rtz = .42; p.wr = 1; p.rc = .8; p.nx = .32; },
  mic(p, t, a, o) { p.rtx = -.04; p.rty = 1.76; p.rtz = .27; p.wr = 1; p.rc = 1.1; p.nx = .05 * sin(t * 5); if (o.gest) { p.ltx = .3 + .08 * sin(t * 1.7); p.lty = 1.35 + .12 * sin(t * 2.3); p.ltz = .42; p.wl = 1; p.lt = -.6; } },
  sit(p, t, a, o) { a.sit = 1; p.sx += .1 + sin(t * .7 + (o.ph || 0)) * .02; const m = o.mood || 0; if (m > 0) ACTIONS.clap(p, t + (o.ph || 0)); else { p.ltx = .17; p.lty = a.seatY + .17; p.ltz = .33; p.rtx = -.17; p.rty = a.seatY + .17; p.rtz = .33; p.wl = p.wr = 1; p.lt = .4; p.rt = -.4; } },
  desk(p, t, a, o) { a.sit = 1; p.sx += .12; const k = sin(t * 9) * .02; p.ltx = .15; p.lty = .98 + k; p.ltz = .5; p.rtx = -.15; p.rty = .98 - k; p.rtz = .5; p.wl = p.wr = 1; p.nx = .1; },
  console(p, t, a, o) { p.sx += .18; const k = sin(t * 3); p.ltx = .24; p.lty = 1.12; p.ltz = .52; p.rtx = -.2 + .08 * k; p.rty = 1.12 + .03 * Math.abs(sin(t * 8)); p.rtz = .54; p.wl = p.wr = 1; p.lt = -1.1; p.rt = 1.1; p.hy += -.015 + .02 * sin(t * 4 * PI / 2); p.nx = .16; },
  serve(p, t) { const k = bump(t, 0, .25, .7, 1); p.sx += .15 * k; p.ltx = .15; p.lty = 1.22; p.ltz = .32 + .4 * k; p.rtx = -.15; p.rty = 1.22; p.rtz = .32 + .4 * k; p.wl = p.wr = Math.max(.4, k); p.lt = -1; p.rt = 1; },
  carry(p) { p.ltx = .2; p.lty = 1.2; p.ltz = .36; p.rtx = -.2; p.rty = 1.2; p.rtz = .36; p.wl = p.wr = 1; p.lt = -.9; p.rt = .9; },
  drink(p, t) { const k = bump(t % 4, .3, .8, 1.7, 2.2); p.rtx = lerp(-.24, -.05, k); p.rty = lerp(1.2, 1.76, k); p.rtz = lerp(.32, .24, k); p.wr = 1; p.rc = 1; p.nx = -.2 * k; },
  phone(p, t) { p.rtx = -.08; p.rty = 1.42; p.rtz = .33; p.wr = 1; p.rc = .8; p.nx = .4; },
  ticket(p, t) { const k = ss(0, .3, t); p.rtx = -.12; p.rty = 1.35; p.rtz = .3 + .28 * k; p.wr = 1; p.rc = .7; },
  armsout(p, t) { const k = ss(0, .4, t); p.laz = 1.5 * k; p.raz = -1.5 * k; p.lfx += .13 * k; p.rfx -= .13 * k; p.le = p.re = .08; p.lc = p.rc = 0; },
  broom(p, t) { const k = sin(t * 3.2); p.sx += .22; p.hry = .3; p.ltx = .12 + .08 * k; p.lty = 1.42; p.ltz = .32; p.rtx = -.06 + .14 * k; p.rty = 1.02; p.rtz = .36; p.wl = p.wr = 1; p.lc = p.rc = 1.2; },
  crouchwork(p, t) { p.hy -= .5; p.sx += .5; p.lfz += .2; p.rfz -= .18; p.rfp = .6; const k = sin(t * 7) * .05; p.ltx = .14; p.lty = .72 + k; p.ltz = .5; p.rtx = -.14; p.rty = .72 - k; p.rtz = .5; p.wl = p.wr = 1; },
  wand(p, t) { const k = sin(t * 3); p.rtx = -.15; p.rty = 1.25 + .35 * k; p.rtz = .55; p.wr = 1; p.rc = 1.2; p.lax = -.3; p.le = .4; },
  // traffic control: o.dir = 'stop' | 'go' | 'left' | 'right'
  traffic(p, t, a, o) { if (o.dir === 'stop') { p.rtx = -.15; p.rty = 1.8; p.rtz = .66; p.wr = 1; p.rw = -1.1; p.lax = 0; } else if (o.dir === 'left') { p.laz = 1.5; p.le = .05; p.rtx = .1 + .35 * sin(t * 5); p.rty = 1.62; p.rtz = .4; p.wr = 1; } else { p.raz = -1.5; p.re = .05; p.ltx = -.1 + .35 * sin(t * 5); p.lty = 1.62; p.ltz = .4; p.wl = 1; } },
  cannon(p, t) { const k = t < .12 ? -t : -.12 * (1 - ss(.12, .5, t)); p.lfz += .16; p.rfz -= .16; p.ltx = .1; p.lty = 1.62; p.ltz = .62 + k; p.rtx = -.17; p.rty = 1.5; p.rtz = .28 + k; p.wl = p.wr = 1; p.lc = p.rc = 1; p.sy = .3; p.sx -= .1 - k; },
  throwT(p, t) { const u = clamp(t / .5); p.sy = lerp(-.5, .5, ss(.3, .7, u)); p.rtx = -.28; p.rty = K(u, 0, 1.5, .4, 2.1, 1, 1.8); p.rtz = K(u, 0, .1, .4, -.25, 1, .6); p.wr = 1; },
  // referee signals
  refIdle(p, t) { p.lax = .22; p.laz = .2; p.rax = .22; p.raz = -.2; p.le = p.re = .3; },
  whistle(p, t) { p.rax = -.2; p.raz = -2.85; p.re = .05; p.rc = 1.4; p.ltx = .02; p.lty = 1.82; p.ltz = .24; p.wl = 1; },
  foulcall(p, t) { ACTIONS.whistle(p, t); if (t > .7) { p.raz = -.4; p.rax = -.4; p.re = 1.8; p.wl = 0; p.lax = -.5; p.le = 1.7; p.lt = -.8; p.rtx = -.05; p.rty = 1.42; p.rtz = .32; p.wr = 1; } },
  travelcall(p, t) { p.lax = -1.1; p.rax = -1.1; p.le = p.re = 1.25; const c = t * 9; p.ltx = .1; p.lty = 1.42 + .1 * sin(c); p.ltz = .36 + .1 * cos(c); p.rtx = -.1; p.rty = 1.42 - .1 * sin(c); p.rtz = .36 - .1 * cos(c); p.wl = p.wr = 1; p.lc = p.rc = 1.3; },
  threeAtt(p) { p.rax = -.15; p.raz = -2.6; p.re = .1; p.rc = .15; },
  threeGood(p) { p.lax = -.1; p.laz = 2.8; p.rax = -.1; p.raz = -2.8; p.le = p.re = .08; },
  pointdir(p, t, a, o) { const s = o.side || 1; if (s > 0) { p.laz = 1.55; p.le = 0; p.lc = .4; } else { p.raz = -1.55; p.re = 0; p.rc = .4; } p.ny = s * .8; },
  noscore(p, t) { const k = sin(t * 7); p.lax = p.rax = -1; p.laz = .15 - .55 * k; p.raz = -.15 + .55 * k; p.le = p.re = .1; p.lt = -1.4; p.rt = 1.4; },
  timeoutT(p) { p.ltx = .0; p.lty = 1.62; p.ltz = .36; p.rtx = -.02; p.rty = 1.5; p.rtz = .36; p.wl = p.wr = 1; p.lt = -1.5; },
  tossup(p, t, a) { const k = bump(t, 0, .25, .5, 1.1); handR(p, a, -.05, lerp(1.45, 2.4, k), .42); p.lax = .4; p.hy -= .08 * (1 - k); },
  // dances, 8 counts at ~2 beats/s; o.b is the beat clock
  dance1(p, t, a, o) { const b = (o.b ?? t * 2) * PI, s = sin(b), c = Math.abs(sin(b)); p.hx = .09 * s; p.hy -= .1 + .05 * c; p.hrz = .1 * s; p.sz = -.16 * s; p.sy = .3 * s; p.lax = -1 - .6 * s; p.le = 1.4; p.laz = .5; p.rax = -1 + .6 * s; p.re = 1.4; p.raz = -.5; p.lc = p.rc = 1; p.lfx += .1; p.rfx -= .1; p.lfp = s > 0 ? 0 : .4 * c; p.rfp = s > 0 ? .4 * c : 0; p.nx = .15 * cos(b * 2); },
  dance2(p, t, a, o) { const b = (o.b ?? t * 2) * PI, s = sin(b), up = s > 0; p.hy -= .08; p.hx = .06 * s; p.sz = .12 * s; p.sy = -.25 * s; if (up) { p.rax = -.2; p.raz = -2.5; p.re = .2; p.lax = -.3; p.le = 1.8; p.laz = .8; } else { p.lax = -.2; p.laz = 2.5; p.le = .2; p.rax = -.3; p.re = 1.8; p.raz = -.8; } p.lfx += .14; p.rfx -= .14; p.lfy += up ? 0 : .1; p.rfy += up ? .1 : 0; },
  dance3(p, t, a, o) { const b = (o.b ?? t * 2) * PI, s = sin(b * 2); p.sx += .3; p.hy -= .16; p.nx = -.15; p.hx = .05 * sin(b); p.ltx = .28 * s; p.lty = 1.1; p.ltz = .35; p.rtx = .28 * s; p.rty = 1.02; p.rtz = .32; p.wl = p.wr = 1; p.hrz = -.12 * s; p.sz = .1 * s; p.lc = p.rc = 1.3; },
  spin(p, t, a, o) { p.hry = -t * PI * 2 / .8; p.lax = -1.4; p.laz = .8; p.rax = -1.4; p.raz = -.8; p.le = p.re = .9; p.lfx -= .04; p.rfx += .04; p.lfp = p.rfp = .5; a.noSmooth = 1; },
  bow(p, t) { const k = bump(t, 0, .4, .9, 1.4); p.sx += 1 * k; p.hz -= .16 * k; p.nx = .3 * k; p.rtx = .05; p.rty = 1.15; p.rtz = .35; p.wr = k; p.laz = .7 * k; p.lax = .5 * k; },
  trophy(p, t, a) { const k = ss(0, .8, t), b = sin(t * 5) * .05; hands2(p, a, 0, lerp(1.35, 2.42, k) + b, lerp(.36, .14, k), 1, .15); p.nx = -.3 * k; },
};
function a_jump(p, y) { p.hy += y; p.lfy += y; p.rfy += y; p.lfp = p.rfp = .5 * Math.min(1, y * 5); }
export const ACTION_LEN = { pass: .55, catch: .3, steal: .5, block: .85, contest: .7, rebound: .8, pumpfake: .55, stumble: .9, fall: 2.3, fistpump: 1.35, flex: 1.9, threes: 1.9, shush: 1.5, chest: 1.4, highfive: .75, layup: 1, dunk: 1.35, hook: .8, bow: 1.4, spin: .8, throwT: .6, jumpball: 1.4, tossup: 1.1, serve: 1 };

const DOWN = new T.Vector3(0, -1, 0);
const V = Array.from({ length: 12 }, () => new T.Vector3()), Q = Array.from({ length: 10 }, () => new T.Quaternion()), E = new T.Euler(), M4 = new T.Matrix4();

export class Animator {
  constructor(human) {
    this.h = human; this.cur = blank(); this.tgt = blank(); this.phase = Math.random(); this.t = Math.random() * 50; this.first = true;
    this.k = human.jp.headT.y / 2.1406; this.vx = this.vz = 0; this.action = null; this.at = 0; this.stance = 'idle'; this.look = [0, 0]; this.ball = null; this.seat = .47; this.y = 0; this.opt = {}; this.dribble = null;
    this.feet = human.jp.footL.x * .62;
  }
  play(name, opt = {}, keep) { if (keep && this.action === name) { Object.assign(this.opt, opt); return; } this.action = name; this.opt = opt; this.at = 0; }
  stop() { this.action = null; }
  get busy() { return this.action && this.at < (ACTION_LEN[this.action] ?? Infinity); }
  // vx, vz: velocity in the character's own frame, metres per second
  update(dt, vx = 0, vz = 0, yawRate = 0) {
    dt = Math.min(dt, .1); const h = this.h, p = this.tgt, sc = h.scale * this.k; this.t += dt; this.at += dt; this.sit = 0; this.noSmooth = 0; this.seatY = this.seat / h.scale; this.ball = null;
    if (this.action && ACTION_LEN[this.action] && this.at > ACTION_LEN[this.action]) this.action = null;
    for (const k of KEYS) p[k] = 0;
    this.vx += (vx / sc - this.vx) * Math.min(1, dt * 14); this.vz += (vz / sc - this.vz) * Math.min(1, dt * 14);
    const turn = Math.min(1.2, Math.abs(yawRate) * .22), v = Math.hypot(this.vx, this.vz), mv = Math.max(v, turn), run = clamp((v - 1.4) / 5), side = v > .1 ? Math.abs(this.vx) / v : 0, def = this.stance === 'def';
    const back = this.vz < -.3 ? 1 : 0, br = sin(this.t * 1.7);
    // ---- locomotion
    let Tc = lerp(1.08, .6, clamp(v / 7)), D = lerp(.64, .27, clamp((v - .8) / 5.6)); if (def || side > .7 || back) { Tc = lerp(.8, .46, clamp(v / 5)); D = lerp(.62, .46, clamp(v / 5)); }
    if (mv > .06) this.phase = (this.phase + dt / Tc) % 1; const act = ss(.04, .35, mv), dx = v > .05 ? this.vx / v : 0, dz = v > .05 ? this.vz / v : 0, S = v * Tc * D;
    const fx = this.feet * lerp(1.25, .55, run * (1 - side)) + (def ? .06 : 0);
    for (const [f, s, off] of [['lf', 1, 0], ['rf', -1, .5]]) {
      const ph = (this.phase + off) % 1; let a = 0, y = 0, pt = 0;
      if (ph < D) { const u = ph / D; a = (.5 - u) * S; pt = run > .05 || v > .5 ? ss(.62, 1, u) * lerp(.35, .85, run) * (back ? 0 : 1) - (1 - ss(0, .2, u)) * .22 * (1 - run) : 0; }
      else { const u = (ph - D) / (1 - D), e = u * u * (3 - 2 * u); a = (e - .5) * S; y = sin(PI * Math.pow(u, lerp(.9, .7, run))) * lerp(.07, def || side > .7 ? .09 : .46, run); pt = lerp(.55, 1.25, run) * (1 - ss(.1, .75, u)) * (back ? 0 : 1) - .25 * ss(.7, 1, u); if (def || side > .7) pt *= .3; }
      p[f + 'x'] = s * fx + dx * a * act; p[f + 'z'] = dz * a * act + (this.stance === 'idle' ? s * .025 : 0) - .03; p[f + 'y'] = y * act * (turn > v ? .6 : 1); p[f + 'p'] = pt * act * Math.max(.25, Math.abs(dz)); p[f + 'w'] = s * lerp(.2, .04, run);
    }
    const c1 = cos(this.phase * 2 * PI), s1 = sin(this.phase * 2 * PI), amp = act * clamp(v / 3);
    p.hy = -.012 - .02 * act - lerp(0, .07, run) + cos(this.phase * 4 * PI - lerp(.4, 2.2, run)) * lerp(.018, .045, run) * act; p.hx = -s1 * .02 * act; p.hry = c1 * .13 * amp * dz; p.hrz = s1 * .035 * act;
    p.hrx = lerp(0, .1, run) * dz + .02; p.sx = .02 + br * .008 + lerp(0, .16, run) * Math.max(0, dz) - .06 * back; p.sy = -c1 * .24 * amp * dz; p.sz = -dx * .1 * run - s1 * .03 * act; p.cl = p.cr = br * .01;
    const sw = c1 * lerp(.42, .95, run) * act * clamp(v / 1.2) * (.35 + .65 * Math.abs(dz)) * Math.sign(dz || 1);
    p.lax = .06 + sw - .12 * run; p.rax = .06 - sw - .12 * run; p.laz = lerp(.17, .24, run); p.raz = -p.laz; p.le = lerp(.28, 1.5, run) - Math.min(0, sw) * -.25; p.re = lerp(.28, 1.5, run) - Math.min(0, -sw) * -.25; p.lc = p.rc = lerp(.32, .75, run); p.lt = .15; p.rt = -.15; p.nx = -lerp(.02, .12, run);
    if (this.stance === 'idle' && !this.action) { p.hx += sin(this.t * .55) * .025; p.hrz += sin(this.t * .55) * .025; p.sz -= sin(this.t * .55) * .03; p.ny += sin(this.t * .37) * .2; }
    if (this.stance === 'ready') { p.hy -= .07; p.sx += .16; p.lax -= .35; p.rax -= .35; p.le += .6; p.re += .6; p.lfx += .05; p.rfx -= .05; }
    if (def) ACTIONS.guard(p, this.t, this, this.opt);
    if (this.stance === 'post') ACTIONS.boxout(p, this.t);
    // ---- dribble: {f: 0..1 bounce phase, side: 1 right / -1 left, cross: 0..1 blend across}
    if (this.dribble && (!this.action || this.action === 'point')) {
      const d = this.dribble, lo = d.low || 0, H = lerp(1.12, .72, lo) - .1 * run, b = Math.abs(cos(d.f * PI)), y = .125 / this.k / h.scale + (H - .13) * Math.pow(b, .62), sd = d.side, x = -sd * lerp(.4, .34, run) * (d.x ?? 1), z = lerp(.24, .52, run) - (d.behind || 0) * .5;
      this.ball = [x, y, z]; const hy = Math.max(y + .1, H - .12), A = sd > 0 ? 'r' : 'l', O = sd > 0 ? 'l' : 'r', w = this.h.jp['uarm' + (sd > 0 ? 'R' : 'L')];
      p[A + 'tx'] = x * .97; p[A + 'ty'] = hy + .03; p[A + 'tz'] = z - .12; p['w' + A] = 1; p[A + 'w'] = lerp(-.5, .35, 1 - b); p[A + 'c'] = .15; p[A + 't'] = (sd > 0 ? 1 : -1) * 1.35; p[A + 'po'] = -.25;
      p[O + 'ax'] = -.55 + (O === 'l' ? sw : -sw) * .4; p[O + 'az'] = (O === 'l' ? 1 : -1) * .6; p[O + 'e'] = 1.15; p.hy -= lerp(.1, .24, lo); p.sx += lerp(.16, .3, lo); p.lfx += .05; p.rfx -= .05; p.nx -= .2;
    }
    if (this.y > .02 && !this.action) { p.lfp = p.rfp = .6; p.lfz -= .08; p.lk = p.rk = .2; }
    if (this.action) ACTIONS[this.action]?.(p, this.at, this, this.opt);
    p.ny += this.look[0]; p.nx += this.look[1];
    if (this.sit || this.seated) { this.seatY = (this.seat / h.scale); p.hy = this.seatY + .11 - h.standY; p.hz = -.1; p.lfz = .36; p.rfz = .36; p.lfx = .15; p.rfx = -.15; p.lfy = p.rfy = 0; p.lfp = p.rfp = 0; p.hx = 0; p.hrx = -.05; }
    // ---- smoothing
    const c = this.cur, kA = this.first || this.noSmooth ? 1 : 1 - Math.exp(-dt * 15), kF = this.first ? 1 : 1 - Math.exp(-dt * 34); this.first = false;
    for (const k of KEYS) c[k] += (p[k] - c[k]) * (FAST.has(k) ? kF : kA);
    this.solve(c);
  }
  solve(c) {
    const h = this.h, b = h.b, k = this.k, R = h.rest, idx = n => h.bones.indexOf(b[n]);
    b.hips.position.set(c.hx * k, h.standY * .985 + c.hy * k, c.hz * k + h.jp.hips.z * .4); b.hips.rotation.set(c.hrx, c.hry, c.hrz, 'YXZ');
    b.spine.rotation.set(c.sx * .5, c.sy * .45, c.sz * .5, 'YXZ'); b.chest.rotation.set(c.sx * .5, c.sy * .55, c.sz * .5, 'YXZ');
    b.neck.rotation.set(c.nx * .4 - (c.sx + c.hrx) * .32, c.ny * .4 - c.sy * .3, 0, 'YXZ'); b.head.rotation.set(c.nx * .6 - (c.sx + c.hrx) * .38, c.ny * .6 - c.sy * .4 - c.hry * .4, c.nz - c.sz * .5, 'YXZ');
    // root-space transforms of the trunk
    const qH = Q[0].copy(b.hips.quaternion), qS = Q[1].copy(qH).multiply(b.spine.quaternion), qC = Q[2].copy(qS).multiply(b.chest.quaternion), pC = V[0].copy(b.spine.position).applyQuaternion(qH).add(b.hips.position); pC.add(V[1].copy(b.chest.position).applyQuaternion(qS));
    for (const s of ['L', 'R']) {
      const l = s === 'L' ? 'l' : 'r', sg = s === 'L' ? 1 : -1, w = clamp(c['w' + l]);
      // shoulders ride up as the arm goes overhead
      const hiFK = clamp((Math.abs(c[l + 'ax']) + Math.abs(c[l + 'az']) - 1.3) / 1.6), hiIK = clamp((c[l + 'ty'] - 1.7) / .6), raise = lerp(hiFK, hiIK, w); b['clav' + s].rotation.set(0, 0, sg * (raise * .42 - .05), 'XYZ');
      const qK = Q[3].copy(qC).multiply(b['clav' + s].quaternion), oS = V[1].copy(b['clav' + s].position).applyQuaternion(qC).add(pC); oS.add(V[2].copy(b['uarm' + s].position).applyQuaternion(qK));
      E.set(c[l + 'ax'], c[l + 'ay'], c[l + 'az'], 'XZY'); const qU = Q[4].copy(qC).multiply(Q[5].setFromEuler(E)); const qF = Q[6].setFromAxisAngle(V[3].set(1, 0, 0), -Math.max(.06, c[l + 'e']));
      if (w > .001) {
        const tg = V[4].set(c[l + 'tx'] * k, c[l + 'ty'] * k, c[l + 'tz'] * k), po = c[l + 'po'], pole = V[5].set(sg * lerp(.75, .25, clamp(po)), -.75 + (po < 0 ? 1.2 * -po : 0), po > 0 ? lerp(-.55, .9, po) : -.55).applyQuaternion(qC);
        twoBone(oS, tg, h.len.ua, h.len.fa, pole, -1, Q[7], Q[8]); Q[8].premultiply(Q[9].copy(Q[7]).invert()); qU.slerp(Q[7], w); qF.slerp(Q[8], w);
      }
      b['uarm' + s].quaternion.copy(Q[9].copy(qK).invert().multiply(qU)); const tw = c[l + 't'];
      b['farm' + s].quaternion.copy(qF).multiply(Q[9].setFromAxisAngle(DOWN, -tw * .5)); b['hand' + s].rotation.set(-c[l + 'w'] * 1, 0, 0, 'XZY'); b['hand' + s].quaternion.premultiply(Q[9].setFromAxisAngle(DOWN, -tw * .5));
      const cu = c[l + 'c']; b['fingA' + s].rotation.z += (-sg * cu * .8 - b['fingA' + s].rotation.z); b['fingB' + s].rotation.z += (-sg * cu - b['fingB' + s].rotation.z);
      // ---- legs
      const f = l + 'f', oT = V[6].copy(b['thigh' + s].position).applyQuaternion(qH).add(b.hips.position), pt = c[f + 'p'], yw = c[f + 'w'] + c.hry * .5, lift = pt > 0 ? sin(Math.min(pt, 1.4)) * .17 : -sin(pt) * .05;
      const an = V[7].set(c[f + 'x'] * k, h.len.ankle + (c[f + 'y'] + lift) * k, c[f + 'z'] * k + (pt > 0 ? (1 - cos(pt)) * .12 * k : 0)), kp = V[8].set(sg * (.16 + c[l + 'k']) + sin(yw) * .6, .1, 1).applyAxisAngle(V[9].set(0, 1, 0), c.hry * .5);
      twoBone(oT, an, h.len.th, h.len.sh, kp, 1, Q[7], Q[8]); b['thigh' + s].quaternion.copy(Q[9].copy(qH).invert().multiply(Q[7])); b['shin' + s].quaternion.copy(Q[9].copy(Q[7]).invert().multiply(Q[8]));
      E.set(pt, yw, 0, 'YXZ'); b['foot' + s].quaternion.copy(Q[9].copy(Q[8]).invert().multiply(Q[7].setFromEuler(E))); b['toe' + s].rotation.x = pt > 0 && c[f + 'y'] < .05 ? -pt * .75 : 0;
    }
  }
  // world position of the ball for the current pose, if this pose holds one
  ballWorld(out) { if (!this.ball) return null; out.set(this.ball[0] * this.k, this.ball[1] * this.k, this.ball[2] * this.k); return this.h.root.localToWorld(out); }
}
// Aims bone A (origin o, length a) and bone B (length b) at target t. bend=+1 for
// knees (joint pushed towards pole), -1 for elbows. Outputs root-space rotations.
const tb = Array.from({ length: 8 }, () => new T.Vector3());
function twoBone(o, t, a, b, pole, bend, qa, qb) {
  const d = tb[0].subVectors(t, o); let L = d.length(); const mx = (a + b) * .999, mn = Math.abs(a - b) + .02; if (L < 1e-5) d.set(0, -1, 0), L = 1e-5; d.divideScalar(L); L = Math.min(mx, Math.max(mn, L));
  const pp = tb[1].copy(pole).addScaledVector(d, -pole.dot(d)); if (pp.lengthSq() < 1e-6) pp.set(0, 0, 1); pp.normalize();
  const ca = (a * a + L * L - b * b) / (2 * a * L), sa = Math.sqrt(Math.max(0, 1 - ca * ca)), j = tb[2].copy(d).multiplyScalar(a * ca).addScaledVector(pp, a * sa), e = tb[3].copy(d).multiplyScalar(L);
  const s1 = tb[4].copy(j).normalize(), s2 = e.sub(j).normalize(), fz = pp.multiplyScalar(bend);
  basis(s1, fz, qa); basis(s2, fz, qb);
}
function basis(seg, fwd, q) { const y = tb[5].copy(seg).negate(), x = tb[6].crossVectors(y, fwd).normalize(), z = tb[7].crossVectors(x, y); M4.makeBasis(x, y, z); q.setFromRotationMatrix(M4); }
