"""Kobina's baggage belt (tools/airport/beltsplit.py), after the remesher (tools/models/stepdown.mjs), for the claim hall: its plate, bend, foot and bolt in two levels each. The look is two plain stuffs
(black rubber, brushed steel), so no picture is sent; undersides nobody can see (a plate's, a foot's) are left out.
   python -I tools/airport/beltpack.py pipeline/cache/airport/belt public/models/airport/belt.bin
out: 'DSK1' as deskpack.py writes it; its levels in order: plate, bend, foot, bolt, near; then the same, light"""
import struct, sys
from pathlib import Path
import numpy as np
D, OUT = Path(sys.argv[1]), Path(sys.argv[2]); SATIN, RUBBER, BRUSHED = 15, 47, 51
out = [b'DSK1', struct.pack('<I', 8)]
for name, c in (('plate', 150), ('bend', 1500), ('foot', 220), ('bolt', 120), ('plate', 70), ('bend', 520), ('foot', 100), ('bolt', 44)):
    b = (D / f'{name}_{c}.bin').read_bytes(); n, k = struct.unpack('<II', b[4:12]); P = np.frombuffer(b, '<f4', n * 3, 12).reshape(-1, 3).astype(float); I = np.frombuffer(b, '<u4', k, 12 + n * 32).reshape(-1, 3)
    _, first, inv = np.unique((P * 20000).round().astype(int), axis=0, return_index=True, return_inverse=True); P = P[first]; I = inv.ravel()[I]
    x = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); area = np.linalg.norm(x, axis=1); ok = area > 1e-10; I, x, area = I[ok], x[ok], area[ok]; fn = x / area[:, None]
    mid = P[I].mean(1); keep = np.ones(len(I), bool)
    if name in ('plate', 'foot'): keep = ~((fn[:, 1] < -0.9) & (mid[:, 1] < P[:, 1].min() + (0.03 if name == 'plate' else 0.004)))
    # normals of our own: smooth over what turns less than 38 degrees
    at = [[] for _ in P]
    for t, q in enumerate(I):
        for v in q: at[v].append(t)
    N = np.zeros((len(I), 3, 3))
    for t, q in enumerate(I):
        for e, v in enumerate(q):
            s = [u for u in at[v] if fn[u] @ fn[t] > 0.79]; w = (x[s]).sum(0); N[t, e] = w / np.linalg.norm(w)
    col = np.zeros((len(I), 4)); steel = [134, 138, 144, BRUSHED]; black = [40, 41, 44, RUBBER]
    r = np.hypot(mid[:, 0], mid[:, 2]); deck = (mid[:, 1] > 0.57) & (mid[:, 1] < 0.59)
    col[:] = black if name == 'plate' else steel
    if name == 'foot': col[mid[:, 1] < 0.037] = [30, 30, 32, SATIN]
    if name == 'bend': col[deck & (np.abs(fn[:, 1]) > 0.9)] = [24, 24, 26, SATIN]
    pos, nrm, cf = P[I][keep].reshape(-1, 3), N[keep].reshape(-1, 3), np.repeat(col[keep], 3, 0)
    key = np.concatenate([np.round(pos * 20000), np.round(nrm * 60), cf], 1); _, f, i = np.unique(key, axis=0, return_index=True, return_inverse=True); i = i.ravel(); nn = np.zeros((len(f), 4), np.int8); nn[:, :3] = np.round(nrm[f] * 127)
    out += [struct.pack('<II', len(f), len(i)), pos[f].astype('<f4').tobytes(), nn.tobytes(), cf[f].astype(np.uint8).tobytes(), i.astype('<u4').tobytes()]; print(name, c, '->', len(i) // 3, 'triangles', len(f), 'corners', pos.min(0).round(3), pos.max(0).round(3))
OUT.write_bytes(b''.join(out)); print(OUT.stat().st_size, 'bytes')
