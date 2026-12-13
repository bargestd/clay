"""Phase 7's skin (PROMPT §7; ADR-0011): the colour model, the shared template, the detail tiles and the subsurface
table, all made here once and shared by every character (no texture of its own per character).

- **The colour model.** Skin as two layers, spectrally (380-780 nm, 5 nm):
  - the epidermis: melanosomes (volume fraction Cm; eumelanin and pheomelanin, the pheomelanin share beta) over the
    bloodless baseline;
  - the dermis: blood (volume fraction Ch, oxygenated as fitted) over the baseline;
  - each layer by Kubelka-Munk; seen under a 6504 K source through CIE 1931's matching functions (Wyman, Sloan and
    Shirley's fit), white-normalised to sRGB.
  - Absorption: Jacques's melanin and baseline fits, hemoglobin after Prahl's compilation.
  - The shared constants (scattering, the melanin layer's depth, the oxygenation) are fitted so that every MakeHuman
    skin's tone (19, CC0) and a very fair and a very deep anchor are reached. The fit's errors go in the report.
- **The LUT** (`skin-lut.bin`, RGBA8, sRGB): 64 × 64 × 8.
  - x: ln Cm, from 0.0008 to 1;
  - y: ln Ch, from 0.004 to 0.6;
  - z: beta, from 0 to 1.
  - A character's DNA picks its point: melanin through a curve that steps lightness evenly (skin.json's
    `melaninCurve`); hemoglobin from 0.012 to 0.2 on the log axis; the pheomelanin ratio as beta.
- **The template** (`skin-template.png`, RGBA8, 1024², in hm08's UV space):
  - R: the melanin offset, Δx;
  - G: the hemoglobin offset, Δy;
  - B: the pores' strength;
  - A: the roughness offset.
  - The offsets are in the LUT's log units, so an offset is a ratio of concentrations: palms carry the same share of
    the body's melanin on any skin.
  - Each MakeHuman skin is inverted texel by texel through the model at its own fitted beta, taken against its own
    torso, and the median over the skins is kept: lips, nipples, palms and soles, the redness of nose, cheeks, ears
    and knuckles, the darker skin round the eyes.
  - Masked out: the painted hair and brows, and the beard's shadow on the men's skins. Then filled from round about,
    low-passed, and padded past the islands' edges.
- **The even template** (`skin-even.png`, RGBA8, 1024², a whole template: bound in its place, no texture unit of its
  own; B and A the template's): the same offsets with the
  mottling gone (the patches of lighter and redder skin the MakeHuman paintings carry, which read as a second tone on a
  deep skin), for the DNA's unevenTone false (Kobina, 27 Nov 2026: "we should be able to toggle it off"). On the body's
  and the head's islands each offset is split into its smooth part (a blur inside the island, 8 cm on the body, 3 cm on
  the head) and the rest; of the rest only the melanin that is darker by well clear of the mottle's own spread is kept
  (an areola, the navel's shadow, a crease), and the lips, nose, ears, lids and nipples are kept whole. The hands' and feet's islands (the
  palms and soles), the lids' and the mouth's keep the template's own.
- **The detail tiles** (`skin-detail-n.png`, `skin-detail-c.png`, 512² each, seamless, over 4 cm: twice life size,
  so the pores read at a portrait's distance instead of filtering away). Procedural pores and the fine furrows of the
  skin's surface, young and old:
  - -n: RG the young normal, BA the old (tangent space);
  - -c: R the young cavity, G the old cavity, B a roughness noise, A a mark field (freckles).
  - Each UV island's metres per UV unit is in skin.json (`islands`), so the tiles land at a size in metres.
- **The subsurface table** (`skin-sss.bin`, RGBA8, sRGB, 128 × 64): Penner's pre-integrated skin. The diffuse light on a
  ring of curvature 1/r for each cos θ, d'Eon and Luebke's six Gaussians as the profile.

Writes them and skin.json into the pack; pictures and numbers into docs/adam/phase-7/.

    node tools/py.mjs tools/human/skin.py
"""
from __future__ import annotations

import glob
import hashlib
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import numpy as np  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402
from scipy import ndimage  # noqa: E402
from scipy.optimize import least_squares  # noqa: E402
from scipy.spatial import cKDTree  # noqa: E402

from hbas import read_base  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "public/data/v1/npc/human"
LANDMARKS = ROOT / ".cache/human/landmarks.json"
SKINS = ROOT / ".cache/sources/makehuman-system-assets/x/skins"
DOCS = ROOT / "docs/adam/phase-7"

# ---- the spectral model -------------------------------------------------------------------------------------------
L = np.arange(380, 781, 5.0)
# hemoglobin's molar extinction (cm^-1/M): nm, oxygenated, deoxygenated (after Prahl's compilation, omlc.org)
HB = np.array([
    [380, 123864, 156240], [390, 167748, 193904], [400, 266232, 223296], [410, 466840, 303956], [414, 524280, 330000],
    [420, 480360, 407560], [430, 214120, 528600], [440, 102580, 413280], [450, 62816, 103292], [460, 44480, 23388.8],
    [470, 33209.2, 16156.4], [480, 26629.2, 14550], [490, 23684.4, 16684], [500, 20932.8, 20862], [510, 20035.2, 25773.6],
    [520, 24202.4, 31589.6], [530, 39956.8, 39036.4], [540, 53236, 46592], [550, 43016, 53412], [560, 32613.2, 53788],
    [570, 44496, 45072], [576, 55540, 40000], [580, 50104, 37020], [590, 14400.8, 28324.4], [600, 3200, 14677.2],
    [610, 1506, 9443.6], [620, 942, 6509.6], [630, 610, 5148.8], [640, 442, 4345.2], [650, 368, 3750.12],
    [660, 319.6, 3226.56], [670, 294, 2795.12], [680, 277.6, 2407.92], [690, 276, 2051.96], [700, 290, 1794.28],
    [710, 314, 1540.48], [720, 348, 1325.88], [730, 390, 1102.2], [740, 446, 1115.88], [750, 518, 1405.24],
    [760, 586, 1548.52], [770, 650, 1311.88], [780, 710, 1075.44]])
# whole blood (150 g/L, 64,500 g/mol): cm^-1
BLOOD = 2.303 * 150 / 64500
OXY = np.exp(np.interp(L, HB[:, 0], np.log(HB[:, 1]))) * BLOOD
DEOXY = np.exp(np.interp(L, HB[:, 0], np.log(HB[:, 2]))) * BLOOD
EUMELANIN = 6.6e11 * L ** -3.33
PHEOMELANIN = 2.9e15 * L ** -4.75
BASELINE = 0.244 + 85.3 * np.exp(-(L - 154) / 66.2)


def _lobe(x, mu, s1, s2):
    s = np.where(x < mu, s1, s2)
    return np.exp(-0.5 * ((x - mu) / s) ** 2)


CMF = np.stack([
    1.056 * _lobe(L, 599.8, 37.9, 31.0) + 0.362 * _lobe(L, 442.0, 16.0, 26.7) - 0.065 * _lobe(L, 501.1, 20.4, 26.2),
    0.821 * _lobe(L, 568.8, 46.9, 40.5) + 0.286 * _lobe(L, 530.9, 16.3, 31.1),
    1.217 * _lobe(L, 437.0, 11.8, 36.0) + 0.681 * _lobe(L, 459.0, 26.0, 13.8)])
_lm = L * 1e-9
SOURCE = 1 / (_lm ** 5 * (np.exp(1.4388e-2 / (_lm * 6504)) - 1))
SOURCE /= SOURCE.max()
XYZ_TO_RGB = np.array([[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.2040, 1.0570]])


def linear_rgb(R: np.ndarray) -> np.ndarray:
    """reflectance spectra (..., len(L)) to linear sRGB, a perfect white at (1, 1, 1)"""
    xyz = np.einsum("...l,cl->...c", R * SOURCE, CMF)
    return xyz @ XYZ_TO_RGB.T


WHITE = linear_rgb(np.ones_like(L))


def encode(lin: np.ndarray) -> np.ndarray:
    lin = np.clip(lin, 0, 1)
    return np.where(lin <= 0.0031308, 12.92 * lin, 1.055 * lin ** (1 / 2.4) - 0.055)


def decode(s: np.ndarray) -> np.ndarray:
    return np.where(s <= 0.04045, s / 12.92, ((s + 0.055) / 1.055) ** 2.4)


def srgb(R: np.ndarray) -> np.ndarray:
    """reflectance spectra to sRGB 0..1"""
    return encode(linear_rgb(R) / WHITE)


