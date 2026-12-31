// Shared stage for K2's timber-sports games (Lumberjack, Log Rolling):
// HDR renderer, sky, character rig, trees, crowd, particles and audio.
import * as THREE from './three-r170.module.min.js';
import { adaptiveResolution } from './k2-graphics.js';
export { THREE };

export const { clamp, lerp } = THREE.MathUtils;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const TOUCH = matchMedia('(pointer: coarse)').matches;
export const rng = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const store = ns => ({
    get(k, d = null) { try { return localStorage.getItem(ns + k) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(ns + k, v); } catch { /* private mode */ } }
});
export const U = { uTime: { value: 0 }, uHype: { value: 0 }, tNoise: { value: null } };

/* ---------- Textures ---------- */
export function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
export function texture(c, { srgb = true, repeat = null } = {}) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); } return t; }
function noiseField(n, p, oct, seed) { // tileable value noise
    const r = rng(seed), T = new Float32Array(4096); for (let i = 0; i < 4096; i++) T[i] = r();
    const f = new Float32Array(n * n); let amp = .5, sum = 0;
    for (let o = 0; o < oct; o++, amp *= .55, p *= 2) {
        sum += amp;
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x * p / n, Y = y * p / n, i = X | 0, j = Y | 0, a = X - i, b = Y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), g = (c, d) => T[(c % p + (d % p) * 61 + p * 17) & 4095]; f[y * n + x] += amp * lerp(lerp(g(i, j), g(i + 1, j), u), lerp(g(i, j + 1), g(i + 1, j + 1), u), v); }
    }
    for (let i = 0; i < f.length; i++) f[i] /= sum; return f;
}
function makeNoise(n = 256) { // R soft, G fine, BA slope
    const a = noiseField(n, 4, 6, 7), b = noiseField(n, 48, 2, 9), c = noiseField(n, 8, 5, 11), d = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, o = i * 4; d[o] = clamp((a[i] - .5) * 1.7 + .5, 0, 1) * 255; d[o + 1] = b[i] * 255; d[o + 2] = clamp((c[y * n + (x + 1) % n] - c[y * n + (x + n - 1) % n]) * 4 + .5, 0, 1) * 255; d[o + 3] = clamp((c[(y + 1) % n * n + x] - c[(y + n - 1) % n * n + x]) * 4 + .5, 0, 1) * 255; }
    const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
// Furrowed bark. U runs around the trunk, V along it; both tile.
export function barkMaps(tone = [118, 80, 52], repeat = [2, 1]) {
    const n = 512, warp = noiseField(n, 6, 4, 21), fine = noiseField(n, 32, 3, 22), plate = noiseField(n, 5, 3, 23), h = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, u = x / n * 11 + (warp[i] - .5) * 1.5, f = Math.abs((u - Math.floor(u)) * 2 - 1), cross = Math.abs(((y / n * 5 + (plate[i] - .5) * 5) % 1 + 1) % 1 * 2 - 1); h[i] = clamp(Math.pow(f, .55) * .85 - Math.pow(cross, 22) * .28 + (fine[i] - .5) * .5, 0, 1); }
    const make = fn => canvas(n, n, g => { const im = g.createImageData(n, n); for (let i = 0; i < n * n; i++) { const c = fn(i); im.data.set([c[0], c[1], c[2], 255], i * 4); } g.putImageData(im, 0, 0); });
    const map = texture(make(i => { const k = .30 + h[i] * .95, m = plate[i] > .58 ? (plate[i] - .58) * 1.4 * h[i] : 0; return [clamp(tone[0] * k - m * 40, 0, 255), clamp(tone[1] * k + m * 30, 0, 255), clamp(tone[2] * k - m * 10, 0, 255)]; }), { repeat });
    const normalMap = texture(make(i => { const x = i % n, y = i / n | 0, dx = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n], dy = h[(y + 1) % n * n + x] - h[(y + n - 1) % n * n + x], l = 1 / Math.hypot(dx * 2.6, dy * 2.6, 1); return [(-dx * 2.6 * l * .5 + .5) * 255, (dy * 2.6 * l * .5 + .5) * 255, (l * .5 + .5) * 255]; }), { srgb: false, repeat });
    return { map, normalMap };
}
export function endGrain() {
    return texture(canvas(512, 512, g => {
        const r = rng(4); g.fillStyle = '#d9a566'; g.fillRect(0, 0, 512, 512);
        const heart = g.createRadialGradient(250, 262, 0, 250, 262, 250); heart.addColorStop(0, 'rgba(150,84,40,.75)'); heart.addColorStop(.45, 'rgba(190,120,64,.35)'); heart.addColorStop(1, 'rgba(230,190,130,0)'); g.fillStyle = heart; g.fillRect(0, 0, 512, 512);
        for (let R = 6; R < 262; R += 5 + r() * 7) { g.strokeStyle = `rgba(110,62,28,${.22 + r() * .35})`; g.lineWidth = 1 + r() * 2.4; g.beginPath(); for (let a = 0; a <= 64; a++) { const t = a / 64 * Math.PI * 2, q = R + Math.sin(t * 3 + 1) * R * .025 + Math.sin(t * 7) * R * .012; g.lineTo(252 + Math.cos(t) * q, 260 + Math.sin(t) * q); } g.stroke(); }
        g.strokeStyle = 'rgba(80,42,18,.55)'; for (let i = 0; i < 7; i++) { const a = r() * 6.3, l = 60 + r() * 150; g.lineWidth = 1.5 + r() * 2; g.beginPath(); g.moveTo(252, 260); g.lineTo(252 + Math.cos(a) * l, 260 + Math.sin(a) * l); g.stroke(); }
        g.strokeStyle = '#4b2e1b'; g.lineWidth = 16; g.beginPath(); g.arc(256, 256, 250, 0, 7); g.stroke();
    }));
}
const plaidCache = {};
function plaid(base, dark, line) {
    return plaidCache[base + dark + line] ||= texture(canvas(128, 128, g => { g.fillStyle = base; g.fillRect(0, 0, 128, 128); g.fillStyle = dark; g.globalAlpha = .62; g.fillRect(0, 0, 128, 44); g.fillRect(0, 0, 44, 128); g.globalAlpha = .75; g.fillStyle = line; g.fillRect(0, 84, 128, 5); g.fillRect(84, 0, 5, 128); g.globalAlpha = .1; g.fillStyle = '#000'; for (let i = 0; i < 128; i += 2) g.fillRect(0, i, 128, 1); }), { repeat: [3, 2] });
}

