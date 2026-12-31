// The arena: hardwood, hoops, seating bowl with an instanced crowd, jumbotron, LEDs.
import { Leavers, twinkles } from './vibe.js';
import { mirror, mirrorU } from './post.js';
import * as T from 'three';
import { Net } from './cords.js';
import { pack } from './assets.js';
import { Human, shade } from './human.js';
import { Animator, clamp, lerp } from './anim.js';
import { teams, logo, nick, abbr, city } from './data.js';
import { ringAt, ringLen, TIERS, SECTIONS, PORTS, PORT_W, SKY } from './ring.js';
import { concourse } from './concourse.js';
import { woodSurface, ballSurface } from './surface.js';
import { kit, tunnelTex } from './kit.js';
import { Air, shaftMat } from './air.js';
import { Rafters } from './rafters.js';
import { Partners, ad, mark, arenaName, partners } from './sponsors.js';

export const COURT = { L: 14.3256, W: 7.62, RIMX: 12.7254, RIMY: 3.05, R3: 7.239, C3: 6.7056, FT: 8.5344, KEY: 2.4384, BOARD: 13.105 };
const PI = Math.PI,
  css = c => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
const cv = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};
const ctex = (c, rep) => {
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  if (rep) {
    t.wrapS = t.wrapT = T.RepeatWrapping;
  }
  return t;
};
export const FONT = '"Barlow Condensed","Arial Narrow","Roboto Condensed",Impact,system-ui,sans-serif';
const rng = s => () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;

export function courtCanvas({ team = 0, color = 0x224488, accent = 0xffc72c, scale = 64, practice = false }) {
  const W = 32,
    H = 19,
    [c, x] = cv(W * scale, H * scale),
    s = scale,
    r = rng(team + 9),
    X = v => (v + W / 2) * s,
    Y = v => (v + H / 2) * s,
    ink = '#fdfbf5',
    main = css(color);
  x.fillStyle = '#c99a62';
  x.fillRect(0, 0, c.width, c.height);
  const ph = 0.057 * s * 1.3; // hardwood strips
  for (let y = 0, i = 0; y < c.height; y += ph, i++)
    for (let px = -r() * 2 * s; px < c.width;) {
      const len = (0.7 + r() * 1.5) * s,
        v = r();
      x.fillStyle = `rgba(${v > 0.5 ? '255,226,170' : '96,52,18'},${0.03 + Math.abs(v - 0.5) * 0.2})`;
      x.fillRect(px, y, len, ph);
      x.fillStyle = 'rgba(60,30,8,.2)';
      x.fillRect(px, y, 1, ph);
      px += len;
    }
  x.fillStyle = 'rgba(70,36,10,.12)';
  for (let y = 0; y < c.height; y += ph) x.fillRect(0, y, c.width, 1);
  const L = COURT.L,
    B = COURT.W;
  // apron
  x.fillStyle = main;
  x.beginPath();
  x.rect(0, 0, c.width, c.height);
  x.rect(X(-L), Y(-B), 2 * L * s, 2 * B * s);
  x.fill('evenodd');
  x.globalAlpha = 0.1;
  x.fillStyle = '#fff';
  for (let i = -40; i < 60; i++) {
    x.beginPath();
    x.moveTo(i * s, 0);
    x.lineTo((i + 0.45) * s, 0);
    x.lineTo((i - 18.5) * s, c.height);
    x.lineTo((i - 18.95) * s, c.height);
    x.save();
    x.clip();
    x.beginPath();
    x.rect(0, 0, c.width, (H / 2 - B) * s);
    x.rect(0, Y(B), c.width, 2 * s);
    x.fill();
    x.restore();
  }
  x.globalAlpha = 1;
  for (const d of [-1, 1]) {
    x.fillStyle = main;
    x.globalAlpha = 0.93;
    x.fillRect(d < 0 ? X(-L) : X(COURT.FT), Y(-COURT.KEY), (L - COURT.FT) * s, 2 * COURT.KEY * s);
    x.globalAlpha = 0.14;
    x.beginPath();
    x.arc(X(d * COURT.RIMX), Y(0), COURT.R3 * s, 0, 7);
    x.save();
    x.clip();
    x.fillRect(X(-L), Y(-B), 2 * L * s, 2 * B * s);
    x.restore();
    x.globalAlpha = 1;
  }
  x.strokeStyle = ink;
  x.lineWidth = 0.055 * s;
  const line = (a, b, d, e) => {
      x.beginPath();
      x.moveTo(X(a), Y(b));
      x.lineTo(X(d), Y(e));
      x.stroke();
    },
    arc = (a, b, rr, u, v) => {
      x.beginPath();
      x.arc(X(a), Y(b), rr * s, u, v);
      x.stroke();
    };
  x.strokeRect(X(-L), Y(-B), 2 * L * s, 2 * B * s);
  line(0, -B, 0, B);
  // center mark
  x.fillStyle = main;
  x.beginPath();
  x.arc(X(0), Y(0), 1.83 * s, 0, 7);
  x.fill();
  arc(0, 0, 1.83, 0, 7);
  x.lineWidth = 0.1 * s;
  x.strokeStyle = css(accent);
  arc(0, 0, 1.68, 0, 7);
  x.strokeStyle = ink;
  x.lineWidth = 0.055 * s;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = ink;
  x.font = `${1.25 * s}px system-ui`;
  x.fillText(practice ? '🏀' : logo(teams[team][0]), X(0), Y(-0.3));
  x.font = `900 ${0.62 * s}px ${FONT}`;
  x.fillText(practice ? 'HOOP CITY' : abbr(team), X(0), Y(0.85));
  const co = Math.sqrt(COURT.R3 ** 2 - COURT.C3 ** 2),
    ang = Math.asin(COURT.C3 / COURT.R3);
  for (const d of [-1, 1]) {
    line(d * L, -COURT.C3, d * (COURT.RIMX - co), -COURT.C3);
    line(d * L, COURT.C3, d * (COURT.RIMX - co), COURT.C3);
    d > 0 ? arc(COURT.RIMX, 0, COURT.R3, PI - ang, PI + ang) : arc(-COURT.RIMX, 0, COURT.R3, -ang, ang);
    x.strokeRect(d < 0 ? X(-L) : X(COURT.FT), Y(-COURT.KEY), (L - COURT.FT) * s, 2 * COURT.KEY * s);
    d > 0 ? arc(COURT.FT, 0, 1.83, PI / 2, PI * 1.5) : arc(-COURT.FT, 0, 1.83, -PI / 2, PI / 2);
    x.setLineDash([0.35 * s, 0.3 * s]);
    d < 0 ? arc(-COURT.FT, 0, 1.83, PI / 2, PI * 1.5) : arc(COURT.FT, 0, 1.83, -PI / 2, PI / 2);
    x.setLineDash([]);
    d > 0 ? arc(COURT.RIMX, 0, 1.22, PI / 2, PI * 1.5) : arc(-COURT.RIMX, 0, 1.22, -PI / 2, PI / 2);
    for (const z of [-1, 1]) for (const o of [2.1, 3.0, 3.9, 4.8]) line(d * (L - o), z * COURT.KEY, d * (L - o), z * (COURT.KEY + 0.18));
    for (const z of [-1, 1]) line(d * (L - 8.53), z * B, d * (L - 8.53), z * (B - 0.9));
    x.save();
    x.translate(X(d * (L + 0.92)), Y(0));
    x.rotate((d * PI) / 2);
    x.fillStyle = ink;
    x.font = `900 ${1.05 * s}px ${FONT}`;
    x.fillText(practice ? 'WORK' : nick(team).split('').join(' '), 0, 0.06 * s, 13 * s);
    x.restore();
  }
  x.fillStyle = ink;
  x.font = `900 ${0.95 * s}px ${FONT}`;
  x.fillText(practice ? 'PRACTICE FACILITY' : city(team).toUpperCase(), X(-7.4), Y(B + 0.82), 11 * s);
  x.fillText(practice ? 'HOOP CITY' : arenaName(team), X(7.4), Y(B + 0.82), 11 * s);
  // Two partners on the wood, in the quiet corners by the far sideline.
  if (!practice)
    [-1, 1].forEach((d, i) => {
      const p = partners(team)[1 + i];
      x.globalAlpha = 0.92;
      ad(x, { ...p, i: ink, a: ink }, X(d * 4.3) - 1.7 * s, Y(-6.75), 3.4 * s, 0.9 * s, { bare: 1, name: p.name, tag: '' });
      x.globalAlpha = 1;
    });
  // scuffs and wear
  for (let i = 0; i < 260; i++) {
    x.strokeStyle = `rgba(40,24,10,${0.03 + r() * 0.05})`;
    x.lineWidth = 1 + r() * 2;
    const a = X((r() - 0.5) * 26),
      b = Y((r() - 0.5) * 14);
    x.beginPath();
    x.moveTo(a, b);
    x.quadraticCurveTo(a + (r() - 0.5) * 40, b + (r() - 0.5) * 40, a + (r() - 0.5) * 60, b + (r() - 0.5) * 60);
    x.stroke();
  }
  return c;
}

