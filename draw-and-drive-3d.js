// WebGL renderer for Draw & Drive. Simulation lives in draw-and-drive.html; this module
// only draws it. Track space (x, y, height z) maps to Three.js (x, z, y).
import * as T from './vendor/three-r170.module.min.js';
import { skyEnvironment, adaptiveResolution } from './vendor/k2-graphics.js';

const W = 1100, H = 735, TAU = Math.PI * 2, LIFT = .35;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, mod = (x, n) => ((x % n) + n) % n;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const LOOKS = {
  pine: { top: '#2f74b8', horizon: '#cfe0e4', sun: '#fff0cf', dir: [-.55, .62, -.45], fog: '#bfd3d6', grass: ['#56803a', '#7fa04a', '#3f6a31'], rock: '#7d8078', peak: '#eef3f5', tree: 'pine', light: 3.1, cloud: .5 },
  desert: { top: '#2f7fc4', horizon: '#f3d9b4', sun: '#ffe2ae', dir: [.6, .5, -.5], fog: '#ecd0a8', grass: ['#c98f55', '#dcaa6c', '#a96a3c'], rock: '#a8532f', peak: '#c77a4b', tree: 'cactus', light: 3.4, cloud: .2 },
  coast: { top: '#1f7fd0', horizon: '#d8ecee', sun: '#fff6dc', dir: [-.4, .75, .4], fog: '#cfe5ea', grass: ['#74a24a', '#9abb5e', '#558a40'], rock: '#9a917c', peak: '#b9c7a0', tree: 'palm', light: 3.3, cloud: .42 },
  snow: { top: '#4f86b8', horizon: '#e7eef4', sun: '#fff0dd', dir: [.5, .48, .55], fog: '#dbe6ee', grass: ['#e6eef3', '#f6fafc', '#c9d8e2'], rock: '#74828d', peak: '#ffffff', tree: 'snowpine', light: 2.5, cloud: .6 }
};
function random(seed) { let a = seed >>> 0; return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; }; }
function hash(x, y) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
function noise(x, y) { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); }
function fbm(x, y) { return noise(x, y) * .53 + noise(x * 2.03 + 9, y * 2.03) * .27 + noise(x * 4.1, y * 4.1 + 5) * .14 + noise(x * 8.3, y * 8.3) * .06; }

