#!/usr/bin/env python3
"""Turn the cached real-world layers into ../data.js. See fetch_map_data.py.

Local metres: x = east, z = south, origin = LAT0/LON0. Coordinates are stored as
decimetres; rings are delta encoded.
"""
import sys, json, math, random, base64
from pathlib import Path
import numpy as np, pyarrow.parquet as pq
from PIL import Image
from shapely import wkb, affinity
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box
from shapely.ops import unary_union, substring
from shapely.strtree import STRtree
from shapely.prepared import prep

SRC = Path(sys.argv[1]); random.seed(1870)
LAT0, LON0 = 40.5735, -105.0868
MX, MZ = 111320 * math.cos(math.radians(LAT0)) * 1.0017, 111045
def load(n): return pq.read_table(SRC / f'{n}.parquet').to_pylist()
def name(r): return ((r.get('names') or {}).get('primary') or '').strip()
def geo(r): return affinity.affine_transform(wkb.loads(r['geometry']), [MX, 0, 0, -MZ, -LON0 * MX, LAT0 * MZ])
AREA = box(-990, -722, 1105, 945)
def polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [p for q in getattr(g, 'geoms', []) for p in polys(q)]
def lines(g):
    if g.is_empty: return []
    if g.geom_type == 'LineString': return [g]
    return [p for q in getattr(g, 'geoms', []) for p in lines(q)]
def enc(cs):
    out, px, pz = [], 0, 0
    for x, z in cs:
        x, z = round(x * 10), round(z * 10)
        if out and x == px and z == pz: continue
        out += [x - px, z - pz]; px, pz = x, z
    return out
def ring(r):  # open ring
    cs = list(r.coords)[:-1]; return enc([c[:2] for c in cs])
def poly(p): return [ring(p.exterior)] + [ring(h) for h in p.interiors if Polygon(h).area > .6]

# ---------------------------------------------------------------- roads + paths
W = {'trunk': 10.5, 'primary': 15, 'secondary': 13, 'tertiary': 10.4, 'residential': 9, 'unclassified': 8, 'service': 6, 'unknown': 6}
SUB = {'parking_aisle': 6, 'driveway': 3.6, 'alley': 4, 'link': 5}
PW = {'footway': 2.7, 'path': 2.4, 'cycleway': 3.2, 'steps': 3, 'pedestrian': 5}
segs = []
for r in load('segment'):
    g = geo(r)
    if not g.intersects(AREA): continue
    n = name(r); c, s = r['class'], r['subclass']; tunnel = any('is_tunnel' in (f['values'] or []) for f in (r['road_flags'] or []))
    if tunnel: continue
    w = (SUB.get(s) or W.get(c)) if r['subtype'] == 'road' else 3.6
    road = w is not None and r['subtype'] == 'road'
    if not road: w = PW.get(c, 2.4); w = 1.9 if s == 'sidewalk' else w
    if n == 'MAX Guideway': w = 7.4
    segs.append(dict(g=g, n=n, c='rail' if r['subtype'] == 'rail' else c, s=s or '', w=w, road=road, con=r['connectors'] or []))
roadsegs = [s for s in segs if s['road']]
road_u = unary_union([s['g'].buffer(s['w'] / 2, cap_style=1, join_style=1, quad_segs=4) for s in roadsegs])
road_u = road_u.buffer(2.2, quad_segs=3).buffer(-2.2, quad_segs=3).intersection(AREA)   # rounds the corner radii
main_u = unary_union([s['g'].buffer(s['w'] / 2, quad_segs=4) for s in roadsegs if s['c'] not in ('service', 'unknown')]).intersection(AREA)
path_u = unary_union([s['g'].buffer(s['w'] / 2, quad_segs=3) for s in segs if not s['road'] and s['c'] != 'rail' and s['s'] not in ('crosswalk', 'cycle_crossing')]).intersection(AREA)

LU = [(r, geo(r)) for r in load('land_use')]; INF = [(r, geo(r)) for r in load('infrastructure')]
def lu(*cl): return unary_union([g for r, g in LU if r['class'] in cl and g.geom_type.endswith('Polygon')]).intersection(AREA)
lots = [g for r, g in INF if r['class'] == 'parking' and g.geom_type.endswith('Polygon') and g.intersects(AREA)]
lot_u = unary_union([l.buffer(.05) for l in lots]).intersection(AREA)
plaza = lu('pedestrian')
pitches = [(r, g) for r, g in LU if r['class'] in ('pitch', 'track') and g.intersects(AREA)]
grass = lu('grass', 'garden', 'park')

