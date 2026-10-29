# Blender: a picture of each vehicle in a source (front three-quarter and rear three-quarter) plus its numbers.
#   Blender -b [pack.blend] -P render.py -- <out dir> <prefix> [source.glb|source.blend] [front=-y|+y|...]
# A pack.blend from capture.py: every mesh object car_NN is a vehicle. A .fbx: one vehicle, scenery left out. A .glb: each child of the Sketchfab RootNode is
# a vehicle, and children whose ground boxes overlap (a body and its loose wheels) are one. A .blend: the whole scene.
import bpy, sys, os, json, math
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
out, prefix = argv[0], argv[1]
src = argv[2] if len(argv) > 2 and argv[2] != '-' else ''
FRONT = argv[3] if len(argv) > 3 else '-y'
os.makedirs(out, exist_ok=True)
sc = bpy.context.scene

def kids(o):
    r = [o]
    for c in o.children: r += kids(c)
    return r

groups = []     # (label, [objects])
if src.endswith('.glb'):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=src)
    root = next(o for o in sc.objects if o.name.startswith('RootNode'))
    ch = list(root.children)
    def box(objs):
        pts = [o.matrix_world @ Vector(c) for o in objs if o.type == 'MESH' for c in o.bound_box]
        return (Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))),
                Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))) if pts else None
    items = [(c, kids(c), box(kids(c))) for c in ch]
    items = [it for it in items if it[2] and max(it[2][1].x - it[2][0].x, it[2][1].y - it[2][0].y) < 16]
    # (a vehicle is one RootNode child; a child with no body of its own, a loose wheel, joins the nearest body)
    bodies = [it for it in items if not it[0].name.lower().startswith('wheel')]
    loose = [it for it in items if it[0].name.lower().startswith('wheel')]
    gg = {it[0].name: [it] for it in bodies}
    ctr = lambda it: (it[2][0] + it[2][1]) / 2
    for it in loose:
        b = min(bodies, key=lambda bb: (ctr(bb) - ctr(it)).xy.length)
        gg[b[0].name].append(it)
    for name, g in gg.items():
        groups.append((name, [o for it in g for o in it[1]]))
elif src.lower().endswith('.fbx'):
    # (one vehicle standing in a diorama: everything bigger than a vehicle, trees and ground, stays out)
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    bpy.ops.import_scene.fbx(filepath=src)
    # (a Sketchfab download keeps its textures beside source/, not where the FBX says)
    tdir = os.path.join(os.path.dirname(os.path.dirname(src)), 'textures')
    for im in bpy.data.images:
        q = os.path.join(tdir, os.path.basename(im.filepath.replace('\\', '/')))
        if not os.path.exists(bpy.path.abspath(im.filepath)) and os.path.exists(q):
            im.filepath = q; im.reload()
    groups.append((os.path.basename(src)[:-4], [o for o in sc.objects if o.type == 'MESH' and max(o.dimensions) < 9.5]))
elif src.endswith('.blend'):
    bpy.ops.wm.open_mainfile(filepath=src); sc = bpy.context.scene
    groups.append((os.path.basename(src)[:-6], [o for o in sc.objects if o.type in {'MESH', 'CURVE', 'FONT'} and not o.hide_render and o.visible_get() and max(o.dimensions) < 8]))
else:
    for o in sorted(sc.objects, key=lambda o: o.name):
        if o.type == 'MESH' and o.name.startswith('car_'): groups.append((o.name, [o]))

for o in sc.objects:
    if o.type == 'MESH':
        o.data.shade_smooth() if hasattr(o.data, 'shade_smooth') else None
        try: o.data.set_sharp_from_angle(angle=math.radians(35))
        except Exception: pass

sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'; sh.color_type = 'TEXTURE'; sh.show_shadows = True; sh.shadow_intensity = 0.35
sh.show_cavity = True; sh.cavity_type = 'BOTH'; sh.show_specular_highlight = True
sc.display.light_direction = (0.35, -0.5, 0.8)
sc.render.film_transparent = False
sh.background_type = 'VIEWPORT'; sh.background_color = (0.93, 0.93, 0.92)
sc.render.resolution_x, sc.render.resolution_y = 960, 600
sc.render.image_settings.file_format = 'PNG'
sc.view_settings.view_transform = 'Standard'
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 50; cam.data.clip_start = 0.05; cam.data.clip_end = 500

axis = {'-y': Vector((0, -1, 0)), '+y': Vector((0, 1, 0)), '-x': Vector((-1, 0, 0)), '+x': Vector((1, 0, 0))}.get(FRONT, Vector((0, -1, 0)))
side = Vector((-axis.y, axis.x, 0))      # the vehicle's left when facing axis
report = []
allobs = [o for o in sc.objects if o.type in {'MESH', 'CURVE', 'FONT'}]
for gi, (label, obs) in enumerate(groups):
    keep = set(obs)
    for o in allobs: o.hide_render = o not in keep
    dg = bpy.context.evaluated_depsgraph_get()
    pts = []; tris = 0; meshes = 0
    for o in obs:
        if o.type not in {'MESH', 'CURVE', 'FONT'} or o.hide_get(): continue
        ev = o.evaluated_get(dg); me = ev.to_mesh()
        if me is None: continue
        me.calc_loop_triangles(); tris += len(me.loop_triangles); meshes += 1
        mw = o.matrix_world
        step = max(1, len(me.vertices) // 4000)
        pts += [mw @ me.vertices[i].co for i in range(0, len(me.vertices), step)]
        ev.to_mesh_clear()
    if not pts: continue
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    c = (lo + hi) / 2; size = hi - lo
    if FRONT in ('out', 'in'):
        axis = Vector((c.x, c.y, 0)).normalized() * (1 if FRONT == 'out' else -1)
        side = Vector((-axis.y, axis.x, 0))
        # (the box measured along the vehicle's own axes)
        loc = [Vector(((p - c).dot(axis), (p - c).dot(side), p.z)) for p in pts]
        size = Vector((max(v.x for v in loc) - min(v.x for v in loc), max(v.y for v in loc) - min(v.y for v in loc), size.z))
        size_l, size_w = size.x, size.y
    else:
        size_l, size_w = abs(size.dot(axis)), abs(size.dot(side))
    r = size.length / 2
    views = []
    for vi, (az, el) in enumerate([(38, 14), (180 - 38, 16)]):
        a = math.radians(az); e = math.radians(el)
        d = (axis * math.cos(a) + side * math.sin(a)) * math.cos(e) + Vector((0, 0, math.sin(e)))
        dist = r / math.tan(math.atan(18 / cam.data.lens)) * 0.95
        cam.location = c + d * dist
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        fn = f'{prefix}-{gi:02d}-{"front" if vi == 0 else "rear"}.png'
        sc.render.filepath = os.path.join(out, fn)
        bpy.ops.render.render(write_still=True)
        views.append(fn)
    length, width = size_l, size_w
    report.append(dict(id=f'{prefix}-{gi:02d}', label=label, tris=tris, meshes=meshes,
                       length=round(length, 2), width=round(width, 2), height=round(size.z, 2), views=views))
    print('vehicle', label, tris, round(length, 2), round(width, 2), round(size.z, 2))
json.dump(report, open(os.path.join(out, f'{prefix}.json'), 'w'), indent=1)
