"""Stage 6: global overview vectors, places, bookmarks and landmarks -> cache/stage/overview.pkl

The overview layer (all roads, waterways, rail, aeroways, land-use/water areas in the detail domain) feeds the M0 ground
painter and, from M1, the minimap. Chunked road data with junction topology arrives in M4.
"""
from __future__ import annotations

import math
import pickle
import sys
import time
from collections import Counter

import numpy as np
import shapely
from shapely.geometry import LineString, box

from .frame import DETAIL, RING, in_detail, to_local
from .fetch import CACHE

STAGE = CACHE / "stage"

ROAD_CLASS = {
    "motorway": 0, "trunk": 1, "primary": 2, "secondary": 3, "tertiary": 4, "motorway_link": 5, "trunk_link": 6,
    "primary_link": 7, "secondary_link": 8, "tertiary_link": 9, "unclassified": 10, "residential": 11,
    "living_street": 12, "service": 13, "track": 14, "pedestrian": 15, "footway": 16, "path": 17, "steps": 18,
    "cycleway": 19, "busway": 20, "construction": 21, "road": 10, "bridleway": 17, "corridor": 16,
}
SURFACE = {
    "asphalt": 1, "concrete": 2, "paving_stones": 3, "sett": 4, "cobblestone": 4, "compacted": 5, "gravel": 6,
    "fine_gravel": 6, "pebblestone": 6, "dirt": 7, "earth": 7, "ground": 7, "mud": 7, "sand": 8, "unpaved": 9,
    "paved": 10, "concrete:plates": 11, "concrete:lanes": 2, "wood": 12, "metal": 13, "grass": 14, "chipseal": 1,
}
WATERWAY = {"river": 0, "canal": 1, "stream": 2, "drain": 3, "ditch": 4, "dam": 5, "weir": 5}
AREA = {  # category ids used by the ground painter
    "water": 1, "wetland": 2, "wood": 3, "scrub": 4, "grass": 5, "pitch": 6, "sand": 7, "cemetery": 8, "apron": 9,
    "parking": 10, "industrial": 11, "commercial": 12, "residential": 13, "farmland": 14, "bare": 15, "military": 16,
    "education": 17, "hospital": 18, "stadium": 19, "market": 20, "pier": 21, "square": 22, "aerodrome": 23,
    "construction": 24, "golf": 25,
}


def area_category(t: dict) -> int | None:
    n, lu, le, am, ae = t.get("natural"), t.get("landuse"), t.get("leisure"), t.get("amenity"), t.get("aeroway")
    if n == "water" or t.get("waterway") in ("riverbank", "dock", "canal") or lu in ("reservoir", "basin", "salt_pond"):
        return AREA["water"]
    if n == "wetland":
        return AREA["wetland"]
    if n == "wood" or lu == "forest":
        return AREA["wood"]
    if n in ("scrub", "heath"):
        return AREA["scrub"]
    if n in ("beach", "sand"):
        return AREA["sand"]
    if n in ("bare_rock", "scree") or lu == "quarry":
        return AREA["bare"]
    if n in ("grassland",) or lu in ("grass", "meadow", "village_green", "recreation_ground") or \
            le in ("park", "garden", "playground", "dog_park", "nature_reserve", "common"):
        return AREA["grass"]
    if le == "golf_course":
        return AREA["golf"]
    if le == "stadium":
        return AREA["stadium"]
    if le in ("pitch", "track", "sports_centre"):
        return AREA["pitch"]
    if lu == "cemetery" or am == "grave_yard":
        return AREA["cemetery"]
    if ae in ("apron", "runway", "taxiway"):
        return AREA["apron"]
    if ae == "aerodrome":
        return AREA["aerodrome"]
    if am == "parking":
        return AREA["parking"]
    if am == "marketplace":
        return AREA["market"]
    if am in ("school", "university", "college", "kindergarten"):
        return AREA["education"]
    if am in ("hospital", "clinic"):
        return AREA["hospital"]
    if lu in ("industrial", "railway", "port"):
        return AREA["industrial"]
    if lu in ("commercial", "retail"):
        return AREA["commercial"]
    if lu == "residential":
        return AREA["residential"]
    if lu in ("farmland", "orchard", "plant_nursery", "farmyard", "allotments"):
        return AREA["farmland"]
    if lu == "military":
        return AREA["military"]
    if lu in ("construction", "brownfield", "greenfield", "landfill"):
        return AREA["construction"]
    if t.get("man_made") in ("pier", "breakwater"):
        return AREA["pier"]
    if t.get("place") == "square" or t.get("highway") == "pedestrian":
        return AREA["square"]
    return None


