"""Shared helpers for the landmark scripts (blender/landmarks/*.py), run headless:

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/<name>.py

Coordinates: Blender X east, Y north, Z up, in metres, origin at the landmark's anchor (blender/sites/<id>.json) and Z = 0
at the ground there. The glTF exporter turns this into three.js axes (X east, Y up, Z south), which the runtime places
at the anchor (src/render/landmarks.ts).

Materials carry their look in their names, read by the runtime and drawn with the authored-building materials
(src/render/heroMaterial.ts), so landmarks get the same detail, weathering and night lighting as the authored streets:
  op_<finish>_<rrggbb>[_r<roughness%>][_m<metalness%>][_w<wear%>]   opaque; finish: render concrete acp stone tile brick
                                                                    metal precast louvre ribbed panel pitch turf
                                                                    wood (the props kit's timber scan, the canoes' insides,
                                                                    tinted to the colour)
                                                                    ledge (stacked stone from a scan, its depth marched close
                                                                    to: src/surface/ledge.ts; the colour tints it)
                                                                    lawn (the grass shader's colour, src/render/grassGlsl.ts,
                                                                    and the grass blades stand on it: src/render/grass.ts)
  gl_<rrggbb>_<reflectivity%>[_rooms]                               glass (rooms: interiors behind it)
  cg_<rrggbb>_<opacity%>                                            clear glass, seen through (balustrades, glass boxes):
                                                                    blended, casts no shadow; not for instanced parts

Edits made in Blender (the editor's "Open in Blender", tools/blender/open.py; Ctrl+S there writes them) are kept beside
the scripts in blender/landmarks/edits/<id>.json and <id>.blend, and export() lays them over what the script built:
objects moved, turned or scaled, deleted, added, or reshaped (kept whole). The script stays the model's source; the
edits are what was done to it by hand.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import re
from array import array
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]


# ------------------------------------------------------------------------------------------------ scene and output

def reset() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()           # (the materials went with the scene: a cached one would be a removed one)


def site(lid: str) -> dict:
    return json.load(open(ROOT / "blender/sites" / f"{lid}.json"))


def outline(site_data: dict, osm_id: str, ring: int = 0) -> list[tuple[float, float]]:
    """Outer ring of an OSM feature from the site file (local metres from the anchor, counter-clockwise)."""
    for f in site_data["features"]:
        if f["id"] == osm_id and f["rings"]:
            pts = [tuple(p) for p in f["rings"][ring]["outer"]]
            a = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
            return pts if a > 0 else pts[::-1]
    raise KeyError(osm_id)


def export(lid: str, gpu_instances: bool = False, texcoords: bool = False) -> Path:
    """Write the model, with the edits made to it in Blender (apply_edits). With `gpu_instances`, objects sharing one mesh
    under an Empty (see instances()) are written once with EXT_mesh_gpu_instancing: the runtime draws them as an
    InstancedMesh (src/render/landmarks.ts)."""
    apply_edits(lid)
    return write_glb(lid, gpu_instances, texcoords)


def write_glb(lid: str, gpu_instances: bool = False, texcoords: bool = False) -> Path:
    """The scene as it is, into the game's model (ACCRA_LANDMARK_OUT: another folder, for trials). Objects named col_*
    are left out of it and written to <lid>-col.glb, the model's collision for the game (see col())."""
    out = Path(os.environ.get("ACCRA_LANDMARK_OUT") or ROOT / "public/data/v1/landmarks") / f"{lid}.glb"
    out.parent.mkdir(parents=True, exist_ok=True)
    bare_grass(lid)
    was = {o.name for o in bpy.context.selected_objects} if bpy.context.view_layer else set()
    is_col = lambda o: o.type == "MESH" and o.name.startswith("col_")
    for o in bpy.data.objects:
        o.select_set((o.type == "MESH" and not is_col(o)) or (gpu_instances and o.type == "EMPTY"))
    bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", use_selection=True, export_yup=True, export_apply=True,
                              export_normals=True, export_texcoords=texcoords, export_materials="EXPORT", export_extras=False,
                              export_gpu_instances=gpu_instances)
    print(f"wrote {out.relative_to(ROOT) if out.is_relative_to(ROOT) else out} ({out.stat().st_size / 1024:.0f} KB)")
    cols = [o for o in bpy.data.objects if is_col(o)]
    if cols:
        cout = out.with_name(f"{lid}-col.glb")
        for o in bpy.data.objects:
            o.select_set(is_col(o))
        bpy.ops.export_scene.gltf(filepath=str(cout), export_format="GLB", use_selection=True, export_yup=True, export_apply=True,
                                  export_normals=True, export_texcoords=False, export_materials="EXPORT", export_extras=False,
                                  export_gpu_instances=False)
        print(f"wrote {cout.relative_to(ROOT) if cout.is_relative_to(ROOT) else cout} ({cout.stat().st_size / 1024:.0f} KB)")
    for o in bpy.data.objects:
        o.select_set(o.name in was)
    # The hand edits made to this model in the game's model editor (src/editor/model; the dev server's /__model keeps
    # them in blender/landmarks/edits/<lid>.web.glb and .web.json) are laid over what was just written, by the tool
    # the dev server lays them over with (tools/models/glbmerge.mjs). The script's own output is kept first, in
    # models/model-source/<data root>/landmarks (for a model written into public/data/<data root>/landmarks, v1 or a
    # trial's): what the editor shows the edits against, and what the next save is laid over.
    web = ROOT / "blender/landmarks/edits" / f"{lid}.web.glb"
    if web.exists():
        import shutil
        import subprocess
        folder = out.parent.resolve()
        if folder.name == "landmarks" and folder.parent.parent == (ROOT / "public/data").resolve():
            own = ROOT / "models/model-source" / folder.parent.name / "landmarks" / out.name
            own.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(out, own.with_name(own.name + ".tmp"))
            own.with_name(own.name + ".tmp").replace(own)
        node = shutil.which("node") or next((p for p in ("/opt/homebrew/bin/node", "/usr/local/bin/node") if os.path.exists(p)), "node")
        try:
            r = subprocess.run([node, "tools/models/glbmerge.mjs", str(out), f"--overlay={web}", f"--meta={web.with_suffix('.json')}"],
                               cwd=ROOT, check=False, capture_output=True, text=True)
            said = ((r.stdout if r.returncode == 0 else r.stderr or r.stdout).strip().splitlines() or [f"node exited {r.returncode}"])[-1]
            print(f"{lid}: {said}" if r.returncode == 0 else f"{lid}: the hand edits were NOT laid over ({said})")
        except OSError as e:
            print(f"{lid}: the hand edits were NOT laid over (node could not be run: {e})")
    return out


