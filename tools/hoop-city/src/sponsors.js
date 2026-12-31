// The companies that pay for all this, every one of them made up, and the name on the building.
// One set of artwork, used on the ribbon boards, the scorer's table, the floor, the baskets,
// both concourses, the backdrops, the blimp and the front of the arena.
import * as T from 'three';
import { teams } from './data.js';

const FONT = '"Barlow Condensed","Arial Narrow","Roboto Condensed",Impact,system-ui,sans-serif';
const hex = c => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
const P = (x, pts, fill) => {
  x.beginPath();
  pts.forEach(p => x.lineTo(...p));
  x.closePath();
  if (fill) x.fillStyle = fill;
  x.fill();
};
const O = (x, a, b, r, fill, r2 = r) => {
  x.beginPath();
  x.ellipse(a, b, r, r2, 0, 0, 7);
  if (fill) x.fillStyle = fill;
  x.fill();
};
// Marks are drawn in a box from -1 to 1. i is the ink, b the background.
export const SPONSORS = [
  {
    k: 'air',
    name: 'SKYHOPPER',
    full: 'SKYHOPPER AIRLINES',
    tag: 'EVERY SEAT IS A WINDOW',
    b: 0x12489a,
    i: '#ffffff',
    a: '#ffc23d',
    mark(x, i, b, a) {
      P(
        x,
        [
          [-1, 0.25],
          [0.95, -0.75],
          [0.1, 0.75],
          [-0.12, 0.28],
        ],
        i,
      );
      P(
        x,
        [
          [-0.12, 0.28],
          [0.95, -0.75],
          [-0.28, 0.12],
        ],
        a,
      );
      P(
        x,
        [
          [-0.12, 0.28],
          [0.02, 0.5],
          [-0.3, 0.8],
        ],
        a,
      );
    },
  },
  {
    k: 'soda',
    name: 'FIZZAROO',
    full: 'FIZZAROO SODA',
    tag: 'HOP TO IT',
    b: 0xc8202f,
    i: '#ffffff',
    a: '#ffd34d',
    mark(x, i, b, a) {
      P(
        x,
        [
          [-0.5, -0.62],
          [0.5, -0.62],
          [0.36, 0.95],
          [-0.36, 0.95],
        ],
        i,
      );
      x.fillStyle = a;
      x.fillRect(-0.6, -0.78, 1.2, 0.2);
      P(
        x,
        [
          [0.05, -0.75],
          [0.3, -1],
          [0.42, -0.94],
          [0.2, -0.75],
        ],
        a,
      );
      for (const [p, q, r] of [
        [-0.14, 0.5, 0.13],
        [0.13, 0.2, 0.17],
        [-0.12, -0.12, 0.1],
      ])
        O(x, p, q, r, hex(b));
    },
  },
  {
    k: 'pizza',
    name: 'BIG SLICE',
    full: 'BIG SLICE PIZZA',
    tag: 'FOLD IT LIKE YOU MEAN IT',
    b: 0x1f6b3a,
    i: '#ffffff',
    a: '#ffb52e',
    mark(x, i, b, a) {
      P(
        x,
        [
          [-0.85, -0.55],
          [0.85, -0.55],
          [0, 0.98],
        ],
        a,
      );
      x.fillStyle = i;
      x.beginPath();
      x.roundRect(-0.95, -0.85, 1.9, 0.36, 0.18);
      x.fill();
      for (const [p, q, r] of [
        [-0.32, -0.2, 0.17],
        [0.3, -0.12, 0.15],
        [0, 0.32, 0.15],
      ])
        O(x, p, q, r, '#c8202f');
    },
  },
  {
    k: 'chips',
    name: 'KRUNCHERS',
    full: 'KRUNCHERS CHIPS',
    tag: 'LOUDER THAN THE CROWD',
    b: 0xe87a12,
    i: '#2a1206',
    a: '#ffffff',
    mark(x, i, b, a) {
      x.save();
      x.rotate(-0.4);
      O(x, 0, 0, 0.92, a, 0.62);
      x.strokeStyle = hex(b);
      x.lineWidth = 0.1;
      for (const y of [-0.28, 0, 0.28]) {
        x.beginPath();
        x.moveTo(-0.62, y);
        x.quadraticCurveTo(0, y + 0.22, 0.62, y);
        x.stroke();
      }
      x.restore();
      O(x, 0.72, -0.52, 0.3, hex(b));
    },
  },
  {
    k: 'volt',
    name: 'VOLT RUSH',
    full: 'VOLT RUSH',
    tag: 'THE FOURTH-QUARTER DRINK',
    b: 0x14171d,
    i: '#c8ff3d',
    a: '#ffffff',
    mark(x, i) {
      P(
        x,
        [
          [0.3, -1],
          [-0.6, 0.15],
          [-0.04, 0.15],
          [-0.3, 1],
          [0.62, -0.22],
          [0.06, -0.22],
        ],
        i,
      );
    },
  },
  {
    k: 'phone',
    name: 'BUZZLINE',
    full: 'BUZZLINE MOBILE',
    tag: 'FULL BARS IN THE CHEAP SEATS',
    b: 0x6a25b8,
    i: '#ffffff',
    a: '#5fe3ff',
    mark(x, i, b, a) {
      [0.35, 0.75, 1.2, 1.7].forEach((h, n) => {
        x.fillStyle = n > 2 ? a : i;
        x.fillRect(-0.9 + n * 0.48, 0.88 - h, 0.34, h);
      });
    },
  },
  {
    k: 'bank',
    name: 'NORTHPEAK',
    full: 'NORTHPEAK BANK',
    tag: 'WE COUNT EVERY POINT',
    b: 0x0f3d3a,
    i: '#ffffff',
    a: '#4fd1a5',
    mark(x, i, b, a) {
      P(
        x,
        [
          [-1, 0.8],
          [-0.1, -0.85],
          [0.8, 0.8],
        ],
        i,
      );
      P(
        x,
        [
          [0.05, 0.8],
          [0.5, -0.05],
          [1, 0.8],
        ],
        a,
      );
      P(
        x,
        [
          [-0.1, -0.85],
          [-0.42, -0.26],
          [-0.2, -0.1],
          [-0.05, -0.3],
          [0.1, -0.12],
          [0.2, -0.3],
        ],
        a,
      );
    },
  },
  {
    k: 'auto',
    name: 'CITY MOTORS',
    full: 'CITY MOTORS',
    tag: 'TAKE THE LONG WAY HOME',
    b: 0x2b3440,
    i: '#ffffff',
    a: '#ff6a3d',
    mark(x, i, b, a) {
      O(x, 0, 0, 0.98, i);
      O(x, 0, 0, 0.8, hex(b));
      P(
        x,
        [
          [-0.6, 0.42],
          [-0.22, -0.55],
          [-0.02, -0.55],
          [-0.24, 0.42],
        ],
        a,
      );
      P(
        x,
        [
          [0.6, 0.42],
          [0.22, -0.55],
          [0.02, -0.55],
          [0.24, 0.42],
        ],
        i,
      );
    },
  },
  {
    k: 'ice',
    name: 'MOO TOWN',
    full: 'MOO TOWN CREAMERY',
    tag: 'TWO SCOOPS, NO FOULS',
    b: 0xf6c9d8,
    i: '#3a2030',
    a: '#ffffff',
    mark(x, i, b, a) {
      P(
        x,
        [
          [-0.42, 0.1],
          [0.42, 0.1],
          [0, 1],
        ],
        '#d8913f',
      );
      O(x, 0, -0.12, 0.52, a);
      O(x, -0.18, -0.2, 0.16, i, 0.11);
      O(x, 0.22, 0.04, 0.12, i, 0.09);
      O(x, 0, -0.68, 0.32, '#e8527c');
    },
  },
  {
    k: 'socks',
    name: 'HOOP SOCKS',
    full: 'HOOP SOCKS',
    tag: 'ANKLES INCLUDED',
    b: 0xf2f4f7,
    i: '#15181e',
    a: '#e0402a',
    mark(x, i, b, a) {
      x.fillStyle = i;
      x.beginPath();
      x.moveTo(-0.4, -0.95);
      x.lineTo(0.3, -0.95);
      x.lineTo(0.3, 0.1);
      x.quadraticCurveTo(0.35, 0.4, 0.8, 0.45);
      x.quadraticCurveTo(1.02, 0.8, 0.65, 0.92);
      x.lineTo(-0.15, 0.92);
      x.quadraticCurveTo(-0.45, 0.8, -0.4, 0.3);
      x.fill();
      x.fillStyle = a;
      x.fillRect(-0.4, -0.72, 0.7, 0.17);
      x.fillRect(-0.4, -0.4, 0.7, 0.17);
    },
  },
];
// Naming rights: ten companies and five kinds of building make fifty different names.
const KIND = ['ARENA', 'CENTER', 'FIELDHOUSE', 'DOME', 'GARDEN'];
const at = i => ((i % teams.length) + teams.length) % teams.length;
export const namedBy = i => SPONSORS[at(i) % 10];
export const arenaName = i => `${namedBy(i).name} ${KIND[Math.floor(at(i) / 10)]}`;
// The rest of tonight's partners, the one on the building first.
export const partners = i => SPONSORS.map((_, k) => SPONSORS[(at(i) + k) % 10]);