// ---------- painted textures
function paint(w, h, draw, repeat = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; return t; }
function speckle(ctx, w, h, n, tones, size = 2) { const r = random(n + w); for (let i = 0; i < n; i++) { ctx.fillStyle = tones[i % tones.length]; const s = .6 + r() * size; ctx.fillRect(r() * w, r() * h, s, s); } }
const textures = {};
const tex = (name, make) => textures[name] ??= make();
const roadTexture = () => tex('road', () => paint(512, 1024, (c, w, h) => {
  c.fillStyle = '#4a4d51'; c.fillRect(0, 0, w, h); const r = random(7);
  speckle(c, w, h, 42000, ['#ffffff14', '#0000002b', '#8d90941f', '#0000001c'], 2.2);
  for (const x of [.27, .41, .59, .73]) { const g = c.createLinearGradient((x - .06) * w, 0, (x + .06) * w, 0); g.addColorStop(0, '#15171900'); g.addColorStop(.5, '#1517194d'); g.addColorStop(1, '#15171900'); c.fillStyle = g; c.fillRect((x - .06) * w, 0, w * .12, h); }
  for (let i = 0; i < 4; i++) { c.fillStyle = '#2a2c2f38'; c.fillRect(60 + r() * 300, r() * 850, 60 + r() * 70, 50 + r() * 110); }
  c.strokeStyle = '#1b1c1e70'; c.lineWidth = 1.6; for (let i = 0; i < 9; i++) { let x = r() * w, y = 40 + r() * (h - 260); c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (r() - .5) * 30; y += 10 + r() * 16; c.lineTo(x, y); } c.stroke(); }
  c.fillStyle = '#eef0ea'; c.fillRect(13, 0, 12, h); c.fillRect(w - 25, 0, 12, h);
  c.fillStyle = '#e9e6d6d0'; c.fillRect(w / 2 - 5, 0, 10, h * .2); c.fillRect(w / 2 - 5, h * .5, 10, h * .2);
  speckle(c, w, h, 5000, ['#3c3e4130'], 3);
}));
const groundTexture = () => tex('ground', () => paint(512, 512, (c, w, h) => {
  c.fillStyle = '#dedede'; c.fillRect(0, 0, w, h); const r = random(91);
  for (let i = 0; i < 120; i++) { const x = r() * w, y = r() * h, s = 20 + r() * 50, tone = r() > .5 ? '255,255,255' : '90,90,90'; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, s); g.addColorStop(0, `rgba(${tone},.16)`); g.addColorStop(1, `rgba(${tone},0)`); c.fillStyle = g; c.fillRect(x + dx - s, y + dy - s, s * 2, s * 2); } }
  c.lineWidth = 1.3; for (let i = 0; i < 9000; i++) { const x = r() * w, y = r() * h; c.strokeStyle = r() > .5 ? '#ffffff38' : '#3a3a3a33'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - .5) * 5, y - 3 - r() * 7); c.stroke(); }
}));
const wallTexture = () => tex('wall', () => paint(256, 256, (c, w, h) => { c.fillStyle = '#a9a89f'; c.fillRect(0, 0, w, h); speckle(c, w, h, 9000, ['#ffffff20', '#00000018'], 2.5); c.fillStyle = '#5d5c5580'; c.fillRect(0, 0, 3, h); c.fillRect(w / 2, 0, 3, h); c.fillRect(0, h / 2, w, 3); const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2d2c2800'); g.addColorStop(1, '#2d2c2850'); c.fillStyle = g; c.fillRect(0, 0, w, h); }));
const kerbTexture = () => tex('kerb', () => paint(32, 128, (c, w, h) => { c.fillStyle = '#f4f1ea'; c.fillRect(0, 0, w, h); c.fillStyle = '#c8362c'; c.fillRect(0, 0, w, h / 2); speckle(c, w, h, 500, ['#00000018'], 2); }));
const checkTexture = () => tex('check', () => paint(384, 64, (c) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 12; x++) { c.fillStyle = (x + y) % 2 ? '#17191b' : '#f6f4ec'; c.fillRect(x * 32, y * 32, 32, 32); } }));
const bannerTexture = () => tex('banner', () => paint(1024, 160, (c, w, h) => { c.fillStyle = '#16211b'; c.fillRect(0, 0, w, h); for (const y of [0, h - 32]) for (let x = 0; x < 64; x++) for (let k = 0; k < 2; k++) { c.fillStyle = (x + k) % 2 ? '#16181a' : '#f7f4ea'; c.fillRect(x * 16, y + k * 16, 16, 16); } c.font = 'italic 900 74px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#f2c170'; c.fillText('K2  DRAW & DRIVE', w / 2, h / 2 + 3); }, false));
const arrowTexture = () => tex('arrow', () => paint(256, 96, (c, w, h) => { c.fillStyle = '#c8362c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 20; for (let i = 0; i < 3; i++) { const x = 35 + i * 72; c.beginPath(); c.moveTo(x, 12); c.lineTo(x + 38, h / 2); c.lineTo(x, h - 12); c.stroke(); } }, false));
const puffTexture = () => tex('puff', () => paint(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 31); g.addColorStop(0, '#ffffffc0'); g.addColorStop(.5, '#ffffff58'); g.addColorStop(1, '#ffffff00'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }, false));

// ---------- geometry helpers
function mergeGeometries(list) { // flattens to one non-indexed geometry with the attributes all parts share
  const parts = list.map(g => g.index ? g.toNonIndexed() : g), out = new T.BufferGeometry(), total = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  for (const name of Object.keys(parts[0].attributes)) { if (!parts.every(g => g.attributes[name])) continue; const size = parts[0].attributes[name].itemSize, data = new Float32Array(total * size); let at = 0; for (const g of parts) { data.set(g.attributes[name].array, at); at += g.attributes[name].array.length; } out.setAttribute(name, new T.BufferAttribute(data, size)); }
  return out;
}
function tint(geo, color, vary = null) { const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, out = new Float32Array(p.count * 3), c = new T.Color(); g.computeVertexNormals(); for (let i = 0; i < p.count; i++) { c.set(color); vary?.(c, p.getX(i), p.getY(i), p.getZ(i), g.attributes.normal.getY(i)); c.toArray(out, i * 3); } g.setAttribute('color', new T.BufferAttribute(out, 3)); g.deleteAttribute('uv'); return g; }
function box(w, h, d, x, y, z, color) { return tint(new T.BoxGeometry(w, h, d).translate(x, y, z), color); }
function treeModel(kind) { // unit-height-ish models: scaled by decor size
  const parts = [], r = random(kind.length * 77);
  if (kind === 'pine' || kind === 'snowpine') {
    parts.push(tint(new T.CylinderGeometry(.08, .15, .7, 6).translate(0, .3, 0), '#5d4128'));
    for (let i = 0; i < 5; i++) { const rad = .82 - i * .145, g = new T.ConeGeometry(rad, .82, 11, 1, true), p = g.attributes.position; for (let k = 0; k < p.count; k++) if (p.getY(k) < 0) { const f = (k % 2 ? .8 : 1.08) + r() * .08; p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f); p.setY(k, p.getY(k) - (k % 2 ? -.06 : .07)); } g.rotateY(i * .7).translate(0, .78 + i * .43, 0);
      parts.push(tint(g, '#2f5b35', (c, x, y, z) => { const edge = Math.hypot(x, z) / rad; if (kind === 'snowpine') c.lerp(new T.Color('#f4f9fc'), .28 + edge * .6); else c.lerp(new T.Color('#6d9a48'), edge * .5); c.multiplyScalar(.72 + i * .08); })); }
  } else if (kind === 'palm') {
    for (let i = 0; i < 6; i++) parts.push(tint(new T.CylinderGeometry(.075 - i * .005, .09 - i * .005, .46, 7).translate(.02 * i * i, .22 + i * .43, 0), i % 2 ? '#8a6c48' : '#9b7c55'));
    for (let i = 0; i < 9; i++) { const g = new T.PlaneGeometry(1.25, .3, 5, 2), p = g.attributes.position; g.rotateX(-Math.PI / 2).translate(.62, 0, 0); for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k); p.setY(k, .28 * Math.sin(x * 2.1) - x * x * .42 - Math.abs(z) * .5); p.setZ(k, z * (1 - Math.abs(x - .55) * .7)); } g.rotateY(i / 9 * TAU).translate(.5, 2.62, 0); parts.push(tint(g, i % 2 ? '#4f8a3a' : '#6ba347')); }
  } else if (kind === 'cactus') {
    const green = '#5b8048', arm = (x, y, z, h, rad) => { parts.push(tint(new T.CapsuleGeometry(rad, h, 4, 9).translate(x, y, z), green, (c, px, py, pz) => c.multiplyScalar(.82 + .3 * Math.abs(Math.sin(Math.atan2(pz - z, px - x) * 5))))); };
    arm(0, .85, 0, 1.5, .19); arm(.52, 1.18, 0, .55, .12); arm(-.5, .95, 0, .5, .12); parts.push(tint(new T.CapsuleGeometry(.11, .4, 3, 7).rotateZ(Math.PI / 2).translate(.3, .88, 0), green), tint(new T.CapsuleGeometry(.11, .38, 3, 7).rotateZ(Math.PI / 2).translate(-.28, .68, 0), green));
  } else { // broadleaf
    parts.push(tint(new T.CylinderGeometry(.1, .17, 1, 7).translate(0, .45, 0), '#6a4c30'));
    for (const [x, y, z, s] of [[0, 1.5, 0, .68], [.42, 1.2, .12, .46], [-.4, 1.25, .2, .48], [.05, 1.15, -.42, .45], [.1, 1.95, .1, .42]]) { const g = new T.IcosahedronGeometry(s, 1), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const q = .88 + hash(Math.round(p.getX(k) * 50), Math.round(p.getY(k) * 50 + p.getZ(k) * 90)) * .24; p.setXYZ(k, p.getX(k) * q + x, p.getY(k) * q + y, p.getZ(k) * q + z); } parts.push(tint(g, '#4d8038', (c, px, py) => c.lerp(new T.Color('#a5c35c'), clamp((py - .9) / 1.6, 0, .7)))); }
  }
  for (const p of parts) for (const k of Object.keys(p.attributes)) if (!['position', 'normal', 'color'].includes(k)) p.deleteAttribute(k);
  return mergeGeometries(parts);
}
function rockModel() { const g = new T.IcosahedronGeometry(.75, 1), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const q = .75 + hash(Math.round(p.getX(k) * 40), Math.round(p.getZ(k) * 40 + p.getY(k) * 70)) * .5; p.setXYZ(k, p.getX(k) * q, p.getY(k) * q * .72 + .22, p.getZ(k) * q); } return tint(g, '#ffffff'); }

