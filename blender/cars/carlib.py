"""What blender/cars/build_car.py works with: the reference a car is measured from (tools/models/carref.py), small
geometry helpers, the parts' ids and colours, and the renders that lay a build beside its reference.

Axes (Blender): +X forward, +Y the car's left, +Z up; on the ground, its footprint centred.
"""
from __future__ import annotations

import json
from math import cos, radians, sin
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
FIT = ROOT / "models" / "fit"

# part ids, as src/npc/materials.ts shades them (blender/npc/accra_vehicles.py has the same)
BASE, PAINT, METAL, GLASS, RUBBER, PLASTIC, HEAD, TAIL, MIRROR, TRIM = 0, 1, 2, 3, 5, 6, 7, 8, 9, 10
#: viewport colours of the parts, for the renders (linear)
SHOW = {BASE: (0.35, 0.35, 0.35), PAINT: (0.55, 0.6, 0.68), METAL: (0.75, 0.75, 0.78), GLASS: (0.02, 0.03, 0.035), RUBBER: (0.02, 0.02, 0.02),
        PLASTIC: (0.045, 0.045, 0.05), HEAD: (0.85, 0.87, 0.9), TAIL: (0.5, 0.02, 0.02), MIRROR: (0.6, 0.62, 0.65), TRIM: (0.08, 0.08, 0.08)}


class Ref:
    """the converted model's outside (no wheels, cabin or mirrors: tools/models/carref.py) and its landmarks"""

    def __init__(self, cid: str):
        z = np.load(FIT / cid / "ref.npz")
        self.P, self.T, self.part, self.col = z["P"], z["T"], z["part"], z["col"]
        self.bvh = BVHTree.FromPolygons([tuple(map(float, p)) for p in self.P], [tuple(map(int, t)) for t in self.T], all_triangles=True)
        self.lm = json.loads((FIT / cid / "landmarks.json").read_text())
        s = self.lm["size"]
        self.front, self.rear, self.H, self.flank = s["front"], s["rear"], s["height"], s["flank"]
        self.windows = [np.array(w) for w in self.lm.get("windows", [])]

    def ray(self, o, d, far: float = 30.0):
        loc, nrm, i, _ = self.bvh.ray_cast(Vector(o), Vector(d).normalized(), far)
        return (loc, nrm, i) if loc is not None else (None, None, None)

    def hit(self, o, d, far: float = 30.0):
        """the first hit's point, or None"""
        return self.ray(o, d, far)[0]

    def colour(self, i: int) -> np.ndarray:
        """a reference triangle's colour (sRGB, 0..1)"""
        return self.col[i].astype(np.float32) / 255

    def window_span(self, x: float, bottom: bool):
        """the side windows' lowest (or highest) edge at x, and which window; None where there is none"""
        best = None
        for k, poly in enumerate(self.windows):
            n = len(poly)
            for a in range(n):
                (x0, z0), (x1, z1) = poly[a], poly[(a + 1) % n]
                if (x0 - x) * (x1 - x) <= 0 and x0 != x1:
                    z = z0 + (z1 - z0) * (x - x0) / (x1 - x0)
                    if best is None or (z < best[0] if bottom else z > best[0]):
                        best = (z, k)
        return best


def smooth(a: np.ndarray, sigma: float, axis: int = 0, wrap: bool = False) -> np.ndarray:
    """a Gaussian along one axis, the ends held (reflected) or wrapped"""
    if sigma <= 0:
        return a
    r = int(3 * sigma + 0.5)
    w = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    w /= w.sum()
    a = np.moveaxis(np.asarray(a, np.float64), axis, 0)
    if len(a) < 3:
        return np.moveaxis(a, 0, axis)
    r = min(r, len(a) - 2)
    w = w[len(w) // 2 - r: len(w) // 2 + r + 1]
    w /= w.sum()
    pad = np.concatenate([a[-r:], a, a[:r]], 0) if wrap else np.concatenate([a[r:0:-1], a, a[-2:-r - 2:-1]], 0)
    out = sum(w[k] * pad[k:k + len(a)] for k in range(2 * r + 1))
    return np.moveaxis(out, 0, axis)


def median_filter(a: np.ndarray, h: int) -> np.ndarray:
    return np.array([np.median(a[max(0, k - h):k + h + 1], axis=0) for k in range(len(a))])


def arc(pts: np.ndarray) -> np.ndarray:
    d = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    return np.concatenate([[0.0], np.cumsum(d)])


def at(pts: np.ndarray, s_arc: np.ndarray, s: float) -> np.ndarray:
    """the point at arc length s along a polyline"""
    k = int(np.clip(np.searchsorted(s_arc, s) - 1, 0, len(pts) - 2))
    f = 0.0 if s_arc[k + 1] == s_arc[k] else (s - s_arc[k]) / (s_arc[k + 1] - s_arc[k])
    return pts[k] + (pts[k + 1] - pts[k]) * float(np.clip(f, 0, 1))


def clear_scene() -> None:
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)


