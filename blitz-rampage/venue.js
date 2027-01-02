// The stadium as a place you can walk: levels, walls, stairs, doors, elevators and the way from one spot to another.
// No rendering here, so it runs in Node. Positions are stadium coordinates, as in roles.js.
const { PI, sin, cos, abs, hypot, min, max, atan2, round } = Math, clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, t) => a + (b - a) * t, wrap = v => v - round(v);
export const W = 26.667;
const SX = 16.5, SZ = 49, lens = off => { const r = 17 + off; return [2 * SZ, r * PI / 2, 2 * SX, r * PI / 2, 2 * SZ, r * PI / 2, 2 * SX, r * PI / 2]; };
export const around = off => lens(off).reduce((p, c) => p + c); // once round the building at that offset, in yards
export function path(t, off) { // rounded rectangle around the field, t in 0..1; returns x, z and the outward angle
  const a = 33.5 + off, b = 66 + off, r = 17 + off, L = lens(off), tot = around(off); let d = ((t % 1) + 1) % 1 * tot, i = 0; while (d > L[i]) d -= L[i++]; const k = d / L[i], q = i >> 1, C = [[SX, SZ], [-SX, SZ], [-SX, -SZ], [SX, -SZ]][q];
  let x, z, n; if (i % 2 === 0) { n = q * PI / 2; const e = [[a, -SZ, a, SZ], [SX, b, -SX, b], [-a, SZ, -a, -SZ], [-SX, -b, SX, -b]][q]; x = lerp(e[0], e[2], k); z = lerp(e[1], e[3], k); } else { n = (q + k) * PI / 2; x = C[0] + cos(n) * r; z = C[1] + sin(n) * r; } return [x, z + 50, n];
}
export function unpath(x, z0) { // the other way: how far round and how far out a spot is
  const z = z0 - 50, px = abs(x), pz = abs(z), cx = px - SX, cz = pz - SZ; let off, i, k;
  if (cx > 0 && cz > 0) { off = hypot(cx, cz) - 17; const n = (atan2(Math.sign(z) * cz, Math.sign(x) * cx) + 2 * PI) % (2 * PI), q = Math.floor(n / (PI / 2)) % 4; i = q * 2 + 1; k = n / (PI / 2) - q; }
  else if (px - 33.5 > pz - 66) { off = px - 33.5; const u = clamp(z / SZ, -1, 1); i = x > 0 ? 0 : 4; k = x > 0 ? (u + 1) / 2 : (1 - u) / 2; } else { off = pz - 66; const u = clamp(x / SX, -1, 1); i = z > 0 ? 2 : 6; k = z > 0 ? (1 - u) / 2 : (u + 1) / 2; }
  const L = lens(max(off, -12)); let d = L[i] * k; for (let j = 0; j < i; j++) d += L[j]; return { t: d / around(max(off, -12)), off };
}
export const PERIM = 355; // yards around the track in front of the wall
export const seatAt = (t, row, up) => { const [x, z, n] = path(t, up ? 15.2 + row + .5 : .5 + row * 1.05 + .55); return { x, y: up ? 14.6 + (row + 1) * .74 : 1 + (row + 1) * .56, z, n }; };
export const TUNNEL = { x: -13, z: -16, w: 6.4, h: 3.9, d: 11 }; // mouth of the home tunnel, behind the near end zone
export const inTunnel = (x, y, z) => z < TUNNEL.z + 1.2 && z > TUNNEL.z - TUNNEL.d && abs(x - TUNNEL.x) < TUNNEL.w / 2 + 1.1 && y < TUNNEL.h + 1.6;

