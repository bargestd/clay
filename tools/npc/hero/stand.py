"""The main character standing straight (body.py's mesh), made without un-posing him: his torso is symmetric to within
5 mm about x = 0 as he came, only his head is turned (16 degrees) and his left arm and leg are posed (the hand on his
thigh, the knee bent up behind). His mesh's halves share their UVs (20 UV islands a side, each with its mirror), so:
his right leg turned out at the hip until its ankle is under the hip (he stood on it, the ankle under his middle),
his left half his right half mirrored, vertex for vertex by UV; his own head (both halves) turned straight, blended
into the body down his neck; his middle on x = 0. His eyes and the rest of his face (body.py's other parts) ride his
head. His frame stays body.py's: y up, +x his left.

    from stand import stand; s = stand()   -> {"pos", "nrm", "uv", "tri", "parts": {name: mesh}}
"""
from __future__ import annotations

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Rot

import body

#: the face's parts in the package (models 1 to 5): eyebrows and eyelashes (hair cards: AlbedoEyeBrown.png and
#: EyelashesAlpha.png are their masks), teeth and gums, eyeballs (EyeAlbedo.png)
PARTS = {"brows": 1, "lashes_upper": 2, "lashes_lower": 3, "teeth": 4, "eyes": 5}
#: his neck, where his own (turned straight) head blends into the mirrored body (m, as he came: his neck turns between
#: 1.35 and 1.40, his jaw is all head)
NECK = (1.30, 1.41)
#: how far round where his penis was his crotch is laid smooth (m)
CROTCH = 0.045
#: where his ankles go, either side of his middle (m; his hip joints are about 9 cm out)
ANKLE_X = 0.09


def smooth(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def islands(tri: np.ndarray, n: int) -> np.ndarray:
    e = np.r_[tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]
    return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)[1]


def partners(pos, uv, lab) -> tuple[np.ndarray, np.ndarray]:
    """each vertex's mirror (the vertex with its UV in the mirror island), and which vertices are on his left"""
    n = len(pos)
    key = np.round(uv * 4096).astype(np.int64)
    # island pairs: islands sharing UVs
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    count = {}
    first = {}
    for v in range(n):
        g = inv[v]
        if g in first and lab[first[g]] != lab[v]:
            p = tuple(sorted((lab[first[g]], lab[v])))
            count[p] = count.get(p, 0) + 1
        first.setdefault(g, v)
    mate = {}
    for (i, j), c in sorted(count.items(), key=lambda t: -t[1]):
        if i not in mate and j not in mate and c >= 5:
            mate[i], mate[j] = j, i
    left = np.zeros(n, bool)
    mirror = np.arange(n)
    for i, j in mate.items():
        if i > j:
            continue
        vi, vj = np.flatnonzero(lab == i), np.flatnonzero(lab == j)
        li = pos[vi, 0].mean() > pos[vj, 0].mean()
        a, b = (vi, vj) if li else (vj, vi)
        left[a] = True
        d, k = cKDTree(uv[b]).query(uv[a])
        mirror[a] = b[k]
        d2, k2 = cKDTree(uv[a]).query(uv[b])
        mirror[b] = a[k2]
    print(f"  {len(mate) // 2} island pairs; {(~np.isin(lab, list(mate))).sum()} vertices in unpaired islands")
    return mirror, left


