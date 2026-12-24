"""Stone faces for the stone material (docs/research/stone-surfaces/README.md, D2 and D3).

Kobina, 10 Dec 2026: stone pitching and grouted riprap "should be PBR textures", and no texture is ever seen repeating.
So the stones are laid out by the shader (a pattern fixed to the world, one stone a cell: src/surface/stone.ts) and
each wears the face of a real stone cut out of a CC0 scan here: the stones found from the scan's height (they stand
above the mortar), the best sixteen of each kind kept, each centred in its own square of a 4 x 4 grid, its colour,
normal and height spread out past its edge to fill the square (the shader draws the stone's rim and the joint itself,
from the cell's edge, so the scan's own rim must not show inside the face). The scan's dome comes out of the height
(the shader's profile makes it); its chips, ridges and pores stay.

Out: work PNGs that textures.py packs into the road arrays as layers `stones_pitch` and `stones_riprap`:
  albedo 1024 (squares of 256 px), normal 512 (xy, and the face's height in blue, 128 = level), orm 512 (ao, rough, 0).

Run:  uv run --with pillow --with scipy python -m accra_pipeline.stones     (writes a contact sheet to look at too)
"""
from __future__ import annotations

import glob
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from .fetch import CACHE

PH2 = CACHE / "textures" / "polyhaven2k"
ACG2 = CACHE / "textures" / "ambientcg2k"
WORK = CACHE / "textures" / "work"
GRID = 4                      # 4 x 4 stones a layer
CELL = 256                    # px a stone, albedo (normal and orm: half)

# the scans, by kind (02-texture-sources.md's shortlist), with the metres their 2K tile covers, and whether its pale
# mortar is cut off the stones by colour as well as by height (where the height took some in with them)
SCANS = {
    # pitching: flat-faced, many-sided stones that were laid in mortar
    "pitch": [("ph", "rock_wall_13", 2.0, True), ("ph", "rock_wall_12", 1.6, True), ("ph", "grey_stone_path", 1.8, False)],
    # grouted riprap: rounder, rougher rock that stood out of its grout
    "riprap": [("acg", "PavingStones055", 3.0, False), ("acg", "Rocks023", 1.5, False)],
}
# Accra's stone (01-what-and-where.md): mid grey to blue-grey granite and gneiss, a few buff or pinkish. Each scan's
# colour is pulled to this (its own tones and marks kept); the shader varies it per stone
GREY = np.array([0.205, 0.205, 0.215], np.float32)        # linear mean a stone face lands on


def _maps(src: str, name: str) -> dict:
    """A scan's maps at 2K: colour (linear float), normal xy (-1..1), roughness, ao, height (0..1)."""
    def ld(f, mode):
        return np.asarray(Image.open(f).convert(mode)) if mode else np.asarray(Image.open(f))
    if src == "ph":
        d = PH2 / name
        f = {k: d / f"{name}_{m}_2k.{'png' if m == 'disp' else 'jpg'}" for k, m in
             (("col", "diff"), ("nor", "nor_gl"), ("rough", "rough"), ("ao", "ao"), ("disp", "disp"))}
    else:
        d = ACG2 / name
        g = lambda k: (glob.glob(str(d / f"*_{k}.jpg")) + glob.glob(str(d / f"*_{k}.png")))
        f = {"col": g("Color")[0], "nor": g("NormalGL")[0], "rough": g("Roughness")[0],
             "ao": (g("AmbientOcclusion") or [None])[0], "disp": g("Displacement")[0]}
    col = (ld(f["col"], "RGB").astype(np.float32) / 255.0) ** 2.2
    nor = ld(f["nor"], "RGB").astype(np.float32)[..., :2] / 127.5 - 1.0
    rough = ld(f["rough"], "L").astype(np.float32) / 255.0
    ao = ld(f["ao"], "L").astype(np.float32) / 255.0 if f["ao"] else np.ones_like(rough)
    dm = Image.open(f["disp"])
    disp = np.asarray(dm).astype(np.float32)
    if disp.ndim == 3:
        disp = disp[..., 0]
    disp /= 65535.0 if dm.mode.startswith("I") else 255.0
    n = col.shape[0]
    for k, v in (("nor", nor), ("rough", rough), ("ao", ao), ("disp", disp)):
        if v.shape[0] != n:
            raise ValueError(f"{name} {k} {v.shape} against {col.shape}")
    return {"col": col, "nor": nor, "rough": rough, "ao": ao, "disp": disp}


