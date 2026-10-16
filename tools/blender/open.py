"""Open a custom model of the editor in Blender, to look at or work on (the editor's "Open in Blender": the dev server
starts Blender with this, tools/vite.world.ts POST /__blender).

  Blender --factory-startup --python tools/blender/open.py -- landmark blender/landmarks/<script>.py
  Blender --factory-startup --python tools/blender/open.py -- model public/edits/assets/<file>.glb

A hand-built landmark is built by its own script and the edits made to it before are laid over it (accra.apply_edits),
in Blender's window: accra.reset clears the scene instead of resetting Blender under its own window, and accra.export
only remembers what the script built. Ctrl+S then saves the session (to a working file, so Blender does not ask where)
and, after it, what was done since the script built it is written as the landmark's edits
(blender/landmarks/edits/<id>.json and .blend, accra.write_edits) and the game's model is exported
(public/data/v1/landmarks/<id>.glb): a reload of the game shows it. A material's look is its name (op_..., gl_...: see
accra.py), so a new or changed part takes one of the materials already there. A landmark with a low version for Low
and Medium (the cuttings, the Koomsons') opens at its full model: the edits are the full model's, the low one the
script's alone.
A library model (.glb, .gltf, .fbx, .obj) is imported into an empty scene.
"""
import runpy
import sys
import tempfile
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


def status(msg: str) -> None:
    print(f"open.py: {msg}")
    try:
        bpy.context.workspace.status_text_set(msg)
        bpy.app.timers.register(lambda: bpy.context.workspace.status_text_set(None), first_interval=12.0)
    except (AttributeError, RuntimeError):
        pass                                                # (headless: no status bar)


if kind == "landmark":
    sys.path.insert(0, str(target.parents[1] / "lib"))
    import accra as A  # noqa: E402  (the script's own `import accra` then finds this one, patched)

    built: dict = {}

    class Opened(Exception):
        """the full model is built: the rest of the script (a low version after it) is not run here"""

    def open_export(lid: str, gpu_instances: bool = False, **_k) -> None:
        """the script is done: remember what it built, lay the edits over it, and make Ctrl+S save them. A low version
        (`<id>-low`, for Low and Medium) is the script's alone: it is passed over, and the script stops at the full one."""
        if lid.endswith("-low"):
            return
        built.update(lid=lid, gpu=gpu_instances, base=A.state())
        A.apply_edits(lid)
        A.save_edits = save_edits                           # (for a headless run: call it directly)

        def first_save():
            work = Path(tempfile.gettempdir()) / "accra-blender" / f"{lid}.blend"
            work.parent.mkdir(parents=True, exist_ok=True)
            bpy.ops.wm.save_as_mainfile(filepath=str(work), check_existing=False)
            bpy.app.handlers.save_post.append(lambda *_: bpy.app.timers.register(save_edits, first_interval=0.05))
            status(f"{lid}: built by its script with your edits. Ctrl+S saves your edits and the game's model")
        bpy.app.timers.register(first_save, first_interval=0.5)
        raise Opened

    def save_edits() -> None:
        lid = built["lid"]
        try:
            done = A.write_edits(lid, built["base"])
            A.write_glb(lid, built["gpu"])
            status(f"{lid}: {done}; the game's model written. Reload the game to see it")
        except Exception as e:  # noqa: BLE001  (a failed save says so in the status bar, and Blender keeps going)
            status(f"{lid}: not saved to the game: {e}")

    A.reset = clear
    A.export = open_export
    try:
        runpy.run_path(str(target), run_name="__main__")
    except Opened:
        pass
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
