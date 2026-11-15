"""Cuttings: roads dug through higher ground, and the grading that puts them there (public/data/v1/grade.bin).

Where a roundabout bridges a through road in Accra (Dimples on the N1, the Legon roundabout on the N4, Ako Adjei on Ring
Road) the roundabout, its slip roads and the land round them are the ground as it was, at one level, and only the
through road was dug down, between vertical retaining walls whose tops are at that level (Kobina, 11 and 12 Oct 2026;
Street View and the satellite, looked at only). The 30 m heightmap has at best a smeared dip there. So each site is laid
out here and the terrain takes a grading with two surfaces and the line between them:

- `hi`, the ground as it was: level with the roundabout round it, and along the through road at the level of the
  service roads (the roundabout's for `flat` metres, from there down to the through road by `merge`), blended back into
  the heightmap to the sides;
- `lo`, the floor of the cutting: the through road's own profile, CLEAR under the roundabout;
- `sd`, the signed distance (negative inside) to the edge of the cutting, a line EDGE behind the wall faces.

The ground is `lo` inside that line and `hi` outside it: a vertical step, which the runtime's terrain draws as a wall by
moving its vertices onto the line (src/render/terrain.ts) and everything else stands on through
TerrainSampler.heightAt. The walls themselves, the bridges, the parapets and the islands are modelled
(blender/landmarks/cut_*.py) from the site files written here (blender/sites/cut-<id>.json).

Before that, `place` lays the site's roads out in plan: the two carriageways of the through road parallel either side
of a smoothed centre line with the real median between them, the service roads a barrier's width behind the walls, the
ring at its real width. The ring then lies on the ground like any road; where it crosses the cutting its surface is a
deck polygon at the level of `hi` (roads.py, pack kind 3), and the footways OSM draws beside those bridges are left out
(they are the bridges' own walkways).

Heights here use the runtime's own Catmull-Rom on the detail heightmap, so the floor comes out flat in the game.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring

from .frame import DETAIL

ROOT = Path(__file__).resolve().parents[2]
RES = 7.8125             # the runtime's finest terrain mesh (MESH_STEP)
DTM_RES = 31.25
CLEAR = 6.6              # road surface of the ring above the road below: a 1.1 m slab and 5.5 m of headroom
WALL = 1.5               # wall face beyond the edge of the carriageway below (the drain and verge at its foot)
SLIP = 1.3               # a service road's edge beyond the wall face (the barrier on the wall, and a strip)
EDGE = 0.5               # the terrain's own face stands this far behind the wall face (the modelled wall covers it)
BAND = (0.4, 0.75)       # nothing is draped from this far in front of a wall face to this far behind it
SIDE = 18.0              # ground held at the service level this far behind the walls (service road, walkway)
BLEND = 110.0            # ... and from there back to the heightmap over this
PLATEAU = (45.0, 130.0)  # level with the ring to this far outside it, back to the heightmap over this
RUN_OUT = 80.0           # the walls are down to nothing this far short of a site's `merge`
END_FADE = 25.0          # the floor comes up onto the land over this many metres at the trench's two ends
PAD_BLEND = 45.0         # a site's level pads go back to the land as it is over this
LINK_CLASSES = {5, 6, 7, 8, 9}

# The sites, by hand (one after the other, each checked against Street View). `ring`: the roundabout's name in OSM.
# `at`: about where it is (rings elsewhere share names). `under`: the through road's two carriageways (OSM ways),
# `under_lanes` their running lanes and `under_shoulder` the paved shoulder beside them (m); `slips`: service roads to
# add to the ones found beside the walls, `slip_lanes` their lanes; `slip`: metres from a wall's face to the service
# road's edge (default SLIP);
# `drop`: ways left out; `median`: metres between the carriageways below; `ring_lanes` or `ring_width`;
# `centre_ring`: the ring is moved sideways onto the through road's centre line (OSM drew it a few metres off); `merge`:
# metres from the ring's middle at which the through road is back on the ground, and `flat`: metres the ground beside
# it stays at the ring's level, each as (before, after) along `under[0]`'s direction of travel or one number for both.
# `pads`: boxes (x0, y0, x1, y1) beside the site held at the ring's level, blending out over PAD_BLEND; `clear`: boxes the
# roads stage puts no furniture or drains in (a modelled forecourt has its own).
# Two kinds: an underpass (the default: the through road dips under the ring and comes back up to the land by `merge`)
# and `descend` (the through road runs level through a rise, and the service roads come down to it RUN_OUT short of
# `merge`).
# A site with a `frame` (origin, heading of the through road) is drawn by hand in its own axes (drawn.py), with `lane`
# (m), `wall` (wall face beyond the carriageway's edge, default WALL), `depth` (default CLEAR), `ring_r`, the service
# roads' `slip_width`, `slip_lanes` and `slip_run` (how far out they run along the walls), and a `flyover`.
SITES = {
    # Dimples ("Forever") roundabout over the N1: three running lanes each way and a 7 m paved shoulder (OSM's "5
    # lanes") run level in a cutting 43 m wide between cast concrete walls, the two-lane service roads along the wall
    # tops behind concrete barriers. West of the ring the land stays high as far as Sal Heights and the service roads
    # only come down to the N1 some 650 m out; east they are down by 450 m.
    "dimples": {"ring": "Dimples Roundabout", "at": (683, 574), "under": [512118450, 512177051], "under_lanes": 3,
                "under_shoulder": 7.0, "drop": [612115152, 612115154], "median": 4.9, "ring_lanes": 3,
                "descend": True, "flat": (450.0, 240.0), "merge": (700.0, 500.0)},
    # The Legon roundabout at the University of Ghana's main gate: the N4 dips under it between panelled walls 34 m
    # apart; the ring has a round hole in its middle over the road; one-way service roads run along the wall tops
    # behind concrete parapets (`under[0]` runs north).
    "legon": {"ring": "J.J. Rawlings Avenue", "at": (4421, 4497), "under": [172274075, 525432319], "median": 5.0,
              "ring_width": 9.0, "centre_ring": True, "slip": 2.0, "drop": [614599366, 614599367], "merge": (230.0, 230.0),
              # the main gate and its forecourt west of the ring (blender/landmarks/ug_main_gate.py) stand on one level,
              # and the model has the forecourt's own paving, drains and lamps
              "pads": [(4280.0, 4458.0, 4400.0, 4532.0)], "clear": [(4283.0, 4462.0, 4396.0, 4530.0)]},
    # Ako Adjei (Kanda): three levels. Ring Road (three lanes each way, a 3 m planted median) dips under the
    # roundabout between cast walls 24.6 m apart, from the pedestrian crossings 155 m north-west and 318 m south-east;
    # the roundabout is on the ground, carried over the cutting on two lids with an open pit 21.6 m long between them
    # (Kobina, 12 Oct: "this should not be covered so we can see through to the 1st tier"), railed all round;
    # Independence Avenue flies over the pit and the ring on four spans of about 14 m (two lanes each way, 19.6 m
    # overall), then on solid walled ramps ("apart from the underpass the bottom of the 3rd tier is all covered")
    # down to noses 200 m out, its slip roads beside the ramps' walls. Drawn by
    # hand in its own axes (drawn.py; `under[0]` runs south-east): OSM's lines are 2 to 3 m off here.
    "ako-adjei": {"ring": "Ako Adjei Interchange", "at": (3290.2, -4192.8), "frame": ((3290.24, -4192.76), 118.5),
                  "under": [25546062, 12219610], "under_lanes": 3, "lane": 3.4, "median": 3.0, "wall": 0.6, "depth": 6.0,
                  # (the heightmap along the road north-west of the ring is the smeared cutting: the land there is
                  # about a metre and a half under the roundabout's)
                  "merge": (155.0, 318.0), "ends": (37.0, None), "ring_r": 21.05, "ring_width": 8.3,
                  "slip": 1.0, "slip_width": (6.4, 5.0), "slip_lanes": (2, 1), "slip_run": (185.0, 322.0),
                  "drop": [1301935314, 1301935317],
                  "flyover": {"spans": {12220086: -1, 12220263: 1},
                              "ramps": {517120238: -1, 12220229: 1, 511721306: 1, 525669428: -1},
                              "links": {11153080: -1, 11658036: 1, 11658655: 1, 11152422: -1},
                              # carriageway centres from the axis, their width; the decks' outer and inner faces;
                              # where the ramps' walls run out; the carriageways' centres at OSM's fork nodes
                              "deck": 5.0, "width": 8.0, "lanes": 2, "face": 9.8, "inner": 0.6, "nose": 200.0,
                              "link": 13.3, "link_width": 5.0,
                              # the deck above the ring at the crest, the length of the crest curve either side, the
                              # sag at the noses; the abutments' faces and the bents (the middle one in the median below)
                              "crest": 7.3, "crest_len": 40.0, "sag": 30.0, "abutment": 28.0, "bents": [-13.6, 0.0, 13.6]},
                  # the pit between the lids (half length along the cutting) and the lids' outer edges (the portals)
                  "model": {"pit": 10.8, "portal": 29.0}},
    # Tantra Hills roundabout over the N6, the Achimota-Ofankor road (Kobina, 29 Oct 2026; Street View Oct 2024): two
    # lanes each way with a paved strip, split by a concrete barrier with twin-arm lights, dip under the ring between
    # plain cast walls about 6 m high with steel railings on their tops; the one-way service roads (OSM's secondary
    # ways) run at the land's level behind them. The ring crosses on two flat slabs, each over two openings with a wall
    # pier in the median, open to the sky between them. The through road leaves the land some 340 m south-east of the
    # ring and is back on it about 300 m north-west, where the land falls away (Spintell Lane runs below the road's
    # wall). OSM maps the cut carriageways as a 444 m tunnel (layer -1) and the ring with no bridge: the site keeps
    # them (`UNDER_IDS`) and its ring starts the cutting (`ring_site`). `under[0]` runs south-east.
    "tantra": {"ring": "Tantra Hills Roundabout", "at": (-2958.0, 3876.0), "under": [804654778, 804654780],
               "under_lanes": 2, "under_shoulder": 1.0, "median": 1.0, "ring_lanes": 2, "merge": (300.0, 340.0)},
}
DROP = {wid for s in SITES.values() for wid in s.get("drop", [])}
# the through roads the sites name: kept even where OSM calls them a tunnel (the cutting is what is under the ring)
UNDER_IDS = {wid for s in SITES.values() for wid in s.get("under", [])}


def ring_site(ways: list, ring: list) -> str | None:
    """the site whose ring this roundabout is (by name, within 150 m of the site's `at`), or None"""
    name = next((ways[k].get("name") for k in ring if ways[k].get("name")), None)
    if not name:
        return None
    rc = np.array([c for k in ring for c in ways[k]["line"].coords])
    cx, cy = float(rc[:, 0].mean()), float(rc[:, 1].mean())
    return next((sid for sid, s in SITES.items() if s.get("ring") == name
                 and ("at" not in s or math.hypot(s["at"][0] - cx, s["at"][1] - cy) < 150.0)), None)
_AXES: dict[str, np.ndarray] = {}        # site id -> the centre line `place` laid its roads out on
_SLIPS: dict[str, list] = {}             # site id -> the service roads found beside its cutting (way ids)
_UNDER: dict[str, list] = {}             # site id -> the ways of the through road that run in its cutting
_TWALL: dict[str, float] = {}            # site id -> metres from the centre line to its wall faces
_next_id = [-2_000_000_000]


def catmull(dtm: np.ndarray, x: np.ndarray, y: np.ndarray) -> np.ndarray:
    """The runtime's bicubic (terrainSampler.ts bicubic) on the north-first detail heightmap, at points."""
    h, w = dtm.shape
    fx = (np.asarray(x, np.float64) - DETAIL[0]) / DTM_RES - 0.5
    fy = (DETAIL[3] - np.asarray(y, np.float64)) / DTM_RES - 0.5
    ix, iy = np.floor(fx), np.floor(fy)
    tx, ty = fx - ix, fy - iy

    def cr(t):
        t2, t3 = t * t, t * t * t
        return [0.5 * (-t3 + 2 * t2 - t), 0.5 * (3 * t3 - 5 * t2 + 2), 0.5 * (-3 * t3 + 4 * t2 + t), 0.5 * (t3 - t2)]
    wx, wy = cr(tx), cr(ty)
    acc = np.zeros_like(fx)
    for b in range(4):
        r = np.clip(iy.astype(np.int64) - 1 + b, 0, h - 1)
        row = np.zeros_like(fx)
        for a in range(4):
            c = np.clip(ix.astype(np.int64) - 1 + a, 0, w - 1)
            row += dtm[r, c] * wx[a]
        acc += row * wy[b]
    return acc


def _smooth(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def _ease(t):
    """0..1 with an even grade through the middle and a rounded fifth at each end (peak slope 1.25, not smoothstep's 1.5)"""
    t = np.clip(t, 0.0, 1.0)
    k = 0.2
    return np.where(t < k, t * t / (2 * k * (1 - k)), np.where(t > 1 - k, 1 - (1 - t) ** 2 / (2 * k * (1 - k)), (t - k / 2) / (1 - k)))


def _sample(line: LineString, step: float):
    """points every `step` along a line: xy (n, 2) and their distance along"""
    n = max(2, int(math.ceil(line.length / step)) + 1)
    s = np.linspace(0.0, line.length, n)
    pts = np.array([line.interpolate(float(v)).coords[0] for v in s])
    return pts, s


def _pair(v, default: float) -> tuple[float, float]:
    """a site value given as one number or as (before, after)"""
    if v is None:
        return default, default
    return (float(v[0]), float(v[1])) if isinstance(v, (tuple, list)) else (float(v), float(v))


def _slug(name: str) -> str:
    return "-".join("".join(ch if ch.isalnum() else " " for ch in name.lower()).split()) or "site"


class Axis:
    """A centre line with stations: points to (metres along, metres to its left) and back. Past its ends it runs on
    straight."""

    def __init__(self, pts):
        p = np.asarray(pts, np.float64)[:, :2]
        keep = np.concatenate([[True], np.hypot(*np.diff(p, axis=0).T) > 1e-6])
        self.p = p[keep]
        d = np.hypot(*np.diff(self.p, axis=0).T)
        self.s = np.concatenate([[0.0], np.cumsum(d)])
        self.t = np.diff(self.p, axis=0) / d[:, None]
        self.len = float(self.s[-1])

    def at(self, s, t=0.0):
        """the point at station s, t metres to the left"""
        s = np.asarray(s, np.float64)
        i = np.clip(np.searchsorted(self.s, s, side="right") - 1, 0, len(self.t) - 1)
        f = s - self.s[i]
        return (self.p[i, 0] + self.t[i, 0] * f - self.t[i, 1] * t, self.p[i, 1] + self.t[i, 1] * f + self.t[i, 0] * t)

    def st(self, x, y):
        """station and signed offset (left of travel positive) of points"""
        x = np.atleast_1d(np.asarray(x, np.float64)); y = np.atleast_1d(np.asarray(y, np.float64))
        bd = np.full(len(x), np.inf); bs = np.zeros(len(x)); bt = np.zeros(len(x))
        last = len(self.t) - 1
        for i in range(len(self.t)):
            ax, ay = self.p[i]; tx, ty = self.t[i]
            u = (x - ax) * tx + (y - ay) * ty
            uc = np.clip(u, -np.inf if i == 0 else 0.0, np.inf if i == last else self.s[i + 1] - self.s[i])
            d = np.hypot(x - (ax + tx * uc), y - (ay + ty * uc))
            m = d < bd
            bd[m] = d[m]; bs[m] = self.s[i] + uc[m]
            bt[m] = (d * np.where((x - ax) * -ty + (y - ay) * tx >= 0, 1.0, -1.0))[m]
        return bs, bt


def midline(a: LineString, b: LineString) -> np.ndarray:
    """the line half way between two carriageways, in a's direction, smoothed over about 120 m"""
    pts, _ = _sample(a, 10.0)
    out = []
    for x, y in pts:
        q = b.interpolate(b.project(Point(x, y)))
        if math.hypot(q.x - x, q.y - y) < 60:
            out.append(((x + q.x) / 2, (y + q.y) / 2))
    m = np.array(out)
    sm = m.copy()
    for i in range(len(m)):
        w = min(6, i, len(m) - 1 - i)
        sm[i] = m[i - w:i + w + 1].mean(axis=0)
    return sm


def _densify(w: dict, step: float) -> None:
    """vertices at most `step` apart on a way's line (new ones get ids of their own)"""
    cs = np.asarray(w["line"].coords, np.float64)[:, :2]
    ids = [int(n) for n in w["ids"]]
    oc, oi = [tuple(cs[0])], [ids[0]]
    for i in range(1, len(cs)):
        n = int(math.hypot(*(cs[i] - cs[i - 1])) // step)
        for q in range(n):
            f = (q + 1) / (n + 1)
            oc.append(tuple(cs[i - 1] + (cs[i] - cs[i - 1]) * f))
            _next_id[0] -= 1
            oi.append(_next_id[0])
        oc.append(tuple(cs[i])); oi.append(ids[i])
    w["line"], w["ids"] = LineString(oc), oi


def _chain(ways: list, by_node: dict, j: int, skip: set, reach: float) -> list:
    """The carriageway way j belongs to, followed out both ways along the same road for about `reach` metres: way by
    way through shared end nodes (the lines themselves no longer meet exactly: carriageways are moved sideways one way
    at a time), as long as exactly one way carries the road on. [(way index, runs forward)] in j's direction."""
    u = ways[j]

    def follows(k):
        w = ways[k]
        return k not in skip and not w["bridge"] and w["cls"] == u["cls"] and w["oneway"] == u["oneway"]

    def heading(k, node, away):
        """direction of way k at its end `node`, pointing away from the node or into it"""
        cs = list(ways[k]["line"].coords)
        a, b = (cs[0], cs[1]) if int(ways[k]["ids"][0]) == node else (cs[-1], cs[-2])
        d = (b[0] - a[0], b[1] - a[1]) if away else (a[0] - b[0], a[1] - b[1])
        n = math.hypot(*d) or 1.0
        return d[0] / n, d[1] / n
    seq = [(j, True)]
    for ahead in (True, False):
        k, fwd, run = j, True, 0.0
        while run < reach:
            w = ways[k]
            node = int(w["ids"][-1] if fwd == ahead else w["ids"][0])
            nxt = [q for q in by_node.get(node, []) if q != k and follows(q) and q not in {a for a, _ in seq}]
            if u["oneway"]:
                # with the traffic: on from a way's end into one that starts there (not back up a slip road that ends
                # at the same node: at Ako Adjei that slip has the road's own name and the road on has another)
                nxt = [q for q in nxt if (int(ways[q]["ids"][0]) == node) == ahead]
            if len(nxt) > 1:
                # a service road leaves here: the road goes on under its own name, or else straight on (a road's name
                # may change at the junction itself: Ring Road Central becomes Ring Road East at Ako Adjei)
                named = [q for q in nxt if ways[q].get("name") and ways[q].get("name") == w.get("name")]
                if len(named) == 1:
                    nxt = named
                else:
                    hx, hy = heading(k, node, False)
                    turn = sorted((-(hx * heading(q, node, True)[0] + hy * heading(q, node, True)[1]), q) for q in nxt)
                    nxt = [turn[0][1]] if turn[1][0] - turn[0][0] > 0.015 else []
            if len(nxt) != 1:
                break
            q = nxt[0]
            qf = (int(ways[q]["ids"][0]) == node) == ahead
            seq.append((q, qf)) if ahead else seq.insert(0, (q, qf))
            k, fwd = q, qf
            run += ways[q]["line"].length
    return seq


def _chain_line(ways: list, seq: list) -> LineString:
    coords = []
    for k, fwd in seq:
        cs = list(ways[k]["line"].coords)
        coords += cs if fwd else cs[::-1]
    return LineString(coords)


def _end_nodes(ways: list) -> dict:
    by_node: dict[int, list] = {}
    for k, w in enumerate(ways):
        for n in (int(w["ids"][0]), int(w["ids"][-1])):
            by_node.setdefault(n, []).append(k)
    return by_node


def _ring_of(ways: list, name: str, at=None):
    ks = [k for k, w in enumerate(ways) if w["roundabout"] and w.get("name") == name
          and (at is None or Point(at).distance(w["line"]) < 150.0)]
    if not ks:
        return None
    rc = np.array([c for k in ks for c in ways[k]["line"].coords])
    cx, cy = float(rc[:, 0].mean()), float(rc[:, 1].mean())
    return ks, cx, cy, float(np.hypot(rc[:, 0] - cx, rc[:, 1] - cy).max())


def place(ways: list) -> None:
    """Lay each site's roads out in plan (before cross-sections, junctions and heights are worked out): see the top."""
    from . import drawn
    by_id = {w["id"]: k for k, w in enumerate(ways)}
    by_node = _end_nodes(ways)
    for sid, site in SITES.items():
        if "frame" in site:
            drawn.place(ways, sid, site, by_id, by_node)
            continue
        ring = _ring_of(ways, site["ring"], site.get("at"))
        seeds = [ways[by_id[i]] for i in site.get("under", []) if i in by_id]
        if ring is None or len(seeds) != 2:
            continue
        ks, cx, cy, rr = ring
        slip_w = float(site.get("slip", SLIP))
        for k in ks:
            if site.get("ring_lanes"):
                ways[k]["lanes"] = site["ring_lanes"]
                ways[k]["width"] = site["ring_lanes"] * 3.5
            if site.get("ring_width"):
                ways[k]["width"] = float(site["ring_width"])
                ways[k]["lanes"] = max(1, int(ways[k]["width"] // 3.4))
        merge = _pair(site.get("merge"), 300.0)
        rnodes = {int(n) for k in ks for n in ways[k]["ids"]}
        # the two carriageways, each followed out along the road past where the cutting ends
        seqs = [_chain(ways, by_node, by_id[w["id"]], set(ks), max(merge) + 200.0) for w in seeds]
        under = [ways[k] for q in seqs for k, _ in q]
        under_ids = {w["id"] for w in under}
        _UNDER[sid] = sorted(w["id"] for w in under if Point(cx, cy).distance(w["line"]) < max(merge) - RUN_OUT)
        if site.get("under_lanes"):                 # one cross-section the whole length of the cutting
            for w in under:
                if w["id"] in _UNDER[sid]:
                    w["lanes"], w["sh"] = site["under_lanes"], float(site.get("under_shoulder", 0.0))
                    w["width"] = w["lanes"] * 3.5 + w["sh"]
        pts = midline(_chain_line(ways, seqs[0]), _chain_line(ways, seqs[1]))
        _AXES[sid] = pts
        ax = Axis(pts)
        moved: dict[int, tuple] = {}
        if site.get("centre_ring"):
            sc, tc = ax.st(cx, cy)
            px, py = ax.at(sc, 0.0)
            dx, dy = float(px[0]) - cx, float(py[0]) - cy
            for k in ks:
                cs = [(x + dx, y + dy) for x, y in ways[k]["line"].coords]
                for n, c in zip(ways[k]["ids"], cs):
                    moved[int(n)] = c
                ways[k]["line"] = LineString(cs)
            cx, cy = cx + dx, cy + dy
        s0 = float(ax.st(cx, cy)[0][0])
        median = site.get("median")

        def lay(w, t_of, full_from, short, to_ring=False, chain=False):
            """vertices of w moved sideways onto their place: t_of(s, t) where the way runs between full_from metres
            from the ring's middle and `short` metres short of the site's merge, tapering to where it was mapped over
            70 m either side, and not at all at its ends. `chain`: one of several ways laid end to end (no taper at
            their joints). `to_ring`: all the way in to the ring, whose own nodes stay."""
            _densify(w, 20.0 if to_ring else 40.0)
            cs = np.asarray(w["line"].coords, np.float64)[:, :2]
            s, t = ax.st(cs[:, 0], cs[:, 1])
            a = np.abs(s - s0)
            full_to = np.where(s < s0, merge[0], merge[1]) - short
            sv = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(cs, axis=0).T))])
            ends = np.minimum(sv, sv[-1] - sv)
            if to_ring:
                wgt = (1 - _smooth((a - full_to) / 70.0)) * np.array([0.0 if int(n) in rnodes else 1.0 for n in w["ids"]])
            elif chain:
                wgt = _smooth((a - (full_from - 70.0)) / 70.0) * (1 - _smooth((a - full_to) / 70.0))
            else:
                wgt = _smooth((a - (full_from - 70.0)) / 70.0) * (1 - _smooth((a - full_to) / 70.0)) * _smooth(ends / 70.0)
            tt = np.array([t_of(float(q), float(v)) for q, v in zip(s, t)])
            nx, ny = ax.at(s, 1.0)
            ox, oy = ax.at(s, 0.0)
            out = cs + np.stack([nx - ox, ny - oy], axis=1) * ((tt - t) * wgt)[:, None]
            for n, c0, c1 in zip(w["ids"], cs, out):
                if math.hypot(*(c1 - c0)) > 0.01:
                    moved[int(n)] = (float(c1[0]), float(c1[1]))
            w["line"] = LineString(out)

        t_wall = 0.0
        if median is not None:
            for w in under:
                lay(w, lambda s, t, hw=w["width"] / 2: math.copysign(median / 2 + hw, t), -100.0, 80.0 if site.get("descend") else 20.0, chain=True)
            t_wall = median / 2 + max(w["width"] for w in seeds) + WALL
            _TWALL[sid] = t_wall
        # the service roads: the link roads that run along the cutting for 60 m or more (and any the site lists)
        slips, found = set(site.get("slips", [])), []
        for w in ways if t_wall else []:
            if w["cls"] > 11 or w["id"] in under_ids or w["roundabout"] or w["bridge"] or Point(cx, cy).distance(w["line"]) > max(merge):
                continue
            p, _s = _sample(w["line"], 10.0)
            s, t = ax.st(p[:, 0], p[:, 1])
            along = np.where(s < s0, s0 - s < merge[0], s - s0 < merge[1]) & (np.abs(s - s0) > rr + 30.0)
            beside = (np.abs(t) > t_wall - 2.0) & (np.abs(t) < t_wall + slip_w + w["width"] + 10.0) & along
            if beside.sum() * 10.0 >= 60.0 and beside.sum() >= 0.6 * along.sum():
                found.append((float(np.abs(t[beside]).mean()), w["id"], 1 if t[beside].mean() > 0 else -1, float(s[beside].min()), float(s[beside].max())))
        # the nearest to the wall on each side wins a stretch (a lay-by looping out from a service road is not one)
        taken = []
        for _t, wid, side, a, b in sorted(found):
            if all(sd != side or min(b, b2) - max(a, a2) < 30.0 for sd, a2, b2 in taken):
                slips.add(wid)
                taken.append((side, a, b))
        _SLIPS[sid] = sorted(slips)
        for i in _SLIPS[sid]:
            if i not in by_id or not t_wall:
                continue
            w = ways[by_id[i]]
            for key in ("median_side", "partner", "median_gap"):       # not half of a dual carriageway
                w.pop(key, None)
            if site.get("slip_lanes"):
                w["lanes"] = int(site["slip_lanes"])
                w["width"] = w["lanes"] * 3.4
            t_s = t_wall + slip_w + w["width"] / 2
            if site.get("descend"):
                # beside the cutting a service road runs along the wall, out to where the wall has run out (OSM draws
                # the merge as a long diagonal from further in); where it swings away to the ring it is left as mapped
                lay(w, lambda s, t: math.copysign(t_s, t) if abs(s - s0) > rr + 75.0 or abs(abs(t) - t_s) < 6.0 else t, rr + 75.0, RUN_OUT + 20.0)
            else:
                # an underpass: the service road runs along the wall top from the ring out to where the wall ends
                mid = w["line"].interpolate(0.5, normalized=True)
                side = 1.0 if float(ax.st(mid.x, mid.y)[1][0]) > 0 else -1.0
                lay(w, lambda s, t: side * t_s, 0.0, 10.0, to_ring=True)
        # shared nodes move with them
        if moved:
            box = (cx - max(merge) - 400, cy - max(merge) - 400, cx + max(merge) + 400, cy + max(merge) + 400)
            for w in ways:
                b = w["line"].bounds
                if b[2] < box[0] or b[0] > box[2] or b[3] < box[1] or b[1] > box[3] or not any(int(n) in moved for n in w["ids"]):
                    continue
                w["line"] = LineString([moved.get(int(n), c) for n, c in zip(w["ids"], w["line"].coords)])
        print(f"  cutting {sid}: roads laid out on a {ax.len:.0f} m centre line, {len(moved)} nodes moved, walls {t_wall:.2f} m "
              f"either side, service roads {_SLIPS[sid]}", file=sys.stderr)


def profiles(ways: list) -> None:
    """Cross-sections of the site roads (after roads.py has given every way its own): the carriageways in a cutting run
    kerb to kerb between the walls; a service road has the wall's barrier on its inner side and a kerb, a paved walk, a
    drain and the street lights on its outer one; the ring a walk round its outside."""
    from . import drawn
    by_id = {w["id"]: k for k, w in enumerate(ways)}
    plain = lambda: {"kerb": 1, "sidewalk": 0.0, "drain": 0, "drain_w": 0.0, "shoulder": 0.0}
    for sid, site in SITES.items():
        if sid not in _AXES:
            continue
        drawn.profiles(ways, sid, by_id)
        ax = Axis(_AXES[sid])
        for i in _UNDER.get(sid, []):
            if i in by_id:
                w = ways[by_id[i]]
                w["profile"] = {-1: plain(), 1: plain()}
                w["walled"] = True
        for i in _SLIPS.get(sid, []):
            if i not in by_id:
                continue
            w = ways[by_id[i]]
            mid = w["line"].interpolate(0.5, normalized=True)
            a, b = w["line"].interpolate(max(0.0, w["line"].length / 2 - 2)), w["line"].interpolate(min(w["line"].length, w["line"].length / 2 + 2))
            s, t = ax.st(mid.x, mid.y)
            qx, qy = ax.at(s, 0.0)
            inner = 1 if (b.x - a.x) * (float(qy[0]) - mid.y) - (b.y - a.y) * (float(qx[0]) - mid.x) > 0 else -1     # the side the cutting is on
            w["profile"] = {inner: plain(), -inner: {"kerb": 1, "sidewalk": 2.4, "drain": 2, "drain_w": 0.9, "shoulder": 0.0}}
            w["walled"], w["light_side"] = True, -inner
        ring = _ring_of(ways, site["ring"], site.get("at"))
        if ring:
            for k in ring[0]:
                # one-way round the island on its left (right-hand traffic): the walk is on the right
                ways[k]["profile"] = {1: plain(), -1: {"kerb": 1, "sidewalk": 2.4, "drain": 0, "drain_w": 0.0, "shoulder": 0.0}}


def _tri(d: np.ndarray, qx: np.ndarray, qy: np.ndarray) -> np.ndarray:
    """a patch field at fractional grid positions: linear on the mesh's own triangles (terrainSampler.ts gradeAt)"""
    h, w = d.shape
    i = np.clip(np.floor(qx).astype(np.int64), 0, w - 2); j = np.clip(np.floor(qy).astype(np.int64), 0, h - 2)
    tx, ty = qx - i, qy - j
    tl, tr, bl, br = d[j, i], d[j, i + 1], d[j + 1, i], d[j + 1, i + 1]
    return np.where(tx + ty <= 1, tl + (tr - tl) * tx + (bl - tl) * ty, br + (bl - br) * (1 - tx) + (tr - br) * (1 - ty))


def build(ways: list, rings: list, crossings: dict, ring_z: dict, dtm: np.ndarray) -> dict:
    """`rings`: way indices per roundabout that bridges a road; `crossings[r]`: (way index below, point) where ring r
    crosses it; `ring_z[r]`: the ring's height as the solver left it. Returns the grading patches, each ring's level,
    the dug ground and the bands along the walls as polygons, `split(k)` for the ring's ways, `grade_at` / `high_at`."""
    patches, info, ring_out, areas, bands, kerb_bands, sites_out = [], [], {}, [], [], [], []
    trench_of: dict[int, Polygon] = {}       # ring way index -> the cutting it bridges (out to the band's far edge)
    by_node = _end_nodes(ways)
    for r, ring in enumerate(rings):
        cr = crossings.get(r, [])
        if not cr:
            continue
        ring_set = set(ring)
        rc = np.array([c for k in ring for c in ways[k]["line"].coords])
        cx, cy = float(rc[:, 0].mean()), float(rc[:, 1].mean())
        rr = float(np.hypot(rc[:, 0] - cx, rc[:, 1] - cy).max())
        name = next((ways[k].get("name") for k in ring if ways[k].get("name")), "?")
        sid, site = next(((a, b) for a, b in SITES.items() if b.get("ring") == name
                          and ("at" not in b or math.hypot(b["at"][0] - cx, b["at"][1] - cy) < 150.0)), (_slug(name), {}))
        if "frame" in site:                         # a drawn site: its own origin, not the middle of the ring's vertices
            cx, cy = float(site["frame"][0][0]), float(site["frame"][0][1])
            rr = float(np.hypot(rc[:, 0] - cx, rc[:, 1] - cy).max())
        merge, flat = _pair(site.get("merge"), 300.0), _pair(site.get("flat"), rr + (12.0 if "frame" in site else 40.0))
        ext = max(merge) + 160.0

        # ---- the through road: every carriageway that passes under the ring, followed out along the same road
        chains, used = [], set()
        for j in sorted({j for j, _ in cr}):
            if j in used:
                continue
            seq = _chain(ways, by_node, j, ring_set, ext + 200.0)
            line = _chain_line(ways, seq)
            sc = line.project(Point(cx, cy))
            cut = substring(line, max(0.0, sc - ext), min(line.length, sc + ext))
            if cut.geom_type == "LineString" and cut.length > 20:
                chains.append((cut, ways[j]["width"] / 2))
                used |= {k for k, _ in seq}
        if not chains:
            continue
        # ---- the centre line stations are measured on
        if sid in _AXES:
            ax = Axis(_AXES[sid])
        elif len(chains) >= 2:
            ax = Axis(midline(chains[0][0], chains[1][0]))
        else:
            ax = Axis(np.asarray(chains[0][0].coords))
        s0 = float(ax.st(cx, cy)[0][0])
        # the ring's level: the land round it as it was, from a circle 45 m outside it, away from the road dug through
        # (the heightmap under the ring itself is the smeared cutting on two sides)
        cpts = np.concatenate([_sample(c[0], 10.0)[0] for c in chains])
        ang = np.linspace(0, 2 * math.pi, 72, endpoint=False)
        qx, qy = cx + (rr + 45.0) * np.cos(ang), cy + (rr + 45.0) * np.sin(ang)
        far = np.array([np.min(np.hypot(cpts[:, 0] - a, cpts[:, 1] - b)) > 55.0 for a, b in zip(qx, qy)])
        zr = float(np.median(catmull(dtm, qx[far], qy[far]))) + 0.2 if far.sum() >= 8 else float(ring_z.get(r, 0.0))
        zr = float(site.get("level", zr))
        ring_out[r] = zr

        # ---- profiles along the centre line: the land (smoothed), the service level g, the floor f
        st = np.arange(s0 - ext, s0 + ext + 1.0, 10.0)
        nat = catmull(dtm, *ax.at(st))
        k8 = 8                                                 # +-80 m moving average, ends held
        pad = np.concatenate([np.full(k8, nat[0]), nat, np.full(k8, nat[-1])])
        zs = np.convolve(pad, np.ones(2 * k8 + 1) / (2 * k8 + 1), mode="valid")
        a_st = np.abs(st - s0)
        m_st, fl_st = np.where(st < s0, merge[0], merge[1]), np.where(st < s0, flat[0], flat[1])
        floor0 = zr - float(site.get("depth", CLEAR))
        # the floor: level under the ring, from there an even grade to the ground's own height at `merge` (and the land
        # as it is beyond that); the service level: the ring's for `flat`, down to the floor where the walls run out
        z_end = np.where(st < s0, np.interp(s0 - merge[0], st, zs), np.interp(s0 + merge[1], st, zs))
        if site.get("ends"):                        # the ground's level where the cutting ends, by hand (None: as above)
            e0, e1 = site["ends"]
            z_end = np.where(st < s0, z_end if e0 is None else e0, z_end if e1 is None else e1)
        zf = floor0 + (z_end - floor0) * _ease((a_st - (rr + 12.0)) / np.maximum(1.0, m_st - (rr + 12.0)))
        if site.get("descend"):
            zg = zf + (zr - zf) * (1 - _smooth((a_st - fl_st) / np.maximum(1.0, m_st - RUN_OUT - fl_st)))
        else:
            # an underpass: the ground beside it goes evenly from the ring's level to the land's own at `merge` (the
            # heightmap in between is the smeared dip), and the road comes up to it
            zg = zr + (z_end - zr) * (_ease if "frame" in site else _smooth)((a_st - fl_st) / np.maximum(1.0, m_st - fl_st))
        zf = np.minimum(zf, zg)
        run_out = _smooth((a_st - m_st) / 90.0)
        zf, zg = zf + (zs - zf) * run_out, zg + (zs - zg) * run_out

        # ---- the walls: beyond the carriageways' outer edges, per station, smoothed
        tl, tr_ = np.full(len(st), np.nan), np.full(len(st), np.nan)
        for cut, hw in chains:
            p, _s = _sample(cut, 5.0)
            cs_, ct_ = ax.st(p[:, 0], p[:, 1])
            b = np.clip(np.round((cs_ - st[0]) / 10.0).astype(int), 0, len(st) - 1)
            for q, t in zip(b, ct_):
                tl[q] = np.nanmax([tl[q], t + hw]); tr_[q] = np.nanmin([tr_[q], t - hw])
        ok = ~np.isnan(tl)
        if ok.sum() < 4:
            continue
        tl = np.interp(st, st[ok], tl[ok]) + WALL; tr_ = np.interp(st, st[ok], tr_[ok]) - WALL
        pad3 = lambda v: np.convolve(np.concatenate([np.full(3, v[0]), v, np.full(3, v[-1])]), np.ones(7) / 7, mode="valid")
        tl, tr_ = pad3(tl), pad3(tr_)
        if sid in _TWALL:                           # a laid-out site: straight walls, where its roads were placed by
            tl, tr_ = np.full(len(st), _TWALL[sid]), np.full(len(st), -_TWALL[sid])
        deep = np.flatnonzero((zg - zf > 0.02) & (a_st < m_st + 5))
        if not len(deep):
            continue
        sa, sb = float(st[deep[0]]) - 15.0, float(st[deep[-1]]) + 15.0
        ss = np.arange(sa, sb + 0.1, 5.0)
        wl, wr = np.interp(ss, st, tl), np.interp(ss, st, tr_)

        def corridor(off: float, s_from=sa, s_to=sb) -> Polygon:
            m = (ss >= s_from - 1e-6) & (ss <= s_to + 1e-6)
            lx, ly = ax.at(ss[m], wl[m] + off); rx, ry = ax.at(ss[m], wr[m] - off)
            return Polygon(list(zip(lx, ly)) + list(zip(rx[::-1], ry[::-1])))

        edge = corridor(EDGE)                                    # where the ground steps down
        outer = corridor(BAND[1])
        # the bands along the two walls, where the wall is more than a kerb high (not across the road at the ends)
        tall = np.flatnonzero(np.interp(ss, st, zg - zf) > 0.3)
        if len(tall):
            s1, s2 = float(ss[tall[0]]), float(ss[tall[-1]])
            for sgn, wv in ((1, wl), (-1, wr)):
                m = (ss >= s1) & (ss <= s2)
                for dst, (o0, o1) in ((bands, (-BAND[0], BAND[1])), (kerb_bands, (-BAND[0] - 0.6, BAND[1] + 0.6))):
                    ax0, ay0 = ax.at(ss[m], wv[m] + sgn * o0); ax1, ay1 = ax.at(ss[m], wv[m] + sgn * o1)
                    dst.append(Polygon(list(zip(ax0, ay0)) + list(zip(ax1[::-1], ay1[::-1]))).buffer(0))
        areas.append(edge)
        for k in ring:
            trench_of[k] = outer

        # ---- the patch: every mesh vertex within reach of the site
        reach = max(abs(tl).max(), abs(tr_).max()) + SIDE + BLEND + 30.0
        ex, ey = ax.at(np.array([s0 - merge[0] - 110.0, s0 + merge[1] + 110.0, s0 - merge[0] - 110.0, s0 + merge[1] + 110.0]),
                       np.array([reach, reach, -reach, -reach]))
        pr = rr + PLATEAU[0] + PLATEAU[1] + 20.0
        xs_all = np.concatenate([ex, [cx - pr, cx + pr]]); ys_all = np.concatenate([ey, [cy - pr, cy + pr]])
        for x0, y0, x1, y1 in site.get("pads", []):
            xs_all = np.concatenate([xs_all, [x0 - PAD_BLEND - 20.0, x1 + PAD_BLEND + 20.0]])
            ys_all = np.concatenate([ys_all, [y0 - PAD_BLEND - 20.0, y1 + PAD_BLEND + 20.0]])
        i0 = int(math.floor((xs_all.min() - DETAIL[0]) / RES)); i1 = int(math.ceil((xs_all.max() - DETAIL[0]) / RES))
        j0 = int(math.floor((DETAIL[3] - ys_all.max()) / RES)); j1 = int(math.ceil((DETAIL[3] - ys_all.min()) / RES))
        wN, hN = i1 - i0 + 1, j1 - j0 + 1
        gi, gj = np.meshgrid(np.arange(wN), np.arange(hN))
        px = (DETAIL[0] + (i0 + gi) * RES).ravel(); py = (DETAIL[3] - (j0 + gj) * RES).ravel()
        base = catmull(dtm, px, py)
        ps, pt = ax.st(px, py)
        pa = np.abs(ps - s0)
        g_at, f_at = np.interp(ps, st, zg), np.interp(ps, st, zf)
        t_out = np.where(pt >= 0, pt - np.interp(ps, st, tl), np.interp(ps, st, tr_) - pt)     # metres behind the wall
        wc = (1 - _smooth((t_out - SIDE) / BLEND)) * (1 - _smooth((pa - (np.where(ps < s0, merge[0], merge[1]) + 20.0)) / 90.0))
        hi = base + wc * (g_at - base)
        wp = 1 - _smooth((np.hypot(px - cx, py - cy) - (rr + PLATEAU[0])) / PLATEAU[1])
        for x0, y0, x1, y1 in site.get("pads", []):
            out_d = np.hypot(np.maximum(0.0, np.maximum(x0 - px, px - x1)), np.maximum(0.0, np.maximum(y0 - py, py - y1)))
            wp = np.maximum(wp, 1 - _smooth(out_d / PAD_BLEND))
        hi = hi + wp * (zr - hi)
        d_hi = hi - base
        border = np.minimum(np.minimum(gi, wN - 1 - gi), np.minimum(gj, hN - 1 - gj)).ravel()
        d_hi = np.clip(d_hi * _smooth(border / 4.0), -12.0, 14.0)
        hi = base + d_hi
        pts = shapely.points(px, py)
        sd = shapely.distance(edge.exterior, pts) * np.where(shapely.contains(edge, pts), -1.0, 1.0)
        # (the floor meets the ground beside it where the edge closes across the road at the trench's ends, over its last
        # END_FADE metres: the floor follows the road and the land fades to the heightmap, which left a step across every
        # lane there; Kobina, 8 Nov 2026, at Ako Adjei's north-west end, 25 cm: "nasty formation", "they even cause the
        # vehicles to jump like steep ramps")
        end_in = np.clip(np.minimum(ps - sa, sb - ps), 0.0, None)
        lo = np.where(sd < 3 * RES, hi + (np.minimum(f_at, hi) - hi) * _smooth(end_in / END_FADE), hi)
        d_lo = np.clip(lo - base, -20.0, 14.0)
        cm = lambda v: np.round(v * 100).astype(np.int64).reshape(hN, wN)
        patches.append({"i0": i0, "j0": j0, "w": wN, "h": hN, "hi": cm(d_hi), "lo": cm(d_lo), "sd": cm(np.clip(sd, -60.0, 60.0))})
        depth = float(np.interp(s0, st, zg - zf))
        # the ground at the anchor as the runtime has it (the datum the model is placed on)
        aq = (np.array([(cx - DETAIL[0]) / RES - i0]), np.array([(DETAIL[3] - cy) / RES - j0]))
        pch = patches[-1]
        datum = float(catmull(dtm, np.array([cx]), np.array([cy]))[0]) + float(_tri(pch["lo" if _tri(pch["sd"], *aq)[0] < 0 else "hi"], *aq)[0]) / 100.0
        info.append({"id": sid, "name": name, "x": cx, "y": cy, "ring_z": zr, "floor": float(np.interp(s0, st, zf)), "depth": depth,
                     "carriageways": len(chains), "patch": [wN, hN], "trench": [sa - s0, sb - s0]})
        print(f"  cutting {sid} at {name} ({cx:.0f}, {cy:.0f}): ground at {zr:.1f} m, road below {np.interp(s0, st, zf):.1f} m, "
              f"{len(chains)} carriageways, walls {wl.mean():.1f} / {wr.mean():.1f} m from the centre line over "
              f"{sa - s0:.0f} .. {sb - s0:+.0f} m, patch {wN} x {hN}, ground moved {d_hi.min():.1f} .. {d_hi.max():+.1f} m", file=sys.stderr)

        # ---- the site file the model is built from (blender/landmarks/cut_*.py): metres from the anchor, heights
        # above the ring's level
        if site:
            wall = lambda wv, sgn: [[round(float(x) - cx, 3), round(float(y) - cy, 3), round(float(g) - zr, 3), round(float(f) - zr, 3)]
                                    for x, y, g, f in zip(*ax.at(ss, wv), np.interp(ss, st, zg), np.interp(ss, st, zf))]
            near = lambda w: Point(cx, cy).distance(w["line"]) < max(merge) + 150
            roads_ = [{"id": int(w["id"]), "cls": int(w["cls"]), "width": round(float(w["width"]), 2), "lanes": int(w["lanes"]),
                       "oneway": bool(w["oneway"]), "ring": bool(w["roundabout"] and w.get("name") == name),
                       "under": k in used, "name": w.get("name"),
                       "line": [[round(x - cx, 2), round(y - cy, 2)] for x, y in w["line"].coords]}
                      for k, w in enumerate(ways) if w["cls"] <= 13 and near(w)]
            sx, sy = ax.at(st)
            sites_out.append({"id": f"cut-{sid}", "name": name, "anchor": [round(cx, 3), round(cy, 3)], "level": round(zr, 3),
                              "features": [], "footprints": [],          # (the landmark registry reads these: none here)
                              "clear": float(site.get("depth", CLEAR)), "edge": EDGE, "wall": float(site.get("wall", WALL)),
                              "slip": float(site.get("slip", SLIP)), "ring_r": round(rr, 2), "sid": sid,
                              **({"frame": [list(site["frame"][0]), site["frame"][1]], "model": site.get("model", {}),
                                  "ring": {"r": site["ring_r"], "width": site["ring_width"]}} if "frame" in site else {}),
                              # the model's datum is the ground at the anchor: the floor of the cutting there
                              "datum": round(datum - zr, 3),
                              "axis": [[round(float(x) - cx, 3), round(float(y) - cy, 3), round(float(g) - zr, 3), round(float(f) - zr, 3)]
                                       for x, y, g, f in zip(sx, sy, zg, zf)],
                              "walls": {"left": wall(wl, 1), "right": wall(wr, -1)}, "roads": roads_})

    def at(x: float, y: float):
        fu = (x - DETAIL[0]) / RES; fv = (DETAIL[3] - y) / RES
        for p in patches:
            qx, qy = fu - p["i0"], fv - p["j0"]
            if 0 <= qx <= p["w"] - 1 and 0 <= qy <= p["h"] - 1:
                a = lambda d: float(_tri(d, np.array([qx]), np.array([qy]))[0]) / 100.0
                return a(p["hi"]), a(p["lo"]), a(p["sd"])
        return 0.0, 0.0, 1e9

    def grade_at(x: float, y: float) -> float:
        hi, lo, sd = at(x, y)
        return lo if sd < 0 else hi

    def split(k: int):
        """a ring way that crosses a cutting: its lines on the ground either side, and its surface over the cutting"""
        w, tp = ways[k], trench_of.get(k)
        line = LineString(w["dcoords"])
        if tp is None or not line.intersects(tp):
            return [line], None
        g = line.difference(tp)
        parts = [q for q in getattr(g, "geoms", [g]) if q.geom_type == "LineString" and q.length > 0.3]
        deck = line.buffer(w["width"] / 2, cap_style="flat", join_style="round", quad_segs=4).intersection(tp)
        return parts, (deck if not deck.is_empty else None)

    # the flyovers over the drawn sites: their heights, from the graded ground (drawn.py), into the site files
    from . import drawn
    for so in sites_out:
        site = SITES.get(so["sid"], {})
        if "flyover" in site:
            so["flyover"] = drawn.profile(so["sid"], site, so["level"],
                                          lambda x, y: float(catmull(dtm, np.array([x]), np.array([y]))[0]) + at(x, y)[0])
    clear = [shapely.box(*b) for site in SITES.values() for b in site.get("clear", [])]
    return {"patches": patches, "info": info, "grade_at": grade_at, "high_at": lambda x, y: at(x, y)[0], "ring_z": ring_out,
            "ground_at": lambda x, y: float(catmull(dtm, np.array([x]), np.array([y]))[0]) + at(x, y)[0],
            "areas": areas, "bands": bands, "kerb_bands": kerb_bands, "split": split, "trench_of": trench_of, "sites": sites_out,
            "clear": clear}


def write(patches: list, dst) -> None:
    """grade.bin: the project's container (gzip), the patches' rectangles in the header and three int16 sections of
    centimetres, row by row, patch after patch: `hi` and `lo` (added to the heightmap outside / inside the cutting) and
    `sd` (the distance to its edge, negative inside). It is fetched with terrain.bin before the city is flyable
    (heights depend on it), so it stays small."""
    from .pack import container, write as write_gz
    meta = {"kind": "grade", "version": 2, "res": RES,
            "patches": [{"i0": p["i0"], "j0": p["j0"], "w": p["w"], "h": p["h"]} for p in patches]}
    cat = lambda key: np.concatenate([p[key].ravel() for p in patches]).astype("<i2") if patches else np.zeros(0, "<i2")
    hi, lo = cat("hi"), cat("lo")
    size = write_gz(dst, container(meta, {"hi": hi, "dl": (lo - hi).astype("<i2"), "sd": cat("sd")}))
    old = dst.with_suffix(".json")
    if old.exists():
        old.unlink()
    print(f"  grading: {len(patches)} patches, {len(hi):,} vertices -> {dst.name} ({size / 1e3:.1f} kB gzip)", file=sys.stderr)


def write_sites(sites: list) -> None:
    for s in sites:
        dst = ROOT / "blender" / "sites" / f"{s['id']}.json"
        dst.write_text(json.dumps(s, separators=(",", ":")))
        print(f"  site file {dst.relative_to(ROOT)} ({dst.stat().st_size / 1e3:.0f} kB)", file=sys.stderr)