# ---------------------------------------------------------------- buildings
H = {  # curated storeys / heights / styles where the source only has an ML estimate
 'Lory Student Center': (3, 15.5, 'glass'), 'Morgan Library': (3, 15, 'library'), 'Student Recreation Center': (2, 12, 'glass'),
 'Clark': (3, 13, 'ribbon'), 'Visual Arts Building': (2, 9, 'conc'), 'Corbett Hall': (4, 14, 'dorm'), 'Parmelee Hall': (4, 14, 'dorm'),
 'Engineering': (3, 13.5, 'ribbon'), 'Lake Street Parking Garage': (4, 13.5, 'garage'), 'South College Garage': (4, 14, 'garage'),
 'Indoor Practice Facility': (1, 17, 'metal'), 'Moby Arena': (1, 9, 'moby'), 'Braiden Hall': (4, 14, 'dorm'), 'Anatomy/Zoology': (3, 14, 'sand'),
 'South College Gymnasium': (2, 11, 'historic'), 'Chemistry': (4, 17.5, 'sand'), 'Intramural Gym': (1, 9, 'conc'), 'Ingersoll Hall': (4, 14, 'dorm'),
 'Newsom Hall': (4, 14, 'dorm'), 'Edwards Hall': (4, 14, 'dorm'), 'Animal Sciences': (3, 12, 'sand'), 'Allison Hall': (4, 14, 'dorm'),
 'Behavioral Sciences': (4, 18, 'glass'), 'Glover': (3, 12, 'sand'), 'Biology/Research': (4, 19, 'glass'), 'Natural Resources': (3, 13, 'sand'),
 'Plant Science': (3, 12, 'sand'), 'Moby B-wing': (2, 9, 'conc'), 'Scott Bioengineering': (4, 18, 'glass'), 'Piñon Hall': (5, 18, 'tan'),
 'Natural and Environmental Sciences': (3, 14, 'sand'), 'Durrell Center': (2, 9, 'glass'), 'Microbiology': (3, 13, 'sand'), 'Gifford': (3, 12, 'sand'),
 'Alpine Hall': (5, 18, 'tan'), 'Physiology': (3, 12.5, 'sand'), 'Rockwell Hall': (3, 12, 'sand'), 'Johnson Hall': (2, 10, 'historic'),
 'Academic Village Commons': (2, 10, 'tan'), 'Rockwell West': (3, 14, 'glass'), 'Painter Center': (2, 9, 'conc'), 'Pathology': (3, 13, 'sand'),
 'Molecular and Radiological Biosciences': (4, 16, 'sand'), 'Academic VIllage Engineering': (4, 15, 'tan'), 'Academic Village Honors': (4, 15, 'tan'),
 'Academic Village Aspen': (4, 15, 'tan'), 'Weber': (3, 12.5, 'sand'), 'Shepardson': (3, 14, 'glass'), 'Eddy Hall': (3, 13, 'sand'),
 'Yates Hall': (4, 18, 'glass'), 'Wagar': (3, 11.5, 'sand'), 'Student Services': (3, 11.5, 'historic'), 'Education': (3, 12, 'sand'),
 'Centennial Hall': (3, 11, 'historic'), 'Forestry': (3, 11.5, 'historic'), 'Chemistry/Research': (4, 19, 'glass'), 'Ammons Hall': (2, 9.5, 'historic'),
 'TILT Building': (3, 12, 'historic'), 'Heating Plant': (2, 10, 'red'), 'Computer Science': (3, 13, 'glass'), 'Westfall Hall': (12, 46.3, 'tower'),
 'Durward Hall': (12, 46.3, 'tower'), 'Guggenheim Hall': (3, 11.5, 'historic'), 'Administration': (3, 12.5, 'admin'), 'Laurel Hall': (3, 10.5, 'historic'),
 'Statistics Building': (3, 13, 'sand'), 'Gibbons': (2, 9, 'historic'), 'Danforth Chapel': (1, 5.5, 'chapel'), 'Study Cube': (2, 9.5, 'cube'),
 'University Center for the Arts': (3, 15, 'historic'), 'CSU Health and Medical Center': (4, 18, 'glass'), 'Summit Hall': (4, 15, 'tan'),
 'Walnut': (5, 17, 'tan'), 'Cottonwood': (5, 17, 'tan'), 'Lodgepole': (5, 17, 'tan'), 'Union on Elizabeth': (5, 17, 'tan'), 'Union on Plum': (5, 17, 'tan'),
 'Hilton Fort Collins': (9, 34.7, 'conc'), 'University Services Center': (6, 23.1, 'ribbon'), 'Fum McGraw Athletic Center': (3, 13, 'glass'),
 'National Center for Genetic Resources Preservation': (4, 15, 'ribbon'), 'General Services': (2, 9, 'conc'), 'Design Building': (2, 9, 'glass'),
 'Environmental Health': (2, 9, 'sand'), 'Sage Hall': (2, 8.5, 'historic'), 'Routt Hall': (2, 7.5, 'historic'), 'Alder Hall': (2, 8, 'red'),
 'Green Hall': (2, 8, 'sand'), 'Duane F. Hartshorn Building': (2, 8.5, 'conc'), 'Anderson Academic': (2, 9, 'glass'), 'Occupational Therapy': (3, 10.5, 'historic'),
 'Preconstruction Center': (2, 9.5, 'historic'), 'Industrial Sciences Lab': (2, 8, 'red'), 'Plant Growth Facility': (1, 6, 'greenhouse'),
 'Weed Research Laboratory': (1, 5, 'greenhouse'), 'Pavilion': (2, 9, 'glass')}
