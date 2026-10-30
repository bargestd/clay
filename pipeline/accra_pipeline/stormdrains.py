"""Storm drains laid by hand: Accra's big concrete channels, which OSM maps as rivers (Kobina, 30 Oct 2026, the Odaw from
Achimota to Kwame Nkrumah Circle: "the storm drain (which you made a water body) is also on lower ground, wayyy
deeper. use the storm drain entity. it stretched all the way to Nkrumah circle").

Until then the pipeline drew the Odaw as water at the ground's level: its waterway line painted 14 m wide (ground.py),
its riverbank areas laid flat at their level and carved down on the 31 m heightmap (terrain.py hydro, inland_depth),
and rows of the editor's City water (waterbodies.py). Now it is the editor's storm drain (src/gen/drains.ts, world.json
`drains`): a concrete channel `d` m under the ground beside it, with water and rubbish on its floor. Street View (Aug to
Oct 2024, from the bridges over it and the roads beside it) and the satellite: sloped concrete panels down to a flat
floor from Achimota to Alajo, upright walls with a coping from Alajo to Circle, about 4 m deep, 18 to 26 m across.

A site: the OSM ways chained along its course (north to south), `start` and `end` (points by the line where the drain
begins and ends), `areas` (OSM water areas over it: across it they give its width and middle), `carved` (those terrain.py carved a bed
into), and `looks` (by metres
along it from the start, each the look from there on), `mouths` (whether it comes out of a culvert at its start and
goes into one at its end). From those:
- `layout()`: its middle line, the stretches between culverts and the width of each. A road on the ground over it (the
  N1 at Achimota) is a culvert: the drain stops at each side of it, a culvert's mouth in its end. A road on a deck over
  it lets it run on under (src/gen/roads.ts draws a deck over an open drain before the drains' stencil mask).
- `drain_rows()`: the stretches as world.json `drains` rows (`python -m accra_pipeline.stormdrains rows`).
- `patches()`: the ground beside it as it was before the river's bed was carved into it (the heightmap bridged straight
  across the carve, along the carved areas only: elsewhere the valley is the land's own), as grade.bin patches where
  that lifts it LIFT_MIN or more (roads.py writes them with the cuttings'): the drain digs its own channel from the rim.
- `dry()`: the water cells over it made land, the class found most beside it (ground.py, and `python -m
  accra_pipeline.stormdrains dry` on a ground.npz).
- `footprints()`: where it lies, which waterbodies.py leaves out of the water rows and vegetation.py keeps trees off.
"""
from __future__ import annotations

import json
import math
import pickle
import sys
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point
from shapely.ops import linemerge, substring

from . import cuts
from .fetch import CACHE
from .frame import DETAIL

STAGE = CACHE / "stage"
ROOT = Path(__file__).resolve().parents[2]
RES = cuts.RES
STEP = 5.0                 # the middle line's stations (m)
CULVERT_PAD = 1.0          # a drain stops this far short of a road on the ground over it
CULVERT_MIN = 3.0          # a road crossing it narrower than this along it is not a culvert (a path's corner)
CLEAR = 0.5                # its edges keep this far off a road beside it
CARVE_B, CARVE_BLEND = 34.0, 16.0   # the heightmap is bridged across this far either side of the middle, blended over this
LIFT_MIN = 0.25            # ... where that lifts the ground at least this much (m)
PATCH_LEN = 300.0          # the grading in patches along the line this long
DRY_REACH = 18.0           # water cells within this of a drain's edge are made land

PIECE, TRANSITION = 200.0, 15.0    # a stretch is laid in pieces about this long; a look changes over this
JOINT_SLIDE = 40.0                 # a joint between pieces may move this far to where the line runs straight
# The looks (src/data/worldEdits.ts DrainSpec, every piece a storm drain with a floor): `w` the width across the top
# where no area gives one, `d` the depth from the ground to the floor, `h` the coping or parapet over the ground
SLOPED = {"shape": "sloped", "w": 22.0, "d": 4.0, "h": 0.2, "water": 0.4, "litter": 0.5}
UPRIGHT = {"shape": "upright", "w": 20.0, "d": 4.0, "h": 0.2, "water": 0.4, "litter": 0.5}

