"""The market pieces' shared writer, reader and checks (docs/worklog/markets-session.md), 19 Dec 2026.

Every family of pieces (tools/trade/<family>/) makes its meshes as TRP1 files in pipeline/cache/trade/<family>/ with
this, and tools/trade/pack.py makes the game's pack of them. Frame: metres, x right, y up, the front towards -Z, the
foot on y 0. numpy only: it runs under Blender's own Python and under `uv run --no-project --with numpy --with pillow`.

  m = Mesh()                                    a mesh being made
  m.box / lathe / tube / quad / add             its parts (flat normals on boxes, smooth round lathes)
  trp1(path, m)                                 written
  acm1(path, layer)                             the remesher's output (tools/houses/binremesh) as a Mesh
  acs1(path, m, layers)                         a Mesh as the remesher's input
  python tools/trade/common.py check <family>   every file of a family against the format
"""
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / 'pipeline/cache/trade'
TEX, PLAIN, CLEAR, CLOTH, BED, GLOW = range(6)
KINDS = 6


def rgb(c):
    """'#rrggbb' or three 0..255 numbers; an array of them, one a vertex, as it is"""
    if getattr(c, 'ndim', 1) == 2:
        return np.clip(c, 0, 255)
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) if isinstance(c, str) else tuple(int(x) for x in c)


