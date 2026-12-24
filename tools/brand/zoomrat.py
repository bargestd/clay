"""ZoomRat, Chale City's waste management (Kobina, 15 Dec 2026: "we have a name for the City's Waste management. Call
ZoomRat and make a simple logo sans serif logo type for it"). A plain wordmark in Poppins Bold (SIL Open Font
License 1.1, from his fonts folder), its letters taken as outlines so the files need no font:

  public/brand/zoomrat.svg         the wordmark in ZoomRat green (#1F8A4C)
  public/brand/zoomrat-white.svg   in white, for a coloured ground (the bins, the skips, the trucks)
  public/brand/zoomrat.png         the green one, 2048 px wide, transparent
  public/brand/zoomrat-white.png   the white one

Kept to its letters: "Zoom" and "Rat" in one weight, set a little tight, the capital R marking the second word.

  uv run --no-project --with fonttools --with pillow python tools/brand/zoomrat.py
"""
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageChops, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/brand'
FONT = Path.home() / 'Library/Fonts/Poppins-Bold.ttf'
WORD = 'ZoomRat'
GREEN = '#1F8A4C'
# (tracking, in the font's units per em: a little tight, as a logotype is set)
TRACK = -18

font = TTFont(FONT)
gs, cmap, hmtx = font.getGlyphSet(), font.getBestCmap(), font['hmtx']
upm = font['head'].unitsPerEm
asc, desc = font['hhea'].ascent, font['hhea'].descent

# kerning pairs from the font's legacy table where it has one (Poppins keeps its kerning in GPOS; the tracking carries)
kern = {}
if 'kern' in font:
    for t in font['kern'].kernTables:
        kern.update(t.kernTable)

paths, x = [], 0
names = [cmap[ord(c)] for c in WORD]
for i, g in enumerate(names):
    pen = SVGPathPen(gs)
    # (the font's y is up: flipped into the picture's, the baseline at the ascent)
    gs[g].draw(TransformPen(pen, (1, 0, 0, -1, x, asc)))
    paths.append(pen.getCommands())
    x += hmtx[g][0] + TRACK + (kern.get((g, names[i + 1]), 0) if i + 1 < len(names) else 0)
width = x - TRACK
# (the ink's box: from the cap height down to the baseline, with the descender room the letters do not use dropped)
cap = font['OS/2'].sCapHeight
top, bottom = asc - cap - upm * 0.02, asc + upm * 0.02
height = bottom - top


def svg(colour):
    d = ' '.join(paths)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 {top:.0f} {width:.0f} {height:.0f}" '
            f'width="{width / 10:.0f}" height="{height / 10:.0f}"><title>ZoomRat</title>'
            f'<path fill="{colour}" d="{d}"/></svg>\n')


(OUT / 'zoomrat.svg').write_text(svg(GREEN))
(OUT / 'zoomrat-white.svg').write_text(svg('#FFFFFF'))

# the pictures: drawn from the same outlines, 4x over and scaled down for smooth edges
W = 2048
s = W / width
H = int(round(height * s))
for name, colour in (('zoomrat.png', (0x1F, 0x8A, 0x4C, 255)), ('zoomrat-white.png', (255, 255, 255, 255))):
    k = 4
    im = Image.new('L', (W * k, H * k), 0)
    x = 0
    for i, g in enumerate(names):
        from fontTools.pens.basePen import BasePen

        class Poly(BasePen):
            def __init__(self):
                super().__init__(gs); self.polys = []; self.cur = []
            def _moveTo(self, p): self.cur = [p]
            def _lineTo(self, p): self.cur.append(p)
            def _curveToOne(self, a, b, c):
                p0 = self.cur[-1]
                for t in [j / 12 for j in range(1, 13)]:
                    u = 1 - t
                    self.cur.append((u**3 * p0[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t**3 * c[0],
                                     u**3 * p0[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t**3 * c[1]))
            def _qCurveToOne(self, a, b):
                p0 = self.cur[-1]
                for t in [j / 10 for j in range(1, 11)]:
                    u = 1 - t
                    self.cur.append((u * u * p0[0] + 2 * u * t * a[0] + t * t * b[0], u * u * p0[1] + 2 * u * t * a[1] + t * t * b[1]))
            def _closePath(self): self.polys.append(self.cur); self.cur = []
            _endPath = _closePath

        pen = Poly()
        gs[g].draw(pen)
        polys = [[((x + px) * s * k, (asc - py - top) * s * k) for px, py in p] for p in pen.polys]
        # (filled even-odd: each contour flips what it covers, so a letter's counters come out as holes)
        for p in polys:
            m = Image.new('L', im.size, 0)
            ImageDraw.Draw(m).polygon(p, fill=255)
            im = ImageChops.logical_xor(im.convert('1'), m.convert('1')).convert('L')
        x += hmtx[g][0] + TRACK + (kern.get((g, names[i + 1]), 0) if i + 1 < len(names) else 0)
    a = im.resize((W, H), Image.LANCZOS)
    out = Image.new('RGBA', (W, H), colour[:3] + (0,))
    out.putalpha(a)
    out.save(OUT / name)
    print(f'{name}: {W}x{H}')
print(f'zoomrat.svg: {width:.0f} x {height:.0f} units')
