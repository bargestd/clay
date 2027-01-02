"""Ahenfie Motors, Chale City's car company (Kobina, 31 Dec 2026: "I want to rebrand the vehicles with the city's car company name. Ahenfie motors. I have attached the
logos. add the chromium logos to the steering wheel and the front"). From his own drawing, kept as it came:

  public/brand/ahenfie-motors.svg         his file, copied
  public/brand/ahenfie-motors-white.svg   all of it white, for a dark ground
  public/brand/ahenfie-motors.png         2048 px wide, transparent
  public/brand/ahenfie-motors-white.png

and `half`: the badge as a map of distances, which the vehicles' atlas carries (pack_models.py) and src/npc/badge.ts stands up in chrome
by the pixel: no triangles of its own (Kobina, the same day: "always opt for normal map and POM to save on tris").

  uv run --no-project --with pillow --with numpy python tools/brand/ahenfie.py <his svg, or the copy>
"""
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/brand'
MAIN = __name__ == '__main__'
src = Path(sys.argv[1]) if MAIN and len(sys.argv) > 1 else OUT / 'ahenfie-motors.svg'
svg = src.read_text()
W, H = (float(v) for v in re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', svg).groups())


def path(d, n=24):
    """a path of M, l, c and z, all of them relative after the first, as corners"""
    out, at, cmd = [], (0.0, 0.0), ''
    tok = re.findall(r'[A-Za-z]|-?\d*\.?\d+', d)
    i = 0
    while i < len(tok):
        if tok[i].isalpha():
            cmd = tok[i]; i += 1
            if cmd in 'zZ': continue
        k = {'M': 2, 'l': 2, 'c': 6}[cmd]
        v = [float(x) for x in tok[i:i + k]]; i += k
        if cmd == 'M': at = (v[0], v[1]); out.append(at); cmd = 'l'
        elif cmd == 'l': at = (at[0] + v[0], at[1] + v[1]); out.append(at)
        else:
            p = [at] + [(at[0] + v[j], at[1] + v[j + 1]) for j in (0, 2, 4)]
            for q in range(1, n + 1):
                t = q / n; b = ((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3)
                out.append(tuple(sum(b[j] * p[j][a] for j in range(4)) for a in (0, 1)))
            at = p[3]
    return out


shapes = [(m[1], path(m[2])) for m in re.finditer(r'<path class="(fil\d)" d="([^"]+)"', svg)]
shapes += [(m[1], [tuple(map(float, q.split(','))) for q in m[2].split()]) for m in re.finditer(r'<polygon class="(fil\d)" points="([^"]+)"', svg)]
assert len(shapes) == 7, len(shapes)

#: how far on either side of an edge the map goes, in the logo's heights (src/npc/badge.ts BG_R)
REACH = 0.05
#: the middle it is centred by (Kobina, 31 Dec 2026: "make sure the emblem is well centred where ever you put it"): its crown is narrow and its feet wide, so what the eye takes for
#: its middle, the middle of its area (-0.099) and of the smallest circle round it (-0.103, 0.604 its radius), is this far over the middle of its height
MIDDLE = -0.10


def distance(x, y):
    """how far inside the logo's edge each place is (outside: less than 0), in its heights; x across and y up from its MIDDLE. Only out to twice REACH: over that it is REACH"""
    x, y = np.asarray(x, np.float64), np.asarray(y, np.float64); best = np.full(x.shape, 2 * REACH); inside = np.zeros(x.shape, bool)
    for _, q in shapes:
        p = np.array([((a - W / 2) / H, 0.5 - b / H - MIDDLE) for a, b in q]); n = np.roll(p, -1, 0); hit = np.zeros(x.shape, bool)
        for (x0, y0), (x1, y1) in zip(p, n):
            dx, dy = x1 - x0, y1 - y0; l = dx * dx + dy * dy
            if l < 1e-14: continue
            t = np.clip(((x - x0) * dx + (y - y0) * dy) / l, 0, 1); best = np.minimum(best, np.hypot(x - x0 - t * dx, y - y0 - t * dy))
            hit ^= ((y0 > y) != (y1 > y)) & (x < dx * (y - y0) / (dy if dy else 1e-12) + x0)
        inside |= hit
    return np.where(inside, best, -best)


def coded(d): return np.clip(0.5 + 0.5 * d / REACH, 0, 1)


if MAIN:
    if src.resolve() != (OUT / 'ahenfie-motors.svg').resolve(): (OUT / 'ahenfie-motors.svg').write_bytes(src.read_bytes())
    (OUT / 'ahenfie-motors-white.svg').write_text(re.sub(r'fill:#[0-9a-fA-F]{6}', 'fill:#ffffff', svg))
    for name, ink in (('ahenfie-motors', {'fil0': (1, 1, 1), 'fil1': (0x37, 0x35, 0x35)}), ('ahenfie-motors-white', {'fil0': (255,) * 3, 'fil1': (255,) * 3})):
        k = 4096 / W; im = Image.new('RGBA', (4096, round(H * k)), next(iter(ink.values())) + (0,)); d = ImageDraw.Draw(im)
        for c, q in shapes: d.polygon([(x * k, y * k) for x, y in q], fill=ink[c] + (255,))
        im.resize((2048, round(H * 2048 / W)), Image.LANCZOS).save(OUT / f'{name}.png', optimize=True)
