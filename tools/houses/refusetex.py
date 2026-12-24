"""The near rubbish's pictures (src/render/refuse.ts; Kobina, 17 Dec 2026: "the rubbish looks like too flat"), all made
in code, nothing scanned or bought: one atlas of what Accra's skips hold, its colour and its relief. Out, in public/textures:

  refuse_albedo.webp   1024 px, sRGB: the tiles of TILES below. The polythene is neutral grey, tinted by the vertex
                       colour (black, blue, white bags); the rest carry their own colours (vertex colour near white)
  refuse_normal.webp   512 px: the same tiles' relief, (-dh/du, -dh/dv, 1), v down the picture as the UVs run

Loaded as pictures with the GPU's own mipmaps (as bins_print.bin is), no encoder needed.

  uv run --no-project --with pillow --with numpy --with scipy python tools/houses/refusetex.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter, zoom

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/textures'
S = 1024
rng = np.random.default_rng(1712)
# name: x, y, w, h (px)
TILES = {
    'plastic': (0, 0, 512, 512), 'plaid': (512, 0, 256, 256), 'sack': (768, 0, 256, 256), 'card': (512, 256, 256, 256),
    'news': (768, 256, 256, 256), 'mulch': (0, 512, 512, 256), 'sachet': (512, 512, 256, 128), 'can': (768, 512, 256, 128),
    'foam': (512, 640, 256, 128), 'peel': (768, 640, 256, 128), 'husk': (0, 768, 256, 256), 'rubber': (256, 768, 256, 256),
    'wrap0': (512, 768, 128, 256), 'wrap1': (640, 768, 128, 256), 'wrap2': (768, 768, 128, 256), 'wrap3': (896, 768, 128, 256),
}


def noise(h, w, cell, octaves=4, seed=None):
    r = np.random.default_rng(seed if seed is not None else rng.integers(1 << 30))
    out, amp, tot = np.zeros((h, w)), 1.0, 0.0
    for _ in range(octaves):
        c = max(1, cell)
        g = r.random((int(np.ceil(h / c)) + 3, int(np.ceil(w / c)) + 3))
        z = zoom(g, c, order=3)
        oy, ox = r.integers(0, c + 1), r.integers(0, c + 1)
        out += amp * z[oy:oy + h, ox:ox + w]; tot += amp
        amp *= 0.5; cell = max(1, cell // 2)
    return out / tot


def creases(h, w, n, lo, hi, width, sharp=1.0):
    """a crumpled film's relief: short ridges and valleys at every angle, each fading to its ends"""
    Y, X = np.mgrid[0:h, 0:w].astype(np.float32)
    out = np.zeros((h, w), np.float32)
    for _ in range(n):
        cx, cy, a, L = rng.uniform(0, w), rng.uniform(0, h), rng.uniform(0, np.pi), rng.uniform(lo, hi)
        m = int(L + 4 * width) + 2
        x0, x1, y0, y1 = max(0, int(cx - m)), min(w, int(cx + m)), max(0, int(cy - m)), min(h, int(cy + m))
        if x1 <= x0 or y1 <= y0: continue
        dx, dy = X[y0:y1, x0:x1] - cx, Y[y0:y1, x0:x1] - cy
        u, v = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a)
        v = v + 0.0016 * rng.normal() * u * u                      # (a slight bend)
        wd = width * rng.uniform(0.5, 1.6)
        f = np.exp(-np.abs(v) / wd) * np.clip(1 - np.abs(u) / L, 0, 1) ** sharp
        out[y0:y1, x0:x1] += f * rng.choice([1, 1, -0.7]) * rng.uniform(0.4, 1) * wd
    return out


def font(size, bold=True):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/System/Library/Fonts/Supplemental/Arial Bold.ttf'):
        if Path(f).exists(): return ImageFont.truetype(f, size)
    return ImageFont.load_default(size)


col = np.zeros((S, S, 3), np.float32)     # sRGB 0..1
hgt = np.zeros((S, S), np.float32)        # px


def put(name, c, h):
    x, y, w, hh = TILES[name]
    col[y:y + hh, x:x + w] = np.clip(c, 0, 1); hgt[y:y + hh, x:x + w] = h


def grey(a): return np.repeat(a[..., None], 3, 2)


