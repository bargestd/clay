"""The Accra International Conference Centre ("the Pink Lady", 1991, built for the Non-Aligned Movement's ministerial
conference), on Castle Road in the Ministries district, its front to Castle Road and Job 600 beyond it.

References (looked at only; docs/hero/landmarks/aicc.md): the satellite (Esri z19 and Google z21, 2026), read in the
building's own frame; Street View on Castle Road (Aug 2024: the front from the gate, the east side through the
flagpoles); user photospheres on the grand stair's foot and the west ring drive (Continent Kofi, Nov 2019) and on the
forecourt (Krelov Franklin, Aug 2022); Wikimedia Commons: Fkoku's "Accra International Conference Center, Accra.jpg"
(20 Apr 2017, CC BY-SA 4.0: taken on the front lawn below the bank, the north-west tower, the foyer's front face with
its stair windows, the portico, the canopy beyond) and "... fore court.jpg" (22 Apr 2017, CC BY-SA 4.0), Simon
Ontoyin's view from under the canopy (2012, CC BY-SA 3.0), Wgsohne's two front views (CC BY-SA 2.5 / 2.0).

Sizes. The plan is OSM's outline (way 25414035), which matches both images' ground features; the parts inside it are
read from the two images, whose roofs lean different ways (Google's towards -u, Esri's towards -v): the hall's place
across (u) from Esri, along (v) from Google. The front (canopy, stair, towers) is centred on the canopy, which both
images and OSM put at u -6..8.8: OSM's front block, traced on leaning tops, sits 3 m to the north-west of it. Heights
from the two Castle Road car views (Aug 2024; Street View's fov is the vertical one, so f = 400 / tan(fov / 2) px),
laid over renders from the same cameras: the centre bay 16.4 m and the towers 17 m over the floor, the lanterns ~2.9 m
more; the foyer 1.7 m under the towers and the two-storey east wing 7.2 m under them; the hall is hidden behind the
centre bay from the gate, so under ~20.6 m. The floor stands on a terrace 14 risers (2.1 m) over the stair's foot and
3.5-4.5 m over the ring drive, as the photospheres show; the tower width from the gate view (7.2 m).

Frame: u along the building, south-east positive (bearing 132 deg, Castle Road's line), v across, north-east positive
(towards Castle Road), z up from the model's ground. The anchor is OSM's outline's centre.

- The terrace (paving, the car parks and drives in asphalt) with grass banks down to the ring drive, a flight of steps
  up the front bank; at the back, between the two rear projections, a service court at the ground's level, the
  building's lower storey open on it.
- Salmon-pink tiled blocks stepping up to the hall like a ziggurat: two-storey wings and rear blocks with the pale grey
  band at their top; the three-storey foyer across the front of the hall, the band at the same height part way up;
  terraces round the hall's sides and rear, each riser a ribbon of windows (the Castle Road view shows them stepping
  up behind the east wing); the hall on top.
- The front block: two square towers with tall glazed slots and two-tier glass lanterns (set a metre in from the
  towers' centres, as the satellite's inner squares and the gate view have them), the centre bay between them with
  three cross windows over a glazing band; the deep canopy on square columns over the raised drive, its slatted soffit,
  its front piers painted red, gold and green (2024); the grand stair down to the forecourt between sloping cheek
  walls; the two ramps either side and the star beds between them and the stair.
- Porticoes of square columns and deep beams round the foyer's two front corners and at the rear corners; the four rear
  towers with stepped tops; the annex on the west.
- Windows: the foyer's front faces after Fkoku's photo (two columns of stair windows by the tower, a top ribbon of two
  rows of six panes at the outer end, the ground floor glazed behind the portico); tall single windows along the
  wings' ground floors (the east wing's front, from Castle Road), groups of two by two panes elsewhere.
Guessed: the lean correction of the hall and the front; the terraces' number and heights; the hall's height (only its
upper bound is seen); window counts on the faces no photo shows (south-east, rear); the rear court; the flagpoles on
the forecourt are left out (bare poles, no designs for the nations' flags).
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("aicc")

# ------------------------------------------------------------------------------------------------ frame and levels
T = (0.74314483, -0.66913061)        # along, south-east (bearing 132)
N = (0.66913061, 0.74314483)         # across, north-east (bearing 42), towards Castle Road


def P(u, v, z):
    return (T[0] * u + N[0] * v, T[1] * u + N[1] * v, z)


def XY(u, v):
    return (T[0] * u + N[0] * v, T[1] * u + N[1] * v)


# The model stands on the mean of the terrain at its box's corners and centre (src/gen/landmark.ts, a 'mid' group): 19.6 m
# with the game's terrain of 22 Oct 2026. The terrace's floor is put at 23.6 m, Castle Road's level at the gate and 14
# risers over the forecourt at the stair's foot (21.5 m there).
FL = 4.0                             # the terrace and the ground floor
ZB = -3.0                            # walls run this far under the ground
U0 = 1.4                             # the front's axis: canopy, stair, towers

# ------------------------------------------------------------------------------------------------ looks
WALL = A.op("tile", "#d9b3a5", rough=0.6, wear=0.25)          # salmon-pink square tiles
BAND = A.op("tile", "#c8c6bf", rough=0.6, wear=0.2)           # the pale grey band
COPE = A.op("concrete", "#d6cec6", rough=0.7, wear=0.3)       # copings
R_HALL = A.op("concrete", "#ada39d", rough=0.85, wear=0.35)
R_FOY = A.op("concrete", "#b5aca8", rough=0.85, wear=0.35)
R_DARK = A.op("concrete", "#878685", rough=0.85, wear=0.35)
R_STEP = A.op("concrete", "#9c9893", rough=0.85, wear=0.35)
R_BEIGE = A.op("concrete", "#cabfaa", rough=0.85, wear=0.3)
FRAME = A.op("metal", "#2b2f33", rough=0.45, metal=0.6)        # window frames, mullions
LFRAME = A.op("metal", "#3a3f44", rough=0.4, metal=0.7)        # the lanterns' frames
GLASS = A.gl("#2c3a42", 0.45, rooms=True)
GLASS_L = A.gl("#4a5d66", 0.6)                                 # the lanterns
SOFFIT = A.op("wood", "#c9b192", rough=0.7)                    # the canopy's slatted soffit
PAVE = A.op("concrete", "#bdb5ab", rough=0.85, wear=0.35)      # the terrace's paving
ASPH = A.op("render", "#4c4d4f", rough=0.95, wear=0.3)         # drives and car parks
KERB = A.op("concrete", "#cfcac2", rough=0.8, wear=0.35)
STEP = A.op("tile", "#c9b9a9", rough=0.75, wear=0.35)          # the grand stair's tiled treads
LAWN = A.op("lawn", "#6e8c45")
STAR = A.op("turf", "#3d5a2e", rough=0.95)                     # the star beds
RED, GOLD, GREEN = A.op("render", "#c8102e", rough=0.6), A.op("render", "#f2c418", rough=0.6), A.op("render", "#00704a", rough=0.6)

wb = A.Builder("ground-midaicc-walls")
gb = A.Builder("ground-midaicc-glass")


def quad(b, a, c, d, e, mat):
    b.quad(P(*a), P(*c), P(*d), P(*e), mat)


def ubox(b, u0, u1, v0, v1, z0, z1, mat, top=True, bottom=False, sides="-v+u+v-u"):
    c = [P(u0, v0, z0), P(u1, v0, z0), P(u1, v1, z0), P(u0, v1, z0), P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)]
    fs = []
    if top:
        fs.append((4, 5, 6, 7))
    if bottom:
        fs.append((3, 2, 1, 0))
    for key, f in (("-v", (0, 1, 5, 4)), ("+u", (1, 2, 6, 5)), ("+v", (2, 3, 7, 6)), ("-u", (3, 0, 4, 7))):
        if key in sides:
            fs.append(f)
    for f in fs:
        b.face([c[i] for i in f], mat)


class Face:
    """A wall's plane: from a to b (u, v) with the outside on its right (the rings run counter-clockwise); s along it
    from a, d out from it, z up."""

    def __init__(self, a, b):
        self.a = a
        dx, dy = b[0] - a[0], b[1] - a[1]
        self.L = math.hypot(dx, dy)
        self.t = (dx / self.L, dy / self.L)
        self.n = (self.t[1], -self.t[0])

    def p(self, s, d, z):
        return P(self.a[0] + self.t[0] * s + self.n[0] * d, self.a[1] + self.t[1] * s + self.n[1] * d, z)

    def rect(self, b, s0, s1, z0, z1, d, mat):
        b.quad(self.p(s0, d, z0), self.p(s1, d, z0), self.p(s1, d, z1), self.p(s0, d, z1), mat)


def window(f, s0, s1, z0, z1, cols=2, rows=2, glass=GLASS, fr=0.12):
    """A window on a face: a dark frame, the glass over it, mullions and transoms (cols x rows panes)."""
    f.rect(wb, s0 - fr, s1 + fr, z0 - fr, z1 + fr, 0.04, FRAME)
    f.rect(gb, s0, s1, z0, z1, 0.08, glass)
    for k in range(1, cols):
        s = s0 + (s1 - s0) * k / cols
        f.rect(wb, s - 0.05, s + 0.05, z0, z1, 0.11, FRAME)
    for k in range(1, rows):
        z = z0 + (z1 - z0) * k / rows
        f.rect(wb, s0, s1, z - 0.05, z + 0.05, 0.11, FRAME)


def ribbon(f, s0, s1, z0, z1, pane=1.25):
    """A ribbon of panes along a face."""
    n = max(1, round((s1 - s0) / pane))
    window(f, s0, s1, z0, z1, cols=n, rows=1, fr=0.1)


def band(f, s0, s1, z0=FL + 7.75, z1=FL + 8.85):
    """The pale grey band, standing a little proud, with its ends and top."""
    f.rect(wb, s0, s1, z0, z1, 0.06, BAND)
    wb.quad(f.p(s0, 0.0, z1), f.p(s1, 0.0, z1), f.p(s1, 0.06, z1), f.p(s0, 0.06, z1), BAND)


# ================================================================================================ the massing
# Blocks in the frame (u0, u1, v0, v1, height over FL, roof, parapet). They tile the plan without overlapping; each
# edge's wall is drawn from whatever is beside it (its roof, or under the ground) up to the block's top.
HW, HF, HB, HT, HH = 9.8, 15.3, 16.4, 17.0, 18.4      # wings; foyer; centre bay; front towers; hall
K2, K1, K0 = 11.9, 14.0, 16.2                          # the terraces round the hall
HRC, HRT = 12.2, 17.4                                  # the rear centre block; the rear towers
BLOCKS = [
    # the front block: towers, the centre bay, the pieces behind the towers
    ("tw1", -13.0, -5.8, 41.9, 48.5, HT, R_DARK, 0.5), ("tw2", 8.6, 15.8, 41.9, 48.5, HT, R_DARK, 0.5),
    ("fbl", -13.0, -5.8, 34.5, 41.9, HB, R_FOY, 0.6), ("fbr", 8.6, 15.8, 34.5, 41.9, HB, R_FOY, 0.6),
    ("cb", -5.8, 8.6, 34.5, 46.5, HB, R_FOY, 0.6),
    # the foyer across the hall's front
    ("fyw", -29.6, -13.0, 19.5, 34.5, HF, R_FOY, 0.6), ("fye", 15.8, 28.3, 19.5, 34.5, HF, R_FOY, 0.6),
    ("fyc", -13.0, 15.8, 19.5, 34.5, HF, R_FOY, 0.6),
    # the hall
    ("hall", -17.7, 20.3, -20.5, 19.5, HH, R_HALL, 0.7),
    # the terraces: west side (and its rear corner), east side (and its rear corner)
    ("w0", -21.6, -17.7, -24.5, 19.5, K0, R_STEP, 0.3), ("w0r", -17.7, -13.0, -24.5, -20.5, K0, R_STEP, 0.3),
    ("w1", -25.6, -21.6, -28.5, 19.5, K1, R_STEP, 0.3), ("w1r", -21.6, -13.0, -28.5, -24.5, K1, R_STEP, 0.3),
    ("w2", -29.6, -25.6, -31.0, 19.5, K2, R_STEP, 0.3), ("w2r", -25.6, -13.0, -31.0, -28.5, K2, R_STEP, 0.3),
    ("e0", 20.3, 23.0, -24.5, 19.5, K0, R_STEP, 0.3), ("e0r", 14.15, 20.3, -24.5, -20.5, K0, R_STEP, 0.3),
    ("e1", 23.0, 25.7, -28.5, 19.5, K1, R_STEP, 0.3), ("e1r", 14.15, 23.0, -28.5, -24.5, K1, R_STEP, 0.3),
    ("e2", 25.7, 28.3, -31.0, 19.5, K2, R_STEP, 0.3), ("e2r", 14.15, 25.7, -31.0, -28.5, K2, R_STEP, 0.3),
    # the wings and rear blocks, two storeys
    ("ww", -45.7, -29.6, -3.5, 18.1, HW, R_DARK, 0.6),
    ("wr2", -36.75, -29.6, -11.35, -3.5, HW, R_DARK, 0.6), ("wr1", -42.75, -29.6, -40.1, -11.35, HW, R_DARK, 0.6),
    ("rw0", -29.6, -13.0, -40.1, -31.0, HW, R_DARK, 0.6), ("sww", -28.3, -13.0, -46.8, -40.1, HW, R_DARK, 0.6),
    ("ew", 28.3, 46.05, -2.5, 19.55, HW, R_DARK, 0.6),
    ("er2", 28.3, 35.6, -9.8, -2.5, HW, R_BEIGE, 0.6), ("er1", 28.3, 45.25, -39.0, -9.8, HW, R_BEIGE, 0.6),
    ("re0", 14.15, 28.3, -40.1, -31.0, HW, R_DARK, 0.6), ("ref", 28.3, 29.5, -40.1, -39.0, HW, R_DARK, 0.6),
    ("swe", 14.15, 29.5, -46.0, -40.1, HW, R_DARK, 0.6),
    # the rear centre and its four towers
    ("rc", -6.4, 7.55, -40.1, -20.5, HRC, R_DARK, 0.6),
    ("rcw", -13.0, -6.4, -33.4, -27.0, HRC, R_DARK, 0.6), ("rce", 7.55, 14.15, -33.4, -27.0, HRC, R_DARK, 0.6),
    ("rt1", -13.0, -6.4, -27.0, -20.5, HRT, R_DARK, 0.4), ("rt2", 7.55, 14.15, -27.0, -20.5, HRT, R_DARK, 0.4),
    ("rt3", -13.0, -6.4, -40.1, -33.4, HRT, R_DARK, 0.4), ("rt4", 7.55, 14.15, -40.1, -33.4, HRT, R_DARK, 0.4),
    # the annex on the west, one storey
    ("anx", -50.8, -42.75, -26.4, -18.3, 5.0, R_FOY, 0.5),
]
BY = {b[0]: b for b in BLOCKS}


def top_at(u, v):
    """The roof's level (over FL) of the block holding (u, v), or None outside."""
    for _, u0, u1, v0, v1, h, _r, p in BLOCKS:
        if u0 <= u <= u1 and v0 <= v <= v1:
            return h - p
    return None


