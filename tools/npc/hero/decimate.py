"""Run inside Blender (dress.py and build.py do): fewer triangles for each mesh in an .npz, its UVs (and bone weights,
where it has them) carried along.

    Blender --background --factory-startup --python tools/npc/hero/decimate.py -- in.npz out.npz

In: `count`, and per mesh i: p{i} (n x 3), t{i} (triangles), uv{i} (n x 2), r{i} (the share of triangles to keep),
optionally w{i} (n x bones) and k{i} (n, 1 where a vertex is kept as it is: a shirt's panels' seams, where its
colours meet, would zigzag across them). The mesh is welded where its vertices share a place (its UV seams stay, as the loops'
UVs), cut down by Blender's collapse decimation, and split again where a place has more than one UV. Out: p{i}, t{i},
uv{i}, n{i} (smooth normals across the seams), w{i} where given."""
import sys

import bmesh
import bpy
import numpy as np

src, dst = sys.argv[sys.argv.index("--") + 1:][:2]
d = np.load(src)
out = {}
for i in range(int(d["count"])):
    p, tri, uv, ratio = d[f"p{i}"], d[f"t{i}"], d[f"uv{i}"], float(d[f"r{i}"])
    w = d[f"w{i}"] if f"w{i}" in d else None
    kp = d[f"k{i}"] if f"k{i}" in d else None
    me = bpy.data.meshes.new(f"m{i}")
    me.from_pydata(p.tolist(), [], tri.tolist())
    me.update()
    lay = me.uv_layers.new(name="uv")
    loops = np.zeros(len(me.loops), np.int64)
    me.loops.foreach_get("vertex_index", loops)
    lay.data.foreach_set("uv", uv[loops].ravel())
    ob = bpy.data.objects.new(f"o{i}", me)
    bpy.context.collection.objects.link(ob)
    if w is not None:
        for b in range(w.shape[1]):
            vg = ob.vertex_groups.new(name=f"b{b}")
            for k in np.nonzero(w[:, b] > 0)[0]:
                vg.add([int(k)], float(w[k, b]), "REPLACE")
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    bm.to_mesh(me)
    bm.free()
    if kp is not None:
        # (the vertices it may collapse, after the welding: a kept one's place keeps it)
        free = ob.vertex_groups.new(name="free")
        # (by place, to 10 microns: Blender keeps its coordinates as float32)
        key = lambda q: tuple(np.round(np.asarray(q, np.float32).astype(np.float64), 5))
        kept = {key(q) for q in p[kp > 0]}
        loose = [v.index for v in me.vertices if key(v.co) not in kept]
        free.add(loose, 1.0, "REPLACE")
        print(f"decimating mesh {i}: {len(me.vertices) - len(loose)} of its {len(me.vertices)} vertices kept")
    if ratio < 0.999:
        mod = ob.modifiers.new("d", "DECIMATE")
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        if kp is not None:
            mod.vertex_group = "free"
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    m2 = ev.to_mesh()
    m2.calc_loop_triangles()
    P = np.zeros(len(m2.vertices) * 3)
    m2.vertices.foreach_get("co", P)
    P = P.reshape(-1, 3)
    LT = np.zeros(len(m2.loop_triangles) * 3, np.int64)
    m2.loop_triangles.foreach_get("loops", LT)
    LV = np.zeros(len(m2.loops), np.int64)
    m2.loops.foreach_get("vertex_index", LV)
    LUV = np.zeros(len(m2.loops) * 2)
    m2.uv_layers.active.data.foreach_get("uv", LUV)
    LUV = LUV.reshape(-1, 2)
    # smooth normals by place (area weighted)
    T0 = LV[LT].reshape(-1, 3)
    fn = np.cross(P[T0[:, 1]] - P[T0[:, 0]], P[T0[:, 2]] - P[T0[:, 0]])
    VN = np.zeros_like(P)
    np.add.at(VN, T0.ravel(), np.repeat(fn, 3, axis=0))
    VN /= np.linalg.norm(VN, axis=1, keepdims=True) + 1e-12
    # (a vertex out for each place and UV it has)
    key = np.c_[LV[LT], np.round(LUV[LT] * 65536).astype(np.int64)]
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    lt = LT[first]
    out[f"p{i}"] = P[LV[lt]]
    out[f"uv{i}"] = LUV[lt]
    out[f"n{i}"] = VN[LV[lt]]
    out[f"t{i}"] = inv.reshape(-1, 3)
    if w is not None:
        W = np.zeros((len(P), w.shape[1]))
        for v in m2.vertices:
            for g in v.groups:
                W[v.index, g.group] = g.weight
        out[f"w{i}"] = W[LV[lt]]
    ev.to_mesh_clear()
    print(f"decimated mesh {i}: {len(tri)} -> {len(out[f't{i}'])} triangles, {len(out[f'p{i}'])} vertices")
np.savez(dst, **out)
