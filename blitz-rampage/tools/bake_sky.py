"""Pack a linear HDR panorama (float32 RGBA, bottom row first) into a JPEG the sky shader can expand: v = (c/(1+c))^(1/2.2).
usage: python3 tools/bake_sky.py in.f32 width height out.jpg"""
import sys, numpy as np
from PIL import Image, ImageFilter
f, w, h, o = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
a = np.nan_to_num(np.fromfile(f, 'f4').reshape(h, w, 4)[::-1, :, :3], nan=0, posinf=100).clip(0, 100); i = int(a.sum(2).argmax()); up = a[:h // 2]
print(o, 'sun column', round(i % w / w, 3), 'row', i // w, 'upper mean', up.mean((0, 1)).round(3), 'median', np.median(up, (0, 1)).round(3)); Image.fromarray(((a / (1 + a)) ** (1 / 2.2) * 255).round().astype('u1')).save(o, quality=93, subsampling=0)
if 'night' in o: Image.open(o).filter(ImageFilter.MedianFilter(7)).save(o, quality=93, subsampling=0)  # the source has ringing round its brightest stars; the game draws its own
