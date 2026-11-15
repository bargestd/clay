"""Bridges drawn in the editor carry the city's roads (Kobina, 12 Nov 2026: "lift a city road onto a bridge you draw
new, so traffic uses it"). The bridges are world.json `bridges` (src/bridges/types.ts): a line of nodes, each with its
deck's height; the game builds each from them (src/bridges/build.ts). Those drawn in the editor (ids not "city-...":
the city's were made from this stage's own decks by tools/roads/bridgeseed.py and keep the heights it gave them) lift
the road they are drawn along: every way that runs along a bridge's deck, square to it within 30 degrees and within its
half width, takes the deck's height over the bridge (from its first end to its last), and is a deck there, so its
surface on the ground goes, the lanes on it (traffic.py, through roads.laid_heights) have the deck's heights, and the
game's old-deck test leaves its record out under the bridge (it lies at the bridge's height). Off the bridge the way is
as it was.

The deck's line is src/bridges/path.ts stationsOf, line for line: a centripetal Catmull-Rom through the nodes (or
straight), heights a monotone cubic (Fritsch-Carlson) by the distance along, so the lanes lie on the deck the game
draws.
"""
from __future__ import annotations

import json
import math
import os
import sys
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString

ROOT = Path(__file__).resolve().parents[2]
STEP = 2.0
#: a way's point is on a bridge within its half width and this (m)
REACH = 0.9
#: and running with it within this (degrees)
ALONG_DEG = 30.0
#: a way is carried when this much of it (m) lies on the bridge (or half the bridge, if shorter)
CARRY_MIN = 15.0
#: ids for the points put in along a carried way (the solver's own virtual nodes count down from -2)
_next = [-50_000_000]

_bridges: list[dict] | None = None


def world_path() -> Path:
    return Path(os.environ.get("BRIDGES_WORLD") or ROOT / "public" / "edits" / "world.json")


def drawn() -> list[dict]:
    """the bridges drawn in the editor (not the city's), with their stations; [] without the file or any"""
    global _bridges
    if _bridges is not None:
        return _bridges
    _bridges = []
    try:
        defs = json.loads(world_path().read_text()).get("bridges", [])
    except (OSError, ValueError):
        return _bridges
    for d in defs:
        if d.get("hidden") or str(d.get("id", "")).startswith("city-") or len(d.get("nodes", [])) < 2:
            continue
        st = d.get("settings") or {}
        t = stations(d["nodes"], st.get("smooth", True))
        # (the road's whole width: its carriageway, shoulders and each side, as the game's deck: src/bridges/road.ts)
        hw = _half_width(d)
        _bridges.append({"id": d["id"], "def": d, "t": t, "hw": hw, "line": LineString(np.column_stack((t["x"], t["y"])))})
    return _bridges


# Clay's road classes (src/editor/vendor/roads/roadClasses.ts): lane width, lanes by default, min and max, shoulder,
# median (on a two-way road of 2 lanes or more)
_CLASSES = {"motorway": (3.65, 4, 2, 8, 2.5, 3.0), "arterial": (3.5, 4, 2, 6, 0.8, 0.0), "residential": (3.0, 2, 1, 4, 0.4, 0.0),
            "lane": (2.75, 1, 1, 2, 0.3, 0.0), "track": (2.5, 1, 1, 2, 0.0, 0.0), "trail": (1.5, 1, 1, 1, 0.0, 0.0)}
_DRAIN_WALL = {"u": 0.12, "v": 0.15, "storm": 0.3, "closed": 0.1}
_DRAIN_W = {"u": 0.6, "v": 0.9, "storm": 3.0, "closed": 0.6}


