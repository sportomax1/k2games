// Runtime character factory: per-person body morphs, fitted clothing, 27-bone rig.
import * as T from 'three';
import { pack } from './assets.js';

export const BONES = {}; // name -> index, filled on first use
const LO = -1.3,
  SPAN = 3.6;
const v1 = new T.Vector3(),
  q1 = new T.Quaternion(),
  DOWN = new T.Vector3(0, -1, 0);
const PARENT = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck' };
for (const s of 'LR')
  Object.assign(PARENT, {
    ['clav' + s]: 'chest',
    ['uarm' + s]: 'clav' + s,
    ['farm' + s]: 'uarm' + s,
    ['hand' + s]: 'farm' + s,
    ['fingA' + s]: 'hand' + s,
    ['fingB' + s]: 'fingA' + s,
    ['thumb' + s]: 'hand' + s,
    ['thigh' + s]: 'hips',
    ['shin' + s]: 'thigh' + s,
    ['foot' + s]: 'shin' + s,
    ['toe' + s]: 'foot' + s,
  });

const shared = {}; // per-mesh topology shared by everybody
function topo(key) {
  if (shared[key]) return shared[key];
  const a = pack.a,
    m = pack.meta.meshes[key],
    lo = a[key + '.i'],
    n3 = m.t * 3,
    idx = new Uint16Array(n3);
  for (let i = 0, p = 0; i < n3; i++) {
    p = (p + (lo[i] | (lo[n3 + i] << 8))) & 0xffff;
    idx[i] = p;
  }
  const uv = new Float32Array(m.n * 2),
    q = a[key + '.uv'];
  for (let i = 0; i < uv.length; i++) uv[i] = q[i] / 65535;
  const si = new Uint8Array(m.n * 4),
    sw = new Uint8Array(m.n * 4),
    r = a[key + '.r'],
    w = a[key + '.w'],
    weld = new Uint32Array(m.n),
    seen = new Map(),
    o = a[key + '.o'];
  const acc = new Float32Array(32);
  for (let i = 0; i < m.n; i++) {
    let k;
    if (m.simple) {
      const b = r[i];
      for (let j = 0; j < 4; j++) {
        si[i * 4 + j] = a.si[b * 4 + j];
        sw[i * 4 + j] = a.sw[b * 4 + j];
      }
      k = b;
    } else {
      acc.fill(0);
      for (let c = 0; c < 3; c++) {
        const b = r[i * 3 + c],
          ww = w[i * 3 + c] / 8192;
        if (ww) for (let j = 0; j < 4; j++) acc[a.si[b * 4 + j]] += ww * a.sw[b * 4 + j];
      }
      let tot = 0;
      const top = [];
      for (let j = 0; j < 4; j++) {
        let bi = 0;
        for (let b = 1; b < 27; b++) if (acc[b] > acc[bi]) bi = b;
        top.push([bi, acc[bi]]);
        tot += acc[bi];
        acc[bi] = -1;
      }
      let left = 255;
      for (let j = 3; j >= 0; j--) {
        const x = j ? Math.round((Math.max(0, top[j][1]) / tot) * 255) : left;
        si[i * 4 + j] = top[j][0];
        sw[i * 4 + j] = x;
        left -= x;
      }
      k = r[i * 3] + '_' + o[i * 3] + '_' + o[i * 3 + 1] + '_' + o[i * 3 + 2];
    }
    if (!seen.has(k)) seen.set(k, i);
    weld[i] = seen.get(k);
  }
  return (shared[key] = {
    m,
    idx,
    r,
    w,
    o,
    weld,
    n: m.n,
    uvA: new T.BufferAttribute(uv, 2),
    siA: new T.BufferAttribute(si, 4),
    swA: new T.BufferAttribute(sw, 4, true),
    iA: new T.BufferAttribute(idx, 1),
    si,
    sw,
  });
}
const maskIdx = {};
function bodyIndex(mask) {
  if (maskIdx[mask]) return maskIdx[mask];
  const t = topo('body'),
    bits = pack.a['mask.' + mask],
    out = [];
  for (let q = 0; q < t.m.t / 2; q++) if ((bits[q >> 3] >> (q & 7)) & 1) for (let k = 0; k < 6; k++) out.push(t.idx[q * 6 + k]);
  return (maskIdx[mask] = new T.BufferAttribute(new Uint16Array(out), 1));
}
// Trousers cover the sock part of the shoe mesh, so leave it out.
const lowIdx = {},
  geoCache = new Map();
