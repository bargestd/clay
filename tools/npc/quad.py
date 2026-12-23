"""The quad bike of the beaches (Kobina, 21 Dec 2026: Labadi and Laboma), packed by pack_models.py --vehicles after the
bicycles, in the same vertices, as a vehicle of the role `quad` that the street's traffic never spawns (weight 0): the
simulation's beach rides place it (wasm/accra-sim rides.rs, public/data/v1/beach-rides.json) and the game drives it
(wasm/accra-phys vehicle.rs ROLE_QUAD).

Source: models/quad_bike_3d.glb, "Quad Bike 3d" by Tech developers (sketchfab.com/Deepu.Dra), CC BY 4.0,
https://sketchfab.com/3d-models/quad-bike-3d-aa9d465112c8419a832f204e0d97fa52 : 14,925 triangles, nine meshes (body,
plate and guards, lamps, four wheels, handlebar, side lamps), two materials with a colour texture each. The file in
Documents is only read.

What is done to it: its nodes placed, turned to face +x, LENGTH m long, standing on the ground; its triangles sorted
into the vehicle programs' parts by the texture under them (the light panels are paint, so the street's paint colours
them, their scuffs and dried mud kept from the texture; the rest rubber, plastic, metal); the parts of its texture that
show close up laid small in the vehicles' atlas (`draw`, called by pack_models.py build_atlas) in the blue field beside
the motorbike's plate, which nothing else reads.

Three levels, made here: the near one as it came; the middle one reduced to MID_ERR; and a far one to FAR_ERR and a
triangle budget, which it brings itself (the cars' far level is their role's; no role is a quad: src/npc/life.ts).

What moves, marked as the cars' are: the front wheels (axle 0: spun, steered each about its own upright), the rear
wheels (axle 1), the handlebar (axle 3: turned about the steering column by the wheels' own angle).

Its `quad` record in vehicles.json (the vehicle's frame: x forward, y up, z right; m): head (the steering axis: a point,
its way up), saddle (the rider's hip joint), grip (the left hand's place; the right one's mirrored), foot (the left
ankle's place over the footboard, the same), lean (the rider's trunk forward from upright, rad).

    cd pipeline && uv run python ../tools/npc/quad.py --check=<dir>        (its levels as .npz)
    cd pipeline && uv run python ../tools/npc/quad.py --append=<npc dir>   (put, or put again, in a packed set of
                                                                             vehicles, the other models' bytes as they are)
"""
from __future__ import annotations

import json
import struct
import subprocess
import sys
import tempfile
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = next((p for p in (ROOT / "models" / "quad_bike_3d.glb", Path.home() / "Documents" / "quad_bike_3d.glb") if p.exists()), ROOT / "models" / "quad_bike_3d.glb")
NAME = "quad-bike"
#: a working quad (a Grizzly or an Outlander class machine) is 1.9 to 2.1 m long with its racks
LENGTH = 2.08
#: the parts of src/npc/materials.ts, and what turns (tools/npc/bikes.py)
TRIM, PAINT, CHROME, SIGNAL, RUBBER, PLASTIC, HEAD, TAIL = 0, 1, 2, 4, 5, 6, 7, 8
FRONT, REAR, BARS = 1, 2, 4
#: the lower levels: the body's and bars' most triangles, and how far a surface may move (m)
#: the rim's radius, of the tyre's
RIM = 0.60
MID_TRIS, MID_ERR = 2300, 0.02
FAR_TRIS, FAR_ERR = 1000, 0.05

