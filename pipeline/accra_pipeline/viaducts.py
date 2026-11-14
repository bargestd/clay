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


# Spans a landmark's model carries: their deck records become bare decks (pack bridge kind 2: the road surface and its
# markings only; the bridges' seed leaves kind 2 alone), and the model draws the rest. At the solver's level, or at the
# landmark's ground design's (LEVEL below). Way id -> the landmark.
# Caprice (Kobina, 8 Nov 2026; survey docs/hero/interchanges/caprice-notes.md): Nsawam Road (N6) crosses the Odaw flush
# with the street on a five-cell box culvert (blender/landmarks/caprice_culvert.py), not on a span with a pier.
BARE: dict[int, str] = {447784724: "caprice-culvert", 447784725: "caprice-culvert",
                        # (the NB carriageway north of the culvert: 8 m of it over the hollow was a deck on fill, which the
                        # bridges' seed (12 Nov 2026) made a bridge with rails across the N6's lanes)
                        447784723: "caprice-culvert"}
# The landmarks whose bare decks lie at the level of their ground design (pipeline grounds.py, blender/sites/<id>-
# ground.json), not the solver's: metres from the graded ground to the deck's height (the game draws a bare deck 10 cm
# under its height: 0.12 puts the road 2 cm over the design's road pad). Caprice (13 Nov 2026): the solver's heights come
# from the heightmap's hollow of the Odaw, and the N6 dipped 0.5 m north of the culvert (NB 7.17 to 6.88, SB from 7.04)
# under a road the design holds at 7.40.
LEVEL: dict[str, float] = {"caprice-culvert": 0.12}

