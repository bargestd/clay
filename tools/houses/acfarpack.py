"""The AC units' far level's pictures (tools/houses/acfar.py renders them) packed a model a layer, 512 px: front top
left, back top right, side bottom left, top bottom right, each squeezed into its 256 px quarter (src/render/acUnits.ts
farBox maps the box's faces to the quarters). Out: public/textures/acfar_albedo.ktx2 (ETC1S, sRGB, two layers: home,
ind).

  uv run --no-project --with pillow python tools/houses/acfarpack.py
"""
import subprocess
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / 'pipeline/cache/acunits'
BASISU = ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu'
Q = 256
files = []
for name in ('home', 'ind'):
    L = Image.new('RGB', (2 * Q, 2 * Q))
    for side, (x, y) in {'front': (0, 0), 'back': (Q, 0), 'side': (0, Q), 'top': (Q, Q)}.items():
        L.paste(Image.open(DIR / f'far_{name}_{side}.png').convert('RGB').resize((Q, Q), Image.LANCZOS), (x, y))
    f = DIR / f'far_{name}.png'
    L.save(f)
    files.append(str(f))
out = ROOT / 'public/textures/acfar_albedo.ktx2'
subprocess.run([str(BASISU), '-ktx2', '-q', '255', '-comp_level', '2', '-srgb', '-mipmap', '-tex_array', *files, '-output_file', str(out)], check=True, stdout=subprocess.DEVNULL)
print(f'{out.name}: {out.stat().st_size // 1024} KB')
