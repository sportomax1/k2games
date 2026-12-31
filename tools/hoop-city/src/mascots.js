// The costumed mascots: a different character for every club. Each is a line in WHO, put together
// from one body suit and a kit of parts: fur, muzzle, ears, horns, crest, hat and tail.
import * as T from 'three';
import { Actor } from './people.js';
import { teams } from './data.js';

// By state: name, what it is, and what it is made of.
//   f fur, l muzzle and ears, m muzzle, e ears, h horns, c crest, t tail, w headgear, p coat pattern, x extras
const WHO = {
  CO: ['Flurry', 'yeti', { f: 0xe9f1f6, l: 0x9fc4d8, m: 'bear', h: 'goat', c: 'shag', w: 'none' }],
  MA: ['Anvil', 'bulldog', { f: 0xb98a5a, l: 0xf3ead9, m: 'jowl', e: 'flop', t: 'stub', x: 'patch', w: 'cap' }],
  CA: ['Goldie', 'lion', { f: 0xe0a83c, l: 0xf7e3b0, m: 'bear', e: 'round', c: 'mane', cc: 0x8a4a18, t: 'tuft', w: 'none' }],
  IL: ['Rumble', 'bull', { f: 0x8c2f22, l: 0xd9a98f, m: 'long', e: 'side', h: 'bull', t: 'tuft', x: 'ring', w: 'none' }],
  FL: ['Flash', 'flamingo', { f: 0xf47fa6, l: 0xfbe3ea, m: 'hook', bk: 0x20242c, c: 'plume', t: 'fan', x: 'wings', w: 'shades' }],
  NY: ['Midtown Max', 'gorilla', { f: 0x33363d, l: 0x7d7a78, m: 'ape', e: 'round', c: 'crest', w: 'crown' }],
  TX: ['Rustler', 'longhorn', { f: 0xb5622f, l: 0xf0d9bd, m: 'long', e: 'side', h: 'horns', t: 'tuft', w: 'cowboy' }],
  AL: ['Ember', 'dragon', { f: 0x3f7a4a, l: 0xe8c65a, m: 'snout', h: 'goat', c: 'spikes', cc: 0xe8703a, t: 'gator', w: 'none' }],
  AK: ['Borealis', 'husky', { f: 0x5b6b80, l: 0xf6f8fa, m: 'snout', e: 'point', t: 'bush', x: 'mask2', w: 'none' }],
  AZ: ['Blaze', 'phoenix', { f: 0xe2502a, l: 0xffc24a, m: 'beak', c: 'plume', cc: 0xffb02e, t: 'fan', x: 'wings', w: 'none' }],
  AR: ['Tusker', 'wild boar', { f: 0x6e3b2c, l: 0xd79a86, m: 'pig', e: 'point', h: 'tusks', c: 'mohawk', cc: 0x2a1714, t: 'thin', w: 'none' }],
  CT: ['Acorn', 'squirrel', { f: 0xa8622f, l: 0xf6e6cd, m: 'bear', e: 'tufts', t: 'plume', x: 'teeth', w: 'cap' }],
  DE: ['Henrietta', 'blue hen', { f: 0x3a6fd0, l: 0xf2f5fa, m: 'beak', c: 'comb', cc: 0xd8322a, t: 'fan', x: 'wings wattle', w: 'none' }],
  GA: ['Jetstream', 'hawk', { f: 0x7a4a2c, l: 0xf4e7d2, m: 'hook', c: 'plume', cc: 0x4a2c1a, t: 'fan', x: 'wings', w: 'goggles' }],
  HI: ['Honu', 'sea turtle', { f: 0x4f9a6a, l: 0xcfe6a8, m: 'wide', t: 'stub', x: 'shell', w: 'lei' }],
  ID: ['Cliff', 'mountain goat', { f: 0xf1ede4, l: 0xd9cdbb, m: 'long', e: 'side', h: 'goat', t: 'stub', x: 'beard', w: 'none' }],
  IN: ['Turbo', 'cheetah', { f: 0xe8b04a, l: 0xfbeccb, m: 'bear', e: 'round', t: 'thin', p: 'spots', x: 'tears', w: 'helmet' }],
  IA: ['Cornelius', 'crow', { f: 0x23262e, l: 0x4a505e, m: 'beak', bk: 0xe8a82e, c: 'plume', t: 'fan', x: 'wings', w: 'straw' }],
  KS: ['Twister', 'coyote', { f: 0xb09064, l: 0xf1e4cc, m: 'snout', e: 'big', t: 'bush', c: 'mohawk', cc: 0x6a5238, w: 'none' }],
  KY: ['Derby', 'horse', { f: 0x7a4526, l: 0xe8d5c2, m: 'long', e: 'point', c: 'horse', cc: 0x23150e, t: 'bush', x: 'blaze', w: 'none' }],
  LA: ['Boudreaux', 'alligator', { f: 0x4c8a3f, l: 0xd6e08f, m: 'gator', c: 'spikes', cc: 0x2f5f2a, t: 'gator', x: 'stalk', w: 'none' }],
  ME: ['Captain Puff', 'puffin', { f: 0x20242c, l: 0xf6f7f8, m: 'puffin', t: 'fan', x: 'wings face', w: 'sailor' }],
  MD: ['Old Pinch', 'crab', { f: 0xd8412c, l: 0xf6b18e, m: 'smile', x: 'stalk claws', w: 'none' }],
  MI: ['Piston', 'robot', { f: 0xaab4c0, l: 0x39424f, m: 'grill', x: 'bot', w: 'none' }],
  MN: ['Polaris', 'wolf', { f: 0x7f8b9b, l: 0xf0f3f6, m: 'snout', e: 'point', t: 'bush', c: 'mohawk', cc: 0x4a5462, x: 'mask2', w: 'beanie' }],
  MS: ['King Croak', 'bullfrog', { f: 0x5faa3f, l: 0xe6efa0, m: 'wide', x: 'stalk', w: 'crown' }],
  MO: ['Bullseye', 'owl', { f: 0x8a6440, l: 0xf0dcb8, m: 'beak', e: 'tufts', t: 'fan', x: 'wings rings', w: 'none' }],
  MT: ['Big Sky', 'grizzly bear', { f: 0x8a5a32, l: 0xe6c79a, m: 'bear', e: 'round', t: 'stub', w: 'cap' }],
  NE: ['Gusty', 'prairie dog', { f: 0xc99a5e, l: 0xf4e3c2, m: 'bear', e: 'small', t: 'thin', x: 'teeth cheeks', w: 'none' }],
  NV: ['Lucky', 'white tiger', { f: 0xf2f4f7, l: 0xffffff, m: 'bear', e: 'round', t: 'thin', p: 'stripes', w: 'top' }],
  NH: ['Boulder', 'moose', { f: 0x5e4030, l: 0xa88668, m: 'moose', e: 'side', h: 'moose', t: 'stub', x: 'beard', w: 'none' }],
  NJ: ['Tolly', 'raccoon', { f: 0x8b9098, l: 0xf0f1f3, m: 'snout', e: 'round', t: 'rings', x: 'mask', w: 'cap' }],
  NM: ['Dusty', 'roadrunner', { f: 0x4b6f96, l: 0xf0e6d2, m: 'long beak', c: 'plume', cc: 0x23364e, t: 'fan', x: 'wings', w: 'none' }],
  NC: ['Queenie', 'bee', { f: 0xf4c22e, l: 0x23262e, m: 'smile', h: 'feelers', p: 'bands', x: 'bee cheeks', w: 'crown' }],
  ND: ['Tundra', 'bison', { f: 0x5b3a26, l: 0x9a7354, m: 'long', e: 'side', h: 'bull', c: 'shag', cc: 0x33201a, t: 'tuft', x: 'beard', w: 'none' }],
  OH: ['Buoy', 'otter', { f: 0x76513a, l: 0xecd9c0, m: 'bear', e: 'small', t: 'flat', x: 'whiskers', w: 'sailor' }],
  OK: ['Bolt', 'storm bird', { f: 0x2f6fd8, l: 0xffd34d, m: 'hook', c: 'bolts', cc: 0xffd34d, t: 'fan', x: 'wings', w: 'none' }],
  OR: ['Timber', 'beaver', { f: 0x7d4f2e, l: 0xe3c49c, m: 'bear', e: 'small', t: 'flat', x: 'teeth', w: 'hard' }],
  PA: ['Liberty', 'turkey', { f: 0x6b3f2a, l: 0xd8a640, m: 'beak', t: 'turkey', x: 'wings wattle', w: 'tricorn' }],
  RI: ['Skipper', 'seagull', { f: 0xf4f6f8, l: 0xaab4c0, m: 'beak', t: 'fan', x: 'wings', w: 'admiral' }],
  SC: ['Scoop', 'pelican', { f: 0xf1e9dc, l: 0xf0a24a, m: 'pelican', c: 'plume', t: 'fan', x: 'wings', w: 'shades' }],
  SD: ['Digsby', 'triceratops', { f: 0x5f8fa8, l: 0xd8cfa8, m: 'snout', h: 'trike', c: 'frill', cc: 0xd8703a, t: 'gator', w: 'none' }],
  TN: ['Blue', 'hound dog', { f: 0x4a6fa8, l: 0xdfe8f4, m: 'jowl', e: 'long', t: 'thin', w: 'shades' }],
  UT: ['Arches', 'bighorn ram', { f: 0xb9966c, l: 0xf0e2cc, m: 'long', e: 'side', h: 'ram', t: 'stub', w: 'none' }],
  VT: ['Clover', 'dairy cow', { f: 0xffffff, l: 0xf3b6b4, m: 'long', e: 'side', h: 'nubs', t: 'tuft', p: 'patches', x: 'bell', w: 'none' }],
  VA: ['Admiral Red', 'fox', { f: 0xd8682a, l: 0xfbf3e6, m: 'snout', e: 'point', t: 'bush', x: 'cheeks2', w: 'admiral' }],
  WA: ['Evergreen Sam', 'sasquatch', { f: 0x5b4432, l: 0xb08a68, m: 'ape', c: 'shag', x: 'beard', w: 'beanie' }],
  WV: ['Digger', 'mole', { f: 0x4d4650, l: 0xf0a9a6, m: 'star', e: 'small', t: 'thin', x: 'specs', w: 'hard' }],
  WI: ['Prong', 'stag', { f: 0xa8703f, l: 0xf5e6cf, m: 'long', e: 'side', h: 'antlers', t: 'stub', w: 'none' }],
  WY: ['Jack', 'jackalope', { f: 0xc2a27a, l: 0xf7ead6, m: 'bear', e: 'rabbit', h: 'antlers', t: 'stub', x: 'teeth', w: 'none' }],
};
const code = i => teams[i]?.[0] || 'MT';
export const mascotName = i => WHO[code(i)][0];
export const mascotKind = i => WHO[code(i)][1];

