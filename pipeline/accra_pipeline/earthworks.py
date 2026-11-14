"""Earthworks: an interchange whose roads run at designed levels through sloping ground, on cut and fill, with pitched
banks instead of retaining walls (Tetteh Quarshie: the motorway on a bridge over the N4, four loops and four ramps).

The 30 m heightmap has the lie of the land there (the east petals stand 7 m above the west ones) but none of the
earthworks. So the site is designed here, on the roads as OSM has them:

- `under` (the N4) keeps its own level through the site, the heightmap's bump at the bridge taken out;
- `over` (the motorway) crosses it `clear` above on a bridge and follows the land either side, on fill where it must;
- every link joined to them takes the land's own shape plus a correction that ties its ends to the roads it joins;
- the ground as it was, G': the heightmap, bridged straight across the corridor of the road below (its 30 m cells
  smear the cutting into the land beside it).

From those, the terrain (grade.bin, one surface: `hi`): the ground raised to each road on fill and brought down to
each road in cut. The mesh is 7.8 m, so beside every road the ground is level for M_SOFT / M_FILL (more than the mesh's
diagonal: the road then lies flat) and slopes from there at S_SOFT / S_FILL. A cross-section belongs to the nearest
point of each road, so a road on a gradient is not terraced; where a cut meets a fill at another level each road keeps
its own and the ground between goes from one to the other.

There is no step in the terrain here. (The cuttings' step, grade.bin's `sd`, was tried: the vertex shader moves every
mesh vertex within 11 m of a step onto it, which redraws the ground for some 19 m either side as one plane, and a slip
road beside the cut does not lie in that plane. The loops were buried where they join the N4.)

The banks of the road below stand closer and steeper than the mesh can draw: a level strip M_CUT wide, then S_CUT up to
the ground as it was. So they are modelled (blender/landmarks/cut_tq.py) over the terrain, from the site file written
here: the bank faces (stone pitching where a metre high or more), the ground behind their tops out to where the
terrain comes back up to it, the abutment and wing walls, the bridge and its stairs. The terrain lies under all of it.

Every site is checked against the terrain as the game draws it (`_rendered`): a designed road under the drawn ground
is reported.

The roads stay ordinary ground roads on that terrain. An `over` way is a bare deck (pack bridge kind 2) at its own
level from DECK_BACK behind one abutment to DECK_BACK behind the other.
"""
from __future__ import annotations

import math
import sys

import numpy as np
import shapely
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point
from shapely.ops import substring

from . import cuts
from .frame import DETAIL

RES = cuts.RES
S_CUT0, M_CUT0 = 1 / 1.5, 2.7    # a modelled bank, and the level strip at its foot (kerb and walk) beyond the road's edge
                                 # (a site's `s_cut`, `m_cut` instead: the underpass's stone pitching stands at about 1:0.8)
# The terrain beside a road is level for more than the mesh's diagonal (11.05 m): no triangle that touches the road then
# has a corner on a slope, and the road lies flat.
S_FILL, M_FILL = 1 / 3.0, 11.5   # a fill's slope, and its level shoulder
S_SOFT, M_SOFT = 1 / 2.0, 11.5   # a cut's slope in the terrain, and the level ground either side of the road
RASTER = 1.5                     # the banks' region is found on this grid (m)
RIM = 1.5                        # the modelled ground laps this far onto the terrain round its edge
DECK_BACK = 24.0                 # the bridge's deck runs on this far behind each abutment, to where the fill is up
REACH, TILE = 80.0, 60.0         # how far a road shapes the ground; the fields are worked out a tile of points at a time
LINKS = {2, 3, 4, 5, 6, 7, 8, 9}  # classes designed with the site when they join its roads

