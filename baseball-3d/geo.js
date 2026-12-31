// Small mesh kit: merges parts with their own color and placement into one vertex-colored geometry.
import * as T from 'three';
const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), C = new T.Color();
export const part = (g, color = 0xffffff, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => ({ g, color, p, r, s });
export function merge(parts) {
  let n = 0, m = 0; for (const { g } of parts) { n += g.attributes.position.count; m += g.index ? g.index.count : g.attributes.position.count; }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Float32Array(n * 3), U = new Float32Array(n * 2), I = new Uint32Array(m); let v = 0, i = 0;
  for (const { g, color, p, r, s } of parts) {
    const q = g.clone().applyMatrix4(M.compose(new T.Vector3(...p), Q.setFromEuler(E.set(...r)), new T.Vector3(...s))), c = q.attributes.position.count; C.set(color);
    P.set(q.attributes.position.array, v * 3); N.set(q.attributes.normal.array, v * 3); if (q.attributes.uv) U.set(q.attributes.uv.array, v * 2); for (let k = 0; k < c; k++) { K[(v + k) * 3] = C.r; K[(v + k) * 3 + 1] = C.g; K[(v + k) * 3 + 2] = C.b; }
    const ix = q.index; if (ix) for (let k = 0; k < ix.count; k++) I[i++] = ix.array[k] + v; else for (let k = 0; k < c; k++) I[i++] = v + k;
    v += c;
  }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.BufferAttribute(P, 3)); o.setAttribute('normal', new T.BufferAttribute(N, 3)); o.setAttribute('color', new T.BufferAttribute(K, 3)); o.setAttribute('uv', new T.BufferAttribute(U, 2)); o.setIndex(new T.BufferAttribute(I, 1)); return o;
}
export const cap = (r, l, a = 4, b = 10) => new T.CapsuleGeometry(r, l, a, b);
export const ball = (r, a = 14, b = 10) => new T.SphereGeometry(r, a, b);
export const boxg = (x, y, z) => new T.BoxGeometry(x, y, z);
export const cyl = (a, b, h, n = 16, open = false) => new T.CylinderGeometry(a, b, h, n, 1, open);
export const vmat = (o = {}) => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, ...o });
