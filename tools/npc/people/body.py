"""The bodies: a man's and a woman's, each a set of tubes round spiderbench's rig (torso, neck, arms, hands, legs,
feet), with the bone weights of every point of them. Measurements are of adults about 1.74 m tall in the rest pose
(arms at the sides); the simulation scales each person, and the shader's body types widen or slim them."""
from __future__ import annotations

import numpy as np

from .rig import B, HEAD, NB, PALM, SKIN, SOLE, side, smooth
from .tube import ALONG, UP, Tube

Y = lambda name: float(HEAD[B[name], 1])
J_SPINE, J_CHEST, J_NECK, J_HEAD = Y("spine"), Y("chest"), Y("neck"), Y("head")
J_SHOULDER, J_ELBOW, J_WRIST = Y("upperArmL"), Y("forearmL"), Y("handL")
J_HIP, J_KNEE, J_ANKLE = Y("thighL"), Y("shinL"), Y("footL")
#: where the torso's mesh hands over to the head's, part of the way up the neck
NECK_JOIN = 1.462


def _blend(w: np.ndarray, lo, hi, t) -> None:
    """share weight between bone columns `lo` and `hi` by t (0 = all lo)"""
    rows = np.arange(len(t))
    w[rows, lo] += 1.0 - t
    w[rows, hi] += t


def w_torso(P, s=None, th=None) -> np.ndarray:
    x, y = P[:, 0], P[:, 1]
    w = np.zeros((len(P), NB))
    a = smooth(J_SPINE - 0.05, J_SPINE + 0.05, y)                 # hips -> spine
    b = smooth(J_CHEST - 0.06, J_CHEST + 0.06, y)                 # spine -> chest
    c = smooth(J_NECK - 0.03, J_NECK + 0.035, y)                  # chest -> neck
    w[:, B["hips"]] = 1 - a
    w[:, B["spine"]] = a * (1 - b)
    w[:, B["chest"]] = b * (1 - c)
    w[:, B["neck"]] = c
    # the seat and the fold of the hip go some of the way with the thigh
    t = smooth(0.95, 0.83, y) * 0.55 * smooth(0.02, 0.07, np.abs(x))
    w *= (1 - t)[:, None]
    w[np.arange(len(P)), side("thigh", x > 0)] += t
    return w


def w_neck(P, s=None, th=None) -> np.ndarray:
    y = P[:, 1]
    w = np.zeros((len(P), NB))
    a = smooth(J_NECK - 0.03, J_NECK + 0.035, y)
    b = smooth(J_HEAD - 0.025, J_HEAD + 0.03, y)
    w[:, B["chest"]] = 1 - a
    w[:, B["neck"]] = a * (1 - b)
    w[:, B["head"]] = b
    return w


def w_head(P, s=None, th=None) -> np.ndarray:
    w = np.zeros((len(P), NB))
    w[:, B["head"]] = 1.0
    return w


def w_arm(P, s=None, th=None) -> np.ndarray:
    """either arm, by which side of the body the point is on"""
    x, y = P[:, 0], P[:, 1]
    left = x > 0
    w = np.zeros((len(P), NB))
    e = smooth(J_ELBOW + 0.04, J_ELBOW - 0.04, y)                 # upper arm -> forearm
    h = smooth(J_WRIST + 0.022, J_WRIST - 0.022, y)               # forearm -> hand
    rows = np.arange(len(P))
    w[rows, side("upperArm", left)] = 1 - e
    w[rows, side("forearm", left)] = e * (1 - h)
    w[rows, side("hand", left)] = h
    # the cap of the shoulder, and more of it on the side against the ribs, stays with the chest
    inner = np.clip((0.2 - np.abs(x)) / 0.05, 0.0, 1.0)
    t = np.clip(smooth(J_SHOULDER - 0.05, J_SHOULDER + 0.055, y) * 0.6 + inner * smooth(J_SHOULDER - 0.12, J_SHOULDER - 0.02, y) * 0.35, 0.0, 0.85)
    w *= (1 - t)[:, None]
    w[:, B["chest"]] += t
    return w


def w_leg(P, s=None, th=None) -> np.ndarray:
    x, y = P[:, 0], P[:, 1]
    left = x > 0
    w = np.zeros((len(P), NB))
    k = smooth(J_KNEE + 0.05, J_KNEE - 0.05, y)
    a = smooth(J_ANKLE + 0.03, J_ANKLE - 0.02, y)
    rows = np.arange(len(P))
    w[rows, side("thigh", left)] = 1 - k
    w[rows, side("shin", left)] = k * (1 - a)
    w[rows, side("foot", left)] = a
    t = smooth(J_HIP - 0.07, J_HIP + 0.06, y) * 0.75
    w *= (1 - t)[:, None]
    w[:, B["hips"]] += t
    return w


