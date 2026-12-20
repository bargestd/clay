"""The hot dog cart's umbrella as it is (Kobina, 19 Dec 2026: "use the umbrella from the new_york_hot_dog_cart model. make
it an asset on it's own"), out of his file into the cache for umbrella.py: the lower canopy (d02: 54 triangles), its pole
(d03), and the cart's colour, normal and occlusion-roughness-metal pictures.

  "New York Hot Dog Cart" by Outlier Spa on Sketchfab, CC BY 4.0 (ATTRIBUTION.md)

  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/trade/umbrella/source.py -- "<his folder>/new_york_hot_dog_cart.glb"
"""
import json
import sys
from pathlib import Path

import bpy

OUT = Path(__file__).resolve().parents[3] / 'pipeline/cache/trade/umbrella/src'
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=sys.argv[sys.argv.index('--') + 1])
for im in bpy.data.images:
    if im.name in ('Image_0', 'Image_1', 'Image_2'):
        im.filepath_raw, im.file_format = str(OUT / f'{im.name}.png'), 'PNG'
        im.save()
out = {}
for o in bpy.context.scene.objects:
    if o.type == 'MESH' and o.name[:3] in ('d02', 'd03'):
        me = o.data
        me.calc_loop_triangles()
        uv = me.uv_layers.active.data
        # (Blender's z up to three's y up: (x, z, -y))
        out[o.name[:3]] = [[[*(lambda p: (p.x, p.z, -p.y))(o.matrix_world @ me.vertices[v].co), uv[k].uv[0], 1 - uv[k].uv[1]]
                            for v, k in zip(t.vertices, t.loops)] for t in me.loop_triangles]
(OUT / 'umbrella.json').write_text(json.dumps(out))
print({k: len(v) for k, v in out.items()})
