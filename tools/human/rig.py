"""The rig (PLAN.md Phase 3, ADR-0008): MakeHuman's default skeleton (CC0, 163 bones), its joints for any body, its
skin weights, and the maps to VRM 1.0, Mixamo and Clay's 18 street bones (ADR-0004).

    node tools/py.mjs tools/human/rig.py

1. **Joints, exactly.** MakeHuman puts each of its 326 joints at the mean of a few vertices (mostly a cube of helper
   vertices inside the body), and every source target moves those helpers along with the skin. So a joint's move is
   linear in the target weights, like a vertex's: J(w) = J0 + sum of w_t dJ_t. The pack's targets drop the helpers;
   this tool goes back to the same source files, rebuilds each pack target exactly as the importer did (renames, the
   race targets averaged into "sexage"), keeps each target's joint deltas, and checks the body part against the
   pack's own bundle, so a mismatch in the mapping can't pass. The joint deltas are written as one HTGT bundle over
   the joints (rig-joints.htgt), applied by the runtime with the same weights, floor and scale as the vertices.
2. **The fallback regressor** (tooling only, `.cache/human/joint-regressor.npz`): for a target made later without
   helpers (Phase 4b's body and face spaces), each joint as a combination of the 200 body vertices round it, summing
   to 1 and reproducing the base exactly, fitted by ridge least squares to the source targets and checked on targets
   held out of the fit.
3. **Bones:** head and tail joints, parent, and the roll plane (three joints) of each bone, as MakeHuman defines them.
4. **Skin weights:** MakeHuman's symmetric weights (CC0) on the body vertices, every influence kept (up to 9). The
   runtime (rig.rs) folds them onto the street's bones and keeps 4 (fold, then cut: ADR-0004).
5. **Maps:** VRM 1.0 humanoid names, Mixamo names, and the street bone each bone folds onto (ADR-0004).

Writes public/data/v1/npc/human/rig.json, rig-joints.htgt and rig-weights.bin, and docs/adam/phase-3/rig.json
(the numbers).
"""
from __future__ import annotations

import hashlib
import json
import struct
import sys
import time
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
from scipy.spatial import cKDTree  # noqa: E402

from htgt import Target, read_bundle, write_bundle  # noqa: E402
from import_makehuman import RENAMES, SKIP_FOLDERS, factors  # noqa: E402
from makehuman import TO_M, read_target_file  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / ".cache/sources/makehuman-repo/repo/makehuman/data"
PACK = ROOT / "public/data/v1/npc/human"
OUT = ROOT / "docs/adam/phase-3"
HELPERS = ROOT / ".cache/human/helpers.npz"
REGRESSOR = ROOT / ".cache/human/joint-regressor.npz"
GNM_CARRIED = ROOT / ".cache/human/gnm-carried.npz"
JOINT_DROP = 1e-6  # m: a joint move under a micrometre is left out of a target's joint deltas
REG_K, REG_LAMBDA, REG_HOLDOUT, SEED = 200, 1e-3, 0.2, 20261120
INFLUENCES = 4
WEIGHTS_MAGIC, WEIGHTS_VERSION = b"HWGT", 1

# ---- maps (ADR-0004). VRM 1.0 humanoid bone names; Mixamo's mixamorig names. Left side here, the right mirrors.
VRM = {
    "spine05": "hips", "spine04": "spine", "spine02": "chest", "spine01": "upperChest", "neck01": "neck",
    "head": "head", "jaw": "jaw", "eye.L": "leftEye",
    "clavicle.L": "leftShoulder", "upperarm01.L": "leftUpperArm", "lowerarm01.L": "leftLowerArm", "wrist.L": "leftHand",
    "upperleg01.L": "leftUpperLeg", "lowerleg01.L": "leftLowerLeg", "foot.L": "leftFoot", "toe1-1.L": "leftToes",
    "finger1-1.L": "leftThumbMetacarpal", "finger1-2.L": "leftThumbProximal", "finger1-3.L": "leftThumbDistal",
}
VRM_FINGER = {2: "Index", 3: "Middle", 4: "Ring", 5: "Little"}
VRM_JOINT = ["Proximal", "Intermediate", "Distal"]
MIXAMO = {
    "spine05": "Hips", "spine04": "Spine", "spine02": "Spine1", "spine01": "Spine2", "neck01": "Neck", "head": "Head",
    "clavicle.L": "LeftShoulder", "upperarm01.L": "LeftArm", "lowerarm01.L": "LeftForeArm", "wrist.L": "LeftHand",
    "upperleg01.L": "LeftUpLeg", "lowerleg01.L": "LeftLeg", "foot.L": "LeftFoot", "toe1-1.L": "LeftToeBase",
}
MIXAMO_FINGER = {1: "Thumb", 2: "Index", 3: "Middle", 4: "Ring", 5: "Pinky"}
# Clay's street rig (tools/npc/people/rig.py): 18 bones, then 30 finger bones (per side thumb, index, middle, ring,
# little; three joints each; left first). Its X is the person's left, as here.
STREET = ["hips", "spine", "chest", "neck", "head", "upperArmL", "forearmL", "handL", "upperArmR", "forearmR", "handR",
          "thighL", "shinL", "footL", "thighR", "shinR", "footR", "prop"]
