"""The fishing boat's names (tools/models/craftpack.mjs packs her): she came as "Suncatcher", number IH102, an Ipswich boat. Those are
painted out of her own picture and a Ghanaian boat's put on, laid by where each texel lies on her as the jet ski's paints are
(skipaint.py): her name on both bows, a line of a psalm over her wheelhouse windows, her name and her port across her stern, and the
flag's three colours along her sides under the rail.

  uv run --no-project --with numpy --with pillow python tools/models/shippaint.py <src dir> <name> <material> [bare]

`bare`: the old lettering out and nothing put on (the near level's names and stripe are shapes of their own, crisp from a metre off:
tools/models/letters.mjs, which reads where her rail runs from the <name>_sheer.json written here).

Reads <src dir>/<name>_src.bin (tools/models/source.py) and its material's pictures; writes the colours back twice as large (2048),
and its roughness with the old lettering's shine taken out."""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

D, NAME, MAT, BARE = Path(sys.argv[1]), sys.argv[2], int(sys.argv[3]), 'bare' in sys.argv[4:]
FONT = Path(__file__).resolve().parents[2] / 'pipeline/cache/fonts/Bangers-Regular.ttf'
S = 2048
about = json.loads((D / f'{NAME}_src.json').read_text())
b = (D / f'{NAME}_src.bin').read_bytes()
nv, nt = struct.unpack('<II', b[4:12])
P = np.frombuffer(b, '<f4', nv * 3, 12).reshape(-1, 3).astype(float)
U = np.frombuffer(b, '<f4', nv * 2, 12 + nv * 12).reshape(-1, 2).astype(float)
I = np.frombuffer(b, '<u4', nt * 3, 12 + nv * 20).reshape(-1, 3).astype(int)
I = I[np.frombuffer(b, '<u4', nt, 12 + nv * 20 + nt * 12) == MAT]


def picture(tag):
    w, h = about['materials'][MAT][tag]
    if tag == 'albedo' and (D / f'{NAME}_albedo{MAT}.first').exists():      # (as it came: so this can be run again)
        return Image.frombytes('RGBA', (1024, 1024), (D / f'{NAME}_albedo{MAT}.first').read_bytes()).convert('RGB')
    im = Image.frombytes('RGBA', (w, h), (D / f'{NAME}_{tag}{MAT}.rgba').read_bytes())
    if tag == 'albedo':
        (D / f'{NAME}_albedo{MAT}.first').write_bytes(im.tobytes())
    return im.convert('RGB')


a, orm = np.asarray(picture('albedo'), float), np.asarray(picture('orm'), float).copy()
# the old lettering: what is much paler (on her sides) or darker (on the wheelhouse) than the paint about it, painted over with that
smooth = lambda m, r: np.stack([np.asarray(Image.fromarray(np.clip(m[..., k], 0, 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(r)), float) for k in range(3)], -1)
grow = lambda m, r: np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(r)).filter(ImageFilter.GaussianBlur(1)), float) / 255
for x0, y0, x1, y1, pale in [(535, 585, 650, 640, 1), (800, 585, 905, 630, 1), (545, 800, 670, 856, 1), (805, 820, 905, 858, 1), (660, 145, 735, 166, 0)]:
    c = a[y0:y1, x0:x1]
    mid = np.median(c.reshape(-1, 3), 0)
    d = (c.mean(-1) - mid.mean()) * (1 if pale else -1)
    k = grow(d > (28 if pale else 18), 5)[..., None]
    # (the paint's own unevenness from a clean place beside it)
    dy = -70 if y0 > 700 else 70
    clean = a[y0 + dy:y1 + dy, x0:x1] if pale else np.broadcast_to(mid, c.shape) + np.random.default_rng(3).normal(0, 2.0, c.shape[:2])[..., None]
    a[y0:y1, x0:x1] = c + (clean - c) * k
    if not pale:
        o = orm[y0:y1, x0:x1]
        orm[y0:y1, x0:x1] = o + (np.median(o.reshape(-1, 3), 0) - o) * k
im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((S, S), Image.LANCZOS)
a = np.asarray(im, float) / 255

# where each texel lies on her and which way it faces (her bow at -x, y up, m)
pos, way = np.full((S, S, 3), 99.0), np.zeros((S, S, 3))
N = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
for t in range(len(I)):
    q = U[I[t]] * S - 0.5
    x0, y0 = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0)
    x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 2, S)
    if x1 <= x0 or y1 <= y0:
        continue
    X, Y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
    d = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (q[1, 1] - q[0, 1])
    if abs(d) < 1e-9:
        continue
    v = ((X - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (Y - q[0, 1])) / d
    z = ((q[1, 0] - q[0, 0]) * (Y - q[0, 1]) - (X - q[0, 0]) * (q[1, 1] - q[0, 1])) / d
    e = 1.2 / max(np.sqrt(abs(d)), 1.2)
    m = (v > -e) & (z > -e) & (v + z < 1 + e)
    pos[y0:y1, x0:x1][m] = (P[I[t, 0]] + v[..., None] * (P[I[t, 1]] - P[I[t, 0]]) + z[..., None] * (P[I[t, 2]] - P[I[t, 0]]))[m]
    way[y0:y1, x0:x1][m] = N[t]
x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]
teal = (a[..., 2] > 0.42) & (a[..., 0] < 0.45) & (a[..., 1] > 0.38) & (y < 2.7)
coral = (a[..., 0] > 0.6) & (a[..., 1] < 0.55) & (a[..., 2] < 0.5)


