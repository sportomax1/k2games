// Sculpted footballer: anatomy, kit and hair modelled as distance fields, skinned to a 19-bone skeleton.
import * as THREE from 'three';
import { V, mesh, smin, smax, sphere, ellipsoid, capsule, box } from '../hockey-3d/sculpt.js';
const { ss, clamp, len } = V;
export const A = [.6203, -.7844]; const SH = [.176, 1.415], UA = .285, FA = .255;
const at = (u) => [SH[0] + A[0] * u, SH[1] + A[1] * u, 0], EL = at(UA), WR = at(UA + FA);
// rest joints: hips spine chest neck head | L arm x3 | R arm x3 | L leg: thigh shin foot toe | R leg. +x is the player's left.
const L = [[...SH, 0], EL, WR], G = [[.1, .93, 0], [.1, .5, 0], [.1, .09, 0], [.1, .035, .1]], mir = (a) => a.map(([x, y, z]) => [-x, y, z]);
export const JOINTS = [[0, .97, 0], [0, 1.09, 0], [0, 1.26, 0], [0, 1.5, 0], [0, 1.6, 0], ...L, ...mir(L), ...G, ...mir(G)];
export const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 13, 0, 15, 16, 17];
export const DIM = { UA, FA, TH: .43, SHIN: .41, HIPY: .97 };
export const PART = { shirt: 0, shorts: 1, sock: 2, boot: 3, sole: 4, skin: 5, eye: 6, glove: 7, sleeve: 8 };

