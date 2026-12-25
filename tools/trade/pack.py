"""The game's pack of the selling points (docs/worklog/markets-session.md), 19 Dec 2026: every family's pieces
(pipeline/cache/trade/<family>/) and recipes (tools/trade/<family>/recipes.json) into

  public/textures/trade.bin            the tables wasm/accra-trade reads, then the meshes (below)
  public/textures/trade_{albedo,normal,orm}.ktx2   a layer a family's layer, in the families' order (High, Ultra)
  public/textures/trade_small.ktx2     the colours at half the size, for the presets that draw no near level (Low, Medium)
  public/textures/trade_close.bin, trade_close_{albedo,normal,orm}.ktx2, src/render/tradeClose.json   some pieces as they
                                       are at arm's reach (tools/trade/hawkers/close.py; Quality.tradeClose: High, Ultra)
  src/render/tradeKinds.json           each recipe's name, card, box, people, solids, lamp (the editor, the simulation)

  uv run --no-project --with numpy --with pillow python tools/trade/pack.py [--geo] [--strict]

A piece of the drinks (tools/trade/drinks/make.py) names a set: the places its bottles stand in, which src/render/tradeBottles.ts
draws one by one near the eye. A stand's middle mesh has them as painted faces (its vertices' kind + 128), and the page folds
those away where it draws the bottles themselves. A piece with "replace" takes the place of an older one of the same name.

--geo: the meshes and tables only. --strict: a piece a recipe names that is not made is a fault (else it is left out and
said). A recipe keeps its number for good: the city's records know it by that (tradeKinds.json's order; new ones follow).

trade.bin, little-endian: 'TRD1', u32 meshes, recipes, pieces, colours; a mesh: u32 vertices, indices, flags (1 casts a
shadow, 2 clear), how many of its indices cast (a middle mesh's painted drinks are its last triangles and cast none); then the three tables as f32 (RECIPE, PIECE floats a row: wasm/accra-trade/src/lib.rs `new`); then
a mesh after another: positions f32x3, normals i8x4, uvs u16x2, (layer, kind, occlusion, gloss) u8x4, (r, g, b, paint)
u8x4, indices u16, filled up to 4 bytes. Meshes: 0 the far box, 1 the far cone, each piece's opaque part and clear part,
then each recipe's middle mesh. Last 'SET1', u32 lists, items, sets, places; a list f32x2 (first, count) of items; an item u32,
a drink's row in trade_bottles.bin; a set f32x8 (first, count of its places, how far they reach, the mesh of its painted faces
or -1, 1 under a roof (2: a pale wall close behind it, 3: its place's own wall close behind it, 4: in a lit fridge), how many of its places are its
first line or 0, 0, 0); a place f32x16 (`put` in tools/trade/drinks/make.py). Then 'SEE1', u32 width, height, and as many r, g, b, a u8x4: what the
painted drinks are looked up in (src/render/trade.ts SEEN_GLSL): row 0 the lists (first, count), 1 their items, 2 to 8 each drink's
body, label's band, cap, it as a clean glass, its body in the open, and in a fridge its neck and its body (sRGB); a 0: a can, that has no
neck and no cap; 160 (a body's): what is in it is cloudy, no darker at its sides. 9 to 14: where the labels of one in a fridge lie, its
own and its neck's (three each: make.py `on_it`), nothing in them for one without.

Paint: 0 its own colour, 1 to 3 the stand's A, B, C, 4 the colour in the vertex (a middle mesh's, where a recipe gives a
piece a colour of its own)."""
import hashlib
import json
import math
import struct
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops

sys.path.insert(0, str(Path(__file__).parent))
import seats  # noqa: E402
from common import BED, CACHE, CLEAR, CLOTH, Mesh, PLAIN, ROOT, TEX, read, rgb, weld  # noqa: E402

FAMILIES = ['umbrella', 'stands', 'market', 'booths', 'shops', 'hawkers', 'beach', 'drinks']
OUT = ROOT / 'public/textures'
KINDS = ROOT / 'src/render/tradeKinds.json'
BASISU = ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu'
RECIPE, PIECE = 32, 20
TEXTURED = (TEX, CLOTH, BED)
say, faults = [], []


def hexf(c):
    r, g, b = rgb(c)
    return float((r << 16) | (g << 8) | b)