# ------------------------------------------------------------------------------------------------ grass deleted in the editor
# Kobina, 17 Dec 2026: a site's grass deleted in the game's editor is bare earth, "apply on site rebuild". The editor
# keeps a point on each stretch deleted in blender/landmarks/edits/<id>.bare.json ({"points": [[x, y, z, "#rrggbb"],
# ...]}, this file's coordinates and the colour of the ground beside it, pipeline siteground.py; the dev server's POST
# /__sitegrass writes it and builds the site again). Here, before the model is written (the full one and its low
# version alike), the turf faces round each point are laid in bare earth (finish soil, src/gen/landmark.ts FIN 67) of
# its colour: the face under the point (the nearest in height among those over it) and every turf face joined to it
# by a corner, across objects. Nothing else changes, and a site with no file is written as its script makes it.
BARE_EARTH = "#84745f"     # (a point with no colour: the city's dry-season ground, pipeline ground.py's target)


def bare_grass(lid: str) -> int:
    """the turf faces round the points deleted in the editor laid in bare earth; how many faces"""
    f = EDITS / f"{lid.removesuffix('-low')}.bare.json"
    if not f.exists():
        return 0
    pts = [p for p in json.loads(f.read_text()).get("points", []) if len(p) >= 2]
    if not pts:
        return 0
    # the turf faces of every drawn mesh: their corners where they stand (2 cm), and which face holds which corner
    faces: list[tuple[bpy.types.Object, int, list]] = []
    at: dict[tuple[int, int, int], list[int]] = {}
    for o in bpy.data.objects:
        if o.type != "MESH" or o.name.startswith("col_") or not o.data.polygons:
            continue
        turf = {i for i, sl in enumerate(o.material_slots) if sl.material and sl.material.name.startswith("op_turf_")}
        if not turf:
            continue
        mw, vs = o.matrix_world, o.data.vertices
        for poly in o.data.polygons:
            if poly.material_index not in turf:
                continue
            ws = [mw @ vs[v].co for v in poly.vertices]
            k = len(faces)
            faces.append((o, poly.index, ws))
            for w in ws:
                at.setdefault((round(w.x * 50), round(w.y * 50), round(w.z * 50)), []).append(k)
    if not faces:
        print(f"{lid}: grass deleted in the editor: no turf faces in the model")
        return 0

    def over(px: float, py: float, ws) -> bool:
        n, inside = len(ws), False
        for i in range(n):
            a, b = ws[i], ws[i - 1]
            if (a.y > py) != (b.y > py) and px < (b.x - a.x) * (py - a.y) / (b.y - a.y) + a.x:
                inside = not inside
        return inside

    take: dict[int, bpy.types.Material] = {}
    for p in pts:
        px, py = float(p[0]), float(p[1])
        pz = float(p[2]) if len(p) > 2 and not isinstance(p[2], str) else None
        bare = op("soil", p[3] if len(p) > 3 and isinstance(p[3], str) else BARE_EARTH, rough=1.0, wear=0.0)
        hits = [k for k, (_, _, ws) in enumerate(faces) if over(px, py, ws)]
        if not hits:
            print(f"{lid}: grass deleted in the editor: no turf at ({px:.1f}, {py:.1f}); the model has changed there")
            continue
        seed = min(hits, key=lambda k: abs(sum(w.z for w in faces[k][2]) / len(faces[k][2]) - pz) if pz is not None else 0)
        todo = [seed]
        while todo:
            k = todo.pop()
            if k in take:
                continue
            take[k] = bare
            for w in faces[k][2]:
                todo += [j for j in at[(round(w.x * 50), round(w.y * 50), round(w.z * 50))] if j not in take]
    by_obj: dict[str, list[tuple[int, bpy.types.Material]]] = {}
    for k, mat in take.items():
        by_obj.setdefault(faces[k][0].name, []).append((faces[k][1], mat))
    for name, idx in by_obj.items():
        o = bpy.data.objects[name]
        for i, mat in idx:
            slot = next((s for s, sl in enumerate(o.material_slots) if sl.material == mat), None)
            if slot is None:
                o.data.materials.append(mat)
                slot = len(o.data.materials) - 1
            o.data.polygons[i].material_index = slot
    print(f"{lid}: grass deleted in the editor laid in bare earth: {len(take)} faces in {len(by_obj)} object(s), {len(pts)} point(s)")
    return len(take)


