# A shirt carried onto the women's reference spans its front's hollows as cloth does: under the bust it hangs from the
# bust's fullest point to where it is held (the waist, tucked; its hem, worn out), not into the hollow under it. Per
# column across the front, the cloth's forward reach up the body has its upper hull taken (the taut line over the
# hollows), the gap smoothed, and every point there moved forward by it. Blender's frame: Z up, the front -Y.
import numpy as np

def upper_hull(z, f):
    """the indices of the points (z ascending) on the upper hull of (z, f)"""
    h = []
    for i in range(len(z)):
        while len(h) >= 2:
            a, b = h[-2], h[-1]
            if (z[b] - z[a]) * (f[i] - f[a]) - (f[b] - f[a]) * (z[i] - z[a]) >= 0: h.pop()
            else: break
        h.append(i)
    return h

def blur(G, s):
    """a separable Gaussian of `s` cells, the empty cells (nan) left out of it"""
    if s <= 0: return G
    k = np.arange(-int(3 * s), int(3 * s) + 1); w = np.exp(-k * k / (2 * s * s))
    M = ~np.isnan(G); V = np.where(M, G, 0.0); W = M.astype(float)
    for ax in (0, 1):
        V = np.apply_along_axis(lambda r: np.convolve(r, w, 'same'), ax, V)
        W = np.apply_along_axis(lambda r: np.convolve(r, w, 'same'), ax, W)
    return np.where(W > 1e-6, V / np.maximum(W, 1e-6), 0.0)

def bridge(Q, z_lo, z_hi, xmax=0.2, cell=0.01, smooth=1.5):
    """the forward move of each point in front (a function of points), from the cloth's points Q"""
    xs = np.arange(-xmax, xmax + 1e-9, cell); zs = np.arange(z_lo, z_hi + 1e-9, cell)
    F = Q[(Q[:, 1] < 0.0) & (Q[:, 2] >= z_lo - cell) & (Q[:, 2] <= z_hi + cell)]
    G = np.full((len(xs), len(zs)), np.nan)
    for i, x in enumerate(xs):
        col = F[np.abs(F[:, 0] - x) < cell]
        if len(col) < 6: continue
        f = np.full(len(zs), np.nan)
        for j, z in enumerate(zs):
            sel = col[np.abs(col[:, 2] - z) < cell]
            if len(sel): f[j] = (-sel[:, 1]).max()
        ok = np.where(~np.isnan(f))[0]
        if len(ok) < 3: continue
        zz, ff = zs[ok], f[ok]
        h = upper_hull(zz, ff)
        G[i, ok] = np.maximum(0.0, np.interp(zz, zz[h], ff[h]) - ff)
    # (held where it is held: nothing at its foot and its top)
    G = blur(G, smooth)
    G[:, 0] = 0; G[:, -1] = 0
    def move(P):
        gi = (P[:, 0] + xmax) / cell; gj = (P[:, 2] - z_lo) / cell
        i0 = np.clip(np.floor(gi).astype(int), 0, len(xs) - 2); j0 = np.clip(np.floor(gj).astype(int), 0, len(zs) - 2)
        fi = np.clip(gi - i0, 0, 1); fj = np.clip(gj - j0, 0, 1)
        v = (G[i0, j0] * (1 - fi) * (1 - fj) + G[i0 + 1, j0] * fi * (1 - fj) + G[i0, j0 + 1] * (1 - fi) * fj + G[i0 + 1, j0 + 1] * fi * fj)
        inside = (gi >= 0) & (gi <= len(xs) - 1) & (gj >= 0) & (gj <= len(zs) - 1)
        # (the front alone: from the side (Y 0) to 3 cm in front of it, eased in)
        t = np.clip(-P[:, 1] / 0.03, 0, 1); w = t * t * (3 - 2 * t)
        out = np.zeros_like(P); out[:, 1] = -np.where(inside, v, 0.0) * w
        return out
    return move, float(np.nanmax(G)) if G.size else 0.0
