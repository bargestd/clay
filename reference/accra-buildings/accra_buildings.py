#!/usr/bin/env python3
"""
accra_buildings.py - turn real Accra building footprints into game-ready 3D tiles.

Pipeline
  1. Footprints  : OpenStreetMap via Overpass (cached to disk), optionally topped up
                   with Google Open Buildings v3 polygons where OSM has gaps.
  2. Heights     : OSM height / building:levels tags  ->  Open Buildings 2.5D height
                   raster (optional GeoTIFF)  ->  deterministic heuristic by type & area.
  3. Ground      : optional DEM GeoTIFF for base elevation (else everything sits on y=0).
  4. Geometry    : extruded walls (UVs in metres, for facade shaders) + earcut roofs,
                   flat normals, per-building colour tints.
  5. Output      : one GLB per square chunk + manifest.json + landmarks.json.

Coordinate frame (Three.js friendly): metres, +X east, +Y up, -Z north, origin at --origin.
"""

import argparse
import csv
import gzip
import json
import math
import os
import re
import struct
import sys
import time
from collections import Counter, defaultdict

import mapbox_earcut as earcut
import numpy as np
import shapely
from shapely import wkt as shapely_wkt
from shapely.geometry import LineString, Polygon, box, mapping
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, polygonize, unary_union
from shapely.strtree import STRtree
from shapely.validation import make_valid

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
# south, west, north, east - central Accra: Jamestown/CBD, Osu, Ridge, Adabraka,
# Cantonments, Labone, Airport City, Dzorwulu.
DEFAULT_BBOX = (5.535, -0.235, 5.625, -0.150)
FLOOR_H = 3.2  # metres per storey; viewer.html uses the same value for window rows

OVERPASS_QUERY = """
[out:json][timeout:240];
(
  way["building"]({s},{w},{n},{e});
  relation["building"]["type"="multipolygon"]({s},{w},{n},{e});
);
out geom;
"""


# --------------------------------------------------------------------------- utils

def log(*a):
    print(*a, file=sys.stderr, flush=True)


def hash01(key, salt=0):
    """Deterministic pseudo-random in [0,1) from an integer key (splitmix64)."""
    x = (key * 0x9E3779B97F4A7C15 + salt * 0xBF58476D1CE4E5B9) & 0xFFFFFFFFFFFFFFFF
    x ^= x >> 30
    x = (x * 0xBF58476D1CE4E5B9) & 0xFFFFFFFFFFFFFFFF
    x ^= x >> 27
    x = (x * 0x94D049BB133111EB) & 0xFFFFFFFFFFFFFFFF
    x ^= x >> 31
    return (x >> 11) / float(1 << 53)


def srgb_hex_to_linear_u8(hexstr):
    """glTF vertex colours are linear; palettes are authored in sRGB."""
    c = [int(hexstr[i:i + 2], 16) / 255.0 for i in (1, 3, 5)]
    lin = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
    return [int(round(v * 255)) for v in lin] + [255]


# Accra-ish palettes: painted render, sand, cream, terracotta, pastel; roofs are a
# mix of grey/rusted/painted metal sheet and flat concrete.
WALL_PALETTE = [srgb_hex_to_linear_u8(h) for h in (
    "#efe9dc", "#e8dcc4", "#f3efe6", "#e6cfa7", "#d9b38c", "#c98f6b",
    "#e9e1a8", "#bcd3c2", "#b9cbd9", "#d8d2c8", "#cfc6b5", "#e7d3c9")]
METAL_ROOFS = [srgb_hex_to_linear_u8(h) for h in (
    "#8e9196", "#a3a6a8", "#7a5a45", "#8a4b36", "#3f5f7f", "#6d7a63", "#9b9585")]
CONCRETE_ROOFS = [srgb_hex_to_linear_u8(h) for h in ("#a9a49b", "#b8b3a9", "#9c978e", "#c2bdb3")]


# ------------------------------------------------------------------- projection

