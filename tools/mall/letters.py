"""The mall's lettering as shapes, from open fonts (pipeline/cache/fonts, open licences): every shop's name, its mark, its slogan and the words on its glass, cut into
triangles once here so that no machine's own fonts are needed and a sign is as sharp from a hand away as from across the hall. The mall's crate stands them up as lit
letters, plates and vinyl (wasm/accra-mall/src/letters.rs).
  uv run --no-project --with fonttools --with brotli --with 'shapely>=2.1' --with svgelements --with numpy python tools/mall/letters.py
Writes public/data/v1/mall/letters.bin: how many words; each: points, triangles, rim edges (u16), width and height (f32, the height of a capital is 1), then the points
(i16, 1/1024 of that), the triangles and the rims (u16)."""
import json, re, struct
from pathlib import Path
import numpy as np
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon, LineString, MultiPolygon
from shapely.ops import polygonize, unary_union
from shapely import affinity
from svgelements import Path as SvgPath, Move, Close, Line

ROOT = Path(__file__).resolve().parents[2]
FONTS = ROOT / 'pipeline/cache/fonts'
SHOPS = json.loads((ROOT / 'src/mall/shops.json').read_text())
# a face: its font, its weight, how far it leans, how much rounder its corners are cut, the space between letters
FACE = {
    'heavy': ('ArchivoBlack-Regular.ttf', {}, 0, 0, .0), 'italic': ('PlusJakartaSans-VariableFont_wght.ttf', {'wght': 800}, .2, 0, -.01), 'round': ('PlusJakartaSans-VariableFont_wght.ttf', {'wght': 700}, 0, .035, .02),
    'thin': ('PlusJakartaSans-VariableFont_wght.ttf', {'wght': 300}, 0, 0, .04), 'serif': ('PlayfairDisplay-VariableFont_wght.ttf', {'wght': 600}, 0, 0, .03), 'slab': ('AlfaSlabOne-Regular.ttf', {}, 0, 0, .02),
    'script': ('CaveatBrush-Regular.ttf', {}, 0, 0, 0), 'mono': ('SpaceGrotesk-VariableFont_wght.ttf', {'wght': 700}, 0, 0, .05), 'tall': ('Anton-Regular.ttf', {}, 0, 0, .03), 'poster': ('BebasNeue-Regular.ttf', {}, 0, 0, .05),
    'comic': ('Bangers-Regular.ttf', {}, 0, 0, .03), 'marker': ('PermanentMarker-Regular.ttf', {}, 0, 0, 0), 'lean': ('NotoSerifDisplay-Italic-VariableFont_wdth,wght.ttf', {'wght': 600, 'wdth': 100}, 0, 0, .01),
    'plain': ('PlusJakartaSans-VariableFont_wght.ttf', {'wght': 600}, 0, 0, .02),
}
# (the faces the shops were first given, spread over more fonts so that no two neighbours share one; not a shop with posters: its front has the lettering of its logo)
OWN = {'Tantrumland': 'comic', 'Red Eye Foto': 'marker', 'Royal Thorn': 'lean', 'Le Maybe': 'lean', 'Akoko Nation': 'tall', 'One for the Road': 'poster', 'Pizza Out': 'comic', 
       'Wig Republic': 'lean', 'Page One': 'lean', 'Triathlazy': 'italic', 'Dumsor Electrics': 'poster', 'Wingless': 'comic', 'Hot Comb': 'marker', 'TrolleyMax': 'italic'}
EXTRA = ['PUSH', 'PULL', 'OPEN', 'Mon to Sat 9 to 9', 'Sundays 10 to 7', 'SALE', 'UP TO HALF OFF', 'NEW IN', 'WELCOME', 'Automatic door', 'OPENING SOON', 'Since 2019', 'CINEMA', 'FOOD COURT', 'TOILETS', 'EXIT', 'Chale City Mall', 'No food or drink', 'Cards welcome. Cash preferred.', 'Please try us again']
_open = {}
def font(face):
    if face not in _open:
        name, axes, *_ = FACE[face]
        f = TTFont(FONTS / name)
        if axes: f = instantiateVariableFont(f, axes)
        _open[face] = (f, f.getGlyphSet(), f.getBestCmap(), f['hmtx'])
    return _open[face]