# ------------------------------------------------------------------ the pieces, their layers renumbered
pieces, layers = {}, []
for fam in FAMILIES:
    f = CACHE / fam / 'pieces.json'
    if not f.exists():
        continue
    rows = json.loads(f.read_text())
    # (a family drawn with other families' layers may bring some of its own beside them)
    layers += sorted({(fam, k) for p in rows for g, k in p.get('use', []) if g == fam})
    base, n = len(layers), 0
    for p in rows:
        if p['name'] in pieces and not p.get('replace'):
            faults.append(f"two pieces called {p['name']}")
        got = {}
        for lv in ('near', 'mid', 'drinks', 'behind', 'back'):
            if not p.get(lv) or not (CACHE / fam / p[lv]).exists():
                continue
            pos, nrm, uv, at, idx = (a.copy() for a in read(CACHE / fam / p[lv]))
            tx = np.isin(at[:, 1], TEXTURED)
            if p.get('use'):
                # (its layers by name, other families' among them: tools/trade/beach)
                at[tx, 0] = np.array([layers.index((f, k)) for f, k in p['use']], np.uint8)[at[tx, 0]]
            else:
                if tx.any():
                    n = max(n, int(at[tx, 0].max()) + 1)
                at[tx, 0] += base
            if lv in ('near', 'mid'):             # (in the drinks' it is the chance that the place holds one: make.py `prism`)
                at[~tx, 0] = 0
            got[lv] = (pos, nrm, uv, at, idx)
        if 'near' not in got and not p.get('set'):
            faults.append(f"{p['name']}: no near mesh")
            continue
        pieces[p['name']] = dict(p, family=fam, **{'m_' + k: v for k, v in got.items()})
    layers += [(fam, k) for k in range(n)]
if len(layers) > 16:
    say.append(f'{len(layers)} layers: 16 was the plan')


# ------------------------------------------------------------------ the meshes
meshes, flags = [], []


def put(m, flag):
    meshes.append(weld(m))
    flags.append(flag)
    return len(meshes) - 1


def part(m, clear):
    """a mesh's clear triangles, or its others"""
    pos, nrm, uv, at, idx = m
    tri = idx.reshape(-1, 3)
    tri = tri[(at[tri[:, 0], 1] == CLEAR) == clear]
    if not len(tri):
        return None
    use, inv = np.unique(tri, return_inverse=True)
    return pos[use], nrm[use], uv[use], at[use], inv.reshape(-1).astype(np.uint32)


# the far box (no underside) and the far cone (an umbrella), in the stand's colour A until a recipe says
put(Mesh().box((0, 0, 0), (1, 1, 1), skip='y', kind=PLAIN, paint=1, gloss=40).arrays(), 0)
cone = Mesh()
for e in range(8):
    a, b = 2 * math.pi * e / 8, 2 * math.pi * (e + 1) / 8
    c = np.array([(math.cos(a), 0, math.sin(a)), (0, 1, 0), (math.cos(b), 0, math.sin(b))])
    nn = np.cross(c[1] - c[0], c[2] - c[0])
    # (a canopy is seen as its panels: A and B in turn; the layer it has no use for tells src/render/trade.ts that it is cloth)
    cone.add(c, np.tile(nn / np.linalg.norm(nn), (3, 1)), None, [0, 1, 2], layer=255, kind=PLAIN, paint=1 + e % 2, gloss=40)
put(cone.arrays(), 0)

def lean(ms, off):
    """meshes taken down by Kobina's remesher as far as they stay within `off` metres of what they were (lean.mjs; 23 Dec 2026): their
    pictures' places, colours, occlusion and seams kept. A result is kept by what went in"""
    here = CACHE / 'pack/lean'
    here.mkdir(parents=True, exist_ok=True)
    tool, buf = Path(__file__).with_name('lean.mjs'), [struct.pack('<I', len(ms))]
    for pos, nrm, uv, at, idx in ms:
        tri = idx.reshape(-1, 3)
        # (what a triangle's three corners share, which no two are joined over; the rest goes along with the corners)
        keys, mat = np.unique(at[tri[:, 0]][:, [0, 1, 3, 7]], axis=0, return_inverse=True)
        for k in (0, 1, 3, 7):
            assert (at[tri, k] == at[tri[:, :1], k]).all(), 'a triangle of two materials'
        with_ = at[:, [4, 5, 6, 2]].astype('<f4') / 255
        buf += [struct.pack('<IIf', len(pos), len(tri), off), *(x.astype(t).tobytes() for x, t in ((pos, '<f4'), (nrm, '<f4'), (uv, '<f4'), (with_, '<f4'), (tri, '<u4'), (mat, '<u4')))]
    data = b''.join(buf)
    got = here / f'{hashlib.sha1(data + tool.read_bytes()).hexdigest()}.bin'
    if not got.exists():
        got.with_suffix('.in').write_bytes(data)
        subprocess.run([sys.executable, str(ROOT / 'tools/trade/slot.py'), 'nice', 'node', str(tool), str(got.with_suffix('.in')), str(got)], check=True)
        got.with_suffix('.in').unlink()
    b, o, out = got.read_bytes(), 4, []
    for pos, nrm, uv, at, idx in ms:
        tri = idx.reshape(-1, 3)
        keys = np.unique(at[tri[:, 0]][:, [0, 1, 3, 7]], axis=0)
        nv, nt, mean, most = struct.unpack_from('<IIff', b, o)
        o, a = o + 16, []
        for n, w, t in ((nv, 3, '<f4'), (nv, 3, '<f4'), (nv, 2, '<f4'), (nv, 4, '<f4'), (nt, 3, '<u4'), (nt, 1, '<u4')):
            a.append(np.frombuffer(b, t, n * w, o).reshape(n, w))
            o += n * w * 4
        # (a corner of two materials is two corners again)
        corner, first, inv = np.unique(np.stack([a[4].reshape(-1), np.repeat(a[5][:, 0], 3)], 1), axis=0, return_index=True, return_inverse=True)
        v, m = corner[:, 0], keys[corner[:, 1]]
        c = np.round(np.clip(a[3][v], 0, 1) * 255).astype(np.uint8)
        n_ = a[1][v] / np.maximum(np.linalg.norm(a[1][v], axis=1, keepdims=True), 1e-9)
        out.append((a[0][v], n_, a[2][v], np.stack([m[:, 0], m[:, 1], c[:, 3], m[:, 2], c[:, 0], c[:, 1], c[:, 2], m[:, 3]], 1).astype(np.uint8), inv.reshape(-1).astype(np.uint32)))
        say.append(f'taken down by the remesher: {len(tri)} -> {nt} triangles, off by {1000 * mean:.2f} mm, {1000 * most:.2f} at most')
    return out


