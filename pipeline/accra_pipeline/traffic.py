"""Stage: the lane graph for the traffic and street-life simulation (wasm/accra-sim, src/workers/sim.worker.ts).

    uv run python -m accra_pipeline.traffic            (after `roads`; needs its inputs, not its outputs)

public/data/v1/traffic.bin (gzip): every drivable carriageway as built (after the roads stage has placed the dual
carriageways, opened the medians and laid the cuttings), cut at the nodes where roads meet, with what a vehicle or a
pedestrian needs to use it: lanes each way, widths, the paved shoulder, sidewalks and kerbs each side, where it is a
deck (absolute heights) and where it lies on the ground (the runtime's own terrain gives the height, so wheels meet
the drawn road), the signal approach that controls each end (timing from signals.json, the same numbers the signal
heads are drawn from) and the stop line's distance, marked crossings, the stalls and stops people stand at, open
ground where birds gather, the verge spots where cars stand parked, the points and links people walk on away from
the roads (parks, beaches, markets, yards, home compounds), and the activity map: how busy each part of the city is,
on foot and on wheels, as two multipliers on the simulation's own densities.

The roads stage keeps none of this: its ways live inside `roads.run()`. Rather than run it for its side effects (it
rewrites roads.pkl, grade.bin, signals.json and the Blender sites other sessions are working from), this stage runs it
with the writers taken out and stops it once the roads are placed and the elevations solved, about a third of the way
in. Nothing shared is written.

Everything the runtime would otherwise have to search for is settled here, where the whole city is in reach: a parked
car is clear of every roof, wall, gate, pole, drain, other road and junction, a wander point of roofs, walls, traffic
and water, and a link can be walked in a straight line. The checks run on the positions as written (decimetres, 1/256
turn), so they hold for what the runtime reads. Positions are in local metres, x east and y north.

Layout (little-endian), after gunzip:
  'ATRF' u32 version (3), u32 counts[11]: nodes, edges, points, deck edges, approaches, crossings, spots, bird spots,
             parking, wander points, wander links
  f32 amber, f32 allRed                                                                          (60 bytes so far)
  nodes      f32 x, y
  edges      32 bytes each (EDGE below; `built` is the building coverage round the road, 255 = half the ground;
             `nowalk` the sides nobody walks, their walking line over another road: bit 0 left, bit 1 right; and
             the sides with an open drain or a ditch: bit 2 left, bit 3 right)
  first      i32 x, y per edge (dm): its first point
  delta      i16 dx, dy per further point (dm)
  deck z     per deck edge in edge order: i16 per point, cm above datum, -32768 = on the ground
             (padded with one i16 0 when the count is odd)
  approaches f32 cycle, green start (offset applied), green length
  crossings  u32 edge, f32 metres along it
  spots      i32 x, y (dm), u8 heading (1/256 turn, clockwise from north), u8 kind, u16 0
  birds      i32 x, y (dm), u8 kind, u8[3] 0
  parking    i32 x, y (dm): the centre of a 4.8 x 2.0 m car on the verge, u8 heading (1/256 turn, clockwise from
             north: the way the car faces, along its road), u8 0, u8 how full a car park of its own is kept (of
             255; 0: a verge, filled as busy as its street is: beach.py's car park), u8 0. In 500 m chunk order (row by row from the
             south-west corner of the detail domain, west to east), so a chunk's cars are one run of the list
  wander     i32 x, y (dm), u8 kind (0 grass, 1 beach, 2 market or bus station, 3 a yard of a school, place of
             worship or car park, 4 a home compound's yard), u8[3] 0. In chunk order like the parked cars; within
             a chunk the points of one area or compound are consecutive
  links      u32 a, b: two wander points of the same area or compound that can be walked between in a straight
             line; a < b, sorted by (a, b), no duplicates
  activity   (version 3) u16 gw, u16 gh, f32 x0, f32 y0, f32 cell: 16 bytes, the grid's size in cells, its south-west
             corner and its cell in metres (the detail domain in 200 m cells: 160 x 100); then gw * gh bytes for
             people on foot and gw * gh bytes for vehicles, rows from the south (y0) northwards, each row west to
             east. A byte is a multiplier in sixteenths on what the simulation would put there by road class and
             building coverage alone: 16 = the city's ordinary level, 0 = nobody, 48 = three times. People go to 64,
             vehicles to 48. The runtime reads it between the cells' centres (graph.rs activity())

The activity map (activity() below) is an estimate from what is mapped, not a count. People on foot: who lives there
(the buildings, as households, fewer where the houses have pools), the markets and lorry stations (the heaviest, and
they spread furthest), and the trade, schools, churches and stops round about. Vehicles: how loaded an area's main
roads are in a small trip model over the lane graph (_through()), with the markets, stations and trade at a wider
spread and a base that falls away where nothing is built. OpenStreetMap's tagging of shops is thorough in a few
districts and thin in most, so tagged buildings count up to a ceiling and the map leans on buildings and roads.
"""
from __future__ import annotations

import gzip
import json
import math
import pickle
import struct
import sys
import time
from collections import Counter, defaultdict
from types import SimpleNamespace

import numpy as np
import shapely
import shapely.ops
from scipy import ndimage
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point

from . import cuts, drape, roads, stormdrains
from .common import hash32
from .fetch import CACHE
from .frame import CHUNK, DETAIL, in_region, region_overlaps
from .roads import ELEV_T, STAGE

VERSION = 3
OUT = CACHE.parent.parent / "public" / "data" / "v1" / "traffic.bin"
DRIVE = set(range(0, 14))                                   # motorway .. service (roads.CLS)
NO_SERVICE = {"parking_aisle", "driveway", "drive-through", "emergency_access"}
# edge flags
F_ONEWAY, F_ROUNDABOUT, F_DECK, F_HIGH, F_PAVED, F_STUB, F_KERB_L, F_KERB_R = 1, 2, 4, 8, 16, 32, 64, 128
EDGE = struct.Struct("<IIIHBBBBBBBBHHHHBB")                 # a b p0 pn cls flags lanesF lanesB hw sh swL swR sigF sigB sigSF sigSB built nowalk (bit 0 left, 1 right)
assert EDGE.size == 32
# spot kinds (src/workers/sim.worker.ts mirrors them)
SPOT_STALL, SPOT_KIOSK, SPOT_STOP, SPOT_SHELTER = 0, 1, 2, 3
FURN_SPOT = {14: SPOT_KIOSK, 15: SPOT_KIOSK, 16: SPOT_STALL, 10: SPOT_STOP, 11: SPOT_SHELTER}
BIRD_GRASS, BIRD_BEACH, BIRD_MARKET, BIRD_YARD = 0, 1, 2, 3

# ---- parked cars (parking()): a car is a rectangle along its road, its centre PARK_OFF beyond the carriageway's edge
PARK_CLS = {4, 9, 10, 11, 12, 13}                           # tertiary and its link, unclassified, residential, living street, service
PARK_DRAINS = {roads.D_NONE}                                # the drains a car may stand over: none (add roads.D_SLAB to park on covered ones)
OPEN_DRAINS = {roads.D_OPEN, roads.D_DITCH}                 # the drains nobody walks along in (EDGE nowalk bits 2, 3)
PARK_LEN, PARK_WID, PARK_OFF, PARK_GROW = 4.8, 2.0, 1.3, 0.4
PARK_STEP, PARK_END, PARK_MIN = 6.5, 12.0, 40.0             # between candidates, kept free at each end, shortest edge
PARK_BLOCK = 9                                              # of every 9 candidates one run of 2 to 4 is kept: a third
PARK_NEAR = 8.0                                             # from a stall, kiosk, stop or marked crossing
PARK_OWN = 0.15                                             # a car may come this close to its own carriageway (0.3 on a straight)
PARK_CAP = 60000
# ---- wander points and links (wander())
W_GRASS, W_BEACH, W_MARKET, W_YARD, W_HOME = 0, 1, 2, 3, 4
WANDER_TAGS = {("amenity", "marketplace"): W_MARKET, ("amenity", "bus_station"): W_MARKET,
               ("natural", "beach"): W_BEACH, ("natural", "sand"): W_BEACH,
               ("leisure", "park"): W_GRASS, ("leisure", "pitch"): W_GRASS, ("leisure", "playground"): W_GRASS,
               ("landuse", "grass"): W_GRASS, ("landuse", "recreation_ground"): W_GRASS, ("natural", "grassland"): W_GRASS,
               ("amenity", "school"): W_YARD, ("amenity", "place_of_worship"): W_YARD, ("amenity", "parking"): W_YARD}
WANDER_STEP = {W_GRASS: 14.0, W_BEACH: 14.0, W_MARKET: 9.0, W_YARD: 14.0}
WANDER_JITTER = 1.7                                         # each way: two neighbours 14 m apart stay inside WANDER_LINK
WANDER_AREA_MAX, WANDER_AREA_MIN = 60, 80.0                 # points per area at most; an area over this many m2 gets at least one
WANDER_GROUPS = 4                                           # an area with more than its maximum keeps this many clusters of points
WANDER_CLEAR, WANDER_ROAD, WANDER_APART = 1.2, 2.0, 2.0     # from roofs and walls, from a carriageway's edge, from one another
WANDER_SHORE = 6.0                                          # up the beach from the waterline
WANDER_LINK, WANDER_LINK_CLEAR, WANDER_LINK_ROAD, WANDER_NEIGH = 18.0, 0.8, 0.5, 4
WANDER_CAP, WANDER_LINK_CAP = 60000, 150000
HOME_TYPES = {1, 2, 3, 4}                                   # typology.TYP: compound, bungalow, villa, block
HOME_ONE_IN = 10                                            # compounds that get people in the yard
HOME_OUT = (2.5, 4.0)                                       # how far out from the house wall they stand
HOME_SIDES = 4                                              # the longest sides tried, longest first
ADD_GZIP = 1.3e6                                            # what parking and wandering may add to the download
PARK_REC = np.dtype([("x", "<i4"), ("y", "<i4"), ("h", "u1"), ("z", "u1"), ("p", "<u2")])
WANDER_REC = np.dtype([("x", "<i4"), ("y", "<i4"), ("k", "u1"), ("z", "u1", (3,))])
assert PARK_REC.itemsize == 12 and WANDER_REC.itemsize == 12
M32 = 0xFFFFFFFF
# ---- the activity map (activity()): how busy each part of the city is, on foot and on wheels
ACT_HEAD = struct.Struct("<HHfff")                          # gw gh x0 y0 cell
assert ACT_HEAD.size == 16
ACT_CELL, ACT_SUB = 200.0, 4                                # the map's cell (m), and the working cells across one (50 m)
ACT_ONE, ACT_PED_MAX, ACT_VEH_MAX = 16, 64, 48              # a byte is a multiplier in sixteenths; what each map may reach
ACT_VEH_MAIN = 6                                            # the least a vehicle reads on a road of class tertiary or above
ACT_SEA = 12                                                # terrain.LC_SEA: water joined to the open sea
# what draws people, by OSM tag: its weight, and its kind. A hub (a market, a lorry station) spreads furthest and
# weighs most; trade draws vehicles as well as people; the rest people only. One thing counts once, at its heaviest tag
A_HUB, A_TRADE, A_FOOT, A_TAGGED = 0, 1, 2, 3
ACT_AMENITY = {
    "marketplace": (10.0, A_HUB), "bus_station": (6.0, A_HUB), "taxi": (2.0, A_HUB),
    "bank": (1.2, A_TRADE), "atm": (0.4, A_TRADE), "bureau_de_change": (0.6, A_TRADE), "mobile_money_agent": (0.6, A_TRADE),
    "money_transfer": (0.6, A_TRADE), "post_office": (0.8, A_TRADE), "pharmacy": (1.0, A_TRADE), "clinic": (1.0, A_TRADE),
    "doctors": (0.6, A_TRADE), "dentist": (0.5, A_TRADE), "hospital": (3.0, A_TRADE), "restaurant": (1.0, A_TRADE),
    "fast_food": (1.2, A_TRADE), "cafe": (0.8, A_TRADE), "bar": (0.8, A_TRADE), "pub": (0.8, A_TRADE), "nightclub": (1.0, A_TRADE),
    "food_court": (2.0, A_TRADE), "ice_cream": (0.5, A_TRADE), "fuel": (0.8, A_TRADE), "car_wash": (0.3, A_TRADE),
    "cinema": (2.0, A_TRADE), "theatre": (1.5, A_TRADE), "casino": (0.5, A_TRADE), "courthouse": (1.0, A_TRADE),
    "events_venue": (1.0, A_TRADE),
    "school": (1.5, A_FOOT), "kindergarten": (0.7, A_FOOT), "college": (2.0, A_FOOT), "university": (2.5, A_FOOT),
    "library": (0.8, A_FOOT), "place_of_worship": (1.0, A_FOOT), "community_centre": (1.0, A_FOOT), "police": (0.5, A_FOOT),
    "internet_cafe": (0.6, A_FOOT), "water_point": (0.4, A_FOOT), "toilets": (0.3, A_FOOT)}