// The coat: fine hairs, and whatever is on top of them.
const coats = {};
function coat(p) {
  if (coats[p]) return coats[p];
  const N = 256,
    c = document.createElement('canvas'),
    x = c.getContext('2d');
  c.width = c.height = N;
  x.fillStyle = '#ddd';
  x.fillRect(0, 0, N, N);
  let k = 7;
  const r = () => ((k = (k * 16807) % 2147483647) - 1) / 2147483646;
  x.fillStyle = x.strokeStyle = '#1d1a1a';
  if (p === 'spots')
    for (let i = 0; i < 34; i++) {
      x.beginPath();
      x.ellipse((i % 6) * 43 + r() * 18 + 12, Math.floor(i / 6) * 43 + r() * 18 + 12, 7, 9, r() * 3, 0, 7);
      x.fill();
    }
  else if (p === 'stripes')
    for (let i = 0; i < 7; i++) {
      x.beginPath();
      x.moveTo(0, i * 37 + 8);
      x.quadraticCurveTo(70, i * 37 + 30, 118, i * 37 + 12);
      x.quadraticCurveTo(70, i * 37 + 16, 0, i * 37 + 8);
      x.moveTo(N, i * 37 + 24);
      x.quadraticCurveTo(190, i * 37 + 44, 138, i * 37 + 28);
      x.quadraticCurveTo(190, i * 37 + 30, N, i * 37 + 24);
      x.fill();
    }
  else if (p === 'bands') for (let i = 0; i < 2; i++) x.fillRect(0, i * 128 + 30, N, 58);
  else if (p === 'patches')
    for (let i = 0; i < 6; i++) {
      x.beginPath();
      const a = 40 + (i % 3) * 84,
        b = 60 + Math.floor(i / 3) * 124;
      for (let q = 0; q <= 9; q++) x.lineTo(a + Math.cos(q * 0.7) * (24 + r() * 16), b + Math.sin(q * 0.7) * (24 + r() * 16));
      x.fill();
    }
  if (p !== 'smooth')
    for (let i = 0; i < 6000; i++) {
      x.strokeStyle = `rgba(${i % 2 ? '255,255,255' : '40,30,20'},${p ? 0.16 : 0.3})`;
      const a = r() * N,
        b = r() * N;
      x.beginPath();
      x.moveTo(a, b);
      x.lineTo(a + r() * 3 - 1.5, b + 6);
      x.stroke();
    }
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.setScalar(p && p !== 'smooth' ? 2 : 2.5);
  t.colorSpace = T.SRGBColorSpace;
  t.keep = 1;
  return (coats[p] = t);
}

