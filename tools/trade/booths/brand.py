"""MoCa ("mobile cash"), the city's telco (Kobina, 19 Dec 2026: mobile money "renamed MoCa, mobile cash, by the city's telco"),
part of Chale City: its mark and wordmark as outlines of our own, no font and nothing of a real operator's.

  the mark      a cowrie, the shell that was money on this coast before coins (the cedi is named after it): an egg in two
                halves, the toothed slit between them, leaning a little to the right
  the wordmark  M o C a, one weight, circles and straight strokes (below, drawn by number)
  the colours   teal #0d5557, cream #f3ead2, coral #ee6a4d; on a stand they are its colours A, B, C

The outlines serve the pieces' raised lettering (booths.py, few sides) and the prints (tex.py, many).

  uv run --no-project --with numpy --with pillow --with mapbox-earcut python tools/trade/booths/brand.py   -> tools/trade/booths/brand/moca*.svg, .png
"""
import math
from pathlib import Path

import numpy as np

TEAL, CREAM, CORAL, INK = '#0d5557', '#f3ead2', '#ee6a4d', '#16302f'
T = 0.235                                    # the strokes' weight, the capitals' height being 1


def arc(cx, cy, rx, ry, a0, a1, n):
    return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * k / n)), cy + ry * math.sin(math.radians(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]


def word(n=16):
    """the letters: a list of (outer ring, [holes]), anticlockwise, the foot on y 0; and the word's width"""
    out, x = [], 0.0
    # M: two posts and a V that stops short of the foot
    w, v = 1.04, 0.27
    out.append(([(0, 0), (T, 0), (T, 0.58), (w / 2, v), (w - T, 0.58), (w - T, 0), (w, 0), (w, 1), (w - T * 0.92, 1), (w / 2, 0.60), (T * 0.92, 1), (0, 1)], []))
    x += w + 0.11
    r = 0.375
    ring = lambda cx, m: (arc(cx, r, r, r, 0, 360, m)[:-1], [arc(cx, r, r - T, r - T, 360, 0, m)[:-1]])
    out.append(ring(x + r, n))
    x += 2 * r + 0.10
    # C: open 46 degrees either side, its ends cut upright
    R = 0.5
    k = max(4, round(n * 0.75))
    out.append((arc(x + R, R, R, R, 46, 314, k) + arc(x + R, R, R - T, R - T, 306, 54, k), []))
    x += R + R * math.cos(math.radians(46)) + 0.10
    # a: the round and its post as one outline (two laid over each other fight for the same depth)
    e = x + 2 * r - T
    c = math.degrees(math.acos((r - T) / r))
    out.append((arc(x + r, r, r, r, c, 360 - c, max(4, round(n * 0.75))) + [(e, 0), (e + T, 0), (e + T, 2 * r), (e, 2 * r)], ring(x + r, n)[1]))
    x += 2 * r
    return out, x


def cowrie(n=12, teeth=5):
    """the mark, 1 high, its middle at 0, 0: two halves"""
    rx, ry, tilt = 0.36, 0.5, math.radians(-16)
    half = []
    for s in (1, -1):
        rim = [(s * (rx * math.cos(t) + 0.035), ry * math.sin(t)) for t in (math.radians(-84 + 168 * k / n) for k in range(n + 1))]
        rim = [(x * (1 - 0.10 * y), y) for x, y in rim]
        slit = []
        top, m = ry * 0.80, max(1, 2 * teeth)
        for k in range(m + 1):
            y = top - 2 * top * k / m
            wide = 0.045 + 0.02 * math.cos(math.pi * y / (2 * top))
            slit.append((s * (wide + (0.062 if teeth and k % 2 else 0)), y))
        ring = rim + slit
        ring = ring if s > 0 else ring[::-1]
        c, d = math.cos(tilt), math.sin(tilt)
        half.append(([(x * c - y * d, x * d + y * c) for x, y in ring], []))
    return half


def triangles(shapes):
    """(points, indices) of a list of rings with holes, anticlockwise"""
    import mapbox_earcut
    P, I, n = [], [], 0
    for ring, holes in shapes:
        pts = np.array(ring + [q for h in holes for q in h], np.float64)
        ends = np.cumsum([len(ring)] + [len(h) for h in holes]).astype(np.uint32)
        tri = np.asarray(mapbox_earcut.triangulate_float64(pts, ends)).reshape(-1, 3)
        a, b, c = pts[tri[:, 0]], pts[tri[:, 1]], pts[tri[:, 2]]
        area = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
        tri[area < 0] = tri[area < 0][:, ::-1]
        tri = tri[np.abs(area) > 1e-9]
        P.append(pts)
        I.append(tri + n)
        n += len(pts)
    return np.concatenate(P), np.concatenate(I)


def draw(d, shapes, x, y, h, fill, ground):
    """laid on an ImageDraw: the foot's left at x, y, h pixels a capital's height"""
    for ring, holes in shapes:
        d.polygon([(x + a * h, y - b * h) for a, b in ring], fill=fill)
        for q in holes:
            d.polygon([(x + a * h, y - b * h) for a, b in q], fill=ground)


def svg(path, parts, w, h, ground=None):
    p = lambda ring: 'M' + 'L'.join(f'{a:.4f} {-b:.4f}' for a, b in ring) + 'Z'
    s = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-0.1:.3f} {-h:.3f} {w:.3f} {h + 0.1:.3f}">']
    if ground:
        s.append(f'<rect x="-0.1" y="{-h:.3f}" width="{w:.3f}" height="{h + 0.1:.3f}" fill="{ground}"/>')
    for shapes, c in parts:
        s.append(f'<path fill="{c}" fill-rule="evenodd" d="' + ''.join(p(r) + ''.join(p(q) for q in hs) for r, hs in shapes) + '"/>')
    Path(path).write_text('\n'.join(s + ['</svg>\n']))


def logo(n=72, sides=40):
    """the mark, then the word: [(shapes, colour slot)], width"""
    mark = [([(a + 0.40, b + 0.5) for a, b in r], []) for r, _ in cowrie(sides)]
    w, wide = word(n)
    off = 0.98
    sh = lambda r: [(a + off, b) for a, b in r]
    return [(mark, 'C'), ([(sh(r), [sh(q) for q in h]) for r, h in w], 'B')], off + wide


if __name__ == '__main__':
    from PIL import Image, ImageDraw
    D = Path(__file__).resolve().parent / 'brand'
    parts, w = logo()
    sets = {'moca': {'B': TEAL, 'C': CORAL}, 'moca-cream': {'B': CREAM, 'C': CORAL}}
    for name, c in sets.items():
        svg(D / f'{name}.svg', [(s, c[k]) for s, k in parts], w + 0.2, 1.1)
        S = 4
        k = 2048 * S / (w + 0.2)
        im = Image.new('RGBA', (2048 * S, round(1.2 * k)), (0, 0, 0, 0))
        dr = ImageDraw.Draw(im)
        for s, q in parts:
            draw(dr, s, 0.1 * k, 1.1 * k, k, c[q], (0, 0, 0, 0))
        im.resize((2048, round(1.2 * k / S)), Image.LANCZOS).save(D / f'{name}.png')
    svg(D / 'moca-mark.svg', [([([(a + 0.4, b + 0.5) for a, b in r], []) for r, _ in cowrie(40)], CORAL)], 1.0, 1.1)
    print('width', round(w, 3), 'triangles a word of 16, 10 sides:', len(triangles(word(16)[0])[1]), len(triangles(word(8)[0])[1]), 'mark', len(triangles(cowrie(10))[1]), len(triangles(cowrie(6, 0))[1]))
