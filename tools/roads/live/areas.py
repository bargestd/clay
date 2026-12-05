"""What the edits on the page change from what the live packs hold, and where.

The live packs hold the edits ways-baked.json lists (the roads stage writes it from the edits it ran with; the bake
swaps it in with the packs). The edits on the page that differ from those, either way round (a new or changed edit,
or one taken away, which puts its road back as the city has it), are the changed set, as the bake decides it
(tools/vite.world.ts): road stretches by their edit without id and note, nodes, signals and hand-set surfaces row by
row, the bridges drawn in the editor by their stable JSON. Lane counts set by hand are not in ways-baked.json: each one
counts as changed (the compare with the live chunks then drops what is the same).

Each changed row has an area: the boxes of what it moves (the stretch of its road, a node's old and new places with
the vertices on either side of it on every road through it, a signal's junction, a bridge's nodes).
"""
from __future__ import annotations

import json

import numpy as np

NEW_NODE = 8_000_000_000_000_000      # the editor's new nodes (src/roads/types.ts NEW_NODE)
SIGNAL_REACH = 60.0                   # m round a signal's node: its junction (nodes within 45 m are one)


def stable(v) -> str:
    """JSON with its keys in order, None left out of objects (src/editor/bake.ts stable)"""
    if isinstance(v, list):
        return "[" + ",".join(stable(x) for x in v) + "]"
    if isinstance(v, dict):
        return "{" + ",".join(f"{json.dumps(k, ensure_ascii=False)}:{stable(v[k])}" for k in sorted(v) if v[k] is not None) + "}"
    return json.dumps(v, ensure_ascii=False)


def stable_kept(v) -> str:
    """as bridgepaths._stable writes ways-baked.json's bridges (nulls kept)"""
    if isinstance(v, list):
        return "[" + ",".join(stable_kept(x) for x in v) + "]"
    if isinstance(v, dict):
        return "{" + ",".join(f"{json.dumps(k, ensure_ascii=False)}:{stable_kept(v[k])}" for k in sorted(v)) + "}"
    return json.dumps(v, ensure_ascii=False)


def ed_key(r: dict) -> str:
    """a road edit as the roads stage reads it (everything but its id and note)"""
    return stable({k: v for k, v in r.items() if k not in ("id", "note")})


def drawn_bridges(bridges: list | None) -> dict[str, str]:
    """the bridges drawn in the editor whose roads the stage lifts, by id: their stable JSON (bridgepaths.drawn)"""
    out = {}
    for b in bridges or []:
        if b.get("hidden") or str(b.get("id", "")).startswith("city-") or len(b.get("nodes", [])) < 2:
            continue
        out[str(b["id"])] = stable_kept(b)
    return out


def changed(city: dict, bridges: list | None, baked: dict) -> list[tuple[str, dict]]:
    """the rows that differ from what the live packs hold: (kind, row)"""
    out: list[tuple[str, dict]] = []

    def rows_diff(kind: str, now: list, was: list, key=stable):
        a, b = {}, {}
        for r in now:
            a.setdefault(key(r), r)
        for r in was:
            b.setdefault(key(r), r)
        out.extend((kind, r) for k, r in a.items() if k not in b)
        out.extend((kind, r) for k, r in b.items() if k not in a)

    rows_diff("road", [r for r in city.get("roads", []) if isinstance(r, dict) and "way" in r],
              [r for r in baked.get("roads", []) if isinstance(r, dict) and "way" in r], ed_key)
    rows_diff("node", [r for r in city.get("nodes", []) if isinstance(r, dict) and "id" in r],
              [r for r in baked.get("nodes", []) if isinstance(r, dict) and "id" in r])
    rows_diff("signal", [r for r in city.get("signals", []) if isinstance(r, dict) and "node" in r],
              [r for r in baked.get("signals", []) if isinstance(r, dict) and "node" in r])
    rows_diff("surface", [{"way": int(r["way"]), "surface": r.get("surface")} for r in city.get("surfaces", [])
                          if isinstance(r, dict) and "way" in r],
              [{"way": int(w), "surface": s} for w, s in baked.get("baked", [])])
    out.extend(("lanes", r) for r in city.get("lanes", []) if isinstance(r, dict) and "way" in r)
    now, was = drawn_bridges(bridges), baked.get("bridges", {}) or {}
    for k in set(now) | set(was):
        if now.get(k) != was.get(k):
            for s in (now.get(k), was.get(k)):
                if s:
                    out.append(("bridge", json.loads(s)))
    return out


