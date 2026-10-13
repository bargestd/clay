"""every face on its head, front and three-quarter: a contact sheet"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
from PIL import Image
from people import tube, preview, look, head, faces, hair, build, rig
ROOT = Path(__file__).resolve().parents[3]
HERE = ROOT / 'docs/screens/citylife/ref-fit'
CACHE = ROOT / 'pipeline/cache/npc'
sheet = faces.sheet(CACHE)
SK = [(0.235, 0.080, 0.038), (0.150, 0.051, 0.024), (0.200, 0.068, 0.031), (0.100, 0.034, 0.016), (0.310, 0.118, 0.060)]
tiles = []
heads = {}
for cell in range(20):
    female = 8 <= cell < 16 or cell >= 18
    child = cell >= 16
    key = (female, child)
    if key not in heads:
        heads[key] = head.head_tube(female, child).mesh(0)
    m = heads[key]
    crop = ('sleek' if female else ['fade', 'low', 'waves', 'shaved'][cell % 4]) if not child else ('sleek' if female else 'low')
    for yaw in (0, 35):
        g = preview.raster(m, preview.view(yaw, 0), (0, 1.615, 0), 0.30, (500, 600))
        a, r = look.albedo(g, {'skin': SK[cell % 5], 'face': cell, 'crop': crop}, sheet)
        img = preview.to_srgb(preview.light(g, a, r, bg=(0.35, 0.55, 0.85), sun=(-0.3, 0.55, 0.78)))
        tiles.append(Image.fromarray(np.round(img * 255).astype(np.uint8)).resize((250, 300), Image.LANCZOS))
for name, a, b in (('men', 0, 16), ('women', 16, 32), ('children', 32, 40)):
    t = tiles[a:b]
    out = Image.new('RGB', (250 * 8, 300 * (len(t) // 8 or 1)))
    for i, im in enumerate(t):
        out.paste(im, (250 * (i % 8), 300 * (i // 8)))
    out.save(HERE / f'all_{name}.png')