def lab(s: np.ndarray) -> np.ndarray:
    """sRGB 0..1 to CIELAB (D65)"""
    c = decode(np.asarray(s, float))
    m = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ m.T / np.array([0.9505, 1.0, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def _km(K, S, d=None):
    """Kubelka-Munk: a layer's (R, T) of depth d, or a deep layer's R"""
    a = 1 + K / S
    b = np.sqrt(a * a - 1)
    if d is None:
        return a - b, None
    sh, ch = np.sinh(b * S * d), np.cosh(b * S * d)
    den = a * sh + b * ch
    return sh / den, b / den


def reflectance(cm, ch, beta, p: dict) -> np.ndarray:
    """the skin's diffuse reflectance spectrum (..., len(L)) at melanosome fraction cm, blood fraction ch, pheomelanin
    share beta, under the shared constants p"""
    cm, ch, beta = (np.asarray(x, float)[..., None] for x in (cm, ch, beta))
    mua_e = cm * (beta * PHEOMELANIN + (1 - beta) * EUMELANIN) + (1 - cm) * BASELINE
    mua_d = ch * (p["sat"] * OXY + (1 - p["sat"]) * DEOXY) + (1 - ch) * BASELINE
    mus = p["mus500"] * (L / 500) ** -p["musPower"]
    Re, Te = _km(2 * mua_e, 0.75 * p["epiScatter"] * mus, p["depthCm"])
    Rd, _ = _km(2 * mua_d, 0.75 * mus)
    return Re + Te * Te * Rd / (1 - Re * Rd)


# the LUT's axes (concentrations, log), and the DNA's ranges on them
CM_RANGE = (0.0008, 1.0)
CH_RANGE = (0.004, 0.6)
CH_DNA = (0.012, 0.2)
NX, NY, NZ = 64, 64, 8


def cm_of(x):
    return CM_RANGE[0] * (CM_RANGE[1] / CM_RANGE[0]) ** np.asarray(x, float)


def ch_of(y):
    return CH_RANGE[0] * (CH_RANGE[1] / CH_RANGE[0]) ** np.asarray(y, float)


def y_of_ch(ch):
    return np.log(ch / CH_RANGE[0]) / np.log(CH_RANGE[1] / CH_RANGE[0])


def x_of_cm(cm):
    return np.log(cm / CM_RANGE[0]) / np.log(CM_RANGE[1] / CM_RANGE[0])


# ---- the MakeHuman skins (CC0) --------------------------------------------------------------------------------------
def skin_files() -> list[tuple[str, Path]]:
    out = []
    for d in sorted(SKINS.iterdir()):
        if not d.is_dir() or d.name.startswith("toon") or "special_suit" in d.name:
            continue
        f = sorted(d.glob("*diffuse*.png"))
        if f:
            out.append((d.name, f[0]))
    return out


def fit(tones: list[tuple[str, np.ndarray]]) -> tuple[dict, list[dict]]:
    """the shared constants, so that every tone is reached: per tone its own (Cm, Ch, beta), weakly held toward
    Ch 0.03 and beta 0.3 so the shared constants do the explaining"""
    n = len(tones)
    target = lab(np.array([t for _, t in tones]))

    def unpack(v):
        mus500, power, epi, depth, sat = np.exp(v[:5])
        per = v[5:].reshape(n, 3)
        p = {"mus500": mus500, "musPower": power, "epiScatter": epi, "depthCm": depth, "sat": min(float(sat), 1.0)}
        return p, np.exp(per[:, 0]), np.exp(per[:, 1]), 1 / (1 + np.exp(-per[:, 2]))

    def residual(v):
        p, cm, ch, beta = unpack(v)
        got = lab(srgb(reflectance(cm, ch, beta, p)))
        return np.concatenate([(got - target).ravel(), 0.5 * (np.log(ch) - np.log(0.03)), 1.5 * (beta - 0.3)])

    x0 = np.concatenate([np.log([46, 1.42, 1.5, 0.006, 0.75]), np.tile([np.log(0.05), np.log(0.03), -0.8], n)])
    lo = np.concatenate([np.log([10, 0.5, 0.5, 0.002, 0.5]), np.tile([np.log(CM_RANGE[0]), np.log(0.001), -5], n)])
    hi = np.concatenate([np.log([200, 4, 6, 0.03, 1.0]), np.tile([np.log(0.95), np.log(0.5), 5], n)])
    r = least_squares(residual, x0, bounds=(lo, hi))
    p, cm, ch, beta = unpack(r.x)
    got = srgb(reflectance(cm, ch, beta, p))
    rows = []
    for (name, t), g, a, c, b in zip(tones, got, cm, ch, beta):
        rows.append({"skin": name, "target": [round(float(v) * 255) for v in t], "reached": [round(float(v) * 255) for v in g],
                     "dE": round(float(np.linalg.norm(lab(g) - lab(t))), 2), "Cm": round(float(a), 4), "Ch": round(float(c), 4),
                     "beta": round(float(b), 3)})
    return {k: round(float(v), 5) for k, v in p.items()}, rows


# ---- hm08's UV space ------------------------------------------------------------------------------------------------
def rasterise(pos: np.ndarray, uv: np.ndarray, tv: np.ndarray, tt: np.ndarray, n: int):
    """each texel's triangle (-1: none) and barycentric weights; image row 0 at v = 1"""
    px = uv * n
    px[:, 1] = n - px[:, 1]
    owner = np.full((n, n), -1, np.int64)
    bw = np.zeros((n, n, 3), np.float32)
    for k, (a, b, c) in enumerate(px[tt]):
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int)
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, n - 1), min(y1, n - 1)
        if x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        q = np.stack([gx.ravel(), gy.ravel()], 1)
        m = np.array([[b[0] - a[0], c[0] - a[0]], [b[1] - a[1], c[1] - a[1]]])
        if abs(np.linalg.det(m)) < 1e-12:
            continue
        l12 = np.linalg.solve(m, (q - a).T).T
        l0 = 1 - l12.sum(1)
        inside = (l0 >= -1e-6) & (l12[:, 0] >= -1e-6) & (l12[:, 1] >= -1e-6)
        ix, iy = (q[inside] - 0.5).astype(int).T
        owner[iy, ix] = k
        bw[iy, ix] = np.stack([l0[inside], l12[inside, 0], l12[inside, 1]], 1)
    return owner, bw


def islands(tt: np.ndarray, nuv: int) -> np.ndarray:
    """each triangle's UV island (union-find over shared UV corners)"""
    parent = np.arange(nuv)

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for a, b, c in tt:
        for x, y in ((a, b), (b, c)):
            rx, ry = find(int(x)), find(int(y))
            if rx != ry:
                parent[rx] = ry
    roots = np.array([find(int(a)) for a in tt[:, 0]])
    _, label = np.unique(roots, return_inverse=True)
    return label


def seg_dist(p: np.ndarray, pts: np.ndarray) -> np.ndarray:
    """each point's distance to a polyline"""
    best = np.full(len(p), np.inf)
    for a, b in zip(pts[:-1], pts[1:]):
        ab = b - a
        t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
        best = np.minimum(best, np.linalg.norm(p - (a + t[:, None] * ab), axis=1))
    return best


def smoothstep(a: float, b: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def masks(P: np.ndarray, Nrm: np.ndarray, lm: dict[str, np.ndarray]) -> dict[str, np.ndarray]:
    """regions of hm08's rest body, per texel (0..1): the painted hair, the brows, the beard's shadow, the torso (each
    skin's reference), and the detail's zones"""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    ax = np.abs(x)
    ear_x = 0.5 * (abs(lm["ear-top-l"][0]) + abs(lm["ear-top-r"][0]))
    ear_z = 0.5 * (lm["ear-top-l"][2] + lm["ear-top-r"][2])
    ear_top = 0.5 * (lm["ear-top-l"][1] + lm["ear-top-r"][1])
    ear_lobe = 0.5 * (lm["ear-lobe-l"][1] + lm["ear-lobe-r"][1])
    head = (y > lm["menton"][1] - 0.03) & (ax < ear_x + 0.04)
    ear = head & (ax > ear_x - 0.022) & (y > ear_lobe - 0.012) & (y < ear_top + 0.012) & (np.abs(z - ear_z) < 0.04)
    # the hairline: up the forehead, back over the temples, down behind the ears to the nape
    brow_y = max(lm["brow-mid-l"][1], lm["brow-mid-r"][1])
    front = z - (ear_z + 0.01)
    hairline = np.where(front > 0, brow_y + 0.045 - 0.25 * np.clip(0.06 - front, 0, None), ear_lobe + 0.005)
    hair = head & ~ear & (y > hairline) & ~((front > 0.035) & (y < brow_y + 0.045))
    nape = head & ~ear & (front < -0.03) & (y > ear_lobe - 0.035)
    hair = hair | nape
    brows = np.zeros(len(P), bool)
    for s in ("l", "r"):
        line = np.array([lm[f"brow-inner-{s}"], lm[f"brow-mid-{s}"], lm[f"brow-outer-{s}"]])
        brows |= head & (seg_dist(P, line) < 0.0095) & (y > lm[f"lid-upper-{s}"][1] + 0.003)
    face = head & (front > 0.0) & ~ear
    beard = face & (y < 0.5 * (lm["subnasale"][1] + lm["nose-tip"][1])) & (y > lm["menton"][1] - 0.045)
    beard |= head & ~ear & (front > -0.02) & (front < 0.03) & (y < ear_top) & (y > lm["menton"][1] - 0.02)
    torso = (y > 1.0) & (y < 1.32) & (ax < 0.13)
    # the detail's zones (smooth): the nose, the cheeks, the forehead and chin, the lips, the lids
    d_nose = seg_dist(P, np.array([lm["nasion"], lm["nose-tip"]]))
    nose = face * smoothstep(0.03, 0.012, d_nose)
    cheeks = sum(face * smoothstep(0.045, 0.015, np.linalg.norm(P - lm[f"cheek-{s}"], axis=1)) for s in ("l", "r"))
    forehead = face * smoothstep(brow_y + 0.005, brow_y + 0.02, y)
    chin = face * smoothstep(0.03, 0.01, np.linalg.norm(P - lm["chin"], axis=1))
    mouth_w = 0.5 * np.linalg.norm(lm["mouth-corner-l"] - lm["mouth-corner-r"])
    q = (P - lm["stomion"]) / np.array([mouth_w + 0.002, 0.011, 0.03])
    lips = face * smoothstep(1.0, 0.8, np.linalg.norm(q, axis=1))
    lids = sum(face * smoothstep(0.02, 0.012, np.linalg.norm(P - 0.5 * (lm[f"eye-inner-{s}"] + lm[f"eye-outer-{s}"]), axis=1))
               for s in ("l", "r"))
    return {"head": head, "ear": ear, "hair": hair, "brows": brows, "beard": beard, "torso": torso, "face": face,
            "nose": nose, "cheeks": np.clip(cheeks, 0, 1), "forehead": forehead, "chin": chin, "lips": lips,
            "lids": np.clip(lids, 0, 1)}


def mesh_fill(val: np.ndarray, known: np.ndarray, o: np.ndarray, w: np.ndarray, tv: np.ndarray, nv: int,
              prior: float = 0.0, pull: float = 0.0) -> np.ndarray:
    """the unknown texels' values from the known, filled over the mesh's own vertices (one vertex across a UV seam, so
    the fill has no seams): each vertex takes its known texels' weighted mean when most of its texels are known; the
    rest solve Laplace's equation over the edges, pulled toward `prior` (`pull` per edge: far from the known, the fill
    is the prior); back to every texel by its barycentric weights"""
    from scipy.sparse import coo_matrix, diags, identity
    from scipy.sparse.linalg import spsolve

    acc, wk, wa = np.zeros(nv), np.zeros(nv), np.zeros(nv)
    for c in range(3):
        np.add.at(acc, tv[o, c], w[:, c] * np.where(known, val, 0.0))
        np.add.at(wk, tv[o, c], w[:, c] * known)
        np.add.at(wa, tv[o, c], w[:, c])
    vk = wk > 0.5 * np.maximum(wa, 1e-9)
    vv = np.where(vk, acc / np.maximum(wk, 1e-9), 0.0)
    e = np.concatenate([tv[:, [0, 1]], tv[:, [1, 2]], tv[:, [2, 0]]])
    e = np.unique(np.sort(e, 1), axis=0)
    A = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(nv, nv)).tocsr()
    A.data[:] = 1.0
    deg = np.asarray(A.sum(1)).ravel()
    u = np.nonzero(~vk & (wa > 0))[0]
    k = np.nonzero(vk)[0]
    if len(u):
        Luu = (diags(deg).tocsr() - A)[u][:, u] + identity(len(u), format="csr") * (1e-6 + pull)
        rhs = A[u][:, k] @ vv[k] + pull * prior
        vv[u] = spsolve(Luu.tocsc(), rhs)
    return (w * vv[tv[o]]).sum(1)


