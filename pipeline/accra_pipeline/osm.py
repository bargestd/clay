"""Stage 2: one pass over the Geofabrik extract -> cache/stage/osm.pkl (local-frame geometries + tags).

Buildings are kept for the detail domain; roads, lines, areas and points for the horizon ring.
"""
from __future__ import annotations

import pickle
import sys
import time
from pathlib import Path

import numpy as np
import osmium
import shapely
from shapely.geometry import LineString, MultiPolygon, Polygon

from .fetch import CACHE, OSM_EXTRACT
from .frame import _fwd, detail_lonlat_bounds, ring_lonlat_bounds

STAGE = CACHE / "stage"

BUILDING_KEYS = {
    "building", "building:part", "height", "building:height", "min_height", "building:levels", "building:min_level",
    "roof:levels", "roof:height", "roof:shape", "roof:colour", "roof:material", "roof:direction", "roof:orientation",
    "building:colour", "building:material", "name", "amenity", "shop", "religion", "tourism", "historic",
    "man_made", "leisure", "office", "healthcare", "construction", "layer",
}
ROAD_KEYS = {
    "highway", "name", "ref", "surface", "smoothness", "lanes", "width", "oneway", "bridge", "tunnel", "layer",
    "lit", "sidewalk", "sidewalk:left", "sidewalk:right", "sidewalk:both", "junction", "maxspeed", "area",
    "service", "access", "level", "covered",
}
LINE_KINDS = {
    "railway": {"rail", "light_rail", "narrow_gauge", "disused", "abandoned", "construction", "platform"},
    "waterway": {"river", "stream", "canal", "drain", "ditch", "dam", "weir"},
    "aeroway": {"runway", "taxiway", "stopway", "taxilane"},
    "barrier": {"wall", "fence", "retaining_wall", "city_wall", "guard_rail", "hedge"},
    "natural": {"coastline", "tree_row", "cliff"},
    "man_made": {"breakwater", "groyne", "pier", "embankment"},
    "power": {"line"},
}
LINE_KEYS = {"railway", "waterway", "aeroway", "barrier", "natural", "man_made", "power", "name", "width", "ref",
             "bridge", "tunnel", "layer", "gauge", "usage", "service", "intermittent", "height", "material", "surface"}
AREA_KEYS = {
    "natural", "landuse", "leisure", "amenity", "aeroway", "waterway", "water", "wetland", "man_made", "place",
    "tourism", "historic", "sport", "surface", "name", "highway", "area", "parking", "building", "religion",
    "military", "landcover", "golf", "layer",
}
AREA_FILTER = {
    "natural": None, "landuse": None, "leisure": None, "aeroway": None, "waterway": {"riverbank", "dock", "canal"},
    "amenity": {"parking", "marketplace", "school", "university", "college", "hospital", "place_of_worship",
                "fuel", "grave_yard", "bus_station", "kindergarten", "clinic"},
    "man_made": {"pier", "breakwater", "bridge", "wastewater_plant", "works", "reservoir_covered"},
    "place": {"square", "island", "islet"},
    "tourism": {"attraction", "zoo", "theme_park"},
    "historic": {"castle", "fort", "memorial", "monument"},
    "highway": {"pedestrian"},
}
POINT_KEYS = {
    "place", "name", "highway", "traffic_calming", "crossing", "natural", "amenity", "man_made", "tourism",
    "historic", "leisure", "advertising", "barrier", "power", "shop", "religion", "railway", "aeroway",
    "direction", "height", "population", "ele", "species", "leaf_type", "public_transport", "bus", "shelter",
}
POINT_FILTER = {
    "place": None,
    "highway": {"traffic_signals", "crossing", "street_lamp", "bus_stop", "stop", "give_way", "mini_roundabout",
                "turning_circle", "speed_camera", "motorway_junction"},
    "traffic_calming": None, "natural": {"tree", "peak", "beach", "spring"}, "advertising": None,
    "amenity": {"fuel", "place_of_worship", "marketplace", "bus_station", "taxi", "school", "hospital", "clinic",
                "university", "bank", "police", "theatre", "cinema", "library", "fountain"},
    "man_made": {"lighthouse", "tower", "mast", "water_tower", "chimney", "silo", "storage_tank", "flagpole"},
    "tourism": {"attraction", "hotel", "museum", "viewpoint", "artwork"},
    "historic": None, "leisure": {"stadium", "pitch", "park", "sports_centre"},
    "barrier": {"gate", "lift_gate", "bollard", "toll_booth"}, "power": {"tower", "pole"},
    "railway": {"station", "halt", "level_crossing"}, "public_transport": {"platform", "station"},
}


def _keep(tags, keys) -> dict:
    return {k: v for k, v in tags if k in keys}


def _match(tags, spec) -> bool:
    for k, allowed in spec.items():
        v = tags.get(k)
        if v is not None and (allowed is None or v in allowed):
            return True
    return False


def _in(box, lon, lat) -> bool:
    return box[0] <= lon <= box[2] and box[1] <= lat <= box[3]