ALIAS = {'Clark': 'Andrew G. Clark Building', 'Engineering': 'Engineering Building', 'Chemistry': 'Chemistry Building', 'Glover': 'Glover Building',
 'Anatomy/Zoology': 'Anatomy / Zoology', 'Behavioral Sciences': 'Behavioral Sciences Building', 'Biology/Research': 'Biology Building', 'Weber': 'Louis R. Weber Building',
 'Chemistry/Research': 'Chemistry Research Building', 'Wagar': 'Wagar Building', 'Gifford': 'Gifford Building', 'Administration': 'Administration Building',
 'Forestry': 'Forestry Building', 'Gibbons': 'Gibbons Building', 'Education': 'Education Building', 'Microbiology': 'Microbiology Building',
 'Academic VIllage Engineering': 'Academic Village Engineering', 'Occuapational Therapy Annex': 'Occupational Therapy Annex', 'Computer Science': 'Computer Science Building',
 'Natural Resources': 'Warner College of Natural Resources', 'Statistics Building': 'Statistics Building', 'Shepardson': 'Shepardson Building'}
places = []
for r in load('place'):
    if name(r) and (r.get('confidence') or 0) > .75: places.append((geo(r), name(r)))
ptree = STRtree([p[0] for p in places])
named_roads = [s for s in roadsegs if s['n'] and s['n'] != 'MAX Guideway']; rtree = STRtree([s['g'] for s in named_roads])
walk = [s for s in segs if s['s'] != 'parking_aisle' and s['c'] != 'rail']; wtree = STRtree([s['g'] for s in walk])
stad_area = next(g for r, g in LU if name(r) == 'Canvas Stadium')
field = next(g for r, g in LU if name(r) == 'Sonny Lubick Field')
STREET = {'South': 'S', 'West': 'W', 'East': 'E', 'North': 'N', 'Street': 'St', 'Avenue': 'Ave', 'Road': 'Rd', 'Drive': 'Dr', 'Lane': 'Ln', 'Court': 'Ct'}
def short(n): return ' '.join(STREET.get(w, w) for w in n.split())
blds, footprints = [], []
for r in load('building'):
    for g in polys(geo(r)):
        g = g.simplify(.18)
        if not g.is_valid: g = polys(g.buffer(0))[0]
        if not AREA.contains(g.centroid) or g.area < 14: continue
        raw = name(r); cl = r['class'] or ''
        if cl == 'stadium' or g.area > 20000: continue
        if any(g.intersection(f).area > .5 * min(g.area, f.area) for f in footprints if f.distance(g) == 0): continue
        h = r['height'] or 0; fl = r['num_floors'] or 0
        on_campus = -792 < g.centroid.x < 830 and -528 < g.centroid.y < 530
        kind = 1 if raw else 0  # 1 = source-named, 2 = business place name, 0 = described by use + street
        nm = ALIAS.get(raw, raw)
        if nm and len(nm) <= 2: nm = f'Building {nm}'
        if not nm:
            best = [places[i] for i in ptree.query(g.buffer(1)) if g.buffer(1).contains(places[i][0])]
            if best and g.area > 90 and not on_campus: nm = min(best, key=lambda b: b[0].distance(g.centroid))[1]; kind = 2
        street = short(named_roads[rtree.nearest(g.centroid)]['n'])
        if not nm:
            use = {'apartments': 'Apartments', 'garage': 'Garage', 'garages': 'Garage', 'shed': 'Shed', 'parking': 'Parking Garage', 'roof': 'Canopy', 'dormitory': 'Residence Hall', 'commercial': 'Offices', 'retail': 'Shop', 'greenhouse': 'Greenhouse'}.get(cl)
            if not use: use = 'Shed' if g.area < 45 else 'House' if g.area < 330 else 'Campus Building' if on_campus and g.centroid.y < 380 else 'Building'
            nm = f'{use} · {street}'
        gate = stad_area.buffer(4).contains(g.centroid)
        if kind == 0 and on_campus and g.centroid.y < 505 and (gate or g.area > 45):
            kind = 2; nm = 'Canvas Stadium North Gate' if gate else nm.replace('House', 'Campus Building').replace('Canopy', 'Pavilion'); cl = 'campus'
        if raw in H: fl, h, st = H[raw]
        else:
            a = g.area; x = random.random()
            if cl == 'parking': st = 'garage'
            elif cl == 'campus' and gate: st = 'conc'
            elif cl == 'campus': st = 'sand' if x < .5 else 'tan'
            elif a < 45: st = 'shed'
            elif a < 330 and kind != 2: st = 'house'
            elif cl in ('apartments', 'residential', 'dormitory'): st = 'tan' if x < .5 else 'red'
            elif cl == 'church': st = 'red'
            else: st = ('red', 'tan', 'conc', 'shop')[int(x * 4)]
            if st == 'house': fl = fl or (2 if h > 5 else 1); h = 3 * fl + .2
            elif st == 'shed': fl, h = 1, 2.7
            else: fl = fl or max(1, round(max(h, 4) / 3.8)); h = max(h, fl * 3.5, 4)
        cs = list(g.exterior.coords)[:-1]
        if g.exterior.is_ccw: cs = cs[::-1]          # consistent winding in x/z
        # Entrance goes on the long wall that faces the closest walkway.
        best, be = 1e9, 0
        for i in range(len(cs)):
            a, b = cs[i], cs[(i + 1) % len(cs)]; L = math.dist(a, b)
            if L < 5: continue
            m = Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); s = walk[wtree.nearest(m)]['g']
            d = m.distance(s) - min(L, 30) * .55 + (25 if LineString([m, s.interpolate(s.project(m))]).intersection(g).length > 1 else 0)
            if d < best: best, be = d, i
        rings = [enc(cs)] + [enc((list(h.coords)[:-1] if h.is_ccw else list(h.coords)[:-1][::-1])) for h in g.interiors if Polygon(h).area > 6]
        footprints.append(g)
        blds.append([nm, kind, st, round(h * 10), fl, be, short(street), rings])
