"""Railway bridges laid by hand: where the railway crosses a road on a bridge, the track is lifted onto the bridge and
the embankments either side of it, which this stage cannot find for itself: OSM tags the bridge (bridge=yes, layer 1)
but nothing tells how high it stands, and the elevation model is too coarse to show a 25 m wide bank. Without a site
here a railway is draped on the ground and broken where it meets a road, as if it crossed it on the level.

A site keeps OSM's line and gets:
  - a level: the formation (what the ballast stands on) a clearance over the road it crosses, flat across the span;
  - embankments either side, falling away at a steady grade with a rounded top until they meet the ground.
Where it is up, the track goes to the packs as bridge records (pack.py `br_*`): kind 3 is the span, built in the
workers as a single-track deck (src/gen/deck.ts: box girder, parapet railings, a two-column pier clear of the roads
below), kind 4 the embankment (src/gen/roads.ts railBank: formation, side slopes, the abutment wall and stone-pitched
slopes at the span, the ballast, sleepers and rails on top). `br_lanes` carries the gauge in centimetres; `br_f` marks
the vertex at the abutment (bit 2, with bits 4-7 the room in front of it, half metres: how far its stone-pitched
slopes may spill towards the road) and the joins between pieces (bit 3). The track on the ground keeps its old lines.

Liberation Road (Kobina, 22 Oct 2026: "there is a rail way that passes over a bridge behind the African regent hotel,
you drew the rail way on the lower road"): Street View, Sept 2024, from both carriageways and from under the deck
(5.6185,-0.1761): a concrete beam bridge over the whole road, a steel railing on its edges, a pier of two round columns
on the median, a concrete abutment to the ground at each end with stone-pitched slopes beside it, the track on an
embankment either side. A minibus under it gives about 5.1 m from the road to the girders and 1.3 m of girder: the
formation 6.5 m over the road. How far the banks run is not seen from the road: 2% (the grade the Accra-Tema branch is
taken to have), which brings the east bank down before the Airport Bypass bridge, where the railway is on the ground and
the road dug under it (not built here: that one needs a cutting, cuts.py).
"""
from __future__ import annotations

import math
from collections import defaultdict

import numpy as np
import shapely
from shapely.geometry import LineString, Point
from shapely.ops import substring

SITES: dict[str, dict] = {
    "liberation": {
        "way": 187792808,                 # Eastern Railway Line over Liberation Road (bridge=yes, layer 1, 46 m)
        "clear": 6.5,                     # formation over the road's ground where the rail crosses it
        "grade": 0.02,                    # the banks fall away at this grade...
        "round": 60.0,                    # ...after a rounded top this long (a vertical curve)
    },
}

SPAN_W = 5.2          # the deck between its parapets (single track and a walkway each side)
BANK_W = 6.0          # the formation on an embankment: the ballast and a shoulder each side
SLOPE = 1.5           # the banks' sides, horizontal over vertical
PIECE = 96.0          # longest piece of bank in one record (records go to the chunk of their middle)
STEP = 3.0            # vertices along a bank
REACH = 1500.0        # how far along the railway either side of a bridge the profile is looked for
F_ABUT, F_JOIN = 4, 8
VERGE = 2.0           # what is taken to lie between a carriageway and an abutment (a shoulder, a footway)


def _chain(wid: int, rails: dict) -> tuple[LineString, float, float] | None:
    """the railway through bridge way `wid`, end to end with the ways that continue it (one way on at each end node,
    up to REACH): the line, and where the bridge starts and ends on it"""
    if wid not in rails:
        return None
    ends = defaultdict(list)
    for k, (ln, ids) in rails.items():
        ends[int(ids[0])].append(k)
        ends[int(ids[-1])].append(k)
    ln, ids = rails[wid]
    mid = list(ln.coords)
    used = {wid}

    def extend(node: int) -> list:
        out, reach = [], 0.0
        while reach < REACH:
            nxt = [k for k in ends[node] if k not in used]
            if len(nxt) != 1:
                break
            k = nxt[0]
            used.add(k)
            l2, i2 = rails[k]
            cs = list(l2.coords)
            if int(i2[0]) == node:
                node = int(i2[-1])
            else:
                cs, node = cs[::-1], int(i2[0])
            out += cs[1:]
            reach += l2.length
        return out

    after = extend(int(ids[-1]))
    before = extend(int(ids[0]))[::-1]
    line = LineString(before + mid + after)
    a = LineString(before + mid[:1]).length if before else 0.0
    return line, a, a + ln.length


