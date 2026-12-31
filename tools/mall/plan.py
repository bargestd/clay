# The mall's rooms, once: the traced units (docs/research/accra-mall) set into walkways, a hall and a court, and every wall told what is behind it.
#   uv run --no-project --with shapely --with matplotlib python tools/mall/plan.py [picture.png]   -> src/mall/plan.json
# Metres from the site's anchor, x east, y north. The level of a point is wasm/accra-mall's floor(); nothing here is a height.
import json, re, sys, math, os
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union, nearest_points
from shapely import set_precision
R = 'docs/research/accra-mall/'
U = json.loads(re.search(r'=(.*);', open(R+'page/units.js').read(), re.S)[1])
site = json.load(open('blender/sites/accra-mall.json')); ring = next(f for f in site['features'] if f['id'] == 'r8418096')['rings'][0]
OUT, COURT = Polygon(ring['outer']), Polygon(ring['holes'][0])
def big(g):
    return max(getattr(g, 'geoms', [g]), key=lambda x: x.area)
def tidy(p, t=.35):
    return set_precision(big(p.buffer(0).simplify(t)), .01)
units = {}
for u in U:
    if u['floor'] == 'ground' and u['shapes']: units[u['id']] = tidy(big(unary_union([Polygon(s).buffer(0) for s in u['shapes']])))
# ---- the building round them (blender/landmarks/accra_mall.py): no room past its walls, and the ways out where its own doors are
IN = OUT.buffer(-.35, join_style=2)
def tower(cx, cy, facing):
    o = (math.sin(math.radians(facing)), math.cos(math.radians(facing))); c = (cx-5178.9, cy-1337.8)
    return lambda u, v: (c[0]+o[1]*u+o[0]*v, c[1]-o[0]*u+o[1]*v)
T1, T2, GLASS = tower(5182, 1421, 305), tower(5107, 1319, 280), 3.5         # (u along the front, v out; its glass is at 3.6)
quad = lambda T, u0, u1, v0, v1: Polygon([T(u0, v0), T(u1, v0), T(u1, v1), T(u0, v1)])
F0, F1 = (-34.42, 40.33), (-44.22, 27.77); FL = math.dist(F0, F1)             # the louvred entrance's wall, its two door bays between its piers
def f5(t, d):
    dx, dy = (F1[0]-F0[0])/FL, (F1[1]-F0[1])/FL; return (F0[0]+dx*t+dy*d, F0[1]+dy*t-dx*d)
BAYS = [(2.6, 7.4), (8.5, 13.35)]
porch = quad(T1, -4.4, 4.4, -3, GLASS)
units = {k: tidy(big(p.intersection(IN).difference(porch.buffer(.12, join_style=2)))) for k, p in units.items()}
ids = list(units)
for i, a in enumerate(ids):                       # no unit over another
    for b in ids[:i]:
        if units[a].intersects(units[b]): units[a] = tidy(units[a].difference(units[b].buffer(.06, join_style=2)), .05)
allu = unary_union(list(units.values()))
HALL = Polygon([(-3, -9), (18, 10), (33, -3.5), (39.5, -9.5), (27, -13.5), (13.5, -26.5), (5, -19), (2, -14)])
env = allu.union(COURT).union(HALL.buffer(1)).buffer(7, join_style=2).buffer(-7, join_style=2)
walk = big(env.difference(allu.buffer(.03, join_style=2)).buffer(-.85, join_style=2).buffer(.85, join_style=2).difference(allu.buffer(.02, join_style=2)))
# (out to the towers' glass: tower 1's porch; tower 2's, which stands half outside the west wall, and the lobby behind it)
wing = Polygon([T2(-14, -1), T2(-14, 9), T2(4.4, 9), (-70.3, -18.7), (-69.5, -19.15), (-68.25, -21.7), (-69.6, -30.2)]).intersection(IN)
wing = wing.union(quad(T2, -4.4, 4.4, -2.1, GLASS).difference(Polygon([(-69.42, -19.06), (-66.31, -6.5), (-60, -6), (-60, -20)]))).difference(quad(T2, -4.4, 9, GLASS, 12))
way3 = Polygon([f5(2.45, -.14), f5(15.2, -.14), f5(15.2, -3), f5(2.45, -3)])
walk = unary_union([walk, porch, wing, way3]).buffer(.05, join_style=2).buffer(-.05, join_style=2).difference(allu.buffer(.02, join_style=2))
walk = big(walk.buffer(-.2, join_style=2).buffer(.2, join_style=2).difference(allu.buffer(.02, join_style=2)))
walk = walk.difference(Polygon([f5(-3, -.14), f5(FL+3, -.14), f5(FL+3, 9), f5(-3, 9)]))
walk = set_precision(big(walk.simplify(.05)), .01)
# the ways out: tower 1's gate, tower 2's, the louvred one; every other end of a walkway is a wall
GATES = [(T1(-4.4, GLASS), T1(4.4, GLASS)), (T2(-4.4, GLASS), T2(4.4, GLASS))]+[(f5(a, -.14), f5(b, -.14)) for a, b in BAYS]
def gate_of(m, l):
    return any(LineString(g).distance(Point(m)) < .12 for g in GATES)
