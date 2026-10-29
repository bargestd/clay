"""One model into game-ready glTF, in Blender (run by tools/models/convert.mjs, one Blender a model):

  Blender -b --factory-startup --python tools/models/convert.py -- --in <model> --out <dir> --name <slug>
      [--lods 15000,4000,1000] [--tex 1024] [--length <m>] [--turn <deg>] [--weld 0.0005] [--fix-normals auto|on|off]

1. imports it: .dae with tools/models/collada.py (Blender 5 has no COLLADA importer), .glb / .gltf / .fbx / .obj with
   Blender's own;
2. joins it into one mesh in metres, its length along +X, the middle of its footprint at the origin, standing on z = 0
   (`--length` scales it to a real length; `--turn` turns it about the vertical when its front is not at +X);
3. cleans it: drops loose edges and points, welds what touches (`--weld` m), dissolves degenerate faces, keeps one of
   faces that share all their corners (SketchUp's two-sided export, Sketchfab's z-fighting doubles), points the faces
   outward where the source cannot be trusted to (SketchUp's reversed faces: `--fix-normals auto` does it for .dae),
   shades by angle, merges materials that look the same and drops unused ones, shrinks textures to `--tex` px;
4. makes a level of detail for each count in `--lods` (collapse decimation, mirrored across the car's width so both
   sides stay the same), and writes `<name>.glb` (the first), `<name>-lod1.glb`, ... with WebP textures and the
   model's credits in each node's extras;
5. renders `<name>-sheet.jpg` (the source and each level, from the front and from the back) and writes report.json.
"""
import json
import math
import os
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from collada import import_collada  # noqa: E402


def args():
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    o = {'lods': '15000,4000,1000', 'tex': '1024', 'length': '', 'turn': '0', 'weld': '0.0005', 'fix-normals': 'auto',
         'sheet': '1', 'credits': '{}', 'symmetry': '0', 'ref': '0'}
    k = None
    for x in a:
        if x.startswith('--'):
            k = x[2:]
            o[k] = '1'
        elif k:
            o[k] = x
            k = None
    return o


O = args()
T0 = time.time()
REPORT = {'input': O['in'], 'name': O['name'], 'warnings': []}


def log(*m):
    print(f'[{time.time() - T0:6.1f}s]', *m, flush=True)


def parts_of(me):
    """each vertex's connected part (a label per vertex: the smallest vertex index in it)"""
    ed = np.zeros(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get('vertices', ed)
    ed = ed.reshape(-1, 2)
    lab = np.arange(len(me.vertices))
    while len(ed):
        a = np.minimum(lab[ed[:, 0]], lab[ed[:, 1]])
        new = lab.copy()
        np.minimum.at(new, ed[:, 0], a)
        np.minimum.at(new, ed[:, 1], a)
        new = new[new]
        if np.array_equal(new, lab):
            break
        lab = new
    return lab


def area(me):
    a = np.zeros(len(me.polygons), dtype=np.float32)
    me.polygons.foreach_get('area', a)
    return float(a.sum())


def surface(me):
    """a BVH of the mesh's faces, and points spread over them (a face's centre, the larger faces more often)"""
    v = np.zeros(len(me.vertices) * 3, dtype=np.float32)
    me.vertices.foreach_get('co', v)
    v = v.reshape(-1, 3)
    ls = np.zeros(len(me.polygons), dtype=np.int64)
    me.polygons.foreach_get('loop_start', ls)
    lt = np.zeros(len(me.polygons), dtype=np.int64)
    me.polygons.foreach_get('loop_total', lt)
    lv = np.zeros(len(me.loops), dtype=np.int64)
    me.loops.foreach_get('vertex_index', lv)
    polys = [lv[a:a + n].tolist() for a, n in zip(ls, lt)]
    tree = BVHTree.FromPolygons(v.tolist(), polys, all_triangles=False)
    c = np.zeros(len(me.polygons) * 3, dtype=np.float32)
    me.polygons.foreach_get('center', c)
    a = np.zeros(len(me.polygons), dtype=np.float32)
    me.polygons.foreach_get('area', a)
    rng = np.random.default_rng(7)
    k = rng.choice(len(a), size=min(6000, len(a)), p=a / a.sum()) if a.sum() > 0 else np.arange(min(6000, len(a)))
    return tree, c.reshape(-1, 3)[k]


def gap(tree, pts):
    """how far points lie from a surface: the 98th percentile of their distances (m)"""
    d = []
    for p in pts:
        hit = tree.find_nearest(Vector(p))
        d.append(hit[3] if hit[0] is not None else 1e9)
    return float(np.percentile(d, 98))


def mat_colour(mt):
    """a material's colour seen from afar (linear rgb): its texture's mean where it has one, its base colour where not;
    glass dark"""
    if mt is None:
        return (0.5, 0.5, 0.5)
    if mt.get('source_alpha', 1.0) < 0.6:
        return (0.02, 0.025, 0.03)
    if mt.use_nodes and mt.node_tree:
        for n in mt.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                a = n.inputs.get('Alpha')
                if a is not None and not a.is_linked and a.default_value < 0.6:
                    return (0.02, 0.025, 0.03)
                bc = n.inputs['Base Color']
                if bc.is_linked:
                    src_node = bc.links[0].from_node
                    img = getattr(src_node, 'image', None)
                    if img is not None and img.size[0] > 0:
                        px = np.array(img.pixels[:], dtype=np.float32).reshape(-1, img.channels)[:, :3]
                        m = px.mean(0)
                        if img.colorspace_settings.name.lower().startswith('srgb') and not img.is_float:
                            m = np.where(m <= 0.04045, m / 12.92, ((m + 0.055) / 1.055) ** 2.4)
                        return tuple(float(x) for x in m)
                    return (0.5, 0.5, 0.5)
                return tuple(bc.default_value[:3])
    return tuple(mt.diffuse_color[:3])


def outline(me, size, n=96):
    """the mesh's silhouettes from above, the side and the front: occupancy grids of points spread over its faces
    (about 200,000, by area), grown by a cell to close the gaps between samples"""
    v = np.zeros(len(me.vertices) * 3, dtype=np.float32)
    me.vertices.foreach_get('co', v)
    v = v.reshape(-1, 3)
    tm = me.copy()
    bm = bmesh.new()
    bm.from_mesh(tm)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(tm)
    bm.free()
    lv = np.zeros(len(tm.loops), dtype=np.int64)
    tm.loops.foreach_get('vertex_index', lv)
    t = v[lv.reshape(-1, 3)]
    bpy.data.meshes.remove(tm)
    a = 0.5 * np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1)
    rng = np.random.default_rng(3)
    k = rng.choice(len(t), size=200000, p=a / a.sum()) if a.sum() > 0 else np.zeros(0, dtype=np.int64)
    r1, r2 = rng.random(len(k)), rng.random(len(k))
    s1 = np.sqrt(r1)
    pts = t[k, 0] * (1 - s1)[:, None] + t[k, 1] * (s1 * (1 - r2))[:, None] + t[k, 2] * (s1 * r2)[:, None]
    cell = max(size) / n
    lo = np.array([-size[0] / 2, -size[1] / 2, 0.0])
    ij = np.clip(((pts - lo) / cell).astype(int), 0, n - 1)
    grids = []
    for a_, b_ in ((0, 1), (0, 2), (1, 2)):
        g = np.zeros((n, n), dtype=bool)
        g[ij[:, a_], ij[:, b_]] = True
        g = g | np.roll(g, 1, 0) | np.roll(g, -1, 0) | np.roll(g, 1, 1) | np.roll(g, -1, 1)
        grids.append(g)
    return grids