// One mesh for each material, however many parts went in.
function fuse(g) {
  const by = new Map();
  g.updateMatrixWorld(true);
  g.traverse(q => q.isMesh && (by.get(q.material) || by.set(q.material, []).get(q.material)).push(q));
  g.clear();
  for (const [m, L] of by) {
    const n = L.reduce((k, q) => k + q.geometry.attributes.position.count, 0),
      pos = new Float32Array(n * 3),
      nor = new Float32Array(n * 3),
      uv = new Float32Array(n * 2),
      idx = [],
      seen = new Set();
    let at = 0;
    for (const q of L) {
      const G = q.geometry.clone().applyMatrix4(q.matrixWorld);
      pos.set(G.attributes.position.array, at * 3);
      nor.set(G.attributes.normal.array, at * 3);
      uv.set(G.attributes.uv.array, at * 2);
      for (const i of G.index.array) idx.push(i + at);
      at += G.attributes.position.count;
      seen.add(q.geometry);
    }
    seen.forEach(q => q.dispose());
    const G = new T.BufferGeometry();
    G.setAttribute('position', new T.BufferAttribute(pos, 3));
    G.setAttribute('normal', new T.BufferAttribute(nor, 3));
    G.setAttribute('uv', new T.BufferAttribute(uv, 2));
    G.setIndex(idx);
    g.add(new T.Mesh(G, m));
  }
}