class LocalProjection:
    """Local tangent-plane approximation around (lat0, lon0).

    Error is well under a metre across a ~10 km city extent, which is plenty for a game.
    """

    def __init__(self, lat0, lon0):
        phi = math.radians(lat0)
        self.lat0, self.lon0 = lat0, lon0
        self.m_per_deg_lat = (111132.92 - 559.82 * math.cos(2 * phi)
                              + 1.175 * math.cos(4 * phi) - 0.0023 * math.cos(6 * phi))
        self.m_per_deg_lon = (111412.84 * math.cos(phi) - 93.5 * math.cos(3 * phi)
                              + 0.118 * math.cos(5 * phi))

    def coords_to_en(self, c):
        """Nx2 (lon, lat) -> Nx2 (east, north) metres."""
        return np.column_stack(((c[:, 0] - self.lon0) * self.m_per_deg_lon,
                                (c[:, 1] - self.lat0) * self.m_per_deg_lat))

    def geom_to_en(self, g):
        return shapely.transform(g, self.coords_to_en)


# ------------------------------------------------------------------ data sources

def fetch_overpass(bbox, tile_deg, cache_path):
    import requests

    s, w, n, e = bbox
    elements = {}
    lat_steps = s + tile_deg * np.arange(max(1, math.ceil((n - s) / tile_deg - 1e-9)))
    lon_steps = w + tile_deg * np.arange(max(1, math.ceil((e - w) / tile_deg - 1e-9)))
    total = len(lat_steps) * len(lon_steps)
    k = 0
    for la in lat_steps:
        for lo in lon_steps:
            k += 1
            q = OVERPASS_QUERY.format(s=la, w=lo, n=min(la + tile_deg, n), e=min(lo + tile_deg, e))
            for attempt in range(5):
                try:
                    r = requests.post(OVERPASS_URL, data={"data": q}, timeout=300,
                                      headers={"User-Agent": "accra-buildings/1.0 (game prototype)"})
                except requests.RequestException as ex:
                    log(f"  tile {k}/{total}: {ex}; retrying")
                    time.sleep(10 * (attempt + 1))
                    continue
                if r.status_code == 200:
                    break
                if r.status_code in (429, 502, 503, 504):
                    log(f"  tile {k}/{total}: HTTP {r.status_code}, backing off")
                    time.sleep(20 * (attempt + 1))
                    continue
                r.raise_for_status()
            else:
                raise RuntimeError("Overpass kept failing; try a smaller --fetch-tile or later")
            got = r.json().get("elements", [])
            for el in got:
                elements[(el["type"], el["id"])] = el
            log(f"  tile {k}/{total}: {len(got)} elements ({len(elements)} unique)")
            time.sleep(1.0)  # be polite to the public Overpass instance
    data = {"bbox": list(bbox), "fetched": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "elements": list(elements.values())}
    with open(cache_path, "w") as f:
        json.dump(data, f)
    log(f"Cached {len(elements)} OSM elements -> {cache_path}")
    return data


def osm_way_polygon(el):
    g = el.get("geometry")
    if not g or len(g) < 4:
        return None
    coords = [(p["lon"], p["lat"]) for p in g if p]
    if len(coords) < 4 or coords[0] != coords[-1]:
        return None  # unclosed building ways are mapping errors; skip
    return Polygon(coords)


def osm_relation_polygon(el):
    outers, inners = [], []
    for m in el.get("members", []):
        if m.get("type") != "way" or not m.get("geometry"):
            continue
        pts = [(p["lon"], p["lat"]) for p in m["geometry"] if p]
        if len(pts) < 2:
            continue
        (inners if m.get("role") == "inner" else outers).append(LineString(pts))

    def assemble(lines):
        if not lines:
            return None
        polys = list(polygonize(linemerge(lines)))
        return unary_union(polys) if polys else None

    outer = assemble(outers)
    if outer is None or outer.is_empty:
        return None
    inner = assemble(inners)
    if inner is not None and not inner.is_empty:
        outer = outer.difference(inner)
    return outer


