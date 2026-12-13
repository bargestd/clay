# The model's long sleeves were made on a mannequin with paddle hands: their cuffs run down over the hand's root, the
# far edge 3 to 7 cm past the wrist and slanted. On a body with hands that cloth is inside the hand and the fit shoves
# it out. The Blender renders show the cuff ending at the wrist, square; so does this: round each forearm (elbow to
# wrist, the body's landmarks) the sleeve from mid-forearm down is drawn back along the arm so its edge, at every angle
# round it, ends 27.5 cm past the elbow (the Bespoke blocks' long sleeves end there, 2 cm short of the wrist). The move
# is a function of points, so what is sewn on the sleeve (the cuff, its buttons) goes with it. Blender's frame: Z up.
import numpy as np

BINS = 24

def _frame(E, W):
    ax = W - E; L = float(np.linalg.norm(ax)); ax = ax / L
    e1 = np.cross(ax, [0.0, 0.0, 1.0]); e1 /= np.linalg.norm(e1); e2 = np.cross(ax, e1)
    return ax, e1, e2, L

def _polar(P, E, ax, e1, e2):
    D = P - E; u = D @ ax; R = D - np.outer(u, ax)
    return u, np.linalg.norm(R, axis=1), np.arctan2(R @ e2, R @ e1)

def sleeve_ends(Q, LM, u_to=0.275, u_from=0.15, reach=0.09):
    """the move of points (a function of points) that ends each long sleeve of the cloth Q square at `u_to` past the
    elbow; LM the body's landmarks in Adam's frame"""
    b = lambda k: np.array([LM[k][0], -LM[k][2], LM[k][1]])
    arms = []
    for sd, s in (('L', 1.0), ('R', -1.0)):
        E, W = b('elbow.' + sd), b('wrist.' + sd)
        ax, e1, e2, L = _frame(E, W)
        u, r, th = _polar(Q, E, ax, e1, e2)
        sel = (u > u_from) & (r < reach) & (Q[:, 0] * s > 0.2)
        if sel.sum() < 12: continue
        k = ((th[sel] + np.pi) / (2 * np.pi) * BINS).astype(int) % BINS
        end = np.full(BINS, np.nan)
        for i in range(BINS):
            if (k == i).any(): end[i] = u[sel][k == i].max()
        if np.isnan(end).all() or np.nanmax(end) < u_to + 0.005: continue
        ok = ~np.isnan(end); idx = np.arange(BINS)
        end = np.interp(idx, idx[ok], end[ok], period=BINS)
        end = (np.roll(end, 1) + 2 * end + np.roll(end, -1)) / 4
        arms.append((s, E, ax, e1, e2, end))
        print('  sleeve', sd, 'ends', round(float(end.min()), 3), 'to', round(float(end.max()), 3), '->', u_to)
    def move(P):
        out = np.zeros_like(P)
        for s, E, ax, e1, e2, end in arms:
            u, r, th = _polar(P, E, ax, e1, e2)
            t = (th + np.pi) / (2 * np.pi) * BINS - 0.5
            ue = np.interp(t, np.arange(BINS), end, period=BINS)
            ue = np.maximum(ue, u_to + 1e-3)
            u2 = np.where(u > u_from, u_from + (u - u_from) * (u_to - u_from) / (ue - u_from), u)
            w = np.clip((reach + 0.03 - r) / 0.03, 0, 1) * (P[:, 0] * s > 0.2)
            out += np.outer((u2 - u) * w, ax)
        return out
    return move, len(arms)
