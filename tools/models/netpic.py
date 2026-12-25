"""A fishing net as it lies in a heap, for the canoes' nets near by (25 Dec 2026): not painted, worked out from its shape. Six sheets of diamond
mesh, each of its own fold, lie on one another; what is highest at a place is what is seen there, darker the deeper it lies, and the normals are
the slopes of it. It runs on over its edges (every wave in it a whole number of times): 0.9 m along a flake of the net and half that across one,
which is broader than a flake is (craft.rs Heap), so that it lies twice in its square. The mesh is 28 mm, the twine 2.4 mm.

  uv run --no-project --with numpy --with pillow python tools/models/netpic.py <out dir>      net_color.rgba, _normal and _orm, 1024 a side
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

OUT, S, SIDE, M = Path(sys.argv[1]), 2048, 0.9, 32
rng = np.random.default_rng(12)
v, u = np.mgrid[0:S // 2, 0:S].astype(np.float32) / S * np.array([2, 1], np.float32)[:, None, None]


def noise(lo, hi, n):
    """a smooth wave that runs on over the edges, about -1 to 1"""
    out = np.zeros((S // 2, S), np.float32)
    for _ in range(n):
        a, r = rng.uniform(0, 2 * np.pi), rng.uniform(lo, hi)
        i, j = round(r * np.cos(a)), round(r * np.sin(a) / 2)
        out += np.sin(2 * np.pi * (i * u + j * v) + rng.uniform(0, 6.28)).astype(np.float32)
    return out / np.sqrt(n / 2)


px, high, shade = SIDE / S, np.full((S // 2, S), -0.03, np.float32), np.zeros((S // 2, S), np.float32)
for k in range(6):
    a = rng.uniform(0, np.pi)
    # (its folds: crests side by side, which wander)
    f = np.sin(2 * np.pi * (round(5 * np.cos(a)) * u + round(2.5 * np.sin(a)) * v) + 1.6 * noise(1, 3, 5))
    z = 0.0045 * k + 0.017 * (1 - np.abs(f)) ** 0.7 + 0.004 * noise(2, 5, 6)
    drawn = 2.1 * noise(1, 3.4, 7) + 0.4 * noise(4, 9, 8)
    for t in (0.62, -0.62):
        i, j = round(M * np.cos(a + t)), round(M * np.sin(a + t) / 2)
        p = i * u + j * v + drawn * (1 if t > 0 else 0.8) + (0.35 * noise(3, 7, 6) if t > 0 else 0)
        gx, gy = (np.roll(p, -1, 1) - np.roll(p, 1, 1)) / 2, (np.roll(p, -1, 0) - np.roll(p, 1, 0)) / 2
        # (over the edge p jumps by a whole number)
        gx, gy = gx - np.round(gx * 2) / 2, gy - np.round(gy * 2) / 2
        d = np.abs(p - np.round(p)) / np.maximum(np.hypot(gx, gy), 1e-6) * px
        r = 0.0012 + 0.0003 * (k % 3)
        h = z + np.sqrt(np.maximum(r * r - d * d, 0))
        on = (d < r) & (h > high)
        high, shade = np.where(on, h, high), np.where(on, 0.82 + 0.18 * rng.random() + 0.05 * f, shade)


def soft(a, r):
    """the mean round a place, r texels wide, over the edges"""
    for ax in (0, 1):
        for _ in range(2):
            c = np.cumsum(np.concatenate([np.take(a, range(-r - 1, 0), ax), a, np.take(a, range(r), ax)], ax), ax, dtype=np.float64)
            a = ((np.take(c, range(2 * r + 1, a.shape[ax] + 2 * r + 1), ax) - np.take(c, range(0, a.shape[ax]), ax)) / (2 * r + 1)).astype(np.float32)
    return a


deep = np.clip(high, 0.0, None)
top = soft(deep, 20)
seen = np.exp(-np.clip(top + 0.006 - high, 0, 0.05) / 0.008)
bright = np.where(shade > 0, shade * (0.16 + 0.84 * seen), 0.10)
gx, gy = (np.roll(deep, -1, 1) - np.roll(deep, 1, 1)) / (2 * px), (np.roll(deep, -1, 0) - np.roll(deep, 1, 0)) / (2 * px)
gx, gy = np.clip(soft(gx, 1), -1.4, 1.4), np.clip(soft(gy, 1), -1.4, 1.4)


def half(a): return (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4


b, gx, gy = (np.tile(half(q), (2, 1)) for q in (bright, gx, gy))
b = b / b.mean() * 0.42
srgb = np.where(b <= 0.0031308, b * 12.92, 1.055 * np.clip(b, 1e-6, 1) ** (1 / 2.4) - 0.055)
n = np.dstack([-gx, gy, np.ones_like(gx)])       # (green the other way up: material.ts)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
c = np.dstack([srgb, srgb, srgb, np.ones_like(b)])
(OUT / 'net_color.rgba').write_bytes((np.clip(c, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes())
(OUT / 'net_normal.rgba').write_bytes((np.dstack([n * 0.5 + 0.5, np.ones_like(b)]) * 255 + 0.5).astype(np.uint8).tobytes())
(OUT / 'net_orm.rgba').write_bytes(np.full((S // 2, S // 2, 4), (255, 210, 0, 255), np.uint8).tobytes())       # (shaded in its colours already; rough; no metal)
if len(sys.argv) > 2:
    im = Image.fromarray((np.clip(srgb, 0, 1) * 255).astype(np.uint8))
    o = Image.new('L', (1536, 1024)); o.paste(im, (0, 0)); o.paste(im.crop((0, 0, 512, 512)), (1024, 0)); o.paste(Image.fromarray((n[..., 0] * 127 + 128).astype(np.uint8)).crop((0, 0, 512, 512)), (1024, 512)); o.save(sys.argv[2])
print('mean', b.mean().round(3), 'edge jump', float(np.abs(b[:, 0] - b[:, -1]).mean().round(3)), 'inside', float(np.abs(b[:, 1] - b[:, 0]).mean().round(3)))
