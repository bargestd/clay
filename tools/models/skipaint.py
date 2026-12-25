"""The jet ski's paint jobs (tools/models/craftpack.mjs packs them): the model came black (docs/worklog/craft-models-session.md), and
these are its own picture painted over by where each texel lies on her, so an edge of paint runs along her panels and not along the
picture's pieces. Made for a beach that hires them out: white and blue, red and white, yellow and black.

  uv run --no-project --with numpy --with pillow python tools/models/skipaint.py <src dir> <name> <base colour.png> <metal.png>

Reads <src dir>/<name>_src.bin (tools/models/source.py). Out, in <src dir>: <name><1..3>_albedo.png (2048) and <name>_orm.png, what
source.py is run with again, once a paint; and for her finest level, whose paint is shapes and not a picture (tools/models/skicut.mjs):
<name>_plain_{color,orm}.rgba, what of her look is the same in every paint (her maker's shading, the saddle's dots, the metal, the black parts),
<name>_mask.f32, where her mats and her metal are (1024 a side, two numbers a texel), and <name>_jobs.json, the paints."""
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

D, NAME, BASE, METAL = Path(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4]
FONT = Path(__file__).resolve().parents[2] / 'pipeline/cache/fonts/Bangers-Regular.ttf'
S = 2048

b = (D / f'{NAME}_src.bin').read_bytes()
nv, nt = struct.unpack('<II', b[4:12])
P = np.frombuffer(b, '<f4', nv * 3, 12).reshape(-1, 3).astype(float)
U = np.frombuffer(b, '<f4', nv * 2, 12 + nv * 12).reshape(-1, 2).astype(float)
I = np.frombuffer(b, '<u4', nt * 3, 12 + nv * 20).reshape(-1, 3).astype(int)

# her pieces: triangles that hang together, told by where they are (bow at -x, m)
_, w = np.unique(np.round(P * 1e4).astype(int), axis=0, return_inverse=True)
W = w.reshape(-1)[I]
to = np.arange(W.max() + 1)


def find(x):
    while to[x] != x:
        to[x] = to[to[x]]
        x = to[x]
    return x


for a, c, d in W:
    to[find(c)] = find(a)
    to[find(d)] = find(a)
root = np.array([find(x) for x in W[:, 0]])
box = {}
for r in np.unique(root):
    q = P[I[root == r]].reshape(-1, 3)
    box[r] = (q.min(0), q.max(0))


def piece(r):
    lo, hi = box[r]
    long, wide, y0, y1 = hi[0] - lo[0], hi[2] - lo[2], lo[1], hi[1]
    if long > 3.2:
        return 1                     # the hull under her rail, and the rail
    if long > 3:
        return 2                     # the deck, its mats in it
    if long > 2:
        return 3                     # the body under the saddle
    if lo[0] < -1.4 and y1 > 0.9:
        return 4                     # the hood
    if lo[0] < -1.4 and y1 > 0.6:
        return 5                     # the nose under it
    if 1.0 < long < 1.15 and y1 < 0.75:
        return 6                     # the flank panels
    if 0.8 < long < 0.9 and wide > 0.5 and y0 > 0.5:
        return 7                     # the saddle behind
    if 0.5 < long < 0.65 and wide > 0.55 and y0 > 0.5 and lo[0] > -0.3:
        return 8                     # and before
    if lo[0] < -1.5 and y1 < 0.5:
        return 9                     # the bumper
    return 0


kind = np.array([{r: piece(r) for r in box}[r] for r in root])
print({k: int((kind == k).sum()) for k in range(10)})

# where each texel lies on her, whose it is and which way it faces
pos, who, up = np.zeros((S, S, 3)), np.full((S, S), -1), np.zeros((S, S))
N = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
for t in range(nt):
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
    p = P[I[t, 0]] + v[..., None] * (P[I[t, 1]] - P[I[t, 0]]) + z[..., None] * (P[I[t, 2]] - P[I[t, 0]])
    pos[y0:y1, x0:x1][m] = p[m]
    who[y0:y1, x0:x1][m] = kind[t]
    up[y0:y1, x0:x1][m] = N[t, 1]

