"""Stage: vegetation (M8) -> public/data/v1/veg/v_<i>_<j>.bin, veg/index.json (what the game reads first), veg/stats.json

Every tree and shrub of the detail domain, placed once, here, where the whole city is in view: the run time only reads
placements (src/gen/vegetation.ts) and never searches, classifies or scatters.

Where they stand is the real canopy: the Sentinel-2 dry-season NDVI at 10 m (in the dry season what is still green is
tree and shrub, not grass), WorldCover's tree, shrub and mangrove classes, and the trees OSM maps one by one. A jittered
3.125 m grid of candidates is thinned by that green fraction and by the crown each would carry, kept off buildings, road
surfaces, pitches, water and the hand-built landmarks' sites, and spaced big-trees-first so stands have a size
hierarchy. Species, tone and age come from low-frequency fields, so neighbours share them (groves), as in the model
source (spiderbench trees.js).

A placement is 6 bytes: x, y (12 bits each in its 500 m chunk, 12 cm steps), species (3 bits) with size class (5 bits),
and crown shape (3 bits wide, 2 bits tall) with tone group (3 bits). Yaw, lean, sway phase and tone jitter are hashed
from the position at run time. Chunks are sorted by 125 m cell (4 x 4 a chunk) then Morton order, with the 16 cell
counts stored, so the run time culls by cell without touching a tree.

  uv run python -m accra_pipeline.vegetation            # every pack
  uv run python -m accra_pipeline.vegetation 9,4 10,4   # only these packs (the index and stats keep the others)
  VEG_PREVIEW=/path/dir ...                             # also a picture a pack, for checking against the imagery
"""
from __future__ import annotations

import json
import math
import os
import pickle
import sys
import time
from multiprocessing import get_context
from pathlib import Path

import numpy as np
import shapely
from rasterio.features import rasterize
from rasterio.transform import from_origin
from scipy import ndimage

from .fetch import CACHE, ROOT as PIPE_ROOT
from .frame import CHUNK, CHUNKS_PER_PACK, DETAIL, PACK, PACK_GRID, in_region, region_overlaps
from .pack import container, write

STAGE = CACHE / "stage"
REPO = PIPE_ROOT.parent
OUT = REPO / "public" / "data" / "v1" / "veg"
VEG_VERSION = 1

G = 3.125                 # candidate pitch (m): 160 a chunk, so the grid lines up with chunks and packs
MARGIN = 5                # candidate cells of overlap between packs (spacing sees the neighbours' side)
Q = 4096                  # position steps a chunk
CELLS = 4                 # culling cells a chunk side (125 m)
CHUNK_CAP = 4800          # plants a chunk at most

# species: index = the 3-bit id in a placement; mirrored in src/veg/species.ts
SPECIES = ["street", "park", "elm", "small", "conifer", "shrub", "palm"]
STREET, PARK, ELM, SMALL, CONIFER, SHRUB, PALM = range(7)
# crown radius at scale 1 (m): spiderbench trees.js (the shrub is its 'small' crown squashed low and wide, as its hedge)
BASE_R = np.array([4.4, 6.6, 7.2, 3.8, 4.2, 6.1, 3.9], np.float32)
S0, SSTEP = 0.15, 1.1     # size class k (0..31) -> scale S0 * SSTEP^k (0.15 .. 2.88)
WD0, WDSTEP = 0.8, 0.5 / 7  # crown width class (0..7) -> 0.80 .. 1.30
HT = [0.86, 1.0, 1.14, 1.3]

# Tone options beside the main green (Kobina, 12 Oct 2026): the 3-bit tone of a placement and the share of the plants
# that carry it. The main green (tones 0 and 1, two shades by stand) takes what is left: 73%. The colours are in
# src/veg/species.ts VEG_TONES. The two greens come in patches (a stand shares them); the flowers tree by tree.
TONES = {
    "lighter green": (2, 0.10),
    "yellow-green": (3, 0.08),
    "yellow": (4, 0.035),
    "pink": (5, 0.02),
    "white": (6, 0.02),
    "red": (7, 0.012),          # the flamboyant in flower: umbrella crowns only
}

# Shrub kinds (Kobina, 28 Oct 2026: "let's completely remake the shrubs ... about 15 shrubs ... all shapes and colors"):
# the 4-bit kind of a shrub, kept in x_hi's top four bits (positions are 12). (kind, weight), mirrored in
# src/veg/shrubs.ts SHRUB_GARDEN and SHRUB_WILD: garden kinds by a building in a built-up place, wild kinds elsewhere.
SHRUB_GARDEN = [(0, 9), (1, 5), (2, 9), (3, 5), (4, 10), (5, 9), (6, 10), (7, 8), (8, 6), (9, 7), (10, 7), (11, 5), (12, 4), (13, 3), (14, 6)]
SHRUB_WILD = [(15, 34), (12, 12), (11, 8), (8, 14), (3, 8), (13, 6), (10, 3), (5, 3)]


