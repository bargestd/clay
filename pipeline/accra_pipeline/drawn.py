"""Junctions drawn by hand: the plan of a cut site (cuts.py SITES with a `frame`) laid out from measured dimensions
instead of from OSM's lines, and the flyover over it.

OSM has the right roads in the right order here but not where they are: its elevated lines were traced from imagery
that shows a deck some metres off its place (the deck is 7 m up and the picture is not taken from straight above), its
slip roads leave from the foot of the ramps' walls, and its roundabout is a few metres off. So at such a site the ways
keep their ids, tags and nodes, and every one of them gets new coordinates, in the site's own axes: v along the road
in the cutting (the direction of `under[0]`), u to its left (along the flyover).

  - the cutting's axis is the straight line v through the frame's origin (OSM's own line beyond the cutting);
  - the ring is a circle round the origin, its legs meeting it where their own lines cross it;
  - the service roads run along the cutting's wall tops from the ring out to where they leave the through road;
  - the flyover is two straight carriageways `deck` either side of the u axis, on spans between the abutments and on
    walled ramps down to the noses; from the noses to OSM's fork nodes the carriageways are on the ground. At a fork
    the road beyond is as wide as a carriageway and its slip road (`links`) together: the carriageway goes on along
    its inner edge and the slip road along its outer one, moving out to its line beside the ramp's wall by the nose.

The flyover's surface goes to the packs as bare decks (bridge kind 2: the road surface and its markings at given
heights), and everything that carries it is modelled (blender/landmarks/cut_*.py) from the site file.

Dimensions were read off look-only satellite views put into the site's axes with a metre grid, and off Street View
(tools/roads/satlook.mjs, svlook.mjs): numbers only, nothing traced.
"""
from __future__ import annotations

import math
import sys

import numpy as np
from shapely.geometry import LineString, Point

from . import cuts

_FLY: dict[str, dict] = {}       # site id -> {"decks": [way ids], "links": [way ids]}
_PROFILE: dict[str, tuple] = {}  # site id -> (u samples, absolute z)


class Frame:
    """a site's axes: origin, v along the through road (heading in degrees), u to its left"""

    def __init__(self, origin, heading: float):
        self.o = (float(origin[0]), float(origin[1]))
        h = math.radians(heading)
        self.v = (math.sin(h), math.cos(h))
        self.u = (-self.v[1], self.v[0])

    def at(self, u, v):
        return (self.o[0] + self.u[0] * u + self.v[0] * v, self.o[1] + self.u[1] * u + self.v[1] * v)

    def uv(self, x, y):
        dx, dy = np.asarray(x, np.float64) - self.o[0], np.asarray(y, np.float64) - self.o[1]
        return dx * self.u[0] + dy * self.u[1], dx * self.v[0] + dy * self.v[1]


def frame_of(site: dict) -> Frame:
    return Frame(*site["frame"])


def _steps(a: float, b: float, step: float) -> np.ndarray:
    n = max(1, int(math.ceil(abs(b - a) / step)))
    return np.linspace(a, b, n + 1)


def _set(w: dict, pts, a: int, b: int) -> None:
    """new coordinates for a way between its end nodes a and b (every vertex between gets an id of its own)"""
    ids = [a]
    for _ in range(len(pts) - 2):
        cuts._next_id[0] -= 1
        ids.append(cuts._next_id[0])
    w["line"], w["ids"] = LineString([(float(x), float(y)) for x, y in pts]), ids + [b]