FINGERS = ["thumb", "index", "middle", "ring", "pinky"]  # Clay's FINGER_NAMES (src/npc/pose.ts)
STREET_FINGERS = [f"{f}{j}{s}" for s in "LR" for f in FINGERS for j in (1, 2, 3)]
STREET_PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10] + [
    (7 if k < 15 else 10) if k % 3 == 0 else 18 + k - 1 for k in range(30)]
# the street rig's rest joints (Clay's tools/npc/people/rig.py HEAD): arms hanging, palms in; every bone's rest turn the
# identity. Adam poses a body into this rest by turning the limbs onto these directions (ADR-0008).
RIG_REST = [(0.0, 0.9359, 0.0), (0.0, 1.0559, 0.0), (0.0, 1.2359, 0.0), (0.0, 1.4259, 0.0), (0.0, 1.5109, 0.005),
            (0.185, 1.3809, -0.01), (0.212, 1.1059, -0.035), (0.228, 0.8643, -0.005),
            (-0.185, 1.3809, -0.01), (-0.212, 1.1059, -0.035), (-0.228, 0.8643, -0.005),
            (0.093, 0.912, 0.0), (0.097, 0.4918, 0.012), (0.1, 0.0812, -0.03),
            (-0.093, 0.912, 0.0), (-0.097, 0.4918, 0.012), (-0.1, 0.0812, -0.03), (-0.228, 0.8643, -0.005)]
# each street bone's joint: the head of the full-rig bone that starts it
STREET_JOINT = {"hips": "spine05", "spine": "spine04", "chest": "spine02", "neck": "neck01", "head": "head",
                "upperArm": "upperarm01", "forearm": "lowerarm01", "hand": "wrist", "thigh": "upperleg01",
                "shin": "lowerleg01", "foot": "foot", "prop": "wrist.R"}
# the limb bones turned onto the rig's directions (bone -> the joint it points at); the rest keep their turn (torso,
# head) or their parent's (hands, fingers, prop) or stay level (feet: soles flat)
ALIGN = {"upperArmL": "forearmL", "forearmL": "handL", "upperArmR": "forearmR", "forearmR": "handR",
         "thighL": "shinL", "shinL": "footL", "thighR": "shinR", "shinR": "footR"}


def side_of(name: str) -> str:
    return name[-1] if name.endswith((".L", ".R")) else ""


def left_of(name: str) -> str:
    return name[:-2] + ".L" if side_of(name) else name


def finger_of(name: str) -> tuple[int, int] | None:
    if name.startswith("finger") and "-" in name:
        f, j = name[6:].split(".")[0].split("-")
        return int(f), int(j)
    return None


def vrm_name(b: str) -> str | None:
    fj = finger_of(b)
    if fj and fj[0] > 1:
        v = f"left{VRM_FINGER[fj[0]]}{VRM_JOINT[fj[1] - 1]}"
    else:
        v = VRM.get(left_of(b))
    return v.replace("left", "right") if v and side_of(b) == "R" else v


def mixamo_name(b: str) -> str | None:
    fj = finger_of(b)
    v = f"LeftHand{MIXAMO_FINGER[fj[0]]}{fj[1]}" if fj else MIXAMO.get(left_of(b))
    if v and side_of(b) == "R":
        v = v.replace("Left", "Right")
    return f"mixamorig:{v}" if v else None


