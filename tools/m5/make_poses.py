"""Regenerate tools/m5poses.json (named camera poses in local metres) from lat/lon using the pipeline projection.
  cd pipeline && uv run python ../tools/m5/make_poses.py"""
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
import json, sys
sys.path.insert(0, str(ROOT / "pipeline"))
from accra_pipeline.frame import to_local
# id, name, lat, lon, heading (deg clockwise from north), agl (m), pitch (deg), back (m behind the point along the heading)
P = [
 ("nima-air", "Nima from 90 m (dense rust-sheet roofs)", 5.5852, -0.1975, 20, 90, -38, 80),
 ("nima-street", "Nima alley, eye level", 5.5851, -0.1969, 120, 1.7, 4, 0),
 ("makola-kojo", "Kojo Thompson Road shop terraces", 5.5496, -0.2076, 180, 1.7, 6, 0),
 ("makola-air", "Makola market from 60 m", 5.5476, -0.2056, 300, 60, -35, 70),
 ("osu-1st-lane", "1st Lane, Osu", 5.5597, -0.1829, 250, 1.7, 4, 0),
 ("osu-air", "Osu compounds from 70 m", 5.5605, -0.1826, 200, 70, -36, 70),
 ("east-legon", "Djanie Ashie Rd, East Legon", 5.6362, -0.1590, 90, 1.7, 4, 0),
 ("airport-res", "Airport Residential from 110 m (flat roofs, tile hips)", 5.6066, -0.1800, 0, 110, -40, 90),
 ("airport-city", "Airport City towers from 200 m", 5.6015, -0.1768, 330, 200, -22, 260),
 ("legon-balme", "Balme Library and tile roofs from 120 m", 5.6523, -0.1868, 0, 120, -38, 110),
 ("korle-bu", "Korle Bu hospital blocks from 90 m", 5.5372, -0.2260, 290, 90, -30, 90),
 ("madina", "Madina street, unfinished floors", 5.6738, -0.1604, 0, 1.7, 8, 0),
 ("kaneshie", "Kaneshie compound walls", 5.5738, -0.2303, 60, 1.7, 4, 0),
 ("jamestown", "Jamestown Atta Mills High St", 5.5336, -0.2118, 30, 1.7, 5, 0),
 ("jamestown-air", "Jamestown roofs from 80 m", 5.5336, -0.2118, 200, 80, -35, 80),
]
out = []
for id_, name, lat, lon, h, agl, pitch, back in P:
    x, y = to_local(lon, lat)
    out.append({"id": id_, "name": name, "lat": lat, "lon": lon, "x": round(float(x), 1), "y": round(float(y), 1), "heading": h, "agl": agl, "pitch": pitch, "back": back})
json.dump(out, open(str(ROOT / "tools/m5poses.json"), "w"), indent=1)
print(len(out), "poses")