/* ---------- Geometry ---------- */
const tint = new THREE.Color();
export class Builder {
    constructor() { this.p = []; this.n = []; this.c = []; }
    add(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scl = 1) {
        const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), Array.isArray(scl) ? V(...scl) : V(scl, scl, scl)));
        tint.set(color); this.p.push(...g.attributes.position.array); this.n.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) this.c.push(tint.r, tint.g, tint.b); return this;
    }
    build() { const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); return g; }
}
export const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), cyl = (a, b, h, s = 12, o = false) => new THREE.CylinderGeometry(a, b, h, s, 1, o), sph = (r, s = 14) => new THREE.SphereGeometry(r, s, Math.max(6, s * .7 | 0)), cap = (r, l, s = 10) => new THREE.CapsuleGeometry(r, l, 4, s);
export const std = (color, roughness = .8, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
export const paint = std(0xffffff, .82, 0, { vertexColors: true });
export function mesh(geo, mat, x = 0, y = 0, z = 0, cast = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; return m; }
export function animated(mat, pars, main, key, frag = '') {
    mat.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uHype;\n' + pars).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + main); if (frag) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', frag); };
    mat.customProgramCacheKey = () => key; return mat;
}
export function conifer(tiers = 15, pts = 22, trunk = true) { // unit height
    const p = [], n = [], c = [], r = rng(tiers * 31 + pts);
    if (trunk) { const t = cyl(.008, .022, .8, 7).toNonIndexed(); t.translate(0, .38, 0); p.push(...t.attributes.position.array); n.push(...t.attributes.normal.array); for (let i = 0; i < t.attributes.position.count; i++) c.push(.05, .032, .022); }
    for (let i = 0; i < tiers; i++) {
        const f = i / tiers, y0 = .09 + f * .86, R = .20 * Math.pow(1 - f, .85) + .02, top = y0 + 1.9 / tiers, tw = r() * 6, ring = [];
        for (let k = 0; k < pts; k++) { const a = tw + k / pts * Math.PI * 2, o = k % 2 === 0, q = R * (o ? .85 + r() * .3 : .55); ring.push([Math.cos(a) * q, y0 - (o ? .045 + r() * .025 : -.015), Math.sin(a) * q, o ? 1 : .42]); }
        for (let k = 0; k < pts; k++) for (const [x, y, z, s] of [[0, top, 0, .28], ring[(k + 1) % pts], ring[k]]) { p.push(x, y, z); const l = Math.hypot(x, R * .75, z) || 1; n.push(x / l, R * .75 / l, z / l); const e = s * (.6 + .5 * f); c.push(.055 * e, .105 * e, .04 * e); }
    }
    const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', p], ['normal', n], ['color', c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); return g;
}
// place(i, rand) returns [x, y, z, height] or null to skip.
export function forest(count, place, { seed = 5, autumn = .08, warm = 1, tint: tc = null } = {}) {
    const r = rng(seed), m = new THREE.InstancedMesh(conifer(), animated(std(0xffffff, .9, 0, { vertexColors: true, side: THREE.DoubleSide, envMapIntensity: .6 }), '', 'transformed.x += sin(uTime * 1.2 + instanceMatrix[3].x * 0.6 + instanceMatrix[3].z) * 0.010 * position.y * position.y;', 'conifer'), count), M = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(); let k = 0;
    for (let i = 0; i < count; i++) { const s = place(i, r); if (!s) continue; const w = s[3] * (.85 + r() * .4); M.compose(V(s[0], s[1], s[2]), q.setFromAxisAngle(V(0, 1, 0), r() * 6.3), V(w, s[3], w)); m.setMatrixAt(k, M); const g = .75 + r() * .7; if (r() < autumn) col.setRGB(6 + r() * 2, 2.3 + r() * .6, .8); else col.setRGB(g * (.85 + r() * .4) * warm, g, g * (.8 + r() * .4)); if (tc) col.multiply(tc); m.setColorAt(k++, col); }
    m.count = k; m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); return m;
}
export function grassTufts(count, place, colors = [0x4f7a2a, 0x8a9a3c], seed = 8) {
    const r = rng(seed), p = [], c = [], n = []; for (let k = 0; k < 6; k++) { const a = r() * 6.3, x = (r() - .5) * .22, z = (r() - .5) * .22, h = .16 + r() * .2, l = (r() - .5) * .16, dx = Math.cos(a) * .018, dz = Math.sin(a) * .018; p.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + l, h, z + l); c.push(.4, .4, .4, .4, .4, .4, 1.15, 1.15, 1.15); n.push(0, 1, 0, 0, 1, 0, 0, 1, 0); }
    const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', p], ['color', c], ['normal', n]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
    const m = new THREE.InstancedMesh(g, animated(std(0xffffff, .95, 0, { vertexColors: true, side: THREE.DoubleSide }), '', 'transformed.x += sin(uTime * 2.0 + instanceMatrix[3].x * 0.8) * 0.18 * position.y;', 'tuft', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'), count), M = new THREE.Matrix4(), q = new THREE.Quaternion(), A = new THREE.Color(colors[0]), B = new THREE.Color(colors[1]), col = new THREE.Color(); let k = 0;
    for (let i = 0; i < count; i++) { const s = place(i, r); if (!s) continue; const w = s[3] ?? .7 + r() * .9; M.compose(V(s[0], s[1], s[2]), q.setFromAxisAngle(V(0, 1, 0), r() * 6.3), V(w, w, w)); m.setMatrixAt(k, M); m.setColorAt(k++, col.lerpColors(A, B, r())); }
    m.count = k; m.receiveShadow = true; m.computeBoundingSphere(); return m;
}
const CROWD = [0xb8402c, 0x2f5f94, 0xd9a02f, 0x5a7d3a, 0xe8e0cc, 0x7b4a88, 0x2f7f7a, 0xc96a2a];
export function crowd(spots, seed = 3) { // spots: [x, y, z, facing]; hype makes them jump and wave
    const r = rng(seed), skins = [0xe9bc95, 0xc98d62, 0x8a5637, 0x5b3823], g = new THREE.Group(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    const hop = 'float ph = instanceMatrix[3].x * 7.0 + instanceMatrix[3].z * 13.0; transformed.y += abs(sin(uTime * (5.0 + fract(ph) * 3.0) + ph)) * (0.015 + 0.24 * uHype * fract(ph * 1.7));';
    const body = new Builder().add(cap(.17, .36), 0xffffff, [0, .72, 0], [0, 0, 0], [1.15, 1, .8]).add(cap(.085, .42), 0x39404a, [-.1, .27, .02]).add(cap(.085, .42), 0x39404a, [.1, .27, .02]).build();
    const arms = new Builder().add(cap(.055, .4), 0xffffff, [-.25, .98, .03], [0, 0, .45]).add(cap(.055, .4), 0xffffff, [.25, .98, .03], [0, 0, -.45]).build();
    const head = new Builder().add(sph(.135, 12), 0xffffff, [0, 1.17, 0]).build(), hair = new Builder().add(new THREE.SphereGeometry(.15, 12, 7, 0, 6.3, 0, 1.6), 0xffffff, [0, 1.2, -.01]).add(cyl(.2, .2, .02, 14), 0xffffff, [0, 1.2, .03]).build();
    [[body, () => CROWD[r() * 8 | 0], 'cb', ''], [arms, null, 'ca', 'float up = 0.35 + 0.65 * uHype; transformed.y = mix(0.62, transformed.y, up); transformed.x *= mix(0.95, 1.0, up);'], [head, () => skins[r() * 4 | 0], 'cb', ''], [hair, () => [0x2a1a10, 0x6b4220, 0xb8402c, 0x2f5f94, 0xe8e0cc, 0x3d5a34][r() * 6 | 0], 'cb', '']].forEach(([geo, pick, key, extra]) => {
        const m = new THREE.InstancedMesh(geo, animated(std(0xffffff, .85, 0, { vertexColors: true }), '', extra + hop, key), spots.length);
        spots.forEach(([x, y, z, f], i) => { M.compose(V(x, y, z), q.setFromAxisAngle(V(0, 1, 0), f), V(1, 1, 1).multiplyScalar(.92 + ((i * 37) % 11) * .02)); m.setMatrixAt(i, M); m.setColorAt(i, c.set(pick ? pick() : [0xe9bc95, 0xc98d62, 0x8a5637, 0xb8402c][i % 4])); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); g.add(m);
    }); return g;
}
export function bunting(a, b, n = 16, sag = .8, colors = [0xb8402c, 0xf0e6cc, 0x2f6b4a, 0xe0a32e]) {
    const bld = new Builder(), at = t => V().lerpVectors(a, b, t).add(V(0, -sag * 4 * t * (1 - t), 0)), pts = Array.from({ length: 25 }, (_, i) => at(i / 24)), ang = Math.atan2(-(b.z - a.z), b.x - a.x);
    bld.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .012, 4), 0xe8dcc0); const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-.15, 0, 0, 0, -.36, 0, .15, 0, 0], 3)); tri.computeVertexNormals(); for (let i = 0; i < n; i++) { const p = at((i + .5) / n); bld.add(tri, colors[i % colors.length], [p.x, p.y, p.z], [0, ang, 0]); }
    return mesh(bld.build(), std(0xffffff, .9, 0, { vertexColors: true, side: THREE.DoubleSide }));
}

