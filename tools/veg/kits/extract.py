"""Blender (headless): a downloaded plant model's meshes as arrays, for the kit builders (tools/veg/kits/*.py).

Kobina, 12 Dec 2026: "look around the project and the external hard drive for actual models for these plants and let's
use them. we can customise them and make them lower poly". Blender reads every GLB we have (the flight-sim copies are
meshopt-compressed, which plain readers cannot); this writes what it read, and nothing of Blender is used after.

    Blender -b -P tools/veg/kits/extract.py -- <model.glb> <out.npz>

<out.npz>: for each mesh object `<i>`: `<i>_name`, `<i>_mat` (its material's name), `<i>_pos` and `<i>_nrm` (float32 n x 3,
metres, Y up as the game and glTF have it, the nodes' transforms applied), `<i>_uv` (n x 2, glTF's v: 0 at the image's
top), `<i>_tri` (int32 t x 3, corner indices: a vertex per triangle corner, so seams stay seams), `<i>_isl` (int32 t: the
connected piece each triangle is in).
"""
import bpy, bmesh, sys
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:]
src, out = argv[0], argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
arrays = {}
objs = sorted([o for o in bpy.data.objects if o.type == 'MESH'], key=lambda o: o.name)
for i, o in enumerate(objs):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.transform(o.matrix_world)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.faces.ensure_lookup_table()
    uvl = bm.loops.layers.uv.active
    # (the pieces: faces joined through shared vertices)
    isl = np.full(len(bm.faces), -1, np.int32)
    k = 0
    for f in bm.faces:
        if isl[f.index] >= 0:
            continue
        st = [f]
        isl[f.index] = k
        while st:
            g = st.pop()
            for v in g.verts:
                for h in v.link_faces:
                    if isl[h.index] < 0:
                        isl[h.index] = k
                        st.append(h)
        k += 1
    pos, nrm, uv = [], [], []
    for f in bm.faces:
        for l in f.loops:
            c, n = l.vert.co, (l.vert.normal if f.smooth else f.normal)
            # (Blender's Z up back to glTF's Y up: x, z, -y)
            pos.append((c.x, c.z, -c.y))
            nrm.append((n.x, n.z, -n.y))
            u = l[uvl].uv if uvl else (0.0, 0.0)
            uv.append((u[0], 1.0 - u[1]))
    t = len(bm.faces)
    arrays[f'{i}_name'] = np.array(o.name)
    arrays[f'{i}_mat'] = np.array(o.data.materials[0].name if o.data.materials else '')
    arrays[f'{i}_pos'] = np.array(pos, np.float32)
    arrays[f'{i}_nrm'] = np.array(nrm, np.float32)
    arrays[f'{i}_uv'] = np.array(uv, np.float32)
    arrays[f'{i}_tri'] = np.arange(3 * t, dtype=np.int32).reshape(t, 3)
    arrays[f'{i}_isl'] = isl
    print(f'extract: {o.name}: {t} triangles, {k} pieces')
arrays['count'] = np.array(len(objs))
np.savez_compressed(out, **arrays)
