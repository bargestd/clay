"""The muscle definition's relief (ADR-0044): a sculpted man's muscles carried onto hm08, as slopes in its UVs.

    node tools/py.mjs tools/human/definition.py          # then: node tools/py.mjs tools/human/wrinkles.py

hm08's mesh is about 19 mm between vertices over the belly: it can't hold the grooves between the abs, so the relief is
drawn by the skin's shader and the mesh, the rig and the clothes stay as they are. The source is "Practice Muscular Man
Anatomy Study" by AaronJOlson (CC BY 4.0), 69.8k triangles, arms straight out, no head or hands.

1. **Pose.** The pack's max-muscle young man is posed arms out (linear blend skinning on the pack's rig), to the sculpt's.
2. **Register.** Paired landmarks (the trunk's by hand, rings round the limbs) give a warp (r kernel); then every body
   vertex moves along its normal to the sculpt, the moves kept smooth (a Laplacian, loosened in steps). The head,
   hands and feet are not matched.
3. **Detail.** The sculpt less itself smoothed (FORM_M): what is left is the muscles' relief, not the body's build,
   so any body carries it over its own. Its slope is taken in the smooth form's tangent plane, both sides averaged.
4. **Bake.** Per texel of hm08's UVs: the nearest sculpt point's slope, turned from the registered triangle's frame to
   the real one's (the rotation alone, so a slope stays a slope), written as the height's change per UV (m).
5. **Veins** are drawn (the sculpt has none): curves over the arms and the lower belly.

Writes tools/human/definition/relief.png (1024², kept in git: R, G the slopes, B the groove's depth, A the veins'
height) and relief.json, and the numbers in docs/adam/definition/relief.json. tools/human/wrinkles.py puts the
relief in its atlas' fourth tile: the skin's program is at the GPU's 16 texture units.
"""
from __future__ import annotations

import json
import re
import struct
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402
from scipy import ndimage, sparse  # noqa: E402
from scipy.sparse import linalg as sl  # noqa: E402
from scipy.spatial import cKDTree  # noqa: E402

from compare_heads import Surface, vertex_normals  # noqa: E402
from hbas import read_base  # noqa: E402
from htgt import read_bundle  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "public/data/v1/npc/human"
SOURCE_ID = "muscular-man-aaronjolson"
GLB = ROOT / f".cache/sources/{SOURCE_ID}/download/practice_muscular_man_anatomy_study.glb"
OUT = ROOT / "tools/human/definition"
DOCS = ROOT / "docs/adam/definition"
N = 1024
FORM_M = 0.022  # the sculpt's smoothing (its own scale): the form the relief is taken from
RIPPLE_M = 0.004  # its facets' ripple, taken off first
SLOPE_RANGE = 1.2  # metres of height per UV at ±1 in R, G
GROOVE_M = 0.005  # B's ±1
VEIN_M = 0.001  # A's ±1
MID_X = 0.0065  # the sculpt's middle
SLOPE_MAX = 1.4


def ss(a: float, b: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


# ---- the sculpt
def read_glb(path: Path) -> tuple[np.ndarray, np.ndarray]:
    """positions (Y up, Z forward) and triangles, welded"""
    raw = path.read_bytes()
    assert raw[:4] == b"glTF"
    n = struct.unpack_from("<I", raw, 12)[0]
    j = json.loads(raw[20:20 + n])
    off = 20 + n + 8

    def acc(i: int, dt: str, w: int) -> np.ndarray:
        a = j["accessors"][i]
        bv = j["bufferViews"][a["bufferView"]]
        assert bv.get("byteStride", 0) in (0, np.dtype(dt).itemsize * w)
        return np.frombuffer(raw, dt, a["count"] * w, off + bv.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, w)
    p = j["meshes"][0]["primitives"][0]
    q = acc(p["attributes"]["POSITION"], "<f4", 3).astype(float)
    t = acc(p["indices"], "<u4", 1).reshape(-1, 3).astype(int)
    q = np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1)  # the file's root matrix
    _, i, inv = np.unique(np.round(q / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    t = inv.ravel()[t]
    return q[i] - [MID_X, 0, 0], t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]


def cotan(p: np.ndarray, t: np.ndarray):
    n, rows, cols, vals = len(p), [], [], []
    for k in range(3):
        i, j, l = t[:, k], t[:, (k + 1) % 3], t[:, (k + 2) % 3]
        u, v = p[i] - p[l], p[j] - p[l]
        c = np.clip(0.5 * (u * v).sum(1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-12), 0, 5)
        rows += [i, j]
        cols += [j, i]
        vals += [c, c]
    a = sparse.coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), (n, n)).tocsr()
    ar = 0.5 * np.linalg.norm(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), axis=1)
    m = np.zeros(n)
    for k in range(3):
        np.add.at(m, t[:, k], ar / 3)
    return sparse.diags(np.asarray(a.sum(1)).ravel()) - a, sparse.diags(m)