/* ---------- Athlete rig ---------- */
const ARM = .31, DOWN = V(0, -1, 0);
export function athlete(o = {}) {
    const { shirt = ['#b3261e', '#3d0f0c', '#f0c9a0'], pants = 0x2f4763, skin = 0xe2ab80, hair = 0x3a2113, hat = 0x23292e, hatStyle = 'beanie', beard = true, braid = false, robot = false, boots = 0x4a2c18, spikes = false, vest = 0 } = o;
    const root = new THREE.Group(), hips = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group(); root.add(hips); hips.position.y = .96; hips.add(torso); torso.add(head); head.position.y = .70;
    const cloth = robot ? std(0x3f7fc4, .32, .65) : std(0xffffff, .86, 0, { map: plaid(...shirt) }), P = robot ? std(0xffffff, .4, .6, { vertexColors: true }) : paint;
    const chest = new THREE.LatheGeometry([[0, -.06], [.185, -.05], [.2, .06], [.215, .22], [.235, .4], [.2, .53], [.1, .60], [0, .62]].map(p => new THREE.Vector2(...p)), 22); torso.add(mesh(chest, cloth)); torso.children.at(-1).scale.set(1.08, 1, .78);
    const tb = new Builder().add(cyl(.205, .2, .15, 18), pants, [0, -.08, 0], [0, 0, 0], [1.04, 1, .8]).add(cyl(.212, .212, .05, 18), 0x2a1a10, [0, -.01, 0], [0, 0, 0], [1.05, 1, .8]).add(box(.07, .05, .02), 0xd8b25a, [0, -.01, .172]).add(cyl(.07, .08, .12, 12), robot ? 0x59636b : skin, [0, .63, 0]);
    if (vest) tb.add(new THREE.LatheGeometry([[.232, .0], [.262, .1], [.272, .36], [.225, .52]].map(p => new THREE.Vector2(...p)), 20), vest, [0, 0, 0], [0, 0, 0], [1.05, 1, .84]).add(box(.03, .46, .02), 0xf4ead2, [0, .24, .226]).add(box(.3, .035, .01), 0x23292e, [0, .16, .232]).add(box(.3, .035, .01), 0x23292e, [0, .34, .232]);
    else if (!robot) for (const s of [-1, 1]) for (const z of [1, -1]) tb.add(box(.045, .52, .018), 0x20262b, [s * .105, .25, z * .177], [z * -.03, 0, s * .03]);
    if (robot) tb.add(box(.2, .16, .04), 0x1c2329, [0, .32, .17]).add(cyl(.05, .05, .02, 16), 0x7ff0ff, [0, .32, .195], [Math.PI / 2, 0, 0]);
    torso.add(mesh(tb.build(), P));
    const h = new Builder();
    if (robot) { h.add(new THREE.CapsuleGeometry(.15, .1, 5, 14), 0xb9c3ca, [0, .13, 0]).add(box(.25, .075, .06), 0x11161a, [0, .16, .125]).add(sph(.026, 8), 0x7ff0ff, [-.06, .16, .155]).add(sph(.026, 8), 0x7ff0ff, [.06, .16, .155]).add(box(.14, .02, .03), 0x39424a, [0, .05, .14]).add(box(.11, .02, .03), 0x39424a, [0, .02, .14]); for (const s of [-1, 1]) h.add(cyl(.05, .05, .05, 12), 0xd84a2c, [s * .165, .14, 0], [0, 0, Math.PI / 2]); h.add(cyl(.008, .008, .2, 6), 0x59636b, [.1, .36, 0]).add(sph(.03, 8), 0xff5540, [.1, .47, 0]); }
    else {
        h.add(sph(.15, 20), skin, [0, .13, 0], [0, 0, 0], [.93, 1.1, 1]).add(sph(.032, 10), skin, [0, .11, .155], [0, 0, 0], [.9, 1, 1]); for (const s of [-1, 1]) h.add(sph(.032, 8), skin, [s * .143, .12, 0]).add(sph(.021, 10), 0xf6f2ea, [s * .052, .148, .127]).add(sph(.013, 8), 0x1b120c, [s * .052, .147, .143]).add(cap(.011, .045, 6), hair, [s * .054, .188, .138], [0, 0, Math.PI / 2 - s * .12]);
        if (beard) { h.add(sph(.128, 14), hair, [0, .035, .045], [0, 0, 0], [1.05, 1.0, .95]); const r = rng(5); for (let i = 0; i < 14; i++) { const a = (i / 13 - .5) * 2.5; h.add(sph(.045 + r() * .02, 8), hair, [Math.sin(a) * .125, .035 - Math.cos(a) * .07 - r() * .035, .045 + Math.cos(a) * .085], [0, 0, 0], [1, 1.35, 1]); } h.add(cap(.018, .06, 6), hair, [-.032, .072, .163], [0, 0, 1.25]).add(cap(.018, .06, 6), hair, [.032, .072, .163], [0, 0, -1.25]); }
        else h.add(cap(.009, .05, 6), 0x9c4a3a, [0, .055, .143], [0, 0, Math.PI / 2]);
        h.add(sph(.158, 16), hair, [0, .155, -.022], [0, 0, 0], [.97, 1.02, .97]); if (braid) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) h.add(sph(.042 - i * .004, 8), i === 4 ? hat : hair, [s * (.13 + i * .008), .03 - i * .065, -.02]);
        const dome = new THREE.SphereGeometry(.172, 18, 9, 0, 6.3, 0, Math.PI * .5);
        if (hatStyle === 'beanie') h.add(dome, hat, [0, .19, -.008], [-.12, 0, 0], [.98, .95, 1]).add(new THREE.TorusGeometry(.158, .027, 8, 22), hat, [0, .195, -.006], [Math.PI / 2 - .12, 0, 0], [1, 1.02, 1.5]).add(sph(.045, 8), 0xf0e6cc, [0, .37, -.03]);
        else if (hatStyle === 'helmet') h.add(dome, hat, [0, .18, -.008], [0, 0, 0], [1.06, 1.05, 1.12]).add(cyl(.2, .205, .02, 20), hat, [0, .185, .03], [.05, 0, 0], [.92, 1, 1.05]).add(box(.03, .03, .3), 0xf0e6cc, [0, .355, 0]);
        else h.add(cyl(.12, .165, .13, 18), hat, [0, .27, 0]).add(cyl(.27, .27, .016, 22), hat, [0, .212, .005], [.04, 0, 0]).add(cyl(.167, .167, .03, 18), 0xd9a02f, [0, .222, 0]);
    }
    head.add(mesh(h.build(), P));
    const glove = robot ? 0xd84a2c : 0xc08a48, upG = cap(.066, ARM - .08), foG = cap(.056, ARM - .1), hd = new Builder().add(sph(.066, 10), glove, [0, -ARM, 0], [0, 0, 0], [.9, 1.15, 1]).add(cyl(.062, .066, .07, 10), glove, [0, -ARM + .07, 0]).build();
    const arms = [-1, 1].map(s => { const up = new THREE.Group(), fo = new THREE.Group(); up.position.set(s * .245, .49, 0); up.add(mesh(sph(.083, 12), cloth), mesh(upG, cloth, 0, -ARM / 2, 0), fo); fo.position.y = -ARM; fo.add(mesh(foG, cloth, 0, -ARM / 2 + .02, 0), mesh(hd, P)); torso.add(up); return { up, fo, s }; });
    const TH = .44, thG = new Builder().add(cap(.092, TH - .12), pants, [0, -TH / 2, 0]).build(), shB = new Builder().add(cap(.074, TH - .16), pants, [0, -TH / 2 + .02, 0]).add(cyl(.082, .086, .16, 12), boots, [0, -TH + .06, 0]).add(cap(.07, .15), boots, [0, -TH - .015, .055], [Math.PI / 2, 0, 0], [1, 1, .85]).add(box(.15, .035, .3), 0x17120e, [0, -TH - .068, .05]); if (spikes) for (const x of [-.05, .05]) for (const z of [-.05, .05, .15]) shB.add(new THREE.ConeGeometry(.01, .03, 5), 0xc8ced2, [x, -TH - .095, z], [Math.PI, 0, 0]); const shG = shB.build();
    const legs = [-1, 1].map(s => { const th = new THREE.Group(), sh = new THREE.Group(); th.position.set(s * .105, -.05, 0); th.add(mesh(thG, P), sh); sh.position.y = -TH; sh.add(mesh(shG, P)); hips.add(th); return { th, sh, s }; });
    const tmp = V(), e = V(), ax = V(), qd = new THREE.Quaternion();
    const rig = { root, hips, torso, head, arms, legs,
        // Two-bone reach: puts a hand on a point given in torso space.
        reach(i, target, pole = V(rig0(i) * .6, -1, -.35)) { const a = arms[i]; tmp.copy(target).sub(a.up.position); const d = clamp(tmp.length(), .12, ARM * 1.995); tmp.normalize(); ax.crossVectors(tmp, pole).normalize(); e.copy(tmp).applyAxisAngle(ax, Math.acos(clamp(d / 2 / ARM, -1, 1))); a.up.quaternion.setFromUnitVectors(DOWN, e); tmp.multiplyScalar(d).addScaledVector(e, -ARM).normalize().applyQuaternion(qd.copy(a.up.quaternion).invert()); a.fo.quaternion.setFromUnitVectors(DOWN, tmp); },
        leg(i, thigh, knee, splay = 0) { legs[i].th.rotation.set(-thigh, 0, legs[i].s * splay); legs[i].sh.rotation.x = knee; } };
    return rig;
}
const rig0 = i => i ? 1 : -1;