SITES = {
    # Tetteh Quarshie: the N4 (Liberation Road / J.J. Rawlings Avenue) under, the Accra-Tema motorway over.
    # `banks`: links whose cuts are pitched as the N4's are (the loop down to the N4 northbound, south-east; the loop
    # round to the N4 southbound, north-west).
    "tq": {"name": "Tetteh Quarshie Interchange", "at": (4828.0, 1445.0), "radius": 520.0,
           "under": [413842862, 413842863], "over": [40649987, 40649950], "clear": 6.6, "unsmear": (80.0, 330.0),
           "banks": [104540661, 40650018]},
    # The Achimota Overhead (Kobina, 30 Oct 2026: "the overhead at the location shared is flat, not arched as you did
    # but and the road underneath is lower"): the George Walker Bush Highway (N1) over Nsawam Road (N6), loops in the
    # north-west and south-east quarters, slip roads in the others. Street View (Aug and Sept 2024) along both roads and
    # under the deck, and the satellite: the N1 runs level across on two beam decks side by side, piers under
    # crossheads in the N6's median, abutment walls painted with murals and grassed banks above them; the N6 comes down
    # to it from both sides and is lowest under the deck. The heightmap has the N1's fill smeared 5 m onto the N6
    # (15.1 m 290 m south, 20.4 m at the crossing, 15.5 m 110 m north), which lifted the N6 onto a hump and the solver the
    # N1 a further 5.6 m over it. Here the bump is taken out over `bump` m either side, the N6 is dug `dig` m under its
    # own level at the crossing (level for DIG_FLAT either side, back up at DIG_GRADE) and the N1 crosses `clear` over
    # that, on fill where the land is lower. `drop`: the footways OSM maps as bridges beside the deck, and their ramps.
    "achimota": {"name": "Achimota Overhead", "at": (-930.0, 245.0), "radius": 380.0,
                 "under": [337484282, 514279594], "over": [112738221, 173184990], "clear": 6.6, "unsmear": (60.0, 260.0),
                 "bump": 140.0, "dig": 1.7, "banks": [],
                 "drop": [1549490519, 1549490520, 1549490521, 1549490522, 1549490523, 1549490524, 1549490525]},
    # Alajo (Kobina, 8 Nov 2026: "the bridge that passes over the Storm drain at Alajo ... is totally broken"; surveyed
    # from Street View, Aug 2024 under and beside it, Mar/Apr 2016 on the deck, and the satellite): Nsawam Road (N6)
    # crosses Obibini Street and the Accra-Nsawam railway, side by side in a hollow about 6.5 m down, on one skewed deck
    # (3 + 3 lanes, a concrete median barrier, about 27-30 m between the parapets) of precast girders, about 31 m between
    # its abutment lines: plain cast walls each side and a pierced wall pier between the street and the track (the model:
    # blender/landmarks/cut_alajo.py). The N6 is level with the land east of the track, where it meets Bobby Morton Lane at
    # a signal junction at grade; north-west it runs on an embankment of crushed rock above the frontage road. The 30 m
    # heightmap has no hollow at all (13.4 m across it), so the solver had lifted the N6 5.5 m on walled ramps over the
    # street and taken Bobby Morton Lane's links up with it. Here the street is dug `dig` under the land (the railway lies
    # in its level strip) and the N6 crosses `clear` over it; the dig runs out at `dig_grade` (gentle, for the track).
    "alajo": {"name": "Alajo Bridge", "at": (187.0, -2300.0), "radius": 300.0,
              "under": [112243446, 112243446], "over": [112243430, 112243440], "clear": 6.7, "unsmear": (40.0, 200.0),
              "bump": 0.0, "dig": 6.6, "dig_flat": 30.0, "dig_grade": 0.03, "banks": []},
    # The Spintex - East Legon underpass (Kobina, 8 Nov 2026: "the east legon - spintex under bridge which you didn't
    # draw but made as disconnected roads (note the lights beneath)"; survey docs/hero/interchanges/underpass-notes.md:
    # Street View Aug 2024, 2018 news photos): a single-cell box 8.5 m wide, about 3.9 m clear and 55.7 m long under
    # the Accra-Tema Motorway, which runs over it at grade; the road (two lanes, two-way inside) comes down about 5 m
    # at 6-7 % between grouted stone-pitched slopes at about 45-55 degrees from some 80 m either side. 27 m west of it
    # the old cattle crossing (4.5 m, 1965), now a one-way service lane, passes under too. OSM maps both as tunnels
    # (`keep`: the roads stage dropped them, leaving the roads either side as dead ends at the motorway). The model:
    # blender/landmarks/cut_underpass.py (the box, its portals and wing walls, the lamps under its soffit).
    "underpass": {"name": "Spintex - East Legon Underpass", "at": (6949.3, 2131.2), "radius": 220.0,
                  "under": [120725688, 1352894214], "over": [1436994471, 390798096], "clear": 5.0, "unsmear": (30.0, 150.0),
                  "bump": 0.0, "dig": 5.0, "dig_flat": 30.0, "dig_grade": 0.065, "s_cut": 1.25, "m_cut": 1.2,
                  "banks": [705654547, 120725687], "keep": [120725688, 1352894214], "median": False},
}
DROP = {wid for s in SITES.values() for wid in s.get("drop", [])}
# ways OSM maps as tunnels that a site digs a road for (the roads stage keeps them: roads.py way_pieces)
KEEP = {wid for s in SITES.values() for wid in s.get("keep", [])}
DIG_FLAT, DIG_GRADE = 20.0, 0.04  # a dug road below: level under the bridge and this far either side, then up at this grade
_STATE: dict[str, dict] = {}


def _soft(c, a: float, b: float):
    """c where it is more than b, nothing where less than a: small cuts and fills follow the land as it is"""
    return np.maximum(c, 0.0) * cuts._smooth((c - a) / (b - a))


def _avg(v: np.ndarray, k: int) -> np.ndarray:
    pad = np.concatenate([np.full(k, v[0]), v, np.full(k, v[-1])])
    return np.convolve(pad, np.ones(2 * k + 1) / (2 * k + 1), mode="valid")


def _chains(ways, by_id, by_node, seeds, reach):
    out = []
    for i in seeds:
        seq = cuts._chain(ways, by_node, by_id[i], set(), reach)
        out.append((seq, cuts._chain_line(ways, seq)))
    return out


def place(ways: list) -> None:
    """Before heights are solved: the `over` ways are not lifted as bridges (their level comes from the terrain)."""
    by_id = {w["id"]: k for k, w in enumerate(ways)}
    by_node = cuts._end_nodes(ways)
    for sid, site in SITES.items():
        if not all(i in by_id for i in site["under"] + site["over"]):
            continue
        at = Point(site["at"])
        over = {k for seq, _ in _chains(ways, by_id, by_node, site["over"], site["radius"] + 300.0) for k, _f in seq}
        under = {k for seq, _ in _chains(ways, by_id, by_node, site["under"], site["radius"] + 300.0) for k, _f in seq}
        for k in over:
            # (a way kilometres long, the motorway over the underpass, is not fixed along its whole length: its own
            # bridges' approaches elsewhere would lose their ramps; near the site the solver has nothing to lift it for)
            if at.distance(ways[k]["line"]) < site["radius"] and ways[k]["line"].length < 2.0 * site["radius"] + 600.0:
                ways[k].update(bridge=False, layer=0, fixed=True)
        _STATE[sid] = {"over": sorted(ways[k]["id"] for k in over), "under": sorted(ways[k]["id"] for k in under)}


def profiles(ways: list) -> None:
    """The road below, where it runs through the site: a kerb and a paved walk along its outer edge, at the foot of the
    banks (no drain, no shoulder)."""
    by_id = {w["id"]: k for k, w in enumerate(ways)}
    for sid, site in SITES.items():
        at = Point(site["at"])
        for i in _STATE.get(sid, {}).get("under", []):
            w = ways[by_id[i]]
            if at.distance(w["line"]) > site["unsmear"][1] or "median_side" not in w:
                continue
            w["profile"][-w["median_side"]] = {"kerb": 1, "sidewalk": 2.2, "drain": 0, "drain_w": 0.0, "shoulder": 0.0}
            w["walled"] = True