def smoother(p, t):
    k, m = cotan(p, t)

    def smooth(f, sigma, steps=3):
        lu = sl.splu((m + (sigma ** 2 / 2 / steps) * k).tocsc())
        for _ in range(steps):
            f = lu.solve(m @ f)
        return f
    return smooth


# ---- our body
def our_man():
    """the max-muscle young man: positions, joints (m)"""
    man = json.loads((PACK / "human.json").read_text())
    rig = json.loads((PACK / "rig.json").read_text())
    base = read_base(PACK / "base.bin")
    _, jt = read_bundle(PACK / "rig-joints.htgt")
    p = np.asarray(base["pos"], float).copy()
    j = np.array(rig["joints"]["base"], float).reshape(-1, 3).copy()
    want = {"gender": "male", "age": "young", "muscle": "max", "weight": "average"}
    gid = 0
    for b in man["bundles"]:
        _, ts = read_bundle(PACK / b["file"])
        for meta, (i, d) in zip(b["targets"], ts):
            f = meta.get("factors")
            if f and not any(k in ("height", "proportions", "cup", "firmness") for k in f) and all(want.get(k) == v for k, v in f.items()):
                p[i] += d
                ji, jd = jt[gid]
                j[ji] += jd
            gid += 1
    return base, rig, p, j


def rig_weights() -> np.ndarray:
    raw = (PACK / "rig-weights.bin").read_bytes()
    _, _, nb, n, _ = struct.unpack_from("<4sHHII", raw, 0)
    off = np.frombuffer(raw, "<u4", n + 1, 16)
    p = 16 + 4 * (n + 1)
    m = int(off[-1])
    b = np.frombuffer(raw, "u1", m, p)
    p += m + (m & 1)
    w = np.frombuffer(raw, "<u2", m, p).astype(float)
    out = np.zeros((n, nb))
    for k in range(n):
        out[k, b[off[k]:off[k + 1]]] = w[off[k]:off[k + 1]]
    return out / out.sum(1, keepdims=True)


def turn_to(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), a @ b
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def arms_out(p, j, w, rig, leg_deg=3.0, clav_deg=16.0):
    """the arms straight out along x, the legs a little apart"""
    bones = rig["bones"]
    at_name = {b["name"]: i for i, b in enumerate(bones)}
    kids: dict[int, list[int]] = {i: [] for i in range(len(bones))}
    for i, b in enumerate(bones):
        if b["parent"] >= 0:
            kids[b["parent"]].append(i)

    def under(i):
        return [i] + [x for k in kids[i] for x in under(k)]
    mats = np.tile(np.eye(4), (len(bones), 1, 1))
    head = lambda n: j[bones[at_name[n]]["head"]]  # noqa: E731

    def turn(name, r, c):
        m4 = np.eye(4)
        m4[:3, :3], m4[:3, 3] = r, c - r @ c
        for i in under(at_name[name]):
            mats[i] = m4 @ mats[i]

    def now(name, by):
        return (mats[at_name[by]] @ np.append(head(name), 1))[:3]

    def about_z(a):
        return np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    for s, sg in (("L", 1), ("R", -1)):
        turn(f"clavicle.{s}", about_z(np.radians(clav_deg) * sg), head(f"clavicle.{s}"))
        sh, el = now(f"upperarm01.{s}", f"shoulder01.{s}"), now(f"lowerarm01.{s}", f"upperarm02.{s}")
        turn(f"upperarm01.{s}", turn_to(el - sh, np.array([sg, 0.0, 0])), sh)
        el, wr = now(f"lowerarm01.{s}", f"upperarm02.{s}"), now(f"wrist.{s}", f"lowerarm02.{s}")
        turn(f"lowerarm01.{s}", turn_to(wr - el, np.array([sg, 0.0, 0])), el)
        turn(f"upperleg01.{s}", about_z(np.radians(leg_deg) * sg), head(f"upperleg01.{s}"))
    h = np.concatenate([p, np.ones((len(p), 1))], 1)
    return np.einsum("vb,bij,vj->vi", w, mats[:, :3, :], h, optimize=True)


