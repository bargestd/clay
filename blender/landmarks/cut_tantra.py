"""The Tantra Hills roundabout on the N6 (the Achimota-Ofankor road), Accra: the cutting the highway runs in, its
retaining walls and railings, the two slabs that carry the roundabout over it, and the islands.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/cut_tantra.py

The roundabout, the one-way service roads beside the highway and the land round them are one level; only the N6's two
lanes each way were dug down, about 6 m, between vertical walls (Kobina, 29 Oct 2026: "the tantra hills
cutting-under-roundabout like Dimples"). The plan and the levels come from the pipeline (cuts.py SITES["tantra"] ->
blender/sites/cut-tantra.json), which also grades the terrain and lays the roads; this is everything built on that.

References, looked at only (Google Street View, Oct 2024; the satellite for the plan):
- the walls: plain cast concrete, beige-grey and streaked, their tops level; a low upstand on each with a steel railing
  (posts and two rails), the service road behind it at the land's level;
- the bridges: two flat slabs with a deep edge beam, edges square to the highway, each on the two walls and a wall
  pier in the median (the median's concrete barrier and twin-arm lights run on under them); open to the sky between
  them over the ring's middle;
- a steel railing on a low upstand along each slab's edges.
Left out: the billboards on the wall tops, the gantry signs, the stains and graffiti.

Railing posts are instances (EXT_mesh_gpu_instancing). A low-poly version (cut-tantra-low.glb) is drawn on Low and
Medium: the same walls, slabs and pier with plain parapets, so the roundabout is carried at every quality.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
import cutting as C  # noqa: E402

ROAD_Y = 0.05           # road surfaces lie this far above the ground (src/gen/roadKinds.ts)
SLAB = 1.2              # the slabs' depth at the edge beam


def deck_extent(S: C.Site, ring, hw: float, tw: float) -> tuple[float, float]:
    """The slabs' inner and outer edges, metres from the ring's middle along the highway: from a walkway's width inside
    where the ring's inner kerb crosses the walls to a walkway's width outside its outer kerb (0 inside: one lid)."""
    r = sum(math.hypot(*S.st(x, y)) for x, y in ring) / len(ring)
    inner = (r - hw) ** 2 - (tw + 0.5) ** 2
    s_in = math.sqrt(inner) - 1.5 if inner > 0 else 0.0
    return (max(0.0, s_in if s_in > 3.0 else 0.0), r + hw + 2.5)


def build(low: bool) -> None:
    A.reset()
    A._mats.clear()
    S = C.Site("cut-tantra")
    WALL = A.op("concrete", "#b4aa95", rough=0.92, wear=0.7)         # the retaining walls: cast concrete, streaked
    TOP = A.op("concrete", "#b2ab9a", rough=0.92, wear=0.4)
    PARAPET = A.op("concrete", "#bab09a", rough=0.9, wear=0.6)
    DECKC = A.op("concrete", "#b9b2a1", rough=0.9, wear=0.45)        # the slabs
    SOFFIT = A.op("concrete", "#837f76", rough=0.95, wear=0.3)
    PIER = A.op("concrete", "#aea591", rough=0.92, wear=0.6)
    STEEL = A.op("metal", "#a9adaf", rough=0.5, metal=0.7, wear=0.3)
    GRASS = A.op("render", "#5f6b3b", rough=0.97, wear=0.0)
    KERB = A.op("concrete", "#b9b5aa", rough=0.9, wear=0.4)

    tw = S.tw[1]                                    # the walls' offset from the centre line
    zr = S.z(0.0)                                   # the ring's level
    slip = float(S.d["slip"])                       # wall face to the service road's edge
    ring = S.ring_line()
    hw = S.ring_width() / 2
    kerb_out = C.resample_loop(C.offset_loop(ring, hw), 2.0)
    kerb_in = C.resample_loop(C.offset_loop(ring, -hw), 2.0)
    DECK = deck_extent(S, ring, hw, tw)
    under_slab = lambda s: DECK[0] - 1.0 < abs(s) < DECK[1] + 1.0

    posts = []
    post = None if low else A.template_mesh("cutt_post", C.box_tris(-0.04, -0.04, 0.0, 0.04, 0.04, 1.0), STEEL)

    def railing(b, pts, rails=(0.4, 0.8), every=2.0):
        if not low:
            C.railing(b, posts, post, pts, STEEL, rails=rails, every=every)

    # ------------------------------------------------------------------------------------------ the walls
    w = A.Builder("cut-walls")
    C.walls(w, S, WALL, TOP, back=slip, bare=under_slab)
    w.done()

    # ------------------------------------------------------------------------------------------ railings on the walls
    # an upstand and a steel railing along each wall top, out to the slabs and between them (the islands' edge)
    r = A.Builder("cut-railings")
    upstand = [(0.05, 0.0), (0.05, 0.3), (0.4, 0.3), (0.4, 0.0)]
    solid = [(0.05, 0.0), (0.05, 0.95), (0.35, 0.95), (0.35, 0.0)]
    stretches = [(S.s_from + 6.0, -DECK[1] - 0.2), (DECK[1] + 0.2, S.s_to - 6.0)]
    if DECK[0] > 0:
        stretches.append((-DECK[0] + 0.2, DECK[0] - 0.2))
    for sgn in (1, -1):
        for a0, a1 in stretches:
            if a1 - a0 < 2.0:
                continue
            st = C.frange(a0, a1, 8.0)
            C.sweep_st(r, S, st, lambda s, sgn=sgn: sgn * tw, solid if low else upstand, PARAPET, lambda s: S.level(s) + 0.07)
            railing(r, [S.P(s, sgn * (tw + 0.22), S.level(s) + 0.37) for s in st])
    r.done()

    # ------------------------------------------------------------------------------------------ the bridges
    d = A.Builder("cut-bridges")
    span = tw + 0.45                                  # the slabs bear on the walls
    slabs = [(1, DECK[0], DECK[1]), (-1, DECK[0], DECK[1])] if DECK[0] > 0 else [(1, -DECK[1], DECK[1])]
    for e, a_in, a_out in slabs:
        s_in, s_out = e * a_in, e * a_out
        z_top, z_bot = zr - 0.03, zr - 0.03 - SLAB
        c = [S.P(s_in, -span, 0), S.P(s_out, -span, 0), S.P(s_out, span, 0), S.P(s_in, span, 0)]
        top = [(p[0], p[1], z_top) for p in c]
        bot = [(p[0], p[1], z_bot) for p in c]
        mid = S.P((s_in + s_out) / 2, 0.0, (z_top + z_bot) / 2)
        C.up(d, top, DECKC)
        C.up(d, bot, SOFFIT, down=True)
        C.out(d, [bot[0], bot[3], top[3], top[0]], DECKC, mid)       # the edge beams, square to the highway
        C.out(d, [bot[2], bot[1], top[1], top[2]], DECKC, mid)
        # the walkways: raised concrete either side of the ring's carriageway, out to the slab's edges
        z_walk = zr + ROAD_Y + 0.16
        for line, s_edge in ((kerb_out, s_out), (kerb_in, s_in)):
            if abs(s_edge) < 0.5:
                continue                              # (one lid: the inner kerb is not on it)
            pts = []
            for x, y in line:
                s, t = S.st(x, y)
                if abs(t) <= span and s * e > 0 and abs(s) <= abs(s_out):
                    pts.append((t, s))
            pts.sort()
            for (t0, s0_), (t1, s1_) in zip(pts, pts[1:]):
                if t1 - t0 > 4.0:
                    continue
                a0, a1 = S.P(s0_, t0, z_walk), S.P(s1_, t1, z_walk)
                e0, e1 = S.P(s_edge, t0, z_walk), S.P(s_edge, t1, z_walk)
                C.up(d, [a0, a1, e1, e0], DECKC)
                C.out(d, [(a0[0], a0[1], zr), (a1[0], a1[1], zr), a1, a0], KERB, e0)   # the kerb face
        # the pier: a wall in the median from the floor to the soffit, a metre short of each edge
        a, bb = sorted((s_in, s_out))
        z0 = S.floor((a + bb) / 2) - 0.3
        q = lambda z: [S.P(a + 1.0, -0.4, z), S.P(bb - 1.0, -0.4, z), S.P(bb - 1.0, 0.4, z), S.P(a + 1.0, 0.4, z)]
        d.loft([q(z0), q(z_bot)], PIER)
        # a bearing shelf on each wall under the slab
        if not low:
            for sgn in (1, -1):
                d.loft([[S.P(a, sgn * tw, z_bot - 0.5), S.P(bb, sgn * tw, z_bot - 0.5), S.P(bb, sgn * (tw - 0.35), z_bot - 0.5), S.P(a, sgn * (tw - 0.35), z_bot - 0.5)][::sgn],
                        [S.P(a, sgn * tw, z_bot), S.P(bb, sgn * tw, z_bot), S.P(bb, sgn * (tw - 0.35), z_bot), S.P(a, sgn * (tw - 0.35), z_bot)][::sgn]], WALL)
        # a steel railing on an upstand along both edges of the slab (one lid: its outer edges)
        for s_edge, inward in ((s_out, -e), (s_in, e)):
            if abs(s_edge) < 0.5:
                continue
            fr_o = S.at(s_edge + inward * 0.2, -span)
            tx, ty = (S.at(s_edge, span)[0] - S.at(s_edge, -span)[0]) / (2 * span), (S.at(s_edge, span)[1] - S.at(s_edge, -span)[1]) / (2 * span)
            fr = (fr_o, (tx, ty), (ty, -tx))
            L = 2 * span
            z_b = zr + ROAD_Y + 0.16
            if low:
                d.obox(fr, 0.0, L, -0.15, 0.15, z_b, z_b + 1.0, PARAPET)
                continue
            d.obox(fr, 0.0, L, -0.16, 0.16, z_b, z_b + 0.25, PARAPET)
            railing(d, [(fr_o[0], fr_o[1], z_b + 0.25), (fr_o[0] + tx * L, fr_o[1] + ty * L, z_b + 0.25)])
    d.done()

    # ------------------------------------------------------------------------------------------ the islands
    # (draped: they lie on the graded ground) rough grass inside the ring's inner kerb either side of the cutting
    if not low and DECK[0] > 0:
        g = A.Builder("drape_cut-islands")
        lawn = C.resample_loop(C.offset_loop(ring, -hw - 0.35), 3.0)
        for sgn in (1, -1):
            pts = sorted((S.st(x, y) for x, y in lawn if S.st(x, y)[1] * sgn > tw + 0.7), key=lambda q: q[0])
            for (s0_, t0), (s1_, t1) in zip(pts, pts[1:]):
                if s1_ - s0_ > 8.0:
                    continue
                te = sgn * (tw + 0.7)
                n = max(1, int(math.ceil(max(abs(t0 - te), abs(t1 - te)) / 4.0)))
                for k in range(n):
                    f0, f1 = k / n, (k + 1) / n
                    C.up(g, [S.P(s0_, t0 + (te - t0) * f0, 0.09), S.P(s1_, t1 + (te - t1) * f0, 0.09),
                             S.P(s1_, t1 + (te - t1) * f1, 0.09), S.P(s0_, t0 + (te - t0) * f1, 0.09)], GRASS)
        g.done()

    print(f"cut-tantra: walls {tw:.1f} m from the centre line, slabs {DECK[0]:.1f} to {DECK[1]:.1f} m from the ring's middle, "
          f"ring level {zr:.2f} m over the datum")
    if low:
        A.export("cut-tantra-low")
    else:
        A.instances("cutt_posts", posts)
        A.export("cut-tantra", gpu_instances=True)


build(low=False)
build(low=True)
