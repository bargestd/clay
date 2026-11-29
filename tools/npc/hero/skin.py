"""The main character's own rig (Kobina, 19 Nov 2026: "my hero character model is completely broken ... let's re-add him
from there", and his answer: a new rig on his own body): his joints set in his own limbs, his own skeleton for the
clips, and his skin's weights worked out on his own mesh.

Before, his joints were the street's Sketchfab man's, fitted onto him (rig.fit) with joints that were not that man's
(rig.skeleton had them from the clips' first frame, as the game's physics still has every street skeleton's: the
rig's own, near enough), and he was drawn on those: his elbows bent 6 cm down his forearms, his wrists 4 to 6 cm
inside his hands. His weights were that man's nearest points' (rig.weights), which gave his upper arms a fifth of
his chest out past 30 cm (the street man's end by 16 to 20) and his clothes, weighted from his skin, the same. That
build also stopped running on 12 Nov, when the street man's model gained finger bones.

joints(): the fit's joints (now with the street man's true joints) for his trunk, shoulders and where each limb
stands; each limb joint then at the height his own body has it (HIS: read off renders of him with rings round his
limbs: the street man's forearm and thigh are shorter than his, so the fit's wrist stood 5 cm up his forearm and its
knee 6 cm up his thigh), in the middle of his limb there.

heads(): his own skeleton's rest joints, which the game's physics poses him on (hero.json `heads`; wasm/accra-phys
anim.rs set_heads): his trunk's as he stands, each arm and leg hanging the way the rig's does at rest (a clip turns a
bone from the way the rig's rest has it), each bone his own length.

weights(): Blender's automatic weights (bind.py: bone heat) on his body as he stands, welded across its UV seams, on
the rig's bones and on four more that the rig does not have and a body needs to be bound well: a collarbone a side
(breastbone to shoulder joint: without them everything nearer a shoulder joint than his spine, half his chest and
back, goes to the arm) and a pelvis a side (his middle to the hip joint: without them his flanks go to his thighs).
What they take is the chest's and the hips'. Then his two halves made alike (he is his right half mirrored: stand.py),
a vertex Blender found no bone for given its neighbours', and each vertex's four largest shares kept.

    cd pipeline && uv run python ../tools/npc/hero/skin.py       (binds him and prints what each bone carries)
"""
from __future__ import annotations

import hashlib
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rig  # noqa: E402

BLENDER = "/Applications/Blender.app/Contents/MacOS/Blender"
NAMES = ["hips", "spine", "chest", "neck", "head", "upperArmL", "forearmL", "handL", "upperArmR", "forearmR", "handR", "thighL", "shinL", "footL", "thighR", "shinR",
         "footR", "prop"]
B = {n: i for i, n in enumerate(NAMES)}
PARENT = rig.PARENT
#: each limb's joints, root to end: an arm's shoulder, elbow, wrist; a leg's hip, knee, ankle
LIMBS = ((5, 6, 7), (8, 9, 10), (11, 12, 13), (14, 15, 16))
#: the bones bound that the rig has not, and the rig's bone each one's share goes to: (name, from, to, rig bone)
#: collarbones from the breastbone's top, pelvis sides from his middle
EXTRA = (("collarL", "sternum", 5, 2), ("collarR", "sternum", 8, 2), ("pelvisL", 0, 11, 0), ("pelvisR", 0, 14, 0))


def welded(pos: np.ndarray, tri: np.ndarray, nrm: np.ndarray | None = None) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """his places (vertices within 0.2 mm, a UV seam's two sides, as one): each vertex's place, the places, the
    triangles over them. With his normals (`nrm`), only vertices that face the same way are one place: his hands hang
    against his thighs, and skin that touches there is not one skin (made one, his hands took some of his thighs'
    bones and his thighs some of his hands')"""
    n = len(pos)
    pr = cKDTree(pos).query_pairs(2e-4, output_type="ndarray")
    if nrm is not None and len(pr):
        pr = pr[np.einsum("ij,ij->i", nrm[pr[:, 0]], nrm[pr[:, 1]]) > 0.3]
    k, pid = connected_components(coo_matrix((np.ones(len(pr)), (pr[:, 0], pr[:, 1])), shape=(n, n)), directed=False)
    pp = np.zeros((k, 3))
    cnt = np.zeros(k)
    np.add.at(pp, pid, pos)
    np.add.at(cnt, pid, 1)
    t = pid[tri]
    return pid, pp / cnt[:, None], t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]


