"""What is printed on the city's bins and skips (Kobina, 15 Dec 2026: "we have a city logo now. let's use it where
necessary and we have a name for the City's Waste management. Call ZoomRat"): the ZoomRat wordmark
(tools/brand/zoomrat.py) and the Chale City logo in its white version for printing (public/brand), side by side in one
coverage picture the bins' shader prints in white on the paint (src/render/wasteBins.ts):

  public/textures/bins_print.bin   512 x 256 bytes, one channel (the ink's coverage), rows from the top; the GPU makes
                                   its mipmaps. ZoomRat in the top band, the logo below it; each mark's rectangle in the
                                   picture (u0, v0 top, u1, v1 bottom, 0..1) is printed here and written in the shader

  uv run --no-project --with pillow --with numpy python tools/houses/binprint.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
BRAND = ROOT / 'public/brand'
OUT = ROOT / 'public/textures/bins_print.bin'
W, H = 512, 256
# (each mark's band in the picture, with 8 px round it so the smaller mipmaps do not bleed one into the other)
BANDS = {'zoomrat': (8, 8, 504, 96), 'chale': (8, 112, 504, 248)}

pic = np.zeros((H, W), np.float32)
for name, f in (('zoomrat', 'zoomrat-white.png'), ('chale', 'chale-city-white.png')):
    a = Image.open(BRAND / f).getchannel('A')
    a = a.crop(a.getbbox())
    x0, y0, x1, y1 = BANDS[name]
    s = min((x1 - x0) / a.width, (y1 - y0) / a.height)
    w, h = max(1, round(a.width * s)), max(1, round(a.height * s))
    ox, oy = x0 + ((x1 - x0) - w) // 2, y0 + ((y1 - y0) - h) // 2
    pic[oy:oy + h, ox:ox + w] = np.asarray(a.resize((w, h), Image.LANCZOS), np.float32)
    print(f'{name}: vec4({ox / W:.4f}, {oy / H:.4f}, {(ox + w) / W:.4f}, {(oy + h) / H:.4f})  aspect {w / h:.3f}')
OUT.write_bytes(np.clip(pic, 0, 255).astype(np.uint8).tobytes())
Image.fromarray(np.clip(pic, 0, 255).astype(np.uint8)).save(ROOT / 'pipeline/cache/bins/print.png')
print(f'{OUT.name}: {OUT.stat().st_size // 1024} KB')