ACT_SHOP = {"mall": 8.0, "supermarket": 3.0, "department_store": 3.0, "wholesale": 2.0, "kiosk": 0.3}     # any other shop: 1
ACT_TOURISM = {"hotel": 0.6, "guest_house": 0.3, "hostel": 0.4, "attraction": 1.0, "museum": 1.0}
ACT_BUILDING = {"commercial": 0.6, "retail": 1.5, "commercial;residential": 0.5, "residential;commercial": 0.5, "kiosk": 0.3,
                "office": 0.8, "supermarket": 3.0, "hotel": 0.6, "public": 0.5, "government": 0.5}
# an area so tagged: this much per hectare, laid evenly over it (on top of what its tags weigh at its middle)
ACT_AREA = {("amenity", "marketplace"): (6.0, A_HUB), ("amenity", "bus_station"): (4.0, A_HUB),
            ("landuse", "retail"): (1.5, A_TRADE), ("landuse", "commercial"): (1.0, A_TRADE), ("amenity", "hospital"): (1.0, A_TRADE),
            ("amenity", "college"): (0.6, A_FOOT), ("amenity", "school"): (0.5, A_FOOT), ("amenity", "university"): (0.35, A_FOOT),
            ("leisure", "stadium"): (0.6, A_FOOT), ("landuse", "industrial"): (0.3, A_FOOT), ("natural", "beach"): (0.5, A_FOOT)}
# grounds behind a gate (a campus, a school, a barracks): their own roads carry little
ACT_GROUNDS = {("amenity", "university"), ("amenity", "college"), ("amenity", "school"), ("landuse", "military"), ("landuse", "education")}
ACT_SPOT = {SPOT_STALL: 0.12, SPOT_KIOSK: 0.12}             # the roads stage's own stalls and kiosks: light, they follow a rule
ACT_TAGGED_TOP = 0.6                                        # per hectare: what tagged buildings may add (mapped street by street in a few districts only)
ACT_TRADE_TOP = 1.5                                         # per hectare: where the pull of trade, schools and stops levels off
# the spread (m) of: homes and trade on foot; hubs on foot; the pools that mark a district of cars; the main roads'
# load; everything on wheels
ACT_S_FOOT, ACT_S_HUB, ACT_S_POOL, ACT_S_LOAD, ACT_S_WIDE = 175.0, 300.0, 400.0, 200.0, 500.0
ACT_BUILT = 0.05                                            # coverage from which a cell counts as built up (the median such cell reads 16)
ACT_P_HOME, ACT_P_HUB, ACT_P_TRADE = 16.0, 26.0, 16.0       # people on foot: the weight of who lives there, the hubs, the trade
ACT_V_BASE, ACT_V_LOAD, ACT_V_HUB, ACT_V_TRADE, ACT_V_TALL = 18.0, 9.0, 16.0, 8.0, 6.0      # vehicles: built-up base, main roads' load, hubs, trade, tall buildings
# ---- through traffic (_through()): trips between the city's parts, each on the fastest roads
ACT_SPEED = np.array([25.0, 19.5, 14.0, 12.5, 11.0, 11.0, 11.0, 11.0, 11.0, 11.0, 8.0, 6.5, 4.0, 3.5])   # m/s by class (veh.rs road_speed; the minor roads slower: nobody cuts through them)
ACT_TURN = np.array([0.0, 2.0, 4.0, 4.0, 4.0, 1.0, 2.0, 3.0, 3.0, 3.0, 5.0, 6.0, 8.0, 8.0])              # s lost at the end of an edge, by class
ACT_CAP = np.array([1.0, 1.0, 0.6, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.3, 0.3, 0.3, 0.3])               # what a lane carries, against a trunk road's
ACT_MAIN = 9                                                # classes up to this (tertiary and the links) are the main roads
ACT_LOAD_TOP = 3.5                                          # times the mean load: beyond it a corridor reads no busier (the one road out of a whole sector)
ACT_RUNS, ACT_DESTS, ACT_BATCH = 480, 1500, 48              # trees each way, the ends each is traced to, trees per draw of the road times
ACT_TAU, ACT_TAU_OUT = 780.0, 1500.0                        # how fast trips thin with travel time (s): within the city, to and from outside it
ACT_NOISE = 0.22                                            # each draw's spread of an edge's time (log-normal), so parallel routes share the load
ACT_OUT, ACT_OUT_REPEAT = 0.45, 3                           # the traffic of the roads leaving the domain against the city's own; the draws each is spread over
ACT_GATE = {0: 4.0, 1: 4.0, 2: 2.5, 3: 1.2, 4: 0.3}         # a road leaving the domain: its share per lane (two at most), by class
# the places the log names, to see at a glance that the maps still tell the city's districts apart
ACT_CHECK = (("Makola", 1450, -6850), ("Circle", 510, -4470), ("Kaneshie", -1796, -4872), ("Madina", 5599, 7630), ("Nima", 2326, -3290),
             ("Lapaz", -3200, -360), ("Tetteh Quarshie", 4930, 1470), ("Cantonments", 5623, -2858), ("Legon campus", 3650, 4650),
             ("Weija", -12263, -3402))


def _h32(x) -> np.ndarray:
    """common.hash32 over an array."""
    x = np.asarray(x).astype(np.uint64) & np.uint64(M32)
    x ^= x >> np.uint64(16)
    x = (x * np.uint64(0x7FEB352D)) & np.uint64(M32)
    x ^= x >> np.uint64(15)
    x = (x * np.uint64(0x846CA68B)) & np.uint64(M32)
    x ^= x >> np.uint64(16)
    return x


def _hmix(salt: int, *parts) -> np.ndarray:
    """One hash of several integer arrays (each under 2^32), chained through hash32."""
    h = np.uint64(hash32(salt))
    for p in parts:
        h = _h32(h ^ (np.asarray(p).astype(np.uint64) & np.uint64(M32)))
    return h


assert [int(v) for v in _h32([0, 1, 12345, M32])] == [hash32(v) for v in (0, 1, 12345, M32)]


def _any(tree, geoms, distance: float | None = None) -> np.ndarray:
    """Which of `geoms` touch anything in the tree, or with `distance` come within it."""
    hit = np.zeros(len(geoms), bool)
    if len(geoms) and len(tree.geometries):
        q = tree.query(geoms, predicate="intersects") if distance is None else tree.query(geoms, predicate="dwithin", distance=distance)
        hit[q[0]] = True
    return hit


def _on_road(tree, hw: np.ndarray, geoms, margin: float, own=None, own_margin: float = 0.0) -> np.ndarray:
    """Which of `geoms` come within `margin` of a carriageway (a centre line widened by its half width). With `own`
    (an index into the tree per geometry) that one road counts only inside `own_margin`."""
    hit = np.zeros(len(geoms), bool)
    if not len(geoms):
        return hit
    gi, ri = tree.query(geoms, predicate="dwithin", distance=float(hw.max()) + margin)
    d = shapely.distance(geoms[gi], tree.geometries[ri])
    lim = hw[ri] + (margin if own is None else np.where(ri == own[gi], own_margin, margin))
    hit[gi[d < lim]] = True
    return hit


def _sample(a: np.ndarray, x0: float, y1: float, res: float, x, y, outside: float | None = None) -> np.ndarray:
    """Bilinear samples of a north-up grid whose cell centres start half a cell in from (x0, y1). Off the grid: the
    edge value, or `outside` when given."""
    fx, fy = (np.asarray(x) - x0) / res - 0.5, (y1 - np.asarray(y)) / res - 0.5
    ok = (fx >= 0) & (fy >= 0) & (fx <= a.shape[1] - 1) & (fy <= a.shape[0] - 1)
    fx, fy = np.clip(fx, 0, a.shape[1] - 1), np.clip(fy, 0, a.shape[0] - 1)
    i, j = np.minimum(fx.astype(np.int64), a.shape[1] - 2), np.minimum(fy.astype(np.int64), a.shape[0] - 2)
    tx, ty = fx - i, fy - j
    v = (a[j, i] * (1 - tx) + a[j, i + 1] * tx) * (1 - ty) + (a[j + 1, i] * (1 - tx) + a[j + 1, i + 1] * tx) * ty
    return v if outside is None else np.where(ok, v, outside)


def _rects(cx, cy, dx, dy, half_len: float, half_wid: float) -> np.ndarray:
    """Rectangles centred on (cx, cy), their length along the unit vector (dx, dy)."""
    ax, ay, bx, by = dx * half_len, dy * half_len, -dy * half_wid, dx * half_wid
    c = np.empty((len(cx), 5, 2))
    for k, (sa, sb) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))):
        c[:, k, 0] = cx + sa * ax + sb * bx
        c[:, k, 1] = cy + sa * ay + sb * by
    return shapely.polygons(c)


def _segments(x0, y0, x1, y1) -> np.ndarray:
    return shapely.linestrings(np.stack([np.column_stack((x0, y0)), np.column_stack((x1, y1))], axis=1))


class _Done(Exception):
    pass


def capture() -> dict:
    """The roads stage's ways as built, its node heights and its cuttings, without its outputs."""
    got: dict = {}
    solve, build = roads.solve_elevations, cuts.build
    saved = (roads.write_way_index, cuts.write, cuts.write_sites)

    def solve_(ways, *a, **k):
        r = solve(ways, *a, **k)
        got.update(ways=ways, elev=r[0], rings=r[1], ring_z=dict(r[3]))
        return r

    def build_(ways, *a, **k):
        r = build(ways, *a, **k)
        got["cut"] = r
        return r

    def stop(*a, **k):
        raise _Done

    roads.write_way_index = lambda ways: None
    roads.solve_elevations, cuts.build, cuts.write = solve_, build_, stop
    try:
        roads.run()
    except _Done:
        pass
    finally:
        roads.solve_elevations, cuts.build = solve, build
        roads.write_way_index, cuts.write, cuts.write_sites = saved
    if "cut" not in got:
        raise RuntimeError("the roads stage ended before its cuttings were built")
    return got


def _take_runs(run: np.ndarray, rank: np.ndarray, cap: int) -> np.ndarray:
    """Thinning by whole runs: the runs in the order of their hash until `cap` members are in. Lowering the cap only
    ever takes runs away, so the choice is even across the city and the same on every run of the stage."""
    if len(run) <= cap:
        return np.ones(len(run), bool)
    u, inv, cnt = np.unique(run, return_inverse=True, return_counts=True)
    rk = np.zeros(len(u), np.int64)
    rk[inv] = rank
    order = np.lexsort((u, rk))
    keep = np.zeros(len(u), bool)
    keep[order[np.cumsum(cnt[order]) <= cap]] = True
    return keep[inv]


