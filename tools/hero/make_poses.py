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
 # landmarks
 ("lm-bss-air", "Black Star Square from 200 m, north", 5.5478, -0.1925, 170, 200, -28, 360),
 ("lm-gate", "Black Star Gate, eye level (as Commons 'Black stars square.jpg')", 5.5489, -0.1929, 75, 1.7, 14, 45),
 ("lm-arch", "Independence Arch across the square (as 'The independence square of Ghana.jpg')", 5.5465, -0.1924, 168, 14, 2, 230),
 ("lm-gate-side", "Black Star Gate and the square from the road (as 'Outside view of Independence Square')", 5.5490, -0.1929, 150, 1.7, 8, 60),
 ("lm-arch-front", "Independence Arch from the parade ground (as Commons 'The Independence Arch.jpg')", 5.546474, -0.192408, 168, 1.7, 13, 80),
 ("lm-arch-back", "Independence Arch from the land side, south-west (as 'Independence Square, Korle-Klottey (IMG 20230201 124359 1).jpg')", 5.546474, -0.192408, 40, 1.7, 16, 62),
 ("lm-stand", "A west grandstand from the parade ground (as 'Ghana 54th 2011 Pic003 B004.jpg')", 5.546839, -0.193635, 259, 1.7, 9, 42),
 ("lm-arch-air", "Independence Arch and the south stands from 45 m, north-west", 5.546474, -0.192408, 140, 45, -12, 110),
 ("lm-stand-back", "West stands from behind, south-west (as Kobina's side and back photo, 8 Oct)", 5.546617, -0.193593, 40, 1.7, 16, 36),
 ("lm-nt-air", "National Theatre from 140 m, south-east", 5.5537, -0.2006, 320, 140, -30, 230),
 ("lm-nt-st", "National Theatre from Independence Ave, east", 5.553713, -0.199375, 265, 1.7, 14, 0),
 ("lm-nt-low", "National Theatre from 45 m, east", 5.553713, -0.199375, 262, 45, -12, 40),
 ("lm-maus-walk", "Mausoleum down the walkway (as 'Kwame Nkrumah mausoleum - panoramio.jpg')", 5.544716, -0.203046, 135, 1.7, 8, 0),
 ("lm-maus-air", "Mausoleum and the pools from 70 m", 5.545168, -0.203498, 135, 70, -28, 20),
 ("lm-lh-st", "Jamestown Lighthouse from the street, north-west", 5.533362, -0.212628, 120, 1.7, 22, 0),
 ("lm-lh-air", "Jamestown Lighthouse from 60 m", 5.533814, -0.213215, 125, 60, -18, 30),
 ("lm-osu-air", "Osu Castle from 70 m, north-west", 5.547784, -0.183636, 140, 70, -25, 120),
 ("lm-ss-air", "Accra Sports Stadium from 180 m, south-west", 5.55148, -0.19192, 40, 180, -30, 300),
 ("lm-ss-in", "Inside the stadium from the main stand (as Commons 'Ohene Djan Sports Stadium, Accra.jpg')", 5.55148, -0.19192, 80, 14, -6, 50),
 ("lm-ss-low", "Accra Sports Stadium from 50 m, north-east", 5.55148, -0.19192, 225, 50, -14, 170),
 ("lm-t3-land", "Terminal 3 from the car park (as Commons 'Kotoka Int. Airport T3.jpg')", 5.602093, -0.173211, 113, 1.7, 10, 110),
 ("lm-t3-air", "Terminal 3 from 220 m, south-west", 5.601912, -0.17276, 60, 220, -28, 420),
 ("lm-t3-apron", "Terminal 3 pier from the apron, 25 m up", 5.601827, -0.172309, 293, 25, -10, 140),
 ("lm-wtc-st", "WTC tower from the north-west, 20 m up (cf. Commons 'World Trade Center, Accra.jpg')", 5.555716, -0.200767, 131, 20, 12, 112),
 ("lm-wtc-annex", "WTC annex from the south-east (as 'World Trade Center, Accra 2.jpg')", 5.556011, -0.200257, 311, 1.7, 14, 48),
 ("lm-wtc-air", "WTC from 110 m, east", 5.555716, -0.200767, 280, 110, -22, 220),
 ("lm-balme-st", "Balme Library from the south (as Commons 'Balme Library of University of Ghana, Accra, Ghana.jpg')", 5.651848, -0.187048, 0, 1.7, 16, 48),
 ("lm-balme-air", "Balme Library from 120 m, south-west", 5.652029, -0.187048, 30, 120, -28, 220),
 ("lm-oct-ne", "The Octagon's north-east corner from the junction (as Commons 'The Octagon - Ghana.jpg')", 5.552209, -0.203204, 225, 1.7, 22, 80),
 ("lm-oct-west", "The Octagon from Independence Avenue (as 'The Octagon, Accra .jpg')", 5.551848, -0.204061, 90, 1.7, 22, 62),
 ("lm-oct-air", "The Octagon from 130 m, north", 5.551848, -0.203592, 200, 130, -32, 210),
 # Independence Avenue (street 3)
 ("ia-calbank", "CalBank head office from the front, east (as Commons 'CalBank Head Office.jpg')", 5.56432, -0.19572, 298, 1.7, 30, 58),
 ("ia-calbank-sv", "CalBank from Independence Ave, where Street View stands (5.56398,-0.19455 h294, Aug 2024)", 5.56432, -0.19572, 286, 2.5, 18, 135),
 ("ia-calbank-side", "CalBank's front and north-north-east side, closer (as Kobina's Street View close-up)", 5.56432, -0.19572, 280, 2.5, 22, 85),
 ("ia-calbank-nne", "CalBank's north-north-east side (the Nsaa with its corner squares filled)", 5.56432, -0.19572, 208, 20, 12, 85),
 ("ia-ridge-air", "Ridge (CalBank, MTN, GNAT Heights, Zenith) from 110 m, north-east", 5.5642, -0.1948, 225, 110, -24, 230),
 ("ia-gnat", "GNAT Heights from Independence Ave (as Street View 5.56555,-0.19373 h119)", 5.56538, -0.19342, 119, 2.5, 24, 40),
 ("ia-zenith", "Zenith Bank from Independence Ave (as Street View 5.56538,-0.19391 h298)", 5.56562, -0.19439, 298, 2.5, 16, 58),
 ("ia-castle", "The curved block on Castle Rd (as Street View 5.56018,-0.19793 h42)", 5.560176, -0.197933, 42, 2.5, 18, 0),
 ("ia-republic", "Republic Bank from Independence Ave (as Street View 5.55879,-0.19776 h300)", 5.558788, -0.197757, 300, 2.5, 12, 0),
 ("ia-courtyard", "The courtyard block from Gamel Abdul Nasser Ave (as Street View 5.55764,-0.19673 h290)", 5.557644, -0.196726, 290, 2.5, 12, 0),
 ("ia-57", "57 Independence Ave: the new finned building and the cream blocks (as Street View h345)", 5.567683, -0.19268, 345, 2.5, 22, 0),
 ("ia-kanda-air", "Ako Adjei Interchange (Kanda overpass) from 70 m, south-west", 5.57211, -0.190318, 40, 70, -32, 120),
 ("ia-kanda-low", "Ako Adjei Interchange from 12 m, west, along Ring Road", 5.57211, -0.190318, 100, 12, -6, 110),
 ("ia-kanda-st", "Ako Adjei Interchange from Independence Ave, south-west, eye level", 5.57211, -0.190318, 30, 1.7, 6, 160),
 ("ia-kanda-close", "Ako Adjei Interchange from 30 m, east-south-east", 5.57211, -0.190318, 300, 30, -24, 85),
 ("ia-kanda-ring", "Ako Adjei Interchange from Ring Road East, 5 m up", 5.57211, -0.190318, 300, 5, 4, 110),
 ("ia-kanda-ramp", "Ako Adjei Interchange: the north slip road onto the ring, 15 m up from the north-east", 5.57211, -0.190318, 215, 15, -14, 70),
 ("ia-ecobank", "Ecobank head office from the south-east (as Commons 'Ecobank Ghana Limited - Head Office.jpg')", 5.55780, -0.19923, 300, 1.7, 18, 120),
 ("ia-stanchart", "Standard Chartered head office from Independence Avenue (cf. Commons 'Standard Chartered Bank Headquarters Accra 02.jpg')", 5.57181, -0.19115, 297, 14, 14, 115),
 ("ia-temple", "Accra Ghana Temple from Independence Avenue (as Commons 'The Church of Jesus Christ of Latter-day Saints Ghana.jpg')", 5.56744, -0.19377, 299, 1.7, 14, 95),
 ("ia-south-air", "Independence Avenue south end (National Theatre, City Hotel, GCB) from 120 m, north-east", 5.5535, -0.2020, 210, 120, -26, 260),
 ("ia-cityhotel", "Accra City Hotel from Barnes Road (as Street View 5.55249,-0.20381 h7)", 5.55301, -0.20375, 7, 1.7, 16, 62),
 ("ia-ministry", "Ministry of Roads and Highways and GCB from the south-east", 5.55303, -0.20146, 314, 1.7, 14, 60),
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