# Camera bookmarks (docs/PLAN.md §3). heading = direction the camera looks (deg from north, clockwise).
BOOKMARKS = [
    ("black-star-square", "Black Star Square and Independence Arch", 5.5472, -0.1927, 160),
    ("jamestown", "Jamestown lighthouse and the beach canoes", 5.5331, -0.2121, 250),
    ("makola", "Makola / Accra Central", 5.5481, -0.2069, 200),
    ("oxford-street", "Osu Oxford Street", 5.5605, -0.1826, 175),
    ("kwame-nkrumah-interchange", "Kwame Nkrumah Interchange", 5.5696, -0.2154, 40),
    ("sports-stadium", "Accra Sports Stadium", 5.5513, -0.1923, 215),
    ("airport-city", "Airport City towers", 5.6023, -0.1773, 20),
    ("kotoka-runway", "Kotoka runway", 5.6032, -0.1681, 202),
    ("achimota-forest", "Achimota Forest", 5.6270, -0.2190, 300),
    ("korle-lagoon", "Korle Lagoon", 5.5367, -0.2202, 200),
    ("labadi-beach", "Labadi Beach", 5.5610, -0.1390, 140),
    ("legon", "University of Ghana, Legon", 5.6521, -0.1870, 350),
    ("tetteh-quarshie", "Tetteh Quarshie Interchange", 5.6233, -0.1755, 30),
    ("weija", "Weija reservoir", None, None, 330),     # located from the OSM water polygon below
    # the east (15 Oct 2026)
    ("nungua", "Nungua", 5.6011, -0.0704, 70),
    ("tema-harbour", "Tema harbour", 5.6316, 0.0033, 40),
    ("tema", "Tema Community 1", 5.6448, 0.0003, 330),
    ("ashaiman", "Ashaiman", 5.6944, -0.0295, 10),
    ("prampram", "Prampram", 5.7149, 0.1061, 80),
    ("dawhenya", "Dawhenya", 5.7648, 0.0563, 330),
    ("afienya", "Afienya", 5.7981, 0.0052, 200),
]

# Hand-built landmarks (M6). Their extruded footprints stay until the models replace them.
LANDMARKS = [
    ("independence-arch", "Independence Arch", ["way/169866122"]),
    ("black-star-gate", "Black Star Gate and Square", ["way/169866126", "way/11529315"]),
    ("nkrumah-mausoleum", "Kwame Nkrumah Mausoleum", ["way/316143864"]),
    ("national-theatre", "National Theatre", ["node/107538150"]),
    ("jamestown-lighthouse", "Jamestown Lighthouse", ["way/316143859"]),
    ("osu-castle", "Osu Castle", ["way/11827738"]),
    ("sports-stadium", "Accra Sports Stadium", ["way/11526929"]),
    ("kotoka-t3", "Kotoka Terminal 3", ["way/598559575"]),
    ("world-trade-centre", "World Trade Centre Accra", ["way/155291670", "way/155291658"]),
    ("octagon", "The Octagon", ["way/663861439"]),
    ("airport-city-towers", "Airport City towers (One Airport Square, Atlantic Tower)",
     ["way/374926578", "way/400795306", "way/400795311"]),
    ("balme-library", "Balme Library", ["relation/7304886"]),
]

