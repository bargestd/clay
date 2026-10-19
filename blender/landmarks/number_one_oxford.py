"""Number One Oxford Street (hotel and apartments), Osu, Accra.

Rebuilt on 18 and 19 Oct 2026 from Kobina's pictures (the hotel's own daytime view from the north-east corner, which he
numbered and arrowed storey by storey, and a night view from the north-west) and Street View, Aug 2024 (look only),
measured: from Danquah Circle (5.56727,-0.18074), Ring Road at the circle's south-east (5.56669,-0.18062), the gate on
Oxford Street (5.56637,-0.18106), 13th Lane / 6th Street (5.56673,-0.18206), 14 Oxford Street (5.56555,-0.18115), and
looking up each end from below (5.56628,-0.18104; 5.56650,-0.18174); slab heights from the angles at known distances
(docs/hero/oxford-st/notes.md). The plan is fitted to the silhouette in those panoramas; the OSM outline
(way/853036295, 41.8 x 24.7 m) is 2 to 4 m too large.

Twelve storeys of 3.42 m over a base 11.1 m high (main roof 52.1 m). Every storey above the first cantilevers, the
direction alternating: the odd storeys (and the glass box under them, and the roof frame) stand out east and west as
covered trays about 5 m deep; the even storeys stand out north and south as covered trays 7.5 m deep the length of the
long faces. Each storey is set back where the other kind stands out, behind a terrace on the tray below. Glass
balustrades and glazing between white walls. A grey-clad crown with solar panels stands on the roof, a lattice mast
at its south-east. Clear glass with a light green tint. At the base: on the east a glass box over the entrance (a
lounge), its front flush with the trays above; on
the west a glazed podium with a pool deck and five curtained cabanas. The LED strips that outline the slabs at night
are not modelled (Kobina).
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("number-one-oxford")

WHITE = A.op("render", "#f0f0ec", rough=0.55, wear=0.15)
SOFFIT = A.op("render", "#d2d3cf", rough=0.6, wear=0.1)    # undersides: the shade they sit in, baked
GREY = A.op("acp", "#8f9398", rough=0.45, metal=0.35)
LOUVRE = A.op("louvre", "#7b8085", rough=0.5, metal=0.45)
ROOF = A.op("concrete", "#c3c0b9", rough=0.9, wear=0.5)
DECK = A.op("tile", "#d8d2c6", rough=0.8, wear=0.3)
SOLAR = A.op("metal", "#1e2734", rough=0.25, metal=0.6)
MAST = A.op("metal", "#c9ccce", rough=0.45, metal=0.8)
MULLION = A.op("metal", "#33383d", rough=0.4, metal=0.6)
CLOTH = A.op("render", "#f4f1ea", rough=0.9, wear=0.05)
TANK = A.op("metal", "#cdb68f", rough=0.6, metal=0.3)
# Clear glass with a light green tint, as float glass has (Kobina, 19 Oct 2026: "make them transparent with a tiny
# green tint like all transparent glass"). The frameless balustrades and the glass box over the entrance are drawn
# see-through (A.clear: the scene behind them shows), and so are the windows: behind each, sheer white curtains drawn
# to the sides (most windows in the pictures have them), and between them the room (the glass shader's interiors,
# 0.4 m back: a model has no rooms of its own to see into).
GLAZE = A.clear("#c4e1cf", 0.14)                   # the windows' glass
ROOM = A.gl("#e6eee9", 0.0, rooms=True)             # the room behind a window (no reflection of its own)
CURTAIN = A.op("render", "#efece5", rough=0.95, wear=0.0)   # sheer white curtains, drawn to the sides
DARK = A.gl("#cfe3d6", 0.18, rooms=True)            # the crown's window band
BOXGLASS = A.clear("#c2dfcd", 0.18)
RAIL = A.clear("#c6e2d1", 0.16)
LOUNGE = A.op("render", "#e6dfd2", rough=0.8, wear=0.05)   # inside the glass box
LOUNGE_FLOOR = A.op("stone", "#9c9286", rough=0.4)

# The tower's frame, fitted to silhouette bearings from five Street View panoramas (the OSM outline, 41.8 x 24.7 m on
# bearing 103.1, was traced on the leaning satellite view and is 2 to 4 m too large): u along the long side, bearing
# 100.2, the east end +; v across, bearing 10.2, the north side +; origin 1.5 m west and 1.1 m north of the anchor.
cx, cy = -1.47, 1.08
u_ = (math.sin(math.radians(100.22)), math.cos(math.radians(100.22)))
v_ = (math.sin(math.radians(10.22)), math.cos(math.radians(10.22)))
XY = lambda u, v: (cx + u_[0] * u + v_[0] * v, cy + u_[1] * u + v_[1] * v)


def rect(u0, u1, v0, v1):
    return A.ccw([XY(u0, v0), XY(u1, v0), XY(u1, v1), XY(u0, v1)])


b = A.Builder("number_one_oxford")
g = A.Builder("number_one_oxford_glass")


def blk(u0, u1, v0, v1, z0, z1, mat=WHITE, top=None, bottom=True, bld=None):
    """A box over a rectangle in the building's frame (both orders of each pair accepted); its underside (when drawn)
    is a white surface's soffit."""
    r = rect(min(u0, u1), max(u0, u1), min(v0, v1), max(v0, v1))
    (bld or b).prism(r, z0, z1, mat, top or mat)
    if bottom:
        (bld or b).polygon(r[::-1], z0, SOFFIT if mat is WHITE else mat)


