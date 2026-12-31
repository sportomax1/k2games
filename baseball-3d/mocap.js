// Motion capture (CMU Graphics Lab, retargeted by tools/baseball-assets/bake_mocap.py): sampling, blending, mirroring.
// A pose holds the hips (x, z in leg lengths), the lower ankle's clearance, and 15 root-space bone rotations.
import { pack } from './assets.js';
export const MO = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, uarmL: 5, farmL: 6, uarmR: 7, farmR: 8, thighL: 9, shinL: 10, footL: 11, thighR: 12, shinR: 13, footR: 14 };
const N = 15, W = 4 + N * 4, SWAP = [0, 1, 2, 3, 4, 7, 8, 5, 6, 12, 13, 14, 9, 10, 11];
export const pose = () => new Float32Array(W);
export const has = () => !!pack.mo;
export const clip = n => pack.mo[n];
const tidy = o => { for (let b = 4; b < W; b += 4) { const l = Math.hypot(o[b], o[b + 1], o[b + 2], o[b + 3]) || 1; o[b] /= l; o[b + 1] /= l; o[b + 2] /= l; o[b + 3] /= l; } return o; };
export function mix(o, a, b, w) { // o = a toward b by w
  for (let i = 0; i < 4; i++) o[i] = a[i] + (b[i] - a[i]) * w;
  for (let q = 4; q < W; q += 4) { const s = a[q] * b[q] + a[q + 1] * b[q + 1] + a[q + 2] * b[q + 2] + a[q + 3] * b[q + 3] < 0 ? -1 : 1; for (let k = q; k < q + 4; k++) o[k] = a[k] * (1 - w) + b[k] * s * w; }
  return tidy(o);
}
export function sample(o, name, f, loop) { // f: frame number
  const c = pack.mo[name], n = c.n, S = c.d; f = loop ? ((f % n) + n) % n : Math.min(n - 1.001, Math.max(0, f)); const i = f | 0, w = f - i, A = i * W, B = ((i + 1) % n) * W;
  for (let k = 0; k < 4; k++) o[k] = (S[A + k] * (1 - w) + S[B + k] * w) / 8000;
  for (let q = 4; q < W; q += 4) { let d = 0; for (let k = q; k < q + 4; k++) d += S[A + k] * S[B + k]; const s = d < 0 ? -w : w; for (let k = q; k < q + 4; k++) o[k] = S[A + k] * (1 - w) + S[B + k] * s; }
  return tidy(o);
}
const tmp = pose();
export function flip(o) { // left for right
  tmp.set(o); o[0] = -tmp[0]; for (let b = 0; b < N; b++) { const a = 4 + b * 4, s = 4 + SWAP[b] * 4; o[a] = tmp[s]; o[a + 1] = -tmp[s + 1]; o[a + 2] = -tmp[s + 2]; o[a + 3] = tmp[s + 3]; } return o;
}
export const get = (q, o, b) => q.fromArray(o, 4 + MO[b] * 4);
export function unpack(raw) { const n = new DataView(raw).getUint32(0, true), m = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), all = new Int16Array(raw, 4 + n), out = {}; for (const [k, c] of Object.entries(m.clips)) out[k] = { ...c, d: all.subarray(c.o, c.o + c.n * W) }; return out; }
