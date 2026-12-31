// What things are made of, up close: lacquered planks, pebbled leather, sweat, and finer meshes
// for the ten players on the floor.
import * as T from 'three';
import { heightNormal } from './human.js';

const STRIP = 0.057 * 1.3; // one plank, the same width courtCanvas paints
let wood, wear, leather;

// Planks: a shallow groove between strips, faint grain, and lacquer that is never quite flat.
export function woodSurface(m, w, h) {
  const S = 256,
    N = 16,
    q = (Math.PI * 2) / S;
  wood ??= heightNormal(
    S,
    (i, j) => {
      const e = j % (S / N),
        gap = e < 1 ? -0.5 : 0,
        cup = Math.sin((e / (S / N)) * Math.PI) * 0.22;
      return (
        gap +
        cup +
        Math.sin(i * q * 2 + Math.sin(j * q * 3)) * 0.9 +
        Math.sin(j * q * 2 + i * q) * 0.9 +
        Math.sin(j * q * 61 + Math.sin(i * q * 3) * 2) * 0.03
      );
    },
    0.5,
  );
  // Where feet have dulled the shine: big soft patches, not one even gloss.
  wear ??= (() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 304;
    const x = c.getContext('2d');
    x.fillStyle = 'rgb(0,150,0)';
    x.fillRect(0, 0, 512, 304);
    let s = 7;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 220; i++) {
      const near = r() < 0.6,
        a = near ? (r() < 0.5 ? 60 : 452) + (r() - 0.5) * 150 : r() * 512,
        b = near ? 152 + (r() - 0.5) * 190 : r() * 304,
        k = 14 + r() * 46,
        g = x.createRadialGradient(a, b, 0, a, b, k);
      g.addColorStop(0, `rgba(0,${r() < 0.7 ? 235 : 95},0,.2)`);
      g.addColorStop(1, 'rgba(0,150,0,0)');
      x.fillStyle = g;
      x.fillRect(a - k, b - k, k * 2, k * 2);
    }
    return new T.CanvasTexture(c);
  })();
  const n = wood.clone();
  n.needsUpdate = true;
  n.anisotropy = 16;
  n.repeat.set(w / (STRIP * N), h / (STRIP * N));
  n.offset.y = -n.repeat.y % 1;
  m.normalMap = n;
  m.normalScale.set(0.16, 0.16);
  m.roughnessMap = wear;
  m.roughness = 0.52;
  return m;
}

// Leather: some nine thousand pebbles, spread evenly over the ball, and seams set into it.
export function ballSurface(seams) {
  if (leather) return leather;
  const W = 1024,
    H = 512,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#555';
  x.fillRect(0, 0, W, H);
  const n = 9000,
    R = 2.5;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n,
      u = (i * 0.61803398875) % 1,
      v = Math.acos(y) / Math.PI,
      wide = Math.min(60, R / Math.max(0.03, Math.sin(v * Math.PI)));
    for (const o of [0, u * W < wide ? W : u * W > W - wide ? -W : 0]) {
      x.fillStyle = '#999';
      x.beginPath();
      x.ellipse(u * W + o, v * H, wide, R, 0, 0, 7);
      x.fill();
      x.fillStyle = '#ddd';
      x.beginPath();
      x.ellipse(u * W + o, v * H, wide * 0.5, R * 0.5, 0, 0, 7);
      x.fill();
      if (!o) break;
    }
  }
  x.strokeStyle = '#111';
  seams(x);
  leather = new T.CanvasTexture(c);
  leather.anisotropy = 8;
  return leather;
}

// Sweat, as a pair of shader edits for the skin: a wet sheen first, then beads that catch the light.
export const SWEAT = {
  head: 'uniform float uSweat;\n',
  rough: `
float wetN=h21(floor(vMapUv*46.))*.35+.65;float wet=uSweat*(1.-clothK)*(1.-bd);
roughnessFactor=mix(roughnessFactor,.27,wet*wetN*.8);`,
  normal: `
if(uSweat>.3){vec2 bg=vMapUv*vec2(420.);vec2 bi=floor(bg),bf=fract(bg)-.5;float bh=h21(bi+3.);vec2 bo=(vec2(h21(bi+11.),h21(bi+23.))-.5)*.5;
vec2 bd2=bf-bo;float br=.1+.16*bh;float on=step(1.-.42*(uSweat-.3),fract(bh*7.3))*smoothstep(br,br*.4,length(bd2))*smoothstep(3.6,1.4,length(vViewPosition));
normal=normalize(normal+vec3(bd2/br,0.)*on*.55);roughnessFactor=mix(roughnessFactor,.08,on);}`,
};