class Places:
    """where the city's roads and nodes are (OSM as the stage reads it), for the areas: arrays sorted by node id"""

    def __init__(self, osm: dict):
        roads = osm["roads"]
        self.way_at = {int(r[0]): i for i, r in enumerate(roads)}
        self.wid = np.array([int(r[0]) for r in roads], np.int64)
        self.xy = [np.asarray(r[2], np.float64) for r in roads]
        ids, wi, vi = [], [], []
        for i, r in enumerate(roads):
            n = len(r[3])
            ids.append(np.asarray(r[3], np.int64))
            wi.append(np.full(n, i, np.int32))
            vi.append(np.arange(n, dtype=np.int32))
        ids, wi, vi = np.concatenate(ids), np.concatenate(wi), np.concatenate(vi)
        o = np.argsort(ids, kind="stable")
        self.nid, self.nw, self.nv = ids[o], wi[o], vi[o]
        pts = osm["points"]
        self.pid = np.array([int(p[0]) for p in pts], np.int64)
        self.pxy = np.array([(p[2], p[3]) for p in pts], np.float64).reshape(-1, 2)
        o = np.argsort(self.pid, kind="stable")
        self.pid, self.pxy = self.pid[o], self.pxy[o]

    def node(self, nid: int, around: bool = True) -> list[tuple[float, float]]:
        """a node's places on every road through it (and the vertices either side of it), or as a point"""
        out = []
        a, b = np.searchsorted(self.nid, nid, "left"), np.searchsorted(self.nid, nid, "right")
        for k in range(a, b):
            xy, v = self.xy[self.nw[k]], int(self.nv[k])
            for j in (range(max(0, v - 1), min(len(xy), v + 2)) if around else (v,)):
                out.append((float(xy[j, 0]), float(xy[j, 1])))
        if not out:
            k = np.searchsorted(self.pid, nid)
            if k < len(self.pid) and self.pid[k] == nid:
                out.append((float(self.pxy[k, 0]), float(self.pxy[k, 1])))
        return out

    def ways_of(self, nid: int) -> set[int]:
        """the roads a node is on"""
        a, b = np.searchsorted(self.nid, nid, "left"), np.searchsorted(self.nid, nid, "right")
        return {int(self.wid[self.nw[k]]) for k in range(a, b)}

    def stretch(self, wid: int, t0: float = 0.0, t1: float = 1.0) -> list[tuple[float, float]]:
        """the vertices of a road's stretch t0..t1 (fractions of its length), with its ends"""
        i = self.way_at.get(int(wid))
        if i is None:
            return []
        xy = self.xy[i]
        if len(xy) < 2:
            return [tuple(map(float, p)) for p in xy]
        s = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(xy, axis=0).T))])
        L = s[-1] or 1.0
        t0, t1 = sorted((max(0.0, min(1.0, t0)), max(0.0, min(1.0, t1))))
        ends = [np.array([np.interp(t * L, s, xy[:, 0]), np.interp(t * L, s, xy[:, 1])]) for t in (t0, t1)]
        mid = xy[(s > t0 * L) & (s < t1 * L)]
        return [tuple(map(float, p)) for p in [ends[0], *mid, ends[1]]]


def area(kind: str, r: dict, P: Places) -> list[tuple[float, float]]:
    """the points a changed row moves (their box, widened by the preview's reach, is its area)"""
    pts: list[tuple[float, float]] = []
    if kind == "road":
        pts += P.stretch(r["way"], float(r.get("t0", 0.0)), float(r.get("t1", 1.0)))
        for n in ("n0", "n1"):
            if isinstance(r.get(n), (int, float)):
                pts += P.node(int(r[n]), around=False)
        if (r.get("n0") is not None or r.get("n1") is not None) and not pts:
            pts += P.stretch(r["way"])
        pts += [(float(x), float(y)) for x, y in (r.get("line") or [])]
        pts += [(float(s["x"]), float(s["y"])) for s in (r.get("stops") or []) + (r.get("bumps") or []) if "x" in s]
    elif kind == "node":
        if "x" in r and "y" in r:
            pts.append((float(r["x"]), float(r["y"])))
        for k in ("id", "after", "to"):
            if isinstance(r.get(k), (int, float)):
                pts += P.node(int(r[k]))
    elif kind == "signal":
        pts += P.node(int(r["node"]), around=False)
    elif kind in ("surface", "lanes"):
        pts += P.stretch(r["way"])
    elif kind == "bridge":
        pts += [(float(n["x"]), float(n["y"])) for n in r.get("nodes", []) if "x" in n]
    return pts


def edited_ways(kind: str, r: dict, P: Places) -> set[int]:
    """the roads a changed row changes (whose training pairs it may change)"""
    out: set[int] = set()
    if isinstance(r.get("way"), (int, float)) and kind in ("road", "surface", "lanes", "node"):
        out.add(int(r["way"]))
    if kind == "node":
        for k in ("id", "after", "to"):
            if isinstance(r.get(k), (int, float)):
                out |= P.ways_of(int(r[k]))
    return out
