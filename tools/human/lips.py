"""The lips' line detail: Todor Nikolov's lip alphas (the Free Lips Alpha Pack, source `lips-lite-todor-nikolov`)
stamped onto hm08's lips the way the pack's own ZBrush guide lays them, and baked into one small map in hm08's UV space
for the skin's shader (src/human/skin.ts).

- **The alphas.** The lips05 set: its main alphas (upper and lower; L, Mid, R; 2048²) and its transition alphas
  (tr1-3, 512²). The 16-bit PSDs' composite is read, with mid-grey as 0. The pack's 32-bit EXRs are PIZ-compressed,
  and nothing in Clay's Python environment reads PIZ.
  - Each alpha is a sculpted patch of lip: a raised plateau that feathers out to grey, with its furrows cut into it.
  - Only the furrows are kept: each alpha less its own blur (3 % of its size), inside its plateau, at unit RMS.
- **The stamps.** As the guide's DragRect lays them: Mid over the lip's middle, L and R over its corners, and a
  transition alpha in each gap between them (the guide: transition alphas fill the gaps the main ones leave).
  - Every lip texel gets two coordinates. s runs across the mouth: −1 at the character's right corner (the viewer's
    left, where the guide puts L), 1 at the left. t runs from the vermilion's border (0) to the wet line (1), by the
    distances to each.
  - A stamp maps its plateau's columns onto its span of s. It maps each column's plateau, top to bottom, onto t: the
    upper lip's border is at the alpha's top, the lower's at its bottom. So the alpha's own lip shape (the bow's notch,
    the corners' taper) lands on hm08's.
  - The main stamps leave gaps between them (a few millimetres) that the transition stamps fill, overlapping their
    neighbours a little; the strokes add up, as in ZBrush.
- **The map** (`skin-lips.png`, RGB8, W × H over the lips' box in hm08's UV; row 0 at the box's top v, as the other
  maps):
  - R, G: the height's gradient along u and v, as 128 + 127 g / slopeRange, in metres per UV unit;
  - B: the cavity, how far a texel lies below its neighbourhood (0..1 of cavityMetres).
  - Heights are in metres, depthMetres per RMS unit, less their own blur over the vermilion (0.4 mm, so no step is
    left where an alpha's plateau feathers out), fading out over the last 0.3 mm before the border and the wet line,
    toward the corners, and where the two lips meet at the corners. The shader scales them by the DNA: deeper with age, shallower on a fuller (stretched) lip.

Reads the pack's base.bin, .cache/human/landmarks.json, and the pack's zip: .cache/sources/<id>/download/lips_lite.zip,
else lips_lite.zip at the repo's root, checked against its SHA-256 in tools/human/sources.json. The zip is read in
memory and nothing is extracted. Writes skin-lips.png and lips.json into the pack.

    node tools/py.mjs tools/human/lips.py [--sheet <png>]   # --sheet: a picture of the alphas, the lips' s and t, the map
"""
from __future__ import annotations

import hashlib
import json
import struct
import sys
import time
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402
from scipy import ndimage  # noqa: E402

from hbas import read_base  # noqa: E402
from skin import islands, point_in_poly, smoothstep, vermilion_loop, vertex_normals  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "public/data/v1/npc/human"
LANDMARKS = ROOT / ".cache/human/landmarks.json"
SOURCE = "lips-lite-todor-nikolov"
ZIPS = [ROOT / ".cache/sources" / SOURCE / "download/lips_lite.zip", ROOT / "lips_lite.zip"]
SET = "lips05"
# the stamps, as the guide lays them: each alpha's plateau over its span of s, the main ones leaving gaps the
# transition ones fill (overlapping a little, adding up as the sculptor's strokes do)
MAIN = "lips_main_alphas/psd_16bit_gray/{set}_{lip}_{part}.psd"
TRANS = "lips_transition_alphas/psd_16bit_gray/{set}_{lip}_{part}.psd"
# (each: the alpha, its span of s, the share of its plateau's columns used (the middle ones: a transition alpha is
# cropped to about the lip's own proportions), and the share of the span it fades in and out over at each end)
STAMPS = [("L", -1.0, -0.42, 1.0, 0.0, 0.15), ("gap", -0.5, -0.3, 0.6, 0.3, 0.3), ("Mid", -0.36, 0.36, 1.0, 0.12, 0.12),
          ("gap", 0.3, 0.5, 0.6, 0.3, 0.3), ("R", 0.42, 1.0, 1.0, 0.15, 0.0)]