def _side_w(sd) -> float:
    """a road side's width past the shoulder (src/bridges/road.ts sideSpan)"""
    sd = sd or {}
    on = sd.get("on") or {}
    w = 0.0
    if on.get("curb"):
        w += 0.15
    if on.get("footway"):
        w += min(8.0, max(0.5, float((sd.get("footway") or {}).get("w", 2.4))))
    if on.get("drain"):
        dr = sd.get("drain") or {}
        k = str(dr.get("kind", "u"))
        w += float(dr.get("w", _DRAIN_W.get(k, 0.6))) + 2 * _DRAIN_WALL.get(k, 0.12)
    if on.get("plants"):
        w += min(8.0, max(0.6, float((sd.get("plants") or {}).get("w", 1.6))))
    return w


def _half_width(d: dict) -> float:
    """the deck's road's half width, its wider side's (src/bridges/road.ts roadOf, extentsOf)"""
    r = d.get("road")
    if not r:
        st = d.get("settings") or {}
        return float(st.get("width", 7.3)) / 2
    lw, dl, lo, hi, sh, med = _CLASSES.get(r.get("class", "residential"), _CLASSES["residential"])
    lanes = min(hi, max(lo, int(round(float(r.get("lanes", dl))))))
    lane_w = max(1.5, float(r.get("laneWidth", lw)))
    median = med if med > 0 and lanes >= 2 and not r.get("oneWay") else 0.0
    shoulder = max(0.0, float(r.get("shoulderWidth", sh)))
    sides = r.get("sides") or {}
    return (lanes * lane_w + median) / 2 + shoulder + max(_side_w(sides.get("l")), _side_w(sides.get("r")))


def baked_keys() -> dict:
    """what ways-baked.json says this run lifted: the drawn bridges as the editor keeps them (src/editor/bake.ts)"""
    return {b["id"]: _stable(b["def"]) for b in drawn()}


def _stable(v) -> str:
    """JSON with its keys in order (src/editor/bake.ts stable)"""
    if isinstance(v, list):
        return "[" + ",".join(_stable(x) for x in v) + "]"
    if isinstance(v, dict):
        return "{" + ",".join(f"{json.dumps(k, ensure_ascii=False)}:{_stable(v[k])}" for k in sorted(v)) + "}"
    return json.dumps(v, ensure_ascii=False)


# ------------------------------------------------------------------ the deck's line (src/bridges/path.ts)
def _slopes(s, z):
    n = len(s)
    m = np.zeros(n)
    if n < 2:
        return m
    d = np.array([(z[k + 1] - z[k]) / max(1e-6, s[k + 1] - s[k]) for k in range(n - 1)])
    if n == 2:
        m[0] = m[1] = d[0]
        return m
    for k in range(1, n - 1):
        if d[k - 1] * d[k] <= 0:
            m[k] = 0
            continue
        h0, h1 = s[k] - s[k - 1], s[k + 1] - s[k]
        w1, w2 = 2 * h1 + h0, h1 + 2 * h0
        m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k])

    def end(h0, h1, d0, d1):
        e = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1)
        if np.sign(e) != np.sign(d0):
            e = 0.0
        elif np.sign(d0) != np.sign(d1) and abs(e) > abs(3 * d0):
            e = 3 * d0
        return e
    m[0] = end(s[1] - s[0], s[2] - s[1], d[0], d[1])
    m[n - 1] = end(s[n - 1] - s[n - 2], s[n - 2] - s[n - 3], d[n - 2], d[n - 3])
    return m


def _hermite(s, z, m, k, t):
    h = s[k + 1] - s[k]
    if h <= 1e-9:
        return z[k]
    u = (t - s[k]) / h
    u2, u3 = u * u, u * u * u
    return (2 * u3 - 3 * u2 + 1) * z[k] + (u3 - 2 * u2 + u) * h * m[k] + (-2 * u3 + 3 * u2) * z[k + 1] + (u3 - u2) * h * m[k + 1]


