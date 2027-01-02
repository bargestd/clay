"""The sounds table's data (playground/sounds.html), made again after the physics, its materials or the bank change:

    cd pipeline && uv run python ../tools/sound/table.py

src/sound/table/heard.json: what is heard of every thing struck by every striker at three speeds, dropped on three grounds, and of a
foot on every ground, by the engine itself (wasm/accra-phys/src/matter/tests.rs sounds_table). src/sound/table/clips.json: which
recording each clip of the bank was cut from, and whose. Then node tools/sound/tablecheck.mjs.
"""
import json
import os
import subprocess

import bank

OUT = bank.ROOT / 'src/sound/table'
subprocess.run(['cargo', 'test', '--release', '--lib', 'sounds_table', '--', '--ignored'], cwd=bank.ROOT / 'wasm/accra-phys', check=True,
               env={**os.environ, 'SOUNDS': str(OUT / 'heard.json')})
src = {s['id']: s for s in json.loads((bank.ROOT / 'tools/sound/sources.json').read_text())}
clips = {c[0]: c[1] for c in [*bank.LOOPS, *bank.RUNS, *bank.SHOTS]}
used = {i: {k: src[i][k] for k in ('title', 'user', 'licence', 'page')} for i in sorted(set(clips.values()))}
(OUT / 'clips.json').write_text(json.dumps({'clips': clips, 'sources': used}, ensure_ascii=False, separators=(',', ':')) + '\n')
print(len(clips), 'clips from', len(used), 'recordings')