SITES = {
    # The Odaw: from the Achimota Forest Road bridge (where OSM's drain area begins) under the N1 at the Achimota
    # Overhead (a culvert under the highway and its slip roads), past Abeka Junction, Alajo, Kawukudi and Avenor, to
    # Kwame Nkrumah Circle, where it goes under the interchange (OSM layer -2). Sloped panels to the Alajo Street bridge,
    # upright walls from there (Street View at Alajo and Avenor, Aug 2024).
    "odaw": {"name": "Odaw drain", "ways": [129824089, 20913174, 12150639, 746980657],
             "start": (-1006.0, 1150.0), "end": (229.5, -4484.0),
             "areas": ["w1558153147", "w11793906", "w11793912", "w11789642"],
             # (the areas terrain.py carved a bed into: the riverbanks; the drain area north of the N1 is no hydro body)
             "carved": ["w11793906", "w11793912", "w11789642"],
             "looks": [(0.0, SLOPED), (3700.0, UPRIGHT)], "mouths": (True, True)},
}


def _osm():
    with open(STAGE / "osm.pkl", "rb") as f:
        return pickle.load(f)


def _course(osm: dict, site: dict) -> LineString:
    """the site's ways end to end, north to south, from `start` to `end`"""
    lines = {wid: LineString(xy) for kind, wid, t, xy, ids in osm["lines"] if kind == "waterway"}
    coords: list = []
    for wid in site["ways"]:
        cs = list(lines[wid].coords)
        if coords and math.dist(coords[-1], cs[-1]) < math.dist(coords[-1], cs[0]):
            cs = cs[::-1]
        coords += cs if not coords or math.dist(coords[-1], cs[0]) > 0.01 else cs[1:]
    line = LineString(coords)
    a, b = line.project(Point(site["start"])), line.project(Point(site["end"]))
    return substring(line, min(a, b), max(a, b))


def _areas(osm: dict, site: dict):
    keys = set(site["areas"])
    return shapely.union_all([shapely.make_valid(g) for key, t, g in osm["areas"] if key in keys])


