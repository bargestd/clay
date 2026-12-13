"""The street's levels cut from the editor's body (PROMPT §11.1-11.2; ADR-0014): close, near, middle and far, made
offline from the universal topology by half-edge collapses ordered by Garland and Heckbert's quadric error, so every
level's vertices are editor vertices. That is the stable correspondence §11.2 asks for: a level is baked by gathering
the editor's bake at its vertices (the morphs, the skin weights and the joints are the editor's, read there), so every
level comes from the same DNA, and nothing is decimated at runtime.

    node tools/py.mjs tools/human/levels.py [--sheet]

- The error is summed over the rest and three poses skinned with the rig's own weights (after Mohr and Gleicher's
  deformation-sensitive decimation): a shoulder, an elbow, a hip or a knee keeps the vertices it bends on.
- The UV seams and the borders (the eyes' and the mouth's openings) are kept: a seam or border vertex only slides
  along its seam or border onto another vertex there, its UVs carried on both sides. A vertex where three charts meet
  stays. The far level (colour per vertex, no texture) lets the seams go.
- The face is kept finer than the body (its quadrics weighed up): at the near level the face is what reads.
- No triangle may turn over, in place or in its UVs, fold more than ~75°, or be made a sliver; at the levels that gather
  the editor's normals, none may face away from its corners' normals (NMIN), so the mouth's and eye sockets' inner
  surfaces stay inside. The far level makes its own normals at the bake.
- The levels nest: each is cut from the one above it.

Writes public/data/v1/npc/human/levels.bin (HLVL v1) and levels.json; with --sheet, docs/adam/phase-10/
levels.png. Each level's distance to the editor's surface (every editor vertex to the level's nearest triangle), at
rest and posed, is in levels.json.

The face's parts (face.json: the eyes, teeth, tongue and the lash sets) are cut the same way in their own vertices, to
PART_LEVELS' counts, or left out of a level (the body is closed: the skin is under the eyes, the mouth shut).

HLVL v1, little-endian: "HLVL" u16 version (1) u16 levels u16 parts (face.json's) u16 0; then per level: u16 groups
u16 0, and per group (the body first): u16 part (0xFFFF the body, else face.json's part index) u16 0 u32 n (vertices)
u32 t (triangles), u16[n] the group's own vertex (the base's, or the part's), u16[n] its UV (0xFFFF: none, the far
level), u16[3t] the triangles (counter-clockwise from the front), padded to 4 bytes.
"""
from __future__ import annotations

import heapq
import json
import struct
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import numpy as np  # noqa: E402
from scipy.spatial import cKDTree  # noqa: E402

from hbas import read_base  # noqa: E402

ROOT = HERE.parent.parent
PACK = ROOT / "public/data/v1/npc/human"
# (name, triangles, UVs kept): §11.1's budgets for the body (close 15-25k, near ≤ 7k, middle ≤ 1.6k, far ≤ 450)
LEVELS = [("close", 20000, True), ("near", 6300, True), ("middle", 1500, True), ("far", 430, False)]
# the levels whose normals are their own (made at the bake from the level's triangles, levels.rs): the far level's.
# The others gather the editor's, so their cut keeps to NMIN
OWN_NORMALS = {"far"}
# the face's parts' triangles per level, by kind (None: all of it, 0: left out): with the body (and one lash set) close
# 23.7k, near 6.72k, middle 1.56k, far 430. The teeth and tongue go after close: at the near level's distances they are
# a pixel or two, and the mouth's own inside shows dark when it opens
PART_LEVELS = {"eyes": (None, 300, 60, 0), "teeth": (1800, 0, 0, 0), "tongue": (None, 0, 0, 0),
               "lashes": (None, 120, 0, 0)}
