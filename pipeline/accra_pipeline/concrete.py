"""The standing concrete's library: PBR sets cut from the concrete of four models Kobina got from Sketchfab (10 Dec
2026: "I have 4 concrete models I got from sketchfab with different proper concrete textures ... extract their concrete
textures, normal maps and all that is needed ... and then add them to our concrete textures library"):

  "Concrete fence"                                        albedo, normal, roughness, AO (2048, a model's atlas)
  "Game-Ready Extra Low Poly Tileable road tunnel V-1"    colour only (the tunnel's walls)
  "[FIXED] New York, Highway Interstate 95"               trim sheets: colour, some with normal and roughness
  "Road Traffic Control Equipment"                        the precast barrier: colour, normal, roughness

Their files are copied as they are into pipeline/cache/textures/sketchfab/<model>/ (from Kobina's drive).

Each kind is a crop of one atlas or trim sheet, made into a tile that repeats with no seam by image quilting (Efros and
Freeman 2001, toroidal): the tile is built of patches of the crop, each cut from the next along the path where they
differ least, every map of the set (colour, normal, roughness, AO) cut along the same path so they stay aligned. The
crop's light and shade at the scale of the patches is taken out first, or the tile reads as a grid of lighter and darker
squares (textures.py flatten, for crops that do not wrap). Where a model gives only a colour, the relief is worked out of
it (its high frequencies as height, the normal from the height, the cavities' occlusion, a roughness from both), as
Materialize / Substance's B2M do. A normal map's convention (OpenGL or DirectX green) is found by integrating it to a
height and comparing that with the set's occlusion; DirectX maps are flipped.

Out (public/textures/):
  conc_albedo.ktx2  512 2D array, UASTC + RDO, sRGB
  conc_normal.ktx2  512 2D array, UASTC: x, y in red and green, the height in blue (each layer stretched over 0..255)
  conc_orm.ktx2     512 2D array, ETC1S linear: AO, roughness, the set's own grime (what darkens it, 0..255)
  conc.json         the layers, their metres a tile, mean colour and roughness, kind (surface, growth, metal), source
  conc/<id>.jpg     a 160 px swatch a layer, for the editor's library (src/editor/ui/look)

Run from pipeline/:  .venv/bin/python -m accra_pipeline.concrete   (TEXTURES_OUT to stage elsewhere; SHEET=1 for a
contact sheet of every layer tiled 2 x 2 in pipeline/cache/textures/work/conc_sheet.jpg)
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from .fetch import CACHE, ROOT as PIPE_ROOT

SRC = CACHE / "textures" / "sketchfab"
WORK = CACHE / "textures" / "work" / "conc"
OUT = Path(os.environ["TEXTURES_OUT"]) if os.environ.get("TEXTURES_OUT") else PIPE_ROOT.parent / "public" / "textures"
BASISU = CACHE / "tools" / "basis_universal" / "bin" / "basisu"
SIZE = 512

FENCE = "Concrete fence (Sketchfab)"
TUNNEL = "Game-Ready Extra Low Poly Tileable road tunnel V-1 (Sketchfab)"
I95 = "[FIXED] New York, Highway Interstate 95 (Sketchfab)"
TRAFFIC = "Road Traffic Control Equipment (Sketchfab)"

# A layer: id, label, kind, the source's maps (paths under SRC; None where the model has none), the crop's boxes (x0, y0,
# x1, y1 in the source's pixels; several boxes side by side make one source), metres the tile covers, quilting
# (block, overlap), and what the source is. `metres` is the source's texel density: the fence and the barrier ~900 px
# a metre (their models' UVs: the fence 2.35 m a texture), the trim sheets 200 to 330.
LAYERS = [
    dict(id="fence", label="Cast, weathered", kind="surface",
         a="fence/lambert13_albedo.png", n="fence/lambert13_normal.png", r="fence/lambert13_roughness.png",
         o="fence/lambert13_AO.png", boxes=[(24, 902, 1486, 1046)], metres=0.6, block=(96, 32), src=FENCE),
    dict(id="barrier", label="Precast, smooth", kind="surface",
         a="traffic/T_TrafficBarricade_BaseColor.png", n="traffic/T_TrafficBarricade_Normal.png",
         r="traffic/T_TrafficBarricade_Roughness.png", o=None, boxes=[(14, 4, 322, 2040)], metres=0.55,
         block=(160, 32), src=TRAFFIC),
    dict(id="formwork", label="Cast in formwork", kind="surface",
         a="tunnel/Color_091_29.png", n=None, r=None, o=None, boxes=[(0, 10, 1024, 494)], metres=2.0,
         block=(192, 64), src=TUNNEL),
    dict(id="precast", label="Precast panel, pores", kind="surface",
         a="i95/ggg.png", n=None, r=None, o=None, grid=dict(xs=[0, 256, 512, 768, 1024], ys=[0, 222, 446, 668, 892], gap=10),
         metres=2.4, block=(192, 64), src=I95),
    dict(id="panel", label="Precast panel, stained", kind="surface",
         a="i95/Highway_Wall_Diffuse.png", n="i95/Highway_Wall_Normal.png", r="i95/Highway_Wall_Roughness.png", o=None,
         auto_grid=True, metres=1.6, block=(96, 32), src=I95),
    # growth and metal: laid over a surface by the shader (src/render/surface): the fence's mould, its rusted plates
    dict(id="algae", label="Algae and mould", kind="growth",
         a="fence/lambert13_albedo.png", n="fence/lambert13_normal.png", r="fence/lambert13_roughness.png",
         o="fence/lambert13_AO.png", boxes=[(912, 22, 1258, 310), (1302, 22, 1648, 310), (1668, 22, 2020, 310)],
         metres=0.45, block=(160, 32), src=FENCE),
    # green moss: none of the four models has any, so a CC0 scan, already tileable (ambientCG Moss003, cushion moss)
    dict(id="moss", label="Moss", kind="growth", acg="Moss003", metres=0.6, src="ambientCG Moss003 (CC0)"),
    dict(id="rust", label="Rust", kind="metal",
         a="fence/lambert13_albedo.png", n="fence/lambert13_normal.png", r="fence/lambert13_roughness.png",
         o="fence/lambert13_AO.png", boxes=[(22, 22, 216, 586), (238, 22, 440, 586)], metres=0.45, block=(160, 32),
         src=FENCE),
]


# ---------------------------------------------------------------------------------------------------------------- maps
def load(rel: str | None, mode: str) -> np.ndarray | None:
    if rel is None:
        return None
    im = Image.open(SRC / rel).convert(mode)
    a = np.asarray(im).astype(np.float32) / 255.0
    return a if a.ndim == 3 else a[..., None]


def blur(x: np.ndarray, s: float) -> np.ndarray:
    """separable Gaussian, reflected at the edges (a crop of an atlas does not wrap)"""
    r = int(3 * s) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2)
    k /= k.sum()

    def one(v: np.ndarray, ax: int) -> np.ndarray:
        pad = [(0, 0)] * v.ndim
        pad[ax] = (r, r)
        v = np.pad(v, pad, mode="reflect")
        return np.apply_along_axis(lambda a: np.convolve(a, k, "valid"), ax, v)
    return one(one(x, 0), 1)


def lum(rgb: np.ndarray) -> np.ndarray:
    return (rgb ** 2.2) @ np.array([0.2126, 0.7152, 0.0722], np.float32)


def flatten_rgb(rgb: np.ndarray, s: float, keep: float) -> np.ndarray:
    """the crop's light and shade wider than s pixels taken down to `keep` of it (linear light, hue kept)"""
    lin = rgb ** 2.2
    L = lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    low = blur(L, s)
    ratio = (L.mean() / np.maximum(low, 1e-4)) ** (1.0 - keep)
    return np.clip(lin * ratio[..., None], 0, 1) ** (1 / 2.2)


