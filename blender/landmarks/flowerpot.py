"""The Flower Pot Interchange, Spintex Road, Accra: the viaduct over the Palace Mall roundabout, Spintex Road and the
motorway, its two ramps, its painted columns and pier caps, its sculptures.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/flowerpot.py

Kobina, 8 Nov 2026: "the spintex (flower pot flyover). will be nice if we have the beautiful ornaments and murals too".
9 Nov, of the first model: parapets across the lanes where the ramps meet the decks, a barrier left standing in the
road, the decks' ends open, the lane markings jumping sideways, spikes on the pier caps; "shoddy". 10 Nov: "your initial
models were shit. do a good job. visually inspect your work for defects on all sides at all angles". This is the third.

Built along the pipeline's designed lines (viaducts.py INTERCHANGES "flowerpot" `design` ->
blender/sites/flowerpot-routes.json: each carriageway's line, level and width; the decks 6.5 m either side of one median
line at one level, the motorway ramp leaving as a lane beside the northbound deck, the Shiashie ramp joining as a lane
beside the southbound deck). The road surfaces are the packs' bare decks; this builds what carries them.

From the references (Graphic Online's opening photos of 21 Nov 2024, flowerpot1-12; the satellite; Street View to Aug
2024; docs/hero/interchanges/flowerpot-notes.md, flowerpot-plan.md):
- one viaduct of two decks side by side, 26 m out to out, three lanes each, a concrete median barrier on the joint,
  F-shape parapets on the outer edges in grey concrete;
- under each parapet a cream edge, then a cream sloping wing and a flat cream soffit, 1.8 m deep (photo 8); deeper
  (2.5 m) over the one long span across the motorway, whose piers stand on its verges with hammerhead caps;
- bents of two round columns 1.5 m across, one under each deck, each under a plain square block cap about one and a
  half times as wide with a chamfered foot (photo 8), on bearings under the soffit; spans laid evenly, about 28 m, each
  bent clear of the roads under it;
- walled earth ramps where the decks come down (plain cast concrete), an abutment closing the fill under the first
  span; the parapets and the median barrier ramp down at their ends at grade instead of stopping square;
- the motorway ramp a lane beside the northbound deck to the gore (satellite), then a deck of its own on single
  columns; the Shiashie ramp a deck of its own until it lies beside the southbound deck;
- single-arm lamps on both outer parapets about every 30 m;
- from the Palace Mall roundabout to Spintex Road the columns painted with scenes of daily life and children's games on
  bold single colours, and their caps with wax-print and kente patterns (painted in the same spirit, not copied);
- a sage-green A-frame with gold pods on a white plinth in the roundabout; a dark-green flower pot between two blades
  on a stepped plinth under the decks.

Plain columns and lamp posts are instances. A low version (flowerpot-low.glb) is drawn on Low and Medium and is the
game's collision (col "low"): the decks, the columns and caps, plain 1.05 m walls for the parapets and the median
barrier, the walled fill and the abutments.
"""
import json
import math
import os
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
import cutting as C  # noqa: E402
import flyover as F  # noqa: E402
import murals as M  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
DEPTH = 1.8                     # a main deck: road to soffit
LONG_DEPTH = 2.5                # over the long span across the motorway
RAMP_DEPTH = 1.45
BEAR = 0.12                     # bearings between a cap and the soffit
EDGE = 0.75                     # deck beyond a carriageway's edge: the parapet's room
HALF = 6.5                      # a main carriageway's centre from the median line
FASCIA = 0.55                   # the deck's outer edge under the parapet
WING = 2.3                      # the sloped wing, edge to soffit
COL_R = 0.75                    # columns 1.5 m across
CAP_HALF, CAP_H, CAP_CH = 1.15, 1.3, 0.15     # square block caps: half their side, height, the chamfer at their foot
SPAN = 28.0
LOW_UP = 4.6                    # below this over the ground a deck is on walled fill, not on bents
PAINTED = (1650.0, 1850.0)      # the painted columns and caps: from the roundabout to Spintex Road (world y)
GREEN_Y = (1900.0, 2030.0)      # the green band on the northbound deck's east parapet, to the gore (world y)
GREEN_N1 = 185.0                # and on the motorway ramp's outer parapet to here (its chainage: 45 m past the gore)
AFRAME_Y = 1670.0               # the A-frame in the Palace Mall roundabout, on the median line (world y)
POT_Y = 1725.0                  # the flower pot under the decks, on the median line, about here (world y)
ISLAND_RING = 1349810062        # the Palace Mall roundabout, whose island lies under the decks
WALK_Y = (1700.0, 1830.0)       # the walkway under the decks, from the roundabout to Spintex Road (world y)
RAMPS = {"n1": "nb", "shiashie": "sb"}          # each ramp and the deck it leaves or joins (on the ramp's left)
MAINS = ("nb", "sb")
OTHER = {"nb": "sb", "sb": "nb"}
N1_ROADS = (1436994471, 390798096)              # the motorway's carriageways: one span over both, piers on the verges


# ------------------------------------------------------------------------------------------------ helpers
from interchange import (SURF, TOP_Z, END_RAMP, along, strip, stations, runs_of, snap, smooth, ring, tube, frustum,  # noqa: E402
                         nj_both, f_shape, end_ramp, layout, on_surface)