def pad(img: np.ndarray, inside: np.ndarray, texels: int) -> np.ndarray:
    """each texel past the islands' edges (up to `texels`) takes its nearest island texel's value; 0 beyond"""
    dist, (iy, ix) = ndimage.distance_transform_edt(~inside, return_indices=True)
    out = img[iy, ix]
    out[dist > texels] = 0
    return out


# ---- the face's masks: the lips' border, the lids' margins, makeup ------------------------------------------------
FACE = 1024


def vertex_normals(pos: np.ndarray, tv: np.ndarray) -> np.ndarray:
    fn = np.cross(pos[tv[:, 1]] - pos[tv[:, 0]], pos[tv[:, 2]] - pos[tv[:, 0]])
    vn = np.zeros_like(pos)
    for c in range(3):
        np.add.at(vn, tv[:, c], fn)
    return vn / np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)


def edge_loop(faces: list[list[int]], v0: int, first: int, limit: int = 400) -> tuple[list[int], bool]:
    """the quad mesh's edge loop from v0 through `first`, until it closes (True) or meets a pole (False)"""
    nb: dict[int, set] = {}
    ef: dict[frozenset, list[int]] = {}
    for fi, f in enumerate(faces):
        for i in range(len(f)):
            a, b = f[i], f[(i + 1) % len(f)]
            nb.setdefault(a, set()).add(b)
            nb.setdefault(b, set()).add(a)
            ef.setdefault(frozenset((a, b)), []).append(fi)

    def beside(f: list[int], v: int, other: int) -> int:
        i = f.index(v)
        a, b = f[i - 1], f[(i + 1) % len(f)]
        return b if a == other else a

    out = [v0, first]
    for _ in range(limit):
        prev, v = out[-2], out[-1]
        if len(nb[v]) != 4:
            return out, False
        excl = {prev} | {beside(faces[fi], v, prev) for fi in ef[frozenset((prev, v))]}
        nxt = [u for u in nb[v] if u not in excl]
        if len(nxt) != 1:
            return out, False
        if nxt[0] == v0:
            return out, True
        out.append(nxt[0])
    return out, False


def vermilion_loop(faces: list[list[int]], pos: np.ndarray, lmv: dict[str, int]) -> np.ndarray:
    """the lips' vermilion border: hm08's edge loop through both bows' peaks (a closed loop with the cupid's bow on
    it), its vertices in order"""
    v0 = lmv["bow-peak-l"]
    nb: set[int] = set()
    for f in faces:
        if v0 in f:
            i = f.index(v0)
            nb |= {f[i - 1], f[(i + 1) % len(f)]}
    ns = sorted(nb, key=lambda u: pos[u, 0])
    for first in (ns[-1], ns[0]):
        loop, closed = edge_loop(faces, v0, first)
        if closed and lmv["bow-peak-r"] in loop:
            return np.array(loop)
    raise SystemExit("skin: hm08's vermilion loop (through both bows' peaks) was not found")


def densify(pts: np.ndarray, step: float, closed: bool) -> np.ndarray:
    p = np.vstack([pts, pts[:1]]) if closed else pts
    out = [a + (b - a) * (np.arange(max(1, int(np.ceil(np.linalg.norm(b - a) / step))))[:, None]
                          / max(1, int(np.ceil(np.linalg.norm(b - a) / step)))) for a, b in zip(p[:-1], p[1:])]
    return np.vstack(out + [p[-1:]])


def lid_margins(pos: np.ndarray, vn: np.ndarray, tv: np.ndarray, lm: dict[str, np.ndarray], s: str):
    """eye `s`'s lid margins: where the lid's skin (facing away from the eyeball) turns into its lining (facing it),
    seen from the front as y over x, upper and lower; the eyeball's rough centre (11 mm behind the corners' middle)"""
    inner, outer = lm[f"eye-inner-{s}"], lm[f"eye-outer-{s}"]
    c = 0.5 * (inner + outer) - np.array([0, 0, 0.011])
    u = pos - c
    u /= np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-12)
    f = (vn * u).sum(1)
    near = np.linalg.norm(pos - c, axis=1) < 0.03
    e = np.concatenate([tv[:, [0, 1]], tv[:, [1, 2]], tv[:, [2, 0]]])
    e = np.unique(np.sort(e, 1), axis=0)
    e = e[near[e[:, 0]] & near[e[:, 1]] & ((f[e[:, 0]] > 0) != (f[e[:, 1]] > 0))]
    a, b = f[e[:, 0]], f[e[:, 1]]
    w = (a / (a - b))[:, None]
    pts = pos[e[:, 0]] * (1 - w) + pos[e[:, 1]] * w
    pts = pts[pts[:, 2] > c[2] + 0.004]
    x0, x1 = sorted((inner[0], outer[0]))
    pts = pts[(pts[:, 0] > x0 - 0.0005) & (pts[:, 0] < x1 + 0.0005)]
    mid_y = np.interp(pts[:, 0], [inner[0], outer[0]] if inner[0] < outer[0] else [outer[0], inner[0]],
                      [inner[1], outer[1]] if inner[0] < outer[0] else [outer[1], inner[1]])
    res = []
    for upper in (True, False):
        q = pts[(pts[:, 1] > mid_y) == upper]
        # one point a 1 mm column across the eye: the lash line's (the skin's edge: the highest above, the lowest below)
        cols = np.floor((q[:, 0] - x0) / 0.001).astype(int)
        keep = []
        for k in np.unique(cols):
            m = np.nonzero(cols == k)[0]
            keep.append(m[np.argmax(q[m, 1])] if upper else m[np.argmin(q[m, 1])])
        q = q[keep]
        q = q[np.argsort(q[:, 0])]
        # the corners join both margins
        ends = np.array([inner, outer])
        ends = ends[np.argsort(ends[:, 0])]
        q = np.vstack([ends[:1], q, ends[1:]])
        if len(q) > 4:
            q[1:-1, 1] = np.convolve(np.r_[q[0, 1], q[:, 1], q[-1, 1]], np.ones(3) / 3, "valid")[1:-1]
        res.append(q)
    return res[0], res[1], c


