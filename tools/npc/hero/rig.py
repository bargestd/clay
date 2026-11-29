"""The main character on the people's rig: the street's Sketchfab man (people pack variant lp_m_tee, skeleton 2, rigged
to the rig's 18 bones) fitted onto him as he stands (stand.py) by ICP (a scale, a place, a turn about up and each
bone's turn: the template's points to his nearest and his to its), which gives his joints; and his skin weights, the
template's nearest points' that face the same way, smoothed over his surface.

The fit is cached in pipeline/cache/npc/hero (it takes about 15 s).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Rot

ROOT = Path(__file__).resolve().parents[3]
NPC = ROOT / "public" / "data" / "v1" / "npc"
CACHE = ROOT / "pipeline" / "cache" / "npc" / "hero"
#: the rig's bones' parents (wasm/accra-phys anim.rs PARENT)
PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10]
#: the skeleton he is drawn on: the Sketchfab man's (people.json variants, lp_m_tee)
SKEL = 2


def skeleton(s: int = SKEL) -> np.ndarray:
    """skeleton `s`'s joints in its rest pose: the rig's (0) from people.json; the Sketchfab woman's (1) and man's (2) the
    pack's own (vehicles.json driver.rest, written by tools/npc/cabin.py from the same joints the clips were turned
    onto: with them every bone keeps its length through every clip to 0.08 cm).

    Until 19 Nov 2026 this worked a skeleton's joints out of the clips' first frame, as wasm/accra-phys anim.rs does
    ("their joint is where the rig's is"): that gives the rig's joints again, to a centimetre or two, not the
    skeleton's (the man's elbow 6 cm under where his mesh has it, his bones up to 8.85 cm longer and shorter through
    the clips). Fitted onto the main character with those, the template bent about joints that were not its own, and
    his elbows were put in his forearms and his wrists in his hands"""
    p = json.loads((NPC / "people.json").read_text())
    if s == 0:
        return np.array([bb["head"] for bb in p["bones"]], np.float64)
    rest = json.loads((NPC / "vehicles.json").read_text())["driver"]["rest"]
    return np.array(rest["f" if s == 1 else "m"][:54], np.float64).reshape(18, 3)


def template() -> dict:
    """the Sketchfab man's near level (people0.bin) without his hair, garments worn by some, loads and phone: points,
    normals, bones and weights"""
    p = json.loads((NPC / "people.json").read_text())
    v = next(x for x in p["variants"] if x["name"] == "lp_m_tee")
    L = v["lods"][0]
    dt = np.dtype([("p", "<f4", 3), ("n", "i1", 3), ("reg", "u1"), ("si", "u1", 4), ("sw", "u1", 4), ("ao", "u1"), ("opt", "u1"), ("hair", "<u2"),
                   ("child", "i1", 3), ("pad", "u1")])
    V = np.frombuffer((NPC / "people0.bin").read_bytes(), dt, L["nv"], L["v"])
    keep = np.isin(V["reg"], [0, 1, 2, 3, 14, 16]) & ((V["hair"] & 255) == 0)
    sw = V["sw"][keep].astype(np.float64)
    # (his finger bones, 18 on since 12 Nov 2026, a side's fifteen after the other's: each with its hand)
    si = V["si"][keep].astype(np.int64)
    si = np.where(si >= 33, 10, np.where(si >= 18, 7, si))
    return {"p": V["p"][keep].astype(np.float64), "n": V["n"][keep].astype(np.float64) / 127, "si": si, "sw": sw / sw.sum(1, keepdims=True)}


def pose(x: np.ndarray, H: np.ndarray, tp: dict, idx=None):
    """the template posed by `x` (scale, place, turn about up, 17 bones' turns): its points, the bones' turns and joints"""
    s, t, yaw, loc = x[0], x[1:4], x[4], x[5:].reshape(17, 3)
    R, P = [None] * 18, [None] * 18
    for b in range(18):
        lr = Rot.from_rotvec(loc[b]) if b < 17 else Rot.identity()
        if PARENT[b] < 0:
            R[b], P[b] = Rot.from_rotvec([0, yaw, 0]) * lr, H[b] * s
        else:
            p = PARENT[b]
            R[b], P[b] = R[p] * lr, P[p] + R[p].apply((H[b] - H[p]) * s)
    sel = slice(None) if idx is None else idx
    v, si, sw = tp["p"][sel] * s, tp["si"][sel], tp["sw"][sel]
    out = np.zeros_like(v)
    for k in range(4):
        for b in range(18):
            m = si[:, k] == b
            if m.any():
                out[m] += sw[m, k:k + 1] * (R[b].apply(v[m] - H[b] * s) + P[b])
    return out + t, R, [p + t for p in P]


def fit(hv: np.ndarray, H: np.ndarray, tp: dict, rounds: int = 12) -> np.ndarray:
    """the template posed onto his points (cached by his points' count and sum, and the joints')"""
    CACHE.mkdir(parents=True, exist_ok=True)
    key = CACHE / f"fit-{len(hv)}-{abs(hv.sum()):.4f}-{abs(H.sum()):.4f}.npy"
    if key.exists():
        return np.load(key)
    rng = np.random.default_rng(1)
    hs = hv[rng.choice(len(hv), min(4000, len(hv)), replace=False)]
    ts = rng.choice(len(tp["p"]), min(2500, len(tp["p"])), replace=False)
    x = np.zeros(56)
    x[0] = np.ptp(hv[:, 1]) / np.ptp(tp["p"][:, 1])
    x[1:4] = [hv[:, 0].mean(), hv[:, 1].min(), hv[:, 2].mean()]
    for it in range(rounds):
        q = pose(x, H, tp, ts)[0]
        a = cKDTree(q).query(hs)[1]
        b = cKDTree(hs).query(q)[1]

        def res(y):
            qq = pose(y, H, tp, ts)[0]
            return np.concatenate([(qq[a] - hs).ravel(), (qq - hs[b]).ravel(), 0.05 * y[5:]])
        x = least_squares(res, x, method="trf", max_nfev=30, x_scale="jac").x
    np.save(key, x)
    return x


#: each part of him (by the bones nearest it: part()) and the bones it may hang from: an arm from its own bones and the
#: trunk's top (not a thigh it hangs beside; nor the right hand's prop bone), a leg from its own and the hips, the
#: trunk and head from all but the limbs' far bones
PARTS = {"arm_l": (1, 2, 3, 5, 6, 7), "arm_r": (1, 2, 3, 8, 9, 10), "leg_l": (0, 1, 11, 12, 13), "leg_r": (0, 1, 14, 15, 16),
         "trunk": (0, 1, 2, 3, 4, 5, 8, 11, 14)}


def part(pos: np.ndarray, J: np.ndarray, tri: np.ndarray) -> np.ndarray:
    """each vertex's part (PARTS' order), by his surface: an arm is what stays joined to its hand when a ball round its
    shoulder joint is cut out (as small as does it), a leg what stays joined to its foot when a ball round its hip joint
    is; the balls' own skin goes to the nearer of the limb's bones and the trunk's; the rest is the trunk and head. (By
    distance alone his hands, hanging against his hips, took his hips' skin: it trailed after them as he walked)"""
    from scipy.sparse.csgraph import connected_components

    n = len(pos)
    pr = cKDTree(pos).query_pairs(2e-4, output_type="ndarray")
    k, pid = connected_components(coo_matrix((np.ones(len(pr)), (pr[:, 0], pr[:, 1])), shape=(n, n)), directed=False)
    pp = np.zeros((k, 3))
    pp[pid] = pos
    t = pid[tri]
    e = np.unique(np.sort(np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]], 1), axis=0)

    def seg(p, a, b):
        ab = b - a
        tt = np.clip(((p - a) @ ab) / max(ab @ ab, 1e-12), 0, 1)
        return np.linalg.norm(p - (a + np.outer(tt, ab)), axis=1)

    trunk = lambda p: np.minimum.reduce([seg(p, J[0], J[1]), seg(p, J[1], J[2]), seg(p, J[2], J[3]), seg(p, J[3], J[4])])
    lab = np.full(k, 4)
    # (each limb: its root joint, its first bone's end; its far end the lowest place on its side, out past the shoulder
    # and above the knee for an arm, a foot's for a leg)
    for part_i, (root, mid) in enumerate(((5, 6), (8, 9), (11, 12), (14, 15))):
        side = 1 if part_i in (0, 2) else -1
        if part_i < 2:
            there = (pp[:, 0] * side > abs(J[root, 0])) & (pp[:, 1] > J[12, 1])
        else:
            there = pp[:, 0] * side > 0.02
        tip = np.argmin(np.where(there, pp[:, 1], np.inf))
        top = np.argmax(pp[:, 1])
        for r in np.arange(0.08, 0.2, 0.01):
            ball = np.linalg.norm(pp - J[root], axis=1) < r
            ok = ~ball[e[:, 0]] & ~ball[e[:, 1]]
            comp = connected_components(coo_matrix((np.ones(ok.sum()), (e[ok, 0], e[ok, 1])), shape=(k, k)), directed=False)[1]
            limb = (comp == comp[tip]) & ~ball
            if comp[tip] != comp[top] and limb.sum() < k // 4:
                break
        lab[limb] = part_i
        near = ball & (seg(pp, J[root], J[mid]) < trunk(pp))
        lab[near & (lab == 4)] = part_i
    return lab[pid]