def _proj(coords: np.ndarray) -> np.ndarray:
    x, y = _fwd.transform(coords[:, 0], coords[:, 1])
    return np.column_stack((x, y))


class Extractor(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.detail = detail_lonlat_bounds(margin_m=150.0)
        self.ring = ring_lonlat_bounds()
        self.buildings, self.parts, self.areas = [], [], []
        self.roads, self.lines, self.points = [], [], []
        self.n = 0

    # ---------------------------------------------------------------- points
    def node(self, n):
        t = n.tags
        if not len(t):
            return
        lon, lat = n.location.lon, n.location.lat
        if not _in(self.ring, lon, lat):
            return
        d = dict(t)
        if not _match(d, POINT_FILTER) and not (("name" in d) and ("tourism" in d or "historic" in d or "amenity" in d)):
            return
        x, y = _fwd.transform(lon, lat)
        self.points.append((n.id, _keep(t, POINT_KEYS), float(x), float(y)))

    # ---------------------------------------------------------------- lines
    def way(self, w):
        t = w.tags
        hw = t.get("highway")
        kind = None
        if hw is not None and t.get("area") != "yes":
            kind = "road"
        else:
            for k, vals in LINE_KINDS.items():
                v = t.get(k)
                if v is not None and v in vals:
                    kind = k
                    break
        if kind is None:
            return
        try:
            ll = np.array([(nd.lon, nd.lat) for nd in w.nodes], dtype=np.float64)
            ids = np.array([nd.ref for nd in w.nodes], dtype=np.int64)
        except osmium.InvalidLocationError:
            return
        if len(ll) < 2:
            return
        if not (ll[:, 0].max() >= self.ring[0] and ll[:, 0].min() <= self.ring[2] and
                ll[:, 1].max() >= self.ring[1] and ll[:, 1].min() <= self.ring[3]):
            return
        xy = _proj(ll)
        if kind == "road":
            self.roads.append((w.id, _keep(t, ROAD_KEYS), xy, ids))
        else:
            self.lines.append((kind, w.id, _keep(t, LINE_KEYS), xy, ids))

    # ---------------------------------------------------------------- areas (closed ways + multipolygons)
    def area(self, a):
        t = a.tags
        is_b = ("building" in t and t.get("building") != "no")
        is_part = ("building:part" in t and t.get("building:part") != "no")
        is_area = _match(t, AREA_FILTER)
        if not (is_b or is_part or is_area):
            return
        polys = []
        lon_min = lat_min = 1e9
        lon_max = lat_max = -1e9
        try:
            for outer in a.outer_rings():
                o = np.array([(n.lon, n.lat) for n in outer], dtype=np.float64)
                holes = [np.array([(n.lon, n.lat) for n in inner], dtype=np.float64) for inner in a.inner_rings(outer)]
                lon_min = min(lon_min, o[:, 0].min()); lon_max = max(lon_max, o[:, 0].max())
                lat_min = min(lat_min, o[:, 1].min()); lat_max = max(lat_max, o[:, 1].max())
                polys.append((o, holes))
        except osmium.InvalidLocationError:
            return
        if not polys:
            return
        clon, clat = (lon_min + lon_max) / 2, (lat_min + lat_max) / 2
        key = ("w" if a.from_way() else "r") + str(a.orig_id())
        if (is_b or is_part) and _in(self.detail, clon, clat):
            geom = MultiPolygon([Polygon(_proj(o), [_proj(h) for h in hs if len(h) >= 4]) for o, hs in polys if len(o) >= 4])
            rec = (key, _keep(t, BUILDING_KEYS), geom)
            (self.buildings if is_b else self.parts).append(rec)
        if is_area and (lon_max >= self.ring[0] and lon_min <= self.ring[2] and lat_max >= self.ring[1] and lat_min <= self.ring[3]):
            geom = MultiPolygon([Polygon(_proj(o), [_proj(h) for h in hs if len(h) >= 4]) for o, hs in polys if len(o) >= 4])
            self.areas.append((key, _keep(t, AREA_KEYS), geom))


def run() -> Path:
    src = CACHE / "osm" / OSM_EXTRACT
    STAGE.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    h = Extractor()
    h.apply_file(str(src), locations=True, idx="flex_mem")
    out = {
        "source": OSM_EXTRACT,
        "buildings": h.buildings, "parts": h.parts, "areas": h.areas,
        "roads": h.roads, "lines": h.lines, "points": h.points,
    }
    dst = STAGE / "osm.pkl"
    with open(dst, "wb") as f:
        pickle.dump(out, f, protocol=pickle.HIGHEST_PROTOCOL)
    print(f"osm: {len(h.buildings)} buildings, {len(h.parts)} parts, {len(h.areas)} areas, {len(h.roads)} roads, "
          f"{len(h.lines)} lines, {len(h.points)} points in {time.time() - t0:.0f} s -> {dst}", file=sys.stderr)
    return dst


if __name__ == "__main__":
    run()