// ---------- levels ----------
export const AISLES = 40, aisleT = k => (k + .035) / AISLES, aisleOf = t => ((round(t * AISLES - .035) % AISLES) + AISLES) % AISLES;
export const HALL = { a: 17.2, b: 26.6, y: 5.48, h: 3.5 }, SUITE = { a: 16.75, b: 22.5, y: 9.45, h: 3.3 }, PRESS = { x0: 62.9, x1: 70, z0: 28, z1: 72, y: 29.75, h: 3.9 }, LOCKER = { x0: -23, x1: -3, z0: -40.5, z1: -28, y: 0, h: 4 }, LOT = { x0: 68.6, x1: 133, z0: 8, z1: 92 }, TOP = 29.75;
const portT = k => aisleT(k), P0 = 9.3; // where an exit swallows you
const hit = k => { const [x, z] = path(aisleT(k), 8.6); return inTunnel(x, 5.48, z); };
export const PORTS = Array.from({ length: 20 }, (_, i) => i * 2 + 1).filter(k => !hit(k)), section = k => 101 + (k - 1) / 2; // odd aisles run into a concourse exit
const LANE = 51.65; export const inLane = z => abs(z - LANE) < 3; // the walking lane through the parked cars
const benchSide = (x, z) => abs(x) > 29 && z > 34 && z < 66.5;
export const GATES = Array.from({ length: AISLES }, (_, k) => k).filter(k => { const [x, z] = path(aisleT(k), -.5); return !benchSide(x, z) && !(z < -14 && abs(x - TUNNEL.x) < TUNNEL.w / 2 + 2); }); // steps over the wall
export const FLOORS = ['bowl', 'hall', 'suite', 'upper', 'press'], LEVEL = { bowl: 'Field level', locker: 'Locker room', hall: 'Concourse', suite: 'Suites', upper: 'Upper deck', press: 'Press box', lot: 'Parking lot' };
export const LIFTS = [[58.5, 38], [-13, -41], [-58.5, 46], [5, 141]].map(([x, z]) => aisleT(aisleOf(unpath(x, z).t))); // by the press box, the tunnel, the home side and the far end
const ringLift = (t, off) => { const [x, z] = path(t, off); return { x, z }; };
export const lifts = lv => lv === 'bowl' ? [{ x: TUNNEL.x + 2.3, z: -22, i: 1 }] : lv === 'press' ? [{ x: 69.3, z: 50, i: 0 }] : ['hall', 'suite', 'upper'].includes(lv) ? LIFTS.map((t, i) => ({ ...ringLift(t, lv === 'hall' ? HALL.b - .9 : lv === 'suite' ? SUITE.b - .9 : TOP), i })) : [];
export const GATE = { lot: { x: 69.6, z: 50 }, hall: ringLift(unpath(60, 50).t, HALL.b - 1) };
export const indoors = (lv, z) => ['hall', 'suite', 'press', 'locker'].includes(lv) || lv === 'bowl' && z < TUNNEL.z - .5;
const inHole = (x, z) => z < TUNNEL.z + .9 && abs(x - TUNNEL.x) < TUNNEL.w / 2;
export const onField = p => abs(p.x) < W + .3 && p.z > -10.3 && p.z < 110.3; // the playing surface itself: people walk round it
export const crossesField = (a, b) => { for (let i = 1; i < 8; i++) if (onField({ x: lerp(a.x, b.x, i / 8), z: lerp(a.z, b.z, i / 8) })) return true; return false; };