def flatten_ch(v: np.ndarray, s: float, keep: float) -> np.ndarray:
    low = blur(v, s)
    return np.clip(v * (v.mean() / np.maximum(low, 1e-3)) ** (1.0 - keep), 0, 1)


def unslant(n: np.ndarray, s: float) -> np.ndarray:
    """a normal map's lean at the scale of s pixels and more taken out (a patch of a sloping face of the model)"""
    v = n * 2.0 - 1.0
    v[..., :2] -= blur(v[..., :2].copy(), s)
    v[..., 2] = np.sqrt(np.clip(1.0 - (v[..., :2] ** 2).sum(-1), 0.0, 1.0))
    return (v + 1.0) * 0.5


def height_of_normal(n: np.ndarray) -> np.ndarray:
    """integrate an OpenGL normal map (green up the image) to a height (Frankot-Chellappa, wrapped)"""
    v = n * 2.0 - 1.0
    z = np.maximum(v[..., 2], 0.2)
    p, q = -v[..., 0] / z, v[..., 1] / z  # dh/dx, dh/drow (rows run down the image, green up it)
    H, W = p.shape
    wx = np.fft.fftfreq(W)[None, :] * 2 * np.pi
    wy = np.fft.fftfreq(H)[:, None] * 2 * np.pi
    d = wx * wx + wy * wy
    d[0, 0] = 1.0
    F = (-1j * wx * np.fft.fft2(p) - 1j * wy * np.fft.fft2(q)) / d
    F[0, 0] = 0
    h = np.real(np.fft.ifft2(F))
    return h


def gl_normal(n: np.ndarray, ref: np.ndarray | None = None) -> np.ndarray:
    """the map in OpenGL's convention (green up the image). A normal map made from a height is a gradient, so its curl
    is nothing; read with the wrong green it is a gradient with one component's sign turned, whose curl is twice the
    height's cross derivative. The reading with the smaller curl is the right one; DirectX maps get their green flipped"""
    v = n * 2.0 - 1.0
    z = np.maximum(v[..., 2], 0.2)
    p = -v[..., 0] / z
    def curl(q: np.ndarray) -> float:
        dp_dy = np.roll(p, -1, 0) - p
        dq_dx = np.roll(q, -1, 1) - q
        return float(((dp_dy - dq_dx) ** 2).mean())
    q_gl = v[..., 1] / z      # dh/drow if green points up the image (rows run down)
    c_gl, c_dx = curl(q_gl), curl(-q_gl)
    if c_dx < c_gl:
        n = n.copy()
        n[..., 1] = 1.0 - n[..., 1]
        print(f"    normal map DirectX (curl {c_dx:.4f} against {c_gl:.4f} as OpenGL): green flipped", file=sys.stderr)
    else:
        print(f"    normal map OpenGL (curl {c_gl:.4f} against {c_dx:.4f} as DirectX)", file=sys.stderr)
    return n