def numbered(m, n):
    """a mesh's painted drinks told which of their stand's pieces they are of: what they hold hangs on it (tools/trade/drinks/make.py
    `prism`; 126: a load on somebody's head, 127: as the instance says)"""
    pos, nrm, uv, at, idx = m
    assert 0 <= n < 128, n
    uv, at, on = uv.copy(), at.copy(), uv[:, 1] >= .5
    uv[on & (at[:, 0] > 0), 1] += n * 256 / 65535
    at[:, 1] += 128                      # (the mark of a drink's painted face)
    return pos, nrm, uv, at, idx


def joined(ms):
    out, n = [[], [], [], [], []], 0
    for m in ms:
        for k in range(4):
            out[k].append(m[k])
        out[4].append(m[4] + n)
        n += len(m[0])
    return tuple(np.concatenate(x) for x in out)


near = {}
used = set()
# (the drinks' places, each set known by its number: a piece's row carries it + 1)
SETS = json.loads((CACHE / 'drinks/sets.json').read_text()) if (CACHE / 'drinks/sets.json').exists() else {'lists': {}, 'sets': {}}
SET = {n: k for k, n in enumerate(SETS['sets'])}
recipes = []
for fam in FAMILIES:
    f = ROOT / 'tools/trade' / fam / 'recipes.json'
    if f.exists():
        for r in json.loads(f.read_text()):
            recipes.append(dict(r, family=fam))
# (the goods as they stand under a market's shed or a tarpaulin: the same with no umbrella of their own; placed by
# pipeline/accra_pipeline/trade.py, each with the roof over it)
BARE = ['vegetables', 'grain', 'yam', 'foodstuff', 'fruit', 'pineapple', 'smoked-fish']
for r in [r for r in recipes if r['id'] in BARE]:
    keep = [p for p in r['pieces'] if p.get('piece') not in ('umbrella', 'umbrella-pole', 'umbrella-foot')]
    recipes.append({**{k: v for k, v in r.items() if k != 'lamp'}, 'id': r['id'] + '-bare', 'name': r['name'] + ', no umbrella', 'hidden': True, 'pieces': keep,
                    'far': [q for q in r.get('far', []) if 'cone' not in q]})
ids = [r['id'] for r in recipes]
faults += [f'two recipes called {i}' for i in set(ids) if ids.count(i) > 1]
COLD = {p.stem for p in (CACHE / 'hawkers/close').glob('*.npz') if 'ci' in np.load(p).files} | {n for n, p in pieces.items() if 'set' in p and any(q[11] < 0 for q in SETS['sets'][p['set']])}
had = [k['id'] for k in json.loads(KINDS.read_text())['kinds']] if KINDS.exists() else []
order = had + [i for i in ids if i not in had]
by = {r['id']: r for r in recipes}
for i in had:
    if i not in by:
        say.append(f'{i}: its recipe is gone; its number is kept, drawn as nothing')

for r in recipes:
    for p in r['pieces']:
        used |= set(p['any'] if 'any' in p else [p['piece']])
for name in pieces:
    if name in used or name.startswith('load-') or name == 'head-ring':
        m = pieces[name].get('m_near')
        o, c = (part(m, False), part(m, True)) if m else (None, None)
        if 'm_behind' in pieces[name]:
            # (drinks that are never drawn one by one: they look up what they are as the painted ones do)
            o = joined([x for x in (o, numbered(pieces[name]['m_behind'], 127)) if x])
        near[name] = (put(o, 0) if o else -1, put(c, 2) if c else -1)
