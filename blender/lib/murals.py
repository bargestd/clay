"""Painted columns and pier caps (the Flower Pot Interchange's murals, Kobina 8 Nov 2026: "will be nice if we have the
beautiful ornaments and murals too"). 10 Nov: the first murals, figures drawn as coloured cells of geometry, read as
8-bit sprites; now they are paintings in a texture atlas (tools/hero/murals_paint.py -> public/textures/
murals-flowerpot.ktx2), which the game reads on faces whose material is mu_<tile> (src/gen/landmark.ts parseLook,
src/render/heroMaterial.ts): tiles 0-11 a column's wrap (u round it, v up its painted height), 12-15 cap patterns
that repeat every 1.15 m. These meshes carry texture coordinates; export with texcoords (accra.export).
"""
import math

import bmesh
import bpy
from mathutils import Vector

import accra as A

COLUMN_TILES = 12
PATTERN_TILES = (12, 13, 14, 15)
PATTERN_M = 1.15                 # metres a cap pattern repeats over


def mat(tile: int) -> bpy.types.Material:
    """the material of an atlas tile (white: the colour is the painting's)"""
    return A._material(f"mu_{tile}", "#ffffff")


class UVBuilder:
    """faces with materials and texture coordinates (per corner) into one mesh object; shared vertices where a face
    list gives them (a smooth column), its own otherwise"""

    def __init__(self, name: str):
        self.name = name
        self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new("UVMap")
        self.mats: list = []

    def _mi(self, m) -> int:
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def verts(self, pts):
        return [self.bm.verts.new(Vector(p)) for p in pts]

    def face(self, vs, uvs, m, smooth: bool = False) -> None:
        """a face over vertices `vs` (bmesh verts, or points: new verts), uv per corner"""
        if vs and not isinstance(vs[0], bmesh.types.BMVert):
            vs = self.verts(vs)
        f = self.bm.faces.new(vs)
        f.material_index = self._mi(m)
        f.smooth = smooth
        for loop, (u, v) in zip(f.loops, uvs):
            loop[self.uv].uv = (u, v)

    def done(self) -> bpy.types.Object:
        me = bpy.data.meshes.new(self.name)
        self.bm.normal_update()
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def column(ub: UVBuilder, x: float, y: float, r: float, z0: float, z1: float, front: float, tile: int, n: int = 48) -> None:
    """a painted column round (x, y) from z0 to z1: the tile's painting wrapped round it, its u 0.25 facing the angle
    `front` (radians, anticlockwise from east) and 0.75 the opposite way; smooth, its seam at the back"""
    m = mat(tile)
    a0 = front - math.pi / 2
    lo = ub.verts([(x + r * math.cos(a0 + 2 * math.pi * k / n), y + r * math.sin(a0 + 2 * math.pi * k / n), z0) for k in range(n)])
    hi = ub.verts([(x + r * math.cos(a0 + 2 * math.pi * k / n), y + r * math.sin(a0 + 2 * math.pi * k / n), z1) for k in range(n)])
    for k in range(n):
        k1 = (k + 1) % n
        u0, u1 = k / n, (k + 1) / n
        # (wound so the face looks out: anticlockwise seen from outside)
        ub.face([lo[k], lo[k1], hi[k1], hi[k]], [(u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0)], m, smooth=True)


def cap(ub: UVBuilder, bot, mid, top, centre, tile: int) -> None:
    """a block cap's sides, chamfers and foot (corner lists as flowerpot.block_cap lays them: the foot's, the top of the
    chamfer's, the top's) in a pattern that repeats every PATTERN_M metres"""
    m = mat(tile)
    z_mid = mid[0][2]
    for k in range(4):
        k1 = (k + 1) % 4
        L = math.dist(top[k][:2], top[k1][:2])
        # the side: u along it from its corner, v up from the chamfer's top
        quad = [mid[k], mid[k1], top[k1], top[k]]
        uvs = [(0.0, 0.0), (L / PATTERN_M, 0.0), (L / PATTERN_M, (top[k1][2] - z_mid) / PATTERN_M), (0.0, (top[k][2] - z_mid) / PATTERN_M)]
        _out(ub, quad, uvs, m, centre)
        # the chamfer under it, its pattern carried on down
        Lb = math.dist(bot[k][:2], bot[k1][:2])
        sl = math.dist(bot[k], mid[k])
        inset = (L - Lb) / 2
        quad = [bot[k], bot[k1], mid[k1], mid[k]]
        uvs = [(inset / PATTERN_M, -sl / PATTERN_M), ((inset + Lb) / PATTERN_M, -sl / PATTERN_M), (L / PATTERN_M, 0.0), (0.0, 0.0)]
        _out(ub, quad, uvs, m, centre)
    # the foot (seen from under the deck): the pattern in plan
    x0, y0 = bot[0][0], bot[0][1]
    ax_ = (bot[1][0] - x0, bot[1][1] - y0)
    la = math.hypot(*ax_) or 1.0
    ax_ = (ax_[0] / la, ax_[1] / la)
    uvf = [(((p[0] - x0) * ax_[0] + (p[1] - y0) * ax_[1]) / PATTERN_M, ((p[0] - x0) * -ax_[1] + (p[1] - y0) * ax_[0]) / PATTERN_M) for p in bot]
    _out(ub, list(bot), uvf, m, (centre[0], centre[1], centre[2] + 5.0))


def _out(ub: UVBuilder, pts, uvs, m, inside) -> None:
    """a face wound to look away from `inside` (its uvs following its corners)"""
    n = [0.0, 0.0, 0.0]
    for i in range(len(pts)):
        a, c = pts[i], pts[(i + 1) % len(pts)]
        n[0] += (a[1] - c[1]) * (a[2] + c[2]); n[1] += (a[2] - c[2]) * (a[0] + c[0]); n[2] += (a[0] - c[0]) * (a[1] + c[1])
    cc = [sum(p[k] for p in pts) / len(pts) for k in range(3)]
    if sum(n[k] * (cc[k] - inside[k]) for k in range(3)) < 0:
        pts, uvs = pts[::-1], uvs[::-1]
    ub.face(list(pts), list(uvs), m)
