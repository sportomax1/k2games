// Football player: one skinned mesh per athlete, modelled in code (pads, helmet, facemask, numbers)
// and driven by a blended procedural animator. One draw call each.
import * as T from '../vendor/three-r170.module.min.js';
const { PI, sin, cos, abs, max, min } = Math, clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, t) => a + (b - a) * t;

// ---------- skeleton (yards, facing +z, left is +x) ----------
const B = ['hips', 'spine', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thL', 'shL', 'ftL', 'thR', 'shR', 'ftR'];
const I = Object.fromEntries(B.map((n, i) => [n, i]));
const PARENT = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14];
const POS = [[0, .98, 0], [0, 1.1, 0], [0, 1.32, 0], [0, 1.64, .01], [.275, 1.53, 0], [.3, 1.24, 0], [.31, .98, 0], [-.275, 1.53, 0], [-.3, 1.24, 0], [-.31, .98, 0], [.115, .95, 0], [.125, .52, 0], [.13, .1, -.01], [-.115, .95, 0], [-.125, .52, 0], [-.13, .1, -.01]];
// region: [roughness, metalness]
const REG = { jersey: [.72, 0], pants: [.6, .03], helmet: [.16, .35], trim: [.6, 0], skin: [.55, 0], glove: [.5, 0], shoe: [.45, 0], sock: [.8, 0], mask: [.32, .55], dark: [.9, 0], white: [.55, 0], visor: [.06, .8], num: [.65, 0], stripe: [.18, .35], face: [.55, 0], band: [.7, 0] };
const RK = Object.keys(REG);