# which transition alpha fills which gap (the pack gives three variations a lip)
GAPS = {"upper": ("tr1", "tr2"), "lower": ("tr3", "tr1")}
CORNER = (0.82, 0.98)   # the detail fades out toward the corners, over this |s|
TEXEL_M = 0.00008       # the map's target texel (about 0.08 mm), a power of two each way, at most 1024
MARGIN_UV = 0.002       # round the vermilion in the box
DEPTH_M = 0.000008      # a furrow-detail RMS unit in metres (the deepest furrows about 0.07 mm)
EDGE_M = 0.0003         # the detail fades out over this before the border and the wet line
TREND_M = 0.0004       # the lips' heights less their blur over this (a Gaussian's sigma, metres)
CAVITY_M = 0.00025      # the neighbourhood the cavity is measured against (a Gaussian's sigma, metres)


def fail(msg: str):
    raise SystemExit(f"lips: {msg}")


def sha256(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def open_pack() -> zipfile.ZipFile:
    rec = json.loads((ROOT / "tools/human/sources.json").read_text())["sources"].get(SOURCE)
    if not rec:
        fail(f"no record for {SOURCE} in tools/human/sources.json")
    want = {f["file"]: f["sha256"] for f in rec["files"]}["lips_lite.zip"]
    for p in ZIPS:
        if p.is_file():
            raw = p.read_bytes()
            if sha256(raw) != want:
                fail(f"{p} does not match its SHA-256 in tools/human/sources.json")
            print(f"lips: {p.relative_to(ROOT)} ({len(raw)} bytes, SHA-256 checked)")
            import io
            return zipfile.ZipFile(io.BytesIO(raw))
    fail("the pack's zip is not at " + " or ".join(str(p.relative_to(ROOT)) for p in ZIPS))


def read_psd16(raw: bytes, name: str) -> np.ndarray:
    """a one-channel 16-bit PSD's composite image (uncompressed), as -0.5..0.5 about mid-grey"""
    if len(raw) < 26 or raw[:4] != b"8BPS":
        fail(f"{name}: not a PSD")
    ver, nch, h, w, depth, mode = struct.unpack_from(">H6xHIIHH", raw, 4)
    if ver != 1 or nch != 1 or depth != 16 or mode != 1 or not (16 <= w <= 4096 and 16 <= h <= 4096):
        fail(f"{name}: not a one-channel 16-bit greyscale PSD up to 4096² ({ver}, {nch}, {w}x{h}, {depth}, {mode})")
    p = 26
    for _ in range(3):  # the colour mode data, the image resources, the layers and masks
        if p + 4 > len(raw):
            fail(f"{name}: truncated")
        n, = struct.unpack_from(">I", raw, p)
        p += 4 + n
    if p + 2 > len(raw):
        fail(f"{name}: truncated")
    comp, = struct.unpack_from(">H", raw, p)
    p += 2
    if comp != 0 or len(raw) - p < 2 * w * h:
        fail(f"{name}: its composite is compressed ({comp}) or short")
    return np.frombuffer(raw, ">u2", w * h, p).reshape(h, w).astype(np.float64) / 65535.0 - 0.5


class Stamp:
    """one alpha's furrows (unit RMS, zero outside its plateau), its plateau's columns and each column's top and
    bottom rows"""

    def __init__(self, a: np.ndarray):
        n = a.shape[0]
        f0 = ndimage.binary_opening(np.abs(a) > 0.0015, iterations=2)
        f0 = ndimage.binary_fill_holes(f0)
        lab, k = ndimage.label(f0)
        if k == 0:
            fail("an alpha with no plateau")
        f0 = lab == (np.bincount(lab.ravel())[1:].argmax() + 1)
        f = ndimage.gaussian_filter(f0.astype(np.float64), 0.01 * n)
        # (less its blur within the plateau only, so its feathered edge leaves no rim)
        m = f0.astype(np.float64)
        det = a - ndimage.gaussian_filter(a * m, 0.03 * n) / np.maximum(ndimage.gaussian_filter(m, 0.03 * n), 1e-6)
        det /= np.sqrt(np.mean(det[f > 0.9] ** 2))
        self.det = det * smoothstep(0.5, 0.9, f)
        on = f >= 0.5
        tall = on.sum(0)
        cols = np.nonzero(tall > 0.05 * n)[0]
        self.x0, self.x1 = float(cols[0]), float(cols[-1])
        top = np.argmax(on, 0).astype(np.float64)
        bot = (n - 1 - np.argmax(on[::-1], 0)).astype(np.float64)
        xs = np.arange(a.shape[1])
        keep = tall > 0.05 * n
        self.top = np.interp(xs, xs[keep], top[keep])
        self.bot = np.interp(xs, xs[keep], bot[keep])

    def sample(self, s: np.ndarray, t: np.ndarray, s0: float, s1: float, crop: float, fades: tuple[float, float],
               border_top: bool) -> np.ndarray:
        c = 0.5 * (1.0 - crop) * (self.x1 - self.x0)
        u = (s - s0) / (s1 - s0)
        x = self.x0 + c + u * (self.x1 - self.x0 - 2 * c)
        w = (smoothstep(0.0, fades[0], u) if fades[0] > 0 else 1.0) * (1.0 - smoothstep(1.0 - fades[1], 1.0, u) if fades[1] > 0 else 1.0)
        xi = np.clip(x, 0, len(self.top) - 1)
        y0, y1 = np.interp(xi, np.arange(len(self.top)), self.top), np.interp(xi, np.arange(len(self.bot)), self.bot)
        y = y0 + t * (y1 - y0) if border_top else y1 - t * (y1 - y0)
        return w * ndimage.map_coordinates(self.det, [y, x], order=1, mode="constant", cval=0.0)


def raster(pos: np.ndarray, uvb: np.ndarray, tv: np.ndarray, tt: np.ndarray, W: int, H: int):
    """each texel's triangle (-1: none) and barycentric weights on a W × H grid over uvb's 0..1; row 0 at v = 1"""
    px = uvb * [W, H]
    px[:, 1] = H - px[:, 1]
    owner = np.full((H, W), -1, np.int64)
    bw = np.zeros((H, W, 3))
    for k, (a, b, c) in enumerate(px[tt]):
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int)
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W - 1), min(y1, H - 1)
        if x1 < x0 or y1 < y0:
            continue
        m = np.array([[b[0] - a[0], c[0] - a[0]], [b[1] - a[1], c[1] - a[1]]])
        if abs(np.linalg.det(m)) < 1e-12:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        q = np.stack([gx.ravel(), gy.ravel()], 1)
        l12 = np.linalg.solve(m, (q - a).T).T
        l0 = 1 - l12.sum(1)
        ins = (l0 >= -1e-6) & (l12[:, 0] >= -1e-6) & (l12[:, 1] >= -1e-6)
        ix, iy = (q[ins] - 0.5).astype(int).T
        owner[iy, ix] = k
        bw[iy, ix] = np.stack([l0[ins], l12[ins, 0], l12[ins, 1]], 1)
    return owner, bw


