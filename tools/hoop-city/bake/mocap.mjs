// Turns captured movement into Hoop City's own pose channels (see src/anim.js) and writes src/mocap.js.
// Source: the Carnegie Mellon Graphics Lab motion capture database (mocap.cs.cmu.edu, free for any
// use; created with funding from NSF EIA-0196217), already cut and packed in blitz-rampage/mocap.js:
// 16 bones x 3 angles and the hips, 30 a second.   Run: node tools/hoop-city/bake/mocap.mjs
import { writeFileSync } from 'node:fs';
import { RAW } from '../../../blitz-rampage/mocap.js';

const PAR = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14];
const { sin, cos, atan2, asin, hypot, min, max, PI } = Math;
const mul = (a, b) => [0, 1, 2].map(i => [0, 1, 2].map(j => a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j]));
const tr = a => [0, 1, 2].map(i => [0, 1, 2].map(j => a[j][i]));
const ap = (a, v) => a.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const add = (...v) => v.reduce((a, b) => a.map((x, i) => x + b[i]));
const eul = (x, y, z) => {
  const [a, b, c, d, e, f] = [cos(x), sin(x), cos(y), sin(y), cos(z), sin(z)];
  return mul(mul([[1, 0, 0], [0, a, -b], [0, b, a]], [[c, 0, d], [0, 1, 0], [-d, 0, c]]), [[e, -f, 0], [f, e, 0], [0, 0, 1]]); // prettier-ignore
};
// Angles in the order the rig turns its trunk: about y, then x, then z.
const yxz = m => [asin(max(-1, min(1, -m[1][2]))), atan2(m[0][2], m[2][2]), atan2(m[1][0], m[1][1])];
// The rig, standing, in its own units.
const HIP = 1.177 * 0.985,
  TH = 0.526,
  SH = 0.574,
  ANK = 0.09,
  UA = 0.326,
  FA = 0.337,
  LEG = 1.1 / 0.98;

function frames(c) {
  const b = Buffer.from(c.b, 'base64'),
    F = [];
  for (let f = 0; f < c.n; f++) {
    const v = i => b.readInt16LE((f * 51 + i) * 2) / 3000,
      G = [];
    PAR.forEach((p, k) => {
      const m = eul(v(k * 3), v(k * 3 + 1), v(k * 3 + 2));
      G.push(p < 0 ? m : mul(G[p], m));
    });
    const [hrx, hry, hrz] = yxz(G[0]),
      [sx, sy, sz] = yxz(mul(tr(G[0]), G[2])),
      [ex, ey] = yxz(mul(tr(G[2]), G[3])),
      q = { hrx, hry, hrz, sx, sy, sz, nx: ex + (sx + hrx) * 0.7, ny: ey + sy * 0.7 + hry * 0.4 };
    const hip = [v(48) * LEG, v(49) * LEG, v(50) * LEG];
    q.h = hip;
    const half = eul(0, 0, 0).map((r, i) => r.map((_, j) => (G[0][i][j] + G[2][i][j]) / 2)),
      chest = add(hip, ap(G[0], [0, 0.11, 0.03]), ap(half, [0, 0.157, 0]));
    for (const [s, sg, A, L] of [
      ['l', 1, 4, 10],
      ['r', -1, 7, 13],
    ]) {
      const up = ap(G[A], [0, -1, 0]),
        fo = ap(G[A + 1], [0, -1, 0]),
        sh = add(chest, ap(G[2], [sg * 0.233, 0.293, 0.04]));
      q[s + 't'] = add(sh, up.map(x => x * UA), fo.map(x => x * FA)); // prettier-ignore
      // The arm against the chest: forward swing, out to the side, and the elbow.
      const u = ap(tr(G[2]), up);
      q[s + 'ax'] = atan2(-u[2], -u[1]);
      q[s + 'az'] = asin(max(-1, min(1, u[0])));
      q[s + 'e'] = Math.acos(max(-1, min(1, up[0] * fo[0] + up[1] * fo[1] + up[2] * fo[2])));
      q[s + 'k'] = add(hip, ap(G[0], [sg * 0.127, 0.004, 0.06]), ap(G[L], [0, -TH, 0]), ap(G[L + 1], [0, -SH, 0]));
      const t = ap(G[L + 2], [0, 0, 1]);
      q[s + 'p'] = asin(max(-1, min(1, -t[1])));
      q[s + 'w'] = atan2(t[0], t[2]);
    }
    F.push(q);
  }
  // Stand it on the floor.
  const low = [...F.flatMap(q => [q.lk[1], q.rk[1]])].sort((a, b) => a - b)[Math.floor(F.length * 0.1)] - ANK;
  for (const q of F) for (const v of [q.h, q.lk, q.rk, q.lt, q.rt]) v[1] -= low;
  return F;
}
const lift = p => (p > 0 ? sin(min(p, 1.4)) * 0.17 : -sin(p) * 0.05);
const pack = L => Buffer.from(Int16Array.from(L, x => max(-32767, min(32767, Math.round(x * 5000)))).buffer).toString('base64');