# (a set's painted faces by themselves, for a near stand whose drinks are not drawn one by one)
PAINTED = {p['set']: put(numbered(part(p['m_drinks'], False), 127), 0) for n, p in pieces.items() if n in near and 'set' in p and 'm_drinks' in p}
ROOFED = {p['set']: int(p['roof']) for p in pieces.values() if p.get('roof')}
# (how many of a set's places are its first line, for a fridge's shelf: all that Low and Medium draw one by one)
LINED = {p['set']: int(p['line']) for p in pieces.values() if p.get('line')}
for name in sorted(used - set(pieces)):
    (faults if '--strict' in sys.argv else say).append(f'{name}: no such piece yet')

# ------------------------------------------------------------------ the recipes
colours, piece_rows, paints, recipe_rows, kinds = [], [], [], [], []
SLOT = {'A': -2.0, 'B': -3.0, 'C': -4.0}


def paint_of(p):
    """a piece's three colours: -1 the stand's own slot, -2 to -4 its A to C, else a colour"""
    g = p.get('paint', {})
    return [(-1.0 if k not in g else SLOT[g[k]] if g[k] in SLOT else hexf(g[k])) for k in 'abc']


def scale3(p):
    s = p.get('scale', 1)
    return [float(x) for x in s] if isinstance(s, list) else [float(s)] * 3


def matrix(p):
    """as wasm/accra-trade `frame`: sized, tilted about x then z, turned about y (degrees; anticlockwise from above)"""
    t = math.radians(p.get('turn', 0))
    a, b = (math.radians(x) for x in p.get('tilt', [0, 0]))
    ry = np.array([[math.cos(t), 0, math.sin(t)], [0, 1, 0], [-math.sin(t), 0, math.cos(t)]])
    rx = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    rz = np.array([[math.cos(b), -math.sin(b), 0], [math.sin(b), math.cos(b), 0], [0, 0, 1]])
    return ry @ rz @ rx


def row(mesh, clear, p, group=0, k=0, of=1, slot=0, drinks=0):
    j = p.get('jitter', [0, 0])
    return [mesh, clear, *p.get('at', [0, 0, 0]), math.radians(p.get('turn', 0)), *(math.radians(x) for x in p.get('tilt', [0, 0])),
            *scale3(p), p.get('stock', 0), p.get('chance', 1), j[0], math.radians(j[1]), group, k, of, slot, drinks]


def laid(m, p):
    """a piece's mesh where a recipe has it, in the colours it gives"""
    pos, nrm, uv, at, idx = (a.copy() for a in m)
    R, s = matrix(p), np.array(scale3(p))
    nrm = (nrm / s) @ R.T
    nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
    pos = (pos * s) @ R.T + np.array(p.get('at', [0, 0, 0]))
    own = at[:, 7].copy()
    for slot, v in enumerate(paint_of(p), 1):
        on = own == slot
        if v == -1.0 or not on.any():
            continue
        if v < 0:
            at[on, 7] = int(-v) - 1
        else:
            at[on, 7] = 4
            at[on, 4:7] = [(int(v) >> 16) & 255, (int(v) >> 8) & 255, int(v) & 255]
    return pos.astype(np.float32), nrm.astype(np.float32), uv, at, idx


def thin(m):
    """the middle mesh's: a clear pane shows what is behind it, so it goes; what is in a bottle or a tank stays, solid"""
    pos, nrm, uv, at, idx = m
    c = at[:, 4:7].astype(float)
    grey = (at[:, 1] == CLEAR) & ((c.max(1) - c.min(1)) < 0.16 * np.maximum(c.max(1), 1)) & (at[:, 7] == 0)
    tri = idx.reshape(-1, 3)
    tri = tri[~grey[tri[:, 0]]]
    at = at.copy()
    at[at[:, 1] == CLEAR, 1] = PLAIN
    return pos, nrm, uv, at, tri.reshape(-1)


def sides(m):
    """a box's four outsides alone: a crate under another"""
    pos, nrm, uv, at, idx = m
    tri, lo, hi = idx.reshape(-1, 3), pos.min(0), pos.max(0)
    c, n = np.abs(pos[tri].mean(1) - (lo + hi) / 2) / ((hi - lo) / 2), nrm[tri[:, 0]]
    out = (pos[tri].mean(1) - (lo + hi) / 2) * n
    keep = np.any((np.abs(n) > 0.7) & (c > 0.75) & (out > 0) & (np.arange(3) != 1), 1)
    return pos, nrm, uv, at, tri[keep].reshape(-1)


def middle(n, p=None, drinks=True, at=126, under=False):
    """a piece as the middle mesh has it: what holds the drinks, and them (`drinks`) as painted faces (kind + 128), told that they
    are of the stand's piece `at`; `under`: a crate with another on it"""
    q, ms = pieces[n], []
    for m, add in ((q.get('m_mid') or q.get('m_near'), 0), *((q.get(k) if drinks else None, 128) for k in ('m_drinks', 'm_back'))):
        if m is None:
            continue
        m = thin(laid(m, p) if p else m)
        m = sides(m) if under else m
        if not len(m[4]):
            continue
        ms.append(numbered(m, at) if add else m)
    return joined(ms) if ms else None