def face_masks(P: np.ndarray, Nv: np.ndarray, isl: np.ndarray, head_island: int, lm: dict[str, np.ndarray],
               margins: dict, lips: np.ndarray, lips_poly: np.ndarray) -> np.ndarray:
    """the makeup's masks per texel (N × 4, 0..1): R eyeshadow, G eyeliner, B blush, A the lips' vermilion.
    P the texels' rest positions, Nv their smooth normals, isl their UV islands"""
    out = np.zeros((len(P), 4))
    mm = 1000.0
    x, y = P[:, 0], P[:, 1]
    for s, (up, lo, c) in margins.items():
        inner, outer = lm[f"eye-inner-{s}"], lm[f"eye-outer-{s}"]
        sgn = np.sign(outer[0] - inner[0])
        near = (np.linalg.norm(P - c, axis=1) < 0.04) & (P[:, 2] > c[2] - 0.004)
        if not near.any():
            continue
        q, n = P[near], Nv[near]
        u = q - c
        u /= np.linalg.norm(u, axis=1, keepdims=True)
        skin = (n * u).sum(1) > 0
        t = (q[:, 0] - inner[0]) / (outer[0] - inner[0])
        y_up = np.interp(q[:, 0], up[:, 0], up[:, 1])
        y_lo = np.interp(q[:, 0], lo[:, 0], lo[:, 1])
        v = (q[:, 1] - y_up) * mm
        v_lo = (y_lo - q[:, 1]) * mm
        inside_x = (t > -0.02) & (t < 1.02)
        # the liner: along the upper lash line, thin at the inner corner and wider out, a wing past the outer corner;
        # the waterline (the lining within 1 mm of the margin); a thinner, lighter line under the lower lashes
        w = 0.5 + 1.3 * smoothstep(0.15, 1.0, t)
        upper = skin * inside_x * smoothstep(w + 0.3, w - 0.3, v) * smoothstep(-0.5, 0.0, v) * smoothstep(-0.03, 0.1, t)
        d3 = cKDTree(np.vstack([densify(up, 0.0002, False), densify(lo, 0.0002, False)])).query(q)[0] * mm
        water = ~skin * smoothstep(1.2, 0.5, d3) * 0.8
        lower = skin * inside_x * smoothstep(0.8, 0.3, v_lo) * smoothstep(-0.5, 0.0, v_lo) * smoothstep(0.3, 0.65, t) * 0.5
        corner = np.array([up[-1] if sgn > 0 else up[0]])[0]
        tip = corner[:2] + 6.0 / mm * np.array([sgn * np.cos(np.radians(18)), np.sin(np.radians(18))])
        top = corner[:2] + np.array([0, (0.5 + 1.3) / mm])
        wing = skin * smoothstep(0.3, -0.3, tri_sdf(q[:, :2], corner[:2], top, tip) * mm) * (q[:, 2] > corner[2] - 0.012)
        out[near, 1] = np.maximum.reduce([upper, wing, water, lower])
        # the shadow: the upper lid up toward the brow, fading up and past the corners; a smudge under the lower lashes
        bx = np.array([lm[f"brow-{k}-{s}"][0] for k in ("inner", "mid", "outer")])
        by = np.array([lm[f"brow-{k}-{s}"][1] for k in ("inner", "mid", "outer")])
        o = np.argsort(bx)
        H = np.maximum(0.7 * (np.interp(q[:, 0], bx[o], by[o]) - y_up) * mm, 4.0)
        lat = smoothstep(-0.15, 0.05, t) * smoothstep(1.45, 1.0, t)
        shadow = skin * smoothstep(-0.4, 0.3, v) * smoothstep(H, 0.35 * H, v) * lat
        smudge = skin * smoothstep(3.0, 0.4, v_lo) * smoothstep(-0.5, 0.1, v_lo) * smoothstep(0.3, 0.7, t) * smoothstep(1.2, 1.0, t) * 0.3
        out[near, 0] = np.maximum(shadow, smudge)
    # blush: the cheeks' apples (lm's "apple-*", put by face_texture), swept back along the cheekbone toward the ear
    for s in ("l", "r"):
        cen = lm[f"apple-{s}"]
        a = 0.5 * (lm[f"temple-{s}"] + lm[f"ear-top-{s}"]) - cen
        a /= np.linalg.norm(a)
        e = P - cen
        al = e @ a
        ac = np.linalg.norm(e - al[:, None] * a, axis=1)
        al = np.where(al < 0, al * 1.8, al)
        out[:, 2] = np.maximum(out[:, 2], np.exp(-(al / 0.024) ** 2 - (ac / 0.012) ** 2) * (isl == head_island) * (Nv[:, 2] > -0.2))
    # the lips: inside hm08's vermilion loop (seen from the front), on the outer surface, the border 0.6 mm soft
    zone = (isl == head_island) & (np.abs(x) < 0.04) & (np.abs(y - lips[:, 1].mean()) < 0.03) & (Nv[:, 2] > 0.0)
    if zone.any():
        q = P[zone]
        d = cKDTree(lips).query(q)[0] * mm
        ins = point_in_poly(q[:, :2], lips_poly[:, :2])
        sd = np.where(ins, -d, d)
        out[zone, 3] = smoothstep(0.3, -0.3, sd)
    return np.clip(out, 0, 1)


def point_in_poly(p: np.ndarray, poly: np.ndarray) -> np.ndarray:
    """each 2D point inside a closed polygon (even-odd)"""
    ins = np.zeros(len(p), bool)
    a, b = poly, np.roll(poly, -1, 0)
    for (ax, ay), (bx, by) in zip(a, b):
        cross = ((ay > p[:, 1]) != (by > p[:, 1]))
        xi = ax + (p[:, 1] - ay) * (bx - ax) / np.where(by == ay, 1e-12, by - ay)
        ins ^= cross & (p[:, 0] < xi)
    return ins


def tri_sdf(p: np.ndarray, a: np.ndarray, b: np.ndarray, c: np.ndarray) -> np.ndarray:
    """the signed distance (negative inside) from 2D points to a triangle"""
    def seg(p, a, b):
        ab = b - a
        t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
        return np.linalg.norm(p - (a + t[:, None] * ab), axis=1)
    d = np.minimum.reduce([seg(p, a, b), seg(p, b, c), seg(p, c, a)])
    return np.where(point_in_poly(p, np.array([a, b, c])), -d, d)


def face_texture(pos: np.ndarray, uv: np.ndarray, tv: np.ndarray, tt: np.ndarray, island: np.ndarray, vn: np.ndarray,
                 lm: dict[str, np.ndarray], margins: dict, lips: np.ndarray, lips_poly: np.ndarray):
    """the face's mask texture (FACE², RGBA8): two boxes of hm08's UV space at about 0.25-0.35 mm a texel, the lids'
    islands above and the face's part of the head below (the atlas's 1024² gives the lids 1.8 mm a texel: no liner
    fits); the boxes' places for the shader"""
    # the cheeks' apples: 8 mm out from under the lower lid's middle, a quarter of the way up from the nose's wing to
    # the lower lid (the round of the cheek a smile lifts), on the skin
    lm = dict(lm)
    for s in ("l", "r"):
        ax_ = lm[f"lid-lower-{s}"][0] + np.sign(lm[f"lid-lower-{s}"][0]) * 0.008
        ay_ = 0.75 * lm[f"nose-wing-{s}"][1] + 0.25 * lm[f"lid-lower-{s}"][1]
        cand = np.nonzero((np.abs(pos[:, 0] - ax_) < 0.004) & (np.abs(pos[:, 1] - ay_) < 0.004))[0]
        lm[f"apple-{s}"] = pos[cand[np.argmax(pos[cand, 2])]]
    c = pos[tv].mean(1)
    face_box = (np.abs(c[:, 0]) < 0.075) & (c[:, 1] > 1.44) & (c[:, 1] < 1.6) & (c[:, 2] > 0.09)
    eyes = sum(np.linalg.norm(c - mg[2], axis=1) < 0.02 for mg in margins.values()) > 0
    head = np.bincount(island[face_box]).argmax()
    lid_isl = [k for k in np.unique(island[eyes]) if k != head and (island == k).sum() < 0.5 * (island == head).sum()]
    # the head's face part: the triangles near the face's landmarks, so the box is the face's, not the whole head's
    f_sel = (island == head) & face_box
    e_sel = np.isin(island, lid_isl)
    boxes = []
    for sel in (e_sel, f_sel):
        q = uv[tt[sel]].reshape(-1, 2)
        lo, hi = q.min(0) - 0.002, q.max(0) + 0.002
        boxes.append((sel, lo, hi))
    # rows by each box's height in metres (so both get about the same texels a mm up and down)
    h = [(hi[1] - lo[1]) * np.median(np.sqrt(area3(pos, tv[sel]) / np.maximum(area2(uv, tt[sel]), 1e-12)))
         for sel, lo, hi in boxes]
    split = h[0] / (h[0] + h[1])
    vr = [(1 - split, 1.0), (0.0, 1 - split)]
    img = np.zeros((FACE, FACE, 4))
    inside = np.zeros((FACE, FACE), bool)
    places, px = [], []
    for (sel, lo, hi), (v0, v1) in zip(boxes, vr):
        uv2 = np.empty_like(uv)
        uv2[:, 0] = (uv[:, 0] - lo[0]) / (hi[0] - lo[0])
        uv2[:, 1] = v0 + (uv[:, 1] - lo[1]) / (hi[1] - lo[1]) * (v1 - v0)
        # every triangle in the box is drawn (the masks only on the chosen), so padding never spills onto another
        # island's texels there
        cu = uv2[tt].mean(1)
        idx = np.nonzero(sel | ((cu[:, 0] > -0.02) & (cu[:, 0] < 1.02) & (cu[:, 1] > v0 - 0.02) & (cu[:, 1] < v1 + 0.02)))[0]
        owner, bw = rasterise(pos, uv2, tv[idx], tt[idx], FACE)
        ok = owner >= 0
        rows = np.arange(FACE)
        band = ((1 - (rows + 0.5) / FACE) >= v0) & ((1 - (rows + 0.5) / FACE) <= v1)
        ok &= band[:, None]
        ys, xs = np.nonzero(ok)
        o = idx[owner[ys, xs]]
        w = bw[ys, xs]
        P = (w[:, :, None] * pos[tv[o]]).sum(1)
        Nv = (w[:, :, None] * vn[tv[o]]).sum(1)
        Nv /= np.maximum(np.linalg.norm(Nv, axis=1, keepdims=True), 1e-12)
        vals = face_masks(P, Nv, island[o], head, lm, margins, lips, lips_poly) * sel[o][:, None]
        img[ys, xs] = vals
        px.append((P, Nv, vals))
        inside |= ok
        places.append({"uv": [round(float(v), 6) for v in (*lo, *hi)], "v": [round(v0, 6), round(v1, 6)]})
    img = pad(img, inside, 6)
    return img, places, px


def area3(pos: np.ndarray, tv: np.ndarray) -> np.ndarray:
    return 0.5 * np.linalg.norm(np.cross(pos[tv[:, 1]] - pos[tv[:, 0]], pos[tv[:, 2]] - pos[tv[:, 0]]), axis=1)


def area2(uv: np.ndarray, tt: np.ndarray) -> np.ndarray:
    e1, e2 = uv[tt[:, 1]] - uv[tt[:, 0]], uv[tt[:, 2]] - uv[tt[:, 0]]
    return 0.5 * np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0])


# ---- the detail tiles ---------------------------------------------------------------------------------------------
TILE = 512
TILE_M = 0.04
FRECKLE_M = 0.2


def periodic_noise(rng: np.random.Generator, n: int, cycles: float, power: float = 2.0) -> np.ndarray:
    """seamless noise: white noise low-passed in the frequency domain (a period of n texels), -1..1"""
    f = np.fft.fftfreq(n) * n
    k = np.sqrt(f[:, None] ** 2 + f[None, :] ** 2)
    amp = 1 / (1 + (k / cycles) ** power)
    amp[0, 0] = 0
    v = np.real(np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * amp))
    return v / np.abs(v).max()


def jittered(rng: np.random.Generator, n: int, spacing: float, jitter: float = 0.45) -> np.ndarray:
    k = max(1, int(round(n / spacing)))
    g = np.stack(np.meshgrid(np.arange(k), np.arange(k)), -1).reshape(-1, 2) + 0.5
    return ((g + rng.uniform(-jitter, jitter, g.shape)) * (n / k)) % n