def _otsu(a: np.ndarray) -> float:
    """Otsu's threshold over an array's values."""
    hist, edges = np.histogram(a, 256)
    c = (edges[:-1] + edges[1:]) * 0.5
    w0, w1 = np.cumsum(hist), np.cumsum(hist[::-1])[::-1]
    m0 = np.cumsum(hist * c) / np.maximum(w0, 1)
    m1 = (np.cumsum((hist * c)[::-1]) / np.maximum(np.cumsum(hist[::-1]), 1))[::-1]
    return float(c[int(np.argmax(w0[:-1] * w1[1:] * (m0[:-1] - m1[1:]) ** 2))])


def _stones(m: dict, metres: float, pale: bool = False) -> list[dict]:
    """The scan's whole stones: regions standing above the mortar about them, each with its outline, size and tone.
    Stones cut by the tile's edge are left out (their other part is on the far side)."""
    from scipy import ndimage as nd
    disp, n = m["disp"], m["disp"].shape[0]
    mm = n / (metres * 1000.0)                                   # px a millimetre
    rel = nd.gaussian_filter(disp, 2.0, mode="wrap") - nd.gaussian_filter(disp, 60 * mm, mode="wrap")
    # (the threshold between a stone's face and the mortar: Otsu's over the local height)
    t = _otsu(rel)
    st = rel > t
    # (and by colour, where the mortar is the paler: mortar the height took in with a stone is cut off it; a pale speck
    # inside a stone, lichen or quartz, is filled back in below)
    lum = m["col"] @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    if pale and lum[st].mean() < lum[~st].mean():
        st &= lum < _otsu(lum)
    st = nd.binary_opening(st, structure=np.ones((3, 3)), iterations=max(2, int(6 * mm)))
    st = nd.binary_fill_holes(st)
    lab, nl = nd.label(st)
    out = []
    for i, o in enumerate(nd.find_objects(lab)):
        if o is None:
            continue
        y0, y1, x0, x1 = o[0].start, o[0].stop, o[1].start, o[1].stop
        if y0 == 0 or x0 == 0 or y1 == n or x1 == n:
            continue
        msk = lab[o] == i + 1
        area = msk.sum()
        dia = 2.0 * np.sqrt(area / np.pi) / mm                    # equivalent diameter, mm
        if not 110 <= dia <= 480:
            continue
        ys, xs = np.nonzero(msk)
        cov = np.cov(np.stack([xs, ys]).astype(np.float64))
        ev = np.linalg.eigvalsh(cov)
        aspect = float(np.sqrt(ev[1] / max(ev[0], 1e-6)))
        # (solidity: against the hull's area, by the bounding box's rows as a cheap stand-in for a convex hull)
        fill = area / float((msk.any(1).sum()) * (msk.any(0).sum()))
        if aspect > 2.2 or fill < 0.55:
            continue
        lin = m["col"][o][msk]
        green = float(np.median(lin[:, 1] / np.maximum(lin.sum(1), 1e-4)))
        if green > 0.37:                                         # (grass or moss over it)
            continue
        # (mortar or grout lying on the face: pixels warmer and paler than the stone's own median)
        lum = lin @ np.array([0.2126, 0.7152, 0.0722])
        warm = (lin[:, 0] - lin[:, 2]) / np.maximum(lin.sum(1), 1e-4)
        smear = float(((warm > np.median(warm) + 0.05) & (lum > np.median(lum) * 1.35)).mean())
        if smear > 0.06:
            continue
        inside = nd.distance_transform_edt(msk)
        out.append({"slice": o, "mask": msk, "dia": dia, "aspect": aspect, "fill": fill,
                    "cy": y0 + float(ys.mean()), "cx": x0 + float(xs.mean()), "rin": float(inside.max()) / mm,
                    "lum": float(np.median(lin @ np.array([0.2126, 0.7152, 0.0722])))})
    return out