/* ---------- Particles ---------- */
export class Particles { // additive-free soft billboards or hard chips
    constructor(scene, n = 300, { soft = true, order = 5 } = {}) {
        this.n = n; this.i = 0; this.l = Array.from({ length: n }, () => ({ life: 0, max: 1, p: V(0, -99, 0), v: V(), s: 0, g: 0, d: 0, a: 0, c: [1, 1, 1], grow: 0 }));
        const g = this.g = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['col', 4], ['sz', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage)); this.px = { value: 800 };
        const m = this.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uPx: this.px }, vertexShader: 'attribute vec4 col; attribute vec2 sz; uniform float uPx; varying vec4 vC; varying float vS; void main() { vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(uPx * sz.x / max(-mv.z, 0.1), 400.0); vC = col; vS = sz.y; }',
            fragmentShader: `varying vec4 vC; varying float vS; uniform sampler2D tNoise; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; ${soft ? 'float a = smoothstep(1.0, 0.1, length(q) + (texture2D(tNoise, gl_PointCoord * 0.4 + vS).r - 0.5) * 0.9);' : 'float cs = cos(vS), sn = sin(vS); q = mat2(cs, -sn, sn, cs) * q; float a = step(abs(q.x), 0.85) * step(abs(q.y), 0.42);'} a *= vC.a; if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb * (0.75 + 0.35 * (1.0 - gl_PointCoord.y)), a); }` })); m.frustumCulled = false; m.renderOrder = order; scene.add(m);
    }
    emit(p, v, { size = .1, life = 1, gravity = 0, drag = 0, alpha = 1, color = [1, 1, 1], grow = 0, floor = -99 } = {}) { const d = this.l[this.i++ % this.n]; d.p.copy(p); d.v.copy(v); Object.assign(d, { s: size, life, max: life, g: gravity, d: drag, a: alpha, c: color, grow, floor }); }
    update(dt) { const { position: P, col: C, sz: S } = this.g.attributes; this.l.forEach((d, i) => { if (d.life > 0) { d.life -= dt; d.v.y -= d.g * dt; if (d.d) d.v.multiplyScalar(Math.exp(-d.d * dt)); d.p.addScaledVector(d.v, dt); if (d.p.y < d.floor) { d.p.y = d.floor; d.v.set(d.v.x * .4, Math.abs(d.v.y) * .25, d.v.z * .4); } } const t = 1 - clamp(d.life / d.max, 0, 1); P.setXYZ(i, d.p.x, d.p.y, d.p.z); C.setXYZW(i, ...d.c, d.life > 0 ? d.a * Math.min(1, (1 - t) * 2.5) : 0); S.setXY(i, d.s * (1 + d.grow * t), i * 1.37 + (d.g ? t * 9 : 0)); }); P.needsUpdate = C.needsUpdate = S.needsUpdate = true; }
}