def layout(site: dict, osm: dict | None = None, surfaces: list | None = None) -> dict:
    """The drain's middle line (stations every STEP: `xy`, `s`), its width and look there, and its stretches between
    culverts: [(s0, s1, culvert at the start, culvert at the end)]. `surfaces`: the ground roads' surfaces near it
    (roads.pkl chunks); none: no culverts but the OSM ones."""
    osm = osm or _osm()
    line = _course(osm, site)
    area = _areas(osm, site)
    n = int(math.ceil(line.length / STEP)) + 1
    s = np.linspace(0.0, line.length, n)
    xy = np.array([line.interpolate(v).coords[0] for v in s])
    t = np.gradient(xy, axis=0)
    t /= np.maximum(np.hypot(t[:, 0], t[:, 1]), 1e-9)[:, None]
    nrm = np.c_[-t[:, 1], t[:, 0]]
    # across each station: the area's chord through it (or the nearest within 15 m) gives the width and the middle
    width, mid = np.full(n, np.nan), np.zeros(n)
    for i in range(n):
        chord = LineString([xy[i] - nrm[i] * 60.0, xy[i] + nrm[i] * 60.0]).intersection(area)
        best = None
        for g in getattr(chord, "geoms", [chord]):
            if g.geom_type != "LineString" or g.length < 4.0:
                continue
            c = np.array(g.coords)
            o = ((c - xy[i]) @ nrm[i])
            d = 0.0 if o.min() <= 0 <= o.max() else min(abs(o.min()), abs(o.max()))
            if d < 15.0 and (best is None or d < best[0]):
                best = (d, float(o.max() - o.min()), float((o.max() + o.min()) / 2))
        if best:
            width[i], mid[i] = best[1], best[2]
    # (the middle moves onto the mapped channel gently: a moving average of the offsets, none where no area is)
    k = 9
    w8 = np.convolve(np.isfinite(width).astype(float), np.ones(2 * k + 1), "same")
    off = np.convolve(np.where(np.isfinite(width), mid, 0.0), np.ones(2 * k + 1), "same") / np.maximum(w8, 1.0)
    off *= np.clip(w8 / (2 * k + 1) * 2.0, 0.0, 1.0)
    xy = xy + nrm * off[:, None]
    centre = LineString(xy)
    # culverts: where its middle runs under a road on the ground, and where OSM puts it in a tunnel
    cut = []
    if surfaces:
        tree = shapely.STRtree(surfaces)
        for j in tree.query(centre.buffer(1.0), predicate="intersects"):
            g = centre.intersection(surfaces[j].buffer(CULVERT_PAD))
            for q in getattr(g, "geoms", [g]):
                if q.geom_type == "LineString" and q.length >= CULVERT_MIN + 2 * CULVERT_PAD:
                    a, b = centre.project(Point(q.coords[0])), centre.project(Point(q.coords[-1]))
                    cut.append((min(a, b), max(a, b)))
    tunnels = {wid for kind, wid, t, xy_, ids in osm["lines"] if kind == "waterway" and wid in site["ways"] and t.get("tunnel") not in (None, "no")}
    for kind, wid, t, xy_, ids in osm["lines"]:
        if wid in tunnels:
            q = LineString(xy_)
            a, b = centre.project(Point(q.coords[0])), centre.project(Point(q.coords[-1]))
            cut.append((min(a, b), max(a, b)))
    cut.sort()
    merged: list = []
    for a, b in cut:
        if merged and a - merged[-1][1] < 8.0:
            merged[-1] = (merged[-1][0], max(merged[-1][1], b))
        else:
            merged.append((a, b))
    mouths = site.get("mouths", (False, False))
    # its width: the areas', else its look's; and kept CLEAR off the roads that run beside it (the middle moved off a road
    # on one side, the drain narrowed only where roads close it in on both), smoothed along it
    W = _widths({"s": s, "width": width}, lambda v: _look(site, v)["w"])
    shift = np.zeros(n)
    if surfaces:
        crossing = np.zeros(n, bool)
        for a, b in merged:
            crossing |= (s > a - 20.0) & (s < b + 20.0)
        su = shapely.union_all(surfaces)
        for i in np.flatnonzero(~crossing):
            free = []
            for sg in (1.0, -1.0):
                ray = LineString([xy[i], xy[i] + nrm[i] * sg * 25.0])
                hit = ray.intersection(su)
                free.append(min((Point(xy[i]).distance(Point(c)) for g in getattr(hit, "geoms", [hit]) if not g.is_empty
                                 for c in g.coords), default=25.0) - CLEAR)
            dl, dr = free
            if dl < 0 or dr < 0:
                continue                               # (a road over its middle: a deck, or a culvert's edge)
            if dl + dr < W[i]:
                W[i], shift[i] = max(12.0, dl + dr), (dl - dr) / 2
            elif dl < W[i] / 2:
                shift[i] = dl - W[i] / 2
            elif dr < W[i] / 2:
                shift[i] = W[i] / 2 - dr
        k = int(25 / STEP)
        box_ = np.ones(2 * k + 1) / (2 * k + 1)
        shift = np.convolve(np.pad(shift, k, mode="edge"), box_, "valid")
        W = np.convolve(np.pad(W, k, mode="edge"), box_, "valid")
        xy = xy + nrm * shift[:, None]
        centre = LineString(xy)
    stretches, at, culv = [], 0.0, bool(mouths[0])
    for a, b in merged:
        if a - at > 10.0:
            stretches.append((at, a, culv, True))
        at, culv = b, True
    if centre.length - at > 10.0:
        stretches.append((at, centre.length, culv, bool(mouths[1])))
    carved = _areas(osm, {"areas": site.get("carved", [])})
    in_carve = shapely.contains_xy(carved.buffer(10.0), xy[:, 0], xy[:, 1]) if not carved.is_empty else np.zeros(n, bool)
    return {"line": centre, "s": s, "xy": xy, "nrm": nrm, "width": width, "W": W, "culverts": merged, "stretches": stretches,
            "carved": in_carve}


def _look(site: dict, s: float) -> dict:
    return [lk for at, lk in site["looks"] if at <= s + 1e-6][-1]


def _base(lk: dict, w: float) -> float:
    """a look's floor at width w: sloped panels at 1:1 down to it, or walls with a 1:20 batter (drains.ts keeps a floor
    at least 0.4 m narrower than the top)"""
    return round(max(2.0, w - 2.0 * lk["d"]) if lk["shape"] == "sloped" else w - 0.4, 2)