def weights(pos: np.ndarray, tri: np.ndarray, x: np.ndarray, H: np.ndarray, tp: dict) -> np.ndarray:
    """each vertex's weight on each of the rig's bones (n x 18): the 16 nearest points of the template, as fitted by `x`,
    that face within 75 degrees of his surface there (a palm by a thigh faces it; the thigh faces out), by inverse
    square distance, then eased over his surface (8 rounds, welded across the UV seams); then only the bones his part
    may hang from (PARTS: his fingers took some of the thigh they hang beside, and trailed back to it as he walked)"""
    pid = np.unique(np.round(pos / 1e-5).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1)
    n = int(pid.max()) + 1
    wp = np.zeros((n, 3))
    wp[pid] = pos
    q, R, P = pose(x, H, tp)
    qn = np.zeros_like(tp["n"])
    for k in range(4):
        for bb in range(18):
            m = tp["si"][:, k] == bb
            qn[m] += tp["sw"][m, k:k + 1] * R[bb].apply(tp["n"][m])
    qn /= np.linalg.norm(qn, axis=1, keepdims=True) + 1e-9
    t = pid[tri]
    fn = np.cross(wp[t[:, 1]] - wp[t[:, 0]], wp[t[:, 2]] - wp[t[:, 0]])
    vn = np.zeros((n, 3))
    np.add.at(vn, t.ravel(), np.repeat(fn, 3, axis=0))
    vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12
    d, nb = cKDTree(q).query(wp, k=16)
    W = np.zeros((n, 18))
    for j in range(16):
        ok = (np.einsum("ij,ij->i", qn[nb[:, j]], vn) > 0.25).astype(float)
        w = ok / np.maximum(d[:, j], 0.005) ** 2
        for k in range(4):
            np.add.at(W, (np.arange(n), tp["si"][nb[:, j], k]), w * tp["sw"][nb[:, j], k])
    none = W.sum(1) < 1e-12
    for k in range(4):
        np.add.at(W, (np.flatnonzero(none), tp["si"][nb[none, 0], k]), tp["sw"][nb[none, 0], k])
    W /= W.sum(1, keepdims=True)
    e = np.unique(np.sort(np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]], 1), axis=0)
    adj = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
    deg = np.maximum(np.asarray(adj.sum(1)).ravel(), 1)
    for _ in range(8):
        W = 0.5 * W + 0.5 * (adj @ W) / deg[:, None]
    W = W[pid]
    # (the right hand's prop bone (17: a phone's) goes as clips hold a phone, not as the hand does: his hand is all hand)
    W[:, 10] += W[:, 17]
    W[:, 17] = 0
    which = part(pos, np.array(P), tri)
    for k, bones in enumerate(PARTS.values()):
        m = which == k
        keep = np.zeros(18)
        keep[list(bones)] = 1
        w = W[m] * keep
        # (none left: the part's own first limb bone, or the chest)
        lost = w.sum(1) < 1e-9
        w[lost, bones[3] if len(bones) > 5 else 2] = 1
        W[m] = w / w.sum(1, keepdims=True)
    return W


def top4(W: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """the four bones with the most weight, and their weights summing to 1"""
    order = np.argsort(-W, axis=1)[:, :4]
    w4 = np.take_along_axis(W, order, 1)
    return order, w4 / np.maximum(w4.sum(1, keepdims=True), 1e-12)