# Interchanges and bridges laid by hand route by route (Kobina, 8 Nov 2026: "draw all these with blender please"): a site
# is the landmark's anchor and its routes, each a carriageway: OSM's ways end to end (`ways`, in the direction of the
# route), its heights (`profile`: [(metres along the route, metres over the anchor's ground, or None: on the ground
# there, or another route's name: its level where they meet)]; with `above`: "ground", over the ground under the
# route, smoothed), linear between the points with rounded changes of grade `round` metres long; between two None points it
# follows the ground), its width between the parapets and its lanes. Where a route stands 0.3 m or more over the ground
# its surface goes to the packs as bare decks; the landmark's model builds what carries it from
# blender/sites/<site>-routes.json (write_sites).
INTERCHANGES: dict[str, dict] = {
    # The Flower Pot Interchange (Kobina, 8 Nov 2026: "the spintex (flower pot flyover). will be nice if we have the
    # beautiful ornaments and murals too"; survey docs/hero/interchanges/flowerpot-notes.md, -plan.md: Street View to Aug
    # 2024, satellite, Nov 2024 news photos and video): one viaduct about 800 m long, two decks side by side (three
    # lanes each, a median barrier on the joint), from walled earth ramps south of the Palace Mall roundabout over the
    # roundabout, Spintex Road and the motorway, bending north-east down onto Boundary Road; a ramp off the northbound
    # deck down to the motorway eastbound, one from Boundary Road west up onto the southbound deck. Heights over the
    # ground: about 7.5 m over the roundabout and Spintex Road, about 10 m over the motorway (guessed from Street View;
    # 5.5 m clear under a 1.7 m deck). The model: blender/landmarks/flowerpot.py. Replaces the toolbox's kit ic-flowerpot.
    #
    # Laid on designed lines, not OSM's (Kobina, 9 Nov 2026, of the first model: parapets across the lanes, the road
    # jumping sideways, "shoddy"; satellite and the Nov 2024 photos): `design` below. The two decks are one viaduct: one
    # median line between OSM's two carriageways, smoothed, each carriageway's centre 6.5 m from it (26 m out to out, the
    # median barrier on the joint), the southbound at the northbound's level. The motorway ramp leaves as a fourth lane
    # beside the northbound deck from its node 12471842458 (y 1892: a 60 m taper, then alongside) and parts from it at
    # OSM's gore (y 2022), as on the satellite; the Shiashie ramp comes alongside the southbound deck where it meets it
    # (y 2292) and runs beside it as a fourth lane to the node where OSM's four-lane stretch ends (13125334083, y 2158),
    # tapering into it over the last 60 m (it meets the deck where a curve of at least 30 m radius from its own line
    # can: 32 m past the satellite's nose, OSM's line being 5 m out there). Heights are the profiles below along these
    # lines; a ramp beside a deck follows the deck's level (`follow`); and every road passing under gets 5.3 m under
    # the soffit (`clear`): the lower Boundary Road (1427738210) and the service road north of the motorway pass under
    # the north end, where OSM's ways had the decks come down onto them (the first model's decks stood 2 m over that
    # road, which ran into the fill's wall). So the decks come down along Boundary Road beyond OSM's ends (its ways
    # 1348311811 and 1348311813 added to the routes), and the Shiashie ramp starts on its slip road (1352318504) to
    # climb over both the lower road and its link. The south ramp is 9-10 % where the ground itself climbs 6 %.
    "flowerpot": {"anchor": (7400.0, 1852.0), "round": 40.0, "fresh": True,
                  "clear": {"min": 5.3, "depth": 1.85, "grade": 0.09, "round": 25.0, "from_up": 2.5},
                  "design": {"pair": {"ref": "nb", "other": "sb", "half": 6.5, "from": 260.0, "to": 1260.0, "blend": 30.0, "smooth": 20.0},
                             "fork": {"n1": {"from": "nb", "at": 12471842458, "gore": 12486742663, "off": 9.0, "start": 2.5, "taper": 60.0,
                                             "spread": 0.04}},
                             "join": {"shiashie": {"to": "sb", "at": 13125334083, "merge": 12504194501, "off": 9.5, "start": 2.0,
                                                   "taper": 60.0, "spread": 0.04, "nose": (7239.0, 2292.0), "pull": 70.0}},
                             # (the east frontage road, which OSM lays dead under the motorway ramp, runs under its east
                             # half (Kobina's drone shot, 10 Nov 2026), the ramp's columns standing to its west: its centre
                             # 3.3 m east of the ramp's. The slip road onto the motorway runs beside the ramp where the ramp
                             # comes down to it: clear of its deck there, its centre 8.4 m off the ramp's (half the ramp's
                             # deck 4.0, half a metre, the road's half width 3.9))
                             "beside": {"n1": [{"ways": [763505654], "from": ("gore", -10.0), "ease": 25.0, "off": 3.3},
                                               {"ways": [1355404634], "from": ("gore", 135.0), "to": ("end", -45.0), "ease": 20.0, "off": 8.4}]}},
                  "routes": {
        "sb": {"ways": [1348311811, 1427738212, 1427738211, 1348311810, 1059081677], "width": 11.5, "lanes": 3, "above": "ground",
               "pair": "nb",
               "profile": [(0.0, None), (80.0, None), (204.0, 7.0), (269.0, 8.5), (314.0, 10.0), (389.0, 8.2), (693.0, 7.5),
                           (879.0, 7.5), (959.0, 5.2), (1069.0, None), (1339.0, None)]},
        "nb": {"ways": [146024502, 1348311812, 1436994472, 1348311813], "width": 11.5, "lanes": 3, "above": "ground",
               "profile": [(0.0, None), (268.0, None), (378.0, 5.2), (466.0, 7.5), (560.0, 7.2), (681.0, 7.5), (830.0, 8.0),
                           (1023.0, 10.0), (1140.0, 7.0), (1250.0, None), (1338.0, None)]},
        # (Kobina, 10 Nov 2026, with a drone shot of it: the ramp came down "to the wrong place at the wrong time". It
        # stays up from the gore round its curve to the east, the east frontage road passing under it (OSM has the two
        # one over the other), and comes down only over its last stretch beside the slip road, onto the motorway)
        # (OSM's way 720469670 ends 20 m short of the motorway; the ramp runs on east as 1349943724 beside the slip road
        # to where the two meet: the route takes both, and lands 65 m before that)
        "n1": {"ways": [720469670, 1349943724], "width": 6.5, "lanes": 1, "above": "ground", "follow": [("nb", 0.0, "gore", 4.0)],
               "profile": [("gore", 0.0, "nb"), ("gore", 50.0, 7.0), ("gore", 175.0, 7.2), ("end", -65.0, None), ("end", 0.0, None)]},
        "shiashie": {"ways": [1352318504, 1348311814], "width": 7.5, "lanes": 2, "above": "ground", "follow": [("sb", "nose", "end", 0.0)],
                     "profile": [(0.0, None), (30.0, None), ("nose", 0.0, "sb"), ("end", 0.0, "sb")]},
    }},
    # The Kwame Nkrumah Interchange at Circle (Kobina, 8 Nov 2026: the kit "looks ok but is actually pretty shit, you fall
    # through while driving and you can drive through the piers. let's do a proper model of it"; survey
    # docs/hero/interchanges/circle-notes.md, -plan.md: Street View Aug-Oct 2024, the satellite): three tiers round the
    # core at (510, -4472). The roundabout on the ground; the middle tier (about 7.5 m) Nsawam Road's two decks, side by
    # side north of the core, southbound to Kwame Nkrumah Avenue and northbound from Akasanoma Road; the top tier Ring
    # Road's two decks (three lanes each), about 7 m at the east abutment, 14-15 m over the core, about 10 m over the Odaw
    # 250 m west, down to the ground west of x -110; a loop in the north-west quarter from the westbound top deck round
    # down onto the southbound middle one. Walled earth ramps where the decks come down. The model:
    # blender/landmarks/circle.py. Replaces the toolbox's kit ic-circle.
    # 10 Nov 2026 (interchanges session): laid on designed lines like the Flowerpot. OSM has the top tier's two decks
    # 5-10 m apart for 11 m decks (they overlapped by up to 6 m round the Odaw; the survey has 22.5-25 m overall, a New
    # Jersey barrier on each deck's inner edge, the lamp posts in the gap between: each deck's centre 6.5 m from one
    # median line); the Nsawam Road
    # decks side by side up to 1 m apart in height under one barrier (paired 8.6 m apart, northbound at the southbound's
    # level); the loop OSM's polygon with an 11.5 m-radius corner (smoothed, its ends on the decks' moved nodes)
    "circle": {"anchor": (510.0, -4472.0), "round": 40.0, "ground_smooth": 240.0, "fresh": True,
               "clear": {"min": 5.3, "depth": 2.0, "grade": 0.08, "round": 25.0, "from_up": 2.5},
               "design": {"pairs": [{"ref": "wb", "other": "eb", "half": 6.5, "from": 20.0, "to": 990.0, "blend": 40.0, "smooth": 30.0},
                                    {"ref": "sb", "other": "nb", "half": 4.3, "from": 0.0, "to": 185.0, "blend": 25.0, "smooth": 15.0}],
                          "smooth": {"loop": {"sigma": 10.0, "pin": 40.0, "flush": {"start": ("wb", 2.25, 25.0), "end": ("sb", 0.5, 20.0)}}}},
               "routes": {
        "wb": {"ways": [1219373916, 421455252, 419689459, 448675925, 448675929, 478128475, 478128472, 448675930], "width": 11.0,
               "lanes": 3, "above": "ground",
               "profile": [(0.0, None), (93.0, 7.0), (177.0, 10.5), (290.0, 14.5), (386.0, 14.0), (500.0, 11.0), (550.0, 10.0),
                           (760.0, 8.5), (865.0, 7.0), (940.0, 3.5), (985.0, None), (1155.0, None)]},
        "eb": {"ways": [448675926, 478128473, 478128474, 1436994423, 448675927, 448675928, 419689460, 421455251, 1219373917],
               "width": 11.0, "lanes": 3, "above": "ground", "pair": "wb",
               "profile": [(0.0, None), (170.0, None), (215.0, 3.5), (290.0, 7.0), (392.0, 8.5), (600.0, 10.0), (650.0, 11.0),
                           (765.0, 14.0), (870.0, 14.5), (975.0, 10.5), (1058.0, 7.0), (1152.0, None)]},
        "sb": {"ways": [421455250, 1488097449, 425718122, 511721298], "width": 7.5, "lanes": 2, "above": "ground",
               "profile": [(0.0, None), (60.0, 3.0), (110.0, 6.5), (193.0, 7.5), (300.0, 7.5), (380.0, 3.5),
                           (420.0, None), (487.0, None)]},
        "nb": {"ways": [1219373326, 1488097448, 419689461, 447496378], "width": 7.5, "lanes": 2, "above": "ground", "pair": "sb",
               "profile": [(0.0, None), (30.0, None), (78.0, 4.5), (120.0, 7.5), (260.0, 7.5), (320.0, 4.0), (378.0, None)]},
        # (the loop leaves the westbound from a node on its centre line and runs into the southbound's the same way, its
        # surface over theirs for its first and last 30 m or so: it keeps their level until it has parted from them, to
        # the nose (Kobina's shots, 10 Nov 2026: it fell 0.5 m under the westbound's lanes and stood 0.45 m over the
        # southbound's, a concrete step between them))
        "loop": {"ways": [1219373325, 419689463], "width": 6.5, "lanes": 1, "above": "ground",
                 "follow": [("wb", 0.0, 32.0, 4.0), ("sb", ("end", -26.0), "end", 0.0)],
                 # (the levels held a little past the follows so their blends do not steepen it: 5 % at most, was 8)
                 "profile": [(0.0, "wb"), (44.0, "wb"), ("end", -34.0, "sb"), ("end", 0.0, "sb")]},
    }},
}