def worley(pts: np.ndarray, n: int, stretch: tuple[float, float] = (1.0, 1.0)):
    """the nearest two points' distances (texels, in the stretched frame) and the nearest's index, seamlessly"""
    sx, sy = stretch
    box = np.array([n / sx, n / sy])
    tree = cKDTree((pts / np.array([sx, sy])) % box, boxsize=box)
    yy, xx = np.mgrid[0:n, 0:n] + 0.5
    q = np.stack([xx.ravel() / sx, yy.ravel() / sy], 1) % box
    d, i = tree.query(q, k=2)
    return d[:, 0].reshape(n, n), d[:, 1].reshape(n, n), i[:, 0].reshape(n, n)


def detail_tiles(seed: int = 7) -> tuple[np.ndarray, np.ndarray, dict]:
    """two seamless 512² tiles over TILE_M (4 cm; 0.078 mm a texel): -n (RG young normal, BA old) and -c (R young
    cavity, G old cavity, B roughness noise, A the mark field, read at FRECKLE_M)"""
    rng = np.random.default_rng(seed)
    n = TILE
    # pores: one set of openings, wider and deeper with age (as drawn, young 0.23-0.47 mm across, old up to 0.7)
    pp = jittered(rng, n, 22)
    d1, _, ip = worley(pp, n)
    r0 = rng.uniform(1.5, 3.0, len(pp))
    deep = rng.uniform(0.5, 1.0, len(pp))
    pores_y = deep[ip] * np.exp(-(d1 / r0[ip]) ** 2)
    pores_o = deep[ip] ** 0.7 * np.exp(-(d1 / (1.5 * r0[ip])) ** 2)
    # the surface's fine furrows: a cell network (1.1 mm as drawn, young), stretched and deeper with age, long lines
    # (each edge's depth varies along the network by a noise, so no cell reads as a tile of mud)
    vary = 0.35 + 0.65 * (0.5 + 0.5 * periodic_noise(rng, n, 24))
    f1, f2, _ = worley(jittered(rng, n, 14, 0.5), n)
    furrow_y = vary * np.exp(-((f2 - f1) / 1.1) ** 2)
    g1, g2, _ = worley(jittered(rng, n, 20, 0.5), n, (1.8, 1.0))
    furrow_o = vary * np.exp(-((g2 - g1) / 1.5) ** 2)
    l1, l2, _ = worley(jittered(rng, n, 40), n, (5.0, 1.0))
    lines_o = (0.5 + 0.5 * periodic_noise(rng, n, 6)) * np.exp(-((l2 - l1) / 1.2) ** 2)
    grain = periodic_noise(rng, n, 60)
    h_y = -1.0 * pores_y - 0.16 * furrow_y + 0.06 * grain
    h_o = -1.3 * pores_o - 0.4 * furrow_o - 0.35 * lines_o + 0.12 * grain

    def normal(h: np.ndarray, s: float) -> np.ndarray:
        # (image rows go down v: the normal's y is +dh/drow)
        dx = 0.5 * (np.roll(h, -1, 1) - np.roll(h, 1, 1))
        dy = 0.5 * (np.roll(h, -1, 0) - np.roll(h, 1, 0))
        v = np.stack([-s * dx, s * dy, np.ones_like(h)], -1)
        return v / np.linalg.norm(v, axis=-1, keepdims=True)

    ny, no = normal(h_y, 1.2), normal(h_o, 1.2)
    cav_y = np.clip(-h_y / 1.1, 0, 1)
    cav_o = np.clip(-h_o / 1.6, 0, 1)
    rough = 0.5 + 0.5 * periodic_noise(rng, n, 3)
    # marks (freckles, age spots): soft spots, each with its own rank, so a density shows the lowest-ranked first
    sp = jittered(rng, n, 24, 0.5)
    rad = rng.uniform(3, 9, len(sp))
    rank = rng.uniform(0.05, 1.0, len(sp))
    tree = cKDTree(sp, boxsize=n)
    yy, xx = np.mgrid[0:n, 0:n] + 0.5
    dd, ii = tree.query(np.stack([xx.ravel(), yy.ravel()], 1), k=4)
    marks = ((1 - rank[ii]) * np.exp(-(dd / rad[ii]) ** 2)).max(1).reshape(n, n)
    enc = lambda v: np.clip(np.round(128 + 127 * v), 1, 255).astype(np.uint8)  # noqa: E731
    tile_n = np.concatenate([enc(ny[..., :2]), enc(no[..., :2])], -1)
    tile_c = (np.clip(np.stack([cav_y, cav_o, rough, marks], -1), 0, 1) * 255).round().astype(np.uint8)
    stats = {"tileMetres": TILE_M, "freckleMetres": FRECKLE_M, "texelMm": round(TILE_M / n * 1000, 4),
             "pores": len(pp), "slopeP99": [round(float(np.percentile(np.linalg.norm(v[..., :2] / v[..., 2:], axis=-1), 99)), 3) for v in (ny, no)]}
    return tile_n, tile_c, stats


# ---- the subsurface table (Penner's pre-integrated skin) ----------------------------------------------------------------
SSS_VAR = np.array([0.0064, 0.0484, 0.187, 0.567, 1.99, 7.41])  # mm²: d'Eon and Luebke's six Gaussians
SSS_W = np.array([[0.233, 0.455, 0.649], [0.100, 0.336, 0.344], [0.118, 0.198, 0.0], [0.113, 0.007, 0.007],
                  [0.358, 0.004, 0.0], [0.078, 0.0, 0.0]])
SSS_KMAX = 1.0  # 1/mm at the table's top row; rows go as √(curvature / KMAX)


def sss_table(nx: int = 128, ny: int = 64) -> np.ndarray:
    """the diffuse light, per channel, on a ring of radius r lit at angle θ: ∫ max(cos(θ+x), 0) R(2r sin(x/2)) dx
    over ∫ R(...) dx; x: cos θ from -1 to 1, y: √(κ/KMAX). Each Gaussian is weighed as a profile across the ring (1D):
    the 2D profile's ring integral gives the narrowest lobe ~20 times the widest's say, and the red's wide lobes (1.4
    and 2.7 mm) all but vanish"""
    cos_t = np.linspace(-1, 1, nx)
    theta = np.arccos(cos_t)
    out = np.zeros((ny, nx, 3))
    for j, yv in enumerate(np.linspace(0, 1, ny)):
        kappa = max(SSS_KMAX * yv * yv, 1e-4)
        r = 1 / kappa
        smax = min(np.pi * r, 18.0)
        s = np.linspace(-smax, smax, 3001)
        x = s / r
        d = 2 * r * np.sin(np.abs(x) / 2)
        prof = (SSS_W[None, :, :] * (np.exp(-d[:, None, None] ** 2 / (2 * SSS_VAR[None, :, None])) / np.sqrt(2 * np.pi * SSS_VAR[None, :, None]))).sum(1)
        light = np.clip(np.cos(theta[:, None] + x[None, :]), 0, None)
        out[j] = (light @ prof) / prof.sum(0)
    return out


# the even template's smooth part: a blur this wide (metres) on the body's island and on the head's
EVEN_SMOOTH_M = {"body": 0.08, "head": 0.03}
# what of the melanin's rest is kept: darker by this many of the mottle's robust deviations (a soft knee): the areolae,
# the navel and the groin stand far clear; the paintings' stray dark marks, a mole's worth, do not
EVEN_KNEE = (6.0, 10.0)


def even_template(T: list[np.ndarray], inside: np.ndarray, ys: np.ndarray, xs: np.ndarray, isl_px: np.ndarray,
                  P: np.ndarray, Nrm: np.ndarray, M: dict[str, np.ndarray], islands_mpu: dict[int, float],
                  body_isl: int, head_isl: int, n: int) -> tuple[list[np.ndarray], dict]:
    """the template's offsets (N² images) without the mottling: on the body's and the head's islands the smooth part
    plus what of the melanin's rest is darker by well clear of the mottle's spread (a soft knee, EVEN_KNEE robust
    deviations: a nipple's areola, the navel's shadow, a crease; the lighter patches are the mottling, gone), the
    redness's rest gone, the named features kept whole; every other island as it is"""
    isl_img = np.full((n, n), -1, np.int64)
    isl_img[ys, xs] = isl_px
    # the features kept whole (per texel): the face's lips, nose, ears and lids, and the nipples (the chest's two
    # strongest dark spots in the template's own melanin offset)
    keep = np.clip(np.maximum.reduce([M["lips"], M["nose"], M["ear"].astype(float), M["lids"]]), 0, 1)
    tx_px = T[0][ys, xs]
    chest = (P[:, 1] > 1.12) & (P[:, 1] < 1.42) & (np.abs(P[:, 0]) > 0.03) & (np.abs(P[:, 0]) < 0.17) & (Nrm[:, 2] > 0.4) \
        & (isl_px == body_isl)
    nipples = []
    for side in (1, -1):
        sel = np.nonzero(chest & (np.sign(P[:, 0]) == side))[0]
        if len(sel):
            at = sel[np.argmax(tx_px[sel])]
            nipples.append([round(float(v), 4) for v in P[at]])
            keep = np.maximum(keep, smoothstep(0.013, 0.007, np.linalg.norm(P - P[at], axis=1)))
    K = np.zeros((n, n))
    K[ys, xs] = keep
    out = [t.copy() for t in T]
    stats = {"nipples": nipples}
    for name, k in (("body", body_isl), ("head", head_isl)):
        m = (isl_img == k).astype(float)
        sig = EVEN_SMOOTH_M[name] / (islands_mpu[k] / n)
        wm = ndimage.gaussian_filter(m, sig)
        on = m > 0
        st = {"sigmaTexels": round(float(sig), 1)}
        for c, t in enumerate(T):
            S = ndimage.gaussian_filter(t * m, sig) / np.maximum(wm, 1e-6)
            R = t - S
            r = R[on]
            dev = 1.4826 * float(np.median(np.abs(r - np.median(r))))
            C = np.maximum(R, 0) * smoothstep(EVEN_KNEE[0] * dev, EVEN_KNEE[1] * dev, R) if c == 0 else 0 * R
            even = S + C
            out[c] = np.where(on, K * t + (1 - K) * even, out[c])
            st["xy"[c]] = {"spread": round(dev, 4), "removedRms": round(float(np.sqrt(np.mean((t - out[c])[on] ** 2))), 4)}
        stats[name] = st
    return out, stats


