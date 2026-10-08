"""World Trade Centre Accra, Independence Avenue (tower and annex).

Reference (looked at only; docs/hero/landmarks/notes.md): Wikimedia Commons "World Trade Center, Accra.jpg" and "World
Trade Center, Accra 2.jpg" (Fquasie, CC BY-SA 4.0). The tower: a slab of alternating white spandrel bands and teal glass
ribbons, a full-height teal glass cylinder at its north corner, a white crown and a mast, on a red-brown brick podium
with round-arched teal windows. The annex: cream panelled wings with horizontal teal windows and a recessed top floor
behind a railing, and in the middle of each end a projecting bay under a pediment with a three-storey arched window
and a colonnade at its foot. Outlines from OSM (blender/sites/world-trade-centre.json): way/155291670 with parts
775642523-526 (tower, podium, lobbies), way/155291658 with parts 775642527-531 (annex). Signage left out.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("world-trade-centre")

WHITE = A.op("precast", "#e9e8e2", rough=0.55, wear=0.25)
CREAM = A.op("acp", "#e4e0d4", rough=0.5, metal=0.15, wear=0.3)
BRICK = A.op("brick", "#8c4a3b", rough=0.8, wear=0.35)
ROOF = A.op("concrete", "#bdbab3", rough=0.9, wear=0.5)
STEEL = A.op("metal", "#a7adb1", rough=0.4, metal=0.85)
MAST = A.op("metal", "#c8ccce", rough=0.45, metal=0.8)
TEAL = A.gl("#3a8f8c", 0.45)
TEAL_ROOMS = A.gl("#3a8f8c", 0.42, rooms=True)
GLASS_DARK = A.gl("#25363b", 0.4)

# the site's grid: u along bearing 41 (north-east), v along bearing 131 (south-east)
sl = A.outline(S, "p775642523")
ux, uy = sl[2][0] - sl[1][0], sl[2][1] - sl[1][1]
L = math.hypot(ux, uy)
ux, uy = ux / L, uy / L
vx, vy = uy, -ux
UV = lambda p: (p[0] * ux + p[1] * uy, p[0] * vx + p[1] * vy)
XY = lambda u, v: (ux * u + vx * v, uy * u + vy * v)
FR = ((0.0, 0.0), (ux, uy), (vx, vy))          # obox frame: s = u, d = v


def bounds(fid):
    q = [UV(p) for p in A.outline(S, fid)]
    return min(p[0] for p in q), max(p[0] for p in q), min(p[1] for p in q), max(p[1] for p in q)


def arch_window(b, a, c, s_mid, w, z0, z1, mat, frame_mat=None, out=0.06):
    """A round-arched window on the wall a->c (outward normal to the right): rectangle to z1 - w/2, semicircle above."""
    fr, l = A.frame_of(a, c)
    (ox, oy), (tx, ty), (nx, ny) = fr
    P = lambda s, z: (ox + tx * s + nx * out, oy + ty * s + ny * out, z)
    r = w / 2
    zs = z1 - r
    pts = [P(s_mid - r, z0), P(s_mid + r, z0), P(s_mid + r, zs)]
    for k in range(1, 12):
        t = math.pi * k / 12
        pts.append(P(s_mid + r * math.cos(t), zs + r * math.sin(t)))
    pts.append(P(s_mid - r, zs))
    flip = (tx * ny - ty * nx) > 0
    b.face(pts[::-1] if flip else pts, mat)
    if frame_mat is not None:
        for k in (-1, 0, 1):
            s = s_mid + k * r / 2
            b.obox(fr, s - 0.07, s + 0.07, 0, out + 0.12, z0, zs + (math.sqrt(max(r * r - (s - s_mid) ** 2, 0)) if k else r), frame_mat)
        for z in (z0 + (zs - z0) / 3, z0 + 2 * (zs - z0) / 3, zs):
            b.obox(fr, s_mid - r, s_mid + r, 0, out + 0.12, z - 0.07, z + 0.07, frame_mat)


# ---------------------------------------------------------------- the tower
u0, u1, v0, v1 = bounds("p775642523")
PODIUM = 7.6
FLOORS, FH = 15, 3.2
TOP = PODIUM + FLOORS * FH
tw = A.Builder("tower")
rect = [XY(u0, v0), XY(u1, v0), XY(u1, v1), XY(u0, v1)]
rect = A.ccw(rect)
for i in range(4):
    a, c = rect[i], rect[(i + 1) % 4]
    fr, l = A.frame_of(a, c)
    for k in range(FLOORS):
        z = PODIUM + k * FH
        tw.obox(fr, -0.15, l + 0.15, -0.05, 0.18, z, z + 1.5, WHITE, skip_bottom=False)
        tw.quad((a[0], a[1], z + 1.5), (c[0], c[1], z + 1.5), (c[0], c[1], z + FH), (a[0], a[1], z + FH), TEAL_ROOMS)
        n = max(1, round(l / 1.6))
        for m in range(1, n):
            s = l * m / n
            tw.obox(fr, s - 0.04, s + 0.04, 0, 0.08, z + 1.5, z + FH, STEEL)
    # crown: a deep white band, a lighter recessed strip, the parapet
    tw.obox(fr, -0.3, l + 0.3, -0.05, 0.3, TOP, TOP + 2.6, WHITE, skip_bottom=False)
    tw.obox(fr, -0.3, l + 0.3, -0.05, 0.12, TOP + 2.6, TOP + 3.4, CREAM)
    tw.obox(fr, -0.3, l + 0.3, -0.05, 0.3, TOP + 3.4, TOP + 4.6, WHITE)
tw.polygon(rect, TOP + 4.0, ROOF)
# plant room and mast
tw.obox(FR, u0 + 12, u0 + 24, v0 + 8, v1 - 8, TOP + 4.0, TOP + 7.0, WHITE)
mx, my = XY(u0 + 18, (v0 + v1) / 2)
tw.sweep([(mx, my, TOP + 7.0), (mx, my, TOP + 19.0)], [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)], MAST)
tw.sweep([(mx, my, TOP + 19.0), (mx, my, TOP + 24.0)], [(-0.15, -0.15), (0.15, -0.15), (0.15, 0.15), (-0.15, 0.15)], MAST)
tw.done()

# the glass cylinder at the north corner (the OSM bump on the north-east end)
cu, cv, cr = u1 + 1.0, v0 + 6.0, 3.1
cx, cy = XY(cu, cv)
cyl = A.Builder("stair_cylinder")
cyl.lathe(cx, cy, [(cr, PODIUM - 0.5, TEAL), (cr, TOP + 1.8, TEAL), (cr + 0.25, TOP + 1.8, WHITE), (cr + 0.25, TOP + 2.6, WHITE),
                   (0.0, TOP + 2.6, ROOF)], seg=28)
cyl.done()

# podium: red-brown brick, round-arched teal windows; the lobby blocks a storey higher
pod = A.Builder("podium")
po = A.ccw(A.outline(S, "w155291670"))
pod.prism(po, -0.5, PODIUM, BRICK, top_mat=ROOF)
for i in range(len(po)):
    a, c = po[i], po[(i + 1) % len(po)]
    fr, l = A.frame_of(a, c)
    pod.obox(fr, 0, l, -0.05, 0.25, PODIUM - 0.7, PODIUM, WHITE)
    n = int(l // 5.0)
    for k in range(n):
        arch_window(pod, a, c, (k + 0.5) * l / n, 2.0, 1.0, 6.2, TEAL)
for fid in ("p775642525", "p775642526"):
    r = A.ccw(A.outline(S, fid))
    pod.prism(r, PODIUM, 10.6, BRICK, top_mat=ROOF)
    for i in range(len(r)):
        a, c = r[i], r[(i + 1) % len(r)]
        fr, l = A.frame_of(a, c)
        pod.obox(fr, 0, l, -0.05, 0.25, 9.9, 10.6, WHITE)
pod.done()

# ---------------------------------------------------------------- the annex
an = A.Builder("annex")
WING = 18.2
body = A.ccw(A.outline(S, "w155291658"))
an.prism(body, -0.5, WING, CREAM)
for i in range(len(body)):
    a, c = body[i], body[(i + 1) % len(body)]
    fr, l = A.frame_of(a, c)
    for z in (4.6, 8.0, 11.4, 14.8):
        an.obox(fr, 0, l, -0.02, 0.04, z - 0.04, z + 0.04, WHITE)      # panel joints
    an.obox(fr, 0, l, -0.05, 0.3, 4.2, 4.6, WHITE, skip_bottom=False)  # ground-floor cornice
    an.obox(fr, 0, l, 0.0, 0.06, 0.4, 3.8, GLASS_DARK)                 # ground floor glazing
    if l > 12:
        n = max(1, round(l / 9.0))
        for k in range(n):
            s = (k + 0.5) * l / n
            for z in (5.4, 8.8, 12.2, 15.6):
                an.obox(fr, s - 2.6, s + 2.6, 0, 0.08, z, z + 1.3, TEAL)
    an.obox(fr, 0, l, -0.05, 0.25, WING - 0.4, WING, WHITE)
    an.obox(fr, 0, l, 0.0, 0.06, WING, WING + 1.1, STEEL)              # railing at the setback
# recessed top floor
top = A.offset_ring(body, -2.0)
an.prism(top, WING, WING + 3.2, CREAM, top_mat=ROOF)
for i in range(len(top)):
    a, c = top[i], top[(i + 1) % len(top)]
    fr, l = A.frame_of(a, c)
    if l > 6:
        an.obox(fr, 1.0, l - 1.0, 0, 0.06, WING + 0.6, WING + 2.6, TEAL)
an.polygon(body, WING, ROOF)

# the central bar under a gable, with a pediment and an arched window at each end
bu0, bu1, bv0, bv1 = bounds("p775642527")
RIDGE = WING + 7.0
# the bar's walls above the wings and its pitched roof (ridge along v)
mid = (bu0 + bu1) / 2
for v in (bv0, bv1):
    pa, pb, pc = XY(bu0, v), XY(bu1, v), XY(mid, v)
    tri = [(pa[0], pa[1], WING + 3.2), (pb[0], pb[1], WING + 3.2), (pc[0], pc[1], RIDGE)]
    an.face(tri if v == bv1 else tri[::-1], CREAM)
    an.face([(pa[0], pa[1], WING), (pb[0], pb[1], WING), (pb[0], pb[1], WING + 3.2), (pa[0], pa[1], WING + 3.2)][:: 1 if v == bv1 else -1], CREAM)
for ua, ub in ((bu0 - 0.6, mid), (bu1 + 0.6, mid)):
    a0, a1 = XY(ua, bv0 - 0.6), XY(ua, bv1 + 0.6)
    b0, b1 = XY(ub, bv0 - 0.6), XY(ub, bv1 + 0.6)
    za = WING + 3.2 - 0.35
    q = [(a0[0], a0[1], za), (a1[0], a1[1], za), (b1[0], b1[1], RIDGE + 0.3), (b0[0], b0[1], RIDGE + 0.3)]
    an.face(q if ua < mid else q[::-1], WHITE)
an.done()

# the projecting bays: arched window, slot windows beside them, colonnade and canopy at the foot
bays = A.Builder("annex_bays")
for v, sgn in ((bv0, -1), (bv1, 1)):
    # the bay face is the bar's end (part 775642527 takes in the outline's step forward)
    vf = v
    a, c = (XY(bu0, vf), XY(bu1, vf)) if sgn > 0 else (XY(bu1, vf), XY(bu0, vf))
    fr, l = A.frame_of(a, c)
    arch_window(bays, a, c, l / 2, 10.0, 6.0, 20.0, TEAL, frame_mat=WHITE, out=0.08)
    for s in (0.9, l - 0.9):
        bays.obox(fr, s - 0.45, s + 0.45, 0, 0.08, 5.0, WING - 0.6, TEAL)
    bays.obox(fr, -0.5, l + 0.5, 0, 3.0, 4.2, 4.7, WHITE, skip_bottom=False)
    for k in range(4):
        s = 1.5 + k * (l - 3.0) / 3
        p = fr[0][0] + fr[1][0] * s + fr[2][0] * 2.4, fr[0][1] + fr[1][1] * s + fr[2][1] * 2.4
        bays.lathe(p[0], p[1], [(0.32, 0.0, WHITE), (0.32, 4.2, WHITE), (0.0, 4.2, WHITE)], seg=12)
bays.done()
A.export("world-trade-centre")
