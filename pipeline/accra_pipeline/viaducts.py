"""Viaducts laid by hand: elevated roads whose height and width this stage cannot find for itself, because nothing passes
under them that a clearance could be read from (Kotoka Terminal 3's departures road runs beside the terminal, over its
own forecourt), so the elevation solver drew them about a metre up and as narrow as their tags.

A viaduct keeps OSM's ways, ids, nodes and line, and gets:
  - heights: a level deck at a height over its landmark's anchor (where the model's departures floor is), ramps at a
    steady grade with rounded ends down to the ground at its two ends;
  - widths: the carriageway between its parapets; and a wider stretch where the model has more lanes (an edit of the
    way's stretch, as the editor's are);
  - asphalt, whatever the surface classifier would call an untagged service road.
Where it is up, its surface goes to the packs as bare decks (bridge kind 2: the road and its markings at the given
heights); everything that carries it is the landmark's model, which reads the line, heights and widths from the site
file this stage writes (blender/sites/<landmark>-viaduct.json). The lane graph (traffic.py) rides the same heights
through roads.laid_heights.

Kotoka (Kobina, 22 Oct 2026: "rebuild the viaduct (that looks like an over pass in blender to make it look good)"):
the three bridge ways of the departures road, the loop up from the south, the curb, the ramp down to the north
(blender/landmarks/kotoka_t3.py; docs/hero/landmarks/kotoka-t3.md). The deck is level from the loop's last bend (140 m
along the route) to the curb's north end (350 m), its road 0.15 m under the departures floor (the curb: the model's
DZ = 6.5 m over its anchor's ground). The loop climbs 7.4%, steep enough to pass 4.9 m over the arrivals road where it
runs under the loop (116 m along: 3.7 m under the deck); the north ramp falls 3.4%. Two lanes on the loop and the ramps, four along the departures frontage, where the curb lanes are added on the
building's side (k19: the drop-off lanes under the canopy, the through lanes beside them).
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
from shapely.geometry import LineString, Point

ROOT = Path(__file__).resolve().parents[2]

SITES: dict[str, dict] = {
    "kotoka-t3": {
        "anchor": (5233.8, -894.2),
        # the route in order: the loop up from the south, the curb, the ramp down to the north
        "ways": [626883873, 626883875, 626883872],
        "level": 6.35,                    # the road over the anchor's ground (the departures floor 6.5, less a curb)
        "deck": (140.0, 350.4),           # along the route: where the deck is level (from the loop's last bend to the pier frame's s 267.8)
        "round": 30.0,                    # the ramps' rounded ends (vertical curves), metres
        "width": 9.5,                     # the carriageway between the parapets: two lanes and their edge strips
        "lanes": 2,
        # the stretch along the departures frontage with the curb lanes: way, from and to along the route (m)
        "wide": {"way": 626883875, "at": (204.6, 342.6), "width": 14.6, "lanes": 4},   # (s 122 to 260: the frontage and a taper)
    },
}


def _route(sid: str, lines: dict[int, LineString]) -> LineString | None:
    """the site's ways end to end, as one line (their original lines: what the model is built along)"""
    pts: list = []
    for wid in SITES[sid]["ways"]:
        ln = lines.get(wid)
        if ln is None:
            return None
        cs = list(ln.coords)
        pts += cs if not pts else cs[1:]
    return LineString(pts)


_ROUTES: dict[str, LineString] = {}
_STARTS: dict[str, dict[int, float]] = {}


def set_lines(roads: list) -> None:
    """the OSM lines of every site's ways (before any piece is cut from them): the route, and where each way starts on
    it, for the stretch edits"""
    want = {w for s in SITES.values() for w in s["ways"]}
    lines = {}
    for item in roads:
        key = item[0]
        if key in want:
            lines[key] = LineString([(float(c[0]), float(c[1])) for c in item[2]])
    for sid, s in SITES.items():
        r = _route(sid, lines)
        if r is None:
            continue
        _ROUTES[sid] = r
        at, run = {}, 0.0
        for wid in s["ways"]:
            at[wid] = run
            run += lines[wid].length
        _STARTS[sid] = {"at": at, "len": {wid: lines[wid].length for wid in s["ways"]}}


def edits() -> list[dict]:
    """the wider stretches, as the editor's stretch edits (roads.road_edits takes them with the edits file's)"""
    out = []
    for sid, s in SITES.items():
        wd = s.get("wide")
        if not wd or sid not in _STARTS:
            continue
        a0 = _STARTS[sid]["at"][wd["way"]]
        L = _STARTS[sid]["len"][wd["way"]]
        t0, t1 = (wd["at"][0] - a0) / L, (wd["at"][1] - a0) / L
        out.append({"way": wd["way"], "t0": max(0.0, t0), "t1": min(1.0, t1), "width": wd["width"], "lanes": wd["lanes"],
                    "id": f"viaduct:{sid}:wide", "note": "viaducts.py: the curb lanes along the departures frontage"})
    return out