def relief_of_colour(rgb: np.ndarray, strength: float) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """height, normal, roughness and occlusion out of a colour alone: the colour's detail at three scales as height
    (dark low: pores, bug holes, the hollows the dirt sits in), its normal by central differences (wrapped: the tile is
    seamless by then), the occlusion of the hollows, the roughness higher in them"""
    L = lum(rgb) ** (1 / 2.2)
    h = sum(w * (L - blur(L, s)) for s, w in ((1.2, 0.5), (3.0, 0.35), (8.0, 0.15)))
    h = (h - h.mean()) / (h.std() + 1e-6)
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * strength
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * 0.5 * strength  # OpenGL: green up the image
    nz = 1.0 / np.sqrt(1.0 + dx * dx + dy * dy)
    nrm = np.stack([-dx * nz, -dy * nz, nz], -1) * 0.5 + 0.5
    cav = np.clip(blur(h, 3.0) - h, 0, None)
    ao = np.clip(1.0 - 0.18 * cav, 0.55, 1.0)
    rough = np.clip(0.86 + 0.06 * np.clip(-h, 0, 3) - 0.03 * np.clip(h, 0, 3), 0.7, 0.98)
    return h, nrm, rough, ao


# ---------------------------------------------------------------------------------------------------------- quilting
def _cut(err: np.ndarray) -> np.ndarray:
    """the least-cost path down err (H x O); 1 right of it (where the new patch is kept)"""
    H, O = err.shape
    E = err.copy()
    for y in range(1, H):
        prev = E[y - 1]
        l = np.concatenate(([np.inf], prev[:-1]))
        r = np.concatenate((prev[1:], [np.inf]))
        E[y] += np.minimum(np.minimum(l, prev), r)
    mask = np.zeros((H, O), np.float32)
    x = int(np.argmin(E[-1]))
    for y in range(H - 1, -1, -1):
        mask[y, x:] = 1.0
        if y > 0:
            lo, hi = max(0, x - 1), min(O, x + 2)
            x = lo + int(np.argmin(E[y - 1, lo:hi]))
    return mask


def _feather(m: np.ndarray, r: int = 2) -> np.ndarray:
    k = np.ones(2 * r + 1, np.float32) / (2 * r + 1)
    m = np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode="edge"), k, "valid"), 0, m)
    return np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode="edge"), k, "valid"), 1, m)


def quilt(stack: np.ndarray, T: int, B: int, O: int, valid: np.ndarray, guide: list[int], seed: int,
          cands: int = 500, tol: float = 0.25) -> np.ndarray:
    """a T x T tile that wraps, of B-pixel patches of `stack` (every channel cut along the same seams) overlapping by
    O; `valid` where a patch may come from; `guide` the channels the patches are matched by"""
    from numpy.lib.stride_tricks import sliding_window_view
    rng = np.random.default_rng(seed)
    step = B - O
    n = T // step
    assert n * step == T, (T, B, O)
    out = np.zeros((T, T, stack.shape[2]), np.float32)
    have = np.zeros((T, T), bool)
    ys, xs = np.nonzero(sliding_window_view(valid, (B, B)).all(axis=(2, 3)))
    if len(ys) == 0:
        raise ValueError(f"no room for a patch of {B} px")
    g = guide
    for by in range(n):
        for bx in range(n):
            iy = (np.arange(B) + by * step) % T
            ix = (np.arange(B) + bx * step) % T
            tgt = out[np.ix_(iy, ix)]
            hv = have[np.ix_(iy, ix)]
            pick = rng.choice(len(ys), size=min(cands, len(ys)), replace=False)
            bi = pick[0]
            if hv.any():
                errs = np.empty(len(pick))
                for j, k in enumerate(pick):
                    p = stack[ys[k]:ys[k] + B, xs[k]:xs[k] + B][..., g]
                    errs[j] = ((p - tgt[..., g]) ** 2).sum(-1)[hv].mean()
                ok = np.nonzero(errs <= errs.min() * (1.0 + tol))[0]
                bi = pick[ok[rng.integers(len(ok))]]
            p = stack[ys[bi]:ys[bi] + B, xs[bi]:xs[bi] + B]
            w = np.ones((B, B), np.float32)
            d = ((p[..., g] - tgt[..., g]) ** 2).sum(-1)
            if hv[:, :O].all():
                w[:, :O] = np.minimum(w[:, :O], _cut(d[:, :O]))
            if hv[:O, :].all():
                w[:O, :] = np.minimum(w[:O, :], _cut(d[:O, :].T).T)
            if bx == n - 1 and hv[:, B - O:].all():
                w[:, B - O:] = np.minimum(w[:, B - O:], 1.0 - _cut(d[:, B - O:]))
            if by == n - 1 and hv[B - O:, :].all():
                w[B - O:, :] = np.minimum(w[B - O:, :], (1.0 - _cut(d[B - O:, :].T)).T)
            w = np.where(hv, _feather(w, 2), 1.0)[..., None]
            out[np.ix_(iy, ix)] = tgt * (1.0 - w) + p * w
            have[np.ix_(iy, ix)] = True
    return out