// ---- strides: one cycle from a left heel strike, both sides averaged so nobody limps
const N = 32,
  TR = ['hx', 'hy', 'hrx', 'hry', 'hrz', 'sx', 'sy', 'sz', 'nx', 'ax', 'az', 'e'];
function gait(name) {
  const F = frames(RAW[name]),
    n = F.length - 1,
    mean = F.slice(0, n).reduce((s, q) => s + q.h[0], 0) / n,
    at = (k, u) => {
      const x = (((u % 1) + 1) % 1) * n,
        i = Math.floor(x);
      return k(F[i]) + (k(F[(i + 1) % n]) - k(F[i])) * (x - i);
    },
    both = (l, r, sg, u) => (at(l, u) + sg * at(r, u + 0.5)) / 2,
    same = (k, sg, u) => both(q => q[k], q => q[k], sg, u); // prettier-ignore
  const T = TR.map(k =>
    [...Array(N)].map((_, i) => {
      const u = i / N;
      if (k === 'hx') return both(q => q.h[0] - mean, q => q.h[0] - mean, -1, u); // prettier-ignore
      if (k === 'hy') return both(q => q.h[1] - HIP, q => q.h[1] - HIP, 1, u); // prettier-ignore
      if (['ax', 'e'].includes(k)) return both(q => q['l' + k], q => q['r' + k], 1, u); // prettier-ignore
      if (k === 'az') return both(q => q.laz, q => q.raz, -1, u); // prettier-ignore
      return same(k, ['hry', 'hrz', 'sy', 'sz'].includes(k) ? -1 : 1, u);
    }),
  );
  const p = u => both(q => q.lp, q => q.rp, 1, u), // prettier-ignore
    y = u => both(q => q.lk[1], q => q.rk[1], 1, u) - ANK, // prettier-ignore
    z = u => both(q => q.lk[2] - q.h[2], q => q.rk[2] - q.h[2], 1, u); // prettier-ignore
  // Off the ground once the foot is higher than rolling onto the toes accounts for.
  let off = 0.2;
  while (off < 0.8 && y(off) - lift(p(off)) < 0.04) off += 0.005;
  const foot = [0, 1].map(w =>
    [...Array(17)].map((_, i) => {
      const u = w ? off + (1 - off) * (i / 16) : off * (i / 16);
      return [w ? max(0, y(u) - lift(p(u))) : 0, p(u), w ? (z(u) - z(off)) / (z(1) - z(off)) - 0.5 : 0];
    }),
  );
  console.log(name, 'toe off', off.toFixed(2), 'hips', T[1].map(x => x.toFixed(2)).join(' '));
  return { off, t: pack(T.flat()), f: pack(foot.flat(2)) };
}
// ---- whole moves, 15 a second
const CH = 'hx hy hz hrx hry hrz sx sy sz nx ny lfx lfy lfz lfp lfw rfx rfy rfz rfp rfw ltx lty ltz rtx rty rtz'.split(' ');
function clip(name, a = 0, b = 1e9) {
  const F = frames(RAW[name]).slice(a, b),
    w = [];
  let py = 0;
  const L = F.filter((_, i) => i % 2 === 0).map(q => {
    const r = [q.h[0], q.h[1] - HIP, q.h[2], q.hrx, q.hry, q.hrz, q.sx, q.sy, q.sz, q.nx, q.ny];
    for (const s of ['l', 'r'])
      r.push(
        q[s + 'k'][0],
        max(0, q[s + 'k'][1] - ANK - lift(q[s + 'p'])),
        q[s + 'k'][2] - (q[s + 'p'] > 0 ? (1 - cos(q[s + 'p'])) * 0.12 : 0),
        q[s + 'p'],
        q[s + 'w'],
      );
    r.push(...q.lt, ...q.rt);
    // A full turn keeps going round instead of jumping back.
    r[4] = py = r[4] - Math.round((r[4] - py) / 2 / PI) * 2 * PI;
    return r;
  });
  console.log(name, L.length, 'yaw', min(...L.map(r => r[4])).toFixed(2), max(...L.map(r => r[4])).toFixed(2), 'top', max(...L.map(r => r[1])).toFixed(2), 'hands', max(...L.map(r => max(r[22], r[25]))).toFixed(2), 'drift', max(...L.map(r => hypot(r[0], r[2]))).toFixed(2)); // prettier-ignore
  return { n: L.length, b: pack(L.flat()) };
}
const out = { gait: { walk: gait('walk'), run: gait('run') }, clip: { capjoy: clip('happy', 52, 112) } };
writeFileSync(
  new URL('../src/mocap.js', import.meta.url),
  `// Generated by bake/mocap.mjs. Captured movement from the Carnegie Mellon Graphics Lab database\n// (mocap.cs.cmu.edu, created with funding from NSF EIA-0196217), as this game's own pose channels.\nexport const TR = ${JSON.stringify(TR)};\nexport const CH = ${JSON.stringify(CH)};\nexport const DATA = ${JSON.stringify(out)};\n`,
);
