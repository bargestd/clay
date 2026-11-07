"""The motorbike riders' helmet (Kobina, 7 Nov 2026: "time to upgrade the helmet of the motor riders ... beat it down the
more and add the glass and glossy paint material"): his full-face helmet, models/helmet.obj (git-ignored), reduced
for each level of the riders, its shell the helmet part (19: glossy paint, src/npc/materials.ts) and its visor a part of
its own (26: dark glass), put on a rider's head in place of the open-face helmet blender/npc/accra_vehicles.py made.

Used by accra_vehicles.py rider() (the okada's rider) and blender/npc/riders.py (the ARCADE motorbikes' riders), inside
Blender. The source: 2,832 triangles; a shell and a visor (its two materials); front +Y, up +Z once imported, its width
7.2 units across.
"""
from __future__ import annotations

from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix

SRC = Path(__file__).resolve().parents[2] / "models" / "helmet.obj"
#: the parts (src/npc/materials.ts): the shell (the okada's helmet part) and the visor
HELMET, VISOR = 19, 26
#: the triangles each level keeps (near, middle): its outline held, the visor's edge where it can be
BUDGET = (360, 110)
#: across, its real size (m), and where the head sits in it: the shell's box middle, this far forward and up (m)
WIDTH = 0.262
SEAT = (0.004, -0.012)
#: the shape (_shape): front to back behind the head and ahead of it, and up and down; how near the rounded box the
#: back is filled out, and how square that box is (2: an ellipsoid)
SHORTEN = (0.72, 0.88, 0.95)
ROUND_FILL = 0.95
ROUND_N = 2.6
#: the visor's colour (linear): dark, a little blue, as tinted polycarbonate
VISOR_COL = (0.010, 0.013, 0.020)

_cache: dict[int, tuple[np.ndarray, np.ndarray]] = {}


def _shape(co: np.ndarray) -> np.ndarray:
    """his helmet rounded as his own picture of it shows (Kobina, 7 Nov 2026: "too wide on either side"): the source runs
    1.5 times its width front to back and narrows to a point behind; here it is drawn in front to back (SHORTEN, more
    behind the head), and behind the head every point that falls inside a rounded box (a super-ellipsoid, ROUND_N) as
    long, wide and tall as the helmet is pushed out towards it along its line from the head's middle (never in), the neck's opening left as it is"""
    co = co.copy()
    co[:, 0] *= np.where(co[:, 0] < 0, SHORTEN[0], SHORTEN[1])
    co[:, 2] *= SHORTEN[2]
    a, b, c = abs(float(co[:, 0].min())), float(np.abs(co[:, 1]).max()), float(co[:, 2].max())
    r = np.linalg.norm(co, axis=1)
    d = co / np.maximum(r, 1e-9)[:, None]
    n = ROUND_N
    re = 1.0 / (np.abs(d[:, 0] / a) ** n + np.abs(d[:, 1] / b) ** n + np.abs(d[:, 2] / c) ** n) ** (1 / n)
    # (how much: none ahead of the head, all of it 6 cm behind; none at the neck's opening)
    w = np.clip(-co[:, 0] / 0.06, 0, 1) * np.clip((co[:, 2] + 0.10) / 0.08, 0, 1)
    target = np.maximum(r, ROUND_FILL * re)
    return d * (r + w * (target - r))[:, None]


def _load(level: int) -> tuple[np.ndarray, np.ndarray]:
    """the helmet at a level as triangles (n, 3, 3: Blender's frame, front +X, up +Z, the head's middle at the origin, m)
    and each triangle's material (0 the shell, 1 the visor)"""
    if level in _cache:
        return _cache[level]
    before = set(bpy.data.objects)
    bpy.ops.wm.obj_import(filepath=str(SRC))
    ob = [o for o in bpy.data.objects if o not in before][0]
    me = ob.data
    # (the importer turns the file's Y-up into Blender's Z-up with the object's transform, not in its vertices: into
    # them, then front +Y to +X)
    me.transform(ob.matrix_world)
    ob.matrix_world = Matrix.Identity(4)
    me.transform(Matrix.Rotation(-np.pi / 2, 4, "Z"))
    # (which material is the visor: the smaller one)
    counts = [sum(1 for p in me.polygons if p.material_index == k) for k in range(len(me.materials))]
    visor = int(np.argmin(counts))
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    # (sized by its width; the head's middle at the origin; rounded)
    lo, hi = co.min(0), co.max(0)
    co = (co - (lo + hi) / 2) * (WIDTH / (hi[1] - lo[1]))
    co[:, 0] -= SEAT[0]
    co[:, 2] -= SEAT[1]
    co = _shape(co)
    me.vertices.foreach_set("co", co.ravel())
    me.update()
    tris0 = sum(len(p.vertices) - 2 for p in me.polygons)
    d = ob.modifiers.new("reduce", "DECIMATE")
    d.decimate_type = "COLLAPSE"
    d.ratio = min(1.0, BUDGET[level] / tris0)
    d.use_collapse_triangulate = True
    d.use_symmetry = True
    d.symmetry_axis = "Y"
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    m2 = ev.to_mesh()
    m2.calc_loop_triangles()
    co = np.array([v.co[:] for v in m2.vertices], np.float64)
    tri = np.array([t.vertices[:] for t in m2.loop_triangles], np.int64)
    mat = np.array([1 if t.material_index == visor else 0 for t in m2.loop_triangles], np.int64)
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    out = co[tri], mat
    _cache[level] = out
    return out


def put(m, L: int, centre, shell=None, pitch: float = 0.0) -> None:
    """the helmet on a rider's head: `m` an accra_vehicles Mesh, `centre` the head's middle (Blender's frame), `shell` the
    shell's colour (linear; None: the helmet part's own), `pitch` the head's tilt forward (rad)"""
    P, mat = _load(0 if L == 0 else 1)
    R = np.array(Matrix.Rotation(pitch, 3, "Y"))
    P = P @ R.T + np.asarray(centre, np.float64)
    m.style(HELMET, shell, crease=55)
    for t in np.nonzero(mat == 0)[0]:
        m.tri(*map(tuple, P[t]))
    m.style(VISOR, VISOR_COL, crease=55)
    for t in np.nonzero(mat == 1)[0]:
        m.tri(*map(tuple, P[t]))
