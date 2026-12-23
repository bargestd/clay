"""A shot (goods.py, atlas.py) as a picture to look at: its colour with its shade and a front light.
  uv run --no-project --with numpy --with pillow python tools/trade/shops/seen.py out.png name [name...]"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
S = Path(__file__).resolve().parents[3] / 'pipeline/cache/trade/shops/src/shots'
ims = []
for n in sys.argv[2:]:
    z = {k: v.astype(np.float32) for k, v in np.load(S / f'{n}.npz').items()}
    cov = np.clip(z['pos'][..., 1:2], 0, 1)
    nr = z['nrm'] / np.maximum(cov, 1e-3) * 2 - 1
    l = np.array([-.35, -.8, .5]); l /= np.linalg.norm(l)
    d = np.clip((nr * l).sum(-1, keepdims=True), 0, 1) * .75 + .3
    ao = (z['mat'][..., 2:3] / np.maximum(cov, 1e-3)) ** 1.3
    c = z['alb'] * d * ao + (1 - cov) * .25
    ims.append(np.clip(np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055), 0, 1))
    if '-d' in sys.argv[1]:
        ims.append(np.repeat(np.clip(1 - z['pos'][..., :1] / .3, 0, 1), 3, 2))
h = max(i.shape[0] for i in ims)
Image.fromarray((np.concatenate([np.pad(i, ((0, h - i.shape[0]), (0, 8), (0, 0))) for i in ims], 1) * 255).astype(np.uint8)).save(sys.argv[1])