def _catmull(p0, p1, p2, p3, u):
    def dd(a, b):
        return max(1e-4, math.sqrt(math.hypot(b[0] - a[0], b[1] - a[1])))
    t0 = 0.0
    t1 = t0 + dd(p0, p1)
    t2 = t1 + dd(p1, p2)
    t3 = t2 + dd(p2, p3)
    t = t1 + (t2 - t1) * u
    out = []
    for c in range(2):
        a1 = ((t1 - t) * p0[c] + (t - t0) * p1[c]) / (t1 - t0)
        a2 = ((t2 - t) * p1[c] + (t - t1) * p2[c]) / (t2 - t1)
        a3 = ((t3 - t) * p2[c] + (t - t2) * p3[c]) / (t3 - t2)
        b1 = ((t2 - t) * a1 + (t - t0) * a2) / (t2 - t0)
        b2 = ((t3 - t) * a2 + (t - t1) * a3) / (t3 - t1)
        out.append(((t2 - t) * b1 + (t - t1) * b2) / (t2 - t1))
    return out


def stations(nodes: list[dict], smooth: bool = True, step: float = STEP) -> dict:
    P = [(float(n["x"]), float(n["y"])) for n in nodes]
    N = len(P)
    xs, ys, seg, node_st = [], [], [], []
    for k in range(N - 1):
        node_st.append(len(xs))
        a, b = P[k], P[k + 1]
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        m = max(1, math.ceil(L / step))
        p0 = P[k - 1] if k > 0 else (2 * a[0] - b[0], 2 * a[1] - b[1])
        p3 = P[k + 2] if k + 2 < N else (2 * b[0] - a[0], 2 * b[1] - a[1])
        for j in range(m):
            if smooth and N > 2:
                q = _catmull(p0, a, b, p3, j / m)
            else:
                q = (a[0] + (b[0] - a[0]) * (j / m), a[1] + (b[1] - a[1]) * (j / m))
            xs.append(q[0]); ys.append(q[1]); seg.append(k)
    node_st.append(len(xs))
    xs.append(P[-1][0]); ys.append(P[-1][1]); seg.append(N - 2)
    x, y = np.array(xs), np.array(ys)
    s = np.concatenate([[0.0], np.cumsum(np.hypot(np.diff(x), np.diff(y)))])
    sn = [s[i] for i in node_st]
    zn = [float(n["z"]) for n in nodes]
    mz = _slopes(sn, zn)
    z = np.array([_hermite(sn, zn, mz, min(seg[i], N - 2), s[i]) for i in range(len(x))])
    return {"x": x, "y": y, "z": z, "s": s}


def _on(b: dict, x: float, y: float, tx: float, ty: float) -> float | None:
    """the deck's height under (x, y) where a way going (tx, ty) runs along it there; None where it does not (beyond
    its half width and REACH, past its ends, or crossing it)"""
    t = b["t"]
    line = b["line"]
    d = line.project(shapely.Point(x, y))
    q = line.interpolate(d)
    i = int(np.clip(np.searchsorted(t["s"], d) - 1, 0, len(t["s"]) - 2))
    ux, uy = t["x"][i + 1] - t["x"][i], t["y"][i + 1] - t["y"][i]
    ul = math.hypot(ux, uy) or 1.0
    ux, uy = ux / ul, uy / ul
    dx, dy = x - q.x, y - q.y
    # (past an end: the point's offset along the deck beyond it)
    if abs(dx * ux + dy * uy) > 0.25:
        return None
    if math.hypot(dx, dy) > b["hw"] + REACH:
        return None
    if abs(ux * tx + uy * ty) < math.cos(math.radians(ALONG_DEG)):
        return None
    f = (d - t["s"][i]) / max(1e-9, t["s"][i + 1] - t["s"][i])
    return float(t["z"][i] + (t["z"][i + 1] - t["z"][i]) * f)