// ---- finer meshes ---------------------------------------------------------------------
// One round of subdivision: every triangle becomes four, and the new points are pushed out to
// the curve their neighbors' normals describe, so edges and folds stop looking faceted.
export function subdivide(g) {
  const I = g.index.array,
    A = g.attributes,
    P = A.position.array,
    N = A.normal.array,
    n = P.length / 3,
    mid = new Map(),
    pairs = [],
    out = [];
  const half = (a, b) => {
    const k = a < b ? a * n + b : b * n + a;
    let m = mid.get(k);
    if (m == null) {
      mid.set(k, (m = n + pairs.length));
      pairs.push([a, b]);
    }
    return m;
  };
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t], I[t + 1], I[t + 2]],
      ab = half(a, b),
      bc = half(b, c),
      ca = half(c, a);
    out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  const G = new T.BufferGeometry(),
    total = n + pairs.length;
  for (const k in A) {
    if (k === 'skinIndex' || k === 'skinWeight') continue;
    const s = A[k].itemSize,
      from = A[k].array,
      to = new from.constructor(total * s),
      whole = !(from instanceof Float32Array);
    to.set(from);
    pairs.forEach(([a, b], i) => {
      for (let c = 0; c < s; c++) {
        const v = (from[a * s + c] + from[b * s + c]) / 2;
        to[(n + i) * s + c] = whole ? Math.round(v) : v;
      }
    });
    G.setAttribute(k, new T.BufferAttribute(to, s, A[k].normalized));
  }
  const Q = G.attributes.position.array,
    M = G.attributes.normal.array;
  pairs.forEach(([a, b], i) => {
    const o = (n + i) * 3,
      e = [0, 1, 2].map(c => P[b * 3 + c] - P[a * 3 + c]),
      // How far the straight edge falls below the curve at its middle.
      da = e[0] * N[a * 3] + e[1] * N[a * 3 + 1] + e[2] * N[a * 3 + 2],
      db = e[0] * N[b * 3] + e[1] * N[b * 3 + 1] + e[2] * N[b * 3 + 2];
    let l = 0;
    for (let c = 0; c < 3; c++) {
      Q[o + c] += (N[b * 3 + c] * db - N[a * 3 + c] * da) / 8;
      l += M[o + c] ** 2;
    }
    l = Math.sqrt(l) || 1;
    for (let c = 0; c < 3; c++) M[o + c] /= l;
  });
  const si = A.skinIndex.array,
    sw = A.skinWeight.array,
    SI = new si.constructor(total * 4),
    SW = new sw.constructor(total * 4);
  SI.set(si);
  SW.set(sw);
  pairs.forEach(([a, b], i) => {
    const w = {};
    for (const v of [a, b]) for (let j = 0; j < 4; j++) if (sw[v * 4 + j]) w[si[v * 4 + j]] = (w[si[v * 4 + j]] || 0) + sw[v * 4 + j];
    const L = Object.entries(w)
        .sort((x, y) => y[1] - x[1])
        .slice(0, 4),
      sum = L.reduce((s, x) => s + x[1], 0) || 1;
    let left = 255;
    for (let j = L.length - 1; j >= 0; j--) {
      const v = j ? Math.round((L[j][1] / sum) * 255) : left;
      SI[(n + i) * 4 + j] = +L[j][0];
      SW[(n + i) * 4 + j] = v;
      left -= v;
    }
  });
  G.setAttribute('skinIndex', new T.BufferAttribute(SI, 4));
  G.setAttribute('skinWeight', new T.BufferAttribute(SW, 4, true));
  G.setIndex(new T.BufferAttribute(total > 65535 ? new Uint32Array(out) : new Uint16Array(out), 1));
  return G;
}
