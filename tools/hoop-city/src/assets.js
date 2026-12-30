// Loads the packed, CC0 MakeHuman-derived character data and textures that the
// build step embeds in the page as base64 text.
import * as T from 'three';

const bytesOf = id => {
  const s = atob(document.getElementById(id).textContent.trim()),
    a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
};
export const pack = { meta: null, a: {}, tex: {} };

async function gunzip(u8) {
  const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
export async function loadAssets(onProgress = () => {}) {
  const raw = await gunzip(bytesOf('asset-human'));
  document.getElementById('asset-human').remove();
  const n = new DataView(raw.buffer).getUint32(0, true),
    meta = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + n)));
  const C = { u1: Uint8Array, i1: Int8Array, u2: Uint16Array, i2: Int16Array, f4: Float32Array };
  for (const [name, t, off, len] of meta.arrays) pack.a[name] = new C[t](raw.buffer, 4 + n + off, len);
  pack.meta = meta;
  onProgress(0.35);
  const nodes = [...document.querySelectorAll('script[data-tex]')];
  let done = 0;
  await Promise.all(
    nodes.map(async node => {
      const id = node.dataset.tex,
        blob = new Blob([bytesOf(node.id)], { type: 'image/webp' });
      const bmp = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none' });
      const t = new T.Texture(bmp);
      t.flipY = false;
      t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = 4;
      t.needsUpdate = true;
      t.generateMipmaps = true;
      t.minFilter = T.LinearMipmapLinearFilter;
      pack.tex[id] = t;
      node.remove();
      onProgress(0.35 + (0.5 * ++done) / nodes.length);
    }),
  );
  return pack;
}
