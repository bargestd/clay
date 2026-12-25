"""glb files seen from the side, above, below, the front and three quarters: Blender -b --factory-startup -P view.py -- OUT.png a.glb b.glb ..."""
import bpy, math, sys, numpy as np
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index("--") + 1:]; W, H = 640, 380
VIEWS = [(90, 0), (90, 88), (90, -88), (4, 4), (38, 18), (-40, -20)]
rows = []
for f in a[1:]:
    bpy.ops.wm.read_homefile(use_empty=True); bpy.ops.import_scene.gltf(filepath=f)
    S = bpy.context.scene; S.render.engine = "BLENDER_EEVEE"; S.render.resolution_x, S.render.resolution_y = W, H; S.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w"); S.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (0.16, 0.3, 0.36, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 1.3
    for r, e in (((0.6, 0.3, 0), 2.6), ((-0.7, 0.4, 2), 1.2)): l = bpy.data.lights.new("s", "SUN"); l.energy = e; o = bpy.data.objects.new("s", l); o.rotation_euler = r; S.collection.objects.link(o)
    me = [o for o in S.objects if o.type == "MESH"]; P = np.array([o.matrix_world @ v.co for o in me for v in o.data.vertices]); lo, hi = P.min(0), P.max(0); c = Vector((lo + hi) / 2); L = hi[0] - lo[0]
    for m in bpy.data.materials: m.use_backface_culling = False; m.surface_render_method = 'DITHERED'
    cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); S.collection.objects.link(co); S.camera = co; cam.lens = 85; cells = []
    for yaw, pitch in VIEWS:
        y, p = math.radians(yaw), math.radians(pitch); d = Vector((math.cos(y) * math.cos(p), -math.sin(y) * math.cos(p), math.sin(p))); q = (-d).to_track_quat("-Z", "Y")
        fit = 0.62 if yaw == 4 else 1.0
        co.location = c + d * L * 2.5 * fit; co.rotation_euler = q.to_euler(); cam.clip_start = 0.001
        S.render.filepath = a[0] + ".part.png"; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(a[0] + ".part.png"); cells.append(np.array(im.pixels[:], np.float32).reshape(H, W, 4)[::-1]); bpy.data.images.remove(im)
    rows.append(np.hstack(cells))
A = np.vstack(rows); im = bpy.data.images.new("o", A.shape[1], A.shape[0]); im.pixels.foreach_set(A[::-1].ravel()); im.filepath_raw = a[0]; im.file_format = "PNG"; im.save()
import os; os.remove(a[0] + ".part.png")
