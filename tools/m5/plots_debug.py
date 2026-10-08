"""Render compound walls and gates over the buildings for a window, to judge plots.py output by eye.
  cd pipeline && uv run python ../tools/m5/plots_debug.py X0 Y0 X1 Y1 OUT.png [walls.pkl|walls_debug.pkl] [px_per_m]
Buildings grey (colour by type), generated walls dark blue, mapped walls green, gates red."""
import pickle, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
from accra_pipeline.typology import TYP
x0, y0, x1, y1 = [float(v) for v in sys.argv[1:5]]
out = sys.argv[5]
src = sys.argv[6] if len(sys.argv) > 6 else "walls_debug.pkl"
sc = float(sys.argv[7]) if len(sys.argv) > 7 else 2.0
W = pickle.load(open(ROOT / "pipeline/cache/stage" / src, "rb"))
B = pickle.load(open(ROOT / "pipeline/cache/stage/buildings_t.pkl", "rb"))["buildings"]
img = Image.new("RGB", (int((x1 - x0) * sc), int((y1 - y0) * sc)), (232, 226, 214))
d = ImageDraw.Draw(img)
tx = lambda x: (x - x0) * sc
ty = lambda y: (y1 - y) * sc
colors = {TYP["compound"]: (176, 150, 128), TYP["bungalow"]: (190, 168, 140), TYP["villa"]: (205, 150, 120), TYP["block"]: (150, 150, 160),
          TYP["mixed"]: (200, 120, 100), TYP["kiosk"]: (210, 90, 160), TYP["shed"]: (170, 170, 170), TYP["hut"]: (150, 150, 150)}
for b in B:
    if x0 - 50 <= b["cx"] <= x1 + 50 and y0 - 50 <= b["cy"] <= y1 + 50:
        c = np.asarray(b["poly"].exterior.coords)
        d.polygon([(tx(x), ty(y)) for x, y in c], fill=colors.get(b["typ"], (160, 160, 150)), outline=(110, 100, 90))
for w in W["walls"]:
    xy = w["xy"]
    if xy[:, 0].max() < x0 or xy[:, 0].min() > x1 or xy[:, 1].max() < y0 or xy[:, 1].min() > y1:
        continue
    d.line([(tx(x), ty(y)) for x, y in xy], fill=(30, 70, 150) if w["src"] == 0 else (20, 150, 60), width=max(1, int(sc * 0.45)))
for g in W["gates"]:
    if x0 <= g["x"] <= x1 and y0 <= g["y"] <= y1:
        r = max(2, sc * 1.4)
        d.ellipse([tx(g["x"]) - r, ty(g["y"]) - r, tx(g["x"]) + r, ty(g["y"]) + r], fill=(220, 40, 40))
img.save(out)
print(out, img.size)
