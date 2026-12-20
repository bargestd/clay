"""The umbrella every seller's stand stands under, and a placeable of its own (docs/worklog/markets-session.md), 19 Dec 2026:
Kobina's hot dog cart's (source.py), at a street seller's size, its prints off and its panels in two colours of the stand's.

  canopy   his 54 triangles, 2.4 m across (the cart's is 1.39 m; a roadside one 2.2 to 2.6 m), each panel paint A or B.
           Its cloth's picture is made again at 1024 px from the panels of his that carry no print: the crowns from the red
           ones, the valance from the yellow ones, turned into the printed panels' place; its folds are his normal map's.
           Seams, hem and the dust that settles above the hem are laid on (the fine grain only, the rest is his).
  pole     his, 38 mm, in galvanised grey; eight ribs, the runner and the tip added (none in his file; seen from below)
  foot     a paint tin cast full of concrete (the stand's own foot where it has no table hole), its own piece

  uv run --no-project --with numpy --with pillow python tools/trade/umbrella/umbrella.py
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import CACHE, CLOTH, PLAIN, Mesh, check, trp1  # noqa: E402

D = CACHE / 'umbrella'
src = json.loads((D / 'src/umbrella.json').read_text())
WIDE, TOP = 2.4, 2.42          # across; the tip's height (m)
tri = np.array(src['d02'], np.float64)
P = tri[:, :, :3]
lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
mid = (lo + hi) / 2
k = WIDE / (hi[0] - lo[0])
P = np.stack([(P[..., 0] - mid[0]) * k, (P[..., 1] - hi[1]) * k + TOP, (P[..., 2] - mid[2]) * k], -1)
UV = tri[:, :, 3:]
# the canopy's octagon in his picture, and in the new one (centre, radius in pixels of a 1024 px picture)
uc = (UV.reshape(-1, 2).min(0) + UV.reshape(-1, 2).max(0)) / 2
ur = (UV.reshape(-1, 2).max(0) - UV.reshape(-1, 2).min(0)).max() / 2
NR = 490 / 1024
nuv = (UV - uc) / ur * NR + 0.5

# ---- the mesh: a vertex's normal between its panel's own face and the dome's, so the crown reads round and its seams keep
cen = P.mean(1)
a0 = np.degrees(np.arctan2(P[..., 2], P[..., 0]))
# (which way the eight panels lie: the angle their middles share)
far = np.hypot(P[..., 0], P[..., 2]) > WIDE * 0.45
off = np.median((a0[far] % 45))
panel = np.floor(((np.degrees(np.arctan2(cen[:, 2], cen[:, 0])) - off) % 360) / 45).astype(int) % 8
near, mid_ = Mesh(), Mesh()
for t in range(len(P)):
    q = P[t]
    n = np.cross(q[1] - q[0], q[2] - q[0])
    n /= np.linalg.norm(n)
    c = q.mean(0)
    if n @ (c - [0, TOP - 1.6, 0]) < 0:
        q, n, uvt = q[::-1], -n, nuv[t][::-1]
    else:
        uvt = nuv[t]
    near.add(q, np.tile(n, (3, 1)), uvt, [0, 1, 2], kind=CLOTH, gloss=40, paint=1 + panel[t] % 2)
steel = dict(kind=PLAIN, colour='#8d9092', gloss=120)
rim, drop = WIDE / 2 * 0.985, TOP - (1.781 - 1.538) * k
ang = [math.radians(off + 45 * e) for e in range(8)]
near.tube((0, 0, 0), (0, TOP - 0.03, 0), 0.019, sides=6, **steel)
near.lathe([(0.026, TOP - 0.02), (0.02, TOP + 0.03), (0, TOP + 0.055)], 6, kind=PLAIN, colour='#d8d4c8', gloss=90)
near.lathe([(0.032, TOP - 0.62), (0.032, TOP - 0.54)], 6, kind=PLAIN, colour='#2d2d2e', gloss=90)
R1, Y1 = 0.447 * k, TOP - 0.122 * k
for a in ang:
    c, s = math.cos(a), math.sin(a)
    # (a rib in two lengths under the seam, flat side down: two triangles each; its stay up from the runner)
    for (r0, y0), (r1, y1) in (((0.03, TOP - 0.03), (R1, Y1 - 0.015)), ((R1, Y1 - 0.015), (rim, drop - 0.012))):
        w = 0.006
        near.quad([(r0 * c - w * s, y0, r0 * s + w * c), (r0 * c + w * s, y0, r0 * s - w * c), (r1 * c + w * s, y1, r1 * s - w * c), (r1 * c - w * s, y1, r1 * s + w * c)], **steel)
    w = 0.005
    r0, y0, r1, y1 = 0.03, TOP - 0.58, R1 * 0.92, Y1 - 0.03
    near.quad([(r0 * c - w * s, y0, r0 * s + w * c), (r0 * c + w * s, y0, r0 * s - w * c), (r1 * c + w * s, y1, r1 * s - w * c), (r1 * c - w * s, y1, r1 * s + w * c)], **steel)
# the middle level: eight panels and their valance, a pole of three sides
Rv, Yv = 0.681 / 0.693 * WIDE / 2 * 1.0, TOP - (1.781 - 1.448) * k
R2 = np.hypot(P[..., 0], P[..., 2]).max()
for e in range(8):
    a, b = ang[e], ang[(e + 1) % 8]
    ring = [(R2 * math.cos(x), drop, R2 * math.sin(x)) for x in (a, b)]
    low = [(Rv * math.cos(x), Yv, Rv * math.sin(x)) for x in (a, b)]
    for q in ([(0, TOP, 0), ring[1], ring[0]], [ring[0], ring[1], low[1]], [ring[0], low[1], low[0]]):
        q = np.array(q)
        n = np.cross(q[1] - q[0], q[2] - q[0])
        n /= np.linalg.norm(n)
        # (its picture by place: the nearest corner of the near mesh, in the panel these two ribs hold)
        flat, fuv = P.reshape(-1, 3), nuv.reshape(-1, 2)
        lie = math.atan2(ring[0][2] + ring[1][2], ring[0][0] + ring[1][0])
        own = panel[np.argmin(np.abs(np.angle(np.exp(1j * (np.arctan2(cen[:, 2], cen[:, 0]) - lie)))))]
        pa = np.where(np.repeat(panel, 3) == own)[0]
        idx = [pa[np.argmin(np.linalg.norm(flat[pa] - v, axis=1))] for v in q]
        pn = 1 + panel[idx[0] // 3] % 2
        if n @ (q.mean(0) - [0, TOP - 1.6, 0]) < 0:
            q, n, idx = q[::-1], -n, idx[::-1]
        mid_.add(q, np.tile(n, (3, 1)), fuv[idx], [0, 1, 2], kind=CLOTH, gloss=40, paint=pn)
mid_.tube((0, 0, 0), (0, TOP - 0.03, 0), 0.02, sides=3, **steel)
foot = Mesh().lathe([(0.135, 0), (0.14, 0.3), (0.145, 0.31), (0.13, 0.31)], 10, kind=PLAIN, colour='#b9b4a6', gloss=70, paint=1)
foot.lathe([(0.13, 0.295), (0.0, 0.3)], 10, kind=PLAIN, colour='#8f8a82', gloss=10)
foot_mid = Mesh().lathe([(0.14, 0), (0.14, 0.31)], 5, kind=PLAIN, colour='#b9b4a6', gloss=70, paint=1)
foot_mid.lathe([(0.14, 0.31), (0, 0.31)], 5, kind=PLAIN, colour='#8f8a82', gloss=10)
out = {'umbrella': (near, mid_, [WIDE, TOP + 0.055, WIDE]), 'umbrella-foot': (foot, foot_mid, [0.29, 0.31, 0.29])}
pieces = []
for name, (a, b, size) in out.items():
    print(name, trp1(D / f'{name}_near.bin', a), trp1(D / f'{name}_mid.bin', b))
    pieces.append({'name': name, 'near': f'{name}_near.bin', 'mid': f'{name}_mid.bin', 'size': size, 'shadow': True, 'source': 'new_york_hot_dog_cart.glb'})
(D / 'pieces.json').write_text(json.dumps(pieces, indent=1))

# ---- the cloth's picture
S = 1024
img = np.asarray(Image.open(D / 'src/Image_0.png').convert('RGB')).astype(np.float64) / 255
nm = np.asarray(Image.open(D / 'src/Image_2.png').convert('RGB')).astype(np.float64) / 255
img = np.where(img <= 0.04045, img / 12.92, ((img + 0.055) / 1.055) ** 2.4)
y, x = np.mgrid[0:S, 0:S]
dx, dy = (x + 0.5) / S - 0.5, (y + 0.5) / S - 0.5
r, th = np.hypot(dx, dy) / NR, np.arctan2(dy, dx)


def grab(a, r, th):
    """his picture at a radius and angle of the canopy (bilinear)"""
    u = (uc[0] + ur * r * np.cos(th)) * a.shape[1] - 0.5
    v = (uc[1] + ur * r * np.sin(th)) * a.shape[0] - 0.5
    u0, v0 = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = (u - u0)[..., None], (v - v0)[..., None]
    g = lambda i, j: a[np.clip(i, 0, a.shape[0] - 1), np.clip(j, 0, a.shape[1] - 1)]
    return (g(v0, u0) * (1 - fu) + g(v0, u0 + 1) * fu) * (1 - fv) + (g(v0 + 1, u0) * (1 - fu) + g(v0 + 1, u0 + 1) * fu) * fv


# the seams' angle in the picture: where the new uvs' outer corners lie
o = nuv.reshape(-1, 2) - 0.5
rr = np.hypot(o[:, 0], o[:, 1]) / NR
hemr = np.median(rr[(np.hypot(P[..., 0], P[..., 2]).reshape(-1) > R2 * 0.99)])
corner = np.degrees(np.arctan2(o[:, 1], o[:, 0]))[(np.abs(rr - hemr) < 0.03)]
seam = np.median(corner % 45)
pk = np.floor(((np.degrees(th) - seam) % 360) / 45).astype(int) % 8
local = ((np.degrees(th) - seam) % 45) / 45                # 0..1 across a panel
apo = r * np.cos(np.radians((local - 0.5) * 45))           # the distance to the panel's hem, along its middle
hem = hemr * math.cos(math.radians(22.5))
val = apo > hem                                            # the valance
# which panels are red in his picture, and the clean source of each part: crowns from the red, valances from the yellow
test = [grab(img, np.array(0.3), np.radians(np.array(seam + 45 * e + 22.5))) for e in range(8)]
red = np.array([t[1] / t[0] < 0.25 for t in test])
print('red panels', red.astype(int), 'seam', round(float(seam), 1), 'hem', round(float(hem), 3))
isred = red[pk]
use = np.where(val, ~isred, isred)
# (a printed part reads the panel beside it, mirrored about their seam, so no two panels are copies turned)
th2 = np.where(use, th, np.radians(seam + 45 * (pk + 1) + 45 * (1 - local)))
g = grab(img, r, th2)
srcred = np.where(val, False, True)
lum = np.where(srcred, g[..., 0], (g[..., 0] + g[..., 1]) / 2)
ok = r < 0.97
for part in (val, ~val):
    lum[part] /= np.median(lum[part & ok])
# (past the flaps' edge: what lies beside the canopy in his picture, none of it cloth; his two grease marks near the tip
# kept at a third, they read as a cloud's shadow on a plain colour)
lum = np.where(apo > 0.99, 1, 1 - (1 - np.clip(lum, 0.55, 1.25)) * np.where(lum < 0.85, 0.45, 1))


def noise(px, seed):
    a = np.random.default_rng(seed).random((max(2, S // px), max(2, S // px)))
    return np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC)).astype(np.float64) / 255


dust = noise(96, 1) * 0.5 + noise(34, 2) * 0.3 + noise(12, 3) * 0.2
grain = noise(2, 4) - 0.5 + 0.6 * (noise(4, 5) - 0.5)
px = 1 / (S * NR)
edge = np.minimum(local, 1 - local) * math.radians(45) * np.maximum(r, 1e-3)     # from the nearest seam
line = lambda d, w: np.exp(-(d / (w * px)) ** 2)
hemline = np.abs(apo - hem)
shade = lum * (1 + 0.05 * grain) * (1 - 0.16 * line(edge, 1.6)) * (1 - 0.1 * line(np.abs(edge - 6 * px), 1.1)) * (1 - 0.14 * line(hemline, 2))
settle = np.clip((apo - hem * 0.6) / (hem * 0.4), 0, 1) ** 2 * (~val)
shade *= 1 - 0.14 * settle * dust - 0.10 * np.clip(dust - 0.55, 0, 1) * 2
grey = np.clip(0.214 * shade, 0, 1)
tint = np.array([1.02, 1.0, 0.96]) ** (settle * dust)[..., None]
lin = grey[..., None] * tint
srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.maximum(lin, 1e-9) ** (1 / 2.4) - 0.055)
out = np.concatenate([np.round(srgb * 255), np.full((S, S, 1), 255)], -1).astype(np.uint8)
Image.fromarray(out).save(D / 'layer0_albedo.png')
# ---- folds: his normals where they are; the seam's ridge and the hem's on them; the height from neither (255)
N = grab(nm, np.minimum(r, 0.985), th)[..., :2] * 2 - 1


def slow(a, part, sigma=26):
    """what is broad in a picture (px), within a part of it only"""
    f = np.fft.fftfreq(S)
    k = np.exp(-2 * (math.pi * sigma) ** 2 * (f[:, None] ** 2 + f[None] ** 2))
    blur = lambda q: np.fft.ifft2(np.fft.fft2(q) * k).real
    return blur(a * part) / np.maximum(blur(part.astype(float)), 1e-3)


# (his normals carry the canopy's own curve as well, which the mesh has: told twice it went dark in patches. The folds
# and the seams are kept)
for part in (val, ~val):
    for c in range(2):
        N[..., c] -= np.where(part, slow(N[..., c], part), 0)
ridge = np.exp(-(edge / (3 * px)) ** 2) * 1.0 + 0.8 * np.exp(-(hemline / (4 * px)) ** 2)
gy, gx = np.gradient(ridge + 0.05 * grain)
N[..., 0] -= gx * 1.6
N[..., 1] += gy * 1.6
nimg = np.concatenate([np.clip(N * 0.5 + 0.5, 0, 1), np.ones((S, S, 1))], -1)
Image.fromarray(np.round(nimg * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(D / 'layer0_normal.png')
orm = np.stack([1 - 0.25 * line(edge, 4) * 0.5, 0.78 + 0.1 * dust, np.zeros((S, S))], -1)
Image.fromarray(np.round(np.clip(orm, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(D / 'layer0_orm.png')
assert check('umbrella')