// Whose building tonight's game is in. Not always the home club's: see the arena option.
export const house = { club: null };

// ---- artwork -------------------------------------------------------------------------
export const mark = (x, s, px, py, r, ink = s.i, bg = s.b, acc = s.a) => {
  x.save();
  x.translate(px, py);
  x.scale(r, r);
  s.mark(x, ink, bg, acc);
  x.restore();
};
const line = (x, t, px, py, size, ink, max, align) => {
  x.font = `800 ${size}px ${FONT}`;
  x.textAlign = align;
  x.textBaseline = 'middle';
  x.fillStyle = ink;
  x.fillText(t, px, py, max);
};
// An ad laid out for the box it has to fill: a strip, a panel or a poster.
export function ad(x, s, X, Y, W, H, o = {}) {
  x.save();
  x.beginPath();
  x.rect(X, Y, W, H);
  x.clip();
  if (!o.bare) {
    const g = x.createLinearGradient(X, Y, X + W * 0.3, Y + H);
    g.addColorStop(0, hex(s.b));
    g.addColorStop(1, hex(s.b));
    x.fillStyle = g;
    x.fillRect(X, Y, W, H);
  }
  const tag = o.tag ?? s.tag;
  if (H > W * 1.1) {
    x.globalAlpha = 0.14;
    mark(x, s, X + W * 0.72, Y + H * 0.8, W * 0.62);
    x.globalAlpha = 1;
    mark(x, s, X + W / 2, Y + H * 0.34, W * 0.27);
    line(x, s.name, X + W / 2, Y + H * 0.64, W * 0.23, s.i, W * 0.86, 'center');
    line(x, tag, X + W / 2, Y + H * 0.76, W * 0.09, s.a === '#ffffff' ? s.i : s.a, W * 0.86, 'center');
    line(x, 'PROUD PARTNER', X + W / 2, Y + H * 0.93, W * 0.062, s.i, W * 0.8, 'center');
  } else {
    // The mark, then the words, centered together.
    const two = tag && H > 100 && W / H < 7,
      size = H * (two ? 0.46 : 0.62),
      r = H * 0.34;
    x.font = `800 ${size}px ${FONT}`;
    const words = o.name || s.full,
      tw = Math.min(x.measureText(words).width, W - r * 3.6),
      x0 = X + (W - tw - r * 2.7) / 2;
    mark(x, s, x0 + r, Y + H / 2, r);
    line(x, words, x0 + r * 2.7, Y + H * (two ? 0.4 : 0.54), size, s.i, tw, 'left');
    if (two) line(x, tag, x0 + r * 2.7, Y + H * 0.76, H * 0.2, s.a === '#ffffff' ? s.i : s.a, tw, 'left');
  }
  x.restore();
}
const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.round(w);
  c.height = Math.round(h);
  return [c, c.getContext('2d')];
};
const tex = c => {
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
// An ad on a board, w by h meters.
export function adSign(s, w, h, o = {}) {
  const k = Math.min(200, 1024 / Math.max(w, h)),
    [c, x] = canvas(w * k, h * k);
  ad(x, s, 0, 0, c.width, c.height, o);
  return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex(c), color: o.dim ? new T.Color().setScalar(o.dim) : 0xffffff }));
}
// The name of the arena in lights, with whose house it is underneath.
export function nameSign(club, w, h, o = {}) {
  club = house.club ?? club;
  const s = namedBy(club),
    k = Math.min(200, 2048 / w),
    [c, x] = canvas(w * k, h * k),
    W = c.width,
    H = c.height;
  x.fillStyle = hex(s.b);
  x.fillRect(0, 0, W, H);
  x.fillStyle = s.a;
  x.fillRect(0, H * 0.955, W, H * 0.045);
  const r = H * 0.34,
    size = H * (o.sub === '' ? 0.72 : 0.6);
  x.font = `800 ${size}px ${FONT}`;
  const t = (o.pre || '') + arenaName(club),
    tw = Math.min(x.measureText(t).width, W * 0.96 - r * 2.7),
    x0 = (W - tw - r * 2.7) / 2;
  mark(x, s, x0 + r, H * 0.47, r);
  line(x, t, x0 + r * 2.7, H * (o.sub === '' ? 0.52 : 0.4), size, s.i, tw, 'left');
  if (o.sub !== '')
    line(x, o.sub || `HOME OF THE ${teams[club][1].toUpperCase()}`, x0 + r * 2.7, H * 0.79, H * 0.2, s.a === '#ffffff' ? s.i : s.a, tw, 'left');
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex(c) }));
  return m;
}