def same_outline(src_g, me, size):
    """how much a level's silhouettes cover the source's: the worst of the three views' intersection over union"""
    g = outline(me, size)
    return min(float((x & y).sum()) / max(float((x | y).sum()), 1.0) for x, y in zip(src_g, g))


def holes(me):
    """the share of its edges a mesh has on an open border (a voxel shell has none until decimation tears it)"""
    bm = bmesh.new()
    bm.from_mesh(me)
    n = sum(1 for e in bm.edges if len(e.link_faces) < 2)
    t = max(len(bm.edges), 1)
    bm.free()
    return n / t


def colour_from(base, me_, length):
    """bakes the source's colour, as seen from outside along each vertex's normal, into a level's vertices; one
    material that reads them"""
    tree, _ = surface(base)
    mi = np.zeros(len(base.polygons), dtype=np.int64)
    base.polygons.foreach_get('material_index', mi)
    cols = [mat_colour(m) for m in base.materials] or [(0.5, 0.5, 0.5)]
    v = np.zeros(len(me_.vertices) * 3, dtype=np.float32)
    me_.vertices.foreach_get('co', v)
    nrm = np.zeros(len(me_.vertices) * 3, dtype=np.float32)
    me_.vertices.foreach_get('normal', nrm)
    rgba = np.ones((len(me_.vertices), 4), dtype=np.float32)
    reach = 0.25 * length
    for k, (p, n) in enumerate(zip(v.reshape(-1, 3), nrm.reshape(-1, 3))):
        o = Vector(p) + Vector(n) * reach
        hit = tree.ray_cast(o, -Vector(n), reach * 1.5)
        if hit[2] is None:
            hit = tree.find_nearest(Vector(p))
        rgba[k, :3] = cols[min(int(mi[hit[2]]) if hit[2] is not None else 0, len(cols) - 1)]
    ca = me_.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
    ca.data.foreach_set('color', rgba.ravel())
    mt = bpy.data.materials.get('far') or bpy.data.materials.new('far')
    mt.use_nodes = True
    bsdf = next(n for n in mt.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    if not bsdf.inputs['Base Color'].is_linked:
        vc = mt.node_tree.nodes.new('ShaderNodeVertexColor')
        vc.layer_name = 'Col'
        mt.node_tree.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.45
    me_.materials.clear()
    me_.materials.append(mt)
    me_.shade_smooth()


def shell(base, want, length):
    """a far level made of the model's outer shell: a voxel remesh (about 1.2% of the length a voxel, finer if that
    leaves too few faces), decimated to `want`, its colour from the nearest face of the source baked into its
    vertices, one material: for the levels collapse decimation cannot make (open, double-skinned panels)"""
    vs, me_ = 0.012 * length, None
    for attempt in range(4):
        vox = None
        for _ in range(4):
            ob = bpy.data.objects.new('vox', base.copy())
            scene.collection.objects.link(ob)
            rm = ob.modifiers.new('remesh', 'REMESH')
            rm.mode = 'VOXEL'
            rm.voxel_size = vs
            dg = bpy.context.evaluated_depsgraph_get()
            vox = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
            tmp = ob.data
            bpy.data.objects.remove(ob, do_unlink=True)
            bpy.data.meshes.remove(tmp)
            if tris(vox) >= want * 2 or vs < 0.004 * length:
                break
            bpy.data.meshes.remove(vox)
            vs *= 0.7
        ob = bpy.data.objects.new('vox', vox)
        scene.collection.objects.link(ob)
        d = ob.modifiers.new('decimate', 'DECIMATE')
        d.ratio = min(1.0, want / max(tris(vox), 1))
        d.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get()
        cand = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.meshes.remove(vox)
        # (around open panels the voxels make a thin double wall, which decimation tears into holes: coarser voxels
        # fuse its two sides into one solid)
        h = holes(cand)
        if h < 0.01 or attempt == 3:
            me_ = cand
            break
        log(f'  shell of {vs * 100:.1f} cm voxels has holes ({h:.1%} of its edges open): coarser')
        bpy.data.meshes.remove(cand)
        vs *= 1.6
    # colours: each vertex the colour of the source's nearest face
    tree, _ = surface(base)
    mi = np.zeros(len(base.polygons), dtype=np.int64)
    base.polygons.foreach_get('material_index', mi)
    cols = [mat_colour(m) for m in base.materials] or [(0.5, 0.5, 0.5)]
    v = np.zeros(len(me_.vertices) * 3, dtype=np.float32)
    me_.vertices.foreach_get('co', v)
    nrm = np.zeros(len(me_.vertices) * 3, dtype=np.float32)
    me_.vertices.foreach_get('normal', nrm)
    rgba = np.ones((len(me_.vertices), 4), dtype=np.float32)
    reach = 0.25 * length
    for k, (p, n) in enumerate(zip(v.reshape(-1, 3), nrm.reshape(-1, 3))):
        # (the colour seen from outside: the first face a ray meets coming in along the shell's normal, not the
        # nearest, which behind glass is a seat)
        o = Vector(p) + Vector(n) * reach
        hit = tree.ray_cast(o, -Vector(n), reach * 1.5)
        if hit[2] is None:
            hit = tree.find_nearest(Vector(p))
        rgba[k, :3] = cols[min(int(mi[hit[2]]) if hit[2] is not None else 0, len(cols) - 1)]
    ca = me_.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
    ca.data.foreach_set('color', rgba.ravel())
    mt = bpy.data.materials.get('far') or bpy.data.materials.new('far')
    mt.use_nodes = True
    bsdf = next(n for n in mt.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    if not bsdf.inputs['Base Color'].is_linked:
        vc = mt.node_tree.nodes.new('ShaderNodeVertexColor')
        vc.layer_name = 'Col'
        mt.node_tree.links.new(vc.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.45
    me_.materials.clear()
    me_.materials.append(mt)
    me_.shade_smooth()
    return me_, vs


def tris(me):
    n = np.zeros(len(me.polygons), dtype=np.int32)
    me.polygons.foreach_get('loop_total', n)
    return int(np.sum(n - 2))


# ---------------------------------------------------------------------------------------------- import
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
src = O['in']
ext = os.path.splitext(src)[1].lower()
log('importing', src)
if ext == '.dae':
    st = import_collada(src)
    REPORT['collada'] = st
elif ext in ('.glb', '.gltf'):
    bpy.ops.import_scene.gltf(filepath=src)
elif ext == '.fbx':
    bpy.ops.import_scene.fbx(filepath=src)
elif ext == '.obj':
    bpy.ops.wm.obj_import(filepath=src)
elif ext == '.blend':
    # (a Blender source: every object it renders, its modifiers applied, as meshes; what it hides from renders and
    # its cameras and lights stay out)
    with bpy.data.libraries.load(src, link=False) as (data_from, data_to):
        data_to.objects = list(data_from.objects)
    shape = {'MESH', 'CURVE', 'SURFACE', 'FONT', 'META'}
    kept = [o for o in data_to.objects if o is not None and o.type in shape | {'EMPTY'} and not o.hide_render]
    for o in kept:
        scene.collection.objects.link(o)
    for o in scene.objects:
        o.select_set(o.type in shape)
    shapes = [o for o in scene.objects if o.type in shape]
    if shapes:
        bpy.context.view_layer.objects.active = shapes[0]
        bpy.ops.object.convert(target='MESH')
    REPORT['blend'] = {'objects': len(data_to.objects), 'kept': len(shapes)}
else:
    raise SystemExit(f'not a format this reads: {ext}')

meshes = [o for o in scene.objects if o.type == 'MESH']
if not meshes:
    raise SystemExit('nothing to convert: no meshes in ' + src)
REPORT['source'] = {
    'objects': len(meshes),
    'triangles': sum(tris(o.data) for o in meshes),
    'materials': len({m for o in meshes for m in o.data.materials if m}),
    'images': len([i for i in bpy.data.images if i.size[0] > 0]),
}
log('source', REPORT['source'])

# ---------------------------------------------------------------------------------------------- one mesh
vl = bpy.context.view_layer
# (a ground plane, a backdrop or a studio floor is no part of the car, and would set its length: what is flat and covers
# most of the scene seen from above goes; so does what the source hides)
def _box(o):
    c = np.array([tuple(o.matrix_world @ Vector(v)) for v in o.bound_box])
    return c.min(0), c.max(0)
meshes = [o for o in scene.objects if o.type == 'MESH']
if len(meshes) > 1:
    boxes = {o.name: _box(o) for o in meshes}
    lo_all = np.min([b[0] for b in boxes.values()], 0)
    hi_all = np.max([b[1] for b in boxes.values()], 0)
    span = hi_all - lo_all
    up = 2 if span[2] < max(span[0], span[1]) else 1          # (before the axes are settled: the thinnest of the scene's spans)
    dropped = []
    for o in meshes:
        lo, hi = boxes[o.name]
        ob_ext = hi - lo
        flat = ob_ext[up] < 0.01 * max(np.delete(ob_ext, up))
        wide = np.prod(np.delete(ob_ext, up)) > 0.3 * np.prod(np.delete(span, up))
        if (flat and wide) or o.hide_get():
            dropped.append(o.name)
            bpy.data.objects.remove(o, do_unlink=True)
    if dropped:
        REPORT['warnings'].append(f'left out {len(dropped)} flat backdrop or hidden object(s): {", ".join(dropped[:4])}')
        log('dropped', dropped)
    meshes = [o for o in scene.objects if o.type == 'MESH']
for o in list(scene.objects):
    if o.type != 'MESH':
        continue
    # (instances share their data: each gets its own, as join and apply need)
    if o.data.users > 1:
        o.data = o.data.copy()
for o in scene.objects:
    o.select_set(o.type == 'MESH')
vl.objects.active = meshes[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.join()
car = vl.objects.active
for o in list(scene.objects):
    if o is not car:
        bpy.data.objects.remove(o, do_unlink=True)
for o in scene.objects:
    o.select_set(o is car)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
car.name = O['name']
me = car.data
log('joined', len(me.polygons), 'faces')

# ---------------------------------------------------------------------------------------------- size and place
co = np.zeros(len(me.vertices) * 3, dtype=np.float32)       # (flat: foreach_get counts its first dimension)
me.vertices.foreach_get('co', co)
# (only the vertices of faces with an area count: a degenerate face far off, dissolved by the clean below, made the
# ix35's length 31 m in its units and the car itself 3.2 m long once scaled)
li = np.zeros(len(me.loops), dtype=np.int32)
me.loops.foreach_get('vertex_index', li)
pa = np.zeros(len(me.polygons), dtype=np.float32)
me.polygons.foreach_get('area', pa)
lt = np.zeros(len(me.polygons), dtype=np.int32)
me.polygons.foreach_get('loop_total', lt)
in_face = np.zeros(len(me.vertices), bool)
in_face[li[np.repeat(pa > 1e-6 * float(np.median(pa)), lt)]] = True
def bounds():
    me.vertices.foreach_get('co', co)
    c = co.reshape(-1, 3)[in_face]
    return c.min(0), c.max(0)
lo, hi = bounds()
ext3 = hi - lo
m = Matrix.Identity(4)
if ext3[1] > ext3[0]:
    m = Matrix.Rotation(math.radians(-90), 4, 'Z') @ m          # its length along +X
me.transform(m)
m = Matrix.Identity(4)
# (its front: the door mirrors are the widest points above the wheels, and every car, van, pickup and bus has them
# ahead of its middle; --turn overrides)
me.vertices.foreach_get('co', co)
c3 = co.reshape(-1, 3)[in_face]
zlo, zhi = c3[:, 2].min(), c3[:, 2].max()
upper = c3[c3[:, 2] > zlo + 0.35 * (zhi - zlo)]
yc = (c3[:, 1].min() + c3[:, 1].max()) / 2
wide = upper[np.abs(upper[:, 1] - yc) >= 0.97 * np.abs(upper[:, 1] - yc).max()] if len(upper) else upper
xc = (c3[:, 0].min() + c3[:, 0].max()) / 2
front_at = float(np.mean(wide[:, 0]) - xc) if len(wide) else 0.0
asked_turn = float(O['turn'] or 0) != 0
REPORT['front'] = {'mirrors_x': round(front_at, 2), 'turned': front_at < 0 and not asked_turn}
if front_at < 0 and not asked_turn:
    m = Matrix.Rotation(math.radians(180), 4, 'Z') @ m
turn = float(O['turn'] or 0)
if turn:
    m = Matrix.Rotation(math.radians(turn), 4, 'Z') @ m
me.transform(m)
lo, hi = bounds()
length = float(hi[0] - lo[0])
scale = float(O['length']) / length if O['length'] else 1.0
# (a model of a known car drawn in other units, or at another size: its real length, when it is off by more than 8%)
if not O['length'] and O.get('expect') and abs(length / float(O['expect']) - 1) > 0.08:
    scale = float(O['expect']) / length
    REPORT['warnings'].append(f'scaled from {length:.2f} m to the real length of {O.get("expect_label") or "the car"} ({float(O["expect"]):.2f} m)')
# (an unknown model whose length is no vehicle's: drawn in other units; the unit that makes it most like a car's 4.6 m)
elif not O['length'] and not O.get('expect') and not 2.2 <= length <= 14:
    units = {'centimetres': 0.01, 'millimetres': 0.001, 'inches': 0.0254, 'feet': 0.3048, 'decimetres': 0.1, 'tens of metres': 10.0,
             'hundreds of metres': 100.0, 'thousands of metres': 1000.0}
    name_u, k = min(units.items(), key=lambda kv: abs(np.log(length * kv[1] / 4.6)))
    if 2.2 <= length * k <= 14:
        scale = k
        REPORT['warnings'].append(f'{length:.3g} long in its own units: read as {name_u} ({length * k:.2f} m)')
me.transform(Matrix.Diagonal((scale, scale, scale, 1.0)) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))
lo, hi = bounds()
REPORT['size_m'] = [round(float(x), 3) for x in hi - lo]
log('size (m)', REPORT['size_m'], 'scaled', round(scale, 4))
if not 2.2 <= REPORT['size_m'][0] <= 14:
    REPORT['warnings'].append(f'length {REPORT["size_m"][0]} m is not a vehicle\'s: wrong units? pass --length')

# ---------------------------------------------------------------------------------------------- clean
fix = O['fix-normals'] == 'on' or (O['fix-normals'] == 'auto' and ext == '.dae')
bm = bmesh.new()
bm.from_mesh(me)
before = len(bm.faces)
bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context='EDGES')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_edges], context='VERTS')
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=float(O['weld']))
bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
bm.verts.index_update()
seen, dup = set(), []
for f in bm.faces:
    k = tuple(sorted(v.index for v in f.verts))
    if k in seen:
        dup.append(f)
    else:
        seen.add(k)
