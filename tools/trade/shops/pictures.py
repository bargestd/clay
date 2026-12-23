"""The shots (goods.py, atlas.py) made into the game's textures (19 Dec 2026).

  uv run --no-project --with numpy --with pillow python tools/trade/shops/pictures.py room      -> pipeline/cache/trade/shops/room/shops_{c,n}.ktx2
        c: colour, its own shade and roundness laid in, with the height in alpha (255 the shelf's front, 0 its back wall 0.30 m in; nothing there: 0)
        n: the normal's x and y, the roughness
  ... pictures.py layers    -> pipeline/cache/trade/shops/layer{0,1,2}_{albedo,normal,orm}.png (the pieces' format)
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
D = ROOT / 'pipeline/cache/trade/shops'
S, ROOM = D / 'src/shots', D / 'room'
BASISU = ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu'
LAYERS = ['provisions0', 'provisions1', 'phones', 'cosmetics', 'clothes0', 'clothes1', 'shoes', 'fabric', 'strips', 'hang']
DEPTH = 0.30


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)


def half(a, k=2):
    h, w = a.shape[0] // k, a.shape[1] // k
    return a[:h * k, :w * k].reshape(h, k, w, k, -1).mean((1, 3))


def load(name):
    z = {k: v.astype(np.float32) for k, v in np.load(S / f'{name}.npz').items()}
    if (S / f'{name}-real.npz').exists():          # (the game's own bottles in the cells that have some: real.py)
        r = np.load(S / f'{name}-real.npz')
        for k in z:
            z[k][r['mask']] = r[k]
    cov = np.clip(z['pos'][..., 1:2], 0, 1)
    return z, cov


def spread(c, cov, n=24):
    """colours carried out past the edge of what is there, so a cut-out's rim does not darken"""
    c, m = c.copy(), cov[..., 0] > .5
    c[~m] = 0
    for _ in range(n):
        s, w = np.zeros_like(c), np.zeros(m.shape + (1,), np.float32)
        for a, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
            s += np.roll(c * m[..., None], d, a)
            w += np.roll(m, d, a)[..., None]
        new = (~m) & (w[..., 0] > 0)
        c[new] = (s / np.maximum(w, 1))[new]
        m = m | new
    return c


def parts(name, far=24):
    """(linear colour, normal, rough, metal, shade, height, cover), all at the shot's size, full colours past the edges"""
    z, cov = load(name)
    q = np.maximum(cov, 1e-3)
    n = z['nrm'] / q * 2 - 1
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
    n = np.where(n[..., 1:2] > 0, n * [1, -1, 1], n)                  # (a back face seen: turned to us)
    n = np.where(cov > .5, np.stack([n[..., 0], n[..., 2], -n[..., 1]], -1), [0, 0, 1])           # x right, y up, z to us
    m = np.where(cov > .5, z['mat'] / q, [.6, 0, 1])
    return spread(z['alb'] / q, cov, far), n, m[..., :1], m[..., 1:2], np.clip(m[..., 2:3], 0, 1), np.where(cov > .5, 1 - z['pos'][..., :1] / q / DEPTH, 0), cov


