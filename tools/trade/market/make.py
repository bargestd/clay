"""The market family's pieces, all of them (docs/worklog/markets-market.md), 19 Dec 2026.

  uv run --no-project --with numpy --with pillow --with scipy python tools/trade/market/make.py [hard produce beds sheds]   (fish.py is made with the beds: one layer)
"""
import importlib
import json
import sys
import time

from kit import OUT, PIECES
from common import check

ALL = ['hard', 'produce', 'beds', 'sheds']
want = sys.argv[1:] or ALL
OUT.mkdir(parents=True, exist_ok=True)
f = OUT / 'pieces.json'
old = json.loads(f.read_text()) if f.exists() else []
for name in want:
    t = time.time()
    n = len(PIECES)
    layers = importlib.import_module(name).build()
    for layer in layers if isinstance(layers, (list, tuple)) else [layers]:
        layer and layer.save()
    for p in PIECES[n:]:
        p['part'] = name
    print(f'-- {name}: {len(PIECES) - n} pieces, {time.time() - t:.0f} s')
if set(want) >= set(ALL):
    import bake
    bake.run({k: importlib.import_module(n).L for k, n in enumerate(ALL)})
else:
    print('!! the heaps\' middle forms are baked by a whole run only: run it with no part named before handing over')
keep = [p for p in old if p.get('part') not in want and p['name'] not in {q['name'] for q in PIECES}]
f.write_text(json.dumps(keep + PIECES, indent=1))
assert check('market')