base = np.asarray(Image.open(BASE).convert('RGB').resize((S, S), Image.LANCZOS), float) / 255
metal = np.asarray(Image.open(METAL).convert('L').resize((S, S), Image.LANCZOS), float) / 255
lum = base.mean(-1)
teal = np.clip((base[..., 1] - base[..., 0]) * 5, 0, 1)
x, y, z = pos[..., 0], pos[..., 1], np.abs(pos[..., 2])
soft = lambda v, w=0.004: np.clip(v / w + 0.5, 0, 1)          # an edge of paint: `w` m from none to all


def words(text, x0, x1, y0, y1, slant=0.16):
    """lettering on her two sides, read from bow to stern on the one and from stern to bow on the other: how much of it is at each texel"""
    h = 400
    f = ImageFont.truetype(str(FONT), h)
    l, t, r, bot = f.getbbox(text)
    im = Image.new('L', (r - l + 40, bot - t + 40), 0)
    ImageDraw.Draw(im).text((20 - l, 20 - t), text, font=f, fill=255)
    a = np.asarray(im, float) / 255
    long = (y1 - y0) * a.shape[1] / a.shape[0]
    mid = (x0 + x1) / 2
    k = np.where(pos[..., 2] > 0, 1, -1)                         # (her +z side is seen with her bow on the left)
    s = (x - mid) * k / long + 0.5 + slant * ((y - y0) / (y1 - y0) - 0.5) * (y1 - y0) / long * 2
    v = 1 - (y - y0) / (y1 - y0)
    i, j = np.clip((v * a.shape[0]).astype(int), 0, a.shape[0] - 1), np.clip((s * a.shape[1]).astype(int), 0, a.shape[1] - 1)
    return np.where((s > 0) & (s < 1) & (v > 0) & (v < 1), a[i, j], 0)


mix = lambda a, c, k: a + (np.asarray(c) - a) * k[..., None]
hex_ = lambda h: np.array([h >> 16 & 255, h >> 8 & 255, h & 255]) / 255
# the mats: the deck's light texels; the rail's bright strip is her metal
mat = (who == 2) & (lum > 0.24)
rough = np.where(who == 1, 0.3, 0.42)
for k, r in {2: 0.22, 3: 0.24, 4: 0.18, 5: 0.24, 6: 0.26, 7: 0.62, 8: 0.62, 9: 0.55, 0: 0.5}.items():
    rough = np.where(who == k, r, rough)
rough = np.where(mat, 0.85, rough)
orm = np.stack([np.full((S, S), 255.0), 255 * np.where(metal > 0.5, 0.28, rough), 255 * metal], -1)