# ------------------------------------------------------------------------------------------------ collision
# A model's collision for the game: objects named col_* (never drawn), written to <lid>-col.glb and placed as the
# model is (src/gen/landmark.ts buildLandmark: so no drape_, ground- or perch names in them). Two kinds, by material:
# col_ground() for what is driven or walked on (decks, ramps, walkways: their tops), col_solid() for what stops a car
# or a person (piers, parapets, walls, abutments). The game reads them in src/gen/collide.ts (COL_GROUND_RGB). Keep them
# simple: boxes and the deck's top, a few thousand triangles, not the drawn detail.
def col_ground() -> bpy.types.Material:
    return _material("op_render_00ff00", "#00ff00")


def col_solid() -> bpy.types.Material:
    return _material("op_render_ff0000", "#ff0000")


def col_slope() -> bpy.types.Material:
    """a walked ramp or stair that meets a floor's edge: solid to the game (as ground its top edge catches a walker at the
    floor's, examples/doorway.rs of wasm/accra-phys), walked on to the checks (tools/look/beachcheck.py)"""
    return _material("op_render_ff0000_slope", "#ff8000")


def col(name: str) -> "Builder":
    """a Builder for collision: its object is col_<name>"""
    return Builder(f"col_{name}")


# ------------------------------------------------------------------------------------------------ edits made in Blender
EDITS = ROOT / "blender/landmarks/edits"


def shape_key(o: bpy.types.Object) -> str:
    """A fingerprint of a mesh object's own shape and the materials on it ("" for anything else)."""
    if o.type != "MESH":
        return ""
    if o.mode == "EDIT":
        o.update_from_editmode()
    me = o.data
    co = array("f", [0.0]) * (len(me.vertices) * 3)
    me.vertices.foreach_get("co", co)
    lv = array("i", [0]) * len(me.loops)
    me.loops.foreach_get("vertex_index", lv)
    pn = array("i", [0]) * len(me.polygons)
    me.polygons.foreach_get("loop_total", pn)
    pm = array("i", [0]) * len(me.polygons)
    me.polygons.foreach_get("material_index", pm)
    h = hashlib.sha1(co.tobytes())
    for a in (lv, pn, pm):
        h.update(a.tobytes())
    h.update("|".join(_base_name(m.name) if m else "" for m in me.materials).encode())
    return h.hexdigest()


def state() -> dict:
    """Every object: its type, where it stands (world matrix) and its shape_key."""
    bpy.context.view_layer.update()
    return {o.name: (o.type, [v for row in o.matrix_world for v in row], shape_key(o)) for o in bpy.data.objects}