def iter_polygons(g):
    if g is None or g.is_empty:
        return
    if g.geom_type == "Polygon":
        yield g
    elif hasattr(g, "geoms"):
        for sub in g.geoms:
            yield from iter_polygons(sub)


def load_open_buildings_csv(path, bbox, min_conf):
    """Google Open Buildings v3 CSV(.gz): latitude, longitude, ..., confidence, geometry (WKT)."""
    s, w, n, e = bbox
    opener = gzip.open if path.endswith(".gz") else open
    out = []
    with opener(path, "rt", newline="") as f:
        for i, row in enumerate(csv.DictReader(f)):
            try:
                lat, lon = float(row["latitude"]), float(row["longitude"])
                if not (s <= lat <= n and w <= lon <= e):
                    continue
                if float(row.get("confidence", 1)) < min_conf:
                    continue
                g = shapely_wkt.loads(row["geometry"])
            except (KeyError, ValueError, shapely.errors.GEOSException):
                continue
            out.append(("openbuildings", i, g, {"building": "yes"}))
    return out


class RasterSampler:
    """Samples a single-band GeoTIFF inside building footprints (lon/lat polygons)."""

    def __init__(self, path):
        import rasterio
        from rasterio.crs import CRS

        self.ds = rasterio.open(path)
        self.arr = self.ds.read(1, masked=True).astype("float32")
        self.is_geographic = self.ds.crs is None or self.ds.crs == CRS.from_epsg(4326)
        log(f"Raster {os.path.basename(path)}: {self.ds.width}x{self.ds.height}, crs={self.ds.crs}")

    def values_in(self, poly_ll, buffer_deg=0.0):
        from rasterio.features import geometry_mask
        from rasterio.warp import transform_geom
        from rasterio.windows import Window, from_bounds

        g = poly_ll.buffer(buffer_deg) if buffer_deg else poly_ll
        geom = mapping(g)
        if not self.is_geographic:
            geom = transform_geom("EPSG:4326", self.ds.crs, geom)
            g = shapely.geometry.shape(geom)
        win = from_bounds(*g.bounds, transform=self.ds.transform)
        r0 = max(int(math.floor(win.row_off)), 0)
        c0 = max(int(math.floor(win.col_off)), 0)
        r1 = min(int(math.ceil(win.row_off + win.height)) + 1, self.arr.shape[0])
        c1 = min(int(math.ceil(win.col_off + win.width)) + 1, self.arr.shape[1])
        if r1 <= r0 or c1 <= c0:
            return None
        sub = self.arr[r0:r1, c0:c1]
        tr = self.ds.window_transform(Window(c0, r0, c1 - c0, r1 - r0))
        outside = geometry_mask([geom], out_shape=sub.shape, transform=tr, all_touched=True)
        vals = np.ma.array(sub, mask=np.ma.getmaskarray(sub) | outside).compressed()
        return vals if vals.size else None


# ---------------------------------------------------------------------- heights

NUM_RE = re.compile(r"[-+]?\d*\.?\d+")


def parse_length(v):
    if v is None:
        return None
    s = str(v).strip().lower().replace(",", ".")
    m = NUM_RE.search(s)
    if not m:
        return None
    x = float(m.group())
    if "'" in s or "ft" in s:
        x *= 0.3048
    return x if 0 < x < 700 else None


