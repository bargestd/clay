#!/usr/bin/env python3
"""The openings of a design that are really open: between its wheel's spokes, and where a sports seat's belts go through. Traced off its own pictures (the studio's pale wall seen
through them) and written into its file, src/npc/cabins/<id>.json: `wheel.holes`, `seat.holes`, each a line round in parts of its surface (the hub's: -1 to 1 across, 0 to 1 down;
the seat's: 0 to 1 both ways). The kit cuts them (wasm/accra-cabin mesh.rs `pierce`); the sheet is dark there for the light form, which has none.

  pipeline/.venv/bin/python tools/npc/cabinholes.py [H2 S2 ...] [--look=<file.jpg>]
"""
import importlib, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + '/cabins')
import cabinsheet as cs
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

SEATS = {'S2': .62, 'H2': .70}                    # how pale the wall is through a seat's openings
# a place in each opening of a wheel (as they are written: -1 to 1 across, 0 to 1 down), by eye: bright metal and a pale cushion are as pale as the wall
IN = {'H3': [(-.65, .30), (.67, .30), (0, .79)], 'H4': [(0, .76)], 'P1': [(0, .87)], 'S1': [(-.52, .76), (.55, .76)], 'S3': [(0, .77)], 'U1': [(0, .78)], 'U2': [(-.48, .69), (.47, .69), (0, .79)], 'U3': [(0, .77)]}
PALE = {'S1': .82}; DOWN = {'P1', 'U2'}           # (open at the plate's foot too: between two lower spokes)
def ring(m, tol, grow):
    """a patch's outline in pixels: grown by what the sheet darkens round it, its corners thinned to `tol`"""
    rows = []
    for y in range(m.shape[0]):
        d = np.flatnonzero(np.diff(np.r_[0, m[y].astype(int), 0])); rows += [box(a, y, b, y + 1) for a, b in d.reshape(-1, 2)]
    p = unary_union(rows).buffer(2.5).buffer(-5).buffer(2.5); p = max(p.geoms, key=lambda q: q.area) if p.geom_type == 'MultiPolygon' else p
    if p.is_empty: return None
    p = p.buffer(grow, join_style=1).simplify(tol); return list(Polygon(p.exterior).exterior.coords)[:-1]
def patches(pale, inside, least): lab, n = nd.label(pale & inside); return [lab == k for k in range(1, n + 1) if (lab == k).sum() > least]

def wheel(d, m, q):
    C = getattr(m, 'CUTS', None); (x0, y0), (x1, y1) = C['hub'] if C else {'H1': [(135, 510), (410, 642)], 'M1': [(100, 530), (395, 660)]}[d]
    W = 560; H = round(W * (y1 - y0) / (x1 - x0)); a = cs.cut(f'{d}-dash', [(x0, y0), (x1, y1)], W, H); say = lambda p: [[round(2 * x / W - 1, 4), round(y / H, 4)] for x, y in p]
    if d not in IN and d not in ('H2', 'S2'): return [], a
    if d == 'H2': return [say([((x - x0) / (x1 - x0) * W + 1.04 * r / (x1 - x0) * W * np.cos(t), (y - y0) / (y1 - y0) * H + 1.04 * r / (x1 - x0) * W * np.sin(t)) for t in np.arange(8) * np.pi / 4 + .39]) for x, y, r in m.DRILLED], a
    if d == 'S2': return [say([((x - x0) / (x1 - x0) * W, (y - y0) / (y1 - y0) * H) for x, y in p]) for p in (*m.HOLES, [(497 - x, y) for x, y in m.HOLES[0][::-1]])], a
    v, u = np.mgrid[0:H, 0:W]; u, v = 2 * (u + .5) / W - 1, (v + .5) / H; hub = np.array(q['wheel']['hub']); edge = np.interp(v, hub[:, 0], hub[:, 1], left=0, right=0)
    pale = (cs.blur(cs.lum(a), .8) > PALE.get(d, .66)) & (np.ptp(cs.blur(a, .8), -1) < .075); inside = np.abs(u) < edge - .012
    all_ = patches(pale, inside, .004 * W * H); at = lambda s: next((p for p in all_ if p[round(s[1] * H), round((s[0] + 1) / 2 * W)]), None); got = [at(s) for s in IN[d]]
    if any(p is None for p in got): raise SystemExit(f'{d}: no opening at {[s for s, p in zip(IN[d], got) if p is None]}')
    out = [say(ring(p, 1.6, 4.0)) for p in got]
    if d in DOWN: foot = max(y for _, y in out[-1]); out[-1] = [[x, 1.2 if y > foot - .02 else y] for x, y in out[-1]]
    return out, a

def seat(d, m, q):
    W, H = m.SIZES['seat']; a = cs.clean(cs.cut(f'{d}-seats', m.CUTS['seat'], W, H), 6); pale = (cs.blur(cs.lum(a), .8) > SEATS[d]) & (np.ptp(cs.blur(a, .8), -1) < (.10 if d == 'S2' else .14)); v = np.mgrid[0:H, 0:W][0] / H
    r = [p for p in (ring(p, 1.4, 4.5) for p in patches(pale, (v > .06) & (v < .5), .001 * W * H)) if p]; return [[[round(x / W, 4), round(y / H, 4)] for x, y in p] for p in r], a

def main():
    want = [a for a in sys.argv[1:] if not a.startswith('-')] or sorted(f[:-5] for f in os.listdir(cs.NUMBERS) if f.endswith('.json')); look = next((a[7:] for a in sys.argv if a.startswith('--look=')), None); tiles = []
    for d in want:
        f = f'{cs.NUMBERS}{d}.json'; t = open(f).read(); q = json.loads(t); m = importlib.import_module(d)
        for part, made in (('wheel', wheel), *((('seat', seat),) if d in SEATS else ())):
            holes, a = made(d, m, q); print(d, part, len(holes), 'openings', [len(h) for h in holes]); h, w = a.shape[:2]; across = (lambda x: (x + 1) / 2 * w) if part == 'wheel' else (lambda x: x * w)
            im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); dr = ImageDraw.Draw(im); [dr.line([(across(x), y * h) for x, y in (*p, p[0])], fill=(255, 40, 40), width=2) for p in holes]; dr.text((6, 6), f'{d} {part}', fill=(255, 40, 40)); tiles.append(im.resize((420, round(420 * h / w))))
            # (only that part of the file, the rest as it was written)
            i = t.index(f'"{part}"'); i = t.index('{', i) + 1; e = i; n = 1
            while n: n += {'{': 1, '}': -1}.get(t[e], 0); e += 1
            b = t[i:e]; at = b.find('"holes"'); row = f'"holes": {json.dumps(holes)}'
            if at >= 0: k = b.index('[', at); z = k + 1; n = 1; 
            if at >= 0:
                while n: n += {'[': 1, ']': -1}.get(b[z], 0); z += 1
                b = b[:at] + row + b[z:]
            elif holes: b = f' {row},' + b
            t = t[:i] + b + t[e:]; json.loads(t)
        open(f, 'w').write(t)
    if look:
        h = max(i.height for i in tiles); o = Image.new('RGB', (420 * 5, h * -(-len(tiles) // 5))); [o.paste(i, (k % 5 * 420, k // 5 * h)) for k, i in enumerate(tiles)]; o.save(look, quality=88)
if __name__ == '__main__': main()