def place(ways: list, sid: str, site: dict, by_id: dict, by_node: dict) -> None:
    F = frame_of(site)
    ring = cuts._ring_of(ways, site["ring"], site.get("at"))
    seeds = [ways[by_id[i]] for i in site["under"] if i in by_id]
    if ring is None or len(seeds) != 2:
        return
    ks = ring[0]
    merge = cuts._pair(site.get("merge"), 300.0)
    R, lane = float(site["ring_r"]), float(site.get("lane", 3.5))
    moved: dict[int, tuple] = {}

    # ------------------------------------------------------------------ the cutting's axis and the road in it
    seqs = [cuts._chain(ways, by_node, by_id[w["id"]], set(ks), max(merge) + 260.0) for w in seeds]
    under = [ways[k] for q in seqs for k, _ in q]
    under_ids = {w["id"] for w in under}
    mid = cuts.midline(cuts._chain_line(ways, seqs[0]), cuts._chain_line(ways, seqs[1]))
    _mu, mv = F.uv(mid[:, 0], mid[:, 1])
    v0, v1 = -(merge[0] + 110.0), merge[1] + 110.0
    straight = np.array([F.at(0.0, v) for v in _steps(v0, v1, 20.0)])
    pts = np.concatenate([mid[mv < v0 - 60.0], straight, mid[mv > v1 + 60.0]])
    cuts._AXES[sid] = pts
    ax = cuts.Axis(pts)
    s0 = float(ax.st(*F.o)[0][0])
    inside = lambda w: Point(F.o).distance(w["line"]) < max(merge) - 20.0
    cuts._UNDER[sid] = sorted(w["id"] for w in under if inside(w))
    for w in under:
        if w["id"] in cuts._UNDER[sid]:
            w["lanes"] = int(site["under_lanes"])
            w["width"] = w["lanes"] * lane
            w.pop("sh", None)
    median = float(site["median"])
    t_wall = median / 2 + seeds[0]["width"] + float(site.get("wall", cuts.WALL))
    cuts._TWALL[sid] = t_wall

    def lay(w, t_of, full_to, ring_nodes=()):
        """vertices of w moved sideways to t_of(s, t) where it runs within full_to (before, after) of the origin, eased
        back to where it was mapped over the 70 m beyond; ring nodes stay"""
        cuts._densify(w, 20.0)
        cs = np.asarray(w["line"].coords, np.float64)[:, :2]
        s, t = ax.st(cs[:, 0], cs[:, 1])
        a = np.abs(s - s0)
        wgt = 1 - cuts._smooth((a - np.where(s < s0, full_to[0], full_to[1])) / 70.0)
        wgt = wgt * np.array([0.0 if int(n) in ring_nodes else 1.0 for n in w["ids"]])
        tt = np.array([t_of(float(q), float(v)) for q, v in zip(s, t)])
        nx, ny = ax.at(s, 1.0)
        ox, oy = ax.at(s, 0.0)
        out = cs + np.stack([nx - ox, ny - oy], axis=1) * ((tt - t) * wgt)[:, None]
        for n, c0, c1 in zip(w["ids"], cs, out):
            if math.hypot(*(c1 - c0)) > 0.01:
                moved[int(n)] = (float(c1[0]), float(c1[1]))
        w["line"] = LineString(out)

    for w in under:
        lay(w, lambda s, t, hw=w["width"] / 2: math.copysign(median / 2 + hw, t), (merge[0] - 20.0, merge[1] - 20.0))

    # ------------------------------------------------------------------ the service roads beside it
    gap = float(site.get("slip", cuts.SLIP))
    s_w, s_l = cuts._pair(site.get("slip_width"), 6.4), cuts._pair(site.get("slip_lanes"), 2)
    run = cuts._pair(site.get("slip_run"), max(merge))
    service = {}
    for w in ways:
        if w["cls"] > 11 or w["id"] in under_ids or w["roundabout"] or w["bridge"] or Point(F.o).distance(w["line"]) > max(merge):
            continue
        p, _s = cuts._sample(w["line"], 10.0)
        s, t = ax.st(p[:, 0], p[:, 1])
        along = np.where(s < s0, s0 - s < merge[0], s - s0 < merge[1]) & (np.abs(s - s0) > R + 30.0)
        beside = (np.abs(t) > t_wall - 2.0) & (np.abs(t) < t_wall + gap + 18.0) & along
        if beside.sum() * 10.0 >= 60.0 and beside.sum() >= 0.6 * along.sum():
            k = 0 if s[beside].mean() < s0 else 1
            service[w["id"]] = (1.0 if t[beside].mean() > 0 else -1.0, k)
            w["lanes"], w["width"] = int(s_l[k]), float(s_w[k])
            for key in ("median_side", "partner", "median_gap", "sh"):
                w.pop(key, None)
    cuts._SLIPS[sid] = sorted(service)

    # ------------------------------------------------------------------ the flyover's slip roads (their ring ends)
    fly = site.get("flyover", {})
    links = {i: sg for i, sg in fly.get("links", {}).items() if i in by_id}
    for i in links:
        ways[by_id[i]]["width"], ways[by_id[i]]["lanes"] = float(fly["link_width"]), 1

    # ------------------------------------------------------------------ the ring: a circle, its legs where they cross it
    rnode: dict[int, float] = {}                # ring end node -> its angle as mapped (degrees from +v towards +u)
    for k in ks:
        for n, c in ((ways[k]["ids"][0], ways[k]["line"].coords[0]), (ways[k]["ids"][-1], ways[k]["line"].coords[-1])):
            u, v = F.uv(*c)
            rnode[int(n)] = math.degrees(math.atan2(float(u), float(v))) % 360.0
    want = dict(rnode)
    for n in rnode:
        for q in by_node.get(n, []):
            w = ways[q]
            if w["id"] in service:
                side, _k = service[w["id"]]
                d = side * (t_wall + gap + w["width"] / 2)
                v = math.copysign(math.sqrt(max(0.0, R * R - d * d)), math.cos(math.radians(rnode[n])))
                want[n] = math.degrees(math.atan2(d, v)) % 360.0
            elif w["id"] in links:
                d = links[w["id"]] * float(fly["link"])
                u = math.copysign(math.sqrt(max(0.0, R * R - d * d)), math.sin(math.radians(rnode[n])))
                want[n] = math.degrees(math.atan2(u, d)) % 360.0
    order = sorted(rnode, key=lambda n: rnode[n])
    for i, n in enumerate(order):                       # neighbours keep their order round the ring, 6 degrees apart
        m = order[(i + 1) % len(order)]
        d = (want[m] - want[n] + 180.0) % 360.0 - 180.0
        if d < 6.0:
            c = want[n] + d / 2
            want[n], want[m] = (c - 3.0) % 360.0, (c + 3.0) % 360.0
    on_ring = lambda a: F.at(R * math.sin(math.radians(a)), R * math.cos(math.radians(a)))
    for k in ks:
        w = ways[k]
        a, b = int(w["ids"][0]), int(w["ids"][-1])
        a0, a1 = want[a], want[b]
        if a1 <= a0:
            a1 += 360.0
        _set(w, [on_ring(x) for x in _steps(a0, a1, math.degrees(3.0 / R))], a, b)
        w["width"] = float(site["ring_width"])
        w["lanes"] = max(1, int(w["width"] // 3.4))
        moved[a], moved[b] = w["line"].coords[0], w["line"].coords[-1]
    rnodes = set(rnode)

    def to_ring(w):
        """a leg's end on the ring goes with the ring's node"""
        cs = list(w["line"].coords)
        for i in (0, -1):
            n = int(w["ids"][i])
            if n in rnodes:
                cs[i] = moved[n]
        w["line"] = LineString(cs)

    for i, (side, k) in service.items():
        w = ways[by_id[i]]
        to_ring(w)
        t_s = side * (t_wall + gap + w["width"] / 2)
        lay(w, lambda s, t: t_s, (run[0], run[1]), rnodes)

    # ------------------------------------------------------------------ the flyover
    decks, gores = [], []
    if fly:
        dk, nose, lk = float(fly["deck"]), float(fly["nose"]), float(fly["link"])
        node_uv = {}
        for i in list(fly["spans"]) + list(fly["ramps"]) + list(links):
            if i in by_id:
                w = ways[by_id[i]]
                for n, c in ((w["ids"][0], w["line"].coords[0]), (w["ids"][-1], w["line"].coords[-1])):
                    node_uv.setdefault(int(n), tuple(float(q) for q in F.uv(*c)))
        # At a fork the road beyond is as wide as the carriageway and its slip road together: it keeps `inner` from the
        # axis, the carriageway goes on along its inner edge and the slip road along its outer one, so no kerb steps
        # sideways. From there to the nose the slip road moves out to its line beside the ramp's wall; where it has
        # come clear of the carriageway the gore between them is an island (the model draws it).
        forks, gores = {}, []                           # fork node -> (u, v of the road beyond, its width)
        fw, lw, inner = float(fly["width"]), float(fly["link_width"]), float(fly["inner"])
        for i, sg in fly["ramps"].items():
            if i not in by_id:
                continue
            w = ways[by_id[i]]
            a, b = int(w["ids"][0]), int(w["ids"][-1])
            f = a if abs(node_uv[a][0]) > abs(node_uv[b][0]) else b
            beyond = [ways[q]["width"] for q in by_node.get(f, []) if ways[q]["id"] not in fly["ramps"] and ways[q]["id"] not in links]
            wb = max(max(beyond, default=fw), fw + 1.0)
            forks[f] = (node_uv[f][0], sg * (inner + wb / 2), wb)

        def v_deck(u: float, sg: float, uf: float) -> float:
            """a carriageway's centre: `deck` from the axis on the spans and ramps; from the nose to the fork it eases
            to the inner edge of the road beyond"""
            return sg * (dk + (inner + fw / 2 - dk) * cuts._smooth((abs(u) - nose) / max(1.0, abs(uf) - nose)))

        for i, sg in list(fly["spans"].items()) + list(fly["ramps"].items()):
            if i not in by_id:
                continue
            w = ways[by_id[i]]
            a, b = int(w["ids"][0]), int(w["ids"][-1])
            ua, ub = node_uv[a][0], node_uv[b][0]
            uf = next((forks[n][0] for n in (a, b) if n in forks), math.copysign(nose + 40.0, ua + ub))
            _set(w, [F.at(u, v_deck(u, sg, uf)) for u in _steps(ua, ub, 6.0)], a, b)
            for n in (a, b):
                if n not in forks:
                    moved[n] = w["line"].coords[0] if n == a else w["line"].coords[-1]
            w.update(width=fw, lanes=int(fly["lanes"]), bridge=False, layer=0, fixed=True, fly=sid, drawn=True)
            for key in ("median_side", "partner", "median_gap", "sh", "grown"):
                w.pop(key, None)
            decks.append(i)
        for i, sg in links.items():
            w = ways[by_id[i]]
            a, b = int(w["ids"][0]), int(w["ids"][-1])
            f, r = (a, b) if a in forks else (b, a)
            uf, _vf, wb = forks[f]
            v_out = inner + wb - lw / 2                 # the slip road's centre at the fork: along the outer edge
            ur, vr = (float(q) for q in F.uv(*moved[r]))
            run_in = 45.0                               # from here in, the slip road turns onto its place on the ring

            def v_link(u: float, sg=sg, uf=uf, v_out=v_out, ur=ur, vr=vr) -> float:
                au = abs(u)
                if au >= nose:
                    return sg * (v_out + (lk - v_out) * cuts._ease((abs(uf) - au) / max(1.0, abs(uf) - nose)))
                if au >= run_in:
                    return sg * lk
                return sg * lk + (vr - sg * lk) * cuts._smooth((run_in - au) / max(1.0, run_in - abs(ur)))
            line = [F.at(u, v_link(u)) for u in _steps(uf, ur, 6.0)]
            line[-1] = moved[r]
            if a != f:
                line = line[::-1]
            _set(w, line, a, b)
            w["drawn"] = True
            for key in ("median_side", "partner", "median_gap", "sh", "grown"):
                w.pop(key, None)
            # the gore: from where the slip road's inner edge has left the carriageway's outer edge, to the nose
            g_in, g_out = [], []
            for u in _steps(math.copysign(nose, uf), uf, 2.0):
                ve, vi = abs(v_deck(u, sg, uf)) + fw / 2, abs(v_link(u)) - lw / 2
                if vi - ve > 0.25:
                    g_in.append([round(float(u), 2), round(sg * (ve + 0.1), 2)]); g_out.append([round(float(u), 2), round(sg * (vi - 0.1), 2)])
            if len(g_in) >= 2:
                gores.append(g_in + g_out[::-1])
        # the roads beyond the forks: eased onto the carriageways over 220 m
        for f, (uf, vf, _wb) in forks.items():
            for q in by_node.get(f, []):
                w = ways[q]
                if w["id"] in fly["ramps"] or w["id"] in links or w["roundabout"]:
                    continue
                w["drawn"] = True
                cs = np.asarray(w["line"].coords, np.float64)[:, :2]
                if int(w["ids"][0]) != f:
                    cs = cs[::-1]
                dx, dy = F.at(uf, vf)[0] - cs[0, 0], F.at(uf, vf)[1] - cs[0, 1]
                cuts._densify(w, 20.0)
                cs = np.asarray(w["line"].coords, np.float64)[:, :2]
                rev = int(w["ids"][0]) != f
                if rev:
                    cs = cs[::-1]
                sv = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(cs, axis=0).T))])
                k = 1 - cuts._smooth(sv / 220.0)
                out = cs + np.stack([dx * k, dy * k], axis=1)
                idl = [int(n) for n in (w["ids"][::-1] if rev else w["ids"])]
                for n, c in zip(idl, out):
                    if n != f:                          # (at the fork each of the three ways has its own place)
                        moved[n] = (float(c[0]), float(c[1]))
                w["line"] = LineString(out[::-1] if rev else out)
    _FLY[sid] = {"decks": decks, "links": sorted(links), "gores": gores if fly else []}
    for w in under:
        w["drawn"] = True
    for k in ks:
        ways[k]["drawn"] = True
    for i in service:
        ways[by_id[i]]["drawn"] = True

    # shared nodes move with them
    if moved:
        box = (F.o[0] - max(merge) - 600, F.o[1] - max(merge) - 600, F.o[0] + max(merge) + 600, F.o[1] + max(merge) + 600)
        for w in ways:
            b = w["line"].bounds
            if b[2] < box[0] or b[0] > box[2] or b[3] < box[1] or b[1] > box[3] or not any(int(n) in moved for n in w["ids"]):
                continue
            w["line"] = LineString([moved.get(int(n), c) for n, c in zip(w["ids"], w["line"].coords)])
    print(f"  drawn {sid}: ring r {R:.1f} m, walls {t_wall:.2f} m either side, {len(cuts._UNDER[sid])} ways in the cutting, "
          f"service roads {cuts._SLIPS[sid]}, flyover {len(decks)} ways and {len(links)} slip roads, {len(moved)} nodes placed", file=sys.stderr)


