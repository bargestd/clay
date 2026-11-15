"""The Caprice culvert, Accra: Nsawam Road (N6) over the Odaw on a five-cell box culvert, flush with the street.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/caprice_culvert.py

Kobina, 8 Nov 2026: "the bridge that passes over the Storm drain at Alajo, carprice [Caprice]. is totally broken"; 10 Nov,
of the first models: "your initial models were shit. do a good job". This is the second: the first was a thin slab on
stubby legs, read in the game as a little bridge, not the box culvert that is there.

References (Google Street View Aug 2024 from Nsawam Link and from both carriageways on it, the satellite;
docs/hero/interchanges/caprice-notes.md; pictures in docs/screens/interchanges/refs/caprice): a box culvert under the
level road, its faces parallel to the road and its barrels skewed to the south-west with the drain; five cells about
4.4 m wide along the face with chamfered top corners, between square wall piers 0.7 m thick that run the barrels'
whole length; at each face a plain headwall about 1.05 m deep, in two bands (the slab's edge and a deeper lip with a
shadow line between), a low kerb upstand on it and a galvanised tube railing (posts about every 2 m, two rails); the
piers' noses show a cap band under the lip; at its ends the outer walls meet the channel's walls; brown water stains
up the piers, and piles of driftwood and plastic on every pier nose upstream.

Laid on the game's drain (its line and 27 m width, world.json drain_odaw_21/22, floor 4 m under the road), not the
surveyed one, so the outer walls meet the channel's walls and the cells stand on its floor; the road over it is the
packs' (a bare deck, pipeline viaducts.BARE), the ground beside it the terrain.

A low version (caprice-culvert-low.glb) is drawn on Low and Medium and is the game's collision (col "low"): the piers,
the outer walls, the soffit, the faces, the railings as solid upstands.
"""
import json
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
import cutting as C  # noqa: E402

# (world metres; the model's are from the site's anchor, heights from its ground: the road's level)
DRAIN = ((320.9, -2695.5), (284.7, -2715.8))     # the game's drain line under the road (world.json drain_odaw_21/22)
DRAIN_W = 27.0                                  # its width across the top there (its walls at +-13.5)
ROAD_HEADING = 168.0                            # Nsawam Road at the crossing (degrees from north): the faces' line
FACES = ((318.6, -2696.4), (285.9, -2715.1))    # a point on each face where the drain line crosses it: east, west
FLOOR = -4.0                                    # the drain's floor (its depth `d`)
SOFFIT = -0.6                                   # the slab's underside in the barrels
LIP = -0.85                                     # the headwall's lip at each face (the fascia's bottom; with the upstand
                                                # a band about 1.1 m deep, as on the street; the game's drain is 4 m deep
                                                # where the real one is 4-4.5, so the cells keep their height over the water)
LIP_D = 0.45                                    # how far the lip runs in from the face
BAND = -0.35                                    # the slab's edge band: from the road to here, 4 cm proud of the lip below
CELL, PIER, CELLS = 4.0, 0.7, 5                 # clear width and pier, square to the flow
HAUNCH = 0.3
UP_H, UP_W = 0.25, 0.3                          # the kerb upstand on each face
RAILS = (0.22, 0.6, 1.0)                        # the railing's three rails over the upstand's top (Street View: both faces)
STAIN = 1.1                                     # the water's stain up the piers and walls, over the floor
TOP = -0.02                                     # the culvert's top beside the road (the road's deck stands 7 cm over the datum)
PAD = -0.15                                     # the ground laid under the culvert's footprint beside the road (the
                                                # drain's pieces there have no coping, their rim 3 cm over the bank: it
                                                # stays under the top; at -0.25 the terrain's 7.8 m mesh took the road's
                                                # edge lanes 10 cm down with it)
DATUM = 7.42                                    # the heightmap's ground at the anchor (the road's level there)


# the road's edges over the culvert as the game lays them (measured in the game, 10 Nov 2026: where its surfaces are):
# the SB carriageway's west edge and the NB's east edge, each a line through two points (world metres)
SB_WEST = ((289.75, -2694.0), (295.25, -2727.0))
NB_EAST = ((314.75, -2694.0), (318.5, -2715.0))
# the game's drain line beyond each face (world.json drain_odaw_21 and drain_odaw_22), from the face outward
UPSTREAM = ((318.77, -2697.2), (320.88, -2695.49), (327.39, -2688.9), (334.95, -2677.63), (339.97, -2668.93))
DOWNSTREAM = ((285.9, -2715.1), (284.71, -2715.85), (273.17, -2725.76))
BANK = -0.05                                    # the ground beside the channel there (Street View: level with the road)