btree = STRtree(footprints); foot_u = prep(unary_union(footprints))

# ---------------------------------------------------------------- stadium: real seating sections sliced into rows
rows, sbld, lower, upper = [], [], [], []
for r in load('building_part'):
    g = geo(r)
    if not stad_area.buffer(5).contains(g.centroid): continue
    h = r['height'] or 0
    if g.area > 1500 or h in (24, 45): sbld.append([round(h), g])
    elif h == 18: lower.append(g)
    elif h in (26, 36): upper.append(g)
core = Polygon([(x, z) for x, z in field.minimum_rotated_rectangle.exterior.coords]).buffer(-12).buffer(12)
def slice_rows(sections, tier, pitch, rise, y0):
    secs = unary_union([s.buffer(-.45) for s in sections]); base = unary_union([s.buffer(.02) for s in sections])
    d0 = min(core.distance(Point(c)) for p in polys(base) for c in p.exterior.coords); d1 = max(core.distance(Point(c)) for p in polys(base) for c in p.exterior.coords)
    k = 0; d = d0
    while d < d1:
        band = core.buffer(d + pitch, quad_segs=12).difference(core.buffer(d, quad_segs=12))
        for p in polys(base.intersection(band)):
            if p.area > .4: rows.append([tier, round((y0 + k * rise) * 100), ring(p.simplify(.06).exterior)])
        seat = core.buffer(d + pitch * .62, quad_segs=12).exterior
        for l in lines(secs.intersection(seat)):
            if l.length > 1: rows.append([tier + 2, round((y0 + k * rise) * 100), enc(l.simplify(.05).coords)])
        k += 1; d += pitch
