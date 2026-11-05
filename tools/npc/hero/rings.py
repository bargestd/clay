"""The main character's clothes' rings (Kobina, 31 Oct 2026: "make the clothing for the hero editable ... show me rings
around his clothing for sizing the clothing in those areas"): where each ring stands round a garment in his rest pose
(skeleton 2's), and how much of each ring each of a garment's vertices goes with. The game's shader moves each vertex as
its rings move (src/npc/heroRings.ts: a ring's height, turn, size and place round him, as the editor sets them), as
skinning moves it with its bones.

The rings, each with a frame (u across it, n along the garment: "height", w across the other way) and its two radii:
- the trousers: the waist, the hips (round the seat, halfway down to the thighs' rings); on each leg the thigh, knee, shin and
  foot (the hem);
- the tee: the neck, the chest at the armpits, the belly, the waist (the hem); on each sleeve its top and its end;
- the hat: its top and its bottom (where the crown meets the brim);
- each shoe: its front, its middle and its opening (where the foot goes in).
A right side's ring has the left's frame mirrored (a left-handed frame), so the same numbers move both alike.

    from rings import define, bind; rs = define(meshes); ri, rw = bind("pants", mesh, rs)
"""
from __future__ import annotations

import numpy as np

import dress as dress_mod
import rig

#: the rings' order (the shader's ring index): id, garment, the editor's ring it is (both sides of a pair are one), side
ORDER = [
    ("pants_waist", "pants", "waist", None), ("pants_hip", "pants", "hip", None),
    ("pants_thigh_l", "pants", "thigh", "l"), ("pants_thigh_r", "pants", "thigh", "r"),
    ("pants_knee_l", "pants", "knee", "l"), ("pants_knee_r", "pants", "knee", "r"),
    ("pants_shin_l", "pants", "shin", "l"), ("pants_shin_r", "pants", "shin", "r"),
    ("pants_foot_l", "pants", "foot", "l"), ("pants_foot_r", "pants", "foot", "r"),
    ("tee_neck", "tee", "neck", None), ("tee_chest", "tee", "chest", None), ("tee_belly", "tee", "belly", None), ("tee_waist", "tee", "waist", None),
    ("tee_sleeve_top_l", "tee", "sleeve_top", "l"), ("tee_sleeve_top_r", "tee", "sleeve_top", "r"),
    ("tee_sleeve_end_l", "tee", "sleeve_end", "l"), ("tee_sleeve_end_r", "tee", "sleeve_end", "r"),
    ("hat_top", "hat", "top", None), ("hat_bottom", "hat", "bottom", None),
    ("shoes_front_l", "shoes", "front", "l"), ("shoes_front_r", "shoes", "front", "r"),
    ("shoes_middle_l", "shoes", "middle", "l"), ("shoes_middle_r", "shoes", "middle", "r"),
    ("shoes_opening_l", "shoes", "opening", "l"), ("shoes_opening_r", "shoes", "opening", "r"),
]
INDEX = {r[0]: i for i, r in enumerate(ORDER)}
MX = np.diag([-1.0, 1.0, 1.0])


def frame(n: np.ndarray, across: np.ndarray) -> np.ndarray:
    """a right-handed frame (columns u, n, w) with n along `n` and u as near `across` as is square to it"""
    n = n / np.linalg.norm(n)
    u = across - n * (across @ n)
    u /= np.linalg.norm(u)
    return np.c_[u, n, np.cross(u, n)]


def ring_at(p: np.ndarray, centre: np.ndarray, B: np.ndarray, band: float = 0.012) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """the ring of points `p` within `band` of the plane through `centre` square to B's n: its middle (in the plane,
    from the points' extents), its frame, and its two radii (along u and w)"""
    q = (p - centre) @ B
    on = np.abs(q[:, 1]) < band
    if on.sum() < 4:
        on = np.argsort(np.abs(q[:, 1]))[:12]
    lo, hi = q[on].min(0), q[on].max(0)
    mid = (lo + hi) / 2
    mid[1] = 0.0
    return centre + B @ mid, B, np.maximum((hi - lo)[[0, 2]] / 2, 0.01)


