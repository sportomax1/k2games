"""Packs CC0 Poly Haven skies (the 1k .hdr files in the three.js examples) into baseball-3d/assets/sky_*.bin.

Usage: python3 bake_hdri.py DIR_WITH_HDR ../../baseball-3d/assets
Each file is a gzipped 512x256 RGBE panorama, turned so its brightest spot sits at the middle column.
The sun disc itself is clipped: the game's shadow-casting sun light stands in for it.
"""
import gzip, sys
import numpy as np

def read(path):
    b = open(path, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); h = b[i:j].split(); H, W = int(h[1]), int(h[3]); p = j + 1; out = np.zeros((H, W, 4), np.uint8)
    for y in range(H):
        p += 4
        for c in range(4):
            x = 0
            while x < W:
                n = b[p]; p += 1
                if n > 128: out[y, x:x + n - 128, c] = b[p]; p += 1; x += n - 128
                else: out[y, x:x + n, c] = np.frombuffer(b[p:p + n], np.uint8); p += n; x += n
    e = out[..., 3].astype(float); return out[..., :3] * np.where(e > 0, 2.0 ** (e - 136), 0)[..., None]

for name, src in (('day', 'spruit_sunrise_1k'), ('dusk', 'venice_sunset_1k'), ('night', 'moonless_golf_1k')):
    a = read(f'{sys.argv[1]}/{src}.hdr'); H, W, _ = a.shape; top = a[:H // 2].sum(2); col = np.convolve(np.r_[top.clip(0, 60).sum(0)] , np.ones(9), 'same').argmax(); a = np.roll(a, W // 2 - col, 1)
    a = a.reshape(H // 2, 2, W // 2, 2, 3).mean((1, 3)); a = a / np.median(a[:H // 4].sum(2)) * 1.5; a = a.clip(0, 24); m = a.max(2); e = np.where(m > 1e-6, np.floor(np.log2(np.maximum(m, 1e-9))) + 1, -128); s = np.where(m > 1e-6, 256 / 2.0 ** e, 0)
    o = np.dstack([(a * s[..., None]).clip(0, 255), e + 128]).astype(np.uint8); z = gzip.compress(o.tobytes(), 9, mtime=0); open(f'{sys.argv[2]}/sky_{name}.bin', 'wb').write(z); print(name, len(z), 'sun column', col, 'mean', a.mean((0, 1)).round(2))