let base = null;
function build() {
  const P = [], N = [], IDX = [], SI = [], SW = [], RG = [], AO = [], UV = [];
  const push = (x, y, z, w, reg, ao = 1, u = -1, v = 0) => { P.push(x, y, z); const b = [0, 0, 0, 0], q = [0, 0, 0, 0]; w.slice(0, 4).forEach(([n, k], i) => { b[i] = I[n]; q[i] = k; }); SI.push(...b); SW.push(...q); RG.push(RK.indexOf(reg)); AO.push(ao); UV.push(u, v); return P.length / 3 - 1; };
  const parts = []; // [start,end) for normals
  // vertical loft: rings of superellipses
  function loft(rings, seg = 14, cap = 3) {
    const st = P.length / 3, i0 = IDX.length; let prev = null;
    rings.forEach((r) => { const ids = []; for (let i = 0; i < seg; i++) { const a = i / seg * PI * 2, e = r.e || 1, cx = cos(a), cz = sin(a), sx = Math.sign(cx) * abs(cx) ** e, sz = Math.sign(cz) * abs(cz) ** e; ids.push(push(r.x + sx * r.rx, r.y, (r.z || 0) + sz * (sz > 0 ? r.rf ?? r.rz : r.rz), r.w, r.c, (r.ao ?? 1))); } if (prev) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; IDX.push(prev[i], prev[j], ids[i], prev[j], ids[j], ids[i]); } prev = ids; r.ids = ids; });
    const capf = (r, top) => { const c = push(r.x, r.y, r.z || 0, r.w, r.c, r.ao ?? 1); for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; top ? IDX.push(r.ids[i], r.ids[j], c) : IDX.push(r.ids[j], r.ids[i], c); } };
    if (cap & 1) capf(rings[0], rings[0].y > rings.at(-1).y ? true : false); if (cap & 2) capf(rings.at(-1), rings.at(-1).y > rings[0].y);
    // wind consistently: rings must run bottom to top
    if (rings[0].y > rings.at(-1).y) for (let k = i0; k < IDX.length; k += 3) { const t = IDX[k]; IDX[k] = IDX[k + 1]; IDX[k + 1] = t; }
    // triangles above wind clockwise from outside for bottom-to-top; flip all
    parts.push([st, i0, IDX.length]);
  }
  function ball(x, y, z, rx, ry, rz, w, c, o = {}) {
    const st = P.length / 3, i0 = IDX.length, su = o.u || 14, sv = o.v || 10, g = [];
    for (let v = 0; v <= sv; v++) { const row = []; for (let u = 0; u < su; u++) { const th = v / sv * PI, ph = u / su * PI * 2, dx = sin(th) * cos(ph), dy = cos(th), dz = sin(th) * sin(ph); const cc = typeof c === 'function' ? c(dx, dy, dz) : c; const m = o.warp ? o.warp(dx, dy, dz) : 1; row.push(push(x + dx * rx * m, y + dy * ry * m, z + dz * rz * m, w, cc, o.ao ? o.ao(dx, dy, dz) : 1)); } g.push(row); }
    for (let v = 0; v < sv; v++) for (let u = 0; u < su; u++) { const n = (u + 1) % su, a = g[v][u], b = g[v][n], cc = g[v + 1][u], d = g[v + 1][n]; if (o.cut) { const q = [a, b, cc, d].reduce((s, k) => [s[0] + (P[k * 3] - x) / rx / 4, s[1] + (P[k * 3 + 1] - y) / ry / 4, s[2] + (P[k * 3 + 2] - z) / rz / 4], [0, 0, 0]); if (o.cut(...q)) continue; } if (o.inside) IDX.push(a, cc, b, b, cc, d); else IDX.push(a, b, cc, b, d, cc); }
    parts.push([st, i0, IDX.length]);
  }
  function tube(pts, r, w, c, seg = 5) {
    const st = P.length / 3, i0 = IDX.length; let prev = null; const V = pts.map(p => new T.Vector3(...p)), up = new T.Vector3(0, 1, .02);
    V.forEach((p, k) => { const t = V[min(k + 1, V.length - 1)].clone().sub(V[max(k - 1, 0)]).normalize(), a = new T.Vector3().crossVectors(abs(t.y) > .8 ? new T.Vector3(1, 0, 0) : up, t).normalize(), b = new T.Vector3().crossVectors(t, a), ids = []; for (let i = 0; i < seg; i++) { const q = i / seg * PI * 2; ids.push(push(p.x + (a.x * cos(q) + b.x * sin(q)) * r, p.y + (a.y * cos(q) + b.y * sin(q)) * r, p.z + (a.z * cos(q) + b.z * sin(q)) * r, w, c)); } if (prev) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; IDX.push(prev[i], prev[j], ids[i], prev[j], ids[j], ids[i]); } prev = ids; });
    parts.push([st, i0, IDX.length]);
  }
  const H = [['hips', 1]], S = [['spine', 1]], C = [['chest', 1]], HS = [['hips', .5], ['spine', .5]], SC = [['spine', .5], ['chest', .5]];
  // torso and hips
  loft([{ x: 0, y: .885, rx: .12, rz: .08, w: H, c: 'pants', ao: .6 }, { x: 0, y: .92, rx: .2, rz: .135, w: H, c: 'pants', ao: .85 }, { x: 0, y: 1, rx: .2, rz: .165, rf: .14, w: H, c: 'pants' }, { x: 0, y: 1.085, rx: .185, rz: .14, w: HS, c: 'pants' }, { x: 0, y: 1.09, rx: .19, rz: .145, w: HS, c: 'dark' }, { x: 0, y: 1.12, rx: .19, rz: .145, w: HS, c: 'dark' }], 16);
  loft([{ x: 0, y: 1.115, rx: .195, rz: .15, w: HS, c: 'jersey', ao: .8 }, { x: 0, y: 1.17, rx: .19, rz: .145, w: S, c: 'jersey', ao: .85 }, { x: 0, y: 1.26, rx: .205, rz: .152, w: SC, c: 'jersey', ao: .85 }, { x: 0, y: 1.36, rx: .235, rz: .17, w: C, c: 'jersey', ao: .85 }, { x: 0, y: 1.43, rx: .26, rz: .185, w: C, c: 'jersey' }, { x: 0, y: 1.52, rx: .285, rz: .19, w: C, c: 'jersey', e: .85 }, { x: 0, y: 1.59, rx: .265, rz: .165, w: C, c: 'jersey', e: .85 }, { x: 0, y: 1.625, rx: .15, rz: .125, w: C, c: 'jersey' }, { x: 0, y: 1.635, rx: .105, rz: .1, w: C, c: 'trim' }, { x: 0, y: 1.63, rx: .085, rz: .085, w: C, c: 'dark' }], 20);
  loft([{ x: 0, y: 1.56, rx: .075, rz: .075, w: C, c: 'skin', ao: .5 }, { x: 0, y: 1.7, rx: .07, rz: .075, w: [['head', 1]], c: 'skin', ao: .6 }], 10);
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R', A = [['arm' + L, 1]], F = [['fore' + L, 1]], AF = [['arm' + L, .5], ['fore' + L, .5]], HD = [['hand' + L, 1]], FH = [['fore' + L, .5], ['hand' + L, .5]], TH = [['th' + L, 1]], SH = [['sh' + L, 1]], TS = [['th' + L, .5], ['sh' + L, .5]], FT = [['ft' + L, 1]], SF = [['sh' + L, .5], ['ft' + L, .5]];
    // shoulder pad cap: half chest, half arm so it rides up with the arm
    ball(s * .25, 1.545, 0, .142, .082, .15, [['chest', .55], ['arm' + L, .45]], (x, y) => 'jersey', { u: 14, v: 9 });
    const ax = y => s * lerp(.285, .3, (1.53 - y) / .29);
    loft([{ x: ax(1.28), y: 1.3, rx: .062, rz: .066, w: A, c: 'jersey', ao: .6 }, { x: ax(1.3), y: 1.32, rx: .086, rz: .092, w: A, c: 'trim' }, { x: ax(1.34), y: 1.345, rx: .09, rz: .096, w: A, c: 'trim' }, { x: ax(1.36), y: 1.35, rx: .092, rz: .098, w: A, c: 'jersey' }, { x: ax(1.45), y: 1.45, rx: .1, rz: .11, w: A, c: 'jersey' }, { x: ax(1.5), y: 1.54, rx: .07, rz: .09, w: A, c: 'jersey' }], 12);
    loft([{ x: s * .312, y: .985, rx: .038, rz: .042, w: FH, c: 'skin' }, { x: s * .31, y: 1.03, rx: .044, rz: .046, w: F, c: 'band' }, { x: s * .31, y: 1.075, rx: .05, rz: .052, w: F, c: 'band' }, { x: s * .308, y: 1.08, rx: .052, rz: .055, w: F, c: 'skin' }, { x: s * .305, y: 1.16, rx: .062, rz: .064, w: F, c: 'skin' }, { x: s * .3, y: 1.24, rx: .055, rz: .058, w: AF, c: 'skin' }, { x: s * .298, y: 1.3, rx: .067, rz: .072, w: A, c: 'skin', ao: .8 }, { x: s * .295, y: 1.37, rx: .068, rz: .072, w: A, c: 'skin', ao: .6 }], 12);
    ball(s * .315, .925, .005, .034, .062, .052, HD, 'glove', { u: 10, v: 7 }); ball(s * .3, .945, .052, .02, .04, .022, HD, 'glove', { u: 8, v: 5 }); ball(s * .312, .865, .018, .028, .042, .046, HD, 'glove', { u: 8, v: 6 });
    // legs
    loft([{ x: s * .125, y: .455, rx: .07, rz: .075, w: SH, c: 'pants', ao: .7 }, { x: s * .125, y: .475, rx: .083, rz: .088, w: SH, c: 'pants' }, { x: s * .125, y: .54, rx: .088, rz: .09, rf: .1, w: TS, c: 'pants' }, { x: s * .122, y: .62, rx: .1, rz: .108, w: TH, c: 'pants' }, { x: s * .118, y: .75, rx: .122, rz: .13, rf: .138, w: TH, c: 'pants' }, { x: s * .112, y: .87, rx: .13, rz: .145, w: TH, c: 'pants' }, { x: s * .1, y: .97, rx: .115, rz: .14, w: [['th' + L, .5], ['hips', .5]], c: 'pants' }], 14);
    loft([{ x: s * .238, y: .56, rx: .012, rz: .022, w: TS, c: 'trim' }, { x: s * .247, y: .75, rx: .012, rz: .026, w: TH, c: 'trim' }, { x: s * .245, y: .88, rx: .012, rz: .026, w: TH, c: 'trim' }, { x: s * .222, y: .98, rx: .01, rz: .024, w: [['th' + L, .5], ['hips', .5]], c: 'trim' }], 6);
    loft([{ x: s * .13, y: .09, rx: .046, rz: .052, w: SF, c: 'sock' }, { x: s * .13, y: .17, rx: .044, rz: .05, w: SH, c: 'sock' }, { x: s * .128, y: .25, rx: .056, rz: .066, w: SH, c: 'sock' }, { x: s * .127, y: .29, rx: .062, rz: .074, w: SH, c: 'trim' }, { x: s * .127, y: .34, rx: .067, rz: .079, w: SH, c: 'trim' }, { x: s * .126, y: .345, rx: .067, rz: .08, w: SH, c: 'sock' }, { x: s * .125, y: .42, rx: .064, rz: .07, w: SH, c: 'sock' }, { x: s * .125, y: .5, rx: .06, rz: .062, w: SH, c: 'sock' }], 12);
    ball(s * .132, .062, .05, .056, .056, .148, FT, (x, y, z) => y < -.55 ? 'white' : 'shoe', { u: 14, v: 8, warp: (x, y, z) => y < -.7 ? .92 : 1 }); ball(s * .13, .1, -.02, .054, .062, .07, FT, 'shoe', { u: 10, v: 6 });
  }
  // head
  const HB = [['head', 1]], hy = 1.79;
  ball(0, hy - .02, .03, .092, .125, .105, HB, 'face', { u: 14, v: 10 }); ball(0, hy - .03, .137, .014, .022, .018, HB, 'face', { u: 6, v: 5 });
  for (const s of [1, -1]) { ball(s * .035, hy + .005, .123, .017, .009, .01, HB, 'white', { u: 8, v: 5 }); ball(s * .035, hy + .005, .131, .007, .008, .005, HB, 'dark', { u: 6, v: 4 }); }
  const open = (x, y, z) => z > .42 && y < .3 && y > -.95 && abs(x) < .66;
  const shell = (x, y, z) => abs(x) < .1 && y > -.1 ? 'stripe' : x * x > .74 && Math.hypot(y - .12, z + .05) < .42 ? 'stripe' : 'helmet', wp = (x, y, z) => y < -.45 ? .97 : 1 + max(0, -z) * .04;
  ball(0, hy + .015, .005, .148, .165, .172, HB, shell, { u: 40, v: 26, cut: (x, y, z) => open(x, y, z) || y < -.72, warp: wp });
  ball(0, hy + .015, .005, .138, .155, .162, HB, 'dark', { u: 20, v: 14, inside: true, cut: (x, y, z) => open(x, y, z) || y < -.76 });
  const bar = (y, z, x, n = 9, dz = 0) => { const p = []; for (let i = 0; i < n; i++) { const t = i / (n - 1) * 2 - 1; p.push([t * x, y + abs(t) * .012, z - (t * t) * (z - .085) + dz]); } return p; };
  tube(bar(hy - .045, .218, .134), .0085, HB, 'mask'); tube(bar(hy - .088, .222, .128), .0085, HB, 'mask'); tube(bar(hy - .13, .205, .11), .0085, HB, 'mask');
  for (const s of [1, -1]) { tube([[s * .045, hy - .04, .206], [s * .043, hy - .09, .212], [s * .036, hy - .132, .195]], .008, HB, 'mask'); tube([[s * .134, hy - .035, .085], [s * .132, hy - .09, .1], [s * .11, hy - .13, .09]], .009, HB, 'mask'); tube([[s * .118, hy - .1, .08], [s * .06, hy - .15, .11], [0, hy - .155, .125]], .011, HB, 'white'); }
  const visorStart = IDX.length; ball(0, hy + .015, .008, .14, .157, .166, HB, 'visor', { u: 40, v: 30, cut: (x, y, z) => !(z > .4 && y < .33 && y > -.24 && abs(x) < .7) }); const visorEnd = IDX.length;
  // number patches hug the jersey
  const nums = [];
  const patch = (back, y0, y1, half, which) => { const st = P.length / 3, i0 = IDX.length, n = 5, m = 4, g = []; for (let j = 0; j <= m; j++) { const row = [], y = lerp(y0, y1, j / m), k = clamp((y - 1.17) / .3, 0, 1), rx = lerp(.19, .272, k) + .006, rz = lerp(.146, .187, k) + .0065; for (let i = 0; i <= n; i++) { const t = which === 0 ? i / n - 1 : i / n, xx = t * half, a = Math.asin(clamp(xx / rx, -1, 1)); row.push(push((back ? -1 : 1) * xx, y, (back ? -1 : 1) * cos(a) * rz, y < 1.24 ? SC : C, 'num', 1, i / n, j / m)); } g.push(row); } nums.push({ st, end: P.length / 3, which }); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) IDX.push(g[j][i], g[j][i + 1], g[j + 1][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]); parts.push([st, i0, IDX.length, back ? -1 : 1]); };
  patch(0, 1.2, 1.46, .155, 0); patch(0, 1.2, 1.46, .155, 1); patch(1, 1.19, 1.5, .175, 0); patch(1, 1.19, 1.5, .175, 1);
  // make every part face outwards, then smooth normals
  const v3 = k => new T.Vector3(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]);
  N.length = P.length; N.fill(0);
  for (const [st, a, b, nz] of parts) {
    const e = parts[parts.findIndex(p => p[0] === st) + 1]?.[0] ?? P.length / 3, c = new T.Vector3(); for (let k = st; k < e; k++) c.add(v3(k)); c.divideScalar(e - st);
    let vote = 0; const nn = []; for (let k = a; k < b; k += 3) { const p = v3(IDX[k]), q = v3(IDX[k + 1]), r = v3(IDX[k + 2]), n = q.clone().sub(p).cross(r.clone().sub(p)), m = p.add(q).add(r).divideScalar(3); if (nz) vote += n.z * nz; else { const d = m.sub(c); d.y *= .15; vote += n.dot(d); } nn.push(n); }
    const inside = RG[st] === RK.indexOf('dark') && abs(c.y - hy) < .05 && e - st > 200, f = (vote < 0) !== inside ? -1 : 1;
    for (let k = a, i = 0; k < b; k += 3, i++) { if (f < 0) { const t = IDX[k]; IDX[k] = IDX[k + 1]; IDX[k + 1] = t; } for (let j = 0; j < 3; j++) { const id = IDX[k + j] * 3; N[id] += nn[i].x * f; N[id + 1] += nn[i].y * f; N[id + 2] += nn[i].z * f; } }
  }
  for (let k = 0; k < N.length; k += 3) { const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; }
  base = { P: new T.Float32BufferAttribute(P, 3), N: new T.Float32BufferAttribute(N, 3), SI: new T.Uint16BufferAttribute(SI, 4), SW: new T.Float32BufferAttribute(SW, 4), IDX, visor: [visorStart, visorEnd], RG, AO, UV, nums, n: P.length / 3 };
  const surf = new Float32Array(base.n * 2); RG.forEach((r, i) => { surf[i * 2] = REG[RK[r]][0]; surf[i * 2 + 1] = REG[RK[r]][1]; }); base.surf = new T.BufferAttribute(surf, 2);
}
export const SKIN = ['#6b4331', '#8d5b3f', '#c68f69', '#4b2f25', '#e0b08c', '#a8714d'];

