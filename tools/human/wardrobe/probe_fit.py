"""Wardrobe Phase 0 probe: can a garment authored on one adult be worn at every age?

    node tools/py.mjs tools/human/wardrobe/probe_fit.py [--out docs/adam/wardrobe/phase-0]

A throwaway numpy prototype of PROMPT.md §7.1-7.4 (multi-anchor local-frame binding, two-scale detail, the push-out),
written so the asset decision is made from pictures and numbers. The real kernel is Rust in `wasm/accra-human`
(W14); nothing here ships. Bodies come from `cargo run --example wardrobe_bodies` (.cache/human/wardrobe-bodies.bin).

Garments read from untrusted downloads (MakeHuman's CC0 system assets in .cache/sources, Kobina's Sketchfab files on
the clothing drive) are parsed as text only.
"""
from __future__ import annotations

import argparse
import json
import struct
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import numpy as np  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402
from scipy.spatial import cKDTree  # noqa: E402

from hbas import read_base  # noqa: E402

ROOT = HERE.parents[2]
PACK = ROOT / "public/data/v1/npc/human"
BODIES = ROOT / ".cache/human/wardrobe-bodies.bin"
MH = ROOT / ".cache/sources/makehuman-system-assets/x/clothes"
DRIVE = Path("/Volumes/Arx 1T/clothing")
TO_M = 0.1


# ---------------------------------------------------------------- reading

def read_bodies() -> list[tuple[str, int, np.ndarray]]:
    if not BODIES.exists():
        subprocess.run(["cargo", "run", "-q", "--example", "wardrobe_bodies", "--locked", "--release", "--", str(BODIES)],
                       cwd=ROOT / "wasm/accra-human", check=True, stdin=subprocess.DEVNULL)
    raw = BODIES.read_bytes()
    count, n = struct.unpack_from("<II", raw, 0)
    p, out = 8, []
    for _ in range(count):
        (ln,) = struct.unpack_from("<I", raw, p); p += 4
        label = raw[p:p + ln].decode(); p += ln
        (g,) = struct.unpack_from("<I", raw, p); p += 4
        out.append((label, g, np.frombuffer(raw, "<f4", 3 * n, p).reshape(n, 3).astype(np.float64))); p += 12 * n
    return out


def tris_of(faces) -> np.ndarray:
    t = []
    for f in faces:
        for k in range(1, len(f) - 1):
            t.append((f[0], f[k], f[k + 1]))
    return np.array(t, np.int64)


def read_obj(path: Path, cap: int = 400 << 20) -> tuple[np.ndarray, np.ndarray, list[str]]:
    """positions and triangles of an OBJ (every object merged), as text; negative indices handled"""
    if path.stat().st_size > cap:
        raise ValueError(f"{path}: over {cap >> 20} MB")
    pos, tri, groups, gid, cur = [], [], [], [], ""
    for line in open(path, "r", errors="ignore"):
        if line.startswith("v "):
            a = line.split()
            pos.append((float(a[1]), float(a[2]), float(a[3])))
        elif line.startswith("f "):
            n = len(pos)
            v = [int(c.split("/")[0]) for c in line.split()[1:]]
            v = [i - 1 if i > 0 else n + i for i in v]
            for k in range(1, len(v) - 1):
                tri.append((v[0], v[k], v[k + 1]))
                gid.append(cur)
        elif line.startswith(("o ", "g ")):
            cur = line[2:].strip()
            if cur not in groups:
                groups.append(cur)
    return np.array(pos, np.float64), np.array(tri, np.int64), groups


