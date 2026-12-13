"""Phase 6's wrinkle maps (PROMPT §6; ADR-0010, "Wrinkles"): the lines an expression folds into the skin, and the
lines an age leaves at rest, as height maps in hm08's UV space, one region a channel, three RGBA maps as the tiles
of one 2048² atlas (wrinkles.png: one texture unit in the skin's program, which is at the GPU's 16):

  a (top left)     R forehead (brows raised)   G glabella (brows down)   B crow's feet, left   A crow's feet, right
  b (top right)    R nasolabial, left          G nasolabial, right       B bunny lines (sneer) A lips and chin
  c (bottom left)  R under the eye, left       G under the eye, right    B marionette lines    A the cheeks' lines
  d (bottom right): the muscle definition's relief, the whole UV square (tools/human/definition.py, ADR-0044); 0 without it

Each region is drawn on hm08's rest head from its landmarks (.cache/human/landmarks.json), in an unrolled frame round
the head's vertical axis (s, the arc length across; t, the height; metres), so a character's own face carries them
through its UVs. The heights are grooves (negative) and, for the nasolabial fold, the cheek's roll beside it, in
-1..1 (stored 128 + 127·h, so 0 is exact), depth `depthM` at 1. Only the face's UV island is drawn, in its square
(`uvRect`), at 1024², padded 3 texels past its edges; every other island in the square reads 0.

How strongly each region shows (wrinkles.json, read by the stage): its ARKit shapes' weighted sum, clamped, times the
age's factor (a child's face folds little), plus the lines at rest: the DNA's skin.wrinkles (0..1; when absent the
age's, `rest`, from 35) times the region's share of it and `restMax`. (Kobina, 27 Nov 2026: "there isn't a way to
increase wrinkles": the third map's regions are the ones an old face shows at rest that the expressions' maps lacked.)
Writes the maps and wrinkles.json into the pack, a picture into docs/adam/phase-6/.

    node tools/py.mjs tools/human/wrinkles.py
"""
from __future__ import annotations

import hashlib
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import numpy as np  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402
from scipy import ndimage  # noqa: E402

from hbas import read_base  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "public/data/v1/npc/human"
LANDMARKS = ROOT / ".cache/human/landmarks.json"
DOCS = ROOT / "docs/adam/phase-6"
RELIEF = ROOT / "tools/human/definition"
N = 1024
DEPTH_M = 0.0005
REGIONS = [
    # id, map, channel, the ARKit shapes that fold it (weights summed, clamped), its share of the lines at rest
    ("forehead", "a", 0, {"browInnerUp": 0.7, "browOuterUpLeft": 0.35, "browOuterUpRight": 0.35}, 1.0),
    ("glabella", "a", 1, {"browDownLeft": 0.5, "browDownRight": 0.5, "noseSneerLeft": 0.2, "noseSneerRight": 0.2}, 0.4),
    ("crowLeft", "a", 2, {"eyeSquintLeft": 0.6, "cheekSquintLeft": 0.7, "mouthSmileLeft": 0.3}, 1.0),
    ("crowRight", "a", 3, {"eyeSquintRight": 0.6, "cheekSquintRight": 0.7, "mouthSmileRight": 0.3}, 1.0),
    ("nasolabialLeft", "b", 0, {"mouthSmileLeft": 0.8, "noseSneerLeft": 0.4, "mouthUpperUpLeft": 0.4, "cheekSquintLeft": 0.3}, 1.0),
    ("nasolabialRight", "b", 1, {"mouthSmileRight": 0.8, "noseSneerRight": 0.4, "mouthUpperUpRight": 0.4, "cheekSquintRight": 0.3}, 1.0),
    ("bunny", "b", 2, {"noseSneerLeft": 0.5, "noseSneerRight": 0.5}, 0.0),
    ("perioral", "b", 3, {"mouthPucker": 0.8, "mouthFunnel": 0.5, "mouthShrugLower": 0.7, "mouthPressLeft": 0.2, "mouthPressRight": 0.2}, 0.55),
    ("underEyeLeft", "c", 0, {"eyeSquintLeft": 0.5, "cheekSquintLeft": 0.8, "mouthSmileLeft": 0.3}, 0.9),
    ("underEyeRight", "c", 1, {"eyeSquintRight": 0.5, "cheekSquintRight": 0.8, "mouthSmileRight": 0.3}, 0.9),
    ("marionette", "c", 2, {"mouthFrownLeft": 0.5, "mouthFrownRight": 0.5, "mouthPressLeft": 0.2, "mouthPressRight": 0.2, "mouthRollLower": 0.2}, 0.85),
    ("cheekLines", "c", 3, {"mouthSmileLeft": 0.25, "mouthSmileRight": 0.25, "mouthDimpleLeft": 0.3, "mouthDimpleRight": 0.3}, 0.5),
]
AGE = [[0, 0.1], [12, 0.2], [25, 0.4], [45, 0.75], [65, 1.0]]
# the lines at rest: the age's amount on the DNA's skin.wrinkles scale (0..1), and a region's weight at 1 (a share of 1)
REST_MAX = 1.6
REST = [[0, 0.0], [35, 0.0], [50, 0.075], [70, 0.19], [90, 0.25]]


