"""Labelled footprint map of a hero street's inventory (our own OSM / Open Buildings data): footprints shaded by
height, numbered by inventory rank (docs/hero/<street>/inventory.md "#"), roads in grey.
  cd pipeline && uv run python ../tools/hero/map.py airport-city [--px=0.5]   (metres per pixel)"""
import json, pickle, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import shapely
from shapely.geometry import box, LineString
from PIL import Image, ImageDraw, ImageFont

street = sys.argv[1]
opts = dict(a[2:].split("=", 1) for a in sys.argv[2:] if a.startswith("--"))
mpp = float(opts.get("px", 0.6))
inv = json.load(open(ROOT / "docs/hero" / street / "inventory.json"))
rows = inv["buildings"]
bt = pickle.load(open(ROOT / "pipeline/cache/stage/buildings_t.pkl", "rb"))["buildings"]
want = {(round(r["x"], 1), round(r["y"], 1)): r for r in rows}
polys = []
for b in bt:
    r = want.get((round(b["cx"], 1), round(b["cy"], 1)))
    if r:
        polys.append((b["poly"], r))
xs = [p.bounds for p, _ in polys]
x0 = min(b[0] for b in xs) - 30; y0 = min(b[1] for b in xs) - 30; x1 = max(b[2] for b in xs) + 30; y1 = max(b[3] for b in xs) + 30
W, H = int((x1 - x0) / mpp), int((y1 - y0) / mpp)
img = Image.new("RGB", (W, H), (236, 233, 226))
dr = ImageDraw.Draw(img)
P = lambda x, y: ((x - x0) / mpp, (y1 - y) / mpp)
osm = pickle.load(open(ROOT / "pipeline/cache/stage/osm.pkl", "rb"))
area = box(x0, y0, x1, y1)
for _, t, c, *_ in osm["roads"]:
    ln = LineString(c)
    if not ln.intersects(area):
        continue
    hw = t.get("highway", "")
    w = {"trunk": 9, "primary": 8, "secondary": 7, "tertiary": 6}.get(hw, 3)
    dr.line([P(x, y) for x, y in ln.coords], fill=(190, 190, 190), width=max(1, int(w / mpp)))
    if t.get("name") and ln.length > 120 and hw in ("trunk", "primary", "secondary", "tertiary"):
        m = ln.interpolate(0.5, normalized=True)
        dr.text(P(m.x, m.y), t["name"], fill=(110, 110, 110))
try:
    font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", max(10, int(7 / mpp)))
except OSError:
    font = ImageFont.load_default()
for poly, r in sorted(polys, key=lambda pr: pr[1]["height"]):
    h = r["height"]
    k = max(0, min(1, (h - 3) / 60))
    col = (int(250 - 170 * k), int(220 - 160 * k), int(170 - 60 * k))
    dr.polygon([P(x, y) for x, y in poly.exterior.coords], fill=col, outline=(60, 60, 60))
for poly, r in polys:
    if r["height"] < 8 and r["area"] < 250:
        continue
    c = poly.representative_point()
    lab = str(r["n"])
    dr.text(P(c.x, c.y), lab, fill=(0, 0, 0), font=font, anchor="mm", stroke_width=2, stroke_fill=(255, 255, 255))
out = ROOT / "docs/hero" / street / "map.png"
img.save(out)
print(out.relative_to(ROOT), W, H)