def loops(pos: np.ndarray, tri: np.ndarray) -> list[np.ndarray]:
    """the mesh's open edges as loops: each loop's points"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    pid, n = dress_mod.welded(pos, tri)
    t = pid[tri]
    d = np.sort(np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]], 1)
    u, cnt = np.unique(d, axis=0, return_counts=True)
    e = u[cnt == 1]
    lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)[1]
    pp = np.zeros((n, 3))
    pp[pid] = pos
    return [pp[np.unique(e[lab[e[:, 0]] == k])] for k in np.unique(lab[e[:, 0]])]


def define(meshes: dict, shirt: str) -> list[dict]:
    """every ring of ORDER, the tee's round shirt `shirt` (a mesh of dress.SHIRTS): its id, garment, editor ring, side,
    centre, frame (u, n, w by columns), radii"""
    H = rig.skeleton()
    out = {}

    def put(rid, centre, B, radii):
        out[rid] = {"centre": centre, "frame": B, "radii": radii}

    up, x = np.array([0.0, 1.0, 0.0]), np.array([1.0, 0.0, 0.0])
    # the trousers: the waist round all of them; the legs' rings each round its own leg
    p = meshes["pants"]["pos"]
    B = frame(up, x)
    top, low = p[:, 1].max(), p[:, 1].min()
    put("pants_waist", *ring_at(p, np.array([0, top - 0.025, 0]), B))
    # (the hips: round the seat, halfway between the waist's ring and the thighs'; Kobina, 1 Nov 2026: "add one more ring
    # between the thigh and waist")
    hy = (top - 0.025 + (H[11, 1] + H[12, 1]) / 2) / 2
    put("pants_hip", *ring_at(p, np.array([0, hy, 0]), B))
    for side, s, (hip, knee, ankle) in (("l", 1, (11, 12, 13)), ("r", -1, (14, 15, 16))):
        leg = p[p[:, 0] * s > 0.01]
        Bs = B if s > 0 else MX @ B
        for name, y in (("thigh", (H[hip, 1] + H[knee, 1]) / 2), ("knee", H[knee, 1]), ("shin", (H[knee, 1] + H[ankle, 1]) / 2), ("foot", low + 0.03)):
            put(f"pants_{name}_{side}", *ring_at(leg, np.array([H[hip, 0], y, 0]), Bs))
    # the tee: its body's rings round its body (not the sleeves); a sleeve's square to the upper arm
    t, tw = meshes[shirt]["pos"], meshes[shirt]["W"]
    arm = tw[:, 5:11].sum(1) > 0.5
    body = t[~arm]
    ttop, tlow = t[:, 1].max(), t[:, 1].min()
    collar = t[(t[:, 1] > ttop - 0.03) & (np.abs(t[:, 0]) < 0.1)]
    put("tee_neck", *ring_at(collar, np.array([0, collar[:, 1].mean(), 0]), B, band=0.03))
    chest = H[5, 1] - 0.1
    put("tee_chest", *ring_at(body, np.array([0, chest, 0]), B))
    put("tee_belly", *ring_at(body, np.array([0, (chest + tlow + 0.03) / 2, 0]), B))
    put("tee_waist", *ring_at(body, np.array([0, tlow + 0.03, 0]), B))
    BL = frame(H[5] - H[6], x)
    for side, s, (sh, el) in (("l", 1, (5, 6)), ("r", -1, (8, 9))):
        Bl = BL if s > 0 else MX @ BL
        # (the sleeve's points: on the arm's side and within 9 cm of its line, not the body's side under the armpit)
        rel = (t - H[sh]) @ Bl
        sl = t[arm & (t[:, 0] * s > 0) & (np.hypot(rel[:, 0], rel[:, 2]) < 0.09)]
        along = (sl - H[sh]) @ Bl[:, 1]
        put(f"tee_sleeve_top_{side}", *ring_at(sl, H[sh] + Bl[:, 1] * min(-0.03, along.max() - 0.03), Bl))
        # (its end: the sleeve's own edge, the open loop on its side above the hem; its frame square to the loop)
        cuff = max((lp for lp in loops(t, meshes[shirt]["tri"]) if (lp[:, 0] * s).mean() > 0.1 and lp[:, 1].mean() > H[el, 1]),
                   key=len, default=None)
        if cuff is None:
            put(f"tee_sleeve_end_{side}", *ring_at(sl, H[sh] + Bl[:, 1] * (along.min() + 0.015), Bl))
        else:
            _, _, vt = np.linalg.svd(cuff - cuff.mean(0), full_matrices=False)
            nn = vt[2] if vt[2] @ Bl[:, 1] > 0 else -vt[2]
            Bc = frame(nn * [s, 1, 1], x)
            Bc = Bc if s > 0 else MX @ Bc
            put(f"tee_sleeve_end_{side}", *ring_at(cuff, cuff.mean(0), Bc, band=0.05))
    # the hat: its top, and its bottom where the crown meets the brim (the brim kept out by its distance)
    h = meshes["hat"]["pos"]
    hy0, hy1 = h[:, 1].min(), h[:, 1].max()
    ctr = h[h[:, 1] > hy1 - 0.03][:, [0, 2]].mean(0)
    crown = h[np.hypot(h[:, 0] - ctr[0], h[:, 2] - ctr[1]) < 0.135]
    put("hat_top", *ring_at(crown, np.array([ctr[0], hy1 - 0.02, ctr[1]]), B))
    put("hat_bottom", *ring_at(crown, np.array([ctr[0], hy0 + 0.42 * (hy1 - hy0), ctr[1]]), B))
    # each shoe: along its foot (heel to toe: the left's by its points' spread, the right's the left's mirrored); its front
    # and middle square to that, its opening round its top's edge (the edge's points over half the shoe's height)
    sh, st = meshes["shoes"]["pos"], meshes["shoes"]["tri"]
    edge = dress_mod.rim(sh, st)
    q = sh[sh[:, 0] > 0]
    _, _, vt = np.linalg.svd(q[:, [0, 2]] - q[:, [0, 2]].mean(0), full_matrices=False)
    a = np.array([vt[0][0], 0, vt[0][1]])
    a = a if a[2] > 0 else -a
    along_l, up_l = frame(a, x), frame(up, np.cross(up, a))
    for side, s in (("l", 1), ("r", -1)):
        on = sh[:, 0] * s > 0
        q = sh[on]
        Bf, Bu = (along_l, up_l) if s > 0 else (MX @ along_l, MX @ up_l)
        c = q.mean(0)
        proj = (q - c) @ Bf[:, 1]
        for name, f in (("front", 0.8), ("middle", 0.5)):
            put(f"shoes_{name}_{side}", *ring_at(q, c + Bf[:, 1] * (proj.min() + f * (proj.max() - proj.min())), Bf, band=0.01))
        top = sh[on & edge]
        top = top[top[:, 1] > q[:, 1].min() + 0.5 * (q[:, 1].max() - q[:, 1].min())]
        mid = top.mean(0) if len(top) >= 4 else c + up * 0.06
        put(f"shoes_opening_{side}", *ring_at(top if len(top) >= 4 else q, mid, Bu, band=0.05))
    return [{"id": rid, "garment": g, "ring": r, "side": sd, "centre": out[rid]["centre"].round(5).tolist(),
             "frame": out[rid]["frame"].round(5).T.ravel().tolist(), "radii": np.asarray(out[rid]["radii"]).round(5).tolist()}
            for rid, g, r, sd in ORDER]


def _chain(v: np.ndarray, at: np.ndarray, ids: list[str]) -> list[dict]:
    """each value of `v` between the chain's stops `at` (in order): its two rings and their shares, held at the ends"""
    order = np.argsort(at)
    at, ids = at[order], [ids[i] for i in order]
    out = []
    for x in v:
        if x <= at[0]:
            out.append({ids[0]: 1.0})
        elif x >= at[-1]:
            out.append({ids[-1]: 1.0})
        else:
            k = int(np.searchsorted(at, x)) - 1
            f = (x - at[k]) / max(at[k + 1] - at[k], 1e-9)
            out.append({ids[k]: 1 - f, ids[k + 1]: f})
    return out


