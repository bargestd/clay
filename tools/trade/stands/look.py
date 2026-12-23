"""Several pictures of the stands' pieces in one Blender (tools/trade/render.py run again for each; as tools/trade/market/look.py), 19 Dec 2026.

  python3 tools/trade/slot.py /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/trade/stands/look.py -- <out folder> "piece,piece|front high|--a=#1f5fae" ...
      --from=<folder> first: pieces out of another folder than the family's (assemble.py's whole stands)
"""
import sys
import time
from pathlib import Path

R = Path(__file__).resolve().parents[1] / 'render.py'
code = compile(R.read_text(), str(R), 'exec')
a = sys.argv[sys.argv.index('--') + 1:]
fam = 'stands'
if a[0].startswith('--from='):
    fam = a.pop(0)[7:]
for job in a[1:]:
    pieces, views, *opts = job.split('|')
    more = opts[0].split() if opts else []
    for v in views.split():
        t = time.time()
        name = pieces.split(',')[0] + (f'+{pieces.count(",")}' if ',' in pieces else '')
        out = f'{a[0]}/{name}{"-mid" if "--mid" in more else ""}-{v}.png'
        sys.argv = ['x', '--', fam, out, pieces, f'--view={v}', *more]
        exec(code, {'__file__': str(R), '__name__': '__main__'})
        print('LOOK', out, f'{time.time() - t:.0f} s', flush=True)
