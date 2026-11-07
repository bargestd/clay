"""Riders for the street's motorbikes from the ARCADE Ultimate Pack (Kobina, 7 Nov 2026: the police motorbike and the
civilian ones, delivery bikes among them): the okada's own rider (blender/npc/accra_vehicles.py rider(), a man upright
on the seat, hands on the grips, feet on the pegs), built again where each bike has its seat, its grips and its pegs.
The trunk, head and helmet move with the hips; each arm reaches its grip and each leg its peg with the okada rider's own
lengths (two bones, the elbow out and down, the knee forward and out, as his are bent).

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python blender/npc/riders.py [-- --fast]

Writes public/data/v1/npc/src/riders.npz (generated, not in git): per bike id and level (0 near, 1 middle) the corners
of its rider's triangles in the vehicles' frame (x forward, y up, z the bike's right), in the arrays `<id>:<level>:p`
(positions), `:n` (normals), `:c` (linear colour), `:a` (occlusion) and `:t` (part per triangle: 16 skin, 17 shirt, 18
trousers, 19 helmet, 0 the shoes, as the okada's are, so the game takes the rider off the bike as it does the okada's:
src/game/draw.ts riderless). tools/npc/carpack.py puts them on the bikes. A police rider wears his uniform: a navy
shirt the shader leaves as it is (src/npc/materials.ts keeps a shirt that is not white), dark trousers, a white helmet.
Police personnel of their own come later (docs/worklog/police-vehicles-session.md).
"""
from __future__ import annotations

import sys
from math import sqrt
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import accra_vehicles as av  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "data" / "v1" / "npc" / "src" / "riders.npz"

#: per bike, in the vehicles' frame (x forward, y up, z right; m, at the length the catalogue gives it): the hip joint
#: over the seat, the left hand's grip (the right one mirrored), the left ankle over its peg or the floorboard; a police
#: rider in uniform. Read off the bikes' side and top views (tools/npc/carpack.py's frame) and the grips found below
BIKES = {
    "lp-moto-standard": {"hip": (-0.37, 0.895), "grip": (0.233, 1.086, -0.303), "ankle": (-0.15, 0.37, -0.20)},
    "lp-police-motorbike": {"hip": (-0.37, 0.895), "grip": (0.233, 1.086, -0.303), "ankle": (-0.15, 0.37, -0.20), "police": True},
    "lp-moto-scooter": {"hip": (-0.33, 0.895), "grip": (0.327, 1.04, -0.313), "ankle": (0.12, 0.47, -0.15)},
    "lp-moto-delivery": {"hip": (-0.24, 0.905), "grip": (0.389, 1.048, -0.292), "ankle": (-0.04, 0.37, -0.20)},
}
NAVY_SHIRT = (0.020, 0.032, 0.085)
POLICE_TROUSERS = (0.012, 0.014, 0.022)
WHITE_HELMET = (0.80, 0.81, 0.82)

# the okada rider's joints as av.rider() has them (Blender's frame: x forward, y the LEFT, z up)
SH, EL, WR = (-0.232, 0.180, 1.345), (-0.015, 0.262, 1.13), (0.205, 0.338, 1.078)
HAND = (0.251, 0.333, 1.062)
HP, KN, AN = (-0.30, 0.095, 0.875), (0.115, 0.185, 0.815), (0.015, 0.215, 0.39)
SHOE = [(-0.065, 0.213, 0.337), (0.05, 0.222, 0.333), (0.175, 0.235, 0.322)]


def v3(a): return np.array(a, np.float64)


def reach(a, t, la, lb, pole):
    """the middle joint of a two-bone limb from `a` towards `t` (lengths la, lb), bent towards `pole`; and where the end
    lands (short of `t` when it is out of reach: the limb straight, a little stretched up to 4 %)"""
    a, t, pole = v3(a), v3(t), v3(pole)
    d = t - a
    L = float(np.linalg.norm(d))
    u = d / L
    if L >= (la + lb) * 1.04:
        k = (la + lb) * 1.04 / L
        t = a + d * k
        L = float(np.linalg.norm(t - a))
    s = la + lb
    if L > s:
        la, lb = la * L / s, lb * L / s
    x = (la * la - lb * lb + L * L) / (2 * L)
    h = sqrt(max(la * la - x * x, 0.0))
    w = pole - u * float(np.dot(pole, u))
    w /= max(float(np.linalg.norm(w)), 1e-9)
    return a + u * x + w * h, t


