"""Camera poses for the roads upgrade (tools/roads/poses.json): interchanges, footbridges, sidewalks.
  cd pipeline && uv run python ../tools/roads/make_poses.py
Each pose looks at a point: heading (deg clockwise from north), height above ground (m), pitch (deg), and the camera
stands `back` metres behind the point along the heading. Shoot with:
  node tools/m5shots.mjs --base=http://127.0.0.1:5177/ --posefile=tools/roads/poses.json --out=roads-wip --poses=..."""
from pathlib import Path
import json, sys
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
from accra_pipeline.frame import to_local

P = [
 # interchanges
 ("ic-circle", "Kwame Nkrumah Interchange (Circle) from 160 m, south-west", 5.5692, -0.2174, 40, 160, -30, 380),
 ("ic-circle-low", "Kwame Nkrumah Interchange from 40 m, south", 5.5692, -0.2174, 0, 40, -14, 160),
 ("ic-kanda", "Ako Adjei Interchange from 120 m, south-west", 5.57212, -0.19030, 40, 120, -30, 300),
 ("ic-kanda-low", "Ako Adjei Interchange from 25 m, south", 5.57212, -0.19030, 0, 25, -8, 150),
 ("ic-obetsebi", "Obetsebi Lamptey Interchange from 150 m, south", 5.56075, -0.22929, 10, 150, -30, 380),
 ("ic-obetsebi-low", "Obetsebi Lamptey Interchange from 30 m", 5.56075, -0.22929, 60, 30, -10, 170),
 ("ic-tq", "Tetteh Quarshie Interchange from 200 m, south", 5.6229, -0.1766, 10, 200, -32, 450),
 ("ic-tq-low", "Tetteh Quarshie Interchange from 30 m, west", 5.6229, -0.1766, 90, 30, -10, 180),
 ("ic-pokuase", "Pokuase Interchange from 200 m, south", 5.68363, -0.27695, 10, 200, -32, 450),
 ("ic-pokuase-low", "Pokuase Interchange from 35 m", 5.68363, -0.27695, 60, 35, -10, 200),
 ("ic-flowerpot", "Flowerpot Interchange from 180 m", 5.62912, -0.15405, 20, 180, -32, 400),
 ("ic-apenkwa", "Achimota Forest Road interchange from 120 m", 5.62018, -0.22980, 20, 120, -30, 300),
 ("ic-mallam", "Mallam Interchange from 200 m", 5.57133, -0.28350, 60, 200, -30, 450),
 ("ic-kanda-n", "Ako Adjei Interchange from 60 m, north-east", 5.57212, -0.19030, 225, 60, -22, 200),
 ("ic-kanda-w", "Ako Adjei Interchange from 40 m, west", 5.57212, -0.19030, 90, 40, -14, 180),
 ("ic-obetsebi-n", "Obetsebi Lamptey Interchange from 70 m, north", 5.56075, -0.22929, 200, 70, -22, 230),
 ("ic-tq-n", "Tetteh Quarshie Interchange from 60 m, north-east", 5.6229, -0.1766, 225, 60, -18, 260),
 ("ic-circle-c", "Kwame Nkrumah Interchange from 90 m, east", 5.56959, -0.21535, 270, 90, -26, 240),
 ("ic-circle-s", "Kwame Nkrumah Interchange from 35 m, south", 5.56959, -0.21535, 0, 35, -10, 170),
 ("ic-pokuase-n", "Pokuase Interchange from 80 m, north", 5.68363, -0.27695, 200, 80, -22, 260),
 ("ic-atomic", "Atomic Junction Interchange from 120 m", 5.66640, -0.17725, 20, 120, -28, 300),
 ("ic-achimota", "Achimota Flyover (Nsawam Road) from 120 m", 5.63452, -0.23992, 20, 120, -28, 300),
 ("ic-ofankor", "Ofankor Flyover from 100 m", 5.65824, -0.26596, 20, 100, -26, 260),
 ("ic-hillalimann", "Hilla Limann Highway Flyover from 90 m", 5.57344, -0.19879, 60, 90, -26, 220),
 # footbridges
 ("fb-shiashie", "Shiashie Footbridge from 15 m, along J.J. Rawlings Avenue", 5.62764, -0.17650, 180, 15, -6, 70),
 ("fb-shiashie-st", "Shiashie Footbridge from the road", 5.62764, -0.17650, 180, 1.7, 6, 60),
 ("fb-spanner", "Spanner footbridge from 15 m, along Liberation Road", 5.62061, -0.17628, 0, 15, -6, 70),
 ("fb-n1-abelenkpe", "N1 footbridge near Abelenkpe from 15 m", 5.61526, -0.21336, 90, 15, -6, 70),
 ("fb-n1-lapaz", "N1 footbridge at Lapaz from 15 m", 5.60471, -0.25336, 70, 15, -6, 70),
 ("fb-shiashie-close", "Shiashie Footbridge from the road, 45 m north", 5.62764, -0.17650, 180, 3, 8, 45),
 ("fb-shiashie-stair", "Shiashie Footbridge, west end and stairs", 5.62764, -0.17668, 135, 6, -4, 30),
 ("fb-spanner-close", "Spanner footbridge from Liberation Road, 50 m south", 5.62061, -0.17628, 0, 3, 8, 50),
 ("fb-lapaz-close", "N1 footbridge at Lapaz from the road", 5.60471, -0.25336, 69, 3, 7, 45),
 ("fb-lapaz-stair", "N1 footbridge at Lapaz, a stair", 5.60471, -0.25336, 160, 8, -10, 35),
 # Tabora (road surfaces)
 ("tabora-6", "Tabora No. 6: the Y junction from 60 m, looking north", 5.6128, -0.2608, 350, 60, -32, 150),
 ("tabora-6-st", "Tabora No. 6: the left fork from the junction, eye level", 5.61295, -0.26085, 335, 3, -4, 0),
 ("tabora-air", "Tabora from 350 m, looking north", 5.6150, -0.2615, 0, 350, -50, 420),
 ("tabora-fork", "The left fork (Ayi Kushie) from 45 m, looking north-west", 5.6150, -0.2620, 335, 45, -24, 120),
 # sidewalks
 ("sw-oxford", "Oxford Street sidewalk, eye level", 5.5560, -0.1830, 20, 1.7, -8, 0),
 ("sw-liberation", "Liberation Road sidewalk at Airport City, eye level", 5.5995, -0.1792, 15, 1.7, -12, 0),
 ("sw-ring", "Ring Road Central sidewalk, 6 m", 5.5700, -0.2050, 90, 6, -20, 0),
]

out = []
for pid, name, lat, lon, heading, agl, pitch, back in P:
    x, y = to_local(lon, lat)
    out.append({"id": pid, "name": name, "lat": lat, "lon": lon, "x": round(float(x), 1), "y": round(float(y), 1),
                "heading": heading, "agl": agl, "pitch": pitch, "back": back})
(ROOT / "tools/roads/poses.json").write_text(json.dumps(out, indent=1))
print(f"{len(out)} poses -> tools/roads/poses.json")