# ---- the landmarks: (where on the surface, the sculpt's x, y, ours x, y); F front, B back, S the side
TRUNK = [
    ("F", 0, 1.665, 0, 1.425), ("F", 0, 1.495, 0, 1.235), ("F", 0, 1.58, 0, 1.325), ("F", .13, 1.458, .088, 1.222),
    ("F", .20, 1.49, .160, 1.275), ("F", .12, 1.56, .10, 1.315), ("F", 0, 1.23, 0, 1.053), ("F", 0, 1.36, 0, 1.145),
    ("F", 0, 1.10, 0, .955), ("F", 0, 1.005, 0, .875), ("F", .10, 1.085, .10, .955), ("S", .175, 1.18, .146, 1.06),
    ("S", .18, 1.27, .127, 1.125), ("S", .19, 1.36, .138, 1.205), ("S", .25, 1.45, .185, 1.255), ("B", 0, 1.70, 0, 1.44),
    ("B", 0, 1.50, 0, 1.27), ("B", 0, 1.30, 0, 1.10), ("B", 0, 1.165, 0, 1.0), ("B", .12, .925, .09, .825),
    ("B", .11, 1.10, .09, .94), ("B", .13, 1.55, .11, 1.32), ("B", .12, 1.40, .09, 1.2), ("F", .09, 1.36, .062, 1.15),
    ("F", .09, 1.23, .065, 1.053),
]
ARM = ((.30, .235), (.36, .30), (.43, .37), (.50, .455), (.56, .51), (.64, .585), (.74, .655), (.835, .72))
LEG = ((.90, .78), (.80, .67), (.70, .57), (.62, .49), (.55, .42), (.45, .33), (.32, .23), (.20, .145), (.10, .085))
NAVEL = np.array([0, 1.053])


def soup(p, t, per=4e-6):
    n = vertex_normals(p, t, len(p))
    ar = 0.5 * np.linalg.norm(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), axis=1)
    i = np.repeat(np.arange(len(t)), np.maximum(1, np.ceil(ar / per).astype(int)))
    r = np.random.default_rng(1).random((len(i), 2))
    s = np.sqrt(r[:, 0])
    w = np.stack([1 - s, s * (1 - r[:, 1]), s * r[:, 1]], 1)[:, :, None]
    return (p[t[i]] * w).sum(1), (n[t[i]] * w).sum(1)


def pick(s, n, kind, x, y):
    if kind in "FB":
        c = s[(np.hypot(s[:, 0] - x, s[:, 1] - y) < .008) & ((n[:, 2] > 0) if kind == "F" else (n[:, 2] < 0))]
        z = c[:, 2]
        return c[z > np.quantile(z, .7) if kind == "F" else z < np.quantile(z, .3)].mean(0)
    if kind == "S":
        c = s[(np.abs(s[:, 1] - y) < .006) & (np.abs(s[:, 0] - x) < .04)]
        return c[np.argsort(-np.sign(x) * c[:, 0])[:40]].mean(0)
    c = s[(np.abs(s[:, 0] - x) < .005) & (np.abs(s[:, 1] - y) < .16)]  # round an arm: top, under, front, back
    key = {"T": -c[:, 1], "U": c[:, 1], "a": -c[:, 2], "b": c[:, 2]}[kind]
    return c[np.argsort(key)[:25]].mean(0)


def leg_ring(s, y, sg):
    c = s[(np.abs(s[:, 1] - y) < .005) & (s[:, 0] * sg > .005)]
    return [c[np.argsort(k)[:25]].mean(0) for k in (-sg * c[:, 0], sg * c[:, 0], -c[:, 2], c[:, 2])]