for _site, _d in INTERCHANGES.items():
    for _name, _r in _d["routes"].items():
        SITES[f"{_site}:{_name}"] = {"anchor": _d["anchor"], "landmark": _site, "route": _name, "round": _d.get("round", 20.0),
                                     "ground_smooth": _d.get("ground_smooth", 60.0), **_r}

# what a site's design worked out (mark -> _relay): per route id, its chainages of the gore and the nose ("gore",
# "nose"), and for a route laid as the other of a pair, (chainages, weights) of the pair along it ("pair_w")
_DESIGN: dict[str, dict] = {}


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


def _given(sid: str, ground_at) -> tuple[np.ndarray, np.ndarray]:
    """a route's heights from its profile, absolute, every metre (see INTERCHANGES)"""
    s = SITES[sid]
    route = _ROUTES[sid]
    L = route.length
    xs = np.arange(0.0, L + 1.0, 1.0)
    xs[-1] = L
    ax, ay = s["anchor"]
    g_a = ground_at(ax, ay)
    g = np.array([ground_at(*route.interpolate(float(v)).coords[0]) for v in xs])
    marks = {**_DESIGN.get(sid, {}), "end": L}

    def at(p):
        """a profile chainage: metres along the route, or (mark, metres from it) for a site designed by `design`"""
        if isinstance(p, tuple):
            return float(marks[p[0]]) + float(p[1])
        return float(p) if not isinstance(p, str) else float(marks[p])

    prof = [(at(p[0]) + p[1], p[2]) if isinstance(p[0], str) else (at(p[0]), p[1]) for p in s["profile"]]
    pts = sorted((min(max(float(a), 0.0), L), v) for a, v in prof)
    pa = np.array([a for a, _ in pts])
    k = int(s.get("ground_smooth", 60.0) / 2)       # (the ground under the route smoothed over this many metres)
    gs = np.convolve(np.concatenate([np.full(k, g[0]), g, np.full(k, g[-1])]), np.ones(2 * k + 1) / (2 * k + 1), mode="valid")

    def joined(other: str, a: float) -> float:
        """the level of another route of the site where this one meets it (a ramp onto a deck)"""
        oid = f"{s['landmark']}:{other}"
        if oid not in _PROFILES:
            _PROFILES[oid] = _profile(oid, ground_at)
        xo, zo = _PROFILES[oid]
        return float(np.interp(_ROUTES[oid].project(route.interpolate(a)), xo, zo))

    def level(a: float, v) -> float:
        if v is None:
            return float(np.interp(a, xs, g))
        if isinstance(v, str):
            return joined(v, a)
        # (over the ground under the route, smoothed over 60 m; or over the anchor's ground)
        return float(np.interp(a, xs, gs)) + float(v) if s.get("above") == "ground" else g_a + float(v)

    pz = np.array([level(a, v) for a, v in pts])
    z = np.interp(xs, pa, pz)
    # on the ground between two points given as on it (before the rounding, so the ramps run into it smoothly)
    held = np.zeros(len(xs))
    for (a0, v0), (a1, v1) in zip(pts, pts[1:]):
        if v0 is None and v1 is None:
            m = (xs >= a0) & (xs <= a1)
            z[m] = g[m]
            held[m] = 1.0
    # rounded changes of grade: a moving average `round` metres long (a parabola through each kink), the window
    # shrinking towards the route's ends so they stay where they are given
    R = float(s.get("round", 20.0))
    h = max(1, int(R / 2))
    if R > 1.0:
        cs = np.concatenate([[0.0], np.cumsum(z)])
        zz = z.copy()
        for i in range(len(z)):
            kk = min(h, i, len(z) - 1 - i)
            zz[i] = (cs[i + kk + 1] - cs[i - kk]) / (2 * kk + 1)
        # (and back onto the ground over `h` metres into a held stretch: no seam where the rounding left it)
        dist_in = np.full(len(xs), 0.0)
        run = 0.0
        for i in range(len(xs)):
            run = run + 1.0 if held[i] else 0.0
            dist_in[i] = run
        run = 0.0
        for i in range(len(xs) - 1, -1, -1):
            run = run + 1.0 if held[i] else 0.0
            dist_in[i] = min(dist_in[i], run)
        w = np.clip(dist_in / h, 0.0, 1.0)
        w = w * w * (3 - 2 * w)
        z = zz * (1 - w) + g * w
    # a point joined to another route takes that route's level, the difference spread over `h` metres either side
    for a, v in pts:
        if isinstance(v, str):
            d = level(a, v) - float(np.interp(a, xs, z))
            z = z + d * np.clip(1.0 - np.abs(xs - a) / h, 0.0, 1.0)
    # every road passing under where the route is up (`under`, found by _relay) gets `min` metres under the soffit
    # (`depth` under the road): the profile is lifted to it there, falling away at most `grade` with rounded tops
    cl = INTERCHANGES.get(s.get("landmark"), {}).get("clear")
    if cl:
        env = np.full(len(xs), -1e9)
        for a, x, y, _rid in _DESIGN.get(sid, {}).get("under", []):
            gr = ground_at(x, y)
            if float(np.interp(a, xs, z)) - gr < cl["from_up"]:
                continue
            d = np.abs(xs - a)
            r = cl["round"]
            env = np.maximum(env, gr + cl["min"] + cl["depth"] - cl["grade"] * np.where(d < r, d * d / (2 * r), d - r / 2))
        # (one smooth maximum of the lot: a smooth maximum per crossing would add its rounding twenty times over)
        z = _smax(z, np.maximum(env, z - 50.0), 0.6)
    # a stretch beside another route (a ramp's lane alongside a deck) takes that route's level all along, blended into
    # this route's own over `h` metres beyond each end
    for other, a0, a1, extra in s.get("follow", []):
        a0, a1 = at(a0), at(a1) + extra
        zo = np.array([joined(other, float(v)) for v in xs])
        w = np.clip(np.minimum(xs - a0 + h, a1 + h - xs) / h, 0.0, 1.0)
        w = w * w * (3 - 2 * w)
        z = z * (1 - w) + zo * w
    # the other deck of a pair (design "pair") is at the reference deck's level where they run side by side
    if s.get("pair") and "pair_w" in _DESIGN.get(sid, {}):
        pa, pw = _DESIGN[sid]["pair_w"]
        w = np.interp(xs, pa, pw)
        zo = np.array([joined(s["pair"], float(v)) if wi > 0 else 0.0 for v, wi in zip(xs, w)])
        z = z * (1 - w) + zo * w
    if s.get("above") == "ground":
        z = np.maximum(z, g - 0.02)
    return xs, z


