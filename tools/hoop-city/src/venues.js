// 3D sets for the jobs that happen away from the court. Each returns
// {group, cam, actors, update(dt), ...handles used by its shift}.
import { mirror, mirrorU } from './post.js';
import * as T from 'three';
import { Actor, npc } from './people.js';
import { Hoop, courtCanvas, makeBall, cv, ctex, css, FONT, mergeBoxes, rng } from './arena.js';
import { RACKS } from './aisles.js';
import { shade, clothNormal } from './human.js';
import { logo, nick, teams, abbr } from './data.js';
import { clamp } from './anim.js';
import { ad, nameSign, partners } from './sponsors.js';

const PI = Math.PI;
const mats = new Map();
export const ROOM_RU = mirrorU();
// Nothing real is one flat color: faint wear in the color and the shine of plain surfaces.
export function grain(m, k = 1) {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGr;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGr=position;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vGr;float gh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float gn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(gh(i),gh(i+vec3(1,0,0)),f.x),mix(gh(i+vec3(0,1,0)),gh(i+vec3(1,1,0)),f.x),f.y),mix(mix(gh(i+vec3(0,0,1)),gh(i+vec3(1,0,1)),f.x),mix(gh(i+vec3(0,1,1)),gh(i+vec3(1,1,1)),f.x),f.y),f.z);}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>\nfloat gr=gn(vGr*7.)*.6+gn(vGr*46.)*.4-.5;diffuseColor.rgb*=1.+gr*${(0.13 * k).toFixed(3)};`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+gr*${(0.3 * k).toFixed(3)},.04,1.);`,
      );
  };
  m.customProgramCacheKey = () => 'grain' + k;
  return m;
}
export const M = (c, r = 0.6, m = 0, o = {}) => {
  const k = [c, r, m, JSON.stringify(o)].join();
  if (!mats.has(k)) mats.set(k, grain(new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o })));
  return mats.get(k);
};
export const glow = (c, k = 1) => {
  const m = new T.MeshBasicMaterial({ color: c });
  m.color.multiplyScalar(k);
  return m;
};
export function rbox(w, h, d, r = 0.03, seg = 3) {
  r = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  const s = new T.Shape(),
    x = w / 2 - r,
    y = h / 2 - r;
  s.moveTo(-x, -y - 0);
  s.lineTo(x, -y);
  s.lineTo(x, y);
  s.lineTo(-x, y);
  const g = new T.ExtrudeGeometry(s, { depth: Math.max(0.0001, d - 2 * r), bevelThickness: r, bevelSize: r, bevelSegments: seg, curveSegments: 1 });
  g.translate(0, 0, -(d - 2 * r) / 2);
  return g;
}
export const add = (g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const o = new T.Mesh(geo, mat);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.castShadow = o.receiveShadow = true;
  g.add(o);
  return o;
};
export const cyl = (a, b, h, s = 28, open) => new T.CylinderGeometry(a, b, h, s, 1, open);
export function sign(text, w, h, bg, ink = '#fff', o = {}) {
  const [c, x] = cv(Math.round(w * 220), Math.round(h * 220));
  x.fillStyle = bg;
  x.fillRect(0, 0, c.width, c.height);
  if (o.stripe) {
    x.fillStyle = o.stripe;
    x.fillRect(0, c.height * 0.86, c.width, c.height * 0.14);
  }
  x.fillStyle = ink;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const L = [].concat(text);
  L.forEach((t, i) => {
    const s = (c.height * (o.size || 0.62)) / L.length;
    x.font = `800 ${s}px ${FONT}`;
    x.fillText(t, c.width / 2, ((c.height * (i + 0.54)) / L.length) * (o.stripe ? 0.9 : 1), c.width * 0.92);
  });
  const m = new T.MeshBasicMaterial({ map: ctex(c) });
  if (o.dim) m.color.setScalar(o.dim);
  const p = new T.Mesh(new T.PlaneGeometry(w, h), m);
  return p;
}
// line is how dark the joints are: 1 is black.
export function tiles(a, b, n = 8, size = 512, line = 0.72) {
  const [c, x] = cv(size, size),
    k = size / n,
    r = rng(5);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      x.fillStyle = r() > 0.5 ? a : b;
      x.fillRect(i * k, j * k, k, k);
      x.fillStyle = `rgba(0,0,0,${line * 0.5})`;
      x.fillRect(i * k + k - 2, j * k, 2, k);
      x.fillRect(i * k, j * k + k - 2, k, 2);
      x.fillStyle = `rgba(0,0,0,${r() * 0.05})`;
      x.fillRect(i * k, j * k, k, k);
    }
  return ctex(c, true);
}
export const room = (g, w, d, h, floor, wall, z0 = 0) => {
  g.userData.walls = { w, d, h, z: z0 };
  // Hard floors mirror the room a little; carpet, grass and asphalt do not.
  const k = clamp((0.86 - floor.roughness) * 0.42);
  if (k > 0.01) {
    floor = mirror(floor.clone(), ROOM_RU, k * 0.55, 0.12 + k * 1.6, 1.2 + floor.roughness * 2.4);
    g.userData.shine = 1;
  }
  wall = wall.isMeshStandardMaterial && !wall.map ? grain(wall.clone(), 0.6) : wall;
  const f = add(g, new T.PlaneGeometry(w, d), floor, 0, 0, z0, -PI / 2);
  f.castShadow = false;
  const wl = add(g, new T.PlaneGeometry(w, h), wall, 0, h / 2, z0 - d / 2);
  wl.castShadow = false;
  for (const s of [-1, 1]) {
    const q = add(g, new T.PlaneGeometry(d, h), wall, (s * w) / 2, h / 2, z0, 0, (-s * PI) / 2);
    q.castShadow = false;
  }
};
export class Venue {
  constructor(club) {
    this.group = new T.Group();
    this.actors = [];
    this.club = club;
    this.t = 0;
    this.cam = { p: [0, 1.7, 4], l: [0, 1.2, 0], f: 50 };
  }
  actor(a) {
    this.actors.push(a);
    this.group.add(a.root);
    return a;
  }
  drop(a) {
    this.actors = this.actors.filter(q => q !== a);
    a.dispose();
  }
  update(dt) {
    this.t += dt;
    for (const a of [...this.actors]) a.update(dt);
    this.mills?.forEach(f => f(dt));
    this.tick?.(dt);
  }
  dispose() {
    this.ends?.forEach(f => f());
    for (const a of this.actors) a.dispose();
    this.group.removeFromParent();
    this.group.traverse(o => {
      if (o.geometry && !o.isSkinnedMesh) {
        o.geometry.dispose();
        for (const m of [].concat(o.material)) m.map?.dispose();
      }
    });
  }
}

