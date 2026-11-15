"""Median barriers read off Street View, road by road: where a surveyed road's median has a steel guard rail, a
concrete (New Jersey) barrier, the barrier with a wire mesh fence on top, or nothing, whatever the roads stage's rule
(roads.py: a planted median a rail, a paved one the barrier) would lay there.

Kobina, 15 Nov 2026, of the N1 from Tetteh Quarshie to Mallam: "check the n1 ... it's a mix of steel and jersey
barriers", then, shown the Street View readings against the game: "yes match street view". The readings: a look
along the westbound carriageway every 200 m (Google Street View, Jul-Oct 2024; between Lapaz and Kwashieman the
westbound pictures are from May 2016, so the eastbound ones of Aug 2024 decide there), each point standing for the
median halfway to its neighbours. A barrier whose line runs along a survey (within REACH of its line, and within TURN
of its heading) takes the reading nearest it along the road; past either end of the survey the rule stands.

Kinds: 0 the concrete barrier, 1 the steel rail, 2 the concrete barrier with its mesh fence (plots.py MEDIAN_MAT,
MEDIAN_H), None no barrier (a kerbed or grass median with nothing on it, a flyover's parapets).
"""
from __future__ import annotations

import math

import numpy as np
import shapely
import shapely.ops
from shapely.geometry import LineString

from .frame import to_local

KIND = {"jersey": 0, "steel": 1, "mesh": 2, "none": None}
REACH = 40.0          # a barrier within this of a survey's line (m) is on that road
TURN = 30.0           # ... and running within this of its heading (degrees): a cross road's median is not
STEP = 4.0            # the barrier is read in pieces this long (m)
PAST = 100.0          # a survey's first and last readings stand this far past their points (half the spacing)

# (lat, lon, kind), in order along the road; each a point on the westbound carriageway, its km from Tetteh Quarshie
SURVEYS = {
  "N1, Tetteh Quarshie to Mallam": [
    (5.621771, -0.180731, "steel"),    # 0.2 km
    (5.621147, -0.182667, "steel"),    # 0.4
    (5.620524, -0.184603, "steel"),    # 0.6
    (5.619892, -0.186536, "steel"),    # 0.8
    (5.619257, -0.188468, "steel"),    # 1.1
    (5.618573, -0.190586, "steel"),    # 1.3 Dzorwulu
    (5.617918, -0.192975, "none"),     # 1.6 a narrow kerbed strip
    (5.617575, -0.194774, "steel"),    # 1.8
    (5.617355, -0.196593, "steel"),    # 2.0
    (5.617133, -0.198411, "steel"),    # 2.2
    (5.616916, -0.200230, "steel"),    # 2.4
    (5.616701, -0.202050, "steel"),    # 2.6
    (5.616486, -0.203869, "steel"),    # 2.8
    (5.616271, -0.205688, "steel"),    # 3.0
    (5.616056, -0.207508, "steel"),    # 3.2
    (5.615836, -0.209326, "steel"),    # 3.4 the cutting: a rail along each carriageway
    (5.615633, -0.211147, "steel"),    # 3.6
    (5.615410, -0.212965, "steel"),    # 3.8
    (5.615189, -0.214784, "steel"),    # 4.0
    (5.614979, -0.216604, "steel"),    # 4.2
    (5.614758, -0.218422, "steel"),    # 4.4
    (5.614179, -0.222038, "steel"),    # 4.8 (4.6: hidden by a tanker)
    (5.613691, -0.223803, "steel"),    # 5.0 a grass median, the rail along its far side
    (5.613185, -0.225564, "steel"),    # 5.2 (the same)
    (5.612636, -0.227312, "none"),     # 5.4 a grass median
    (5.612085, -0.229071, "steel"),    # 5.6
    (5.611555, -0.230847, "jersey"),   # 5.8 Achimota
    (5.611024, -0.232623, "jersey"),   # 6.0
    (5.610757, -0.233985, "jersey"),   # 6.2
    (5.610161, -0.235959, "jersey"),   # 6.4 Akweteyman
    (5.609551, -0.237929, "jersey"),   # 6.6
    (5.608964, -0.239742, "jersey"),   # 6.8
    (5.608693, -0.241576, "jersey"),   # 7.1
    (5.608426, -0.243410, "jersey"),   # 7.3
    (5.608074, -0.245465, "jersey"),   # 7.5 Lapaz
    (5.607328, -0.247660, "steel"),    # 7.7
    (5.606349, -0.249969, "steel"),    # 8.0
    (5.605495, -0.251800, "steel"),    # 8.2
    (5.604724, -0.253667, "mesh"),     # 8.5 (8.7: not readable)
    (5.603018, -0.258197, "steel"),    # 9.0 (eastbound 2024; westbound 2016 had the barrier and mesh)
    (5.601412, -0.260656, "mesh"),     # 9.3 (westbound 2016)
    (5.599842, -0.262452, "mesh"),     # 9.6 (eastbound 2024 agrees)
    (5.598080, -0.263921, "mesh"),     # 9.8 (eastbound 2024 agrees)
    (5.596220, -0.265268, "mesh"),     # 10.1 (westbound 2016)
    (5.594758, -0.266432, "steel"),    # 10.3 (eastbound 2024; westbound 2016 had the barrier and mesh)
    (5.590985, -0.269034, "steel"),    # 10.8 Kwashieman
    (5.589269, -0.270277, "jersey"),   # 11.0
    (5.587564, -0.271534, "jersey"),   # 11.3
    (5.586104, -0.272646, "steel"),    # 11.5
    (5.582440, -0.275636, "steel"),    # 12.0
    (5.580288, -0.277451, "steel"),    # 12.3
    (5.578771, -0.278786, "steel"),    # 12.5
    (5.577252, -0.280119, "steel"),    # 12.7
    (5.575831, -0.281416, "steel"),    # 13.0
    (5.574436, -0.282597, "none"),     # 13.2 Mallam: the ramps
    (5.572981, -0.283705, "none"),     # 13.4 the flyover (its parapets)
    (5.571650, -0.284210, "none"),     # 13.5
  ],
}