def parking(edges: list, ob: SimpleNamespace, stats: Counter) -> dict:
    """Cars parked on the verge, just off the carriageway, as people leave them all over Accra.

    A spot is a PARK_LEN x PARK_WID m rectangle along its road, its centre PARK_OFF m beyond the carriageway's edge.
    Candidates stand every PARK_STEP m along the sides of the minor roads that have neither sidewalk nor drain (and
    are not the median of a dual carriageway), clear of both ends. Cars come in runs: of every PARK_BLOCK candidates
    along a side, one run of 2 to 4 neighbours is kept (hash32 of the edge, the side and the block), a third in all.
    A kept candidate is then dropped where its rectangle, grown by PARK_GROW, touches a roof, a compound wall or its
    gate, another road's surface (its own where the road bends into it), water or a cutting, a signalised junction, a
    pole or sign, or stands within PARK_NEAR of a stall, a kiosk, a stop or a marked crossing; none stands inside an
    aerodrome. Returns every survivor with the run it belongs to and the run's place in the order the caps take runs
    in (_take_runs)."""
    E, S = [], []
    for ei, e in enumerate(edges):
        if e["cls"] not in PARK_CLS or e["z"] is not None or e["flags"] & (F_ROUNDABOUT | F_HIGH) or e["len"] < PARK_MIN:
            continue
        sides = [side for side, sw, dr in ((1, e["swL"], e["drL"]), (-1, e["swR"], e["drR"]))
                 if sw == 0 and dr in PARK_DRAINS and e["med"] != side]
        if sides:
            stats["park_road_m"] += e["len"]
            stats[f"park_road_m_{e['cls']}"] += e["len"]
        for side in sides:
            E.append(ei); S.append(side)
            stats["park_side_m"] += e["len"]
    E, S = np.array(E, np.int64), np.array(S, np.int64)
    L = np.array([edges[i]["len"] for i in E])
    n = np.floor((L - 2 * PARK_END) / PARK_STEP).astype(np.int64) + 1
    rep = np.repeat(np.arange(len(E)), n)
    k = np.arange(int(n.sum())) - (np.cumsum(n) - n)[rep]                       # candidate number along its side
    ce, cs = E[rep], S[rep]
    s = ((L - (n - 1) * PARK_STEP) / 2)[rep] + k * PARK_STEP                    # centred between the two free ends
    stats["park_candidates"] = len(k)

    # runs and gaps: the candidates of a side in blocks of PARK_BLOCK (from a phase of the side's own, so short edges
    # get their share); each block keeps positions [at, at + len), at >= 1, so two runs never join
    es = ce * 2 + (cs < 0)
    kk = k + (_hmix(1, es) % np.uint64(PARK_BLOCK)).astype(np.int64)
    blk, pos = kk // PARK_BLOCK, kk % PARK_BLOCK
    hb = _hmix(2, es, blk)
    run_len = 2 + (hb % np.uint64(3)).astype(np.int64)
    run_at = 1 + ((hb >> np.uint64(8)) % (PARK_BLOCK - run_len).astype(np.uint64)).astype(np.int64)
    m = (pos >= run_at) & (pos < run_at + run_len)
    ce, cs, k, s, es, blk = ce[m], cs[m], k[m], s[m], es[m], blk[m]
    stats["park_in_runs"] = len(k)

    # where each one stands: on the chord under the car, so it lies along a bend; left of the direction is (-ty, tx)
    ln = ob.lines[ce]
    at = lambda d: shapely.get_coordinates(shapely.line_interpolate_point(ln, s + d))
    p, a, b = at(0.0), at(-PARK_LEN / 2), at(PARK_LEN / 2)
    t = b - a
    t /= np.maximum(np.hypot(t[:, 0], t[:, 1]), 1e-9)[:, None]
    off = cs * (ob.hw[ce] + PARK_OFF)
    # it faces the way traffic runs on its side (we drive on the right), one in eight the other way
    f = np.where(((cs < 0) | ob.oneway[ce]) ^ ((_hmix(3, es, k) & np.uint64(7)) == 0), 1.0, -1.0)
    hd = np.rint(np.arctan2(t[:, 0] * f, t[:, 1] * f) / (2 * math.pi) * 256).astype(np.int64) & 255
    xq, yq = np.rint((p[:, 0] - t[:, 1] * off) * 10).astype(np.int64), np.rint((p[:, 1] + t[:, 0] * off) * 10).astype(np.int64)

    # the rectangle as the runtime will read it
    cx, cy, ang = xq / 10.0, yq / 10.0, hd * (2 * math.pi / 256)
    dx, dy = np.sin(ang), np.cos(ang)
    rect = _rects(cx, cy, dx, dy, PARK_LEN / 2, PARK_WID / 2)
    grown = _rects(cx, cy, dx, dy, PARK_LEN / 2 + PARK_GROW, PARK_WID / 2 + PARK_GROW)
    alive = np.flatnonzero(in_region(cx, cy))

    def drop(why: str, hit: np.ndarray) -> None:
        nonlocal alive
        stats["park_no_" + why] = int(hit.sum())
        alive = alive[~hit]

    drop("wall", _any(ob.bar_tree, grown[alive]))
    drop("roof", _any(ob.btree, grown[alive]))
    drop("road", _on_road(ob.ctree, ob.chw, rect[alive], PARK_GROW, ce[alive], PARK_OWN))
    drop("water", _any(ob.nogo_tree, grown[alive]) | (ob.shore(cx[alive], cy[alive]) < WANDER_SHORE))
    drop("airfield", _any(ob.field_tree, grown[alive]))
    drop("signal", _any(ob.sig_tree, grown[alive]))
    drop("spot", _any(ob.spot_tree, rect[alive], PARK_NEAR))
    drop("pole", _any(ob.furn_tree, grown[alive]))
    # two cars from different roads in the same wedge of verge: the later one goes
    r = rect[alive]
    q = shapely.STRtree(r).query(r, predicate="intersects")
    q = q[:, q[0] < q[1]]
    gone = np.zeros(len(r), bool)
    for i, j in q[:, np.lexsort((q[1], q[0]))].T:
        if not gone[i]:
            gone[j] = True
    drop("overlap", gone)
    stats["park_clear"] = len(alive)
    # the order the cap takes runs in: by hash, a run the checks left one car of counting double (half as likely to stay)
    run = es[alive] * (1 << 20) + blk[alive]
    left = np.unique(run, return_inverse=True, return_counts=True)
    rank = _hmix(4, es[alive], blk[alive]).astype(np.int64) * np.where(left[2][left[1]] == 1, 2, 1)
    return {"x": xq[alive], "y": yq[alive], "h": hd[alive], "edge": ce[alive], "run": run, "rank": rank}


