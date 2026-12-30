// The building as a place to walk: floor, lower bowl, concourse, escalators and
// upper deck. Pure geometry, no drawing. A position is { lv, x, z, y } where lv is
//   bowl  the court, the apron, the lower rows and the walkway above them
//   hall  the concourse behind the suites
//   ramp  one of the escalator and stair banks between the hall and the upper deck
//   up    the upper deck, and the upper concourse behind its last row
const PI = Math.PI;
export const A = 13,
  B = 6,
  R0 = 5.4;
export const ringLen = o => 4 * A + 4 * B + 2 * PI * (R0 + o);
export function ringAt(o, u) {
  // u 0..1 from the middle of the camera side, counter-clockwise; returns [x,z,angle facing court]
  const r = R0 + o,
    q = (PI / 2) * r;
  let s = (((u % 1) + 1) % 1) * ringLen(o);
  const seg = [
    [A, 0],
    [q, 1],
    [2 * B, 2],
    [q, 3],
    [2 * A, 4],
    [q, 5],
    [2 * B, 6],
    [q, 7],
    [A, 8],
  ];
  for (const [l, k] of seg) {
    if (s <= l || k === 8) {
      switch (k) {
        case 0:
          return [s, B + r, PI];
        case 8:
          return [-A + s, B + r, PI];
        case 2:
          return [A + r, B - s, -PI / 2];
        case 4:
          return [A - s, -B - r, 0];
        case 6:
          return [-A - r, -B + s, PI / 2];
        default: {
          const a = s / r,
            th = [PI / 2, 0, -PI / 2, PI][(k - 1) / 2] - a,
            cx = k === 1 || k === 3 ? A : -A,
            cz = k === 1 || k === 7 ? B : -B;
          return [cx + Math.cos(th) * r, cz + Math.sin(th) * r, -th - PI / 2];
        }
      }
    }
    s -= l;
  }
}
// The inverse: how far out a point is, and where round the ring.
export function ringOf(x, z) {
  const ax = Math.abs(x) - A,
    az = Math.abs(z) - B;
  if (ax > 0 && az > 0) {
    const r = Math.hypot(ax, az),
      q = (PI / 2) * r,
      th = Math.atan2(az * Math.sign(z), ax * Math.sign(x));
    let s;
    if (x > 0 && z > 0) s = A + (PI / 2 - th) * r;
    else if (x > 0) s = A + q + 2 * B - th * r;
    else if (z < 0) s = 3 * A + 2 * q + 2 * B + (-PI / 2 - th) * r;
    else s = 3 * A + 3 * q + 4 * B + (PI - th) * r;
    return { o: r - R0, u: s / ringLen(r - R0) };
  }
  const o = Math.max(ax, az) - R0,
    r = R0 + o,
    q = (PI / 2) * r,
    L = ringLen(o);
  let s;
  if (az >= ax) s = z > 0 ? (x >= 0 ? x : L + x) : A + 2 * q + 2 * B + (A - x);
  else s = x > 0 ? A + q + (B - z) : 3 * A + 3 * q + 2 * B + (z + B);
  return { o, u: L > 0 ? s / L : 0 };
}
export const TIERS = [
  { rows: 14, o: 0, d: 0.82, y: 0.3, h: 0.38 },
  { rows: 13, o: 13.2, d: 0.8, y: 8.7, h: 0.6 },
];
export const SECTIONS = 24;
export const TOP = 11.48; // where the lower rows end and the walkway begins
export const HALL = { y: 5.24, i: 13, o: 24.2 };
export const PORTS = [0, 3, 6, 9, 12, 15, 18, 21]; // aisles that lead out to the concourse
export const BANKS = [2, 8, 14, 20]; // aisles above which the escalators come up
export const RAMP = { lo: 23, hi: 15, y1: 9.9, w: 1.8 };
export const PORT_W = 1.3;
// The upper concourse: from behind the last row out to its own ring of stands.
export const SKY = { y: 16.5, i: 23.62, o: 32, lim: 30.2 };
// The way in from outside, through the glass of the lower concourse. Then the elevators.
export const GATE = { o: 24.2, i: 7.15, w: 1.5 };
export const LIFTS = [3.55, 9.55, 15.55, 21.55];
const wrap = d => d - Math.round(d);
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
// Metres along the ring from section line i, positive counter-clockwise.
export const off = (o, u, i) => {
  let d = u - i / SECTIONS;
  d -= Math.round(d);
  return d * ringLen(o);
};
export const near = (u, L) => L.reduce((a, b) => (Math.abs(off(0, u, b)) < Math.abs(off(0, u, a)) ? b : a));
const aisle = u => ((Math.round(u * SECTIONS) % SECTIONS) + SECTIONS) % SECTIONS;
const rampY = o => HALL.y + ((RAMP.lo - o) / (RAMP.lo - RAMP.hi)) * (RAMP.y1 - HALL.y);
// Frontages along the inner wall of the concourse, one in each stretch between portals.
export const FRONTS = PORTS.map(p => p + 1.15);
const FW = 3.9;
// The two big food stands are open kitchens built out onto the concourse. n: which frontage. In
// meters along the wall from its middle: d the middle of the stand, door the staff gate, line the
// register. o: where the cooks stand, front: the outer edge of the counter.
export const EATS = { n: [0, 4], d: -2, door: -5.35, line: 0.5, o: 15.55, front: 16.72, w: 5.1 };
export const eatsBy = (o, u, m = 0) => EATS.n.find(n => Math.abs(off(o, u, FRONTS[n]) - EATS.d) < EATS.w + m);
export const TABLES = [
  [0, -9.15, 7.4, 0.8],
  [-7.48, -9.35, 6.3, 0.6],
  [7.48, -9.35, 6.3, 0.6],
  [-17.3, 0, 2.4, 1.6],
  [17.3, 0, 2.4, 1.6],
];
const free = (p, o, u) => {
  const [x, z] = ringAt(o, u);
  p.x = x;
  p.z = z;
};
// Move p towards (nx, nz) obeying walls, seats, stairs and doorways.
export function step(p, nx, nz, blocks = TABLES) {
  const was = ringOf(p.x, p.z),
    to = ringOf(nx, nz);
  let { o, u } = to;
  const dr = o - was.o,
    dt = off(o, u, 0) - off(o, was.u, 0);
  p.slow = 1;
  if (p.lv === 'bowl') {
    const a = aisle(was.u);
    if (o < -0.4) {
      p.row = null;
      for (const [bx, bz, w, d] of blocks) {
        const qx = cl(nx, bx - w / 2, bx + w / 2),
          qz = cl(nz, bz - d / 2, bz + d / 2),
          ex = nx - qx,
          ez = nz - qz,
          L = Math.hypot(ex, ez);
        if (L >= 0.3) continue;
        if (L < 1e-4) {
          nx = p.x;
          nz = p.z;
        } else {
          nx = qx + (ex / L) * 0.3;
          nz = qz + (ez / L) * 0.3;
        }
      }
      p.x = nx;
      p.z = nz;
    } else if (o < TOP) {
      const da = off(o, u, a);
      if (was.o < -0.4) {
        // Only the gaps in the boards lead up into the seats. Lean on the boards and you slide to one.
        if (Math.abs(da) > 0.6) {
          const g = off(-0.4, was.u, a);
          u = was.u + (Math.abs(g) < 2 ? -Math.sign(g) * Math.min(Math.abs(g), Math.abs(dr)) : dt * 0.9) / ringLen(-0.4);
          free(p, -0.42, u);
          return grade(p);
        }
      }
      p.row = seats(p, 0, was, o, u, a, dr, dt);
    } else {
      p.row = null;
      const g = off(o, u, near(u, PORTS));
      if (was.o > TOP && o < TOP + 0.05 && Math.abs(off(o, u, a)) > 0.6) o = TOP + 0.05;
      if (o > 12.7) {
        if (Math.abs(g) > PORT_W) o = 12.7;
        else if (o > HALL.i + 0.2) p.lv = 'hall';
      }
      free(p, o, u);
    }
  } else if (p.lv === 'hall') {
    const pt = off(o, u, near(u, PORTS)),
      e = near(u, BANKS),
      eo = off(o, u, e);
    if (o < HALL.i + 0.15 && Math.abs(pt) < PORT_W) p.lv = 'bowl';
    else {
      // Frontages stand out from the wall; the doorways between them do not.
      const f = FRONTS.reduce((m, q) => (Math.abs(off(o, u, q)) < Math.abs(off(o, u, m)) ? q : m)),
        fo = off(o, u, f),
        lim = eatsBy(o, u) != null ? EATS.front : Math.abs(fo) < FW + 0.3 ? 14.6 : Math.abs(pt) < PORT_W ? HALL.i : HALL.i + 0.4;
      if (o < lim) {
        if (was.o >= lim - 0.1 || lim < 14 || eatsBy(was.o, was.u) != null) o = lim;
        else u = was.u;
      }
      o = Math.min(o, HALL.o - 0.4);
      const w = RAMP.w + 0.3;
      if (o < RAMP.lo && o > 17.6 && Math.abs(eo) < w) {
        if (was.o >= RAMP.lo - 0.02 && Math.abs(eo) < RAMP.w) {
          p.lv = 'ramp';
          p.bank = e;
        } else if (was.o <= 17.65) o = 17.6;
        else if (Math.abs(off(was.o, was.u, e)) >= w - 0.05) u = was.u;
        else o = RAMP.lo;
      }
    }
    free(p, o, u);
  } else if (p.lv === 'ramp') {
    const e = p.bank,
      w = RAMP.w - 0.3,
      eo = cl(off(o, u, e), -w, w);
    u = e / SECTIONS + eo / ringLen(o);
    if (o > RAMP.lo) p.lv = 'hall';
    else if (o < RAMP.hi) {
      p.lv = 'up';
      p.row = 2;
    }
    free(p, o, u);
  } else {
    const a = aisle(was.u),
      e = near(u, BANKS),
      eo = off(o, u, e);
    if (was.o < 15.65 && o > 15.25 && dr > Math.abs(dt) * 0.6 && Math.abs(eo) < RAMP.w + 0.15) {
      // Back down the way you came up.
      if (Math.abs(eo) < RAMP.w && dr > 0) {
        p.lv = 'ramp';
        p.bank = e;
        free(p, RAMP.hi + 0.05, u);
        return grade(p);
      }
      o = 15.4;
    }
    if (o > 15.5 && o < 17.25 && Math.abs(eo) < RAMP.w + 0.4) {
      if (was.o >= 17.25) o = 17.25;
      else if (was.o > 15.5) u = was.u;
      else o = 15.4;
    }
    if (was.o >= SKY.i || (o > 23.5 && p.row == null && Math.abs(off(o, u, a)) < 0.6)) {
      // Out on the upper concourse. Steps lead back down at every aisle; a rail runs between them.
      p.row = null;
      if (o < SKY.i) {
        if (Math.abs(off(o, u, a)) < 0.6) o = Math.min(o, SKY.i - 0.02);
        else o = SKY.i;
      }
      free(p, Math.min(o, SKY.lim), u);
      return grade(p);
    }
    p.row = seats(p, 1, was, cl(o, 13.45, 23.6), u, a, dr, dt);
  }
  return grade(p);
}
// Rows and aisles: climb only on the steps, squeeze along a row between them.
function seats(p, ti, was, o, u, a, dr, dt) {
  const t = TIERS[ti],
    k0 = cl(Math.floor((was.o - t.o) / t.d), 0, t.rows - 1),
    da = off(o, u, a),
    open = ti === 1 && k0 === 2 && Math.abs(dt) > Math.abs(dr);
  let row = p.row;
  if (row == null || (ti === 1 && row === 2 && Math.abs(da) < 0.6 && Math.abs(dr) > Math.abs(dt))) {
    if (Math.abs(da) > 0.5) {
      // Walking up a slanting aisle keeps you on it; stepping sideways takes you into the row.
      if (Math.abs(dt) > Math.abs(dr) * 1.3) row = k0;
      else u = a / SECTIONS + (Math.sign(da) * 0.5) / ringLen(o);
    } else row = null;
  } else if (Math.abs(da) < 0.5 && !open) row = null;
  if (row != null) {
    o = t.o + row * t.d + (ti === 1 && row === 2 ? 0.4 : 0.14);
    p.slow = ti === 1 && row === 2 ? 1 : 0.5;
  }
  free(p, o, u);
  return row;
}
export function grade(p) {
  const { o } = ringOf(p.x, p.z);
  if (p.lv === 'hall') p.y = HALL.y;
  else if (p.lv === 'ramp') p.y = rampY(cl(o, RAMP.hi, RAMP.lo));
  else {
    const t = TIERS[p.lv === 'up' ? 1 : 0],
      k = (o - t.o) / t.d;
    if (p.lv === 'bowl' && o >= TOP) p.y = HALL.y;
    else if (p.lv === 'up' && o >= SKY.i) p.y = SKY.y;
    else if (k < 0) p.y = p.lv === 'up' ? t.y : Math.max(0, cl((o + 0.4) / 0.4, 0, 1) * t.y);
    else p.y = t.y + (p.row != null ? p.row : cl(k - 0.5, 0, t.rows - 1)) * t.h;
  }
  p.o = o;
  return p;
}
// The next point to head for on the way from p to q, both { lv, x, z }.
export function guide(p, q) {
  const c = ringOf(p.x, p.z),
    t = ringOf(q.x, q.z),
    at = (o, i, d = 0) => ringAt(o, i / SECTIONS + d / ringLen(o)).slice(0, 2),
    // Walk round the ring at depth o until level with u.
    round = (o, u, done, tol = 1.7) => {
      const d = wrap(u - c.u),
        L = ringLen(o);
      if (Math.abs(d * L) < 0.45 && Math.abs(c.o - o) < tol) return done;
      return ringAt(o, c.u + cl(d, -3 / L, 3 / L)).slice(0, 2);
    };
  const port = near(p.lv === 'hall' || q.lv === 'bowl' ? t.u : c.u, PORTS),
    bank = near(q.lv === 'up' ? t.u : c.u, BANKS);
  if (p.lv === 'ramp') return q.lv === 'up' ? at(RAMP.hi - 0.3, p.bank, -1.2) : at(RAMP.lo + 0.4, p.bank, 1.2);
  if (p.lv === 'up') {
    const lane = 15.2,
      sky = t.o >= SKY.i && q.lv === 'up';
    if (c.o >= SKY.i - 0.05) {
      if (sky) return Math.abs(wrap(t.u - c.u)) * ringLen(26) < 5 ? [q.x, q.z] : round(26.2, t.u, [q.x, q.z], 3);
      return climb(p, c, 23, at);
    }
    if (sky) {
      // Off the top of an escalator, the next aisle along is the way up.
      const a = aisle(c.u);
      if (c.o < 15.8 && BANKS.includes(a)) return round(lane, (a + 1) / SECTIONS, at(16, a + 1));
      return climb(p, c, 24.4, at);
    }
    if (q.lv !== 'up') {
      if (Math.abs(c.o - lane) > 0.3) return climb(p, c, lane, at);
      return round(lane, bank / SECTIONS + 1.2 / ringLen(lane), at(17, bank, 1.2));
    }
    return rows(p, q, c, t, lane, 1, round, at);
  }
  if (p.lv === 'hall') {
    // Step clear of the foot of the stairs before turning inwards.
    const nb = near(c.u, BANKS),
      ne = off(c.o, c.u, nb);
    // Somewhere at the foot of an escalator: come round the side, as if going up.
    const tb = near(t.u, BANKS),
      foot = q.lv === 'hall' && t.o > RAMP.lo - 0.6 && Math.abs(off(t.o, t.u, tb)) < 3;
    if (foot) {
      const e = off(c.o, c.u, tb);
      if (c.o > RAMP.lo - 0.6 && Math.abs(e) < 6) return [q.x, q.z];
      if (c.o > 17 && Math.abs(e) < 5) return at(RAMP.lo + 0.5, tb, e > 0 ? 3 : -3);
      return Math.abs(e) < 4.5 && Math.abs(e) > 2.8
        ? at(20, tb, Math.sign(e) * 3.4)
        : round(16.95, tb / SECTIONS - 3.6 / ringLen(16.95), at(20, tb, -3.6));
    }
    if (q.lv !== 'up' && c.o > 17.7 && Math.abs(ne) < 2.75 && Math.hypot(q.x - p.x, q.z - p.z) > 2)
      return at(Math.abs(ne) < 2.25 ? RAMP.lo + 0.4 : c.o - 1, nb, (Math.sign(ne) || 1) * 2.9);
    if (q.lv === 'hall') {
      const L = ringLen(16.95),
        d = Math.abs(wrap(t.u - c.u)) * L;
      if (d < 4 && Math.abs(c.o - t.o) < 8) return [q.x, q.z];
      return round(16.95, t.u, [q.x, q.z]);
    }
    if (q.lv === 'bowl') return round(16.95, port / SECTIONS, at(12.2, port), 4.8);
    // Up: round the side of the bank to its foot.
    const e = off(c.o, c.u, bank);
    if (c.o > RAMP.lo - 0.5 && Math.abs(e) < 2.6) return Math.abs(e + 1.2) < 0.5 ? at(RAMP.lo - 1.5, bank, -1.2) : at(RAMP.lo + 0.5, bank, -1.2);
    if (c.o > 17 && Math.abs(e) < 5) return at(RAMP.lo + 0.5, bank, e > 0 ? 2.5 : -2.5);
    return Math.abs(e) < 4.5 && Math.abs(e) > 2.8
      ? at(20, bank, Math.sign(e) * 3.4)
      : round(16.95, bank / SECTIONS - 3.6 / ringLen(16.95), at(20, bank, -3.6));
  }
  if (q.lv !== 'bowl') {
    if (c.o > TOP) return round(12.1, port / SECTIONS, at(14, port));
    if (c.o > -0.4) return climb(p, c, 12, at);
    return base(p, c, port, at);
  }
  if (c.o > TOP) {
    if (t.o > TOP) return round(12.1, t.u, [q.x, q.z]);
    let g = t.o > -0.4 ? ups(t.u) : ups(c.u);
    if (t.o < 0 && g % 12 === 6) g++;
    return round(12.1, g / SECTIONS, at(TOP - 0.8, g));
  }
  if (c.o > -0.4) return t.o > -0.4 ? rows(p, q, c, t, 12.1, 0, round, at) : climb(p, c, -1.2, at);
  if (t.o > -0.4) return base(p, c, ups(t.u), at);
  const b = bench(p, q.x, q.z);
  if (b) return b;
  if (p.z > -9.6 && p.z < -8.42 && Math.abs(p.x) < 10.9 && Math.hypot(q.x - p.x, q.z - p.z) > 0.5) return [p.x, -8.2];
  const s = Math.sign(p.x);
  if (Math.abs(p.x) > 15.3 && q.x * s > 15.3 && p.z * Math.sign(p.z - q.z) > -1.3 && Math.abs(p.z - q.z) > 1.5)
    return [s * 15.45, Math.abs(p.x) > 15.7 ? p.z : q.z];
  return [q.x, q.z];
}
const ups = u => aisle(u);
function climb(p, c, o, at) {
  let a = aisle(c.u);
  // Two aisles come down behind a basket: use the next one along.
  if (o < 0 && a % 12 === 6) a++;
  if (p.lv === 'up' && c.o > 15.6 && BANKS.includes(a)) a++;
  if (Math.abs(off(c.o, c.u, a)) > 0.45) return at(c.o, a);
  return at(c.o + cl(o - c.o, -1, 1), a);
}
// Along the apron to the foot of an aisle.
function base(p, c, a, at) {
  if (a % 12 === 6) a += off(0, c.u, a) < 0 ? -1 : 1;
  const [x, z] = at(-1, a);
  if (c.o > -1.45 && Math.abs(off(c.o, c.u, a)) < 0.5) return at(1, a);
  const u = ringOf(p.x, p.z).u,
    L = ringLen(-1.2);
  if (c.o < -3 && p.z > -7) return hoop(...ringAt(-1.2, u));

  const d = wrap(a / SECTIONS - u);
  const n = Math.abs(d * L) < 1 ? [x, z] : ringAt(-1.1, u + cl(d, -3 / L, 3 / L));
  return bench(p, n[0], n[1]) || hoop(n[0], n[1]);
}
// Round the scorer's table and the benches, through the gaps.
function bench(p, x, z) {
  const f = p.z > -9.6;
  if (f === z > -9.6 || (Math.abs(p.x) > 10.9 && Math.abs(x) > 10.9)) return null;
  const g = [-11.1, -4.015, 4.015, 11.1].reduce((a, b) => (Math.abs(b - p.x) + Math.abs(b - x) < Math.abs(a - p.x) + Math.abs(a - x) ? b : a));
  return Math.abs(p.x - g) > 0.05 && Math.abs(p.x - g) < 30 ? [g, f ? Math.max(-8.3, Math.min(p.z, -8.3)) : -10.2] : [g, f ? -10.2 : -8.2];
}
// The baskets reach back to the boards: pass in front of the base.
const hoop = (x, z) => (Math.abs(x) > 15.6 && Math.abs(z) < 2.3 ? [Math.sign(x) * 15.55, z] : [x, z]);
function rows(p, q, c, t, lane, ti, round, at) {
  const T = TIERS[ti],
    k = o => Math.floor((o - T.o) / T.d),
    here = aisle(c.u);
  let a = aisle(t.u);
  if (ti === 1 && t.o > 15.5 && BANKS.includes(a)) a++;
  if (k(c.o) === k(t.o) && Math.abs(wrap(t.u - c.u)) < 1.7 / SECTIONS) {
    const L = ringLen(c.o);
    return ringAt(c.o, c.u + cl(wrap(t.u - c.u), -0.8 / L, 0.8 / L)).slice(0, 2);
  }
  if (a === here || Math.abs(c.o - lane) < (ti ? 0.3 : 0.5)) {
    if (a !== here || Math.abs(off(c.o, c.u, a)) > 0.45)
      return Math.abs(c.o - lane) < (ti ? 0.3 : 0.5) ? round(lane, a / SECTIONS, at(c.o, a)) : at(c.o, a);
    return at(c.o + cl(t.o - c.o, -1, 1), a);
  }
  return climb(p, c, lane, at);
}
