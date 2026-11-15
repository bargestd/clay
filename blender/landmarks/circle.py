"""The Kwame Nkrumah Interchange at Circle, Accra: Ring Road's two decks on the top tier, Nsawam Road's two on the middle
one, the loop between them, their piers and walled ramps; and south-east of it the plaza with the fountains and the
statue of Kwame Nkrumah, lit at night.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/circle.py

Kobina, 8 Nov 2026: the toolbox's kit "looks ok but is actually pretty shit, you fall through while driving and you can
drive through the piers. let's do a proper model of it and the water fountain and nkrumah statue monument to the south
east of it (will be nice if it lights up at night)". 9 Nov, of the first model: "all shit". 10 Nov: "do a good job.
visually inspect your work for defects on all sides at all angles". This is the second.

The roads are laid by hand in the pipeline on designed lines (viaducts.py INTERCHANGES "circle" `design`: the top
tier's decks 13 m apart centre to centre on one median line, Nsawam Road's two 8.6 m apart at one level, the loop
smoothed) -> blender/sites/circle-routes.json; their surfaces are the packs' bare decks, drawn 10 cm under the
pipeline's height (interchange.SURF): this builds what carries them, on that surface.

From the references (Google Street View Aug-Oct 2024, the satellite, 2016 night photos of the plaza;
docs/hero/interchanges/circle-notes.md, circle-plan.md):
- beam and slab decks: precast I girders under a slab, seen from below as ribs, a smooth fascia about a metre deep
  with a sloped cantilever soffit at the outer edges; the loop a box section (it curves too tightly for straight
  girders to read);
- the top tier two decks of three lanes, a New Jersey barrier on each inner edge with double-armed lamp posts in the
  gap between them; under them single big rounded columns with long haunched hammerheads carrying both decks;
- the middle tier two decks of two lanes, side by side up Nsawam Road with one New Jersey barrier between, on portal
  frames (two round columns and a cap beam); the loop on single columns with T caps;
- every outer edge a concrete upstand with a galvanised railing (posts every 2 m, three rails); single-armed lamps on
  the middle tier's and the loop's;
- walled earth ramps where the decks come down (precast panels about 3 m wide), the parapets coming down at grade;
- left out: the black advertising wraps on the columns (2024), the traders' stalls.

Railing posts and lamps are instances. A low version (circle-low.glb) is drawn on Low and Medium and is the game's
collision (col "low"): solid decks, plain 1.05 m walls for the parapets and barriers, the columns and caps, the walled
fill and the abutments, the plaza's solid parts.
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
from interchange import (TOP_Z, along, strip, stations, runs_of, snap, smooth, ring, tube, frustum, nj_both, f_shape,  # noqa: E402
                         end_ramp, layout, on_surface)

ROOT = Path(__file__).resolve().parents[2]
TOP = ("wb", "eb")
MIDDLE = ("sb", "nb")
OTHER = {"wb": "eb", "eb": "wb", "sb": "nb", "nb": "sb"}
HALF = {"wb": 6.5, "eb": 6.5, "sb": 4.3, "nb": 4.3}             # a paired deck's centre from the median line
DEPTH = {"top": 1.9, "middle": 1.5, "loop": 1.45}               # road to soffit
EDGE = 0.6                       # deck beyond a carriageway's outer edge: the upstand and railing
LOW_UP = 4.6                     # below this a deck is on walled fill
BEAR = 0.12
UP_H, UP_W = 0.5, 0.35           # the outer upstand: height over the road, width
RAILS = (0.72, 0.93, 1.14)       # the railing's three rails over the road
# the plaza (world metres): the statue's centre, the axis's bearing, the round fountain
STATUE, AXIS, FOUNTAIN = (640.6, -4489.7), 77.3, (688.2, -4479.0)


def tier(name):
    return "top" if name in TOP else "middle" if name in MIDDLE else "loop"


def build(low: bool) -> None:
    A.reset()
    site = json.load(open(os.environ.get("CIRCLE_ROUTES") or ROOT / "blender/sites/circle-routes.json"))
    ax, ay = site["anchor"]
    CONC = A.op("concrete", "#b7b2a8", rough=0.9, wear=0.55)          # fascias, upstands, barriers: weathered grey
    UNDER = A.op("concrete", "#a9a49a", rough=0.92, wear=0.45)        # slab undersides and girders
    TOPC = A.op("concrete", "#9d9993", rough=0.92, wear=0.4)          # the slab beside the road
    COLM = A.op("concrete", "#bcb7ac", rough=0.9, wear=0.55)          # columns and caps
    PANEL = A.op("precast", "#c2bdb2", rough=0.9, wear=0.5)           # the ramps' precast panel walls
    JOINT = A.op("precast", "#8d8981", rough=0.95, wear=0.3)
    BEARM = A.op("concrete", "#7d7973", rough=0.9, wear=0.3)
    GALV = A.op("metal", "#a9aeb1", rough=0.5, metal=0.7, wear=0.35)
    LED = A.op("lamp", "#eef3ff")
    roads = site["roads"]
    R = {k: F.Route(on_surface(v)) for k, v in site["routes"].items()}
    b = A.Builder("circ-structure")
    posts = []
    if not low:
        post_t = A.template_mesh("circ_post", C.box_tris(-0.04, -0.04, 0.0, 0.04, 0.04, RAILS[-1] - UP_H + 0.04), GALV)
        pole1 = A.template_mesh("circ_pole1", frustum(0.11, 0.065, 0.0, 9.4, 10)
                                + tube((0.0, 0.0, 9.25), (0.0, 0.9, 9.55), 0.045) + tube((0.0, 0.9, 9.55), (0.0, 1.9, 9.65), 0.04), GALV)
        head1 = A.template_mesh("circ_head1", C.box_tris(-0.14, 1.7, 9.53, 0.14, 2.45, 9.67, bottom=True), LED)
        pole2 = A.template_mesh("circ_pole2", frustum(0.14, 0.08, 0.0, 11.4, 10)
                                + tube((0.0, 0.0, 11.2), (0.0, 1.0, 11.5), 0.05) + tube((0.0, 1.0, 11.5), (0.0, 2.3, 11.6), 0.045)
                                + tube((0.0, 0.0, 11.2), (0.0, -1.0, 11.5), 0.05) + tube((0.0, -1.0, 11.5), (0.0, -2.3, 11.6), 0.045), GALV)
        head2 = A.template_mesh("circ_head2", C.box_tris(-0.14, 2.05, 11.48, 0.14, 2.8, 11.62, bottom=True)
                                + C.box_tris(-0.14, -2.8, 11.48, 0.14, -2.05, 11.62, bottom=True), LED)
    else:
        post_t = pole1 = head1 = pole2 = head2 = None

    # ---- each deck's partner beside it (the pairs): the distance between their centres, on a metre's grid
    def pair_of(name):
        if name not in OTHER:
            return lambda s: None
        rt, o = R[name], R[OTHER[name]]
        grid = []
        for s in np.arange(0.0, rt.L + 1.0, 1.0):
            x, y, z = rt.P(float(s), 0.0)
            so, d = o.near(x, y)
            ok = 0.0 < so < o.L and abs(o.road(so) - z) < 0.6 and 3.0 < d < 30.0
            grid.append(d if ok else None)
        return lambda s: grid[int(min(max(round(s), 0), len(grid) - 1))]
    dist = {n: pair_of(n) for n in R}
    near_pair = {n: (lambda s, n=n: dist[n](s) is not None and dist[n](s) < 2 * HALF.get(n, 0.0) + 1.5) for n in R}

    # ---- the loop where it lies against a deck (its start beside the westbound, its end beside the southbound): how far
    # its centre is beyond that deck's outer edge, to cut its deck there
    def against(name, s):
        if name != "loop":
            return 1e9
        x, y, z = R["loop"].P(s, 0.0)
        best = 1e9
        for m in ("wb", "sb"):
            mt = R[m]
            sm, d = mt.near(x, y)
            if 0.0 < sm < mt.L and abs(mt.road(sm) - z) < 1.5 and abs(d) < 25.0:
                best = min(best, abs(d) - (mt.width(sm) / 2 + EDGE))
        return best

    # ---- decks
    def deck_section(name, D):
        rt = R[name]
        dd = dist[name]
        hw_ = lambda s: rt.width(s) / 2
        if name == "loop":
            hd = lambda s: rt.width(s) / 2 + EDGE
            tl = lambda s: min(hd(s), against(name, s))
            to = lambda s: -hd(s)

            def sec(s):
                a, c = tl(s), to(s)
                wdt = a - c
                dep = D if wdt > 4.0 else max(0.4, D * wdt / 4.0)
                wl, wr = min(1.3, 0.3 * wdt), min(1.3, 0.3 * wdt)
                return [(a, TOP_Z), (a, -0.45), (a - wl, -dep), (c + wr, -dep), (c, -0.45), (c, TOP_Z)]
            return sec, tl, to, None
        ti = lambda s: dd(s) / 2 - 0.02 if near_pair[name](s) else rt.width(s) / 2 + EDGE
        to = lambda s: -(rt.width(s) / 2 + EDGE)

        def sec(s):
            """eight points always (a section swept along must keep its count): the inner edge a fascia and cantilever
            where the deck's inner side is open, the joint face and a flat strip of the slab's underside where its
            partner is against it"""
            a, c = ti(s), to(s)
            if near_pair[name](s):
                pts = [(a, TOP_Z), (a, -0.3), (a - 0.5, -0.3), (a - 1.0, -0.3)]
            else:
                pts = [(a, TOP_Z), (a, -0.95), (a - 0.3, -1.05), (a - 1.3, -0.3)]
            return pts + [(c + 1.3, -0.3), (c + 0.3, -1.05), (c, -0.95), (c, TOP_Z)]

        def girders(s):
            """the girders' centres across the deck: under the slab between the cantilevers, about 1.6 m apart"""
            a, c = ti(s) - (1.3 if not near_pair[name](s) else 0.8), to(s) + 1.3
            n = max(2, int(round((a - c) / 1.6)) + 1)
            return [c + (a - c) * k / (n - 1) for k in range(n)]
        return sec, ti, to, girders

    def deck(name):
        rt = R[name]
        t_ = tier(name)
        D = DEPTH[t_]
        sec, ti, to, girders = deck_section(name, D)
        h = lambda s: rt.width(s) / 2
        # (the loop's deck from where its outer edge passes the deck's it leaves to where it passes the one it joins: the
        # thin wedge there carries its railing to the corner where the two railings meet)
        deep = runs_of(rt, lambda s: rt.up(s) > LOW_UP and (name != "loop" or ti(s) > to(s) + 0.05))
        fill = snap(deep, runs_of(rt, lambda s: 0.2 < rt.up(s) <= LOW_UP and (name != "loop" or ti(s) > to(s) + 0.05)))
        wide = (0.0, -11.0, 11.0) if t_ == "top" else (0.0, -6.0, 6.0)
        for s0, s1 in deep:
            ss = stations(rt, s0, s1, ts=wide)
            if low or name == "loop" or girders is None:
                # (a solid section: the low version, and the loop's box)
                if low and name != "loop":
                    solid = lambda s: [(ti(s), TOP_Z), (ti(s), -D), (to(s), -D), (to(s), TOP_Z)]
                    along(b, rt, ss, solid, [CONC, UNDER, CONC], lambda s: (0.5 * (ti(s) + to(s)), -D / 2))
                else:
                    along(b, rt, ss, sec, [CONC, UNDER, UNDER, UNDER, CONC], lambda s: (0.5 * (ti(s) + to(s)), -0.6))
            else:
                along(b, rt, ss, sec, [CONC, UNDER, UNDER, UNDER, UNDER, UNDER, CONC], lambda s: (0.5 * (ti(s) + to(s)), -0.15))
                # the girders: a web and a bottom flange under the slab (landmarks are drawn double-sided: one face each
                # reads as the girder from below and from the side), on coarser stations than the deck's edges
                gs = stations(rt, s0, s1, tol=0.05, most=12.0, ts=(0.0,))
                ng = len(girders(s0))
                for g in range(ng):
                    gc = lambda s, g=g: girders(s)[min(g, len(girders(s)) - 1)]
                    along(b, rt, gs, lambda s, gc=gc: [(gc(s), -0.3), (gc(s), -D + 0.15)], [UNDER], lambda s, gc=gc: (gc(s) + 1.0, -D / 2))
                    along(b, rt, gs, lambda s, gc=gc: [(gc(s) - 0.32, -D), (gc(s) + 0.32, -D)], [UNDER], lambda s, gc=gc: (gc(s), -D / 2))
                    along(b, rt, gs, lambda s, gc=gc: [(gc(s) - 0.32, -D + 0.15), (gc(s) - 0.32, -D)], [UNDER], lambda s, gc=gc: (gc(s), -D / 2))
            # (the slab beside the carriageway: only beyond its edge; where the loop lies over a deck its cut edge is
            # inside its own lanes, and a strip there lay over them, a pale slab on the road: Kobina's shots, 10 Nov)
            strip(b, rt, ss, h, lambda s: max(h(s), ti(s)), TOP_Z, TOPC)
            strip(b, rt, ss, to, lambda s: min(-h(s), ti(s)), TOP_Z, TOPC)
            for se, toward in ((s0, -1.0), (s1, 1.0)):
                if not any(abs((f1 if toward < 0 else f0) - se) <= 1.5 for f0, f1 in fill) and (name != "loop" or against(name, se) > 1.0):
                    C.out(b, [rt.P(se, t, dz) for t, dz in sec(se)], CONC, rt.P(se - toward, 0.0, -0.6))
        for s0, s1 in fill:
            ss = stations(rt, s0, s1, most=4.0, ts=wide)
            strip(b, rt, ss, to, ti, TOP_Z, TOPC)
            for side, tt in ((-1, to), (1, ti)):
                for a, c in zip(ss, ss[1:]):
                    m = 0.5 * (a + c)
                    if side > 0 and dist[name](m) is not None:
                        continue                          # (the other deck's fill is against it)
                    C.out(b, [rt.P(a, tt(a), z=rt.ground(a) - 0.4), rt.P(c, tt(c), z=rt.ground(c) - 0.4), rt.P(c, tt(c), TOP_Z),
                              rt.P(a, tt(a), TOP_Z)], PANEL, rt.P(m, 0.0, -1.0))
                if not low:
                    # (the panels' joints, every 3 m: a dark line a centimetre out from the wall)
                    run_ = 0.0
                    for a, c in zip(ss, ss[1:]):
                        L = c - a
                        k = math.floor((run_ + L) / 3.0) - math.floor(run_ / 3.0)
                        for q in range(k):
                            sj = a + (3.0 * (math.floor(run_ / 3.0) + q + 1) - run_)
                            if dist[name](sj) is not None and side > 0:
                                continue
                            off = side * 0.012
                            p0, p1 = rt.P(sj - 0.03, tt(sj) + off, z=rt.ground(sj) - 0.1), rt.P(sj + 0.03, tt(sj) + off, z=rt.ground(sj) - 0.1)
                            p2, p3 = rt.P(sj + 0.03, tt(sj) + off, -0.06), rt.P(sj - 0.03, tt(sj) + off, -0.06)
                            C.out(b, [p0, p1, p2, p3], JOINT, rt.P(sj, 0.0, -1.0))
                        run_ += L
        # abutments: where the fill meets the first span, a wall across the deck to the span's soffit
        for s0, s1 in deep:
            for f0, f1 in fill:
                for sa, fd in ((s0, -1.0), (s1, 1.0)):
                    if abs((f1 if fd < 0 else f0) - sa) > 1.5:
                        continue
                    x, y, _ = rt.P(sa, 0.0)
                    tx, ty = rt.tan(sa)
                    zg = min(rt.ground(sa), rt.ground(sa + fd * 1.2)) - 0.4
                    # (its top level under the road's lower end: the box runs 1.2 m down the ramp's 5 to 8 % from the
                    # abutment, and topped at the road there it stood 1 to 4.5 cm out of the road at its far end, a white
                    # strip across the deck: Kobina, 15 Nov 2026)
                    top = min(rt.road(sa), rt.road(sa + fd * 1.2)) - 0.06
                    b.obox(((x, y), (tx * fd, ty * fd), (-ty, tx)), 0.0, 1.2, to(sa), ti(sa), zg, top, PANEL)
        return deep, fill, ti, to

    built = {name: deck(name) for name in R}

    # ---- where the loop leaves the westbound and joins the southbound: the outer corner (where its outer edge crosses
    # the deck's) and the nose (where its inner edge parts from the deck's). The deck's railing stops at the corner and
    # the loop's outer railing starts there (Kobina's shot, 10 Nov 2026: a gap of 4 m between the two, the loop's
    # railing starting only once its deck was a metre wide); the deck's railing comes back at the nose
    lp = R["loop"]
    hdl = lambda s: lp.width(s) / 2 + EDGE

    def scan(lo, hi, test, last=False):
        ss_ = np.arange(lo, hi, 0.1)
        return next((float(s) for s in (ss_[::-1] if last else ss_) if test(s)), None)
    sx_w = scan(0.0, lp.L / 2, lambda s: against("loop", s) + hdl(s) >= 0.0)
    sn_w = scan(0.0, lp.L / 2, lambda s: against("loop", s) >= hdl(s) - 0.02)
    sx_s = scan(lp.L / 2, lp.L, lambda s: against("loop", s) + hdl(s) >= 0.0, last=True)
    sn_s = scan(lp.L / 2, lp.L, lambda s: against("loop", s) >= hdl(s) - 0.02, last=True)
    gaps = {}
    if sx_w is not None and sn_w is not None:
        gaps["wb"] = (R["wb"].near(*lp.P(sx_w, -hdl(sx_w))[:2])[0] + 0.2, R["wb"].near(*lp.P(sn_w, hdl(sn_w) - UP_W / 2)[:2])[0] - 0.3)
    if sx_s is not None and sn_s is not None:
        gaps["sb"] = (R["sb"].near(*lp.P(sn_s, hdl(sn_s) - UP_W / 2)[:2])[0] + 0.3, R["sb"].near(*lp.P(sx_s, -hdl(sx_s))[:2])[0] - 0.2)
    print(f"  loop: corner {sx_w}, nose {sn_w} (westbound {gaps.get('wb')}); nose {sn_s}, corner {sx_s} (southbound {gaps.get('sb')})")

    def loop_on(mname, s):
        """whether the loop's deck lies against this deck's outer edge at s (between the corner and the nose)"""
        g = gaps.get(mname)
        return g is not None and g[0] <= s <= g[1]

    # ---- edges: the outer upstand and railing (none where the loop runs on into a deck); the inner barriers
    def railing(rt, s0, s1, side, green=False, rails=None):
        """a concrete upstand and a galvanised three-rail railing along an edge (side -1 right, 1 left), at grade coming
        down; its rails within `rails` (s, s) if given"""
        lo0, lo1 = rt.up(s0) < 1.0, rt.up(s1) < 1.0
        ss = stations(rt, s0, s1, most=6.0, extra=[s0 + k for k in (0.5, 1.5, 3.0)] + [s1 - k for k in (0.5, 1.5, 3.0)])
        t_in = lambda s: side * (rt.width(s) / 2 + EDGE - UP_W)
        t_out = lambda s: side * (rt.width(s) / 2 + EDGE)
        k = lambda s: end_ramp(s, s0, s1, lo0, lo1)
        if low:
            prof = lambda s: [(t_in(s), TOP_Z), (t_in(s), 1.05), (t_out(s), 1.05), (t_out(s), -0.4)]
            F.sweep(b, rt, ss, prof, CONC)
            return
        up = lambda s: [(t_in(s) - side * 0.05, TOP_Z), (t_in(s) - side * 0.05, 0.08), (t_in(s), UP_H * k(s)), (t_out(s), UP_H * k(s)),
                        (t_out(s), TOP_Z)]
        F.sweep(b, rt, ss, up, CONC)
        for se, tw in ((ss[0], 1.0), (ss[-1], -1.0)):
            F.cap(b, rt, se, up(se), CONC, tw)
        # the rails, ending where the upstand comes down
        r0 = next((s for s in ss if k(s) > 0.99), None)
        r1 = next((s for s in reversed(ss) if k(s) > 0.99), None)
        if rails and r0 is not None and r1 is not None:
            r0, r1 = max(r0, rails[0]), min(r1, rails[1])
        if r0 is None or r1 is None or r1 - r0 < 2.0:
            return
        rs = stations(rt, r0, r1, tol=0.03, most=12.0, ts=(0.0,))
        tm = lambda s: side * (rt.width(s) / 2 + EDGE - UP_W / 2)
        for zr in RAILS:
            # (a rail as one strip, drawn both sides; the top one a strip and its top)
            hw_r = 0.035 if zr < RAILS[-1] else 0.045
            F.sweep(b, rt, rs, lambda s, zr=zr, hw_r=hw_r: [(tm(s), zr - hw_r), (tm(s), zr + hw_r)], GALV)
            if zr == RAILS[-1]:
                F.sweep(b, rt, rs, lambda s, zr=zr, hw_r=hw_r: [(tm(s) - hw_r, zr + hw_r), (tm(s) + hw_r, zr + hw_r)], GALV)
        for s in rt.stations(r0, r1, 2.0):
            x, y, z = rt.P(s, tm(s), UP_H)
            tx, ty = rt.tan(s)
            posts.append((post_t, (x, y, z), math.atan2(ty, tx), (1.0, 1.0, 1.0)))

    for name, rt in R.items():
        deep, fill, ti, to = built[name]
        t_ = tier(name)
        # outer edge (the loop: where it does not run on into a deck)
        # (a deck's outer edge has no railing where the loop's deck runs on from it: it leaves the westbound and joins the
        # southbound on their right; a railing there stood across the loop's lane, and in the collision a wall)
        # (the loop's railings only where its own deck is drawn, more than a metre of it beyond the deck it leaves or
        # joins: a railing began over the westbound's lanes there and hung in the air past its edge)
        # (10 Nov, later: from the corner where its outer edge crosses the westbound's to the one where it crosses the
        # southbound's, its upstand running 1.2 m on past each into the deck's, so the two railings' upstands meet; its
        # rails from corner to corner)
        if name == "loop":
            c0 = sx_w - 1.2 if sx_w is not None else 0.0
            c1 = sx_s + 1.2 if sx_s is not None else rt.L
            outer = [(max(a_, c0), min(c_, c1)) for a_, c_ in runs_of(rt, lambda s: rt.up(s) > 0.2) if min(c_, c1) - max(a_, c0) > 2.0]
            rails_ = (sx_w if sx_w is not None else 0.0, sx_s if sx_s is not None else rt.L)
        else:
            outer = runs_of(rt, lambda s: rt.up(s) > 0.2 and not loop_on(name, s))
            if name in gaps:
                # (runs are found every metre: the railing ends exactly at the corner and starts again at the nose)
                g0, g1 = gaps[name]
                outer = [(g1 if 0.0 <= a_ - g1 <= 1.5 else a_, g0 if 0.0 <= g0 - c_ <= 1.5 else c_) for a_, c_ in outer]
            rails_ = None
        for s0, s1 in outer:
            railing(rt, s0, s1, -1, rails=rails_)
            if not low and t_ != "top":
                F.lamps(posts, pole1, rt, s0 + 8.0, s1 - 8.0, -1, 30.0, EDGE - UP_W / 2)
                F.lamps(posts, head1, rt, s0 + 8.0, s1 - 8.0, -1, 30.0, EDGE - UP_W / 2)
        # inner edge: the loop's railing where it has parted from the decks; a deck's own barrier where no partner is
        # beside it (the median barrier between partners is laid below)
        if name == "loop":
            hd_ = rt.width(0.0) / 2 + EDGE
            for s0, s1 in runs_of(rt, lambda s: rt.up(s) > 0.2 and against(name, s) >= rt.width(s) / 2 + EDGE - 0.02):
                # (from the nose exactly, where the deck's railing stops: runs are found every metre)
                s0 = sn_w if sn_w is not None and abs(s0 - sn_w) <= 1.5 else s0
                s1 = sn_s if sn_s is not None and abs(s1 - sn_s) <= 1.5 else s1
                railing(rt, s0, s1, 1)
                # a nose where this railing meets the deck's (where the loop parts from the westbound, and where it
                # comes against the southbound)
                for se in (s0, s1):
                    if abs(against(name, se) - hd_) < 1.5 and 1.0 < se < rt.L - 1.0:
                        x, y, z = rt.P(se, hd_ - UP_W / 2)
                        pts = ring(x, y, 0.45, 8 if low else 14)
                        for k in range(len(pts)):
                            a_, c_ = pts[k], pts[(k + 1) % len(pts)]
                            C.out(b, [(a_[0], a_[1], z + TOP_Z - 0.02), (c_[0], c_[1], z + TOP_Z - 0.02), (c_[0], c_[1], z + UP_H), (a_[0], a_[1], z + UP_H)], CONC, (x, y, z))
                        C.up(b, [(px, py, z + UP_H) for px, py in pts], CONC)
        else:
            for s0, s1 in runs_of(rt, lambda s: rt.up(s) > 0.2 and not near_pair[name](s)):
                lo0, lo1 = rt.up(s0) < 1.0, rt.up(s1) < 1.0
                ss = stations(rt, s0, s1, most=6.0, extra=[s0 + k for k in (0.5, 1.5, 3.0)] + [s1 - k for k in (0.5, 1.5, 3.0)])
                if low:
                    prof = lambda s, rt=rt: [(rt.width(s) / 2 + 0.05, TOP_Z), (rt.width(s) / 2 + 0.05, 1.05), (rt.width(s) / 2 + 0.45, 1.05), (rt.width(s) / 2 + 0.45, TOP_Z)]
                else:
                    prof = lambda s, rt=rt, s0=s0, s1=s1, lo0=lo0, lo1=lo1: [(t, dz) for t, dz in nj_both(rt.width(s) / 2 + 0.35, 0.85 * end_ramp(s, s0, s1, lo0, lo1))]
                F.sweep(b, rt, ss, prof, CONC, closed=True)

    # ---- the barriers between partners: the top tier one on each deck's inner edge, the lamps in the gap between;
    # Nsawam Road's decks one barrier on the joint
    for ref, gap_mode in (("wb", "two"), ("sb", "one")):
        rt = R[ref]
        dn = dist[ref]
        for s0, s1 in runs_of(rt, lambda s: rt.up(s) > 0.2 and near_pair[ref](s)):
            lo0, lo1 = rt.up(s0) < 1.5, rt.up(s1) < 1.5
            ss = stations(rt, s0, s1, most=6.0, extra=[s0 + k for k in (0.5, 1.5, 3.0)] + [s1 - k for k in (0.5, 1.5, 3.0)],
                          ts=(0.0, 13.0, -6.0))
            if gap_mode == "two":
                # (each barrier's back 0.35 m off the joint: two barriers, a 0.7 m slot between for the lamp posts)
                cs_ = (lambda s: dn(s) / 2 - 0.65, lambda s: dn(s) / 2 + 0.65)
            else:
                cs_ = (lambda s: dn(s) / 2,)
            for cf in cs_:
                if low:
                    prof = lambda s, cf=cf: [(cf(s) - 0.2, TOP_Z), (cf(s) - 0.2, 1.05), (cf(s) + 0.2, 1.05), (cf(s) + 0.2, TOP_Z)]
                else:
                    prof = lambda s, cf=cf, s0=s0, s1=s1, lo0=lo0, lo1=lo1: nj_both(cf(s), 0.85 * end_ramp(s, s0, s1, lo0, lo1))
                F.sweep(b, rt, ss, prof, CONC, closed=True)
                for se, toward in ((ss[0], 1.0), (ss[-1], -1.0)):
                    C.out(b, [rt.P(se, t, dz) for t, dz in prof(se)], CONC, rt.P(se + toward, cf(se), 0.3))
            if gap_mode == "two" and not low:
                # the double-armed lamps on the median line every 32 m, a light over each deck
                for s in rt.stations(s0 + 10.0, s1 - 10.0, 32.0):
                    if rt.up(s) < 3.0:
                        continue
                    x, y, z = rt.P(s, dn(s) / 2, 0.0)
                    tx, ty = rt.tan(s)
                    ang = math.atan2(ty, tx) + math.pi / 2
                    posts.append((pole2, (x, y, z), ang, (1.0, 1.0, 1.0)))
                    posts.append((head2, (x, y, z), ang, (1.0, 1.0, 1.0)))

    # ---- piers
    others_fp = {}                                    # each route's footprint for the others' columns to keep clear of

    def footprint_clear(x, y, r, me, z_me=None):
        """a column of route `me` at (x, y): clear of the ground roads, and of every other route's deck that passes
        under `me` there (one passing over it does not matter)"""
        for name, rt in R.items():
            if name == me or (me in TOP and name in TOP) or (me in MIDDLE and name in MIDDLE):
                continue
            sr, d = rt.near(x, y)
            if 0.0 < sr < rt.L and abs(d) < rt.width(sr) / 2 + EDGE + r + 0.5:
                zm = z_me if z_me is not None else R[me].road(R[me].near(x, y)[0])
                if rt.road(sr) < zm - 1.0:
                    return False
        return F.clear_of(roads, x, y, r + 1.0)

    def column(x, y, zg, ztop, r, n=24):
        pts = ring(x, y, r, 12 if low else n)
        for k in range(len(pts)):
            a, c = pts[k], pts[(k + 1) % len(pts)]
            C.out(b, [(a[0], a[1], zg - 0.3), (c[0], c[1], zg - 0.3), (c[0], c[1], ztop), (a[0], a[1], ztop)], COLM, (x, y, zg))

    def hammer(rt, s, t_mid, reach, zsoff, small=False):
        """a top-tier pier: a big rounded column on the median line (2.6 m across the decks, 2.0 along) under a haunched
        hammerhead `reach` metres either way, 2.5 m deep over the column and 1.2 at its tips, two bearings under each
        deck's girders"""
        tx, ty = rt.tan(s)
        nx, ny = -ty, tx
        x, y, _ = rt.P(s, t_mid)
        z_top = zsoff - BEAR
        cn = lambda u, v, z: (x + tx * u + nx * v, y + ty * u + ny * v, z)
        dc, dt = (1.8, 0.9) if small else (2.5, 1.2)       # its depth over the column and at the tips
        prof = [(-reach, 0.0), (reach, 0.0), (reach, -dt), (reach * 0.55, -(dt + dc) / 2 - 0.2), (1.6, -dc), (-1.6, -dc),
                (-reach * 0.55, -(dt + dc) / 2 - 0.2), (-reach, -dt)]
        mid = cn(0.0, 0.0, z_top - 1.0)
        for k in range(len(prof)):
            (v0, z0), (v1, z1) = prof[k], prof[(k + 1) % len(prof)]
            C.out(b, [cn(-1.1, v0, z_top + z0), cn(-1.1, v1, z_top + z1), cn(1.1, v1, z_top + z1), cn(1.1, v0, z_top + z0)], COLM, mid)
        for u in (-1.1, 1.1):
            C.out(b, [cn(u, v, z_top + z) for v, z in prof], COLM, mid)
        n = 6 if low else 10
        pts = [(1.0 * math.sin(a), 0.3 + 1.0 * math.cos(a)) for a in (-math.pi / 2 + math.pi * k / n for k in range(n + 1))]
        pts += [(1.0 * math.sin(a), -0.3 + 1.0 * math.cos(a)) for a in (math.pi / 2 + math.pi * k / n for k in range(n + 1))]
        zg = rt.ground(s) - 0.3
        for k in range(len(pts)):
            (u0, v0), (u1, v1) = pts[k], pts[(k + 1) % len(pts)]
            C.out(b, [cn(u0, v0, zg), cn(u1, v1, zg), cn(u1, v1, z_top - dc + 0.02), cn(u0, v0, z_top - dc + 0.02)], COLM, cn(0.0, 0.0, zg + 1.0))
        if not low:
            for v in (-reach + 1.5, -reach * 0.35, reach * 0.35, reach - 1.5):
                b.obox(((x + nx * v - tx * 0.35, y + ny * v - ty * 0.35), (tx, ty), (nx, ny)), 0.0, 0.7, -0.35, 0.35, z_top,
                       z_top + BEAR + 0.02, BEARM)

    def portal(rt, s, D):
        """a middle-tier bent: two round columns under the deck's girders and a cap beam across"""
        tx, ty = rt.tan(s)
        nx, ny = -ty, tx
        w = rt.width(s) / 2 + EDGE
        z_top = rt.road(s) - D - BEAR
        x, y, _ = rt.P(s, 0.0)
        b.obox(((x - tx * 0.75, y - ty * 0.75), (tx, ty), (nx, ny)), 0.0, 1.5, -(w - 0.3), w - 0.3, z_top - 1.3, z_top, COLM,
               skip_bottom=False)
        for v in (-(w - 1.3), w - 1.3):
            px, py, _ = rt.P(s, v)
            column(px, py, rt.ground(s), z_top - 1.28, 0.65)
        if not low:
            for v in (-(w - 1.0), 0.0, w - 1.0):
                b.obox(((x + nx * v - tx * 0.3, y + ny * v - ty * 0.3), (tx, ty), (nx, ny)), 0.0, 0.6, -0.3, 0.3, z_top, z_top + BEAR + 0.02, BEARM)

    def tcap(rt, s, t, D):
        """a loop bent: a round column t metres off the middle under a T cap across the deck"""
        tx, ty = rt.tan(s)
        nx, ny = -ty, tx
        x, y, _ = rt.P(s, 0.0)
        hd = rt.width(s) / 2 + EDGE
        A_ = hd - 0.8
        z_top = rt.road(s) - D - BEAR
        cn = lambda u, v, z: (x + tx * u + nx * v, y + ty * u + ny * v, z)
        prof = [(-A_, 0.0), (A_, 0.0), (A_, -0.7), (min(A_, t + 1.1), -1.4), (max(-A_, t - 1.1), -1.4), (-A_, -0.7)]
        mid = cn(0.0, t, z_top - 0.7)
        for k in range(len(prof)):
            (v0, z0), (v1, z1) = prof[k], prof[(k + 1) % len(prof)]
            C.out(b, [cn(-0.9, v0, z_top + z0), cn(-0.9, v1, z_top + z1), cn(0.9, v1, z_top + z1), cn(0.9, v0, z_top + z0)], COLM, mid)
        for u in (-0.9, 0.9):
            C.out(b, [cn(u, v, z_top + z) for v, z in prof], COLM, mid)
        px, py, _ = rt.P(s, t)
        column(px, py, rt.ground(s), z_top - 1.38, 0.7)

    # the top tier: along the westbound deck, bents on the median line, one hammerhead carrying both decks
    wb = R["wb"]
    for s0, s1 in runs_of(wb, lambda s: wb.up(s) > LOW_UP):
        def valid(s):
            dn = dist["wb"](s)
            if dn is None:
                return False
            x, y, _ = wb.P(s, dn / 2)
            return footprint_clear(x, y, 1.4, "wb")
        for s in layout(s0, s1, valid, 32.0, 22.0, 40.0):
            dn = dist["wb"](s)
            eb = R["eb"]
            reach = dn / 2 + wb.width(s) / 2 + EDGE - 0.4
            zsoff = min(wb.road(s), eb.road(eb.near(*wb.P(s, dn)[:2])[0])) - DEPTH["top"]
            hammer(wb, s, dn / 2, reach, zsoff)
    # (where the top tier's decks are not paired: each its own hammerhead, as at its west end over the Odaw)
    for name in TOP:
        rt = R[name]
        for s0, s1 in runs_of(rt, lambda s: rt.up(s) > LOW_UP and not near_pair[name](s)):
            for s in layout(s0, s1, lambda s: footprint_clear(*rt.P(s, 0.0)[:2], 1.4, name), 32.0, 22.0, 40.0):
                hammer(rt, s, 0.0, rt.width(s) / 2 + EDGE - 0.4, rt.road(s) - DEPTH["top"])
    # the middle tier: under each deck a portal frame; where a road runs under the deck, a single column under a T cap
    # (off the middle if need be) or a wider portal straddling the road
    def middle_bent(rt, name, s):
        w = rt.width(s) / 2 + EDGE - 1.3
        if all(footprint_clear(*rt.P(s, v)[:2], 0.65, name) for v in (-w, w)):
            return ("portal", 0.0)
        for t in (0.0, 1.2, -1.2, 2.4, -2.4):
            if footprint_clear(*rt.P(s, t)[:2], 0.7, name):
                return ("tcap", t)
        for ws in (2.5, 4.0):
            ww = rt.width(s) / 2 + EDGE + ws
            if all(footprint_clear(*rt.P(s, v)[:2], 0.65, name) for v in (-ww, ww)):
                return ("straddle", ww)
        return None

    def straddle(rt, s, ww, D):
        """a portal frame straddling a road under the deck: its columns ww metres either side, a deep cap beam"""
        tx, ty = rt.tan(s)
        nx, ny = -ty, tx
        z_top = rt.road(s) - D - BEAR
        x, y, _ = rt.P(s, 0.0)
        b.obox(((x - tx * 0.8, y - ty * 0.8), (tx, ty), (nx, ny)), 0.0, 1.6, -(ww + 0.6), ww + 0.6, z_top - 1.5, z_top, COLM,
               skip_bottom=False)
        for v in (-ww, ww):
            px, py, _ = rt.P(s, v)
            column(px, py, rt.ground(s), z_top - 1.48, 0.7)
        if not low:
            w = rt.width(s) / 2 + EDGE
            for v in (-(w - 1.0), 0.0, w - 1.0):
                b.obox(((x + nx * v - tx * 0.3, y + ny * v - ty * 0.3), (tx, ty), (nx, ny)), 0.0, 0.6, -0.3, 0.3, z_top, z_top + BEAR + 0.02, BEARM)

    def pair_portal(s):
        """where the two middle decks run side by side: one portal under both, its columns outside both decks (it
        straddles the ground road under them on Nsawam Road); the columns' offsets from the southbound's centre"""
        sb_ = R["sb"]
        dn = dist["sb"](s)
        if dn is None or not near_pair["sb"](s):
            return None
        out = sb_.width(s) / 2 + EDGE + 0.9
        vs = (-out, dn + out)
        return vs if all(footprint_clear(*sb_.P(s, v)[:2], 0.7, "sb") for v in vs) else None

    def place_middle(rt, name, s):
        kind, v = middle_bent(rt, name, s)
        if kind == "portal":
            portal(rt, s, DEPTH["middle"])
        elif kind == "tcap":
            tcap(rt, s, v, DEPTH["middle"])
        else:
            straddle(rt, s, v, DEPTH["middle"])

    sb_r, nb_r = R["sb"], R["nb"]
    for s0, s1 in runs_of(sb_r, lambda s: sb_r.up(s) > LOW_UP):
        def median_ok(s):
            return near_pair["sb"](s) and footprint_clear(*sb_r.P(s, dist["sb"](s) / 2)[:2], 1.1, "sb")

        def ok(s):
            if near_pair["sb"](s):
                if pair_portal(s) is not None or median_ok(s):
                    return True
                x, y, _ = sb_r.P(s, dist["sb"](s))
                sn, _ = nb_r.near(x, y)
                return middle_bent(sb_r, "sb", s) is not None and middle_bent(nb_r, "nb", sn) is not None
            return middle_bent(sb_r, "sb", s) is not None
        for s in layout(s0, s1, ok, 28.0, 18.0, 36.0):
            vs = pair_portal(s)
            if vs is not None:
                # one cap beam under both decks, its columns at vs
                tx, ty = sb_r.tan(s)
                nx, ny = -ty, tx
                z_top = min(sb_r.road(s), nb_r.road(nb_r.near(*sb_r.P(s, dist["sb"](s))[:2])[0])) - DEPTH["middle"] - BEAR
                x, y, _ = sb_r.P(s, 0.0)
                b.obox(((x - tx * 0.8, y - ty * 0.8), (tx, ty), (nx, ny)), 0.0, 1.6, vs[0] - 0.6, vs[1] + 0.6, z_top - 1.5, z_top, COLM,
                       skip_bottom=False)
                for v in vs:
                    px, py, _ = sb_r.P(s, v)
                    column(px, py, sb_r.ground(s), z_top - 1.48, 0.7)
                if not low:
                    w = sb_r.width(s) / 2 + EDGE
                    for v in (-(w - 1.0), 0.0, w - 1.0, dist["sb"](s) - (w - 1.0), dist["sb"](s), dist["sb"](s) + (w - 1.0)):
                        b.obox(((x + nx * v - tx * 0.3, y + ny * v - ty * 0.3), (tx, ty), (nx, ny)), 0.0, 0.6, -0.3, 0.3, z_top,
                               z_top + BEAR + 0.02, BEARM)
            elif median_ok(s):
                # one column on the median under a hammerhead carrying both decks (roads under both outer sides)
                dn = dist["sb"](s)
                zsoff = min(sb_r.road(s), nb_r.road(nb_r.near(*sb_r.P(s, dn)[:2])[0])) - DEPTH["middle"]
                hammer(sb_r, s, dn / 2, dn / 2 + sb_r.width(s) / 2 + EDGE - 0.4, zsoff, small=True)
            elif near_pair["sb"](s):
                place_middle(sb_r, "sb", s)
                sn, _ = nb_r.near(*sb_r.P(s, dist["sb"](s))[:2])
                place_middle(nb_r, "nb", sn)
            else:
                place_middle(sb_r, "sb", s)
    for s0, s1 in runs_of(nb_r, lambda s: nb_r.up(s) > LOW_UP and not near_pair["nb"](s)):
        for s in layout(s0, s1, lambda s: middle_bent(nb_r, "nb", s) is not None, 28.0, 18.0, 36.0):
            place_middle(nb_r, "nb", s)
    # the loop: single columns under T caps, where it has parted from the decks
    lp = R["loop"]

    def loop_col(s):
        hd = lp.width(s) / 2 + EDGE
        for t in (0.0, 1.2, -1.2, 2.2, -2.2):
            if footprint_clear(*lp.P(s, t)[:2], 0.7, "loop"):
                return t
        return None
    for s0, s1 in runs_of(lp, lambda s: lp.up(s) > LOW_UP and against("loop", s) > 1.0):
        for s in layout(s0, s1, lambda s: loop_col(s) is not None, 24.0, 15.0, 32.0):
            tcap(lp, s, loop_col(s), DEPTH["loop"])
    b.done()

    plaza(low, ax, ay)

    if low:
        A.export("circle-low")
    else:
        A.instances("circ_inst", posts)
        A.export("circle", gpu_instances=True)