def street_of(b: str, parent: dict) -> str:
    """the street bone a bone's weight folds onto (ADR-0004's table, in MakeHuman's names)"""
    s = side_of(b)
    fj = finger_of(b)
    if fj:
        return f"{FINGERS[fj[0] - 1]}{fj[1]}{s}"
    if b == "root" or b.startswith("pelvis") or b == "spine05":
        return "hips"
    if b in ("spine04", "spine03"):
        return "spine"
    if b in ("spine02", "spine01") or b.startswith(("clavicle", "shoulder", "breast")):
        return "chest"
    if b.startswith("neck"):
        return "neck"
    for prefix, street in (("upperarm", "upperArm"), ("lowerarm", "forearm"), ("wrist", "hand"), ("metacarpal", "hand"),
                           ("upperleg", "thigh"), ("lowerleg", "shin"), ("foot", "foot"), ("toe", "foot")):
        if b.startswith(prefix):
            return street + s
    p = b
    while p:  # the head and everything on it: jaw, eyes, tongue, lids, the face's muscles
        if p == "head":
            return "head"
        p = parent.get(p)
    raise SystemExit(f"rig.py: no street bone for {b}")


def pack_targets(full_n: int, n_body: int, jverts: list[np.ndarray], sx: float):
    """every pack target, rebuilt from its source as the importer does: name -> (body delta (n_body, 3), joint deltas)"""
    files = sorted(p for p in SRC.glob("**/targets/**/*") if p.name.endswith((".target", ".target.gz")))
    out: dict[str, tuple[np.ndarray, np.ndarray]] = {}
    race: dict[tuple, list] = defaultdict(list)
    for p in files:
        rel = p.relative_to(next(q for q in p.parents if q.name == "targets"))
        folder = rel.parts[0] if len(rel.parts) > 1 else "misc"
        stem = p.name.removesuffix(".gz").removesuffix(".target")
        if folder in SKIP_FOLDERS:
            continue
        idx, d = read_target_file(p)
        dense = np.zeros((full_n, 3))
        dense[idx] = d * TO_M * np.array([sx, 1.0, 1.0])
        joints = np.array([dense[v].mean(0) for v in jverts])
        f, _ = factors(stem)
        name = "/".join(rel.with_name(stem).parts)
        name = RENAMES.get(name, name)
        if "race" in f:
            race[(f.get("gender"), f.get("age"))].append((dense[:n_body], joints))
            continue
        out[name] = (dense[:n_body], joints)
    for (g, a), parts in sorted(race.items()):
        out[f"macrodetails/sexage-{g}-{a}"] = (sum(b for b, _ in parts) / len(parts), sum(j for _, j in parts) / len(parts))
    # GNM's identity components, as carried onto every hm08 vertex (carry_gnm.py; the pack's gnm bundle), already in
    # the pack's frame
    if GNM_CARRIED.exists():
        z = np.load(GNM_CARRIED, allow_pickle=False)
        for gname, dense in zip(z["names"], z["deltas"].astype(np.float64)):
            out[f"gnm/{str(gname).replace('_', '-')}"] = (dense[:n_body], np.array([dense[v].mean(0) for v in jverts]))
    return out


def fit_regressor(body, jbase, dbody, djoint, rng):
    """per joint: weights over its REG_K nearest body vertices, sum 1 and the base reproduced exactly (KKT), ridge"""
    T = len(dbody)
    test = rng.random(T) < REG_HOLDOUT
    tree = cKDTree(body)
    cands, ws, errs = [], [], []
    for j in range(len(jbase)):
        _, cand = tree.query(jbase[j], k=REG_K)
        A = dbody[~test][:, cand, :].transpose(0, 2, 1).reshape(-1, REG_K)
        b = djoint[~test][:, j, :].reshape(-1)
        C = np.concatenate([body[cand].T, np.ones((1, REG_K))])
        K = np.block([[A.T @ A + REG_LAMBDA * np.eye(REG_K), C.T], [C, np.zeros((4, 4))]])
        w = np.linalg.lstsq(K, np.concatenate([A.T @ b, jbase[j], [1.0]]), rcond=None)[0][:REG_K]
        pred = dbody[test][:, cand, :].transpose(0, 2, 1) @ w
        move = np.linalg.norm(djoint[test][:, j, :], axis=1)
        errs.append(np.stack([np.linalg.norm(pred - djoint[test][:, j, :], axis=1), move], 1))
        cands.append(cand)
        ws.append(w)
    errs = np.stack(errs, 1)  # (held-out targets, joints, [error, move])
    return np.array(cands), np.array(ws), errs, int(test.sum())