def cuts_along(axis, lo, hi):
    """Where other blocks' edges cut the segment from lo to hi along an edge (axis 'u': the edge runs along u)."""
    cs = {lo, hi}
    for _, u0, u1, v0, v1, *_ in BLOCKS:
        for c in ((u0, u1) if axis == "u" else (v0, v1)):
            if lo < c < hi:
                cs.add(c)
    return sorted(cs)


def edges(b):
    """A block's four edges, counter-clockwise: (a, b, the outward step in u, v)."""
    _, u0, u1, v0, v1, *_ = b
    return [((u0, v0), (u1, v0), (0, -1)), ((u1, v0), (u1, v1), (1, 0)), ((u1, v1), (u0, v1), (0, 1)), ((u0, v1), (u0, v0), (-1, 0))]


WALLS = {}                           # (block, edge index) -> [(s0, s1, z from)]: the exposed runs, for the windows
for b in BLOCKS:
    name, u0, u1, v0, v1, h, roof, par = b
    zt = FL + h
    # the roof, the parapet's coping and inner face along every exposed edge
    ubox(wb, u0, u1, v0, v1, FL + h - par - 0.3, FL + h - par, roof, sides="")
    for k, (a, c, (du, dv)) in enumerate(edges(b)):
        f = Face(a, c)
        horiz = dv == 0
        lo, hi = (min(a[1], c[1]), max(a[1], c[1])) if horiz else (min(a[0], c[0]), max(a[0], c[0]))
        cs = cuts_along("v" if horiz else "u", lo, hi)
        pieces = []
        for s0, s1 in zip(cs, cs[1:]):
            m = (s0 + s1) / 2
            pu, pv = (a[0] + du * 0.05, m) if horiz else (m, a[1] + dv * 0.05)
            outside = top_at(pu, pv)
            zfrom = ZB if outside is None else FL + outside
            if zfrom >= zt - par - 0.01:
                continue
            # face coordinates of this piece (s from a)
            sa, sb = (abs(s0 - (a[1] if horiz else a[0])), abs(s1 - (a[1] if horiz else a[0])))
            pieces.append((min(sa, sb), max(sa, sb), zfrom))
        pieces.sort()
        runs = []
        for sa, sb, zfrom in pieces:                   # neighbouring pieces with the same base make one run
            if runs and abs(runs[-1][1] - sa) < 1e-6 and abs(runs[-1][2] - zfrom) < 1e-6:
                runs[-1] = (runs[-1][0], sb, zfrom)
            else:
                runs.append((sa, sb, zfrom))
        for sa, sb, zfrom in runs:
            f.rect(wb, sa, sb, zfrom, zt, 0.0, WALL)
            if zfrom < zt - par - 0.01 and (zfrom < FL + h - par - 0.01):
                # parapet: coping and the inner face
                wb.quad(f.p(sa, 0.0, zt), f.p(sb, 0.0, zt), f.p(sb, -0.3, zt), f.p(sa, -0.3, zt), COPE)
                f.rect(wb, sb, sa, zt - par, zt, -0.3, WALL)
        WALLS[(name, k)] = (f, runs)