# polythene: long creases over fine crinkle; the film a little lighter along a fold (it stretches and whitens)
h = creases(512, 512, 260, 25, 110, 5.5) + 0.55 * creases(512, 512, 900, 8, 34, 2.2) + 3 * noise(512, 512, 128, 2)
fold = np.clip(np.abs(gaussian_filter(h, 1.0) - gaussian_filter(h, 5.0)) / 2.2, 0, 1)
dust = np.clip(noise(512, 512, 90, 5) * 2.4 - 1.1, 0, 1)
g = 0.80 + 0.16 * fold - 0.12 * np.clip(gaussian_filter(h, 6) - h, 0, 3) / 3
c = grey(g); c = c * (1 - 0.16 * dust[..., None]) + np.array([0.60, 0.50, 0.40]) * 0.16 * dust[..., None]
put('plastic', c, h)

# the checked woven bag: red, blue and white bands crossing, its weave
t = np.arange(256)
def bands(v):
    v = v % 64
    r = np.ones((*v.shape, 3)) * [0.90, 0.88, 0.84]
    r[(v >= 4) & (v < 18)] = [0.70, 0.10, 0.12]; r[(v >= 22) & (v < 26)] = [0.13, 0.18, 0.45]
    r[(v >= 30) & (v < 44)] = [0.13, 0.18, 0.45]; r[(v >= 48) & (v < 52)] = [0.70, 0.10, 0.12]
    return r
