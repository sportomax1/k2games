// Sculpted, skinned hockey players: geometry, uniform shader and IK-driven pose.
import * as THREE from 'three';
import { CLIP, STRIDE, DUR, sample } from './capture.js';
import { V, mesh, smin, smax, sphere, ellipsoid, capsule, box } from './sculpt.js';
const { ss, clamp, len } = V;

export const SCALE = 1.18; // slightly heroic so players read from the broadcast camera
const A = [.6203, -.7844, 0]; // rest arm direction (left/+x side)
const SH = [.2, 1.45, 0], EL = [SH[0] + A[0] * .29, SH[1] + A[1] * .29, 0], WR = [EL[0] + A[0] * .26, EL[1] + A[1] * .26, 0];
const JOINTS = [[0, .98, 0], [0, 1.1, 0], [0, 1.28, 0], [0, 1.53, 0], [0, 1.62, 0], SH, EL, WR, [-SH[0], SH[1], 0], [-EL[0], EL[1], 0], [-WR[0], WR[1], 0],
  [.11, .94, 0], [.11, .52, 0], [.11, .13, 0], [-.11, .94, 0], [-.11, .52, 0], [-.11, .13, 0]];
const [HIPS, SPINE, CHEST, NECK, HEAD, UA, FA, HA, , , , TH, SHN, FT] = Array.from({ length: 17 }, (_, i) => i);
const P = { jersey: 0, pants: 1, sock: 2, boot: 3, steel: 4, holder: 5, glove: 6, skin: 7, eye: 8, helmet: 9, pad: 10, cage: 11, strap: 12, hair: 13, fur: 14, light: 15, horn: 16, hat: 17, dark: 18 };

/* ---------- body part fields (modelled on the +x side, mirrored where paired) ---------- */
const curve = (keys, y) => { for (let i = 1; i < keys.length; i++) if (y <= keys[i][0]) { const [y0, a0, b0] = keys[i - 1], [y1, a1, b1] = keys[i], t = clamp((y - y0) / (y1 - y0), 0, 1), s = t * t * (3 - 2 * t); return [a0 + (a1 - a0) * s, b0 + (b1 - b0) * s]; } const k = keys[keys.length - 1]; return [k[1], k[2]]; };
const TORSO = [[.86, .252, .2], [1.0, .222, .176], [1.12, .208, .155], [1.25, .218, .158], [1.41, .208, .142], [1.5, .13, .102], [1.57, .072, .072]];
const armU = (p) => (Math.abs(p[0]) - SH[0]) * A[0] + (p[1] - SH[1]) * A[1];
const armPerp = (p) => { const u = armU(p); return len(Math.abs(p[0]) - SH[0] - A[0] * u, p[1] - SH[1] - A[1] * u, p[2]); };

function jersey(bulk) {
  return (q) => {
    const p = [Math.abs(q[0]), q[1], q[2]], y = p[1], [a, b] = curve(TORSO, y), w = 1 + bulk * .2, rx = a * w, rz = b * (1 + bulk * .32), th = Math.atan2(q[0], q[2]);
    let d = (len(p[0] / rx, p[2] / rz) - 1) * Math.min(rx, rz);
    const loose = ss(1.3, .9, y);
    d += loose * (.0065 * Math.sin(th * 9 + y * 7) + .004 * Math.sin(th * 17 - y * 13)) + .0032 * Math.sin(y * 46 + q[0] * 24 + Math.sin(q[2] * 21) * 2) * ss(1.42, 1.2, y) * ss(.95, 1.1, y);
    d = smin(d, ellipsoid(p, .178, 1.462, 0, .108 + bulk * .02, .078, .108 + bulk * .02), .05); // shoulder caps
    d = smin(d, ellipsoid(p, .085, 1.36, .085, .1, .1, .07), .05); // chest pad
    d = smin(d, ellipsoid(p, .09, 1.37, -.085, .1, .12, .062), .05); // shoulder blades
    const u = armU(p), g = bulk * .014;
    let s = Math.min(capsule(p, ...SH, ...EL, .09 + g, .078 + g), capsule(p, ...EL, WR[0] - A[0] * .015, WR[1] - A[1] * .015, 0, .078 + g, .064 + g));
    s = smin(s, sphere(p, EL[0], EL[1], -.022, .07 + g), .03);
    s += .0055 * Math.sin(u * 84 + q[2] * 26) * Math.exp(-(((u - .29) / .1) ** 2)) + .003 * Math.sin(u * 40 + q[2] * 50);
    d = smin(d, s, .055);
    d = smax(d, y - 1.555, .012); d = smax(d, .875 - y, .014);
    return smax(d, .074 - len(p[0], p[2] - .008) - ss(1.55, 1.48, y) * .2, .015); // collar opening
  };
}
const pants = (bulk) => (q) => {
  const p = [Math.abs(q[0]), q[1], q[2]], y = p[1], th = Math.atan2(p[0] - .11, p[2]);
  let d = (len(p[0] / (.172 + bulk * .02), p[2] / .125) - 1) * .125; d = smax(d, .82 - y, .06); d = smax(d, y - 1.06, .02);
  let l = capsule(p, .105, .9, 0, .122, .6, .004, .098 + bulk * .01, .12); l += .0045 * Math.sin(th * 7 + y * 9);
  l = smin(l, box(p, .15, .78, .07, .06, .12, .05, .035), .03); l = smin(l, box(p, .205, .78, -.005, .035, .13, .065, .03), .03);
  l = smax(l, .575 - y, .012); return smin(d, l, .04);
};
const sock = (p) => {
  let d = capsule(p, .11, .56, 0, .11, .16, -.004, .066, .045);
  d = smin(d, ellipsoid(p, .11, .535, .03, .068, .078, .058), .02); d = smin(d, ellipsoid(p, .11, .35, .022, .05, .14, .046), .03);
  d = smin(d, ellipsoid(p, .11, .37, -.03, .052, .105, .046), .03); d += .0018 * Math.sin(p[1] * 95);
  return smax(smax(d, .14 - p[1], .01), p[1] - .64, .01);
};
const boot = (p) => {
  let d = smin(capsule(p, .11, .25, -.015, .11, .12, -.025, .05, .049), capsule(p, .11, .108, -.045, .11, .1, .125, .046, .037), .035);
  d = smin(d, ellipsoid(p, .11, .098, .135, .044, .034, .052), .015); d = smin(d, box(p, .11, .245, .025, .028, .055, .014, .012), .02);
  d = smax(d, .068 - p[1], .01); return smax(d, p[1] - .285, .012) + .0012 * Math.sin(p[1] * 260) * ss(.01, .05, p[2]) * ss(.13, .2, p[1]);
};
const glove = (p) => {
  const u = armU(p) - .55, z = p[2], n = (Math.abs(p[0]) - SH[0]) * .7844 + (p[1] - SH[1]) * .6203, q = [u, n, z]; // u: along forearm, n: outward
  let d = capsule(q, -.075, 0, 0, -.01, 0, 0, .069, .058); d = smax(d, -.085 - u, .01);
  d = smin(d, box(q, .05, .024, 0, .06, .032, .058, .026), .02);
  for (let i = 0; i < 4; i++) { const c = -.043 + i * .0287; d = Math.min(d, smin(capsule(q, .085, .034, c, .126, -.004, c, .0175, .0165), capsule(q, .126, -.004, c, .088, -.034, c, .0165, .015), .008)); d = smin(d, box(q, .042, .052, c, .034, .013, .0125, .009), .006); }
  d = smin(d, capsule(q, .02, -.012, .05, .085, -.036, .045, .02, .016), .012);
  return smin(d, box(q, -.045, .044, 0, .032, .024, .055, .016), .012);
};
const head = (q) => {
  const p = [Math.abs(q[0]), q[1], q[2]];
  let d = ellipsoid(p, 0, 1.748, -.008, .077, .104, .097); d = smin(d, ellipsoid(p, 0, 1.678, .024, .057, .055, .064), .04); d = smin(d, sphere(p, 0, 1.64, .06, .021), .03);
  d = smin(d, capsule(p, .045, 1.655, .03, .062, 1.69, -.01, .016, .018), .03); d = smin(d, ellipsoid(p, .042, 1.708, .063, .024, .018, .02), .025);
  d = smin(d, capsule(p, 0, 1.766, .084, .042, 1.764, .07, .011, .009), .016); d = smax(d, -ellipsoid(p, .031, 1.742, .1, .021, .014, .022), .012);
  d = smin(d, smin(capsule(p, 0, 1.748, .09, 0, 1.712, .112, .0085, .012), sphere(p, .011, 1.706, .1, .0085), .008), .01);
  d = smin(d, capsule(p, 0, 1.675, .0845, .02, 1.674, .077, .0062, .004), .004); d = smin(d, capsule(p, 0, 1.6645, .083, .017, 1.6655, .077, .0068, .0045), .004);
  d = smin(d, ellipsoid(p, .079, 1.733, -.01, .011, .028, .017), .008);
  return smin(d, capsule(p, 0, 1.65, -.022, 0, 1.45, -.012, .058, .068), .03);
};
const eye = (p) => sphere(p, .031, 1.7415, .0735, .0142);
const rim = (p) => p[1] - (1.744 + p[2] * .46 - .06 * ss(.05, .095, Math.abs(p[0])) * ss(.085, .035, p[2]));
const helmet = (q) => {
  const p = [Math.abs(q[0]), q[1], q[2]]; let d = Math.max(ellipsoid(p, 0, 1.768, -.01, .107, .118, .127), (p[1] - 1.872) * .9);
  d = smin(d, ellipsoid(p, 0, 1.79, -.018, .062, .092, .12), .02); d = smin(d, box(p, .078, 1.785, -.03, .018, .035, .06, .015), .02); d = smin(d, ellipsoid(p, 0, 1.75, -.105, .06, .05, .035), .02);
  for (const [x, z] of [[.052, .045], [.05, -.005], [.047, -.055]]) d = smax(d, -capsule(p, x, 1.872, z, x + .012, 1.872, z - .028, .007), .004);
  d = smax(d, -ellipsoid(p, 0, 1.765, -.01, .09, .1, .11), .004); return smax(d, -rim(p), .008);
};
const mask = (q) => {
  const p = [Math.abs(q[0]), q[1], q[2]]; let d = ellipsoid(p, 0, 1.76, 0, .112, .128, .135); d = smin(d, ellipsoid(p, 0, 1.655, .062, .07, .048, .058), .04); d = smin(d, box(p, 0, 1.855, .02, .02, .025, .1, .015), .02);
  d = smax(d, -ellipsoid(p, 0, 1.75, 0, .098, .13, .118), .004); d = smax(d, -box(p, 0, 1.735, .13, .068, .058, .08, .03), .008); return smax(d, 1.625 - p[1] - p[2] * .1, .01);
};
const legPad = (p) => { // goalie leg pad, face towards +z
  const y = p[1], c = .075 + .035 * ss(.3, .05, y) + .02 * ss(.5, .8, y); let d = box(p, .11, .43, c, .142, .385, .046, .034);
  d = smin(d, box(p, .11, .55, c + .035, .135, .055, .03, .025), .015); d = smin(d, box(p, .11, .665, c + .03, .13, .045, .028, .022), .012); d = smin(d, box(p, .11, .775, c + .02, .125, .045, .026, .022), .012);
  d = smin(d, box(p, .235, .35, c + .03, .022, .28, .028, .016), .014); d = smin(d, box(p, -.012, .35, c + .03, .018, .28, .022, .014), .014);
  return smax(d, -capsule(p, .11, .7, -.03, .11, .1, -.02, .062), .012);
};
const blocker = (p) => { const u = armU(p) - .55, n = (p[0] - SH[0]) * .7844 + (p[1] - SH[1]) * .6203, q = [u, n, p[2]]; return Math.min(smin(box(q, .03, .085, 0, .19, .026, .105, .02), box(q, .17, .075, 0, .05, .024, .1, .018), .02), capsule(q, -.08, .01, 0, .1, .01, 0, .062, .05)); };
const catcher = (p) => {
  const u = armU(p) - .55, n = (p[0] - SH[0]) * .7844 + (p[1] - SH[1]) * .6203, q = [u, n, p[2]]; let d = ellipsoid(q, .12, 0, .01, .15, .09, .135); d = smax(d, -ellipsoid(q, .14, -.075, .02, .12, .1, .105), .02);
  return smin(d, capsule(q, -.12, 0, 0, .0, 0, 0, .082, .075), .03);
};