FACE_W = 8.0  # the face's quadrics weighed up: it keeps detail longer than the body
BORDER_W = 60.0  # the border and seam planes' weight (per metre squared of edge)
QMIN = 0.2  # no triangle made worse than this (4√3·area / Σ edge², 1 equilateral, 0.87 half a square)
# a level gathers the editor's smooth normals at its vertices: no new triangle may face further than this (the cosine)
# from any of its corners' normals than the triangles it replaces did. It keeps the mouth's and the eye sockets'
# inner surfaces (whose normals face in) from being pulled out onto the face, where they would shade grey
NMIN = 0.3
NONE = 0xFFFF
# the poses the error is summed over: (street bone, "toward" a world direction | "about" a world axis, degrees), each
# turn in the rest's frame, carried down the chain. X the person's left, Y up, Z forward; the body stands in an A.
POSES = {
    "reach": [("upperArmL", "toward", (0.3, 1, 0.3), 100), ("upperArmR", "toward", (-0.3, 1, 0.3), 100),
              ("forearmL", "toward", (0, 0, 1), 110), ("forearmR", "toward", (0, 0, 1), 110),
              ("handL", "toward", (0, 0, 1), 55), ("handR", "toward", (0, 0, 1), 55),
              ("chest", "about", (0, 1, 0), 20), ("neck", "about", (0, 1, 0), 25), ("head", "about", (0, 1, 0), 30)],
    "sit": [("thighL", "toward", (0, 0, 1), 95), ("thighR", "toward", (0, 0, 1), 95),
            ("shinL", "toward", (0, 0, -1), 115), ("shinR", "toward", (0, 0, -1), 115),
            ("footL", "about", (1, 0, 0), -25), ("footR", "about", (1, 0, 0), -25),
            ("spine", "toward", (0, 0, 1), 20), ("chest", "toward", (0, 0, 1), 15), ("head", "about", (1, 0, 0), 30)],
    "hang": [("upperArmL", "toward", (0, -1, 0.2), 40), ("upperArmR", "toward", (0, -1, -0.3), 45),
             ("forearmL", "toward", (0, 0, 1), 135), ("forearmR", "toward", (0, 0, 1), 90),
             ("thighL", "toward", (1, 0, 0), 35), ("thighR", "toward", (0, 0, -1), 25),
             ("shinR", "toward", (0, 0, -1), 70), ("spine", "about", (0, 0, 1), 15), ("neck", "toward", (1, 0, 0), 25)],
}
CHILD = {"spine": "chest", "chest": "neck", "neck": "head", "upperArmL": "forearmL", "forearmL": "handL",
         "handL": "middle1L", "upperArmR": "forearmR", "forearmR": "handR", "handR": "middle1R", "thighL": "shinL",
         "shinL": "footL", "thighR": "shinR", "shinR": "footR"}


def unit(v) -> np.ndarray:
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def axis_angle(a: np.ndarray, deg: float) -> np.ndarray:
    a = unit(a)
    t = np.radians(deg)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K


def read_rig(n: int) -> tuple[list[str], list[int], np.ndarray, np.ndarray]:
    """the street rig: (bones, parents, rest joints (48, 3), each vertex's weights on them (n, 48))"""
    rig = json.loads((PACK / "rig.json").read_text())
    st = rig["street"]
    names = st["bones"]
    joints = np.array(rig["joints"]["base"], float)
    J = joints[st["joint"]]
    raw = (PACK / "rig-weights.bin").read_bytes()
    magic, _, nb, nv, _ = struct.unpack_from("<4sHHII", raw, 0)
    assert magic == b"HWGT" and nv == n and nb == len(rig["bones"])
    off = np.frombuffer(raw, "<u4", nv + 1, 16).astype(np.int64)
    m = int(off[-1])
    p = 16 + 4 * (nv + 1)
    bone = np.frombuffer(raw, np.uint8, m, p).astype(np.int64)
    p += m + (m & 1)
    w = np.frombuffer(raw, "<u2", m, p) / 65535.0
    fold = np.array([names.index(b["street"]) for b in rig["bones"]])
    W = np.zeros((nv, len(names)))
    np.add.at(W, (np.repeat(np.arange(nv), np.diff(off)), fold[bone]), w)
    return names, st["parent"], J, W


def pose_body(pos: np.ndarray, names: list[str], parent: list[int], J: np.ndarray, W: np.ndarray, spec) -> np.ndarray:
    """linear blend skinning of the rest body by turns in the rest's frame, carried down the chain"""
    R = [np.eye(3) for _ in names]
    for b, kind, vec, deg in spec:
        s = names.index(b)
        if kind == "toward":
            d = unit(J[names.index(CHILD[b])] - J[s])
            R[s] = axis_angle(np.cross(d, unit(vec)), deg)
        else:
            R[s] = axis_angle(np.asarray(vec, float), deg)
    M = [None] * len(names)  # world (3x3, t)
    for s in range(len(names)):
        local = (R[s], J[s] - R[s] @ J[s])
        if parent[s] < 0:
            M[s] = local
        else:
            A, a = M[parent[s]]
            M[s] = (A @ local[0], A @ local[1] + a)
    out = np.zeros_like(pos)
    for s in range(len(names)):
        if W[:, s].any():
            A, a = M[s]
            out += W[:, s, None] * (pos @ A.T + a)
    return out