// ---- hoop ------------------------------------------------------------------
export class Hoop {
  constructor(d, color) {
    this.d = d;
    const g = (this.group = new T.Group()),
      M = (c, r = 0.5, m = 0) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m }),
      add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sh = true) => {
        const o = new T.Mesh(geo, mat);
        o.position.set(x, y, z);
        o.rotation.set(rx, ry, rz);
        o.castShadow = sh;
        o.receiveShadow = true;
        g.add(o);
        return o;
      };
    const steel = M(0x22262d, 0.35, 0.7),
      pad = M(color, 0.7),
      chrome = M(0xc9ced6, 0.25, 0.9),
      red = M(0xe4501c, 0.35, 0.35);
    add(new T.BoxGeometry(2.3, 0.5, 1.5, 1, 1, 1), pad, 17.35, 0.27, 0);
    add(new T.BoxGeometry(0.42, 1.9, 0.62), pad, 16.35, 1.3, 0, 0, 0, 0.12);
    add(new T.BoxGeometry(1.7, 0.1, 1.1), steel, 17.3, 0.56, 0);
    const tube = (a, b, r) => {
      const v = new T.Vector3().subVectors(b, a),
        o = add(new T.CylinderGeometry(r, r, v.length(), 14), steel, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize());
    };
    const P = (x, y, z) => new T.Vector3(x, y, z);
    for (const z of [-0.28, 0.28]) {
      tube(P(17.6, 0.5, z), P(15.6, 3.15, z * 0.8), 0.07);
      tube(P(15.6, 3.15, z * 0.8), P(13.3, 3.35, z), 0.06);
      tube(P(17.3, 0.6, z), P(13.35, 2.95, z), 0.045);
    }
    tube(P(15.6, 3.15, -0.24), P(15.6, 3.15, 0.24), 0.05);
    tube(P(16.6, 0.5, 0), P(15.2, 3.0, 0), 0.05);
    // glass board 1.83 x 1.07 with frame and target square
    const [c, x] = cv(512, 300);
    x.clearRect(0, 0, 512, 300);
    x.fillStyle = 'rgba(200,225,240,.13)';
    x.fillRect(0, 0, 512, 300);
    x.strokeStyle = '#fff';
    x.lineWidth = 14;
    x.strokeRect(7, 7, 498, 286);
    x.lineWidth = 11;
    x.strokeRect(512 / 2 - 85, 145, 170, 120);
    const glass = add(
      new T.BoxGeometry(0.035, 1.07, 1.83),
      [0, 1]
        .map(
          () =>
            new T.MeshPhysicalMaterial({
              map: ctex(c),
              transparent: true,
              roughness: 0.05,
              metalness: 0,
              envMapIntensity: 1.6,
              side: T.DoubleSide,
              depthWrite: false,
            }),
        )
        .concat([2, 3, 4, 5].map(() => M(0xdfe6ee, 0.2, 0.2))),
      COURT.BOARD,
      3.42,
      0,
      0,
      0,
      0,
      false,
    );
    glass.renderOrder = 2;
    this.glass = [glass];
    for (const [y, z, h, w] of [
      [2.87, 0, 0.06, 1.86],
      [3.97, 0, 0.035, 1.86],
      [3.42, 0.93, 1.1, 0.035],
      [3.42, -0.93, 1.1, 0.035],
    ])
      this.glass.push(add(new T.BoxGeometry(0.05, h, w), y < 3 ? pad : chrome, COURT.BOARD, y, z));
    this.light = add(
      new T.BoxGeometry(0.02, 1.1, 1.88),
      new T.MeshBasicMaterial({ color: 0xff2020, wireframe: false, transparent: true, opacity: 0.0, depthWrite: false }),
      COURT.BOARD + 0.03,
      3.42,
      0,
      0,
      0,
      0,
      false,
    );
    this.light.receiveShadow = false;
    // rim
    this.rim = new T.Group();
    this.rim.position.set(COURT.RIMX, COURT.RIMY, 0);
    g.add(this.rim);
    const ring = new T.Mesh(new T.TorusGeometry(0.2286, 0.0105, 12, 48), red);
    ring.rotation.x = PI / 2;
    ring.castShadow = true;
    this.rim.add(ring);
    const plate = new T.Mesh(new T.BoxGeometry(0.13, 0.05, 0.2), red);
    plate.position.x = 0.3;
    this.rim.add(plate);
    for (const z of [-0.09, 0.09]) {
      const b = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.2, 8), red);
      b.rotation.z = PI / 2;
      b.position.set(0.26, -0.02, z);
      this.rim.add(b);
    }
    // net: see cords.js, with the cords drawn on a texture
    const [n, q] = cv(256, 256);
    q.strokeStyle = '#fff';
    q.lineWidth = 9;
    for (let i = -8; i < 17; i++)
      for (const s of [-1, 1]) {
        q.beginPath();
        for (let k = 0; k <= 8; k++) q.lineTo((i + s * k * 0.5) * 32, k * 32);
        q.stroke();
      }
    const nt = ctex(n, true);
    nt.repeat.set(1.5, 1);
    this.net = new Net(new T.MeshStandardMaterial({ map: nt, alphaTest: 0.4, side: T.DoubleSide, roughness: 0.9, color: 0xffffff }));
    this.rim.add(this.net.mesh);
    // shot clock on top of the board
    [this.sc, this.sx] = cv(256, 160);
    this.st = ctex(this.sc);
    for (const s of [-1, 1]) {
      const m = new T.Mesh(new T.PlaneGeometry(0.72, 0.45), new T.MeshBasicMaterial({ map: this.st }));
      m.rotation.y = ((s * PI) / 2) * -1;
      m.position.set(COURT.BOARD + 0.45 + (s > 0 ? -0.13 : 0.13), 4.38, 0);
      g.add(m);
    }
    add(new T.BoxGeometry(0.24, 0.5, 0.78), steel, COURT.BOARD + 0.45, 4.38, 0);
    if (d < 0) g.rotation.y = PI;
    this.sh = this.v = this.pull = 0;
    this.vib = this.vt = this.gl = 0;
    this.clock('24', '12:00');
    g.traverse(o => o.layers.enable(1));
  }
  clock(a, b, lit) {
    const x = this.sx;
    if (this._k === a + b + lit) return;
    this._k = a + b + lit;
    x.fillStyle = '#080a0d';
    x.fillRect(0, 0, 256, 160);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = `900 100px ${FONT}`;
    x.fillStyle = '#ff3a26';
    x.fillText(a, 128, 104);
    x.font = `800 42px ${FONT}`;
    x.fillStyle = '#ffd23c';
    x.fillText(b, 128, 28);
    this.st.needsUpdate = true;
    this.light.material.opacity = lit ? 0.35 : 0;
  }
  // The ball goes through. vx, vz: which way it was going, along the court and across it.
  swish(k = 1, vx = 0, vz = 0) {
    this.net.drop(k, vx * this.d, vz * this.d);
  }
  // Iron: a slow flex of the whole ring, and a quick shiver on top.
  rattle(k = 1) {
    this.v -= 3.2 * k;
    this.vib = Math.min(1.6, this.vib + k);
    this.net.kick(k);
    if (k > 1) this.thud(k * 0.6);
  }
  // Glass and its frame.
  thud(k = 1) {
    this.gl = Math.min(1.4, this.gl + k);
    this.vib = Math.min(1.6, this.vib + k * 0.2);
  }
  // Somebody hanging on the ring, for s seconds.
  hang(s = 0.5) {
    this.pull = s;
  }
  update(dt) {
    dt = Math.min(dt, 0.04);
    this.pull = Math.max(0, this.pull - dt);
    this.v += (-(this.sh + (this.pull > 0 ? 0.42 : 0)) * 260 - this.v * 9) * dt;
    this.sh += this.v * dt;
    this.vt += dt;
    this.vib *= Math.exp(-dt * 5.5);
    this.gl *= Math.exp(-dt * 4.2);
    const w = this.vib > 0.004 ? this.vib * Math.sin(this.vt * 96) : 0;
    this.rim.rotation.z = -this.sh * 0.24 + w * 0.02;
    this.rim.position.y = COURT.RIMY + w * 0.004;
    const g = this.gl > 0.004 ? this.gl * Math.sin(this.vt * 61) * 0.012 : 0;
    if (g || this.gz) {
      for (const o of this.glass) o.position.x = COURT.BOARD + g;
      this.gz = g;
    }
    this.net.update(dt);
  }
}

