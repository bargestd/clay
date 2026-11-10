"""The Caprice culvert, Accra: Nsawam Road (N6) over the Odaw on a five-cell box culvert, flush with the street.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/caprice_culvert.py

Kobina, 8 Nov 2026: "the bridge that passes over the Storm drain at Alajo, carprice [Caprice]. is totally broken". The
N6 crosses the Odaw only here (Alajo's broken bridge is the N6 over Obibini Street and the railway: cut_alajo.py). The
road is level; under it the drain runs through five cells between four wall piers, skewed to the road, under a flat
slab; each face is a plain grey fascia with a low upstand and a galvanised tube railing on it. The road surface is the
packs' (a bare deck: pipeline viaducts.BARE); the drain is the game's storm drain (world.json drains "drain_odaw_22");
this model is what stands between them.

References, looked at only (Google Street View Aug 2024 from both carriageways and from Nsawam Link; the satellite;
docs/hero/interchanges/caprice-notes.md): cells about 4.4 m clear along the face, about 3.3 m over the water, wall piers
0.6-0.8 m with small caps under a flat soffit, a fascia about 1 m deep, a 0.2-0.3 m upstand under a tube railing about
1 m high; the faces parallel to the road, the barrels about 68 degrees to it. Laid on the game's drain (its line and
27 m width), not the surveyed one, so the cells meet the channel's walls.
Left out: the driftwood and plastic piled on every pier, the kiosks on the wall.

A low version (caprice-culvert-low.glb) is drawn on Low and Medium and is the game's collision (col "low"): the slab,
the piers, the fascias, the railings as solid upstands.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
import cutting as C  # noqa: E402

# (world metres; the model's are from the site's anchor)
DRAIN = ((320.9, -2695.5), (284.7, -2715.8))     # the game's drain line under the road (world.json drain_odaw_21/22)
DRAIN_W = 27.0                                  # its width across the top there
ROAD_HEADING = 168.0                            # Nsawam Road at the crossing (degrees from north)
FACES = ((318.6, -2696.4), (285.9, -2715.1))    # a point on each face where the drain line crosses it: east, west
FLOOR, SOFFIT, FASCIA = -4.0, -1.05, 0.0        # the drain's floor, the slab's underside, the road's level (m over the anchor's ground)
PIER_T, CELLS = 0.7, 5


def build(low: bool) -> None:
    A.reset()
    S = A.site("caprice-culvert")
    ax, ay = S["anchor"]
    CONC = A.op("concrete", "#a9a59b", rough=0.92, wear=0.7)
    DARK = A.op("concrete", "#7b7870", rough=0.95, wear=0.5)
    STEEL = A.op("metal", "#b7bbbd", rough=0.45, metal=0.75, wear=0.35)
    L = lambda p: (p[0] - ax, p[1] - ay)
    (d0x, d0y), (d1x, d1y) = L(DRAIN[0]), L(DRAIN[1])
    dl = math.hypot(d1x - d0x, d1y - d0y)
    a = ((d1x - d0x) / dl, (d1y - d0y) / dl)                 # along the drain (south-west)
    n = (-a[1], a[0])                                        # across it
    h = math.radians(ROAD_HEADING)
    r = (math.sin(h), math.cos(h))                           # along the road (south)
    faces = [L(p) for p in FACES]

    def on_face(f, c):
        """the point of face f at `c` metres across the drain from its middle line"""
        fx, fy = faces[f]
        # move along the face (r) until the offset across the drain is c: (f + r t) . n = c
        t = (c - (fx * n[0] + fy * n[1] - (d0x * n[0] + d0y * n[1]))) / (r[0] * n[0] + r[1] * n[1])
        return (fx + r[0] * t, fy + r[1] * t)

    half = DRAIN_W / 2
    cell = (DRAIN_W - (CELLS - 1) * PIER_T) / CELLS
    piers = [-half + cell * k + PIER_T * (k - 1) for k in range(1, CELLS)]   # each pier's near side, across the drain

    b = A.Builder("cap-culvert")
    # the slab's underside over the whole channel between the faces
    corners = [on_face(0, -half), on_face(0, half), on_face(1, half), on_face(1, -half)]
    C.up(b, [(x, y, SOFFIT) for x, y in corners], DARK, down=True)
    # the wall piers along the barrels, each with a small cap under the soffit
    for c0 in piers:
        q = [on_face(0, c0), on_face(0, c0 + PIER_T), on_face(1, c0 + PIER_T), on_face(1, c0)]
        mid = (sum(p[0] for p in q) / 4, sum(p[1] for p in q) / 4)
        for i in range(4):
            p0, p1 = q[i], q[(i + 1) % 4]
            C.out(b, [(p0[0], p0[1], FLOOR - 0.3), (p1[0], p1[1], FLOOR - 0.3), (p1[0], p1[1], SOFFIT), (p0[0], p0[1], SOFFIT)], CONC,
                  (mid[0], mid[1], (FLOOR + SOFFIT) / 2))
        if not low:                                          # the cap: a little wider, 0.3 m deep
            qc = [on_face(0, c0 - 0.15), on_face(0, c0 + PIER_T + 0.15), on_face(1, c0 + PIER_T + 0.15), on_face(1, c0 - 0.15)]
            for i in range(4):
                p0, p1 = qc[i], qc[(i + 1) % 4]
                C.out(b, [(p0[0], p0[1], SOFFIT - 0.3), (p1[0], p1[1], SOFFIT - 0.3), (p1[0], p1[1], SOFFIT), (p0[0], p0[1], SOFFIT)], CONC,
                      (mid[0], mid[1], SOFFIT - 0.15))
            C.up(b, [(p[0], p[1], SOFFIT - 0.3) for p in qc], CONC, down=True)
    # each face: the fascia from the soffit to the road across the channel and a metre past it, the upstand and railing
    posts = []
    post = None if low else A.template_mesh("cap_post", C.box_tris(-0.03, -0.03, 0.0, 0.03, 0.03, 1.0), STEEL)
    for f, out_sign in ((0, 1.0), (1, -1.0)):
        e0, e1 = on_face(f, -half - 1.5), on_face(f, half + 1.5)
        # (outwards from the road: the east face looks east-ish, along -a; the west face along +a)
        o = (-a[0] * out_sign, -a[1] * out_sign)
        inside = ((e0[0] + e1[0]) / 2 - o[0], (e0[1] + e1[1]) / 2 - o[1], -0.5)
        C.out(b, [(e0[0], e0[1], SOFFIT - 0.05), (e1[0], e1[1], SOFFIT - 0.05), (e1[0], e1[1], FASCIA), (e0[0], e0[1], FASCIA)], CONC, inside)
        # the upstand: 0.25 m thick, 0.25 high (low: a solid 1.1 m wall, the railing's height, for the collision)
        up_h = 0.25 if not low else 1.1
        fr, ln = A.frame_of(e0, e1)
        side = 1.0 if (fr[2][0] * o[0] + fr[2][1] * o[1]) > 0 else -1.0     # the frame's normal: outwards or not
        b.obox(fr, 0.0, ln, *(sorted((0.0, side * 0.25))), FASCIA, FASCIA + up_h, CONC)
        if not low:
            pts = [(e0[0] + (e1[0] - e0[0]) * k / 12, e0[1] + (e1[1] - e0[1]) * k / 12) for k in range(13)]
            C.railing(b, posts, post, [(x + fr[2][0] * side * 0.12, y + fr[2][1] * side * 0.12, FASCIA + up_h) for x, y in pts], STEEL,
                      rails=(0.45, 0.95), every=2.0)
    b.done()

    if low:
        A.export("caprice-culvert-low")
    else:
        A.instances("cap_posts", posts)
        A.export("caprice-culvert", gpu_instances=True)


build(low=False)
build(low=True)