def _near(P: np.ndarray, Z: np.ndarray, px: np.ndarray, py: np.ndarray):
    """A road's nearest point to each of some points: the distance, the road's level there, and where along its samples"""
    dd = np.hypot(px[:, None] - P[None, :, 0], py[:, None] - P[None, :, 1])
    j = dd.argmin(axis=1)
    d, z, at = dd[np.arange(len(px)), j], Z[j].astype(np.float64), j.astype(np.float64)
    for a in (np.clip(j - 1, 0, len(P) - 2), np.clip(j, 0, len(P) - 2)):      # the two segments at that sample
        ax, ay, bx, by = P[a, 0], P[a, 1], P[a + 1, 0] - P[a, 0], P[a + 1, 1] - P[a, 1]
        t = np.clip(((px - ax) * bx + (py - ay) * by) / np.maximum(bx * bx + by * by, 1e-9), 0.0, 1.0)
        ds = np.hypot(px - ax - t * bx, py - ay - t * by)
        m = ds < d
        d[m], z[m], at[m] = ds[m], (Z[a] + (Z[a + 1] - Z[a]) * t)[m], (a + t)[m]
    return d, z, at


def _field(patch: dict, key: str, x, y) -> np.ndarray:
    return cuts._tri(patch[key], (np.asarray(x) - DETAIL[0]) / RES - patch["i0"], (DETAIL[3] - np.asarray(y)) / RES - patch["j0"]) / 100.0


def _snap(patch: dict):
    """The vertex shader's snap (src/render/terrain.ts gradeSnap), done here the same way: which mesh vertices it moves
    onto the step, where to, and the grading each takes there. (h, w) arrays: moved, x, y, g."""
    w, h = patch["w"], patch["h"]
    gi, gj = np.meshgrid(np.arange(w), np.arange(h))
    x, y = DETAIL[0] + (patch["i0"] + gi) * RES, DETAIL[3] - (patch["j0"] + gj) * RES
    hi, lo, sd = (patch[k] / 100.0 for k in ("hi", "lo", "sd"))
    pad = np.pad(sd, 1, constant_values=1e4)
    gx, gy = pad[1:-1, 2:] - pad[1:-1, :-2], pad[:-2, 1:-1] - pad[2:, 1:-1]       # east minus west, north minus south
    gl = np.hypot(gx, gy)
    ux, uy = gx / np.maximum(gl, 1e-9), gy / np.maximum(gl, 1e-9)
    qx, qy = x - ux * sd, y - uy * sd
    s2 = _field(patch, "sd", qx, qy)
    qx, qy = qx - ux * s2, qy - uy * s2                                             # once more, as the shader does
    fh, fl = _field(patch, "hi", qx, qy), _field(patch, "lo", qx, qy)
    moved = (np.abs(sd) < 1.4143 * RES) & (gl > 1e-4) & (np.abs(fh - fl) >= 0.05)
    return moved, np.where(moved, qx, x), np.where(moved, qy, y), np.where(moved, np.where(sd < 0, fl, fh), np.where(sd < 0, lo, hi))


def _rendered(patch: dict, G):
    """The terrain as the game draws it over a patch at its finest level: mesh vertex x, y, z as (h, w)."""
    _moved, xs, ys, g = _snap(patch)
    return xs, ys, G(xs.ravel(), ys.ravel()).reshape(patch["h"], patch["w"]) + g


