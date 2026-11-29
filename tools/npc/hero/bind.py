"""Run inside Blender (skin.py does): a mesh bound to a skeleton by Blender's automatic weights (bone heat: each vertex
takes its nearest bones that it can see through the body, and the shares are then eased over the surface, so an arm
hanging against the trunk and the trunk beside it keep to their own bones).

    Blender --background --factory-startup --python tools/npc/hero/bind.py -- in.npz out.npz

In: p (n x 3, places welded: one a place), t (triangles), heads and tails (bones x 3), parents (bones; -1 none).
The mesh is first made a surface Blender can solve on (a rip's is not: slivers with no area, faces wound against
their neighbours, small holes): places closer than 0.01 mm made one, what has no area dissolved, loose bits dropped,
the faces wound alike, holes of up to 12 edges filled.
Out: p (the places bound, as cleaned), w (their shares, places x bones; a row of none where it found no bone)."""
import sys

import bmesh
import bpy
import numpy as np

src, dst = sys.argv[sys.argv.index("--") + 1:][:2]
d = np.load(src)
p, tri, heads, tails, parents = d["p"], d["t"], d["heads"], d["tails"], d["parents"]
nb = len(heads)

me = bpy.data.meshes.new("body")
me.from_pydata(p.tolist(), [], tri.tolist())
me.update()
bm = bmesh.new()
bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bmesh.ops.dissolve_degenerate(bm, dist=2e-5, edges=bm.edges)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=12)
bmesh.ops.triangulate(bm, faces=bm.faces)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(me)
bm.free()
me.update()
print(f"cleaned: {len(me.vertices)} places, {len(me.polygons)} faces")
ob = bpy.data.objects.new("body", me)
bpy.context.collection.objects.link(ob)

arm = bpy.data.armatures.new("rig")
ao = bpy.data.objects.new("rig", arm)
bpy.context.collection.objects.link(ao)
bpy.context.view_layer.objects.active = ao
bpy.ops.object.mode_set(mode="EDIT")
bones = []
for i in range(nb):
    eb = arm.edit_bones.new(f"b{i}")
    eb.head, eb.tail = heads[i].tolist(), tails[i].tolist()
    bones.append(eb)
for i in range(nb):
    if parents[i] >= 0:
        bones[i].parent = bones[int(parents[i])]
bpy.ops.object.mode_set(mode="OBJECT")

bpy.ops.object.select_all(action="DESELECT")
ob.select_set(True)
ao.select_set(True)
bpy.context.view_layer.objects.active = ao
bpy.ops.object.parent_set(type="ARMATURE_AUTO")

n = len(ob.data.vertices)
w = np.zeros((n, nb))
which = {g.index: int(g.name[1:]) for g in ob.vertex_groups if g.name.startswith("b")}
for v in ob.data.vertices:
    for g in v.groups:
        if g.group in which:
            w[v.index, which[g.group]] = g.weight
at = np.zeros(n * 3)
ob.data.vertices.foreach_get("co", at)
np.savez(dst, p=at.reshape(n, 3), w=w)
print(f"bound: {n} places, {int((w.sum(1) < 1e-6).sum())} with no bone")