#: where his own body has its limbs' joints, as shares of his height above his soles: read off renders of him as he
#: stands with rings round his limbs every 1.5 cm (19 Nov 2026): his elbow at the crease across his arm, his wrist
#: where his hand widens from it, his knee behind the middle of his kneecap, his ankle just under his ankle bones'
#: middles, his hip joint level with the middle of his groin's fold. His legs' are a body's usual (Drillis and
#: Contini: hip 0.530, knee 0.285); his arms are shorter than usual (elbow 0.630, wrist 0.485 there)
HIS = {"hip": 0.530, "knee": 0.288, "ankle": 0.054, "elbow": 0.678, "wrist": 0.517}


def middle(q: np.ndarray, u: np.ndarray) -> tuple[np.ndarray, float]:
    """a cross-section's middle (the middle of its extent across the line `u`: its vertices crowd where the detail is)
    and its size (the diagonal of that extent)"""
    a = np.cross(u, [0.0, 0.0, 1.0])
    a /= np.linalg.norm(a)
    b = np.cross(u, a)
    x, y = q @ a, q @ b
    return q.mean(0) + a * ((x.min() + x.max()) / 2 - x.mean()) + b * ((y.min() + y.max()) / 2 - y.mean()), float(np.hypot(np.ptp(x), np.ptp(y)))


def joints(pos: np.ndarray, tri: np.ndarray, J0: np.ndarray, x0: float = 0.0, ref: np.ndarray | None = None, under: float = 0.006, log=print) -> np.ndarray:
    """his joints as he stands: `J0` (the fit's) made alike on his two sides (he is one half mirrored), his middle's on
    his middle; each hip, knee, ankle, elbow and wrist at the height his body has it (HIS) and, but the hip, in the
    middle of his limb's cross-section there (the limb's own skin: rig.part).

    With `ref` (the rig's rest joints) his hips' joint is then set over his hip joints so that he stands as much taller
    than the rig as his legs are longer than its (the game moves his hips by his hips' height over the rig's: his
    feet then meet the ground when the rig's do); `under`: how far under his bare soles the ground is when he is
    dressed (his shoes' soles). `x0`: where his middle is (the plane his halves mirror in)"""
    J = J0.copy()
    flip = lambda v: np.array([2 * x0 - v[0], v[1], v[2]])
    for m in (0, 1, 2, 3, 4):
        J[m][0] = x0
    for l, r in ((5, 8), (6, 9), (7, 10), (11, 14), (12, 15), (13, 16)):
        a = (J0[l] + flip(J0[r])) / 2
        J[l], J[r] = a, flip(a)
    used = np.zeros(len(pos), bool)
    used[np.unique(tri)] = True
    y0, tall = pos[used][:, 1].min(), np.ptp(pos[used][:, 1])
    at_y = lambda name: y0 + HIS[name] * tall
    log(f"  his hip joints {(at_y('hip') - J[11][1]) * 100:+.1f} cm from the fit's, to {HIS['hip'] * tall * 100:.1f} cm up his {tall * 100:.0f} cm")
    J[11][1] = at_y("hip")
    lab = rig.part(pos, J, tri)
    up = np.array([0.0, 1.0, 0.0])
    for k, names in ((0, ("elbow", "wrist")), (2, ("knee", "ankle"))):
        # (his left side's; his right takes them mirrored)
        q = pos[used & (lab == k)]
        for b, name in zip(LIMBS[k][1:], names):
            y = at_y(name)
            sec = q[np.abs(q[:, 1] - y) < 0.012]
            if len(sec) < 10:
                raise SystemExit(f"his {name}: no skin of his limb at {y:.3f}")
            c = middle(sec, up)[0]
            c[1] = y
            log(f"  {NAMES[b]} (his {name}): {HIS[name] * tall * 100:.1f} cm up, in his limb's middle there, {np.linalg.norm(c - J[b]) * 100:.1f} cm from the fit's ({(c[1] - J[b][1]) * 100:+.1f} up)")
            J[b] = c
    for b in (6, 7, 11, 12, 13):
        J[b + 3] = flip(J[b])
    J[B["prop"]] = J[B["handR"]]
    if ref is not None:
        ln = lambda S, a, b: float(np.linalg.norm(S[b] - S[a]))
        k = (ln(J, 11, 12) + ln(J, 12, 13)) / (ln(ref, 11, 12) + ln(ref, 12, 13))
        # (his hip joints' height when his legs hang as the rig's: his ankle's over the ground, his shin's and thigh's
        # rise along the rig's)
        rise = lambda a, b: ln(J, a, b) * abs(ref[b][1] - ref[a][1]) / ln(ref, a, b)
        hip = J[13][1] - (y0 - under) + rise(12, 13) + rise(11, 12)
        d = k * ref[0][1] - hip
        log(f"  his legs {k:.3f} of the rig's: his hips' joint {d * 100:+.1f} cm over his hip joints ({(J[11][1] + d - J[0][1]) * 100:+.1f} cm from the fit's), {k * ref[0][1] * 100:.1f} cm up when he stands as the rig does")
        J[0][1] = J[11][1] + d
    return J


