"""How much of a car's visible surface shows its back: what a renderer that draws one side (the game's vehicles) loses.
Rays from eight directions round the car and from above, on a 2 cm grid over its outline; at each ray's first hit, the
face's own normal (its winding) facing away from the ray is a back face, and in the game a hole.

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python tools/models/backfaces.py -- <glb>...
"""
import sys
from math import cos, radians, sin

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

files = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
for path in files:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    dg = bpy.context.evaluated_depsgraph_get()
    verts, polys = [], []
    for ob in bpy.context.scene.objects:
        if ob.type != "MESH":
            continue
        me = ob.evaluated_get(dg).to_mesh()
        n0 = len(verts)
        verts += [tuple(ob.matrix_world @ v.co) for v in me.vertices]
        polys += [tuple(n0 + i for i in p.vertices) for p in me.polygons]
    bvh = BVHTree.FromPolygons(verts, polys)
    P = np.array(verts)
    lo, hi = P.min(0), P.max(0)
    c = (lo + hi) / 2
    R = float(np.linalg.norm(hi - lo))
    out = []
    dirs = [(radians(a), 0.0) for a in range(0, 360, 45)] + [(0.0, radians(89.0))]
    for az, el in dirs:
        d = Vector((cos(az) * cos(el), sin(az) * cos(el), sin(el)))            # from the car towards the camera
        u = d.orthogonal().normalized()
        v = d.cross(u)
        hits = back = 0
        for a in np.arange(-R / 2, R / 2, 0.02):
            for b in np.arange(-R / 2, R / 2, 0.02):
                o = Vector(c) + d * R + u * a + v * b
                loc, n, i, _ = bvh.ray_cast(o, -d, 2 * R)
                if loc is None:
                    continue
                hits += 1
                if n.dot(d) < 0:
                    back += 1
        out.append(f"{back / max(hits, 1):5.1%}")
    name = path.split("/")[-1]
    print(f"BACK {name:52s} sides {' '.join(out[:8])}  top {out[8]}")
