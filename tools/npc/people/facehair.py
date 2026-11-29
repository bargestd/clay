"""The Sketchfab people's brows and lashes (lowpoly.py), made on each level's skin (Kobina, 19 Oct 2026: "make the eye
brows look like eye brows and lashes look like lashes for the women and copy same for the men"). They were in
lowhair.py with the old hairstyles, which went on 19 Nov 2026 for his card hair (src/hair); these stayed.

A part's kind (the high byte of `hair`) says what the shader draws on it (src/npc/hairLook.ts hairBrow, hairLash);
`uv` carries where on it a vertex is, packed into the vertex's two spare bytes (pack_models.py person_vertices).
"""
from __future__ import annotations

import numpy as np

from . import lowpoly as L
from .rig import NB

# ---- what the shader draws on a part (the high byte of `hair`; lowpoly's face parts are 1 to 9, a skirt 11)
#: brows: a patch of the face's skin under and round each brow, 0.35 mm over it, the brow drawn on it per pixel
#: (src/npc/hairLook.ts: its shape from the face's numbers, its hairs) and cut away elsewhere; `uv`: along the brow
#: (0 its inner end, 1 its tail) and across it (m from the model's brow's middle line)
K_BROWS = 2
#: lashes: strips along each lid, the lashes drawn on them per pixel and cut away between; `uv`: along the lid (0 its
#: inner corner), out along the lashes (0 at the lid, 1 at the longest's tip)
K_LASHES = 4

#: a brow's patch: how far past the model's brow it reaches along it and across it (m: room for the face library's
#: brows, raised, arched and thicker), how far over the skin it lies (m)
BROW_PATCH = {"along": 0.008, "across": 0.010, "lift": 0.00035}
#: the lashes: how long the upper and lower lashes are at their longest (m); columns along each lid
LASH = {"upper": 0.0100, "lower": 0.0040, "cols": 10}


def rigid(p: np.ndarray, tri: np.ndarray, kind: int, n: np.ndarray) -> dict:
    """a piece of its own on the head bone"""
    w = np.zeros((len(p), NB))
    w[:, L.HEAD_B] = 1.0
    q = L.part(p, n, w, tri, L.HAIR, hair=kind << 8)
    q["ramp"][:] = 1.0
    return q


def resample(P: np.ndarray, n: int) -> tuple[np.ndarray, np.ndarray]:
    """`n` points along a path, evenly by length, and their distances along it"""
    s = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    t = np.linspace(0.0, s[-1], n)
    return np.stack([np.interp(t, s, P[:, c]) for c in range(3)], 1), t


def brow_line(m: L.Model):
    """the model's (left) brow: its inner and outer end (|x|, m), and at five places along it its middle's height and
    half its height"""
    q = m.parts["brows_hair"]["p"]
    q = q[q[:, 0] >= 0]
    x0, x1 = float(q[:, 0].min()), float(q[:, 0].max())
    edges = np.linspace(x0, x1, 6)
    yc, half = [], []
    for a, b in zip(edges[:-1], edges[1:]):
        k = (q[:, 0] >= a - 1e-6) & (q[:, 0] <= b + 1e-6)
        yc.append(0.5 * (q[k, 1].max() + q[k, 1].min()))
        half.append(0.5 * (q[k, 1].max() - q[k, 1].min()))
    at = 0.5 * (edges[1:] + edges[:-1])
    return x0, x1, at, np.asarray(yc), np.asarray(half)


def brow_info(m: L.Model) -> dict:
    """the model's brow as the shader needs it (people.json `hair`.m/f.brow: src/npc/hairLook.ts BrowMeta): its ends,
    half its height at five places along it"""
    x0, x1, at, yc, half = brow_line(m)
    # (the model's brows are solid slabs, their height their thickness too: a brow is drawn 0.85 as tall)
    return {"x": [round(x0, 5), round(x1, 5)], "half": [round(float(h) * 0.85, 5) for h in half]}


