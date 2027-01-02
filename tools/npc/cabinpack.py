#!/usr/bin/env python3
"""The bodies handed to the interiors' kit outside the page (wasm/accra-cabin examples/plan.rs): each one's game level with its designated panels, and what its record says of it.
  pipeline/.venv/bin/python tools/npc/cabinpack.py <folder>     writes <folder>/<vehicle>.bin
A file: how many vertices, corners, numbers, doors' numbers (u32 x 4); the numbers (f32): its cabin's box 7, its driver's hip 3, its wheel 7 (0: it has none), how long; a door a 5: which, its side,
whether it slides, its window's foot, 0; the vertices, 24 bytes each; the corners, u32"""
import json, os, struct, sys
import numpy as np
V = f'{os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))}/public/data/v1/npc/'

if __name__ == '__main__':
    J = json.load(open(V + 'vehicles.json')); D = json.load(open(V + 'vehicles0d.json')); f = open(V + 'vehicles0d.bin', 'rb')
    for m in J['models']:
        g = D.get(m['name'])
        if not g or not g.get('panels') or not m.get('cabin'): continue
        f.seek(g['v']); v = f.read(g['nv'] * 24); f.seek(g['i']); wide = g.get('i32') or g['nv'] > 65535; i = np.frombuffer(f.read(g['ni'] * (4 if wide else 2)), np.uint32 if wide else np.uint16).astype(np.uint32)
        was = (m.get('car') or {}).get('was') or {**m['cabin'], 'wheel': (m.get('grips') or {}).get('wheel')}    # (as they were found, before insidepack.mjs put the planned ones in their place)
        k = [*was['box'], *was['seat'], *(was.get('wheel') or [0] * 7), m['len']]
        d = [x for j, q in enumerate(g['panels'][:4]) if any(q) for x in (j // 2, 1 if j % 2 else -1, 1 if q[0] == 1 else 0, q[8], 0)]
        open(f"{sys.argv[1]}/{m['name']}.bin", 'wb').write(struct.pack('<4I', g['nv'], g['ni'], len(k), len(d)) + np.array(k, np.float32).tobytes() + np.array(d, np.float32).tobytes() + v + i.tobytes())
