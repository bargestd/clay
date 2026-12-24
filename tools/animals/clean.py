"""The photographs the dogs of 876367 were made from, cleaned: what stood behind the dog (grass, a wall, white) is taken
out past the dog's own outline and the coat carried over it, so none of it shows where the mesh runs past the outline.
  uv run --no-project --with pillow --with numpy --with scipy python -I tools/animals/clean.py <work dir> [preview.png]
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
W = Path(sys.argv[1])
def behind(name, c):   # the colours of what stood behind each dog
    r, g, b = c[..., 0], c[..., 1], c[..., 2]; hi, lo = c.max(-1), c.min(-1); sat = (hi - lo) / (hi + 1e-6)
    grass = (g > r * 1.02) & (g > b * 1.12) & (hi > 55)
    if name == 'dog_shepherd': return lo > 196
    if name == 'dog_rottweiler': return ((g > r * 0.95) & (g > b * 1.2) & (hi > 50)) | ((lo > 105) & (sat < 0.25))
    if name == 'dog_boxer': return grass
    return (g >= r * 0.99) & (hi < 125)
def footprint(name, w, h):   # where the mesh reads the picture
    z = np.load(W / f'{name}.npz'); im = Image.new('L', (w, h)); d = ImageDraw.Draw(im); uv = z['uv'] * [w, -h] + [0, h]
    for t in z['tri']: d.polygon([tuple(uv[k]) for k in t], fill=1)
    return np.asarray(im) > 0
out = []
for name in ('dog_shepherd', 'dog_rottweiler', 'dog_labrador', 'dog_boxer'):
    f = W / f'{name}_0_color.png'; im = Image.open(f).convert('RGB'); c = np.asarray(im).astype('f4')
    foot = nd.binary_fill_holes(nd.binary_closing(footprint(name, *im.size), iterations=2))
    bad = nd.binary_opening(behind(name, nd.gaussian_filter(c, (0.8, 0.8, 0))) & foot, iterations=1); lab, n = nd.label(bad)
    edge = foot & ~nd.binary_erosion(foot, iterations=8)   # only what comes in from the outline: a tooth or a shine inside stays
    keep = np.unique(lab[edge & bad]); bad = np.isin(lab, keep[keep > 0]) & (nd.distance_transform_edt(foot) < 16)
    core = nd.binary_erosion(foot, iterations=3) & ~nd.binary_dilation(bad, iterations=3)
    d, ix = nd.distance_transform_edt(~core, return_indices=True)
    fill = c[ix[0], ix[1]]; soft = nd.gaussian_filter(fill, (3, 3, 0)); k = np.clip(d / 4, 0, 1)[..., None]
    res = np.where(core[..., None], c, fill * (1 - k) + soft * k)
    Image.fromarray(res.clip(0, 255).astype('u1')).save(W / f'{name}_0_clean.png'); out.append((im, Image.fromarray((res * np.where(core, 1, .75)[..., None]).clip(0, 255).astype('u1'))))
if len(sys.argv) > 2:
    s = Image.new('RGB', (2400, 1200))
    for i, (a, b) in enumerate(out): s.paste(a.resize((600, 600)), (600 * i, 0)); s.paste(b.resize((600, 600)), (600 * i, 600))
    s.save(sys.argv[2])