def bone_frame(head, tail, plane):
    """the bone's rest frame (columns X, Y, Z): Y from head to tail, Z = n x Y with n the roll plane's normal
    (p1 - p0) x (p2 - p0), X = Y x Z"""
    y = tail - head
    y = y / np.linalg.norm(y)
    n = np.cross(plane[1] - plane[0], plane[2] - plane[0])
    z = np.cross(n / np.linalg.norm(n), y)
    z = z / np.linalg.norm(z)
    return np.stack([np.cross(y, z), y, z], 1)


def quantise_weights(idx, w: np.ndarray, k: int = INFLUENCES) -> np.ndarray:
    """weights (n, k), each row summing to 1, as u16 summing to exactly 65535 (largest remainder)"""
    raw = w * 65535.0
    q = np.floor(raw).astype(np.int64)
    short = 65535 - q.sum(1)
    order = np.argsort(-(raw - q), axis=1, kind="stable")
    for r in range(k):
        add = short > r
        q[np.arange(len(q))[add], order[add, r]] += 1
    assert (q.sum(1) == 65535).all()
    return q.astype("<u2")


def top_influences(infl: list[dict[int, float]]) -> tuple[np.ndarray, np.ndarray, float]:
    """each vertex's 4 largest influences, renormalised; (bones u8 (n, 4), weights u16 (n, 4), worst weight cut)"""
    n = len(infl)
    idx = np.zeros((n, INFLUENCES), np.int64)
    w = np.zeros((n, INFLUENCES))
    worst = 0.0
    for v, d in enumerate(infl):
        items = sorted(d.items(), key=lambda kv: (-kv[1], kv[0]))
        total = sum(x for _, x in items)
        kept = items[:INFLUENCES]
        worst = max(worst, 1.0 - sum(x for _, x in kept) / total)
        for k, (b, x) in enumerate(kept):
            idx[v, k], w[v, k] = b, x
        w[v] /= w[v].sum()
    return idx.astype(np.uint8), quantise_weights(idx, w), worst