def read_glb(path: Path, cap: int = 200 << 20) -> tuple[np.ndarray, np.ndarray]:
    """positions (scene graph applied: matrix or TRS) and triangles of every primitive in a GLB's default scene"""
    raw = path.read_bytes()
    if len(raw) > cap or raw[:4] != b"glTF":
        raise ValueError(f"{path}: not a GLB under {cap >> 20} MB")
    jl = struct.unpack_from("<I", raw, 12)[0]
    j = json.loads(raw[20:20 + jl])
    bin_off = 20 + jl + 8
    acc, views = j["accessors"], j["bufferViews"]
    comp = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}

    def read(i):
        a = acc[i]; v = views[a["bufferView"]]
        dt = np.dtype(comp[a["componentType"]]).newbyteorder("<")
        k = width[a["type"]]
        start = bin_off + v.get("byteOffset", 0) + a.get("byteOffset", 0)
        stride = v.get("byteStride", 0)
        if stride and stride != k * dt.itemsize:
            rows = np.frombuffer(raw, np.uint8, stride * a["count"], start).reshape(a["count"], stride)
            return rows[:, : k * dt.itemsize].copy().view(dt).reshape(a["count"], k)
        return np.frombuffer(raw, dt, k * a["count"], start).reshape(a["count"], k)

    def local(n):
        if "matrix" in n:
            return np.array(n["matrix"], float).reshape(4, 4).T
        m = np.eye(4)
        if "scale" in n:
            m = np.diag(list(n["scale"]) + [1.0]) @ m
        if "rotation" in n:
            x, y, z, w = n["rotation"]
            r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                          [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                          [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
            rm = np.eye(4); rm[:3, :3] = r
            m = rm @ m
        if "translation" in n:
            t = np.eye(4); t[:3, 3] = n["translation"]
            m = t @ m
        return m

    P, Tl = [], []
    def walk(i, parent):
        n = j["nodes"][i]
        m = parent @ local(n)
        if "mesh" in n:
            for pr in j["meshes"][n["mesh"]]["primitives"]:
                if pr.get("mode", 4) != 4:
                    continue
                v = read(pr["attributes"]["POSITION"]).astype(np.float64)
                v = v @ m[:3, :3].T + m[:3, 3]
                idx = read(pr["indices"]).reshape(-1).astype(np.int64) if "indices" in pr else np.arange(len(v))
                base = sum(len(x) for x in P)
                P.append(v); Tl.append(idx.reshape(-1, 3) + base)
        for c in n.get("children", []):
            walk(c, m)
    for r in j["scenes"][j.get("scene", 0)]["nodes"]:
        walk(r, np.eye(4))
    return np.concatenate(P), np.concatenate(Tl)


def hm08_frame() -> tuple[np.ndarray, float]:
    """MakeHuman's decimetres to the base's metres: the X flip and the floor lift import_makehuman.py applied"""
    h = np.load(ROOT / ".cache/human/helpers.npz")
    base = read_base(PACK / "base.bin")["pos"]
    raw = h["pos"][: len(base)]
    # helpers.npz holds every hm08 vertex already converted; recover sx and the lift from the base
    from makehuman import read_obj as mh_read  # noqa: PLC0415
    src = mh_read(ROOT / ".cache/sources/makehuman-repo/repo/makehuman/data/3dobjs/base.obj").pos[: len(base)]
    sx = np.sign(np.nanmedian(raw[:, 0] / np.where(np.abs(src[:, 0]) > 1e-3, src[:, 0] * TO_M, np.nan)))
    lift = float(np.median(raw[:, 1] - src[:, 1] * TO_M))
    return np.array([sx, 1.0, 1.0]), lift


# ---------------------------------------------------------------- geometry

def closest_on_tris(p: np.ndarray, a: np.ndarray, b: np.ndarray, c: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """closest points of p on triangles (a, b, c), vectorised (Ericson's regions); returns the point and (u, v, w)"""
    ab, ac, ap = b - a, c - a, p - a
    d1, d2 = (ab * ap).sum(-1), (ac * ap).sum(-1)
    bp = p - b
    d3, d4 = (ab * bp).sum(-1), (ac * bp).sum(-1)
    cp = p - c
    d5, d6 = (ab * cp).sum(-1), (ac * cp).sum(-1)
    va = d3 * d6 - d5 * d4
    vb = d5 * d2 - d1 * d6
    vc = d1 * d4 - d3 * d2
    den = va + vb + vc
    den = np.where(np.abs(den) < 1e-30, 1e-30, den)
    v = vb / den
    w = vc / den
    bary = np.stack([1 - v - w, v, w], -1)
    # edges and vertices
    def put(mask, u, vv, ww):
        bary[mask] = np.stack([u, vv, ww], -1)[mask]
    one, zero = np.ones_like(d1), np.zeros_like(d1)
    t = np.clip(d1 / np.where(d1 - d3 == 0, 1e-30, d1 - d3), 0, 1)
    put((vc <= 0) & (d1 >= 0) & (d3 <= 0), 1 - t, t, zero)
    t = np.clip(d2 / np.where(d2 - d6 == 0, 1e-30, d2 - d6), 0, 1)
    put((vb <= 0) & (d2 >= 0) & (d6 <= 0), 1 - t, zero, t)
    t = np.clip((d4 - d3) / np.where((d4 - d3) + (d5 - d6) == 0, 1e-30, (d4 - d3) + (d5 - d6)), 0, 1)
    put((va <= 0) & ((d4 - d3) >= 0) & ((d5 - d6) >= 0), zero, 1 - t, t)
    put((d1 <= 0) & (d2 <= 0), one, zero, zero)
    put((d3 >= 0) & (d4 <= d3), zero, one, zero)
    put((d6 >= 0) & (d5 <= d6), zero, zero, one)
    q = bary[..., :1] * a + bary[..., 1:2] * b + bary[..., 2:] * c
    return q, bary


def frames(P: np.ndarray, T: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """per triangle: e1, e2, n and the scale (sqrt of the area)"""
    A, B, C = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    e1 = B - A
    n = np.cross(B - A, C - A)
    area = np.linalg.norm(n, axis=1)
    n = n / np.maximum(area, 1e-20)[:, None]
    e1 = e1 / np.maximum(np.linalg.norm(e1, axis=1), 1e-20)[:, None]
    e2 = np.cross(n, e1)
    return e1, e2, n, np.sqrt(np.maximum(area, 1e-20))


def vertex_normals(P: np.ndarray, T: np.ndarray) -> np.ndarray:
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    vn = np.zeros_like(P)
    for k in range(3):
        np.add.at(vn, T[:, k], n)
    return vn / np.maximum(np.linalg.norm(vn, axis=1), 1e-20)[:, None]


def smooth(P: np.ndarray, T: np.ndarray, it: int, lam: float = 0.5) -> np.ndarray:
    """uniform Laplacian smoothing (Taubin's lambda/mu pair, so the shell doesn't shrink)"""
    n = len(P)
    i = np.concatenate([T[:, 0], T[:, 1], T[:, 2], T[:, 1], T[:, 2], T[:, 0]])
    j = np.concatenate([T[:, 1], T[:, 2], T[:, 0], T[:, 0], T[:, 1], T[:, 2]])
    deg = np.bincount(i, minlength=n).astype(float)
    S = P.copy()
    for _ in range(it):
        for f in (lam, -0.53):
            acc = np.zeros_like(S)
            np.add.at(acc, i, S[j])
            avg = acc / np.maximum(deg, 1)[:, None]
            S = S + f * (avg - S) * (deg > 0)[:, None]
    return S


# ---------------------------------------------------------------- binding (§7.1-7.3)

class Binding:
    """K anchors per garment vertex on the body's triangles, each an offset in that triangle's frame (§7.1), blended by
    distance (§7.2). The garment's fine detail (P - smooth(P), §7.3) is kept per anchor in the anchor's own frame, so it
    turns with the body and never with a frame picked by threshold. Offsets and detail grow and shrink with the body's
    local size there (a smoothed per-vertex area ratio): ease and folds are graded, the cloth's thickness is not."""

    def __init__(self, body: np.ndarray, T: np.ndarray, labels_tri: np.ndarray, G: np.ndarray, GT: np.ndarray,
                 allowed: np.ndarray | None, K: int = 4, sigma: float = 0.02, cand: int = 24):
        self.T, self.K, self.GT, self.ref = T, K, GT, body.copy()
        S = smooth(G, GT, 12)
        D = G - S
        cent = body[T].mean(1)
        ok = np.ones(len(T), bool) if allowed is None else allowed[labels_tri]
        idx_ok = np.nonzero(ok)[0]
        _, nn = cKDTree(cent[idx_ok]).query(S, k=cand)
        cands = idx_ok[nn]                                       # (m, cand)
        a, b, c = (body[T[cands, k]] for k in range(3))
        q, bary = closest_on_tris(S[:, None, :], a, b, c)
        d = np.linalg.norm(S[:, None, :] - q, axis=-1)
        order = np.argsort(d, axis=1)[:, :K]
        r = np.arange(len(S))[:, None]
        self.tri, self.bary = cands[r, order], bary[r, order]
        dk = d[r, order]
        w = np.exp(-((dk - dk[:, :1]) ** 2) / sigma ** 2)
        self.w = w / w.sum(1, keepdims=True)
        e1, e2, n, _ = frames(body, T)
        t = self.tri
        off = S[:, None, :] - q[r, order]
        loc = lambda v: np.stack([(v * e1[t]).sum(-1), (v * e2[t]).sum(-1), (v * n[t]).sum(-1)], -1)  # noqa: E731
        self.off = loc(off)                                      # metres, in each anchor's frame
        self.det = loc(np.broadcast_to(D[:, None, :], off.shape))
        self.dist0 = dk[:, 0]

    def scale_field(self, body: np.ndarray) -> np.ndarray:
        """per body vertex: sqrt of its one-ring's area ratio to the reference, smoothed over a few rings"""
        T = self.T
        def ring_area(P):
            ar = np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1)
            acc = np.zeros(len(P))
            for k in range(3):
                np.add.at(acc, T[:, k], ar)
            return acc
        f = np.sqrt(ring_area(body) / np.maximum(ring_area(self.ref), 1e-20))
        i = np.concatenate([T[:, 0], T[:, 1], T[:, 2]]); j = np.concatenate([T[:, 1], T[:, 2], T[:, 0]])
        deg = np.bincount(i, minlength=len(f)) + np.bincount(j, minlength=len(f))
        for _ in range(6):
            acc = np.bincount(i, f[j], len(f)) + np.bincount(j, f[i], len(f))
            f = 0.5 * f + 0.5 * acc / np.maximum(deg, 1)
        return f

    def fit(self, body: np.ndarray, thick: float = 0.004, grade: bool = True) -> np.ndarray:
        e1, e2, n, _ = frames(body, self.T)
        t = self.tri
        A, B, C = (body[self.T[t, k]] for k in range(3))
        q = self.bary[..., :1] * A + self.bary[..., 1:2] * B + self.bary[..., 2:] * C
        if grade:
            f = self.scale_field(body)
            s = (self.bary * f[self.T[t]]).sum(-1)               # (m, K)
        else:
            s = np.ones(t.shape)
        o = self.off.copy()
        o[..., :2] *= s[..., None]
        on = self.off[..., 2]
        o[..., 2] = np.minimum(on, thick) + np.maximum(on - thick, 0) * s
        dd = self.det * s[..., None]
        v = o + dd
        p = q + v[..., :1] * e1[t] + v[..., 1:2] * e2[t] + v[..., 2:] * n[t]
        return (self.w[..., None] * p).sum(1)


def push_out(G: np.ndarray, body: np.ndarray, T: np.ndarray, eps: float = 0.003, rounds: int = 3) -> tuple[np.ndarray, int]:
    """§7.4: a garment vertex closer than eps outside (or inside) the skin is moved out along the skin's normal"""
    bn = vertex_normals(body, T)
    tree = cKDTree(body)
    G = G.copy()
    for _ in range(rounds):
        _, i = tree.query(G, k=8)
        cands = i
        # the nearest triangle through the nearest vertices' one-rings is costly here; the vertex normal is enough
        d = ((G[:, None, :] - body[cands]) * bn[cands]).sum(-1)
        dist = np.linalg.norm(G[:, None, :] - body[cands], axis=-1)
        j = np.argmin(dist, 1)
        r = np.arange(len(G))
        sd = d[r, j]
        bad = (sd < eps) & (dist[r, j] < 0.05)
        if not bad.any():
            break
        G[bad] += (eps - sd[bad])[:, None] * bn[cands[r, j]][bad]
    _, i = tree.query(G)
    inside = (((G - body[i]) * bn[i]).sum(1) < 0)
    return G, int(inside.sum())


def strain(G0: np.ndarray, G1: np.ndarray, T: np.ndarray, B0: np.ndarray | None = None, B1: np.ndarray | None = None) -> np.ndarray:
    """§7.9 per triangle: max |sigma - 1| of the in-plane deformation gradient"""
    def basis(P):
        a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
        u = b - a; v = c - a
        e1 = u / np.maximum(np.linalg.norm(u, axis=1), 1e-20)[:, None]
        n = np.cross(u, v); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-20)[:, None]
        e2 = np.cross(n, e1)
        return np.stack([np.stack([(u * e1).sum(1), (u * e2).sum(1)], 1), np.stack([(v * e1).sum(1), (v * e2).sum(1)], 1)], 2)
    X, Y = basis(G0), basis(G1)
    ok = np.abs(np.linalg.det(X)) > 1e-14
    F = np.zeros_like(X)
    F[ok] = Y[ok] @ np.linalg.inv(X[ok])
    s = np.linalg.svd(F, compute_uv=False)
    return np.max(np.abs(s - 1), axis=1)


# ---------------------------------------------------------------- pictures

SKIN = np.array([181, 140, 110], float)
KNIT = np.array([214, 211, 204], float)


_BARY: dict[int, np.ndarray] = {}


def _bary_grid(L: int) -> np.ndarray:
    if L not in _BARY:
        g = [(i / L, j / L) for i in range(L + 1) for j in range(L + 1 - i)]
        _BARY[L] = np.array([(1 - u - v, u, v) for u, v in g])
    return _BARY[L]


def render(meshes: list[tuple[np.ndarray, np.ndarray, np.ndarray]], view: float, size: int, frame, label: str = "",
           ss: int = 2) -> Image.Image:
    """a z-buffer by dense splatting: every triangle sampled on a barycentric grid fine enough for its size on screen,
    the nearest sample kept per pixel. Each mesh is (positions, triangles, per-triangle RGB); two-sided shading."""
    a = np.radians(view)
    r = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
    lo, hi = frame
    corners = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]) @ r.T
    clo, chi = corners.min(0), corners.max(0)
    span = max(chi[0] - clo[0], chi[1] - clo[1]) * 1.04
    cx, cy = (clo[0] + chi[0]) / 2, (clo[1] + chi[1]) / 2
    W = size * ss
    light = np.array([0.35, 0.5, 0.8]); light /= np.linalg.norm(light)
    pix, dep, col = [], [], []
    for P, T, C in meshes:
        p = P @ r.T
        q = p[T]
        n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
        nn = n / np.maximum(np.linalg.norm(n, axis=1), 1e-20)[:, None]
        shade = 0.35 + 0.65 * np.abs(nn @ light)
        c = np.clip(C * shade[:, None], 0, 255)
        s = np.empty(q.shape[:2] + (2,))
        s[..., 0] = (q[..., 0] - cx) / span * W + W / 2
        s[..., 1] = W / 2 - (q[..., 1] - cy) / span * W
        edge = np.max(np.linalg.norm(s - np.roll(s, 1, axis=1), axis=-1), axis=1)
        L = np.clip(np.ceil(edge * 1.5), 1, 64).astype(int)
        for lv in np.unique(L):
            k = np.nonzero(L == lv)[0]
            B = _bary_grid(int(lv))                                  # (m, 3)
            xy = np.einsum("mk,tkd->tmd", B, s[k])                   # (t, m, 2)
            z = np.einsum("mk,tk->tm", B, q[k, :, 2])
            ix = np.floor(xy[..., 0]).astype(np.int64); iy = np.floor(xy[..., 1]).astype(np.int64)
            ok = (ix >= 0) & (ix < W) & (iy >= 0) & (iy < W)
            pix.append((iy * W + ix)[ok]); dep.append(z[ok])
            col.append(np.broadcast_to(c[k][:, None, :], z.shape + (3,))[ok])
    pix, dep, col = np.concatenate(pix), np.concatenate(dep), np.concatenate(col)
    o = np.lexsort((dep, pix))
    last = np.r_[pix[o][1:] != pix[o][:-1], True]
    img = np.full((W * W, 3), (246, 244, 240), float)
    img[pix[o][last]] = col[o][last]
    im = Image.fromarray(img.reshape(W, W, 3).astype(np.uint8)).resize((size, size), Image.LANCZOS)
    if label:
        ImageDraw.Draw(im).text((6, 5), label, fill=(30, 30, 30), font=ImageFont.load_default())
    return im