_base_name = lambda n: re.sub(r"\.\d{3}$", "", n)


def _differs(a, b) -> bool:
    return any(abs(x - y) > 1e-4 for x, y in zip(a, b))


def write_edits(lid: str, base: dict) -> str:
    """What was done to the scene since the script built it (`base`, from state()), into blender/landmarks/edits/<lid>:
    the objects added or reshaped, whole, in <lid>.blend; what was moved and deleted in <lid>.json. Nothing done: no
    edits files. Returns a summary."""
    now = state()
    deleted = sorted(n for n in base if n not in now and base[n][0] in ("MESH", "EMPTY"))
    added = sorted(n for n in now if n not in base and now[n][0] in ("MESH", "EMPTY"))
    reshaped = sorted(n for n in now if n in base and now[n][2] != base[n][2])
    moved = {n: now[n][1] for n in now if n in base and n not in reshaped and _differs(now[n][1], base[n][1])}
    keep = added + reshaped
    js, bl = EDITS / f"{lid}.json", EDITS / f"{lid}.blend"
    if not (deleted or keep or moved):
        for f in (js, bl):
            f.unlink(missing_ok=True)
        return "no changes from the script"
    EDITS.mkdir(parents=True, exist_ok=True)
    if keep:
        objs = [bpy.data.objects[n] for n in keep]
        # (written without their parents, where they stand: an Empty of instances is the script's, not the edit's)
        held = [(o, o.parent, o.matrix_world.copy()) for o in objs if o.parent]
        for o, _, m in held:
            o.parent = None
            o.matrix_world = m
        try:
            bpy.data.libraries.write(str(bl), set(objs), fake_user=True)
        finally:
            for o, p, m in held:
                o.parent = p
                o.matrix_world = m
    else:
        bl.unlink(missing_ok=True)
    js.write_text(json.dumps({"deleted": deleted, "moved": moved, "objects": keep,
                              "base": {n: base[n][2] for n in reshaped}}, indent=1))
    parts = [f"{len(moved)} moved" if moved else "", f"{len(reshaped)} reshaped" if reshaped else "",
             f"{len(added)} added" if added else "", f"{len(deleted)} deleted" if deleted else ""]
    return ", ".join(p for p in parts if p)


def apply_edits(lid: str) -> None:
    """Lay the edits made in Blender (write_edits) over what the script built. A reshaped object whose script-built shape
    has changed since it was edited keeps the edit, with a warning: the hand edit wins until it is removed."""
    js = EDITS / f"{lid}.json"
    if not js.exists():
        return
    e = json.loads(js.read_text())
    objs = bpy.data.objects
    for n in e.get("deleted", []):
        if n in objs:
            objs.remove(objs[n], do_unlink=True)
    for n, m in e.get("moved", {}).items():
        if n in objs:
            objs[n].matrix_world = Matrix([m[0:4], m[4:8], m[8:12], m[12:16]])
        else:
            print(f"{lid}: edits: {n} was moved, but the script no longer makes it")
    names = e.get("objects", [])
    if names:
        for n in names:
            if n in objs:
                if e.get("base", {}).get(n) and shape_key(objs[n]) != e["base"][n]:
                    print(f"{lid}: edits: the script has changed {n} since it was reshaped in Blender; the Blender shape is used")
                objs.remove(objs[n], do_unlink=True)
        with bpy.data.libraries.load(str(EDITS / f"{lid}.blend"), link=False) as (src, dst):
            dst.objects = [n for n in src.objects if n in names]
        for o in dst.objects:
            if o is None:
                continue
            bpy.context.scene.collection.objects.link(o)
            # (a material's look is its name, read by the runtime: the copy that came with the object is the same one)
            for slot in o.material_slots:
                m = slot.material
                if m and m.name != _base_name(m.name) and _base_name(m.name) in bpy.data.materials:
                    slot.material = bpy.data.materials[_base_name(m.name)]
    print(f"{lid}: edits from Blender applied ({len(e.get('moved', {}))} moved, {len(names)} kept whole, "
          f"{len(e.get('deleted', []))} deleted)")


# ------------------------------------------------------------------------------------------------ materials

_mats: dict[str, bpy.types.Material] = {}


def hexrgb(h: str) -> tuple[float, float, float]:
    h = h.lstrip("#")
    return tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4))


def op(finish: str, colour: str, rough: float | None = None, metal: float | None = None, wear: float | None = None) -> bpy.types.Material:
    name = f"op_{finish}_{colour.lstrip('#').lower()}"
    if rough is not None:
        name += f"_r{round(rough * 100)}"
    if metal is not None:
        name += f"_m{round(metal * 100)}"
    if wear is not None:
        name += f"_w{round(wear * 100)}"
    return _material(name, colour)


