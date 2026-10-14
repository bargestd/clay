"""The Ako Adjei interchange (Kanda), Accra, whole: the cutting Ring Road runs in, the two lids that carry the
roundabout over it and the open pit between them, and the Independence Avenue flyover over both, with its bents,
abutments and solid walled ramps.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/cut_ako_adjei.py

Three levels: Ring Road below, the roundabout on the ground as it was, Independence Avenue over both (Kobina, 11 and
12 Oct 2026). The plan and every level come from the pipeline, which draws this junction by hand in its own axes
(drawn.py, cuts.py -> blender/sites/cut-ako-adjei.json), grades the terrain and lays the road surfaces, the flyover's
included (bare decks at the heights in the site file). This is everything that carries them.

References, looked at only: Kobina's annotated Street View captures of 12 Oct 2026 (Mar 2016 and Aug 2024), Street View
from Ring Road in the cutting and either side of it, from the ring and along Independence Avenue (Aug and Sept 2024),
and the satellite, put into the site's axes for a few dimensions.
- Ring Road, three lanes each way either side of a planted median, between plain cast concrete walls 24.6 m apart
  with steel railings on top; the service roads right behind them;
- the roundabout crosses the cutting on two slabs, a low kerb and a steel railing along each portal. Between them the
  cutting is open ("this should not be covered so we can see through to the 1st tier"): a pit as wide as the cutting
  and 21.6 m long, railed all round ("missing balustrade"), the flyover's deck over its middle. Inside the ring's kerb
  on each slab a crescent of lawn with the interchange's name in red and yellow letters over a bed of white stones,
  a steel guardrail round the kerb;
- the flyover: two carriageways and a median barrier on a beam-and-slab deck 19.6 m wide, four spans on bents of
  square columns under crossheads (the middle bent stands in Ring Road's median, the two beside it behind the
  cutting's walls), low concrete parapets with steel rails; outside the roundabout the abutments and then ramps
  between cast walls ("apart from the underpass the bottom of the 3rd tier is all covered") down to noses 200 m out,
  the slip roads beside the walls, lamp posts on the parapets.
Left out: the murals on the piers, abutments and ramp walls, the advertising boards on the deck's edges, the bollards,
the low blue fence round the bed of stones.

Railing posts, guardrail posts and lamp posts are instances (EXT_mesh_gpu_instancing). A low-poly version
(cut-ako-adjei-low.glb) is drawn on Low and Medium: walls, lids, the deck and the ramps with plain parapets.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
import cutting as C  # noqa: E402

# the name on the lawns, in the letters of a 5 x 7 dot face (each row of a letter is drawn as its runs of dots)
FONT = {"A": "01110 10001 10001 11111 10001 10001 10001", "K": "10001 10010 10100 11000 10100 10010 10001",
        "O": "01110 10001 10001 10001 10001 10001 01110", "-": "00000 00000 00000 11111 00000 00000 00000",
        "D": "11110 10001 10001 10001 10001 10001 11110", "J": "00111 00010 00010 00010 00010 10010 01100",
        "E": "11111 10000 10000 11110 10000 10000 11111", "I": "11111 00100 00100 00100 00100 00100 11111",
        "N": "10001 11001 10101 10011 10001 10001 10001", "T": "11111 00100 00100 00100 00100 00100 00100",
        "R": "11110 10001 10001 11110 10100 10010 10001", "C": "01110 10001 10000 10000 10000 10001 01110",
        "H": "10001 10001 10001 11111 10001 10001 10001", "G": "01110 10001 10000 10111 10001 10001 01111"}

ROAD_Y = 0.05           # road surfaces lie this far above the ground (src/gen/roadKinds.ts)
DECK_DROP = 0.10        # ... and a deck's surface this far under the height the pipeline gives it (src/gen/roads.ts deckOf)
LID = 1.1               # the lids' depth
SLAB, BEAM = 0.3, 1.0   # the flyover's deck slab, and its beams under it


def build(low: bool) -> None:
    A.reset()
    A._mats.clear()
    S = C.Site("cut-ako-adjei")
    fly, mdl = S.d["flyover"], S.d["model"]
    WALL = A.op("concrete", "#b9ab8c", rough=0.92, wear=0.7)         # cast concrete, weathered
    TOP = A.op("concrete", "#b3ab98", rough=0.92, wear=0.4)
    DECKC = A.op("concrete", "#b6ae9c", rough=0.9, wear=0.45)
    SOFFIT = A.op("concrete", "#7f7b73", rough=0.95, wear=0.3)
    PARAPET = A.op("concrete", "#b3a88f", rough=0.9, wear=0.7)
    PIER = A.op("concrete", "#a9a08c", rough=0.92, wear=0.6)
    STEEL = A.op("metal", "#a9adaf", rough=0.5, metal=0.7, wear=0.3)
    PAVED = A.op("concrete", "#a9a294", rough=0.93, wear=0.5)
    WALK = A.op("brick", "#a8988a", rough=0.92, wear=0.3)
    GRASS = A.op("render", "#4f7a3a", rough=0.97, wear=0.0)
    STONES = A.op("render", "#d9d6cc", rough=0.9, wear=0.0)
    RED = A.op("render", "#c3272b", rough=0.6, wear=0.1)
    YELLOW = A.op("render", "#e5b722", rough=0.6, wear=0.1)

    tw = (S.tw[1] + S.tw[-1]) / 2                   # the cutting's walls from its centre line
    zr = S.z(0.0)                                   # the roundabout's level
    slip = float(S.d["slip"])
    R, RW = float(S.d["ring"]["r"]), float(S.d["ring"]["width"])
    r_in, r_out = R - RW / 2, R + RW / 2            # the ring's kerbs
    pit, portal = float(mdl["pit"]), float(mdl["portal"])
    span = tw + 0.45                                # the lids bear on the walls
    z_lid, z_walk = zr - 0.03, zr + ROAD_Y + 0.16
    face, nose, abut = float(fly["face"]), float(fly["nose"]), float(fly["abutment"])
    dk, fw = float(fly["deck"]), float(fly["width"])
    e_in, e_out = dk - fw / 2, dk + fw / 2          # a carriageway's edges from the flyover's axis
    prof = fly["profile"]                           # u, deck, ground at v = -face, 0, +face (above the ring's level)
    PU = [p[0] for p in prof]

    def lerp(u: float, k: int) -> float:
        if u <= PU[0]:
            return prof[0][k]
        if u >= PU[-1]:
            return prof[-1][k]
        i = min(len(PU) - 2, int((u - PU[0]) / (PU[1] - PU[0])))
        f = (u - PU[i]) / (PU[i + 1] - PU[i])
        return prof[i][k] + (prof[i + 1][k] - prof[i][k]) * f

    zd = lambda u: S.z(lerp(u, 1)) - DECK_DROP                       # the flyover's road surface
    zg = lambda u, sg: S.z(lerp(u, 2 if sg < 0 else 4))              # the ground at a ramp's wall
    P = lambda u, v, z: S.P(v, u, z)                                 # u along the flyover, v along the cutting

    def ribbon(b, U, v0, v1, zf, mat, down=False):
        """a strip between v0 and v1 along the flyover at the heights zf(u), facing up (or down)"""
        for a, c in zip(U, U[1:]):
            C.up(b, [P(a, v0, zf(a)), P(c, v0, zf(c)), P(c, v1, zf(c)), P(a, v1, zf(a))], mat, down=down)

    def curb(b, U, v0, v1, zf, h, mat):
        """a parapet or barrier between v0 and v1 along the flyover, h high on zf(u): two faces, a top, the ends"""
        vm = (v0 + v1) / 2
        for a, c in zip(U, U[1:]):
            core = P((a + c) / 2, vm, zf((a + c) / 2) + h / 2)
            for v in (v0, v1):
                C.out(b, [P(a, v, zf(a)), P(c, v, zf(c)), P(c, v, zf(c) + h), P(a, v, zf(a) + h)], mat, core)
            C.up(b, [P(a, v0, zf(a) + h), P(c, v0, zf(c) + h), P(c, v1, zf(c) + h), P(a, v1, zf(a) + h)], mat)
        for a, n in ((U[0], U[1]), (U[-1], U[-2])):
            C.out(b, [P(a, v0, zf(a)), P(a, v1, zf(a)), P(a, v1, zf(a) + h), P(a, v0, zf(a) + h)], mat, P(n, vm, zf(n)))

    def face_v(b, U, v, z0, z1, mat, toward):
        """a wall at v along the flyover from z0(u) to z1(u), facing away from v = `toward`"""
        for a, c in zip(U, U[1:]):
            if max(z1(a) - z0(a), z1(c) - z0(c)) < 0.04:
                continue
            C.out(b, [P(a, v, z0(a)), P(c, v, z0(c)), P(c, v, z1(c)), P(a, v, z1(a))], mat, P((a + c) / 2, toward, z0(a)))

    def box_uv(b, u0, u1, v0, v1, z0, z1, mat, top=True, bottom=False):
        core = P((u0 + u1) / 2, (v0 + v1) / 2, (z0 + z1) / 2)
        c = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        for (a, bb), (c2, d2) in zip(c, c[1:] + c[:1]):
            C.out(b, [P(a, bb, z0), P(c2, d2, z0), P(c2, d2, z1), P(a, bb, z1)], mat, core)
        if top:
            C.up(b, [P(u, v, z1) for u, v in c], mat)
        if bottom:
            C.up(b, [P(u, v, z0) for u, v in c], mat, down=True)

    posts, gposts, lamps = [], [], []
    post = None if low else A.template_mesh("cutk_post", C.box_tris(-0.04, -0.04, 0.0, 0.04, 0.04, 1.0), STEEL)

    def railing(b, pts, rails=(0.3, 0.62, 0.95), every=2.2):
        if not low:
            C.railing(b, posts, post, pts, STEEL, rails=rails, every=every)

    # ------------------------------------------------------------------------------------------ the cutting's walls
    w = A.Builder("cut-walls")
    C.walls(w, S, WALL, TOP, back=slip, bare=lambda s: abs(s) < portal + 0.5)
    w.done()

    # ------------------------------------------------------------------------------------------ the lids
    d = A.Builder("cut-lids")
    z0 = S.floor(0.0) - 0.3
    for e in (1, -1):
        a, c = sorted((e * pit, e * portal))
        box_uv(d, -span, span, a, c, z_lid - LID, z_lid, DECKC, top=True)
        C.up(d, [P(-span, a, z_lid - LID), P(span, a, z_lid - LID), P(span, c, z_lid - LID), P(-span, c, z_lid - LID)], SOFFIT, down=True)
        # the wall between the two bores, in Ring Road's median
        box_uv(d, -0.4, 0.4, a + 0.5, c - 0.5, z0, z_lid - LID, WALL, top=False)
        # the portal: the slab's edge and a downstand under it
        box_uv(d, -span, span, e * portal, e * (portal - 0.4), z_lid - LID - 0.5, z_lid, PARAPET, top=False, bottom=True)
        # the walk between the ring's outer kerb and the portal, block-paved, its kerb to the ring
        n = 14
        for k in range(n):
            t0, t1 = -span + 2 * span * k / n, -span + 2 * span * (k + 1) / n
            s0, s1 = (e * math.sqrt(max(0.0, (r_out + 0.12) ** 2 - t * t)) for t in (t0, t1))
            if abs(s0) >= portal - 0.2 or abs(s1) >= portal - 0.2:
                continue
            C.up(d, [P(t0, s0, z_walk), P(t1, s1, z_walk), P(t1, e * portal, z_walk), P(t0, e * portal, z_walk)], WALK)
            C.out(d, [P(t0, s0, zr), P(t1, s1, zr), P(t1, s1, z_walk), P(t0, s0, z_walk)], PAVED, P(0.0, e * portal, zr))
    d.done()

    # ------------------------------------------------------------------------------------------ inside the ring
    # the crescents of lawn on the lids (kerbed; a bed of white stones and the name in two rows of blocks, facing
    # out), and the paved ground behind the cutting's walls where the flyover's side bents stand
    g = A.Builder("cut-island")
    r_l = r_in - 0.35
    z_bed = zr + 0.28
    for e in (1, -1):
        t_max = math.sqrt(max(0.0, r_l * r_l - (pit + 0.3) ** 2))
        n = 16 if not low else 6
        arc = [(t, e * math.sqrt(max((pit + 0.3) ** 2, r_l * r_l - t * t))) for t in (-t_max + 2 * t_max * k / n for k in range(n + 1))]
        for (t0, s0), (t1, s1) in zip(arc, arc[1:]):
            C.up(g, [P(t0, e * (pit + 0.3), z_bed), P(t1, e * (pit + 0.3), z_bed), P(t1, s1, z_bed), P(t0, s0, z_bed)], GRASS)
            C.out(g, [P(t0, s0, zr), P(t1, s1, zr), P(t1, s1, z_bed), P(t0, s0, z_bed)], PAVED, P(0.0, e * pit, zr))
        if low:
            continue
        sc = e * (pit + 2.6)
        box_uv(g, -6.4, 6.4, sc - 0.7, sc + 0.7, z_bed, z_bed + 0.25, STONES)
        # AKO-ADJEI over INTERCHANGE, read from the ring: thin plates on a steel frame
        for word, wd, ht, zc, mat in (("AKO-ADJEI", 0.92, 1.15, 1.5, RED), ("INTERCHANGE", 0.76, 0.95, 0.35, YELLOW)):
            pitch = wd + 0.34
            for k, ch in enumerate(word):
                left = (k - (len(word) - 1) / 2) * pitch - wd / 2
                for row, bits in enumerate(FONT[ch].split()):
                    zt = z_bed + 0.25 + zc + ht * (7 - row) / 7
                    col = 0
                    while col < 5:
                        if bits[col] == "0":
                            col += 1
                            continue
                        c1 = col
                        while c1 < 5 and bits[c1] == "1":
                            c1 += 1
                        ua, ub = e * (left + wd * col / 5), e * (left + wd * c1 / 5)
                        g.face([P(ua, sc, zt - ht / 7), P(ub, sc, zt - ht / 7), P(ub, sc, zt), P(ua, sc, zt)], mat)
                        col = c1
            for zb in (zc + 0.12, zc + ht - 0.12):                          # the rails the letters are fixed to
                box_uv(g, -6.0, 6.0, sc - e * 0.03, sc - e * 0.09, z_bed + 0.25 + zb - 0.03, z_bed + 0.25 + zb + 0.03, STEEL, bottom=True)
        for tc in (-6.0, -2.0, 2.0, 6.0):                                   # ... and its posts
            box_uv(g, tc - 0.04, tc + 0.04, sc - e * 0.03, sc - e * 0.11, z_bed + 0.25, z_bed + 2.95, STEEL)
    for sgn in (1, -1):                                                     # behind the walls, either side of the pit
        n = 12
        ss = [-(pit + 0.3) + 2 * (pit + 0.3) * k / n for k in range(n + 1)]
        for s0, s1 in zip(ss, ss[1:]):
            u0, u1 = (math.sqrt(max(tw * tw, r_l * r_l - s * s)) for s in (s0, s1))
            C.up(g, [P(sgn * tw, s0, zr + 0.07), P(sgn * tw, s1, zr + 0.07), P(sgn * u1, s1, zr + 0.07), P(sgn * u0, s0, zr + 0.07)], PAVED)
    g.done()

    # ------------------------------------------------------------------------------------------ railings below the deck
    r = A.Builder("cut-railings")
    for sgn in (1, -1):
        # along the wall tops outside the lids: an upstand and a steel railing
        for a0, a1 in ((S.s_from + 6.0, -portal - 0.2), (portal + 0.2, S.s_to - 6.0)):
            st = C.frange(a0, a1, 10.0)
            if low:
                C.sweep_st(r, S, st, lambda s, sgn=sgn: sgn * tw, [(0.05, 0.0), (0.05, 0.9), (0.3, 0.9), (0.3, 0.0)], PARAPET, lambda s: S.level(s) + 0.07)
                continue
            C.sweep_st(r, S, st, lambda s, sgn=sgn: sgn * tw, [(0.05, 0.0), (0.05, 0.3), (0.4, 0.3), (0.4, 0.0)], PARAPET, lambda s: S.level(s) + 0.07)
            railing(r, [S.P(s, sgn * (tw + 0.22), S.level(s) + 0.37) for s in st], rails=(0.4, 0.8))
        # round the pit: along the walls, and across the lids' edges
        box_uv(r, sgn * tw, sgn * (tw + 0.3), -pit, pit, zr, zr + (0.25 if not low else 1.0), PARAPET)
        railing(r, [P(sgn * (tw + 0.15), -pit, zr + 0.25), P(sgn * (tw + 0.15), pit, zr + 0.25)])
        box_uv(r, -span, span, sgn * pit, sgn * (pit + 0.3), z_lid, zr + (0.25 if not low else 1.0), PARAPET)
        railing(r, [P(-span, sgn * (pit + 0.15), zr + 0.25), P(span, sgn * (pit + 0.15), zr + 0.25)])
        # along the portals: a kerb and a railing
        box_uv(r, -span, span, sgn * (portal - 0.4), sgn * portal, z_lid, z_walk + (0.2 if not low else 1.0), PARAPET)
        railing(r, [P(-span, sgn * (portal - 0.2), z_walk + 0.2), P(span, sgn * (portal - 0.2), z_walk + 0.2)])
    # the guardrail round the ring's inner kerb on the lids: a steel beam on short posts
    if not low:
        gpost = A.template_mesh("cutk_gpost", C.box_tris(-0.05, -0.05, 0.0, 0.05, 0.05, 0.72), STEEL)
        r_g = r_in - 0.25
        for e in (1, -1):
            t_max = math.sqrt(max(0.0, r_g * r_g - pit * pit)) - 0.3
            n = 14
            arc = [(t, e * math.sqrt(r_g * r_g - t * t)) for t in (-t_max + 2 * t_max * k / n for k in range(n + 1))]
            for (t0, s0), (t1, s1) in zip(arc, arc[1:]):
                C.up(r, [P(t0, s0, zr + 0.42), P(t1, s1, zr + 0.42), P(t1, s1, zr + 0.72), P(t0, s0, zr + 0.72)], STEEL)
            gposts += [(gpost, P(t, s_, zr), 0.0, (1.0, 1.0, 1.0)) for t, s_ in arc]
    r.done()

    # ------------------------------------------------------------------------------------------ the flyover: its deck
    f = A.Builder("cut-flyover")
    US = sorted(set(C.frange(-abut, abut, 4.5) + [float(x) for x in fly["bents"]]))      # along the spans
    z_top = lambda u: zd(u) - 0.03                                  # the structure's top beside the asphalt
    z_sof = lambda u: z_top(u) - SLAB
    z_bot = lambda u: z_sof(u) - BEAM
    # the slab between the carriageways and outside them, its soffit, its edges
    for v0, v1 in ((-face, -e_out), (-e_in, e_in), (e_out, face)):
        ribbon(f, US, v0, v1, z_top, DECKC)
    for sg in (1, -1):
        face_v(f, US, sg * face, z_bot if low else lambda u: z_sof(u) - 0.25, z_top, DECKC, 0.0)
    if low:
        ribbon(f, US, -face, face, z_bot, SOFFIT, down=True)
    else:
        ribbon(f, US, -face, face, z_sof, SOFFIT, down=True)
        for vc in (-8.9, -5.3, -1.8, 1.8, 5.3, 8.9):                # the beams
            for v in (vc - 0.3, vc + 0.3):
                face_v(f, US, v, z_bot, z_sof, SOFFIT, vc)
            ribbon(f, US, vc - 0.3, vc + 0.3, z_bot, SOFFIT, down=True)
    # the bents: a crosshead on four square columns (in Ring Road's median under the middle one)
    for ub in fly["bents"]:
        zc = z_bot(ub)
        base = (S.floor(0.0) - 0.3) if abs(ub) < tw else zr
        box_uv(f, ub - 0.6, ub + 0.6, -face + 0.5, face - 0.5, zc - 1.1, zc, PIER, top=False, bottom=True)
        if low:
            for vc in (-5.0, 5.0):
                box_uv(f, ub - 0.45, ub + 0.45, vc - 1.6, vc + 1.6, base, zc - 1.1, PIER, top=False)
            continue
        for vc in (-7.4, -2.6, 2.6, 7.4):
            sq = lambda a, bb, z, vc=vc: [P(ub - a, vc - bb, z), P(ub + a, vc - bb, z), P(ub + a, vc + bb, z), P(ub - a, vc + bb, z)]
            core = P(ub, vc, (base + zc) / 2)
            rings = [sq(0.45, 0.45, base), sq(0.45, 0.45, zc - 2.0), sq(0.6, 1.0, zc - 1.1)]
            for r0, r1 in zip(rings, rings[1:]):
                for q in range(4):
                    C.out(f, [r0[q], r0[(q + 1) % 4], r1[(q + 1) % 4], r1[q]], PIER, core)
    # the abutments: the ramps' end walls under the deck's ends, with pilasters and a bearing shelf
    for e in (1, -1):
        ua = e * abut
        C.out(f, [P(ua, -face, zr - 0.4), P(ua, face, zr - 0.4), P(ua, face, z_top(ua)), P(ua, -face, z_top(ua))], WALL, P(ua + e, 0.0, zr))
        if not low:
            box_uv(f, ua, ua - e * 0.8, -face + 0.2, face - 0.2, z_bot(ua) - 0.7, z_bot(ua), PIER, bottom=True)
            for vc in (-7.4, -2.6, 2.6, 7.4):
                box_uv(f, ua, ua - e * 0.6, vc - 0.7, vc + 0.7, zr - 0.4, z_bot(ua) - 0.7, PIER, top=False)
    f.done()

    # ------------------------------------------------------------------------------------------ the ramps
    m = A.Builder("cut-ramps")
    for e in (1, -1):
        UR = [e * u for u in C.frange(abut, nose, 6.0)]
        for v0, v1 in ((-face, -e_out), (-e_in, e_in), (e_out, face)):
            ribbon(m, UR, v0, v1, z_top, DECKC)
        for sg in (1, -1):
            face_v(m, UR, sg * face, lambda u, sg=sg: min(zg(u, sg), z_top(u)) - 0.4, z_top, WALL, 0.0)
    m.done()

    # ------------------------------------------------------------------------------------------ parapets and the median
    k = A.Builder("cut-parapets")
    UA = sorted(set(C.frange(-nose + 2.0, nose - 2.0, 6.0) + [-abut, abut] + [float(x) for x in fly["bents"]]))
    for sg in (1, -1):
        if low:
            curb(k, UA, sg * (face - 0.3), sg * face, z_top, 1.0, PARAPET)
        else:
            curb(k, UA, sg * (face - 0.4), sg * face, z_top, 0.5, PARAPET)
            railing(k, [P(u, sg * (face - 0.2), z_top(u) + 0.5) for u in UA], rails=(0.28, 0.56), every=3.0)
    curb(k, UA, -0.3, 0.3, z_top, 0.8, PARAPET)                      # the median barrier
    k.done()

    # ------------------------------------------------------------------------------------------ the gores
    # (draped) the islands between a carriageway and its slip road, from the ramp's nose to where they part
    if not low:
        gi = A.Builder("drape_cut-gores")
        for poly in fly.get("gores", []):
            h = len(poly) // 2
            a, c = poly[:h], poly[h:][::-1]
            for i in range(h - 1):
                C.up(gi, [P(a[i][0], a[i][1], 0.17), P(a[i + 1][0], a[i + 1][1], 0.17), P(c[i + 1][0], c[i + 1][1], 0.17), P(c[i][0], c[i][1], 0.17)], PAVED)
                mid = P((a[i][0] + c[i][0]) / 2, (a[i][1] + c[i][1]) / 2, 0.08)
                for q in (a, c):
                    C.out(gi, [P(q[i][0], q[i][1], 0.0), P(q[i + 1][0], q[i + 1][1], 0.0), P(q[i + 1][0], q[i + 1][1], 0.17), P(q[i][0], q[i][1], 0.17)], PAVED, mid)
        gi.done()

    # ------------------------------------------------------------------------------------------ lamp posts on the parapets
    if not low:
        lamp = A.template_mesh("cutk_lamp", C.box_tris(-0.07, -0.07, 0.0, 0.07, 0.07, 8.5) + C.box_tris(0.0, -0.04, 8.4, 2.4, 0.04, 8.5)
                               + C.box_tris(1.9, -0.16, 8.28, 2.6, 0.16, 8.42), STEEL)
        o, vx = S.at(0.0, 0.0), S.at(1.0, 0.0)                      # the direction of +v in the model's axes
        av = math.atan2(vx[1] - o[1], vx[0] - o[0])
        for i, u in enumerate(C.frange(-nose + 22.0, nose - 22.0, 34.0)):
            sg = 1 if i % 2 == 0 else -1
            lamps.append((lamp, P(u, sg * (face - 0.2), z_top(u) + 0.5), av + (math.pi if sg > 0 else 0.0), (1.0, 1.0, 1.0)))

    if low:
        A.export("cut-ako-adjei-low")
    else:
        A.instances("cutk_posts", posts)
        A.instances("cutk_gposts", gposts)
        A.instances("cutk_lamps", lamps)
        A.export("cut-ako-adjei", gpu_instances=True)


build(low=False)
build(low=True)