def face_of(name, k):
    return WALLS[(name, k)][0]


# the band round the two-storey blocks, the foyer and the terraces' outer step, at one height, on every exposed run
# that rises past it from below
for (name, k), (f, runs) in WALLS.items():
    h = BY[name][5]
    if name in ("tw1", "tw2", "cb", "fbl", "fbr", "hall") or name.startswith(("rt", "w0", "w1", "e0", "e1")):
        continue
    for sa, sb, zfrom in runs:
        if zfrom < FL + 7.7 and FL + h > FL + 8.9 and sb - sa > 0.8:
            band(f, sa, sb)

# ================================================================================================ the front
# towers: tall glazed slots on their fronts and outer sides; lanterns of two glass tiers on top
for name, side_k, outer in (("tw1", 3, -1), ("tw2", 1, 1)):
    _, u0, u1, v0, v1, h, *_ = BY[name]
    front = face_of(name, 2)                           # +v
    m = front.L / 2
    window(front, m - 1.1, m + 1.1, FL + 1.0, FL + 14.2, cols=2, rows=11)
    side = face_of(name, side_k)
    m = side.L / 2
    window(side, m - 1.1, m + 1.1, FL + 0.3, FL + 13.0, cols=2, rows=10)
    # (the lantern stands a metre in from the tower's centre towards the north-west and the back: the satellite's inner
    # square and the view from the gate agree)
    cu, cv = (u0 + u1) / 2 - 1.0, (v0 + v1) / 2 - 1.0
    ubox(wb, cu - 2.45, cu + 2.45, cv - 2.45, cv + 2.45, FL + h - 0.5, FL + h + 0.1, WALL)
    z = FL + h + 0.1
    for half, ht, panes in ((2.45, 1.6, 4), (1.3, 1.2, 2)):
        # the tier: glass on four sides between corner posts and a head, a flat dark cap
        for (a, c) in (((cu - half, cv - half), (cu + half, cv - half)), ((cu + half, cv - half), (cu + half, cv + half)),
                       ((cu + half, cv + half), (cu - half, cv + half)), ((cu - half, cv + half), (cu - half, cv - half))):
            f = Face(a, c)
            f.rect(gb, 0.0, f.L, z, z + ht - 0.25, 0.0, GLASS_L)
            f.rect(wb, 0.0, f.L, z + ht - 0.25, z + ht, 0.02, LFRAME)
            for j in range(panes + 1):
                s = f.L * j / panes
                f.rect(wb, max(0.0, s - 0.06), min(f.L, s + 0.06), z, z + ht - 0.25, 0.03, LFRAME)
        ubox(wb, cu - half - 0.05, cu + half + 0.05, cv - half - 0.05, cv + half + 0.05, z + ht - 0.02, z + ht + 0.12, LFRAME, sides="")
        z += ht