def gl(colour: str, refl: float = 0.45, rooms: bool = False) -> bpy.types.Material:
    return _material(f"gl_{colour.lstrip('#').lower()}_{round(refl * 100)}" + ("_rooms" if rooms else ""), colour)


def clear(colour: str = "#d3e8dc", opacity: float = 0.14, mirror: float = None) -> bpy.types.Material:
    """Clear glass the game draws see-through: `colour` its tint (a light green, as float glass has), `opacity` how much
    of what is behind it it takes away face-on (the edges, seen at a slant, reflect more); `mirror`, under a roof: how much
    of the open sky's reflection it shows (None: all of it, as in the open)."""
    return _material(f"cg_{colour.lstrip('#').lower()}_{round(opacity * 100)}" + ("" if mirror is None else f"_{round(mirror * 100)}"), colour)


def _material(name: str, colour: str) -> bpy.types.Material:
    m = _mats.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*hexrgb(colour), 1.0)
    _mats[name] = m
    return m


# ------------------------------------------------------------------------------------------------ geometry
# Every helper builds into one bmesh per object and returns the object; faces are flat shaded (one normal per face).

class Builder:
    """Accumulates faces with materials into one mesh object."""

    def __init__(self, name: str):
        self.name = name
        self.bm = bmesh.new()
        self.mats: list[bpy.types.Material] = []

    def _mi(self, mat: bpy.types.Material) -> int:
        if mat not in self.mats:
            self.mats.append(mat)
        return self.mats.index(mat)

    def face(self, pts, mat) -> None:
        vs = [self.bm.verts.new(Vector(p)) for p in pts]
        f = self.bm.faces.new(vs)
        f.material_index = self._mi(mat)

    def quad(self, a, b, c, d, mat) -> None:
        self.face([a, b, c, d], mat)

    def box(self, x0, y0, z0, x1, y1, z1, mat, skip_bottom=True) -> None:
        """Axis-aligned box."""
        v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        faces = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        if not skip_bottom:
            faces.append((3, 2, 1, 0))
        for f in faces:
            self.face([v[i] for i in f], mat)

    def obox(self, frame, s0, s1, d0, d1, z0, z1, mat, skip_bottom=True) -> None:
        """Box in a local frame (origin, along unit vector, out unit vector): s along, d out, z up."""
        (ox, oy), (tx, ty), (nx, ny) = frame
        P = lambda s, d, z: (ox + tx * s + nx * d, oy + ty * s + ny * d, z)
        v = [P(s0, d0, z0), P(s1, d0, z0), P(s1, d1, z0), P(s0, d1, z0), P(s0, d0, z1), P(s1, d0, z1), P(s1, d1, z1), P(s0, d1, z1)]
        # winding: the frame (t, n) is left-handed when n is to the right of t, so orient faces by the sign
        flip = (tx * ny - ty * nx) < 0
        faces = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        if not skip_bottom:
            faces.append((3, 2, 1, 0))
        for f in faces:
            pts = [v[i] for i in f]
            self.face(pts[::-1] if flip else pts, mat)

    def prism(self, ring, z0, z1, side_mat, top_mat=None, bottom=False) -> None:
        """Vertical prism over a counter-clockwise ring."""
        n = len(ring)
        for i in range(n):
            a, b = ring[i], ring[(i + 1) % n]
            self.quad((a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1), side_mat)
        if top_mat is not None:
            self.polygon(ring, z1, top_mat)
        if bottom:
            self.polygon(ring[::-1], z0, side_mat)

    def polygon(self, ring, z, mat) -> None:
        """Horizontal (possibly concave) polygon facing up for a counter-clockwise ring; triangulated."""
        vs = [self.bm.verts.new(Vector((p[0], p[1], z))) for p in ring]
        f = self.bm.faces.new(vs)
        f.material_index = self._mi(mat)
        bmesh.ops.triangulate(self.bm, faces=[f])

    def polygon_z(self, ring, zfun, mat, up=True) -> None:
        """Polygon over a counter-clockwise ring with a height per vertex (a planar slope when zfun is linear)."""
        vs = [self.bm.verts.new(Vector((p[0], p[1], zfun(p)))) for p in (ring if up else ring[::-1])]
        f = self.bm.faces.new(vs)
        f.material_index = self._mi(mat)
        bmesh.ops.triangulate(self.bm, faces=[f])

    def polygon_holes(self, outer, holes, z, mat) -> None:
        """Horizontal polygon with holes at height z (triangulated with mathutils), facing up."""
        from mathutils.geometry import tessellate_polygon
        loops = [[Vector((p[0], p[1], z)) for p in outer]] + [[Vector((p[0], p[1], z)) for p in h] for h in holes]
        flat = [v for loop in loops for v in loop]
        for tri in tessellate_polygon(loops):
            a, b, c = (flat[i] for i in tri)
            if (b - a).cross(c - a).z < 0:
                b, c = c, b
            self.face([a, b, c], mat)

    def lathe(self, cx, cy, profile, seg=24) -> None:
        """Surface of revolution about a vertical axis: profile = [(radius, z, material for the band above), ...]."""
        rings = []
        for r, z, _ in profile:
            rings.append([(cx + r * math.cos(2 * math.pi * k / seg), cy + r * math.sin(2 * math.pi * k / seg), z) for k in range(seg)])
        for i in range(len(rings) - 1):
            self.loft([rings[i], rings[i + 1]], profile[i][2])
        r, z, m = profile[-1]
        if r > 0:
            self.face(rings[-1], m)

    def hip_roof(self, rect, z, rise, overhang, mat, fascia=None) -> None:
        """Hipped roof over a rectangle given as 4 counter-clockwise corners: eaves `overhang` out, ridge `rise` up."""
        cx = sum(p[0] for p in rect) / 4
        cy = sum(p[1] for p in rect) / 4
        out = offset_ring(rect, overhang)
        e = [(p[0], p[1], z) for p in out]
        (ax, ay), (bx, by) = rect[0], rect[1]
        (dx, dy) = rect[3]
        la, lb = math.hypot(bx - ax, by - ay), math.hypot(dx - ax, dy - ay)
        # ridge along the longer side, inset by half the shorter side
        if la >= lb:
            u = ((bx - ax) / la, (by - ay) / la)
            half = max(0.0, (la - lb) / 2)
        else:
            u = ((dx - ax) / lb, (dy - ay) / lb)
            half = max(0.0, (lb - la) / 2)
        r0 = (cx - u[0] * half, cy - u[1] * half, z + rise)
        r1 = (cx + u[0] * half, cy + u[1] * half, z + rise)
        for i in range(4):
            a, b = e[i], e[(i + 1) % 4]
            mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            ra = r0 if (mid[0] - cx) * u[0] + (mid[1] - cy) * u[1] < 0 else r1
            rb = r1 if ra is r0 else r0
            # a face along the ridge is a trapezoid, an end face a triangle
            if half > 0.01 and abs((b[0] - a[0]) * u[0] + (b[1] - a[1]) * u[1]) > 0.5 * math.hypot(b[0] - a[0], b[1] - a[1]):
                near_a = r0 if (a[0] - cx) * u[0] + (a[1] - cy) * u[1] < 0 else r1
                near_b = r1 if near_a is r0 else r0
                self.face([a, b, near_b, near_a], mat)
            else:
                self.face([a, b, ra], mat)
        self.face(e[::-1], mat)
        if fascia is not None:
            for i in range(4):
                a, b = e[i], e[(i + 1) % 4]
                self.quad(a, b, (b[0], b[1], z - 0.3), (a[0], a[1], z - 0.3), fascia)

    def loft(self, rings3d, mat) -> None:
        """Quads between successive closed 3D rings with equal vertex counts."""
        for r0, r1 in zip(rings3d, rings3d[1:]):
            n = len(r0)
            for i in range(n):
                j = (i + 1) % n
                self.quad(r0[i], r0[j], r1[j], r1[i], mat)

    def sweep(self, path, section, mat, closed=False, side_axis=None) -> None:
        """Sweep a 2D section (u across, v up, in the plane normal to the path) along a 3D polyline. For paths in a
        vertical plane (arches) pass `side_axis`, the plane's normal, so the section never twists where the path turns
        vertical."""
        rings = []
        for i, p in enumerate(path):
            a = Vector(path[max(i - 1, 0)])
            b = Vector(path[min(i + 1, len(path) - 1)])
            t = (b - a).normalized()
            if side_axis is not None:
                side = Vector(side_axis).normalized()
            else:
                side = t.cross(Vector((0, 0, 1)))
                if side.length < 1e-6:
                    side = Vector((1, 0, 0))
                side.normalize()
            nrm = side.cross(t).normalized()
            rings.append([Vector(p) + side * u + nrm * v for u, v in section])
        m = len(section)
        for i in range(len(rings) - 1):
            for k in range(m if closed or True else m - 1):
                k2 = (k + 1) % m
                self.quad(rings[i][k], rings[i][k2], rings[i + 1][k2], rings[i + 1][k], mat)
        # end caps
        self.face(list(reversed(rings[0])), mat)
        self.face(rings[-1], mat)

    def done(self, smooth: bool = False) -> bpy.types.Object:
        # faces are separate islands, so normals are not recalculated: the runtime draws landmarks double-sided
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        for p in me.polygons:
            p.use_smooth = smooth
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def template_mesh(name: str, tris, mat) -> bpy.types.Mesh:
    """A mesh from triangles [(p, q, r), ...] of 3D points, vertices shared, smooth-shaded (for a flat part the normals
    stay flat): the shape every instance of it shares."""
    bm = bmesh.new()
    index = {}

    def vert(p):
        k = (round(p[0], 5), round(p[1], 5), round(p[2], 5))
        if k not in index:
            index[k] = bm.verts.new(Vector(p))
        return index[k]

    for tri in tris:
        try:
            bm.faces.new([vert(p) for p in tri])
        except ValueError:
            pass
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for poly in me.polygons:
        poly.use_smooth = True
    return me


