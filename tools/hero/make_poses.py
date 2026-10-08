"""Camera poses for the authored streets (tools/hero/poses.json), from lat/lon via the pipeline projection.
  cd pipeline && uv run python ../tools/hero/make_poses.py
Each pose looks at a point: heading (deg clockwise from north), height above ground (m), pitch (deg), and the camera
stands `back` metres behind the point along the heading. Shoot with: node tools/m5shots.mjs --posefile=tools/hero/poses.json --poses=..."""
from pathlib import Path
import json, sys
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
from accra_pipeline.frame import to_local

P = [
 # Airport City
 ("ac-air", "Airport City from the south-west, 250 m up", 5.6015, -0.1775, 35, 250, -24, 520),
 ("ac-air-n", "Airport City from the north, 200 m up", 5.6010, -0.1772, 190, 200, -22, 450),
 ("ac-liberation", "Liberation Road at Airport City, eye level, looking north", 5.5995, -0.1792, 15, 1.7, 8, 0),
 ("ac-atlantic", "Atlantic Towers, 60 m up from the south-west", 5.602875, -0.177878, 40, 60, -8, 140),
 ("ac-atlantic-st", "Atlantic Towers from the street", 5.602875, -0.177878, 60, 1.7, 22, 70),
 ("ac-icon", "Icon House, 40 m up", 5.599189, -0.177665, 70, 40, -5, 110),
 ("ac-icon-st", "Icon House from the street", 5.599189, -0.177665, 80, 1.7, 20, 60),
 ("ac-oas", "One Airport Square, 50 m up", 5.600671, -0.177202, 20, 50, -10, 150),
 # matching the Street View reference views (docs/hero/airport-city/notes.md)
 ("ref-atl-lib", "Atlantic Towers from Liberation Rd (SV 5.60267,-0.17813 h40)", 5.60267, -0.178134, 40, 1.7, 28, 0),
 ("ref-atl-far", "Atlantic Towers from Liberation Rd south (SV 5.60195,-0.17855 h35)", 5.60195, -0.17855, 35, 1.7, 14, 0),
 ("ref-cbg", "CBG HQ from N Liberation Link (SV 5.59951,-0.17740 h15)", 5.599505, -0.177402, 15, 1.7, 25, 0),
 ("ref-cbg-back", "CBG HQ from across N Liberation Link", 5.599505, -0.177402, 15, 1.7, 18, 30),
 ("ref-nib", "NIB tower from N Liberation Link (SV 5.59935,-0.17640 h20)", 5.599354, -0.176399, 20, 1.7, 20, 0),
 ("ref-oas-n", "One Airport Square from the north (SV 5.60127,-0.17709 h195)", 5.601265, -0.177089, 195, 1.7, 18, 0),
 ("ref-oas-w", "One Airport Square base from the west (SV 5.60033,-0.17758 h55)", 5.600334, -0.177578, 55, 1.7, 20, 0),
 ("ref-ibis", "Ibis Styles from Liberation Rd (SV 5.60120,-0.17844 h65)", 5.601196, -0.17844, 65, 1.7, 18, 0),
 ("ref-empire", "Empire Business Centre from the Airport Bypass (SV 5.60166,-0.17555 h262)", 5.601663, -0.175552, 262, 1.7, 22, 0),
 ("ref-marina", "Marina Mall from the Airport Bypass (SV 5.60330,-0.17555 h255)", 5.6033, -0.17555, 255, 1.7, 15, 0),
 ("ref-silverstar", "Silver Star Tower from Liberation Rd (SV 5.60002,-0.17878 h60)", 5.600018, -0.178781, 60, 1.7, 15, 0),
 ("ref-opeibea", "Opeibea House and The Grand Oyeema from Liberation Rd (SV 5.59905,-0.17900 h255)", 5.59905, -0.179, 255, 1.7, 12, 0),
 ("ref-stanbic", "Stanbic Heights along N Liberation Link (SV 5.59965,-0.17814 h125)", 5.599654, -0.178138, 125, 1.7, 20, 0),
 ("ref-stanbic-nw", "Stanbic Heights curved bay and sail (SV 5.59965,-0.17814 h120 fov 45)", 5.599654, -0.178138, 118, 1.7, 22, 0),
 ("ref-stanbic-e", "Stanbic Heights from the east (SV 5.59951,-0.17740 h225)", 5.599505, -0.177402, 225, 1.7, 18, 0),
 ("ac-stanbic-air", "Stanbic Heights from 80 m, north", 5.59925, -0.17775, 190, 80, -20, 150),
 # Airport City north to Tetteh Quarshie
 ("an-kass", "KASS Towers from Liberation Rd (SV 5.60900,-0.17680 h333)", 5.609, -0.1768, 333, 1.7, 10, 0),
 ("an-slab", "Slab west of Liberation Rd (SV 5.61240,-0.17600 h322)", 5.6124, -0.176, 322, 1.7, 25, 0),
 ("an-villagio", "Villagio towers and African Regent (SV 5.61950,-0.17620 h285)", 5.6195, -0.1762, 285, 1.7, 20, 0),
 ("an-villagio-ne", "Villagio from the north-east (SV 5.62150,-0.17640 h255)", 5.6215, -0.1764, 255, 1.7, 16, 0),
 ("an-villagio-air", "Villagio from 140 m, north-east", 5.6203, -0.1776, 225, 140, -22, 230),
 ("an-north", "Towers north-east of Tetteh Quarshie (SV 5.62470,-0.17560 h48)", 5.6247, -0.1756, 48, 1.7, 14, 0),
 ("sig-se", "The Signature from the south-east, 45 m up (as the Commons photo)", 5.6258, -0.1747, 315, 45, -6, 330),
 ("sig-air", "The Signature from 150 m, south", 5.6259, -0.1746, 10, 150, -30, 230),
 ("ac-cargo", "Airport cargo village from 150 m", 5.5975, -0.1745, 60, 150, -28, 260),
 ("ac-shell", "Airport Shell and the Marriott corner from the bypass", 5.6046, -0.1757, 160, 1.7, 8, 0),
 ("ac-nester", "Nester Square, Stanbic Heights, CBG from 120 m (south)", 5.5990, -0.1772, 0, 120, -22, 260),
 ("ac-res-air", "Airport Residential, Drake Close, from 110 m (south-east)", 5.6058, -0.1790, 320, 110, -30, 170),
 ("ac-res-st", "Agostinho Neto Rd at Drake Close, eye level", 5.6063, -0.1790, 200, 1.7, 4, 0),
 ("ac-mofa-air", "Ministry of Foreign Affairs and Palm Court from 100 m", 5.6034, -0.1785, 300, 100, -32, 150),
 ("an-site", "Construction site north of Airport Rd (SV 5.60860,-0.17560 h345)", 5.6086, -0.1756, 345, 1.7, 12, 0),
 ("an-polo", "Polo Heights from 120 m", 5.6153, -0.1750, 250, 120, -25, 200),
 ("an-air", "Liberation Rd corridor from the south, 300 m up", 5.6060, -0.1775, 8, 300, -22, 300),
 ("an-air-tq", "Tetteh Quarshie and the Villagio cluster, 220 m up", 5.6210, -0.1760, 330, 220, -25, 420),
]
out = []
for id_, name, lat, lon, h, agl, pitch, back in P:
    x, y = to_local(lon, lat)
    out.append({"id": id_, "name": name, "lat": lat, "lon": lon, "x": round(float(x), 1), "y": round(float(y), 1), "heading": h, "agl": agl, "pitch": pitch, "back": back})
json.dump(out, open(str(ROOT / "tools/hero/poses.json"), "w"), indent=1)
print(len(out), "poses")
