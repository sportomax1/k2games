// Shared world context: the active scene root, animation hooks, colliders, seeded randomness and particles.
import * as T from '../vendor/three-r170.module.min.js';

export { T };
export const PI = Math.PI;
export const clamp = T.MathUtils.clamp;
export const mix = T.MathUtils.lerp;
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export const world = {
  root: null,
  animated: [], // (time, dt) => void, cleared with each environment
  obstacles: [], // axis-aligned colliders {x, z, w, d}
  subjects: [], // photographable things {id, name, pos()}
  night: 0, // 0 in daylight, 1 in full darkness
};

let seed = 42;
export const reseed = (n = 42) => (seed = n);
export const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;

// ---- Particles: one pooled point cloud for spray, splashes, embers and smoke ----
const MAX = 520;
const pos = new Float32Array(MAX * 3),
  col = new Float32Array(MAX * 4),
  size = new Float32Array(MAX),
  life = new Float32Array(MAX),
  span = new Float32Array(MAX),
  base = new Float32Array(MAX),
  grav = new Float32Array(MAX),
  vel = new Float32Array(MAX * 3);
let cursor = 0;
const geo = new T.BufferGeometry();
geo.setAttribute('position', new T.BufferAttribute(pos, 3));
geo.setAttribute('tint', new T.BufferAttribute(col, 4));
geo.setAttribute('size', new T.BufferAttribute(size, 1));
const particleU = { scale: { value: 500 } };
export const particles = new T.Points(
  geo,
  new T.ShaderMaterial({
    uniforms: particleU,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec4 tint; attribute float size; uniform float scale; varying vec4 c;
      void main(){ c = tint; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p;
      gl_PointSize = min(90., size * scale / max(.1, -p.z)); }`,
    fragmentShader: `varying vec4 c; void main(){ float d = length(gl_PointCoord - .5) * 2.;
      float a = c.a * smoothstep(1., .15, d); if (a < .01) discard; gl_FragColor = vec4(c.rgb, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  }),
);
particles.frustumCulled = false;
export const setParticleScale = (px) => (particleU.scale.value = px);

const tmpColor = new T.Color();
export function emit(p, v, { life: l = 1, size: s = 0.2, color = 0xffffff, alpha = 0.8, gravity = 0 } = {}) {
  const i = cursor;
  cursor = (cursor + 1) % MAX;
  pos.set([p.x, p.y, p.z], i * 3);
  vel.set([v.x, v.y, v.z], i * 3);
  tmpColor.set(color);
  col.set([tmpColor.r, tmpColor.g, tmpColor.b, alpha], i * 4);
  life[i] = span[i] = l;
  size[i] = s;
  base[i] = alpha;
  grav[i] = gravity;
}
export function splash(x, z, power = 1, y = 0.1) {
  const n = Math.round(14 + power * 26);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * PI * 2,
      r = (0.5 + Math.random()) * power;
    emit(
      V(x + Math.cos(a) * 0.2, y, z + Math.sin(a) * 0.2),
      V(Math.cos(a) * r, (1.5 + Math.random() * 3) * Math.sqrt(power), Math.sin(a) * r),
      {
        life: 0.7 + Math.random() * 0.6,
        size: 0.1 + Math.random() * 0.16 * Math.sqrt(power),
        color: 0xdff3f2,
        gravity: 7,
      },
    );
  }
}
export function updateParticles(dt) {
  for (let i = 0; i < MAX; i++) {
    if (life[i] <= 0) continue;
    life[i] -= dt;
    vel[i * 3 + 1] -= grav[i] * dt;
    for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt;
    col[i * 4 + 3] = life[i] > 0 ? base[i] * Math.min(1, (life[i] / span[i]) * 1.6) : 0;
  }
  for (const k of ['position', 'tint', 'size']) geo.attributes[k].needsUpdate = true;
}
export function clearParticles() {
  life.fill(0);
  col.fill(0);
}
