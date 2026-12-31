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

let base = null, DET = 1;
export const setDetail = d => { DET = d; }; // mesh density: 1 desktop, lower on phones
function build() {
  const P = [], N = [], IDX = [], SI = [], SW = [], RG = [], AO = [], UV = [];
  const push = (x, y, z, w, reg, ao = 1, u = -1, v = 0) => { P.push(x, y, z); const b = [0, 0, 0, 0], q = [0, 0, 0, 0]; w.slice(0, 4).forEach(([n, k], i) => { b[i] = I[n]; q[i] = k; }); SI.push(...b); SW.push(...q); RG.push(RK.indexOf(reg)); AO.push(ao); UV.push(u, v); return P.length / 3 - 1; };
  const parts = []; // [start,end) for normals
  // vertical loft: rings of superellipses
  const mixW = (a, b, t) => { const m = new Map(); for (const [n, k] of a) m.set(n, k * (1 - t)); for (const [n, k] of b) m.set(n, (m.get(n) || 0) + k * t); return [...m].filter(e => e[1] > .001).sort((p, q) => q[1] - p[1]); };
  function dense(R, step = .034) { step /= DET; // spline between rings so limbs and pads curve instead of faceting
    const out = [], K = ['x', 'z', 'rx', 'rz', 'rf', 'e'], G = (r, k) => r[k] ?? (k === 'rf' ? r.rz : k === 'e' ? 1 : 0);
    R.forEach((b, i) => { if (i) { const a = R[i - 1], p = R[max(0, i - 2)], q = R[min(R.length - 1, i + 1)], n = min(5, Math.ceil(abs(b.y - a.y) / step)); for (let j = 1; j < n; j++) { const t = j / n, o = { y: lerp(a.y, b.y, t), w: mixW(a.w, b.w, t), c: a.c, ao: lerp(a.ao ?? 1, b.ao ?? 1, t), s: (x, z) => lerp(a.s?.(x, z) ?? 1, b.s?.(x, z) ?? 1, t) }; for (const k of K) { const A = G(a, k), Z = G(b, k), v = .5 * (2 * A + (Z - G(p, k)) * t + (2 * G(p, k) - 5 * A + 4 * Z - G(q, k)) * t * t + (3 * A - G(p, k) - 3 * Z + G(q, k)) * t * t * t); o[k] = clamp(v, min(A, Z) - .004, max(A, Z) + .005); } out.push(o); } } out.push(b); });
    return out;
  }
  function loft(rings, seg = 14, cap = 3) { seg = max(6, Math.round(seg * DET));
    const st = P.length / 3, i0 = IDX.length; let prev = null;
    rings.forEach((r) => { const ids = []; for (let i = 0; i < seg; i++) { const a = i / seg * PI * 2, e = r.e || 1, cx = cos(a), cz = sin(a), sx = Math.sign(cx) * abs(cx) ** e, sz = Math.sign(cz) * abs(cz) ** e; { const m = r.s ? r.s(cx, cz) : 1; ids.push(push(r.x + sx * r.rx * m, r.y, (r.z || 0) + sz * m * (sz > 0 ? r.rf ?? r.rz : r.rz), r.w, r.c, (r.ao ?? 1))); } } if (prev) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; IDX.push(prev[i], prev[j], ids[i], prev[j], ids[j], ids[i]); } prev = ids; r.ids = ids; });
    const capf = (r, top) => { const c = push(r.x, r.y, r.z || 0, r.w, r.c, r.ao ?? 1); for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; top ? IDX.push(r.ids[i], r.ids[j], c) : IDX.push(r.ids[j], r.ids[i], c); } };
    if (cap & 1) capf(rings[0], rings[0].y > rings.at(-1).y ? true : false); if (cap & 2) capf(rings.at(-1), rings.at(-1).y > rings[0].y);
    // wind consistently: rings must run bottom to top
    if (rings[0].y > rings.at(-1).y) for (let k = i0; k < IDX.length; k += 3) { const t = IDX[k]; IDX[k] = IDX[k + 1]; IDX[k + 1] = t; }
    // triangles above wind clockwise from outside for bottom-to-top; flip all
    parts.push([st, i0, IDX.length]);
  }
  function ball(x, y, z, rx, ry, rz, w, c, o = {}) {
    const st = P.length / 3, i0 = IDX.length, dk = o.cut ? max(DET, .72) : DET, su = max(5, Math.round((o.u || 14) * dk)), sv = max(4, Math.round((o.v || 10) * dk)), g = [];
    for (let v = 0; v <= sv; v++) { const row = []; for (let u = 0; u < su; u++) { const th = v / sv * PI, ph = u / su * PI * 2, dx = sin(th) * cos(ph), dy = cos(th), dz = sin(th) * sin(ph); const cc = typeof c === 'function' ? c(dx, dy, dz) : c; const m = o.warp ? o.warp(dx, dy, dz) : 1; row.push(push(x + dx * rx * m, y + dy * ry * m, z + dz * rz * m, w, cc, o.ao ? o.ao(dx, dy, dz) : 1)); } g.push(row); }
    for (let v = 0; v < sv; v++) for (let u = 0; u < su; u++) { const n = (u + 1) % su, a = g[v][u], b = g[v][n], cc = g[v + 1][u], d = g[v + 1][n]; if (o.cut) { const q = [a, b, cc, d].reduce((s, k) => [s[0] + (P[k * 3] - x) / rx / 4, s[1] + (P[k * 3 + 1] - y) / ry / 4, s[2] + (P[k * 3 + 2] - z) / rz / 4], [0, 0, 0]); if (o.cut(...q)) continue; } if (o.inside) IDX.push(a, cc, b, b, cc, d); else IDX.push(a, b, cc, b, d, cc); }
    parts.push([st, i0, IDX.length]);
  }
  function tube(pts, r, w, c, seg = 5) {
    const st = P.length / 3, i0 = IDX.length; let prev = null; const R = k => Array.isArray(r) ? r[k] : r, V = pts.map(p => new T.Vector3(...p)), up = new T.Vector3(0, 1, .02);
    V.forEach((p, k) => { const t = V[min(k + 1, V.length - 1)].clone().sub(V[max(k - 1, 0)]).normalize(), a = new T.Vector3().crossVectors(abs(t.y) > .8 ? new T.Vector3(1, 0, 0) : up, t).normalize(), b = new T.Vector3().crossVectors(t, a), ids = []; for (let i = 0; i < seg; i++) { const q = i / seg * PI * 2; ids.push(push(p.x + (a.x * cos(q) + b.x * sin(q)) * R(k), p.y + (a.y * cos(q) + b.y * sin(q)) * R(k), p.z + (a.z * cos(q) + b.z * sin(q)) * R(k), w, c)); } if (prev) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; IDX.push(prev[i], prev[j], ids[i], prev[j], ids[j], ids[i]); } prev = ids; });
    parts.push([st, i0, IDX.length]);
  }
  function shoe(x, w, rings) { // lofted heel to toe
    const st = P.length / 3, i0 = IDX.length, seg = 16; let prev = null; const ring = ([z, hw, y0, y1]) => { const ids = []; for (let i = 0; i < seg; i++) { const a = i / seg * PI * 2, cx = cos(a), cy = sin(a), e = cy < 0 ? .5 : .85; ids.push(push(x + Math.sign(cx) * abs(cx) ** e * hw, (y0 + y1) / 2 + Math.sign(cy) * abs(cy) ** e * (y1 - y0) / 2, z, w, cy < -.5 ? 'white' : 'shoe')); } return ids; };
    rings.forEach((r, k) => { const ids = ring(r); if (prev) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; IDX.push(prev[i], ids[i], prev[j], prev[j], ids[i], ids[j]); } if (!k || k === rings.length - 1) { const c = push(x, (r[2] + r[3]) / 2, r[0], w, 'shoe'); for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; k ? IDX.push(ids[i], c, ids[j]) : IDX.push(ids[j], c, ids[i]); } } prev = ids; });
    parts.push([st, i0, IDX.length]);
  }
  const H = [['hips', 1]], S = [['spine', 1]], C = [['chest', 1]], HS = [['hips', .5], ['spine', .5]], SC = [['spine', .5], ['chest', .5]];
  // torso and hips
  const glute = (x, z) => 1 + .05 * max(0, -z) * Math.exp(-(((abs(x) - .5) / .3) ** 2)) - .05 * max(0, -z) * Math.exp(-((x / .14) ** 2)), pec = (x, z) => 1 + (z > 0 ? .05 : .035) * abs(z) * Math.exp(-(((abs(x) - .48) / .26) ** 2)) - .03 * abs(z) * Math.exp(-((x / .15) ** 2));
  loft(dense([{ x: 0, y: .87, rx: .11, rz: .08, w: H, c: 'pants', ao: .55 }, { x: 0, y: .91, rx: .2, rz: .158, rf: .135, w: H, c: 'pants', ao: .8, s: glute }, { x: 0, y: .985, rx: .21, rz: .182, rf: .15, w: H, c: 'pants', s: glute }, { x: 0, y: 1.05, rx: .188, rz: .15, rf: .14, w: [['hips', .8], ['spine', .2]], c: 'pants' }, { x: 0, y: 1.09, rx: .183, rz: .142, w: HS, c: 'pants' }]), 26, 1);
  loft([{ x: 0, y: 1.082, rx: .186, rz: .146, w: HS, c: 'dark' }, { x: 0, y: 1.085, rx: .194, rz: .153, w: HS, c: 'dark' }, { x: 0, y: 1.118, rx: .194, rz: .153, w: HS, c: 'dark' }, { x: 0, y: 1.122, rx: .184, rz: .144, w: HS, c: 'dark' }], 26, 0);
  ball(0, 1.101, .153, .024, .015, .007, HS, 'mask', { u: 10, v: 6 });
  const TR = dense([{ x: 0, y: 1.112, rx: .184, rz: .142, w: HS, c: 'jersey', ao: .7 }, { x: 0, y: 1.14, rx: .2, rz: .156, w: [['spine', .75], ['hips', .25]], c: 'jersey', ao: .9 }, { x: 0, y: 1.2, rx: .194, rz: .148, w: S, c: 'jersey', ao: .9 }, { x: 0, y: 1.275, rx: .203, rz: .153, w: [['spine', .6], ['chest', .4]], c: 'jersey', ao: .8 }, { x: 0, y: 1.315, rx: .224, rz: .17, rf: .178, w: [['spine', .25], ['chest', .75]], c: 'jersey', ao: .9, s: pec }, { x: 0, y: 1.4, rx: .252, rz: .186, rf: .198, w: C, c: 'jersey', s: pec, e: .95 }, { x: 0, y: 1.49, rx: .282, rz: .194, rf: .202, w: C, c: 'jersey', s: pec, e: .88 }, { x: 0, y: 1.555, rx: .285, rz: .185, rf: .18, w: C, c: 'jersey', e: .85 }, { x: 0, y: 1.605, rx: .225, rz: .155, rf: .14, w: C, c: 'jersey', e: .9 }, { x: 0, y: 1.638, rx: .14, rz: .122, rf: .112, w: C, c: 'jersey' }, { x: 0, y: 1.64, rx: .136, rz: .12, rf: .11, w: C, c: 'trim' }, { x: 0, y: 1.66, rx: .11, rz: .106, rf: .096, w: C, c: 'trim' }, { x: 0, y: 1.65, rx: .088, rz: .086, w: C, c: 'dark' }]); loft(TR, 34, 3);
  loft(dense([{ x: 0, y: 1.58, rx: .1, rz: .08, w: C, c: 'skin', ao: .45 }, { x: 0, y: 1.65, rx: .077, rz: .077, w: [['chest', .6], ['head', .4]], c: 'skin', ao: .55 }, { x: 0, y: 1.72, rx: .072, rz: .078, w: [['head', 1]], c: 'skin', ao: .6 }]), 16);
  tube([[.13, 1.09, -.12], [.15, 1.0, -.165], [.155, .9, -.185], [.15, .8, -.185]], [.02, .03, .036, .03], [['hips', 1]], 'white', 8); // towel
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R', A = [['arm' + L, 1]], F = [['fore' + L, 1]], HD = [['hand' + L, 1]], AF = k => [['arm' + L, 1 - k], ['fore' + L, k]], FH = k => [['fore' + L, 1 - k], ['hand' + L, k]], TH = [['th' + L, 1]], SH = [['sh' + L, 1]], TS = k => [['th' + L, 1 - k], ['sh' + L, k]], HT = k => [['hips', 1 - k], ['th' + L, k]], SF = k => [['sh' + L, 1 - k], ['ft' + L, k]], FT = [['ft' + L, 1]];
    // shoulder pad: arch over the joint plus the epaulet flap, shared by chest and arm so it rides up
    ball(s * .236, 1.545, -.002, .168, .092, .163, [['chest', .62], ['arm' + L, .38]], 'jersey', { u: 26, v: 18, warp: (x, y) => 1 + (y > 0 ? .05 * abs(x) : -.04) });
    const ax = y => s * lerp(.285, .3, (1.53 - y) / .29);
    loft(dense([{ x: ax(1.31), y: 1.33, rx: .06, rz: .066, w: A, c: 'dark', ao: .5 }, { x: ax(1.3), y: 1.318, rx: .083, rz: .09, w: A, c: 'trim' }, { x: ax(1.34), y: 1.348, rx: .087, rz: .095, w: A, c: 'trim' }, { x: ax(1.35), y: 1.351, rx: .088, rz: .096, w: A, c: 'jersey' }, { x: ax(1.365), y: 1.366, rx: .0885, rz: .097, w: A, c: 'jersey' }, { x: ax(1.37), y: 1.368, rx: .089, rz: .0975, w: A, c: 'trim' }, { x: ax(1.385), y: 1.386, rx: .09, rz: .099, w: A, c: 'trim' }, { x: ax(1.39), y: 1.389, rx: .09, rz: .1, w: A, c: 'jersey' }, { x: ax(1.45), y: 1.45, rx: .101, rz: .12, w: A, c: 'jersey' }, { x: ax(1.5), y: 1.51, rx: .102, rz: .13, w: [['arm' + L, .7], ['chest', .3]], c: 'jersey' }, { x: ax(1.5), y: 1.57, rx: .06, rz: .09, w: [['arm' + L, .5], ['chest', .5]], c: 'jersey' }]), 20);
    loft(dense([{ x: s * .311, y: .975, rx: .029, rz: .037, w: FH(.6), c: 'glove' }, { x: s * .311, y: 1.0, rx: .033, rz: .04, w: FH(.3), c: 'glove' }, { x: s * .31, y: 1.028, rx: .042, rz: .047, w: F, c: 'glove' }, { x: s * .31, y: 1.031, rx: .04, rz: .045, w: F, c: 'band' }, { x: s * .31, y: 1.07, rx: .045, rz: .05, w: F, c: 'band' }, { x: s * .309, y: 1.073, rx: .044, rz: .049, w: F, c: 'skin' }, { x: s * .306, y: 1.15, rx: .057, rz: .058, rf: .064, w: F, c: 'skin' }, { x: s * .303, y: 1.2, rx: .056, rz: .058, w: AF(.8), c: 'skin' }, { x: s * .3, y: 1.24, rx: .05, rz: .057, rf: .052, w: AF(.5), c: 'skin' }, { x: s * .299, y: 1.28, rx: .055, rz: .06, rf: .062, w: AF(.15), c: 'skin' }, { x: s * .296, y: 1.34, rx: .064, rz: .067, rf: .076, w: A, c: 'skin', ao: .75 }, { x: s * .295, y: 1.4, rx: .064, rz: .068, w: A, c: 'skin', ao: .5 }], .028), 18);
    // gloved hand: palm, four curled fingers, thumb
    ball(s * .312, .928, .002, .025, .06, .046, HD, 'glove', { u: 14, v: 9 }); for (let i = 0; i < 4; i++) { const z = .033 - i * .0215, l = [.9, 1, .96, .8][i]; tube([[s * .313, .905, z], [s * .315, .905 - .05 * l, z * 1.05], [s * .303, .905 - .085 * l, z * 1.02], [s * .283, .905 - .1 * l, z], [s * .274, .905 - .098 * l, z]], [.0125, .0125, .0115, .01, .002], HD, 'glove', 7); } tube([[s * .308, .955, .034], [s * .298, .925, .06], [s * .285, .895, .066], [s * .28, .885, .064]], [.014, .0135, .012, .002], HD, 'glove', 7);
    // legs: thigh pad, knee pad, calf
    loft(dense([{ x: s * .126, y: .448, rx: .064, rz: .07, w: SH, c: 'dark', ao: .6 }, { x: s * .126, y: .45, rx: .08, rz: .084, w: TS(.95), c: 'pants', ao: .85 }, { x: s * .125, y: .5, rx: .081, rz: .08, rf: .094, w: TS(.7), c: 'pants' }, { x: s * .124, y: .545, rx: .084, rz: .083, rf: .1, w: TS(.4), c: 'pants' }, { x: s * .123, y: .6, rx: .09, rz: .096, rf: .097, w: TS(.08), c: 'pants' }, { x: s * .119, y: .7, rx: .112, rz: .125, rf: .124, w: TH, c: 'pants' }, { x: s * .115, y: .79, rx: .121, rz: .142, rf: .142, w: TH, c: 'pants' }, { x: s * .111, y: .87, rx: .112, rz: .148, rf: .136, w: HT(.8), c: 'pants' }, { x: s * .102, y: .95, rx: .092, rz: .138, rf: .118, w: HT(.4), c: 'pants' }, { x: s * .09, y: 1.02, rx: .06, rz: .09, rf: .08, w: HT(.1), c: 'pants' }]), 24);
    ball(s * .124, .525, .05, .062, .075, .056, TS(.5), 'pants', { u: 16, v: 10 }); ball(s * .124, .745, .07, .082, .13, .076, TH, 'pants', { u: 18, v: 12 });
    loft(dense([{ x: s * .204, y: .47, rx: .008, rz: .022, w: TS(.9), c: 'trim' }, { x: s * .208, y: .55, rx: .009, rz: .023, w: TS(.4), c: 'trim' }, { x: s * .231, y: .7, rx: .009, rz: .026, w: TH, c: 'trim' }, { x: s * .235, y: .79, rx: .009, rz: .027, w: TH, c: 'trim' }, { x: s * .223, y: .87, rx: .009, rz: .027, w: HT(.8), c: 'trim' }, { x: s * .209, y: .98, rx: .009, rz: .026, w: HT(.3), c: 'trim' }, { x: s * .189, y: 1.08, rx: .008, rz: .024, w: HS, c: 'trim' }]), 8);
    loft(dense([{ x: s * .13, y: .085, z: -.012, rx: .043, rz: .05, w: SF(.7), c: 'sock' }, { x: s * .13, y: .15, z: -.01, rx: .04, rz: .046, w: SF(.15), c: 'sock' }, { x: s * .129, y: .22, z: -.012, rx: .048, rz: .058, rf: .05, w: SH, c: 'sock' }, { x: s * .128, y: .285, z: -.014, rx: .06, rz: .072, rf: .056, w: SH, c: 'sock' }, { x: s * .128, y: .288, z: -.014, rx: .062, rz: .074, rf: .058, w: SH, c: 'trim' }, { x: s * .127, y: .335, z: -.014, rx: .066, rz: .078, rf: .06, w: SH, c: 'trim' }, { x: s * .127, y: .338, z: -.014, rx: .065, rz: .077, rf: .059, w: SH, c: 'sock' }, { x: s * .126, y: .4, z: -.01, rx: .064, rz: .07, rf: .06, w: SH, c: 'sock' }, { x: s * .125, y: .5, rx: .06, rz: .062, w: SH, c: 'sock' }], .03), 18);
    shoe(s * .132, FT, [[-.094, .024, .03, .085], [-.082, .042, .014, .118], [-.045, .05, .008, .135], [0, .05, .008, .13], [.045, .053, .008, .108], [.095, .058, .008, .086], [.145, .056, .009, .072], [.182, .043, .013, .06], [.203, .018, .022, .046]]);
    for (let i = 0; i < 4; i++) { const z = .012 + i * .025, y = .126 - i * .0115; tube([[s * .132 - .026, y - .006, z], [s * .132, y + .003, z], [s * .132 + .026, y - .006, z]], .0045, FT, 'white', 5); }
    for (const [x, z] of [[-.03, .12], [.03, .12], [-.03, .05], [.03, .05], [0, -.06]]) ball(s * .132 + x, .006, z, .009, .012, .009, FT, 'dark', { u: 6, v: 4 });
  }
  // head
  const HB = [['head', 1]], hy = 1.79;
  ball(0, hy - .02, .03, .092, .125, .105, HB, 'face', { u: 14, v: 10 }); ball(0, hy - .03, .137, .014, .022, .018, HB, 'face', { u: 6, v: 5 });
  for (const s of [1, -1]) { ball(s * .035, hy + .005, .123, .017, .009, .01, HB, 'white', { u: 8, v: 5 }); ball(s * .035, hy + .005, .131, .007, .008, .005, HB, 'dark', { u: 6, v: 4 }); }
  const open = (x, y, z) => z > .42 && y < .3 && y > -.95 && abs(x) < .66;
  const shell = () => 'helmet', wp = (x, y, z) => y < -.45 ? .97 : 1 + max(0, -z) * .04;
  ball(0, hy + .015, .005, .148, .165, .172, HB, shell, { u: 56, v: 36, cut: (x, y, z) => open(x, y, z) || y < -.72, warp: wp });
  { const e = [], pt = (x, y) => [x * .15, hy + .015 + y * .167, .005 + Math.sqrt(max(0, 1 - x * x - y * y)) * .174], X = y => min(.665, Math.sqrt(max(0, 1 - y * y - .172))); for (let i = 0; i <= 10; i++) { const y = -.74 + i * .098; e.push(pt(X(y), y)); } for (let i = 1; i < 12; i++) { const t = 1 - i / 6; e.push(pt(t * .62, .31)); } for (let i = 10; i >= 0; i--) { const y = -.74 + i * .098; e.push(pt(-X(y), y)); } tube(e, .0085, HB, 'dark', 6); }
  tube([-3, -2, -1, 0, 1, 2, 3].map(i => { const x = i * .14, y = .4; return [x * .15, hy + .015 + y * .167, .007 + Math.sqrt(1 - x * x - y * y) * .175]; }), .011, HB, 'white', 6);
  for (const s of [1, -1]) { ball(s * .143, hy - .012, .004, .008, .019, .019, HB, 'dark', { u: 12, v: 7 }); ball(s * .141, hy + .035, .068, .009, .01, .01, HB, 'mask', { u: 8, v: 5 }); }
  const onShell = (x, y, z, k = 1.012) => { const l = Math.hypot(x, y, z), m = wp(x / l, y / l, z / l) * k; return [x / l * .148 * m, hy + .015 + y / l * .165 * m, .005 + z / l * .172 * m]; };
  const sheet = (nu, nv, f, c) => { const st = P.length / 3, i0 = IDX.length, g = []; for (let v = 0; v <= nv; v++) { const row = []; for (let u = 0; u <= nu; u++) row.push(push(...f(u / nu, v / nv), HB, c)); g.push(row); } for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) IDX.push(g[v][u], g[v][u + 1], g[v + 1][u], g[v][u + 1], g[v + 1][u + 1], g[v + 1][u]); parts.push([st, i0, IDX.length, 0, [0, hy, 0]]); };
  sheet(4, 24, (u, v) => { const a = lerp(.42, 3.3, v); return onShell((u - .5) * .2, sin(a), cos(a), 1.014); }, 'stripe'); // centre stripe
  for (const s of [1, -1]) for (let k = 0; k < 3; k++) sheet(12, 3, (u, v) => { const z = lerp(.42 - k * .1, -.72 + k * .16, u), w = .1 * (1 - u) ** .6 + .012, y = .3 - k * .2 + u * (.2 - k * .05) + (v - .5) * w * 1.5; return onShell(s * Math.sqrt(max(.05, 1 - y * y - z * z)), y, z, 1.012); }, 'stripe'); // wing decal
  ball(0, hy + .015, .005, .138, .155, .162, HB, 'dark', { u: 20, v: 14, inside: true, cut: (x, y, z) => open(x, y, z) || y < -.76 });
  const bar = (y, z, x, n = 9, dz = 0) => { const p = []; for (let i = 0; i < n; i++) { const t = i / (n - 1) * 2 - 1; p.push([t * x, y + abs(t) * .012, z - (t * t) * (z - .085) + dz]); } return p; };
  tube(bar(hy - .045, .218, .134), .0085, HB, 'mask'); tube(bar(hy - .088, .222, .128), .0085, HB, 'mask'); tube(bar(hy - .13, .205, .11), .0085, HB, 'mask');
  for (const s of [1, -1]) { tube([[s * .045, hy - .04, .206], [s * .043, hy - .09, .212], [s * .036, hy - .132, .195]], .008, HB, 'mask'); tube([[s * .134, hy - .035, .085], [s * .132, hy - .09, .1], [s * .11, hy - .13, .09]], .009, HB, 'mask'); tube([[s * .118, hy - .1, .08], [s * .06, hy - .15, .11], [0, hy - .155, .125]], .011, HB, 'white'); }
  const visorStart = IDX.length; ball(0, hy + .015, .008, .14, .157, .166, HB, 'visor', { u: 40, v: 30, cut: (x, y, z) => !(z > .4 && y < .33 && y > -.24 && abs(x) < .7) }); const visorEnd = IDX.length;
  // number patches hug the jersey
  const nums = [];
  const patch = (back, y0, y1, half, which) => { const st = P.length / 3, i0 = IDX.length, n = 9, m = 10, g = [], surf = (x, y) => { let i = TR.findIndex(r => r.y >= y); i = max(1, i); const a = TR[i - 1], b = TR[i], t = clamp((y - a.y) / (b.y - a.y || 1), 0, 1), at = r => { const e = r.e || 1, c = clamp(abs(x) / r.rx, 0, 1) ** (1 / e), q = Math.sqrt(1 - c * c), sg = back ? -1 : 1; return q ** e * (back ? r.rz : r.rf ?? r.rz) * (r.s ? r.s(c, sg * q) : 1); }; return [lerp(at(a), at(b), t) + .0065, t < .5 ? a.w : b.w]; }; for (let j = 0; j <= m; j++) { const row = [], y = lerp(y0, y1, j / m); for (let i = 0; i <= n; i++) { const t = which === 0 ? i / n - 1 : i / n, xx = t * half, [z, w] = surf(xx, y); row.push(push((back ? -1 : 1) * xx, y, (back ? -1 : 1) * z, w, 'num', 1, i / n, j / m)); } g.push(row); } nums.push({ st, end: P.length / 3, which }); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) IDX.push(g[j][i], g[j][i + 1], g[j + 1][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]); parts.push([st, i0, IDX.length, back ? -1 : 1]); };
  patch(0, 1.2, 1.46, .16, 0); patch(0, 1.2, 1.46, .16, 1); patch(1, 1.18, 1.49, .18, 0); patch(1, 1.18, 1.49, .18, 1);
  // make every part face outwards, then smooth normals
  const v3 = k => new T.Vector3(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]);
  N.length = P.length; N.fill(0);
  for (const [pi, [st, a, b, nz, ctr]] of parts.entries()) {
    const e = parts[pi + 1]?.[0] ?? P.length / 3, c = new T.Vector3(); for (let k = st; k < e; k++) c.add(v3(k)); c.divideScalar(e - st); if (ctr) c.set(...ctr);
    let vote = 0; const nn = []; for (let k = a; k < b; k += 3) { const p = v3(IDX[k]), q = v3(IDX[k + 1]), r = v3(IDX[k + 2]), n = q.clone().sub(p).cross(r.clone().sub(p)), m = p.add(q).add(r).divideScalar(3); if (nz) vote += n.z * nz; else { const d = m.sub(c); d.y *= .15; vote += n.dot(d); } nn.push(n); }
    const inside = RG[st] === RK.indexOf('dark') && abs(c.y - hy) < .05 && e - st > 200, f = (vote < 0) !== inside ? -1 : 1;
    for (let k = a, i = 0; k < b; k += 3, i++) { if (f < 0) { const t = IDX[k]; IDX[k] = IDX[k + 1]; IDX[k + 1] = t; } for (let j = 0; j < 3; j++) { const id = IDX[k + j] * 3; N[id] += nn[i].x * f; N[id + 1] += nn[i].y * f; N[id + 2] += nn[i].z * f; } }
  }
  for (let k = 0; k < N.length; k += 3) { const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; }
  base = { P: new T.Float32BufferAttribute(P, 3), N: new T.Float32BufferAttribute(N, 3), SI: new T.Uint16BufferAttribute(SI, 4), SW: new T.Float32BufferAttribute(SW, 4), IDX, visor: [visorStart, visorEnd], RG, AO, UV, nums, n: P.length / 3 };
  const surf = new Float32Array(base.n * 2); RG.forEach((r, i) => { surf[i * 2] = REG[RK[r]][0]; surf[i * 2 + 1] = REG[RK[r]][1]; }); base.surf = new T.BufferAttribute(surf, 2);
}
// ---------- gait: one leg over a stride, u=0 at foot strike. Thigh and knee angles plus the foot's world pitch.
const cyc = pts => { const n = pts.length, T = new Float32Array(65); for (let i = 0; i <= 64; i++) { const u = i / 64 % 1; let k = 0; while (k < n - 1 && pts[k + 1][0] <= u) k++; const P = j => { const w = Math.floor((k + j) / n), p = pts[((k + j) % n + n) % n]; return [p[0] + w, p[1]]; }, a = P(0), b = P(1), z = P(-1), c = P(2), h = b[0] - a[0], t = (u - a[0]) / h, m0 = (b[1] - z[1]) / (b[0] - z[0]) * h, m1 = (c[1] - a[1]) / (c[0] - a[0]) * h, t2 = t * t, t3 = t2 * t; T[i] = (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * m1; } return T; };
const GAIT = [ // walk, jog, sprint
  { cyc: 1.75, th: cyc([[0, -.42], [.3, -.05], [.58, .3], [.72, -.02], [.88, -.5]]), kn: cyc([[0, .08], [.15, .28], [.4, .12], [.58, .5], [.72, 1.05], [.88, .4]]), ft: cyc([[0, -.25], [.12, 0], [.4, .05], [.58, .75], [.74, .45], [.9, -.2]]) },
  { cyc: 2.5, th: cyc([[0, -.52], [.17, -.18], [.35, .32], [.52, .0], [.72, -.72], [.88, -.72]]), kn: cyc([[0, .28], [.13, .55], [.35, .28], [.52, 1.35], [.66, 1.45], [.84, .6]]), ft: cyc([[0, -.12], [.1, 0], [.22, .1], [.35, .85], [.55, 1.05], [.75, .3], [.92, -.15]]) },
  { cyc: 4, th: cyc([[0, -.62], [.11, -.18], [.23, .42], [.4, .12], [.62, -1.0], [.76, -1.28], [.9, -.95]]), kn: cyc([[0, .38], [.1, .55], [.23, .22], [.4, 1.65], [.56, 2.05], [.74, 1.2], [.9, .4]]), ft: cyc([[0, -.02], [.09, .12], [.23, .95], [.42, 1.5], [.6, 1.1], [.78, .15], [.93, -.1]]) }];
const at = (T, u) => { const x = (u - Math.floor(u)) * 64, i = x | 0; return lerp(T[i], T[i + 1], x - i); };
const LOW = new Set(['fall', 'wrap', 'dive', 'getup']); // body, not feet, carries the weight
export const SKIN = ['#6b4331', '#8d5b3f', '#c68f69', '#4b2f25', '#e0b08c', '#a8714d'];

let digits = null;
function atlas() { const c = document.createElement('canvas'); c.width = 1408; c.height = 192; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1408, 192); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 190px "Arial Black",Impact,"Helvetica Neue",Arial,sans-serif'; for (let i = 0; i < 10; i++) { g.save(); g.translate(i * 128 + 64, 104); const w = g.measureText(i).width; g.scale(112 / w, 1); g.fillText(i, 0, 0); g.restore(); } g.fillRect(1280, 0, 128, 192); const t = new T.CanvasTexture(c); t.anisotropy = 4; return t; }
export function athleteMaterial() {
  digits ||= atlas();
  const m = new T.MeshStandardMaterial({ vertexColors: true, alphaToCoverage: true }); m.userData.u = { uDigits: { value: digits }, uRim: { value: new T.Color('#9fc4ff') }, uRimK: { value: .35 }, uWet: { value: 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.userData.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSurf;attribute vec2 aDig;varying vec2 vSurf;varying vec2 vDig;varying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf=aSurf;vDig=aDig;vObj=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSurf;varying vec2 vDig;varying vec3 vObj;uniform sampler2D uDigits;uniform vec3 uRim;uniform float uRimK,uWet;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if(vDig.x>=0.){ float dg=texture2D(uDigits,vDig).r,dw=max(fwidth(dg),.04); diffuseColor.a=smoothstep(.5-dw,.5+dw,dg); if(diffuseColor.a<.02) discard; }
        float cloth=step(.58,vSurf.x); float fold=sin(vObj.y*46.+sin(vObj.x*17.+vObj.z*11.)*2.2)*sin(vObj.x*21.-vObj.y*9.); float mesh=vSurf.x>.7&&vSurf.x<.75?1.:0.;
        float nearK=smoothstep(14.,3.,length(vViewPosition)); vec2 weave=vec2(vObj.x+vObj.z,vObj.y)*420.; diffuseColor.rgb*=1.+cloth*(fold*.04-mesh*nearK*.09*step(.55,sin(weave.x)*sin(weave.y)));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float cl=step(.58,vSurf.x); if(cl>0.&&vDig.x<0.){ // creases pull across the cloth
          float h=(sin(vObj.y*46.+sin(vObj.x*17.+vObj.z*11.)*2.2)*sin(vObj.x*21.-vObj.y*9.)*.0016+sin(vObj.y*19.+vObj.x*27.+sin(vObj.z*23.)*1.7)*.0028)*smoothstep(40.,8.,length(vViewPosition));
          vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx); float dt=dot(sx,r1); vec3 gr=sign(dt)*(dFdx(h)*r1+dFdy(h)*r2); normal=normalize(abs(dt)*normal-gr); } }`)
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
    const uv = new Float32Array(base.UV), d = String(inf.num).padStart(2, '0'); for (const q of base.nums) { const one = inf.num < 10, n = one ? inf.num : +d[q.which]; for (let i = q.st; i < q.end; i++) { if (one) uv[i * 2] = clamp(uv[i * 2] + (q.which ? .5 : -.5), 0, 1); /* single digits sit across both halves */ uv[i * 2] = (n + .03 + uv[i * 2] * .94) / 11; uv[i * 2 + 1] = .02 + uv[i * 2 + 1] * .96; } } g.setAttribute('aDig', new T.BufferAttribute(uv, 2));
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
    const run = clamp(sp / 8.5, 0, 1.15), back = fwd < -.4 && abs(fwd) > abs(sd) * .6 ? -1 : 1, gm = clamp(sp < 4 ? (sp - 1.6) / 2.2 : 1 + (sp - 4) / 4.2, 0, 2), g0 = GAIT[min(1, gm | 0)], g1 = GAIT[min(1, gm | 0) + 1], gt = gm - min(1, gm | 0), stride = lerp(g0.cyc, g1.cyc, gt) * this.sc * (back < 0 ? .75 : 1) * clamp(sp / 1.4, .45, 1);
    this.phase += dt * back * (sp > .3 ? sp / stride * PI * 2 : 0); const f = this.phase, s = sin(f), c = cos(f), k = run;
    const q = p.ad > 0 ? clamp(p.at / p.ad, 0, 1) : 1, A = p.anim, has = S.carrier === p; let hy = 0, hx = 0, rate = 15, air = 0, lift = 0, br = sin(time * 1.9 + this.seed * 9) * .02;
    // base: idle to sprint
    const run1 = sp > .35;
    if (run1) { // hips turn towards travel while the shoulders stay square, so strafing legs still stride
      const am = clamp(sp / 1.6, .3, 1), want = back < 0 ? Math.atan2(-sd, -fwd) : Math.atan2(sd, fwd); this.twist = lerp(this.twist || 0, clamp(want, -1.15, 1.15), min(1, dt * 9)); const tw = this.twist, sw = am * (.3 + .28 * gm);
      hx = (.03 + .19 * k + this.lean) * back; if (back < 0) hx = .16; air = k > .55 ? abs(sin(f + .5)) * .05 * (k - .45) : 0;
      set('hips', hx * .55, tw + s * -.16 * k, this.bank + c * .04 * am); set('spine', hx * .45 + .04, -tw * .5 + s * .12 * k, -c * .04 * am - this.bank * .3); set('chest', .05 + .04 * k, -tw * .5 + s * .24 * am * (.5 + k), 0); set('head', -hx * .85 - .04, s * -.16 * k, -this.bank * .5);
      const leg = (n, u) => { const th = lerp(at(g0.th, u), at(g1.th, u), gt) * am, kn = lerp(at(g0.kn, u), at(g1.kn, u), gt) * lerp(.6, 1, am), fp = lerp(at(g0.ft, u), at(g1.ft, u), gt) * am; set('th' + n, th - hx * .3, 0, n === 'L' ? .03 : -.03); set('sh' + n, max(.05, kn)); set('ft' + n, clamp(fp - (hx * .25 + th + kn), -.75, .95)); };
      leg('L', f / (PI * 2)); leg('R', f / (PI * 2) + .5);
      // arms drive opposite the legs, elbow opening on the back swing
      const arm = (n, v, sg) => { set('arm' + n, v * sw * 1.15 - .08, sg * -.12, sg * (.13 + .05 * k)); set('fore' + n, -lerp(.5, 1.5, clamp(gm, 0, 1)) + v * .42 * am, 0, sg * -.12); }; arm('L', cos(f - .3) , 1); arm('R', -cos(f - .3), -1);
    } else {
      hy = -.03 + br * .4; set('spine', .08 + br); set('head', -.06, sin(time * .5 + this.seed * 20) * .35); set('thL', -.12, 0, .1); set('shL', .2); set('ftL', -.08); set('thR', -.05, 0, -.1); set('shR', .12); set('ftR', -.07); set('armL', .05, 0, .14); set('foreL', -.35 + br); set('armR', .02, 0, -.14); set('foreR', -.3 - br); this.twist = 0; { const w = sin(time * .55 + this.seed * 12) * .035, v = Math.floor(this.seed * 5); set('hips', 0, 0, w); set('spine', .05 + br, 0, -w * 1.4); if (v === 1) { set('armL', .28, 0, .62); set('foreL', -1.15, 0, -1.15); set('armR', .28, 0, -.62); set('foreR', -1.15, 0, 1.15); } else if (v === 2) { set('armL', .28, 0, .62); set('foreL', -1.15, 0, -1.15); } else if (v === 3) { const b = max(0, sin(time * .8 + this.seed * 30)); set('armR', -.4 * b, 0, -.14); set('foreR', -.3 - 1.2 * b); } }
      if (S.live) { hy = -.12; set('spine', .3); set('head', -.25); set('thL', -.5, 0, .16); set('shL', .8); set('ftL', -.3); set('thR', -.4, 0, -.16); set('shR', .7); set('ftR', -.3); set('armL', -.35, 0, .3); set('foreL', -.9); set('armR', -.35, 0, -.3); set('foreR', -.9); }
    }
    if (has && !['throw', 'handoff'].includes(A)) { // carrying
      if (S.passing) { set('armL', -.72, -.4, .12); set('foreL', -1.85, 0, -.45); set('armR', -.62, .35, -.22); set('foreR', -2.05, 0, .42); hy -= .03; set('head', -.06, sin(time * 2.3) * .4); if (!run1) { const b = sin(time * 9); set('hips', .08, -.45); set('spine', .06, .15); set('chest', 0, .2); set('thL', -.42 + b * .07, 0, .16); set('shL', .55 - b * .12); set('ftL', -.2); set('thR', -.12 - b * .07, 0, -.2); set('shR', .55 + b * .12); set('ftR', -.45); } } else { set('armR', .1 - .16 * s * k, .15, -.1); set('foreR', -1.75, 0, .55); set('handR', -.35); }
    }
    switch (A) {
      case 'stance': hy = -.46; set('hips', .95); set('spine', .25); set('chest', .12); set('head', -1.0); set('thL', -2.0, 0, .24); set('shL', 1.95); set('ftL', -.75); set('thR', -1.62, 0, -.24); set('shR', 2.0); set('ftR', -.75); set('armR', -1.32, 0, -.05); set('foreR', -.05); set('armL', -.75, 0, .2); set('foreL', -1.1); break;
      case 'under': if (p.home && Math.abs(p.z - S.los) < 2.2) { hy = -.17; set('hips', .3); set('spine', .35); set('head', -.5); set('thL', -.75, 0, .14); set('shL', .85); set('ftL', -.35); set('thR', -.75, 0, -.14); set('shR', .85); set('ftR', -.35); set('armL', -1.05, 0, -.28); set('foreL', -.5); set('armR', -1.05, 0, .28); set('foreR', -.5); } else { hy = -.1; set('spine', .25); set('head', -.2); set('thL', -.4, 0, .14); set('shL', .55); set('ftL', -.2); set('thR', -.4, 0, -.14); set('shR', .55); set('ftR', -.2); set('armL', -.75, 0, -.12); set('foreL', -1.15); set('armR', -.75, 0, .12); set('foreR', -1.15); } break;
      case 'ready': hy = -.2 + br; set('hips', .35); set('spine', .25); set('head', -.5); set('thL', -.95, 0, .2); set('shL', 1.15); set('ftL', -.45); set('thR', -.85, 0, -.2); set('shR', 1.1); set('ftR', -.45); set('armL', -.5, 0, .22); set('foreL', -.55); set('armR', -.5, 0, -.22); set('foreR', -.55); break;
      case 'split': hy = -.13; set('hips', .3); set('spine', .15); set('head', -.35, p.x < 0 ? .7 : -.7); set('thL', -.9); set('shL', .75); set('ftL', -.1); set('thR', .2); set('shR', .75); set('ftR', -.2); set('armL', .15, 0, .12); set('foreL', -.9); set('armR', -.3, 0, -.12); set('foreR', -1.1); break;
      case 'throw': { rate = 26; const w = q < .28 ? q / .28 : 1, r = clamp((q - .28) / .3, 0, 1), e = r * r * (3 - 2 * r), fl = clamp((q - .58) / .42, 0, 1); set('hips', .05, lerp(-.75 * w, .3, e)); set('spine', lerp(-.12, .25, e), lerp(-.25, .25, e)); set('chest', 0, lerp(-.35, .3, e)); set('head', 0, lerp(.9, -.5, e)); set('armR', lerp(-1.5, -2.2, e) + fl * 1.6, lerp(-.9, .3, e), lerp(-1.1, -.35, e) + fl * .3); set('foreR', lerp(-1.95, -.15, e)); set('armL', lerp(-1.35, .2, e), 0, .5); set('foreL', lerp(-.5, -1.5, e)); set('handR', lerp(-.5, .7, clamp((q - .42) / .2, 0, 1))); if (sp < 3.2) { set('thL', lerp(-.15, -.62, w), .2, .12); set('shL', lerp(.3, .55, e)); set('ftL', lerp(-.1, -.1, e)); set('thR', lerp(-.25, .42, e), 0, -.12); set('shR', lerp(.6, .3, e)); set('ftR', lerp(-.4, .45, e)); } break; }
      case 'handoff': set('spine', .3, -.5); set('armR', -1.2, 0, -.5); set('foreR', -.3); set('armL', -.7, 0, .1); set('foreL', -1.2); break;
      case 'catch': rate = 28; set('spine', -.02); set('armL', -1.75, 0, -.2); set('foreL', -.55); set('armR', -1.75, 0, .2); set('foreR', -.55); set('head', -.3); break;
      case 'jump': { rate = 24; const h = sin(PI * q); lift = h * .62; set('hips', -.05); set('spine', -.12); set('head', -.35); set('armL', -2.9, 0, -.08); set('foreL', -.2); set('armR', -2.9, 0, .08); set('foreR', -.2); set('thL', -.35); set('shL', .9); set('thR', .25); set('shR', .7); set('ftL', .5); set('ftR', .5); break; }
      case 'spin': m.rotation.y = 0; this.face = p.face; hy -= .06; set('spine', .3); set('armL', -.7, 0, -.1); set('foreL', -1.6); break;
      case 'juke': rate = 24; hy -= .14; set('hips', .2, 0, p.jd * -.42 * sin(PI * q)); set('spine', .2, 0, p.jd * .3 * sin(PI * q)); set(p.jd > 0 ? 'thR' : 'thL', -.3, 0, p.jd * -.65); set(p.jd > 0 ? 'shR' : 'shL', .35); break;
      case 'stiff': rate = 24; set('armL', -1.5, 0, .55); set('foreL', -.12); set('chest', .1, -.35); break;
      case 'hurdle': { rate = 24; lift = sin(PI * q) * .85; set('hips', .2); set('thL', -1.7); set('shL', .5); set('thR', -.7, 0, -.4); set('shR', 1.7); set('armL', -.6, 0, .7); break; }
      case 'dive': { rate = 20; const e = min(1, q * 2.6); hy = -.35 * e - .42 * clamp(q * 2 - .8, 0, 1) + sin(PI * q) * .28; set('hips', 1.38 * e); set('spine', .05); set('head', -.8); set('armL', -2.7, 0, .15); set('foreL', -.25); set('armR', has ? -2.4 : -2.7, 0, -.15); set('foreR', -.25); set('thL', .1); set('shL', .35); set('thR', .2); set('shR', .55); set('ftL', .8); set('ftR', .8); break; }
      case 'tackle': case 'lungeT': { rate = 22; const e = sin(PI * min(1, q * .75 + .1)); hy = -.24 * e; set('hips', .75 * e); set('spine', .25); set('head', -.75); set('armL', -1.35, -.1, .55); set('foreL', -.45); set('armR', -1.35, .1, -.55); set('foreR', -.45); set('thL', -.95); set('shL', .75); set('thR', .55); set('shR', .5); set('ftR', .6); break; }
      case 'wrap': { rate = 18; const e = clamp(p.at * 3.4, 0, 1); hy = -.74 * e; set('hips', 1.35 * e); set('spine', .1); set('head', -.55); set('armL', -1.6, 0, -.35); set('foreL', -.9); set('armR', -1.6, 0, .35); set('foreR', -.9); set('thL', .05, 0, .12); set('shL', .3 + sin(p.at * 9) * .15); set('thR', .15, 0, -.1); set('shR', .5); set('ftL', .7); set('ftR', .7); break; }
      case 'fall': { rate = 17; const e = clamp(p.at * 3, 0, 1), d = p.fallDir || 1, bo = max(0, sin(p.at * 9)) * max(0, .5 - p.at) * .5; hy = -.76 * e * e + bo + (p.at < .16 ? .1 : 0); set('hips', d * 1.5 * e, 0, (this.seed - .5) * .5 * e); set('spine', d * -.1, 0, (this.seed - .5) * .3); set('head', d > 0 ? -.5 : .35); set('armL', d > 0 ? -2.3 : -.4, 0, .75); set('foreL', -.8); if (!has) { set('armR', d > 0 ? -1.9 : -.3, 0, -.8); set('foreR', -.9); } set('thL', d > 0 ? .05 : -.55 * (1 - e * .4), 0, .22); set('shL', .55); set('thR', d > 0 ? .15 : -.25, 0, -.2); set('shR', .4); set('ftL', .6); set('ftR', .6); break; }
      case 'getup': { rate = 20; const a = clamp(q / .45, 0, 1), b = clamp((q - .4) / .6, 0, 1), d = p.fallDir || 1; hy = lerp(lerp(-.76, -.5, a), -.04, b * b * (3 - 2 * b)); set('hips', lerp(lerp(d * 1.5, 1.05, a), .1, b)); set('spine', .35 * (1 - b)); set('head', -.6 * (1 - b)); set('thL', lerp(-1.75 * a, -.2, b), 0, .15); set('shL', lerp(1.8 * a, .25, b)); set('ftL', -.4 * a * (1 - b)); set('thR', lerp(-.9 * a, 0, b), 0, -.15); set('shR', lerp(2 * a, .2, b)); set('ftR', .4 * (1 - b)); set('armL', lerp(-1.3, -.1, b), 0, .2); set('foreL', -.4); set('armR', lerp(-1.3, -.1, b), 0, -.2); set('foreR', has ? -1.6 : -.4); break; }
      case 'stumble': hy = -.22; set('hips', .55, 0, sin(p.at * 14) * .25); set('spine', .35); set('armL', -.9, 0, 1.1); set('armR', -.4, 0, -1.2); break;
      case 'block': case 'engage': { const w = sin(time * 11 + this.seed * 9) * .1, st = f * .7; hy = -.19; set('hips', .38, w * .5); set('spine', .2); set('head', -.45); set('armL', -1.38 + w, 0, -.02); set('foreL', -.42 - w); set('armR', -1.38 - w, 0, .02); set('foreR', -.42 + w); set('thL', -.75 + sin(time * 9 + this.seed * 7) * .3, 0, .22); set('shL', .95); set('ftL', -.3); set('thR', -.15 - sin(time * 9 + this.seed * 7) * .3, 0, -.22); set('shR', .85); set('ftR', -.3); break; }
      case 'kick': { rate = 34; const w = clamp(q / .22, 0, 1), e = clamp((q - .22) / .2, 0, 1), g = clamp((q - .42) / .25, 0, 1), d = clamp((q - .7) / .3, 0, 1), o = 1 - d; lift = sin(PI * clamp((q - .38) / .4, 0, 1)) * .13; set('hips', lerp(.12 * w, -.28, e) * o, lerp(-.5 * w, .4, e) * o, -.12 * o); set('spine', lerp(-.12 * w, .5, max(e * .5, g)) * o, lerp(.25 * w, -.3, e) * o); set('head', .3 * o); set('thR', (lerp(.95 * w, -1.05, e) - g * .85) * o, 0, -.1); set('shR', lerp(lerp(1.75 * w, .3, e * e), .06, g) * o + .1); set('ftR', .6 * o); set('thL', lerp(-.4 * w, .1, e) * o, 0, .1); set('shL', lerp(.5 * w, .16, e) * o + .05); set('ftL', lerp(0, .25, g) * o); set('armL', lerp(-.5 * w, -1.1, e) * o, 0, 1.25 * o + .15); set('foreL', -.25); set('armR', lerp(-.4 * w, .75, e) * o, 0, -.7 * o - .1); set('foreR', -.35); break; }
      case 'hold': hy = -.4; set('hips', .3); set('spine', .45); set('chest', .2); set('head', -.35); set('thL', -1.75, 0, .22); set('shL', 1.6); set('ftL', -.15); set('thR', -.42, 0, -.12); set('shR', 2.05); set('ftR', .55); set('armL', -1.0, -.1, .02); set('foreL', -.25); set('armR', -.95, .1, -.04); set('foreR', -.2); break;
      case 'celebrate': { const v = Math.floor(this.seed * 5), t = time * 6 + this.seed * 8, j = abs(sin(t)), w = sin(t); rate = 13; set('spine', -.1); set('head', -.25); set('thL', -.2 - (1 - j) * .4); set('shL', .3 + (1 - j) * .8); set('ftL', -.1 - (1 - j) * .4); set('thR', -.15 - (1 - j) * .4); set('shR', .3 + (1 - j) * .8); set('ftR', -.15 - (1 - j) * .4);
        if (v === 0) { lift = j * .34; set('armL', -2.8, 0, .35 + j * .2); set('armR', -2.8, 0, -.35 - j * .2); set('foreL', -.3); set('foreR', -.3); } else if (v === 1) { set('armL', -1.5, 0, 1.2); set('armR', -1.5, 0, -1.2); set('foreL', -1.7 + j * .5); set('foreR', -1.7 + j * .5); } else if (v === 2) { set('armR', -2.95 + w * .12, 0, -.1); set('foreR', -.05); set('armL', .1, 0, .3); set('foreL', -.9); set('head', -.5); set('thL', -.1); set('shL', .15); set('ftL', -.05); set('thR', -.05); set('shR', .15); set('ftR', -.1); } else if (v === 3) { set('hips', .1, w * .35, w * .12); set('chest', 0, -w * .5); set('armL', -1.1 + w * .6, 0, .4); set('armR', -1.1 - w * .6, 0, -.4); set('foreL', -1.6); set('foreR', -1.6); } else { lift = j * .16; const u = max(0, w); set('armR', -2.4 - u * .5, 0, -.3); set('foreR', -1.9 + u * 1.7); set('armL', -.6, 0, .4); set('foreL', -1.5); } break; }
      case 'flex': hy = -.08; set('spine', -.06, sin(time * 3) * .3); set('armL', -1.25, 0, 1.45); set('foreL', -2.1); set('armR', -1.25, 0, -1.45); set('foreR', -2.1); set('thL', -.3, 0, .3); set('shL', .4); set('thR', -.3, 0, -.3); set('shR', .4); break;
      case 'spike': { const e = clamp(p.at * 2 % 2.4, 0, 1); set('armR', lerp(-3, -.7, e), 0, -.2); set('foreR', -.3); set('spine', lerp(-.25, .45, e)); set('armL', -1, 0, .7); break; }
      case 'dejected': hy = -.05; set('spine', .5); set('head', .45); set('armL', -.5, 0, .35); set('foreL', -1.2, 0, -.4); set('armR', -.5, 0, -.35); set('foreR', -1.2, 0, .4); break;
    }
    if (this.fast) rate = 60; const u = 1 - Math.exp(-rate * dt), cu = this.cur, tg = this.tgt; for (let i = 0; i < 48; i++) cu[i] += (tg[i] - cu[i]) * u; this.hy += (hy - this.hy) * u; this.fast = false;
    // feet carry the body: hip height comes from the longer leg, so shoes meet the turf in every upright pose
    let drop = 0; for (const a of [I.thL, I.thR]) { const A0 = cu[0], t1 = A0 + cu[a * 3], t2 = t1 + cu[a * 3 + 3], t3 = t2 + cu[a * 3 + 6], cz = cos(cu[a * 3 + 2]); drop = max(drop, .03 * cos(A0) + (.43 * cos(t1) + .42 * cos(t2)) * cz + .092 * cos(t3) + max(.19 * sin(t3), -.075 * sin(t3))); }
    const g = LOW.has(A) ? 0 : 1; this.gw = lerp(this.gw ?? g, g, u); this.gy = lerp(this.gy ?? drop, drop, 1 - Math.exp(-13 * dt)); this.lift = lerp(this.lift || 0, lift, min(1, u * 1.5));
    this.b.hips.position.y = lerp(.98 + this.hy, max(this.gy + air, drop) + this.lift, this.gw); m.position.set(p.x, 0, p.z); m.rotation.y = this.face + (A === 'spin' ? (p.jd || 1) * q * PI * 2 : 0); this.apply();
  }
  hand(out, side = 'R') { return this.b['hand' + side].getWorldPosition(out); }
}
export const REC = 53;
