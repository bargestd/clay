"""Stage: roads -> cache/stage/roads.pkl (per-chunk road surfaces, sidewalks, kerbs, drains, markings, bridges,
railways and furniture). Semantics live here (docs/ARCHITECTURE.md §1.3); workers turn them into meshes.

Surfaces are a union of carriageway buffers per material with a precedence order, so junctions and roundabouts come
out as clean shared areas. Untagged surfaces are inferred by a Sentinel-2 classifier trained on the tagged roads.
Street cross-sections (kerbs, sidewalks, drains, shoulders) follow the M4 reference pass (docs/reference-notes.md).
"""
from __future__ import annotations

import heapq
import json
import math
import os
import pickle
import re
import sys
import time
from collections import Counter, defaultdict
from multiprocessing import get_context
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, MultiLineString, Point, Polygon, box
from shapely.ops import substring

from . import bridgepaths, clearance, cuts, drape, drawn, earthworks, grounds, median_survey, railbridges, stormdrains, viaducts
from . import memo  # (the local rebuild's cache, off unless ACCRA_MEMO is set: tools/rebuild/rebuild.py)
from .common import hash32, parse_length
from .fetch import CACHE
from .frame import CHUNK, DETAIL, REGION, in_detail, in_region, region_geom

STAGE = CACHE / "stage"

# ------------------------------------------------------------------------------------------- enums (mirrored in TS)
CLS = {"motorway": 0, "trunk": 1, "primary": 2, "secondary": 3, "tertiary": 4, "motorway_link": 5, "trunk_link": 6,
       "primary_link": 7, "secondary_link": 8, "tertiary_link": 9, "unclassified": 10, "residential": 11,
       "living_street": 12, "service": 13, "track": 14, "pedestrian": 15, "footway": 16, "path": 17, "steps": 18,
       "cycleway": 19, "busway": 20, "road": 10, "bridleway": 17, "corridor": 16}
MAJOR = {0, 1, 2, 3, 5, 6, 7, 8}
PATHS = {15, 16, 17, 18, 19}

# road surface materials = texture-array layers (pipeline/accra_pipeline/textures.py LAYERS, src/render/roadMaterial.ts)
M_ASPHALT, M_ASPHALT_WORN, M_ASPHALT_LIGHT, M_CONCRETE, M_CONCRETE_OLD, M_PAVERS, M_LATERITE, M_GRAVEL, M_CONCRETE_CLEAN = range(9)
M_RUNWAY = M_ASPHALT
M_TURF = 11                   # grass on a median island: drawn by the road shader on the laterite scan (L.turf)
ASPHALTS = (M_ASPHALT, M_ASPHALT_WORN, M_ASPHALT_LIGHT)
# precedence where surfaces overlap (junctions take the higher-class road's surface)
MATERIAL_ORDER = [M_ASPHALT, M_ASPHALT_WORN, M_ASPHALT_LIGHT, M_CONCRETE_CLEAN, M_CONCRETE, M_PAVERS, M_CONCRETE_OLD,
                  M_GRAVEL, M_LATERITE]

PAVED = {"asphalt", "paved", "chipseal", "concrete", "concrete:plates", "concrete:lanes", "paving_stones", "sett",
         "cobblestone", "metal", "wood", "asphalt:new", "asphalt:dusty"}
UNPAVED = {"unpaved", "dirt", "earth", "ground", "compacted", "gravel", "fine_gravel", "sand", "mud", "pebblestone",
           "grass", "dirt/sand"}
SURFACE_MAT = {"concrete": M_CONCRETE, "concrete:plates": M_CONCRETE_OLD, "concrete:lanes": M_CONCRETE,
               "paving_stones": M_PAVERS, "sett": M_PAVERS, "cobblestone": M_PAVERS, "gravel": M_GRAVEL,
               "fine_gravel": M_GRAVEL, "pebblestone": M_GRAVEL,
               # (set in the editor: no OSM tag says them)
               "asphalt:new": M_ASPHALT, "asphalt:dusty": M_ASPHALT_LIGHT}


#: the city's asphalt (Kobina, 18 Dec 2026: "the different in color of roads in the same area when in real life they're
#: all the same"). It was picked way by way, at random within the class, so one street changed colour wherever OSM splits
#: it, and a junction was a patchwork of the roads meeting there. How worn and dusty a road is still varies, smoothly over
#: the map (the wear axes); another surface is one set by hand.
CITY_ASPHALT = M_ASPHALT_WORN


def asphalt_for(cls: int, key: int) -> int:
    """The asphalt a road is laid in: one for every road."""
    return CITY_ASPHALT


def paved_mat(tag: str, cls: int, key: int) -> int:
    return SURFACE_MAT.get(tag, asphalt_for(cls, key)) if tag in PAVED or tag == "" else M_LATERITE

# drains
D_NONE, D_OPEN, D_SLAB, D_DITCH = 0, 1, 2, 3
# markings
MK_CENTRE_DASH, MK_CENTRE_SOLID, MK_LANE_DASH, MK_EDGE, MK_STOP, MK_ZEBRA, MK_RUT, MK_ARROW = 0, 1, 2, 3, 4, 5, 6, 7
# wear axes (centre lines for the road shader's wear): which surfaces get one, how far past a chunk they are kept (m),
# and the traffic level by class (0 service lanes .. 7 motorway)
AXIS_MATS = ASPHALTS + (M_CONCRETE, M_CONCRETE_OLD)
AXIS_MARGIN = 20.0
TRAFFIC = {0: 7, 1: 6, 2: 5, 3: 4, 4: 3, 5: 5, 6: 5, 7: 4, 8: 3, 9: 2, 10: 2, 11: 1, 12: 1, 13: 0, 14: 0, 20: 4}
# signals: seconds of amber after each green, and of all-red before the next stage
SIGNAL_AMBER, SIGNAL_ALL_RED = 3, 2
# signal nodes this far apart are one junction (two signalised junction nodes), or an approach's stop line of the
# junction (a light off any junction that far from one) (m); signals.json sites this close along a road run on one
# cycle, the one ahead turning green as the platoon let go behind arrives at SIGNAL_WAVE m/s (signal_sites)
SIGNAL_JOIN, SIGNAL_WAVE = 60.0, 11.0
#: one site per signalised junction, close sites timed together (live 14 Nov 2026, Kobina: "Yes, bake it"); False: the
#: 45 m groups, each site on its own cycle, as before
SIGNAL_ONE_SITE = True
# roadside barriers
G_RAIL, G_CONCRETE, G_STEEL = 0, 1, 2       # (a steel median rail, G_STEEL, only with MEDIAN_WALLS)
GUARD_KEEP = {G_RAIL: 0.4, G_CONCRETE: 0.25, G_STEEL: 0.4}   # a rail's posts and a barrier's foot stand this far from any
#                                                  carriageway (m): less than a rail stands from its own road (0.5) and a
#                                                  barrier from its two (0.3)
# The median barriers as walls (Kobina, 15 Nov 2026, of the thin grey slabs on the city's medians: "most are supposed to
# be galvanised steel guard rails. or concrete median guard rails ... use the concrete median guard rails walls we made,
# as a wall type for the concrete ones and steel guard rails for the steel ones"): the stage keeps them whole in
# roads.pkl `barriers` and the plots stage lays them as walls of those two types (src/gen/wallStyles.ts), so the editor
# moves, retypes and hides them as walls; the road packs keep only the roadside rails. A planted median (as wide as
# MEDIAN_PAVED or wider) has a steel rail with a beam on each face, a paved one the concrete barrier, and so does every
# median of the roads in MEDIAN_CONCRETE (Nsawam Road: his picture north of the Kwame Nkrumah Interchange, 8 Nov 2026).
# OpenStreetMap maps no guard rail or jersey barrier in Accra to go by. False: the concrete barrier in the road packs
# on every median, as before
MEDIAN_WALLS = True
MEDIAN_CONCRETE = {"Nsawam Road"}
GUARD_MIN = 12.0             # shorter pieces left between two roads are not barriers
MEDIAN_MAX = 18.0            # wider than this between two carriageways is land, not a median
# a drain's piece from one main carriageway to another no longer than this is left out (m)
DRAIN_STUB = 25.0
BOX_MAX, BOX_CROSS_MAX = 20.0, 40.0     # a median piece enclosed by roads up to this long is road (junction_boxes), and one
#                                        where two dual carriageways cross
MEDIAN_PAVED = 2.4           # a median island narrower than this is paved; wider ones are planted
LANDING_W, LANDING_D = 3.8, 1.8      # a pedestrian landing: along the road (a 3 m zebra and room), back from its edge (m)
# the landings raised as the footway, the kerb on along them and a dropped kerb at each (14 Nov 2026); False: as before,
# flush, the footway, median and kerb cut round them (to read the old pieces back: tools/roads/landingcarry.py)
LANDINGS_RAISED = True
ARROW_STRAIGHT, ARROW_LEFT, ARROW_RIGHT = 1.0, 2.0, 3.0
ARROW_AHEAD_LEFT, ARROW_AHEAD_RIGHT, ARROW_LEFT_RIGHT = 4.0, 5.0, 6.0      # two ways out of one lane (the road shader)
ARROW_LEN, ARROW_BACK = 5.0, 13.0      # a lane arrow's length, and how far before its stop line its tail lies (m)
# (15 Nov 2026, Kobina: "the arrows that point to the wrong directions and the repeated arrows") lane arrows from the
# ways out of each junction (an approach's `turns`), none at a signalised crossing, each laid whole in one chunk on its
# own carriageway and one to a lane; False: as before (left in the left lane, right in the third, at every site)
ARROWS_BY_TURNS = True
# (15 Nov 2026) the lines of a carriageway mapped over a wider one not painted on it (overlap_mark_cuts), and no lane or
# centre line in a signal site past its stop lines (box_mark_cuts); False: as before
OVERLAP_MARKS = True
# (15 Nov 2026) gores where a slip road leaves or joins a carriageway, paved to a nose GORE_GAP wide and painted with
# chevrons (gore_fills, gore_chevrons); False: as before (grass from where the two part)
GORES = True
GORE_GAP, GORE_LEN = 4.0, 90.0
# Slip roads beside the carriageway (Kobina, 15 Nov 2026: yes to "Lay slip roads beside the carriageway so gores and
# chevrons form at the islands?"). OSM draws a slip road from a node on the carriageway's centre line, so it lay over
# the carriageway until it had drawn clear of it and the V between them, from where they parted, was grass or a kerbed
# island. Now a one-way link (cls 5-9) leaving or joining a wider carriageway at under 35 degrees comes out of it over
# SLIP_TAPER and runs on beside it (a lane added: the carriageway's edge line becomes a lane line there,
# overlap_mark_cuts) until its own line has drawn clear, the bend rounded over SLIP_ROUND; the V then opens past that,
# its tip a painted gore (gore_fills). Its node stays where it is (the junction and the lane graph as before); the
# editor shows it as drawn (ways-edit.json: the authored line). Not on decks, nor on roads laid out by hand.
SLIP_BESIDE = False
SLIP_TAPER, SLIP_REACH, SLIP_ROUND, SLIP_STEP = 30.0, 160.0, 4.0, 2.0
SLIP_NODE = 8_500_000_000_000_000      # the bent slip roads' new vertices: SLIP_NODE + way id * 256 + end * 128 + k
# furniture
F = {"streetlight": 0, "streetlight_double": 1, "streetlight_solar": 2, "utility_pole": 3, "utility_pole_lamp": 4,
     "traffic_light": 5, "stop_sign": 6, "giveway_sign": 7, "speed_sign": 8, "name_sign": 9, "bus_stop_pole": 10,
     "bus_shelter": 11, "billboard_large": 12, "billboard_medium": 13, "kiosk_container": 14, "kiosk_small": 15,
     "umbrella_stall": 16, "speed_bump": 17, "palm": 18, "bollard": 19,
     # (a speed bump, 17, is Ghana's speed ramp: a paved table, src/gen/roads.ts speedTable; an asphalt hump is its own)
     "speed_hump": 33}

LANE_W = {0: 3.6, 1: 3.5, 2: 3.4, 3: 3.3, 5: 3.4, 6: 3.4, 7: 3.3, 8: 3.3}
DEFAULT_W = {0: 7.5, 1: 7.2, 2: 7.0, 3: 6.8, 4: 7.0, 5: 4.5, 6: 4.5, 7: 4.2, 8: 4.0, 9: 4.0, 10: 5.4, 11: 5.0,
             12: 4.2, 13: 3.6, 14: 3.2, 15: 5.0, 16: 1.8, 17: 1.3, 18: 1.6, 19: 2.0, 20: 6.5}
TWO_WAY_EXTRA = {0: 7.5, 1: 6.0, 2: 5.0, 3: 3.0}    # added when a major class is mapped as one two-way way


def rnd(key: int, salt: int) -> float:
    return hash32((key * 2654435761 + salt * 40503) & 0xFFFFFFFF) / 4294967296.0


# ------------------------------------------------------------------------------------------- helpers
def way_width(t: dict, cls: int, oneway: bool) -> float:
    w = parse_length(t.get("width"))
    if w and 1.0 <= w <= 40:
        return w
    try:
        lanes = int(float((t.get("lanes") or "0").split(";")[0]))
    except ValueError:
        lanes = 0
    if lanes and cls in LANE_W:
        return max(lanes * LANE_W[cls], DEFAULT_W[cls] * 0.8)
    if lanes and cls in (4, 9, 10, 11):
        return max(lanes * 3.1, DEFAULT_W[cls])
    base = DEFAULT_W.get(cls, 5.0)
    if not oneway and cls in TWO_WAY_EXTRA:
        base += TWO_WAY_EXTRA[cls]
    return base


def lanes_of(t: dict, cls: int, oneway: bool, width: float) -> int:
    try:
        n = int(float((t.get("lanes") or "0").split(";")[0]))
    except ValueError:
        n = 0
    if n:
        return n
    if cls in PATHS or cls in (13, 14):
        return 1
    # one-way: by width; two-way: the same number each way (a 9.8 m secondary is two lanes and shoulders, not three lanes)
    return max(1, int(round(width / (3.4 if cls in MAJOR else 3.0)))) if oneway else 2 * max(1, int(round(width / 7.2)))


def sample_line(line: LineString, step: float, trim: float) -> np.ndarray:
    """(n, 4) array of (x, y, tx, ty) every `step` m, skipping `trim` m at both ends (vectorised)."""
    L = line.length
    if L - 2 * trim <= 0:
        return np.zeros((0, 4))
    d = np.arange(trim, L - trim + 1e-9, step)
    p = shapely.get_coordinates(shapely.line_interpolate_point(line, d))
    q = shapely.get_coordinates(shapely.line_interpolate_point(line, np.minimum(L, d + 1.0)))
    r = shapely.get_coordinates(shapely.line_interpolate_point(line, np.maximum(0.0, d - 1.0)))
    t = q - r
    n = np.hypot(t[:, 0], t[:, 1])[:, None]
    n[n == 0] = 1.0
    return np.hstack([p, t / n])


# ------------------------------------------------------------------------------------------- classifier
class S2Sampler:
    def __init__(self, path=None):
        """the composite over the box, or `path`: one rectangle's own (s2_part0.npz: the first city's)"""
        d = np.load(path or STAGE / "s2_composite.npz")
        self.b = {k: d[k] for k in ("blue", "green", "red", "nir", "swir16")}
        self.res = float(d["res"])
        b = d["bounds"] if "bounds" in d.files else DETAIL
        self.x0, self.y1 = float(b[0]), float(b[3])
        self.h, self.w = self.b["red"].shape

    def at(self, xs: np.ndarray, ys: np.ndarray) -> np.ndarray:
        """bilinear samples (n, 5); NaN where unavailable"""
        fx = (xs - self.x0) / self.res - 0.5
        fy = (self.y1 - ys) / self.res - 0.5
        i = np.clip(np.floor(fx).astype(int), 0, self.w - 2)
        j = np.clip(np.floor(fy).astype(int), 0, self.h - 2)
        tx = np.clip(fx - i, 0, 1)[:, None]
        ty = np.clip(fy - j, 0, 1)[:, None]
        out = []
        for k in ("blue", "green", "red", "nir", "swir16"):
            a = self.b[k]
            v = (a[j, i] * (1 - tx[:, 0]) + a[j, i + 1] * tx[:, 0]) * (1 - ty[:, 0]) + \
                (a[j + 1, i] * (1 - tx[:, 0]) + a[j + 1, i + 1] * tx[:, 0]) * ty[:, 0]
            out.append(v)
        return np.stack(out, axis=1)


def features(s2: S2Sampler, line: LineString, width: float, density: float, cls: int) -> np.ndarray | None:
    a = sample_line(line, 5.0, min(10.0, line.length * 0.2))
    if len(a) < 2:
        a = sample_line(line, max(line.length / 3, 0.5), 0.0)
    if not len(a):
        return None
    off = width / 2 + 12.0
    c = s2.at(a[:, 0], a[:, 1])
    l = s2.at(a[:, 0] - a[:, 3] * off, a[:, 1] + a[:, 2] * off)
    r = s2.at(a[:, 0] + a[:, 3] * off, a[:, 1] - a[:, 2] * off)
    bg = np.nanmean(np.stack([l, r]), axis=0)
    cm, bm = np.nanmedian(c, axis=0), np.nanmedian(bg, axis=0)
    if not np.all(np.isfinite(cm)) or not np.all(np.isfinite(bm)):
        return None
    B, G, R, N, S = cm
    bright = (B + G + R) / 3
    eps = 1e-4
    f = [B, G, R, N, S, bright, R / (G + eps), R / (B + eps), (N - R) / (N + R + eps), S / (N + eps), (S - N) / (S + N + eps),
         bright - (bm[0] + bm[1] + bm[2]) / 3, R / (G + eps) - bm[2] / (bm[1] + eps), (N - R) / (N + R + eps) - (bm[3] - bm[2]) / (bm[3] + bm[2] + eps),
         width, density, 1.0 if cls in (10, 11, 12) else 0.0, 1.0 if cls == 13 else 0.0, 1.0 if cls == 14 else 0.0, 1.0 if cls in (4, 9) else 0.0]
    return np.array(f, np.float64)


def fit_logistic(X: np.ndarray, y: np.ndarray, l2: float = 1e-2, iters: int = 60) -> np.ndarray:
    """Newton/IRLS logistic regression with an L2 penalty (no sklearn dependency). X already standardised."""
    Xb = np.hstack([X, np.ones((len(X), 1))])
    w = np.zeros(Xb.shape[1])
    for _ in range(iters):
        z = Xb @ w
        p = 1 / (1 + np.exp(-np.clip(z, -30, 30)))
        g = Xb.T @ (p - y) + l2 * np.r_[w[:-1], 0]
        H = (Xb * (p * (1 - p))[:, None]).T @ Xb + l2 * np.diag(np.r_[np.ones(len(w) - 1), 0])
        step = np.linalg.solve(H, g)
        w -= step
        if np.abs(step).max() < 1e-6:
            break
    return w


def predict(w: np.ndarray, X: np.ndarray) -> np.ndarray:
    return 1 / (1 + np.exp(-np.clip(np.hstack([X, np.ones((len(X), 1))]) @ w, -30, 30)))



# ------------------------------------------------------------------------------------------- surface overrides and prior
EDITS = CACHE.parent.parent / "public" / "edits" / "city-edits.json"
OVERRIDE_TAG = {"asphalt": "asphalt", "dirt": "unpaved", "laterite": "unpaved", "gravel": "gravel", "concrete": "concrete",
                "pavers": "paving_stones", "concreteOld": "concrete:plates", "asphaltNew": "asphalt:new",
                "asphaltDusty": "asphalt:dusty"}


def surface_overrides() -> dict[int, str]:
    """Road surfaces set by hand in the toolbox (public/edits/city-edits.json "surfaces": way id -> surface): they win
    over OSM tags and the classifier, and count as surveyed roads for the classifier and the neighbourhood prior."""
    import json
    if not EDITS.exists():
        return {}
    try:
        rows = json.loads(EDITS.read_text()).get("surfaces", [])
    except (ValueError, OSError):
        return {}
    return {int(r["way"]): OVERRIDE_TAG[r["surface"]] for r in rows if r.get("surface") in OVERRIDE_TAG and "way" in r}


# Lanes each way on the dual carriageways that OSM tags short or not at all, counted on satellite imagery (Google:
# Airbus / Maxar 2026, looked at only, 11 Oct 2026, tools/roads/satlook.mjs). They only ever raise a count.
LANES_CHECKED = {"Independence Avenue": 3, "Liberation Road": 3, "Ring Road Central": 3, "Nsawam Road": 3,
                 "J.J. Rawlings Avenue": 3, "La Road": 3, "George Walker Bush Highway": 3, "Graphic Road": 3,
                 "Teshie Road": 3, "Accra-Tema Beach Road": 3}
# Paved shoulder outside the lanes of a one-way carriageway, by class (m), outside the built-up streets (which have
# kerbs): the hard shoulder of the motorway and the trunk roads, the wide verges of the suburban primaries.
SHOULDER = {0: 2.2, 1: 2.0, 2: 1.4, 5: 1.0, 6: 1.0}


def lane_overrides() -> dict[int, int]:
    """Lane counts set by hand (public/edits/city-edits.json "lanes": [{"way": id, "lanes": n}]; n is the way's own
    count: one carriageway of a dual road, or both directions of a two-way road). They win over tags and the checks."""
    import json
    if not EDITS.exists():
        return {}
    try:
        rows = json.loads(EDITS.read_text()).get("lanes", [])
    except (ValueError, OSError):
        return {}
    return {int(r["way"]): int(r["lanes"]) for r in rows if "way" in r and 1 <= int(r.get("lanes", 0)) <= 12}


# Stretches of roads changed in the editor (public/edits/city-edits.json "roads", src/roads/types.ts RoadEdit). A stretch
# is the fraction t0..t1 of the way's line as this stage lays it out (after the node edits, and after a "oneway=-1" way
# is turned round; the whole way without them), or, picked by its end nodes (n0, n1), the line between them. It becomes
# a way of its own: it keeps the way's id and tags, and where it is cut from the rest of the way the two share a new
# node. It takes its edit: hidden (left out), a width (m) and a lane count (the width follows the lanes when only they
# are given; either counts as measured, so the buildings beside it do not narrow it), a surface, one way or two, a new
# centreline (`line`, local metres, from where the stretch starts to where it ends; laid as drawn: the dual
# carriageways' sideways moves leave it alone), its sides (kerb, footway and its paving, drain, shoulder, guardrail),
# its markings, its street lights, palms, stalls, billboards, bus stops and speed bumps. What an edit leaves unset is
# laid out as the stage lays it out.
SYN_NODE = 9_000_000_000_000_000      # new nodes: past every OSM node id, inside a double's exact integers
NEW_NODE = 8_000_000_000_000_000      # the editor's new nodes (src/roads/types.ts NEW_NODE), below the stage's own


def _edit_rows(key: str) -> list:
    """one list of the edits file (public/edits/city-edits.json); [] without the file, the list, or readable JSON"""
    import json
    if not EDITS.exists():
        return []
    try:
        rows = json.loads(EDITS.read_text()).get(key, [])
    except (ValueError, OSError):
        return []
    return rows if isinstance(rows, list) else []


#: what of an edit the road workers read at run time (src/roads/cityLook.ts bakedEdit): nothing here lays it out
LIVE_EDIT, LIVE_SIDE = ("look", "lookLine", "lookW"), ("kerbPaint", "kerbStyle", "pavers", "walkMat")
EDIT_WHERE = {"id", "note", "way", "t0", "t1", "n0", "n1"}


def baked_edit(r: dict) -> dict | None:
    """an edit without what is read at run time; None when nothing of it is left to lay out (the way is not cut for it)"""
    o = {k: v for k, v in r.items() if k not in LIVE_EDIT}
    if isinstance(o.get("sides"), dict):
        sides = {k: {a: b for a, b in v.items() if a not in LIVE_SIDE} for k, v in o["sides"].items() if isinstance(v, dict)}
        o["sides"] = {k: v for k, v in sides.items() if v}
        if not o["sides"]:
            del o["sides"]
    return o if set(o) - EDIT_WHERE else None


def road_edits(rows: list | None = None) -> dict[int, list]:
    """the edits file's "roads" (or `rows`, e.g. the ones a run baked) by way id"""
    out: dict[int, list] = defaultdict(list)
    for r in (_edit_rows("roads") if rows is None else rows):
        if "way" not in r:
            continue
        r = baked_edit(r)
        if r is None:
            continue
        t0, t1 = max(0.0, min(1.0, float(r.get("t0", 0.0)))), max(0.0, min(1.0, float(r.get("t1", 1.0))))
        # (a stretch picked by its nodes is measured where the nodes are, once the way is laid out: edits_on)
        if t1 - t0 > 1e-4 or ("n0" in r and "n1" in r):
            out[int(r["way"])].append({**r, "t0": t0, "t1": t1})
    return out


def edits_on(line: LineString, ids, edits: list) -> list:
    """A way's edits with the stretches picked by their nodes (n0, n1) set to the fractions of the way's line at those
    nodes (swapped when n1 comes first); where either node is not on the way (taken out since), the edit's own t0, t1.
    A ring's closing node counts at its end when it ends a stretch. Stretches of nothing are left out."""
    out, sv, at = [], None, None
    for e in edits:
        if "n0" in e and "n1" in e:
            if sv is None:
                sv, L = _cum(line.coords), line.length
                at = defaultdict(list)
                for i, n in enumerate(ids):
                    at[int(n)].append(i)
            try:
                i0s, i1s = at.get(int(e["n0"])), at.get(int(e["n1"]))
            except (TypeError, ValueError):
                i0s = i1s = None
            if i0s and i1s and L > 0:
                i0 = i0s[0]
                i1 = next((i for i in i1s if i > i0), i1s[0])
                if i1 < i0:
                    i0, i1 = i1, i0
                e = {**e, "t0": float(sv[i0] / L), "t1": float(min(1.0, sv[i1] / L))}
        if e["t1"] - e["t0"] > 1e-4:
            out.append(e)
    return out


DRAIN_EDIT = {"none": D_NONE, "open": D_OPEN, "slab": D_SLAB, "ditch": D_DITCH}
DRAIN_EDIT_W = {D_OPEN: 0.6, D_SLAB: 0.7, D_DITCH: 0.8}          # a drain's width when the edit gives none and there was none


def side_edits(ways: list) -> int:
    """The sides of the stretches changed in the editor (RoadEdit.sides, l: left of the line's direction = side 1, r:
    right = -1): the kerb, the footway, the drain and its width, the shoulder take what the edit sets, over the stage's
    own cross-section and the hand-laid sites'. The guardrail (`guard`) is kept on
    the way by side for the overlays and the barriers; a kerb set by an edit is laid on its own side only (`kerb_edit`;
    2, painted, is kind 2 in the kerb lines). Returns the sides changed."""
    n = 0
    for w in ways:
        sides = (w.get("edit") or {}).get("sides")
        if not isinstance(sides, dict):
            continue
        for key, side in (("l", 1), ("r", -1)):
            se = sides.get(key)
            if not isinstance(se, dict) or not se:
                continue
            p = dict(w["profile"][side])            # (the sites' profiles are not shared, but a copy costs nothing)
            if se.get("kerb") in (0, 1, 2):
                p["kerb"] = int(se["kerb"])
                w["kerb_edit"] = True                # its kerbs are laid side by side (the stage's go along both sides)
            if se.get("walk") is not None:
                p["sidewalk"] = max(0.0, min(12.0, float(se["walk"])))
            if se.get("drain") in DRAIN_EDIT:
                p["drain"] = DRAIN_EDIT[se["drain"]]
                if p["drain"] == D_NONE:
                    p["drain_w"] = 0.0
                elif p["drain_w"] <= 0:
                    p["drain_w"] = DRAIN_EDIT_W[p["drain"]]
            if se.get("drainW") is not None and p["drain"] != D_NONE:
                p["drain_w"] = max(0.2, min(4.0, float(se["drainW"])))
            if se.get("shoulder") is not None:
                p["shoulder"] = max(0.0, min(6.0, float(se["shoulder"])))
            w["profile"] = {**w["profile"], side: p}
            if isinstance(se.get("guard"), bool):
                w.setdefault("guard", {})[side] = se["guard"]
            n += 1
    return n


def way_del(e: dict) -> bool:
    """a node taken out of one road only (`del` with that road's `way` and no `after`: a junction's node the other roads
    there keep; src/roads/nodeEdits.ts isWayDel)"""
    return bool(e.get("del")) and "way" in e and "after" not in e


def way_join(e: dict) -> bool:
    """a road joined to another at a node (`to` with that road's `way`: where it had node `id` it goes through node `to`,
    another road's, so they meet there; src/roads/nodeEdits.ts isJoin)"""
    return "to" in e and "way" in e and not e.get("del")


def node_edits(rows: list | None = None) -> list[dict]:
    """Nodes of the city's roads changed in the editor (public/edits/city-edits.json "nodes", or `rows`; src/roads/types.ts
    NodeEdit): moved (x, y), taken out (del: of every road it is on, or with `way` of that road only), or new (an id from
    NEW_NODE up, on `way` after node `after`, at x, y), or joined (`to` with `way`: that road goes through node `to`
    where it had this one). The entries for one node are merged in the file's order, a node's taking out of one road or
    join of it apart from its other entries; the list is in the order they first appear."""
    merged: dict = {}
    for r in (_edit_rows("nodes") if rows is None else rows):
        try:
            nid = int(r["id"])
            key = (nid, int(r["way"])) if way_del(r) or way_join(r) else nid
        except (KeyError, TypeError, ValueError):
            continue
        merged.setdefault(key, {}).update(r)
    return [{**r, "id": k[0] if isinstance(k, tuple) else k} for k, r in merged.items()]


def apply_node_edits(roads: list, points: list, edits: list, stats: Counter) -> tuple[list, list]:
    """osm["roads"] (wid, tags, xy, ids) and osm["points"] (nid, tags, x, y) with the editor's node edits. New nodes go
    into their way right after the first time its `after` node comes (in the file's order, so a new node can follow
    another new one); then joined ways go through the node they were joined to in place of theirs (at that node's
    place: its new one if moved or new, else where a way has it); then moved nodes take their new place in every way
    they are on (a junction moves with all its roads); then taken-out nodes leave every way (or, taken out of one road, that way alone), except where that would
    leave fewer than two (a ring closed on one of them is closed again on its next node). Points on a moved node move
    with it; those on a node taken out of every way go (one taken out of a single road keeps its points: the other
    roads there keep the node). Ways that no edit touches stay the same objects."""
    ins = [e for e in edits if e["id"] >= NEW_NODE and "way" in e and "after" in e and "x" in e and "y" in e and not e.get("del")
           and not way_join(e)]
    new = {e["id"] for e in ins}
    moves = {e["id"]: (float(e["x"]), float(e["y"])) for e in edits if "x" in e and "y" in e and not e.get("del") and e["id"] not in new
             and not way_join(e)}
    dels = {e["id"] for e in edits if e.get("del") and not way_del(e)}
    wdels: dict[int, set] = defaultdict(set)              # way -> the nodes taken out of it alone
    for e in edits:
        if way_del(e):
            wdels[int(e["way"])].add(int(e["id"]))
    out = list(roads)
    if ins:
        at = {wid: i for i, (wid, _t, _xy, _ids) in enumerate(out)}
        for e in ins:
            i = at.get(int(e["way"]))
            if i is None:
                stats["nodes_new_no_way"] += 1
                continue
            wid, t, xy, ids = out[i]
            hit = np.flatnonzero(np.asarray(ids) == int(e["after"]))
            if not len(hit):
                stats["nodes_new_no_after"] += 1
                continue
            j = int(hit[0]) + 1
            out[i] = (wid, t, np.insert(np.asarray(xy, np.float64), j, (float(e["x"]), float(e["y"])), axis=0),
                      np.insert(np.asarray(ids, np.int64), j, e["id"]))
            stats["nodes_new"] += 1
    joins: dict[int, dict[int, int]] = defaultdict(dict)  # way -> {its node: the node it goes through instead}
    joined_at: dict[int, set] = {}                        # way -> the places in it a join put a node (kept from its own takings out)
    for e in edits:
        if way_join(e):
            joins[int(e["way"])][int(e["id"])] = int(e["to"])
    if joins:
        # where each node joined to stands: moved or new, its edit's place; else where the first way that has it has it
        place = {**moves, **{e["id"]: (float(e["x"]), float(e["y"])) for e in ins}}
        want = {t for j in joins.values() for t in j.values() if t not in place}
        if want:
            for _wid, _t, xy, ids in out:
                for j, nid in enumerate(ids):
                    if int(nid) in want and int(nid) not in place:
                        place[int(nid)] = (float(xy[j][0]), float(xy[j][1]))
        for i, (wid, t, xy, ids) in enumerate(out):
            jw = joins.get(int(wid))
            if not jw:
                continue
            ids = np.array(ids, np.int64)
            xy = np.array(xy, np.float64)
            hit = 0
            for j, nid in enumerate(ids.tolist()):
                to = jw.get(int(nid))
                if to is None:
                    continue
                if to not in place:
                    stats["nodes_join_no_node"] += 1
                    continue
                ids[j], xy[j] = to, place[to]
                joined_at.setdefault(int(wid), set()).add(j)
                hit += 1
            if hit:
                out[i] = (wid, t, xy, ids)
                stats["nodes_joined"] += hit
    if moves or dels or wdels:
        mv = np.fromiter(moves, np.int64, len(moves))
        dl = np.fromiter(dels, np.int64, len(dels))
        # the ways with any of those nodes, found in one pass over all the node ids (and those a node was taken out of
        # alone, by their ids)
        lens = np.fromiter((len(r[3]) for r in out), np.int64, len(out))
        every = np.concatenate([np.asarray(r[3], np.int64) for r in out]) if out else np.zeros(0, np.int64)
        hit = np.isin(every, np.concatenate([mv, dl]))
        touched = set(np.repeat(np.arange(len(out)), lens)[hit].tolist())
        if wdels:
            touched.update(i for i, r in enumerate(out) if int(r[0]) in wdels)
        for i in sorted(touched):
            wid, t, xy, ids = out[i]
            ids = np.asarray(ids, np.int64)
            m, d = np.isin(ids, mv), np.isin(ids, dl)
            wd, alone = wdels.get(int(wid)), 0
            if wd:
                one = np.isin(ids, np.fromiter(wd, np.int64, len(wd)))
                # (a node this road was joined to stays where its taking out of this road names the same node: the
                # road was broken away from it and joined to it again; src/roads/nodeEdits.ts does the same)
                for j in joined_at.get(int(wid), ()):
                    one[j] = False
                alone = int((one & ~d).sum())
                d = d | one
            xy = np.array(xy, np.float64)
            for j in np.flatnonzero(m):
                xy[j] = moves[int(ids[j])]
            stats["node_moves_in_ways"] += int(m.sum())
            if d.any():
                closed = len(ids) > 2 and ids[0] == ids[-1]
                keep = ~d
                if int(keep.sum()) - (1 if closed and keep[0] else 0) < 2:
                    stats["node_dels_kept"] += 1               # the way would be gone: the node stays on it
                else:
                    xy, ids = xy[keep], ids[keep]
                    if closed and ids[0] != ids[-1]:
                        xy, ids = np.vstack([xy, xy[:1]]), np.append(ids, ids[0])
                    stats["node_dels_in_ways"] += int(d.sum())
                    stats["node_way_dels"] += alone
            out[i] = (wid, t, xy, ids)
    pts = points
    if moves or dels:
        pts = [(nid, t, *moves[nid]) if nid in moves else (nid, t, x, y) for nid, t, x, y in points if nid not in dels]
    return out, pts


def attach_ends(roads: list, edits: list, stats: Counter) -> tuple[list, list]:
    """Road ends the editor placed on another road joined to it there, as the editor's drawn roads meet (Kobina, 14 Nov
    2026: "joining roads to make T, Y (or λ sometimes), V, + style junction is easy with that approach. moving where road
    A joins road B doesn't reshape road B"). The editor stores only where it put the end (a node moved or added, the
    end of one way and no other's); here, each run, an end within road B's half width and 3 m of B's line meets B: at
    B's node there when one is within 0.3 m (a V or λ at B's end, a + where another end met it or at B's own node), the
    end taking that node; else its node goes into B's line where it falls (on the line: B keeps its shape), a T. The
    end moves onto B's line (by its distance to it, at most a few metres). Nothing of B is stored in the edits: moving A's
    end, or B, finds the meeting again on the next run, or none. Returns the roads and what was attached, for the
    editor's road index (write_edit_index `att`: [0, end, B] put into B, or [1, end, A, node] A's end taken as B's node)."""
    placed = set()
    for e in edits:
        if e.get("del") or "x" not in e or "y" not in e or "to" in e:
            continue
        placed.add(int(e["id"]))
    if not placed:
        return roads, []
    cnt = Counter()                                  # (roads only: an end a footpath also reaches is still free)
    for _wid, t, _xy, ids in roads:
        cls = CLS.get(t.get("highway"))
        if cls is None or cls in PATHS:
            continue
        for n in set(int(x) for x in ids):
            cnt[n] += 1
    ends = []                                        # (way index, 0 start / -1 end, node)
    for i, (_wid, t, _xy, ids) in enumerate(roads):
        cls = CLS.get(t.get("highway"))
        if cls is None or cls in PATHS or len(ids) < 2 or int(ids[0]) == int(ids[-1]):
            continue
        for at in (0, -1):
            n = int(ids[at])
            if n in placed and cnt[n] == 1:
                ends.append((i, at, n))
    if not ends:
        return roads, []
    lines, info = [], []
    for i, (_wid, t, xy, _ids) in enumerate(roads):
        cls = CLS.get(t.get("highway"))
        if cls is None or cls in PATHS or t.get("bridge") or len(xy) < 2:
            continue
        oneway = t.get("oneway") in ("yes", "1", "true", "-1")
        lines.append(LineString(np.asarray(xy, np.float64)[:, :2]))
        info.append((i, way_width(t, cls, oneway) / 2))
    tree = shapely.STRtree(lines)
    out = list(roads)
    att = []
    for i, at, n in ends:
        wid, t, xy, ids = out[i]
        p = Point(float(xy[at][0]), float(xy[at][1]))
        best = None
        for h in tree.query(p.buffer(25.0)):
            j, hw = info[h]
            if j == i:
                continue
            d = lines[h].distance(p)
            if d <= hw + 3.0 and (best is None or d - hw < best[0]):
                best = (d - hw, h, j)
        if best is None:
            continue
        _, h, j = best
        bw, bt, bxy, bids = out[j]
        bxy = np.asarray(bxy, np.float64)
        bids = np.asarray(bids, np.int64)
        # where on B (its line as it now is: an earlier end may have gone into it)
        line = LineString(bxy[:, :2])
        s = line.project(p)
        q = line.interpolate(s)
        near = int(np.argmin(np.hypot(bxy[:, 0] - q.x, bxy[:, 1] - q.y)))
        xy = np.array(xy, np.float64)
        ids = np.array(ids, np.int64)
        if math.hypot(bxy[near, 0] - q.x, bxy[near, 1] - q.y) < 0.3:
            v = int(bids[near])
            ids[at], xy[at, :2] = v, bxy[near, :2]
            out[i] = (wid, t, xy, ids)
            att.append([1, n, int(wid), v])
            stats["ends_attached_node"] += 1
            continue
        cum = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(bxy[:, :2], axis=0).T))])
        k = int(np.searchsorted(cum, s, side="right"))           # q falls between vertices k-1 and k
        k = min(max(k, 1), len(bxy) - 1)
        row = np.array(bxy[k - 1], np.float64)
        row[:2] = (q.x, q.y)
        out[j] = (bw, bt, np.insert(bxy, k, row, axis=0), np.insert(bids, k, n))
        xy[at, :2] = (q.x, q.y)
        out[i] = (wid, t, xy, ids)
        att.append([0, n, int(bw)])
        stats["ends_attached"] += 1
    return out, att


def pin_edited_nodes(ways: list, edits: list, stats: Counter, skip: set | None = None) -> int:
    """The nodes moved or added in the editor put back exactly where the editor put them, in every way (and every piece
    of a way) that has them, once the carriageways have been moved sideways (shift_line), the medians closed and the
    bridges' nodes welded. The editor lays a node in the city as the stage left it (ways-edit.json, after those moves),
    so without this the node moved twice and the bake came out a metre or more from the preview; and the ways of a
    junction, each moved by its own amount, met at one point again only where the node was moved. Ways with none of
    those nodes are left as they are; a piece pinned shorter than half a metre stays as it was. Returns the vertices
    moved (stats: nodes_pinned_ways, the ways; nodes_pin_kept, the pieces left)."""
    at: dict[int, tuple[float, float]] = {}
    for e in edits:
        if e.get("del") or "x" not in e or "y" not in e:
            continue
        nid = int(e["id"])
        if skip and nid in skip:                 # (an end placed on another road: it goes where that road is: the weld)
            continue
        if nid < SYN_NODE:                       # (the stage's own cut nodes are numbered anew each run)
            at[nid] = (float(e["x"]), float(e["y"]))
    if not at or not ways:
        return 0
    keys = np.fromiter(at, np.int64, len(at))
    lens = np.fromiter((len(w["ids"]) for w in ways), np.int64, len(ways))
    every = np.concatenate([np.asarray(w["ids"], np.int64) for w in ways])
    hit = np.isin(every, keys)
    n = 0
    for k in np.unique(np.repeat(np.arange(len(ways)), lens)[hit]).tolist():
        w = ways[k]
        cs = list(w["line"].coords)
        if len(cs) != len(w["ids"]):
            continue
        moved, out = 0, []
        for nid, c in zip(w["ids"], cs):
            p = at.get(int(nid))
            if p is None:
                out.append(c)
                continue
            if abs(c[0] - p[0]) > 1e-3 or abs(c[1] - p[1]) > 1e-3:
                moved += 1
            out.append((p[0], p[1], *c[2:]))
        if not moved:
            continue
        line = LineString(out)
        if line.length < 0.5:
            stats["nodes_pin_kept"] += 1
            continue
        w["line"] = line
        n += moved
        stats["nodes_pinned_ways"] += 1
    return n


def edit_pieces(wid: int, line: LineString, ids: list, edits: list, syn: dict) -> list:
    """The way cut where its edited stretches start and end: [(line, node ids, the edit or None, t0, t1)], in order. A cut within
    0.3 m of a vertex is made at the vertex; `syn` keeps the new nodes by where they are, so the two sides share one."""
    cs, L = list(line.coords), line.length
    sv = _cum(cs)
    ts = sorted({0.0, 1.0} | {e["t0"] for e in edits} | {e["t1"] for e in edits})

    def point(t: float):
        s = t * L
        k = int(np.argmin(np.abs(sv - s)))
        if abs(sv[k] - s) < 0.3:
            return cs[k], int(ids[k]), k
        key = (wid, round(t, 6))
        if key not in syn:
            syn[key] = SYN_NODE + len(syn)
        p = line.interpolate(s)
        return (p.x, p.y), syn[key], None

    out = []
    for a, b in zip(ts[:-1], ts[1:]):
        if b - a < 1e-6:
            continue
        edit = merge_edits([e for e in edits if e["t0"] <= a + 1e-9 and e["t1"] >= b - 1e-9], a, b)
        (pa, na, ka), (pb, nb, kb) = point(a), point(b)
        pc, pi = [pa], [na]
        for k in range(len(cs)):
            if a * L < sv[k] < b * L and k != ka and k != kb:
                pc.append(cs[k]); pi.append(int(ids[k]))
        pc.append(pb); pi.append(nb)
        if edit and edit.get("line") and len(edit["line"]) >= 2:
            mid = [tuple(map(float, q[:2])) for q in edit["line"][1:-1]]
            mids = []
            for i in range(len(mid)):
                mids.append(SYN_NODE + len(syn))
                syn[(wid, a, "line", i)] = mids[-1]
            pc, pi = [pa, *mid, pb], [na, *mids, nb]
        if len(pc) >= 2 and LineString(pc).length > 0.5:
            out.append((LineString(pc), pi, edit, a, b))
    return out


def merge_edits(cover: list, a: float, b: float) -> dict | None:
    """The edits that cover a piece of a way (from t a to b) as one: the broadest first, each narrower one over it (a
    stretch's lanes over the whole road's, its left kerb over the whole road's left footway: `sides` and `marks` merge
    field by field), in the file's order where they are as broad. One edit is itself. A new centreline (`line`) is only
    its own stretch's. `_from` keeps the edits it was made of: their bus stops and bumps are each laid once, on the
    pieces of the stretch they were put on."""
    if len(cover) <= 1:
        return cover[0] if cover else None
    out: dict = {}
    for e in sorted(cover, key=lambda e: -(e["t1"] - e["t0"])):
        for k, v in e.items():
            if k in ("sides", "marks") and isinstance(v, dict) and isinstance(out.get(k), dict):
                if k == "sides":
                    out[k] = {sd: {**(out[k].get(sd) or {}), **(v.get(sd) or {})} for sd in set(out[k]) | set(v)}
                else:
                    out[k] = {**out[k], **v}
            elif k == "line" and not (abs(e["t0"] - a) < 1e-9 and abs(e["t1"] - b) < 1e-9):
                continue
            else:
                out[k] = v
    out["_from"] = cover
    return out


def way_pieces(roads: list, dom, redits: dict, syn: dict, stats: Counter):
    """The OSM ways this stage builds (osm["roads"] after the node edits), in its order, as the pieces the editor's
    stretches cut them into: (wid, tags, class, the whole way's line, its one-way tag, the piece's line, its node ids,
    its edit or None, t0, t1, whether the way was cut), leaving out the pieces the editor hid. Lines run in the way's
    direction (a "oneway=-1" way turned round). tools/editor/edit_index.py lays the ways out with it too."""
    for wid, t, xy, ids in roads:
        cls = CLS.get(t.get("highway"))
        if cls is None or t.get("area") == "yes" or wid in cuts.DROP or wid in earthworks.DROP \
                or (t.get("tunnel") not in (None, "no") and wid not in cuts.UNDER_IDS and wid not in earthworks.KEEP):
            continue
        whole = line = LineString(xy)
        if line.length < 0.5 or not line.intersects(dom):
            continue
        oneway = t.get("oneway") in ("yes", "1", "true", "-1") or t.get("junction") in ("roundabout", "circular")
        if t.get("oneway") == "-1":
            line = LineString(line.coords[::-1]); ids = ids[::-1]
        # (a way with stretches changed in the editor goes on as its pieces; a stretch picked by its nodes is measured
        # on the line as it is now laid out)
        pe = edits_on(line, ids, redits[wid]) if wid in redits else None
        for pl, pids, edit, ta, tb in (edit_pieces(wid, line, ids, pe, syn) if pe else [(line, ids, None, 0.0, 1.0)]):
            if edit and edit.get("hidden"):
                stats["edit_hidden"] += 1
                continue
            yield wid, t, cls, whole, oneway, pl, pids, edit, ta, tb, bool(pe)


def fix_lanes(ways: list, stats: Counter) -> None:
    """Lane counts and widths beyond the tags: hand overrides, the corridors counted on imagery, short stretches tagged
    narrower than the road on both sides of them, and the paved shoulders of the big one-way carriageways (`sh`, on the
    right of travel: the lanes keep the left of the widened surface)."""
    ov = lane_overrides()
    for w in ways:
        w["grown"] = 0.0             # metres added to the tagged width (lanes found on imagery, shoulders)
        if w["cls"] in PATHS:
            continue
        n0 = w["lanes"]
        if w["id"] in ov:
            w["lanes"] = ov[w["id"]]
            stats["lanes_by_hand"] += 1
        elif w["oneway"] and not w["roundabout"] and w["cls"] in (0, 1, 2, 3) and LANES_CHECKED.get(w["name"], 0) > n0:
            w["lanes"] = LANES_CHECKED[w["name"]]
            stats["lanes_checked"] += 1
        if w["lanes"] != n0:
            w0 = w["width"]
            w["width"] = max(w["width"], w["lanes"] * LANE_W.get(w["cls"], 3.3)) if w["lanes"] > n0 else w["lanes"] * LANE_W.get(w["cls"], 3.3)
            w["grown"] = max(0.0, w["width"] - w0)
    # a short stretch between two wider stretches of the same road
    starts, ends = defaultdict(list), defaultdict(list)
    for k, w in enumerate(ways):
        if w["oneway"] and w["name"] and w["cls"] in MAJOR:
            starts[(int(w["ids"][0]), w["name"])].append(k)
            ends[(int(w["ids"][-1]), w["name"])].append(k)
    for k, w in enumerate(ways):
        if not (w["oneway"] and w["name"] and w["cls"] in MAJOR) or w["id"] in ov or w["line"].length > 600:
            continue
        before = [ways[j]["lanes"] for j in ends.get((int(w["ids"][0]), w["name"]), []) if j != k]
        after = [ways[j]["lanes"] for j in starts.get((int(w["ids"][-1]), w["name"]), []) if j != k]
        if before and after and min(max(before), max(after)) > w["lanes"]:
            w["lanes"] = min(max(before), max(after))
            w0 = w["width"]
            w["width"] = max(w["width"], w["lanes"] * LANE_W.get(w["cls"], 3.3))
            w["grown"] += w["width"] - w0
            stats["lanes_gap_filled"] += 1
    for w in ways:
        sh = SHOULDER.get(w["cls"], 0.0) if w["oneway"] and not w["roundabout"] else 0.0
        if sh and w["density"] > 0.2:
            sh = 0.0            # built up: kerbs, not shoulders (and the widening would eat the planted medians)
        w["width"] += sh
        w["grown"] += sh
        w["sh"] = sh


def shift_line(line: LineString, d: float) -> LineString:
    """the line moved d metres to its left (negative: right), vertex for vertex (mitred), so node ids stay aligned"""
    c = np.asarray(line.coords, np.float64)[:, :2]
    seg = c[1:] - c[:-1]
    ln = np.maximum(np.hypot(seg[:, 0], seg[:, 1]), 1e-9)
    nrm = np.stack([-seg[:, 1] / ln, seg[:, 0] / ln], axis=1)
    out = c.copy()
    for i in range(len(c)):
        a = nrm[max(0, i - 1)]; b = nrm[min(len(nrm) - 1, i)]
        m = a + b
        ml = math.hypot(m[0], m[1])
        if ml < 1e-6:
            m, ml = a, 1.0
        m = m / ml
        out[i] = c[i] + m * (d / max(0.5, float(m[0] * a[0] + m[1] * a[1])))
    return LineString(out)


def weld_near_bridges(ways: list, reach: float = 300.0) -> int:
    """Carriageways are moved sideways one way at a time (shift_line), by amounts that differ from way to way, so two
    ways of one road no longer meet at the node they share: up to a couple of metres apart. Draped on the ground that
    is hidden by the union of their surfaces; where the roads become decks (a flyover's ramp and the road it runs on
    into) the decks end side by side. Within `reach` of a bridge, every shared node goes back to one position: where
    the way it lies inside of has it (a road running through), else the mean of the ends that meet there."""
    blines = [w["line"] for w in ways if w["bridge"]]
    if not blines:
        return 0
    btree = shapely.STRtree([b.buffer(reach, quad_segs=2) for b in blines])
    near = [k for k, w in enumerate(ways) if len(btree.query(w["line"], predicate="intersects"))]
    drawn_nodes = {int(n) for w in ways if w.get("drawn") or w.get("realigned") for n in w["ids"]}  # laid out by hand: as they are
    at: dict[int, list] = defaultdict(list)             # node -> [(is an end, x, y)]
    for k in near:
        ids, cs = ways[k]["ids"], list(ways[k]["line"].coords)
        for i, (n, c) in enumerate(zip(ids, cs)):
            at[int(n)].append((i == 0 or i == len(ids) - 1, c[0], c[1]))
    target = {}
    for n, ps in at.items():
        if n in drawn_nodes or len(ps) < 2 or max(math.hypot(p[1] - ps[0][1], p[2] - ps[0][2]) for p in ps) < 0.05:
            continue
        through = [p for p in ps if not p[0]] or ps
        target[n] = (sum(p[1] for p in through) / len(through), sum(p[2] for p in through) / len(through))
    if target:
        for k in near:
            w = ways[k]
            if any(int(n) in target for n in w["ids"]):
                w["line"] = LineString([target.get(int(n), c) for n, c in zip(w["ids"], w["line"].coords)])
    return len(target)


#: weld every junction the carriageway shifts pulled apart, not only near bridges (Kobina, 14 Nov 2026: 1,740 shared nodes
#: whose roads ended up to 6 m apart, lane markings and stop lines crossing at them); False: near bridges only, as before
WELD_JUNCTIONS = True
# How roads meet (Kobina, 14 Nov and 18 Dec 2026: "I hate the nasty looking rounded caps and other funny shapes"):
# join_roads. A road of another width runs into the next over a taper this long for each metre its edge moves (m), at
# most TAPER_MAX; a step under TAPER_STEP is left.
TAPER, TAPER_MAX, TAPER_STEP = 5.0, 25.0, 0.25
#: how far back from a junction a road bends to meet it (m; at most half the road)
WELD_TAPER = 25.0
# A road's lane, centre and edge lines stop where they cross the carriageway of a road they meet (Kobina, 14 Nov 2026:
# "repeated lane markings ... mostly on dual carriage ways"): a road through the junction cuts every line, a side road
# ending on a road it passes breaks only that road's edge line across its mouth (lane lines run on past a T), and a road
# ending there stops its lines at the other's edge. False: a circle round each junction node cuts every line, as before
# (it missed the crossings of skewed and dual-carriageway junctions, and a T of two roads of one class had none).
# Live 14 Nov 2026 (Kobina: "commit and continue, don't wait for me").
JUNCTION_MARKS = True
JUNCTION_MARKS_REACH = 80.0     # how far from the node a road that cuts another's lines does so (m)


# the order roads give way in at a junction (earlier: the junction is its): the major classes, then the minor ones
_OWN_RANK = {c: i for i, c in enumerate([0, 1, 2, 3, 20, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14])}


def join_roads(ways: list, ground: list, node_ways: dict, node_xy: dict, stats: Counter) -> None:
    """How the ground roads' surfaces meet (their polygons, w["poly"], made here). No road ends in a round cap:
    - an end at a node a road runs through, a dead end and an end at a deck are cut square (at a deck, 0.8 m on under it),
      and nothing of a side road reaches past the road it joins;
    - where no road runs through, the two ends nearest a straight line (the better road's first) are one road: they meet
      on the line halving the angle between them, the corner outside a bend filled; the others join that road as side
      roads, but for a third arm that also runs on from one of them (a carriageway splitting in two), which meets it as
      the second does;
    - a road running on into narrower ones does so over a taper on each side (w["tapers"]: its edges, for the kerbs);
    - where the surfaces differ (one set by hand, asphalt against laterite), the road through a junction keeps its own
      across it and the others stop at its edge, so the change is a line across a road, never a disc or a wedge."""
    rank = lambda g: (_OWN_RANK.get(g["cls"], 99), -g["width"])
    pieces = defaultdict(list)
    for g in ground:
        pieces[g["_k"]].append(g)
    flat: dict[int, dict] = defaultdict(dict)      # id(piece) -> {end: how far on past it (m)}
    clips: dict[int, list] = defaultdict(list)     # id(piece) -> areas taken off it at its ends
    adds: dict[int, list] = defaultdict(list)      # id(piece) -> tapers
    sides = []                                     # (the owners, the pieces joining them, the node, reach)
    open_ends = {(id(g), e) for g in ground if g["line"].length > 0 for e in (0, 1)}
    end_at = {}
    for g in ground:
        cs = g["line"].coords
        end_at[id(g)] = (cs[0], cs[-1])

    def out_dir(g, e, reach=3.0):
        L = g["line"]
        d = min(reach, L.length / 2)
        q = L.interpolate(d if e == 0 else L.length - d)
        c = end_at[id(g)][e]
        n = math.hypot(q.x - c[0], q.y - c[1]) or 1.0
        return (q.x - c[0]) / n, (q.y - c[1]) / n

    def beyond(c, da, db, R):
        """the far side, from a road leaving node c along da, of the line halving the angle to one leaving along db"""
        ax, ay = da[0] - db[0], da[1] - db[1]
        n = math.hypot(ax, ay)
        if n < 1e-3:
            return None
        ax, ay = ax / n, ay / n
        x, y = c[0] - ax * 0.01, c[1] - ay * 0.01
        return Polygon([(x - ay * R, y + ax * R), (x + ay * R, y - ax * R), (x + ay * R - ax * R, y - ax * R - ay * R),
                        (x - ay * R - ax * R, y + ax * R - ay * R)])

    def edge(g, e, t, sgn, fwd):
        """the point of g's edge t metres from its end e, on the side sgn (+1 left) of the direction fwd; its centre"""
        L = g["line"]
        a = L.interpolate(min(L.length, t) if e == 0 else max(0.0, L.length - t))
        t2 = t + 0.5 if t + 0.5 < L.length else t - 0.5
        b = L.interpolate(min(L.length, t2) if e == 0 else max(0.0, L.length - t2))
        ux, uy = (b.x - a.x, b.y - a.y) if t2 > t else (a.x - b.x, a.y - b.y)
        n = math.hypot(ux, uy) or 1.0
        hw = g["width"] / 2
        return (a.x - uy / n * hw * sgn, a.y + ux / n * hw * sgn), (a.x, a.y)

    for n, kk in node_ways.items():
        kk = [k for k in set(kk) if ways[k]["cls"] not in PATHS]
        if not kk or n not in node_xy:
            continue
        thru, ends, seen_c = [], [], None
        for k in kk:
            ids = ways[k]["ids"]
            at0, at1 = int(ids[0]) == n, int(ids[-1]) == n
            wl = ways[k]["line"].coords
            for e0, on in ((0, at0), (1, at1)):
                if not on:
                    continue
                p = wl[0] if e0 == 0 else wl[-1]
                for g in pieces.get(k, ()):
                    c = end_at[id(g)][e0]
                    if math.hypot(c[0] - p[0], c[1] - p[1]) < 0.3:
                        ends.append((g, e0))
                        open_ends.discard((id(g), e0))
                        break
            if not at0 and not at1:
                j = next((j for j, i in enumerate(ids) if int(i) == n), None)
                if j is None or j >= len(wl):
                    continue
                pt = Point(wl[j])
                g = next((g for g in pieces.get(k, ()) if g["line"].distance(pt) < 0.5), None)
                if g is not None:
                    thru.append(g)
        air = any(not any(g["_k"] == k for g, _ in ends) and not any(g["_k"] == k for g in thru) for k in kk)
        if not ends and len(thru) < 2:
            continue
        if thru:
            for g, e in ends:
                flat[id(g)][e] = 0.0
            top = min(thru, key=rank)
            c = end_at[id(ends[0][0])][ends[0][1]] if ends else node_xy[n]
            sides.append(([top], [g for g in thru if g is not top] + [g for g, _ in ends], c, ends))
            continue
        if len(ends) == 1:
            flat[id(ends[0][0])][ends[0][1]] = 0.8 if air else 0.0
            stats["road_ends_at_decks" if air else "dead_ends"] += 1
            continue
        dirs = [out_dir(g, e) for g, e in ends]
        dot = lambda i, j: dirs[i][0] * dirs[j][0] + dirs[i][1] * dirs[j][1]
        m = len(ends)
        pairs = [(i, j) for i in range(m) for j in range(i + 1, m)]
        straight = [p for p in pairs if dot(*p) < -0.85]
        if straight:
            a, b = min(straight, key=lambda p: (min(rank(ends[p[0]][0]), rank(ends[p[1]][0])), dot(*p)))
        else:
            a = min(range(m), key=lambda i: rank(ends[i][0]))
            b = min((j for j in range(m) if j != a), key=lambda j: dot(a, j))
        c = end_at[id(ends[a][0])][ends[a][1]]
        # (who runs on into whom)
        on = {a: {b}, b: {a}}
        for i in range(m):
            if i in (a, b):
                continue
            o = min((a, b), key=lambda j: dot(i, j))
            if dot(i, o) < -0.7:
                on.setdefault(i, set()).add(o)
                on[o].add(i)
        rest = []
        for i, (g, e) in enumerate(ends):
            if i not in on:
                flat[id(g)][e] = 0.0
                rest.append((g, e))
                continue
            mates = [ends[j][0] for j in on[i]]
            if any(h is g for h in mates):
                continue                                   # (a ring closing on itself)
            if any(h["mat"] != g["mat"] or abs(h["width"] - g["width"]) > 0.1 for h in mates):
                hw = g["width"] / 2
                far = None
                for j in on[i]:
                    th = math.sqrt(max(0.0, (1.0 - dot(i, j)) / 2))             # (the sine of half the angle between)
                    q = beyond(c, dirs[i], dirs[j], min(40.0, max(hw, ends[j][0]["width"] / 2) / max(0.2, th) + 1.0))
                    if q is not None:
                        far = q if far is None else far.intersection(q)
                if far is not None and not far.is_empty:
                    clips[id(g)].append(far)
                    stats["road_ends_mitred"] += 1
            # the taper onto narrower ones
            hw, fwd = g["width"] / 2, (-dirs[i][0], -dirs[i][1])
            on_mates = [j for j in on[i] if dot(i, j) < -0.7]
            for sgn in (1, -1):
                if not on_mates:
                    break
                lat = lambda p: ((p[0] - c[0]) * -fwd[1] + (p[1] - c[1]) * fwd[0]) * sgn
                j = max(on_mates, key=lambda j: lat(edge(*ends[j], min(6.0, ends[j][0]["line"].length / 2), sgn, fwd)[0]))
                h, he = ends[j]
                step = hw - lat(edge(h, he, 0.0, sgn, fwd)[0])
                if step < TAPER_STEP:
                    continue
                far_t = min(TAPER_MAX, max(3.0, TAPER * step), h["line"].length * 0.8)
                corner = (c[0] - fwd[1] * hw * sgn, c[1] + fwd[0] * hw * sgn)
                pts = [edge(h, he, far_t * q / 6.0, sgn, fwd) for q in range(7)]
                pe = pts[-1][0]
                tp = shapely.make_valid(Polygon([corner, pe] + [q for _, q in pts[::-1]]))
                if tp.geom_type not in ("Polygon", "MultiPolygon"):
                    tp = shapely.union_all([q for q in getattr(tp, "geoms", []) if q.geom_type in ("Polygon", "MultiPolygon")])
                if tp.is_empty:
                    continue
                adds[id(h)].append(tp)
                # (the kerb is there where both roads have one on this side)
                hs = sgn if he == 0 else -sgn                   # +1: left of h's own direction
                gs = sgn if ends[i][1] == 1 else -sgn
                h.setdefault("tapers", []).append((LineString([corner, pe]), bool(h["profile"][hs]["kerb"] and g["profile"][gs]["kerb"])))
                stats["tapers"] += 1
        if rest:
            sides.append(([ends[a][0], ends[b][0]], [g for g, _ in rest], c, rest))
    # the ends no node has: a road cut where it goes onto a deck or into a cutting
    for g in ground:
        for e in (0, 1):
            if (id(g), e) in open_ends and g["cls"] not in PATHS:
                flat[id(g)].setdefault(e, 0.8)
    # ---- the paths: a paved one that stops, or runs on as an earth one, is cut square there (two of the same surface
    # meet round a bend, the disc inside both; an earth one's round end lies under the paved one it meets)
    for n, kk in node_ways.items():
        kk = set(kk)
        if n not in node_xy or not any(ways[k]["cls"] in PATHS for k in kk):
            continue
        at = []
        for k in kk:
            ids = ways[k]["ids"]
            mine = int(ids[0]) == n, int(ids[-1]) == n
            for g in pieces.get(k, ()):
                for e in (0, 1):
                    c = end_at[id(g)][e]
                    if math.hypot(c[0] - node_xy[n][0], c[1] - node_xy[n][1]) < 0.3:
                        at.append((g, e))
            if not any(mine) and k in pieces:
                at.append((pieces[k][0], None))                  # (one running through)
        if any(g["cls"] not in PATHS for g, _ in at):
            continue
        for g, e in at:
            if e is None or any(h is not g and h["mat"] == g["mat"] for h, _ in at):
                continue
            if len(at) == 1 or g["mat"] not in (M_LATERITE, M_GRAVEL):
                flat[id(g)][e] = 0.0
                stats["path_ends_square"] += 1
    # ---- the polygons
    for g in ground:
        hw, line = g["width"] / 2, g["line"]
        fl = flat.get(id(g))
        if not fl:
            poly = line.buffer(hw, cap_style="round", join_style="round", quad_segs=4)
        else:
            poly = line.buffer(hw, cap_style="flat", join_style="round", quad_segs=4)
            more = []
            for e in (0, 1):
                p = end_at[id(g)][e]
                if e not in fl:
                    more.append(Point(p).buffer(hw, quad_segs=4))
                elif fl[e] > 0.0:
                    dx, dy = out_dir(g, e, 1.0)
                    t = fl[e]
                    more.append(Polygon([(p[0] - dy * hw + dx * 0.05, p[1] + dx * hw + dy * 0.05), (p[0] + dy * hw + dx * 0.05, p[1] - dx * hw + dy * 0.05),
                                         (p[0] + dy * hw - dx * t, p[1] - dx * hw - dy * t), (p[0] - dy * hw - dx * t, p[1] + dx * hw - dy * t)]))
            if more:
                poly = shapely.union_all([poly] + more)
        if id(g) in clips:
            poly = poly.difference(shapely.union_all(clips[id(g)]))
        if id(g) in adds:
            poly = shapely.union_all([poly] + adds[id(g)])
        if "clip" in g:                                  # a ring's surface stops at the cutting it bridges
            poly = poly.difference(g["clip"])
        g["poly"] = poly if poly.is_valid else shapely.make_valid(poly)
    # ---- side roads: nothing past the road they join, another surface stopping at its edge
    take: dict[int, list] = defaultdict(list)
    by_id = {}
    for own, others, c, ends in sides:
        R = max(g["width"] for g in own + others) + 4.0
        ended = {id(g) for g, _ in ends}
        own_u = None
        for g in others:
            if any(g is o for o in own):
                continue
            differs = any(g["mat"] != o["mat"] for o in own)
            if not differs and (id(g) not in ended or g["width"] / 2 <= min(o["width"] for o in own) / 2 - 0.1 and len(own) == 1):
                # (a side road no wider than the road it joins: what its square end could reach past it is worked out
                # only where the two meet at a slant)
                o = own[0]
                s0 = o["line"].project(Point(c))
                a_, b_ = o["line"].interpolate(max(0.0, s0 - 2.0)), o["line"].interpolate(min(o["line"].length, s0 + 2.0))
                tl = math.hypot(b_.x - a_.x, b_.y - a_.y) or 1.0
                if id(g) not in ended:
                    continue
                d = out_dir(g, next(e for q, e in ends if q is g))
                along = abs(d[0] * (b_.x - a_.x) + d[1] * (b_.y - a_.y)) / tl
                if along * g["width"] / 2 <= o["width"] / 2:
                    continue
            if own_u is None:
                own_u = shapely.union_all([o["poly"] for o in own]).intersection(Point(c).buffer(R, quad_segs=6))
            by_id[id(g)] = g
            if differs:
                take[id(g)].append(own_u)
                stats["surfaces_stop_at_owner"] += 1
            if id(g) in ended:
                rem = g["poly"].difference(own_u)
                body = g["line"].difference(own_u)
                if body.is_empty:
                    continue
                for q in getattr(rem, "geoms", [rem]):
                    if q.geom_type == "Polygon" and q.distance(body) > 0.01 and q.distance(Point(c)) < R:
                        take[id(g)].append(q.buffer(0.01, quad_segs=1, join_style="mitre"))
                        stats["side_road_ends_trimmed"] += 1
    for key, cut in take.items():
        g = by_id[key]
        poly = shapely.make_valid(g["poly"].difference(shapely.union_all(cut)))
        if not poly.is_empty:
            g["poly"] = poly


#: a traffic island: ground between main roads, enclosed by them, up to this big (m2); one no longer than ISLAND_SPECK is road
ISLAND_MAX, ISLAND_SPECK = 900.0, 8.0


def traffic_islands(ground: list) -> list:
    """The small pieces of ground main roads and their links enclose (not a roundabout's middle)."""
    drv = [w for w in ground if (w["cls"] <= 9 or w["cls"] == 20) and not w["poly"].is_empty]
    if not drv:
        return []
    u = shapely.union_all([w["poly"] for w in drv])
    ring = [w["poly"] for w in drv if w.get("roundabout")]
    rt = shapely.STRtree(ring) if ring else None
    out = []
    for g in getattr(u, "geoms", [u]):
        if g.geom_type != "Polygon":
            continue
        for r in g.interiors:
            q = Polygon(r)
            if 0.02 < q.area < ISLAND_MAX:
                if rt is not None:
                    hs = rt.query(q.buffer(0.2, quad_segs=1), predicate="intersects")
                    if len(hs) and q.exterior.intersection(shapely.union_all([ring[h] for h in hs]).buffer(0.1, quad_segs=1)).length > 0.6 * q.length:
                        continue
                out.append(q)
    return out


def crossing_of(line, corridors: list, cdir: list, tree) -> list:
    """the median corridors `line` crosses (not those it runs along)"""
    out = []
    for h in (tree.query(line, predicate="intersects") if tree is not None else ()):
        seg = line.intersection(corridors[h])
        for q in getattr(seg, "geoms", [seg]):
            if q.geom_type == "LineString" and q.length > 0.2:
                (xa, ya), (xb, yb) = q.coords[0], q.coords[-1]
                n = math.hypot(xb - xa, yb - ya) or 1.0
                if abs((xb - xa) / n * cdir[h][1] - (yb - ya) / n * cdir[h][0]) > 0.5:
                    out.append(corridors[h])
                    break
    return out


def junction_boxes(ground: list, corridors: list, cdir: list, islands: list, keep_out: list, stats: Counter) -> tuple[list, list]:
    """The pieces of median left standing in the middle of junctions (Kobina, 18 Dec 2026: a paved box in the middle of an
    intersection, "nothing like that exists in ghana"): where two dual carriageways cross, what lies between all four
    carriageways; any piece enclosed by roads no longer than BOX_MAX; and the threads and specks too small to be an
    island. They are road: returned as (material, polygon), in the surface of the roads round them, with the areas where
    two dual carriageways cross (the ground between the one's carriageways, within the other's)."""
    drv = [w for w in ground if w["cls"] not in PATHS and not w["poly"].is_empty]
    polys = np.asarray([w["poly"] for w in drv], dtype=object)
    tree = shapely.STRtree(polys)
    ctree = shapely.STRtree(corridors)
    cross = []
    for i, c in enumerate(corridors):
        for j in ctree.query(c, predicate="intersects"):
            if j > i and abs(cdir[i][0] * cdir[j][1] - cdir[i][1] * cdir[j][0]) > 0.5:
                g = shapely.make_valid(c.intersection(corridors[j]))
                cross += [q for q in getattr(g, "geoms", [g]) if q.geom_type == "Polygon" and q.area > 0.5]
    xtree = shapely.STRtree(cross) if cross else None
    ko = [g for g in keep_out if g is not None and not g.is_empty]
    kt = shapely.STRtree(ko) if ko else None
    u = shapely.union_all(corridors + [q for q in islands if q.area < 60.0 and math.dist(q.bounds[:2], q.bounds[2:]) < ISLAND_SPECK * 1.5])
    fills = []
    for comp in getattr(u, "geoms", [u]):
        hit = tree.query(comp.buffer(2.0, quad_segs=1), predicate="intersects")
        if not len(hit):
            continue
        near = shapely.union_all(polys[hit])
        raw = shapely.make_valid(comp.difference(near.buffer(0.05, quad_segs=2)))
        for q in getattr(raw, "geoms", [raw]):
            if q.geom_type != "Polygon" or q.area < 0.02:
                continue
            # (as _tiles has the islands: threads thinner than a kerb is wide taken off)
            isl = q.buffer(-0.3, quad_segs=2, join_style="mitre").buffer(0.3, quad_segs=2, join_style="mitre")
            parts = [p for p in getattr(isl, "geoms", [isl]) if p.geom_type == "Polygon" and not p.is_empty]
            stay = []
            for p in parts:
                ring = p.buffer(0.8, quad_segs=2).difference(p.buffer(0.1, quad_segs=2))
                cov = ring.intersection(near).area / max(1e-6, ring.area)
                r = list(p.minimum_rotated_rectangle.exterior.coords)
                long = max(math.dist(r[0], r[1]), math.dist(r[1], r[2]))
                in_x = 0.0
                if xtree is not None:
                    xs = xtree.query(p, predicate="intersects")
                    if len(xs):
                        in_x = p.intersection(shapely.union_all([cross[h] for h in xs])).area / p.area
                box_ = cov > 0.8 and (long <= BOX_MAX or (in_x > 0.5 and long <= BOX_CROSS_MAX)) or (p.area < 3.0 and cov > 0.6)
                if not box_:
                    stay.append(p)
                elif p.area >= 3.0:
                    stats["junction_boxes"] += 1
            gone = q.difference(shapely.union_all(stay).buffer(0.02, quad_segs=1)) if stay else q
            for p in getattr(gone, "geoms", [gone]):
                if p.geom_type != "Polygon" or p.area < 0.02:
                    continue
                if kt is not None and len(kt.query(p, predicate="intersects")):
                    stats["junction_boxes_left"] += 1
                    continue
                ring = p.buffer(0.6, quad_segs=2)
                if ring.difference(p.buffer(0.1, quad_segs=2)).intersection(near).area < 0.6 * (ring.area - p.buffer(0.1, quad_segs=2).area):
                    continue
                score = defaultdict(float)
                for h in tree.query(ring, predicate="intersects"):
                    score[drv[h]["mat"]] += ring.intersection(polys[h]).area
                if score:
                    fills.append((max(sorted(score), key=lambda m: score[m]), p.buffer(0.35, quad_segs=2, join_style="mitre")))
    stats["junction_box_fills"] = len(fills)
    return fills, cross


def junction_mark_cuts(ways: list, ground: list, node_ways: dict, node_xy: dict, want: set, stats: Counter) -> dict:
    """What cuts each way's painted lines where it meets other roads (JUNCTION_MARKS): way index -> (all its lines are
    cut by it, its edge lines also by it), shapely geometries or None. At every node a way shares with another road (not
    a path, a bridge or a way it runs straight on into: one road mapped in two ways), the other road's carriageway near
    the node (its ground pieces, flat-ended, 0.6 m wider each side) cuts every line of this way where that road runs
    through the node or this way ends there too; where that road ends at the node and this way runs through it, only the
    edge lines are cut, across its mouth (up to 3 m wider each side for the kerb's corners, as square on as it meets). Within the two half widths and
    6 m of the node; where the two leave it within 45 degrees of each other, JUNCTION_MARKS_REACH."""
    pieces = defaultdict(list)
    for g in ground:
        if "_k" in g and g["cls"] not in PATHS and g["cls"] != 14:
            pieces[g["_k"]].append(g)

    def heading(k: int, n: int):
        """the way's direction away from node n at its end there (None: n is not an end of it)"""
        ids, line = ways[k]["ids"], ways[k]["line"]
        if int(ids[0]) == n and int(ids[-1]) == n:
            return None
        if int(ids[0]) == n:
            q, c = line.interpolate(min(3.0, line.length / 2)), line.coords[0]
        elif int(ids[-1]) == n:
            q, c = line.interpolate(max(0.0, line.length - 3.0)), line.coords[-1]
        else:
            return None
        dx, dy = q.x - c[0], q.y - c[1]
        d = math.hypot(dx, dy) or 1.0
        return dx / d, dy / d

    def leaving(k: int, n: int) -> list:
        """the way's directions away from node n (one at an end, two through it)"""
        line = ways[k]["line"]
        out = []
        for j, nid in enumerate(ways[k]["ids"]):
            if int(nid) != n:
                continue
            s0 = line.project(Point(line.coords[j]))
            for s1 in (s0 + 3.0, s0 - 3.0):
                if 0.0 <= s1 <= line.length and abs(s1 - s0) > 1e-6:
                    q = line.interpolate(s1)
                    dx, dy = q.x - line.coords[j][0], q.y - line.coords[j][1]
                    d = math.hypot(dx, dy)
                    if d > 1e-6:
                        out.append((dx / d, dy / d))
        return out

    def band(j: int, c, R: float, more: float):
        gs = [g["line"].buffer(g["width"] / 2 + more, cap_style="flat", quad_segs=2) for g in pieces.get(j, [])
              if g["line"].distance(Point(c)) < R]
        if not gs:
            return None
        return shapely.union_all(gs).intersection(Point(c).buffer(R, quad_segs=6))

    out = {}
    for k in want:
        w = ways[k]
        cut_all, cut_edge = [], []
        for n in set(int(x) for x in w["ids"]):
            ks = [j for j in set(node_ways.get(n, ())) if j != k and not ways[j]["bridge"] and ways[j]["cls"] not in PATHS
                  and ways[j]["cls"] != 14]
            if not ks or n not in node_xy:
                continue
            c = node_xy[n]
            hk = heading(k, n)
            hs = {j: heading(j, n) for j in ks}

            def on(a, ha, b, hb) -> bool:
                """way b is way a run on (one road in two ways): straight on, or the next piece of one roundabout's
                ring (a small ring turns too sharply at its nodes to read as straight)"""
                if ha is None or hb is None:
                    return False
                return ha[0] * hb[0] + ha[1] * hb[1] < -0.85 or bool(ways[a].get("roundabout") and ways[b].get("roundabout"))
            # (the way this one runs on into is the same road: not cut by it)
            if hk is not None:
                ks = [j for j in ks if not on(k, hk, j, hs[j])]
            k_through = hk is None or any(on(k, hk, j, hs[j]) for j in hs)
            for j in ks:
                hj = hs[j]
                j_through = hj is None or any(on(j, hj, i, hs[i]) for i in ks if i != j)
                R = w["width"] / 2 + ways[j]["width"] / 2 + 6.0
                if j_through or not k_through:
                    # (where the two leave the node within 45 degrees of each other, a merge, a fork or a roundabout's
                    # two arms, as far as they run over each other: their lines crossed in an X beyond the node's own
                    # reach; a crossing needs only that)
                    lk, lj = leaving(k, n), leaving(j, n)
                    shallow = any(a[0] * b[0] + a[1] * b[1] > 0.7 for a in lk for b in lj)
                    b = band(j, c, JUNCTION_MARKS_REACH if shallow else R, 0.6)
                    if b is not None and not b.is_empty:
                        cut_all.append(b)
                else:
                    # (the mouth: 3 m more each side for the kerb's corners where it meets this road square on, less as
                    # it comes in along it: five arms sliding into a small roundabout took all of its edge line)
                    lk, lj = leaving(k, n), leaving(j, n)
                    sq = min((abs(a[0] * b[1] - a[1] * b[0]) for a in lk for b in lj), default=1.0)
                    b = band(j, c, R, 0.5 + 2.5 * sq)
                    if b is not None and not b.is_empty:
                        cut_edge.append(b)
        if cut_all or cut_edge:
            out[k] = (shapely.union_all(cut_all) if cut_all else None, shapely.union_all(cut_edge) if cut_edge else None)
            stats["junction_mark_cuts"] += len(cut_all) + len(cut_edge)
    return out


def overlap_mark_cuts(ground: list, want: set, stats: Counter) -> tuple[dict, dict]:
    """Two carriageways mapped over one another, side by side (a slip road joining or leaving along the road, a turn
    lane drawn on it, a road mapped twice; Kobina, 15 Nov 2026: "weird marks"): each painted its own lines, so an edge
    line ran down the middle of the other's lane and lane lines lay half a lane apart. Where the two run within 30
    degrees of each other, the narrower's lines (centre, lane, edge) are not painted on the wider's surface, nor on a
    sliver of its own beyond it under 2 m wide; where the narrower adds a lane of its own (2 m or more beyond the
    wider, the same way), the wider's edge line on that side is painted as a lane line. Returns, by way key, the
    areas where its lines are cut, and the areas where its edge lines become lane lines. Crossings at junctions are
    junction_mark_cuts'."""
    drv = [w for w in ground if w["cls"] not in PATHS and w["cls"] != 14 and w.get("_k") is not None]
    lines = [w["line"] for w in drv]
    tree = shapely.STRtree(lines)
    rank = lambda w: (w["width"], -w["cls"], -int(w["id"]))     # the wider; of two alike the bigger class, the older
    cut, dash = defaultdict(list), defaultdict(list)
    cos_par = math.cos(math.radians(30.0))

    def frame(L, ss):
        """points at ss along L, the unit tangents there, and the right-hand normals"""
        p = shapely.get_coordinates(shapely.line_interpolate_point(L, ss))
        a = shapely.get_coordinates(shapely.line_interpolate_point(L, np.clip(ss - 0.5, 0.0, L.length)))
        b = shapely.get_coordinates(shapely.line_interpolate_point(L, np.clip(ss + 0.5, 0.0, L.length)))
        t = b - a
        t /= np.maximum(np.hypot(t[:, 0], t[:, 1]), 1e-9)[:, None]
        return p, t, np.stack([t[:, 1], -t[:, 0]], axis=1)

    def quads(p, r, lo, hi, ok):
        """the strips from lo to hi (metres to the right of the line) between consecutive samples that are both ok"""
        out = []
        for k in np.nonzero(ok[:-1] & ok[1:])[0]:
            q = [p[k] + r[k] * lo[k], p[k] + r[k] * hi[k], p[k + 1] + r[k + 1] * hi[k + 1], p[k + 1] + r[k + 1] * lo[k + 1]]
            poly = Polygon(q)
            if poly.is_valid and poly.area > 1e-3:
                out.append(poly)
        return out

    for i, w in enumerate(drv):
        if w["_k"] not in want or w["line"].length < 2.0:
            continue
        L, hw = w["line"], w["width"] / 2
        idx = [int(j) for j in tree.query(L.buffer(hw + 13.0)) if int(j) != i]
        if not idx:
            continue
        dist = shapely.distance(L, [lines[j] for j in idx])
        for j, dd in zip(idx, dist):
            v = drv[j]
            hv = v["width"] / 2
            if v["_k"] == w["_k"] or dd > hw + hv - 0.3 or rank(v) <= rank(w):
                continue
            near = L.intersection(v["line"].buffer(hw + hv, quad_segs=2))
            if near.is_empty:
                continue
            spans = [(L.project(Point(g.coords[0])), L.project(Point(g.coords[-1]))) for g in getattr(near, "geoms", [near])
                     if g.geom_type == "LineString"]
            for s0, s1 in spans:
                s0, s1 = min(s0, s1), max(s0, s1)
                if s1 - s0 < 2.0:
                    continue
                ss = np.linspace(s0, s1, max(2, int((s1 - s0) / 1.0) + 1))
                p, t, r = frame(L, ss)
                pts = shapely.points(p)
                sv = shapely.line_locate_point(v["line"], pts)
                q, tv, _ = frame(v["line"], sv)
                dot = np.einsum("ij,ij->i", t, tv)
                o = np.einsum("ij,ij->i", q - p, r)                   # v's centre, metres to w's right
                over = (np.abs(dot) > cos_par) & (np.minimum(hw, o + hv) - np.maximum(-hw, o - hv) > 0.3)
                if not over.any():
                    continue
                e_r, e_l = hw - (o + hv), (o - hv) + hw                # w beyond v on its right, on its left
                # (and w's lines within 0.6 m beyond v's surface, which stood beside v's own edge line)
                lo = np.where(e_l < 2.0, -hw - 0.1, np.maximum(-hw, o - hv) - 0.6)
                hi = np.where(e_r < 2.0, hw + 0.1, np.minimum(hw, o + hv) + 0.6)
                got = quads(p, r, lo, hi, over)
                if got:
                    cut[w["_k"]].extend(got)
                    stats["overlap_mark_cut_m"] += float(np.count_nonzero(over))
                same = over & (dot > 0) & bool(w["oneway"]) & bool(v["oneway"])
                sh = v.get("sh", 0.0)
                for side, e, edge in ((1, e_r, o + hv), (-1, e_l, o - hv)):
                    ok = same & (e >= 2.0)
                    if ok.any():
                        # (v's edge line on that side: 0.35 m in from its surface, or in by its shoulder on its right)
                        inner, outer = edge - side * (0.9 + (sh if side > 0 else 0.0)), edge + side * 0.2
                        got = quads(p, r, np.minimum(inner, outer), np.maximum(inner, outer), ok)
                        if got:
                            dash[v["_k"]].extend(got)
                            stats["overlap_edge_to_lane_m"] += float(np.count_nonzero(ok))
    return ({k: shapely.union_all(v) for k, v in cut.items()}, {k: shapely.union_all(v) for k, v in dash.items()})


def node_arms(w: dict, i: int, reach: float) -> list:
    """The way `w` out of its vertex `i` both ways along it, as far as `reach`: (the line from the node out, its
    direction there, the traffic's along it: +1 leaving the node, -1 coming to it, 0 both ways)"""
    L = w["line"]
    xy = np.asarray(L.coords)[:, :2]
    d = float(np.r_[0.0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))][i])
    out = []
    for sgn in (1, -1):
        if (sgn == 1 and i >= len(xy) - 1) or (sgn == -1 and i <= 0):
            continue
        part = substring(L, d, min(L.length, d + reach)) if sgn == 1 else substring(L, max(0.0, d - reach), d).reverse()
        if part.is_empty or part.length < 1.0:
            continue
        (x0, y0), (x1, y1) = part.coords[0][:2], part.interpolate(min(6.0, part.length)).coords[0][:2]
        n = math.hypot(x1 - x0, y1 - y0) or 1.0
        out.append((part, ((x1 - x0) / n, (y1 - y0) / n), sgn if w["oneway"] else 0))
    return out


def link_pairs(items: list, links: list, mains: list, reach: float, wider: float):
    """Each one-way link of `links` (indices into `items`) at one of its ends and the carriageway of `mains` it leaves
    or joins there: one sharing the node, at least `wider` wider, its traffic the same way, running within 2 to 35
    degrees of the link from the node (the nearest in angle). Yields (link, its end vertex, its arm, main, its arm,
    node, angle). A carriageway going on through the node counts both ways along it.
    (gore_fills takes a piece of carriageway at the node as ending there, measured from its end; tried this way on
    15 Nov 2026 it found 5 gores where that finds 23: the ground's pieces are not split at every node)"""
    at = defaultdict(list)
    for k in set(links) | set(mains):
        ids = items[k].get("ids")
        for i, n in enumerate(() if ids is None else ids):
            if n is not None and int(n) >= 0:
                at[int(n)].append((k, i))
    lk, mk = set(links), set(mains)
    for node in sorted(at):
        lst = at[node]
        for a, ia in lst:
            w = items[a]
            last = len(w["ids"]) - 1
            if a not in lk or ia not in (0, last) or not w["oneway"]:
                continue
            arms = node_arms(w, ia, reach)
            if len(arms) != 1:
                continue
            wl, wd, flow = arms[0]
            best = None
            for b, ib in lst:
                v = items[b]
                if b == a or b not in mk or v["width"] < w["width"] + wider:
                    continue
                for vl, vd, vf in node_arms(v, ib, reach):
                    if vf != 0 and vf != flow:
                        continue
                    ang = math.degrees(math.acos(max(-1.0, min(1.0, wd[0] * vd[0] + wd[1] * vd[1]))))
                    if 2.0 < ang < 35.0 and (best is None or ang < best[-1]):
                        best = (a, ia, (wl, wd, flow), b, (vl, vd, vf), node, ang)
            if best is not None:
                yield best


def slips_beside(ways: list, edited: set, stats: Counter) -> None:
    """SLIP_BESIDE: each slip road leaving or joining a wider carriageway comes out of it from the node over SLIP_TAPER
    and runs beside it until its own line has drawn clear of it (its near edge on the carriageway's edge), the bend
    rounded over SLIP_ROUND; the stretch replaced by points every SLIP_STEP (ids from SLIP_NODE), the authored line
    kept for the editor (w["authored"]). Left alone: a link or carriageway on a deck or laid out by hand, a link with a
    node moved in the editor in that stretch, one that never draws clear within SLIP_REACH, and one already clear of
    the carriageway's edge by the end of the taper."""
    drv = [k for k, w in enumerate(ways) if w["cls"] not in PATHS and w["cls"] not in (13, 14) and not w["bridge"]
           and not w.get("drawn") and not w.get("realigned") and w["line"].length > 8.0]
    links = [k for k in drv if ways[k]["cls"] in (5, 6, 7, 8, 9) and ways[k]["oneway"]]
    mains = [k for k in drv if ways[k]["cls"] <= 9]
    done = set()

    def smax(a, b, k):
        # max(a, b) with its corner rounded over k (exactly the larger once they are k apart)
        d = abs(a - b)
        return max(a, b) if d >= k else (a + b) / 2 + (d * d / k + k) / 4

    for a, ia, (wl, wd, flow), b, (vl, vd, vf), node, ang in list(link_pairs(ways, links, mains, SLIP_REACH, 1.0)):
        if (a, ia) in done:
            continue
        w, v = ways[a], ways[b]
        side = 1.0 if vd[0] * wd[1] - vd[1] * wd[0] > 0 else -1.0
        D = v["width"] / 2 + w["width"] / 2
        n = max(2, int(wl.length // SLIP_STEP))
        pts = [wl.interpolate(min(wl.length, j * SLIP_STEP)) for j in range(n + 1)]
        st = []
        for p in pts:
            u = vl.project(p)
            if u >= vl.length - 1.0:
                break
            q0, q1 = vl.interpolate(max(0.0, u - 0.5)), vl.interpolate(min(vl.length, u + 0.5))
            tx, ty = q1.x - q0.x, q1.y - q0.y
            tl = math.hypot(tx, ty) or 1.0
            nx, ny = -ty / tl * side, tx / tl * side                   # (out of the carriageway, to the link's side)
            c = vl.interpolate(u)
            st.append((u, (p.x - c.x) * nx + (p.y - c.y) * ny, c.x, c.y, nx, ny))
        clear = next((j for j, s_ in enumerate(st) if s_[1] >= D + SLIP_ROUND), None)
        if clear is None or clear < 3:
            stats["slips_never_clear" if clear is None else "slips_already_beside"] += 1
            continue
        if st[min(clear, len(st) - 1)][0] <= SLIP_TAPER:
            stats["slips_already_beside"] += 1
            continue
        s_end = min(wl.length, clear * SLIP_STEP)
        # (the link's own vertices in that stretch: none moved in the editor)
        L = w["line"]
        xy = np.asarray(L.coords)[:, :2]
        cum = np.r_[0.0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]
        far = cum if ia == 0 else (cum[-1] - cum)
        inside = [j for j in range(len(xy)) if 0.0 < far[j] < s_end]
        if any(int(w["ids"][j]) in edited for j in inside):
            stats["slips_edited_kept"] += 1
            continue
        new = [tuple(wl.coords[0][:2])]                               # (the node itself, as it was)
        for j in range(1, clear + 1):
            u, lat, cx, cy, nx, ny = st[j]
            t = min(1.0, u / SLIP_TAPER)
            off = smax(D * t * t * (3.0 - 2.0 * t), lat, SLIP_ROUND)
            new.append((cx + nx * off, cy + ny * off))
        keep = [j for j in range(len(xy)) if far[j] > s_end + 0.5]
        base = SLIP_NODE + int(w["id"]) * 256 + (0 if ia == 0 else 128)
        if ia == 0:
            cs = new + [tuple(xy[j]) for j in keep]
            ids = [w["ids"][0]] + [base + j for j in range(1, len(new))] + [w["ids"][j] for j in keep]
        else:
            cs = [tuple(xy[j]) for j in keep] + new[::-1]
            ids = [w["ids"][j] for j in keep] + [base + j for j in range(len(new) - 1, 0, -1)] + [w["ids"][-1]]
        if len(cs) < 2 or len(set(map(int, ids))) != len(ids):
            stats["slips_odd"] += 1
            continue
        w.setdefault("authored", (w["line"], list(w["ids"])))
        w["line"], w["ids"] = LineString(cs), ids
        done.add((a, ia))
        stats["slips_beside"] += 1
        stats["slips_beside_m"] += int(s_end)


def median_midlines(w: dict, opp: list, tree, step: float = 5.0) -> list:
    """A carriageway's median barrier down the median's middle (median_survey.py's roads): every `step` m along it, the
    nearest carriageway the other way across the median (between 0.3 m and MEDIAN_MAX of edge to edge), and the point
    halfway between the two edges; the line breaks where there is none"""
    line, hw = w["line"], w["width"] / 2
    L = line.length
    n = max(2, int(L // step) + 1)
    runs, cur = [], []
    for k in range(n):
        d = L * k / (n - 1)
        p, a, b = line.interpolate(d), line.interpolate(max(0.0, d - 2)), line.interpolate(min(L, d + 2))
        tx, ty = b.x - a.x, b.y - a.y
        tl = math.hypot(tx, ty) or 1.0
        tx, ty = tx / tl, ty / tl
        best = None
        for h in tree.query(p.buffer(MEDIAN_MAX + hw + 8.0)):
            o = opp[h]
            if o is w:
                continue
            od = o["line"].project(p)
            q = o["line"].interpolate(od)
            dist = p.distance(q)
            if dist < 1e-3 or not 0.3 < dist - hw - o["width"] / 2 < MEDIAN_MAX:
                continue
            if abs(((q.x - p.x) * tx + (q.y - p.y) * ty) / dist) > 0.5:
                continue                                       # (not across from here)
            qa, qb = o["line"].interpolate(max(0.0, od - 2)), o["line"].interpolate(min(o["line"].length, od + 2))
            ox, oy = qb.x - qa.x, qb.y - qa.y
            if (ox * tx + oy * ty) / (math.hypot(ox, oy) or 1.0) > -0.7:
                continue                                       # (not the other way)
            if best is None or dist < best[0]:
                best = (dist, q, o)
        if best is None:
            if len(cur) >= 2:
                runs.append(cur)
            cur = []
            continue
        dist, q, o = best
        s = (dist + hw - o["width"] / 2) / 2
        cur.append((p.x + (q.x - p.x) / dist * s, p.y + (q.y - p.y) / dist * s))
    if len(cur) >= 2:
        runs.append(cur)
    return [LineString(r) for r in runs]


def gore_fills(ground: list, deck_fp: list, keep_out: list, beside: list, stats: Counter) -> tuple[list, list]:
    """The gores where a slip road leaves or joins a carriageway (Kobina, 15 Nov 2026: "draw chevron marks where they
    should be"). A link (one way) and the carriageway it leaves or joins at one node, running within 35 degrees of each
    other from it: the V between their surfaces, which was grass from where they parted, is paved on until it is
    GORE_GAP wide (a rounded nose), and the area between their edge lines there, from where they part to the nose, is
    the gore its chevrons are painted in (gore_chevrons). Not on decks, and only where the V is open ground: where a
    footway, a median, a shoulder or a paved area (`keep_out`) takes more than a fifth of it (an island at a junction's
    slip lane; a motorway's split, its shoulders along both sides: a strip 1.5 m wide between them, hatched in ticks,
    Kobina 15 Nov 2026 "what's going on here"), there is no gore; `beside` is only kept clear. Returns the paving (material, polygon) and the gores (area, the node, the direction
    the gore opens along, +1 a diverge (traffic leaves the node), -1 a merge)."""
    drv = [w for w in ground if w["cls"] not in PATHS and w["cls"] != 14 and w.get("poly") is not None
           and w["mat"] in ASPHALTS + (M_CONCRETE,) and w["line"].length > 8.0]
    at = defaultdict(list)
    for i, w in enumerate(drv):
        for end, n in enumerate(w.get("ids") or ()):
            if n is not None and int(n) >= 0:
                at[int(n)].append((i, end))
    deck_u = shapely.union_all(deck_fp) if deck_fp else None
    ko = [g for g in keep_out if g is not None and not g.is_empty]
    ko_tree = shapely.STRtree(ko) if ko else None
    bs = [g for g in beside if g is not None and not g.is_empty]
    bs_tree = shapely.STRtree(bs) if bs else None
    ptree = shapely.STRtree([w["poly"] for w in drv])
    fills, gores, done = [], [], set()

    def away(w, end, reach):
        """the way's line from the node out to `reach` metres, and its direction there"""
        L = w["line"]
        part = substring(L, 0.0, min(reach, L.length)) if end == 0 else substring(L, max(0.0, L.length - reach), L.length).reverse()
        c = list(part.coords)
        (x0, y0), (x1, y1) = c[0], part.interpolate(min(6.0, part.length)).coords[0]
        n = math.hypot(x1 - x0, y1 - y0) or 1.0
        return part, ((x1 - x0) / n, (y1 - y0) / n)

    for node, lst in at.items():
        for a_i, a_end in lst:
            w = drv[a_i]
            if w["cls"] not in (5, 6, 7, 8, 9) or not w["oneway"]:
                continue
            flow = 1 if a_end == 0 else -1                        # the link leaves the node (diverge) or comes to it
            for b_i, b_end in lst:
                v = drv[b_i]
                if b_i == a_i or (b_i, a_i, node) in done or v["width"] < w["width"] - 0.5:
                    continue
                if v["oneway"] and (1 if b_end == 0 else -1) != flow:
                    continue                                      # its traffic runs the other way at the node
                wl, wd = away(w, a_end, 90.0)
                vl, vd = away(v, b_end, 90.0)
                ang = math.degrees(math.acos(max(-1.0, min(1.0, wd[0] * vd[0] + wd[1] * vd[1]))))
                if not 2.0 < ang < 35.0:
                    continue
                done.add((a_i, b_i, node))
                nx, ny = wl.coords[0]
                near = Point(nx, ny).buffer(90.0)
                U = shapely.make_valid(shapely.union_all([w["poly"].intersection(near), v["poly"].intersection(near)]))
                closed = U.buffer(GORE_GAP / 2, quad_segs=6).buffer(-GORE_GAP / 2, quad_segs=6)
                gap = shapely.make_valid(closed.difference(U))
                # the V: between the two lines as they leave the node
                bis = (wd[0] + vd[0], wd[1] + vd[1])
                bn = math.hypot(*bis) or 1.0
                bis = (bis[0] / bn, bis[1] / bn)
                cosv = math.cos(math.radians(ang / 2 + 6.0))
                pick = []
                for g in getattr(gap, "geoms", [gap]):
                    if g.geom_type != "Polygon" or g.area < 1.0:
                        continue
                    c = g.representative_point()
                    dx, dy = c.x - nx, c.y - ny
                    dn = math.hypot(dx, dy) or 1.0
                    if dn < 70.0 and (dx * bis[0] + dy * bis[1]) / dn > cosv:
                        pick.append(g)
                if not pick:
                    continue
                # (only the piece at the V's tip, the nearest the node: a narrow waist of an island further on, which
                # the closing fills too, cut an island in two)
                fill = min(pick, key=lambda g: g.distance(Point(nx, ny)))
                if fill.distance(Point(nx, ny)) > 40.0:
                    continue
                # (a gore is at most GORE_LEN from where the roads part: two running on side by side at under 4 m had
                # a paved and hatched strip all along)
                fill = shapely.make_valid(fill.intersection(Point(nx, ny).buffer(GORE_LEN, quad_segs=8)))
                if fill.is_empty or fill.area < 1.0:
                    continue
                # (a V that closes into a small island between roads, all round within 60 m, is a traffic island:
                # no gore; two at its corners left an island the editor had shaped in pieces)
                disc = Point(nx, ny).buffer(60.0, quad_segs=8)
                roads_near = shapely.union_all([drv[int(h)]["poly"] for h in ptree.query(disc, predicate="intersects")])
                open_ = shapely.make_valid(disc.difference(roads_near))
                probe = fill.representative_point()
                isl = next((g for g in getattr(open_, "geoms", [open_]) if g.geom_type == "Polygon" and g.buffer(0.5).contains(probe)), None)
                if isl is not None and isl.area < 2500.0 and isl.exterior.distance(disc.exterior) > 0.5:
                    stats["gores_at_islands"] += 1
                    continue
                if deck_u is not None and fill.intersects(deck_u):
                    continue
                if ko_tree is not None:
                    hits = ko_tree.query(fill.buffer(1.0, quad_segs=2), predicate="intersects")
                    if len(hits):
                        taken = shapely.make_valid(fill.intersection(shapely.union_all([ko[h] for h in hits]))).area
                        if taken > 0.2 * fill.area:
                            stats["gores_not_open_ground"] += 1
                            continue
                        # (and a metre clear of them: an island's kerb stays on the ground it stood on)
                        fill = shapely.make_valid(fill.difference(shapely.union_all([ko[h] for h in hits]).buffer(1.0, quad_segs=4)))
                        if fill.is_empty or fill.area < 1.0:
                            continue
                if bs_tree is not None:
                    hits = bs_tree.query(fill, predicate="intersects")
                    if len(hits):
                        fill = shapely.make_valid(fill.difference(shapely.union_all([bs[h] for h in hits])))
                        if fill.is_empty or fill.area < 1.0:
                            continue
                lanes = shapely.union_all([wl.buffer(w["width"] / 2 - 0.35, cap_style="flat"), vl.buffer(v["width"] / 2 - 0.35, cap_style="flat")])
                reach = shapely.convex_hull(shapely.union_all([fill, Point(nx, ny)])).buffer(0.3)
                area = shapely.make_valid(shapely.union_all([U, fill]).intersection(reach).difference(lanes))
                parts = [g for g in getattr(area, "geoms", [area]) if g.geom_type == "Polygon" and g.intersects(fill)]
                if not parts:
                    continue
                fills.append((v["mat"], fill))
                gores.append((shapely.union_all(parts), (nx, ny), bis, flow))
                stats["gores"] += 1
                stats["gore_paved_m2"] += int(fill.area)
    return fills, gores


def gore_chevrons(gores: list, sites: list, stats: Counter) -> list:
    """The chevrons painted in the gores (gore_fills): white bars 0.45 m wide every 3 m along the gore, each a V
    whose point is in the middle of the gore across and points the way the traffic goes past it (away from the node
    at a diverge, towards it at a merge), its arms back out to the edge lines at 45 degrees. Only whole Vs, where the
    gore is 2 m across or more, and three of them at least; none in a signal site's box."""
    box = shapely.union_all([s["box"] for s in sites]) if sites else None
    out = []
    for area, (nx, ny), (tx, ty), flow in gores:
        if box is not None and box.contains(Point(nx, ny)):
            continue
        inner = area.buffer(-0.15)
        if inner.is_empty:
            continue
        fx, fy = (tx, ty) if flow > 0 else (-tx, -ty)            # the way the traffic goes along the gore
        px, py = -ty, tx
        far = max((x - nx) * tx + (y - ny) * ty for x, y in shapely.get_coordinates(area))
        bars = []
        for s_ in np.arange(1.0, far, 3.0):
            cx, cy = nx + tx * s_, ny + ty * s_
            cs = LineString([(cx - px * 30.0, cy - py * 30.0), (cx + px * 30.0, cy + py * 30.0)]).intersection(inner)
            segs = [g for g in getattr(cs, "geoms", [cs]) if g.geom_type == "LineString" and g.length >= 2.0]
            if not segs:
                continue
            seg = min(segs, key=lambda g: g.distance(Point(cx, cy)))
            m = seg.interpolate(0.5, normalized=True)
            arms = []
            for sgn in (1.0, -1.0):
                ex, ey = -fx * 0.7071 + sgn * px * 0.7071, -fy * 0.7071 + sgn * py * 0.7071
                arm = LineString([(m.x, m.y), (m.x + ex * 12.0, m.y + ey * 12.0)]).intersection(area)   # (to the edge lines)
                got = [g for g in getattr(arm, "geoms", [arm]) if g.geom_type == "LineString" and g.length > 0.5 and g.distance(m) < 0.05]
                arms += got[:1]
            if len(arms) == 2:                                    # (a whole V, or none: a lone arm read as a stray mark)
                bars.append(arms)
        if len(bars) < 3:                                         # (fewer than three Vs: too small a gore to hatch)
            stats["gores_too_small_to_hatch"] += 1
            continue
        n = 0
        for arms in bars:
            for g in arms:
                out.append((g, MK_EDGE, 0.45))
                n += 1
        stats["gore_chevron_bars"] += n
        stats["gores_painted"] += n > 0
    return out


def box_mark_cuts(sites: list) -> list:
    """Where no lane or centre line is painted at a signal site: inside its box, and on from each stop line through it
    (lane lines ran a metre on past the stop line, a tick across it, and over the crossings: Kobina, 15 Nov 2026)."""
    out = []
    for st in sites:
        out.append(st["box"].buffer(0.3, quad_segs=4))
        for a in st["approaches"]:
            (dx, dy), (rx, ry) = a["d"], a["r"]
            along = (st["x"] - a["x"]) * dx + (st["y"] - a["y"]) * dy
            f = min(max(2.0 * along, 1.5), 2.0 * st["r"] + 4.0)
            h = a["w"] / 2 + a.get("sh", 0.0) + 0.25
            x0, y0 = a["x"] - dx * 0.1, a["y"] - dy * 0.1
            out.append(Polygon([(x0 + rx * h, y0 + ry * h), (x0 - rx * h, y0 - ry * h),
                                (x0 - rx * h + dx * f, y0 - ry * h + dy * f), (x0 + rx * h + dx * f, y0 + ry * h + dy * f)]))
    return [p for p in out if p.is_valid and not p.is_empty]


def lane_kinds(n: int, turns: str) -> list:
    """The arrow in each of an approach's n lanes, from the left, for the ways out it has (`turns`, of "LSR"): the left
    lane takes the left turn and the right lane the right one, a lane with two ways out has both in one arrow, the
    stem of a T is split between left and right. None where an arrow would tell nothing (one lane with all three)."""
    L, S, R = "L" in turns, "S" in turns, "R" in turns
    if not (L or S or R):
        return [None] * n
    if not S:
        if L and R:
            return [ARROW_LEFT_RIGHT] if n == 1 else [ARROW_LEFT if i < n / 2 else ARROW_RIGHT for i in range(n)]
        return [ARROW_LEFT if L else ARROW_RIGHT] * n
    if n == 1:
        return [ARROW_STRAIGHT if not (L or R) else ARROW_AHEAD_LEFT if not R else ARROW_AHEAD_RIGHT if not L else None]
    if n == 2:
        return [ARROW_AHEAD_LEFT if L else ARROW_STRAIGHT, ARROW_AHEAD_RIGHT if R else ARROW_STRAIGHT]
    return [ARROW_LEFT if L else ARROW_STRAIGHT] + [ARROW_STRAIGHT] * (n - 2) + [ARROW_RIGHT if R else ARROW_STRAIGHT]


def lane_arrows(sites: list, ground: list, stats: Counter, lines: list | None = None) -> list:
    """The lane arrows before the signalised junctions' stop lines on the bigger roads (ARROWS_BY_TURNS), as markings.
    What a lane's arrow says comes from the ways out of its junction (lane_kinds); a site that is a crossing only has
    none. An arrow's tail lies ARROW_BACK before its stop line, or as near that as it can (1 m steps, 8 to 18 m) where
    the arrow is wholly in one chunk (the road packs cut lines at chunk edges, and each piece of an arrow was drawn as
    a whole arrow: two small ones, one behind the other), on a carriageway carrying its traffic at both ends (along a
    one-way, or on the right-hand half of a two-way road) and on no road crossing it. Where two approaches come in over
    one another (two ways mapped on one carriageway, a turn lane drawn over the road), the wider's arrows are laid and
    the other's in the same lanes are not. With the lines painted (`lines`, (line, type)), each arrow is moved across
    to the middle of the lane they make there, none has a line under it, and none touches another arrow, whatever
    way it points (Kobina, 15 Nov 2026: "arrow marks should be in the centre of a lane")."""
    drv = [w for w in ground if w["cls"] not in PATHS and w["cls"] != 14]
    tree = shapely.STRtree([w["line"] for w in drv])

    def tangent(w, pt):
        s = w["line"].project(pt)
        a = w["line"].interpolate(max(0.0, s - 1.0)); b = w["line"].interpolate(min(w["line"].length, s + 1.0))
        tx, ty = b.x - a.x, b.y - a.y
        n = math.hypot(tx, ty) or 1.0
        return tx / n, ty / n, w["line"].interpolate(s)

    def cell(x, y):
        return math.floor((x - DETAIL[0]) / CHUNK), math.floor((y - DETAIL[1]) / CHUNK)

    def fits(bx, by, dx, dy) -> bool:
        ex, ey = bx + dx * ARROW_LEN, by + dy * ARROW_LEN
        if cell(bx, by) != cell(ex, ey):
            return False
        seg = LineString([(bx, by), (ex, ey)])
        mid, ends, good = seg.interpolate(0.5, normalized=True), (Point(bx, by), Point(ex, ey)), [False, False]
        for h in tree.query(seg.buffer(15.0)):                  # (a wide carriageway's centre line is metres off)
            w = drv[int(h)]
            hw = w["width"] / 2
            if w["line"].distance(seg) > hw + 0.3:
                continue                                          # its surface is not under the arrow
            tx, ty, _ = tangent(w, mid)
            if abs(tx * dx + ty * dy) < 0.9:
                return False                                      # a road across it: in a junction
            for e, pt in enumerate(ends):
                if w["line"].distance(pt) > hw - 0.3:
                    continue
                tx, ty, c = tangent(w, pt)
                dot = tx * dx + ty * dy
                if w["oneway"]:
                    if dot < -0.9:
                        return False                              # on a carriageway the other way
                    good[e] = good[e] or dot >= 0.9
                elif abs(dot) >= 0.9 and (pt.x - c.x) * dy - (pt.y - c.y) * dx > -0.3:
                    good[e] = True                                # the right-hand half of a two-way road
        return good[0] and good[1]

    big = lambda a: (a["cls"] in MAJOR or a["cls"] in (4, 9)) and a["w"] / 2 - 0.3 >= 0.8
    stats["arrow_rows_at_crossings_left_out"] = sum(1 for s in sites if s["ped"] for a in s["approaches"] if big(a))
    rows = sorted(((s, a) for s in sites if not s["ped"] for a in s["approaches"] if big(a)),
                  key=lambda sa: (-sa[1]["w"], sa[0]["id"], sa[1]["way"], sa[1]["hd"]))
    backs = [ARROW_BACK + k * sgn for k in range(6) for sgn in ((1,) if k == 0 else (-1, 1))]
    lines = lines or []
    ltree = shapely.STRtree([g for g, _ in lines]) if lines else None
    laid = defaultdict(list)                                      # 10 m cell -> the laid arrows' footprints

    def centred(bx, by, dx, dy, rx, ry):
        """the arrow moved across to the middle of the lane painted where it lies: between the nearest lines along it
        either side, where they are 2.2 to 5.5 m apart (else where it was)"""
        mx, my = bx + dx * ARROW_LEN / 2, by + dy * ARROW_LEN / 2
        cs = LineString([(mx - rx * 5.5, my - ry * 5.5), (mx + rx * 5.5, my + ry * 5.5)])
        offs = []
        for h in (ltree.query(cs, predicate="intersects") if ltree is not None else []):
            g = lines[int(h)][0]
            x = g.intersection(cs)
            for pt in getattr(x, "geoms", [x]):
                if pt.geom_type != "Point":
                    continue
                s_ = g.project(pt)
                a_, b_ = g.interpolate(max(0.0, s_ - 1.0)), g.interpolate(min(g.length, s_ + 1.0))
                tx, ty = b_.x - a_.x, b_.y - a_.y
                if abs(tx * dx + ty * dy) < 0.95 * (math.hypot(tx, ty) or 1.0):
                    continue
                offs.append((pt.x - mx) * rx + (pt.y - my) * ry)
        left, right = max((o for o in offs if o < 0.0), default=None), min((o for o in offs if o >= 0.0), default=None)
        if left is None or right is None or not 2.2 <= right - left <= 5.5:
            return bx, by
        c = (left + right) / 2
        return bx + rx * c, by + ry * c

    def footprint(bx, by, dx, dy, kind):
        hwk = 0.45 if kind == ARROW_STRAIGHT else 1.1                 # (the quad's half width: src/gen/roads.ts arrowDecal)
        return LineString([(bx, by), (bx + dx * ARROW_LEN, by + dy * ARROW_LEN)]).buffer(hwk, cap_style="flat")

    def free(fp, dx, dy) -> str:
        """'' where the arrow can lie: no line under it, no arrow on it, and none in the same lane within 14 m"""
        if ltree is not None and len(ltree.query(fp.buffer(-0.15), predicate="intersects")):
            return "line"
        c = fp.centroid
        ci, cj = math.floor(c.x / 10.0), math.floor(c.y / 10.0)
        for i in range(ci - 2, ci + 3):
            for j in range(cj - 2, cj + 3):
                for q, qx, qy, qdx, qdy in laid[(i, j)]:
                    if fp.intersects(q):
                        return "arrow"
                    ex, ey = qx - c.x, qy - c.y
                    if qdx * dx + qdy * dy > 0.9 and abs(ex * dx + ey * dy) < 14.0 and abs(ey * dx - ex * dy) < 1.4:
                        return "arrow"
        return ""

    out = []
    for s, a in rows:
        (dx, dy), (rx, ry) = a["d"], a["r"]
        lw = a["w"] / a["lanes"]
        for li, kind in enumerate(lane_kinds(a["lanes"], a.get("turns", ""))):
            if kind is None:
                stats["arrows_nothing_to_tell"] += 1
                continue
            o = (li + 0.5) * lw - a["w"] / 2                     # from the centre-line side out to the kerb
            why = "room"
            for back in backs:
                bx, by = a["x"] - dx * back + rx * o, a["y"] - dy * back + ry * o
                if not fits(bx, by, dx, dy):
                    continue
                cx, cy = centred(bx, by, dx, dy, rx, ry)
                if (cx, cy) != (bx, by) and fits(cx, cy, dx, dy):
                    bx, by = cx, cy
                    stats["arrows_centred"] += 1
                fp = footprint(bx, by, dx, dy, kind)
                why = free(fp, dx, dy)
                if not why:
                    break
            else:
                stats[f"arrows_left_out_{why}"] += 1
                continue
            c = fp.centroid
            laid[(math.floor(c.x / 10.0), math.floor(c.y / 10.0))].append((fp, c.x, c.y, dx, dy))
            out.append((LineString([(bx, by), (bx + dx * ARROW_LEN, by + dy * ARROW_LEN)]), MK_ARROW, kind))
            stats["arrows_moved_along"] += back != ARROW_BACK
            stats[f"arrows_kind_{kind:.0f}"] += 1
    return out


def weld_junctions(ways: list, stats: Counter) -> int:
    """Every node several ways share put back at one position, where the carriageway shifts (shift_line) left its copies
    apart: where a road running through it has it (one the shifts did not move first; the mean where several do), else
    where an end the shifts did not move has it, else the mean of the ends that meet there; a way laid by hand (drawn,
    realigned, a viaduct) keeps its place and the others meet it.
    Unlike the bridges' weld, each way bends to it over its last WELD_TAPER m (the move shared out along it, all of it
    at the node, none that far back), so a shifted carriageway runs back onto the junction instead of kinking at its
    last node. Ways that share no such node stay the same objects. Returns the nodes welded."""
    at: dict[int, list] = defaultdict(list)       # node -> [(way index, vertex index, is an end, hand-laid, not shifted)]
    for k, w in enumerate(ways):
        ids = w["ids"]
        if len(ids) != len(w["line"].coords):
            continue
        hand = bool(w.get("drawn") or w.get("realigned") or w.get("viaduct"))
        for i, n in enumerate(ids):
            at[int(n)].append((k, i, i == 0 or i == len(ids) - 1, hand, not w.get("shifted")))
    coords = {}
    target, moves = {}, 0
    for n, ps in at.items():
        if len(ps) < 2 or len({p[0] for p in ps}) < 2:
            continue
        cs = []
        for k, i, *_ in ps:
            if k not in coords:
                coords[k] = list(ways[k]["line"].coords)
            cs.append(coords[k][i])
        if max(math.hypot(c[0] - cs[0][0], c[1] - cs[0][1]) for c in cs) < 0.05:
            continue
        # (laid by hand; else a road running through it, one not moved sideways first: a road through a junction never
        # bends to one that ends there; else, all ending there, one not moved sideways (where the node is); else all)
        sel = ([c for c, p in zip(cs, ps) if p[3]] or [c for c, p in zip(cs, ps) if p[4] and not p[2]] or [c for c, p in zip(cs, ps) if not p[2]]
               or [c for c, p in zip(cs, ps) if p[4]] or cs)
        target[n] = (sum(c[0] for c in sel) / len(sel), sum(c[1] for c in sel) / len(sel))
    if not target:
        return 0
    # each way's vertices moved: the move at a welded node, shared out back along the way from it
    touched = {k for n in target for k, _i, _e, hand, _u in at[n] if not hand}
    for k in touched:
        w = ways[k]
        cs = coords[k] if k in coords else list(w["line"].coords)
        xy = np.asarray([c[:2] for c in cs], np.float64)
        s = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(xy, axis=0).T))])
        L = min(WELD_TAPER, s[-1] / 2) if s[-1] > 0 else 0.0
        dx, dy, here = np.zeros(len(xy)), np.zeros(len(xy)), 0
        for i, n in enumerate(w["ids"]):
            p = target.get(int(n))
            if p is None:
                continue
            mx, my = p[0] - xy[i, 0], p[1] - xy[i, 1]
            if abs(mx) < 1e-6 and abs(my) < 1e-6:
                continue
            f = np.clip(1.0 - np.abs(s - s[i]) / L, 0.0, 1.0) if L > 0 else (np.arange(len(xy)) == i).astype(np.float64)
            f[i] = 1.0
            dx += f * mx
            dy += f * my
            here += 1
        if not here:
            continue
        moves += here
        out = [(c[0] + dx[i], c[1] + dy[i], *c[2:]) for i, c in enumerate(cs)]
        # (two welded nodes sharing a stretch can each move it: the nodes themselves end where they belong)
        for i, n in enumerate(w["ids"]):
            p = target.get(int(n))
            if p is not None:
                out[i] = (p[0], p[1], *cs[i][2:])
        w["line"] = LineString(out)
    stats["junction_moves"] = moves
    return len(target)


PRIOR_SIGMA, PRIOR_ALPHA = 400.0, 2.0


def neighbourhood_prior(pos: np.ndarray, paved: np.ndarray, length: np.ndarray, at: np.ndarray, skip_self: bool,
                        pi0: float | None = None):
    """Share of paved among the surveyed (tagged) minor roads around each point of `at`, and how much evidence that
    share rests on (the sum of the weights): a Gaussian kernel of PRIOR_SIGMA metres on the distance between midpoints,
    short ways counting less, shrunk to the overall share with PRIOR_ALPHA pseudo-roads. `skip_self` leaves each road
    out of its own estimate (leave-one-out, `at` = `pos`). `pi0`: the overall share to shrink to (default: of `pos`).

    The Sentinel-2 classifier alone under-calls asphalt in dense, dusty neighbourhoods (10 m pixels on 6 m streets
    between rusty roofs: in Tabora it recognised 32% of the streets mappers had tagged paved, against 75% city-wide),
    and its composite spans three dry seasons, so a street asphalted last year still reads as laterite. Streets in a
    neighbourhood whose surveyed streets are nearly all asphalt are most likely asphalt too."""
    pi0 = float(paved.mean()) if pi0 is None else pi0
    out = np.full(len(at), pi0)
    weight = np.zeros(len(at))
    cell = PRIOR_SIGMA * 2.5
    grid: dict[tuple[int, int], list[int]] = defaultdict(list)
    for i, (x, y) in enumerate(pos):
        grid[(int(x // cell), int(y // cell))].append(i)
    for q, (x, y) in enumerate(at):
        cx, cy = int(x // cell), int(y // cell)
        idx = [i for dx in (-1, 0, 1) for dy in (-1, 0, 1) for i in grid.get((cx + dx, cy + dy), ())]
        if skip_self:
            idx = [i for i in idx if i != q]
        if not idx:
            continue
        ii = np.array(idx)
        d = np.hypot(pos[ii, 0] - x, pos[ii, 1] - y)
        k = np.exp(-0.5 * (d / PRIOR_SIGMA) ** 2) * np.minimum(1.0, length[ii] / 150.0) * (d < cell)
        out[q] = (float(np.sum(k * paved[ii])) + PRIOR_ALPHA * pi0) / (float(np.sum(k)) + PRIOR_ALPHA)
        weight[q] = float(np.sum(k))
    return out, weight


EVIDENCE_HALF = 6.0


def evidence_threshold(cautious: float, weight: np.ndarray) -> np.ndarray:
    """The cut-off on the (calibrated) paved probability: "more likely than not" where many surveyed roads lie nearby,
    the cautious balanced-accuracy threshold where none do (the unsurveyed outskirts lean unpaved, which the tagged
    roads cannot show). Half way at EVIDENCE_HALF kernel-weighted surveyed roads."""
    return cautious - (cautious - 0.5) * weight / (weight + EVIDENCE_HALF)


def _logit(p):
    p = np.clip(p, 1e-4, 1 - 1e-4)
    return np.log(p / (1 - p))


# ------------------------------------------------------------------------------------------- per-chunk overlays
_T: dict = {}          # sources, set by run() before the worker processes fork
# the paved surfaces: the cross-sections kerb a paved way's sides, and kerbs follow these surfaces' outline (all of them:
# a concrete side road left out put a kerb straight across its mouth, where it met the asphalt)
KERBED = ASPHALTS + (M_CONCRETE, M_CONCRETE_OLD, M_PAVERS, M_CONCRETE_CLEAN)
# gaps in the kerbed surfaces narrower than this are closed before their outline is taken: two kerbs back to back need
# 0.36 m (src/gen/roads.ts KERB_W 0.18 each), and in a narrower gap each would stand on the carriageway beyond. Wider
# threads keep both kerbs: a narrow kerbed median (the medians' own islands start at 0.6 m)
KERB_GAP = 0.4
MARGIN = 8.0


# the first city's 20 m cells (columns, rows): a point in it reads its density from them alone, as it did before the
# east came (15 Oct 2026), so the surfaces and sidewalks there stay as they were
_F20 = (int(round((REGION[0][0] - DETAIL[0]) / 20.0)), int(round((REGION[0][2] - DETAIL[0]) / 20.0)),
        int(round((DETAIL[3] - REGION[0][3]) / 20.0)), int(round((DETAIL[3] - REGION[0][1]) / 20.0)))


def _density(cover: np.ndarray, x: float, y: float, first: bool | None = None) -> float:
    """building coverage around a point; `first`: read the first city's cells alone, indexed from its own corner as
    they were (default: when the point is in it)"""
    r0 = REGION[0]
    if first or (first is None and r0[0] <= x < r0[2] and r0[1] <= y < r0[3]):
        i = int((x - r0[0]) / 20.0); j = int((r0[3] - y) / 20.0)
        i0, i1 = max(0, i - 2), min(_F20[1] - _F20[0], i + 3)
        j0, j1 = max(0, j - 2), min(_F20[3] - _F20[2], j + 3)
        i0, i1, j0, j1 = i0 + _F20[0], i1 + _F20[0], j0 + _F20[2], j1 + _F20[2]
    else:
        i = int((x - DETAIL[0]) / 20.0); j = int((DETAIL[3] - y) / 20.0)
        i0, i1 = max(0, i - 2), min(cover.shape[1], i + 3)
        j0, j1 = max(0, j - 2), min(cover.shape[0], j + 3)
    return float(cover[j0:j1, i0:i1].mean()) if i0 < i1 and j0 < j1 else 0.0


def _local(key: str, area):
    geoms, tree = _T[key][0], _T[key][1]
    return [geoms[h] for h in tree.query(area, predicate="intersects")] if geoms else []


def _polys(g, rect) -> list:
    g = g.intersection(rect)
    return [q.simplify(0.05) for q in getattr(g, "geoms", [g]) if q.geom_type == "Polygon" and q.area > 0.05]


def _lines(g, rect) -> list:
    """LineStrings of g inside rect, with touching pieces merged (overlays fragment outlines into many segments)."""
    g = g.intersection(rect)
    if g.is_empty:
        return []
    if g.geom_type == "LineString":
        lines = [g]
    else:
        lines = [q for q in getattr(g, "geoms", []) if q.geom_type == "LineString"]
        if len(lines) > 1:
            m = shapely.line_merge(shapely.MultiLineString(lines))
            lines = [q for q in getattr(m, "geoms", [m]) if q.geom_type == "LineString"]
    return [q for q in lines if q.length > 0.3]


def _islands_from(g, amin: float):
    """g with the holes under amin square metres filled"""
    out = []
    for q in getattr(g, "geoms", [g]):
        if q.geom_type == "Polygon" and not q.is_empty:
            out.append(Polygon(q.exterior, [h for h in q.interiors if Polygon(h).area >= amin]))
    return shapely.MultiPolygon(out) if len(out) != 1 else out[0]


def _facing(g: LineString, area, roads) -> LineString:
    """g, or g reversed, with `area` (the kerbed surfaces whose outline it is) on its left: by a vote of points 0.35 m
    either side of it all along (a single point at its middle fell on a median's tip, and the ring round the median
    faced the road). A tie goes to `roads`, then to g as it is."""
    L = g.length
    n = max(3, min(24, int(L / 3.0)))
    s = (np.arange(n) + 0.5) / n * L
    a = shapely.get_coordinates(shapely.line_interpolate_point(g, np.maximum(0.0, s - 0.3)))
    b = shapely.get_coordinates(shapely.line_interpolate_point(g, np.minimum(L, s + 0.3)))
    m = shapely.get_coordinates(shapely.line_interpolate_point(g, s))
    t = b - a
    nl = np.stack([-t[:, 1], t[:, 0]], axis=1) / np.maximum(1e-9, np.hypot(t[:, 0], t[:, 1]))[:, None] * 0.35
    for g_ in (area, roads):
        v = int(shapely.contains_xy(g_, *(m + nl).T).sum()) - int(shapely.contains_xy(g_, *(m - nl).T).sum())
        if v:
            return g if v > 0 else LineString(list(g.coords)[::-1])
    return g


def kerb_zones_of(ground: list) -> tuple[list, list, list]:
    """Where the kerbed surfaces' outline becomes kerbs: a band over each kerbed side's edge (0.6 m either side of it).
    The edge only and that side only: a zone over the whole road put kerbs on any outline inside it (across a side
    road's mouth, along a gore) and on the other side of a way kerbed on one (the motorways' outer edges, beside their
    shoulders). Kept clear of kerbs: a way without any (its surface and 0.4 m round it), and a way's unkerbed side.
    Painted: the bands of the sides the editor painted (kind 2)."""
    zones, clear, painted = [], [], []
    for w in ground:
        if w["cls"] in PATHS:
            continue
        hw, pr = w["width"] / 2, w["profile"]
        if not (pr[-1]["kerb"] or pr[1]["kerb"]):
            clear.append(w["poly"].buffer(0.4, quad_segs=2))
            continue
        for side in (-1, 1):                         # +1 = left of the line's direction
            k = pr[side]["kerb"]
            if not k:
                clear.append(w["line"].buffer(side * (hw + 0.4), single_sided=True))
                continue
            band = w["line"].buffer(side * (hw + 0.6), single_sided=True)
            if hw > 0.6:
                band = band.difference(w["line"].buffer(side * (hw - 0.6), single_sided=True))
            zones.append(band)
            if k == 2 and w.get("kerb_edit"):
                painted.append(band)
        # (along a taper, where the roads either end of it have kerbs)
        for edge, kerbed in w.get("tapers", ()):
            (zones if kerbed else clear).append(edge.buffer(0.6 if kerbed else 0.4, cap_style="flat"))
    return zones, clear, painted


def deck_ends_of(bridges: list) -> list:
    """Boxes over each deck's two ends. Where a road leaves the ground for a deck, its surface ends across the
    carriageway in a round cap reaching half its width out over the deck, and that outline was given kerbs: a painted
    kerb across the road at both ends of every bridge and ramp (the "barriers" across the roads at Tetteh Quarshie), and
    the cap's arcs. A box from 1.2 m back along the road to past the cap, the deck's width and 0.8 m more across."""
    out = []
    for b in bridges:
        cs = list(b["line"].coords)
        if len(cs) < 2:
            continue
        a, h0, h1 = b["width"] / 2 + 0.8, 1.2, b["width"] / 2 + 0.6
        for p, q in ((cs[0], cs[1]), (cs[-1], cs[-2])):
            tx, ty = q[0] - p[0], q[1] - p[1]          # (along the deck, away from the ground)
            n = math.hypot(tx, ty) or 1.0
            tx, ty = tx / n, ty / n
            out.append(Polygon([(p[0] - ty * a - tx * h0, p[1] + tx * a - ty * h0), (p[0] + ty * a - tx * h0, p[1] - tx * a - ty * h0),
                                (p[0] + ty * a + tx * h1, p[1] - tx * a + ty * h1), (p[0] - ty * a + tx * h1, p[1] + tx * a + ty * h1)]))
    return out


def _tiles(cells: list) -> dict:
    out = {}
    for ci, cj in cells:
        x0, y0 = DETAIL[0] + ci * CHUNK, DETAIL[1] + cj * CHUNK
        rect = box(x0, y0, x0 + CHUNK, y0 + CHUNK)
        big = box(x0 - MARGIN, y0 - MARGIN, x0 + CHUNK + MARGIN, y0 + CHUNK + MARGIN)
        # surfaces with the material precedence
        local, claimed = {}, None
        for m in MATERIAL_ORDER:
            if m not in _T["mat"]:
                continue
            hits = _local_mat(m, big)
            if not hits:
                continue
            u = shapely.make_valid(shapely.union_all(hits).intersection(big))
            if claimed is not None:
                u = shapely.make_valid(u.difference(claimed))
            if u.is_empty:
                continue
            local[m] = u
            claimed = u if claimed is None else shapely.union_all([claimed, u])
        rl = _local("rl", big)
        if claimed is None and not rl:
            continue
        # cuttings in reach of this chunk: the bands along their walls, the wider ones kerbs keep out of, their floors
        band, kband, floor, cleared = (g if g is not None and g.intersects(big) else None for g in _T["cut"])
        if band is not None and claimed is not None:
            local = {m: shapely.make_valid(u.difference(band)) for m, u in local.items()}
            claimed = shapely.make_valid(claimed.difference(band))
        roads = claimed if claimed is not None else Polygon()
        tl = {"surfaces": [], "sidewalks": [], "shoulders": [], "kerbs": [], "drains": [], "rails": [], "occupied": [], "crossings": [],
              "decks": [], "medians": [], "landings": [], "drops": []}
        for m, u in local.items():
            tl["surfaces"] += [(q, m) for q in _polys(u, rect)]
        # the buildings here (those left once the ones on carriageways were dealt with): sidewalks, drains, landings and
        # median islands give way to them
        bl = _local("bld", big)
        bld_u = shapely.union_all(bl).buffer(0.15, quad_segs=2) if bl else None
        # pedestrian landings: off the carriageway and clear of buildings. Raised as the footway is, with a dropped kerb
        # across the crossing's end (Kobina, 14 Nov 2026: the flush landings "sit flush with the ground ... draw some of
        # the raised one there together curbs and lower the parts that lead to the zebra crossing. this should reduce
        # pavement count"): the footway runs through a landing beside the road (one pavement, not two and a landing), a
        # median island stays whole across one in it, the kerb runs on along it, and the dropped kerbs are the editor's
        # (world.json blocks[k].drops, laid once by the bake: tools/editor/bakepacks.py, from tl["drops"] below)
        ld = _local("ld", big) if _T["ld"][1] is not None else []
        land = Polygon()
        if ld:
            land = shapely.make_valid(shapely.union_all(ld).difference(roads))
            if bld_u is not None:
                land = shapely.make_valid(land.difference(bld_u))
            if floor is not None:
                land = shapely.make_valid(land.difference(shapely.union_all([floor, band]) if band is not None else floor))
        if not LANDINGS_RAISED and not land.is_empty:
            tl["landings"] = [(q, M_PAVERS) for q in _polys(land, rect) if q.area > 1.0]
        md_near = _local("md", big) if _T["md"][1] is not None and LANDINGS_RAISED else []
        land_side = land if land.is_empty or not md_near else shapely.make_valid(land.difference(shapely.union_all(md_near)))
        dk_geoms, dk_tree, dk_mats = _T["deck"]
        if dk_tree is not None:
            for h in dk_tree.query(rect, predicate="intersects"):
                tl["decks"] += [(q, dk_mats[h]) for q in _polys(dk_geoms[h], rect)]
        # sidewalks: grey pavers in dense areas, concrete elsewhere
        sw = _local("sw", big)
        sidewalks = shapely.make_valid(shapely.union_all(sw).difference(roads)) if sw else Polygon()
        if not sidewalks.is_empty and bld_u is not None:
            sidewalks = shapely.make_valid(sidewalks.difference(bld_u))
        if not land_side.is_empty and LANDINGS_RAISED:
            sidewalks = shapely.make_valid(sidewalks.union(land_side) if not sidewalks.is_empty else land_side)
        elif not land.is_empty and not sidewalks.is_empty:
            sidewalks = shapely.make_valid(sidewalks.difference(land))
        if floor is not None and not sidewalks.is_empty:
            sidewalks = shapely.make_valid(sidewalks.difference(shapely.union_all([floor, band]) if band is not None else floor))
        for q in _polys(sidewalks, rect):
            if q.area < 0.8:
                continue                        # a sliver left between two buildings
            c = q.representative_point()
            m0 = M_PAVERS if _density(_T["cover"], c.x, c.y) > 0.22 else M_CONCRETE
            tl["sidewalks"].append((q, m0))
        # median islands: what is left of the corridors between paired carriageways. Narrow ones are paved, wide ones
        # planted; none under an elevated deck, in a cutting (those are modelled) or in water
        md = _local("md", big) if _T["md"][1] is not None else []
        if md:
            med = shapely.make_valid(shapely.union_all(md).intersection(big).difference(roads.buffer(0.05, quad_segs=2)))
            takes = [g for g in (None if sidewalks.is_empty else sidewalks, None if land.is_empty or LANDINGS_RAISED else land, floor, band, cleared, bld_u) if g is not None]
            dfp = _local("dfp", big) if _T["dfp"][1] is not None else []
            takes += dfp
            if _T["water"] is not None and _T["water"].intersects(big):
                takes.append(_T["water"].intersection(big))
            if takes:
                med = shapely.make_valid(med.difference(shapely.union_all(takes)))
            # (threads thinner than a kerb is wide are not islands: the two kerbs stand back to back there)
            med = med.buffer(-0.3, quad_segs=2, join_style="mitre").buffer(0.3, quad_segs=2, join_style="mitre")
            for q in _polys(med, rect):
                if q.area < 3.0:
                    continue
                wide = 2.0 * q.area / max(1.0, q.length)            # of a long strip: its width
                tl["medians"].append((q, M_TURF if wide >= MEDIAN_PAVED else M_PAVERS))
        # kerbs: the kerbed surfaces' outline inside kerb zones, oriented with the carriageway on their left. Gaps under
        # KERB_GAP are closed first: a kerb along each side of one stands on the carriageway beyond (roads moved apart,
        # gores, closed medians), and the hairline cracks the material precedence leaves between two surfaces put a
        # kerb along the lane or straight across a junction
        kz = _local("kz", big)
        if kz:
            kerbed = [local[m] for m in KERBED if m in local]
            if kerbed:
                g2 = KERB_GAP / 2
                ku = shapely.union_all(kerbed).buffer(g2, quad_segs=2, join_style="mitre").buffer(-g2, quad_segs=2, join_style="mitre")
                ku = _islands_from(ku, 3.0)                     # (no kerb ring round a speck: islands start at 3 m2)
                shapely.prepare(ku)
                kl = ku.boundary.intersection(shapely.union_all(kz))
                uk = _local("uk", big)
                if uk:
                    kl = kl.difference(shapely.union_all(uk))
                if kband is not None:
                    kl = kl.difference(kband)
                de = _local("dend", big) if _T["dend"][1] is not None else []
                if not LANDINGS_RAISED and not land.is_empty:
                    kl = kl.difference(land.buffer(0.35, quad_segs=2))          # (as before: dropped across a landing)
                if de:
                    kl = kl.difference(shapely.union_all(de))                  # not across a road where it goes onto a deck
                shapely.prepare(roads)
                kp = _local("kp", big) if _T.get("kp") else []
                kpu = shapely.union_all(kp) if kp else None
                for g0 in _lines(kl, rect):
                    # (kind 2 where the editor painted a side's kerb)
                    for g, kind in (((g0, 1),) if kpu is None else
                                    [(q, 2) for q in _lines(g0.intersection(kpu), rect)] + [(q, 1) for q in _lines(g0.difference(kpu), rect)]):
                        if g.length < 0.5:
                            continue
                        tl["kerbs"].append((_facing(g, ku, roads), kind))
        # the dropped kerbs at the crossings' ends whose landing is here (each in the block its point is in)
        if ld and not land.is_empty and LANDINGS_RAISED:
            lg, ltree, lends = _T["ld"]
            far_med = []
            for h in ltree.query(rect, predicate="intersects"):
                ex, ey, ox, oy, med, gap = lends[h]
                if not (x0 <= ex < x0 + CHUNK and y0 <= ey < y0 + CHUNK) or lg[h].intersection(land).area < 1.0:
                    continue
                pe = Point(ex, ey)
                best = None
                for g, _kind in tl["kerbs"]:
                    d = g.distance(pe)
                    if d < 1.5 and (best is None or d < best[0]):
                        best = (d, g)
                if best:
                    g = best[1]
                    sd = g.project(pe)
                    pc = g.interpolate(sd)
                    a, b = g.interpolate(max(0.0, sd - 0.5)), g.interpolate(min(g.length, sd + 0.5))
                    tx, ty, px, py = b.x - a.x, b.y - a.y, pc.x, pc.y
                else:
                    tx, ty, px, py = -oy, ox, ex, ey               # along the road's edge, the road on its left
                n = math.hypot(tx, ty) or 1.0
                tx, ty = tx / n, ty / n
                # (the kerb found may be a median's end or a corner, running across the crossing: the road's edge then,
                # or the drop lies skewed on the island, its blister paving out in the grass)
                if tx * -oy + ty * ox < 0.906:
                    tx, ty, px, py = -oy, ox, ex, ey
                if med:
                    # (one crossing through a median, not one from each carriageway's zebra)
                    if any(math.hypot(px - fx, py - fy) < 3.0 for fx, fy in far_med):
                        continue
                    far_med.append((px + ty * gap, py - tx * gap))
                    far_med.append((px, py))
                # (OSM maps some crossings twice, a few centimetres apart: one dropped kerb there, the one across a
                # median if either is)
                zid = f"zebra_{round(px)}_{round(py)}"
                twin = next((k for k, q in enumerate(tl["drops"]) if q["id"] == zid), None)
                if twin is not None:
                    if med and not tl["drops"][twin].get("level"):
                        del tl["drops"][twin]
                    else:
                        continue
                tl["drops"].append({"id": zid, "x": round(px, 2), "y": round(py, 2),
                                    "hd": round(math.degrees(math.atan2(tx, ty)) % 360.0, 1), "len": 3.0, "slope": 1.2,
                                    "depth": round(gap, 2) if med else 1.6, **({"level": True} if med else {}),
                                    "name": "Dropped kerb (zebra)"})
        # laterite shoulders
        sh = _local("sh", big)
        if sh:
            shl = shapely.make_valid(shapely.union_all(sh).difference(roads))
            if floor is not None:
                shl = shapely.make_valid(shl.difference(shapely.union_all([floor, band]) if band is not None else floor))
            tl["shoulders"] = [(q, M_LATERITE) for q in _polys(shl, rect)]
        # drains: outside the carriageway (+25 cm) and the sidewalks
        dr_geoms, dr_tree = _T["dr"]
        hits = dr_tree.query(big, predicate="intersects") if dr_geoms else []
        if len(hits):
            block = shapely.union_all([roads.buffer(0.25, quad_segs=2), sidewalks] + [g for g in (floor, kband, cleared, bld_u, None if land.is_empty else land) if g is not None])
            for h in hits:
                c, typ, dw = dr_geoms[h]
                for part in _lines(c.difference(block), rect):
                    if part.length >= 3.0:
                        tl["drains"].append((part, typ, dw))
        # slab crossings over open drains where a compound gate is likely: a building within 4 m of the drain
        if bl and tl["drains"]:
            btree = shapely.STRtree(bl)
            for part, typ, dw in tl["drains"]:
                if typ != D_OPEN or part.length < 6:
                    continue
                last = -1e9
                for dd in np.arange(2.0, part.length - 2.0, 3.0):
                    if dd - last < 18:
                        continue
                    pt = part.interpolate(dd)
                    if len(btree.query(pt.buffer(3.0), predicate="intersects")):
                        half = 1.2 + 0.6 * ((hash32(int(pt.x * 10) ^ int(pt.y * 10)) & 255) / 255)
                        seg = substring(part, max(0.0, dd - half), min(part.length, dd + half))
                        if seg.geom_type == "LineString" and seg.length > 1.5:
                            tl["crossings"].append((seg, dw))
                            last = dd
        # railways, minus level crossings
        if rl:
            rb = roads.buffer(0.5, quad_segs=2)
            for line, gauge in rl:
                for part in _lines(line.difference(rb), rect):
                    if part.length > 3:
                        tl["rails"].append((part, gauge))
        occ = shapely.union_all([roads, sidewalks] + ([land] if not land.is_empty else [])).intersection(rect)
        tl["occupied"] = [q for q in getattr(occ, "geoms", [occ]) if q.geom_type == "Polygon"]
        out[(ci, cj)] = tl
    return out


def _local_mat(m: int, area) -> list:
    geoms, tree = _T["mat"][m]
    return [geoms[h] for h in tree.query(area, predicate="intersects")]



# ------------------------------------------------------------------------------------------- elevated roads
GRADE_MAJOR, GRADE_LINK, GRADE_MINOR, GRADE_PATH, GRADE_UP = 0.05, 0.07, 0.06, 0.10, 0.10
GRADE_STEPS = 0.7        # a flight of steps (35 degrees): a footbridge's stairs, not 55 m of path at 10 %
GRADE_SPUR = 0.3         # how steeply a road that ends nowhere (a yard's access) may come down off a ramp
ELEV_T = 0.15            # metres above ground from which a road is built as a deck instead of draped
CUT_RINGS = True         # a roundabout bridging a through road stands on the ground; the road below is dug out (cuts.py)
# Water a bridge crosses, from its surface to the road on the deck (m). A waterway line is cleared from the bed of its
# channel (the lowest ground along it near the crossing); a drain or a ditch passes under the road in a culvert, at the
# road's own level (until 29 Oct 2026 every crossing was 2.5 m over the ground under the road: humps on walled
# embankments over every mapped drain, and decks dipping into the carved river beds).
WATER_CLEAR = {"river": 1.2, "canal": 1.0, "stream": 0.6}
# a water area (natural=water, waterway=riverbank) from its surface: the body's level less 0.3 (terrain.py hydro)
POOL_CLEAR = {"lagoon": 2.0, "lake": 1.8, "reservoir": 1.8, "river": 1.2, "pond": 0.8}
# an approach may stand this many times higher above the ground than a ramp that follows the ground (so it crosses a
# dip level, but comes down a hillside with the hill)
RAMP_FOLLOW = 1.5
# A long road bridge over roads or a railway (a viaduct through a junction) stands up between its ends, as Street View
# shows them, rather than only as high as the roads it crosses need: the Achimota flyover at Mile 7 sat 1 to 2.5 m up
# for most of its 484 m, its girder a wall (the kit held it at 6.5 m on its own: src/roads/interchange.ts). A run of
# bridge ways this long rises from its ends at HOLD_GRADE to HOLD_H over the ground and holds it.
HOLD_MIN, HOLD_H, HOLD_GRADE = 200.0, 6.5, 0.05
# A bridge way mapped from ground to ground is a span on piers only where it crosses something or stands high enough
# for one; its low ends are walled ramps (pack kind 1), as Accra's flyovers are built, not a girder sunk into the road
SPAN_E = 2.5


def _grade(cls: int) -> float:
    return (GRADE_MAJOR if cls in (0, 1, 2, 3, 20) else GRADE_LINK if cls in (5, 6, 7, 8, 9) else GRADE_STEPS if cls == 18
            else GRADE_PATH if cls in PATHS else GRADE_MINOR)


def _cum(coords) -> np.ndarray:
    c = np.asarray(coords, np.float64)
    return np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(c, axis=0).T))])


def roundabout_rings(ways: list) -> list[list[int]]:
    """Roundabouts as rings: the junction=roundabout ways joined by shared nodes (way indices per ring)."""
    rb = [k for k, w in enumerate(ways) if w["roundabout"]]
    by_node: dict[int, list] = defaultdict(list)
    for k in rb:
        for n in ways[k]["ids"]:
            by_node[int(n)].append(k)
    seen, rings = set(), []
    for k in rb:
        if k in seen:
            continue
        stack, ring = [k], []
        seen.add(k)
        while stack:
            a = stack.pop()
            ring.append(a)
            for n in ways[a]["ids"]:
                for b in by_node[int(n)]:
                    if b not in seen:
                        seen.add(b)
                        stack.append(b)
        rings.append(ring)
    return rings


def solve_elevations(ways: list, water_u, ww_tree, rail_lines: list, rl_tree, stats: Counter, ground=None,
                     ww_kinds: list | None = None, waters: list | None = None):
    """Height above ground per OSM node (plus virtual nodes inserted on densified ways). Sets w["dcoords"], w["dids"].
    `ground` is the ground as drawn (drape.Ground: `ground(x, y)`, `ground.many(xs, ys)`); `ww_kinds` the waterway
    type of each line in `ww_tree`; `waters` the water areas as (polygon, kind, surface height or None).

    Heights are solved as absolute levels and handed back as heights above the drawn ground. A bridge must clear what
    it crosses, measured from what it crosses: a road or railway from the ground under it, water from its surface (a
    water body's level, or the bed of a stream's channel). From there the road falls away along every connected way at
    its design grade, as a level (the deck crosses a dip in a straight line) but never further above the ground than a
    ramp that follows the ground would be (it comes down a hillside with the hill). A bridge's own deck never sags: a
    run of bridge ways is lifted to the smallest crest over its heights, and a road that stays up between two crossings
    is held level across the dip; both are then spread again as new sources.

    A roundabout that bridges a through road is not lifted (CUT_RINGS): in Accra those stand on the ground as it was and
    the road below was dug out (Dimples, Legon, Ako Adjei). Their rings stay at the highest ground under them, nothing
    ramps up to them, and the crossings come back for the grading (cuts.py) to sink the road instead. Returns the
    heights, the rings (way indices), the crossings per ring (way below, point) and each ring's absolute height."""
    next_id = [-1]

    def virt() -> int:
        next_id[0] -= 1
        return next_id[0]

    if ground is None:
        class _Flat:
            def __call__(self, x, y):
                return 0.0

            def many(self, x, y):
                return np.zeros(len(np.atleast_1d(x)))
        ground = _Flat()

    # A roundabout on an interchange is one deck, but OSM often tags only the arcs that span the road below as bridge
    # (Ako Adjei / Kanda): the rest of the ring would be pinned to the ground under the flyover above it. If any arc of
    # a ring is a bridge, the whole ring is, at the highest layer among its arcs.
    lifted_rings = []
    for ring in roundabout_rings(ways):
        if not any(ways[k]["bridge"] for k in ring) and cuts.ring_site(ways, ring):
            # a ring OSM maps on the ground over a road it calls a tunnel (Tantra Hills): a cutting's site names it
            for k in ring:
                ways[k]["bridge"] = True
                ways[k]["layer"] = max(ways[k]["layer"], 1)
            stats["rings_by_site"] += 1
        if any(ways[k]["bridge"] for k in ring) and not all(ways[k]["bridge"] for k in ring):
            top = max(ways[k]["layer"] for k in ring if ways[k]["bridge"])
            for k in ring:
                ways[k]["bridge"] = True
                ways[k]["layer"] = max(ways[k]["layer"], top)
            stats["roundabouts_lifted"] += 1
        if all(ways[k]["bridge"] for k in ring):
            lifted_rings.append(ring)
    cut_ring = {k: r for r, ring in enumerate(lifted_rings) for k in ring} if CUT_RINGS else {}
    cut_cross: dict[int, list] = defaultdict(list)
    ring_level: dict[int, float] = {}

    bridge_lines = [w["line"] for w in ways if w["bridge"]]
    near = set()
    if bridge_lines:
        btree = shapely.STRtree([b.buffer(450) for b in bridge_lines])
        near = {k for k, w in enumerate(ways) if len(btree.query(w["line"], predicate="intersects"))}
    way_tree = shapely.STRtree([w["line"] for w in ways])
    node_sets = [set(int(n) for n in w["ids"]) for w in ways]
    wtree = shapely.STRtree([p for p, _, _ in waters]) if waters else None

    def channel_bed(line: LineString, p: Point) -> float:
        """the lowest drawn ground along a waterway within 25 m of where a bridge crosses it: its channel's bed"""
        s0 = line.project(p)
        ss = np.arange(max(0.0, s0 - 25.0), min(line.length, s0 + 25.0) + 0.01, 5.0)
        q = np.array([line.interpolate(s_).coords[0] for s_ in ss]) if len(ss) else np.array([p.coords[0]])
        return float(np.min(ground.many(q[:, 0], q[:, 1])))

    # what every bridge must clear (absolute heights) and over how much of its length, and the roads it pins down
    cross_at: dict[int, list] = defaultdict(list)       # way index -> [(s along the bridge, height to clear, half reach)]
    over_road: set[int] = set()                         # bridges over a road or a railway (HOLD_*)
    pin_spans: dict[int, list] = defaultdict(list)      # way index -> [(s along the road below)]
    # a footbridge over a road clears the road at the road's own height (solved first: the footbridges move no road),
    # and pins nothing: way index -> [(s along the footbridge, road's way index, s along the road, clearance, reach)]
    foot_over: dict[int, list] = defaultdict(list)
    for k, w in enumerate(ways):
        if not w["bridge"]:
            continue
        line = w["line"]
        for j in way_tree.query(line, predicate="intersects"):
            o = ways[j]
            if j == k or node_sets[k] & node_sets[j] or o.get("fixed"):      # (fixed: a flyover drawn by hand, drawn.py)
                continue
            if o["bridge"] and o["layer"] >= w["layer"]:
                continue
            inter = line.intersection(o["line"])
            for p in getattr(inter, "geoms", [inter]):
                if p.geom_type != "Point":
                    continue
                if k in cut_ring:
                    # the ring stays on the ground: what it crosses is dug under it (or, a footpath, left alone)
                    if not o["bridge"] and o["cls"] not in PATHS:
                        cut_cross[cut_ring[k]].append((j, p))
                        pin_spans[j].append(o["line"].project(p))
                    continue
                if o["cls"] in PATHS:
                    c = 3.4
                elif j in cut_ring:
                    c = 6.0 * max(1, w["layer"] - 1) + 2.0      # over a ring that is on the ground (up to 2.5 m of fill)
                else:
                    # height above the ground: one storey of clearance per level, so a deck over a lower deck clears
                    # that deck (a layer-2 flyover over a layer-1 roundabout needs ~11.5 m, not 5.5)
                    c = 6.0 * max(1, w["layer"], (o["layer"] + 1) if o["bridge"] else 1) - 0.5
                # the deck is at full height across the whole road below, however obliquely it crosses it
                sb, so = line.project(p), o["line"].project(p)
                a = line.interpolate(min(line.length, sb + 1.0)).coords[0], line.interpolate(max(0.0, sb - 1.0)).coords[0]
                b = o["line"].interpolate(min(o["line"].length, so + 1.0)).coords[0], o["line"].interpolate(max(0.0, so - 1.0)).coords[0]
                u, v = np.subtract(a[0], a[1]), np.subtract(b[0], b[1])
                sin = abs(u[0] * v[1] - u[1] * v[0]) / max(1e-6, math.hypot(*u) * math.hypot(*v))
                reach = min(40.0, max(14.0, (o["width"] / 2 + 3.0) / max(sin, 0.35)))
                cross_at[k].append((sb, ground(p.x, p.y) + c, reach))
                if o["cls"] not in PATHS:
                    over_road.add(k)
                if w["cls"] in PATHS and o["cls"] not in PATHS:
                    foot_over[k].append((sb, j, so, c, reach))
                elif not o["bridge"]:
                    pin_spans[j].append(so)
        if k in cut_ring:
            continue
        if rl_tree is not None:
            for j in rl_tree.query(line, predicate="intersects"):
                inter = line.intersection(rail_lines[j])
                for p in getattr(inter, "geoms", [inter]):
                    if p.geom_type == "Point":
                        cross_at[k].append((line.project(p), ground(p.x, p.y) + 6.5, 14.0))
                        over_road.add(k)
        if ww_tree is not None:
            for j in ww_tree.query(line, predicate="intersects"):
                # (a drain or a ditch passes under the road in a culvert: its bed and nothing more, so no lift)
                c = WATER_CLEAR.get(ww_kinds[j] if ww_kinds else "stream", 0.0)
                wl = ww_tree.geometries[j]
                inter = line.intersection(wl)
                for p in getattr(inter, "geoms", [inter]):
                    if p.geom_type == "Point":
                        cross_at[k].append((line.project(p), channel_bed(wl, p) + c, 8.0))
        if water_u.intersects(line):
            g = line.intersection(water_u)
            wet = []
            for part in getattr(g, "geoms", [g]):
                if part.geom_type == "LineString" and part.length > 0:
                    a, b = line.project(Point(part.coords[0])), line.project(Point(part.coords[-1]))
                    a, b = min(a, b), max(a, b)
                    mid = line.interpolate((a + b) / 2)
                    kind, surf = "water", None
                    if wtree is not None:
                        for h in wtree.query(mid, predicate="intersects"):
                            kind, surf = waters[h][1], waters[h][2]
                            break
                    if surf is None:                            # (no level: the banks either side, less what hydro leaves)
                        ea, eb = line.interpolate(max(0.0, a - 2.0)), line.interpolate(min(line.length, b + 2.0))
                        surf = max(ground(ea.x, ea.y), ground(eb.x, eb.y)) - 0.55
                    zc = surf + POOL_CLEAR.get(kind, 1.0)
                    cross_at[k].append(((a + b) / 2, zc, (b - a) / 2 + 8.0))
                    wet.append((a, b))
            if wet:
                w["wet"] = wet
        if not cross_at[k]:
            # a bridge over nothing that is mapped: a culvert at the road's own level, or (a main road a layer above) an
            # overpass; a minor road's bridge is tagged layer 1 as often as not
            mid = line.interpolate(0.5, normalized=True)
            over = w["layer"] >= 1 and w["cls"] in MAJOR
            cross_at[k].append((line.length / 2, ground(mid.x, mid.y) + (5.5 if over else ELEV_T), 14.0 if over else 0.0))
    stats["bridge_ways"] = sum(1 for w in ways if w["bridge"])
    for k, items in cross_at.items():                   # where a bridge is a span (run(): SPAN_E)
        ways[k]["span_at"] = [(sc, r) for sc, _, r in items]

    # densify ways near bridges (12 m) and insert the crossing points into bridge ways
    for k, w in enumerate(ways):
        cs = [tuple(c) for c in w["line"].coords]
        ids = [int(n) for n in w["ids"]]
        sv = _cum(cs)
        extra = sorted(s_ for s_, _, _ in cross_at.get(k, []))
        out_c, out_i, out_s = [cs[0]], [ids[0]], [0.0]
        for i in range(1, len(cs)):
            s0, s1 = sv[i - 1], sv[i]
            stops = [s_ for s_ in extra if s0 + 0.5 < s_ < s1 - 0.5]
            if k in near:
                n = int((s1 - s0) // 12)
                stops += [s0 + (s1 - s0) * (q + 1) / (n + 1) for q in range(n)]
            for s_ in sorted(stops):
                f = (s_ - s0) / (s1 - s0)
                out_c.append((cs[i - 1][0] + (cs[i][0] - cs[i - 1][0]) * f, cs[i - 1][1] + (cs[i][1] - cs[i - 1][1]) * f))
                out_i.append(virt()); out_s.append(s_)
            out_c.append(cs[i]); out_i.append(ids[i]); out_s.append(s1)
        w["dcoords"], w["dids"], w["ds"] = out_c, out_i, np.array(out_s)

    # the drawn ground under every node, once (a node shared by ways moved apart by shift_line takes its first position)
    gn: dict[int, float] = {}
    for k in sorted(near) + [k for k in range(len(ways)) if k not in near]:
        w = ways[k]
        new = [(n, c) for n, c in zip(w["dids"], w["dcoords"]) if n not in gn]
        if new:
            xy = np.asarray([c for _, c in new], np.float64)
            for (n, _), h in zip(new, ground.many(xy[:, 0], xy[:, 1])):
                gn[n] = float(h)

    # sources: every node of a bridge at its own ground or higher, and what it must clear over each crossing's reach
    # (kept apart: a road bridge's height spreads along the roads, a footbridge's along the paths, so its stairs come
    # down to the pavement and a road they land on is not lifted)
    src: dict[bool, dict[int, float]] = {False: {}, True: {}}     # footbridge? -> node -> absolute height it must reach
    road_nodes = {int(n) for w in ways if w["cls"] not in PATHS for n in w["dids"]}
    for k, w in enumerate(ways):
        if not w["bridge"]:
            continue
        sk = src[w["cls"] in PATHS]
        for n, s_ in zip(w["dids"], w["ds"]):
            if w["cls"] in PATHS and n in road_nodes:
                continue                                # (a footbridge mapped onto a road ends at the road's level)
            need = gn[n] + (0.0 if k in cut_ring else ELEV_T)
            for sc, zc, r in cross_at[k]:
                if abs(s_ - sc) <= r:
                    need = max(need, zc)
            sk[n] = max(sk.get(n, -1e9), need)
    # an elevated roundabout is one flat deck: every node of the ring at the highest absolute height any of them needs
    ring_nodes = []
    for r, ring in enumerate(lifted_rings):
        ns = [n for k in ring for n in ways[k]["dids"]]
        if cut_ring:
            # on the ground as it was: level at the middle height under the ring (its high side cut in a little, its
            # low side filled), set as absolute heights by the caller; nothing is lifted towards it
            ring_level[r] = float(np.median([gn[n] for n in ns])) + 0.3
            ring_nodes.append([])
            continue
        top = max(src[False].get(n, gn[n] + 1.0) for n in ns)
        for n in ns:
            src[False][n] = top
        ring_nodes.append(ns)
    # pins: roads passing under a bridge stay down for 100 m either side; underpasses stay down entirely
    pins: set[int] = set()
    for j, spans in pin_spans.items():
        for n, s_ in zip(ways[j]["dids"], ways[j]["ds"]):
            if any(abs(s_ - sp) < 100 for sp in spans):
                pins.add(n)
    for w in ways:
        if w["layer"] < 0 and not w["bridge"]:
            pins.update(w["dids"])
    # a road near a bridge that ends nowhere (a yard's access, a car park's aisle) is on the ground at its end: the road
    # it leaves comes down to meet it, rather than it climbing with that road and stopping in the air
    road_ends: Counter = Counter()
    for w in ways:
        if w["cls"] not in PATHS:
            for n in w["ids"]:
                road_ends[int(n)] += 1
    spurs: set[int] = set()
    for k in near:
        w = ways[k]
        if w["bridge"] or w["cls"] in PATHS or w.get("fixed") or w.get("fly") or w.get("viaduct"):
            continue
        for n in (int(w["dids"][0]), int(w["dids"][-1])):
            if road_ends[n] == 1:
                pins.add(n)
                spurs.add(k)
                stats["dead_ends_pinned"] += 1

    # graph over the densified ways (each edge knows whether it is a path's)
    adj: dict[int, list] = defaultdict(list)
    for k, w in enumerate(ways):
        g, path = _grade(w["cls"]), w["cls"] in PATHS
        gf = GRADE_SPUR if k in spurs else max(g, GRADE_UP)          # (the steepest this way may come down: `floor`)
        cs, ids = w["dcoords"], w["dids"]
        for i in range(1, len(cs)):
            L = math.dist(cs[i - 1], cs[i])
            adj[ids[i - 1]].append((ids[i], L, g, path, gf))
            adj[ids[i]].append((ids[i - 1], L, g, path, gf))

    # upper bound: rising from the pinned roads at a steeper grade (height above the ground)
    up: dict[int, float] = {}
    heap = [(0.0, n) for n in pins]
    heapq.heapify(heap)
    while heap:
        v, n = heapq.heappop(heap)
        if n in up and up[n] <= v:
            continue
        up[n] = v
        if v > 20:
            continue
        for m, L, g, _, _ in adj[n]:
            wv = v + GRADE_UP * L
            if wv < up.get(m, 1e9):
                heapq.heappush(heap, (wv, m))

    def spread(seeds: dict, rel: bool, paths: bool, steepest: bool = False) -> dict:
        """max-plus Dijkstra: v(m) = the highest of seed(n) - grade x path length, kept while above the ground; along
        the paths only, or the roads only; at each way's design grade, or (`steepest`) the steepest it may take"""
        out: dict[int, float] = {}
        heap = [(-v, n) for n, v in seeds.items()]
        heapq.heapify(heap)
        while heap:
            nv, n = heapq.heappop(heap)
            v = -nv
            if out.get(n, -1e9) >= v:
                continue
            out[n] = v
            for m, L, g, path, gf in adj[n]:
                if path != paths:
                    continue
                wv = v - (gf if steepest else g) * L
                if wv > (0.02 if rel else gn[m] + 0.02) and wv > out.get(m, -1e9):
                    heapq.heappush(heap, (-wv, m))
        return out

    def solve(sources: dict) -> dict:
        """absolute heights of every node lifted off the ground: as a level (`za`), but no higher above the ground than
        half again a ramp that follows it (`er`), and never above the rise from the pinned roads"""
        za: dict[int, float] = {}
        er: dict[int, float] = {}
        for paths in (False, True):
            sd = sources[paths]
            # (a road's node takes the roads' heights only: a path reaching it does not lift it)
            for n, v in spread(sd, False, paths).items():
                if not paths or n not in road_nodes:
                    za[n] = max(za.get(n, -1e9), v)
            for n, v in spread({n: z - gn[n] for n, z in sd.items()}, True, paths).items():
                if not paths or n not in road_nodes:
                    er[n] = max(er.get(n, -1e9), v)
        # a pinned road pulls the ramp down, but never steeper than GRADE_UP from what a bridge must clear (a spur
        # GRADE_SPUR): two constraints that meet (a road climbing to its own bridge within reach of a pin) make a
        # slope, not a cliff
        floor: dict[int, float] = {}
        for paths in (False, True):
            for n, v in spread(sources[paths], False, paths, True).items():
                if not paths or n not in road_nodes:
                    floor[n] = max(floor.get(n, -1e9), v)
        hard = sources[False].keys() | sources[True].keys()
        z = {}
        for n, v in za.items():
            g0 = gn[n]
            if n in hard:
                z[n] = v
            else:
                z[n] = max(g0, min(v, g0 + RAMP_FOLLOW * er.get(n, 0.0), g0 + up.get(n, 1e9)), floor.get(n, -1e9))
        return z

    def bridge_runs() -> list[list]:
        """runs of bridge ways joined end to end (at a node where exactly two of them end), as [(way, reversed)]"""
        ks = [k for k, w in enumerate(ways) if w["bridge"] and k not in cut_ring and not w.get("fixed")]
        ends: dict[int, list] = defaultdict(list)
        for k in ks:
            ends[int(ways[k]["dids"][0])].append(k)
            ends[int(ways[k]["dids"][-1])].append(k)

        def other(k: int, n: int) -> int:
            d = ways[k]["dids"]
            return int(d[-1]) if int(d[0]) == n else int(d[0])

        seen, runs = set(), []
        for k0 in ks:
            if k0 in seen:
                continue
            seen.add(k0)
            walks = []
            for tip, ahead in ((int(ways[k0]["dids"][-1]), True), (int(ways[k0]["dids"][0]), False)):
                walk = []
                while len(ends[tip]) == 2:
                    nxt = [q for q in ends[tip] if q not in seen]
                    if len(nxt) != 1:
                        break
                    q = nxt[0]
                    seen.add(q)
                    # ahead, the next way starts at the tip (else it runs reversed); behind, the one before ends there
                    walk.append((q, int(ways[q]["dids"][-1 if ahead else 0]) == tip))
                    tip = other(q, tip)
                walks.append(walk)
            runs.append(walks[1][::-1] + [(k0, False)] + walks[0])
        return runs

    def upper_hull(s: np.ndarray, z: np.ndarray) -> np.ndarray:
        """the smallest concave profile over (s, z), at each s"""
        h: list[int] = []
        for i in range(len(s)):
            while len(h) >= 2:
                a, b = h[-2], h[-1]
                if (s[b] - s[a]) * (z[i] - z[a]) - (z[b] - z[a]) * (s[i] - s[a]) >= 0:
                    h.pop()
                else:
                    break
            h.append(i)
        return np.interp(s, s[h], z[h])

    sources = {False: dict(src[False]), True: dict(src[True])}
    z = solve(sources)
    # the footbridges over roads: over the road as solved (a road climbing to a bridge of its own under one is cleared)
    if foot_over:
        for k, items in foot_over.items():
            w = ways[k]
            for sb, j, so, c, reach in items:
                o = ways[j]
                zo = float(np.interp(so, o["ds"], [z.get(int(n), gn[int(n)]) for n in o["dids"]]))
                for n, s_ in zip(w["dids"], w["ds"]):
                    if abs(s_ - sb) <= reach and n not in road_nodes:
                        sources[True][n] = max(sources[True].get(n, -1e9), zo + c)
        z = solve(sources)
    runs = bridge_runs()
    # long viaducts over roads held up between their ends (HOLD_*)
    held = 0
    for run in runs:
        if ways[run[0][0]]["cls"] in PATHS or not any(k in over_road for k, _ in run):
            continue
        L = sum(float(ways[k]["ds"][-1]) for k, _ in run)
        if L < HOLD_MIN:
            continue
        ns, ss, off = [], [], 0.0
        for k, rv in run:
            d, s_ = list(ways[k]["dids"]), list(ways[k]["ds"])
            if rv:
                d, s_ = d[::-1], [s_[-1] - v for v in s_[::-1]]
            start = 1 if ns else 0
            ns += [int(n) for n in d[start:]]
            ss += [off + v for v in s_[start:]]
            off += s_[-1]
        z0, z1 = z.get(ns[0], gn[ns[0]]), z.get(ns[-1], gn[ns[-1]])
        for k, _ in run:
            ways[k]["held"] = True                      # (a span end to end: run())
        for n, s_ in zip(ns, ss):
            near0 = s_ < L - s_
            t = min(gn[n] + HOLD_H, (z0 if near0 else z1) + HOLD_GRADE * (s_ if near0 else L - s_))
            if t > z.get(n, gn[n]) + 0.02:
                sources[False][n] = max(sources[False].get(n, -1e9), t)
                held += 1
    if held:
        stats["viaduct_nodes_held"] = held
        z = solve(sources)
    for it in range(3):
        raised = 0
        # a bridge's deck: no sag, a straight line or a crest from end to end of the run
        for run in runs:
            ns, ss, off = [], [], 0.0
            for k, rv in run:
                d, s_ = list(ways[k]["dids"]), list(ways[k]["ds"])
                if rv:
                    d, s_ = d[::-1], [s_[-1] - v for v in s_[::-1]]
                start = 1 if ns else 0
                ns += [int(n) for n in d[start:]]
                ss += [off + v for v in s_[start:]]
                off += s_[-1]
            if len(ns) < 3:
                continue
            zs = np.array([z.get(n, gn[n]) for n in ns])
            zh = upper_hull(np.array(ss), zs)
            foot = ways[run[0][0]]["cls"] in PATHS
            sk = sources[foot]
            for n, a, b in zip(ns, zs, zh):
                if b > a + 0.02 and not (foot and n in road_nodes):
                    sk[n] = max(sk.get(n, -1e9), float(b))
                    raised += 1
        # a road that stays up between two crossings is held level across the dip between them
        for k, w in enumerate(ways):
            if k in cut_ring or w.get("fixed"):
                continue
            d = [int(n) for n in w["dids"]]
            zs = np.array([z.get(n, gn[n]) for n in d])
            up_ = zs - np.array([gn[n] for n in d]) > ELEV_T
            i = 0
            while i < len(d):
                if not up_[i]:
                    i += 1
                    continue
                j = i
                while j < len(d) and up_[j]:
                    j += 1
                if j - i >= 3:
                    seg = zs[i:j]
                    fill = np.minimum(np.maximum.accumulate(seg), np.maximum.accumulate(seg[::-1])[::-1])
                    # (never above the rise from a pinned road: a road under a bridge, a dead end's)
                    fill = np.minimum(fill, [gn[n] + up.get(n, 1e9) for n in d[i:j]])
                    foot = w["cls"] in PATHS
                    sk = sources[foot]
                    for q in np.nonzero(fill > seg + 0.02)[0]:
                        n = d[i + q]
                        if foot and n in road_nodes:
                            continue
                        sk[n] = max(sk.get(n, -1e9), float(fill[q]))
                        raised += 1
                i = j
        if not raised:
            break
        z = solve(sources)
        stats[f"deck_lifts_{it}"] = raised

    for ns in ring_nodes:                  # keep the ring flat after the solve (a neighbour may have raised a node)
        if not ns:
            continue
        top = max(z.get(n, gn[n]) for n in ns)
        for n in ns:
            z[n] = top
    elev = {}
    for n, v in z.items():
        e = v - gn[n]
        if e > 0.02:
            elev[n] = e
    stats["elevated_nodes"] = sum(1 for e in elev.values() if e > ELEV_T)
    stats["pinned_nodes"] = len(pins)
    return elev, lifted_rings, (cut_cross if CUT_RINGS else {}), ring_level


def split_by_elevation(cs: list, ids: list, es: list, bridge: bool):
    """Runs of a way on the ground (es None) and up in the air (es = heights above ground), split where the height
    crosses ELEV_T; dips shorter than 10 m inside an elevated stretch stay elevated."""
    up_ = [e > ELEV_T or bridge for e in es]
    if not any(up_):
        return [(cs, ids, None)]
    if bridge:
        return [(cs, ids, [max(e, ELEV_T) for e in es])]
    # fill short ground gaps between elevated stretches
    sv = _cum(cs)
    i = 0
    while i < len(up_):
        if not up_[i]:
            j = i
            while j < len(up_) and not up_[j]:
                j += 1
            if 0 < i and j < len(up_) and sv[j] - sv[i - 1] < 10:
                for q in range(i, j):
                    up_[q] = True
            i = j
        else:
            i += 1
    out = []
    cur_c, cur_i, cur_e, state = [cs[0]], [ids[0]], [es[0]], up_[0]
    for k in range(1, len(cs)):
        if up_[k] == state:
            cur_c.append(cs[k]); cur_i.append(ids[k]); cur_e.append(es[k])
            continue
        # split on the segment where the height crosses ELEV_T
        e0, e1 = es[k - 1], es[k]
        f = 0.5 if abs(e1 - e0) < 1e-6 else min(1.0, max(0.0, (ELEV_T - e0) / (e1 - e0)))
        px = (cs[k - 1][0] + (cs[k][0] - cs[k - 1][0]) * f, cs[k - 1][1] + (cs[k][1] - cs[k - 1][1]) * f)
        cur_c.append(px); cur_i.append(-1); cur_e.append(ELEV_T)
        out.append((cur_c, cur_i, [max(e, ELEV_T) for e in cur_e] if state else None))
        cur_c, cur_i, cur_e, state = [px, cs[k]], [-1, ids[k]], [ELEV_T, es[k]], up_[k]
    out.append((cur_c, cur_i, [max(e, ELEV_T) for e in cur_e] if state else None))
    return [o for o in out if len(o[0]) >= 2 and LineString(o[0]).length > 0.5]


def parapet_flags(parts: list) -> None:
    """Per vertex: bit 0 / bit 1 = no parapet on the left / right, where that edge runs over another deck at about the
    same height (ramps merging into a flyover) or the deck is still almost on the ground."""
    if not parts:
        return
    foot = [b["line"].buffer(b["width"] / 2 - 0.2, cap_style="flat") for b in parts]
    tree = shapely.STRtree(foot)
    for k, b in enumerate(parts):
        cs = list(b["line"].coords)
        flags = np.zeros(len(cs), np.uint8)
        for i, (x, y) in enumerate(cs):
            a = cs[max(0, i - 1)]; c = cs[min(len(cs) - 1, i + 1)]
            tx, ty = c[0] - a[0], c[1] - a[1]
            n = math.hypot(tx, ty) or 1.0
            nx, ny = -ty / n, tx / n
            for bit, sgn in ((1, 1), (2, -1)):
                px, py = x + nx * sgn * (b["width"] / 2 + 0.35), y + ny * sgn * (b["width"] / 2 + 0.35)
                pt = Point(px, py)
                for j in tree.query(pt, predicate="intersects"):
                    if j == k:
                        continue
                    o = parts[j]
                    zo = o["z"][int(np.argmin(np.hypot(*(np.asarray(o["line"].coords) - (px, py)).T)))]
                    if abs(zo - b["z"][i]) < 1.5:
                        flags[i] |= bit
                        break
            if b["e"][i] < 0.35:
                flags[i] |= 3
        b["flags"] = flags
    # Where two decks overlap at about one height (a ramp tapering out of a deck, or running beside it as a lane), the
    # narrower one's surface is sunk under the wider's (bit 6), its edge line lying on the wider's surface is not painted
    # (bit 2 left, bit 4 right), and the wider's edge line lying on the narrower's is painted as a lane line (bit 3
    # left, bit 5 right). The game does the same for decks in one chunk (src/gen/deck.ts resolveDecks), but a deck goes
    # to the chunk of its midpoint, so a long deck and its ramp are rarely in one (Kobina, 10 Nov 2026, at the
    # Flowerpot: the ramp's edge line across the deck's lanes, "the over-extended lane demarcation")
    near = shapely.STRtree([b["line"].buffer(b["width"] / 2 + 4.0, cap_style="flat") for b in parts])

    def wins(j: int, k: int) -> bool:
        """deck j over deck k where they overlap: the wider, or of two alike the one first listed (as resolveDecks)"""
        wj, wk = parts[j]["width"], parts[k]["width"]
        return wj > wk + 0.25 or (abs(wj - wk) <= 0.25 and j < k)

    for k, b in enumerate(parts):
        cs = list(b["line"].coords)
        hw = b["width"] / 2
        for i, (x, y) in enumerate(cs):
            cand = [j for j in near.query(Point(x, y).buffer(hw + 0.5), predicate="intersects") if j != k]
            if not cand:
                continue
            a = cs[max(0, i - 1)]; c = cs[min(len(cs) - 1, i + 1)]
            tx, ty = c[0] - a[0], c[1] - a[1]
            n = math.hypot(tx, ty) or 1.0
            nx, ny = -ty / n, tx / n
            for j in cand:
                o = parts[j]
                # (not where the two meet end to end: pieces of one road, a ramp running on from a deck's end)
                so = o["line"].project(Point(x, y))
                if so < 0.5 or so > o["line"].length - 0.5:
                    continue
                oc = np.asarray(o["line"].coords)
                zo = o["z"][int(np.argmin(np.hypot(oc[:, 0] - x, oc[:, 1] - y)))]
                if abs(zo - b["z"][i]) > 0.9:
                    continue
                ohw = o["width"] / 2
                dc = o["line"].distance(Point(x, y))
                if wins(j, k) and dc < ohw + hw + 0.3:
                    b["flags"][i] |= 64
                for none_bit, dash_bit, sgn in ((4, 8, 1), (16, 32, -1)):
                    p = Point(x + nx * sgn * (hw - 0.35), y + ny * sgn * (hw - 0.35))
                    da = o["line"].distance(p)
                    if wins(j, k):
                        # (the narrower: its edge line goes where it lies in the wider's lanes, and on the side facing
                        # the wider where it runs beside it, within half a metre of its edge; its outer edge line stays)
                        if da < ohw - 0.6 or (da < dc and da < ohw + 0.5):
                            b["flags"][i] |= none_bit
                    elif da < ohw + 0.5:
                        # (the wider: its edge line on or beside the narrower's surface is the line between their lanes)
                        b["flags"][i] |= dash_bit
    for b in parts:
        f = b["flags"]
        f[(f & 4) != 0] &= ~np.uint8(8)
        f[(f & 16) != 0] &= ~np.uint8(32)


# Expansion joints across the bare decks (Kobina, 15 Nov 2026, of the Kwame Nkrumah Interchange: "the circle
# interchange has expansion gaps you left as holes. fill them to match the design. in fact add this expansion gaps to
# the other inter changes", with a picture of a steel finger joint). The holes were the gaps between a route's pieces
# (one an OSM way): re-laid on the designed line, their ends came 0.3 to 1 m apart, and where two pieces fall in two
# chunks nothing joined them. The pieces now meet, and a finger joint is drawn across the deck (src/gen/deck.ts
# deckJoints, the decal shader's kind 16) where the pipeline flags a vertex: at the abutments of a designed viaduct or a
# flyover on walled ramps (where it rises past JOINT_UP: the models' walled fill below, piers above), where its pieces
# meet, and between about every JOINT_EVERY metres; at both ends of a bridge across an interchange's cutting (its deck
# at the road's own level). Not on the roads laid over a box culvert (viaducts.BARE): fill over a box has no joint.
# False: neither, the pieces' ends as they came.
EXPANSION_JOINTS = True
JOINT_SNAP = 1.5            # two bare decks' ends this near (m), at about one height and one road going on, meet
JOINT_UP = 4.6              # circle.py and flowerpot.py LOW_UP: below this over the ground a deck is on walled fill
JOINT_EVERY = 100.0         # joints between the abutments about this far apart (m)
JOINT_ROOM = 40.0           # and never two nearer than this along a deck
JOINT_BIT = 128             # the deck vertex's flag (src/gen/deck.ts makeDeck)


def _deck_end_dir(b: dict, which: int) -> tuple[float, float]:
    """the unit direction out of a deck's start (0) or end (1)"""
    cs = b["line"].coords
    p, q = (cs[0], cs[1]) if which == 0 else (cs[-1], cs[-2])
    dx, dy = p[0] - q[0], p[1] - q[1]
    n = math.hypot(dx, dy) or 1.0
    return dx / n, dy / n


def close_deck_gaps(parts: list, stats: Counter) -> list[tuple]:
    """Bare decks whose ends lie within JOINT_SNAP of each other, at about one height, one road going on (their
    directions there within 35 degrees), meet at the middle of the two; where three ends meet (a ramp running onto a
    road's deck where its pieces meet), the road's own pieces first. Returns the joins: (a, b) where a's end meets b's
    start, or (a, wa, b, wb) for two ends or two starts."""
    bare = [k for k, b in enumerate(parts) if b["kind"] == 2]
    ends = []
    for k in bare:
        cs = parts[k]["line"].coords
        ends.append((k, 0, cs[0][0], cs[0][1], float(parts[k]["z"][0])))
        ends.append((k, 1, cs[-1][0], cs[-1][1], float(parts[k]["z"][-1])))
    route = lambda k: parts[k].get("viaduct") or parts[k]["id"]
    cands = []
    for i, a in enumerate(ends):
        for j in range(i + 1, len(ends)):
            b = ends[j]
            if b[0] == a[0]:
                continue
            d = math.hypot(a[2] - b[2], a[3] - b[3])
            if d < JOINT_SNAP and abs(a[4] - b[4]) < 0.5:
                ta, tb = _deck_end_dir(parts[a[0]], a[1]), _deck_end_dir(parts[b[0]], b[1])
                if ta[0] * tb[0] + ta[1] * tb[1] < -0.82:              # (out of one, into the other)
                    cands.append((route(a[0]) != route(b[0]), d, i, j))
    used, joins = set(), []
    for other, d, i, j in sorted(cands):
        if i in used or j in used:
            continue
        a, b = ends[i], ends[j]
        used |= {i, j}
        mx, my, mz = (a[2] + b[2]) / 2, (a[3] + b[3]) / 2, (a[4] + b[4]) / 2
        for k, which in ((a[0], a[1]), (b[0], b[1])):
            p = parts[k]
            cs = list(p["line"].coords)
            idx = 0 if which == 0 else len(cs) - 1
            p["e"] = np.array(p["e"], np.float64)
            p["e"][idx] += mz - float(p["z"][idx])
            p["z"] = np.array(p["z"], np.float64)
            p["z"][idx] = mz
            cs[idx] = (mx, my)
            p["line"] = LineString(cs)
        if d > 0.02:
            stats["deck_gaps_closed"] += 1
        if a[1] == 1 and b[1] == 0:
            joins.append((a[0], b[0]))
        elif a[1] == 0 and b[1] == 1:
            joins.append((b[0], a[0]))
        else:
            joins.append((a[0], a[1], b[0], b[1]))
    return joins


def deck_joints(parts: list, joins: list, stats: Counter) -> None:
    """Flag the vertices of the bare decks where an expansion joint crosses (JOINT_BIT), inserting a vertex where a
    joint falls between two. A deck's pieces that meet end to start are one run (their joins as close_deck_gaps found
    them), its stations counted on through them."""
    nxt = {j[0]: j[1] for j in joins if len(j) == 2}
    prv = {b: a for a, b in nxt.items()}
    bare = [k for k, b in enumerate(parts) if b["kind"] == 2]
    laid = []                                      # (x, y) of every joint: two runs ending at one place get one
    seen = set()

    def runs_over(st, es, total):
        """stretches where the deck stands JOINT_UP or more over the ground, gaps under 20 m closed, under 25 m left out"""
        out, cur = [], None
        for k in range(len(st)):
            up = es[k] >= JOINT_UP
            if up and cur is None:
                cur = st[k] if k == 0 else st[k - 1] + (st[k] - st[k - 1]) * (JOINT_UP - es[k - 1]) / ((es[k] - es[k - 1]) or 1.0)
            if not up and cur is not None:
                out.append([cur, st[k - 1] + (st[k] - st[k - 1]) * (es[k - 1] - JOINT_UP) / ((es[k - 1] - es[k]) or 1.0)])
                cur = None
        if cur is not None:
            out.append([cur, total])
        merged = []
        for r in out:
            if merged and r[0] - merged[-1][1] < 20.0:
                merged[-1][1] = r[1]
            else:
                merged.append(r)
        return [r for r in merged if r[1] - r[0] >= 25.0]

    for head in bare:
        if head in prv or head in seen:
            continue
        chain = [head]
        while chain[-1] in nxt and nxt[chain[-1]] not in seen and nxt[chain[-1]] not in chain:
            chain.append(nxt[chain[-1]])
        seen |= set(chain)
        if parts[head]["id"] in viaducts.BARE:
            continue
        # stations through the run: (piece, vertex, station, height over the ground)
        st, es, at, bounds, s = [], [], [], [], 0.0
        for n_, k in enumerate(chain):
            cs = list(parts[k]["line"].coords)
            if n_:
                bounds.append(s)
            for i, c in enumerate(cs):
                if i:
                    s += math.hypot(c[0] - cs[i - 1][0], c[1] - cs[i - 1][1])
                elif n_:
                    continue                     # (the join: the last piece's end is this one's start)
                st.append(s); es.append(float(parts[k]["e"][i])); at.append((k, i))
        total = s
        if total < 8.0:
            continue
        cand = []                                # (priority, station): abutments, then the pieces' joins
        # (a viaduct, or a flyover on walled ramps: its abutments where it rises past JOINT_UP; a bridge across an
        # interchange's cutting, at the road's own level: its ends)
        spans = runs_over(st, es, total) if parts[head].get("viaduct") or max(es) >= JOINT_UP + 0.5 else []
        if spans:
            for r0, r1 in spans:
                if r0 > 0.5:
                    cand.append((0, r0))
                if r1 < total - 0.5:
                    cand.append((0, r1))
        else:
            spans = [(0.0, total)]
            cand += [(0, 0.0), (0, total)]
        cand += [(1, b_) for b_ in bounds if any(r0 - 0.5 <= b_ <= r1 + 0.5 for r0, r1 in spans)]
        keep: list[float] = []
        for _, sv in sorted(cand):
            if all(abs(sv - q) >= JOINT_ROOM for q in keep):
                keep.append(sv)
        for r0, r1 in spans:
            anchors = sorted({r0, r1, *[q for q in keep if r0 <= q <= r1]})
            for a0, a1 in zip(anchors[:-1], anchors[1:]):
                m = int(round((a1 - a0) / JOINT_EVERY))
                for t in range(1, m):
                    sv = a0 + (a1 - a0) * t / m
                    if all(abs(sv - q) >= JOINT_ROOM for q in keep):
                        keep.append(sv)
        # each joint onto its piece: the vertex there flagged, or one put in
        for sv in sorted(keep, reverse=True):     # (from the far end: insertions leave the stations before them good)
            j = int(np.searchsorted(st, sv))
            j = min(max(j, 0), len(st) - 1)
            if j > 0 and sv - st[j - 1] < st[j] - sv:
                j -= 1
            k, i = at[j]
            p = parts[k]
            cs = list(p["line"].coords)
            if abs(st[j] - sv) < 0.05 or len(cs) < 2:
                x, y = cs[i]
            else:
                # (between vertex j and its neighbour toward sv, on that piece)
                j2 = j + 1 if sv > st[j] else j - 1
                k2, i2 = at[j2]
                if k2 != k:
                    # (across a join: the joint goes on the side it lies on, at the join's vertex if that is nearer)
                    k, i = (k2, i2) if abs(st[j2] - sv) < abs(st[j] - sv) else (k, i)
                    p = parts[k]; cs = list(p["line"].coords)
                    x, y = cs[i]
                else:
                    lo, hi = (i, i2) if i2 > i else (i2, i)
                    s_lo = st[j] if lo == i else st[j2]
                    s_hi = st[j2] if hi == i2 else st[j]
                    t = (sv - s_lo) / ((s_hi - s_lo) or 1.0)
                    x = cs[lo][0] + (cs[hi][0] - cs[lo][0]) * t
                    y = cs[lo][1] + (cs[hi][1] - cs[lo][1]) * t
                    cs.insert(hi, (x, y))
                    p["line"] = LineString(cs)
                    for key in ("z", "e"):
                        arr = np.asarray(p[key], np.float64)
                        p[key] = np.insert(arr, hi, arr[lo] + (arr[hi] - arr[lo]) * t)
                    p["flags"] = np.insert(np.asarray(p["flags"], np.uint8), hi, np.uint8(p["flags"][lo] & 127))
                    i = hi
            if any(math.hypot(x - q[0], y - q[1]) < 3.0 for q in laid):
                continue
            if p["id"] in getattr(earthworks, "NO_JOINTS", ()):      # (a road on a site's modelled embankment)
                continue
            p["flags"][i] |= JOINT_BIT
            laid.append((x, y))
            stats["deck_joints"] += 1


def write_way_index(ways: list) -> None:
    """public/data/v1/ways.json: the minor roads with their surface and where it came from, for the toolbox's surface tool
    (click a road, set its surface): id, class, width (dm), material, source, classifier probability, and the centreline
    simplified to 2 m as x0, y0, dx, dy ... in metres."""
    import json
    out = []
    src_code = {"tag": 0, "classifier": 1, "class": 2, "override": 3}
    for w in ways:
        if w["cls"] not in (4, 9, 10, 11, 12, 13, 14) or w["line"].length < 12:
            continue
        mid = w["line"].interpolate(0.5, normalized=True)
        if not in_detail(mid.x, mid.y):
            continue
        q = np.round(np.asarray(w["line"].simplify(2.0).coords)).astype(np.int64)
        flat = [int(q[0, 0]), int(q[0, 1])]
        for i in range(1, len(q)):
            flat += [int(q[i, 0] - q[i - 1, 0]), int(q[i, 1] - q[i - 1, 1])]
        out.append([int(w["id"]), int(w["cls"]), int(round(w["width"] * 10)), int(w["mat"]), src_code.get(w["surf_src"], 2),
                    int(round(100 * w.get("p_paved", -0.01))), flat])
    dst = CACHE.parent.parent / "public" / "data" / "v1" / "ways.json"
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(json.dumps({"v": 1, "ways": out}, separators=(",", ":")))
    print(f"  way index: {len(out)} minor roads -> {dst.name} ({dst.stat().st_size / 1e6:.2f} MB)", file=sys.stderr)
    # the hand-set surfaces this run baked: the page only needs the (large) way index while some edit is newer than this
    baked = []
    if EDITS.exists():
        try:
            baked = [[int(r["way"]), r["surface"]] for r in json.loads(EDITS.read_text()).get("surfaces", [])
                     if r.get("surface") in OVERRIDE_TAG and "way" in r]
        except (ValueError, OSError):
            baked = []
    roads_baked, more = [], {}
    if EDITS.exists():
        try:
            d = json.loads(EDITS.read_text())
            roads_baked = d.get("roads", [])
            # the node edits and the signals set by hand, as baked (only when the edits file has them)
            more = {k: d[k] for k in ("nodes", "signals") if k in d}
        except (ValueError, OSError):
            roads_baked = []
    # (and the bridges drawn in the editor whose roads this run lifted: src/editor/modules/bridgePaths.tsx compares them)
    more["bridges"] = bridgepaths.baked_keys()
    (dst.parent / "ways-baked.json").write_text(json.dumps({"v": 1, "baked": baked, "roads": roads_baked, **more}, separators=(",", ":")))


def write_edit_index(ways: list, dst: Path | None = None, att: list | None = None) -> None:
    """public/data/v1/ways-edit.json (version 2): every road of the detail area (not the paths) as the stage left it, for
    the editor's road picking, stretch edits and node edits. Rows [id, class, width (dm), lanes, flags (1 one-way,
    2 bridge, 4 roundabout, 8 a stretch changed in the editor, 16 lit), name (index into `names`, -1 none), the stretch
    of the way it is (t0, t1 in 1/10000), surface material, flat, nids, prof]:
      flat: every vertex of the line as the stage left it (not simplified), in `q` metres (decimetres): x0, y0, dx, dy ...
      nids: the node ids of those vertices, the first one whole and then the differences ([] when the ids and the
            vertices do not line up, which the stage's moves are meant never to let happen);
      prof: the two sides' cross-sections, left (of the line's direction) then right: kerb (0 none, 1, 2 painted),
            footway (dm), drain (D_*), drain width (dm), shoulder (dm); null when not known (tools/editor/edit_index.py).
    A way the editor cut is several rows with the same id. `att`: the ends placed on another road that met it this run
    (attach_ends): the editor shows the roads as authored, B without the end's node, A with its own end."""
    import json
    dm = lambda v: int(round(float(v) * 10))
    names: dict[str, int] = {}
    out, unaligned = [], 0
    for w in ways:
        if w["cls"] in PATHS or w["line"].length < 4:
            continue
        mid = w["line"].interpolate(0.5, normalized=True)
        if not in_detail(mid.x, mid.y):
            continue
        # (a slip road laid beside its carriageway as the editor drew it: SLIP_BESIDE)
        line_, ids_ = w.get("authored") or (w["line"], w["ids"])
        q = np.round(np.asarray(line_.coords)[:, :2] * 10).astype(np.int64)
        flat = np.vstack([q[:1], np.diff(q, axis=0)]).ravel().tolist()
        ids = [int(n) for n in ids_]
        if len(ids) == len(q):
            nids = [ids[0]] + [b - a for a, b in zip(ids, ids[1:])]
        else:
            nids = []
            unaligned += 1
        pr = w.get("profile")
        prof = None if pr is None else [v for s in (1, -1) for v in (int(pr[s]["kerb"]), dm(pr[s]["sidewalk"]), int(pr[s]["drain"]),
                                                                    dm(pr[s]["drain_w"]), dm(pr[s]["shoulder"]))]
        nm = w.get("name") or ""
        if nm and nm not in names:
            names[nm] = len(names)
        flags = (1 if w["oneway"] else 0) | (2 if w["bridge"] else 0) | (4 if w["roundabout"] else 0) | (8 if w.get("edit") else 0) \
            | (16 if w.get("lit") else 0)
        out.append([int(w["id"]), int(w["cls"]), int(round(w["width"] * 10)), int(w["lanes"]), flags, names.get(nm, -1),
                    int(round(w.get("t0", 0.0) * 1e4)), int(round(w.get("t1", 1.0) * 1e4)), int(w.get("mat", -1)), flat, nids, prof])
    dst = dst or CACHE.parent.parent / "public" / "data" / "v1" / "ways-edit.json"
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(json.dumps({"v": 2, "q": 0.1, "names": list(names), "ways": out, **({"att": att} if att else {})}, separators=(",", ":")))
    print(f"  editor's road index: {len(out)} ways -> {dst.name} ({dst.stat().st_size / 1e6:.2f} MB)"
          f"{f'; {unaligned} with node ids not lined up with their vertices' if unaligned else ''}", file=sys.stderr)


# ------------------------------------------------------------------------------------------- signalised junctions
# Junctions with traffic signals that OSM does not map (road audit, 14 Oct 2026). tools/roads/sigcand.py listed the 62
# biggest junctions of main roads with no signal within 70 m; each was looked at in Street View (look only; 2016-2024
# panoramas), and these 32 have signal heads. Their nodes (OSM ids, the junction's own) become a signal site like a
# mapped one. The other 30 showed none or could not be told; the 115 smaller candidates were not looked at. More by hand:
# public/edits/city-edits.json "signals": [{"node": <osm node id>}].
SIGNALS_SEEN = {
    (6013481660, 1619940978, 325329511, 6013481658): "George Walker Bush Highway x Kwashieman-Ofankor Road",
    (5149991930, 5087348809, 5034303932, 6012185536): "George Walker Bush Highway x Awoshie-Ablekuma High Street",
    (33610198, 1215470072, 1215470100, 1352881534): "Liberation Road x Casely Hayford Road",
    (1421745973, 4713976193, 4713976194, 1421745974): "Nsawam Road x Avenor Road",
    (5883652438, 1619941004, 432769410, 5883652436): "George Walker Bush Highway x Nii Oworshika Road",
    (281888775, 5883652446, 5883652447, 2272474905): "George Walker Bush Highway, 100 m east of Nii Oworshika Road",
    (4448090537, 4448090536, 4448090535, 4448090534): "Giffard Road x La Road",
    (5860586879, 1276482286, 5860586882, 5860586884): "J.J. Rawlings Avenue x Aburi Road x Ecowas Road",
    (5933996596, 329963179, 5933996589, 2250137592): "Winneba Road",
    (1307232463, 4419677043, 1837599341, 4419677026): "George Walker Bush Highway x Asafoanye A. Opeku Avenue",
    (4446636325, 1377205815, 5000979934, 1837699620): "Dr. Busia High Street x General Ankrah High Street",
    (324851765, 324851764, 126139895, 100284144): "Ring Road West x Guggisberg Avenue",
    (2250568397, 5201210418, 5201210417, 2250568384): "Dr. Busia High Street x Winneba Road",
    (5848022022, 5892388640, 567464599, 5892388618): "Ashale Botwe Nmai Dzorn Road x Ayebeng Avenue",
    (1803019760, 102669374, 3930990332, 4446864553): "28th February Road x Liberia Avenue x Prof. Atta Mills High Street",
    (110614346, 110613013, 4446857035, 1803019737): "Barnes Avenue x Prof. Atta Mills High Street",
    (3210498607, 6012683655, 6012683657, 3210498605): "Giffard Road x Lagoon Bypass",
    (1794955570, 4452546436, 4710202402, 9171112843): "Awoshie-Ablekuma High Street",
    (4452626337, 4452626339, 4211363499, 4452626341): "Boundary Road x La Bawaleshi Road",
    (3974508579, 3063488072, 3063488073): "Nsawam Road x J.A. Kuffour Avenue",
    (100237769, 4453582966): "La Road x Teshie Rasta Road",
    (4452398283, 4309899207, 4309899211): "Dr. Busia High Street x Kwashieman-Ofankor Road",
    (326920463, 4309899071, 325703008): "Dr. Busia High Street x Dansoman Road",
    (6012058490, 1375249848): "Kojo Thompson Avenue x Farrar Avenue x Faanofaa Avenue",
    (2250137628, 116026688): "Winneba Road x Prof. J.E.A. Mills Bypass",
    (30936231, 1212326696): "Al-Waleed Bin-Talal Highway x Olusegun Obasanjo High Street",
    (116036336, 100280628): "Ring Road West x Oblogo Road",
    (4452240142,): "Nsawam Road x Nuumo Yaote Street",
    (1213932589,): "Kwame Nkrumah Avenue x Adama Road",
    (1270558177,): "Nsawam Road x Bobby Morton Lane",
    (224654742, 31211357): "Olusegun Obasanjo High Street x Abelemkpe Road x Efua Sutherland Road",
    (324832550, 4446527345): "General Acheampong High Street x Tom Vanderpuije Street",
}


def signal_edits() -> tuple[set[int], set[int]]:
    """The edits file's "signals": the junction nodes given signals, and those whose signals were taken away ("off");
    the last entry for a node holds."""
    state: dict[int, bool] = {}
    for e in _edit_rows("signals"):
        if "node" in e:
            state[int(e["node"])] = bool(e.get("off"))
    return {n for n, o in state.items() if not o}, {n for n, o in state.items() if o}


def signal_nodes() -> set[int]:
    """SIGNALS_SEEN and the edits file's "signals" entries, as OSM node ids; a node whose signals were taken away is
    left out, and so is the junction of SIGNALS_SEEN it is one of."""
    on, off = signal_edits()
    return ({n for nodes in SIGNALS_SEEN if not off.intersection(nodes) for n in nodes} | on) - off


def signal_sites(points: list, ground: list, junction_nodes: set, on_road, on_sidewalk, extra: list | None = None,
                 stats: Counter | None = None) -> list[dict]:
    """One site per signalised junction, for the runtime's signal controllers (src/traffic/signals.ts) and the vehicles
    that will obey them. OSM maps signals as nodes: on the junction node, on each carriageway's crossing node of a
    dual-carriageway junction, on the approaches at their stop lines, or alone on a pelican crossing. Nodes within 45 m
    are one junction. Its box is a circle round them; every carriageway that enters the box towards its middle is an
    approach, with its stop line where it enters (so the short links inside a big junction are not approaches, which is
    what put the old per-node lights in the middle of the road). Approaches on one axis share a stage. Each approach gets
    a head on its kerb (a mast with an arm over a wide approach) and, on a wide one-way carriageway, one on the median,
    each checked against every carriageway and moved out or dropped."""
    stats = Counter() if stats is None else stats
    # (a crossing mapped as signal-controlled is a signal too: 15 of them stood at no mapped junction signal)
    sig = [(int(nid), x, y) for nid, t, x, y in points if (t.get("highway") == "traffic_signals" or t.get("crossing") == "traffic_signals")
           and in_detail(x, y)]
    sig += [(int(n), x, y) for n, x, y in (extra or [])]        # junction nodes found signalised by looking (SIGNALS_SEEN, the edits file)
    if not sig:
        return []
    xing = {int(nid) for nid, t, x, y in points if t.get("crossing") == "traffic_signals" or t.get("highway") == "crossing"}
    xy = np.array([(x, y) for _, x, y in sig])
    parent = list(range(len(sig)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    tree = shapely.STRtree([Point(x, y) for _, x, y in sig])
    for i, (_, x, y) in enumerate(sig):
        for j in tree.query(Point(x, y).buffer(45.0)):
            if j != i and math.hypot(xy[j, 0] - x, xy[j, 1] - y) <= 45.0:
                parent[find(i)] = find(int(j))
    # One junction, one site (Kobina, 14 Nov 2026: "2 stops lines that follow each other and consequently repeated
    # traffic light poles ... mostly on dual carriage ways"). A dual carriageway's junction spreads its signal nodes past
    # 45 m (37: two pairs 53 m apart), and OSM puts an approach's light 50 to 60 m out on its carriageway (Winneba Road
    # at Obologo, Nsawam Road at Abeka): each made a site of its own, with its own stop lines, arrows, lights and cycle,
    # one after the other. Junction nodes up to SIGNAL_JOIN apart are one junction; a light off any junction (an
    # approach's, a crossing's) that far from a signalised junction is that junction's stop line on its road (`outer`:
    # it places that approach's stop line and does not widen the box).
    # (a footway crossing the road counts as a junction in `junction_nodes`: a signalised crossing is never one here)
    isj = [s[0] in junction_nodes and s[0] not in xing for s in sig]
    near = [find(i) for i in range(len(sig))]                     # the 45 m groups, before the joins
    for i, (_, x, y) in enumerate(sig):
        if not isj[i] or not SIGNAL_ONE_SITE:
            continue
        for j in tree.query(Point(x, y).buffer(SIGNAL_JOIN)):
            if isj[j] and find(i) != find(int(j)) and math.hypot(xy[j, 0] - x, xy[j, 1] - y) <= SIGNAL_JOIN:
                parent[find(i)] = find(int(j))
                stats["signal_junctions_joined"] += 1
    groups = defaultdict(list)
    for i in range(len(sig)):
        groups[find(i)].append(i)
    outer: set[int] = set()
    with_j = [g for g, m in groups.items() if any(isj[i] for i in m)]
    for g, m in list(groups.items()):
        # (a signalised crossing near a junction stays a site of its own, timed with the junction (coordinate_sites):
        # taken into the junction, it stopped the traffic coming in only, and walkers crossed in front of the rest)
        if any(isj[i] for i in m) or any(sig[i][0] in xing for i in m) or not SIGNAL_ONE_SITE:
            continue
        best = None
        for h in with_j:
            d = min(math.hypot(xy[i, 0] - xy[j, 0], xy[i, 1] - xy[j, 1]) for i in m for j in groups[h] if j not in outer)
            if d <= SIGNAL_JOIN and (best is None or d < best[0]):
                best = (d, h)
        if best:
            groups[best[1]].extend(m)
            outer.update(m)
            del groups[g]

    drivable = [w for w in ground if w["cls"] not in PATHS and w["cls"] != 14]
    gtree = shapely.STRtree([w["line"] for w in drivable])
    green_for = {0: 45, 1: 45, 5: 45, 6: 45, 2: 38, 7: 38, 20: 38, 3: 30, 8: 30, 4: 24, 9: 24}

    def approach(w, p, dx, dy) -> dict:
        """an approach on way w, its stop line at p across the lanes coming in (travel dx, dy)"""
        rgt = (dy, -dx)                                           # the right-hand side of that traffic
        lanes_in = w["lanes"] if w["oneway"] else max(1, w["lanes"] // 2)
        sh = w.get("sh", 0.0) if w["oneway"] else 0.0            # the stop line spans the lanes, not the shoulder
        w_in = w["width"] - sh if w["oneway"] else w["width"] / 2
        off = -sh / 2 if w["oneway"] else w["width"] / 4
        px, py = p.x - dx * 0.5 + rgt[0] * off, p.y - dy * 0.5 + rgt[1] * off
        return {"x": px, "y": py, "d": (dx, dy), "r": rgt, "w": w_in, "lanes": lanes_in, "cls": w["cls"],
                "way": int(w["id"]), "oneway": bool(w["oneway"]), "sh": sh, "hd": math.degrees(math.atan2(dx, dy)) % 360}
    sites = []
    for every in groups.values():
        members = [i for i in every if i not in outer]           # (the box is theirs; the outer lights are stop lines)
        cx, cy = float(xy[members, 0].mean()), float(xy[members, 1].mean())
        c = Point(cx, cy)
        spread = max(math.hypot(xy[i, 0] - cx, xy[i, 1] - cy) for i in members)
        cand = [drivable[i] for i in gtree.query(c.buffer(spread + 40.0), predicate="intersects")]
        if not cand:
            continue
        # the box: a node on a crossing needs the crossing road's half width and room for a zebra behind it; a node on
        # an approach marks the stop line itself; a pelican crossing is at least a zebra deep
        R, rb = 4.0, 4.0
        for i in members:
            d = math.hypot(xy[i, 0] - cx, xy[i, 1] - cy)
            if sig[i][0] in junction_nodes:
                pt = Point(xy[i, 0], xy[i, 1])
                hw = max((w["width"] / 2 for w in cand if w["line"].distance(pt) < 1.0), default=3.5)
                R = max(R, d + hw + 3.0)
                rb = max(rb, hw + 3.0)
            else:
                R = max(R, d + 1.0)
        # (a junction joined here from groups more than 45 m apart, a dual carriageway's: its box is the outline round
        # them, as wide as a crossing needs; a circle round them all took in side streets the junction does not have)
        shaped = SIGNAL_ONE_SITE and len({near[i] for i in members}) > 1
        if shaped:
            box = shapely.MultiPoint([(xy[i, 0], xy[i, 1]) for i in members]).convex_hull.buffer(rb, quad_segs=8)
            ring = box.exterior
            R = max(math.hypot(x - cx, y - cy) for x, y in ring.coords)
        else:
            ring = c.buffer(R, quad_segs=16).exterior
        apps = []
        exits = []                                                # the headings of the traffic leaving the box
        for w in cand:
            if w["line"].length < 8.0 or (w["cls"] == 13 and w["line"].length < 40.0):
                continue
            hit = w["line"].intersection(ring)
            for p in getattr(hit, "geoms", [hit]):
                if p.is_empty or p.geom_type != "Point":
                    continue
                sdist = w["line"].project(p)
                a = w["line"].interpolate(max(0.0, sdist - 1.0)); b = w["line"].interpolate(min(w["line"].length, sdist + 1.0))
                tx, ty = b.x - a.x, b.y - a.y
                n = math.hypot(tx, ty) or 1.0
                tx, ty = tx / n, ty / n
                rx, ry = (cx - p.x) / R, (cy - p.y) / R                 # towards the middle of the box
                if shaped:
                    rn = math.hypot(cx - p.x, cy - p.y) or 1.0
                    rx, ry = (cx - p.x) / rn, (cy - p.y) / rn
                inward = tx * rx + ty * ry
                if abs(inward) >= 0.35 and (not w["oneway"] or inward < 0):
                    run_out = sdist if inward > 0 else w["line"].length - sdist
                    if not (run_out < 5.0 and w["cls"] in (10, 11, 12, 13)):
                        ox, oy = (-tx, -ty) if inward > 0 else (tx, ty)
                        exits.append(math.degrees(math.atan2(ox, oy)) % 360)
                if abs(inward) < 0.35 or (w["oneway"] and inward < 0):
                    continue                                              # passing by, or traffic leaving the junction
                dx, dy = (tx, ty) if inward > 0 else (-tx, -ty)           # direction of travel into the junction
                run_in = sdist if inward > 0 else w["line"].length - sdist
                if run_in < 5.0 and w["cls"] in (10, 11, 12, 13):
                    continue                                              # a stub that ends at the box
                apps.append(approach(w, p, dx, dy))
        # the lights out on an approach (`outer`): that approach's stop line is there, inbound only, and the stop line
        # the box gave it further on goes (one stop line, one set of lights)
        for i in every:
            if i not in outer:
                continue
            o = Point(xy[i, 0], xy[i, 1])
            for h in gtree.query(o.buffer(1.0), predicate="intersects"):
                w = drivable[int(h)]
                if w["line"].length < 8.0 or w["line"].distance(o) > 1.0:
                    continue
                sdist = w["line"].project(o)
                a = w["line"].interpolate(max(0.0, sdist - 1.0)); b = w["line"].interpolate(min(w["line"].length, sdist + 1.0))
                tx, ty = b.x - a.x, b.y - a.y
                n = math.hypot(tx, ty) or 1.0
                tx, ty = tx / n, ty / n
                gx, gy = cx - o.x, cy - o.y
                gn = math.hypot(gx, gy) or 1.0
                inward = (tx * gx + ty * gy) / gn
                if abs(inward) < 0.35 or (w["oneway"] and inward < 0):
                    continue
                dx, dy = (tx, ty) if inward > 0 else (-tx, -ty)
                new = approach(w, w["line"].interpolate(sdist), dx, dy)
                hd = new["hd"]
                for k in [k for k, q in enumerate(apps) if abs((q["hd"] - hd + 180) % 360 - 180) < 35
                          and 0.0 < (q["x"] - new["x"]) * dx + (q["y"] - new["y"]) * dy < SIGNAL_JOIN + 30.0
                          and abs(-(q["x"] - new["x"]) * dy + (q["y"] - new["y"]) * dx) < max(q["w"], new["w"]) / 2 + 3.0][::-1]:
                    del apps[k]
                    stats["signal_stop_lines_merged"] += 1
                apps.append(new)
        # the same approach reached by two overlapping ways: keep the wider
        apps.sort(key=lambda a: -a["w"])
        kept = []
        for a in apps:
            if any(math.hypot(a["x"] - k["x"], a["y"] - k["y"]) < 2.5 and abs((a["hd"] - k["hd"] + 180) % 360 - 180) < 25 for k in kept):
                continue
            kept.append(a)
        apps = kept
        if not apps:
            continue
        # the ways out an approach's traffic has: straight on (within 30 degrees), left or right (to 150; a turn back is
        # not one), from the roads leaving the box (the lane arrows, lane_arrows)
        for a in apps:
            t = set()
            for hd in exits:
                d = (hd - a["hd"] + 540.0) % 360.0 - 180.0
                t.add("S" if abs(d) <= 30.0 else "R" if 30.0 < d <= 150.0 else "L" if -150.0 <= d < -30.0 else "U")
            a["turns"] = "".join(k for k in "LSR" if k in t)
        # stages: approaches along one axis run together
        axes: list[list] = []
        for a in sorted(apps, key=lambda a: (a["cls"], -a["w"])):
            ang = a["hd"] % 180
            for ax in axes:
                if min(abs(ang - ax[0]), 180 - abs(ang - ax[0])) < 38:
                    ax[1].append(a)
                    break
            else:
                axes.append([ang, [a]])
        stages = []
        for k, (_, group) in enumerate(axes):
            for a in group:
                a["stage"] = k
            stages.append(max(green_for.get(a["cls"], 16) for a in group))
        ped = len(stages) == 1
        if ped:
            stages.append(14)                                             # everything stops for the crossing
        # heads
        heads = []

        def place(x, y, ox, oy, bx, by):
            """a clear spot for a pole: out from the carriageway first, then back along the approach"""
            for back in (0.0, 1.5, 3.0):
                for out in np.arange(0.0, 4.01, 0.5):
                    qx, qy = x + ox * out - bx * back, y + oy * out - by * back
                    if not on_road(qx, qy, 0.35):
                        return qx, qy
            return None
        for k, a in enumerate(apps):
            dx, dy = a["d"]; rx, ry = a["r"]
            fac = math.degrees(math.atan2(-dx, -dy)) % 360               # the head faces the traffic it controls
            mast = a["lanes"] >= 3 or (a["lanes"] >= 2 and a["cls"] in MAJOR)
            n_before = len(heads)
            q = place(a["x"] + rx * (a["w"] / 2 + a["sh"] + 0.9) - dx * 0.6, a["y"] + ry * (a["w"] / 2 + a["sh"] + 0.9) - dy * 0.6, rx, ry, dx, dy)
            if q:
                heads.append({"x": q[0], "y": q[1], "hd": fac, "a": k, "mast": 1 if mast else 0, "sw": 1 if on_sidewalk(*q) else 0})
            if a["oneway"] and a["lanes"] >= 2:
                q = place(a["x"] - rx * (a["w"] / 2 + 0.9) - dx * 0.6, a["y"] - ry * (a["w"] / 2 + 0.9) - dy * 0.6, -rx, -ry, dx, dy)
                if q:
                    heads.append({"x": q[0], "y": q[1], "hd": fac, "a": k, "mast": 0, "sw": 1 if on_sidewalk(*q) else 0})
            if len(heads) == n_before:
                # no room on the kerb at the stop line (a turn lane, a slip road, a second carriageway beside it): the
                # far side of the carriageway, then further back along the approach, then across the junction on the
                # right-hand corner, which is where a far-side signal stands. No approach is left without a light.
                R2 = 2.0 * R
                for sx, sy, ox, oy, bk in ((a["x"] - rx * (a["w"] / 2 + 0.9), a["y"] - ry * (a["w"] / 2 + 0.9), -rx, -ry, 0.6),
                                           (a["x"] + rx * (a["w"] / 2 + a["sh"] + 0.9), a["y"] + ry * (a["w"] / 2 + a["sh"] + 0.9), rx, ry, 6.0),
                                           (a["x"] + rx * (a["w"] / 2 + a["sh"] + 0.9), a["y"] + ry * (a["w"] / 2 + a["sh"] + 0.9), rx, ry, 12.0),
                                           (a["x"] + rx * (a["w"] / 2 + a["sh"] + 0.9), a["y"] + ry * (a["w"] / 2 + a["sh"] + 0.9), rx, ry, -R2)):
                    q = place(sx - dx * bk, sy - dy * bk, ox, oy, dx, dy)
                    if q:
                        heads.append({"x": q[0], "y": q[1], "hd": fac, "a": k, "mast": 0, "sw": 1 if on_sidewalk(*q) else 0})
                        break
        sid = min(sig[i][0] for i in members)
        cycle = sum(stages) + len(stages) * (SIGNAL_AMBER + SIGNAL_ALL_RED)
        # (r reaches every stop line: the editor and the simulation find a junction's stop lines within it)
        r = max([R] + [math.hypot(a["x"] - cx, a["y"] - cy) + 1.0 for a in apps]) if SIGNAL_ONE_SITE else R
        sites.append({"id": sid, "x": cx, "y": cy, "r": r, "stages": stages, "ped": ped,
                      "offset": int(hash32(sid & 0xFFFFFFFF) % cycle), "approaches": apps, "heads": heads,
                      "box": Polygon(ring.coords)})                  # (the markings only: not written)
        stats["signal_lights_outer"] += len(every) - len(members)
    if SIGNAL_ONE_SITE:
        coordinate_sites(sites, stats)
    return sites


def coordinate_sites(sites: list, stats: Counter) -> None:
    """Signal sites a car meets one after the other (another site's stop line ahead in its lane within 160 m: two
    junctions close together, a pelican crossing by a junction) run on one cycle, the second turning green as the cars
    let go by the first arrive (SIGNAL_WAVE); before, each had its own cycle and offset (a hash of its id), so a car let
    go at one stopped again inside the next, or at its line half a block on. The longest cycle of a group is everyone's
    (a shorter one's longest green made up to it); the offsets are set from the group's busiest site, along the
    heaviest roads first. In place: stages, offset."""
    links = []                                      # (road class, metres from a's line to b's, site i, a, site j, b)
    for i, s in enumerate(sites):
        for j, t in enumerate(sites):
            if j == i or math.hypot(t["x"] - s["x"], t["y"] - s["y"]) > 220.0:
                continue
            for a in s["approaches"]:
                dx, dy = a["d"]
                for b in t["approaches"]:
                    if abs((a["hd"] - b["hd"] + 180) % 360 - 180) > 35:
                        continue
                    vx, vy = b["x"] - a["x"], b["y"] - a["y"]
                    along, lat = vx * dx + vy * dy, abs(-vx * dy + vy * dx)
                    if 5.0 < along < 160.0 and lat < max(a["w"], b["w"]) / 2 + 3.0:
                        links.append((min(a["cls"], b["cls"]), along, i, a, j, b))
    if not links:
        return
    parent = list(range(len(sites)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for _c, _l, i, _a, j, _b in links:
        parent[find(i)] = find(j)
    groups = defaultdict(list)
    for i in {x for l in links for x in (l[2], l[4])}:
        groups[find(i)].append(i)
    step = SIGNAL_AMBER + SIGNAL_ALL_RED
    cyc = lambda s: sum(s["stages"]) + len(s["stages"]) * step

    def starts(s):
        out, t = [], 0
        for g in s["stages"]:
            out.append(t)
            t += g + step
        return out
    links.sort(key=lambda l: (l[0], l[1]))
    for g in groups.values():
        C = max(cyc(sites[i]) for i in g)
        for i in g:
            s = sites[i]
            if cyc(s) < C:
                k = max(range(len(s["stages"]) - (1 if s["ped"] else 0)), key=lambda q: s["stages"][q])
                s["stages"][k] += C - cyc(s)
        root = max(g, key=lambda i: (len(sites[i]["approaches"]), -min(a["cls"] for a in sites[i]["approaches"])))
        sites[root]["offset"] %= C
        done = {root}
        grew = True
        while grew:
            grew = False
            for _c, along, i, a, j, b in links:
                if (i in done) == (j in done) or find(i) != find(g[0]):
                    continue
                T = int(round(along / SIGNAL_WAVE))
                si, sj = sites[i], sites[j]
                # the green of b at j begins T s after the green of a at i (green start = start[stage] - offset)
                if i in done:
                    sj["offset"] = int((starts(sj)[b["stage"]] - starts(si)[a["stage"]] + si["offset"] - T) % C)
                    done.add(j)
                else:
                    si["offset"] = int((starts(si)[a["stage"]] - starts(sj)[b["stage"]] + sj["offset"] + T) % C)
                    done.add(i)
                grew = True
        stats["signal_sites_coordinated"] += len(g)


def write_signals(sites: list) -> None:
    """public/data/v1/signals.json: the signalised junctions (see signal_sites and src/traffic/signals.ts). Metres in the
    local frame; headings in degrees clockwise from north (an approach's is its direction of travel, a head's the way it
    faces); a stage's number is its green time in seconds."""
    import json
    r2 = lambda v: round(float(v), 2)
    out = [{"id": s["id"], "x": r2(s["x"]), "y": r2(s["y"]), "r": r2(s["r"]), "offset": s["offset"], "stages": s["stages"],
            "ped": s["ped"],
            "approaches": [{"x": r2(a["x"]), "y": r2(a["y"]), "hd": round(a["hd"], 1), "w": r2(a["w"]), "lanes": a["lanes"],
                            "stage": a["stage"], "way": a["way"], "cls": a["cls"]} for a in s["approaches"]],
            "heads": [{"x": r2(h["x"]), "y": r2(h["y"]), "hd": round(h["hd"], 1), "a": h["a"], "mast": h["mast"], "sw": h["sw"]}
                      for h in s["heads"]]} for s in sites]
    dst = CACHE.parent.parent / "public" / "data" / "v1" / "signals.json"
    dst.write_text(json.dumps({"v": 1, "amber": SIGNAL_AMBER, "allRed": SIGNAL_ALL_RED, "sites": out}, separators=(",", ":")))
    print(f"  signals: {len(out)} signalised junctions, {sum(len(s['approaches']) for s in out)} approaches, "
          f"{sum(len(s['heads']) for s in out)} heads -> {dst.name} ({dst.stat().st_size / 1e3:.0f} kB)", file=sys.stderr)


# ------------------------------------------------------------------------------------------- main
def laid_heights(cut: dict, k: int, w: dict, pts: list):
    """For other stages (the lane graph, traffic.py): a stretch of way `k` where this stage lays the road on a structure
    of its own, not a bridge the elevation solver lifted: the deck over an interchange's earthworks (earthworks.py), a
    flyover drawn by hand (drawn.py). `cut` is what cuts.build returned, after earthworks.build. Returns the stretch's
    points (some may be added) and a height for each, None where it lies on the ground; or None for any other way."""
    if k in cut.get("over_of", {}):
        return earthworks.deck_points(w, pts, *cut["over_of"][k])
    if w.get("fly"):
        zs, on = drawn.heights(w["fly"], cuts.SITES[w["fly"]], pts)
        return (list(pts), [float(z) if o else None for z, o in zip(zs, on)]) if any(on) else None
    if w.get("viaduct"):
        zs, on = viaducts.heights(w["viaduct"], pts, cut["ground_at"])
        return (list(pts), [float(z) if o else None for z, o in zip(zs, on)]) if any(on) else None
    lm = viaducts.BARE.get(int(w["id"]))
    if lm is not None and viaducts.LEVEL.get(lm) is not None:
        # (a bare deck at its landmark's ground design's level, as the output loop lays it: inside the design's boundary,
        # where the design raised the ground off the heightmap or the way is the bridge; outside it, as the solver has it)
        lift, bound = viaducts.LEVEL[lm], grounds.boundary(lm)
        if bound is not None:
            on = [bool(shapely.contains_xy(bound, x, y)) and (w["bridge"] or cut["high_at"](x, y) + lift > ELEV_T) for x, y in pts]
            if any(on):
                return list(pts), [cut["ground_at"](x, y) + lift if o else None for (x, y), o in zip(pts, on)]
    if w.get("bpath"):
        # (a bridge drawn in the editor: the lanes on its deck, at its heights; off it, the ground)
        zs, on = bridgepaths.heights(w["bpath"], pts)
        es = [float(z) - cut["ground_at"](x, y) for (x, y), z in zip(pts, zs)]
        up = [bool(o) and e > ELEV_T for o, e in zip(on, es)]
        return (list(pts), [float(z) if u else None for z, u in zip(zs, up)]) if any(up) else None
    return None


def run() -> None:
    t0 = time.time()
    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    with open(STAGE / "buildings.pkl", "rb") as f:
        B = pickle.load(f)["buildings"]
    terr = np.load(STAGE / "terrain.npz")
    cover = terr["cover20"]                     # building coverage, 20 m, north-first
    dom = region_geom(150.0)
    first_dom = box(REGION[0][0] - 150, REGION[0][1] - 150, REGION[0][2] + 150, REGION[0][3] + 150)
    stats = Counter()

    def density_at(x: float, y: float, first: bool) -> float:
        return _density(cover, x, y, first)

    # ---------------------------------------------------------------- ways
    overrides = surface_overrides()
    if overrides:
        print(f"  {len(overrides)} road surfaces set by hand (public/edits/city-edits.json)", file=sys.stderr)
    redits, syn_nodes = road_edits(), {}
    # (the viaducts laid by hand: their routes from OSM's lines, and their wider stretches as stretch edits)
    viaducts.set_lines(osm["roads"])
    for k, rs in road_edits(viaducts.edits()).items():
        redits[k] += rs
    if redits:
        print(f"  {sum(len(v) for v in redits.values())} road stretches changed in the editor (public/edits/city-edits.json)", file=sys.stderr)
    # nodes moved, added and taken out in the editor: before any way is built, so every road on a node follows it
    nedits = node_edits()
    attached = []
    if nedits:
        osm["roads"], osm["points"] = apply_node_edits(osm["roads"], osm["points"], nedits, stats)
        osm["roads"], attached = attach_ends(osm["roads"], nedits, stats)
        print(f"  {len(nedits)} road nodes changed in the editor: {stats['nodes_new']} added, {stats['node_moves_in_ways']} moved "
              f"and {stats['node_dels_in_ways']} taken out where ways have them ({stats['node_way_dels']} out of one road alone; "
              f"{stats['nodes_new_no_way'] + stats['nodes_new_no_after']} "
              f"new ones found no place, {stats['node_dels_kept']} kept where a way would have gone; {stats['nodes_joined']} ends joined "
              f"to another road, {stats['nodes_join_no_node']} whose node was gone); ends placed on another road: "
              f"{stats['ends_attached']} meet it on its line, {stats['ends_attached_node']} at its node", file=sys.stderr)
    ways = []
    for wid, t, cls, whole, oneway, line, ids, edit, ta, tb, cut in way_pieces(osm["roads"], dom, redits, syn_nodes, stats):
        # a way of the first city (as its roads were chosen before the east came): its surface is read from the first
        # city's imagery and building cover alone, so the calls there stay as they were
        first = whole.intersects(first_dom)
        width = way_width(t, cls, oneway)
        try:
            layer = max(-5, min(5, int(t.get("layer", 0))))
        except ValueError:
            layer = 0
        bridge = t.get("bridge") not in (None, "no")
        mid = line.interpolate(0.5, normalized=True)
        surf = (t.get("surface") or "").split(";")[0]
        if wid in overrides:
            surf = overrides[wid]
        if edit and edit.get("surface") in OVERRIDE_TAG:
            surf = OVERRIDE_TAG[edit["surface"]]
        # one way or two as the edit says (in the line's direction: the markings, the lanes each way, the signals'
        # approaches and the traffic follow); the width stays the way's own unless the edit gives one
        ow = edit["oneway"] if edit and isinstance(edit.get("oneway"), bool) else oneway
        ways.append({"id": wid, "cls": cls, "line": line, "ids": ids, "oneway": ow, "width": width,
                     "lanes": lanes_of(t, cls, ow, width), "layer": layer, "bridge": bridge,
                     "lit": t.get("lit") == "yes", "sidewalk": t.get("sidewalk") or t.get("sidewalk:both"),
                     "surface_tag": surf, "maxspeed": t.get("maxspeed"), "name": t.get("name"),
                     "roundabout": t.get("junction") in ("roundabout", "circular"),
                     "service": t.get("service"), "density": density_at(mid.x, mid.y, first), "first": first,
                     # the width is somebody's measurement (a width or a lane count), not a default by class
                     "w_tag": bool(t.get("width") or t.get("lanes")),
                     **({"t0": ta, "t1": tb} if cut else {}),
                     **({"edit": edit, "realigned": bool(edit.get("line"))} if edit else {})})
    stats["ways"] = len(ways)
    fix_lanes(ways, stats)
    for w in ways:
        e = w.get("edit")
        if not e or not (e.get("width") or e.get("lanes")):
            continue
        n0 = w["lanes"]
        if e.get("lanes"):
            w["lanes"] = max(1, min(12, int(e["lanes"])))
        if e.get("width"):
            w["width"] = max(2.0, min(60.0, float(e["width"])))
        elif w["lanes"] != n0:
            w["width"] = w["lanes"] * LANE_W.get(w["cls"], 3.3)
        w["w_tag"] = True
        stats["edit_resized"] += 1
    print(f"  {len(ways)} road ways in {time.time() - t0:.0f} s; lanes: {stats['lanes_checked']} ways raised by the imagery checks, "
          f"{stats['lanes_gap_filled']} short stretches filled, {stats['lanes_by_hand']} set by hand", file=sys.stderr)

    # ---------------------------------------------------------------- surfaces: tags, then the Sentinel-2 classifier
    # with a neighbourhood prior from the surveyed roads nearby
    s2, s2f = S2Sampler(), S2Sampler(STAGE / "s2_part0.npz")
    Xtr, ytr, Ptr, Ltr, Xun, un_idx = [], [], [], [], [], []
    Ftr = []                    # each training pair's way is one of the first city's
    for k, w in enumerate(ways):
        st = w["surface_tag"]
        if st in PAVED or st in UNPAVED:
            w["mat"] = paved_mat(st, w["cls"], w["id"]) if st in PAVED else SURFACE_MAT.get(st, M_LATERITE)
            w["surf_src"] = "override" if w["id"] in overrides else "tag"
            if w["cls"] in (4, 9, 10, 11, 12, 13, 14):
                f = features(s2f if w["first"] else s2, w["line"], w["width"], w["density"], w["cls"])
                if f is not None:
                    mid = w["line"].interpolate(0.5, normalized=True)
                    Xtr.append(f); ytr.append(1.0 if st in PAVED else 0.0); Ptr.append((mid.x, mid.y)); Ltr.append(w["line"].length)
                    Ftr.append(w["first"])
        elif w["cls"] in MAJOR or w["cls"] in (0, 20):
            w["mat"], w["surf_src"] = asphalt_for(w["cls"], w["id"]), "class"
        elif w["cls"] in PATHS:
            w["mat"], w["surf_src"] = (M_PAVERS if w["density"] > 0.25 else M_LATERITE), "class"
        else:
            f = features(s2f if w["first"] else s2, w["line"], w["width"], w["density"], w["cls"])
            if f is None:
                w["mat"], w["surf_src"] = asphalt_for(w["cls"], w["id"]) if w["cls"] in (4, 9) else M_LATERITE, "class"
            else:
                Xun.append(f); un_idx.append(k)
    Xtr, ytr, Ptr, Ltr = np.array(Xtr), np.array(ytr), np.array(Ptr), np.array(Ltr)
    # the classifier and its thresholds come from the first city's tagged roads alone, as before the east came (15 Oct
    # 2026), so the east's tags do not move a call in the first city; the neighbourhood prior of an untagged road reads
    # every tagged road near it
    fst = np.array(Ftr, bool)
    Xf, yf, Pf, Lf = Xtr[fst], ytr[fst], Ptr[fst], Ltr[fst]
    mu, sd = Xf.mean(axis=0), Xf.std(axis=0) + 1e-9
    Z = (Xf - mu) / sd
    # 5-fold cross-validation: out-of-fold probabilities, shifted by each road's leave-one-out neighbourhood prior, pick
    # the threshold with the best balanced accuracy (the tagged roads are 3:1 paved, the untagged ones lean the other
    # way, so 0.5 under-calls laterite)
    rng = np.random.default_rng(7)
    folds = rng.integers(0, 5, len(Z))
    oof = np.zeros(len(Z))
    for f in range(5):
        tr, te = folds != f, folds == f
        oof[te] = predict(fit_logistic(Z[tr], yf[tr]), Z[te])
    yt = yf >= 0.5
    pi0 = float(yt.mean())

    def balanced(pred):
        return (pred & yt).sum() / yt.sum() + (~pred & ~yt).sum() / (~yt).sum()

    thr0 = float(max(np.linspace(0.3, 0.8, 51), key=lambda th: balanced(oof >= th)))
    loo, loo_w = neighbourhood_prior(Pf, yf, Lf, Pf, skip_self=True)
    post = 1 / (1 + np.exp(-(_logit(oof) + _logit(loo) - _logit(pi0))))
    thr = float(max(np.linspace(0.3, 0.9, 61), key=lambda th: balanced(post >= th)))
    pp, pp0 = post >= evidence_threshold(thr, loo_w), oof >= thr0
    cv = {"pairs": int(len(Z)), "paved": int(yt.sum()), "unpaved": int((~yt).sum()), "threshold": round(thr, 3),
          "accuracy": round(float((pp == yt).mean()), 3), "paved_recall": round(float((pp & yt).sum() / yt.sum()), 3),
          "unpaved_recall": round(float((~pp & ~yt).sum() / (~yt).sum()), 3),
          "prior": {"sigma_m": PRIOR_SIGMA, "pseudo_roads": PRIOR_ALPHA, "evidence_half": EVIDENCE_HALF},
          "without_prior": {"threshold": round(thr0, 3), "accuracy": round(float((pp0 == yt).mean()), 3),
                            "paved_recall": round(float((pp0 & yt).sum() / yt.sum()), 3),
                            "unpaved_recall": round(float((~pp0 & ~yt).sum() / (~yt).sum()), 3)}}
    wts = fit_logistic(Z, yf)
    if Xun:
        pr = predict(wts, (np.array(Xun) - mu) / sd)
        mids = np.array([[m.x, m.y] for m in (ways[k]["line"].interpolate(0.5, normalized=True) for k in un_idx)])
        prior, pw = neighbourhood_prior(Ptr, ytr, Ltr, mids, skip_self=False, pi0=pi0)
        pq = 1 / (1 + np.exp(-(_logit(pr) + _logit(prior) - _logit(pi0))))
        cut = evidence_threshold(thr, pw)
        for k, p, p_s2, pri, c in zip(un_idx, pq, pr, prior, cut):
            ways[k]["mat"] = asphalt_for(ways[k]["cls"], ways[k]["id"]) if p >= c else M_LATERITE
            ways[k]["surf_src"] = "classifier"
            ways[k]["p_paved"] = float(p)
            ways[k]["p_s2"], ways[k]["prior"] = float(p_s2), float(pri)
        cv["untagged"] = {"ways": len(un_idx), "paved": int((pq >= cut).sum()), "paved_without_prior": int((pr >= thr0).sum())}
    src_counts = Counter(w["surf_src"] for w in ways)
    mat_counts = Counter(w["mat"] for w in ways)
    print(f"  surface classifier: {cv}; sources {dict(src_counts)}; materials {dict(mat_counts)}", file=sys.stderr)
    write_way_index(ways)

    # ---------------------------------------------------------------- minor roads between buildings
    # (clearance.py: a default width is a guess, the buildings either side are there)
    bpolys0 = np.asarray([b["poly"] for b in B], dtype=object)
    clearance.fit_ways(ways, bpolys0, shapely.STRtree(bpolys0), stats)
    print(f"  {stats['ways_fitted']} minor roads narrowed to the buildings beside them ({stats['fitted_m'] / 1000:.0f} km, "
          f"{stats['ways_fitted_to_floor']} to their least width) ({time.time() - t0:.0f} s)", file=sys.stderr)

    # ---------------------------------------------------------------- dual carriageways (medians)
    oneway_major = [k for k, w in enumerate(ways) if w["oneway"] and w["cls"] in MAJOR and not w["roundabout"] and w["line"].length > 40
                    and not w.get("realigned")]
    tree = shapely.STRtree([ways[k]["line"] for k in oneway_major])
    for a_i, k in enumerate(oneway_major):
        w = ways[k]
        line = w["line"]
        mid = line.interpolate(0.5, normalized=True)
        d0 = line.interpolate(max(0, line.project(mid) - 2)); d1 = line.interpolate(min(line.length, line.project(mid) + 2))
        tx, ty = d1.x - d0.x, d1.y - d0.y
        n = math.hypot(tx, ty) or 1
        tx, ty = tx / n, ty / n
        best = None
        for j in tree.query(mid.buffer(w["width"] / 2 + 30)):
            k2 = oneway_major[j]
            if k2 == k:
                continue
            o = ways[k2]["line"]
            p = o.interpolate(o.project(mid))
            d = mid.distance(p)
            if d < 4 or d > w["width"] / 2 + ways[k2]["width"] / 2 + 25:
                continue
            q0 = o.interpolate(max(0, o.project(p) - 2)); q1 = o.interpolate(min(o.length, o.project(p) + 2))
            ox, oy = q1.x - q0.x, q1.y - q0.y
            on = math.hypot(ox, oy) or 1
            if (tx * ox + ty * oy) / on > -0.8:      # partner must run the opposite way
                continue
            side = 1 if (tx * (p.y - mid.y) - ty * (p.x - mid.x)) > 0 else -1   # +1 = partner on the left
            if best is None or d < best[0]:
                best = (d, k2, side)
        if best:
            w["median_side"] = best[2]
            w["partner"] = best[1]
            w["median_gap"] = best[0] - w["width"] / 2 - ways[best[1]]["width"] / 2
    # Dual carriageways are mapped as two lines, often closer together than the road is wide, and a carriageway that
    # grew (a lane found on imagery, a shoulder) was mapped for a narrower road, between a median on one side and often
    # a frontage road or a paved separator on the other. Each carriageway of a pair is placed by the room it has:
    # what it grew by goes outwards (the median stays as mapped); the pair keeps at least MEDIAN_MIN between them, each
    # moving outwards for its half; it keeps a metre from a road beside it while it can; what does not fit comes off the
    # lane width (down to LANE_MIN); and if that is still not enough the median wins and the strip between the
    # carriageway and the road beside it goes (two carriageways with no median read as one road, and opposing traffic
    # must not share a surface). The line moves vertex for vertex (shift_line).
    MEDIAN_MIN, LANE_MIN = 1.2, 2.9
    pairs = [k for k, w in enumerate(ways) if "partner" in w]
    plan, tight, opened, merged = {}, 0, 0, 0
    stats["medians_closed_as_mapped"] = sum(1 for w in ways if "partner" in w and w["median_gap"] + (w.get("grown", 0.0) + ways[w["partner"]].get("grown", 0.0)) / 2 < 0.3)
    if pairs:
        drive = [k for k, w in enumerate(ways) if w["cls"] not in PATHS and w["cls"] != 14]
        dtree = shapely.STRtree([ways[k]["line"] for k in drive])
        for k in pairs:
            w = ways[k]
            g = w.get("grown", 0.0)
            old = w["width"] - g
            line = w["line"]
            s0 = line.length / 2
            mid = line.interpolate(s0)
            a = line.interpolate(max(0.0, s0 - 2)); b = line.interpolate(min(line.length, s0 + 2))
            tx, ty = b.x - a.x, b.y - a.y
            n = math.hypot(tx, ty) or 1.0
            ox, oy = ty / n * w["median_side"], -tx / n * w["median_side"]        # outwards: away from the partner
            p = ways[w["partner"]]
            gap0 = mid.distance(p["line"]) - old / 2 - (p["width"] - p.get("grown", 0.0)) / 2       # the median as mapped
            need = g / 2 - (gap0 / 2 - MEDIAN_MIN / 2)            # outward move that leaves this side's half of the median
            want = max(g / 2, need)
            if want < 0.02:
                continue
            probe = LineString([(mid.x + ox * (old / 2 + 0.5), mid.y + oy * (old / 2 + 0.5)), (mid.x + ox * (old / 2 + 16), mid.y + oy * (old / 2 + 16))])
            room = 99.0
            for j in dtree.query(probe, predicate="intersects"):
                k2 = drive[j]
                if k2 == k or k2 == w["partner"]:
                    continue
                o = ways[k2]
                room = min(room, o["line"].distance(mid) - old / 2 - (o["width"] - o.get("grown", 0.0)) / 2)
            out = want if room > 90 else min(want, room - 1.0 - g / 2)
            give = 0.0
            # (a width set in the editor is kept: Kobina, 18 Nov 2026, the Alajo bridge's south-bound deck had lost
            # 1.8 m here to the road beside it, narrower than the deck before and after it; the edit's width is his)
            held = bool((w.get("edit") or {}).get("width"))
            if out < need:
                give = 0.0 if held else min(need - out, max(0.0, w["width"] - w.get("sh", 0.0) - w["lanes"] * LANE_MIN))
                out += give / 2
                need -= give / 2
                tight += 1
                if out < need - 0.01:
                    out = need                     # the median wins
                    merged += 1
            if need > g / 2 + 0.02:
                opened += 1
            plan[k] = (out, give)
        for k, (out, give) in plan.items():
            w = ways[k]
            w["width"] -= give
            if abs(out) > 0.02:
                w["line"] = shift_line(w["line"], -w["median_side"] * out)
                w["shifted"] = True
    # the hand-laid sites (cuts.py): the through road's carriageways and the service roads beside a cutting
    cuts.place(ways)
    # the viaducts laid by hand (viaducts.py): their heights, widths and asphalt are theirs
    stats["viaduct_pieces"] = viaducts.mark(ways, asphalt_for)
    earthworks.place(ways)

    def measure():
        for w in ways:
            if "partner" in w:
                mid = w["line"].interpolate(0.5, normalized=True)
                w["median_gap"] = mid.distance(ways[w["partner"]]["line"]) - w["width"] / 2 - ways[w["partner"]]["width"] / 2
    measure()
    # the gap is measured at each way's own middle and partners are not always each other's: close what is left (not a
    # viaduct's ways, laid by hand just before: moved after the design, the Flowerpot's ramps landed 2.2 m off the lines
    # its model is built along, earth showing between them; interchanges session, 10 Nov 2026)
    for _ in range(4):
        short = [w for w in ways if "partner" in w and not w.get("viaduct") and w["median_gap"] < MEDIAN_MIN - 0.05]
        if not short:
            break
        for w in short:
            w["line"] = shift_line(w["line"], -w["median_side"] * min(3.0, (MEDIAN_MIN - w["median_gap"]) / 2 + 0.02))
            w["shifted"] = True
        measure()
    stats["welded_nodes"] = weld_near_bridges(ways)
    if WELD_JUNCTIONS:
        stats["junctions_welded"] = weld_junctions(ways, stats)
    # the nodes moved and added in the editor where the editor put them, every road at a moved junction meeting there
    stats["nodes_pinned"] = pin_edited_nodes(ways, nedits, stats, skip={a[1] for a in attached if a[0] == 0}) if nedits else 0
    if nedits:
        print(f"  {stats['nodes_pinned']} vertices of {stats['nodes_pinned_ways']} ways put back where the editor put their nodes "
              f"({stats['nodes_pin_kept']} pieces left as they were)", file=sys.stderr)
    if SLIP_BESIDE:
        slips_beside(ways, {int(e["id"]) for e in nedits} if nedits else set(), stats)
        print(f"  slip roads: {stats['slips_beside']} laid beside their carriageway ({stats['slips_beside_m']} m), "
              f"{stats['slips_already_beside']} already beside, {stats['slips_never_clear']} never clear of it, "
              f"{stats['slips_edited_kept']} with nodes moved in the editor kept", file=sys.stderr)
    stats["carriageways_placed"] = len(plan)
    stats["separators_given_up"] = merged
    stats["carriageways_tight"] = tight
    stats["medians_opened"] = opened
    stats["medians_closed"] = sum(1 for w in ways if "partner" in w and w["median_gap"] < 0.3)
    if os.environ.get("MEDIANS_DEBUG"):
        for k, w in enumerate(ways):
            if "partner" in w and w["median_gap"] < 0.3:
                p = ways[w["partner"]]
                ends = min(Point(w["line"].coords[0]).distance(p["line"]), Point(w["line"].coords[-1]).distance(p["line"]))
                print(f"    closed: {w['name']} way {w['id']} cls {w['cls']} len {w['line'].length:.0f} gap {w['median_gap']:.1f} width {w['width']:.1f} "
                      f"lanes {w['lanes']} plan {plan.get(k)} partner {p['name']} {p['id']} w {p['width']:.1f} end-to-partner {ends:.1f}", file=sys.stderr)
    stats["dual_carriageways"] = sum(1 for w in ways if "median_side" in w)

    # ---------------------------------------------------------------- street cross-sections
    for w in ways:
        cls, mat, dens, key = w["cls"], w["mat"], w["density"], w["id"]
        paved = mat in KERBED
        prof = {s: {"kerb": 0, "sidewalk": 0.0, "drain": D_NONE, "drain_w": 0.0, "shoulder": 0.0} for s in (-1, 1)}
        sw_tag = (w["sidewalk"] or "").lower()
        for side in (-1, 1):
            p = prof[side]
            r = rnd(key, 11 + side)
            median = w.get("median_side") == side
            if w["bridge"] or cls in PATHS:
                continue
            if median:
                p["kerb"] = 1 if paved else 0
                continue
            if cls in (0, 5) or (cls in (1, 6) and dens < 0.04):
                p["shoulder"] = 1.5 if cls in (0, 1) else 0.8
                continue
            if paved and cls in MAJOR:
                p["kerb"] = 2 if (w["lit"] and r < 0.25) else 1
                want_sw = sw_tag in ("both", "yes", "left" if side == 1 else "right") or (sw_tag == "" and dens > 0.06 and r < 0.85)
                if sw_tag in ("no", "none", "separate"):
                    want_sw = False
                p["sidewalk"] = (2.6 if dens > 0.18 else 1.8) if want_sw else 0.0
                if dens > 0.05:
                    p["drain"], p["drain_w"] = (D_SLAB, 0.9) if r < 0.7 else (D_OPEN, 0.8)
            elif paved and cls in (4, 9):
                p["kerb"] = 1 if r < 0.7 else 0
                if dens > 0.12 and rnd(key, 21 + side) < 0.55:
                    p["sidewalk"] = 1.5
                if dens > 0.05:
                    p["drain"], p["drain_w"] = (D_SLAB, 0.7) if rnd(key, 31 + side) < 0.6 else (D_OPEN, 0.7)
                else:
                    p["shoulder"] = 0.6
            elif paved and cls in (10, 11, 12):
                p["kerb"] = 1 if (dens > 0.22 and r < 0.4) else 0
                if dens > 0.25 and rnd(key, 21 + side) < 0.12:
                    p["sidewalk"] = 1.2
                if dens > 0.10:
                    rr = rnd(key, 31 + side)
                    p["drain"], p["drain_w"] = (D_SLAB, 0.6) if rr < 0.45 else (D_OPEN, 0.6) if rr < 0.85 else (D_NONE, 0.0)
                if not p["kerb"]:
                    p["shoulder"] = 0.4
            elif not paved and cls in (4, 9, 10, 11, 12):
                if dens > 0.12:
                    rr = rnd(key, 31 + side)
                    p["drain"], p["drain_w"] = (D_OPEN, 0.6) if rr < 0.35 else (D_DITCH, 0.8) if rr < 0.6 else (D_NONE, 0.0)
            elif cls == 13 and dens > 0.2 and rnd(key, 31 + side) < 0.15:
                p["drain"], p["drain_w"] = D_OPEN, 0.5
        w["profile"] = prof
    cuts.profiles(ways)
    earthworks.profiles(ways)
    if redits:
        n_sides = side_edits(ways)                   # (the editor's word is the last)
        if n_sides:
            stats["edit_sides"] = n_sides
    stats["sidewalk_sides"] = sum(1 for w in ways for s in (-1, 1) if w["profile"][s]["sidewalk"] > 0)
    stats["drain_sides"] = sum(1 for w in ways for s in (-1, 1) if w["profile"][s]["drain"] != D_NONE)
    stats["kerb_sides"] = sum(1 for w in ways for s in (-1, 1) if w["profile"][s]["kerb"])
    print(f"  cross-sections: {stats['dual_carriageways']} dual carriageways, {stats['kerb_sides']} kerbed sides, "
          f"{stats['sidewalk_sides']} sidewalks, {stats['drain_sides']} drains ({time.time() - t0:.0f} s)", file=sys.stderr)

    # ---------------------------------------------------------------- junctions (node degree)
    node_ways = defaultdict(list)
    for k, w in enumerate(ways):
        ids = w["ids"]
        for n_i in (0, len(ids) - 1):
            node_ways[int(ids[n_i])].append(k)
        for n in ids[1:-1]:
            node_ways[int(n)].append(k)
    node_xy = {}
    for k, w in enumerate(ways):
        for n, c in zip(w["ids"], w["line"].coords):
            node_xy[int(n)] = c
    junctions = []
    for n, ks in node_ways.items():
        ks = sorted(set(ks))
        if len(ks) >= 3 or (len(ks) == 2 and ways[ks[0]]["cls"] != ways[ks[1]]["cls"]):
            g = [k for k in ks if not ways[k]["bridge"]]
            if not g:
                continue
            r = max(ways[k]["width"] for k in g) / 2 + 2.5
            junctions.append((n, node_xy[n], r, g))
    jcircles = [Point(c).buffer(r, quad_segs=6) for _, c, r, _ in junctions]
    jtree = shapely.STRtree(jcircles) if jcircles else None
    stats["junctions"] = len(junctions)

    # ---------------------------------------------------------------- elevated roads: a height above ground per node
    # Bridge decks need their clearance where they cross a road, a railway or water; from there the profile falls away
    # along every connected road at a design grade, so approach embankments and ramps come out as continuous slopes
    # (OSM maps most of them as ordinary roads next to a short bridge span). Roads passing under a bridge stay on the
    # ground. Ways near bridges are densified so the ramps end where the grade says, not at the next OSM node.
    terr_dtm = terr["dtm"]
    # the ground as the game draws it (bicubic, coast model): decks, their ends and the lanes on them are set on it
    ground_h = drape.Ground(terr)
    # ... and with the land beside the storm drains put back (stormdrains.py): the bridges over them are laid on that
    drain_patches = stormdrains.all_patches(np.asarray(terr["dtm"], np.float64), osm)
    ground_s = stormdrains.Lifted(ground_h, drain_patches)

    water_areas = [(key, t, g) for key, t, g in osm["areas"] if t.get("natural") == "water" or t.get("waterway") == "riverbank"]
    water_u = shapely.union_all([g for _, _, g in water_areas])
    shapely.prepare(water_u)
    levels = {b["osm"]: float(b["level"]) for b in json.loads(str(terr["water"])) if b.get("level") is not None} if "water" in terr.files else {}
    waters = [(g, t.get("water") or ("river" if t.get("waterway") == "riverbank" else "water"),
               levels[key] - 0.3 if key in levels else None) for key, t, g in water_areas]
    ww = [(LineString(xy), t.get("waterway") or "") for kind, wid, t, xy, ids in osm["lines"] if kind == "waterway"]
    ww_tree = shapely.STRtree([l for l, _ in ww]) if ww else None
    rail_lines = [LineString(xy) for kind, wid, t, xy, ids in osm["lines"]
                  if kind == "railway" and t.get("railway") in ("rail", "light_rail", "narrow_gauge") and t.get("tunnel") in (None, "no")]
    rl_tree = shapely.STRtree(rail_lines) if rail_lines else None
    elev, rings, cut_cross, ring_z = solve_elevations(ways, water_u, ww_tree, rail_lines, rl_tree, stats, ground=ground_s,
                                                      ww_kinds=[k for _, k in ww], waters=waters)
    # the roads the bridges drawn in the editor carry (bridgepaths.py: world.json `bridges`): their heights over the deck
    bridgepaths.mark(ways, stats)
    # cuttings: the roads those roundabouts bridge are dug out by a grading of the terrain; their slip roads get heights
    # of their own between the two levels
    cut = cuts.build(ways, rings, cut_cross, ring_z, np.asarray(terr_dtm, np.float64))
    earthworks.build(ways, cut, np.asarray(terr_dtm, np.float64))     # (adds its patches and site files to the cuttings')
    cut["patches"] += drain_patches                                  # (the ground beside the storm drains, as it was)
    # the grounds the landmarks grade by hand (grounds.py: blender/sites/<id>-ground.json), each first in the patches
    stats["grounds"] = len(grounds.build(cut, np.asarray(terr_dtm, np.float64)))
    cuts.write(cut["patches"], Path(os.environ.get("GRADE_OUT") or CACHE.parent.parent / "public" / "data" / "v1" / "grade.bin"))
    cuts.write_sites(cut["sites"])
    stats["cuttings"] = len(cut["patches"])
    ring_z = {**ring_z, **cut["ring_z"]}
    if cut["areas"]:
        btree0 = shapely.STRtree([b["poly"] for b in B])
        hit = {int(i) for a in cut["areas"] for i in btree0.query(a, predicate="intersects")}
        print(f"  cuttings: {sum(a.area for a in cut['areas']) / 1e4:.1f} ha dug, {len(hit)} building footprints on that ground", file=sys.stderr)
    print(f"  elevated roads: {stats['bridge_ways']} bridge ways, {stats['elevated_nodes']} nodes above ground, "
          f"{stats['pinned_nodes']} pinned under bridges, {stats['roundabouts_lifted']} roundabouts lifted whole "
          f"({time.time() - t0:.0f} s)", file=sys.stderr)

    ground, bridges, deck_polys = [], [], []
    for k, w in enumerate(ways):
        w["_k"] = k                                      # (its ground pieces keep it: join_roads; taken off after)
    ring_of = {k: r for r, ring in enumerate(rings) for k in ring if r in ring_z}
    for k, w in enumerate(ways):
        cs, ids = w["dcoords"], w["dids"]
        if k in ring_of:
            # the ring of a cutting lies on the ground as it was like any road; where it crosses the cutting its surface
            # is a deck polygon at that level (the bridge under it is modelled)
            parts, deck = cut["split"](k)
            for part in parts:
                pc = list(part.coords)
                gw = dict(w)
                gw["line"] = part
                gw["ids"] = [ids[0] if pc[0] == tuple(cs[0]) else -1, ids[-1] if pc[-1] == tuple(cs[-1]) else -1]
                gw["clip"] = cut["trench_of"][k]
                ground.append(gw)
            if deck is not None:
                deck_polys += [(q, w["mat"]) for q in getattr(deck, "geoms", [deck]) if q.geom_type == "Polygon" and q.area > 0.5]
            continue
        if k in cut["over_of"]:
            # a road on a bridge over an interchange's earthworks (earthworks.py): on the ground either side, a bare
            # deck across at its own level
            parts, decks = earthworks.split_over(w, cs, *cut["over_of"][k])
            rib = shapely.union_all([d.buffer(w["width"] / 2 + 0.02, cap_style="flat") for d, _z in decks]) if decks else None
            for part in parts:
                gw = dict(w)
                gw["line"] = part
                gw["ids"] = [-1, -1]
                if rib is not None:
                    gw["clip"] = rib
                ground.append(gw)
            for d, z in decks:
                bridges.append({"id": w["id"], "line": d, "z": z, "e": np.array([zz - ground_h(x, y) for (x, y), zz in zip(d.coords, z)]),
                                "width": w["width"], "mat": w["mat"], "cls": w["cls"], "kind": 2, "lanes": w["lanes"], "oneway": w["oneway"]})
            continue
        if w.get("fly"):
            # a flyover drawn by hand: its heights are given; on the ground out to the noses of its ramps, from there a
            # bare deck (the road surface and its markings: what carries it is modelled)
            zs, on = drawn.heights(w["fly"], cuts.SITES[w["fly"]], cs)
            es = [float(z) - cut["ground_at"](x, y) if up_ else 0.0 for (x, y), z, up_ in zip(cs, zs, on)]
            for part, pids, pes in split_by_elevation(cs, ids, es, bridge=False):
                if pes is None:
                    gw = dict(w)
                    gw["line"] = LineString(part)
                    gw["ids"] = [pids[0], pids[-1]]
                    ground.append(gw)
                else:
                    bridges.append({"id": w["id"], "line": LineString(part), "e": np.array(pes),
                                    "z": np.array([cut["ground_at"](x, y) + e for (x, y), e in zip(part, pes)]),
                                    "width": w["width"], "mat": w["mat"], "cls": w["cls"], "kind": 2,
                                    "lanes": w["lanes"], "oneway": w["oneway"]})
            continue
        if w.get("bpath"):
            # a road a bridge drawn in the editor carries (bridgepaths.py): the deck's heights over the bridge, a deck
            # record there (on fill or open, as the bridge says; the game builds the bridge itself over it), the ground
            # either side
            zs, on = bridgepaths.heights(w["bpath"], cs)
            es = [float(z) - cut["ground_at"](x, y) if up_ else 0.0 for (x, y), z, up_ in zip(cs, zs, on)]
            for part, pids, pes in split_by_elevation(cs, ids, es, bridge=False):
                if pes is None:
                    gw = dict(w)
                    gw["line"] = LineString(part)
                    gw["ids"] = [pids[0], pids[-1]]
                    ground.append(gw)
                    continue
                z = np.array([cut["ground_at"](x, y) + e for (x, y), e in zip(part, pes)])
                kinds = np.where(bridgepaths.fill_of(w["bpath"], part, pes), 1, 0)
                brk = [0] + [i for i in range(1, len(part)) if kinds[i] != kinds[i - 1]] + [len(part)]
                for c0, c1 in zip(brk[:-1], brk[1:]):
                    lo = max(0, c0 - 1)
                    if c1 - lo < 2:
                        continue
                    bridges.append({"id": w["id"], "line": LineString(part[lo:c1]), "e": np.array(pes[lo:c1]), "z": z[lo:c1],
                                    "width": w["width"], "mat": w["mat"], "cls": w["cls"], "kind": int(kinds[c0]),
                                    "lanes": w["lanes"], "oneway": w["oneway"], "bpath": w["bpath"]})
            continue
        if w.get("viaduct"):
            # a viaduct laid by hand (viaducts.py): its heights are given; where it is up, a bare deck (the road surface
            # and its markings: what carries it is the landmark's model)
            zs, on = viaducts.heights(w["viaduct"], cs, cut["ground_at"])
            es = [float(z) - cut["ground_at"](x, y) if up_ else 0.0 for (x, y), z, up_ in zip(cs, zs, on)]
            for part, pids, pes in split_by_elevation(cs, ids, es, bridge=False):
                if pes is None:
                    gw = dict(w)
                    gw["line"] = LineString(part)
                    gw["ids"] = [pids[0], pids[-1]]
                    ground.append(gw)
                else:
                    bridges.append({"id": w["id"], "line": LineString(part), "e": np.array(pes),
                                    "z": np.array([cut["ground_at"](x, y) + e for (x, y), e in zip(part, pes)]),
                                    "width": w["width"], "mat": w["mat"], "cls": w["cls"], "kind": 2,
                                    "lanes": w["lanes"], "oneway": w["oneway"], "viaduct": w["viaduct"]})
            continue
        es = [elev.get(int(n), 0.0) for n in ids]
        for part, pids, pes in split_by_elevation(cs, ids, es, bridge=w["bridge"]):
            if pes is None:                              # on the ground
                if w["bridge"]:
                    continue
                gw = dict(w)
                gw["line"] = LineString(part)
                gw["ids"] = [pids[0], pids[-1]]
                ground.append(gw)
            else:
                z = np.array([ground_s(x, y) + e for (x, y), e in zip(part, pes)])      # (heights over the solver's ground)
                kinds = np.full(len(part), 0 if w["bridge"] else 1)
                if w["bridge"] and not w.get("held") and w["cls"] not in PATHS and len(part) == len(w["ds"]):
                    # a span where it crosses something or stands SPAN_E up; from each end until then, a walled ramp
                    sv = np.asarray(w["ds"])
                    span = np.asarray(pes) >= SPAN_E
                    for sc, r in w.get("span_at", []):
                        span |= np.abs(sv - sc) <= r
                    if span.any():
                        i0, i1 = int(np.argmax(span)), len(span) - 1 - int(np.argmax(span[::-1]))
                        kinds[:i0] = 1
                        kinds[i1 + 1:] = 1
                        stats["bridge_ends_walled"] += int(i0 > 0) + int(i1 < len(span) - 1)
                    else:
                        kinds[:] = 1
                # one record a run of one kind, each from the last vertex of the run before (they share it)
                brk = [0] + [i for i in range(1, len(part)) if kinds[i] != kinds[i - 1]] + [len(part)]
                for c0, c1 in zip(brk[:-1], brk[1:]):
                    lo = max(0, c0 - 1)
                    if c1 - lo < 2:
                        continue
                    bridges.append({"id": w["id"], "line": LineString(part[lo:c1]), "e": np.array(pes[lo:c1]), "z": z[lo:c1],
                                    "width": w["width"], "mat": w["mat"], "cls": w["cls"], "kind": int(kinds[c0]),
                                    "lanes": w["lanes"], "oneway": w["oneway"]})
    # spans a landmark's model carries (viaducts.BARE): the road surface only; where the landmark's ground design sets the
    # road's level (viaducts.LEVEL), at that level (laid_heights gives the street cars the same)
    for b in bridges:
        if b["id"] in viaducts.BARE and b["kind"] in (0, 1):
            b["kind"] = 2
            lift = viaducts.LEVEL.get(viaducts.BARE[b["id"]])
            if lift is not None:
                b["z"] = np.array([cut["ground_at"](x, y) + lift for x, y in b["line"].coords])
    # the bare decks' pieces meet (EXPANSION_JOINTS: the joints across them are flagged after the parapets)
    deck_joins = close_deck_gaps(bridges, stats) if EXPANSION_JOINTS else []
    # parapets go by the height above the ground as graded (a ring over a cutting needs them; the kits want `e` above
    # the natural ground, so it is put back after)
    e_nat = [b["e"] for b in bridges]
    for b in bridges:
        b["e"] = np.array([zz - ground_h(x, y) - cut["grade_at"](x, y) for (x, y), zz in zip(b["line"].coords, b["z"])])
    parapet_flags(bridges)
    for b, e in zip(bridges, e_nat):
        b["e"] = e
    if EXPANSION_JOINTS:
        deck_joints(bridges, deck_joins, stats)
    stats["elevated_parts"] = len(bridges)
    viaducts.write_sites(cut["ground_at"], ways)
    # railway bridges laid by hand (railbridges.py): the track up on its bridge and banks, as bridge records of their own
    # (kinds 3 and 4), and the stretches where it is up, which the railway on the ground leaves out
    rail_up, rail_lifted = railbridges.build(osm["lines"], ways, cut["ground_at"], PATHS, stats)

    # ---------------------------------------------------------------- sources for the per-chunk overlays
    t_ = time.time()
    join_roads(ways, ground, node_ways, node_xy, stats)
    print(f"  road joins: {stats['dead_ends']} dead ends and {stats['road_ends_at_decks']} ends at decks cut square, {stats['road_ends_mitred']} "
          f"ends mitred, {stats['tapers']} tapers, {stats['side_road_ends_trimmed']} side roads trimmed at the far side, "
          f"{stats['surfaces_stop_at_owner']} surfaces stop at the road through ({time.time() - t_:.0f} s)", file=sys.stderr)
    # ---- footprints on carriageways go or are cut back (clearance.py -> clear.pkl, which pack.py applies); from here
    # on the buildings are the ones left. Footpaths give way to them (a footway through a market hall is indoors).
    def strong(w: dict) -> bool:
        return w["cls"] in MAJOR or w["cls"] in (4, 9, 20) or bool(w.get("w_tag"))
    # (a railway's span is a deck too; nothing stands on its banks)
    # (and nothing over the storm drains laid by hand: stormdrains.py)
    act = clearance.clear(B, ground, bridges + [r for r in rail_up if r["kind"] == 3], PATHS, strong, stats,
                          banks=[railbridges.footprint(r) for r in rail_up if r["kind"] == 4 and float(np.max(r["e"])) > 0.5]
                          + stormdrains.lying(osm, [w["poly"] for w in ground]))
    n_b0 = len(B)
    B = [b if act.get(clearance.uid(b)) is None else {**b, "poly": act[clearance.uid(b)]} for b in B if act.get(clearance.uid(b)) is not False]
    bpolys = [b["poly"] for b in B]
    btree_c = shapely.STRtree(bpolys)
    print(f"  buildings on carriageways: {stats['clear_dropped']} dropped ({stats['buildings_under_decks']} of them under decks), "
          f"{stats['clear_cut']} cut back, of {n_b0}; left alone: {stats['clear_roofs_left']} roofs, "
          f"{stats['clear_protected_in'] + stats['clear_protected_on']} authored; {stats['clear_roads_cut']} minor roads stop at "
          f"{stats['clear_road_gives_way_osm'] + stats['clear_road_gives_way_ob']} big buildings ({time.time() - t0:.0f} s)", file=sys.stderr)
    for w in ground:
        if w["cls"] in PATHS and not w["poly"].is_empty:
            hit = btree_c.query(w["poly"], predicate="intersects")
            if len(hit):
                w["poly"] = shapely.make_valid(w["poly"].difference(shapely.union_all([bpolys[i] for i in hit]).buffer(0.1, quad_segs=2)))
                stats["paths_cut_at_buildings"] += 1

    # ---- pedestrian crossings (OSM crossing nodes on paved roads): where each is, across which road. A zebra needs
    # somewhere to stand at both ends: a landing, paved, level with the road (the kerb is dropped across it, a
    # sidewalk or a median island is cut through for it, a roadside drain is covered).
    xings = []       # (x, y, across x, across y, half width, way)
    crossing_pts = [(x, y) for nid, t, x, y in osm["points"] if t.get("highway") == "crossing" or t.get("crossing") in ("zebra", "marked", "traffic_signals", "uncontrolled")]
    if crossing_pts:
        road_tree = shapely.STRtree([w["line"] for w in ground])
        for x, y in crossing_pts:
            pt = Point(x, y)
            best = None
            for h in road_tree.query(pt.buffer(6)):
                w = ground[h]
                d = w["line"].distance(pt)
                if d < 6 and w["cls"] not in PATHS and w["mat"] in ASPHALTS + (M_CONCRETE,) and (best is None or d < best[0]):
                    best = (d, w)
            if best:
                w = best[1]
                sd = w["line"].project(pt)
                pc = w["line"].interpolate(sd); q = w["line"].interpolate(min(w["line"].length, sd + 1)); r0 = w["line"].interpolate(max(0, sd - 1))
                tx, ty = q.x - r0.x, q.y - r0.y
                n = math.hypot(tx, ty) or 1
                xings.append((pc.x, pc.y, -ty / n, tx / n, w["width"] / 2, w))
    landings, land_ends = [], []     # (where a landing meets the road: its point on the road's edge, outwards, whether in a
    #                                     median, the median's width)
    for x, y, nx, ny, hw, w in xings:
        for side in (-1, 1):                    # +1 = left of the direction of travel
            med = w.get("median_side") == side and "partner" in w
            depth = min(14.0, max(0.0, w.get("median_gap", 0.0)) + 0.3) if med else LANDING_D
            if depth < 0.6:
                continue
            ox, oy = nx * side, ny * side           # outwards on this side
            a0, a1 = hw - 0.1, hw + depth
            tx, ty = ny, -nx
            landings.append(Polygon([(x + ox * a0 - tx * LANDING_W / 2, y + oy * a0 - ty * LANDING_W / 2), (x + ox * a0 + tx * LANDING_W / 2, y + oy * a0 + ty * LANDING_W / 2),
                                     (x + ox * a1 + tx * LANDING_W / 2, y + oy * a1 + ty * LANDING_W / 2), (x + ox * a1 - tx * LANDING_W / 2, y + oy * a1 - ty * LANDING_W / 2)]))
            land_ends.append((x + ox * hw, y + oy * hw, ox, oy, med, max(0.3, min(14.0, w.get("median_gap", 0.0))) if med else 0.0))
    stats["crossings"] = len(xings)

    # ---- median corridors: the ground between the two centre lines of a dual carriageway, as far as each line has a
    # partner beside it. What is left of them once the carriageways are taken out is the median island (_tiles).
    corridors, corridor_dir = [], []
    for w in ground:
        if "partner" not in w or w["cls"] in PATHS or w.get("median_gap", 99.0) > MEDIAN_MAX or w["line"].length < 4:
            continue
        pw = ways[w["partner"]]
        pl, line = pw["line"], w["line"]
        s0, s1 = pl.project(Point(line.coords[0])), pl.project(Point(line.coords[-1]))
        if abs(s0 - s1) < 2.0:
            continue
        sub = substring(pl, min(s0, s1), max(s0, s1))
        sc = list(sub.coords)
        if s1 > s0:
            sc = sc[::-1]                       # from beside this line's end back to beside its start
        try:
            poly = shapely.make_valid(Polygon(list(line.coords) + sc))
        except ValueError:
            continue
        # no further from either carriageway than a median can be wide (the lines part company at junctions)
        reach = MEDIAN_MAX + 2.0
        poly = poly.intersection(line.buffer(w["width"] / 2 + reach, cap_style="flat", quad_segs=2)).intersection(pl.buffer(pw["width"] / 2 + reach, cap_style="flat", quad_segs=2))
        got = [g for g in getattr(poly, "geoms", [poly]) if g.geom_type == "Polygon" and g.area > 2.0]
        (xa, ya), (xb, yb) = line.coords[0], line.coords[-1]
        corridors += got
        corridor_dir += [((xb - xa) / max(1e-6, math.hypot(xb - xa, yb - ya)), (yb - ya) / max(1e-6, math.hypot(xb - xa, yb - ya)))] * len(got)
    deck_fp = [b["line"].buffer(b["width"] / 2 + 0.3, cap_style="flat") for b in bridges]
    deck_ends = deck_ends_of(bridges)

    by_mat = defaultdict(list)
    for w in ground:
        by_mat[w["mat"]].append(w["poly"])
    n_ground = {m: len(v) for m, v in by_mat.items()}          # (what follows in by_mat is paved areas: gore_fills)
    t_ = time.time()
    islands = traffic_islands(ground)
    box_keep = deck_fp + cut["bands"] + cut["areas"] + cut["clear"] + ([water_u] if water_u is not None else [])
    box_fills, dual_cross = junction_boxes(ground, corridors, corridor_dir, islands, box_keep, stats)
    # (again with those laid: a piece beside one of them is enclosed now)
    more, _x = junction_boxes(ground + [{"cls": 11, "mat": m, "poly": g} for m, g in box_fills], corridors, corridor_dir, islands, box_keep, stats)
    box_fills += more
    for m, g in box_fills:
        by_mat[m].append(g)
    print(f"  {stats['junction_boxes']} median pieces standing in junctions laid as road ({len(box_fills)} with the threads and specks; "
          f"{stats['junction_boxes_left']} left at decks, cuttings or water), {len(dual_cross)} crossings of two dual carriageways ({time.time() - t_:.0f} s)", file=sys.stderr)
    # extra paved areas: parking, pedestrian squares, fuel forecourts, aprons, runways and taxiways (not inside a ground
    # a landmark grades and paves itself: grounds.py)
    landmark_paved = grounds.paved_by_landmarks()
    for key, t, geom in osm["areas"]:
        if not geom.intersects(dom):
            continue
        if landmark_paved is not None and geom.intersects(landmark_paved):
            geom = geom.difference(landmark_paved)
            if geom.is_empty:
                continue
        st = (t.get("surface") or "").split(";")[0]
        if t.get("amenity") == "parking" and t.get("parking") not in ("underground", "multi-storey", "rooftop"):
            by_mat[M_LATERITE if st in UNPAVED else SURFACE_MAT.get(st, M_ASPHALT_WORN)].append(shapely.make_valid(geom))
        elif t.get("highway") == "pedestrian" or t.get("place") == "square":
            by_mat[SURFACE_MAT.get(st, M_CONCRETE)].append(shapely.make_valid(geom))
        elif t.get("amenity") == "fuel" or t.get("aeroway") == "apron":
            by_mat[M_CONCRETE_CLEAN].append(shapely.make_valid(geom))
    for kind, wid, t, xy, ids in osm["lines"]:
        if kind == "aeroway" and t.get("aeroway") in ("runway", "taxiway", "stopway"):
            line = LineString(xy)
            if line.intersects(dom):
                wdt = parse_length(t.get("width")) or (45.0 if t.get("aeroway") == "runway" else 23.0)
                by_mat[M_RUNWAY].append(line.buffer(wdt / 2, cap_style="flat", join_style="mitre"))

    # A road crossing a dual carriageway had its footways and drains laid on through the median, across the ends of its
    # islands (Kobina, 18 Dec 2026: "drains inside intersections (usually at the inner edges of where medians stop or
    # start)"): footways and shoulders stop at a median they cross, and no drain runs in a median or a traffic island
    mid_tree = shapely.STRtree(corridors) if corridors else None
    dry = corridors + islands
    dry_tree = shapely.STRtree(dry) if dry else None

    main_polys = [w["poly"] for w in ground if w["cls"] <= 9 and not w["poly"].is_empty]
    main_tree = shapely.STRtree(main_polys) if main_polys else None

    def off_stubs(c):
        """a drain without its short pieces from one main carriageway to another (across a gap that is no median's)"""
        hs = main_tree.query(c, predicate="intersects") if main_tree is not None else ()
        if len(hs) < 2:
            return c
        u = shapely.union_all([main_polys[h] for h in hs]).buffer(0.1, quad_segs=1)
        rest = c.difference(u)
        parts = [q for q in getattr(rest, "geoms", [rest]) if q.geom_type == "LineString" and not q.is_empty]
        keep = [q for q in parts if q.length > DRAIN_STUB or any(Point(q.coords[k]).distance(u) > 0.05 for k in (0, -1))]
        if len(keep) == len(parts):
            return c
        stats["drain_stubs_out"] += len(parts) - len(keep)
        return shapely.MultiLineString(keep)

    def off_medians(strip, c):
        x = crossing_of(c, corridors, corridor_dir, mid_tree)
        return strip if not x else shapely.make_valid(strip.difference(shapely.union_all(x)))

    sw_strips, drains, shoulders = [], [], []
    kerb_zones, unkerbed, painted = kerb_zones_of(ground)
    for w in ground:
        if w["cls"] in PATHS:
            continue
        hw = w["width"] / 2
        for side in (-1, 1):
            p = w["profile"][side]
            sgn = side          # +1 = left of travel direction
            kerb_w = 0.18 if p["kerb"] else 0.0
            off = hw + kerb_w
            if p["sidewalk"] > 0:
                c = w["line"].offset_curve(sgn * (off + p["sidewalk"] / 2), join_style="round", quad_segs=3)
                if not c.is_empty:
                    sw_strips.append(off_medians(c.buffer(p["sidewalk"] / 2, cap_style="flat", join_style="round", quad_segs=3), c))
                off += p["sidewalk"]
            if p["drain"] != D_NONE:
                c = w["line"].offset_curve(sgn * (off + p["drain_w"] / 2 + 0.05), join_style="round", quad_segs=3)
                hits = dry_tree.query(c, predicate="intersects") if dry_tree is not None else []
                if len(hits):
                    l0 = c.length
                    c = c.difference(shapely.union_all([dry[h] for h in hits]).buffer(0.2, quad_segs=1))
                    stats["drains_out_of_junctions_m"] += round(l0 - c.length)
                c = off_stubs(c)
                if not c.is_empty:
                    drains.append((c, p["drain"], p["drain_w"]))
            if p["shoulder"] > 0:
                c = w["line"].offset_curve(sgn * (hw + p["shoulder"] / 2), join_style="round", quad_segs=3)
                if not c.is_empty:
                    shoulders.append(off_medians(c.buffer(p["shoulder"] / 2, cap_style="flat", quad_segs=2), c))
    # the gores, where nothing else lies (not on a footway, a shoulder, a median or a paved area: an island the editor
    # shaped was cut into, 15 Nov 2026)
    t_ = time.time()
    keep_out = sw_strips + corridors + shoulders + [g for m, v in by_mat.items() for g in v[n_ground.get(m, 0):]]
    gore_paving, gores = gore_fills(ground, deck_fp, keep_out, [], stats) if GORES else ([], [])
    stats["gore_fills_s"] = round(time.time() - t_, 1)
    for m, g in gore_paving:
        by_mat[m].append(g)
    rails_src = []

    def gauge_m(g) -> float:
        """OSM's gauge (millimetres, the first of a dual gauge's "1067;1435") in metres; Cape gauge where absent or odd.
        (It went through parse_length before 10 Dec 2026, which refuses anything over 700 as a length: the 1,435 mm
        Tema-Mpakadan line was drawn at 1,067 mm under a standard-gauge train.)"""
        m = re.search(r"\d+(?:\.\d+)?", str(g).split(";")[0]) if g is not None else None
        mm = float(m.group()) if m else 1067.0
        return mm / 1000.0 if 500.0 <= mm <= 2000.0 else 1.067

    for kind, wid, t, xy, ids in osm["lines"]:
        if kind == "railway" and t.get("railway") in ("rail", "light_rail", "narrow_gauge") and t.get("tunnel") in (None, "no"):
            line = railbridges.off_ground(LineString(xy), rail_lifted)      # (up on a bridge laid by hand: its records carry it)
            for part in getattr(line, "geoms", [line]):
                if part.geom_type == "LineString" and part.length > 1.0 and part.intersects(dom):
                    rails_src.append((part, gauge_m(t.get("gauge"))))

    # ---------------------------------------------------------------- per-chunk overlays, in parallel
    # City-wide unions and differences of 50k road buffers take GEOS tens of minutes; per chunk (plus a margin, so no
    # kerb ever follows a chunk border) they take milliseconds, and the outputs are per chunk anyway.
    global _T
    _T = {"mat": {m: (g, shapely.STRtree(g)) for m, g in by_mat.items()},
          "sw": (sw_strips, shapely.STRtree(sw_strips)), "kz": (kerb_zones, shapely.STRtree(kerb_zones)),
          "uk": (unkerbed, shapely.STRtree(unkerbed)), "sh": (shoulders, shapely.STRtree(shoulders)),
          "dr": (drains, shapely.STRtree([d[0] for d in drains])), "rl": (rails_src, shapely.STRtree([r[0] for r in rails_src])),
          "cover": cover, "bld": (bpolys, btree_c),
          # median corridors, pedestrian landings, the footprints of elevated decks (no island under one), water
          "md": (corridors, shapely.STRtree(corridors) if corridors else None), "ld": (landings, shapely.STRtree(landings) if landings else None, land_ends),
          "dfp": (deck_fp, shapely.STRtree(deck_fp) if deck_fp else None), "water": water_u,
          "dend": (deck_ends, shapely.STRtree(deck_ends) if deck_ends else None),
          # cuttings: nothing is draped in the bands along their walls, no kerb runs beside them, and nothing but the
          # carriageways lies on their floors; the surfaces of the rings bridging them
          "cut": (shapely.union_all(cut["bands"]) if cut["bands"] else None, shapely.union_all(cut["kerb_bands"]) if cut["kerb_bands"] else None,
                  shapely.union_all(cut["areas"]) if cut["areas"] else None, shapely.union_all(cut["clear"]) if cut["clear"] else None),
          "deck": ([d[0] for d in deck_polys], shapely.STRtree([d[0] for d in deck_polys]) if deck_polys else None, [d[1] for d in deck_polys])}
    if painted:
        _T["kp"] = (painted, shapely.STRtree(painted))
    nx_c, ny_c = int((DETAIL[2] - DETAIL[0]) / CHUNK), int((DETAIL[3] - DETAIL[1]) / CHUNK)
    cells = [(ci, cj) for cj in range(ny_c) for ci in range(nx_c)]
    batches = [cells[i:i + 16] for i in range(0, len(cells), 16)]
    workers = max(2, (os.cpu_count() or 4) - 2)
    with get_context("fork").Pool(workers) as pool:
        results = memo.roads_tiles(pool, batches) if memo.ON else pool.map(_tiles, batches, chunksize=1)
    _T = {}
    tiles = {}
    for part in results:
        tiles.update(part)
    occ_parts = [g for tl in tiles.values() for g in tl["occupied"]]
    sw_parts = [g for tl in tiles.values() for g, m in tl["sidewalks"]]
    stats["surface_polys"] = sum(len(tl["surfaces"]) for tl in tiles.values())
    stats["sidewalk_polys"] = len(sw_parts)
    stats["kerb_lines"] = sum(len(tl["kerbs"]) for tl in tiles.values())
    stats["drain_segments"] = sum(len(tl["drains"]) for tl in tiles.values())
    stats["rail_segments"] = sum(len(tl["rails"]) for tl in tiles.values())
    stats["drain_crossings"] = sum(len(tl["crossings"]) for tl in tiles.values())
    stats["median_islands"] = sum(len(tl["medians"]) for tl in tiles.values())
    stats["median_ha"] = round(sum(g.area for tl in tiles.values() for g, m in tl["medians"]) / 1e4, 2)
    stats["median_planted"] = sum(1 for tl in tiles.values() for g, m in tl["medians"] if m == M_TURF)
    stats["landings"] = sum(len(tl["landings"]) for tl in tiles.values())
    stats["crossing_drops"] = sum(len(tl.get("drops", [])) for tl in tiles.values())
    print(f"  medians: {stats['median_islands']} islands, {stats['median_ha']} ha, {stats['median_planted']} planted; "
          f"{stats['crossings']} pedestrian crossings, {stats['crossing_drops']} dropped kerbs at their ends", file=sys.stderr)
    print(f"  per-chunk surfaces, sidewalks, kerbs, shoulders, drains, rails on {workers} processes "
          f"({time.time() - t0:.0f} s)", file=sys.stderr)

    # ---------------------------------------------------------------- signalised junctions
    surf_polys = [g for tl in tiles.values() for g, m in tl["surfaces"]]
    surf_tree = shapely.STRtree(surf_polys)
    sw_tree0 = shapely.STRtree(sw_parts) if sw_parts else None

    def on_road(x: float, y: float, r: float = 0.3) -> bool:
        """a pole here would stand on a carriageway (any road's, not only the one it belongs to)"""
        return len(surf_tree.query(Point(x, y).buffer(r, quad_segs=2), predicate="intersects")) > 0

    def on_sidewalk(x: float, y: float) -> bool:
        return sw_tree0 is not None and len(sw_tree0.query(Point(x, y), predicate="intersects")) > 0
    seen = signal_nodes()
    seen_xy = [(n, *node_xy[n]) for n in sorted(seen) if n in node_xy and elev.get(n, 0.0) <= 0.3]
    sig_points = osm["points"]
    _on, off = signal_edits()
    if off:
        # junctions whose signals were taken away in the editor: no signal mapped within 40 m of the node stays (a
        # junction's signals are mapped on its approaches and crossings too), nor a junction seen with signals there
        at = {int(nid): (x, y) for nid, t, x, y in osm["points"] if int(nid) in off}
        oxy = np.array([node_xy.get(n) or at[n] for n in sorted(off) if n in node_xy or n in at], np.float64).reshape(-1, 2)

        def near_off(x: float, y: float) -> bool:
            return len(oxy) > 0 and float(np.min(np.hypot(oxy[:, 0] - x, oxy[:, 1] - y))) <= 40.0
        n0 = len(seen_xy)
        seen_xy = [s for s in seen_xy if not near_off(s[1], s[2])]
        sig_points = [p for p in osm["points"] if not ((p[1].get("highway") == "traffic_signals" or p[1].get("crossing") == "traffic_signals")
                                                       and near_off(p[2], p[3]))]
        stats["signals_taken_away"] = len(off)
        stats["signal_points_dropped"] = len(osm["points"]) - len(sig_points) + n0 - len(seen_xy)
    sites = signal_sites(sig_points, ground, {int(n) for n, _, _, _ in junctions} | seen, on_road, on_sidewalk, extra=seen_xy,
                         stats=stats)
    stats["signal_nodes_seen"] = len(seen_xy)
    write_signals(sites)
    stats["signal_sites"] = len(sites)
    stats["signal_heads"] = sum(len(s["heads"]) for s in sites)
    site_tree = shapely.STRtree([Point(s["x"], s["y"]).buffer(s["r"] + 4.0, quad_segs=4) for s in sites]) if sites else None

    # ---------------------------------------------------------------- markings
    marks = []   # (LineString, type, width_m)
    mark_way: list = []   # the way index (ways[k]) each of the first marks is drawn along (the lines of a road)
    for w in ground:
        mark_way.extend([None] * (len(marks) - len(mark_way)))
        # markings set in the editor (centre none/dash/solid, lanes, edges): an edited stretch with them is marked on
        # any class of road, wherever its surface takes paint
        mk = (w.get("edit") or {}).get("marks")
        mk = mk if isinstance(mk, dict) else None
        if w["mat"] not in ASPHALTS + (M_CONCRETE,) or w["cls"] in PATHS or (w["cls"] in (12, 13, 14) and mk is None):
            continue
        line, hw = w["line"], w["width"] / 2
        if line.length < 15:
            continue
        major = w["cls"] in MAJOR or w["cls"] in (4, 9)
        if mk is None and w["cls"] in (10, 11) and not w["lanes"] >= 2 and w["width"] < 6.5:
            continue
        if mk is None and w["cls"] in (10, 11) and rnd(w["id"], 41) > 0.35:     # most side streets are unmarked
            continue
        centre = (mk or {}).get("centre")
        if not w["oneway"] and centre in ("dash", "solid"):
            marks.append((line, MK_CENTRE_DASH if centre == "dash" else MK_CENTRE_SOLID, 0.12))
        elif not w["oneway"] and centre != "none" and w["width"] >= 5.5:
            marks.append((line, MK_CENTRE_DASH if not (w["cls"] in (1, 2) and w["width"] >= 12) else MK_CENTRE_SOLID, 0.12))
        lanes = w["lanes"]
        per_dir = lanes if w["oneway"] else max(1, lanes // 2)
        sh = w.get("sh", 0.0)                 # paved shoulder on the right of a one-way carriageway
        if per_dir >= 2 and (mk or {}).get("lanes") is not False:
            lw = ((w["width"] - sh) if w["oneway"] else hw) / per_dir
            for li in range(1, per_dir):
                o = (-hw + sh + li * lw) if w["oneway"] else (li * lw)
                for sgn in ((1,) if w["oneway"] else (1, -1)):
                    c = line.offset_curve(sgn * o if not w["oneway"] else o)
                    if not c.is_empty:
                        marks.append((c, MK_LANE_DASH, 0.12))
        edges = (mk or {}).get("edges")
        if (edges is None and major and w["width"] >= 6) or (edges is True and w["width"] >= 4.5):
            for sgn in (1, -1):
                c = line.offset_curve(sgn * (hw - 0.35) if not (sh and sgn < 0) else -(hw - sh - 0.1))
                if not c.is_empty:
                    marks.append((c, MK_EDGE, 0.15))
        mark_way.extend([w.get("_k")] * (len(marks) - len(mark_way)))
    mark_way.extend([None] * (len(marks) - len(mark_way)))
    # stop lines at the signals' approaches, and lane arrows 8 m before them on the bigger roads
    for st in sites:
        for a in st["approaches"]:
            (dx, dy), (rx, ry), half = a["d"], a["r"], a["w"] / 2 - 0.3
            if half < 0.8:
                continue
            marks.append((LineString([(a["x"] - rx * half, a["y"] - ry * half), (a["x"] + rx * half, a["y"] + ry * half)]), MK_STOP, 0.4))
            if not ARROWS_BY_TURNS and (a["cls"] in MAJOR or a["cls"] in (4, 9)):
                lw = a["w"] / a["lanes"]
                for li in range(a["lanes"]):
                    o = (li + 0.5) * lw - a["w"] / 2                     # from the centre-line side out to the kerb
                    kind = ARROW_LEFT if (li == 0 and a["lanes"] >= 2) else ARROW_RIGHT if (li == a["lanes"] - 1 and a["lanes"] >= 3) else ARROW_STRAIGHT
                    bx, by = a["x"] - dx * 13.0 + rx * o, a["y"] - dy * 13.0 + ry * o
                    if on_road(bx, by, 0.2):
                        marks.append((LineString([(bx, by), (bx + dx * 5.0, by + dy * 5.0)]), MK_ARROW, kind))
    # zebras on marked crossings (found above, with their landings)
    for x, y, nx, ny, hw, w in xings:
        a = hw - 0.2
        marks.append((LineString([(x - nx * a, y - ny * a), (x + nx * a, y + ny * a)]), MK_ZEBRA, 3.0))
    # wheel ruts on laterite roads
    for w in ground:
        if w["mat"] == M_LATERITE and w["width"] >= 3.5 and w["cls"] not in PATHS and w["line"].length > 12:
            for sgn in (1, -1):
                c = w["line"].offset_curve(sgn * min(0.9, w["width"] / 4))
                if not c.is_empty:
                    marks.append((c, MK_RUT, 0.45))
    # keep lane/centre/edge lines out of junctions
    cutters = junction_mark_cuts(ways, ground, node_ways, node_xy, {k for k in mark_way if k is not None}, stats) \
        if JUNCTION_MARKS else {}
    # (and off the carriageways mapped over them, and out of the signal sites past the stop lines: OVERLAP_MARKS)
    t_ = time.time()
    over_cut, over_dash = overlap_mark_cuts(ground, {k for k in mark_way if k is not None}, stats) if OVERLAP_MARKS else ({}, {})
    stats["overlap_marks_s"] = round(time.time() - t_, 1)
    boxes = box_mark_cuts(sites) if OVERLAP_MARKS else []
    btree = shapely.STRtree(boxes) if boxes else None
    LONG = (MK_CENTRE_DASH, MK_CENTRE_SOLID, MK_LANE_DASH, MK_EDGE)
    # (nor across the opening between a dual carriageway's two, where this road crosses it, nor round a box laid as road)
    fill_near = [g.buffer(0.6, quad_segs=1) for _, g in box_fills if g.area > 6.0]
    fill_tree = shapely.STRtree(fill_near) if fill_near else None

    def middles(line) -> list:
        out = crossing_of(line, corridors, corridor_dir, mid_tree)
        if fill_tree is not None:
            out += [fill_near[h] for h in fill_tree.query(line, predicate="intersects")]
        return out
    clipped = []
    for i, (line, typ, wd) in enumerate(marks):
        g = line
        k = mark_way[i] if i < len(mark_way) else None
        if k is not None and JUNCTION_MARKS and typ in LONG:
            cut_all, cut_edge = cutters.get(k, (None, None))
            knife = cut_all if typ != MK_EDGE else (cut_edge if cut_all is None else cut_all if cut_edge is None else cut_all.union(cut_edge))
            if knife is not None and knife.intersects(line):
                g = line.difference(knife)
        elif typ not in (MK_STOP, MK_ZEBRA, MK_ARROW) and jtree is not None:
            hits = jtree.query(line, predicate="intersects")
            if len(hits):
                g = line.difference(shapely.union_all([jcircles[h] for h in hits]))
        if k is not None and typ in LONG and not g.is_empty:
            mid = middles(g)
            if mid:
                g = g.difference(shapely.union_all(mid))
                stats["marks_cut_in_openings"] += 1
        if k is not None and typ in LONG and k in over_cut and over_cut[k].intersects(g):
            g = g.difference(over_cut[k])
        if btree is not None and typ in (MK_CENTRE_DASH, MK_CENTRE_SOLID, MK_LANE_DASH) and not g.is_empty:
            hits = btree.query(g, predicate="intersects")
            if len(hits):
                g = g.difference(shapely.union_all([boxes[h] for h in hits]))
        out = [(g, typ, wd)]
        if k is not None and typ == MK_EDGE and k in over_dash and over_dash[k].intersects(g):
            out = [(g.difference(over_dash[k]), MK_EDGE, wd), (g.intersection(over_dash[k]), MK_LANE_DASH, 0.12)]
            stats["edge_lines_to_lane_lines"] += 1
        for gg, tt, ww in out:
            for part in getattr(gg, "geoms", [gg]):
                if part.geom_type == "LineString" and part.length > 1.0:
                    clipped.append((part, tt, ww))
    marks = clipped
    if GORES:
        marks.extend(gore_chevrons(gores, sites, stats))
    if ARROWS_BY_TURNS:
        # (after the lines: an arrow goes in the middle of its lane between the lines painted there)
        t_ = time.time()
        marks.extend(lane_arrows(sites, ground, stats, [(g, t) for g, t, _ in marks if t in LONG]))
        stats["lane_arrows_s"] = round(time.time() - t_, 1)
    stats["markings"] = len(marks)
    for w in ways:
        w.pop("_k", None)
    for w in ground:
        w.pop("_k", None)

    # ---------------------------------------------------------------- guardrails and median barriers
    # Steel W-beam along motorways, trunk roads and their links outside the built-up area; concrete barriers on the
    # medians of dual motorways and trunk roads (the N1 and the Tema motorway in the reference pass).
    # A side whose guardrail was set in the editor has a steel rail (on any class of road) or none, whatever the rule
    # says; where that side has a footway or a drain, the rail stands beyond them (the clipping below keeps rails off
    # footways). The median barriers stay as they are.
    guards = []
    opp = opp_tree = None
    for w in ground:
        ge = w.get("guard") or {}
        std = w["cls"] in (0, 1, 5, 6) and w["line"].length >= 40
        # A road read off Street View (median_survey.py) has its median barrier down the middle of the median as it is
        # there, point by point between each carriageway of the survey's direction and the nearest one the other way:
        # its ways are paired one to one with a median width each, and where the real median is narrower than that
        # (the N1 at Achimota: 1.2 m against its pair's 2.4) the barrier stood in the other carriageway and was cut away
        surveyed = MEDIAN_WALLS and w["cls"] in (0, 1) and w.get("oneway") and w["line"].length >= 4 and median_survey.along(w["line"])
        if surveyed and median_survey.forward(w["line"]):
            if opp is None:
                opp = [x for x in ground if x["cls"] in (0, 1) and x.get("oneway")]
                opp_tree = shapely.STRtree([x["line"] for x in opp])
            steel = w.get("median_gap", 0) >= MEDIAN_PAVED
            for c in median_midlines(w, opp, opp_tree):
                guards.append((c, G_STEEL if steel else G_CONCRETE))
                stats["median_survey_m"] += int(c.length)
        if not std and not ge:
            continue
        hw = w["width"] / 2
        for side in (-1, 1):
            p = w["profile"][side]
            if ge.get(side):
                o = hw + p["shoulder"] + 0.5 if p["sidewalk"] == 0 and p["drain"] == D_NONE else \
                    hw + (0.18 if p["kerb"] else 0.0) + p["sidewalk"] + (p["drain_w"] + 0.1 if p["drain"] != D_NONE else 0.0) + 0.5
                c = w["line"].offset_curve(side * o)
                if not c.is_empty:
                    guards.append((c, G_RAIL))
            if not std:
                continue
            if w.get("median_side") == side:
                if surveyed:
                    continue                           # (its median's barrier: above)
                if w.get("median_gap", 0) > 0.6 and w["id"] < ways[w["partner"]]["id"]:
                    c = w["line"].offset_curve(side * (hw + w["median_gap"] / 2))
                    steel = MEDIAN_WALLS and w["median_gap"] >= MEDIAN_PAVED and w["name"] not in MEDIAN_CONCRETE \
                        and ways[w["partner"]]["name"] not in MEDIAN_CONCRETE
                    if not c.is_empty:
                        guards.append((c, G_STEEL if steel else G_CONCRETE))
                continue
            if side in ge:
                continue                               # (set in the editor: above)
            if w["density"] < 0.12 and p["sidewalk"] == 0 and not w.get("walled"):
                c = w["line"].offset_curve(side * (hw + p["shoulder"] + 0.5))
                if not c.is_empty:
                    guards.append((c, G_RAIL))
    # A rail is laid beside its own road; where another carriageway lies there (a slip road merging, a loop running
    # alongside, a road widened since) it stood in that road: 10.4 km of rail and 8.5 km of barrier, city-wide, most
    # of it at the interchanges. Every carriageway, sidewalk and landing is cut out of it with room to spare, and
    # what is left in pieces too short to be a barrier goes.
    # A median barrier along a road read off Street View (median_survey.py) is not cut at every junction node: a slip
    # road or service lane merging on the outside makes a junction there, and the median runs on past it (the N1 at
    # Achimota, Lapaz, Kwashieman); it opens only where a road on the ground crosses its line.
    gclipped = []
    occ_tree0 = shapely.STRtree(occ_parts)
    cross_tree = None
    for line, typ in guards:
        g = line
        if typ != G_RAIL and median_survey.along(line):
            if cross_tree is None:
                cross_ws = [w for w in ground if w["cls"] not in PATHS and not w.get("bridge")]
                cross_tree = shapely.STRtree([w["line"] for w in cross_ws])
            hits = [h for h in cross_tree.query(line, predicate="intersects")]
            if hits:
                g = line.difference(shapely.union_all([line.intersection(cross_ws[h]["line"]).buffer(cross_ws[h]["width"] / 2 + 3.0) for h in hits]))
                stats["median_survey_crossings"] += len(hits)
        elif jtree is not None:
            hits = jtree.query(line, predicate="intersects")
            if len(hits):
                g = line.difference(shapely.union_all([jcircles[h].buffer(6) for h in hits]))
        keep = GUARD_KEEP[typ]
        hits = occ_tree0.query(g.buffer(keep, quad_segs=2), predicate="intersects")
        if len(hits):
            g = g.difference(shapely.union_all([occ_parts[h] for h in hits]).buffer(keep, quad_segs=2))
            stats["guards_cut"] += 1
        for part in getattr(g, "geoms", [g]):
            if part.geom_type == "LineString" and part.length > GUARD_MIN:
                gclipped.append((part, typ))
    stats["guard_m_before"] = int(sum(g.length for g, _ in guards))
    guards = gclipped
    stats["guard_m"] = int(sum(g.length for g, _ in guards))
    stats["guardrails"] = len(guards)
    # (the median barriers, whole, for the plots stage's walls: 0 the concrete barrier, 1 the steel rail; a rail laid as
    # steel whose median islands, as drawn, are mostly paved under it is the concrete barrier)
    median_walls = []
    if MEDIAN_WALLS:
        isl = [(g, m) for tl in tiles.values() for g, m in tl["medians"]]
        itree = shapely.STRtree([g for g, _ in isl]) if isl else None
        for g, typ in guards:
            if typ == G_RAIL:
                continue
            kind = 1 if typ == G_STEEL else 0
            if kind and itree is not None:
                on = Counter()
                for h in itree.query(g, predicate="intersects"):
                    on[isl[h][1]] += g.intersection(isl[h][0]).length
                if on[M_PAVERS] > on[M_TURF]:
                    kind = 0
                    stats["median_walls_paved_under"] += 1
            median_walls.append((g, kind))
        guards = [(g, typ) for g, typ in guards if typ == G_RAIL]
        stats["median_walls_concrete_m"] = int(sum(g.length for g, k in median_walls if k == 0))
        stats["median_walls_steel_m"] = int(sum(g.length for g, k in median_walls if k == 1))
    print(f"  {len(marks)} marking lines ({time.time() - t0:.0f} s)", file=sys.stderr)

    stats["bridges"] = sum(1 for b in bridges if b["kind"] == 0)

    # ---------------------------------------------------------------- furniture
    bld_tree = shapely.STRtree([b["poly"] for b in B])
    occ_tree = shapely.STRtree(occ_parts)
    furn = []      # (type, x, y, heading_rad, variant)

    def free(x, y, r=0.8, allow_sidewalk=False) -> bool:
        p = Point(x, y).buffer(r, quad_segs=2)
        if len(bld_tree.query(p, predicate="intersects")):
            return False
        if not allow_sidewalk and len(occ_tree.query(p, predicate="intersects")):
            return False
        return not (water_u.intersects(p))

    def along(line: LineString, step: float, phase: float):
        L = line.length
        s = phase
        while s < L:
            p = line.interpolate(s); q = line.interpolate(min(L, s + 1)); r0 = line.interpolate(max(0, s - 1))
            tx, ty = q.x - r0.x, q.y - r0.y
            n = math.hypot(tx, ty) or 1
            yield p.x, p.y, tx / n, ty / n
            s += step

    def lights_along(w: dict, lt: dict) -> None:
        """The street lights (or poles) an edit sets along a stretch, instead of the stage's: single, solar or double
        lights every `spacing` m, each standing where the stage stands its own; or utility poles with their cable spans,
        as the stage lays them. On the left, the right, both (a pair at each step) or alternating (left first; poles
        alternate as the left)."""
        hw, key = w["width"] / 2, w["id"]
        kind, sel = lt.get("kind"), lt.get("side")
        step = max(6.0, float(lt.get("spacing") or 34.0))
        sides = {"l": (1,), "r": (-1,), "both": (1, -1)}.get(sel, (1,))
        if kind in ("single", "solar", "double"):
            typ = F[{"single": "streetlight", "solar": "streetlight_solar", "double": "streetlight_double"}[kind]]
            for k, (x, y, tx, ty) in enumerate(along(w["line"], step, step * rnd(key, 3))):
                for side in ((1 if k % 2 == 0 else -1,) if sel == "alt" else sides):
                    p = w["profile"][side]
                    off = hw + (0.18 if p["kerb"] else 0) + max(0.6, p["sidewalk"] - 0.4)
                    nx, ny = -ty * side, tx * side
                    px, py = x + nx * off, y + ny * off
                    if free(px, py, 0.3, allow_sidewalk=True) and not on_road(px, py, 0.4):
                        # (a double's two arms reach across: one over the road, one over the footway)
                        furn.append((typ, px, py, math.atan2(-nx, -ny), 0))
        elif kind == "pole":
            for side in sides:
                p = w["profile"][side]
                off = hw + (0.18 if p["kerb"] else 0) + p["sidewalk"] + (p["drain_w"] + 0.35 if p["drain"] else 0.6)
                prev = None
                for x, y, tx, ty in along(w["line"], step, (10.0 + 15.0 * rnd(key, 9)) % step):
                    nx, ny = -ty * side, tx * side
                    px, py = x + nx * off, y + ny * off
                    if not free(px, py, 0.25):
                        prev = None
                        continue
                    lamp = rnd(int(px * 10) ^ int(py * 10), 13) < 0.4
                    variant = 0 if rnd(key, 15) < 0.6 else 1
                    furn.append((F["utility_pole_lamp"] if lamp else F["utility_pole"], px, py, math.atan2(-nx, -ny), variant))
                    if prev is not None:
                        furn.append((-1, prev[0], prev[1], px, py))
                    prev = (px, py)

    def palms_along(w: dict, tr: dict) -> None:
        """Palms an edit sets along a stretch, every `spacing` m on its side(s): on the footway where there is one, else
        1.2 m out past the kerb and the drain; sized to the nearest of the runtime's four sizes (0.8 + 0.12 * variant,
        src/render/props.ts), one up or down by the spot's hash."""
        sel = tr.get("side")
        if sel not in ("l", "r", "both"):
            return
        hw, key = w["width"] / 2, w["id"]
        step = max(4.0, float(tr.get("spacing") or 15.0))
        size = float(tr.get("size") or 1.0)
        v0 = min(range(4), key=lambda v: abs(0.8 + 0.12 * v - size))
        for x, y, tx, ty in along(w["line"], step, step * rnd(key, 53)):
            for side in {"l": (1,), "r": (-1,), "both": (1, -1)}[sel]:
                p = w["profile"][side]
                kw = 0.18 if p["kerb"] else 0.0
                walk = p["sidewalk"] > 0
                off = hw + kw + (max(0.6, p["sidewalk"] - 0.5) if walk else (p["drain_w"] + 0.1 if p["drain"] else 0.0) + 1.2)
                nx, ny = -ty * side, tx * side
                px, py = x + nx * off, y + ny * off
                if (free(px, py, 0.6, allow_sidewalk=True) and not on_road(px, py, 0.6)) if walk else free(px, py, 0.6):
                    h = hash32(((int(px * 10) * 73856093) ^ (int(py * 10) * 19349663)) & 0xFFFFFFFF)
                    furn.append((F["palm"], px, py, (h & 1023) / 1024.0 * 2 * math.pi, min(3, max(0, v0 + (h >> 10) % 3 - 1))))

    for w in ground:
        cls, hw, key = w["cls"], w["width"] / 2, w["id"]
        if cls in PATHS or w["line"].length < 20:
            continue
        lit_road = w["lit"] or cls in MAJOR
        ed = w.get("edit") or {}
        # streetlights
        if isinstance(ed.get("lights"), dict):
            lights_along(w, ed["lights"])               # (the editor's, instead of the stage's lights and poles)
        elif lit_road:
            if "median_side" in w and w.get("median_gap", 0) > 0.8:
                if key < ways[w["partner"]]["id"]:
                    side = w["median_side"]
                    off = hw + max(0.5, w["median_gap"] / 2)
                    for x, y, tx, ty in along(w["line"], 40.0, 20.0 * rnd(key, 3)):
                        nx, ny = -ty * side, tx * side
                        px, py = x + nx * off, y + ny * off
                        if not on_road(px, py, 0.2):                     # the median gives way to turn lanes and crossings
                            furn.append((F["streetlight_double"], px, py, math.atan2(tx, ty), 0))
            else:
                k = 0
                solar = rnd(key, 5) < 0.3 and cls in (1, 2, 6, 7)
                for x, y, tx, ty in along(w["line"], 34.0, 34.0 * rnd(key, 3)):
                    side = w.get("light_side") or (1 if (k % 2 == 0 or w["oneway"]) else -1)
                    p = w["profile"][side]
                    off = hw + (0.18 if p["kerb"] else 0) + max(0.6, p["sidewalk"] - 0.4)
                    nx, ny = -ty * side, tx * side
                    px, py = x + nx * off, y + ny * off
                    if free(px, py, 0.3, allow_sidewalk=True) and not on_road(px, py, 0.4):    # not on a side road's mouth
                        furn.append((F["streetlight_solar"] if solar else F["streetlight"], px, py, math.atan2(-nx, -ny), 0))
                    k += 1
        # utility poles (+ cable spans) on built-up non-major streets
        elif cls in (4, 9, 10, 11, 12, 13) and w["density"] > 0.08 and w["line"].length > 30:
            side = 1 if rnd(key, 7) < 0.5 else -1
            p = w["profile"][side]
            off = hw + (0.18 if p["kerb"] else 0) + p["sidewalk"] + (p["drain_w"] + 0.35 if p["drain"] else 0.6)
            prev = None
            for x, y, tx, ty in along(w["line"], 38.0, 10.0 + 15.0 * rnd(key, 9)):
                nx, ny = -ty * side, tx * side
                px, py = x + nx * off, y + ny * off
                if not free(px, py, 0.25):
                    prev = None
                    continue
                lamp = rnd(int(px * 10) ^ int(py * 10), 13) < 0.4
                variant = 0 if rnd(key, 15) < 0.6 else 1      # 0 concrete, 1 timber
                furn.append((F["utility_pole_lamp"] if lamp else F["utility_pole"], px, py, math.atan2(-nx, -ny), variant))
                if prev is not None:
                    furn.append((-1, prev[0], prev[1], px, py))   # cable span marker (handled below)
                prev = (px, py)
        # billboards on majors (none along a stretch the editor cleared of them)
        if cls in (1, 2, 3, 6, 7) and w["density"] > 0.03 and ed.get("boards") is not False:
            for x, y, tx, ty in along(w["line"], 150 + 160 * rnd(key, 17), 60 + 80 * rnd(key, 19)):
                side = 1 if rnd(int(x) ^ int(y), 23) < 0.5 else -1
                p = w["profile"][side]
                off = hw + p["sidewalk"] + p["drain_w"] + 6.0 + 5.0 * rnd(int(x), 29)
                nx, ny = -ty * side, tx * side
                px, py = x + nx * off, y + ny * off
                if free(px, py, 3.5):
                    big = rnd(int(px), 31) < 0.6
                    furn.append((F["billboard_large"] if big else F["billboard_medium"], px, py, math.atan2(tx, ty) + side * 0.35, 0))
        # roadside trade: container kiosks, small kiosks, umbrella stalls (none where the editor cleared them)
        if cls in (1, 2, 3, 4, 6, 7, 9, 10, 11) and w["density"] > 0.18 and ed.get("trade") is not False:
            rate = 0.5 if cls in MAJOR else 0.28 if cls in (4, 9) else 0.09
            for x, y, tx, ty in along(w["line"], 14.0, 14.0 * rnd(key, 37)):
                if rnd(int(x * 3) ^ int(y * 3), 41) > rate:
                    continue
                side = 1 if rnd(int(x) ^ int(y), 43) < 0.5 else -1
                p = w["profile"][side]
                off = hw + (0.18 if p["kerb"] else 0) + p["sidewalk"] + (p["drain_w"] + 0.3 if p["drain"] else 0.3) + 1.4
                nx, ny = -ty * side, tx * side
                px, py = x + nx * off, y + ny * off
                r = rnd(int(px * 7) ^ int(py * 7), 47)
                typ = F["kiosk_container"] if r < 0.3 else F["kiosk_small"] if r < 0.6 else F["umbrella_stall"]
                rad = 3.2 if typ == F["kiosk_container"] else 1.3
                if free(px, py, rad):
                    furn.append((typ, px, py, math.atan2(-nx, -ny), int(r * 1000) % 8))
        # (no palms on the medians: that is where the street lights stand; Kobina, 12 Oct 2026); palms the editor set
        if isinstance(ed.get("trees"), dict):
            palms_along(w, ed["trees"])

    # the mapped street lamps along a stretch whose lights the editor set are among the lights it replaces
    lit_ed = [w for w in ground if isinstance((w.get("edit") or {}).get("lights"), dict) and w["cls"] not in PATHS]
    lit_tree = shapely.STRtree([w["line"] for w in lit_ed]) if lit_ed else None

    def lamp_replaced(x: float, y: float) -> bool:
        if lit_tree is None:
            return False
        pt = Point(x, y)
        for i in lit_tree.query(pt.buffer(30.0, quad_segs=2)):
            w = lit_ed[i]
            s_ = w["line"].project(pt)
            if 1.0 < s_ < w["line"].length - 1.0 and w["line"].distance(pt) <= w["width"] / 2 + 4.0:
                return True
        return False

    # OSM-mapped furniture
    for nid, t, x, y in osm["points"]:
        if not in_region(x, y, 50.0):
            continue
        hwv, tc = t.get("highway"), t.get("traffic_calming")
        if hwv == "street_lamp":
            if lamp_replaced(x, y):
                stats["edit_mapped_lamps_replaced"] += 1
                continue
            # mapped lamps sit where the mapper clicked, often on the road's own line: move those to the nearest kerb
            if on_road(x, y, 0.4):
                near = surf_tree.query(Point(x, y).buffer(0.4, quad_segs=2), predicate="intersects")
                edge = shapely.union_all([surf_polys[i] for i in near]).boundary
                q = edge.interpolate(edge.project(Point(x, y)))
                d = math.hypot(q.x - x, q.y - y)
                if d < 0.05 or d > 14.0:
                    continue
                x, y = q.x + (q.x - x) / d * 0.7, q.y + (q.y - y) / d * 0.7
                if on_road(x, y, 0.3):
                    continue
            furn.append((F["streetlight"], x, y, 0.0, 1))
        elif hwv == "bus_stop":
            furn.append(("bus_stop", x, y, t))
        elif tc in ("bump", "hump", "table", "cushion", "rumble_strip"):
            furn.append(("bump", x, y, t))
    # traffic lights at signalised junctions, signs on minor approaches
    furn2 = []
    sp = shapely.STRtree([w["line"] for w in ground])
    for n, c, r, ks in junctions:
        if elev.get(n, 0.0) > 0.3:
            continue
        if site_tree is not None and len(site_tree.query(Point(c), predicate="intersects")):
            continue                                  # a signalised junction: its heads come from the signal sites
        cls_max = min(ways[k]["cls"] for k in ks)
        for k in ks:
            w = ways[k]
            if w["cls"] in PATHS:
                continue
            line, ids = w["line"], w["ids"]
            at_start = int(ids[0]) == n
            at_end = int(ids[-1]) == n
            if not (at_start or at_end):
                continue          # passes through: no approach here
            if w["oneway"] and at_start:
                continue          # traffic leaves the junction on this way
            d = r + 2.0
            if line.length < d + 2:
                continue
            s = d if at_start else line.length - d
            p = line.interpolate(s); q = line.interpolate(s + (1 if at_start else -1))
            tx, ty = (p.x - q.x), (p.y - q.y)        # pointing towards the junction
            nn = math.hypot(tx, ty) or 1
            tx, ty = tx / nn, ty / nn
            nx, ny = ty, -tx                         # right-hand side of the approaching traffic
            off = w["width"] / 2 + (0.18 if w["profile"][-1]["kerb"] else 0) + 0.7
            px, py = p.x + nx * off, p.y + ny * off
            heading = math.atan2(-tx, -ty)           # faces the approaching traffic
            if on_road(px, py, 0.3):
                continue
            if w["cls"] in (10, 11, 12, 13) and cls_max in MAJOR | {4, 9}:
                if rnd(n, 69) < 0.35:
                    furn2.append((F["stop_sign"], px, py, heading, 0))
            elif w["roundabout"] is False and any(ways[o]["roundabout"] for o in ks):
                furn2.append((F["giveway_sign"], px, py, heading, 0))
            elif rnd(n, 67) < 0.15 and w["cls"] in (2, 3, 4):
                furn2.append((F["name_sign"], px, py, heading, 0))
    def tangent_at(w: dict, pt: Point):
        """the point of way w's line nearest pt, and the line's direction there"""
        s = w["line"].project(pt)
        p = w["line"].interpolate(s); q = w["line"].interpolate(min(w["line"].length, s + 1)); r0 = w["line"].interpolate(max(0, s - 1))
        tx, ty = q.x - r0.x, q.y - r0.y
        nn = math.hypot(tx, ty) or 1
        return p, tx / nn, ty / nn

    def bus_stop(w: dict, p, tx: float, ty: float, x: float, y: float, side: int, shelter: bool) -> None:
        """a bus stop (a pole, or a shelter) on `side` of way w beside its point p; (x, y) is where it was mapped"""
        pr = w["profile"][side]
        off = w["width"] / 2 + (0.18 if pr["kerb"] else 0) + max(0.9, pr["sidewalk"] - 0.6)
        nx, ny = -ty * side, tx * side
        # beside the road it serves, and not on another one (a lay-by, a service road, the other carriageway)
        bx, by, rr = p.x + nx * off, p.y + ny * off, (1.2 if shelter else 0.3)
        for extra in (0.0, 1.0, 2.0, 3.5, 5.0, 7.0):
            if not on_road(bx + nx * extra, by + ny * extra, rr):
                bx, by = bx + nx * extra, by + ny * extra
                break
        else:
            if on_road(x, y, rr):
                stats["bus_stops_no_room"] += 1
                return
            bx, by = x, y                    # where it was mapped
        furn2.append((F["bus_shelter"] if shelter else F["bus_stop_pole"], bx, by, math.atan2(-nx, -ny), 0))

    # snap bus stops and speed bumps to their road
    for item in furn:
        if isinstance(item[0], str):
            kind, x, y, t = item
            pt = Point(x, y)
            best = None
            for i in sp.query(pt.buffer(30)):
                w = ground[i]
                if w["cls"] in PATHS:
                    continue
                d = w["line"].distance(pt)
                if d < 30 and (best is None or d < best[0]):
                    best = (d, w)
            if not best:
                continue
            w = best[1]
            p, tx, ty = tangent_at(w, pt)
            if kind == "bump":
                furn2.append((F["speed_bump"], p.x, p.y, math.atan2(tx, ty), int(min(255, w["width"] * 10))))
                continue
            side = 1 if (tx * (y - p.y) - ty * (x - p.x)) > 0 else -1
            shelter = t.get("shelter") == "yes" or (w["cls"] in MAJOR and rnd(int(x * 10), 71) < 0.45)
            bus_stop(w, p, tx, ty, x, y, side, shelter)
    # bus stops and speed bumps added in the editor: on the stretch they were put on (its piece on the ground nearest
    # them, within 30 m; not the nearest road, which at a junction can be another), on the side and with the shelter
    # the edit says
    by_edit: dict[int, list] = defaultdict(list)
    src: dict[int, dict] = {}
    for w in ground:
        if not w.get("edit") or w["cls"] in PATHS:
            continue
        for e in w["edit"].get("_from") or [w["edit"]]:        # (a piece two edits cover: each one's own)
            if e.get("stops") or e.get("bumps"):
                by_edit[id(e)].append(w)
                src[id(e)] = e
    for k, pieces in by_edit.items():
        e = src[k]
        for kind, rows in (("stop", e.get("stops") or []), ("bump", e.get("bumps") or [])):
            for r in rows:
                try:
                    x, y = float(r["x"]), float(r["y"])
                except (KeyError, TypeError, ValueError):
                    continue
                pt = Point(x, y)
                w = min(pieces, key=lambda q: q["line"].distance(pt))
                if w["line"].distance(pt) > 30.0:
                    stats["edit_stops_off_road"] += 1
                    continue
                p, tx, ty = tangent_at(w, pt)
                if kind == "bump":
                    # (its style: Ghana's speed ramp, a paved table, unless the edit says an asphalt hump)
                    ft = F["speed_hump"] if r.get("style") == "hump" else F["speed_bump"]
                    furn2.append((ft, p.x, p.y, math.atan2(tx, ty), int(min(255, w["width"] * 10))))
                    stats["edit_bumps"] += 1
                else:
                    bus_stop(w, p, tx, ty, x, y, 1 if r.get("side") == "l" else -1, bool(r.get("shelter")))
                    stats["edit_stops"] += 1
    spans = [f for f in furn if f[0] == -1]
    furn = [f for f in furn if isinstance(f[0], int) and f[0] >= 0] + furn2
    # poles and boards are taller than a deck is high: none under or through an elevated road (a billboard stood up
    # through the gap between the Ako Adjei flyover's two decks, street lights through its ramps)
    decks_up = [b["line"].buffer(b["width"] / 2 + 0.8, cap_style="flat", quad_segs=2) for b in bridges + rail_up if float(np.max(b["e"])) > 1.2]
    if decks_up and furn:
        dtree_up = shapely.STRtree(decks_up)
        tall = {F["streetlight"], F["streetlight_double"], F["streetlight_solar"], F["utility_pole"], F["utility_pole_lamp"], F["palm"]}
        boards = {F["billboard_large"], F["billboard_medium"]}
        gone = set()
        for i, f in enumerate(furn):
            if f[0] in tall and len(dtree_up.query(Point(f[1], f[2]), predicate="intersects")):
                gone.add(i)
            elif f[0] in boards and len(dtree_up.query(Point(f[1], f[2]).buffer(6.5, quad_segs=2), predicate="intersects")):
                gone.add(i)
        if gone:
            lost = {(round(furn[i][1], 2), round(furn[i][2], 2)) for i in gone}
            furn = [f for i, f in enumerate(furn) if i not in gone]
            spans = [s_ for s_ in spans if (round(s_[1], 2), round(s_[2], 2)) not in lost and (round(s_[3], 2), round(s_[4], 2)) not in lost]
        stats["furniture_under_decks"] = len(gone)
    # nor a cable across a viaduct laid by hand: its parapets stand 7.6 m up at Kotoka, where the spans between the
    # poles of the roads beside it are strung (they went through them)
    via_up = [b["line"].buffer(b["width"] / 2 + 3.0, cap_style="flat", quad_segs=2) for b in bridges if b.get("viaduct") and float(np.max(b["e"])) > 3.0]
    if via_up and spans:
        vtree = shapely.STRtree(via_up)
        n0 = len(spans)
        spans = [s_ for s_ in spans if not len(vtree.query(LineString([(s_[1], s_[2]), (s_[3], s_[4])]), predicate="intersects"))]
        stats["cable_spans_over_viaducts"] = n0 - len(spans)
    if cut["areas"]:
        dug = shapely.union_all(cut["areas"] + cut["kerb_bands"] + cut["clear"] + cut["earth"])
        shapely.prepare(dug)
        inside = shapely.contains(dug, shapely.points([f[1] for f in furn], [f[2] for f in furn])) if furn else []
        in_clear = shapely.contains(shapely.union_all(cut["clear"]), shapely.points([f[1] for f in furn], [f[2] for f in furn])) if cut["clear"] and furn else [False] * len(furn)
        furn = [f for f, i, c in zip(furn, inside, in_clear) if not i or (f[0] == F["streetlight_double"] and not c)]
        spans = [s_ for s_ in spans if not dug.intersects(LineString([(s_[1], s_[2]), (s_[3], s_[4])]))]
    # props standing on a raised sidewalk get variant bit 7 so the runtime lifts them onto the kerb height
    if sw_parts:
        sw_tree = shapely.STRtree(sw_parts)
        pts = [Point(f[1], f[2]) for f in furn]
        on = set(sw_tree.query(pts, predicate="intersects")[0].tolist()) if pts else set()
        furn = [(f[0], f[1], f[2], f[3], (f[4] | 128) if i in on else f[4]) for i, f in enumerate(furn)]
    stats["furniture"] = len(furn)
    stats["cable_spans"] = len(spans)
    fc = Counter({k: 0 for k in F})
    inv = {v: k for k, v in F.items()}
    for f in furn:
        fc[inv[f[0]]] += 1
    print(f"  furniture: {dict((k, v) for k, v in fc.items() if v)}; {len(spans)} cable spans ({time.time() - t0:.0f} s)", file=sys.stderr)

    # ---------------------------------------------------------------- assemble chunks
    chunks = defaultdict(lambda: {"surfaces": [], "sidewalks": [], "shoulders": [], "kerbs": [], "drains": [],
                                  "marks": [], "bridges": [], "rails": [], "furniture": [], "spans": [], "guards": [],
                                  "crossings": [], "axes": [], "decks": [], "medians": [], "landings": []})
    for key, tl in tiles.items():
        for k in ("surfaces", "sidewalks", "shoulders", "kerbs", "drains", "rails", "crossings", "decks", "medians", "landings", "drops"):
            if tl.get(k):
                chunks[key][k] = tl[k]

    def cell_rect(ci, cj):
        x0, y0 = DETAIL[0] + ci * CHUNK, DETAIL[1] + cj * CHUNK
        return box(x0, y0, x0 + CHUNK, y0 + CHUNK)

    def split_lines(items, key):
        geoms = [it[0] for it in items]
        if not geoms:
            return
        tree_ = shapely.STRtree(geoms)
        for ci in range(nx_c):
            for cj in range(ny_c):
                rect = cell_rect(ci, cj)
                # (in the lines' own order: the tree's order changes with every line added anywhere in the city, so
                # each bake rewrote most road packs in a new order with nothing in them changed)
                for h in np.sort(tree_.query(rect, predicate="intersects")):
                    g = geoms[h].intersection(rect)
                    for q in getattr(g, "geoms", [g]):
                        if q.geom_type == "LineString" and q.length > 0.3:
                            chunks[(ci, cj)][key].append((q, *items[h][1:]))

    split_lines(marks, "marks")
    split_lines(guards, "guards")

    # wear axes: the road shader draws wear in each road's own coordinates (metres along, offset from the centre line,
    # lanes): wheel paths, lane-centre oil, long cracks, repair patches. Every paved carriageway's centre line goes to
    # the chunks it runs through or beside (a margin, so a road along a chunk border finds its line), with its width,
    # lanes, traffic level, a seed, how worn it is and the distance along the way where the piece starts (so the wear
    # runs on across chunk borders). Junctions keep their lines: the wider road's wear runs through.
    def wear_noise(x: float, y: float) -> float:
        gx, gy = x / 700.0, y / 700.0
        i, j = math.floor(gx), math.floor(gy)
        fx, fy = gx - i, gy - j
        fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
        c = lambda a, b: hash32(((a * 73856093) ^ (b * 19349663) ^ 0x5EED) & 0xFFFFFFFF) / 4294967296.0
        return (c(i, j) * (1 - fx) + c(i + 1, j) * fx) * (1 - fy) + (c(i, j + 1) * (1 - fx) + c(i + 1, j + 1) * fx) * fy

    axes = []
    for w in ground:
        if w["mat"] not in AXIS_MATS or w["cls"] in PATHS or w["line"].length < 2:
            continue
        mid = w["line"].interpolate(0.5, normalized=True)
        # distress: highways are kept up, side streets a little less so, then by district (the streets of a neighbourhood
        # were laid and neglected together). Not by street: two ways of one road, or two roads at a junction, changed
        # shade where they met (Kobina, 18 Dec 2026)
        base = {7: 0.34, 6: 0.38, 5: 0.44, 4: 0.5, 3: 0.54, 2: 0.58, 1: 0.6, 0: 0.6}[TRAFFIC.get(w["cls"], 1)]
        wear = base + 0.5 * (wear_noise(mid.x, mid.y) - 0.5)
        attr = min(15, max(1, w["lanes"])) | (16 if w["oneway"] else 0) | (TRAFFIC.get(w["cls"], 1) << 5)
        # with a paved shoulder the axis is the middle of the lanes: the shoulder lies past the road's own width, where
        # the shader draws no wheel tracks, only dust and age
        line, sh = w["line"], w.get("sh", 0.0)
        if sh:
            moved = line.offset_curve(sh / 2)
            if moved.geom_type == "LineString" and moved.length > 2:
                if moved.project(Point(line.coords[0])) > moved.project(Point(line.coords[-1])):
                    moved = LineString(list(moved.coords)[::-1])
                line = moved
            else:
                sh = 0.0
        axes.append((line, w["width"] - sh, attr, hash32(w["id"] & 0xFFFFFFFF) & 255, int(round(min(1.0, max(0.0, wear)) * 255))))
    if axes:
        ax_tree = shapely.STRtree([a[0] for a in axes])
        for ci in range(nx_c):
            for cj in range(ny_c):
                rect = cell_rect(ci, cj)
                if (ci, cj) not in chunks or not chunks[(ci, cj)]["surfaces"]:
                    continue
                big = rect.buffer(AXIS_MARGIN, join_style="mitre")
                for h in np.sort(ax_tree.query(big, predicate="intersects")):     # (in their own order: split_lines)
                    line = axes[h][0]
                    g = line.intersection(big)
                    for q in getattr(g, "geoms", [g]):
                        if q.geom_type != "LineString" or q.length < 0.5:
                            continue
                        s0, s1 = line.project(Point(q.coords[0])), line.project(Point(q.coords[-1]))
                        if s1 < s0:
                            q, s0 = LineString(list(q.coords)[::-1]), s1
                        chunks[(ci, cj)]["axes"].append((q, *axes[h][1:], s0))
    stats["axes"] = sum(len(c.get("axes", [])) for c in chunks.values())

    for b in bridges + rail_up:
        mid = b["line"].interpolate(0.5, normalized=True)
        ci, cj = int((mid.x - DETAIL[0]) // CHUNK), int((mid.y - DETAIL[1]) // CHUNK)
        if 0 <= ci < nx_c and 0 <= cj < ny_c:
            chunks[(ci, cj)]["bridges"].append(b)
    for f in furn:
        ci, cj = int((f[1] - DETAIL[0]) // CHUNK), int((f[2] - DETAIL[1]) // CHUNK)
        if 0 <= ci < nx_c and 0 <= cj < ny_c:
            chunks[(ci, cj)]["furniture"].append(f)
    for s_ in spans:
        mx, my = (s_[1] + s_[3]) / 2, (s_[2] + s_[4]) / 2
        ci, cj = int((mx - DETAIL[0]) // CHUNK), int((my - DETAIL[1]) // CHUNK)
        if 0 <= ci < nx_c and 0 <= cj < ny_c:
            chunks[(ci, cj)]["spans"].append(s_[1:])

    write_edit_index(ways, att=attached)
    # the main roads as the stage left them, for the audit and the tools (tools/roads/audit.py): not packed
    ways_meta = [{"id": w["id"], "name": w["name"], "cls": w["cls"], "lanes": w["lanes"], "oneway": w["oneway"], "width": w["width"],
                  "w_tag": w.get("w_tag", False), "bridge": w["bridge"], "roundabout": w["roundabout"], "ids": [int(i) for i in w["ids"]],
                  "median_gap": w.get("median_gap"), "partner": ways[w["partner"]]["id"] if "partner" in w else None, "line": w["line"]}
                 for w in ways if w["cls"] in MAJOR or w["cls"] in (4, 9)]
    out = {"chunks": dict(chunks), "stats": dict(stats), "classifier": cv, "cut_areas": cut["areas"] + cut["earth"], "ways": ways_meta,
           "surface_sources": dict(src_counts), "materials": {int(k): v for k, v in mat_counts.items()},
           "furniture_counts": {k: v for k, v in fc.items() if v}, "barriers": median_walls}
    with open(STAGE / "roads.pkl", "wb") as f:
        pickle.dump(out, f, protocol=pickle.HIGHEST_PROTOCOL)
    print(f"roads: {len(chunks)} chunks with road data, {dict(stats)} in {time.time() - t0:.0f} s", file=sys.stderr)


if __name__ == "__main__":
    run()