# the centre bay: doors under the canopy, the glazing band over it, three cross windows
cbf = face_of("cb", 2)                                  # +v, s from u 8.6 towards -5.8


def s_cb(u):
    return 8.6 - u


window(cbf, s_cb(7.6), s_cb(-4.8), FL + 0.0, FL + 4.4, cols=8, rows=2)
window(cbf, s_cb(7.3), s_cb(-4.5), FL + 7.6, FL + 9.9, cols=9, rows=2)
for du in (-4.4, 0.0, 4.4):
    sc = s_cb(U0 + du)
    window(cbf, sc - 0.45, sc + 0.45, FL + 10.7, FL + 13.3, cols=1, rows=3)
    window(cbf, sc - 1.25, sc - 0.45, FL + 11.55, FL + 12.45, cols=1, rows=1, fr=0.0)
    window(cbf, sc + 0.45, sc + 1.25, FL + 11.55, FL + 12.45, cols=1, rows=1, fr=0.0)

# the canopy: a deep slab on square columns over the drive, a fascia round its three sides, a slatted soffit
CU0, CU1, CV0, CV1 = -5.8, 8.6, 46.5, 62.5
CZ0, CZ1 = FL + 5.4, FL + 7.2
ubox(wb, CU0, CU1, CV0, CV1, CZ0, CZ1, WALL, top=False, sides="+u+v-u")
ubox(wb, CU0, CU1, CV0, CV1, CZ1 - 0.01, CZ1, R_DARK, sides="")
quad(wb, (CU0 + 0.3, CV0, CZ0 + 0.3), (CU1 - 0.3, CV0, CZ0 + 0.3), (CU1 - 0.3, CV1 - 0.3, CZ0 + 0.3), (CU0 + 0.3, CV1 - 0.3, CZ0 + 0.3), SOFFIT)
for (a, c) in (((CU0 + 0.3, CV1 - 0.3), (CU1 - 0.3, CV1 - 0.3)), ((CU1 - 0.3, CV1 - 0.3), (CU1 - 0.3, CV0)), ((CU0 + 0.3, CV0), (CU0 + 0.3, CV1 - 0.3))):
    f = Face(a, c)
    f.rect(wb, 0.0, f.L, CZ0, CZ0 + 0.3, 0.0, WALL)     # the fascia's inner lip, down to the soffit