def main() -> None:
    t0 = time.time()
    DOCS.mkdir(parents=True, exist_ok=True)
    report: dict = {"tool": "tools/human/skin.py"}

    # ---- the fit: every MakeHuman skin's torso tone, and the two anchors
    files = skin_files()
    tones = []
    for name, f in files:
        a = np.asarray(Image.open(f).convert("RGB").resize((512, 512), Image.BILINEAR), float)[60:300, 20:300].reshape(-1, 3)
        tones.append((name, np.median(a, 0) / 255))
    tones += [("anchor: very fair", np.array([238, 208, 192]) / 255), ("anchor: very deep", np.array([62, 40, 30]) / 255)]
    consts, reached = fit(tones)
    print(f"skin: fitted {consts}; worst dE {max(r['dE'] for r in reached):.1f}, median {np.median([r['dE'] for r in reached]):.1f}")
    report["fit"] = {"constants": consts, "tones": reached}
    beta_of = {r["skin"]: r["beta"] for r in reached}

    # ---- the LUT: x ln Cm, y ln Ch, z beta; RGBA8 sRGB, x fastest
    gx = np.linspace(0, 1, NX)
    gy = np.linspace(0, 1, NY)
    gz = np.linspace(0, 1, NZ)
    Z, Y, X = np.meshgrid(gz, gy, gx, indexing="ij")
    lut = srgb(reflectance(cm_of(X), ch_of(Y), Z, consts))
    lut8 = np.concatenate([np.round(lut * 255), np.full(lut.shape[:-1] + (1,), 255)], -1).astype(np.uint8)
    (PACK / "skin-lut.bin").write_bytes(lut8.tobytes())

    # the melanin curve: DNA melanin to x, lightness in even steps (at the DNA's middle hemoglobin, beta 0.4)
    y_mid = float(y_of_ch(np.sqrt(CH_DNA[0] * CH_DNA[1])))
    fine = np.linspace(0, 1, 513)
    Lstar = lab(srgb(reflectance(cm_of(fine), ch_of(y_mid), 0.4, consts)))[:, 0]
    s = (Lstar[0] - Lstar) / (Lstar[0] - Lstar[-1])
    s = np.maximum.accumulate(s)
    curve = np.interp(np.linspace(0, 1, 33), s, fine)
    report["melaninCurve"] = {"lightness": [round(float(Lstar[0]), 1), round(float(Lstar[-1]), 1)]}

    # ---- hm08's body in UV, 1024²
    N = 1024
    base = read_base(PACK / "base.bin")
    pos = base["pos"].astype(np.float64)
    uv = base["uv"].astype(np.float64)
    lm = {r["id"]: pos[r["vertex"]] for r in json.loads(LANDMARKS.read_text())["landmarks"]}
    tv, tt = [], []
    for f, ft in zip(base["faces"], base["faceUv"]):
        tv += [[f[0], f[1], f[2]]] + ([[f[0], f[2], f[3]]] if len(f) == 4 else [])
        tt += [[ft[0], ft[1], ft[2]]] + ([[ft[0], ft[2], ft[3]]] if len(f) == 4 else [])
    tv, tt = np.array(tv), np.array(tt)
    island = islands(tt, len(uv))
    # each island's metres per UV unit (the median over its triangles of √(area in metres / area in UV))
    a3 = 0.5 * np.linalg.norm(np.cross(pos[tv[:, 1]] - pos[tv[:, 0]], pos[tv[:, 2]] - pos[tv[:, 0]]), axis=1)
    e1, e2 = uv[tt[:, 1]] - uv[tt[:, 0]], uv[tt[:, 2]] - uv[tt[:, 0]]
    a2 = 0.5 * np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0])
    scale = np.sqrt(a3 / np.maximum(a2, 1e-12))
    owner, bw = rasterise(pos, uv, tv, tt, N)
    inside = owner >= 0
    ys, xs = np.nonzero(inside)
    o = owner[ys, xs]
    P = (bw[ys, xs, :, None] * pos[tv[o]]).sum(1)
    fn = np.cross(pos[tv[o, 1]] - pos[tv[o, 0]], pos[tv[o, 2]] - pos[tv[o, 0]])
    Nrm = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    isl_px = island[o]
    isl_stats = []
    for k in range(island.max() + 1):
        sel = island == k
        texels = int((isl_px == k).sum())
        if texels == 0:
            continue
        c = pos[tv[sel]].mean((0, 1))
        isl_stats.append({"island": k, "triangles": int(sel.sum()), "texels": texels,
                          "metresPerUv": round(float(np.median(scale[sel])), 4), "centre": [round(float(v), 3) for v in c]})
    print(f"skin: {len(tv)} triangles, {len(isl_stats)} UV islands, {inside.sum()} texels ({inside.mean() * 100:.0f}% of 1024²); "
          f"{time.time() - t0:.1f} s")
    M = masks(P, Nrm, lm)
    # the face's lines: the lips' vermilion border (hm08's edge loop through the bows' peaks) and the lids' margins
    lmv = {r["id"]: r["vertex"] for r in json.loads(LANDMARKS.read_text())["landmarks"]}
    vn = vertex_normals(pos, tv)
    loop = vermilion_loop(base["faces"], pos, lmv)
    lips_pts = densify(pos[loop], 0.0002, True)
    margins = {s: lid_margins(pos, vn, tv, lm, s) for s in ("l", "r")}

    # ---- the template: each skin inverted through the model at its own beta, against its own torso
    dx_all, dy_all, used, female = [], [], [], []
    for name, f in files:
        img = np.asarray(Image.open(f).convert("RGB").resize((N, N), Image.BILINEAR), float) / 255
        c = img[ys, xs]
        beta = beta_of[name]
        g = np.linspace(0, 1, 160)
        GY, GX = np.meshgrid(g, g, indexing="ij")
        grid = lab(srgb(reflectance(cm_of(GX), ch_of(GY), beta, consts))).reshape(-1, 3)
        dist, at = cKDTree(grid).query(lab(c))
        px_x, px_y = GX.ravel()[at], GY.ravel()[at]
        ok = (dist < 6.0) & ~M["hair"] & ~M["brows"]
        if name.endswith("_male") or name.endswith("_male2"):
            ok &= ~M["beard"]
        ref = M["torso"] & ok
        rx, ry = np.median(px_x[ref]), np.median(px_y[ref])
        dx = np.full(len(P), np.nan, np.float32)
        dy = np.full(len(P), np.nan, np.float32)
        dx[ok], dy[ok] = px_x[ok] - rx, px_y[ok] - ry
        female.append(name.endswith("female") or name.endswith("female2"))
        dx_all.append(dx)
        dy_all.append(dy)
        used.append({"skin": name, "beta": beta, "torso": [round(float(rx), 3), round(float(ry), 3)],
                     "inverted": round(float(ok.mean()), 3), "medianDE": round(float(np.median(dist[ok])), 2)})
        print(f"  {name}: torso x {rx:.3f} y {ry:.3f}; {ok.mean() * 100:.0f}% of texels inverted, dE median {np.median(dist[ok]):.2f}")
    report["skins"] = used
    import warnings
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        dX = np.nanmedian(np.array(dx_all), 0)
        dY = np.nanmedian(np.array(dy_all), 0)
        fem = np.array(female)
        fX = np.nanmedian(np.array(dx_all)[fem], 0)
        fY = np.nanmedian(np.array(dy_all)[fem], 0)
    # the beard's shadow is masked on the men's skins: in it and for 2 cm round it (in metres, so across seams too) the
    # women's median takes over
    d_beard, _ = cKDTree(P[M["beard"]]).query(P, distance_upper_bound=0.05)
    wf = smoothstep(0.02, 0.0, np.minimum(d_beard, 0.05)) * ~np.isnan(fX)
    dX = np.where(wf > 0, wf * np.nan_to_num(fX) + (1 - wf) * np.nan_to_num(dX, nan=0.0), dX)
    dY = np.where(wf > 0, wf * np.nan_to_num(fY) + (1 - wf) * np.nan_to_num(dY, nan=0.0), dY)
    known = ~np.isnan(dX)
    del dx_all, dy_all

    def to_img(v: np.ndarray) -> np.ndarray:
        out = np.zeros((N, N))
        out[ys, xs] = v
        return out

    # the painted hair and brows, and a margin past them (their edges are soft in the paintings), are filled over the
    # mesh; the known blend into the fill over 8 texels
    hb = np.zeros((N, N), bool)
    hb[ys, xs] = M["hair"] | M["brows"]
    margin = ndimage.distance_transform_edt(~hb)[ys, xs]
    ok = known & (margin > 10)
    blend = smoothstep(10, 18, margin) * ok
    dX = np.nan_to_num(dX)
    dY = np.nan_to_num(dY)
    # a bald scalp is the forehead's skin: the fill pulled toward the forehead's median
    fh = ok & (M["forehead"] > 0.5)
    cx, cy = float(np.median(dX[fh])), float(np.median(dY[fh]))
    vx = blend * dX + (1 - blend) * mesh_fill(dX, ok, o, bw[ys, xs], tv, len(pos), cx, 0.05)
    vy = blend * dY + (1 - blend) * mesh_fill(dY, ok, o, bw[ys, xs], tv, len(pos), cy, 0.05)
    # low-pass (σ 1.5 texels: ~1.5 mm on the face, ~3 mm on the body), within the islands
    wgt = ndimage.gaussian_filter(inside.astype(float), 1.5)
    tx = np.where(inside, ndimage.gaussian_filter(to_img(vx), 1.5) / np.maximum(wgt, 1e-6), 0)
    ty = np.where(inside, ndimage.gaussian_filter(to_img(vy), 1.5) / np.maximum(wgt, 1e-6), 0)

    # the lips' border: the skins paint the lips as soft ovals; past hm08's vermilion border (5 mm out) the offsets are
    # filled from the skin round about, so the lips' colour stops at the border
    head_isl = int(np.bincount(isl_px[M["face"]]).argmax())
    Nt = (bw[ys, xs, :, None] * vn[tv[o]]).sum(1)
    near_m = (isl_px == head_isl) & (np.linalg.norm(P - lm["stomion"], axis=1) < 0.045) & (Nt[:, 2] > 0)
    d_l = np.full(len(P), np.inf)
    d_l[near_m] = cKDTree(lips_pts).query(P[near_m])[0]
    ins_l = np.zeros(len(P), bool)
    ins_l[near_m] = point_in_poly(P[near_m, :2], pos[loop][:, :2])
    band = near_m & ~ins_l & (d_l < 0.005)
    free = band | (near_m & ins_l)
    for img_ in (tx, ty):
        v_ = img_[ys, xs]
        filled = mesh_fill(v_, ~free, o, bw[ys, xs], tv, len(pos))
        img_[ys[band], xs[band]] = filled[band]
    report["lips"] = {"loop": len(loop), "band": int(band.sum()), "inside": int((near_m & ins_l).sum())}
    # the face's own offset (the cheeks and forehead against the torso): a tone picked from a face's picture is the
    # body's base tone at this offset
    fz = (M["cheeks"] > 0.5) | (M["forehead"] > 0.5)
    face_off = [round(float(np.median(tx[ys[fz], xs[fz]])), 4), round(float(np.median(ty[ys[fz], xs[fz]])), 4)]

    # the even template: the same offsets without the mottling (the DNA's unevenTone false)
    mpu = {s_["island"]: s_["metresPerUv"] for s_ in isl_stats}
    body_isl = int(np.bincount(isl_px[M["torso"]]).argmax())
    (ex, ey), report["even"] = even_template([tx, ty], inside, ys, xs, isl_px, P, Nrm, M, mpu, body_isl, head_isl, N)

    # pores and roughness by zone
    # (the lips: hm08's vermilion, 1 mm soft, in place of the ellipse round the mouth: no pores, smoother)
    verm = np.zeros(len(P))
    verm[near_m] = smoothstep(0.0005, -0.0005, np.where(ins_l[near_m], -d_l[near_m], d_l[near_m]))
    pores = np.clip(0.25 + 0.65 * M["nose"] + 0.35 * M["cheeks"] + 0.1 * M["forehead"] + 0.25 * M["chin"]
                    - 0.35 * M["lids"], 0, 1) * (1 - verm)
    rough = -0.22 * verm - 0.07 * np.clip(M["nose"] + M["forehead"], 0, 1) + 0.04 * (1 - M["face"])
    tB, tA = to_img(pores), to_img(rough)
    RANGE = 0.5
    tex = np.stack([tx / RANGE, ty / RANGE, tB * 2 - 1, tA / 0.25], -1)
    tex = pad(tex, inside, 8)
    enc = np.clip(np.round(128 + 127 * tex), 1, 255).astype(np.uint8)
    Image.fromarray(enc, "RGBA").save(PACK / "skin-template.png", optimize=True)
    # (a whole template, its pores and roughness the template's: the shader takes it in the template's place, no texture
    # unit of its own)
    eimg = pad(np.stack([ex / RANGE, ey / RANGE, tB * 2 - 1, tA / 0.25], -1), inside, 8)
    Image.fromarray(np.clip(np.round(128 + 127 * eimg), 1, 255).astype(np.uint8), "RGBA").save(PACK / "skin-even.png", optimize=True)
    print(f"skin: even template {report['even']}; {time.time() - t0:.1f} s")
    report["template"] = {
        "dx": [round(float(np.percentile(tx[inside], q)), 3) for q in (1, 50, 99)],
        "dy": [round(float(np.percentile(ty[inside], q)), 3) for q in (1, 50, 99)],
        "clipped": round(float((np.abs(np.stack([tx, ty])[:, inside]) > RANGE).mean()), 4),
        "known": round(float(known.mean()), 3), "filled": round(float(1 - ok.mean()), 3)}
    print(f"skin: template dx {report['template']['dx']}, dy {report['template']['dy']} (1/50/99 %), "
          f"{report['template']['clipped'] * 100:.2f}% clipped; {time.time() - t0:.1f} s")

    # ---- the zones (256²): R sun exposure (freckles, age spots), G thin skin's redness with age, B the lips
    upper = smoothstep(1.2, 1.32, P[:, 1])
    arms = smoothstep(0.17, 0.24, np.abs(P[:, 0])) * smoothstep(0.75, 0.9, P[:, 1])
    sun = np.clip(np.maximum.reduce([M["head"] * (1 - 0.3 * M["hair"]), upper * np.clip(Nrm[:, 1] * 2 + 0.6, 0, 1) * 0.8,
                                     arms * 0.75, 0.15 + 0 * P[:, 0]]), 0, 1)
    thin = np.clip(0.8 * M["cheeks"] + M["nose"] + 0.4 * M["chin"] + 0.25 * M["forehead"], 0, 1)
    Z = 256
    # B the foundation's place (the face, fading at the jaw, the hairline and the sides), A the blemishes' (the face,
    # less on the upper chest, back and shoulders)
    ear_z = 0.5 * (lm["ear-top-l"][2] + lm["ear-top-r"][2])
    found = np.where(M["head"] & ~M["ear"] & ~M["hair"], 1.0, 0.0) * smoothstep(0.0, 0.025, P[:, 2] - (ear_z + 0.01)) \
        * (1 - 0.6 * M["brows"]) * smoothstep(lm["menton"][1] - 0.025, lm["menton"][1] + 0.005, P[:, 1])
    torso_up = smoothstep(1.18, 1.3, P[:, 1]) * (P[:, 1] < 1.42) * smoothstep(0.24, 0.16, np.abs(P[:, 0]))
    blem = np.maximum(found, 0.45 * torso_up)
    zimg = np.stack([to_img(sun), to_img(thin), to_img(found), to_img(blem)], -1)
    zimg = pad(zimg, inside, 16)
    zw = ndimage.uniform_filter(inside.astype(float), 4)[::4, ::4]
    zsmall = np.stack([ndimage.uniform_filter(zimg[..., c], 4)[::4, ::4] for c in range(4)], -1) / np.maximum(zw, 1e-6)[..., None]
    zsmall = np.where((zw > 0)[..., None], zsmall, 0)
    zsmall = np.stack([ndimage.gaussian_filter(zsmall[..., c], 1.0) for c in range(4)], -1)
    Image.fromarray((np.clip(zsmall, 0, 1) * 255).round().astype(np.uint8), "RGBA").save(PACK / "skin-zones.png", optimize=True)

    # ---- the face's masks (FACE²): the lids' islands and the face's part of the head, finer than the atlas
    face_img, face_places, face_px = face_texture(pos, uv, tv, tt, island, vn, lm, margins, lips_pts, pos[loop])
    Image.fromarray((face_img * 255).round().astype(np.uint8), "RGBA").save(PACK / "skin-face.png", optimize=True)
    report["face"] = {"boxes": face_places, "coverage": [round(float((face_img[..., k] > 0.5).mean()), 4) for k in range(4)]}
    print(f"skin: face masks {face_places}; {time.time() - t0:.1f} s")

    # ---- the detail tiles and the subsurface table
    tile_n, tile_c, tile_stats = detail_tiles()
    Image.fromarray(tile_n, "RGBA").save(PACK / "skin-detail-n.png", optimize=True)
    Image.fromarray(tile_c, "RGBA").save(PACK / "skin-detail-c.png", optimize=True)
    sss = sss_table()
    sss8 = np.concatenate([np.round(encode(sss) * 255), np.full(sss.shape[:-1] + (1,), 255)], -1).astype(np.uint8)
    (PACK / "skin-sss.bin").write_bytes(sss8.tobytes())
    report["detail"] = tile_stats
    report["sss"] = {"wrapAtGrazing": [round(float(v), 3) for v in sss[-1, sss.shape[1] // 2]],
                     "flat": [round(float(v), 3) for v in sss[0, -1]]}
    print(f"skin: detail tiles {tile_stats}; sss at κ max, cos 0: {report['sss']['wrapAtGrazing']}; {time.time() - t0:.1f} s")

    manifest = {
        "version": 1,
        "tool": "tools/human/skin.py",
        "about": "Phase 7's skin (ADR-0011): a spectral melanin x hemoglobin LUT, a shared template in hm08's UV space, "
                 "detail tiles and a pre-integrated subsurface table.",
        "lut": {"file": "skin-lut.bin", "size": [NX, NY, NZ], "format": "rgba8-srgb, x fastest",
                "cm": list(CM_RANGE), "ch": list(CH_RANGE)},
        "dna": {"melaninCurve": [round(float(v), 5) for v in curve],
                "hemoglobin": [round(float(y_of_ch(CH_DNA[0])), 5), round(float(y_of_ch(CH_DNA[1])), 5)],
                "faceOffset": face_off},
        "template": {"file": "skin-template.png", "size": N, "range": RANGE, "roughRange": 0.25,
                     "channels": "R melanin offset (x), G hemoglobin offset (y): 128 + 127 v/range; B pores 0..1; A roughness offset"},
        "even": {"file": "skin-even.png", "size": N,
                 "channels": "as the template's: R, G its melanin and hemoglobin offsets without the mottling; B, A the template's own"},
        "zones": {"file": "skin-zones.png", "size": 256,
                  "channels": "R sun exposure, G thin skin (redness with age), B the foundation's place (the face), A the blemishes'"},
        "face": {"file": "skin-face.png", "size": FACE, "boxes": face_places,
                 "channels": "R eyeshadow, G eyeliner, B blush, A the lips' vermilion",
                 "about": "each box maps hm08's UV rectangle uv [u0, v0, u1, v1] onto the texture's u 0..1 and v [v0, v1]"},
        "detail": {"normal": "skin-detail-n.png", "cavity": "skin-detail-c.png", "size": TILE, "tileMetres": TILE_M,
                   "freckleMetres": FRECKLE_M,
                   "channels": "-n: RG young normal, BA old (128 + 127 v); -c: R young cavity, G old, B roughness noise, A marks"},
        "sss": {"file": "skin-sss.bin", "size": [128, 64], "format": "rgba8-srgb", "kappaMaxPerMm": SSS_KMAX,
                "axes": "x cos θ -1..1, y √(κ/κmax)"},
        "islands": isl_stats,
        "constants": consts,
        "files": {f: {"sources": ["makehuman-system-assets"]} for f in ("skin-lut.bin", "skin-template.png", "skin.json")},
    }
    manifest["files"]["skin-even.png"] = {"sources": ["makehuman-system-assets"]}
    for f in ("skin-zones.png", "skin-face.png", "skin-detail-n.png", "skin-detail-c.png", "skin-sss.bin"):
        manifest["files"][f] = {"sources": ["adam"]}
    for f in ("skin-lut.bin", "skin-template.png", "skin-even.png", "skin-zones.png", "skin-face.png", "skin-detail-n.png", "skin-detail-c.png", "skin-sss.bin"):
        raw = (PACK / f).read_bytes()
        manifest["files"][f].update({"bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()})
    (PACK / "skin.json").write_text(json.dumps(manifest, indent=2) + "\n")

    # ---- pictures
    font = ImageFont.load_default()
    # the LUT: each beta's slice, melanin across, hemoglobin down
    sl = [Image.fromarray(lut8[k, ::-1, :, :3]).resize((192, 192), Image.NEAREST) for k in range(NZ)]
    sheet = Image.new("RGB", (NZ * 196, 216), (24, 24, 24))
    for k, im in enumerate(sl):
        sheet.paste(im, (k * 196, 20))
        ImageDraw.Draw(sheet).text((k * 196 + 4, 4), f"pheomelanin {gz[k]:.2f}", fill=(230, 230, 230), font=font)
    sheet.save(DOCS / "skin-lut.png", optimize=True)
    # the template's offsets, and the albedo it makes at six tones
    def albedo(m: float, h: float, r: float) -> np.ndarray:
        x0 = float(np.interp(m, np.linspace(0, 1, 33), curve))
        y0 = float(np.interp(h, [0, 1], [y_of_ch(CH_DNA[0]), y_of_ch(CH_DNA[1])]))
        X_ = np.clip(x0 + tx[inside], 0, 1)
        Y_ = np.clip(y0 + ty[inside], 0, 1)
        out = np.zeros((N, N, 3))
        out[inside] = srgb(reflectance(cm_of(X_), ch_of(Y_), r, consts))
        return out
    tiles = []
    for m, h, r in ((0.08, 0.5, 0.4), (0.3, 0.5, 0.5), (0.5, 0.5, 0.4), (0.7, 0.5, 0.3), (0.85, 0.5, 0.2), (0.97, 0.5, 0.2)):
        im = Image.fromarray((albedo(m, h, r) * 255).astype(np.uint8)).resize((384, 384), Image.LANCZOS)
        ImageDraw.Draw(im).text((4, 4), f"melanin {m}  hemoglobin {h}  pheo {r}", fill=(255, 255, 255), font=font)
        tiles.append(im)
    off = lambda v: Image.fromarray((np.clip(0.5 + v, 0, 1) * 255).astype(np.uint8)).resize((384, 384), Image.LANCZOS)  # noqa: E731
    tiles += [off(tx), off(ty)]
    sheet = Image.new("RGB", (4 * 384, 2 * 384), (24, 24, 24))
    for k, im in enumerate(tiles):
        sheet.paste(im, ((k % 4) * 384, (k // 4) * 384))
    ImageDraw.Draw(sheet).text((2 * 384 + 4, 384 + 4), "melanin offset (grey = 0)", fill=(255, 255, 0), font=font)
    ImageDraw.Draw(sheet).text((3 * 384 + 4, 384 + 4), "hemoglobin offset", fill=(255, 255, 0), font=font)
    sheet.save(DOCS / "skin-template.png", optimize=True)
    # the even template against the template's own, at three deep tones (the torso and the head)
    def albedo2(m: float, h: float, r: float, ox: np.ndarray, oy: np.ndarray) -> np.ndarray:
        x0 = float(np.interp(m, np.linspace(0, 1, 33), curve))
        y0 = float(np.interp(h, [0, 1], [y_of_ch(CH_DNA[0]), y_of_ch(CH_DNA[1])]))
        out = np.zeros((N, N, 3))
        out[inside] = srgb(reflectance(cm_of(np.clip(x0 + ox[inside], 0, 1)), ch_of(np.clip(y0 + oy[inside], 0, 1)), r, consts))
        return out
    tiles = []
    for m, h, r in ((0.5, 0.5, 0.4), (0.85, 0.5, 0.2), (0.97, 0.5, 0.2)):
        for lab_, (ox, oy) in (("uneven (the template)", (tx, ty)), ("even", (ex, ey))):
            im = Image.fromarray((albedo2(m, h, r, ox, oy) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS)
            ImageDraw.Draw(im).text((4, 4), f"melanin {m}: {lab_}", fill=(255, 255, 255), font=font)
            tiles.append(im)
    sheet = Image.new("RGB", (6 * 512, 512), (24, 24, 24))
    for k, im in enumerate(tiles):
        sheet.paste(im, (k * 512, 0))
    sheet.save(DOCS / "skin-even.png", optimize=True)
    # the masks over one skin, for checking
    ref = np.asarray(Image.open(files[0][1]).convert("RGB").resize((N, N)), float) / 255
    ov = ref.copy()
    for key, col in (("hair", (1, 0.2, 0.2)), ("brows", (0.2, 1, 0.2)), ("beard", (0.2, 0.4, 1)), ("torso", (1, 1, 0.2))):
        mm = to_img(M[key].astype(float)) > 0.5
        ov[mm] = 0.5 * ov[mm] + 0.5 * np.array(col)
    Image.fromarray((ov * 255).astype(np.uint8)).resize((768, 768), Image.LANCZOS).save(DOCS / "skin-masks.png", optimize=True)
    # the detail tiles (a 256² corner of each at 2×, shaded from the left), the zones, the subsurface table
    def shade(t: np.ndarray, k: int) -> np.ndarray:
        v = (t[..., 2 * k:2 * k + 2].astype(float) - 128) / 127
        z = np.sqrt(np.clip(1 - (v ** 2).sum(-1), 0, 1))
        return np.clip(0.55 + 0.45 * (v[..., 0] * -0.7 + v[..., 1] * 0.3 + z * 0.6 - 0.6) * 2.2, 0, 1)
    pics = [shade(tile_n, 0), shade(tile_n, 1), tile_c[..., 0] / 255, tile_c[..., 1] / 255, tile_c[..., 3] / 255]
    pics = [Image.fromarray((p[:256, :256] * 255).astype(np.uint8)).resize((384, 384), Image.NEAREST).convert("RGB") for p in pics]
    pics.append(Image.fromarray((np.clip(zsmall[..., :3], 0, 1) * 255).astype(np.uint8)).resize((384, 384), Image.LANCZOS))
    pics.append(Image.fromarray(sss8[::-1, :, :3]).resize((384, 384), Image.NEAREST))
    names = ["young normal (lit from the left)", "old normal", "young cavity", "old cavity", "marks (freckles)",
             "zones: R sun, G thin skin", "subsurface: cos θ across, curvature up"]
    sheet = Image.new("RGB", (4 * 384, 2 * 384), (24, 24, 24))
    for k, (im, nm) in enumerate(zip(pics, names)):
        sheet.paste(im, ((k % 4) * 384, (k // 4) * 384))
        ImageDraw.Draw(sheet).text(((k % 4) * 384 + 4, (k // 4) * 384 + 4), nm, fill=(255, 255, 0), font=font)
    sheet.save(DOCS / "skin-detail.png", optimize=True)
    # the face's masks from the front (8 px a mm): eyeshadow violet, liner black, blush pink, lips red
    k, x0, y1 = 8000, -0.075, 1.6
    W, H_ = int(0.15 * k), int(0.16 * k)
    zbuf = np.full((H_, W), -1.0)
    col = np.zeros((H_, W, 3))
    for Pp, Nn, vals in face_px:
        px_, py_ = ((Pp[:, 0] - x0) * k).astype(int), ((y1 - Pp[:, 1]) * k).astype(int)
        m = (px_ >= 0) & (px_ < W) & (py_ >= 0) & (py_ < H_) & (Nn[:, 2] > 0)
        order = np.argsort(Pp[m, 2])
        px_, py_, Pz, Nn_, vv = px_[m][order], py_[m][order], Pp[m, 2][order], Nn[m][order], vals[m][order]
        c = np.repeat((0.35 + 0.55 * Nn_[:, 2:3]), 3, 1) * np.array([0.85, 0.8, 0.75])
        for ch, rgb, a in ((0, (0.45, 0.3, 0.6), 0.8), (2, (0.95, 0.45, 0.55), 0.6), (3, (0.75, 0.1, 0.15), 0.9), (1, (0.05, 0.05, 0.05), 1.0)):
            c = c * (1 - a * vv[:, ch:ch + 1]) + np.array(rgb) * a * vv[:, ch:ch + 1]
        upd = Pz > zbuf[py_, px_]
        zbuf[py_[upd], px_[upd]] = Pz[upd]
        col[py_[upd], px_[upd]] = c[upd]
    Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).save(DOCS / "skin-face.png", optimize=True)
    report["seconds"] = round(time.time() - t0, 1)
    (DOCS / "skin.json").write_text(json.dumps(report, indent=2) + "\n")
    print(f"skin: done in {time.time() - t0:.1f} s")


if __name__ == "__main__":
    main()