def w_foot(P, s=None, th=None) -> np.ndarray:
    w = np.zeros((len(P), NB))
    w[np.arange(len(P)), side("foot", P[:, 0] > 0)] = 1.0
    return w


def w_hand(P, s=None, th=None) -> np.ndarray:
    w = np.zeros((len(P), NB))
    w[np.arange(len(P)), side("hand", P[:, 0] > 0)] = 1.0
    return w


SWAP = np.arange(NB)
for _a, _b in (("upperArm", "forearm"), ("hand", "thigh"), ("shin", "foot")):
    for _n in (_a, _b):
        SWAP[B[_n + "L"]], SWAP[B[_n + "R"]] = B[_n + "R"], B[_n + "L"]


def body(female: bool) -> dict[str, Tube]:
    """the left side and the middle; the right is the left mirrored"""
    f = female
    t: dict[str, Tube] = {}
    # ---- torso: crotch to the base of the neck. (height, half-width, depth ahead, depth behind, centre x, centre z, exponent)
    if not f:
        rows = [(0.790, 0.050, 0.050, 0.055, 0, 0.000, 2.2), (0.84, 0.150, 0.092, 0.106, 0, -0.004, 2.3), (0.90, 0.168, 0.100, 0.118, 0, -0.006, 2.35),
                (0.95, 0.166, 0.102, 0.112, 0, -0.004, 2.3), (1.02, 0.152, 0.100, 0.098, 0, 0.0, 2.25), (1.09, 0.143, 0.098, 0.090, 0, 0.004, 2.2),
                (1.17, 0.150, 0.106, 0.094, 0, 0.004, 2.2), (1.25, 0.164, 0.116, 0.104, 0, 0.0, 2.3), (1.32, 0.174, 0.116, 0.110, 0, -0.004, 2.4),
                (1.375, 0.187, 0.102, 0.108, 0, -0.008, 2.5), (1.405, 0.192, 0.090, 0.102, 0, -0.009, 2.6), (1.425, 0.184, 0.076, 0.092, 0, -0.009, 2.7),
                (1.442, 0.140, 0.066, 0.082, 0, -0.007, 2.4), (1.458, 0.094, 0.060, 0.072, 0, -0.003, 2.2), (1.475, 0.064, 0.056, 0.066, 0, 0.0, 2.0),
                (1.50, 0.05, 0.05, 0.055, 0, 0.004, 2.0)]
    else:
        rows = [(0.795, 0.050, 0.050, 0.055, 0, 0.000, 2.2), (0.84, 0.156, 0.094, 0.112, 0, -0.004, 2.3), (0.90, 0.178, 0.102, 0.126, 0, -0.008, 2.3),
                (0.95, 0.174, 0.100, 0.118, 0, -0.006, 2.25), (1.02, 0.148, 0.094, 0.098, 0, 0.0, 2.2), (1.10, 0.122, 0.087, 0.084, 0, 0.004, 2.15),
                (1.17, 0.130, 0.094, 0.088, 0, 0.006, 2.15), (1.235, 0.146, 0.102, 0.096, 0, 0.004, 2.2), (1.285, 0.153, 0.106, 0.100, 0, 0.0, 2.25),
                (1.33, 0.162, 0.098, 0.102, 0, -0.004, 2.3), (1.375, 0.174, 0.090, 0.098, 0, -0.008, 2.45), (1.405, 0.178, 0.080, 0.092, 0, -0.009, 2.55),
                (1.425, 0.170, 0.068, 0.084, 0, -0.009, 2.65), (1.442, 0.126, 0.058, 0.074, 0, -0.007, 2.4), (1.458, 0.082, 0.052, 0.064, 0, -0.003, 2.2),
                (1.475, 0.055, 0.048, 0.057, 0, 0.0, 2.0), (1.50, 0.045, 0.045, 0.05, 0, 0.004, 2.0)]
    torso = Tube("torso", rows[0][0], NECK_JOIN + 0.014, sides=(22, 10, 6), rings=(22, 9, 4), ends=("pole", "open"), keys=((0.9, 1.09, 1.25, 1.375, 1.425, 1.444, NECK_JOIN), (0.9, 1.09, 1.3, 1.425, NECK_JOIN), (1.05, 1.42)),
                 weights=w_torso).profile(rows)
    if not f:
        torso.bump(1.275, 0.36, 0.05, 0.32, 0.009, both=True)       # the chest
        torso.bump(1.16, 0.0, 0.07, 0.5, 0.004)                      # the belly's line
        torso.bump(0.895, np.pi - 0.42, 0.055, 0.3, 0.012, both=True)
        torso.bump(1.31, np.pi - 0.5, 0.07, 0.32, 0.007, both=True)  # shoulder blades
        torso.bump(1.16, np.pi, 0.16, 0.12, -0.007)                  # the hollow of the back
    else:
        torso.bump(1.268, 0.44, 0.048, 0.34, 0.036, both=True)       # the bust
        torso.bump(1.215, 0.44, 0.03, 0.3, -0.004, both=True)
        torso.bump(0.89, np.pi - 0.42, 0.06, 0.32, 0.016, both=True)
        torso.bump(1.3, np.pi - 0.5, 0.07, 0.32, 0.004, both=True)
        torso.bump(1.14, np.pi, 0.15, 0.12, -0.008)
        torso.bump(1.0, 0.0, 0.05, 0.5, 0.004)
    torso.soften(0.006, 0.05).dome(0, 0.06)
    # The torso runs up into the neck's own surface and ends there, where the head's mesh (which is the neck's too,
    # tools/npc/people/head.py) begins: two coarse surfaces that crossed drew a ragged line round every throat
    from .head import head_sdf
    from .tube import Field, envelope
    neck = envelope([Field(lambda P: head_sdf(P, f, "skull"))], torso, rho_max=0.3, step=0.004)
    k = smooth(NECK_JOIN - 0.024, NECK_JOIN, torso.S)[:, None]
    inside = 0.0015 * smooth(NECK_JOIN, NECK_JOIN + 0.012, torso.S)[:, None]
    torso.R = np.where(neck > 0.0, torso.R * (1 - k) + (neck - inside) * k, torso.R)
    t["torso"] = torso
    # ---- neck
    k = 0.86 if f else 1.0
    rows = [(1.40, 0.062 * k, 0.057 * k, 0.065 * k, 0, -0.004, 2.0), (1.45, 0.055 * k, 0.053 * k, 0.060 * k, 0, 0.0, 2.0),
            (1.50, 0.052 * k, 0.051 * k, 0.057 * k, 0, 0.005, 2.0), (1.575, 0.051 * k, 0.049 * k, 0.055 * k, 0, 0.010, 2.0)]
    # (not meshed: the neck is the torso's top and the head's mesh. Kept as a shape for what is laid round it)
    neck = Tube("neck", 1.40, 1.452, sides=(14, 8, 5), rings=(3, 2, 2), ends=("open", "open"), weights=w_neck, levels=()).profile(rows)
    t["neck"] = neck
    # ---- arm
    k = 0.84 if f else 1.0
    cx = 0.0 if not f else -0.006
    rows = [(1.420, 0.03, 0.03, 0.03, 0.190 + cx, -0.010, 2.0), (1.39, 0.050 * k, 0.057 * k, 0.057 * k, 0.191 + cx, -0.012, 2.0),
            (1.35, 0.054 * k, 0.060 * k, 0.058 * k, 0.194 + cx, -0.013, 2.0), (1.28, 0.047 * k, 0.054 * k, 0.052 * k, 0.199 + cx, -0.018, 2.0),
            (1.21, 0.044 * k, 0.052 * k, 0.048 * k, 0.203 + cx, -0.024, 2.0), (1.14, 0.039 * k, 0.044 * k, 0.043 * k, 0.209, -0.031, 2.0),
            (1.106, 0.038 * k, 0.041 * k, 0.043 * k, 0.212, -0.034, 2.0), (1.06, 0.040 * k, 0.044 * k, 0.042 * k, 0.215, -0.031, 2.0),
            (0.98, 0.034 * k, 0.038 * k, 0.034 * k, 0.220, -0.021, 2.0), (0.90, 0.025 * k, 0.031 * k, 0.028 * k, 0.226, -0.010, 2.1),
            (0.868, 0.022 * k, 0.030 * k, 0.027 * k, 0.228, -0.006, 2.2), (0.845, 0.02 * k, 0.028 * k, 0.026 * k, 0.228, -0.005, 2.2)]
    arm = Tube("arm", 0.845, 1.420, sides=(12, 6, 4), rings=(15, 6, 3), keys=((J_ELBOW + 0.035, J_ELBOW, J_ELBOW - 0.035, 1.35, 0.9), (J_ELBOW, 1.36), (J_ELBOW,)),
               weights=w_arm).profile(rows).dome(1, 0.068).dome(0, 0.01)
    t["arm"] = arm
    # ---- hand: the palm faces the thigh, the fingers hang a little curled
    k = 0.88 if f else 1.0
    rows = [(0.880, 0.020 * k, 0.028 * k, 0.026 * k, 0.228, -0.005, 2.3), (0.848, 0.018 * k, 0.040 * k, 0.034 * k, 0.2295, 0.000, 2.6),
            (0.805, 0.016 * k, 0.044 * k, 0.038 * k, 0.230, 0.004, 3.0), (0.765, 0.012 * k, 0.040 * k, 0.036 * k, 0.228, 0.009, 3.2),
            (0.725, 0.010 * k, 0.036 * k, 0.030 * k, 0.224, 0.014, 3.0), (0.692 + 0.012 * (1 - k), 0.008 * k, 0.026 * k, 0.020 * k, 0.220, 0.017, 2.5)]
    hand = Tube("hand", rows[-1][0], 0.880, sides=(10, 6, 4), rings=(7, 3, 2), ends=("pole", "open"), weights=w_hand,
                regions=lambda P, s, th: np.where((np.sin(th) < -0.35) & (s < 0.86), PALM, SKIN)).profile(rows).dome(0, 0.02)
    t["hand"] = hand
    # ---- leg
    kt, kc = (1.04, 0.93) if f else (1.0, 1.0)                       # a woman's thigh is fuller, her calf and ankle finer
    rows = [(0.990, 0.03, 0.03, 0.03, 0.090, 0.0, 2.0), (0.93, 0.070 * kt, 0.075 * kt, 0.080 * kt, 0.092, 0.0, 2.0), (0.87, 0.084 * kt, 0.088 * kt, 0.094 * kt, 0.094, -0.002, 2.0),
            (0.80, 0.083 * kt, 0.088 * kt, 0.090 * kt, 0.095, 0.0, 2.0), (0.70, 0.074 * kt, 0.082 * kt, 0.078 * kt, 0.0955, 0.004, 2.0),
            (0.60, 0.063 * kt, 0.072 * kt, 0.064, 0.096, 0.008, 2.0), (0.53, 0.055, 0.064, 0.054, 0.0965, 0.010, 2.0), (0.492, 0.052, 0.062, 0.052, 0.097, 0.012, 2.1),
            (0.45, 0.049 * kc, 0.054 * kc, 0.054 * kc, 0.0972, 0.010, 2.0), (0.38, 0.053 * kc, 0.046 * kc, 0.066 * kc, 0.0975, 0.004, 2.0),
            (0.30, 0.047 * kc, 0.042 * kc, 0.058 * kc, 0.098, -0.004, 2.0), (0.20, 0.036 * kc, 0.036 * kc, 0.042 * kc, 0.099, -0.016, 2.0),
            (0.12, 0.031 * kc, 0.034 * kc, 0.036 * kc, 0.0995, -0.026, 2.0), (0.085, 0.032 * kc, 0.038 * kc, 0.036 * kc, 0.100, -0.029, 2.0),
            (0.045, 0.030 * kc, 0.036 * kc, 0.036 * kc, 0.100, -0.030, 2.0)]
    leg = Tube("leg", 0.045, 0.990, sides=(14, 7, 4), rings=(20, 7, 3), keys=((J_KNEE + 0.045, J_KNEE, J_KNEE - 0.045, 0.87, 0.38, 0.09), (J_KNEE, 0.87, 0.36), (J_KNEE,)),
              weights=w_leg).profile(rows)
    leg.bump(J_KNEE, 0.0, 0.03, 0.45, 0.004)
    leg.dome(1, 0.07).dome(0, 0.008)
    t["leg"] = leg
    # ---- foot: slices across its length; angle 0 is its top. (z, half-width, height above its middle, below, centre x, centre y, exponent)
    k = 0.92 if f else 1.0
    rows = [(-0.088 * k, 0.014, 0.022, 0.020, 0.100, 0.030, 2.2), (-0.070 * k, 0.030 * k, 0.046, 0.032, 0.100, 0.033, 2.4), (-0.040 * k, 0.034 * k, 0.060, 0.034, 0.100, 0.035, 2.6),
            (-0.010 * k, 0.036 * k, 0.052, 0.032, 0.101, 0.033, 2.8), (0.030 * k, 0.040 * k, 0.036, 0.028, 0.102, 0.029, 3.0), (0.070 * k, 0.046 * k, 0.024, 0.024, 0.1025, 0.025, 3.2),
            (0.110 * k, 0.048 * k, 0.016, 0.019, 0.1025, 0.020, 3.4), (0.142 * k, 0.043 * k, 0.012, 0.015, 0.1015, 0.016, 3.2), (0.166 * k, 0.03 * k, 0.010, 0.012, 0.099, 0.013, 2.6)]
    foot = Tube("foot", rows[0][0], rows[-1][0], frame=ALONG, sides=(12, 6, 4), rings=(10, 4, 3), weights=w_foot,
                regions=lambda P, s, th: np.where(np.cos(th) < -0.55, SOLE, SKIN)).profile(rows).dome(0, 0.022).dome(1, 0.02)
    t["foot"] = foot
    return t