#: the pieces of its two textures kept in the atlas: (texture, source rectangle in its pixels, where in the 1024 px
#: atlas, how bright). The paint's are brought up to white where the panel is clean, as the paint multiplies them
AX, AY = 664, 152
CELLS = {
    "front": (0, (512, 500, 920, 880), (AX + 1, AY + 1, AX + 140, AY + 130), 1.22),
    "rear": (0, (552, 6, 872, 296), (AX + 142, AY + 1, AX + 251, AY + 99), 1.22),
    "nose": (0, (636, 870, 804, 1022), (AX + 253, AY + 1, AX + 309, AY + 52), 1.22),
    "rim": (0, (124, 184, 274, 334), (AX + 253, AY + 56, AX + 317, AY + 120), 1.5),
    "tread": (0, (2, 2, 94, 336), (AX + 319, AY + 1, AX + 359, AY + 143), 1.0),
    "head": (1, (4, 6, 156, 102), (AX + 142, AY + 101, AX + 212, AY + 143), 1.0),
    "tail": (1, (160, 6, 256, 156), (AX + 214, AY + 101, AX + 251, AY + 143), 1.0),
}


def _glb():
    d = SRC.read_bytes()
    n = struct.unpack("<I", d[12:16])[0]
    j, b = json.loads(d[20:20 + n]), d[20 + n + 8:]
    ct = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    nc = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}

    def acc(i):
        a = j["accessors"][i]
        v = j["bufferViews"][a["bufferView"]]
        t, c = np.dtype(ct[a["componentType"]]), nc[a["type"]]
        return np.ndarray((a["count"], c), t, b, v.get("byteOffset", 0) + a.get("byteOffset", 0), (v.get("byteStride") or t.itemsize * c, t.itemsize)).copy()

    def image(k):
        v = j["bufferViews"][j["images"][k]["bufferView"]]
        o = v.get("byteOffset", 0)
        return Image.open(BytesIO(b[o:o + v["byteLength"]])).convert("RGB")
    return j, acc, image


def _matrix(n: dict) -> np.ndarray:
    if "matrix" in n:
        return np.array(n["matrix"], float).reshape(4, 4).T
    m = np.eye(4)
    x, y, z, w = n.get("rotation", (0, 0, 0, 1))
    r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    m[:3, :3] = r * np.array(n.get("scale", (1, 1, 1)))
    m[:3, 3] = n.get("translation", (0, 0, 0))
    return m


def _meshes(j):
    """every mesh node: its name (its mesh's, less its material's), its mesh, its place"""
    out = []

    def walk(i, m):
        n = j["nodes"][i]
        m = m @ _matrix(n)
        if "mesh" in n:
            out.append((j["meshes"][n["mesh"]]["name"].split("_")[0], n["mesh"], m))
        for c in n.get("children", []):
            walk(c, m)
    for r in j["scenes"][j.get("scene", 0)]["nodes"]:
        walk(r, np.eye(4))
    return out


def draw(at: Image.Image) -> None:
    """its texture's pieces in the vehicles' atlas (pack_models.py build_atlas)"""
    _, _, image = _glb()
    im = [image(0), image(1)]
    # (a field of the middle tone round them, so reduced copies of the atlas bring no blue in)
    at.paste((70, 70, 70), (AX, AY, 1024, 296))
    for k, (t, (x0, y0, x1, y1), (u0, v0, u1, v1), gain) in CELLS.items():
        s = im[t].size[0] / (1024 if t == 0 else 512)
        c = im[t].crop(tuple(round(v * s) for v in (x0, y0, x1, y1))).resize((u1 - u0, v1 - v0), Image.LANCZOS)
        a = np.asarray(c).astype(float) * gain
        if k in ("front", "rear", "nose"):
            a = np.maximum(a, 60)                     # (the black of its neighbours, kept off the panels' edges)
            a = a.mean(2, keepdims=True).repeat(3, 2)
        at.paste(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), (u0, v0))


