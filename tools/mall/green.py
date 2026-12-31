"""The food court's hedges: three sprays taken as they are from the trees' own pictures (public/veg/eden_twigs_col.webp, photographs) into one small sheet,
public/mall/green.webp: 3 cells of 256 px. The mall is made without the whole 4096 px sheet. (Its trees are Eden Tree's: trees.mjs.)
  uv run --offline --no-project --with pillow --with numpy --with scipy python tools/mall/green.py"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
CELLS = [[(10, 6), (10, 7), (11, 7)]]
src = np.asarray(Image.open(ROOT / 'public/veg/eden_twigs_col.webp').convert('RGBA'))
out = np.zeros((256, 768, 4), np.uint8)
for r, row in enumerate(CELLS):
    for c, (x, y) in enumerate(row):
        a = src[y * 256:y * 256 + 256, x * 256:x * 256 + 256]
        # (what is there of it, to the cell's edges)
        ys, xs = np.nonzero(a[..., 3] > 60); cut = Image.fromarray(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]).resize((248, 248), Image.LANCZOS)
        a = np.zeros((256, 256, 4), np.uint8); a[4:252, 4:252] = np.asarray(cut)
        # (a leaf's colour runs on where there is none, so its edge does not go dark further off)
        near = ndimage.distance_transform_edt(a[..., 3] < 160, return_distances=False, return_indices=True)
        out[r * 256:r * 256 + 256, c * 256:c * 256 + 256] = np.dstack([a[..., :3][tuple(near)], a[..., 3]])
(ROOT / 'public/mall').mkdir(exist_ok=True)
Image.fromarray(out).save(ROOT / 'public/mall/green.webp', quality=92, alpha_quality=100, exact=True, method=6)
rgb = out[..., :3][out[..., 3] > 160]; print('mean', rgb.mean(0), (ROOT / 'public/mall/green.webp').stat().st_size)
