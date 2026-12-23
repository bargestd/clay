# What stands through a roof of the hand-built beaches: posts, walls, beams and boards that come out over the straw (or the sheets: --roof=zinc).
#   uv run --no-project --with numpy python tools/look/strawcheck.py <whole model .glb> <anchor x,y> [--over=0.03] [--roof=thatch]
# Reads a whole build (blender/landmarks/*_beach.py with ACCRA_LANDMARK_OUT; not the packed files the game loads). Prints, per place, how far it
# stands out, over how many samples, which part it is and where (local metres of the city). A name board on a roof's edge is meant to be there.
import json
import struct
import sys

import numpy as np

F, AN = sys.argv[1], [float(v) for v in sys.argv[2].split(",")]
OVER = next((float(a[7:]) for a in sys.argv if a.startswith("--over=")), 0.03)
ROOF = next((a[7:] for a in sys.argv if a.startswith("--roof=")), "thatch")
CELL = 0.05
b = open(F, "rb").read()
L = struct.unpack_from("<I", b, 12)[0]
J, B = json.loads(b[20:20 + L]), b[20 + L + 8:]
T = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
C = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def acc(i):
    a = J["accessors"][i]; v = J["bufferViews"][a["bufferView"]]; t = np.dtype(T[a["componentType"]]); c = C[a["type"]]
    o = v.get("byteOffset", 0) + a.get("byteOffset", 0); s = v.get("byteStride") or t.itemsize * c
    r = np.frombuffer(B, t, a["count"] * c, o).reshape(-1, c) if s == t.itemsize * c else np.lib.stride_tricks.as_strided(np.frombuffer(B, t, (a["count"] - 1) * s // t.itemsize + c, o), (a["count"], c), (s, t.itemsize))
    r = r.astype(float)
    return r / {5120: 127, 5121: 255, 5122: 32767, 5123: 65535}[a["componentType"]] if a.get("normalized") else r


def turn(q):
    """rotation matrices (n x 3 x 3) of quaternions (n x 4)"""
    x, y, z, w = q.T
    return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1), np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], 1)


def parts():
    """(node, material, triangles n x 3 x (x east, y north, z up)), about the model's own middle; every instance too"""
    for nd in J["nodes"]:
        if "mesh" not in nd:
            continue
        many = nd.get("extensions", {}).get("EXT_mesh_gpu_instancing", {}).get("attributes")
        for p in J["meshes"][nd["mesh"]]["primitives"]:
            v = acc(p["attributes"]["POSITION"])
            if "scale" in nd: v = v * nd["scale"]
            if "rotation" in nd:
                x, y, z, w = nd["rotation"]
                v = v @ np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]).T
            if "translation" in nd: v = v + nd["translation"]
            I = acc(p["indices"]).astype(int).reshape(-1, 3) if "indices" in p else np.arange(len(v)).reshape(-1, 3)
            if many:
                o = acc(many["TRANSLATION"])
                v = np.einsum("nij,nvj->nvi", turn(acc(many["ROTATION"])) if "ROTATION" in many else np.repeat(np.eye(3)[None], len(o), 0), v[None] * (acc(many["SCALE"])[:, None] if "SCALE" in many else 1.0)) + o[:, None]
                I = (I[None] + (np.arange(len(o)) * v.shape[1])[:, None, None]).reshape(-1, 3)
                v = v.reshape(-1, 3)
            yield nd.get("name", ""), J["materials"][p["material"]]["name"] if "material" in p else "-", np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)[I]


def samples(t):
    """points over triangles, no further apart than a cell"""
    n = np.ceil(np.maximum.reduce([np.linalg.norm(t[:, i] - t[:, (i + 1) % 3], axis=1) for i in range(3)]) / (CELL * 0.8)).astype(int).clip(1, 400)
    for k in np.unique(n):
        q = t[n == k]
        i, j = np.meshgrid(np.arange(k + 1), np.arange(k + 1)); m = i + j <= k; i, j = i[m] / k, j[m] / k
        for s in range(0, len(q), max(1, 400000 // len(i))):
            r = q[s:s + max(1, 400000 // len(i))]
            yield (r[:, None, 0] * (1 - i - j)[None, :, None] + r[:, None, 1] * i[None, :, None] + r[:, None, 2] * j[None, :, None]).reshape(-1, 3), np.repeat(np.arange(len(r)), len(i))


def main():
    every = list(parts())
    straw = np.concatenate([t for _, m, t in every if ROOF in m])
    lo = straw[..., :2].reshape(-1, 2).min(0) - 1
    w, h = (np.ceil((straw[..., :2].reshape(-1, 2).max(0) + 1 - lo) / CELL)).astype(int)
    top = np.full(w * h, -1e9)
    at = lambda p: ((p[:, 0] - lo[0]) / CELL).astype(int) + ((p[:, 1] - lo[1]) / CELL).astype(int) * w
    for p, _ in samples(straw):
        np.maximum.at(top, at(p), p[:, 2])
    found = {}
    for node, mat, t in every:
        if ROOF in mat:
            continue
        a, z = t[..., :2].min(1), t[..., :2].max(1)
        t = t[(z > lo + CELL).all(1) & (a < lo + np.array([w - 1, h - 1]) * CELL).all(1)]
        for p, _ in samples(t):
            k = ((p[:, :2] > lo) & (p[:, :2] < lo + np.array([w - 1, h - 1]) * CELL)).all(1); p = p[k]
            d = p[:, 2] - top[at(p)]
            # (out of the straw by a little to a metre: what is higher is another roof's)
            o = (d > OVER) & (d < 1.0)
            for q, e in zip(p[o], d[o]):
                key = (node.rsplit("_", 1)[0] if node.startswith("near_") else node, mat, round(q[0] / 0.5), round(q[1] / 0.5))
                f = found.setdefault(key, [0, 0.0, None])
                f[0] += 1
                if e > f[1]: f[1], f[2] = e, q
    for (node, mat, _, _), (n, e, q) in sorted(found.items(), key=lambda r: (r[0][0], r[0][1], -r[1][1])):
        print(f"{e:5.2f} m out, {n:5d} points  {q[0] + AN[0]:9.2f},{q[1] + AN[1]:9.2f} z {q[2]:6.2f}  {node}  {mat}")
    print(len(found), "places")


if __name__ == "__main__":
    main()