def instances(name: str, placements) -> None:
    """Objects sharing meshes under one Empty, for export(..., gpu_instances=True): placements are
    (mesh, (x, y, z), heading in radians about z, (sx, sy, sz))."""
    root = bpy.data.objects.new(name, None)
    coll = bpy.context.scene.collection
    coll.objects.link(root)
    for k, (me, loc, rot, scale) in enumerate(placements):
        ob = bpy.data.objects.new(f"{name}_{k}", me)
        ob.parent = root
        ob.location = loc
        ob.rotation_euler = (0.0, 0.0, rot)
        ob.scale = scale
        coll.objects.link(ob)


def take_plants(placements, kinds: dict, drop=()) -> tuple[list, list]:
    """Split instance placements into what stays in the model and the plants, which the game's own vegetation draws
    since 12 Oct 2026 (src/render/vegetation.ts). `kinds`: a template mesh's name (a trunk, a stem, a shrub) ->
    (species, scale of the vegetation's model at the instance's scale 1); `drop`: the names of the meshes that went
    with them (crowns, nuts). Returns (placements kept, plants as (species, x, y, scale))."""
    keep, plants = [], []
    for pl in placements:
        name = pl[0].name
        if name in kinds:
            sp, k = kinds[name]
            plants.append((sp, pl[1][0], pl[1][1], k * pl[3][0]))
        elif name not in drop:
            keep.append(pl)
    return keep, plants