def colour(ob, rgb_per_face) -> None:
    """face colours as a corner colour attribute named Col (what the workbench shows with VERTEX colours)"""
    me = ob.data
    if "Col" in me.color_attributes:
        me.color_attributes.remove(me.color_attributes["Col"])
    a = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    cols = np.zeros((len(me.loops), 4), np.float32)
    cols[:, 3] = 1.0
    for p, c in zip(me.polygons, rgb_per_face):
        cols[p.loop_start:p.loop_start + p.loop_total, :3] = c
    a.data.foreach_set("color", cols.ravel())


def ref_object(ref: Ref):
    me = bpy.data.meshes.new("reference")
    me.from_pydata([tuple(map(float, p)) for p in ref.P], [], [tuple(map(int, t)) for t in ref.T])
    ob = bpy.data.objects.new("reference", me)
    bpy.context.scene.collection.objects.link(ob)
    colour(ob, [tuple(c) for c in (ref.col.astype(np.float32) / 255) ** 2.2])
    return ob


def render(rows, path: Path, views=((1, 1, 0.5), (-1, -1, 0.5), (0, 1, 0.0)), size=(760, 440)) -> None:
    """a sheet: `rows` of (objects, shading 'STUDIO' | 'MATCAP', colour type 'VERTEX' | 'SINGLE') by `views` (the way to
    the camera: front left above, back right above, the left side), orthographic"""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    sh = scene.display.shading
    sh.show_backface_culling = False
    sh.show_specular_highlight = True
    try:
        sh.show_cavity = True
        sh.cavity_type = "WORLD"
    except Exception:
        pass
    if scene.world is None:
        scene.world = bpy.data.worlds.new("World")
    scene.world.color = (0.82, 0.84, 0.87)
    W, H = size
    scene.render.resolution_x, scene.render.resolution_y = W, H
    scene.render.image_settings.file_format = "PNG"
    cam = bpy.data.objects.get("cam") or bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    if cam.name not in scene.collection.objects:
        scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = "ORTHO"
    L = max(o.dimensions.x for r in rows for o in r[0])
    cam.data.ortho_scale = L * 1.12
    tmp = path.parent / "_tiles"
    tmp.mkdir(exist_ok=True)
    tiles = []
    every = [o for r in rows for o in r[0]]
    for vi, v in enumerate(views):
        d = Vector(v).normalized()
        cam.location = Vector((0, 0, 0.7)) + d * (L * 3)
        cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
        for ri, (objs, light, ct) in enumerate(rows):
            for o in scene.objects:
                o.hide_render = o is not cam and (o not in objs)
            sh.light = light
            sh.color_type = ct
            if light == "MATCAP":
                sh.studio_light = "check_reflection_horizontal.exr"
                sh.single_color = (0.8, 0.8, 0.8)
            else:
                sh.studio_light = "Default"
            p = tmp / f"{vi}-{ri}.png"
            scene.render.filepath = str(p)
            bpy.ops.render.render(write_still=True)
            tiles.append((vi, ri, p))
    nv, nr = len(views), len(rows)
    sheet = np.ones((nr * H, nv * W, 4), np.float32)
    for vi, ri, p in tiles:
        im = bpy.data.images.load(str(p))
        px = np.array(im.pixels[:], np.float32).reshape(H, W, 4)
        sheet[(nr - 1 - ri) * H:(nr - ri) * H, vi * W:(vi + 1) * W] = px
        bpy.data.images.remove(im)
        p.unlink()
    tmp.rmdir()
    img = bpy.data.images.new("sheet", nv * W, nr * H, alpha=False)
    img.pixels.foreach_set(sheet.ravel())
    img.filepath_raw = str(path)
    img.file_format = "JPEG"
    img.save()
    bpy.data.images.remove(img)
    for o in scene.objects:
        o.hide_render = False
    del every


def write_npz(path: Path, objs) -> None:
    """every object's triangles in the scene's frame, and their part (the face attribute `part`, or the object's)"""
    P, T, part = [], [], []
    n0 = 0
    for ob in objs:
        me = ob.data
        me.calc_loop_triangles()
        v = np.array([tuple(ob.matrix_world @ x.co) for x in me.vertices], np.float32)
        t = np.array([tuple(lt.vertices) for lt in me.loop_triangles], np.int32)
        fp = me.attributes.get("part")
        if fp is not None:
            vals = np.zeros(len(me.polygons), np.int32)
            fp.data.foreach_get("value", vals)
            pt = np.array([vals[lt.polygon_index] for lt in me.loop_triangles], np.uint8)
        else:
            pt = np.full(len(t), int(ob.get("part", PAINT)), np.uint8)
        P.append(v); T.append(t + n0); part.append(pt)
        n0 += len(v)
    np.savez_compressed(path, P=np.concatenate(P), T=np.concatenate(T), part=np.concatenate(part))
