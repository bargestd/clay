"""The Legon roundabout on the N4 (J.J. Rawlings Avenue) at the University of Ghana's main gate, Accra: the underpass
the highway dips through, its walls, the roundabout's deck with the round opening in its middle, parapets and railings.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/cut_legon.py

The roundabout, the one-way service roads either side of the highway and the land round them are the ground as it was;
the N4 was dug under it, about 6.5 m, between vertical walls 34 m apart (Kobina, 11 and 12 Oct 2026). Plan and levels
come from the pipeline (cuts.py -> blender/sites/cut-legon.json), which also grades the terrain and lays the roads.

References, looked at only (Kobina's Street View captures of Sept 2024 from the ring, and the satellite for the plan):
- the middle of the roundabout is a round opening about 37 m across, looking down on the highway, edged by a plain
  concrete parapet with a broad flat top; between the ring's inner kerb and the parapet a band of sand set with rocks;
- north and south of the opening the ring is carried on concrete decks whose inner edges are the opening's curve and
  whose outer edges are straight, square to the highway, each on the two walls and a pier in the median;
- the walls under and beside the ring are faced with precast panels (a hexagonal / cruciform pattern), plain grey;
- steel post-and-rail pedestrian fences along the decks' outer edges; along the wall tops a plain concrete parapet with
  the service road behind it (Street View from the west service road, Sept 2024).
Left out: the chevron and keep-right signs on the island, the lamp post with the national-colour bands in the median.

Railing posts and rocks are instances (EXT_mesh_gpu_instancing). A low-poly version (cut-legon-low.glb) is drawn on Low
and Medium: walls, decks and plain parapets.
"""
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
import cutting as C  # noqa: E402

ROAD_Y = 0.05           # road surfaces lie this far above the ground (src/gen/roadKinds.ts)
SLAB = 1.1


