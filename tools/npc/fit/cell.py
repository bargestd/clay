"""one face's cell of the two sheets as pictures (colour in sRGB for the reference skin; the form sheet's direction)"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
from PIL import Image
from people import faces, preview
ROOT = Path(__file__).resolve().parents[3]
HERE = ROOT / 'docs/screens/citylife/ref-fit'
CACHE = ROOT / 'pipeline/cache/npc'
cell = int(sys.argv[1])
colour, form, info = faces.sheet(CACHE, only=[cell])
px = info['px']
r, c = (cell // info['cols']) * px, (cell % info['cols']) * px
a = colour[r:r + px, c:c + px]
f = form[r:r + px, c:c + px]
out = Image.new('RGB', (px * 3 * 2, px * 2))
tiles = [preview.to_srgb(a[..., :3] * 1.6), np.repeat(a[..., 3:4], 3, 2), f[..., :3] * 0.5 + 0.5]
for i, t in enumerate(tiles):
    out.paste(Image.fromarray(np.round(np.clip(t, 0, 1) * 255).astype(np.uint8)).resize((px * 2, px * 2), Image.LANCZOS), (px * 2 * i, 0))
out.save(HERE / f'cell_{cell}.png')