// ---------- cars. Forward is +X; 1 unit = .36 m.
const carParts = {};
function carGeometry() {
  if (carParts.body) return carParts;
  const s = new T.Shape(); // side silhouette with wheel arches cut out
  s.moveTo(-19, 4.2); s.lineTo(-17.4, 3); s.lineTo(-16.4, 3); s.absarc(-11.6, 3.5, 4.9, Math.PI, 0, true); s.lineTo(6.6, 2.6); s.absarc(11.6, 3.5, 4.9, Math.PI, 0, true); s.lineTo(18.6, 2.8);
  s.quadraticCurveTo(20.6, 3.4, 20.2, 5.4); s.quadraticCurveTo(17, 8.3, 8, 9.6); s.lineTo(-8, 10.6); s.quadraticCurveTo(-15, 11.4, -19.2, 10.6); s.quadraticCurveTo(-20.3, 8, -19, 4.2);
  const body = new T.ExtrudeGeometry(s, { depth: 14.6, bevelEnabled: true, bevelThickness: 1.5, bevelSize: .9, bevelSegments: 4, curveSegments: 14 }).translate(0, 0, -7.3);
  const taper = (g, from, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i); p.setZ(i, p.getZ(i) * (1 - Math.max(0, y - from) * k) * (1 - Math.max(0, x - 11) * .016)); } g.computeVertexNormals(); return g; };
  carParts.body = taper(body, 7, .018);
  const c = new T.Shape(); c.moveTo(-14, 9.8); c.quadraticCurveTo(-8, 15.6, -4.5, 16); c.quadraticCurveTo(0, 16.4, 2.4, 15.4); c.lineTo(10.5, 9.2); c.closePath();
  carParts.glass = taper(new T.ExtrudeGeometry(c, { depth: 11.6, bevelEnabled: true, bevelThickness: .9, bevelSize: .5, bevelSegments: 3, curveSegments: 12 }).translate(0, 0, -5.8), 9, .052);
  const roof = new T.Shape(); roof.moveTo(-8.6, 15.1); roof.quadraticCurveTo(-4, 17.2, 2.6, 16.1); roof.lineTo(2.9, 15.5); roof.lineTo(-8.6, 14.2);
  carParts.paint = mergeGeometries([new T.ExtrudeGeometry(roof, { depth: 7.6, bevelEnabled: true, bevelThickness: .5, bevelSize: .3, bevelSegments: 2 }).translate(0, 0, -3.8), new T.BoxGeometry(4.2, .8, 17).translate(-18.2, 15.2, 0), new T.BoxGeometry(5, 3, .7).translate(-18.2, 14.6, 8.6), new T.BoxGeometry(5, 3, .7).translate(-18.2, 14.6, -8.6), new T.BoxGeometry(1.8, 1.5, 2).translate(5.4, 11.8, 8.6), new T.BoxGeometry(1.8, 1.5, 2).translate(5.4, 11.8, -8.6)].map(g => g.index ? g.toNonIndexed() : g));
  carParts.stripe = mergeGeometries([1.9, -1.9].flatMap(z => [new T.BoxGeometry(11.5, .25, 2.2).rotateZ(-.135).translate(13, 9.7, z), new T.BoxGeometry(10.5, .25, 2.2).rotateZ(-.03).translate(-2.8, 17.15, z), new T.BoxGeometry(5, .25, 2.2).translate(-16.4, 12.05, z)]));
  carParts.dark = mergeGeometries([new T.BoxGeometry(33, 1, 13).translate(0, 3, 0), new T.BoxGeometry(2, 1.6, 15).translate(19.4, 3, 0), new T.BoxGeometry(1.2, 2.6, 9).translate(20.5, 5, 0), new T.BoxGeometry(2, 2.2, 13).translate(-19.2, 3.8, 0), new T.BoxGeometry(1, 4.2, .8).translate(-17.6, 13, 5), new T.BoxGeometry(1, 4.2, .8).translate(-17.6, 13, -5), new T.BoxGeometry(18, 1, .9).translate(0, 3, 8.9), new T.BoxGeometry(18, 1, .9).translate(0, 3, -8.9)]);
  carParts.head = mergeGeometries([6.3, -6.3].map(z => new T.BoxGeometry(2.6, 1.1, 3.4).rotateZ(-.35).translate(18.9, 7.1, z)));
  carParts.tail = mergeGeometries([5.8, -5.8].map(z => new T.BoxGeometry(.9, 1.5, 4.8).translate(-20.2, 8.4, z)));
  carParts.pipe = mergeGeometries([2.2, -2.2].map(z => new T.CylinderGeometry(.8, .8, 2, 10).rotateZ(Math.PI / 2).translate(-20.4, 4.2, z)));
  carParts.tyre = new T.CylinderGeometry(4, 4, 3.4, 22).rotateX(Math.PI / 2);
  const spokes = []; for (let i = 0; i < 5; i++) spokes.push(new T.BoxGeometry(.9, 4.9, 3.7).translate(0, 0, 0).rotateZ(i * Math.PI / 5)); spokes.push(new T.CylinderGeometry(.9, .9, 3.9, 10).rotateX(Math.PI / 2));
  carParts.rim = mergeGeometries(spokes.map(g => g.toNonIndexed())); carParts.dish = new T.CylinderGeometry(2.8, 2.8, 3.5, 18).rotateX(Math.PI / 2);
  return carParts;
}
function makeCar(color, ghost, shadows) {
  const g = carGeometry(), car = new T.Group(), shell = new T.Group(), own = [], mat = o => { const m = new T.MeshStandardMaterial(ghost ? { ...o, transparent: true, opacity: .32, depthWrite: false } : o); own.push(m); return m; };
  const paintMat = ghost ? mat({ color, roughness: .3 }) : new T.MeshPhysicalMaterial({ color, roughness: .36, metalness: .35, clearcoat: 1, clearcoatRoughness: .07, envMapIntensity: 1.1 }); if (!ghost) own.push(paintMat);
  const dark = mat({ color: '#15181a', roughness: .6, metalness: .2 }), glass = mat({ color: '#0c1419', roughness: .06, metalness: .85, envMapIntensity: 1.5 }), tail = mat({ color: '#6e0d0a', emissive: '#ff2414', emissiveIntensity: .5 }), head = mat({ color: '#f6f3e6', emissive: '#fff2cf', emissiveIntensity: .9 }), chrome = mat({ color: '#d7dadd', metalness: .95, roughness: .22 }), rubber = mat({ color: '#151617', roughness: .95 }), white = mat({ color: '#f5f2e8', roughness: .4 });
  for (const [k, m] of [['body', paintMat], ['paint', paintMat], ['glass', glass], ['stripe', white], ['dark', dark], ['head', head], ['tail', tail], ['pipe', chrome]]) { const q = new T.Mesh(g[k], m); q.castShadow = shadows && !ghost && ['body', 'glass', 'paint'].includes(k); q.receiveShadow = !ghost && k !== 'glass'; shell.add(q); }
  const wheels = []; for (const x of [-11.6, 11.6]) for (const z of [-7.6, 7.6]) { const hub = new T.Group(), spin = new T.Group(); hub.position.set(x, 4, z); const tyre = new T.Mesh(g.tyre, rubber); tyre.castShadow = shadows && !ghost; spin.add(tyre, new T.Mesh(g.dish, dark), new T.Mesh(g.rim, chrome)); hub.add(spin); car.add(hub); wheels.push({ hub, spin, front: x > 0 }); }
  car.add(shell); car.rotation.order = 'YZX'; return { car, shell, wheels, tail, own, roll: 0, steer: 0, a: null, dispose() { own.forEach(m => m.dispose()); car.removeFromParent(); } };
}

const skyShader = { vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
  fragmentShader: `varying vec3 d;uniform vec3 top,hor,sunC,dir;uniform float cloud,time;
float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float f4(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.07+vec2(3.1,1.7);a*=.5;}return s;}
void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,top,pow(smoothstep(0.,.75,y),.62));float s=max(dot(v,dir),0.);c+=sunC*(pow(s,900.)*5.+pow(s,60.)*.28+pow(s,7.)*.13);
if(v.y>.015){vec2 p=v.xz/(v.y+.16)*1.35+time*.004;float q=f4(p),e=smoothstep(1.-cloud-.14,1.-cloud+.24,q+.08);float lit=clamp(.62+(f4(p+dir.xz*.16)-q)*-2.2,.35,1.);vec3 k=mix(hor*.72,vec3(1.)*1.02+sunC*.08,lit);c=mix(c,k,e*smoothstep(.015,.16,v.y)*.9);}
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` };

