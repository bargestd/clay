"""Small pictures of meshes for the check scripts (numpy + Pillow only, both in Clay's pipeline environment).

Orthographic, painter's algorithm (faces sorted back to front), Lambert shading from a fixed key light, optional
per-vertex values shown as a heat colour. Good enough to see shape, topology density and where a target moves; not
a renderer for the look-check (that is the sandbox's job).
Axes are Clay's rig's: X the person's left, Y up, Z forward (tools/npc/people/rig.py).
"""
from __future__ import annotations

import numpy as np
from PIL import Image, ImageDraw, ImageFont

VIEWS = {  # yaw in degrees about Y; 0 looks at the face
    "front": 0.0, "left": 90.0, "right": -90.0, "back": 180.0, "34": 35.0,
}


def _rot(yaw_deg: float, pitch_deg: float = 0.0) -> np.ndarray:
    a, b = np.radians(yaw_deg), np.radians(pitch_deg)
    ry = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
    rx = np.array([[1, 0, 0], [0, np.cos(b), -np.sin(b)], [0, np.sin(b), np.cos(b)]])
    return rx @ ry


def heat(t: np.ndarray) -> np.ndarray:
    """0..1 -> RGB 0..255 (dark blue, teal, yellow, red)"""
    stops = np.array([[30, 40, 90], [40, 150, 160], [240, 220, 80], [220, 60, 40]], float)
    t = np.clip(np.asarray(t, float), 0, 1) * (len(stops) - 1)
    i = np.minimum(t.astype(int), len(stops) - 2)
    f = (t - i)[..., None]
    return stops[i] * (1 - f) + stops[i + 1] * f


def render(pos: np.ndarray, faces: list[list[int]] | np.ndarray, view: str = "front", size: int = 512,
           values: np.ndarray | None = None, wire: bool = False, frame: tuple[np.ndarray, np.ndarray] | None = None,
           pitch: float = 0.0, label: str = "", marks: list | None = None, dots: list | None = None) -> Image.Image:
    """faces: lists of vertex indices (tris or quads). values: per-vertex 0..1 for a heat colour, else clay grey.
    frame: (lo, hi) world box to fit, so several pictures share one scale. marks: world points drawn as red dots
    with a horizontal tick (landmarks), over the mesh. dots: world points drawn as small blue dots (rings)."""
    r = _rot(VIEWS.get(view, 0.0), pitch)
    p = np.asarray(pos, float) @ r.T
    if frame is None:
        lo, hi = p.min(0), p.max(0)
    else:
        corners = np.array([[x, y, z] for x in (frame[0][0], frame[1][0]) for y in (frame[0][1], frame[1][1])
                            for z in (frame[0][2], frame[1][2])]) @ r.T
        lo, hi = corners.min(0), corners.max(0)
    span = max(hi[0] - lo[0], hi[1] - lo[1]) * 1.06
    cx, cy = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2
    sx = (p[:, 0] - cx) / span * size + size / 2
    sy = size / 2 - (p[:, 1] - cy) / span * size
    img = Image.new("RGB", (size, size), (246, 244, 240))
    d = ImageDraw.Draw(img)
    light = np.array([0.35, 0.45, 0.82]); light /= np.linalg.norm(light)
    order = []
    for k, f in enumerate(faces):
        f = list(f)
        q = p[f]
        n = np.cross(q[1] - q[0], q[2] - q[0])
        if len(f) == 4:
            n = n + np.cross(q[2] - q[0], q[3] - q[0])
        ln = np.linalg.norm(n)
        if ln == 0 or n[2] <= 0:  # back-facing (counter-clockwise front faces, as glTF and three)
            continue
        order.append((q[:, 2].mean(), k, f, float(np.dot(n / ln, light))))
    order.sort(key=lambda o: o[0])
    for _, k, f, lam in order:
        shade = 0.35 + 0.65 * max(lam, 0.0)
        base = heat(float(np.mean(values[f]))).reshape(3) if values is not None else np.array([198, 192, 184], float)
        col = tuple(int(c) for c in np.clip(base * shade, 0, 255))
        poly = [(float(sx[i]), float(sy[i])) for i in f]
        d.polygon(poly, fill=col, outline=(70, 70, 70) if wire else None)
    for m in dots or []:
        q = np.asarray(m, float) @ r.T
        mx, my = (q[0] - cx) / span * size + size / 2, size / 2 - (q[1] - cy) / span * size
        d.ellipse([mx - 1.5, my - 1.5, mx + 1.5, my + 1.5], fill=(30, 80, 200))
    for m in marks or []:
        q = np.asarray(m, float) @ r.T
        mx, my = (q[0] - cx) / span * size + size / 2, size / 2 - (q[1] - cy) / span * size
        d.line([(mx - 14, my), (mx + 14, my)], fill=(200, 30, 30), width=1)
        d.ellipse([mx - 3, my - 3, mx + 3, my + 3], fill=(200, 30, 30))
    if label:
        d.text((8, 6), label, fill=(30, 30, 30), font=ImageFont.load_default())
    return img


def sheet(images: list[Image.Image], cols: int, title: str = "") -> Image.Image:
    """a contact sheet"""
    w, h = images[0].size
    rows = (len(images) + cols - 1) // cols
    top = 28 if title else 0
    out = Image.new("RGB", (w * cols, h * rows + top), (255, 255, 255))
    if title:
        ImageDraw.Draw(out).text((10, 8), title, fill=(0, 0, 0), font=ImageFont.load_default())
    for k, im in enumerate(images):
        out.paste(im, ((k % cols) * w, top + (k // cols) * h))
    return out
