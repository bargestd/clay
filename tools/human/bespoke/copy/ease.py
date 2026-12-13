# A garment carried onto another body keeps its own ease from its model's body, so where that body was slimmer (the
# forearm under a long sleeve, the hips under a tucked hem, the shin) the cloth comes out inside ours. The fit then
# shoves it out and strains it. The blocks hold the cloth at least 5 mm off the skin everywhere; so does this: each of
# the main cloth's points is moved out along the skin's normal to 5 mm off it, the move smoothed over 1.2 cm so it
# eases rather than creases, a few times over, then the last few millimetres made up point by point. Every piece on it
# moves with the cloth under it (the move is a function of points). Blender's frame: Z up.
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

def ease(Q, body, cmin=0.005, sigma=0.012, rounds=4):
    """the move of points (a function of points) that holds the cloth Q at least `cmin` off the body (a BVHTree)"""
    n = len(Q)
    kd = KDTree(n)
    for i, p in enumerate(Q): kd.insert(p, i)
    kd.balance()
    near = [kd.find_range(p, 2.5 * sigma) for p in Q]
    def need(P):
        out = np.zeros_like(P)
        for i, p in enumerate(P):
            hit = body.find_nearest(Vector(p))
            if hit[0] is None: continue
            loc, nrm = np.array(hit[0]), np.array(hit[1])
            s = float(np.dot(p - loc, nrm))
            if s < cmin: out[i] = nrm * (cmin - s)
        return out
    D = np.zeros_like(Q)
    for _ in range(rounds):
        push = need(Q + D)
        if not push.any(): break
        sm = np.zeros_like(push)
        for i, res in enumerate(near):
            ix = np.array([r[1] for r in res]); d = np.array([r[2] for r in res])
            w = np.exp(-d * d / (2 * sigma * sigma))
            # (the greatest push near each point, spread: the smoothing mustn't wash a narrow push out)
            sm[i] = (push[ix] * w[:, None]).sum(0) / w.sum() + 0.5 * push[i]
        D = D + sm
    D = D + need(Q + D)
    most = float(np.linalg.norm(D, axis=1).max()) if n else 0.0
    kd2 = KDTree(n)
    for i, p in enumerate(Q): kd2.insert(p, i)
    kd2.balance()
    def move(P):
        out = np.zeros_like(P)
        for i, p in enumerate(P):
            res = kd2.find_n(p, 8)
            ix = np.array([r[1] for r in res]); d = np.array([r[2] for r in res])
            w = np.exp(-(d * d - d[0] * d[0]) / (2 * 0.006 ** 2))
            out[i] = (D[ix] * w[:, None]).sum(0) / w.sum()
        return out
    return move, most, D