export function height(lv, x, z) { // the ground under a spot
  if (lv === 'hall') return HALL.y; if (lv === 'suite') return SUITE.y; if (lv === 'press') return PRESS.y; if (lv === 'locker' || lv === 'lot') return 0; const { off } = unpath(x, z);
  if (lv === 'upper') return off >= 29.2 ? 25.7 : 15.34 + clamp(off - 15.7, 0, 14) * .74; if (inHole(x, z) || off < -1.5) return 0; return off < .6 ? clamp((off + 1.5) / 2.1, 0, 1) * 1.56 : 1.56 + clamp(off - 1, 0, 15) / 1.05 * .56;
}
// Walk from one spot towards another: returns where you end up, with the walls, seats and cars in the way
export function walkTo(lv, x0, z0, x, z, cars) {
  if (lv === 'press' || lv === 'locker') { const R = lv === 'press' ? PRESS : LOCKER; x = clamp(x, R.x0 + .4, R.x1 - .4); z = clamp(z, R.z0 + .4, R.z1 - .4); if (lv === 'press') [x, z] = box(x, z, 63.2, 50, .5, 22); return [x, z]; }
  if (lv === 'lot') { x = clamp(x, LOT.x0, LOT.x1); z = clamp(z, LOT.z0, LOT.z1); [x, z] = box(x, z, 109.4, 50, .9, 1.9); for (const [cx, cz] of cars || []) if (abs(cx - x) < 4 && abs(cz - z) < 2.5) [x, z] = box(x, z, cx, cz, 2.85, 1.2); return [x, z]; }
  const u = unpath(x, z);
  if (lv === 'hall' || lv === 'suite') { const R = lv === 'hall' ? HALL : SUITE; let t = u.t, o = clamp(u.off, R.a + (lv === 'hall' ? .35 : 1.4), R.b - .7); for (const f of FOOT[lv]) { const s = wrap(t - f.t) * around(f.o); if (abs(s - f.s) >= f.w || abs(o - f.oc) >= f.h) continue; const [s2, o2] = box(s, o, f.s, f.oc, f.w, f.h); t = f.t + s2 / around(f.o); o = o2; } const p = path(t, o); return [p[0], p[1]]; } // the corridor, around the escalators
  const along = (k, o) => wrap(u.t - aisleT(k)) * around(o), at = (k, o, d) => { const p = path(aisleT(k) + d / around(o), o); return [p[0], p[1]]; }, old = unpath(x0, z0);
  if (lv === 'upper') { const k = aisleOf(u.t), o = clamp(u.off, 15.5, TOP + .1); if (o >= 29 && old.off >= 29) { const p = path(u.t, o); return [p[0], p[1]]; } const kk = old.off < 29 ? aisleOf(old.t) : k, d = along(kk, o), down = old.off - u.off > abs(wrap(u.t - old.t)) * around(29) * 1.2; if (old.off >= 29 && (abs(d) > .9 || !down)) { const p = path(u.t, 29.3); return [p[0], p[1]]; } return at(kk, o, clamp(d, -.55, .55)); }
  if (inHole(x0, z0) && z0 < TUNNEL.z + .3) { const w = TUNNEL.w / 2 - .45; return [clamp(x, TUNNEL.x - w, TUNNEL.x + w), max(z, TUNNEL.z - TUNNEL.d + .5)]; }
  if (old.off > -.6 && !inHole(x0, z0)) { const k = aisleOf(old.t), o = clamp(u.off, GATES.includes(k) ? -2 : .8, k % 2 && PORTS.includes(k) ? P0 + .3 : 15.9); if (o < -.6) return at(k, o, clamp(along(k, o), -.55, .55)); return at(k, o, clamp(along(k, o), -.55, .55)); } // in the seats: keep to the stairs
  for (const s of [-1, 1]) [x, z] = box(x, z, s * 31.4, 50, 2, 15.6); const v = unpath(x, z); if (v.off <= -.6 || inHole(x, z)) return [x, z];
  const k = aisleOf(v.t), d = wrap(v.t - aisleT(k)) * around(0); if (GATES.includes(k) && abs(d) < 1.1) return at(k, v.off, clamp(d, -.55, .55)); const p = path(v.t, -.62); return [p[0], p[1]];
}
const box = (x, z, cx, cz, w, h) => { const dx = x - cx, dz = z - cz; if (abs(dx) >= w || abs(dz) >= h) return [x, z]; return w - abs(dx) < h - abs(dz) ? [cx + (dx < 0 ? -w : w), z] : [x, cz + (dz < 0 ? -h : h)]; };
// Doors you simply walk through: returns the far side, or nothing
export function through(lv, x, z) {
  if (lv === 'bowl') { if (inHole(x, z) && z < TUNNEL.z - TUNNEL.d + .8) return { lv: 'locker', x: TUNNEL.x, z: LOCKER.z1 - 1.3, face: PI }; const u = unpath(x, z), k = aisleOf(u.t); if (u.off > P0 && PORTS.includes(k)) { const p = path(portT(k), HALL.a + 1.9); return { lv: 'hall', x: p[0], z: p[1], face: atan2(cos(p[2]), sin(p[2])) }; } }
  if (lv === 'locker' && z > LOCKER.z1 - .6 && abs(x - TUNNEL.x) < 1.6) return { lv: 'bowl', x: TUNNEL.x, z: TUNNEL.z - TUNNEL.d + 2.2, face: 0 };
  if (lv === 'hall') { const u = unpath(x, z), k = aisleOf(u.t); if (u.off < HALL.a + .7 && PORTS.includes(k) && abs(wrap(u.t - portT(k))) * around(HALL.a) < 1.35) { const p = path(portT(k), 8.1); return { lv: 'bowl', x: p[0], z: p[1], face: atan2(-cos(p[2]), -sin(p[2])) }; } }
  return null;
}
export function ride(lv, i, by) { // by: floors up (+) or down (-) among the stops of this shaft, or the name of a floor it stops at
  const S = SHAFTS[i], to = typeof by === 'string' ? by : S[S.indexOf(lv) + by]; if (!to || to === lv || !S.includes(to) || !S.includes(lv)) return null; const e = lifts(to).find(e => e.i === i); if (!e) return null; if (to === 'bowl') return { lv: to, x: e.x - .6, z: e.z, face: 0 }; if (to === 'press') return { lv: to, x: e.x - .4, z: e.z, face: -PI / 2 }; const n = path(LIFTS[e.i], 20)[2], o = to === 'upper' ? 29.5 : (to === 'hall' ? HALL : SUITE).b - 2, p = path(LIFTS[e.i], o); return { lv: to, x: p[0], z: p[1], face: atan2(-cos(n), -sin(n)) };
}