/* officials, ice crew and mascots */
const trousers = (wide) => (q) => {
  const p = [Math.abs(q[0]), q[1], q[2]], y = p[1]; let d = (len(p[0] / (.165 + wide * .06), p[2] / (.12 + wide * .07)) - 1) * .12; d = smax(d, .84 - y, .05); d = smax(d, y - 1.05, .02);
  let l = Math.min(capsule(p, .1, .92, 0, .11, .52, .004, .092 + wide * .05, .068 + wide * .05), capsule(p, .11, .52, .004, .11, .2, -.006, .068 + wide * .05, .056 + wide * .05)); l += .002 * Math.sin(y * 70);
  return smax(smin(d, l, .045), .17 - wide * .06 - y, .012);
};
const beanie = (q) => { const p = [Math.abs(q[0]), q[1], q[2]]; let d = ellipsoid(p, 0, 1.775, -.012, .094, .118, .112); d = smax(d, 1.785 + p[2] * -.18 - p[1], .008); d = smin(d, capsule(p, 0, 1.79, .078, .07, 1.785, .035, .014, .014), .012); d = smin(d, capsule(p, .07, 1.785, .035, .055, 1.79, -.075, .014, .014), .012); return Math.min(d, sphere(p, 0, 1.905, -.015, .036) + .004 * Math.sin(q[0] * 190) * Math.sin(q[1] * 190) * Math.sin(q[2] * 190)); };
const ponytail = (p) => { let d = capsule(p, 0, 1.76, -.1, 0, 1.68, -.155, .026, .036); d = smin(d, capsule(p, 0, 1.68, -.155, 0, 1.5, -.15, .036, .016), .02); return smin(d, ellipsoid([Math.abs(p[0]), p[1], p[2]], .05, 1.72, -.045, .035, .075, .055), .02) + .002 * Math.sin(p[0] * 260 + p[1] * 40); };
const MB = 1.8; // mascot head centre
const furry = (p) => .003 * Math.sin(p[0] * 90 + p[2] * 40) * Math.sin(p[1] * 80 + p[2] * 60);
const mHead = (m) => (q) => {
  const p = [Math.abs(q[0]), q[1], q[2]]; let d = ellipsoid(p, 0, MB, 0, .22, .23, .21); d = smin(d, ellipsoid(p, .1, MB - .07, .09, .1, .085, .09), .06);
  if (m.muzzle === 'horse') d = smin(d, capsule(p, 0, MB - .02, .12, 0, MB - .13, .3, .12, .1), .06);
  if (m.muzzle === 'gator') d = smin(d, box(p, 0, MB - .08, .28, .1, .05, .2, .045), .05);
  if (m.ears === 'round') d = smin(d, ellipsoid(p, .17, MB + .2, -.02, .08, .08, .04), .025);
  if (m.ears === 'cat' || m.ears === 'point') d = smin(d, capsule(p, .13, MB + .14, -.01, .19, MB + (m.ears === 'cat' ? .28 : .33), -.02, .07, .012), .03);
  if (m.ears === 'long') d = smin(d, smin(capsule(p, .14, MB + .16, -.03, .2, MB + .3, -.03, .035, .045), capsule(p, .2, MB + .3, -.03, .22, MB + .4, -.02, .045, .01), .02), .03);
  if (m.ears === 'floppy') d = smin(d, ellipsoid(p, .235, MB - .02, .0, .035, .15, .075), .03);
  return smin(d, capsule(p, 0, 1.62, 0, 0, 1.5, 0, .1, .1), .05) + furry(q);
};
const mMuzzle = (m) => (q) => {
  const p = [Math.abs(q[0]), q[1], q[2]]; if (m.muzzle === 'beak') { const d = smin(capsule(p, 0, MB - .02, .17, 0, MB - .06, .34, .075, .012), capsule(p, 0, MB - .09, .15, 0, MB - .11, .27, .05, .012), .012); return d; }
  if (m.muzzle === 'gator') { let d = 1; for (let i = 0; i < 4; i++) d = Math.min(d, capsule(p, .085, MB - .1, .22 + i * .065, .085, MB - .145, .22 + i * .065, .017, .003)); return d; }
  const z = m.muzzle === 'horse' ? .37 : .19, y = m.muzzle === 'horse' ? -.13 : -.06; return smax(smin(ellipsoid(p, .045, MB + y, z, .07, .062, m.muzzle === 'flat' ? .045 : .09), ellipsoid(p, 0, MB + y - .07, z - .02, .055, .04, .06), .02), -capsule(p, 0, MB + y - .045, z + .1, .06, MB + y - .035, z + .08, .008, .006), .008);
};
const mTop = (t) => (q) => {
  const p = [Math.abs(q[0]), q[1], q[2]], y = MB + .16;
  if (t === 'hard') return smin(smax(ellipsoid(p, 0, y, -.01, .2, .14, .21), y - p[1], .01), smax(ellipsoid(p, 0, y + .01, .05, .215, .016, .26), -1, .01), .02);
  if (t === 'cowboy' || t === 'ranger') { const b = ellipsoid([p[0], p[1] - (t === 'cowboy' ? p[0] * p[0] * 1.6 : 0), p[2]], 0, y + .03, 0, .36, .018, .33); return smin(b, smax(ellipsoid(p, 0, y + .06, -.01, .16, .2, .17), -ellipsoid(p, 0, y + .29, 0, .03, .07, .12), .03), .02); }
  if (t === 'cap' || t === 'captain') return smin(smax(ellipsoid(p, 0, y - .01, -.02, t === 'captain' ? .235 : .19, t === 'captain' ? .11 : .15, .21), y - p[1], .01), smax(ellipsoid(p, 0, y + .005, .16, .15, .014, .15), .06 - p[2], .01), .015);
  if (t === 'crown') { const a = Math.atan2(q[0], q[2]), h = y + .1 + .05 * Math.abs(Math.sin(a * 3)); return smax(Math.abs(len(p[0], p[2]) - .165) - .013, Math.max(p[1] - h, y - .01 - p[1]), .006); }
  if (t === 'tricorn') { const a = Math.atan2(q[0], q[2]), w = .3 + .05 * Math.cos(a * 3), e = len(p[0], p[2]); return smin(smax(Math.abs(p[1] - y - .02 - Math.max(0, e - .16) * 1.1) - .012, e - w, .01), smax(ellipsoid(p, 0, y, 0, .17, .15, .17), y - p[1], .01), .02); }
  if (t === 'aviator') return smin(smax(ellipsoid(p, 0, MB + .02, -.015, .235, .245, .22), Math.max(p[2] - .1, MB - .08 - p[1]), .012), capsule(p, .06, MB + .19, .14, .09, MB + .19, .13, .045, .045), .012);
  if (t === 'fin') return ellipsoid([p[0], p[1], p[2] + (p[1] - y) * .5], 0, y + .08, -.03, .025, .2, .11);
  if (t === 'crest') { let d = 1; for (let i = 0; i < 4; i++) d = Math.min(d, capsule(p, 0, y - .01, .07 - i * .05, 0, y + .2 - i * .025, -.02 - i * .085, .035, .012)); return d; }
  if (t === 'ram') { let d = 1; for (let i = 0; i < 9; i++) { const a = i * .55, b = a + .55, R = .11 - i * .006, f = (v) => [.2 + v * .012, MB + .08 + Math.cos(v) * R, -.03 - Math.sin(v) * R]; d = Math.min(d, capsule(p, ...f(a), ...f(b), .042 - i * .0035)); } return d + .002 * Math.sin(p[1] * 200); }
  const w = t === 'longhorns' ? .48 : .3; let d = smin(capsule(p, .15, y - .01, 0, w * .85, y + .03, 0, .042, .032), capsule(p, w * .85, y + .03, 0, w, y + .17, .02, .032, .006), .02); if (t === 'antlers') { d = smin(d, ellipsoid(p, .31, y + .13, 0, .1, .1, .022), .03); for (const [a, b] of [[.24, .3], [.33, .31], [.42, .25]]) d = smin(d, capsule(p, .31, y + .14, 0, a, y + b, 0, .025, .01), .015); } return d;
};
const mEye = (p) => ellipsoid(p, .085, MB + .055, .185, .05, .066, .03);
const mPupil = (m) => (q) => { const p = [Math.abs(q[0]), q[1], q[2]]; let d = ellipsoid(p, .078, MB + .05, .211, .024, .036, .014); if (m.muzzle !== 'beak') d = Math.min(d, ellipsoid(p, 0, MB + (m.muzzle === 'horse' ? -.085 : m.muzzle === 'gator' ? -.03 : -.005), m.muzzle === 'horse' ? .455 : m.muzzle === 'gator' ? .475 : m.muzzle === 'flat' ? .235 : .275, .035, .025, .02)); return d; };
const mitten = (p) => { const u = armU(p) - .55, n = (p[0] - SH[0]) * .7844 + (p[1] - SH[1]) * .6203, q = [u, n, p[2]]; return smin(smin(capsule(q, -.08, 0, 0, .0, 0, 0, .075, .07), ellipsoid(q, .07, 0, 0, .1, .07, .085), .03), capsule(q, .02, 0, .06, .08, -.01, .11, .035, .028), .02) + furry(p); };
const bigBoot = (p) => smax(smin(ellipsoid(p, .115, .09, .05, .095, .085, .17), capsule(p, .11, .24, -.01, .11, .1, -.01, .1, .095), .03), .012 - p[1], .01);