def wander(osm: dict, ob: SimpleNamespace, homes: np.ndarray, bkey: np.ndarray, stats: Counter) -> dict:
    """Where people are on foot away from the roads: points they stand at and straight links they walk between them.

    Areas (kinds 0 to 3, WANDER_TAGS): a triangular lattice at the kind's spacing, turned and shifted by the area's
    own seed and jittered, kept where it falls inside the polygon and the detail domain, WANDER_CLEAR from every roof
    and wall, WANDER_ROAD from every carriageway's edge, out of the water and off the aprons, runways and taxiways
    (grass inside an aerodrome is left out altogether). An area keeps at most WANDER_AREA_MAX
    points, as WANDER_GROUPS clusters well apart (so each cluster still links up); one over WANDER_AREA_MIN m2 that
    the lattice missed gets the clear point nearest its middle.

    Home compounds (kind 4): the plots themselves are not kept by the plots stage (walls.pkl holds the wall lines and
    gates), so a yard is found from the house: one compound in HOME_ONE_IN (hash of the building's key), 1 to 3 points
    HOME_OUT m out from its longest side (the next longest where that one has no room), with the same clearances and
    no wall, gate or roof between the house and the point.

    Links: each point's WANDER_NEIGH nearest neighbours of its own area or compound within WANDER_LINK m, kept where
    the straight segment stays inside the area, WANDER_LINK_CLEAR clear of roofs, walls and gates, and off every
    carriageway and all water. Returns every point (positions in dm) with its group and, for kind 4, its compound's
    hash for the cap, and the links over those points."""
    def blocked(x: np.ndarray, y: np.ndarray, green=False) -> np.ndarray:
        """`green`: which of the points are grass or beach (the grass of an airfield is no park)"""
        pts = shapely.points(x, y)
        bad = ~in_region(x, y) | (ob.shore(x, y) < WANDER_SHORE)
        bad |= _any(ob.btree, pts, WANDER_CLEAR) | _any(ob.bar_tree, pts, WANDER_CLEAR) | (green & _any(ob.field_tree, pts))
        return bad | _on_road(ob.etree, ob.hw, pts, WANDER_ROAD) | _any(ob.nogo_tree, pts, 1.0)

    # ---- areas: the lattice
    areas, ax, ay, ag = [], [], [], []
    for n_osm, (key, t, g) in enumerate(osm["areas"]):
        kind = next((v for (k, val), v in WANDER_TAGS.items() if t.get(k) == val), None)
        if kind is None or g.is_empty or "building" in t or t.get("parking") in ("underground", "multi-storey", "rooftop"):
            continue
        x0, y0, x1, y1 = g.bounds
        x0, y0, x1, y1 = max(x0, DETAIL[0]), max(y0, DETAIL[1]), min(x1, DETAIL[2]), min(y1, DETAIL[3])
        if x1 <= x0 or y1 <= y0:
            continue
        shapely.prepare(g)
        step, rng = WANDER_STEP[kind], np.random.default_rng([20261012, 1, n_osm])
        turn, ox, oy = rng.uniform(0, math.pi / 3), rng.uniform(0, step), rng.uniform(0, step)
        row, reach = step * math.sqrt(3) / 2, math.hypot(x1 - x0, y1 - y0) / 2 + 2 * step
        jj, ii = np.mgrid[-int(reach / row) - 1:int(reach / row) + 2, -int(reach / step) - 1:int(reach / step) + 2]
        u = (ii + 0.5 * (jj & 1)) * step + ox + rng.uniform(-WANDER_JITTER, WANDER_JITTER, ii.shape)
        v = jj * row + oy + rng.uniform(-WANDER_JITTER, WANDER_JITTER, ii.shape)
        x = np.rint(((x0 + x1) / 2 + u * math.cos(turn) - v * math.sin(turn)) * 10).ravel() / 10
        y = np.rint(((y0 + y1) / 2 + u * math.sin(turn) + v * math.cos(turn)) * 10).ravel() / 10
        m = (x >= x0) & (x <= x1) & (y >= y0) & (y <= y1)
        x, y = x[m], y[m]
        m = shapely.contains_xy(g, x, y)
        ax.append(x[m]); ay.append(y[m]); ag.append(np.full(int(m.sum()), len(areas), np.int64))
        areas.append((kind, g, n_osm))
    ax, ay, ag = np.concatenate(ax), np.concatenate(ay), np.concatenate(ag)
    stats["wander_areas"], stats["wander_lattice"] = len(areas), len(ax)
    green = np.array([a[0] in (W_GRASS, W_BEACH) for a in areas])
    ok = ~blocked(ax, ay, green[ag])
    ax, ay, ag = ax[ok], ay[ok], ag[ok]
    have = np.bincount(ag, minlength=len(areas))

    # ---- an area the lattice missed: the clear point nearest its middle, from a 3 m grid over it
    fx, fy, fg = [], [], []
    for a, (kind, g, n_osm) in enumerate(areas):
        if have[a] or g.area <= WANDER_AREA_MIN:
            continue
        x0, y0, x1, y1 = g.bounds
        x0, y0, x1, y1 = max(x0, DETAIL[0]), max(y0, DETAIL[1]), min(x1, DETAIL[2]), min(y1, DETAIL[3])
        c = g.representative_point()
        d = max(3.0, math.sqrt((x1 - x0) * (y1 - y0) / 40000.0))
        gx, gy = np.meshgrid(np.arange(x0 + d / 2, x1, d), np.arange(y0 + d / 2, y1, d))
        x, y = np.r_[c.x, gx.ravel()], np.r_[c.y, gy.ravel()]
        x, y = np.rint(x * 10) / 10, np.rint(y * 10) / 10
        m = shapely.contains_xy(g, x, y)
        x, y = x[m], y[m]
        o = np.argsort(np.hypot(x - c.x, y - c.y), kind="stable")[:400]
        fx.append(x[o]); fy.append(y[o]); fg.append(np.full(len(o), a, np.int64))
        stats["wander_areas_missed"] += 1
    if fx:
        fx, fy, fg = np.concatenate(fx), np.concatenate(fy), np.concatenate(fg)
        ok = np.flatnonzero(~blocked(fx, fy, green[fg]))
        ok = ok[np.r_[True, fg[ok][1:] != fg[ok][:-1]]] if len(ok) else ok       # the first clear one of each area
        ax, ay, ag = np.r_[ax, fx[ok]], np.r_[ay, fy[ok]], np.r_[ag, fg[ok]]
        o = np.argsort(ag, kind="stable")
        ax, ay, ag = ax[o], ay[o], ag[o]
        stats["wander_areas_given_one"] = len(ok)
    have = np.bincount(ag, minlength=len(areas))
    stats["wander_areas_empty"] = int(np.sum((have == 0) & np.array([g.area > WANDER_AREA_MIN for _, g, _ in areas])))
    stats["wander_area_points_uncapped"] = len(ax)

    # ---- an area with more than its share: clusters round seeds well apart, each seed with its nearest points
    keep = np.ones(len(ax), bool)
    first = np.cumsum(have) - have
    for a in np.flatnonzero(have > WANDER_AREA_MAX):
        kind, g, n_osm = areas[a]
        px, py = ax[first[a]:first[a] + have[a]], ay[first[a]:first[a] + have[a]]
        order = np.random.default_rng([20261012, 2, n_osm]).permutation(have[a])
        seeds, apart = [], 5 * WANDER_STEP[kind]
        while len(seeds) < WANDER_GROUPS and apart > WANDER_STEP[kind]:
            for i in order:
                if len(seeds) < WANDER_GROUPS and all(math.hypot(px[i] - px[j], py[i] - py[j]) >= apart for j in seeds):
                    seeds.append(int(i))
            apart *= 0.6
        taken = np.zeros(have[a], bool)
        for j in seeds:
            d = np.hypot(px - px[j], py - py[j])
            d[taken] = np.inf
            taken[np.argsort(d, kind="stable")[:WANDER_AREA_MAX // len(seeds)]] = True
        keep[first[a]:first[a] + have[a]] = taken
        stats["wander_areas_capped"] += 1
    ax, ay, ag = ax[keep], ay[keep], ag[keep]
    akind = np.array([a[0] for a in areas], np.int64)[ag]

    # ---- home compounds: out from the house's longest sides
    chosen = homes[(_hmix(5, bkey[homes]) % np.uint64(HOME_ONE_IN)) == 0]
    stats["wander_homes"], stats["wander_homes_chosen"] = len(homes), len(chosen)
    footprints = ob.btree.geometries
    cp, cr, c0, c1 = [], [], [], []                                             # compound, side rank, by the wall, the point
    for pi, bi in enumerate(chosen):
        g = footprints[bi]
        if g.geom_type != "Polygon":
            g = max(g.geoms, key=lambda q: q.area)
        ring = np.asarray(g.simplify(0.2).exterior.coords)[:, :2]
        if len(ring) < 4:
            continue
        d = np.diff(ring, axis=0)
        ln = np.hypot(d[:, 0], d[:, 1])
        out = 1.0 if np.sum(ring[:-1, 0] * ring[1:, 1] - ring[1:, 0] * ring[:-1, 1]) > 0 else -1.0     # outwards is right of a ccw ring
        h = hash32(int(bkey[bi]) ^ 0x51ED270B)
        for r, si in enumerate(np.argsort(-ln, kind="stable")[:HOME_SIDES]):
            if ln[si] < 2.0:
                break
            n = min(1 + h % 3, max(1, int(ln[si] // 3.5)))
            nx, ny = out * d[si, 1] / ln[si], -out * d[si, 0] / ln[si]
            for q in range(n):
                hq = hash32(h + 0x9E3779B9 * (1 + 4 * r + q))
                along = (q + 0.5 + ((hq & 0xFFFF) / 65536.0 - 0.5) * 0.4) / n
                far = HOME_OUT[0] + (HOME_OUT[1] - HOME_OUT[0]) * (hq >> 16) / 65536.0
                bx, by = ring[si, 0] + d[si, 0] * along, ring[si, 1] + d[si, 1] * along
                cp.append(pi); cr.append(r)
                c0.append((bx + nx * 0.3, by + ny * 0.3))
                c1.append((round((bx + nx * far) * 10) / 10, round((by + ny * far) * 10) / 10))
    cp, cr, c0, c1 = np.array(cp, np.int64), np.array(cr, np.int64), np.array(c0).reshape(-1, 2), np.array(c1).reshape(-1, 2)
    way_out = _segments(c0[:, 0], c0[:, 1], c1[:, 0], c1[:, 1])
    ok = ~(blocked(c1[:, 0], c1[:, 1]) | _any(ob.bar_tree, way_out) | _any(ob.btree, way_out))
    best = np.full(len(chosen), HOME_SIDES, np.int64)
    np.minimum.at(best, cp[ok], cr[ok])
    ok &= cr == best[cp]
    hx, hy, hg = c1[ok, 0], c1[ok, 1], len(areas) + cp[ok]
    stats["wander_home_candidates"], stats["wander_homes_with_room"] = len(cp), int(np.sum(best < HOME_SIDES))

    # ---- all of them, none within WANDER_APART of an earlier one (areas overlap: a pitch inside a school)
    x, y, grp = np.r_[ax, hx], np.r_[ay, hy], np.r_[ag, hg]
    kind = np.r_[akind, np.full(len(hx), W_HOME, np.int64)]
    xy = np.column_stack((x, y))
    gone = np.zeros(len(x), bool)
    q = cKDTree(xy).query_pairs(WANDER_APART, output_type="ndarray")
    for i, j in q[np.lexsort((q[:, 1], q[:, 0]))]:
        if not gone[i]:
            gone[j] = True
    x, y, grp, kind, xy = x[~gone], y[~gone], grp[~gone], kind[~gone], xy[~gone]
    stats["wander_too_close"] = int(gone.sum())

    # ---- links: the nearest few of the same area or compound, then only the ones that can be walked
    q = cKDTree(xy).query_pairs(WANDER_LINK, output_type="ndarray")
    q = q[grp[q[:, 0]] == grp[q[:, 1]]]
    a, b = np.r_[q[:, 0], q[:, 1]], np.r_[q[:, 1], q[:, 0]]
    d = np.hypot(*(xy[a] - xy[b]).T)
    o = np.lexsort((b, d, a))
    a, b = a[o], b[o]
    if len(a):
        new = np.r_[True, a[1:] != a[:-1]]                                      # where each point's neighbours start
        nth = np.arange(len(a)) - np.flatnonzero(new)[np.cumsum(new) - 1]
        a, b = a[nth < WANDER_NEIGH], b[nth < WANDER_NEIGH]
    links = np.unique(np.column_stack((np.minimum(a, b), np.maximum(a, b))), axis=0)
    stats["wander_links_nearest"] = len(links)
    p0, p1 = xy[links[:, 0]], xy[links[:, 1]]
    seg = _segments(p0[:, 0], p0[:, 1], p1[:, 0], p1[:, 1])
    bad = _any(ob.btree, seg, WANDER_LINK_CLEAR) | _any(ob.bar_tree, seg, WANDER_LINK_CLEAR)
    bad |= _on_road(ob.etree, ob.hw, seg, WANDER_LINK_ROAD) | _any(ob.nogo_tree, seg)
    for f in (0.25, 0.5, 0.75):
        bad |= ob.shore(p0[:, 0] + (p1[:, 0] - p0[:, 0]) * f, p0[:, 1] + (p1[:, 1] - p0[:, 1]) * f) < WANDER_SHORE / 2
    g_of = grp[links[:, 0]]
    in_area = g_of < len(areas)
    polys = np.array([a[1] for a in areas], dtype=object)
    bad[in_area] |= ~shapely.covers(polys[g_of[in_area]], seg[in_area])
    links = links[~bad]
    rank = np.zeros(len(x), np.int64)
    home = kind == W_HOME
    rank[home] = _hmix(6, bkey[chosen[grp[home] - len(areas)]]).astype(np.int64)
    return {"x": np.rint(x * 10).astype(np.int64), "y": np.rint(y * 10).astype(np.int64), "kind": kind, "grp": grp, "rank": rank,
            "links": links}


def _act_weight(t: dict) -> tuple[float, int]:
    """What one tagged thing (a point, a building, an area's middle) adds to the activity round it, and its kind."""
    best = ACT_AMENITY.get(t.get("amenity"), (0.0, A_FOOT))
    more = []
    if "shop" in t:
        more.append((ACT_SHOP.get(t["shop"], 1.0), A_TRADE))
    if "office" in t:
        more.append((0.8, A_TRADE))
    more.append((ACT_TOURISM.get(t.get("tourism"), 0.0), A_TRADE))
    more.append((ACT_BUILDING.get(t.get("building"), 0.0), A_TRADE))
    if t.get("public_transport") == "station":
        more.append((4.0, A_HUB))
    if t.get("highway") == "bus_stop":
        more.append((0.7, A_FOOT))
    if t.get("railway") == "station" or t.get("leisure") in ("stadium", "sports_centre"):
        more.append((1.0, A_FOOT))
    for m in more:
        if m[0] > best[0]:
            best = m
    return best


def _splat(x, y, w, cell: float) -> np.ndarray:
    """Sums of `w` at (x, y) over a grid of `cell` m on the detail domain, rows from the south."""
    gw, gh = int(round((DETAIL[2] - DETAIL[0]) / cell)), int(round((DETAIL[3] - DETAIL[1]) / cell))
    x, y = np.asarray(x, np.float64), np.asarray(y, np.float64)
    i, j = np.floor((x - DETAIL[0]) / cell).astype(np.int64), np.floor((y - DETAIL[1]) / cell).astype(np.int64)
    ok = (i >= 0) & (i < gw) & (j >= 0) & (j < gh)
    return np.bincount(j[ok] * gw + i[ok], weights=np.broadcast_to(np.asarray(w, np.float64), x.shape)[ok], minlength=gw * gh).reshape(gh, gw)


def _along(edges: list, step: float):
    """Points no more than `step` m apart along every edge: x, y, the edge, and the metres of road each stands for."""
    n = np.array([len(e["pts"]) for e in edges])
    P = np.concatenate([np.asarray(e["pts"], np.float64)[:, :2] for e in edges])
    eid = np.repeat(np.arange(len(edges)), n)
    seg = np.flatnonzero(eid[1:] == eid[:-1])
    a, d = P[seg], P[seg + 1] - P[seg]
    ln = np.hypot(d[:, 0], d[:, 1])
    m = np.maximum(1, np.ceil(ln / step)).astype(np.int64)
    rep = np.repeat(np.arange(len(seg)), m)
    f = (np.arange(len(rep)) - (np.cumsum(m) - m)[rep] + 0.5) / m[rep]
    return a[rep, 0] + d[rep, 0] * f, a[rep, 1] + d[rep, 1] * f, eid[seg][rep], (ln / m)[rep]


def _act_at(m: np.ndarray, x: float, y: float) -> float:
    """A map's value at a point as the runtime reads it (graph.rs activity()): between the cells' centres."""
    fx = min(max((x - DETAIL[0]) / ACT_CELL - 0.5, 0.0), m.shape[1] - 1.001)
    fy = min(max((y - DETAIL[1]) / ACT_CELL - 0.5, 0.0), m.shape[0] - 1.001)
    i, j = int(fx), int(fy)
    tx, ty = fx - i, fy - j
    return float((m[j, i] * (1 - tx) + m[j, i + 1] * tx) * (1 - ty) + (m[j + 1, i] * (1 - tx) + m[j + 1, i + 1] * tx) * ty)


def _through(edges: list, nodes: np.ndarray, prod: np.ndarray, attr: np.ndarray, stats: Counter) -> np.ndarray:
    """Vehicles through every edge, from a small trip model.

    Trips start in proportion to `prod` and end in proportion to `attr` (both per map cell, shared among the cell's
    nodes), thinning with travel time (exp(-t / ACT_TAU)); the roads that leave the domain bring and take ACT_OUT of
    the city's own trips between them, in proportion to their class and lanes. Each trip takes the fastest way over
    the lane graph (one-way streets respected; an edge's time is its length at its class's speed, slower unpaved, and
    a few seconds at its end). The times are drawn afresh (log-normal, ACT_NOISE) for each batch of trees, so parallel
    routes share the load. Half the trees are grown from where trips start, half back from where they end, so both
    carriageways of a dual road are loaded. A tree is traced to ACT_DESTS sampled ends, not to every node. Seeded:
    the same on every run."""
    rng = np.random.default_rng([20261012, 7])
    N, E = len(nodes), len(edges)
    a, b = np.array([e["a"] for e in edges], np.int64), np.array([e["b"] for e in edges], np.int64)
    cls, fl = np.array([e["cls"] for e in edges], np.int64), np.array([e["flags"] for e in edges], np.int64)
    ln, lanes = np.array([e["len"] for e in edges]), np.array([e["lanesF"] for e in edges], np.float64)      # lanes: one way
    t = ln / (ACT_SPEED[cls] * np.where(fl & F_PAVED, 1.0, 0.6)) + ACT_TURN[cls]
    # arcs: every edge forwards, and backwards unless it is one-way; of two arcs between the same nodes the faster stays
    two, ok = (fl & F_ONEWAY) == 0, a != b
    u, v, ae = np.r_[a[ok], b[ok & two]], np.r_[b[ok], a[ok & two]], np.r_[np.flatnonzero(ok), np.flatnonzero(ok & two)]
    o = np.lexsort((ae, t[ae], v, u))
    u, v, ae = u[o], v[o], ae[o]
    first = np.r_[True, (u[1:] != u[:-1]) | (v[1:] != v[:-1])]
    u, v, ae = u[first], v[first], ae[first]
    key = u * N + v                                                              # ascending: an arc is found by its two nodes
    # where trips start and end: the nodes of the one network every road is part of, each with its cell's share
    _, lab = connected_components(csr_matrix((np.ones(len(u)), (u, v)), shape=(N, N)), directed=True, connection="strong")
    main = lab == np.argmax(np.bincount(lab))
    gh, gw = prod.shape
    ci = np.floor((nodes[:, 0] - DETAIL[0]) / ACT_CELL).astype(np.int64)
    cj = np.floor((nodes[:, 1] - DETAIL[1]) / ACT_CELL).astype(np.int64)
    inside = main & (ci >= 0) & (ci < gw) & (cj >= 0) & (cj < gh)
    cell = np.where(inside, cj * gw + ci, 0)
    per = np.bincount(cell[inside], minlength=gh * gw)

    def share(m: np.ndarray) -> np.ndarray:
        p = np.where(inside, m.ravel()[cell] / np.maximum(per[cell], 1), 0.0)
        return p / p.sum()

    p_prod, p_attr = share(prod), share(attr)
    # the roads that leave the domain: where one ends outside it, traffic comes in (the node has a way on) or goes
    # out (it has a way to it)
    deg = np.bincount(np.r_[a, b], minlength=N)
    outside = ~in_region(nodes[:, 0], nodes[:, 1])
    pull = np.zeros(N)
    for ends in (a, b):
        m = (deg[ends] == 1) & outside[ends] & (cls <= 4)
        pull[ends[m]] = np.array([ACT_GATE[c] for c in cls[m]]) * np.minimum(lanes[m], 2.0)
    g_in = np.flatnonzero((pull > 0) & (np.bincount(u, minlength=N) > 0))
    g_out = np.flatnonzero((pull > 0) & (np.bincount(v, minlength=N) > 0))
    stats["act_gates_in"], stats["act_gates_out"] = len(g_in), len(g_out)
    w_in, w_out = pull[g_in] / max(pull[g_in].sum(), 1e-9), pull[g_out] / max(pull[g_out].sum(), 1e-9)
    # the trees: (node, grown backwards?, trips, tau). A tree from where trips start is traced to where they end,
    # and a tree grown backwards from where they end to where they start
    runs = [(int(n), 0, 1.0, ACT_TAU) for n in rng.choice(N, ACT_RUNS, p=p_prod)]
    runs += [(int(n), 1, 1.0, ACT_TAU) for n in rng.choice(N, ACT_RUNS, p=p_attr)]
    for _ in range(ACT_OUT_REPEAT):
        runs += [(int(n), 0, ACT_OUT * ACT_RUNS * w / ACT_OUT_REPEAT, ACT_TAU_OUT) for n, w in zip(g_in, w_in)]
        runs += [(int(n), 1, ACT_OUT * ACT_RUNS * w / ACT_OUT_REPEAT, ACT_TAU_OUT) for n, w in zip(g_out, w_out)]
    runs = [runs[i] for i in rng.permutation(len(runs))]
    # the ends a tree is traced to: the sampled ones, one trip's worth each, and the gates
    ends = [(np.r_[rng.choice(N, ACT_DESTS, p=p_attr), g_out], np.r_[np.ones(ACT_DESTS), ACT_OUT * ACT_DESTS * w_out]),
            (np.r_[rng.choice(N, ACT_DESTS, p=p_prod), g_in], np.r_[np.ones(ACT_DESTS), ACT_OUT * ACT_DESTS * w_in])]
    flow = np.zeros(E)
    for b0 in range(0, len(runs), ACT_BATCH):
        batch = runs[b0:b0 + ACT_BATCH]
        tt = (t * np.exp(ACT_NOISE * rng.standard_normal(E)))[ae]
        for back in (0, 1):
            R = [r for r in batch if r[1] == back]
            if not R:
                continue
            src, trips, tau = np.array([r[0] for r in R]), np.array([r[2] for r in R]), np.array([r[3] for r in R])
            dist, pred = dijkstra(csr_matrix((tt, (v, u) if back else (u, v)), shape=(N, N)), directed=True, indices=src, return_predecessors=True)
            dn, dw = ends[back]
            w = dw[None, :] * np.exp(-dist[:, dn] / tau[:, None])                # an end out of reach: exp(-inf) = 0
            w[dn[None, :] == src[:, None]] = 0.0
            w *= (trips / np.maximum(w.sum(1), 1e-300))[:, None]
            bi, di = np.nonzero(w > 2e-5 * trips[:, None])                       # the faintest are not traced
            cur, ww = dn[di], w[bi, di]
            acc = np.zeros(len(R) * N)                                           # per tree and node: the trips over the tree's link into it
            while len(cur):
                p = pred[bi, cur]
                m = p >= 0
                bi, cur, ww, p = bi[m], cur[m], ww[m], p[m]
                np.add.at(acc, bi * N + cur, ww)
                cur = p
            k = np.flatnonzero(acc)
            c = k % N
            p = pred[k // N, c].astype(np.int64)
            flow += np.bincount(ae[np.searchsorted(key, c * N + p if back else p * N + c)], weights=acc[k], minlength=E)
    stats["act_trees"] = len(runs)
    return flow


def activity(edges: list, nodes: np.ndarray, osm: dict, spots: list, sea: np.ndarray | None, stats: Counter) -> tuple[np.ndarray, np.ndarray]:
    """How busy each part of the city is: two maps of ACT_CELL m cells over the detail domain, rows from the south, as
    multipliers in sixteenths (ACT_ONE = the city's ordinary level) on what the simulation puts on a road by its class
    and the buildings round it. `sea`: the open sea on a north-up grid over the domain, or None.

    Everything is first laid on a grid of 50 m and spread with a Gaussian; a spread is the mean over the land round a
    cell, so a district on the shore is not thinned by the sea beside it.

    People on foot = ACT_P_HOME x who lives there + ACT_P_HUB x hubs ^ 0.8 + ACT_P_TRADE x trade, then scaled so the
    median built-up cell reads ACT_ONE.
      who lives there: buildings per hectare x coverage against the median built-up cell's, to the power 0.3 above it
          and 0.6 below (Nima and Chorkor come to about 1.8, a district of villas to 0.5), plus a little for floors in
          buildings of three storeys and more (offices, flats), all cut by up to 0.7 where swimming pools are mapped:
          there people drive.
      hubs: markets and lorry stations per hectare (ACT_AMENITY, ACT_AREA), spread ACT_S_HUB m: the streets round a
          market are the market.
      trade: banks, chop bars, pharmacies, fuel stations, schools, churches, stops and the like per hectare, spread
          ACT_S_FOOT m; tagged buildings (shops, "commercial") up to ACT_TAGGED_TOP, because they are mapped in a few
          districts only; the roads stage's stalls and kiosks; and the frontage of main roads where it is built up.
          It levels off at ACT_TRADE_TOP, so one thoroughly mapped district does not outrank a market.

    Vehicles = ACT_V_BASE x built-up base + ACT_V_LOAD x min(load, ACT_LOAD_TOP) ^ 0.8 + ACT_V_HUB x hubs ^ 0.7 + ACT_V_TRADE x trade
    + ACT_V_TALL x tall buildings, the last three spread ACT_S_WIDE m, scaled so the median built-up cell with a road
    reads ACT_ONE.
      base: coverage / (coverage + 0.2): nothing on open land. Less in the densest quarters of small houses (narrow
          lanes, few cars) and inside the grounds of campuses, schools and barracks.
      load: the trips of _through() per lane on the main roads (ACT_MAIN) against what a lane of the class carries
          (ACT_CAP) and against the city's mean, as the root mean square over the main roads within about ACT_S_LOAD
          m, fading beyond: the corridors, the interchanges, the roads out of the city.
    A cell with a main road in it or beside it holds at least ACT_VEH_MAIN; the open sea holds 0."""
    t0 = time.time()
    sub = ACT_CELL / ACT_SUB
    gw, gh = int(round((DETAIL[2] - DETAIL[0]) / ACT_CELL)), int(round((DETAIL[3] - DETAIL[1]) / ACT_CELL))
    ha = sub * sub / 1e4                                                         # hectares in a working cell
    sat = lambda m, top: m / (1 + m / top)
    coarse = lambda m: m.reshape(gh, ACT_SUB, gw, ACT_SUB).mean((1, 3))
    plain = lambda m, sigma: ndimage.gaussian_filter(np.asarray(m, np.float64), sigma / sub, mode="reflect", truncate=3.0)
    land = np.ones((gh * ACT_SUB, gw * ACT_SUB))
    if sea is not None:                                                          # the share of each working cell that is land, from 5 x 5 points in it
        ix = ((np.arange(gw * ACT_SUB * 5) + 0.5) * (sub / 5) / ((DETAIL[2] - DETAIL[0]) / sea.shape[1])).astype(np.int64)
        jy = ((DETAIL[3] - DETAIL[1] - (np.arange(gh * ACT_SUB * 5) + 0.5) * (sub / 5)) / ((DETAIL[3] - DETAIL[1]) / sea.shape[0])).astype(np.int64)
        land = 1.0 - sea[np.clip(jy, 0, sea.shape[0] - 1)][:, np.clip(ix, 0, sea.shape[1] - 1)].reshape(gh * ACT_SUB, 5, gw * ACT_SUB, 5).mean((1, 3))
    shore: dict = {}

    def blur(m: np.ndarray, sigma: float) -> np.ndarray:
        if sigma not in shore:
            shore[sigma] = np.maximum(plain(land, sigma), 0.25)
        return plain(m, sigma) / shore[sigma]

    # ---------------------------------------------------------------- what draws people: tagged points, buildings, areas
    src = [([], [], []) for _ in range(4)]                                       # by kind: x, y, weight

    def put(kind: int, x, y, w) -> None:
        src[kind][0].append(np.atleast_1d(x)); src[kind][1].append(np.atleast_1d(y)); src[kind][2].append(np.atleast_1d(w))

    for nid, t, x, y in osm["points"]:
        w, kind = _act_weight(t)
        if w > 0:
            put(kind, x, y, w)
            stats["act_points"] += 1
    for key, t, g in osm["buildings"]:
        w, kind = _act_weight(t)
        if w > 0 and not g.is_empty:
            c = g.representative_point()
            put(A_HUB if kind == A_HUB else A_TAGGED, c.x, c.y, w)
            stats["act_tagged_buildings"] += 1
    lat = sub / 2                                                                # an area's share is laid on a lattice this fine
    pools, grounds = [], ([], [])
    for key, t, g in osm["areas"]:
        if g.is_empty:
            continue
        x0, y0, x1, y1 = g.bounds
        if not region_overlaps(x0, y0, x1, y1):
            continue
        if t.get("leisure") == "swimming_pool":
            pools.append(g.representative_point().coords[0])
            continue
        w, kind = _act_weight(t)
        rate, rkind = max((r for (k, val), r in ACT_AREA.items() if t.get(k) == val), default=(0.0, A_FOOT))
        quiet = any(t.get(k) == val for k, val in ACT_GROUNDS)
        if w <= 0 and rate <= 0 and not quiet:
            continue
        stats["act_areas"] += 1
        if w > 0:
            c = g.representative_point()
            put(kind, c.x, c.y, w)
        gx, gy = np.meshgrid(np.arange(math.floor(x0 / lat) * lat + lat / 2, x1, lat), np.arange(math.floor(y0 / lat) * lat + lat / 2, y1, lat))
        gx, gy = gx.ravel(), gy.ravel()
        m = shapely.contains_xy(g, gx, gy)
        if rate > 0:
            put(rkind, gx[m], gy[m], np.full(int(m.sum()), rate * lat * lat / 1e4))
        if quiet:
            grounds[0].append(gx[m]); grounds[1].append(gy[m])
    for x, y, hd, kind in spots:
        if kind in ACT_SPOT:
            put(A_FOOT, x, y, ACT_SPOT[kind])
    hub_r, trade_r, foot_r, tagged_r = (_splat(np.concatenate(s[0]), np.concatenate(s[1]), np.concatenate(s[2]), sub) if s[0]
                                        else np.zeros_like(land) for s in src)
    pool_r = _splat([p[0] for p in pools], [p[1] for p in pools], 1.0, sub)
    grounds_r = np.minimum(_splat(np.concatenate(grounds[0]), np.concatenate(grounds[1]), (lat / sub) ** 2, sub), 1.0) if grounds[0] else np.zeros_like(land)
    stats["act_pools"] = len(pools)

    # ---------------------------------------------------------------- who lives there: the buildings (with the heights
    # the typology stage settled, where it has run)
    path = STAGE / "buildings_t.pkl"
    with open(path if path.exists() else STAGE / "buildings.pkl", "rb") as f:
        B = pickle.load(f)["buildings"]
    bx, by = np.array([b_["cx"] for b_ in B]), np.array([b_["cy"] for b_ in B])
    area = shapely.area(np.array([b_["poly"] for b_ in B], dtype=object))
    lev = np.clip(np.array([b_.get("levels_est") or b_.get("levels") or 1 for b_ in B], np.float64), 1, 40)
    del B
    count_r, cover_r = _splat(bx, by, 1.0, sub), _splat(bx, by, area, sub) / (sub * sub)
    tall_r = _splat(bx, by, area * lev * (lev >= 3), sub) / (sub * sub)          # floors in buildings of three storeys and more, per m2 of ground
    # households, for where trips start: a small house is one or two, a big villa no more; upper floors add less
    homes = _splat(bx, by, np.clip(area / 80.0, 0.3, 1.5) * lev ** 0.7, ACT_CELL)

    # ---------------------------------------------------------------- the roads
    x, y, se, sl = _along(edges, sub / 2)
    cls = np.array([e["cls"] for e in edges], np.int64)
    ln = np.array([e["len"] for e in edges])
    lanes = np.array([e["lanesF"] + e["lanesB"] for e in edges], np.float64)
    arterial = (cls[se] >= 1) & (cls[se] <= 4)                                   # trunk to tertiary: a road with frontage
    front = blur(_splat(x[arterial], y[arterial], sl[arterial], sub), ACT_S_FOOT) / ha       # metres of it per hectare
    print(f"  traffic: activity: {stats['act_points']} tagged points, {stats['act_tagged_buildings']} tagged buildings, {stats['act_areas']} areas, "
          f"{stats['act_pools']} pools, {len(bx)} buildings ({time.time() - t0:.0f} s)", file=sys.stderr)

    # ---------------------------------------------------------------- people on foot
    count, cover = blur(count_r, ACT_S_FOOT) / ha, blur(cover_r, ACT_S_FOOT)
    built = (cover > ACT_BUILT) & (land > 0.5)
    typical = float(np.median((count * cover)[built]))                           # buildings per hectare x coverage of the median built-up cell
    u = count * cover / typical
    pool = blur(pool_r, ACT_S_POOL) / ha
    home = (1 - 0.7 * pool / (pool + 0.05)) * (np.where(u < 1, u ** 0.6, u ** 0.3) + 0.35 * np.minimum(blur(tall_r, ACT_S_FOOT), 1.0) ** 0.7)
    hub = blur(hub_r, ACT_S_HUB) / ha
    trade = (blur(trade_r + foot_r, ACT_S_FOOT) / ha + sat(blur(tagged_r, ACT_S_FOOT) / ha, ACT_TAGGED_TOP)
             + 0.5 * np.minimum(front, 60.0) / 60.0 * np.minimum(count / 20.0, 1.0))
    ped = ACT_P_HOME * home + ACT_P_HUB * hub ** 0.8 + ACT_P_TRADE * sat(trade, ACT_TRADE_TOP)
    ped *= ACT_ONE / np.median(ped[built])

    # ---------------------------------------------------------------- vehicles
    cells = lambda m: m.reshape(gh, ACT_SUB, gw, ACT_SUB).sum((1, 3))
    share = lambda m: m / max(float(m.sum()), 1e-9)
    jobs = cells(trade_r + foot_r) + sat(cells(tagged_r), ACT_TAGGED_TOP * ACT_CELL * ACT_CELL / 1e4)
    flow = _through(edges, nodes, 0.85 * share(homes) + 0.15 * share(jobs),
                    0.2 * share(homes) + 0.3 * share(cells(tall_r)) + 0.25 * share(cells(hub_r)) + 0.25 * share(jobs), stats)
    main = cls <= ACT_MAIN
    load = flow / np.maximum(lanes, 1.0) / ACT_CAP[cls]
    load /= (load * lanes * ln)[main].sum() / (lanes * ln)[main].sum()           # against the mean over the main roads' lanes
    m = main[se]
    # the root mean square over the lanes round about; under 3 lane metres a working cell (no main road within about
    # 500 m) it fades to nothing
    loaded = np.sqrt(plain(_splat(x[m], y[m], (load * load * lanes)[se][m] * sl[m], sub), ACT_S_LOAD)
                     / (plain(_splat(x[m], y[m], lanes[se][m] * sl[m], sub), ACT_S_LOAD) + 3.0))
    crowd = 1 / (1 + 0.25 * np.maximum(blur(count_r, 300.0) / ha * blur(cover_r, 300.0) / typical - 2.5, 0.0))     # narrow lanes, few cars
    gated = 1 - 0.5 * np.minimum(blur(grounds_r, 300.0), 1.0)
    cover_w = blur(cover_r, ACT_S_WIDE)
    veh = (ACT_V_BASE * cover_w / (cover_w + 0.2) * crowd * gated + ACT_V_LOAD * np.minimum(loaded, ACT_LOAD_TOP) ** 0.8 + ACT_V_HUB * (blur(hub_r, ACT_S_WIDE) / ha) ** 0.7
           + ACT_V_TRADE * sat(blur(trade_r, ACT_S_WIDE) / ha + sat(blur(tagged_r, ACT_S_WIDE) / ha, ACT_TAGGED_TOP), ACT_TRADE_TOP) * crowd
           + ACT_V_TALL * np.minimum(blur(tall_r, ACT_S_WIDE), 1.2) ** 0.7)
    veh *= ACT_ONE / np.median(veh[built & (plain(_splat(x, y, sl, sub), 100.0) > 1.0)])

    # ---------------------------------------------------------------- as bytes
    P, V = np.clip(np.rint(coarse(ped)), 0, ACT_PED_MAX), np.clip(np.rint(coarse(veh)), 0, ACT_VEH_MAX)
    open_sea = ndimage.maximum_filter(coarse(land), size=3) <= 0                 # no land in the cell nor beside it
    P[open_sea] = 0
    V[open_sea] = 0
    # a point on a main road is read between four cells, all of them the road's own or its neighbours
    beside = ndimage.maximum_filter((_splat(x[m], y[m], sl[m], ACT_CELL) > 0).astype(np.uint8), size=3) > 0
    V = np.where(beside, np.maximum(V, ACT_VEH_MAIN), V)
    P, V = P.astype(np.uint8), V.astype(np.uint8)
    town = coarse(built.astype(np.float64)) > 0.5
    q = lambda a: "/".join(f"{v:.0f}" for v in np.percentile(a[town], [10, 50, 90, 99])) + f", most {int(a.max())}"
    print(f"  traffic: activity map {gw} x {gh}: {stats['act_trees']} trees over the lane graph ({stats['act_gates_in']} roads in from outside, "
          f"{stats['act_gates_out']} out); built-up cells (10th, 50th, 90th, 99th percentile): people {q(P)}; vehicles {q(V)}; people/vehicles at "
          + ", ".join(f"{name} {_act_at(P, px, py):.0f}/{_act_at(V, px, py):.0f}" for name, px, py in ACT_CHECK) + f" ({time.time() - t0:.0f} s)", file=sys.stderr)
    return P, V


def _tier(cls: int, flags: int) -> int:
    """a road's standing where roads meet (wasm/accra-sim graph.rs tier(): lower goes first)"""
    if flags & F_ROUNDABOUT:
        return 0
    return 1 if cls in (0, 1) else 2 if cls == 2 else 3 if cls in (3, 5, 6, 7, 8) else 4 if cls in (4, 9) else 5 if 10 <= cls <= 12 else 6


def junction_section(nodes: np.ndarray, edges: list, sites: list, ways: list, stats: Counter) -> bytes:
    """A junction of several nodes, for the simulation (Kobina, 14 Nov 2026: "many a time I see that the NPC seem
    confused", at the dual carriageways' junctions): the lane graph's nodes are where roads meet, and a dual
    carriageway's junction is four of them (two where a road crosses it), which the simulation took for four junctions.
    After the activity map, a section the simulation reads if it is there (graph.rs; an older one stops before it):
      'JNCT' u32 n, then n x (u32 node, u32 site): the nodes inside a signalised junction's box (the outline of its
             approaches' stop lines, 2 m out: from a stop line out on its road, the stretch in to the junction too)
      u32 m, then m x (u32 edge, u32 kind): kind 1, an edge inside a signalised junction's box from one of its nodes
             to another, no lesser a road than its least approach (traffic let in by a light goes on through it); kind 2,
             a short link across a median between a dual carriageway's two carriageways where a road crosses it
             without signals (a vehicle starts across the first only if it can go on across the second, or wait wholly
             inside the link)."""
    box = np.full(len(nodes), -1, np.int64)
    if sites:
        tree = shapely.STRtree([shapely.Point(float(x), float(y)) for x, y in nodes])
        for si, st in enumerate(sites):
            pts = [(a["x"], a["y"]) for a in st["approaches"]] + [(st["x"], st["y"])]
            hull = shapely.MultiPoint(pts).convex_hull.buffer(2.0)
            for h in tree.query(hull, predicate="intersects"):
                h = int(h)
                if box[h] < 0 or math.hypot(nodes[h, 0] - st["x"], nodes[h, 1] - st["y"]) < \
                        math.hypot(nodes[h, 0] - sites[box[h]]["x"], nodes[h, 1] - sites[box[h]]["y"]):
                    box[h] = si
    least = [max((_tier(a["cls"], 0) for a in st["approaches"]), default=6) for st in sites]
    # (in the roads stage a way's partner is the other carriageway's index in `ways`)
    partner = {int(w["id"]): int(ways[w["partner"]]["id"]) for w in ways if w.get("partner") is not None}
    at = defaultdict(set)                                    # node -> the ways of the edges there
    for e in edges:
        at[e["a"]].add(e["way"])
        at[e["b"]].add(e["way"])
    degree = Counter()
    for e in edges:
        degree[e["a"]] += 1
        degree[e["b"]] += 1
    kinds = []
    for ei, e in enumerate(edges):
        a, b = e["a"], e["b"]
        if box[a] >= 0 and box[a] == box[b] and _tier(e["cls"], e["flags"]) <= least[box[a]]:
            kinds.append((ei, 1))
        elif box[a] < 0 and box[b] < 0 and e["len"] < 30.0 and degree[a] >= 3 and degree[b] >= 3 and \
                any(partner.get(wa) == wb for wa in at[a] - {e["way"]} for wb in at[b] - {e["way"]}):
            kinds.append((ei, 2))
    inside = np.flatnonzero(box >= 0)
    stats["junction_box_nodes"] = len(inside)
    stats["junction_box_edges"] = sum(1 for _, k in kinds if k == 1)
    stats["median_links"] = sum(1 for _, k in kinds if k == 2)
    out = b"JNCT" + struct.pack("<I", len(inside)) + np.stack([inside, box[inside]], axis=1).astype("<u4").tobytes()
    out += struct.pack("<I", len(kinds)) + (np.array(kinds, "<u4").tobytes() if kinds else b"")
    return out


def run() -> None:
    t0 = time.time()
    got = capture()
    ways, elev = got["ways"], got["elev"]
    ring_z = {**got["ring_z"], **got["cut"]["ring_z"]}
    ring_of = {k for r, ring in enumerate(got["rings"]) for k in ring if r in ring_z}
    terr0 = np.load(STAGE / "terrain.npz")
    dtm = terr0["dtm"]
    # roads.run's own (the ground bridge decks were set on: with the land beside the storm drains put back)
    ground_h = stormdrains.Lifted(drape.Ground(terr0), stormdrains.all_patches(np.asarray(dtm, np.float64)))
    print(f"  traffic: {len(ways)} ways as built ({time.time() - t0:.0f} s)", file=sys.stderr)

    # ---------------------------------------------------------------- which ways, and where they meet
    keep = [k for k, w in enumerate(ways)
            if w["cls"] in DRIVE and "dcoords" in w and len(w["dcoords"]) >= 2 and w.get("service") not in NO_SERVICE]
    use = Counter()
    for k in keep:
        ids = ways[k]["dids"]
        for n in ids:
            if n > 0:
                use[int(n)] += 1
        use[int(ids[0])] += 1
        use[int(ids[-1])] += 1                               # a way's ends are always nodes

    node_of: dict[int, int] = {}
    node_sum: list[list[float]] = []

    def node(n: int, x: float, y: float) -> int:
        i = node_of.get(n)
        if i is None:
            i = node_of[n] = len(node_sum)
            node_sum.append([0.0, 0.0, 0])
        s = node_sum[i]
        s[0] += x; s[1] += y; s[2] += 1
        return i

    edges = []        # dict per edge
    stats = Counter()
    for k in keep:
        w = ways[k]
        cs, ids = [tuple(c[:2]) for c in w["dcoords"]], [int(n) for n in w["dids"]]
        cuts_at = [0] + [i for i in range(1, len(ids) - 1) if use[ids[i]] >= 2] + [len(ids) - 1]
        high = k in ring_of
        hw = w["width"] / 2
        sh = float(w.get("sh", 0.0) or 0.0)
        per_dir = w["lanes"] if w["oneway"] else max(1, w["lanes"] // 2)
        prof = w.get("profile") or {}
        left, right = prof.get(1, {}), prof.get(-1, {})
        flags = ((F_ONEWAY if w["oneway"] else 0) | (F_ROUNDABOUT if w["roundabout"] else 0) | (F_HIGH if high else 0)
                 | (F_PAVED if w.get("mat") in roads.KERBED or w.get("mat") in roads.AXIS_MATS else 0)
                 | (F_KERB_L if left.get("kerb") else 0) | (F_KERB_R if right.get("kerb") else 0))
        for i0, i1 in zip(cuts_at[:-1], cuts_at[1:]):
            pts = cs[i0:i1 + 1]
            if len(pts) < 2:
                continue
            z = None
            # (graphics session, 12 Oct: the decks the roads stage lays itself, which the elevation solver knows nothing
            # of: the Tetteh Quarshie bridge, the Ako Adjei flyover)
            laid = None if high else roads.laid_heights(got["cut"], k, w, pts)
            if laid is not None:
                pts, z = laid
            elif not high:
                es = [elev.get(n, 0.0) for n in ids[i0:i1 + 1]]
                if w["bridge"] or any(e > ELEV_T for e in es):
                    z = [ground_h(x, y) + max(e, ELEV_T) if (w["bridge"] or e > ELEV_T) else None for (x, y), e in zip(pts, es)]
            if z is None and len(pts) > 2:                   # on the ground: only the shape matters
                pts = list(LineString(pts).simplify(0.2).coords)
            length = LineString(pts).length
            if length < 0.3:
                stats["dropped_short"] += 1
                continue
            edges.append({"a": node(ids[i0], *pts[0]), "b": node(ids[i1], *pts[-1]), "pts": pts, "z": z, "way": int(w["id"]),
                          "cls": int(w["cls"]), "flags": flags | (F_DECK if z is not None else 0), "len": length,
                          "lanesF": min(8, per_dir), "lanesB": 0 if w["oneway"] else min(8, per_dir),
                          "hw": hw, "sh": sh, "swL": float(left.get("sidewalk", 0.0)), "swR": float(right.get("sidewalk", 0.0)),
                          "built": int(round(255 * min(1.0, max(0.0, float(w.get("density", 0.0)) / 0.5)))),
                          # for parking only (not written): the drain each side, and which side is a dual carriageway's median
                          "drL": int(left.get("drain", roads.D_NONE)), "drR": int(right.get("drain", roads.D_NONE)),
                          "med": int(w.get("median_side") or 0),
                          # the sides with an open drain or a ditch beside the carriageway (bit 2 left, 3 right): with no
                          # sidewalk, people walk the carriageway's edge there, not in the drain (Kobina, 4 Nov 2026)
                          "nowalk": (4 if left.get("drain") in OPEN_DRAINS else 0) | (8 if right.get("drain") in OPEN_DRAINS else 0)})
    nodes = np.array([[s[0] / s[2], s[1] / s[2]] for s in node_sum], np.float32)
    stats["edges"], stats["nodes"] = len(edges), len(nodes)

    # ---------------------------------------------------------------- stubs: the trees hanging off the network, which
    # lead nowhere a vehicle could go on from (it would have to turn round in the road)
    deg = np.zeros(len(nodes), np.int32)
    at = defaultdict(list)
    for ei, e in enumerate(edges):
        deg[e["a"]] += 1; deg[e["b"]] += 1
        at[e["a"]].append(ei); at[e["b"]].append(ei)
    leaf = [n for n in range(len(nodes)) if deg[n] == 1]
    while leaf:
        n = leaf.pop()
        for ei in at[n]:
            e = edges[ei]
            if e["flags"] & F_STUB:
                continue
            e["flags"] |= F_STUB
            stats["stub_edges"] += 1
            o = e["b"] if e["a"] == n else e["a"]
            deg[o] -= 1
            if deg[o] == 1:
                leaf.append(o)

    # ---------------------------------------------------------------- the sides nobody walks: where a side's walking
    # line (the middle of its sidewalk, its verge, or the edge of the carriageway itself on a minor road, as the
    # simulation puts people: accra-sim ped.rs walk_off) runs over another road's carriageway at the same level, two
    # ways mapped closer than their widths (Kobina, 22 Oct 2026: people "moving through the car": a sidewalk of one road
    # lay on another's lanes). Junction ends left out (where roads meet, they do)
    t_nw = time.time()
    ground = [ei for ei, e in enumerate(edges) if e["z"] is None]
    carr = [LineString(edges[ei]["pts"]).buffer(edges[ei]["hw"], cap_style="flat") for ei in ground]
    ctree = shapely.STRtree(carr)
    lines, owner = [], []
    for ei in ground:
        e = edges[ei]
        line = LineString(e["pts"])
        # (a short piece between two junctions close together, a dual carriageway's crossing, is looked at whole: its
        # ends are all there is of it)
        short = e["len"] < 14.0
        trim = 0.0 if short else min(8.0, 0.3 * e["len"])
        core = line if short else shapely.ops.substring(line, trim, e["len"] - trim)
        for k, side in ((0, 1), (1, -1)):
            sw = e["swL"] if side > 0 else e["swR"]
            cls = e["cls"]
            drain = e.get("nowalk", 0) & (4 << k)
            d = e["hw"] + sw * 0.5 if sw > 0.3 else (e["hw"] + 0.7 if not drain and (cls <= 3 or 5 <= cls <= 9) else max(0.7, e["hw"] - 0.5))
            off = core.offset_curve(d * side)
            if off.is_empty or off.length < (2.0 if short else 6.0):
                continue
            lines.append(off)
            owner.append((ei, k, short))
    hit = defaultdict(float)
    li, ci = ctree.query(lines, predicate="intersects")
    pairs = [(a, b) for a, b in zip(li.tolist(), ci.tolist()) if ground[b] != owner[a][0]]
    if pairs:
        inter = shapely.intersection([lines[a] for a, _ in pairs], [carr[b] for _, b in pairs])
        for (a, _), g in zip(pairs, inter):
            hit[a] += g.length
    for a, length in hit.items():
        ei, k, short = owner[a]
        if (length > 2.0 and length > 0.5 * lines[a].length) if short else (length > 6.0 and length > 0.25 * lines[a].length):
            edges[ei]["nowalk"] = edges[ei].get("nowalk", 0) | (1 << k)
            stats["sides_nobody_walks"] += 1
    print(f"  traffic: {stats['sides_nobody_walks']} of {len(lines)} sides nobody walks (their walking line over another road) ({time.time() - t_nw:.0f} s)", flush=True)

    # ---------------------------------------------------------------- signals: each approach onto its edge
    tree = shapely.STRtree([LineString(e["pts"]) for e in edges])
    lines = tree.geometries
    appr = []
    sig_sites: list = []                                     # signals.json's sites (junction_section)
    boxes = []                                               # each signalised junction's box (no car parks in one)
    amber = all_red = 0.0
    # (the roads stage writes signals.json into the live data folder; a run into a staging folder reads it from there,
    # or the lane graph comes out with no signals and every vehicle drives through every red: 22 Oct 2026)
    sig_path = OUT.parent / "signals.json"
    if not sig_path.exists():
        sig_path = CACHE.parent.parent / "public" / "data" / "v1" / "signals.json"
    for e in edges:
        e["sig"] = [0xFFFF, 0xFFFF]; e["sigS"] = [0.0, 0.0]
    if sig_path.exists():
        S = json.loads(sig_path.read_text())
        sig_sites = S["sites"]
        amber, all_red = float(S["amber"]), float(S["allRed"])
        for site in S["sites"]:
            boxes.append(Point(site["x"], site["y"]).buffer(site["r"]))
            starts, t = [], 0.0
            for g in site["stages"]:
                starts.append(t); t += g + amber + all_red
            cyc = t
            for a in site["approaches"]:
                ai = len(appr)
                appr.append((cyc, ((starts[a["stage"]] - site["offset"]) % cyc + cyc) % cyc, float(site["stages"][a["stage"]])))
                h = math.radians(a["hd"])
                fx, fy = math.sin(h), math.cos(h)
                p = Point(a["x"], a["y"])
                best = None
                for ei in tree.query(p.buffer(6.0)):
                    e, ln = edges[int(ei)], lines[int(ei)]
                    d = ln.distance(p)
                    if d > 5.0:
                        continue
                    s = ln.project(p)
                    q0, q1 = ln.interpolate(max(0.0, s - 1.5)), ln.interpolate(min(ln.length, s + 1.5))
                    tx, ty = q1.x - q0.x, q1.y - q0.y
                    tn = math.hypot(tx, ty) or 1.0
                    dot = (tx * fx + ty * fy) / tn
                    if abs(dot) < 0.75:
                        continue
                    fwd = dot > 0
                    if not fwd and e["lanesB"] == 0:
                        continue
                    score = d + (0.0 if e["way"] == a["way"] else 3.0)
                    if best is None or score < best[0]:
                        best = (score, int(ei), fwd, s)
                if best is None:
                    stats["approaches_unplaced"] += 1
                    continue
                _, ei, fwd, s = best
                e = edges[ei]
                d = 0 if fwd else 1
                along = s if fwd else e["len"] - s
                if e["sig"][d] == 0xFFFF or along > e["sigS"][d]:
                    e["sig"][d], e["sigS"][d] = ai, along
                stats["approaches_placed"] += 1

    # ---------------------------------------------------------------- marked crossings
    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    crossings = []
    for nid, t, x, y in osm["points"]:
        if not (t.get("highway") == "crossing" or t.get("crossing") in ("zebra", "marked", "uncontrolled")) or t.get("crossing") == "traffic_signals":
            continue
        p = Point(x, y)
        hits = [int(i) for i in tree.query(p.buffer(6.0))]
        if not hits:
            continue
        ei = min(hits, key=lambda i: lines[i].distance(p))
        if lines[ei].distance(p) < 5.0 and edges[ei]["cls"] <= 12:
            crossings.append((ei, float(lines[ei].project(p))))

    # ---------------------------------------------------------------- where people stand: stalls, kiosks, stops
    with open(STAGE / "roads.pkl", "rb") as f:
        chunks = pickle.load(f)["chunks"]
    spots = []
    poles = []                                               # every piece of street furniture (no car parks on one)
    for c in chunks.values():
        for f_ in c["furniture"]:
            poles.append((float(f_[1]), float(f_[2])))
            kind = FURN_SPOT.get(int(f_[0]))
            if kind is not None:
                spots.append((float(f_[1]), float(f_[2]), float(f_[3]), kind))
    del chunks

    # ---------------------------------------------------------------- where birds gather: open ground, clear of roofs
    with open(STAGE / "buildings.pkl", "rb") as f:
        B = pickle.load(f)["buildings"]
    bkey = np.array([b["key"] for b in B], np.uint32)
    btree = shapely.STRtree([b["poly"] for b in B])
    del B
    road_tree = tree
    birds = []
    rng = np.random.default_rng(20261012)
    kinds = {("leisure", "park"): BIRD_GRASS, ("leisure", "pitch"): BIRD_GRASS, ("landuse", "grass"): BIRD_GRASS,
             ("leisure", "playground"): BIRD_GRASS, ("natural", "grassland"): BIRD_GRASS, ("landuse", "cemetery"): BIRD_GRASS,
             ("leisure", "golf_course"): BIRD_GRASS, ("landuse", "recreation_ground"): BIRD_GRASS,
             ("natural", "beach"): BIRD_BEACH, ("natural", "sand"): BIRD_BEACH,
             ("amenity", "marketplace"): BIRD_MARKET, ("amenity", "bus_station"): BIRD_MARKET,
             ("amenity", "parking"): BIRD_YARD, ("amenity", "school"): BIRD_YARD, ("amenity", "place_of_worship"): BIRD_YARD}
    for key, t, g in osm["areas"]:
        kind = next((v for (k, val), v in kinds.items() if t.get(k) == val), None)
        if kind is None or g.is_empty:
            continue
        x0, y0, x1, y1 = g.bounds
        if not region_overlaps(x0, y0, x1, y1):
            continue
        want = int(min(40, max(1, g.area / (2500.0 if kind != BIRD_BEACH else 6000.0))))
        made = tries = 0
        while made < want and tries < want * 12:
            tries += 1
            x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
            p = Point(x, y)
            if not g.contains(p):
                continue
            if any(btree.geometries[int(i)].distance(p) < 3.0 for i in btree.query(p.buffer(3.0))):
                continue
            if any(lines[int(i)].distance(p) < edges[int(i)]["hw"] + 1.0 for i in road_tree.query(p.buffer(16.0))):
                continue
            birds.append((x, y, kind))
            made += 1

    # ---------------------------------------------------------------- what a parked car and a person on foot keep
    # clear of: roofs, compound walls and their gates (the plots stage's; a wall's owner is an index into the
    # buildings), every road surface, water, the sea as the runtime draws it, cuttings, airfields, junction boxes,
    # furniture
    with open(STAGE / "walls.pkl", "rb") as f:
        W = pickle.load(f)
    wl = [w for w in W["walls"] if len(w["xy"]) >= 2]
    wall_lines = shapely.linestrings(np.concatenate([np.asarray(w["xy"], np.float64)[:, :2] for w in wl]),
                                     indices=np.repeat(np.arange(len(wl)), [len(w["xy"]) for w in wl]))
    gt = np.array([(g["x"], g["y"], g["head"], g["w"]) for g in W["gates"] if g["src"] == 0], np.float64).reshape(-1, 4)
    gx, gy = np.cos(gt[:, 2]) * (gt[:, 3] / 2 + 0.2), np.sin(gt[:, 2]) * (gt[:, 3] / 2 + 0.2)   # a generated gate is a gap in its wall
    gate_lines = _segments(gt[:, 0] - gx, gt[:, 1] - gy, gt[:, 0] + gx, gt[:, 1] + gy)
    homes = np.unique(np.array([w["owner"] for w in wl if w["src"] == 0 and w["typ"] in HOME_TYPES and w["owner"] >= 0], np.int64))
    stats["walls"], stats["gates"] = len(wall_lines), len(gate_lines)
    del W, wl
    wet = [shapely.make_valid(g) for key, t, g in osm["areas"]
           if not g.is_empty and (t.get("natural") in ("water", "wetland") or t.get("waterway") == "riverbank"
                                  or t.get("landuse") in ("reservoir", "basin", "salt_pond"))]
    wet += [LineString(xy).buffer(4.0 if t.get("waterway") in ("river", "canal") else 1.5) for kind, wid, t, xy, ids in osm["lines"]
            if kind == "waterway" and t.get("tunnel") in (None, "no") and len(xy) >= 2]
    wet += [g for g in got["cut"]["areas"] if g is not None and not g.is_empty]
    # where aircraft move is out of bounds like water; a whole aerodrome only to parked cars and to grass (its car parks keep their people)
    wet += [shapely.make_valid(g) for key, t, g in osm["areas"] if not g.is_empty and t.get("aeroway") in ("apron", "runway", "taxiway", "helipad")]
    wet += [LineString(xy).buffer(40.0 if t.get("aeroway") == "runway" else 20.0) for kind, wid, t, xy, ids in osm["lines"]
            if kind == "aeroway" and t.get("aeroway") in ("runway", "taxiway", "taxilane") and len(xy) >= 2]
    airfields = [shapely.make_valid(g) for key, t, g in osm["areas"] if not g.is_empty and t.get("aeroway") == "aerodrome"]
    terr = np.load(STAGE / "terrain.npz")
    coast, cb = (terr["coast"][0], terr["coast_bounds"]) if "coast" in terr.files else (None, None)

    def shore(x, y) -> np.ndarray:
        """Metres inland of the waterline the runtime draws (the coast field's); negative in the sea."""
        d = _sample(coast, cb[0], cb[3], (cb[2] - cb[0]) / coast.shape[1], x, y, outside=150.0) if coast is not None else np.full(np.shape(x), 150.0)
        return np.where(_sample(dtm, DETAIL[0], DETAIL[3], 31.25, x, y) < 0.0, -150.0, d)

    # the carriageways as the runtime will have them: the edges' points in decimetres and their half widths as written
    # below, so a car or a person clear of them here is clear of them there; then the ways that are no part of the
    # graph but are drawn all the same (paths, tracks, driveways, parking aisles), which a parked car keeps off too
    written = shapely.linestrings(np.concatenate([np.rint(np.asarray(e["pts"], np.float64)[:, :2] * 10) / 10 for e in edges]),
                                  indices=np.repeat(np.arange(len(edges)), [len(e["pts"]) for e in edges]))
    hw_written = np.minimum(255, np.rint(np.array([e["hw"] for e in edges]) * 10)) / 10
    kept = set(keep)
    other = [k for k in range(len(ways)) if k not in kept and "dcoords" in ways[k] and len(ways[k]["dcoords"]) >= 2]
    ob = SimpleNamespace(
        btree=btree, bar_tree=shapely.STRtree(np.concatenate([wall_lines, gate_lines])), nogo_tree=shapely.STRtree(wet), field_tree=shapely.STRtree(airfields), shore=shore,
        etree=shapely.STRtree(written), lines=written, hw=hw_written, oneway=np.array([bool(e["flags"] & F_ONEWAY) for e in edges]),
        ctree=shapely.STRtree(np.concatenate([written, np.array([LineString([c[:2] for c in ways[k]["dcoords"]]) for k in other], dtype=object)])),
        chw=np.r_[hw_written, [ways[k]["width"] / 2 for k in other]],
        sig_tree=shapely.STRtree(boxes), furn_tree=shapely.STRtree(shapely.points(np.array(poles, np.float64).reshape(-1, 2))),
        spot_tree=shapely.STRtree(shapely.points(np.array([(x, y) for x, y, hd, kind in spots]
                                                          + [lines[ei].interpolate(s).coords[0] for ei, s in crossings], np.float64).reshape(-1, 2))))
    print(f"  traffic: {stats['walls']} wall lines and {stats['gates']} gates, {len(wet)} water, cutting and airfield shapes, {len(other)} other ways "
          f"({time.time() - t0:.0f} s)", file=sys.stderr)
    park = parking(edges, ob, stats)
    print(f"  traffic: parking: {stats['park_side_m'] / 1000:.0f} km of verge along {stats['park_road_m'] / 1000:.0f} km of road, "
          f"{stats['park_candidates']} candidates, {stats['park_in_runs']} in runs; lost to "
          + ", ".join(f"{k[8:]} {v}" for k, v in stats.items() if k.startswith("park_no_")) + f"; {stats['park_clear']} clear ({time.time() - t0:.0f} s)",
          file=sys.stderr)
    wd = wander(osm, ob, homes, bkey, stats)
    print(f"  traffic: wander: {stats['wander_areas']} areas ({stats['wander_areas_capped']} over {WANDER_AREA_MAX} points, {stats['wander_areas_given_one']} "
          f"given one, {stats['wander_areas_empty']} with no clear ground), {stats['wander_area_points_uncapped']} clear lattice points; "
          f"{stats['wander_homes_with_room']} of {stats['wander_homes_chosen']} chosen compounds ({stats['wander_homes']} in all) have room; "
          f"{stats['wander_too_close']} too close to another; {len(wd['links'])} of {stats['wander_links_nearest']} nearest links can be walked "
          f"({time.time() - t0:.0f} s)", file=sys.stderr)
    act_p, act_v = activity(edges, nodes, osm, spots, terr["lc_detail"] == ACT_SEA if "lc_detail" in terr.files else None, stats)

    # ---------------------------------------------------------------- write
    def dm(v: float) -> int:
        return int(round(v * 10.0))

    first, delta, deckz, erec = [], [], [], bytearray()
    p0 = 0
    for e in edges:
        q = [(dm(x), dm(y)) for x, y in e["pts"]]
        first.append(q[0])
        for (ax, ay), (bx, by) in zip(q[:-1], q[1:]):
            dx, dy = bx - ax, by - ay
            if not (-32768 <= dx <= 32767 and -32768 <= dy <= 32767):
                raise ValueError("an edge segment longer than 3.2 km")
            delta.append((dx, dy))
        if e["z"] is not None:
            deckz += [-32768 if z is None else int(round(min(320.0, max(-320.0, z)) * 100.0)) for z in e["z"]]
        sw = lambda v: min(255, dm(v))
        erec += EDGE.pack(e["a"], e["b"], p0, len(q), e["cls"], e["flags"], e["lanesF"], e["lanesB"], min(255, dm(e["hw"])), min(255, dm(e["sh"])),
                          sw(e["swL"]), sw(e["swR"]), e["sig"][0], e["sig"][1], min(65535, dm(e["sigS"][0])), min(65535, dm(e["sigS"][1])), e["built"], e.get("nowalk", 0))
        p0 += len(q)
    n_deck = sum(1 for e in edges if e["z"] is not None)
    if not appr:
        raise RuntimeError(f"no signal approaches placed (signals.json: {sig_path}): the lane graph would have no lights")
    counts = (len(nodes), len(edges), p0, n_deck, len(appr), len(crossings), len(spots), len(birds))
    graph = b"".join([
        nodes.tobytes(), bytes(erec), np.array(first, "<i4").tobytes(), np.array(delta, "<i2").tobytes(),
        np.array(deckz, "<i2").tobytes() + (b"\0\0" if len(deckz) & 1 else b""),
        np.array(appr, "<f4").reshape(-1, 3).tobytes(),
        b"".join(struct.pack("<If", ei, s) for ei, s in crossings),
        b"".join(struct.pack("<iiBBH", dm(x), dm(y), int(round((hd % (2 * math.pi)) / (2 * math.pi) * 256)) & 255, kind, 0) for x, y, hd, kind in spots),
        b"".join(struct.pack("<iiBBBB", dm(x), dm(y), kind, 0, 0, 0) for x, y, kind in birds),
    ])
    # what the file weighed as version 1 (the lane graph alone): the three sections below are budgeted against it
    graph_gz = len(gzip.compress(b"ATRF" + struct.pack("<I8Iff", 1, *counts, amber, all_red) + graph, 9, mtime=0))

    # ---------------------------------------------------------------- parked cars and wander points, inside their caps
    # and inside what they may add to the download: the home yards go first, then (when the download is over) yards and
    # parked cars are thinned together, evenly, by whole compounds and whole runs
    home = wd["kind"] == W_HOME
    n_area = int((~home).sum())
    area_keep = ~home
    if n_area > WANDER_CAP:                                  # the areas alone are over the cap: an even thinning by hash
        o = np.flatnonzero(~home)
        area_keep[o[np.argsort(_hmix(7, wd["x"][o], wd["y"][o]), kind="stable")[WANDER_CAP:]]] = False
    cap_p, cap_h = min(PARK_CAP, len(park["x"])), max(0, min(int(home.sum()), WANDER_CAP - n_area))

    def chunk_of(x: np.ndarray, y: np.ndarray) -> np.ndarray:       # the 500 m chunk of a position in dm, numbered row by row from the south-west
        return ((y - int(DETAIL[1] * 10)) // int(CHUNK * 10)) * 4096 + (x - int(DETAIL[0] * 10)) // int(CHUNK * 10)

    scale = 1.0
    while True:
        pk = np.flatnonzero(_take_runs(park["run"], park["rank"], int(cap_p * scale)))
        pk = pk[np.argsort(chunk_of(park["x"][pk], park["y"][pk]), kind="stable")]         # within a chunk: along each road
        prec = np.zeros(len(pk), PARK_REC)
        prec["x"], prec["y"], prec["h"] = park["x"][pk], park["y"][pk], park["h"][pk]
        wk = area_keep.copy()
        wk[home] = _take_runs(wd["grp"][home], wd["rank"][home], int(cap_h * scale))
        wi = np.flatnonzero(wk)
        wi = wi[np.argsort(chunk_of(wd["x"][wi], wd["y"][wi]), kind="stable")]             # within a chunk: area by area, compound by compound
        wrec = np.zeros(len(wi), WANDER_REC)
        wrec["x"], wrec["y"], wrec["k"] = wd["x"][wi], wd["y"][wi], wd["kind"][wi]
        lk = wd["links"][wk[wd["links"][:, 0]] & wk[wd["links"][:, 1]]]
        if len(lk) > WANDER_LINK_CAP:                        # the longest go
            d = np.hypot(wd["x"][lk[:, 0]] - wd["x"][lk[:, 1]], wd["y"][lk[:, 0]] - wd["y"][lk[:, 1]])
            lk = lk[np.argsort(d, kind="stable")[:WANDER_LINK_CAP]]
        number = np.zeros(len(wk), np.int64)                 # of each point kept, in the order written
        number[wi] = np.arange(len(wi))
        lk = np.sort(number[lk], axis=1)
        lk = lk[np.lexsort((lk[:, 1], lk[:, 0]))]
        tail = struct.pack("<11Iff", *counts, len(prec), len(wrec), len(lk), amber, all_red) + graph + prec.tobytes() + wrec.tobytes() + lk.astype("<u4").tobytes()
        # (weighed as version 2 held them, without the activity map: it changes nothing before it)
        v2_gz = len(gzip.compress(b"ATRF" + struct.pack("<I", 2) + tail, 9, mtime=0))
        if v2_gz - graph_gz <= ADD_GZIP or scale < 0.05:
            break
        scale *= 0.93
    # the activity map, after everything else: its 16-byte header, then people on foot, then vehicles, rows from the south
    act = ACT_HEAD.pack(act_p.shape[1], act_p.shape[0], DETAIL[0], DETAIL[1], ACT_CELL) + act_p.tobytes() + act_v.tobytes()
    assert act_p.shape == act_v.shape and act_p.dtype == act_v.dtype == np.uint8 and len(act) == 16 + 2 * act_p.size
    body = b"ATRF" + struct.pack("<I", VERSION) + tail + act + junction_section(nodes, edges, sig_sites, ways, stats)
    # (the people by the water at the two beaches laid by hand, and Laboma's car park: beach.py)
    from .beach import with_cars, with_people
    body = with_cars(with_people(body))
    packed = gzip.compress(body, 9, mtime=0)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_bytes(packed)
    km = sum(e["len"] for e in edges) / 1000.0
    lane_km = sum(e["len"] * (e["lanesF"] + e["lanesB"]) for e in edges) / 1000.0
    by_cls = Counter(edges[int(ei)]["cls"] for ei in park["edge"][pk])
    by_kind = np.bincount(wrec["k"], minlength=5)
    print(f"  traffic: parked cars by road class {dict(sorted(by_cls.items()))}, {len(prec) / max(stats['park_road_m'] / 1000, 1e-9):.1f} per km of the "
          f"{stats['park_road_m'] / 1000:.0f} km they may stand along (by class: "
          + ", ".join(f"{c} {stats[f'park_road_m_{c}'] / 1000:.0f} km" for c in sorted(PARK_CLS) if stats[f'park_road_m_{c}']) + f"); wander points "
          f"by kind {by_kind.tolist()}, {int(home.sum())} home yard points before the caps; thinned to {scale:.2f} of the caps for the download; "
          f"the lane graph alone {(len(graph) + 48) / 1e6:.2f} MB, {graph_gz / 1e6:.3f} MB gzip, the three sections add "
          f"{(len(body) - len(act) - len(graph) - 48) / 1e6:.2f} MB, {(v2_gz - graph_gz) / 1e6:.3f} MB gzip; the activity map adds "
          f"{len(act)} bytes, {len(packed) - v2_gz} gzip (version 2 was {len(body) - len(act)} bytes, {v2_gz} gzip)", file=sys.stderr)
    print(f"traffic: {len(nodes)} nodes, {len(edges)} edges ({km:.0f} km, {lane_km:.0f} lane km, {stats['stub_edges']} in stubs), {p0} points, "
          f"{n_deck} deck edges, {stats['approaches_placed']} of {len(appr)} signal approaches placed, {len(crossings)} crossings, "
          f"{len(spots)} spots, {len(birds)} bird spots, {len(prec)} parked cars, {len(wrec)} wander points, {len(lk)} wander links, "
          f"activity map {act_p.shape[1]} x {act_p.shape[0]} "
          f"-> {OUT.name} {len(body) / 1e6:.2f} MB, {OUT.stat().st_size / 1e6:.2f} MB gzip in {time.time() - t0:.0f} s", file=sys.stderr)
    # the room beside each road before the first roof or wall, made from the lane graph just written (walkroom.bin
    # names the graph it belongs to: an old one is not read with a new graph)
    from . import walkroom
    walkroom.run()


if __name__ == "__main__":
    run()