def strip(line, half):
    """a band `half` metres either side of a polyline: its right side out, its left side back"""
    rs, ls = [], []
    for i, p in enumerate(line):
        ds = []
        if i > 0:
            ds.append((p[0] - line[i - 1][0], p[1] - line[i - 1][1]))
        if i < len(line) - 1:
            ds.append((line[i + 1][0] - p[0], line[i + 1][1] - p[1]))
        dx, dy = sum(d[0] / math.hypot(*d) for d in ds), sum(d[1] / math.hypot(*d) for d in ds)
        dl = math.hypot(dx, dy)
        nx, ny = dy / dl, -dx / dl                           # right of travel
        rs.append((p[0] + nx * half, p[1] + ny * half)); ls.append((p[0] - nx * half, p[1] - ny * half))
    return rs + ls[::-1]


def hull(pts):
    """the convex hull of `pts`, anticlockwise"""
    pts = sorted(set((round(x, 2), round(y, 2)) for x, y in pts))
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, hi = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(hi) >= 2 and cross(hi[-2], hi[-1], p) <= 0:
            hi.pop()
        hi.append(p)
    return lo[:-1] + hi[:-1]


def clip(poly, a, b, keep_right: bool):
    """the part of convex `poly` on one side of the line a -> b (right of travel, or left)"""
    side = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
    out = []
    for i in range(len(poly)):
        p, q = poly[i], poly[(i + 1) % len(poly)]
        sp, sq = side(p), side(q)
        ip, iq = (sp <= 0) if keep_right else (sp >= 0), (sq <= 0) if keep_right else (sq >= 0)
        if ip:
            out.append(p)
        if ip != iq:
            t = sp / (sp - sq)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


def write_ground(S, foot, f, road, channel) -> None:
    """blender/sites/caprice-culvert-ground.json for the roads stage (pipeline grounds.py). The heightmap holds the real
    channel's hollow and it spills under the N6 from y -2680 to -2703: the SB carriageway lay 3-4 m down in it, the NB 2
    m, and the ground stood up to 8 cm over the road's deck in wedges. Laid: the road's level ground south of the hollow
    (a pad at the road's level, -2700 to -2740), the road's own levels north of it (spot heights at -2671, read from the
    ground there: it climbs north, its west side higher), a ramp between; and under the culvert's footprint 0.25 m under
    the road (the smaller pad holds where they overlap); the channel's banks beyond each face level (`channel`: the
    drain reads its floor from them)"""
    ax, ay = S["anchor"]
    W = lambda pts: [[round(x - ax, 2), round(y - ay, 2)] for x, y in pts]
    pads = [pc for pc in foot if len(pc) >= 3]             # (the pieces beside the road)
    level = [(284.0, -2700.0), (322.0, -2700.0), (329.0, -2740.0), (291.0, -2740.0)]
    north = [(281.0, -2671.0, 8.36), (290.4, -2671.0, 8.18), (303.0, -2671.0, 7.57), (312.0, -2671.0, 7.34)]
    ring = [(276.0, -2665.0), (317.0, -2665.0), (318.0, -2698.0), (334.0, -2746.0), (286.0, -2746.0)]
    # (and round the channel's banks, 6 m out: the feather's 5 m and one to spare)
    ring = hull([tuple(p) for p in W(ring)] + [(x + 6.0 * math.cos(k * math.pi / 4), y + 6.0 * math.sin(k * math.pi / 4))
                                               for pc in channel for x, y in pc for k in range(8)])
    # (a corner every 8 m, the terrain mesh's spacing: the boundary's corners take the ground's height there ("rim"),
    # and with 48 m between them one triangle spanned both carriageways south of the culvert and carried the NB's
    # higher ground over the SB: a 0.35 m bump)
    fine = []
    for i, p in enumerate(ring):
        q = ring[(i + 1) % len(ring)]
        k = max(1, math.ceil(math.dist(p, q) / 8.0))
        fine += [(p[0] + (q[0] - p[0]) * j / k, p[1] + (q[1] - p[1]) * j / k) for j in range(k)]
    ring = fine
    design = {"id": "caprice-culvert", "anchor": S["anchor"], "datum": DATUM, "feather": 5.0, "rim": "ground",
              "note": "the N6 at the Caprice culvert laid at its own level over the heightmap's hollow of the Odaw, and the "
                      "culvert's footprint 0.25 m under the road (blender/landmarks/caprice_culvert.py; Kobina, 8 and 10 Nov "
                      "2026: \"totally broken\")",
              "boundary": [[round(x, 2), round(y, 2)] for x, y in ring],
              "pads": [{"poly": W(level), "z": -0.02}, {"poly": [[round(x, 2), round(y, 2)] for x, y in road], "z": -0.02}]
                      + [{"poly": [[round(x, 2), round(y, 2)] for x, y in pc], "z": PAD} for pc in pads]
                      + [{"poly": [[round(x, 2), round(y, 2)] for x, y in pc], "z": BANK} for pc in channel],
              "points": [[round(x - ax, 2), round(y - ay, 2), round(z - DATUM, 2)] for x, y, z in north]}
    out = A.ROOT / "blender/sites/caprice-culvert-ground.json"
    out.write_text(json.dumps(design, separators=(",", ":")))
    print(f"wrote {out.relative_to(A.ROOT)}")