def _reduced(P, N, col, tri, most: int, err: float) -> np.ndarray:
    """the triangles left of `tri` by tools/npc/quadlod.mjs (indices into P)"""
    n, t = len(P), np.ascontiguousarray(tri, np.uint32).reshape(-1)
    with tempfile.TemporaryDirectory() as tmp:
        src, dst = Path(tmp) / "near.bin", Path(tmp) / "out.bin"
        head = np.array([n, len(t)], np.uint32).tobytes() + P.astype("<f4").tobytes() + N.astype("<f4").tobytes() + np.ascontiguousarray(col, np.uint8).tobytes() + bytes(n)
        src.write_bytes(head + bytes((4 - len(head) % 4) % 4) + t.astype("<u4").tobytes())
        subprocess.run(["node", str(ROOT / "tools" / "npc" / "quadlod.mjs"), str(src), str(dst), str(most), str(err)], check=True, cwd=ROOT)
        return np.frombuffer(dst.read_bytes(), "<u4").astype(np.int64).reshape(-1, 3)


def _drum(c, r: float, half: float, sides: int, mark: int, rim, tyre, round_: bool) -> dict:
    """a wheel turned from a tyre's section, the rim a disc set into it (`round_`: with its shoulders and the rim's lip)"""
    P, N, C, R, T = [], [], [], [], []

    def ring(rad, z, nrm, col, part):
        k = len(P)
        for i in range(sides):
            a = 2 * np.pi * i / sides
            P.append((c[0] + rad * np.cos(a), c[1] + rad * np.sin(a), c[2] + z)); N.append(nrm(np.cos(a), np.sin(a))); C.append(col); R.append(part)
        return k
    s = float(np.sign(c[2]))
    # across the tyre from its inner side to its outer: how far out (of r), how far along (of half), the normal's lean
    prof = [(0.45, -0.75, -1.0), (0.86, -0.95, -0.8), (1.0, -0.6, -0.15), (1.0, 0.6, 0.15), (0.86, 0.95, 0.8), (0.60, 0.85, 0.9)] if round_ else \
        [(0.45, -0.8, -1.0), (1.0, -0.8, -0.2), (1.0, 0.8, 0.2), (0.60, 0.9, 0.9)]
    ks = []
    for q, z, l in prof:
        ks.append(ring(q * r, z * half * s, lambda x, y, l=l: (x * (1 - l * l) ** 0.5, y * (1 - l * l) ** 0.5, l * s), tyre, RUBBER))
    inner = ring(0.45 * r, -0.75 * half * s, lambda x, y: (0, 0, -s), tyre, RUBBER)
    d = ring(0.60 * r, (0.6 if round_ else 0.9) * half * s, lambda x, y: (0, 0, s), rim, CHROME)
    lip = [ring(0.60 * r, z * half * s, lambda x, y: (-x, -y, 0), rim, CHROME) for z in ((0.85, 0.6) if round_ else ())]
    for a0, a1 in list(zip(ks[:-1], ks[1:])) + ([tuple(lip)] if lip else []):
        for i in range(sides):
            j = (i + 1) % sides
            T += [(a0 + i, a1 + i, a1 + j), (a0 + i, a1 + j, a0 + j)]
    for k in (inner, d):
        T += [(k, k + i, k + i + 1) for i in range(1, sides - 1)]
    P, N, T = np.array(P, float), np.array(N, float), np.array(T)
    f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    flip = (f * N[T].sum(1)).sum(1) < 0
    T[flip] = T[flip][:, ::-1]
    return {"P": P, "N": N, "C": np.array(C), "R": np.array(R), "M": np.full(len(P), mark), "T": T}


