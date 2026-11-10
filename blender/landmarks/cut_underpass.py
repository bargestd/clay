"""The Spintex - East Legon underpass, Accra: the road under the Accra-Tema Motorway in a single-cell box, its portals,
wing walls and stone-pitched cutting, the lamps under its soffit; and beside it the old cattle crossing.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/landmarks/cut_underpass.py

Kobina, 8 Nov 2026: "the east legon - spintex under bridge which you didn't draw but made as disconnected roads (note
the lights beneath)". OSM maps both passages as tunnels, which the roads stage used to drop. The pipeline now keeps
them, digs the road down under the motorway and grades the ground (earthworks.py site "underpass" ->
blender/sites/cut-underpass.json: the banks, and the designed roads' lines and levels): this script builds on that.

References, looked at only (Google Street View Aug 2024 down both approaches and in the box; 2018 news photos;
docs/hero/interchanges/underpass-notes.md, underpass-plan.md):
- a single-cell reinforced-concrete box, 8.5 m clear, about 3.9 m high, 55.7 m long, its south face centre at
  (6951.3, 2103.4) and its north at (6947.2, 2158.9); the headwalls square to the road, a plain band about 2 m deep over
  each opening ("2018" cast in the south one), wing walls about 7 m in line with the box walls, their tops falling
  with the slope; the motorway over it at grade, no parapets;
- the approaches between grouted stone-pitched slopes (grey random rubble, about 45-55 degrees, a concrete coping);
- under the soffit two rows of round surface lamps, 0.5-1 m in from each wall, about 6.5 m apart, staggered, warm
  white and lit by day too;
- 27 m west the old cattle crossing, 4.5 m wide and about 41 m long, a dark one-way lane.
Left out: the posters on every wall, the billboard trusses over the portals, the electrical cabinet.

A low version (cut-underpass-low.glb) is drawn on Low and Medium and is the game's collision (col "low").
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import accra as A  # noqa: E402
import cutting as C  # noqa: E402

# (world metres) the boxes: the south and north faces' centres, clear width, clear height, the way that runs in it
BOXES = [
    {"name": "box", "s": (6951.3, 2103.4), "n": (6947.2, 2158.9), "w": 8.5, "h": 3.9, "way": 120725688, "lamps": True, "head": 2.0},
    {"name": "old", "s": (6921.0, 2101.0), "n": (6923.5, 2142.5), "w": 4.5, "h": 3.2, "way": 1352894214, "lamps": False, "head": 1.4},
]
WALL_T, ROOF_T, WING = 0.45, 0.6, 7.0
LAMP_IN, LAMP_EVERY = 0.75, 6.5


def FP(frame, s, d, z):
    (ox, oy), (tx, ty), (nx, ny) = frame
    return (ox + tx * s + nx * d, oy + ty * s + ny * d, z)


def build(low: bool) -> None:
    A.reset()
    S = A.site("cut-underpass")
    ax, ay = S["anchor"]
    ROCK = A.op("pitch", "#8b867c", rough=0.96, wear=0.3)            # grouted random rubble
    TURF = A.op("turf", "#6b7046", rough=0.97, wear=0.0)
    CONC = A.op("concrete", "#b2ab9c", rough=0.9, wear=0.7)
    INNER = A.op("concrete", "#9d978b", rough=0.92, wear=0.8)        # the box's inside: grimy
    SOFF = A.op("concrete", "#78756e", rough=0.95, wear=0.5)
    LAMP = A.op("lamp", "#fff0d2")                                   # warm white, given off
    LAMPRIM = A.op("metal", "#8e9396", rough=0.5, metal=0.6, wear=0.3)

    # ------------------------------------------------------------------------------------------ the banks
    import bpy
    V = [tuple(p) for p in S["slopes"]["v"]]
    for name, mat in (("rock", ROCK), ("grass", TURF)):
        t = S["slopes"][name]
        tris = []
        for i in range(0, len(t), 3):
            p, q, r = (V[j] for j in t[i:i + 3])
            up = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0
            tris.append((p, q, r) if up else (p, r, q))
        if tris:
            ob = bpy.data.objects.new(f"und-banks-{name}", A.template_mesh(f"und_banks_{name}", tris, mat))
            bpy.context.scene.collection.objects.link(ob)

    # the motorway's level over the boxes (the designed `over` roads' nearest point), and a box's road's level along it
    over = [p for r in S["roads"] if r["over"] for p in r["pts"]]

    def over_z(x, y):
        return min(over, key=lambda p: (p[0] - x) ** 2 + (p[1] - y) ** 2)[2] if over else 0.0

    def road_z(way, x, y):
        pts = [p for r in S["roads"] if r["id"] == way for p in r["pts"]]
        if not pts:
            pts = [p for r in S["roads"] if r["under"] for p in r["pts"]]
        return min(pts, key=lambda p: (p[0] - x) ** 2 + (p[1] - y) ** 2)[2]

    b = A.Builder("und-boxes")
    lamps = A.Builder("und-lamps")
    for bx in BOXES:
        s0 = (bx["s"][0] - ax, bx["s"][1] - ay)
        n0 = (bx["n"][0] - ax, bx["n"][1] - ay)
        fr, L = A.frame_of(s0, n0)                          # along the box from its south face to its north
        hw = bx["w"] / 2
        st = C.frange(0.0, L, 4.0)
        zf = [road_z(bx["way"], *FP(fr, s, 0.0, 0.0)[:2]) - 0.05 for s in st]      # the floor under the road
        zt = [max(z + bx["h"], over_z(*FP(fr, s, 0.0, 0.0)[:2]) - ROOF_T) for s, z in zip(st, zf)]   # the soffit
        zr = [max(t + ROOF_T * 0.5, over_z(*FP(fr, s, 0.0, 0.0)[:2]) - 0.08) for s, t in zip(st, zt)]  # the roof under the verge
        mid = lambda s: FP(fr, s, 0.0, 1.0)
        # the walls' inner faces and the soffit
        for i in range(len(st) - 1):
            a, c = st[i], st[i + 1]
            for side in (-1, 1):
                C.out(b, [FP(fr, a, side * hw, zf[i] - 0.3), FP(fr, c, side * hw, zf[i + 1] - 0.3), FP(fr, c, side * hw, zt[i + 1]),
                          FP(fr, a, side * hw, zt[i])], INNER, mid((a + c) / 2))
                if not low:                                 # the walls' outer faces (seen only at the portals' edges)
                    C.out(b, [FP(fr, a, side * (hw + WALL_T), zf[i] - 0.3), FP(fr, c, side * (hw + WALL_T), zf[i + 1] - 0.3),
                              FP(fr, c, side * (hw + WALL_T), zr[i + 1]), FP(fr, a, side * (hw + WALL_T), zr[i])], CONC, mid((a + c) / 2))
            C.up(b, [FP(fr, a, -hw, zt[i]), FP(fr, c, -hw, zt[i + 1]), FP(fr, c, hw, zt[i + 1]), FP(fr, a, hw, zt[i])], SOFF, down=True)
            # the roof's top (under the motorway's verges and median; the carriageways are the packs' decks over it)
            C.up(b, [FP(fr, a, -hw - WALL_T, zr[i]), FP(fr, c, -hw - WALL_T, zr[i + 1]), FP(fr, c, hw + WALL_T, zr[i + 1]),
                     FP(fr, a, hw + WALL_T, zr[i])], CONC)
        # the portals: a headwall band over each opening (the wall from the soffit up to the verge), and the wing walls
        for end, s_at, out in ((0, 0.0, -1.0), (1, L, 1.0)):
            k = 0 if end == 0 else len(st) - 1
            z_open, z_top = zt[k], max(zr[k] + 0.35, zt[k] + bx["head"])
            ins = FP(fr, s_at - out * 2.0, 0.0, (z_open + z_top) / 2)
            C.out(b, [FP(fr, s_at, -hw - WALL_T, z_open), FP(fr, s_at, hw + WALL_T, z_open), FP(fr, s_at, hw + WALL_T, z_top),
                      FP(fr, s_at, -hw - WALL_T, z_top)], CONC, ins)
            C.up(b, [FP(fr, s_at, -hw - WALL_T, z_top), FP(fr, s_at, hw + WALL_T, z_top), FP(fr, s_at - out * 0.4, hw + WALL_T, z_top),
                     FP(fr, s_at - out * 0.4, -hw - WALL_T, z_top)], CONC)
            for side in (-1, 1):                            # wing walls in line with the box walls, falling with the slope
                e = s_at + out * WING
                zw0, zw1 = z_top, zf[k] + 0.9
                for d in (hw, hw + WALL_T):
                    C.out(b, [FP(fr, s_at, side * d, zf[k] - 0.3), FP(fr, e, side * d, zf[k] - 0.3), FP(fr, e, side * d, zw1),
                              FP(fr, s_at, side * d, zw0)], CONC, FP(fr, (s_at + e) / 2, side * (d - (1 if d == hw else -1) * 0.2), 0.0))
                C.up(b, [FP(fr, s_at, side * hw, zw0), FP(fr, e, side * hw, zw1), FP(fr, e, side * (hw + WALL_T), zw1),
                         FP(fr, s_at, side * (hw + WALL_T), zw0)], CONC)
        # the lamps: two rows under the soffit, staggered, round fittings (a disc lit, a dark rim)
        if bx["lamps"] and not low:
            for row, side in enumerate((-1, 1)):
                s = 3.0 + row * LAMP_EVERY / 2
                while s < L - 2.0:
                    zs = zt[min(len(st) - 1, int(round(s / (L / (len(st) - 1)))))] - 0.02
                    cx, cy, _ = FP(fr, s, side * (hw - LAMP_IN), 0.0)
                    ring = [(cx + 0.22 * math.cos(2 * math.pi * k / 10), cy + 0.22 * math.sin(2 * math.pi * k / 10)) for k in range(10)]
                    rim = [(cx + 0.28 * math.cos(2 * math.pi * k / 10), cy + 0.28 * math.sin(2 * math.pi * k / 10)) for k in range(10)]
                    C.up(lamps, [(x, y, zs - 0.09) for x, y in ring], LAMP, down=True)
                    for k in range(10):
                        p0, p1, q0, q1 = rim[k], rim[(k + 1) % 10], ring[k], ring[(k + 1) % 10]
                        C.out(lamps, [(p0[0], p0[1], zs), (p1[0], p1[1], zs), (q1[0], q1[1], zs - 0.09), (q0[0], q0[1], zs - 0.09)], LAMPRIM,
                              (cx, cy, zs + 1.0))
                    s += LAMP_EVERY
    b.done()
    if not low:
        lamps.done()

    if low:
        A.export("cut-underpass-low")
    else:
        A.export("cut-underpass")


build(low=False)
build(low=True)