def _mix(parts: list[tuple[np.ndarray, list[dict]]], n: int) -> list[dict]:
    res = [dict() for _ in range(n)]
    for w, chain in parts:
        for i in range(n):
            if w[i] <= 0:
                continue
            for k, v in chain[i].items():
                res[i][k] = res[i].get(k, 0.0) + w[i] * v
    return res


def bind(garment: str, m: dict, rings: list[dict]) -> tuple[np.ndarray, np.ndarray]:
    """a garment's vertices' rings (four indices, u8) and their shares (u8, summing to 255)"""
    R = {r["id"]: r for r in rings}
    p = m["pos"]
    n = len(p)
    cen = lambda rid: np.array(R[rid]["centre"])
    nax = lambda rid: np.array(R[rid]["frame"]).reshape(3, 3)[1]
    smooth = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    if garment == "pants":
        sl = smooth((p[:, 0] + 0.03) / 0.06)
        legs = []
        for side, w in (("l", sl), ("r", 1 - sl)):
            ids = ["pants_waist", "pants_hip"] + [f"pants_{k}_{side}" for k in ("thigh", "knee", "shin", "foot")]
            legs.append((w, _chain(p[:, 1], np.array([cen(i)[1] for i in ids]), ids)))
        mix = _mix(legs, n)
    elif garment == "tee":
        W = m["W"]
        al, ar = np.clip(W[:, 5:8].sum(1), 0, 1), np.clip(W[:, 8:11].sum(1), 0, 1)
        ids = ["tee_neck", "tee_chest", "tee_belly", "tee_waist"]
        parts = [(1 - al - ar, _chain(p[:, 1], np.array([cen(i)[1] for i in ids]), ids))]
        for side, a in (("l", al), ("r", ar)):
            sid = [f"tee_sleeve_top_{side}", f"tee_sleeve_end_{side}"]
            ax = nax(sid[0])
            parts.append((a, _chain(p @ ax, np.array([cen(i) @ ax for i in sid]), sid)))
        mix = _mix(parts, n)
    elif garment == "hat":
        ids = ["hat_bottom", "hat_top"]
        mix = _chain(p[:, 1], np.array([cen(i)[1] for i in ids]), ids)
    else:
        mix = [dict() for _ in range(n)]
        for side, s in (("l", 1), ("r", -1)):
            on = np.flatnonzero(p[:, 0] * s > 0)
            ids = [f"shoes_{k}_{side}" for k in ("opening", "middle", "front")]
            ax = nax(f"shoes_middle_{side}")
            ch = _chain(p[on] @ ax, np.array([cen(i) @ ax for i in ids]), ids)
            for j, i in enumerate(on):
                mix[i] = ch[j]
    ri = np.zeros((n, 4), np.uint8)
    rw = np.zeros((n, 4), np.uint8)
    for i, d in enumerate(mix):
        top = sorted(d.items(), key=lambda kv: -kv[1])[:4]
        tot = sum(v for _, v in top)
        if tot <= 0:
            continue
        w = np.round(np.array([v for _, v in top]) / tot * 255)
        w[0] += 255 - w.sum()
        ri[i, :len(top)] = [INDEX[k] for k, _ in top]
        rw[i, :len(top)] = w
    return ri, rw