def quality(q: np.ndarray) -> float:
    n = np.cross(q[1] - q[0], q[2] - q[0])
    e = float(((q[1] - q[0]) ** 2).sum() + ((q[2] - q[1]) ** 2).sum() + ((q[0] - q[2]) ** 2).sum())
    return 2 * np.sqrt(3) * float(np.linalg.norm(n)) / e if e > 0 else 0.0


class Mesh:
    def __init__(self, poses: np.ndarray, tris: np.ndarray, tuv: np.ndarray, uv: np.ndarray, face_w: np.ndarray):
        self.P = poses.astype(float)  # (poses, n, 3); poses[0] the rest
        self.p = self.P[0]
        self.uv = uv.astype(float)
        self.t = tris.copy()
        self.tuv = tuv.copy()
        self.alive = np.ones(len(tris), bool)
        self.n_alive = len(tris)
        n = self.P.shape[1]
        self.vt: list[set[int]] = [set() for _ in range(n)]
        for k, tr in enumerate(tris):
            for v in tr:
                self.vt[v].add(k)
        self.dead = np.zeros(n, bool)
        self.stamp = np.zeros(n, np.int64)
        self.keep_uv = True
        self.nmin = True
        # the shape test (no sliver) on every pose, not just the rest (the Wardrobe's cage: its poses are bodies)
        self.q_all = False
        # the rest's smooth normals, as the bake makes them (area-weighted, per vertex)
        P0 = self.P[0]
        fn = np.cross(P0[tris[:, 1]] - P0[tris[:, 0]], P0[tris[:, 2]] - P0[tris[:, 0]])
        vn = np.zeros((n, 3))
        for c in range(3):
            np.add.at(vn, tris[:, c], fn)
        ln = np.linalg.norm(vn, axis=1, keepdims=True)
        self.N = np.where(ln > 0, vn / np.maximum(ln, 1e-30), 0.0)
        # the quadrics, per pose: each triangle's plane by its area (the face's weighed up), the borders' and seams'
        # planes; summed over the poses when a collapse is costed
        self.Q = np.zeros((len(self.P), n, 4, 4))
        fw = face_w[tris].max(1)
        for k in range(len(self.P)):
            P = self.P[k]
            A, B, C = P[tris[:, 0]], P[tris[:, 1]], P[tris[:, 2]]
            N = np.cross(B - A, C - A)
            l2 = np.linalg.norm(N, axis=1)
            ok = l2 > 1e-14
            N[ok] /= l2[ok, None]
            pl = np.concatenate([N, -np.einsum("ij,ij->i", N, A)[:, None]], 1)
            q = np.einsum("ti,tj->tij", pl, pl) * (l2 / 2 * fw * ok)[:, None, None]
            for c in range(3):
                np.add.at(self.Q[k], tris[:, c], q)
        for a, b in self.edges():
            et = self.vt[a] & self.vt[b]
            if len(et) == 1 or (len(et) == 2 and self.seam_edge(a, b, et)):
                for t in et:
                    for k in range(len(self.P)):
                        P = self.P[k]
                        q = self.edge_plane(P[a], P[b], self.normal(t, P))
                        self.Q[k, a] += q
                        self.Q[k, b] += q

    @staticmethod
    def edge_plane(a: np.ndarray, b: np.ndarray, n: np.ndarray) -> np.ndarray:
        e = b - a
        m = np.cross(e, n)
        lm = np.linalg.norm(m)
        if lm < 1e-12:
            return np.zeros((4, 4))
        m = m / lm
        p = np.append(m, -float(m @ a))
        return np.outer(p, p) * BORDER_W * float(e @ e)

    def normal(self, t: int, P: np.ndarray | None = None) -> np.ndarray:
        P = self.p if P is None else P
        a, b, c = self.t[t]
        n = np.cross(P[b] - P[a], P[c] - P[a])
        ln = np.linalg.norm(n)
        return n / ln if ln > 0 else n

    def corner(self, t: int, v: int) -> int:
        tr = self.t[t]
        return 0 if tr[0] == v else 1 if tr[1] == v else 2

    def uv_at(self, t: int, v: int) -> int:
        return int(self.tuv[t][self.corner(t, v)])

    def seam_edge(self, a: int, b: int, et) -> bool:
        t0, t1 = list(et)
        return self.uv_at(t0, a) != self.uv_at(t1, a) or self.uv_at(t0, b) != self.uv_at(t1, b)

    def neighbours(self, v: int) -> set[int]:
        out: set[int] = set()
        for t in self.vt[v]:
            out.update(int(x) for x in self.t[t])
        out.discard(v)
        return out

    def edges(self):
        for v in range(len(self.p)):
            if self.dead[v]:
                continue
            for w in self.neighbours(v):
                if w > v:
                    yield v, w

    def border_edges_at(self, v: int) -> int:
        return sum(1 for w in self.neighbours(v) if len(self.vt[v] & self.vt[w]) == 1)

    def plan(self, u: int, v: int):
        """u onto v, if it may go: the UV map for u's corners (or {} without UVs), else None"""
        et = self.vt[u] & self.vt[v]
        if not et or len(et) > 2:
            return None
        # the link condition (the mesh stays a manifold)
        third = {int(x) for t in et for x in self.t[t]} - {u, v}
        if self.neighbours(u) & self.neighbours(v) != third:
            return None
        bu = self.border_edges_at(u)
        if bu:
            if bu != 2 or len(et) != 1:
                return None
        m: dict[int, int] = {}
        if self.keep_uv:
            for t in et:
                a, b = self.uv_at(t, u), self.uv_at(t, v)
                if m.get(a, b) != b:
                    return None
                m[a] = b
            if any(self.uv_at(t, u) not in m for t in self.vt[u]):
                return None
        # nothing turns over (in any pose, or in its UVs) or becomes a sliver
        for t in self.vt[u] - et:
            tr = self.t[t]
            c = self.corner(t, u)
            for k in range(len(self.P)):
                q = self.P[k][tr].copy()
                n0 = np.cross(q[1] - q[0], q[2] - q[0])
                q0 = quality(q) if k == 0 or self.q_all else 0.0
                q[c] = self.P[k][v]
                n1 = np.cross(q[1] - q[0], q[2] - q[0])
                l0, l1 = np.linalg.norm(n0), np.linalg.norm(n1)
                if l1 < 1e-12 or n0 @ n1 < 0.25 * l0 * l1:
                    return None
                if (k == 0 or self.q_all) and quality(q) < min(QMIN, q0):
                    return None
                if k == 0:
                    old = self.N[tr] @ (n0 / l0)
                    new_c = tr.copy()
                    new_c[c] = v
                    if self.nmin and (self.N[new_c] @ (n1 / l1)).min() < min(NMIN, old.min()):
                        return None
            if self.keep_uv:
                w = self.uv[self.tuv[t]].copy()
                a0 = (w[1, 0] - w[0, 0]) * (w[2, 1] - w[0, 1]) - (w[2, 0] - w[0, 0]) * (w[1, 1] - w[0, 1])
                w[c] = self.uv[m[self.uv_at(t, u)]]
                a1 = (w[1, 0] - w[0, 0]) * (w[2, 1] - w[0, 1]) - (w[2, 0] - w[0, 0]) * (w[1, 1] - w[0, 1])
                if a0 * a1 <= 0 or abs(a1) < 1e-12:
                    return None
        return m

    def cost(self, u: int, v: int) -> float:
        h = np.concatenate([self.P[:, v], np.ones((len(self.P), 1))], 1)
        return float(np.einsum("pi,pij,pj->", h, self.Q[:, u] + self.Q[:, v], h))

    def push(self, heap: list, u: int, v: int) -> None:
        heapq.heappush(heap, (self.cost(u, v), u, v, int(self.stamp[u]), int(self.stamp[v])))

    def heap(self) -> list:
        h: list = []
        for a, b in self.edges():
            self.push(h, a, b)
            self.push(h, b, a)
        return h

    def collapse(self, u: int, v: int, m: dict[int, int]) -> list[int]:
        et = self.vt[u] & self.vt[v]
        for t in et:
            self.alive[t] = False
            self.n_alive -= 1
            for x in self.t[t]:
                self.vt[int(x)].discard(t)
        for t in list(self.vt[u]):
            c = self.corner(t, u)
            self.t[t][c] = v
            if self.keep_uv:
                self.tuv[t][c] = m[int(self.tuv[t][c])]
            self.vt[v].add(t)
        self.vt[u] = set()
        self.dead[u] = True
        self.Q[:, v] += self.Q[:, u]
        self.stamp[v] += 1
        return list(self.neighbours(v))

    def run(self, target: int) -> None:
        for _ in range(3):  # (a candidate refused once may pass later: the heap is built again when it runs dry)
            heap = self.heap()
            start = self.n_alive
            while heap and self.n_alive > target:
                c, u, v, su, sv = heapq.heappop(heap)
                if self.dead[u] or self.dead[v] or self.stamp[u] != su or self.stamp[v] != sv:
                    continue
                m = self.plan(u, v)
                if m is None:
                    continue
                for w in self.collapse(u, v, m):
                    self.push(heap, v, w)
                    self.push(heap, w, v)
            if self.n_alive <= target or self.n_alive == start:
                return

    def level(self) -> dict:
        """the level now: its render vertices (an editor vertex and UV each) and triangles"""
        tris = self.t[self.alive]
        tuv = self.tuv[self.alive] if self.keep_uv else np.full_like(tris, NONE)
        key = tris.astype(np.int64) * 65536 + tuv.astype(np.int64)
        uniq, inv = np.unique(key.ravel(), return_inverse=True)
        return {"vertex": (uniq // 65536).astype(np.uint16), "uv": (uniq % 65536).astype(np.uint16),
                "tris": inv.reshape(-1, 3).astype(np.uint16)}


def point_tri_dist(P: np.ndarray, A: np.ndarray, B: np.ndarray, C: np.ndarray) -> np.ndarray:
    """each point's distance to its triangle (rows matched)"""
    n = np.cross(B - A, C - A)
    ln = np.linalg.norm(n, axis=1, keepdims=True)
    n = n / np.maximum(ln, 1e-20)
    d = np.einsum("ij,ij->i", P - A, n)
    Q = P - d[:, None] * n
    inside = np.ones(len(P), bool)
    for X, Y in ((A, B), (B, C), (C, A)):
        inside &= np.einsum("ij,ij->i", np.cross(Y - X, Q - X), n) >= 0

    def seg(X, Y):
        e = Y - X
        t = np.clip(np.einsum("ij,ij->i", P - X, e) / np.maximum(np.einsum("ij,ij->i", e, e), 1e-20), 0, 1)
        return np.linalg.norm(P - (X + t[:, None] * e), axis=1)

    return np.where(inside, np.abs(d), np.minimum(np.minimum(seg(A, B), seg(B, C)), seg(C, A)))


def surface_error(pos: np.ndarray, lv: dict, only: np.ndarray | None = None) -> dict:
    """every editor vertex's (or those `only` names') distance to the level's surface (its 12 nearest triangles by
    centre), mm"""
    T = lv["vertex"][lv["tris"]].astype(int)
    A, B, C = pos[T[:, 0]], pos[T[:, 1]], pos[T[:, 2]]
    tree = cKDTree((A + B + C) / 3)
    X = pos if only is None else pos[only]
    _, near = tree.query(X, k=min(12, len(T)))
    near = near.reshape(len(X), -1)
    best = np.full(len(X), np.inf)
    for j in range(near.shape[1]):
        k = near[:, j]
        best = np.minimum(best, point_tri_dist(X, A[k], B[k], C[k]))
    mm = best * 1000
    return {"mean": round(float(mm.mean()), 2), "p95": round(float(np.percentile(mm, 95)), 2),
            "max": round(float(mm.max()), 2)}


def read_parts(pos: np.ndarray) -> list[dict]:
    """the face's parts (face.json, face-parts.bin) at the base: each one's rest vertices (placed as face.rs `fit` places
    them on the base body and slots), triangles, corner UVs and UVs"""
    face = json.loads((PACK / "face.json").read_text())
    raw = (PACK / "face-parts.bin").read_bytes()
    ext = np.concatenate([pos, np.array(face["slots"]["base"], float)])
    out = []
    for p in face["parts"]:
        def sec(k: str, dt: str) -> np.ndarray:
            o, n = p["at"][k]
            return np.frombuffer(raw, dt, n // np.dtype(dt).itemsize, 16 + o)  # (after the 16-byte header)
        refs = sec("refs", "<u4").reshape(-1, 3).astype(np.int64)
        w = sec("weights", "<f4").reshape(-1, 3).astype(float)
        off = sec("offsets", "<f4").reshape(-1, 3).astype(float)
        s = np.array([abs(ext[a][k] - ext[b][k]) / den for k, (a, b, den) in enumerate(p["spans"])])
        rest = (w[:, :, None] * ext[refs]).sum(1) + off * s
        tri = sec("tris", "<u4").reshape(-1, 3, 2).astype(np.int64)
        out.append({"id": p["id"], "kind": p["kind"], "pos": rest, "tris": tri[:, :, 0], "tuv": tri[:, :, 1],
                    "uv": sec("uv", "<f4").reshape(-1, 2).astype(float)})
    return out


def main() -> None:
    t0 = time.time()
    b = read_base(PACK / "base.bin")
    pos = np.asarray(b["pos"], float)
    tris, tuv = [], []
    for f, fu in zip(b["faces"], b["faceUv"]):
        fu = [int(x) for x in fu[: len(f)]]
        tris.append(f[:3])
        tuv.append(fu[:3])
        if len(f) == 4:  # (the 0-2 diagonal, as the bake triangulates)
            tris.append([f[0], f[2], f[3]])
            tuv.append([fu[0], fu[2], fu[3]])
    tris, tuv = np.array(tris, np.int64), np.array(tuv, np.int64)
    H = float(pos[:, 1].max())
    # (the face: above the chin, in front of the ears; the quadrics there weighed up)
    face_w = np.where((pos[:, 1] > 0.885 * H) & (pos[:, 2] > -0.02), FACE_W, 1.0)
    names, parent, J, W = read_rig(len(pos))
    poses = np.stack([pos] + [pose_body(pos, names, parent, J, W, s) for s in POSES.values()])
    parts = read_parts(pos)
    print(f"editor: {len(pos)} vertices, {len(tris)} triangles, {len(b['uv'])} UVs (height {H:.3f} m); "
          f"posed {', '.join(POSES)}; parts " + ", ".join(f"{p['id']} {len(p['tris'])}" for p in parts))
    # the body's levels
    mesh = Mesh(poses, tris, tuv, np.asarray(b["uv"], float), face_w)
    body, info = [], []
    for name, target, keep_uv in LEVELS:
        mesh.keep_uv = mesh.keep_uv and keep_uv
        mesh.nmin = name not in OWN_NORMALS
        mesh.run(target)
        lv = mesh.level()
        err = surface_error(pos, lv)
        posed = {k: surface_error(poses[i + 1], lv) for i, k in enumerate(POSES)}
        face_tris = int(np.sum(face_w[lv["vertex"][lv["tris"]].astype(int)].max(1) > 1))
        T = lv["vertex"][lv["tris"]].astype(int)
        qual = np.array([quality(pos[t]) for t in T])
        info.append({"name": name, "uv": keep_uv, "normals": "own" if name in OWN_NORMALS else "gathered", "body": {
            "vertices": len(lv["vertex"]), "triangles": len(lv["tris"]), "faceTriangles": face_tris, "errorMm": err,
            "posedErrorMm": posed, "slivers": int((qual < QMIN).sum()),
            "qualityP5": round(float(np.percentile(qual, 5)), 3)}, "parts": {}})
        body.append(lv)
        worst = max(posed.values(), key=lambda e: e["p95"])
        print(f"{name}: body {len(lv['vertex'])} vertices, {len(lv['tris'])} triangles ({face_tris} on the face); "
              f"to the editor's surface mean {err['mean']} p95 {err['p95']} max {err['max']} mm, posed (worst) "
              f"mean {worst['mean']} p95 {worst['p95']} max {worst['max']} mm; {info[-1]['body']['slivers']} slivers "
              f"({time.time() - t0:.1f} s)")
    # the parts' levels, each cut in its own vertices (None: all of it; 0: left out)
    part_lv: list[list[dict | None]] = []
    for p in parts:
        targets = PART_LEVELS[p["kind"]]
        m = Mesh(p["pos"][None], p["tris"], p["tuv"], p["uv"], np.ones(len(p["pos"])))
        row = []
        for (name, _, _), target in zip(LEVELS, targets):
            if target == 0:
                row.append(None)
                continue
            if target is not None:
                m.run(target)
            lv = m.level()
            row.append(lv)
        part_lv.append(row)
        for i, lv in enumerate(row):
            if lv is not None:
                info[i]["parts"][p["id"]] = {"triangles": len(lv["tris"]),
                                             "errorMm": surface_error(p["pos"], lv, np.unique(p["tris"]))}
    for i, lv in enumerate(info):
        shown = [k for k in lv["parts"] if not k.startswith("lashes-") or k == "lashes-01"]
        lv["triangles"] = lv["body"]["triangles"] + sum(lv["parts"][k]["triangles"] for k in shown)
        print(f"{lv['name']}: {lv['triangles']} triangles with one lash set (" + ", ".join(
            f"{k} {v['triangles']} ({v['errorMm']['max']} mm)" for k, v in lv["parts"].items()) + ")")
    raw = bytearray(struct.pack("<4sHHHH", b"HLVL", 1, len(LEVELS), len(parts), 0))
    for i in range(len(LEVELS)):
        groups = [(NONE, body[i])] + [(k, row[i]) for k, row in enumerate(part_lv) if row[i] is not None]
        raw += struct.pack("<HH", len(groups), 0)
        for part, lv in groups:
            raw += struct.pack("<HHII", part, 0, len(lv["vertex"]), len(lv["tris"]))
            raw += lv["vertex"].astype("<u2").tobytes() + lv["uv"].astype("<u2").tobytes()
            raw += lv["tris"].astype("<u2").tobytes()
            raw += b"\0" * (-len(raw) % 4)
    (PACK / "levels.bin").write_bytes(bytes(raw))
    meta = {"format": "HLVL v1", "tool": "tools/human/levels.py", "file": "levels.bin", "bytes": len(raw),
            "editor": {"vertices": len(pos), "triangles": len(tris),
                       "parts": {p["id"]: len(p["tris"]) for p in parts}},
            "faceWeight": FACE_W, "poses": list(POSES), "levels": info}
    (PACK / "levels.json").write_text(json.dumps(meta, indent=1) + "\n")
    print(f"levels.bin {len(raw)} bytes")
    if "--sheet" in sys.argv:
        sheet(pos, poses, tris, parts, info, body, part_lv, H)


def sheet(pos, poses, tris, parts, info, body, part_lv, H) -> None:
    from PIL import Image

    from picture import render
    lo, hi = pos.min(0), pos.max(0)
    head = (np.array([lo[0] * 0.25, 0.86 * H, lo[2]]), np.array([hi[0] * 0.25, H, hi[2]]))
    cols = [("editor", [list(t) for t in tris])] + [
        (i["name"], [list(x) for x in lv["vertex"][lv["tris"]].astype(int)]) for i, lv in zip(info, body)]
    # the face with its parts (one lash set): the parts' vertices after the body's
    shown = [k for k, p in enumerate(parts) if not p["id"].startswith("lashes-") or p["id"] == "lashes-01"]
    at = np.cumsum([len(pos)] + [len(parts[k]["pos"]) for k in shown])
    whole = np.concatenate([pos] + [parts[k]["pos"] for k in shown])
    faced = [list(cols[0][1]) + [list(t + at[j]) for j, k in enumerate(shown) for t in parts[k]["tris"]]]
    for i in range(len(info)):
        f = list(cols[i + 1][1])
        for j, k in enumerate(shown):
            lv = part_lv[k][i]
            if lv is not None:
                f += [list(x + at[j]) for x in lv["vertex"][lv["tris"]].astype(int)]
        faced.append(f)
    size = 360
    rows = [(pos, (lo, hi), "34", lambda n, f, c: f"{n}: body {len(f)} triangles", None),
            (whole, head, "34", lambda n, f, c: f"{n}: the face, {len(f)} with its parts", faced)]
    for i, k in enumerate(POSES):
        P = poses[i + 1]
        rows.append((P, (P.min(0), P.max(0)), "34", lambda n, f, c, k=k: f"{n}: {k}", None))
    img = Image.new("RGB", (size * len(cols), size * len(rows)), (255, 255, 255))
    for r, (P, frame, view, label, alt) in enumerate(rows):
        for c, (name, f) in enumerate(cols):
            f = alt[c] if alt else f
            img.paste(render(P, f, view, size, wire=True, frame=frame, label=label(name, f, c)), (c * size, r * size))
    dst = ROOT / "docs/adam/phase-10/levels.png"
    dst.parent.mkdir(parents=True, exist_ok=True)
    img.save(dst, optimize=True)
    print(dst)


if __name__ == "__main__":
    main()
