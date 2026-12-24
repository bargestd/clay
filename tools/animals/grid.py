"""The extract's square views with a grid of metres laid over them, several on a sheet, to read joints off.
  uv run --no-project --with pillow tools/animals/grid.py <out.png> <view> <id> ..."""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw
W = Path(__file__).resolve().parents[2] / 'pipeline/cache/animals/work'
out, view, ids = sys.argv[1], sys.argv[2], sys.argv[3:]
C = 3; s = Image.new('RGB', (1000 * min(C, len(ids)), 1000 * ((len(ids) + C - 1) // C)), 'white')
for i, m in enumerate(ids):
    S, h = json.loads((W / f'{m}.json').read_text())['view']; im = Image.open(W / f'{m}_{view}.png').convert('RGBA')
    bg = Image.new('RGBA', im.size, 'white'); bg.alpha_composite(im); d = ImageDraw.Draw(bg); px = 1000 / S
    step = next(x for x in (0.01, 0.02, 0.05, 0.1, 0.2) if S / x < 26)
    k = -60
    while k < 120:
        v = k * step
        # side: ahead (+Z) is to the left of a camera on the animal's left (+X looking to -X): image x = 500 - z px
        u = 500 - v * px if view == 'side' else 500 + v * px; y = 500 - (v - h) * px if view != 'top' else 500 + v * px
        c = (220, 0, 0, 255) if k == 0 else (90, 120, 220, 255) if k % 5 == 0 else (190, 200, 230, 255)
        if 0 <= u < 1000: d.line([(u, 0), (u, 1000)], fill=c)
        if 0 <= y < 1000: d.line([(0, y), (1000, y)], fill=c)
        if k % 5 == 0:
            if 0 <= u < 1000: d.text((u + 2, 2), f'{v:.2f}', fill='black', font_size=20)
            if 0 <= y < 1000: d.text((2, y + 2), f'{v:.2f}', fill='black', font_size=20)
        k += 1
    d.text((400, 960), m, fill='red', font_size=30); s.paste(bg.convert('RGB'), (i % C * 1000, i // C * 1000))
s.save(out)
