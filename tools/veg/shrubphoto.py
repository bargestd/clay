"""The leaves of Kobina's banana, fern and bird of paradise models (30 Dec 2026) laid into the shrubs' atlas in place of the painted ones: each leaf taken out of its photograph along its own
midrib, so the rib runs up the middle of its tile; a long one over two layers, its lower half and its upper, 512 px from foot to tip. As the palms' fronds are (tools/veg/kits).

  uv run --offline --no-project --with numpy --with scipy --with pillow python tools/veg/shrubphoto.py [--sheet=out.jpg]

From pipeline/cache/veg/photo (the models' own pictures, and the painted atlas as tools/veg/shrubtex.mjs leaves it: painted_col.webp, painted_nrm.webp, painted.json).
Out: public/veg/shrub_col.webp, shrub_nrm.webp, tools/veg/shrubtex.json (the layers, and `photo`: a leaf's length over its width, how wide it is from foot to tip)."""
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[2]; IN = ROOT / 'pipeline/cache/veg/photo'; S = 256; LAP = .03
GONE = {'plantain', 'plantain-dry', 'banana-bunch', 'fern'}
# name: picture, its alpha, the midrib from the foot to the tip (px), how far each side of it (px), layers, brighter by, gloss
LEAVES = {'ban-a': ('bananas.png', None, [(125, 1012), (122, 715), (116, 494)], 113, 2, 1.0, .5), 'ban-b': ('bananas.png', None, [(678, 528), (681, 298), (681, 11)], 98, 2, 1.0, .5),
          'ban-c': ('plantation.png', 'plantation_a.png', [(2724, 3390), (2724, 2900), (2712, 2464)], 205, 2, .72, .5), 'ban-torn': ('bananas.png', None, [(405, 456), (399, 238), (399, 16)], 125, 2, 1.0, .45),
          'ban-old': ('bananas.png', None, [(82, 424), (119, 230), (98, 12)], 118, 2, 1.0, .3), 'ban-dead': ('bananas.png', None, [(924, 504), (924, 298), (930, 12)], 88, 2, .6, .05),
          'bird': ('bird.png', None, [(127, 116), (129, 300), (131, 509)], 106, 2, 1.0, .55), 'frond': ('frond.png', None, [(128, 40), (128, 520), (128, 1006)], 110, 2, 1.4, .1), 'sword': ('sword.png', None, [(18, 130), (256, 130), (505, 138)], 100, 1, .8, .1)}


def wide(c, a, steps=12):
    """what lies past an outline takes the colour beside it, so no rim of the ground behind shows when it is made small"""
    i = nd.distance_transform_edt(a < .6, return_distances=False, return_indices=True)
    return c[i[0], i[1]]