def pane(u0, v0, u1, v1, z0, z1, mat, bld=None):
    """One vertical quad from (u0, v0) to (u1, v1): glass, balustrades, cloth (the runtime draws them two-sided)."""
    p, q = XY(u0, v0), XY(u1, v1)
    (bld or g).face([(p[0], p[1], z0), (q[0], q[1], z0), (q[0], q[1], z1), (p[0], p[1], z1)], mat)


_wseed = [20261019]


def wrnd():
    _wseed[0] = (_wseed[0] * 1103515245 + 12345) & 0x7FFFFFFF
    return _wseed[0] / 0x7FFFFFFF


def window(u0, v0, u1, v1, z0, z1, inward, curtains=True):
    """A window from (u0, v0) to (u1, v1): clear glass, the room 0.4 m behind it (`inward`: the unit direction into the
    building, in the frame), and between them sheer curtains drawn to the sides by a different amount in each window
    (a quarter of them closed, a few open)."""
    du, dv = inward
    pane(u0, v0, u1, v1, z0, z1, GLAZE)
    pane(u0 + du * 0.4, v0 + dv * 0.4, u1 + du * 0.4, v1 + dv * 0.4, z0, z1, ROOM)
    if not curtains:
        return
    L = math.hypot(u1 - u0, v1 - v0)
    tu, tv = (u1 - u0) / L, (v1 - v0) / L
    r = wrnd()
    if r < 0.25:
        fr = (0.5, 0.5)
    elif r < 0.9:
        fr = (0.12 + 0.25 * wrnd(), 0.12 + 0.25 * wrnd())
    else:
        return
    for side, f in enumerate(fr):
        # (one flat panel a side: pleats cost four times the triangles, for folds no one sees from the street)
        w = f * L
        s0 = 0.0 if side == 0 else L - w
        pu, pv = u0 + tu * s0 + du * 0.2, v0 + tv * s0 + dv * 0.2
        pane(pu, pv, pu + tu * w, pv + tv * w, z0 + 0.05, z1 - 0.08, CURTAIN, bld=b)