def boundary_loops(T: np.ndarray) -> list[np.ndarray]:
    """the open edges' loops (a garment's openings), longest first"""
    e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1)
    u, cnt = np.unique(e, axis=0, return_counts=True)
    b = u[cnt == 1]
    nxt: dict[int, list[int]] = {}
    for x, y in b:
        nxt.setdefault(int(x), []).append(int(y)); nxt.setdefault(int(y), []).append(int(x))
    seen, loops = set(), []
    for s in nxt:
        if s in seen:
            continue
        loop, cur, prev = [s], s, -1
        seen.add(s)
        while True:
            nb = [v for v in nxt[cur] if v != prev and v not in seen]
            if not nb:
                break
            prev, cur = cur, nb[0]
            seen.add(cur); loop.append(cur)
        loops.append(np.array(loop))
    return sorted(loops, key=len, reverse=True)


def sheet(imgs: list[Image.Image], cols: int, title: str) -> Image.Image:
    w, h = imgs[0].size
    rows = (len(imgs) + cols - 1) // cols
    out = Image.new("RGB", (w * cols, h * rows + 26), (255, 255, 255))
    ImageDraw.Draw(out).text((8, 7), title, fill=(0, 0, 0), font=ImageFont.load_default())
    for k, im in enumerate(imgs):
        out.paste(im, ((k % cols) * w, 26 + (k // cols) * h))
    return out


def weld(P: np.ndarray, T: np.ndarray, tol: float = 1e-5) -> tuple[np.ndarray, np.ndarray]:
    """merge vertices closer than tol (exports split them at UV seams) and drop degenerate triangles"""
    tree = cKDTree(P)
    pairs = tree.query_pairs(tol, output_type="ndarray")
    parent = np.arange(len(P))
    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]; x = parent[x]
        return x
    for a, b in pairs:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[max(ra, rb)] = min(ra, rb)
    root = np.array([find(i) for i in range(len(P))])
    uniq, inv = np.unique(root, return_inverse=True)
    T2 = inv[T]
    ok = (T2[:, 0] != T2[:, 1]) & (T2[:, 1] != T2[:, 2]) & (T2[:, 2] != T2[:, 0])
    return P[uniq], T2[ok]


# ---------------------------------------------------------------- the body's places

def contract_labels() -> tuple[np.ndarray, list[str]]:
    j = json.loads((PACK / "contract.json").read_text())
    raw = (PACK / "contract.bin").read_bytes()
    n = struct.unpack_from("<I", raw, 8)[0]
    return np.frombuffer(raw, np.uint8, n, 16).copy(), j["regions"]


def landmarks(body: np.ndarray, T_unused=None) -> dict[str, np.ndarray]:
    j = json.loads((PACK / "contract.json").read_text())["landmarks"]
    return {k: (np.array(v["bary"])[:, None] * body[v["tri"]]).sum(0) for k, v in j.items()}


def ring_centre(body: np.ndarray, labels: np.ndarray, names: list[str], a: str, b: str, T: np.ndarray) -> np.ndarray:
    """the centre of the border between two regions (the neck's base, a wrist, an ankle)"""
    ia, ib = names.index(a), names.index(b)
    la = labels[T]
    tri = np.any(la == ia, 1) & np.any(la == ib, 1)
    return body[np.unique(T[tri])].mean(0)


def signed_dist(G: np.ndarray, body: np.ndarray, bn: np.ndarray, tree: cKDTree) -> np.ndarray:
    d, i = tree.query(G)
    return ((G - body[i]) * bn[i]).sum(1)


def align(G: np.ndarray, g_anchor: np.ndarray, body: np.ndarray, b_anchor: np.ndarray, T: np.ndarray,
          s0: float) -> tuple[np.ndarray, dict]:
    """a similarity about the anchors (the garment's opening on the body's place for it), refined so the garment sits
    outside the skin and close to it: Nelder-Mead over scale and translation"""
    from scipy.optimize import minimize  # noqa: PLC0415
    bn = vertex_normals(body, T)
    tree = cKDTree(body)
    sub = G[np.linspace(0, len(G) - 1, min(len(G), 4000)).astype(int)]

    def place(x, P):
        s, t = x[0], x[1:]
        return b_anchor + s * (P - g_anchor) + t

    def f(x):
        sd = signed_dist(place(x, sub), body, bn, tree)
        near = np.sort(np.abs(sd))[: len(sd) * 2 // 5].mean()
        inside = np.clip(0.004 - sd, 0, 0.05)
        return 40 * inside.mean() + near + 0.5 * (x[0] - s0) ** 2

    best = minimize(f, np.array([s0, 0, 0, 0]), method="Nelder-Mead", options={"xatol": 1e-4, "fatol": 1e-6, "maxiter": 600})
    x = best.x
    P = place(x, G)
    sd = signed_dist(P, body, bn, tree)
    return P, {"scale": round(float(x[0]), 4), "shift_mm": (x[1:] * 1000).round(1).tolist(),
               "inside_pct": round(float((sd < 0).mean() * 100), 2), "median_gap_mm": round(float(np.median(sd) * 1000), 1)}


# ---------------------------------------------------------------- the garment's avatar: its pose and its place

def arm_weights(n: int) -> dict[str, np.ndarray]:
    """per base vertex, the summed skin weight of each side's arm (upperarm01 and every bone below it)"""
    rig = json.loads((PACK / "rig.json").read_text())
    bones = rig["bones"]
    raw = (PACK / "rig-weights.bin").read_bytes()
    nv = struct.unpack_from("<I", raw, 8)[0]
    assert nv == n, (nv, n)
    off = np.frombuffer(raw, "<u4", n + 1, 16)
    m = int(off[n])
    bo = 16 + 4 * (n + 1)
    wo = bo + m + (m & 1)
    bone = np.frombuffer(raw, np.uint8, m, bo)
    w = np.frombuffer(raw, "<u2", m, wo) / 65535.0
    vid = np.repeat(np.arange(n), np.diff(off))
    out = {}
    for side in ("L", "R"):
        root = next(i for i, b in enumerate(bones) if b["name"] == f"upperarm01.{side}")
        chain = {root}
        for i, b in enumerate(bones):                      # bones are listed parents first
            if b["parent"] in chain:
                chain.add(i)
        sel = np.isin(bone, list(chain))
        out[side] = np.bincount(vid[sel], w[sel], n)
    return out


def pose_arms(body: np.ndarray, aw: dict[str, np.ndarray], pivots: dict[str, np.ndarray], angles: dict[str, float]) -> np.ndarray:
    """each arm turned about its shoulder in the front plane (about Z), blended by its skin weight: a probe's LBS"""
    P = body.copy()
    for side, ang in angles.items():
        w = aw[side][:, None] * ang
        c, s_ = np.cos(w[:, 0]), np.sin(w[:, 0])
        d = P - pivots[side]
        x = d[:, 0] * c - d[:, 1] * s_
        y = d[:, 0] * s_ + d[:, 1] * c
        moved = np.stack([x, y, d[:, 2]], 1) + pivots[side]
        P = np.where(aw[side][:, None] > 1e-4, moved, P)
    return P


def band_centre(P: np.ndarray, y0: float, y1: float, xmax: float) -> np.ndarray:
    sel = (P[:, 1] > y0) & (P[:, 1] < y1) & (np.abs(P[:, 0]) < xmax)
    q = P[sel]
    return (q.min(0) + q.max(0)) / 2


def place_on(G: np.ndarray, GT: np.ndarray, kind: str, body: np.ndarray, T: np.ndarray, labels, names, aw) -> tuple[np.ndarray, np.ndarray, dict]:
    """a downloaded garment onto our reference body: uniform scale from its opening's height over the floor (it was
    exported standing on its maker's avatar), its torso's middle on ours, and for tops our arms turned to its sleeves.
    Returns the garment, the reference body posed as its avatar was, and the numbers."""
    L = [l for l in boundary_loops(GT) if len(l) > 10]
    lm = landmarks(body)
    note: dict = {}
    if kind == "top":
        g_open = max((G[l].mean(0) for l in L if abs(G[l].mean(0)[0]) < 0.03), key=lambda c: c[1])
        b_open = ring_centre(body, labels, names, "neck", "torso", T)
    else:
        g_open = max((G[l].mean(0) for l in L if abs(G[l].mean(0)[0]) < 0.03), key=lambda c: c[1])
        b_open = np.mean([lm[k] for k in ("waistFront", "waistBack", "waist.L", "waist.R")], 0)
    s = b_open[1] / g_open[1]
    G = G * s
    y = b_open[1]
    torso = body[labels == names.index("torso")]
    gc = band_centre(G, y - 0.25, y - 0.12, 0.14)
    bc = band_centre(torso, y - 0.25, y - 0.12, 0.14)
    G = G + np.array([bc[0] - gc[0], 0, bc[2] - gc[2]])
    note.update(scale=round(float(s), 4), shift_mm=(np.array([bc[0] - gc[0], 0, bc[2] - gc[2]]) * 1000).round(1).tolist())
    posed = body
    if kind == "top":
        pivots, angles = {}, {}
        for side, sign in (("L", 1), ("R", -1)):
            piv = ring_centre(body, labels, names, f"upperArm.{side}", "torso", T)
            hem = max((G[l].mean(0) for l in L if sign * G[l].mean(0)[0] > 0.12), key=lambda c: sign * c[0])
            elbow = lm[f"elbow.{side}"]
            ab = np.arctan2(elbow[1] - piv[1], elbow[0] - piv[0])
            ag = np.arctan2(hem[1] - piv[1], hem[0] - piv[0])
            pivots[side], angles[side] = piv, float(ag - ab)
        posed = pose_arms(body, aw, pivots, angles)
        note["arms_turned_deg"] = {k: round(float(np.degrees(v)), 1) for k, v in angles.items()}
    return G, posed, note


# ---------------------------------------------------------------- the base layer in every picture

def base_layer_field() -> np.ndarray:
    raw = (PACK / "contract.bin").read_bytes()
    n = struct.unpack_from("<I", raw, 8)[0]
    return np.frombuffer(raw, np.uint8, n, 16 + n) / 255.0


def base_layer_mesh(body: np.ndarray, T: np.ndarray, field: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """the built-in knit vest and shorts (ADR-0012, baseLayer.ts) for the probe's pictures: every body wears it, as
    every minor must. The body's triangles inside the field's 0.5 line (with the margin baseLayerIndices takes),
    lifted off the skin and smoothed outward only, so it bridges hollows and reads as cloth, never as skin."""
    tri = T[np.max(field[T], axis=1) > 0.45]
    used = np.unique(tri)
    bn = vertex_normals(body, T)
    P = body.copy()
    P[used] += bn[used] * 0.004
    for _ in range(10):                                         # outward-only smoothing over the layer's own edges
        S = smooth(P, tri, 1)
        out = ((S - body) * bn).sum(1) > ((P - body) * bn).sum(1)
        P[used] = np.where(out[used, None], S[used], P[used])
    return P, tri


def over_layer(G: np.ndarray, LP: np.ndarray, LT: np.ndarray, eps: float = 0.003, rounds: int = 4) -> tuple[np.ndarray, float]:
    """the probe's stand-in for §8's stack fit: garment vertices less than eps outside the layer below are moved out
    along its normal. Returns the garment and the share of its vertices that were under the layer before."""
    used = np.unique(LT)
    ln = vertex_normals(LP, LT)[used]
    lp = LP[used]
    tree = cKDTree(lp)
    G = G.copy()
    under0 = None
    for _ in range(rounds):
        d, i = tree.query(G)
        sd = ((G - lp[i]) * ln[i]).sum(1)
        bad = (sd < eps) & (d < 0.04)
        if under0 is None:
            under0 = float(((sd < 0) & (d < 0.04)).mean())
        if not bad.any():
            break
        G[bad] += (eps - sd[bad])[:, None] * ln[i][bad]
    return G, under0 or 0.0


# ---------------------------------------------------------------- the probe

def load_garments(bodies, base_pos, T, labels, names):
    """(name, positions on its reference body, triangles, reference body, allowed regions, colour, notes)"""
    out = []
    sx, lift = hm08_frame()
    by = {l: b for l, g, b in bodies}
    allow = lambda *rs: np.isin(np.arange(len(names)), [names.index(r) for r in rs])  # noqa: E731
    body_all = allow(*[r for r in names if not r.startswith(("hand", "scalp", "face"))])
    for mh, col in (("male_casualsuit01", [70, 100, 150]), ("female_casualsuit01", [150, 80, 90])):
        P, GT, _ = read_obj(MH / f"{mh}/{mh}.obj")
        P = P * TO_M * sx + [0, lift, 0]
        if sx[0] < 0:
            GT = GT[:, ::-1]
        P, GT = weld(P, GT, 1e-6)
        # which body was it made on? the raw base or our default adult: the one it sits outside of
        bn_b = vertex_normals(base_pos, T)
        cands = {"raw hm08 base": base_pos, "ref adult 30y": by["ref adult 30y"],
                 "adult average F": by["adult average F"], "adult average M": by["adult average M"]}
        score = {k: float((signed_dist(P, b, vertex_normals(b, T), cKDTree(b)) < 0).mean()) for k, b in cands.items()}
        ref = min(score, key=score.get)
        out.append((f"MakeHuman {mh} (CC0)", P, GT, cands[ref], body_all, col,
                    {"reference": ref, "inside_pct_by_ref": {k: round(v * 100, 2) for k, v in score.items()}}))
    # Kobina's CC-BY downloads (the GLBs carry their licence: BINARYCLOTH, CC-BY-4.0), in inches, standing on
    # their maker's avatar. The OBJ zips on the drive are paid Standard or all-rights-reserved models: not used.
    aw = arm_weights(len(base_pos))
    for title, file, kind, ref, regions, col in (
        ("BINARYCLOTH Men Regular Fit Sporty T-Shirt (CC-BY)", "Apparel/men_regular_apparel_fit_sporty_t-shirt.glb",
         "top", "adult average M", ("torso", "neck", "upperArm.L", "upperArm.R"), [200, 95, 80]),
        ("BINARYCLOTH Women Fashionable Woven Pant (CC-BY, female)", "Apparel/women_fashionable_woven_pant.glb",
         "bottom", "adult average F", ("torso", "thigh.L", "thigh.R", "shin.L", "shin.R"), [95, 110, 140]),
    ):
        G, GT = read_glb(DRIVE / file)
        G, GT = weld(G * 0.0254, GT, 1e-4)
        P, posed, note = place_on(G, GT, kind, by[ref], T, labels, names, aw)
        out.append((title, P, GT, posed, allow(*regions), col, {"align": note, "unit": "inch", "reference": ref,
                                                                  "source": file}))
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "docs/adam/wardrobe/phase-0"))
    a = ap.parse_args()
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    bodies = read_bodies()
    base = read_base(PACK / "base.bin")
    T = tris_of(base["faces"])
    base_pos = base["pos"].astype(np.float64)
    labels, names = contract_labels()
    labels_tri = labels[T[:, 0]]
    garments = load_garments(bodies, base_pos, T, labels, names)
    field = base_layer_field()
    by = {l: b for l, g, b in bodies}
    numbers = {"bodies": [l for l, g, b in bodies], "garments": []}
    tile = 240
    rows, fronts = [], []
    for name, P, GT, ref, allowed, col, note in garments:
        bn = vertex_normals(ref, T)
        P, inside0 = push_out(P, ref, T, 0.003)          # the import's pre-fit push-out (§10 step 5)
        tb = time.time()
        bind = Binding(ref, T, labels_tri, P, GT, allowed)
        bind_ms = (time.time() - tb) * 1000
        female = "female" in name
        sweep = [l for l, g, b in bodies if g == (2 if female else 3)]
        builds = [l for l, g, b in bodies if g == 1 and l.startswith("adult") and (l.endswith(" F") == female)]
        rec = {"garment": name, "vertices": len(P), "triangles": len(GT), "bind_ms": round(bind_ms), **note, "fits": []}
        for group, labs in (("age", sweep), ("build", builds)):
            imgs = []
            for lab in labs:
                B1 = by[lab]
                tf = time.time()
                G1 = bind.fit(B1)
                G1, inside = push_out(G1, B1, T, 0.003)
                fit_ms = (time.time() - tf) * 1000
                st = strain(P, G1, GT)
                # strain against the body's own change of size there: a child's shirt is meant to be smaller
                k = np.cbrt(np.prod(B1.max(0) - B1.min(0)) / np.prod(ref.max(0) - ref.min(0)))
                st_rel = strain(P * k, G1, GT)
                rec["fits"].append({"body": lab, "fit_ms": round(fit_ms), "inside_pct": round(inside / len(G1) * 100, 2),
                                    "strain_p95": round(float(np.percentile(st, 95)), 3),
                                    "strain_rel_p95": round(float(np.percentile(st_rel, 95)), 3)})
                h = B1[:, 1].max()
                fr = (np.array([-0.36 * h, -0.01, -0.3 * h]), np.array([0.36 * h, 1.02 * h, 0.3 * h]))
                LP, LT = base_layer_mesh(B1, T, field)
                G1, under = over_layer(G1, LP, LT)
                rec["fits"][-1]["under_base_layer_pct"] = round(under * 100, 2)
                meshes = [(B1, T, np.tile(SKIN, (len(T), 1))), (LP, LT, np.tile(KNIT, (len(LT), 1))),
                          (G1, GT, np.tile(np.array(col, float), (len(GT), 1)))]
                imgs.append(render(meshes, 0, tile, fr, f"{lab} {h * 100:.0f}cm"))
                if group == "age":
                    imgs.append(render(meshes, 90, tile, fr, "side"))
            rows.append((f"{name} on {group}", imgs))
            if group == "age":
                fronts.append((name, imgs[0::2]))
        numbers["garments"].append(rec)
        print(name, json.dumps(note), f"bind {bind_ms:.0f} ms")
        for f in rec["fits"]:
            print("  ", f)
    for title, imgs in rows:
        slug = title.lower().replace(" ", "-").replace("(", "").replace(")", "").replace(",", "")
        sheet(imgs, 8, f"Wardrobe Phase 0 probe: {title} (each body framed to its height)").save(out / f"probe-{slug}.png")
    t = 200
    summary = Image.new("RGB", (8 * t, len(fronts) * (t + 16) + 30), (255, 255, 255))
    d = ImageDraw.Draw(summary)
    d.text((8, 8), "Wardrobe Phase 0 probe: each garment bound once to an adult and refit to ages 1, 2.5, 6, 11, 15, "
                   "30, 60 and 90, over the base layer every body wears", fill=(0, 0, 0), font=ImageFont.load_default())
    for r, (name, ims) in enumerate(fronts):
        y0 = 30 + r * (t + 16)
        d.text((8, y0), name, fill=(60, 60, 60), font=ImageFont.load_default())
        for k, im in enumerate(ims):
            summary.paste(im.resize((t, t), Image.LANCZOS), (k * t, y0 + 14))
    summary.save(out / "probe-summary.png")
    (out / "probe-fit.json").write_text(json.dumps(numbers, indent=1) + "\n")
    print(f"{time.time() - t0:.1f} s")


if __name__ == "__main__":
    main()
