"""Sketch the climb into a craft from the sand (wasm/accra-phys/examples/haul.rs): from ahead of her and from her side, a picture every so often.
    wasm/accra-phys/target/release/examples/haul 7 > /tmp/h.txt; uv run --no-project --with pillow python tools/shore/haul.py /tmp/h.txt out.jpg [first s] [every nth]"""
import sys
from PIL import Image, ImageDraw
rows = [l.split() for l in open(sys.argv[1]) if l.strip()]
first = float(sys.argv[3]) if len(sys.argv) > 3 else 0
nth = int(sys.argv[4]) if len(sys.argv) > 4 else 2
rows = [r for r in rows if float(r[0]) >= first][::nth][:20]
L = [(0, 1, 'k'), (1, 2, 'k'), (2, 3, 'k'), (3, 4, 'k'), (2, 5, 'r'), (5, 6, 'r'), (6, 7, 'r'), (2, 8, 'b'), (8, 9, 'b'), (9, 10, 'b'), (0, 11, 'r'), (11, 12, 'r'), (12, 13, 'r'), (0, 14, 'b'), (14, 15, 'b'), (15, 16, 'b')]
C = {'k': (20, 20, 20), 'r': (210, 50, 40), 'b': (40, 80, 210)}
W, H, K = 210, 250, 75
o = Image.new('RGB', (W * 10, H * 2 * ((len(rows) + 9) // 10)), 'white')
d = ImageDraw.Draw(o)
for n, r in enumerate(rows):
    side, half = float(r[1]), float(r[2])
    p = [tuple(map(float, q.split(','))) for q in r[3:]]
    x0, y0 = (n % 10) * W, (n // 10) * H * 2
    for v in (0, 1):  # from ahead (z across), from her right (x across)
        at = lambda q: (x0 + W * (0.62 if v == 0 else 0.5) + ((q[2] - half) * K if v == 0 else (q[0] - p[0][0]) * K), y0 + v * H + H - 60 - (q[1] - side + 1.2) * K)
        a, b = at((p[0][0] - 1.3, side, half)), at((p[0][0] + 1.3, side, half))
        if v == 0:
            d.line([at((0, side, half)), at((0, side - 0.6, half * 0.93)), at((0, side - 1.2, half * 0.7))], fill=(150, 110, 60), width=3)
        else:
            d.line([a, b], fill=(150, 110, 60), width=3)
        for i, j, c in L:
            d.line([at(p[i]), at(p[j])], fill=C[c], width=3)
        h = at(p[4]); d.ellipse([h[0] - 7, h[1] - 14, h[0] + 7, h[1]], outline=(20, 20, 20), width=2)
    d.text((x0 + 4, y0 + 4), r[0] + ' s', fill=(0, 0, 0))
o.save(sys.argv[2])
