"""The Tetteh Quarshie interchange, Accra: the earthworks of the cloverleaf where the Accra-Tema motorway crosses the N4
(Liberation Road / J.J. Rawlings Avenue): the stone-pitched banks, the motorway's bridge, its abutments and wing walls,
the stairs up the banks.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/cut_tq.py

The land falls from east to west here: the east petals stand some 7 m above the west ones. The N4 runs through at its
own level, cut into the high ground on its east side; the motorway crosses on a bridge, at grade to the east and on
fill to the west; loops and ramps climb between the two (Kobina, 12 Oct 2026: "observe how the space in and around the
clover leaf interchange petals rise and fall and the rock surfacing for some of those parts"). The pipeline designs
those levels, grades the terrain and writes every surface here as data (earthworks.py -> blender/sites/cut-tq.json):
this script gives them their materials and builds the bridge on them.

The terrain's mesh is 7.8 m: it is graded wide and gently round every road, so the roads lie flat on it. The N4's banks
stand closer and steeper than that, so they are part of this model and lie over the terrain: the bank faces, and behind
their tops the ground as it was, out to where the terrain comes back up to it.

References, looked at only (Google Street View, Aug and Sept 2024, along both roads, round all four loops and the
outer ramps; the satellite):
- the banks beside the N4 either side of the bridge, beside the south-east loop and round the abutments are pitched
  with rubble stone set in mortar, brown-grey with paler joints; a block-paved walk runs along their foot;
- the bridge: a beam-and-slab deck on a row of rectangular columns under a crosshead in the N4's median, abutment
  walls and wing walls painted blue (with murals, left out), low concrete upstands with steel guardrails;
- concrete stairs with steel handrails up the east bank beside the bridge, north and south.
Left out: the murals, the direction signs on the bridge's face, the billboards in the petals.

Guardrail and handrail posts are instances (EXT_mesh_gpu_instancing). A low-poly version (cut-tq-low.glb) is drawn on
Low and Medium: the banks, the walls, the deck and its columns, plain upstands.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
import cutting as C  # noqa: E402

SLAB, BEAM, HEAD = 0.35, 1.0, 0.9


def build(low: bool) -> None:
    A.reset()
    A._mats.clear()
    S = A.site("cut-tq")
    ROCK = A.op("pitch", "#8a7a64", rough=0.95, wear=0.15)           # stone pitching
    TURF = A.op("turf", "#626f44", rough=0.97, wear=0.0)             # the grassed ground behind the banks, and low banks
    BLUE = A.op("render", "#3d7db6", rough=0.8, wear=0.55)           # abutments and wing walls: painted blue
    CONC = A.op("concrete", "#b3ac9b", rough=0.9, wear=0.5)
    SOFFIT = A.op("concrete", "#837f76", rough=0.95, wear=0.3)
    PIER = A.op("concrete", "#a8a08d", rough=0.92, wear=0.6)
    STEEL = A.op("metal", "#a9adaf", rough=0.5, metal=0.7, wear=0.3)
    br = S["bridge"]
    posts, hposts = [], []
    post = None if low else A.template_mesh("tq_post", C.box_tris(-0.05, -0.05, 0.0, 0.05, 0.05, 0.8), STEEL)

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
            ob = bpy.data.objects.new(f"tq-banks-{name}", A.template_mesh(f"tq_banks_{name}", tris, mat))
            bpy.context.scene.collection.objects.link(ob)

    # ------------------------------------------------------------------------------------------ abutments, wing walls
    w = A.Builder("tq-walls")
    for x0, y0, z0, x1, y1, z1, nx, ny, _ab in S["walls"]:
        # (nx, ny) points into the cut: the wall faces that way
        C.out(w, [(x0, y0, z0), (x1, y1, z0), (x1, y1, z1), (x0, y0, z1)], BLUE, ((x0 + x1) / 2 - nx, (y0 + y1) / 2 - ny, (z0 + z1) / 2))
    w.done()

    # ------------------------------------------------------------------------------------------ the deck
    d = A.Builder("tq-bridge")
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
        d.obox(fr, -1.6, L + 1.6, -0.65, 0.65, zh - HEAD, zh, PIER, skip_bottom=False)
        for k, p in enumerate(P):
            if low and k % 2:
                continue
            s = math.dist((P[0][0], P[0][1]), (p[0], p[1]))
            d.obox(fr, s - 0.45, s + 0.45, -0.45, 0.45, p[2] - 0.4, zh - HEAD, PIER)
    d.done()

    # ------------------------------------------------------------------------------------------ upstands and guardrails
    r = A.Builder("tq-rails")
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

    # ------------------------------------------------------------------------------------------ stairs up the east bank
    if not low:
        st = A.Builder("tq-stairs")
        hpost = A.template_mesh("tq_hpost", C.box_tris(-0.03, -0.03, 0.0, 0.03, 0.03, 0.95), STEEL)
        for flight in br["stairs"]:                         # points up the bank, a tread apart
            (x0, y0, z0), (x1, y1, z1) = flight[0], flight[-1]
            fr, L = A.frame_of((x0, y0), (x1, y1))
            for a, c in zip(flight, flight[1:]):
                sa, sc = math.dist((x0, y0), (a[0], a[1])), math.dist((x0, y0), (c[0], c[1]))
                st.obox(fr, sa, sc + 0.02, -0.95, 0.95, min(a[2], c[2]) - 0.6, max(a[2], c[2]) + 0.1, CONC)
            (ox, oy), (tx, ty), (nx, ny) = fr
            for side in (-0.9, 0.9):
                C.railing(st, hposts, hpost, [(x0 + nx * side, y0 + ny * side, z0 + 0.15), (x1 + nx * side, y1 + ny * side, z1 + 0.15)], STEEL,
                          rails=(0.5, 0.92), every=1.8)
        st.done()

    if low:
        A.export("cut-tq-low")
    else:
        A.instances("tq_posts", posts)
        A.instances("tq_hposts", hposts)
        A.export("cut-tq", gpu_instances=True)


build(low=False)
build(low=True)
