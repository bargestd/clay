"""The six drinks' bottles as shapes (20 Dec 2026, Kobina: "the bottles don't look like bottles ... all bottles look alike
and lack character"): one outline each, which the close meshes (close.py), the near and middle ones (hawkers.py) and the
baked pictures of them (bake.py) are all made from, so a level's change keeps the shape. Metres. Plain numpy: Blender's
Python reads it too."""
import math

import numpy as np

# key points (height, radius) of the big shape; `label` where the print goes (from, to) and its ring of wall is straight;
# `ribs` the rings pressed into the wall: (from, to, apart, deep); `flutes` grooves down the wall: (from, to, deep, how far
# each turns round over its length, in grooves); `drink` what light is left after 5 cm of it; `murk` how far it is cloudy;
# `neck` the finish under the cap; `cap` radius, height, colour
B = {
    # a blue-capped half litre of table water: straight, ringed above and below its clear label
    'water': dict(H=0.222, fill=0.186, label=(0.086, 0.134), drink=(0.90, 0.965, 0.985), murk=0.0, neck=0.0125, cap=(0.0150, 0.0155, '#1560c0'), glow='#dcecf2',
                  key=[(0, 0.0225), (0.004, 0.0290), (0.013, 0.0325), (0.030, 0.0330), (0.082, 0.0330), (0.0845, 0.0318), (0.086, 0.0318), (0.134, 0.0318), (0.1355, 0.0318), (0.139, 0.0330), (0.158, 0.0328),
                       (0.171, 0.0295), (0.183, 0.0215), (0.193, 0.0148), (0.199, 0.0125), (0.206, 0.0125)],
                  ribs=[(0.022, 0.080, 0.0115, 0.0015), (0.1405, 0.160, 0.0098, 0.0012)], flutes=[]),
    # an orange drink: pinched at the waist to hold, its flutes turned like a screw
    'citro': dict(H=0.212, fill=0.180, label=(0.100, 0.149), drink=(0.96, 0.40, 0.04), murk=0.72, neck=0.0125, cap=(0.0150, 0.0155, '#f07a12'), glow='#f79a1e',
                  key=[(0, 0.0215), (0.004, 0.0285), (0.014, 0.0328), (0.030, 0.0325), (0.046, 0.0290), (0.060, 0.0268), (0.074, 0.0285), (0.088, 0.0318), (0.0955, 0.0328), (0.099, 0.0320), (0.100, 0.0320),
                       (0.149, 0.0320), (0.150, 0.0320), (0.1535, 0.0328), (0.164, 0.0312), (0.176, 0.0245), (0.186, 0.0165), (0.192, 0.0125), (0.197, 0.0125)],
                  ribs=[], flutes=[(0.024, 0.093, 0.0016, 2.2)]),
    # the cola: a waisted, skirted contour bottle, flutes straight down it, its label round the chest
    'kola': dict(H=0.232, fill=0.196, label=(0.112, 0.151), drink=(0.23, 0.052, 0.010), murk=0.05, neck=0.0125, cap=(0.0150, 0.0155, '#d0161d'), glow='#2a0d06',
                 key=[(0, 0.0210), (0.004, 0.0270), (0.016, 0.0302), (0.036, 0.0300), (0.060, 0.0268), (0.076, 0.0262), (0.092, 0.0288), (0.106, 0.0318), (0.1105, 0.0322), (0.112, 0.0318), (0.151, 0.0318),
                      (0.1525, 0.0322), (0.166, 0.0298), (0.182, 0.0238), (0.199, 0.0168), (0.210, 0.0125), (0.217, 0.0125)],
                 ribs=[], flutes=[(0.020, 0.106, 0.0015, 0.0), (0.156, 0.194, 0.0010, 0.0)]),
    # the energy drink: slim, tall in the neck, a black sleeve and a gold cap, the drink a hard red
    'sika': dict(H=0.208, fill=0.176, label=(0.030, 0.092), drink=(0.80, 0.10, 0.035), murk=0.16, neck=0.0125, cap=(0.0150, 0.0165, '#d9a413'), glow='#c22a12',
                 key=[(0, 0.0200), (0.004, 0.0258), (0.013, 0.0290), (0.026, 0.0295), (0.029, 0.0288), (0.030, 0.0288), (0.092, 0.0288), (0.0935, 0.0288), (0.097, 0.0296), (0.106, 0.0290), (0.118, 0.0240),
                      (0.132, 0.0192), (0.152, 0.0162), (0.172, 0.0140), (0.185, 0.0125), (0.192, 0.0125)],
                 ribs=[(0.134, 0.168, 0.0085, 0.0008)], flutes=[]),
    # the malt: short and stout, brown plastic, round shoulders
    'asase': dict(H=0.176, fill=0.146, label=(0.046, 0.090), drink=(0.20, 0.070, 0.016), murk=0.10, neck=0.0130, cap=(0.0155, 0.0150, '#c79a2e'), glow='#241006',
                  key=[(0, 0.0230), (0.004, 0.0288), (0.012, 0.0318), (0.040, 0.0322), (0.044, 0.0315), (0.046, 0.0306), (0.090, 0.0306), (0.0915, 0.0315), (0.096, 0.0322), (0.106, 0.0320), (0.119, 0.0298),
                       (0.131, 0.0240), (0.141, 0.0170), (0.149, 0.0135), (0.162, 0.0130)],
                  ribs=[(0.017, 0.038, 0.0072, 0.0009)], flutes=[]),
    # home style hibiscus: a square-shouldered jar of a bottle with a wide white cap
    'sobolo': dict(H=0.190, fill=0.158, label=(0.044, 0.106), drink=(0.60, 0.030, 0.085), murk=0.14, neck=0.0178, cap=(0.0205, 0.0175, '#f2f0ea'), glow='#7a0a26',
                   key=[(0, 0.0235), (0.004, 0.0290), (0.012, 0.0316), (0.038, 0.0320), (0.042, 0.0311), (0.044, 0.0310), (0.106, 0.0310), (0.1075, 0.0311), (0.112, 0.0320), (0.130, 0.0320), (0.142, 0.0300),
                        (0.152, 0.0238), (0.160, 0.0184), (0.164, 0.0178), (0.174, 0.0178)],
                   ribs=[(0.016, 0.037, 0.0100, 0.0012), (0.114, 0.130, 0.0080, 0.0010)], flutes=[]),
}
NAMES = list(B)