def covered(p, r):
    """a crate with another always on top of it: its bottles are not seen from far off"""
    def crates(q):
        return all(n.startswith('crate-') for n in q.get('any', [q.get('piece', '')]))
    return crates(p) and any(q is not p and crates(q) and q.get('chance', 1) >= 1 and abs(q['at'][0] - p['at'][0]) < 0.08 and abs(q['at'][2] - p['at'][2]) < 0.08
                             and 0.15 < q['at'][1] - p['at'][1] < 0.40 for q in r['pieces'])


def triangles(k):
    return 0 if k < 0 else len(meshes[k][4]) // 3


lost = []
for i, rid in enumerate(order):
    r = by.get(rid)
    if not r:
        recipe_rows.append([0] * 10 + [1, 1, -1, 0, 0, -1] + [0] * (RECIPE - 16))
        kinds.append({'id': rid, 'gone': True})
        continue
    first, mids, tri, row_names = len(piece_rows), [], 0, []
    # (the middle mesh: every piece a stand has half the time or more, then, while there is room, the rarer ones and the others
    # of a group's. A piece some stands are without has a slot, its number over its vertices' kind: wasm/accra-trade `look`)
    cand = []
    for g, p in enumerate(r['pieces'], 1):
        names = [n for n in (p['any'] if 'any' in p else [p['piece']]) if n in pieces]
        count0 = len(piece_rows)
        row_names += names
        for k, n in enumerate(names):
            piece_rows.append(row(*near[n], p, g if len(names) > 1 else 0, k, len(names), 0, SET[pieces[n]['set']] + 1 if 'set' in pieces[n] else 0))
            paints.append(paint_of(p))
        if names:
            tri += triangles(near[names[0]][0]) + triangles(near[names[0]][1])
            for k, n in enumerate(names):
                m = middle(n, p, not covered(p, r), at=count0 + k - first, under=covered(p, r))
                if m:
                    own = p.get('chance', 1) < 1 or p.get('stock', 0) > 0 or len(names) > 1
                    cand.append((k == 0 and p.get('chance', 1) >= 0.5 and p.get('stock', 0) <= 0.7, own, count0 + k, m, middle(n, p, False) if 'm_drinks' in pieces[n] else None, n))
    count = len(piece_rows) - first
    mids = [c[3] for c in cand if c[0]]
    size, slots, whole, kept = sum(len(m[4]) for m in mids) // 3, 0, [], 0
    for must, own, at_row, m, bare, n in [c for c in cand if c[0]] + sorted((c for c in cand if not c[0]), key=lambda c: len(c[3][4])):
        if not must and slots < 11 and 'm_drinks' in pieces[n] and size + len(m[4]) // 3 > 600 and kept + len(m[4]) // 3 <= r.get('room', 650):
            # (drinks stay though it is full, in a room of their own beside the 600: without them a counter's ten bottles or the
            #  tots on a tray come out of the air at Quality.drinks, 12 m on Low. No other goods lose their place to them. The kinds
            #  it lets grow are few in any one view, and one of them may say `room`: a bar's counter, 22 Dec 2026)
            kept += len(m[4]) // 3
            size -= len(m[4]) // 3
        elif not must and (slots == 11 or size + len(m[4]) // 3 > 600):
            # (no room for all of it: what its drinks stand in or on, without which those drawn one by one would hang in the air)
            if slots == 11 or bare is None or size + len(bare[4]) // 3 > 900:
                if bare is not None:
                    lost.append(f'{rid}: {n}, {len(bare[4]) // 3} triangles')
                continue
            m = bare
        size += 0 if must else len(m[4]) // 3
        if own and slots == 11:
            faults.append(f'{rid}: more than eleven pieces a stand may be without')
        elif own:
            slots += 1
            piece_rows[at_row][18] = slots
            m[3][:, 1] += 8 * slots
        whole.append(m)
    mid = put(joined(whole), 1) if whole else -1
    far = len(piece_rows)
    for q in r.get('far', []):
        c = q.get('colour', 'A')
        if 'box' in q:
            x, y, z, w, h, d = q['box']
            piece_rows.append(row(0, -1, {'at': [x, y, z], 'scale': [w, h, d], 'turn': q.get('turn', 0)}))
            paints.append([SLOT.get(c, -1.0) if c in SLOT else hexf(c), -1.0, -1.0])
        else:
            x, y, z, rad, h = q['cone']
            piece_rows.append(row(1, -1, {'at': [x, y, z], 'scale': [rad, h, rad]}))
            paints.append([-2.0 if c in SLOT else hexf(c), -1.0 if c in SLOT else hexf(c), -1.0])
    pal = []
    for k in 'abc':
        cs = [hexf(c) for c in r.get('colours', {}).get(k, [])]
        # (an umbrella: two in five are of one colour, -1: the same as the stand's A)
        if k == 'b' and cs and any(p.get('piece') == 'umbrella' for p in r['pieces']):
            cs += [-1.0] * max(1, round(len(cs) * 0.67))
        pal += [len(colours), len(cs)]
        colours += cs
    pos = np.concatenate([m[0] for m in mids]) if mids else np.zeros((1, 3))
    lo, hi = pos.min(0), pos.max(0)
    lo[1] = min(lo[1], 0)
    bx = [*((lo + hi) / 2), *(hi - lo)]
    radius = float(np.hypot(np.abs(pos[:, 0]).max(), np.abs(pos[:, 2]).max()))
    opens = r.get('open', [0, 0])
    shut = order.index(r['shut']) if r.get('shut') in order else -1
    # (its drinks see the day all round: under an umbrella or a cloth, on a table. The rest have a wall or a back bar behind them)
    airy = r['family'] in ('market', 'hawkers') or rid.startswith(('beach-', 'bar-table')) or rid in ('food-joint', 'drinks-table') or any(
        'umbrella' in n or 'canopy' in n for p in r['pieces'] for n in p.get('any', [p.get('piece', '')]))
    rr = [first, count, far, len(piece_rows) - far, *pal, radius, float(max(hi[1], -lo[1])), mid, *opens, shut, 1 if r.get('level') else 0, *bx, 1 if r.get('long') else 0, 1 if airy else 0, 1 if r.get('light') else 0]
    recipe_rows.append(rr + [0] * (RECIPE - len(rr)))
    rd = lambda v: [round(float(x), 3) for x in v]
    # (what they sit on and at, for those who do: seats.py)
    sits = r.get('seller', {}).get('pose') == 'sit' or any(len(c) > 2 and c[2] in ('sit', 'lounge') for c in r.get('customers', []))
    r = {**r, 'seats': seats.of(row_names, sits)} if sits else r
    kinds.append({'id': rid, 'name': r['name'], 'icon': r.get('icon', '⛱'), 'tags': r.get('tags', ''), 'family': r['family'], 'box': rd(bx),
                  'colours': {k: r.get('colours', {}).get(k, []) for k in 'abc'}, **{k: r[k] for k in ('seller', 'customers', 'seats', 'solid', 'lamp', 'group', 'goods', 'hidden', 'colourNames') if k in r},
                  # (what the editor offers for it: goods that run out, hours it keeps)
                  **({'stocks': True} if any(q.get('stock') for q in r['pieces']) else {}), **({'hours': True} if 'open' in r else {}),
                  # (drinks or sachets, warm to iced: the pieces with a clear close mesh, below)
                  **({'chills': True} if any(n in COLD for q in r['pieces'] for n in q.get('any', [q.get('piece')])) else {})})
    m, t = triangles(mid), sum(8 if 'cone' in q else 10 for q in r.get('far', []))
    say.append(f"{i:3} {rid:24} {r['family']:9} near {tri:5}  mid {m:4}  far {t:3}   {count} pieces, {bx[3]:.1f} x {bx[4]:.1f} x {bx[5]:.1f} m"
               + ('   OVER' if tri > 5000 or m > 650 or t > 30 else ''))
# (what people carry on their heads, drawn on them one by one: its near mesh, its glass, and the middle one for further off)
loads = {n: [*near[n], put(middle(n), 0), SET[pieces[n]['set']] if 'set' in pieces[n] else -1] for n in near if n.startswith('load-') or n == 'head-ring'}
for p in paints:
    colours += p

# ------------------------------------------------------------------ written
if faults:
    print('\n'.join(['FAULTS'] + faults))
    sys.exit(1)
head = bytearray(b'TRD1' + struct.pack('<IIII', len(meshes), len(recipe_rows), len(piece_rows), len(colours)))
for i, (m, f) in enumerate(zip(meshes, flags)):
    assert len(m[0]) < 65536
    casts = len(m[4])
    if f & 1:
        # (the painted drinks last, so that the shadow pass ends before them: those near throw shadows of their own, and past
        #  Quality.drinks a bottle's is under a texel. They were 57% of the triangles the stands put in that pass, 22 Dec 2026)
        tri = m[4].reshape(-1, 3)
        drinks = m[3][tri[:, 0], 1] > 127
        casts = 3 * int((~drinks).sum())
        meshes[i] = m = (*m[:4], np.concatenate([tri[~drinks], tri[drinks]]).reshape(-1))
        f = f if casts else f & ~1
    head += struct.pack('<IIII', len(m[0]), len(m[4]), f, casts)
for t in (recipe_rows, piece_rows):
    head += np.asarray(t, '<f4').tobytes()
head += np.asarray(colours, '<f4').tobytes()
body = bytearray()
for pos, nrm, uv, at, idx in meshes:
    n4 = np.zeros((len(pos), 4), np.int8)
    n4[:, :3] = np.round(np.clip(nrm, -1, 1) * 127)
    body += pos.astype('<f4').tobytes() + n4.tobytes() + np.round(np.clip(uv, 0, 1) * 65535).astype('<u2').tobytes() + at[:, :4].tobytes() + at[:, 4:].tobytes()
    body += idx.astype('<u2').tobytes()
    body += b'\0' * (-len(body) % 4)
# the drinks' places
known = json.loads((ROOT / 'src/render/tradeBottles.json').read_text())['drinks'] if SETS['sets'] else []
drink = {d['id']: k for k, d in enumerate(known)}
items, spans, places, heads = [], [], [], []
for ns in SETS['lists'].values():
    spans.append([len(items), len(ns)])
    items += [drink[n] for n in ns]
for n, ps in SETS['sets'].items():
    heads.append([len(places), len(ps), max(math.hypot(p[1], p[3]) for p in ps) + 0.05, PAINTED.get(n, -1), ROOFED.get(n, 0), LINED.get(n, 0), 0, 0])
    places += ps
body += b'SET1' + struct.pack('<IIII', len(spans), len(items), len(heads), len(places))
# (a mug's row has a bit over it: its handle is drawn by itself, wasm/accra-trade drinks.rs GRIP)
body += np.asarray(spans, '<f4').tobytes() + np.asarray([i | (256 if known[i].get('handle') else 0) for i in items], '<u4').tobytes() + np.asarray(heads, '<f4').tobytes() + np.asarray(places, '<f4').tobytes()
if known:
    assert len(items) < 256 and len(spans) < 128 and len(known) < 256
    look = np.zeros((15, max(len(spans), len(items), len(known)), 4), np.uint8)
    look[0, :len(spans), :2], look[1, :len(items), 0] = spans, items
    for n, parts in SETS['painted'].items():
        for k, c in enumerate(parts):
            look[2 + k, drink[n]] = (*rgb(c), 0 if n in SETS['cans'] else 160 if n in SETS['cloudy'] and k in (0, 4, 6) else 255)
    for n, two in SETS.get('labels', {}).items():
        look[9:15, drink[n]] = np.array(two, np.uint8).reshape(6, 4)
    body += b'SEE1' + struct.pack('<II', look.shape[1], look.shape[0]) + look.tobytes()
(OUT / 'trade.bin').write_bytes(bytes(head + body))
KINDS.write_text('{ "layers": %d, "loads": %s, "kinds": [\n  %s\n] }\n' % (len(layers), json.dumps(loads), ',\n  '.join(json.dumps(k, ensure_ascii=False) for k in kinds)))
print('\n'.join(say))
if lost:
    print('what holds these drinks has no room in the middle mesh (they hang in the air on Low and Medium):', *lost, sep='\n  ')
print(f"trade.bin {(OUT / 'trade.bin').stat().st_size // 1024} KB: {len(meshes)} meshes, {len(recipe_rows)} recipes, {len(piece_rows)} piece rows; {len(layers)} layers")

# ------------------------------------------------------------------ the pieces at arm's reach: a file of their own, with the same
# mesh layout and no tables; flag 4: a clear mesh, its place among the beads of water (u16x2) after its colours
CLOSE, close_layers = CACHE / 'hawkers/close', 0
if (CLOSE / 'pieces.json').exists():
    # (a near piece's own number first: 'swaps' is what wasm/accra-trade set_close takes)
    swaps, carried, cm = [], {}, []
    # (dough balls and nut cake, a few centimetres each: 9 to 14 thousand triangles a heap as they were made)
    HEAPS = ('load-bofrot', 'load-nkate', 'bofrot-heap')
    for name in json.loads((CLOSE / 'pieces.json').read_text()):
        # (a bottle row or a load the drinks have taken over has no use for its old close mesh)
        if name not in near or pieces[name].get('replace'):
            continue
        q, at = np.load(CLOSE / f'{name}.npz'), [-1, -1]
        # (thin panes, a seller's glass box, stay the near level's own glass mesh)
        solid, pane = part((q['p'], q['n'], q['t'], q['a'], q['i']), False), part((q['p'], q['n'], q['t'], q['a'], q['i']), True)
        if solid:
            solid = lean([solid], 0.001)[0] if name in HEAPS else solid
            at[0] = len(meshes) + len(cm)
            cm.append((*solid, None))
        if pane:
            at[1] = near[name][1]
        if 'ci' in q:
            at[1] = len(meshes) + len(cm)
            cm.append((q['cp'], q['cn'], q['ct'], q['ca'], q['ci'], q['cw']))
        swaps.append([*near[name], *at])
        if name in loads:
            carried[name] = at
    close_layers = len(list(CLOSE.glob('layer*_albedo.png')))
    head = bytearray(b'TRD1' + struct.pack('<IIII', len(cm), 0, 0, 0))
    body = bytearray()
    for pos, nrm, uv, at, idx, wet in cm:
        assert len(pos) < 65536
        head += struct.pack('<IIII', len(pos), len(idx), 0 if wet is None else 2 | 4, 0)
        n4 = np.zeros((len(pos), 4), np.int8)
        n4[:, :3] = np.round(np.clip(nrm, -1, 1) * 127)
        body += pos.astype('<f4').tobytes() + n4.tobytes() + np.round(np.clip(uv, 0, 1) * 65535).astype('<u2').tobytes() + at[:, :4].tobytes() + at[:, 4:].tobytes()
        if wet is not None:
            wet = wet - np.floor(wet.min(0))
            assert wet.max() < 16, 'the beads run past 16 tiles'
            body += np.round(wet / 16 * 65535).astype('<u2').tobytes()
        body += idx.astype('<u2').tobytes()
        body += b'\0' * (-len(body) % 4)
    (OUT / 'trade_close.bin').write_bytes(bytes(head + body))
    (ROOT / 'src/render/tradeClose.json').write_text(json.dumps({'swaps': swaps, 'loads': carried}) + '\n')
    print(*(q for q in say if q.startswith('taken down')), sep='\n')
    print(f"trade_close.bin {(OUT / 'trade_close.bin').stat().st_size // 1024} KB: {len(cm)} meshes of {len(swaps)} pieces, {sum(len(m[4]) for m in cm) // 3} triangles; {close_layers} layers")
if '--geo' in sys.argv or not layers:
    sys.exit()

# ------------------------------------------------------------------ the pictures
tmp = CACHE / 'pack'
tmp.mkdir(parents=True, exist_ok=True)
ENC = {'albedo': ['-q', '255', '-comp_level', '2', '-srgb'], 'small': ['-q', '255', '-comp_level', '2', '-srgb'], 'orm': ['-q', '255', '-comp_level', '2', '-linear'],
       'normal': ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '3.0', '-ktx2_zstandard_level', '18', '-linear', '-normal_map']}