bx, by = bands(np.tile(t, (256, 1))), bands(np.tile(t[:, None], (1, 256)))
wv = ((np.add.outer(t // 2, t // 2)) % 2).astype(float)
c = np.where(wv[..., None] > 0, bx, by) * 0.55 + bx * by * 0.45
gr = noise(256, 256, 60, 4)
c = c * (0.72 + 0.4 * gr[..., None])
put('plaid', c * [1, 0.97, 0.9], 0.5 * wv + creases(256, 256, 60, 20, 80, 4) + 2 * noise(256, 256, 64, 2))

# a woven polypropylene sack, its print worn
im = Image.new('RGB', (256, 256), (206, 194, 162)); d = ImageDraw.Draw(im)
d.ellipse((58, 40, 198, 180), outline=(40, 96, 60), width=9)
d.text((128, 96), 'RICE', font=font(48), fill=(176, 44, 36), anchor='mm'); d.text((128, 138), 'LONG GRAIN', font=font(17), fill=(40, 96, 60), anchor='mm')
d.text((128, 212), '25 KG', font=font(34), fill=(30, 60, 120), anchor='mm')
a = np.asarray(im, np.float32) / 255
wv = ((np.add.outer(t // 3, t // 3)) % 2).astype(float)
wear = np.clip(noise(256, 256, 24, 5) * 3 - 1.2, 0, 1)[..., None]
a = a * (1 - 0.55 * wear) + np.array([0.80, 0.75, 0.62]) * 0.55 * wear
put('sack', a * (0.86 + 0.12 * wv[..., None]) * (0.66 + 0.5 * noise(256, 256, 70, 4)[..., None]), 0.9 * wv + creases(256, 256, 50, 30, 90, 5) + 2 * noise(256, 256, 64, 2))

# corrugated cardboard: the flutes telegraph through, a strip of tape, water stains, a printed mark
im = Image.new('RGB', (256, 256), (172, 132, 88)); d = ImageDraw.Draw(im)
d.rectangle((0, 112, 256, 140), fill=(186, 152, 104)); d.text((62, 206), 'FRAGILE', font=font(24), fill=(96, 58, 40), anchor='mm')
for k in range(3):
    x = 168 + k * 26; d.polygon([(x, 226), (x, 200), (x - 7, 200), (x + 6, 186), (x + 19, 200), (x + 12, 200), (x + 12, 226)], fill=(96, 58, 40))
a = np.asarray(im, np.float32) / 255
fl = 0.5 + 0.5 * np.sin(t * 2 * np.pi / 8)
st = noise(256, 256, 80, 4); ring = np.exp(-((st - 0.55) / 0.02) ** 2); wet = np.clip((st - 0.55) * 8, 0, 1)
a = a * (0.94 + 0.06 * fl[None, :, None]) * (1 - 0.34 * wet[..., None] - 0.18 * ring[..., None]) * (0.85 + 0.3 * noise(256, 256, 16, 3)[..., None])
put('card', a, 0.5 * fl[None, :] + creases(256, 256, 14, 40, 120, 3) + 1.5 * noise(256, 256, 64, 3))

# a newspaper's page
im = Image.new('RGB', (512, 512), (206, 202, 190)); d = ImageDraw.Draw(im)
d.text((256, 40), 'DAILY NEWS', font=font(54), fill=(28, 28, 30), anchor='mm'); d.line((14, 78, 498, 78), fill=(40, 40, 40), width=4)
d.rectangle((16, 92, 300, 262), fill=(120, 118, 112)); d.ellipse((90, 120, 220, 262), fill=(70, 68, 66)); d.rectangle((200, 170, 290, 262), fill=(160, 158, 150))
for cx0, y0 in ((316, 96), (16, 280), (182, 280), (348, 280)):
    for y in range(y0, 500, 9):
        x = cx0
        while x < cx0 + 146:
            w = int(rng.integers(6, 26)); d.rectangle((x, y, min(x + w, cx0 + 148), y + 4), fill=(92, 90, 86)); x += w + 4
a = np.asarray(im.resize((256, 256), Image.LANCZOS), np.float32) / 255
put('news', a * (0.78 + 0.3 * noise(256, 256, 70, 4)[..., None]) * [1, 0.97, 0.88], creases(256, 256, 70, 20, 90, 3) + 2 * noise(256, 256, 60, 2))

# what lies between it all: wet leaves, peelings, ash, scraps of film and paper, close together
base = noise(256, 512, 40, 5)
c = np.array([0.20, 0.155, 0.115]) * (0.5 + 1.0 * base[..., None]); h = 6 * base
im = Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im)
hm = Image.new('F', (512, 256), 0); dh = ImageDraw.Draw(hm)
PAL = [((92, 74, 44), 22), ((60, 48, 34), 24), ((104, 96, 50), 10), ((70, 82, 40), 10), ((160, 152, 138), 7), ((28, 28, 30), 12), ((44, 70, 112), 3), ((128, 44, 36), 3), ((170, 140, 70), 5), ((190, 190, 186), 4)]
pw = np.array([p[1] for p in PAL], float); pw /= pw.sum()
for k in range(1500):
    cx, cy, a, L, W = rng.uniform(0, 512), rng.uniform(0, 256), rng.uniform(0, 2 * np.pi), rng.uniform(3, 15), rng.uniform(1.2, 6)
    q = [(cx + np.cos(a) * u * L - np.sin(a) * v * W, cy + np.sin(a) * u * L + np.cos(a) * v * W) for u, v in ((-1, 0), (-0.4, -0.9), (0.5, -0.8), (1, 0.1), (0.4, 1), (-0.5, 0.8))]
    p = np.array(PAL[rng.choice(len(PAL), p=pw)][0]) * rng.uniform(0.6, 1.2)
    d.polygon(q, fill=tuple(int(min(255, x)) for x in p)); dh.polygon(q, fill=float(1 + 5 * k / 1500 + rng.uniform(0, 1.5)))
hh = np.asarray(hm); sh = np.clip(gaussian_filter(hh, 3) - hh, 0, 4) / 4
put('mulch', np.asarray(im, np.float32) / 255 * (1 - 0.6 * sh[..., None]), gaussian_filter(hh, 0.6) + h)

# a water sachet: the clear film greyed, its blue print
im = Image.new('RGB', (512, 256), (188, 200, 208)); d = ImageDraw.Draw(im)
d.rectangle((0, 0, 512, 18), fill=(150, 164, 176)); d.rectangle((0, 238, 512, 256), fill=(150, 164, 176))
d.rounded_rectangle((26, 40, 486, 216), 26, outline=(28, 78, 160), width=9)
d.text((256, 92), 'DRINKING', font=font(50), fill=(28, 78, 160), anchor='mm'); d.text((256, 146), 'WATER', font=font(58), fill=(28, 78, 160), anchor='mm')
d.text((256, 192), '500 ml', font=font(28), fill=(170, 40, 44), anchor='mm')
a = np.asarray(im.resize((256, 128), Image.LANCZOS), np.float32) / 255
h = creases(128, 256, 90, 12, 60, 3) + 2 * noise(128, 256, 40, 2)
a = a * 0.86 + a.mean(2, keepdims=True) * 0.06      # (the ink faded)
put('sachet', a * [0.98, 0.95, 0.90] * (0.66 + 0.36 * noise(128, 256, 30, 4)[..., None]), h)

# a can's wrap: red, white wave; the bottom quarter bare metal
Y, X = np.mgrid[0:128, 0:256]
c = np.ones((128, 256, 3)) * [0.66, 0.07, 0.08]
wave = 56 + 14 * np.sin(X * 2 * np.pi / 128)
c[(Y > wave) & (Y < wave + 15)] = [0.86, 0.85, 0.83]; c[(Y < 10) | (Y > 118)] = [0.62, 0.62, 0.62]
put('can', c * (0.75 + 0.35 * noise(128, 256, 40, 4)[..., None]), creases(128, 256, 26, 20, 70, 5))

# foam takeaway: beads, a food stain
st = np.clip(noise(128, 256, 60, 4) * 4 - 2.2, 0, 1)[..., None]
bead = noise(128, 256, 4, 1)
put('foam', (np.array([0.88, 0.87, 0.83]) * (0.92 + 0.1 * bead[..., None])) * (1 - st) + np.array([0.62, 0.32, 0.10]) * st, 1.4 * bead + creases(128, 256, 8, 20, 60, 2))

# banana and plantain peel: yellow going brown and black
n1, n2 = noise(128, 256, 50, 5), noise(128, 256, 8, 3)
k = np.clip(n1 * 2.6 - 0.85, 0, 1)[..., None]
c = np.array([0.72, 0.56, 0.14]) * (1 - k) + np.array([0.17, 0.11, 0.06]) * k
put('peel', c * (0.8 + 0.4 * n2[..., None]), 2 * n2 + creases(128, 256, 24, 30, 110, 2))

# coconut husk: fibres along v, green going brown
fib = gaussian_filter(rng.random((256, 256)), (14, 0.7)); fib = (fib - fib.min()) / np.ptp(fib)
k = np.clip(noise(256, 256, 90, 3) * 2.4 - 0.7, 0, 1)[..., None]
c = (np.array([0.40, 0.42, 0.20]) * (1 - k) + np.array([0.42, 0.28, 0.16]) * k) * (0.55 + 0.75 * fib[..., None])
put('husk', c, 5 * fib)

# a worn tyre: tread blocks across the middle of v, smooth walls
Y, X = np.mgrid[0:256, 0:256]
tread = (Y > 70) & (Y < 186)
groove = ((X + np.abs(Y - 128) // 2) % 32 < 6) | (np.abs(Y - 108) < 4) | (np.abs(Y - 148) < 4)
h = np.where(tread & groove, -5.0, 0.0)
c = grey(np.where(tread & groove, 0.07, 0.155) * (0.75 + 0.5 * noise(256, 256, 40, 4)))
put('rubber', c * [1.08, 1.0, 0.9], gaussian_filter(h, 0.8))

# snack wrappers and biscuit packs, invented: foil-bright, each its own colours
for k, (bg, band, word) in enumerate((((196, 34, 36), (240, 196, 40), 'KRIZP'), ((236, 178, 28), (30, 110, 60), 'PLANTO'), ((24, 92, 168), (236, 236, 232), 'MILKY'), ((54, 138, 58), (246, 218, 70), 'GINGO'))):
    im = Image.new('RGB', (256, 512), bg); d = ImageDraw.Draw(im)
    d.polygon([(0, 190), (256, 120), (256, 300), (0, 370)], fill=band)
    tx = Image.new('L', (256, 90), 0); ImageDraw.Draw(tx).text((128, 45), word, font=font(52), fill=255, anchor='mm')
    tx = tx.rotate(15, expand=True); im.paste(Image.new('RGB', tx.size, bg), (128 - tx.width // 2, 245 - tx.height // 2), tx)
    for y in (0, 486): d.rectangle((0, y, 256, y + 26), fill=(176, 176, 178))
    a = np.asarray(im.resize((128, 256), Image.LANCZOS), np.float32) / 255
    h = creases(256, 128, 80, 14, 60, 3)
    put(f'wrap{k}', a * (0.74 + 0.36 * noise(256, 128, 40, 4)[..., None]), h)

Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(OUT / 'refuse_albedo.webp', quality=88, method=6)
# the relief, each tile by itself (no edge where two meet)
N = np.zeros((S, S, 3), np.float32); N[..., 2] = 1
for x, y, w, hh in TILES.values():
    g = gaussian_filter(hgt[y:y + hh, x:x + w], 0.7)
    gy, gx = np.gradient(g)
    n = np.dstack([-gx, -gy, np.ones_like(g)]) ; n /= np.linalg.norm(n, axis=2, keepdims=True)
    N[y:y + hh, x:x + w] = n
half = N.reshape(S // 2, 2, S // 2, 2, 3).mean((1, 3)); half /= np.linalg.norm(half, axis=2, keepdims=True)
Image.fromarray(np.round((half * 0.5 + 0.5) * 255).astype(np.uint8)).save(OUT / 'refuse_normal.webp', quality=92, method=6)
for f in ('refuse_albedo.webp', 'refuse_normal.webp'): print(f'{f}: {(OUT / f).stat().st_size // 1024} KB')