def _widths(lay: dict, lk_w) -> np.ndarray:
    """the drain's width at each station: the areas' (over 100 m, gaps filled between them), else its look's"""
    s, w = lay["s"], lay["width"]
    ok = np.isfinite(w) & (w >= 12.0)                 # (a chord across a bend in the outline is no width)
    out = np.array([lk_w(v) for v in s], np.float64)
    if ok.sum() >= 3:
        k = int(50 / STEP)
        num = np.convolve(np.where(ok, w, 0.0), np.ones(2 * k + 1), "same")
        den = np.convolve(ok.astype(float), np.ones(2 * k + 1), "same")
        sm = np.where(den > 0, num / np.maximum(den, 1e-9), np.nan)
        have = np.isfinite(sm)
        filled = np.interp(s, s[have], sm[have])
        # (away from the areas the look's own width, reached over 150 m)
        far = np.abs(s[:, None] - s[have][None, :]).min(axis=1)
        out = filled + (out - filled) * np.clip(far / 150.0, 0.0, 1.0)
    return np.clip(out, 16.0, 28.0)


def drain_rows(site_id: str, lay: dict) -> list[dict]:
    """the drain as world.json `drains` rows (ids `drain_<site>_<n>`): each stretch between culverts in pieces of about
    PIECE m joined open end to open end, each tapering from the width at its start to the width at its end; where the
    look changes, a TRANSITION m piece from the one to the other. Lines simplified to 0.3 m."""
    site = SITES[site_id]
    wat = lambda v: float(np.interp(v, lay["s"], lay["W"]))
    changes = [at for at, _lk in site["looks"][1:]]
    rows, n = [], 0
    for s0, s1, c0, c1 in lay["stretches"]:
        knots = {s0, s1}
        for a in changes:
            if s0 + 5 < a < s1 - TRANSITION - 5:
                knots |= {a, a + TRANSITION}
        ks = sorted(knots)
        cuts_ = [ks[0]]
        for a, b in zip(ks, ks[1:]):
            m = max(1, round((b - a) / PIECE)) if b - a > TRANSITION + 1 else 1
            cuts_ += [a + (b - a) * i / m for i in range(1, m + 1)]
        # (a joint goes where the line runs straightest within JOINT_SLIDE of it: the two pieces' end sections there lie
        # the same way)
        line = lay["line"]
        def turn(v):
            p0, p1, p2 = (np.array(line.interpolate(v + d).coords[0]) for d in (-1.0, 0.0, 1.0))
            u, w = p1 - p0, p2 - p1
            return abs(math.atan2(u[0] * w[1] - u[1] * w[0], u @ w))
        for i in range(1, len(cuts_) - 1):
            if cuts_[i] in knots:
                continue
            lo_, hi_ = max(cuts_[i - 1] + 20.0, cuts_[i] - JOINT_SLIDE), min(cuts_[i + 1] - 20.0, cuts_[i] + JOINT_SLIDE)
            if hi_ > lo_:
                cand = np.arange(lo_, hi_ + 0.01, 1.0)
                cuts_[i] = float(cand[int(np.argmin([turn(v) for v in cand]))])
        for a, b in zip(cuts_, cuts_[1:]):
            # (the transition piece goes from the look before the change to the one after it)
            lk0, lk1 = _look(site, a - 1e-3 if a in changes else a + 1e-3), _look(site, b - 1e-3)
            w0, w1 = round(wat(a), 1), round(wat(b), 1)
            row = {"id": f"drain_{site_id}_{n:02d}", "kind": "storm", "w": w0, "d": lk0["d"], "h": lk0["h"], "taper": True,
                   "base": _base(lk0, w0), "water": lk0["water"], "litter": lk0["litter"], "name": f"{site['name']} {n + 1}"}
            if abs(w1 - w0) >= 0.1:
                row["w1"] = w1
            b1 = _base(lk1, w1)
            if abs(b1 - row["base"]) >= 0.1:
                row["base1"] = b1
            ends = ["culvert" if (a == s0 and c0) else "wall" if a == s0 else "open",
                    "culvert" if (b == s1 and c1) else "wall" if b == s1 else "open"]
            if ends != ["wall", "wall"]:
                row["ends"] = ends
            # (an open end's last segment is the line's last metre there, and the next piece's first is its next metre:
            # each end's section is square to its own segment, and those two then lie the same way, with no gap between)
            cs = list(substring(lay["line"], a, b).simplify(0.3).coords)
            at = lambda v: lay["line"].interpolate(v).coords[0]
            if ends[0] == "open":
                cs = [at(a), at(a + 1.0)] + [c for c in cs[1:] if lay["line"].project(Point(c)) > a + 1.5]
            if ends[1] == "open":
                cs = [c for c in cs[:-1] if lay["line"].project(Point(c)) < b - 1.5] + [at(b - 1.0), at(b)]
            row["pts"] = [[round(x, 2), round(y, 2)] for x, y in cs]
            rows.append(row)
            n += 1
    return rows