if dup:
    bmesh.ops.delete(bm, geom=dup, context='FACES_ONLY')
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
if fix:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


def face_out(bm) -> tuple[int, int]:
    """every connected piece turned to face out of the car. A source drawn from both sides (as Sketchfab's and
    SketchUp's often are) can have whole panels facing in: the Accent's flank 72% of it, the Prius's 66%; the game draws
    one side and loses them. A sample of a piece's faces, by area, cast a ray each way from just off the face: the side
    that escapes the car is outside; the piece is flipped where most of the sampled area says it faces in. A piece no
    ray escapes from (the cabin, a skin's inner side) stays as it is. Returns (pieces, flipped)"""
    bvh = BVHTree.FromBMesh(bm)
    # (indices are stale after the clean's deletions: a face's index is what marks it seen)
    bm.faces.index_update()
    bm.faces.ensure_lookup_table()
    seen = np.zeros(len(bm.faces), bool)
    rng = np.random.default_rng(0)
    pieces = flipped = 0
    global faces_turned
    faces_turned = 0
    for f0 in bm.faces:
        if seen[f0.index]:
            continue
        stack, piece = [f0], []
        seen[f0.index] = True
        while stack:
            f = stack.pop()
            piece.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if not seen[g.index]:
                        seen[g.index] = True
                        stack.append(g)
        pieces += 1
        areas = np.array([f.calc_area() for f in piece])
        if areas.sum() <= 0:
            continue
        pick = rng.choice(len(piece), size=min(len(piece), 24), replace=False, p=areas / areas.sum())
        vote = total = 0.0
        for i in pick:
            f = piece[i]
            c, n = f.calc_center_median(), f.normal
            if n.length < 0.5:
                continue
            out_f = bvh.ray_cast(c + n * 1e-4, n, 50.0)[0] is None
            out_b = bvh.ray_cast(c - n * 1e-4, -n, 50.0)[0] is None
            if out_f != out_b:
                vote += areas[i] if out_f else -areas[i]
                total += areas[i]
        if os.environ.get('FACE_OUT_DEBUG') and len(piece) > 300:
            log('piece', len(piece), 'faces', round(float(areas.sum()), 2), 'm2 vote', round(vote, 3), 'of', round(total, 3))
        if vote < 0:
            bmesh.ops.reverse_faces(bm, faces=piece)
            flipped += 1
        # (then each face of a piece with an outside on its own, as SketchUp's are faced either way face by face and an
        # area-weighted sample is decided by the roof and the bonnet while the doors' small faces face in: turned
        # only where all three rays out of its back escape and all three out of its front are blocked, so a recess or an
        # arch whose front looks at another part is not turned by mistake)
        if total > 0:
            lone = []
            for f in piece:
                c, n = f.calc_center_median(), f.normal
                if n.length < 0.5:
                    continue
                t = n.orthogonal().normalized() * 0.25
                if all(bvh.ray_cast(c - n * 1e-4, (-n + j).normalized(), 50.0)[0] is None for j in (Vector(), t, -t)) and \
                        all(bvh.ray_cast(c + n * 1e-4, (n + j).normalized(), 50.0)[0] is not None for j in (Vector(), t, -t)):
                    lone.append(f)
            if lone:
                bmesh.ops.reverse_faces(bm, faces=lone)
                faces_turned += len(lone)
    return pieces, flipped