def landmarks(ours, sculpt):
    (hs, hn), (qs, qn) = ours, sculpt
    src, dst = [], []
    for kind, x, y, hx, hy in TRUNK:
        for sg in ((1, -1) if x else (1,)):
            dst.append(pick(qs, qn, kind, sg * x, y))
            src.append(pick(hs, hn, kind, sg * hx, hy))
    for sg in (1, -1):
        for sx, hx in ARM:
            for kind in "TUab":
                if sx < .33 and kind == "U":
                    continue
                dst.append(pick(qs, qn, kind, sg * sx, 1.64))
                src.append(pick(hs, hn, kind, sg * hx, 1.42))
        for sy, hy in LEG:
            dst += leg_ring(qs, sy, sg)
            src += leg_ring(hs, hy, sg)
    return np.array(src), np.array(dst)


def warp(a, b, lam=4e-6):
    n = len(a)
    m = np.zeros((n + 4, n + 4))
    m[:n, :n] = np.linalg.norm(a[:, None] - a[None], axis=-1) - lam * n * np.eye(n)
    m[:n, n], m[:n, n + 1:], m[n, :n], m[n + 1:, :n] = 1, a, 1, a.T
    c = np.linalg.lstsq(m, np.concatenate([b, np.zeros((4, 3))]), rcond=None)[0]
    return lambda p: np.linalg.norm(p[:, None] - a[None], axis=-1) @ c[:n] + c[n] + p @ c[n + 1:]


UNMATCHED = re.compile(r"(head|jaw|neck0[23]|eye|oculi|levator|oris|risorius|special|temporalis|orbic|tongue|wrist|finger|metacarpal|toe|foot)")


def register(x0, tri, sculpt: Surface, unmatched):
    nv = len(x0)
    e = np.unique(np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1), axis=0)
    a = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (nv, nv)).tocsr()
    a = a + a.T
    deg = np.maximum(np.asarray(a.sum(1)).ravel(), 1)
    li = sparse.diags(1 / deg) @ (sparse.diags(deg) - a)
    reg = (li.T @ li).tocsr()
    x = x0.copy()
    for lam in (40, 40, 20, 20, 10, 10, 6, 6, 4, 4, 3, 3):
        n = vertex_normals(x, tri, nv)
        c, d, j = sculpt.closest(x, 24)
        fn = np.cross(sculpt.b[j] - sculpt.a[j], sculpt.c[j] - sculpt.a[j])
        fn /= np.linalg.norm(fn, axis=1, keepdims=True)
        ok = ~unmatched & ((fn * n).sum(1) > .5) & (d < .05)
        w = ok / (1 + (d / .02) ** 2)
        goal = x + ((c - x) * n).sum(1, keepdims=True) * n
        x = sl.spsolve((sparse.diags(w) + lam * reg).tocsc(), w[:, None] * goal + lam * (reg @ x0))
    c, d, j = sculpt.closest(x, 24)
    fn = np.cross(sculpt.b[j] - sculpt.a[j], sculpt.c[j] - sculpt.a[j])
    fn /= np.linalg.norm(fn, axis=1, keepdims=True)
    good = ~unmatched & ((fn * vertex_normals(x, tri, nv)).sum(1) > .45) & (d < .02)
    return x, good, d[good], a, deg


# ---- the veins, on the arms-out body: along an arm (x, the angle round it: 0 front, 90 up), and over the belly (x, y)
ARM_VEINS = [
    [(.72, -20), (.66, -5), (.60, 10), (.53, 5), (.47, 12), (.42, 22), (.36, 30), (.30, 38)],
    [(.70, -75), (.64, -60), (.58, -45), (.52, -25), (.48, -8), (.45, 14)],
    [(.66, -5), (.62, -30), (.57, -58), (.51, -70), (.47, -60), (.42, -52)],
    [(.60, 10), (.56, 35), (.50, 55)],
    [(.42, 22), (.385, 5), (.35, 0), (.31, 10)],
]
BELLY_VEINS = [[(.062, .905), (.072, .95), (.060, .995), (.068, 1.03)], [(.072, .95), (.100, .985), (.112, 1.015)]]


def wiggle(q: np.ndarray, seed: int, amp: float) -> np.ndarray:
    r = np.random.default_rng(seed)
    t = np.linspace(0, 1, len(q))
    return sum(amp / k * np.sin(2 * np.pi * (k * 1.7 * t + r.random()))[:, None] * r.normal(size=(1, 3)) * .6 for k in (1, 2, 3)) * np.sin(np.pi * t)[:, None] + q


