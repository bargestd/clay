"""The city's telecom masts (Kobina, 19 Dec 2026: "let's place about 50 around the city"): where OpenStreetMap has real
ones (man_made mast, tower or antenna for communication, in the city's two parts), one kept where several stand together,
`N` of them spread over the city with the middle of Accra denser. Each is then stood clear of what the game has there:

  - a flat-roofed building of 9 m or more at OSM's point or within 40 m of it: one of the rooftop kinds in the middle of
    its roof, as most masts in the built-up streets stand (at most ROOFS of them);
  - else the nearest spot within 45 m whose foot and fenced compound are clear of buildings, roads, pavements and walls, by
    0.6 m; with no room for a compound, the mast alone; with no room for that either, the next site of the list.

Its kind goes by OSM's height where it gives one, else by the room there (a splayed tower needs 10 m) and by what its
neighbours are, so no two near ones are the same. The red and white paint is on the tall ones near the airport (the
approach's height limits) and one in three of the other towers. Written to pipeline/cache/masts/sites.json, and with
--write into public/edits/world.json `assets` as rows tel-NN (those there before replaced; the file copied first).

  PYTHONPATH=pipeline pipeline/.venv/bin/python tools/masts/sites.py <osm masts.json> [--write]
"""
import json, math, os, pickle, re, shutil, sys
from pathlib import Path

import numpy as np
import shapely
from shapely import STRtree
from shapely.geometry import LineString, Point, box
from shapely.affinity import rotate
from shapely.ops import polylabel

from accra_pipeline.frame import CHUNKS_PER_PACK, DETAIL, PACK
from accra_pipeline.yardplants import QUANT, read_tanks, read_veg
from accra_pipeline.yards import PACKS, centre, read_buildings, read_container

ROOT = Path(__file__).resolve().parents[2]
N = 52
KINDS = ['tower53', 'lattice43', 'lattice34', 'lattice33', 'ladder28', 'monopole20', 'monopole27', 'bands20', 'lattice19', 'guyed21', 'lattice20', 'roof14', 'tripod12', 'pole10', 'tripod6', 'sled6']
GROUND, ROOF = KINDS[:11], KINDS[11:]
LATTICE = {'tower53', 'lattice43', 'lattice34', 'lattice33', 'lattice20'}
# (the hand-built buildings stand in place of the city's own, as their own models: no mast on or beside one)
HAND = json.loads(re.sub(r',\s*\]$', ']', (lambda s: s[s.index('= [') + 2:s.rindex(']') + 1])((ROOT / 'src/hero/names.gen.ts').read_text())))
js = (ROOT / 'public/textures/masts.bin').read_bytes()
META = {m['name']: m for m in json.loads(js[8:8 + int.from_bytes(js[4:8], 'little')])['masts']}
REG = [(-20000, -10000, 12000, 10000), (10000, -10000, 38000, 24000)]
AIRPORT = (2900, 1300)
SHEET = {'n5028241070', 'n7160832662'}   # (a block the game gives a pitched sheet roof; one narrower than its outline here: beside them)
NUDGE = {'n5219307533': (0.0, 3.5)}   # (off the roof's solar heater)
SKIP = {'n8712487907'}   # (on Kotoka's control tower, a hand-built model)
FLAT, ROOFS = {4, 5, 15, 16, 17}, 14

sites = [s for s in json.load(open(sys.argv[1])) if any(a < s['x'] < c and b < s['y'] < d for a, b, c, d in REG)]
alone = []
for s in sites:
    if all(math.hypot(s['x'] - t['x'], s['y'] - t['y']) > 60 for t in alone): alone.append(s)
# spread: each time the one farthest from those taken, a site out of the middle counting less by its distance from it
far = lambda s: 1 / (1 + (math.hypot(s['x'], s['y']) / 9000) ** 2)
order = [min(alone, key=lambda s: math.hypot(s['x'], s['y']))]
rest = [s for s in alone if s is not order[0]]
gap = {id(s): math.hypot(s['x'] - order[0]['x'], s['y'] - order[0]['y']) for s in rest}
while rest:
    s = max(rest, key=lambda s: gap[id(s)] * far(s)); rest.remove(s); order.append(s)
    for t in rest: gap[id(t)] = min(gap[id(t)], math.hypot(s['x'] - t['x'], s['y'] - t['y']))
print(len(sites), 'in the city,', len(alone), 'apart')