def words(text, along, up, mid, foot, high, longest=99.0, slant=0.0):
    """lettering `high` m high, its foot at `foot` of `up`, its middle at `mid` of `along`, which runs the way it is read"""
    f = ImageFont.truetype(str(FONT), 400)
    l, t, r, bot = f.getbbox(text)
    m = Image.new('L', (r - l + 40, bot - t + 40), 0)
    ImageDraw.Draw(m).text((20 - l, 20 - t), text, font=f, fill=255)
    m = np.asarray(m, float) / 255
    high = min(high, longest * m.shape[0] / m.shape[1])
    long = high * m.shape[1] / m.shape[0]
    v = 1 - (up - foot) / high
    s = (along - mid) / long + 0.5 + slant * (0.5 - v) * high / long
    i, j = np.clip((v * m.shape[0]).astype(int), 0, m.shape[0] - 1), np.clip((s * m.shape[1]).astype(int), 0, m.shape[1] - 1)
    return np.where((s > 0) & (s < 1) & (v > 0) & (v < 1), m[i, j], 0)


def paint(a, k, colour):
    if BARE:
        return a
    return a + (np.array([colour >> 16 & 255, colour >> 8 & 255, colour & 255]) / 255 - a) * k[..., None]


# her sheer: how high the rail stands along her, from her planks' own top
side = teal & (np.abs(way[..., 2]) > 0.55)
bins = np.linspace(x[side].min(), x[side].max(), 25)
top = np.array([np.percentile(y[side & (x >= p) & (x < q)], 98) if (side & (x >= p) & (x < q)).sum() > 30 else np.nan for p, q in zip(bins[:-1], bins[1:])])
ok = ~np.isnan(top)
top[ok] = np.array([np.median(top[ok][max(i - 2, 0):i + 3]) for i in range(ok.sum())])     # (a fitting on her side is not her rail)
sheer = np.interp(x, ((bins[:-1] + bins[1:]) / 2)[ok], top[ok])
below = sheer - y                                               # (m under her rail)
soft = lambda v, w=0.006: np.clip(v / w + 0.5, 0, 1)
band = lambda lo, hi: soft(below - lo) * soft(hi - below) * side
print('sheer', np.round(top, 2), 'x', bins[[0, -1]].round(2), 'sides', int(side.sum()), 'stern', int((teal & (way[..., 0] > 0.7)).sum()))
aft = x < bins[-1] - 2.15                                       # (her rubbing strakes are aft of there)
for k, c in enumerate((0xc8202a, 0xf2bd1d, 0x1c7a44)):
    a = paint(a, band(0.17 + 0.05 * k, 0.17 + 0.05 * (k + 1)) * aft * 0.94, c)
where = {'x': ((bins[:-1] + bins[1:]) / 2)[ok].tolist(), 'top': top[ok].tolist(), 'aft': bins[-1] - 2.15, 'stern': None, 'brow': None}
# her name on her bows: from bow to stern on her left (+z is on the left with the bow at -x), from stern to bow on her right
for sd in (1, -1):
    m = words('NYAME ADOM', x * sd, -below, -2.4 * sd, -0.8, 0.33)
    a = paint(a, m * (z * sd > 0) * side * 0.96, 0xf4f1e8)
# and across her stern, read from astern
stern = teal & (way[..., 0] > 0.7)
if stern.any():
    t = np.percentile(y[stern], 99)
    where['stern'] = float(t)
    a = paint(a, words('NYAME ADOM', -z, y, 0, t - 0.56, 0.27, 2.3) * stern * 0.96, 0xf4f1e8)
    a = paint(a, words('TEMA', -z, y, 0, t - 0.82, 0.18) * stern * 0.96, 0xf4f1e8)
# over her windows, seen from ahead
brow = coral & (way[..., 0] < -0.3) & (np.abs(way[..., 1]) < 0.75) & (x < -2.62) & (y > 3.2)
if brow.any():
    lo, hi = np.percentile(y[brow], [3, 97])
    where['brow'] = [float(lo), float(hi)]
    print('brow', lo, hi, z[brow].min(), z[brow].max())
    a = paint(a, words('PSALM 23', z, y, 0, lo + (hi - lo) * 0.2, (hi - lo) * 0.62, 1.2) * brow * 0.95, 0x1c1d20)
(D / f'{NAME}_sheer.json').write_text(json.dumps(where))
o = np.dstack([np.round(np.clip(a, 0, 1) * 255), np.full((S, S), 255.0)]).astype(np.uint8)
(D / f'{NAME}_albedo{MAT}.rgba').write_bytes(o.tobytes())
about['materials'][MAT]['albedo'] = [S, S]
w = orm.shape[0]
(D / f'{NAME}_orm{MAT}.rgba').write_bytes(np.dstack([np.round(np.clip(orm, 0, 255)), np.full((w, w), 255.0)]).astype(np.uint8).tobytes())
(D / f'{NAME}_src.json').write_text(json.dumps(about, indent=1))
Image.fromarray(o[..., :3]).save(D / f'{NAME}_paint{MAT}.png')
