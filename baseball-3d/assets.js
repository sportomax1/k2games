// Loads the character data (CC0, derived from MakeHuman) and its textures.
import * as T from 'three';
import { unpack } from './mocap.js';
export const pack = { meta: null, a: {}, tex: {} };
const url = f => new URL('./assets/' + f, import.meta.url);
const TEX = ['brow', 'eye', 'mcas', 'h_short02', 'h_short04', 'h_afro01', 'shoe', 'sk_ma', 'sk_mb', 'sk_mc', 'sk_ms', 'sk_fa', 'sk_fc', 'sk_fs', 'fcas', 'browf', 'h_ponytail01'];

async function get(f) {
  const r = await fetch(url(f));
  if (!r.ok) throw new Error(`${f}: ${r.status}`);
  return r;
}
export async function gunzip(buf) {
  const u = new Uint8Array(buf);
  if (u[0] !== 0x1f || u[1] !== 0x8b) return buf; // the server already unpacked it
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export async function loadAssets(onProgress = () => {}) {
  let done = 0;
  const step = () => onProgress(++done / (TEX.length + 2));
  const human = get('human.bin').then(r => r.arrayBuffer()).then(gunzip).then(raw => {
    const n = new DataView(raw).getUint32(0, true),
      meta = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)));
    const C = { u1: Uint8Array, i1: Int8Array, u2: Uint16Array, i2: Int16Array, f4: Float32Array };
    for (const [name, t, off, len] of meta.arrays) pack.a[name] = new C[t](raw, 4 + n + off, len);
    pack.meta = meta;
    step();
  });
  await Promise.all([human, get('mocap.bin').then(r => r.arrayBuffer()).then(gunzip).then(b => { pack.mo = unpack(b); step(); }), ...TEX.map(async id => {
    const bmp = await createImageBitmap(await (await get(id + '.webp')).blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none' });
    const t = new T.Texture(bmp);
    t.flipY = false;
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.needsUpdate = true;
    pack.tex[id] = t;
    step();
  })]);
  return pack;
}

// A Poly Haven sky as raw RGBE pixels, 512 x 256.
export const loadSky = tod => get(`sky_${tod}.bin`).then(r => r.arrayBuffer()).then(gunzip).then(b => new Uint8Array(b));
