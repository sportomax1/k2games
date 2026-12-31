// Around the rink: modular building pieces, skies, light beams, snowfall and the captured lighting.
import * as THREE from 'three';
import { RINK } from './sim.js';
const { hx, hz, corner } = RINK, V3 = THREE.Vector3, std = (o) => new THREE.MeshStandardMaterial(o);
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
export const VENUES = {
  arena: { name: 'Arena' },
  day: { name: 'Outdoor, snow', sky: 'overcast', gain: 1.15, env: .72, sun: '#e9f1fb', sunI: 1.5, dir: [10, 26, 6], hemi: .75, fog: '#aebbc8', near: 60, far: 210, snow: .8, beam: 0, lamp: .5, exp: .8 },
  sunset: { name: 'Outdoor, sunset', sky: 'sunset', gain: 1.1, env: .8, sun: '#ffb067', sunI: 3.1, dir: [20, 13, -14], hemi: .75, fog: '#7c6a78', near: 70, far: 230, snow: 0, beam: .35, lamp: 3, exp: .86 },
  night: { name: 'Outdoor, snowy night', sky: 'night', gain: .42, env: .75, sun: '#eef4ff', sunI: 2, dir: [7, 24, 9], hemi: .42, fog: '#0b1424', near: 55, far: 190, snow: 1, beam: 1, lamp: 5, exp: .92 },
};

/** A set of reusable parts. Each part is a list of [shape, size, position, material]; put() stamps copies, build() merges them per material. */
class Kit {
  constructor() { this.parts = {}; this.at = []; }
  part(name, list) { this.parts[name] = list.map(([g, m, x = 0, y = 0, z = 0, ry = 0]) => { const q = (Array.isArray(g) ? new THREE.BoxGeometry(...g) : g).clone(); if (ry) q.rotateY(ry); q.translate(x, y, z); return [q, m]; }); return this; }
  put(name, x, y, z, ry = 0, s = 1) { this.at.push([name, new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), ry), new V3(s, s, s))]); return this; }
  build(group, mats) {
    const by = {}; for (const [n, m] of this.at) for (const [g, k] of this.parts[n]) (by[k] ||= []).push([g, m]); const out = {}, a = new V3(), nm = new THREE.Matrix3();
    for (const [k, list] of Object.entries(by)) {
      const P = [], N = [], U = [], I = []; for (const [g, m] of list) { const b = P.length / 3, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; nm.getNormalMatrix(m); for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i).applyMatrix4(m); P.push(a.x, a.y, a.z); a.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(a.x, a.y, a.z); U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); } if (g.index) for (const i of g.index.array) I.push(b + i); else for (let i = 0; i < p.count; i++) I.push(b + i); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); const o = out[k] = new THREE.Mesh(g, mats[k]); if (mats[k].transparent) o.renderOrder = 4; group.add(o);
    } return out;
  }
}
/** Points along a rounded rectangle `off` metres outside the boards, `gap` apart, facing the ice. */
function ring(off, gap) {
  const r = corner + off, cx = hx - corner, cz = hz - corner, L = [], sides = [[1, 0, cz * 2, r + cx, -cz, 0, 1], [0, 1, cx * 2, cx, r + cz, -1, 0], [-1, 0, cz * 2, -r - cx, cz, 0, -1], [0, -1, cx * 2, -cx, -r - cz, 1, 0]], C = [[cx, cz, 0], [-cx, cz, 1], [-cx, -cz, 2], [cx, -cz, 3]];
  sides.forEach(([nx, nz, len, x, z, dx, dz], i) => { const n = Math.max(1, Math.round(len / gap)); for (let k = 0; k < n; k++) { const t = (k + .5) / n * len; L.push([x + dx * t, z + dz * t, Math.atan2(-nx, -nz), i]); } const [ox, oz, q] = C[i], m = Math.max(1, Math.round(r * Math.PI / 2 / gap)); for (let k = 0; k < m; k++) { const a = (q + (k + .5) / m) * Math.PI / 2; L.push([ox + Math.cos(a) * r, oz + Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a)), 4 + i]); } }); return L;
}

export class Venue {
  /** Where the stairs run up the lower bowl: [x, z, angle]. */
  static aisles() { return ring(2.55, 7.5).filter(([x, z]) => !(Math.abs(z) < 3 || Math.abs(x) < 1)); }
  constructor(renderer, scene, q, arena) {
    this.r = renderer; this.scene = scene; this.q = q; this.a = arena; this.g = new THREE.Group(); scene.add(this.g); this.time = arena.time; this.kit(); this.beams(); this.sky(); this.snowfall(); this.key = '';
  }

