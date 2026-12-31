// Plays captured movement on the hockey skeleton.
import * as THREE from 'three';
import { RAW } from './mocap.js';
const PAR = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14], ID = Object.keys(RAW);
export const CLIP = Object.fromEntries(ID.map((k, i) => [k, i + 1])), DUR = (k) => (RAW[k].n - 1) / 30, STRIDE = RAW.walk.d;
const data = ID.map((k) => { const s = atob(RAW[k].b), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new Int16Array(b.buffer); });
const Q = Array.from({ length: 16 }, () => new THREE.Quaternion()), q2 = new THREE.Quaternion(), e = new THREE.Euler(), hip = new THREE.Vector3();
/** World rotation of all 16 captured bones, and the hips, at time t (looped, or held at the end). */
export function sample(id, t, loop = true) {
  const D = data[id - 1], n = RAW[ID[id - 1]].n, f = loop ? ((t * 30) % (n - 1) + n - 1) % (n - 1) : Math.min(Math.max(t * 30, 0), n - 1.001), a = Math.floor(f), k = f - a, o = a * 51, p = o + 51;
  for (let i = 0; i < 16; i++) { const j = i * 3; Q[i].setFromEuler(e.set(D[o + j] / 3000, D[o + j + 1] / 3000, D[o + j + 2] / 3000)); q2.setFromEuler(e.set(D[p + j] / 3000, D[p + j + 1] / 3000, D[p + j + 2] / 3000)); Q[i].slerp(q2, k); if (PAR[i] >= 0) Q[i].premultiply(Q[PAR[i]]); }
  hip.set(D[o + 48] + (D[p + 48] - D[o + 48]) * k, D[o + 49] + (D[p + 49] - D[o + 49]) * k, D[o + 50] + (D[p + 50] - D[o + 50]) * k).divideScalar(3000); return { Q, hip };
}
