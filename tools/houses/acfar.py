"""The AC units' far level (src/render/acUnits.ts): a box made in code, textured with pictures of Kobina's two AC
models (tools/houses/acunits.py) taken straight at each side, so at a distance it reads as his unit for 12
triangles. Blender's flat-lit, textured view gives each picture its colour without light or shade (the game lights the
box); the cut-outs of the grilles show what is behind them, as they would. Out:

  pipeline/cache/acunits/far_<model>_<side>.png   front, back, side, top: each side's picture, LAYOUT's size

then (uv run, tools/houses/acfarpack.py) the layers. Sizes from the models as exported (metres): the pictures are
squeezed into their slots; the box's UVs (src/render/acUnits.ts farBox) say which slot a face reads.

  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/houses/acfar.py
"""
import bpy, math
from pathlib import Path
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'pipeline/cache/acunits'
OUT.mkdir(parents=True, exist_ok=True)
FILES = [('home', '/Volumes/Arx 1T/air_conditioner.glb', -1), ('ind', '/Volumes/Arx 1T/industrial_air_conditioner.glb', 1)]
PX = 512

for name, path, front in FILES:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    for o in list(bpy.context.scene.objects):
        if o.type == 'MESH' and o.name == 'Icosphere': bpy.data.objects.remove(o); continue
        if o.type == 'ARMATURE': o.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    if name == 'home':
        # (his body texture with the maker's logo painted out, as the game has it: tools/houses/actex.py)
        mat = bpy.data.materials['Material.006']
        bsdf = [n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'][0]
        # (the file's picture is packed in it: a new image, plugged in where it was)
        bsdf.inputs['Base Color'].links[0].from_node.image = bpy.data.images.load(str(OUT / 'albedo0.png'))
    ms = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    pts = [o.matrix_world @ v.co for o in ms for v in o.data.vertices]
    mn = Vector([min(p[i] for p in pts) for i in range(3)]); mx = Vector([max(p[i] for p in pts) for i in range(3)])
    c = (mn + mx) / 2; d = mx - mn
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'FLAT'
    sc.display.shading.color_type = 'TEXTURE'
    sc.display.shading.background_type = 'VIEWPORT'
    sc.display.shading.background_color = (0.035, 0.035, 0.035)
    sc.view_settings.view_transform = 'Standard'
    sc.render.film_transparent = False
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'
    co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    far = d.length * 3
    # (the file's front is Blender -y (home) or +y (ind): each view looks at a side from outside it; `up` is the
    # picture's up; width and height the side's extent in the picture)
    fy = Vector((0, front, 0))
    views = {
        'front': (fy, Vector((0, 0, 1)), d.x, d.z),
        'back': (-fy, Vector((0, 0, 1)), d.x, d.z),
        'side': (Vector((1, 0, 0)), Vector((0, 0, 1)), d.y, d.z),
        'top': (Vector((0, 0, 1)), -fy, d.x, d.y),
    }
    for side, (n, up, w, h) in views.items():
        co.location = c + n * far
        # (the camera looks down its -Z: its Z is the side's outward normal, its Y the picture's up)
        co.rotation_euler = Matrix((up.cross(n), up, n)).transposed().to_euler()
        cam.ortho_scale = max(w, h)
        sc.render.resolution_x = PX if w >= h else max(8, round(PX * w / h))
        sc.render.resolution_y = PX if h > w else max(8, round(PX * h / w))
        cam.clip_start = far * 0.1; cam.clip_end = far * 3
        sc.render.filepath = str(OUT / f'far_{name}_{side}.png')
        bpy.ops.render.render(write_still=True)
    print(f'FAR {name}: {d.x:.3f} x {d.y:.3f} x {d.z:.3f} file units')