  kit() {
    const K = new Kit(), cyl = (r, h, n = 14) => new THREE.CylinderGeometry(r, r, h, n), M = this.mats = {
      steel: std({ color: '#39424f', roughness: .42, metalness: .75 }), dark: std({ color: '#10141b', roughness: .7 }), wall: std({ color: '#262e3a', roughness: .85 }), rail: std({ color: '#aeb8c2', roughness: .25, metalness: .9 }), trim: std({ color: '#ffffff', roughness: .4 }),
      glass: new THREE.MeshStandardMaterial({ color: '#cfe6f2', transparent: true, opacity: .13, roughness: .04, metalness: .2, depthWrite: false, side: THREE.DoubleSide }), step: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(.8) }), white: std({ color: '#e8edf1', roughness: .45 }), exit: new THREE.MeshBasicMaterial({ color: new THREE.Color('#29ff7a').multiplyScalar(.9) }), tv: new THREE.MeshBasicMaterial({ color: new THREE.Color('#7fc4ff').multiplyScalar(1.1) }),
      suite: new THREE.MeshBasicMaterial({ map: cv(1024, 256, (x, w, h) => { // lit rooms with people at the rail
        for (let i = 0; i < 4; i++) { const X = i * 256, g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#fff0cf'); g.addColorStop(.22, ['#c99a62', '#a98560', '#b98d5a', '#8f7c6c'][i]); g.addColorStop(1, '#2a1f18'); x.fillStyle = g; x.fillRect(X, 0, 256, h); x.fillStyle = '#fff8e6'; for (let k = 0; k < 4; k++) x.fillRect(X + 24 + k * 58, 14, 34, 6); x.fillStyle = '#16202c'; x.fillRect(X + 90, 60, 76, 44); x.fillStyle = ['#3f8fd0', '#48a868', '#c8503f', '#d8b23c'][i]; x.fillRect(X + 94, 64, 68, 36); for (let k = 0; k < 7; k++) { const a = X + 18 + k * 34 + Math.sin(k * 7 + i) * 9, b = 128 + Math.sin(k * 5 + i * 3) * 14; x.fillStyle = ['#1d2a3b', '#5b2430', '#d9d9d4', '#27445e', '#3b3b40', '#77603a', '#14161a'][(k * 3 + i) % 7]; x.beginPath(); x.ellipse(a, b + 62, 17, 42, 0, 0, 7); x.fill(); x.fillStyle = ['#e2ac86', '#8a5a3a', '#f0c4a4', '#543222'][(k + i) % 4]; x.beginPath(); x.arc(a, b + 10, 10, 0, 7); x.fill(); x.fillStyle = '#241810'; x.beginPath(); x.arc(a, b + 6, 10, 3.2, 6.2); x.fill(); } x.fillStyle = '#0b0e13'; x.fillRect(X, 0, 9, h); x.fillRect(X, h - 24, 256, 24); }
      }), color: '#b9a48c' }) };
    const win = (i) => { const g = new THREE.PlaneGeometry(3.7, 1.75), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setX(k, (u.getX(k) + i) / 4); return g; };
    for (let i = 0; i < 4; i++) K.part('suite' + i, [[win(i), 'suite', 0, .98, -.55], [[.16, 2.1, 1.2], 'dark', -1.92, 1.05, -.4], [[4, .16, 1.3], 'dark', 0, 2.06, -.35], [[4, .5, .1], 'trim', 0, .2, .22], [[4, .05, .07], 'rail', 0, .52, .22], [[1.6, .05, .4], 'wall', 0, .5, -.2]]);
    K.part('press', [[[4, .14, 1.5], 'steel', 0, 0, 0], [[4, .8, .1], 'dark', 0, .45, .7], [[3.8, .06, .55], 'wall', 0, .82, .42], [[.7, .42, .04], 'tv', -1.1, 1.1, .3], [[.7, .42, .04], 'tv', .2, 1.1, .3], [[.7, .42, .04], 'tv', 1.3, 1.1, .3], [[.38, .7, .3], 'dark', -.5, 1.15, -.2], [[.38, .7, .3], 'dark', .8, 1.15, -.2], [new THREE.SphereGeometry(.13, 10, 8), 'wall', -.5, 1.65, -.2], [new THREE.SphereGeometry(.13, 10, 8), 'wall', .8, 1.65, -.2], [[4, .12, 1.7], 'steel', 0, 2.4, 0], [cyl(.05, 2.4), 'steel', -1.95, 1.2, .7]]);
    K.part('rail', [[[1.86, .045, .045], 'rail', 0, .92, 0], [cyl(.022, .92, 8), 'rail', -.9, .46, 0], [cyl(.022, .92, 8), 'rail', .9, .46, 0], [[1.8, .8, .015], 'glass', 0, .46, 0]]);
    K.part('stair', [[[1, .47, .93], 'wall', 0, .23, 0], [[.96, .02, .05], 'step', 0, .475, .44]]); K.part('hand', [[[.04, .04, 1.03], 'rail', 0, 1.0, 0], [cyl(.02, 1, 8), 'rail', 0, .5, 0]]);
    K.part('portal', [[[3.1, 2.5, .2], 'wall', 0, 1.25, -.14], [[2.2, 2.1, .1], 'dark', 0, 1.05, 0], [[2.5, .12, .5], 'trim', 0, 2.2, .1], [[.6, .2, .05], 'exit', 0, 2.42, .1]]);
    K.part('array', [...Array.from({ length: 7 }, (_, i) => [[1.05, .3, .62], 'dark', 0, -i * .33, i * i * .014]), [cyl(.03, 1.6, 6), 'steel', 0, .9, 0], [[.95, .02, .03], 'rail', 0, .17, .32]]);
    K.part('truss', [...[[-.35, 0], [.35, 0], [0, .6]].map(([a, b]) => [cyl(.05, 3, 8).rotateX(Math.PI / 2), 'steel', a, b, 0]), ...[-1, 0, 1].flatMap((i) => [[cyl(.025, .72, 6).rotateZ(Math.PI / 2), 'steel', 0, 0, i], [cyl(.022, .72, 6).rotateZ(.53), 'steel', -.17, .3, i], [cyl(.022, .72, 6).rotateZ(-.53), 'steel', .17, .3, i]])]);
    K.part('camera', [[[1.7, .12, 1.5], 'steel', 0, 0, 0], [cyl(.03, 1.25, 8), 'dark', 0, .65, .2], [[.26, .3, .62], 'dark', 0, 1.36, .3], [cyl(.11, .34, 14).rotateX(Math.PI / 2), 'dark', 0, 1.36, .75], [[.42, .75, .28], 'dark', .02, 1.0, -.32], [new THREE.SphereGeometry(.13, 12, 10), 'wall', 0, 1.55, -.3], [[1.7, .05, .05], 'rail', 0, .9, .75], [cyl(.05, 3, 8), 'steel', -.8, -1.5, 0], [cyl(.05, 3, 8), 'steel', .8, -1.5, 0]]);
    K.part('box', [[[.08, 1.1, 2.1], 'white', 0, .55, 0], [[.04, 1.5, 2.1], 'glass', 0, 1.8, 0], [[.1, .07, 2.1], 'trim', 0, 1.1, 0]]); K.part('desk', [[[2.4, .8, .5], 'dark', 0, .6, 0], [[2.4, .06, .6], 'white', 0, 1.02, 0], [[.5, .32, .03], 'tv', -.7, 1.24, 0], [[.5, .32, .03], 'tv', .5, 1.24, 0], [[.42, .72, .28], 'dark', -.6, 1.05, -.55], [[.42, .72, .28], 'dark', .6, 1.05, -.55], [new THREE.SphereGeometry(.13, 12, 10), 'wall', -.6, 1.55, -.55], [new THREE.SphereGeometry(.13, 12, 10), 'wall', .6, 1.55, -.55]]);
    K.part('tower', [...[[-.9, -.9], [.9, -.9], [-.9, .9], [.9, .9]].map(([a, b]) => [cyl(.11, 27, 8), 'steel', a, 13.5, b]), ...Array.from({ length: 9 }, (_, i) => [[2, .08, 2], 'steel', 0, 1.5 + i * 3, 0]), [[7.4, 4.2, .4], 'dark', 0, 29, .1]]);
    ring(16.75, 4.05).forEach(([x, z, r], i) => { if (Math.abs(z) > 48 && Math.abs(x) < 4) return; K.put('suite' + (i * 7 + 3 * (i % 3)) % 4, x, 8.05, z, r); });
    ring(27.6, 4).forEach(([x, z, r, s]) => { if (s === 0) K.put('press', x, 18.7, z, r); }); ring(17.5, 1.86).forEach(([x, z, r]) => K.put('rail', x, 11.2, z, r)); ring(29.1, 13).forEach(([x, z, r]) => K.put('portal', x, 18.6, z, r));
    Venue.aisles().forEach(([x, z, r]) => { const s = Math.sin(r), c = Math.cos(r); for (let i = 0; i < 15; i++) { const o = i * .92 + .46; K.put('stair', x - s * o, .9 + i * .46, z - c * o, r); } });
    for (const s of [-1, 1]) for (const z of [-4.35, -1.55, 1.55, 4.35]) if (s > 0) K.put('box', s * (hx + 1.22), 0, z, Math.PI / 2); K.put('desk', hx + .95, 0, 0, -Math.PI / 2); for (const [x, z, r] of [[-hx - 9.4, 13, Math.PI / 2], [-hx - 9.4, -13, Math.PI / 2], [hx + 9.4, 0, -Math.PI / 2], [0, hz + 8, Math.PI]]) K.put('camera', x, 5.2, z, r);
    this.built = K.build(this.g, M);
    const T = new Kit(); T.parts = K.parts; T.at = []; for (const x of [-9, 9]) for (let i = -10; i <= 10; i++) T.put('truss', x, 24.6, i * 3); for (let i = -4; i <= 4; i++) for (const z of [-13, 13]) T.put('truss', i * 3, 25.4, z, Math.PI / 2); for (const [x, z] of [[-5.6, 5], [5.6, 5], [-5.6, -5], [5.6, -5]]) T.put('array', x, 20.6, z, Math.atan2(x, z)); this.in = new THREE.Group(); this.g.add(this.in); T.build(this.in, M);
    const O = new Kit(); O.parts = K.parts; const TW = this.towers = [[-44, -40], [44, -40], [-44, 40], [44, 40]]; for (const [x, z] of TW) O.put('tower', x, 0, z, Math.atan2(-x, -z)); this.out = new THREE.Group(); this.out.visible = false; this.g.add(this.out); O.build(this.out, M);
    const lamp = this.floodM = new THREE.MeshBasicMaterial({ color: '#ffffff' }), lg = new THREE.InstancedMesh(new THREE.CircleGeometry(.44, 18), lamp, 4 * 28), o = new THREE.Object3D(); let n = 0; for (const [x, z] of TW) { const r = Math.atan2(-x, -z), s = Math.sin(r), c = Math.cos(r); for (let i = 0; i < 28; i++) { const a = (i % 7 - 3) * 1.02, b = 27.5 + Math.floor(i / 7) * 1.0; o.position.set(x + c * a + s * .36, b, z - s * a + c * .36); o.rotation.set(0, r, 0); o.updateMatrix(); lg.setMatrixAt(n++, o.matrix); } } this.out.add(lg);
    const pole = new THREE.Mesh(new THREE.BoxGeometry(.6, 15, .6), M.steel); for (const s of [-2.4, 2.4]) { const p = pole.clone(); p.position.set(s, 7.5, -44); this.out.add(p); }
  }
  trim(home) { this.mats.trim.color.set(home.c1); }

  /** Light you can see: shafts under the roof lamps, sweeping show beams, and floodlight cones outdoors. */
  beams() {
    const fs = `uniform float uT,uK; uniform vec3 uC; varying vec2 vU; varying vec3 vW,vN; varying vec4 vI; float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);} float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
      void main(){vec3 v=normalize(cameraPosition-vW);float e=abs(dot(normalize(vN),v)),l=vU.y;float a=pow(e,1.7)*pow(l,1.35)*smoothstep(1.,.93,l+.03)*smoothstep(.0,.22,1.-abs(1.-2.*l)+l);a*=.62+.5*n(vW*.42+vec3(uT*.16,-uT*.07,uT*.1));a*=smoothstep(1.5,7.,distance(cameraPosition,vW));gl_FragColor=vec4(uC*vI.rgb*a*uK*vI.a,1.);}`;
    const vs = 'attribute vec4 iC; varying vec2 vU; varying vec3 vW,vN; varying vec4 vI; void main(){vU=uv;vI=iC;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(modelMatrix)*mat3(instanceMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}';
    const mk = (n, r0, r1, L) => { const g = new THREE.CylinderGeometry(r0, r1, L, 28, 1, true).translate(0, -L / 2, 0); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(1), 4)); const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { uT: this.time, uK: { value: 0 }, uC: { value: new THREE.Color('#dfeaff') } }, vertexShader: vs, fragmentShader: fs }), n); m.frustumCulled = false; m.renderOrder = 7; this.g.add(m); return m; };
    const o = new THREE.Object3D(); this.roof = mk(12, 1, 3.4, 21); let n = 0; for (const x of [-9, 0, 9]) for (const i of [-3, -1.5, 1.5, 3]) { o.position.set(x, 23.4, i * 8.4); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1.4); o.updateMatrix(); this.roof.setMatrixAt(n++, o.matrix); } o.scale.setScalar(1);
    this.movers = mk(10, .16, 1.5, 30); this.flood = mk(4, 2.4, 9, 62); const aim = this.aim = new THREE.Object3D(); this.towers.forEach(([x, z], i) => { this.point(this.flood, i, x, 29, z, x * -.05, 0, z * .1); });
    this.on = this.q.bloom; this.onRoof = this.q.shadow > 1024; // overdraw: phones keep only the moving beams, the lightest setting none
  }
  point(m, i, x, y, z, tx, ty, tz) { const a = this.aim, d = this.d3 ||= new V3(); a.position.set(x, y, z); d.set(tx - x, ty - y, tz - z).normalize(); a.quaternion.setFromUnitVectors(this.dn ||= new V3(0, -1, 0), d); a.updateMatrix(); m.setMatrixAt(i, a.matrix); m.instanceMatrix.needsUpdate = true; }

  sky() {
    this.skyU = { t: { value: null }, k: { value: 1 }, f: { value: new THREE.Color() } }; const m = this.dome = new THREE.Mesh(new THREE.SphereGeometry(200, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU, vertexShader: 'varying vec3 d; void main(){d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww;}',
      fragmentShader: 'uniform sampler2D t; uniform float k; uniform vec3 f; varying vec3 d; void main(){vec3 v=normalize(d);vec2 u=vec2(atan(v.z,v.x)/6.28318+.5,asin(clamp(v.y,-1.,1.))/3.14159+.5);vec3 c=pow(texture2D(t,u).rgb,vec3(2.2));c=c/max(vec3(.012),1.-c)*k;gl_FragColor=vec4(mix(f,min(c,vec3(30.)),smoothstep(-.02,.09,v.y)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); m.frustumCulled = false; m.renderOrder = -5; m.visible = false; this.scene.add(m); this.tex = {};
  }
  load(n) { return this.tex[n] ||= new Promise((ok) => new THREE.TextureLoader().load(new URL(`./sky/${n}.jpg`, import.meta.url).href, (t) => { t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; ok(t); }, undefined, () => ok(null))); }

  snowfall() {
    const n = this.q.shadow > 1024 ? 5200 : 1800, p = new Float32Array(n * 3).map((_, i) => (Math.random() - (i % 3 === 1 ? 0 : .5)) * (i % 3 === 1 ? 26 : 56)), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.snowU = { uT: this.time, uC: { value: new V3() }, uA: { value: 0 } };
    this.snow = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.snowU, vertexShader: 'uniform float uT; uniform vec3 uC; varying float a; void main(){vec3 q=position; float r=fract(position.x*7.31+position.z*3.17); q.y=mod(q.y-uT*(1.1+r*1.3),26.); q.x+=sin(uT*.9+r*40.)*.6+uT*.7; q.z+=cos(uT*.7+r*60.)*.5; q.xz=mod(q.xz-uC.xz+28.,56.)-28.+uC.xz; vec4 m=viewMatrix*vec4(q,1.); a=smoothstep(.6,2.5,-m.z); gl_PointSize=clamp((40.+r*50.)/-m.z,1.2,9.); gl_Position=projectionMatrix*m;}', fragmentShader: 'uniform float uA; varying float a; void main(){float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.),uA*a*smoothstep(.5,.1,d));}' })); this.snow.frustumCulled = false; this.snow.visible = false; this.snow.renderOrder = 6; this.scene.add(this.snow);
  }

  /** Photograph the building from centre ice in high dynamic range and light everything with it. */
  shoot(hide = []) {
    const a = this.a, S = this.scene, rt = this.cube ||= new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: false }), cam = this.cc ||= new THREE.CubeCamera(.3, 190, rt), v = hide.map((o) => o.visible), old = a.lampM.color.clone(), fl = this.floodM.color.clone(), sh = this.r.shadowMap.needsUpdate, bs = [this.roof, this.movers, this.flood].map((b) => b.visible), jum = a.jumboG.visible;
    hide.forEach((o) => { o.visible = false; }); [this.roof, this.movers, this.flood].forEach((b) => { b.visible = false; }); a.jumboG.visible = this.V.sky ? jum : false; a.lampM.color.set('#f4f9ff').multiplyScalar(30); this.floodM.color.multiplyScalar(4); this.r.shadowMap.needsUpdate = false; cam.position.set(0, 3.2, 0); cam.update(this.r, S);
    const pm = new THREE.PMREMGenerator(this.r), t = pm.fromCubemap(rt.texture); pm.dispose(); this.env?.dispose(); this.env = t; S.environment = t.texture; hide.forEach((o, i) => { o.visible = v[i]; }); [this.roof, this.movers, this.flood].forEach((b, i) => { b.visible = bs[i]; }); a.jumboG.visible = jum; a.lampM.color.copy(old); this.floodM.color.copy(fl); this.r.shadowMap.needsUpdate = sh;
  }
  /** Change ground. Resolves once its sky has loaded and the lighting has been captured. */
  async set(key, home, hide) {
    const L = this.V = VENUES[key] || VENUES.arena, a = this.a, S = this.scene, out = !!L.sky, tok = this.tok = (this.tok || 0) + 1; this.trim(home); const t = out ? await this.load(L.sky) : null; if (this.tok !== tok) return;
    this.key = key; this.dome.visible = out && !!t; if (t) { this.skyU.t.value = t; this.skyU.k.value = L.gain; } S.background.set(out ? L.fog : '#05080e'); this.skyU.f.value.set(L.fog || '#000'); S.fog.color.set(L.fog || '#070c15'); S.fog.near = L.near || 45; S.fog.far = L.far || 120; this.in.visible = !out; this.out.visible = out; for (const o of a.roofParts) o.visible = !out; a.banners.forEach((b) => { b.visible = !out; });
    a.jumboG.position.set(0, out ? 15.5 : 17.2, out ? -44 : 0); this.floodM.color.set('#f4f8ff').multiplyScalar(L.lamp || 0); a.sunDir = L.dir || [7, 24, 9]; a.base = out ? { key: L.sunI, hemi: L.hemi, env: L.env, area: key === 'night' ? 1.4 : 0 } : { key: 1.9, hemi: .42, env: .8, area: 2.4 }; a.key.color.set(L.sun || '#fffaf0'); a.outdoor = out; a.conc.color.set(key === 'day' || key === 'night' ? '#7d8894' : '#1a212c'); a.cold = out ? 1 : .35;
    this.snow.visible = !!L.snow; this.snowU.uA.value = (L.snow || 0) * .85; this.r.toneMappingExposure = L.exp || .92; const m = a.moodV, w = a.moodT; a.moodV = a.moodT = 1; a.lightStep(0); this.shoot(hide || []); a.moodV = m; a.moodT = w;
  }
  update(dt, cam, home) {
    const a = this.a, m = a.moodV, t = this.time.value, out = a.outdoor, show = Math.max(0, 1 - m * 1.25); this.snowU.uC.value.copy(cam.position);
    this.roof.visible = this.onRoof && !out; this.roof.material.uniforms.uK.value = .055 * m; this.flood.visible = this.on && out && this.V.beam > 0; this.flood.material.uniforms.uK.value = .11 * (this.V?.beam || 0);
    const pulse = this.party = Math.max(0, (this.party || 0) - dt * .22), k = Math.max(show, pulse); this.movers.visible = this.on && k > .02 && !(out && this.key !== 'night'); if (!this.movers.visible) return; this.movers.material.uniforms.uK.value = .55 * k; const C = this.movers.geometry.attributes.iC, c1 = this.c1 ||= new THREE.Color(), c2 = this.c2 ||= new THREE.Color(); c1.set(home.c1).lerp(this.wh ||= new THREE.Color('#fff'), .22); c2.set(home.c2).lerp(this.wh, .3);
    for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1, z = (Math.floor(i / 2) - 2) * 9, c = i % 3 ? c1 : c2; this.point(this.movers, i, s * 10, 23.6, z, Math.sin(t * .8 + i * 1.7) * 10, 0, z * .7 + Math.cos(t * .63 + i * 2.3) * 11); C.setXYZW(i, c.r, c.g, c.b, 1); } C.needsUpdate = true;
  }
}