# ------------------------------------------------------------------------------------------------ the model
def build(low: bool) -> None:
    A.reset()
    site = json.load(open(os.environ.get("FP_ROUTES") or ROOT / "blender/sites/flowerpot-routes.json"))
    ax, ay = site["anchor"]
    PARA = A.op("concrete", "#aaa79f", rough=0.9, wear=0.45)          # parapets and barriers: grey concrete
    FASC = A.op("render", "#e9e0c8", rough=0.85, wear=0.35)           # the decks' edges under the parapets: cream
    SOFF = A.op("render", "#e3d9bf", rough=0.85, wear=0.3)            # wings and soffits: cream paint
    TOP = A.op("concrete", "#9c9a94", rough=0.92, wear=0.4)           # the slab beside the road (under the barriers)
    COL = A.op("render", "#ebe8e0", rough=0.85, wear=0.35)            # columns and caps where not painted: white
    BEARM = A.op("concrete", "#7f7c77", rough=0.9, wear=0.3)
    WALL = A.op("concrete", "#c4c0b6", rough=0.92, wear=0.5)          # the walled fill and the abutments
    STEEL = A.op("metal", "#9da3a6", rough=0.45, metal=0.75, wear=0.3)
    LED = A.op("lamp", "#eef3ff")
    PAINT = A.op("render", "#f1efe8", rough=0.7, wear=0.4)            # road paint on the slab (the gores' chevrons)
    roads = site["roads"]
    R = {k: F.Route(on_surface(v)) for k, v in site["routes"].items()}
    nb, sb = R["nb"], R["sb"]
    b = A.Builder("fp-structure")
    posts = []
    if not low:
        pole = A.template_mesh("fp_pole", frustum(0.11, 0.065, 0.0, 9.45, 10)
                               + tube((0.0, 0.0, 9.3), (0.0, 0.9, 9.62), 0.045) + tube((0.0, 0.9, 9.62), (0.0, 1.95, 9.72), 0.04), STEEL)
        head = A.template_mesh("fp_head", C.box_tris(-0.14, 1.75, 9.6, 0.14, 2.5, 9.74, bottom=True), LED)
    else:
        pole = head = None
    hw = lambda rt: (lambda s: rt.width(s) / 2)

    # ---- the other deck beside each main deck: the distance between their centres (positive on the left), where it
    # is near and at its level (None elsewhere); on a metre's grid
    def pair_of(name):
        rt, o = R[name], R[OTHER[name]]
        grid = []
        for s in np.arange(0.0, rt.L + 1.0, 1.0):
            x, y, z = rt.P(float(s), 0.0)
            so, d = o.near(x, y)
            ok = 0.0 < so < o.L and abs(o.road(so) - z) < 0.6 and 5.0 < d < 20.0
            grid.append(d if ok else None)
        return lambda s: grid[int(min(max(round(s), 0), len(grid) - 1))]
    dist = {n: pair_of(n) for n in MAINS}
    paired = {n: (lambda s, n=n: dist[n](s) is not None and abs(dist[n](s) - 2 * HALF) < 0.4) for n in MAINS}

    # ---- where each ramp lies against its deck: e(s) how far the ramp's centre is beyond the deck's outer edge
    # (negative: within it); the ramp is on the deck's right, the deck on the ramp's left
    def ramp_rel(rname):
        rt, mt = R[rname], R[RAMPS[rname]]

        def rel(s):
            x, y, z = rt.P(s, 0.0)
            sm, d = mt.near(x, y)
            near = abs(d) < 25.0 and abs(mt.road(sm) - z) < 1.5 and mt.up(sm) > 0.3
            return abs(d) - (mt.width(sm) / 2 + EDGE) if near else 1e9
        return rel
    rel = {r: ramp_rel(r) for r in RAMPS}
    # the gap between a ramp's carriageway and its deck's: about 0 where it is a lane beside it, negative while it
    # tapers into it, positive once it has parted
    gap = {r: (lambda s, r=r: rel[r](s) + EDGE - R[r].width(s) / 2) for r in RAMPS}

    # ---- where each ramp leaves or joins its deck: the corner (where its outer edge crosses the deck's) and the nose
    # (where its inner edge parts from the deck's). The deck's outer parapet stops at the corner and comes back at the
    # nose; the ramp's outer parapet runs on from the corner (Kobina, 10 Nov 2026: the deck's parapet ran on into the
    # ramp's lane and ended there square, "the concrete guard rail", the ramp's own starting beside it)
    def scan(rt, lo, hi, test, last=False):
        ss_ = np.arange(lo, hi, 0.1)
        return next((float(s) for s in (ss_[::-1] if last else ss_) if test(s)), None)
    ends = {}                       # ramp -> (corner, nose) on the ramp
    gaps = {}                       # deck -> [(s0, s1)] with no outer parapet
    for rname, mname in RAMPS.items():
        rt, mt, rl = R[rname], R[mname], rel[rname]
        hd = rt.width(0.0) / 2 + EDGE
        fork = rl(1.0) < rl(rt.L - 1.0)          # (a ramp leaving its deck is against it at its start)
        if fork:
            sx = scan(rt, 0.0, rt.L / 2, lambda s: rl(s) + hd >= 0.0)
            sn = scan(rt, 0.0, rt.L / 2, lambda s: rl(s) >= hd - 0.02)
        else:
            sx = scan(rt, rt.L / 2, rt.L, lambda s: rl(s) + hd >= 0.0, last=True)
            sn = scan(rt, rt.L / 2, rt.L, lambda s: rl(s) >= hd - 0.02, last=True)
        ends[rname] = (sx, sn, fork)
        if sx is None or sn is None:
            continue
        mx = mt.near(*rt.P(sx, -hd)[:2])[0]
        mn = mt.near(*rt.P(sn, hd - 0.25)[:2])[0]
        gaps.setdefault(mname, []).append((min(mx, mn) + (0.0 if fork else 0.3), max(mx, mn) - (0.3 if fork else 0.0)))
        print(f"  {rname}: corner {sx:.1f}, nose {sn:.1f}; {mname} without a parapet {min(mx, mn):.1f}-{max(mx, mn):.1f}")

    def ramp_on(mname, s):
        """whether a ramp's deck lies against this main deck's outer edge at s (between the corner and the nose: no
        parapet there)"""
        return any(g0 <= s <= g1 for g0, g1 in gaps.get(mname, []))

    # ---- the bents of the main viaduct, laid along the northbound deck: two columns on one line across the viaduct,
    # a third under a ramp where it lies beside a deck; one long span over the motorway
    def crossings(rt, ids):
        out = []
        for rd in roads:
            if rd["id"] not in ids or rd.get("up"):
                continue
            ln = rd["line"]
            for (x0, y0), (x1, y1) in zip(ln, ln[1:]):
                for k in range(len(rt.xy) - 1):
                    p, q = rt.xy[k], rt.xy[k + 1]
                    den = (q[0] - p[0]) * (y1 - y0) - (q[1] - p[1]) * (x1 - x0)
                    if abs(den) < 1e-9:
                        continue
                    t = ((x0 - p[0]) * (y1 - y0) - (y0 - p[1]) * (x1 - x0)) / den
                    u = ((x0 - p[0]) * (q[1] - p[1]) - (y0 - p[1]) * (q[0] - p[0])) / den
                    if 0 <= t <= 1 and 0 <= u <= 1:
                        out.append((rt.s[k] + t * (rt.s[k + 1] - rt.s[k]), rd["hw"]))
        return out
    n1x = crossings(nb, N1_ROADS)
    long_zone = (min(s - h for s, h in n1x) - 1.5, max(s + h for s, h in n1x) + 1.5) if n1x else None

    def bent_cols(s):
        """the columns of a main bent at the northbound chainage s: (route, its chainage, x, y)"""
        out = []
        for t, rt in ((0.0, nb), (2 * HALF, sb)):
            x, y, _ = nb.P(s, t)
            sr, d = rt.near(x, y)
            if abs(d) < 1.0 and rt.up(sr) > LOW_UP:
                out.append((rt, sr, x, y))
        for rname, mname in RAMPS.items():
            rt, mt = R[rname], R[mname]
            tm = 0.0 if mname == "nb" else 2 * HALF
            x, y, _ = nb.P(s, tm)
            sm, _ = mt.near(x, y)
            q = mt.P(sm, -(mt.width(sm) / 2 + EDGE + 2.5))
            sr, d = rt.near(q[0], q[1])
            if 1.0 < sr < rt.L - 1.0 and abs(d) < rt.width(sr) / 2 and rt.up(sr) > LOW_UP and -2.5 < gap[rname](sr) < 0.5 \
                    and rel[rname](sr) > 0.5:
                # (under the middle of the ramp's deck beyond the main deck's edge, on the bent's line: the ramp runs
                # beside the deck, square to the line)
                # (only where it stands clear of the roads under it: elsewhere the deck carries the lane, as where the
                # motorway ramp runs over the east frontage road)
                hd = rt.width(sr) / 2 + EDGE
                px, py, _ = rt.P(sr, 0.5 * (min(hd, rel[rname](sr)) - hd))
                if F.clear_of(roads, px, py, COL_R + 1.0):
                    out.append((rt, sr, px, py))
        return out

    def clear(cols, r=COL_R + 1.0):
        return all(F.clear_of(roads, x, y, r) for rt, _, x, y in cols if rt in (nb, sb))

    deep_nb = runs_of(nb, lambda s: nb.up(s) > LOW_UP)
    main_bents = []
    for s0, s1 in deep_nb:
        main_bents += layout(s0, s1, lambda s: clear(bent_cols(s)), SPAN, 20.0, 34.0, long_zone)
    long_piers = []
    if long_zone:
        before = [s for s in main_bents if s < long_zone[0]]
        after = [s for s in main_bents if s > long_zone[1]]
        if before and after:
            long_piers = [before[-1], after[0]]
    print("main bents at", [round(s) for s in main_bents], "long span", [round(s) for s in long_piers])

    # the depth along the northbound chainage: deeper over the long span, coming back over 8 m past its piers
    def depth_nb(s):
        if not long_piers:
            return DEPTH
        a, c = long_piers
        k = min(smooth(a - 8.0, a - 1.0, s), smooth(c + 8.0, c + 1.0, s))
        return DEPTH + (LONG_DEPTH - DEPTH) * k
    depth_extra = [long_piers[0] - 8.0, long_piers[0] - 4.5, long_piers[0] - 1.0, long_piers[1] + 1.0, long_piers[1] + 4.5,
                   long_piers[1] + 8.0] if long_piers else []

    def depth_of(rt):
        if rt is nb:
            return depth_nb
        return lambda s, rt=rt: depth_nb(nb.near(*rt.P(s, 0.0)[:2])[0])

    def extra_of(rt):
        if rt is nb:
            return depth_extra
        return [rt.near(*nb.P(e, 2 * HALF)[:2])[0] for e in depth_extra]

    # ---- the green band: beside the factory north of Spintex Road the northbound deck's east parapet is faced green
    # outside, on along the motorway ramp's outer parapet to its curve (Kobina's drone shot, 10 Nov 2026; notes 2.1)
    GREEN = A.op("render", "#3e9152", rough=0.7, wear=0.3)

    def green_band(name, s):
        if low:
            return False
        if name == "nb":
            return GREEN_Y[0] <= nb.P(s, 0.0)[1] + ay <= GREEN_Y[1]
        return name == "n1" and s <= GREEN_N1

    def outer_parapet(rt, ss, prof, green):
        """a parapet swept along the stations: its road faces and top in grey, its back (the outside) green where
        green(s)"""
        if low:
            F.sweep(b, rt, ss, prof, PARA)
            return
        inner = lambda s: (0.5 * (prof(s)[2][0] + prof(s)[4][0]), 0.3 * prof(s)[3][1])
        along(b, rt, ss, prof, [PARA, PARA, PARA, PARA, None], inner)
        for a, c in zip(ss, ss[1:]):
            pa, pc = prof(a), prof(c)
            m = GREEN if green(0.5 * (a + c)) else PARA
            C.out(b, [rt.P(a, *pa[4]), rt.P(a, *pa[5]), rt.P(c, *pc[5]), rt.P(c, *pc[4])], m, rt.P(0.5 * (a + c), *inner(0.5 * (a + c))))

    # ---- the main decks
    for name in MAINS:
        rt = R[name]
        h = hw(rt)
        D = depth_of(rt)
        dd = dist[name]
        # the inner edge: halfway to the other deck wherever it is beside this one (on the joint where they are paired;
        # at the walled ramps' feet, where the carriageways are 13-16 m apart, the two fills meet in a raised median
        # between them, as at the south end, instead of leaving the earth showing), the deck's own edge elsewhere
        ti = lambda s, rt=rt, dd=dd: dd(s) / 2 - 0.02 if dd(s) is not None else rt.width(s) / 2 + EDGE
        to = lambda s, rt=rt: -(rt.width(s) / 2 + EDGE)
        deep = runs_of(rt, lambda s, rt=rt: rt.up(s) > LOW_UP)
        fill = snap(deep, runs_of(rt, lambda s, rt=rt: 0.2 < rt.up(s) <= LOW_UP))
        sec = lambda s, ti=ti, to=to, D=D: [(ti(s), TOP_Z), (ti(s), -0.32), (ti(s) - 1.4, -D(s)), (to(s) + WING, -D(s)),
                                            (to(s), -FASCIA), (to(s), TOP_Z)]
        for s0, s1 in deep:
            ss = stations(rt, s0, s1, extra=extra_of(rt))
            along(b, rt, ss, sec, [FASC, SOFF, SOFF, SOFF, FASC], lambda s, D=D: (0.0, -D(s) / 2))
            strip(b, rt, ss, h, ti, TOP_Z, TOP)
            strip(b, rt, ss, to, lambda s, h=h: -h(s), TOP_Z, TOP)
            for se, toward in ((s0, -1.0), (s1, 1.0)):
                if not any(abs((f1 if toward < 0 else f0) - se) <= 1.5 for f0, f1 in fill):
                    C.out(b, [rt.P(se, t, dz) for t, dz in sec(se)], FASC, rt.P(se - toward, 0.0, -1.0))
        for s0, s1 in fill:
            ss = stations(rt, s0, s1, most=6.0)
            strip(b, rt, ss, h, ti, TOP_Z, TOP)
            strip(b, rt, ss, to, lambda s, h=h: -h(s), TOP_Z, TOP)
            for side, tt in ((-1, to), (1, ti)):
                for a, c in zip(ss, ss[1:]):
                    m = 0.5 * (a + c)
                    if side > 0 and dd(m) is not None:
                        continue                         # (the other deck's fill is against it: no wall between)
                    C.out(b, [rt.P(a, tt(a), z=rt.ground(a) - 0.4), rt.P(c, tt(c), z=rt.ground(c) - 0.4), rt.P(c, tt(c), TOP_Z),
                              rt.P(a, tt(a), TOP_Z)], WALL, rt.P(m, 0.0, -1.0))
            # the fill's end where it comes out of the ground: nothing (it is at grade)
        # the abutments: where the fill meets the first span, a wall across the deck from under the ground up to the
        # span's soffit with a shelf for the bearings, the fill behind it
        for s0, s1 in deep:
            for f0, f1 in fill:
                for sa, fd in ((s0, -1.0), (s1, 1.0)):
                    if abs((f1 if fd < 0 else f0) - sa) > 1.5:
                        continue
                    x, y, _ = rt.P(sa, 0.0)
                    tx, ty = rt.tan(sa)
                    zg = min(rt.ground(sa), rt.ground(sa + fd * 1.2)) - 0.4
                    # (its top level under the road's lower end: running 1.2 m down the ramp from the abutment, topped
                    # at the road there it stood out of the road at its far end, a white strip across the deck: as the
                    # Circle's, Kobina, 15 Nov 2026)
                    top = min(rt.road(sa), rt.road(sa + fd * 1.2)) - 0.06
                    b.obox(((x, y), (tx * fd, ty * fd), (-ty, tx)), 0.0, 1.2, to(sa), ti(sa), zg, top, WALL,
                           skip_bottom=True)
                    # the ballast wall's cap a little proud of the abutment's face, under the deck's end
                    b.obox(((x, y), (tx * fd, ty * fd), (-ty, tx)), -0.15, 0.0, to(sa) + 0.4, ti(sa) - 0.4, rt.road(sa) - D(sa) - 0.25,
                           rt.road(sa) - D(sa), BEARM, skip_bottom=False)
        # the outer parapet (none where a ramp's deck runs on from this one), coming down at an end at grade; its lamps
        par = runs_of(rt, lambda s, rt=rt, name=name: rt.up(s) > 0.3 and not ramp_on(name, s))
        for g0, g1 in gaps.get(name, []):
            # (runs are found every metre: the parapet stops exactly at the corner and starts again at the nose)
            par = [(g1 if 0.0 <= a_ - g1 <= 1.5 else a_, g0 if 0.0 <= g0 - c_ <= 1.5 else c_) for a_, c_ in par]
        for s0, s1 in par:
            lo0, lo1 = rt.up(s0) < 1.0, rt.up(s1) < 1.0
            ss = stations(rt, s0, s1, extra=[s0 + k for k in (0.5, 1.2, 2.0, 3.0, 4.0)] + [s1 - k for k in (0.5, 1.2, 2.0, 3.0, 4.0)])
            if low:
                prof = lambda s, rt=rt: [(-(rt.width(s) / 2 + EDGE - 0.4), TOP_Z), (-(rt.width(s) / 2 + EDGE - 0.4), 1.05),
                                         (-(rt.width(s) / 2 + EDGE), 1.05), (-(rt.width(s) / 2 + EDGE), -0.4)]
            else:
                prof = lambda s, rt=rt, s0=s0, s1=s1, lo0=lo0, lo1=lo1: f_shape(-(rt.width(s) / 2 + EDGE - 0.5), -1,
                                                                                1.1 * end_ramp(s, s0, s1, lo0, lo1))
            outer_parapet(rt, ss, prof, lambda s, name=name: green_band(name, s))
            for se, tw in ((ss[0], 1.0), (ss[-1], -1.0)):
                F.cap(b, rt, se, prof(se), PARA, tw)
            if not low:
                F.lamps(posts, pole, rt, s0 + 6.0, s1 - 6.0, -1, 30.0, EDGE - 0.25)
                F.lamps(posts, head, rt, s0 + 6.0, s1 - 6.0, -1, 30.0, EDGE - 0.25)

    # ---- the median barrier on the joint between the decks (along the northbound deck, the other on its left),
    # running on down the walled fills while the carriageways are apart enough, coming down at its ends
    dn = dist["nb"]
    for s0, s1 in runs_of(nb, lambda s: nb.up(s) > 0.3 and dn(s) is not None and dn(s) - nb.width(s) >= 0.95):
        lo0, lo1 = nb.up(s0) < 1.5, nb.up(s1) < 1.5
        ss = stations(nb, s0, s1, extra=[s0 + k for k in (0.5, 1.2, 2.0, 3.0, 4.0)] + [s1 - k for k in (0.5, 1.2, 2.0, 3.0, 4.0)])
        if low:
            prof = lambda s: [(dn(s) / 2 - 0.2, TOP_Z), (dn(s) / 2 - 0.2, 1.05), (dn(s) / 2 + 0.2, 1.05), (dn(s) / 2 + 0.2, TOP_Z)]
        else:
            prof = lambda s, s0=s0, s1=s1, lo0=lo0, lo1=lo1: nj_both(dn(s) / 2, 0.85 * end_ramp(s, s0, s1, lo0, lo1))
        F.sweep(b, nb, ss, prof, PARA, closed=True)
        for se, toward in ((ss[0], 1.0), (ss[-1], -1.0)):
            C.out(b, [nb.P(se, t, dz) for t, dz in prof(se)], PARA, nb.P(se + toward, dn(se) / 2, 0.3))

    # ---- the ramps: a deck of their own, cut at the main deck's outer edge where they lie against it
    for rname in RAMPS:
        rt = R[rname]
        hd = rt.width(0.0) / 2 + EDGE
        rl = rel[rname]

        def tl(s, rl=rl, hd=hd):
            return min(hd, rl(s))

        def rsec(s, tl=tl, hd=hd):
            a, c = tl(s), -hd
            wdt = a - c
            d = RAMP_DEPTH if wdt > 4.0 else max(0.4, RAMP_DEPTH * wdt / 4.0)
            wl, wr = min(1.1, 0.3 * wdt), min(1.4, 0.3 * wdt)
            return [(a, TOP_Z), (a, -0.3), (a - wl, -d), (c + wr, -d), (c, -FASCIA * min(1.0, wdt / 4.0)), (c, TOP_Z)]
        # (from where its outer edge passes the deck's: the thin wedge there carries its parapet to the corner)
        visible = lambda s, tl=tl, hd=hd: tl(s) > -hd + 0.05
        deep = runs_of(rt, lambda s, rt=rt, visible=visible: rt.up(s) > LOW_UP and visible(s))
        fill = snap(deep, runs_of(rt, lambda s, rt=rt, visible=visible: 0.2 < rt.up(s) <= LOW_UP and visible(s)))
        for s0, s1 in deep:
            ss = stations(rt, s0, s1, most=4.0)
            along(b, rt, ss, rsec, [FASC, SOFF, SOFF, SOFF, FASC], lambda s, tl=tl, hd=hd: (0.5 * (tl(s) - hd), -0.6))
            strip(b, rt, ss, lambda s, rt=rt: rt.width(s) / 2, lambda s, tl=tl, rt=rt: max(rt.width(s) / 2, tl(s)), TOP_Z, TOP)
            strip(b, rt, ss, lambda s, hd=hd: -hd, lambda s, rt=rt: -rt.width(s) / 2, TOP_Z, TOP)
            for se, toward in ((s0, -1.0), (s1, 1.0)):
                if rl(se) < hd - 0.2:
                    continue                             # (it runs on into the main deck: no end face)
                if not any(abs((f1 if toward < 0 else f0) - se) <= 1.5 for f0, f1 in fill):
                    C.out(b, [rt.P(se, t, dz) for t, dz in rsec(se)], FASC, rt.P(se - toward, 0.0, -0.6))
        for s0, s1 in fill:
            ss = stations(rt, s0, s1, most=4.0)
            strip(b, rt, ss, lambda s, hd=hd: -hd, lambda s, hd=hd: hd, TOP_Z, TOP)
            F.fill_walls(b, rt, s0, s1, EDGE, EDGE, WALL, step=3.0)
        for s0, s1 in deep:
            for f0, f1 in fill:
                for sa, fd in ((s0, -1.0), (s1, 1.0)):
                    if abs((f1 if fd < 0 else f0) - sa) > 1.5:
                        continue
                    x, y, _ = rt.P(sa, 0.0)
                    tx, ty = rt.tan(sa)
                    zg = min(rt.ground(sa), rt.ground(sa + fd * 1.2)) - 0.4
                    top = min(rt.road(sa), rt.road(sa + fd * 1.2)) - 0.06       # (under the road's lower end: above)
                    b.obox(((x, y), (tx * fd, ty * fd), (-ty, tx)), 0.0, 1.2, -hd, hd, zg, top, WALL)
        # parapets: the outer one where the ramp's outer edge is beyond the main deck's; the inner one where the ramp
        # has parted from it; a nose where the two parapets meet; ends at grade coming down
        # (the outer one from the corner, where its outer edge crosses the deck's, exactly; the inner from the nose)
        sx, sn, fork = ends[rname]
        outer = runs_of(rt, lambda s, rt=rt, rl=rl, hd=hd: rt.up(s) > 0.3 and rl(s) + hd >= -0.05)
        inner = runs_of(rt, lambda s, rt=rt, rl=rl, hd=hd: rt.up(s) > 0.3 and rl(s) >= hd - 0.02)
        snap_ = lambda rr, at: [((at if at is not None and abs(a_ - at) <= 1.5 else a_), (at if at is not None and abs(c_ - at) <= 1.5 else c_)) for a_, c_ in rr]
        outer, inner = snap_(outer, sx), snap_(inner, sn)
        for side, rr in ((-1, outer), (1, inner)):
            for s0, s1 in rr:
                lo0, lo1 = rt.up(s0) < 1.0, rt.up(s1) < 1.0
                ss = stations(rt, s0, s1, most=4.0, extra=[s0 + k for k in (0.5, 1.2, 2.0, 3.0, 4.0)] + [s1 - k for k in (0.5, 1.2, 2.0, 3.0, 4.0)])
                if low:
                    prof = lambda s, rt=rt, side=side: [(side * (rt.width(s) / 2 + EDGE - 0.4), TOP_Z), (side * (rt.width(s) / 2 + EDGE - 0.4), 1.05),
                                                        (side * (rt.width(s) / 2 + EDGE), 1.05), (side * (rt.width(s) / 2 + EDGE), -0.4)]
                else:
                    prof = lambda s, rt=rt, side=side, s0=s0, s1=s1, lo0=lo0, lo1=lo1: f_shape(
                        side * (rt.width(s) / 2 + EDGE - 0.5), side, 1.1 * end_ramp(s, s0, s1, lo0, lo1))
                if side < 0:
                    outer_parapet(rt, ss, prof, lambda s, rname=rname: green_band(rname, s))
                else:
                    F.sweep(b, rt, ss, prof, PARA)
                for se, tw in ((ss[0], 1.0), (ss[-1], -1.0)):
                    F.cap(b, rt, se, prof(se), PARA, tw)
                if not low and side < 0:
                    F.lamps(posts, pole, rt, s0 + 6.0, s1 - 6.0, -1, 30.0, EDGE - 0.25)
                    F.lamps(posts, head, rt, s0 + 6.0, s1 - 6.0, -1, 30.0, EDGE - 0.25)
        # the gore: white chevrons painted on the slab between the two carriageways where they part (or meet), up to
        # the nose. In the ramp's frame the deck's carriageway edge is at tm = e + EDGE, the ramp's own at its half width
        if not low:
            gw = lambda s, rl=rl, rt=rt: rl(s) + EDGE - rt.width(s) / 2
            for s0, s1 in runs_of(rt, lambda s, gw=gw, rt=rt: 0.35 < gw(s) < 2 * EDGE - 0.05 and rt.up(s) > 0.3, 1.0):
                for s in np.arange(s0 + 0.5, s1 - 1.5, 2.5):
                    w0 = rt.width(s) / 2
                    g = min(gw(s), gw(s + 1.5))
                    if g < 0.35:
                        continue
                    a0, a1 = w0 + 0.05, w0 + g - 0.05
                    C.up(b, [rt.P(s, a0, TOP_Z + 0.01), rt.P(s + 0.3, a0, TOP_Z + 0.01), rt.P(s + 1.5, a1, TOP_Z + 0.01), rt.P(s + 1.2, a1, TOP_Z + 0.01)], PAINT)
        # the nose: where the inner parapet starts against the main deck's, a rounded end joining the two
        for s0, s1 in inner:
            for se in (s0, s1):
                if abs(rl(se) - hd) < 1.5 and 0.0 < se < rt.L - 1.0:
                    x, y, z = rt.P(se, hd)
                    n = 6 if low else 14
                    pts = ring(x, y, 0.5, n)
                    for k in range(n):
                        a, c = pts[k], pts[(k + 1) % n]
                        C.out(b, [(a[0], a[1], z + TOP_Z - 0.02), (c[0], c[1], z + TOP_Z - 0.02), (c[0], c[1], z + 1.1), (a[0], a[1], z + 1.1)], PARA, (x, y, z))
                    C.up(b, [(px, py, z + 1.1) for px, py in pts], PARA)

    # ---- the bents
    painted_cols, plain_cols = [], []

    def column_at(x, y, zg, ztop, painted, seed):
        if low:
            pts = ring(x, y, COL_R, 12)
            for k in range(12):
                a, c = pts[k], pts[(k + 1) % 12]
                C.out(b, [(a[0], a[1], zg - 0.3), (c[0], c[1], zg - 0.3), (c[0], c[1], ztop), (a[0], a[1], ztop)], COL, (x, y, zg))
        elif painted:
            painted_cols.append((x, y, zg - 0.3, ztop, seed))
        else:
            plain_cols.append((x, y, zg - 0.3, ztop))

    def block_cap(x, y, tan, z_soffit, mat, half=CAP_HALF, hgt=CAP_H, plain=True):
        """a square block cap with a chamfered foot under the soffit, two bearings on it; returns its corners (foot,
        the top of the chamfer, top) and middle, for paint (a painted one's sides and foot are left to the murals' mesh)"""
        tx, ty = tan
        nx, ny = -ty, tx
        z_top = z_soffit - BEAR
        z0 = z_top - hgt
        cn = lambda u, v, z: (x + tx * u + nx * v, y + ty * u + ny * v, z)
        hc = half - CAP_CH
        top = [cn(-half, -half, z_top), cn(half, -half, z_top), cn(half, half, z_top), cn(-half, half, z_top)]
        mid = [cn(-half, -half, z0 + CAP_CH), cn(half, -half, z0 + CAP_CH), cn(half, half, z0 + CAP_CH), cn(-half, half, z0 + CAP_CH)]
        bot = [cn(-hc, -hc, z0), cn(hc, -hc, z0), cn(hc, hc, z0), cn(-hc, hc, z0)]
        m = (x, y, 0.5 * (z_top + z0))
        if plain:
            for k in range(4):
                k1 = (k + 1) % 4
                C.out(b, [mid[k], mid[k1], top[k1], top[k]], mat, m)
                C.out(b, [bot[k], bot[k1], mid[k1], mid[k]], mat, m)
            C.up(b, bot, mat, down=True)
        C.up(b, top, mat)
        for v in (-0.55, 0.55):
            b.obox(((x + nx * v - tx * 0.3, y + ny * v - ty * 0.3), (tx, ty), (nx, ny)), 0.0, 0.6, -0.3, 0.3, z_top, z_soffit + 0.02, BEARM)
        return bot, mid, top, (x, y, 0.5 * (z_top + z0)), z0

    painted_caps = []

    def put_bent(rt, s, x, y, k, depth):
        painted = PAINTED[0] <= y + ay <= PAINTED[1] and not low
        seed = int(y + ay) * 3 + k
        bot, mid, top, mm, z0 = block_cap(x, y, rt.tan(s), rt.road(s) - depth, COL, plain=not painted)
        column_at(x, y, rt.ground(s), z0 + 0.02, painted, seed)
        if painted:
            painted_caps.append((bot, mid, top, mm, seed))

    def hammer(rt, s, x, y, depth):
        """a pier of the long span: a wall column 2.8 m across the deck and 1.4 m along it with round ends, under a
        hammerhead 6.4 m across and 2.2 m along, 2.0 m deep over the column and 1.0 m at its arms' tips"""
        tx, ty = rt.tan(s)
        nx, ny = -ty, tx
        z_top = rt.road(s) - depth - BEAR
        cn = lambda u, v, z: (x + tx * u + nx * v, y + ty * u + ny * v, z)
        prof = [(-3.2, 0.0), (3.2, 0.0), (3.2, -1.0), (1.6, -2.0), (-1.6, -2.0), (-3.2, -1.0)]
        for u0, u1 in ((-1.1, 1.1),):
            for k in range(len(prof)):
                (v0, z0), (v1, z1) = prof[k], prof[(k + 1) % len(prof)]
                C.out(b, [cn(u0, v0, z_top + z0), cn(u0, v1, z_top + z1), cn(u1, v1, z_top + z1), cn(u1, v0, z_top + z0)], COL,
                      (x, y, z_top - 1.0))
            for u in (u0, u1):
                C.out(b, [cn(u, v, z_top + z) for v, z in prof], COL, (x, y, z_top - 1.0))
        for v in (-2.2, 2.2):
            b.obox(((x + nx * v - tx * 0.35, y + ny * v - ty * 0.35), (tx, ty), (nx, ny)), 0.0, 0.7, -0.35, 0.35, z_top,
                   z_top + BEAR + 0.02, BEARM)
        # the column: a stadium 2.8 m across (v) and 1.4 m along (u): two half circles of radius 0.7 centred 0.7 m
        # either side of the middle, joined by straight sides
        n = 8 if not low else 4
        pts = [(0.7 * math.sin(a), 0.7 + 0.7 * math.cos(a)) for a in (-math.pi / 2 + math.pi * k / n for k in range(n + 1))]
        pts += [(0.7 * math.sin(a), -0.7 + 0.7 * math.cos(a)) for a in (math.pi / 2 + math.pi * k / n for k in range(n + 1))]
        zg = rt.ground(s) - 0.3
        zc = z_top - 2.0 + 0.02
        for k in range(len(pts)):
            (u0, v0), (u1, v1) = pts[k], pts[(k + 1) % len(pts)]
            C.out(b, [cn(u0, v0, zg), cn(u1, v1, zg), cn(u1, v1, zc), cn(u0, v0, zc)], COL, (x, y, zg))

    for s in main_bents:
        is_long = any(abs(s - p) < 0.01 for p in long_piers)
        for k, (rt, sr, x, y) in enumerate(bent_cols(s)):
            depth = depth_of(rt)(sr) if rt in (nb, sb) else RAMP_DEPTH
            if is_long and rt in (nb, sb):
                hammer(rt, sr, x, y, depth)
            else:
                put_bent(rt, sr, x, y, k, depth)
    # the ramps' own bents, where a ramp stands clear of its deck: from the main bent where it leaves or joins the deck
    # (an arm of that bent's cap reaches under the ramp where no column of its own can stand: the east frontage road
    # runs under the motorway ramp there) to its abutment
    def ramp_cross(rt, mname, s):
        """the ramp's chainage on the line of the main bent at s (None if the ramp is not near it)"""
        mt = R[mname]
        tm = 0.0 if mname == "nb" else 2 * HALF
        x, y, _ = nb.P(s, tm)
        sm, _ = mt.near(x, y)
        q = mt.P(sm, -(mt.width(sm) / 2 + EDGE + 3.0))
        sr, d = rt.near(q[0], q[1])
        return sr if 1.0 < sr < rt.L - 1.0 and abs(d) < 8.0 else None

    def arm(mname, s, rt, sr):
        """a cantilever arm on the main bent at s's cap, out under the ramp's middle at sr"""
        mt = R[mname]
        tm = 0.0 if mname == "nb" else 2 * HALF
        x, y, _ = nb.P(s, tm)
        sm, _ = mt.near(x, y)
        tx, ty = mt.tan(sm)
        nx, ny = -ty, tx
        px, py, _ = rt.P(sr, 0.0)
        reach = (px - x) * nx + (py - y) * ny          # (signed: the ramp is on the deck's right, so negative)
        z_top = rt.road(sr) - RAMP_DEPTH - BEAR
        cn = lambda u, v, z: (x + tx * u + nx * v, y + ty * u + ny * v, z)
        sg = 1.0 if reach > 0 else -1.0
        v0, v1 = sg * (CAP_HALF - 0.05), reach + sg * 1.0
        prof = [(v0, z_top), (v1, z_top), (v1, z_top - 0.9), (v0, z_top - 1.7)]
        for u0, u1 in ((-0.9, 0.9),):
            for k in range(4):
                (va, za), (vb, zb) = prof[k], prof[(k + 1) % 4]
                C.out(b, [cn(u0, va, za), cn(u0, vb, zb), cn(u1, vb, zb), cn(u1, va, za)], COL, cn(0.0, 0.5 * (v0 + v1), z_top - 0.7))
            for u in (u0, u1):
                C.out(b, [cn(u, v, z) for v, z in prof], COL, cn(0.0, 0.5 * (v0 + v1), z_top - 0.7))
        b.obox(((px - tx * 0.3, py - ty * 0.3), (tx, ty), (nx, ny)), 0.0, 0.6, -0.3, 0.3, z_top, z_top + BEAR + 0.02, BEARM)

    def ramp_col(rt, s):
        """where across a ramp its column can stand clear of the roads under it (metres left of its centre), the middle
        first; None if nowhere"""
        hd = rt.width(s) / 2 + EDGE
        for t in (0.0, 1.5, -1.5, 2.5, -2.5, hd - 1.2, -(hd - 1.2)):
            if F.clear_of(roads, *rt.P(s, t)[:2], COL_R + 1.0):
                return t
        return None

    def tcap(rt, s, t, depth):
        """a ramp's bent with its column t metres off the middle (a road runs under the rest of the deck): a T cap
        across the deck, 1.8 m along it, 1.4 m deep over the column and 0.7 m at its tips"""
        tx, ty = rt.tan(s)
        nx, ny = -ty, tx
        x, y, _ = rt.P(s, 0.0)
        hd = rt.width(s) / 2 + EDGE
        A_ = hd - 0.7
        z_top = rt.road(s) - depth - BEAR
        cn = lambda u, v, z: (x + tx * u + nx * v, y + ty * u + ny * v, z)
        prof = [(-A_, 0.0), (A_, 0.0), (A_, -0.7), (min(A_, t + 1.1), -1.4), (max(-A_, t - 1.1), -1.4), (-A_, -0.7)]
        mid = cn(0.0, t, z_top - 0.7)
        for k in range(len(prof)):
            (v0, z0), (v1, z1) = prof[k], prof[(k + 1) % len(prof)]
            C.out(b, [cn(-0.9, v0, z_top + z0), cn(-0.9, v1, z_top + z1), cn(0.9, v1, z_top + z1), cn(0.9, v0, z_top + z0)], COL, mid)
        for u in (-0.9, 0.9):
            C.out(b, [cn(u, v, z_top + z) for v, z in prof], COL, mid)
        for v in (-(A_ - 0.6), A_ - 0.6):
            b.obox(((x + nx * v - tx * 0.3, y + ny * v - ty * 0.3), (tx, ty), (nx, ny)), 0.0, 0.6, -0.3, 0.3, z_top, z_top + BEAR + 0.02, BEARM)
        px, py, _ = rt.P(s, t)
        column_at(px, py, rt.ground(s), z_top - 1.4 + 0.02, False, 0)

    for rname, mname in RAMPS.items():
        rt = R[rname]
        rl = gap[rname]
        for s0, s1 in runs_of(rt, lambda s, rt=rt, rl=rl: rt.up(s) > LOW_UP and rl(s) >= 0.5):
            # (the main bent nearest each end of this stretch that lies against the deck, within 20 m)
            ends = {}
            for sb_ in main_bents:
                sr = ramp_cross(rt, mname, sb_)
                if sr is None:
                    continue
                for e in (s0, s1):
                    if abs(sr - e) < 20.0 and rl(sr) < 3.0 and (e not in ends or abs(sr - e) < abs(ends[e][1] - e)):
                        ends[e] = (sb_, sr)
            a, c = s0, s1
            for e, (sb_, sr) in ends.items():
                carried = any(rr is rt for rr, _, _, _ in bent_cols(sb_))
                if not carried:
                    arm(mname, sb_, rt, sr)
                if e == s0:
                    a = sr
                else:
                    c = sr
            for s in layout(a, c, lambda s, rt=rt: rt.up(s) > LOW_UP and ramp_col(rt, s) is not None, 24.0, 15.0, 32.0):
                if rl(s) >= 0.5:
                    t = ramp_col(rt, s)
                    if t == 0.0:
                        x, y, _ = rt.P(s, 0.0)
                        put_bent(rt, s, x, y, 2, RAMP_DEPTH)
                    else:
                        tcap(rt, s, t, RAMP_DEPTH)
    b.done()

    # the painted columns and caps: one mesh with texture coordinates into the murals' atlas, the columns smooth, each
    # painting's figures facing across the viaduct; neighbouring columns (and the two of a bent) with different paintings
    # (the plain columns smooth too, in the same mesh: landmarks merge every part that is not instanced into one draw)
    if painted_cols or painted_caps or plain_cols:
        ub = M.UVBuilder("fp-murals")
        for x, y, z0, z1 in plain_cols:
            lo = ub.verts([(x + COL_R * math.cos(2 * math.pi * k / 32), y + COL_R * math.sin(2 * math.pi * k / 32), z0) for k in range(32)])
            hi = ub.verts([(x + COL_R * math.cos(2 * math.pi * k / 32), y + COL_R * math.sin(2 * math.pi * k / 32), z1) for k in range(32)])
            for k in range(32):
                k1 = (k + 1) % 32
                ub.face([lo[k], lo[k1], hi[k1], hi[k]], [(0.0, 0.0)] * 4, COL, smooth=True)
        order = sorted(range(len(painted_cols)), key=lambda i: (painted_cols[i][1], painted_cols[i][0]))
        for n_, i in enumerate(order):
            x, y, z0, z1, seed = painted_cols[i]
            tx, ty = nb.tan(nb.near(x, y)[0])
            front = math.atan2(-tx, ty)                  # (across the viaduct: the deck's left)
            M.column(ub, x, y, COL_R, z0, z1, front, (n_ * 5) % M.COLUMN_TILES)
        for bot, mid, top, mm, seed in painted_caps:
            M.cap(ub, bot, mid, top, mm, M.PATTERN_TILES[(seed * 7 + seed // 3) % len(M.PATTERN_TILES)])
        ub.done()
    sculptures(low, site, R, roads)

    if low:
        A.export("flowerpot-low")
    else:
        A.instances("fp_inst", posts)
        A.export("flowerpot", gpu_instances=True, texcoords=True)


def on_median(nb: F.Route, y_world: float, ay: float) -> tuple[float, float]:
    """the point of the median line (6.5 m left of the northbound carriageway's centre) at about world y"""
    best = None
    for s in nb.stations(0.0, nb.L, 1.0):
        x, y, _ = nb.P(s, HALF)
        if best is None or abs(y + ay - y_world) < abs(best[1] + ay - y_world):
            best = (x, y)
    return best


def pot_place(nb: F.Route, ay: float, roads: list):
    """where the flower pot stands: on the median line nearest POT_Y where nothing runs under it"""
    best = None
    for s in nb.stations(0.0, nb.L, 2.0):
        mx, my, _ = nb.P(s, HALF)
        if abs(my + ay - POT_Y) > 60:
            continue
        if F.clear_of(roads, mx, my, 4.0) and (best is None or abs(my + ay - POT_Y) < abs(best[1] + ay - POT_Y)):
            best = (mx, my)
    return best


def sculptures(low: bool, site: dict, R: dict, roads: list) -> None:
    """the two sculptures on the median line under the decks, each on the ground under it (a ground group of its
    own): in the Palace Mall roundabout the sage-green A-frame with two gold ribbed pods on a round white plinth in
    rings of gravel and dark stone, lit from its foot at night; further north the dark-green flower pot, a shallow bowl
    held up between two tall curved blades, on a three-step plinth in a bed of black stones (notes section 3.2). The
    low version keeps their plinths (they collide)."""
    ax, ay = site["anchor"]
    WHITE = A.op("render", "#ece9e1", rough=0.8, wear=0.3)
    GRAVEL = A.op("stone", "#d9d4c8", rough=0.95, wear=0.2)
    DARK = A.op("stone", "#3a3836", rough=0.9, wear=0.2)
    SAGE = A.op("metal", "#9fb59a", rough=0.5, metal=0.3, wear=0.2)
    GOLD = A.op("metal", "#c39a3c", rough=0.35, metal=0.9, wear=0.15)
    GREEN = A.op("metal", "#1f4a2c", rough=0.45, metal=0.4, wear=0.2)
    GREY = A.op("concrete", "#b7b3aa", rough=0.9, wear=0.4)
    WARM = A.op("lamp", "#ffd9a0")
    disc = lambda x, y, r, z, n=32: [(x + r * math.cos(2 * math.pi * k / n), y + r * math.sin(2 * math.pi * k / n), z) for k in range(n)]
    nb = R["nb"]

    def drum(b, x, y, r, z0, z1, top, side, n=32):
        rg = disc(x, y, r, z1, n)
        C.up(b, rg, top)
        for k in range(n):
            a, c = rg[k], rg[(k + 1) % n]
            C.out(b, [(a[0], a[1], z0), (c[0], c[1], z0), c, a], side, (x, y, z0))

    # ---- S1: the A-frame and its pods
    x, y = on_median(nb, AFRAME_Y, ay)
    if not low:
        d = A.Builder("drape-aframe-rings")
        for r0, r1, m in ((4.6, 5.8, GRAVEL), (3.4, 4.6, DARK), (2.5, 3.4, GRAVEL)):
            o, i = disc(x, y, r1, 0.03, 40), disc(x, y, r0, 0.03, 40)
            for k in range(40):
                C.up(d, [i[k], i[(k + 1) % 40], o[(k + 1) % 40], o[k]], m)
        d.done()
    b = A.Builder("ground-aframe-main")
    drum(b, x, y, 2.5, -0.2, 0.5, WHITE, WHITE)
    if not low:
        tx, ty = nb.tan(nb.near(x, y)[0])
        # the frame: two legs 0.4 m square leaning together to a joint 6 m up, across the median line
        for sx in (-1.0, 1.0):
            foot = (x - ty * sx * 1.9, y + tx * sx * 1.9, 0.5)
            head = (x - ty * sx * 0.12, y + tx * sx * 0.12, 6.3)
            q = lambda p, u, v: (p[0] + u, p[1] + v, p[2])
            for (u0, v0), (u1, v1) in (((-0.2, -0.2), (0.2, -0.2)), ((0.2, -0.2), (0.2, 0.2)), ((0.2, 0.2), (-0.2, 0.2)), ((-0.2, 0.2), (-0.2, -0.2))):
                C.out(b, [q(foot, u0, v0), q(foot, u1, v1), q(head, u1 * 0.7, v1 * 0.7), q(head, u0 * 0.7, v0 * 0.7)], SAGE,
                      (0.5 * (foot[0] + head[0]), 0.5 * (foot[1] + head[1]), 0.5 * (foot[2] + head[2])))
        b.obox(((x - 0.3, y), (1.0, 0.0), (0.0, 1.0)), 0.0, 0.6, -0.22, 0.22, 6.2, 6.6, SAGE)
        # the pods: two ribbed ovals about 2.2 m long leaning on each other at the frame's foot
        for sx, lean in ((-0.55, 0.35), (0.55, -0.35)):
            n, m = 12, 9
            cxp, cyp, czp = x - ty * sx, y + tx * sx, 1.6
            pts = []
            for i in range(m + 1):
                t = -1.0 + 2.0 * i / m
                rr = 0.55 * math.sqrt(max(0.0, 1 - t * t)) * (1.0 + 0.08 * (i % 2))
                row = []
                for k in range(n):
                    a = 2 * math.pi * k / n
                    rib = 1.0 + 0.1 * (k % 2)
                    lx, ly, lz = rr * rib * math.cos(a), rr * rib * math.sin(a), 1.1 * t
                    u = lx * math.cos(lean) + lz * math.sin(lean)
                    row.append((cxp - ty * u + tx * ly, cyp + tx * u + ty * ly, czp + lz * math.cos(lean) - lx * math.sin(lean)))
                pts.append(row)
            for i in range(m):
                for k in range(n):
                    C.out(b, [pts[i][k], pts[i][(k + 1) % n], pts[i + 1][(k + 1) % n], pts[i + 1][k]], GOLD, (cxp, cyp, czp))
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2
            lx, ly = x + 2.2 * math.cos(a), y + 2.2 * math.sin(a)
            C.up(b, [(lx - 0.12, ly - 0.12, 0.53), (lx + 0.12, ly - 0.12, 0.53), (lx + 0.12, ly + 0.12, 0.53), (lx - 0.12, ly + 0.12, 0.53)], WARM)
    b.done()

    # ---- the roundabout's island under the decks: dark stone chips with a band of white pebbles at its kerb (photo 8;
    # notes 2.3), round the A-frame's own rings; and the walkway between the column rows from the roundabout to Spintex
    # Road, light concrete with yellow edges, its white pot stools and benches (notes 2.3; stools and benches are
    # instances standing on the ground)
    if not low:
        ring_rd = next((r for r in roads if r["id"] == ISLAND_RING), None)
        if ring_rd:
            pts = np.asarray(ring_rd["line"], np.float64)
            if np.hypot(*(pts[0] - pts[-1])) < 0.5:
                pts = pts[:-1]
            cx_, cy_ = pts.mean(axis=0)
            out_r = np.hypot(pts[:, 0] - cx_, pts[:, 1] - cy_) - ring_rd["hw"] - 0.6
            ang = np.arctan2(pts[:, 1] - cy_, pts[:, 0] - cx_)
            order = np.argsort(ang)
            ang, out_r = ang[order], out_r[order]
            R_of = lambda a: float(np.interp(a, np.concatenate([ang - 2 * np.pi, ang, ang + 2 * np.pi]), np.concatenate([out_r] * 3)))
            n = 72
            d = A.Builder("drape-island")
            PEB = A.op("pitch", "#e9e5dc", rough=0.95, wear=0.2)          # (river cobbles: the rubble finish)
            CHIP = A.op("render", "#6c6862", rough=0.97, wear=0.15)        # (stone chips: mottled, no joints)
            # (radii as fractions of the island's edge, the band of pebbles its outer 1.6 m; inside 6 m the A-frame's)
            for k in range(n):
                a0, a1 = -math.pi + 2 * math.pi * k / n, -math.pi + 2 * math.pi * (k + 1) / n
                r0, r1 = R_of(a0), R_of(a1)
                bands = [(6.0 / r0, 6.0 / r1, CHIP)]
                steps = []
                rr = 6.0
                while rr < min(r0, r1) - 1.6:
                    steps.append(rr)
                    rr += 2.5
                steps.append(None)
                q = lambda a, r: (cx_ + r * math.cos(a), cy_ + r * math.sin(a), 0.03)
                prev = (6.0, 6.0)
                for st in steps:
                    e0, e1 = (r0 - 1.6, r1 - 1.6) if st is None else (min(st + 2.5, r0 - 1.6), min(st + 2.5, r1 - 1.6))
                    if e0 > prev[0] and e1 > prev[1]:
                        C.up(d, [q(a0, prev[0]), q(a1, prev[1]), q(a1, e1), q(a0, e0)], CHIP)
                    prev = (e0, e1)
                C.up(d, [q(a0, r0 - 1.6), q(a1, r1 - 1.6), q(a1, r1), q(a0, r0)], PEB)
            d.done()
        # the walkway
        WALK = A.op("stone", "#cfcac0", rough=0.9, wear=0.3)
        EDGEY = A.op("render", "#e3be2a", rough=0.8, wear=0.4)
        d = A.Builder("drape-walkway")
        pot = pot_place(nb, ay, roads)
        run = [sv for sv in nb.stations(0.0, nb.L, 2.0) if WALK_Y[0] <= nb.P(sv, HALF)[1] + ay <= WALK_Y[1]
               and F.clear_of(roads, *nb.P(sv, HALF)[:2], 2.6)
               and (pot is None or math.hypot(nb.P(sv, HALF)[0] - pot[0], nb.P(sv, HALF)[1] - pot[1]) > 4.6)]
        for a, c in zip(run, run[1:]):
            if c - a > 2.5:
                continue
            for t0, t1, m in ((HALF - 1.8, HALF + 1.8, WALK), (HALF - 1.95, HALF - 1.8, EDGEY), (HALF + 1.8, HALF + 1.95, EDGEY)):
                pa0, pa1, pc1, pc0 = nb.P(a, t0), nb.P(a, t1), nb.P(c, t1), nb.P(c, t0)
                C.up(d, [(pa0[0], pa0[1], 0.04), (pa1[0], pa1[1], 0.04), (pc1[0], pc1[1], 0.04), (pc0[0], pc0[1], 0.04)], m)
        d.done()
        # (the stools and benches draped: each vertex its height over the ground under it, so they stand on it; merged
        # with the model, no draw of their own)
        STOOL = A.op("render", "#efece6", rough=0.85, wear=0.3)
        d = A.Builder("drape-stools")

        def stool(x, y):
            for tri in frustum(0.26, 0.31, 0.0, 0.46, 12):
                C.out(d, [(x + p[0], y + p[1], p[2]) for p in tri], STOOL, (x, y, 0.2))
        for i, sv in enumerate(run[2:-2:4]):
            x, y, _ = nb.P(sv, HALF + (1.25 if i % 2 else -1.25))
            tx, ty = nb.tan(sv)
            if i % 3 == 0:
                # (a bench: a slab on two stools, along the walkway)
                for dd in (-0.7, 0.7):
                    stool(x + tx * dd, y + ty * dd)
                d.obox(((x - tx * 0.95, y - ty * 0.95), (tx, ty), (-ty, tx)), 0.0, 1.9, -0.22, 0.22, 0.46, 0.54, STOOL, skip_bottom=False)
            else:
                stool(x, y)
        d.done()

    # ---- S2: the flower pot, on the median line where nothing runs under it
    best = pot_place(nb, ay, roads)
    if best is None:
        print("flower pot: no clear place on the median line near y", POT_Y)
        return
    x, y = best
    if not low:
        d = A.Builder("drape-pot-bed")
        for r1, m in ((4.6, GRAVEL), (3.6, DARK)):
            zz = 0.03 if m is GRAVEL else 0.05
            n = 6
            for i in range(n):
                for j in range(n):
                    u0, u1, v0, v1 = -r1 + 2 * r1 * i / n, -r1 + 2 * r1 * (i + 1) / n, -r1 + 2 * r1 * j / n, -r1 + 2 * r1 * (j + 1) / n
                    C.up(d, [(x + u0, y + v0, zz), (x + u1, y + v0, zz), (x + u1, y + v1, zz), (x + u0, y + v1, zz)], m)
        d.done()
    b = A.Builder("ground-pot-main")
    for i, (hwp, z0, z1) in enumerate(((2.5, -0.2, 0.35), (2.0, 0.35, 0.7), (1.5, 0.7, 1.05))):
        b.obox(((x - hwp, y), (1.0, 0.0), (0.0, 1.0)), 0.0, 2 * hwp, -hwp, hwp, z0 + 0.06 * (i == 0), z1, GREY)
    if not low:
        for sx in (-1.0, 1.0):
            prof = [(0.25, 1.05), (0.9, 2.0), (1.45, 3.2), (1.6, 4.2), (1.25, 5.3)]
            wid = [0.5, 0.45, 0.38, 0.3, 0.12]
            for (u0, z0), (u1, z1), w0, w1 in zip(prof, prof[1:], wid, wid[1:]):
                p0, p1 = (x + sx * u0, y, z0), (x + sx * u1, y, z1)
                q = [(p0[0], y - w0, z0), (p1[0], y - w1, z1), (p1[0], y + w1, z1), (p0[0], y + w0, z0)]
                C.out(b, q, GREEN, (x, y, 0.5 * (z0 + z1)))
                C.out(b, [(p[0] + sx * 0.08, p[1], p[2]) for p in q], GREEN, (x + sx * 9, y, 0.5 * (z0 + z1)))
        n = 24
        rim, mid, foot = disc(x, y, 1.5, 4.4, n), disc(x, y, 1.15, 3.95, n), disc(x, y, 0.45, 3.75, n)
        for k in range(n):
            k1 = (k + 1) % n
            C.out(b, [foot[k], foot[k1], mid[k1], mid[k]], GREEN, (x, y, 5.0))
            C.out(b, [mid[k], mid[k1], rim[k1], rim[k]], GREEN, (x, y, 5.0))
        C.up(b, disc(x, y, 0.45, 3.75, n), GREEN, down=True)
        C.up(b, disc(x, y, 1.3, 4.25, n), DARK)
    b.done()


build(low=False)
build(low=True)