slice_rows(lower, 0, .95, .42, 1.0); slice_rows(upper, 1, .95, .62, 13.5)
stand_u = unary_union([p.buffer(.4) for p in lower + upper + [g for _, g in sbld]]).buffer(-.35)
stand_rings = [ring(p.exterior) for p in polys(stand_u.simplify(.3))]
sb = [[h, ring(g.simplify(.2).exterior) if g.exterior.is_ccw is False else enc(list(g.simplify(.2).exterior.coords)[:-1][::-1])] for h, g in sbld]
solid = prep(unary_union([stand_u] + footprints))

# ---------------------------------------------------------------- ground surfaces clipped into tiles
field_rect = field.minimum_rotated_rectangle
track = [g for r, g in pitches if r['class'] == 'track' and g.area > 5000][0]
road_u = road_u.difference(unary_union([field.buffer(8)]))
paved_lot = lot_u.difference(road_u)
path_u = path_u.difference(unary_union([road_u, paved_lot]))
plaza = plaza.difference(unary_union([road_u, paved_lot, path_u]))
apron = stad_area.difference(unary_union([road_u, grass, paved_lot])).buffer(-.1)
bike_u = unary_union([s['g'].buffer(1.5, quad_segs=3) for s in segs if s['c'] == 'cycleway' and s['s'] == '']).intersection(path_u)
path_u = path_u.difference(bike_u)
sand = unary_union([geo(r) for r in load('land') if r['class'] in ('sand', 'shingle')]).intersection(AREA)
beds = lu('garden').difference(unary_union([road_u, path_u, plaza]))
water = unary_union([geo(r) for r in load('water') if geo(r).geom_type.endswith('Polygon')]).intersection(AREA)
LAY = dict(grass=grass.difference(unary_union([road_u, path_u, plaza, paved_lot])), bed=beds, sand=sand, lot=paved_lot, plaza=unary_union([plaza, apron]), path=path_u, bike=bike_u, road=road_u, water=water)
T = 250; ground = {}
for k, g in LAY.items():
    out = []
    for i in range(-4, 5):
        for j in range(-3, 4):
            c = g.intersection(box(i * T, j * T, i * T + T, j * T + T)).simplify(.12)
            ps = [poly(p) for p in polys(c) if p.area > (1.5 if k != 'grass' else 6)]
            if ps: out.append([i, j, ps])
    ground[k] = out
curbs = []
for l in lines(unary_union([road_u, paved_lot]).intersection(AREA.buffer(-1)).boundary):
    if l.length > 4: curbs.append(enc(l.simplify(.15).coords))
pit = []
for r, g in pitches:
    if name(r) == 'Sonny Lubick Field' or g is track or g.area < 90: continue
    q = g.minimum_rotated_rectangle
    pit.append([ring(g.simplify(.3).exterior) if g.geom_type == 'Polygon' else ring(polys(g)[0].exterior), ring(q.exterior), 1 if g.area / q.area > .9 else 0])