#: a garment counts as round a vertex its normal does not meet it along only this near (m)
ENCLOSE = 0.05
#: how far skin must stand out of the cloth over it to show (m): nearer, it would flicker with the cloth at its depth,
#: and the cloth is seen there anyway
POKE = 0.008
#: a cloth normal is taken across its garment (its part along the garment's length, its main ring's n, taken out) unless
#: less than this of it is left; src/npc/hero.ts does the same
ACROSS_MIN = 0.3


def across(ng: np.ndarray, axis: np.ndarray) -> np.ndarray:
    """a cloth normal across its garment: sliding the cloth along its length (a hem raised, a whole made shorter) then
    uncovers nothing by itself (its open edges do that); unit"""
    a = axis / (np.linalg.norm(axis) + 1e-12)
    q = ng - (ng @ a) * a
    n = np.linalg.norm(q)
    return q / n if n >= ACROSS_MIN else ng


def _edges(garment: str, p: np.ndarray, sleeve: bool) -> list[str]:
    """the garment's open edges that could uncover a point it covers: the pants' waistband and that leg's hem, the tee's
    collar and hem (that sleeve's end, under a sleeve), a shoe's opening"""
    side = "l" if p[0] > 0 else "r"
    if garment == "pants":
        return ["pants_waist", f"pants_foot_{side}"]
    if garment == "tee":
        return [f"tee_sleeve_end_{side}"] if sleeve else ["tee_neck", "tee_waist"]
    return [f"shoes_opening_{side}"]