def build(low: bool) -> None:
    A.reset()
    S = A.site("caprice-culvert")
    ax, ay = S["anchor"]
    CONC = A.op("concrete", "#aaa69c", rough=0.92, wear=0.75)        # the faces: weathered grey
    INNER = A.op("concrete", "#8c887f", rough=0.95, wear=0.55)       # the barrels' walls and soffit, in shade
    STAINED = A.op("concrete", "#6e6457", rough=0.97, wear=0.4)      # the water's brown stain low on piers and walls
    CAPM = A.op("concrete", "#b4b0a6", rough=0.9, wear=0.6)          # the piers' cap bands, a little lighter
    STEEL = A.op("metal", "#6f665d", rough=0.7, metal=0.35, wear=0.6)        # the railing: dull grey-brown tube, weathered
    DEBRIS = A.op("render", "#7d6c55", rough=1.0, wear=0.2)           # driftwood piled on the pier noses
    LITTER = A.op("render", "#b9b2a2", rough=0.8, wear=0.1)           # and the bags and bottles caught in it
    TOPM = A.op("concrete", "#a19d95", rough=0.93, wear=0.55)         # the east footway: worn concrete
    PAVE = A.op("brick", "#8f897f", rough=0.92, wear=0.55)            # the west apron: small dusty pavers in rows (Street View, Aug 2024)
    L = lambda p: (p[0] - ax, p[1] - ay)
    (d0x, d0y), (d1x, d1y) = L(DRAIN[0]), L(DRAIN[1])
    dl = math.hypot(d1x - d0x, d1y - d0y)
    u = ((d1x - d0x) / dl, (d1y - d0y) / dl)                 # along the barrels, east face to west (south-west)
    n = (-u[1], u[0])                                        # across them (left of the flow: south-east)
    h = math.radians(ROAD_HEADING)
    f = (math.sin(h), math.cos(h))                           # along the faces (the road, south)
    faces = [L(p) for p in FACES]
    c0_line = d0x * n[0] + d0y * n[1]

    def on_face(k, c, s=0.0):
        """the point of face k at `c` metres across the flow from the drain's line, moved `s` metres along the barrel
        into it (from the east face: +u, from the west: -u)"""
        fx, fy = faces[k]
        t = (c - (fx * n[0] + fy * n[1] - c0_line)) / (f[0] * n[0] + f[1] * n[1])
        sg = 1.0 if k == 0 else -1.0
        return (fx + f[0] * t + u[0] * s * sg, fy + f[1] * t + u[1] * s * sg)

    mid = lambda c: ((on_face(0, c)[0] + on_face(1, c)[0]) / 2, (on_face(0, c)[1] + on_face(1, c)[1]) / 2)
    half = DRAIN_W / 2
    inner = (CELLS * CELL + (CELLS - 1) * PIER) / 2           # the cells' outer sides, across the flow
    cells = [(-inner + k * (CELL + PIER), -inner + k * (CELL + PIER) + CELL) for k in range(CELLS)]
    piers = [(c1, c1 + PIER) for _, c1 in cells[:-1]]
    walls = [(-half, -inner), (inner, half)]                  # the outer walls, out to the channel's walls

    b = A.Builder("cap-culvert")

    # ---- the culvert's top between the faces, across the drain: the paved ground beside the road (under it the road's
    # deck). The drain's opening takes the terrain away there (src/gen/drains.ts: its mask), so without it the cells
    # showed from above; under it the ground is laid 0.3 m down (the ground design below), so neither the terrain nor
    # the drain's copings come up through the road or the top (Kobina's "totally broken": the terrain stood up to
    # 8 cm over the road's deck there in wedges)
    # (2 m past the drain's walls each way: over the ground laid down for its copings)
    foot = [on_face(0, -half - 2.0), on_face(0, half + 2.0), on_face(1, half + 2.0), on_face(1, -half - 2.0)]
    # (beside the road only, from each face to the road's edge and 10 cm under it: where the road's own surfaces lay
    # lower, the top covered them)
    sbw = [L(p) for p in SB_WEST]
    nbe = [L(p) for p in NB_EAST]
    ext = lambda p, q, k: ((p[0] + (q[0] - p[0]) * k), (p[1] + (q[1] - p[1]) * k))
    sbw = (ext(sbw[0], sbw[1], -3.0), ext(sbw[0], sbw[1], 4.0))
    nbe = (ext(nbe[0], nbe[1], -3.0), ext(nbe[0], nbe[1], 4.0))
    shift = lambda line, d: tuple((p[0] - f[1] * d, p[1] + f[0] * d) for p in line)    # (d > 0: east)
    west = clip(foot, *shift(sbw, 0.1), keep_right=True)     # (the road runs south along the line: west is its right)
    east = clip(foot, *shift(nbe, -0.1), keep_right=False)
    for piece, pm in ((west, PAVE), (east, TOPM)):
        if len(piece) < 3:
            continue
        C.up(b, [(x, y, TOP) for x, y in piece], pm)
        pcx, pcy = sum(p[0] for p in piece) / len(piece), sum(p[1] for p in piece) / len(piece)
        for i in range(len(piece)):
            p0, p1 = piece[i], piece[(i + 1) % len(piece)]
            C.out(b, [(p0[0], p0[1], PAD - 0.05), (p1[0], p1[1], PAD - 0.05), (p1[0], p1[1], TOP), (p0[0], p0[1], TOP)], TOPM, (pcx, pcy, -0.5))
    # (and between the carriageways, 12 cm under the road: the two decks do not meet over the drain, and through the
    # slot between them the drain showed from the road; look check 14 Nov)
    middle = clip(clip(foot, *shift(sbw, 0.1), keep_right=False), *shift(nbe, -0.1), keep_right=True)
    if len(middle) >= 3:
        C.up(b, [(x, y, -0.05) for x, y in middle], PAVE)
    if not low:
        # (the ground laid down 2 m past the drain's walls each way across it and half a metre past each face: the
        # drain's copings stand on it, and at its edge one showed through the road as a thin line)
        # (only beside the road: under it the ground stays at the road's level, the road's deck being laid on it: the
        # whole footprint lowered took the road 25 cm down with it)
        wide = [on_face(0, -half - 2.0, -0.5), on_face(0, half + 2.0, -0.5), on_face(1, half + 2.0, -0.5), on_face(1, -half - 2.0, -0.5)]
        sbw_, nbe_ = [L(p) for p in SB_WEST], [L(p) for p in NB_EAST]
        ext_ = lambda p, q, k: ((p[0] + (q[0] - p[0]) * k), (p[1] + (q[1] - p[1]) * k))
        sbw_ = (ext_(sbw_[0], sbw_[1], -3.0), ext_(sbw_[0], sbw_[1], 4.0))
        nbe_ = (ext_(nbe_[0], nbe_[1], -3.0), ext_(nbe_[0], nbe_[1], 4.0))
        # (and the road between them a pad of its own at the road's level: left to the ground's triangles, the road
        # north of the level pad took the lowered pieces' corners on both sides and sagged 25 cm at the north face;
        # the lowered pieces 0.3 m back from the road's edges, so no corner of theirs stands on one of the road's)
        def moved(a, b, k):
            ex, ey = b[0] - a[0], b[1] - a[1]
            el = math.hypot(ex, ey)
            nx, ny = ey / el * k, -ex / el * k                # k > 0: to the right of a -> b
            return (a[0] + nx, a[1] + ny), (b[0] + nx, b[1] + ny)
        road = clip(clip(wide, *sbw_, keep_right=False), *nbe_, keep_right=True)
        # (the channel beyond each face: the heightmap holds the real channel as a broad V, 3 m at its middle and the
        # ground's 7.4 m some 20 m out, and the game's drain reads its banks from it: both fell into it here and the bed
        # dropped 3 m, upstream and at the west face. Its banks laid level, from 0.8 m past each face (the pieces above
        # end at 0.5) along the game's line, 35 m upstream and 17 m down, 2 m past its walls. Upstream it runs on to
        # the line's next node: ended at 25 m, the drain's stations just beyond lost the hollow 16 m down that had set
        # their floor, and took it 4 m under a low bank: 1.2 m lower than before)
        up = strip([L(p) for p in (UPSTREAM[0],) + UPSTREAM[2:]], half + 2.0)
        up[0], up[-1] = on_face(0, half + 2.0, -0.8), on_face(0, -half - 2.0, -0.8)
        dn = strip([L(p) for p in (DOWNSTREAM[0], DOWNSTREAM[2])], half + 2.0)
        dn[0], dn[-1] = on_face(1, -half - 2.0, -0.8), on_face(1, half + 2.0, -0.8)
        write_ground(S, [clip(wide, *moved(*sbw_, 0.3), keep_right=True), clip(wide, *moved(*nbe_, -0.3), keep_right=False)], f, road,
                     [up, dn])

    def prism(c0, c1, z0, z1, mat, s0=0.0, s1=0.0, lo_mat=None):
        """a solid between the faces across [c0, c1] (s0, s1: in from each face), its sides and its two ends; below
        STAIN over the floor its sides in `lo_mat`"""
        q = [on_face(0, c0, s0), on_face(0, c1, s0), on_face(1, c1, s1), on_face(1, c0, s1)]
        cx, cy = sum(p[0] for p in q) / 4, sum(p[1] for p in q) / 4
        bands = [(z0, z1, mat)] if lo_mat is None or low else [(z0, FLOOR + STAIN, lo_mat), (FLOOR + STAIN, z1, mat)]
        for za, zb, m in bands:
            for i in range(4):
                p0, p1 = q[i], q[(i + 1) % 4]
                C.out(b, [(p0[0], p0[1], za), (p1[0], p1[1], za), (p1[0], p1[1], zb), (p0[0], p0[1], zb)], m, (cx, cy, (za + zb) / 2))
        return q

    # ---- the wall piers and the outer walls, the barrels' whole length
    for c0, c1 in piers:
        prism(c0, c1, FLOOR - 0.3, SOFFIT, INNER if not low else CONC, lo_mat=STAINED)
    for c0, c1 in walls:
        prism(c0, c1, FLOOR - 0.3, SOFFIT, INNER if not low else CONC, lo_mat=STAINED)

    # ---- each cell: the soffit, the chamfered top corners, the lip at each face
    for c0, c1 in cells:
        if low:
            q = [on_face(0, c0), on_face(0, c1), on_face(1, c1), on_face(1, c0)]
            C.up(b, [(x, y, SOFFIT) for x, y in q], CONC, down=True)
            continue
        q = [on_face(0, c0 + HAUNCH, LIP_D), on_face(0, c1 - HAUNCH, LIP_D), on_face(1, c1 - HAUNCH, LIP_D), on_face(1, c0 + HAUNCH, LIP_D)]
        C.up(b, [(x, y, SOFFIT) for x, y in q], INNER, down=True)
        mx, my = mid((c0 + c1) / 2)
        for ca, cb in ((c0, c0 + HAUNCH), (c1, c1 - HAUNCH)):
            pa0, pa1 = on_face(0, ca, LIP_D), on_face(1, ca, LIP_D)
            pb0, pb1 = on_face(0, cb, LIP_D), on_face(1, cb, LIP_D)
            C.out(b, [(pa0[0], pa0[1], SOFFIT - HAUNCH), (pa1[0], pa1[1], SOFFIT - HAUNCH), (pb1[0], pb1[1], SOFFIT), (pb0[0], pb0[1], SOFFIT)],
                  INNER, (mx, my, FLOOR + 1.0))
        for k in (0, 1):
            # the lip: under it, and its back face up to the soffit (the chamfers stop against it)
            p0, p1 = on_face(k, c0), on_face(k, c1)
            i0, i1 = on_face(k, c0, LIP_D), on_face(k, c1, LIP_D)
            C.up(b, [(p0[0], p0[1], LIP), (p1[0], p1[1], LIP), (i1[0], i1[1], LIP), (i0[0], i0[1], LIP)], CONC, down=True)
            C.out(b, [(i0[0], i0[1], LIP), (i1[0], i1[1], LIP), (i1[0], i1[1], SOFFIT), (i0[0], i0[1], SOFFIT)], INNER, (mx, my, FLOOR + 1.0))

    # ---- each face: the headwall in two bands across its whole length, the piers' and walls' noses, the cap bands
    for k in (0, 1):
        sg = 1.0 if k == 0 else -1.0
        outward = (-u[0] * sg, -u[1] * sg)
        e0, e1 = on_face(k, -half - 1.0), on_face(k, half + 1.0)
        cx, cy = (e0[0] + e1[0]) / 2 - outward[0], (e0[1] + e1[1]) / 2 - outward[1]
        # (the lower band over the cells; the edge band 4 cm proud above it, its underside the shadow line)
        C.out(b, [(e0[0], e0[1], LIP), (e1[0], e1[1], LIP), (e1[0], e1[1], BAND), (e0[0], e0[1], BAND)], CONC, (cx, cy, -0.6))
        if low:
            C.out(b, [(e0[0], e0[1], BAND), (e1[0], e1[1], BAND), (e1[0], e1[1], 0.0), (e0[0], e0[1], 0.0)], CONC, (cx, cy, -0.2))
        else:
            o = 0.04
            f0, f1 = (e0[0] + outward[0] * o, e0[1] + outward[1] * o), (e1[0] + outward[0] * o, e1[1] + outward[1] * o)
            C.out(b, [(f0[0], f0[1], BAND), (f1[0], f1[1], BAND), (f1[0], f1[1], 0.0), (f0[0], f0[1], 0.0)], CONC, (cx, cy, -0.2))
            C.up(b, [(e0[0], e0[1], BAND), (e1[0], e1[1], BAND), (f1[0], f1[1], BAND), (f0[0], f0[1], BAND)], CONC, down=True)
        # the ends of the face past the channel's walls: down to the ground behind (the road's level), closed
        for c_end, c_in in ((-half - 1.0, -half), (half + 1.0, half)):
            pa, pb = on_face(k, c_end), on_face(k, c_in)
            C.out(b, [(pa[0], pa[1], FLOOR + 1.5), (pb[0], pb[1], FLOOR + 1.5), (pb[0], pb[1], LIP), (pa[0], pa[1], LIP)], CONC, (cx, cy, -1.5))
        if low:
            continue
        # the piers' cap bands at the face: 0.3 m under the lip, 6 cm proud on three sides, 0.5 m into the barrel
        for c0, c1 in piers:
            ca, cb = c0 - 0.06, c1 + 0.06
            q = [on_face(k, ca, -0.06), on_face(k, cb, -0.06), on_face(k, cb, 0.5), on_face(k, ca, 0.5)]
            qx, qy = sum(p[0] for p in q) / 4, sum(p[1] for p in q) / 4
            for i in range(4):
                p0, p1 = q[i], q[(i + 1) % 4]
                C.out(b, [(p0[0], p0[1], LIP - 0.3), (p1[0], p1[1], LIP - 0.3), (p1[0], p1[1], LIP), (p0[0], p0[1], LIP)], CAPM, (qx, qy, LIP - 0.15))
            C.up(b, [(p[0], p[1], LIP - 0.3) for p in q], CAPM, down=True)

    # ---- the kerb upstands and the railings along both faces
    posts = []
    post = None if low else A.template_mesh("cap_post", C.box_tris(-0.03, -0.03, 0.0, 0.03, 0.03, RAILS[-1] + 0.04), STEEL)
    for k in (0, 1):
        sg = 1.0 if k == 0 else -1.0
        e0, e1 = on_face(k, -half - 1.0), on_face(k, half + 1.0)
        fr, ln = A.frame_of(e0, e1)
        side = 1.0 if (fr[2][0] * -u[0] * sg + fr[2][1] * -u[1] * sg) > 0 else -1.0      # the frame's normal: outwards?
        # (its outer face flush with the edge band's: 4 cm out from the face)
        up_h = UP_H if not low else 1.1
        d_out, d_in = side * 0.04, side * (0.04 - UP_W)
        b.obox(fr, 0.0, ln, min(d_out, d_in), max(d_out, d_in), 0.0 - 0.06, up_h, CONC)
        if not low:
            pts = [(e0[0] + (e1[0] - e0[0]) * i / 14 + fr[2][0] * side * (0.04 - UP_W / 2),
                    e0[1] + (e1[1] - e0[1]) * i / 14 + fr[2][1] * side * (0.04 - UP_W / 2), up_h) for i in range(15)]
            C.railing(b, posts, post, pts, STEEL, rails=RAILS, every=2.0)

    # ---- the driftwood and plastic piled on each pier's nose upstream (east face): Street View (Aug 2024, sv_21) shows
    # on every pier a tangled heap of sticks and branches leaning on the nose, 1.5-2 m over the water, bags and
    # bottles caught in it, and plastic washed up in a low heap beside. Made of sticks (thin square prisms) on a dark
    # core, the plastic as small flattened boxes in the bags' colours (they were smooth brown pyramids: read as rocks)
    if not low:
        R = random.Random(21)
        WOOD = A.op("wood", "#776a58", rough=1.0, wear=0.2)
        WOOD2 = A.op("wood", "#a09381", rough=1.0, wear=0.35)                 # (bleached sticks)
        BAGS = [A.op("render", c, rough=0.8, wear=0.15) for c in ("#d9d4c8", "#c4bdae", "#aaa395", "#d9d4c8", "#bfb8a8",
                                                                  "#5d708a", "#b48a62", "#3a3836", "#7d8a63", "#97625a")]
        cr = lambda a, b: (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
        unit = lambda v: tuple(x / math.sqrt(sum(y * y for y in v)) for x in v)

        def crumple(c, ax3, rx, ry, rz, mat):
            """a crumpled bag: an octahedron squashed flat, its corners jittered"""
            s1 = unit(cr(ax3, (0.0, 0.0, 1.0)))
            s2 = cr(ax3, s1)
            V = [tuple(c[m] + d[m] * r * R.uniform(0.7, 1.15) for m in range(3))
                 for d, r in ((ax3, rx), (tuple(-x for x in ax3), rx), (s1, ry), (tuple(-x for x in s1), ry), (s2, rz), (tuple(-x for x in s2), rz))]
            for i, j in ((0, 2), (2, 1), (1, 3), (3, 0)):
                for k in (4, 5):
                    C.out(b, [V[i], V[j], V[k]], mat, c)

        def stick(p0, p1, t, mat):
            ax3 = unit((p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]))
            s1 = unit(cr(ax3, (0.0, 0.0, 1.0) if abs(ax3[2]) < 0.9 else (1.0, 0.0, 0.0)))
            s2 = cr(ax3, s1)
            c = tuple((p0[m] + p1[m]) / 2 for m in range(3))
            hl = math.dist(p0, p1) / 2
            for j, k in ((1, 0), (-1, 0), (0, 1), (0, -1)):            # (the sides only: the ends are too small to see)
                P = lambda i, jj, kk: tuple(c[m] + ax3[m] * hl * i + s1[m] * t * jj + s2[m] * t * kk for m in range(3))
                if j:
                    f = [P(-1, j, -1), P(1, j, -1), P(1, j, 1), P(-1, j, 1)]
                else:
                    f = [P(-1, -1, k), P(1, -1, k), P(1, 1, k), P(-1, 1, k)]
                C.out(b, f, mat, c)

        def core(px, py, w, ht, mat, k):
            """a low ragged mound (the pile's dark inside, so it is not see-through)"""
            ring = []
            for j in range(9):
                a = 2 * math.pi * j / 9
                rr = w * (0.75 + 0.3 * math.sin(3 * a + k) * math.cos(2 * a - k))
                ring.append((px + n[0] * math.cos(a) * rr + u[0] * math.sin(a) * rr * 0.8,
                             py + n[1] * math.cos(a) * rr + u[1] * math.sin(a) * rr * 0.8))
            top = (px, py, FLOOR + 0.3 + ht)
            for j in range(9):
                p0, p1 = ring[j], ring[(j + 1) % 9]
                C.out(b, [(p0[0], p0[1], FLOOR + 0.3), (p1[0], p1[1], FLOOR + 0.3), top], mat, (px, py, FLOOR))

        def pile(cm, w, ht, k):
            mid = on_face(0, cm, -0.25 - 0.45 * w)
            core(mid[0], mid[1], w * 0.9, ht * 0.55, DEBRIS, k)
            for i in range(44):
                c = cm + R.uniform(-w, w) * 0.9
                foot = on_face(0, c, -R.uniform(0.4, 1.25 * w + 0.6))
                z0 = FLOOR + R.uniform(0.25, 0.5)
                if i % 2 == 0:
                    # (leaning on the nose, the heads spread over it and up it)
                    head = on_face(0, cm + R.uniform(-0.6, 0.6), -R.uniform(0.05, 0.6))
                    z1 = FLOOR + 0.4 + ht * R.uniform(0.35, 1.0) * (1.0 - 0.3 * abs(c - cm) / w)
                else:
                    # (lying across the heap, every way)
                    a, ln = R.uniform(0, 2 * math.pi), R.uniform(0.8, 2.2)
                    q = on_face(0, cm + R.uniform(-0.7, 0.7) * w, -R.uniform(0.3, 1.1 * w))
                    zq = FLOOR + 0.4 + ht * R.uniform(0.1, 0.6) * (1.0 - 0.4 * abs(c - cm) / w)
                    foot = (q[0] - math.cos(a) * ln / 2, q[1] - math.sin(a) * ln / 2)
                    head = (q[0] + math.cos(a) * ln / 2, q[1] + math.sin(a) * ln / 2)
                    z0, z1 = zq + R.uniform(-0.3, 0.1), zq + R.uniform(-0.1, 0.3)
                stick((foot[0], foot[1], z0), (head[0], head[1], z1), R.uniform(0.03, 0.075), WOOD if R.random() < 0.7 else WOOD2)
            for _ in range(26):
                # (bags and bottles caught among them: low on the heap, on its upstream side)
                c = cm + R.uniform(-w, w) * 0.85
                q = on_face(0, c, -R.uniform(0.3, 1.15 * w))
                z = FLOOR + 0.4 + ht * R.uniform(0.0, 0.55) * (1.0 - 0.5 * abs(c - cm) / w)
                yaw, tilt = R.uniform(0, 2 * math.pi), R.uniform(-0.6, 0.6)
                ax3 = unit((math.cos(yaw) * math.cos(tilt), math.sin(yaw) * math.cos(tilt), math.sin(tilt)))
                crumple((q[0], q[1], z), ax3, R.uniform(0.12, 0.28), R.uniform(0.08, 0.2), R.uniform(0.03, 0.08), R.choice(BAGS))

        def washed(cm, w, k):
            """plastic washed up beside a pile: a low pale heap with bags on it"""
            q = on_face(0, cm, -1.2 - w)
            core(q[0], q[1], w, 0.35, LITTER, k)
            for _ in range(10):
                a, rr = R.uniform(0, 2 * math.pi), R.uniform(0.1, 0.9) * w
                x, y = q[0] + n[0] * math.cos(a) * rr + u[0] * math.sin(a) * rr, q[1] + n[1] * math.cos(a) * rr + u[1] * math.sin(a) * rr
                yaw = R.uniform(0, 2 * math.pi)
                ax3 = (math.cos(yaw), math.sin(yaw), 0.0)
                crumple((x, y, FLOOR + 0.32 + 0.35 * (1.0 - rr / w)), ax3, R.uniform(0.12, 0.3), R.uniform(0.08, 0.2), 0.05, R.choice(BAGS))

        for i, (c0, c1) in enumerate(piers):
            cm = (c0 + c1) / 2
            pile(cm, 1.1 + 0.3 * (i % 2), 1.5 + 0.5 * ((i + 1) % 2), i)
            washed(cm + (1.3 if i % 2 else -1.3), 0.7, i + 3)

    b.done()
    if low:
        A.export("caprice-culvert-low")
    else:
        A.instances("cap_posts", posts)
        A.export("caprice-culvert", gpu_instances=True)


build(low=False)
build(low=True)