def wrap_flatten(rgb: np.ndarray, sigma: float, keep: float) -> np.ndarray:
    """textures.py flatten on the finished tile (it wraps now): what shade is left at the tile's own scale"""
    lin = rgb ** 2.2
    L = lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    s = sigma * L.shape[0]
    fy, fx = np.fft.fftfreq(L.shape[0])[:, None], np.fft.fftfreq(L.shape[1])[None, :]
    low = np.real(np.fft.ifft2(np.fft.fft2(L) * np.exp(-2.0 * (np.pi * s) ** 2 * (fx * fx + fy * fy))))
    ratio = (L.mean() / np.maximum(low, 1e-4)) ** (1.0 - keep)
    return np.clip(lin * ratio[..., None], 0, 1) ** (1 / 2.2)


# ------------------------------------------------------------------------------------------------------------ a layer
def grid_valid(H: int, W: int, xs: list[int], ys: list[int], gap: int) -> np.ndarray:
    v = np.ones((H, W), bool)
    for x in xs:
        v[:, max(0, x - gap):x + gap] = False
    for y in ys:
        v[max(0, y - gap):y + gap, :] = False
    v[ys[-1]:, :] = False
    return v


def find_joints(rgb: np.ndarray, axis: int, gap: int) -> list[int]:
    """the panel joints of a trim sheet along one axis: the rows (axis 0) or columns (1) much darker than their
    neighbours over most of the sheet"""
    L = lum(rgb)
    prof = L.mean(axis=1 - axis)
    hp = prof - np.convolve(np.pad(prof, 12, mode="edge"), np.ones(25) / 25, "valid")
    thr = hp.mean() - 2.2 * hp.std()
    idx = [i for i in range(len(hp)) if hp[i] < thr]
    out: list[int] = []
    for i in idx:
        if not out or i - out[-1] > gap:
            out.append(i)
    return out


def acg_layer(spec: dict) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """an ambientCG scan (tileable already): colour, OpenGL normal, roughness, AO, height, at SIZE"""
    from .textures import fetch_asset, SRC as ACG
    fetch_asset(spec["acg"])
    d = ACG / spec["acg"]
    def get(kind: str, mode: str) -> np.ndarray:
        f = next(d.glob(f"*_{kind}.jpg"))
        im = Image.open(f).convert(mode).resize((SIZE, SIZE), Image.LANCZOS)
        a = np.asarray(im).astype(np.float32) / 255.0
        return a if a.ndim == 3 else a[..., None]
    return get("Color", "RGB"), get("NormalGL", "RGB"), get("Roughness", "L")[..., 0], \
        get("AmbientOcclusion", "L")[..., 0], get("Displacement", "L")[..., 0]