def cover(name: str, m: dict, garments: dict, offsets: dict, rings: list[dict], names: tuple, sel: np.ndarray) -> dict:
    """mesh `name`'s hidden part (its triangles marked `cond`) that garments `names` cover (its vertices in `sel`), for
    the game to draw only what an edit of the clothes uncovers (src/npc/hero.ts; a vertex has a record for each group of
    garments: the pants and shoes, and each shirt that covers it, and shows where none covers it): its vertices, and for
    each up to two garments over it (the nearest two met along its normal; where fewer, a garment it lies inside of, another part of it; else the nearest garment), each as:
    - the garment's vertex over it (its index in the level: the game moves it, and turns its normal, by its own rings);
    - how far that vertex's plane (its normal across the garment: across) may come in before it shows (mm, less what the
      plane already stands off: the cloth's distance along its normal at rest less the plane's), so at rest every one is
      covered;
    - the garment's open edges that could uncover it (two at most: a ring's index times two, plus one where the
      garment's inside is the side its frame's n points to; 255 none), and for each how far outside it the vertex lies
      at rest (mm, under a hem that flares over it: raised, the hem uncovers it at once; 0 inside)"""
    from scipy.spatial import cKDTree
    R = {r["id"]: r for r in rings}
    cv = np.unique(m["tri"][m["cond"]])
    cv = cv[sel[cv]]
    P = m["pos"][cv]
    N = m["nrm"][cv] / (np.linalg.norm(m["nrm"][cv], axis=1, keepdims=True) + 1e-12)
    names = [g for g in names if g in garments]
    trees = {g: cKDTree(garments[g]["pos"]) for g in names}
    T = np.stack([dress_mod.hits(P, N, garments[g]["pos"], garments[g]["tri"], reach=0.12)[0] for g in names], 1)
    order = np.argsort(T, 1)[:, :2]
    arm = m["W"][cv, 5:11].sum(1) > 0.5 if name == "body" else np.zeros(len(cv), bool)
    cg = np.full((len(cv), 2), -1, np.int64)
    ct = np.zeros((len(cv), 2), np.int8)
    ce = np.full((len(cv), 4), 255, np.uint8)
    cs = np.zeros((len(cv), 4), np.uint8)
    # (none met along its normal, as the legs inside the pants and shoes can be: the nearest garment's nearest vertex)
    near = np.stack([trees[g].query(P)[0] for g in names], 1)
    used = np.zeros(len(names), int)
    bad = 0
    main = lambda g, vi: rings[int(garments[g]["ri"][vi][0])]["id"]
    # each open edge's inside: the side of its plane its garment's cloth is on (that leg's, that sleeve's, that shoe's)
    inner = {}
    for g in names:
        gm = garments[g]
        mains = np.array([main(g, v) for v in range(len(gm["pos"]))])
        for eid in {e for p in ([1, 0, 0], [-1, 0, 0]) for arm_ in (False, True) for e in _edges(g, np.array(p), arm_)}:
            r = R[eid]
            sel = np.ones(len(gm["pos"]), bool)
            if r["side"]:
                sel &= (gm["pos"][:, 0] > 0) == (r["side"] == "l")
            if "sleeve" in eid:
                sel &= np.char.find(mains.astype(str), f"sleeve_top_{r['side']}") >= 0
            sd = (gm["pos"][sel] - np.array(r["centre"])) @ np.array(r["frame"][3:6])
            inner[eid] = 1 if np.median(sd) > 0 else -1
    for k in range(len(cv)):
        # (each garment met along its normal, nearest first: the garment's vertex nearest where it met it)
        picks = [(gi, T[k, gi], trees[names[gi]].query(P[k] + T[k, gi] * N[k])[1]) for gi in order[k] if np.isfinite(T[k, gi])]
        # (and where fewer than two: a garment whose nearest vertex's plane it lies inside, of another part of it than one
        # already taken: the inside of his arm by the armpit, inside the tee's body as well as its sleeve)
        # (a part of a garment is what its open edges are: a sleeve, the tee's body, a leg of the pants, a shoe)
        part = lambda g, vi: (g, tuple(_edges(g, P[k], bool(arm[k]) and "sleeve" in main(g, vi))))
        if len(picks) < 2:
            took = {part(names[gi], vi) for gi, _, vi in picks}
            more = []
            for gi, g in enumerate(names):
                gm = garments[g]
                # (its nearest vertex of a part not taken: by the armpit the sleeve's are nearest, the body's a little off)
                ds, vs = trees[g].query(P[k], k=24)
                for d, vi in zip(ds, vs):
                    if d >= ENCLOSE:
                        break
                    if part(g, vi) in took:
                        continue
                    ng = across(gm["nrm"][vi] / (np.linalg.norm(gm["nrm"][vi]) + 1e-12), np.array(rings[int(gm["ri"][vi][0])]["frame"][3:6]))
                    s0 = float((gm["pos"][vi] - P[k]) @ ng)
                    # (inside the garment's open edges as well: a shoe's plane goes on up his shin)
                    ins = all(inner[eid] * float((P[k] - np.array(R[eid]["centre"])) @ np.array(R[eid]["frame"][3:6])) > 0
                              for eid in _edges(g, P[k], bool(arm[k]) and "sleeve" in main(g, vi)))
                    if s0 > 0.002 and ins:
                        more.append((d, gi, s0, int(vi)))
                    break
            picks += [(gi, s0, vi) for _, gi, s0, vi in sorted(more)[:2 - len(picks)]]
        if not picks:
            gi = int(near[k].argmin())
            picks = [(gi, near[k, gi], trees[names[gi]].query(P[k])[1])]
        for j, (gi, h, vi) in enumerate(picks):
            g = names[gi]
            gm = garments[g]
            ng = across(gm["nrm"][vi] / (np.linalg.norm(gm["nrm"][vi]) + 1e-12), np.array(rings[int(gm["ri"][vi][0])]["frame"][3:6]))
            s0 = float((gm["pos"][vi] - P[k]) @ ng)
            cg[k, j] = offsets[g] + vi
            # (at rest the plane stands s0 off, and must count as covering: under it by 2 mm at least; and the skin shows
            # only once it is POKE out of the cloth)
            ct[k, j] = int(np.clip(min(round((s0 - max(h, 0.002) - POKE) * 1000), np.floor(s0 * 1000) - 2), -127, 127))
            if ct[k, j] >= s0 * 1000:
                bad += 1
            used[gi] += 1
            # (under a sleeve: his arm, where the cloth over it goes with a sleeve's rings; not the skin by the armpit under
            # the tee's body, which a sleeve's hem raised would otherwise uncover)
            # (its inside as the garment's; where it lies outside one at rest, met along its normal all the same (a hem
            # flaring over his ankle), how far: up to 25 cm)
            for e, eid in enumerate(_edges(g, P[k], bool(arm[k]) and "sleeve" in main(g, vi))):
                r = R[eid]
                ins = inner[eid] * float((P[k] - np.array(r["centre"])) @ np.array(r["frame"][3:6]))
                if ins > -0.25:
                    ce[k, j * 2 + e] = INDEX[eid] * 2 + (inner[eid] > 0)
                    cs[k, j * 2 + e] = 0 if ins > 0 else int(np.ceil((-ins + 0.002) * 1000))
    print(f"    {name} under {'+'.join(names)}: {len(cv)} hidden vertices; covers " + ", ".join(f"{g} {used[gi]}" for gi, g in enumerate(names))
          + f"; {int((cg[:, 1] >= 0).sum())} under two; {bad} not covered at rest")
    return {"cv": cv, "cg": cg, "ct": ct, "ce": ce, "cs": cs}