// The seating contour lives in ring.js, next to the walking rules that share it.
export { ringAt, ringLen, TIERS, SECTIONS };

function crowdGeo() {
  // pose the low-poly body with the real rig, then keep three key poses as attributes
  const h = Object.create(Human.prototype);
  h.sex = 'm';
  h.scale = 1;
  h.root = new T.Group();
  h._rig({});
  const a = pack.a,
    P = a['lowm.p'],
    I = a['lowm.i'],
    SI = a['lowm.si'],
    SW = a['lowm.sw'],
    n = P.length / 3,
    inv = h.skeleton.boneInverses;
  const pose = (act, t, stand) => {
    const an = new Animator(h);
    an.seat = 0.5;
    an.seated = !stand;
    if (act) an.play(act, {});
    an.at = t;
    an.update(0.0001);
    h.root.updateMatrixWorld(true);
    const o = new Float32Array(n * 3),
      v = new T.Vector3(),
      w = new T.Vector3(),
      m = new T.Matrix4();
    for (let i = 0; i < n; i++) {
      w.set(0, 0, 0);
      let tw = 0;
      for (let j = 0; j < 4; j++) {
        const k = SW[i * 4 + j];
        if (!k) continue;
        m.multiplyMatrices(h.bones[SI[i * 4 + j]].matrixWorld, inv[SI[i * 4 + j]]);
        w.addScaledVector(v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(m), k);
        tw += k;
      }
      w.divideScalar(tw);
      o.set([w.x * 0.84, w.y * 0.84, w.z * 0.84], i * 3);
    }
    return o;
  };
  const sit = pose(null, 0),
    clap = pose('clap', 0.2),
    up = pose('handsup', 1, true),
    part = new Float32Array(n),
    names = pack.meta.bones;
  for (let i = 0; i < n; i++) {
    const b = names[SI[i * 4]],
      y = P[i * 3 + 1],
      z = P[i * 3 + 2];
    // The extra quarter marks a head, which turns to follow the ball.
    part[i] = /head/.test(b)
      ? y > 2.06 || z < 0.02
        ? 3.25
        : 0.25
      : /neck|hand|fing|thumb|farm/.test(b)
        ? 0
        : /thigh|shin|foot|toe|hips/.test(b)
          ? 2
          : 1;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(sit, 3));
  g.setAttribute('aClap', new T.BufferAttribute(clap, 3));
  g.setAttribute('aUp', new T.BufferAttribute(up, 3));
  g.setAttribute('aPart', new T.BufferAttribute(part, 1));
  g.setIndex(new T.BufferAttribute(I, 1));
  g.computeVertexNormals();
  // The same body on its feet, for people walking out.
  g.userData.stand = new T.BufferAttribute(pose(null, 0, true), 3);
  return g;
}
// Light a box as if it were rounded: its corners lean outward.
const round = (a, b, c, x, y, z) => {
  const l = Math.hypot(x, y * 0.7, z) || 1,
    v = [a + (x / l) * 1.1, b + ((y * 0.7) / l) * 1.1, c + (z / l) * 1.1],
    m = Math.hypot(...v) || 1;
  return v.map(q => q / m);
};
function farGeo() {
  // very light spectator for the upper bowl
  const P = [],
    C = [],
    U = [],
    Q = [],
    N = [];
  const box = (x, y, z, w, h, d, part, up) => {
    const g = new T.BoxGeometry(w, h, d).toNonIndexed(),
      p = g.attributes.position.array,
      n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) {
      P.push(p[i] + x, p[i + 1] + y, p[i + 2] + z);
      C.push(p[i] + x, p[i + 1] + y, p[i + 2] + z);
      U.push(p[i] * (up.w || 1) + up[0], p[i + 1] * (up.h || 1) + up[1], p[i + 2] + up[2]);
      Q.push(part + (y > 1.1 ? 0.25 : 0));
      N.push(...round(n[i], n[i + 1], n[i + 2], p[i] / w, p[i + 1] / h, p[i + 2] / d));
    }
  };
  const u = (x, y, z, h, w) => Object.assign([x, y, z], { h, w });
  box(0, 1.17, 0.02, 0.18, 0.24, 0.2, 0, u(0, 1.62, 0.05, 1, 1));
  box(0, 1.27, 0, 0.2, 0.1, 0.22, 3, u(0, 1.72, 0.03, 1, 1));
  box(0, 0.8, 0, 0.42, 0.5, 0.24, 1, u(0, 1.22, 0, 1.1, 1));
  box(0, 0.5, 0.22, 0.38, 0.16, 0.5, 2, u(0, 0.5, 0.05, 5, 0.9));
  for (const s of [-1, 1]) box(s * 0.25, 0.74, 0.12, 0.1, 0.36, 0.2, 1, u(s * 0.27, 1.7, 0.02, 1.5, 1));
  const g = new T.BufferGeometry();
  for (const [k, a, n] of [
    ['position', P, 3],
    ['aClap', C, 3],
    ['aUp', U, 3],
    ['aPart', Q, 1],
    ['normal', N, 3],
  ])
    g.setAttribute(k, new T.Float32BufferAttribute(a, n));
  return g;
}
// The rest of a full house: the same person in a handful of faces, so no seat that was sold sits empty.
function tinyGeo() {
  const P = [],
    U = [],
    Q = [],
    N = [],
    I = [];
  // A box without its back or underside: nobody ever sees those from the floor or across the bowl.
  // tp: how much narrower (or wider) it is at the top.
  const box = (x, y, z, w, h, d, part, up, tp = 1) => {
    const X = [x - w / 2, x + w / 2],
      Y = [y - h / 2, y + h / 2],
      Z = [z - d / 2, z + d / 2];
    for (const [n, q] of [
      [
        [0, 0, 1],
        [
          [0, 0, 1],
          [1, 0, 1],
          [1, 1, 1],
          [0, 1, 1],
        ],
      ],
      [
        [0, 1, 0],
        [
          [0, 1, 1],
          [1, 1, 1],
          [1, 1, 0],
          [0, 1, 0],
        ],
      ],
      [
        [1, 0, 0],
        [
          [1, 0, 1],
          [1, 0, 0],
          [1, 1, 0],
          [1, 1, 1],
        ],
      ],
      [
        [-1, 0, 0],
        [
          [0, 0, 0],
          [0, 0, 1],
          [0, 1, 1],
          [0, 1, 0],
        ],
      ],
      [
        [0, 0, -1],
        [
          [1, 0, 0],
          [0, 0, 0],
          [0, 1, 0],
          [1, 1, 0],
        ],
      ],
    ]) {
      // Legs only need a front and a top.
      if (part === 2 && (n[0] || n[2] < 0)) continue;
      const b = P.length / 3;
      for (const [i, j, k] of q) {
        const s = j ? tp : 1,
          a = x + (X[i] - x) * s,
          c = z + (Z[k] - z) * s;
        P.push(a, Y[j], c);
        U.push(a, Y[j] + up, c);
        // Hair on top and behind, a face in front.
        Q.push((part === 0 && n[2] < 0 ? 3 : part) + (y > 1.1 ? 0.25 : 0));
        N.push(...round(...n, i - 0.5, j - 0.5, k - 0.5));
      }
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  };
  box(0, 1.15, 0.03, 0.14, 0.24, 0.17, 0, 0.45, 1.1);
  box(0, 1.27, 0.005, 0.18, 0.09, 0.21, 3, 0.45, 0.72);
  box(0, 0.98, 0.02, 0.45, 0.13, 0.24, 1, 0.42, 0.45);
  box(0, 0.72, 0.03, 0.36, 0.39, 0.24, 1, 0.42, 1.24);
  box(0, 0.5, 0.24, 0.38, 0.16, 0.48, 2, 0);
  const g = new T.BufferGeometry();
  for (const [k, a, n] of [
    ['position', P, 3],
    ['aClap', P, 3],
    ['aUp', U, 3],
    ['aPart', Q, 1],
    ['normal', N, 3],
  ])
    g.setAttribute(k, new T.Float32BufferAttribute(a, n));
  g.setIndex(I);
  return g;
}
function crowdMat(U) {
  const m = new T.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
      attribute vec3 aClap,aUp;attribute float aPart;attribute vec3 iShirt,iSkin,iPants,iHair;attribute vec4 iFx;uniform float uT,uEx,uWave,uHome,uHL,uPre,uR;uniform vec3 uBall,uFrom;varying vec3 vCol;`,
      )
      .replace(
        '#include <begin_vertex>',
        `float sd=iFx.x;float fan=iFx.y>.5?uHome:-uHome;vec3 me=instanceMatrix[3].xyz;
        // A roar starts at the play and runs up the stands from there.
        float ex=clamp(mix(uPre,uEx,smoothstep(uR+1.,uR-5.,distance(me.xz,uFrom.xz)+me.y*.8+sd*4.))+fan*.5,0.,1.3);
        float th=.35+.6*fract(sd*7.13);float up=smoothstep(th-.06,th+.12,ex+.05*sin(uT*.7+sd*40.));float w=abs(fract(iFx.z-uWave+.5)-.5);up=max(up,uWave>=0.?1.-smoothstep(.02,.055,w):0.);
        // Whoever sits right in front of the lens keeps their arms down.
        up*=smoothstep(2.2,4.2,distance(cameraPosition,(modelMatrix*instanceMatrix*vec4(0.,1.,0.,1.)).xyz));
        float cl=smoothstep(th*.55,th*.55+.12,ex)*(1.-up)*(.5+.5*sin(uT*(13.+sd*5.)+sd*60.));
        vec3 transformed=mix(position,aClap,cl);vec3 pu=aUp;pu.x+=sin(uT*(5.+sd*3.)+sd*30.)*.07*smoothstep(1.3,2.,pu.y);pu.y+=abs(sin(uT*(6.+sd*3.)+sd*50.))*.09*step(1.,ex);transformed=mix(transformed,pu,up);
        transformed.x+=sin(uT*.6+sd*70.)*.018*step(.8,position.y);
        // Eyes on the ball: heads turn all the way, shoulders some of it.
        vec3 lb=transpose(mat3(instanceMatrix))*(uBall-me);float yaw=clamp(atan(lb.x,lb.z)+sin(uT*.35+sd*90.)*.12,-1.15,1.15)*(sd>.93?-.35:1.);
        float hd=step(.1,fract(aPart));yaw*=mix(.22*smoothstep(.55,.95,position.y),.85,hd);float cy=cos(yaw),sy=sin(yaw);transformed.xz=mat2(cy,-sy,sy,cy)*transformed.xz;
        vCol=aPart<.5?iSkin:aPart<1.5?iShirt:aPart<2.5?iPants:iHair;vCol*=mix(.6,1.06,smoothstep(.25,.95,position.y));if(uHL>=0.)vCol*=abs(iFx.w-uHL)<.5?1.7:.35;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCol;uniform float uCL;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=vCol*uCL;');
  };
  return m;
}

