"""A model's own picture seen flat from one side, its light left out: for charts (19 Dec 2026)."""
import numpy as np
from scipy import ndimage as ndi


def flat(P, T, img, right, up, box, w, h, nimg=None):
    """triangles P (n,3,3) with uvs T (n,3,2) seen along right x up: colour (h, w, 3), normal xy, depth, cover.
    `box` (x0, y0, x1, y1) in the picture's own right/up metres"""
    right, up = np.asarray(right, float), np.asarray(up, float)
    out = np.cross(right, up)                                # towards the eye
    X, Y, Z = P @ right, P @ up, P @ out
    sx, sy = w / (box[2] - box[0]), h / (box[3] - box[1])
    X, Y = (X - box[0]) * sx, (box[3] - Y) * sy
    depth = np.full((h, w), -1e9)
    uv = np.zeros((h, w, 2))
    nrm = np.zeros((h, w, 3))
    fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    # smooth normals by welded place
    key = np.round(P.reshape(-1, 3) / (np.ptp(P.reshape(-1, 3), 0).max() * 1e-5)).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    acc = np.zeros((inv.max() + 1, 3))
    np.add.at(acc, inv, np.repeat(fn, 3, 0))
    acc /= np.maximum(np.linalg.norm(acc, axis=1, keepdims=True), 1e-20)
    VN = acc[inv].reshape(-1, 3, 3)
    for k in np.nonzero(fn @ out > 0)[0]:
        x, y = X[k], Y[k]
        x0, x1, y0, y1 = int(max(0, np.floor(x.min()))), int(min(w, np.ceil(x.max()) + 1)), int(max(0, np.floor(y.min()))), int(min(h, np.ceil(y.max()) + 1))
        if x0 >= x1 or y0 >= y1:
            continue
        gy, gx = np.mgrid[y0:y1, x0:x1] + 0.5
        det = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(det) < 1e-12:
            continue
        a = ((y[1] - y[2]) * (gx - x[2]) + (x[2] - x[1]) * (gy - y[2])) / det
        b = ((y[2] - y[0]) * (gx - x[2]) + (x[0] - x[2]) * (gy - y[2])) / det
        c = 1 - a - b
        z = a * Z[k, 0] + b * Z[k, 1] + c * Z[k, 2]
        s = (slice(y0, y1), slice(x0, x1))
        ok = (a >= -1e-4) & (b >= -1e-4) & (c >= -1e-4) & (z > depth[s])
        if not ok.any():
            continue
        depth[s][ok] = z[ok]
        uv[s][ok] = (a[..., None] * T[k, 0] + b[..., None] * T[k, 1] + c[..., None] * T[k, 2])[ok]
        nrm[s][ok] = (a[..., None] * VN[k, 0] + b[..., None] * VN[k, 1] + c[..., None] * VN[k, 2])[ok]
    cover = depth > -1e8
    H, W = img.shape[:2]
    co = [uv[..., 1] * H - 0.5, uv[..., 0] * W - 0.5]
    col = np.stack([ndi.map_coordinates(img[..., k], co, order=1, mode='grid-wrap') for k in range(img.shape[2])], -1)
    n = np.stack([nrm @ right, nrm @ up], -1)
    if nimg is not None:
        d = np.stack([ndi.map_coordinates(nimg[..., k], co, order=1, mode='grid-wrap') for k in range(2)], -1)
        n = n + d
    return col, n, depth, cover


def spread(a, cover):
    """the colour carried out over what is not covered"""
    i = ndi.distance_transform_edt(~cover, return_distances=False, return_indices=True)
    return a[tuple(i)]