def build_layer(spec: dict) -> dict:
    name = spec["id"]
    print(f"  {name}: {spec['src']}", file=sys.stderr)
    if "acg" in spec:
        return finish_layer(spec, *acg_layer(spec))
    a = load(spec["a"], "RGB")
    n = load(spec.get("n"), "RGB")
    r = load(spec.get("r"), "L")
    o = load(spec.get("o"), "L")
    H, W = a.shape[:2]
    if n is not None and n.shape[:2] != (H, W):
        n = np.asarray(Image.fromarray((n * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)).astype(np.float32) / 255
    if "boxes" in spec:
        parts = []
        for (x0, y0, x1, y1) in spec["boxes"]:
            parts.append([m[y0:y1, x0:x1] if m is not None else None for m in (a, n, r, o)])
        h = max(p[0].shape[0] for p in parts)
        # side by side, each padded to the tallest with invalid rows
        def cat(i: int, fill: float) -> np.ndarray | None:
            if parts[0][i] is None:
                return None
            cols = []
            for p in parts:
                m = p[i]
                pad = h - m.shape[0]
                cols.append(np.pad(m, ((0, pad), (0, 4), (0, 0)), constant_values=fill))
            return np.concatenate(cols, 1)
        a, n, r, o = cat(0, 0.5), cat(1, 0.5), cat(2, 0.5), cat(3, 1.0)
        valid = np.concatenate([np.pad(np.ones(p[0].shape[:2], bool), ((0, h - p[0].shape[0]), (0, 4))) for p in parts], 1)
    elif "grid" in spec:
        gsp = spec["grid"]
        valid = grid_valid(H, W, gsp["xs"], gsp["ys"], gsp["gap"])
    elif spec.get("auto_grid"):
        rows = find_joints(a, 0, 20)
        cols = find_joints(a, 1, 20)
        print(f"    joints found: rows {rows}, columns {cols}", file=sys.stderr)
        valid = np.ones((H, W), bool)
        for y in rows:
            valid[max(0, y - 7):y + 7, :] = False
        for x in cols:
            valid[:, max(0, x - 7):x + 7] = False
        valid[:8, :] = valid[-8:, :] = False
        valid[:, :8] = valid[:, -8:] = False
    else:
        valid = np.ones((H, W), bool)

    B, O = spec["block"]
    s_flat = B * 0.45
    # the crop's shade at the patches' scale: most of it out of a surface (the shader lays the city's own variation over
    # it, fixed to the world), less out of growth and rust, whose blotches are what they are
    keep = 0.55 if spec["kind"] != "surface" else 0.35
    a = flatten_rgb(a, s_flat, keep)
    ref = o[..., 0] if o is not None else lum(a)
    if n is not None:
        n = gl_normal(n, ref)
        n = unslant(n, s_flat)
    if r is not None:
        r = flatten_ch(r, s_flat, 0.6)
    chans = [a]
    for m in (n, r, o):
        if m is not None:
            chans.append(m)
    stack = np.concatenate(chans, -1)
    T = SIZE
    out = quilt(stack, T, B, O, valid, guide=[0, 1, 2], seed=sum(map(ord, name)))
    k = 3
    ta = np.clip(out[..., :3], 0, 1)
    ta = wrap_flatten(ta, 0.1, 0.5 if spec["kind"] != "surface" else 0.3)
    if n is not None:
        tn = np.clip(out[..., k:k + 3], 0, 1)
        k += 3
        h = height_of_normal(tn)
        h = (h - h.mean()) / (h.std() + 1e-6)
        dh, dn, dr, do = relief_of_colour(ta, 1.0)
        h = 0.75 * h + 0.25 * dh
    else:
        h, tn, dr, do = relief_of_colour(ta, 1.6)
    if r is not None:
        tr = np.clip(out[..., k], 0, 1)
        k += 1
    else:
        tr = dr
    if o is not None:
        to = np.clip(out[..., k], 0, 1)
        k += 1
    else:
        to = do
    return finish_layer(spec, ta, tn, tr, to, h)


def finish_layer(spec: dict, ta: np.ndarray, tn: np.ndarray, tr: np.ndarray, to: np.ndarray, h: np.ndarray) -> dict:
    name = spec["id"]
    T = ta.shape[0]
    if "acg" in spec:
        ta = wrap_flatten(ta, 0.1, 0.5)
    if spec["kind"] == "surface":
        # (the models' roughness runs low for bare concrete, 0.6 on the fence: its spread kept, its mean set to 0.86)
        tr = np.clip(0.86 + (tr - tr.mean()) * 0.8, 0.55, 1.0)
    # the set's own grime: how much darker than its mean a texel is at a few cm (dirt in the pores, stains), for the
    # shader to grow its weathering from (rain runs hold to it, algae starts in it)
    L = lum(ta) ** (1 / 2.2)
    Lb = np.real(np.fft.ifft2(np.fft.fft2(L) * np.exp(-2.0 * (np.pi * 6.0) ** 2 * (
        np.fft.fftfreq(T)[:, None] ** 2 + np.fft.fftfreq(T)[None, :] ** 2))))
    grime = np.clip((L.mean() - Lb) / (L.std() * 2.5 + 1e-6) + 0.25, 0, 1)
    lo, hi = np.percentile(h, 0.5), np.percentile(h, 99.5)
    hb = np.clip((h - lo) / max(hi - lo, 1e-6), 0, 1)
    nrm = np.concatenate([tn[..., :2], hb[..., None]], -1)
    orm = np.stack([to, tr, grime], -1)
    q = lambda x: (np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)
    WORK.mkdir(parents=True, exist_ok=True)
    pa, pn, po = WORK / f"{name}_albedo.png", WORK / f"{name}_normal.png", WORK / f"{name}_orm.png"
    Image.fromarray(q(ta)).save(pa)
    Image.fromarray(q(nrm)).save(pn)
    Image.fromarray(q(orm)).save(po)
    lin = ta ** 2.2
    mean = (lin.reshape(-1, 3).mean(0) ** (1 / 2.2) * 255).round().astype(int).tolist()
    return dict(id=name, label=spec["label"], kind=spec["kind"], metres=spec["metres"], mean=mean,
                rough=round(float(tr.mean()), 3), ao=round(float(to.mean()), 3), source=spec["src"],
                files=(pa, pn, po), shift_only=bool(spec.get("shift_only")))


# ------------------------------------------------------------------------------------------------- stamps and masks
# What the shader lays where it belongs, never tiled over a whole face (CLAUDE.md: a scan's big marks are taken out of it
# and drawn where they belong): the rain's runs, the white leaching and the rust's bleed down a wall, from the I-95
# model's weathered highway wall and bunker wall; cracks from the tunnel's cracked wall; spalls with their rebar from
# the I-95 concrete trim sheet.

def strip_quilt(stack: np.ndarray, valid: np.ndarray, T: int, B: int, O: int, guide: list[int], seed: int,
                tol: float = 0.3) -> np.ndarray:
    """a T-wide strip that wraps across, of full-height B-pixel slices of `stack` joined along least-error seams: what
    runs down a wall keeps its whole length (a 2D quilt chops a run into blobs)"""
    rng = np.random.default_rng(seed)
    H = stack.shape[0]
    step = B - O
    n = T // step
    assert n * step == T, (T, B, O)
    xs = [x for x in range(stack.shape[1] - B) if valid[x:x + B].all()]
    out = np.zeros((H, T, stack.shape[2]), np.float32)
    prev = -10 * B
    for k in range(n):
        ix = (np.arange(B) + k * step) % T
        tgt = out[:, ix]
        if k == 0:
            x = xs[rng.integers(len(xs))]
            out[:, ix] = stack[:, x:x + B]
            prev = x
            continue
        errs = np.array([((stack[:, x:x + O][..., guide] - tgt[:, :O][..., guide]) ** 2).sum() for x in xs])
        if k == n - 1:
            errs += np.array([((stack[:, x + B - O:x + B][..., guide] - tgt[:, B - O:][..., guide]) ** 2).sum() for x in xs])
        errs[np.abs(np.array(xs) - prev) < B] = np.inf      # never a slice beside itself
        ok = np.nonzero(errs <= errs.min() * (1 + tol))[0]
        x = xs[ok[rng.integers(len(ok))]]
        prev = x
        p = stack[:, x:x + B]
        d = ((p[..., guide] - tgt[..., guide]) ** 2).sum(-1)
        w = np.ones((H, B), np.float32)
        w[:, :O] = _cut(d[:, :O])
        if k == n - 1:
            w[:, B - O:] = np.minimum(w[:, B - O:], 1.0 - _cut(d[:, B - O:]))
        w = _feather(w, 2)[..., None]
        out[:, ix] = tgt * (1 - w) + p * w
    return out


def leaks_layer() -> dict:
    """R: dark runs, G: white leaching (efflorescence), B: rust bleed; masks of what runs down a wall, from the I-95
    model's weathered highway wall (its lower half: rust from the bolt holes, leaching, damp) and its bunker wall (white
    drips under the lifts). Wraps across; down, the shader reads it from a face's top edge and lets it run out.
    Stored as mask^(1/2.2) in the sRGB albedo so the shader reads the mask"""
    srcs = [("i95/highway_wall_2.png", (0, 528, 1024, 1016)), ("i95/bunker_wall.png", (0, 0, 512, 512))]
    stacks = []
    for rel, box in srcs:
        im = Image.open(SRC / rel).convert("RGB").crop(box)
        im = im.resize((round(im.width * SIZE / im.height), SIZE), Image.LANCZOS)
        rgb = (np.asarray(im).astype(np.float32) / 255) ** 2.2
        L = lum(rgb) ** (1 / 2.2)
        sat = rgb.max(-1) - rgb.min(-1)
        # against the wall's broad tone (a few tens of cm), smeared a little down it and kept narrow across: a run that
        # goes the whole height is kept whole (taking each column's median out, as first done, took the long runs away)
        from scipy import ndimage
        d = ndimage.gaussian_filter(L, (5, 1.0), mode="reflect") - ndimage.gaussian_filter(L, 40, mode="wrap")
        s = d.std()
        dark = np.clip(-d / s - 0.25, 0, None)
        # (the leaching from a sharper look: what is white and long, not the pale aggregate)
        d2 = ndimage.gaussian_filter(L, (2, 0.8), mode="reflect") - ndimage.gaussian_filter(L, 40, mode="wrap")
        light = np.clip(d2 / s - 0.9, 0, None) * np.clip(1 - sat * 5, 0, 1)
        warm = (rgb[..., 0] - rgb[..., 2]) / np.maximum(rgb.max(-1), 1e-3)
        rusty = np.clip((warm - np.percentile(warm, 70)) * 5, 0, 1) * np.clip(-d / s + 0.6, 0, 1.5)
        # what runs down is taller than it is wide: the form lines across and the pores go
        dark = ndimage.gaussian_filter(ndimage.grey_opening(dark, size=(31, 1)), (4, 1.0))
        light = ndimage.grey_opening(light, size=(61, 1))
        light = ndimage.gaussian_filter(ndimage.grey_dilation(light, size=(1, 4)), (3, 1.2))
        rusty = ndimage.gaussian_filter(ndimage.grey_opening(rusty, size=(17, 1)), (1, 1.0))
        # what runs keeps running: each row at least the row above it, fading (a drip's tail, not a bar's square end)
        for ch, f in ((dark, 0.975), (light, 0.985), (rusty, 0.97)):
            for y in range(1, ch.shape[0]):
                np.maximum(ch[y], ch[y - 1] * f, out=ch[y])
        # a panel's joint: a narrow column dark down nearly the whole height, and straight
        jc = ndimage.maximum_filter1d(((dark > 0.3).mean(0) > 0.75).astype(np.float32), 7)
        dark *= 1 - 0.85 * jc[None, :]
        # (the wall's top rows are the soffit of the coping over it, its rust a band across: what runs starts under it)
        ramp = np.clip(np.arange(dark.shape[0], dtype=np.float32) / 48.0, 0, 1)[:, None]
        stacks.append(np.stack([dark, light * ramp, rusty * ramp], -1).astype(np.float32))
    src = np.concatenate([np.pad(st, ((0, 0), (0, 8), (0, 0))) for st in stacks], 1)
    valid = np.concatenate([np.pad(np.ones(st.shape[1], bool), (0, 8)) for st in stacks])
    out = np.clip(strip_quilt(src, valid, SIZE, 160, 32, guide=[0, 1, 2], seed=7), 0, None)
    # as ranks: each channel over its own strongest marks (1 at the 99.5th percentile) and lifted, so an amount in the
    # shader (src/surface/glsl.ts concRank) shows that share of them, the strongest first, all of them at 1
    for c in range(3):
        top = max(float(np.percentile(out[..., c], 99.5)), 1e-3)
        out[..., c] = np.clip(out[..., c] / top, 0, 1) ** 0.5
    alb = out ** (1 / 2.2)
    nrm = np.concatenate([np.full((SIZE, SIZE, 2), 0.5, np.float32), out[..., :1]], -1)
    orm = np.stack([np.ones((SIZE, SIZE)), np.full((SIZE, SIZE), 0.9), out[..., 0]], -1)
    return save_layer(dict(id="leaks", label="Runs, leaching, rust bleed", kind="mask", metres=3.2, src=I95), alb, nrm, orm)


def cracks_layer() -> dict:
    """four crack stamps, one in each quarter (256 px, 1.2 m): albedo the crack's dark, normal its groove, height,
    ORM blue the crack's mask"""
    rgb = load("tunnel/Color_163_21.png", "RGB")
    L = lum(rgb) ** (1 / 2.2)
    thin = np.clip((blur(L[..., None], 4.0)[..., 0] - L) / (L.std() * 0.9) - 0.35, 0, 1)
    # the four windows (512 source px, the strip's width a quarter) with the most crack in them
    H, W = thin.shape
    win = 512
    scores = []
    for y in range(0, H - win, 128):
        for x in range(0, W - win, 128):
            scores.append((float(thin[y:y + win, x:x + win].sum()), y, x))
    scores.sort(reverse=True)
    chosen: list[tuple[int, int]] = []
    for sc, y, x in scores:
        if all(abs(y - cy) > win for cy, cx in chosen):
            chosen.append((y, x))
        if len(chosen) == 4:
            break
    C = SIZE // 2
    mask = np.zeros((SIZE, SIZE), np.float32)
    from scipy import ndimage
    for k, (y, x) in enumerate(chosen):
        m = thin[y:y + win, x:x + win]
        # the wall's pores and grit are not cracks: only what is long enough to be a crack stays
        lab, nl = ndimage.label(m > 0.15, structure=np.ones((3, 3)))
        keep = np.zeros(nl + 1, bool)
        for i, sl in enumerate(ndimage.find_objects(lab), 1):
            if sl is not None and max(sl[0].stop - sl[0].start, sl[1].stop - sl[1].start) >= 48:
                keep[i] = True
        m = m * ndimage.binary_dilation(keep[lab], iterations=2)
        m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize((C, C), Image.LANCZOS)).astype(np.float32) / 255
        # faded out towards the cell's edge so a stamp never shows a square
        yy, xx = np.mgrid[0:C, 0:C] / (C - 1) * 2 - 1
        m *= np.clip((1.0 - np.maximum(abs(yy), abs(xx))) * 5 - 0.25, 0, 1)
        mask[(k // 2) * C:(k // 2 + 1) * C, (k % 2) * C:(k % 2 + 1) * C] = m
    mask = np.clip(mask * 1.6, 0, 1)
    hgt = 1.0 - blur(mask[..., None], 0.8)[..., 0]
    dx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * 2.0
    dy = (np.roll(hgt, 1, 0) - np.roll(hgt, -1, 0)) * 2.0
    nz = 1.0 / np.sqrt(1 + dx * dx + dy * dy)
    nrm = np.stack([(-dx * nz) * 0.5 + 0.5, (-dy * nz) * 0.5 + 0.5, hgt], -1)
    alb = np.stack([np.full((SIZE, SIZE), 0.16), np.full((SIZE, SIZE), 0.15), np.full((SIZE, SIZE), 0.14)], -1) ** (1 / 2.2)
    orm = np.stack([1.0 - 0.7 * mask, np.full((SIZE, SIZE), 0.95), mask], -1)
    return save_layer(dict(id="cracks", label="Cracks", kind="stamp", metres=1.2, src=TUNNEL), alb, nrm, orm)


def spalls_layer() -> dict:
    """four spalls with their rebar, one in each quarter: the trim sheet's colour, normal and roughness inside each,
    ORM blue the spall's mask (where it is broken), from how far its normal and colour stand off the face round it"""
    a = load("i95/Concrete_Trimsheet_Diffuse.png", "RGB")
    n = gl_normal(load("i95/Concrete_Trimsheet_Normal.png", "RGB"))
    r = load("i95/Concrete_Trimsheet_Roughness.png", "L")[..., 0]
    boxes = [(80, 725, 212, 850), (360, 760, 482, 885), (220, 640, 336, 812), (360, 905, 482, 1012)]
    C = SIZE // 2
    A = np.zeros((SIZE, SIZE, 3), np.float32); N = np.zeros((SIZE, SIZE, 3), np.float32); R = np.zeros((SIZE, SIZE), np.float32)
    M = np.zeros((SIZE, SIZE), np.float32)
    L = lum(a) ** (1 / 2.2)
    dev = np.sqrt(((n[..., :2] - 0.5) ** 2).sum(-1))
    off = np.abs(L - blur(L[..., None], 18)[..., 0])
    raw = np.clip(dev * 9 - 0.35, 0, 1) + np.clip(off * 7 - 0.3, 0, 1)
    raw = blur(np.clip(raw, 0, 1)[..., None], 3.0)[..., 0]
    for k, (x0, y0, x1, y1) in enumerate(boxes):
        pad = 14
        bx = (max(0, x0 - pad), max(0, y0 - pad), min(a.shape[1], x1 + pad), min(a.shape[0], y1 + pad))
        sl = (slice(bx[1], bx[3]), slice(bx[0], bx[2]))
        def fit(img: np.ndarray) -> np.ndarray:
            im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).resize((C, C), Image.LANCZOS)
            return np.asarray(im).astype(np.float32) / 255
        m = fit(np.clip((raw[sl] - 0.25) * 2.5, 0, 1))
        yy, xx = np.mgrid[0:C, 0:C] / (C - 1) * 2 - 1
        m *= np.clip((1.0 - np.sqrt(yy * yy + xx * xx)) * 4, 0, 1)
        oy, ox = (k // 2) * C, (k % 2) * C
        A[oy:oy + C, ox:ox + C] = fit(a[sl])
        N[oy:oy + C, ox:ox + C] = fit(n[sl])
        R[oy:oy + C, ox:ox + C] = fit(r[sl])
        M[oy:oy + C, ox:ox + C] = m
    h = height_of_normal(N)
    h = (h - np.percentile(h, 1)) / max(np.percentile(h, 99) - np.percentile(h, 1), 1e-6)
    nrm = np.concatenate([N[..., :2], np.clip(h, 0, 1)[..., None]], -1)
    orm = np.stack([np.clip(0.55 + 0.45 * np.clip(h, 0, 1), 0, 1), R, M], -1)
    return save_layer(dict(id="spalls", label="Spalls with rebar", kind="stamp", metres=0.7, src=I95), A, nrm, orm)


def save_layer(info: dict, alb: np.ndarray, nrm: np.ndarray, orm: np.ndarray) -> dict:
    q = lambda x: (np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)
    WORK.mkdir(parents=True, exist_ok=True)
    name = info["id"]
    pa, pn, po = WORK / f"{name}_albedo.png", WORK / f"{name}_normal.png", WORK / f"{name}_orm.png"
    Image.fromarray(q(alb)).save(pa)
    Image.fromarray(q(nrm)).save(pn)
    Image.fromarray(q(orm)).save(po)
    print(f"  {name}: {info['src']}", file=sys.stderr)
    return dict(info, label=info["label"], mean=[0, 0, 0], rough=0.9, ao=1.0, source=info.pop("src"), files=(pa, pn, po),
                shift_only=True)


def run() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "conc").mkdir(parents=True, exist_ok=True)
    only = set(sys.argv[1:])
    layers = [build_layer(s) for s in LAYERS if not only or s["id"] in only]
    if only:
        return
    layers += [leaks_layer(), cracks_layer(), spalls_layer()]
    UASTC = ["-uastc", "-uastc_level", "2"]
    jobs = [("albedo", 0, UASTC + ["-uastc_rdo_l", "3", "-srgb"]),
            ("normal", 1, UASTC + ["-uastc_rdo_l", "2", "-linear", "-normal_map"]),
            ("orm", 2, ["-q", "230", "-linear"])]
    sizes = {}
    for tag, i, flags in jobs:
        out = OUT / f"conc_{tag}.ktx2"
        cmd = [str(BASISU), "-ktx2", "-mipmap", "-tex_type", "2darray", *flags, "-output_file", str(out),
               *[str(l["files"][i]) for l in layers]]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)
        sizes[tag] = out.stat().st_size
        print(f"  conc_{tag}.ktx2: {sizes[tag] / 1e6:.2f} MB", file=sys.stderr)
    for l in layers:
        Image.open(l["files"][0]).resize((160, 160), Image.LANCZOS).save(OUT / "conc" / f"{l['id']}.jpg", quality=86)
    meta = {"size": SIZE, "normal_blue": "height", "orm_blue": "grime", "bytes": sizes,
            "layers": [{k: v for k, v in l.items() if k != "files"} for l in layers]}
    (OUT / "conc.json").write_text(json.dumps(meta, indent=1))
    if os.environ.get("SHEET"):
        sheet(layers)


def sheet(layers: list[dict]) -> None:
    """every layer's colour and normal tiled 2 x 2, to look for seams and repeats"""
    from PIL import ImageDraw
    c = 384
    im = Image.new("RGB", (c * 2, len(layers) * (c + 16)), (30, 30, 30))
    d = ImageDraw.Draw(im)
    for i, l in enumerate(layers):
        for j in range(2):
            t = Image.open(l["files"][j]).convert("RGB")
            if j == 1:
                v = np.asarray(t).copy()
                v[..., 2] = 255
                t = Image.fromarray(v)
            tt = Image.new("RGB", (SIZE * 2, SIZE * 2))
            for yy in range(2):
                for xx in range(2):
                    tt.paste(t, (xx * SIZE, yy * SIZE))
            im.paste(tt.resize((c, c), Image.LANCZOS), (j * c, i * (c + 16) + 16))
        d.text((4, i * (c + 16) + 2), f"{l['id']}  {l['metres']} m a tile  {l['source']}", fill=(255, 255, 120))
    p = CACHE / "textures" / "work" / "conc_sheet.jpg"
    im.save(p, quality=88)
    print(f"  sheet: {p}", file=sys.stderr)


if __name__ == "__main__":
    run()