/* ---------- skin weights ---------- */
const torsoW = (p) => { const y = p[1], a = ss(.94, 1.08, y), b = ss(1.14, 1.3, y), n = ss(1.5, 1.58, y); return [[HIPS, 1 - a], [SPINE, a * (1 - b)], [CHEST, b * (1 - n)], [NECK, n]]; };
const jerseyW = (p) => {
  const u = armU(p), off = p[0] < 0 ? 3 : 0, arm = ss(-.03, .1, u) * (1 - ss(.1, .17, armPerp(p))) * ss(.13, .2, Math.abs(p[0])), f = ss(.22, .36, u), t = torsoW(p).map(([b, w]) => [b, w * (1 - arm)]);
  return [...t, [UA + off, arm * (1 - f)], [FA + off, arm * f]];
};
const pantsW = (p) => { const t = ss(.95, .74, p[1]), side = ss(-.05, .05, p[0]); return [[HIPS, 1 - t], [TH, t * side], [TH + 3, t * (1 - side)]]; };
const trouserW = (p) => { const t = ss(.95, .74, p[1]), k = ss(.6, .46, p[1]), a = ss(-.05, .05, p[0]); return [[HIPS, 1 - t], [TH, t * a * (1 - k)], [TH + 3, t * (1 - a) * (1 - k)], [SHN, t * a * k], [SHN + 3, t * (1 - a) * k]]; };
const legW = (p) => { const k = ss(.6, .46, p[1]); return [[TH, 1 - k], [SHN, k]]; };
const rigid = (b) => () => [[b, 1]];
const bootW = (p) => { const s = ss(.14, .25, p[1]); return [[SHN, s], [FT, 1 - s]]; };
const gloveW = (p) => { const s = ss(.49, .56, armU(p)); return [[FA, 1 - s], [HA, s]]; };

const fromGeo = (g) => { const n = g.index ? Array.from(g.index.array) : Array.from({ length: g.attributes.position.count }, (_, i) => i); return { pos: g.attributes.position.array, nor: g.attributes.normal.array, idx: n }; };
const tube = (pts, r, seg = 20) => fromGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 6));

function assemble(parts) {
  const pos = [], nor = [], part = [], si = [], sw = [], idx = [];
  const add = (m, id, wf, flip) => {
    const base = pos.length / 3, s = flip ? -1 : 1;
    for (let i = 0; i < m.pos.length; i += 3) {
      const p = [m.pos[i], m.pos[i + 1], m.pos[i + 2]]; pos.push(p[0] * s, p[1], p[2]); nor.push(m.nor[i] * s, m.nor[i + 1], m.nor[i + 2]); part.push(id);
      const w = wf(p).filter((a) => a[1] > .004).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((a, b) => a + b[1], 0);
      for (let k = 0; k < 4; k++) { let b = w[k] ? w[k][0] : 0; if (flip && b >= UA) b += 3; si.push(b); sw.push(w[k] ? w[k][1] / sum : 0); }
    }
    for (let i = 0; i < m.idx.length; i += 3) flip ? idx.push(base + m.idx[i], base + m.idx[i + 2], base + m.idx[i + 1]) : idx.push(base + m.idx[i], base + m.idx[i + 1], base + m.idx[i + 2]);
  };
  for (const [m, id, wf, pair] of parts) { if (pair !== 'right') add(m, id, wf, false); if (pair && pair !== 'left') add(m, id, wf, true); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.4); return g;
}
/** kind: 'ref' | 'crew' | mascot spec object */
export function buildExtra(kind, q) {
  const h = (v) => v * q, out = [], mas = typeof kind === 'object', B = mas ? 1.2 : -.55, headW = (p) => { const s = ss(1.54, 1.66, p[1]); return [[NECK, 1 - s], [HEAD, s]]; };
  out.push([mesh(jersey(B), [-.7, .84, -.3, .7, 1.6, .3], h(.012)), P.jersey, jerseyW]); out.push([mesh(trousers(mas ? 1 : 0), [-.32, .08, -.24, .32, 1.09, .24], h(.012)), mas ? P.fur : P.pants, trouserW]);
  if (mas) {
    out.push([mesh(mHead(kind), [-.38, 1.4, -.27, .38, 2.24, .52], h(.0125)), P.fur, headW]); const beak = kind.muzzle === 'beak'; out.push([mesh(mMuzzle(kind), [-.16, 1.6, .06, .16, 1.9, .5], h(.0085)), beak ? P.horn : P.light, rigid(HEAD)]);
    out.push([mesh(mEye, [.02, 1.76, .14, .15, 1.94, .23], h(.007)), P.light, rigid(HEAD), 'both']); out.push([mesh(mPupil(kind), [-.12, 1.64, .17, .12, 1.92, .52], h(.0065)), P.dark, rigid(HEAD)]);
    if (kind.top !== 'none') out.push([mesh(mTop(kind.top), [-.56, 1.68, -.4, .56, 2.36, .4], h(.0115)), ['horns', 'ram', 'antlers', 'longhorns', 'crown'].includes(kind.top) ? P.horn : kind.top === 'fin' ? P.fur : P.hat, rigid(HEAD)]);
    out.push([mesh(mitten, [.36, .74, -.13, .84, 1.18, .18], h(.011)), P.fur, gloveW, 'both']); out.push([mesh(bigBoot, [-.02, 0, -.15, .25, .38, .25], h(.0115)), P.boot, bootW, 'both']);
  } else {
    out.push([mesh(boot, [.03, .04, -.12, .19, .31, .21], h(.0085)), P.boot, bootW, 'both']); out.push([place(new THREE.BoxGeometry(.018, .03, .25), .11, .05, .04), P.holder, rigid(FT), 'both']); out.push([place(new THREE.BoxGeometry(.005, .034, .31), .11, .021, .045), P.steel, rigid(FT), 'both']);
    out.push([mesh(head, [-.12, 1.44, -.13, .12, 1.88, .15], h(.0062)), P.skin, headW]); out.push([mesh(eye, [.01, 1.72, .05, .052, 1.763, .095], h(.0045)), P.eye, rigid(HEAD), 'both']);
    const slim = (p) => { const u = armU(p) - .55, n = (Math.abs(p[0]) - SH[0]) * .7844 + (p[1] - SH[1]) * .6203; return glove([SH[0] + A[0] * .55 + (u * A[0] + n * .7844) * 1.22, SH[1] + A[1] * .55 + (u * A[1] + n * .6203) * 1.22, p[2] * 1.22]) / 1.22; }; out.push([mesh(slim, [.4, .84, -.09, .76, 1.14, .09], h(.0078)), P.glove, gloveW, 'both']);
    if (kind === 'crew') { out.push([mesh(beanie, [-.13, 1.72, -.15, .13, 1.96, .13], h(.0068)), P.helmet, rigid(HEAD)]); out.push([mesh(ponytail, [-.11, 1.45, -.23, .11, 1.83, .03], h(.0068)), P.hair, rigid(HEAD)]); } else out.push([mesh(helmet, [-.13, 1.65, -.17, .13, 1.91, .15], h(.0072)), P.helmet, rigid(HEAD)]);
  }
  return assemble(out);
}
export const helmetGeometry = () => { const m = mesh(helmet, [-.13, 1.65, -.17, .13, 1.91, .15], .012), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3)); g.setIndex(m.idx); return g.translate(0, .24, 0).scale(1.18, 1.18, 1.18); };
/** Freeze a posed low mesh so whole benches draw as one instanced call. */
export function bakeGeometry(ath) {
  const m = ath.lo, g = m.geometry.clone(), p = g.attributes.position, n = g.attributes.normal, r = p.clone(), rn = n.clone(), a = new THREE.Vector3(), b = new THREE.Vector3(); ath.root.position.set(0, 0, 0); ath.root.rotation.set(0, 0, 0); ath.root.updateMatrixWorld(true); ath.skeleton.update(); const inv = ath.root.matrixWorld.clone().invert(); m.bindMatrixInverse.copy(m.matrixWorld).invert();
  for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(r, i); b.fromBufferAttribute(rn, i).multiplyScalar(.01).add(a); m.applyBoneTransform(i, a); m.applyBoneTransform(i, b); a.applyMatrix4(m.matrixWorld).applyMatrix4(inv); b.applyMatrix4(m.matrixWorld).applyMatrix4(inv); p.setXYZ(i, a.x, a.y, a.z); b.sub(a).normalize(); n.setXYZ(i, b.x, b.y, b.z); }
  g.setAttribute('aRest', r); g.setAttribute('aRN', rn); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); g.computeBoundingSphere(); return g;
}
const place = (g, x, y, z) => fromGeo(g.translate(x, y, z));

