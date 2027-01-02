// Play diagrams, shared by the game and the phone controller.
import { OFF, DEF, formation, route } from './data.js';
export function drawPlay(cv, i, isDef, mode, flip) {
  const g = cv.getContext('2d'), w = cv.width, h = cv.height, k = w / 54, X = x => w / 2 - x * k * .98, Y = z => h * .66 - z * k * 1.12; g.clearRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 1; for (let z = -5; z < 30; z += 5) { g.beginPath(); g.moveTo(0, Y(z)); g.lineTo(w, Y(z)); g.stroke(); } g.strokeStyle = 'rgba(90,160,255,.8)'; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.stroke();
  const arrow = (pts, c, dash) => { g.strokeStyle = c; g.lineWidth = w / 75; g.lineJoin = 'round'; g.setLineDash(dash ? [4, 4] : []); g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), Math.max(4, Y(p[1])))); g.stroke(); g.setLineDash([]); const a = pts.at(-2), b = pts.at(-1), q = Math.atan2(Math.max(4, Y(b[1])) - Math.max(4, Y(a[1])), X(b[0]) - X(a[0])) || -1.57, bx = X(b[0]), by = Math.max(4, Y(b[1])), s = w / 28; g.beginPath(); g.moveTo(bx - s * Math.cos(q - .5), by - s * Math.sin(q - .5)); g.lineTo(bx, by); g.lineTo(bx - s * Math.cos(q + .5), by - s * Math.sin(q + .5)); g.stroke(); };
  const dot = (x, z, c, r = w / 48) => { g.fillStyle = c; g.beginPath(); g.arc(X(x), Y(z), r, 0, 7); g.fill(); };
  const p = isDef ? OFF[12] : OFF[i], f = formation(p.form, mode, flip), m = flip ? -1 : 1;
  if (mode === 7) { delete f.T; delete f.C; delete f.LT; delete f.RT; if (p.form === 'bone') f.Y = [0, -4.4]; }
  if (isDef) {
    const d = DEF[i], n = mode === 11 ? 4 : 2; for (const s in f) dot(...f[s], 'rgba(255,255,255,.35)');
    for (let j = 0; j < n; j++) { const x = (j - (n - 1) / 2) * 2.7; dot(x, 1.6, '#ffb14a'); arrow([[x, 1.6], [x * 1.2, -3.5]], '#ff8a3c'); }
    const lb = mode === 11 ? 3 : 2; for (let j = 0; j < lb; j++) { const x = (j - (lb - 1) / 2) * 6, z = d.tight ? 3 : 5.5, b = j < d.blitz; dot(x, z, b ? '#ffb14a' : '#8fd0ff'); if (b) arrow([[x, z], [x * (d.from === 'out' ? 1.8 : .5), -3]], '#ff8a3c'); else if (!d.man) { g.fillStyle = 'rgba(110,200,255,.22)'; g.beginPath(); g.ellipse(X(x * 1.8), Y(8), w * .1, h * .1, 0, 0, 7); g.fill(); } }
    for (const s of [-1, 1]) { const z = d.press ? 2 : d.soft ? 10 : 6; dot(s * 20, z, '#8fd0ff'); if (d.man) arrow([[s * 20, z], [s * 20, z + 9]], '#8fd0ff', 1); }
    for (let j = 0; j < d.deep; j++) { const x = d.deep === 1 ? 0 : -16.5 + 33 * j / (d.deep - 1); g.fillStyle = 'rgba(90,150,255,.3)'; g.beginPath(); g.ellipse(X(x), Y(d.soft ? 22 : 17), w * .42 / d.deep + 6, h * .11, 0, 0, 7); g.fill(); } return;
  }
  const abs = q => q.map(([a, b]) => [a * m, b]), G = '#ffd24a', mesh = mode === 7 && p.mesh7 || p.mesh;
  for (const s in p.routes || {}) if (f[s] && p.routes[s] !== 'block') arrow([f[s], ...route(p.routes[s], f[s][0] || m).map(([a, b]) => [f[s][0] + a, f[s][1] + b])], s === 'R' ? '#7fe0a0' : '#ffffff');
  if (p.path) arrow([f[p.qb ? 'QB' : 'R'], ...abs(p.path)], G); if (p.give) arrow([f[mesh], ...abs(p.give)], G); if (p.keep) arrow([f.QB, ...abs(p.keep)], '#ff7d5a'); if (p.pitch && p.keep) { const e = p.keep.at(-1); arrow([f[p.pitch], [m * (e[0] + 5), e[1] - 5], [m * (e[0] + 6), e[1] + 4]], '#7fe0a0', 1); }
  for (const s in f) dot(...f[s], s === 'QB' ? '#ff7d5a' : s === 'R' ? '#7fe0a0' : ['X', 'Z', 'Y', 'T'].includes(s) ? '#fff' : '#9fb0bd');
}
// the picture on each play's sideline card, in playbook order
export const ICON = { off: ['🐂', '🔨', '🔄', '🦒', '🧹', '🎨', '📖', '🚀', '🔱', '🚦', '🎈', '🎩', '🍕', '🎣', '🏒', '🍔', '🏁', '🌊', '💪', '🎬', '📮', '🙏'], def: ['🎯', '🔒', '🔍', '🦈', '🌂', '⛺', '🍀', '🚧', '🌋', '🦅', '💣', '🏰'] };
