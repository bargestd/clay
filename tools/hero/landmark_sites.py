"""Site data for the hand-built landmarks (M5 Track B street 2): for each landmark in public/data/v1/landmarks.json, the
OSM outlines around it (buildings, parts and areas within `radius`) in local metres relative to an anchor, and the pack
ids of the shipped footprints the model replaces. Blender scripts (blender/landmarks/*.py) build on these outlines, so
the models sit exactly on OSM; src/hero/areas/landmarks.ts skips the replaced footprints.

  cd pipeline && uv run python ../tools/hero/landmark_sites.py [id ...]     -> blender/sites/<id>.json
"""
from __future__ import annotations

import json
import pickle
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import shapely  # noqa: E402
from shapely.geometry import Point  # noqa: E402

from accra_pipeline.frame import to_lonlat  # noqa: E402

STAGE = ROOT / "pipeline/cache/stage"
SRC = {0: "w", 1: "r", 2: "ob", 3: "p"}

# per landmark: search radius (m) and the OSM ids whose shipped footprints the model replaces (besides the listed ones)
SITES = {
    "independence-arch": {"radius": 90},
    "black-star-gate": {"radius": 330},
    "nkrumah-mausoleum": {"radius": 140},
    "national-theatre": {"radius": 110},
    "jamestown-lighthouse": {"radius": 70},
    "osu-castle": {"radius": 150},
    "sports-stadium": {"radius": 200},
    "kotoka-t3": {"radius": 330},
    "world-trade-centre": {"radius": 90},
    "balme-library": {"radius": 140},
    "octagon": {"radius": 130},
    # hand-built models of buildings that are not in landmarks.json (street 3, Independence Avenue): anchor and name here
    "calbank-hq": {"radius": 80, "at": [2690.0, -5051.0], "name": "CalBank head office", "osm": ["way/902213083"]},
    "ecobank-hq": {"radius": 90, "at": [2301.0, -5773.0], "name": "Ecobank Ghana head office", "osm": ["way/1306326896"]},
    "stanchart-hq": {"radius": 90, "at": [3197.0, -4223.0], "name": "Standard Chartered head office", "osm": ["way/766565426"]},
    "accra-temple": {"radius": 90, "at": [2906.0, -4706.0], "name": "Accra Ghana Temple", "osm": ["way/295287636"]},
    "christ-the-king": {"radius": 70, "at": [3844.0, -3384.0], "name": "Christ the King Parish", "osm": ["way/600309582"]},
    "n1-green": {"radius": 50, "at": [135.0, 442.0], "name": "Sal Heights", "osm": ["way/1424426389"]},
    # street 5, other places
    "great-hall": {"radius": 60, "at": [2635.0, 4494.0], "name": "Great Hall, University of Ghana", "osm": ["way/720486436"]},
    "ug-stadium": {"radius": 360, "at": [4422.0, 3210.0], "name": "University of Ghana Sports Stadium", "osm": ["way/1273337678"]},
    "national-mosque": {"radius": 110, "at": [3363.0, -2145.0], "name": "Ghana National Mosque", "osm": ["relation/13161605"]},
    "jubilee-house": {"radius": 240, "at": [3498.0, -3346.0], "name": "Jubilee House", "osm": ["relation/7892588"]},
    "number-one-oxford": {"radius": 40, "at": [4280.0, -4822.7], "name": "Number One Oxford Street", "osm": ["way/853036295"]},
    "su-tower": {"radius": 60, "at": [1968.8, -5147.9], "name": "SU Tower", "osm": ["way/607178005"]},
    "kaneshie-market": {"radius": 130, "at": [-1818.6, -4836.7], "name": "Kaneshie Market Complex", "osm": ["way/276981508"]},
    "accra-academy": {"radius": 470, "at": [-2604.0, -4182.0], "name": "Accra Academy", "osm": ["way/339660117"], "grounds": True},
    "supreme-court": {"radius": 170, "at": [1679.4, -7134.0], "name": "Supreme Court of Ghana", "osm": ["way/1211246299"], "grounds": True},
    "law-courts": {"radius": 120, "at": [2379.7, -6795.9], "name": "Law Courts Complex", "osm": ["relation/8448044"], "grounds": True},
    "achimota-admin": {"radius": 110, "at": [819.2, 2019.9], "name": "Achimota School Administration Block", "osm": ["way/146922939"], "grounds": True},
    "holy-spirit": {"radius": 70, "at": [1454.9, -5254.4], "name": "Holy Spirit Cathedral", "osm": ["way/426158380"], "grounds": True},
    "la-palm-gate": {"radius": 90, "at": [8557.9, -5164.2], "name": "La-Palm Royal Beach Hotel gate", "osm": ["way/11949226"], "grounds": True},
    "stem-academy": {"radius": 110, "at": [6268.4, 2106.9], "name": "Accra STEM Academy", "osm": ["way/1492579168"], "grounds": True},
    # a family compound missing from both OSM and Open Buildings (Kobina, 10 Oct): the anchor is the middle of its
    # four-storey house, placed from the satellite and Street View (looked at only) relative to the roads as drawn
    # two offices on the N1 that Kobina sent pictures of (12 Oct 2026); neither is named in OSM
    "npa-office": {"radius": 120, "at": [2892.0, 773.0], "name": "National Petroleum Authority", "osm": [], "grounds": True},
    "multichoice": {"radius": 110, "at": [509.0, 487.0], "name": "MultiChoice Ghana", "osm": [], "grounds": True},
    "koomsons": {"radius": 70, "at": [-4726.05, 503.34], "name": "The Koomson's", "osm": [], "grounds": True},
    # the University of Ghana's main gate and its forecourt west of the Legon roundabout (Kobina's pictures, 12 Oct 2026)
    "ug-main-gate": {"radius": 190, "at": [4304.0, 4497.0], "name": "University of Ghana main gate", "osm": ["way/320073867"], "grounds": True},
    "bank-square": {"radius": 150, "at": [2215.1, -5420.4], "name": "The Bank Square (Bank of Ghana)", "osm": ["way/1336499411", "way/1336499414"]},
    # Sandbox Beach Club, Labadi (Adjaye Associates, 2020), from Kobina's pictures (18 Oct 2026); not in OSM
    "sandbox-beach-club": {"radius": 90, "at": [6502.0, -6144.5], "name": "Sandbox Beach Club", "osm": [], "grounds": True},
    # the two public beaches east of it (22 Dec 2026, from Kobina's pictures and the satellite): the bars along the back of
    # Labadi Beach's sand, and Laboma Beach's row of plots
    "labadi-beach": {"radius": 250, "at": [8993.0, -5256.0], "name": "Labadi Beach (La Pleasure Beach)", "osm": [], "grounds": True},
    "laboma-beach": {"radius": 210, "at": [9714.0, -5050.0], "name": "Laboma Beach", "osm": [], "grounds": True},
    # the National Cathedral of Ghana as designed (Kobina's renders and site plan, 21 Oct 2026; works stopped at the
    # piling): the anchor is the roof's centre, 125.3 m south-east of Gamel Abdul Nasser Avenue along Castle Road's line
    # and 71.2 m north-east of it; the site is OSM's construction area
    "national-cathedral": {"radius": 260, "at": [2789.2, -5738.2], "name": "National Cathedral of Ghana", "osm": ["way/1109043804"], "grounds": True},
    # three of the city's landmarks that were authored specs (Kobina, 21 Oct 2026: "the Accra mall parliament house, job 600
    # building"): Parliament House and Job 600 in the State House compound, the mall at the Tetteh Quarshie interchange
    "job-600": {"radius": 130, "at": [3326.8, -5741.2], "name": "Job 600", "osm": ["way/25413948"], "grounds": True},
    "parliament-house": {"radius": 130, "at": [3326.3, -5883.1], "name": "Parliament House of Ghana", "osm": ["way/25413931"], "grounds": True},
    "accra-mall": {"radius": 200, "at": [5178.9, 1337.8], "name": "Accra Mall", "osm": ["relation/8418096"], "grounds": True},
    # Parliament House's twin across the drive (OSM's unnamed square; its "Banquet Hall" name is on a small building)
    "banquet-hall": {"radius": 80, "at": [3192.8, -5764.9], "name": "State Banquet Hall", "osm": ["way/881616803"], "grounds": True},
    # more of the city's iconic buildings (Kobina, 22 Oct 2026: "identify other iconic building and build them")
    "perez-dome": {"radius": 100, "at": [1270.6, -365.1], "name": "Perez Dome, Perez Chapel International", "osm": ["way/403277958"], "grounds": True},
    "james-fort": {"radius": 90, "at": [984.5, -8433.7], "name": "James Fort", "osm": ["way/177958818"], "grounds": True},
    "national-museum": {"radius": 80, "at": [1497.0, -5448.0], "name": "National Museum of Ghana", "osm": ["way/187124244"], "grounds": True},
    "action-chapel": {"radius": 130, "at": [6128.7, 1724.4], "name": "Action Chapel International Prayer Cathedral", "osm": ["way/169117992"], "grounds": True},
    "ussher-fort": {"radius": 80, "at": [1295.0, -7895.0], "name": "Ussher Fort", "osm": ["way/776059839", "way/776059838", "way/776442380", "way/776442379", "way/776442381", "way/776442382"], "grounds": True},
    "qodesh": {"radius": 170, "at": [-1124.7, -2439.6], "name": "The Qodesh, Lighthouse Chapel International", "osm": ["way/514527353"], "grounds": True},
    # two Kingdom Halls of Jehovah's Witnesses near Tabora that Kobina linked (22 Oct 2026): Lapaz (OSM way 1232068400)
    # and Okaiman (not in OSM; Open Buildings has it)
    "jw-lapaz": {"radius": 50, "at": [-3784.0, -412.1], "name": "Kingdom Hall of Jehovah's Witnesses, Lapaz", "osm": ["way/1232068400"], "grounds": True},
    "jw-okaiman": {"radius": 50, "at": [-4497.7, 789.4], "name": "Okaiman Kingdom Hall of Jehovah's Witnesses", "osm": [], "grounds": True},
    # the next iconic buildings (Kobina, 22 Oct 2026: "build out other buildings"); four were specs in src/hero/areas
    # (boxes) and become models: the Conference Centre and the Kempinski (ministries.ts), the Movenpick
    # (independenceAve.ts), Holy Trinity Cathedral (cbd.ts)
    "aicc": {"radius": 130, "at": [2957.7, -6161.0], "name": "Accra International Conference Centre", "osm": ["way/25414035"], "grounds": True},
    "kempinski": {"radius": 190, "at": [2480.0, -6160.0], "name": "Kempinski Hotel Gold Coast City",
                  "osm": ["way/601291993", "way/601291983", "way/601291991"], "grounds": True},
    "kotoka-t1t2": {"radius": 180, "at": [5405.0, -275.0], "name": "Kotoka International Airport Terminals 1 and 2",
                    "osm": ["way/369427336", "way/369427338"], "grounds": True},
    "holy-trinity": {"radius": 60, "at": [1552.3, -7593.2], "name": "Holy Trinity Cathedral, Accra", "osm": ["way/546664046"], "grounds": True},
    "icgc-christ-temple": {"radius": 220, "at": [-1120.0, -6100.0], "name": "ICGC Christ Temple",
                           "osm": ["way/251497742", "way/1065884718", "way/879762031", "way/881017870", "way/1003273598"], "grounds": True},
    "la-palm": {"radius": 310, "at": [8564.0, -5271.3], "name": "La-Palm Royal Beach Hotel", "osm": ["way/175996170"], "grounds": True},
    "movenpick": {"radius": 110, "at": [1918.0, -6120.0], "name": "Movenpick Ambassador Hotel", "osm": ["way/169866119", "way/175996663"], "grounds": True},
}