def pick_kind(table: list, u: np.ndarray) -> np.ndarray:
    """a kind from each u in [0, 1) by the table's weights"""
    w = np.array([t[1] for t in table], np.float64)
    return np.array([t[0] for t in table], np.uint8)[np.minimum(np.searchsorted(np.cumsum(w) / w.sum(), u, side="right"), len(table) - 1)]


LATERITE, EARTH, GRASS, LEAVES, SPARSE, SAND, MUD, ROCK, CONCRETE, WATER = range(10)
M32 = 0xFFFFFFFF


# --------------------------------------------------------------------------------------------- hashing and fields
def h32(x: np.ndarray) -> np.ndarray:
    """lowbias32 on arrays (common.hash32)."""
    x = x.astype(np.uint32)
    x ^= x >> np.uint32(16)
    x *= np.uint32(0x7FEB352D)
    x ^= x >> np.uint32(15)
    x *= np.uint32(0x846CA68B)
    x ^= x >> np.uint32(16)
    return x


def r01(ix: np.ndarray, iy: np.ndarray, salt: int) -> np.ndarray:
    """[0, 1) from two integer arrays and a purpose salt."""
    k = (ix.astype(np.int64) * 73856093) ^ (iy.astype(np.int64) * 19349663) ^ ((salt * 0x9E3779B9) & M32)
    return h32((k & M32).astype(np.uint32)).astype(np.float64) / 4294967296.0


def vnoise(x: np.ndarray, y: np.ndarray, cell: float, salt: int) -> np.ndarray:
    """smooth value noise, 0..1, lattice of `cell` metres"""
    u, v = x / cell, y / cell
    i, j = np.floor(u).astype(np.int64), np.floor(v).astype(np.int64)
    fx, fy = u - i, v - j
    sx, sy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b, c, d = r01(i, j, salt), r01(i + 1, j, salt), r01(i, j + 1, salt), r01(i + 1, j + 1, salt)
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy


def smoothstep(a: float, b: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def morton(qx: np.ndarray, qy: np.ndarray) -> np.ndarray:
    def spread(v):
        v = v.astype(np.uint32)
        v = (v | (v << 8)) & 0x00FF00FF
        v = (v | (v << 4)) & 0x0F0F0F0F
        v = (v | (v << 2)) & 0x33333333
        v = (v | (v << 1)) & 0x55555555
        return v
    return spread(qx) | (spread(qy) << 1)


# --------------------------------------------------------------------------------------------- city-wide inputs
_W: dict = {}


def load() -> None:
    """Everything the packs read, once (the workers inherit it by fork)."""
    t0 = time.time()
    g = np.load(STAGE / "ground.npz")
    packed = g["ground"]
    cls, cover = packed & 15, packed >> 4
    s2 = np.load(STAGE / "s2_composite.npz")
    red, nir = s2["red"], s2["nir"]
    ndvi = np.nan_to_num((nir - red) / (nir + red + 1e-6)).astype(np.float32)
    ndvi = ndimage.gaussian_filter(ndvi, 0.6)          # 10 m blocks would show as squares of trees
    import rasterio
    with rasterio.open(STAGE / "rasters" / "lc_detail10.tif") as ds:
        wc = ds.read(1)
    # closed canopy over about 70 m: forest, where trees crowd and grow tall
    forest = ndimage.uniform_filter((cls == LEAVES).astype(np.float32), 7)
    # the sea (water joined to the southern edge) and the distance to it
    lab, _ = ndimage.label(cls == WATER)
    south = np.unique(lab[-1, :])
    sea = np.isin(lab, south[south > 0])
    d_sea = (ndimage.distance_transform_edt(~sea) * 10).astype(np.float32)
    _W.update(cls=cls, cover=cover, ndvi=ndvi, wc=wc, forest=forest, d_sea=d_sea)
    print(f"  rasters ({time.time() - t0:.0f} s)", file=sys.stderr)

    with open(STAGE / "buildings.pkl", "rb") as f:
        polys = [b["poly"] for b in pickle.load(f)["buildings"]]
    _W["bld"] = (polys, shapely.STRtree(polys))
    print(f"  {len(polys):,} footprints ({time.time() - t0:.0f} s)", file=sys.stderr)

    with open(STAGE / "roads.pkl", "rb") as f:
        R = pickle.load(f)
    roads = []
    for ch in R["chunks"].values():
        roads += [s[0] for s in ch["surfaces"]]
        # and the decks (bridges, the walled ramps up to them, the flyovers' and railways' decks): a tree there grew up
        # through the road (Kobina, 29 Oct 2026: "trees in the roads")
        roads += [b["line"].buffer(b["width"] / 2 + 1.0, cap_style="flat") for b in ch.get("bridges", []) if b["line"].length > 0]
    del R
    roads = [r for r in roads if r is not None and not r.is_empty]
    _W["road"] = (roads, shapely.STRtree(roads))
    print(f"  {len(roads):,} road surfaces ({time.time() - t0:.0f} s)", file=sys.stderr)

    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    # no trees on pitches, tracks, pools, aprons and runways
    bare = []
    for _key, t, geom in osm["areas"]:
        if t.get("leisure") in ("pitch", "track", "swimming_pool", "stadium") or t.get("aeroway") in ("apron", "runway", "taxiway", "helipad") \
                or t.get("amenity") in ("parking", "marketplace", "bus_station", "fuel") or t.get("landuse") in ("quarry", "landfill", "salt_pond"):
            if not geom.is_empty:
                bare.append(shapely.make_valid(geom))
    # nor inside the sites of the hand-built landmarks, which bring their own planting (the three road cuttings' boxes
    # cover whole neighbourhoods: there only the road surfaces count)
    src = (REPO / "src" / "hero" / "landmarks.gen.ts").read_text()
    a = src.index("= [", src.index("export const LANDMARKS")) + 2
    for lm in json.loads(src[a:src.rindex("]") + 1]):
        if not lm["id"].startswith("cut-") and lm["id"] not in ("labadi-beach", "laboma-beach"):       # (theirs: beach.py)
            bare.append(shapely.box(*lm["bounds"]))
    # nor in the storm drains laid by hand (stormdrains.py: the Odaw)
    from . import stormdrains
    bare += [g for g in stormdrains.lying(osm) if not g.is_empty]
    # nor on the two beaches laid by hand (beach.py: Labadi and Laboma)
    from .beach import treeless
    bare += treeless()
    _W["bare"] = (bare, shapely.STRtree(bare))
    trees = []
    for _id, t, x, y in osm["points"]:
        if t.get("natural") != "tree":
            continue
        kind = (t.get("leaf_type") or "") + " " + (t.get("species") or "") + " " + (t.get("genus") or "")
        trees.append((x, y, PALM if "palm" in kind.lower() else CONIFER if "needle" in kind else STREET))
    for kind, _id, t, xy, *_ in osm["lines"]:
        if t.get("natural") == "tree_row" and len(xy) >= 2:
            line = shapely.LineString(xy)
            for d in np.arange(3.0, line.length, 7.5):
                p = line.interpolate(float(d))
                trees.append((p.x, p.y, STREET))
    # mapped trees: x, y, species, crown radius (0 = drawn here), authored (1: it stands exactly there, whatever is near)
    mapped = [(x, y, sp, 0.0, 0.0) for x, y, sp in trees]
    # the hand-built sites' own planting (blender/landmarks/*.py write blender/sites/<id>-plants.json): the models
    # carry no trees since 12 Oct 2026, these stand in their places
    n_auth = 0
    for f in sorted((REPO / "blender" / "sites").glob("*-plants.json")):
        for pl in json.loads(f.read_text()):
            if pl["sp"] == "tree":
                # any broad crown: its scale is the 'street' model's, the species goes by the place (a hash of it)
                h = (int(pl["x"] * 8) * 73856093 ^ int(pl["y"] * 8) * 19349663) % 100
                sp, r = (STREET if h < 45 else PARK if h < 75 else SMALL if h < 90 else ELM), pl["s"] * float(BASE_R[STREET])
            else:
                sp = SPECIES.index(pl["sp"])
                r = pl["s"] * float(BASE_R[sp])
            mapped.append((pl["x"], pl["y"], sp, r, 1.0))
            n_auth += 1
    _W["osm_trees"] = np.array(mapped, np.float64).reshape(-1, 5)
    print(f"  {len(bare)} bare areas, {len(trees):,} mapped trees, {n_auth} planted by hand ({time.time() - t0:.0f} s)", file=sys.stderr)


def at10(a: np.ndarray, x: np.ndarray, y: np.ndarray, fill=0):
    """sample a 10 m raster (row 0 north) at points; `fill` outside the domain"""
    h, w = a.shape
    col = np.floor((x - DETAIL[0]) / 10).astype(np.int64)
    row = np.floor((DETAIL[3] - y) / 10).astype(np.int64)
    ok = (col >= 0) & (col < w) & (row >= 0) & (row < h)
    out = np.full(x.shape, fill, a.dtype)
    out[ok] = a[row[ok], col[ok]]
    return out


# --------------------------------------------------------------------------------------------- one pack
def place_pack(pi: int, pj: int) -> dict | None:
    W = _W
    m = MARGIN * G
    px0, py0 = DETAIL[0] + pi * PACK, DETAIL[1] + pj * PACK
    # occupancy at 1 m over the pack and its margin: buildings, road surfaces, bare areas
    ox0, oy1 = px0 - m - 8, py0 + PACK + m + 8
    n1 = int(PACK + 2 * m + 16)
    tf = from_origin(ox0, oy1, 1.0, 1.0)
    box = shapely.box(ox0, oy1 - n1, ox0 + n1, oy1)

    def mask(key: str) -> np.ndarray:
        geoms, tree = W[key]
        hit = tree.query(box, predicate="intersects")
        if not len(hit):
            return np.zeros((n1, n1), bool)
        return rasterize(((geoms[h], 1) for h in hit), out_shape=(n1, n1), transform=tf, fill=0, dtype="uint8").astype(bool)

    bld = mask("bld")
    d_bld = ndimage.distance_transform_edt(~bld).astype(np.float32) if bld.any() else np.full((n1, n1), 99.0, np.float32)
    blocked = (d_bld < 1.6) | ndimage.binary_dilation(mask("road"), iterations=1) | mask("bare")

    def at1(a: np.ndarray, x: np.ndarray, y: np.ndarray):
        col = np.clip(np.floor(x - ox0).astype(np.int64), 0, n1 - 1)
        row = np.clip(np.floor(oy1 - y).astype(np.int64), 0, n1 - 1)
        return a[row, col]

    # ---------------------------------------------------------------- candidates
    nc = int(round(PACK / G)) + 2 * MARGIN
    ix = int(round(pi * PACK / G)) - MARGIN + np.arange(nc)
    iy = int(round(pj * PACK / G)) - MARGIN + np.arange(nc)
    IX, IY = np.meshgrid(ix, iy)
    IX, IY = IX.ravel(), IY.ravel()
    x = DETAIL[0] + (IX + r01(IX, IY, 1)) * G
    y = DETAIL[1] + (IY + r01(IX, IY, 2)) * G
    c = at10(W["cls"], x, y, WATER)
    nd = at10(W["ndvi"], x, y)
    w = at10(W["wc"], x, y)
    cov = at10(W["cover"], x, y)
    fo = at10(W["forest"], x, y)
    dsea = at10(W["d_sea"], x, y)
    built = (cov > 0) | (c == EARTH) | (c == CONCRETE)

    # the share of the ground under tree crowns
    f = smoothstep(0.20, 0.50, nd)
    f = np.where(c == LEAVES, np.maximum(f, 0.7), f)
    open_grass = (w == 30) & ~built & (c != LEAVES)           # grass and low scrub outside the built city
    f = np.where(open_grass, f * 0.3, f)
    f = np.where(w == 40, f * 0.2, f)                         # crops
    f = np.where(c == SPARSE, f * 0.25, f)
    f = np.where(c == MUD, np.where(w == 95, 0.75, f * 0.08), f)   # mangrove; reeds and mud flats carry none
    f = np.where(c == CONCRETE, f * 0.6, f)
    f = np.where(np.isin(c, (WATER, SAND, ROCK, LATERITE)), 0.0, f)
    forest = (fo > 0.6) & (c == LEAVES)
    mangrove = (c == MUD) & (w == 95)

    # the crown each would carry (radius, m): stands share an age; forest trees are big with a few emergents and an
    # understorey, compound trees are whatever the green around them allows
    u = r01(IX, IY, 3)
    age = 0.62 + 0.76 * vnoise(x, y, 46.0, 21)
    R = np.where(forest, (4.3 + 3.2 * u * u) * age,
                 np.where(built, 2.3 + 3.4 * u ** 1.6 * (0.45 + 0.75 * f), (3.0 + 3.2 * u) * age))
    emergent = forest & (r01(IX, IY, 4) < 0.07)
    R = np.where(emergent, R * 1.45, R)
    under = forest & ~emergent & (r01(IX, IY, 5) < 0.12)
    R = np.where(under, 1.9 + 1.5 * u, R)
    R = np.where(mangrove, 3.4 + 1.8 * u, R)                 # a low closed canopy: few, wide crowns
    db = at1(d_bld, x, y)
    R = np.minimum(R, 1.6 + 1.05 * db)                        # crowns keep off the walls beside them
    R = np.maximum(R, 1.3)

    # thinning: a candidate stands for G^2 of ground; crowns overlap (2.3 R^2 of ground a tree, not pi R^2)
    p = f * (G * G) / (2.3 * R * R)
    tree = (r01(IX, IY, 6) < p) & ~at1(blocked, x, y)

    # shrubs: scrub land, a few over open grass, a fringe where the forest thins
    fs = np.where((c == SPARSE) | (w == 20), 0.9, np.where(open_grass, 0.14, 0.0)) * smoothstep(0.1, 0.3, nd)
    fs *= 0.35 + 1.3 * vnoise(x, y, 23.0, 61)                 # in clumps
    shrub = ~tree & (r01(IX, IY, 7) < fs * (G * G) / 80.0) & ~at1(blocked, x, y) & (db > 1.0)
    Rs = 0.9 + 1.4 * r01(IX, IY, 8)

    # coconut palms: groves on the beaches and just behind them (in clumps: a 45 m field), thinning out over 500 m
    grove_p = smoothstep(0.42, 0.68, vnoise(x, y, 45.0, 71))
    fp = np.where((c == SAND) & (dsea > 15) & (dsea < 260), 0.55, 0.0) \
        + np.where((dsea < 500) & np.isin(c, (EARTH, GRASS, SPARSE, LEAVES, LATERITE)), 0.14 * (1 - dsea / 500), 0.0)
    palm = ~tree & ~shrub & (r01(IX, IY, 16) < fp * grove_p * (G * G) / 55.0) & ~at1(blocked, x, y) & (db > 1.5)
    Rp = 3.1 + 1.5 * r01(IX, IY, 17)

    keep = tree | shrub | palm
    x, y, IX, IY = x[keep], y[keep], IX[keep], IY[keep]
    R = np.where(shrub, Rs, np.where(palm, Rp, R))[keep]
    is_shrub, is_palm = shrub[keep], palm[keep]
    forest, built, mangrove, under, dsea, f = forest[keep], built[keep], mangrove[keep], under[keep], dsea[keep], f[keep]

    # ---------------------------------------------------------------- species, by context and by grove
    n = len(x)
    grove = 0.6 * vnoise(x, y, 70.0, 31) + 0.4 * vnoise(x, y, 26.0, 32)
    u1 = r01(IX, IY, 9)
    gsel = grove * 0.72 + u1 * 0.28
    sp = np.full(n, PARK, np.int32)
    # forest: neem and other broad crowns, umbrella crowns in stands, an understorey of small ones
    sp = np.where(forest, np.select([gsel < 0.46, gsel < 0.72, gsel < 0.88], [PARK, ELM, STREET], SMALL), sp)
    # compounds and streets: mango domes (the small crown grown large), neem, young round street trees, flamboyants
    sp = np.where(built & ~forest, np.select([gsel < 0.36, gsel < 0.66, gsel < 0.88], [SMALL, PARK, STREET], ELM), sp)
    sp = np.where(~built & ~forest, np.select([gsel < 0.4, gsel < 0.68, gsel < 0.9], [PARK, ELM, STREET], SMALL), sp)
    sp = np.where(under | mangrove, SMALL, sp)
    # casuarinas in the last few hundred metres before the sea
    u10 = r01(IX, IY, 10)
    sp = np.where((dsea < 350) & (u10 < 0.2) & ~mangrove, CONIFER, sp)
    # and coconut palms among the trees there; a few in compounds anywhere in the city
    to_palm = ~mangrove & ~forest & (((dsea < 500) & (u10 > 0.2) & (u10 < 0.2 + 0.4 * (1 - dsea / 500))) | (built & (u10 > 0.985)))
    sp = np.where(to_palm, PALM, sp)
    R = np.where(to_palm, 3.1 + 1.5 * r01(IX, IY, 17), R)
    sp = np.where(is_shrub, SHRUB, np.where(is_palm, PALM, sp))

    # mapped trees: they stand where OSM says, ahead of everything generated
    T = W["osm_trees"]
    lo_x, lo_y = px0 - m, py0 - m
    sel = (T[:, 0] >= lo_x) & (T[:, 0] < px0 + PACK + m) & (T[:, 1] >= lo_y) & (T[:, 1] < py0 + PACK + m)
    T = T[sel]
    if len(T):
        tb = at1(bld, T[:, 0], T[:, 1]) & (T[:, 4] == 0)           # (a tree planted by hand stands where it was put)
        T = T[~tb]
    nt = len(T)
    if nt:
        tix, tiy = np.floor(T[:, 0] * 8).astype(np.int64), np.floor(T[:, 1] * 8).astype(np.int64)
        x, y = np.concatenate([T[:, 0], x]), np.concatenate([T[:, 1], y])
        IX, IY = np.concatenate([tix, IX]), np.concatenate([tiy, IY])
        Rt = np.minimum(3.2 + 2.2 * r01(tix, tiy, 3), 1.6 + 1.05 * at1(d_bld, T[:, 0], T[:, 1]))
        Rt = np.where(T[:, 2] == PALM, 3.1 + 1.5 * r01(tix, tiy, 3), np.maximum(Rt, 1.6))
        Rt = np.where(T[:, 3] > 0, T[:, 3], Rt)
        R = np.concatenate([Rt, R])
        sp = np.concatenate([T[:, 2].astype(np.int32), sp])
        forest, mangrove = np.concatenate([np.zeros(nt, bool), forest]), np.concatenate([np.zeros(nt, bool), mangrove])
        built, is_shrub = np.concatenate([np.ones(nt, bool), built]), np.concatenate([T[:, 2] == SHRUB, is_shrub])
        n += nt
    forced = np.zeros(n, bool)
    if nt:
        forced[:nt] = T[:, 4] > 0
    if not n:
        return None

    # ---------------------------------------------------------------- spacing, the biggest first
    prio = R + r01(IX, IY, 11) * 0.8
    prio[:nt] += 100.0
    prio[forced] += 100.0
    order = np.argsort(-prio, kind="stable")
    sep = np.where(forest, 0.40, np.where(is_shrub, 0.55, 0.5))
    HC = 12.0
    grid: dict[tuple[int, int], list[int]] = {}
    ok = np.zeros(n, bool)
    xs, ys, Rl, sl, fl = x.tolist(), y.tolist(), R.tolist(), sep.tolist(), forced.tolist()
    for k in order.tolist():
        xk, yk, rk, sk = xs[k], ys[k], Rl[k], sl[k]
        cx, cy = int(xk // HC), int(yk // HC)
        clash = False
        for gx in (() if fl[k] else (cx - 1, cx, cx + 1)):         # (planted by hand: it stands, whatever is near)
            for gy in (cy - 1, cy, cy + 1):
                for q in grid.get((gx, gy), ()):
                    d = sk * (Rl[q] + rk)
                    if (xs[q] - xk) ** 2 + (ys[q] - yk) ** 2 < d * d:
                        clash = True
                        break
                if clash:
                    break
            if clash:
                break
        if not clash:
            ok[k] = True
            grid.setdefault((cx, cy), []).append(k)
    # a cap a chunk (the densest stands): the smallest go first
    cki = np.floor((x - DETAIL[0]) / CHUNK).astype(np.int64) * 4096 + np.floor((y - DETAIL[1]) / CHUNK).astype(np.int64)
    for kk, cnt in zip(*np.unique(cki[ok], return_counts=True)):
        if cnt > CHUNK_CAP:
            idx = np.flatnonzero(ok & (cki == kk))
            ok[idx[np.argsort(-prio[idx], kind="stable")[CHUNK_CAP:]]] = False
    inside = (x >= px0) & (x < px0 + PACK) & (y >= py0) & (y < py0 + PACK) \
        & in_region(x, y)
    ok &= inside
    x, y, IX, IY, R, sp = x[ok], y[ok], IX[ok], IY[ok], R[ok], sp[ok]
    forest, built, mangrove, is_shrub = forest[ok], built[ok], mangrove[ok], is_shrub[ok]
    n = len(x)
    if not n:
        return None

    # ---------------------------------------------------------------- size, shape and tone classes
    s = np.clip(R / BASE_R[sp], S0, S0 * SSTEP ** 31)
    kS = np.clip(np.round(np.log(s / S0) / math.log(SSTEP)), 0, 31).astype(np.uint8)
    u2, u3, u4 = r01(IX, IY, 12), r01(IX, IY, 13), r01(IX, IY, 14)
    # open-grown crowns spread, forest crowns are drawn up; a third are plainly round
    wd = np.where(forest, 0.86 + 0.26 * u2, 0.95 + 0.35 * u2)
    kW = np.clip(np.round((wd - WD0) / WDSTEP), 0, 7).astype(np.uint8)
    kH = np.where(forest, np.select([u3 < 0.15, u3 < 0.5, u3 < 0.85], [1, 2, 3], 3), np.select([u3 < 0.22, u3 < 0.7, u3 < 0.93], [0, 1, 2], 3)).astype(np.uint8)
    kH = np.where(is_shrub, np.minimum(kH, 2), kH).astype(np.uint8)
    # tone (TONES): the main green in two shades by stand; the lighter greens in patches (a stand field, so their share
    # of the plants is the weight but neighbours agree); the flowers tree by tree
    stand = 0.7 * vnoise(x, y, 65.0, 41) + 0.3 * u4
    kT = (stand > 0.5).astype(np.uint8)
    w = {k: v[1] for k, v in TONES.items()}
    flowers = [("yellow", sp != CONIFER), ("pink", sp != CONIFER), ("white", sp != CONIFER), ("red", sp == ELM)]
    uf, lo = r01(IX, IY, 15), 0.0
    flowering = np.zeros(n, bool)
    for name, allowed in flowers:
        hit = (uf >= lo) & (uf < lo + w[name]) & allowed & ~mangrove & (sp != PALM)
        kT = np.where(hit, TONES[name][0], kT)
        flowering |= hit
        lo += w[name]
    vg = np.mod(vnoise(x, y, 90.0, 43) * 3.7 + 0.3 * r01(IX, IY, 18), 1.0) * (1 - lo)
    for name in ("lighter green", "yellow-green"):
        hit = ~flowering & (vg < w[name]) & ~mangrove
        kT = np.where(hit, TONES[name][0], kT)
        vg = np.where(hit, 9.0, vg - w[name])
    kT = kT.astype(np.uint8)
    kH = np.where(mangrove, 0, kH).astype(np.uint8)
    # shrubs: a kind, in patches (a 30 m field, so neighbours are mostly of a kind), garden kinds within 25 m of a
    # building in a built-up place; and any of their kind's eight tones (src/veg/shrubs.ts: flower colours, leaf forms)
    is_sh = sp == SHRUB
    patch = 0.65 * vnoise(x, y, 30.0, 81) + 0.35 * r01(IX, IY, 19)
    garden = built & (at1(d_bld, x, y) < 25)
    kind = np.where(is_sh, np.where(garden, pick_kind(SHRUB_GARDEN, patch), pick_kind(SHRUB_WILD, patch)), 0).astype(np.uint8)
    kT = np.where(is_sh, np.minimum(7, np.floor(r01(IX, IY, 20) * 8)), kT).astype(np.uint8)

    # ---------------------------------------------------------------- chunks, cells, order
    ci = np.floor((x - DETAIL[0]) / CHUNK).astype(np.int64)
    cj = np.floor((y - DETAIL[1]) / CHUNK).astype(np.int64)
    lx, ly = x - (DETAIL[0] + ci * CHUNK), y - (DETAIL[1] + cj * CHUNK)
    qx = np.clip(np.floor(lx / CHUNK * Q), 0, Q - 1).astype(np.uint16)
    qy = np.clip(np.floor(ly / CHUNK * Q), 0, Q - 1).astype(np.uint16)
    cell = (qy // (Q // CELLS)).astype(np.int64) * CELLS + (qx // (Q // CELLS))
    key = ((cj * 4096 + ci) * 16 + cell) * (1 << 24) + morton(qx, qy).astype(np.int64)
    o = np.argsort(key, kind="stable")
    ci, cj, qx, qy, cell, kS, kW, kH, kT, sp, kind = ci[o], cj[o], qx[o], qy[o], cell[o], kS[o], kW[o], kH[o], kT[o], sp[o], kind[o]
    a = (sp.astype(np.uint8) << 5) | kS
    b = (kW << 5) | (kH << 3) | kT
    chunks, cells = [], []
    ck = cj * 4096 + ci
    starts = np.flatnonzero(np.r_[True, ck[1:] != ck[:-1]])
    ends = np.r_[starts[1:], n]
    for s0, s1 in zip(starts.tolist(), ends.tolist()):
        chunks.append([int(ci[s0]), int(cj[s0]), s0, s1 - s0])
        cells.append(np.bincount(cell[s0:s1], minlength=CELLS * CELLS).astype(np.uint16))
    counts = np.bincount(sp, minlength=len(SPECIES)).tolist()
    meta = {"kind": "veg", "version": VEG_VERSION, "pack": [pi, pj], "chunks": chunks, "q": Q, "cells": CELLS, "shrubKinds": True}
    sec = {"x_lo": (qx & 255).astype(np.uint8), "x_hi": ((qx >> 8) | (kind.astype(np.uint16) << 4)).astype(np.uint8), "y_lo": (qy & 255).astype(np.uint8),
           "y_hi": (qy >> 8).astype(np.uint8), "a": a, "b": b, "cells": np.concatenate(cells)}
    file = f"veg/v_{pi}_{pj}.bin"
    size = write(OUT.parent / file, container(meta, sec))

    prev = os.environ.get("VEG_PREVIEW")
    if prev:
        preview(Path(prev), pi, pj, DETAIL[0] + ci * CHUNK + (qx + 0.5) * CHUNK / Q, DETAIL[1] + cj * CHUNK + (qy + 0.5) * CHUNK / Q,
                S0 * SSTEP ** kS.astype(np.float64) * BASE_R[sp], sp, bld, ox0, oy1)
    return {"i": pi, "j": pj, "file": file, "bytes": size, "plants": n, "species": counts,
            "chunks": [[c[0], c[1], c[3]] for c in chunks]}


def preview(folder: Path, pi: int, pj: int, x, y, R, sp, bld, ox0, oy1) -> None:
    """the pack from above at 1 m: footprints grey, crowns as discs coloured by species"""
    from PIL import Image, ImageDraw
    n1 = bld.shape[0]
    img = Image.fromarray(np.where(bld, 150, 235).astype(np.uint8)).convert("RGB")
    d = ImageDraw.Draw(img, "RGBA")
    cols = [(60, 140, 60), (30, 105, 45), (110, 150, 40), (20, 80, 60), (40, 70, 110), (150, 140, 60)]
    for xi, yi, ri, si in zip(x.tolist(), y.tolist(), R.tolist(), sp.tolist()):
        cx, cy = xi - ox0, oy1 - yi
        d.ellipse([cx - ri, cy - ri, cx + ri, cy + ri], fill=cols[si] + (150,))
    folder.mkdir(parents=True, exist_ok=True)
    img.save(folder / f"veg_{pi}_{pj}.png")


def _job(pp: tuple[int, int]) -> dict | None:
    return place_pack(*pp)


def run(only: list[tuple[int, int]] | None = None) -> None:
    t0 = time.time()
    load()
    todo = only or [(i, j) for j in range(PACK_GRID.ny) for i in range(PACK_GRID.nx)
                    if region_overlaps(DETAIL[0] + i * PACK, DETAIL[1] + j * PACK, DETAIL[0] + (i + 1) * PACK, DETAIL[1] + (j + 1) * PACK)]
    OUT.mkdir(parents=True, exist_ok=True)
    procs = int(os.environ.get("VEG_PROCS", "6"))
    if procs > 1 and len(todo) > 1:
        with get_context("fork").Pool(procs) as pool:
            res = pool.map(_job, todo, chunksize=1)
    else:
        res = [_job(p) for p in todo]
    done = {(r["i"], r["j"]): r for r in res if r}
    # stats.json lists every pack on disk: a partial run keeps the others' entries
    stats_path = OUT / "stats.json"
    if only and stats_path.exists():
        old = json.loads(stats_path.read_text())
        chunks_old: dict[tuple[int, int], list] = {}
        for ci, cj, cnt in old.get("chunks", []):
            chunks_old.setdefault((ci // CHUNKS_PER_PACK, cj // CHUNKS_PER_PACK), []).append([ci, cj, cnt])
        for pk in old["packs"]:
            k = (pk["i"], pk["j"])
            if k not in done and k not in todo:
                done[k] = {**pk, "chunks": chunks_old.get(k, [])}
    packs = [done[k] for k in sorted(done, key=lambda k: (k[1], k[0]))]
    total = sum(p["plants"] for p in packs)
    by_sp = np.sum([p["species"] for p in packs], axis=0).tolist() if packs else []
    chunks = [c for p in packs for c in p["chunks"]]
    size = sum(p["bytes"] for p in packs)
    stats = {
        "version": VEG_VERSION, "q": Q, "cells": CELLS, "species": SPECIES, "baseR": [round(float(v), 2) for v in BASE_R],
        "scale": [S0, SSTEP], "width": [WD0, round(WDSTEP, 6)], "height": HT,
        "plants": total, "bySpecies": by_sp, "bytes": size,
        "packs": [{k: p[k] for k in ("i", "j", "file", "bytes", "plants", "species")} for p in packs], "chunks": chunks,
    }
    stats_path.write_text(json.dumps(stats, separators=(",", ":")))
    # index.json is all the game reads before the city is flyable: a bit a chunk that holds plants (the pack's file
    # name follows from the chunk)
    nx, ny = int(round((DETAIL[2] - DETAIL[0]) / CHUNK)), int(round((DETAIL[3] - DETAIL[1]) / CHUNK))
    bits = bytearray((nx * ny + 7) // 8)
    for ci, cj, cnt in chunks:
        if cnt:
            k = ci + cj * nx
            bits[k >> 3] |= 1 << (k & 7)
    index_path = OUT / "index.json"
    index_path.write_text(json.dumps({"version": VEG_VERSION, "plants": total, "bytes": size, "grid": [nx, ny], "has": bits.hex()},
                                     separators=(",", ":")))
    mx = max((c[2] for c in chunks), default=0)
    print(f"vegetation: {total:,} plants {dict(zip(SPECIES, by_sp))} in {len(packs)} packs, {len(chunks)} chunks "
          f"(most in one {mx:,}), {size / 1e6:.2f} MB gzip, index {index_path.stat().st_size} bytes, "
          f"{time.time() - t0:.0f} s", file=sys.stderr)


if __name__ == "__main__":
    args = [tuple(int(v) for v in a.split(",")) for a in sys.argv[1:]]
    run(args or None)
