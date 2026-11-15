"""The vehicles' cabins and their drivers (Kobina, 20 Oct 2026: windows that are "translucent", and "a togglable
realistic, and very high quality in appearance yet very cheap driver in car").

    cd pipeline && uv run python ../tools/npc/cabin.py         # a sheet of every cabin, no browser: docs/screens/looks/vehicles/cabin

tools/npc/pack_models.py --vehicles calls `interior()` for each model's near level (appended to it), and writes
`spec()` per model and `driver()` into vehicles.json. Nothing is read from a file but the Sketchfab people's skeletons
(tools/npc/people/lowpoly.py), and nothing is random.

What a cabin is (the near level only; src/npc/assets.ts leaves it out of the draw where the windows are closed glass):
- parts as the vehicles' shader reads them: 10 trim (floor, headliner, door trims, pillars, the firewall), 11 seats,
  12 the dash, the steering wheel and its column. Flat boxes and panels: 250 to 900 triangles a model.
- the front seats, a bench behind them (a trotro's rows of benches, a bus's pairs of seats each side of the aisle), the
  dash, and a steering wheel at the front left (Ghana drives on the right: its drivers sit on the left) where the
  seated driver's hands are.
- each model's cabin as a box for the shader (`spec()["box"]`): where the sun reaches inside through the glass.

The driver: one seated pose for every model, put at each model's seat (its hip point, `spec()["seat"]`): reclined
about twenty degrees, thighs forward, hands at ten and two on the wheel (the arms solved to reach it on each skeleton
of the people, so a shorter woman's hands are on the rim too), head level. A pose is eighteen skinning matrices for the
people's rig (the bones of tools/npc/people/rig.py), with the hips' joint at the origin, for the rig itself and for
each of Kobina's Sketchfab people's skeletons (`driver()`)."""
from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cars  # noqa: E402
from cars import Mesh, st, tab, SPECS  # noqa: E402

MIRROR, TRIM, SEAT, DASH = 9, 10, 11, 12
#: linear colours
#: (a seat is white: the shader gives each vehicle's seats a colour of their own)
C_FLOOR, C_TRIM, C_ROOF, C_SEAT, C_DASH = (0.03, 0.03, 0.03), (0.055, 0.055, 0.055), (0.30, 0.29, 0.27), (1.0, 1.0, 1.0), (0.025, 0.025, 0.025)

# ---- the seated pose, in the people's frame: X the person's left, Y up, Z forward; the hips' joint at the origin
RECLINE = math.radians(-20.0)
#: the wheel's centre from the hips' joint (person's frame), its radius, how far its face leans back from upright
WHEEL_C = np.array([0.0, 0.27, 0.33])
WHEEL_R = 0.19
WHEEL_TILT = math.radians(25.0)


def rot_x(a: float) -> np.ndarray:
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], np.float64)


def rot_z(a: float) -> np.ndarray:
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], np.float64)


def wheel_frame() -> tuple[np.ndarray, np.ndarray]:
    """the wheel's up (in its face) and its face's way (towards the driver), person's frame: the face looks back and up
    at the chest, its top leaning forward as a column rising from the dash has it"""
    up = np.array([0.0, math.cos(WHEEL_TILT), math.sin(WHEEL_TILT)])
    face = np.array([0.0, math.sin(WHEEL_TILT), -math.cos(WHEEL_TILT)])
    return up, face


def grips() -> tuple[np.ndarray, np.ndarray]:
    """where the hands hold the rim, at ten and two (left, right), person's frame"""
    up, _ = wheel_frame()
    side = np.array([1.0, 0.0, 0.0])
    a = math.radians(55.0)
    return WHEEL_C + WHEEL_R * (math.sin(a) * side + math.cos(a) * up), WHEEL_C + WHEEL_R * (-math.sin(a) * side + math.cos(a) * up)