def curve(p0, ps, tol):
    """a curve of the pen's as points, as many as keep it within `tol` of itself"""
    c = np.array([p0, *ps], float); n = max(2, int(np.ceil((np.abs(np.diff(c, 2, axis=0)).sum() / (8 * tol)) ** .5)) + 1)
    t = np.linspace(0, 1, n + 1)[1:, None]
    if len(c) == 3: return (1 - t) ** 2 * c[0] + 2 * t * (1 - t) * c[1] + t ** 2 * c[2]
    return (1 - t) ** 3 * c[0] + 3 * t * (1 - t) ** 2 * c[1] + 3 * t ** 2 * (1 - t) * c[2] + t ** 3 * c[3]

def fill(rings):
    """rings as one shape, a ring inside another a hole of it"""
    out = Polygon()
    for r in sorted((Polygon(r).buffer(0) for r in rings if len(r) > 2), key=lambda p: -p.area): out = out.symmetric_difference(r)
    return out

def wound(rings):
    """rings as a font means them: filled where they run round a place more one way than the other. A variable font's letters cross themselves and one another (an A is one stroke that
    crosses its own legs: joined ring by ring, its hole was filled in on every sale flyer)"""
    rings = [np.array(r if r[0] == r[-1] else r + [r[0]], float) for r in rings if len(r) > 2]
    if not rings: return Polygon()
    keep = []
    for face in polygonize(unary_union([LineString(r) for r in rings])):
        p = face.representative_point(); n = 0
        for r in rings:
            a, b = r[:-1], r[1:]; side = (b[:, 0] - a[:, 0]) * (p.y - a[:, 1]) - (p.x - a[:, 0]) * (b[:, 1] - a[:, 1])
            n += int(((a[:, 1] <= p.y) & (b[:, 1] > p.y) & (side > 0)).sum()) - int(((a[:, 1] > p.y) & (b[:, 1] <= p.y) & (side < 0)).sum())
        if n: keep.append(face)
    return unary_union(keep)

def text(s, face, tol=.012):
    f, glyphs, cmap, hmtx = font(face); _, _, lean, soft, gap = FACE[face]
    cap = getattr(f['OS/2'], 'sCapHeight', 0) or f['head'].unitsPerEm * .7; x, parts = 0., []
    for ch in s:
        g = cmap.get(ord(ch)) or cmap[ord('.')]; pen = DecomposingRecordingPen(glyphs); glyphs[g].draw(pen); rings, r = [], []
        for op, a in pen.value:
            if op == 'moveTo': r = [a[0]]
            elif op == 'lineTo': r.append(a[0])
            elif op == 'curveTo': r += [tuple(p) for p in curve(r[-1], a, tol * cap)]
            elif op == 'qCurveTo':
                pts = list(a)
                if pts[-1] is None: pts = pts[:-1]; start = tuple((np.array(pts[-1]) + pts[0]) / 2); r = [start]; pts.append(start)
                for i, q in enumerate(pts[:-1]):
                    e = pts[i + 1] if i == len(pts) - 2 else tuple((np.array(q) + pts[i + 1]) / 2)
                    r += [tuple(p) for p in curve(r[-1], [q, e], tol * cap)]
            elif op in ('closePath', 'endPath') and r: rings.append(r); r = []
        shape = wound(rings)
        parts.append(affinity.translate(shape, x)); x += hmtx[g][0] + gap * cap
    s = affinity.scale(unary_union(parts), 1 / cap, 1 / cap, origin=(0, 0))
    if lean: s = affinity.skew(s, xs=np.degrees(np.arctan(lean)), origin=(0, 0))
    if soft: s = s.buffer(-soft).buffer(2 * soft).buffer(-soft)
    return s.simplify(tol * .35)