_CACHE: list = []


def _surveys():
    if not _CACHE:
        for name, rows in SURVEYS.items():
            lat = np.array([r[0] for r in rows]); lon = np.array([r[1] for r in rows])
            x, y = to_local(lon, lat)
            line = LineString(np.c_[x, y])
            ch = np.array([line.project(shapely.Point(a, b)) for a, b in zip(x, y)])
            _CACHE.append((name, line, ch, [KIND[r[2]] for r in rows]))
    return _CACHE


def _reading(a, b):
    """The survey a piece of barrier from a to b runs along, and its reading there: (name, kind), or None"""
    m = shapely.Point((a.x + b.x) / 2, (a.y + b.y) / 2)
    for name, line, ch, kinds in _surveys():
        if m.distance(line) >= REACH:
            continue
        c = line.project(m)
        if not ch[0] - PAST <= c <= ch[-1] + PAST:
            continue
        p, q = line.interpolate(max(0.0, c - 5)), line.interpolate(min(line.length, c + 5))
        hs = math.atan2(q.y - p.y, q.x - p.x); hg = math.atan2(b.y - a.y, b.x - a.x)
        if abs((math.degrees(hs - hg) + 90) % 180 - 90) < TURN:          # (a barrier's line runs either way)
            return name, kinds[int(np.argmin(np.abs(ch - c)))]
    return None


def along(g) -> bool:
    """Whether a median barrier's line runs along a surveyed road (anywhere along it)"""
    if not any(g.distance(s[1]) < REACH for s in _surveys()):
        return False
    n = max(1, int(math.ceil(g.length / 20.0)))
    return any(_reading(g.interpolate(k * g.length / n), g.interpolate((k + 1) * g.length / n)) for k in range(n))


def forward(g) -> bool:
    """Whether a carriageway along a surveyed road runs the survey's way (the order of its readings: the N1's
    westbound): the roads stage lays a surveyed median's barrier from that direction's carriageways only"""
    L = g.length
    for name, line, ch, kinds in _surveys():
        if g.distance(line) >= REACH:
            continue
        dot = 0.0
        for f in (0.25, 0.5, 0.75):
            a, b = g.interpolate(max(0.0, f * L - 3)), g.interpolate(min(L, f * L + 3))
            m = shapely.Point((a.x + b.x) / 2, (a.y + b.y) / 2)
            if m.distance(line) >= REACH:
                continue
            c = line.project(m)
            p, q = line.interpolate(max(0.0, c - 5)), line.interpolate(min(line.length, c + 5))
            dot += (b.x - a.x) * (q.x - p.x) + (b.y - a.y) * (q.y - p.y)
        return dot > 0
    return False


def apply(bars: list) -> list:
    """The roads stage's median barriers [(line, kind)] with the surveyed roads' readings: each barrier along a survey
    cut where the readings change, each piece of the reading's kind (None: left out)"""
    out = []
    for g, kind in bars:
        if not any(g.distance(s[1]) < REACH for s in _surveys()):
            out.append((g, kind)); continue
        n = max(1, int(math.ceil(g.length / STEP)))
        labels = []
        for k in range(n):
            r = _reading(g.interpolate(k * g.length / n), g.interpolate((k + 1) * g.length / n))
            labels.append(r[1] if r else kind)
        k = 0
        while k < n:
            j = k
            while j + 1 < n and labels[j + 1] == labels[k]:
                j += 1
            if labels[k] is not None:
                piece = shapely.ops.substring(g, k * g.length / n, (j + 1) * g.length / n)
                if piece.length > 0.5:
                    out.append((piece, labels[k]))
            k = j + 1
    return out