# (main, second, trim, the bottom, the mats, the saddle's dots, the letters. The saddle is the dots' colour too, a sixth as bright: one
# colour a piece, so that her finest level needs one picture for all three)
JOBS = [
    (0xe9edef, 0x1557b0, 0x12233f, 0xdfe4e7, 0x2b3036, 0xa3c0eb, 0x12233f),
    (0xc4161c, 0xeceae6, 0x17181a, 0xe6e4e0, 0x26272a, 0xe8a2a3, 0xf4f2ee),
    (0xf4bd0c, 0x16181b, 0x16181b, 0x1a1c20, 0x3a3d42, 0xf8dca6, 0x16181b),
]
SADDLE = 0.17
to, of = lambda v: np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4), lambda v: np.where(v <= 0.0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - 0.055)
# (her instruments: a dark glass, not the yellow plate it came with)
glass = (base[..., 0] > 0.35) & (base[..., 1] > 0.35) & (base[..., 2] < 0.3)
orm[glass] = (255, 30, 0)
Image.fromarray(np.round(orm).astype(np.uint8)).save(D / f'{NAME}_orm.png')
for n, job in enumerate(JOBS):
    main, second, trim, under, mats, dots, ink = map(hex_, job)
    o = base * 1.0
    put = lambda m, c: o.__setitem__(m, c)
    put(who == 1, under)
    put(who == 2, main)
    put(who == 3, main)
    put(who == 4, second)
    put(who == 5, trim)
    put(who == 6, second)
    # a sweep along the deck's side, thin at the bow and wide at the stern, and one up over the body under the saddle
    line = 0.405 + 0.03 * np.clip((x + 1.2) / 2.6, 0, 1) + 0.035 * np.sin((x + 1.5) * 1.3)
    wide = 0.012 + 0.03 * np.clip((x + 1.3) / 2.4, 0, 1)
    band = (who == 2) & ~mat & (z > 0.36)
    k = soft(wide - np.abs(y - line)) * band
    o = mix(o, second, k)
    o = mix(o, trim, soft(0.004 - np.abs(np.abs(y - line) - wide - 0.007)) * band)
    slope = 0.36 + 0.2 * (x + 0.2) + 0.09 * np.sin(x * 2.2)
    o = mix(o, second, soft(slope - y, 0.006) * (who == 3))
    o = mix(o, trim, soft(0.006 - np.abs(y - slope - 0.014)) * (who == 3))
    # the hood: a pale spine and a pin line at its edge
    o = mix(o, main if n else hex_(0xe9edef), soft(0.035 + 0.05 * np.clip((x + 1.5) / 0.9, 0, 1) - z) * (who == 4) * soft(up - 0.25, 0.1))
    # the bottom: a boot line under her rail, her name along her sides
    o = mix(o, trim, soft(0.012 - np.abs(y - 0.3)) * (who == 1) * (metal < 0.5))
    # her name and number where a hire ski has them, forward on her sides and out of the water
    o = mix(o, ink, words('CHALE 0%d' % (3 + 2 * n), -0.99, -0.55, 0.476, 0.551) * (who == 2) * ~mat * (z > 0.3))
    put(mat, mats)
    put((who == 7) | (who == 8), of(to(np.array(SADDLE)) * to(dots)))
    o = mix(o, dots, teal * (who == 7))
    o = np.where(((who == 7) | (who == 8))[..., None], o * (0.8 + 0.4 * np.clip(lum / 0.4, 0, 1))[..., None], o)
    # what the maker shaded stays: the picture's own lights and darks about each piece's middle
    shade = np.ones((S, S))
    for q in range(1, 7):
        m = who == q
        if m.any():
            t = lum[m & ~mat] if q == 2 else lum[m]
            shade[m] = 1 + np.clip((lum[m] - np.median(t)) * 1.6, -0.28, 0.12)
    shade[mat] = 1 + np.clip((lum[mat] - np.median(lum[mat])) * 1.2, -0.3, 0.2)
    o = o * shade[..., None]
    o = np.where((metal > 0.5)[..., None], np.maximum(base, 0.62), o)
    o[glass] = hex_(0x20302a)
    Image.fromarray(np.round(np.clip(o, 0, 1) * 255).astype(np.uint8)).save(D / f'{NAME}{n + 1}_albedo.png')

# her finest level's: white where a paint goes on, its shade; the pictures' own colours elsewhere
o = base * 1.0
o[(who >= 1) & (who <= 6)] = 1
o[mat] = 1
sad = (who == 7) | (who == 8)
o[sad] = SADDLE
o = mix(o, (1, 1, 1), teal * (who == 7))
o = np.where(sad[..., None], o * (0.8 + 0.4 * np.clip(lum / 0.4, 0, 1))[..., None], o * np.where((who >= 1) & (who <= 6), shade, 1)[..., None])
o = np.where((metal > 0.5)[..., None], np.maximum(base, 0.62), o)
o[glass] = hex_(0x20302a)
wide = lambda a: Image.fromarray(np.dstack([np.round(np.clip(a, 0, 1) * 255), np.full((S, S), 255.0)]).astype(np.uint8))
(D / f'{NAME}_plain_color.rgba').write_bytes(wide(o).tobytes())
(D / f'{NAME}_plain_orm.rgba').write_bytes(wide(orm / 255).tobytes())
from PIL import ImageFilter
import json
soften = lambda f, mode: np.asarray(Image.open(f).convert(mode).filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255
(D / f'{NAME}_mask.f32').write_bytes(np.stack([np.asarray(Image.fromarray((np.asarray(Image.open(BASE).convert('RGB'), float).mean(-1)).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255, soften(METAL, 'L')], -1).tobytes())
(D / f'{NAME}_jobs.json').write_text(json.dumps([dict(zip(('main', 'second', 'trim', 'under', 'mats', 'dots', 'ink'), j)) for j in JOBS]))
