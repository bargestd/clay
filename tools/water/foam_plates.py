"""Three plates of sea foam of our own making (thin lace, torn sheets, a dense raft), for the sea in anybody's project: gpuocean's
photographs have no known licence and stay with the city. Foam is what is left between bubbles: the walls between the cells of
scattered points, at several sizes, worn away by noise; everything wraps, so the plates tile.
  uv run --offline --no-project --with numpy --with pillow python tools/water/foam_plates.py"""
import numpy as np
from PIL import Image
N = 1024
rng = np.random.default_rng(7)
yy, xx = (np.mgrid[0:N, 0:N] + 0.5) / N

def noise(f, octaves=4):
    out = np.zeros((N, N)); amp, tot = 1.0, 0.0
    for _ in range(octaves):
        g = rng.random((f, f)); x, y = xx * f, yy * f; i, j = x.astype(int), y.astype(int); u, v = x - i, y - j
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); a = lambda dj, di: g[(j + dj) % f, (i + di) % f]
        out += amp * ((a(0, 0) * (1 - u) + a(0, 1) * u) * (1 - v) + (a(1, 0) * (1 - u) + a(1, 1) * u) * v); tot += amp; amp *= 0.5; f *= 2
    return out / tot

def walls(f, bend):
    """how near a place is to the wall between two bubbles, 0 at it, in cells"""
    px, py = rng.random((f, f)), rng.random((f, f)); x, y = (xx + bend[0]) * f, (yy + bend[1]) * f; i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    d1 = np.full((N, N), 9.0); d2 = d1.copy()
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            ci, cj = (i + a) % f, (j + b) % f
            d = np.hypot(i + a + px[cj, ci] - x, j + b + py[cj, ci] - y); d2 = np.where(d < d1, d1, np.minimum(d2, d)); d1 = np.minimum(d1, d)
    return d2 - d1

step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
bend = ((noise(5) - 0.5) * 0.16, (noise(5) - 0.5) * 0.16)
big, mid, small, fine = (walls(f, bend) for f in (9, 22, 55, 130))
worn, torn, grain = noise(4, 6), noise(9, 5), noise(120, 3)
line = lambda w, wide: 1 - step(wide * 0.25, wide, w)
lace = np.maximum.reduce([line(big, 0.16 + 0.2 * torn), line(mid, 0.34 * torn + 0.05) * 0.85, line(small, 0.4 * worn + 0.12) * 0.6])
bubbles = np.maximum(line(small, 0.5), line(fine, 0.6) * 0.7)
# (as light as gpuocean's own: how much of the water each covers is worked out from their greys)
sparse = 0.27 + 0.2 * bubbles + 0.45 * lace * step(0.3, 0.6, worn) + 0.12 * (grain - 0.5)
holes = step(0.42, 0.56, torn)
sheets = np.maximum(0.62 + 0.14 * bubbles * worn, 0) * holes + (0.27 + 0.4 * line(mid, 0.3) + 0.12 * bubbles) * (1 - holes) + 0.12 * (grain - 0.5)
dense = 0.5 + 0.14 * bubbles + 0.1 * line(big, 0.5) - 0.14 * step(0.5, 0.72, 1 - torn) + 0.14 * (grain - 0.5)
for name, p in (('sparse', sparse), ('mid', sheets), ('dense', dense)):
    Image.fromarray((np.clip(p, 0, 1) * 255).astype('uint8')).save(f'public/water/own/foam_{name}.jpg', quality=80)
