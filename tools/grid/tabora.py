"""Tabora No. 2 (Station 'S' Kwashieman, ECG 33/11 kV) put on its plot in the city: world.json gets the substation, its walls, gates and
gravel (the game's own, filed under it), the plot graded, and what the city's data had there taken out. Run again it replaces its own.
tools/grid/tabora.json: the yard as src/render/grid/tabora.ts gives it for the plot, and the natural ground at the terrain's lattice.
The levels are an estimate (nothing measured gives them): the switchyard falls 1.4 % along it and 1.2 % across, near the natural ground's middle.

    pipeline/.venv/bin/python tools/grid/tabora.py [--write]"""
import base64, json, os, sys
from pathlib import Path
import numpy as np
from shapely.geometry import Point, Polygon

ROOT = Path(__file__).resolve().parents[2]
D = json.loads((ROOT / 'tools/grid/tabora.json').read_text())
ID, X0, Y0, Q, N = 'tabora-2', -4525.8, -545.0, 500 / 128, 128
uv = lambda x, y: ((x - X0) * .6756 + (y - Y0) * .7373, -(x - X0) * .7373 + (y - Y0) * .6756)
on = lambda u, v: [round(X0 + .6756 * u - .7373 * v, 2), round(Y0 + .7373 * u + .6756 * v, 2)]
PLOT = Polygon([(-45, 20.5), (9, 20.3), (27, 18.8), (43, 3.2), (43, -11.4), (42.6, -16), (30, -15.8), (29, -13.5), (16, -12.5), (-33, -9.6), (-35, -9), (-40, -1.5), (-43.5, 8)])
smooth = lambda t: (lambda c: c * c * (3 - 2 * c))(min(1.0, max(0.0, t)))


def level(u, v, natural):
    z = float(np.interp(u, [-33, 10, 20, 34, 43], [51.4, 52.0, 53.0, 53.2, 53.9])) - .012 * v
    return z + (natural - z) * max(smooth((-33 - u) / 12), smooth((u - 40) / 6))


def sculpt():
    n, H, tiles, most = D['n'], np.array(D['H'], float).reshape(D['n'], -1) / 100, {}, [0, 0]
    for b in range(n):
        for a in range(n):
            i, j = D['i0'] + a, D['j0'] + b
            u, v = uv(-20000 + i * Q, -10000 + j * Q)
            w = 1 - smooth((PLOT.distance(Point(u, v)) - .8) / 6)
            if w <= 0: continue
            dz = w * (level(u, v, H[b, a]) - H[b, a])
            most = [min(most[0], dz), max(most[1], dz)]
            for ci in {i // N, (i - 1) // N}:
                for cj in {j // N, (j - 1) // N}:
                    li, lj = i - ci * N, j - cj * N
                    if 0 <= li <= N and 0 <= lj <= N: tiles.setdefault(f'{ci},{cj}', np.zeros((N + 1, N + 1), np.int16))[lj, li] = round(dz * 100)
    print('ground moved', [round(m, 2) for m in most], 'm; tiles', list(tiles))
    return {'id': f'{ID}:ground', 'name': 'Tabora No. 2: graded plot', 'tool': 'sculpt.flatten', 'visible': True,
            'tiles': {k: base64.b64encode(t.astype('<i2').tobytes()).decode() for k, t in tiles.items() if t.any()}}


def block(d, x, y): return d['blocks'].setdefault(f'{int((x + 20000) // 500)},{int((y + 10000) // 500)}', {})


def lay(d):
    d['substations'] = [s for s in d.get('substations', []) if s['id'] != ID] + [{'id': ID, **D['rec']}]
    for b in d['blocks'].values():
        for k in ('walls', 'gates', 'surfaces'):
            if k in b and 'added' in b[k]:
                b[k]['added'] = [r for r in b[k]['added'] if r.get('yard') != ID]
                if not b[k]['added']: del b[k]['added']
                if not b[k]: del b[k]
    for w in D['walls']:
        w = {**w, 'pts': [[round(x, 2), round(y, 2)] for x, y in w['pts']], 'yard': ID}
        block(d, *w['pts'][0]).setdefault('walls', {}).setdefault('added', []).append(w)
    for g in D['gates']:
        g = {**g, 'x': round(g['x'], 2), 'y': round(g['y'], 2), 'yard': ID}
        block(d, g['x'], g['y']).setdefault('gates', {}).setdefault('added', []).append(g)
    for name, mat, ring in (('Gravel', 15, [(-44.6, 20.3), (9, 20.1), (11, 19.9), (10.4, -12), (-33, -9.4), (-34.9, -8.8), (-39.8, -1.4), (-43.2, 8)]), ('Concrete drive', 4, [(11.6, -4), (11.4, -11.6), (29.2, -12.6), (42.8, -11.2), (42.8, -4.2), (29, -4)])):
        pts = [on(*p) for p in ring]
        block(d, *pts[0]).setdefault('surfaces', {}).setdefault('added', []).append({'id': f'{ID}-{name.split()[0].lower()}', 'rings': [pts], 'mat': mat, 'name': name, 'yard': ID})
    # the city's footprints of the control building and the gatehouse (the yard has its own), a neighbour's house 1.5 m into the yard moved
    # back to its side of the wall, and two compound walls made up across the plot
    block(d, -4548.3, -560.3).setdefault('buildings', {})['ob@-4548.3,-560.3'] = {'hidden': True}
    block(d, -4490.4, -523.2).setdefault('buildings', {})['ob@-4490.4,-523.2'] = {'hidden': True}
    block(d, -4533.8, -518.0).setdefault('buildings', {})['ob@-4533.8,-518.0'] = {'dx': -1.33, 'dy': 1.22}
    # (and the two made up across the open ground before the gate: Street View, Sept 2024)
    for b, i in (('30,18', '148'), ('30,18', '384'), ('31,18', '224'), ('31,19', '154')): d['blocks'].setdefault(b, {}).setdefault('walls', {}).setdefault('edits', {})[i] = {'hidden': True}
    s = d.setdefault('sculpt', {}).setdefault('layers', [])
    s[:] = [sculpt()] + [l for l in s if l['id'] != f'{ID}:ground']


if __name__ == '__main__':
    W = ROOT / 'public/edits/world.json'
    txt = W.read_text(); d = json.loads(txt)
    lay(d)
    print('blocks:', {k: list(v) for k, v in d['blocks'].items() if k in ('30,18', '31,18')})
    if '--write' in sys.argv:
        t = W.with_suffix('.tmp-tabora'); t.write_text(json.dumps(d, indent=1, ensure_ascii=False) + ('\n' if txt.endswith('\n') else ''))
        if W.read_text() != txt: t.unlink(); sys.exit('world.json changed meanwhile: run again')
        os.replace(t, W); print('written')
