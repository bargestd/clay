"""Pictures of the models without a browser: a small rasteriser, so a head or a whole person can be looked at from any
side while it is being shaped. It fills buffers (rest position, normal, region, occlusion, the vertex's own numbers)
and tools/npc/people/look.py colours them with the same rules the game's shader uses."""
from __future__ import annotations

import numpy as np
from PIL import Image


def view(yaw: float, pitch: float = 0.0) -> np.ndarray:
    """rows: the camera's right, up and towards-the-viewer, for a camera turned `yaw` degrees round the person (0 = in
    front, 90 = at their left) and raised `pitch` degrees"""
    y, p = np.radians(yaw), np.radians(pitch)
    back = np.array([np.sin(y) * np.cos(p), np.sin(p), np.cos(y) * np.cos(p)])
    right = np.array([np.cos(y), 0.0, -np.sin(y)])
    return np.stack([right, np.cross(back, right), back])


def raster(mesh: dict, cam: np.ndarray, centre, span: float, size=(640, 800), extra: np.ndarray | None = None) -> dict:
    """Orthographic. `span`: metres across the picture's height. Returns per-pixel rest position, normal, region,
    shade, the triangle and the vertex extras (interpolated), with `hit` where something was drawn."""
    W, H = size
    p = (mesh["p"] - np.asarray(centre)) @ cam.T
    k = H / span
    x, y, z = p[:, 0] * k + W / 2, H / 2 - p[:, 1] * k, p[:, 2]
    tri = mesh["tri"]
    attrs = [mesh["p"], mesh["n"], mesh["shade"][:, None]] + ([extra] if extra is not None else [])
    A = np.concatenate(attrs, 1)
    zb = np.full((H, W), -1e9)
    buf = np.zeros((H, W, A.shape[1]))
    tid = np.full((H, W), -1, np.int64)
    x0, y0, x1, y1, x2, y2 = x[tri[:, 0]], y[tri[:, 0]], x[tri[:, 1]], y[tri[:, 1]], x[tri[:, 2]], y[tri[:, 2]]
    area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
    for t in np.nonzero(area < -1e-9)[0]:                      # facing the camera (y runs down)
        a, b, c = tri[t]
        xa, xb = max(int(np.floor(min(x0[t], x1[t], x2[t]))), 0), min(int(np.ceil(max(x0[t], x1[t], x2[t]))), W - 1)
        ya, yb = max(int(np.floor(min(y0[t], y1[t], y2[t]))), 0), min(int(np.ceil(max(y0[t], y1[t], y2[t]))), H - 1)
        if xa > xb or ya > yb:
            continue
        gx, gy = np.meshgrid(np.arange(xa, xb + 1) + 0.5, np.arange(ya, yb + 1) + 0.5)
        w1 = ((gx - x0[t]) * (y2[t] - y0[t]) - (x2[t] - x0[t]) * (gy - y0[t])) / area[t]
        w2 = ((x1[t] - x0[t]) * (gy - y0[t]) - (gx - x0[t]) * (y1[t] - y0[t])) / area[t]
        w0 = 1.0 - w1 - w2
        zz = w0 * z[a] + w1 * z[b] + w2 * z[c]
        m = (w0 >= -1e-6) & (w1 >= -1e-6) & (w2 >= -1e-6) & (zz > zb[ya:yb + 1, xa:xb + 1])
        if not m.any():
            continue
        zb[ya:yb + 1, xa:xb + 1][m] = zz[m]
        tid[ya:yb + 1, xa:xb + 1][m] = t
        buf[ya:yb + 1, xa:xb + 1][m] = (w0[..., None] * A[a] + w1[..., None] * A[b] + w2[..., None] * A[c])[m]
    hit = tid >= 0
    n = buf[..., 3:6]
    n = n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)
    reg = np.where(hit, mesh["reg"][tri[np.maximum(tid, 0), 0]], 255)
    return {"hit": hit, "rest": buf[..., 0:3], "n": n, "shade": buf[..., 6], "reg": reg, "extra": buf[..., 7:], "cam": cam, "tid": tid}


def to_srgb(lin: np.ndarray) -> np.ndarray:
    lin = np.clip(lin, 0.0, 1.0)
    return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)


def light(g: dict, albedo: np.ndarray, rough: np.ndarray, bg=(0.42, 0.62, 0.86), sun=(0.28, 0.62, 0.73)) -> np.ndarray:
    """a sunny day: sun high to one side, sky from above, the ground's bounce from below, a little gloss"""
    n, cam = g["n"], g["cam"]
    sun = np.asarray(sun, np.float64)                           # from the front and above, a little to one side
    sun = sun / np.linalg.norm(sun)
    ndl = np.clip(n @ sun, 0.0, 1.0)
    up = n[..., 1] * 0.5 + 0.5
    amb = up[..., None] * np.array([0.55, 0.65, 0.85]) + (1 - up[..., None]) * np.array([0.42, 0.36, 0.28])
    v = cam[2]
    h = sun + v
    h = h / np.linalg.norm(h)
    shin = 2.0 / np.maximum(rough, 0.05) ** 4 - 2.0
    spec = np.clip(n @ h, 0.0, 1.0) ** shin * (shin + 8.0) / 25.0 * 0.04 * ndl
    occ = g["shade"][..., None]
    col = albedo * (ndl[..., None] * 1.5 * (0.55 + 0.45 * occ) + amb * 0.55 * occ) + spec[..., None] * 1.5
    col = col / (1.0 + 0.35 * col)                              # a soft shoulder, as the game's grade has
    out = np.where(g["hit"][..., None], col, np.array(bg))
    return out


def save(img: np.ndarray, path, down: int = 2) -> None:
    im = Image.fromarray(np.round(to_srgb(img) * 255).astype(np.uint8))
    if down > 1:
        im = im.resize((im.width // down, im.height // down), Image.LANCZOS)
    im.save(path)


def sheet(images: list[np.ndarray], path, cols: int | None = None, down: int = 2) -> None:
    cols = cols or len(images)
    rows = -(-len(images) // cols)
    h, w = images[0].shape[:2]
    out = np.zeros((rows * h, cols * w, 3))
    for k, im in enumerate(images):
        out[(k // cols) * h:(k // cols + 1) * h, (k % cols) * w:(k % cols + 1) * w] = im
    save(out, path, down)
