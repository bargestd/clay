# Blender: one orthographic picture of everything in the open scene (top or front), to see a pack's layout.
#   Blender -b <file.blend> -P overview.py -- <out.png> [top|side]
import bpy, sys, math
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
out = argv[0]; view = argv[1] if len(argv) > 1 else 'top'
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'
sc.render.resolution_x, sc.render.resolution_y = 2400, 1200
obs = [o for o in sc.objects if o.type == 'MESH']
pts = [o.matrix_world @ Vector(c) for o in obs for c in o.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
c = (lo + hi) / 2
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'
if view == 'top':
    cam.location = (c.x, c.y, hi.z + 10); cam.rotation_euler = (0, 0, 0)
    cam.data.ortho_scale = max(hi.x - lo.x, 2 * (hi.y - lo.y)) * 1.05
else:
    cam.location = (c.x, lo.y - 30, c.z); cam.rotation_euler = (math.pi / 2, 0, 0)
    cam.data.ortho_scale = max(hi.x - lo.x, 2 * (hi.z - lo.z)) * 1.05
cam.data.clip_end = 1000
print('bounds', lo, hi)
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
