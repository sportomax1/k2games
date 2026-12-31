// Season records, and how many people they bring through the doors.
import { teams, seeded } from './data.js';

const c01 = (v, a, b) => Math.max(a, Math.min(b, v));
// The real table during a season; otherwise the year the club has had so far.
export function record(app, i) {
  const r = app.day?.season && app.season?.d?.table?.[i];
  if (r) return { w: r.w, l: r.l };
  const q = seeded(i * 53 + 7);
  q();
  const n = 38 + Math.floor(q() * 9),
    p = c01(0.24 + ((teams[i][3] - 71) / 27) * 0.5 + (q() - 0.5) * 0.12, 0.14, 0.84),
    w = Math.round(n * p);
  return { w, l: n - w };
}
export const recordText = (app, i) => {
  const r = record(app, i);
  return `${r.w}–${r.l}`;
};
// Both clubs' wins and losses together: two good teams fill the place, two bad ones do not.
export function turnout(app, home = app.sel.home, away = app.sel.away) {
  const pct = i => {
      const r = record(app, i);
      return (r.w + 2) / (r.w + r.l + 4);
    },
    // The home crowd cares a little more about its own side.
    p = pct(home) * 0.6 + pct(away) * 0.4;
  // An ordinary night is about nine seats in ten. Only two poor clubs leave real gaps.
  return c01(0.62 + p * 0.58, 0.72, 1);
}
export const CAPACITY = 18400;
export const crowdWord = f =>
  f > 0.96 ? 'Sold out' : f > 0.84 ? 'Nearly full' : f > 0.68 ? 'A good crowd' : f > 0.54 ? 'Plenty of empty seats' : 'A quiet night';
