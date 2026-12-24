"""The wheelie bin overfull, its lid propped up by what is in it (Kobina, 18 Dec 2026: "trash filled home bins"): the same
model, its lid turned on its hinge and what closed its mouth taken out. Used by refuse.py (what the rubbish lies in and
under) and binpack.py (the meshes the game draws).
"""
import numpy as np

# the hinge (the lid's knuckles, behind: +z), and how far the lid is up
HINGE_Y, HINGE_Z = 1.03, 0.36
ANGLE = np.radians(40)
# the mouth, inside the rim: where the model has a cap under the lid
MOUTH = (-0.265, 0.265, -0.31, 0.262)


def pieces(pos, idx):
    """each vertex's connected piece (vertices at one place are one)"""
    key = {}
    at = np.array([key.setdefault(tuple(p), len(key)) for p in np.round(pos, 4)])
    up = list(range(len(key)))
    def top(a):
        while up[a] != a: up[a] = up[up[a]]; a = up[a]
        return a
    for a, b, c in at[idx.reshape(-1, 3)]: up[top(a)] = top(b); up[top(b)] = top(c)
    return np.array([top(a) for a in at])


def lid(pos, idx):
    """which vertices are the lid's: the one piece that lies wholly over the rim and is as wide as the bin"""
    root = pieces(pos, idx); out = np.zeros(len(pos), bool)
    for r in np.unique(root):
        p = pos[root == r]
        if p[:, 1].min() > 1.0 and np.ptp(p[:, 0]) > 0.5: out |= root == r
    assert out.any(), 'no lid found'
    return out


def lid_height(z):
    """the raised lid's underside over z (the bin's own metres, the front -z)"""
    return HINGE_Y + (HINGE_Z - np.asarray(z)) * np.tan(ANGLE) - 0.03


def opened(m):
    """a (pos, nrm, uv, at, idx) mesh of the wheelie (binpack.py's readers), its lid up, its mouth open"""
    pos, nrm, uv, at, idx = m
    pos, nrm = pos.copy(), nrm.copy(); L = lid(pos, idx); c, s = np.cos(ANGLE), np.sin(ANGLE)
    def turn(v): return np.stack([v[:, 0], c * v[:, 1] - s * v[:, 2], s * v[:, 1] + c * v[:, 2]], 1)
    o = np.array([0, HINGE_Y, HINGE_Z], pos.dtype)
    pos[L] = turn(pos[L] - o) + o; nrm[L] = turn(nrm[L])
    F = idx.reshape(-1, 3); q = pos[F].mean(1)
    n = np.cross(pos[F[:, 1]] - pos[F[:, 0]], pos[F[:, 2]] - pos[F[:, 0]]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    cap = ~L[F[:, 0]] & (np.abs(n[:, 1]) > 0.7) & (q[:, 1] > 0.9) & (q[:, 0] > MOUTH[0]) & (q[:, 0] < MOUTH[1]) & (q[:, 2] > MOUTH[2]) & (q[:, 2] < MOUTH[3])
    F = F[~cap]
    used = np.unique(F); to = np.full(len(pos), -1); to[used] = np.arange(len(used))
    return pos[used], nrm[used], uv[used], at[used], to[F].reshape(-1).astype(np.uint32)