function lowShoes(sex) {
  if (lowIdx[sex]) return lowIdx[sex];
  const t = topo(sex + '_shoes'),
    g = geometry(sex + '_shoes', shape(sex).B),
    y = g.attributes.position.array,
    out = [];
  for (let f = 0; f < t.idx.length; f += 3)
    if (Math.max(y[t.idx[f] * 3 + 1], y[t.idx[f + 1] * 3 + 1], y[t.idx[f + 2] * 3 + 1]) < 0.125) out.push(t.idx[f], t.idx[f + 1], t.idx[f + 2]);
  return (lowIdx[sex] = new T.BufferAttribute(new Uint16Array(out), 1));
}
// Body shape: base verts + weighted morphs.
function shape(sex, morphs) {
  const q = pack.a['p' + sex],
    n = q.length,
    B = new Float32Array(n),
    J = pack.meta['j_' + sex].map(j => j.slice());
  for (let i = 0; i < n; i++) B[i] = (q[i] / 65535) * SPAN + LO;
  for (const [k, w] of Object.entries(morphs || {})) {
    const m = pack.meta.morphs[sex][k];
    if (!m || !w) continue;
    const d = pack.a['d' + sex + '_' + k],
      s = (w * m.s) / 127;
    for (let i = 0; i < n; i++) B[i] += d[i] * s;
    m.j.forEach((j, i) => {
      for (let c = 0; c < 3; c++) J[i][c] += j[c] * w;
    });
  }
  return { B, J };
}
function geometry(key, B, index) {
  const t = topo(key),
    P = new Float32Array(t.n * 3),
    N = new Float32Array(t.n * 3),
    so = (t.m.so || 0) / 32767;
  for (let i = 0; i < t.n; i++)
    for (let c = 0; c < 3; c++) {
      if (t.m.simple) P[i * 3 + c] = B[t.r[i] * 3 + c];
      else {
        let s = t.o[i * 3 + c] * so;
        for (let k = 0; k < 3; k++) s += (B[t.r[i * 3 + k] * 3 + c] * t.w[i * 3 + k]) / 8192;
        P[i * 3 + c] = s;
      }
    }
  const idx = t.idx;
  for (let f = 0; f < idx.length; f += 3) {
    const a = idx[f] * 3,
      b = idx[f + 1] * 3,
      c = idx[f + 2] * 3,
      ux = P[b] - P[a],
      uy = P[b + 1] - P[a + 1],
      uz = P[b + 2] - P[a + 2],
      wx = P[c] - P[a],
      wy = P[c + 1] - P[a + 1],
      wz = P[c + 2] - P[a + 2];
    const nx = uy * wz - uz * wy,
      ny = uz * wx - ux * wz,
      nz = ux * wy - uy * wx;
    for (const i of [idx[f], idx[f + 1], idx[f + 2]]) {
      const j = t.weld[i] * 3;
      N[j] += nx;
      N[j + 1] += ny;
      N[j + 2] += nz;
    }
  }
  for (let i = 0; i < t.n; i++) {
    const j = t.weld[i] * 3,
      x = N[j],
      y = N[j + 1],
      z = N[j + 2];
    if (t.weld[i] === i) {
      const l = Math.hypot(x, y, z) || 1;
      N[j] = x / l;
      N[j + 1] = y / l;
      N[j + 2] = z / l;
    }
  }
  for (let i = 0; i < t.n; i++) if (t.weld[i] !== i) for (let c = 0; c < 3; c++) N[i * 3 + c] = N[t.weld[i] * 3 + c];
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(P, 3));
  g.setAttribute('normal', new T.BufferAttribute(N, 3));
  g.setAttribute('uv', t.uvA);
  g.setAttribute('skinIndex', t.siA);
  g.setAttribute('skinWeight', t.swA);
  g.setIndex(index || t.iA);
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 2.2);
  return g;
}

