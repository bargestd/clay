"""Run inside Blender (lowpoly.py does): fewer triangles for each mesh in an .npz, its bone weights carried along.

    Blender --background --factory-startup --python tools/npc/people/decimate_blender.py -- in.npz out.npz

In: `count`, and per mesh i: p{i} (n x 3), t{i} (triangles), w{i} (n x bones), r{i} (the share of triangles to keep),
s{i} (1: keep it symmetric across x). Out: p{i}, t{i}, w{i}. Blender's collapse decimation, which interpolates the
vertex groups the weights ride in."""
import sys

import bpy
import numpy as np

src, dst = sys.argv[sys.argv.index("--") + 1:][:2]
d = np.load(src)
out = {}
for i in range(int(d["count"])):
    p, tri, w, ratio = d[f"p{i}"], d[f"t{i}"], d[f"w{i}"], float(d[f"r{i}"])
    me = bpy.data.meshes.new(f"m{i}")
    me.from_pydata(p.tolist(), [], tri.tolist())
    me.update()
    ob = bpy.data.objects.new(f"o{i}", me)
    bpy.context.collection.objects.link(ob)
    for b in range(w.shape[1]):
        vg = ob.vertex_groups.new(name=f"b{b}")
        for k in np.nonzero(w[:, b] > 0)[0]:
            vg.add([int(k)], float(w[k, b]), "REPLACE")
    if ratio < 0.999:
        mod = ob.modifiers.new("d", "DECIMATE")
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        if int(d[f"s{i}"]):
            mod.use_symmetry = True
            mod.symmetry_axis = "X"
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    m2 = ev.to_mesh()
    m2.calc_loop_triangles()
    P = np.array([v.co[:] for v in m2.vertices], np.float64).reshape(-1, 3)
    T = np.array([lt.vertices[:] for lt in m2.loop_triangles], np.int64).reshape(-1, 3)
    W = np.zeros((len(P), w.shape[1]))
    for v in m2.vertices:
        for g in v.groups:
            W[v.index, g.group] = g.weight
    out[f"p{i}"], out[f"t{i}"], out[f"w{i}"] = P, T, W
    ev.to_mesh_clear()
np.savez(dst, **out)
print("decimated", int(d["count"]), "meshes")