def _profile(sid: str, ground_at) -> tuple[np.ndarray, np.ndarray]:
    """heights along the route, absolute, every metre: level over the deck, the ramps down to the ground at both ends
    at a steady grade with rounded ends"""
    s = SITES[sid]
    if "profile" in s:
        return _given(sid, ground_at)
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


# ------------------------------------------------------------------------------------------------ designed lines
def _smoothstep(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def _dense(line: LineString, a0: float = 0.0, a1: float | None = None, step: float = 2.0) -> tuple[np.ndarray, np.ndarray]:
    """points along a line every `step` metres from a0 to a1 (both ends included), and their chainages"""
    a1 = line.length if a1 is None else a1
    n = max(1, int(math.ceil((a1 - a0) / step)))
    a = np.linspace(a0, a1, n + 1)
    return np.array([line.interpolate(float(v)).coords[0][:2] for v in a]), a


def _gauss(p: np.ndarray, sigma: float, step: float) -> np.ndarray:
    """a polyline sampled every `step` m smoothed along its length (Gaussian, `sigma` m), its ends kept where they are
    and heading as they did (point reflection past each end)"""
    k = max(1, int(round(sigma / step)))
    r = 3 * k
    if len(p) < 3:
        return p.copy()
    head = 2 * p[0] - p[1:r + 1][::-1]
    tail = 2 * p[-1] - p[-r - 1:-1][::-1]
    q = np.concatenate([head, p, tail])
    x = np.arange(-r, r + 1)
    wk = np.exp(-0.5 * (x / k) ** 2)
    wk /= wk.sum()
    out = np.stack([np.convolve(q[:, i], wk, mode="valid") for i in range(2)], axis=1)
    out[0], out[-1] = p[0], p[-1]
    return out


def _left(p: np.ndarray) -> np.ndarray:
    """unit left normals of a polyline (central differences)"""
    t = np.gradient(p, axis=0)
    t /= np.maximum(np.hypot(t[:, 0], t[:, 1]), 1e-9)[:, None]
    return np.stack([-t[:, 1], t[:, 0]], axis=1)


def _frame(line: LineString, p) -> tuple[float, float, np.ndarray, np.ndarray]:
    """where a point stands from a line: chainage of its foot, signed distance (left of the line's direction positive),
    the foot and the unit left normal there"""
    s = line.project(Point(p[0], p[1]))
    f = np.array(line.interpolate(s).coords[0][:2])
    a = np.array(line.interpolate(max(0.0, s - 1.0)).coords[0][:2])
    b = np.array(line.interpolate(min(line.length, s + 1.0)).coords[0][:2])
    t = b - a
    t /= max(math.hypot(t[0], t[1]), 1e-9)
    n = np.array([-t[1], t[0]])
    return s, float(np.dot(np.asarray(p[:2]) - f, n)), f, n


def _smax(a, b, k: float = 2.0):
    """a smooth maximum: the larger of a and b, rounded over about k"""
    return 0.5 * (a + b + np.sqrt((a - b) ** 2 + k * k))


def _new_id() -> int:
    from . import cuts
    cuts._next_id[0] -= 1
    return cuts._next_id[0]


def _route_ways(ways: list, sid: str) -> list[dict]:
    """a route's ways in its order (one piece a way: designed routes have no stretch edits)"""
    by = {w["id"]: w for w in ways if w["id"] in SITES[sid]["ways"]}
    return [by[w] for w in SITES[sid]["ways"] if w in by]


def _joined_line(ws: list[dict]) -> LineString:
    """the ways end to end (a way's first point kept where it is not the last one's end: carriageways moved sideways
    one at a time no longer meet, and a route's chainage counts the step)"""
    pts: list = []
    for w in ws:
        cs = [tuple(c[:2]) for c in w["line"].coords]
        pts += cs if not pts or math.hypot(cs[0][0] - pts[-1][0], cs[0][1] - pts[-1][1]) > 1e-6 else cs[1:]
    return LineString(pts)


def _relay_route(ws: list[dict], cur: LineString, a: np.ndarray, des: np.ndarray, wgt: np.ndarray, keep: set,
                 step: float = 4.0) -> None:
    """lay a route's ways on its designed line: `des[k]` is where the point of the current line at chainage `a[k]` goes
    (with weight `wgt[k]` > 0: designed; 0: as it is). A way's vertices where the weight is 0 stay as they are; where it
    is not, the way runs on the designed line, a vertex every `step` metres (new ids), keeping its ends and the
    vertices of `keep` (nodes other ways share) with their ids"""
    run, last = 0.0, None
    inz = lambda v: float(np.interp(v, a, wgt)) > 1e-4
    for w in ws:
        cs = [tuple(c[:2]) for c in w["line"].coords]
        ids = [int(n) for n in w["ids"]]
        if last is not None:
            run += math.hypot(cs[0][0] - last[0], cs[0][1] - last[1])        # (the step between two ways, as _joined_line)
        last = cs[-1]
        cv = np.concatenate([[0.0], np.cumsum(np.hypot(np.diff([c[0] for c in cs]), np.diff([c[1] for c in cs])))]) + run
        c0, c1 = cv[0], cv[-1]
        run = c1
        if not any(inz(v) for v in np.linspace(c0, c1, max(2, int((c1 - c0) / 2)))):
            continue
        D = lambda v: (float(np.interp(v, a, des[:, 0])), float(np.interp(v, a, des[:, 1])))
        out_c, out_i = [], []
        # the way's own vertices and the designed stations, in chainage order
        cand = [(v, i) for i, v in enumerate(cv)]
        for v in np.arange(c0 + step, c1 - step * 0.5, step):
            if inz(v):
                cand.append((float(v), None))
        cand.sort(key=lambda t: t[0])
        for v, i in cand:
            if i is not None:
                end = i == 0 or i == len(cs) - 1
                if not inz(v):
                    out_c.append(cs[i]); out_i.append(ids[i])
                elif end or ids[i] in keep:
                    out_c.append(D(v)); out_i.append(ids[i])
                # (an interior vertex nobody else uses, in the zone: the designed stations replace it)
            else:
                if out_c and math.hypot(out_c[-1][0] - D(v)[0], out_c[-1][1] - D(v)[1]) < 0.8:
                    continue
                out_c.append(D(v)); out_i.append(_new_id())
        # (no two vertices on top of each other)
        cc, ii = [out_c[0]], [out_i[0]]
        for c, i in zip(out_c[1:], out_i[1:]):
            if math.hypot(c[0] - cc[-1][0], c[1] - cc[-1][1]) < 0.3 and i < 0:
                continue
            cc.append(c); ii.append(i)
        w["line"], w["ids"] = LineString(cc), ii
        w["realigned"] = True


def _beside(ways: list, L: LineString, bs: dict, marks: dict, keep: set, step: float = 3.0) -> None:
    """move ground roads that run along under the ramp `L` out to its right where it is too low to pass under (Kobina,
    10 Nov 2026, of the east frontage road under the motorway ramp at the Flowerpot: "shift the road being cover"):
    from `bs["from"]` (a profile marker and metres past it) the roads' centres are pushed to at least `bs["off"]`
    metres right of the ramp's line, coming in over `bs["ease"]` metres, as far as the ramp goes; each road's line
    bends smoothly (a vertex every `step` metres there), its nodes keep their ids and junctions move with them"""
    at = lambda m: ({**marks, "end": L.length}.get(m[0], 0.0) if isinstance(m[0], str) else float(m[0])) + m[1]
    s_in = at(bs["from"])
    s_end = at(bs["to"]) if "to" in bs else L.length
    ease = bs["ease"]
    # (in over `ease` metres from s_in; out again over the same before s_end where one is given)
    k_of = lambda s: float(_smoothstep((s - s_in) / ease)) * (float(_smoothstep((s_end - s) / ease)) if "to" in bs else (1.0 if s < s_end else 0.0))
    moved: dict[int, tuple[float, float]] = {}
    for w in ways:
        if w["id"] not in bs["ways"]:
            continue
        line = w["line"]
        P, a = _dense(line, 0.0, line.length, 1.0)
        push = np.zeros(len(P))
        nrm = np.zeros((len(P), 2))
        for k, p in enumerate(P):
            s_, dist, foot, n = _frame(L, p)
            if s_ <= 0.0 or s_ >= L.length or abs(dist) > bs["off"] + 6.0:
                continue
            right = -dist
            want = bs["off"] * k_of(s_)
            if want > right:
                push[k] = want - right
                nrm[k] = n
        if not push.any():
            continue
        # (smoothed along the road, so it bends rather than steps; the push's direction smoothed with it)
        sig = 6
        ker = np.exp(-0.5 * (np.arange(-3 * sig, 3 * sig + 1) / sig) ** 2)
        ker /= ker.sum()
        pad = lambda v: np.concatenate([np.repeat(v[:1], 3 * sig, axis=0), v, np.repeat(v[-1:], 3 * sig, axis=0)])
        sp = np.maximum(push, np.convolve(pad(push), ker, mode="valid"))
        sp = np.convolve(pad(sp), ker, mode="valid")
        dv = nrm * push[:, None]
        for c in (0, 1):
            dv[:, c] = np.convolve(pad(dv[:, c]), ker, mode="valid")
        dl = np.hypot(dv[:, 0], dv[:, 1])
        dirn = np.where(dl[:, None] > 1e-6, dv / np.maximum(dl, 1e-9)[:, None], 0.0)
        new = P - dirn * sp[:, None]
        zone = sp > 0.02
        cs = [tuple(c[:2]) for c in line.coords]
        ids = [int(n) for n in w["ids"]]
        cv = np.concatenate([[0.0], np.cumsum(np.hypot(np.diff([c[0] for c in cs]), np.diff([c[1] for c in cs])))])
        at = lambda v: (float(np.interp(v, a, new[:, 0])), float(np.interp(v, a, new[:, 1])))
        inz = lambda v: float(np.interp(v, a, zone.astype(float))) > 0.5
        cand = [(v, i) for i, v in enumerate(cv)] + [(float(v), None) for v in np.arange(step, line.length - step * 0.5, step) if inz(v)]
        cand.sort(key=lambda t: t[0])
        out_c, out_i = [], []
        for v, i in cand:
            if i is not None:
                if i == 0 or i == len(cs) - 1 or ids[i] in keep or not inz(v):
                    out_c.append(at(v) if inz(v) else cs[i])
                    out_i.append(ids[i])
                    if inz(v):
                        moved[ids[i]] = out_c[-1]
            elif not out_c or math.hypot(out_c[-1][0] - at(v)[0], out_c[-1][1] - at(v)[1]) > 0.8:
                out_c.append(at(v))
                out_i.append(_new_id())
        w["line"], w["ids"], w["realigned"] = LineString(out_c), out_i, True
        print(f"  beside: way {w['id']} moved up to {sp.max():.1f} m off the ramp over {np.sum(zone) * 1.0:.0f} m", file=sys.stderr)
    # (a node two of these roads share, each moved on its own: both at the middle of the two)
    seen: dict[int, list] = {}
    for w in ways:
        if w["id"] in bs["ways"] and w.get("realigned"):
            for n, c in zip(w["ids"], w["line"].coords):
                seen.setdefault(int(n), []).append(c[:2])
    for n, cs_ in seen.items():
        if len(cs_) > 1:
            moved[n] = (sum(c[0] for c in cs_) / len(cs_), sum(c[1] for c in cs_) / len(cs_))
            for w in ways:
                if w["id"] in bs["ways"] and n in [int(x) for x in w["ids"]]:
                    w["line"] = LineString([moved[n] if int(i) == n else tuple(c[:2]) for i, c in zip(w["ids"], w["line"].coords)])
    # (the other ways at the moved nodes follow them)
    if moved:
        for w in ways:
            if w["id"] in bs["ways"]:
                continue
            ids = [int(n) for n in w["ids"]]
            if not any(n in moved for n in ids) or len(ids) != len(w["line"].coords):
                continue
            w["line"] = LineString([moved.get(n, tuple(c[:2])) for n, c in zip(ids, w["line"].coords)])


def _pair(ways: list, sid, pr: dict, keep: set, lines: dict, moved: dict) -> None:
    """two decks side by side laid on one median line, each `half` metres from it (smoothed `smooth` metres), from
    `from` to `to` along the reference deck, blending into their own lines over `blend` metres; the shared nodes that
    moved are noted in `moved`"""
    ref_ws, oth_ws = _route_ways(ways, sid(pr["ref"])), _route_ways(ways, sid(pr["other"]))
    R, O = _joined_line(ref_ws), _joined_line(oth_ws)
    P, pa = _dense(R, pr["from"], min(R.length, pr.get("to", R.length)), 2.0)
    mids = []
    for p in P:
        q = O.interpolate(O.project(Point(*p)))
        if math.hypot(q.x - p[0], q.y - p[1]) > 30.0:
            break
        mids.append(((p[0] + q.x) / 2, (p[1] + q.y) / 2))
    M = _gauss(np.array(mids), pr["smooth"], 2.0)
    ML = LineString(M)
    Mn = _left(M)
    Ma = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(M, axis=0).T))])
    bl = pr["blend"]
    wm = lambda m: float(_smoothstep(m / bl) * _smoothstep((ML.length - m) / bl))

    def paired(line: LineString, side: float):
        pts, a = _dense(line, 0.0, line.length, 2.0)
        out, wt = pts.copy(), np.zeros(len(pts))
        for k, p in enumerate(pts):
            m = ML.project(Point(*p))
            f = np.array(ML.interpolate(m).coords[0][:2])
            if math.hypot(*(p - f)) > 30.0 or m <= 0.0 or m >= ML.length:
                continue
            n = np.array([np.interp(m, Ma, Mn[:, 0]), np.interp(m, Ma, Mn[:, 1])])
            n /= max(math.hypot(*n), 1e-9)
            wt[k] = wm(m)
            out[k] = p * (1 - wt[k]) + (f + n * side * pr["half"]) * wt[k]
        return a, out, wt

    for name, line, ws, side in ((pr["ref"], R, ref_ws, -1.0), (pr["other"], O, oth_ws, 1.0)):
        a, out, wt = paired(line, side)
        was = {int(n): tuple(c[:2]) for w in ws for n, c in zip(w["ids"], w["line"].coords) if int(n) in keep}
        _relay_route(ws, line, a, out, wt, keep)
        for w in ws:
            for n, c in zip(w["ids"], w["line"].coords):
                if int(n) in was and math.hypot(c[0] - was[int(n)][0], c[1] - was[int(n)][1]) > 0.05:
                    moved[int(n)] = tuple(c[:2])
        lines[name] = _joined_line(ws)
        if name == pr["other"]:
            L2 = lines[name]
            _DESIGN.setdefault(sid(name), {})["pair_w"] = (
                np.array([L2.project(Point(*p)) for p in out]), wt)


