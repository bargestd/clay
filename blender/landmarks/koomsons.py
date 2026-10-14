"""The Koomson's, Tabora (Nii Okaiman West), Accra: a walled family compound at the corner of Cash Link and Precious
Street (Hajj Street), by God Reigns Dominion International School. Neither OSM nor Open Buildings has it (Kobina,
10 Oct 2026), so it is drawn at every quality: this script writes the full model (High, Ultra) and a low-poly one
(Low, Medium: koomsons-low.glb).

References (looked at only; docs/hero/tabora/notes.md): Street View, Sept 2024, on Cash Link (the west front, from the
south-west, the west and the north-west) and on Hajj Street (the north wall, its gate, the mast behind it); the
satellite, looked at only, for the plan; and what Kobina said of it (10 Oct 2026): the gates, the shop, the
single-storey house. Placed relative to the roads as the game draws them (the imagery and OSM disagree by about 5 m).

Axes: e east-north-east across the plot, s north-north-west along Cash Link, from the house's south-west corner.

- The four-storey house (10 x 10 m): unpainted cement render, lighter on the Cash Link front, a white painted band
  round every window. Ground floor: the north half enclosed, a shop in its west end (a roller shutter behind a white
  burglar-proof grille across its porch, steps up to the grille's door); the south half a carport open on columns.
  Three floors above: on the west front a sliding window, a recessed bay with an arched head, a balcony and a red
  railing (the top one with a solid front), and another window; dark-framed windows of blue glass on the south and
  east; small windows on the north. A low red sheet roof behind a parapet, the stair head a concrete slab.
- The main gate across the carport's west side: matte black, three leaves, each a front sheet of square perforations
  in a tube frame with a plain sheet covering the back.
- The single-storey house: it faces north and runs east to west across the land, about 5 ft clear of the west, east
  and south walls, ending just short of the storey building; off-white, a low gable roof of grey sheet with white
  fascia boards, its gable (and a vent block) to Cash Link. A third low building on the east side under a rust-pink
  lean-to roof. A white water tank on a stand.
- The red and white lattice mast in the north yard behind the small gate: four legs tapering, antennas at its top.
- The wall on Cash Link. South of the gate: 2.7 m, pale old plaster below, the raised top in grey cement render with
  pink primer showing under it, bare block courses on the last panel; slim piers clad to 2 m in thin strip tiles in a
  mix of browns; the broad gate pier in the same tiles. North of the house: cream render and one panel of bare buff
  blockwork between the same tiled piers, three whitewashed block courses added on top, a coil of razor wire.
- The wall on Precious Street in the same two renders, with the small gate (the main gate's make, a person and a half
  wide) between piers clad in grey-brown strip tiles. Plain walls on the other two sides.
- Plants: coconut palms in the north yard, a bushy tree by the small gate, a young tree between the wall and the
  single-storey house, weeds at the foot of the wall on Cash Link, shrubs on the Precious Street verge.
Windows, railing bars, the main gate's panels and the house's other repeats are instances under perch_k (they stand
with the house); pier tiles, razor wire, the small gate's panels and plants are instances under perchT_k (each on the
terrain under it).
"""
import math
import random
import sys
from pathlib import Path

from mathutils import Vector
from mathutils.geometry import tessellate_polygon

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

UE = (0.9556, 0.2947)                      # e: east-north-east
US = (-0.2947, 0.9556)                     # s: north-north-west, along Cash Link
O = (-5 * UE[0] - 5 * US[0], -5 * UE[1] - 5 * US[1])    # the house's south-west corner (the anchor is its middle)


def W(e, s):
    return (O[0] + UE[0] * e + US[0] * s, O[1] + UE[1] * e + US[1] * s)


def W3(e, s, z):
    x, y = W(e, s)
    return (x, y, z)


class Face:
    """A wall line from p0 to p1 in (e, s): t along it, d out to the right of travel, z up."""

    def __init__(self, p0, p1):
        self.fr, self.L = A.frame_of(W(*p0), W(*p1))

    def pt(self, t, d, z):
        (o, tt, nn) = self.fr
        return (o[0] + tt[0] * t + nn[0] * d, o[1] + tt[1] * t + nn[1] * d, z)

    @property
    def heading(self):
        return math.atan2(self.fr[1][1], self.fr[1][0])


def box_tris(x0, y0, z0, x1, y1, z1, bottom=False):
    """A box as triangles, each face pulled in a hair so a template keeps flat normals."""
    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    faces = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(3, 2, 1, 0)] if bottom else [])
    tris = []
    for f in faces:
        pts = [v[i] for i in f]
        c = [sum(p[k] for p in pts) / 4 for k in range(3)]
        pts = [tuple(p[k] + (c[k] - p[k]) * 4e-4 for k in range(3)) for p in pts]
        tris += [[pts[0], pts[1], pts[2]], [pts[0], pts[2], pts[3]]]
    return tris


def tile_tris():
    """A wall tile in the unit frame: its face (out from the wall, y = -1) and its top edge."""
    f = [(0, -1, 0), (1, -1, 0), (1, -1, 1), (0, -1, 1)]
    t = [(0, -1, 1), (1, -1, 1), (1, 0, 1), (0, 0, 1)]
    return [[f[0], f[1], f[2]], [f[0], f[2], f[3]], [t[0], t[1], t[2]], [t[0], t[2], t[3]]]


def quad_tris(quads):
    """Unit-frame quads (x0, x1, z0, z1, y): x along the wall, z up, outwards is -y."""
    tris = []
    for x0, x1, z0, z1, y in quads:
        a, b, c, d = (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)
        tris += [[a, b, c], [a, c, d]]
    return tris


def blob_tris(cx, cy, cz, rx, rz, seg=8, rings=5, jit=0.18, rnd=random):
    """A lumpy ellipsoid (a canopy)."""
    pts = []
    for i in range(rings + 1):
        phi = math.pi * i / rings
        row = []
        for k in range(seg):
            th = 2 * math.pi * (k + 0.5 * (i % 2)) / seg
            j = 1 + rnd.uniform(-jit, jit)
            row.append((cx + rx * j * math.sin(phi) * math.cos(th), cy + rx * j * math.sin(phi) * math.sin(th), cz - rz * math.cos(phi)))
        pts.append(row)
    tris = []
    for a, b in zip(pts, pts[1:]):
        for k in range(seg):
            p, q, r_, s_ = a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]
            tris += [[p, q, r_], [p, r_, s_]]
    return tris


def lathe_tris(prof, seg, cx=0.0, cy=0.0, top=True, lean=None):
    rings = []
    for r, z in prof:
        ox = lean(z) if lean else 0.0
        rings.append([(cx + ox + r * math.cos(2 * math.pi * (k + 0.5) / seg), cy + r * math.sin(2 * math.pi * (k + 0.5) / seg), z) for k in range(seg)])
    tris = []
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            p, q, r_, s_ = a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]
            tris += [[p, q, r_], [p, r_, s_]]
    if top and prof[-1][0] > 0:
        ox = lean(prof[-1][1]) if lean else 0.0
        c = (cx + ox, cy, prof[-1][1] + 1e-4)
        tris += [[c, rings[-1][k], rings[-1][(k + 1) % seg]] for k in range(seg)]
    return tris


def stick(bld, p, q, w, mat):
    """A square bar between two points."""
    a, b = Vector(p), Vector(q)
    d = b - a
    if d.length < 1e-6:
        return
    d.normalize()
    up = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
    x = d.cross(up).normalized() * (w / 2)
    y = d.cross(x).normalized() * (w / 2)
    ca = [a + x + y, a - x + y, a - x - y, a + x - y]
    cb = [b + x + y, b - x + y, b - x - y, b + x - y]
    for i in range(4):
        j = (i + 1) % 4
        bld.face([tuple(ca[i]), tuple(ca[j]), tuple(cb[j]), tuple(cb[i])], mat)


def fine(bld, outer, z, mat, maxe=6.0):
    """A ground polygon cut into triangles no longer than maxe a side, to drape over the terrain."""
    loop = [Vector((p[0], p[1], 0.0)) for p in outer]

    def split(a, c, d):
        la, lc, ld = (c - d).length, (d - a).length, (a - c).length
        if max(la, lc, ld) <= maxe:
            if (c - a).cross(d - a).z < 0:
                c, d = d, c
            bld.face([(a.x, a.y, z), (c.x, c.y, z), (d.x, d.y, z)], mat)
        elif la >= lc and la >= ld:
            m = (c + d) / 2
            split(a, c, m)
            split(a, m, d)
        elif lc >= ld:
            m = (d + a) / 2
            split(c, d, m)
            split(c, m, a)
        else:
            m = (a + c) / 2
            split(d, a, m)
            split(d, m, c)

    for tri in tessellate_polygon([loop]):
        split(*(loop[i] for i in tri))