def build(low: bool) -> None:
    A.reset()
    A._mats.clear()
    S = C.Site("cut-legon")
    rnd = random.Random(11)
    PANEL = A.op("panel", "#b6ab94", rough=0.9, wear=0.6)            # the walls: precast facing panels
    WALK = A.op("brick", "#a8988a", rough=0.92, wear=0.3)            # block paving on the wall tops
    DECKC = A.op("concrete", "#b5ae9d", rough=0.9, wear=0.45)
    SOFFIT = A.op("concrete", "#88847b", rough=0.95, wear=0.3)
    PARAPET = A.op("concrete", "#b0a68f", rough=0.9, wear=0.7)
    PIER = A.op("concrete", "#bcb39f", rough=0.88, wear=0.5)
    STEEL = A.op("metal", "#aeb2b3", rough=0.5, metal=0.7, wear=0.3)
    SAND = A.op("render", "#b79a72", rough=0.97, wear=0.0)
    ROCK = A.op("concrete", "#96918a", rough=0.95, wear=0.2)

    tw = (S.tw[1] + S.tw[-1]) / 2                   # the walls' offset from the centre line
    zr = S.z(0.0)
    slip = float(S.d["slip"])                       # wall face to the service road's edge: the walk
    ring = S.ring_line()
    hw = S.ring_width() / 2
    kerb_out = C.resample_loop(C.offset_loop(ring, hw), 1.5)
    kerb_in = C.resample_loop(C.offset_loop(ring, -hw), 1.5)
    r_in = sum(math.hypot(*S.st(x, y)) for x, y in kerb_in) / len(kerb_in)
    r_out = max(math.hypot(*S.st(x, y)) for x, y in kerb_out)
    r_h = max(r_in - 1.5, tw + 0.9)                 # the opening's parapet
    s_out = r_out + 2.6                             # the decks' straight outer edges
    span = tw + 0.45
    z_walk = zr + ROAD_Y + 0.16

    # ------------------------------------------------------------------------------------------ the walls
    w = A.Builder("cut-walls")
    C.walls(w, S, PANEL, DECKC, back=slip, bare=lambda s: abs(s) < s_out + 0.5)
    w.done()

    # ------------------------------------------------------------------------------------------ the decks
    d = A.Builder("cut-decks")
    z_top, z_bot = zr - 0.03, zr - 0.03 - SLAB
    s_c = math.sqrt(max(0.0, r_h * r_h - span * span))            # where the opening's curve meets the walls
    phi0 = math.atan2(s_c, span)
    for e in (1, -1):
        n = 28
        arc = [(e * r_h * math.sin(phi0 + (math.pi - 2 * phi0) * k / n), r_h * math.cos(phi0 + (math.pi - 2 * phi0) * k / n)) for k in range(n + 1)]
        # (s, t) from the east wall round the opening's edge to the west wall, then the straight outer edge
        outline = arc + [(e * s_out, -span), (e * s_out, span)]
        top = [S.P(s, t, z_top) for s, t in outline]
        bot = [S.P(s, t, z_bot) for s, t in outline]
        d.polygon([(p[0], p[1]) for p in (top if e > 0 else top[::-1])], z_top, DECKC)
        d.polygon([(p[0], p[1]) for p in (top[::-1] if e > 0 else top)], z_bot, SOFFIT)
        mid = S.P(e * (r_h + s_out) / 2, 0.0, (z_top + z_bot) / 2)
        for k in range(len(outline)):
            k2 = (k + 1) % len(outline)
            if k in (n, n + 2):
                continue                                                    # the ends on the walls
            C.out(d, [bot[k], bot[k2], top[k2], top[k]], DECKC, mid)
        # the walkway along the outer edge: raised, block-paved, from the ring's outer kerb to the edge
        pts = sorted((S.st(x, y)[1], S.st(x, y)[0]) for x, y in kerb_out if abs(S.st(x, y)[1]) <= span and S.st(x, y)[0] * e > 0)
        for (t0, s0_), (t1, s1_) in zip(pts, pts[1:]):
            if t1 - t0 > 4.0:
                continue
            a0, a1, e0, e1 = S.P(s0_, t0, z_walk), S.P(s1_, t1, z_walk), S.P(e * (s_out - 0.3), t0, z_walk), S.P(e * (s_out - 0.3), t1, z_walk)
            C.up(d, [a0, a1, e1, e0], WALK)
            C.out(d, [(a0[0], a0[1], zr), (a1[0], a1[1], zr), a1, a0], DECKC, e0)
        # the pier in the median: a wall with a hammerhead
        sm = e * (s_c + s_out) / 2
        z0 = S.floor(sm) - 0.3
        half = (s_out - s_c) / 2
        sq = lambda a, bb, z: [S.P(sm - a, -bb, z), S.P(sm + a, -bb, z), S.P(sm + a, bb, z), S.P(sm - a, bb, z)]
        if low:
            d.loft([sq(half * 0.5, 0.45, z0), sq(half * 0.5, 0.45, z_bot)], PIER)
        else:
            d.loft([sq(half * 0.45, 0.45, z0), sq(half * 0.45, 0.45, z_bot - 1.5), sq(half * 0.9, 0.5, z_bot - 0.5), sq(half * 0.9, 0.5, z_bot)], PIER)
    d.done()

    # ------------------------------------------------------------------------------------------ the opening's parapet
    # a broad plain concrete parapet all round the opening; the ledge between it and the walls' faces
    p = A.Builder("cut-parapets")
    n = 72 if not low else 36
    z_p = zr + ROAD_Y
    ring_at = lambda r, k: (r * math.sin(2 * math.pi * k / n), r * math.cos(2 * math.pi * k / n))        # (s, t)
    for k in range(n):
        a, b = ring_at(r_h - 0.22, k), ring_at(r_h - 0.22, k + 1)
        c, e_ = ring_at(r_h + 0.22, k), ring_at(r_h + 0.22, k + 1)
        zb = z_p - 0.1
        core = S.P(*ring_at(r_h, k + 0.5), z_p + 0.4)
        C.out(p, [S.P(*a, zb), S.P(*b, zb), S.P(*b, z_p + 0.85), S.P(*a, z_p + 0.85)], PARAPET, core)             # inner face
        C.out(p, [S.P(*e_, zb), S.P(*c, zb), S.P(*c, z_p + 0.85), S.P(*e_, z_p + 0.85)], PARAPET, core)           # outer face
        C.up(p, [S.P(*a, z_p + 0.85), S.P(*b, z_p + 0.85), S.P(*e_, z_p + 0.85), S.P(*c, z_p + 0.85)], PARAPET)
        # the ledge, where the parapet stands behind a wall's face
        for sgn in (1, -1):
            if a[1] * sgn > tw and b[1] * sgn > tw:
                C.up(p, [S.P(a[0], sgn * tw, z_p), S.P(b[0], sgn * tw, z_p), S.P(*b, z_p), S.P(*a, z_p)], DECKC)
    p.done()

    # ------------------------------------------------------------------------------------------ sand and rocks
    # (draped) the band between the ring's inner kerb and the parapet, on the ground either side of the cutting
    if not low:
        g = A.Builder("drape_cut-island")
        rocks = []
        # a rock: a squat lump, six sides, its top off-centre
        base = [(0.24 * math.cos(k * 1.0472) * (1.0 if k % 2 else 0.8), 0.24 * math.sin(k * 1.0472) * (0.9 if k % 3 else 1.1), 0.0) for k in range(6)]
        crown = [(0.11 * math.cos(k * 1.0472 + 0.3) + 0.03, 0.1 * math.sin(k * 1.0472 + 0.3) - 0.02, 0.13 + 0.02 * (k % 2)) for k in range(6)]
        tris = []
        for k in range(6):
            k2 = (k + 1) % 6
            tris += [[base[k], base[k2], crown[k2]], [base[k], crown[k2], crown[k]]]
        tris += [[crown[0], crown[k], crown[k + 1]] for k in range(1, 5)]
        rock = A.template_mesh("cutl_rock", tris, ROCK)
        for i, (x, y) in enumerate(kerb_in):
            x2, y2 = kerb_in[(i + 1) % len(kerb_in)]
            (s0_, t0), (s1_, t1) = S.st(x, y), S.st(x2, y2)
            if min(abs(t0), abs(t1)) < tw + 0.6:
                continue                                    # over the cutting: the decks
            r0, r1 = math.hypot(s0_, t0), math.hypot(s1_, t1)
            i0, i1 = (s0_ * (r_h + 0.22) / r0, t0 * (r_h + 0.22) / r0), (s1_ * (r_h + 0.22) / r1, t1 * (r_h + 0.22) / r1)
            C.up(g, [S.P(s0_ * (r0 - 0.3) / r0, t0 * (r0 - 0.3) / r0, 0.07), S.P(s1_ * (r1 - 0.3) / r1, t1 * (r1 - 0.3) / r1, 0.07),
                     S.P(*i1, 0.07), S.P(*i0, 0.07)], SAND)
            for _ in range(4):
                f, u = rnd.random(), 0.15 + 0.7 * rnd.random()
                sx, tx = s0_ + (s1_ - s0_) * f, t0 + (t1 - t0) * f
                rr_ = math.hypot(sx, tx)
                q = (r_h + 0.3 + (rr_ - 0.4 - r_h - 0.3) * u) / rr_
                x0, y0 = S.at(sx * q, tx * q)
                k = 0.6 + 0.9 * rnd.random()
                rocks.append((rock, (x0, y0, 0.05), rnd.random() * 6.28, (k, k * (0.7 + 0.5 * rnd.random()), k * (0.7 + 0.6 * rnd.random()))))
        g.done()

    # ------------------------------------------------------------------------------------------ parapets and railings
    # a plain concrete parapet along each wall top, the service road behind it; steel post-and-rail fences along the
    # decks' outer edges (plain parapets on the low-poly model)
    r = A.Builder("cut-railings")
    posts = []
    post = None if low else A.template_mesh("cutl_post", C.box_tris(-0.035, -0.035, 0.0, 0.035, 0.035, 1.1), STEEL)
    for e in (1, -1):
        a, b = S.at(e * (s_out - 0.15), -span), S.at(e * (s_out - 0.15), span)
        fr, L = A.frame_of(a, b)
        if low:
            r.obox(fr, 0.0, L, -0.12, 0.12, z_walk, z_walk + 1.0, PARAPET)
        else:
            r.obox(fr, 0.0, L, -0.15, 0.15, z_walk, z_walk + 0.2, PARAPET)
            C.railing(r, posts, post, [(a[0], a[1], z_walk + 0.2), (b[0], b[1], z_walk + 0.2)], STEEL, rails=(0.45, 0.88))
    for sgn in (1, -1):
        for a0, a1 in ((S.s_from + 6.0, -s_out - 0.4), (s_out + 0.4, S.s_to - 6.0)):
            C.sweep_st(r, S, C.frange(a0, a1, 10.0), lambda s, sgn=sgn: sgn * tw, [(0.05, 0.0), (0.05, 0.8), (0.38, 0.8), (0.38, 0.0)], PARAPET,
                       lambda s: S.level(s) + 0.07)
    r.done()

    if low:
        A.export("cut-legon-low")
    else:
        A.instances("cutl_posts", posts)
        A.instances("perchT_cutl_rocks", rocks)
        A.export("cut-legon", gpu_instances=True)


build(low=False)
build(low=True)
