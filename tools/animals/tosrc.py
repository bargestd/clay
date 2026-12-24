"""Each rigged or extracted model as the remesher reads it (work/<id>_src.bin, its pictures raw), at 1:1.
  uv run --no-project --with pillow --with numpy python -I tools/animals/tosrc.py <work dir> <id> ..."""
import json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image
W = Path(sys.argv[1])
for m in sys.argv[2:]:
    z = np.load(W / f'{m}_rig.npz'); pics = json.loads((W / f'{m}.json').read_text())['pics']
    uv = z['uv'].copy(); uv[:, 1] = 1 - uv[:, 1]   # rows from the top, as glTF
    (W / f'{m}_src.bin').write_bytes(b'ACS1' + struct.pack('<II', len(z['pos']), len(z['tri'])) + z['pos'].astype('<f4').tobytes() + uv.astype('<f4').tobytes() + z['tri'].astype('<u4').tobytes() + z['mat'].astype('<u4').tobytes())
    for k, p in enumerate(pics):
        cl = W / f'{m}_{k}_clean.png'
        c = Image.open(cl if cl.exists() else W / p['color']).convert('RGBA') if p['color'] else Image.new('RGBA', (4, 4), tuple(int(255 * x ** (1 / 2.2)) for x in p['base'][:3]) + (255,))
        n = Image.open(W / p['normal']).convert('RGBA') if p['normal'] else Image.new('RGBA', (4, 4), (128, 128, 255, 255))
        o = Image.open(W / p['rough']).convert('RGBA') if p['rough'] else Image.new('RGBA', (4, 4), (255, 200, 0, 255))
        for q, i in (('albedo', c), ('normal', n), ('orm', o)):
            s = max(i.size); i = i if i.size == (s, s) else i.resize((s, s)); (W / f'{m}_{q}{k}.rgba').write_bytes(np.asarray(i).tobytes())