def build(low: bool) -> None:
    A.reset()
    A._mats.clear()
    rnd = random.Random(7)

    RENDER = A.op("concrete", "#b7af9e", rough=0.9, wear=0.5)          # unpainted cement render
    RENDER_W = A.op("render", "#cbc2ae", rough=0.85, wear=0.45)        # the Cash Link front: lighter screed
    SLAB = A.op("concrete", "#b3aea2", rough=0.9, wear=0.45)
    SOFFIT = A.op("concrete", "#8f8b82", rough=0.95)
    CONC = A.op("concrete", "#a9a59b", rough=0.9, wear=0.5)
    WHITE = A.op("render", "#e9e4d6", rough=0.7, wear=0.35)            # the single-storey house: off-white
    CREAM = A.op("render", "#d9cfb6", rough=0.8, wear=0.4)
    WIN_WHITE = A.op("render", "#f4f4f1", rough=0.4, wear=0.1)
    WIN_DARK = A.op("metal", "#22262a", rough=0.5, metal=0.5)
    GLASS_CLEAR = A.gl("#4d5a60", 0.4)
    GLASS_BLUE = A.gl("#27435f", 0.5)
    WIN_LOW = A.op("render", "#2b3238", rough=0.4, wear=0.0)             # a window on the low-poly model
    DOOR = A.op("render", "#5a3b2a", rough=0.6, wear=0.3)
    DARK = A.op("concrete", "#23262a", rough=0.95)
    RAIL_RED = A.op("metal", "#b4483c", rough=0.5, metal=0.4, wear=0.2)
    GATE_BLACK = A.op("metal", "#1c1d1f", rough=0.92, metal=0.0, wear=0.1)   # both gates, matte black: the perforated front
    GATE_BACK = A.op("metal", "#0e0f10", rough=0.95, metal=0.0)              # and the sheet covering the back
    SHUTTER = A.op("metal", "#b6b9b8", rough=0.6, metal=0.3, wear=0.3)       # the shop's shutter behind the grille
    SHUTTER_D = A.op("metal", "#8b8e8d", rough=0.6, metal=0.3)
    GRILLE = A.op("metal", "#e2e2de", rough=0.5, metal=0.3)
    ROOF_RED = A.op("ribbed", "#a3413a", rough=0.6, metal=0.3, wear=0.35)
    ROOF_GREY = A.op("ribbed", "#8f9396", rough=0.5, metal=0.5, wear=0.5)
    ROOF_RUST = A.op("ribbed", "#a8705c", rough=0.7, metal=0.3, wear=0.6)
    FASCIA_W = A.op("render", "#f5f5f2", rough=0.6, wear=0.2)
    FASCIA_B = A.op("render", "#6b4a35", rough=0.7, wear=0.3)
    BLOCK = A.op("concrete", "#c4a981", rough=0.95, wear=0.5)            # bare sandcrete blocks, buff
    BLOCK_W = A.op("concrete", "#e2ded2", rough=0.95, wear=0.4)          # the later courses on top, whitewashed
    MORTAR = A.op("concrete", "#d6cebe", rough=0.95)                     # pale joints in the buff blockwork
    MORTAR_G = A.op("concrete", "#a9a294", rough=0.95)                   # grey joints in the white courses
    WALL = A.op("concrete", "#a59f92", rough=0.9, wear=0.55)             # fresh grey cement render: where a wall was raised
    WALL_OLD = A.op("render", "#cdc5b4", rough=0.9, wear=0.55)           # the older, paler plaster below it
    WALL_CREAM = A.op("render", "#ddd5c5", rough=0.9, wear=0.5)          # the rendered panels north of the house
    PRIMER = A.op("render", "#d39a7c", rough=0.9, wear=0.5)              # pink primer showing under the raised top
    # the piers' cladding: thin strip tiles in a mix of browns (Cash Link), of grey-browns (the Precious Street gate)
    STRIP = [A.op("stone", c, rough=0.85, wear=0.3) for c in ("#6e5546", "#8a6a54", "#96775f", "#57463c", "#a88b72", "#7c5646", "#8f6c57")]
    SLATE = [A.op("stone", c, rough=0.8, wear=0.25) for c in ("#5a524e", "#77685f", "#8d7d72", "#46423f", "#6a5a52")]
    GROUT = A.op("concrete", "#5b554d", rough=0.95)
    STEEL_BLACK = A.op("metal", "#1d1e20", rough=0.5, metal=0.6)
    MAST_RED = A.op("metal", "#c8322c", rough=0.5, metal=0.5)
    MAST_WHITE = A.op("metal", "#ecece8", rough=0.5, metal=0.5)
    EARTH = A.op("render", "#b0977c", rough=0.95, wear=0.4)
    TANK = A.op("render", "#f0efe9", rough=0.5, wear=0.2)
    TRUNK = A.op("render", "#6b5a48", rough=0.95)
    PALM_BARK = A.op("render", "#8b7c66", rough=0.95)
    FROND = A.op("render", "#4c7a33", rough=0.9)
    NUT = A.op("render", "#7a7f3a", rough=0.8)
    LEAF = A.op("render", "#2f5a2a", rough=0.95)
    LEAF2 = A.op("render", "#467a36", rough=0.95)
    WEED = A.op("render", "#6f8f45", rough=0.95)

    PLACE, PLACE_T = [], []                # instances standing with the house; instances on the terrain under them

    # -------------------------------------------------------------------------------------------- shared templates
    if not low:
        fb = 0.055
        T_GLASS_C = A.template_mesh("k_glass_clear", quad_tris([(0, 1, 0, 1, -0.012)]), GLASS_CLEAR)
        T_GLASS_B = A.template_mesh("k_glass_blue", quad_tris([(0, 1, 0, 1, -0.012)]), GLASS_BLUE)
        # a sliding window: the outer frame, the meeting stiles of the two leaves
        slide = [(0, 1, 0, fb, -0.035), (0, 1, 1 - fb, 1, -0.035), (0, fb * 0.7, 0, 1, -0.035), (1 - fb * 0.7, 1, 0, 1, -0.035),
                 (0.5 - fb * 0.55, 0.5 + fb * 0.1, 0, 1, -0.03), (0.5 - fb * 0.1, 0.5 + fb * 0.55, 0, 1, -0.045)]
        T_FRAME_W = A.template_mesh("k_frame_white", quad_tris(slide), WIN_WHITE)
        T_FRAME_D = A.template_mesh("k_frame_dark", quad_tris(slide), WIN_DARK)
        T_BAR = A.template_mesh("k_rail_bar", box_tris(-0.008, -0.008, 0.0, 0.008, 0.008, 1.0), RAIL_RED)
        # a gate's perforated sheet: a grid of flat bars leaving square holes; half a hole at each edge, so panels join
        lat = []
        for i in range(12):
            x = (i + 0.5) / 12
            lat.append((x - 0.017, x + 0.017, 0, 1, 0.0))
            lat.append((0, 1, x - 0.017, x + 0.017, -0.003))
        T_PANEL = A.template_mesh("k_gate_panel", quad_tris(lat), GATE_BLACK)
        T_TILES = {id(m): A.template_mesh(f"k_tile_{i}", tile_tris(), m) for i, m in enumerate(STRIP + SLATE)}
        # razor wire: one loop of the coil
        ring = []
        for k in range(12):
            a0, a1 = 2 * math.pi * k / 12, 2 * math.pi * (k + 1) / 12
            p0, p1 = (0.0, 0.24 * math.cos(a0), 0.24 + 0.24 * math.sin(a0)), (0.09, 0.24 * math.cos(a1), 0.24 + 0.24 * math.sin(a1))
            ring += [[p0, p1, (p1[0], p1[1] * 0.93, 0.24 + (p1[2] - 0.24) * 0.93)], [p0, (p1[0], p1[1] * 0.93, 0.24 + (p1[2] - 0.24) * 0.93), (p0[0], p0[1] * 0.93, 0.24 + (p0[2] - 0.24) * 0.93)]]
        T_RAZOR = A.template_mesh("k_razor", ring, A.op("metal", "#b9bdc0", rough=0.4, metal=0.8))

    def on(face, t, z, w, h, mesh, d=0.0, depth=1.0, terrain=False):
        x, y, _ = face.pt(t, d, 0.0)
        (PLACE_T if terrain else PLACE).append((mesh, (x, y, z), face.heading, (w, depth, h)))

    def facade(bld, face, z0, z1, mat, ops=(), t0=0.0, t1=None, surround=None):
        """A wall with real openings: quads round them, reveals into them, and what stands in each. `surround`: a
        painted band round each window and balcony bay."""
        t1 = face.L if t1 is None else t1
        if low:
            bld.quad(face.pt(t0, 0, z0), face.pt(t1, 0, z0), face.pt(t1, 0, z1), face.pt(t0, 0, z1), mat)
            for (a, b, za, zb, kind) in ops:
                m = DOOR if kind == "door" else DARK if kind in ("balc", "void") else SHUTTER if kind == "shop" else WIN_LOW
                bld.quad(face.pt(a, 0.02, za), face.pt(b, 0.02, za), face.pt(b, 0.02, zb), face.pt(a, 0.02, zb), m)
            return
        ts = sorted({t0, t1} | {o[0] for o in ops} | {o[1] for o in ops})
        zs = sorted({z0, z1} | {o[2] for o in ops} | {o[3] for o in ops})
        for ta, tb in zip(ts, ts[1:]):
            for za, zb in zip(zs, zs[1:]):
                tm, zm = (ta + tb) / 2, (za + zb) / 2
                if any(o[0] < tm < o[1] and o[2] < zm < o[3] for o in ops):
                    continue
                bld.quad(face.pt(ta, 0, za), face.pt(tb, 0, za), face.pt(tb, 0, zb), face.pt(ta, 0, zb), mat)
        for (a, b, za, zb, kind) in ops:
            dep = {"balc": 1.0, "void": 0.5, "door": 0.12, "shop": 0.1}.get(kind, 0.14)
            bld.quad(face.pt(a, 0, za), face.pt(a, -dep, za), face.pt(a, -dep, zb), face.pt(a, 0, zb), mat)
            bld.quad(face.pt(b, -dep, za), face.pt(b, 0, za), face.pt(b, 0, zb), face.pt(b, -dep, zb), mat)
            bld.quad(face.pt(a, 0, za), face.pt(b, 0, za), face.pt(b, -dep, za), face.pt(a, -dep, za), mat)
            bld.quad(face.pt(a, -dep, zb), face.pt(b, -dep, zb), face.pt(b, 0, zb), face.pt(a, 0, zb), SOFFIT)
            if kind in ("winW", "winD"):
                on(face, a, za, b - a, zb - za, T_GLASS_C if kind == "winW" else T_GLASS_B, -dep)
                on(face, a, za, b - a, zb - za, T_FRAME_W if kind == "winW" else T_FRAME_D, -dep)
                bld.obox(face.fr, a - 0.06, b + 0.06, -dep, 0.05, za - 0.06, za, mat, skip_bottom=False)       # the sill
            elif kind == "door":
                bld.quad(face.pt(a, -dep, za), face.pt(b, -dep, za), face.pt(b, -dep, zb), face.pt(a, -dep, zb), DOOR)
                for q in (0.33, 0.66):
                    zq = za + (zb - za) * q
                    bld.quad(face.pt(a + 0.08, -dep + 0.01, zq - 0.02), face.pt(b - 0.08, -dep + 0.01, zq - 0.02),
                             face.pt(b - 0.08, -dep + 0.01, zq + 0.02), face.pt(a + 0.08, -dep + 0.01, zq + 0.02), DARK)
            elif kind == "void":
                bld.quad(face.pt(a, -dep, za), face.pt(b, -dep, za), face.pt(b, -dep, zb), face.pt(a, -dep, zb), DARK)
            elif kind == "shop":                                 # a roller shutter: slats, side guides, the box it rolls into
                bld.quad(face.pt(a, -dep, za), face.pt(b, -dep, za), face.pt(b, -dep, zb), face.pt(a, -dep, zb), SHUTTER)
                zq = za + 0.16
                while zq < zb - 0.34:
                    bld.quad(face.pt(a + 0.05, -dep + 0.006, zq - 0.008), face.pt(b - 0.05, -dep + 0.006, zq - 0.008),
                             face.pt(b - 0.05, -dep + 0.006, zq + 0.008), face.pt(a + 0.05, -dep + 0.006, zq + 0.008), SHUTTER_D)
                    zq += 0.09
                bld.obox(face.fr, a, b, -dep, 0.03, zb - 0.3, zb, SHUTTER, skip_bottom=False)
                bld.obox(face.fr, a + 0.05, b - 0.05, -dep, -dep + 0.025, za, za + 0.07, SHUTTER_D)
                for (ta, tb_) in ((a, a + 0.05), (b - 0.05, b)):
                    bld.obox(face.fr, ta, tb_, -dep, -dep + 0.035, za, zb - 0.3, SHUTTER_D)
            if kind == "balc":                                   # the bay's head a shallow arch
                rise, n = 0.16, 8
                for k in range(n):
                    ta, tb_ = a + (b - a) * k / n, a + (b - a) * (k + 1) / n
                    ya, yb = rise * (2 * k / n - 1) ** 2, rise * (2 * (k + 1) / n - 1) ** 2
                    bld.quad(face.pt(ta, 0, zb - ya), face.pt(tb_, 0, zb - yb), face.pt(tb_, 0, zb), face.pt(ta, 0, zb), mat)
                    bld.quad(face.pt(ta, 0, zb - ya), face.pt(tb_, 0, zb - yb), face.pt(tb_, -0.2, zb - yb), face.pt(ta, -0.2, zb - ya), SOFFIT)
            if surround is not None and kind in ("winW", "winD", "balc"):
                w_ = 0.09
                zl = za - 0.06 if kind != "balc" else za + 0.02
                bands = [(a - w_, b + w_, zb, zb + w_), (a - w_, a, zl, zb), (b, b + w_, zl, zb)]
                if kind != "balc":
                    bands.append((a - w_, b + w_, zl - w_, zl))
                for (ta, tb_, zc, zd) in bands:
                    bld.quad(face.pt(ta, 0.012, zc), face.pt(tb_, 0.012, zc), face.pt(tb_, 0.012, zd), face.pt(ta, 0.012, zd), surround)

    def railing(bld, face, pts, z, h=1.0, mat_bars=None):
        """A railing along a polyline of (t, d) on a face: top and bottom rails, close vertical bars."""
        for (ta, da), (tb, db) in zip(pts, pts[1:]):
            pa, pb = face.pt(ta, da, 0.0), face.pt(tb, db, 0.0)
            if low:
                bld.quad((pa[0], pa[1], z), (pb[0], pb[1], z), (pb[0], pb[1], z + h), (pa[0], pa[1], z + h), RAIL_RED)
                continue
            stick(bld, (pa[0], pa[1], z + h), (pb[0], pb[1], z + h), 0.045, RAIL_RED)
            stick(bld, (pa[0], pa[1], z + 0.08), (pb[0], pb[1], z + 0.08), 0.03, RAIL_RED)
            n = max(1, round(math.dist(pa, pb) / 0.11))
            for k in range(n + 1):
                x, y = pa[0] + (pb[0] - pa[0]) * k / n, pa[1] + (pb[1] - pa[1]) * k / n
                PLACE.append((T_BAR, (x, y, z + 0.08), 0.0, (1.0, 1.0, h - 0.08)))

    # -------------------------------------------------------------------------------------------- the four-storey house
    hb = A.Builder("ground-midkhouse-walls")
    hr = A.Builder("ground-midkhouse-roof")
    hd = A.Builder("ground-midkhouse-details")
    FS, FE, FN, FW = Face((0, 0), (10, 0)), Face((10, 0), (10, 10)), Face((10, 10), (0, 10)), Face((0, 10), (0, 0))
    ZB = -1.2
    G1 = 3.1                                # the ground storey to the underside of the first floor
    FLOORS = [3.3, 6.5, 9.7]
    TOP = 12.9

    # the floors above: each face in bands of a storey, with its openings
    for f, zf in enumerate(FLOORS):
        wa = (1.2, 3.7, zf + 0.85, zf + 2.45, "winW") if f == 0 else (1.4, 3.5, zf + 1.0, zf + 2.3, "winW")
        facade(hb, FW, zf, zf + 3.2, RENDER_W, [wa, (4.3, 5.7, zf + 0.02, zf + 2.5, "balc"), (6.6, 8.8, zf + 1.0, zf + 2.3, "winW")], surround=WIN_WHITE)
        facade(hb, FS, zf, zf + 3.2, RENDER, [(0.9, 2.9, zf + 0.95, zf + 2.3, "winD"), (3.9, 5.9, zf + 0.95, zf + 2.3, "winD"),
                                              (6.9, 8.0, zf + 0.95, zf + 2.3, "winD"), (8.7, 9.3, zf + 1.5, zf + 2.2, "winD")], surround=WIN_WHITE)
        facade(hb, FE, zf, zf + 3.2, RENDER, [(1.2, 2.8, zf + 1.0, zf + 2.3, "winD"), (4.6, 5.4, zf + 1.5, zf + 2.6, "winD"),
                                              (7.0, 8.6, zf + 1.0, zf + 2.3, "winD")], surround=WIN_WHITE)
        facade(hb, FN, zf, zf + 3.2, RENDER, [(1.5, 2.4, zf + 1.2, zf + 2.2, "winW"), (4.5, 5.4, zf + 1.2, zf + 2.2, "winW"),
                                              (7.2, 8.1, zf + 1.2, zf + 2.2, "winW")], surround=WIN_WHITE)
        # the balcony in its bay on the west front: the back wall and door, the slab standing out, the red railing; the
        # top one has a solid front under its rail
        if not low:
            hb.quad(FW.pt(4.3, -1.0, zf), FW.pt(5.7, -1.0, zf), FW.pt(5.7, -1.0, zf + 2.5), FW.pt(4.3, -1.0, zf + 2.5), RENDER_W)
            hb.quad(FW.pt(4.55, -0.98, zf + 0.02), FW.pt(5.4, -0.98, zf + 0.02), FW.pt(5.4, -0.98, zf + 2.1), FW.pt(4.55, -0.98, zf + 2.1), DOOR)
        hb.obox(FW.fr, 4.15, 5.85, -1.0 if not low else 0.0, 0.85, zf - 0.16, zf + 0.02, SLAB, skip_bottom=False)
        if f == 2:
            for (a, b, d0, d1) in ((4.15, 5.85, 0.75, 0.85), (4.15, 4.25, 0.0, 0.85), (5.75, 5.85, 0.0, 0.85)):
                hb.obox(FW.fr, a, b, d0, d1, zf, zf + 0.5, RENDER_W)
            railing(hd, FW, [(4.2, 0.0), (4.2, 0.8), (5.8, 0.8), (5.8, 0.0)], zf + 0.5, h=0.5)
        else:
            railing(hd, FW, [(4.2, 0.0), (4.2, 0.8), (5.8, 0.8), (5.8, 0.0)], zf, h=1.0)
    # the first-floor slab: its edge a band all round, its underside the carport's ceiling
    hb.prism(A.ccw([W(-0.04, -0.04), W(10.04, -0.04), W(10.04, 10.04), W(-0.04, 10.04)]), G1, 3.3, SLAB, bottom=True)
    # the parapet and the low red roof behind it; the stair head a concrete slab
    for face in (FS, FE, FN, FW):
        hr.obox(face.fr, 0.0, face.L, -0.15, 0.0, TOP, TOP + 0.4, RENDER_W if face is FW else RENDER)
        hr.obox(face.fr, -0.03, face.L + 0.03, -0.18, 0.04, TOP + 0.4, TOP + 0.46, SLAB, skip_bottom=False)
    hr.hip_roof(A.ccw([W(0.15, 0.15), W(9.85, 0.15), W(9.85, 9.85), W(0.15, 9.85)]), TOP + 0.08, 0.95, 0.0, ROOF_RED)
    hr.prism(A.ccw([W(3.6, 6.9), W(6.4, 6.9), W(6.4, 9.6), W(3.6, 9.6)]), TOP + 0.1, TOP + 1.2, SLAB, SLAB)

    # the ground storey: the enclosed half on the north, a shop in its west end behind the grille; the carport on the
    # south, open on columns, the main gate across its west side
    SPLIT, PORCH = 5.2, 0.3
    GS, GE2, GN2 = Face((0.0, SPLIT), (10, SPLIT)), Face((10, SPLIT), (10, 10)), Face((10, 10), (0, 10))
    GW = Face((1.2, 9.65), (1.2, 5.85))                          # the shop's front, back from the grille
    facade(hb, GS, ZB, G1, RENDER, [(2.2, 3.15, 0.06, 2.15, "door"), (5.2, 6.8, 1.0, 2.2, "winD")], surround=WIN_WHITE)
    facade(hb, GE2, ZB, G1, RENDER, [(1.3, 2.9, 1.0, 2.2, "winD")], surround=WIN_WHITE)
    facade(hb, GN2, ZB, G1, RENDER, [(2.0, 2.9, 1.3, 2.2, "winW"), (6.5, 7.4, 1.3, 2.2, "winW")], surround=WIN_WHITE)
    facade(hb, GW, PORCH, G1, RENDER_W, [(0.3, 3.5, PORCH + 0.02, 2.75, "shop")])
    for (s0, s1) in ((SPLIT, 5.85), (9.65, 10.0)):               # the west front solid either side of the grille
        hb.prism(A.ccw([W(0.0, s0), W(1.2, s0), W(1.2, s1), W(0.0, s1)]), ZB, G1, RENDER_W)
    for (e0, s0) in ((0.0, 0.0), (4.8, 0.0), (9.65, 0.0), (9.65, SPLIT - 0.35)):
        hb.prism(A.ccw([W(e0, s0), W(e0 + 0.35, s0), W(e0 + 0.35, s0 + 0.35), W(e0, s0 + 0.35)]), ZB, G1, RENDER)
    hb.prism(A.ccw([W(0.0, 0.0), W(10, 0.0), W(10, SPLIT), W(0.0, SPLIT)]), ZB, 0.06, CONC, CONC)             # the carport's floor
    hb.prism(A.ccw([W(0.0, 5.85), W(1.2, 5.85), W(1.2, 9.65), W(0.0, 9.65)]), ZB, PORCH, CONC, CONC)        # the shop's porch
    # steps up to the grille's door from the road
    for i in range(2):
        hb.prism(A.ccw([W(-0.32 * (i + 1), 6.0), W(-0.32 * i, 6.0), W(-0.32 * i, 7.45), W(-0.32 * (i + 1), 7.45)]), ZB, PORCH - 0.15 * i, CONC, CONC)

    # the burglar-proof grille across the shop's porch: white bars in a pattern of rectangles, a door in it
    g0, g1, zg0, zg1 = 0.38, 4.12, PORCH + 0.04, G1 - 0.05
    if low:
        hd.quad(FW.pt(g0, -0.03, zg0), FW.pt(g1, -0.03, zg0), FW.pt(g1, -0.03, zg1), FW.pt(g0, -0.03, zg1), GRILLE)
    else:
        def bar(ta, za, tb, zb, w=0.03):
            hd.quad(*( [FW.pt(ta - w / 2, -0.03, za), FW.pt(ta + w / 2, -0.03, za), FW.pt(tb + w / 2, -0.03, zb), FW.pt(tb - w / 2, -0.03, zb)]
                       if abs(ta - tb) < 1e-6 else
                       [FW.pt(ta, -0.03, za - w / 2), FW.pt(tb, -0.03, zb - w / 2), FW.pt(tb, -0.03, zb + w / 2), FW.pt(ta, -0.03, za + w / 2)] ), GRILLE)
        cols = 10
        cw = (g1 - g0) / cols
        for k in range(cols + 1):
            bar(g0 + k * cw, zg0, g0 + k * cw, zg1, 0.035)
        for z in (zg0, zg1):
            bar(g0, z, g1, z, 0.05)
        for k in range(cols):                                  # rectangles stepping up and down from bay to bay
            ta, tb = g0 + k * cw, g0 + (k + 1) * cw
            for z in ((0.85, 1.65, 2.4) if k % 2 else (1.2, 2.0, 2.7)):
                bar(ta, z, tb, z, 0.03)
            tm = (ta + tb) / 2
            za_, zb_ = ((1.05, 1.45) if k % 2 else (1.4, 1.8))
            bar(tm, za_, tm, zb_, 0.025)
        d0, d1 = g0 + 6 * cw, g0 + 9 * cw                      # the door's heavier stiles, towards the gate
        for t in (d0, d1):
            bar(t, zg0, t, 2.45, 0.06)
        bar(d0, 2.45, d1, 2.45, 0.06)

    def gate(bld, face, t0, t1, ztop, leaves, d=0.0, terrain=False):
        """A matte black gate in two layers: a front sheet of square perforations in a tube frame, a plain sheet
        covering the back."""
        if low:
            bld.quad(face.pt(t0, d + 0.03, 0.1), face.pt(t1, d + 0.03, 0.1), face.pt(t1, d + 0.03, ztop), face.pt(t0, d + 0.03, ztop), GATE_BLACK)
            return
        lw = (t1 - t0) / leaves
        for leaf in range(leaves):
            a, b = t0 + leaf * lw + (0.01 if leaf else 0.0), t0 + (leaf + 1) * lw - (0.01 if leaf < leaves - 1 else 0.0)
            bld.obox(face.fr, a, b, d - 0.012, d, 0.1, ztop, GATE_BACK, skip_bottom=False)
            for (ta, tb_, za, zb) in ((a, b, 0.1, 0.16), (a, b, ztop - 0.06, ztop), (a, a + 0.06, 0.1, ztop), (b - 0.06, b, 0.1, ztop)):
                bld.obox(face.fr, ta, tb_, d, d + 0.06, za, zb, GATE_BLACK, skip_bottom=False)
            nc, nr = max(1, round((b - a - 0.12) / 0.72)), max(1, round((ztop - 0.22) / 0.72))
            pw, ph = (b - a - 0.12) / nc, (ztop - 0.22) / nr
            for c in range(nc):
                for r in range(nr):
                    on(face, a + 0.06 + c * pw, 0.16 + r * ph, pw, ph, T_PANEL, d + 0.035, terrain=terrain)

    # the main gate across the carport, from the shop's corner to the tiled pier: three leaves
    gt0, gt1 = 10 - SPLIT, 9.6                                  # along the west front (t = 10 - s)
    gate(hd, FW, gt0, gt1, 2.3, 3)
    if not low:
        hd.obox(FW.fr, gt0, gt1, -0.02, 0.08, 0.04, 0.1, STEEL_BLACK)                       # the bottom track

    # the red and white lattice mast in the north yard, behind the small gate: four legs tapering, antennas at its top
    mc = (7.9, 15.2)
    NSEC, SEC, MB = 12, 1.7, 0.3
    half = lambda k: 0.8 - (0.8 - 0.22) * k / NSEC
    ring = lambda k: [(mc[0] + sx * half(k), mc[1] + sy * half(k)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    hd.prism(A.ccw([W(mc[0] - 1.1, mc[1] - 1.1), W(mc[0] + 1.1, mc[1] - 1.1), W(mc[0] + 1.1, mc[1] + 1.1), W(mc[0] - 1.1, mc[1] + 1.1)]), ZB, MB, CONC, CONC)
    for k in range(0, NSEC, 2 if low else 1):
        step = 2 if low else 1
        z0, z1 = MB + k * SEC, MB + (k + step) * SEC
        m = MAST_RED if (k // 2) % 2 == 0 else MAST_WHITE
        c0, c1 = ring(k), ring(k + step)
        for i in range(4):
            j = (i + 1) % 4
            stick(hd, W3(*c0[i], z0), W3(*c1[i], z1), 0.11 if low else 0.07, m)
            stick(hd, W3(*c1[i], z1), W3(*c1[j], z1), 0.07 if low else 0.035, m)
            if not low:
                stick(hd, W3(*c0[i], z0), W3(*c1[j], z1), 0.03, m)
                stick(hd, W3(*c0[j], z0), W3(*c1[i], z1), 0.03, m)
    zt = MB + NSEC * SEC
    if not low:
        stick(hd, W3(*mc, zt), W3(*mc, zt + 1.8), 0.03, MAST_WHITE)
        for i, a in enumerate((60, 180, 300)):
            p = (mc[0] + 0.5 * math.cos(math.radians(a)), mc[1] + 0.5 * math.sin(math.radians(a)))
            hd.prism(A.ccw([W(p[0] - 0.13, p[1] - 0.06), W(p[0] + 0.13, p[1] - 0.06), W(p[0] + 0.13, p[1] + 0.06), W(p[0] - 0.13, p[1] + 0.06)]),
                     zt - 2.2, zt - 0.9, MAST_WHITE, MAST_WHITE, bottom=True)
    hb.done()
    hr.done()
    hd.done()

    # -------------------------------------------------------------------------------------------- the single-storey house
    # (Kobina, 10 Oct 2026) it faces north and runs east to west across the land, about 5 ft clear of the west, east and
    # south walls, and ends just short of the storey building
    lb = A.Builder("ground-midklong-walls")
    LE0, LE1, LS0, LS1 = 1.5, 19.5, -13.5, -1.0
    EH, PITCH = 3.0, 0.19
    sm = (LS0 + LS1) / 2
    RISE = PITCH * (LS1 - LS0) / 2
    lN, lS_, lWg, lEg = Face((LE1, LS1), (LE0, LS1)), Face((LE0, LS0), (LE1, LS0)), Face((LE0, LS1), (LE0, LS0)), Face((LE1, LS0), (LE1, LS1))
    # the front, on the north: the double door in the middle, windows either side
    facade(lb, lN, ZB, EH, WHITE, [(1.4, 3.2, 1.0, 2.2, "winW"), (5.0, 6.8, 1.0, 2.2, "winW"), (8.3, 9.7, 0.2, 2.3, "door"),
                                   (11.2, 13.0, 1.0, 2.2, "winW"), (14.8, 16.6, 1.0, 2.2, "winW")])
    facade(lb, lS_, ZB, EH, WHITE, [(1.8, 3.0, 1.0, 2.2, "winW"), (5.6, 6.2, 1.7, 2.2, "void"), (8.5, 9.4, 0.2, 2.2, "door"),
                                    (11.4, 12.0, 1.7, 2.2, "void"), (14.6, 15.8, 1.0, 2.2, "winW")])
    for g in (lWg, lEg):
        facade(lb, g, ZB, EH, WHITE, [(2.4, 3.8, 1.0, 2.2, "winW"), (8.7, 10.1, 1.0, 2.2, "winW")])
        lb.face([g.pt(0, 0, EH), g.pt(g.L, 0, EH), g.pt(g.L / 2, 0, EH + RISE)], WHITE)                     # the gable
        if not low:                                                                                         # its vent block
            lb.quad(g.pt(g.L / 2 - 0.3, 0.01, EH + 0.2), g.pt(g.L / 2 + 0.3, 0.01, EH + 0.2), g.pt(g.L / 2 + 0.3, 0.01, EH + 0.65), g.pt(g.L / 2 - 0.3, 0.01, EH + 0.65), DARK)
            for k in range(5):
                x = g.L / 2 - 0.3 + 0.6 * (k + 0.5) / 5
                lb.quad(g.pt(x - 0.02, 0.02, EH + 0.2), g.pt(x + 0.02, 0.02, EH + 0.2), g.pt(x + 0.02, 0.02, EH + 0.65), g.pt(x - 0.02, 0.02, EH + 0.65), WHITE)
            lb.quad(g.pt(g.L / 2 - 0.3, 0.02, EH + 0.41), g.pt(g.L / 2 + 0.3, 0.02, EH + 0.41), g.pt(g.L / 2 + 0.3, 0.02, EH + 0.45), g.pt(g.L / 2 - 0.3, 0.02, EH + 0.45), WHITE)
    lb.prism(A.ccw([W(LE0 - 0.1, LS0 - 0.1), W(LE1 + 0.1, LS0 - 0.1), W(LE1 + 0.1, LS1 + 0.75), W(LE0 - 0.1, LS1 + 0.75)]), ZB, 0.2, CONC, CONC)
    # the roof: two slopes of grey sheet from a ridge along the house, white fascia boards on eaves and gables
    OV, GO = 0.6, 0.5
    ze = EH - OV * PITCH
    zr = EH + RISE
    for sgn in (-1, 1):
        se = sm + sgn * ((LS1 - LS0) / 2 + OV)
        a, b, c, d = W3(LE0 - GO, se, ze), W3(LE1 + GO, se, ze), W3(LE1 + GO, sm, zr), W3(LE0 - GO, sm, zr)
        lb.quad(a, b, c, d, ROOF_GREY)
        lb.quad(*( (x, y, z - 0.05) for (x, y, z) in (d, c, b, a) ), FASCIA_W)                             # the soffit
        lb.quad(W3(LE0 - GO, se, ze - 0.2), W3(LE1 + GO, se, ze - 0.2), b, a, FASCIA_W)                    # the eaves board
        for eg in (LE0 - GO, LE1 + GO):                                                                    # the barge boards
            lb.quad(W3(eg, se, ze - 0.2), W3(eg, sm, zr - 0.2), W3(eg, sm, zr), W3(eg, se, ze), FASCIA_W)
    lb.done()

    # -------------------------------------------------------------------------------------------- the third building
    tb = A.Builder("ground-midkthird-walls")
    TE0, TE1, TS0, TS1 = 15.6, 20.4, 4.5, 16.5
    HF, HBk = 2.75, 2.3
    tW, tE, tS, tN = Face((TE0, TS1), (TE0, TS0)), Face((TE1, TS0), (TE1, TS1)), Face((TE0, TS0), (TE1, TS0)), Face((TE1, TS1), (TE0, TS1))
    facade(tb, tW, ZB, HF, CREAM, [(0.9, 1.8, 0.15, 2.15, "door"), (2.4, 3.5, 1.0, 2.05, "winW"), (4.9, 5.8, 0.15, 2.15, "door"),
                                   (6.4, 7.5, 1.0, 2.05, "winW"), (8.9, 9.8, 0.15, 2.15, "door"), (10.4, 11.5, 1.0, 2.05, "winW")])
    facade(tb, tE, ZB, HBk, CREAM)
    for g in (tS, tN):                                           # the ends, their tops sloping with the roof
        za, zb = (HF, HBk) if g is tS else (HBk, HF)
        tb.face([g.pt(0, 0, ZB), g.pt(g.L, 0, ZB), g.pt(g.L, 0, zb), g.pt(0, 0, za)], CREAM)
    tb.prism(A.ccw([W(TE0 - 0.8, TS0 - 0.1), W(TE1 + 0.1, TS0 - 0.1), W(TE1 + 0.1, TS1 + 0.1), W(TE0 - 0.8, TS1 + 0.1)]), ZB, 0.15, CONC, CONC)
    slp = (HF - HBk) / (TE1 - TE0)
    r0, r1 = W3(TE0 - 0.6, TS0 - 0.3, HF + 0.6 * slp + 0.05), W3(TE1 + 0.15, TS0 - 0.3, HBk - 0.15 * slp + 0.05)
    r2, r3 = W3(TE1 + 0.15, TS1 + 0.3, HBk - 0.15 * slp + 0.05), W3(TE0 - 0.6, TS1 + 0.3, HF + 0.6 * slp + 0.05)
    tb.quad(r0, r1, r2, r3, ROOF_RUST)
    tb.quad(*( (x, y, z - 0.05) for (x, y, z) in (r3, r2, r1, r0) ), FASCIA_B)
    tb.quad((r0[0], r0[1], r0[2] - 0.2), (r3[0], r3[1], r3[2] - 0.2), r3, r0, FASCIA_B)
    tb.done()

    # the white water tank on its stand, by the house's south-east corner (the satellite)
    tk = A.Builder("ground-midktank")
    tx, ty = W(12.3, 1.2)
    for dx, dy in ((-0.6, -0.6), (0.6, -0.6), (0.6, 0.6), (-0.6, 0.6)):
        tk.box(tx + dx - 0.12, ty + dy - 0.12, ZB, tx + dx + 0.12, ty + dy + 0.12, 1.3, CONC)
    tk.box(tx - 0.95, ty - 0.95, 1.3, tx + 0.95, ty + 0.95, 1.45, CONC, skip_bottom=False)
    tk.lathe(tx, ty, [(0.8, 1.45, TANK), (0.83, 1.9, TANK), (0.8, 2.35, TANK), (0.83, 2.8, TANK), (0.78, 3.1, TANK), (0.45, 3.4, TANK), (0.2, 3.45, TANK),
                      (0.2, 3.55, STEEL_BLACK), (0.0, 3.56, STEEL_BLACK)], seg=8 if low else 16)
    tk.done()

    # -------------------------------------------------------------------------------------------- the walls
    wl = A.Builder("drape_kwall")
    NWC, NEC, SEC_, SWC = (0.0, 19.0), (21.0, 20.0), (21.0, -15.0), (0.0, -15.0)

    def tiles(face, tc, z0, z1, palette, d, w=0.36):
        """Strip tiles on a pier's outer face: thin stacked courses, each strip its own length, tone and relief."""
        if low:
            return
        row = 0.045
        k = max(2, round(w / 0.3))
        for r in range(int((z1 - z0) / row)):
            z = z0 + r * row
            cuts_ = [0.0] + [(i + rnd.uniform(-0.3, 0.3)) / k for i in range(1, k)] + [1.0]
            for a, b in zip(cuts_, cuts_[1:]):
                m = rnd.choice(palette)
                on(face, tc - w / 2 + a * w + 0.002, z + 0.002, (b - a) * w - 0.004, row - 0.004, T_TILES[id(m)], d,
                   depth=rnd.uniform(0.008, 0.028), terrain=True)

    def pier(face, tc, h, palette, w=0.36, tile_h=None, top=None):
        """A pier standing a little proud of the wall: strip tiles up its outer face to `tile_h`, plain above."""
        if not palette:
            wl.obox(face.fr, tc - w / 2, tc + w / 2, -0.26, 0.05, -0.6, h, top or WALL)
            return
        th = h if tile_h is None else tile_h
        wl.obox(face.fr, tc - w / 2, tc + w / 2, -0.26, 0.05, -0.6, th, palette[len(palette) // 2] if low else GROUT)
        if th < h:
            wl.obox(face.fr, tc - w / 2, tc + w / 2, -0.26, 0.05, th, h, top or WALL)
        tiles(face, tc, 0.0, th, palette, 0.05, w)

    def panel(face, t0, t1, h, mat, top_from=None, top_mat=None, joints=None, top_joints=None, primer=False):
        """A stretch of wall in `mat`; from `top_from` up in `top_mat` (where the wall was raised). `joints`,
        `top_joints`: the mortar of bare blockwork drawn on that part. `primer`: a ragged strip of pink primer under
        the raised top."""
        split = h if top_from is None else top_from
        wl.obox(face.fr, t0, t1, -0.2, 0.0, -0.6, split, mat)
        if split < h:
            wl.obox(face.fr, t0, t1, -0.2, 0.0, split, h, top_mat)
        if low:
            return
        for (za, zb, mm) in ((0.0, split, joints), (split, h, top_joints)):
            if mm is None or zb - za < 0.1:
                continue
            zc, k = za, 0
            while zc < zb - 0.04:
                if zc > 0.02:
                    wl.quad(face.pt(t0, 0.004, zc - 0.008), face.pt(t1, 0.004, zc - 0.008), face.pt(t1, 0.004, zc + 0.008), face.pt(t0, 0.004, zc + 0.008), mm)
                t = t0 + (0.225 if k % 2 else 0.45)
                while t < t1 - 0.05:
                    wl.quad(face.pt(t - 0.008, 0.004, zc), face.pt(t + 0.008, 0.004, zc), face.pt(t + 0.008, 0.004, min(zb, zc + 0.23)), face.pt(t - 0.008, 0.004, min(zb, zc + 0.23)), mm)
                    t += 0.45
                zc += 0.23
                k += 1
        if primer and split < h:
            t = t0 + rnd.uniform(0.2, 0.5)
            while t < t1 - 0.5:
                tb_ = min(t1 - 0.2, t + rnd.uniform(0.5, 1.6))
                if rnd.random() < 0.8:
                    n = max(3, int((tb_ - t) / 0.11))
                    dep, deps = 0.06, []
                    for _ in range(n + 1):
                        dep = min(0.24, max(0.03, dep + rnd.uniform(-0.05, 0.05)))
                        deps.append(dep)
                    deps[0] = deps[-1] = 0.01
                    for i in range(n):
                        ta, tc_ = t + (tb_ - t) * i / n, t + (tb_ - t) * (i + 1) / n
                        wl.quad(face.pt(ta, 0.005, split - deps[i]), face.pt(tc_, 0.005, split - deps[i + 1]), face.pt(tc_, 0.005, split), face.pt(ta, 0.005, split), PRIMER)
                t = tb_ + rnd.uniform(0.0, 0.5)

    # Cash Link, south of the gate: pale old plaster, the raised top in grey render with pink primer showing under it
    # (bare block courses on the last panel), slim piers clad in brown strip tiles
    wS = Face((0.0, -0.5), (0.0, -15.0))
    H_S, BAND = 2.7, 1.9
    cuts = [0.0, 4.7, 9.5, wS.L]
    for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
        if i < 2:
            panel(wS, a, b, H_S, WALL_OLD, top_from=BAND, top_mat=WALL, primer=True)
        else:
            panel(wS, a, b, H_S, WALL_OLD, top_from=2.24, top_mat=BLOCK, top_joints=MORTAR)
    for tc in cuts[1:-1] + [wS.L - 0.18]:
        pier(wS, tc, H_S, STRIP, tile_h=1.95)
    # the gate pier: broad, the same strip tiles up its face, plain render above; it stands in front of the corner column
    wG = Face((0.0, 0.4), (0.0, -0.5))
    TG = 2.25
    wl.obox(wG.fr, 0.0, wG.L, 0.0, 0.1, -0.6, TG, STRIP[0] if low else GROUT)
    wl.obox(wG.fr, 0.0, wG.L, 0.0, 0.1, TG, H_S, WALL)
    wl.obox(wG.fr, 0.4, wG.L, -0.3, 0.0, -0.6, H_S, WALL)
    tiles(wG, wG.L / 2, 0.0, TG, STRIP, 0.1, w=wG.L)
    # Cash Link, north of the house: cream render and one panel of bare buff blockwork between the same tiled piers,
    # whitewashed block courses added on top, a coil of razor wire along them
    wN = Face(NWC, (0.0, 10.0))
    H_N, TOPN = 2.55, 1.86
    for (a, b, bare) in ((0.0, 2.3, False), (2.3, 5.0, True), (5.0, wN.L, False)):
        panel(wN, a, b, H_N, BLOCK if bare else WALL_CREAM, top_from=TOPN, top_mat=BLOCK_W, joints=MORTAR if bare else None, top_joints=MORTAR_G)
    for tc in (0.18, 2.3, 5.0, wN.L - 0.18):
        pier(wN, tc, H_N, STRIP, tile_h=TOPN, top=BLOCK_W)
    if not low:
        for k in range(int(4.9 / 0.17)):
            x, y, _ = wN.pt(0.1 + k * 0.17, -0.1, 0.0)
            PLACE_T.append((T_RAZOR, (x, y, H_N - 0.02), wN.heading, (1.0, 1.0, 1.0)))
    # Precious Street: the same two renders, and the small gate (a person and a half wide) between piers clad in
    # grey-brown strip tiles
    wP = Face(NEC, NWC)
    H_P, BANDP = 2.4, 1.65
    te = lambda e: wP.L * (21.0 - e) / 21.0
    g0, g1 = te(9.65), te(8.35)
    stops = [0.0, (g0 - 0.28) / 3, 2 * (g0 - 0.28) / 3, g0 - 0.28, None, g1 + 0.28, (g1 + 0.28 + wP.L) / 2, wP.L]
    for a, b in zip(stops, stops[1:]):
        if a is None or b is None:
            continue
        panel(wP, a, b, H_P, WALL_OLD, top_from=BANDP, top_mat=WALL)
    for tc in (0.2, stops[1], stops[2], stops[6], wP.L - 0.2):
        pier(wP, tc, H_P, None, w=0.4)
    for tc in (g0 - 0.28, g1 + 0.28):
        pier(wP, tc, H_P + 0.15, SLATE, w=0.56, tile_h=1.9)
    gate(wl, wP, g0, g1, 2.45, 1, d=-0.1, terrain=True)
    # the two walls shared with the neighbours: plain render
    for (p0, p1, h) in ((SEC_, NEC, 2.2), (SWC, SEC_, 2.4)):
        fw_ = Face(p0, p1)
        n = max(1, round(fw_.L / 5.0))
        for k in range(n):
            panel(fw_, k * fw_.L / n, (k + 1) * fw_.L / n, h, WALL)
            pier(fw_, k * fw_.L / n, h, None, w=0.4)
        pier(fw_, fw_.L, h, None, w=0.4)
    wl.done()

    # the yard, and the concrete apron outside the main gate
    yd = A.Builder("drape_kyard")
    fine(yd, A.ccw([W(0.1, -14.9), W(20.9, -14.9), W(20.9, 19.9), W(0.1, 18.9)]), 0.04, EARTH)
    fine(yd, A.ccw([W(-2.4, 0.4), W(0.0, 0.4), W(0.0, SPLIT), W(-2.4, SPLIT)]), 0.05, CONC, maxe=3.0)
    yd.done()

    # -------------------------------------------------------------------------------------------- the plants
    PALMS = [((1.6, 17.3), 1.15, 0.4), ((5.0, 16.4), 1.2, 2.3), ((14.5, 18.0), 1.05, 4.1), ((11.6, 13.4), 0.85, 5.2), ((18.4, 18.4), 0.8, 1.2)]
    MANGOES = [((6.4, 17.7), 0.5), ((12.9, 8.4), 0.7)]
    SLIM = [((0.7, -4.6), 1.0)]
    SHRUBS = [((1.6, 19.9), 0.9), ((3.0, 20.1), 1.2), ((5.6, 20.3), 1.1), ((7.2, 20.4), 1.0), ((11.0, 20.6), 1.3), ((12.6, 20.7), 0.9), ((14.5, 20.8), 1.1),
              ((17.0, 20.9), 0.8), ((-0.7, 11.4), 0.7), ((-0.8, 14.8), 0.6)]
    TUFTS = [((-0.5, -1.4), 1.0), ((-0.6, -3.2), 1.3), ((-0.4, -6.4), 0.9), ((-0.7, -8.2), 1.2), ((-0.5, -12.4), 1.0), ((-0.6, -13.8), 0.8), ((-0.5, 12.6), 1.0),
              ((-0.6, 16.9), 1.1), ((5.4, 20.2), 1.0), ((19.2, 20.7), 0.9), ((-1.6, 8.6), 0.6), ((9.9, 20.5), 0.9)]
    # (the low model had lathed palms and trees of its own here: the plants are the game's own vegetation on every
    # preset since 12 Oct 2026, Kobina; the low model carries none)
    if False:
        for i, ((e, s), sc, rot) in enumerate(PALMS):
            b = A.Builder(f"ground-midklp{i}")
            x, y = W(e, s)
            H = 9.0 * sc
            b.lathe(x, y, [(0.2, -0.5, PALM_BARK), (0.14, H, PALM_BARK)], seg=4)
            for k in range(6):
                a = rot + 2 * math.pi * k / 6
                c, s_ = math.cos(a), math.sin(a)
                b.face([(x, y, H + 0.4), (x + c * 3.2 - s_ * 0.9, y + s_ * 3.2 + c * 0.9, H - 0.7), (x + c * 3.2 + s_ * 0.9, y + s_ * 3.2 - c * 0.9, H - 0.7)], FROND)
            b.done()
        for i, ((e, s), sc) in enumerate(MANGOES + SLIM):
            b = A.Builder(f"ground-midklt{i}")
            x, y = W(e, s)
            slim = i >= len(MANGOES)
            b.lathe(x, y, [(0.25 * sc, -0.5, TRUNK), (0.18 * sc, 2.6 * sc, TRUNK)], seg=4)
            r = (1.1 if slim else 4.2) * sc
            z0 = (3.2 if slim else 2.2) * sc
            b.lathe(x, y, [(0.0, z0, LEAF), (r, z0 + r * 0.5, LEAF), (r * 0.85, z0 + r * 1.2, LEAF2), (0.0, z0 + r * 1.7, LEAF2)], seg=6)
            b.done()
    else:
        # a coconut palm: a ringed trunk leaning a little, a crown of drooping fronds with leaflets, a cluster of nuts
        H = 9.0
        lean = lambda z: 0.9 * (max(0.0, z) / H) ** 1.6
        prof = []
        for i in range(13):
            z = -0.5 + (H + 0.5) * i / 12
            prof.append((0.25 - 0.1 * i / 12 + (0.025 if i % 2 == 0 else 0.0), z))
        T_PALM_TRUNK = A.template_mesh("k_palm_trunk", lathe_tris(prof, 7, lean=lean), PALM_BARK)
        fr_ = []
        top = (0.9, 0.0, H)
        for k in range(18):
            az = math.radians(k * 137.5)
            el = math.radians(74 - k * 6.4)
            L = 3.5 + 0.5 * math.sin(k * 1.7)
            pts, x, z = [], 0.0, 0.0
            for j in range(8):
                pts.append((x, z))
                x += math.cos(el) * L / 7
                z += math.sin(el) * L / 7
                el -= math.radians(10 + k * 0.5)
            ca, sa = math.cos(az), math.sin(az)
            for j in range(7):
                (ra, za), (rb, zb) = pts[j], pts[j + 1]
                wa = 0.55 * math.sin(math.pi * (j + 0.2) / 7.4) + 0.05
                wb = 0.55 * math.sin(math.pi * (j + 1.2) / 7.4) + 0.05
                c0 = (top[0] + ca * ra, sa * ra, top[2] + za)
                c1 = (top[0] + ca * rb, sa * rb, top[2] + zb)
                for side in (-1, 1):
                    q0 = (c0[0] - sa * side * wa, c0[1] + ca * side * wa, c0[2] - 0.5 * wa)
                    q1 = (c1[0] - sa * side * wb, c1[1] + ca * side * wb, c1[2] - 0.5 * wb)
                    fr_ += [[c0, c1, q1], [c0, q1, q0]]
        T_PALM_CROWN = A.template_mesh("k_palm_crown", fr_, FROND)
        nuts = []
        for k in range(6):
            a = 2 * math.pi * k / 6
            nuts += blob_tris(top[0] + 0.28 * math.cos(a), 0.28 * math.sin(a), H - 0.35, 0.15, 0.17, seg=5, rings=3, jit=0.0, rnd=rnd)
        T_PALM_NUTS = A.template_mesh("k_palm_nuts", nuts, NUT)
        for (e, s), sc, rot in PALMS:
            x, y = W(e, s)
            for m in (T_PALM_TRUNK, T_PALM_CROWN, T_PALM_NUTS):
                PLACE_T.append((m, (x, y, 0.0), rot, (sc, sc, sc)))
        # a mango: a short trunk forking into boughs, a broad lumpy crown in two greens
        trunk = lathe_tris([(0.34, -0.5), (0.27, 1.2), (0.24, 2.4)], 7)
        can1, can2 = [], []
        for (bx, by, bz) in ((1.6, 0.4, 4.2), (-1.3, 1.0, 4.4), (0.2, -1.6, 4.0)):
            a, b = Vector((0, 0, 2.3)), Vector((bx, by, bz))
            d = (b - a).normalized()
            px = d.cross(Vector((0, 0, 1))).normalized() * 0.09
            py = d.cross(px).normalized() * 0.09
            ca_, cb_ = [a + px + py, a - px + py, a - px - py, a + px - py], [b + px + py, b - px + py, b - px - py, b + px - py]
            for i in range(4):
                j = (i + 1) % 4
                trunk += [[tuple(ca_[i]), tuple(ca_[j]), tuple(cb_[j])], [tuple(ca_[i]), tuple(cb_[j]), tuple(cb_[i])]]
        T_MANGO_TRUNK = A.template_mesh("k_mango_trunk", trunk, TRUNK)
        for i, (bx, by, bz, r) in enumerate(((1.8, 0.5, 4.8, 2.3), (-1.6, 1.2, 5.0, 2.2), (0.3, -1.9, 4.6, 2.2), (0.0, 0.2, 6.2, 2.4), (-0.4, -0.3, 4.3, 2.0),
                                              (2.3, -1.4, 5.4, 1.6), (-2.1, -1.2, 5.3, 1.5))):
            (can1 if i % 2 == 0 else can2).extend(blob_tris(bx, by, bz, r, r * 0.72, seg=9, rings=6, jit=0.2, rnd=rnd))
        T_MANGO_C1 = A.template_mesh("k_mango_crown1", can1, LEAF)
        T_MANGO_C2 = A.template_mesh("k_mango_crown2", can2, LEAF2)
        for (e, s), sc in MANGOES:
            x, y = W(e, s)
            rot = rnd.uniform(0, 6.28)
            for m in (T_MANGO_TRUNK, T_MANGO_C1, T_MANGO_C2):
                PLACE_T.append((m, (x, y, 0.0), rot, (sc, sc, sc)))
        # the young tree between the wall and the single-storey house: a thin stem, clumps of big leaves up it
        T_SLIM_TRUNK = A.template_mesh("k_slim_trunk", lathe_tris([(0.09, -0.4), (0.06, 4.0), (0.03, 7.2)], 6), TRUNK)
        cl = []
        for (bx, by, bz, r) in ((0.3, 0.1, 3.4, 0.8), (-0.4, 0.3, 4.4, 0.9), (0.2, -0.4, 5.3, 0.85), (-0.1, 0.2, 6.3, 0.8), (0.1, 0.0, 7.1, 0.55)):
            cl += blob_tris(bx, by, bz, r, r * 0.8, seg=7, rings=4, jit=0.25, rnd=rnd)
        T_SLIM_CROWN = A.template_mesh("k_slim_crown", cl, LEAF2)
        for (e, s), sc in SLIM:
            x, y = W(e, s)
            for m in (T_SLIM_TRUNK, T_SLIM_CROWN):
                PLACE_T.append((m, (x, y, 0.0), 0.7, (sc, sc, sc)))
        # shrubs on the verge, and tufts of weeds at the foot of the wall
        sh1, sh2 = [], []
        for i, (bx, by, bz, r) in enumerate(((0.0, 0.0, 0.55, 0.6), (0.45, 0.2, 0.45, 0.45), (-0.4, 0.25, 0.4, 0.42), (0.1, -0.4, 0.5, 0.4), (0.05, 0.05, 0.95, 0.4))):
            (sh1 if i % 2 == 0 else sh2).extend(blob_tris(bx, by, bz, r, r * 0.85, seg=7, rings=4, jit=0.25, rnd=rnd))
        T_SHRUB1 = A.template_mesh("k_shrub1", sh1, LEAF)
        T_SHRUB2 = A.template_mesh("k_shrub2", sh2, LEAF2)
        tf = []
        for k in range(9):
            a = 2 * math.pi * k / 9 + rnd.uniform(-0.3, 0.3)
            ln, h_ = rnd.uniform(0.15, 0.4), rnd.uniform(0.3, 0.65)
            c, s_ = math.cos(a), math.sin(a)
            base0, base1 = (-s_ * 0.04, c * 0.04, 0.0), (s_ * 0.04, -c * 0.04, 0.0)
            mid0, mid1 = (c * ln * 0.5 - s_ * 0.03, s_ * ln * 0.5 + c * 0.03, h_ * 0.7), (c * ln * 0.5 + s_ * 0.03, s_ * ln * 0.5 - c * 0.03, h_ * 0.7)
            tip = (c * ln, s_ * ln, h_)
            tf += [[base0, base1, mid1], [base0, mid1, mid0], [mid0, mid1, tip]]
        T_TUFT = A.template_mesh("k_tuft", tf, WEED)
        for (e, s), sc in SHRUBS:
            x, y = W(e, s)
            rot = rnd.uniform(0, 6.28)
            PLACE_T.append((T_SHRUB1, (x, y, 0.0), rot, (sc, sc, sc)))
            PLACE_T.append((T_SHRUB2, (x, y, 0.0), rot, (sc, sc, sc)))
        for (e, s), sc in TUFTS:
            x, y = W(e, s)
            PLACE_T.append((T_TUFT, (x, y, 0.0), rnd.uniform(0, 6.28), (sc, sc, sc)))

    if low:
        A.export("koomsons-low")
    else:
        # the palms, the mangoes, the young tree and the verge's shrubs are the game's own vegetation now (Kobina, 12 Oct
        # 2026): their places go to the pipeline. The weeds at the foot of the wall stay in the model
        PLACE_T, plants = A.take_plants(PLACE_T, {T_PALM_TRUNK.name: ("palm", 0.8), T_MANGO_TRUNK.name: ("small", 1.14), T_SLIM_TRUNK.name: ("street", 0.55),
                                                  T_SHRUB1.name: ("shrub", 0.16)},
                                        (T_PALM_CROWN.name, T_PALM_NUTS.name, T_MANGO_C1.name, T_MANGO_C2.name, T_SLIM_CROWN.name, T_SHRUB2.name))
        A.write_plants("koomsons", A.site("koomsons"), plants)
        print(len(PLACE), "instances with the house,", len(PLACE_T), "on the terrain")
        A.instances("perch_k", PLACE)
        A.instances("perchT_k", PLACE_T)
        A.export("koomsons", gpu_instances=True)


build(low=False)
build(low=True)