// ---- food models (shared with the order cards through 3D trays) ---------------
export const FOOD = {
  hotdog(done = 1) {
    const g = new T.Group(),
      bun = M(0xd9a04f, 0.75);
    const half = s => add(g, new T.CapsuleGeometry(0.032, 0.13, 8, 18), bun, 0, 0.03, s * 0.026, 0, 0, PI / 2);
    half(1);
    half(-1);
    const col = new T.Color(0xd9847a).lerp(new T.Color(0x8d3a22), clamp(done)).lerp(new T.Color(0x20120d), clamp((done - 1.25) * 3));
    add(g, new T.CapsuleGeometry(0.021, 0.16, 8, 18), new T.MeshStandardMaterial({ color: col, roughness: 0.35 }), 0, 0.056, 0, 0, 0, PI / 2);
    const pts = [];
    for (let i = 0; i <= 20; i++) pts.push(new T.Vector3(-0.075 + i * 0.0075, 0.078, Math.sin(i * 1.3) * 0.011));
    add(g, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 50, 0.0055, 7), M(0xf2c21a, 0.4));
    return g;
  },
  popcorn() {
    const g = new T.Group(),
      [c, x] = cv(256, 128);
    for (let i = 0; i < 12; i++) {
      x.fillStyle = i % 2 ? '#fff' : '#d22b2b';
      x.fillRect((i * 256) / 12, 0, 22, 128);
    }
    add(g, cyl(0.072, 0.052, 0.15, 30, true), new T.MeshStandardMaterial({ map: ctex(c), side: T.DoubleSide, roughness: 0.7 }), 0, 0.075, 0);
    const r = rng(8),
      k = [];
    for (let i = 0; i < 46; i++) {
      const a = r() * 6.28,
        q = Math.sqrt(r()) * 0.062;
      k.push(new T.IcosahedronGeometry(0.011 + r() * 0.006, 1).translate(Math.cos(a) * q, 0.146 + (0.07 - q) * 0.45 + r() * 0.012, Math.sin(a) * q));
    }
    add(g, mergeBoxes(k), M(0xfff0c2, 0.9));
    return g;
  },
  soda(fill = 1) {
    const g = new T.Group();
    add(g, cyl(0.043, 0.032, 0.14, 28, true), M(0xf4f6f8, 0.3, 0, { transparent: true, opacity: 0.55, side: T.DoubleSide }), 0, 0.07, 0);
    if (fill > 0.01) add(g, cyl(0.031 + 0.011 * fill, 0.031, 0.134 * fill, 26), M(0x4a1c10, 0.15), 0, 0.067 * fill + 0.002, 0);
    if (fill >= 0.85) {
      add(g, cyl(0.045, 0.045, 0.012, 28), M(0xffffff, 0.4), 0, 0.145, 0);
      add(g, cyl(0.004, 0.004, 0.1, 8), M(0xe03030, 0.4), 0.012, 0.19, 0, 0, 0, -0.15);
    }
    return g;
  },
  pretzel() {
    const g = new T.Group(),
      cp = [
        [-0.038, -0.066],
        [-0.004, -0.018],
        [0.036, 0.036],
        [0.066, 0.036],
        [0.079, -0.002],
        [0.058, -0.052],
        [0, -0.077],
        [-0.058, -0.052],
        [-0.079, -0.002],
        [-0.066, 0.036],
        [-0.036, 0.036],
        [0.004, -0.018],
        [0.038, -0.066],
      ],
      cv3 = new T.CatmullRomCurve3(cp.map(([x, z], i) => new T.Vector3(x, 0.016 + (i < 3 ? 0.014 - i * 0.004 : i > 9 ? 0.004 : 0), -z))),
      p = cv3.getPoints(60);
    add(g, new T.TubeGeometry(cv3, 110, 0.0135, 12), M(0x9a5522, 0.45));
    for (const e of [p[0], p[60]]) add(g, new T.SphereGeometry(0.0135, 12, 10), M(0x9a5522, 0.45), e.x, e.y, e.z);
    const r = rng(3),
      k = [];
    for (let i = 0; i < 34; i++) {
      const q = p[Math.floor(r() * 60)];
      k.push(new T.BoxGeometry(0.005, 0.005, 0.005).translate(q.x + (r() - 0.5) * 0.012, q.y + 0.0145, q.z + (r() - 0.5) * 0.012));
    }
    add(g, mergeBoxes(k), M(0xffffff, 0.5));
    return g;
  },
  // n: how far along it is, from the bottom bun up.
  burger(n = 5) {
    const g = new T.Group(),
      bun = M(0xc98a3e, 0.6);
    if (n > 0) add(g, cyl(0.062, 0.056, 0.022, 30), bun, 0, 0.012, 0);
    if (n > 1) add(g, cyl(0.064, 0.064, 0.02, 28), M(0x4a2415, 0.7), 0, 0.034, 0);
    if (n > 2) add(g, rbox(0.108, 0.006, 0.108, 0.003), M(0xffb321, 0.4), 0, 0.048, 0, 0, 0.6);
    if (n > 3) {
      const l = add(g, new T.TorusGeometry(0.052, 0.014, 8, 34), M(0x58a83a, 0.7), 0, 0.056, 0, PI / 2),
        q = l.geometry.attributes.position;
      for (let i = 0; i < q.count; i++) q.setZ(i, q.getZ(i) * 0.5 + Math.sin(i * 2.1) * 0.005);
      l.geometry.computeVertexNormals();
      add(g, cyl(0.05, 0.05, 0.008, 28), M(0xc9382c, 0.4), 0, 0.062, 0);
    }
    if (n > 4) {
      add(g, new T.SphereGeometry(0.064, 34, 14, 0, 7, 0, PI / 2), bun, 0, 0.066, 0).scale.y = 0.62;
      const r = rng(5),
        k = [];
      for (let i = 0; i < 26; i++) {
        const a = r() * 6.28,
          e = 0.35 + r() * 1.1;
        k.push(
          new T.SphereGeometry(0.0032, 6, 5).translate(
            Math.cos(a) * Math.cos(e) * 0.064,
            0.066 + Math.sin(e) * 0.041,
            Math.sin(a) * Math.cos(e) * 0.064,
          ),
        );
      }
      add(g, mergeBoxes(k), M(0xf7ecd0, 0.7));
    }
    return g;
  },
  // cheese: 0 to 1, top: jalapeños on
  nachos(cheese = 1, top = 1) {
    const g = new T.Group(),
      r = rng(9),
      k = [];
    add(g, rbox(0.19, 0.03, 0.14, 0.012), M(0xf2f4f7, 0.6), 0, 0.015, 0);
    for (let i = 0; i < 26; i++) {
      const e = new T.CylinderGeometry(0.03, 0.03, 0.004, 3);
      e.rotateX(r() * 1.4 - 0.7)
        .rotateY(r() * 6)
        .rotateZ(r() * 1.2 - 0.6);
      k.push(e.translate((r() - 0.5) * 0.12, 0.04 + r() * 0.03, (r() - 0.5) * 0.08));
    }
    add(g, mergeBoxes(k), M(0xe9b44c, 0.8));
    if (cheese > 0.05) add(g, new T.SphereGeometry(0.06, 26, 12), M(0xffa91f, 0.25), 0, 0.062, 0).scale.set(1.05 * cheese, 0.34, 0.75 * cheese);
    if (top)
      for (let i = 0; i < 6; i++)
        add(g, new T.TorusGeometry(0.011, 0.004, 6, 14), M(0x3f8f34, 0.5), Math.cos(i * 1.7) * 0.036, 0.084, Math.sin(i * 1.7) * 0.024, PI / 2);
    return g;
  },
  fries() {
    const g = new T.Group(),
      r = rng(4),
      k = [];
    add(g, rbox(0.1, 0.1, 0.05, 0.012), M(0xc9242b, 0.6), 0, 0.05, 0);
    for (let i = 0; i < 24; i++)
      k.push(
        new T.BoxGeometry(0.009, 0.08, 0.009)
          .rotateZ(r() * 0.4 - 0.2)
          .rotateX(r() * 0.3 - 0.15)
          .translate((r() - 0.5) * 0.078, 0.108 + r() * 0.022, (r() - 0.5) * 0.03),
      );
    add(g, mergeBoxes(k), M(0xf4c451, 0.7));
    return g;
  },
  icecream(n = 1) {
    const g = new T.Group(),
      pts = [];
    add(g, cyl(0.035, 0.012, 0.1, 24), M(0xd39a52, 0.85), 0, 0.05, 0);
    for (let i = 0; i <= 60 * n; i++) {
      const u = i / 60,
        a = u * 19;
      pts.push(new T.Vector3(Math.cos(a) * 0.024 * (1 - u), 0.108 + u * 0.07, Math.sin(a) * 0.024 * (1 - u)));
    }
    if (pts.length > 4) add(g, new T.TubeGeometry(new T.CatmullRomCurve3(pts), 90, 0.0165, 10), M(0xfff4e2, 0.35));
    return g;
  },
};