def footprints(site_id: str, lay: dict, rows: list[dict] | None = None):
    """where the drain lies: each stretch's line buffered by its half-width and its walls"""
    rows = rows or drain_rows(site_id, lay)
    return shapely.union_all([LineString(r["pts"]).buffer(max(r["w"], r.get("w1", 0.0)) / 2 + 0.6, cap_style="flat") for r in rows])


def lying(osm: dict | None = None, polys: list | None = None) -> list:
    """every site's footprint (for the other stages); `polys`: the ground roads' surfaces, which move it off the roads
    beside it as the rows are (none: as the areas and the course alone lay it)"""
    osm = osm or _osm()
    out = []
    for sid, site in SITES.items():
        lay = layout(site, osm)
        if polys is not None:
            zone = lay["line"].buffer(60.0)
            lay = layout(site, osm, [p for p in polys if p is not None and not p.is_empty and p.intersects(zone)])
        out.append(footprints(sid, lay))
    return out


def area_keys() -> set:
    """the OSM water areas the drains replace"""
    return {k for site in SITES.values() for k in site["areas"]}


def patches(lay: dict, G) -> list[dict]:
    """grade.bin patches (cuts.write): the heightmap beside the drain bridged straight across the carved bed, CARVE_B
    either side of its middle, blended back over CARVE_BLEND; only raised, and only where it rises LIFT_MIN or more"""
    line, xy, nrm, s = lay["line"], lay["xy"], lay["nrm"], lay["s"]
    lo, hi = G(*(xy - nrm * CARVE_B).T), G(*(xy + nrm * CARVE_B).T)
    out = []
    for a in np.arange(0.0, line.length, PATCH_LEN):
        b = min(line.length, a + PATCH_LEN)
        box = substring(line, a, b).buffer(CARVE_B + CARVE_BLEND + RES).bounds
        i0 = int(math.floor((box[0] - DETAIL[0]) / RES)); i1 = int(math.ceil((box[2] - DETAIL[0]) / RES))
        j0 = int(math.floor((DETAIL[3] - box[3]) / RES)); j1 = int(math.ceil((DETAIL[3] - box[1]) / RES))
        w, h = i1 - i0 + 1, j1 - j0 + 1
        gi, gj = np.meshgrid(np.arange(w), np.arange(h))
        px, py = (DETAIL[0] + (i0 + gi) * RES).ravel(), (DETAIL[3] - (j0 + gj) * RES).ravel()
        # each vertex against its nearest station (within this patch's stretch, so neighbours do not fight)
        m = (s >= a - CARVE_B) & (s <= b + CARVE_B)
        P, N, L0, L1 = xy[m], nrm[m], lo[m], hi[m]
        dd = np.hypot(px[:, None] - P[None, :, 0], py[:, None] - P[None, :, 1])
        k = dd.argmin(axis=1)
        tt = (px - P[k, 0]) * N[k, 0] + (py - P[k, 1]) * N[k, 1]
        # (along the carved areas only, faded over CARVE_BLEND past their ends)
        cv = np.convolve(lay["carved"].astype(float), np.ones(2 * int(CARVE_BLEND / STEP) + 1), "same") > 0
        ck = cuts._smooth(np.convolve(cv.astype(float), np.ones(2 * int(CARVE_BLEND / STEP) + 1) / (2 * int(CARVE_BLEND / STEP) + 1), "same"))[m]
        along = np.abs((px - P[k, 0]) * N[k, 1] - (py - P[k, 1]) * N[k, 0])
        target = L0[k] + (L1[k] - L0[k]) * (np.clip(tt, -CARVE_B, CARVE_B) + CARVE_B) / (2 * CARVE_B)
        fade = 1.0 - cuts._smooth((np.abs(tt) - CARVE_B) / CARVE_BLEND)
        fade *= 1.0 - cuts._smooth((along - STEP) / CARVE_BLEND)          # (past the drain's ends)
        fade *= ck[k]
        g = G(px, py)
        lift = np.maximum(0.0, target - g) * fade
        border = np.minimum(np.minimum(gi, w - 1 - gi), np.minimum(gj, h - 1 - gj)).ravel()
        lift *= cuts._smooth(border / 2.0)
        if lift.max() < LIFT_MIN:
            continue
        cm = np.round(lift * 100).astype(np.int64).reshape(h, w)
        out.append({"i0": i0, "j0": j0, "w": w, "h": h, "hi": cm, "lo": cm.copy(), "sd": np.full((h, w), 6000, np.int64)})
    return out