export class Arena {
  constructor({ team = 0, color, accent = 0xffc72c, quality = 'high', reflect = true }) {
    const g = (this.group = new T.Group());
    this.team = team;
    this.color = color;
    this.q = quality;
    this.t = 0;
    this.U = {
      uT: { value: 0 },
      uEx: { value: 0.2 },
      uWave: { value: -1 },
      uHome: { value: 0 },
      uHL: { value: -1 },
      uCL: { value: 0.95 },
      uPre: { value: 0.2 },
      uR: { value: 99 },
      uBall: { value: new T.Vector3(0, 1.5, 0) },
      uFrom: { value: new T.Vector3() },
    };
    this.ex = 0.2;
    this.exT = 0.2;
    const high = quality === 'high',
      low = quality === 'low';
    // floor
    const tex = ctex(courtCanvas({ team, color, accent, scale: low ? 48 : high ? 112 : 72 }));
    tex.anisotropy = 16;
    this.floorTex = tex;
    const fm = (this.floorMat = new T.MeshStandardMaterial({ map: tex, roughness: 0.3, metalness: 0, envMapIntensity: 0.6 }));
    if (!low) woodSurface(fm, 32, 19);
    this.RU = mirrorU();
    mirror(fm, this.RU);
    this.hallRU = mirrorU();
    const fl = (this.floor = new T.Mesh(new T.PlaneGeometry(32, 19), fm));
    fl.rotation.x = -PI / 2;
    fl.receiveShadow = true;
    g.add(fl);
    const under = new T.Mesh(new T.PlaneGeometry(120, 100), new T.MeshStandardMaterial({ color: 0x14171d, roughness: 0.7 }));
    under.rotation.x = -PI / 2;
    under.position.y = -0.02;
    under.receiveShadow = true;
    g.add(under);
    this.hoops = [new Hoop(-1, color), new Hoop(1, color)];
    g.add(this.hoops[0].group, this.hoops[1].group);
    this._bowl(low);
    this._crowd(quality);
    this._jumbo();
    this._sideline();
    this._roof(low);
    kit(this, low);
    this.air = new Air(this);
    this.home = nick(team) + '  ' + logo(teams[team][0]) + '  ' + arenaName(team);
    this.partners = new Partners(this);
    this._leds();
    this.table();
  }
  _bowl(low) {
    const g = this.group,
      conc = (this.standMat = new T.MeshLambertMaterial({ color: 0x343b47, side: T.DoubleSide })),
      P = [],
      I = [],
      N = low ? 88 : 152,
      strip = (pts, hole) => {
        const b = P.length / 3;
        for (let i = 0; i <= N; i++)
          for (const [o, y] of pts) {
            const [x, z] = ringAt(o, i / N);
            P.push(x, y, z);
          }
        const k = pts.length;
        for (let i = 0; i < N; i++)
          for (let j = 0; j < k - 1; j++) {
            if (hole?.((i + 0.5) / N)) continue;
            const a = b + i * k + j,
              c = a + k;
            I.push(a, a + 1, c, c, a + 1, c + 1);
          }
      };
    for (const t of TIERS)
      for (let r = 0; r < t.rows; r++)
        strip([
          [t.o + r * t.d, t.y + r * t.h - (r ? t.h : 0.3)],
          [t.o + r * t.d, t.y + r * t.h],
          [t.o + (r + 1) * t.d, t.y + r * t.h],
        ]);
    strip([
      [11.48, 5.24],
      [13.05, 5.24],
    ]);
    let geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    geo.setIndex(I);
    geo = geo.toNonIndexed();
    geo.computeVertexNormals();
    const m = new T.Mesh(geo, conc);
    m.receiveShadow = true;
    g.add(m);
    // suite level: lit glass boxes between the tiers
    const band = (o, y0, y1, mat, rep, gaps, half) => {
      const p = [],
        uv = [],
        ix = [];
      // Walls with doorways are cut exactly at the edge of each opening.
      const run = (u0, u1, n) => {
        const b = p.length / 3;
        for (let i = 0; i <= n; i++) {
          const u = u0 + ((u1 - u0) * i) / n,
            [x, z] = ringAt(o, u);
          p.push(x, y0, z, x, y1, z);
          uv.push(-u * rep, 0, -u * rep, 1);
        }
        for (let i = 0; i < n; i++) {
          const a = b + i * 2;
          ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
        }
      };
      if (gaps)
        gaps.forEach((q, i) => {
          // A gap is a place, or a place and half its width in meters.
          const L = ringLen(o),
            [a, wa] = [].concat(q, half),
            [b, wb] = [].concat(gaps[(i + 1) % gaps.length], half),
            e = i + 1 < gaps.length ? b : b + SECTIONS;
          run(a / SECTIONS + wa / L, e / SECTIONS - wb / L, Math.max(4, Math.round((N * (e - a)) / SECTIONS)));
        });
      else run(0, 1, N);
      const b = new T.BufferGeometry();
      b.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      b.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      b.setIndex(ix);
      b.computeVertexNormals();
      const k = new T.Mesh(b, mat);
      g.add(k);
      return k;
    };
    const [c, x] = cv(1024, 128),
      r = rng(4);
    x.fillStyle = '#10141b';
    x.fillRect(0, 0, 1024, 128);
    for (let i = 0; i < 8; i++) {
      const gr = x.createLinearGradient(0, 14, 0, 110);
      gr.addColorStop(0, '#ffe2a8');
      gr.addColorStop(1, '#a56a2c');
      x.fillStyle = gr;
      x.globalAlpha = 0.45 + r() * 0.4;
      x.fillRect(i * 128 + 6, 16, 116, 92);
      x.globalAlpha = 1;
      x.fillStyle = '#1a1410';
      for (let k = 0; k < 4; k++) {
        const px = i * 128 + 18 + r() * 90,
          hh = 26 + r() * 16;
        x.beginPath();
        x.arc(px, 108 - hh, 7, 0, 7);
        x.fill();
        x.fillRect(px - 9, 108 - hh + 6, 18, hh);
      }
      x.fillStyle = '#0c0f14';
      x.fillRect(i * 128, 0, 5, 128);
    }
    this.suites = band(13, 5.6, 7.9, new T.MeshBasicMaterial({ map: ctex(c, true), color: 0x9a9a9a }), 12, PORTS, PORT_W + 0.1);
    band(12.98, 5.2, 5.7, new T.MeshLambertMaterial({ color: 0x1b2028 }), 1, PORTS, PORT_W + 0.1);
    band(12.99, 7.6, 7.95, new T.MeshLambertMaterial({ color: 0x1b2028 }), 1);
    // The back wall of the building stands behind the upper concourse.
    band(SKY.o, SKY.y, 25, new T.MeshLambertMaterial({ color: 0x2f3a4b, emissive: 0x161d29, side: T.DoubleSide }), 1);
    band(23.6, 15.8, SKY.y, new T.MeshLambertMaterial({ color: 0x343b47, side: T.DoubleSide }), 1);
    [this.ledC, this.ledX] = cv(2048, 64);
    this.ledT = ctex(this.ledC, true);
    this.ledM = new T.MeshBasicMaterial({ map: this.ledT, toneMapped: true });
    band(12.98, 7.75, 8.75, this.ledM, 5);
    band(-0.06, 0.02, 0.92, this.ledM, 5, [...Array(SECTIONS).keys()], 0.62);
    band(-0.06, 0.02, 0.92, new T.MeshLambertMaterial({ color: 0x20262f, side: T.BackSide }), 1, [...Array(SECTIONS).keys()], 0.62);
    concourse(this, band, low);
    // tunnels in the two far corners
    const dark = new T.MeshBasicMaterial({ map: tunnelTex(this.color, nick(this.team).toUpperCase()), color: 0xb8b8b8 }),
      frame = new T.MeshBasicMaterial({ color: this.color });
    for (const s of [-1, 1]) {
      const [px, pz, a] = ringAt(-0.12, 0.5 + s * 0.145),
        t = new T.Group();
      const o = new T.Mesh(new T.PlaneGeometry(2.7, 2.6), dark),
        f = new T.Mesh(new T.PlaneGeometry(3.05, 2.8), frame);
      o.position.set(0, 1.3, 0.02);
      f.position.y = 1.4;
      t.add(f, o);
      t.position.set(px, 0, pz);
      t.rotation.y = a;
      g.add(t);
      this['tunnel' + (s < 0 ? 'A' : 'B')] = new T.Vector3(px, 0, pz);
    }
  }
  _crowd(q) {
    const seats = (this.seats = []),
      r = rng(77);
    TIERS.forEach((t, ti) => {
      for (let k = 0; k < t.rows; k++) {
        const o = t.o + k * t.d + 0.5,
          n = Math.floor(ringLen(o) / 0.56);
        for (let i = 0; i < n; i++) {
          const u = (i + 0.5) / n,
            f = u * SECTIONS,
            a = (Math.abs(f - Math.round(f)) * ringLen(o)) / SECTIONS;
          if (a < 0.55) continue;
          // Nobody sits on the upper walkway.
          if (ti && k === 2) continue;
          const [x, z, ry] = ringAt(o, u);
          if (ti === 0 && k < 7 && Math.abs(z + 9) < 4 && Math.abs(Math.abs(u - 0.5) - 0.145) * ringLen(o) < 1.6) continue;
          seats.push({ x, y: t.y + k * t.h, z, ry, u, tier: ti, row: k, sec: ti * SECTIONS + Math.floor((u * SECTIONS) % SECTIONS) });
        }
      }
    });
    // seats
    const sg = [new T.BoxGeometry(0.46, 0.07, 0.42), new T.BoxGeometry(0.46, 0.5, 0.06)];
    sg[0].translate(0, 0.42, 0);
    sg[1].translate(0, 0.66, -0.24);
    const merged = mergeBoxes(sg),
      M = new T.Matrix4(),
      qt = new T.Quaternion(),
      Y = new T.Vector3(0, 1, 0),
      S = new T.Vector3(1, 1, 1),
      p = new T.Vector3(),
      col = new T.Color();
    const list = q === 'low' ? seats.filter((s, i) => s.tier === 0) : seats,
      im = (this.seatMesh = new T.InstancedMesh(merged, new T.MeshLambertMaterial({ color: 0xffffff }), list.length));
    list.forEach((s, i) => {
      im.setMatrixAt(i, M.compose(p.set(s.x, s.y, s.z), qt.setFromAxisAngle(Y, s.ry), S));
      col.setHex(shade(this.color, s.sec % 2 ? 0.75 : 0.95));
      im.setColorAt(i, col);
    });
    im.frustumCulled = false;
    this.group.add(im);
    // How many in each bowl get the detailed body. Everybody else still gets one, only simpler.
    const caps = { high: [2100, 3000], med: [1150, 1500], low: [520, 0] }[q],
      order = [[], []];
    seats.forEach(s => order[s.tier].push(s));
    this.crowds = [];
    const homeC = this.color,
      pal = [0xf4f4f4, 0x23262d, 0x7a1f2b, 0x2b5a8c, 0x5b6673, 0xd9c49a, 0x34603f, 0x8a8f98],
      skins = [0x5a3420, 0x7a4a2c, 0xa8714a, 0xd3a27c, 0xe8c1a0, 0x3e2416],
      hairs = [0x14100d, 0x2a1a10, 0x5a3a1e, 0x8a6236, 0x9a9a9a, 0x14100d];
    const mix = L => {
      for (let i = L.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [L[i], L[j]] = [L[j], L[i]];
      }
      return L;
    };
    // The best seats are the ones you see up close, so the detailed people sit there.
    const near = order.map((L, ti) => mix(L.slice(0, caps[ti]))),
      rest = order.map((L, ti) => mix(L.slice(near[ti].length)));
    order.forEach(mix);
    [near[0], near[1], rest[0], rest[1]].forEach((L, g4) => {
      const ti = g4 % 2,
        n = L.length;
      if (!n) return;
      const base = g4 > 1 ? tinyGeo() : ti === 0 ? crowdGeo() : farGeo(),
        mat = crowdMat(this.U),
        mesh = new T.InstancedMesh(base, mat, n),
        at = { iShirt: 3, iSkin: 3, iPants: 3, iHair: 3, iFx: 4 },
        arr = {};
      for (const k in at) arr[k] = new Float32Array(n * at[k]);
      for (let i = 0; i < n; i++) {
        const s = L[i],
          sc = 0.93 + r() * 0.14,
          sd = r(),
          home = r() < 0.84;
        mesh.setMatrixAt(
          i,
          M.compose(p.set(s.x + (r() - 0.5) * 0.06, s.y - 0.02, s.z), qt.setFromAxisAngle(Y, s.ry + (r() - 0.5) * 0.3), S.set(sc, sc, sc)),
        );
        s.occupied = i / n;
        s.of = this.crowds.length;
        const set = (k, c, v = 1) => {
          col.setHex(c);
          arr[k].set([col.r * v, col.g * v, col.b * v], i * 3);
        };
        set('iShirt', home && r() < 0.62 ? (r() < 0.72 ? homeC : 0xf2f2f2) : pal[Math.floor(r() * pal.length)]);
        set('iSkin', skins[Math.floor(r() * skins.length)]);
        set('iPants', [0x1d2838, 0x22242a, 0x3b4a63, 0x5b5248][Math.floor(r() * 4)]);
        set('iHair', r() < 0.16 ? homeC : hairs[Math.floor(r() * hairs.length)]);
        arr.iFx.set([sd, home ? 1 : 0, s.u, s.sec], i * 4);
      }
      S.set(1, 1, 1);
      for (const k in at) base.setAttribute(k, new T.InstancedBufferAttribute(arr[k], at[k]));
      mesh.frustumCulled = false;
      mesh.userData.max = n;
      mesh.userData.L = L;
      mesh.userData.ti = ti;
      this.group.add(mesh);
      this.crowds.push(mesh);
    });
    if (q !== 'low') this._towels(this.crowds[0].userData.L, q === 'high' ? 420 : 200);
    this.leavers = new Leavers(this, this.crowds, this.crowds[0].geometry, this.U, { high: 48, med: 34, low: 16 }[q]);
    this.twink = twinkles(order[0].slice(0, 900).concat(order[1].slice(0, 1500)), { high: 700, med: 420, low: 200 }[q]);
    this.group.add(this.twink);
  }
  setFill(f) {
    this.fill = f;
    if (this.towelFill) this.towelFill.value = clamp(f * 1.12);
    this.leavers.clear();
    this.crowds.forEach((m, i) => (m.count = this.head(m, i, f)));
    this.twink.material.uniforms.fill.value = f;
  }
  // Rally towels, swung overhead by some of the home fans whenever they are on their feet.
  _towels(L, n) {
    const g = new T.PlaneGeometry(0.44, 0.27, 6, 1).translate(0.24, 0, 0),
      A = [],
      M = new T.Matrix4(),
      F = [],
      mesh = this.crowds[0],
      fx = mesh.geometry.attributes.iFx;
    for (let i = 0; i < L.length && A.length < n; i++) if (fx.getY(i) && (fx.getX(i) * 7.77) % 1 < 0.42) A.push(i);
    const m = new T.MeshLambertMaterial({ color: 0xffffff, side: T.DoubleSide }),
      o = new T.InstancedMesh(g, m, A.length),
      c = new T.Color();
    A.forEach((k, i) => {
      mesh.getMatrixAt(k, M);
      o.setMatrixAt(i, M);
      o.setColorAt(i, c.setHex(i % 3 ? 0xf6f6f6 : this.color));
      F.push(fx.getX(k), L[k].occupied, L[k].u, 0);
    });
    g.setAttribute('iFx', new T.InstancedBufferAttribute(new Float32Array(F), 4));
    this.towelFill = { value: 1 };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.U, { uFill: this.towelFill });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 iFx;uniform float uT,uEx,uHome,uPre,uR,uFill;uniform vec3 uFrom;')
        .replace(
          '#include <begin_vertex>',
          `vec3 me=instanceMatrix[3].xyz;float sd=iFx.x;
          float ex=clamp(mix(uPre,uEx,smoothstep(uR+1.,uR-5.,distance(me.xz,uFrom.xz)+me.y*.8+sd*4.))+uHome*.5,0.,1.3);
          float th=.35+.6*fract(sd*7.13);float on=smoothstep(th+.04,th+.14,ex)*step(iFx.y,uFill)*smoothstep(3.,5.,distance(cameraPosition,(modelMatrix*instanceMatrix*vec4(0.,1.,0.,1.)).xyz));
          float a=uT*(8.+sd*4.)+sd*50.-position.x*1.7;vec3 transformed=vec3(cos(a)*position.x,position.y*.8+sin(a*2.+position.x*9.)*.05*position.x-position.x*.12,sin(a)*position.x)*on+vec3(.2,1.98,.05);if(on<.02)transformed=vec3(0.);`,
        );
    };
    o.frustumCulled = false;
    this.towels = o;
    this.group.add(o);
  }
  head(m, i, f) {
    return Math.floor(m.userData.max * clamp(m.userData.ti ? (f - 0.15) / 0.85 : f * 1.12));
  }
  // Fewer people than before: each one stands up and walks out, as many at a time as there is room for.
  empty(f, seen) {
    this.fill = f;
    if (this.towelFill) this.towelFill.value = clamp(f * 1.12);
    this.twink.material.uniforms.fill.value = f;
    this.crowds.forEach((m, i) => {
      const n = Math.min(m.count, this.head(m, i, f));
      if (seen) for (let k = m.count - 1; k >= n; k--) this.leavers.add(m.userData.ti, k, m.userData.L[k], i);
      m.count = n;
    });
  }
  highlight(sec) {
    this.U.uHL.value = sec ?? -1;
    const m = this.seatMesh,
      col = new T.Color(),
      L = this.q === 'low' ? this.seats.filter(s => s.tier === 0) : this.seats;
    L.forEach((s, i) => {
      col.setHex(sec == null ? shade(this.color, s.sec % 2 ? 0.75 : 0.95) : s.sec === sec ? 0xffd34d : 0x2a303a);
      m.setColorAt(i, col);
    });
    m.instanceColor.needsUpdate = true;
  }
  _jumbo() {
    const j = (this.jumbo = new T.Group()),
      fr = new T.MeshStandardMaterial({ color: 0x0c0f14, roughness: 0.4, metalness: 0.6 });
    [this.jc, this.jx] = cv(1024, 576);
    this.jt = ctex(this.jc);
    this.vid = { value: null };
    const scr = (this.scr = new T.MeshBasicMaterial({ map: this.jt }));
    for (let i = 0; i < 4; i++) {
      const w = i % 2 ? 4.2 : 6.4,
        d = i % 2 ? 3.24 : 2.14,
        k = new T.Group();
      const s = new T.Mesh(new T.PlaneGeometry(w - 0.2, 3.3), scr);
      s.position.z = d + 0.03;
      k.add(s);
      k.rotation.y = (i * PI) / 2;
      j.add(k);
    }
    const box = new T.Mesh(new T.BoxGeometry(6.45, 3.5, 4.25), fr);
    j.add(box);
    const ring = new T.Mesh(new T.CylinderGeometry(3.1, 3.1, 0.55, 48, 1, true), new T.MeshBasicMaterial({ map: this.ledT, side: T.DoubleSide }));
    ring.position.y = -2.15;
    j.add(ring);
    const cap = new T.Mesh(new T.CylinderGeometry(3.08, 3.08, 0.5, 48), fr);
    cap.position.y = -2.15;
    j.add(cap);
    const up = new T.Mesh(new T.CylinderGeometry(3.6, 3.6, 0.7, 48, 1, true), new T.MeshBasicMaterial({ map: this.ledT, side: T.DoubleSide }));
    up.position.y = 2.25;
    j.add(up);
    for (const [x, z] of [
      [-2, -1.4],
      [2, -1.4],
      [-2, 1.4],
      [2, 1.4],
    ]) {
      const c = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 11, 6), fr);
      c.position.set(x, 8, z);
      j.add(c);
    }
    j.position.y = 12.4;
    this.group.add(j);
    this.board({});
  }
  // Scoreboard face. s: {home, away, hs, as, clock, period, line, big}
  board(s) {
    const k = JSON.stringify(s);
    if (k === this._bk) return;
    this._bk = k;
    const x = this.jx,
      H = css(this.color);
    const g = x.createLinearGradient(0, 0, 1024, 576);
    g.addColorStop(0, '#0b1018');
    g.addColorStop(1, css(shade(this.color, 0.45)));
    x.fillStyle = g;
    x.fillRect(0, 0, 1024, 576);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    if (s.big) {
      if (s.burst != null) {
        // Drawn like a comic panel: rays in the club's color behind the word.
        x.fillStyle = '#fff';
        x.fillRect(0, 0, 1024, 576);
        for (let i = 0; i < 40; i++) {
          const a = (i / 40) * 6.283,
            w = 0.05 + (i % 3) * 0.018;
          x.fillStyle = i % 4 ? css(s.burst) : css(shade(s.burst, 0.45));
          x.beginPath();
          x.moveTo(512 + Math.cos(a) * 130, 290 + Math.sin(a) * 90);
          x.lineTo(512 + Math.cos(a - w) * 900, 290 + Math.sin(a - w) * 900);
          x.lineTo(512 + Math.cos(a + w) * 900, 290 + Math.sin(a + w) * 900);
          x.fill();
        }
      }
      x.fillStyle = H;
      x.fillRect(0, 200, 1024, 190);
      x.fillStyle = '#fff';
      x.font = `900 150px ${FONT}`;
      x.fillText(s.big, 512, 300, 980);
      x.font = `800 58px ${FONT}`;
      if (s.burst != null) {
        x.fillStyle = '#0b0e14';
        x.fillRect(112, 416, 800, 88);
      }
      x.fillStyle = '#ffd34d';
      x.fillText(s.line || '', 512, 460, s.burst != null ? 760 : 980);
      x.font = `90px system-ui`;
      x.fillText(logo(teams[this.team][0]), 512, 105);
    } else if (s.home != null) {
      const side = (cx, t, sc) => {
        x.fillStyle = 'rgba(255,255,255,.08)';
        x.fillRect(cx - 200, 40, 400, 340);
        x.font = `90px system-ui`;
        x.fillStyle = '#fff';
        x.fillText(logo(teams[t][0]), cx - 95, 105);
        x.font = `900 92px ${FONT}`;
        x.fillText(abbr(t), cx + 55, 108);
        x.font = `900 210px ${FONT}`;
        x.fillText(sc, cx, 268);
      };
      side(240, s.away, s.as);
      side(784, s.home, s.hs);
      x.fillStyle = '#ffd34d';
      x.font = `900 84px ${FONT}`;
      x.fillText(s.clock || '', 512, 170);
      x.fillStyle = '#fff';
      x.font = `800 52px ${FONT}`;
      x.fillText(s.period || '', 512, 90);
      x.fillStyle = '#ff5a3c';
      x.font = `900 76px ${FONT}`;
      x.fillText(s.shot || '', 512, 268);
      x.fillStyle = 'rgba(0,0,0,.45)';
      x.fillRect(0, 420, 1024, 156);
      x.fillStyle = '#fff';
      x.font = `800 64px ${FONT}`;
      x.fillText(s.line || arenaName(this.team), 512, 500, 960);
    } else {
      x.fillStyle = '#fff';
      x.font = `200px system-ui`;
      x.fillText(logo(teams[this.team][0]), 512, 210);
      x.font = `900 120px ${FONT}`;
      x.fillText(nick(this.team), 512, 420, 960);
    }
    this.jt.needsUpdate = true;
  }
  // own: the usual rotation. Anything else holds the ribbon for a while.
  led(text, bg = this.color, ink = '#ffffff', own, s) {
    if (!own && this.partners) this.partners.t = 12;
    const k = text + bg;
    if (k === this._lk) return;
    this._lk = k;
    const x = this.ledX;
    x.fillStyle = css(shade(bg, s ? 0.92 : 0.6));
    x.fillRect(0, 0, 2048, 64);
    const g = x.createLinearGradient(0, 0, 2048, 0);
    for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, i % 2 ? 'rgba(255,255,255,.13)' : 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 2048, 64);
    x.font = `900 46px ${FONT}`;
    x.fillStyle = ink;
    x.textBaseline = 'middle';
    const m = s ? 70 : 0,
      w = x.measureText(text).width + 90 + m,
      n = Math.max(1, Math.round(2048 / w));
    for (let i = 0; i < n; i++) {
      if (s) mark(x, s, (i * 2048) / n + 44, 32, 24);
      x.fillText(text, (i * 2048) / n + 20 + m, 34, 2048 / n - 30 - m);
    }
    this.ledT.needsUpdate = true;
  }
  _leds() {
    this.led(this.home, undefined, undefined, 1);
    this.partners.t = 6;
  }
  _sideline() {
    const g = this.group,
      dark = new T.MeshStandardMaterial({ color: 0x15181e, roughness: 0.5 }),
      col = new T.MeshStandardMaterial({ color: this.color, roughness: 0.6 });
    const tb = new T.Mesh(new T.BoxGeometry(7.4, 0.06, 0.8), dark);
    tb.position.set(0, 0.8, -9.15);
    tb.castShadow = true;
    g.add(tb);
    const [c, x] = cv(1024, 128);
    const tt = ctex(c);
    this.table = () => {
      this.partners.table(x);
      tt.needsUpdate = true;
    };
    const fr = new T.Mesh(new T.BoxGeometry(7.4, 0.78, 0.06), [dark, dark, dark, dark, new T.MeshBasicMaterial({ map: tt }), dark]);
    fr.position.set(0, 0.4, -8.76);
    g.add(fr);
    const chair = mergeBoxes([
        new T.BoxGeometry(0.5, 0.08, 0.48).translate(0, 0.46, 0),
        new T.BoxGeometry(0.5, 0.5, 0.07).translate(0, 0.75, -0.24),
        new T.BoxGeometry(0.05, 0.44, 0.05).translate(-0.2, 0.22, 0.18),
        new T.BoxGeometry(0.05, 0.44, 0.05).translate(0.2, 0.22, 0.18),
        new T.BoxGeometry(0.05, 0.44, 0.05).translate(-0.2, 0.22, -0.2),
        new T.BoxGeometry(0.05, 0.44, 0.05).translate(0.2, 0.22, -0.2),
      ]),
      pts = [];
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) pts.push([s * (4.6 + i * 0.72), -9.35, 0]);
    for (let i = 0; i < 6; i++) pts.push([-2.5 + i, -9.85, 0]);
    const im = new T.InstancedMesh(chair, col, pts.length),
      M = new T.Matrix4();
    pts.forEach((p, i) => im.setMatrixAt(i, M.makeRotationY(p[2]).setPosition(p[0], 0, p[1])));
    im.castShadow = true;
    g.add(im);
    // Jobs on their feet at the scorer's table need the six chairs behind it out of the way.
    this.tableChairs = on => {
      for (let i = 18; i < pts.length; i++) im.setMatrixAt(i, M.makeScale(on ? 1 : 0, on ? 1 : 0, on ? 1 : 0).setPosition(pts[i][0], 0, pts[i][1]));
      im.instanceMatrix.needsUpdate = true;
    };
    this.benchSeats = s => pts.slice(s < 0 ? 0 : 9, s < 0 ? 9 : 18);
  }
  _roof(low) {
    const g = this.group,
      m = new T.MeshStandardMaterial({ color: 0x191d25, roughness: 0.7, metalness: 0.3 }),
      bars = [];
    for (let i = -3; i <= 3; i++) {
      bars.push(new T.BoxGeometry(76, 0.3, 0.3).translate(0, 22.5, i * 7));
      bars.push(new T.BoxGeometry(0.3, 0.3, 56).translate(i * 10, 22.2, 0));
    }
    g.add(new T.Mesh(mergeBoxes(bars), m));
    const cl = new T.Mesh(new T.PlaneGeometry(110, 90), new T.MeshBasicMaterial({ color: 0x05070a }));
    cl.rotation.x = PI / 2;
    cl.position.y = 25;
    g.add(cl);
    const lampG = mergeBoxes([new T.BoxGeometry(1.2, 0.1, 0.5)]),
      L = [];
    for (let i = -4; i <= 4; i++) for (const z of [-13, -8, 8, 13]) L.push([i * 4, 21.6, z]);
    this.lampM = new T.MeshBasicMaterial({ color: 0xffffff });
    this.lampM.color.setRGB(3.2, 3.1, 2.8);
    const im = new T.InstancedMesh(lampG, this.lampM, L.length),
      M = new T.Matrix4();
    L.forEach((p, i) => im.setMatrixAt(i, M.makeTranslation(...p)));
    g.add(im);
    this.rafters = new Rafters(this.team, this.color, this.accent, low);
    g.add(this.rafters.group);
    // moving spotlights: soft cones used for intros and shows
    this.beams = [];
    const bg = new T.CylinderGeometry(0.18, 1.7, 20, 24, 1, true);
    bg.translate(0, -10, 0);
    for (let i = 0; i < 6; i++) {
      const mt = shaftMat(i % 2 ? 0xffffff : this.color, this.U.uT),
        b = new T.Mesh(bg, mt);
      b.position.set(-12.5 + i * 5, 21.5, i % 2 ? 10 : -10);
      b.visible = false;
      g.add(b);
      this.beams.push(b);
    }
  }
  cheer(level, hold = 2.2, home = 0) {
    level *= this.loud ?? 1;
    if (level > 0.95) this.snapT = 1.6;
    if (level > this.ex + 0.3) {
      this.U.uPre.value = this.ex;
      this.U.uR.value = 0;
      this.U.uFrom.value.copy(this.U.uBall.value);
    }
    this.exT = Math.max(this.exT, level);
    this.hold = Math.max(this.hold || 0, hold);
    this.U.uHome.value = home;
  }
  wave() {
    this.wv = 0;
  }
  spots(k, target) {
    this.spotK = k;
    this.spotT = target;
  }
  update(dt) {
    this.escTick(dt);
    this.t += dt;
    this.U.uT.value = this.t;
    this.rafters.tick(dt);
    this.partners.tick(dt, this.t);
    if ((this.hold = (this.hold || 0) - dt) < 0) this.exT = lerp(this.exT, this.base ?? 0.22, Math.min(1, dt * 0.8));
    this.ex += (this.exT - this.ex) * Math.min(1, dt * 3.5);
    this.U.uEx.value = this.ex;
    this.U.uR.value = Math.min(99, this.U.uR.value + dt * 34);
    this.air.tick(dt, this.spotK || 0);
    this.snapT = Math.max(0, (this.snapT || 0) - dt);
    this.phk = lerp(this.phk || 0, this.phones || 0, Math.min(1, dt * 1.2));
    {
      const u = this.twink.material.uniforms;
      u.t.value = this.t;
      u.fl.value = this.calm ? 0 : clamp(this.snapT);
      u.ph.value = this.phk;
      u.h.value = innerHeight;
      this.twink.visible = u.fl.value > 0 || this.phk > 0.02;
    }
    if (this.wv != null) {
      this.wv += dt * 0.13;
      this.U.uWave.value = this.wv;
      if (this.wv > 2) {
        this.wv = null;
        this.U.uWave.value = -1;
      }
    }
    this.ledT.offset.x = (this.t * -0.02) % 1;
    for (const h of this.hoops) h.update(dt * (this.slow || 1));
    const k = this.spotK || 0;
    this.beams.forEach((b, i) => {
      b.visible = k > 0.01;
      if (!b.visible) return this.air.pool(i, b.position, 0, 0, false);
      b.material.uniforms.k.value = k;
      const a = this.t * (0.6 + i * 0.13) + i,
        tx = this.spotT ? this.spotT.x : Math.sin(a) * 9,
        tz = this.spotT ? this.spotT.z : Math.cos(a * 1.3) * 5;
      b.lookAt(tx, 0, tz);
      b.rotateX(-PI / 2);
      this.air.pool(i, b.position, tx, tz, true);
    });
  }
  dispose() {
    this.floorMat.normalMap?.dispose();
    this.group.removeFromParent();
    this.group.traverse(o => {
      o.geometry?.dispose();
      for (const m of [].concat(o.material || [])) {
        if (m.map && !Object.values(pack.tex).includes(m.map)) m.map.dispose();
        m.dispose?.();
      }
    });
  }
}
export function mergeBoxes(list) {
  const P = [],
    N = [],
    U = [];
  for (let g of list) {
    if (g.index) g = g.toNonIndexed();
    P.push(...g.attributes.position.array);
    N.push(...g.attributes.normal.array);
    U.push(...g.attributes.uv.array);
  }
  const o = new T.BufferGeometry();
  o.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  o.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  o.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
  return o;
}
export { cv, ctex, css, rng };

