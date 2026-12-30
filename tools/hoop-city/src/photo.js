// Stills from the camera a player is holding: read the viewfinder back, develop
// it like the main picture and keep it as a small JPEG for this game day.
import * as T from 'three';

const ROLLS = new WeakMap();
// Photos live for one game day and are never saved to the device.
export const roll = app => {
  if (!ROLLS.has(app.day)) ROLLS.set(app.day, []);
  return ROLLS.get(app.day);
};
export function snap(app, W = 384) {
  const rt = app.tvRt;
  if (!rt) return null;
  const { width: w, height: hh } = rt,
    buf = new Uint16Array(w * hh * 4),
    r = app.stage.r;
  try {
    r.readRenderTargetPixels(rt, 0, 0, w, hh, buf);
  } catch {
    return null;
  }
  const H = Math.round((W * 9) / 16),
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d'),
    im = x.createImageData(W, H),
    half = T.DataUtils.fromHalfFloat;
  // Same filmic curve and gamma as the screen, looked up once per value.
  const lut = (snap.lut ??= Uint8ClampedArray.from({ length: 1024 }, (_, i) => {
    const v = (i / 1023) * 4 * 0.9,
      y = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14);
    return 255 * Math.pow(Math.min(1, y), 1 / 2.2);
  }));
  for (let j = 0; j < H; j++) {
    const sy = hh - 1 - Math.floor(((j + 0.5) * hh) / H);
    for (let i = 0; i < W; i++) {
      const s = (sy * w + Math.floor(((i + 0.5) * w) / W)) * 4,
        d = (j * W + i) * 4;
      for (let k = 0; k < 3; k++) im.data[d + k] = lut[Math.min(1023, Math.max(0, (half(buf[s + k]) * 1023) / 4)) | 0];
      im.data[d + 3] = 255;
    }
  }
  x.putImageData(im, 0, 0);
  return c.toDataURL('image/jpeg', 0.86);
}