def heads(J: np.ndarray, ref: np.ndarray) -> np.ndarray:
    """his own skeleton's rest joints, which the game poses him on (hero.json `heads`): his trunk's joints as he stands,
    each arm and leg hanging the way `ref`'s does (the rig's at rest: a clip turns a bone from the way the rig's rest
    has it), each bone his own length"""
    H = J.copy()
    for root, mid, end in LIMBS:
        for a, b in ((root, mid), (mid, end)):
            d = ref[b] - ref[a]
            H[b] = H[a] + d / np.linalg.norm(d) * np.linalg.norm(J[b] - J[a])
    H[B["prop"]] = H[B["handR"]]
    return H


def tails(pos: np.ndarray, J: np.ndarray) -> np.ndarray:
    """each bone's end, for the binding: the next joint down its chain, his crown, his fingertips, his toes"""
    nxt = {0: 1, 1: 2, 2: 3, 3: 4, 5: 6, 6: 7, 8: 9, 9: 10, 11: 12, 12: 13, 14: 15, 15: 16}
    T = np.zeros_like(J)
    for b in range(18):
        if b in nxt:
            T[b] = J[nxt[b]]
    T[4] = [0, pos[:, 1].max() - 0.02, J[4][2]]
    for h, e in ((7, 6), (10, 9)):
        # (his fingertips: his skin within a hand's length of the wrist, not his leg below it)
        tip = pos[np.linalg.norm(pos - J[h], axis=1) < 0.22]
        d = J[h] - J[e]
        d /= np.linalg.norm(d)
        T[h] = J[h] + d * max(0.06, float(((tip - J[h]) @ d).max()) - 0.02)
    for f in (13, 16):
        foot = pos[(pos[:, 0] * np.sign(J[f][0]) > 0) & (pos[:, 1] < J[f][1])]
        T[f] = [J[f][0], 0.02, foot[:, 2].max() - 0.03]
    T[17] = J[17] + [0, 0.01, 0]
    return T