def _lower(P, N, col, part, mark, tri, wheels: list, most: int, err: float, sides: int, round_: bool) -> dict:
    """a lower level: the body and the bars reduced (each triangle then of one part, its corners' commonest), the wheels
    drums of `sides`"""
    turning = np.isin(mark, (FRONT, REAR))
    got = []
    lens = np.isin(part[tri], (HEAD, TAIL)).all(1)
    for sel, m, e in ((tri[(mark[tri] == 0).all(1) & ~lens], int(most * 0.88), err), (tri[lens], 32, 0.03), (tri[(mark[tri] == BARS).all(1)], max(40, int(most * 0.12)), err)):
        got.append(_reduced(P, N, col, sel, m, e))
    t = np.concatenate(got)
    # each triangle one part: its corners' commonest (a tie: the first's)
    pt = part[t]
    one = np.where((pt[:, 1] == pt[:, 2]), pt[:, 1], pt[:, 0])
    key = np.c_[t.reshape(-1), np.repeat(one, 3)]
    u, inv = np.unique(key, axis=0, return_inverse=True)
    v = u[:, 0]
    C = col[v].astype(float)
    # (a corner that came from another part takes this one's colour, not that one's)
    for q in np.unique(one):
        s = (u[:, 1] == q) & (part[v] != q)
        if s.any():
            C[s] = np.median(col[part == q], 0)
    out = {"P": [P[v]], "N": [N[v]], "C": [C], "R": [u[:, 1]], "M": [mark[v]], "T": [inv.reshape(-1, 3)]}
    n = len(v)
    rim, tyre = np.median(col[(part == CHROME) & turning], 0), np.median(col[(part == RUBBER) & turning], 0)
    r = max(np.abs(P[turning][:, 1] - wheels[0][1]))
    for c in wheels:
        on = turning & (np.abs(P - c) < (0.4, 0.4, 0.25)).all(1)
        d = _drum(c, r, float(np.abs(P[on][:, 2] - c[2]).max()), sides, FRONT if c[0] > 0 else REAR, rim, tyre, round_)
        for k in "PNCRM":
            out[k].append(d[k])
        out["T"].append(d["T"] + n)
        n += len(d["P"])
    return {k: np.concatenate(x) for k, x in out.items()}