class Mesh:
    def __init__(self):
        self.p, self.n, self.t, self.a, self.i = [], [], [], [], []
        self.nv = 0

    def add(self, pos, nrm, uv, idx, layer=0, kind=PLAIN, colour='#ffffff', occ=255, gloss=60, paint=0):
        """arrays as they are; `occ` a number or one a vertex"""
        pos = np.asarray(pos, np.float32).reshape(-1, 3)
        n = len(pos)
        at = np.zeros((n, 8), np.uint8)
        at[:, 0], at[:, 1], at[:, 2], at[:, 3], at[:, 4:7], at[:, 7] = layer, kind, occ, gloss, rgb(colour), paint
        self.p.append(pos)
        self.n.append(np.asarray(nrm, np.float32).reshape(-1, 3))
        self.t.append(np.zeros((n, 2), np.float32) if uv is None else np.asarray(uv, np.float32).reshape(-1, 2))
        self.a.append(at)
        self.i.append(np.asarray(idx, np.uint32).reshape(-1) + self.nv)
        self.nv += n
        return self

    def quad(self, c, uv=None, **k):
        """four corners, anticlockwise as seen from the front; `uv` (u0, v0, u1, v1), v down"""
        c = np.asarray(c, np.float32)
        n = np.cross(c[1] - c[0], c[2] - c[0])
        n = n / (np.linalg.norm(n) or 1)
        t = None if uv is None else [(uv[0], uv[3]), (uv[2], uv[3]), (uv[2], uv[1]), (uv[0], uv[1])]
        return self.add(c, np.tile(n, (4, 1)), t, [0, 1, 2, 0, 2, 3], **k)

    def box(self, mid, size, skip='', uv=None, turn=0.0, **k):
        """a box by its middle and size; `skip` the faces left out, of 'x','X','y','Y','z','Z' (small: the minus side);
        `uv`: {face: (u0, v0, u1, v1)} or one for all; `turn` radians about y"""
        (x, y, z), (w, h, d) = mid, (s / 2 for s in size)
        cs, sn = math.cos(turn), math.sin(turn)
        f = {'z': [(w, -h, -d), (-w, -h, -d), (-w, h, -d), (w, h, -d)], 'Z': [(-w, -h, d), (w, -h, d), (w, h, d), (-w, h, d)],
             'x': [(-w, -h, -d), (-w, -h, d), (-w, h, d), (-w, h, -d)], 'X': [(w, -h, d), (w, -h, -d), (w, h, -d), (w, h, d)],
             'Y': [(-w, h, d), (w, h, d), (w, h, -d), (-w, h, -d)], 'y': [(-w, -h, -d), (w, -h, -d), (w, -h, d), (-w, -h, d)]}
        for key, c in f.items():
            if key in skip:
                continue
            c = [(x + cs * a + sn * e, y + b, z - sn * a + cs * e) for a, b, e in c]
            self.quad(c, uv.get(key) if isinstance(uv, dict) else uv, **k)
        return self

    def lathe(self, prof, sides, mid=(0, 0, 0), uv=None, smooth=True, inside=False, **k):
        """a profile [(radius, height)...] from the foot up turned round y; `uv` (u0, v0, u1, v1) round and down"""
        prof = np.asarray(prof, np.float64)
        pos, nrm, tex, idx = [], [], [], []
        run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(prof, axis=0).T))])
        run /= run[-1] or 1
        seg = np.diff(prof, axis=0)
        sn = np.stack([seg[:, 1], -seg[:, 0]], 1)
        sn /= np.maximum(np.linalg.norm(sn, axis=1, keepdims=True), 1e-9)
        # (each stretch its own ring pair, so a sharp rim stays sharp; a shallow bend shares its normal)
        for s in range(len(seg)):
            def at(j):
                o = s - 1 if j == s else s + 1
                if smooth and 0 <= o < len(seg) and sn[s] @ sn[o] > 0.7:
                    m = sn[s] + sn[o]
                    return m / np.linalg.norm(m)
                return sn[s]
            b = len(pos)
            for j in (s, s + 1):
                q = at(j)
                for e in range(sides + 1):
                    a = 2 * math.pi * e / sides
                    c, si = math.cos(a), math.sin(a)
                    pos.append((mid[0] + prof[j, 0] * c, mid[1] + prof[j, 1], mid[2] + prof[j, 0] * si))
                    d = -1 if inside else 1
                    nrm.append((d * q[0] * c, d * q[1], d * q[0] * si))
                    if uv is not None:
                        tex.append((uv[0] + (uv[2] - uv[0]) * e / sides, uv[3] + (uv[1] - uv[3]) * run[j]))
            for e in range(sides):
                p0, p1, q0, q1 = b + e, b + e + 1, b + sides + 1 + e, b + sides + 2 + e
                tri = []
                if prof[s, 0] > 1e-6:
                    tri += [p0, q1, p1]
                if prof[s + 1, 0] > 1e-6:
                    tri += [p0, q0, q1]
                idx += tri[::-1] if inside else tri
        return self.add(pos, nrm, tex if uv is not None else None, idx, **k)

    def tube(self, a, b, r, sides=5, r1=None, caps=False, **k):
        """a straight tube between two points"""
        a, b = np.asarray(a, np.float64), np.asarray(b, np.float64)
        w = (b - a) / np.linalg.norm(b - a)
        u = np.cross(w, (0, 1, 0) if abs(w[1]) < 0.9 else (1, 0, 0))
        u /= np.linalg.norm(u)
        v = np.cross(w, u)
        pos, nrm, idx = [], [], []
        for q, rr in ((a, r), (b, r if r1 is None else r1)):
            for e in range(sides):
                t = 2 * math.pi * e / sides
                d = math.cos(t) * u + math.sin(t) * v
                pos.append(q + rr * d)
                nrm.append(d)
        for e in range(sides):
            f = (e + 1) % sides
            idx += [e, f, sides + f, e, sides + f, sides + e]
        self.add(pos, nrm, None, idx, **k)
        if caps:
            for q, o, d in ((a, 0, -w), (b, sides, w)):
                ring = pos[o:o + sides]
                tri = [x for e in range(1, sides - 1) for x in ((0, e + 1, e) if o == 0 else (0, e, e + 1))]
                self.add(ring, [d] * sides, None, tri, **k)
        return self

    def join(self, other, at=(0, 0, 0), turn=0.0, scale=1.0):
        """another mesh laid in: turned about y (radians, anticlockwise from above), scaled, moved"""
        p, n, t, a, i = other.arrays()
        c, s = math.cos(turn), math.sin(turn)
        R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], np.float32)
        self.p.append((p * np.float32(scale)) @ R.T + np.asarray(at, np.float32))
        self.n.append(n @ R.T)
        self.t.append(t)
        self.a.append(a)
        self.i.append(i + self.nv)
        self.nv += len(p)
        return self

    def arrays(self):
        return tuple(np.concatenate(x) for x in (self.p, self.n, self.t, self.a, self.i))

    @property
    def triangles(self):
        return sum(len(x) for x in self.i) // 3