# ---------------------------------------------------------------- paint + parked cars
paint = []  # x0,z0,x1,z1 (dm), width (cm), colour 0 white / 1 yellow
def mark(a, b, w, c): paint.extend([round(a[0] * 10), round(a[1] * 10), round(b[0] * 10), round(b[1] * 10), round(w * 100), c])
def polyline(l, w, c, dash=None):
    l = l.simplify(.15)
    if dash:
        d = 0
        while d + dash[0] < l.length: p, q = l.interpolate(d), l.interpolate(d + dash[0]); mark((p.x, p.y), (q.x, q.y), w, c); d += sum(dash)
    else:
        cs = list(l.coords)
        for a, b in zip(cs, cs[1:]): mark(a, b, w, c)
big = [s for s in roadsegs if s['c'] in ('trunk', 'primary', 'secondary', 'tertiary', 'residential')]
deg = {}
for s in big:
    for c in (s['g'].coords[0], s['g'].coords[-1]): deg.setdefault((round(c[0]), round(c[1])), []).append(s)
cross = []
for r, g in INF:
    if r['class'] == 'traffic_signals': cross.append(g.buffer(11))
xwalk = [s['g'] for s in segs if s['s'] == 'crosswalk']
for c, ss in deg.items():
    if len(ss) >= 3: cross.append(Point(c).buffer(max(s['w'] for s in ss) / 2 + 3.5))
cut = unary_union(cross + [x.buffer(3.2) for x in xwalk])
for s in big:
    g = s['g'].intersection(AREA).difference(cut)
    for l in lines(g):
        if l.length < 6: continue
        if s['c'] == 'trunk': polyline(l, .12, 0, (3, 6.5)) if 1 else 0; [polyline(o, .12, 0) for sd in (-1, 1) for o in lines(l.offset_curve(sd * (s['w'] / 2 - .5)))]
        elif s['c'] in ('primary', 'secondary'):
            for sd in (-1, 1):
                for o in lines(l.offset_curve(sd * .13)): polyline(o, .11, 1)
                for o in lines(l.offset_curve(sd * 3.6)): polyline(o, .11, 0, (3, 6.5))
        elif s['c'] == 'tertiary':
            for sd in (-1, 1):
                for o in lines(l.offset_curve(sd * .13)): polyline(o, .11, 1)
                for o in lines(l.offset_curve(sd * 3.4)): polyline(o, .1, 0)
        elif s['n'] and 'Oval' not in s['n']: polyline(l, .11, 1, (2, 5))
main_p = prep(main_u)
for x in xwalk:
    for l in lines(x.intersection(road_u)):
        n = int(l.length / .95)
        for i in range(n):
            p, q = l.interpolate((i + .5) * l.length / n), l.interpolate(min(l.length, (i + .5) * l.length / n + .1))
            ux, uz = q.x - p.x, q.y - p.y; m = math.hypot(ux, uz) or 1; ux, uz = ux / m, uz / m
            mark((p.x - uz * 1.3, p.y + ux * 1.3), (p.x + uz * 1.3, p.y - ux * 1.3), .48, 0)
cars = []; taken = []
lot_p = prep(lot_u.buffer(.4)); main_b = prep(unary_union([s['g'].buffer(s['w'] / 2 - .2) for s in roadsegs]))
for s in roadsegs:
    if s['s'] != 'parking_aisle': continue
    for l in lines(s['g'].intersection(AREA)):
        if l.length < 6: continue
        n = int((l.length - 3) / 2.75)
        for sd in (-1, 1):
            for i in range(n):
                d = 1.5 + (i + .5) * 2.75; p, q = l.interpolate(d), l.interpolate(d + .2)
                ux, uz = (q.x - p.x) / .2, (q.y - p.y) / .2; nx, nz = -uz * sd, ux * sd
                c = (p.x + nx * 5.7, p.y + nz * 5.7); stall = LineString([(p.x + nx * 3.2, p.y + nz * 3.2), (p.x + nx * 8, p.y + nz * 8)]).buffer(1.15, cap_style=2)
                if not lot_p.contains(stall) or main_b.intersects(stall) or foot_u.intersects(stall): continue
                if any(t.distance(Point(c)) < 2.3 for t in taken[-400:]): continue
                taken.append(Point(c))
                for e in (-1, 1): mark((c[0] - nx * 2.5 + ux * 1.37 * e, c[1] - nz * 2.5 + uz * 1.37 * e), (c[0] + nx * 2.5 + ux * 1.37 * e, c[1] + nz * 2.5 + uz * 1.37 * e), .1, 0)
                if random.random() < .5: cars += [round(c[0] * 10), round(c[1] * 10), round(math.atan2(nx, nz) * 100) + (314 if random.random() < .3 else 0)]

