"""Draw the game's OSM ways (local metres) over a Web-Mercator screenshot, for comparison only (scratchpad).
usage: python tema_overlay.py IMG OUT LON LAT ZOOM CX CY [gridstep]
CX,CY = screenshot pixel of the map centre; screenshot px = 1.6 css px (1280-wide page shot at 800)."""
import pickle, sys
from PIL import Image, ImageDraw
from pyproj import Transformer
sys.path.insert(0, '/Users/kobina/WebstormProjects/accra-above-1-files/pipeline')
from accra_pipeline.frame import to_lonlat, to_local

img, out, lon, lat, z, cx, cy = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), int(sys.argv[5]), float(sys.argv[6]), float(sys.argv[7])
step = float(sys.argv[8]) if len(sys.argv) > 8 else 50.0
m = Transformer.from_crs('EPSG:4326', 'EPSG:3857', always_xy=True)
res = 156543.03392804097 / 2 ** z * 1.6
mx0, my0 = m.transform(lon, lat)

def px(x, y):
    lo, la = to_lonlat(x, y)
    mx, my = m.transform(lo, la)
    return (cx + (mx - mx0) / res, cy - (my0 - my) / res * -1 if False else cy - (my - my0) / res)

im = Image.open(img).convert('RGB')
d = ImageDraw.Draw(im)
W, H = im.size
osm = pickle.load(open('/Users/kobina/WebstormProjects/accra-above-1-files/pipeline/cache/stage/osm.pkl', 'rb'))
x0, y0 = to_local(lon, lat)
span = res * max(W, H)
for wid, t, c, n in osm['roads']:
    if not any(abs(p[0] - x0) < span and abs(p[1] - y0) < span for p in c):
        continue
    col = (255, 0, 255) if t.get('bridge') else (0, 255, 255) if t.get('tunnel') else (255, 255, 0)
    pts = [px(*p) for p in c]
    d.line(pts, fill=col, width=1)
# local-metre grid ticks every `step` m
import math
gx0 = math.floor((x0 - span) / step) * step
gy0 = math.floor((y0 - span) / step) * step
k = 0
while gx0 + k * step < x0 + span:
    gx = gx0 + k * step
    a, b = px(gx, y0 - span), px(gx, y0 + span)
    d.line([a, b], fill=(255, 255, 255), width=1)
    k += 1
k = 0
while gy0 + k * step < y0 + span:
    gy = gy0 + k * step
    a, b = px(x0 - span, gy), px(x0 + span, gy)
    d.line([a, b], fill=(255, 255, 255), width=1)
    k += 1
# label grid lines
for gx in [gx0 + i * step for i in range(int(2 * span / step) + 2)]:
    p = px(gx, y0 - 0.0)
    if 0 < p[0] < W:
        d.text((p[0] + 2, 2), str(int(gx)), fill=(255, 255, 255))
for gy in [gy0 + i * step for i in range(int(2 * span / step) + 2)]:
    p = px(x0, gy)
    if 0 < p[1] < H:
        d.text((W - 40, p[1] + 1), str(int(gy)), fill=(255, 255, 255))
im.save(out)
print('saved', out, 'res m/px', res, 'centre local', round(x0, 1), round(y0, 1))