faces_turned = 0
turned = face_out(bm) if O['fix-normals'] != 'off' else (0, 0)
log('faced out', f'{turned[1]} of {turned[0]} pieces turned, and {faces_turned} faces on their own')
bm.to_mesh(me)
bm.free()
REPORT['clean'] = {'faces_before': before, 'duplicates': len(dup), 'faces_after': len(me.polygons), 'normals_fixed': fix,
                   'pieces': turned[0], 'pieces_turned_out': turned[1]}
log('cleaned', REPORT['clean'])
# shading: smooth, sharp where faces meet at more than 35 degrees (the source's own normals do not survive welding
# and decimation)
try:
    if 'custom_normal' in me.attributes:
        me.attributes.remove(me.attributes['custom_normal'])
except Exception:
    pass
for o in scene.objects:
    o.select_set(o is car)
vl.objects.active = car
try:
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
except Exception:
    pass
me.shade_smooth()
try:
    me.set_sharp_from_angle(angle=math.radians(35))
except Exception as e:
    REPORT['warnings'].append(f'shading by angle: {e}')

# ---------------------------------------------------------------------------------------------- materials
def mat_key(mt):
    if mt is None:
        return ('none',)
    if not mt.use_nodes or not mt.node_tree:
        return ('flat', tuple(round(x, 3) for x in mt.diffuse_color))
    imgs = tuple(sorted(n.image.name for n in mt.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image))
    vals = []
    for n in mt.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            for k in ('Base Color', 'Metallic', 'Roughness', 'Alpha'):
                i = n.inputs.get(k)
                if i is not None and not i.is_linked:
                    v = i.default_value
                    vals.append(tuple(round(x, 3) for x in v) if hasattr(v, '__len__') else round(v, 3))
    return (imgs, tuple(vals), getattr(mt, 'surface_render_method', ''))


