"""Stacked ledgestone: the thin dry-laid courses on Accra Mall's pillars and walls (src/surface/ledge.ts; Kobina,
30 Dec 2026, with a video of the food court: "the wall cladding and pillar protruding stone cladding (We can use POM
for this)"). The third layer of the thatch's arrays (thatch.py packs it): the outside's material has no sampler to
spare, and the two are drawn by the same programs.

A layer is 32 courses, each 32 px high (37.5 mm) and 1.2 m long, tiling along itself: stones 7 to 32 cm long, each with
its own ragged ends, lean and how far it stands out, faced with the grain of real stone (Poly Haven's grey_stone_path,
rock_wall_12 and rock_wall_13, CC0, already in the cache: their light and dark over their own mean, and their height),
in the colours read off the video: plum, blue grey, buff, rust, near black. The shader deals every course of a wall one
of the 32 at a place of its own and cuts it every metre or so at a stone's end, so nothing comes round again.

    colour, height in alpha; slopes x and y, occlusion, roughness (as the thatch's)
"""
from __future__ import annotations

import numpy as np
from PIL import Image

from .fetch import CACHE

SIZE, ROWS, METRES, DEEP = 1024, 32, 1.2, 0.034
SCANS = ("grey_stone_path", "rock_wall_12", "rock_wall_13")
# (sRGB, how many of a hundred stones)
STONES = [((104, 78, 80), 24), ((92, 72, 76), 14), ((128, 128, 130), 15), ((104, 106, 112), 10), ((168, 142, 122), 13), ((142, 108, 90), 12), ((126, 92, 80), 8), ((66, 58, 62), 4)]


def grain(name: str) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """a scan's own light and dark (1 its mean), its height's fine part, and how even its light is round a place"""
    import cv2
    from scipy import ndimage as nd
    at = CACHE / "textures" / "polyhaven2k" / name
    rgb = (np.asarray(Image.open(at / f"{name}_diff_2k.jpg").convert("RGB")).astype(np.float32) / 255) ** 2.2
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    d = cv2.imread(str(at / f"{name}_disp_2k.png"), cv2.IMREAD_UNCHANGED)
    d = (d if d.ndim == 2 else d[..., 0]).astype(np.float32)
    d -= nd.gaussian_filter(d, 14, mode="wrap")
    return lum / np.maximum(nd.gaussian_filter(lum, 22, mode="wrap"), 1e-4), d / max(float(d.std()), 1e-6), nd.gaussian_filter(np.log(np.maximum(lum, 1e-4)), 5, mode="wrap")