def _frame(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    a = a / np.linalg.norm(a)
    b = b - a * (b @ a)
    b = b / np.linalg.norm(b)
    return np.stack([a, b, np.cross(a, b)], 1)


def pose(h: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """the seated pose on a skeleton whose rest heads are `h` (rig.BONES order): skinning matrices (NB, 3, 4) with the hips'
    joint at the origin, and the posed joints (NB, 3)"""
    from people import rig
    NBn, B, parent = rig.NB, rig.B, rig.PARENT
    L = [np.eye(3) for _ in range(NBn)]
    L[B["hips"]] = rot_x(RECLINE)
    L[B["spine"]] = rot_x(math.radians(2.0))
    L[B["chest"]] = rot_x(math.radians(4.0))
    # the head level again: what the torso leans back, the neck and head bring forward
    back = -(RECLINE + math.radians(6.0))
    L[B["neck"]] = rot_x(back * 0.5)
    L[B["head"]] = rot_x(back * 0.5)
    for s, out in (("L", 1.0), ("R", -1.0)):
        # thighs forward and a little apart, the shins down to the pedals, the feet on them
        L[B["thigh" + s]] = rot_z(out * math.radians(6.0)) @ rot_x(math.radians(-95.0) - RECLINE)
        L[B["shin" + s]] = rot_x(math.radians(55.0))
        L[B["foot" + s]] = rot_x(math.radians(20.0))
    W = [np.eye(3) for _ in range(NBn)]
    P = np.zeros((NBn, 3))
    for b in range(NBn):
        p = parent[b]
        if p < 0:
            W[b], P[b] = L[b], h[b].copy()
        else:
            W[b] = W[p] @ L[b]
            P[b] = P[p] + W[p] @ (h[b] - h[p])
    origin = P[B["hips"]].copy()
    # the arms: from where the shoulders now are to the grips, the elbows out and down
    gl, gr = grips()
    for s, g, out in (("L", gl, 1.0), ("R", gr, -1.0)):
        ua, fa, ha = B["upperArm" + s], B["forearm" + s], B["hand" + s]
        S = P[ua]
        a, b = np.linalg.norm(h[fa] - h[ua]), np.linalg.norm(h[ha] - h[fa])
        G = g + origin
        # the wrist short of the grip by the palm's reach, along the way the forearm comes in
        T = G - 0.075 * (G - S) / np.linalg.norm(G - S)
        d = min(np.linalg.norm(T - S), a + b - 1e-3)
        u = (T - S) / np.linalg.norm(T - S)
        pole = np.array([0.55 * out, -1.0, -0.15])
        n = pole - u * (pole @ u)
        n /= np.linalg.norm(n)
        ca = (a * a + d * d - b * b) / (2 * a * d)
        E = S + a * (ca * u + math.sqrt(max(0.0, 1 - ca * ca)) * n)
        T = S + u * d
        tu, tf = (E - S) / a, (T - E) / np.linalg.norm(T - E)
        side = np.cross(tu, tf)
        side = side / np.linalg.norm(side) if np.linalg.norm(side) > 1e-6 else np.array([-1.0, 0.0, 0.0])
        ru, rf = (h[fa] - h[ua]) / a, (h[ha] - h[fa]) / b
        x = np.array([-1.0, 0.0, 0.0])
        W[ua] = _frame(tu, side) @ _frame(ru, x).T
        W[fa] = _frame(tf, side) @ _frame(rf, x).T
        W[ha] = W[fa]
        P[fa], P[ha] = E, T
    # the phone's bone goes with the right hand
    W[B["prop"]], P[B["prop"]] = W[B["handR"]], P[B["handR"]]
    M = np.zeros((NBn, 3, 4))
    for b in range(NBn):
        M[b, :, :3] = W[b]
        M[b, :, 3] = P[b] - W[b] @ h[b] - origin
    return M, P - origin


def driver() -> dict:
    """vehicles.json `driver`: the pose for the rig's skeleton and for each Sketchfab person's ('m', 'f'), and the posed
    head joint of each (the idle turn of the head is about it); and what the editor poses a car's driver again from
    (src/npc/driverPose.ts, the same pose): each skeleton's rest joints, the pose's numbers"""
    from people import lowpoly, rig
    out = {"poses": {}, "heads": {}, "rest": {}, "params": {"recline": -math.degrees(RECLINE), "wheel": [round(float(v), 4) for v in WHEEL_C],
                                                          "wheelR": WHEEL_R, "tilt": math.degrees(WHEEL_TILT), "grip": 55.0}}
    skels = {"rig": rig.HEAD}
    for female, key in ((False, "m"), (True, "f")):
        parts, heads = lowpoly.load(female)
        skels[key] = lowpoly.rest_pose(parts, heads, female)
    for key, h in skels.items():
        M, P = pose(np.asarray(h, np.float64))
        out["poses"][key] = [round(float(v), 5) for v in M.reshape(-1)]
        out["heads"][key] = [round(float(v), 4) for v in P[rig.B["head"]]]
        out["rest"][key] = [round(float(v), 5) for v in np.asarray(h, np.float64).reshape(-1)]
        # (and the Sketchfab people's finger joints after the rig's bones, for posing a driver's fingers: src/npc/pose.ts)
        if key in ("m", "f"):
            out["rest"][key] += [round(float(v), 5) for v in lowpoly.FINGER_REST[key == "f"].reshape(-1)]
    return out


# ---- the cabins, in the vehicle's frame: X forward, Y up, Z the vehicle's right
def to_vehicle(p: np.ndarray) -> np.ndarray:
    """a place in the person's frame to the vehicle's (the person faces the vehicle's +X; their left is its -Z)"""
    return np.array([p[2], p[1], -p[0]])


#: per model: the cabin's box for the shader (front x, rear x, roof front x, roof rear x, belt y, roof y inside, half width
#: inside), the driver's hip point (vehicle frame), the floor's height, where the rows behind the front seats are
def _car(name: str, hip: tuple[float, float, float], rear: float | None) -> dict:
    sp = SPECS[name]
    cowl, rf, rr, deck = sp["gh"]
    if "bed" in sp:
        deck = sp["bed"][0] + 0.06
    mid = 0.5 * (rf + rr)
    belt = min(tab(sp["belt"], x) for x in np.linspace(deck, cowl, 9))
    roof = tab(sp["top"], mid) - 0.07
    floor = tab(sp["bot"], mid) + 0.09
    w = tab(sp["plan"], mid) - 0.09
    return {"box": [cowl, deck, rf, rr, belt, roof, w], "seat": list(hip), "floor": floor, "rows": [] if rear is None else [rear],
            "dash": cowl, "glass": sp["glass"], "roofx": (rf, rr)}


SEATS = {
    "sedan": _car("sedan", (0.17, 0.55, -0.37), -0.68),
    "hatch": _car("hatch", (0.06, 0.54, -0.36), -0.80),
    "suv": _car("suv", (0.24, 0.70, -0.40), -0.62),
    "pickup": _car("pickup", (0.58, 0.71, -0.40), -0.15),
    # (the trotro, the lorry and the bus: from their glass, tools/npc/pack_models.py's near levels measured)
    "trotro": {"box": [2.30, -2.42, 1.88, -2.35, 1.07, 1.86, 0.78], "seat": [1.40, 1.00, -0.42], "floor": 0.55, "rows": [0.62, -0.22, -1.06, -1.90],
               "dash": 2.28, "bench": True},
    "truck": {"box": [2.98, 1.76, 2.80, 1.80, 1.45, 2.52, 0.98], "seat": [2.25, 1.32, -0.50], "floor": 0.98, "rows": [], "dash": 2.98, "back": 1.78},
    "bus": {"box": [6.02, -6.08, 5.98, -6.05, 1.30, 2.66, 1.20], "seat": [5.32, 1.08, -0.86], "floor": 0.62, "aisle": True,
            "rows": [round(4.30 - 0.82 * k, 2) for k in range(13)], "dash": 6.0},
}
#: how bowed each model's painted panels are (src/npc/vehicleLook.ts)
BOW = {"sedan": 0.16, "hatch": 0.16, "suv": 0.14, "pickup": 0.14, "trotro": 0.08, "truck": 0.0, "bus": 0.0, "moto": 0.0}


def spec(name: str) -> dict | None:
    """vehicles.json `cabin` for a model (None: the okada, whose rider is part of it)"""
    s = SEATS.get(name)
    if s is None:
        return {"box": [0.4, -0.4, 0.4, -0.4, 0.5, 1.2, 0.3], "bow": BOW.get(name, 0.0)}
    return {"box": [round(v, 3) for v in s["box"]], "seat": [round(v, 3) for v in s["seat"]], "bow": BOW[name]}


def obox(m: Mesh, c, ax: np.ndarray, half, style) -> None:
    """a box about c whose axes are the columns of ax, half-sizes along them"""
    c = np.asarray(c, np.float64)
    for k in range(3):
        for sgn in (-1.0, 1.0):
            u, v = (k + 1) % 3, (k + 2) % 3
            q = []
            for du, dv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p = c + ax[:, k] * sgn * half[k] + ax[:, u] * du * half[u] + ax[:, v] * dv * half[v]
                q.append(tuple(p))
            m.quad(*q, style, tuple(ax[:, k] * sgn))


def cbox(m: Mesh, c, ax: np.ndarray, half, b: float, style) -> None:
    """a box about c (axes the columns of ax, half-sizes along them) with its edges and corners cut at b: a cushion's
    rounded edge for 44 triangles (smoothed across the cuts by the style's crease)"""
    c, h = np.asarray(c, np.float64), np.asarray(half, np.float64)
    b = min(b, *(h * 0.45))
    P = lambda s: tuple(c + ax @ np.asarray(s, np.float64))
    for k in range(3):
        u, v = (k + 1) % 3, (k + 2) % 3
        for sk in (-1.0, 1.0):
            q = []
            for du, dv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                s = np.zeros(3)
                s[k], s[u], s[v] = sk * h[k], du * (h[u] - b), dv * (h[v] - b)
                q.append(P(s))
            n = np.zeros(3)
            n[k] = sk
            m.quad(*q, style, tuple(ax @ n))
        for u2 in range(k + 1, 3):
            v2 = 3 - k - u2
            for sk in (-1.0, 1.0):
                for su in (-1.0, 1.0):
                    q = []
                    for ak, au, dv in ((h[k], h[u2] - b, -1), (h[k], h[u2] - b, 1), (h[k] - b, h[u2], 1), (h[k] - b, h[u2], -1)):
                        s = np.zeros(3)
                        s[k], s[u2], s[v2] = sk * ak, su * au, dv * (h[v2] - b)
                        q.append(P(s))
                    n = np.zeros(3)
                    n[k], n[u2] = sk, su
                    m.quad(*q, style, tuple(ax @ n))
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            for sz in (-1.0, 1.0):
                sg = np.array([sx, sy, sz])
                pts = []
                for k in range(3):
                    s = sg * (h - b)
                    s[k] = sg[k] * h[k]
                    pts.append(P(s))
                m.tri(*pts, style, tuple(ax @ sg))


def seat(m: Mesh, x: float, y: float, z: float, width: float, head: bool, style, back_h: float = 0.62, recline: float = 20.0) -> None:
    """a seat whose occupant's hip point would be (x, y, z): its cushion under the hips and thighs, its back behind the
    spine (reclined), a headrest"""
    r = math.radians(recline)
    up = np.array([-math.sin(r), math.cos(r), 0.0])                  # along the back, up
    nb = np.array([-math.cos(r), -math.sin(r), 0.0])                 # out of the back's face, backwards
    tilt = math.radians(7.0)
    cax = np.stack([np.array([math.cos(tilt), math.sin(tilt), 0.0]), np.array([-math.sin(tilt), math.cos(tilt), 0.0]), np.array([0.0, 0.0, 1.0])], 1)
    cbox(m, (x + 0.05, y - 0.175, z), cax, (0.27, 0.06, width / 2), 0.035, style)
    bax = np.stack([nb, up, np.array([0.0, 0.0, 1.0])], 1)
    h = np.array([x, y, z])
    cbox(m, h + up * (back_h / 2 - 0.06) + nb * 0.19, bax, (0.06, back_h / 2, width / 2), 0.04, style)
    if head:
        cbox(m, h + up * (back_h + 0.07) + nb * 0.17, bax, (0.05, 0.1, min(0.13, width / 2 - 0.02)), 0.035, style)


def steering(m: Mesh, hip: np.ndarray, style) -> None:
    """the wheel where the pose's hands hold it, its hub, three spokes, and the column down into the dash"""
    up_p, face_p = wheel_frame()
    c = hip + to_vehicle(WHEEL_C)
    up, face = to_vehicle(up_p), to_vehicle(face_p)
    side = np.cross(face, up)
    seg, sides, r0 = 14, 4, 0.017
    rings = []
    for k in range(seg):
        a = 2 * math.pi * k / seg
        d = math.cos(a) * up + math.sin(a) * side
        rings.append([c + WHEEL_R * d + r0 * (math.cos(b) * d + math.sin(b) * face) for b in (2 * math.pi * j / sides for j in range(sides))])
    for k in range(seg):
        A, Bq = rings[k], rings[(k + 1) % seg]
        for j in range(sides):
            j2 = (j + 1) % sides
            mid = (A[j] + Bq[j2]) / 2
            ring_c = c + WHEEL_R * (((A[j] + Bq[j]) / 2 - c) / np.linalg.norm((A[j] + Bq[j]) / 2 - c))
            m.quad(tuple(A[j]), tuple(Bq[j]), tuple(Bq[j2]), tuple(A[j2]), style, tuple(mid - ring_c))
    ax = np.stack([face, up, side], 1)
    obox(m, c - face * 0.02, ax, (0.025, 0.06, 0.06), style)                  # the hub
    for a in (math.pi / 2, -math.pi / 2, math.pi):                           # spokes at three, nine and six
        d = math.cos(a) * up + math.sin(a) * side
        sax = np.stack([face, d, np.cross(face, d)], 1)
        obox(m, c - face * 0.012 + d * (0.06 + (WHEEL_R - 0.06) / 2), sax, (0.008, (WHEEL_R - 0.06) / 2, 0.018), style)
    obox(m, c - face * 0.17, np.stack([face, up, side], 1), (0.15, 0.03, 0.03), style)


def interior(name: str) -> dict | None:
    """the cabin of a model's near level, as cars.Mesh's finished arrays (p, n, part, col, tri), or None"""
    s = SEATS.get(name)
    return None if s is None else build(s)


def build(s: dict) -> dict:
    """a cabin from its numbers (SEATS' form: box, seat, floor, rows, dash, ...), and for the converted cars
    (tools/npc/carpack.py, Kobina, 23 Oct 2026: "some cars also don't have seats") from the cabin their glass bounds,
    `want` saying which of it: the trim (floor, headliner, door trims to the belt line, pillars), the front seats, the
    rows behind, the dash and the wheel"""
    want = s.get("want", {})
    trims, fronts, rears, dashes = (bool(want.get(k, True)) for k in ("trim", "front", "rear", "dash"))
    m = Mesh()
    front, back, rf, rr, belt, roof, w = s["box"]
    floor = s["floor"]
    hip = np.array(s["seat"], np.float64)
    trim, flo, rooft = st(TRIM, C_TRIM, group=60), st(TRIM, C_FLOOR, group=61), st(TRIM, C_ROOF, group=62)
    seat_st, dash_st = st(SEAT, C_SEAT, group=63, crease=50.0), st(DASH, C_DASH, group=64)
    # the floor, the headliner, the door trims to the belt line, the back wall (a lorry's cab), the firewall
    if trims:
        m.quad((front, floor, -w), (front, floor, w), (back, floor, w), (back, floor, -w), flo, (0.0, 1.0, 0.0))
        m.quad((rf, roof, -w), (rr, roof, -w), (rr, roof, w), (rf, roof, w), rooft, (0.0, -1.0, 0.0))
        for sgn in (1.0, -1.0):
            m.quad((front, floor, sgn * w), (front, belt + 0.02, sgn * w), (back, belt + 0.02, sgn * w), (back, floor, sgn * w), trim, (0.0, 0.0, -sgn))
    if "back" in s and trims:
        x = s["back"]
        m.quad((x, floor, -w), (x, roof, -w), (x, roof, w), (x, floor, w), trim, (1.0, 0.0, 0.0))
    # the pillars between a car's side windows, inside
    if "glass" in s and trims:
        panes = sorted(s["glass"], key=lambda g: -g[0])
        for (a0, a1), (b0, _) in zip(panes, panes[1:]):
            for sgn in (1.0, -1.0):
                m.quad((a1, belt, sgn * (w + 0.01)), (a1, roof, sgn * (w - 0.02)), (b0, roof, sgn * (w - 0.02)), (b0, belt, sgn * (w + 0.01)), trim, (0.0, 0.0, -sgn))
    # the dash: from the screen's foot back to just short of the wheel, the full width
    wheel_x = hip[0] + WHEEL_C[2]
    dx0, dx1 = s["dash"] - 0.03, wheel_x + 0.06
    dtop, dbot = min(belt - 0.01, hip[1] + 0.52), floor + 0.22
    if dashes:
        obox(m, ((dx0 + dx1) / 2, (dtop + dbot) / 2, 0.0), np.eye(3), ((dx0 - dx1) / 2, (dtop - dbot) / 2, w - 0.01), dash_st)
        m.quad((dx0, floor, -w), (dx0, dbot, -w), (dx0, dbot, w), (dx0, floor, w), trim, (-1.0, 0.0, 0.0))
        steering(m, hip, dash_st)
    # the front seats (the driver's on the left; beside it a seat, or a trotro's bench for two)
    if fronts:
        seat(m, hip[0], hip[1], hip[2], 0.50, True, seat_st)
        if s.get("bench"):
            seat(m, hip[0], hip[1], 0.36, 0.78, False, seat_st, back_h=0.55, recline=12.0)
        elif not s.get("aisle"):
            seat(m, hip[0], hip[1], -hip[2], 0.50, True, seat_st)
        if not s.get("aisle") and "back" not in s and not s.get("bench"):
            # a console between them
            obox(m, (hip[0] + 0.05, hip[1] - 0.12, 0.0), np.eye(3), (0.3, 0.1, 0.08), dash_st)
    # the rows behind
    for x in (s["rows"] if rears else []):
        if s.get("aisle"):
            for zc in (-0.66, 0.66):
                if zc > 0 and x > 3.0:
                    continue                                   # (the front door's space, on the right)
                seat(m, x, hip[1] + 0.02, zc, 0.84, False, seat_st, back_h=0.62, recline=12.0)
        elif s.get("bench"):
            seat(m, x, hip[1] - 0.02, 0.0, 2 * w - 0.08, False, seat_st, back_h=0.55, recline=12.0)
        else:
            seat(m, x, hip[1] + 0.03, 0.0, 2 * w - 0.12, True, seat_st, back_h=0.6, recline=24.0)
    d = m.finish()
    return d


def occlude(body_p: np.ndarray, body_tri: np.ndarray, body_part: np.ndarray, d: dict) -> np.ndarray:
    """the cabin's occlusion against the body without its glass (the light comes in through the windows) and itself"""
    from people import ao
    keep = body_part[body_tri[:, 0]] != cars.GLASS
    bt = body_tri[keep]
    p = np.concatenate([body_p.astype(np.float64), d["p"].astype(np.float64)])
    n = np.concatenate([np.zeros_like(body_p, dtype=np.float64), d["n"].astype(np.float64)])
    tri = np.concatenate([bt, d["tri"] + len(body_p)])
    occ = ao.occlusion({"p": p, "n": n, "tri": tri}, dirs=96, px=0.03, bias=0.03)[len(body_p):]
    return 0.35 + 0.65 * occ


def preview(out: Path) -> None:
    """a cut-away of each cabin with its driver's skeleton drawn in (no browser)"""
    from PIL import Image, ImageDraw
    from people import rig
    out.mkdir(parents=True, exist_ok=True)
    sheets = []
    M, P = pose(np.asarray(rig.HEAD, np.float64))
    for name in SEATS:
        d = interior(name)
        img = Image.new("RGB", (900, 420), (235, 235, 230))
        dr = ImageDraw.Draw(img)
        s = SEATS[name]
        span = max(abs(s["box"][0]), abs(s["box"][1])) + 0.6
        k = 420 / (2 * span) if name == "bus" else 120.0
        ox = 450 - k * 0.5 * (s["box"][0] + s["box"][1])
        for t in d["tri"]:
            q = d["p"][t]
            pts = [(ox + k * v[0], 400 - k * v[1]) for v in q]
            col = {TRIM: (90, 90, 90), SEAT: (150, 120, 90), DASH: (40, 40, 40)}[int(d["part"][t[0]])]
            dr.polygon(pts, outline=col)
        hip = np.array(s["seat"])
        for b, p_ in enumerate(rig.PARENT):
            if p_ < 0:
                continue
            a, c = hip + to_vehicle(P[p_]), hip + to_vehicle(P[b])
            dr.line([(ox + k * a[0], 400 - k * a[1]), (ox + k * c[0], 400 - k * c[1])], fill=(200, 30, 30), width=3)
        dr.text((10, 10), f"{name}: {len(d['tri'])} triangles", fill=(0, 0, 0))
        sheets.append(img)
    big = Image.new("RGB", (1800, 420 * ((len(sheets) + 1) // 2)), (255, 255, 255))
    for i, im in enumerate(sheets):
        big.paste(im, (900 * (i % 2), 420 * (i // 2)))
    big.save(out / "cabins.png")
    gl, gr = grips()
    print("grips (person frame)", np.round(gl, 3), np.round(gr, 3), "hands", np.round(P[rig.B["handL"]], 3), np.round(P[rig.B["handR"]], 3),
          "head", np.round(P[rig.B["head"]], 3), file=sys.stderr)


if __name__ == "__main__":
    preview(Path(__file__).resolve().parents[2] / "docs" / "screens" / "looks" / "vehicles" / "cabin")