const DROP = .024; // seat the head lower on the shoulders
const curve = (keys, y) => { let i = 1; while (i < keys.length - 1 && y > keys[i][0]) i++; const a = keys[i - 1], b = keys[i], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1), s = t * t * (3 - 2 * t); return [a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s, (a[3] || 0) + ((b[3] || 0) - (a[3] || 0)) * s]; };
const armU = (p) => (p[0] - SH[0]) * A[0] + (p[1] - SH[1]) * A[1], armN = (p) => (p[0] - SH[0]) * -A[1] + (p[1] - SH[1]) * A[0];
const TORSO = [[.88, .176, .128], [.98, .168, .122], [1.08, .152, .112], [1.2, .163, .117], [1.32, .172, .124], [1.41, .148, .108], [1.48, .092, .08], [1.56, .06, .064]];
const shirt = (long) => (q) => {
  const p = [Math.abs(q[0]), q[1], q[2]], y = p[1], [rx, rz] = curve(TORSO, y), th = Math.atan2(q[0], q[2]), loose = ss(1.22, .92, y);
  let d = (len(p[0] / rx, p[2] / rz) - 1) * Math.min(rx, rz) - .006 - loose * .02;
  d = smin(d, ellipsoid(p, .078, 1.345, .068, .085, .078, .058), .05); d = smin(d, ellipsoid(p, .085, 1.35, -.066, .09, .11, .054), .05); d = smin(d, ellipsoid(p, .075, 1.462, -.012, .085, .04, .05), .06);
  d += loose * (.0065 * Math.sin(th * 7 + y * 9) + .0035 * Math.sin(th * 13 - y * 15)) + .0026 * Math.sin(y * 40 + q[0] * 22 + Math.sin(q[2] * 19) * 2) * ss(1.4, 1.15, y);
  const u = armU(p), end = long ? UA + FA - .015 : .185, S = at(end); let s = long ? Math.min(capsule(p, ...SH, 0, ...EL, .064, .05), capsule(p, ...EL, ...S, .05, .039)) : capsule(p, ...SH, 0, ...S, .058, .068);
  s = smin(s, sphere(p, SH[0] + .004, SH[1] - .012, 0, .064), .045); s += .003 * Math.sin(u * 60 + q[2] * 40) + (long ? .003 * Math.sin(u * 95) * Math.exp(-(((u - UA) / .07) ** 2)) : 0); s = smax(s, u - end, .008); if (!long) s = smax(s, -(len(armN(p), p[2]) - .0) + .0 - 1, .01);
  d = smin(d, s, .06); d = smax(d, y - 1.53, .01); d = smax(d, .865 + .012 * Math.sin(th * 2) - y, .01); return smax(d, .062 - len(p[0], (p[2] - .012) * .95) - ss(1.52, 1.46, y) * .2, .012);
};
const shorts = (q) => { const p = [Math.abs(q[0]), q[1], q[2]], y = p[1], th = Math.atan2(p[0] - .1, p[2]); const wa = ss(.8, .9, y); let d = (len(p[0] / (.172 - .022 * wa), p[2] / (.128 - .02 * wa)) - 1) * .11; d = smax(d, .83 - y, .05); d = smax(d, y - 1.0, .015); let l = capsule(p, .088, .87, 0, .116, .66, .004, .094, .109); l += .0055 * Math.sin(th * 6 + y * 11) * ss(.9, .65, y) + .0025 * Math.sin(th * 11 - y * 25); l = smin(l, ellipsoid(p, .085, .83, -.05, .088, .085, .068), .04); l = smax(l, .645 + .01 * Math.sin(th) - y, .008); return smin(d, l, .035); };
const leg = (p) => { // quads, hamstrings, knee cap and hollow
  let d = capsule(p, .1, .88, 0, .1, .53, 0, .082, .052); d = smin(d, ellipsoid(p, .112, .74, .032, .05, .15, .044), .04); d = smin(d, ellipsoid(p, .076, .66, .03, .036, .085, .036), .03); d = smin(d, ellipsoid(p, .1, .72, -.036, .052, .15, .042), .04);
  d = smin(d, ellipsoid(p, .1, .505, .034, .034, .04, .028), .025); d = smin(d, capsule(p, .1, .54, 0, .1, .4, -.004, .048, .05), .03); d = smax(d, y0(p, .4), .01); return smax(d, p[1] - .86, .01);
}; const y0 = (p, y) => y - p[1];
const sock = (p) => { let d = capsule(p, .1, .47, -.002, .1, .12, -.008, .05, .035); d = smin(d, ellipsoid(p, .104, .345, -.036, .05, .115, .044), .03); d = smin(d, ellipsoid(p, .1, .3, .024, .034, .115, .026), .025); d += .0006 * Math.sin(p[1] * 150) * ss(.47, .44, p[1]); d = Math.min(d, smax(capsule(p, .1, .468, -.002, .1, .43, -.004, .056, .054), y0(p, .432), .006)); return smax(smax(d, p[1] - .474, .008), y0(p, .11), .008); };
const boot = (p) => { let d = capsule(p, .1, .115, -.022, .1, .085, -.03, .04, .043); d = smin(d, capsule(p, .1, .075, -.03, .104, .052, .105, .041, .037), .04); d = smin(d, ellipsoid(p, .106, .05, .135, .043, .03, .056), .02); d = smin(d, box(p, .1, .098, .045, .018, .014, .04, .01), .025); d = smax(d, y0(p, .026), .008); return smax(d, p[1] - .15, .01); };
const sole = (p) => { let d = 1; for (const [x, z] of [[.075, .15], [.13, .14], [.068, .095], [.136, .09], [.08, -.045], [.122, -.045]]) d = Math.min(d, capsule(p, x, .03, z, x, .008, z, .0095, .007)); let s = smin(ellipsoid(p, .104, .03, .1, .046, .012, .085), ellipsoid(p, .1, .03, -.03, .038, .012, .042), .03); return Math.min(s, d); };
const arm = (p) => { const u = armU(p), n = armN(p), q = [u, n, p[2]]; let d = capsule(q, .06, 0, 0, UA, 0, 0, .049, .037); d = smin(d, ellipsoid(q, .16, .004, .017, .085, .04, .036), .03); d = smin(d, ellipsoid(q, .17, 0, -.02, .1, .036, .034), .03); d = smin(d, capsule(q, UA, 0, 0, UA + FA, 0, 0, .037, .024), .02); d = smin(d, ellipsoid(q, UA + .075, .006, .006, .085, .04, .037), .03); d = smin(d, sphere(q, UA, 0, -.012, .035), .015); return smax(d, .1 - u, .01); };
const hand = (g) => (p) => { const u = armU(p) - UA - FA, n = armN(p), q = [u, n, p[2]], r = g ? .0055 : 0; let d = smin(capsule(q, -.02, 0, 0, .02, 0, 0, .024 + r * 1.5, .026 + r), box(q, .055, 0, 0, .038, .014 + r, .038 + r, .013), .02); for (let i = 0; i < 4; i++) { const c = -.03 + i * .02, e = [.045, .055, .05, .036][i]; d = smin(d, smin(capsule(q, .085, 0, c, .09 + e * .55, -.008, c * 1.06, .0092 + r, .0085 + r), capsule(q, .09 + e * .55, -.008, c * 1.06, .092 + e, -.026, c * 1.05, .0085 + r, .007 + r), .004), .006); } d = smin(d, smin(capsule(q, .015, -.004, .032, .055, -.014, .06, .0135 + r, .011 + r), capsule(q, .055, -.014, .06, .085, -.026, .058, .0105 + r, .008 + r), .004), .012); if (g) d = smin(d, capsule(q, -.045, 0, 0, -.015, 0, 0, .033, .033), .01); return d; };
const head = (q) => {
  const p = [Math.abs(q[0]), q[1], q[2]]; let d = ellipsoid(p, 0, 1.728, -.01, .075, .102, .096); d = smin(d, ellipsoid(p, 0, 1.655, .026, .053, .054, .062), .045); d = smin(d, ellipsoid(p, 0, 1.612, .068, .024, .016, .02), .028); d = smin(d, capsule(p, .05, 1.64, .015, .02, 1.61, .062, .014, .012), .025);
  d = smin(d, ellipsoid(p, .042, 1.682, .054, .022, .017, .023), .03); d = smin(d, ellipsoid(p, .034, 1.658, .048, .027, .03, .03), .03); d = smin(d, capsule(p, .008, 1.742, .087, .044, 1.742, .069, .0095, .008), .014); d = smax(d, -ellipsoid(p, .031, 1.718, .1, .019, .012, .02), .014);
  d = smin(d, capsule(p, .018, 1.7246, .0835, .044, 1.7228, .0765, .0062, .0052), .004); d = smin(d, capsule(p, .02, 1.7085, .0815, .042, 1.7095, .076, .004, .0035), .005);
  d = smin(d, smin(capsule(p, 0, 1.728, .088, 0, 1.69, .11, .0075, .011), ellipsoid(p, .011, 1.684, .097, .0085, .007, .01), .008), .01); d = smin(d, capsule(p, 0, 1.6525, .0865, .019, 1.652, .078, .0058, .003), .0045); d = smin(d, capsule(p, 0, 1.643, .0855, .016, 1.6445, .078, .0066, .0035), .0045); d = smax(d, -ellipsoid(p, .0, 1.6482, .096, .023, .0012, .012), .003);
  d = smin(d, smax(ellipsoid(p, .078, 1.707, -.012, .012, .031, .019), -ellipsoid(p, .092, 1.71, -.004, .009, .02, .011), .004), .006); d = smin(d, smin(capsule(p, 0, 1.63, -.02, 0, 1.44, -.014, .054, .06), capsule(p, .04, 1.62, -.02, .014, 1.47, .035, .014, .012), .02), .028); d = smin(d, ellipsoid(p, 0, 1.45, -.012, .11, .04, .06), .04); return smax(d, y0(p, 1.44), .01);
};
const eye = (p) => sphere(p, .0305, 1.717, .0728, .0137);
const HAIR = [null,
  (q) => { const n = .0025 * Math.sin(q[0] * 260) * Math.sin(q[1] * 260) * Math.sin(q[2] * 260); let d = ellipsoid(q, 0, 1.752, -.02, .086, .094, .101) + n; return smax(d, -(q[1] - 1.752 - Math.max(0, q[2]) * .52), .02); },
  (q) => { const x = Math.abs(q[0]); let d = ellipsoid(q, 0, 1.748, -.02, .0815, .098, .1); d = smin(d, ellipsoid(q, .012, 1.812, .02, .06, .034, .078), .03); d += .0028 * Math.sin(q[0] * 150 + q[2] * 45) + .0015 * Math.sin(q[0] * 320 + q[1] * 90); return smax(d, -(q[1] - 1.7 - ss(-.03, .06, q[2]) * .078 + (x > .07 ? .012 : 0)), .012); },
  (q) => { let d = ellipsoid(q, 0, 1.77, -.012, .09, .098, .104); d += .0085 * Math.sin(q[0] * 105 + 1) * Math.sin(q[1] * 112) * Math.sin(q[2] * 100 + .5) + .004 * Math.sin(q[0] * 210) * Math.sin(q[2] * 205); return smax(d, -(q[1] - 1.735 - ss(0, .08, q[2]) * .05), .014); },
  (q) => { const x = Math.abs(q[0]); let d = smax(ellipsoid(q, 0, 1.752, -.018, .08, .092, .098), -(q[1] - 1.715 - ss(-.02, .07, q[2]) * .065), .012); for (let i = 0; i < 7; i++) { const a = (i / 6) * 1.45, sx = Math.sin(a) * .078, sz = -.02 - Math.cos(a) * .085; d = smin(d, capsule([x, q[1], q[2]], sx * .8, 1.79, sz * .6, sx * 1.12, 1.655 - .035 * Math.cos(a), sz * 1.2 - .012, .0125, .009) + .0018 * Math.sin(q[1] * 240), .006); } return d; },
  (q) => { let d = ellipsoid(q, 0, 1.75, -.022, .083, .098, .101); d = smin(d, sphere(q, 0, 1.775, -.135, .036), .018); d += .0022 * Math.sin(Math.atan2(q[0], q[1] - 1.72) * 34); return smax(d, -(q[1] - 1.69 - ss(-.05, .07, q[2]) * .092), .012); },
];
/* ---------- meshing and skin weights ---------- */
const W = { // each returns [[bone, weight]...] for a rest position; limb parts are modelled on the +x side
  torso(p) { const y = p[1], a = ss(1.0, 1.14, y), b = ss(1.14, 1.3, y), t = [[0, 1 - a], [1, a * (1 - b)], [2, a * b]], s = p[0] < 0 ? 8 : 5, q = [Math.abs(p[0]), y, p[2]], u = armU(q), w = ss(-.04, .085, u) * ss(.09, .165, q[0]) * ss(-.15, -.075, armN(q)); const e = ss(UA - .045, UA + .045, u); return [...t.map(([i, v]) => [i, v * (1 - w)]), [s, w * (1 - e)], [s + 1, w * e]]; },
  shorts(p) { const w = ss(.95, .8, p[1]) * .92, l = ss(-.035, .035, p[0]); return [[0, 1 - w], [11, w * l], [15, w * (1 - l)]]; },
  leg(p) { const h = ss(.95, .82, p[1]), k = ss(.56, .45, p[1]), f = ss(.135, .075, p[1]) * ss(.2, .14, p[1]); return [[0, (1 - h) * .5], [11, (1 - k) * (.5 + h * .5)], [12, k * (1 - f)], [13, k * f]]; },
  boot(p) { const f = ss(.15, .1, p[1]), t = ss(.075, .115, p[2]); return [[12, 1 - f], [13, f * (1 - t)], [14, f * t]]; },
  arm(p) { const u = armU(p), e = ss(UA - .045, UA + .045, u), w = ss(UA + FA - .03, UA + FA + .02, u); return [[5, 1 - e], [6, e * (1 - w)], [7, e * w]]; },
  head(p) { const h = ss(1.52, 1.62, p[1] + p[2] * .3), c = ss(1.5, 1.44, p[1]); return [[2, c], [3, (1 - c) * (1 - h)], [4, (1 - c) * h]]; },
};
function add(out, m, part, wf, flip) {
  const base = out.pos.length / 3, n = m.pos.length / 3; for (let i = 0; i < n; i++) { const p = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]], w = wf(p).filter((a) => a[1] > .004).sort((a, b) => b[1] - a[1]).slice(0, 4), s = w.reduce((a, b) => a + b[1], 0), mx = flip ? -1 : 1; out.pos.push(p[0] * mx, p[1], p[2]); out.nor.push(m.nor[i * 3] * mx, m.nor[i * 3 + 1], m.nor[i * 3 + 2]); out.part.push(part);
    for (let k = 0; k < 4; k++) { let b = w[k]?.[0] ?? 0; if (flip) b = b >= 5 && b <= 7 ? b + 3 : b >= 11 && b <= 14 ? b + 4 : b; out.si.push(b); out.sw.push((w[k]?.[1] ?? 0) / s); } }
  for (let i = 0; i < m.idx.length; i += 3) flip ? out.idx.push(base + m.idx[i], base + m.idx[i + 2], base + m.idx[i + 1]) : out.idx.push(base + m.idx[i], base + m.idx[i + 1], base + m.idx[i + 2]);
}
/** kind: 'player' or 'gk'. h: cell size of the coarsest part (metres). */
export function buildBody(kind, h) {
  const o = { pos: [], nor: [], part: [], si: [], sw: [], idx: [] }, gk = kind === 'gk', f = Math.min(h, .016), lod = h > .016;
  add(o, mesh(shirt(gk), [gk ? -.56 : -.36, .85, -.2, gk ? .56 : .36, 1.56, .2], h), PART.shirt, W.torso); add(o, mesh(shorts, [-.26, .61, -.18, .26, 1.03, .18], h), PART.shorts, W.shorts);
  const pair = (sdf, b, c, part, w) => { const m = mesh(sdf, b, c); add(o, m, part, w); add(o, m, part, w, true); };
  pair(leg, [-.04, .35, -.13, .23, .9, .14], h * .95, PART.skin, W.leg); pair(sock, [.0, .06, -.14, .2, .53, .1], h * .9, PART.sock, W.leg); pair(boot, [.02, -.03, -.13, .19, .2, .24], f * .85, PART.boot, W.boot); if (!lod) pair(sole, [.04, -.005, -.085, .17, .055, .2], .0075, PART.sole, W.boot);
  if (!gk) pair(arm, [.18, .98, -.075, .56, 1.42, .075], f, PART.skin, W.arm); pair(hand(gk), [.44, .82, -.075, .68, 1.07, .095], lod ? .0135 : gk ? .0075 : .0062, gk ? PART.glove : PART.skin, W.arm);
  add(o, mesh((p) => head([p[0], p[1] + DROP * ss(1.5, 1.56, p[1]), p[2]]), [-.13, 1.41, -.13, .13, 1.84, .14], lod ? .014 : .0062), PART.skin, W.head); if (!lod) pair((p) => eye([p[0], p[1] + DROP, p[2]]), [.012, 1.698 - DROP, .054, .05, 1.736 - DROP, .092], .0042, PART.eye, W.head);
  return geom(o);
}
const geom = (o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.nor, 3)); if (o.part) { g.setAttribute('aPart', new THREE.Float32BufferAttribute(o.part, 1)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(o.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(o.sw, 4)); } g.setIndex(o.idx); return g; };
/** Hair is rigid, positioned relative to the head joint. */
export function buildHair(i, h) { if (!HAIR[i]) return null; const m = mesh(HAIR[i], [-.12, 1.6, -.19, .12, 1.89, .13], h), J = JOINTS[4]; for (let k = 0; k < m.pos.length; k += 3) { m.pos[k + 1] -= J[1] + DROP; } return geom(m); }

