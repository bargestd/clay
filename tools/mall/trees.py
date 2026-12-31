"""The second half of tools/mall/trees.mjs: Eden Tree's meshes clipped to the court's shape and packed small, its twig cells and bark as two pictures.
public/mall/trees.bin: "FIG1", then for each tree its near and its mid crown and bark: u32 vertices, u32 indices; a vertex 16 bytes (three i16 1/4096 m, the shade or occlusion
0..255 as i16; three i8 of its normal and one of nothing; two u16 of its uv, a crown's 0..1 of its picture, a bark's 0..16 turns); then u16 indices, padded to 4."""
import json, struct, sys
import numpy as np
from PIL import Image
from scipy import ndimage

tmp, out = sys.argv[1], sys.argv[2]
raw = open(f"{tmp}/trees.acr", "rb").read(); n = struct.unpack("<I", raw[4:8])[0]; meta = json.loads(raw[8:8 + n]); at = 8 + n + (8 - (8 + n) % 8) % 8
sec = {k: np.frombuffer(raw, {"i16": np.int16, "i8": np.int8, "u8": np.uint8, "u16": np.uint16, "u32": np.uint32, "f32": np.float32}[s["dtype"]], s["count"], at + s["offset"]) for k, s in meta["sections"].items()}
size = json.load(open(f"{tmp}/sizes.json")); AW, AH = size["atlas"]
# the clipped crown: how wide at which height (m), from the video: flat on top, drawn in below
Y = np.array([1.62, 1.85, 2.15, 2.5, 2.85, 3.1, 3.24, 3.32]); R = np.array([0.34, 0.62, 0.86, 1.00, 1.05, 1.03, 0.95, 0.82]); TOP = 3.32

def part(name, i, crown):
    a, c = meta["ranges"][name][2 * i:2 * i + 2]; ix = sec[f"{name}_idx"][a:a + c].astype(np.int64); used, ix = np.unique(ix, return_inverse=True)
    p = sec[f"{name}_pos"].reshape(-1, 4)[used, :3] / 1024.0; q = sec[f"{name}_nrm"].reshape(-1, 4)[used, :3] / 127.0; uv = sec[f"{name}_uv"].reshape(-1, 2)[used].copy()
    d = sec[f"{name}_leaf"].reshape(-1, 4)[used, 0] / 255.0 * 4.0 if crown else sec[f"{name}_ao"].reshape(-1, 4)[used, 0] / 255.0
    return p.copy(), q.copy(), uv, d.copy(), ix.reshape(-1, 3)

def cards(ix, n):
    """which card each corner is of: what hangs together by its triangles"""
    root = np.arange(n)
    for _ in range(8):
        m = root[ix].min(1)
        for k in range(3): np.minimum.at(root, ix[:, k], m)
    return np.unique(root, return_inverse=True)[1]

class Shape:
    """the grown crown laid into the clipped one: each height moved to its own, each slice scaled to that height's width. Smooth, and the same for limbs and leaves, so they stay joined"""
    def __init__(self, c):
        self.lo, self.hi = np.percentile(c[:, 1], [2, 98]); self.mid = np.median(c[:, [0, 2]], 0); r = np.hypot(*(c[:, [0, 2]] - self.mid).T)
        self.y = np.linspace(self.lo, self.hi, 9); w = (self.hi - self.lo) / 7
        self.cut = None; self.c = c; self.r = np.array([np.percentile(r[np.abs(c[:, 1] - y) < w], 92) for y in self.y]); self.r = np.maximum(np.convolve(np.pad(self.r, 1, "edge"), [0.25, 0.5, 0.25], "valid"), 0.12)
        # (then clipped: where the leaves stand proud of the shape, or short of it, over or beside a place, all that is there is moved with them)
        for _ in range(5): self.cut = (self.cut or []) + [self(c)]
        self.by = self.cut[-1] - self.first(c)
    def first(self, p):
        cut, self.cut = self.cut, None; q = self(p); self.cut = cut; return q
    def near(self, p):
        """a limb, or a leaf that was not there when the shape was cut: it goes with the leaves round it, by the mean of how those were moved"""
        q = self.first(p); f = self.first(self.c); w = np.exp(-((q[:, None] - f[None]) ** 2).sum(2) / (2 * 0.16 ** 2)) + 1e-9; on = np.clip((q[:, 1] - 1.6) / 0.6, 0, 1)
        q += (w @ self.by) / w.sum(1, keepdims=True) * on[:, None]; d = q[:, [0, 2]] - self.mid; r = np.hypot(*d.T); lim = np.interp(q[:, 1], np.r_[0.0, Y], np.r_[9.0, R]) - 0.24
        k = np.where(q[:, 1] > Y[1], (1 + (r / lim) ** 8) ** (-1 / 8), 1.0); q[:, 0] = self.mid[0] + d[:, 0] * k; q[:, 2] = self.mid[1] + d[:, 1] * k; q[:, 1] = np.minimum(q[:, 1], TOP - 0.06); return q
    def __call__(self, p):
        y = np.where(p[:, 1] < self.lo, p[:, 1] * 1.80 / self.lo, 1.80 + (p[:, 1] - self.lo) * (TOP - 0.10 - 1.80) / (self.hi - self.lo))
        k = np.clip((np.interp(y, Y, R) - 0.10) / np.interp(p[:, 1], self.y, self.r), 0.35, 3.0); on = np.clip((p[:, 1] - 0.5) / (self.lo - 0.5), 0, 1); on = on * on * (3 - 2 * on)
        ax = self.mid * on[:, None]; d = (p[:, [0, 2]] - ax) * (1 + (k - 1) * on)[:, None]
        # (what still reaches past the shape bends in under its skin, with no corner in it)
        lim = np.interp(y, np.r_[0.0, Y], np.r_[0.34, R]) - 0.05; r = np.hypot(*d.T); d *= ((1 + (r / lim) ** 6) ** (-1 / 6))[:, None]
        for q in self.cut or []:
            e = q[:, [0, 2]] - self.mid; er = np.hypot(*e.T); ea = np.arctan2(e[:, 1], e[:, 0]); up = np.clip((y - 1.75) / 0.5, 0, 1); up = up * up * (3 - 2 * up)
            # (the leaves' own top over this place, and what it should be there)
            t = np.max(q[:, 1][None] - 3.5 * ((d[:, None, 0] - e[None, :, 0]) ** 2 + (d[:, None, 1] - e[None, :, 1]) ** 2), 1); want = np.interp(np.hypot(*d.T), [0, 0.72, 0.92, 1.05], [TOP - 0.10, TOP - 0.12, 3.02, 2.70])
            y = y + (np.clip((want - 2.0) / np.maximum(t - 2.0, 0.25), 0.5, 3.2) - 1) * np.maximum(y - 2.0, 0)
            r = np.hypot(*d.T); a = np.arctan2(d[:, 1], d[:, 0]); turn = np.abs((a[:, None] - ea[None] + np.pi) % (2 * np.pi) - np.pi)
            reach = np.max(er[None] - 2.0 * turn ** 2 - 3.5 * (y[:, None] - q[None, :, 1]) ** 2, 1); d = d * (1 + (np.clip((np.interp(y, Y, R) - 0.10) / np.maximum(reach, 0.15), 0.6, 2.2) - 1) * up * np.clip(r / 0.3, 0, 1))[:, None]
        return np.stack([ax[:, 0] + d[:, 0], np.minimum(y, TOP), ax[:, 1] + d[:, 1]], 1)

