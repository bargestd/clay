"""The fences round the city's telecom masts: one of the game's own drawn chain-link fences each, filed under its mast
(world.json blocks[].walls.added, WallLine.mast). The same fence the editor puts round a mast placed by hand:
src/editor/mastFence.ts (OUT, H, GATE, the ring and the options: keep the two the same).

  python3 tools/masts/fences.py [--write]     lays one round every ground mast (`tel-`) that has a compound and no fence
tools/masts/sites.py --write runs it after it has placed the masts.
"""
import json, math, os, re, shutil, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT, H, GATE, GREEN, CHAIN = 0.09, 2.2, 1.2, '#03190e', 12


def yards():
    """half of each kind's compound (m), as the game has it (src/render/gameProps.ts MAST_KINDS, MAST_YARD)"""
    t = (ROOT / 'src/render/gameProps.ts').read_text()
    kinds = re.findall(r"\['(\w+)', '", t[t.index('const MAST_KINDS'):t.index('const MAST_YARD')])
    half = [float(v) for v in re.search(r'const MAST_YARD = \[([^\]]+)\]', t).group(1).split(',')]
    assert len(kinds) == len(half), (len(kinds), len(half))
    return dict(zip(kinds, half))


def fence(m, half, frame):
    h = half * m['scale'][0] + OUT
    c, s = math.cos(m['turn']), math.sin(m['turn'])
    pts = [[round(m['x'] + u * c - v * s, 2), round(m['y'] + u * s + v * c, 2)] for u, v in [(-h, -h), (-h, h), (h, h), (h, -h), (-h, -h)]]
    x0, y0, size = frame
    key = f"{math.floor((pts[0][0] - x0) / size)},{math.floor((pts[0][1] - y0) / size)}"
    return key, dict(id=f"{m['id']}-fence", pts=pts, h=H, mat=CHAIN, colour=GREEN, rails=False, gate=GATE, gateAt=round(7 * h, 2), barb=3, name='Mast fence', mast=m['id'])


def lay(d):
    """the fences into the world's edits; how many"""
    man = json.load(open(ROOT / 'public/data/v1/manifest.json'))
    f = man.get('frame', man)
    frame = (f['detail'][0], f['detail'][1], f['chunk'])
    half = yards()
    ids = {a['id'] for a in d.get('assets', [])}
    blocks = d['blocks']
    # (a fence of a mast of the city's that is gone goes with it)
    for k in list(blocks):
        w = blocks[k].get('walls', {})
        if 'added' not in w: continue
        kept = [a for a in w['added'] if not (a.get('mast', '').startswith('tel-') and a['mast'] not in ids)]
        if len(kept) == len(w['added']): continue
        if kept: w['added'] = kept
        else: del w['added']
        if not w: del blocks[k]['walls']
        if not blocks[k]: del blocks[k]
    has = {a['mast'] for b in blocks.values() for a in b.get('walls', {}).get('added', []) if 'mast' in a}
    n = 0
    for m in d.get('assets', []):
        kind = m['asset'].split('/')[-1]
        if not m['id'].startswith('tel-') or m['id'] in has or half.get(kind, 0) <= 0 or m['dz'] != 0 or m.get('mast', {}).get('yard') is False: continue
        key, w = fence(m, half[kind], frame)
        blocks.setdefault(key, {}).setdefault('walls', {}).setdefault('added', []).append(w)
        n += 1
    return n


if __name__ == '__main__':
    W = ROOT / 'public/edits/world.json'
    txt = W.read_text(); d = json.loads(txt)
    n = lay(d)
    print(n, 'fences')
    if '--write' in sys.argv and n:
        shutil.copy(W, ROOT / 'pipeline/cache/masts/world-before-fences.json')
        t = W.with_suffix('.tmp-fences'); t.write_text(json.dumps(d, indent=1, ensure_ascii=False) + ('\n' if txt.endswith('\n') else ''))
        if W.read_text() != txt: t.unlink(); sys.exit('world.json changed meanwhile: run again')
        os.replace(t, W); print('written')