def layer() -> tuple[np.ndarray, np.ndarray]:
    from scipy import ndimage as nd
    rng = np.random.default_rng(30)
    scans = [grain(s) for s in SCANS]
    h, px = SIZE // ROWS, METRES / SIZE
    H, L, C = np.zeros((SIZE, SIZE), np.float32), np.ones((SIZE, SIZE), np.float32), np.zeros((SIZE, SIZE, 3), np.float32)
    C[:] = (np.array([46, 38, 38]) / 255) ** 2.2
    share = np.array([s[1] for s in STONES], np.float64)
    yy = np.arange(h) + 0.5
    last = -1
    for row in range(ROWS):
        cuts, x = [], 0.0
        while x < METRES - 0.11:
            cuts.append(x)
            x += float(np.clip(rng.gamma(5.0, 0.034), 0.07, 0.32))
        cuts = np.array(cuts) * (METRES / max(x, METRES - 0.05)) if x > METRES else np.array(cuts)
        ends = np.append(cuts[1:], METRES)
        for a, b in zip(cuts, ends):
            w = max(int(round((b - a) / px)), 12)
            while True:
                k = int(rng.choice(len(STONES), p=share / share.sum()))
                if k != last:
                    break
            last = k
            # a face from a scan, the evenest of some tries (never across a joint of its own)
            lum, dis, even = scans[int(rng.choice(3, p=[0.55, 0.2, 0.25]))]
            best, err = (0, 0), 1e9
            for _ in range(160):
                sy, sx = int(rng.integers(0, 2048 - h)), int(rng.integers(0, 2048 - w))
                e = even[sy:sy + h, sx:sx + w]
                q = float(e.max() - e.min())
                if q < err:
                    best, err = (sy, sx), q
            sy, sx = best
            g, d = lum[sy:sy + h, sx:sx + w], dis[sy:sy + h, sx:sx + w]
            # its outline: ragged ends, a wavy top and bottom, corners knocked off
            wob = lambda n, amp, s: nd.gaussian_filter1d(rng.normal(size=n), s, mode="nearest") * amp * np.sqrt(2 * np.sqrt(np.pi) * s)
            top, foot = 0.3 + np.abs(wob(w, 1.1, 9)) + rng.random() * 0.8, 0.2 + np.abs(wob(w, 0.9, 11)) + rng.random() * 0.6
            left, right = 0.4 + np.abs(wob(h, 1.5, 4)) + rng.random() * 1.0, 0.4 + np.abs(wob(h, 1.5, 4)) + rng.random() * 1.0
            lean = (rng.random() - 0.5) * 7
            X, Y = np.meshgrid(np.arange(w) + 0.5, yy)
            sl = lean * (Y / h - 0.5)
            dx = np.minimum(X - left[:, None] - np.maximum(sl, 0) - 0.5, (w - X) - right[:, None] - np.maximum(-sl, 0) - 0.5)
            dy = np.minimum(Y - top[None, :], (h - Y) - foot[None, :])
            r = 1.4 + rng.random() * 2.4
            ix, iy = np.maximum(r - dx, 0), np.maximum(r - dy, 0)
            edge = np.where((dx < r) & (dy < r), r - np.hypot(ix, iy), np.minimum(dx, dy)) + d * 0.35
            # its face: how far out it stands, leaning, split along its bed, its edges broken back
            out = 0.42 + 0.50 * rng.random() ** 0.8
            tilt = (X / w - 0.5) * (rng.random() - 0.5) * 0.26 + (Y / h - 0.5) * (rng.random() - 0.65) * 0.30
            split = nd.gaussian_filter(rng.normal(size=(h, w)), (1.6, 22), mode="nearest")
            split /= max(float(split.std()), 1e-5)
            step = np.floor((split * 0.5 + d * 0.28) * 1.7) / 1.7
            face = out + tilt + 0.045 * step + 0.026 * d
            fall = 1 - np.clip(edge / (3.4 + rng.random() * 2.4), 0, 1)
            face = face - 0.20 * fall ** 2.2
            m = np.clip(edge * 0.9 + 0.5, 0, 1)
            x0 = int(round(a / px))
            ys, xs = slice(row * h, row * h + h), (x0 + np.arange(w)) % SIZE
            H[ys, xs] = H[ys, xs] * (1 - m) + np.clip(face, 0.12, 1) * m
            c = (np.array(STONES[k][0]) / 255) ** 2.2
            c = c * (0.78 + 0.5 * rng.random()) * (1 + (rng.random(3) - 0.5) * 0.12)
            # (a stone is not one colour: its bed's bands, rust along a split)
            band = np.clip(0.5 + 0.35 * nd.gaussian_filter(split, (0.6, 3)), 0, 1)[..., None]
            other = (np.array(STONES[int(rng.choice(len(STONES), p=share / share.sum()))][0]) / 255) ** 2.2
            col = c * (1 - 0.34 * band) + other * 0.34 * band
            lit = np.clip(g, 0.35, 2.2) ** 1.15 * (1 + 0.10 * split[..., None][..., 0]) * (1 - 0.30 * fall)
            C[ys, xs] = C[ys, xs] * (1 - m[..., None]) + col * m[..., None]
            L[ys, xs] = L[ys, xs] * (1 - m) + np.clip(lit, 0.25, 2.4) * m
    rgb = C * L[..., None]
    # slopes (glTF's way: x right, y up), in the relief's own depth; no steeper than a normal map can say
    gy, gx = np.gradient(nd.gaussian_filter(H, 0.6, mode="wrap") * DEEP / px)
    n = np.stack([-gx, gy, np.ones_like(gx)], -1)
    n[..., :2] = np.clip(n[..., :2], -1.5, 1.5)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    # what stands over a place takes its light
    deep = np.zeros_like(H)
    for s, k in ((2.0, 0.9), (5.0, 1.0), (10.0, 0.7)):
        deep += k * np.maximum(nd.gaussian_filter(H, s, mode="wrap") - H, 0)
    ao = np.clip(1 - 1.5 * deep, 0.12, 1)
    rough = np.clip(0.80 + 0.12 * (1 - H) - 0.05 * (L - 1), 0.6, 0.97)
    a = np.concatenate([np.clip(rgb, 0, 1) ** (1 / 2.2), H[..., None]], -1)
    return a.astype(np.float32), np.stack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, ao, rough], -1).astype(np.float32)
