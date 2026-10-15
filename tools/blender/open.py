"""Open a custom model of the editor in Blender, to look at or work on (the editor's "Open in Blender": the dev server
starts Blender with this, tools/vite.world.ts POST /__blender).

  Blender --factory-startup --python tools/blender/open.py -- landmark blender/landmarks/<script>.py
  Blender --factory-startup --python tools/blender/open.py -- model public/edits/assets/<file>.glb

A hand-built landmark is built by its own script, as the export does it, but here in Blender's window and without
writing anything: accra.export (which would replace the shipped public/data/v1/landmarks/<id>.glb) does nothing, and
accra.reset clears the scene instead of resetting Blender to factory settings under its own window. To ship a change,
run the script headless as its header says. A library model (.glb, .gltf, .fbx, .obj) is imported into an empty scene.
"""
import runpy
import sys
from pathlib import Path

import bpy

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
kind, path = (args + ["", ""])[:2]
target = Path(path).resolve()


def clear() -> None:
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.curves):
        for d in list(coll):
            if d.users == 0:
                coll.remove(d)


if kind == "landmark":
    sys.path.insert(0, str(target.parents[1] / "lib"))
    import accra as A  # noqa: E402  (the script's own `import accra` then finds this one, patched)

    A.reset = clear
    A.export = lambda lid, *a, **k: print(f"open.py: {lid} built in Blender, not exported (run the script headless to ship it)")
    runpy.run_path(str(target), run_name="__main__")
elif kind == "model":
    clear()
    ext = target.suffix.lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=str(target))
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=str(target))
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=str(target))
    else:
        print(f"open.py: no importer for {target.name}")
else:
    print("open.py: expected `-- landmark <script.py>` or `-- model <file>`")