def radius(name, y):
    """the big shape's radius at heights: a smooth curve through its points that never swings past them"""
    k = np.array(B[name]['key'])
    x, v = k[:, 0], k[:, 1]
    h = np.diff(x)
    d = np.diff(v) / h
    m = np.zeros(len(x))
    for i in range(1, len(x) - 1):
        if d[i - 1] * d[i] > 0:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    m[0], m[-1] = d[0], d[-1]
    y = np.clip(np.atleast_1d(np.asarray(y, float)), x[0], x[-1])
    i = np.clip(np.searchsorted(x, y, 'right') - 1, 0, len(h) - 1)
    t = (y - x[i]) / h[i]
    return (1 + 2 * t) * (1 - t) ** 2 * v[i] + t * (1 - t) ** 2 * h[i] * m[i] + t * t * (3 - 2 * t) * v[i + 1] + t * t * (t - 1) * h[i] * m[i + 1]


def widest(name):
    return max(r for _, r in B[name]['key'])


def dent(name, y, turn=0.0):
    """how far the pressed rings and grooves go in at heights, `turn` a place round it in grooves (metres)"""
    y = np.asarray(y, float)
    out = np.zeros(np.broadcast(y, turn).shape)
    ease = lambda a, b, e: np.clip((y - a) / e, 0, 1) * np.clip((b - y) / e, 0, 1)
    for a, b, apart, deep in B[name]['ribs']:
        q = 0.5 - 0.5 * np.cos((y - a) / apart * 2 * math.pi)
        out = out + deep * q ** 1.6 * np.minimum(1, ease(a, b, apart * 0.4))
    for a, b, deep, way in B[name]['flutes']:
        q = 0.5 - 0.5 * np.cos((turn + way * (y - a) / (b - a)) * 2 * math.pi)
        s = ease(a, b, 0.012)
        out = out + deep * q ** 0.7 * s * s * (3 - 2 * s)
    return out


def rings(name, n):
    """`n` heights that keep the big shape best (its ends, the label's edges and the fill line always among them)"""
    d = B[name]
    top = d['key'][-1][0]
    y = np.linspace(0, top, 600)
    r = radius(name, y)
    keep = {0, len(y) - 1} | {int(np.argmin(abs(y - v))) for v in (*d['label'], d['fill'])}
    while len(keep) < n:
        k = sorted(keep)
        e = abs(r - np.interp(y, y[k], r[k])) + 2e-6 * np.minimum(*[np.array([min(abs(i - q) for q in side) if len(side := [q for q in k if (q <= i if s else q >= i)]) else 0 for i in range(len(y))]) for s in (0, 1)])
        keep.add(int(np.argmax(e)))
    return y[sorted(keep)]
