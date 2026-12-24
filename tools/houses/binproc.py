"""The waste bins' pieces made in code (src/render/wasteBins.ts), none of Kobina's models being one of them:

  drum    the painted oil-drum bin of Accra's roadsides, shops and yards: a 200 L steel drum (584 mm across, 880 mm
          high, two rolling hoops, the lid cut out, the rim left). Painted in
          the shader (a uniform paint, rust by age); no texture.
The rubbish (the skip's fill, the heap of bags, what is in a drum) is tools/houses/refuse.py's since 17 Dec 2026, at the
near and middle levels; here only the heap's far form is left.

The drum at two levels (near, mid), and the drum and heap far (eight-sided, 24 and 40 triangles). Vertex colours carry the look (bag colours, refuse, the drum's inside dark) and a
gloss (polythene shines); the drum's outside is "paint" (the shader's paint colour). Out, in pipeline/cache/bins:

  <name>_<level>.bin   "BNP1", u32 vertices, u32 indices, float32 positions xyz, normals xyz, u8 r g b, u8 kind (1 the
                       paint, 2 the colour as it is), u8 gloss (0..255), u8 occlusion, 2 bytes padding, u32 indices

  uv run --no-project --with numpy python tools/houses/binproc.py
"""
import struct
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'pipeline/cache/bins'
OUT.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(1214)


class Mesh:
    def __init__(self):
        self.p, self.c, self.i = [], [], []      # positions, (r, g, b, kind, gloss, occ), triangles

    def add(self, pos, col, tris):
        o = len(self.p)
        self.p += [tuple(map(float, q)) for q in pos]
        self.c += col if isinstance(col, list) else [col] * len(pos)
        self.i += [(a + o, b + o, c + o) for a, b, c in tris]

    def normals(self):
        P = np.array(self.p, np.float64); n = np.zeros_like(P)
        for a, b, c in self.i:
            f = np.cross(P[b] - P[a], P[c] - P[a]); n[a] += f; n[b] += f; n[c] += f
        L = np.linalg.norm(n, axis=1, keepdims=True); L[L == 0] = 1
        return n / L

    def write(self, name):
        n = self.normals()
        with open(OUT / f'{name}.bin', 'wb') as f:
            f.write(b'BNP1' + struct.pack('<II', len(self.p), len(self.i) * 3))
            for q in self.p: f.write(struct.pack('<3f', *q))
            for q in n: f.write(struct.pack('<3f', *q))
            for r, g, b, k, gl, oc in self.c: f.write(struct.pack('<6B2x', r, g, b, k, gl, oc))
            for t in self.i: f.write(struct.pack('<3I', *t))
        print(f'{name}: {len(self.i)} triangles, {len(self.p)} vertices')


def lathe(m, prof, seg, col_of):
    """a surface of revolution: prof a list of (radius, height) from bottom up, its own vertices a ring (hard edges
    between rings where two points repeat)"""
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    pos, cols, tris = [], [], []
    for k, (r, y) in enumerate(prof):
        for t in a:
            pos.append((r * np.cos(t), y, r * np.sin(t))); cols.append(col_of(k, r, y))
    for k in range(len(prof) - 1):
        for s in range(seg):
            a0, a1 = k * seg + s, k * seg + (s + 1) % seg
            b0, b1 = a0 + seg, a1 + seg
            tris += [(a0, b0, a1), (a1, b0, b1)]
    m.add(pos, cols, tris)


PAINT = (255, 255, 255, 1, 90, 255)


def drum(seg, hoops):
    """a 200 L drum, its lid cut out: outside painted, inside dark, rubbish in it"""
    R, H = 0.292, 0.88
    out = [(R - 0.012, 0.0), (R, 0.012)]
    if hoops:
        for yh in (0.29, 0.59):
            out += [(R, yh - 0.022), (R + 0.011, yh - 0.008), (R + 0.011, yh + 0.008), (R, yh + 0.022)]
    out += [(R, H - 0.02), (R + 0.006, H - 0.006), (R - 0.004, H)]
    inside = [(R - 0.008, H - 0.004), (R - 0.01, H - 0.03), (R - 0.01, 0.6)]
    m = Mesh()
    lathe(m, out + inside, seg, lambda k, r, y: PAINT if k < len(out) else (40, 34, 30, 2, 20, 70))
    # (the bottom, under it)
    m.add([(0, 0.0, 0)] + [(np.cos(t) * (R - 0.012), 0.0, np.sin(t) * (R - 0.012)) for t in np.linspace(0, 2 * np.pi, seg, endpoint=False)],
          (60, 52, 46, 2, 30, 120), [(0, s + 1, (s + 1) % seg + 1) for s in range(seg)])
    return m


drum(20, True).write('drum_near')
drum(10, False).write('drum_mid')
# (far: an eight-sided drum, its top the dark of its rubbish; a low eight-sided mound in the refuse's dark)
m = Mesh(); lathe(m, [(0.292, 0.0), (0.292, 0.88)], 8, lambda k, r, y: PAINT)
m.add([(0, 0.86, 0)] + [(np.cos(t) * 0.292, 0.88, np.sin(t) * 0.292) for t in np.linspace(0, 2 * np.pi, 8, endpoint=False)],
      (42, 36, 32, 2, 30, 90), [(0, (s + 1) % 8 + 1, s + 1) for s in range(8)]); m.write('drum_far')
m = Mesh(); lathe(m, [(1.1, -0.02), (0.75, 0.17), (0.3, 0.28)], 8, lambda k, r, y: (34, 32, 31, 2, 90, 150 + 40 * k))
m.add([(0, 0.31, 0)] + [(np.cos(t) * 0.3, 0.28, np.sin(t) * 0.3) for t in np.linspace(0, 2 * np.pi, 8, endpoint=False)],
      (30, 30, 32, 2, 120, 230), [(0, (s + 1) % 8 + 1, s + 1) for s in range(8)]); m.write('heap_far')