def rider_at(m: av.Mesh, L: int, j: dict):
    """av.rider() with the hips, hands and feet where `j` puts them (Blender's frame)"""
    hi = L == 0
    nl = 12 if hi else 5
    nt = 14 if hi else 8
    lc = 60.0 if hi else 80.0
    police = j.get("police", False)
    shirt = NAVY_SHIRT if police else None
    T = j["T"]
    mv = lambda p: tuple(v3(p) + T)
    spine = [mv(p) for p in [(-0.315, 0.0, 0.80), (-0.31, 0.0, 0.88), (-0.29, 0.0, 1.03), (-0.262, 0.0, 1.22), (-0.24, 0.0, 1.35), (-0.230, 0.0, 1.405), (-0.220, 0.0, 1.445)]]
    rad = [(0.105, 0.145), (0.122, 0.168), (0.102, 0.143), (0.118, 0.172), (0.100, 0.182), (0.085, 0.135), (0.058, 0.062)]
    if not hi:
        del spine[5], rad[5]
    R = av.sweep_rings(spine, rad, nt, up=(1, 0, 0))
    m.style(av.TROUSERS, POLICE_TROUSERS if police else None, crease=60)
    m.cap(R[0], (0, 0, -1))
    m.loft(R[0:2])
    m.style(av.SHIRT, shirt, crease=60)
    hem = [av.lerp3(spine[1], p, 1.04) for p in R[1]]
    m.loft([hem] + R[2:])
    m.cap(R[-1], (0, 0, 1))
    m.style(av.SKIN, crease=60)
    m.tube([mv((-0.218, 0.0, 1.44)), mv((-0.20, 0.0, 1.525))], 0.052, 8 if hi else 6, caps=(False, False), up=(1, 0, 0))
    hc, hr = av.M_HELMET
    hc = mv(hc)
    ax = av.norm((0.75, 0.0, -0.66))
    fc = mv((-0.19, 0.0, 1.59))
    i0 = m.mark()
    rings = m.ellipsoid(fc, (0.098, 0.082, 0.118), ax, [28, 54, 80] if hi else [40, 80], 12 if hi else 6)
    m.cap(rings[0], ax)
    m.outward(i0, fc)
    m.style(av.HELMET, WHITE_HELMET if police else None, crease=60)
    th = [68, 82, 97, 113, 130, 148, 165] if hi else [68, 92, 118, 148]
    rings = m.ellipsoid(hc, hr, ax, th, 16 if hi else 8)
    m.cap(rings[-1], av.mul(ax, -1))
    i0 = m.mark()
    m.loft([rings[0], [av.lerp3(p, fc, 0.30) for p in rings[0]]])
    m.facing(i0, ax)
    if hi:
        m.bar(mv((-0.092, 0.0, 1.672)), mv((-0.022, 0.0, 1.652)), 0.15, 0.012, up=(0.27, 0.0, 0.96))
    # arms: the shoulder with the trunk, the hand on the grip, the elbow out and down as the okada rider's
    i0 = m.mark()
    Sh = v3(SH) + T
    hand = v3(j["hand"])
    Wt = hand + (v3(WR) - v3(HAND))
    la, lb = float(np.linalg.norm(v3(EL) - v3(SH))), float(np.linalg.norm(v3(WR) - v3(EL)))
    El, Wr = reach(Sh, Wt, la, lb, (0.15, 0.6, -0.8))
    hand = Wr + (v3(HAND) - v3(WR))
    Sh, El, Wr = tuple(Sh), tuple(El), tuple(Wr)
    d1 = av.norm(av.sub(El, Sh))
    Mid = av.lerp3(Sh, El, 0.55)
    R = av.sweep_rings([av.mad(Sh, d1, -0.025), Sh, Mid, El, Wr], [0.044, 0.055, 0.052, 0.042, 0.031], nl, up=(0, 1, 0))
    if not hi:
        R = R[1:]
    m.style(av.SHIRT, shirt, crease=lc)
    m.cap(R[0], av.mul(d1, -1))
    m.loft(R[:-2])
    cuff = [av.lerp3(Mid, p, 0.043 / 0.052) for p in R[-3]]
    m.loft([R[-3], cuff])
    m.style(av.SKIN, crease=lc)
    m.loft([cuff, R[-2], R[-1]])
    gx, gy, gz = hand
    m.box(gx - 0.04, gy - 0.05, gz - 0.032, gx + 0.04, gy + 0.05, gz + 0.032)
    # legs: the hip with the trunk, the ankle over the peg, the knee forward and out
    Hp = v3(HP) + T
    ta, tb = float(np.linalg.norm(v3(KN) - v3(HP))), float(np.linalg.norm(v3(AN) - v3(KN)))
    Kn, An = reach(Hp, v3(j["ankle"]), ta, tb, (0.9, 0.35, 0.25))
    Hp, Kn, An = tuple(Hp), tuple(Kn), tuple(An)
    d1 = av.norm(av.sub(Kn, Hp))
    knee = av.fillet(Hp, Kn, An, 0.08, 2 if hi else 1)
    if hi:
        path = [av.mad(Hp, d1, -0.07), Hp, av.lerp3(Hp, Kn, 0.5)] + knee + [av.lerp3(Kn, An, 0.55), An]
        rd = [0.06, 0.088, 0.078, 0.064, 0.063, 0.058, 0.055, 0.046]
    else:
        path, rd = [Hp] + knee + [An], [0.088, 0.064, 0.058, 0.046]
    m.style(av.TROUSERS, POLICE_TROUSERS if police else None, crease=lc)
    R = av.sweep_rings(path, rd, nl, up=(0, 1, 0))
    m.loft(R)
    m.cap(R[0], av.mul(d1, -1))
    m.cap(R[-1], (0, 0, -1))
    m.style(av.BASE, av.SHOE, crease=50)
    sh = [tuple(v3(An) + (v3(p) - v3(AN))) for p in SHOE]
    m.tube(sh, [(0.04, 0.044), (0.042, 0.05), (0.026, 0.044)], 6 if hi else 4, phase=0.0 if hi else av.pi / 4)
    m.mirror(i0)