quad(wb, (CU0, CV1, CZ0), (CU1, CV1, CZ0), (CU1, CV1 - 0.3, CZ0), (CU0, CV1 - 0.3, CZ0), WALL)
quad(wb, (CU0, CV0, CZ0), (CU0, CV1, CZ0), (CU0 + 0.3, CV1, CZ0), (CU0 + 0.3, CV0, CZ0), WALL)
quad(wb, (CU1 - 0.3, CV0, CZ0), (CU1 - 0.3, CV1, CZ0), (CU1, CV1, CZ0), (CU1, CV0, CZ0), WALL)
# the columns: two broad piers at the front corners, two more by the doors; painted in the national colours by 2024
for (cu, cv, w, painted) in ((CU0 + 0.9, CV1 - 0.9, 1.2, True), (CU1 - 0.9, CV1 - 0.9, 1.2, True), (-3.4, 50.0, 0.8, False), (6.2, 50.0, 0.8, False)):
    if painted:
        for j, m in enumerate((RED, GOLD, GREEN)):
            ubox(wb, cu - w / 2, cu + w / 2, cv - w / 2, cv + w / 2, FL + j * (CZ0 - FL) / 3, FL + (j + 1) * (CZ0 - FL) / 3, m, top=False)
    else:
        ubox(wb, cu - w / 2, cu + w / 2, cv - w / 2, cv + w / 2, FL, CZ0, WALL, top=False)

# ================================================================================================ the facades
# Face indices: 0 the -v edge, 1 +u, 2 +v, 3 -u. Windows by the photos where there are any, else in the same rhythm.
def runs_of(name, k):
    return WALLS[(name, k)][1]


def groups(f, s0, s1, n, w, z0, z1, cols=2, rows=2):
    """n windows w wide, evenly along s0..s1."""
    if n <= 0:
        return
    step = (s1 - s0) / n
    for j in range(n):
        m = s0 + step * (j + 0.5)
        window(f, m - w / 2, m + w / 2, z0, z1, cols=cols, rows=rows)


def two_storey(f, s0, s1, every=3.0, upper=8.0):
    """A two-storey block's face (the east wing's, seen from Castle Road): a row of tall single windows on the ground
    floor, a few groups of two by two panes on the upper one, the band over them."""
    n = max(1, int((s1 - s0 - 1.0) / every))
    groups(f, s0 + 0.5, s1 - 0.5, n, 1.2, FL + 0.9, FL + 3.5, cols=1, rows=2)
    m = int((s1 - s0) / upper)
    groups(f, s0 + 0.5, s1 - 0.5, m, 2.4, FL + 4.7, FL + 7.1)


def glazed_ground(f, s0, s1):
    """The ground floor glazed between piers, behind a portico."""
    n = max(1, round((s1 - s0) / 5.6))
    step = (s1 - s0) / n
    for j in range(n):
        window(f, s0 + step * j + 0.45, s0 + step * (j + 1) - 0.45, FL + 0.1, FL + 3.6, cols=3, rows=2)


def stair_windows(f, s0, z0, steps=3, w=2.2, dz=1.7, ds=2.4, sign=1):
    """The foyer's stair windows: two by two panes stepping up along the face."""
    for j in range(steps):
        s = s0 + sign * ds * j
        window(f, min(s, s + sign * w), max(s, s + sign * w), z0 + dz * j, z0 + dz * j + 2.3)


# the foyer's front faces, behind the porticoes (Fkoku's photo of the west one, the Castle Road view of the east one):
# the ground floor glazed; by the tower two columns of windows under and over the band, the second set higher (the
# stair); at the outer end a top-floor ribbon of two rows of six panes. s runs from the tower on the west face (fyw)
# and from the outer corner on the east one (fye).
for name, k in (("fyw", 2), ("fye", 2)):
    f = face_of(name, k)
    for sa, sb, zf in runs_of(name, k):
        if sb - sa < 2:
            continue
        L = sb - sa
        at = (lambda s: sa + s) if name == "fyw" else (lambda s: sb - s)       # metres from the tower

        def win(s0, s1, z0, z1, cols=2, rows=2):
            a_, b_ = sorted((at(s0), at(s1)))
            window(f, a_, b_, z0, z1, cols=cols, rows=rows)
        glazed_ground(f, sa + 0.3, sb - 0.3)
        win(1.0, 3.2, FL + 5.0, FL + 7.6)
        win(1.0, 3.2, FL + 9.1, FL + 11.2)
        win(3.8, 6.0, FL + 5.7, FL + 7.6)
        win(3.8, 6.0, FL + 9.1, FL + 11.8)
        win(L - 8.4, L - 0.9, FL + 11.9, FL + 13.8, cols=6, rows=2)
        if name == "fye":
            win(L - 6.6, L - 1.4, FL + 4.6, FL + 7.4, cols=4, rows=2)
# the foyer's ends: the ground floor glazed behind the porticoes' side arms, a column of windows by the front corner,
# two more groups along
for name, k in (("fyw", 3), ("fye", 1)):
    f = face_of(name, k)
    for sa, sb, zf in runs_of(name, k):
        if sb - sa < 2:
            continue
        L = sb - sa
        at = (lambda s: sa + s) if name == "fyw" else (lambda s: sb - s)       # metres from the front corner
        glazed_ground(f, sa + 0.3, sb - 0.3)
        for (s0, s1) in ((1.0, 3.2), (L - 6.0, L - 3.8)):
            a_, b_ = sorted((at(s0), at(s1)))
            window(f, a_, b_, FL + 4.6, FL + 7.4)
            window(f, a_, b_, FL + 9.1, FL + 11.9)
        a_, b_ = sorted((at(L / 2 - 2.4), at(L / 2 + 2.4)))
        window(f, a_, b_, FL + 11.9, FL + 13.8, cols=4, rows=2)

# the front block's sides behind the towers and the towers' backs over the roofs: plain tile (slots on the towers)
# the wings and rear blocks: two storeys of windows on every long exposed face
for name in ("ww", "wr1", "wr2", "rw0", "sww", "ew", "er1", "er2", "re0", "swe", "anx"):
    for k in range(4):
        f, runs = WALLS[(name, k)]
        for sa, sb, zf in runs:
            if sb - sa < 3.5 or zf > FL + 1.0:
                continue
            if name == "anx":
                groups(f, sa + 0.5, sb - 0.5, max(1, int((sb - sa) / 4.0)), 2.6, FL + 0.2, FL + 3.4, cols=2, rows=1)
                continue
            two_storey(f, sa, sb, upper=99.0 if (name, k) in (("ew", 2), ("ww", 2)) else 8.0)

