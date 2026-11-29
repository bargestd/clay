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
import os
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
    # Looked at again 14 Nov (Street View Aug 2024 from the frontage road, the north mouth both ways, the satellite): the
    # hollow is the land west of the track, not a trench: the street and the track run at the foot of a crushed-rock
    # bank that rises east of the track to the N6's level (Bobby Morton Lane); west of the street the land is low and
    # flat (trucks parked on it, the frontage road a metre or two above the street), and the N6 crosses it from the
    # north-west on a crushed-rock embankment 4-5 m high. So: the ground west of the track is `low` (the street's level,
    # rising gently westward, back to the heightmap beyond the frontage road); the track is cut at the street's level
    # (`rails`: its east bank is the modelled one); the N6's embankment is modelled (`fill_face`), the terrain's fill held
    # under it (`s_fill`, `m_fill`); the frontage road is not followed as the street (`skip`). The deck stands 6.85 m
    # over the street (soffit 5.5 m, girders 1.1, slab 0.25).
    "alajo": {"name": "Alajo Bridge", "at": (187.0, -2300.0), "radius": 300.0,
              "under": [112243446, 112243446], "over": [112243430, 112243440], "clear": 6.85, "unsmear": (40.0, 200.0),
              "bump": 0.0, "deck_strips": -3.0, "approach_fill": 3.0, "over_design": True, "over_links": [515701496, 112243439],
              # (15 Nov 2026, Kobina: "fix the broken lanes from overpass to abeka junction", with Street View of the
              # embankment from Nshonma Tata Lane. Obibini Street is a one-way ramp up from the street under the bridge to
              # the N6's north-bound carriageway, on its own bank beside it (Street View Aug 2024 from the ramp): `ramps`,
              # the last metres of each named way eased up to the level of the road above beside it (it had kept the
              # street's dig, 1 m under the land, and ended 2 m under the N6 it joins: the traffic queued there). The N6
              # is designed `over_reach` metres from the crossing, not `radius` (its profile had been held level past
              # 300 m). North-west of the ramp the N6 runs along the edge of a terrace 4-6 m over Nshonma Tata Lane:
              # `low2`, the land between them at the lane's own level (`ref`, its line), the N6's embankment modelled
              # down to it (bushy grass, stone pitching and ribbed precast walls in Street View). `patch_box`: the
              # ground's patch and the bank raster cover that strip too)
              "ramps": {112243439: 160.0}, "over_reach": 640.0, "no_joints": [509880399, 112243439],
              # (`parapet`: at the bridge's north-east corner, where Bobby Morton Lane turns west onto the bridge, a curved
              # concrete wall with posters stands at the back of a raised strip round the inside of the turn, from the
              # deck's corner, the bank to the track falling away behind it (Street View from Bobby Morton Lane, and
              # Kobina's two of 15 Nov 2026 from the turn and the bridge's walk). The wall's line: the two roads'
              # outline `back` metres past their edges, its inside corner rounded `round`, from `from` to `to`; the
              # east approach's fill stops at it)
              # (Kobina, 17 Nov 2026: the pavement inside the curved wall runs on along the bridge's edge to the deck's
              # end, where a sunken wedge between two walls had been: "this area doesn't exist ... the area marked blue
              # is side walk pavement and the green area is connected". `walk_from`: the deck's corner on the N6's
              # edge; from it the walk runs straight on along the bridge's edge to the curved wall, its low wall on the
              # deck's parapet line, a metal barrier on its outer edge (Street View), the tall wall from `from`)
              "parapet": {"ways": [515701496, 448191204], "back": 2.9, "low": 0.8, "round": 7.0,
                          "from": (207.4, -2307.4), "to": (223.0, -2284.0), "walk_from": (202.7, -2300.7),
                          # (the bridge's other corner at that end, south of the N6 (Kobina: "the opposite side has a similar
                          # problem"): the walk on from the deck's corner along the road's edge to where the ground comes
                          # up to it, no tall wall)
                          "more": [{"ways": [512647408, 515909394, 112243440], "back": 2.9, "low": 0.8, "round": 7.0,
                                    "from": (199.0, -2349.0), "to": (199.0, -2361.0), "walk_from": (193.7, -2339.7), "tall": False}]},
              "low2": {"poly": [(163.8, -2164.4), (152.5, -2152.0), (142.0, -2142.4), (118.8, -2116.4), (85.3, -2067.7),
                                (88.2, -2067.3), (66.3, -2015.8), (40.8, -1966.5), (14.2, -1921.1), (-67.2, -1801.4),
                                (-118.5, -1730.0), (-86.2, -1733.5), (-44.5, -1799.0), (0.7, -1881.4), (21.4, -1914.3),
                                (88.9, -1998.9), (124.3, -2047.8), (148.2, -2078.6), (162.7, -2093.0), (184.7, -2110.0),
                                (211.6, -2133.2), (206.0, -2165.0)],
                       "ref": [(-88.7, -1735.1), (-47.1, -1800.5), (-39.2, -1814.4), (-14.4, -1861.0), (-1.9, -1882.9),
                               (19.0, -1916.0), (50.1, -1954.7), (62.9, -1970.8), (86.5, -2000.8), (121.9, -2049.6),
                               (145.9, -2080.6), (160.7, -2095.3), (166.5, -2099.7), (182.8, -2112.3), (196.0, -2123.2),
                               (201.8, -2128.5), (216.1, -2141.3)],
                       "above": 0.15, "slope": 0.01, "most": 0.3, "smooth": 20.0, "feather": 8.0, "clear": 6.0, "wall_least": 0.6,
                       # (how far the lane's land lies under the N6 north-bound (`top`): read from Street View Aug 2024 at
                       # metres along the lane from Alajo Junction (the heightmap has the lane 2 m too high by the walls,
                       # 4.5 m in Street View); and the land on past the lane, `far` metres, at most at that level)
                       "top": 509880399, "pair": [509880399, 509866858], "drop": [(0.0, 6.0), (100.0, 6.0), (201.0, 5.0), (251.0, 5.0), (309.0, 4.5),
                                                  (359.0, 4.5), (409.0, 5.0), (459.0, 5.5), (509.0, 5.0), (560.0, 5.0)],
                       "far": 22.0, "far_feather": 14.0},
              "patch_box": (-175.0, -2600.0, 487.0, -1680.0), "junction_smooth": {"r": 95.0, "rail_clear": 16.0, "bridge_clear": 6.0, "feather": 10.0, "iters": 4}, "dig": 5.25, "dig_flat": 40.0, "dig_grade": 0.02, "banks": [], "skip": [112243445],
              "low": {"poly": [(70.0, -2165.0), (206.0, -2165.0), (208.6, -2209.4), (206.8, -2243.3), (201.6, -2274.2),
                               (196.1, -2296.7), (187.8, -2332.6), (166.0, -2420.0), (153.0, -2475.0), (112.0, -2475.0),
                               (124.0, -2420.0), (93.0, -2235.0), (70.0, -2165.0)],
                      # (east of the track nothing is lowered: the plateau the bank climbs to)
                      "hard": [(121.6, -2596.0), (187.8, -2332.6), (196.1, -2296.7), (201.6, -2274.2), (205.1, -2256.7),
                               (206.8, -2243.3), (207.6, -2229.5), (208.6, -2209.4), (208.8, -2188.8), (207.3, -2166.7),
                               (205.0, -2147.9), (201.8, -2128.5)],
                      "hard_off": 2.5, "above": 0.3, "slope": 0.03, "most": 2.5, "feather": 60.0},
              "rails": [{"hw": 1.6, "soft": 11.5, "s_soft": 2.0, "soft_near": 3.0, "near": 8.0, "line": [(150.0, -2480.0), (187.8, -2332.6), (196.1, -2296.7), (201.6, -2274.2),
                                             (205.1, -2256.7), (206.8, -2243.3), (207.6, -2229.5), (208.6, -2209.4),
                                             (208.8, -2188.8), (207.3, -2166.7)]}],
              "s_fill": 1 / 1.5, "m_fill": -6.0, "fill_in": 1.0, "fill_face": (1 / 1.5, 1.8), "terrain": 120.0,
              # (OSM's bridges at the junction south-east of it, all at grade: the N6's north-bound carriageway and Bobby
              # Morton Lane's links; the solver had lifted them on walled ramps)
              "unbridge": [510503531, 527120014, 515701497, 112243434, 327510630, 512647406, 515701496, 327510635, 515701498,
                           448191204, 111545000, 659873373],
              # (the junction's roads designed from the N6 to the plateau, not left to the solver over the track's cut)
              "design": [510503531, 527120014, 515701497, 112243434, 327510630, 512647406, 515701496, 327510635, 515701498,
                         448191204, 111545000, 659873373]},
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
# roads laid as bare decks over a site's modelled embankment (`no_joints`): no expansion joint across them (roads.py
# deck_joints): a road on fill has none; they had joints every 100 m along the N6 north-west of Alajo
NO_JOINTS = {wid for s in SITES.values() for wid in s.get("no_joints", [])}
# ways OSM maps as tunnels that a site digs a road for (the roads stage keeps them: roads.py way_pieces)
KEEP = {wid for s in SITES.values() for wid in s.get("keep", [])}
DIG_FLAT, DIG_GRADE = 20.0, 0.04  # a dug road below: level under the bridge and this far either side, then up at this grade
DECK_ON_GROUND = 0.03   # a bare deck laid on the ground: its line is level + 0.15 (split_over), drawn DECK_DROP 0.1 under
                        # it (src/gen/roadKinds.ts), so 2 cm over the terrain, where the game keeps an absolute deck
_STATE: dict[str, dict] = {}


def _soft(c, a: float, b: float):
    """c where it is more than b, nothing where less than a: small cuts and fills follow the land as it is"""
    return np.maximum(c, 0.0) * cuts._smooth((c - a) / (b - a))


def _avg(v: np.ndarray, k: int) -> np.ndarray:
    pad = np.concatenate([np.full(k, v[0]), v, np.full(k, v[-1])])
    return np.convolve(pad, np.ones(2 * k + 1) / (2 * k + 1), mode="valid")