blob = bytearray(b"FIG1")
for i in range(len(meta["species"])):
    p, *_, ix = part("canopy", i, True); c = cards(ix, len(p)); n = np.bincount(c); shape = Shape(np.stack([np.bincount(c, p[:, k]) / n for k in range(3)], 1)); mid = shape.mid
    for crown, bark in (("canopy", "trunkMid"), ("crownMid", "trunkMid")):
        for name, isc in ((crown, True), (bark, False)):
            p, q, uv, d, ix = part(name, i, isc)
            if isc:
                # (a card is moved, never bent)
                c = cards(ix, len(p)); n = np.bincount(c); o = np.stack([np.bincount(c, p[:, k]) / n for k in range(3)], 1); p += ((shape(o) if crown == 'canopy' else shape.near(o)) - o)[c]
                p[:, 1] -= np.maximum(0, np.maximum.reduceat(p[np.argsort(c, kind="stable"), 1], np.r_[0, np.cumsum(n)[:-1]]) - TOP - 0.03)[c]
                # (lit as the whole crown is, leaning up; the shade by how deep a leaf lies in it)
                b = p - np.array([mid[0], 2.35, mid[1]]); w = b / np.array([1.05, 0.95, 1.05]) + [0, 0.55, 0]; q = w / np.maximum(np.linalg.norm(w, axis=1, keepdims=True), 1e-6)
                deep = np.maximum(np.hypot(b[:, 0], b[:, 2]) / np.interp(p[:, 1], Y, R), np.clip((p[:, 1] - 2.2) / (TOP - 2.2), 0, 1)); d = np.clip(0.55 + 0.45 * deep ** 1.6, 0, 1) * (0.82 + 0.18 * np.clip((p[:, 1] - 1.7) / 1.2, 0, 1))
                UV = np.clip(np.stack([uv[:, 0] * AW / 512.0, uv[:, 1] * AH / 512.0], 1), 0, 1) * 65535
            else:
                p = shape.near(p); d = (0.45 + 0.55 * d) * (1 - 0.55 * np.clip((p[:, 1] - 1.8) / 0.9, 0, 1)); UV = (uv - np.floor(uv.min(0))) / 16 * 65535; assert UV.max() < 65536, UV.max()
            V = np.zeros(len(p), np.dtype([("p", "<i2", 4), ("n", "i1", 4), ("t", "<u2", 2)])); V["p"][:, :3] = np.round(p * 4096); V["p"][:, 3] = np.round(np.clip(d, 0, 1) * 255); V["n"][:, :3] = np.round(q * 127); V["t"] = np.round(UV)
            blob += struct.pack("<II", len(p), ix.size) + V.tobytes() + ix.astype("<u2").tobytes(); blob += b"\0" * (-len(blob) % 4)
            print(meta["species"][i]["name"], name, len(p), "vertices", len(ix), "triangles", "top %.2f" % p[:, 1].max(), "wide %.2f" % np.ptp(p[:, 0]))
open(f"{out}/trees.bin", "wb").write(blob)
a = np.frombuffer(open(f"{tmp}/twigs_col.rgba", "rb").read(), np.uint8).reshape(AH, AW, 4)[AH - 512:, :512]
near = ndimage.distance_transform_edt(a[..., 3] < 160, return_distances=False, return_indices=True)
Image.fromarray(np.dstack([a[..., :3][tuple(near)], a[..., 3]])).save(f"{out}/trees_twigs.webp", quality=92, alpha_quality=100, exact=True, method=6)
b = size["bark"][0]
for f, t in (("col", ""), ("nrm", "_nrm")): Image.frombytes("RGBA", (b, b), open(f"{tmp}/bark_{f}.rgba", "rb").read()[:b * b * 4]).convert("RGB").save(f"{out}/trees_bark{t}.webp", quality=90, method=6)
print(len(blob), "bytes")