# ---------------------------------------------------------------- trees + street furniture
noplant = prep(unary_union([road_u, paved_lot, unary_union(footprints).buffer(1.1), stand_u]))
nopath = prep(unary_union([path_u, plaza, bike_u, water, beds]))
oval = next(s for s in segs if s['n'] == 'Oval Drive')
ov = unary_union([s['g'] for s in segs if s['n'] == 'Oval Drive']).convex_hull
trees = []; treepts = []
for r in load('land'):
    if r['class'] != 'tree': continue
    p = geo(r)
    if not AREA.contains(p) or noplant.contains(p): continue
    lt = dict(r['source_tags'] or []).get('leaf_type'); elm = ov.buffer(16).contains(p)
    t = 0 if elm else 1 if lt == 'needleleaved' or random.random() < .2 else 2 if random.random() < .22 else 0
    sz = random.uniform(1.15, 1.45) if elm else random.uniform(.6, 1.1)
    trees += [round(p.x * 10), round(p.y * 10), t, round(sz * 100)]; treepts.append(p)
real_trees = len(treepts)
tt = STRtree(treepts); homes = [f for f, b in zip(footprints, blds) if b[2] == 'house']; rnd = []
for f in homes:       # source has no yard trees, so neighbourhood ones are plausible filler
    for _ in range(3):
        a = random.random() * 6.28; d = random.uniform(9, 16); p = Point(f.centroid.x + math.cos(a) * d, f.centroid.y + math.sin(a) * d)
        if random.random() < .62 and AREA.contains(p) and not noplant.contains(p) and not nopath.contains(p) and p.distance(treepts[tt.nearest(p)]) > 6 and all(p.distance(q) > 6 for q in rnd[-60:]):
            rnd.append(p); trees += [round(p.x * 10), round(p.y * 10), 0 if random.random() < .7 else 1, round(random.uniform(.7, 1.15) * 100)]
props = {}
NEAR = [s for s in segs if s['c'] != 'rail']; ntree = STRtree([s['g'] for s in NEAR])
for r, g in INF:
    c = r['class']; p = g.centroid
    if c not in ('street_lamp', 'bench', 'bicycle_parking', 'fire_hydrant', 'traffic_signals', 'bus_stop', 'waste_basket', 'post_box', 'bollard', 'artwork', 'fountain') or not AREA.contains(p): continue
    s = NEAR[ntree.nearest(p)]['g']; q = s.interpolate(s.project(p)); ang = math.atan2(q.x - p.x, q.y - p.y)
    if c == 'traffic_signals':
        ang = 0; rd = [b for b in big if b['g'].distance(p) < 1]
        if rd:
            l = rd[0]['g']; d = l.project(p); a, b = l.interpolate(max(0, d - 1)), l.interpolate(min(l.length, d + 1)); ang = math.atan2(b.x - a.x, b.y - a.y); w = rd[0]['w'] / 2 + 1.2
            p = Point(p.x + math.cos(ang) * w, p.y - math.sin(ang) * w)
    if solid.contains(p): continue
    e = [round(p.x * 10), round(p.y * 10), round(ang * 100)]
    if c in ('bus_stop', 'artwork'): e.append(name(r))
    props.setdefault(c, []).append(e)
# evenly spaced lamps along main campus walks that have none mapped (filler)
lp = [Point(a[0] / 10, a[1] / 10) for a in props['street_lamp']]
for s in segs:
    if s['c'] not in ('footway', 'path', 'tertiary', 'residential', 'cycleway') or s['s']: continue
    d = 14
    while d < s['g'].length:
        p, q = s['g'].interpolate(d), s['g'].interpolate(d + .3); ux, uz = (q.x - p.x) / .3, (q.y - p.y) / .3; o = s['w'] / 2 + .9; c = Point(p.x - uz * o, p.y + ux * o)
        if -792 < c.x < 830 and -528 < c.y < 400 and not noplant.contains(c) and not nopath.contains(c) and min(c.distance(x) for x in lp) > 31:
            lp.append(c); props['street_lamp'].append([round(c.x * 10), round(c.y * 10), round(math.atan2(uz, -ux) * 100)])
        d += 16