def main() -> None:
    t0 = time.time()
    skel = json.loads((SRC / "rigs/default.mhskel").read_text())
    mhw = json.loads((SRC / "rigs/default_weights.mhw").read_text())
    manifest = json.loads((PACK / "human.json").read_text())
    hz = np.load(HELPERS, allow_pickle=False)
    full = hz["pos"].astype(np.float64)
    n_body = int(hz["n_body"])
    body = full[:n_body]
    sx = -1.0 if manifest["base"]["xFlipped"] else 1.0
    base_check = manifest["base"]["check"]

    bones = skel["bones"]
    parent = {b: bones[b]["parent"] for b in bones}
    names: list[str] = []  # parents before children (the runtime walks the list once), else the file's order
    while len(names) < len(bones):
        names += [b for b in bones if b not in names and (parent[b] is None or parent[b] in names)]
    jnames = sorted(skel["joints"])
    jid = {j: k for k, j in enumerate(jnames)}
    jverts = [np.array(skel["joints"][j], np.int64) for j in jnames]
    jbase = np.array([full[v].mean(0) for v in jverts])
    on_helpers = sum(int((v >= n_body).all()) for v in jverts)

    # ---- 1. the joints' deltas per pack target, checked against the pack's own bundles
    src = pack_targets(len(full), n_body, jverts, sx)
    order = [t["name"] for b in manifest["bundles"] for t in b["targets"]]
    missing = [n for n in order if n not in src]
    if missing:
        raise SystemExit(f"rig.py: {len(missing)} pack targets have no source: {missing[:5]}")
    worst_body = 0.0
    for b in manifest["bundles"]:
        _, stored = read_bundle(PACK / b["file"])
        for t, (idx, d) in zip(b["targets"], stored):
            dense = np.zeros((n_body, 3))
            dense[idx] = d
            # the GNM bundle leaves out moves under its own drop, so each target is held to its own error
            err = float(np.abs(dense - src[t["name"]][0]).max()) - max(0.0, t["maxErrM"] - manifest["totals"]["maxErrM"])
            worst_body = max(worst_body, err)
    tol = manifest["totals"]["maxErrM"] * 1.0001
    if worst_body > tol:
        raise SystemExit(f"rig.py: the rebuilt targets differ from the pack's by {worst_body * 1000:.4f} mm")
    jt, moved = [], []
    for n in order:
        dj = src[n][1]
        keep = np.abs(dj).max(1) >= JOINT_DROP
        jt.append(Target(np.flatnonzero(keep), dj[keep]))
        moved.append(int(keep.sum()))
    info = write_bundle(PACK / "rig-joints.htgt", jt, len(jnames), base_check)
    jquant = max(t["quantErr"] for t in info["targets"])
    print(f"joints: {len(jnames)} ({on_helpers} on helper vertices only); {len(order)} pack targets rebuilt, body "
          f"within {worst_body * 1000:.4f} mm of the pack; joint deltas {info['bytes']:,} B, {sum(moved):,} moves, "
          f"quantisation {jquant * 1e6:.2f} um ({time.time() - t0:.1f} s)")

    # ---- 2. the fallback regressor, for targets without helpers
    dbody = np.stack([src[n][0] for n in order]).astype(np.float32)
    djoint = np.stack([src[n][1] for n in order]).astype(np.float32)
    cands, ws, rerr, held = fit_regressor(body, jbase, dbody, djoint, np.random.default_rng(SEED))
    e, mv = rerr[..., 0], rerr[..., 1]
    big = mv > 0.01
    rel = e[big] / mv[big]
    REGRESSOR.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(REGRESSOR, joints=np.array(jnames), vertices=cands.astype(np.int32), weights=ws.astype(np.float32))
    print(f"fallback regressor ({REG_K} vertices a joint): on {held} held-out targets, error median "
          f"{np.median(e) * 1000:.3f} mm, 99th {np.percentile(e, 99) * 1000:.2f}, max {e.max() * 1000:.2f}; for moves "
          f"over 1 cm, median {np.median(rel) * 100:.1f} % of the move, 99th {np.percentile(rel, 99) * 100:.1f} %")

    # ---- 3. bones
    plane = skel["planes"]
    out_bones = []
    for b in names:
        d = bones[b]
        head, tail = jbase[jid[d["head"]]], jbase[jid[d["tail"]]]
        pj = [jid[x] for x in plane[d["rotation_plane"]]]
        frame = bone_frame(head, tail, jbase[pj])
        assert np.allclose(frame.T @ frame, np.eye(3), atol=1e-6)
        out_bones.append({
            "name": b, "parent": names.index(d["parent"]) if d["parent"] else -1,
            "head": jid[d["head"]], "tail": jid[d["tail"]], "plane": pj,
            "street": street_of(b, parent), "vrm": vrm_name(b), "mixamo": mixamo_name(b),
        })
    vrm = [x["vrm"] for x in out_bones if x["vrm"]]
    assert len(vrm) == len(set(vrm)), "a VRM name twice"
    mix = [x["mixamo"] for x in out_bones if x["mixamo"]]
    assert len(mix) == len(set(mix)), "a Mixamo name twice"

    # ---- 4. skin weights: full rig and the street fold
    bid = {b: k for k, b in enumerate(names)}
    street_names = STREET + STREET_FINGERS
    sid = {s: k for k, s in enumerate(street_names)}
    full_infl: list[dict[int, float]] = [defaultdict(float) for _ in range(n_body)]
    for b, pairs in mhw["weights"].items():
        for v, x in pairs:
            if v < n_body and x > 0:
                full_infl[v][bid[b]] += x
    bare = [v for v in range(n_body) if not full_infl[v]]
    if bare:
        raise SystemExit(f"rig.py: {len(bare)} body vertices carry no weight (first {bare[:5]})")
    street_infl: list[dict[int, float]] = []
    for d in full_infl:
        s = defaultdict(float)
        for b, x in d.items():
            s[sid[out_bones[b]["street"]]] += x
        street_infl.append(s)
    _, _, fcut = top_influences(full_infl)
    _, _, scut = top_influences(street_infl)
    per = [len(d) for d in full_infl]
    offsets = np.zeros(n_body + 1, np.uint32)
    bone_ix, wq = [], []
    for v, d in enumerate(full_infl):
        items = sorted(d.items(), key=lambda kv: (-kv[1], kv[0]))
        total = sum(x for _, x in items)
        q = quantise_weights(None, np.array([[x / total for _, x in items]]), len(items))[0]
        keep = q > 0
        bone_ix += [b for (b, _), k in zip(items, keep) if k]
        wq += [int(x) for x in q[keep]]
        offsets[v + 1] = len(bone_ix)
    m = len(bone_ix)
    head = struct.pack("<4sHHII", WEIGHTS_MAGIC, WEIGHTS_VERSION, len(names), n_body, base_check & 0xFFFFFFFF)
    blob = head + offsets.astype("<u4").tobytes() + np.array(bone_ix, np.uint8).tobytes() + b"\0" * (m % 2)
    blob += np.array(wq, "<u2").tobytes()
    (PACK / "rig-weights.bin").write_bytes(blob)
    print(f"weights: {len(mhw['weights'])} of {len(names)} bones weighted; influences a vertex max {max(per)}, mean "
          f"{np.mean(per):.2f}; cut to {INFLUENCES} without the fold: worst {fcut * 100:.1f} % of a vertex's weight; "
          f"folded onto the street first: {scut * 100:.1f} %; rig-weights.bin {len(blob):,} B")

    # the street skeleton: each bone's joint
    def street_joint(sb: str) -> int:
        if sb in STREET_FINGERS:
            f, j, side = FINGERS.index(sb[:-2]) + 1, int(sb[-2]), sb[-1]
            return jid[bones[f"finger{f}-{j}.{side}"]["head"]]
        if sb == "prop":
            return jid[bones["wrist.R"]["head"]]
        side = sb[-1] if sb[-1] in "LR" and sb not in ("hips",) else ""
        base_name = sb[:-1] if side else sb
        mh = STREET_JOINT[base_name] + (f".{side}" if side else "")
        return jid[bones[mh]["head"]]

    # ---- 5. the manifest
    sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()  # noqa: E731
    rig = {
        "version": 1, "tool": "tools/human/rig.py", "source": "MakeHuman default skeleton and weights (CC0), v110",
        "axes": manifest["axes"], "units": "m",
        "joints": {"names": jnames, "base": [[round(float(x), 6) for x in p] for p in jbase],
                   "deltas": {"file": "rig-joints.htgt", "format": "HTGT v1 over the joints, the pack's target order",
                              "bytes": info["bytes"], "sha256": sha(PACK / "rig-joints.htgt"),
                              "maxErrM": max(jquant, JOINT_DROP)}},
        "bones": out_bones,
        "frame": "Y head to tail; Z = normalise(n x Y), n = (p1 - p0) x (p2 - p0) of the plane's joints; X = Y x Z",
        "street": {"bones": STREET + STREET_FINGERS, "parent": STREET_PARENT,
                   "joint": [street_joint(b) for b in STREET + STREET_FINGERS],
                   "rigRest": [list(p) for p in RIG_REST], "align": ALIGN,
                   "source": "Clay tools/npc/people/rig.py (bones, rest joints), src/npc/pose.ts (finger bones)"},
        "weights": {"file": "rig-weights.bin", "format": "HWGT v1", "bytes": len(blob), "sha256": sha(PACK / "rig-weights.bin"),
                    "streetInfluences": INFLUENCES,
                    "layout": "header 16 B (magic, u16 version, u16 bones, u32 vertices, u32 base check); u32 offsets[n + 1]; "
                    "u8 bone[m] (pad to 2); u16 weight[m]; a vertex's influences heaviest first, summing to 65535"},
    }
    (PACK / "rig.json").write_text(json.dumps(rig, indent=1) + "\n")
    OUT.mkdir(parents=True, exist_ok=True)
    numbers = {
        "joints": len(jnames), "jointsOnHelpersOnly": on_helpers, "bones": len(names), "weightedBones": len(mhw["weights"]),
        "packTargets": len(order), "rebuiltBodyMaxErrMm": round(worst_body * 1000, 5),
        "jointDeltaBytes": info["bytes"], "jointMoves": sum(moved), "jointQuantErrUm": round(jquant * 1e6, 3),
        "regressor": {"vertices": REG_K, "lambda": REG_LAMBDA, "heldOutTargets": held,
                      "medianMm": round(float(np.median(e)) * 1000, 4), "p99Mm": round(float(np.percentile(e, 99)) * 1000, 3),
                      "maxMm": round(float(e.max()) * 1000, 3), "relMedianPct": round(float(np.median(rel)) * 100, 2),
                      "relP99Pct": round(float(np.percentile(rel, 99)) * 100, 2)},
        "influences": {"max": max(per), "mean": round(float(np.mean(per)), 3), "fullCutPct": round(fcut * 100, 2),
                       "streetCutPct": round(scut * 100, 2)},
        "vrmBones": len(vrm), "mixamoBones": len(mix),
    }
    (OUT / "rig.json").write_text(json.dumps(numbers, indent=1) + "\n")
    print(f"rig.json: {len(names)} bones ({len(vrm)} VRM, {len(mix)} Mixamo); {time.time() - t0:.1f} s")


if __name__ == "__main__":
    main()
