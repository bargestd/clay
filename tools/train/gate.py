"""The station's gate cabinet for wasm/accra-train (station.rs `gates`): one cabinet of KreatiViz 3D's "Access Control Gates / Barriers" (CC BY 4.0), after the remesher
(pipeline/cache/train/gate, tools/models/stepdown.mjs: 2,472 triangles to 360, 0.4 mm off at most), welded, its normals made again with a crease of 35 degrees.

  uv run --offline --no-project --with numpy python tools/train/gate.py pipeline/cache/train/gate/gate_360.bin

Out: wasm/accra-train/src/gate.bin: corners, indices (u32 each), then a corner's place and normal (f32 x 6, the station's axes: x across, y along the lane, z up), then u16 indices."""
import struct
import sys
import numpy as np
b = open(sys.argv[1], 'rb').read(); nv, ni = struct.unpack('<II', b[4:12])
p = np.frombuffer(b, '<f4', nv * 3, 12).reshape(-1, 3); t = np.frombuffer(b, '<u4', ni, 12 + nv * 32).reshape(-1, 3)
key, inv = np.unique(np.round(p * 5000).astype(int), axis=0, return_inverse=True); p = key / 5000.; t = inv.reshape(-1)[t]
t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 2] != t[:, 0])]; p = np.c_[p[:, 0], -p[:, 2], p[:, 1]]
q = p[t]; f = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); area = np.linalg.norm(f, axis=1); f = f / area[:, None]
vol = (np.cross(q[:, 0], q[:, 1]) * q[:, 2]).sum() / 6; print('volume', vol); assert vol > 0
of = [[] for _ in p]
for k, c in enumerate(t):
    for v in c: of[v].append(k)
seen, out, idx = {}, [], []
for k, c in enumerate(t):
    for v in c:
        n = sum(f[j] * area[j] for j in of[v] if f[j] @ f[k] > np.cos(np.radians(35))); n = n / np.linalg.norm(n)
        a = (v, *np.round(n * 100).astype(int))
        if a not in seen: seen[a] = len(out); out.append([*p[v], *n])
        idx.append(seen[a])
open('wasm/accra-train/src/gate.bin', 'wb').write(struct.pack('<II', len(out), len(idx)) + np.array(out, '<f4').tobytes() + np.array(idx, '<u2').tobytes()); print(len(t), 'triangles', len(out), 'corners')
