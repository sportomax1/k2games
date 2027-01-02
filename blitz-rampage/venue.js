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

export function height(lv, x, z) { // the ground under a spot
  if (lv === 'hall') return HALL.y; if (lv === 'suite') return SUITE.y; if (lv === 'press') return PRESS.y; if (lv === 'locker' || lv === 'lot') return 0; const { off } = unpath(x, z);
  if (lv === 'upper') return off >= 29.2 ? 25.7 : 15.34 + clamp(off - 15.7, 0, 14) * .74; if (inHole(x, z) || off < -1.5) return 0; return off < .6 ? clamp((off + 1.5) / 2.1, 0, 1) * 1.56 : 1.56 + clamp(off - 1, 0, 15) / 1.05 * .56;
}
// Walk from one spot towards another: returns where you end up, with the walls, seats and cars in the way
export function walkTo(lv, x0, z0, x, z, cars) {
  if (lv === 'press' || lv === 'locker') { const R = lv === 'press' ? PRESS : LOCKER; x = clamp(x, R.x0 + .4, R.x1 - .4); z = clamp(z, R.z0 + .4, R.z1 - .4); if (lv === 'press') [x, z] = box(x, z, 63.2, 50, .5, 22); return [x, z]; }
  if (lv === 'lot') { x = clamp(x, LOT.x0, LOT.x1); z = clamp(z, LOT.z0, LOT.z1); [x, z] = box(x, z, 109.4, 50, .9, 1.9); for (const [cx, cz] of cars || []) if (abs(cx - x) < 4 && abs(cz - z) < 2.5) [x, z] = box(x, z, cx, cz, 2.85, 1.2); return [x, z]; }
  const u = unpath(x, z);
  if (lv === 'hall' || lv === 'suite') { const R = lv === 'hall' ? HALL : SUITE, o = clamp(u.off, R.a + (lv === 'hall' ? .35 : 1.4), R.b - .7); const p = path(u.t, o); return [p[0], p[1]]; }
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
export function ride(lv, i, by) { // one floor up or down; the shaft stays the same where that floor has it
  const to = FLOORS[FLOORS.indexOf(lv) + by]; if (!to) return null; const l = lifts(to), e = l.find(e => e.i === i) || l[0]; if (to === 'bowl') return { lv: to, x: e.x - .6, z: e.z, face: 0 }; if (to === 'press') return { lv: to, x: e.x - .4, z: e.z, face: -PI / 2 }; const n = path(LIFTS[e.i], 20)[2], o = to === 'upper' ? 29.5 : (to === 'hall' ? HALL : SUITE).b - 2, p = path(LIFTS[e.i], o); return { lv: to, x: p[0], z: p[1], face: atan2(-cos(n), -sin(n)) };
}

// ---------- finding the way ----------
const D = (a, b) => hypot(a.x - b.x, a.z - b.z), near = (l, m) => l.reduce((b, p) => !b || D(p, m) < D(b, m) ? p : b, null), P = (t, o) => { const [x, z] = path(t, o); return { x, z }; };
const portAt = (k, lv) => ({ ...P(portT(k), lv === 'hall' ? HALL.a + .3 : P0 + .5), k });
export function door(lv, me, to) { // where to leave this level from, heading for `to`
  if (lv === 'locker') return { x: TUNNEL.x, z: LOCKER.z1 - .2, door: 1 }; if (lv === 'lot') return { ...GATE.lot, gate: 1 };
  if (lv === 'bowl') { if (to.lv === 'locker') return { x: TUNNEL.x, z: TUNNEL.z - TUNNEL.d, door: 1 }; const e = { ...lifts('bowl')[0], lift: 1 }, u = unpath(me.x, me.z); if (u.off > 0 && !inHole(me.x, me.z) && PORTS.includes(aisleOf(u.t))) return portAt(aisleOf(u.t), lv); const p = near(PORTS.filter(k => GATES.includes(k)).map(k => portAt(k, lv)), me); return D(e, me) < D(p, me) + 14 ? e : p; }
  if (lv === 'hall') { if (to.lv === 'lot') return { ...GATE.hall, gate: 1 }; if (to.lv === 'bowl') { const u = unpath(to.x, to.z), k = aisleOf(u.t); return portAt(u.off > 0 && !inHole(to.x, to.z) && PORTS.includes(k) ? k : near(PORTS.filter(k => GATES.includes(k)).map(k => portAt(k, lv)), to).k, lv); } if (to.lv === 'locker') return { ...lifts(lv)[1], lift: 1 }; }
  const l = lifts(lv).map(e => ({ ...e, lift: 1 })); return near(l, me);
}
export function wayTo(lv, me, to) { // the next spot to walk to on this level
  const q = to.lv === lv ? to : door(lv, me, to), u = unpath(me.x, me.z), v = unpath(q.x, q.z);
  if (lv === 'hall' || lv === 'suite') { const d = wrap(v.t - u.t), R = lv === 'hall' ? HALL : SUITE; return abs(d) * around(v.off) > 7 ? P(u.t + Math.sign(d) * .02, (R.a + R.b) / 2) : q; }
  if (lv === 'upper') { const top = v.off >= 29, ku = aisleOf(u.t), kv = aisleOf(v.t); if (u.off < 29 && (top || ku !== kv)) return P(aisleT(ku), TOP); const d = wrap((top ? v.t : aisleT(kv)) - u.t); if (u.off >= 29 && abs(d) * around(TOP) > .5) return P(u.t + clamp(d, -.008, .008), TOP); return q; }
  if (lv === 'bowl') { const seat = o => o.off > -.6, hu = inHole(me.x, me.z), hv = inHole(q.x, q.z); if (hv && abs(me.x - TUNNEL.x) < 1.5 && me.z < -13) return q; if (hu) return hv ? q : { x: TUNNEL.x, z: TUNNEL.z + 3.5 }; const ku = aisleOf(u.t), kv = aisleOf(v.t); if (seat(u)) return !hv && seat(v) && ku === kv ? q : GATES.includes(ku) ? P(aisleT(ku), -1.8) : portAt(ku, lv); let g = hv ? { x: TUNNEL.x, z: TUNNEL.z + 1.5 } : seat(v) ? P(aisleT(kv), -1.2) : q; if (!hv && seat(v) && ku === kv && u.off > -1.9 && abs(wrap(u.t - aisleT(kv))) * around(0) < 1) return q;
    for (const s of [-1, 1]) { const in1 = (a, b) => a * s > 29.2 && abs(b - 50) < 16.2, side = me.x * s > 29 && g.x * s > 29 && (me.z - 50) * (g.z - 50) < 0; if (side && abs(me.z - 50) > 15) { const c = { x: s * 28.6, z: 50 + Math.sign(me.z - 50) * 15 }; if (D(c, me) > 1) return c; } if (in1(g.x, g.z)) return { x: s * 28.9, z: g.z }; } return g; }
  if (lv === 'lot') { const a = me.x, b = q.x, clear = x => x < 73.2 || x > 99.8, off = abs(me.z - LANE) > .8; if (clear(a) && clear(b) && a < 90 === b < 90) return q; if (a > 99.8) { if (a > 109 && abs(me.z - 50) < 2.6) return { x: a, z: 54 }; if (off || a > 103.3) return { x: 102.7, z: LANE }; } const gap = [72, 81.75, 93.25, 102.7].reduce((g, x) => abs(x - a) < abs(g - a) ? x : g); if (off) return clear(a) || abs(a - gap) < 1 ? { x: clear(a) ? a : gap, z: LANE } : { x: gap, z: me.z }; return { x: b > 90 ? 102.7 : 72, z: LANE }; }
  return q;
}
