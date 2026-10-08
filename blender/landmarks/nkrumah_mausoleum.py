"""Kwame Nkrumah Mausoleum and Memorial Park, Accra (1992).

Reference (looked at only; docs/hero/landmarks/notes.md): Wikimedia Commons "Kwame Nkrumah Memorial Park & Mausoleum.jpg"
(front, with the statue), "Kwame Nkrumah mausoleum - panoramio.jpg" (down the walkway between the pools),
"Kwame Nkrumah Memorial Park & Mausoleum 3.jpg" (oblique, over the reflecting pool). A square tower clad in grey-blue
marble: four corner legs that flare out at the base in concave curves and rise to flat tops, a lower centre between them
with stacked narrow arched openings on every face; a black granite platform; Nkrumah's bronze statue on a stepped
black plinth in front; a moat around it and a long reflecting pool with fountains and bronze figures to the north-west.
Outlines from OSM (blender/sites/nkrumah-mausoleum.json): way/316143864, the water relations 4254180 and 4254181.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402

A.reset()
S = A.site("nkrumah-mausoleum")

MARBLE = A.op("stone", "#a9afb3", rough=0.35, wear=0.25)
MARBLE_DARK = A.op("stone", "#8e959a", rough=0.35, wear=0.25)
OPENING = A.op("stone", "#2a2d30", rough=0.4)
GRANITE = A.op("stone", "#1d1e20", rough=0.3, wear=0.15)
BRONZE = A.op("metal", "#8a6a3c", rough=0.4, metal=0.85)
KERB = A.op("precast", "#e9e6df", rough=0.7, wear=0.4)
KERB_RED = A.op("render", "#9a3a2c", rough=0.7, wear=0.3)
PAVING = A.op("concrete", "#c9b9a2", rough=0.85, wear=0.4)
WATER = A.gl("#3fb2c4", 0.25)


def feat(fid):
    for f in S["features"]:
        if f["id"] == fid:
            return f
    raise KeyError(fid)


# the tower's frame from its footprint: a square turned ~55 deg, front facing the pool to the north-west
fp = A.outline(S, "w316143864")
ex = (0.57, -0.82)                       # along the south-west face
ey = (0.82, 0.57)                        # towards the north-east face
front = (-0.82, -0.57)                   # wait: the pool lies to the north-west: the front faces -ex rotated; computed below
cx = sum(p[0] for p in fp) / len(fp)
cy = sum(p[1] for p in fp) / len(fp)
pool_c = (-45.0, 55.0)
# pick the axis pointing most towards the pool as the front
cands = [(ex, "ex"), ((-ex[0], -ex[1]), "-ex"), (ey, "ey"), ((-ey[0], -ey[1]), "-ey")]
front = max(cands, key=lambda c: c[0][0] * (pool_c[0] - cx) + c[0][1] * (pool_c[1] - cy))[0]
side = (front[1], -front[0])


def P(u, v, z=0.0):
    """u along the front face, v towards the front."""
    return (cx + side[0] * u + front[0] * v, cy + side[1] * u + front[1] * v, z)


b = A.Builder("mausoleum")
# platform and steps
b.prism([P(-9.5, -9.5)[:2], P(9.5, -9.5)[:2], P(9.5, 9.5)[:2], P(-9.5, 9.5)[:2]], -0.5, 0.8, GRANITE, top_mat=GRANITE)
b.prism([P(-4.5, 9.5)[:2], P(4.5, 9.5)[:2], P(4.5, 12.5)[:2], P(-4.5, 12.5)[:2]], -0.5, 0.4, GRANITE, top_mat=GRANITE)

H, LEG, TOP, FLARE, FLARE_H = 6.6, 3.0, 18.5, 2.3, 9.0
Z0 = 0.8


def leg_ring(z, su, sv):
    w_out = H + FLARE * max(0.0, 1 - (z - Z0) / FLARE_H) ** 2
    a, c = H - LEG, w_out
    corners = [(a, a), (c, a), (c, c), (a, c)]
    pts = [P(su * u, sv * v, z) for u, v in corners]
    if su * sv < 0:
        pts = pts[::-1]
    return pts


for su in (-1, 1):
    for sv in (-1, 1):
        zs = [Z0 + (FLARE_H) * k / 6 for k in range(7)] + [TOP]
        rings = [leg_ring(z, su, sv) for z in zs]
        b.loft(rings, MARBLE)
        b.face(rings[-1], MARBLE)
# the core between the legs, lower than the legs' tops, with a stepped crown
core = H - LEG + 0.01
b.prism([P(-core, -core)[:2], P(core, -core)[:2], P(core, core)[:2], P(-core, core)[:2]], Z0, 14.5, MARBLE_DARK, top_mat=MARBLE)
b.prism([P(-core + 0.8, -core + 0.8)[:2], P(core - 0.8, -core + 0.8)[:2], P(core - 0.8, core - 0.8)[:2], P(-core + 0.8, core - 0.8)[:2]], 14.5, 16.0, MARBLE, top_mat=MARBLE)


def arch(u0, u1, z0, z1, axis_u, axis_v, d):
    """Dark arched opening on a face: rectangle u0..u1, z0..z1 with a semicircular head, at offset d along axis_v."""
    r = (u1 - u0) / 2
    pts = [(u0, z0), (u1, z0)]
    for k in range(9):
        a = math.pi * k / 8
        pts.append((u0 + r + r * math.cos(a), z1 - r + r * math.sin(a)))
    pts.append((u0, z0))
    pts = pts[:-1]
    return [(cx + axis_u[0] * u + axis_v[0] * d, cy + axis_u[1] * u + axis_v[1] * d, z) for u, z in pts]


# stacked arched openings on all four faces of the core: two narrow ones side by side, two tiers
for fdir in (front, (-front[0], -front[1]), side, (-side[0], -side[1])):
    udir = (fdir[1], -fdir[0])
    for z0, z1 in ((2.4, 7.6), (8.6, 13.2)):
        for u0, u1 in ((-2.6, -0.5), (0.5, 2.6)):
            b.face(arch(u0, u1, z0, z1, udir, fdir, core + 0.03), OPENING)
b.done()

# Nkrumah's statue in front: stepped black plinth, bronze figure with the raised right arm (simplified)
st = A.Builder("statue")
st.prism([P(-1.6, 6.5)[:2], P(1.6, 6.5)[:2], P(1.6, 9.0)[:2], P(-1.6, 9.0)[:2]], Z0, Z0 + 1.6, GRANITE, top_mat=GRANITE)
st.prism([P(-1.0, 6.9)[:2], P(1.0, 6.9)[:2], P(1.0, 8.6)[:2], P(-1.0, 8.6)[:2]], Z0 + 1.6, Z0 + 3.2, GRANITE, top_mat=GRANITE)
zb = Z0 + 3.2
st.loft([[P(-0.6, 7.3, zb), P(0.6, 7.3, zb), P(0.6, 8.2, zb), P(-0.6, 8.2, zb)],
         [P(-0.45, 7.45, zb + 2.2), P(0.45, 7.45, zb + 2.2), P(0.45, 8.05, zb + 2.2), P(-0.45, 8.05, zb + 2.2)],
         [P(-0.3, 7.55, zb + 2.75), P(0.3, 7.55, zb + 2.75), P(0.3, 7.95, zb + 2.75), P(-0.3, 7.95, zb + 2.75)]], BRONZE)
st.prism([P(-0.17, 7.6)[:2], P(0.17, 7.6)[:2], P(0.17, 7.9)[:2], P(-0.17, 7.9)[:2]], zb + 2.75, zb + 3.2, BRONZE, top_mat=BRONZE)
st.sweep([P(0.35, 7.75, zb + 2.5), P(0.55, 7.8, zb + 3.3), P(0.6, 7.85, zb + 3.8)], [(-0.08, -0.08), (0.08, -0.08), (0.08, 0.08), (-0.08, 0.08)], BRONZE)
st.done()

# water: the moat (with the platform as its hole) and the long reflecting pool, with white kerbs
wa = A.Builder("drape_water")
for fid in ("r4254180", "r4254181"):
    for r in feat(fid)["rings"]:
        outer = A.ccw([tuple(p) for p in r["outer"]])
        holes = [A.ccw([tuple(p) for p in h])[::-1] for h in r["holes"]]
        wa.polygon_holes(outer, holes, 0.15, WATER)
        kb = A.Builder("drape_kerb_" + fid)
        kb.prism(outer, -0.2, 0.55, KERB)
        for h in r["holes"]:
            kb.prism(A.ccw([tuple(p) for p in h]), -0.2, 0.55, KERB_RED)
        kb.done()
wa.done()
A.export("nkrumah-mausoleum")