def _surfaces_near(line: LineString, roads_pkl=None) -> list:
    """the ground roads' surfaces within 60 m of a line (roads.pkl chunks)"""
    if roads_pkl is None:
        with open(STAGE / "roads.pkl", "rb") as f:
            roads_pkl = pickle.load(f)
    zone = line.buffer(60.0)
    out = []
    for ch in roads_pkl["chunks"].values():
        for poly, _mat in ch["surfaces"]:
            if poly is not None and not poly.is_empty and poly.intersects(zone):
                out.append(poly)
    return out


def all_patches(dtm: np.ndarray, osm: dict | None = None) -> list[dict]:
    """roads.py, before it solves the bridges' heights: every site's patches (it lays the bridges over the drains on
    the ground they put back, Lifted, and writes them with the cuttings' into grade.bin)"""
    G = lambda x, y: cuts.catmull(dtm, np.asarray(x, np.float64), np.asarray(y, np.float64))
    osm = osm or _osm()
    out = []
    for sid, site in SITES.items():
        lay = layout(site, osm)
        ps = patches(lay, G)
        out += ps
        lift = max((float(p["hi"].max()) / 100 for p in ps), default=0.0)
        print(f"  storm drain {sid}: {lay['line'].length:.0f} m, the ground beside it put back in {len(ps)} patches "
              f"(up to {lift:.1f} m)", file=sys.stderr)
    return out


class Lifted:
    """a ground (drape.Ground: `g(x, y)`, `g.many(xs, ys)`; or any `g(x, y)`) with grade patches added (the first that
    holds a point, as the runtime takes them)"""

    def __init__(self, ground, ps: list[dict]):
        self.g, self.ps = ground, ps

    def many(self, x, y) -> np.ndarray:
        x, y = np.atleast_1d(np.asarray(x, np.float64)), np.atleast_1d(np.asarray(y, np.float64))
        h = self.g.many(x, y) if hasattr(self.g, "many") else np.array([self.g(a, b) for a, b in zip(x, y)], np.float64)
        left = np.ones(len(x), bool)
        for p in self.ps:
            fx, fy = (x - DETAIL[0]) / RES - p["i0"], (DETAIL[3] - y) / RES - p["j0"]
            m = left & (fx >= 0) & (fy >= 0) & (fx <= p["w"] - 1) & (fy <= p["h"] - 1)
            if m.any():
                h[m] += cuts._tri(p["hi"], fx[m], fy[m]) / 100.0
                left &= ~m
        return h

    def __call__(self, x: float, y: float) -> float:
        return float(self.many(x, y)[0])


