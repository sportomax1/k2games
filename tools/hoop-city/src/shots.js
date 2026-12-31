// How hard a shot is: how far out, how crowded, and which difficulty you play on. Easy, Medium, Hard.
// Shared by the match, the practice gym and the court games, so a shot is the same shot everywhere.
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// Chance that a perfectly timed shot drops. Close in it is nearly safe; every step back costs more.
export function perfect(d, rating, level, con = 0) {
  const near = cl(d - 3, 0, 4.3) * [0.012, 0.03, 0.04][level],
    deep = Math.max(0, d - 7.3) * [0.09, 0.08, 0.085][level];
  return cl([0.96, 0.86, 0.76][level] - near - deep + (rating - 80) * 0.003 - con * [0.25, 0.38, 0.48][level], 0.02, 0.97);
}
// The green zone narrows with range and with hands in your face.
export const tight = (d, con, level) => cl(1 - [0.12, 0.26, 0.36][level] * cl((d - 4) / 8) - [0.14, 0.3, 0.4][level] * con, 0.35, 1);
export const crowdedness = con => (con < 0.15 ? 'wide open' : con < 0.4 ? 'open' : con < 0.7 ? 'contested' : 'smothered');
export const feet = d => Math.round(d * 3.281) + ' ft';
