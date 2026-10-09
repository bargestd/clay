"""Number One Oxford Street (hotel and apartments), Osu, Accra.

References (looked at only; docs/hero/oxford-st/notes.md): Street View on Oxford Street at the entrance (5.56638,
-0.18105 h272, Aug 2024) and from Danquah Circle (5.56727,-0.18074 h230, Aug 2024); the satellite for the plan and the
roof (look only). About sixteen storeys of white balcony slabs over a glazed podium: every floor's slab edges stand out
by a different amount on each side, so the edges zig-zag up the corners; glass balustrades, dark glass set back behind
them, a set-back top floor under a grey louvred crown, solar panels and a telecom mast on the roof. Outline from OSM
(blender/sites/number-one-oxford.json): way/853036295, a 41.8 x 24.7 m rectangle, its short side on Oxford Street.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("number-one-oxford")

WHITE = A.op("render", "#f1f1ee", rough=0.6, wear=0.25)
SOFFIT = A.op("render", "#e3e3df", rough=0.7)
GREY = A.op("acp", "#8d9196", rough=0.45, metal=0.4)
LOUVRE = A.op("louvre", "#7d8186", rough=0.5, metal=0.5)
ROOF = A.op("concrete", "#bdbab3", rough=0.9, wear=0.5)
SOLAR = A.op("metal", "#1e2734", rough=0.25, metal=0.6)
MAST = A.op("metal", "#c9ccce", rough=0.45, metal=0.8)
GLASS = A.gl("#3a4a55", 0.5, rooms=True)
PODIUM_GLASS = A.gl("#b7c6c9", 0.35)
RAIL = A.gl("#a9bcc2", 0.25)

ring = A.ccw(A.outline(S, "w853036295"))
cx = sum(p[0] for p in ring) / 4
cy = sum(p[1] for p in ring) / 4
# frame: u along the long side (bearing 103), v across (bearing 13)
u_ = (math.sin(math.radians(103.1)), math.cos(math.radians(103.1)))
v_ = (math.sin(math.radians(13.1)), math.cos(math.radians(13.1)))
UL, VL = 41.8 / 2, 24.7 / 2
XY = lambda u, v: (cx + u_[0] * u + v_[0] * v, cy + u_[1] * u + v_[1] * v)


def rect(u0, u1, v0, v1):
    return A.ccw([XY(u0, v0), XY(u1, v0), XY(u1, v1), XY(u0, v1)])


b = A.Builder("number_one_oxford")
g = A.Builder("number_one_oxford_glass")

Z0, H_POD = -0.5, 9.0                     # the podium: a double-height glazed ground floor and a first floor
FLOORS, FH = 16, 3.4
CORE_IN = 2.2                              # the glass line stands back this far from the outline

# podium: frosted glass between white slabs, set back under the first balcony slab
pod = rect(-UL + 1.2, UL - 1.2, -VL + 1.2, VL - 1.2)
g.prism(pod, Z0, H_POD, PODIUM_GLASS)
for i in range(4):
    fr, l = A.frame_of(pod[i], pod[(i + 1) % 4])
    for k in range(int(l / 2.4) + 1):
        s = k * l / int(l / 2.4)
        b.obox(fr, s - 0.06, s + 0.06, 0.0, 0.08, Z0, H_POD, WHITE)
b.prism(rect(-UL + 0.6, UL - 0.6, -VL + 0.6, VL - 0.6), 4.6, 5.0, WHITE, WHITE, bottom=True)

# the tower: a glass box set back, white piers at its corners and mid-points, and on every floor a slab whose edge
# stands out by a different amount on each side (the zig-zag of the corners)
core = rect(-UL + CORE_IN, UL - CORE_IN, -VL + CORE_IN, VL - CORE_IN)
ztop = H_POD + FLOORS * FH
g.prism(core, H_POD, ztop, GLASS)
for i in range(4):
    fr, l = A.frame_of(core[i], core[(i + 1) % 4])
    for s in (0.0, l / 3, 2 * l / 3, l):
        b.obox(fr, max(0, s - 0.35), min(l, s + 0.35), 0.0, 0.25, H_POD, ztop, WHITE)
    for k in range(int(l / 1.6) + 1):
        s = k * l / int(l / 1.6)
        b.obox(fr, s - 0.04, s + 0.04, 0.0, 0.06, H_POD, ztop, GREY)
STAG = (0.0, 0.9, 1.8, 0.9)                # extra projection by floor, cycling; each side starts the cycle elsewhere
for f in range(FLOORS + 1):
    z = H_POD + f * FH
    ext = [0.3 + STAG[(f + k) % 4] for k in range(4)]        # u-, v-, u+, v+ sides
    slab = rect(-UL - ext[0] + 0.6, UL + ext[2] - 0.6, -VL - ext[1] + 0.6, VL + ext[3] - 0.6)
    b.prism(slab, z - 0.35, z, WHITE, WHITE, bottom=True)
    if f == FLOORS:
        continue
    # an upstand at the slab edge, then a glass balustrade
    for i in range(4):
        fr, l = A.frame_of(slab[i], slab[(i + 1) % 4])
        b.obox(fr, 0.0, l, -0.15, 0.0, z, z + 0.35, WHITE)
        g.obox(fr, 0.0, l, -0.12, -0.08, z + 0.35, z + 1.15, RAIL)
# the top floor set back, under a grey louvred crown; plant, solar panels, a telecom mast
top = rect(-UL + 5.0, UL - 5.0, -VL + 4.0, VL - 4.0)
g.prism(top, ztop, ztop + 3.6, GLASS)
b.prism(rect(-UL + 4.4, UL - 4.4, -VL + 3.4, VL - 3.4), ztop + 3.6, ztop + 4.0, WHITE, ROOF, bottom=True)
crown = rect(-UL + 4.4, UL - 4.4, -VL + 3.4, VL - 3.4)
for i in range(4):
    fr, l = A.frame_of(crown[i], crown[(i + 1) % 4])
    for k in range(int(l / 0.45)):
        s = (k + 0.5) * l / int(l / 0.45)
        b.obox(fr, s - 0.08, s + 0.08, -0.25, 0.0, ztop + 4.0, ztop + 7.0, LOUVRE)
    b.obox(fr, 0.0, l, -0.3, 0.0, ztop + 6.8, ztop + 7.2, GREY)
for k in range(4):
    for j in range(6):
        u = -UL + 7.5 + j * 2.2
        v = -VL + 5.0 + k * 2.4
        p0, p1, p2, p3 = XY(u, v), XY(u + 1.9, v), XY(u + 1.9, v + 1.7), XY(u, v + 1.7)
        b.face([(p0[0], p0[1], ztop + 4.3), (p1[0], p1[1], ztop + 4.3), (p2[0], p2[1], ztop + 4.7), (p3[0], p3[1], ztop + 4.7)], SOLAR)
mx, my = XY(UL - 7.5, VL - 6.0)
b.sweep([(mx, my, ztop + 4.0), (mx, my, ztop + 13.0)], [(-0.18, -0.18), (0.18, -0.18), (0.18, 0.18), (-0.18, 0.18)], MAST)
for z in (ztop + 10.0, ztop + 12.0):
    b.box(mx - 0.6, my - 0.12, z, mx + 0.6, my + 0.12, z + 1.4, MAST)
b.done()
g.done()
A.export("number-one-oxford")