// ---- materials -------------------------------------------------------------
let clothN;
function heightNormal(size, h, k) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d'),
    im = x.createImageData(size, size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const a = h(i, j),
        dx = (h((i + 1) % size, j) - a) * k,
        dy = (h(i, (j + 1) % size) - a) * k,
        l = Math.hypot(dx, dy, 1),
        o = (j * size + i) * 4;
      im.data[o] = 128 - (dx / l) * 127;
      im.data[o + 1] = 128 + (dy / l) * 127;
      im.data[o + 2] = 127 + 128 / l;
      im.data[o + 3] = 255;
    }
  x.putImageData(im, 0, 0);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
export function clothNormal() {
  if (clothN) return clothN;
  const S = 256,
    w = (Math.PI * 2) / S;
  return (clothN = heightNormal(
    S,
    (i, j) =>
      Math.sin(i * w * 2 + Math.sin(j * w * 3) * 1.7) * 2.4 +
      Math.sin(j * w * 2 + i * w + Math.sin(i * w * 2) * 2) * 2 +
      Math.sin((i + j) * w * 5 + Math.sin(j * w * 2) * 2) * 0.8 +
      ((i & 3) < 2 ? 0.1 : 0) +
      ((j & 3) < 2 ? 0.1 : 0),
    0.34,
  ));
}
const SKINS = { ma: 'sk_ma', mb: 'sk_mb', mc: 'sk_mc', ms: 'sk_ms', fa: 'sk_fa', fc: 'sk_fc', fs: 'sk_fs' };
function skinMaterial(o) {
  const m = new T.MeshStandardMaterial({ map: pack.tex[SKINS[o.skin]], color: o.tone || 0xffffff, roughness: 0.5, envMapIntensity: 0.75 });
  const u = (m.userData.u = {
    uBeard: { value: new T.Vector4(...new T.Color(o.hairColor ?? 0x120c09).toArray(), o.beard || 0) },
    uSock: { value: new T.Vector4(...new T.Color(o.sock ?? 0xf4f4f4).toArray(), o.socks ? 1 : 0) },
    uSleeve: { value: new T.Vector4(...new T.Color(o.sleeve ?? 0x111111).toArray(), o.sleeveSide || 0) },
  });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aFx;varying vec4 vFx;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx=aFx;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec4 vFx;uniform vec4 uBeard,uSock,uSleeve;float h21(vec2 p){p=fract(p*vec2(233.34,851.73));p+=dot(p,p+23.45);return fract(p.x*p.y);}',
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float hairN=h21(floor(vMapUv*900.));float bd=smoothstep(.25,.75,vFx.x)*uBeard.a*(.72+.28*hairN);diffuseColor.rgb=mix(diffuseColor.rgb,uBeard.rgb*(.7+.6*hairN),bd);
        float sk=smoothstep(.0,.006,vFx.y)*uSock.a;float slv=uSleeve.a>.5?smoothstep(0.,.006,vFx.z):uSleeve.a<-.5?smoothstep(0.,.006,vFx.w):0.;
        float rib=.92+.08*sin(vMapUv.x*1500.);diffuseColor.rgb=mix(diffuseColor.rgb,uSock.rgb*rib,sk);diffuseColor.rgb=mix(diffuseColor.rgb,uSleeve.rgb,slv);float clothK=max(sk,slv);`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor+bd*.3,.88,clothK);')
      // cheap translucency: warm light bleeding round the terminator
      .replace(
        '#include <opaque_fragment>',
        'float rimS=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);outgoingLight+=diffuseColor.rgb*vec3(.55,.2,.12)*rimS*.38*(1.-clothK);\n#include <opaque_fragment>',
      );
  };
  m.customProgramCacheKey = () => 'skin1';
  return m;
}
function clothMaterial(map, trim, trimW, color = 0xffffff) {
  const m = new T.MeshStandardMaterial({
    map,
    color,
    roughness: 0.78,
    normalMap: clothNormal(),
    normalScale: new T.Vector2(0.5, 0.5),
    side: T.DoubleSide,
    envMapIntensity: 0.55,
  });
  const u = (m.userData.u = { uTrim: { value: new T.Vector4(...new T.Color(trim).toArray(), trimW) } });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aEdge;varying float vEdge;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge=aEdge*.12;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vEdge;uniform vec4 uTrim;')
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\nfloat tw=fwidth(vEdge);float tr=1.-smoothstep(uTrim.w-tw,uTrim.w+tw,vEdge);float tr2=smoothstep(uTrim.w*1.5-tw,uTrim.w*1.5+tw,vEdge)*(1.-smoothstep(uTrim.w*1.9-tw,uTrim.w*1.9+tw,vEdge));diffuseColor.rgb=mix(diffuseColor.rgb,uTrim.rgb,max(tr,tr2));if(!gl_FrontFacing)diffuseColor.rgb*=.45;',
      );
  };
  m.customProgramCacheKey = () => 'cloth1';
  return m;
}
function shoeMaterial(accent, base = 0xffffff) {
  const m = new T.MeshStandardMaterial({ map: pack.tex.shoe, roughness: 0.48, color: base });
  const u = { uAcc: { value: new T.Color(accent) } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uAcc;')
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\nfloat dk=1.-smoothstep(.02,.13,diffuseColor.r);diffuseColor.rgb=mix(diffuseColor.rgb*1.6,uAcc*(.35+diffuseColor.r*1.2),max(diffuseColor.a,dk*.82));diffuseColor.a=1.;',
      );
  };
  m.customProgramCacheKey = () => 'shoe1';
  return m;
}
const matCache = new Map(),
  cached = (k, f) => {
    if (!matCache.has(k)) matCache.set(k, f());
    return matCache.get(k);
  };
const hairMat = (tex, color) =>
  cached(
    'hair' + tex + color,
    () => new T.MeshStandardMaterial({ map: pack.tex[tex], color, alphaTest: 0.3, side: T.DoubleSide, roughness: 0.62, envMapIntensity: 0.5 }),
  );
const dyeMat = (tex, top, bottom, stripe = 0) =>
  cached(tex + top + '_' + bottom + '_' + stripe, () => {
    const m = new T.MeshStandardMaterial({
        map: pack.tex[tex],
        roughness: 0.82,
        side: T.DoubleSide,
        normalMap: clothNormal(),
        normalScale: new T.Vector2(0.35, 0.35),
      }),
      u = { uTop: { value: new T.Color(top) }, uBot: { value: new T.Color(bottom) }, uSt: { value: stripe } };
    // top half of these garments' UV layout (flipped) is the shirt, bottom half the trousers
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP=position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBP;uniform float uSt;uniform vec3 uTop,uBot;')
        .replace(
          '#include <map_fragment>',
          '#include <map_fragment>\nbool sh=vMapUv.y>.585||vMapUv.x>' +
            (tex === 'mcas' ? '.88' : '.78') +
            ';vec3 tc=uTop;if(uSt>0.)tc=mix(vec3(.93),vec3(.03),step(.5,fract(vBP.x*17.+.25)));diffuseColor.rgb*=sh?tc:uBot;',
        );
    };
    m.customProgramCacheKey = () => 'dye' + tex;
    return m;
  }); // Change somebody's shirt.
export const dye = (h, top) => {
  const o = h.o;
  if (!h.meshes.outfit || o.outfit === 'suit') return;
  o.top = top;
  h.meshes.outfit.material = dyeMat(h.sex === 'm' ? 'mcas' : o.outfit === 'sport' ? 'fspo' : 'fcas', top, o.bottom ?? 0x2b3950, o.stripe ? 1 : 0);
};

const suitMat = c =>
  cached('suit' + c, () => {
    const m = new T.MeshStandardMaterial({ map: pack.tex.suit, roughness: 0.7, side: T.DoubleSide }),
      u = { uC: { value: new T.Color(c) } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uC;')
        .replace(
          '#include <map_fragment>',
          '#include <map_fragment>\nfloat lum=diffuseColor.r;diffuseColor.rgb=lum<.1?uC*(.5+lum*18.):diffuseColor.rgb;',
        );
    };
    m.customProgramCacheKey = () => 'suit1';
    return m;
  });

// ---- jersey art ------------------------------------------------------------
const hex = c => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
export const lum = c => (((c >> 16) & 255) * 0.299 + ((c >> 8) & 255) * 0.587 + (c & 255) * 0.114) / 255;
export const shade = (c, k) => {
  const f = v => Math.max(0, Math.min(255, Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1))));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
};
function jerseyCanvas(o) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d'),
    main = hex(o.main),
    alt = hex(o.alt),
    ink = hex(o.ink);
  x.fillStyle = main;
  x.fillRect(0, 0, 1024, 512);
  for (const s of [0, 512]) {
    // side panels + tonal shading
    const g = x.createLinearGradient(s, 0, s + 512, 0);
    g.addColorStop(0, alt);
    g.addColorStop(0.13, alt);
    g.addColorStop(0.135, main);
    g.addColorStop(0.865, main);
    g.addColorStop(0.87, alt);
    g.addColorStop(1, alt);
    x.fillStyle = g;
    x.fillRect(s, 150, 512, 362);
    x.fillStyle = ink;
    for (const e of [0.142, 0.852]) x.fillRect(s + 512 * e, 150, 4, 362);
  }
  // breathable mesh
  x.fillStyle = 'rgba(0,0,0,.05)';
  for (let j = 0; j < 512; j += 6) for (let i = ((j / 6) & 1) * 3; i < 1024; i += 6) x.fillRect(i, j, 2, 2);
  const text = (s, px, py, size, w, stroke) => {
    x.font = `900 ${size}px "Arial Narrow","Roboto Condensed",Impact,system-ui,sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.save();
    x.translate(px, py);
    const m = x.measureText(s).width;
    if (m > w) x.scale(w / m, 1);
    if (stroke) {
      x.lineWidth = stroke;
      x.strokeStyle = alt;
      x.strokeText(s, 0, 0);
    }
    x.fillStyle = ink;
    x.fillText(s, 0, 0);
    x.restore();
  };
  text(o.team, 256, 176, 50, 190, 6);
  text(String(o.number), 256, 290, 150, 170, 12);
  text(o.name.toUpperCase(), 768, 130, 40, 220, 5);
  text(String(o.number), 768, 270, 190, 210, 14);
  return c;
}
const canvasTex = c => {
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
function shortsTex(main, alt, ink, code) {
  return cached('sh' + main + alt + ink + code, () => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = hex(main);
    x.fillRect(0, 0, 512, 256);
    for (const s of [0, 256]) {
      x.fillStyle = hex(alt);
      for (const [a, b] of [
        [0, 34],
        [222, 34],
      ])
        x.fillRect(s + a, 0, b, 256);
      x.fillStyle = hex(ink);
      x.fillRect(s + 35, 0, 3, 256);
      x.fillRect(s + 218, 0, 3, 256);
    }
    x.fillStyle = hex(ink);
    x.fillRect(0, 0, 512, 12);
    x.font = '900 26px system-ui';
    x.textAlign = 'center';
    x.fillText(code, 64, 206);
    return canvasTex(c);
  });
}

