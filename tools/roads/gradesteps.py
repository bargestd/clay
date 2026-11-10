"""Steps in a grade.bin across lanes: along lines through a site, the grading's value (hi outside a cutting's edge, lo
inside it, linear on the mesh's triangles, as terrainSampler.ts gradeAt) sampled every 0.25 m, and every jump of more
than 5 cm between neighbours (the heightmap under it is smooth, so a jump here is a step in the ground drawn).
  python tools/roads/gradesteps.py GRADE_BIN x0,y0,x1,y1 [x0,y0,x1,y1 ...]
"""
import gzip
import json
import sys

import numpy as np

X0, Y1 = -20000.0, 24000.0


def load(path):
    raw = gzip.decompress(open(path, "rb").read())
    hl = int(np.frombuffer(raw[4:8], "<u4")[0])
    meta = json.loads(raw[8:8 + hl])
    base = 8 + hl + ((-(8 + hl)) % 8)
    sec = {}
    for name, t in meta["sections"].items():
        dt = {"i8": "i1", "u8": "u1", "i16": "<i2", "u16": "<u2", "i32": "<i4", "u32": "<u4", "f32": "<f4"}[t["dtype"]]
        sec[name] = np.frombuffer(raw[base + t["offset"]: base + t["offset"] + t["length"]], dt)
    patches, o = [], 0
    for p in meta["patches"]:
        n = p["w"] * p["h"]
        hi = sec["hi"][o:o + n].astype(np.float64) / 100
        lo = hi + sec["dl"][o:o + n].astype(np.float64) / 100
        sd = sec["sd"][o:o + n].astype(np.float64) / 100
        patches.append((p, hi.reshape(p["h"], p["w"]), lo.reshape(p["h"], p["w"]), sd.reshape(p["h"], p["w"])))
        o += n
    return meta["res"], patches


def tri(a, i, j, tx, ty):
    if tx + ty <= 1:
        return a[j, i] + (a[j, i + 1] - a[j, i]) * tx + (a[j + 1, i] - a[j, i]) * ty
    br = a[j + 1, i + 1]
    return br + (a[j + 1, i] - br) * (1 - tx) + (a[j, i + 1] - br) * (1 - ty)


def grade_at(res, patches, x, y):
    fu, fv = (x - X0) / res, (Y1 - y) / res
    for p, hi, lo, sd in patches:
        qx, qy = fu - p["i0"], fv - p["j0"]
        if 0 <= qx <= p["w"] - 1 and 0 <= qy <= p["h"] - 1:
            i, j = min(int(qx), p["w"] - 2), min(int(qy), p["h"] - 2)
            tx, ty = qx - i, qy - j
            return tri(hi if tri(sd, i, j, tx, ty) >= 0 else lo, i, j, tx, ty)
    return 0.0


if __name__ == "__main__":
    res, patches = load(sys.argv[1])
    for line in sys.argv[2:]:
        x0, y0, x1, y1 = map(float, line.split(","))
        n = int(np.hypot(x1 - x0, y1 - y0) / 0.25)
        v = np.array([grade_at(res, patches, x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n) for k in range(n + 1)])
        d = np.diff(v)
        big = np.flatnonzero(np.abs(d) > 0.05)
        print(f"{line}: {len(big)} steps over 5 cm" + (f", worst {d[big[np.argmax(np.abs(d[big]))]]:+.2f} m at "
              f"{big[np.argmax(np.abs(d[big]))] * 0.25:.1f} m along" if len(big) else ""))