def profiles(ways: list, sid: str, by_id: dict) -> None:
    """the flyover's carriageways where they are on the ground run kerb to kerb (the median on one side, the gore or the
    slip road on the other); a slip road has the ramp's wall on its left and a kerb, a paved walk and the lights on
    its right"""
    plain = lambda: {"kerb": 1, "sidewalk": 0.0, "drain": 0, "drain_w": 0.0, "shoulder": 0.0}
    f = _FLY.get(sid, {})
    for i in f.get("decks", []):
        if i in by_id:
            w = ways[by_id[i]]
            w["profile"] = {1: plain(), -1: plain()}
            w["walled"], w["lit"] = True, False
    for i in f.get("links", []):
        if i in by_id:
            w = ways[by_id[i]]
            w["profile"] = {1: plain(), -1: {"kerb": 1, "sidewalk": 2.2, "drain": 0, "drain_w": 0.0, "shoulder": 0.0}}
            w["walled"], w["light_side"], w["lit"] = True, -1, True


def profile(sid: str, site: dict, zr: float, ground) -> dict:
    """The flyover's heights (absolute, per metre of u) and what the model needs of it: level round a crest over the
    ring, one grade either side down to the ground at the noses, eased in over `sag` metres. `ground(x, y)`: the
    graded ground."""
    F, fly = frame_of(site), site["flyover"]
    nose, crest, uc, sag, face = float(fly["nose"]), float(fly["crest"]), float(fly["crest_len"]), float(fly["sag"]), float(fly["face"])
    us = np.arange(-nose - 45.0, nose + 45.5, 1.0)
    g3 = np.array([[ground(*F.at(u, v)) for v in (-face, 0.0, face)] for u in us])
    gm = g3.mean(axis=1)
    k = 20
    gs = np.convolve(np.concatenate([np.full(k, gm[0]), gm, np.full(k, gm[-1])]), np.ones(2 * k + 1) / (2 * k + 1), mode="valid")
    zc = zr + crest
    z = np.empty(len(us))
    for sg in (-1.0, 1.0):
        gn = float(np.interp(sg * nose, us, gs))
        g = (zc - gn) / (nose - uc / 2 - sag / 2)
        m = us * sg >= 0
        d = nose - np.abs(us[m])
        z[m] = np.where(d <= 0, gs[m], np.where(d <= sag, gn + g * d * d / (2 * sag),
                        np.where(np.abs(us[m]) >= uc, gn + g * (d - sag / 2), zc - g * us[m] ** 2 / (2 * uc))))
    _PROFILE[sid] = (us, z)
    return {"heading": site["frame"][1] - 90.0, **{k_: fly[k_] for k_ in ("deck", "width", "face", "inner", "nose", "link", "link_width", "abutment", "bents")},
            "gores": _FLY.get(sid, {}).get("gores", []),
            "profile": [[round(float(u), 1), round(float(zz) - zr, 3), round(float(a) - zr, 3), round(float(b) - zr, 3), round(float(c) - zr, 3)]
                        for u, zz, (a, b, c) in zip(us[::2], z[::2], g3[::2])]}


def heights(sid: str, site: dict, coords):
    """absolute heights of a flyover way's vertices, and which of them are on the structure (inside the noses: beyond
    them the carriageway lies on the ground whatever the smoothed profile says)"""
    us, z = _PROFILE[sid]
    u, _v = frame_of(site).uv(*np.asarray(coords, np.float64)[:, :2].T)
    return np.interp(u, us, z), np.abs(u) < float(site["flyover"]["nose"]) - 1.0