def mark(m, layer):
    """a shop's mark (marks.ts), 24 a side and y down: what is filled and stroked in its first colour, or in its second"""
    out = []
    def rings(d):
        r = []
        for sub in SvgPath(d).as_subpaths():
            pts = []
            for seg in SvgPath(sub):
                if isinstance(seg, Move): pts = [(seg.end.x, seg.end.y)]
                elif isinstance(seg, (Line, Close)):
                    if seg.end is not None: pts.append((seg.end.x, seg.end.y))
                else: pts += [(p.x, p.y) for p in (seg.point(t) for t in np.linspace(0, 1, 13)[1:])]
            r.append(pts)
        return r
    if layer == 0:
        if m.get('f'): out.append(fill(rings(m['f'])))
        if m.get('s'):
            line = unary_union([LineString(r).buffer(1, quad_segs=4) for r in rings(m['s']) if len(r) > 1])
            out.append(line) if not m.get('f') else out.__setitem__(0, out[0].difference(line) if out[0].intersection(line).area > .5 * line.area else out[0].union(line))
    elif m.get('a'): out.append(fill(rings(m['a'])))
    s = unary_union(out) if out else Polygon()
    return affinity.scale(affinity.translate(s, 0, -24), 1 / 24, -1 / 24, origin=(0, 0)).simplify(.003)

def pack(s):
    polys = [p for p in (s.geoms if hasattr(s, 'geoms') else [s]) if isinstance(p, Polygon) and p.area > 1e-5]
    pts, at, tris, rim = [], {}, [], []
    def idx(p):
        k = (round(p[0] * 1024), round(p[1] * 1024))
        if k not in at: at[k] = len(pts); pts.append(k)
        return at[k]
    for p in polys:
        p = Polygon(p.exterior, p.interiors)
        for t in constrained_delaunay_triangles(p).geoms:
            c = list(t.exterior.coords)[:3]
            if not t.exterior.is_ccw: c.reverse()
            i = [idx(q) for q in c]
            if len(set(i)) == 3: tris.append(i)
        for r, ccw in [(p.exterior, True), *((h, False) for h in p.interiors)]:
            c = list(r.coords)
            if r.is_ccw != ccw: c.reverse()
            for a, b in zip(c, c[1:]):
                a, b = idx(a), idx(b)
                if a != b: rim.append((a, b))
    b = s.bounds if polys else (0, 0, 0, 0)
    return struct.pack('<HHHHffff', len(pts), len(tris), len(rim), 0, *b) + np.array(pts, '<i2').tobytes() + np.array(tris, '<u2').tobytes() + np.array(rim, '<u2').tobytes(), len(tris)

src = (ROOT / 'src/mall/marks.ts').read_text()
src = src[src.index('= {') + 3:]
MARKS = {m[1]: {n: v for n, v in re.findall(r"\b([fsa]): ?'([^']*)'", m[2])} for m in re.finditer(r"'?([\w-]+)'?: ?\{([^{}]*)\}", src)}
missing = [s['mark'] for s in SHOPS if not MARKS.get(s['mark'])]
assert not missing, missing
words = [pack(text(s['name'], OWN.get(s['name'], s['face']))) for s in SHOPS]
words += [pack(mark(MARKS[s['mark']], 0)) for s in SHOPS] + [pack(mark(MARKS[s['mark']], 1)) for s in SHOPS]
words += [pack(text(s['slogan'], 'plain', .02)) for s in SHOPS] + [pack(text(w, 'plain', .02)) for w in EXTRA]
out = struct.pack('<I', len(words)) + b''.join(w[0] for w in words)
(ROOT / 'public/data/v1/mall/letters.bin').write_bytes(out)
n = len(SHOPS)
print(f'{len(words)} words, {len(out) / 1024:.0f} KB; triangles: a name {np.mean([w[1] for w in words[:n]]):.0f} (most {max(w[1] for w in words[:n])}), a mark {np.mean([w[1] for w in words[n:2 * n]]):.0f}, a slogan {np.mean([w[1] for w in words[3 * n:4 * n]]):.0f}')