def _smooth_route(ways: list, sid, rname: str, sm: dict, keep: set, lines: dict, moved: dict) -> None:
    """a route laid on its own line smoothed (`sigma` metres: OSM's polygon of a loop has corners), its ends where they
    are or where a pair moved the nodes they share with a deck, the move spread over the first and last `pin` metres"""
    ws = _route_ways(ways, sid(rname))
    if not ws:
        return
    line = _joined_line(ws)
    P, a = _dense(line, 0.0, line.length, 2.0)
    first, last = int(ws[0]["ids"][0]), int(ws[-1]["ids"][-1])
    pin = sm.get("pin", 40.0)
    if first in moved:
        d0 = np.array(moved[first]) - P[0]
        P = P + d0[None, :] * np.clip(1.0 - a / pin, 0.0, 1.0)[:, None]
    if last in moved:
        d1 = np.array(moved[last]) - P[-1]
        P = P + d1[None, :] * np.clip(1.0 - (a[-1] - a) / pin, 0.0, 1.0)[:, None]
    out = np.concatenate([P[:1], _gauss(P, sm["sigma"], 2.0)[1:-1], P[-1:]])
    # an end on a deck's node (on its centre line) moved out to lie flush with the deck's right edge, eased back over
    # `ease` metres: the street cars took the ramp from the deck's middle lane, its edge line ran across the deck's
    # lanes (Kobina, 10 Nov 2026). `flush`: {"start"|"end": (deck, metres right of its centre, ease)}
    for key, fl in sm.get("flush", {}).items():
        if fl[0] not in lines:
            continue
        ML = lines[fl[0]]
        k0 = 0 if key == "start" else len(out) - 1
        _s, d0, _f, _n = _frame(ML, out[k0])
        shift = fl[1] + d0                          # (how far right to move the end: d0 is left of the deck positive)
        far = a if key == "start" else a[-1] - a
        w = 1.0 - _smoothstep(far / fl[2])
        for k in np.nonzero(w > 0.0)[0]:
            _s, _d, _f, n = _frame(ML, out[k])
            out[k] = out[k] - n * shift * w[k]
        print(f"  interchange: {rname} {key} moved {shift:.2f} m to lie flush with {fl[0]}'s right edge", file=sys.stderr)
    _relay_route(ws, line, a, out, np.ones(len(a)), keep)
    lines[rname] = _joined_line(ws)