# ------------------------------------------------------------------------------------------------ dimensions (m)
Z_L1 = 5.7                 # ground floor | first floor
Z0 = 11.1                  # floor of storey 0, the first of the twelve
FH = 3.42
NK = 12
ZR = Z0 + NK * FH          # 52.1, the main roof
SL = 0.4                   # slab
# The cantilevers alternate direction storey by storey (Kobina, 19 Oct 2026, on his picture numbered 1 to 13 with
# arrows: 1 the glass box out east, 2 out north, 3 east, 4 north ... 13 the roof frame east), and the two kinds are the
# same (Kobina: "North and south should ... be the same depth as east and west", "like east and west they're not open
# balconies but covered"; then 7.5 m deep, after trying 5 and 15). Storeys 1, 3, 5, 7, 9 and the roof frame on 11 stand
# out about 5 m east and west as covered trays; storeys 0, 2, 4, 6, 8 and 10 stand out 7.5 m north and south as covered
# trays the length of the long faces. Each kind
# is set back where the other stands out, behind a terrace on the tray below. The core between is 29.6 x 10.3 m.
NS = {0, 2, 4, 6, 8, 10}   # the storeys out north and south
CW = {1: 4.9, -1: 5.4}     # the core's long faces: the glazing of the storeys set back there
NSDEP = 7.5                # how far the north and south trays stand out
BAL = {s: CW[s] + NSDEP for s in (1, -1)}           # the north and south trays' fronts
TV = {1: 8.8, -1: 9.0}     # the east and west trays' sides
WE = {1: 14.8, -1: 14.8}   # short faces: the end wall behind the trays (|u|), east and west
UE, UW = WE[1], -WE[-1]    # the long faces run between them
DEP = {1: 5.3, -1: 4.9}    # how far a tray stands out (fronts at 20.1 and -19.7, from the gate's pano)
TRAYS = {1: {1, 3, 5, 7, 9}, -1: {1, 3, 5, 7, 9}}
FRONTS = {1: {1: "bal-room", 3: "bal-room", 5: "rooms", 7: "room-bal", 9: "rooms", 11: None},
          -1: {1: "room-bal", 3: "room-bal", 5: "rooms", 7: "bal-room", 9: "rooms", 11: None}}


def tspan(e, k):
    """A tray's extent across: a little wider than the shallow balconies beside it, inside the deep ones."""
    return (-TV[-1], TV[1])


def zk(k):
    return Z0 + k * FH


# ------------------------------------------------------------------------------------------------ the long faces
PIERS = [UW + i * (UE - UW) / 5 for i in range(6)]


