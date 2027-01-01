"""What of the plane's inside stands out through its hull:  python tools/airport/planepoke.py   (each mesh's corners cast sideways, from the middle line, against the shell's own triangles)"""
import json, struct, sys
import numpy as np
P = 'public/models/planes/'
def read(f, size):
    b = open(P + f, 'rb').read(); n = struct.unpack('<I', b[4:8])[0]; return b, json.loads(b[8:8 + n]), 8 + n
b, h, o = read('crj-shell.bin', 20); l = h['levels'][0]; o += l['at']
a = np.frombuffer(b, np.uint8, l['corners'] * 20, o).reshape(-1, 20); p = a[:, :12].copy().view(np.float32).astype(float); part = a[:, 15]
i = np.frombuffer(b, np.uint16, l['indices'], o + l['corners'] * 20).reshape(-1, 3); i = i[(part[i] == 0).all(1)]; T = p[i]
def edge(y, z, s):
    """how far out the hull is at a height and a place along it"""
    A, B, C = T[:, 0], T[:, 1], T[:, 2]; d = (B[:, 1] - A[:, 1]) * (C[:, 2] - A[:, 2]) - (C[:, 1] - A[:, 1]) * (B[:, 2] - A[:, 2]); d = np.where(abs(d) < 1e-12, 1e-12, d)
    u = ((y - A[:, 1]) * (C[:, 2] - A[:, 2]) - (C[:, 1] - A[:, 1]) * (z - A[:, 2])) / d; v = ((B[:, 1] - A[:, 1]) * (z - A[:, 2]) - (y - A[:, 1]) * (B[:, 2] - A[:, 2])) / d
    x = A[:, 0] + u * (B[:, 0] - A[:, 0]) + v * (C[:, 0] - A[:, 0]); x = x[(u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)] * s; return x.max() if len(x) else 0.0
b, h, o = read('crj-inside.bin', 24); bad = 0
for m in h['meshes']:
    if m['name'] not in ('cabin', 'deck'): continue
    c = np.frombuffer(b, np.uint8, m['corners'] * 24, o + m['at']).reshape(-1, 24); q = np.unique(c[:, :12].copy().view(np.float32).round(3), axis=0).astype(float); col = {}
    out = []
    for x, y, z in q:
        e = edge(y, z, 1 if x >= 0 else -1)
        if abs(x) > e + 0.001: out.append((abs(x) - e, x, y, -z))
    out.sort(reverse=True); bad += len(out); print(m['name'], len(q), 'places,', len(out), 'outside the hull')
    for v in out[:: max(1, len(out) // 14)]: print('   %.3f m out at x %.2f, up %.2f, aft %.2f' % v)
sys.exit(1 if bad else 0)