def _relay(ways: list) -> None:
    """the sites laid on designed lines (INTERCHANGES `design`): their ways re-laid in place, and _ROUTES set to the
    lines as laid (the heights, the site files and so the models follow them)"""
    for site, d in INTERCHANGES.items():
        des = d.get("design")
        if not des:
            continue
        sid = lambda r: f"{site}:{r}"
        if any(sid(r) not in _ROUTES for r in d["routes"]):
            continue
        use: dict[int, int] = {}
        for w in ways:
            for n in set(int(x) for x in w["ids"]):
                use[n] = use.get(n, 0) + 1
        keep = {n for n, c in use.items() if c > 1}
        keep |= {f["at"] for f in des.get("fork", {}).values()} | {j["at"] for j in des.get("join", {}).values()}
        lines = {}
        moved: dict[int, tuple] = {}             # (shared nodes the pairs moved: the routes and ways that meet them follow)
        prs = des.get("pairs") or ([des["pair"]] if "pair" in des else [])
        for pr in prs:
            _pair(ways, sid, pr, keep, lines, moved)
        # ---- forks: a ramp leaving a deck as a lane beside it, from a node of the deck, parting at the gore
        for rname, f in des.get("fork", {}).items():
            ws = _route_ways(ways, sid(rname))
            if not ws:
                continue
            w = ws[0]                   # (the way that leaves the deck; any after it stay as they are)
            main = _route_ways(ways, sid(f["from"]))
            ND = lines[f["from"]]
            node = {int(n): c for m_ in main for n, c in zip(m_["ids"], m_["line"].coords)}
            if f["at"] not in node or f["gore"] not in node:
                continue
            sJ, sG = ND.project(Point(*node[f["at"]][:2])), ND.project(Point(*node[f["gore"]][:2]))
            # (part A: the taper and the lane beside the deck, on the deck's right)
            A, aa = _dense(ND, sJ, sG, 2.0)
            An = _left(np.array([ND.interpolate(float(v)).coords[0][:2] for v in np.clip(np.concatenate([[aa[0] - 1], aa, [aa[-1] + 1]]), 0, ND.length)]))[1:-1]
            # (from `start` metres right of the deck's centre: flush with its right edge, so the ramp opens as a lane
            # beside the deck's outer one; from its centre, cars took it from the middle lane and its edge line ran
            # across the deck's lanes: Kobina, 10 Nov 2026)
            o0 = f.get("start", 0.0)
            off = o0 + (f["off"] - o0) * _smoothstep((aa - sJ) / f["taper"])
            partA = A - An * off[:, None]
            # (part B: the ramp's own line from the gore, pushed out from the deck where it would be closer than the lane)
            cur = w["line"]
            B, ub = _dense(cur, 0.0, cur.length, 2.0)
            partB = B.copy()
            for k, p in enumerate(B):
                s_, dist, foot, n = _frame(ND, p)
                right = -dist
                want = float(_smax(right, f["off"] + f["spread"] * ub[k]))
                if s_ <= 0.0 or s_ >= ND.length or right > 40.0:
                    continue
                partB[k] = p - n * (want - right)
            pts = np.concatenate([partA, partB[1:]])
            pts = np.concatenate([pts[:1], _gauss(pts, 8.0, 2.0)[1:-1], pts[-1:]])
            ids = [int(f["at"])] + [_new_id() for _ in range(len(pts) - 2)] + [int(w["ids"][-1])]
            # (a vertex every 4 m: every other station)
            sel = list(range(0, len(pts) - 1, 2)) + [len(pts) - 1]
            w["line"], w["ids"], w["realigned"] = LineString(pts[sel]), [ids[i] for i in sel], True
            w["ids"][-1] = int(ids[-1])
            lines[rname] = _joined_line(ws)
            _DESIGN.setdefault(sid(rname), {})["gore"] = float(np.sum(np.hypot(*np.diff(partA, axis=0).T)))
        # ---- joins: a ramp coming alongside a deck at its nose and running beside it to a node of the deck, tapering
        # into it over the last metres
        for rname, j in des.get("join", {}).items():
            ws = _route_ways(ways, sid(rname))
            if not ws:
                continue
            w = ws[-1]                  # (the way that runs into the deck; any before it stay as they are)
            main = _route_ways(ways, sid(j["to"]))
            SD = lines[j["to"]]
            node = {int(n): c for m_ in main for n, c in zip(m_["ids"], m_["line"].coords)}
            if j["at"] not in node:
                continue
            cur = w["line"]
            B, ub = _dense(cur, 0.0, cur.length, 2.0)
            partB = B.copy()
            Lb = cur.length
            if j.get("nose"):
                # (where the satellite has the ramp meet the deck, `nose`: the ramp's own line as far as `pull` metres
                # before the point of it nearest the nose, then a smooth curve (Hermite) that arrives at the lane beside
                # the deck at the nose heading as the deck does: pushing the ramp's curve sideways onto the lane folded
                # its turn into a corner)
                def approach(sN):
                    fN = np.array(SD.interpolate(sN).coords[0][:2])
                    _s, _d, _f, nN = _frame(SD, fN)
                    N = fN - nN * j["off"]
                    tN = np.array(SD.interpolate(min(SD.length, sN + 1.0)).coords[0][:2]) - np.array(SD.interpolate(max(0.0, sN - 1.0)).coords[0][:2])
                    tN /= max(math.hypot(*tN), 1e-9)
                    uQ = max(2.0, cur.project(Point(*N)) - j["pull"])
                    Q = np.array(cur.interpolate(uQ).coords[0][:2])
                    tQ = np.array(cur.interpolate(min(cur.length, uQ + 1.0)).coords[0][:2]) - np.array(cur.interpolate(uQ - 1.0).coords[0][:2])
                    tQ /= max(math.hypot(*tQ), 1e-9)
                    Lh = math.hypot(*(N - Q))
                    m = max(4, int(math.ceil(Lh * 1.3 / 2.0)))
                    tt = np.linspace(0.0, 1.0, m + 1)[:, None]
                    h00, h10, h01, h11 = 2 * tt ** 3 - 3 * tt ** 2 + 1, tt ** 3 - 2 * tt ** 2 + tt, -2 * tt ** 3 + 3 * tt ** 2, tt ** 3 - tt ** 2
                    H = h00 * Q + h10 * tQ * Lh + h01 * N + h11 * tN * Lh
                    # (its tightest radius, over three points at a time)
                    d1, d2 = H[1:-1] - H[:-2], H[2:] - H[1:-1]
                    ang = np.abs(np.arctan2(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0], (d1 * d2).sum(axis=1)))
                    seg = 0.5 * (np.hypot(*d1.T) + np.hypot(*d2.T))
                    return H, uQ, float(np.min(seg / np.maximum(ang, 1e-6)))
                # (the satellite's nose if the curve into it keeps a 30 m radius; else the first place downstream that does)
                s0 = SD.project(Point(*j["nose"]))
                best = None
                for ds in np.arange(0.0, 64.0, 4.0):
                    H, uQ, rmin = approach(s0 + ds)
                    if best is None or rmin > best[2]:
                        best = (H, uQ, rmin, s0 + ds)
                    if rmin >= j.get("radius", 30.0):
                        best = (H, uQ, rmin, s0 + ds)
                        break
                H, uQ, rmin, sN = best
                print(f"  interchange: {rname} meets {j['to']} {sN - s0:.0f} m past the surveyed nose, approach radius {rmin:.0f} m",
                      file=sys.stderr)
                keep_b = ub < uQ
                partB = np.concatenate([B[keep_b], H])
            else:
                for k, p in enumerate(B):
                    s_, dist, foot, n = _frame(SD, p)
                    right = -dist
                    want = float(_smax(right, j["off"] + j["spread"] * (Lb - ub[k])))
                    if s_ <= 0.0 or s_ >= SD.length or right > 40.0:
                        continue
                    partB[k] = p - n * (want - right)
            sM = SD.project(Point(*partB[-1]))
            sJ = SD.project(Point(*node[j["at"]][:2]))
            A, aa = _dense(SD, sM, sJ, 2.0)
            An = _left(np.array([SD.interpolate(float(v)).coords[0][:2] for v in np.clip(np.concatenate([[aa[0] - 1], aa, [aa[-1] + 1]]), 0, SD.length)]))[1:-1]
            o0 = j.get("start", 0.0)             # (flush with the deck's right edge where it ends: as a fork's start)
            off = o0 + (j["off"] - o0) * _smoothstep((sJ - aa) / j["taper"])
            partA = A - An * off[:, None]
            pts = np.concatenate([partB, partA[1:]])
            pts = np.concatenate([pts[:1], _gauss(pts, 8.0, 2.0)[1:-1], pts[-1:]])
            first = int(w["ids"][0])
            sel = list(range(0, len(pts) - 1, 2)) + [len(pts) - 1]
            ids = [first] + [_new_id() for _ in sel[1:-1]] + [int(j["at"])]
            w["line"], w["ids"], w["realigned"] = LineString(pts[sel]), ids, True
            lines[rname] = _joined_line(ws)
            # (the nose: where the ramp's lane comes within a metre of lying alongside)
            sep = np.array([-_frame(SD, p)[1] for p in pts])
            near = np.nonzero(sep <= j["off"] + 1.0)[0]
            p_n = pts[near[0]] if len(near) else pts[-1]
            _DESIGN.setdefault(sid(rname), {})["nose"] = float(lines[rname].project(Point(*p_n)))
        # ---- routes laid on their own lines smoothed (a loop), pinned to the decks they leave and join
        for rname, sm in des.get("smooth", {}).items():
            _smooth_route(ways, sid, rname, sm, keep, lines, moved)
        for r in d["routes"]:
            if r in lines:
                _ROUTES[sid(r)] = lines[r]
        # ---- roads beside a ramp: ground roads OSM lays along under a ramp where it comes down (too low to drive
        # under, then on its walled fill) are moved out to its side
        for rname, bss in des.get("beside", {}).items():
            for bs in (bss if isinstance(bss, list) else [bss]):
                if rname in lines:
                    _beside(ways, lines[rname], bs, _DESIGN.get(sid(rname), {}), keep)
        # ---- the roads passing under each route (no node shared there): their crossings, for the clearance (_given);
        # the reference deck of the pair carries the other's too (the other is at its level)
        own = {w for r in d["routes"] for w in SITES[sid(r)]["ways"]}
        rnodes = {}
        for w in ways:
            if w["id"] in own:
                for n, c in zip(w["ids"], w["line"].coords):
                    rnodes[int(n)] = c
        for r, L in lines.items():
            x0, y0, x1, y1 = L.bounds
            under = []
            for w in ways:
                if w["id"] in own or w["cls"] > 11:
                    continue
                bx0, by0, bx1, by1 = w["line"].bounds
                if bx1 < x0 or bx0 > x1 or by1 < y0 or by0 > y1:
                    continue
                shared = [rnodes[int(n)] for n in w["ids"] if int(n) in rnodes]
                x = w["line"].intersection(L)
                for g in getattr(x, "geoms", [x]):
                    if g.is_empty or g.geom_type != "Point":
                        continue
                    if any(math.hypot(g.x - c[0], g.y - c[1]) < 3.0 for c in shared):
                        continue
                    under.append((L.project(g), g.x, g.y, int(w["id"])))
            _DESIGN.setdefault(sid(r), {})["under"] = sorted(under)
        for pr in prs:
            ref, oth = sid(pr["ref"]), sid(pr["other"])
            RL = lines[pr["ref"]]
            _DESIGN[ref]["under"] = sorted(_DESIGN[ref]["under"] + [(RL.project(Point(x, y)), x, y, i)
                                                                      for _a, x, y, i in _DESIGN[oth]["under"]])
        print(f"  interchange {site}: laid on designed lines: {len(prs)} pairs, moved nodes {len(moved)}, "
              + ", ".join(f"{k} {v.length:.0f} m" for k, v in lines.items())
              + "; " + ", ".join(f"{k.split(':')[1]} {kk} {vv:.0f} m" for k, v in _DESIGN.items() if k.startswith(site)
                                 for kk, vv in v.items() if isinstance(vv, float)), file=sys.stderr)