S = ROOT / 'pipeline/cache/stage'
R = 80
zone = STRtree([box(s['x'] - R, s['y'] - R, s['x'] + R, s['y'] + R) for s in alone])
near = lambda gs: [i for i in np.unique(zone.query(gs)[0])]
bl = pickle.load(open(S / 'buildings_t.pkl', 'rb'))['buildings']
xy = np.array([[b['cx'], b['cy']] for b in bl], np.float64)
ok = np.zeros(len(bl), bool)
for s in alone: ok |= (np.abs(xy[:, 0] - s['x']) < 150) & (np.abs(xy[:, 1] - s['y']) < 150)
bl = [bl[i] for i in np.nonzero(ok)[0]]
roads = pickle.load(open(S / 'roads.pkl', 'rb'))
hard = []
def geoms(v):
    """every shapely geometry in a nested value"""
    if isinstance(v, shapely.Geometry): yield v
    elif isinstance(v, dict):
        for w in v.values(): yield from geoms(w)
    elif isinstance(v, (list, tuple)):
        if len(v) > 1 and isinstance(v[0], (list, tuple, np.ndarray)) and len(v[0]) in (2, 3) and np.isscalar(v[0][0]): yield LineString([p[:2] for p in v])
        else:
            for w in v: yield from geoms(w)
    elif isinstance(v, np.ndarray) and v.ndim == 2 and len(v) > 1 and v.shape[1] in (2, 3): yield LineString(v[:, :2])
for c in roads['chunks'].values():
    for k in ('surfaces', 'sidewalks', 'shoulders', 'kerbs', 'drains', 'bridges', 'rails', 'decks', 'medians', 'axes'): hard += list(geoms(c[k]))