def main() -> None:
    t0 = time.time()
    sheet = sys.argv[sys.argv.index("--sheet") + 1] if "--sheet" in sys.argv else None
    z = open_pack()
    alphas: dict[str, Stamp] = {}
    for lip in ("upper", "lower"):
        for part in ("L", "Mid", "R", "tr1", "tr2", "tr3"):
            name = (TRANS if part.startswith("tr") else MAIN).format(set=SET, lip=lip, part=part)
            alphas[f"{lip}_{part}"] = Stamp(read_psd16(z.read(name), name))

    # ---- hm08's lips in UV
    base = read_base(PACK / "base.bin")
    pos = base["pos"].astype(np.float64)
    uv = base["uv"].astype(np.float64)
    tv, tt = [], []
    for f, ft in zip(base["faces"], base["faceUv"]):
        tv += [[f[0], f[1], f[2]]] + ([[f[0], f[2], f[3]]] if len(f) == 4 else [])
        tt += [[ft[0], ft[1], ft[2]]] + ([[ft[0], ft[2], ft[3]]] if len(f) == 4 else [])
    tv, tt = np.array(tv), np.array(tt)
    island = islands(tt, len(uv))
    marks = json.loads(LANDMARKS.read_text())["landmarks"]
    lmv = {r["id"]: r["vertex"] for r in marks}
    loop = vermilion_loop(base["faces"], pos, lmv)
    poly = pos[loop]
    on_loop = np.isin(tv, loop).any(1)
    head = np.bincount(island[on_loop]).argmax()
    ht = np.nonzero(island == head)[0]
    vuv = np.zeros((len(pos), 2))
    vuv[tv[ht].ravel()] = uv[tt[ht].ravel()]
    lo, hi = vuv[loop].min(0) - MARGIN_UV, vuv[loop].max(0) + MARGIN_UV
    # metres per UV unit along u and v on the lips (the median of their triangles' Jacobians)
    near = ht[on_loop[ht] | (np.abs(pos[tv[ht]].mean(1) - poly.mean(0)) < [0.03, 0.012, 0.02]).all(1)]
    e1, e2 = pos[tv[near, 1]] - pos[tv[near, 0]], pos[tv[near, 2]] - pos[tv[near, 0]]
    t1, t2 = uv[tt[near, 1]] - uv[tt[near, 0]], uv[tt[near, 2]] - uv[tt[near, 0]]
    det = t1[:, 0] * t2[:, 1] - t1[:, 1] * t2[:, 0]
    ok = np.abs(det) > 1e-12
    du = (e1[ok] * t2[ok, 1:2] - e2[ok] * t1[ok, 1:2]) / det[ok, None]
    dv = (e2[ok] * t1[ok, 0:1] - e1[ok] * t2[ok, 0:1]) / det[ok, None]
    m_u, m_v = float(np.median(np.linalg.norm(du, axis=1))), float(np.median(np.linalg.norm(dv, axis=1)))
    pot = lambda metres: int(np.clip(2 ** round(np.log2(metres / TEXEL_M)), 128, 1024))  # noqa: E731
    W, H = pot((hi[0] - lo[0]) * m_u), pot((hi[1] - lo[1]) * m_v)
    sx, sy = (hi[0] - lo[0]) / W * m_u, (hi[1] - lo[1]) / H * m_v  # metres a texel across (u) and down (v)
    cu = uv[tt].mean(1)
    sel = np.nonzero((island == head) & (cu > lo - 0.01).all(1) & (cu < hi + 0.01).all(1))[0]
    owner, bw = raster(pos, (uv - lo) / (hi - lo), tv[sel], tt[sel], W, H)
    has = owner >= 0
    o = sel[owner[has]]
    P = np.zeros((H, W, 3))
    P[has] = (bw[has][:, :, None] * pos[tv[o]]).sum(1)
    vn = vertex_normals(pos, tv)
    Nv = np.zeros((H, W, 3))
    Nv[has] = (bw[has][:, :, None] * vn[tv[o]]).sum(1)
    # the vermilion: inside hm08's border loop seen from the front, on the outer surface (as skin.py's face mask)
    V = has.copy()
    V[has] = point_in_poly(P[has][:, :2], poly[:, :2]) & (Nv[has][:, 2] > 0.0)
    V = ndimage.binary_opening(V, iterations=1)
    # the skin round it: what is not vermilion and reaches the box's edge; the gap between the lips: the rest
    lab, _ = ndimage.label(~V)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    skin = np.isin(lab, edge[edge > 0])
    gap = ~V & ~skin
    if gap.sum() < 50:
        fail("no gap between the lips was found in the box")
    d_b = ndimage.distance_transform_edt(~skin, sampling=(sy, sx))
    d_g = ndimage.distance_transform_edt(~gap, sampling=(sy, sx))
    t = np.where(V, d_b / np.maximum(d_b + d_g, 1e-12), 0.0)
    # s across the mouth: −1 at the character's right corner (the viewer's left)
    xc = float(np.percentile(np.abs(P[V][:, 0]), 99.9))
    side = -1.0 if pos[lmv["mouth-corner-r"]][0] > 0 else 1.0
    s = np.where(V, side * P[:, :, 0] / xc, 0.0)
    # upper or lower: which side of the gap's line through the box (the lips lie across u in hm08's UV)
    rows = np.nonzero(gap.any(1))[0]
    gu_mid = np.array([np.nonzero(gap[r])[0].mean() for r in rows])
    line = np.interp(np.arange(H), rows, gu_mid)
    left = np.arange(W)[None, :] < line[:, None]
    up_left = P[V & left][:, 1].mean() > P[V & ~left][:, 1].mean()
    upper = V & (left if up_left else ~left)
    lower = V & ~upper

    # ---- the stamps
    h = np.zeros((H, W))
    used = {}
    for lip, mask in (("upper", upper), ("lower", lower)):
        sv, tv_ = s[mask], t[mask]
        acc = np.zeros(len(sv))
        gaps = iter(GAPS[lip])
        for part, s0, s1, crop, f0, f1 in STAMPS:
            key = f"{lip}_{next(gaps) if part == 'gap' else part}"
            acc += alphas[key].sample(sv, tv_, s0, s1, crop, (f0, f1), border_top=lip == "upper")
            used[key] = [s0, s1]
        h[mask] = acc
    # (less its own blur over the vermilion (0.4 mm): no step or rim where the alphas' plateaus feather out)
    vf = V.astype(np.float64)
    sig = (TREND_M / sy, TREND_M / sx)
    h = (h - ndimage.gaussian_filter(h * vf, sig) / np.maximum(ndimage.gaussian_filter(vf, sig), 1e-6)) * vf
    # (fading out before the border, the wet line, the corners, and where the two lips meet at the corners)
    meet = upper & ndimage.binary_dilation(lower)
    d_m = ndimage.distance_transform_edt(~meet, sampling=(sy, sx)) if meet.any() else np.full((H, W), 1.0)
    h *= DEPTH_M * smoothstep(0.0, EDGE_M, d_b) * smoothstep(0.0, EDGE_M, d_g) * smoothstep(0.0, 2 * EDGE_M, d_m) * V
    h *= 1.0 - smoothstep(*CORNER, np.abs(s))

    # ---- the map: the gradient (metres per UV unit) and the cavity
    gy, gx = np.gradient(h)
    g_u = gx / ((hi[0] - lo[0]) / W)
    g_v = -gy / ((hi[1] - lo[1]) / H)
    slope = float(np.percentile(np.maximum(np.abs(g_u), np.abs(g_v))[V], 99.9))
    cav = -(h - ndimage.gaussian_filter(h, (CAVITY_M / sy, CAVITY_M / sx)))
    cav_m = float(np.percentile(cav[V], 99.5))
    img = np.zeros((H, W, 3), np.uint8)
    img[..., 0] = np.round(128 + 127 * np.clip(g_u / slope, -1, 1))
    img[..., 1] = np.round(128 + 127 * np.clip(g_v / slope, -1, 1))
    img[..., 2] = np.round(255 * np.clip(cav / cav_m, 0, 1) * V)
    Image.fromarray(img, "RGB").save(PACK / "skin-lips.png", optimize=True)
    raw = (PACK / "skin-lips.png").read_bytes()
    srcs = [SOURCE, "adam"]
    manifest = {
        "version": 1,
        "tool": "tools/human/lips.py",
        "about": "the lips' line detail: Todor Nikolov's lips05 alphas (Free Lips Alpha Pack) stamped onto hm08's lips "
                 "as the pack's guide lays them, as a height's gradient and cavity in hm08's UV",
        "map": {
            "file": "skin-lips.png", "size": [W, H],
            "uv": [round(float(v), 6) for v in (*lo, *hi)],
            "slopeRange": round(slope, 6), "depthMetres": DEPTH_M, "cavityMetres": round(cav_m, 9),
            "channels": "R, G the height's gradient along u and v (128 + 127 g / slopeRange, metres a UV unit); "
                        "B the cavity (0..1 of cavityMetres); row 0 at the box's top v",
        },
        "stamps": {"set": SET, "spans": used, "gaps": GAPS},
        "metresPerUv": [round(m_u, 4), round(m_v, 4)],
        "files": {"skin-lips.png": {"sources": srcs, "bytes": len(raw), "sha256": sha256(raw)},
                  "lips.json": {"sources": srcs}},
    }
    (PACK / "lips.json").write_text(json.dumps(manifest, indent=2) + "\n")
    depth = h[V]
    print(f"lips: {W}x{H} over uv {lo.round(4)}..{hi.round(4)} ({sx * 1000:.3f} x {sy * 1000:.3f} mm a texel; "
          f"{m_u:.3f}, {m_v:.3f} m a UV unit); {V.sum()} vermilion texels ({upper.sum()} upper), {gap.sum()} gap")
    print(f"lips: furrows to {-depth.min() * 1000:.3f} mm deep, RMS {depth.std() * 1000:.4f} mm; slope range "
          f"{slope:.4f} m/UV; cavity {cav_m * 1000:.4f} mm; skin-lips.png {len(raw)} bytes; {time.time() - t0:.1f} s")
    if sheet:
        def grey(a, k):
            return np.clip(128 + 127 * a / k, 0, 255).astype(np.uint8)
        hs = np.gradient(h / DEPTH_M)
        relief = grey(-(hs[1] - hs[0]) * 3, 1.0)
        cells = [Image.fromarray(grey(alphas[f"{lip}_{p}"].det, 4.0)).resize((256, 256))
                 for lip in ("upper", "lower") for p in ("L", "Mid", "R", "tr1", "tr2", "tr3")]
        side_by = [Image.fromarray(x).resize((W // 2, H // 2)) for x in
                   (grey(s, 1.0), grey(t * 2 - 1, 1.0), (upper * 255).astype(np.uint8), relief, img[..., 2])]
        sw = max(6 * 256, len(side_by) * (W // 2))
        out = Image.new("L", (sw, 512 + H // 2), 0)
        for i, c in enumerate(cells):
            out.paste(c, ((i % 6) * 256, (i // 6) * 256))
        for i, c in enumerate(side_by):
            out.paste(c, (i * (W // 2), 512))
        out.save(sheet)
        Image.fromarray(relief).save(str(Path(sheet).with_suffix("")) + "-relief.png")


if __name__ == "__main__":
    main()