export class Kitchen extends Venue {
  prices(P) {
    const N = {
        burger: 'BURGER',
        nachos: 'NACHOS',
        fries: 'FRIES',
        icecream: 'ICE CREAM',
        popcorn: 'POPCORN',
        hotdog: 'HOT DOG',
        soda: 'SODA',
        pretzel: 'PRETZEL',
      },
      L = Object.keys(N).map(k => `${N[k]} ${P[k]}`);
    this.menu.clear();
    this.menu.add(sign([L.slice(0, 4).join('    '), L.slice(4).join('    ')], 5, 0.9, '#11151c', '#ffe9b8'));
  }
  // open: { name, c } for a stand out on the concourse, with no room around it.
  constructor(club, color, open) {
    super(club);
    const g = this.group,
      steel = M(0xb9c0c8, 0.3, 0.85),
      dark = M(0x1c2027, 0.5),
      C = css(color);
    this.menu = new T.Group();
    if (open) {
      const P = (w, h, m, x, y, z, ry = PI) => {
          const p = add(g, new T.PlaneGeometry(w, h), m, x, y, z, 0, ry);
          p.castShadow = false;
          return p;
        },
        k = open.c || color,
        wall = M(0xd8dde2, 0.6),
        trim = M(k, 0.55);
      wall.map = tiles('#f2f4f6', '#e6eaed', 10, 512, 0.8);
      wall.map.repeat.set(3, 1.2);
      // Everything faces the concourse, so the cooks' camera looks straight through from behind.
      P(9.9, 3.1, wall, 0, 1.55, 3.98);
      for (const x of [-4.95, 4.95]) P(3, 3.1, wall, x, 1.55, 2.5, x > 0 ? -PI / 2 : PI / 2);
      P(9.9, 0.06, glow(0xfff1d6, 1.6), 0, 2.98, 3.96);
      add(g, new T.PlaneGeometry(9.9, 5), M(0x70777f, 0.5), 0, 0.006, 1.52, -PI / 2);
      for (const x of [-4.86, 4.86]) add(g, rbox(0.16, 2.75, 0.16, 0.02), trim, x, 1.375, -0.72);
      P(9.9, 0.72, trim, 0, 3.02, -0.86);
      for (const x of [-4.95, 4.95]) P(4.85, 0.72, trim, x, 3.02, 1.56, x > 0 ? PI / 2 : -PI / 2);
      this.roof = P(9.9, 4.85, M(0x2a3038, 0.8), 0, 3.38, 1.56);
      this.roof.rotation.set(-PI / 2, 0, 0);
      const s1 = sign([open.name], 6, 0.56, css(k), '#ffffff');
      s1.position.set(0, 3.02, -0.88);
      s1.rotation.y = PI;
      g.add(s1);
      this.menu.position.set(0, 2.3, 3.94);
      this.menu.rotation.y = PI;
      add(g, rbox(6.9, 0.95, 0.8, 0.03), trim, -0.85, 0.475, -0.45);
      add(g, rbox(7.05, 0.06, 0.98, 0.025), M(0xe7e9ec, 0.55), -0.85, 0.98, -0.45);
      g.add(this.menu);
    } else {
      room(g, 16, 12, 4.2, new T.MeshStandardMaterial({ map: tiles('#8d9299', '#838890'), roughness: 0.4 }), M(0x5c636e, 0.85), -1.5);
      g.children[0].material.map.repeat.set(8, 6);
      add(g, rbox(7.4, 0.95, 0.8, 0.03), M(color, 0.55), -0.6, 0.475, -0.45);
      add(g, rbox(7.6, 0.06, 0.98, 0.025), M(0xe7e9ec, 0.22, 0.1), -0.6, 0.98, -0.45);
      const s1 = sign(['HOOP CITY EATS'], 4.4, 0.7, C);
      s1.position.set(0, 3.35, -7.42);
      g.add(s1);
      this.menu.position.set(0, 2.4, -7.42);
      g.add(this.menu);
      for (const x of [-5.4, 5.4]) {
        const p = sign([logo(teams[club][0]), nick(club)], 1.9, 2.4, C, '#fff', { size: 0.7 });
        p.position.set(x, 1.8, -7.41);
        g.add(p);
      }
      for (let i = -3; i <= 3; i++) add(g, rbox(1.4, 0.05, 0.5, 0.02), glow(0xfff1d6, 2.2), i * 2.2, 4.15, -3.5);
      for (const x of [-4.2, 4.2]) {
        add(g, cyl(0.24, 0.24, 4.2, 30), M(0x3b424d, 0.6), x, 2.1, -4.5);
        add(g, cyl(0.26, 0.26, 0.3, 30), M(color, 0.5), x, 1.2, -4.5);
      }
    }
    this.prices({ burger: 11, nachos: 9, fries: 6, icecream: 5, popcorn: 6, hotdog: 7, soda: 4, pretzel: 5 });
    // roller grill
    const gr = (this.grill = new T.Group());
    gr.position.set(-1.45, 1.01, -0.42);
    g.add(gr);
    add(gr, rbox(0.86, 0.13, 0.5, 0.02), steel, 0, 0.065, 0);
    this.rollers = [];
    for (let i = 0; i < 9; i++)
      this.rollers.push(add(gr, cyl(0.017, 0.017, 0.78, 16), M(0xd7dce2, 0.18, 0.95), 0, 0.15, -0.2 + i * 0.05, 0, 0, PI / 2));
    add(gr, rbox(0.9, 0.3, 0.012, 0.004), M(0xbfe3ff, 0.05, 0, { transparent: true, opacity: 0.22 }), 0, 0.26, -0.27, -0.25);
    this.dogs = [];
    for (let i = 0; i < 4; i++) this.dogs.push({ d: 0.25 + i * 0.22, m: null });
    // popcorn machine
    const pc = (this.pop = new T.Group());
    pc.position.set(-0.62, 1.01, -0.5);
    g.add(pc);
    const red = M(0xc0262b, 0.35);
    add(pc, rbox(0.52, 0.12, 0.46, 0.02), red, 0, 0.06, 0);
    add(pc, rbox(0.52, 0.14, 0.46, 0.03), red, 0, 0.8, 0);
    for (const x of [-0.24, 0.24]) for (const z of [-0.21, 0.21]) add(pc, cyl(0.012, 0.012, 0.66, 10), M(0xe6c36a, 0.3, 0.8), x, 0.45, z);
    add(pc, rbox(0.48, 0.62, 0.42, 0.01), M(0xdff1ff, 0.04, 0, { transparent: true, opacity: 0.13, depthWrite: false }), 0, 0.43, 0).castShadow =
      false;
    add(pc, cyl(0.085, 0.07, 0.1, 26), steel, 0, 0.62, 0);
    this.heap = add(
      pc,
      new T.SphereGeometry(0.21, 30, 14, 0, 7, 0, PI / 2),
      new T.MeshStandardMaterial({ color: 0xffeebc, roughness: 1, bumpMap: tiles('#fff', '#777', 26, 256), bumpScale: 5 }),
      0,
      0.12,
      0,
    );
    this.heap.scale.set(1.02, 0.9, 0.9);
    add(pc, rbox(0.4, 0.05, 0.06, 0.02), glow(0xffdf9a, 2.5), 0, 0.72, 0.1);
    this.kern = new T.InstancedMesh(new T.IcosahedronGeometry(0.013, 1), M(0xfff3cc, 0.9), 26);
    pc.add(this.kern);
    // soda fountain
    const sf = (this.soda = new T.Group());
    sf.position.set(0.72, 1.01, -0.52);
    g.add(sf);
    add(sf, rbox(0.52, 0.68, 0.34, 0.035), dark, 0, 0.34, -0.05);
    add(sf, rbox(0.52, 0.05, 0.46, 0.02), steel, 0, 0.03, 0.05);
    const sg = sign(['FRESH', 'POUR'], 0.4, 0.2, C);
    sg.position.set(0, 0.52, 0.126);
    sf.add(sg);
    for (const x of [-0.14, 0, 0.14]) {
      add(sf, cyl(0.02, 0.014, 0.07, 14), steel, x, 0.36, 0.15);
      add(sf, rbox(0.04, 0.06, 0.03, 0.01), M([0xd22, 0xf90, 0x2a6][Math.round((x + 0.14) / 0.14)] || color, 0.4), x, 0.42, 0.16);
    }
    this.cup = new T.Group();
    this.cup.position.set(0, 0.055, 0.15);
    sf.add(this.cup);
    this.stream = add(sf, cyl(0.006, 0.006, 0.26, 8), M(0x5a2412, 0.1), 0, 0.22, 0.15);
    this.stream.visible = false;
    // pretzel warmer
    const pw = (this.warm = new T.Group());
    pw.position.set(1.45, 1.01, -0.45);
    g.add(pw);
    add(pw, cyl(0.2, 0.24, 0.06, 32), M(0xd8a640, 0.3, 0.7), 0, 0.03, 0);
    this.rack = new T.Group();
    pw.add(this.rack);
    add(this.rack, cyl(0.012, 0.012, 0.56, 12), steel, 0, 0.32, 0);
    this.pretz = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28,
        p = FOOD.pretzel();
      p.position.set(Math.cos(a) * 0.13, 0.26 + (i % 2) * 0.19, Math.sin(a) * 0.13);
      p.rotation.set(PI / 2, 0, -a + PI / 2, 'YXZ');
      p.rotation.y = -a + PI / 2;
      this.rack.add(p);
      this.pretz.push(p);
    }
    add(
      pw,
      cyl(0.23, 0.23, 0.6, 32, true),
      M(0xdff1ff, 0.04, 0, { transparent: true, opacity: 0.13, side: T.DoubleSide, depthWrite: false }),
      0,
      0.36,
      0,
    ).castShadow = false;
    add(pw, cyl(0.12, 0.24, 0.08, 32), M(0xd8a640, 0.3, 0.7), 0, 0.69, 0);
    // Two side counters and an island in the middle: the hot kitchen.
    const top = open ? M(0xe7e9ec, 0.55) : M(0xe7e9ec, 0.22, 0.1),
      body = M(0x3a424d, 0.5, 0.3);
    for (const [x, z, w, d] of [
      [-4.45, 1.8, 0.9, 3.7],
      [4.45, 1.8, 0.9, 3.7],
      [0, 2.1, 2.7, 0.8],
    ]) {
      add(g, rbox(w, 0.92, d, 0.03), body, x, 0.46, z);
      add(g, rbox(w + 0.08, 0.06, d + 0.08, 0.02), top, x, 0.96, z);
    }
    pc.position.set(-4.4, 0.99, 0.6);
    pc.rotation.y = PI / 2;
    gr.position.set(-4.37, 0.99, 1.85);
    gr.rotation.y = PI / 2;
    sf.position.set(4.4, 0.99, 0.6);
    sf.rotation.y = -PI / 2;
    pw.position.set(4.4, 0.99, 1.85);
    // fryer: a basket on an arm over hot oil
    const fr = (this.fry = new T.Group());
    fr.position.set(-4.4, 0.99, 3.1);
    fr.rotation.y = PI / 2;
    g.add(fr);
    add(fr, rbox(0.62, 0.2, 0.5, 0.02), steel, 0, 0.1, 0);
    add(fr, rbox(0.52, 0.01, 0.4, 0.004), M(0xd99a2b, 0.1), 0, 0.2, 0);
    this.basket = new T.Group();
    add(this.basket, rbox(0.34, 0.14, 0.26, 0.01), new T.MeshStandardMaterial({ color: 0xaab2bb, wireframe: true }), 0, 0, 0);
    add(this.basket, cyl(0.012, 0.012, 0.34, 10), dark, 0, 0.06, 0.28, PI / 2 - 0.3);
    this.chips = add(this.basket, rbox(0.3, 0.09, 0.22, 0.02), M(0xf6e3a1, 0.8), 0, 0, 0);
    this.basket.position.y = 0.4;
    fr.add(this.basket);
    // soft-serve machine
    const ic = (this.ice = new T.Group());
    ic.position.set(4.4, 0.99, 3.1);
    ic.rotation.y = -PI / 2;
    g.add(ic);
    add(ic, rbox(0.5, 0.74, 0.42, 0.04), M(0xf3f5f7, 0.3), 0, 0.37, -0.06);
    add(ic, rbox(0.4, 0.2, 0.02, 0.01), M(0xf08fb3, 0.4), 0, 0.6, 0.155);
    add(ic, cyl(0.022, 0.014, 0.08, 16), steel, 0, 0.42, 0.2);
    add(ic, cyl(0.01, 0.01, 0.14, 10), dark, 0, 0.5, 0.22, 0.4);
    this.cone = new T.Group();
    this.cone.position.set(0, 0.2, 0.2);
    ic.add(this.cone);
    // griddle, and the board where burgers come together
    const gd = (this.griddle = new T.Group());
    gd.position.set(-0.75, 0.99, 2.1);
    g.add(gd);
    add(gd, rbox(0.62, 0.1, 0.56, 0.02), steel, -0.22, 0.05, 0);
    add(gd, rbox(0.56, 0.014, 0.48, 0.005), M(0x24282e, 0.35, 0.6), -0.22, 0.105, 0);
    add(gd, rbox(0.36, 0.03, 0.42, 0.01), M(0xb98a55, 0.7), 0.36, 0.015, 0);
    this.build = new T.Group();
    this.build.position.set(0.36, 0.032, 0.02);
    this.build.scale.setScalar(1.5);
    gd.add(this.build);
    // chip warmer and cheese pump
    const nc = (this.nach = new T.Group());
    nc.position.set(0.75, 0.99, 2.1);
    g.add(nc);
    add(nc, rbox(0.34, 0.46, 0.34, 0.02), M(0xdff1ff, 0.04, 0, { transparent: true, opacity: 0.16, depthWrite: false }), 0.36, 0.25, 0).castShadow =
      false;
    add(nc, rbox(0.36, 0.05, 0.36, 0.02), M(0xc0262b, 0.4), 0.36, 0.49, 0);
    add(
      nc,
      new T.SphereGeometry(0.16, 20, 12),
      new T.MeshStandardMaterial({ color: 0xe9b44c, roughness: 0.9, bumpMap: tiles('#fff', '#666', 18, 256), bumpScale: 5 }),
      0.36,
      0.1,
      0,
    ).scale.y = 0.9;
    add(nc, cyl(0.09, 0.09, 0.24, 28), steel, -0.32, 0.12, 0);
    add(nc, cyl(0.012, 0.012, 0.14, 10), steel, -0.32, 0.3, 0);
    add(nc, cyl(0.012, 0.012, 0.18, 10), steel, -0.24, 0.35, 0, 0, 0, PI / 2);
    this.pump = add(nc, cyl(0.035, 0.035, 0.03, 18), M(0xffb321, 0.4), -0.32, 0.39, 0);
    this.dish = new T.Group();
    this.dish.position.set(-0.05, 0.005, 0.05);
    this.dish.scale.setScalar(1.35);
    nc.add(this.dish);
    // tray
    this.tray = new T.Group();
    this.tray.visible = false;
    this.tray.position.set(0.05, 1.015, -0.2);
    g.add(this.tray);
    add(this.tray, rbox(0.56, 0.02, 0.36, 0.009), M(color, 0.5), 0, 0.01, 0);
    this.items = new T.Group();
    this.tray.add(this.items);
    this.cam = { p: [0, 2.02, 1.35], l: [0, 1.13, -1.15], f: 56 };
    if (open) return;
    for (let i = 0; i < 4; i++) {
      const w = this.actor(npc(200 + i));
      const walk = () => {
        const d = i % 2 ? 1 : -1;
        w.at(-d * 9, -4.8 - i * 0.5, 0).go([[d * 9, -4.8 - i * 0.5]], 1.2 + i * 0.12, () => setTimeout(walk, 900));
      };
      w.root.visible = true;
      walk();
      w.root.position.x = -6 + i * 4;
    }
  }
  setItems(list, fill) {
    this.items.clear();
    list.forEach((k, i) => {
      const f = FOOD[k](k === 'soda' ? 1 : 1);
      f.position.set(-0.19 + i * 0.13, 0.02, (i % 2) * 0.06 - 0.02);
      if (k === 'hotdog') f.rotation.y = 0.5;
      this.items.add(f);
    });
  }
  drawDog(i) {
    const d = this.dogs[i];
    if (d.m) {
      d.m.removeFromParent();
      d.m.geometry.dispose();
      d.m.material.dispose();
    }
    if (d.d < 0) {
      d.m = null;
      return;
    }
    d.q = Math.round(d.d * 14);
    const col = new T.Color(0xe59a8f).lerp(new T.Color(0x8d3a22), clamp(d.d)).lerp(new T.Color(0x1a0f0b), clamp((d.d - 1.25) * 3));
    d.m = add(
      this.grill,
      new T.CapsuleGeometry(0.023, 0.5, 8, 18),
      new T.MeshStandardMaterial({ color: col, roughness: 0.3 }),
      0,
      0.186,
      -0.15 + i * 0.1,
      0,
      0,
      PI / 2,
    );
  }
  tick(dt) {
    this.rollers.forEach(r => (r.rotation.x += dt * 3));
    this.dogs.forEach((d, i) => {
      if (d.m) d.m.rotation.x += dt * 3;
      if (Math.round(d.d * 14) !== d.q || (!d.m && d.d >= 0)) this.drawDog(i);
    });
    this.rack.rotation.y += dt * 0.7;
    const m = new T.Matrix4();
    for (let i = 0; i < 26; i++) {
      const t = (this.t * 1.4 + i * 0.137) % 1,
        a = i * 2.4;
      m.makeTranslation(Math.cos(a) * 0.13 * t, 0.64 + Math.sin(t * PI) * 0.1 - t * t * 0.42, Math.sin(a) * 0.13 * t);
      this.kern.setMatrixAt(i, m);
    }
    this.kern.instanceMatrix.needsUpdate = true;
    this.kern.visible = this.popping;
  }
  setCup(f) {
    const q = Math.round(f * 30);
    if (q === this._cq) return;
    this._cq = q;
    this.cup.clear();
    if (f >= 0) this.cup.add(FOOD.soda(Math.min(1, f)));
  }
}