def quads() -> list[dict]:
    if not SRC.exists():
        print(f"  {NAME}: no {SRC}; left out", file=sys.stderr)
        return []
    from bikes import _smoothed
    j, acc, image = _glb()
    im = [np.asarray(image(k)).astype(float) for k in (0, 1)]
    P, U, T, M, B = [], [], [], [], []
    at = 0
    names = []
    for name, k, m in _meshes(j):
        p = j["meshes"][k]["primitives"][0]
        q = np.c_[acc(p["attributes"]["POSITION"]), np.ones(j["accessors"][p["attributes"]["POSITION"]]["count"])] @ m.T
        t = acc(p["indices"]).reshape(-1, 3).astype(np.int64)
        P.append(np.c_[q[:, 2], q[:, 1], -q[:, 0]])                          # (glTF x left.., z ahead: x ahead, z right)
        U.append(acc(p["attributes"]["TEXCOORD_0"]))
        T.append(t + at)
        M.append(np.full(len(t), p.get("material", 0)))
        B.append(np.full(len(t), len(names)))
        names.append(name)
        at += len(q)
    P, U, T, M, B = np.concatenate(P), np.concatenate(U), np.concatenate(T), np.concatenate(M), np.concatenate(B)
    lo, hi = P[T].reshape(-1, 3).min(0), P[T].reshape(-1, 3).max(0)
    sc = LENGTH / (hi[0] - lo[0])
    P = (P - [0.5 * (lo[0] + hi[0]), lo[1], 0.5 * (lo[2] + hi[2])]) * sc
    # (a triangle's texture place brought to one tile by its middle, so none is split across the texture's edge)
    uv = U[T] - np.floor(U[T].mean(1, keepdims=True))
    # the colour under each triangle: a spread of points in it
    W = np.array([[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4], [2, 2, 1], [1, 2, 2], [2, 1, 2]], float)
    W /= W.sum(1, keepdims=True)

    def sample(t, w):
        out = np.zeros((len(t), 3))
        for k in (0, 1):
            s = M[t] == k
            q = (w @ uv[t[s]]).reshape(-1, 2) % 1.0
            n = im[k].shape[0]
            c = im[k][np.minimum((q[:, 1] * n).astype(int), n - 1), np.minimum((q[:, 0] * n).astype(int), n - 1)]
            out[s] = c.reshape(int(s.sum()), -1, 3).mean(1)
        return out
    allt = np.arange(len(T))
    tone = sample(allt, W)
    wheel_of = np.array([n.startswith("Wheel") for n in names])[B]
    mid = P[T].mean(1)
    mark = np.zeros(len(T), np.uint8)
    axles, radii, tracks = [[], []], [], []
    for k, n in enumerate(names):
        if n.startswith("Wheel"):
            v = P[T[B == k].reshape(-1)]
            c = 0.5 * (v.min(0) + v.max(0))
            mark[B == k] = FRONT if c[0] > 0 else REAR
            axles[0 if c[0] > 0 else 1].append(c)
            radii.append(0.5 * (v[:, 1].max() - v[:, 1].min()))
            tracks.append(abs(c[2]))
    handle = names.index("Handle")
    mark[B == handle] = BARS
    r, xf, xr, track = float(np.mean(radii)), float(np.mean([c[0] for c in axles[0]])), float(np.mean([c[0] for c in axles[1]])), float(np.mean(tracks))
    # ---- the parts: paint where the texture is light, lamps by their mesh, the wheels' rim inside the tyre's bead
    lum = tone.mean(1)
    part = np.full(len(T), PLASTIC, np.uint8)
    body = M == 0
    # (the paint: the light panels; and the darker, scuffed or shaded triangles that run on from them across an edge, so
    # a panel's edge is the panel's and not a saw of its triangles)
    on = body & ~wheel_of & (B != handle)
    pid = np.unique(np.round(P * 5000).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1)
    grid = lambda q: np.sort(pid[T][:, [q, (q + 1) % 3]], 1)
    edges = np.concatenate([grid(0), grid(1), grid(2)])
    _, eid = np.unique(edges, axis=0, return_inverse=True)
    eid = eid.reshape(-1).reshape(3, -1).T
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    paint = on & (lum > 95)
    order = np.argsort(eid.reshape(-1), kind="stable")
    e, f = eid.reshape(-1)[order], np.repeat(np.arange(len(T)), 3)[order]
    same = np.flatnonzero(e[1:] == e[:-1])
    a, b = f[same], f[same + 1]
    ok = (fn[a] * fn[b]).sum(1) > 0.5
    a, b = a[ok], b[ok]
    for _ in range(12):
        g = np.zeros(len(T), bool)
        g[a[paint[b]]] = True
        g[b[paint[a]]] = True
        paint |= g & on & (lum > 42)
    # (not the exhaust's end, the shock absorbers and the tow brackets, as light as the panels but bare metal)
    metal = paint & (np.abs(mid[:, 2]) < 0.27) & (((mid[:, 0] < -0.55) & (mid[:, 1] < 0.66)) | ((mid[:, 0] > 0.6) & (mid[:, 1] < 0.50)))
    part[paint & ~metal] = PAINT
    part[metal] = TRIM
    ce = np.array([c for a in axles for c in a])
    d = np.min([np.hypot(mid[:, 0] - c[0], mid[:, 1] - c[1]) + 10 * (np.sign(mid[:, 2]) != np.sign(c[2])) for c in ce], 0)
    cu = uv.mean(1) % 1.0 * 1024
    in_rim = lambda q, e=0: (q[..., 0] > 120 - e) & (q[..., 0] < 278 + e) & (q[..., 1] > 180 - e) & (q[..., 1] < 338 + e)
    part[wheel_of] = RUBBER
    far_r = np.min([np.where(np.sign(mid[:, 2]) == np.sign(c[2]), np.hypot(P[T][:, :, 0] - c[0], P[T][:, :, 1] - c[1]).max(1), 9) for c in ce], 0)
    part[wheel_of & (far_r < RIM * r)] = CHROME
    if "--radii" in sys.argv:
        print(np.unique(np.round(far_r[wheel_of] / r, 2), return_counts=True))
    lamp = M == 1
    amber = lamp & (tone[:, 0] > 1.35 * tone[:, 2]) & (np.abs(mid[:, 2]) > 0.40) & (mid[:, 0] > 0)
    part[lamp & (mid[:, 0] > 0)] = HEAD
    part[lamp & (mid[:, 0] < 0)] = TAIL
    part[amber] = SIGNAL
    # ---- the atlas's cells: a triangle wholly in one of them, of the part it is for
    want = {"front": PAINT, "rear": PAINT, "nose": PAINT, "rim": CHROME, "tread": RUBBER, "head": HEAD, "tail": TAIL}
    auv = np.zeros((len(T), 3, 2))
    has = np.zeros(len(T), bool)
    for k, (t, (x0, y0, x1, y1), (u0, v0, u1, v1), _) in CELLS.items():
        n = 1024 if t == 0 else 512
        q = uv * n
        q = q - np.floor(q.mean(1, keepdims=True) / n) * n
        s = (M == t) & (part == want[k]) & ~has & (q[..., 0] >= x0 - 1).all(1) & (q[..., 0] <= x1 + 1).all(1) & (q[..., 1] >= y0 - 1).all(1) & (q[..., 1] <= y1 + 1).all(1)
        f = (np.clip(q[s], (x0, y0), (x1, y1)) - (x0, y0)) / (x1 - x0, y1 - y0)
        auv[s] = ((u0 + 0.5, v0 + 0.5) + f * (u1 - u0 - 1, v1 - v0 - 1)) / 1024
        has[s] = True
        print(f"  {NAME}: atlas cell {k}: {int(s.sum())} triangles", file=sys.stderr)
    # ---- a colour a corner: the texture's over its triangle and round it, the paint's as a share of the clean panel
    cc = np.stack([0.5 * sample(allt, np.eye(3)[[c]] * 0.7 + 0.1) + 0.5 * tone for c in range(3)], 1)
    paint = part == PAINT
    cc[paint] = np.clip(cc[paint].mean(2, keepdims=True) * 1.22, 0, 255)
    cc[(part == CHROME)] = np.clip(cc[part == CHROME] * 1.5, 40, 255)
    cc[part == RUBBER] = np.clip(cc[part == RUBBER], 0, 60)
    cc[part == HEAD] = 0.5 * cc[part == HEAD] + 0.5 * np.array((214, 218, 222))
    cc[(part == PLASTIC)] = np.maximum(cc[part == PLASTIC], 18)
    # (thin panels single-sided: the vehicle program draws front faces only)
    sid, cn = _smoothed(P, T)
    key = np.c_[sid, np.repeat(part, 3), np.repeat(mark, 3), np.round(auv.reshape(-1, 2) * 16384).astype(np.int64)]
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    vp, vn, vuv = P[T.reshape(-1)[first]].astype(np.float32), cn[first].astype(np.float32), auv.reshape(-1, 2)[first].astype(np.float32)
    vpart, vmark = np.repeat(part, 3)[first], np.repeat(mark, 3)[first]
    vcol = np.zeros((len(first), 3))
    np.add.at(vcol, inv, cc.reshape(-1, 3))
    vcol = np.round(vcol / np.bincount(inv)[:, None]).astype(np.uint8)
    tri = inv.reshape(-1, 3)
    ok = (tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])
    tri = tri[ok]
    # occlusion: under the body and inside the arches darker
    def occ(p, n, mk):
        y = np.clip(p[:, 1] / 0.75, 0, 1)
        ao = 0.5 + 0.5 * y * y * (3 - 2 * y)
        ao = np.where((n[:, 1] < -0.4) & (mk == 0), 0.45, ao)
        ao = np.where((mk == FRONT) | (mk == REAR), np.maximum(ao, 0.7), ao)
        return np.round(np.clip(ao, 0, 1) * 255).astype(np.uint8)
    wmeta = {"axles": [round(xf, 4), round(xr, 4)], "r": round(r, 4), "track": round(track, 4), "steer": 1}

    near = {"pos": vp, "nrm": vn, "uv": vuv, "part": vpart, "idx": tri.reshape(-1).astype(np.uint32), "col": vcol, "ao": occ(vp, vn, vmark), "wheel": vmark,
            "wmeta": wmeta, "pan": np.zeros(len(vp), np.uint8)}
    # (the reductions weld what only the atlas parted: vertices by place, normal, part and mark)
    k2 = np.c_[np.round(vp * 5000), np.round(vn * 40), vpart, vmark].astype(np.int64)
    _, f2, i2 = np.unique(k2, axis=0, return_index=True, return_inverse=True)
    t2 = i2.reshape(-1)[tri]
    t2 = t2[(t2[:, 0] != t2[:, 1]) & (t2[:, 1] != t2[:, 2]) & (t2[:, 0] != t2[:, 2])]

    def lower(*a) -> dict:
        d = _lower(vp[f2], vn[f2], vcol[f2], vpart[f2], vmark[f2], t2, list(ce), *a)
        q = {"pos": d["P"].astype(np.float32), "nrm": d["N"].astype(np.float32), "part": d["R"].astype(np.uint8), "idx": d["T"].reshape(-1).astype(np.uint32),
             "col": np.round(d["C"]).astype(np.uint8), "wheel": d["M"].astype(np.uint8), "wmeta": wmeta}
        return q | {"uv": np.zeros((len(q["pos"]), 2), np.float32), "ao": occ(q["pos"], q["nrm"], q["wheel"]), "pan": np.zeros(len(q["pos"]), np.uint8)}
    midl, far = lower(MID_TRIS, MID_ERR, 18, True), lower(FAR_TRIS, FAR_ERR, 10, False)
    # ---- the rider's places
    hv = P[T[B == handle].reshape(-1)]
    # (the steering column: the line through the stem, up)
    stem = hv[(np.abs(hv[:, 2]) < 0.035)]
    hc = stem.mean(0)
    ax = np.linalg.svd(stem - hc)[2][0]
    hc[2] = ax[2] = 0
    ax = ax / np.linalg.norm(ax) * np.sign(ax[1])
    grips = hv[hv[:, 2] < hv[:, 2].min() + 0.10]
    grip = 0.5 * (grips.min(0) + grips.max(0))
    r4 = lambda v: [round(float(x), 4) for x in v]
    rec = {"head": r4(hc) + r4(ax), "saddle": r4(SADDLE), "grip": r4(grip), "foot": r4(FOOT), "lean": LEAN}
    H = float(vp[:, 1].max())
    print(f"  {NAME}: {LENGTH:.2f} x {(hi[2] - lo[2]) * sc:.2f} x {H:.2f} m, tyre {2 * r:.3f} m, axles {xf:.3f} {xr:.3f}, track {track:.3f}; triangles {len(tri)} / {len(midl['idx']) // 3} / "
          f"{len(far['idx']) // 3}; {rec}", file=sys.stderr)
    return [{"name": NAME, "role": "quad", "weight": 0.0, "title": "Quad bike", "levels": [near, midl, far],
             "len": LENGTH, "wid": float((hi[2] - lo[2]) * sc), "hgt": H,
             "cabin": {"box": [0.4, -0.4, 0.4, -0.4, 0.5, 1.2, 0.3], "seat": rec["saddle"], "bow": 0}, "quad": rec,
             "credits": 'Quad Bike 3d by Tech developers (Sketchfab), CC BY 4.0'}]