def _drawn_at(patch: dict, mesh, px, py) -> np.ndarray:
    """the drawn terrain's height at points: the highest of its triangles over each (-inf where there is none)"""
    xs, ys, zs = mesh
    h, w = zs.shape
    px, py = np.asarray(px, np.float64), np.asarray(py, np.float64)
    fi = np.floor((px - DETAIL[0]) / RES - patch["i0"]).astype(np.int64)
    fj = np.floor((DETAIL[3] - py) / RES - patch["j0"]).astype(np.int64)
    out = np.full(len(px), -np.inf)
    for dj in range(-2, 3):                                 # (a vertex is moved a cell and a half at most)
        for di in range(-2, 3):
            i, j = fi + di, fj + dj
            ok = (i >= 0) & (i < w - 1) & (j >= 0) & (j < h - 1)
            i, j = np.where(ok, i, 0), np.where(ok, j, 0)
            for (a, b, c) in (((0, 0), (0, 1), (1, 0)), ((1, 1), (1, 0), (0, 1))):      # (row, column): tl tr bl, br bl tr
                x0, y0, z0 = xs[j + a[0], i + a[1]], ys[j + a[0], i + a[1]], zs[j + a[0], i + a[1]]
                x1, y1, z1 = xs[j + b[0], i + b[1]], ys[j + b[0], i + b[1]], zs[j + b[0], i + b[1]]
                x2, y2, z2 = xs[j + c[0], i + c[1]], ys[j + c[0], i + c[1]], zs[j + c[0], i + c[1]]
                den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
                dn = np.where(np.abs(den) > 1e-6, den, 1.0)
                l0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / dn
                l1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / dn
                l2 = 1.0 - l0 - l1
                m = ok & (np.abs(den) > 1e-6) & (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
                out = np.where(m, np.maximum(out, l0 * z0 + l1 * z1 + l2 * z2), out)
    return out


def build(ways: list, cut: dict, dtm: np.ndarray) -> None:
    """Adds each site's patch, dug ground, `over_of` (way index -> I) and site file to what cuts.build returned."""
    by_id = {w["id"]: k for k, w in enumerate(ways)}
    by_node = cuts._end_nodes(ways)
    cut.setdefault("earth", [])
    cut.setdefault("over_of", {})
    G = lambda x, y: cuts.catmull(dtm, np.asarray(x, np.float64), np.asarray(y, np.float64))
    for sid, site in SITES.items():
        if sid not in _STATE:
            continue
        (ox, oy), Rb = site["at"], float(site["radius"])
        S_CUT, M_CUT = float(site.get("s_cut", S_CUT0)), float(site.get("m_cut", M_CUT0))      # (a site's own banks)
        at = Point(ox, oy)
        un = _chains(ways, by_id, by_node, site["under"], Rb + 300.0)
        ov = _chains(ways, by_id, by_node, site["over"], Rb + 300.0)
        axU, axO = cuts.Axis(cuts.midline(un[0][1], un[1][1])), cuts.Axis(cuts.midline(ov[0][1], ov[1][1]))
        X = LineString(axU.p).intersection(LineString(axO.p))
        X = X if X.geom_type == "Point" else list(X.geoms)[0]
        sU0, sO0 = float(axU.st(X.x, X.y)[0][0]), float(axO.st(X.x, X.y)[0][0])
        B, Lun = site["unsmear"]

        def Gp(x, y):
            """the ground as it was: the heightmap, bridged straight across the corridor of the road below"""
            x, y = np.atleast_1d(np.asarray(x, np.float64)), np.atleast_1d(np.asarray(y, np.float64))
            g = G(x, y)
            s, t = axU.st(x, y)
            m = (np.abs(t) < B) & (np.abs(s - sU0) < Lun + 100.0)
            if m.any():
                ga, gb = G(*axU.at(s[m], -B)), G(*axU.at(s[m], B))
                lin = ga + (gb - ga) * (t[m] + B) / (2 * B)
                g[m] += (lin - g[m]) * (1 - cuts._smooth((np.abs(s[m] - sU0) - Lun) / 100.0))
            return g

        # ---- the two through roads' profiles along their axes
        stU = np.arange(sU0 - Rb, sU0 + Rb + 1, 10.0)
        natU = G(*axU.at(stU))
        m = np.abs(stU - sU0) < site.get("bump", 100.0)    # (the heightmap's bump where the bridge and its fill are)
        if m.any():
            natU[m] = np.interp(stU[m], stU[~m], natU[~m])
        zU = _avg(natU, 5)
        dig = float(site.get("dig", 0.0))
        if dig > 0:                                        # the road below dug down under the bridge
            run = np.maximum(0.0, np.abs(stU - sU0) - float(site.get("dig_flat", DIG_FLAT)))
            zU = _avg(zU - np.maximum(0.0, dig - float(site.get("dig_grade", DIG_GRADE)) * run), 3)
        zb = float(np.interp(sU0, stU, zU)) + float(site["clear"])
        stO = np.arange(sO0 - Rb, sO0 + Rb + 1, 10.0)
        zO = _avg(np.maximum(_avg(G(*axO.at(stO)), 6), zb - 0.025 * np.maximum(0.0, np.abs(stO - sO0) - 25.0)), 3)
        zO += max(0.0, zb - float(np.interp(sO0, stO, zO))) * np.exp(-((stO - sO0) / 60.0) ** 2)

        # ---- design heights: samples every 2.5 m along every designed way
        W: list[dict] = []
        node_z: dict[int, float] = {}
        designed: set[int] = set()

        def add(k, pts, z, over=False):
            w = ways[k]
            W.append({"k": k, "p": pts, "z": np.asarray(z, np.float64), "hw": w["width"] / 2, "over": over})
            node_z[int(w["ids"][0])], node_z[int(w["ids"][-1])] = float(z[0]), float(z[-1])
            designed.add(k)

        for chains, ax, st, zz, over in ((un, axU, stU, zU, False), (ov, axO, stO, zO, True)):
            for seq, _line in chains:
                for k, _f in seq:
                    if k in designed or at.distance(ways[k]["line"]) > Rb:
                        continue
                    pts, _s = cuts._sample(ways[k]["line"], 2.5)
                    add(k, pts, np.interp(ax.st(pts[:, 0], pts[:, 1])[0], st, zz), over)
        over_k = {k for seq, _l in ov for k, _f in seq if k in designed}
        trunk_k = {k for seq, _l in un for k, _f in seq if k in designed}
        cand = [k for k, w in enumerate(ways) if k not in designed and w["cls"] in LINKS and not w["bridge"]
                and at.distance(w["line"]) < Rb]
        for _ in range(5):
            for both in (True, False):
                for k in cand:
                    w = ways[k]
                    ca, cb = node_z.get(int(w["ids"][0])), node_z.get(int(w["ids"][-1]))
                    if k in designed or (ca is None and cb is None) or (both and (ca is None or cb is None)):
                        continue
                    pts, sv = cuts._sample(w["line"], 2.5)
                    gp = Gp(pts[:, 0], pts[:, 1])
                    if ca is not None and cb is not None:
                        c = (ca - gp[0]) + ((cb - gp[-1]) - (ca - gp[0])) * sv / max(sv[-1], 1.0)
                    else:                                  # tied at one end: back to the land within 120 m or at 4%
                        c0 = (ca - gp[0]) if ca is not None else (cb - gp[-1])
                        run = sv if ca is not None else sv[-1] - sv
                        c = c0 * np.clip(1 - run / max(120.0, abs(c0) / 0.04), 0.0, 1.0)
                    far = int(w["ids"][-1] if ca is not None else w["ids"][0])
                    one_end, known = ca is None or cb is None, far in node_z
                    add(k, pts, gp + c)
                    if one_end and not known and abs(c[-1 if ca is not None else 0]) < 0.02:
                        node_z.pop(far, None)          # back on the land as it is: nothing to pass on
        for w in W:
            gp = Gp(w["p"][:, 0], w["p"][:, 1])
            c = gp - w["z"]
            sc = np.zeros(len(c)) if w["over"] else _soft(c, 0.8, 2.0)
            w["zp"] = gp - sc + _soft(-c, 0.3, 1.0)        # small cuts and fills follow the land
            w["trunk"] = w["k"] in trunk_k
            # where the banks are modelled: the road below and the links named, where they are cut, about the crossing
            w["banked"] = w["trunk"] or ways[w["k"]]["id"] in site.get("banks", ())
            w["bank"] = (sc >= 0.02) & w["banked"] & (np.hypot(w["p"][:, 0] - ox, w["p"][:, 1] - oy) < 0.6 * Rb)
            w["box"] = (w["p"][:, 0].min(), w["p"][:, 1].min(), w["p"][:, 0].max(), w["p"][:, 1].max())
        over_w = [w for w in W if w["over"]]

        def over_level(x, y, over_w=over_w):
            """the level of the road above at points: its nearest carriageway's (this site's: it is called after the
            loop has gone on to the next site, so its roads are bound here)"""
            x, y = np.atleast_1d(np.asarray(x, np.float64)), np.atleast_1d(np.asarray(y, np.float64))
            best, z = np.full(len(x), np.inf), np.zeros(len(x))
            for w in over_w:
                d, zw, _j = _near(w["p"], w["zp"], x, y)
                k = d < best
                best[k], z[k] = d[k], zw[k]
            return z

        # ---- the bridge's footprint: both carriageways and what lies between them
        near_x = lambda l: l.interpolate(l.project(X))
        tO = [float(axO.st(near_x(l).x, near_x(l).y)[1][0]) for _q, l in ov]
        hwO = max(ways[by_id[i]]["width"] for i in site["over"]) / 2
        half = max(abs(t) for t in tO) + hwO + 1.3
        sO = np.arange(sO0 - 140.0, sO0 + 140.1, 4.0)
        D = LineString(list(zip(*axO.at(sO)))).buffer(half, cap_style="flat")
        D15, D25 = D.buffer(1.5), D.buffer(2.5)
        shapely.prepare(D)

        def fields(px, py, abut=True):
            """At points: `hi`, the terrain (the ground with the fill on it and every cut in it, graded as the mesh can
            draw it); `was`, the same without the cuts of the roads whose banks are modelled (the ground those banks
            stand in); U, the banks' surface (inf where none is near) and e, metres beyond their level strip."""
            px, py = np.atleast_1d(np.asarray(px, np.float64)).ravel(), np.atleast_1d(np.asarray(py, np.float64)).ravel()
            n = len(px)
            lower, eF, f_over = np.full(n, -np.inf), np.full(n, np.inf), np.zeros(n, bool)
            up_o, e_o = np.full(n, np.inf), np.full(n, np.inf)          # the other roads' cuts
            up_t, e_t, t_own = np.full(n, np.inf), np.full(n, np.inf), np.zeros(n, bool)      # the cuts of the roads with modelled banks
            U, e = np.full(n, np.inf), np.full(n, np.inf)
            key = np.floor(px / TILE).astype(np.int64) * 1_000_003 + np.floor(py / TILE).astype(np.int64)
            order = np.argsort(key, kind="stable")
            for q in np.split(order, np.flatnonzero(np.diff(key[order])) + 1):
                if not len(q):
                    continue
                x0, x1, y0, y1 = px[q].min() - REACH, px[q].max() + REACH, py[q].min() - REACH, py[q].max() + REACH
                for w in W:
                    b = w["box"]
                    if b[0] > x1 or b[2] < x0 or b[1] > y1 or b[3] < y0:
                        continue
                    d, z, j = _near(w["p"], w["zp"], px[q], py[q])
                    m = d < REACH
                    if not m.any():
                        continue
                    qq, ed, z = q[m], d[m] - w["hw"], z[m]
                    v = z - S_FILL * np.maximum(0.0, ed - M_FILL)
                    k = v > lower[qq]
                    lower[qq[k]], eF[qq[k]], f_over[qq[k]] = v[k], ed[k], w["over"]
                    v = z + S_SOFT * np.maximum(0.0, ed - M_SOFT)
                    if w["banked"]:
                        k = v < up_t[qq]
                        up_t[qq[k]], e_t[qq[k]], t_own[qq[k]] = v[k], ed[k], w["trunk"]
                        bank = w["bank"][np.clip(np.rint(j[m]).astype(np.int64), 0, len(w["bank"]) - 1)]
                        v = z + S_CUT * np.maximum(0.0, ed - M_CUT)
                        k = bank & (v < U[qq])
                        U[qq[k]] = v[k]
                        e[qq[bank]] = np.minimum(e[qq[bank]], ed[bank] - M_CUT)
                    else:
                        k = v < up_o[qq]
                        up_o[qq[k]], e_o[qq[k]] = v[k], ed[k]

            def cut_into(h, up, ec, own):
                """ground h with a cut in it. Where a fill stands higher than the cut allows, each road keeps its own
                level and the ground between goes from one to the other; a road below a bridge keeps all its level
                ground (`own`), the fill behind the abutments beginning past it."""
                ec = np.maximum(np.nan_to_num(ec, posinf=1e6) - np.where(own & f_over, M_SOFT, 0.0), 0.0)
                ef = np.maximum(np.nan_to_num(eF, posinf=1e6), 0.0)
                clash = np.isfinite(up) & (lower > up)
                f = np.nan_to_num(up, posinf=0.0)
                mix = np.where(clash, f + (np.nan_to_num(lower, neginf=0.0) - f) * cuts._smooth(ec / (ec + ef + 1e-6)), up)
                return np.where(up < h, mix, h)
            was = cut_into(np.maximum(Gp(px, py), lower), up_o, e_o, np.zeros(n, bool))
            hi = cut_into(was, up_t, e_t, t_own)
            if abut:                                        # under the bridge: up to the abutments
                U = np.where(shapely.contains(D, shapely.points(px, py)) & (e > 0.3), np.inf, U)
            return hi, was, U, e

        # ---- the region the banks take (I): the level strips and the banks up to the ground as it was, from a raster
        n = int(2 * Rb / RASTER)
        ri, rj = np.meshgrid(np.arange(n), np.arange(n))
        rx, ry = (ox - Rb + RASTER * (ri + 0.5)).ravel(), (oy + Rb - RASTER * (rj + 0.5)).ravel()
        from rasterio import features
        from rasterio.transform import from_origin
        tf = from_origin(ox - Rb, oy + Rb, RASTER, RASTER)
        trunk_line = shapely.union_all([ways[w["k"]]["line"] for w in W if w["banked"]])

        def region(mask, close, least):
            mask = mask.reshape(n, n)
            ps = [shapely.geometry.shape(g) for g, _v in features.shapes(mask.astype(np.uint8), mask=mask, transform=tf)]
            if not ps:
                return shapely.Polygon()
            u = shapely.union_all(ps).buffer(close).buffer(-close).simplify(0.35)
            return shapely.union_all([shapely.Polygon(g.exterior, [h for h in g.interiors if shapely.Polygon(h).area > 40.0])
                                      for g in getattr(u, "geoms", [u]) if g.geom_type == "Polygon" and g.area > least] or [shapely.Polygon()])
        bp = [w["p"][w["bank"]] for w in W if w["bank"].any()]
        if not bp:
            print(f"  earthworks {sid}: the road below is not cut deep enough for a bank", file=sys.stderr)
            continue
        idx = np.flatnonzero(np.isfinite(cKDTree(np.concatenate(bp)).query(np.c_[rx, ry], k=1, distance_upper_bound=60.0)[0]))
        hiR, wasR, UR, eR = fields(rx[idx], ry[idx])
        mask = np.zeros(n * n, bool)
        mask[idx] = (eR <= 0.0) | (UR < wasR - 0.02)
        smooth = lambda g: g.buffer(2.0).buffer(-4.0).buffer(2.0).simplify(0.5)       # (the raster's stairs, rounded off)
        I = smooth(region(mask, 0.9, 80.0))
        I = shapely.union_all([g for g in getattr(I, "geoms", [I]) if g.geom_type == "Polygon" and g.area > 80.0 and g.intersects(trunk_line)]
                              or [shapely.Polygon()])
        if I.is_empty:
            print(f"  earthworks {sid}: the road below is not cut deep enough for a bank", file=sys.stderr)
            continue
        shapely.prepare(I)

        # ---- the patch: one surface, no step (`lo` = `hi`, `sd` far outside everywhere)
        i0 = int(math.floor((ox - Rb - DETAIL[0]) / RES)); i1 = int(math.ceil((ox + Rb - DETAIL[0]) / RES))
        j0 = int(math.floor((DETAIL[3] - oy - Rb) / RES)); j1 = int(math.ceil((DETAIL[3] - oy + Rb) / RES))
        wN, hN = i1 - i0 + 1, j1 - j0 + 1
        gi, gj = np.meshgrid(np.arange(wN), np.arange(hN))
        px, py = (DETAIL[0] + (i0 + gi) * RES).ravel(), (DETAIL[3] - (j0 + gj) * RES).ravel()
        base = G(px, py)
        border = np.minimum(np.minimum(gi, wN - 1 - gi), np.minimum(gj, hN - 1 - gj)).ravel()
        d_hi = np.clip((fields(px, py)[0] - base) * cuts._smooth(border / 4.0), -12.0, 14.0)
        cm = lambda v: np.round(v * 100).astype(np.int64).reshape(hN, wN)
        patch = {"i0": i0, "j0": j0, "w": wN, "h": hN, "hi": cm(d_hi), "lo": cm(d_hi), "sd": np.full((hN, wN), 6000, np.int64)}
        base_g = base.reshape(hN, wN)
        # the terrain as the game has it: the heightmap at the mesh's vertices and the patch, both on the mesh's triangles
        hi_rt = lambda x, y: cuts._tri(base_g, (np.asarray(x) - DETAIL[0]) / RES - i0, (DETAIL[3] - np.asarray(y)) / RES - j0) + _field(patch, "hi", x, y)

        # ---- the check: every designed road against the terrain as it is drawn
        mesh = _rendered(patch, G)
        cx_, cy_ = [], []
        for w in W:
            p = w["p"]
            t = np.gradient(p, axis=0)
            t /= np.maximum(np.hypot(t[:, 0], t[:, 1]), 1e-9)[:, None]
            for o in (-0.95, -0.5, 0.0, 0.5, 0.95):
                q = p + np.c_[-t[:, 1], t[:, 0]] * o * w["hw"]
                cx_.append(q[:, 0]); cy_.append(q[:, 1])
        cx_, cy_ = np.concatenate(cx_), np.concatenate(cy_)
        over_road = _drawn_at(patch, mesh, cx_, cy_) - hi_rt(cx_, cy_)
        seen = np.isfinite(over_road)
        bad = seen & (over_road > 0.04)
        check = {"points": int(seen.sum()), "buried": int(bad.sum()), "worst": round(float(over_road[seen].max()), 2) if seen.any() else 0.0}

        cut["patches"].append(patch)
        datum = float(hi_rt([X.x], [X.y])[0])               # the ground at the anchor as the runtime has it: the model's datum
        R3 = lambda x, y, z: [round(float(x) - X.x, 2), round(float(y) - X.y, 2), round(float(z) - datum, 2)]

        def surface(x, y, abut=True):
            """the banks as modelled, inside I: up from the level strip at S_CUT, no higher than the ground as it was;
            that ground; and the terrain under them"""
            x, y = np.atleast_1d(np.asarray(x, np.float64)), np.atleast_1d(np.asarray(y, np.float64))
            _h, was, u, _e2 = fields(x, y, abut)
            t = hi_rt(x, y)
            return np.maximum(np.minimum(u, was), t), was, t

        # ---- the model's ground. The terrain is graded wide (the mesh needs M_SOFT of level ground beside a road); the
        # banks stand closer and steeper than that, so they are modelled over it: the bank faces inside I, and beyond
        # their tops the ground as it was (`top`), out to where the terrain comes back up to it, with a rim laid on the
        # terrain round that.
        runs = []
        for w in W:
            edge = np.flatnonzero(np.diff(np.concatenate([[False], w["bank"], [False]]).astype(np.int8)))
            runs += [LineString(w["p"][a:b]).buffer(w["hw"] + M_CUT) for a, b in zip(edge[::2], edge[1::2]) if b - a >= 2]
        floor = shapely.union_all(runs)
        surf = shapely.union_all([LineString(w["p"]).buffer(w["hw"] + 0.8, cap_style="flat") for w in W if not w["over"]])
        whole = lambda g: [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and p.area > 3.0 and p.area / p.length > 0.25]
        Is = shapely.segmentize(I, 3.5)
        mask = np.zeros(n * n, bool)
        mask[idx] = (wasR > hiR + 0.10) & ~shapely.contains(I, shapely.points(rx[idx], ry[idx]))      # (where those cuts took ground away)
        top_all = smooth(region(mask, 0.9, 12.0).buffer(0.8)).intersection(I.buffer(45.0)).difference(Is)
        # (between the carriageways there is a median, not a bank; a site whose `under` ways are two roads in cuttings
        # of their own, `median` False, has banks between them: the underpass's box and the old crossing 27 m west)
        median = shapely.Polygon()
        if site.get("median", True):
            ca, cb = (np.asarray(l.coords)[:, :2] for _q, l in un[:2])
            if np.hypot(*(ca[-1] - cb[0])) > np.hypot(*(ca[-1] - cb[-1])):
                cb = cb[::-1]
            median = shapely.Polygon(np.concatenate([ca, cb])).buffer(0)
        faces = whole(Is.difference(shapely.union_all([floor, surf, D, median])))
        tops = whole(top_all.difference(surf))
        rims = whole(top_all.buffer(RIM, quad_segs=2).simplify(0.4).difference(shapely.union_all([top_all, Is, surf])))
        # (the ground behind the banks is cut on the terrain's own triangles, so its rim lies on them exactly)
        mi, mj = np.meshgrid(np.arange(wN - 1), np.arange(hN - 1))
        mx, my = (DETAIL[0] + (i0 + mi) * RES).ravel(), (DETAIL[3] - (j0 + mj) * RES).ravel()
        cells = np.concatenate([shapely.polygons(np.stack([np.c_[mx, my], np.c_[mx + RES, my], np.c_[mx, my - RES]], axis=1)),
                                shapely.polygons(np.stack([np.c_[mx + RES, my - RES], np.c_[mx, my - RES], np.c_[mx + RES, my]], axis=1))])
        ctree = shapely.STRtree(cells)
        V: dict[tuple, int] = {}
        kinds: list[tuple[str, list[int]]] = []
        for kind, polys in (("face", faces), ("top", tops), ("rim", rims)):
            for poly in polys:
                # a bank face is ruled from its foot to its top
                pieces = [poly] if kind == "face" else [
                    q for c in ctree.query(poly, predicate="intersects")
                    for q in getattr(poly.intersection(cells[c]), "geoms", [poly.intersection(cells[c])]) if q.geom_type == "Polygon" and q.area > 0.05]
                for g in pieces:
                    for t in shapely.constrained_delaunay_triangles(g).geoms:
                        if t.geom_type == "Polygon" and t.area > 0.02:
                            kinds.append((kind, [V.setdefault((round(a, 2), round(b, 2)), len(V)) for a, b in t.exterior.coords[:3]]))
        P = np.array(list(V.keys()), np.float64).reshape(-1, 2)
        rock, grass, zv = [], [], np.zeros(0)
        if len(P):
            pt = shapely.points(P)
            zs_, was, ter = surface(P[:, 0], P[:, 1], abut=False)
            in_i = shapely.distance(I, pt) < 0.03
            out = shapely.distance(shapely.union_all([I, top_all]), pt) > 0.03          # the rim's outer edge: on the terrain
            zv = np.where(in_i, zs_, np.where(out, ter - 0.01, np.maximum(was, ter))) + 0.04
            depth = was - np.minimum(ter, was)
            for kind, ids in kinds:
                steep = kind == "face" and (zv[ids].max() - zv[ids].min()) >= 0.4 and depth[ids].mean() >= 1.0
                (rock if steep else grass).extend(ids)

        # ---- walls along the edge of I where the bank does not reach the ground: abutments, wing walls
        walls = []
        for ring in [g.exterior for g in getattr(I, "geoms", [I])] + [h for g in getattr(I, "geoms", [I]) for h in g.interiors]:
            c = shapely.get_coordinates(shapely.segmentize(ring, 1.0))
            mid = (c[:-1] + c[1:]) / 2
            nrm = np.c_[-(c[1:, 1] - c[:-1, 1]), c[1:, 0] - c[:-1, 0]]
            nrm /= np.maximum(np.hypot(nrm[:, 0], nrm[:, 1]), 1e-9)[:, None]
            flip = ~shapely.contains(I, shapely.points(mid[:, 0] + nrm[:, 0] * 0.2, mid[:, 1] + nrm[:, 1] * 0.2))
            nrm[flip] *= -1
            at_bridge = shapely.contains(D15, shapely.points(mid[:, 0], mid[:, 1]))
            if not at_bridge.any():
                continue
            h_out = fields(mid[:, 0] - nrm[:, 0] * 0.2, mid[:, 1] - nrm[:, 1] * 0.2)[1]
            e_in = surface(mid[:, 0] + nrm[:, 0] * 0.2, mid[:, 1] + nrm[:, 1] * 0.2)[0]
            for q in np.flatnonzero((h_out - e_in > 0.2) & at_bridge):
                walls.append(R3(*c[q], e_in[q] - 0.5) + R3(*c[q + 1], h_out[q] + 0.05)
                             + [round(float(nrm[q, 0]), 3), round(float(nrm[q, 1]), 3), int(D15.contains(Point(mid[q])))])

        # ---- the bridge: its deck between the abutments, beams, the piers in the median below, parapets, stairs
        zdeck = over_level                                  # (the deck's road surface is laid at the road's own level)
        deck = max(getattr(D.intersection(I.buffer(3.0)), "geoms", [D.intersection(I.buffer(3.0))]), key=lambda g: g.area)
        dc = shapely.get_coordinates(shapely.segmentize(deck.exterior, 4.0))[:-1]
        sd_ = axO.st(dc[:, 0], dc[:, 1])[0]
        s_a, s_b = float(sd_.min()), float(sd_.max())
        beams = []
        for o in np.arange(-half + 1.0, half - 0.99, 2.4):
            g = LineString(list(zip(*axO.at(sO, o)))).intersection(deck)
            if g.geom_type == "LineString" and g.length > 3:
                (a, b) = g.coords[0], g.coords[-1]
                beams.append(R3(*a, zdeck(*a)[0]) + R3(*b, zdeck(*b)[0]))
        pier = LineString(axU.p).intersection(D)
        piers = []
        if pier.geom_type == "LineString":
            for d_ in np.arange(2.5, pier.length - 2.4, 4.6):
                p = pier.interpolate(float(d_))
                piers.append(R3(p.x, p.y, hi_rt([p.x], [p.y])[0]) + [round(float(zdeck(p.x, p.y)[0]) - datum, 2)])
        rails = {}
        for name, offs, s0_, s1_ in (("outer", (half - 0.3, -(half - 0.3)), s_a - 40.0, s_b + 40.0),
                                    ("inner", tuple(math.copysign(abs(t) - hwO - 0.5, t) for t in tO), s_a - 1.0, s_b + 1.0)):
            ss = np.arange(s0_, s1_ + 0.1, 3.0)
            rails[name] = [[R3(x, y, z) for x, y, z in zip(*axO.at(ss, o), zdeck(*axO.at(ss, o)))] for o in offs]
        east = 1.0 if float(G(*axU.at(sU0, 60.0))) > float(G(*axU.at(sU0, -60.0))) else -1.0
        t_toe = max(abs(float(axU.st(near_x(l).x, near_x(l).y)[1][0])) for _q, l in un) \
            + max(ways[by_id[i]]["width"] for i in site["under"]) / 2 + M_CUT
        stairs = []
        for dirn in (1.0, -1.0):
            s = sU0
            while D25.contains(Point(*[float(v) for v in axU.at(s, east * t_toe)])) and abs(s - sU0) < 80:
                s += dirn * 0.5
            s += dirn * 1.6
            run = [axU.at(s, east * (t_toe + d_)) for d_ in np.arange(0.0, 30.0, 0.45)]
            rx_, ry_ = np.array([float(q[0]) for q in run]), np.array([float(q[1]) for q in run])
            zz, hh, _t = surface(rx_, ry_, abut=False)      # the flight lies on the bank as it is modelled
            in_i = shapely.contains(I, shapely.points(rx_, ry_))
            top = next((i for i in range(2, len(run)) if not in_i[i] or zz[i] >= hh[i] - 0.03), len(run) - 1)
            if top >= 6:
                stairs.append([R3(rx_[i], ry_[i], (zz[i] if i < top else hh[i]) + 0.05) for i in range(top + 1)])

        ground = shapely.union_all(faces + tops + rims)
        cut["earth"] += [g for g in getattr(ground, "geoms", [ground]) if g.geom_type == "Polygon"]      # (what stands there is cleared)
        span = I.buffer(DECK_BACK)                           # the deck runs on behind the abutments to where the fill is up
        for k in over_k:
            cut["over_of"][k] = (span, over_level)
        bank_m = sum(float(w["bank"].sum()) for w in W) * 2.5
        cut["sites"].append({
            "id": f"cut-{sid}", "name": site["name"], "anchor": [round(X.x, 3), round(X.y, 3)], "features": [], "footprints": [],
            "datum": round(datum, 3), "heading_under": round(math.degrees(math.atan2(*(axU.p[-1] - axU.p[0]))), 1),
            "slopes": {"v": [R3(a, b, z) for (a, b), z in zip(P, zv)], "rock": rock, "grass": grass},
            "walls": walls, "check": check,
            "bridge": {"deck": [R3(x, y, z) for (x, y), z in zip(dc, zdeck(dc[:, 0], dc[:, 1]))], "beams": beams, "piers": piers,
                       "rails": rails, "stairs": stairs},
            # the designed roads through the site (every 2.5 m: the line and its level, the half width): a model that is
            # not a bridge over the road below (the underpass's boxes) builds on them; and the links whose banks are
            # modelled (`banks`), which its banks face
            "roads": [{"id": int(ways[w["k"]]["id"]), "under": bool(w["trunk"]), "over": bool(w["over"]), "hw": round(float(w["hw"]), 2),
                       "pts": [R3(x, y, z) for (x, y), z in zip(w["p"], w["zp"]) if math.hypot(x - X.x, y - X.y) < Rb]} for w in W
                      if (w["trunk"] or w["over"] or w["banked"]) and min(math.hypot(x - X.x, y - X.y) for x, y in w["p"]) < Rb]})
        print(f"  earthworks {sid}: {len(designed)} ways designed, banks along {bank_m:.0f} m of carriageway, bridge at {zb:.1f} m over "
              f"{zb - site['clear']:.1f} m, bank faces {sum(p.area for p in faces):.0f} m2 and {sum(p.area for p in tops):.0f} m2 of ground behind them "
              f"({len(rock) // 3} rock, {len(grass) // 3} grass triangles), {len(walls)} wall pieces, patch {wN} x {hN}, ground moved "
              f"{d_hi.min():.1f} .. {d_hi.max():+.1f} m", file=sys.stderr)
        print(f"  earthworks {sid}: {check['points']} road points against the terrain as drawn: {check['buried']} under it"
              + (f", worst {check['worst']} m" if check["buried"] else ""), file=sys.stderr)


def _deck_runs(line: LineString, span, width: float) -> list[tuple[float, float]]:
    """where along an `over` way its bridge's deck is laid: from a little before the span to a little past it"""
    inside = line.intersection(span)
    segs = [g for g in getattr(inside, "geoms", [inside]) if g.geom_type == "LineString" and g.length > 1.0]
    ext = width / 4 + 3.0
    return sorted((max(0.0, line.project(Point(g.coords[0])) - ext), min(line.length, line.project(Point(g.coords[-1])) + ext)) for g in segs)


def split_over(w: dict, cs: list, span, level) -> tuple[list, list]:
    """An `over` way against the span of its bridge: its lines on the ground either side, and the bare decks across
    (line, heights at the road's own level), each a little longer than the span so a skew edge is covered."""
    line = LineString(cs)
    runs = _deck_runs(line, span, w["width"])
    if not runs:
        return [line], []
    ground, decks, at = [], [], 0.0
    for a, b in runs:
        if a - at > 0.5:
            ground.append(substring(line, at, a))
        seg = shapely.segmentize(substring(line, a, b), 6.0)
        xy = shapely.get_coordinates(seg)
        decks.append((seg, level(xy[:, 0], xy[:, 1]) + 0.15))
        at = b
    if line.length - at > 0.5:
        ground.append(substring(line, at, line.length))
    return ground, decks


def deck_points(w: dict, pts: list, span, level):
    """For the lane graph (traffic.py): a stretch of an `over` way with the heights its deck is laid at, None where it
    lies on the ground. Points are added where the deck begins and ends and every 12 m along it, so a vehicle is on the
    deck for all of it. None if the stretch has no deck."""
    line = LineString(pts)
    runs = _deck_runs(line, span, w["width"])
    if not runs:
        return None
    at = {round(line.project(Point(c)), 2) for c in pts}
    for a, b in runs:
        at |= {round(float(v), 2) for v in np.linspace(a, b, max(2, int(math.ceil((b - a) / 12.0)) + 1))}
    sv = sorted(at)
    xy = np.array([line.interpolate(v).coords[0] for v in sv])
    on = np.array([any(a - 0.02 <= v <= b + 0.02 for a, b in runs) for v in sv])
    z = level(xy[:, 0], xy[:, 1]) + 0.15
    return [tuple(c) for c in xy], [float(h) if o else None for h, o in zip(z, on)]