def main():
    fast = bool(av.arg("fast"))
    out = {}
    for bid, b in BIKES.items():
        # (the game's frame to Blender's: x forward, y up, z right -> x forward, y left, z up)
        hip = (b["hip"][0], 0.0, b["hip"][1])
        gx, gy, gz = b["grip"]
        ankle = (b["ankle"][0], -b["ankle"][2], b["ankle"][1])
        # (the hand's box centre stands this far in from the grip's end on the okada: av.M_GRIP against HAND)
        hand = (gx + (HAND[0] - av.M_GRIP[0]), -gz - (av.M_GRIP[1] - HAND[1]), gy + (HAND[2] - av.M_GRIP[2]))
        j = {"T": v3(hip) - v3((HP[0], 0.0, HP[2])), "hand": hand, "ankle": ankle, "police": b.get("police", False)}
        for L in (0, 1):
            m = av.Mesh(f"{bid}_{L}")
            rider_at(m, L, j)
            d = av.finish(m, 0.6, 12 if fast else 32)
            P, T = d["P"], d["T"]
            corner = P[T.reshape(-1)]
            game = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1).astype(np.float32)
            out[f"{bid}:{L}:p"] = game(corner)
            out[f"{bid}:{L}:n"] = game(d["ln"])
            out[f"{bid}:{L}:c"] = np.repeat(d["col"], 3, axis=0).astype(np.float32)
            out[f"{bid}:{L}:a"] = d["ao"].astype(np.float32)
            out[f"{bid}:{L}:t"] = d["part"].astype(np.uint8)
            print(f"{bid} level {L}: {len(T)} triangles")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(OUT, **out)
    print(f"-> {OUT}")


if __name__ == "__main__":
    main()