#: the rider's hip joint, the left ankle and the trunk's lean: set from the model's side view (--check)
SADDLE = [-0.20, 0.885, 0.0]
FOOT = [0.10, 0.355, -0.31]
LEAN = 0.3


def append(out: Path) -> None:
    """the quad put at the end of a packed set of vehicles (or in place of the one there), every other model's bytes as
    they are: its near level in the converted cars' two files, the others in vehicles.bin, its record, and the atlas drawn
    again with its cells. A full pack (pack_models.py --vehicles) writes the same"""
    import pack_models as pm
    meta = json.loads((out / "vehicles.json").read_text())
    files = {k: (out / k).read_bytes() for k in ("vehicles.bin", "vehicles0c.bin", "vehicles0g.bin")}
    old = next((m for m in meta["models"] if m["name"] == NAME), None)
    if old:
        assert meta["models"][-1] is old, "the quad is not the last model: pack the vehicles whole"
        files["vehicles.bin"] = files["vehicles.bin"][:old["lods"][1]["v"]]
        files["vehicles0c.bin"] = files["vehicles0c.bin"][:old["lods"][0]["v"]]
        files["vehicles0g.bin"] = files["vehicles0g.bin"][:old["g"]["v"]]
        meta["models"].pop()
    q = quads()[0]
    lods, wheels, g = [], [], None
    for level, d in enumerate(q["levels"]):
        first = level == 0
        v = np.zeros(len(d["pos"]), np.dtype([("p", "<f4", 3), ("n", "i1", 3), ("part", "u1"), ("c", "u1", 3), ("ao", "u1")] + ([("uv", "<u2", 2)] if first else [])))
        part = np.where(d["wheel"] > 0, d["part"] | 128 | ((np.maximum(d["wheel"], 1) - 1) << 5), d["part"]).astype(np.uint8) if level < 2 else d["part"]
        v["p"], v["n"], v["part"], v["c"], v["ao"] = d["pos"], np.round(np.clip(d["nrm"], -1, 1) * 127), part, d["col"], d["ao"]
        if first:
            v["uv"] = np.round(np.clip(d["uv"], 0, 1) * 65535)
        if level < 2:
            wheels.append(d["wmeta"])
        b = v.tobytes() + d["idx"].astype("<u2").tobytes()
        b += b"\0" * (-len(b) % 4)
        assert len(v) < 65536
        for f in (("vehicles0c.bin", "vehicles0g.bin") if first else ("vehicles.bin",)):
            r = {"nv": len(v), "ni": len(d["idx"]), "v": len(files[f]), "i": len(files[f]) + v.nbytes}
            files[f] += b
            if f == "vehicles0g.bin":
                g = r
            else:
                lods.append(r | ({"f": 1} if first else {}))
    lamps = pm.lamp_extents(q["levels"][0]["pos"], q["levels"][0]["part"], q["levels"][0]["idx"])
    meta["models"].append(record(q, lods, wheels, lamps) | {"g": g})
    img, _ = pm.build_atlas(Image.open(pm.SB / "public/assets/city/tex/vehicles_atlas2.webp").convert("RGB"))
    webp = BytesIO()
    img.save(webp, format="WEBP", quality=90, method=6)
    files["vehicles_atlas.webp"] = webp.getvalue()
    files["vehicles.json"] = json.dumps(meta, separators=(",", ":")).encode()
    for k, b in files.items():
        tmp = out / f"{k}.tmp"
        tmp.write_bytes(b)
        tmp.replace(out / k)
        print(f"  {k}: {len(b):,} bytes", file=sys.stderr)


def record(q: dict, lods: list, wheels: list, lamps) -> dict:
    """its record in vehicles.json (pack_models.py too)"""
    return {"name": q["name"], "role": q["role"], "weight": q["weight"], "title": q["title"], "len": round(q["len"], 3), "wid": round(q["wid"], 3),
            "hgt": round(q["hgt"], 3), "lods": lods, "wheels": wheels, "cabin": q["cabin"], "quad": q["quad"]} | ({"lamps": lamps} if lamps else {})


if __name__ == "__main__":
    arg = lambda k: next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith(f"--{k}=")), None)
    if arg("append"):
        append(Path(arg("append")).resolve())
        raise SystemExit
    q = quads()[0]
    if arg("check"):
        d = Path(arg("check"))
        d.mkdir(parents=True, exist_ok=True)
        for k, l in enumerate(q["levels"]):
            np.savez(d / f"quad{k}.npz", **{a: v for a, v in l.items() if isinstance(v, np.ndarray)})
        im = Image.new("RGB", (1024, 1024))
        draw(im)
        im.crop((AX, AY, 1024, 296)).resize((1440, 576)).save(d / "cells.png")