// ---- ball ---------------------------------------------------------------------
let ballTex;
export function makeBall(r = 0.121) {
  if (!ballTex) {
    const [c, x] = cv(1024, 512);
    x.fillStyle = '#c8602a';
    x.fillRect(0, 0, 1024, 512);
    const n = rng(3);
    for (let i = 0; i < 16000; i++) {
      x.fillStyle = n() > 0.5 ? 'rgba(70,24,6,.3)' : 'rgba(255,190,130,.16)';
      x.beginPath();
      x.arc(n() * 1024, n() * 512, 1.7, 0, 7);
      x.fill();
    }
    x.strokeStyle = '#17110d';
    seams(x);
    ballTex = ctex(c);
    ballTex.wrapS = T.RepeatWrapping;
  }
  const bump = ballSurface(seams),
    b = new T.Mesh(
      new T.SphereGeometry(r, 64, 44),
      new T.MeshStandardMaterial({ map: ballTex, roughness: 0.56, bumpMap: bump, bumpScale: 1.6, envMapIntensity: 0.9 }),
    );
  b.castShadow = true;
  b.layers.enable(1);
  return b;
}
function seams(x) {
  x.lineWidth = 9;
  x.beginPath();
  x.moveTo(0, 256);
  x.lineTo(1024, 256);
  x.stroke();
  for (const k of [0, 512, 1024]) {
    x.beginPath();
    x.moveTo(k, 0);
    x.lineTo(k, 512);
    x.stroke();
  }
  for (const k of [256, 768])
    for (const s of [-1, 1]) {
      x.beginPath();
      for (let i = 0; i <= 40; i++) {
        const v = (i / 40) * 512;
        x.lineTo(k + s * (150 - 100 * Math.sin((i / 40) * PI) ** 2 * 0.9), v);
      }
      x.stroke();
    }
}