/** q scales cell size: 1 = high-poly hero mesh, 2+ = shadow/reflection/low quality. hand: +1 stick on +x side. */
export function buildBody(goalie, q, hand = 1) {
  const h = (v) => v * q, B = goalie ? 1 : 0, out = [];
  out.push([mesh(jersey(B), [-.68, .84, -.27, .68, 1.6, .27], h(.0115)), P.jersey, jerseyW]);
  out.push([mesh(pants(B), [-.32, .54, -.22, .32, 1.09, .22], h(.0125)), P.pants, pantsW]);
  out.push([mesh(sock, [.01, .12, -.11, .21, .67, .13], h(.0095)), P.sock, legW, 'both']);
  out.push([mesh(boot, [.03, .04, -.12, .19, .31, .21], h(.0072)), P.boot, bootW, 'both']);
  out.push([place(new THREE.BoxGeometry(.018, .03, .25), .11, .05, .04), P.holder, rigid(FT), 'both']);
  out.push([place(new THREE.BoxGeometry(.005, .034, .31), .11, .021, .045), P.steel, rigid(FT), 'both']);
  out.push([mesh(head, [-.12, 1.44, -.13, .12, 1.88, .15], h(.0058)), P.skin, (p) => { const s = ss(1.56, 1.66, p[1]); return [[NECK, 1 - s], [HEAD, s]]; }]);
  out.push([mesh(eye, [.01, 1.72, .05, .052, 1.763, .095], h(.0042)), P.eye, rigid(HEAD), 'both']);
  if (!goalie) {
    out.push([mesh(glove, [.38, .8, -.1, .8, 1.16, .1], h(.0078)), P.glove, gloveW, 'both']);
    out.push([mesh(helmet, [-.13, 1.65, -.17, .13, 1.91, .15], h(.0068)), P.helmet, rigid(HEAD)]);
    out.push([mesh(ponytail, [-.11, 1.45, -.23, .11, 1.83, .03], h(.0068)), 19, rigid(HEAD)]); // shown only where uFem is set
    out.push([tube([[.088, 1.74, .0], [.07, 1.67, .03], [0, 1.618, .066], [-.07, 1.67, .03], [-.088, 1.74, .0]], .0045), P.strap, rigid(HEAD)]);
  } else {
    out.push([mesh(legPad, [-.06, .02, -.06, .29, .86, .24], h(.0125)), P.pad, (p) => { const k = ss(.62, .5, p[1]), f = ss(.12, .04, p[1]) * .3; return [[TH, (1 - k) * .35], [SHN, 1 - (1 - k) * .35 - f], [FT, f]]; }, 'both']);
    const bs = hand > 0 ? 'left' : 'right', cs = hand > 0 ? 'right' : 'left';
    out.push([mesh(blocker, [.3, .65, -.15, .85, 1.3, .15], h(.011)), P.pad, gloveW, bs]); out.push([mesh(catcher, [.3, .62, -.17, .85, 1.25, .18], h(.011)), P.pad, gloveW, cs]);
    out.push([mesh(ponytail, [-.11, 1.45, -.23, .11, 1.83, .03], h(.0068)), 19, rigid(HEAD)]); out.push([mesh(mask, [-.14, 1.59, -.17, .14, 1.92, .17], h(.0072)), P.helmet, rigid(HEAD)]);
    for (const y of [1.695, 1.725, 1.755, 1.783]) out.push([tube([[-.072, y, .092], [-.04, y - .004, .135], [0, y - .006, .15], [.04, y - .004, .135], [.072, y, .092]], .0032), P.cage, rigid(HEAD)]);
    for (const x of [-.036, 0, .036]) out.push([tube([[x, 1.8, .118], [x, 1.755, .146 - Math.abs(x) * .4], [x, 1.7, .144 - Math.abs(x) * .4], [x, 1.668, .115]], .0032), P.cage, rigid(HEAD)]);
  }
  return assemble(out);
}

/* ---------- uniform painting ---------- */
export function crestCanvas(team, size = 512, light = false) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), p = new Path2D(team.path), nums = team.path.match(/-?\d+(\.\d+)?/g).map(Number);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < nums.length; i += 2) { x0 = Math.min(x0, nums[i]); x1 = Math.max(x1, nums[i]); y0 = Math.min(y0, nums[i + 1]); y1 = Math.max(y1, nums[i + 1]); }
  const s = size * .8 / Math.max(x1 - x0, y1 - y0); x.translate(size / 2, size / 2); x.scale(s, s); x.translate(-(x0 + x1) / 2, -(y0 + y1) / 2); x.lineJoin = 'round';
  x.strokeStyle = light ? team.c1 : '#fff'; x.lineWidth = size * .095 / s; x.stroke(p); x.strokeStyle = team.c3; x.lineWidth = size * .05 / s; x.stroke(p); x.fillStyle = light ? team.c1 : team.c2; x.fill(p);
  x.setTransform(1, 0, 0, 1, 0, 0); x.font = `900 italic ${size * .34}px "Arial Black",Impact,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  x.lineWidth = size * .07; x.strokeStyle = light ? '#fff' : team.c1; x.strokeText(team.abbr, size / 2, size * .53); x.lineWidth = size * .03; x.strokeStyle = team.c3; x.strokeText(team.abbr, size / 2, size * .53); x.fillStyle = light ? team.c1 : '#fff'; x.fillText(team.abbr, size / 2, size * .53);
  return c;
}
const asTex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
export const crestTexture = (team, light) => asTex(crestCanvas(team, 512, light));
function backTexture(info, team, white) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), fg = white ? team.c1 : '#fff', ol = white ? team.c2 : team.c2; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  x.font = '900 60px "Arial Narrow",Arial,sans-serif'; x.fillStyle = fg; x.lineWidth = 12; x.strokeStyle = white ? '#fff' : team.c1; x.strokeText(info.last.toUpperCase().split('').join('\u200a'), 256, 52, 440); x.fillText(info.last.toUpperCase().split('').join('\u200a'), 256, 52, 440);
  x.font = '900 370px "Arial Black",Impact,Arial,sans-serif'; x.lineWidth = 26; x.strokeStyle = ol; x.strokeText(info.num, 256, 305, 450); x.fillStyle = fg; x.fillText(info.num, 256, 305, 450); return asTex(c);
}
const SKINS = ['#f0c4a4', '#e2ac86', '#c98d63', '#a56d47', '#7a4a2e', '#543222'], HAIRS = ['#1c1512', '#4a3020', '#8a5a2c', '#c79a55', '#7a2f18'];

const FRAG_COLOR = /* glsl */`
#include <color_fragment>
int part = int(vPart + .5); vec3 P = vRest; vec3 N0 = normalize(vRN); float ax = abs(P.x); vec3 col = vec3(.5); kRough = .8; kMetal = 0.; kGlow = 0.;
float u = (ax-.2)*.6203 - (P.y-1.45)*.7844, sleeve = step(.2,ax)*step(.03,u)*step(length(vec2((ax-.2)*.7844+(P.y-1.45)*.6203,P.z)),.13);
if (part == 0 && uStyle == 4) { float a4 = sleeve > .5 ? P.z*14. : atan(P.x,P.z)*2.55; col = mix(vec3(.9),vec3(.025),step(.5,fract(a4+.25))); if (sleeve > .5) col = mix(col,vec3(1.,.3,.03),B(.1,.17,u)*float(uGoalie==3)); col = mix(col,vec3(.03),smoothstep(1.51,1.513,P.y)); }
else if (part == 0) {
  col = uBase; float band;
  if (sleeve > .5) { band = B(.33,.45,u); col = mix(col,uStripe,band); col = mix(col,uAccent,B(.365,.415,u)); }
  else { col = mix(col,uStripe,B(.905,.985,P.y)); col = mix(col,uAccent,B(.928,.962,P.y)); }
  if (uStyle == 1) { float yk = smoothstep(1.405,1.408,P.y - .12*smoothstep(0.,.2,ax)*0. + .1*sleeve*step(u,.12)); col = mix(col,uStripe,max(yk*(1.-sleeve), sleeve*step(u,.1))); }
  if (uStyle == 2 && sleeve < .5) { col = mix(col,uStripe,B(1.135,1.395,P.y)); col = mix(col,uAccent,B(1.135,1.15,P.y)+B(1.38,1.395,P.y)); }
  if (uStyle == 3 && sleeve < .5) { float dg = P.y + ax*.55; col = mix(col,uStripe,B(1.03,1.1,dg)); col = mix(col,uAccent,B(1.1,1.118,dg)); }
  col = mix(col,uStripe,smoothstep(1.51,1.513,P.y));
  if (N0.z > .15) { vec2 q = vec2(P.x/.35+.5,(P.y-1.255)/.35+.5); if (all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))) { vec4 t = texture2D(uCrest,q); col = mix(col,t.rgb,t.a); } }
  if (N0.z < -.12) { vec2 q = vec2(.5-P.x/.36,(P.y-1.235)/.4+.5); if (all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.)))) { vec4 t = texture2D(uBack,q); col = mix(col,t.rgb,t.a); } }
  vec2 k = vec2(atan(P.x,P.z)*150.,P.y*420.); float w = 1.-smoothstep(.15,.6,max(fwidth(k.x),fwidth(k.y))); col *= 1. - w*.16*(.5+.5*sin(k.x)*sin(k.y));
} else if (part == 1) { col = uPants; col = mix(col,uStripe,step(.185,ax)*B(.6,.98,P.y)*step(abs(P.z+.005),.022)); kRough = .7; }
else if (part == 13 || part == 19) { col = uHair*(.8+.35*sin(P.x*420.+P.y*30.)); kRough = .5; }
else if (part == 14) { col = uFur*(.86+.14*sin(P.x*310.)*sin(P.y*290.+P.z*270.)); kRough = .95; }
else if (part == 15) { col = vec3(.9,.88,.84); kRough = .6; }
else if (part == 16) { col = vec3(.95,.66,.16); kRough = .4; }
else if (part == 17) { col = uStripe; col = mix(col,uAccent,B(1.965,1.995,P.y)); kRough = .5; }
else if (part == 18) { col = vec3(.012); kRough = .08; }
else if (part == 2) { col = uSock; col = mix(col,uStripe,B(.27,.39,P.y)); col = mix(col,uAccent,B(.305,.355,P.y)); kRough = .9; }
else if (part == 3) { col = vec3(.022); col = mix(col,vec3(.5),step(.02,P.z)*step(abs(ax-.11),.016)*step(.15,P.y)*step(.5,fract(P.y*52.))*.8); col = mix(col,uStripe,B(.105,.12,P.y)*step(P.z,.05)); kRough = .32; }
else if (part == 4) { col = vec3(.85,.88,.92); kRough = .16; kMetal = 1.; }
else if (part == 5) { col = vec3(.9); kRough = .4; }
else if (part == 6) { col = mix(uGlove,uStripe,step(u,.5)); kRough = .55; }
else if (part == 7) {
  col = uSkin; float cheek = exp(-dot(vec2(ax-.045,P.y-1.705),vec2(ax-.045,P.y-1.705))*2500.)*step(0.,P.z); col = mix(col,col*vec3(1.1,.72,.66),cheek*.6+smoothstep(.103,.12,P.z)*.35);
  float lip = step(.074,P.z)*(1.-smoothstep(.0,.0045,abs(P.y-1.67)-.0065))*step(ax,.024); col = mix(col,uSkin*vec3(.78,.42,.4),lip*.75);
  float brow = step(.055,P.z)*B(.012,.05,ax)*(1.-smoothstep(.002,.006,abs(P.y-1.769+ax*.05))); col = mix(col,uHair,brow*.85);
  float beard = smoothstep(1.7,1.684,P.y+max(0.,.05-ax)*.12)*smoothstep(1.6,1.63,P.y)*smoothstep(-.03,0.,P.z)*(1.-lip); col = mix(col,uHair,beard*uBeard);
  col = mix(col,uHair,smoothstep(-.03,-.045,P.z)*smoothstep(1.635,1.65,P.y)); kRough = .52;
} else if (part == 8) { float r = length(vec2(ax-.031,P.y-1.7415)); col = mix(vec3(.86),uIris,smoothstep(.0066,.0058,r)); col = mix(col,vec3(.01),smoothstep(.0033,.0026,r)); float lid = smoothstep(1.7448,1.7452,P.y)+smoothstep(1.7358,1.7354,P.y); col = mix(col,uSkin*.72,min(1.,lid)); kRough = mix(.08,.5,min(1.,lid)); }
else if (part == 9) { col = uHelmet; if (uGoalie == 2) { col = mix(uHelmet,uStripe,step(1.878,P.y)+B(1.78,1.812,P.y)*step(P.y,1.87)); col *= .85+.15*sin(atan(P.x,P.z)*70.); } if (uGoalie == 1) { col = mix(uHelmet,uStripe,step(.0,sin(P.y*70.+ax*30.))*step(P.z,.09)*step(1.7,P.y)); col = mix(col,uAccent,step(ax,.016)); } kRough = uGoalie == 2 ? .95 : .16; }
else if (part == 10) { col = vec3(.88,.89,.9); float s = step(ax,.42);
  if (s > .5) { col = mix(col,uTeam,min(1.,step(.205,ax)+step(ax,.012))); col = mix(col,uTeam,B(.2,.42,P.y-abs(ax-.11)*.9)); col = mix(col,uTeam2,B(.29,.34,P.y-abs(ax-.11)*.9)); col *= 1.-.35*B(.496,.503,P.y)-.35*B(.608,.615,P.y)-.35*B(.718,.725,P.y); }
  else { col = mix(col,uTeam,min(1.,step(.6,u)+step(.09,abs(P.z)))); col = mix(col,uTeam2,B(.5,.535,u)); } kRough = .5; }