/* ---------- kit artwork and the uniform shader ---------- */
const SKIN = ['#f0c3a2', '#e0a983', '#c98d62', '#a5683f', '#7a4a2c', '#53311f'], HAIRC = ['#14100e', '#4a2e1c', '#8a5a2c', '#d9b36a'];
export function paintKit(ctx, k, x, y, w, h) {
  const [c, t, , , pat] = k; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = c; ctx.fillRect(x, y, w, h); ctx.fillStyle = t; const u = w / 512;
  if (pat === 'stripes') for (let i = 0; i < 7; i += 2) ctx.fillRect(x + (i + .5) * w / 7 - w / 14, y, w / 7, h); else if (pat === 'hoops') for (let i = 0; i < 8; i += 2) ctx.fillRect(x, y + (i + .6) * h / 8, w, h / 14); else if (pat === 'sash') { ctx.beginPath(); ctx.moveTo(x, y + h * .12); ctx.lineTo(x, y + h * .38); ctx.lineTo(x + w, y + h * .9); ctx.lineTo(x + w, y + h * .64); ctx.fill(); } else if (pat === 'halves') ctx.fillRect(x + w * .62, y, w * .4, h);
  else if (pat === 'checks') { ctx.globalAlpha = .2; for (let i = 0; i < 12; i++) for (let j = 0; j < 14; j++) if ((i + j) % 2) ctx.fillRect(x + i * w / 12, y + j * h / 14, w / 12, h / 14); ctx.globalAlpha = 1; } else if (pat === 'pin') { ctx.globalAlpha = .55; for (let i = 0; i < 24; i++) ctx.fillRect(x + i * w / 24, y, 2.4 * u, h); ctx.globalAlpha = 1; }
  ctx.restore();
}
const lum = (c) => { const n = parseInt(c.slice(1), 16); return (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11; };
export function kitTexture(kit, info, abbr, q = 1) {
  const c = document.createElement('canvas'); c.width = 1024 * q; c.height = 512 * q; const x = c.getContext('2d'); x.scale(q, q); paintKit(x, kit, 0, 0, 512, 512); paintKit(x, kit, 512, 0, 512, 512); if (kit[4] === 'stripes' || kit[4] === 'halves' || kit[4] === 'hoops') { x.fillStyle = kit[0]; x.fillRect(630, 70, 276, 290); }
  const ink = kit[4] === 'halves' || Math.abs(lum(kit[0]) - lum(kit[1])) < 60 ? (lum(kit[0]) > 130 ? '#15171c' : '#ffffff') : kit[1]; x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (info.no) { let s = 40; x.font = `700 ${s}px "Arial Narrow",Arial`; while (x.measureText(info.name.toUpperCase()).width > 230) x.font = `700 ${--s}px "Arial Narrow",Arial`; x.fillText(info.name.toUpperCase(), 768, 108); x.font = '900 215px "Arial Narrow","Helvetica Neue",Arial'; x.save(); x.translate(768, 246); x.scale(.86, 1); x.fillText(info.no, 0, 0); x.restore(); x.save(); x.translate(256, 235); x.scale(.86, 1); x.font = '900 84px "Arial Narrow",Arial'; x.fillText(info.no, 0, 0); x.restore(); }
  x.fillStyle = kit[1]; x.beginPath(); x.moveTo(322, 118); x.lineTo(372, 118); x.lineTo(372, 158); x.quadraticCurveTo(347, 186, 322, 158); x.fill(); x.fillStyle = kit[0]; x.font = '800 20px Arial'; x.fillText(abbr, 347, 142); x.fillStyle = kit[1]; x.fillRect(0, 492, 1024, 8);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const col = (c) => new THREE.Color(c);
export const wetness = { value: 0 };
export function kitMaterial(kit, info, tex, hi) {
  const m = new THREE.MeshStandardMaterial({ roughness: .78, metalness: 0 }), h = info.no || 3, boots = ['#f4f5f7', '#e8ff3a', '#ff3d6e', '#16181d', '#2fd3ff', '#ff7a1a'][h % 6];
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uKit: { value: tex }, uC: { value: [col(kit[0]), col(kit[1]), col(kit[2]), col(kit[3])] }, uSkin: { value: col(SKIN[info.skin ?? 1]) }, uHair: { value: col(HAIRC[info.hairC ?? 0]) }, uBoot: { value: col(boots) }, uGlove: { value: col(h === 1 ? '#f2f4f7' : '#222222') }, uFace: { value: new THREE.Vector2(info.beard ? 1 : 0, info.hair === 0 ? 1 : info.hair === 1 ? .8 : 0) }, uWet: wetness });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart;varying float vPart;varying vec3 vRest,vRN;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvPart=aPart;vRest=position;vRN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vPart;varying vec3 vRest,vRN;uniform sampler2D uKit;uniform vec3 uC[4];uniform vec3 uSkin,uHair,uBoot,uGlove;uniform vec2 uFace;uniform float uWet;
float hh(vec3 p){return fract(sin(dot(floor(p),vec3(12.9,78.2,37.7)))*43758.5);}
float ns(vec3 p){vec3 f=fract(p);f=f*f*(3.-2.*f);vec3 i=floor(p);float a=mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),b=mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y);return mix(a,b,f.z);}
float kRough,kBump,kSkin;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{float P=floor(vPart+.5);vec3 r=vRest,c;if(P>4.5&&P<6.5&&r.y>1.5)r.y+=.024*smoothstep(1.5,1.56,r.y);float ax=abs(r.x);kRough=.8;kBump=0.;kSkin=0.;float au=(ax-.176)*.6203-(r.y-1.415)*.7844;
if(P<.5){float an=(ax-.176)*.7844+(r.y-1.415)*.6203;bool arm=au>.085&&ax>.19&&an>-.105;vec2 uv=vec2(r.x/.42+.5,(r.y-.86)/.66);if(vRN.z<0.)uv.x=1.-uv.x;uv.x=clamp(uv.x,.02,.98)*.5+(vRN.z<0.?.5:0.);c=arm?uC[0]:texture2D(uKit,uv).rgb;if(arm&&(au>.168&&ax<.35||au>.5))c=uC[1];if(r.y>1.495&&ax<.09)c=uC[1];kBump=sin(r.x*1100.)*sin(r.y*1100.)*.00006*smoothstep(.0016,.0006,fwidth(r.y))+ns(r*vec3(30.,14.,30.))*.0016;kRough=.74;}
else if(P<1.5){c=uC[2];if(ax>.185&&vRN.x*r.x>0.&&abs(r.z)<.016)c=uC[1];kBump=ns(r*vec3(30.,14.,30.))*.002;kRough=.62;}
else if(P<2.5){c=uC[3];if(r.y>.435&&r.y<.455)c=uC[1];kBump=sin(r.y*1500.)*.0002;kRough=.92;}
else if(P<3.5){c=uBoot;if(abs(r.z-.03-r.y*.4)<.012&&r.y<.1)c=mix(uBoot,vec3(.03),.85);if(r.y>.1&&r.z>.0&&ax<.118&&ax>.082)c*=.55;kRough=.34;}
else if(P<4.5){c=vec3(.05);kRough=.5;}
else if(P<5.5){c=uSkin;kSkin=1.;kRough=.56;float n=ns(r*60.);c*=.93+.14*n;kBump=ns(r*520.)*.00012;
 if(r.y>1.56){float ch=smoothstep(.035,.0,length(r-vec3(sign(r.x)*.045,1.68,.075)));c=mix(c,c*vec3(1.12,.82,.78),ch*.55);
  float lip=smoothstep(.0045,.0015,abs(r.y-1.648+ax*.05)-.0045)*smoothstep(.023,.018,ax)*step(.07,r.z);c=mix(c,c*vec3(.82,.55,.52),lip);
  float br=smoothstep(.004,.001,abs(r.y-1.7445-.12*max(0.,.03-abs(ax-.031)))-.0021)*smoothstep(.049,.036,ax)*smoothstep(.01,.017,ax)*step(.05,r.z);c=mix(c,uHair*.6+c*.15,br*.7);
  c*=1.-.45*smoothstep(.02,.011,length((r-vec3(sign(r.x)*.0305,1.7185,.085))*vec3(.8,1.4,.5)))*.6;
  float cap=smoothstep(1.735,1.755,r.y-max(0.,r.z-.02)*.45+.0*n);cap=max(cap,smoothstep(1.69,1.71,r.y)*smoothstep(-.005,-.03,r.z));c=mix(c,uHair*.55+c*.12,cap*uFace.y*(.8+.2*n));
  float bd=smoothstep(1.685,1.665,r.y)*smoothstep(-.02,.0,r.z)*smoothstep(1.585,1.6,r.y)*(1.-lip)*(1.-smoothstep(.02,.01,ax)*smoothstep(1.657,1.665,r.y)*step(r.y,1.672)*0.);c=mix(c,uHair*.6,bd*uFace.x*(.55+.35*hh(r*900.)));}
 else if(r.y<.6)c*=mix(vec3(1.),vec3(1.05,.86,.82),smoothstep(.05,.0,abs(r.y-.505))*step(.01,r.z));}
else if(P<6.5){vec2 e=vec2(ax-.0305,r.y-1.7165);float d=length(e);c=mix(vec3(.02),mix(vec3(.2,.11,.05),vec3(.6,.57,.54),smoothstep(.0052,.0058,d)),smoothstep(.0022,.0027,d));c*=smoothstep(.0085,.004,e.y);kRough=.12;}
else{c=uGlove;if(vRN.y>.35)c=uC[1];kBump=ns(r*120.)*.002;kRough=.7;}
float ao=1.;if(P>4.5&&P<5.5){ao*=mix(.55,1.,smoothstep(.0,.06,abs(r.y-.665)+(r.y<.665?0.:-.02)));if(r.y>1.4&&r.y<1.6)ao*=mix(.6,1.,smoothstep(1.47,1.56,r.y+r.z*.4));}if(P<.5)ao*=mix(.72,1.,smoothstep(.0,.07,abs(ax-.19)+max(0.,r.y-1.38)*2.));if(P>.5&&P<1.5)ao*=mix(.6,1.,smoothstep(0.,.07,ax+max(0.,r.y-.84)));
c*=ao;kRough=mix(kRough,kRough*.45,uWet*(P<2.5?.7:1.));if(P<2.5)c*=1.-.28*uWet;diffuseColor.rgb=c;}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=kRough;')
      .replace('#include <normal_fragment_maps>', hi ? `#include <normal_fragment_maps>
{vec3 sx=dFdx(vViewPosition),sy=dFdy(vViewPosition);float px=length(sx)+length(sy);float k=smoothstep(.012,.002,px);if(k>0.){float dx=dFdx(kBump),dy=dFdy(kBump);vec3 R1=cross(sy,normal),R2=cross(normal,sx);float det=dot(sx,R1);vec3 g=sign(det)*(dx*R1+dy*R2);normal=normalize(abs(det)*normal+g*k);}}` : '#include <normal_fragment_maps>')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
if(kSkin>.5){float f=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.5);reflectedLight.directDiffuse+=reflectedLight.directDiffuse*vec3(.22,.05,.02)+diffuseColor.rgb*vec3(.09,.03,.015)*f;}else{float f=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);reflectedLight.indirectDiffuse+=diffuseColor.rgb*f*.25;}`);
  }; m.customProgramCacheKey = () => 'kit' + (hi ? 1 : 0); return m;
}
export const hairMaterial = (i) => new THREE.MeshStandardMaterial({ color: HAIRC[i ?? 0], roughness: .62 });