let digits = null;
function atlas() { const c = document.createElement('canvas'); c.width = 1408; c.height = 192; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1408, 192); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 190px "Arial Black",Impact,"Helvetica Neue",Arial,sans-serif'; for (let i = 0; i < 10; i++) { g.save(); g.translate(i * 128 + 64, 104); const w = g.measureText(i).width; g.scale(112 / w, 1); g.fillText(i, 0, 0); g.restore(); } g.fillRect(1280, 0, 128, 192); const t = new T.CanvasTexture(c); t.anisotropy = 4; return t; }
export function athleteMaterial() {
  digits ||= atlas();
  const m = new T.MeshStandardMaterial({ vertexColors: true }); m.userData.u = { uDigits: { value: digits }, uRim: { value: new T.Color('#9fc4ff') }, uRimK: { value: .35 }, uWet: { value: 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.userData.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSurf;attribute vec2 aDig;varying vec2 vSurf;varying vec2 vDig;varying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf=aSurf;vDig=aDig;vObj=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSurf;varying vec2 vDig;varying vec3 vObj;uniform sampler2D uDigits;uniform vec3 uRim;uniform float uRimK,uWet;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if(vDig.x>=0.){ if(texture2D(uDigits,vDig).r<.5) discard; }
        float cloth=step(.58,vSurf.x); float fold=sin(vObj.y*46.+sin(vObj.x*17.+vObj.z*11.)*2.2)*sin(vObj.x*21.-vObj.y*9.);
        diffuseColor.rgb*=1.+cloth*(fold*.055+(fract(sin(dot(floor(vObj.xy*260.),vec2(12.9,78.2)))*43758.5)-.5)*.05);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vSurf.x-uWet*.28,.05,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vSurf.y;')
      .replace('#include <opaque_fragment>', 'float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.)*(.35+.65*saturate(normal.y+.35));outgoingLight+=uRim*rim*uRimK;\n#include <opaque_fragment>');
  };
  return m;
}

const lum = c => .2126 * c.r + .7152 * c.g + .0722 * c.b;
export function kit(team, away) { // colours for one uniform
  const c = new T.Color(team.color), a = new T.Color(team.accent), white = new T.Color('#eef0ec'), sat = c.clone().offsetHSL(0, .14, -.03);
  const j = away ? white : sat, num = away ? sat : white; let trim = a.clone().offsetHSL(0, .1, 0); if (Math.abs(lum(trim) - lum(j)) < .06) trim = away ? sat.clone() : white.clone();
  return { jersey: j, pants: away ? sat.clone().multiplyScalar(.9) : new T.Color(lum(sat) > .2 ? '#e8e9e4' : '#dfe1dc'), helmet: sat, trim, glove: away ? sat : trim, shoe: new T.Color('#1b1e22'), sock: away ? white : sat, mask: new T.Color(lum(a) > .45 ? '#d5d9dc' : '#3b4148'), dark: new T.Color('#111418'), white, visor: new T.Color('#14202c'), num, stripe: trim, band: white };
}

export class Athlete {
  constructor(p, k, mat, o = {}) {
    if (!base) build();
    this.p = p; const inf = p.info, g = this.geo = new T.BufferGeometry(); g.setAttribute('position', base.P); g.setAttribute('normal', base.N); g.setAttribute('skinIndex', base.SI); g.setAttribute('skinWeight', base.SW); g.setAttribute('aSurf', base.surf);
    const visor = (inf.id * 7 + p.side * 3 + inf.num) % 3 === 0; g.setIndex(visor ? base.IDX : base.IDX.slice(0, base.visor[0]).concat(base.IDX.slice(base.visor[1])));
    const col = new Float32Array(base.n * 3), sk = new T.Color(SKIN[inf.skin % SKIN.length]), sleeves = (inf.id + inf.num) % 4 === 0;
    const cs = RK.map(r => r === 'skin' ? sleeves ? k.dark : sk : r === 'face' ? sk : r === 'band' ? sleeves ? k.dark : k.band : k[r] || k.white);
    for (let i = 0; i < base.n; i++) { const c = cs[base.RG[i]], a = base.AO[i]; col[i * 3] = c.r * a; col[i * 3 + 1] = c.g * a; col[i * 3 + 2] = c.b * a; } g.setAttribute('color', new T.BufferAttribute(col, 3));
    const uv = new Float32Array(base.UV), d = String(inf.num).padStart(2, '0'); for (const q of base.nums) { const n = +d[q.which]; for (let i = q.st; i < q.end; i++) { uv[i * 2] = (n + .03 + uv[i * 2] * .94) / 11; uv[i * 2 + 1] = .02 + uv[i * 2 + 1] * .96; } } g.setAttribute('aDig', new T.BufferAttribute(uv, 2));
    const bones = B.map(() => new T.Bone()); PARENT.forEach((pa, i) => { const q = pa < 0 ? [0, 0, 0] : POS[pa]; bones[i].position.set(POS[i][0] - q[0], POS[i][1] - q[1], POS[i][2] - q[2]); if (pa >= 0) bones[pa].add(bones[i]); });
    const m = this.mesh = new T.SkinnedMesh(g, mat); m.add(bones[0]); m.updateMatrixWorld(true); m.bind(new T.Skeleton(bones)); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    const big = { OL: 1.09, DL: 1.1, LB: 1.05, TE: 1.06, QB: 1.02, RB: .98, WR: .99, CB: .97, S: 1 }[inf.role], wide = { OL: 1.2, DL: 1.19, LB: 1.08, TE: 1.07, RB: 1.05 }[inf.role] || 1; this.sc = 1.12 * big; m.scale.set(this.sc * wide, this.sc, this.sc * wide);
    this.b = Object.fromEntries(B.map((n, i) => [n, bones[i]])); this.bones = bones; this.cur = new Float32Array(48); this.tgt = new Float32Array(48); this.hy = 0; this.phase = Math.random() * 6; this.seed = Math.random(); this.lean = 0; this.pv = [0, 0]; this.face = p.face; this.ov = null;
  }
  dispose() { this.mesh.skeleton.dispose(); this.geo.dispose(); this.mesh.removeFromParent(); }
  // rec: snapshot for replays
  write(a, o) { const m = this.mesh; a[o++] = m.visible ? 1 : 0; a[o++] = m.position.x; a[o++] = m.position.z; a[o++] = m.rotation.y; a[o++] = this.b.hips.position.y; a.set(this.cur, o); }
  read(a, c, t, o) { const m = this.mesh, L = i => lerp(a[o + i], c[o + i], t); m.visible = !!a[o]; m.position.set(L(1), 0, L(2)); m.rotation.y = a[o + 3] + Math.atan2(sin(c[o + 3] - a[o + 3]), cos(c[o + 3] - a[o + 3])) * t; this.b.hips.position.y = L(4); for (let i = 0; i < 48; i++) this.cur[i] = L(5 + i); this.apply(); }
  apply() { const c = this.cur; for (let i = 0; i < 16; i++) this.bones[i].rotation.set(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]); }
  set(n, x = 0, y = 0, z = 0) { const i = I[n] * 3; this.tgt[i] = x; this.tgt[i + 1] = y; this.tgt[i + 2] = z; }

  update(dt, time, S) { // S: {carrier, live}
    const p = this.p, m = this.mesh, set = this.set.bind(this); this.tgt.fill(0);
    const sp = Math.hypot(p.vx, p.vz), fwd = p.vx * sin(p.face) + p.vz * cos(p.face), sd = p.vx * cos(p.face) - p.vz * sin(p.face);
    let df = Math.atan2(sin(p.face - this.face), cos(p.face - this.face)); this.face += df * min(1, dt * 16);
    const ax = (sp - this.pv[0]) / max(dt, .004); this.pv[0] = sp; this.lean = lerp(this.lean, clamp(ax * .012, -.25, .3), min(1, dt * 6)); this.bank = lerp(this.bank || 0, clamp(df * sp * .12, -.4, .4), min(1, dt * 7));
    const run = clamp(sp / 8.5, 0, 1.15), back = fwd < -.4 ? -1 : 1; this.phase += dt * back * (sp > .3 ? 4.2 + sp * 1.12 : 0); const f = this.phase, s = sin(f), c = cos(f), k = run;
    const q = p.ad > 0 ? clamp(p.at / p.ad, 0, 1) : 1, A = p.anim, has = S.carrier === p; let hy = 0, hx = 0, rate = 15, br = sin(time * 1.9 + this.seed * 9) * .02;
    // base: idle to sprint
    const run1 = sp > .35;
    if (run1) {
      const strafe = abs(sd) > abs(fwd) * 1.4 ? .55 : 1, am = (.35 + .62 * k) * strafe;
      hx = .06 + .2 * k + this.lean; hy = -.045 - .03 * k + abs(c) * .075 * k;
      set('hips', hx * .5, s * -.1 * k, this.bank); set('spine', hx * .5, s * .1 * k, 0); set('chest', .06, s * .22 * k, 0); set('head', -hx * .75, s * -.16 * k, -this.bank * .5);
      const leg = (n, ph) => { const a = sin(ph), b = cos(ph); set('th' + n, -a * am * 1.12 - .22 * k, 0, 0); set('sh' + n, .22 + max(0, b) * 1.75 * k + max(0, -a) * .35 * k, 0, 0); set('ft' + n, -.05 + max(0, -a) * .5 * k, 0, 0); };
      leg('L', f); leg('R', f + PI);
      set('armL', s * am * 1.05 - .1, 0, .16); set('foreL', -1.35 - max(0, -s) * .45, 0, 0); set('armR', -s * am * 1.05 - .1, 0, -.16); set('foreR', -1.35 - max(0, s) * .45, 0, 0);
    } else {
      hy = -.03 + br * .4; set('spine', .08 + br); set('head', -.06, sin(time * .5 + this.seed * 20) * .35); set('thL', -.12, 0, .1); set('shL', .2); set('ftL', -.08); set('thR', -.05, 0, -.1); set('shR', .12); set('ftR', -.07); set('armL', .05, 0, .14); set('foreL', -.35 + br); set('armR', .02, 0, -.14); set('foreR', -.3 - br);
      if (S.live) { hy = -.12; set('spine', .3); set('head', -.25); set('thL', -.5, 0, .16); set('shL', .8); set('ftL', -.3); set('thR', -.4, 0, -.16); set('shR', .7); set('ftR', -.3); set('armL', -.35, 0, .3); set('foreL', -.9); set('armR', -.35, 0, -.3); set('foreR', -.9); }
    }
    if (has && !['throw', 'handoff'].includes(A)) { // carrying
      if (S.passing) { set('armL', -.75, -.35, .05); set('foreL', -1.75, 0, -.3); set('armR', -.75, .35, -.1); set('foreR', -1.9, 0, .3); hy -= .03; set('head', -.1, sin(time * 2.3) * .4); } else { set('armR', -.05 - .12 * s * k, 0, -.08); set('foreR', -1.85, 0, .5); }
    }
    switch (A) {
      case 'stance': hy = -.46; set('hips', .95); set('spine', .25); set('chest', .12); set('head', -1.0); set('thL', -1.75, 0, .22); set('shL', 1.55); set('ftL', -.7); set('thR', -1.45, 0, -.22); set('shR', 1.75); set('ftR', -.85); set('armR', -1.32, 0, -.05); set('foreR', -.05); set('armL', -.75, 0, .2); set('foreL', -1.1); break;
      case 'under': if (p.home && Math.abs(p.z - S.los) < 2.2) { hy = -.17; set('hips', .3); set('spine', .35); set('head', -.5); set('thL', -.75, 0, .14); set('shL', .85); set('ftL', -.35); set('thR', -.75, 0, -.14); set('shR', .85); set('ftR', -.35); set('armL', -1.05, 0, -.28); set('foreL', -.5); set('armR', -1.05, 0, .28); set('foreR', -.5); } else { hy = -.1; set('spine', .25); set('head', -.2); set('thL', -.4, 0, .14); set('shL', .55); set('ftL', -.2); set('thR', -.4, 0, -.14); set('shR', .55); set('ftR', -.2); set('armL', -.75, 0, -.12); set('foreL', -1.15); set('armR', -.75, 0, .12); set('foreR', -1.15); } break;
      case 'ready': hy = -.2 + br; set('hips', .35); set('spine', .25); set('head', -.5); set('thL', -.95, 0, .2); set('shL', 1.15); set('ftL', -.45); set('thR', -.85, 0, -.2); set('shR', 1.1); set('ftR', -.45); set('armL', -.5, 0, .22); set('foreL', -.55); set('armR', -.5, 0, -.22); set('foreR', -.55); break;
      case 'split': hy = -.13; set('hips', .3); set('spine', .15); set('head', -.35, p.x < 0 ? .7 : -.7); set('thL', -.9); set('shL', .75); set('ftL', -.1); set('thR', .2); set('shR', .75); set('ftR', -.2); set('armL', .15, 0, .12); set('foreL', -.9); set('armR', -.3, 0, -.12); set('foreR', -1.1); break;
      case 'throw': { rate = 26; const w = q < .28 ? q / .28 : 1, r = clamp((q - .28) / .3, 0, 1), e = r * r * (3 - 2 * r), fl = clamp((q - .58) / .42, 0, 1); set('hips', .05, lerp(-.75 * w, .3, e)); set('spine', lerp(-.12, .25, e), lerp(-.25, .25, e)); set('chest', 0, lerp(-.35, .3, e)); set('head', 0, lerp(.9, -.5, e)); set('armR', lerp(-1.5, -2.2, e) + fl * 1.6, lerp(-.9, .3, e), lerp(-1.1, -.35, e) + fl * .3); set('foreR', lerp(-1.95, -.15, e)); set('armL', lerp(-1.35, .2, e), 0, .5); set('foreL', lerp(-.5, -1.5, e)); set('thL', -.5, .2, .1); set('shL', .35); set('thR', .38, 0, -.1); set('shR', .45); set('ftR', .35); break; }
      case 'handoff': set('spine', .3, -.5); set('armR', -1.2, 0, -.5); set('foreR', -.3); set('armL', -.7, 0, .1); set('foreL', -1.2); break;
      case 'catch': rate = 28; set('spine', -.02); set('armL', -1.75, 0, -.2); set('foreL', -.55); set('armR', -1.75, 0, .2); set('foreR', -.55); set('head', -.3); break;
      case 'jump': { rate = 24; const h = sin(PI * q); hy = h * .62; set('hips', -.05); set('spine', -.12); set('head', -.35); set('armL', -2.9, 0, -.08); set('foreL', -.2); set('armR', -2.9, 0, .08); set('foreR', -.2); set('thL', -.35); set('shL', .9); set('thR', .25); set('shR', .7); set('ftL', .5); set('ftR', .5); break; }
      case 'spin': m.rotation.y = 0; this.face = p.face; hy -= .06; set('spine', .3); set('armL', -.7, 0, -.1); set('foreL', -1.6); break;
      case 'juke': rate = 24; hy -= .14; set('hips', .2, 0, p.jd * -.42 * sin(PI * q)); set('spine', .2, 0, p.jd * .3 * sin(PI * q)); set(p.jd > 0 ? 'thR' : 'thL', -.3, 0, p.jd * -.65); set(p.jd > 0 ? 'shR' : 'shL', .35); break;
      case 'stiff': rate = 24; set('armL', -1.5, 0, .55); set('foreL', -.12); set('chest', .1, -.35); break;
      case 'hurdle': { rate = 24; hy = sin(PI * q) * .85; set('hips', .2); set('thL', -1.7); set('shL', .5); set('thR', -.7, 0, -.4); set('shR', 1.7); set('armL', -.6, 0, .7); break; }
      case 'dive': { rate = 20; const e = min(1, q * 2.6); hy = -.35 * e - .42 * clamp(q * 2 - .8, 0, 1) + sin(PI * q) * .28; set('hips', 1.38 * e); set('spine', .05); set('head', -.8); set('armL', -2.7, 0, .15); set('foreL', -.25); set('armR', has ? -2.4 : -2.7, 0, -.15); set('foreR', -.25); set('thL', .1); set('shL', .35); set('thR', .2); set('shR', .55); set('ftL', .8); set('ftR', .8); break; }
      case 'tackle': case 'lungeT': { rate = 22; const e = sin(PI * min(1, q * .75 + .1)); hy = -.24 * e; set('hips', .75 * e); set('spine', .25); set('head', -.75); set('armL', -1.35, -.1, .55); set('foreL', -.45); set('armR', -1.35, .1, -.55); set('foreR', -.45); set('thL', -.95); set('shL', .75); set('thR', .55); set('shR', .5); set('ftR', .6); break; }
      case 'wrap': { rate = 18; const e = clamp(p.at * 3.4, 0, 1); hy = -.74 * e; set('hips', 1.35 * e); set('spine', .1); set('head', -.55); set('armL', -1.6, 0, -.35); set('foreL', -.9); set('armR', -1.6, 0, .35); set('foreR', -.9); set('thL', .05, 0, .12); set('shL', .3 + sin(p.at * 9) * .15); set('thR', .15, 0, -.1); set('shR', .5); set('ftL', .7); set('ftR', .7); break; }
      case 'fall': { rate = 17; const e = clamp(p.at * 3, 0, 1), d = p.fallDir || 1, bo = max(0, sin(p.at * 9)) * max(0, .5 - p.at) * .5; hy = -.76 * e * e + bo + (p.at < .16 ? .1 : 0); set('hips', d * 1.5 * e, 0, (this.seed - .5) * .5 * e); set('spine', d * -.1, 0, (this.seed - .5) * .3); set('head', d > 0 ? -.5 : .35); set('armL', d > 0 ? -2.3 : -.4, 0, .75); set('foreL', -.8); if (!has) { set('armR', d > 0 ? -1.9 : -.3, 0, -.8); set('foreR', -.9); } set('thL', d > 0 ? .05 : -.55 * (1 - e * .4), 0, .22); set('shL', .55); set('thR', d > 0 ? .15 : -.25, 0, -.2); set('shR', .4); set('ftL', .6); set('ftR', .6); break; }
      case 'getup': hy = -.5 * (1 - q); set('hips', .9 * (1 - q)); set('spine', .5 * (1 - q)); set('thL', -1.6 * (1 - q)); set('shL', 1.7 * (1 - q)); set('thR', -.6 * (1 - q)); set('shR', 1.6 * (1 - q)); set('armL', -.7 * (1 - q)); set('armR', -.7 * (1 - q)); break;
      case 'stumble': hy = -.22; set('hips', .55, 0, sin(p.at * 14) * .25); set('spine', .35); set('armL', -.9, 0, 1.1); set('armR', -.4, 0, -1.2); break;
      case 'block': case 'engage': { const w = sin(time * 11 + this.seed * 9) * .1, st = f * .7; hy = -.19; set('hips', .38, w * .5); set('spine', .2); set('head', -.45); set('armL', -1.38 + w, 0, -.02); set('foreL', -.42 - w); set('armR', -1.38 - w, 0, .02); set('foreR', -.42 + w); set('thL', -.75 + sin(time * 9 + this.seed * 7) * .3, 0, .22); set('shL', .95); set('ftL', -.3); set('thR', -.15 - sin(time * 9 + this.seed * 7) * .3, 0, -.22); set('shR', .85); set('ftR', -.3); break; }
      case 'kick': { rate = 26; const e = clamp((q - .15) / .35, 0, 1), g = clamp((q - .5) / .5, 0, 1); set('hips', -.12); set('spine', .15); set('thR', lerp(.9, -1.75, e) + g * 1.4); set('shR', lerp(1.5, .05, e)); set('ftR', .5); set('thL', .05); set('shL', .2); set('armL', -.9, 0, 1.1); set('foreL', -.3); set('armR', .6, 0, -.5); break; }
      case 'celebrate': { const v = Math.floor(this.seed * 3), j = abs(sin(time * 6 + this.seed * 8)); hy = j * (v === 0 ? .32 : .1); set('spine', -.1); set('head', -.25); if (v === 1) { set('armL', -1.5, 0, 1.2); set('armR', -1.5, 0, -1.2); set('foreL', -1.7 + j * .4); set('foreR', -1.7 + j * .4); } else { set('armL', -2.8, 0, .35 + j * .2); set('armR', -2.8, 0, -.35 - j * .2); set('foreL', -.3); set('foreR', -.3); } set('thL', -.3 - j * .3); set('shL', .6 + j * .4); set('thR', -.1); set('shR', .5 + j * .3); break; }
      case 'flex': hy = -.08; set('spine', -.06, sin(time * 3) * .3); set('armL', -1.25, 0, 1.45); set('foreL', -2.1); set('armR', -1.25, 0, -1.45); set('foreR', -2.1); set('thL', -.3, 0, .3); set('shL', .4); set('thR', -.3, 0, -.3); set('shR', .4); break;
      case 'spike': { const e = clamp(p.at * 2 % 2.4, 0, 1); set('armR', lerp(-3, -.7, e), 0, -.2); set('foreR', -.3); set('spine', lerp(-.25, .45, e)); set('armL', -1, 0, .7); break; }
      case 'dejected': hy = -.05; set('spine', .5); set('head', .45); set('armL', -.5, 0, .35); set('foreL', -1.2, 0, -.4); set('armR', -.5, 0, -.35); set('foreR', -1.2, 0, .4); break;
    }
    if (this.fast) rate = 60; const u = 1 - Math.exp(-rate * dt), cu = this.cur, tg = this.tgt; for (let i = 0; i < 48; i++) cu[i] += (tg[i] - cu[i]) * u; this.hy += (hy - this.hy) * u; this.fast = false;
    this.b.hips.position.y = .98 + this.hy; m.position.set(p.x, 0, p.z); m.rotation.y = this.face + (A === 'spin' ? (p.jd || 1) * q * PI * 2 : 0); this.apply();
  }
  hand(out, side = 'R') { return this.b['hand' + side].getWorldPosition(out); }
}
export const REC = 53;