# the terraces' risers and the hall's walls over the roofs: ribbons of windows (the east side's stepping ribbons)
for (name, k), (f, runs) in WALLS.items():
    if not (name.startswith(("w0", "w1", "w2", "e0", "e1", "e2")) or name == "hall"):
        continue
    for sa, sb, zf in runs:
        top = FL + BY[name][5]
        if zf < FL + 7.0 or sb - sa < 2.0:
            continue
        z0, z1 = zf + 0.5, min(top - 0.35, zf + 1.6)
        if z1 - z0 < 0.6:
            continue
        ribbon(f, sa + 0.4, sb - 0.4, z0, z1)

# the rear towers: a narrow slot on their outer faces; stepped tops in two tiers
for name, ks in (("rt1", (3,)), ("rt2", (1,)), ("rt3", (0, 3)), ("rt4", (0, 1))):
    _, u0, u1, v0, v1, h, *_ = BY[name]
    for k in ks:
        f, runs = WALLS[(name, k)]
        if runs:
            m = f.L / 2
            window(f, m - 0.6, m + 0.6, max(runs[0][2], FL) + 1.0, FL + h - 1.4, cols=1, rows=8)
    cu, cv = (u0 + u1) / 2, (v0 + v1) / 2
    z = FL + h
    for half, ht in ((2.3, 1.4), (1.2, 1.0)):
        ubox(wb, cu - half, cu + half, cv - half, cv + half, z - 0.4, z + ht - 0.15, WALL, top=False)
        ubox(wb, cu - half - 0.08, cu + half + 0.08, cv - half - 0.08, cv + half + 0.08, z + ht - 0.15, z + ht + 0.05, COPE, bottom=True)
        z += ht

# the rear: the lower storey open on the service court (the building's walls run down to the court's ground)
for name, k in (("sww", 0), ("swe", 0), ("rt3", 0), ("rt4", 0), ("rc", 0)):
    f, runs = WALLS[(name, k)]
    for sa, sb, zf in runs:
        n = max(1, int((sb - sa) / 5.0))
        groups(f, sa + 0.5, sb - 0.5, n, 3.2, FL - 4.0, FL - 0.8, cols=2, rows=1)

# ================================================================================================ the porticoes
PB0, PB1, PW = FL + 4.2, FL + 5.0, 0.8                 # beams' soffit and top; columns and beams this wide


def beam(u0, v0, u1, v1):
    """A beam from (u0, v0) to (u1, v1), axis-aligned."""
    if abs(v1 - v0) < 1e-6:
        ubox(wb, min(u0, u1) - PW / 2, max(u0, u1) + PW / 2, v0 - PW / 2, v0 + PW / 2, PB0, PB1, WALL, bottom=True)
    else:
        ubox(wb, u0 - PW / 2, u0 + PW / 2, min(v0, v1) - PW / 2, max(v0, v1) + PW / 2, PB0, PB1, WALL, bottom=True)


def column(u, v):
    ubox(wb, u - PW / 2, u + PW / 2, v - PW / 2, v + PW / 2, FL, PB0, WALL, top=False)


def portico_l(sign, ue, uf, uo, vb, vi, vo):
    """An L of frames round a front corner of the foyer: along its front (from the front block at uf to beyond its end,
    uo) between its face (v 34.5) and vo, and down its end face (ue) to vb. sign: -1 west, +1 east."""
    # the front arm: two beams along it, cross beams back to the face every ~5.6 m
    span = abs(uo - uf)
    n = max(1, round(span / 5.6))
    us = [uf + (uo - uf) * j / n for j in range(n + 1)]
    beam(uf, vo, uo, vo)
    beam(uf, vi, uo, vi)
    for u in us:
        beam(u, 34.5, u, vo)
    for u in us[1:]:
        column(u, vo)
    # the side arm: an outer beam down the end, cross beams back to the end face
    beam(uo, vo, uo, vb)
    m = max(1, round((vo - vb) / 5.6))
    for j in range(1, m + 1):
        v = vo - (vo - vb) * j / m
        beam(uo, v, ue, v)
        column(uo, v)


portico_l(-1, -29.6, -13.0, -35.6, 18.6, 37.6, 40.9)
portico_l(1, 28.3, 15.8, 37.3, 19.6, 37.6, 40.9)
# the small frames at the rear corners, against the rear blocks: beams on their two open sides and across the middle
for (uo, vo, ui, vi) in ((-34.8, -46.8, -28.3, -40.1), (35.4, -45.6, 29.5, -39.0)):
    um = (uo + ui) / 2
    beam(uo, vo, uo, vi)
    beam(uo, vo, ui, vo)
    beam(um, vo, um, vi)
    for (cu, cv) in ((uo, vo), (um, vo), (uo, (vo + vi) / 2)):
        column(cu, cv)

# ================================================================================================ the terrace
# The building stands on a paved terrace at FL with grass banks down to the drives round it; at the back, between the
# rear projections, the service court is at the ground's level. At the front, between the two ramps, the raised drive
# under the canopy, the grand stair and the star beds come down to the forecourt.
TU0, TU1, TV0, TV1 = -56.0, 56.0, -50.0, 56.0
FR0, FR1, FV = -21.0, 24.0, 62.5                       # the front's raised drive between the ramps, to v FV
terrace = [(TU0, TV0), (-28.3, TV0), (-28.3, -46.8), (-13.0, -46.8), (-13.0, -40.1), (14.15, -40.1), (14.15, -46.0),
           (29.5, -46.0), (29.5, TV0), (TU1, TV0), (TU1, TV1), (FR1, TV1), (FR1, FV), (FR0, FV), (FR0, TV1), (TU0, TV1)]