ring_of = lambda p: [tuple(c) for c in p.exterior.coords][:-1]
def ccw(r):
    return r if sum(a[0]*b[1]-b[0]*a[1] for a, b in zip(r, r[1:]+r[:1])) > 0 else r[::-1]
def room_in_front(a, b, p):
    """how far it is, out from the middle of an edge, across the walkway"""
    mx, my, dx, dy = (a[0]+b[0])/2, (a[1]+b[1])/2, b[0]-a[0], b[1]-a[1]; l = math.hypot(dx, dy); nx, ny = dy/l, -dx/l
    if not walk.contains(Point(mx+nx*.6, my+ny*.6)): return 0
    q = LineString([(mx+nx*.3, my+ny*.3), (mx+nx*30, my+ny*30)]).intersection(walk)
    return min((g.length for g in getattr(q, 'geoms', [q]) if g.distance(Point(mx+nx*.3, my+ny*.3)) < .5), default=0)
out = []
for k, p in units.items():
    r = ccw(ring_of(p)); n = len(r); front = [room_in_front(r[i], r[(i+1) % n], p) for i in range(n)]; L = [math.dist(r[i], r[(i+1) % n]) for i in range(n)]
    walkside = [i for i in range(n) if front[i] > 0 and L[i] > .8]
    glass = [i for i in walkside if front[i] >= 4.2 and L[i] > 1.6]
    if not glass and walkside: glass = [max(walkside, key=lambda i: L[i]*min(front[i], 4))]
    kinds = [2 if i in glass else 3 if front[i] > 0 else 0 for i in range(n)]
    door = max(glass, key=lambda i: min(L[i], 14)*min(front[i], 9)) if glass else -1
    if k == '71':                                 # its own terrace, outside
        door = min(range(n), key=lambda i: math.dist(((r[i][0]+r[(i+1) % n][0])/2, (r[i][1]+r[(i+1) % n][1])/2), (-99, -38))); kinds[door] = 2
    if door < 0: print('no front', k)
    u = next(x for x in U if x['id'] == k)
    out.append(dict(id=k, ring=[c for q in r for c in q], edges=kinds, door=door, tris=None, area=round(p.area)))
# ---- upstairs: the burger place on the gallery and the cinema's lobby, set out in the cinema block's own axes (wasm/accra-mall cinema.rs)
W = math.sqrt(.5); tv = lambda t, v: (round((t-v)*W, 3), round((t+v)*W, 3))
for k, r, front in (('140', [(11.4, -26.8), (11.4, -33.6), (19.05, -33.6), (19.05, -26.8)], 3), ('FF', [(-31.2, -27), (-31.2, -33.7), (11.25, -33.7), (11.25, -27.4), (-11.2, -27), (-11.2, -20.6), (-27, -20.6), (-27, -27)], -1)):
    r = [tv(*q) for q in r]; units[k] = Polygon(r); out.append(dict(id=k, ring=[c for q in r for c in q], edges=[2 if i == front else 0 for i in range(len(r))], door=max(front, 0), tris=None, area=round(units[k].area), up=True))
import shapely
def tris(p):
    return [round(c, 2) for t in shapely.constrained_delaunay_triangles(p).geoms for q in ccw(ring_of(t)) for c in q]
