"""The Dimples ("Forever") roundabout on the N1, Accra: the cutting the highway runs in, its retaining walls and
barriers, the two bridges that carry the roundabout over it, and the islands.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/cut_dimples.py

The roundabout, the two-lane service roads beside the highway and the land round them are one level; only the six lanes
of the N1 were dug down, about 6.5 m, between vertical walls 43 m apart (Kobina, 11 and 12 Oct 2026). The plan and the
levels come from the pipeline (cuts.py -> blender/sites/cut-dimples.json), which also grades the terrain and lays the
roads; this is everything built on that.

References, looked at only (Google Street View, Aug and Oct 2024, Feb and Mar 2016; the satellite for the plan):
- the walls: plain cast concrete, grey, stained ochre and streaked, their tops level and straight; a concrete barrier
  about a metre high stands on each, the service road right behind it, a paved walk on the road's far side;
- the bridges: two straight flat slabs about 20 m wide, edges square to the highway, each on the two walls and a row of
  rectangular columns with flared heads in the median; the ring's curve is laid on the slabs, the rest of each slab
  bare concrete: a walkway along the outer edge, a wedge along the inner one;
- their balustrades: pale concrete posts about 1.1 m high every 2.2 m with three square rails between them;
- between the bridges the walls carry a low parapet at the edge of the two half-moon islands: rough grass, and a low
  curved concrete wall (painted with murals) a couple of metres inside the kerb.
Left out: the murals, the billboards, the zebra crossings at the bridges' corners.

Balustrade posts are instances (EXT_mesh_gpu_instancing). A low-poly version (cut-dimples-low.glb) is drawn on Low and
Medium: the same walls and slabs with plain parapets, so the roundabout is carried at every quality.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
import cutting as C  # noqa: E402

ROAD_Y = 0.05           # road surfaces lie this far above the ground (src/gen/roadKinds.ts)
DECK = (36.0, 57.5)     # the bridges' inner and outer edges, metres from the ring's middle along the highway
SLAB = 1.1


def build(low: bool) -> None:
    A.reset()
    A._mats.clear()
    S = C.Site("cut-dimples")
    WALL = A.op("concrete", "#b0a892", rough=0.92, wear=0.75)        # the retaining walls: weathered cast concrete
    TOP = A.op("concrete", "#b3ad9c", rough=0.92, wear=0.4)
    BARRIER = A.op("concrete", "#b3a47f", rough=0.9, wear=0.8)       # the barriers: stained ochre
    DECKC = A.op("concrete", "#b8b1a0", rough=0.9, wear=0.45)        # the slabs
    SOFFIT = A.op("concrete", "#8b877e", rough=0.95, wear=0.3)
    PALE = A.op("concrete", "#cfc7b2", rough=0.85, wear=0.5)         # balustrades, columns
    GRASS = A.op("render", "#5c6a3a", rough=0.97, wear=0.0)
    KERB = A.op("concrete", "#b9b5aa", rough=0.9, wear=0.4)

    tw = S.tw[1]                                    # the walls' offset from the centre line (the same both sides here)
    zr = S.z(0.0)                                   # the ring's level
    slip = float(S.d["slip"])                       # wall face to the service road's edge
    ring = S.ring_line()
    hw = S.ring_width() / 2
    kerb_out = C.resample_loop(C.offset_loop(ring, hw), 2.0)
    kerb_in = C.resample_loop(C.offset_loop(ring, -hw), 2.0)

    # ------------------------------------------------------------------------------------------ the walls
    w = A.Builder("cut-walls")
    C.walls(w, S, WALL, TOP, back=slip, bare=lambda s: DECK[0] - 1.0 < abs(s) < DECK[1] + 1.0)
    w.done()

    # ------------------------------------------------------------------------------------------ barriers on the walls
    # a concrete barrier along each wall where a service road runs behind it; a low parapet between the bridges, at the
    # edge of the islands
    b = A.Builder("cut-barriers")
    if low:
        barrier = [(0.05, 0.0), (0.05, 0.95), (0.5, 0.95), (0.5, 0.0)]
    else:
        barrier = [(0.05, 0.0), (0.05, 0.12), (0.17, 0.42), (0.21, 0.98), (0.44, 0.98), (0.48, 0.42), (0.6, 0.12), (0.6, 0.0)]
    parapet = [(0.05, 0.0), (0.05, 0.55), (0.35, 0.55), (0.35, 0.0)]
    for sgn in (1, -1):
        t_of = lambda s, sgn=sgn: sgn * tw
        z_of = lambda s: S.level(s) + 0.07
        for a0, a1 in ((S.s_from + 8.0, -DECK[1] - 0.2), (DECK[1] + 0.2, S.s_to - 8.0)):
            C.sweep_st(b, S, C.frange(a0, a1, 10.0), t_of, barrier, BARRIER, z_of)
        C.sweep_st(b, S, C.frange(-DECK[0] + 0.2, DECK[0] - 0.2, 12.0), t_of, parapet, BARRIER, z_of)
    b.done()

    # ------------------------------------------------------------------------------------------ the bridges
    d = A.Builder("cut-bridges")
    span = tw + 0.45                                  # the slabs bear on the walls
    for e in (1, -1):
        s_in, s_out = e * DECK[0], e * DECK[1]
        z_top, z_bot = zr - 0.03, zr - 0.03 - SLAB
        # the slab: top (under the ring's asphalt), soffit, the two long edges
        c = [S.P(s_in, -span, 0), S.P(s_out, -span, 0), S.P(s_out, span, 0), S.P(s_in, span, 0)]
        if e < 0:
            c = [c[1], c[0], c[3], c[2]]
        top = [(p[0], p[1], z_top) for p in c]
        bot = [(p[0], p[1], z_bot) for p in c]
        mid = S.P((s_in + s_out) / 2, 0.0, (z_top + z_bot) / 2)
        C.up(d, top, DECKC)
        C.up(d, bot, SOFFIT, down=True)
        C.out(d, [bot[0], bot[3], top[3], top[0]], DECKC, mid)
        C.out(d, [bot[2], bot[1], top[1], top[2]], DECKC, mid)
        # the walkways: raised concrete either side of the ring's carriageway, out to the balustrades
        z_walk = zr + ROAD_Y + 0.16
        for line, s_edge, name in ((kerb_out, s_out, "out"), (kerb_in, s_in, "in")):
            pts = []
            for x, y in line:
                s, t = S.st(x, y)
                if abs(t) <= span and s * e > 0:
                    pts.append((t, s))
            pts.sort()
            if len(pts) < 2:
                continue
            for (t0, s0_), (t1, s1_) in zip(pts, pts[1:]):
                if t1 - t0 > 4.0:
                    continue
                a0, a1 = S.P(s0_, t0, z_walk), S.P(s1_, t1, z_walk)
                e0, e1 = S.P(s_edge, t0, z_walk), S.P(s_edge, t1, z_walk)
                C.up(d, [a0, a1, e1, e0], DECKC)
                C.out(d, [(a0[0], a0[1], zr), (a1[0], a1[1], zr), a1, a0], KERB, e0)   # the kerb face
        # columns in the median: rectangular, heads flared along the bridge
        z0 = S.floor(e * (DECK[0] + DECK[1]) / 2) - 0.3
        for k in range(4):
            sc = e * (DECK[0] + (DECK[1] - DECK[0]) * (k + 0.5) / 4)
            if low:
                d.loft([[S.P(sc - 0.6, -0.4, z0), S.P(sc + 0.6, -0.4, z0), S.P(sc + 0.6, 0.4, z0), S.P(sc - 0.6, 0.4, z0)],
                        [S.P(sc - 0.6, -0.4, z_bot), S.P(sc + 0.6, -0.4, z_bot), S.P(sc + 0.6, 0.4, z_bot), S.P(sc - 0.6, 0.4, z_bot)]], PALE)
                continue
            sq = lambda a, bb, z: [S.P(sc - a, -bb, z), S.P(sc + a, -bb, z), S.P(sc + a, bb, z), S.P(sc - a, bb, z)]
            d.loft([sq(0.6, 0.4, z0), sq(0.6, 0.4, z_bot - 1.3), sq(1.7, 0.45, z_bot - 0.35), sq(1.7, 0.45, z_bot)], PALE)
            d.loft([sq(0.95, 0.75, z0), sq(0.95, 0.75, z0 + 0.75)], PALE)             # plinth
            d.face(sq(0.95, 0.75, z0 + 0.75), PALE)
        # a bearing shelf on each wall under the slab
        if not low:
            for sgn in (1, -1):
                a, bb = sorted((s_in, s_out))
                d.loft([[S.P(a, sgn * tw, z_bot - 0.5), S.P(bb, sgn * tw, z_bot - 0.5), S.P(bb, sgn * (tw - 0.35), z_bot - 0.5), S.P(a, sgn * (tw - 0.35), z_bot - 0.5)][::sgn],
                        [S.P(a, sgn * tw, z_bot), S.P(bb, sgn * tw, z_bot), S.P(bb, sgn * (tw - 0.35), z_bot), S.P(a, sgn * (tw - 0.35), z_bot)][::sgn]], WALL)
    d.done()

    # ------------------------------------------------------------------------------------------ balustrades
    # along both edges of each slab: posts every 2.2 m, three rails, a plinth; plain parapets on the low-poly model
    r = A.Builder("cut-balustrades")
    z_b = zr + ROAD_Y + 0.16
    posts = []
    post = None if low else A.template_mesh("cutd_post", C.box_tris(-0.13, -0.13, 0.0, 0.13, 0.13, 1.12) + C.box_tris(-0.16, -0.16, 1.12, 0.16, 0.16, 1.2), PALE)
    for e in (1, -1):
        for s_edge, inward in ((e * (DECK[1] - 0.25), -e), (e * (DECK[0] + 0.25), e)):
            fr_o = S.at(s_edge, -span)
            tx, ty = (S.at(s_edge, span)[0] - fr_o[0]) / (2 * span), (S.at(s_edge, span)[1] - fr_o[1]) / (2 * span)
            fr = (fr_o, (tx, ty), (ty, -tx))
            L = 2 * span
            if low:
                r.obox(fr, 0.0, L, -0.15, 0.15, z_b, z_b + 1.05, PALE)
                continue
            r.obox(fr, 0.0, L, -0.16, 0.16, z_b, z_b + 0.2, PALE)                       # plinth
            for zc in (0.45, 0.75, 1.03):
                r.obox(fr, 0.0, L, -0.06, 0.06, z_b + zc - 0.07, z_b + zc + 0.07, PALE, skip_bottom=False)
            n = max(2, round(L / 2.2))
            for k in range(n + 1):
                u = L * k / n
                posts.append((post, (fr_o[0] + tx * u, fr_o[1] + ty * u, z_b), math.atan2(ty, tx), (1.0, 1.0, 1.0)))
    r.done()

    # ------------------------------------------------------------------------------------------ the islands
    # (draped: they lie on the graded ground) rough grass inside the ring's inner kerb, either side of the cutting, and
    # the low curved wall a couple of metres in from the kerb
    if not low:
        g = A.Builder("drape_cut-islands")
        lawn = C.resample_loop(C.offset_loop(ring, -hw - 0.35), 3.0)
        mural = C.resample_loop(C.offset_loop(ring, -hw - 2.6), 1.5)
        for sgn in (1, -1):
            pts = sorted((S.st(x, y) for x, y in lawn if S.st(x, y)[1] * sgn > tw + 0.7), key=lambda q: q[0])
            # strips from the kerb's curve to the wall's edge, in pieces of at most 4 m so they lie on the ground
            for (s0_, t0), (s1_, t1) in zip(pts, pts[1:]):
                if s1_ - s0_ > 8.0:
                    continue
                te = sgn * (tw + 0.7)
                n = max(1, int(math.ceil(max(abs(t0 - te), abs(t1 - te)) / 4.0)))
                for k in range(n):
                    f0, f1 = k / n, (k + 1) / n
                    C.up(g, [S.P(s0_, t0 + (te - t0) * f0, 0.09), S.P(s1_, t1 + (te - t1) * f0, 0.09),
                             S.P(s1_, t1 + (te - t1) * f1, 0.09), S.P(s0_, t0 + (te - t0) * f1, 0.09)], GRASS)
            # the low wall: three stretches with gaps, 0.7 m high
            arc = sorted((S.st(x, y) for x, y in mural if S.st(x, y)[1] * sgn > tw + 3.0), key=lambda q: q[0])
            for i, ((s0_, t0), (s1_, t1)) in enumerate(zip(arc, arc[1:])):
                if s1_ - s0_ > 4.0 or (i // 9) % 4 == 3:
                    continue
                a, bb = S.at(s0_, t0), S.at(s1_, t1)
                fr, L = A.frame_of(a, bb)
                g.obox(fr, 0.0, L, -0.13, 0.13, 0.0, 0.7, BARRIER)
        g.done()

    if low:
        A.export("cut-dimples-low")
    else:
        A.instances("cutd_posts", posts)
        A.export("cut-dimples", gpu_instances=True)


build(low=False)
build(low=True)