else if (part == 11) { col = vec3(.8); kRough = .25; kMetal = .9; } else { col = vec3(.03); }
// Cloth, leather and plastic each get their own fine relief and gloss.
kH = 0.; { vec3 q = P*1.; float nz = n3(P*38.), big = n3(P*vec3(13.,7.,13.));
  if (part == 0) { q = P*950.; float f = fine(q); kH = f*.00035*sin(q.x+q.z)*sin(q.y) + .0035*big; kRough = .74+.16*nz; }
  else if (part == 1) { q = P*1300.; float f = fine(q); kH = f*.0002*sin(q.x+q.y)*sin(q.y-q.z) + .0025*big; kRough = .5+.2*nz; }
  else if (part == 2) { q = P*620.; float f = fine(q); kH = f*.0007*abs(sin((q.x+q.z)*.5)) + .0012*big; kRough = .92; }
  else if (part == 6 || part == 10) { q = P*420.; float f = fine(q); kH = f*.0006*n3(q) + .0012*big; kRough = mix(.38,.66,nz); }
  else if (part == 3) { q = P*260.; kH = fine(q)*.0003*n3(q); kRough = mix(.2,.46,nz); }
  else if (part == 9) { q = P*vec3(90.,600.,90.); kRough = mix(.13,.34,nz*nz) + .1*fine(q)*step(.8,n3(q)); }
  else if (part == 7) { q = P*900.; kH = fine(q)*.00022*n3(q); kRough = mix(.34,.56,nz); }
  else if (part == 14) { q = P*vec3(520.,130.,520.); kH = fine(q)*.0022*n3(q); }
  if (P.y < .62 && part < 7 && part != 4) { float s = smoothstep(.62,.05,P.y)*uWear; s = smoothstep(0.,.25,s)*smoothstep(.72-s*.45,.86-s*.3,n3(P*150.)*.6+n3(P*44.)*.4+s*.12); col = mix(col,vec3(.9,.94,.98),s*.85); kRough = mix(kRough,.6,s); kH += s*.002; }
}
diffuseColor.rgb = col;`;

export function uniformMaterial(team, info, { white, goalie, crest, kind, fur }) {
  const C = (v) => new THREE.Color(v), c1 = C(team.c1), c2 = C(team.c2), c3 = C(team.c3), W = C('#eceef0'), lum = c1.r * .3 + c1.g * .59 + c1.b * .11;
  const U = { uBase: { value: white ? W : c1 }, uStripe: { value: white ? c1 : c2 }, uAccent: { value: white ? c2 : (lum > .5 ? C('#16181d') : c3) }, uTeam: { value: c1 }, uTeam2: { value: c2 }, uPants: { value: c1.clone().multiplyScalar(white ? .8 : .42) },
    uSock: { value: white ? W : c1 }, uGlove: { value: white ? c1 : c1.clone().multiplyScalar(.55) }, uHelmet: { value: white ? W : c1 }, uSkin: { value: C(SKINS[info.skin]) }, uHair: { value: C(HAIRS[info.hair]) }, uIris: { value: C(['#3b2a1a', '#2f5d7a', '#3f5a34'][info.num % 3]) },
    uBeard: { value: info.beard || 0 }, uFem: { value: info.f ? 1 : 0 }, uStyle: { value: team.style }, uGoalie: { value: goalie ? 1 : kind === 'crew' ? 2 : kind === 'ref' ? 3 : 0 }, uFur: { value: C(fur || '#888888') }, uCrest: { value: crest }, uBack: { value: backTexture(info, team, white) }, uWear: WEAR };
  if (kind === 'ref') { U.uStyle.value = 4; for (const k of ['uPants', 'uGlove', 'uHelmet', 'uStripe']) U[k].value = C('#0e0f12'); } if (kind === 'linesman') { U.uStyle.value = 4; for (const k of ['uPants', 'uGlove', 'uHelmet', 'uStripe']) U[k].value = C('#0e0f12'); }
  if (kind === 'crew') { U.uPants.value = C('#14161b'); U.uGlove.value = C('#14161b'); U.uStyle.value = 0; }
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: .75 }); m.userData.U = U;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; uniform float uFem;\n#ifdef BAKED\nattribute vec3 aRest,aRN;\n#endif\n varying float vPart; varying vec3 vRest; varying vec3 vRN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart=aPart; \n#ifdef BAKED\nvRest=aRest; vRN=aRN;\n#else\nvRest=position; vRN=normal;\n#endif\nif (aPart > 18.5 && uFem < .5) transformed = vec3(0.,1.55,-.02);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vPart; varying vec3 vRest; varying vec3 vRN; uniform vec3 uBase,uStripe,uAccent,uTeam,uTeam2,uPants,uSock,uGlove,uHelmet,uSkin,uHair,uIris,uFur; uniform float uBeard; uniform int uStyle,uGoalie; uniform sampler2D uCrest,uBack;
      uniform float uWear; float kRough,kMetal,kGlow,kH; float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));} float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);} float fine(vec3 q){return 1.-smoothstep(.25,.9,max(fwidth(q.x),max(fwidth(q.y),fwidth(q.z))));} float B(float a,float b,float v){float w=max(fwidth(v),.0004);return smoothstep(a-w,a+w,v)*(1.-smoothstep(b-w,b+w,v));}`)
      .replace('#include <color_fragment>', FRAG_COLOR).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kMetal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition),r1=cross(dy,normal),r2=cross(normal,dx); float det=dot(dx,r1); normal=normalize(abs(det)*normal-sign(det)*(dFdx(kH)*r1+dFdy(kH)*r2)); }`)
      .replace('#include <opaque_fragment>', 'float rimL = pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); outgoingLight += diffuseColor.rgb*rimL*.35;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'k2-uniform'; m.userData.baked = () => { const b = m.clone(); b.onBeforeCompile = m.onBeforeCompile; b.defines = { ...b.defines, BAKED: '' }; b.customProgramCacheKey = () => 'k2-uniform-baked'; return b; }; m.userData.dispose = () => { U.uBack.value.dispose(); m.dispose(); }; return m;
}

/* ---------- stick ---------- */
export function stickMesh(goalie, col) {
  const g = new THREE.Group(), L = goalie ? 1.18 : 1.42, mk = (geo, c, r = .45, m = 0) => { const o = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m })); o.castShadow = true; o.layers.enable(1); g.add(o); return o; };
  mk(new THREE.BoxGeometry(.021, L, .031).translate(0, L / 2, 0), '#17191e', .3); mk(new THREE.BoxGeometry(.0225, L * .3, .0325).translate(0, L * .52, 0), col, .3); mk(new THREE.BoxGeometry(.026, .17, .036).translate(0, L - .08, 0), '#e9e9e9', .9); mk(new THREE.SphereGeometry(.022, 10, 8).translate(0, L, 0), '#e9e9e9', .9);
  if (goalie) mk(new THREE.BoxGeometry(.024, .62, .088).translate(0, .33, 0), '#f2f2f2', .5);
  const len2 = goalie ? .37 : .31, hh = goalie ? .1 : .072, b = new THREE.BoxGeometry(.012, hh, len2, 1, 3, 18), a = b.attributes.position;
  for (let i = 0; i < a.count; i++) { let z = a.getZ(i) + len2 / 2, y = a.getY(i), x = a.getX(i); const t = z / len2; x += .035 * t * t; y *= 1 - .3 * Math.max(0, t - .75) * 4 * .5; y += hh / 2; a.setXYZ(i, x, y * .707 - z * .707 + .012, y * .707 + z * .707); }
  b.computeVertexNormals(); mk(b, goalie ? '#f0f0f0' : '#0d0e11', .85); return g;
}

function shovel(col) { const g = new THREE.Group(), mk = (geo, c, r = .5, m = 0) => { const o = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, side: THREE.DoubleSide })); o.castShadow = true; o.layers.enable(1); g.add(o); }; mk(new THREE.CylinderGeometry(.016, .016, 1.4, 12).translate(0, .7, 0), '#c9ced4', .3, .8); const b = new THREE.CylinderGeometry(.3, .3, .95, 24, 1, true, -.5, 1).rotateZ(Math.PI / 2).translate(0, 0, -.3); b.rotateX(.4); mk(b, col, .35); return g; }

/* ---------- pose ---------- */
const v = () => new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const t1 = v(), t2 = v(), t3 = v(), mA = new THREE.Matrix4(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qC = new THREE.Quaternion(), eul = new THREE.Euler();
const basisQ = (dir, pole, out) => { t1.copy(dir).normalize(); t3.crossVectors(t1, pole); if (t3.lengthSq() < 1e-8) t3.set(1, 0, 0); t3.normalize(); t2.crossVectors(t3, t1); mA.makeBasis(t3, t1, t2); return out.setFromRotationMatrix(mA); };
const REST = {}; { const a = new THREE.Vector3(...A), am = a.clone().setX(-A[0]), z = new THREE.Vector3(0, 0, 1);
  REST.armL = basisQ(a, z, new THREE.Quaternion()).clone().invert(); REST.armR = basisQ(am, z, new THREE.Quaternion()).clone().invert(); REST.leg = basisQ(new THREE.Vector3(0, -1, 0), z, new THREE.Quaternion()).clone().invert(); }
const mix = (a, b, t) => a + (b - a) * t;
function solve(root, target, l1, l2, pole, mid) { // two-bone IK, writes the middle joint and clamps target
  const d = t1.subVectors(target, root), L = clamp(d.length(), Math.abs(l1 - l2) + .02, (l1 + l2) * .999); d.normalize(); target.copy(root).addScaledVector(d, L);
  const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); t2.copy(pole).addScaledVector(d, -pole.dot(d)); if (t2.lengthSq() < 1e-7) t2.set(0, 0, 1); t2.normalize(); return mid.copy(root).addScaledVector(d, a).addScaledVector(t2, h);
}
export const ANIM_KEYS = ['x', 'z', 'rot', 'speed', 'stride', 'fwd', 'side', 'roll', 'charge', 'shot', 'pass', 'check', 'down', 'celeb', 'bfly', 'reach', 'reachY', 'dangle', 'look', 'ready', 'hop', 'fight', 'pl', 'pr', 'hurt', 'guard', 'celly', 'stand', 'sig', 'dance', 'mask', 'walk', 'sit', 'bump', 'edge', 'brake', 'tap', 'sx', 'sz', 'sk', 'snag', 'mc', 'mt', 'mw'];
/** Ice crystals gathered on skates and socks as a period wears on; shared by every uniform. */
export const WEAR = { value: 0 };
export const newAnim = () => Object.fromEntries(ANIM_KEYS.map((k) => [k, 0]));

const D0 = new THREE.Vector3();
const REST_AT = JOINTS.map((j) => new THREE.Vector3(...j)), mq = new THREE.Quaternion(), DOWN = new THREE.Vector3(0, -1, 0), ARM_L = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...A).normalize(), DOWN), ARM_R = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(-A[0], A[1], 0).normalize(), DOWN);
export const DANCES = ['salsa', 'charleston', 'chicken', 'kazatsky', 'breakdance'];
export class Athlete {
  constructor(bodies, team, info, { white, goalie, crest, detail, kind = null, fur }) {
    this.kind = kind; this.goalie = goalie; this.hand = info.hand; this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.root.scale.setScalar(SCALE * (info.f ? .955 : 1) * (goalie ? 1.02 : .97 + (info.num % 7) * .01));
    this.bones = JOINTS.map((j) => { const b = new THREE.Bone(); b.position.set(...j); this.body.add(b); return b; });
    const sk = new THREE.Skeleton(this.bones, JOINTS.map((j) => new THREE.Matrix4().makeTranslation(-j[0], -j[1], -j[2]))); this.skeleton = sk;
    this.mat = uniformMaterial(team, info, { white, goalie, crest, kind, fur });
    const add = (g, layer, sh) => { const m = new THREE.SkinnedMesh(g, this.mat); m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.layers.set(layer); m.castShadow = true; m.receiveShadow = sh; this.body.add(m); return m; };
    // Layer 0: hero mesh for the main camera. Layer 1: light mesh for planar reflection and shadows.
    this.geo = bodies; this.hi = add(bodies.hi, 0, true); this.lo = add(bodies.lo, 1, false);
    this.stick = kind === 'crew' ? shovel(team.c1) : kind ? new THREE.Group() : stickMesh(goalie, team.c1); this.body.add(this.stick);
    if (!goalie && detail && !kind) { const g = new THREE.SphereGeometry(.118, 28, 10, Math.PI * .5 - 1.12, 2.24, Math.PI * .43, .5); g.scale(.9, 1.02, 1.08); this.visor = new THREE.Mesh(g, Athlete.visorMat); this.visor.position.set(0, 1.765 - 1.62, -.002); this.bones[HEAD].add(this.visor); }
    this.J = JOINTS.map((j) => new THREE.Vector3(...j)); this.T = Array.from({ length: 10 }, v);
  }
  dispose() { this.mat.userData.dispose(); this.skeleton.dispose(); this.stick.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); this.visor?.geometry.dispose(); this.root.removeFromParent(); }
  /** Blend the built pose towards captured movement. The stick stays in the hand that held it. */
  capture(a) {
    const id = Math.round(a.mc), one = id === CLIP.backflip || id === CLIP.sideflip, { Q, hip } = sample(id, a.mt, !one), w = ss(0, 1, a.mw), B = this.bones, J = this.J, M = this.Mp ||= JOINTS.map(() => new THREE.Vector3()), R = this.Mq ||= JOINTS.map(() => new THREE.Quaternion()), held = this.stick.visible && (!this.kind || this.kind === 'crew'), hold = this.hand > 0 ? HA : HA + 3;
    if (held) { const b = B[hold]; this.sp ||= new THREE.Vector3(); this.sq ||= new THREE.Quaternion(); mq.copy(b.quaternion).invert(); this.sp.copy(this.stick.position).sub(b.position).applyQuaternion(mq); this.sq.copy(this.stick.quaternion).premultiply(mq); }
    R[HIPS].copy(Q[0]); R[SPINE].copy(Q[1]); R[CHEST].copy(Q[2]); R[HEAD].copy(Q[3]); R[NECK].copy(Q[2]).slerp(Q[3], .5); for (let k = 0; k < 3; k++) { R[UA + k].copy(Q[4 + k]).multiply(ARM_L); R[UA + 3 + k].copy(Q[7 + k]).multiply(ARM_R); R[TH + k].copy(Q[10 + k]); R[TH + 3 + k].copy(Q[13 + k]); }
    M[HIPS].copy(hip); const at = (i, p) => M[i].copy(REST_AT[i]).sub(REST_AT[p]).applyQuaternion(R[p]).add(M[p]); at(SPINE, HIPS); at(CHEST, SPINE); at(NECK, CHEST); at(HEAD, NECK); M[HEAD].lerp(M[NECK], .42); for (const o of [0, 3]) { at(UA + o, CHEST); at(FA + o, UA + o); at(HA + o, FA + o); at(TH + o, HIPS); at(SHN + o, TH + o); at(FT + o, SHN + o); }
    const low = Math.min(M[FT].y, M[FT + 3].y), fix = Math.max(0, .125 - low) - (one || id === CLIP.breakdance || id === CLIP.hops || id === CLIP.kazatsky ? 0 : Math.max(0, Math.min(.12, low - .14)));
    const free = a.bump > .02 ? (this.hand > 0 ? UA + 3 : UA) : -9;
    for (let i = 0; i < JOINTS.length; i++) { if (i >= free && i < free + 3) { const k = w * (1 - Math.min(1, a.bump * 1.3)); M[i].y += fix; B[i].position.lerp(M[i], k); B[i].quaternion.slerp(R[i], k); continue; } M[i].y += fix; B[i].position.lerp(M[i], w); B[i].quaternion.slerp(R[i], w); }
    if (held) { const b = B[hold]; this.stick.position.copy(this.sp).applyQuaternion(b.quaternion).add(b.position); this.stick.quaternion.copy(b.quaternion).multiply(this.sq); }
  }
  /** Swap in the subdivided body when the camera is close. */
  close(on) { const g = on && this.geo.sub || this.geo.hi; if (this.hi.geometry !== g) this.hi.geometry = g; }
  set(i, q) { this.bones[i].position.copy(this.J[i]); this.bones[i].quaternion.copy(q); }
  limb(i, target, l1, l2, pole, rest, endQ) { // i = upper bone index
    const J = this.J, a = J[i], b = J[i + 1], c = J[i + 2]; c.copy(target); solve(a, c, l1, l2, pole, b);
    const crease = i < TH ? -1 : 1, bend = this.T[9].copy(b).sub(this.T[8].copy(a).add(c).multiplyScalar(.5)); if (bend.lengthSq() < 1e-6) bend.copy(pole); bend.multiplyScalar(crease);
    basisQ(t1.subVectors(b, a).clone(), bend, qA).multiply(rest); this.set(i, qA); basisQ(t1.subVectors(c, b).clone(), bend, qB).multiply(rest); this.set(i + 1, qB); this.set(i + 2, endQ || qB);
  }
  /** Build the full pose from a small animation state (so replays only store that state). */
  pose(a, time) {
    const J = this.J, T = this.T, h = this.hand, G = this.goalie, wk = a.walk, sit = a.sit, run = clamp(a.speed / 9, 0, 1) * (1 - wk) * (1 - sit), st = a.stride, B = a.bfly, knee = a.celeb * (a.celly > .5 && a.celly < 1.5 && !G ? 1 : 0), ride = a.celeb * (a.celly > 1.5 && a.celly < 2.5 && !G ? 1 : 0), live = 1 - Math.max(a.celeb, a.stand, wk, sit), breathe = Math.sin(time * 2.2 + h) * .006;
    const wind = a.charge * (1 - a.shot), rel = a.shot, chk = a.check, sw = Math.sin(st);
    // hips and spine
    let hipY = G ? mix(.79, .6, B) : mix(.88, .795, run) - chk * .05 - wind * .04; hipY += Math.abs(Math.cos(st)) * .025 * run + breathe; hipY = mix(hipY, G ? .92 : .9, a.celeb * .8); hipY = mix(hipY, .93, a.stand); hipY = mix(hipY, .92 + Math.abs(Math.cos(st)) * .025, wk); hipY = mix(hipY, .6 + breathe, sit); hipY = mix(hipY, .56, knee); hipY += a.dance * Math.abs(Math.sin(time * 5.2)) * .05 - a.hurt * .04;
    let lean = G ? mix(.62, .34, B) : mix(.42, .74, run) + chk * .25 - wind * .1 + rel * .12; lean = mix(lean, .06, a.celeb); lean = mix(lean, .03, a.stand); lean = mix(lean, .1, wk); lean = mix(lean, .3 + Math.sin(time * .6 + h) * .05, sit); lean = mix(lean, .2 - a.hurt * .55, a.fight); lean = mix(lean, -.12, knee); lean -= a.brake * .22 * live; hipY -= (a.brake * .09 + Math.abs(a.edge) * .045) * live;
    const twist = (h * (wind * .75 - rel * .55) + sw * .16 * run) * live + a.fight * (a.pr - a.pl) * .7 + a.dance * Math.sin(time * 5.2) * .3 + wk * sw * .1, hz = -Math.sin(lean) * .2;
    J[HIPS].set(sw * .035 * run + a.dance * Math.sin(time * 5.2) * .07, hipY, hz);
    qA.setFromEuler(eul.set(lean * .45, twist * .25, -sw * .05 * run)); this.set(HIPS, qA); const at = (i, from, q) => J[i].set(JOINTS[i][0] - JOINTS[from][0], JOINTS[i][1] - JOINTS[from][1], JOINTS[i][2] - JOINTS[from][2]).applyQuaternion(q).add(J[from]);
    at(TH, HIPS, qA); at(TH + 3, HIPS, qA); at(SPINE, HIPS, qA);
    qB.setFromEuler(eul.set(lean * .85, twist * .6, 0, 'YXZ')); this.set(SPINE, qB); at(CHEST, SPINE, qB);
    qC.setFromEuler(eul.set(lean, twist, 0, 'YXZ')); this.set(CHEST, qC); at(NECK, CHEST, qC); at(UA, CHEST, qC); at(UA + 3, CHEST, qC); const chest = qC.clone();
    qB.setFromEuler(eul.set(lean * .5, twist * .4 + a.look * .4, 0, 'YXZ')); this.set(NECK, qB); at(HEAD, NECK, qB); J[HEAD].lerp(J[NECK], .42); qB.setFromEuler(eul.set(mix(.14, -.18, a.celeb) - a.hurt * .6 + a.dance * Math.sin(time * 10.4) * .1, a.look * .9, 0, 'YXZ')); this.set(HEAD, qB);
    // legs: glide leg stays under the body, push leg drives out and back, then recovers low
    for (const s of [1, -1]) {
      const i = s > 0 ? TH : TH + 3, ph = Math.sin(st * 1 + (s > 0 ? 0 : Math.PI)), c = Math.cos(st + (s > 0 ? 0 : Math.PI)), push = Math.max(0, ph) * run, lift = push > .02 && c < 0 ? push : 0, f = T[0], k = T[1];
      const w = G ? .3 : mix(.2, .15, run) + chk * .06; f.set(s * (w + push * .36) + a.side * push * .1, .13 + lift * .085, mix(.02, .1, run) - push * .46 * a.fwd - (G ? .04 : 0)); let yaw = s * (.12 + push * .75), pit = push * .32 * a.fwd;
      if (wind + rel > 0) { f.z += (s === h ? -.22 : .16) * Math.max(wind, rel); f.y += s === h && rel > .3 ? (rel - .3) * .22 : 0; }
      k.set(s * .28, 0, 1); if (B > 0) { f.set(mix(f.x, s * .56, B), mix(f.y, .15, B), mix(f.z, -.12, B)); k.set(s * mix(.28, -.12, B), -.4 * B, 1); yaw = mix(yaw, s * 1.25, B); pit = B * .4; }
      if (run > 0 && !G) { // crossovers: the outside skate steps over, the inside one drives under
        const e = a.edge * run * live; if (s * e < 0) { const o = Math.max(0, -c); f.x += e * .42 * o; f.y += Math.abs(e) * .1 * o; f.z += Math.abs(e) * .12 * o; } else f.x -= e * .2 * Math.max(0, ph); }
      if (a.brake > .01) { const b = a.brake * live, r = 1.15 * h * b, cr = Math.cos(r), sr = Math.sin(r), x = s * .19 * b + f.x * (1 - b), z = (s * h > 0 ? .06 : -.06) * b + f.z * (1 - b); f.set(x * cr + z * sr, mix(f.y, .125, b), z * cr - x * sr + .2 * b); k.set(k.x * cr + k.z * sr, 0, k.z * cr - k.x * sr); yaw = mix(yaw, 0, b) + r; pit *= 1 - b; }
      if (wk > 0) { f.lerp(D0.set(s * .12, .13 + Math.max(0, -ph) * .11, .02 + c * .25), wk); k.lerp(D0.set(s * .12, 0, 1), wk); yaw = mix(yaw, s * .14, wk); pit = mix(pit, -c * .14 * Math.max(0, -ph), wk); }
      if (sit > 0) { f.lerp(D0.set(s * .2, .13, .36 + (s === h ? .06 : 0)), sit); k.lerp(D0.set(s * .3, .5, 1), sit); yaw = mix(yaw, s * .3, sit); pit *= 1 - sit; }
      if (knee > 0) { if (s === h) f.lerp(k.set(s * .16, .13, .34), knee); else f.lerp(k.set(s * .13, .17, -.5), knee); k.set(s * .2, s === h ? .4 : -.8, 1); pit = s === h ? 0 : knee * 1.2; yaw *= 1 - knee; }
      if (a.fight > 0) { f.x = mix(f.x, s * .23, a.fight); f.z = mix(f.z, s * .14, a.fight); }
      if (a.dance > 0) f.y += a.dance * Math.max(0, Math.sin(time * 5.2 + (s > 0 ? 0 : Math.PI))) * .16;
      if (a.celeb > .3 && !G && knee < .1) { const cl = Math.max(0, Math.sin(time * 6 + s)) * .1 * a.celeb; f.y += cl; }
      qA.setFromEuler(eul.set(pit, yaw, 0, 'YXZ')); this.limb(i, f, .42, .39, k, REST.leg, qA);
    }
    // stick: blade heel (Bd) and butt-end (Tp) targets
    const Bd = T[2], Tp = T[3], D = T[4];
    if (this.kind === 'crew') { Bd.set(0, .02, 1.0); Tp.set(0, 1.0, .2); if (a.celeb > 0) { Bd.lerp(D.set(0, .02, .5), a.celeb); Tp.lerp(D.set(0, 1.4, .4), a.celeb); } } else if (G) { Bd.set(h * .2, .01, mix(.5, .46, B)); Tp.set(h * .5, .95, .16); if (a.celeb > 0) { Bd.lerp(D.set(h * .5, 1.7, .5), a.celeb); Tp.lerp(D.set(h * .5, 2.5, .3), a.celeb); } } else {
      Bd.set(h * .3 + a.dangle * .16, .008, .9); Tp.set(-h * .16 + a.dangle * .05, .985, .28);
      if (a.sk > .01) { const w = a.sk * live, bx = a.sx - h * .1, bz = a.sz - .1; Tp.x += (bx - Bd.x) * .28 * w; Tp.z += (bz - Bd.z) * .18 * w; Bd.x = mix(Bd.x, bx, w); Bd.z = mix(Bd.z, bz, w); }
      const wx = wind * wind * (3 - 2 * wind); Bd.lerp(D.set(h * .95, .35 + wx * .95, -.62), wx * live); Tp.lerp(D.set(-h * .08, 1.02, .42), wx);
      const r = rel > .7 ? 0 : Math.sin(Math.min(1, (.7 - rel) / .7) * Math.PI); if (rel > 0) { Bd.lerp(D.set(-h * .42, .28 + .75 * r, 1.05), r); Tp.lerp(D.set(h * .02, 1.0, .5), r); }
      if (a.pass > 0) Bd.x -= h * Math.sin(a.pass * Math.PI) * .3; if (chk > 0) { Bd.lerp(D.set(h * .6, .8, .55), chk); Tp.lerp(D.set(-h * .5, 1.12, .42), chk); }
      if (a.stand > 0) { Bd.lerp(D.set(-h * .34, .01, .3), a.stand); Tp.lerp(D.set(-h * .3, 1.42, .12), a.stand); }
      if (ride > 0) { Bd.lerp(D.set(0, .5, -.75), ride); Tp.lerp(D.set(0, .98, .5), ride); } else if (a.celeb > 0) { Bd.lerp(D.set(h * .62, 2.55 + Math.sin(time * 5) * .05, .5), a.celeb); Tp.lerp(D.set(h * .42, 1.45, .12), a.celeb); }
    }
    if (wk > 0 && this.kind !== 'crew') { Bd.lerp(D.set(h * .36, .3 + sw * .02, .82), wk); Tp.lerp(D.set(h * .34, .92, -.4), wk); }
    if (sit > 0 && this.kind !== 'crew') { Bd.lerp(D.set(h * .05, .012, .74), sit); Tp.lerp(D.set(0, 1.3, .36), sit); }
    const L = G ? 1.18 : 1.42; D.subVectors(Tp, Bd).normalize(); // D = up the shaft
    const out = T[5].copy(D).negate().setY(0); if (out.lengthSq() < .02) out.set(0, 0, 1); basisQ(D, out, qA); this.stick.position.copy(Bd); this.stick.quaternion.copy(qA);
    const grip = (i, dist, side) => { // put a hand on the shaft
      const target = T[6].copy(Bd).addScaledVector(D, dist), dir = T[7].subVectors(target, J[i]).normalize(), pole = new THREE.Vector3(side * .75, -.55, -.45), rest = side > 0 ? REST.armL : REST.armR;
      target.addScaledVector(dir, -.085); this.limb(i, target, .29, .26, pole, rest); const fd = T[7].subVectors(J[i + 2], J[i + 1]).normalize(), z = D.clone(); if (z.dot(t1.set(0, 0, 1).applyQuaternion(this.bones[i + 1].quaternion)) < 0) z.negate();
      basisQ(fd, z, qB).multiply(rest); this.bones[i + 2].quaternion.copy(qB);
    };
    const free = (i, x, y, z, side) => this.limb(i, T[6].set(x, y, z), .29, .26, new THREE.Vector3(side * .7, -.6, -.4), side > 0 ? REST.armL : REST.armR);
    const bi = h > 0 ? UA : UA + 3, ti = h > 0 ? UA + 3 : UA;
    this.stick.visible = a.fight < .5 && !(this.kind && this.kind !== 'crew'); const FI = a.fight > .5 || (this.kind && this.kind !== 'crew');
    if (FI) {
      for (const s of [1, -1]) { const i = s > 0 ? UA : UA + 3, pu = s > 0 ? a.pl : a.pr; let x = s * .3, y = .92 + sw * s * .05 * run, z = .14 + sw * s * .16 * run; const M = (ax, ay, az, k) => { x = mix(x, ax, k); y = mix(y, ay, k); z = mix(z, az, k); };
        if (a.fight > 0) { const e = Math.sin(Math.min(1, pu * 1.15) * Math.PI); M(s * .17, 1.36 + Math.sin(time * 6 + s) * .02, .34, a.fight); M(s * .1, 1.55, .3, a.guard); M(-s * .02, 1.5, .74, e); if (pu > .75) M(s * .32, 1.3, .02, (pu - .75) * 2); }
        if (sit > 0) M(s * .24, .72, .3, sit); if (a.sig > 0 && s === 1) M(.2, 2.05, .06, a.sig); if (a.tap > 0 && s === 1) M(.06, 1.3, .62, a.tap); if (a.celeb > 0) M(s * .4, 1.75 + Math.sin(time * 8 + s) * .12, .2, a.celeb); if (a.dance > 0) { const w = Math.sin(time * 5.2 + s); M(s * .46, 1.45 + w * .38, .22 + w * .1, a.dance); } this.limb(i, T[6].set(x, y, z), .29, .26, new THREE.Vector3(s * .75, -.6, -.35), s > 0 ? REST.armL : REST.armR); }
    } else if (this.kind === 'crew') { grip(ti, 1.3, -h); grip(bi, .85, h); if (a.celeb > .5) free(bi, h * .42, 1.7 + Math.sin(time * 9) * .1, .2, h); }
    else if (a.stand > .5) { if (G) grip(bi, .66, h); else grip(ti, 1.12, -h); const f = G ? ti : bi, o = G ? -h : h; free(f, o * .02, 1.27, .235, o); }
    else if (knee > .5) { grip(ti, L * .5, -h); free(bi, h * .3, 1.35 + Math.sin(time * 7) * .22, .36, h); } else if (ride > .5) { grip(ti, L - .2, -h); free(bi, h * .5, 1.66 + Math.sin(time * 8) * .12, .0, h); }
    else if (sit > .5) { grip(ti, L * .72, -h); grip(bi, L * .58, h); }
    else if (wk > .5) { grip(bi, L * .56, h); if (a.bump > .02) free(ti, -h * mix(.34, .52, a.bump), mix(.9, 1.42, a.bump), mix(.1, .46, a.bump), -h); else free(ti, -h * .34, .9 + Math.abs(sw) * .03, .08 + sw * .2 * h, -h); }
    else if (G) { const r = a.reach * h, up = clamp(a.reachY, .3, 1.5) / SCALE; grip(bi, .66, h); const c = Math.max(0, -r); const sn = Math.sin(clamp(a.snag, 0, 1) * Math.PI * .5), up2 = Math.max(up, 1.12); free(ti, -h * mix(mix(.46, .72, c), .6, sn), mix(mix(mix(.86, .72, B), up, c), up2 + .22 * Math.max(0, a.snag - .7), sn) + a.celeb * .7, mix(mix(.34, .3, c), .4, sn), -h); } else {
      grip(ti, mix(L - .07, L * .5, a.celeb), -h); if (a.celeb > .5) free(bi, h * .34, 1.5 + a.celeb * .42, .16, h); else grip(bi, mix(L * .62, L * .5, wind), h);
      if (Math.abs(a.tap) > .05) { const sd = Math.sign(a.tap), e = Math.abs(a.tap), i = sd > 0 ? UA : UA + 3; grip(i === bi ? ti : bi, L * .6, -sd); free(i, sd * mix(.36, .74, e), mix(1, 1.42, e), .2, sd); } // glove out to the bench
      else if (a.celeb > .5) { grip(bi, L * .5, h); free(ti, -h * .42, 1.62 + Math.sin(time * 9) * .06, .22, -h); }
    }
    if (a.mw > .01 && a.mc > .5) this.capture(a);
    // whole-body transform: carve lean, dive and falls
    this.root.position.set(a.x, a.hop + a.dance * Math.max(0, Math.sin(time * 10.4)) * .05 * (1 - a.mw), a.z); this.root.rotation.y = a.rot; const fall = a.down > .55 ? 1 : ss(0, .55, a.down);
    this.body.rotation.set(-fall * 1.42, 0, a.roll - (G ? a.reach * .3 * B : 0)); this.body.position.set(G ? a.reach * .1 : 0, fall * .17, fall * .75);
  }
}
Athlete.visorMat = new THREE.MeshStandardMaterial({ color: '#cfe4f5', transparent: true, opacity: .3, roughness: .04, metalness: .2, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false });

/** Ease the display state towards the simulation. */
export function animate(a, p, k, dt) {
  const f = (r) => 1 - Math.exp(-dt * r), sp = Math.hypot(p.vx, p.vz), s = Math.sin(p.rot), c = Math.cos(p.rot), fw = p.vx * s + p.vz * c, sd = p.vx * c - p.vz * s;
  a.x = p.x; a.z = p.z; let d = (p.rot - a.rot) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; a.rot += d * f(20);
  const pushing = Math.hypot(p.wx, p.wz) > .15 && p.down < .05 ? 1 : .25; a.speed += (sp * pushing - a.speed) * f(5); a.stride += dt * (3.6 + a.speed * .55) * (a.speed > .5 ? 1 : .1); a.fwd += (clamp(fw / 5, -1, 1) - a.fwd) * f(6); a.side += (clamp(sd / 5, -1, 1) - a.side) * f(6);
  a.edge += ((p.edge || 0) - a.edge) * f(12); a.brake += ((p.brake || 0) - a.brake) * f(14); p.snag = Math.max(0, (p.snag || 0) - dt * .7); a.snag += (p.snag - a.snag) * f(24); a.tap += ((p.tap || 0) - a.tap) * f(16);
  a.roll += (clamp(-d * 4 * Math.min(1, sp / 7) - sd * .02 - a.edge * .34, -.52, .52) - a.roll) * f(9);
  { const dx = k.x - p.x, dz = k.z - p.z, S = Math.sin(a.rot), C = Math.cos(a.rot), lx = (dx * C - dz * S) / SCALE, lz = (dx * S + dz * C) / SCALE, on = p.role && !(k.y > .5) && !k.caught && p.charge < .1 && !(p.shotT > 0) && !(p.passT > 0) && lz > .25 && Math.hypot(lx, lz) < 1.75; a.sk += ((on ? 1 : 0) - a.sk) * f(on ? 14 : 7); if (on) { a.sx += (clamp(lx, -.95, .95) - a.sx) * f(k.owner === p ? 40 : 16); a.sz += (clamp(lz, .55, 1.4) - a.sz) * f(k.owner === p ? 40 : 16); } }
  a.charge += (p.charge - a.charge) * f(p.charge ? 14 : 30); a.shot = clamp(p.shotT / .5, 0, 1); a.pass = clamp(p.passT / .3, 0, 1); a.check += ((p.checkT > .05 ? 1 : 0) - a.check) * f(16); a.down = p.down > .55 ? Math.min(1, a.down + dt * 5) : Math.min(a.down, p.down);
  a.celeb += (p.celeb - a.celeb) * f(5); a.bfly += ((p.role ? 0 : p.bfly) - a.bfly) * f(16); a.reach += ((p.role ? 0 : p.reach * p.dir) - a.reach) * f(16); a.reachY = p.reachY;
  a.hop = p.hop || 0; const F = p.fight || 0, pn = p.punch || 0; a.fight += (F - a.fight) * f(10); a.pl = p.fist > 0 ? pn : 0; a.pr = p.fist < 0 ? pn : 0; a.hurt += ((p.hurt || 0) - a.hurt) * f(24); a.guard += ((p.block > 0 ? 1 : 0) - a.guard) * f(18); a.celly = p.celly || 0; a.stand += ((p.stand || 0) - a.stand) * f(5); a.sig += ((p.sig || 0) - a.sig) * f(8); a.dance += ((p.dance || 0) - a.dance) * f(6); a.walk += ((p.walk || 0) - a.walk) * f(9); a.sit += ((p.sit || 0) - a.sit) * f(3.2); a.bump += ((p.bump || 0) - a.bump) * f(9); if (p.walk) a.stride += dt * sp * 3.4 - dt * (3.6 + a.speed * .55) * (a.speed > .5 ? 1 : .1);
  { // captured movement: walking off the ice, celebrating, dancing
    const c = p.clip ? CLIP[p.clip] : p.walk && !p.sit ? CLIP.walk : p.celeb && p.role && p.celly === 3 ? CLIP.happy : p.celeb && p.role && p.celly === 4 ? CLIP.hops : 0, on = c && !(p.sit || p.fight || p.down > .05), walk = Math.round(a.mc) === CLIP.walk;
    if (on && a.mc !== c) { if (a.mw < .06 || !a.mc) { a.mc = c; a.mt = c === CLIP.walk ? (p.id || 0) * .37 : 0; } a.mw += (0 - a.mw) * f(12); } else a.mw += ((on ? walk ? clamp(sp * 1.5, 0, 1) : 1 : 0) - a.mw) * f(on ? 9 : 7);
    a.mt += walk ? dt * sp / (STRIDE * SCALE) * DUR('walk') : dt;
  }
  a.dangle += ((k.owner === p ? Math.sin(p.dT = (p.dT || 0) + dt * 9) * Math.min(1, sp / 5) : 0) - a.dangle) * f(12);
  let lk = Math.atan2(k.x - p.x, k.z - p.z) - a.rot; lk = Math.atan2(Math.sin(lk), Math.cos(lk)); a.look += (clamp(lk, -1, 1) * (k.owner === p ? .15 : .8) - a.look) * f(6);
}