/* ---------- Stage: renderer, sky, light, post ---------- */
class Post {
    constructor(r, msaa) {
        this.r = r; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
        const o = { type: THREE.HalfFloatType, depthBuffer: false }, rt = () => new THREE.WebGLRenderTarget(4, 4, o); this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: msaa }); this.mips = Array.from({ length: 5 }, rt); this.ups = Array.from({ length: 4 }, rt);
        const mk = (u, fs) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 vUv;\n' + fs, depthTest: false, depthWrite: false, toneMapped: false });
        this.down = mk({ t: null, px: new THREE.Vector2(), first: 0 }, 'uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 o) { vec3 c = min(texture2D(t, vUv + o * px).rgb, vec3(20.0)); if (first > 0.5) c *= smoothstep(0.95, 2.0, max(c.r, max(c.g, c.b))); return c; } void main() { gl_FragColor = vec4(s(vec2(0.0)) * 0.25 + (s(vec2(1.0)) + s(vec2(-1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0))) * 0.125 + (s(vec2(2.0, 0.0)) + s(vec2(-2.0, 0.0)) + s(vec2(0.0, 2.0)) + s(vec2(0.0, -2.0))) * 0.0625, 1.0); }');
        this.up = mk({ t: null, b: null, px: new THREE.Vector2() }, 'uniform sampler2D t, b; uniform vec2 px; vec3 s(float x, float y) { return texture2D(t, vUv + vec2(x, y) * px).rgb; } void main() { vec3 c = s(0.0, 0.0) * 4.0 + (s(1.0, 0.0) + s(-1.0, 0.0) + s(0.0, 1.0) + s(0.0, -1.0)) * 2.0 + s(1.0, 1.0) + s(-1.0, 1.0) + s(1.0, -1.0) + s(-1.0, -1.0); gl_FragColor = vec4(c / 16.0 * 0.85 + texture2D(b, vUv).rgb, 1.0); }');
        this.out = mk({ t: null, b: null, m: null, sun: V(), time: 0, aspect: 1, expo: 1.5, flash: V(), warm: 1 }, `uniform sampler2D t, b, m; uniform vec3 sun, flash; uniform float time, aspect, expo, warm;
            vec3 aces(vec3 v) { v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v; v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081); return mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * v; }
            void main() { vec3 c = texture2D(t, vUv).rgb + texture2D(b, vUv).rgb * 0.09;
                if (sun.z > 0.0) { vec2 d = (sun.xy - vUv) / 20.0, p = vUv + d * fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5); vec3 g = vec3(0.0); float w = 1.0; for (int i = 0; i < 20; i++) { g += texture2D(m, p).rgb * w; w *= 0.94; p += d; } c += g * vec3(1.0, 0.82, 0.6) * 0.012 * sun.z; }
                c = aces(c * expo); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(c, c * c * (3.0 - 2.0 * c), 0.14); c = mix(vec3(l), c, 1.13); c *= mix(vec3(1.0), mix(vec3(0.96, 1.0, 1.05), vec3(1.05, 1.0, 0.95), smoothstep(0.08, 0.7, l)), warm);
                vec2 q = vUv - 0.5; q.x *= mix(1.0, aspect, 0.4); c *= 1.0 - smoothstep(0.34, 1.05, length(q)) * 0.38; c += flash * smoothstep(0.15, 0.75, length(q)); c = clamp(c, 0.0, 1.0);
                c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); gl_FragColor = vec4(c + (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.013, 1.0); }`);
    }
    size(w, h) { this.main.setSize(w, h); let a = w, b = h; for (let i = 0; i < 5; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips[i].setSize(a, b); this.ups[i]?.setSize(a, b); } this.out.uniforms.aspect.value = w / h; }
    pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
    render(scene, cam, sunDir) {
        const r = this.r, D = this.down.uniforms, P = this.up.uniforms, u = this.out.uniforms; r.setRenderTarget(this.main); r.render(scene, cam);
        let src = this.main; this.mips.forEach((m, i) => { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.first.value = i ? 0 : 1; this.pass(this.down, m); src = m; });
        for (let i = 3; i >= 0; i--) { P.t.value = src.texture; P.b.value = this.mips[i].texture; P.px.value.set(1 / src.width, 1 / src.height); this.pass(this.up, this.ups[i]); src = this.ups[i]; }
        const s = sunDir.clone().multiplyScalar(500).add(cam.position).project(cam), f = sunDir.dot(cam.getWorldDirection(V())); u.sun.value.set(s.x * .5 + .5, s.y * .5 + .5, f > 0 ? 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(s.x), Math.abs(s.y)), .9, 1.8) : 0); u.t.value = this.main.texture; u.b.value = this.ups[0].texture; u.m.value = this.mips[1].texture; u.time.value = U.uTime.value % 10; this.pass(this.out, null);
    }
}
export class Stage {
    constructor() {
        const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.domElement.className = 'view'; document.body.prepend(r.domElement);
        const hdr = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'); if (hdr) this.post = new Post(r, TOUCH ? 2 : 4); else { r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.2; }
        this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(45, 1, .1, 600); this.res = adaptiveResolution(r, Math.min(devicePixelRatio || 1, TOUCH ? 1.5 : 1.75), .75); U.tNoise.value ||= makeNoise(); this.shake = 0; this.particles = [];
        this.skyU = { zen: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: V() }, cloud: { value: .5 }, disk: { value: 1 }, ...U };
        this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: this.skyU, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww; }',
            fragmentShader: `varying vec3 vD; uniform vec3 zen, hor, sunC, sunD; uniform float cloud, disk, uTime; uniform sampler2D tNoise; float dn(vec2 p) { return texture2D(tNoise, p).r * 0.62 + texture2D(tNoise, p * 3.1 + 0.37).r * 0.27 + texture2D(tNoise, p * 9.7).r * 0.11; }
            void main() { vec3 d = normalize(vD); float h = max(d.y, 0.0), s = max(dot(d, sunD), 0.0); vec3 c = mix(hor, zen, pow(h, 0.55)); c = mix(c, sunC, pow(1.0 - h, 5.0) * 0.45 * pow(s, 3.0)); c += sunC * (0.22 * pow(s, 9.0) + 0.4 * pow(s, 90.0) + disk * 22.0 * smoothstep(0.9993, 0.9997, s));
                if (d.y > 0.01) { vec2 p = d.xz / (d.y + 0.13) * 0.09 + vec2(uTime * 0.0006, 0.0); float n = dn(p), cv = smoothstep(0.76 - cloud * 0.3, 0.92 - cloud * 0.28, n), sh = clamp((dn(p + sunD.xz * 0.015) - n) * 5.0 + 0.4, 0.0, 1.0); c = mix(c, mix(mix(vec3(1.0), sunC, 0.35) * 1.05, zen * 0.55 + hor * 0.35, sh * (0.3 + 0.6 * cv)), cv * 0.9 * smoothstep(0.01, 0.2, d.y)); } gl_FragColor = vec4(c, 1.0); }` })); this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.scene.add(this.sky);
        this.sun = new THREE.DirectionalLight(); this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(TOUCH ? 1024 : 2048); this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .03; this.sun.shadow.radius = 3; this.scene.add(this.sun, this.sun.target); this.pmrem = new THREE.PMREMGenerator(r);
        addEventListener('resize', () => this.resize());
    }
    mood({ zenith, horizon, sunColor, sunDir, sunPower = 4, cloud = .5, fog = .012, env = .8, exposure = 1.5, ground = 0x3a4022, shadow = 16, center = V(), warm = 1 }) {
        const S = this.skyU; S.zen.value.set(zenith); S.hor.value.set(horizon); S.sunC.value.set(sunColor); S.sunD.value.copy(sunDir).normalize(); S.cloud.value = cloud; this.scene.fog = new THREE.FogExp2(S.hor.value.clone().lerp(S.zen.value, .12), fog);
        this.sun.color.set(sunColor); this.sun.intensity = sunPower; this.sun.target.position.copy(center); this.sun.position.copy(S.sunD.value).multiplyScalar(60).add(center); Object.assign(this.sun.shadow.camera, { left: -shadow, right: shadow, top: shadow, bottom: -shadow, near: 1, far: 140 }); this.sun.shadow.camera.updateProjectionMatrix();
        const es = new THREE.Scene(), g = new THREE.Mesh(new THREE.CircleGeometry(60, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: ground })); g.position.y = -2; S.disk.value = 0; es.add(this.sky, g); this.envRT?.dispose(); this.envRT = this.pmrem.fromScene(es, .02, .1, 100); S.disk.value = 1; this.scene.add(this.sky); this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = env; if (this.post) { this.post.out.uniforms.expo.value = exposure; this.post.out.uniforms.warm.value = warm; }
    }
    resize() { const w = innerWidth, h = innerHeight; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.renderer.setSize(w, h, false); const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.post?.size(s.x, s.y); this.px = s.y / (2 * Math.tan(this.camera.fov * Math.PI / 360)); this.particles.forEach(p => { p.px.value = this.px; }); this.onresize?.(); }
    flash(r, g, b) { this.post?.out.uniforms.flash.value.set(r, g, b); }
    frame(dt, active) { U.uTime.value += dt; if (this.res.sample(dt, active)) this.resize(); this.shake = damp(this.shake, 0, 9, dt); this.post?.out.uniforms.flash.value.multiplyScalar(Math.exp(-6 * dt)); this.particles.forEach(p => p.update(dt)); }
    render() { const c = this.camera, s = this.shake, t = U.uTime.value; const ox = Math.sin(t * 71) * s, oy = Math.cos(t * 83) * s; c.position.x += ox; c.position.y += oy; if (this.post) this.post.render(this.scene, c, this.skyU.sunD.value); else this.renderer.render(this.scene, c); c.position.x -= ox; c.position.y -= oy; }
}
export function disposeTree(o) { o.traverse(m => { m.geometry?.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => { if (x && x !== paint) x.dispose(); }); }); }

