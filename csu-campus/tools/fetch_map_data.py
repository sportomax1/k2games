#!/usr/bin/env python3
"""Download the real-world source data for CSU Campus Quest (run once, by hand).

Overture Maps (OpenStreetMap, Microsoft and Esri building footprints) is read from
its public S3 bucket; terrain comes from the public AWS terrain tiles.
  pip install pyarrow shapely numpy pillow
  python3 fetch_map_data.py CACHE_DIR [RELEASE] && python3 build_data.py CACHE_DIR
"""
import sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
release = sys.argv[2] if len(sys.argv) > 2 else '2026-12-16.0'
B = (-105.1000, 40.5635, -105.0735, 40.5805)
s3 = fs.S3FileSystem(anonymous=True, region='us-west-2')
F = ds.field
where = (F('bbox', 'xmin') < B[2]) & (F('bbox', 'xmax') > B[0]) & (F('bbox', 'ymin') < B[3]) & (F('bbox', 'ymax') > B[1])

def layer(item):
    theme, kind = item
    d = ds.dataset(f'overturemaps-us-west-2/release/{release}/theme={theme}/type={kind}/', filesystem=s3, format='parquet')
    pq.write_table(d.to_table(filter=where), out / f'{kind}.parquet'); print(kind)

def tile(xy):
    x, y = xy; p = out / f'dem_10_{x}_{y}.png'
    if not p.exists():
        p.write_bytes(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/10/{x}/{y}.png', timeout=40).read())

with ThreadPoolExecutor(8) as ex:
    list(ex.map(layer, [('buildings', 'building'), ('buildings', 'building_part'), ('transportation', 'segment'), ('places', 'place'),
        ('base', 'land_use'), ('base', 'water'), ('base', 'infrastructure'), ('base', 'land')]))
    list(ex.map(tile, [(x, y) for x in range(210, 215) for y in range(382, 389)]))
print('terrain tiles ready')
