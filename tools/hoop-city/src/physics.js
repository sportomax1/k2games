// The ball against the basket: gravity, the iron, the glass and the bracket between them.
// The simulation decides whether a shot is good (skill, defense, timing); `aim` then looks for a
// throw that really does that, so what you see is a true flight and true bounces, never a ball that
// is steered. Everything runs in fixed steps, so a throw plays back exactly as it was worked out.
// Units are meters and seconds, in the frame of the basket at +x. No rendering here.
const G = 9.81,
  BR = 0.121,
  RX = 12.7254,
  RY = 3.05,
  RR = 0.2286,
  TUBE = 0.0105,
  FACE = 13.0875,
  hyp = Math.hypot;
export const H = 1 / 240;

// Push the ball out of whatever it is in and turn its speed around. Returns how hard it hit.
function bounce(b, nx, ny, nz, deep, e, grip) {
  b.x += nx * deep;
  b.y += ny * deep;
  b.z += nz * deep;
  const v = b.vx * nx + b.vy * ny + b.vz * nz;
  if (v >= 0) return 0;
  const j = -(1 + e) * v;
  b.vx = (b.vx - v * nx) * grip + v * nx + j * nx;
  b.vy = (b.vy - v * ny) * grip + v * ny + j * ny;
  b.vz = (b.vz - v * nz) * grip + v * nz + j * nz;
  return -v;
}
// One contact with the basket, if there is one: ['rim' or 'board', speed].
export function touch(b, lid) {
  const dx = b.x - RX,
    dy = b.y - RY;
  if (dx < -0.75 || dx > 0.9 || dy < -0.5 || dy > 1.3 || Math.abs(b.z) > 1.15) return null;
  let hit = null;
  // glass
  if (b.x > FACE - BR && b.x < FACE + 0.02 && b.y > 2.8 && b.y < 4.02 && Math.abs(b.z) < 0.97) {
    const v = bounce(b, -1, 0, 0, b.x - FACE + BR, 0.68, 0.94);
    if (v > 0.15) hit = ['board', v];
  }
  // iron: the nearest point of the ring
  const r = hyp(dx, b.z),
    k = r > 1e-5 ? RR / r : 0,
    qx = k ? dx * k : RR,
    qz = b.z * k,
    ax = dx - qx,
    az = b.z - qz,
    d = hyp(ax, dy, az),
    R = BR + TUBE;
  if (lid && r < RR && Math.abs(dy) < BR) {
    // A loose ball never falls through by accident: it rolls off the top or the bottom.
    const v = bounce(b, 0, dy > 0 ? 1 : -1, 0, BR - Math.abs(dy), 0.4, 0.98);
    b.vx -= 1.1;
    return ['rim', v];
  }
  if (d < R && d > 1e-6) {
    const v = bounce(b, ax / d, dy / d, az / d, R - d, 0.56, 0.95);
    if (v > 0.12) hit = ['rim', v];
  }
  // bracket behind the ring
  if (dx > RR) {
    const e = hyp(dy, Math.max(0, Math.abs(b.z) - 0.07)),
      z = Math.sign(b.z) * Math.max(0, Math.abs(b.z) - 0.07);
    if (e < BR + 0.025 && e > 1e-6) {
      const v = bounce(b, 0, dy / e, z / e, BR + 0.025 - e, 0.5, 0.92);
      b.vx -= 0.02;
      if (v > 0.12) hit = ['rim', v];
    }
  }
  return hit;
}
export function fall(b, h = H) {
  b.vy -= G * h;
  b.x += b.vx * h;
  b.y += b.vy * h;
  b.z += b.vz * h;
}
// Follow a throw to its end. 1: through the ring. -1: clear of the basket. 0: neither in time.
function run(s, max) {
  const b = { ...s };
  let hits = 0,
    glass = 0,
    first = 0;
  for (let n = 1; n <= max; n++) {
    const y0 = b.y;
    fall(b);
    const t = touch(b);
    if (t) {
      first ||= n;
      t[0] === 'rim' ? hits++ : glass++;
      if (hits > 9) return null;
    }
    const r = hyp(b.x - RX, b.z);
    if (y0 >= RY - 0.04 && b.y < RY - 0.04 && r < RR - 0.05) return { in: 1, n, first: first || n, hits, glass, b };
    if (b.y < RY - 0.24 && b.vy < 0) return { in: 0, n, first: first || n, hits, glass, b };
    if (first && r > 0.62 && (b.x < RX || Math.abs(b.z) > 0.9)) return { in: 0, n, first, hits, glass, b };
  }
  return null;
}
// from: {x, y, z} of the hands, in the basket's frame. Returns the throw that does what was decided.
export function aim(from, { made, q = 0.7, kind = 'jump', T, rnd }) {
  const D = hyp(RX - from.x, from.z),
    ux = (RX - from.x) / (D || 1),
    uz = -from.z / (D || 1),
    slant = Math.abs(from.z) / (D || 1),
    lay = kind === 'layup',
    glass = lay ? slant > 0.3 && from.x < FACE - 0.3 && rnd() < 0.8 : kind === 'jump' && D < 5.4 && slant > 0.45 && slant < 0.85 && rnd() < 0.4;
  let best = null;
  for (let i = 0; i < 90; i++) {
    const wide = 1 + i / 30,
      bank = glass && i < 55,
      t = T * (1 + (rnd() - 0.5) * (bank ? 0.3 : 0.08) * wide);
    let ex, ez;
    if (made) {
      const k = (q >= 1 ? 0.02 : 0.03 + (1 - q) * 0.14) * wide;
      ex = (rnd() - 0.5) * 2 * k;
      ez = (rnd() - 0.5) * 2 * k * 0.7;
    } else {
      // Most misses are long or short; a bad release can be anywhere, or nothing but air.
      const far = (rnd() < 0.62 ? 1 : -1) * (0.13 + rnd() * 0.17 + (q < 0.25 ? 0.2 * rnd() : 0)),
        side = (rnd() - 0.5) * (0.22 + (1 - q) * 0.2);
      ex = far;
      ez = side;
    }
    const tx = (bank ? RX + 0.44 + rnd() * 0.2 : RX) + ux * ex - uz * ez,
      tz = (bank ? from.z * -0.05 : 0) + uz * ex + ux * ez,
      s = {
        x: from.x,
        y: from.y,
        z: from.z,
        vx: (tx - from.x) / t,
        vz: (tz - from.z) / t,
        vy: (RY + (bank ? 0.22 : 0) - from.y) / t + (G * t) / 2,
      },
      e = run(s, Math.ceil((t + 1.9) / H));
    if (!e || !!e.in !== !!made) continue;
    if (made && e.hits > 5) continue;
    best = { s, e };
    // A clean release should look clean.
    if (made && q >= 1 && e.hits && i < 45) continue;
    if (bank && !e.glass) continue;
    break;
  }
  return (
    best && {
      ...best.s,
      N: best.e.n,
      F: best.e.first,
      clean: !best.e.hits && !best.e.glass,
      air: !made && !best.e.hits && !best.e.glass,
      end: best.e.b,
    }
  );
}
