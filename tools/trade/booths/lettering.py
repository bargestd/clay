"""Raised letters from a typeface's outlines (the booths' names), 19 Dec 2026: rings with their holes, flattened to as few
corners as a tolerance allows. Fonts: the Open Font License ones in pipeline/cache/fonts."""
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

FONT = Path(__file__).resolve().parents[3] / 'pipeline/cache/fonts'


@lru_cache(None)
def font(name):
    f = TTFont(FONT / name)
    return f, f.getGlyphSet(), f.getBestCmap()


def contours(glyph, gs, tol):
    pen = DecomposingRecordingPen(gs)
    gs[glyph].draw(pen)
    out, cur = [], []
    for op, a in pen.value:
        if op == 'moveTo':
            cur = [a[0]]
        elif op == 'lineTo':
            cur.append(a[0])
        elif op == 'qCurveTo':
            q, p0 = list(a), cur[-1]
            for i in range(len(q) - 1):
                c = q[i]
                e = q[i + 1] if i == len(q) - 2 else ((q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2)
                for t in np.linspace(0, 1, 9)[1:]:
                    cur.append(tuple((1 - t) ** 2 * p0[k] + 2 * t * (1 - t) * c[k] + t * t * e[k] for k in (0, 1)))
                p0 = e
        elif op == 'curveTo':
            p0, (c1, c2, e) = cur[-1], a
            for t in np.linspace(0, 1, 13)[1:]:
                cur.append(tuple((1 - t) ** 3 * p0[k] + 3 * t * (1 - t) ** 2 * c1[k] + 3 * t * t * (1 - t) * c2[k] + t ** 3 * e[k] for k in (0, 1)))
        elif op in ('closePath', 'endPath') and len(cur) > 2:
            p = cv2.approxPolyDP(np.array(cur, np.float32).reshape(-1, 1, 2), tol, True).reshape(-1, 2)
            if len(p) > 2:
                out.append(p.astype(float))
    return out


def area(p):
    x, y = p[:, 0], p[:, 1]
    return 0.5 * float(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))


def word(text, name, tol=0.02, track=0.0):
    """rings with holes, a capital 1 high, the foot on 0, and the width"""
    f, gs, cmap = font(name)
    cap = getattr(f['OS/2'], 'sCapHeight', 0) or 0.7 * f['head'].unitsPerEm
    out, x = [], 0.0
    for ch in text:
        g = cmap[ord(ch)]
        cs = [(c / cap + [x, 0]) for c in contours(g, gs, tol * cap)]
        big = [c for c in cs if not any(o is not c and abs(area(o)) > abs(area(c)) and cv2.pointPolygonTest(o.astype(np.float32).reshape(-1, 1, 2), tuple(map(float, c[0])), False) > 0 for o in cs)]
        holes = [c for c in cs if not any(c is b for b in big)]
        for b in big:
            h = [c for c in holes if cv2.pointPolygonTest(b.astype(np.float32).reshape(-1, 1, 2), tuple(map(float, c[0])), False) > 0]
            out.append(([tuple(q) for q in (b if area(b) > 0 else b[::-1])], [[tuple(q) for q in (c if area(c) < 0 else c[::-1])] for c in h]))
        x += f['hmtx'][g][0] / cap + track
    return out, x - track