def spline(pts, n=60):
    pts = np.array(pts, float)
    t = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts * [1, .002] if pts[:, 1].max() > 2 else pts, axis=0), axis=1))])
    from scipy.interpolate import CubicSpline
    return CubicSpline(t / t[-1], pts)(np.linspace(0, 1, n))


def vein_curves(q, tri):
    """the left side's curves on the arms-out body's surface (n, 3) each"""
    s, n = soup(q, tri, 3e-6)
    tree = cKDTree(s)
    out = []
    for k, path in enumerate(ARM_VEINS):
        c = spline(path)
        p = []
        for x, ang in c:
            ring = s[(np.abs(s[:, 0] - x) < .004) & (np.abs(s[:, 1] - 1.42) < .12)]
            mid = .5 * (ring.min(0) + ring.max(0))
            a = np.radians(ang)
            d = np.array([0, np.sin(a), np.cos(a)])
            v = ring - mid
            off = v - (v @ d)[:, None] * d
            off[:, 0] = 0
            f = v[(np.linalg.norm(off, axis=1) < .008) & (v @ d > 0)]
            p.append(mid + (f.mean(0) if len(f) else d * .035))
        out.append(wiggle(np.array(p), 10 + k, .0022))
    for k, path in enumerate(BELLY_VEINS):
        p = [pick(s, n, "F", x, y) for x, y in spline(path)]
        out.append(wiggle(np.array(p), 30 + k, .002))
    done = []
    for c in out:
        # on the skin, the snap's jitter smoothed off, then a point a millimetre (nearer than a texel: no beads)
        c = s[tree.query(c)[1]]
        c = ndimage.gaussian_filter1d(c, 2.5, axis=0, mode="nearest")
        at = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])
        k = np.linspace(0, at[-1], max(2, int(at[-1] / .001)))
        done.append(np.stack([np.interp(k, at, c[:, i]) for i in range(3)], 1))
    return done