# (the four are encoded side by side, each through the machine's queue, which lets two heavy jobs run at once)
jobs = []
sets = [('trade', kind, [(CACHE / fam / f"layer{n}_{'albedo' if kind == 'small' else kind}.png", {'albedo': 1024}.get(kind, 512)) for fam, n in layers]) for kind in ENC]
sets += [('close', kind, [(CLOSE / f'layer{k}_{kind}.png', 512 if kind == 'orm' else 1024) for k in range(close_layers)]) for kind in ('albedo', 'normal', 'orm') if close_layers]
for group, kind, sources in sets:
    enc = ENC[kind]
    files, h = [], hashlib.sha1(' '.join(enc).encode())
    for k, (src, size) in enumerate(sources):
        im = Image.open(src).convert('RGBA' if kind in ('albedo', 'small') else 'RGB')
        if kind == 'small':
            # (nothing is reflected there: metal keeps half its light, or clean steel comes out as white paint; 22 Dec 2026)
            keep = Image.open(src.with_name(src.name.replace('albedo', 'orm'))).convert('RGB').split()[2].resize(im.size, Image.BILINEAR).point([255 - round(m * 0.28) for m in range(256)])
            im = Image.merge('RGBA', [ImageChops.multiply(c, keep) for c in im.split()[:3]] + [im.split()[3]])
        if im.size != (size, size):
            # (colour and paint mask apart: resized as one, the colour is multiplied by the mask, and all that is not painted goes
            # black; Low and Medium, 19 Dec 2026)
            parts = [c.resize((size, size), Image.LANCZOS) for c in im.split()]
            im = Image.merge(im.mode, parts)
        f = tmp / f"{'close_' if group == 'close' else ''}{kind}{k}.png"
        im.save(f)
        h.update(f.read_bytes())
        files.append(str(f))
    out = OUT / (f'trade_close_{kind}.ktx2' if group == 'close' else 'trade_small.ktx2' if kind == 'small' else f'trade_{kind}.ktx2')
    stamp = tmp / f"{'close_' if group == 'close' else ''}{kind}.sha"
    if out.exists() and stamp.exists() and stamp.read_text() == h.hexdigest():
        print(f'{out.name}: as it was')
        continue
    # (one layer alone is written as a plain picture: two, so it is an array however few there are)
    if len(files) == 1:
        files *= 2
    jobs.append((out, stamp, h.hexdigest(), subprocess.Popen([sys.executable, str(ROOT / 'tools/trade/slot.py'), str(BASISU), '-ktx2', *enc, '-mipmap',
                                                              '-tex_array', *files, '-output_file', str(out)], stdout=subprocess.DEVNULL)))
failed = [out.name for out, _, _, p in jobs if p.wait()]
for out, stamp, sha, p in jobs:
    if not p.returncode:
        stamp.write_text(sha)
        print(f'{out.name}: {out.stat().st_size // 1024} KB')
if failed:
    sys.exit('not encoded: ' + ', '.join(failed))
