#!/usr/bin/env python3
"""Where a vehicle's designed inside shows from outside past its windows (a crack at a pillar, a lid's gap with nothing under it), over all of them.
  pipeline/.venv/bin/python tools/npc/insideleaks.py [--full] [--step=.008] [vehicle...]     --full: the player's car's inside, not the street's
Reads what insidepack.mjs wrote. A line a vehicle, the worst first: how much shows, then the places [ahead, up, right] with their rays, the part, and the side looked from (degrees round/up)."""
import json, os, struct, subprocess, sys, tempfile
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); V = f'{ROOT}/public/data/v1/npc/'
only = {a for a in sys.argv[1:] if a[0] != '-'}; full = '--full' in sys.argv; step = next((a[7:] for a in sys.argv if a.startswith('--step=')), '.008')
cars = [m for m in json.load(open(V + 'vehicles.json'))['models'] if m and (m.get('car') or {}).get('light') and (not only or m['name'] in only)]


def part(d, r, i=None, end=None):
    i = i or r; n = end or i['ni']; k = np.frombuffer(d, np.uint32 if r['nv'] > 65535 or i.get('i32') else np.uint16, n, i['i']).astype(np.uint32)
    return struct.pack('<2I', r['nv'], n) + d[r['v']:r['v'] + r['nv'] * 24] + k.tobytes()


with tempfile.NamedTemporaryFile(suffix='.bin') as t:
    t.write(struct.pack('<I', len(cars)))
    for m in cars:
        c = m['car']; near = open(f"{V}cars/{m['name']}.bin", 'rb').read(); f = c['full'] if full else c['light']; ins = open(f"{V}cars/{m['name']}.in.bin", 'rb').read() if full else near; n = m['name'].encode()
        # (shut: what is drawn always, not the bay's and the boot's, which are there with their lids up)
        t.write(struct.pack('<I', len(n)) + n + part(near, c['body']) + part(ins, f, None, f['ends'][0]))
    t.flush(); r = subprocess.run(['cargo', 'run', '-q', '--release', '--example', 'leaks', '--', t.name, step], cwd=f'{ROOT}/wasm/accra-cabin', text=True); sys.exit(r.returncode)