def weld(arrays):
    """equal vertices made one"""
    p, n, t, a, i = arrays
    key = np.concatenate([np.round(p * 1e4).astype(np.int32), np.round(n * 100).astype(np.int32), np.round(t * 8192).astype(np.int32), a.astype(np.int32)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return p[first], n[first], t[first], a[first], inv.reshape(-1)[i].astype(np.uint32)


def trp1(path, mesh):
    p, n, t, a, i = weld(mesh.arrays() if isinstance(mesh, Mesh) else mesh)
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b'TRP1' + struct.pack('<II', len(p), len(i)) + p.astype('<f4').tobytes() + n.astype('<f4').tobytes()
                     + t.astype('<f4').tobytes() + a.tobytes() + i.astype('<u4').tobytes())
    return len(i) // 3


def read(path):
    """a TRP1's arrays: positions, normals, uvs, the eight bytes, indices"""
    b = Path(path).read_bytes()
    assert b[:4] == b'TRP1', f'{path}: not a TRP1'
    nv, ni = struct.unpack('<II', b[4:12])
    o, out = 12, []
    for k in (3, 3, 2):
        out.append(np.frombuffer(b, '<f4', nv * k, o).reshape(-1, k))
        o += nv * k * 4
    out.append(np.frombuffer(b, np.uint8, nv * 8, o).reshape(-1, 8))
    out.append(np.frombuffer(b, '<u4', ni, o + nv * 8))
    return tuple(out)


def acm1(path, layer, kind=TEX):
    """the remesher's output as a Mesh"""
    b = Path(path).read_bytes()
    assert b[:4] == b'ACM1', f'{path}: not an ACM1'
    nv, ni = struct.unpack('<II', b[4:12])
    f = np.frombuffer(b, '<f4', nv * 8, 12)
    m = Mesh()
    return m.add(f[:nv * 3], f[nv * 3:nv * 6], f[nv * 6:], np.frombuffer(b, '<u4', ni, 12 + nv * 32), layer=layer, kind=kind)


def acs1(path, pos, uv, idx, tri_layer):
    """the remesher's input (tools/houses/binremesh): a layer a triangle"""
    Path(path).write_bytes(b'ACS1' + struct.pack('<II', len(pos), len(idx) // 3) + np.asarray(pos, '<f4').tobytes()
                           + np.asarray(uv, '<f4').tobytes() + np.asarray(idx, '<u4').tobytes() + np.asarray(tri_layer, '<u4').tobytes())


def check(family):
    d = CACHE / family
    bad, layers = [], set()
    for p in json.loads((d / 'pieces.json').read_text()):
        # (a piece may be nothing but the places its drinks stand in: tools/trade/drinks/make.py)
        if not p.get('near') and not p.get('set'):
            bad.append(f"{p['name']}: no near mesh")
        for lv in ('near', 'mid', 'drinks'):
            if not p.get(lv):
                continue
            pos, nrm, uv, at, idx = read(d / p[lv])
            say = lambda s: bad.append(f"{p['name']} {lv}: {s}")
            if not np.isfinite(pos).all() or not np.isfinite(nrm).all() or not np.isfinite(uv).all():
                say('a number that is not one')
            if len(idx) % 3 or (len(idx) and idx.max() >= len(pos)):
                say('its indices')
            if len(pos) >= 65536:
                say(f'{len(pos)} vertices, 65535 at most')
            if at[:, 1].max() >= KINDS or at[:, 7].max() > 4:
                say('kind or paint out of range')
            if abs(np.linalg.norm(nrm, axis=1) - 1).max() > 0.02:
                say('normals not of length 1')
            tri = pos[idx].reshape(-1, 3, 3)
            fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
            ln = np.linalg.norm(fn, axis=1)
            if (ln < 1e-12).any():
                say(f'{int((ln < 1e-12).sum())} triangles of no area')
            away = (np.einsum('ij,ij->i', fn, nrm[idx].reshape(-1, 3, 3).mean(1)) < -1e-12).sum()
            if away:
                say(f'{int(away)} triangles facing away from their normals')
            tx = np.isin(at[:, 1], (TEX, CLOTH, BED))
            if tx.any() and (uv[tx].min() < -1e-3 or uv[tx].max() > 1.001):
                say('uvs outside the layer')
            layers |= set(at[tx, 0].tolist())
            if pos[:, 1].min() < -0.02 and not p.get('hung'):
                say(f'below its foot ({pos[:, 1].min():.3f} m)')
            print(f"  {p['name']:24} {lv:4} {len(idx) // 3:5} triangles {len(pos):5} vertices  "
                  f"{' x '.join(f'{x:.2f}' for x in np.ptp(pos, 0))} m")
    # (a family may draw with other families' layers: 'use' in its pieces.json, tools/trade/beach)
    pics = [CACHE / f / f'layer{k}' for f, k in json.loads((d / 'pieces.json').read_text())[0].get('use', [])]
    for k in sorted(layers):
        at = pics[k] if pics else d / f'layer{k}'
        for m in ('albedo', 'normal', 'orm'):
            if not Path(f'{at}_{m}.png').exists():
                bad.append(f'layer{k}_{m}.png is missing')
    print('\n'.join(['FAULTS'] + bad) if bad else 'no faults')
    return not bad


if __name__ == '__main__' and sys.argv[1:2] == ['check']:
    sys.exit(0 if check(sys.argv[2]) else 1)
