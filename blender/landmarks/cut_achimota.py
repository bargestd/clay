"""The Achimota Overhead, Accra: the George Walker Bush Highway (N1) over Nsawam Road (N6), with loops in the north-west
and south-east quarters and slip roads in the others: the N6's banks, the bridge, its abutments and wing walls.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/cut_achimota.py

Kobina, 30 Oct 2026: "the overhead at the location shared is flat, not arched as you did but and the road underneath is
lower". The N1 crosses level; the N6 comes down to it from both sides and passes under it in a cut. The pipeline designs
those levels, grades the terrain and writes every surface here as data (earthworks.py site "achimota" ->
blender/sites/cut-achimota.json): this script gives them their materials and builds the bridge on them, as
cut_tq.py does for Tetteh Quarshie.

References, looked at only (Google Street View, Aug and Sept 2024, along both roads and under the deck; the satellite):
- the bridge: two beam decks side by side on a row of columns under crossheads in the N6's median, the columns painted
  (yellow, one pink, murals on some), the crossheads pale concrete; low concrete upstands with steel guardrails;
- the abutment walls at the foot of the banks painted with murals (left out: a pale ground colour), the banks above
  them up to the deck;
- no stairs up the banks.
Left out: the murals, the billboards round the junction.

Guardrail posts are instances (EXT_mesh_gpu_instancing). A low-poly version (cut-achimota-low.glb) is drawn on Low and
Medium: the banks, the walls, the deck and its columns, plain upstands.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
import cutting as C  # noqa: E402

SLAB, BEAM, HEAD_D = 0.35, 1.0, 0.9


def build(low: bool) -> None:
    A.reset()
    A._mats.clear()
    S = A.site("cut-achimota")
    ROCK = A.op("pitch", "#8d877b", rough=0.95, wear=0.2)            # the steep banks by the abutments: stone pitching
    TURF = A.op("turf", "#6b7046", rough=0.97, wear=0.0)             # the grassed ground behind the banks, and low banks
    BLUE = A.op("render", "#cdbf9f", rough=0.85, wear=0.6)           # abutments and wing walls: pale, under the murals
    CONC = A.op("concrete", "#b3ac9b", rough=0.9, wear=0.5)
    SOFFIT = A.op("concrete", "#837f76", rough=0.95, wear=0.3)
    PIER = A.op("render", "#cfb24a", rough=0.85, wear=0.5)           # the columns: painted
    HEAD = A.op("concrete", "#c9c6bd", rough=0.9, wear=0.4)          # the crossheads
    STEEL = A.op("metal", "#a9adaf", rough=0.5, metal=0.7, wear=0.3)
    br = S["bridge"]
    posts = []
    post = None if low else A.template_mesh("ach_post", C.box_tris(-0.05, -0.05, 0.0, 0.05, 0.05, 0.8), STEEL)

    # ------------------------------------------------------------------------------------------ the banks and the ground behind
    # (one mesh a material, vertices shared and smooth: a bank is a continuous surface, and the file stays small)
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
            ob = bpy.data.objects.new(f"ach-banks-{name}", A.template_mesh(f"ach_banks_{name}", tris, mat))
            bpy.context.scene.collection.objects.link(ob)

    # ------------------------------------------------------------------------------------------ abutments, wing walls
    w = A.Builder("ach-walls")
    for x0, y0, z0, x1, y1, z1, nx, ny, _ab in S["walls"]:
        # (nx, ny) points into the cut: the wall faces that way
        C.out(w, [(x0, y0, z0), (x1, y1, z0), (x1, y1, z1), (x0, y0, z1)], BLUE, ((x0 + x1) / 2 - nx, (y0 + y1) / 2 - ny, (z0 + z1) / 2))
    w.done()

    # ------------------------------------------------------------------------------------------ the deck
    d = A.Builder("ach-bridge")
    ring = A.ccw([(p[0], p[1]) for p in br["deck"]])
    zmap = {(p[0], p[1]): p[2] for p in br["deck"]}
    cx, cy = sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)
    zc = sum(zmap.values()) / len(zmap)
    depth = SLAB + (BEAM if low else 0.0)
    d.polygon_z(ring, lambda p: zmap[(p[0], p[1])] - 0.03, CONC)
    d.polygon_z(ring, lambda p: zmap[(p[0], p[1])] - 0.03 - depth, SOFFIT, up=False)
    for a, c in zip(ring, ring[1:] + ring[:1]):
        za, zb = zmap[a] - 0.03, zmap[c] - 0.03
        C.out(d, [(a[0], a[1], za - depth), (c[0], c[1], zb - depth), (c[0], c[1], zb), (a[0], a[1], za)], CONC, (cx, cy, zc))
    if not low:
        for x0, y0, z0, x1, y1, z1 in br["beams"]:
            fr, L = A.frame_of((x0, y0), (x1, y1))
            zt = (z0 + z1) / 2 - 0.03 - SLAB
            d.obox(fr, 0.0, L, -0.3, 0.3, zt - BEAM, zt, SOFFIT, skip_bottom=False)
    # the piers in the median below: columns under a crosshead
    P = br["piers"]
    if len(P) >= 2:
        fr, L = A.frame_of((P[0][0], P[0][1]), (P[-1][0], P[-1][1]))
        zh = min(p[3] for p in P) - 0.03 - SLAB - BEAM
        d.obox(fr, -1.6, L + 1.6, -0.65, 0.65, zh - HEAD_D, zh, HEAD, skip_bottom=False)
        for k, p in enumerate(P):
            if low and k % 2:
                continue
            s = math.dist((P[0][0], P[0][1]), (p[0], p[1]))
            d.obox(fr, s - 0.45, s + 0.45, -0.45, 0.45, p[2] - 0.4, zh - HEAD_D, PIER)
    d.done()

    # ------------------------------------------------------------------------------------------ upstands and guardrails
    r = A.Builder("ach-rails")
    for line in br["rails"]["outer"] + br["rails"]["inner"]:
        for a, c in zip(line, line[1:]):
            fr, L = A.frame_of((a[0], a[1]), (c[0], c[1]))
            zk = (a[2] + c[2]) / 2 - 0.03
            r.obox(fr, 0.0, L, -0.17, 0.17, zk, zk + (0.3 if not low else 0.85), CONC)
        if not low:
            C.railing(r, posts, post, [(p[0], p[1], p[2] + 0.27) for p in line], STEEL, rails=(0.62,), every=3.0)
            for a, c in zip(line, line[1:]):                    # the beam: a band of steel either side of the posts
                for zc_ in (0.5, 0.74):
                    r.face([(a[0], a[1], a[2] + 0.27 + zc_ - 0.1), (c[0], c[1], c[2] + 0.27 + zc_ - 0.1),
                            (c[0], c[1], c[2] + 0.27 + zc_), (a[0], a[1], a[2] + 0.27 + zc_)], STEEL)
    r.done()

    if low:
        A.export("cut-achimota-low")
    else:
        A.instances("ach_posts", posts)
        A.export("cut-achimota", gpu_instances=True)


build(low=False)
build(low=True)