def brows(m: L.Model, skin: dict) -> dict:
    """the two brows' patches, out of the skin they lie on (the level's own: the close level's is smoothed)"""
    x0, x1, at, yc, half = brow_line(m)
    t = skin["p"][skin["tri"]]
    ax, y = np.abs(t[..., 0]), t[..., 1]
    mid = np.interp(ax, at, yc)
    hh = np.interp(ax, at, half)
    # (every triangle the patch touches: the face's mesh is coarse there, a triangle 1.5 to 2 cm across)
    keep = ((ax > x0 - BROW_PATCH["along"]) & (ax < x1 + BROW_PATCH["along"]) & (np.abs(y - mid) < hh + BROW_PATCH["across"])).any(1)
    keep &= (t[..., 2] > m.parts["brows_hair"]["p"][:, 2].min() - 0.015).all(1)
    q = L.sub(skin, keep)
    n = L.wnormals(q["p"], q["tri"])
    out = rigid(q["p"] + n * BROW_PATCH["lift"], q["tri"], kind=K_BROWS, n=n)
    ax = np.abs(out["p"][:, 0])
    out["uv"] = np.stack([(ax - x0) / (x1 - x0), out["p"][:, 1] - np.interp(ax, at, yc)], 1)
    out["ramp"][:] = 0.0
    return out


def _eye_rim(skin: dict, c: np.ndarray) -> np.ndarray:
    """the edge of the face's hole for an eye, as places in order round it"""
    w = L._weld(skin["p"])
    t = w[skin["tri"]]
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1)
    u, cnt = np.unique(e, axis=0, return_counts=True)
    P = np.zeros((w.max() + 1, 3))
    P[w] = skin["p"]
    v = np.unique(u[cnt == 1])
    v = v[(np.hypot(P[v, 0] - c[0], P[v, 1] - c[1]) < 0.03) & (P[v, 2] > c[2] - 0.025)]
    return P[v]


def lashes(m: L.Model, skin: dict) -> dict:
    """strips of lashes along each eye's upper and lower lid: from the rim of the face's hole for the eye, out from the
    face and curling up (the upper) or down (the lower); `uv` along the lid from its inner corner, out along the lashes"""
    eyes = m.parts["eyes_eyes"]["p"]
    nrm = L.wnormals(skin["p"], skin["tri"])
    from scipy.spatial import cKDTree
    tree = cKDTree(skin["p"])
    up = np.array([0.0, 1.0, 0.0])
    parts = []
    for left in (True, False):
        c = eyes[(eyes[:, 0] >= 0) == left].mean(0)
        sgn = 1.0 if left else -1.0
        rim = _eye_rim(skin, c)
        a, b = (rim[:, 0] - c[0]) * sgn, rim[:, 1] - c[1]
        th = np.arctan2(b, a)
        for upper in (True, False):
            k = th >= -0.05 if upper else th <= 0.05
            # (from the inner corner (towards the nose) to the outer one)
            order = np.argsort(-th[k]) if upper else np.argsort(th[k])
            P = rim[k][order]
            if len(P) < 3:
                continue
            Q, _ = resample(P, LASH["cols"])
            n = nrm[tree.query(Q)[1]]
            n /= np.linalg.norm(n, axis=1, keepdims=True)
            ln = LASH["upper"] if upper else LASH["lower"]
            # (the upper ones more up than out, curling up; the lower out and down)
            d = n * (0.6 if upper else 0.75) + up * (0.8 if upper else -0.65)
            d /= np.linalg.norm(d, axis=1, keepdims=True)
            rows = (0.0, 0.4, 1.0)
            pts, uv = [], []
            for v in rows:
                pts.append(Q + n * 0.0003 + d * ln * v + (up * 0.25 + n * 0.25) * ln * (1.0 if upper else -0.6) * v * v)
                uv += [(i / (LASH["cols"] - 1), v) for i in range(LASH["cols"])]
            p = np.concatenate(pts)
            nc, tri = LASH["cols"], []
            for r in range(len(rows) - 1):
                for i in range(nc - 1):
                    a0, a1 = r * nc + i, r * nc + i + 1
                    tri += [(a0, a1, a0 + nc), (a1, a1 + nc, a0 + nc)]
            tri = np.asarray(tri)
            # (both faces: seen from in front and from below or above)
            for t2 in (tri, tri[:, ::-1]):
                q = rigid(p, t2, kind=K_LASHES, n=np.repeat(n, len(rows), axis=0))
                q["uv"] = np.asarray(uv, np.float64)
                q["ramp"][:] = 0.0
                parts.append(q)
    return L.join(parts)


def face_hair(m: L.Model, skin: dict) -> list[dict]:
    """the brows and the lashes, on a level's skin"""
    return [brows(m, skin), lashes(m, skin)]