def dry(cls: np.ndarray, osm: dict | None = None) -> int:
    """the ground classes (ground.py, 10 m, north-first over DETAIL) over the drains: the cells under a drain concrete
    (where the drain is not drawn, past Quality.stormDrains, that grey strip is the channel), the water cells beside it
    within DRY_REACH land, the class most found in a band 25 m wide beyond, by the nearest station. Returns how many
    cells changed."""
    from .ground import CONCRETE, RES as GRES, WATER
    osm = osm or _osm()
    n = 0
    for sid, site in SITES.items():
        lay = layout(site, osm)
        foot = footprints(sid, lay).buffer(DRY_REACH)
        x0, y0, x1, y1 = foot.bounds
        i0, i1 = int((x0 - DETAIL[0]) // GRES), int((x1 - DETAIL[0]) // GRES) + 1
        j0, j1 = int((DETAIL[3] - y1) // GRES), int((DETAIL[3] - y0) // GRES) + 1
        gi, gj = np.meshgrid(np.arange(i0, i1), np.arange(j0, j1))
        px, py = DETAIL[0] + (gi + 0.5) * GRES, DETAIL[3] - (gj + 0.5) * GRES
        inside = shapely.contains_xy(foot, px, py)
        sub = cls[j0:j1, i0:i1]
        under = shapely.contains_xy(footprints(sid, lay), px, py) & ((sub & 15) != CONCRETE)
        wet = inside & ~under & ((sub & 15) == WATER)
        sub[under] = (sub[under] & 0xF0) | CONCRETE
        n += int(under.sum())
        if not wet.any():
            continue
        # the land beside it: classes in a band 15 to 40 m out, by the nearest station
        band = ~inside & shapely.contains_xy(foot.buffer(25.0), px, py) & ((sub & 15) != WATER)
        st = lay["xy"]
        near = lambda qx, qy: np.hypot(qx[:, None] - st[None, :, 0], qy[:, None] - st[None, :, 1]).argmin(axis=1)
        kb = near(px[band], py[band])
        cb = (sub[band] & 15).astype(np.int64)
        votes = np.zeros((len(st), 16))
        np.add.at(votes, (kb, cb), 1.0)
        # (each station takes its neighbours' votes too, so a short gap in the band does not leave it without)
        votes = np.apply_along_axis(lambda v: np.convolve(v, np.ones(41), "same"), 0, votes)
        kw = near(px[wet], py[wet])
        new = votes[kw].argmax(axis=1).astype(np.uint8)
        sub[wet] = (sub[wet] & 0xF0) | new
        n += int(wet.sum())
    return n


def _main(argv: list[str]) -> None:
    what = argv[0] if argv else ""
    if what == "rows":
        # world.json `drains`: this site's rows replaced (`drain_<site>_*`), everything else as it was
        dst = Path(argv[1]) if len(argv) > 1 else ROOT / "public" / "edits" / "world.json"
        with open(STAGE / "roads.pkl", "rb") as f:
            rp = pickle.load(f)
        osm = _osm()
        w = json.loads(dst.read_text())
        drains = w.get("drains") or []
        for sid, site in SITES.items():
            lay0 = layout(site, osm)
            lay = layout(site, osm, _surfaces_near(lay0["line"], rp))
            rows = drain_rows(sid, lay)
            drains = [d for d in drains if not d.get("id", "").startswith(f"drain_{sid}_")] + rows
            print(f"storm drain {sid}: {lay['line'].length:.0f} m, {len(rows)} stretches, culverts at "
                  + ", ".join(f"{a:.0f}-{b:.0f} m" for a, b in lay["culverts"]), file=sys.stderr)
            for r in rows:
                print(f"  {r['id']}: {LineString(r['pts']).length:.0f} m, w {r['w']}..{r.get('w1', r['w'])} d {r['d']} "
                      f"floor {r['base']}..{r.get('base1', r['base'])} ends {r.get('ends')}", file=sys.stderr)
        w["drains"] = drains
        dst.write_text(json.dumps(w, ensure_ascii=False, indent=1) + "\n")          # (as the editor saves it)
    elif what == "dry":
        # a ground.npz (python -m accra_pipeline.stormdrains dry SRC DST): the water cells over the drains made land
        src, dst = Path(argv[1]), Path(argv[2])
        g = dict(np.load(src))
        n = dry(g["ground"])
        np.savez_compressed(dst, **g)
        print(f"storm drains: {n} water cells made land -> {dst}", file=sys.stderr)
    else:
        print(__doc__)


if __name__ == "__main__":
    _main(sys.argv[1:])