def weights(pos: np.ndarray, tri: np.ndarray, J: np.ndarray, x0: float = 0.0, nrm: np.ndarray | None = None, log=print) -> np.ndarray:
    """each vertex's weight on each of the rig's bones (n x 18): bound in Blender (cached by his mesh and joints)"""
    pid, pp, t = welded(pos, tri, nrm)
    # (the places his triangles use, each of his triangles once, none lying in his middle's plane where his two
    # halves meet: the rip left loose vertices and triangles twice over, the mirroring walls inside him, and Blender
    # finds no bone for a mesh with any of them)
    t = t[np.unique(np.sort(t, 1), axis=0, return_index=True)[1]]
    t = t[~(np.abs(pp[t][:, :, 0] - x0) < 1.5e-3).all(1)]
    live = np.unique(t)
    back = np.full(len(pp), -1)
    back[live] = np.arange(len(live))
    all_pp, pp, t = pp, pp[live], back[t]
    T = tails(pos, J)
    # (the breastbone's top: his middle, in front, a little under the base of his neck)
    front = pp[(np.abs(pp[:, 0] - x0) < 0.02) & (np.abs(pp[:, 1] - (J[3][1] - 0.05)) < 0.02)]
    sternum = np.array([x0, J[3][1] - 0.05, (front[:, 2].max() if len(front) else J[3][2] + 0.08) - 0.04])
    heads, ends, parents = [J[b] for b in range(17)], [T[b] for b in range(17)], [PARENT[b] for b in range(17)]
    fold = []
    for _, a, b, to in EXTRA:
        heads.append(sternum if a == "sternum" else J[a])
        ends.append(J[b])
        parents.append(to)
        fold.append(to)
    heads, ends = np.array(heads), np.array(ends)
    key = hashlib.sha1(np.r_[pp.ravel(), heads.ravel(), ends.ravel(), [len(t), 4]].tobytes()).hexdigest()[:12]
    rig.CACHE.mkdir(parents=True, exist_ok=True)
    out = rig.CACHE / f"bind-{key}.npz"
    if not out.exists():
        src = rig.CACHE / f"bind-{key}-in.npz"
        np.savez(src, p=pp, t=t, heads=heads, tails=ends, parents=np.array(parents))
        r = subprocess.run([BLENDER, "--background", "--factory-startup", "--python", str(Path(__file__).with_name("bind.py")), "--", str(src), str(out)],
                           capture_output=True, text=True)
        src.unlink()
        if r.returncode or not out.exists():
            raise SystemExit(f"Blender could not bind him:\n{r.stdout[-2000:]}\n{r.stderr[-2000:]}")
        for x in r.stdout.splitlines():
            if x.startswith(("bound", "cleaned")) or "Heat" in x or "heat" in x:
                log("  " + x)
    got = np.load(out)
    # (each of his places takes the bound place nearest it: the cleaning made some of them one)
    dist, near = cKDTree(got["p"]).query(pp)
    w = got["w"][near]
    log(f"  his places to the bound ones: {dist.max() * 1000:.2f} mm at the most")
    W = np.zeros((len(pp), 18))
    W[:, :17] = w[:, :17]
    for i, to in enumerate(fold):
        W[:, to] += w[:, 17 + i]
    # (a place Blender found no bone for: its neighbours', spread until every place has some)
    e = np.unique(np.sort(np.r_[t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]], 1), axis=0)
    adj = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(pp), len(pp))).tocsr()
    none = W.sum(1) < 1e-6
    lost = int(none.sum())
    for _ in range(200):
        if not none.any():
            break
        got = adj @ W
        fill = none & (got.sum(1) > 1e-6)
        W[fill] = got[fill]
        none = W.sum(1) < 1e-6
    if none.any():
        # (a piece joined to nothing bound: the nearest bound place's)
        k = np.flatnonzero(~none)
        W[none] = W[k[cKDTree(pp[k]).query(pp[none])[1]]]
    W /= W.sum(1, keepdims=True)
    # his two halves alike: each place and its mirror's, the bones swapped
    swap = np.arange(18)
    for l, r in ((5, 8), (6, 9), (7, 10), (11, 14), (12, 15), (13, 16)):
        swap[l], swap[r] = r, l
    # (within 8 mm: his body's places have their mirror to the hair; his own head's and his crotch's, laid smooth by
    # hand, nearly)
    d, m = cKDTree(pp).query(pp * [-1, 1, 1] + [2 * x0, 0, 0])
    twin = d < 8e-3
    Wm = W.copy()
    Wm[twin] = (W[twin] + W[m[twin]][:, swap]) / 2
    W = Wm / Wm.sum(1, keepdims=True)
    log(f"  his skin bound on his own mesh: {len(pp)} places, {lost} that Blender found no bone for, {int(twin.sum())} with a mirror")
    # (a loose vertex, in no triangle: the nearest place's)
    full = np.zeros((len(all_pp), 18))
    full[live] = W
    loose = back < 0
    if loose.any():
        full[loose] = W[cKDTree(pp).query(all_pp[loose])[1]]
    out = full[pid]
    # each part of him only the bones it may hang from (rig.PARTS: an arm not a thigh's, a leg not a hand's): his
    # hands hang against his thighs, pressed into them a little, and where skin stands inside other skin it sees the
    # other's bone
    which = rig.part(pos, J, tri)
    crossed = 0
    for k, bones in enumerate(rig.PARTS.values()):
        m = which == k
        keep = np.zeros(18)
        keep[list(bones)] = 1
        w = out[m] * keep
        crossed += int((np.abs(out[m] - w).sum(1) > 0.02).sum())
        none = w.sum(1) < 1e-9
        w[none, bones[3] if len(bones) > 5 else 2] = 1
        out[m] = w / w.sum(1, keepdims=True)
    log(f"  {crossed} vertices had taken a bone of another part of him (a hand a thigh's, a thigh a hand's): given back")
    # (and his halves alike once more: the parts' edges are found a side at a time, a ball round each joint)
    d, m = cKDTree(pos).query(pos * [-1, 1, 1] + [2 * x0, 0, 0])
    twin = d < 8e-3
    sym = out.copy()
    sym[twin] = (out[twin] + out[m[twin]][:, swap]) / 2
    return sym / sym.sum(1, keepdims=True)


def main() -> None:
    import stand as stand_mod

    st = stand_mod.stand()
    pos = st["pos"]
    H, tp = rig.skeleton(), rig.template()
    x = rig.fit(pos[np.unique(st["tri"])], H, tp)
    _, _, P = rig.pose(x, H, tp)
    s, T = x[0], x[1:4]
    x0 = -T[0] / s
    p = (pos - T) / s - [x0, 0, 0]
    J = joints(p, st["tri"], (np.array(P) - T) / s - [x0, 0, 0], 0.0, rig.skeleton(0))
    W = weights(p, st["tri"], J, 0.0, st["nrm"])
    T = tails(p, J)
    print("  bones' lengths (cm):", {n: round(float(np.linalg.norm(T[b] - J[b]) * 100), 1) for b, n in enumerate(NAMES[:17])})
    arm, leg = W[:, 5:11].sum(1), W[:, 11:17].sum(1)
    print(f"  vertices that follow an arm and a leg both: {int(((arm > 0.02) & (leg > 0.02)).sum())}")
    for b, n in enumerate(NAMES[:17]):
        print(f"  {n:10s} {int((W[:, b] > 0.004).sum()):6d} vertices, {W[:, b].sum():8.1f} in all")


if __name__ == "__main__":
    main()