def mark(ways: list, stats) -> int:
    """After the elevation solve (the ways have their dcoords): each way a drawn bridge carries gets w["bpath"] (the
    bridge) and points put in every STEP metres where it is on the bridge, so it leaves the ground where the bridge
    does. Returns how many ways."""
    bs = drawn()
    if not bs:
        return 0
    tree = shapely.STRtree([b["line"].buffer(b["hw"] + REACH + 1) for b in bs])
    lines = [LineString(w["dcoords"]) if len(w.get("dcoords", [])) >= 2 else None for w in ways]
    carried = 0
    for k, w in enumerate(ways):
        if lines[k] is None or w.get("viaduct") or w.get("fly"):
            continue
        hits = tree.query(lines[k], predicate="intersects")
        if not len(hits):
            continue
        for bi in hits:
            b = bs[int(bi)]
            cs, ids = list(w["dcoords"]), list(w["dids"])
            # densify where it may be on the bridge
            zone = b["line"].buffer(b["hw"] + REACH + 1)
            out_c, out_i = [cs[0]], [ids[0]]
            for i in range(1, len(cs)):
                a, c = cs[i - 1], cs[i]
                seg = LineString([a, c])
                if seg.intersects(zone):
                    L = seg.length
                    n = int(L // STEP)
                    for q in range(1, n + 1):
                        f = q / (n + 1)
                        out_c.append((a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f))
                        _next[0] -= 1
                        out_i.append(_next[0])
                out_c.append(c); out_i.append(ids[i])
            # how much of it lies on the bridge, running with it
            zs = _heights(b, out_c)
            on_len = 0.0
            for i in range(1, len(out_c)):
                if zs[i] is not None and zs[i - 1] is not None:
                    on_len += math.hypot(out_c[i][0] - out_c[i - 1][0], out_c[i][1] - out_c[i - 1][1])
            if on_len < min(CARRY_MIN, 0.5 * b["line"].length):
                continue
            w["dcoords"], w["dids"] = out_c, out_i
            w["ds"] = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(np.asarray(out_c, np.float64), axis=0).T))])
            w["bpath"] = b["id"]
            carried += 1
            print(f"  bridge {b['id']} ({b['def'].get('name', 'Bridge')}) carries way {w['id']} for {on_len:.0f} m", file=sys.stderr)
            break
    stats["bridge_paths"] = len(bs)
    stats["bridge_path_ways"] = carried
    return carried


def _heights(b: dict, cs) -> list:
    out = []
    n = len(cs)
    for i, (x, y) in enumerate(cs):
        a, c = cs[max(0, i - 1)], cs[min(n - 1, i + 1)]
        tx, ty = c[0] - a[0], c[1] - a[1]
        tl = math.hypot(tx, ty) or 1.0
        out.append(_on(b, x, y, tx / tl, ty / tl))
    return out


def heights(bid: str, cs) -> tuple[np.ndarray, np.ndarray]:
    """the deck's height at each point of a way the bridge carries, and whether it is on the bridge there"""
    b = next((b for b in drawn() if b["id"] == bid), None)
    if b is None:
        return np.zeros(len(cs)), np.zeros(len(cs), bool)
    zs = _heights(b, cs)
    on = np.array([z is not None for z in zs])
    return np.array([z if z is not None else 0.0 for z in zs]), on


def fill_of(bid: str, cs, es) -> np.ndarray:
    """per point: on fill between retaining walls (the bridge's node before it has a wall, or an older record's fill),
    as the game builds it, for the deck record's kind"""
    b = next((b for b in drawn() if b["id"] == bid), None)
    if b is None:
        return np.zeros(len(cs), bool)
    nodes = b["def"]["nodes"]
    sn = [float(b["line"].project(shapely.Point(n["x"], n["y"]))) for n in nodes]
    out = []
    for (x, y), e in zip(cs, es):
        d = b["line"].project(shapely.Point(x, y))
        k = max(0, min(len(nodes) - 2, int(np.searchsorted(sn, d, side="right")) - 1))
        out.append(bool(nodes[k].get("wall") or nodes[k].get("fill")))
    return np.array(out)
