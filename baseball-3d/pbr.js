// Physically based surface sets, generated once: tangent normal (rg), height (b) and roughness (a) in one tiling texture.
import * as T from 'three';
import { rng } from './teams.js';
const S = 256, sets = {}, mod = (a, n) => ((a % n) + n) % n, sm = t => t * t * (3 - 2 * t);
function lattice(seed) { const r = rng(seed), G = Float32Array.from({ length: 4096 }, r); return (x, y, f) => { x = x / S * f; y = y / S * f; const i = Math.floor(x), j = Math.floor(y), u = sm(x - i), v = sm(y - j), g = (a, b) => G[(mod(a, f) * 71 + mod(b, f) * 113 + f * 17) & 4095]; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; }; }
function cells(seed, n) { const r = rng(seed), P = Array.from({ length: n * n }, () => [r(), r(), r()]); return (x, y) => { x = x / S * n; y = y / S * n; const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0; for (let k = -1; k < 2; k++) for (let l = -1; l < 2; l++) { const c = P[mod(j + l, n) * n + mod(i + k, n)], d = Math.hypot(i + k + c[0] - x, j + l + c[1] - y); if (d < a) { b = a; a = d; id = c[2]; } else if (d < b) b = d; } return [a, b, id]; }; }
const MAKE = {
  grass: () => { const n = lattice(3), H = new Float32Array(S * S), r = rng(9); for (let k = 0; k < 5200; k++) { let x = r() * S, y = r() * S; const a = r() * 6.28, h = 0.35 + r() * 0.65, l = 7 + r() * 9; for (let t = 0; t < l; t++) { const i = mod(Math.round(y), S) * S + mod(Math.round(x), S), v = h * (0.35 + 0.65 * t / l); if (v > H[i]) H[i] = v; x += Math.cos(a + t * 0.04); y += Math.sin(a + t * 0.04); } } return [(x, y) => H[y * S + x] * 0.85 + n(x, y, 8) * 0.15, h => 0.92 - h * 0.34, 2.2]; },
  dirt: () => { const n = lattice(5), c = cells(6, 26), d = cells(8, 60); return [(x, y) => { const p = c(x, y), q = d(x, y); return n(x, y, 6) * 0.3 + n(x, y, 32) * 0.22 + (p[2] > 0.62 ? Math.max(0, 0.5 - p[0]) * 0.9 : 0) + Math.max(0, 0.5 - q[0]) * 0.4; }, h => 0.98 - h * 0.12, 2.6]; },
  leather: () => { const c = cells(12, 34), n = lattice(13); return [(x, y) => { const p = c(x, y); return Math.min(1, (p[1] - p[0]) * 2.2) * 0.75 + n(x, y, 10) * 0.25; }, h => 0.68 - h * 0.26, 1.5]; },
  wood: () => { const n = lattice(21); return [(x, y) => { const w = n(x, y, 4) * 26; return 0.5 + 0.32 * Math.sin((x + w) * Math.PI * 2 * 14 / S * 2) * 0.6 + n(x * 6, y * 0.4, 48) * 0.35; }, h => 0.42 - h * 0.14, 0.7]; },
  concrete: () => { const n = lattice(31), c = cells(33, 40); return [(x, y) => { const p = c(x, y); return n(x, y, 5) * 0.4 + n(x, y, 24) * 0.25 + n(x, y, 90) * 0.2 - (p[2] > 0.86 && p[0] < 0.26 ? 0.5 : 0) + 0.2; }, h => 0.93 - h * 0.15, 1.4]; },
  brick: () => { const n = lattice(41); return [(x, y) => { const j = Math.floor(y / 16), u = mod(x + (j % 2) * 16, 32), v = y % 16, e = Math.min(u, 32 - u, v, 16 - v); return sm(Math.min(1, e / 2.4)) * 0.75 + n(x, y, 60) * 0.25; }, h => 0.98 - h * 0.18, 2.4]; },
  pad: () => { const n = lattice(51); return [(x, y) => { const u = x % 128, e = Math.min(u, 128 - u); return sm(Math.min(1, e / 16)) * 0.9 + n(x, y, 100) * 0.05; }, h => 0.62 - h * 0.16, 2.2]; },
  steel: () => { const n = lattice(61); return [(x, y) => 0.5 + n(x * 0.3, y, 80) * 0.25 + n(x, y, 7) * 0.2, h => 0.52 - h * 0.18, 0.5]; },
};
export function surface(k) {
  if (sets[k]) return sets[k]; const [f, ro, amp] = MAKE[k](), H = new Float32Array(S * S), D = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) H[y * S + x] = f(x, y);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, h = H[i], dx = (H[y * S + (x + 1) % S] - H[y * S + (x + S - 1) % S]) * amp, dy = (H[((y + 1) % S) * S + x] - H[((y + S - 1) % S) * S + x]) * amp, l = Math.hypot(dx, dy, 1); D.set([128 - dx / l * 127, 128 - dy / l * 127, Math.max(0, Math.min(255, h * 255)), Math.max(0, Math.min(255, ro(h) * 255))], i * 4); }
  const t = new T.DataTexture(D, S, S, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; t.shared = true; return (sets[k] = t);
}
// A material whose surface detail is laid on in world space, so any swept or kit-built shape gets it without UVs.
export function wmat(kind, scale, o = {}) {
  const { tint = 0.35, bump = 1, ...rest } = o, m = new T.MeshStandardMaterial({ roughness: 1, ...rest }), R = rest.roughness ?? 1;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uP: { value: surface(kind) }, uPS: { value: new T.Vector4(scale, tint, bump, R) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP,vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nmat4 wm=modelMatrix;\n#ifdef USE_INSTANCING\nwm=modelMatrix*instanceMatrix;\n#endif\nvWP=(wm*vec4(position,1.)).xyz;vWN=mat3(wm)*normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP,vWN;uniform sampler2D uP;uniform vec4 uPS;vec4 pS;vec3 pT,pB;
      void pbrS(){vec3 n=normalize(vWN),a=abs(n);vec2 u;if(a.y>.7){u=vWP.xz;pT=vec3(1.,0.,0.);pB=vec3(0.,0.,1.);}else{vec3 t=normalize(vec3(-n.z,0.,n.x));u=vec2(dot(vWP,t),vWP.y);pT=t;pB=vec3(0.,1.,0.);}pS=texture2D(uP,u*uPS.x);}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\npbrS();diffuseColor.rgb*=1.-uPS.y+uPS.y*2.*pS.b;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(pS.a*uPS.w,.05,1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec2 pn=(pS.rg*2.-1.)*uPS.z*(1.-smoothstep(35.,110.,length(vViewPosition)));normal=normalize(normal+(viewMatrix*vec4(pT*pn.x+pB*pn.y,0.)).xyz);');
  };
  m.customProgramCacheKey = () => 'wmat'; return m;
}
// The same sets on a mesh's own UVs, for hand-held gear.
export function umat(kind, rep, o = {}) {
  const { bump = 1, tint = 0.3, ...rest } = o, C = rest.clearcoat ? T.MeshPhysicalMaterial : T.MeshStandardMaterial, m = new C(rest), R = rest.roughness ?? 1; m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { uP: { value: surface(kind) }, uPS: { value: new T.Vector4(rep[0], rep[1], bump, R) }, uPT: { value: tint } });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uP;uniform vec4 uPS;uniform float uPT;vec4 pS;').replace('#include <map_fragment>', '#include <map_fragment>\npS=texture2D(uP,vUv*uPS.xy);diffuseColor.rgb*=1.-uPT+uPT*2.*pS.b;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(pS.a*uPS.w*1.5,.05,1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 dp1=dFdx(vViewPosition),dp2=dFdy(vViewPosition);vec2 du1=dFdx(vUv),du2=dFdy(vUv);vec3 q1=cross(dp2,normal),q2=cross(normal,dp1);vec3 tT=q1*du1.x+q2*du2.x,tB=q1*du1.y+q2*du2.y;float iv=inversesqrt(max(max(dot(tT,tT),dot(tB,tB)),1e-12));vec2 pn=(pS.rg*2.-1.)*uPS.z;normal=normalize(normal-(tT*pn.x+tB*pn.y)*iv);`); };
  m.customProgramCacheKey = () => 'umat' + kind; return m;
}
