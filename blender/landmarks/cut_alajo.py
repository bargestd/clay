"""The Alajo bridge, Accra: Nsawam Road (N6) over Obibini Street and the Accra-Nsawam railway, which run side by side in
a hollow under it: the banks of the hollow, the abutment walls, the deck on its precast girders, the pierced wall pier
between the street and the track, the parapets and the median barrier.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/cut_alajo.py

Kobina, 8 Nov 2026: "the bridge that passes over the Storm drain at Alajo ... is totally broken" (the N6 drawn as walled
ramps crossing each other over the street). The pipeline designs the levels, grades the terrain and writes every
surface here as data (earthworks.py site "alajo" -> blender/sites/cut-alajo.json): this script gives them their
materials and builds the bridge on them, as cut_achimota.py does for the Achimota Overhead.

References, looked at only (Google Street View, Aug 2024 under and beside the bridge, Mar/Apr 2016 on the deck; the
satellite; notes in the session's survey, docs/worklog/interchanges-session.md):
- one deck for both carriageways, about 31 m between its abutment lines and skewed 49 degrees to the street, on precast
  I-girders about 1.1 m deep running along the N6, with a plain grey fascia;
- between the street and the track a long wall pier pierced with tall openings, their top corners chamfered, under a
  cap beam; plain cast abutment walls about 5.5 m high;
- a 0.6 m concrete upstand with a galvanised tube railing on it along both edges, a concrete median barrier;
- the hollow's banks grey crushed rock with grass, the north-west approach on an embankment of the same rock.
Left out: the posters on every wall, the billboards.

Railing posts are instances (EXT_mesh_gpu_instancing). A low-poly version (cut-alajo-low.glb) is drawn on Low and Medium
and is the game's collision for it (the registry's col "low"): the banks, the walls, the deck, the pier as one wall,
plain 1.1 m parapets.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
import cutting as C  # noqa: E402

SLAB, BEAM, CAP = 0.25, 1.1, 1.0
# the pier wall between the street and the track (world metres, the survey's line, about 38 m long at 13 degrees)
PIER = ((182.1, -2320.6), (190.7, -2283.6))
PIER_T = 0.8                       # its thickness
OPEN_W, OPEN_EVERY, CHAMFER = 3.6, 5.4, 0.7   # the openings: width, pitch along the wall, their top corners' chamfer


def FP(frame, s: float, d: float, z: float) -> tuple[float, float, float]:
    """a point in a frame of A.frame_of: s along, d out (to the right of travel), z up"""
    (ox, oy), (tx, ty), (nx, ny) = frame
    return (ox + tx * s + nx * d, oy + ty * s + ny * d, z)


def build(low: bool) -> None:
    A.reset()
    S = A.site("cut-alajo")
    ax, ay = S["anchor"]
    ROCK = A.op("pitch", "#8e8c87", rough=0.97, wear=0.2)            # crushed rock on the banks
    TURF = A.op("turf", "#6b7046", rough=0.97, wear=0.0)
    WALL = A.op("concrete", "#aaa496", rough=0.92, wear=0.75)        # the abutments: cast, stained
    CONC = A.op("concrete", "#b0aa9c", rough=0.9, wear=0.6)
    SOFFIT = A.op("concrete", "#7d7a73", rough=0.95, wear=0.4)
    GIRDER = A.op("concrete", "#9c978c", rough=0.92, wear=0.5)
    PIERC = A.op("concrete", "#a9a294", rough=0.92, wear=0.8)
    STEEL = A.op("metal", "#b4b8ba", rough=0.45, metal=0.75, wear=0.35)
    br = S["bridge"]
    posts = []
    post = None if low else A.template_mesh("alj_post", C.box_tris(-0.03, -0.03, 0.0, 0.03, 0.03, 1.05), STEEL)

    # ------------------------------------------------------------------------------------------ the banks of the hollow
    import bpy
    V = [tuple(p) for p in S["slopes"]["v"]]
    for name, mat in (("rock", ROCK), ("grass", TURF)):
        t = S["slopes"][name]
        tris = []
        for i in range(0, len(t), 3):
            p, q, r = (V[j] for j in t[i:i + 3])
            up = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0
            tris.append((p, q, r) if up else (p, r, q))
        if tris:
            ob = bpy.data.objects.new(f"alj-banks-{name}", A.template_mesh(f"alj_banks_{name}", tris, mat))
            bpy.context.scene.collection.objects.link(ob)

    # ------------------------------------------------------------------------------------------ abutments, wing walls
    w = A.Builder("alj-walls")
    for x0, y0, z0, x1, y1, z1, nx, ny, _ab in S["walls"]:
        C.out(w, [(x0, y0, z0), (x1, y1, z0), (x1, y1, z1), (x0, y0, z1)], WALL, ((x0 + x1) / 2 - nx, (y0 + y1) / 2 - ny, (z0 + z1) / 2))
    w.done()

    # ------------------------------------------------------------------------------------------ the deck and its girders
    d = A.Builder("alj-bridge")
    ring = A.ccw([(p[0], p[1]) for p in br["deck"]])
    zmap = {(p[0], p[1]): p[2] for p in br["deck"]}
    cx, cy = sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
    zc = sum(zmap.values()) / len(zmap)
    depth = SLAB + (BEAM if low else 0.0)
    d.polygon_z(ring, lambda p: zmap[(p[0], p[1])] - 0.03, CONC)
    d.polygon_z(ring, lambda p: zmap[(p[0], p[1])] - 0.03 - depth, SOFFIT, up=False)
    for a, c in zip(ring, ring[1:] + ring[:1]):
        za, zb = zmap[a] - 0.03, zmap[c] - 0.03
        # (the edge: the slab, and on the long sides the outer girder's fascia under it)
        C.out(d, [(a[0], a[1], za - depth - (0.0 if low else 0.3)), (c[0], c[1], zb - depth - (0.0 if low else 0.3)), (c[0], c[1], zb), (a[0], a[1], za)],
              CONC, (cx, cy, zc))
    if not low:
        # precast I-girders along the N6 (the site's beams, every 2.4 m): a bottom flange, a web, under the slab
        for x0, y0, z0, x1, y1, z1 in br["beams"]:
            fr, L = A.frame_of((x0, y0), (x1, y1))
            zt = (z0 + z1) / 2 - 0.03 - SLAB
            d.obox(fr, 0.0, L, -0.1, 0.1, zt - BEAM + 0.2, zt, GIRDER, skip_bottom=False)
            d.obox(fr, 0.0, L, -0.3, 0.3, zt - BEAM, zt - BEAM + 0.22, GIRDER, skip_bottom=False)
    d.done()

    # ------------------------------------------------------------------------------------------ the pier wall
    # (its foot on the hollow's floor, the lowest ground the site has under the deck; its top under the girders)
    pw = A.Builder("alj-pier")
    (px0, py0), (px1, py1) = [(x - ax, y - ay) for x, y in PIER]
    fr, L = A.frame_of((px0, py0), (px1, py1))
    floor = min(p[2] for p in br["piers"]) if br["piers"] else min(p[2] for p in br["deck"]) - 6.6
    top = zc - 0.03 - SLAB - BEAM
    zcap = top - CAP
    pw.obox(fr, -0.4, L + 0.4, -PIER_T / 2 - 0.15, PIER_T / 2 + 0.15, zcap, top, PIERC, skip_bottom=False)
    if low:
        pw.obox(fr, 0.0, L, -PIER_T / 2, PIER_T / 2, floor - 0.3, zcap, PIERC)
    else:
        # the wall between the openings, and over each opening a lintel with its top corners chamfered
        n = max(1, int((L - OPEN_EVERY + OPEN_W) / OPEN_EVERY))
        s0 = (L - (n - 1) * OPEN_EVERY) / 2                  # the openings' middles, centred on the wall
        mids = [s0 + k * OPEN_EVERY for k in range(n)]
        zo = zcap - 0.8                                      # the openings' straight sides end here
        edges = [0.0] + [v for m in mids for v in (m - OPEN_W / 2, m + OPEN_W / 2)] + [L]
        for a, b in zip(edges[0::2], edges[1::2]):           # the wall's solid parts
            if b - a > 0.05:
                pw.obox(fr, a, b, -PIER_T / 2, PIER_T / 2, floor - 0.3, zcap, PIERC)
        for m in mids:                                       # the lintel: a pentagon each face, the chamfers below it
            a, b = m - OPEN_W / 2, m + OPEN_W / 2
            for side in (-1, 1):
                t = side * PIER_T / 2
                pts = [FP(fr, a, t, zo), FP(fr, a + CHAMFER, t, zo + CHAMFER), FP(fr, b - CHAMFER, t, zo + CHAMFER), FP(fr, b, t, zo), FP(fr, b, t, zcap), FP(fr, a, t, zcap)]
                C.out(pw, pts, PIERC, FP(fr, m, -side, (zo + zcap) / 2))
            # the opening's top and its chamfers (the soffit of the lintel)
            for (s_a, z_a), (s_b, z_b) in (((a, zo), (a + CHAMFER, zo + CHAMFER)), ((a + CHAMFER, zo + CHAMFER), (b - CHAMFER, zo + CHAMFER)),
                                           ((b - CHAMFER, zo + CHAMFER), (b, zo))):
                C.out(pw, [FP(fr, s_a, -PIER_T / 2, z_a), FP(fr, s_b, -PIER_T / 2, z_b), FP(fr, s_b, PIER_T / 2, z_b), FP(fr, s_a, PIER_T / 2, z_a)], PIERC,
                      FP(fr, (s_a + s_b) / 2, 0.0, zcap))
    pw.done()

    # ------------------------------------------------------------------------------------------ parapets, the median barrier
    r = A.Builder("alj-rails")
    for line in br["rails"]["outer"]:
        for a, c in zip(line, line[1:]):
            f2, L2 = A.frame_of((a[0], a[1]), (c[0], c[1]))
            zk = (a[2] + c[2]) / 2 - 0.03
            r.obox(f2, 0.0, L2, -0.12, 0.12, zk, zk + (0.6 if not low else 1.1), CONC)
        if not low:
            C.railing(r, posts, post, [(p[0], p[1], p[2] - 0.03 + 0.6) for p in line], STEEL, rails=(0.45, 1.0), every=2.0)
    # the median barrier along the N6's middle (halfway between the carriageways' inner edges): a New Jersey shape
    inner = br["rails"]["inner"]
    if len(inner) == 2:
        mid = [((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2) for p, q in zip(inner[0], inner[1])]
        prof = [(-0.3, 0.0), (-0.3, 0.075), (-0.12, 0.33), (-0.08, 0.82), (0.08, 0.82), (0.12, 0.33), (0.3, 0.075), (0.3, 0.0)]
        for a_, c_ in zip(mid, mid[1:]):
            f2, L2 = A.frame_of((a_[0], a_[1]), (c_[0], c_[1]))
            za, zb = a_[2] - 0.03, c_[2] - 0.03
            for (u0, h0), (u1, h1) in zip(prof, prof[1:]):
                C.out(r, [FP(f2, 0.0, u0, za + h0), FP(f2, L2, u0, zb + h0), FP(f2, L2, u1, zb + h1), FP(f2, 0.0, u1, za + h1)],
                      CONC, FP(f2, L2 / 2, 0.0, za + 0.3))
    r.done()

    if low:
        A.export("cut-alajo-low")
    else:
        A.instances("alj_posts", posts)
        A.export("cut-alajo", gpu_instances=True)


build(low=False)
build(low=True)