// ---- cars and the lot ------------------------------------------------------------
export function car(color, type = 0) {
  const g = new T.Group(),
    body = new T.MeshPhysicalMaterial({ color, roughness: 0.28, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }),
    glass = M(0x0e151c, 0.06, 0.4),
    blk = M(0x111317, 0.7),
    chrome = M(0xcfd5db, 0.2, 0.9);
  const suv = type === 1,
    H = suv ? 1.72 : 1.4,
    s = new T.Shape();
  s.moveTo(-2.2, 0.34);
  s.lineTo(-2.24, 0.72);
  s.quadraticCurveTo(-2.2, 0.92, -1.95, 0.95);
  if (suv) {
    s.lineTo(-1.9, 0.98);
  } else s.lineTo(-1.45, 1);
  s.lineTo(1.0, 0.98);
  s.quadraticCurveTo(1.95, 0.92, 2.16, 0.74);
  s.quadraticCurveTo(2.28, 0.6, 2.22, 0.34);
  s.lineTo(1.78, 0.34);
  s.absarc(1.38, 0.34, 0.4, 0, PI, false);
  s.lineTo(-0.98, 0.34);
  s.absarc(-1.38, 0.34, 0.4, 0, PI, false);
  s.lineTo(-2.2, 0.34);
  const ex = (sh, w, b, m) => {
    const q = new T.ExtrudeGeometry(sh, { depth: w - 2 * b, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 14 });
    q.translate(0, 0, -(w - 2 * b) / 2);
    return add(g, q, m);
  };
  ex(s, 1.78, 0.09, body);
  const c = new T.Shape();
  if (suv) {
    c.moveTo(-1.98, 0.96);
    c.lineTo(-1.82, H - 0.12);
    c.quadraticCurveTo(-1.78, H, -1.6, H);
    c.lineTo(0.1, H);
    c.quadraticCurveTo(0.32, H, 0.45, H - 0.12);
    c.lineTo(1.05, 0.96);
  } else {
    c.moveTo(-1.62, 0.97);
    c.quadraticCurveTo(-1.1, H, -0.62, H);
    c.lineTo(0.02, H);
    c.quadraticCurveTo(0.38, H, 1.12, 0.97);
  }
  c.closePath();
  ex(c, 1.52, 0.1, glass);
  const rf = new T.Shape(),
    rx = suv ? [-1.66, 0.16] : [-0.72, 0.1];
  rf.moveTo(rx[0], H + 0.05);
  rf.lineTo(rx[1], H + 0.05);
  rf.lineTo(rx[1] + 0.1, H + 0.08);
  rf.lineTo(rx[0] - 0.08, H + 0.08);
  ex(rf, 1.44, 0.05, body);
  for (const z of [-0.8, 0.8]) {
    const p = add(g, rbox(0.06, 0.5, 0.03, 0.01), body, suv ? -0.75 : -0.45, 1.18, z * 0.985);
    p.rotation.x = z > 0 ? -0.18 : 0.18;
    add(g, rbox(0.13, 0.1, 0.16, 0.04), body, 0.82, 1.05, z * 1.22);
  }
  g.wheels = [];
  for (const x of [-1.38, 1.38])
    for (const z of [-0.8, 0.8]) {
      const w = new T.Group();
      add(w, new T.TorusGeometry(0.25, 0.1, 14, 30), blk);
      add(w, cyl(0.2, 0.2, 0.13, 26), M(0x5b6169, 0.3, 0.8), 0, 0, 0, PI / 2);
      for (let i = 0; i < 5; i++) add(w, rbox(0.04, 0.36, 0.15, 0.01), chrome, 0, 0, 0, 0, 0, (i * PI) / 5);
      w.position.set(x, 0.34, z);
      g.add(w);
      g.wheels.push(w);
    }
  for (const z of [-0.6, 0.6]) {
    add(g, rbox(0.07, 0.13, 0.36, 0.03), glow(0xfff4dd, 1.6), 2.24, 0.7, z);
    add(g, rbox(0.06, 0.12, 0.38, 0.03), glow(0xff2a1f, 1), -2.28, 0.76, z);
  }
  add(g, rbox(0.05, 0.2, 0.9, 0.02), blk, 2.29, 0.5, 0);
  g.traverse(o => {
    o.receiveShadow = false;
  });
  return g;
}
// Trees along the front, clear of the doors and the box office.
export const treeX = [-20, -15.6, -12.2, -5, 15.4, 19.6];
export class Lot extends Venue {
  constructor(club, color, mode) {
    super(club);
    const g = this.group,
      [c, x] = cv(1024, 1024),
      r = rng(6);
    x.fillStyle = '#3a3d43';
    x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 16000; i++) {
      x.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.09})`;
      x.fillRect(r() * 1024, r() * 1024, 2, 2);
    }
    const at = ctex(c, true);
    at.repeat.set(9, 7);
    const f = add(g, new T.PlaneGeometry(90, 70), new T.MeshStandardMaterial({ map: at, roughness: 0.92 }), 0, 0, 0, -PI / 2);
    f.castShadow = false;
    this.mode = mode;
    const W = M(0xf1f1ea, 0.8),
      line = (px, pz, w, d, m = W) => {
        const q = add(g, new T.PlaneGeometry(w, d), m, px, 0.012, pz, -PI / 2);
        q.castShadow = false;
        return q;
      };
    // arena facade
    add(g, rbox(46, 11, 6, 0.5), M(0x2b323d, 0.5, 0.3), 0, 5.5, -25);
    for (let i = 0; i < 11; i++)
      add(g, rbox(3.2, 5.6, 0.2, 0.08), new T.MeshBasicMaterial({ color: i % 2 ? 0xe8b66a : 0xc98f4a }), -19 + i * 3.8, 3.4, -21.95);
    const sg = nameSign(club, 20, 3.1);
    sg.position.set(0, 8.9, -21.9);
    g.add(sg);
    add(g, rbox(20.4, 3.5, 0.2, 0.06), M(0x11151c, 0.5), 0, 8.9, -22.02);
    for (const px of [-15, 15]) {
      const b = sign([logo(teams[club][0]), nick(club)], 4, 3.4, css(shade(color, 0.7)), '#fff', { size: 0.72 });
      b.position.set(px, 8.6, -21.9);
      g.add(b);
    }
    const lamps = [
      [-16, -9],
      [16, -9],
      [-16, 9],
      [16, 9],
      [6.4, -16.5],
    ];
    for (const [px, pz] of lamps) {
      add(g, cyl(0.09, 0.14, 8, 14), M(0x59616c, 0.4, 0.7), px, 4, pz);
      add(g, rbox(1.8, 0.14, 0.5, 0.05), glow(0xfff0cf, 3), px, 8, pz);
    }
    for (const px of treeX) {
      const t = new T.Group();
      add(t, cyl(0.1, 0.15, 1.7, 10), M(0x5c4632, 0.9), 0, 0.85, 0);
      for (let k = 0; k < 4; k++)
        add(
          t,
          new T.IcosahedronGeometry(0.95 - k * 0.13, 2),
          M([0x2f5a33, 0x376b3b][k % 2], 0.95),
          Math.sin(k * 2) * 0.35,
          2.1 + k * 0.45,
          Math.cos(k * 2) * 0.35,
        );
      t.position.set(px, 0, -18.6);
      g.add(t);
    }
    this.zones = {};
    if (mode === 'park') {
      const Z = {
        general: [-12.5, 3, 8, 0x3f7fd0, 'GENERAL'],
        access: [1.2, 3, 3, 0x2f6fe0, 'ACCESSIBLE'],
        ev: [8.8, 3, 3, 0x2fae6a, 'EV CHARGE'],
        drop: [9.5, -9.4, 3, 0xe0a52f, 'DROP-OFF'],
      };
      for (const [k, [x0, z0, n, col, name]] of Object.entries(Z)) {
        const z = (this.zones[k] = { slots: [], name, col });
        const horiz = k === 'drop';
        const rows = k === 'general' ? 2 : 1;
        for (let q = 0; q < rows; q++)
          for (let i = 0; i < n / (k === 'general' ? 1 : 1); i++) {
            const px = horiz ? x0 + (i - 1) * 5.6 : x0 + i * 2.75 - (k === 'general' ? 4.2 : 0) + 0,
              pz = horiz ? z0 : z0 + q * 6.2 - (rows > 1 ? 0 : 0);
            if (k === 'general' && i >= 5) continue;
            z.slots.push({ x: px, z: pz, ry: horiz ? 0 : PI / 2, car: null });
            if (horiz) {
              line(px, pz + 1.25, 4.9, 0.1);
              line(px, pz - 1.25, 4.9, 0.1);
            } else {
              line(px - 1.35, pz, 0.1, 5);
              line(px + 1.35, pz, 0.1, 5);
            }
            const pad = line(
              px,
              pz,
              horiz ? 4.8 : 2.5,
              horiz ? 2.3 : 4.8,
              new T.MeshBasicMaterial({ color: col, transparent: true, opacity: k === 'general' ? 0.1 : 0.3, depthWrite: false }),
            );
            z.slots.at(-1).pad = pad;
            if (k === 'ev') {
              add(g, rbox(0.4, 1.5, 0.3, 0.08), M(0xe9edf0, 0.3), px, 0.75, pz + 2.8);
              add(g, rbox(0.24, 0.3, 0.02, 0.01), glow(0x4bffa0, 1.4), px, 1.2, pz + 2.64);
            }
            if (k === 'access') {
              const s = sign('♿', 0.8, 0.8, '#2458c4');
              s.position.set(px, 0.02, pz + 1.2);
              s.rotation.x = -PI / 2;
              g.add(s);
            }
          }
        z.c = new T.Vector3(z.slots.reduce((a, s) => a + s.x, 0) / z.slots.length, 1.6, z.slots[0].z + (k === 'general' ? 3 : 0));
      }
      for (let i = 0; i < 16; i++) line(-20 + i * 2.7, -4, 1.4, 0.14, M(0xe8c23a, 0.8));
      this.cam = { p: [2, 17.5, 21], l: [0.5, 0, -2.2], f: 47 };
      this.gate = [-16.5, -4];
    } else {
      // exit junction: three queues feed one road
      for (let i = 0; i < 3; i++) {
        const px = -7 + i * 7;
        for (let k = 0; k < 9; k++) line(px - 1.9, 5 + k * 2.6, 0.12, 1.4);
        line(px + 1.9, 15, 0.12, 24);
        line(px, 2.6, 3.6, 0.4);
      }
      for (let i = 0; i < 24; i++) line(-26 + i * 2.6, -4.4, 1.4, 0.14, M(0xe8c23a, 0.8));
      for (let i = 0; i < 12; i++) line(14.6 + 0, -8.4 + i * 0.72, 3, 0.36);
      this.lanes = [-7, 0, 7].map(px => ({ x: px, cars: [], wait: 0 }));
      this.cam = { p: [3, 15.5, 22], l: [1.5, 0, 1.2], f: 50 };
      for (let i = 0; i < 6; i++) {
        const cn = new T.Group();
        add(cn, cyl(0.03, 0.2, 0.7, 20), M(0xff6a1f, 0.6), 0, 0.36, 0);
        add(cn, cyl(0.11, 0.14, 0.14, 20), M(0xffffff, 0.5), 0, 0.42, 0);
        add(cn, rbox(0.5, 0.05, 0.5, 0.02), M(0xff6a1f, 0.6), 0, 0.025, 0);
        cn.position.set([-10.5, -3.5, 3.5, 10.5, -10.5, 10.5][i], 0, i < 4 ? 1.4 : -7.4);
        g.add(cn);
      }
    }
  }
}

export class Shop extends Venue {
  constructor(club, color, accent) {
    super(club);
    const g = this.group,
      C = css(color);
    room(g, 20, 15.2, 4.4, new T.MeshStandardMaterial({ map: tiles('#7a5a3c', '#6d5035', 10), roughness: 0.45 }), M(0xdfe2e6, 0.9), -3.4);
    g.children[0].material.map.repeat.set(5, 4);
    const s = sign([logo(teams[club][0]) + ' ' + nick(club) + ' STORE'], 6.4, 0.9, C);
    s.position.set(-3.6, 3.6, -10.92);
    g.add(s);
    add(g, rbox(20, 0.4, 0.06, 0.02), M(color, 0.5), 0, 2.72, -10.92);
    add(g, new T.PlaneGeometry(20, 7), M(0x5d452f, 0.7), 0, -0.004, 7.6, -PI / 2);
    // carpet down the main aisle, from the door to the back
    const rug = add(g, new T.PlaneGeometry(2.2, 11.6), M(shade(color, 0.6), 0.95), -4, 0.006, -3.4, -PI / 2);
    rug.castShadow = false;
    this.shelf = {};
    const wood = M(0x8d6844, 0.55),
      wh = M(0xf3f4f6, 0.5),
      put = k => {
        const [x, z] = RACKS[k],
          b = sign(
            [
              {
                jersey: 'JERSEYS',
                cap: 'CAPS',
                scarf: 'SCARVES',
                ball: 'BASKETBALLS',
                tee: 'TEES',
                hoodie: 'HOODIES',
                mug: 'MUGS',
                foam: 'FOAM FINGERS',
              }[k],
            ],
            1.5,
            0.28,
            C,
          );
        b.position.set(x, 2.25, z);
        g.add(b);
        const q = new T.Group();
        q.position.set(x, 0, z);
        g.add(q);
        this.shelf[k] = { g: q, items: [], pos: new T.Vector3(x, 2.7, z) };
        return q;
      };
    // jerseys: hanging rail with a mannequin
    const cloth = new T.MeshStandardMaterial({ color, roughness: 0.8, normalMap: clothNormal(), side: T.DoubleSide });
    const jt = (() => {
      const [c, x] = cv(256, 256);
      x.fillStyle = C;
      x.fillRect(0, 0, 256, 256);
      x.fillStyle = '#fff';
      x.textAlign = 'center';
      x.font = `800 52px ${FONT}`;
      x.fillText(abbr(club), 128, 84);
      x.font = `800 120px ${FONT}`;
      x.fillText('1', 128, 200);
      return ctex(c);
    })();
    const jm = new T.MeshStandardMaterial({ map: jt, roughness: 0.8, side: T.DoubleSide });
    const js = new T.Shape();
    js.moveTo(-0.22, -0.34);
    js.lineTo(0.22, -0.34);
    js.lineTo(0.21, 0.08);
    js.quadraticCurveTo(0.13, 0.16, 0.15, 0.34);
    js.lineTo(0.09, 0.35);
    js.quadraticCurveTo(0, 0.18, -0.09, 0.35);
    js.lineTo(-0.15, 0.34);
    js.quadraticCurveTo(-0.13, 0.16, -0.21, 0.08);
    js.closePath();
    const jg = new T.ExtrudeGeometry(js, { depth: 0.05, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 });
    {
      const u = jg.attributes.uv,
        p = jg.attributes.position;
      for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / 0.5 + 0.5, (p.getY(i) + 0.34) / 0.7);
    }
    let q = put('jersey');
    add(q, cyl(0.02, 0.02, 2, 12), M(0xc9ced6, 0.2, 0.9), 0, 1.85, 0, 0, 0, PI / 2);
    for (const x of [-1, 1]) add(q, cyl(0.022, 0.022, 1.85, 12), M(0xc9ced6, 0.2, 0.9), x, 0.92, 0);
    for (let i = 0; i < 6; i++) this.shelf.jersey.items.push(add(q, jg, jm, -0.8 + i * 0.32, 1.44, -0.02, 0, 0.55, 0));
    const shelves = (o, w) => {
      for (const y of [0.5, 1.05, 1.6]) add(o, rbox(w, 0.05, 0.5, 0.015), wood, 0, y, 0);
      for (const x of [-w / 2, w / 2]) add(o, rbox(0.05, 1.9, 0.5, 0.015), wood, x, 0.95, 0);
    };
    q = put('cap');
    shelves(q, 1.9);
    for (let i = 0; i < 6; i++) {
      const cap = new T.Group();
      add(cap, new T.SphereGeometry(0.11, 26, 12, 0, 7, 0, PI / 2), cloth).scale.set(1, 1.05, 1.15);
      add(cap, cyl(0.1, 0.1, 0.01, 22), M(accent, 0.7), 0, 0.01, 0.1).scale.set(0.95, 1, 0.9);
      cap.position.set(-0.6 + (i % 3) * 0.6, i < 3 ? 1.63 : 1.08, 0.05);
      q.add(cap);
      this.shelf.cap.items.push(cap);
    }
    q = put('scarf');
    shelves(q, 1.9);
    for (let i = 0; i < 6; i++) {
      const sc = new T.Group();
      for (let k = 0; k < 5; k++) add(sc, rbox(0.34, 0.028, 0.3, 0.012), k % 2 ? M(accent, 0.95) : cloth, 0, 0.015 + k * 0.029, 0);
      sc.position.set(-0.6 + (i % 3) * 0.6, i < 3 ? 1.63 : 1.08, 0);
      q.add(sc);
      this.shelf.scarf.items.push(sc);
    }
    q = put('ball');
    for (const y of [0.35, 0.85, 1.35]) {
      for (const z of [-0.1, 0.1]) add(q, cyl(0.014, 0.014, 1.7, 10), M(0xc9ced6, 0.2, 0.9), 0, y, z, 0, 0, PI / 2);
    }
    for (const x of [-0.86, 0.86]) add(q, rbox(0.05, 1.7, 0.4, 0.015), M(0x2a2f37, 0.4), x, 0.85, 0);
    for (let i = 0; i < 6; i++) {
      const b = makeBall(0.12);
      b.position.set(-0.56 + (i % 3) * 0.56, i < 3 ? 1.5 : 1, 0);
      q.add(b);
      this.shelf.ball.items.push(b);
    }
    // folded tees and hoodies
    const fold = (k, w, d, y, tint) => {
      q = put(k);
      shelves(q, 2.1);
      for (let i = 0; i < 6; i++) {
        const o = new T.Group();
        for (let n = 0; n < 3; n++) add(o, rbox(w, y, d, y * 0.45), M(tint[n % tint.length], 0.95), 0, y * (n + 0.5), 0);
        add(o, rbox(w * 0.4, 0.008, d * 0.34, 0.003), M(accent, 0.7), 0, y * 3 + 0.003, 0.02);
        o.position.set(-0.66 + (i % 3) * 0.66, i < 3 ? 1.63 : 1.08, 0.03);
        q.add(o);
        this.shelf[k].items.push(o);
      }
    };
    fold('tee', 0.36, 0.3, 0.045, [0xf4f4f0, color, 0xf4f4f0]);
    fold('hoodie', 0.42, 0.36, 0.08, [color, 0x2b3038]);
    q = put('mug');
    shelves(q, 2.1);
    for (let i = 0; i < 6; i++) {
      const o = new T.Group();
      add(o, cyl(0.075, 0.07, 0.17, 30), M(i % 2 ? 0xf4f4f0 : color, 0.3), 0, 0.085, 0);
      add(o, cyl(0.064, 0.064, 0.01, 26), M(0x2a1a12, 0.4), 0, 0.166, 0);
      add(o, new T.TorusGeometry(0.045, 0.012, 10, 22), M(i % 2 ? 0xf4f4f0 : color, 0.3), 0.085, 0.085, 0);
      o.position.set(-0.66 + (i % 3) * 0.66, i < 3 ? 1.63 : 1.08, 0.05);
      q.add(o);
      this.shelf.mug.items.push(o);
    }
    q = put('foam');
    shelves(q, 2.1);
    for (let i = 0; i < 6; i++) {
      const o = new T.Group(),
        m = M(i % 2 ? accent : color, 0.95);
      add(o, rbox(0.2, 0.2, 0.09, 0.04), m, 0, 0.12, 0);
      add(o, new T.CapsuleGeometry(0.036, 0.17, 8, 18), m, 0.05, 0.31, 0);
      add(o, new T.CapsuleGeometry(0.034, 0.06, 8, 18), m, -0.12, 0.15, 0, 0, 0, 0.7);
      o.position.set(-0.66 + (i % 3) * 0.66, i < 3 ? 1.63 : 1.08, 0.05);
      q.add(o);
      this.shelf.foam.items.push(o);
    }
    // the counter: belt, scanner, register facing whoever works it
    add(g, rbox(5, 1, 0.8, 0.04), M(color, 0.5), 5, 0.5, 1.1);
    add(g, rbox(5.2, 0.06, 0.95, 0.025), wh, 5, 1.03, 1.1);
    add(g, rbox(1.7, 0.02, 0.5, 0.01), M(0x23272e, 0.8), 3.7, 1.065, 1.05);
    add(g, rbox(0.34, 0.025, 0.34, 0.01), M(0x15181d, 0.2, 0.4), 4.75, 1.066, 1.1);
    this.beam = add(g, rbox(0.26, 0.006, 0.02, 0.002), glow(0xff3a2a, 3), 4.75, 1.082, 1.1);
    const reg = new T.Group();
    add(reg, rbox(0.42, 0.3, 0.05, 0.02), M(0x16191e, 0.3), 0, 0.3, 0, -0.3);
    add(reg, rbox(0.36, 0.24, 0.01, 0.004), glow(0x2f6f9f, 1), 0, 0.305, 0.032, -0.3);
    add(reg, rbox(0.24, 0.05, 0.24, 0.02), M(0x16191e, 0.4), 0, 0.03, 0);
    add(reg, rbox(0.46, 0.09, 0.4, 0.015), M(0x23272e, 0.4), 0, 0.02, 0.02);
    reg.position.set(5.5, 1.08, 1.05);
    g.add(reg);
    const pay = sign(['PAY HERE'], 1.6, 0.34, C);
    pay.position.set(6.9, 2.05, 1.1);
    g.add(pay);
    add(g, cyl(0.02, 0.02, 0.85, 12), M(0x20252d, 0.5), 6.9, 1.48, 1.08);
    // rope line for the queue
    for (const x of [-0.8, 1, 2.8]) {
      add(g, cyl(0.03, 0.03, 0.95, 16), M(0xc9ced6, 0.2, 0.9), x, 0.48, -1.05);
      add(g, cyl(0.15, 0.16, 0.03, 26), M(0xc9ced6, 0.2, 0.9), x, 0.015, -1.05);
    }
    for (const x of [0.1, 1.9]) add(g, new T.TorusGeometry(1.2, 0.018, 8, 26, 1.7), M(color, 0.8), x, 1.98, -1.05, 0, 0, -PI / 2 - 0.85);
    this.cam = { p: [0, 2.35, 4.1], l: [0, 1.35, -1.6], f: 52 };
    const man = this.actor(
      new Actor({
        sex: 'm',
        skin: 'ma',
        cache: 'manneq',
        uniform: { main: color, alt: accent, ink: 0xffffff, team: abbr(club) },
        number: 1,
        name: '',
        scale: 0.84,
      }),
    );
    man.h.meshes.body.material = M(0xe9e9ec, 0.35);
    for (const k of ['eyes', 'brow']) man.h.meshes[k].visible = false;
    man.at(-8.6, 0.4, 0.7);
    man.play('hips');
    man.update(0.016);
    this.actors.pop();
    this.man = man;
  }
  dispose() {
    this.man.dispose();
    super.dispose();
  }
  stock(k, n) {
    this.shelf[k].items.forEach((o, i) => (o.visible = i < n));
  }
}

export class Gate extends Venue {
  constructor(club, color) {
    super(club);
    const g = this.group,
      C = css(color);
    room(g, 18, 16, 5, new T.MeshStandardMaterial({ map: tiles('#6d737c', '#646a73'), roughness: 0.35 }), M(0x49515d, 0.8), -3);
    g.children[0].material.map.repeat.set(6, 5);
    const s = nameSign(club, 11, 1.15, { pre: 'WELCOME TO ', sub: '' });
    s.position.set(0, 3.45, -10.9);
    g.add(s);
    for (let i = 0; i < 4; i++) {
      const x = -5.4 + i * 3.6;
      add(g, rbox(2.6, 2.9, 0.08, 0.03), new T.MeshBasicMaterial({ color: 0x22344a }), x, 1.5, -10.92);
      add(g, rbox(2.8, 0.1, 0.1, 0.03), M(0xc9ced6, 0.25, 0.9), x, 2.98, -10.88);
    }
    for (let i = -3; i <= 3; i++) add(g, rbox(1.6, 0.06, 0.4, 0.02), glow(0xf2f6ff, 2.4), i * 2.4, 4.95, -4);
    const st = M(0x2a3039, 0.35, 0.5),
      arch = x => {
        const a = new T.Group();
        for (const q of [-0.55, 0.55]) {
          add(a, rbox(0.16, 2.25, 0.55, 0.05), st, q, 1.12, 0);
          a['l' + (q > 0 ? 1 : 0)] = add(a, rbox(0.02, 1.9, 0.06, 0.008), new T.MeshBasicMaterial({ color: 0x3cff8a }), q * 0.84, 1.1, 0.24);
        }
        add(a, rbox(1.26, 0.24, 0.55, 0.05), st, 0, 2.32, 0);
        a.bar = add(a, rbox(0.8, 0.09, 0.03, 0.01), new T.MeshBasicMaterial({ color: 0x3cff8a }), 0, 2.32, 0.28);
        a.position.set(x, 0, -1.6);
        g.add(a);
        return a;
      };
    this.arch = [-3.4, 0, 3.4].map(arch);
    for (const x of [-2.4, 2.4])
      for (let i = 0; i < 4; i++) {
        add(g, cyl(0.03, 0.03, 1, 12), M(0xc9ced6, 0.2, 0.9), x * 0.55, 0.5, -3.6 - i * 1.6);
        add(g, cyl(0.16, 0.16, 0.03, 20), st, x * 0.55, 0.015, -3.6 - i * 1.6);
        if (i) add(g, rbox(0.03, 0.06, 1.55, 0.01), M(color, 0.7), x * 0.55, 0.92, -2.8 - i * 1.6);
      }
  }
  // 0 clear, 1 attention, 2 stop
  light(i, k) {
    const c = [0x3cff8a, 0xffc53c, 0xff4a3c][k],
      a = this.arch[i];
    for (const m of [a.l0, a.l1, a.bar]) m.material.color.setHex(c);
  }
}

export class Gym extends Venue {
  constructor(club, color, accent, quality) {
    super(club);
    const g = this.group;
    const t = ctex(courtCanvas({ team: club, color, accent, scale: quality === 'high' ? 96 : 60, practice: true }));
    t.anisotropy = 12;
    const f = add(g, new T.PlaneGeometry(32, 19), new T.MeshStandardMaterial({ map: t, roughness: 0.4, envMapIntensity: 0.7 }), 0, 0, 0, -PI / 2);
    f.castShadow = false;
    const wall = M(0xb9bec6, 0.9),
      H = 9;
    g.userData.walls = { w: 34, d: 21, h: H, z: 0 };
    const wm = (w, x, z, ry) => {
      const q = add(g, new T.PlaneGeometry(w, H), wall, x, H / 2, z, 0, ry);
      q.castShadow = false;
      const p = add(g, new T.PlaneGeometry(w, 2), M(color, 0.75), x, 1, z, 0, ry);
      p.translateZ(0.02);
      p.castShadow = false;
    };
    wm(34, 0, -10.5, 0);
    wm(34, 0, 10.5, PI);
    wm(21, 17, 0, -PI / 2);
    wm(21, -17, 0, PI / 2);
    for (let i = 0; i < 6; i++) {
      const w = add(g, new T.PlaneGeometry(4, 2.2), glow(0xcfe6ff, 1.25), -13 + i * 5.2, 6.6, -10.46);
      w.castShadow = false;
    }
    const s = sign(['WORK. REPEAT. WIN.'], 12, 1.2, css(shade(color, 0.8)));
    s.position.set(0, 3.7, -10.44);
    g.add(s);
    for (let i = -3; i <= 3; i++) {
      add(g, rbox(0.25, 0.3, 21, 0.04), M(0x59616c, 0.5, 0.5), i * 5, 8.7, 0);
      for (const z of [-5, 0, 5]) add(g, rbox(1.5, 0.12, 0.5, 0.04), glow(0xffffff, 3), i * 5, 8.4, z);
    }
    this.hoop = new Hoop(1, color);
    this.hoop2 = new Hoop(-1, color);
    g.add(this.hoop.group, this.hoop2.group);
    for (let k = 0; k < 2; k++) {
      const r = new T.Group();
      for (const y of [0.4, 0.85]) for (const z of [-0.11, 0.11]) add(r, cyl(0.014, 0.014, 1.6, 10), M(0xc9ced6, 0.2, 0.9), 0, y, z, 0, 0, PI / 2);
      for (const x of [-0.8, 0.8]) add(r, rbox(0.05, 1.1, 0.4, 0.015), M(0x20252d, 0.4), x, 0.55, 0);
      for (let i = 0; i < 10; i++) {
        const b = makeBall();
        b.position.set(-0.58 + (i % 5) * 0.29, i < 5 ? 1 : 0.55, 0);
        r.add(b);
      }
      r.position.set(-4 + k * 8, 0, -9.3);
      g.add(r);
    }
    this.ball = makeBall();
    g.add(this.ball);
    this.cam = { p: [2, 3, 8], l: [9, 1.6, 0], f: 48 };
  }
  tick(dt) {
    this.hoop.update(dt);
    this.hoop2.update(dt);
  }
}

export class Press extends Venue {
  constructor(club, color, who) {
    super(club);
    const g = this.group;
    room(g, 14, 12, 4.2, M(0x3a3f48, 0.95), M(0x20252d, 0.95), 0);
    const [c, x] = cv(1024, 512),
      L = partners(club);
    x.fillStyle = css(shade(color, 0.75));
    x.fillRect(0, 0, 1024, 512);
    x.textAlign = 'center';
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 4; j++) {
        x.fillStyle = 'rgba(255,255,255,.9)';
        if ((i + j) % 2) {
          x.font = '56px system-ui';
          x.fillText(logo(teams[club][0]), 90 + i * 170, 85 + j * 128);
        } else
          ad(x, { ...L[(i * 2 + j) % 5], i: '#ffffff', a: '#ffffff' }, 10 + i * 170, 40 + j * 128, 160, 52, {
            bare: 1,
            name: L[(i * 2 + j) % 5].name,
            tag: '',
          });
      }
    const bd = add(g, rbox(5.6, 2.8, 0.08, 0.03), [M(0x111, 0.5), new T.MeshStandardMaterial({ map: ctex(c), roughness: 0.8 })][1], 0, 1.7, -3.2);
    const p = bd.geometry.attributes.position,
      u = bd.geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 5.6 + 0.5, p.getY(i) / 2.8 + 0.5);
    add(g, rbox(3.2, 0.06, 0.8, 0.02), M(0x15191f, 0.4), 0, 0.78, -1.55);
    add(g, rbox(3.2, 0.74, 0.04, 0.02), M(color, 0.6), 0, 0.39, -1.18);
    for (const q of [-0.18, 0.1]) {
      add(g, cyl(0.008, 0.008, 0.3, 8), M(0x1a1e25, 0.4), q, 0.95, -1.32, 0.5);
      add(g, new T.CapsuleGeometry(0.022, 0.05, 6, 14), M(0x0f1115, 0.7), q, 1.08, -1.4, 0.5);
    }
    add(g, cyl(0.03, 0.026, 0.2, 18), M(0xa9d8ff, 0.1, 0, { transparent: true, opacity: 0.6 }), 0.7, 0.91, -1.5);
    add(g, rbox(0.5, 0.06, 0.5, 0.02), M(0x15191f, 0.5), 0, 0.47, -2.35);
    add(g, rbox(0.5, 0.6, 0.06, 0.02), M(0x15191f, 0.5), 0, 0.8, -2.6);
    for (const q of [-3.6, 3.6]) {
      add(g, cyl(0.02, 0.02, 2.6, 10), M(0x111, 0.5), q, 1.3, -0.4);
      add(g, rbox(0.8, 0.6, 0.1, 0.03), glow(0xfff5e6, 3), q, 2.6, -0.4, 0.2, q > 0 ? -0.7 : 0.7);
    }
    this.star = this.actor(who);
    who.at(0, -2.25, 0);
    who.a.seated = true;
    who.a.seat = 0.5;
    who.play('talk');
    this.reps = [];
    for (let i = 0; i < 6; i++) {
      const r = this.actor(npc(60 + i));
      const q = -2 + (i % 3) * 2,
        z = 1 + Math.floor(i / 3) * 1.2;
      add(g, rbox(0.5, 0.06, 0.48, 0.02), M(0x2b313a, 0.5), q, 0.46, z);
      add(g, rbox(0.5, 0.5, 0.05, 0.02), M(0x2b313a, 0.5), q, 0.76, z + 0.25);
      r.at(q, z, PI);
      r.a.seated = true;
      r.a.seat = 0.5;
      r.play('sit', { ph: i });
      this.reps.push(r);
    }
    this.cam = { p: [1.1, 1.75, 1.05], l: [-0.12, 1.2, -2.2], f: 42 };
  }
}