foot = [(-42.75, -40.1), (-28.3, -40.1), (-28.3, -46.8), (-13.0, -46.8), (-13.0, -40.1), (14.15, -40.1), (14.15, -46.0),
        (29.5, -46.0), (29.5, -39.0), (45.25, -39.0), (45.25, -9.8), (35.6, -9.8), (35.6, -2.5), (46.05, -2.5),
        (46.05, 19.55), (28.3, 19.55), (28.3, 34.5), (15.8, 34.5), (15.8, 48.5), (8.6, 48.5), (8.6, 46.5), (-5.8, 46.5),
        (-5.8, 48.5), (-13.0, 48.5), (-13.0, 34.5), (-29.6, 34.5), (-29.6, 18.1), (-45.7, 18.1), (-45.7, -3.5),
        (-36.75, -3.5), (-36.75, -11.35), (-42.75, -11.35), (-42.75, -18.3), (-50.8, -18.3), (-50.8, -26.4), (-42.75, -26.4)]


def inside(ring, u, v):
    c = False
    n = len(ring)
    for i in range(n):
        (u1, v1), (u2, v2) = ring[i], ring[(i + 1) % n]
        if (v1 > v) != (v2 > v) and u < u1 + (v - v1) * (u2 - u1) / (v2 - v1):
            c = not c
    return c


# the drive under the canopy and to the ramps' heads, the car parks north-east and south-east: asphalt
ASPHALT = [(FR0, FR1, 50.0, 58.0), (FR0, -14.0, 58.0, FV), (17.0, FR1, 58.0, FV), (15.8, TU1, 41.6, TV1), (46.6, TU1, -14.0, 41.6)]
xs = sorted({u for r in (terrace, foot) for u, _ in r} | {u for a in ASPHALT for u in a[:2]} | {CU0, CU1, -14.0, 17.0})
ys = sorted({v for r in (terrace, foot) for _, v in r} | {v for a in ASPHALT for v in a[2:]} | {CV0, CV1})


def ground_mat(mu, mv):
    if CU0 < mu < CU1 and CV0 < mv < FV and not (50.0 < mv < 58.0):
        return STEP                                    # tiles by the doors and at the stair's head
    return ASPH if any(a0 < mu < a1 and b0 < mv < b1 for a0, a1, b0, b1 in ASPHALT) else PAVE


for va, vb in zip(ys, ys[1:]):
    run = None                                         # cells along a row with one material make one quad
    for ua, ub in zip(xs, xs[1:]):
        mu, mv = (ua + ub) / 2, (va + vb) / 2
        mat = ground_mat(mu, mv) if inside(terrace, mu, mv) and not inside(foot, mu, mv) else None
        if run and run[2] is mat and abs(run[1] - ua) < 1e-6:
            run = (run[0], ub, mat)
            continue
        if run and run[2] is not None:
            quad(wb, (run[0], va, FL), (run[1], va, FL), (run[1], vb, FL), (run[0], vb, FL), run[2])
        run = (ua, ub, mat)
    if run and run[2] is not None:
        quad(wb, (run[0], va, FL), (run[1], va, FL), (run[1], vb, FL), (run[0], vb, FL), run[2])

RUN = (FL - ZB) * 1.8                                   # the banks fall 1 in 1.8 to ZB


def bank(a, c, ext_a=1, ext_b=1):
    """A bank along the terrace's edge a -> c (outside on the right), from FL at the edge down to ZB, its ends splayed
    to meet the next bank at a corner: 1 at an outer corner, -1 at an inner one, 0 square; a kerb along its top."""
    f = Face(a, c)
    ea = -RUN * ext_a
    eb = f.L + RUN * ext_b
    wb.quad(f.p(0.0, 0.0, FL), f.p(ea, RUN, ZB), f.p(eb, RUN, ZB), f.p(f.L, 0.0, FL), LAWN)
    f.rect(wb, 0.0, f.L, FL - 0.3, FL + 0.12, 0.02, KERB)
    wb.quad(f.p(0.0, 0.02, FL + 0.12), f.p(f.L, 0.02, FL + 0.12), f.p(f.L, -0.28, FL + 0.12), f.p(0.0, -0.28, FL + 0.12), KERB)


bank((TU0, TV1), (TU0, TV0))                                       # north-west
bank((TU0, TV0), (-28.3, TV0), ext_b=0)                            # south-west, either side of the service court
bank((29.5, TV0), (TU1, TV0), ext_a=0)
bank((TU1, TV0), (TU1, TV1))                                       # south-east
bank((TU1, TV1), (FR1, TV1))                                       # the front, either side of the ramps (their
bank((FR0, TV1), (TU0, TV1))                                       # splayed ends run in under the ramps)
for a, c in (((-28.3, TV0), (-28.3, -46.8)), ((29.5, -46.0), (29.5, TV0))):
    f = Face(a, c)
    f.rect(wb, 0.0, f.L, ZB, FL + 0.12, 0.0, WALL)                  # retaining walls at the court's sides

# the grand stair: 14 risers from the canopy's platform down to the forecourt, between sloping cheek walls
SV1, NST, RISE = 74.5, 14, 0.15
for k in range(NST):
    va = FV + (SV1 - FV) * k / NST
    vb = FV + (SV1 - FV) * (k + 1) / NST
    zt = FL - RISE * k
    quad(wb, (CU0, va, zt), (CU1, va, zt), (CU1, va, zt - RISE), (CU0, va, zt - RISE), STEP)       # the riser
    quad(wb, (CU0, va, zt - RISE), (CU1, va, zt - RISE), (CU1, vb, zt - RISE), (CU0, vb, zt - RISE), STEP)  # the tread
ZF = FL - RISE * NST                                     # the forecourt at the stair's foot
quad(wb, (CU0, SV1, ZF), (CU1, SV1, ZF), (CU1, SV1, ZB), (CU0, SV1, ZB), STEP)
for (u0, u1) in ((CU0 - 1.0, CU0), (CU1, CU1 + 1.0)):
    # the cheek: a sloping tiled parapet, its foot splayed out
    pts = [(FV, FL + 0.95), (SV1, ZF + 0.55), (SV1 + 1.2, ZF + 0.15)]
    for (va, za), (vb, zb) in zip(pts, pts[1:]):
        quad(wb, (u0, va, za), (u1, va, za), (u1, vb, zb), (u0, vb, zb), WALL)
        for uu in (u0, u1):
            quad(wb, (uu, va, ZB), (uu, vb, ZB), (uu, vb, zb), (uu, va, za), WALL)