// Many posters out of one picture: one draw call for a whole concourse.
export class Ads {
  constructor(club) {
    const W = 340,
      H = 510,
      [c, x] = canvas(W * 5, H * 2);
    partners(club).forEach((s, i) => ad(x, s, (i % 5) * W, Math.floor(i / 5) * H, W, H));
    this.map = tex(c);
    this.geo = [];
  }
  put(k, m) {
    const g = new T.PlaneGeometry(2 / 3, 1).applyMatrix4(m),
      u = g.attributes.uv;
    for (let i = 0; i < 4; i++) u.setXY(i, ((k % 5) + u.getX(i)) / 5, (1 - Math.floor((k % 10) / 5) + u.getY(i)) / 2);
    this.geo.push(g);
  }
  mesh() {
    const n = this.geo.length,
      pos = new Float32Array(n * 12),
      uv = new Float32Array(n * 8),
      idx = [];
    this.geo.forEach((g, i) => {
      pos.set(g.attributes.position.array, i * 12);
      uv.set(g.attributes.uv.array, i * 8);
      idx.push(...[0, 2, 1, 2, 3, 1].map(k => k + i * 4));
      g.dispose();
    });
    const G = new T.BufferGeometry();
    G.setAttribute('position', new T.BufferAttribute(pos, 3));
    G.setAttribute('uv', new T.BufferAttribute(uv, 2));
    G.setIndex(idx);
    const m = new T.Mesh(G, new T.MeshBasicMaterial({ map: this.map, color: 0xe4e6ea }));
    m.frustumCulled = false;
    return m;
  }
}

