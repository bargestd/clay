"""The pedestrians' rig: spiderbench's 18 bones, kept as they are so that its clips (and the gait baked for it by
tools/npc/gait_bake.mjs) drive the new models. Model space: X the person's left, Y up, Z forward, feet on y = 0."""
from __future__ import annotations

import numpy as np

BONES = [
    ("hips", -1, (0.0, 0.9359, 0.0)), ("spine", 0, (0.0, 1.0559, 0.0)), ("chest", 1, (0.0, 1.2359, 0.0)),
    ("neck", 2, (0.0, 1.4259, 0.0)), ("head", 3, (0.0, 1.5109, 0.005)),
    ("upperArmL", 2, (0.185, 1.3809, -0.01)), ("forearmL", 5, (0.212, 1.1059, -0.035)), ("handL", 6, (0.228, 0.8643, -0.005)),
    ("upperArmR", 2, (-0.185, 1.3809, -0.01)), ("forearmR", 8, (-0.212, 1.1059, -0.035)), ("handR", 9, (-0.228, 0.8643, -0.005)),
    ("thighL", 0, (0.093, 0.912, 0.0)), ("shinL", 11, (0.097, 0.4918, 0.012)), ("footL", 12, (0.1, 0.0812, -0.03)),
    ("thighR", 0, (-0.093, 0.912, 0.0)), ("shinR", 14, (-0.097, 0.4918, 0.012)), ("footR", 15, (-0.1, 0.0812, -0.03)),
    ("prop", 10, (-0.228, 0.8643, -0.005)),
]
NB = len(BONES)
B = {name: k for k, (name, _, _) in enumerate(BONES)}
HEAD = np.array([h for _, _, h in BONES], np.float64)
PARENT = [p for _, p, _ in BONES]

# regions: the shader's colour classes (spiderbench's numbering where it had one)
SKIN, TOP, BOTTOM, SHOES, HAIR, OUTER, ACC, DARK, WHITE, SCREEN, PHONE, LIP, EYE = range(13)
# new here: the head's skin (the painted face and the cropped hair lie on it), a sole, gold, the palm of a hand
FACE, SOLE, GOLD, PALM = 13, 14, 15, 16
# and the white of an eye that is a shape of its own (Kobina's Sketchfab people, lowpoly.py), softer than WHITE
SCLERA = 17

# optional parts: a vertex with one of these bits is drawn for the people whose mask has it
O_GLASSES, O_BAG, O_CAP, O_JEWEL, O_OPEN, O_CLOSED, O_LOAD, O_BAND = 1, 2, 4, 8, 16, 32, 64, 128


def smooth(a: float, b: float, x):
    t = np.clip((np.asarray(x, np.float64) - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def side(name: str, left) -> np.ndarray:
    """the index of a limb's bone on the left or the right, per vertex"""
    return np.where(left, B[name + "L"], B[name + "R"])


def pack_weights(w: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Dense weights (n, bones) -> the four heaviest as indices and bytes that sum to 255, heaviest first."""
    order = np.argsort(-w, axis=1)[:, :4]
    top = np.take_along_axis(w, order, 1)
    top = np.where(top < 0.02, 0.0, top)
    top /= np.maximum(top.sum(1, keepdims=True), 1e-9)
    q = np.floor(top * 255.0 + 0.5).astype(np.int64)
    q[:, 0] += 255 - q.sum(1)
    order = np.where(q > 0, order, 0)
    return order.astype(np.uint8), q.astype(np.uint8)