def mark(ways: list, asphalt) -> int:
    """the site's ways, as laid by hand: not a bridge for the solver, fixed, on their site; asphalt; the two-lane
    width where no stretch edit gives one. Returns how many pieces"""
    _relay(ways)
    n = 0
    for w in ways:
        for sid, s in SITES.items():
            if w["id"] in s["ways"] and sid in _ROUTES:
                w.update(bridge=False, layer=0, fixed=True, viaduct=sid, drawn=True)
                # (a site opened new, as the Flowerpot in Nov 2024: fresh asphalt on every way, not each way's own
                # shade by its class: the Shiashie ramp's minor-road ways came out pale beside the decks')
                fresh = INTERCHANGES.get(s.get("landmark", ""), {}).get("fresh")
                w["mat"], w["surf_src"] = asphalt(0 if fresh else w["cls"], w["id"]), "viaduct"
                e = w.get("edit")
                if not e or not (e.get("width") or e.get("lanes")):
                    w["width"], w["lanes"], w["w_tag"] = s["width"], s["lanes"], True
                n += 1
    return n


def write_sites(ground_at, ways: list) -> None:
    """blender/sites/<landmark>-viaduct.json: the route every 2 m in the landmark's site metres (from its anchor), the
    road's height and the ground's over the anchor's ground, and the carriageway's width there; an interchange's routes
    all in blender/sites/<site>-routes.json"""
    groups: dict[str, dict] = {}
    for sid, s in SITES.items():
        if sid not in _ROUTES:
            continue
        if "landmark" in s:
            route = _ROUTES[sid]
            xs, z = _PROFILES.get(sid) or _given(sid, ground_at)
            ax, ay = s["anchor"]
            g_a = ground_at(ax, ay)
            L = route.length
            rows = []
            for i in range(int(math.ceil(L / 2.0)) + 1):
                v = min(L, i * 2.0)
                p = route.interpolate(v)
                rows.append([round(p.x - ax, 3), round(p.y - ay, 3), round(v, 2), round(float(np.interp(v, xs, z)) - g_a, 3),
                             round(ground_at(p.x, p.y) - g_a, 3), s["width"], s["lanes"]])
            gd = groups.setdefault(s["landmark"], {"id": f"{s['landmark']}-routes", "landmark": s["landmark"], "anchor": [ax, ay],
                                                    "ground": round(g_a, 3), "cols": ["x", "y", "along", "road", "ground", "width", "lanes"],
                                                    "routes": {}})
            gd["routes"][s["route"]] = {"ways": s["ways"], "width": s["width"], "lanes": s["lanes"], "route": rows}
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
    for site, gd in groups.items():
        # the other roads near the routes (their lines and half widths, site metres): piers keep out of them
        ax, ay = gd["anchor"]
        own = {w for s in SITES.values() if s.get("landmark") == site for w in s["ways"]}
        near = LineString([(r[0] + ax, r[1] + ay) for rt in gd["routes"].values() for r in rt["route"]]).buffer(45.0)
        gd["roads"] = [{"id": int(w["id"]), "hw": round(float(w["width"]) / 2, 2), "up": bool(w.get("bridge")),
                        "line": [[round(x - ax, 2), round(y - ay, 2)] for x, y in w["line"].coords]}
                       for w in ways if w["id"] not in own and w["cls"] <= 11 and w["line"].intersects(near)]
        dst = ROOT / "blender" / "sites" / f"{site}-routes.json"
        dst.write_text(json.dumps(gd, separators=(",", ":")))
        print(f"  interchange {site}: {len(gd['routes'])} routes; site file {dst.relative_to(ROOT)}", file=sys.stderr)
