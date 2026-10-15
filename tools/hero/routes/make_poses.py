"""Camera poses for the route streets (Kobina, 15 Oct 2026: Kantamanto to Achimota Mall, Korle Bu to West Hills Mall),
from lat/lon via the pipeline projection, into tools/hero/routes/poses.json (m5shots `--posefile=`, poseprof `--poses=`).
  cd pipeline && uv run python ../tools/hero/routes/make_poses.py
A pose looks at a point: heading (deg clockwise from north), height above ground (m), pitch (deg); the camera stands
`back` metres behind the point along the heading. heading None: along the nearest main road (the way it runs north or
east), plus `turn` degrees."""
from pathlib import Path
import json, math, pickle, sys
ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "pipeline"))
from accra_pipeline.frame import to_local  # noqa: E402

# id, description, lat, lon, heading, agl, pitch, back
P = [
    # 1 Kantamanto, Accra Central, Kwame Nkrumah Avenue to Circle
    ("kn-kanta-air", "Kantamanto Market from 180 m, south-east", 5.5494, -0.2133, 315, 180, -30, 330),
    ("kn-kanta-st", "Kwame Nkrumah Ave at Kantamanto, eye level, north", 5.5497, -0.2118, None, 1.7, 6, 0),
    ("kn-cocobod-air", "COCOBOD and Kwame Nkrumah Ave from 150 m, south", 5.5515, -0.2111, 0, 150, -26, 300),
    ("kn-cocobod-st", "COCOBOD from Kwame Nkrumah Ave, eye level", 5.5508, -0.2117, 20, 1.7, 14, 0),
    ("kn-adabraka-air", "Kwame Nkrumah Ave through Adabraka from 200 m, south", 5.5585, -0.2112, 355, 200, -24, 380),
    ("kn-adabraka-st", "Kwame Nkrumah Ave in Adabraka, eye level, north", 5.5600, -0.2113, None, 1.7, 5, 0),
    ("kn-circle-air", "Kwame Nkrumah Circle from 250 m, south", 5.5680, -0.2170, 0, 250, -30, 420),
    # 2 Nsawam Road, Circle to Achimota Mall
    ("ns-circle-n-air", "Nsawam Road leaving Circle from 200 m, north", 5.5745, -0.2185, 180, 200, -26, 360),
    ("ns-avenor-st", "Nsawam Road at Avenor, eye level, north", 5.5820, -0.2205, None, 1.7, 5, 0),
    ("ns-kotobabi-air", "Nsawam Road at Kotobabi from 200 m", 5.5960, -0.2240, 340, 200, -26, 360),
    ("ns-apenkwa-air", "Apenkwa interchange from 250 m, south", 5.6200, -0.2300, 0, 250, -30, 420),
    ("ns-achimota-air", "Nsawam Road at Achimota Mall from 200 m, south", 5.6365, -0.2405, 330, 200, -26, 360),
    # 3 Korle Bu
    ("kb-air", "Korle Bu Teaching Hospital from 220 m, north", 5.5380, -0.2270, 180, 220, -30, 380),
    ("kb-rrw-st", "Ring Road West at Korle Bu, eye level, north", 5.5420, -0.2280, None, 1.7, 5, 0),
    # 4 Graphic Road
    ("gr-east-air", "Graphic Road at the Kantamanto end from 180 m", 5.5550, -0.2150, 270, 180, -26, 330),
    ("gr-lagoon-air", "Graphic Road over the Korle Lagoon from 150 m", 5.5560, -0.2205, 300, 150, -26, 300),
    ("gr-west-st", "Graphic Road towards Obetsebi Lamptey, eye level", 5.5585, -0.2252, None, 1.7, 5, 0),
    # 5 Obetsebi Lamptey interchange and Kaneshie
    ("ol-air", "Obetsebi Lamptey interchange from 250 m, east", 5.5612, -0.2296, 270, 250, -32, 420),
    ("ol-st", "Obetsebi Lamptey interchange from Ring Road West, eye level", 5.5600, -0.2290, None, 1.7, 6, 0),
    ("ka-air", "Kaneshie Market and Dr. Busia Highway from 200 m, east", 5.5662, -0.2364, 270, 200, -26, 380),
    # 6 Dr. Busia Highway to Mallam
    ("bh-odorkor-air", "Dr. Busia Highway at Odorkor from 200 m", 5.5720, -0.2560, 270, 200, -26, 380),
    ("bh-mallam-air", "Mallam interchange from 250 m, east", 5.5713, -0.2835, 270, 250, -30, 420),
    # 7 Winneba Road to West Hills Mall
    ("wr-gbawe-air", "Winneba Road at Gbawe from 200 m", 5.5650, -0.2950, 250, 200, -26, 380),
    ("wr-weija-air", "Weija junction from 200 m", 5.5560, -0.3080, 240, 200, -26, 380),
    ("wr-westhills-air", "West Hills Mall from 220 m, north-east", 5.5449, -0.3437, 225, 220, -30, 380),
]

ROADS = {"motorway", "trunk", "primary", "secondary", "tertiary"}


def main() -> None:
    from shapely.geometry import LineString, Point
    import shapely
    osm = pickle.load(open(ROOT / "pipeline/cache/stage/osm.pkl", "rb"))
    lines = [LineString(c) for _, t, c, *_ in osm["roads"] if t.get("highway") in ROADS and len(c) > 1]
    tree = shapely.STRtree(lines)
    out = []
    for pid, name, lat, lon, heading, agl, pitch, back in P:
        x, y = to_local(lon, lat)
        if heading is None:
            ln = lines[tree.nearest(Point(x, y))]
            d = ln.project(Point(x, y))
            a, b = ln.interpolate(max(0, d - 5)), ln.interpolate(min(ln.length, d + 5))
            heading = (math.degrees(math.atan2(b.x - a.x, b.y - a.y)) + 360) % 360
            if 135 < heading <= 315:  # run north or east
                heading = (heading + 180) % 360
        out.append({"id": pid, "name": name, "lat": lat, "lon": lon, "x": round(x, 1), "y": round(y, 1),
                    "heading": round(heading, 1), "agl": agl, "pitch": pitch, "back": back})
    json.dump(out, open(ROOT / "tools/hero/routes/poses.json", "w"), indent=1)
    print(len(out), "poses -> tools/hero/routes/poses.json")


if __name__ == "__main__":
    main()
