// Trick shots: what each one looks like, how hard it is, the path the ball takes, and the
// props. Used by PIG and HORSE, by the hype crew and mascot at timeouts, and by their show.
import * as T from 'three';
import { C } from './sim.js';
import { M, add, cyl, rbox } from './venues.js';

// act: pose; k: what is left of your usual chance; w: size of the release window; far: longest range
// that still works; feet: stays on the floor; back: faces away; turn: full turns in the air;
// via: the ball goes off the floor or the glass; prop: what you need for it.
export const TRICKS = [
  { k: 'normal', icon: '🏀', name: 'Jump shot', odds: 1, w: 1, far: 15, pts: 1 },
  { k: 'fade', icon: '🌙', name: 'Fadeaway', act: 'shoot', fade: 1, odds: 0.88, w: 0.9, far: 9, pts: 2 },
  { k: 'hook', icon: '🪝', name: 'Hook shot', act: 'hook', odds: 0.88, w: 1, far: 6.5, pts: 2 },
  { k: 'granny', icon: '👵', name: 'Granny shot', act: 'granny', feet: 1, odds: 0.92, w: 1.1, far: 8, pts: 2 },
  { k: 'glass', icon: '🪟', name: 'Off the glass', act: 'shoot', via: 'glass', odds: 0.86, w: 0.95, far: 8, pts: 2 },
  { k: 'spin', icon: '🌀', name: '360 spin', act: 'shoot', turn: 1, odds: 0.76, w: 0.85, far: 8, pts: 3 },
  { k: 'floor', icon: '⤵️', name: 'Off the floor', act: 'floorshot', feet: 1, via: 'floor', odds: 0.7, w: 0.85, far: 8, pts: 3 },
  { k: 'behind', icon: '🎩', name: 'Behind the back', act: 'behindback', feet: 1, odds: 0.72, w: 0.85, far: 8, pts: 4 },
  { k: 'backward', icon: '🙃', name: 'Backward, over the head', act: 'overhead', back: 1, feet: 1, odds: 0.66, w: 0.8, far: 14, pts: 4 },
  { k: 'kick', icon: '🦵', name: 'Drop kick', act: 'dropkick', feet: 1, odds: 0.58, w: 0.75, far: 14, pts: 5 },
  { k: 'chair', icon: '🪑', name: 'Sitting in a chair', act: 'chairshot', feet: 1, prop: 'chair', odds: 0.8, w: 0.9, far: 8, pts: 3 },
  { k: 'blind', icon: '🙈', name: 'Blindfolded', act: 'shoot', prop: 'blind', odds: 0.9, w: 1.15, far: 8, pts: 4 },
  { k: 'tramp', icon: '🚀', name: 'Trampoline dunk', act: 'dunk', prop: 'tramp', odds: 1, w: 0.9, far: 5, near: 1, pts: 3 },
];
// Not a trick at all: the layup from the warm-up lines. Same run-up, no trampoline.
const LAY = { k: 'layup', icon: '🏀', name: 'Layup', act: 'layup', odds: 1.2, w: 1.35, far: 9, near: 1, run: 1, pts: 1 };
export const trick = k => (k === 'layup' ? LAY : TRICKS.find(t => t.k === k)) || TRICKS[0];

const arc = (a, b, t) => ({ a, b, T: t });
// The whole flight, leg by leg, from the hand to the rim (or wherever a miss comes down).
export function legs(via, from, to, dir) {
  const D = Math.hypot(to[0] - from[0], to[2] - from[2]);
  if (via === 'floor') {
    const m = [from[0] + (to[0] - from[0]) * 0.52, 0.121, from[2] + (to[2] - from[2]) * 0.52];
    return [arc(from, m, 0.24 + D * 0.022), arc(m, to, 0.95 + D * 0.03)];
  }
  if (via === 'glass') {
    const m = [dir * (C.L - 1.36), 3.52, to[2] + (from[2] - to[2]) * 0.05];
    return [arc(from, m, 0.5 + D * 0.07), arc(m, to, 0.2)];
  }
  return [arc(from, to, D < 1 ? 0.12 : 0.55 + D * 0.075)];
}
// Where the ball is after t seconds: writes to out, returns which leg it is on.
export function along(L, t, out) {
  let i = 0;
  while (i < L.length - 1 && t > L[i].T) t -= L[i++].T;
  const { a, b, T: d } = L[i],
    s = Math.min(t, d),
    u = s / d,
    vy = (b[1] - a[1] + (C.G * d * d) / 2) / d;
  out.set(a[0] + (b[0] - a[0]) * u, a[1] + vy * s - (C.G * s * s) / 2, a[2] + (b[2] - a[2]) * u);
  return i;
}
export const total = L => L.reduce((n, l) => n + l.T, 0);

export function propFor(k) {
  const g = new T.Group();
  if (k === 'chair') {
    const m = M(0x2a5bd0, 0.45),
      s = M(0xc9ced6, 0.3, 0.8);
    add(g, rbox(0.46, 0.05, 0.44, 0.02), m, 0, 0.45, 0);
    add(g, rbox(0.46, 0.34, 0.04, 0.02), m, 0, 0.8, -0.23);
    for (const x of [-0.2, 0.2]) {
      add(g, cyl(0.013, 0.013, 0.44, 10), s, x, 0.22, 0.18);
      add(g, cyl(0.013, 0.013, 0.98, 10), s, x, 0.49, -0.21);
    }
  }
  if (k === 'tramp') {
    add(g, new T.TorusGeometry(0.62, 0.05, 14, 44), M(0x2a5bd0, 0.5), 0, 0.34, 0, Math.PI / 2);
    g.bed = add(g, cyl(0.6, 0.6, 0.02, 40), M(0x0e1013, 0.7), 0, 0.34, 0);
    for (let i = 0; i < 4; i++)
      add(g, cyl(0.02, 0.02, 0.34, 10), M(0xc9ced6, 0.3, 0.8), Math.cos(i * 1.57 + 0.8) * 0.6, 0.17, Math.sin(i * 1.57 + 0.8) * 0.6);
  }
  if (k === 'blind') {
    add(g, new T.CylinderGeometry(0.098, 0.098, 0.05, 30, 1, true).scale(1, 1, 1.18), M(0xd8302a, 0.8, 0, { side: T.DoubleSide }), 0, 0, 0);
    add(g, rbox(0.05, 0.12, 0.012, 0.004), M(0xd8302a, 0.8), 0.02, -0.05, -0.12, 0.2);
  }
  return g;
}