// ---------- stairs, escalators and elevators between the floors ----------
// Every way from one floor to another is a link: the spot where you step in (on floor a), the way your body goes on floor a,
// the way it goes on floor b and the spot where you step off. The camera cuts from a to b on the way.
export const FLOOR_Y = { bowl: 0, locker: 0, lot: 0, hall: HALL.y, suite: SUITE.y, upper: 25.7, press: PRESS.y };
export const SHAFTS = [['hall', 'suite', 'upper', 'press'], ['bowl', 'hall', 'suite', 'upper'], ['hall', 'suite', 'upper'], ['hall', 'suite', 'upper']]; // where each elevator stops; 0 is the press lift, 1 the service lift from the tunnel
export const ESC = [.19, .455, .72, .905], STAIRS = [.015, .265, .56, .79], STAIR_NAME = ['A', 'B', 'C', 'D']; // escalator banks and stairwells, as a way round the ring
export const FLIGHTS = [['hall', 'suite', 0], ['suite', 'upper', 13]]; // each bank: concourse to suites, then a few steps on, suites to the upper deck. s: yards along the wall
export const LANES = { hall: [25.6, 24.35], suite: [21.65, 20.55], upper: [30.6, 31.9] }, WALLS = { hall: HALL.b, suite: SUITE.b, upper: 29.85 }, SLOPE = .577; // up lane, down lane; 30 degrees
const OUT = { hall: 23.1, suite: 19.2, upper: 29.4 }, DOOR = { hall: 25.4, suite: 21.3, upper: 29.55 };
export const onWall = (t0, s, off) => { const p = path(t0 + s / around(off), off); return { x: p[0], z: p[1], n: p[2] }; };
const pt = (t0, s, off, y) => { const p = onWall(t0, s, off); return [p.x, y, p.z]; };
const FOOT = { hall: [], suite: [] }; // what the escalators stand on, so nobody walks through them: centre along the wall, half length, centre out, half width
ESC.forEach(t => { const f = (lv, s0, s1) => { const L = LANES[lv], o1 = L[1] - .65; FOOT[lv].push({ t, o: (L[0] + L[1]) / 2, s: (s0 + s1) / 2, w: (s1 - s0) / 2, oc: (o1 + WALLS[lv]) / 2, h: (WALLS[lv] - o1) / 2 }); }; f('hall', -5, 4); f('suite', -1, 5); f('suite', 13 - 5, 13 + 4); });
export { FOOT };
const sideOf = (a, b) => { const d = hypot(b[0] - a[0], b[2] - a[2]) || 1; return { x: (b[0] - a[0]) / d, z: (b[2] - a[2]) / d }; };
const len = l => l.reduce((s, p, i) => i ? s + hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1], p[2] - l[i - 1][2]) : 0, 0);
function link(o) { // fill in where you step in and off, which way is in, and how long each part takes
  const A = o.A, B = o.B, q = B.at(-1), e = B.at(-2), f = sideOf(e, q); o.in = { lv: o.a, x: A[0][0], z: A[0][2] }; o.into = sideOf(A[0], A[1]); o.out = { lv: o.b, x: q[0], z: q[2], face: atan2(f.x, f.z) };
  if (o.kind === 'escalator') { const la = len(A), lb = len(B), v = (la + lb) / o.dur; o.tA = la / v; o.tB = lb / v; } else { o.tA = o.tA ?? .55; o.tB = o.tB ?? .6; } return o;
}
const escalator = (b, f, up) => { const [lo, hi, s0] = FLIGHTS[f], t0 = ESC[b], yl = FLOOR_Y[lo], yh = FLOOR_Y[hi], ll = LANES[lo][up ? 0 : 1], lh = LANES[hi][up ? 0 : 1], top = hi === 'upper', rise = yh - yl, dur = 1.9 + rise * .14;
  const foot = [pt(t0, s0 - 3.5 + 1.7 / SLOPE, ll, yl + 1.7), pt(t0, s0 - 3.5, ll, yl), pt(t0, s0 - 5, ll, yl)], head = [pt(t0, s0 + 3.5 - 1.6 / SLOPE, lh, yh - 1.6), pt(t0, s0 + 3.5, lh, yh), pt(t0, s0 + 5, lh, yh)];
  if (up) return link({ id: `e${b}${f}u`, kind: 'escalator', name: 'Escalator up', bank: b, flight: f, dir: 1, a: lo, b: hi, rise, dur, A: [pt(t0, s0 - 5.7, ll, yl), ...foot.reverse()], B: [...head, top ? pt(t0, s0 + 6.8, OUT.upper, yh) : pt(t0, s0 + 6.3, OUT[hi], yh)] });
  return link({ id: `e${b}${f}d`, kind: 'escalator', name: 'Escalator down', bank: b, flight: f, dir: -1, a: hi, b: lo, rise, dur, A: [top ? pt(t0, s0 + 5.2, DOOR.upper, yh) : pt(t0, s0 + 5.7, lh, yh), ...head.reverse()], B: [...foot, pt(t0, s0 - 6.3, OUT[lo], yl)] });
};
const stairs = (k, a, b) => { const t = STAIRS[k], ya = FLOOR_Y[a], yb = FLOOR_Y[b], rise = yb - ya; return link({ id: `s${k}${a[0]}${b[0]}`, kind: 'stairs', name: 'Stairs ' + STAIR_NAME[k], well: k, dir: Math.sign(rise), a, b, rise: abs(rise), dur: rise > 0 ? 1.2 + rise * .16 : 1 + -rise * .1, A: [pt(t, 0, DOOR[a], ya), pt(t, 0, WALLS[a] + .5, ya)], B: [pt(t, .5, WALLS[b] + .5, yb), pt(t, .5, DOOR[b] - .55, yb)] }); };
const PT = unpath(63.3, 24.5).t; // the press stairs go up from the back of the upper deck, just short of the press box
const press = up => { const u = [pt(PT, 0, DOOR.upper, 25.7), pt(PT, 0, 30.5, 25.7)], p = [[66.5, PRESS.y, PRESS.z0 - .3], [66.5, PRESS.y, PRESS.z0 + 1]]; return link({ id: up ? 'pu' : 'pd', kind: 'stairs', name: 'Press stairs', well: 4, dir: up ? 1 : -1, a: up ? 'upper' : 'press', b: up ? 'press' : 'upper', rise: PRESS.y - 25.7, dur: up ? 1.9 : 1.4, A: up ? u : [p[1], p[0]], B: up ? p : [u[1], u[0]] }); };
const shaftDoor = (lv, i) => lv === 'bowl' ? [TUNNEL.x + TUNNEL.w / 2 + .3, 0, -22] : lv === 'press' ? [70.3, PRESS.y, 50] : pt(LIFTS[i], 0, WALLS[lv] + .4, FLOOR_Y[lv]);
export const elevator = (i, a, b) => { const e = lifts(a).find(e => e.i === i), r = ride(a, i, b); if (!e || !r) return null; const n = abs(FLOORS.indexOf(a) - FLOORS.indexOf(b)); return link({ id: `l${i}${a[0]}${b[0]}`, kind: 'elevator', name: 'Elevator', shaft: i, dir: Math.sign(FLOORS.indexOf(b) - FLOORS.indexOf(a)), a, b, rise: abs(FLOOR_Y[b] - FLOOR_Y[a]), dur: 3.6 + n * .8, tA: .6, tB: .7, A: [[e.x, FLOOR_Y[a], e.z], shaftDoor(a, i)], B: [shaftDoor(b, i), [r.x, FLOOR_Y[b], r.z]] }); };
const door = (id, kind, name, a, b, i, o, dur, extra) => ({ id, kind, name, a, b, in: { lv: a, ...i }, out: { lv: b, ...o }, dur, rise: abs(FLOOR_Y[b] - FLOOR_Y[a]), ...extra });
export const LINKS = [ // every way between two floors. Doors (exits, tunnel, gate) are walked or pressed through as before; the rest are ridden
  ...ESC.flatMap((_, b) => FLIGHTS.flatMap((_, f) => [escalator(b, f, true), escalator(b, f, false)])),
  ...STAIRS.flatMap((_, k) => ['hall', 'suite', 'upper'].flatMap(a => ['hall', 'suite', 'upper'].filter(b => b !== a).map(b => stairs(k, a, b)))), press(true), press(false),
  ...SHAFTS.flatMap((S, i) => S.flatMap(a => S.filter(b => b !== a).map(b => elevator(i, a, b)))),
  ...PORTS.flatMap(k => { const s = section(k), up = path(portT(k), HALL.a + 1.9), dn = path(portT(k), 8.1), pa = path(portT(k), P0 + .5), ph = path(portT(k), HALL.a + .3); return [door('pu' + k, 'portal', `Section ${s} exit`, 'bowl', 'hall', { x: pa[0], z: pa[1] }, { x: up[0], z: up[1] }, .3, { k }), door('pd' + k, 'portal', `Section ${s}`, 'hall', 'bowl', { x: ph[0], z: ph[1] }, { x: dn[0], z: dn[1] }, .3, { k })]; }),
  door('td', 'tunnel', 'Locker room', 'bowl', 'locker', { x: TUNNEL.x, z: TUNNEL.z - TUNNEL.d }, { x: TUNNEL.x, z: LOCKER.z1 - 1.3 }, .3), door('tu', 'tunnel', 'Tunnel', 'locker', 'bowl', { x: TUNNEL.x, z: LOCKER.z1 - .2 }, { x: TUNNEL.x, z: TUNNEL.z - TUNNEL.d + 2.2 }, .3),
  door('go', 'gate', 'Parking lot', 'hall', 'lot', { ...GATE.hall }, { x: GATE.lot.x + 2.2, z: GATE.lot.z }, 1), door('gi', 'gate', 'Main gate', 'lot', 'hall', { ...GATE.lot }, (() => { const p = path(unpath(GATE.lot.x, GATE.lot.z).t, 23); return { x: p[0], z: p[1] }; })(), 1),
].filter(Boolean);
export const RIDES = LINKS.filter(l => l.A); // the ones your body travels along
const WALKIN = RIDES.filter(l => l.kind !== 'elevator');
export function board(lv, x, z, vx, vz, want) { // walking into the foot of an escalator or a stairwell door: which ride starts, if any. want: the floor you are heading for
  const v = hypot(vx, vz); if (v < .8) return null; let best = null; for (const l of WALKIN) { if (l.a !== lv || hypot(l.in.x - x, l.in.z - z) > 1.05 || (vx * l.into.x + vz * l.into.z) / v < .35) continue; const s = l.kind === 'stairs' ? (l.b === want ? 0 : want && FLOOR_Y[want] !== undefined && Math.sign(FLOOR_Y[want] - FLOOR_Y[lv]) === l.dir ? 1 + l.rise / 40 : 2 + l.rise / 40) : 0; if (!best || s < best.s) best = { l, s }; } return best?.l || null;
}
export const rideAt = (lv, x, z, r = 1.25) => WALKIN.filter(l => l.a === lv && hypot(l.in.x - x, l.in.z - z) < r); // the rides you could take from here
export function rideFrom(lv, x, z, to) { const l = rideAt(lv, x, z); return l.find(l => l.b === to) || null; }
export function along(l, k) { // where a rider is, k seconds into the ride: x, y, z, which floor, which way they face, and whether they are moving
  const T0 = l.tA, T1 = l.dur - l.tB, onA = k < T1, P = onA ? l.A : l.B, u = onA ? min(k / T0, 1) : clamp((k - T1) / l.tB, 0, 1), L = len(P); let d = u * L, i = 1; while (i < P.length - 1 && d > hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2])) { d -= hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]); i++; }
  const a = P[i - 1], b = P[i], s = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, f = min(1, d / s); return { lv: onA ? l.a : l.b, x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f), z: lerp(a[2], b[2], f), face: atan2(b[0] - a[0], b[2] - a[2]), moving: u > 0 && u < 1, flat: onA ? i === 1 : i === P.length - 1, hidden: onA && k > T0 + .05 }; // flat: stepping on or off
}