# building=* -> (min storeys, max storeys, storey height)
TYPE_RULES = {
    "house": (1, 2, FLOOR_H), "detached": (1, 2, FLOOR_H), "semidetached_house": (1, 2, FLOOR_H),
    "residential": (1, 2, FLOOR_H), "terrace": (1, 2, FLOOR_H), "bungalow": (1, 1, FLOOR_H),
    "apartments": (3, 6, FLOOR_H), "dormitory": (2, 4, FLOOR_H), "hotel": (3, 7, FLOOR_H),
    "commercial": (2, 4, FLOOR_H), "office": (3, 6, FLOOR_H), "retail": (1, 3, FLOOR_H),
    "supermarket": (1, 2, 4.5), "industrial": (1, 1, 7.0), "warehouse": (1, 1, 7.5),
    "church": (1, 1, 9.0), "cathedral": (1, 1, 14.0), "mosque": (1, 2, 5.0),
    "school": (1, 2, FLOOR_H), "university": (2, 3, FLOOR_H), "college": (2, 3, FLOOR_H),
    "hospital": (2, 4, 3.6), "civic": (2, 3, 3.6), "government": (2, 4, 3.6), "public": (2, 3, 3.6),
    "hut": (1, 1, 2.8), "shed": (1, 1, 2.6), "garage": (1, 1, 2.8), "garages": (1, 1, 2.8),
    "kiosk": (1, 1, 2.6), "container": (1, 1, 2.6), "toilets": (1, 1, 2.8), "service": (1, 1, 3.0),
    "stadium": (1, 1, 18.0), "grandstand": (1, 1, 12.0),
}


def heuristic_height(btype, area, key):
    rule = TYPE_RULES.get(btype)
    if rule:
        lo, hi, fh = rule
    elif area < 60:
        lo, hi, fh = 1, 1, FLOOR_H
    elif area < 200:
        lo, hi, fh = 1, 2, FLOOR_H
    elif area < 800:
        lo, hi, fh = 1, 3, FLOOR_H
    else:
        lo, hi, fh = 2, 4, FLOOR_H
    levels = lo + int(hash01(key, 1) * (hi - lo + 1))
    return levels * fh, levels


def resolve_height(tags, area_m2, key, height_sampler, poly_ll, raster_min_h):
    """Returns (height_above_ground, min_height, levels_or_None, source)."""
    h = parse_length(tags.get("height")) or parse_length(tags.get("building:height"))
    lv = parse_length(tags.get("building:levels"))
    roof_lv = parse_length(tags.get("roof:levels")) or 0.0
    min_h = parse_length(tags.get("min_height"))
    min_lv = parse_length(tags.get("building:min_level"))
    base = min_h if min_h is not None else (min_lv * FLOOR_H if min_lv else 0.0)

    if tags.get("building") == "roof":  # canopies, fuel-station roofs
        top = h or 5.0
        return top, base or max(top - 0.6, 2.4), None, "canopy"
    if h:
        return h, base, lv, "tag:height"
    if lv:
        return (lv + roof_lv) * FLOOR_H, base, lv, "tag:levels"
    if height_sampler is not None:
        vals = height_sampler.values_in(poly_ll)
        if vals is not None:
            vals = vals[vals > raster_min_h]
            if vals.size:
                rh = float(np.median(vals))
                return max(rh, 2.8), base, None, "raster"
    hh, levels = heuristic_height(tags.get("building", "yes"), area_m2, key)
    return hh, base, levels, "heuristic"


# --------------------------------------------------------------------- geometry

class ChunkBuilder:
    def __init__(self):
        self.parts = {"walls": defaultdict(list), "roofs": defaultdict(list)}
        self.vcount = {"walls": 0, "roofs": 0}
        self.buildings = 0

    def add(self, kind, pos, nrm, uv, col, idx):
        p = self.parts[kind]
        p["idx"].append(idx + self.vcount[kind])
        p["pos"].append(pos)
        p["nrm"].append(nrm)
        p["uv"].append(uv)
        p["col"].append(col)
        self.vcount[kind] += len(pos)

    def primitive(self, kind):
        p = self.parts[kind]
        if not p["pos"]:
            return None
        pos = np.concatenate(p["pos"]).astype(np.float32)
        nrm = np.concatenate(p["nrm"]).astype(np.float32)
        uv = np.concatenate(p["uv"]).astype(np.float32)
        col = np.concatenate(p["col"]).astype(np.uint8)
        idx = np.concatenate(p["idx"]).astype(np.uint32).reshape(-1, 3)
        # Make every triangle wind counter-clockwise around its intended normal.
        a, b, c = pos[idx[:, 0]], pos[idx[:, 1]], pos[idx[:, 2]]
        face_n = np.cross(b - a, c - a)
        flip = np.einsum("ij,ij->i", face_n, nrm[idx[:, 0]]) < 0
        idx[flip] = idx[flip][:, [0, 2, 1]]
        return {"pos": pos, "nrm": nrm, "uv": uv, "col": col, "idx": idx.reshape(-1)}