// ---- inside the bowl -----------------------------------------------------------------
export class Partners {
  constructor(ar) {
    this.ar = ar;
    this.club = house.club = ar.team;
    this.L = partners(ar.team);
    this.n = 0;
    this.t = 0;
    this.group = new T.Group();
    // The padding under each basket.
    ar.hoops.forEach((h, i) => {
      const s = this.L[i],
        [c, x] = canvas(200, 600);
      x.fillStyle = hex(s.b);
      x.fillRect(0, 0, 200, 600);
      mark(x, s, 100, 110, 62);
      x.translate(100, 385);
      x.rotate(-Math.PI / 2);
      line(x, s.name, 0, 6, 118, s.i, 380, 'center');
      const p = new T.Mesh(new T.PlaneGeometry(0.6, 1.8), new T.MeshStandardMaterial({ map: tex(c), roughness: 0.7 }));
      p.rotation.set(0, -Math.PI / 2, 0.0);
      p.position.set(-0.213, 0, 0);
      const g = new T.Group();
      g.position.set(16.35, 1.3, 0);
      g.rotation.z = 0.12;
      g.add(p);
      h.group.add(g);
    });
    // A blimp that takes its time over the stands.
    const s = this.L[2],
      [c, x] = canvas(1024, 512);
    x.fillStyle = '#f2f4f7';
    x.fillRect(0, 0, 1024, 512);
    x.fillStyle = hex(s.b);
    x.fillRect(0, 150, 1024, 212);
    for (const u of [0, 512]) ad(x, s, u + 90, 176, 332, 160, { bare: 1, name: s.name, tag: '' });
    const b = (this.blimp = new T.Group()),
      skin = new T.MeshStandardMaterial({ map: tex(c), roughness: 0.45, emissive: 0x2a2d33 }),
      hull = new T.Mesh(new T.SphereGeometry(1, 48, 28), skin),
      grey = new T.MeshStandardMaterial({ color: s.b, roughness: 0.5, emissive: 0x14161a });
    hull.scale.set(2.1, 0.8, 0.8);
    b.add(hull);
    const box = (w, h, d, x, y, z, rx = 0) => {
      const q = new T.Mesh(new T.BoxGeometry(w, h, d), grey);
      q.position.set(x, y, z);
      q.rotation.x = rx;
      b.add(q);
    };
    box(0.7, 0.24, 0.3, 0.1, -0.86, 0);
    for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) box(0.62, 0.62, 0.05, -1.75, Math.cos(r) * 0.5, Math.sin(r) * 0.5, r);
    this.group.add(b);
    ar.group.add(this.group);
    this.fly(0);
  }
  fly(t) {
    const a = t * 0.045 + 0.9,
      x = Math.cos(a) * 21,
      z = Math.sin(a) * 15.5;
    this.blimp.position.set(x, 14.6 + Math.sin(t * 0.5) * 0.25, z);
    this.blimp.rotation.set(Math.sin(t * 0.7) * 0.03, Math.atan2(-Math.cos(a) * 15.5, -Math.sin(a) * 21), 0);
  }
  // The scorer's table: two partners either side of the name on the building.
  table(x) {
    const A = this.L[1 + (this.n % 9)],
      B = this.L[1 + ((this.n + 4) % 9)];
    ad(x, A, 0, 0, 300, 128, { name: A.name, tag: '' });
    ad(x, B, 724, 0, 300, 128, { name: B.name, tag: '' });
    ad(x, this.L[0], 300, 0, 424, 128, { name: arenaName(this.club), tag: '' });
  }
  // What the ribbon says when nothing is happening: the club, then a partner, and round again.
  ribbon() {
    const ar = this.ar;
    if (this.n++ % 2 === 0) ar.led(ar.home, undefined, undefined, 1);
    else {
      const s = this.L[(this.n >> 1) % 10];
      ar.led(`${s.full}   ${s.tag}`, s.b, s.i, 1, s);
    }
    ar.table?.();
  }
  tick(dt, t) {
    this.fly(t);
    if ((this.t -= dt) > 0) return;
    this.t = 11;
    this.ribbon();
  }
}