// A costumed mascot: a body suit plus an oversized plush head on the head bone.
export function mascot(color, accent, uniform, club) {
  const [name, , o] = WHO[code(club)],
    has = k => (o.x || '').split(' ').includes(k),
    a = new Actor({
      sex: 'm',
      skin: 'ms',
      morphs: { heavy: 1 },
      uniform,
      number: 0,
      name: name.split(' ').pop().toUpperCase(),
      outfit: 'uni',
      scale: 0.9,
      shoeAccent: accent,
      shoeBase: 0xffffff,
    }),
    h = a.h,
    bot = has('bot'),
    sleek = ['gator', 'wide', 'smile'].includes(o.m) || bot || ['spikes', 'frill'].includes(o.c),
    map = coat(o.p || (sleek ? 'smooth' : '')),
    skin = (c, m = map) =>
      new T.MeshStandardMaterial({
        color: c,
        roughness: bot ? 0.32 : sleek ? 0.6 : 1,
        metalness: bot ? 0.75 : 0,
        map: m,
        bumpMap: sleek ? null : m,
        bumpScale: 2,
      }),
    furM = skin(o.f),
    light = skin(o.l, coat(sleek ? 'smooth' : '')),
    crest = skin(o.cc ?? o.f, coat(sleek ? 'smooth' : '')),
    cache = {},
    M = (cc, r = 0.9, m = 0) => (cache[cc + '|' + r] ??= new T.MeshStandardMaterial({ color: cc, roughness: r, metalness: m })),
    black = M(0x15110f, 0.25),
    white = M(0xffffff, 0.2),
    horn = M(0xe9dcc0, 0.45),
    beak = M(o.bk ?? 0xf2a62e, 0.4),
    gold = M(0xe8b93a, 0.28, 0.85),
    g = new T.Group();
  h.meshes.body.material = furM;
  for (const k of ['eyes', 'brow', 'hair']) if (h.meshes[k]) h.meshes[k].visible = false;
  const put = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, to = g) => {
      const q = new T.Mesh(geo, m);
      q.position.set(x, y, z);
      q.rotation.set(rx, ry, rz);
      to.add(q);
      return q;
    },
    ball = new T.SphereGeometry(1, 30, 22),
    S = (m, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0, to = g) => {
      const q = put(ball, m, x, y, z, rx, ry, rz, to);
      q.scale.set(sx, sy, sz);
      return q;
    },
    cone = (m, x, y, z, r, l, rx = 0, ry = 0, rz = 0, to = g) => put(new T.ConeGeometry(r, l, 18), m, x, y, z, rx, ry, rz, to),
    cyl = (m, x, y, z, r0, r1, l, rx = 0, ry = 0, rz = 0, to = g) => put(new T.CylinderGeometry(r0, r1, l, 28), m, x, y, z, rx, ry, rz, to),
    // A bent horn through points, thinning to its tip.
    bend = (m, pts, r, tip = 0.15, to = g) => {
      const C = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))),
        G = new T.TubeGeometry(C, 22, r, 10),
        P = G.attributes.position,
        c = new T.Vector3(),
        v = new T.Vector3();
      for (let i = 0; i <= 22; i++) {
        C.getPointAt(i / 22, c);
        for (let j = 0; j <= 10; j++) {
          const n = i * 11 + j;
          v.fromBufferAttribute(P, n)
            .sub(c)
            .multiplyScalar(1 - (1 - tip) * (i / 22))
            .add(c);
          P.setXYZ(n, v.x, v.y, v.z);
        }
      }
      G.computeVertexNormals();
      return put(G, m, 0, 0, 0, 0, 0, 0, to);
    },
    both = f => [-1, 1].forEach(f),
    smile = (y, z, r = 0.05, m = M(0x3a1512, 0.5)) => put(new T.TorusGeometry(r, 0.009, 10, 24, Math.PI), m, 0, y, z, 0, 0, Math.PI);

  // ---- the head itself
  if (bot) {
    put(new T.BoxGeometry(0.42, 0.36, 0.36, 1, 1, 1), furM, 0, 0.15, 0.02);
    put(new T.BoxGeometry(0.36, 0.13, 0.02), M(0x10151c, 0.2), 0, 0.2, 0.205);
    put(new T.BoxGeometry(0.46, 0.05, 0.4), M(accent, 0.5), 0, 0.325, 0.02);
    both(s => {
      cyl(M(0x39424f, 0.4, 0.6), s * 0.235, 0.16, 0.02, 0.07, 0.07, 0.06, 0, 0, Math.PI / 2);
      const e = S(new T.MeshBasicMaterial({ color: 0x7fe9ff }), s * 0.085, 0.2, 0.215, 0.035, 0.035, 0.012);
      e.material.color.multiplyScalar(1.6);
    });
    cyl(M(0x39424f, 0.4, 0.6), 0, 0.4, 0.02, 0.01, 0.01, 0.13);
    S(new T.MeshBasicMaterial({ color: 0xff5a3c }), 0, 0.48, 0.02, 0.03);
  } else {
    S(furM, 0, 0.14, 0.03, 0.225, 0.215, 0.215);
    if (has('mask2') || has('face')) both(s => S(light, s * 0.075, 0.13, 0.1, 0.12, 0.13, 0.145));
    if (has('cheeks2')) both(s => S(light, s * 0.13, 0.07, 0.11, 0.1, 0.075, 0.1, 0, 0, s * 0.4));
    if (has('mask')) both(s => S(M(0x23262c, 0.95), s * 0.1, 0.18, 0.135, 0.085, 0.058, 0.095, 0, 0, s * -0.35));
    if (has('rings')) both(s => S(light, s * 0.09, 0.18, 0.15, 0.09, 0.09, 0.075));
    if (has('patch')) S(light, 0.09, 0.19, 0.12, 0.085, 0.09, 0.105);
    if (has('blaze')) S(light, 0, 0.22, 0.14, 0.035, 0.11, 0.115);
    // Eyes: on the face, or up on stalks.
    const st = has('stalk'),
      ez = o.m === 'moose' || o.m === 'long' ? 0.205 : 0.2;
    both(s => {
      const x = s * (st ? 0.1 : 0.082),
        y = st ? 0.355 : 0.185,
        z = st ? 0.1 : ez;
      if (st) S(furM, x, y - 0.02, z - 0.03, 0.075, 0.08, 0.07);
      S(white, x, y, z, 0.046, 0.056, st ? 0.05 : 0.026);
      S(black, x - s * 0.006, y - 0.002, z + (st ? 0.035 : 0.019), 0.025, 0.033, st ? 0.02 : 0.013);
      S(white, x - s * 0.014, y + 0.012, z + (st ? 0.053 : 0.031), 0.008, 0.009, 0.004);
      if (!st && o.w !== 'shades') S(o.cc ? crest : furM, s * 0.087, 0.256, 0.2, 0.05, 0.014, 0.018, 0, 0, s * 0.2);
    });
  }

  // ---- muzzle
  const k = o.m;
  if (k === 'bear') {
    S(light, 0, 0.075, 0.19, 0.115, 0.085, 0.095);
    S(black, 0, 0.125, 0.275, 0.038, 0.027, 0.026);
    smile(0.072, 0.272);
  } else if (k === 'snout') {
    S(light, 0, 0.07, 0.22, 0.09, 0.07, 0.13);
    S(o.c === 'spikes' || o.c === 'frill' ? light : furM, 0, 0.115, 0.23, 0.055, 0.045, 0.12, 0.15);
    S(black, 0, 0.105, 0.35, 0.034, 0.026, 0.024);
    smile(0.055, 0.325, 0.035);
  } else if (k === 'jowl') {
    both(s => S(light, s * 0.06, 0.06, 0.2, 0.085, 0.085, 0.1, 0, 0, s * 0.3));
    S(black, 0, 0.12, 0.29, 0.045, 0.032, 0.026);
    S(M(0xe0606a, 0.5), 0, 0.0, 0.25, 0.035, 0.05, 0.02);
  } else if (k === 'long' || k === 'moose') {
    const w = k === 'moose' ? 1.25 : 1;
    S(furM, 0, 0.1, 0.18, 0.1 * w, 0.1, 0.13, 0.35);
    S(light, 0, 0.03, 0.29, 0.1 * w, 0.075 * w, 0.085);
    both(s => S(black, s * 0.042 * w, 0.055, 0.365, 0.016, 0.02, 0.012));
    smile(0.02, 0.365, 0.045);
    if (has('ring')) put(new T.TorusGeometry(0.035, 0.007, 10, 28), gold, 0, 0.015, 0.38);
  } else if (k === 'pig') {
    cyl(light, 0, 0.09, 0.27, 0.07, 0.085, 0.13, Math.PI / 2);
    both(s => S(black, s * 0.026, 0.095, 0.336, 0.014, 0.022, 0.006));
    smile(0.0, 0.225, 0.055);
  } else if (k === 'ape') {
    S(light, 0, 0.06, 0.17, 0.14, 0.095, 0.1);
    S(light, 0, 0.19, 0.12, 0.16, 0.075, 0.115);
    both(s => S(black, s * 0.026, 0.105, 0.265, 0.016, 0.013, 0.01));
    smile(0.055, 0.268, 0.06);
  } else if (k === 'beak' || k === 'long beak') {
    const l = k === 'beak' ? 0.17 : 0.3;
    const up = cone(beak, 0, 0.11, 0.2 + l / 2, 0.062, l, Math.PI / 2);
    up.scale.z = 0.62;
    const lo = cone(beak, 0, 0.07, 0.19 + l * 0.36, 0.045, l * 0.72, Math.PI / 2 + 0.14);
    lo.scale.z = 0.4;
  } else if (k === 'hook') {
    S(beak, 0, 0.11, 0.25, 0.052, 0.048, 0.085);
    cone(beak, 0, 0.055, 0.315, 0.036, 0.11, Math.PI - 0.3);
    if (o.bk) S(light, 0, 0.115, 0.225, 0.06, 0.055, 0.075);
  } else if (k === 'puffin') {
    [0xf2a62e, 0xe8562a, 0xf4c451, 0xe0402a].forEach((c, i) => S(M(c, 0.4), 0, 0.1, 0.2 + i * 0.045, 0.045 - i * 0.004, 0.1 - i * 0.017, 0.045));
  } else if (k === 'pelican') {
    const up = S(beak, 0, 0.115, 0.34, 0.055, 0.018, 0.21);
    up.rotation.x = 0.12;
    S(light, 0, 0.055, 0.29, 0.06, 0.075, 0.16, 0.12);
  } else if (k === 'wide') {
    S(light, 0, 0.055, 0.14, 0.185, 0.08, 0.135);
    const q = put(new T.TorusGeometry(0.15, 0.008, 8, 36, Math.PI), M(0x23351c, 0.6), 0, 0.085, 0.16, 0, 0, Math.PI);
    q.scale.set(1, 0.35, 1);
    q.rotation.x = -0.25;
    both(s => S(black, s * 0.025, 0.125, 0.236, 0.008, 0.007, 0.006));
  } else if (k === 'gator') {
    S(furM, 0, 0.12, 0.29, 0.115, 0.05, 0.22);
    S(light, 0, 0.06, 0.27, 0.105, 0.045, 0.2);
    both(s => {
      S(furM, s * 0.045, 0.16, 0.45, 0.028, 0.022, 0.028);
      for (let i = 0; i < 6; i++) cone(white, s * (0.106 - i * i * 0.0022), 0.085, 0.24 + i * 0.045, 0.012, 0.035, Math.PI);
    });
  } else if (k === 'smile') {
    smile(0.09, 0.235, 0.085, has('bee') ? black : undefined);
  } else if (k === 'grill') {
    for (let i = 0; i < 5; i++) put(new T.BoxGeometry(0.03, 0.07, 0.02), M(0x10151c, 0.3), -0.1 + i * 0.05, 0.065, 0.205);
  } else if (k === 'star') {
    S(furM, 0, 0.08, 0.2, 0.08, 0.065, 0.11);
    for (let i = 0; i < 9; i++)
      S(light, Math.cos(i * 0.698) * 0.045, 0.085 + Math.sin(i * 0.698) * 0.045, 0.31, 0.028, 0.012, 0.012, 0, 0, i * 0.698);
    S(light, 0, 0.085, 0.31, 0.03);
  }

  // ---- ears
  both(s => {
    const e = o.e;
    if (e === 'round' || e === 'small') {
      const r = e === 'round' ? 0.075 : 0.05;
      S(furM, s * 0.165, 0.31 - (0.075 - r), 0, r, r, 0.04);
      S(light, s * 0.165, 0.31 - (0.075 - r), 0.022, r * 0.63, r * 0.63, 0.025);
    } else if (e === 'point' || e === 'big' || e === 'tufts') {
      const l = { point: 0.17, big: 0.25, tufts: 0.16 }[e],
        r = e === 'big' ? 0.085 : 0.07;
      const q = cone(furM, s * 0.13, 0.33 + l * 0.18, 0, r, l, 0, 0, s * -0.22);
      q.scale.z = 0.5;
      const n = cone(e === 'tufts' ? furM : light, s * 0.13, 0.325 + l * 0.18, 0.022, r * 0.62, l * 0.72, 0, 0, s * -0.22);
      n.scale.z = 0.5;
    } else if (e === 'flop') S(furM, s * 0.2, 0.25, 0.04, 0.05, 0.095, 0.07, 0.2, 0, s * 0.5);
    else if (e === 'long') S(furM, s * 0.225, 0.08, 0.04, 0.045, 0.19, 0.085, 0, 0, s * 0.12);
    else if (e === 'side') {
      S(furM, s * 0.27, 0.23, 0, 0.1, 0.045, 0.035, 0, 0, s * -0.25);
      S(light, s * 0.275, 0.227, 0.018, 0.075, 0.028, 0.026, 0, 0, s * -0.25);
    } else if (e === 'rabbit') {
      S(furM, s * 0.1, 0.49, -0.02, 0.05, 0.2, 0.032, 0, 0, s * -0.16);
      S(light, s * 0.1, 0.49, 0.005, 0.03, 0.16, 0.018, 0, 0, s * -0.16);
    }
  });

  // ---- horns
  both(s => {
    const X = pts => pts.map(([x, y, z]) => [x * s, y, z]);
    if (o.h === 'bull')
      bend(
        horn,
        X([
          [0.15, 0.27, 0.02],
          [0.27, 0.3, 0.03],
          [0.31, 0.42, 0.05],
        ]),
        0.036,
      );
    else if (o.h === 'nubs') cone(horn, s * 0.12, 0.37, 0, 0.026, 0.09, 0, 0, s * -0.2);
    else if (o.h === 'horns')
      bend(
        horn,
        X([
          [0.13, 0.27, 0],
          [0.32, 0.27, 0.01],
          [0.5, 0.33, 0.03],
          [0.6, 0.46, 0.03],
        ]),
        0.034,
      );
    else if (o.h === 'goat')
      bend(
        M(o.f === 0xe9f1f6 ? 0x6d8796 : 0x4a4038, 0.5),
        X([
          [0.09, 0.32, 0.04],
          [0.12, 0.45, 0],
          [0.15, 0.52, -0.12],
        ]),
        0.03,
      );
    else if (o.h === 'ram')
      bend(
        M(0xc9ab7c, 0.6),
        X([
          [0.1, 0.32, 0],
          [0.24, 0.38, -0.08],
          [0.35, 0.22, -0.08],
          [0.33, 0.06, 0.05],
          [0.26, 0.12, 0.15],
        ]),
        0.055,
        0.2,
      );
    else if (o.h === 'antlers') {
      const m = M(0xcaa877, 0.6);
      bend(
        m,
        X([
          [0.08, 0.33, 0],
          [0.17, 0.47, -0.04],
          [0.21, 0.62, 0],
          [0.17, 0.74, 0.05],
        ]),
        0.032,
        0.4,
      );
      for (const [x, y, x1, y1] of [
        [0.15, 0.44, 0.27, 0.52],
        [0.2, 0.58, 0.32, 0.67],
      ])
        bend(
          m,
          X([
            [x, y, -0.03],
            [(x + x1) / 2 + 0.02, (y + y1) / 2 - 0.02, 0],
            [x1, y1, 0.03],
          ]),
          0.024,
          0.4,
        );
    } else if (o.h === 'moose') {
      const m = M(0xc9ab7c, 0.65);
      bend(
        m,
        X([
          [0.1, 0.31, 0],
          [0.2, 0.35, 0],
          [0.28, 0.42, 0],
        ]),
        0.024,
        0.9,
      );
      S(m, s * 0.36, 0.5, 0, 0.12, 0.08, 0.018, 0, 0, s * 0.7);
      for (let i = 0; i < 4; i++) cone(m, s * (0.31 + i * 0.05), 0.57 + i * 0.022, 0, 0.018, 0.11, 0, 0, s * (0.1 - i * 0.22));
    } else if (o.h === 'tusks')
      bend(
        horn,
        X([
          [0.06, 0.04, 0.24],
          [0.1, 0.045, 0.3],
          [0.115, 0.13, 0.31],
        ]),
        0.016,
      );
    else if (o.h === 'trike') cone(horn, s * 0.1, 0.36, 0.16, 0.034, 0.24, 0.75, 0, s * -0.1);
    else if (o.h === 'feelers') {
      bend(
        black,
        X([
          [0.05, 0.34, 0.05],
          [0.08, 0.46, 0.07],
          [0.14, 0.51, 0.12],
        ]),
        0.009,
        0.8,
      );
      S(black, s * 0.14, 0.51, 0.12, 0.024);
    }
  });
  if (o.h === 'trike') cone(horn, 0, 0.16, 0.34, 0.028, 0.11, 0.6);

  // ---- crest
  const c = o.c;
  if (c === 'mane') S(crest, 0, 0.14, -0.05, 0.225, 0.225, 0.2);
  if (c === 'mane')
    for (let i = 0; i < 18; i++) {
      const q = (i / 18) * 6.283;
      S(crest, Math.cos(q) * 0.225, 0.14 + Math.sin(q) * 0.225, -0.02 - (i % 2) * 0.03, 0.075, 0.075, 0.09);
    }
  else if (c === 'frill') {
    const q = S(furM, 0, 0.27, -0.05, 0.33, 0.28, 0.05, -0.35);
    q.renderOrder = 0;
    for (let i = 0; i < 9; i++) {
      const n = (i / 8) * 3.3 - 0.08;
      S(crest, Math.cos(n) * 0.32, 0.28 + Math.sin(n) * 0.26, -0.08 - Math.sin(n) * 0.09, 0.045, 0.045, 0.03);
    }
  } else if (c === 'horse' || c === 'mohawk')
    for (let i = 0; i < 8; i++) {
      const n = 0.25 + i * 0.27;
      S(
        crest,
        c === 'horse' ? (i % 2 ? 0.02 : -0.02) : 0,
        0.14 + Math.cos(n - 0.6) * 0.23,
        0.03 - Math.sin(n - 0.6) * 0.23,
        0.035,
        0.075,
        0.055,
        -(n - 0.6),
      );
    }
  else if (c === 'shag')
    for (let i = 0; i < 22; i++) {
      const q = i * 2.4,
        r = Math.sqrt(i / 22) * 0.2;
      S(crest, Math.cos(q) * r, 0.33 - r * r * 2.6, -0.02 + Math.sin(q) * r, 0.055, 0.075, 0.055, Math.sin(q) * 0.7, 0, -Math.cos(q) * 0.7);
    }
  else if (c === 'crest') S(furM, 0, 0.31, -0.04, 0.13, 0.12, 0.17);
  else if (c === 'plume') for (let i = -1; i <= 1; i++) S(crest, i * 0.035, 0.41, -0.04 - Math.abs(i) * 0.02, 0.022, 0.11, 0.04, -0.45, 0, i * -0.3);
  else if (c === 'comb') for (let i = 0; i < 4; i++) S(crest, 0, 0.37 + [0.01, 0.04, 0.03, 0][i], 0.12 - i * 0.07, 0.022, 0.06, 0.042);
  else if (c === 'bolts')
    both(s => [0, 1].forEach(i => cone(crest, s * (0.09 + i * 0.07), 0.42 - i * 0.07, -0.02, 0.03, 0.2, -0.3, 0, s * (-0.35 - i * 0.35))));
  else if (c === 'spikes')
    for (let i = 0; i < 6; i++) {
      const n = -0.1 + i * 0.38;
      cone(crest, 0, 0.14 + Math.cos(n) * 0.25, 0.03 - Math.sin(n) * 0.25, 0.035, 0.1, -n);
    }

  // ---- the little things
  if (has('teeth')) both(s => put(new T.BoxGeometry(0.024, 0.04, 0.012), white, s * 0.0135, 0.03, 0.272));
  if (has('beard')) S(o.cc ? crest : light, 0, -0.07, 0.2, 0.05, 0.1, 0.05, 0.3);
  if (has('cheeks')) both(s => S(M(0xf08a8a, 0.9), s * 0.15, 0.1, 0.165, 0.035, 0.028, 0.02, 0, s * 0.7));
  if (has('tears')) both(s => S(black, s * 0.075, 0.115, 0.232, 0.008, 0.045, 0.02, 0, 0, s * 0.25));
  if (has('whiskers'))
    both(s => [-1, 0, 1].forEach(i => cyl(black, s * 0.16, 0.075 + i * 0.022, 0.24, 0.002, 0.002, 0.14, 0, s * -0.3, Math.PI / 2 + i * 0.16)));
  if (has('wattle')) S(M(0xd8322a, 0.7), 0, 0, 0.23, 0.028, 0.065, 0.025);
  if (has('specs') || o.w === 'goggles')
    both(s => put(new T.TorusGeometry(0.058, 0.01, 10, 34), o.w === 'goggles' ? gold : black, s * 0.082, 0.185, 0.225, 0, s * 0.2));
  if (has('bell')) S(gold, 0, -0.09, 0.2, 0.04, 0.045, 0.04);

  // ---- headgear
  const w = o.w,
    kit = M(color, 0.8),
    trim = M(accent, 0.8);
  if (w === 'cap' || w === 'beanie' || w === 'hard' || w === 'helmet') {
    const cap = put(
      new T.SphereGeometry(w === 'helmet' ? 0.245 : 0.225, 30, 14, 0, 7, 0, w === 'helmet' ? 1.25 : 1.05),
      w === 'hard' ? M(0xf4c22e, 0.35) : w === 'helmet' ? M(color, 0.25) : kit,
      0,
      0.165,
      0.015,
      w === 'cap' ? 0.12 : -0.08,
    );
    cap.material.side = T.DoubleSide;
    if (w === 'cap') put(new T.CylinderGeometry(0.17, 0.18, 0.014, 30, 1, false, -1.1, 2.2), trim, 0, 0.285, 0.13, 0.18);
    if (w === 'beanie') {
      put(new T.TorusGeometry(0.2, 0.032, 12, 40), trim, 0, 0.275, 0.025, Math.PI / 2 - 0.08);
      S(white, 0, 0.41, 0, 0.05);
    }
    if (w === 'hard') {
      put(new T.TorusGeometry(0.205, 0.014, 8, 40), cap.material, 0, 0.275, 0.03, Math.PI / 2 - 0.08);
      cyl(M(0xdfe5ec, 0.3), 0, 0.32, 0.2, 0.04, 0.045, 0.04, Math.PI / 2 - 0.2);
      S(new T.MeshBasicMaterial({ color: 0xfff3c8 }), 0, 0.325, 0.217, 0.034, 0.034, 0.012);
    }
    if (w === 'helmet') put(new T.BoxGeometry(0.06, 0.012, 0.34), trim, 0, 0.405, 0.02);
  } else if (w === 'cowboy' || w === 'straw' || w === 'top') {
    const m = w === 'cowboy' ? M(0x6b4326, 0.85) : w === 'straw' ? M(0xe0c069, 0.95) : M(0x17191e, 0.5),
      brim = cyl(m, 0, 0.335, 0, w === 'top' ? 0.22 : 0.33, w === 'top' ? 0.22 : 0.33, 0.016);
    if (w === 'cowboy') {
      const P = brim.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) + P.getX(i) ** 2 * 1.2);
      brim.geometry.computeVertexNormals();
    }
    const tall = w === 'top' ? 0.26 : 0.17;
    cyl(m, 0, 0.335 + tall / 2, 0, w === 'top' ? 0.165 : 0.125, 0.155, tall);
    cyl(trim, 0, 0.365, 0, 0.16, 0.16, 0.04);
    if (w === 'cowboy') S(m, 0, 0.5, 0, 0.125, 0.03, 0.125);
  } else if (w === 'crown') {
    const q = put(new T.CylinderGeometry(0.15, 0.135, 0.07, 30, 1, true), gold, 0, 0.375, 0.01);
    q.material.side = T.DoubleSide;
    for (let i = 0; i < 7; i++) {
      const n = (i / 7) * 6.283;
      cone(gold, Math.sin(n) * 0.145, 0.44, 0.01 + Math.cos(n) * 0.145, 0.034, 0.09);
      S(M([0xd8322a, 0x2f6fd8][i % 2], 0.2), Math.sin(n) * 0.148, 0.375, 0.01 + Math.cos(n) * 0.148, 0.014);
    }
  } else if (w === 'sailor') {
    cyl(white, 0, 0.36, 0, 0.17, 0.14, 0.05);
    put(new T.TorusGeometry(0.155, 0.028, 12, 40), white, 0, 0.35, 0, Math.PI / 2);
    cyl(kit, 0, 0.33, 0, 0.158, 0.158, 0.03);
  } else if (w === 'admiral' || w === 'tricorn') {
    const m = M(w === 'admiral' ? 0x1b2744 : 0x23201f, 0.7);
    S(m, 0, 0.37, -0.01, 0.13, 0.09, 0.13);
    if (w === 'admiral') {
      S(m, 0, 0.375, 0.02, 0.27, 0.095, 0.045);
      S(gold, 0, 0.385, 0.058, 0.035, 0.035, 0.014);
      put(new T.TorusGeometry(0.24, 0.008, 8, 40, Math.PI), gold, 0, 0.35, 0.05).scale.y = 0.45;
    } else
      for (let i = 0; i < 3; i++) {
        const n = (i / 3) * 6.283;
        S(m, Math.sin(n + 1.05) * 0.13, 0.36, Math.cos(n + 1.05) * 0.13, 0.2, 0.055, 0.03, 0, n + 1.05);
        S(gold, Math.sin(n + 1.05) * 0.145, 0.4, Math.cos(n + 1.05) * 0.145, 0.15, 0.006, 0.02, 0, n + 1.05);
      }
  }
  if (w === 'shades') {
    both(s => S(M(0x0c0e12, 0.08, 0.3), s * 0.086, 0.19, 0.215, 0.07, 0.048, 0.03, 0, s * 0.25));
    put(new T.BoxGeometry(0.05, 0.012, 0.012), black, 0, 0.2, 0.24);
  }
  if (w === 'lei')
    for (let i = 0; i < 16; i++) {
      const n = (i / 16) * 6.283;
      S(M([0xf47fa6, 0xffd34d, 0xffffff][i % 3], 0.9), Math.sin(n) * 0.17, -0.09 - Math.cos(n) * 0.03, 0.03 + Math.cos(n) * 0.17, 0.036);
    }

  // ---- behind: tails, shells and wings, on the bones they move with
  const back = new T.Group(),
    B = (...q) => S(...q, back),
    t = o.t;
  if (t === 'bush' || t === 'rings')
    for (let i = 0; i < 6; i++) {
      const m = t === 'rings' ? (i % 2 ? M(0x23262c, 0.95) : furM) : i > 4 ? light : furM;
      B(m, 0, 0.02 + i * 0.045, -0.17 - i * 0.065, 0.06 + Math.sin(i * 0.6) * 0.03, 0.07 + Math.sin(i * 0.6) * 0.03, 0.07, 0, 0, 0);
    }
  else if (t === 'plume')
    for (let i = 0; i < 9; i++) B(i > 6 ? light : furM, 0, 0.0 + i * 0.075, -0.2 - Math.sin(i * 0.42) * 0.17, 0.085, 0.09, 0.085, 0, 0, 0);
  else if (t === 'thin' || t === 'tuft') {
    bend(
      furM,
      [
        [0, 0.02, -0.12],
        [0, -0.05, -0.28],
        [0.03, 0.04, -0.4],
        [0.05, 0.2, -0.42],
      ],
      0.026,
      0.7,
      back,
    );
    if (t === 'tuft') B(o.cc ? crest : M(0x2a1a12, 0.95), 0.05, 0.23, -0.42, 0.045, 0.07, 0.045, 0, 0, 0);
  } else if (t === 'stub') B(light, 0, 0.04, -0.18, 0.07, 0.07, 0.07, 0, 0, 0);
  else if (t === 'flat') B(M(0x3a2a20, 0.7), 0, -0.13, -0.27, 0.12, 0.25, 0.025, 0.55, 0, 0);
  else if (t === 'gator') {
    bend(
      furM,
      [
        [0, 0, -0.08],
        [0, -0.16, -0.26],
        [0.05, -0.24, -0.46],
        [0.13, -0.18, -0.62],
      ],
      0.1,
      0.12,
      back,
    );
    if (o.cc) for (let i = 0; i < 4; i++) cone(crest, 0.01 * i * i, -0.02 - i * 0.035, -0.23 - i * 0.09, 0.03, 0.09, -0.7, 0, 0, back);
  } else if (t === 'fan' || t === 'turkey') {
    const n = t === 'turkey' ? 11 : 5,
      l = t === 'turkey' ? 0.34 : 0.17;
    for (let i = 0; i < n; i++) {
      const q = (i / (n - 1) - 0.5) * (t === 'turkey' ? 2.9 : 1.3),
        up = t === 'turkey';
      B(
        up && i % 2 ? light : i % 2 && o.cc ? crest : furM,
        Math.sin(q) * l,
        (up ? 0.1 : -0.02) + Math.cos(q) * l * (up ? 1 : -0.55),
        up ? -0.2 : -0.19,
        0.045,
        l * 0.75,
        0.016,
        up ? -0.15 : 0.75,
        0,
        up ? -q : q,
      );
    }
  }
  if (has('claws'))
    both(s => {
      const hand = h.b['hand' + (s < 0 ? 'R' : 'L')],
        f = h.b['fingA' + (s < 0 ? 'R' : 'L')],
        d = f.position.clone().normalize(),
        q = new T.Group();
      q.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d);
      q.scale.setScalar(1.75);
      S(furM, 0, 0.08, 0, 0.085, 0.11, 0.05, 0, 0, 0, q);
      cone(furM, -0.045, 0.2, 0, 0.045, 0.16, 0, 0, 0.12, q).scale.z = 0.7;
      cone(furM, 0.05, 0.18, 0, 0.032, 0.12, 0, 0, -0.25, q).scale.z = 0.7;
      hand.add(q);
    });
  if (has('wings'))
    for (const s of 'LR') {
      const f = h.b['farm' + s],
        d = h.b['hand' + s].position,
        q = new T.Group();
      q.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize());
      for (let i = 0; i < 4; i++) S(i % 2 && o.cc ? crest : furM, 0, d.length() * (0.1 + i * 0.24), -0.075, 0.018, 0.1, 0.07, 0.5, 0, 0, q);
      f.add(q);
    }
  const pack = new T.Group();
  if (has('shell')) {
    S(M(0x6b4a2a, 0.55), 0, -0.02, -0.17, 0.23, 0.29, 0.13, 0, 0, 0, pack);
    for (let i = 0; i < 7; i++) {
      const n = i * 1.047;
      S(M(0x8f6a3a, 0.5), i ? Math.cos(n) * 0.12 : 0, -0.02 + (i ? Math.sin(n) * 0.15 : 0), i ? -0.255 : -0.285, 0.055, 0.065, 0.025, 0, 0, 0, pack);
    }
  }
  if (has('bee'))
    both(s => {
      const q = S(
        new T.MeshStandardMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.55, roughness: 0.1 }),
        s * 0.24,
        0.12,
        -0.2,
        0.23,
        0.11,
        0.012,
        0,
        s * 0.35,
        s * 0.5,
        pack,
      );
      q.castShadow = false;
    });
  const wire = (n, to) => {
    fuse(n);
    n.traverse(q => {
      if (q.isMesh) q.castShadow = !q.material.transparent;
      q.layers.enable(1);
    });
    to.add(n);
  };
  g.position.y = -0.06;
  wire(g, h.b.head);
  wire(back, h.b.hips);
  wire(pack, h.b.chest);
  if (has('claws')) for (const s of 'LR') h.b['hand' + s].traverse(q => q.layers.enable(1));
  a.fixed = 1;
  a.mascot = name;
  return a;
}