slots = list(me.materials)
keys = [mat_key(mt) for mt in slots]
uniq, remap = [], []
for k, mt in zip(keys, slots):
    if k in [u[0] for u in uniq]:
        remap.append([u[0] for u in uniq].index(k))
    else:
        remap.append(len(uniq))
        uniq.append((k, mt))
mi = np.zeros(len(me.polygons), dtype=np.int32)
me.polygons.foreach_get('material_index', mi)
if len(slots):
    mi = np.array(remap, dtype=np.int32)[np.clip(mi, 0, len(slots) - 1)]
used = sorted(set(mi.tolist()))
final = {u: i for i, u in enumerate(used)}
me.materials.clear()
for u in used:
    me.materials.append(uniq[u][1])
me.polygons.foreach_set('material_index', np.array([final[x] for x in mi], dtype=np.int32))
me.update()
REPORT['materials'] = {'before': len(slots), 'after': len(me.materials)}
log('materials', REPORT['materials'])

# (the exporter writes no WebP for a greyscale image, 8 or 16 bits deep, and drops its texture, as it did the
# Corolla's body texture: those are made RGBA first; Blender hands their pixels over as four channels anyway)
for img in list(bpy.data.images):
    if img.users and img.size[0] > 0 and not img.is_float and img.depth in (8, 16):
        w, h, c = img.size[0], img.size[1], img.channels
        px = np.empty(w * h * c, np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(-1, c)
        rgba = np.ones((w * h, 4), np.float32)
        rgba[:, :3] = px[:, :3] if c >= 3 else px[:, :1]
        if c in (2, 4):
            rgba[:, 3] = px[:, -1]
        new = bpy.data.images.new(img.name + '-rgb', w, h, alpha=True)
        new.colorspace_settings.name = img.colorspace_settings.name
        new.pixels.foreach_set(rgba.reshape(-1))
        new.pack()
        img.user_remap(new)
        log('made RGBA', img.name, f'{w} x {h}, {img.depth} bits')

tex = int(O['tex'] or 0)
shrunk = 0
for img in bpy.data.images:
    if tex and img.users and img.size[0] > 0 and max(img.size) > tex:
        k = tex / max(img.size)
        img.scale(max(1, int(img.size[0] * k)), max(1, int(img.size[1] * k)))
        shrunk += 1
REPORT['textures'] = {'count': len([i for i in bpy.data.images if i.users and i.size[0] > 0]), 'shrunk_to': tex, 'shrunk': shrunk}

# ---------------------------------------------------------------------------------------------- levels of detail
credits = json.loads(O['credits'] or '{}')
for k, v in credits.items():
    car[k] = str(v)
src_tris = tris(me)
REPORT['cleaned_triangles'] = src_tris
lods = [int(x) for x in O['lods'].split(',') if x.strip()]
# (how far a level may stray from its source, as a share of the length, per level; --tol)
TOLS = [float(x) for x in (O.get('tol') or '0.006,0.012,0.025,0.04').split(',')]
# (and how much of the source's silhouette it must keep, per level)
IOU = [0.93, 0.88, 0.82, 0.78]
levels = []
dg = bpy.context.evaluated_depsgraph_get()
for i, target in enumerate(lods):
    ob = car.copy()
    ob.data = me.copy()
    ob.name = f'{O["name"]}-lod{i}'
    scene.collection.objects.link(ob)
    if target > 0 and src_tris > target:
        # (a target of 0 keeps the level whole: the source's geometry as it is)
        # (a lower level drops the smallest parts first: every separate part keeps at least a couple of triangles, so a
        # model of many parts cannot otherwise get down to the count, and decimation tears its large panels to get
        # there. The cut grows until what is left can fit. No looser weld here: it fuses the two skins of thin panels,
        # and decimation then folds them)
        lab = parts_of(ob.data)
        co_ = np.zeros(len(ob.data.vertices) * 3, dtype=np.float32)
        ob.data.vertices.foreach_get('co', co_)
        co_ = co_.reshape(-1, 3)
        u, inv = np.unique(lab, return_inverse=True)
        pmin = np.full((len(u), 3), np.inf)
        pmax = np.full((len(u), 3), -np.inf)
        np.minimum.at(pmin, inv, co_)
        np.maximum.at(pmax, inv, co_)
        diag = np.linalg.norm(pmax - pmin, axis=1)
        L = REPORT['size_m'][0]
        cut = [0.008, 0.02, 0.05, 0.08][min(i, 3)] * L
        while cut < 0.3 * L and np.count_nonzero(diag >= cut) * 4 > target * 0.6:
            cut *= 1.3
        small = diag < cut
        lv = np.zeros(len(ob.data.polygons), dtype=np.int64)
        ob.data.polygons.foreach_get('loop_start', lv)
        lp = np.zeros(len(ob.data.loops), dtype=np.int64)
        ob.data.loops.foreach_get('vertex_index', lp)
        drop = small[inv[lp[lv]]]
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[k] for k in np.nonzero(drop)[0]], context='FACES')
        bm.to_mesh(ob.data)
        bm.free()
        log(f'lod{i}: parts {len(u)}, dropped {int(small.sum())} under {cut:.2f} m ({int(drop.sum())} faces)')
    now = tris(ob.data)
    if now > target:
        # (collapse decimation folds a model made of long slivers (SketchUp's flat panels) once it is asked for too
        # little: faces then span empty space, or whole panels go. A level is checked against what it was made from
        # both ways (its surface's distance from the source's, and the source's from its own, the 98th percentile of
        # a few thousand points, against a share of the length), and made again with half as many triangles more
        # until it holds; the report says what it was asked and what it got. Merging the two skins of a double-skinned
        # panel is not a fault: both stay within a few mm of the other)
        base, want, kept = ob.data, target, None
        tol = TOLS[min(i, len(TOLS) - 1)] * REPORT['size_m'][0]
        src_g = outline(base, REPORT['size_m'])
        src_tree, src_pts = surface(base)
        for attempt in range(7):
            tmp = bpy.data.objects.new('tmp', base.copy())
            scene.collection.objects.link(tmp)
            mod = tmp.modifiers.new('decimate', 'DECIMATE')
            mod.decimate_type = 'COLLAPSE'
            mod.ratio = max(0.0005, want / now)
            mod.use_collapse_triangulate = True
            mod.use_symmetry = O['symmetry'] == '1'
            mod.symmetry_axis = 'Y'
            dg = bpy.context.evaluated_depsgraph_get()
            new = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
            old_ = tmp.data
            bpy.data.objects.remove(tmp, do_unlink=True)
            bpy.data.meshes.remove(old_)
            lod_tree, lod_pts = surface(new)
            out_, in_ = gap(src_tree, lod_pts), gap(lod_tree, src_pts)
            iou = same_outline(src_g, new, REPORT['size_m'])
            ok = max(out_, in_) <= tol and iou >= IOU[min(i, 3)]
            if ok or want >= now or (i > 0 and attempt >= 1):
                if not ok and i > 0:
                    bpy.data.meshes.remove(new)
                    break
                kept = new
                REPORT.setdefault('lod_fit', {})[f'lod{i}'] = {'off_m': round(out_, 3), 'missing_m': round(in_, 3), 'tolerance_m': round(tol, 3), 'outline': round(iou, 3)}
                break
            log(f'lod{i}: {want} triangles lose the shape ({out_ * 100:.1f} cm off it, {in_ * 100:.1f} cm of it missing, '
                f'outline {iou:.0%}; {tol * 100:.1f} cm allowed): trying {int(want * 1.5)}')
            bpy.data.meshes.remove(new)
            want = int(want * 1.5)
        if kept is None and i > 0:
            # (collapse could not make it: the outer shell, coloured by the source; coarser voxels when its outline
            # breaks up, which a thin double wall torn by decimation does)
            for vmul in (1.0, 1.7, 2.6):
                new, vs = shell(base, target, REPORT['size_m'][0] * vmul)
                lod_tree, lod_pts = surface(new)
                out_ = gap(src_tree, lod_pts)
                iou = same_outline(src_g, new, REPORT['size_m'])
                # (a good shell keeps 95 to 98% of the outline; a torn one 90 to 92%)
                if out_ <= tol * 1.5 and iou >= 0.94:
                    break
                log(f'lod{i}: shell of {vs * 100:.1f} cm voxels ({out_ * 100:.1f} cm off, outline {iou:.0%}) does not hold: coarser')
                bpy.data.meshes.remove(new)
                new = None
            if new is not None:
                kept = new
                REPORT.setdefault('lod_fit', {})[f'lod{i}'] = {'shell': True, 'voxel_m': round(vs, 3), 'off_m': round(out_, 3), 'tolerance_m': round(tol, 3), 'outline': round(iou, 3)}
                log(f'lod{i}: a shell of {vs * 100:.1f} cm voxels, {out_ * 100:.1f} cm off the source, outline {iou:.0%}, its colours baked')
        if kept is None and i > 0 and levels:
            # (nothing held: the level above, rather than a torn one)
            kept = levels[-1].data.copy()
            REPORT['warnings'].append(f'lod{i}: no reduction held the shape; it is lod{i - 1} again ({tris(kept)} triangles)')
        if kept is None:
            kept = base.copy()
            REPORT['warnings'].append(f'lod{i}: no reduction held the shape; left at {now} triangles')
        ob.data = kept
        if base.users == 0:
            bpy.data.meshes.remove(base)
        try:
            kept.set_sharp_from_angle(angle=math.radians(35))
        except Exception:
            pass
    levels.append(ob)
    log(f'lod{i}', tris(ob.data), 'triangles (asked', target, ')')