for o in out: o['tris'] = tris(units[o['id']])
# (the floor runs on under the shops' frames: cut clear of them it left a slit of 3 cm along every front, and the ground outside showed in it; no more than 15 mm past their line)
laid = walk.union(walk.buffer(.08, join_style=2).intersection(allu.buffer(.04, join_style=2)).difference(allu.buffer(-.015, join_style=2)))
regions = [laid.intersection(COURT), laid.intersection(HALL.buffer(1)).difference(COURT), laid.difference(HALL.buffer(1)).difference(COURT)]
floors = [[c for g in getattr(set_precision(r, .01), 'geoms', [r]) if g.geom_type == 'Polygon' and g.area > .01 for c in tris(g)] for r in regions]
# the walkway's own walls: its border where no shop is
walls, gates = [], []
border = [ring_of(walk)]+[[tuple(c) for c in h.coords][:-1] for h in walk.interiors]
for r in border:
    for a, b in zip(r, r[1:]+r[:1]):
        l = math.dist(a, b)
        if l < .05: continue
        # (a door bay's stretch of its wall is the bay's own length)
        cut = sorted({0., l, *(t for g in GATES[2:] for q in g if LineString([a, b]).distance(Point(q)) < .12 for t in [LineString([a, b]).project(Point(q))])})
        if len(cut) > 2:
            for s, e in zip(cut, cut[1:]):
                if e-s < .05: continue
                q = [round(a[k]+(b[k]-a[k])*t/l, 2) for t in (s, e) for k in (0, 1)]; m = ((q[0]+q[2])/2, (q[1]+q[3])/2)
                if allu.distance(Point(m)) > .12: (gates if gate_of(m, e-s) else walls).append(q)
            continue
        n = max(1, int(l/.05)); on = []
        for i in range(n):
            t = (i+.5)/n; on.append(allu.distance(Point(a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t)) > .12)
        i = 0
        while i < n:
            j = i
            while j < n and on[j] == on[i]: j += 1
            if on[i]:
                q = [round(a[0]+(b[0]-a[0])*i/n, 2), round(a[1]+(b[1]-a[1])*i/n, 2), round(a[0]+(b[0]-a[0])*j/n, 2), round(a[1]+(b[1]-a[1])*j/n, 2)]
                m = ((q[0]+q[2])/2, (q[1]+q[3])/2); g = gate_of(m, l) and math.dist(q[:2], q[2:]) > 2
                (gates if g else walls).append(q)
            i = j
# (each wall with the walkway on its left)
def left(q):
    mx, my, dx, dy = (q[0]+q[2])/2, (q[1]+q[3])/2, q[2]-q[0], q[3]-q[1]; l = math.hypot(dx, dy) or 1
    return q if walk.distance(Point(mx-dy/l*.2, my+dx/l*.2)) <= walk.distance(Point(mx+dy/l*.2, my-dx/l*.2)) else [q[2], q[3], q[0], q[1]]
# (the slits between one shop and the next, closed where the walkway sees into them)
def deep(a, b):
    """a shop's own front, not a slit: the shop is there behind most of it"""
    l = math.dist(a, b); nx, ny = (b[1]-a[1])/l*.12, -(b[0]-a[0])/l*.12; hit = 0
    for t in (.1, .3, .5, .7, .9):
        x, y = a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t; hit += allu.contains(Point(x+nx, y+ny)) or allu.contains(Point(x-nx, y-ny))
    return hit > 2
slits = allu.buffer(.7, join_style=2).buffer(-.7, join_style=2).difference(allu.buffer(.004, join_style=2)).difference(walk)
for g in getattr(slits, 'geoms', [slits]):
    if g.geom_type != 'Polygon' or g.area < 2e-4: continue
    r = ring_of(g)
    for a, b in zip(r, r[1:]+r[:1]):
        m = Point((a[0]+b[0])/2, (a[1]+b[1])/2)
        if .02 < math.dist(a, b) and m.distance(walk) < .4 and m.distance(allu) < 1 and not deep(a, b): walls.append([round(c, 3) for c in (*a, *b)])
# (a wall's free end carried on to the shop it stops short of: the sky stood in the gap, 30 Dec 2026)
edge = allu.boundary; joins = []
for k, q in enumerate(walls):
    for x, y in (q[:2], q[2:]):
        e = Point(x, y); d = edge.distance(e)
        if d < .015 or d > .7 or any(Point(g[i], g[i+1]).distance(e) < .1 for g in gates for i in (0, 2)): continue
        if any(LineString([w[:2], w[2:]]).distance(e) < .015 for j, w in enumerate(walls) if j != k): continue
        t = nearest_points(edge, e)[0]; joins.append([round(c, 3) for c in (x, y, t.x, t.y)])
walls += joins; print(len(joins), 'walls carried on to a shop')
walls, gates = [left(q) for q in walls], [left(q) for q in gates]
# the lamps' lines down the walkways, two rows of downlights each
LINES = [((4, 79), (44, 17.5)), ((42, 13), (35, 2)), ((8, -23.5), (-9, -38)), ((-14, -37.5), (-68, -26.5)), ((17, 90), (45, 46.5)), ((-36, -10), (-55, -14)), ((-14, 62), (-24, 40)), ((32, 58), (37, 50)), (f5(8, -3), f5(8, -9))]
lamps = []
for a, b in LINES:
    l = math.dist(a, b); n = max(1, round(l/4.8)); w = 1.5 if l > 24 else 0
    for i in range(n):
        t = (i+.5)/n; x, y = a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t
        for s in ((-1, 1) if w else (0,)):
            q = (x-(b[1]-a[1])/l*w*s, y+(b[0]-a[0])/l*w*s)
            if walk.buffer(-.4).contains(Point(q)): lamps.append([round(q[0], 2), round(q[1], 2)])