def main() -> None:
    t0 = time.time()
    p, t = read_glb(GLB)
    base, rig, real, joints = our_man()
    tri, uvt = [], []
    for f, q in zip(base["faces"], base["faceUv"]):
        f, q = [int(x) for x in f if int(x) != 0xFFFF], [int(x) for x in q if int(x) != 0xFFFF]
        for k in range(1, len(f) - 1):
            tri.append((f[0], f[k], f[k + 1]))
            uvt.append((q[0], q[k], q[k + 1]))
    tri, uvt = np.array(tri), np.array(uvt)
    uv = np.asarray(base["uv"], float)
    w = rig_weights()
    posed = arms_out(real, joints, w, rig)

    # ---- registered
    src, dst = landmarks(soup(posed, tri), soup(p, t))
    fit = warp(src, dst)
    x0 = np.concatenate([fit(posed[i:i + 2000]) for i in range(0, len(posed), 2000)])
    names = np.array([b["name"] for b in rig["bones"]])[w.argmax(1)]
    unmatched = np.array([bool(UNMATCHED.match(n)) for n in names]) | (posed[:, 1] > 1.52)
    surf = Surface(p, t)
    x, good, dist, adj, deg = register(x0, tri, surf, unmatched)
    print(f"registered: {good.sum()} vertices, {1000 * np.median(dist):.2f} mm median, {1000 * np.quantile(dist, .95):.2f} p95")

    # ---- the sculpt's detail
    smooth = smoother(p, t)
    fine, form = smooth(p, RIPPLE_M, 1), smooth(p, FORM_M)
    nf, n0 = vertex_normals(fine, t, len(p)), vertex_normals(form, t, len(p))
    h = ((fine - form) * n0).sum(1)
    h = h - smooth(h, .05)
    g = n0 - nf / np.maximum((nf * n0).sum(1), .25)[:, None]
    g *= np.minimum(1, SLOPE_MAX / np.maximum(np.linalg.norm(g, axis=1), 1e-9))[:, None]

    # ---- the texels
    owner, bary = np.full((N, N), -1), np.zeros((N, N, 3))
    px = np.stack([uv[:, 0] * N, (1 - uv[:, 1]) * N], 1)
    for k, u in enumerate(uvt):
        a, b, c = px[u]
        lo = np.maximum(np.floor(np.minimum(np.minimum(a, b), c) - .5).astype(int), 0)
        hi = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c) + .5).astype(int), N - 1)
        m = np.stack([b - a, c - a], 1)
        if (hi < lo).any() or abs(np.linalg.det(m)) < 1e-12:
            continue
        yy, xx = np.mgrid[lo[1]:hi[1] + 1, lo[0]:hi[0] + 1]
        l = (np.stack([xx.ravel() + .5, yy.ravel() + .5], 1) - a) @ np.linalg.inv(m).T
        l0 = 1 - l.sum(1)
        ins = (l0 >= -1e-6) & (l[:, 0] >= -1e-6) & (l[:, 1] >= -1e-6)
        iy, ix = yy.ravel()[ins], xx.ravel()[ins]
        owner[iy, ix] = k
        bary[iy, ix] = np.stack([l0[ins], l[ins, 0], l[ins, 1]], 1)
    ys, xs = np.nonzero(owner >= 0)
    o, bw = owner[ys, xs], bary[ys, xs]
    ids = tri[o]
    mix = lambda f: (f[ids] * (bw[:, :, None] if f.ndim > 1 else bw)).sum(1)  # noqa: E731
    _, mirror = cKDTree(np.asarray(base["pos"])).query(np.asarray(base["pos"]) * [-1, 1, 1])

    # ---- where it shows: the matched body, faded; off the sculpt's stump of a neck, our navel, the crotch and the cleft
    mask = np.minimum(good, good[mirror]).astype(float)
    for _ in range(5):
        mask = np.minimum(mask, .5 * mask + .5 * ((adj @ mask) / deg))
    mask *= 1 - ss(1.655, 1.70, x[:, 1]) * (np.abs(x[:, 0]) < .16)
    mk, at = mix(mask), mix(posed)
    an = mix(vertex_normals(posed, tri, len(posed)))
    ax, ay = np.abs(at[:, 0]), at[:, 1]
    mk *= 1 - ss(.030, .012, np.hypot(at[:, 0], ay - NAVEL[1])) * (an[:, 2] > 0)
    mk *= 1 - ss(.06, .03, np.hypot(at[:, 0], ay - .845))
    # the sculpt's breastbone is a deep slot and its delt meets its pec in a pit: both eased
    front = ss(-.1, .3, an[:, 2])
    mk *= 1 - .35 * front * ss(.035, .015, ax) * ss(1.22, 1.26, ay)
    mk *= 1 - .75 * front * ss(.060, .025, np.hypot(ax - .195, ay - 1.40))
    back = ss(.1, -.3, an[:, 2])
    trunk = ss(.80, .88, ay) * ss(.26, .20, ax)
    mk *= 1 - back * ss(.075, .045, ax) * ss(.80, .84, ay) * ss(1.08, 1.03, ay)
    # the sculpt is softer over the back and the legs than over the front: raised to read alike
    gain = 1 + .5 * back * trunk * ss(1.05, 1.12, ay) + .6 * ss(.86, .76, ay) * ss(.30, .26, ax) + .25 * ss(.24, .32, ax)

    def read(pts):
        c, d, j = surf.closest(pts, 16)
        a, b, cc = surf.a[j], surf.b[j], surf.c[j]
        v0, v1, v2 = b - a, cc - a, c - a
        d00, d01, d11, d20, d21 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1), (v2 * v0).sum(1), (v2 * v1).sum(1)
        dn = np.maximum(d00 * d11 - d01 * d01, 1e-18)
        w1, w2 = (d11 * d20 - d01 * d21) / dn, (d00 * d21 - d01 * d20) / dn
        ww = np.stack([1 - w1 - w2, w1, w2], 1)
        return (g[t[j]] * ww[:, :, None]).sum(1), (h[t[j]] * ww).sum(1), d
    g1, h1, d1 = read(mix(x))
    g2, h2, d2 = read((x[mirror[ids]] * bw[:, :, None]).sum(1))
    mk *= 1 - ss(.005, .012, np.maximum(d1, d2))
    G, H = .5 * (g1 + g2 * [-1, 1, 1]), .5 * (h1 + h2)

    # ---- the slopes into the real body's surface, per UV
    def frame(q):
        e1, e2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
        n = np.cross(e1, e2)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        fx = e1 / np.maximum(np.linalg.norm(e1, axis=1, keepdims=True), 1e-12)
        fy = np.cross(n, fx)
        return fx, fy, np.stack([np.stack([(e1 * fx).sum(1), (e2 * fx).sum(1)], 1), np.stack([(e1 * fy).sum(1), (e2 * fy).sum(1)], 1)], 1)
    xr, yr, er = frame(x[tri])
    _, _, eb = frame(real[tri])
    f = np.zeros_like(er)
    ok = np.abs(np.linalg.det(eb)) > 1e-12
    f[ok] = er[ok] @ np.linalg.inv(eb[ok])
    u_, _, vt = np.linalg.svd(f)
    rot = u_ @ vt
    d = np.stack([uv[uvt[:, 1]] - uv[uvt[:, 0]], uv[uvt[:, 2]] - uv[uvt[:, 0]]], 2)
    ok = np.abs(np.linalg.det(d)) > 1e-14
    ju = np.zeros_like(eb)
    ju[ok] = eb[ok] @ np.linalg.inv(d[ok])  # the real triangle's dP / d(u, v), in its frame
    g2d = np.einsum("nji,nj->ni", rot[o], np.stack([(G * xr[o]).sum(1), (G * yr[o]).sum(1)], 1))
    duv = np.einsum("nij,ni->nj", ju[o], g2d) * (mk * gain)[:, None]

    # ---- the veins
    vein = np.zeros(len(o))
    for c in vein_curves(posed, tri):
        for side in (1, -1):
            dd, i = cKDTree(c * [side, 1, 1]).query(at, distance_upper_bound=.012)
            near = np.isfinite(dd)
            taper = np.sin(np.pi * np.clip(i[near] / (len(c) - 1), .04, .96)) ** .5
            vein[near] = np.maximum(vein[near], .6 * taper * np.exp(-(dd[near] / .0025) ** 2))

    img = np.zeros((N, N, 4))
    img[ys, xs] = np.stack([duv[:, 0] / SLOPE_RANGE, duv[:, 1] / SLOPE_RANGE, H * mk * gain / GROOVE_M, vein], 1)
    filled = owner >= 0
    far, (iy, ix) = ndimage.distance_transform_edt(~filled, return_indices=True)
    img = np.where((far <= 4)[:, :, None], img[iy, ix], 0)
    OUT.mkdir(parents=True, exist_ok=True)
    DOCS.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.clip(np.round(128 + 127 * img), 1, 255).astype(np.uint8), "RGBA").save(OUT / "relief.png", optimize=True)

    # the nipples' UVs (a woman's breast keeps its own form there): each side's vertex furthest forward of its patch
    nip = []
    for sg in (1, -1):
        sel = np.nonzero((np.hypot(posed[:, 0] - sg * .105, posed[:, 1] - 1.25) < .03) & (posed[:, 2] > .05))[0]
        v = sel[posed[sel, 2].argmax()]
        k, c = np.argwhere(tri == v)[0]
        nip.append([round(float(z), 5) for z in uv[uvt[k, c]]])
    clipped = float((np.abs(duv) > SLOPE_RANGE).any(1).mean())
    meta = {"tool": "tools/human/definition.py", "source": SOURCE_ID, "size": N, "slopeRange": SLOPE_RANGE, "grooveM": GROOVE_M,
            "veinM": VEIN_M, "nippleUv": nip,
            "channels": "R, G the height's change per UV (m) over slopeRange; B the height about the form over grooveM (a groove negative); "
                        "A a vein's height over veinM; each 128 + 127 v"}
    (OUT / "relief.json").write_text(json.dumps(meta, indent=1) + "\n")
    numbers = {"landmarks": len(src), "matchedVertices": int(good.sum()), "distanceMm": {"median": round(1000 * float(np.median(dist)), 2),
               "p95": round(1000 * float(np.quantile(dist, .95)), 2)}, "texels": len(o), "slopesClipped": round(clipped, 6),
               "grooveMm": {"p1": round(1000 * float(np.quantile(H * mk * gain, .01)), 2), "p99": round(1000 * float(np.quantile(H * mk * gain, .99)), 2)},
               "seconds": round(time.time() - t0, 1)}
    (DOCS / "relief.json").write_text(json.dumps(numbers, indent=1) + "\n")
    print(json.dumps(numbers), nip)


if __name__ == "__main__":
    main()