def write_plants(lid: str, site_data: dict, plants) -> None:
    """The site's planting for the vegetation stage (pipeline vegetation.py reads blender/sites/<id>-plants.json and
    plants nothing else inside the site): (species, x, y, scale), x and y in the site's metres from its anchor. Species
    are the vegetation's (street, park, elm, small, conifer, shrub, palm) or "tree" for any broad crown, its scale then
    that of the 'street' model (a crown 4.5 m in radius at 1)."""
    ax, ay = site_data["anchor"]
    out = [{"sp": sp, "x": round(ax + x, 2), "y": round(ay + y, 2), "s": round(s, 3)} for sp, x, y, s in plants]
    (ROOT / "blender/sites" / f"{lid}-plants.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")
    print(f"{lid}: {len(out)} plants handed to the game's vegetation")


def write_flags(lid: str, flags) -> None:
    """The model's flags for the game's flag asset (src/render/flags: Kobina, 22 Oct 2026), next to its model
    (public/data/v1/landmarks/<lid>.flags.json, or ACCRA_LANDMARK_OUT's folder): a dict a flag, x and y in the site's
    metres from its anchor, z its pole's foot, over the model's ground level ("on": "model") or the terrain under it
    ("ground"), the pole's height and diameter at its foot (m), its finish (0 galvanised, 1 white, 2 timber), a plinth,
    the fabric's fly and hoist (m) and its design (src/render/flags/designs.ts). The flags fly with the wind: none is
    modelled."""
    out = Path(os.environ.get("ACCRA_LANDMARK_OUT") or ROOT / "public/data/v1/landmarks") / f"{lid}.flags.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    keep = ("x", "y", "z", "on", "h", "d", "finish", "plinth", "fly", "hoist", "design")
    rows = [{k: (round(v, 3) if isinstance(v, float) else v) for k, v in f.items() if k in keep} for f in flags]
    out.write_text(json.dumps(rows, separators=(",", ":")) + "\n")
    print(f"{lid}: {len(rows)} flags for the game's flag asset")