# (and wherever the walkways are left without one)
x0, y0, x1, y1 = walk.bounds; roof = walk.difference(COURT.buffer(1.2)).difference(HALL.buffer(1.5)).buffer(-1.1)
for i in range(int((x1-x0)/1.6)):
    for j in range(int((y1-y0)/1.6)):
        x, y = x0+i*1.6, y0+j*1.6
        if roof.contains(Point(x, y)) and all(math.dist((x, y), q) > 4.6 for q in lamps): lamps.append([round(x, 2), round(y, 2)])
over = set_precision(walk.difference(HALL.buffer(1, join_style=2)).buffer(.5, join_style=2).difference(COURT).difference(HALL.buffer(.98, join_style=2)), .01)
json.dump(dict(tops=[c for g in getattr(over, 'geoms', [over]) if g.geom_type == 'Polygon' for c in tris(g)], hallTop=tris(HALL.buffer(1, join_style=2)), units=out, court=floors[0], hall=floors[1], ways=floors[2], courtRing=[round(c, 2) for q in ccw([tuple(c) for c in COURT.exterior.coords][:-1]) for c in q], hallRing=[round(c, 2) for q in ccw(ring_of(HALL.buffer(1, join_style=2))) for c in q], walls=walls, gates=gates, lamps=lamps), open('src/mall/plan.json', 'w'), separators=(',', ':'))
# the ground is open under all of it (the terrain stands over its lower floors): triangles, for tools/hero/landmark_registry.py `pit`
pit = unary_union([walk, COURT, *(p for k, p in units.items())]).buffer(1.2, join_style=2).buffer(-.9, join_style=2).intersection(unary_union([OUT.buffer(-.08, join_style=2), walk.buffer(.05)]))
pit = Polygon(set_precision(big(pit.simplify(.05)), .01).exterior)
json.dump(tris(pit), open('blender/sites/accra-mall-pit.json', 'w'))
# (and what of the building's shell stands in the mall's own rooms goes with its doors: blender/landmarks/accra_mall.py `rooms`; the outside
# windows, 0.25 m in, stay: the shops' own back walls stand behind them)
rooms = unary_union([pit, walk, COURT, *(p for k, p in units.items())]).buffer(.3, join_style=2).buffer(-.28, join_style=2).intersection(unary_union([OUT.buffer(-.3, join_style=2), walk.buffer(.02, join_style=2)]))
json.dump(dict(rooms=tris(big(rooms)), hall=tris(HALL.buffer(1.05, join_style=2)), over=[round(c, 2) for q in ring_of(HALL.buffer(1.2, join_style=2)) for c in q]), open('blender/sites/accra-mall-rooms.json', 'w'))
N = {u['id']: u for u in U}
# (how each front is made is set by hand in shops.json, and kept)
old = {s['id']: s.get('front') for s in json.load(open('src/mall/shops.json'))}; old.setdefault('140', 'opened black none c lit panel'); old.setdefault('FF', 'opened black none c none plaster')
json.dump([{k: N[o['id']][k] for k in ('id', 'name', 'slogan', 'trade', 'bg', 'fg', 'accent', 'face', 'mark')} | {'front': old[o['id']]} for o in out], open('src/mall/shops.json', 'w'), ensure_ascii=False, indent=0)
print(len(out), 'shops', len(walls), 'walls', len(gates), 'gates', [round(math.dist(g[:2], g[2:]), 1) for g in gates], len(lamps), 'lamps', os.path.getsize('src/mall/plan.json'), 'bytes')
if len(sys.argv) > 1:
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    f, x = plt.subplots(figsize=(16, 16)); C = {0: '#bbb', 2: '#0a7', 3: '#c60'}
    for g, c in zip(regions, ('#cfe8ff', '#ffe9b0', '#eee')):
        for p in getattr(g, 'geoms', [g]):
            if p.geom_type == 'Polygon': x.fill(*p.exterior.xy, color=c)
    for o in out:
        r = o['ring']; n = len(r)//2; x.fill(r[::2], r[1::2], color='w')
        for i in range(n):
            j = (i+1) % n; x.plot([r[2*i], r[2*j]], [r[2*i+1], r[2*j+1]], color=C[o['edges'][i]], lw=2.5 if o['edges'][i] else 1)
        if o['door'] >= 0: i = o['door']; j = (i+1) % n; x.plot((r[2*i]+r[2*j])/2, (r[2*i+1]+r[2*j+1])/2, 'ko', ms=5)
        q = units[o['id']].representative_point(); x.text(q.x, q.y, o['id'], fontsize=7, ha='center')
    for q in walls: x.plot(q[::2], q[1::2], 'r-', lw=3)
    for q in gates: x.plot(q[::2], q[1::2], 'b-', lw=5)
    x.plot(*zip(*lamps), 'y*', mec='k', ms=7); x.set_aspect('equal'); x.set_xlim(-122, 92); x.set_ylim(-92, 128); f.tight_layout(); f.savefig(sys.argv[1], dpi=75)