def _face(m: dict, s: dict, metres: float, scale_px: int) -> dict:
    """One stone's face in a square: centred on the stone, its equivalent radius 0.42 of the square, every map spread
    past its outline from the nearest pixel of the stone, the scan's dome and rim taken out of its height and normal."""
    from scipy import ndimage as nd
    n = m["disp"].shape[0]
    mm = n / (metres * 1000.0)
    req = s["dia"] * 0.5 * mm                                    # equivalent radius, px of the scan
    half = req / 0.84                                            # (the square's half width)
    cy, cx = s["cy"], s["cx"]
    # the stone's mask on the scan's whole grid, then a window round it (wrapping: the tile repeats)
    full = np.zeros((n, n), bool)
    full[s["slice"]] = s["mask"]
    yy = (np.round(cy + (np.arange(scale_px) + 0.5) / scale_px * 2 * half - half).astype(int)) % n
    xx = (np.round(cx + (np.arange(scale_px) + 0.5) / scale_px * 2 * half - half).astype(int)) % n
    # (sampled with the square's own resolution from a 1 px blur, so a small stone is not aliased)
    win = lambda a: a[np.ix_(yy, xx)]
    msk = win(full)
    # the height: the face's own undulation, its dome taken out: a quadratic surface fitted to the stone's height by
    # least squares (a round stone's dome and a laid stone's tilt), and what is left a blur over half the stone wide
    d = win(m["disp"])
    ys, xs = np.nonzero(msk)
    u, v = (xs - scale_px / 2) / scale_px, (ys - scale_px / 2) / scale_px
    Aq = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v], 1)
    cq, *_ = np.linalg.lstsq(Aq, d[ys, xs], rcond=None)
    Y0, X0 = np.mgrid[0:scale_px, 0:scale_px]
    U, V = (X0 - scale_px / 2) / scale_px, (Y0 - scale_px / 2) / scale_px
    quad = cq[0] + cq[1] * U + cq[2] * V + cq[3] * U * U + cq[4] * U * V + cq[5] * V * V
    w = msk.astype(np.float32)
    r0 = d - quad
    sg = max(2.0, 0.25 * scale_px)
    left = nd.gaussian_filter(r0 * w, sg) / np.maximum(nd.gaussian_filter(w, sg), 1e-3)
    hf = r0 - left
    # the slopes: the scan's normal with its broad tilt (the rim's fall, the dome) taken out, so only grain and chips
    nb = np.stack([nd.gaussian_filter(m["nor"][..., k], max(2.0, req * 0.12), mode="wrap") for k in range(2)], -1)
    nf = win(m["nor"] - nb)
    # (the rim's own fall taken out of both: a round stone's edge would draw a second rim inside the cell's; the face's
    # height and slopes fade to level over the outer fifth of the stone, then are mirrored outward from there)
    rim = np.clip(nd.distance_transform_edt(msk) / max(2.0, 0.3 * req * scale_px / (2 * half)), 0.0, 1.0)
    rim = rim * rim * (3 - 2 * rim)
    hf = hf * rim
    nf = nf * rim[..., None]
    col, rough, ao = win(m["col"]), win(m["rough"]), win(m["ao"])
    # ao: the stone's own pores and cracks only (its rim's shade is the shader's)
    aob = win(nd.gaussian_filter(m["ao"], max(2.0, req * 0.2), mode="wrap"))
    ao = np.clip(ao / np.maximum(aob, 0.05), 0.0, 1.0)
    # spread every map past the outline: a pixel outside takes the stone's face mirrored across the nearest edge (so it
    # carries the stone's own grain, not streaks), from a core a few pixels in from the outline (the scan's rim is lit
    # paler by the mortar's dust and fall); past twice the way back, the nearest core pixel; then softened
    core = nd.binary_erosion(msk, iterations=max(2, scale_px // 64))
    if core.sum() < 0.3 * msk.sum():
        core = msk
    far, (iy, ix) = nd.distance_transform_edt(~core, return_indices=True)
    Y, X = np.mgrid[0:scale_px, 0:scale_px]
    my, mx = np.clip(2 * iy - Y, 0, scale_px - 1), np.clip(2 * ix - X, 0, scale_px - 1)
    ok = core[my, mx]
    iy, ix = np.where(ok, my, iy), np.where(ok, mx, ix)
    out = {}
    for k, v in (("col", col), ("nf", nf), ("hf", hf), ("rough", rough), ("ao", ao)):
        sp = v[iy, ix]
        if k == "nf":
            # (a mirrored slope points the other way across the edge)
            sg = np.where(ok & ~core, -1.0, 1.0)[..., None]
            sp = sp * sg
        if sp.ndim == 3:
            bl = np.stack([nd.gaussian_filter(sp[..., c], 3.0) for c in range(sp.shape[-1])], -1)
            a = np.clip((far - 10.0) / 30.0, 0, 0.75)[..., None]
        else:
            bl = nd.gaussian_filter(sp, 3.0)
            a = np.clip((far - 10.0) / 30.0, 0, 0.75)
        out[k] = sp * (1 - a) + bl * a
    # the face's height and slopes fade to level far outside the stone (the cell's corners are a neighbour's)
    k = np.clip(1.0 - (far - 4.0) / (scale_px * 0.25), 0.0, 1.0)
    out["hf"] = out["hf"] * k
    out["nf"] = out["nf"] * k[..., None]
    out["mask"] = msk
    return out


def _grade(col: np.ndarray, msk: np.ndarray) -> np.ndarray:
    """A face's colour pulled to Accra's grey stone: most of its own hue taken out, its mean brought to GREY, its
    contrast within the stone kept (the speckle, veins and lichen)."""
    lum = col @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    mean = float(lum[msk].mean())
    grey = lum[..., None] * (GREY / GREY @ np.array([0.2126, 0.7152, 0.0722], np.float32))
    mixc = grey * 0.85 + col * 0.15
    # (the scan's white blotches, lichen and quartz, held in: a speck stays, a patch the size of a hand does not glare)
    l2 = mixc @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    cap = mean * 1.45
    k = np.where(l2 > cap, (cap + (l2 - cap) * 0.3) / np.maximum(l2, 1e-4), 1.0)
    mixc = mixc * k[..., None]
    return np.clip(mixc * (float(GREY @ np.array([0.2126, 0.7152, 0.0722])) / max(mean, 1e-4)), 0.0, 1.0)


def build(kind: str) -> dict:
    """Sixteen faces of one kind: the stones of all the kind's scans, the best by how whole and stone-like they are,
    a spread of sizes and tones, packed 4 x 4."""
    cands = []
    for src, name, metres, pale in SCANS[kind]:
        try:
            m = _maps(src, name)
        except (FileNotFoundError, IndexError) as e:
            print(f"  {name}: not there ({e})", file=sys.stderr)
            continue
        st = _stones(m, metres, pale)
        print(f"  {name}: {len(st)} whole stones", file=sys.stderr)
        for s in st:
            # (score: whole and compact first, then middling sizes)
            score = s["fill"] * 1.5 - abs(s["aspect"] - 1.3) * 0.4 - abs(s["dia"] - 280) / 400.0
            cands.append((score, name, metres, m, s))
    cands.sort(key=lambda c: -c[0])
    # a spread: at most nine from one scan, tones from dark to light
    picked, per = [], {}
    for c in cands:
        if per.get(c[1], 0) >= (9 if len(SCANS[kind]) > 2 else 12):
            continue
        picked.append(c)
        per[c[1]] = per.get(c[1], 0) + 1
        if len(picked) == GRID * GRID:
            break
    if len(picked) < GRID * GRID:
        raise RuntimeError(f"{kind}: only {len(picked)} stones")
    A = np.zeros((GRID * CELL, GRID * CELL, 3), np.float32)
    hc = CELL // 2
    N = np.zeros((GRID * hc, GRID * hc, 3), np.uint8)
    O = np.zeros((GRID * hc, GRID * hc, 3), np.uint8)
    hs = []
    faces = []
    for i, (_, name, metres, m, s) in enumerate(picked):
        f = _face(m, s, metres, CELL)
        faces.append(f)
        hs.append(np.percentile(np.abs(f["hf"][f["mask"]]), 99))
    hscale = float(np.median(hs)) or 1e-3
    for i, f in enumerate(faces):
        gy, gx = divmod(i, GRID)
        A[gy * CELL:(gy + 1) * CELL, gx * CELL:(gx + 1) * CELL] = _grade(f["col"], f["mask"])
        half = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize((hc, hc), Image.BILINEAR))
        nx, ny = half(f["nf"][..., 0]), half(f["nf"][..., 1])
        h = half(f["hf"]) / hscale                                 # (about -1..1)
        nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1))
        N[gy * hc:(gy + 1) * hc, gx * hc:(gx + 1) * hc] = np.stack([
            np.clip((nx + 1) * 127.5, 0, 255), np.clip((ny + 1) * 127.5, 0, 255),
            np.clip(128 + h * 100, 0, 255)], -1).astype(np.uint8)
        O[gy * hc:(gy + 1) * hc, gx * hc:(gx + 1) * hc] = np.stack([
            np.clip(half(f["ao"]) * 255, 0, 255), np.clip(half(f["rough"]) * 255, 0, 255), np.zeros((hc, hc))],
            -1).astype(np.uint8)
    WORK.mkdir(parents=True, exist_ok=True)
    srgb = (np.clip(A, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)
    paths = {}
    for tag, img in (("albedo", srgb), ("normal", N), ("orm", O)):
        p = WORK / f"stones_{kind}_{tag}.png"
        Image.fromarray(img).save(p)
        paths[tag] = p
    print(f"  stones_{kind}: {len(picked)} faces from " + ", ".join(f"{k} {v}" for k, v in per.items())
          + f"; height scale {hscale:.4f} of the scan's range", file=sys.stderr)
    return paths


def run() -> None:
    for kind in SCANS:
        build(kind)


if __name__ == "__main__":
    run()
