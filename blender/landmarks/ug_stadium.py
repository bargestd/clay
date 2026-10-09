"""University of Ghana Sports Stadium, Legon (built for the 2023 African Games).

References (looked at only; docs/hero/legon-hill/notes.md): Wikimedia Commons "UG Stadium 1.jpg" (the track and the
bowl from the south-west bend), "UG Stadium 7.jpg" (the main stand from below), "UG Stadium 13.jpg" (from the main
stand across the bowl), all by Cca Raheem, CC BY 4.0; the satellite for the plan (look only). A
blue eight-lane track round a football pitch; a low bowl of green seats in four stands with openings at the corners;
on the west straight the main stand: red seats on a podium of rooms, two glazed levels of boxes behind them, and a
deep cantilevered roof, dark on top and white underneath with steel ribs; four floodlight masts. Outlines from OSM
(blender/sites/ug-stadium.json): the stadium way/1273337678, the stands ways 1273337670-673, the track relation
8124661, the pitch way/486615513.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("ug-stadium")

GREEN = A.op("render", "#2f7f57", rough=0.55, wear=0.2)
RED = A.op("render", "#bf3a31", rough=0.55, wear=0.2)
CONC = A.op("concrete", "#c9c6bf", rough=0.9, wear=0.4)
CONC_DARK = A.op("concrete", "#8d8b86", rough=0.9, wear=0.4)
WALL = A.op("render", "#ebe8e2", rough=0.85, wear=0.35)
PODIUM = A.op("concrete", "#d7cfc6", rough=0.85, wear=0.35)
ROOF_TOP = A.op("metal", "#34373b", rough=0.5, metal=0.6)
ROOF_UNDER = A.op("acp", "#e9e8e4", rough=0.55, metal=0.2)
STEEL = A.op("metal", "#4a4e53", rough=0.5, metal=0.8)
MAST = A.op("metal", "#a7abaf", rough=0.45, metal=0.85)
LAMP = A.op("metal", "#e8e8e6", rough=0.4, metal=0.4)
DOOR = A.op("metal", "#6f7378", rough=0.5, metal=0.5)
TRACK = A.op("render", "#2f5ea3", rough=0.8, wear=0.15)
TRACK_IN = A.op("render", "#2a5593", rough=0.8, wear=0.15)
GRASS_A = A.op("render", "#4a7d34", rough=0.95, wear=0.15)
GRASS_B = A.op("render", "#538a3a", rough=0.95, wear=0.15)
SURROUND = A.op("render", "#3f6d31", rough=0.95, wear=0.3)
LINE = A.op("render", "#eef0ea", rough=0.8, wear=0.1)
GLASS = A.gl("#2a3a44", 0.45)
BALUSTRADE = A.gl("#9fb3bb", 0.3)

outer_ring = [tuple(p) for p in next(f for f in S["features"] if f["id"] == "w1273337678")["rings"][0]["outer"]]


def ray_poly(theta, poly):
    """Distance from the origin to the polygon along the ray at angle theta (the polygon contains the origin)."""
    dx, dy = math.cos(theta), math.sin(theta)
    best = None
    for i in range(len(poly)):
        (x0, y0), (x1, y1) = poly[i], poly[(i + 1) % len(poly)]
        ex, ey = x1 - x0, y1 - y0
        den = dx * ey - dy * ex
        if abs(den) < 1e-9:
            continue
        t = (x0 * ey - y0 * ex) / den
        u = (x0 * dy - y0 * dx) / den
        if t > 0 and -1e-9 <= u <= 1 + 1e-9 and (best is None or t < best):
            best = t
    return best


def ray_stadium(theta, half_w, half_s):
    """Distance along the ray to a stadium shape: straights x = +-half_w for |y| <= half_s, semicircles beyond."""
    dx, dy = math.cos(theta), math.sin(theta)
    if abs(dx) > 1e-9:
        t = half_w / abs(dx)
        if abs(t * dy) <= half_s:
            return t
    cy = half_s if dy > 0 else -half_s
    # |t d - (0, cy)| = half_w
    b = -2 * dy * cy
    c = cy * cy - half_w * half_w
    return (-b + math.sqrt(b * b - 4 * c)) / 2


# ------------------------------------------------------------------------------------------------ the bowl
N = 192
IN_W, IN_S = 62.0, 32.0                 # the stands' front edge: x = +-62 on the straights, semicircles at the ends
ROW_D, ROW_H, ROWS_MAX, FRONT = 0.85, 0.45, 18, 1.4
b = A.Builder("bowl")
samples = []
for k in range(N + 1):
    th = 2 * math.pi * k / N
    ri, ro = ray_stadium(th, IN_W, IN_S), ray_poly(th, outer_ring)
    samples.append((th, ri, ro))


def P(th, r, z):
    return (r * math.cos(th), r * math.sin(th), z)


def built(k):
    th0, ri0, ro0 = samples[k % N]
    tm = th0 + math.pi / N
    xo, yo = ro0 * math.cos(tm), ro0 * math.sin(tm)
    return not (31.9 < abs(yo) < 44.0 or (abs(yo) <= 31.9 and xo < 0))   # the corner openings, the west straight


for k in range(N):
    th0, ri0, ro0 = samples[k]
    th1, ri1, ro1 = samples[k + 1]
    if not built(k):
        continue
    rows = min(ROWS_MAX, int((min(ro0, ro1) - max(ri0, ri1) - 2.5) / ROW_D))
    top = FRONT + rows * ROW_H
    b.quad(P(th0, ri0, -0.5), P(th1, ri1, -0.5), P(th1, ri1, FRONT), P(th0, ri0, FRONT), WALL)
    for r in range(rows):
        a0, a1 = ri0 + r * ROW_D, ri1 + r * ROW_D
        c0, c1 = a0 + ROW_D, a1 + ROW_D
        za, zb = FRONT + r * ROW_H, FRONT + (r + 1) * ROW_H
        b.quad(P(th0, a0, za), P(th1, a1, za), P(th1, a1, zb), P(th0, a0, zb), CONC)             # riser
        b.quad(P(th0, a0, zb), P(th1, a1, zb), P(th1, c1, zb), P(th0, c0, zb), GREEN if r % 7 else CONC)   # tread (aisle every 7th row)
    # the concourse behind the top row, its parapet, the outer wall
    e0, e1 = ri0 + rows * ROW_D, ri1 + rows * ROW_D
    b.quad(P(th0, e0, top), P(th1, e1, top), P(th1, ro1, top), P(th0, ro0, top), CONC_DARK)
    b.quad(P(th1, ro1, -0.5), P(th0, ro0, -0.5), P(th0, ro0, top + 1.1), P(th1, ro1, top + 1.1), WALL)
    b.quad(P(th0, ro0 - 0.25, top), P(th1, ro1 - 0.25, top), P(th1, ro1 - 0.25, top + 1.1), P(th0, ro0 - 0.25, top + 1.1), WALL)
    b.quad(P(th0, ro0 - 0.25, top + 1.1), P(th1, ro1 - 0.25, top + 1.1), P(th1, ro1, top + 1.1), P(th0, ro0, top + 1.1), WALL)
    # a side wall where the stand ends at a corner opening
    for th, ri, ro, open_ in ((th0, ri0, ro0, not built(k - 1)), (th1, ri1, ro1, not built(k + 1))):
        if open_:
            prof = [P(th, ri, -0.5), P(th, ro, -0.5), P(th, ro, top + 1.1), P(th, ri + rows * ROW_D, top + 1.1), P(th, ri, FRONT + 1.0)]
            b.face(prof if th == th1 else prof[::-1], WALL)
b.done()

# ------------------------------------------------------------------------------------------------ the main stand (west)
# frame: s along the stand (south to north, y), d westwards from the front of the stand (x = -62)
FR = ((-62.0, -32.0), (0.0, 1.0), (-1.0, 0.0))
L = 64.0
m = A.Builder("main_stand")
g = A.Builder("main_stand_glass")
# the podium of rooms under the seats, its front wall with doors
m.obox(FR, 0, L, 0.0, 0.4, -0.5, 4.2, PODIUM)
for k in range(10):
    s = 3.5 + k * (L - 7) / 9
    m.obox(FR, s - 0.6, s + 0.6, -0.04, 0.0, 0.0, 2.4, DOOR)
for k in range(9):
    s = 7.0 + k * (L - 14) / 8
    m.obox(FR, s - 0.45, s + 0.45, 0.4, 2.0, -0.5, 4.2, PODIUM)          # piers
# the red seats: 14 rows on the podium
for r in range(14):
    d0, d1 = 0.4 + r * 0.82, 0.4 + (r + 1) * 0.82
    z0, z1 = 4.5 + r * 0.46, 4.5 + (r + 1) * 0.46
    m.obox(FR, 0.3, L - 0.3, d0, d1, 4.2, z1, RED if r % 6 else CONC)
g.obox(FR, 0.0, L, 0.0, 0.05, 4.2, 5.3, BALUSTRADE)
# the stand building: two glazed levels of boxes above the seats, offices below, white walls
D0, D1 = 12.0, 28.0
m.obox(FR, -1.0, L + 1.0, D0, D1, -0.5, 11.0, WALL)
for z0, z1 in ((11.0, 14.6), (14.6, 18.2)):
    g.obox(FR, 0.5, L - 0.5, D0 - 0.05, D0 + 0.3, z0 + 0.4, z1 - 0.3, GLASS)
    m.obox(FR, -1.0, L + 1.0, D0, D1, z1 - 0.3, z1, WALL, skip_bottom=False)
    for k in range(17):
        s = k * L / 16
        m.obox(FR, s - 0.18, s + 0.18, D0 - 0.1, D0 + 0.4, z0, z1, WALL)
m.obox(FR, -1.0, L + 1.0, D0 + 0.6, D1, 11.0, 18.2, WALL)
# the back (west) facade: rows of windows
for z in (1.2, 4.8, 8.4, 12.0, 15.6):
    for k in range(20):
        s = 2.0 + k * (L - 4) / 19
        g.obox(FR, s - 0.7, s + 0.7, D1, D1 + 0.05, z, z + 1.5, GLASS)
# the roof: a deep cantilever from columns behind the stand, rising slightly towards the pitch
RS0, RS1 = -10.0, L + 10.0
DB, DF = D1 + 2.0, -3.0                  # back and front edges of the roof (d)
ZB, ZF = 23.0, 25.0
rp = lambda s, d, z: (FR[0][0] + FR[1][0] * s + FR[2][0] * d, FR[0][1] + FR[1][1] * s + FR[2][1] * d, z)
zr = lambda d: ZB + (ZF - ZB) * (DB - d) / (DB - DF)
m.quad(rp(RS0, DB, zr(DB) + 0.9), rp(RS1, DB, zr(DB) + 0.9), rp(RS1, DF, zr(DF) + 0.9), rp(RS0, DF, zr(DF) + 0.9), ROOF_TOP)
m.quad(rp(RS0, DF, zr(DF)), rp(RS1, DF, zr(DF)), rp(RS1, DB, zr(DB)), rp(RS0, DB, zr(DB)), ROOF_UNDER)
for d in (DB, DF):
    m.quad(rp(RS0, d, zr(d)), rp(RS1, d, zr(d)), rp(RS1, d, zr(d) + 0.9), rp(RS0, d, zr(d) + 0.9), ROOF_TOP)
for s in (RS0, RS1):
    m.quad(rp(s, DB, zr(DB)), rp(s, DF, zr(DF)), rp(s, DF, zr(DF) + 0.9), rp(s, DB, zr(DB) + 0.9), ROOF_TOP)
# steel ribs under the roof and the columns behind the stand
n_ribs = 13
for k in range(n_ribs):
    s = RS0 + 1.0 + k * (RS1 - RS0 - 2.0) / (n_ribs - 1)
    for j in range(10):
        da, dc = DB - j * (DB - DF) / 10, DB - (j + 1) * (DB - DF) / 10
        depth = 1.6 * (1 - j / 10) + 0.3
        m.quad(rp(s, da, zr(da) - depth), rp(s, dc, zr(dc) - depth + 0.15), rp(s, dc, zr(dc)), rp(s, da, zr(da)), STEEL)
        m.quad(rp(s + 0.01, da, zr(da)), rp(s + 0.01, dc, zr(dc)), rp(s + 0.01, dc, zr(dc) - depth + 0.15), rp(s + 0.01, da, zr(da) - depth), STEEL)
    m.obox(FR, s - 0.4, s + 0.4, DB - 0.8, DB, -0.5, ZB, CONC)
m.done()
g.done()

# ------------------------------------------------------------------------------------------------ floodlights
fl = A.Builder("floodlights")
for x, y in ((-84.0, -40.0), (84.0, -40.0), (84.0, 40.0), (-84.0, 40.0)):
    for (ax, ay) in ((-0.8, -0.8), (0.8, -0.8), (0.8, 0.8), (-0.8, 0.8)):
        fl.sweep([(x + ax * 1.6, y + ay * 1.6, -0.5), (x + ax * 0.6, y + ay * 0.6, 42.0)], [(-0.12, -0.12), (0.12, -0.12), (0.12, 0.12), (-0.12, 0.12)], MAST)
    for z in range(2, 42, 4):
        f = 1.6 - (1.0 * z / 42)
        for i in range(4):
            (ax, ay), (bx, by) = ((-1, -1), (1, -1), (1, 1), (-1, 1))[i], ((-1, -1), (1, -1), (1, 1), (-1, 1))[(i + 1) % 4]
            fl.sweep([(x + ax * f * 0.8, y + ay * f * 0.8, z), (x + bx * f * 0.8, y + by * f * 0.8, z + 2.0)], [(-0.05, -0.05), (0.05, -0.05), (0.05, 0.05), (-0.05, 0.05)], MAST)
    dl = math.hypot(x, y)
    fr2 = ((x, y), (-y / dl, x / dl), (-x / dl, -y / dl))
    fl.obox(fr2, -3.5, 3.5, -0.4, 0.4, 41.5, 45.0, LAMP, skip_bottom=False)
fl.done()

# ------------------------------------------------------------------------------------------------ track, pitch, lines
TX, TY = -1.4, 1.0                       # the track's centre (relation 8124661)
R_IN, HS, LANE, LANES = 36.5, 42.2, 1.22, 8
NT = 96


def stadium_pt(t, r):
    """Point at parameter t (0..1) round a stadium curve of bend radius r about the track centre (straights along y)."""
    per = 4 * HS + 2 * math.pi * r
    s = t * per
    if s < 2 * HS:                                           # east straight, south to north
        return (TX + r, TY - HS + s)
    s -= 2 * HS
    if s < math.pi * r:                                      # north bend, east to west
        a = s / r
        return (TX + r * math.cos(a), TY + HS + r * math.sin(a))
    s -= math.pi * r
    if s < 2 * HS:                                           # west straight, north to south
        return (TX - r, TY + HS - s)
    s -= 2 * HS
    a = math.pi + s / r                                      # south bend, west to east
    return (TX + r * math.cos(a), TY - HS + r * math.sin(a))


tr = A.Builder("drape_track")
R_OUT = R_IN + LANE * LANES
for k in range(NT):
    t0, t1 = k / NT, (k + 1) / NT
    a0, a1 = stadium_pt(t0, R_IN), stadium_pt(t1, R_IN)
    c0, c1 = stadium_pt(t0, R_OUT), stadium_pt(t1, R_OUT)
    tr.quad((a0[0], a0[1], 0.16), (c0[0], c0[1], 0.16), (c1[0], c1[1], 0.16), (a1[0], a1[1], 0.16), TRACK)
# the sprint straight runs on past the south bend on the west side (start lanes)
for j in range(5):
    ya, yb = TY - HS - 21.0 + j * 4.2, TY - HS - 21.0 + (j + 1) * 4.2
    tr.quad((TX - R_OUT, ya, 0.16), (TX - R_IN, ya, 0.16), (TX - R_IN, yb, 0.16), (TX - R_OUT, yb, 0.16), TRACK)
tr.done()
ln = A.Builder("drape_lines")
for j in range(LANES + 1):
    r = R_IN + j * LANE
    for k in range(NT):
        a0, a1 = stadium_pt(k / NT, r), stadium_pt((k + 1) / NT, r)
        b0, b1 = stadium_pt(k / NT, r + 0.06), stadium_pt((k + 1) / NT, r + 0.06)
        ln.quad((a0[0], a0[1], 0.2), (b0[0], b0[1], 0.2), (b1[0], b1[1], 0.2), (a1[0], a1[1], 0.2), LINE)
    ln.quad((TX - r - 0.06, TY - HS - 21.0, 0.2), (TX - r, TY - HS - 21.0, 0.2), (TX - r, TY - HS, 0.2), (TX - r - 0.06, TY - HS, 0.2), LINE)
# the finish line and the start line of the sprint straight
for yy in (TY - HS + 0.0, TY - HS - 20.0):
    ln.quad((TX - R_OUT, yy, 0.2), (TX - R_IN, yy, 0.2), (TX - R_IN, yy + 0.1, 0.2), (TX - R_OUT, yy + 0.1, 0.2), LINE)

# the infield: grass with mowing bands across the football pitch, the surround between track and stands
pg = A.Builder("drape_pitch")
inner_track = [stadium_pt(k / NT, R_IN) for k in range(NT)]
FL, FW = 105.0, 68.0


def inside(x, y, poly):
    c = False
    for k in range(len(poly)):
        (x0, y0), (x1, y1) = poly[k], poly[k - 1]
        if (y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0):
            c = not c
    return c


C = 4.0
y = TY - HS - R_IN
while y < TY + HS + R_IN:
    x = TX - R_IN
    while x < TX + R_IN:
        if any(inside(x + a, y + c, inner_track) for a in (0, C) for c in (0, C)):
            band = int((y - (TY - FL / 2)) // (FL / 14))
            pg.quad((x, y, 0.06), (x + C, y, 0.06), (x + C, y + C, 0.06), (x, y + C, 0.06), GRASS_A if band % 2 else GRASS_B)
        x += C
    y += C
pg.done()
su = A.Builder("drape_surround")
outer_track = [stadium_pt(k / NT, R_OUT) for k in range(NT)]
stand_front = [(ray_stadium(2 * math.pi * k / 96, IN_W, IN_S) * math.cos(2 * math.pi * k / 96),
                ray_stadium(2 * math.pi * k / 96, IN_W, IN_S) * math.sin(2 * math.pi * k / 96)) for k in range(96)]
y = -IN_S - IN_W
while y < IN_S + IN_W:
    x = -IN_W
    while x < IN_W:
        cells = [(x + a, y + c) for a in (0, C) for c in (0, C)]
        if any(inside(px, py, stand_front) for px, py in cells) and not all(inside(px, py, outer_track) for px, py in cells):
            su.quad((x, y, 0.03), (x + C, y, 0.03), (x + C, y + C, 0.03), (x, y + C, 0.03), SURROUND)
        x += C
    y += C
su.done()

# football markings, the pitch along the track's straights
o = (TX - FW / 2, TY - FL / 2)
P2 = lambda s, t, z: (o[0] + t, o[1] + s, z)
LW = 0.22


def seg(a, c, steps=None):
    (s0, t0), (s1, t1) = a, c
    l = math.hypot(s1 - s0, t1 - t0)
    n = steps or max(1, int(l / 6))
    ds, dt = (s1 - s0) / l * LW / 2, (t1 - t0) / l * LW / 2
    for k in range(n):
        a0 = (s0 + (s1 - s0) * k / n, t0 + (t1 - t0) * k / n)
        a1 = (s0 + (s1 - s0) * (k + 1) / n, t0 + (t1 - t0) * (k + 1) / n)
        q = lambda p, sg: P2(p[0] - dt * sg, p[1] + ds * sg, 0.1)
        ln.quad(q(a0, 1), q(a1, 1), q(a1, -1), q(a0, -1), LINE)


def arc(cs, ct, r, a0, a1, n=24):
    pts_ = [(cs + r * math.cos(a0 + (a1 - a0) * k / n), ct + r * math.sin(a0 + (a1 - a0) * k / n)) for k in range(n + 1)]
    for k in range(n):
        seg(pts_[k], pts_[k + 1], 1)


for a, c in (((0, 0), (FL, 0)), ((0, FW), (FL, FW)), ((0, 0), (0, FW)), ((FL, 0), (FL, FW)), ((FL / 2, 0), (FL / 2, FW))):
    seg(a, c)
arc(FL / 2, FW / 2, 9.15, 0, 2 * math.pi, 40)
for end, sg in ((0.0, 1), (FL, -1)):
    for depth, half in ((16.5, 20.16), (5.5, 9.16)):
        seg((end, FW / 2 - half), (end + sg * depth, FW / 2 - half))
        seg((end, FW / 2 + half), (end + sg * depth, FW / 2 + half))
        seg((end + sg * depth, FW / 2 - half), (end + sg * depth, FW / 2 + half))
    ang = math.acos((16.5 - 11.0) / 9.15)
    base = 0.0 if sg == 1 else math.pi
    arc(end + sg * 11.0, FW / 2, 9.15, base - ang, base + ang, 12)
ln.done()

gb = A.Builder("goals")
for end in (0.0, FL):
    for t in (FW / 2 - 3.66, FW / 2 + 3.66):
        x, y, _ = P2(end, t, 0)
        gb.sweep([(x, y, 0.0), (x, y, 2.44)], [(-0.06, -0.06), (0.06, -0.06), (0.06, 0.06), (-0.06, 0.06)], LINE)
    a = P2(end, FW / 2 - 3.66, 2.44)
    c = P2(end, FW / 2 + 3.66, 2.44)
    gb.sweep([a, c], [(-0.06, -0.06), (0.06, -0.06), (0.06, 0.06), (-0.06, 0.06)], LINE)
gb.done()
A.export("ug-stadium")