# ---------------------------------------------------------------------------------------------- export
out = O['out']
os.makedirs(out, exist_ok=True)
REPORT['files'] = []
for i, ob in enumerate(levels):
    for o in scene.objects:
        o.select_set(o is ob)
    vl.objects.active = ob
    path = os.path.join(out, f'{O["name"]}.glb' if i == 0 else f'{O["name"]}-lod{i}.glb')
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
              export_extras=True, export_cameras=False, export_lights=False, export_materials='EXPORT')
    try:
        bpy.ops.export_scene.gltf(**kw, export_image_format='WEBP', export_image_quality=85)
    except TypeError:
        bpy.ops.export_scene.gltf(**kw)
    REPORT['files'].append({'file': os.path.basename(path), 'triangles': tris(ob.data), 'bytes': os.path.getsize(path)})
    log('wrote', path, os.path.getsize(path) // 1024, 'kB')

# (--ref: the cleaned car before any level of detail, for a rebuild to be fitted to: tools/models/carref.py)
if O['ref'] == '1':
    for o in scene.objects:
        o.select_set(o is car)
    vl.objects.active = car
    path = os.path.join(out, f'{O["name"]}-ref.glb')
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
              export_extras=True, export_cameras=False, export_lights=False, export_materials='EXPORT')
    try:
        bpy.ops.export_scene.gltf(**kw, export_image_format='WEBP', export_image_quality=85)
    except TypeError:
        bpy.ops.export_scene.gltf(**kw)
    REPORT['ref'] = {'file': os.path.basename(path), 'triangles': tris(car.data), 'bytes': os.path.getsize(path)}
    log('wrote', path, os.path.getsize(path) // 1024, 'kB')

# ---------------------------------------------------------------------------------------------- sheet
if O['sheet'] == '1':
    # (the sheet's flat shading shows a material's viewport colour: set from what it exports)
    for mt in bpy.data.materials:
        if mt.name != 'label':
            c = mat_colour(mt)
            mt.diffuse_color = (*c, 1.0)
    scene.render.engine = 'BLENDER_WORKBENCH'
    sh = scene.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'TEXTURE'
    sh.show_backface_culling = False
    try:
        sh.show_cavity = True
    except Exception:
        pass
    if scene.world is None:
        scene.world = bpy.data.worlds.new('World')
    scene.world.color = (0.82, 0.84, 0.87)
    W, H = 640, 400
    scene.render.resolution_x, scene.render.resolution_y = W, H
    scene.render.image_settings.file_format = 'PNG'
    size = Vector(REPORT['size_m'])
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = max(size.x, size.y * 1.6) * 1.18
    label_mat = bpy.data.materials.new('label')
    label_mat.diffuse_color = (0.05, 0.05, 0.06, 1)
    tiles = []
    items = [car] + levels
    names = ['source ' + f'{src_tris:,}'] + [f'lod{i} {tris(o.data):,}' for i, o in enumerate(levels)]
    tmp = os.path.join(out, '_tiles')
    os.makedirs(tmp, exist_ok=True)
    for view, (dx, dy) in enumerate([(1, -1), (-1, 1)]):
        d = Vector((dx * 0.75, dy * 1.0, 0.55)).normalized()
        c = Vector((0, 0, size.z * 0.45))
        cam.location = c + d * (size.x * 3)
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        for j, (ob, label) in enumerate(zip(items, names)):
            # (a shell has its colours in its vertices, the rest in materials and textures)
            sh.color_type = 'VERTEX' if ob.data.color_attributes.get('Col') is not None else 'TEXTURE'
            for o in scene.objects:
                o.hide_render = o is not ob and o is not cam and not o.name.startswith('label')
            for o in [o for o in scene.objects if o.name.startswith('label')]:
                bpy.data.objects.remove(o, do_unlink=True)
            cu = bpy.data.curves.new('label', 'FONT')
            cu.body = label + ('  (front left)' if view == 0 and j == 0 else '  (back right)' if view == 1 and j == 0 else '')
            cu.size = cam.data.ortho_scale * 0.045
            cu.materials.append(label_mat)
            t = bpy.data.objects.new('label', cu)
            scene.collection.objects.link(t)
            t.parent = cam
            t.location = (-cam.data.ortho_scale * 0.47, -cam.data.ortho_scale * (H / W) * 0.44, -1.0)
            p = os.path.join(tmp, f'{view}-{j}.png')
            scene.render.filepath = p
            bpy.ops.render.render(write_still=True)
            tiles.append((view, j, p))
    # (laid out in a sheet: the views in rows, the source and its levels in columns)
    cols, rows = len(items), 2
    sheet = np.ones((rows * H, cols * W, 4), dtype=np.float32)
    for view, j, p in tiles:
        im = bpy.data.images.load(p)
        px = np.array(im.pixels[:], dtype=np.float32).reshape(H, W, 4)
        sheet[(rows - 1 - view) * H:(rows - view) * H, j * W:(j + 1) * W] = px
        bpy.data.images.remove(im)
        os.remove(p)
    os.rmdir(tmp)
    img = bpy.data.images.new('sheet', cols * W, rows * H, alpha=False)
    img.pixels.foreach_set(sheet.ravel())
    img.filepath_raw = os.path.join(out, f'{O["name"]}-sheet.jpg')
    img.file_format = 'JPEG'
    img.save()
    REPORT['sheet'] = f'{O["name"]}-sheet.jpg'

REPORT['seconds'] = round(time.time() - T0, 1)
with open(os.path.join(out, 'report.json'), 'w') as f:
    json.dump(REPORT, f, indent=2)
print('REPORT ' + json.dumps(REPORT), flush=True)