def leaf(name, pic, alpha, mid, hw, n, up, gloss):
    im = np.asarray(Image.open(IN / pic).convert('RGBA'), float) / 255; c, a = im[..., :3], im[..., 3]
    if alpha: a = np.asarray(Image.open(IN / alpha).convert('L').resize(im.shape[1::-1]), float) / 255
    if pic == 'bananas.png':          # (it has no alpha: black ground, and a line of light and dark dots round each leaf, cut off with it)
        dark = c.max(-1) < .07; l, k = nd.label(dark); big = nd.sum(dark, l, np.arange(k + 1)) > 5; a = (~nd.binary_dilation(big[l] & dark, iterations=4 if name == 'ban-b' else 3)).astype(float); a = nd.gaussian_filter(a, .6)
    lab, _ = nd.label(a > .35); m = mid[1]; near = lab[max(0, m[1] - 3):m[1] + 4, max(0, m[0] - 3):m[0] + 4]; k = np.bincount(near[near > 0]).argmax(); on = nd.binary_dilation(lab == k, iterations=2); a = a * on; c = wide(c, a)
    H, O = S * n, 3; t = (np.arange(H * O) + .5) / (H * O); u = ((np.arange(S * O) + .5) / (S * O) - .5) * 2 * hw; P = np.array(mid, float); L = np.hypot(*np.diff(P, axis=0).T); s = L[0] / L.sum()
    q = lambda t: (P[0] * ((t - s) * (t - 1) / s)[:, None] + P[1] * (t * (t - 1) / (s * (s - 1)))[:, None] + P[2] * (t * (t - s) / (1 - s))[:, None])
    p = q(t); d = q(t + 1e-3) - p; d /= np.hypot(*d.T)[:, None]; side = np.c_[-d[:, 1], d[:, 0]]
    x, y = p[:, None, 0] + side[:, None, 0] * u, p[:, None, 1] + side[:, None, 1] * u; g = lambda f: nd.map_coordinates(f, [y, x], order=1, mode='constant')
    A = g(a); C = np.stack([nd.map_coordinates(c[..., k], [y, x], order=1, mode='nearest') for k in range(3)], -1); box = lambda f: f.reshape(H, O, S, O, -1).mean((1, 3)); C, A = np.clip(box(C) * up, 0, 1), box(A)[..., 0] * (.76 if name in ('frond', 'sword') else 1);          # (a frond is mostly gaps: they must not close far off)
    C = wide(C, A)
    r = np.abs((np.arange(S) + .5) / S * 2 - 1); w = np.array([max([r[A[j] > .4].max(initial=0) for j in range(int(i * (H - 1) / 16) - H // 40, int(i * (H - 1) / 16) + H // 40 + 1) if 0 <= j < H]) for i in range(17)])
    return C, A, float(L.sum() / (2 * hw)), [round(float(v), 3) for v in w]


def relief(C, A, k=1.6):
    """the ribs a light at a slant picks out: from what is lighter and darker than about it"""
    h = C @ [.3, .6, .1]; h = nd.gaussian_filter(h, .8) - nd.gaussian_filter(h, 7); gy, gx = np.gradient(h); w = nd.gaussian_filter((A > .6).astype(float), 1.5) > .97
    return np.clip(-gx * k * 8 * w, -.75, .75), np.clip(-gy * k * 8 * w, -.75, .75)          # (x to the right, y up the tile, which is written head first)


meta = json.loads((IN / 'painted.json').read_text()); names = meta['layers']; old = np.asarray(Image.open(IN / 'painted_col.webp').convert('RGBA')).reshape(-1, S, S, 4); oldn = np.asarray(Image.open(IN / 'painted_nrm.webp').convert('RGBA')); N = oldn.shape[1]; oldn = oldn.reshape(-1, N, N, 4)
keep = [i for i, n in enumerate(names) if n not in GONE]; col, nrm, out, photo = [old[i] for i in keep], [oldn[i] for i in keep], [names[i] for i in keep], {}


def put(name, C, A, gloss):
    x, y = relief(C, A); o = np.dstack([C, A]); m = np.dstack([x * .5 + .5, y * .5 + .5, np.full(A.shape, gloss), np.ones(A.shape)])
    # (both are kept foot down: the picture's last row is the foot)
    col.append((o[::-1] * 255 + .5).astype('u1')); nrm.append((m[::-1].reshape(N, S // N, N, S // N, 4).mean((1, 3)) * 255 + .5).astype('u1')); out.append(name)


for name, (pic, al, mid, hw, n, up, gl) in LEAVES.items():
    C, A, long, prof = leaf(name, pic, al, mid, hw, n, up, gl); photo[name] = {'long': round(long, 3), 'prof': prof, 'halves': n == 2, 'lap': LAP}
    if n == 1: put(name, C, A, gl); continue
    H = 2 * S
    for half, t0 in (('lo', 0.), ('hi', .5 - LAP / 2)):          # (each half runs a little way into the other)
        t = t0 + (np.arange(S) + .5) / S * (.5 + LAP / 2); j = t * H - .5; f = lambda q: np.stack([nd.map_coordinates(q[..., k], [np.repeat(j[:, None], S, 1), np.tile(np.arange(S), (S, 1))], order=1, mode='nearest') for k in range(q.shape[-1])], -1); put(f'{name}-{half}', f(C), f(A[..., None])[..., 0], gl)
# the bunch, head up
im = Image.open(IN / 'bunch.png').convert('RGBA'); a = np.asarray(im, float) / 255; ys, xs = np.nonzero(a[..., 3] > .3); cx = xs[ys > ys.max() - 60].mean(); hw = max(cx - xs.min(), xs.max() - cx) + 4; hh = ys.max() - ys.min() + 8; q = np.asarray(im.crop((int(cx - hw), ys.min() - 4, int(cx + hw), ys.max() + 4)).resize((S, S), Image.LANCZOS), float) / 255
put('ban-bunch', wide(q[::-1, :, :3], q[::-1, :, 3]), q[::-1, :, 3], .45); photo['ban-bunch'] = {'long': round(float(hh / (2 * hw)), 3)}
# a stem's skin, wrapped once round: its two sides eased into one another
a = np.asarray(Image.open(IN / 'stems.png').convert('RGB'), float)[2170:4060, 1610:2310] / 255; w = 90; f = np.linspace(0, 1, w)[None, :, None]; b = a[:, w:].copy(); b[:, -w:] = b[:, -w:] * (1 - f) + a[:, :w] * f
q = np.asarray(Image.fromarray((b * 255).astype('u1')).resize((S, S), Image.LANCZOS), float) / 255; put('ban-stem', q[::-1], np.ones((S, S)), .25)
assert len(out) < 64, len(out)
col, nrm = np.concatenate(col), np.concatenate(nrm); Image.fromarray(col, 'RGBA').save(ROOT / 'public/veg/shrub_col.webp', quality=90, alpha_quality=95, method=6, exact=True); Image.fromarray(nrm, 'RGBA').save(ROOT / 'public/veg/shrub_nrm.webp', quality=90, alpha_quality=100, method=6, exact=True)
(ROOT / 'tools/veg/shrubtex.json').write_text(json.dumps({'size': S, 'layers': out, 'photo': photo}, indent=1) + '\n'); print(len(out), 'layers', {k: v['long'] for k, v in photo.items()}, [(ROOT / f'public/veg/shrub_{k}.webp').stat().st_size // 1024 for k in ('col', 'nrm')], 'kB')
for q in sys.argv[1:]:
    if q.startswith('--sheet='):
        def lay(x): x = x[len(keep):]; b = np.zeros((len(x), S, S, 3)); b[:] = (.6, .3, .6); x = np.stack([np.asarray(Image.fromarray(i).resize((S, S)), float) / 255 for i in x]); return x[..., :3] * x[..., 3:] + b * (1 - x[..., 3:])
        A_, B_ = lay(col.reshape(-1, S, S, 4)), lay(nrm.reshape(-1, N, N, 4)); Image.fromarray((np.concatenate([np.concatenate(list(A_[:10]), 1), np.concatenate(list(A_[10:]) + [np.zeros((S, S, 3))] * (20 - len(A_)), 1), np.concatenate(list(B_[:10]), 1)]) * 255).astype('u1')).save(q[8:], quality=90)