PLACE_TIER = {"city": 0, "town": 0, "suburb": 0, "quarter": 1, "neighbourhood": 1, "village": 1, "hamlet": 2,
              "locality": 2, "isolated_dwelling": 2}


def run() -> None:
    t0 = time.time()
    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    dom = box(*DETAIL)                 # the whole box: its north-west corner is ring country, drawn from this alone
    stats = Counter()

    roads = []
    for wid, t, xy, ids in osm["roads"]:
        cls = ROAD_CLASS.get(t.get("highway"))
        if cls is None:
            continue
        line = LineString(xy)
        if not line.intersects(dom):
            continue
        line = line.simplify(0.25)
        flags = (1 if t.get("oneway") in ("yes", "1", "true", "-1") else 0) | (2 if t.get("bridge") not in (None, "no") else 0) \
            | (4 if t.get("tunnel") not in (None, "no") else 0) | (8 if t.get("lit") == "yes" else 0) \
            | (16 if t.get("junction") in ("roundabout", "circular") else 0) \
            | (32 if (t.get("sidewalk") or t.get("sidewalk:both") or "no") not in ("no", "none", "separate") else 0)
        try:
            lanes = min(int(float((t.get("lanes") or "0").split(";")[0])), 12)
        except ValueError:
            lanes = 0
        from .common import parse_length
        width = parse_length(t.get("width")) or 0.0
        try:
            layer = max(-5, min(5, int(t.get("layer", 0))))
        except ValueError:
            layer = 0
        roads.append({"id": wid, "cls": cls, "surface": SURFACE.get((t.get("surface") or "").split(";")[0], 0),
                      "lanes": lanes, "width": width, "flags": flags, "layer": layer, "name": t.get("name"),
                      "xy": np.asarray(line.coords)})
        stats["roads"] += 1
        stats["road_vertices"] += len(line.coords)

    lines = {"waterway": [], "railway": [], "aeroway": [], "barrier": [], "coastline": []}
    for kind, wid, t, xy, ids in osm["lines"]:
        line = LineString(xy)
        if kind == "natural" and t.get("natural") == "coastline":
            if line.intersects(box(*RING)):
                lines["coastline"].append({"id": wid, "xy": np.asarray(line.simplify(1.0).coords)})
            continue
        if not line.intersects(dom):
            continue
        rec = {"id": wid, "xy": np.asarray(line.simplify(0.25).coords), "tags": t}
        if kind == "waterway" and t.get("waterway") in WATERWAY:
            rec["cls"] = WATERWAY[t["waterway"]]
            lines["waterway"].append(rec)
        elif kind == "railway" and t.get("railway") in ("rail", "light_rail", "narrow_gauge", "disused"):
            lines["railway"].append(rec)
        elif kind == "aeroway":
            rec["cls"] = 0 if t.get("aeroway") == "runway" else 1
            from .common import parse_length
            rec["width"] = parse_length(t.get("width")) or (45.0 if rec["cls"] == 0 else 23.0)
            lines["aeroway"].append(rec)
        elif kind == "barrier" and t.get("barrier") in ("wall", "fence", "retaining_wall"):
            lines["barrier"].append(rec)
    for k, v in lines.items():
        stats[k] = len(v)

    areas = []
    for key, t, geom in osm["areas"]:
        cat = area_category(t)
        if cat is None or geom.is_empty:
            continue
        if not geom.is_valid:
            geom = shapely.make_valid(geom)
        g = geom.intersection(dom) if cat != AREA["water"] else geom.intersection(box(*RING))
        if g.is_empty:
            continue
        g = g.simplify(0.5)
        polys = [p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and p.area > 4.0]
        for p in polys:
            areas.append({"key": key, "cat": cat, "name": t.get("name"),
                          "rings": [np.asarray(p.exterior.coords)] + [np.asarray(r.coords) for r in p.interiors]})
    stats["areas"] = len(areas)

    # ---------------------------------------------------------------- places (labels)
    places = []
    seen = set()
    for nid, t, x, y in osm["points"]:
        if t.get("place") in PLACE_TIER and t.get("name") and RING[0] <= x <= RING[2] and RING[1] <= y <= RING[3]:
            places.append({"n": t["name"], "t": PLACE_TIER[t["place"]], "x": round(x, 1), "y": round(y, 1)})
            seen.add(t["name"])
    lm_tags = {("amenity", "university"), ("amenity", "hospital"), ("amenity", "marketplace"), ("leisure", "stadium"),
               ("tourism", "attraction"), ("tourism", "museum"), ("historic", "castle"), ("historic", "monument"),
               ("historic", "memorial"), ("aeroway", "aerodrome"), ("amenity", "theatre"), ("man_made", "lighthouse")}
    for key, t, geom in osm["areas"]:
        name = t.get("name")
        if not name or name in seen or not any((k, v) in lm_tags for k, v in t.items()):
            continue
        c = geom.representative_point()
        if in_detail(c.x, c.y):
            places.append({"n": name, "t": 3, "x": round(c.x, 1), "y": round(c.y, 1)})
            seen.add(name)
    for nid, t, x, y in osm["points"]:
        name = t.get("name")
        if name and name not in seen and any((k, v) in lm_tags for k, v in t.items()) and \
                in_detail(x, y):
            places.append({"n": name, "t": 3, "x": round(x, 1), "y": round(y, 1)})
            seen.add(name)
    places.sort(key=lambda p: (p["t"], p["n"]))
    stats["places"] = len(places)

    # ---------------------------------------------------------------- bookmarks
    # Weija reservoir: the largest water polygon in the western part of the domain
    weija = None
    best = 0.0
    for key, t, geom in osm["areas"]:
        if area_category(t) != AREA["water"]:
            continue
        c = geom.centroid
        if c.x < -11000 and abs(c.y) < 12000 and geom.area > best:
            best, weija = geom.area, geom
    bms = []
    for bid, name, lat, lon, heading in BOOKMARKS:
        if bid == "weija":
            if weija is None:
                raise RuntimeError("Weija reservoir polygon not found")
            p = weija.representative_point()
            x, y = p.x, p.y
            print(f"  weija reservoir: area {best / 1e6:.2f} km2 at local ({x:.0f}, {y:.0f})", file=sys.stderr)
        else:
            x, y = to_local(lon, lat)
        bms.append({"id": bid, "name": name, "x": round(float(x), 1), "y": round(float(y), 1), "heading": heading,
                    "views": {"overview": {"agl": 600, "back": 700}, "low": {"agl": 90, "back": 230}}})

    # ---------------------------------------------------------------- landmarks
    index = {}
    for key, t, geom in list(osm["areas"]) + list(osm["buildings"]):
        if not geom.is_empty:
            index[("way/" if key[0] == "w" else "relation/") + key[1:]] = geom
    pts = {f"node/{nid}": (x, y) for nid, t, x, y in osm["points"]}
    lms = []
    for lid, name, refs in LANDMARKS:
        pos = None
        for r in refs:
            if r in index:
                c = index[r].representative_point()
                pos = (c.x, c.y)
                break
            if r in pts:
                pos = pts[r]
                break
        lms.append({"id": lid, "name": name, "osm": refs, "x": None if pos is None else round(pos[0], 1),
                    "y": None if pos is None else round(pos[1], 1), "status": "extruded footprint"})
    missing = [l["id"] for l in lms if l["x"] is None]
    if missing:
        print(f"  landmarks without geometry: {missing}", file=sys.stderr)

    with open(STAGE / "overview.pkl", "wb") as f:
        pickle.dump({"roads": roads, "lines": lines, "areas": areas, "places": places, "bookmarks": bms,
                     "landmarks": lms, "stats": dict(stats)}, f, protocol=pickle.HIGHEST_PROTOCOL)
    print(f"overview: {dict(stats)} in {time.time() - t0:.0f} s", file=sys.stderr)


if __name__ == "__main__":
    run()
