"""Several pictures of the family's pieces in one Blender (tools/trade/render.py run again for each), 19 Dec 2026.

  python3 tools/trade/slot.py /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/trade/market/look.py -- <out folder> "piece,piece|front high|--a=#1f5fae" ...
"""
import sys
from pathlib import Path

R = Path(__file__).resolve().parents[1] / 'render.py'
code = compile(R.read_text(), str(R), 'exec')
a = sys.argv[sys.argv.index('--') + 1:]
for k, job in enumerate(a[1:]):
    pieces, views, *opts = job.split('|')
    for v in views.split():
        name = pieces.split(',')[0] + (f'+{pieces.count(",")}' if ',' in pieces else '')
        more = [o for o in (opts[0].split() if opts else [])]
        sys.argv = ['x', '--', 'market', f'{a[0]}/{name}{"-mid" if "--mid" in more else ""}-{v}.png', pieces, f'--view={v}', *more]
        exec(code, {'__file__': str(R), '__name__': '__main__'})
