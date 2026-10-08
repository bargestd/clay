"""Accra Sports Stadium (Ohene Djan Stadium), Accra (1952, renovated 2008).

Reference (looked at only; docs/hero/landmarks/notes.md): Wikimedia Commons "Ohene Djan Sports Stadium, Accra.jpg"
(panorama from the main stand), "Accra Sports Stadium, Ghana.jpg" (the covered main stand), and the stadium seen behind
the Black Star Gate in "Black stars square.jpg". A horseshoe bowl of two tiers, yellow seats below and red above with
blue accent blocks, a concourse between pitch and stands; the outer wall in pale concrete with a dark band; a covered
main stand closing the west side under a cantilevered roof; four floodlight masts. Outlines from OSM
(blender/sites/sports-stadium.json): the horseshoe way/169866131 and the main stand way/169866120.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("sports-stadium")

YELLOW = A.op("render", "#e3b419", rough=0.55, wear=0.25)
RED = A.op("render", "#b9473c", rough=0.6, wear=0.3)
BLUE = A.op("render", "#2d5e9e", rough=0.55, wear=0.25)
CONC = A.op("concrete", "#c9c5bc", rough=0.9, wear=0.45)
CONC_DARK = A.op("concrete", "#7b7a76", rough=0.9, wear=0.4)
WALL = A.op("render", "#e3e0d8", rough=0.85, wear=0.45)
ROOF = A.op("metal", "#e9e9e6", rough=0.45, metal=0.5)
ROOF_UNDER = A.op("acp", "#3e7d4a", rough=0.6, metal=0.2)
STEEL = A.op("metal", "#9da1a5", rough=0.45, metal=0.85)
LAMP = A.op("metal", "#2b2d30", rough=0.5, metal=0.6)
GRASS_A = A.op("render", "#3d6a2f", rough=0.95, wear=0.15)
GRASS_B = A.op("render", "#477834", rough=0.95, wear=0.15)
SURROUND = A.op("render", "#3a5f31", rough=0.95, wear=0.35)
LINE = A.op("render", "#e2e4dc", rough=0.8, wear=0.1)


def resample(chain, n):
    cum = [0.0]
    for i in range(1, len(chain)):
        cum.append(cum[-1] + math.hypot(chain[i][0] - chain[i - 1][0], chain[i][1] - chain[i - 1][1]))
    L = cum[-1]
    out, j = [], 0
    for k in range(n + 1):
        s = L * k / n
        while j < len(cum) - 2 and cum[j + 1] < s:
            j += 1
        t = (s - cum[j]) / ((cum[j + 1] - cum[j]) or 1)
        out.append((chain[j][0] + (chain[j + 1][0] - chain[j][0]) * t, chain[j][1] + (chain[j + 1][1] - chain[j][1]) * t))
    return out


ring = A.outline(S, "w169866131")
# the outline runs: outer north-west end, inner chain (north-west end round the east to the south-west end), outer chain back
pts = [tuple(p) for p in next(f for f in S["features"] if f["id"] == "w169866131")["rings"][0]["outer"]]
i_in0 = 1                                              # (-6, 38)
i_in1 = next(i for i, p in enumerate(pts) if abs(p[0] - 13) < 1 and abs(p[1] + 62) < 1)    # (13, -62)
inner = pts[i_in0:i_in1 + 1]
outer = (pts[i_in1 + 1:] + pts[:1])[::-1]              # north-west end first, like the inner chain
N = 96
inner = resample(inner, N)
outer = resample(outer, N)

b = A.Builder("bowl")
LOW = [(0.0, 1.2), (0.42, 9.0)]                         # lower tier: from the concourse edge to the walkway
UP = [(0.5, 10.5), (1.0, 23.0)]                         # upper tier
for i in range(N):
    p0, p1 = inner[i], inner[i + 1]
    q0, q1 = outer[i], outer[i + 1]
    accent = (i // 8) % 6 == 3
    for (t0, z0), (t1, z1), seat in ((LOW[0], LOW[1], YELLOW), (UP[0], UP[1], RED)):
        rows = 14 if seat is YELLOW else 18
        for r in range(rows):
            ta = t0 + (t1 - t0) * r / rows
            tb = t0 + (t1 - t0) * (r + 1) / rows
            za = z0 + (z1 - z0) * r / rows
            zb = z0 + (z1 - z0) * (r + 1) / rows
            A_ = lambda p, q, t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
            a0, a1 = A_(p0, q0, ta), A_(p1, q1, ta)
            c0, c1 = A_(p0, q0, tb), A_(p1, q1, tb)
            m = BLUE if accent else seat
            b.quad((a0[0], a0[1], za), (a1[0], a1[1], za), (a1[0], a1[1], zb), (a0[0], a0[1], zb), m if r % 2 else CONC)   # riser
            b.quad((a0[0], a0[1], zb), (a1[0], a1[1], zb), (c1[0], c1[1], zb), (c0[0], c0[1], zb), m)                     # tread
    # walkway between the tiers, and the back of the bowl
    w0 = (p0[0] + (q0[0] - p0[0]) * 0.42, p0[1] + (q0[1] - p0[1]) * 0.42)
    w1 = (p1[0] + (q1[0] - p1[0]) * 0.42, p1[1] + (q1[1] - p1[1]) * 0.42)
    v0 = (p0[0] + (q0[0] - p0[0]) * 0.5, p0[1] + (q0[1] - p0[1]) * 0.5)
    v1 = (p1[0] + (q1[0] - p1[0]) * 0.5, p1[1] + (q1[1] - p1[1]) * 0.5)
    b.quad((w0[0], w0[1], 9.0), (w1[0], w1[1], 9.0), (v1[0], v1[1], 9.0), (v0[0], v0[1], 9.0), CONC)
    b.quad((v0[0], v0[1], 9.0), (v1[0], v1[1], 9.0), (v1[0], v1[1], 10.5), (v0[0], v0[1], 10.5), CONC_DARK)
    # front wall of the lower tier (pitch side) and the outer wall with its dark band and top rail
    b.quad((p0[0], p0[1], 0.0), (p1[0], p1[1], 0.0), (p1[0], p1[1], 1.2), (p0[0], p0[1], 1.2), WALL)
    b.quad((q1[0], q1[1], -0.5), (q0[0], q0[1], -0.5), (q0[0], q0[1], 14.0), (q1[0], q1[1], 14.0), WALL)
    b.quad((q1[0], q1[1], 14.0), (q0[0], q0[1], 14.0), (q0[0], q0[1], 17.0), (q1[0], q1[1], 17.0), CONC_DARK)
    b.quad((q1[0], q1[1], 17.0), (q0[0], q0[1], 17.0), (q0[0], q0[1], 24.2), (q1[0], q1[1], 24.2), WALL)
    b.quad((q0[0], q0[1], 24.2), (q1[0], q1[1], 24.2), (q1[0], q1[1], 23.0), (q0[0], q0[1], 23.0), WALL)
# end walls of the horseshoe
for p, q in ((inner[0], outer[0]), (inner[-1], outer[-1])):
    b.quad((p[0], p[1], 0.0), (q[0], q[1], 0.0), (q[0], q[1], 24.2), (p[0], p[1], 1.2), WALL)
b.done()

# the covered main stand on the west side, facing the pitch (east)
ms = A.ccw(A.outline(S, "w169866120"))
pitch_c = (46.0, -4.0)
best = None
for i in range(4):
    a, c = ms[i], ms[(i + 1) % 4]
    fr, l = A.frame_of(a, c)
    (ox, oy), tt, nn = fr
    mid = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
    if l > 60 and (pitch_c[0] - mid[0]) * nn[0] + (pitch_c[1] - mid[1]) * nn[1] > 0:
        best = (fr, l)
fr, L = best
(ox, oy), tt, nn = fr
depth = 36.0
back = ((ox - nn[0] * depth, oy - nn[1] * depth), tt, nn)
m = A.Builder("main_stand")
rows = 30
for r in range(rows):
    d1 = depth - 3 - r * (depth - 8) / rows
    d0 = d1 - (depth - 8) / rows
    m.obox(back, 0.5, L - 0.5, d0, d1, 0, 1.5 + r * 0.62, YELLOW if r < 14 else RED)
m.obox(back, 0, L, 0, 5, 0, 22, WALL)                                      # the back block (boxes, offices)
for e in (0.0, L - 0.6):
    m.obox(back, e, e + 0.6, 0, depth - 3, 0, 20, WALL)
# roof: a deep cantilever from the back, green underside, white top, on raked steel struts
m.obox(back, -1.0, L + 1.0, 0, depth + 4, 26.0, 27.2, ROOF, skip_bottom=False)
m.obox(back, -1.0, L + 1.0, 0, depth + 4, 25.94, 26.0, ROOF_UNDER, skip_bottom=False)
for k in range(9):
    s = 2 + k * (L - 4) / 8
    m.obox(back, s - 0.35, s + 0.35, 1.0, 2.0, 0, 26.0, STEEL)
m.done()

# floodlight masts at the four corners of the bowl
fl = A.Builder("floodlights")
corners = [outer[0], outer[N // 3], outer[2 * N // 3], outer[-1]]
cx = sum(p[0] for p in outer) / len(outer)
cy = sum(p[1] for p in outer) / len(outer)
for p in corners:
    dx, dy = p[0] - cx, p[1] - cy
    dl = math.hypot(dx, dy) or 1
    x, y = p[0] + dx / dl * 6, p[1] + dy / dl * 6
    fl.sweep([(x, y, 0.0), (x, y, 48.0)], [(-0.7, -0.7), (0.7, -0.7), (0.7, 0.7), (-0.7, 0.7)], STEEL)
    fr2 = ((x, y), (-dy / dl, dx / dl), (-dx / dl, -dy / dl))
    fl.obox(fr2, -4.0, 4.0, -0.6, 0.6, 46.0, 51.0, LAMP)
fl.done()

# the pitch (way/169866140): mowing bands across it and the markings, a grid fine enough to follow the terrain
pc = [tuple(p) for p in next(f for f in S["features"] if f["id"] == "w169866140")["rings"][0]["outer"]]
o = pc[1]                                                          # south-west corner
ux, uy = pc[0][0] - o[0], pc[0][1] - o[1]
PL = math.hypot(ux, uy)
ux, uy = ux / PL, uy / PL                                          # along the touchline (north-north-west)
vx, vy = uy, -ux                                                   # across, towards the east touchline
if (pc[2][0] - o[0]) * vx + (pc[2][1] - o[1]) * vy < 0:
    vx, vy = -vx, -vy
PW = abs((pc[2][0] - o[0]) * vx + (pc[2][1] - o[1]) * vy)
P2 = lambda s, t, z: (o[0] + ux * s + vx * t, o[1] + uy * s + vy * t, z)
pg = A.Builder("drape_pitch")
NS, NT = 20, 10
for i in range(NS):
    for j in range(NT):
        s0, s1 = PL * i / NS, PL * (i + 1) / NS
        t0, t1 = PW * j / NT, PW * (j + 1) / NT
        pg.quad(P2(s0, t0, 0.06), P2(s0, t1, 0.06), P2(s1, t1, 0.06), P2(s1, t0, 0.06), GRASS_A if i % 2 else GRASS_B)
pg.done()

# the grass surround inside the bowl (the inner edge of the horseshoe, closed along the main stand), in 5 m cells; cells
# straddling the edge run on under the lower tier, behind its front wall
def inside(x, y, poly):
    c = False
    for k in range(len(poly)):
        (x0, y0), (x1, y1) = poly[k], poly[k - 1]
        if (y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0):
            c = not c
    return c


bowl_in = inner[:]
su = A.Builder("drape_surround")
xs = [p[0] for p in bowl_in]
ys = [p[1] for p in bowl_in]
C = 5.0
x = min(xs)
while x < max(xs):
    y = min(ys)
    while y < max(ys):
        if any(inside(x + a, y + c, bowl_in) for a in (0, C) for c in (0, C)):
            su.quad((x, y, 0.03), (x + C, y, 0.03), (x + C, y + C, 0.03), (x, y + C, 0.03), SURROUND)
        y += C
    x += C
su.done()

ln = A.Builder("drape_lines")
FL, FW = 105.0, 68.0
s_off, t_off = (PL - FL) / 2, (PW - FW) / 2
LW = 0.22


def seg(a, c, steps=None):
    (s0, t0), (s1, t1) = a, c
    l = math.hypot(s1 - s0, t1 - t0)
    n = steps or max(1, int(l / 6))
    ds, dt = (s1 - s0) / l * LW / 2, (t1 - t0) / l * LW / 2
    for k in range(n):
        a0 = (s0 + (s1 - s0) * k / n, t0 + (t1 - t0) * k / n)
        a1 = (s0 + (s1 - s0) * (k + 1) / n, t0 + (t1 - t0) * (k + 1) / n)
        q = lambda p, sg: P2(s_off + p[0] - dt * sg, t_off + p[1] + ds * sg, 0.1)
        ln.quad(q(a0, 1), q(a0, -1), q(a1, -1), q(a1, 1), LINE)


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
    # the penalty arc outside the box
    ang = math.acos((16.5 - 11.0) / 9.15)
    base = 0.0 if sg == 1 else math.pi
    arc(end + sg * 11.0, FW / 2, 9.15, base - ang, base + ang, 12)
ln.done()

# goals: white posts and crossbar on each goal line
gb = A.Builder("goals")
for end, sg in ((0.0, 1), (FL, -1)):
    for t in (FW / 2 - 3.66, FW / 2 + 3.66):
        x, y, _ = P2(s_off + end, t_off + t, 0)
        gb.sweep([(x, y, 0.0), (x, y, 2.44)], [(-0.06, -0.06), (0.06, -0.06), (0.06, 0.06), (-0.06, 0.06)], LINE)
    a = P2(s_off + end, t_off + FW / 2 - 3.66, 2.44)
    c = P2(s_off + end, t_off + FW / 2 + 3.66, 2.44)
    gb.sweep([a, c], [(-0.06, -0.06), (0.06, -0.06), (0.06, 0.06), (-0.06, 0.06)], LINE)
gb.done()
A.export("sports-stadium")