def stand() -> dict:
    b = body.body()
    pos, uv, tri = b["pos"], b["uv"], b["tri"]
    n = len(pos)
    lab = islands(tri, n)
    mirror, left = partners(pos, uv, lab)
    # (his middle: a vertex and its mirror in the same place)
    mid = np.linalg.norm(pos - pos[mirror], axis=1) < 1e-4
    mid &= mirror != np.arange(n)
    # the places, welded across the UV seams (the rip's two sides of a seam can be 0.1 mm apart)
    pr = cKDTree(pos).query_pairs(2e-4, output_type="ndarray")
    np_, pid = connected_components(coo_matrix((np.ones(len(pr)), (pr[:, 0], pr[:, 1])), shape=(n, n)), directed=False)
    t = pid[tri]
    e = np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]

    # his middle's drift by height (below his neck), taken out
    my = pos[mid & (pos[:, 1] < NECK[0])]
    bins = np.arange(0.6, NECK[0] + 0.05, 0.05)
    cy, cx = [], []
    for y0 in bins:
        s = (my[:, 1] >= y0 - 0.05) & (my[:, 1] < y0 + 0.05)
        if s.sum() >= 3:
            cy.append(y0), cx.append(np.median(my[s, 0]))
    drift = np.interp(pos[:, 1], cy, cx)

    # his right leg (the places below his waist joined to his feet, not his hands), turned out at the hip
    pl = np.zeros(np_)
    pl[pid] = pos[:, 1]
    keep = (pl[e[:, 0]] < 0.97) & (pl[e[:, 1]] < 0.97)
    comp = connected_components(coo_matrix((np.ones(keep.sum()), (e[keep, 0], e[keep, 1])), shape=(np_, np_)), directed=False)[1]
    legs = comp[pid] == comp[pid[np.argmin(pos[:, 1])]]
    right = ~left & ~mid
    rl = legs & right
    thigh = rl & (pos[:, 1] > 0.70) & (pos[:, 1] < 0.75) & (pos[:, 0] < -0.04)
    knee = rl & (pos[:, 1] > 0.45) & (pos[:, 1] < 0.50)
    ankle = rl & (pos[:, 1] > 0.07) & (pos[:, 1] < 0.11)
    # (each cross-section's middle: the middle of its extent, as its vertices crowd where the detail is)
    tc, kc, ac = [(pos[m].min(0) + pos[m].max(0)) / 2 for m in (thigh, knee, ankle)]
    hip = tc + (tc - kc) * (0.92 - tc[1]) / (tc[1] - kc[1])
    a0 = np.arctan2(ac[0] - hip[0], hip[1] - ac[1])
    a1 = np.arctan2(-ANKLE_X - hip[0], hip[1] - ac[1])
    turn = a1 - a0
    # (all of it below his knee; above, not what lies near his middle)
    w = smooth((hip[1] + 0.02 - pos[:, 1]) / 0.14) * np.maximum(smooth((-pos[:, 0] - 0.03) / 0.05), smooth((0.62 - pos[:, 1]) / 0.1)) * rl
    c, s = np.cos(turn * w), np.sin(turn * w)
    dx, dy = pos[:, 0] - hip[0], pos[:, 1] - hip[1]
    bod = pos.copy()
    bod[:, 0] = hip[0] + c * dx - s * dy
    bod[:, 1] = hip[1] + s * dx + c * dy
    print(f"  his right hip at {hip.round(3)}, ankle at x {ac[0]:+.3f}: the leg turned out {np.degrees(turn):.1f} degrees")
    bod[:, 0] -= drift
    # (and each middle vertex's own drift from that, taken out of the right half near it, so his middle has no ridge)
    mv = np.flatnonzero(mid & ~left & (pos[:, 1] < NECK[1]))
    near = right & (np.abs(bod[:, 0]) < 0.03)
    k = cKDTree(pos[mv][:, 1:]).query(pos[near][:, 1:])[1]
    bod[near, 0] -= bod[mv[k], 0] * (1 - smooth(np.abs(bod[near, 0]) / 0.03))
    bod[mid, 0] = 0.0
    bod[left] = bod[mirror[left]] * [-1, 1, 1]

    # his own head, turned straight (the turn that takes his head's left-right axis onto x, about his neck)
    hl = left & ~mid & (pos[:, 1] > NECK[1] - 0.02) & (np.linalg.norm(pos - pos[mirror], axis=1) > 0.01)
    axis = pos[hl] - pos[mirror[hl]]
    axis = (axis / np.linalg.norm(axis, axis=1, keepdims=True)).mean(0)
    R = Rot.align_vectors([[1, 0, 0]], [axis])[0]
    nk = (pos[:, 1] > NECK[0]) & (pos[:, 1] < NECK[0] + 0.04)
    pivot = np.array([0.0, NECK[0] + 0.02, pos[nk, 2].mean()])
    head = R.apply(pos - pivot) + pivot
    shift = ((head[hl] + head[mirror[hl]]) / 2)[:, 0].mean()
    head[:, 0] -= shift
    yaw, pitch, roll = R.as_euler("yxz", degrees=True)
    print(f"  his head turned straight: {yaw:+.1f} about up, {roll:+.1f} sideways")
    k = smooth((pos[:, 1] - NECK[0]) / (NECK[1] - NECK[0]))[:, None]
    out = (1 - k) * bod + k * head

    # his penis and scrotum taken off (Kobina, 31 Oct 2026: "remove his penis"): their islands, both halves of each (all
    # within 4 cm of his middle, between 0.68 and 0.81 m up, in front of his crotch), and the hole they leave closed by
    # a fan to its middle, which is lifted onto the surface round it
    gen = np.zeros(n, bool)
    for il in np.unique(lab):
        m = lab == il
        p = pos[m]
        if np.abs(p[:, 0]).max() < 0.04 and p[:, 1].min() > 0.68 and p[:, 1].max() < 0.81 and p[:, 2].min() > -0.08:
            gen |= m
    tri = tri[~gen[tri].any(1)]
    t = pid[tri]
    d = np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]
    key = np.sort(d, 1)
    _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    rim = d[cnt[inv.reshape(-1)] == 1]
    pp = np.zeros((np_, 3))
    pp[pid] = out
    rim = rim[(np.abs(pp[rim[:, 0], 0]) < 0.06) & (pp[rim[:, 0], 1] > 0.62) & (pp[rim[:, 0], 1] < 0.86)]
    rep = np.zeros(np_, np.int64)
    rep[pid[::-1]] = np.arange(n)[::-1]
    loops = connected_components(coo_matrix((np.ones(len(rim)), (rim[:, 0], rim[:, 1])), shape=(np_, np_)), directed=False)[1]
    new_p, new_uv, new_t = [], [], []
    for lp in np.unique(loops[rim[:, 0]]):
        r = rim[loops[rim[:, 0]] == lp]
        c = n + len(new_p)
        ring = np.unique(r)
        new_p.append(pp[ring].mean(0))
        new_uv.append(uv[rep[ring[0]]])
        # (each rim edge as the triangle beside it runs, turned round, to the middle)
        new_t += [[rep[b], rep[a], c] for a, b in r]
    out = np.r_[out, np.array(new_p).reshape(-1, 3)]
    uv = np.r_[uv, np.array(new_uv).reshape(-1, 2)]
    tri = np.r_[tri, np.array(new_t, np.int64).reshape(-1, 3)]
    pid = np.r_[pid, np_ + np.arange(len(new_p))]
    np_ += len(new_p)
    t = pid[tri]
    # (the penis was set into a hollow: the front of his crotch within CROTCH of the highest hole's middle, the hollow and
    # its rim, laid as a membrane across from the surface round it)
    pp = np.zeros((np_, 3))
    pp[pid] = out
    top = np.array(new_p)[np.argmax(np.array(new_p)[:, 1])]
    used = np.zeros(np_, bool)
    used[t.ravel()] = True
    inner = used & (np.linalg.norm(pp - top, axis=1) < CROTCH) & (pp[:, 2] > top[2] - 0.03)
    inner[np_ - len(new_p):] = True
    e = np.unique(np.sort(np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]], 1), axis=0)
    A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(np_, np_)).tocsr()
    ii = np.flatnonzero(inner)
    deg = np.asarray(A.sum(1)).ravel()
    L = (coo_matrix((deg[ii], (np.arange(len(ii)), np.arange(len(ii)))), shape=(len(ii), len(ii))) - A[ii][:, ii]).tocsc()
    rhs = A[ii][:, np.flatnonzero(~inner)] @ pp[~inner]
    pp[ii] = spsolve(L, rhs)
    out = pp[pid]
    print(f"  his crotch laid smooth over {len(ii)} places")
    print(f"  his penis and scrotum off ({gen.sum()} vertices): {len(new_p)} hole(s) of {len(new_t)} rim edges closed")

    # normals, welded across the UV seams
    fn = np.cross(out[tri[:, 1]] - out[tri[:, 0]], out[tri[:, 2]] - out[tri[:, 0]])
    vn = np.zeros((np_, 3))
    np.add.at(vn, t.ravel(), np.repeat(fn, 3, axis=0))
    vn = vn[pid]
    vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12

    parts = {}
    for name, i in PARTS.items():
        p = body.clean(*body.read_obj(f"model_{i}.obj"))
        hp = R.apply(p["pos"] - pivot) + pivot
        hp[:, 0] -= shift
        parts[name] = {"pos": hp, "nrm": R.apply(p["nrm"]), "uv": p["uv"], "tri": p["tri"]}
    sym = np.abs(out[:n][left] * [-1, 1, 1] - out[mirror[left]]).max(1)
    print(f"  standing: {len(out)} vertices, {len(tri)} triangles, {out.min(0).round(3)} .. {out.max(0).round(3)}; "
          f"halves differ by {np.percentile(sym, 50) * 1000:.1f} mm (median, the head's own)")
    return {"pos": out, "nrm": vn, "uv": uv, "tri": tri, "parts": parts}