def ring_walls(ring_en, y0, y1, ground, color):
    c = np.asarray(ring_en)[:, :2]
    if np.allclose(c[0], c[-1]):
        c = c[:-1]
    p0 = c
    p1 = np.roll(c, -1, axis=0)
    d = p1 - p0
    length = np.hypot(d[:, 0], d[:, 1])
    keep = length > 1e-3
    p0, p1, d, length = p0[keep], p1[keep], d[keep], length[keep]
    m = len(p0)
    if m < 2:
        return None
    u0 = np.concatenate(([0.0], np.cumsum(length)[:-1]))
    u1 = u0 + length
    # Outward normal for a CCW exterior / CW interior ring in (east, north) is to the
    # right of travel: (dn, -de). In three.js space (x=e, z=-n) that is (dn, 0, de).
    nx, nz = d[:, 1] / length, d[:, 0] / length

    pos = np.empty((m, 4, 3), np.float64)
    pos[:, 0] = np.column_stack((p0[:, 0], np.full(m, y0), -p0[:, 1]))
    pos[:, 1] = np.column_stack((p1[:, 0], np.full(m, y0), -p1[:, 1]))
    pos[:, 2] = np.column_stack((p1[:, 0], np.full(m, y1), -p1[:, 1]))
    pos[:, 3] = np.column_stack((p0[:, 0], np.full(m, y1), -p0[:, 1]))
    nrm = np.repeat(np.column_stack((nx, np.zeros(m), nz))[:, None, :], 4, axis=1)
    v0, v1 = y0 - ground, y1 - ground  # facade v measured from ground -> window rows line up
    uv = np.empty((m, 4, 2), np.float64)
    uv[:, 0] = np.column_stack((u0, np.full(m, v0)))
    uv[:, 1] = np.column_stack((u1, np.full(m, v0)))
    uv[:, 2] = np.column_stack((u1, np.full(m, v1)))
    uv[:, 3] = np.column_stack((u0, np.full(m, v1)))
    base = (np.arange(m) * 4)[:, None]
    idx = (base + np.array([0, 1, 2, 0, 2, 3])).reshape(-1)
    col = np.tile(np.asarray(color, np.uint8), (m * 4, 1))
    return pos.reshape(-1, 3), nrm.reshape(-1, 3), uv.reshape(-1, 2), col, idx


def cap(poly_en, y, up, color):
    rings = [np.asarray(poly_en.exterior.coords)[:-1, :2]]
    rings += [np.asarray(r.coords)[:-1, :2] for r in poly_en.interiors]
    verts = np.concatenate(rings).astype(np.float64)
    ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
    tri = earcut.triangulate_float64(verts, ends)
    if tri.size == 0:
        return None
    n = len(verts)
    pos = np.column_stack((verts[:, 0], np.full(n, y), -verts[:, 1]))
    nrm = np.tile([0.0, 1.0 if up else -1.0, 0.0], (n, 1))
    uv = verts.copy()  # planar, metres
    col = np.tile(np.asarray(color, np.uint8), (n, 1))
    return pos, nrm, uv, col, tri.astype(np.int64)


# --------------------------------------------------------------------- GLB writer