def _profile(sid: str, ground_at) -> tuple[np.ndarray, np.ndarray]:
    """heights along the route, absolute, every metre: level over the deck, the ramps down to the ground at both ends
    at a steady grade with rounded ends"""
    s = SITES[sid]
    route = _ROUTES[sid]
    L = route.length
    xs = np.arange(0.0, L + 1.0, 1.0)
    xs[-1] = L
    ax, ay = s["anchor"]
    top = ground_at(ax, ay) + s["level"]
    p0, p1 = route.coords[0], route.coords[-1]
    g0, g1 = ground_at(*p0), ground_at(*p1)
    d0, d1 = s["deck"]
    R = s["round"]

    def ramp(t: np.ndarray, a: float, b: float, za: float, zb: float) -> np.ndarray:
        """from za at a to zb at b: a straight grade with parabolic ends R long (the grade's own over the middle)"""
        span = b - a
        r = min(R, span / 2)
        g = (zb - za) / (span - r)                 # the middle's grade, so the ends' parabolas meet it smoothly
        u = np.clip(t - a, 0, span)
        z = np.where(u < r, g * u * u / (2 * r),
                     np.where(u > span - r, (zb - za) - g * (span - u) ** 2 / (2 * r), g * (u - r / 2)))
        return za + z

    z = np.full_like(xs, top)
    up = xs < d0
    z[up] = ramp(xs[up], 0.0, d0, g0, top)
    dn = xs > d1
    # (falling: the same, mirrored)
    z[dn] = ramp(L - xs[dn], 0.0, L - d1, g1, top)
    return xs, z


_PROFILES: dict[str, tuple] = {}


def heights(sid: str, coords, ground_at) -> tuple[np.ndarray, np.ndarray]:
    """absolute heights of a viaduct way's vertices (projected on the route), and which of them are up off the ground"""
    if sid not in _PROFILES:
        _PROFILES[sid] = _profile(sid, ground_at)
    xs, z = _PROFILES[sid]
    route = _ROUTES[sid]
    at = np.array([route.project(Point(c[0], c[1])) for c in coords])
    zz = np.interp(at, xs, z)
    g = np.array([ground_at(c[0], c[1]) for c in coords])
    return zz, zz - g > 0.3


def mark(ways: list, asphalt) -> int:
    """the site's ways, as laid by hand: not a bridge for the solver, fixed, on their site; asphalt; the two-lane
    width where no stretch edit gives one. Returns how many pieces"""
    n = 0
    for w in ways:
        for sid, s in SITES.items():
            if w["id"] in s["ways"] and sid in _ROUTES:
                w.update(bridge=False, layer=0, fixed=True, viaduct=sid, drawn=True)
                w["mat"], w["surf_src"] = asphalt(w["cls"], w["id"]), "viaduct"
                e = w.get("edit")
                if not e or not (e.get("width") or e.get("lanes")):
                    w["width"], w["lanes"], w["w_tag"] = s["width"], s["lanes"], True
                n += 1
    return n


def write_sites(ground_at, ways: list) -> None:
    """blender/sites/<landmark>-viaduct.json: the route every 2 m in the landmark's site metres (from its anchor), the
    road's height and the ground's over the anchor's ground, and the carriageway's width there"""
    for sid, s in SITES.items():
        if sid not in _ROUTES:
            continue
        route = _ROUTES[sid]
        xs, z = _PROFILES.get(sid) or _profile(sid, ground_at)
        ax, ay = s["anchor"]
        g_a = ground_at(ax, ay)
        # the carriageway's width along the route, from the pieces as laid (the wide stretch where it is)
        pieces = [(route.project(Point(w["line"].coords[0])), route.project(Point(w["line"].coords[-1])), w["width"], w["lanes"])
                  for w in ways if w.get("viaduct") == sid]
        L = route.length
        n = int(math.ceil(L / 2.0))
        rows = []
        for i in range(n + 1):
            v = min(L, i * 2.0)
            p = route.interpolate(v)
            wd, ln = s["width"], s["lanes"]
            for a, b, ww, ll in pieces:
                if min(a, b) - 1e-6 <= v <= max(a, b) + 1e-6:
                    wd, ln = ww, ll
            zr = float(np.interp(v, xs, z))
            rows.append([round(p.x - ax, 3), round(p.y - ay, 3), round(v, 2), round(zr - g_a, 3),
                         round(ground_at(p.x, p.y) - g_a, 3), wd, ln])
        out = {"id": f"{sid}-viaduct", "landmark": sid, "anchor": [ax, ay], "ground": round(g_a, 3), "ways": s["ways"],
               "deck": list(s["deck"]), "wide": s.get("wide"),
               "cols": ["x", "y", "along", "road", "ground", "width", "lanes"], "route": rows}
        dst = ROOT / "blender" / "sites" / f"{sid}-viaduct.json"
        dst.write_text(json.dumps(out, separators=(",", ":")))
        print(f"  viaduct {sid}: {len(pieces)} pieces, route {L:.0f} m, deck at {s['level']} m over the anchor's ground "
              f"({g_a:.2f}); site file {dst.relative_to(ROOT)}", file=sys.stderr)