w = pickle.load(open(S / 'walls.pkl', 'rb'))
walls = list(geoms(w['walls'])) + list(geoms(w['gates']))
hard = [hard[i] for i in near(hard)]; walls = [walls[i] for i in near(walls)]
print(len(bl), 'buildings,', len(hard), 'road pieces,', len(walls), 'walls near them')
polys = [b['poly'] for b in bl]
# the plants' trunks near them, the trees and gardens the houses' yards may grow (accra_pipeline/yardplants.py g_*) and the
# yards' water tanks: none inside a compound
def trunks():
    out, c = [], np.array([[s['x'], s['y']] for s in alone])
    def put(x, y, r):
        if (np.abs(c - [x, y]).max(1) < R).any(): out.append(Point(x, y).buffer(r, quad_segs=2))
    for pi, pj in sorted({(int((x + a - DETAIL[0]) // PACK), int((y + b - DETAIL[1]) // PACK)) for x, y in c for a in (-R, R) for b in (-R, R)}):
        xy, _ = read_veg(pi, pj)
        for x, y in xy[[(np.abs(c - p).max(1) < R).any() for p in xy]] if len(xy) else []: put(x, y, 0.8)
        B, f = read_buildings(pi, pj), PACKS / f'g_{pi}_{pj}.bin'
        if B is None: continue
        for x, y in read_tanks(pi, pj, B).values(): put(x, y, 1.4)
        if not f.exists(): continue
        _, g = read_container(f); q = g['g_q'].reshape(-1, 2); own = np.repeat(g['g_b'].astype(int), g['g_n'].astype(int))
        for k in np.nonzero(np.isin(g['g_k'] & 7, (0, 4)))[0]:
            a, b = B['ij'][B['chunk'][own[k]]]; ox, oy = centre(pi * CHUNKS_PER_PACK + int(a), pj * CHUNKS_PER_PACK + int(b))
            put(q[k][0] * QUANT + ox, q[k][1] * QUANT + oy, 1.0 if g['g_k'][k] & 7 == 0 else 2.0)
    return out
trees = trunks(); print(len(trees), 'plants and tanks near them')
block = STRtree(polys + hard + walls + trees); btree = STRtree(polys)
free = lambda g: not len(block.query(g, predicate='intersects'))


def spot(s, half, turn):
    """the nearest clear square of half side `half` (and 0.6 m) to the site"""
    for r in np.arange(0, 45.1, 1.5):
        for a in np.arange(0, 2 * math.pi, 1.5 / max(r, 1.5)):
            x, y = s['x'] + r * math.cos(a), s['y'] + r * math.sin(a)
            if free(rotate(box(x - half, y - half, x + half, y + half).buffer(0.6, join_style=2), turn, use_radians=True)): return x, y
    return None


out, used = [], []
def rank(k, x, y):
    """how far its nearest of the same kind is, and how few of it there are"""
    d = min((math.hypot(x - u[1], y - u[2]) for u in used if u[0] == k), default=1e5)
    return (sum(u[0] == k for u in used), -d)
for s in order:
    if len(out) >= N: break
    p = Point(s['x'], s['y']); t = s['tags']
    on = [polys[i] for i in btree.query(p, predicate='intersects')]
    try: H = float(t.get('height', '0').split()[0])
    except ValueError: H = 0
    if H > 60: continue   # (the GBC's 130 m: not one of these)
    if s['id'] in SKIP or any(math.hypot(h['x'] - s['x'], h['y'] - s['y']) < 55 for h in HAND): continue
    air = math.hypot(s['x'] - AIRPORT[0], s['y'] - AIRPORT[1])
    # (the building under the point, or the nearest within 40 m, of a kind whose roof is a flat deck (src/gen/typology.ts
    # FLAT: blocks, mixed, hotels, towers, midrises), nine metres up or more)
    near_b = sorted((b for b in bl if b['typ'] in FLAT and b['height'] >= 9 and not b['min_height'] and not b['roof_shape'] and b['poly'].distance(p) < 40), key=lambda b: b['poly'].distance(p))
    if s['id'] in SHEET: near_b = []
    for b in near_b if sum('roof' in o for o in out) < ROOFS else []:
        q = polylabel(b['poly'], 0.3); ins = b['poly'].boundary.distance(q)
        fit = [k for k in ROOF if META[k]['foot'] + 0.6 < ins]
        if s['id'] in NUDGE: q = Point(q.x + NUDGE[s['id']][0], q.y + NUDGE[s['id']][1])
        if fit:
            k = min(fit, key=lambda k: rank(k, q.x, q.y)); used.append((k, q.x, q.y))
            # (square to the longest wall)
            e = np.array(b['poly'].minimum_rotated_rectangle.exterior.coords); d = e[1:] - e[:-1]; m = d[np.argmax((d ** 2).sum(1))]
            out.append(dict(src=s['id'], kind=k, x=q.x, y=q.y, turn=math.atan2(m[1], m[0]), mean=[float(v) for v in np.array(b['poly'].exterior.coords)[:-1].mean(0)], roof=b['height'] - 0.25, typ=b['typ'])); break
    if out and out[-1]['src'] == s['id']: continue
    cand = sorted(GROUND, key=lambda k: (H > 0 and abs(META[k]['h'] - H) > 12, air < 4000 and META[k]['h'] > 35, rank(k, s['x'], s['y'])))
    # (square to the nearest road piece or wall)
    turn = 0.0
    i = block.query_nearest(p, max_distance=60)
    if len(i):
        g = (polys + hard + walls + trees)[i[0]]; e = np.array(shapely.get_coordinates(g)); d = np.hypot(*(e - [p.x, p.y]).T); j = min(int(d.argmin()), len(e) - 2); v = e[j + 1] - e[j]; turn = math.atan2(v[1], v[0])
    for yard in (True, False):
        for k in cand[:6]:
            q = spot(s, META[k]['yard'] if yard else META[k]['foot'] + 0.3, turn)
            if q: break
        if q: break
    if not q: print('no room', s['id']); continue
    used.append((k, *q))
    out.append(dict(src=s['id'], kind=k, x=q[0], y=q[1], turn=turn, yard=yard, moved=math.hypot(q[0] - s['x'], q[1] - s['y']), air=air))

# (a deck's height is over the ground at the mean of its building's corners (src/gen/buildingsM5.ts), a placement's lift over
# the ground under itself: the difference, read off the game's own terrain, by site)
D = ROOT / 'pipeline/cache/masts/roofdz.json'
DZ = json.load(open(D)) if D.exists() else {}
rows = []
for n, o in enumerate(out):
    m = {}
    k = o['kind']
    if 'roof' not in o:
        if k in LATTICE and (o['air'] < 6000 or n % 3 == 0): m['paint'] = 'bands'
        if not o['yard']: m['yard'] = False
        # (a guy wire outside the fence would cross what is round it)
        if META[k]['guy'] > META[k]['yard'] or not o['yard']: m['guys'] = META[k]['guy'] == 0 or None
    m = {a: v for a, v in m.items() if v is not None}
    if m.get('guys') is True: del m['guys']
    if 'roof' not in o and META[k]['guy']:
        g = META[k]['guy']
        if not free(Point(o['x'], o['y']).buffer(g)): m['guys'] = False
    m['age'] = round(0.12 + 0.11 * ((n * 7) % 6), 2)
    r = dict(id=f'tel-{n + 1:02d}', asset=f'accra/telecom/{k}', x=round(o['x'], 2), y=round(o['y'], 2), dz=0 if 'roof' not in o else round(o['roof'] + DZ.get(o['src'], 0), 2), turn=round(o['turn'], 4), scale=[1, 1, 1], name=f'Telecom mast {n + 1}', mast=m)
    rows.append(r)
json.dump(dict(rows=rows, info=out), open(ROOT / 'pipeline/cache/masts/sites.json', 'w'), indent=1)
from collections import Counter
print(len(rows), Counter(o['kind'] for o in out), 'roofs', sum('roof' in o for o in out), 'no compound', sum(o.get('yard') is False for o in out))
print('moved (m):', sorted(round(o['moved'], 1) for o in out if 'moved' in o))
print('paint', sum(r['mast'].get('paint') == 'bands' for r in rows), 'guys off', sum(r['mast'].get('guys') is False for r in rows))
if '--write' in sys.argv:
    W = ROOT / 'public/edits/world.json'
    txt = W.read_text(); d = json.loads(txt)
    shutil.copy(W, ROOT / 'pipeline/cache/masts/world-before-masts.json')
    d['assets'] = [a for a in d.get('assets', []) if not a['id'].startswith('tel-')] + rows
    # (and a fence round each that stands on the ground: one of the game's own, tools/masts/fences.py)
    sys.path.insert(0, str(Path(__file__).parent)); import fences
    print(fences.lay(d), 'fences')
    t = W.with_suffix('.tmp-masts'); t.write_text(json.dumps(d, indent=1, ensure_ascii=False) + ('\n' if txt.endswith('\n') else ''))
    if W.read_text() != txt: sys.exit('world.json changed meanwhile: run again')
    os.replace(t, W); print('written')