def write_glb(path, mesh_name, prims):
    """prims: list of (primitive dict, material index). Minimal, spec-valid glTF 2.0."""
    bin_parts, views, accessors, gl_prims = [], [], [], []
    offset = 0

    def add_view(arr, target):
        nonlocal offset
        data = np.ascontiguousarray(arr).tobytes()
        pad = (-len(data)) % 4
        views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(data), "target": target})
        bin_parts.append(data + b"\x00" * pad)
        offset += len(data) + pad
        return len(views) - 1

    def add_acc(arr, ctype, atype, target, normalized=False, minmax=False):
        v = add_view(arr, target)
        acc = {"bufferView": v, "componentType": ctype, "count": int(arr.shape[0]), "type": atype}
        if normalized:
            acc["normalized"] = True
        if minmax:
            acc["min"] = arr.min(axis=0).astype(float).tolist()
            acc["max"] = arr.max(axis=0).astype(float).tolist()
        accessors.append(acc)
        return len(accessors) - 1

    for p, mat in prims:
        idx = p["idx"]
        if p["pos"].shape[0] < 65536:
            idx_arr, idx_ct = idx.astype(np.uint16), 5123
        else:
            idx_arr, idx_ct = idx.astype(np.uint32), 5125
        attrs = {
            "POSITION": add_acc(p["pos"], 5126, "VEC3", 34962, minmax=True),
            "NORMAL": add_acc(p["nrm"], 5126, "VEC3", 34962),
            "TEXCOORD_0": add_acc(p["uv"], 5126, "VEC2", 34962),
            "COLOR_0": add_acc(p["col"], 5121, "VEC4", 34962, normalized=True),
        }
        ia = add_acc(idx_arr.reshape(-1), idx_ct, "SCALAR", 34963)
        gl_prims.append({"attributes": attrs, "indices": ia, "material": mat, "mode": 4})

    gltf = {
        "asset": {"version": "2.0", "generator": "accra_buildings.py"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"name": mesh_name, "mesh": 0}],
        "meshes": [{"name": mesh_name, "primitives": gl_prims}],
        "materials": [
            {"name": "facade", "pbrMetallicRoughness": {
                "baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0.0, "roughnessFactor": 0.88}},
            {"name": "roof", "pbrMetallicRoughness": {
                "baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0.15, "roughnessFactor": 0.72}},
        ],
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": offset}],
    }
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * ((-len(js)) % 4)
    binb = b"".join(bin_parts)
    total = 12 + 8 + len(js) + 8 + len(binb)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A))
        f.write(js)
        f.write(struct.pack("<II", len(binb), 0x004E4942))
        f.write(binb)
    return total


# ------------------------------------------------------------------------- main

def parse_args():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--bbox", default=",".join(map(str, DEFAULT_BBOX)),
                    help="south,west,north,east in degrees (default: central Accra)")
    ap.add_argument("--origin", help="lat,lon of the scene origin (default: bbox centre)")
    ap.add_argument("--osm", default="osm_cache.json", help="Overpass JSON cache (fetched if missing)")
    ap.add_argument("--refetch", action="store_true", help="ignore the cache and download again")
    ap.add_argument("--fetch-tile", type=float, default=0.03, help="Overpass request tile size in degrees")
    ap.add_argument("--open-buildings", help="Open Buildings v3 CSV(.gz) to fill OSM gaps")
    ap.add_argument("--ob-confidence", type=float, default=0.75)
    ap.add_argument("--heights", help="GeoTIFF of building heights (Open Buildings 2.5D export)")
    ap.add_argument("--raster-min", type=float, default=1.5, help="ignore raster heights below this")
    ap.add_argument("--dem", help="GeoTIFF terrain elevation (e.g. Copernicus GLO-30) for base heights")
    ap.add_argument("--sink", type=float, default=0.6, help="metres to sink walls below ground on DEM")
    ap.add_argument("--chunk", type=float, default=500.0, help="chunk size in metres")
    ap.add_argument("--min-area", type=float, default=6.0, help="drop footprints smaller than this (m^2)")
    ap.add_argument("--simplify", type=float, default=0.2, help="footprint simplification tolerance (m)")
    ap.add_argument("--exclude", default="", help="comma list like way/123,relation/45 (for hand-made landmarks)")
    ap.add_argument("--out", default="out", help="output directory")
    return ap.parse_args()