/* ---------- Audio ---------- */
export class Audio {
    constructor(saved) { this.saved = saved; this.on = saved.get('sound') !== 'off'; }
    start() {
        if (this.ctx) { this.ctx.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = this.ctx = new AC(); this.out = c.createGain(); this.out.gain.value = this.on ? .6 : 0; const cmp = c.createDynamicsCompressor(); this.out.connect(cmp).connect(c.destination);
        this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.crowdG = this.loop('bandpass', 850, .6, .012); this.breeze = this.loop('lowpass', 420, .5, .02);
    }
    loop(type, f, q, v) { const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = v; s.connect(b).connect(g).connect(this.out); s.start(0, Math.random()); return { g: g.gain, f: b.frequency }; }
    level(node, v, f) { if (!node) return; const t = this.ctx.currentTime; node.g.setTargetAtTime(v, t, .15); if (f) node.f.setTargetAtTime(f, t, .15); }
    noise(type, f, dur, vol, q = 1, f2 = f) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(b).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + dur); }
    tone(f, dur, vol, type = 'sine', f2 = f, delay = 0) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + .02); }
    chop(k = 1, pitch = 1) { const r = (.94 + Math.random() * .12) * pitch; this.tone(190 * r, .11, .5 * k, 'triangle', 75 * r); this.noise('bandpass', 1900 * r, .06, .7 * k, .8); this.noise('lowpass', 520, .13, .5 * k); }
    crack() { this.noise('highpass', 1200, .12, .6); this.tone(130, .3, .5, 'square', 45); this.noise('lowpass', 700, .3, .6); }
    splash(k = 1) { this.noise('bandpass', 700, .9 * k + .2, .8 * k, .5, 2600); this.noise('lowpass', 300, .45, .8 * k); }
    cheer(k = 1) { if (!this.ctx) return; this.noise('bandpass', 700, 1.8, .22 * k, .7, 1300); this.noise('bandpass', 1500, 1.4, .10 * k, 1.2, 1900); for (let i = 0; i < 5 * k; i++) this.tone(500 + Math.random() * 500, .35, .02, 'sawtooth', 900 + Math.random() * 500, Math.random() * .6); }
    notes(a, gap = .1, type = 'triangle', vol = .2) { a.forEach((f, i) => this.tone(f, .3, vol, type, f, i * gap)); }
    toggle() { this.on = !this.on; this.saved.set('sound', this.on ? 'on' : 'off'); if (this.out) this.out.gain.setTargetAtTime(this.on ? .6 : 0, this.ctx.currentTime, .03); return this.on; }
    pause(p) { this.ctx?.[p ? 'suspend' : 'resume'](); }
}