// ---------- walking on one floor ----------
const D = (a, b) => hypot(a.x - b.x, a.z - b.z), near = (l, m) => l.reduce((b, p) => !b || D(p, m) < D(b, m) ? p : b, null), P = (t, o) => { const [x, z] = path(t, o); return { x, z }; };
const portAt = (k, lv) => ({ ...P(portT(k), lv === 'hall' ? HALL.a + .3 : P0 + .5), k });
export function local(lv, me, q) { // the next spot to walk to on the way to q, which is on this floor. Which floor to go to is nav.js's business
  const u = unpath(me.x, me.z), v = unpath(q.x, q.z);
  if (lv === 'hall' || lv === 'suite') { const d = wrap(v.t - u.t), R = lv === 'hall' ? HALL : SUITE; return abs(d) * around(v.off) > 7 ? P(u.t + Math.sign(d) * .02, lv === 'hall' ? (R.a + R.b) / 2 : 18.9) : q; } // suites: the free side of the corridor
  if (lv === 'upper') { const top = v.off >= 29, ku = aisleOf(u.t), kv = aisleOf(v.t); if (u.off < 29 && (top || ku !== kv)) return P(aisleT(ku), TOP); const d = wrap((top ? v.t : aisleT(kv)) - u.t); if (u.off >= 29 && abs(d) * around(TOP) > .5) return P(u.t + clamp(d, -.008, .008), TOP); return q; }
  if (lv === 'bowl') { const seat = o => o.off > -.6, hu = inHole(me.x, me.z), hv = inHole(q.x, q.z); if (hv && abs(me.x - TUNNEL.x) < 1.5 && me.z < -13) return q; if (hu) return hv ? q : { x: TUNNEL.x, z: TUNNEL.z + 3.5 }; const ku = aisleOf(u.t), kv = aisleOf(v.t); if (seat(u)) return !hv && seat(v) && ku === kv ? q : GATES.includes(ku) ? P(aisleT(ku), -1.8) : portAt(ku, lv); let g = hv ? { x: TUNNEL.x, z: TUNNEL.z + 1.5 } : seat(v) ? P(aisleT(kv), -1.2) : q; if (!hv && seat(v) && ku === kv && u.off > -1.9 && abs(wrap(u.t - aisleT(kv))) * around(0) < 1) return q;
    if (!onField(me) && !onField(g) && crossesField(me, g)) { const a = unpath(me.x, me.z), b = unpath(g.x, g.z), d = wrap(b.t - a.t); if (abs(d) * around(-5) > 6) g = P(a.t + Math.sign(d) * .03, -5); } // round the field, not across it
    for (const s of [-1, 1]) { const in1 = (a, b) => a * s > 29.2 && abs(b - 50) < 16.2, side = me.x * s > 29 && g.x * s > 29 && (me.z - 50) * (g.z - 50) < 0; if (side && abs(me.z - 50) > 15) { const c = { x: s * 28.6, z: 50 + Math.sign(me.z - 50) * 15 }; if (D(c, me) > 1) return c; } if (in1(g.x, g.z)) return { x: s * 28.9, z: g.z }; } return g; }
  if (lv === 'lot') { const a = me.x, b = q.x, clear = x => x < 73.2 || x > 99.8, off = abs(me.z - LANE) > .8; if (clear(a) && clear(b) && a < 90 === b < 90) return q; if (a > 99.8) { if (a > 109 && abs(me.z - 50) < 2.6) return { x: a, z: 54 }; if (off || a > 103.3) return { x: 102.7, z: LANE }; } const gap = [72, 81.75, 93.25, 102.7].reduce((g, x) => abs(x - a) < abs(g - a) ? x : g); if (off) return clear(a) || abs(a - gap) < 1 ? { x: clear(a) ? a : gap, z: LANE } : { x: gap, z: me.z }; return { x: b > 90 ? 102.7 : 72, z: LANE }; }
  return q;
}