def plaza(low: bool, ax: float, ay: float) -> None:
    """the fountain plaza south-east of the interchange (notes section 4, the satellite at 0.24 m a pixel): along an axis
    from the statue east-north-east (77.3 deg) to the round fountain; in ground groups of their own on the levelled
    plaza (blender/sites/circle-ground.json). In the plaza's own axes: a along the axis from the statue, c across it
    (positive to the north-north-west), z over the plaza.
    - a horseshoe channel 3 m wide, blue-tiled with white kerbs: a west semicircle of 21.5 m round the podium, its arms
      east at c +-20 to round ends at a 44-45, with semicircular lobes outward; a lime-green light along its inner rim;
    - the podium: round, 7 m, 4.2 m up, red paved in a sunburst; its west half a cascade of eight blue-tiled steps with
      white nosings down to r 11.9, a warm light under each nosing; a low railing round its east half;
    - the statue on a tapered black granite plinth (2.6 m, a white medallion) on a grey step, facing down the axis;
    - from the podium east a walkway ramp down to the fountain's ring, red-tiled with blue edges, between low white
      walls 9 m apart;
    - two small round fountains either side of the walk and a square pedestal east of each;
    - the round fountain: a pool 5.2 m with a white rim, lit blue, a three-tier bowl in it, a red-paved ring to 7.8 m;
    - lawns east of the arms, the rest paved in grey."""
    TILE = A.op("tile", "#2f78b8", rough=0.3, wear=0.2)                # blue tiles
    WATER = A.op("glassy", "#3a7fae", rough=0.08)                       # water, a still surface
    RED = A.op("tile", "#a34a33", rough=0.6, wear=0.3)                 # red paving
    RED2 = A.op("tile", "#7f3626", rough=0.6, wear=0.3)
    WHITE = A.op("render", "#ebe9e3", rough=0.8, wear=0.3)
    PAVE = A.op("stone", "#b9b4aa", rough=0.85, wear=0.35)             # grey paving
    LAWN = A.op("lawn", "#5f8f3a")
    GRAN = A.op("stone", "#1d1c1c", rough=0.3, wear=0.1)               # black granite
    GREY = A.op("concrete", "#bdb9b0", rough=0.85, wear=0.3)
    # (bronze, floodlit at night: the "lit" finish, src/render/heroMaterial.ts hLit)
    BRONZE = A.op("lit", "#6a4a2c", rough=0.42, metal=0.85, wear=0.25)
    RAIL = A.op("metal", "#2f6a3a", rough=0.5, metal=0.6, wear=0.3)    # the podium's green railing
    STEP_L = A.op("lamp", "#ffe9c6")                                    # warm white under each step
    RIM_L = A.op("lamp", "#a6ff63")                                     # the channel's lime-green line
    POOL_L = A.op("lamp", "#3c8cff")                                    # the pools lit blue
    SPRAY = A.op("lamp", "#f2ecff")                                     # the round fountain's spray, lit
    sx, sy = STATUE[0] - ax, STATUE[1] - ay
    h = math.radians(AXIS)
    ux, uy = math.sin(h), math.cos(h)
    vx, vy = -uy, ux
    P = lambda a, c, z: (sx + ux * a + vx * c, sy + uy * a + vy * c, z)
    arc = lambda ca, cc, r, t0, t1, n: [(ca + r * math.cos(t), cc + r * math.sin(t)) for t in np.linspace(t0, t1, n)]

    def flat(g, pts2, z, mat, down=False):
        C.up(g, [P(a, c, z) for a, c in pts2], mat, down=down)

    def wall_ring(g, pts2, z0, z1, mat, inside, closed=True):
        n = len(pts2)
        for k in range(n if closed else n - 1):
            (a0, c0), (a1, c1) = pts2[k], pts2[(k + 1) % n]
            C.out(g, [P(a0, c0, z0), P(a1, c1, z0), P(a1, c1, z1), P(a0, c0, z1)], mat, P(inside[0], inside[1], 0.5 * (z0 + z1)))

    def band(g, line, w0, w1, z, mat):
        """a strip along a polyline (plaza axes) from w0 to w1 to its left, at z"""
        for (a0, c0), (a1, c1) in zip(line, line[1:]):
            da, dc = a1 - a0, c1 - c0
            l = math.hypot(da, dc) or 1.0
            na, nc = -dc / l, da / l
            C.up(g, [P(a0 + na * w0, c0 + nc * w0, z), P(a1 + na * w0, c1 + nc * w0, z), P(a1 + na * w1, c1 + nc * w1, z),
                     P(a0 + na * w1, c0 + nc * w1, z)], mat)

    def side(g, line, w, z0, z1, mat, inside_w):
        for (a0, c0), (a1, c1) in zip(line, line[1:]):
            da, dc = a1 - a0, c1 - c0
            l = math.hypot(da, dc) or 1.0
            na, nc = -dc / l, da / l
            q = [P(a0 + na * w, c0 + nc * w, z0), P(a1 + na * w, c1 + nc * w, z0), P(a1 + na * w, c1 + nc * w, z1), P(a0 + na * w, c0 + nc * w, z1)]
            am, cm = 0.5 * (a0 + a1) + na * inside_w, 0.5 * (c0 + c1) + nc * inside_w
            C.out(g, q, mat, P(am, cm, 0.5 * (z0 + z1)))

    # ---- the horseshoe channel: its centre line (the west arc and both arms), lobes as their own small rings
    west = arc(4.5, 0.0, 21.5, math.pi / 2, 3 * math.pi / 2, 41)
    dense = lambda pts: [(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t)
                         for i in range(len(pts) - 1) for t in np.linspace(0.0, 1.0, 6)[:-1]] + [pts[-1]]
    north = dense([(4.5, 21.5), (16.0, 21.0), (30.0, 20.3), (42.0, 19.7)])
    south = dense([(4.5, -21.5), (16.0, -21.0), (30.0, -20.5), (43.5, -19.9)])
    # (draped: each vertex on the levelled ground under it, as the paving is; a rigid piece stood on the mean ground of
    # its box, which reached off the level pad, and sank under the paving)
    for name, line in (("westch", west), ("northch", north[::-1]), ("southch", south)):
        g = A.Builder(f"drape-{name}")
        band(g, line, -1.5, 1.5, -0.35, TILE)               # the bed
        band(g, line, -1.45, 1.45, 0.08, WATER)             # the water (over the plaza's paving, under the kerbs' tops)
        for w_, iw in ((-1.5, 0.5), (1.5, -0.5)):
            side(g, line, w_, -0.35, 0.18, WHITE, iw)       # the kerbs' inner faces
        band(g, line, -1.8, -1.5, 0.18, WHITE)              # the kerbs' tops
        band(g, line, 1.5, 1.8, 0.18, WHITE)
        if not low:
            band(g, line, 1.5, 1.56, 0.19, RIM_L)            # (the lime line on the inner rim: the arc's left, the arms' inner side)
        g.done()
    # the arms' round ends and lobes: small round pools
    for name, (ca, cc, r) in (("endn", (42.0, 19.7, 1.5)), ("ends", (43.5, -19.9, 1.5)), ("lobn1", (17.3, 23.5, 3.0)), ("lobn2", (40.3, 22.4, 2.4)),
                              ("lobs1", (9.1, -23.6, 2.8)), ("lobs2", (37.5, -22.5, 3.0))):
        g = A.Builder(f"drape-{name}")
        rim = arc(ca, cc, r + 0.3, 0, 2 * math.pi, 25)[:-1]
        inner = arc(ca, cc, r, 0, 2 * math.pi, 25)[:-1]
        flat(g, inner, -0.35, TILE)
        flat(g, arc(ca, cc, r - 0.05, 0, 2 * math.pi, 25)[:-1], 0.08, WATER)
        wall_ring(g, inner[::-1], -0.35, 0.18, WHITE, (ca, cc))
        for k in range(len(rim)):
            k1 = (k + 1) % len(rim)
            C.up(g, [P(*inner[k], 0.18), P(*inner[k1], 0.18), P(*rim[k1], 0.18), P(*rim[k], 0.18)], WHITE)
        wall_ring(g, rim, -0.2, 0.18, WHITE, (ca, cc))
        g.done()

    # ---- the podium, its cascade, the plinth and the statue
    g = A.Builder("ground-podium-main")
    z_pod = 4.2
    n = 48
    disc = arc(0.0, 0.0, 7.0, 0, 2 * math.pi, n + 1)[:-1]
    # the sunburst: alternating red wedges
    for k in range(n):
        k1 = (k + 1) % n
        C.up(g, [P(0.0, 0.0, z_pod), P(*disc[k], z_pod), P(*disc[k1], z_pod)], RED if (k // 2) % 2 else RED2)
    # the east half's edge: a white wall down to the plaza, the railing on top
    east = [p for p in arc(0.0, 0.0, 7.0, -math.pi / 2, math.pi / 2, 25)]
    wall_ring(g, east, -0.1, z_pod, WHITE, (0.0, 0.0), closed=False)
    if not low:
        for (a0, c0), (a1, c1) in zip(east, east[1:]):
            for zr in (z_pod + 0.5, z_pod + 0.9):
                C.out(g, [P(a0, c0, zr - 0.03), P(a1, c1, zr - 0.03), P(a1, c1, zr + 0.03), P(a0, c0, zr + 0.03)], RAIL, P(0, 0, zr))
        for a_, c_ in east[::3]:
            g.obox(((P(a_, c_, 0)[0] - 0.03, P(a_, c_, 0)[1]), (1.0, 0.0), (0.0, 1.0)), 0.0, 0.06, -0.03, 0.03, z_pod, z_pod + 0.95, RAIL)
    # the cascade: eight steps on the west half from r 7.0 out to 11.9, each a tread, a riser and a nosing light
    n_st = 8
    ang = np.linspace(math.pi / 2, 3 * math.pi / 2, 33)
    for i in range(n_st):
        r0, r1 = 7.0 + i * (4.9 / n_st), 7.0 + (i + 1) * (4.9 / n_st)
        zt = z_pod - (i + 1) * (z_pod / n_st)                      # the tread's level (the last at the plaza)
        zr = zt + z_pod / n_st                                       # the step above
        for t0, t1 in zip(ang, ang[1:]):
            q = [P(r0 * math.cos(t0), r0 * math.sin(t0), zt), P(r1 * math.cos(t0), r1 * math.sin(t0), zt),
                 P(r1 * math.cos(t1), r1 * math.sin(t1), zt), P(r0 * math.cos(t1), r0 * math.sin(t1), zt)]
            C.up(g, q, TILE)
            C.out(g, [P(r0 * math.cos(t0), r0 * math.sin(t0), zt), P(r0 * math.cos(t1), r0 * math.sin(t1), zt),
                      P(r0 * math.cos(t1), r0 * math.sin(t1), zr), P(r0 * math.cos(t0), r0 * math.sin(t0), zr)], TILE, P(0, 0, zt - 3))
            # the white nosing on the step above and the light under it
            C.up(g, [P((r0 - 0.12) * math.cos(t0), (r0 - 0.12) * math.sin(t0), zr + 0.005), P(r0 * math.cos(t0), r0 * math.sin(t0), zr + 0.005),
                     P(r0 * math.cos(t1), r0 * math.sin(t1), zr + 0.005), P((r0 - 0.12) * math.cos(t1), (r0 - 0.12) * math.sin(t1), zr + 0.005)], WHITE)
            if not low:
                rr = r0 + 0.004
                C.out(g, [P(rr * math.cos(t0), rr * math.sin(t0), zr - 0.09), P(rr * math.cos(t1), rr * math.sin(t1), zr - 0.09),
                          P(rr * math.cos(t1), rr * math.sin(t1), zr - 0.04), P(rr * math.cos(t0), rr * math.sin(t0), zr - 0.04)], STEP_L, P(0, 0, zt - 3))
    # the cascade's two ends: walls closing the steps' sides where they meet the east half
    for sgn in (1.0, -1.0):
        q = [P(0.0, sgn * 7.0, -0.1), P(0.0, sgn * 11.9, -0.1), P(0.0, sgn * 11.9, z_pod / n_st), P(0.0, sgn * 7.0, z_pod)]
        C.out(g, q, TILE, P(-1.0, sgn * 9.0, 1.0))
    # the plinth: a grey step, the tapered black granite block with a thin cap and a white medallion
    sq = lambda hh, z: [P(-hh, -hh, z), P(hh, -hh, z), P(hh, hh, z), P(-hh, hh, z)]
    s0, s1 = sq(1.7, z_pod), sq(1.7, z_pod + 0.65)
    for k in range(4):
        C.out(g, [s0[k], s0[(k + 1) % 4], s1[(k + 1) % 4], s1[k]], GREY, P(0, 0, z_pod + 0.3))
    C.up(g, s1, GREY)
    b0, b1 = sq(1.1, z_pod + 0.65), sq(0.8, z_pod + 3.15)
    for k in range(4):
        C.out(g, [b0[k], b0[(k + 1) % 4], b1[(k + 1) % 4], b1[k]], GRAN, P(0, 0, z_pod + 1.9))
    c0, c1 = sq(0.88, z_pod + 3.15), sq(0.88, z_pod + 3.25)
    for k in range(4):
        C.out(g, [c0[k], c0[(k + 1) % 4], c1[(k + 1) % 4], c1[k]], GRAN, P(0, 0, z_pod + 3.2))
    C.up(g, c1, GRAN)
    if not low:
        # four warm uplights on the podium round the plinth's step, toward the statue
        for a_, c_ in ((2.6, 0.0), (-2.6, 0.0), (0.0, 2.6), (0.0, -2.6)):
            C.up(g, [P(a_ - 0.18, c_ - 0.18, z_pod + 0.03), P(a_ + 0.18, c_ - 0.18, z_pod + 0.03), P(a_ + 0.18, c_ + 0.18, z_pod + 0.03),
                     P(a_ - 0.18, c_ + 0.18, z_pod + 0.03)], STEP_L)
        # the medallion on the plinth's west face, toward the cascade
        md = [(-(0.95 - 0.3 * (zz - 1.6) / 2.5) - 0.01, 0.35 * math.cos(t), z_pod + 0.65 + 1.6 + 0.35 * math.sin(t)) for zz, t in
              ((1.6, tt) for tt in np.linspace(0, 2 * math.pi, 17)[:-1])]
        g.face([P(a, c, z) for a, c, z in md][::-1], WHITE)
    g.done()
    if not low:
        statue(P, z_pod + 3.25, BRONZE)

    # ---- the walkway: a ramp from the podium's east edge down to the fountain's ring between low white walls
    g = A.Builder("ground-midwalk-main")
    a_top, a_bot = 6.8, 40.0
    zw = lambda a: z_pod * (1.0 - min(1.0, max(0.0, (a - a_top) / (a_bot - a_top)))) + 0.05
    steps_a = np.linspace(a_top, a_bot, 12)
    for a0, a1 in zip(steps_a, steps_a[1:]):
        C.up(g, [P(a0, -3.6, zw(a0)), P(a1, -3.6, zw(a1)), P(a1, 3.6, zw(a1)), P(a0, 3.6, zw(a0))], RED)
        for c0_, c1_ in ((3.6, 4.1), (-4.1, -3.6)):
            C.up(g, [P(a0, c0_, zw(a0) + 0.01), P(a1, c0_, zw(a1) + 0.01), P(a1, c1_, zw(a1) + 0.01), P(a0, c1_, zw(a0) + 0.01)], TILE)
        for cw in (-4.4, 4.4):
            # (the walls: 0.25 thick, 0.8 over the walk, down to the plaza on their outer faces)
            sg = 1.0 if cw > 0 else -1.0
            for c_face, z_lo in ((cw - sg * 0.12, None), (cw + sg * 0.12, -0.1)):
                zl0 = zw(a0) if z_lo is None else z_lo
                zl1 = zw(a1) if z_lo is None else z_lo
                C.out(g, [P(a0, c_face, zl0), P(a1, c_face, zl1), P(a1, c_face, zw(a1) + 0.8), P(a0, c_face, zw(a0) + 0.8)], WHITE,
                      P(0.5 * (a0 + a1), cw - sg * 3.0 if z_lo is None else cw + sg * 3.0, 0.3))
            C.up(g, [P(a0, cw - 0.12, zw(a0) + 0.8), P(a1, cw - 0.12, zw(a1) + 0.8), P(a1, cw + 0.12, zw(a1) + 0.8), P(a0, cw + 0.12, zw(a0) + 0.8)], WHITE)
    # (the ramp's mass under the walk is closed by the walls' outer faces; its foot is the ring's)
    g.done()

    # ---- the two small fountains and their pedestals, the lawns, the grey paving round it all
    for name, (ca, cc) in (("pooln", (21.5, 9.6)), ("pools", (21.5, -10.2))):
        g = A.Builder(f"ground-mid{name}-main")
        rim = arc(ca, cc, 2.9, 0, 2 * math.pi, 25)[:-1]
        flat(g, arc(ca, cc, 2.65, 0, 2 * math.pi, 25)[:-1], -0.25, TILE)
        flat(g, arc(ca, cc, 2.62, 0, 2 * math.pi, 25)[:-1], 0.15, WATER)
        wall_ring(g, rim, -0.1, 0.45, WHITE, (ca, cc))
        wall_ring(g, arc(ca, cc, 2.65, 0, 2 * math.pi, 25)[:-1][::-1], -0.25, 0.45, WHITE, (ca, cc))
        for k in range(len(rim)):
            k1 = (k + 1) % len(rim)
            inner = arc(ca, cc, 2.65, 0, 2 * math.pi, 25)[:-1]
            C.up(g, [P(*inner[k], 0.45), P(*inner[k1], 0.45), P(*rim[k1], 0.45), P(*rim[k], 0.45)], WHITE)
        if not low:
            for k in range(len(rim)):
                k1 = (k + 1) % len(rim)
                inner = arc(ca, cc, 2.64, 0, 2 * math.pi, 25)[:-1]
                C.out(g, [P(*inner[k], 0.17), P(*inner[k1], 0.17), P(*inner[k1], 0.25), P(*inner[k], 0.25)], POOL_L, P(ca, cc, 1.0))
        pa = ca + 6.5
        g.obox(((P(pa, cc, 0)[0], P(pa, cc, 0)[1]), (ux, uy), (vx, vy)), -1.5, 1.5, -1.5, 1.5, -0.1, 0.9, WHITE)
        g.done()
    g = A.Builder("drape-plaza")
    # grey paving: the D inside the channel (but the podium, cascade, walk and pools) and an apron outside it
    D_out = arc(4.5, 0.0, 24.0, math.pi / 2, 3 * math.pi / 2, 33) + [(46.0, -22.5), (58.0, -12.0), (58.0, 12.0), (46.0, 22.5)]
    flat(g, D_out[::-1] if False else D_out, 0.02, PAVE)
    # lawns east of the arms, outside the channel
    for cc in (1.0, -1.0):
        flat(g, [(30.0, cc * 22.5), (46.0, cc * 22.5), (54.0, cc * 14.0), (34.0, cc * 14.0)][::int(cc)], 0.04, LAWN)
    g.done()

    # ---- the round fountain: the pool (tiled, water, a white rim lit blue inside), a three-tier bowl, the red ring
    g = A.Builder("ground-midfountain-main")
    fa = 48.8
    ring_ = lambda r, nn=40: arc(fa, 0.0, r, 0, 2 * math.pi, nn + 1)[:-1]
    # the red ring (a flat annulus on the plaza)
    o, i_ = ring_(7.8), ring_(5.6)
    for k in range(40):
        k1 = (k + 1) % 40
        C.up(g, [P(*i_[k], 0.05), P(*i_[k1], 0.05), P(*o[k1], 0.05), P(*o[k], 0.05)], RED)
    flat(g, ring_(5.2), -0.45, TILE)
    flat(g, ring_(5.15), 0.1, WATER)
    wall_ring(g, ring_(5.6), -0.1, 0.5, WHITE, (fa, 0.0))
    wall_ring(g, ring_(5.2)[::-1], -0.45, 0.5, WHITE, (fa, 0.0))
    rim_o, rim_i = ring_(5.6), ring_(5.2)
    for k in range(40):
        k1 = (k + 1) % 40
        C.up(g, [P(*rim_i[k], 0.5), P(*rim_i[k1], 0.5), P(*rim_o[k1], 0.5), P(*rim_o[k], 0.5)], WHITE)
    if not low:
        band_ = ring_(5.18)
        for k in range(40):
            k1 = (k + 1) % 40
            C.out(g, [P(*band_[k], 0.12), P(*band_[k1], 0.12), P(*band_[k1], 0.22), P(*band_[k], 0.22)], POOL_L, P(fa, 0.0, 1.0))
        # the three-tier bowl: a stem and three bowls, smaller as they rise, and the spray lit at its top
        for (r_b, z_b, r_s) in ((1.9, 0.9, 0.35), (1.2, 1.7, 0.25), (0.6, 2.35, 0.15)):
            stem = ring_(r_s, 12)
            wall_ring(g, stem, z_b - 0.8, z_b, WHITE, (fa, 0.0))
            top_, bot_ = ring_(r_b, 24), ring_(r_b * 0.35, 24)
            for k in range(24):
                k1 = (k + 1) % 24
                C.out(g, [P(*bot_[k], z_b - 0.25), P(*bot_[k1], z_b - 0.25), P(*top_[k1], z_b), P(*top_[k], z_b)], WHITE, P(fa, 0.0, z_b - 2.0))
            flat(g, ring_(r_b * 0.92, 24), z_b - 0.05, WATER)
        spray = ring_(0.12, 8)
        wall_ring(g, spray, 2.35, 3.6, SPRAY, (fa, 0.0))
    g.done()


def statue(P, z0: float, mat) -> None:
    """the figure in the statue's pose (notes 4: standing, the right arm raised and bent, the palm open above the head;
    the left hand on a long walking stick planted forward and to the left; a smock flaring to mid-thigh over trousers),
    about 4.5 m to the top of the head: modelled in metaballs (smooth limbs that run into each other), made a mesh and
    thinned; bronze, a figure in the pose and not a likeness. In the ground group of the podium it stands on."""
    import bmesh as _bm
    import bpy
    from mathutils import Matrix, Vector
    S = 2.5                                           # a man of 1.8 m, two and a half times life
    mb = bpy.data.metaballs.new("statue_mb")
    mb.resolution = 0.035
    mb.threshold = 0.6

    # (an element's surface stands at about 0.67 of its radius with the default stiffness 2 and this threshold: each
    # radius below is the surface's, made the element's by K)
    K = 1.49

    def ball(x, y, z, r):
        e = mb.elements.new(type="BALL")
        e.co, e.radius = (x, y, z), r * K

    def ell(x, y, z, rx, ry, rz):
        e = mb.elements.new(type="ELLIPSOID")
        e.co, e.radius = (x, y, z), K
        e.size_x, e.size_y, e.size_z = rx, ry, rz

    def cap(p, q, r):
        """a capsule from p to q, its surface r round its axis"""
        p, q = Vector(p), Vector(q)
        e = mb.elements.new(type="CAPSULE")
        e.co = (p + q) / 2
        d = q - p
        e.size_x = d.length / 2
        e.radius = r * K
        e.rotation = Vector((1.0, 0.0, 0.0)).rotation_difference(d.normalized())
    # (figure axes: x forward, y to his left, z up, his feet at 0; human metres)
    for sy in (1.0, -1.0):
        cap((0.0, sy * 0.105, 0.09), (0.02, sy * 0.10, 0.50), 0.06)          # shins
        cap((0.02, sy * 0.10, 0.50), (0.0, sy * 0.10, 0.90), 0.078)          # thighs (trousers)
        ell(0.07, sy * 0.11, 0.045, 0.13, 0.055, 0.04)                       # feet
    ell(0.0, 0.0, 1.20, 0.14, 0.21, 0.26)                                      # the smock: chest and belly
    ell(0.0, 0.0, 0.98, 0.17, 0.25, 0.16)                                      # ... flaring
    ell(0.0, 0.0, 0.84, 0.20, 0.29, 0.07)                                      # ... to its hem at mid-thigh
    ell(0.0, 0.0, 1.41, 0.11, 0.22, 0.07)                                      # shoulders
    cap((0.0, 0.0, 1.44), (0.01, 0.0, 1.56), 0.052)                            # neck
    ell(0.015, 0.0, 1.665, 0.10, 0.085, 0.115)                                 # head
    ell(0.10, 0.0, 1.655, 0.02, 0.018, 0.03)                                   # nose
    # the right arm (his right: -y) raised, bent at the elbow, the open palm above his head
    cap((0.0, -0.20, 1.40), (0.04, -0.36, 1.56), 0.062)                        # upper arm in its short sleeve
    cap((0.04, -0.36, 1.56), (0.08, -0.36, 1.86), 0.042)                       # forearm
    ell(0.08, -0.36, 1.95, 0.025, 0.05, 0.085)                                 # the open palm
    # the left arm down on the stick
    cap((0.0, 0.20, 1.40), (0.07, 0.27, 1.13), 0.062)
    cap((0.07, 0.27, 1.13), (0.23, 0.28, 0.98), 0.042)
    ball(0.25, 0.28, 0.96, 0.05)
    ob = bpy.data.objects.new("statue_tmp", mb)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob)
    # (thinned to about 4000 triangles)
    bm = _bm.new()
    bm.from_mesh(me)
    _bm.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    fig = bpy.data.objects.new("ground-podium-statue", me)
    bpy.context.scene.collection.objects.link(fig)
    n_tri = len(me.polygons)
    if n_tri > 4500:
        mod = fig.modifiers.new("thin", "DECIMATE")
        mod.ratio = 4500 / n_tri
        bpy.context.view_layer.objects.active = fig
        fig.select_set(True)
        with bpy.context.temp_override(object=fig, active_object=fig, selected_objects=[fig]):
            bpy.ops.object.modifier_apply(modifier="thin")
    # the stick: a thin rod from the ground forward-left up into his left hand
    sb = _bm.new()
    p0, p1 = Vector((0.42, 0.30, 0.0)), Vector((0.25, 0.28, 1.25))
    d = (p1 - p0).normalized()
    a_ = d.orthogonal().normalized()
    b_ = d.cross(a_)
    ringv = lambda c: [sb.verts.new(c + (a_ * math.cos(2 * math.pi * k / 8) + b_ * math.sin(2 * math.pi * k / 8)) * 0.022) for k in range(8)]
    r0, r1 = ringv(p0), ringv(p1)
    for k in range(8):
        sb.faces.new([r0[k], r0[(k + 1) % 8], r1[(k + 1) % 8], r1[k]])
    sb.to_mesh(me2 := bpy.data.meshes.new("stick"))
    sb.free()
    stick = bpy.data.objects.new("ground-podium-stick", me2)
    bpy.context.scene.collection.objects.link(stick)
    # into place: scaled, turned to face down the axis, on the plinth
    o = Vector(P(0.0, 0.0, z0))
    f = Vector(P(1.0, 0.0, z0)) - o
    rot = Matrix.Rotation(math.atan2(f.y, f.x), 4, "Z")
    M = Matrix.Translation(o) @ rot @ Matrix.Scale(S, 4)
    for obj in (fig, stick):
        obj.data.transform(M)
        obj.data.materials.clear()
        obj.data.materials.append(mat)
        for poly in obj.data.polygons:
            poly.use_smooth = True


build(low=False)
build(low=True)