def _chains(ways, by_id, by_node, seeds, reach, skip=()):
    out = []
    no = {by_id[i] for i in skip if i in by_id}            # (ways the chain is not followed onto: a site's `skip`)
    for i in seeds:
        seq = cuts._chain(ways, by_node, by_id[i], no, reach)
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
        for i in site.get("unbridge", ()):                  # (ways OSM maps as bridges that are on the ground)
            if i in by_id:
                ways[by_id[i]].update(bridge=False, layer=0)
        over = {k for seq, _ in _chains(ways, by_id, by_node, site["over"], max(site["radius"], site.get("over_reach", 0.0)) + 300.0)
                for k, _f in seq}
        under = {k for seq, _ in _chains(ways, by_id, by_node, site["under"], site["radius"] + 300.0, site.get("skip", ())) for k, _f in seq}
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


def _graded(patch: dict, x, y) -> np.ndarray:
    """the grading at points: `lo` inside a step (sd < 0), `hi` outside (the vertex snap left out: about the line only)"""
    return np.where(_field(patch, "sd", x, y) < 0.0, _field(patch, "lo", x, y), _field(patch, "hi", x, y))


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
    if os.environ.get("EARTHWORKS_DUMP"):              # (scratch: the inputs, to run this alone: alajo/ewharness.py)
        import pickle
        with open(os.environ["EARTHWORKS_DUMP"], "wb") as f_:
            pickle.dump({"ways": ways, "dtm": dtm, "state": _STATE}, f_)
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
        # (and its own fills in the terrain: a fill the model draws steeper is held under it, its shoulder inside the
        # road, a mesh cell nearer than the model's: Alajo's embankment)
        S_FILL_, M_FILL_ = float(site.get("s_fill", S_FILL)), float(site.get("m_fill", M_FILL))      # (in `low` only)
        FILL_IN = site.get("fill_in")
        at = Point(ox, oy)
        un = _chains(ways, by_id, by_node, site["under"], Rb + 300.0, site.get("skip", ()))
        RO = max(Rb, float(site.get("over_reach", 0.0)))   # (how far from the crossing the roads above are designed)
        ov = _chains(ways, by_id, by_node, site["over"], RO + 300.0)
        axU, axO = cuts.Axis(cuts.midline(un[0][1], un[1][1])), cuts.Axis(cuts.midline(ov[0][1], ov[1][1]))
        X = LineString(axU.p).intersection(LineString(axO.p))
        X = X if X.geom_type == "Point" else list(X.geoms)[0]
        sU0, sO0 = float(axU.st(X.x, X.y)[0][0]), float(axO.st(X.x, X.y)[0][0])
        B, Lun = site["unsmear"]

        low = site.get("low")
        low_fill = None
        if low:
            low_poly = shapely.Polygon(low["poly"]).buffer(0)
            # (the hard line `hard_off` metres to its left: a track drawn as it is stays on the plateau's side, cut into it)
            hard = LineString(low["hard"]).offset_curve(float(low.get("hard_off", 0.0))) if low.get("hard_off") else LineString(low["hard"])
            shapely.prepare(low_poly)
            if site.get("fill_face"):                      # (where the model draws the road above's embankment)
                low_fill = low_poly.buffer(float(low["feather"]) * 0.75).difference(hard.buffer(-600.0, single_sided=True))
                shapely.prepare(low_fill)
        low2 = site.get("low2")
        strip_top = lane_zone = None
        if low2:
            low2_poly = shapely.Polygon(low2["poly"]).buffer(0)
            shapely.prepare(low2_poly)
            ref2 = LineString(low2["ref"])
            sr2 = np.arange(0.0, ref2.length + 0.1, 2.5)
            xy2 = shapely.get_coordinates(shapely.line_interpolate_point(ref2, sr2))
            k2 = max(1, int(round(float(low2.get("smooth", 40.0)) / 2.5)))
            zr2 = _avg(G(xy2[:, 0], xy2[:, 1]), k2)         # (the lane's own level, smoothed along it)
            if low2.get("top") is not None and low2["top"] in by_id:
                # (and never less far under the road above than Street View has it: `drop`, by metres from the lane's
                # south-east end; the road's level there the heightmap's at its nearest point, smoothed)
                tl_ = ways[by_id[low2["top"]]]["line"]
                np_ = shapely.get_coordinates(shapely.shortest_line(shapely.points(xy2[:, 0], xy2[:, 1]), tl_))[1::2]
                zt2 = _avg(G(np_[:, 0], np_[:, 1]), k2)
                dr_ = np.array(low2["drop"], np.float64)
                zr2 = np.minimum(zr2, zt2 - np.interp(ref2.length - sr2, dr_[:, 0], dr_[:, 1]))
            far2 = ref2.buffer(float(low2["far"]), single_sided=True) if low2.get("far") else None      # (the lane's far side)
            strip_top = low2_poly.buffer(14.0) if low2.get("top") is not None else None
            if strip_top is not None:
                shapely.prepare(strip_top)
            # (and nearer the lane than its clearance and a mesh cell more, no road's fill at all: a vertex held at the
            # N6's level within a cell behind a retaining wall ran its triangle down past the wall, dirt heaped against
            # it up to 3 m)
            lane_zone = ref2.buffer(float(low2.get("clear", 6.0)) + 9.0).intersection(strip_top) if strip_top is not None else None
            if lane_zone is not None:
                shapely.prepare(lane_zone)

            def lvl2(x, y):
                """the lane's land at points: its level by the nearest point of the lane, a little up away from it"""
                pts_ = shapely.points(x, y)
                return (np.interp(shapely.line_locate_point(ref2, pts_), sr2, zr2) + float(low2["above"])
                        + np.minimum(float(low2["slope"]) * shapely.distance(ref2, pts_), float(low2["most"])))
            if far2 is not None:
                shapely.prepare(far2)
            if low_fill is not None:
                low_fill = low_fill.union(low2_poly.buffer(1.0))
                shapely.prepare(low_fill)
        # (`fill_wide`: on the high ground's side of the hard line the roads above get a level shoulder that wide before
        # their fill slopes away: a road a metre or two over that ground is laid on terrain raised broadly enough for
        # the mesh's 7.8 m cells to draw it, where a narrow fill came out under the road and the deck ended in a step)
        FILL_WIDE, plateau = site.get("fill_wide"), None
        if low:                                         # (the high ground's side of the hard line: `fill_wide`, `rails` "soft")
            plateau = hard.buffer(-600.0, single_sided=True)
            shapely.prepare(plateau)

        def Gp(x, y, l2=True):
            """the ground as it was: the heightmap, bridged straight across the corridor of the road below; where the
            site says the land is `low` (the heightmap's 30 m cells smooth a hollow away), at the road below's level and a
            little over it, back to the heightmap round it, never on the far side of its `hard` line"""
            x, y = np.atleast_1d(np.asarray(x, np.float64)), np.atleast_1d(np.asarray(y, np.float64))
            g = G(x, y)
            s, t = axU.st(x, y)
            m = (np.abs(t) < B) & (np.abs(s - sU0) < Lun + 100.0)
            if m.any():
                ga, gb = G(*axU.at(s[m], -B)), G(*axU.at(s[m], B))
                lin = ga + (gb - ga) * (t[m] + B) / (2 * B)
                g[m] += (lin - g[m]) * (1 - cuts._smooth((np.abs(s[m] - sU0) - Lun) / 100.0))
            if low:
                pts = shapely.points(x, y)
                d = shapely.distance(low_poly, pts)
                wgt = 1.0 - cuts._smooth(d / float(low["feather"]))
                # (which side of the hard line: it is drawn with the plateau on its right)
                hs = shapely.line_locate_point(hard, pts)
                a = shapely.get_coordinates(shapely.line_interpolate_point(hard, np.maximum(hs - 0.5, 0.0)))
                b = shapely.get_coordinates(shapely.line_interpolate_point(hard, np.minimum(hs + 0.5, hard.length)))
                cross = (b[:, 0] - a[:, 0]) * (y - a[:, 1]) - (b[:, 1] - a[:, 1]) * (x - a[:, 0])
                wgt = np.where(cross < 0.0, 0.0, wgt)
                if wgt.any():
                    zl = np.interp(s, stU, zU) + float(low["above"]) + np.minimum(float(low["slope"]) * np.abs(t), float(low["most"]))
                    g = g + (np.minimum(g, zl) - g) * wgt
            if low2 and l2:
                pts = shapely.points(x, y)
                d2 = shapely.distance(low2_poly, pts)
                w2 = 1.0 - cuts._smooth(d2 / float(low2["feather"]))
                if far2 is not None:
                    w2 = np.maximum(w2, 1.0 - cuts._smooth(shapely.distance(far2, pts) / float(low2["far_feather"])))
                if w2.any():
                    g = g + (np.minimum(g, lvl2(x, y)) - g) * w2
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
        stO = np.arange(sO0 - RO, sO0 + RO + 1, 10.0)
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
                    if k in designed or at.distance(ways[k]["line"]) > (RO if over else Rb):
                        continue
                    pts, _s = cuts._sample(ways[k]["line"], 2.5)
                    add(k, pts, np.interp(ax.st(pts[:, 0], pts[:, 1])[0], st, zz), over)
        # a railway beside the road below (`rails`): laid at that road's level where it passes, its banks modelled as the
        # road's are (Alajo: the track beside Obibini Street, the crushed-rock bank east of it)
        for r in site.get("rails", []):
            pts, _s = cuts._sample(LineString(r["line"]), 2.5)
            W.append({"k": None, "p": pts, "z": np.interp(axU.st(pts[:, 0], pts[:, 1])[0], stU, zU), "hw": float(r["hw"]),
                      "over": False, "rail": True, "soft": float(r.get("soft", M_SOFT)),
                      **{k_: float(r[k_]) for k_ in ("s_soft", "soft_near", "near") if k_ in r}})
        over_k = {k for seq, _l in ov for k, _f in seq if k in designed}
        trunk_k = {k for seq, _l in un for k, _f in seq if k in designed}
        forced = {by_id[i] for i in site.get("design", ()) if i in by_id}      # (roads designed whatever their class)
        cand = [k for k, w in enumerate(ways) if k not in designed and (w["cls"] in LINKS or k in forced) and not w["bridge"]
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
        # (`over_links`: links designed with the bridge that join a road above where it comes off the slab, over the
        # ground behind the abutment: laid as the roads above are, decks where they stand over the terrain, walled; on the
        # ground they had dived into the low ground in front of the abutment)
        ol_ids = set(site.get("over_links", ()))
        for w in W:
            if w["k"] is not None and ways[w["k"]]["id"] in ol_ids:
                w["over"] = True
                over_k.add(w["k"])
        def over_ground(o):
            """the land as it was under a road above (`low2` left out)"""
            return Gp(o["p"][:, 0], o["p"][:, 1], l2=False)

        # (`low2` "pair": along the strip the first road above is laid no lower than the second beside it (the N6's
        # two carriageways one level, as they are; the land rising across them had the north-bound, a flat deck there,
        # 0.9 m under the median's ground at its edge). The second's level: its design or its land, whichever higher)
        pair_ = low2.get("pair") if low2 else None
        pz_ = None
        if pair_:
            wa_ = [w for w in W if w["k"] is not None and ways[w["k"]]["id"] == pair_[0]]
            wb_ = [w for w in W if w["k"] is not None and ways[w["k"]]["id"] == pair_[1]]
            if wa_ and wb_:
                wa_, wb_ = wa_[0], wb_[0]
                d_, z_, _j = _near(wb_["p"], np.maximum(wb_["z"], over_ground(wb_)), wa_["p"][:, 0], wa_["p"][:, 1])
                in_ = shapely.contains(low2_poly.buffer(30.0), shapely.points(wa_["p"][:, 0], wa_["p"][:, 1])) & (d_ < 40.0)
                # (eased in and out over 40 m where the strip begins and ends)
                s_ = np.r_[0.0, np.cumsum(np.hypot(*np.diff(wa_["p"], axis=0).T))]
                wgt_ = np.zeros(len(s_))
                if in_.any():
                    sa_, sb_ = s_[in_].min(), s_[in_].max()
                    wgt_ = np.clip(np.minimum(s_ - sa_, sb_ - s_) / 40.0 + 0.5, 0.0, 1.0) * ((s_ >= sa_ - 20) & (s_ <= sb_ + 20))
                pz_ = (id(wa_), z_, wgt_)
        # (`ramps`: the last metres of each named way eased into the level of the road above nearest it (that road's
        # design or its land, whichever is higher, as its own level comes out below), so it joins that road at its level)
        ramps_ = {int(i): float(v) for i, v in site.get("ramps", {}).items()}
        ramp_b = {}
        for w in W:
            if w["k"] is None or w.get("rail") or ways[w["k"]]["id"] not in ramps_:
                continue
            L_ = ramps_[ways[w["k"]]["id"]]
            p_ = w["p"]
            s_ = np.r_[0.0, np.cumsum(np.hypot(*np.diff(p_, axis=0).T))]
            best_, zn_ = np.full(len(p_), np.inf), np.zeros(len(p_))
            for o in W:
                if o is w or not o["over"] or o.get("rail") or o["k"] is None or ways[o["k"]]["id"] in ramps_:
                    continue
                zo_ = np.maximum(o["z"], over_ground(o))
                if pz_ is not None and id(o) == pz_[0]:
                    zo_ = np.maximum(zo_, zo_ + (pz_[1] - zo_) * pz_[2])
                d_, z_, _j = _near(o["p"], zo_, p_[:, 0], p_[:, 1])
                k_ = d_ < best_
                best_[k_], zn_[k_] = d_[k_], z_[k_]
            t_ = np.clip((s_ - (s_[-1] - L_)) / L_, 0.0, 1.0)
            b_ = t_ * t_ * (3.0 - 2.0 * t_)
            ramp_b[id(w)] = (b_, zn_)
            w["z"] = w["z"] + (zn_ - w["z"]) * b_
            if os.environ.get("EARTHWORKS_DEBUG"):
                print(f"  earthworks {sid}: ramp {ways[w['k']]['id']}: ends at {w['z'][-1]:.2f} (the road above {zn_[-1]:.2f}, "
                      f"{best_[-1]:.1f} m off), from {s_[-1] - L_:.0f} m of {s_[-1]:.0f}", file=sys.stderr)
        for w in W:
            # (a road above stands on the land as it was: `low2` lowers the land beside it, which its own level does not follow)
            gp = over_ground(w) if w["over"] else Gp(w["p"][:, 0], w["p"][:, 1])
            if pz_ is not None and id(w) == pz_[0]:
                gp = np.maximum(gp, gp + (pz_[1] - gp) * pz_[2])
            c = gp - w["z"]
            sc = np.zeros(len(c)) if w["over"] else _soft(c, 0.8, 2.0)
            if id(w) in ramp_b:                             # (a ramp: the street it comes up from, banks and all, till it rises)
                sc = np.where(ramp_b[id(w)][0] > 0.0, 0.0, _soft(c, 0.8, 2.0))
            w["zp"] = w["z"] if w.get("rail") else gp - sc + _soft(-c, 0.3, 1.0)        # small cuts and fills follow the land
            if site.get("over_design") and w["k"] not in trunk_k and not w.get("rail"):
                # (`over_design`: the roads above and the links designed with them keep their profile wherever it stands
                # over the land. Small fills followed each road's own land, and at Alajo's junction the two carriageways
                # came out half a metre apart and the links at the land's level: their level ground held the junction down
                # and the north-bound carriageway ran on over it as a bare deck, the crossing traffic inside it)
                w["zp"] = np.maximum(w["z"], gp)
            if id(w) in ramp_b:                             # (and exactly at the road above's level where it joins it)
                b_, zn_ = ramp_b[id(w)]
                w["zp"] = w["zp"] + (zn_ - w["zp"]) * b_
            w["trunk"] = w["k"] in trunk_k
            # where the banks are modelled: the road below and the links named, where they are cut, about the crossing
            w["banked"] = w["trunk"] or bool(w.get("rail")) or ways[w["k"]]["id"] in site.get("banks", ())
            w["bank"] = (sc >= 0.02) & w["banked"] & (np.hypot(w["p"][:, 0] - ox, w["p"][:, 1] - oy) < 0.6 * Rb)
            w["box"] = (w["p"][:, 0].min(), w["p"][:, 1].min(), w["p"][:, 0].max(), w["p"][:, 1].max())
        over_w = [w for w in W if w["over"]]
        if os.environ.get("EARTHWORKS_PROBE") and sid == "alajo":
            px_, py_ = (float(v) for v in os.environ["EARTHWORKS_PROBE"].split(","))
            for w in W:
                d_, z_, _j = _near(w["p"], w["zp"], np.array([px_]), np.array([py_]))
                ed_ = float(d_[0]) - w["hw"]
                if ed_ < 40:
                    nm = "rail" if w.get("rail") else ways[w["k"]]["id"]
                    print(f"  probe: {nm} over={w['over']} trunk={w['trunk']} banked={w['banked']} ed {ed_:.1f} zp {float(z_[0]):.2f} "
                          f"cut {float(z_[0]) + S_SOFT * max(0.0, ed_ - M_SOFT):.2f} fill {float(z_[0]) - S_FILL * max(0.0, ed_ - M_FILL):.2f}", file=sys.stderr)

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

        # (a track's wide level margin (`rails` "soft") is kept off the roads beside the bridge that are not on it: within
        # `rails` "near" metres of the links designed with the bridge its narrow one ("soft_near"), or the mesh's cells,
        # smearing its rise, held their ground down and the roads there stood over it as bare decks (Alajo's junction, 18 m
        # from the track at the deck's corner, the crossing traffic inside them))
        near_j = None
        if any(w.get("rail") and w.get("near") for w in W):
            nr_ = max(float(w.get("near", 0.0)) for w in W if w.get("rail"))
            near_j = shapely.union_all([LineString(w["p"]).buffer(w["hw"] + nr_) for w in W
                                        if w["k"] not in trunk_k and not w.get("rail") and not w["over"]]).difference(D)
            shapely.prepare(near_j)
            if os.environ.get("EARTHWORKS_PROBE") and sid == "alajo":
                for pp_ in ((200.8, -2296.0), (201.2, -2300.0), (199.5, -2292.0), (205.8, -2341.5)):
                    print(f"  probe zone {pp_}: near_j {near_j.contains(Point(*pp_))} D {D.contains(Point(*pp_))}", file=sys.stderr)

        def fields(px, py, abut=True, wide=False):
            """At points: `hi`, the terrain (the ground with the fill on it and every cut in it, graded as the mesh can
            draw it); `was`, the same without the cuts of the roads whose banks are modelled (the ground those banks
            stand in); U, the banks' surface (inf where none is near) and e, metres beyond their level strip."""
            px, py = np.atleast_1d(np.asarray(px, np.float64)).ravel(), np.atleast_1d(np.asarray(py, np.float64)).ravel()
            n = len(px)
            lower, eF, f_over = np.full(n, -np.inf), np.full(n, np.inf), np.zeros(n, bool)
            up_o, e_o = np.full(n, np.inf), np.full(n, np.inf)          # the other roads' cuts
            up_t, e_t, t_own = np.full(n, np.inf), np.full(n, np.inf), np.zeros(n, bool)      # the cuts of the roads with modelled banks
            soft_t = np.full(n, M_SOFT)                  # (each of those cuts' level ground: a track's may be narrower, `rails` "soft")
            U, e = np.full(n, np.inf), np.full(n, np.inf)
            in_low = shapely.contains(low_fill, shapely.points(px, py)) if low_fill is not None else np.zeros(n, bool)
            on_high = shapely.contains(plateau, shapely.points(px, py)) if plateau is not None else np.zeros(n, bool)
            by_j = shapely.contains(near_j, shapely.points(px, py)) if near_j is not None and not wide else np.zeros(n, bool)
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
                    if w["over"] and FILL_IN is not None:
                        # (where the model draws the embankment: the terrain's fill under it, the road's own corridor
                        # and its median level)
                        il = in_low[qq]
                        v = np.where(il, np.where(ed <= FILL_IN, z, z - S_FILL_ * np.maximum(0.0, ed - M_FILL_)), v)
                    if lane_zone is not None:
                        v = np.where(shapely.contains(lane_zone, shapely.points(px[qq], py[qq])), -np.inf, v)
                    if strip_top is not None and w["k"] is not None and ways[w["k"]]["id"] in (low2["top"], *site.get("ramps", {})):
                        # (`low2`: the road above over the strip is a deck there; under its outer edge the ground held at
                        # its level ran down to the lane's land across the mesh's cells, ridges before the walls)
                        v = np.where(shapely.contains(strip_top, shapely.points(px[qq], py[qq])), -np.inf, v)
                    if w["over"] and plateau is not None and FILL_WIDE is not None:
                        oh = on_high[qq]
                        v = np.where(oh, z - S_FILL * np.maximum(0.0, ed - float(FILL_WIDE)), v)
                    k = v > lower[qq]
                    lower[qq[k]], eF[qq[k]], f_over[qq[k]] = v[k], ed[k], w["over"]
                    # (a track's own level margin, `rails` "soft", on the high ground's side only: on the low side it
                    # keeps the wide one, or the ground rises under the bridge between the track and the street)
                    if w.get("rail"):
                        wide_ = on_high[qq] & ~by_j[qq]
                        sw = np.where(wide_, float(w.get("soft", M_SOFT)), np.where(on_high[qq], float(w.get("soft_near", M_SOFT)), M_SOFT))
                    else:
                        sw = np.full(len(qq), M_SOFT)
                    # (a track's own slope past that margin on the high side, `rails` "s_soft": steep, so a wide level margin
                    # does not reach the junction beyond it)
                    ss = np.where(on_high[qq] & ~by_j[qq], float(w.get("s_soft", S_SOFT)), S_SOFT) if w.get("rail") else S_SOFT
                    v = z + ss * np.maximum(0.0, ed - sw)
                    if w["banked"]:
                        k = v < up_t[qq]
                        # (a railway beside the road below keeps its level ground as that road does: under the bridge
                        # the road above's fill does not run over it)
                        up_t[qq[k]], e_t[qq[k]], t_own[qq[k]] = v[k], ed[k], w["trunk"] or bool(w.get("rail"))
                        soft_t[qq[k]] = sw[k]
                        bank = w["bank"][np.clip(np.rint(j[m]).astype(np.int64), 0, len(w["bank"]) - 1)]
                        v = z + S_CUT * np.maximum(0.0, ed - M_CUT)
                        k = bank & (v < U[qq])
                        U[qq[k]] = v[k]
                        e[qq[bank]] = np.minimum(e[qq[bank]], ed[bank] - M_CUT)
                    else:
                        k = v < up_o[qq]
                        up_o[qq[k]], e_o[qq[k]] = v[k], ed[k]

            def cut_into(h, up, ec, own, soft=M_SOFT):
                """ground h with a cut in it. Where a fill stands higher than the cut allows, each road keeps its own
                level and the ground between goes from one to the other; a road below a bridge keeps all its level
                ground (`own`), the fill behind the abutments beginning past it."""
                ec = np.maximum(np.nan_to_num(ec, posinf=1e6) - np.where(own & f_over, soft, 0.0), 0.0)
                ef = np.maximum(np.nan_to_num(eF, posinf=1e6), 0.0)
                clash = np.isfinite(up) & (lower > up)
                f = np.nan_to_num(up, posinf=0.0)
                mix = np.where(clash, f + (np.nan_to_num(lower, neginf=0.0) - f) * cuts._smooth(ec / (ec + ef + 1e-6)), up)
                return np.where(up < h, mix, h)
            was = cut_into(np.maximum(Gp(px, py), lower), up_o, e_o, np.zeros(n, bool))
            hi = cut_into(was, up_t, e_t, t_own, soft_t)
            if abut:                                        # under the bridge: up to the abutments
                U = np.where(shapely.contains(D, shapely.points(px, py)) & (e > 0.3), np.inf, U)
            return hi, was, U, e

        # ---- the region the banks take (I): the level strips and the banks up to the ground as it was, from a raster
        # (on the site's square, or `patch_box` with it: the ground the site shapes reaches out along a road above)
        bx0_, by0_, bx1_, by1_ = ox - Rb, oy - Rb, ox + Rb, oy + Rb
        if site.get("patch_box"):
            pb_ = [float(v) for v in site["patch_box"]]
            bx0_, by0_, bx1_, by1_ = min(bx0_, pb_[0]), min(by0_, pb_[1]), max(bx1_, pb_[2]), max(by1_, pb_[3])
        nrx, nry = int((bx1_ - bx0_) / RASTER), int((by1_ - by0_) / RASTER)
        ri, rj = np.meshgrid(np.arange(nrx), np.arange(nry))
        rx, ry = (bx0_ + RASTER * (ri + 0.5)).ravel(), (by1_ - RASTER * (rj + 0.5)).ravel()
        from rasterio import features
        from rasterio.transform import from_origin
        tf = from_origin(bx0_, by1_, RASTER, RASTER)
        trunk_line = shapely.union_all([LineString(w["p"]) if w.get("rail") else ways[w["k"]]["line"] for w in W if w["banked"]])

        def region(mask, close, least):
            mask = mask.reshape(nry, nrx)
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
        mask = np.zeros(nrx * nry, bool)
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
        i0 = int(math.floor((bx0_ - DETAIL[0]) / RES)); i1 = int(math.ceil((bx1_ - DETAIL[0]) / RES))
        j0 = int(math.floor((DETAIL[3] - by1_) / RES)); j1 = int(math.ceil((DETAIL[3] - by0_) / RES))
        wN, hN = i1 - i0 + 1, j1 - j0 + 1
        gi, gj = np.meshgrid(np.arange(wN), np.arange(hN))
        px, py = (DETAIL[0] + (i0 + gi) * RES).ravel(), (DETAIL[3] - (j0 + gj) * RES).ravel()
        base = G(px, py)
        border = np.minimum(np.minimum(gi, wN - 1 - gi), np.minimum(gj, hN - 1 - gj)).ravel()
        d_hi = np.clip((fields(px, py)[0] - base) * cuts._smooth(border / 4.0), -12.0, 14.0)
        sj = site.get("junction_smooth")
        if sj:
            # (`junction_smooth`: the junction's ground, graded on the mesh's 7.8 m triangles, folded along their edges (a
            # bowl dug 0.4-0.5 m with sharp rims): a 4 m chord stood 11-17 cm over the ground at the folds, and the traffic,
            # which takes a road's height every 4 m and runs straight between, sank into the road there. The ground as
            # graded is blurred (binomial 3 x 3, `iters` times) inside `r` of the crossing, clear of the track's cutting
            # (`rail_clear` from the rails) and the bridge (`bridge_clear` round its deck), feathered over `feather` m)
            q_ = shapely.points(px, py)
            keep_ = shapely.union_all([LineString(r["line"]).buffer(float(sj["rail_clear"])) for r in site.get("rails", [])]
                                      + [D.buffer(float(sj["bridge_clear"]))])
            zone_j = X.buffer(float(sj["r"])).difference(keep_)
            inside_ = shapely.contains(zone_j, q_)
            wj = np.where(inside_, cuts._smooth(shapely.distance(zone_j.boundary, q_) / float(sj["feather"])), 0.0).reshape(hN, wN)
            s_ = (base + d_hi).reshape(hN, wN)
            for _ in range(int(sj.get("iters", 3))):
                p_ = np.pad(s_, 1, mode="edge")
                bl = (p_[:-2, :-2] + 2 * p_[:-2, 1:-1] + p_[:-2, 2:] + 2 * p_[1:-1, :-2] + 4 * p_[1:-1, 1:-1] + 2 * p_[1:-1, 2:]
                      + p_[2:, :-2] + 2 * p_[2:, 1:-1] + p_[2:, 2:]) / 16.0
                s_ = s_ + wj * (bl - s_)
            d_new = np.clip(s_.ravel() - base, -12.0, 14.0)
            if os.environ.get("EARTHWORKS_DEBUG"):
                ch = np.abs(d_new - d_hi)
                print(f"  earthworks {sid}: junction smoothed: {int((wj > 0).sum())} vertices, moved up to {ch.max():.2f} m "
                      f"(mean {ch[wj.ravel() > 0].mean() if (wj > 0).any() else 0:.2f})", file=sys.stderr)
            d_hi = d_new
        cm = lambda v: np.round(v * 100).astype(np.int64).reshape(hN, wN)
        d_lo, sd_ = d_hi, np.full(len(px), 60.0)
        if site.get("step_under") is not None and site.get("rails"):
            # (`step_under`: under the bridge the track keeps its level ground right to the east abutment's face (M_CUT
            # past its edge), and the ground behind the face stands up in a step `step_under` metres behind it, the
            # abutment hiding it. With the track's narrow level margin the mesh's 7.8 m cells ramped up from the rails:
            # a mound in the track's opening in front of the abutment (Street View sv02: level to the wall). Inside, the
            # ground is graded with the wide margin all along the track (the rock's toe stands on that line too: a dirt ramp
            # came up in front of it), so
            # the step (the vertices snapped onto its line, as a cutting's walls are) is only along the face line: on
            # every other edge of the region the two are the same and nothing moves. A region with its edges across the
            # bank (the deck's own edges) dragged the bank's height onto the track, up to 1.8 m; lowering the banks' whole
            # region with a fade dug pits beside the junction.)
            off = M_CUT + float(site["step_under"])
            q_ = shapely.points(px, py)
            # (the inside ground counts only inside the region and on its line, where a vertex snapped from either side
            # takes it: so it is the wide margin's everywhere but towards the band's ends, where it comes back to the
            # other's and nothing moves; faded by the deck and banks alone, the line took the bank's height a cell out and
            # the vertices snapped from the track carried it over the rails, 0.7 m)
            wgt = 1.0 - cuts._smooth((np.hypot(px - X.x, py - X.y) - (Rb - 90.0)) / 40.0)
            d_wide = np.clip((fields(px, py, wide=True)[0] - base) * cuts._smooth(border / 4.0), -12.0, 14.0)
            d_lo = d_hi + wgt * np.minimum(d_wide - d_hi, 0.0)
            band = []
            for r in site["rails"]:
                ln = LineString(r["line"])
                face = ln.offset_curve(-(float(r["hw"]) + off))
                back = ln.offset_curve(6.0)
                band.append(shapely.Polygon(list(back.coords) + list(face.coords)[::-1]).buffer(0))
            P_ = shapely.union_all(band).intersection(X.buffer(Rb - 30.0))
            sd_ = shapely.distance(P_.boundary, q_) * np.where(shapely.contains(P_, q_), -1.0, 1.0)
        # (`low2`: a step in the drawn ground along the embankment's foot, at its retaining walls or its toe: on the N6's
        # side the ground 0.4 m under the face, on the lane's the lane's land. Without it the mesh's 7.8 m cells ran from
        # the N6's level under its edge down to the lane: sawtooth ridges of dirt in front of the walls, the lane's walk
        # draped over them)
        if low2 and low2.get("step") and site.get("fill_face") and over_w:
            sF2, mF2 = (float(v) for v in site["fill_face"])

            def Fm2(x, y):
                f_ = np.full(len(x), -np.inf)
                for w in over_w:
                    d_, z_, _j = _near(w["p"], w["zp"], x, y)
                    f_ = np.maximum(f_, np.where(d_ < REACH, z_ - sF2 * np.maximum(0.0, d_ - w["hw"] - mF2), -np.inf))
                return f_
            lc_ = LineString(low2["ref"]).buffer(float(low2.get("clear", 0.0))) if low2.get("clear") else None
            # (the embankment's footprint on the bank raster, where its face stands over the land and out of the lane's
            # clearance: the step runs along its outline within the strip, `sd` the signed distance to that line (the
            # vertex shader snaps by it: a height there moved the N6's own vertices metres off its edge))
            nr_ = np.flatnonzero(shapely.contains(low2_poly.buffer(14.0), shapely.points(rx, ry)))
            m_ = np.zeros(nrx * nry, bool)
            if len(nr_):
                ok_ = Fm2(rx[nr_], ry[nr_]) > Gp(rx[nr_], ry[nr_]) + 0.1
                if lc_ is not None:
                    ok_ &= ~shapely.contains(lc_, shapely.points(rx[nr_], ry[nr_]))
                m_[nr_] = ok_
            H_ = smooth(region(m_, 0.9, 20.0))
            line_ = H_.boundary.intersection(low2_poly.buffer(1.0)) if not H_.is_empty else None
            zone_ = shapely.contains(low2_poly.buffer(12.0), shapely.points(px, py))
            if zone_.any() and line_ is not None and not line_.is_empty:
                d_lo = np.array(d_lo, np.float64, copy=True)
                d_hi = np.array(d_hi, np.float64, copy=True)
                sd_ = np.array(sd_, np.float64, copy=True)
                xz, yz = px[zone_], py[zone_]
                qz_ = shapely.points(xz, yz)
                fm2 = Fm2(xz, yz)
                b_ = base[zone_]
                hz_ = b_ + d_hi[zone_]
                d_hi[zone_] = np.clip(np.maximum(hz_, np.where(np.isfinite(fm2), fm2 - 0.4, -np.inf)) - b_, -12.0, 14.0)
                d_lo[zone_] = np.clip(np.minimum(lvl2(xz, yz), hz_) - b_, -12.0, 14.0)
                sd_[zone_] = np.clip(shapely.distance(line_, qz_) * np.where(shapely.contains(H_, qz_), 1.0, -1.0), -60.0, 60.0)
                if os.environ.get("EARTHWORKS_DEBUG"):
                    print(f"  earthworks {sid}: the embankment's step: {line_.length:.0f} m of it, {int(zone_.sum())} vertices, "
                          f"{int((sd_[zone_] < 0).sum())} on the lane's side", file=sys.stderr)
        patch = {"i0": i0, "j0": j0, "w": wN, "h": hN, "hi": cm(d_hi), "lo": cm(d_lo), "sd": cm(np.clip(sd_, -60.0, 60.0))}
        base_g = base.reshape(hN, wN)
        # the terrain as the game has it: the heightmap at the mesh's vertices and the patch, both on the mesh's triangles
        hi_rt = lambda x, y: cuts._tri(base_g, (np.asarray(x) - DETAIL[0]) / RES - i0, (DETAIL[3] - np.asarray(y)) / RES - j0) + _graded(patch, x, y)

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
        if os.environ.get("EARTHWORKS_DEBUG"):
            # (the roads on the ground against their design: a link that sags under its level dips at the bank's edge)
            for w in W:
                if w["over"] or w.get("rail") or w["k"] in trunk_k:
                    continue
                dz_ = _drawn_at(patch, mesh, w["p"][:, 0], w["p"][:, 1]) - w["zp"]
                ok_ = np.isfinite(dz_)
                if ok_.any() and dz_[ok_].min() < -0.1:
                    j_ = int(np.argmin(np.where(ok_, dz_, 9.0)))
                    print(f"  earthworks {sid}: link {ways[w['k']]['id']} under its design by {-dz_[j_]:.2f} m at ({w['p'][j_, 0]:.1f}, {w['p'][j_, 1]:.1f})",
                          file=sys.stderr)
        if os.environ.get("EARTHWORKS_DEBUG") and bad.any():
            lab = np.concatenate([np.full(5 * len(w["p"]), k) for k, w in enumerate(W)])
            for k in sorted(set(lab[bad].tolist())):
                m_ = bad & (lab == k)
                j_ = np.flatnonzero(m_)[np.argmax(over_road[m_])]
                nm = "rail" if W[k].get("rail") else ways[W[k]["k"]]["id"]
                print(f"  earthworks {sid}: drawn over the graded ground on {nm}: {int(m_.sum())} points, worst {over_road[j_]:.2f} m at "
                      f"({cx_[j_]:.1f}, {cy_[j_]:.1f})", file=sys.stderr)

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
        mask = np.zeros(nrx * nry, bool)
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

        # ---- the road above's embankment as the model draws it (`fill_face`: its slope, and its shoulder beyond the
        # road's edge), where it stands over the ground as it was, out of the bridge and the banks: the shoulder and the
        # slope as triangles (site metres, levels over the datum). The terrain's own fill is a mesh cell further in.
        fill_out = None
        if site.get("fill_face") and over_w:
            sF, mF = (float(v) for v in site["fill_face"])

            def Fm(x, y):
                x, y = np.atleast_1d(np.asarray(x, np.float64)), np.atleast_1d(np.asarray(y, np.float64))
                out_ = np.full(len(x), -np.inf)
                for c0 in range(0, len(x), 4000):
                    xs, ys = x[c0:c0 + 4000], y[c0:c0 + 4000]
                    for w in over_w:
                        d, z, _j = _near(w["p"], w["zp"], xs, ys)
                        v = np.where(d < REACH, z - sF * np.maximum(0.0, d - w["hw"] - mF), -np.inf)
                        out_[c0:c0 + 4000] = np.maximum(out_[c0:c0 + 4000], v)
                return out_
            near_o = np.flatnonzero(np.isfinite(cKDTree(np.concatenate([w["p"] for w in over_w])).query(
                np.c_[rx, ry], k=1, distance_upper_bound=REACH)[0]))
            fmask = np.zeros(nrx * nry, bool)
            # (by the lane (`low2`) the face runs on 0.6 m into the ground, the ground taking its toe as it lies: lifted
            # over it and closed down onto it with a rim, its toe stood up in humps where the mesh's cells rise)
            dive_z = (np.where(shapely.contains(low2_poly.buffer(2.0), shapely.points(rx[near_o], ry[near_o])), -0.6, 0.25)
                      if low2 else 0.25)
            fmask[near_o] = Fm(rx[near_o], ry[near_o]) > Gp(rx[near_o], ry[near_o]) + dive_z
            close_ = lambda g, r: g.buffer(r).buffer(-r)
            road_o = close_(shapely.union_all([LineString(w["p"]).buffer(w["hw"] - 0.05, cap_style="flat") for w in over_w]), 1.6)
            # (a ramp's level strip only where it is still the road below, before it rises: `ramps`)
            gl_ = [w["p"] if id(w) not in ramp_b else w["p"][ramp_b[id(w)][0] <= 0.0] for w in W if w["trunk"] or w.get("rail")]
            gap = close_(shapely.union_all([LineString(g_).buffer(w_hw + M_CUT) for g_, w_hw in zip(gl_, [w["hw"] for w in W if w["trunk"] or w.get("rail")])
                                            if len(g_) >= 2]), 6.0)
            keep_out = shapely.union_all([road_o, D.intersection(I.buffer(3.0)), I, gap])
            J = smooth(region(fmask, 0.9, 20.0)).difference(keep_out)
            if low_fill is not None:                        # (only where the land was lowered: elsewhere the road's own
                J = J.intersection(low_fill)                # small fills stay the terrain's)
            # (`low2` "clear": the embankment stays out of the lane below and its walk, `clear` metres from its line; where
            # it would run on into them it stops on a retaining wall, as it does in Street View by Nshonma Tata Lane: the
            # lane runs close under the N6 there and the bank is a ribbed precast wall with grass over it)
            lane_clear = LineString(low2["ref"]).buffer(float(low2["clear"])) if low2 and low2.get("clear") else None
            if lane_clear is not None:
                J = J.difference(lane_clear)
            sh = close_(shapely.union_all([LineString(w["p"]).buffer(w["hw"] + mF, cap_style="flat") for w in over_w]), 1.6)
            parts = {"shoulder": whole(J.intersection(sh)), "slope": whole(J.difference(sh))}
            FV: dict[tuple, int] = {}
            ftri: dict[str, list] = {"shoulder": [], "slope": []}
            for kind, polys in parts.items():
                for poly in polys:
                    for tri in shapely.constrained_delaunay_triangles(shapely.segmentize(poly, 3.0)).geoms:
                        if tri.geom_type == "Polygon" and tri.area > 0.02:
                            ftri[kind] += [FV.setdefault((round(a, 2), round(b, 2)), len(FV)) for a, b in tri.exterior.coords[:3]]
            if FV:
                FP_ = np.array(list(FV.keys()), np.float64).reshape(-1, 2)
                fm_ = Fm(FP_[:, 0], FP_[:, 1])

                def Fg(x, y):
                    """(a gore between two roads above, a point within R_ of both their edges: its level blended between
                    them by distance, not the higher one's: beside Obibini's ramp rising to the N6 the strip stood at the
                    N6's level and fell onto the ramp's edge in steep teeth every 3 m, Kobina 17 Nov 2026 "saw tooth
                    holes"); NaN where only one road is that near"""
                    R_ = mF + 1.5
                    num_, den_, cnt_ = np.zeros(len(x)), np.zeros(len(x)), np.zeros(len(x), int)
                    for w in over_w:
                        d, z, _j = _near(w["p"], w["zp"], x, y)
                        e = d - w["hw"]
                        wt = np.where(d < REACH, np.maximum(0.0, R_ - e) / np.maximum(e, 0.05), 0.0)
                        num_ += wt * (z - sF * np.maximum(0.0, e - mF))
                        den_ += wt
                        cnt_ += wt > 0
                    return np.where(cnt_ >= 2, num_ / np.maximum(den_, 1e-9), np.nan)
                fg_ = Fg(FP_[:, 0], FP_[:, 1])
                fz = np.maximum(np.where(np.isnan(fg_), fm_, fg_), hi_rt(FP_[:, 0], FP_[:, 1])) + 0.02
                dive_ = np.zeros(len(FP_), bool)
                if low2:
                    dive_ = (fm_ < Gp(FP_[:, 0], FP_[:, 1]) + 0.25) & shapely.contains(low2_poly.buffer(2.0), shapely.points(FP_[:, 0], FP_[:, 1]))
                    fz = np.where(dive_, fm_ + 0.02, fz)
                fill_out = {"v": [R3(a, b, z) for (a, b), z in zip(FP_, fz)], **ftri, "dive": [int(i) for i in np.flatnonzero(dive_)]}
                # (the retaining walls: the embankment's edge where the lane's clearance cut it, the face's height there
                # over the low ground beyond: a run of 1 m pieces, each (x0, y0, x1, y1, foot, top) and its normal out to
                # the low side)
                if lane_clear is not None:
                    fw_ = []
                    for g_ in [h_ for h_ in getattr(J, "geoms", [J]) if h_.geom_type == "Polygon"]:
                        for rg_ in [g_.exterior, *g_.interiors]:
                            cr_ = shapely.get_coordinates(shapely.segmentize(LineString(rg_.coords), 1.0))
                            mid_ = (cr_[:-1] + cr_[1:]) / 2.0
                            on_ = shapely.distance(lane_clear, shapely.points(mid_[:, 0], mid_[:, 1])) < 0.3
                            if not on_.any():
                                continue
                            tv_ = cr_[1:] - cr_[:-1]
                            tl_ = np.maximum(np.hypot(tv_[:, 0], tv_[:, 1]), 1e-9)
                            nv_ = np.c_[tv_[:, 1], -tv_[:, 0]] / tl_[:, None]
                            flip_ = shapely.contains(g_, shapely.points(mid_[:, 0] + nv_[:, 0] * 0.3, mid_[:, 1] + nv_[:, 1] * 0.3))
                            nv_[flip_] *= -1.0                      # (out of the embankment, to the lane)
                            top_ = np.maximum(Fm(cr_[:, 0], cr_[:, 1]), hi_rt(cr_[:, 0], cr_[:, 1])) + 0.02
                            for q_ in np.flatnonzero(on_):
                                fx_ = mid_[q_] + nv_[q_] * 0.8
                                foot_ = float(hi_rt([fx_[0]], [fx_[1]])[0])
                                if min(top_[q_], top_[q_ + 1]) - foot_ < float(low2.get("wall_least", 0.6)):
                                    continue
                                fw_.append(R3(*cr_[q_], foot_) + R3(*cr_[q_ + 1], foot_)[:2] + [round(float(top_[q_]) - datum, 2),
                                           round(float(top_[q_ + 1]) - datum, 2), round(float(nv_[q_, 0]), 3), round(float(nv_[q_, 1]), 3)])
                    fill_out["walls"] = fw_
                    if os.environ.get("EARTHWORKS_DEBUG"):
                        print(f"  earthworks {sid}: embankment's retaining walls: {len(fw_)} m", file=sys.stderr)
        # ---- the terrain as the game draws it, on a grid about the anchor (site metres: x0, y0 its south-west corner)
        terrain_out = None
        if site.get("terrain"):
            T_, st_ = float(site["terrain"]), 2.0
            gx = np.arange(-T_, T_ + 0.1, st_)
            tx, ty = np.meshgrid(X.x + gx, X.y + gx)
            tz = hi_rt(tx.ravel(), ty.ravel()) - datum
            terrain_out = {"x0": -T_, "y0": -T_, "step": st_, "n": len(gx), "z": [round(float(v), 2) for v in tz]}
            # (`terrain`'s square holds the bridge; an embankment the site draws further along a road above (`low2`) gets
            # its own grid round it: `extra`, x0, y0 its south-west corner, nx by ny points)
            if fill_out is not None:
                fv_ = np.array([q_[:2] for q_ in fill_out["v"]], np.float64)
                out_ = (np.abs(fv_[:, 0]) > T_ - 6.0) | (np.abs(fv_[:, 1]) > T_ - 6.0)
                if out_.any():
                    lo_ = np.floor((fv_[out_].min(axis=0) - 8.0) / st_) * st_
                    hi2_ = np.ceil((fv_[out_].max(axis=0) + 8.0) / st_) * st_
                    gx2, gy2 = np.arange(lo_[0], hi2_[0] + 0.1, st_), np.arange(lo_[1], hi2_[1] + 0.1, st_)
                    tx2, ty2 = np.meshgrid(X.x + gx2, X.y + gy2)
                    tz2 = hi_rt(tx2.ravel(), ty2.ravel()) - datum
                    terrain_out["extra"] = {"x0": float(gx2[0]), "y0": float(gy2[0]), "step": st_, "nx": len(gx2), "ny": len(gy2),
                                            "z": [round(float(v), 2) for v in tz2]}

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
        # (the deck's road surface is laid at the road's own level: the bridge's carriageways', a `ramps` way left out (it
        # passes under the deck's north edge at the street's level, and took the slab's edge down to it))
        over_w_b = [w for w in over_w if not (w["k"] is not None and ways[w["k"]]["id"] in ramps_)]
        zdeck = lambda x, y, ol=over_level, ow=over_w_b: ol(x, y, over_w=ow)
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
        # (the deck runs on behind the abutments to where the fill is up; a site whose model is the whole bridge,
        # `deck_strips`, has it end where the model's slab does, that far behind the abutments (the level strips'
        # edges): Alajo's east abutment stands under the plateau the junction is on, and the road on that is ground)
        if site.get("deck_strips") is not None:
            span = D.intersection(floor.buffer(float(site["deck_strips"])))
            # (and on along each road above for as long as it stands over the terrain as drawn: there the terrain cannot
            # come up under it (the cutting below keeps it down), so the road is a deck on the model's walled approach,
            # and it comes down onto the ground where the two meet, with no step)
            runs_ = []
            for k in over_k:
                if ways[k]["id"] in ramps_:
                    continue                                 # (a `ramps` way is no part of the bridge's own deck)
                ln = ways[k]["line"]
                if os.environ.get("EARTHWORKS_DEBUG") and ways[k]["id"] in ol_ids:
                    ss_ = np.arange(0.0, ln.length + 0.5, 2.0)
                    xy_ = shapely.get_coordinates(shapely.line_interpolate_point(ln, ss_))
                    print(f"  earthworks {sid}: over link {ways[k]['id']}: {len(xy_)} pts from ({xy_[0, 0]:.1f}, {xy_[0, 1]:.1f}) to ({xy_[-1, 0]:.1f}, {xy_[-1, 1]:.1f}); "
                          f"level-terrain {np.round(over_level(xy_[:, 0], xy_[:, 1]) - hi_rt(xy_[:, 0], xy_[:, 1]), 2)[:12]}", file=sys.stderr)
                ss = np.arange(0.0, ln.length + 0.5, 1.0)
                xy = shapely.get_coordinates(shapely.line_interpolate_point(ln, ss))
                up = (over_level(xy[:, 0], xy[:, 1]) - hi_rt(xy[:, 0], xy[:, 1])) > 0.15
                near = np.hypot(xy[:, 0] - X.x, xy[:, 1] - X.y) < 90.0
                m = up & near
                edge = np.flatnonzero(np.diff(np.concatenate([[False], m, [False]]).astype(np.int8)))
                for a, b in zip(edge[::2], edge[1::2]):
                    if b - a >= 2:
                        runs_.append((LineString(xy[a:b]), ways[k]["width"]))
                        if os.environ.get("EARTHWORKS_DEBUG"):
                            mm_ = slice(a, b)
                            ol_, hr_, gp_ = over_level(xy[mm_, 0], xy[mm_, 1]), hi_rt(xy[mm_, 0], xy[mm_, 1]), Gp(xy[mm_, 0], xy[mm_, 1])
                            j_ = int(np.argmax(ol_ - hr_))
                            print(f"  earthworks {sid}: over the terrain on {ways[k]['id']} ({xy[a, 0]:.1f}, {xy[a, 1]:.1f})..({xy[b - 1, 0]:.1f}, "
                                  f"{xy[b - 1, 1]:.1f}): most {ol_[j_] - hr_[j_]:.2f} m at ({xy[a + j_, 0]:.1f}, {xy[a + j_, 1]:.1f}): road {ol_[j_]:.2f}, "
                                  f"terrain {hr_[j_]:.2f}, land {gp_[j_]:.2f}", file=sys.stderr)
            # (a run joins when it reaches the span as it has grown: the road's next piece carries it on)
            grown = True
            while grown and runs_:
                grown = False
                for r_ in list(runs_):
                    if r_[0].distance(span) < 3.0:
                        span = span.union(r_[0].buffer(r_[1] / 2 + 0.5, cap_style="flat"))
                        runs_.remove(r_)
                        grown = True
        else:
            span = I.buffer(DECK_BACK)
        if fill_out is not None:
            # (and over the embankment the model draws: the road above is laid there at its own level as a bare deck,
            # the model's shoulder and slope under its edges; on the terrain the mesh's 7.8 m cells, sloping away a
            # metre past the road, would let it sag)
            span = span.union(low_fill)
            # (and along `low2` the road above beside it, its whole width: on the ground there its outer lanes sagged
            # into the mesh's cells, which fall to the lane's land a metre past its edge: dark teeth along the N6)
            if low2:
                span = span.union(low2_poly.buffer(14.0))
        # (a road above whose deck came out as two pieces a few metres apart (the span's parts meeting short of each
        # other): one deck, or a strip of ground road between two decks, 2.8 m on the N6 by the merge)
        for k in over_k:
            ln_ = ways[k]["line"]
            rr_ = _deck_runs(ln_, span, ways[k]["width"])
            for (a0_, b0_), (a1_, b1_) in zip(rr_, rr_[1:]):
                if 0.0 < a1_ - b0_ < 20.0:
                    span = span.union(substring(ln_, b0_ - 1.0, a1_ + 1.0).buffer(ways[k]["width"] / 2 + 0.5, cap_style="flat"))
        # (the bare deck and its lanes: never under the terrain as drawn. Where a deck comes down onto the ground (its
        # ends run on past the span, `_deck_runs`) the terrain can stand over the road's design; the game draws the
        # deck on the ground there (deck.ts keeps an absolute deck 2 cm over it), so the lanes are laid on it too, or
        # the traffic rides under the road it is drawn on. Bound to this site's patch: the loop goes on to the next.)
        def deck_level(x, y, ol=over_level, bg=base_g, a=i0, b=j0, pt=patch):
            x, y = np.atleast_1d(np.asarray(x, np.float64)), np.atleast_1d(np.asarray(y, np.float64))
            t = cuts._tri(bg, (x - DETAIL[0]) / RES - a, (DETAIL[3] - y) / RES - b) + _graded(pt, x, y)
            return np.maximum(ol(x, y), t - DECK_ON_GROUND)
        # (a `ramps` way is a deck only out of the bridge's surroundings: by the bridge it is the street it comes up from,
        # on the ground; as a deck there it took the bridge's walled approach and its fill round it at the north mouth)
        span_r = span.difference(X.buffer(45.0))
        for k in over_k:
            sp_ = span_r if ways[k]["id"] in ramps_ else span
            cut["over_of"][k] = (sp_, deck_level)
            if os.environ.get("EARTHWORKS_DEBUG"):
                for a_, b_ in _deck_runs(ways[k]["line"], sp_, ways[k]["width"]):
                    pa_, pb_ = ways[k]["line"].interpolate(a_), ways[k]["line"].interpolate(b_)
                    print(f"  earthworks {sid}: deck on {ways[k]['id']} from ({pa_.x:.1f}, {pa_.y:.1f}) to ({pb_.x:.1f}, {pb_.y:.1f})", file=sys.stderr)
        # (`approach_fill`: behind the east abutment the roads coming off the slab run on as bare decks over ground that
        # lies under them: the model walls that ground in as one fill (the walls round it, a cap at the road's level in
        # the gores and the median between the decks), not a wall along each deck's outer edge, which left a trench
        # between two decks parting at the slab's end and a slot in the median. The fill: past the slab's end (`approach_fill`
        # metres behind the east abutment's face), inside the hull of each group of those decks, where the ground as drawn
        # lies more than 0.35 m under the road above, within 70 m of the crossing (the junction is at grade, so out of it) and
        # 0.2 m clear of every carriageway on the ground: their verges, drawn on the low ground, dived into it)
        # ---- `parapet`: the curved wall's line round the inside of a turn (its level the roads' own beside it), and the
        # ground beyond it, which the east approach's fill does not take
        parapet_out, parapet_cut = None, None
        parapets_out, cuts_ = [], []
        pp0 = site.get("parapet")
        for pp in ([pp0] + list(pp0.get("more", []))) if pp0 else []:
            pw_ = [w for w in W if w["k"] is not None and ways[w["k"]]["id"] in pp["ways"]]
            if len(pw_) >= 2:
                ru_ = shapely.union_all([LineString(w["p"]).buffer(w["hw"] + float(pp["back"]), cap_style="flat") for w in pw_])
                rc_ = ru_.buffer(float(pp["round"])).buffer(-float(pp["round"]))
                rc_ = rc_ if rc_.geom_type == "Polygon" else max(rc_.geoms, key=lambda g: g.area)
                ring_ = LineString(rc_.exterior.coords)
                a_, b_ = sorted((ring_.project(Point(pp["from"])), ring_.project(Point(pp["to"]))))
                one_, two_ = substring(ring_, a_, b_), shapely.line_merge(shapely.union(substring(ring_, b_, ring_.length), substring(ring_, 0.0, a_)))
                cv_ = one_ if one_.length <= two_.length else two_
                if cv_.geom_type != "LineString":
                    cv_ = max(cv_.geoms, key=lambda g: g.length)
                if Point(cv_.coords[0]).distance(Point(pp["from"])) > Point(cv_.coords[-1]).distance(Point(pp["from"])):
                    cv_ = LineString(cv_.coords[::-1])
                cc_ = shapely.get_coordinates(shapely.segmentize(cv_, 1.0))
                tall_, pre_k_ = 0, 0
                if pp.get("walk_from"):
                    # (the walk on along the bridge's edge: from the deck's corner, set out from the N6's edge by the
                    # walk's width and its low wall, straight to the curved wall's start)
                    wf_ = np.array(pp["walk_from"], float)
                    ln_ = min((LineString(w["p"]) for w in pw_), key=lambda l: l.distance(Point(wf_)))
                    t_ = ln_.project(Point(wf_))
                    q1_, q2_ = ln_.interpolate(max(0.0, t_ - 2.0)), ln_.interpolate(min(ln_.length, t_ + 2.0))
                    dv_ = np.array([q2_.x - q1_.x, q2_.y - q1_.y]) / max(1e-9, q1_.distance(q2_))
                    n_ = np.array([-dv_[1], dv_[0]])
                    c_ = ln_.interpolate(t_)
                    if np.dot(wf_ - np.array([c_.x, c_.y]), n_) < 0:
                        n_ = -n_
                    # (Kobina 17 Nov 2026, "the walk paths in the marked areas have to align": the walk goes on as the
                    # bridge's own, its outer edge the deck's parapet line through `walk_from`, not set out past it)
                    p0_ = wf_
                    pre_ = shapely.get_coordinates(shapely.segmentize(LineString([p0_, cc_[0]]), 1.0))[:-1]
                    tall_ = len(pre_)
                    cc_ = np.vstack([pre_, cc_])
                    pre_k_ = len(pre_)
                    cv_ = LineString(cc_)
                zr_ = np.full(len(cc_), -np.inf)
                bd_ = np.full(len(cc_), np.inf)
                ed_ = np.full(len(cc_), np.inf)
                # (the level and the edge of the nearest road beside it, the N6's on the bridge's side too: the walk on
                # from the deck is as wide as the bridge's, to the N6's kerb, at its level)
                for w in pw_ + [w for w in over_w if all(w is not v for v in pw_)]:
                    d_, z_, _j = _near(w["p"], w["zp"], cc_[:, 0], cc_[:, 1])
                    k_ = d_ - w["hw"] < ed_
                    ed_[k_], bd_[k_], zr_[k_] = d_[k_] - w["hw"], d_[k_], z_[k_]

                # (the side away from the roads: the bank's)
                l_ = cv_.offset_curve(3.0)
                out_left = not rc_.buffer(-0.5).intersects(l_)
                # (from 6 m back along its start's line: past the deck's corner the approach's fill had a corner of its
                # own, walled, beside the walk's start, hidden while the walk stood out from the bridge's line, 17 Nov)
                t0_ = cc_[0] - cc_[1]
                t0_ = t0_ / max(1e-9, float(np.hypot(*t0_)))
                cvx_ = LineString(np.vstack([cc_[0] + t0_ * 6.0, cc_]))
                cut_ = cvx_.buffer(40.0, single_sided=True) if out_left else cvx_.buffer(-40.0, single_sided=True)
                cuts_.append(cut_.buffer(-0.05))
                nrm_ = np.gradient(cc_, axis=0)
                nrm_ /= np.maximum(np.hypot(nrm_[:, 0], nrm_[:, 1]), 1e-9)[:, None]
                nrm_ = np.c_[-nrm_[:, 1], nrm_[:, 0]] * (1.0 if out_left else -1.0)        # (outwards, to the bank)
                gout_ = hi_rt(cc_[:, 0] + nrm_[:, 0] * 0.8, cc_[:, 1] + nrm_[:, 1] * 0.8)
                if pp.get("tall", True) is False:
                    tall_ = len(cc_) - 1                     # (a walk alone: no tall wall)
                parapets_out.append({"tall": min(tall_, len(cc_) - 1),
                               "line": [R3(x_, y_, z_) for (x_, y_), z_ in zip(cc_, zr_)],
                               "out": [[round(float(a), 3), round(float(b), 3)] for a, b in nrm_],
                               "ground": [round(float(g_) - datum, 2) for g_ in gout_], "back": float(pp["back"]), "low": float(pp["low"]),
                               "edge": [round(float(e_), 2) for e_ in ed_], "pre": int(pre_k_)})
                if os.environ.get("EARTHWORKS_DEBUG"):
                    print(f"  earthworks {sid}: parapet {cv_.length:.1f} m from ({cc_[0, 0]:.1f}, {cc_[0, 1]:.1f}) to ({cc_[-1, 0]:.1f}, "
                          f"{cc_[-1, 1]:.1f}), road {zr_.min():.2f}..{zr_.max():.2f}, ground beyond {gout_.min():.2f}..{gout_.max():.2f}",
                          file=sys.stderr)
        if cuts_:
            parapet_cut = shapely.union_all(cuts_)
            parapet_out = parapets_out[0]
        approach_out = []
        if site.get("approach_fill") is not None and site.get("rails"):
            back_ = shapely.union_all([LineString(r["line"]).offset_curve(-(float(r["hw"]) + M_CUT + float(site["approach_fill"])))
                                       .buffer(-400.0, single_sided=True) for r in site["rails"]])
            pieces = []
            for k in over_k:
                if ways[k]["id"] in ramps_:
                    continue
                for a_, b_ in _deck_runs(ways[k]["line"], span, ways[k]["width"]):
                    seg = substring(ways[k]["line"], a_, b_)
                    pieces.append(seg.buffer(ways[k]["width"] / 2 + 0.3, cap_style="flat"))
            runs_u = shapely.union_all(pieces).intersection(back_).intersection(X.buffer(90.0)) if pieces else shapely.Polygon()
            # (the decks' hulls and the bridge's own footprint, 3 m wider: the low ground beside the deck's edges behind the
            # abutment is walled in too, or the bank's rock ran down into a channel between it and the decks)
            zone_ = shapely.union_all([g.convex_hull for g in getattr(runs_u.buffer(1.5), "geoms", [runs_u.buffer(1.5)]) if g.area > 4.0]
                                      + [D.buffer(3.0).intersection(back_)]).intersection(X.buffer(70.0))
            if parapet_cut is not None:
                zone_ = zone_.difference(parapet_cut)
            # (never over a road on the ground: their surfaces follow the terrain, which can lie under their design there)
            on_ground_ = []
            for w in W:
                if w.get("rail") or w["k"] in trunk_k:
                    continue
                ln_ = LineString(w["p"])
                if w["over"] and w["k"] in over_k:
                    # (a road above designed with the bridge: the fill reaches under it on the ground too, its cap under the
                    # road's surface (below). Cut out at its design width plus 0.2 m, the strip between the carriageway as
                    # drawn (narrower) and the fill's walls was the road's verge sloping 2 m down into the cutting: a trench
                    # beside the N6 at the bridge's south-east corner)
                    continue
                if not ln_.is_empty:
                    on_ground_.append(ln_.buffer(w["hw"] + 0.2, cap_style="flat"))
            # (and every other road there, designed or not: the junction's own pieces, which the cap and its walls had
            # reached onto)
            near_x = X.buffer(70.0)
            for k_, w_ in enumerate(ways):
                if k_ in over_k or k_ in designed or w_["line"].distance(X) > 70.0:
                    continue
                on_ground_.append(w_["line"].intersection(near_x).buffer(w_["width"] / 2 + 0.2, cap_style="flat"))
            ground_roads_ = shapely.union_all(on_ground_) if on_ground_ else shapely.Polygon()
            hulls = [g for g in getattr(zone_.difference(ground_roads_), "geoms", [zone_.difference(ground_roads_)]) if g.area > 4.0]
            for hl in hulls:
                bx0, by0, bx1, by1 = hl.bounds
                gx_, gy_ = np.meshgrid(np.arange(bx0, bx1 + 0.5, 0.5), np.arange(by0, by1 + 0.5, 0.5))
                qx_, qy_ = gx_.ravel(), gy_.ravel()
                inn = shapely.contains(hl, shapely.points(qx_, qy_)) & shapely.contains(back_, shapely.points(qx_, qy_))
                low_ = np.zeros(len(qx_), bool)
                if inn.any():
                    low_[inn] = (deck_level(qx_[inn], qy_[inn]) + 0.15 - 0.1 - hi_rt(qx_[inn], qy_[inn])) > 0.35
                cells = [shapely.box(x_ - 0.25, y_ - 0.25, x_ + 0.25, y_ + 0.25) for x_, y_ in zip(qx_[low_], qy_[low_])]
                if not cells:
                    continue
                # (smoothed: the half-metre cells' outline made the walls zig-zag, and closing it shuts the small gaps left
                # between the fill, a deck's end and a road; the roads cut back out after)
                fr = shapely.union_all(cells).buffer(1.5).buffer(-1.5).difference(ground_roads_).simplify(0.6)
                for g in getattr(fr, "geoms", [fr]):
                    if g.geom_type != "Polygon" or g.area < 6.0 or not g.intersects(runs_u.buffer(3.0)):
                        continue                             # (a pocket out in the junction: not the bridge's fill)
                    ring_ = shapely.segmentize(g.exterior, 1.0)
                    c_ = shapely.get_coordinates(ring_)[:-1]
                    zr_ = deck_level(c_[:, 0], c_[:, 1]) + 0.15 - 0.1          # (the road's surface as the game draws it)
                    tz_ = hi_rt(c_[:, 0], c_[:, 1])
                    # (the cap: the ring and points a metre apart inside it, each at the road's own level, triangulated:
                    # from the ring alone it spanned the decks as a membrane and stood through them where the road dips)
                    gx2, gy2 = np.meshgrid(np.arange(g.bounds[0], g.bounds[2], 1.0), np.arange(g.bounds[1], g.bounds[3], 1.0))
                    ip_ = np.c_[gx2.ravel(), gy2.ravel()]
                    ip_ = ip_[shapely.contains(g.buffer(-0.4), shapely.points(ip_[:, 0], ip_[:, 1]))] if len(ip_) else ip_
                    allp = np.r_[c_, ip_] if len(ip_) else c_
                    from scipy.spatial import Delaunay
                    tri_ = Delaunay(allp).simplices
                    cen_ = allp[tri_].mean(axis=1)
                    tri_ = tri_[shapely.contains(g, shapely.points(cen_[:, 0], cen_[:, 1]))]
                    zc_ = deck_level(allp[:, 0], allp[:, 1]) + 0.15 - 0.1 - 0.08
                    # (where a road above runs on the ground: never over its surface, which lies on the terrain as drawn,
                    # the ground's height at the nearest point of its centre line taken for the road's level there)
                    for w in W:
                        if not (w["over"] and w["k"] in over_k) or w.get("rail"):
                            continue
                        # (its parts on the ground only: beside a deck the ground under the road is metres down, and the cap
                        # taken down to it left holes along the decks' edges, 15 Nov 2026)
                        ln_ = LineString(w["p"]).difference(shapely.union_all(
                            [substring(ways[w["k"]]["line"], a_, b_) for a_, b_ in _deck_runs(ways[w["k"]]["line"], span, ways[w["k"]]["width"])]).buffer(0.5))
                        if ln_.is_empty:
                            continue
                        pts_ = shapely.points(allp[:, 0], allp[:, 1])
                        dd_ = shapely.distance(ln_, pts_)
                        near_ = dd_ < float(w["hw"]) + 1.0
                        if not near_.any():
                            continue
                        cp_ = shapely.get_coordinates(shapely.shortest_line(pts_[near_], ln_))[1::2]     # (the nearest point on it)
                        # (under the road its surface is the ground there plus the road bed, so 0.1 m under the ground at the
                        # point; off its drawn edge, where the ground falls into the cutting, no lower than 0.12 m under the
                        # centre line's: + 0.12, the model's CAP_DROP)
                        zr_c = np.maximum(hi_rt(allp[near_, 0], allp[near_, 1]), hi_rt(cp_[:, 0], cp_[:, 1]) - 0.12)
                        zc_[near_] = np.minimum(zc_[near_], zr_c - 0.1 + 0.12)
                    approach_out.append({"ring": [R3(x_, y_, z_) + [round(float(t_) - datum, 2)] for (x_, y_), z_, t_ in zip(c_, zr_, tz_)],
                                         "cap_v": [R3(x_, y_, z_) for (x_, y_), z_ in zip(allp, zc_)],
                                         "cap_t": [int(i_) for i_ in tri_.ravel()]})
            if os.environ.get("EARTHWORKS_DEBUG"):
                print(f"  earthworks {sid}: approach fill: {len(approach_out)} rings, "
                      f"{sum(len(r_['ring']) for r_ in approach_out)} points, {sum(len(r_['cap_t']) // 3 for r_ in approach_out)} cap triangles", file=sys.stderr)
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
            "roads": [{"id": 0 if w.get("rail") else int(ways[w["k"]]["id"]), "under": bool(w["trunk"]), "over": bool(w["over"]),
                       **({"rail": True} if w.get("rail") else {}), "hw": round(float(w["hw"]), 2),
                       "pts": [R3(x, y, z) for (x, y), z in zip(w["p"], w["zp"]) if math.hypot(x - X.x, y - X.y) < (RO if w["over"] else Rb)]} for w in W
                      if (w["trunk"] or w["over"] or w["banked"]) and min(math.hypot(x - X.x, y - X.y) for x, y in w["p"]) < Rb],
            **({"fill": fill_out} if fill_out else {}), **({"terrain": terrain_out} if terrain_out else {}),
            **({"approach": approach_out} if approach_out else {}), **({"parapet": parapet_out, "parapets": parapets_out} if parapet_out else {})})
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
    runs = sorted((max(0.0, line.project(Point(g.coords[0])) - ext), min(line.length, line.project(Point(g.coords[-1])) + ext)) for g in segs)
    # (runs that run into each other once lengthened are one deck: two laid over each other for 2.8 m on the N6 by the
    # merge north-west of Alajo)
    out = []
    for a, b in runs:
        if out and a <= out[-1][1] + 0.5:
            out[-1] = (out[-1][0], max(out[-1][1], b))
        else:
            out.append((a, b))
    return out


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