// ---- assembled character ---------------------------------------------------
export class Human {
  constructor(o) {
    const M = pack.meta;
    if (!BONES.hips && BONES.hips !== 0) M.bones.forEach((b, i) => (BONES[b] = i));
    this.o = o;
    this.sex = o.sex || 'm';
    this.root = new T.Group();
    this.root.userData.human = this;
    this.scale = o.scale || 1;
    this.root.scale.setScalar(this.scale);
    this._rig(o);
    this.meshes = {};
    const kit = o.outfit || 'uni',
      sx = this.sex,
      B = this.B;
    const maskKey = kit === 'uni' ? 'uni' : kit === 'suit' ? 'm_suit' : sx === 'm' ? 'm_casual' : kit === 'sport' ? 'f_sport' : 'f_casual';
    const G = (k, ix) => {
      if (!o.cache) return geometry(k, B, ix);
      const c = o.cache + k + (ix ? ix.count : '');
      return geoCache.get(c) || (geoCache.set(c, geometry(k, B, ix)), geoCache.get(c));
    };
    const skin = o.skin || (sx === 'm' ? 'ma' : 'fc'),
      body = G('body', bodyIndex(maskKey));
    if (!body.attributes.aFx) this._fx(body);
    this._add('body', body, skinMaterial({ ...o, skin, socks: kit === 'uni' }));
    if (kit === 'uni') {
      const u = o.uniform,
        jt = canvasTex(jerseyCanvas({ ...u, name: o.name || '', number: o.number ?? 0 }));
      this.jerseyTex = jt;
      for (const k of ['jersey', 'shorts']) {
        const g = G('m_' + k),
          e = pack.a['m_' + k + '.e'];
        g.setAttribute('aEdge', new T.BufferAttribute(e, 1, true));
        this._add(k, g, clothMaterial(k === 'jersey' ? jt : shortsTex(u.main, u.alt, u.ink, u.team), u.ink, k === 'jersey' ? 0.012 : 0.014));
      }
    } else {
      const key = maskKey;
      const mat =
        kit === 'suit'
          ? suitMat(o.suit ?? 0x1c2430)
          : dyeMat(sx === 'm' ? 'mcas' : kit === 'sport' ? 'fspo' : 'fcas', o.top ?? 0x3366aa, o.bottom ?? 0x2b3950, o.stripe ? 1 : 0);
      this._add('outfit', G(key), mat);
    }
    this._add(
      'shoes',
      G(sx + '_shoes', kit === 'uni' ? null : lowShoes(sx)),
      shoeMaterial(o.shoeAccent ?? (kit === 'suit' ? 0x0c0c0e : 0x333333), o.shoeBase ?? (kit === 'suit' ? 0x15151a : 0xffffff)),
    );
    this._add(
      'eyes',
      G(sx + '_eyes'),
      cached('eyes', () => new T.MeshStandardMaterial({ map: pack.tex.eye, roughness: 0.12 })),
    );
    this._add(
      'brow',
      G(sx + '_brow'),
      cached(
        'brow' + sx + (o.hairColor ?? 0),
        () =>
          new T.MeshStandardMaterial({
            map: pack.tex[sx === 'm' ? 'brow' : 'browf'],
            color: o.hairColor ?? 0x221510,
            transparent: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
          }),
      ),
      false,
    );
    const H = {
      afro: ['afro', 'h_afro01'],
      short: ['short', 'h_short02'],
      crop: ['crop', 'h_short04'],
      pony: ['pony', 'h_ponytail01'],
      bob: ['bob', 'h_toigo_blunt_bob'],
    }[o.cap != null && ['afro', 'short', 'bob'].includes(o.hair) ? (o.sex === 'f' ? 'pony' : 'crop') : o.hair]; // big hair does not fit under a cap
    if (H && pack.meta.meshes[sx + '_' + H[0]]) this._add('hair', G(sx + '_' + H[0]), hairMat(H[1], o.hairColor ?? 0x1a1210));
    if (o.headband != null) this._headband(o.headband);
    if (o.cap != null) this._cap(o.cap);
    if (o.headset) this._headset();
  }
  _rig(o) {
    const { B, J } = shape(this.sex, o.morphs),
      M = pack.meta,
      jp = {};
    this.B = B;
    M.joints.forEach((n, i) => (jp[n] = new T.Vector3(...J[i])));
    this.jp = jp;
    const tip = {};
    for (const s of 'LR')
      Object.assign(tip, {
        ['uarm' + s]: 'farm' + s,
        ['farm' + s]: 'hand' + s,
        ['hand' + s]: 'fingA' + s,
        ['fingA' + s]: 'fingB' + s,
        ['fingB' + s]: 'fingT' + s,
        ['thigh' + s]: 'shin' + s,
        ['shin' + s]: 'foot' + s,
      });
    const R = {},
      inv = [];
    this.bones = [];
    this.b = {};
    M.bones.forEach(n => {
      const q = new T.Quaternion();
      if (tip[n]) q.setFromUnitVectors(DOWN, v1.subVectors(jp[tip[n]], jp[n]).normalize());
      else if (n.startsWith('thumb')) q.copy(R['hand' + n.slice(-1)]);
      R[n] = q;
      const b = new T.Bone();
      b.name = n;
      b.rotation.order = /uarm|thigh|farm|hand|shin/.test(n) ? 'XZY' : 'YXZ';
      const p = PARENT[n];
      if (p) {
        b.position.subVectors(jp[n], jp[p]).applyQuaternion(q1.copy(R[p]).invert());
        this.b[p].add(b);
      } else b.position.copy(jp[n]);
      this.bones.push(b);
      this.b[n] = b;
      inv.push(new T.Matrix4().compose(jp[n], q, new T.Vector3(1, 1, 1)).invert());
    });
    this.rest = this.bones.map(b => b.position.clone());
    this.hipY = jp.hips.y;
    this.len = {
      ua: jp.uarmL.distanceTo(jp.farmL),
      fa: jp.farmL.distanceTo(jp.handL),
      th: jp.thighL.distanceTo(jp.shinL),
      sh: jp.shinL.distanceTo(jp.footL),
      ankle: jp.footL.y,
      hand: jp.handL.distanceTo(jp.fingAL),
    };
    // standing hip height with straight legs in canonical pose
    this.standY = this.len.th + this.len.sh + jp.footL.y + (jp.hips.y - jp.thighL.y);
    this.height = jp.headT.y * this.scale;
    this.skeleton = new T.Skeleton(this.bones, inv);
    this.root.add(this.b.hips);
  }
  _add(k, g, m, shadow = true) {
    const s = new T.SkinnedMesh(g, m);
    s.bind(this.skeleton, new T.Matrix4());
    s.castShadow = shadow;
    s.receiveShadow = k !== 'eyes';
    s.frustumCulled = false;
    s.name = k;
    this.root.add(s);
    this.meshes[k] = s;
    return s;
  }
  _fx(g) {
    const P = g.attributes.position.array,
      n = P.length / 3,
      a = new Float32Array(n * 4),
      j = this.jp,
      hd = j.head,
      top = j.headT.y,
      H = top - hd.y,
      t = topo('body');
    for (let i = 0; i < n; i++) {
      const x = P[i * 3],
        y = P[i * 3 + 1],
        z = P[i * 3 + 2],
        yy = (y - hd.y) / H; // 0 at skull base, 1 at the crown
      let bd = 0;
      if (z > hd.z - 0.03 && yy > -0.7 && yy < 0.3 && Math.abs(x) < 0.11) {
        const cl = v => Math.min(1, Math.max(0, v)),
          ax = Math.abs(x) / (H / 0.168),
          low = cl((yy + 0.66) * 9),
          front = cl((-0.02 - yy) * 14),
          side = cl((ax - 0.047) * 60) * cl((0.24 - yy) * 9);
        const lip = ax < 0.031 && yy > -0.225 && yy < -0.075 ? 0 : 1;
        bd = Math.max(front, side) * low * lip;
      }
      a[i * 4] = bd;
      a[i * 4 + 1] = j.shinL.y * 0.56 - y;
      let L = 0,
        Rr = 0;
      for (let k = 0; k < 4; k++) {
        const b = t.si[i * 4 + k],
          w = t.sw[i * 4 + k];
        if (b === BONES.uarmL || b === BONES.farmL) L += w;
        if (b === BONES.uarmR || b === BONES.farmR) Rr += w;
      }
      const along = s => {
        const u = j['uarm' + s],
          h = j['hand' + s];
        return ((x - u.x) * (h.x - u.x) + (y - u.y) * (h.y - u.y) + (z - u.z) * (h.z - u.z)) / u.distanceToSquared(h);
      };
      if (L > 120) {
        const u = along('L');
        a[i * 4 + 2] = Math.min(u - 0.22, 0.97 - u) * 0.5;
      } else a[i * 4 + 2] = -1;
      if (Rr > 120) {
        const u = along('R');
        a[i * 4 + 3] = Math.min(u - 0.22, 0.97 - u) * 0.5;
      } else a[i * 4 + 3] = -1;
    }
    g.setAttribute('aFx', new T.BufferAttribute(a, 4));
  }
  _headLocal(y, z) {
    const j = this.jp;
    return new T.Vector3(0, j.head.y + (j.headT.y - j.head.y) * y - j.head.y, z);
  }
  _headband(c) {
    const g = new T.CylinderGeometry(0.092, 0.095, 0.034, 40, 1, true),
      m = new T.Mesh(g, new T.MeshStandardMaterial({ color: c, roughness: 0.85, side: T.DoubleSide }));
    const H = this.jp.headT.y - this.jp.head.y;
    m.scale.set((0.93 * H) / 0.17, 1, (1.13 * H) / 0.17);
    m.position.copy(this._headLocal(0.56, 0.028));
    m.rotation.x = -0.2;
    m.castShadow = true;
    this.b.head.add(m);
  }
  _cap(c) {
    const g = new T.Group(),
      H = this.jp.headT.y - this.jp.head.y,
      mat = new T.MeshStandardMaterial({ color: c, roughness: 0.8, side: T.DoubleSide }),
      d = new T.Mesh(new T.SphereGeometry(0.098, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat),
      b = new T.Mesh(new T.CylinderGeometry(0.082, 0.086, 0.008, 24, 1, false, -1.25, 2.5), mat);
    d.scale.set(0.97, 0.95, 1.17);
    b.position.set(0, 0.008, 0.062);
    b.scale.set(1, 1, 1.1);
    b.rotation.x = 0.1;
    g.add(d, b);
    g.scale.setScalar(H / 0.17);
    g.position.copy(this._headLocal(0.5, 0.024));
    g.rotation.x = -0.12;
    this.b.head.add(g);
  }
  _headset() {
    const m = new T.MeshStandardMaterial({ color: 0x14181d, roughness: 0.4 }),
      g = new T.Group(),
      a = new T.Mesh(new T.TorusGeometry(0.104, 0.008, 8, 30, Math.PI), m);
    g.add(a);
    for (const s of [-1, 1]) {
      const e = new T.Mesh(new T.CylinderGeometry(0.034, 0.034, 0.024, 20), m);
      e.rotation.z = Math.PI / 2;
      e.position.x = s * 0.092;
      g.add(e);
    }
    const mic = new T.Mesh(new T.CylinderGeometry(0.004, 0.004, 0.1, 8), m);
    mic.rotation.x = Math.PI / 2;
    mic.position.set(0.088, -0.03, 0.055);
    g.add(mic);
    g.position.copy(this._headLocal(0.2, -0.02));
    this.b.head.add(g);
  }
  setJersey(o) {
    if (!this.meshes.jersey) return;
    this.jerseyTex.dispose();
    this.jerseyTex = canvasTex(jerseyCanvas({ ...this.o.uniform, ...o }));
    this.meshes.jersey.material.map = this.jerseyTex;
  }
  dispose() {
    if (!this.o.cache)
      for (const { geometry: g } of Object.values(this.meshes)) {
        // Everybody shares these: throwing them out would take a piece of somebody else along.
        for (const k of ['uv', 'skinIndex', 'skinWeight']) g.deleteAttribute(k);
        g.setIndex(null);
        g.dispose();
      }
    this.jerseyTex?.dispose();
    this.meshes.body.material.dispose();
    this.skeleton.dispose();
    this.root.removeFromParent();
  }
}
export { geometry as fitGeometry, topo };