export function createRenderer(canvas, { sample, nearest, themes, coarse }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = .92; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const quality = adaptiveResolution(renderer, Math.min(devicePixelRatio || 1, coarse ? 1.6 : 2), .7);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(56, 1, 3, 7000), pmrem = new T.PMREMGenerator(renderer);
  const sun = new T.DirectionalLight('#fff', 3), fill = new T.HemisphereLight('#fff', '#888', 1); sun.castShadow = true; sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = 1.1; scene.add(sun, sun.target, fill);
  const uniforms = { top: { value: new T.Color() }, hor: { value: new T.Color() }, sunC: { value: new T.Color() }, dir: { value: new T.Vector3() }, cloud: { value: .5 }, time: { value: 0 } };
  const sky = new T.Mesh(new T.SphereGeometry(100, 32, 20), new T.ShaderMaterial({ ...skyShader, uniforms, side: T.BackSide, depthWrite: false, fog: false })); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
  const envs = {}; let world = null, worldKey = '', look = LOOKS.pine, cars = [], ghostCar = null, carRace = null, width = 0, height = 0, lastTime = 0, duck = 0, fov = 56, shake = 0;
  const sunDir = new T.Vector3(), eye = new T.Vector3(), aim = new T.Vector3();

  // ---------- smoke and dust
  const PUFFS = 140, puffs = Array.from({ length: PUFFS }, () => ({ life: 0 })), pPos = new Float32Array(PUFFS * 3), pCol = new Float32Array(PUFFS * 4), pSize = new Float32Array(PUFFS); let nextPuff = 0;
  const puffGeo = new T.BufferGeometry(); puffGeo.setAttribute('position', new T.BufferAttribute(pPos, 3)); puffGeo.setAttribute('tone', new T.BufferAttribute(pCol, 4)); puffGeo.setAttribute('size', new T.BufferAttribute(pSize, 1));
  const puffMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: puffTexture() }, scale: { value: 500 } }, vertexShader: 'attribute vec4 tone;attribute float size;varying vec4 c;uniform float scale;void main(){c=tone;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(size*scale/-p.z,420.);}', fragmentShader: 'uniform sampler2D map;varying vec4 c;void main(){vec4 t=texture2D(map,gl_PointCoord);gl_FragColor=vec4(c.rgb,c.a*t.a);}' });
  const puffCloud = new T.Points(puffGeo, puffMat); puffCloud.frustumCulled = false; scene.add(puffCloud);
  function puff(x, y, z, color, alpha, size) { const p = puffs[nextPuff = (nextPuff + 1) % PUFFS]; Object.assign(p, { x, y, z, vx: (Math.random() - .5) * 16, vy: 9 + Math.random() * 12, vz: (Math.random() - .5) * 16, life: 1, alpha, size, color: new T.Color(color) }); }
  // ---------- skid marks: a ring buffer of ground quads
  const SKIDS = 700, sPos = new Float32Array(SKIDS * 18), skidGeo = new T.BufferGeometry(); let skidAt = 0, skidLast = null; skidGeo.setAttribute('position', new T.BufferAttribute(sPos, 3));
  const skids = new T.Mesh(skidGeo, new T.MeshBasicMaterial({ color: '#0d0e0f', transparent: true, opacity: .42, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 })); skids.frustumCulled = false; scene.add(skids);

  function terrainHeight(x, y, kind) { const dx = Math.max(-x, x - W, 0), dy = Math.max(-y, y - H, 0), d = Math.hypot(dx, dy); if (d < 70) return -.05;
    if (kind === 'coast') { const sea = smooth(60, 330, Math.max(y - H, x - W)); if (sea > 0) return mix(smooth(70, 500, d) * fbm(x * .004, y * .004) * 60, -45, sea); }
    const hills = smooth(70, 620, d) * (fbm(x * .0042 + 3, y * .0042) * 130 - 8), m = fbm(x * .00135 + 7, y * .00135 + 2), ridge = 1 - Math.abs(m * 2 - 1); let peaks = smooth(700, 2300, d) * (ridge ** 2.2 * 900 + fbm(x * .006, y * .006) * 130);
    if (kind === 'desert') { const q = peaks / 130; peaks = (Math.floor(q) + smooth(.35, .7, q - Math.floor(q))) * 130 * .75; } if (kind === 'coast') peaks *= .45; return hills + peaks; }

  function build(t, c, decor, key) {
    if (key === worldKey) return; if (world) { scene.remove(world); world.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && !Array.isArray(o.material)) o.material.dispose(); }); }
    worldKey = key; world = new T.Group(); scene.add(world); look = LOOKS[c.terrain]; const rand = random(parseInt(key, 36) || 5), n = t.n, half = c.width / 2, kind = c.terrain;
    sunDir.set(...look.dir).normalize(); uniforms.top.value.set(look.top); uniforms.hor.value.set(look.horizon); uniforms.sunC.value.set(look.sun); uniforms.dir.value.copy(sunDir); uniforms.cloud.value = look.cloud;
    scene.fog = new T.Fog(look.fog, 700, 4300); sun.color.set(look.sun); sun.intensity = look.light; fill.color.set(look.top).lerp(new T.Color('#fff'), .55); fill.groundColor.set(look.grass[0]); fill.intensity = .75;
    scene.environment = envs[kind] ??= (() => { const e = skyEnvironment(T, { top: look.top, horizon: look.horizon, ground: look.grass[2], sun: look.sun, direction: sunDir }), out = pmrem.fromEquirectangular(e).texture; e.dispose(); return out; })(); scene.environmentIntensity = .55;
    const add = (geo, mat, cast = false, receive = true) => { const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; world.add(m); return m; }, std = o => new T.MeshStandardMaterial({ roughness: .9, ...o });

    // Terrain: fine in the play area, stretching out to foothills and mountains.
    { const axis = size => { const a = [], far = [3600, 2900, 2350, 1900, 1550, 1280, 1060, 880, 730, 600, 490, 395, 310, 235, 165, 110, 70]; for (const f of far) a.push(-f); const k = Math.round(size / 26); for (let i = 0; i <= k; i++) a.push(i / k * size); for (const f of far.slice().reverse()) a.push(size + f); return a.flatMap((v, i) => i && (a[i] - a[i - 1]) > 90 ? [mix(a[i - 1], v, .5), v] : [v]); }, xs = axis(W), ys = axis(H), pos = [], uv = [], col = [], idx = [], grass = look.grass.map(g => new T.Color(g)), rock = new T.Color(look.rock), peak = new T.Color(look.peak), q = new T.Color();
      for (const y of ys) for (const x of xs) { const z = terrainHeight(x, y, kind); pos.push(x, z, y); uv.push(x / 85, y / 85); const slope = Math.hypot(terrainHeight(x + 25, y, kind) - z, terrainHeight(x, y + 25, kind) - z) / 25, m = fbm(x * .011, y * .011); q.copy(grass[0]).lerp(grass[1], smooth(.42, .68, m)).lerp(grass[2], smooth(.5, .25, m) * .8).lerp(rock, smooth(.5, 1, slope)).lerp(peak, smooth(430, 620, z + m * 130) * (kind === 'coast' ? .2 : .9)); if (kind === 'coast' && z < -2) q.lerp(new T.Color('#e5d3a0'), .85); col.push(q.r, q.g, q.b); }
      const nx = xs.length; for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); add(g, std({ map: groundTexture(), vertexColors: true, roughness: kind === 'snow' ? .7 : 1, envMapIntensity: .5 }));
      if (kind === 'coast') add(new T.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2).translate(W / 2, -9, H / 2), std({ color: '#1f7f99', roughness: .12, metalness: .35, envMapIntensity: 1.6 }), false, false); }

    // Ribbons follow the track between two offsets. Offsets stop short of the turning
    // centre so tight corners never fold over themselves.
    const bend = t.angles.map((a, i) => { const b = t.angles[(i + 3) % n], p = t.angles[mod(i - 3, n)]; return Math.atan2(Math.sin(b - p), Math.cos(b - p)) / (6 * t.step); });
    const place = (i, off) => { i = mod(i, n); const k = bend[i], o = k * off > .92 ? .92 / k : off; return [t.points[i].x - Math.sin(t.angles[i]) * o, t.z[i], t.points[i].y + Math.cos(t.angles[i]) * o]; };
    const ribbon = (left, right, { use = () => true, uvRepeat = 112, u = [0, 1] } = {}) => { const pos = [], uv = [], reps = Math.max(1, Math.round(t.length / uvRepeat)); for (let i = 0; i < n; i++) { if (!use(i)) continue; const a = left(i), b = right(i), d = left(mod(i + 1, n)), e = right(mod(i + 1, n)), v0 = i / n * reps, v1 = (i + 1) / n * reps; pos.push(...a, ...b, ...d, ...b, ...e, ...d); uv.push(u[0], v0, u[1], v0, u[0], v1, u[1], v0, u[1], v1, u[0], v1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g; };
    const at = (off, up) => i => { const p = place(i, off); p[1] += up; return p; };
    add(ribbon(at(-half, LIFT), at(half, LIFT)), std({ map: roadTexture(), roughness: .82, envMapIntensity: .6, side: T.DoubleSide }), t.peak > 3);
    const shoulder = std({ color: kind === 'desert' ? '#c9a271' : kind === 'snow' ? '#cfd8de' : '#a79d82', map: groundTexture() }); add(mergeGeometries([ribbon(at(-half - 6, .12), at(-half, LIFT - .03), { uvRepeat: 40, u: [0, .1] }), ribbon(at(half, LIFT - .03), at(half + 6, .12), { uvRepeat: 40, u: [0, .1] })]), shoulder);
    const curved = bend.map((b, i) => { let m = 0; for (let k = -4; k <= 4; k++) m = Math.max(m, Math.abs(bend[mod(i + k, n)])); return m > .0017; });
    add(mergeGeometries([ribbon(at(-half - 5, .9), at(-half + 1, LIFT + .06), { use: i => curved[i], uvRepeat: 26 }), ribbon(at(half - 1, LIFT + .06), at(half + 5, .9), { use: i => curved[i], uvRepeat: 26 })]), std({ map: kerbTexture(), roughness: .6 }));
    if (t.peak > .5) {
      const raised = i => t.z[i] > .5 || t.z[(i + 1) % n] > .5, steep = (i, s) => t.bridge[i] || t.reach[s][i] < t.z[i] * .45, foot = s => i => { const sign = s ? 1 : -1, j = mod(i, n), p = place(j, sign * (half + 5.8 + (t.bridge[j] ? 0 : t.reach[s][j]))); p[1] = t.bridge[j] ? t.z[j] - 5 : -.3; return p; }, top = s => i => { const p = place(i, (s ? 1 : -1) * (half + 5.8)); p[1] += .1; return p; };
      const side = test => mergeGeometries([ribbon(foot(0), top(0), { use: i => raised(i) && test(i, 0), uvRepeat: 60, u: [1, 0] }), ribbon(top(1), foot(1), { use: i => raised(i) && test(i, 1), uvRepeat: 60 })]);
      const earth = side((i, s) => !steep(i, s)), wall = side(steep); if (earth.attributes.position.count) add(earth, std({ color: look.grass[0], map: groundTexture(), side: T.DoubleSide }), true); if (wall.attributes.position.count) add(wall, std({ map: wallTexture(), side: T.DoubleSide, roughness: .85 }), true);
      const deck = ribbon(at(-half - 5.8, -5), at(half + 5.8, -5), { use: i => t.bridge[i], uvRepeat: 60 }); if (deck.attributes.position.count) add(deck, std({ map: wallTexture(), color: '#8c8b84', side: T.DoubleSide }), true);
      const posts = [], legs = []; for (let i = 0; i < n; i++) { if (t.z[i] > 14 && i % 3 === 0) for (const s of [-1, 1]) { const p = place(i, s * (half + 4)); posts.push([p[0], p[1] + 3.4, p[2], t.angles[i]]); } if (t.bridge[i] && i % 9 === 0) for (const s of [-.72, .72]) { const p = place(i, s * half); if (nearLower(t, p, t.z[i], half)) continue; legs.push([p[0], p[2], p[1] - 4, t.angles[i]]); } }
      const rail = (lo, hi) => [-1, 1].map(s => ribbon(at(s * (half + 3.4), hi), at(s * (half + 3.4), lo), { use: i => t.z[i] > 14 && t.z[(i + 1) % n] > 14 })); if (posts.length) { add(mergeGeometries([...rail(3.2, 5), ...rail(5.8, 7.6)]), std({ color: '#c3c9cc', metalness: .8, roughness: .35, side: T.DoubleSide }), true); scatter(new T.BoxGeometry(1, 8, 1), std({ color: '#7d8588', metalness: .6, roughness: .5 }), posts.map(p => ({ p: [p[0], p[1], p[2]], r: -p[3], s: 1 })), true); }
      if (legs.length) scatter(new T.CylinderGeometry(3.4, 4, 1, 14), std({ map: wallTexture() }), legs.map(l => ({ p: [l[0], l[2] / 2, l[1]], r: 0, s: [1, l[2], 1] })), true);
    }
    function scatter(geo, mat, items, cast, colors) { if (!items.length) return null; const m = new T.InstancedMesh(geo, mat, items.length), o = new T.Object3D(), q = new T.Color(); items.forEach((it, i) => { o.position.set(...it.p); o.rotation.set(0, it.r, 0); Array.isArray(it.s) ? o.scale.set(...it.s) : o.scale.setScalar(it.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (colors) m.setColorAt(i, q.set(colors(it, i))); }); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; world.add(m); return m; }

    // Plants and rocks: the editor's scenery, plus forest continuing up the hills.
    const trees = [], rocks = [], clear = (x, y, gap) => { const q = nearest(t, x, y); return q.distance > half + gap + q.z * 1.1; };
    for (const d of decor) (d.kind === 'rock' ? rocks : trees).push({ p: [d.x, -.3, d.y], r: d.rot, s: d.size * (d.kind === 'rock' ? 1 : .95) });
    for (let i = 0, want = coarse ? 260 : 620; i < want * 4 && want > 0; i++) { const x = mix(-850, W + 850, rand()), y = mix(-850, H + 850, rand()); if (x > -25 && x < W + 25 && y > -25 && y < H + 25) continue; const z = terrainHeight(x, y, kind); if (z < -2 || z > 330 || fbm(x * .006, y * .006) < .42) continue; (rand() < .1 ? rocks : trees).push({ p: [x, z - 1, y], r: rand() * TAU, s: 13 + rand() * 13 }); want--; }
    const leafy = trees.filter((_, i) => look.tree === 'palm' && i % 2 || look.tree === 'pine' && i % 5 === 0), main = trees.filter(x => !leafy.includes(x)), shadeOf = it => new T.Color().setScalar(.82 + hash(it.p[0] * 9, it.p[2] * 9) * .32);
    const leafMat = () => new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: T.DoubleSide, envMapIntensity: .6 }); scatter(treeModel(look.tree), leafMat(), main, true, shadeOf); scatter(treeModel('broadleaf'), leafMat(), leafy, true, shadeOf); scatter(rockModel(), std({ vertexColors: true, color: look.rock, flatShading: true }), rocks, true, shadeOf);
    { const blade = new T.BufferGeometry(), v = []; for (let i = 0; i < 5; i++) { const a = i * 1.26, x = Math.cos(a), y = Math.sin(a), l = 2.6 + i % 3; v.push(x * .3 - y * .45, 0, y * .3 + x * .45, x * .3 + y * .45, 0, y * .3 - x * .45, x * 1.7, l, y * 1.7); } blade.setAttribute('position', new T.Float32BufferAttribute(v, 3)); blade.setAttribute('normal', new T.Float32BufferAttribute(v.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
      const tufts = [], total = kind === 'snow' || kind === 'desert' ? 700 : coarse ? 2600 : 6000; for (let i = 0; i < total; i++) { const x = rand() * W, y = rand() * H; if (fbm(x * .02, y * .02) > .4 && clear(x, y, 9)) tufts.push({ p: [x, -.1, y], r: rand() * TAU, s: .8 + rand() * 1.1 }); }
      const tones = kind === 'desert' ? ['#b79a55', '#9c8a4c'] : kind === 'snow' ? ['#a59c78', '#c9c3a6'] : [look.grass[1], look.grass[0], '#9db556', '#d9cf6a']; scatter(blade, std({ side: T.DoubleSide, envMapIntensity: .4 }), tufts, false, (it, i) => tones[i % 9 === 0 ? tones.length - 1 : i % Math.max(1, tones.length - 1)]); }

    // Start line, gantry, stands and corner markers.
    const stands = [], open = (q, gap) => decor.every(d => Math.hypot(d.x - q[0], d.y - q[2]) > d.size * .8 + gap) && stands.every(b => q[0] < b[0] - gap || q[0] > b[1] + gap || q[2] < b[2] - gap || q[2] > b[3] + gap);
    { const line = (s0, s1, map, color) => { const q = [[s0, -half], [s0, half], [s1, -half], [s1, half]].map(([s, o]) => { const p = sample(t, s, o); return [p.x, p.z + LIFT + .14, p.y]; }), g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([...q[0], ...q[1], ...q[2], ...q[1], ...q[3], ...q[2]], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1], 2)); g.computeVertexNormals(); add(g, std({ map, color, roughness: .6, polygonOffset: true, polygonOffsetFactor: -2 })); }; line(-6.5, 6.5, checkTexture(), '#fff'); line(-10.5, -8, null, '#f4f2ea'); line(8, 10.5, null, '#f4f2ea');
      for (let k = 0; k < 6; k++) { const s = -(k + 1) * 35 + 22, o = (k % 2 ? -1 : 1) * c.width * .2; const q = [[s, o - 11], [s, o + 11], [s + 1.8, o - 11], [s + 1.8, o + 11]].map(([a, b]) => { const p = sample(t, a, b); return [p.x, p.z + LIFT + .12, p.y]; }), g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([...q[0], ...q[1], ...q[2], ...q[1], ...q[3], ...q[2]], 3)); g.computeVertexNormals(); add(g, std({ color: '#f1efe6', polygonOffset: true, polygonOffsetFactor: -2 })); }
      const p = sample(t, 0), gate = new T.Group(), w = half + 11; gate.position.set(p.x, p.z, p.y); gate.rotation.y = -p.a; const steel = std({ color: '#d5dadd', metalness: .7, roughness: .35 }); for (const z of [-w, w]) { for (const x of [-4, 4]) { const m = new T.Mesh(new T.CylinderGeometry(1.1, 1.1, 78 + p.z, 8).translate(x, 39 - p.z / 2, z), steel); m.castShadow = true; gate.add(m); } const foot = new T.Mesh(new T.BoxGeometry(14, 7, 8).translate(0, 3.5 - p.z * .0, z), std({ color: '#c8362c' })); foot.castShadow = true; gate.add(foot); }
      const banner = new T.Mesh(new T.BoxGeometry(6, 17, w * 2 + 6), [0, 1, 2, 3, 4, 5].map(i => i < 2 ? std({ map: bannerTexture(), roughness: .55 }) : std({ color: '#16211b' }))); banner.position.y = 72; banner.castShadow = true; gate.add(banner); world.add(gate);
      for (const sgn of [1, -1]) for (const along of [70, -70, 150, -150, 260]) { const q = sample(t, along, sgn * (half + 48)); if (q.z > 2 || q.x < 50 || q.x > W - 50 || q.y < 50 || q.y > H - 50) continue; const corners = [[-52, -24], [52, -24], [-52, 26], [52, 26], [0, -24], [0, 26]].map(([a, b]) => [q.x + Math.cos(q.a) * a - Math.sin(q.a) * b, q.y + Math.sin(q.a) * a + Math.cos(q.a) * b]); if (!corners.every(([x, y]) => clear(x, y, 12))) continue;
        const stand = new T.Group(), parts = [], crowd = []; for (let k = 0; k < 6; k++) { parts.push(box(100, 4 + k * 4, 6, 0, (4 + k * 4) / 2, -14 + k * 6, k % 2 ? '#aeb6ba' : '#98a1a6')); for (let m = 0; m < 30; m++) if (rand() < .8) crowd.push({ p: [-47 + m * 3.25 + rand(), 6.6 + k * 4, -14 + k * 6 + rand()], r: rand(), s: .85 + rand() * .3 }); } parts.push(box(106, 1.4, 42, 0, 46, 2, '#c8362c'), box(106, 2.4, 1.2, 0, 45, -19, '#f5f2e8')); for (const x of [-50, 0, 50]) parts.push(box(1.6, 46, 1.6, x, 23, 21, '#6f787d')); const m = new T.Mesh(mergeGeometries(parts), std({ vertexColors: true, roughness: .7 })); m.castShadow = m.receiveShadow = true; stand.add(m); const person = mergeGeometries([new T.CapsuleGeometry(1, 1.8, 2, 6), new T.SphereGeometry(.85, 6, 5).translate(0, 2.5, 0)]), pm = scatter(person, std({}), crowd, false, () => ['#e4572e', '#f3a712', '#2e86ab', '#f6f5ef', '#76b041', '#8e5ea2', '#2b3a55'][Math.floor(rand() * 7)]); world.remove(pm); stand.add(pm); stand.position.set(q.x, 0, q.y); stand.rotation.y = -q.a + (sgn > 0 ? 0 : Math.PI); world.add(stand);
        const kx = corners.map(v => v[0]), ky = corners.map(v => v[1]);stands.push([Math.min(...kx), Math.max(...kx), Math.min(...ky), Math.max(...ky)]); const inside = it => it.p[0] > Math.min(...kx) - 8 && it.p[0] < Math.max(...kx) + 8 && it.p[2] > Math.min(...ky) - 8 && it.p[2] < Math.max(...ky) + 8; world.traverse(o => { if (!o.isInstancedMesh || o === pm) return; const mt = new T.Matrix4(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, mt); if (inside({ p: [mt.elements[12], 0, mt.elements[14]] })) { mt.makeScale(0, 0, 0); o.setMatrixAt(i, mt); } } }); break; }
      const tyres = [], boards = []; let last = -99; for (let i = 0; i < n; i++) { if (Math.abs(bend[i]) < .0042 || t.z[i] > 2) continue; const s = bend[i] > 0 ? -1 : 1; if (i % 2 === 0) { const q = place(i, s * (half + 21)); if (clear(q[0], q[2], 15) && open(q, 4)) for (let k = 0; k < 2; k++) tyres.push({ p: [q[0], 1.9 + k * 3.7, q[2]], r: 0, s: 1, i: i + k }); } if (i - last > 11) { const q = place(i, s * (half + 32)); if (clear(q[0], q[2], 24) && open(q, 12)) { boards.push({ q, a: t.angles[i], s }); last = i; } } }
      scatter(new T.TorusGeometry(2.9, 1.75, 7, 14).rotateX(Math.PI / 2), std({ roughness: .9 }), tyres, true, it => Math.floor(it.i / 2) % 3 ? '#26282a' : '#e9e6dc');
      const face = std({ map: arrowTexture(), roughness: .6 }), post = std({ color: '#70787c' }); for (const b of boards) { const g = new T.Group(); g.position.set(b.q[0], 0, b.q[2]); const m = new T.Mesh(new T.PlaneGeometry(26, 10).translate(0, 13, .4), face), back = new T.Mesh(new T.BoxGeometry(27, 11, .6).translate(0, 13, 0), post), leg = new T.Mesh(new T.BoxGeometry(1.2, 9, 1.2).translate(0, 4, -.4), post); m.castShadow = back.castShadow = true; g.add(m, back, leg); g.rotation.y = -b.a - Math.PI / 2; if (b.s > 0) m.geometry.attributes.uv.array.forEach((v, i, a) => { if (i % 2 === 0) a[i] = 1 - v; }); world.add(g); }
      for (let i = 0; i < 3; i++) { const colors = [['#d8412f', '#f6efe0'], ['#2f78b5', '#f3c35b'], ['#6b4a9a', '#f0e8da']][i], g = new T.SphereGeometry(46, 24, 18), q = g.attributes.position; for (let k = 0; k < q.count; k++) if (q.getY(k) < 0) { const f = 1 + q.getY(k) / 46 * .62; q.setX(k, q.getX(k) * f); q.setZ(k, q.getZ(k) * f); q.setY(k, q.getY(k) * 1.25); } const m = tint(g, colors[0], (v, x, y, z) => { if (Math.floor((Math.atan2(z, x) + Math.PI) / TAU * 12 - 1e-3) % 2) v.set(colors[1]); }), a = i * 2.1 + rand() * 1.5; const b = add(mergeGeometries([m, box(13, 10, 13, 0, -74, 0, '#7a5230')]), std({ vertexColors: true, roughness: .7 }), false, false); b.position.set(W / 2 + Math.cos(a) * 1150, 330 + i * 75, H / 2 + Math.sin(a) * 1000); }
    }
    skidGeo.attributes.position.array.fill(0); skidGeo.attributes.position.needsUpdate = true; skidLast = null; for (const p of puffs) p.life = 0;
  }
  function nearLower(t, p, z, half) { for (let j = 0; j < t.n; j++) if (t.z[j] < z - 20 && Math.hypot(t.points[j].x - p[0], t.points[j].y - p[2]) < half + 7) return true; return false; }

  function size(w, h) { if (w === width && h === height) return; width = w; height = h; renderer.setSize(w, h, false); }
  function aimSun(x, y, z, span) { const s = sun.shadow.camera; if (s.right !== span) { s.left = s.bottom = -span; s.right = s.top = span; s.near = 10; s.far = 2400; s.updateProjectionMatrix(); } const grid = span * 2 / sun.shadow.mapSize.x * 4; x = Math.round(x / grid) * grid; z = Math.round(z / grid) * grid; sun.target.position.set(x, y, z); sun.position.copy(sunDir).multiplyScalar(1100).add(sun.target.position); }

  function pose(m, p, dt, braking) {
    m.car.position.set(p.x, (p.z || 0) + LIFT, p.y); const turn = m.a === null ? 0 : Math.atan2(Math.sin(p.a - m.a), Math.cos(p.a - m.a)) / Math.max(dt, .004); m.a = p.a; const speed = p.speed || 0, k = Math.min(1, dt * 8);
    m.roll = mix(m.roll, clamp(-turn * speed * .00022, -.07, .07), k); m.steer = mix(m.steer, clamp(-turn * .28, -.5, .5), k); m.car.rotation.y = -p.a; m.car.rotation.z = Math.atan(p.pitch || 0); m.shell.rotation.x = m.roll; m.shell.rotation.z = mix(m.shell.rotation.z, braking ? -.022 : 0, k); m.tail.emissiveIntensity = braking ? 4 : .5; for (const w of m.wheels) { w.spin.rotation.z -= speed / 4 * dt; if (w.front) w.hub.rotation.y = m.steer; } }

  function render(r, { w, h, mode, ghost, controls }) {
    size(w, h); const now = performance.now(), dt = clamp((now - lastTime) / 1000, 0, .06); lastTime = now; build(r.t, r.c, r.scene.decor, r.t.key + r.c.terrain);
    if (carRace !== r) { carRace = r; cars.forEach(c => c.dispose()); ghostCar?.dispose(); cars = [r.player, ...r.players].map((p, i) => { const m = makeCar(i ? p.color : '#f0a31c', false, true); scene.add(m.car); return m; }); ghostCar = makeCar('#9fe4f2', true, false); scene.add(ghostCar.car); skidLast = null; duck = 0; }
    const p = r.player, yaw = r.cameraYaw, active = r.phase === 'running', fwd = Math.cos(p.a) * p.vx + Math.sin(p.a) * p.vy, slip = Math.abs(-Math.sin(p.a) * p.vx + Math.cos(p.a) * p.vy), speed = p.speed;
    pose(cars[0], p, dt, active && controls.brake && fwd > 5); r.players.forEach((q, i) => { const was = cars[i + 1].speed ?? q.speed; pose(cars[i + 1], q, dt, q.speed < was - .4); cars[i + 1].speed = q.speed; }); ghostCar.car.visible = !!ghost; if (ghost) pose(ghostCar, { ...ghost, speed: 150 }, dt, false);
    // Camera: drops under bridges, widens with speed.
    const hood = mode === 'hood', overhead = mode === 'overhead'; let low = 0; if (!overhead && !hood) for (let i = 0; i < r.t.n; i++) if (r.t.z[i] > p.z + 20) { for (const back of [115, 60, 0, -70]) { const x = p.x - Math.cos(yaw) * back, y = p.y - Math.sin(yaw) * back; if (Math.hypot(r.t.points[i].x - x, r.t.points[i].y - y) < r.c.width / 2 + 14) { low = 1; break; } } if (low) break; } duck = mix(duck, low, Math.min(1, dt * 5));
    const portrait = w < h, base = portrait ? 66 : 54; fov = mix(fov, base + speed / 280 * 13, Math.min(1, dt * 4)); shake = active && r.off && !p.air ? Math.min(1, speed / 120) : 0; const jolt = () => (Math.random() - .5) * shake * 1.6;
    if (overhead) { eye.set(p.x - Math.cos(yaw) * 150, p.z + 400, p.y - Math.sin(yaw) * 150); aim.set(p.x + Math.cos(yaw) * 70, p.z, p.y + Math.sin(yaw) * 70); camera.fov = base; }
    else if (hood) { const c = Math.cos(p.a), s = Math.sin(p.a), pitch = p.pitch || 0; eye.set(p.x + c * 4, p.z + 17.5 + jolt(), p.y + s * 4); aim.set(p.x + c * 90, p.z + 14 + pitch * 90, p.y + s * 90); camera.fov = fov + 8; }
    else { const back = portrait ? 92 : 84, tall = mix(r.cameraZ - p.z - 11, 20, duck); eye.set(p.x - Math.cos(yaw) * back, p.z + tall + jolt(), p.y - Math.sin(yaw) * back); eye.y = Math.max(eye.y, terrainHeight(eye.x, eye.z, r.c.terrain) + 9); aim.set(p.x + Math.cos(yaw) * 46, p.z + 11 + clamp(p.pitch, -.34, .34) * 40, p.y + Math.sin(yaw) * 46); camera.fov = fov; }
    camera.aspect = w / h; camera.up.set(0, 1, 0); camera.position.copy(eye); camera.lookAt(aim); camera.updateProjectionMatrix(); cars[0].car.visible = !hood;
    // Rivals parked between the camera and the player would hide the start.
    r.players.forEach((q, i) => { const d = (q.x - eye.x) * Math.cos(yaw) + (q.y - eye.z) * Math.sin(yaw), side = Math.abs(-(q.x - eye.x) * Math.sin(yaw) + (q.y - eye.z) * Math.cos(yaw)); cars[i + 1].car.visible = overhead || hood || d > 62 || d < -25 || (d > 20 && side > 26); });
    aimSun(p.x + Math.cos(yaw) * 120, p.z, p.y + Math.sin(yaw) * 120, overhead ? 420 : 300); uniforms.time.value = now / 1000; sky.position.copy(camera.position);
    // Effects
    const wheel = (x, z) => [p.x + Math.cos(p.a) * x - Math.sin(p.a) * z, p.y + Math.sin(p.a) * x + Math.cos(p.a) * z], sliding = active && !p.air && !r.off && ((slip > 26) || (controls.drift && speed > 60) || (controls.brake && fwd > 90));
    if (sliding) { const L = wheel(-11.6, -7.6), R = wheel(-11.6, 7.6), y = p.z + LIFT + .1; if (skidLast && Math.hypot(L[0] - skidLast.L[0], L[1] - skidLast.L[1]) < 40) { for (const [a, b] of [[skidLast.L, L], [skidLast.R, R]]) { const nx = -Math.sin(p.a) * 1.5, ny = Math.cos(p.a) * 1.5, o = skidAt * 18, y0 = skidLast.y; sPos.set([a[0] - nx, y0, a[1] - ny, a[0] + nx, y0, a[1] + ny, b[0] - nx, y, b[1] - ny, a[0] + nx, y0, a[1] + ny, b[0] + nx, y, b[1] + ny, b[0] - nx, y, b[1] - ny], o); skidAt = (skidAt + 1) % SKIDS; } skidGeo.attributes.position.needsUpdate = true; } skidLast = { L, R, y }; if (Math.random() < dt * 50) for (const q of [L, R]) puff(q[0], p.z + 2, q[1], '#e9eaeb', .34, 13); } else skidLast = null;
    if (active && r.off && !p.air && speed > 25 && Math.random() < dt * 45) for (const z of [-7, 7]) { const q = wheel(-13, z); puff(q[0], p.z + 2, q[1], r.c.terrain === 'snow' ? '#ffffff' : r.c.terrain === 'desert' ? '#d2a26a' : '#8f7f5a', .42, 15); }
    if (p.air) p.flying = true; else if (p.flying) { p.flying = false; for (let i = 0; i < 8; i++) { const q = wheel(-12 + (i % 4) * 8, i % 2 ? 8 : -8); puff(q[0], p.z + 2, q[1], '#d9d5c8', .4, 14); } }
    puffs.forEach((q, i) => { if (q.life > 0 && r.phase !== 'paused') { q.life -= dt * 1.25; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; } const on = q.life > 0; pPos.set(on ? [q.x, q.y, q.z] : [0, -500, 0], i * 3); pSize[i] = on ? q.size * (2.1 - q.life) : 0; pCol.set(on ? [q.color.r, q.color.g, q.color.b, q.alpha * Math.min(1, q.life * 1.4)] : [0, 0, 0, 0], i * 4); }); for (const k of ['position', 'tone', 'size']) puffGeo.attributes[k].needsUpdate = true; puffMat.uniforms.scale.value = h * renderer.getPixelRatio() / (2 * Math.tan(camera.fov * Math.PI / 360));
    renderer.render(scene, camera); quality.sample(dt, active);
  }
  // Straight-down picture of the circuit for the editor, aligned to track coordinates.
  const ortho = new T.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 1, 2000);
  function snapshot(t, c, decor, out) { const ratio = renderer.getPixelRatio(), fog = scene.fog; build(t, c, decor, t.key + c.terrain); cars.forEach(q => { q.car.visible = false; }); if (ghostCar) ghostCar.car.visible = false; renderer.setPixelRatio(1); width = 0; size(out.width, out.height); ortho.position.set(W / 2, 900, H / 2); ortho.up.set(0, 0, -1); ortho.lookAt(W / 2, 0, H / 2); aimSun(W / 2, 0, H / 2, 680); const keep = scene.fog; scene.fog = null; sky.visible = false; puffCloud.visible = false; renderer.render(scene, ortho); out.getContext('2d').drawImage(canvas, 0, 0, out.width, out.height); scene.fog = keep; sky.visible = puffCloud.visible = true; renderer.setPixelRatio(ratio); width = 0; }
  return { render, snapshot, get info() { return { ...renderer.info.render, ratio: renderer.getPixelRatio(), ...renderer.info.memory }; } };
}