def _ramp(t: np.ndarray, grade: float, R: float) -> np.ndarray:
    """how far a bank has fallen t metres from the span: a parabola R long, then the straight grade"""
    return np.where(t < R, grade * t * t / (2 * R), grade * (t - R / 2))


def build(lines: list, ways: list, ground_at, paths: set, stats) -> tuple[list, list]:
    """The sites' records (bridge records, pack kinds 3 and 4) and where the track is up (lines along it, for taking
    it out of the railway on the ground). `lines`: OSM's lines; `ways`: the roads as laid; `ground_at(x, y)`: the
    terrain as graded."""
    rails = {wid: (LineString(xy), ids) for kind, wid, t, xy, ids in lines
             if kind == "railway" and t.get("railway") in ("rail", "light_rail", "narrow_gauge")}
    gauge = {wid: t.get("gauge") for kind, wid, t, xy, ids in lines if kind == "railway"}
    road_tree = shapely.STRtree([w["line"] for w in ways])
    records, up = [], []
    for sid, s in SITES.items():
        ch = _chain(s["way"], rails)
        if ch is None:
            print(f"  railway bridge {sid}: way {s['way']} not found", flush=True)
            continue
        line, a, b = ch
        span = substring(line, a, b)
        # the level: the clearance over the highest road it crosses (a carriageway on the ground)
        hits = []
        for j in road_tree.query(span, predicate="intersects"):
            w = ways[j]
            if w["bridge"] or w["cls"] in paths:
                continue
            g = span.intersection(w["line"])
            hits += [ground_at(p.x, p.y) for p in getattr(g, "geoms", [g]) if p.geom_type == "Point"]
        if not hits:
            hits = [ground_at(*span.coords[0]), ground_at(*span.coords[-1])]
        level = max(hits) + s["clear"]
        # the room in front of each abutment: from the span's end to the nearest carriageway under it, less a verge
        under = [ways[j]["line"].buffer(ways[j]["width"] / 2) for j in road_tree.query(span, predicate="intersects")
                 if not ways[j]["bridge"] and ways[j]["cls"] not in paths]
        cover = span.intersection(shapely.union_all(under)) if under else None
        at = sorted(v for q in getattr(cover, "geoms", [cover]) if q is not None and q.geom_type == "LineString"
                    for v in (span.project(Point(q.coords[0])), span.project(Point(q.coords[-1]))))
        room = [at[0] - VERGE, (b - a) - at[-1] - VERGE] if at else [0.0, 0.0]
        room = [int(max(0.0, min(7.5, r)) / 0.5) << 4 for r in room]
        # the banks: from each end of the span outwards until they meet the ground
        L = line.length
        toes = []
        for sign, start in ((-1, a), (1, b)):
            t = np.arange(0.0, max(0.0, (L - start) if sign > 0 else start), 1.0)
            if not len(t):
                toes.append(start)
                continue
            z = level - _ramp(t, s["grade"], s["round"])
            g = np.array([ground_at(*line.interpolate(start + sign * v).coords[0]) for v in t])
            under = np.flatnonzero(z - g <= 0.0)
            if not len(under):
                print(f"  railway bridge {sid}: the bank does not meet the ground within {t[-1]:.0f} m", flush=True)
                toes.append(start + sign * t[-1])
                continue
            i = int(under[0])
            # (where the bank's height crosses zero, between the metre before and this one)
            e0, e1 = (z[i - 1] - g[i - 1], z[i] - g[i]) if i > 0 else (0.0, 0.0)
            f = e0 / (e0 - e1) if e0 - e1 > 1e-9 else 0.0
            toes.append(start + sign * (t[i - 1] + f if i > 0 else 0.0))
        lo, hi = toes
        gc = gauge.get(s["way"])
        gcm = 107 if gc in (None, "1067") else int(round(float(gc) / 10.0))

        def rec(part: LineString, kind: int, zs: list, flags: list) -> dict:
            cs = list(part.coords)
            return {"id": s["way"], "line": part, "z": np.array(zs), "e": np.array([z - ground_at(x, y) for (x, y), z in zip(cs, zs)]),
                    "width": SPAN_W if kind == 3 else BANK_W, "mat": 7, "cls": "rail", "kind": kind, "lanes": gcm,
                    "oneway": False, "flags": np.array(flags, np.uint8), "rail": sid}

        # the span: level from abutment to abutment, a vertex every few metres
        n = max(2, int(math.ceil((b - a) / STEP)) + 1)
        vs = np.linspace(a, b, n)
        records.append(rec(LineString([line.interpolate(v).coords[0] for v in vs]), 3, [level] * n, [0] * n))
        # the banks, from the abutment out, in pieces
        for start, end in ((a, lo), (b, hi)):
            length = abs(end - start)
            if length < 1.0:
                continue
            sign = 1 if end > start else -1
            n = max(2, int(math.ceil(length / STEP)) + 1)
            ts = np.linspace(0.0, length, n)
            zs = level - _ramp(ts, s["grade"], s["round"])
            pts = [line.interpolate(start + sign * v).coords[0] for v in ts]
            fl = [(F_ABUT | room[0 if start == a else 1]) if i == 0 else 0 for i in range(n)]
            per = max(2, int(PIECE // STEP))
            i0 = 0
            while i0 < n - 1:
                i1 = min(n - 1, i0 + per)
                f = fl[i0:i1 + 1]
                if i0 > 0:
                    f[0] |= F_JOIN
                if i1 < n - 1:
                    f[-1] |= F_JOIN
                records.append(rec(LineString(pts[i0:i1 + 1]), 4, [float(z) for z in zs[i0:i1 + 1]], f))
                i0 = i1
        up.append(substring(line, lo, hi))
        stats["rail_bridges"] += 1
        stats["rail_bank_m"] += int(round((a - lo) + (hi - b)))
        print(f"  railway bridge {sid}: formation {level:.2f} m ({s['clear']} m over the road), span {b - a:.0f} m, "
              f"banks {a - lo:.0f} m and {hi - b:.0f} m at {s['grade'] * 100:.1f}%", flush=True)
    return records, up


def footprint(r: dict) -> shapely.Geometry:
    """the ground a record covers: a bank out to its toes (approximately: the slopes from its height over the ground
    under its middle), a span its deck"""
    cs = np.asarray(r["line"].coords)
    if r["kind"] == 3 or len(cs) < 2:
        return r["line"].buffer(r["width"] / 2, cap_style="flat")
    left, right = [], []
    for i in range(len(cs)):
        p, q = cs[max(0, i - 1)], cs[min(len(cs) - 1, i + 1)]
        tx, ty = q[0] - p[0], q[1] - p[1]
        tl = math.hypot(tx, ty) or 1.0
        nx, ny = -ty / tl, tx / tl
        o = r["width"] / 2 + SLOPE * max(0.0, float(r["e"][i]))
        left.append((cs[i][0] + nx * o, cs[i][1] + ny * o))
        right.append((cs[i][0] - nx * o, cs[i][1] - ny * o))
    return shapely.Polygon(left + right[::-1]).buffer(0)


def off_ground(line: LineString, up: list) -> LineString | shapely.Geometry:
    """a railway line without the stretches where it is up on a site's bridge and banks"""
    for u in up:
        if line.distance(u) < 0.5:
            line = line.difference(u.buffer(0.3, cap_style="flat"))
    return line