def write_hedges(lid: str, site_data: dict, hedges) -> None:
    """The site's hedges, drawn by the game's hedges (src/gen/hedges.ts) with the editor's: (points [(x, y), ...] in the
    site's metres, height, width, plant, shape, trim, flowers, lift). plant: HEDGE_PLANTS in src/data/worldEdits.ts (0
    golden duranta, 1 ficus, 2 ixora, 3 bougainvillea, 4 acalypha, 5 hibiscus, 6 croton); shape 0 box, 1 rounded, 2
    tapered; trim 0 loose .. 1 clipped flat; flowers 0..1; lift: metres the hedge's ground is over the terrain (a bank
    the model raises, which must then follow the terrain: drape_*). tools/hero/landmark_registry.py puts them in the
    registry."""
    ax, ay = site_data["anchor"]
    out = []
    for k, (pts, h, w, plant, shape, trim, flowers, lift) in enumerate(hedges):
        rec = {"id": f"lm:{lid}:{k}", "pts": [[round(ax + x, 2), round(ay + y, 2)] for x, y in pts], "h": h, "w": w,
               "plant": plant, "shape": shape, "trim": trim, "flowers": flowers}
        if lift:
            rec["lift"] = round(lift, 2)
        out.append(rec)
    (ROOT / "blender/sites" / f"{lid}-hedges.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")
    print(f"{lid}: {len(out)} hedges handed to the game's hedges")


def frame_of(a, b):
    """Local frame along segment a->b: origin a, unit tangent, unit outward normal (right of travel), length."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    l = math.hypot(dx, dy)
    t = (dx / l, dy / l)
    return (a, t, (t[1], -t[0])), l


def star_points(cx, cy, r_out, r_in, rot=math.pi / 2):
    pts = []
    for k in range(10):
        r = r_out if k % 2 == 0 else r_in
        a = rot + k * math.pi / 5
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


# ------------------------------------------------------------------------------------------------ 2D outline tools

def signed_area(r) -> float:
    return sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r))) / 2


def ccw(r):
    return r if signed_area(r) > 0 else r[::-1]


def convex_hull(pts):
    pts = sorted(set((round(p[0], 3), round(p[1], 3)) for p in pts))
    if len(pts) < 3:
        return pts
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]


def offset_ring(r, d):
    """Miter offset of a counter-clockwise ring; d > 0 grows it. Keeps the vertex count."""
    n, out = len(r), []
    for i in range(n):
        a, b, c = r[i - 1], r[i], r[(i + 1) % n]
        def nrm(p, q):
            dx, dy = q[0] - p[0], q[1] - p[1]
            l = math.hypot(dx, dy) or 1
            return (dy / l, -dx / l)
        n1, n2 = nrm(a, b), nrm(b, c)
        mx, my = n1[0] + n2[0], n1[1] + n2[1]
        ml = math.hypot(mx, my) or 1
        mx, my = mx / ml, my / ml
        cosh = max(mx * n1[0] + my * n1[1], 0.35)
        out.append((b[0] + mx * d / cosh, b[1] + my * d / cosh))
    return out


def round_ring(r, radius, steps=5):
    """Rounds every corner of a counter-clockwise ring with an arc (shrunk to fit short edges)."""
    n, out = len(r), []
    for i in range(n):
        a, b, c = r[i - 1], r[i], r[(i + 1) % n]
        ux, uy = a[0] - b[0], a[1] - b[1]
        vx, vy = c[0] - b[0], c[1] - b[1]
        la, lc = math.hypot(ux, uy), math.hypot(vx, vy)
        if la < 1e-6 or lc < 1e-6:
            continue
        ux, uy, vx, vy = ux / la, uy / la, vx / lc, vy / lc
        cosang = max(-1.0, min(1.0, ux * vx + uy * vy))
        ang = math.acos(cosang)
        if ang > math.radians(170):
            out.append(b)
            continue
        t = min(radius / math.tan(ang / 2), 0.45 * la, 0.45 * lc)
        p0 = (b[0] + ux * t, b[1] + uy * t)
        p1 = (b[0] + vx * t, b[1] + vy * t)
        # quadratic Bezier through the corner approximates the arc well enough at these sizes
        for k in range(steps + 1):
            s = k / steps
            out.append(((1 - s) ** 2 * p0[0] + 2 * (1 - s) * s * b[0] + s * s * p1[0],
                        (1 - s) ** 2 * p0[1] + 2 * (1 - s) * s * b[1] + s * s * p1[1]))
    return out