def rings(geom):
    out = []
    for g in getattr(geom, "geoms", [geom]):
        if g.geom_type == "Polygon":
            out.append({"outer": [[round(x, 2), round(y, 2)] for x, y in g.exterior.coords[:-1]],
                        "holes": [[[round(x, 2), round(y, 2)] for x, y in h.coords[:-1]] for h in g.interiors]})
    return out


def main() -> None:
    want = sys.argv[1:] or list(SITES)
    lms = {l["id"]: l for l in json.load(open(ROOT / "public/data/v1/landmarks.json"))}
    osm = pickle.load(open(STAGE / "osm.pkl", "rb"))
    bt = pickle.load(open(STAGE / "buildings_t.pkl", "rb"))["buildings"]
    btree = shapely.STRtree([b["poly"] for b in bt])
    out_dir = ROOT / "blender/sites"
    out_dir.mkdir(parents=True, exist_ok=True)
    for lid in want:
        cfg = SITES[lid]
        lm = lms.get(lid) or {"name": cfg["name"], "x": cfg["at"][0], "y": cfg["at"][1], "osm": cfg.get("osm", [])}
        ax, ay = lm["x"], lm["y"]
        anchor = Point(ax, ay)
        area = anchor.buffer(cfg["radius"])
        listed = {s.replace("way/", "w").replace("relation/", "r").replace("node/", "n") for s in lm["osm"]}

        def rel(geom):
            return shapely.affinity.translate(geom, -ax, -ay)

        feats = []
        for coll, kind in (("buildings", "building"), ("parts", "part"), ("areas", "area")):
            for key, tags, geom in osm[coll]:
                if geom is None or geom.is_empty or not geom.intersects(area):
                    continue
                if kind == "area" and geom.area > 400000:
                    continue
                kid = ("p" + key[1:]) if kind == "part" else key
                feats.append({"id": kid, "kind": kind, "listed": key in listed, "tags": {k: v for k, v in tags.items() if k != "source"},
                              "rings": rings(rel(geom))})
        replaced = []
        for i in btree.query(area, predicate="intersects"):
            b = bt[i]
            sid = SRC[b["src"]] + str(b["key"]) if b["src"] != 2 else f"ob@{b['cx']:.1f},{b['cy']:.1f}"
            replaced.append({"id": sid, "height": round(float(b["height"]), 1), "x": round(b["cx"] - ax, 1), "y": round(b["cy"] - ay, 1),
                             "listed": (SRC[b["src"]] + str(b["key"])) in listed, "rings": rings(rel(b["poly"]))})
        # mapped points (trees, gates) and the roads and paths, for models that draw their grounds (a school's campus)
        points, roads = [], []
        if cfg.get("grounds"):
            for key, tags, x, y in osm["points"]:
                if area.contains(Point(x, y)) and any(k in tags for k in ("natural", "barrier", "amenity", "historic", "entrance")):
                    points.append({"id": key, "tags": {k: v for k, v in tags.items() if k != "source"}, "x": round(x - ax, 2), "y": round(y - ay, 2)})
            for item in osm["roads"]:
                key, tags, coords = item[0], item[1], item[2]
                pts = [(float(c[0]), float(c[1])) for c in coords]
                if len(pts) >= 2 and shapely.LineString(pts).intersects(area):
                    roads.append({"id": key, "tags": {k: v for k, v in tags.items() if k != "source"}, "line": [[round(x - ax, 2), round(y - ay, 2)] for x, y in pts]})
        lon, lat = to_lonlat(ax, ay)
        site = {"id": lid, "name": lm["name"], "anchor": [ax, ay], "lat": round(lat, 6), "lon": round(lon, 6), "radius": cfg["radius"],
                "features": feats, "footprints": replaced, **({"points": points, "roads": roads} if cfg.get("grounds") else {})}
        json.dump(site, open(out_dir / f"{lid}.json", "w"), indent=0)
        print(f"{lid}: {len(feats)} OSM features, {len(replaced)} shipped footprints within {cfg['radius']} m")


if __name__ == "__main__":
    main()