def smoothstep(a: float, b: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def groove(d: np.ndarray, w: float) -> np.ndarray:
    return np.exp(-((d / w) ** 2))


def seeded(k: int) -> float:
    """a fixed number in 0..1 for k (lowbias32, the crate's hash32)"""
    x = (k * 0x9E3779B9) & 0xFFFFFFFF
    x ^= x >> 16
    x = (x * 0x7FEB352D) & 0xFFFFFFFF
    x ^= x >> 15
    x = (x * 0x846CA68B) & 0xFFFFFFFF
    x ^= x >> 16
    return x / 4294967296.0


def seg_dist(p: np.ndarray, a: np.ndarray, b: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """each point's distance to the segment a-b, and how far along it (0..1)"""
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0.0, 1.0)
    q = a + t[:, None] * ab
    return np.linalg.norm(p - q, axis=1), t


def polyline_dist(p: np.ndarray, pts: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """each point's distance to a polyline, how far along it (0..1), and which side (+1 left of its direction)"""
    best = np.full(len(p), np.inf)
    along = np.zeros(len(p))
    side = np.ones(len(p))
    total = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    acc = np.concatenate([[0.0], np.cumsum(total)])
    for k in range(len(pts) - 1):
        a, b = pts[k], pts[k + 1]
        d, t = seg_dist(p, a, b)
        hit = d < best
        best[hit] = d[hit]
        along[hit] = (acc[k] + t[hit] * total[k]) / acc[-1]
        ab = b - a
        cr = ab[0] * (p[hit, 1] - a[1]) - ab[1] * (p[hit, 0] - a[0])
        side[hit] = np.sign(cr) + (cr == 0)
    return best, along, side


def bezier(p0, p1, p2, n: int = 48) -> np.ndarray:
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 2 * p0 + 2 * (1 - t) * t * p1 + t * t * p2


def heights(P: np.ndarray, lm: dict[str, np.ndarray]) -> np.ndarray:
    """the regions' heights (-1..1) at points P on the rest head, in REGIONS' order"""
    zc = 0.5 * (lm["ear-top-l"][2] + lm["ear-top-r"][2]) + 0.005

    def unroll(q: np.ndarray) -> np.ndarray:
        q = np.atleast_2d(q)
        r = np.hypot(q[:, 0], q[:, 2] - zc)
        return np.stack([r * np.arctan2(q[:, 0], q[:, 2] - zc), q[:, 1]], 1)

    st = unroll(P)
    s, t = st[:, 0], st[:, 1]
    L = {k: unroll(v)[0] for k, v in lm.items()}
    H = np.zeros((len(P), len(REGIONS)))
    front = smoothstep(0.03, 0.06, P[:, 2] - zc)  # the face's side of the head only

    # ---- forehead: four furrows over the brows, arcing up to the temples, the odd ones broken
    tb = max(L["brow-mid-l"][1], L["brow-mid-r"][1])
    for i in range(4):
        ti = tb + 0.0085 + i * 0.0082 + 0.9 * s * s + 0.0011 * np.sin(s * 95 + 1.7 * i)
        half = 0.046 - 0.005 * abs(i - 1.2) + 0.006 * (seeded(i + 11) - 0.5)
        fade = smoothstep(half, half * 0.6, np.abs(s))
        if i % 2:
            b = 0.012 * (seeded(i + 21) - 0.5)
            fade = fade * (1 - 0.85 * groove(s - b, 0.004))
        H[:, 0] -= (1 - 0.14 * i) * groove(t - ti, 0.00115) * fade

    # ---- glabella: the two "11" lines between the brows, a little apart upward; the procerus line across the nasion
    tg = L["glabella"][1]
    for side in (-1, 1):
        sx = side * (0.0042 + 0.07 * np.clip(t - tg + 0.004, 0, None))
        H[:, 1] -= groove(s - sx, 0.0009) * smoothstep(tg - 0.007, tg - 0.003, t) * smoothstep(tg + 0.014, tg + 0.009, t)
    tn = L["nasion"][1] + 0.0035
    H[:, 1] -= 0.55 * groove(t - tn, 0.0012) * smoothstep(0.011, 0.006, np.abs(s))

    # ---- crow's feet: rays fanned out from each eye's outer corner
    for ch, eye in ((2, "eye-outer-l"), (3, "eye-outer-r")):
        o = L[eye]
        out = np.sign(o[0])
        u, v = (s - o[0]) * out, t - o[1]
        for k, deg in enumerate((-38, -18, 2, 20, 36)):
            th = np.radians(deg + 6 * (seeded(ch * 10 + k) - 0.5))
            along = u * np.cos(th) + v * np.sin(th)
            across = -u * np.sin(th) + v * np.cos(th) - 6.0 * along * along * np.sign(deg + 0.1)
            r0, r1 = 0.0045, 0.0045 + 0.011 + 0.005 * seeded(ch * 10 + k + 5)
            win = smoothstep(r0, r0 + 0.003, along) * smoothstep(r1, r1 - 0.006, along)
            H[:, ch] -= (0.8 + 0.2 * seeded(ch * 7 + k)) * groove(across, 0.00075) * win

    # ---- nasolabial: the fold from the nose wing round the mouth's corner, the cheek rolled over it
    for ch, wing, corner in ((4, "nose-wing-l", "mouth-corner-l"), (5, "nose-wing-r", "mouth-corner-r")):
        w, c = L[wing], L[corner]
        out = np.sign(c[0])
        p0 = w + np.array([out * 0.0035, 0.002])
        p1 = np.array([c[0] + out * 0.011, c[1] + 0.008])
        p2 = np.array([c[0] + out * 0.010, c[1] - 0.014])
        d, along, side = polyline_dist(st, bezier(p0, p1, p2))
        fade = smoothstep(0.0, 0.12, along) * smoothstep(1.0, 0.75, along)
        cheek = side * out < 0  # the outer side: away from the mouth
        H[:, ch] += (-groove(d, 0.0016) + 0.45 * cheek * groove(d - 0.0035, 0.0025)) * fade

    # ---- bunny lines: short diagonals down each side of the nose's bridge
    tnb = L["nasion"][1]
    for side in (-1, 1):
        for k in range(3):
            a = np.array([side * (0.0055 + 0.001 * k), tnb - 0.007 - k * 0.0042])
            b = a + np.array([side * 0.0045, -0.0058])
            d, _ = seg_dist(st, a, b)
            H[:, 6] -= (0.9 - 0.15 * k) * groove(d, 0.0006)

    # ---- lips and chin: short vertical lines over the upper lip (the philtrum spared), the chin's dimpling and fold
    tu = L["upper-lip"][1]
    corner = abs(L["mouth-corner-l"][0])
    for k, sk in enumerate(np.linspace(-corner * 0.75, corner * 0.75, 8)):
        if abs(sk) < 0.004:
            continue
        a = np.array([sk, tu + 0.0012])
        b = np.array([sk * 0.9, tu + 0.0012 + 0.0045 + 0.002 * seeded(k + 31)])
        d, _ = seg_dist(st, a, b)
        H[:, 7] -= 0.7 * groove(d, 0.00045)
    tc, tm = L["chin-fold"][1], L["menton"][1]
    chin = smoothstep(tc - 0.002, tc - 0.006, t) * smoothstep(tm + 0.002, tm + 0.008, t) * smoothstep(0.019, 0.012, np.abs(s))
    dimples = np.zeros(len(st))
    for k in range(48):
        c = np.array([(seeded(k + 101) - 0.5) * 0.034, tm + 0.004 + seeded(k + 151) * (tc - tm - 0.006)])
        r = 0.0011 + 0.0011 * seeded(k + 201)
        dimples -= (0.5 + 0.5 * seeded(k + 251)) * np.exp(-np.sum((st - c) ** 2, 1) / (r * r))
    H[:, 7] += 0.7 * np.clip(dimples, -1, 0) * chin
    H[:, 7] -= 0.6 * groove(t - tc, 0.0017) * smoothstep(0.016, 0.009, np.abs(s))

    # ---- under the eyes: the tear trough down and out from the inner corner, the lid-cheek fold below the lower lid
    # with the bag's roll above it, and the fine lines along the lower lid's margin
    for ch, sd in ((8, "l"), (9, "r")):
        inner, outer, lower = L[f"eye-inner-{sd}"], L[f"eye-outer-{sd}"], L[f"lid-lower-{sd}"]
        out = np.sign(outer[0])
        w_eye = abs(outer[0] - inner[0])
        mid_s = 0.5 * (inner[0] + outer[0])
        # the tear trough: from below the inner corner, down and out to under the eye's middle
        p0 = np.array([inner[0] + out * 0.001, lower[1] - 0.004])
        p1 = np.array([inner[0] + out * 0.004, lower[1] - 0.012])
        p2 = np.array([mid_s + out * 0.004, lower[1] - 0.017])
        d, along, side = polyline_dist(st, bezier(p0, p1, p2))
        H[:, ch] -= 0.75 * groove(d, 0.0017) * smoothstep(0.0, 0.2, along) * smoothstep(1.0, 0.7, along)
        # the lid-cheek fold: an arc under the lower lid, rising at its ends as the lid does, the bag rolled over it
        arc_t = lower[1] - 0.0105 + 0.8 * (s - mid_s - out * 0.002) ** 2 / max(w_eye, 1e-3)
        span = smoothstep(w_eye * 0.85, w_eye * 0.45, np.abs(s - mid_s - out * 0.003))
        H[:, ch] += (-0.5 * groove(t - arc_t, 0.0014) + 0.25 * groove(t - arc_t - 0.0035, 0.0024)) * span
        # the fine lines: two under the lower lid's margin, following its curve, broken here and there
        for k in range(2):
            tk = lower[1] - 0.0028 - 0.0022 * k + 0.6 * (s - mid_s) ** 2 / max(w_eye, 1e-3)
            half = w_eye * (0.42 + 0.08 * k + 0.1 * seeded(ch * 13 + k))
            c0 = mid_s + out * (0.002 + 0.003 * k)
            win = smoothstep(half, half * 0.55, np.abs(s - c0))
            brk = 1 - 0.8 * groove(s - c0 - out * (seeded(ch * 17 + k) - 0.5) * w_eye * 0.6, 0.0018)
            H[:, ch] -= (0.42 - 0.1 * k) * groove(t - tk + 0.00012 * np.sin(s * 520 + 2.1 * k), 0.00045) * win * brk

    # ---- marionette lines: from each mouth corner down toward the jaw, the jowl rolled over them on the outer side
    for sd in ("l", "r"):
        c = L[f"mouth-corner-{sd}"]
        out = np.sign(c[0])
        tm = L["menton"][1]
        p0 = c + np.array([out * 0.0015, -0.0015])
        p1 = np.array([c[0] + out * 0.004, c[1] - 0.012])
        p2 = np.array([c[0] + out * 0.0055, tm + 0.009])
        d, along, side = polyline_dist(st, bezier(p0, p1, p2))
        fade = smoothstep(0.0, 0.15, along) * smoothstep(1.0, 0.7, along)
        jowl = side * out < 0
        H[:, 10] += (-0.85 * groove(d, 0.0014) + 0.35 * jowl * groove(d - 0.003, 0.0026)) * fade

    # ---- the cheeks' lines: fine, near-upright lines between the nasolabial fold and the ear's front, from under the
    # cheekbone to the jaw, slanting toward the mouth as they go down
    for sd in ("l", "r"):
        mc, cb = L[f"mouth-corner-{sd}"], L[f"cheekbone-{sd}"]
        out = np.sign(mc[0])
        t_top, t_bot = cb[1] - 0.016, L[f"jaw-mid-{sd}"][1] + 0.01
        for k in range(5):
            # (from a centimetre outside the mouth's corner, past the nasolabial fold, out to the buccal hollow)
            sk = mc[0] + out * (0.012 + 0.0058 * k + 0.0022 * (seeded(k * 7 + (1 if sd == "l" else 2)) - 0.5))
            top = t_top - 0.008 * seeded(k * 11 + 3)
            bot = t_bot + 0.012 * seeded(k * 11 + 5)
            # (s along the line: slanting in toward the mouth a little below, bowed and wandering, so no two are straight)
            sl = sk - out * 0.12 * (top - t) + out * 0.0012 * np.sin((top - t) * 140 + 3 * seeded(k * 3 + 1))
            win = smoothstep(top, top - 0.006, t) * smoothstep(bot, bot + 0.007, t)
            # (fading in and out along their length)
            fade = 0.6 + 0.4 * np.sin((top - t) * 260 + 5 * seeded(k * 13 + 2))
            H[:, 11] -= (0.28 + 0.2 * seeded(k * 5 + 9)) * groove(s - sl, 0.0007) * win * fade

    return np.clip(H * front[:, None], -1, 1)


def main() -> None:
    t0 = time.time()
    base = read_base(PACK / "base.bin")
    pos = base["pos"].astype(np.float64)
    uv = base["uv"].astype(np.float64)
    lm = {r["id"]: pos[r["vertex"]] for r in json.loads(LANDMARKS.read_text())["landmarks"]}
    # the triangles (position corners, UV corners) of the head
    tv, tt = [], []
    for f, ft in zip(base["faces"], base["faceUv"]):
        tv += [[f[0], f[1], f[2]]] + ([[f[0], f[2], f[3]]] if len(f) == 4 else [])
        tt += [[ft[0], ft[1], ft[2]]] + ([[ft[0], ft[2], ft[3]]] if len(f) == 4 else [])
    tv, tt = np.array(tv), np.array(tt)
    cen = pos[tv].mean(1)
    head = (cen[:, 1] > lm["menton"][1] - 0.02) & (np.abs(cen[:, 0]) < 0.085) & (cen[:, 2] > lm["ear-top-l"][2] - 0.01)
    tv, tt = tv[head], tt[head]
    # the face's own UV island (the one the nose tip is on): the mouth's and lids' inner surfaces are islands apart
    parent = np.arange(len(uv))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for a, b, c in tt:
        for x, y in ((a, b), (b, c)):
            rx, ry = find(x), find(y)
            if rx != ry:
                parent[rx] = ry
    nose = next(r["vertex"] for r in json.loads(LANDMARKS.read_text())["landmarks"] if r["id"] == "nose-tip")
    at = np.nonzero((tv == nose).any(1))[0][0]
    island = find(int(tt[at][0]))
    keep = np.array([find(int(a)) == island for a in tt[:, 0]])
    tv, tt = tv[keep], tt[keep]
    lo, hi = uv[tt].reshape(-1, 2).min(0), uv[tt].reshape(-1, 2).max(0)
    pad = 0.01 * (hi - lo).max()
    side = (hi - lo).max() + 2 * pad
    rect = [float(lo[0] - pad), float(lo[1] - pad), float(side), float(side)]
    print(f"wrinkles: {len(tv)} head triangles, UV rect {[round(x, 4) for x in rect]}")

    # ---- rasterise the head's triangles in UV: each texel's rest position (image row 0 at the top: v = 1 at row 0)
    px = (uv - np.array(rect[:2])) / side * N
    px[:, 1] = N - px[:, 1]
    owner = np.full((N, N), -1, np.int64)
    bw = np.zeros((N, N, 3))
    for k, (a, b, c) in enumerate(px[tt]):
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int)
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, N - 1), min(y1, N - 1)
        if x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        q = np.stack([gx.ravel(), gy.ravel()], 1)
        m = np.array([[b[0] - a[0], c[0] - a[0]], [b[1] - a[1], c[1] - a[1]]])
        det = np.linalg.det(m)
        if abs(det) < 1e-12:
            continue
        l12 = np.linalg.solve(m, (q - a).T).T
        l0 = 1 - l12.sum(1)
        inside = (l0 >= -1e-6) & (l12[:, 0] >= -1e-6) & (l12[:, 1] >= -1e-6)
        ix, iy = (q[inside] - 0.5).astype(int).T
        owner[iy, ix] = k
        bw[iy, ix] = np.stack([l0[inside], l12[inside, 0], l12[inside, 1]], 1)
    filled = owner >= 0
    ys, xs = np.nonzero(filled)
    o = owner[ys, xs]
    P = (bw[ys, xs, :, None] * pos[tv[o]]).sum(1)
    print(f"wrinkles: {filled.sum()} texels on the head ({filled.mean() * 100:.0f}% of the rect)")
    h = heights(P, lm)

    # ---- the maps: padded 3 texels past the island's edges (each the nearest drawn texel's), 0 beyond
    img = np.full((N, N, len(REGIONS)), 0.0)
    img[ys, xs] = h
    dist, (iy, ix) = ndimage.distance_transform_edt(~filled, return_indices=True)
    img = np.where((dist <= 3)[:, :, None], img[iy, ix], 0.0)
    enc = np.clip(np.round(128 + 127 * img), 1, 255).astype(np.uint8)
    # the atlas: each map a 1024² tile (image rows from the top: v = 1 at row 0), its tile's corner in the texture's
    # UV (the shader's t·0.5 + corner); the empty tile and the tiles' edges read 0, so the mips' bleed across is flat
    atlas = np.full((2 * N, 2 * N, 4), 128, np.uint8)
    tiles = {"a": (0, 0), "b": (0, 1), "c": (1, 0)}
    for name, (r, c) in tiles.items():
        k = "abc".index(name)
        atlas[r * N:(r + 1) * N, c * N:(c + 1) * N] = enc[:, :, 4 * k:4 * k + 4]
    # the muscle definition's relief in the fourth (tools/human/definition.py; kept in git: without it the tile reads 0)
    relief = None
    if (RELIEF / "relief.png").exists():
        relief = json.loads((RELIEF / "relief.json").read_text())
        assert relief["size"] == N
        atlas[N:, N:] = np.asarray(Image.open(RELIEF / "relief.png"))
    for old in ("wrinkles-a.png", "wrinkles-b.png", "wrinkles-c.png"):
        (PACK / old).unlink(missing_ok=True)
    Image.fromarray(atlas, "RGBA").save(PACK / "wrinkles.png", optimize=True)
    raw = (PACK / "wrinkles.png").read_bytes()
    files = {"atlas": {"file": "wrinkles.png", "size": 2 * N, "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest(),
                       "tiles": {n: [0.5 * c, 0.5 * (1 - r)] for n, (r, c) in tiles.items()}}}

    manifest = {
        "version": 1,
        "tool": "tools/human/wrinkles.py",
        "about": "Expression wrinkles as height maps in hm08's UV space (ADR-0010): -1..1 stored 128 + 127h, depthM at 1. "
                 "A region's weight is its shapes' weighted sum (clamped) times the age's factor, plus its rest share times the "
                 "lines at rest (the DNA's skin.wrinkles, or the age's from `rest`) times restMax.",
        "size": N,
        "uvRect": rect,
        "depthM": DEPTH_M,
        "atlas": files["atlas"],
        **({"definition": {"tile": [0.5, 0.0], **{k: relief[k] for k in ("slopeRange", "grooveM", "veinM", "nippleUv", "channels")}}} if relief else {}),
        "regions": [{"id": r, "map": m, "channel": c, "from": f, "rest": rest} for r, m, c, f, rest in REGIONS],
        "restMax": REST_MAX,
        "age": AGE,
        "rest": REST,
        # drawn by this tool on hm08's rest head and its UVs (MakeHuman, CC0); the fourth tile carries its own source
        "files": {f: {"sources": ["makehuman-repo"] + ([relief["source"]] if relief else [])} for f in ("wrinkles.png", "wrinkles.json")},
    }
    (PACK / "wrinkles.json").write_text(json.dumps(manifest, indent=2) + "\n")

    # ---- the picture: each region's map over the head's UV wires
    tiles = []
    wires = Image.new("L", (N, N), 0)
    dw = ImageDraw.Draw(wires)
    for a, b, c in px[tt]:
        dw.polygon([tuple(a), tuple(b), tuple(c)], outline=60)
    font = ImageFont.load_default()
    for k, (rid, *_rest) in enumerate(REGIONS):
        g = (np.clip(0.5 + 0.5 * img[:, :, k] * 1.6, 0, 1) * 255).astype(np.uint8)
        g = np.where(filled, g, 30).astype(np.uint8)
        tile = Image.merge("RGB", (Image.fromarray(g), Image.fromarray(np.maximum(g, np.array(wires))), Image.fromarray(g)))
        tile = tile.resize((384, 384), Image.LANCZOS)
        ImageDraw.Draw(tile).text((6, 4), rid, fill=(255, 220, 120), font=font)
        tiles.append(tile)
    sheet = Image.new("RGB", (4 * 384, 3 * 384), (20, 20, 20))
    for k, tile in enumerate(tiles):
        sheet.paste(tile, ((k % 4) * 384, (k // 4) * 384))
    DOCS.mkdir(parents=True, exist_ok=True)
    sheet.save(DOCS / "wrinkles.png", optimize=True)
    stats = {r[0]: {"min": round(float(h[:, k].min()), 3), "texels": int((np.abs(h[:, k]) > 0.05).sum())} for k, r in enumerate(REGIONS)}
    (DOCS / "wrinkles.json").write_text(json.dumps({"tool": "tools/human/wrinkles.py", "uvRect": rect, "texels": int(filled.sum()),
                                                    "regions": stats, "maps": files, "seconds": round(time.time() - t0, 1)}, indent=2) + "\n")
    for r, v in stats.items():
        print(f"  {r}: deepest {v['min']}, {v['texels']} texels")
    print(f"wrinkles: {PACK / 'wrinkles.png'} ({files['atlas']['bytes']} bytes), {time.time() - t0:.1f} s")


if __name__ == "__main__":
    main()