def ns_tray(s, k):
    """The covered tray standing 5 m out of the long face s (+1 north, -1 south) on storey k: a floor slab with a deep
    soffit, white side walls at the ends, white walls between its five bays, a roof slab (the terrace of the storey
    above), and in each bay either a room glazed to the front or a balcony with its glazing set back."""
    z, zc = zk(k), zk(k + 1)
    vi, vo = s * CW[s], s * BAL[s]
    blk(UW, UE, vi, vo, z - 0.55, z)                                              # floor slab, deep soffit
    blk(UW, UE, vi, vo, zc - SL, zc, top=WHITE)                                   # roof slab
    blk(UW, UW + 0.35, vi, vo, z, zc - SL, bottom=False)                          # side walls
    blk(UE - 0.35, UE, vi, vo, z, zc - SL, bottom=False)
    for u in PIERS[1:-1]:                                                         # walls between the bays
        blk(u - 0.18, u + 0.18, vi, vo, z, zc - SL, bottom=False)
    for i in range(5):
        a, c = PIERS[i] + (0.35 if i == 0 else 0.18), PIERS[i + 1] - (0.35 if i == 4 else 0.18)
        if (i + k // 2) % 2:                                                      # a balcony: glazing set back, a rail
            window(a, s * (BAL[s] - 1.9), c, s * (BAL[s] - 1.9), z, zc - SL, (0.0, -s))
            pane(a, s * (BAL[s] - 0.15), c, s * (BAL[s] - 0.15), z, z + 1.05, RAIL)
        else:                                                                     # a room glazed to the front
            window(a, s * (BAL[s] - 0.45), c, s * (BAL[s] - 0.45), z, zc - SL, (0.0, -s))
            m = (a + c) / 2
            blk(m - 0.12, m + 0.12, s * (BAL[s] - 0.45), s * (BAL[s] - 0.3), z, zc - SL, bottom=False)
    if k + 1 < NK:                                                                # the terrace on its roof: rails
        pane(UW, s * (BAL[s] - 0.12), UE, s * (BAL[s] - 0.12), zc, zc + 1.05, RAIL)
        for uu in (UW + 0.12, UE - 0.12):
            pane(uu, s * TV[s], uu, s * (BAL[s] - 0.12), zc, zc + 1.05, RAIL)


def core_face(s, k):
    """The core's long face on a storey set back there: curtained glazing between white piers, window frames."""
    z, zc = zk(k), zk(k + 1) - SL
    v = s * CW[s]
    for i in range(5):                                                            # a window to each bay
        window(PIERS[i] + 0.3, v, PIERS[i + 1] - 0.3, v, z, zc, (0.0, -s))
    for u in PIERS:
        blk(u - 0.3, u + 0.3, s * (CW[s] - 0.2), s * (CW[s] + 0.45), z, zc, bottom=False)
    for i in range(5):
        a, c = PIERS[i] + 0.3, PIERS[i + 1] - 0.3
        for j in range(1, 4):
            u = a + (c - a) * j / 4
            blk(u - 0.04, u + 0.04, v, s * (CW[s] + 0.08), z, zc, bottom=False)
        blk(a, c, v, s * (CW[s] + 0.06), z + 2.55, z + 2.63, bottom=False)
    for e in (1, -1):                                                             # the east and west trays' backs
        u = e * WE[e]
        blk(u, u - e * 0.3, s * CW[s], s * TV[s], z, zc, bottom=False)


for k in range(NK):
    for s in (1, -1):
        if k in NS:
            ns_tray(s, k)
        else:
            core_face(s, k)
# the roof over the core, with a low parapet on the long faces
blk(UW, UE, -CW[-1], CW[1], ZR - SL, ZR, top=ROOF, bottom=False)
for s in (1, -1):
    blk(UW, UE, s * (CW[s] - 0.25), s * CW[s], ZR, ZR + 0.6, bottom=False)


# ------------------------------------------------------------------------------------------------ the short faces
def box(e, k, v0, v1, depth, front, roof=((None, None),)):
    """A one-storey tray standing out from the short face e (+1 east, -1 west) at storey k. front: 'bal-room' (balcony
    on the v0 side, room on the v1 side), 'room-bal', 'rooms' (glazed across) or 'bal' (a balcony across). `roof`: the
    parts across (v0, v1) its own roof slab covers (the tray above is its ceiling elsewhere)."""
    z, zc = zk(k), zk(k + 1)
    ui, uo = e * WE[e], e * (WE[e] + depth)
    blk(ui, uo, v0, v1, z - 0.55, z)                                              # floor slab, deep soffit
    for r0, r1 in roof:                                                           # roof slab (a terrace above)
        blk(ui, uo, v0 if r0 is None else r0, v1 if r1 is None else r1, zc - SL, zc, top=WHITE)
    for vv in (v0, v1):                                                           # side walls
        w = 0.35 if vv == v0 else -0.35
        blk(ui, uo, vv, vv + w, z, zc - SL, bottom=False)
        if abs(vv) > 6.5:                                                         # its sides: a window each
            a_, c_ = sorted((ui + e * 1.4, uo - e * 1.0))
            window(a_, vv - w * 0.1, c_, vv - w * 0.1, z + 0.4, zc - SL - 0.3, (0.0, 1.0 if w > 0 else -1.0))
    vm = v0 + (v1 - v0) * (0.6 if front == "bal-room" else 0.4)
    if front == "bal":
        window(uo - e * 1.3, v0 + 0.35, uo - e * 1.3, v1 - 0.35, z, zc - SL, (-e, 0.0))
        pane(uo - e * 0.15, v0 + 0.35, uo - e * 0.15, v1 - 0.35, z, z + 1.05, RAIL)
        return
    if front == "rooms":
        window(uo - e * 0.45, v0 + 0.35, uo - e * 0.45, v1 - 0.35, z, zc - SL, (-e, 0.0))
        blk(uo - e * 0.3, uo - e * 0.62, vm - 0.2, vm + 0.2, z, zc - SL, bottom=False)
        return
    bal = (v0 + 0.35, vm) if front == "bal-room" else (vm, v1 - 0.35)
    room = (vm, v1 - 0.35) if front == "bal-room" else (v0 + 0.35, vm)
    blk(ui, uo, vm - 0.18, vm + 0.18, z, zc - SL, bottom=False)                   # the wall between
    window(uo - e * 1.9, bal[0], uo - e * 1.9, bal[1], z, zc - SL, (-e, 0.0))     # balcony: glazing set back
    pane(uo - e * 0.15, bal[0], uo - e * 0.15, bal[1], z, z + 1.05, RAIL)
    window(uo - e * 0.45, room[0], uo - e * 0.45, room[1], z, zc - SL, (-e, 0.0)) # room: glazed to the front


def setback(e, k, v0, v1, glazed):
    """The set-back wall of a storey with no box: white, one curtained window group."""
    z, zc = zk(k), zk(k + 1) - SL
    blk(e * WE[e], e * (WE[e] - 0.3), v0, v1, z, zc, bottom=False)
    a, c = glazed
    window(e * (WE[e] + 0.02), a, e * (WE[e] + 0.02), c, z, zc, (-e, 0.0))


for e in (1, -1):
    for k in range(NK - 1):
        if k in TRAYS[e]:
            sv0, sv1 = tspan(e, k)
            above = k + 1 == NK - 1                                               # the roof frame stands on it
            box(e, k, sv0, sv1, DEP[e], FRONTS[e][k], roof=() if above else ((sv0, sv1),))
            if not above:                                                         # the terrace on its roof: a rail
                uo = e * (WE[e] + DEP[e] - 0.12)
                pane(uo, sv0 + 0.12, uo, sv1 - 0.12, zk(k + 1), zk(k + 1) + 1.05, RAIL)
                for vv in (sv0 + 0.12, sv1 - 0.12):
                    pane(e * WE[e], vv, uo, vv, zk(k + 1), zk(k + 1) + 1.05, RAIL)
        else:                                                                     # set back: glazing in the end wall
            setback(e, k, -CW[-1], CW[1], (-2.6, 2.2) if e > 0 else (-2.2, 2.6))
            a = -6.2 if e > 0 else 4.8
            window(e * (WE[e] + 0.02), a, e * (WE[e] + 0.02), a + 1.4, zk(k), zk(k + 1) - SL, (-e, 0.0))
    sv0, sv1 = tspan(e, NK - 1)
    # the top storey: an open roof frame (a terrace) at each end, on the trays' line
    k = NK - 1
    z, zc = zk(k), ZR + 0.6
    ui, uo = e * WE[e], e * (WE[e] + DEP[e])
    blk(ui, uo, sv0, sv1, z - 0.55, z, top=DECK)
    for vv, w in ((sv0, 0.45), (sv1, -0.45)):                                     # the frame's posts (end walls)
        blk(ui, uo, vv, vv + w, z, zc, bottom=False)
    blk(uo - e * 0.45, uo, sv0, sv1, zc - 1.1, zc)                                # its beam, front and sides
    for vv, w in ((sv0, 0.45), (sv1, -0.45)):
        blk(ui, uo, vv, vv + w, zc - 1.1, zc)
    pane(uo - e * 0.2, sv0 + 0.45, uo - e * 0.2, sv1 - 0.45, z, z + 1.1, RAIL)
    setback(e, k, -CW[-1], CW[1], (-3.0, 3.0))
    blk(e * WE[e], e * (WE[e] - 0.3), -CW[-1], CW[1], ZR - SL, ZR + 0.6, bottom=False)         # parapet over the set-back wall

# ------------------------------------------------------------------------------------------------ the roof
# the crown: grey cladding, a band of windows, louvred plant above, solar panels on top
CU0, CU1, CV0, CV1 = -10.5, 7.2, -4.85, 4.9        # triangulated from three panoramas; its north face on the core's
ZC = ZR + 6.9
blk(CU0, CU1, CV0, CV1, ZR, ZC, mat=GREY, top=ROOF, bottom=False)
for vv in (CV0 - 0.03, CV1 + 0.03):
    pane(CU0 + 0.6, vv, CU1 - 0.6, vv, ZR + 0.7, ZR + 2.3, DARK)
    for i in range(4):
        zz = ZR + 3.0 + i * 0.7
        blk(CU0, CU1, vv, vv + (0.18 if vv > 0 else -0.18), zz, zz + 0.12, mat=LOUVRE, bottom=False)
for i in range(6):
    for j in range(4):
        u = CU0 + 0.9 + i * 2.65
        v = CV0 + 0.9 + j * 2.4
        p0, p1, p2, p3 = XY(u, v), XY(u + 2.4, v), XY(u + 2.4, v + 1.9), XY(u, v + 1.9)
        b.face([(p0[0], p0[1], ZC + 0.3), (p1[0], p1[1], ZC + 0.3), (p2[0], p2[1], ZC + 0.75), (p3[0], p3[1], ZC + 0.75)], SOLAR)
# the telecom mast east of the crown, its antennas
# (a lattice tower: four legs, a brace every 2 m, antenna panels round the top)
MU, MV, ML = 8.0, -3.9, 0.6
for du in (-ML, ML):
    for dv in (-ML, ML):
        blk(MU + du - 0.06, MU + du + 0.06, MV + dv - 0.06, MV + dv + 0.06, ZR, ZR + 12.5, mat=MAST, bottom=False)
for i in range(1, 7):
    zz = ZR + i * 2.0
    for (a, c) in (((-ML, -ML), (ML, -ML)), ((ML, -ML), (ML, ML)), ((ML, ML), (-ML, ML)), ((-ML, ML), (-ML, -ML))):
        pane(MU + a[0], MV + a[1], MU + c[0], MV + c[1], zz - 0.05, zz + 0.05, MAST, bld=b)
for zz in (ZR + 8.8, ZR + 10.8):
    for du, dv in ((1.0, 0), (-1.0, 0), (0, 1.0), (0, -1.0)):
        blk(MU + du - 0.18, MU + du + 0.18, MV + dv - 0.18, MV + dv + 0.18, zz, zz + 1.5, mat=MAST)
# a water tank at the crown's west end
tx, ty = XY(-13.0, 3.2)
b.lathe(tx, ty, [(0.0, ZR, TANK), (1.7, ZR, TANK), (1.7, ZR + 0.9, TANK), (1.2, ZR + 1.3, TANK), (0.0, ZR + 1.35, TANK)], seg=16)

# ------------------------------------------------------------------------------------------------ the base
# ground floor: dark glass set back under the tower, a white band at the first floor
for s in (1, -1):
    window(UW + 0.4, s * (CW[s] + 0.05), UE - 0.4, s * (CW[s] + 0.05), 0.0, Z_L1 - 0.5, (0.0, -s), curtains=False)
    window(UW + 0.4, s * (CW[s] + 0.05), UE - 0.4, s * (CW[s] + 0.05), Z_L1, Z0 - SL, (0.0, -s))
    blk(UW, UE, s * (CW[s] - 0.2), s * (CW[s] + 0.4), Z_L1 - 0.5, Z_L1)
    for u in PIERS:
        blk(u - 0.35, u + 0.35, s * (CW[s] - 0.2), s * (CW[s] + 0.35), -0.5, Z0 - SL, bottom=False)
window(UE + 0.05, -CW[-1], UE + 0.05, CW[1], 0.0, Z_L1 - 0.4, (-1.0, 0.0), curtains=False)
# the east: a glazed box cantilevered over the entrance, frosted green glass between dark mullions
BU0, BU1, BV = UE - 0.3, UE + 5.0, 9.0             # flush with the trays' fronts (Street View from Ring Road)
blk(BU0, BU1, -BV, BV, Z_L1, Z_L1 + 0.4)
blk(BU0, BU1, -BV, BV, Z0 - 0.3, Z0, top=DECK)
pane(BU1, -BV, BU1, BV, Z_L1 + 0.4, Z0 - 0.3, BOXGLASS)
# (seen through it: the lounge's floor, its back wall and a few low seats)
blk(BU0 + 0.05, BU1 - 0.05, -BV + 0.05, BV - 0.05, Z_L1 + 0.4, Z_L1 + 0.42, mat=LOUNGE_FLOOR, top=LOUNGE_FLOOR, bottom=False)
blk(BU0, BU0 + 0.25, -BV, BV, Z_L1 + 0.4, Z0 - 0.3, mat=LOUNGE, bottom=False)
for v in (-6.0, -2.0, 2.0, 6.0):
    blk(BU0 + 1.2, BU0 + 2.2, v - 1.0, v + 1.0, Z_L1 + 0.42, Z_L1 + 0.85, mat=CLOTH, bottom=False)
for s in (1, -1):
    pane(BU0, s * BV, BU1, s * BV, Z_L1 + 0.4, Z0 - 0.3, BOXGLASS)
n = 10
for i in range(n + 1):
    v = -BV + 2 * BV * i / n
    blk(BU1 - 0.02, BU1 + 0.08, v - 0.05, v + 0.05, Z_L1 + 0.4, Z0 - 0.3, mat=MULLION, bottom=False)
for s in (1, -1):
    for i in range(1, 3):
        u = BU0 + (BU1 - BU0) * i / 3
        blk(u - 0.05, u + 0.05, s * (BV - 0.02), s * (BV + 0.08), Z_L1 + 0.4, Z0 - 0.3, mat=MULLION, bottom=False)
blk(BU1 - 0.15, BU1 + 0.1, -BV, BV, Z0 - 0.3, Z0, mat=MULLION)
pane(BU1 - 0.12, -BV + 0.1, BU1 - 0.12, BV - 0.1, Z0, Z0 + 1.05, RAIL)     # storey 0's terrace on its roof
for s in (1, -1):
    pane(UE, s * (BV - 0.1), BU1 - 0.12, s * (BV - 0.1), Z0, Z0 + 1.05, RAIL)
# the west: storey "1" is a white wall with three windows, standing on a glazed podium with a pool deck
blk(UW, UW + 0.3, -CW[-1], CW[1], Z_L1, Z0 - SL, bottom=False)
for v in (-2.6, 0.0, 2.6):
    window(UW - 0.02, v - 0.7, UW - 0.02, v + 0.7, Z_L1 + 1.3, Z0 - 1.0, (1.0, 0.0))
PU0, PU1, PV0, PV1 = -24.4, UW, -12.0, 7.6
blk(PU0, PU1, PV0, PV1, Z_L1 - 0.6, Z_L1, top=DECK)
for (a, c), inw in ((((PU0, PV0), (PU0, PV1)), (1.0, 0.0)), (((PU0, PV0), (PU1, PV0)), (0.0, 1.0)), (((PU0, PV1), (PU1, PV1)), (0.0, -1.0))):
    window(a[0], a[1], c[0], c[1], 0.0, Z_L1 - 0.6, inw, curtains=False)
for i in range(9):
    v = PV0 + (PV1 - PV0) * i / 8
    blk(PU0 - 0.08, PU0 + 0.02, v - 0.05, v + 0.05, 0.0, Z_L1 - 0.6, mat=MULLION, bottom=False)
pane(PU0 + 0.1, PV0 + 0.1, PU0 + 0.1, PV1, Z_L1, Z_L1 + 1.2, RAIL)
pane(PU0 + 0.1, PV0 + 0.1, PU1, PV0 + 0.1, Z_L1, Z_L1 + 1.2, RAIL)
# five cabanas: white posts and frame, a cloth roof, curtains tied back at the corners
for i in range(5):
    vc = PV0 + 2.6 + i * 3.9
    u0, u1, v0, v1 = PU0 + 1.2, PU0 + 3.7, vc - 1.2, vc + 1.2
    zt = Z_L1 + 2.5
    for uu in (u0, u1):
        for vv in (v0, v1):
            blk(uu - 0.07, uu + 0.07, vv - 0.07, vv + 0.07, Z_L1, zt, bottom=False)
    blk(u0, u1, v0 - 0.07, v0 + 0.07, zt - 0.15, zt)
    blk(u0, u1, v1 - 0.07, v1 + 0.07, zt - 0.15, zt)
    blk(u0 - 0.07, u0 + 0.07, v0, v1, zt - 0.15, zt)
    blk(u1 - 0.07, u1 + 0.07, v0, v1, zt - 0.15, zt)
    blk(u0, u1, v0, v1, zt, zt + 0.08, mat=CLOTH)
    for uu in (u0, u1):
        for vv, d in ((v0, 0.5), (v1, -0.5)):
            pane(uu, vv, uu, vv + d, Z_L1 + 0.1, zt - 0.15, CLOTH, bld=b)
        pane(uu, v0, uu, v1, zt - 0.5, zt - 0.15, CLOTH, bld=b)
    for vv in (v0, v1):
        for uu, d in ((u0, 0.5), (u1, -0.5)):
            pane(uu, vv, uu + d, vv, Z_L1 + 0.1, zt - 0.15, CLOTH, bld=b)
    for j in range(2):                                                            # loungers
        vv = vc - 0.55 + j * 1.1
        blk(PU0 + 1.5, PU0 + 3.4, vv - 0.35, vv + 0.35, Z_L1, Z_L1 + 0.4, mat=CLOTH, bottom=False)

b.done()
g.done()
A.export("number-one-oxford")