# ---------------------------------------------------------------- routing graph (also draws the map)
CL = {'trunk': 0, 'primary': 0, 'secondary': 0, 'tertiary': 1, 'residential': 2, 'unclassified': 2, 'service': 3, 'unknown': 3, 'cycleway': 5, 'rail': 6}
nodes, nid, edges, names = [], {}, [], ['']
def node(k, p):
    if k not in nid: nid[k] = len(nodes); nodes.append([round(p.x * 10), round(p.y * 10)])
    return nid[k]
for s in segs:
    g = s['g']; L = g.length; cs = sorted({(round(c['at'], 6), c['connector_id']) for c in s['con']})
    if s['n'] not in names: names.append(s['n'])
    for (a, ia), (b, ib) in zip(cs, cs[1:]):
        if b <= a: continue
        l = substring(g, a * L, b * L).simplify(.25); m = l.interpolate(.5, normalized=True)
        if l.length < .05 or not AREA.contains(m): continue
        edges.append([node(ia, Point(l.coords[0])), node(ib, Point(l.coords[-1])), CL.get(s['c'], 4), names.index(s['n']), enc(l.coords)])
flat = [v for n in nodes for v in n]

# ---------------------------------------------------------------- Front Range skyline from real elevation
tiles = {}
def elev(lat, lon):
    n = 2 ** 10; x = (lon + 180) / 360 * n; y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    k = (int(x), int(y))
    if k not in tiles: a = np.asarray(Image.open(SRC / f'dem_10_{k[0]}_{k[1]}.png').convert('RGB')).astype(float); tiles[k] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
    return tiles[k][min(255, int((y - k[1]) * 256)), min(255, int((x - k[0]) * 256))]
E0 = elev(LAT0, LON0); AZ0, AZ1, NA, NR, R0, R1 = 188, 352, 411, 66, 2600, 64000
hz = np.zeros((NR, NA), '<i2')
for j in range(NR):
    r = R0 * (R1 / R0) ** (j / (NR - 1))
    for i in range(NA):
        az = math.radians(AZ0 + (AZ1 - AZ0) * i / (NA - 1)); dx, dn = r * math.sin(az), r * math.cos(az); st = r * .004
        v = np.mean([elev(LAT0 + (dn + a) / MZ, LON0 + (dx + b) / MX) for a in (-st, st) for b in (-st, st)])
        hz[j, i] = round(v - E0 - r * r / (2 * 7.4e6))
land = lambda la, lo: [round((lo - LON0) * MX, 1), round(-(la - LAT0) * MZ, 1)]
out = dict(lat0=LAT0, lon0=LON0, mx=MX, mz=MZ, bounds=[-990, -722, 1105, 945], buildings=blds, ground=ground, curbs=curbs, pitches=pit,
  track=ring(track.exterior), field=[round(v, 2) for c in list(field_rect.exterior.coords)[:4] for v in c], turf=ring(field.exterior), stadium=dict(rows=rows, blds=sb, walls=stand_rings),
  paint=paint, cars=cars, trees=trees, realTrees=real_trees, props=props, nodes=flat, edges=edges, names=names,
  horizon=dict(az0=AZ0, az1=AZ1, na=NA, nr=NR, r0=R0, r1=R1, h=base64.b64encode(hz.tobytes()).decode()))
p = Path(__file__).resolve().parent.parent / 'data.js'
p.write_text('// Generated by tools/build_data.py. Map data (c) OpenStreetMap contributors (ODbL), Overture Maps Foundation,\n// Microsoft ML Buildings, Esri Community Maps. Terrain: USGS 3DEP / SRTM via AWS Terrain Tiles.\nexport default ' + json.dumps(out, separators=(',', ':'), ensure_ascii=False) + ';\n')
print(p.stat().st_size // 1024, 'KB', len(blds), 'buildings', len(cars) // 3, 'cars', len(trees) // 4, 'trees', real_trees, 'real', len(edges), 'edges', len(rows), 'rows', len(paint) // 6, 'paint', hz.max())
print({k: len(json.dumps(v)) // 1024 for k, v in out.items()})