# the ramps either side, down from the raised drive to the forecourt's loop, and the star beds between them and the
# stair's cheeks: lawns falling with the stair
RV1 = 79.5


def zr(v):
    return FL - (FL - (ZF - 0.2)) * min(1.0, (v - FV) / (RV1 - FV))


for (u0, u1) in ((FR0, -14.0), (17.0, FR1)):
    quad(wb, (u0, FV, FL), (u1, FV, FL), (u1, RV1, zr(RV1)), (u0, RV1, zr(RV1)), ASPH)
    for uu in (u0, u1):
        quad(wb, (uu, FV, ZB), (uu, RV1, ZB), (uu, RV1, zr(RV1)), (uu, FV, FL), KERB)
# the banks beside the ramps' outer edges, their tops falling with the ramps
for (ue, sgn) in ((FR0, -1), (FR1, 1)):
    vs_ = [TV1, FV, (FV + RV1) / 2, RV1]
    for va, vb in zip(vs_, vs_[1:]):
        za, zb = (FL if va <= FV else zr(va)), (FL if vb <= FV else zr(vb))
        quad(wb, (ue, va, za), (ue + sgn * (za - ZB) * 1.8, va, ZB), (ue + sgn * (zb - ZB) * 1.8, vb, ZB), (ue, vb, zb), LAWN)

for (ui, uo) in ((CU0 - 1.0, -14.0), (CU1 + 1.0, 17.0)):
    # the bed: a lawn falling with the stair, its far end rounded (the drive's loop round it), a star in it
    a0, a1 = min(ui, uo), max(ui, uo)
    zb = ZF - 0.3
    sl = (FL - zb) / (76.0 - FV)
    r = (a1 - a0) / 2
    cu = (a0 + a1) / 2
    vr = 76.0 - r                                      # where the rounding starts
    edge = [(a0, FV), (a1, FV), (a1, vr)] + [(cu + r * math.cos(math.pi * j / 8), vr + r * math.sin(math.pi * j / 8)) for j in range(1, 8)] + [(a0, vr)]
    wb.face([P(u, v, FL - sl * (v - FV)) for u, v in edge], LAWN)
    for (p_, q_) in zip(edge[1:], edge[2:]):       # its edge down to the ground
        wb.face([P(q_[0], q_[1], ZB), P(p_[0], p_[1], ZB), P(p_[0], p_[1], FL - sl * (p_[1] - FV)), P(q_[0], q_[1], FL - sl * (q_[1] - FV))], KERB)
    cv = 68.0
    pts = A.star_points(0.0, 0.0, 3.0, 1.25)
    zc = FL - sl * (cv - FV) + 0.06
    for j in range(10):
        p, q = pts[j], pts[(j + 1) % 10]
        wb.face([P(cu, cv, zc), P(cu + p[0], cv + p[1], zc - sl * p[1]), P(cu + q[0], cv + q[1], zc - sl * q[1])], STAR)

# a flight of steps up the front bank west of the ramps, from the lawn to the terrace (Fkoku's photo)
for k in range(14):
    v0_, v1_ = TV1 + 0.29 * k, TV1 + 0.29 * (k + 1)
    ubox(wb, -27.4, -25.6, v0_, v1_, ZB, FL - 0.16 * k, STEP, sides="+v-u+u")

wb.done()
gb.done()

# ================================================================================================ planting
# the vegetation stage plants nothing inside the site: the palms and trees round the terrace and on the front lawns, from
# the satellite (2026); the trees on the forecourt by Castle Road are OSM's own (they stand)
plants = []
for u in (-62.0, -53.0, -45.0, -39.0):
    plants.append(("palm", *XY(u, 69.0), 0.85))
for u in (45.0, 52.0, 60.0, 68.0, 75.0, 81.0):
    plants.append(("palm", *XY(u, 71.5), 0.85))
for (u, v, s) in ((-42.6, 64.0, 0.5), (-25.0, 64.6, 0.5), (-59.0, 63.0, 0.45), (29.4, 66.6, 0.55), (55.0, 67.4, 0.5),
                  (77.0, 67.4, 0.5), (-57.0, 43.4, 0.75), (61.0, 47.0, 0.8), (67.0, 9.0, 0.85), (35.0, -53.0, 0.5),
                  (-79.0, -41.0, 0.7)):
    plants.append(("tree", *XY(u, v), s))
for v in (38.0, 25.0, 11.0, -3.0, -17.0, -31.0):                    # palms on the west bank (the photospheres)
    plants.append(("palm", *XY(-65.5, v), 0.8))
for u in (-50.0, -44.0, -38.0, -32.0, -24.0):                       # palms along the south-west drive
    plants.append(("palm", *XY(u, -63.5), 0.8))
# beyond the terrace but inside the site's bounds (where the vegetation plants nothing of its own): the trees along the
# forecourt's central drive and its east lawn, on the lawn south-east of the building, by the arena to the west, and
# along the drain's grass strip beyond the south-west drive
for (u, v, sp, sc) in ((-11.0, 104.0, "tree", 0.8), (-11.0, 92.0, "tree", 0.75), (11.0, 106.0, "tree", 0.8),
                       (11.0, 92.0, "tree", 0.75), (35.0, 112.0, "tree", 1.0), (97.0, -22.0, "tree", 0.8),
                       (-87.0, 52.0, "small", 0.6), (-40.0, -86.0, "small", 0.6), (-20.0, -88.0, "tree", 0.6),
                       (0.0, -92.0, "tree", 0.65), (20.0, -84.0, "small", 0.6), (35.0, -86.0, "tree", 0.6)):
    plants.append((sp, *XY(u, v), sc))
A.write_plants("aicc", S, plants)
A.export("aicc")
