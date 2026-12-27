"""The road signs' wear (src/render/signs/material.ts), from CC0 scans, into public/textures/sign_wear.ktx2: 512 px, two layers.

  0  grime     R grime run down by rain (ambientCG SurfaceImperfections003, vertical), G thin runs (Leaking012A), B scuffs
               and knocks (SurfaceImperfections013), A the grime again, blurred: where it is thick, for peeling and fading
  1  metal     RG galvanised steel's slope, B its brightness (linear, 0.5 its mean), A scratches (Scratches005)

  uv run --no-project --with pillow --with numpy python tools/signs/wear.py <folder with the unpacked scans>
The scans: https://ambientcg.com/get?file=<name>_1K-JPG.zip (CC0); the galvanised scan is the kit's own (pipeline/cache).
"""
import subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
SRC, ROOT = Path(sys.argv[1]), Path(__file__).resolve().parents[2]
TMP = Path(sys.argv[2]) if len(sys.argv) > 2 else SRC
S = 512
def grey(p):
    im = Image.open(p)
    if im.mode not in ('L', 'I;16', 'I'): im = im.convert('L')
    a = np.asarray(im.resize((S, S), Image.BOX), np.float32)
    return a / (65535 if a.max() > 255 else 255)
def spread(a, lo, hi):
    """its values between two percentiles over 0..1"""
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / max(h - l, 1e-6), 0, 1)
def scan(n, m): return next(SRC.rglob(f'{n}_1K-JPG_{m}.jpg'))
grime = spread(grey(scan('SurfaceImperfections003', 'Opacity')), 1, 99.5)
runs = 1 - spread(grey(scan('Leaking012A', 'Roughness')), 0.2, 70)
scuff = spread(grey(scan('SurfaceImperfections013', 'Opacity')), 40, 99.7)
scratch = spread(grey(scan('Scratches005', 'Opacity')), 50, 99.8)
wrap = lambda a, r: np.asarray(Image.fromarray(np.uint8(np.tile(a, (3, 3)) * 255)).filter(ImageFilter.GaussianBlur(r)), np.float32)[S:2 * S, S:2 * S] / 255
thick = spread(wrap(grime, 14), 1, 99)
W = ROOT / 'pipeline/cache/textures/work'
rgb = lambda p: np.asarray(Image.open(p).convert('RGB').resize((S, S), Image.BOX), np.float32) / 255
n, c = rgb(W / 'props_galvanised_normal.png'), rgb(W / 'props_galvanised_albedo.png') ** 2.2
lum = c @ np.array([0.2126, 0.7152, 0.0722], np.float32)
layers = [np.stack([grime, runs, scuff, thick], -1), np.stack([n[..., 0], n[..., 1], np.clip(lum / lum.mean() * 0.5, 0, 1), scratch], -1)]
fs = []
for k, a in enumerate(layers):
    f = TMP / f'sign_wear_{k}.png'; Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255 + 0.5), 'RGBA').save(f); fs.append(str(f))
out = ROOT / 'public/textures/sign_wear.ktx2'
subprocess.run([str(ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu'), '-ktx2', '-uastc', '-uastc_level', '2', '-uastc_rdo_l', '1.0', '-linear', '-mipmap', '-tex_type', '2darray',
                '-output_file', str(out), *fs], check=True, stdout=subprocess.DEVNULL)
print(out, out.stat().st_size)