def main():
    args = parse_args()
    bbox = tuple(float(v) for v in args.bbox.split(","))
    s, w, n, e = bbox
    if args.origin:
        lat0, lon0 = (float(v) for v in args.origin.split(","))
    else:
        lat0, lon0 = (s + n) / 2, (w + e) / 2
    proj = LocalProjection(lat0, lon0)
    excluded = {x.strip() for x in args.exclude.split(",") if x.strip()}

    # 1. footprints -----------------------------------------------------------
    if os.path.exists(args.osm) and not args.refetch:
        with open(args.osm) as f:
            osm = json.load(f)
        log(f"Loaded {len(osm['elements'])} OSM elements from {args.osm}")
    else:
        log(f"Fetching OSM buildings for bbox {bbox} ...")
        osm = fetch_overpass(bbox, args.fetch_tile, args.osm)

    sources = []
    for el in osm["elements"]:
        tags = el.get("tags", {})
        if tags.get("building") in (None, "no"):
            continue
        if f"{el['type']}/{el['id']}" in excluded:
            continue
        g = osm_way_polygon(el) if el["type"] == "way" else osm_relation_polygon(el)
        if g is not None:
            sources.append((el["type"], el["id"], g, tags))
    log(f"OSM building geometries: {len(sources)}")

    if args.open_buildings:
        ob = load_open_buildings_csv(args.open_buildings, bbox, args.ob_confidence)
        osm_tree = STRtree([g for _, _, g, _ in sources]) if sources else None
        added = 0
        for item in ob:
            g = item[2]
            if osm_tree is not None:
                hits = osm_tree.query(g, predicate="intersects")
                if len(hits):
                    continue  # OSM already has this building
            sources.append(item)
            added += 1
        log(f"Open Buildings: {len(ob)} in bbox, {added} added where OSM had gaps")

    height_sampler = RasterSampler(args.heights) if args.heights else None
    dem = RasterSampler(args.dem) if args.dem else None

    # 2-4. heights, ground, geometry ------------------------------------------
    chunks = defaultdict(ChunkBuilder)
    stats = Counter()
    landmarks = []
    for kind, oid, g_ll, tags in sources:
        try:
            g_ll = make_valid(g_ll)
        except shapely.errors.GEOSException:
            stats["skipped_invalid"] += 1
            continue
        key = (oid * 4 + {"way": 0, "relation": 1}.get(kind, 2)) & 0x7FFFFFFFFFFFFFFF
        g_en = proj.geom_to_en(g_ll)
        polys = []
        for p in iter_polygons(g_en):
            if args.simplify > 0:
                p = p.simplify(args.simplify, preserve_topology=True)
            for q in iter_polygons(make_valid(p)):
                if q.area >= args.min_area:
                    polys.append(orient(q, 1.0))
        if not polys:
            stats["skipped_small"] += 1
            continue
        area = sum(p.area for p in polys)
        height, min_h, levels, src = resolve_height(tags, area, key, height_sampler, g_ll, args.raster_min)
        stats["src:" + src] += 1

        ground = 0.0
        if dem is not None:
            vals = dem.values_in(g_ll, buffer_deg=0.00012)
            if vals is not None:
                ground = float(np.percentile(vals, 10))  # GLO-30 is a surface model: lean low
        y_bottom = ground + min_h - (args.sink if (dem is not None and min_h == 0) else 0.0)
        y_top = ground + max(height, min_h + 0.5)

        btype = tags.get("building", "yes")
        wall_col = WALL_PALETTE[int(hash01(key, 2) * len(WALL_PALETTE))]
        small = (levels or 9) <= 2 and area < 450 and btype not in ("commercial", "office", "apartments")
        roof_pal = METAL_ROOFS if small else CONCRETE_ROOFS
        roof_col = roof_pal[int(hash01(key, 3) * len(roof_pal))]

        cx, cy = polys[0].centroid.x, polys[0].centroid.y
        ci, cj = math.floor(cx / args.chunk), math.floor(-cy / args.chunk)
        cb = chunks[(ci, cj)]
        cb.buildings += 1
        for p in polys:
            for ring in [p.exterior, *p.interiors]:
                wgeom = ring_walls(ring.coords, y_bottom, y_top, ground, wall_col)
                if wgeom:
                    cb.add("walls", *wgeom)
            rgeom = cap(p, y_top, True, roof_col)
            if rgeom:
                cb.add("roofs", *rgeom)
            if min_h > 0:  # elevated structure: give it an underside
                ugeom = cap(p, y_bottom, False, roof_col)
                if ugeom:
                    cb.add("roofs", *ugeom)
        stats["buildings"] += 1

        name = tags.get("name") or tags.get("name:en")
        if name:
            landmarks.append({"id": f"{kind}/{oid}", "name": name, "type": btype,
                              "x": round(cx, 1), "z": round(-cy, 1), "ground": round(ground, 1),
                              "height": round(height, 1), "height_source": src, "area": round(area, 1)})

    # 5. output -----------------------------------------------------------------
    os.makedirs(os.path.join(args.out, "chunks"), exist_ok=True)
    manifest_chunks = []
    total_bytes = total_tris = total_verts = 0
    for (ci, cj), cb in sorted(chunks.items()):
        prims = []
        for kind, mat in (("walls", 0), ("roofs", 1)):
            pr = cb.primitive(kind)
            if pr is not None:
                prims.append((pr, mat))
        if not prims:
            continue
        name = f"c_{ci}_{cj}"
        rel = f"chunks/{name}.glb"
        size = write_glb(os.path.join(args.out, rel), name, prims)
        allpos = np.concatenate([p["pos"] for p, _ in prims])
        tris = sum(len(p["idx"]) // 3 for p, _ in prims)
        verts = sum(len(p["pos"]) for p, _ in prims)
        total_bytes += size
        total_tris += tris
        total_verts += verts
        manifest_chunks.append({
            "file": rel, "i": ci, "j": cj, "buildings": cb.buildings, "triangles": tris, "bytes": size,
            "min": [round(float(v), 2) for v in allpos.min(axis=0)],
            "max": [round(float(v), 2) for v in allpos.max(axis=0)],
        })

    attribution = ["Building data (c) OpenStreetMap contributors, ODbL"]
    if args.open_buildings or args.heights:
        attribution.append("Google Open Buildings (CC BY 4.0)")
    if args.dem:
        attribution.append("Copernicus DEM GLO-30 (c) DLR/Airbus, provided under COPERNICUS by the European Union and ESA")

    manifest = {
        "frame": {"units": "metres", "x": "east", "y": "up", "z": "south (-z is north)"},
        "origin": {"lat": lat0, "lon": lon0},
        "bbox": {"south": s, "west": w, "north": n, "east": e},
        "chunk_size": args.chunk,
        "floor_height": FLOOR_H,
        "materials": {"facade": "TEXCOORD_0 = (metres along wall, metres above ground)",
                      "roof": "TEXCOORD_0 = planar (east, north) metres"},
        "attribution": attribution,
        "stats": {k: v for k, v in sorted(stats.items())} | {
            "chunks": len(manifest_chunks), "triangles": total_tris, "vertices": total_verts,
            "bytes": total_bytes},
        "chunks": manifest_chunks,
    }
    with open(os.path.join(args.out, "manifest.json"), "w") as f:
        json.dump(manifest, f, indent=1)
    landmarks.sort(key=lambda d: -d["area"])
    with open(os.path.join(args.out, "landmarks.json"), "w") as f:
        json.dump(landmarks, f, indent=1)

    log(f"\nDone: {stats['buildings']} buildings in {len(manifest_chunks)} chunks, "
        f"{total_tris:,} triangles, {total_bytes / 1e6:.1f} MB -> {args.out}/")
    for k, v in sorted(stats.items()):
        if k.startswith("src:") or k.startswith("skipped"):
            log(f"  {k:18s} {v}")


if __name__ == "__main__":
    main()
