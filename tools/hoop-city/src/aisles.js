// Floor plan of the team store, shared by the job, its visitors and the model.
// Two rows of racks: along the back wall and across the middle, with a long counter in front.
export const RACKS = {
  jersey: [-7, -10],
  cap: [-2.4, -10.2],
  scarf: [2.4, -10.2],
  ball: [7, -10],
  tee: [-6, -5.4],
  hoodie: [-2, -5.4],
  mug: [2, -5.4],
  foam: [6, -5.4],
};
export const AISLES = {
  box: [-9.4, -9.5, 9.4, 3.4],
  blocks: [...['tee', 'hoodie', 'mug', 'foam'].map(k => [...RACKS[k], 2.3, 0.6]), [5, 1.1, 5.2, 0.9], [8.7, -1.6, 1.2, 1]],
  cam: { h: 4.7, d: 5.9, f: 50, k: 0.3, cz: -1, ahead: 2.9, lim: [-6, 6], port: 1.35 },
};
// Where to stand at a rack.
export const reach = k => [RACKS[k][0], RACKS[k][1] + 1.05];
const near = (L, a, b) => L.reduce((m, g) => (Math.abs(g - a) + Math.abs(g - b) < Math.abs(m - a) + Math.abs(m - b) ? g : m));
// Next point on the way from (fx, fz) to (x, z), round the middle racks and the counter.
export function hop(x, z, fx, fz) {
  const cross = (line, lo, hi, gaps, hit) => {
    const up = z > line;
    if (fz > lo + 0.05 && fz < hi - 0.05) {
      const g = near(gaps, fx, fx);
      if (Math.abs(fx - g) < 0.9 && hit) return [g, up ? hi : lo];
    }
    if (fz > line === up || !hit) return null;
    const g = near(gaps, fx, x);
    return Math.abs(fx - g) > 0.35 ? [g, fz > line ? Math.max(hi, Math.min(fz, hi + 0.6)) : Math.min(lo, Math.max(fz, lo - 0.6))] : [g, up ? hi : lo];
  };
  return (
    (fz > -3 && z > 1.1 !== fz > 1.1 && Math.max(x, fx) > 2.1 ? cross(1.1, 0.2, 2, [1.8, 8.4], true) : null) ||
    cross(-5.4, -6.5, -4.3, [-8.4, -4, 0, 4, 8.4], z > -5.4 !== fz > -5.4 || (fz > -6.4 && fz < -4.4)) ||
    (z > 1.1 && x > 2.1 && fz < 1.1 && fz > -3 ? cross(1.1, 0.2, 2, [1.8, 8.4], true) : null) || [x, z]
  );
}
// The whole way, as a list of points.
export function path(fx, fz, x, z) {
  const L = [];
  for (let i = 0; i < 9; i++) {
    const p = hop(x, z, fx, fz);
    L.push(p);
    if (p[0] === x && p[1] === z) break;
    [fx, fz] = p;
  }
  return L;
}
