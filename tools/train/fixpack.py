"""The toilets' fittings for wasm/accra-train (station.rs `fixes`, `leaves`): the steps chosen of tools/train/fixtures.py's parts (tools/models/stepdown.mjs), as tools/train/gate.py does the gate's: welded,
their normals made again with a crease, in the station's axes (x across, y out from the wall, z up).

  uv run --offline --no-project --with numpy python tools/train/fixpack.py pipeline/cache/train/fix    -> wasm/accra-train/src/fix/*.bin"""
import struct
import sys
from pathlib import Path
import numpy as np
IN, OUT = Path(sys.argv[1]), Path('wasm/accra-train/src/fix'); OUT.mkdir(exist_ok=True)
# (near, far, the crease in degrees)
STEPS = {'pan': (2400, 500, 50), 'seat': (1200, 300, 50), 'flush': (460, 120, 30), 'holder': (760, 320, 40), 'paper': (300, 120, 40), 'basin': (1200, 250, 40), 'tap': (600, 160, 30), 'urinal': (900, 280, 50), 'lockin': (460, 0, 35), 'lockout': (560, 0, 30), 'slot': (380, 0, 35),
         'soapcase': (340, 220, 35), 'soapbase': (650, 160, 35), 'towelcase': (340, 220, 35), 'towelbase': (1000, 240, 35), 'bincase': (500, 160, 40), 'binbase': (650, 160, 35), 'drylid': (160, 80, 35), 'drybase': (140, 80, 35)}
for name, (near, far, crease) in STEPS.items():
    for tag, step in (('', near), ('_far', far)):
        if not step:
            continue
        b = (IN / f'{name}_{step}.bin').read_bytes(); nv, ni = struct.unpack('<II', b[4:12])
        p = np.frombuffer(b, '<f4', nv * 3, 12).reshape(-1, 3); t = np.frombuffer(b, '<u4', ni, 12 + nv * 32).reshape(-1, 3)
        key, inv = np.unique(np.round(p * 20000).astype(int), axis=0, return_inverse=True); p = key / 20000.; t = inv.reshape(-1)[t]
        t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 2] != t[:, 0])]; p = np.c_[-p[:, 0], p[:, 2], p[:, 1]]
        q = p[t]; f = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); area = np.linalg.norm(f, axis=1); keep = area > 1e-12; t, f, area = t[keep], f[keep], area[keep]; f = f / area[:, None]
        # (each corner's share by its angle: a sliver says little)
        q = p[t]; e = [q[:, 1] - q[:, 0], q[:, 2] - q[:, 1], q[:, 0] - q[:, 2]]; e = [x / np.linalg.norm(x, axis=1)[:, None] for x in e]
        ang = np.arccos(np.clip(np.stack([-(e[0] * e[2]).sum(1), -(e[1] * e[0]).sum(1), -(e[2] * e[1]).sum(1)], 1), -1, 1))
        of = [[] for _ in p]
        for k, c in enumerate(t):
            for j, v in enumerate(c): of[v].append((k, ang[k, j] * area[k] ** .5))
        seen, out, idx = {}, [], []
        for k, c in enumerate(t):
            for v in c:
                n = sum(f[j] * w for j, w in of[v] if f[j] @ f[k] > np.cos(np.radians(crease))); n = n / np.linalg.norm(n)
                a = (v, *np.round(n * 60).astype(int))
                if a not in seen: seen[a] = len(out); out.append([*p[v], *n])
                idx.append(seen[a])
        (OUT / f'{name}{tag}.bin').write_bytes(struct.pack('<II', len(out), len(idx)) + np.array(out, '<f4').tobytes() + np.array(idx, '<u2').tobytes()); print(name + tag, len(t), 'triangles', len(out), 'corners')