def room():
    ROOM.mkdir(parents=True, exist_ok=True)
    cs, ns = [], []
    for k, name in enumerate(LAYERS):
        c, n, r, m, ao, h, cov = parts(name)
        shade = (ao ** 1.15) * (.66 + .34 * np.clip(n[..., 2:], 0, 1))
        c = half(np.where(m > .5, np.maximum(c, .42), c) * shade)
        h = np.clip(half(h * cov), 0, 1)
        if name in ('strips', 'hang'):
            h = np.where(half(cov) > .5, np.maximum(h, .12), 0)                     # (a hard edge; 0 is nothing there)
        n = half(n)
        rgba = np.concatenate([srgb(c), h], -1)
        nrm = np.concatenate([n[..., :2] * .5 + .5, half(r)], -1)
        for a, out, t in ((rgba, cs, 'c'), (nrm, ns, 'n')):
            p = ROOM / f'{t}{k}.png'
            Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(p)
            out.append(str(p))
    for t, fs in (('c', cs), ('n', ns)):
        enc = ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '2.0' if t == 'c' else '3.0', '-ktx2_zstandard_level', '18', '-srgb' if t == 'c' else '-linear']
        out = ROOM / f'shops_{t}.ktx2'
        subprocess.run(['python3', str(ROOT / 'tools/trade/slot.py'), str(BASISU), '-ktx2', *enc, '-mipmap', '-tex_array', *fs, '-output_file', str(out)], check=True, stdout=subprocess.DEVNULL)
        print(out.name, out.stat().st_size // 1024, 'KB')
    # each kind's mean colour, for shopStock.ts (the far look)
    for name, f in zip(LAYERS, cs):
        a = np.asarray(Image.open(f)).astype(np.float32) / 255
        print(f'{name:12}', np.round((a[..., :3] ** 2.2).mean((0, 1)), 3), 'height', a[..., 3].mean().round(2))


def shaded(c, n, ao):
    """part of the shape's own shade laid into its colour: folds, soles and seams still read where the normal has run out"""
    return c * (ao ** .9) * (.6 + .4 * np.clip(n[..., 2:], 0, 1))


def place(L, name, box, at, size, unpaint=None):
    """part of a shot (x0, y0, x1, y1 px) resized into a layer, its edges carried into the gutter"""
    c, n, r, m, ao, h, cov = parts(name)
    c = shaded(c, n, ao)
    x0, y0, x1, y1 = box
    full = np.concatenate([c, n, ao, r, m, h, cov], -1)[y0:y1, x0:x1]
    w, hh = size
    im = np.stack([np.asarray(Image.fromarray(full[..., k].astype(np.float32)).resize((w, hh), Image.BOX if full.shape[1] % w == 0 else Image.LANCZOS)) for k in range(full.shape[-1])], -1)
    g = 8
    im = np.pad(im, ((g, g), (g, g), (0, 0)), 'edge')
    L[at[1] - g:at[1] + hh + g, at[0] - g:at[0] + w + g, :11] = im


def write(L, k, paint=None):
    c = srgb(L[..., :3])
    Image.fromarray((np.concatenate([c, (L[..., 11:12] if paint is None else paint)], -1) * 255 + .5).clip(0, 255).astype(np.uint8)).save(D / f'layer{k}_albedo.png')
    q = half(L)
    n = q[..., 3:6] / np.maximum(np.linalg.norm(q[..., 3:6], axis=-1, keepdims=True), 1e-6)
    Image.fromarray((np.concatenate([n[..., :2] * .5 + .5, q[..., 9:10]], -1) * 255 + .5).clip(0, 255).astype(np.uint8)).save(D / f'layer{k}_normal.png')
    Image.fromarray((np.concatenate([q[..., 6:7], q[..., 7:8], q[..., 8:9]], -1) * 255 + .5).clip(0, 255).astype(np.uint8)).save(D / f'layer{k}_orm.png')


def blank():
    L = np.zeros((1024, 1024, 12), np.float32)
    L[..., :3], L[..., 5], L[..., 6], L[..., 7] = .2, 1, 1, .7
    return L


def layers():
    L = blank()
    for k in (0, 1):
        place(L, f'provisions{k}', (0, 0, 1024, 2048), (8 + 512 * k, 8), (496, 1008))
    L[..., 11] = 0
    write(L, 0)
    L = blank()
    for k, name in enumerate(('phones', 'cosmetics', 'fabric', 'shoes')):
        y = {'phones': 0, 'cosmetics': 512, 'fabric': 0, 'shoes': 0}[name]
        rows = {'fabric': 7, 'shoes': 11}.get(name)
        if rows:                                    # (whole rows: 3 of 7, 5 of 11)
            hh = round(2048 * {7: 3, 11: 5}[rows] / rows)
        else:
            hh = 1024
        place(L, name, (0, y, 1024, y + hh), (8 + 512 * (k % 2), 8 + 512 * (k // 2)), (496, 496))
    L[..., 11] = 0
    write(L, 1)
    if (S / 'atlas.npz').exists():
        c, n, r, m, ao, h, cov = parts('atlas', 70)          # (the middle meshes cut straight over a neck and between the legs)
        c = shaded(c, n, ao)
        L = blank()
        L[..., :11] = half(np.concatenate([c, n, ao, r, m, h, cov], -1), c.shape[0] // 1024)
        for name, at, size in (('heap', (632, 608), (376, 249)), ('bale', (632, 881), (270, 135))):
            h = np.load(S / f'{name}.npz')['alb'].shape
            place(L, name, (0, 0, h[1], h[0]), at, size)
        L[..., 11] = 0
        write(L, 2)


if __name__ == '__main__':
    for a in sys.argv[1:] or ['room', 'layers']:
        globals()[a]()
