"""Kobina's two Sketchfab people, made into street people beside the ones built here (build.py).

Sources (CC BY 4.0, credited in ATTRIBUTION.md and the game's credits): "Low Poly Male" by Loves_Art and "Low Poly
Female" by Donte_Loves_Art, sketchfab.com. Kobina, 18 Oct 2026: "the body shape looks perfect ... put them random
clothing, and show the lady in bikini at the beach only ... different hairstyles, and faces, for them and apply them
randomly."

Their bodies are kept as they are. Each is put on the rig's eighteen bones (rig.py; its Mixamo skeleton's weights summed
onto them) and into the rig's rest pose, arms down by the sides (it was modelled in an A pose), at a person's height;
its proportions stay its own, so its skeleton is its own too: pack_models.py retargets the clips to it (the same
rotations on its own bone lengths) and the simulation plays its walks at its own stride. What they wear is coloured per
person as everyone's is (the regions of rig.py); the woman's crop top and hot pants are worn at the beach only, and in
town more is laid over her body: a top and trousers, a dress. Hairstyles of their own, a bit each in the vertex as the
others' are (the low byte of `hair`); one face kit a sex (eyes, brows, lips, lashes, liner, his beards: their kind in
the high byte of `hair`), which the shader shapes per person from the face library's numbers (src/npc/faces.ts).

Model space as the rig's: X the person's left, Y up, Z forward, feet on y = 0, metres.
"""
from __future__ import annotations

import json
import re
import struct
from pathlib import Path

import numpy as np

from . import rig
from .rig import B, BOTTOM, DARK, EYE, HAIR, LIP, NB, OUTER, PALM, SCLERA, SHOES, SKIN, SOLE, TOP

ROOT = Path(__file__).resolve().parents[3]
#: where the models are kept (copied from Kobina's flight-sim/dist/assets, where he downloaded them)
SRC_DIRS = [ROOT / "public" / "data" / "v1" / "npc" / "src", Path("/Users/kobina/WebstormProjects/flight-sim/dist/assets")]
FILES = {False: "low_poly_male.glb", True: "low_poly_female.glb"}
#: a person's height before the simulation's own (0.93 to 1.08): the men's and women's built here are about these
HEIGHT = {False: 1.76, True: 1.70}

# ---- the Mixamo skeleton onto the rig's bones: each joint's weight goes to one bone (or is shared, the jiggle bones)
_SIDE = {"Left": "L", "Right": "R"}


def rig_bones(joint: str) -> list[tuple[str, float]]:
    """the rig bones (and shares) a Mixamo joint's weight goes to"""
    j = re.sub(r"_\d+$", "", joint.replace("mixamorig:", ""))
    if j in ("Hips",):
        return [("hips", 1.0)]
    if j == "Spine" or j == "belly":
        return [("spine", 1.0)]
    if j in ("Spine1", "Spine2") or j.startswith("breast"):
        return [("chest", 1.0)]
    if j == "Neck":
        return [("neck", 1.0)]
    if j in ("Head", "HeadTop_End"):
        return [("head", 1.0)]
    if j.startswith("booty"):
        s = "L" if j.endswith("_l") else "R"
        return [("hips", 0.7), ("thigh" + s, 0.3)]
    m = re.match(r"(Left|Right)(.*)", j)
    if not m:
        return [("hips", 1.0)]
    s, part = _SIDE[m.group(1)], m.group(2)
    if part == "Shoulder":
        return [("chest", 1.0)]
    if part == "Arm":
        return [("upperArm" + s, 1.0)]
    if part == "ForeArm":
        return [("forearm" + s, 1.0)]
    if part.startswith("Hand"):
        return [("hand" + s, 1.0)]
    if part == "UpLeg":
        return [("thigh" + s, 1.0)]
    if part == "Leg":
        return [("shin" + s, 1.0)]
    return [("foot" + s, 1.0)]                                 # Foot, ToeBase, Toe_End


# ---- the fingers (Kobina, 12 Nov 2026: fingers posed, a grip on a phone, a load, a steering wheel): the model's own
# finger joints kept beside the rig's bones as bones NB on, the near and close levels only (the middle and far fold
# them into the hand, as every level did before). Per side, left then right, a thumb and four fingers, three joints
# each (Mixamo's fourth, the tip's end, goes with the third). A vertex's `fw`: each finger joint's share of its weight,
# which its hand's column in `w` holds too (so all else reads `w` as before).
FINGERS = ("Thumb", "Index", "Middle", "Ring", "Pinky")
NF = 2 * len(FINGERS) * 3


def finger_index(joint: str) -> int:
    """a Mixamo joint's finger bone (0 .. NF - 1), -1 for any other"""
    m = re.match(r"(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)(\d)$", re.sub(r"_\d+$", "", joint.replace("mixamorig:", "")))
    if not m:
        return -1
    side = 0 if m.group(1) == "Left" else 1
    return side * 15 + FINGERS.index(m.group(2)) * 3 + min(int(m.group(3)), 3) - 1


#: each skeleton's finger joints in the rest pose (NF x 3), the man's (False) and the woman's (True): rest_pose sets them
FINGER_REST: dict[bool, np.ndarray] = {}


# ---- the glTF file
_CT = {5126: ("<f4", 4), 5123: ("<u2", 2), 5125: ("<u4", 4), 5121: ("u1", 1), 5120: ("i1", 1), 5122: ("<i2", 2)}
_NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


class _Glb:
    def __init__(self, path: Path):
        d = path.read_bytes()
        n = struct.unpack_from("<I", d, 12)[0]
        self.j = json.loads(d[20:20 + n])
        self.bin = d[20 + n + 8:]

    def get(self, i: int) -> np.ndarray:
        a = self.j["accessors"][i]
        v = self.j["bufferViews"][a["bufferView"]]
        dt, size = _CT[a["componentType"]]
        n = _NC[a["type"]]
        off = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        stride = v.get("byteStride", 0)
        if stride and stride != size * n:
            raw = np.frombuffer(self.bin, np.uint8, stride * a["count"], off).reshape(-1, stride)[:, :size * n]
            out = np.frombuffer(raw.tobytes(), dt).reshape(-1, n)
        else:
            out = np.frombuffer(self.bin, dt, a["count"] * n, off).reshape(-1, n)
        if a.get("normalized"):
            out = out.astype(np.float64) / float(np.iinfo(out.dtype).max)
        return out


def source(female: bool) -> Path:
    for d in SRC_DIRS:
        if (d / FILES[female]).exists():
            return d / FILES[female]
    raise FileNotFoundError(f"{FILES[female]} in none of {SRC_DIRS}")


def load(female: bool) -> tuple[list[dict], dict[str, np.ndarray]]:
    """The model as it is in its file (its bind pose, metres): its parts (one a material: name, material, p, n, w over
    the rig's bones, tri) and its joints' heads by Mixamo name (without the prefix and number)."""
    g = _Glb(source(female))
    skin = g.j["skins"][0]
    names = [g.j["nodes"][k]["name"] for k in skin["joints"]]
    ibm = g.get(skin["inverseBindMatrices"]).reshape(-1, 4, 4)
    heads = {re.sub(r"_\d+$", "", n.replace("mixamorig:", "")): np.linalg.inv(m.T)[:3, 3] / 100.0 for n, m in zip(names, ibm)}
    to_rig = np.zeros((len(names), NB))
    to_f = np.zeros((len(names), NF))
    for k, n in enumerate(names):
        for b, s in rig_bones(n):
            to_rig[k, B[b]] += s
        if finger_index(n) >= 0:
            to_f[k, finger_index(n)] = 1.0
    mats = g.j["materials"]
    parts = []
    for m in g.j["meshes"]:
        p = m["primitives"][0]
        at = p["attributes"]
        J = g.get(at["JOINTS_0"]).astype(np.int64)
        W = g.get(at["WEIGHTS_0"]).astype(np.float64)
        w = np.zeros((len(J), NB))
        fw = np.zeros((len(J), NF))
        for c in range(4):
            w += W[:, c:c + 1] * to_rig[J[:, c]]
            fw += W[:, c:c + 1] * to_f[J[:, c]]
        tot = np.maximum(w.sum(1, keepdims=True), 1e-9)
        w /= tot
        fw /= tot
        name = m["name"].replace("female player character_", "").replace("male player character_", "").rsplit("_", 1)[0]
        parts.append({"name": name, "mat": mats[p.get("material", 0)]["name"], "p": g.get(at["POSITION"]).astype(np.float64) / 100.0,
                      "n": g.get(at["NORMAL"]).astype(np.float64), "w": w, "fw": fw, "tri": g.get(p["indices"]).reshape(-1, 3).astype(np.int64)})
    return parts, heads


# ---- into the rig's rest pose
def _align(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """the least rotation taking direction a to direction b"""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), float(a @ b)
    if np.linalg.norm(v) < 1e-9:
        return np.eye(3)
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1.0 + c)


def skeleton(heads: dict[str, np.ndarray]) -> np.ndarray:
    """the rig's eighteen bone heads on this model, in its bind pose"""
    h = np.zeros((NB, 3))
    h[B["hips"]], h[B["spine"]], h[B["chest"]] = heads["Hips"], heads["Spine"], heads["Spine1"]
    h[B["neck"]], h[B["head"]] = heads["Neck"], heads["Head"]
    for s, side in (("L", "Left"), ("R", "Right")):
        h[B["upperArm" + s]], h[B["forearm" + s]], h[B["hand" + s]] = heads[side + "Arm"], heads[side + "ForeArm"], heads[side + "Hand"]
        h[B["thigh" + s]], h[B["shin" + s]], h[B["foot" + s]] = heads[side + "UpLeg"], heads[side + "Leg"], heads[side + "Foot"]
    h[B["prop"]] = h[B["handR"]]
    return h


def rest_pose(parts: list[dict], heads: dict[str, np.ndarray], female: bool) -> np.ndarray:
    """Puts the model (in place) into the rig's rest pose at the person's height: each arm turned down onto the rig's
    line from its shoulder (the upper arm onto the rig's upper arm, the forearm then onto its forearm, the hand with
    it), skinned by the model's own weights; then scaled. Returns the bone heads in that pose."""
    h = skeleton(heads)
    R = np.repeat(np.eye(3)[None], NB, 0)
    h2 = h.copy()
    rh = rig.HEAD
    for s in "LR":
        ua, fa, ha = B["upperArm" + s], B["forearm" + s], B["hand" + s]
        Ru = _align(h[fa] - h[ua], rh[fa] - rh[ua])
        Rf = _align(Ru @ (h[ha] - h[fa]), rh[ha] - rh[fa]) @ Ru
        R[ua], R[fa], R[ha] = Ru, Rf, Rf
        h2[fa] = h[ua] + Ru @ (h[fa] - h[ua])
        h2[ha] = h2[fa] + Rf @ (h[ha] - h[fa])
    h2[B["prop"]] = h2[B["handR"]]
    for q in parts:
        p, n, w = q["p"], q["n"], q["w"]
        out = np.zeros_like(p)
        nout = np.zeros_like(n)
        for b in range(NB):
            k = w[:, b] > 0
            if not k.any():
                continue
            out[k] += w[k, b:b + 1] * ((p[k] - h[b]) @ R[b].T + h2[b])
            nout[k] += w[k, b:b + 1] * (n[k] @ R[b].T)
        q["p"], q["n"] = out, nout / np.maximum(np.linalg.norm(nout, axis=1, keepdims=True), 1e-9)
    top = max(float(q["p"][:, 1].max()) for q in parts)
    k = HEIGHT[female] / top
    for q in parts:
        q["p"] = q["p"] * k
    # (the finger joints, each with its hand)
    hf = np.zeros((NF, 3))
    for name, at in heads.items():
        i = finger_index(name)
        if i >= 0 and name[-1] in "123":
            hb = B["hand" + ("L" if i < 15 else "R")]
            hf[i] = (at - h[hb]) @ R[hb].T + h2[hb]
    FINGER_REST[female] = hf * k
    return h2 * k


# ---- the clips on this skeleton
def retarget(rows: np.ndarray, h_rig: np.ndarray, h_new: np.ndarray) -> np.ndarray:
    """Baked clips (frames x bones x 12: each bone's skinning matrix by rows, [s R | t], every rest orientation the
    identity) made for the rig's bone heads `h_rig`, played on a skeleton whose heads are `h_new`: every bone turns as
    it did, each joint hangs off its parent's by this skeleton's own offset, and the hips rise, fall and sway in
    proportion to its legs. The matrices stay skinning matrices: World_posed x inverse(World_rest)."""
    f = rows.reshape(len(rows), NB, 3, 4).astype(np.float64)
    A, t = f[..., :3], f[..., 3]
    P = np.einsum("fbij,bj->fbi", A, h_rig) + t                              # where each joint is, posed
    k = h_new[B["hips"], 1] / h_rig[B["hips"], 1]
    P2 = np.zeros_like(P)
    hips = B["hips"]
    P2[:, hips] = h_new[hips] + (P[:, hips] - h_rig[hips]) * k
    for b, par in enumerate(rig.PARENT):
        if par < 0:
            continue
        # the parent's turn without its scale (a folded phone has none)
        Ap = A[:, par]
        s = np.cbrt(np.abs(np.linalg.det(Ap)))[:, None, None]
        Rp = np.where(s > 1e-6, Ap / np.maximum(s, 1e-6), np.eye(3)[None])
        off, off_rig = h_new[b] - h_new[par], h_rig[b] - h_rig[par]
        stretch = np.linalg.norm(P[:, b] - P[:, par], axis=1) / max(np.linalg.norm(off_rig), 1e-9) if np.linalg.norm(off_rig) > 1e-6 else np.ones(len(P))
        P2[:, b] = P2[:, par] + np.einsum("fij,j->fi", Rp, off) * stretch[:, None]
    t2 = P2 - np.einsum("fbij,bj->fbi", A, h_new)
    out = np.concatenate([A, t2[..., None]], -1)
    return out.reshape(len(rows), NB * 12).astype(np.float32)


def stride_k(h_new: np.ndarray) -> float:
    """how much further this skeleton's walks carry it than the rig's (its legs' length to the rig's)"""
    return float(h_new[B["hips"], 1] / rig.HEAD[B["hips"], 1])


# ---- meshes. A part: p, n, w (over the rig's bones), tri; per vertex its region, optional-part bits and hair bits
#: per-vertex keys a part has besides its triangles; `off` is a face part's offset from its own centre (an eye's, a
#: brow's, the lips'), by which the shader reshapes it (src/npc/faces.ts)
VKEYS = ("p", "n", "w", "reg", "opt", "hair", "off", "ramp", "uv", "fw")


def _vk(q: dict, k: str) -> np.ndarray:
    """a part's per-vertex `k`, its finger weights none where it was made without them"""
    return q[k] if k in q else np.zeros((len(q["p"]), NF))


def part(p, n, w, tri, reg, opt=0, hair=0, fw=None) -> dict:
    nv = len(p)
    per = lambda x: np.full(nv, x, np.int64) if np.isscalar(x) else np.asarray(x, np.int64)
    return {"p": np.asarray(p, np.float64), "n": np.asarray(n, np.float64), "w": np.asarray(w, np.float64),
            "tri": np.asarray(tri, np.int64).reshape(-1, 3), "reg": per(reg), "opt": per(opt), "hair": per(hair), "off": np.zeros((nv, 3)),
            "ramp": np.zeros(nv), "uv": np.zeros((nv, 2)), "fw": np.zeros((nv, NF)) if fw is None else np.asarray(fw, np.float64)}


def sub(q: dict, keep: np.ndarray) -> dict:
    """the triangles `keep` (a mask) of a part, its vertices compacted"""
    tri = q["tri"][keep]
    used = np.unique(tri)
    remap = np.full(len(q["p"]), -1, np.int64)
    remap[used] = np.arange(len(used))
    out = {k: _vk(q, k)[used] for k in VKEYS}
    out["tri"] = remap[tri]
    return out


def join(parts: list[dict]) -> dict:
    parts = [q for q in parts if q is not None and len(q["tri"])]
    out = {k: np.concatenate([_vk(q, k) for q in parts]) for k in VKEYS}
    base = np.cumsum([0] + [len(q["p"]) for q in parts])[:-1]
    out["tri"] = np.concatenate([q["tri"] + b for q, b in zip(parts, base)])
    return out


def split(q: dict, f) -> tuple[dict, dict]:
    """A part cut along f = 0 (f a value per vertex, cut where it crosses zero along each edge): the part where f >= 0
    and the part where it is below, each with vertices of its own, so a colour or a garment ends on a clean line."""
    f = np.asarray(f, np.float64).copy()
    f[np.abs(f) < 1e-7] = 1e-7
    s = f >= 0
    nv = len(q["p"])
    new_p, new_n, new_w, src, edge = [], [], [], [], {}

    def cut(a: int, b: int) -> int:
        key = (min(a, b), max(a, b))
        if key not in edge:
            t = f[a] / (f[a] - f[b])
            new_p.append(q["p"][a] + (q["p"][b] - q["p"][a]) * t)
            nn = q["n"][a] + (q["n"][b] - q["n"][a]) * t
            new_n.append(nn / max(np.linalg.norm(nn), 1e-9))
            ww = q["w"][a] + (q["w"][b] - q["w"][a]) * t
            new_w.append(ww / max(ww.sum(), 1e-9))
            src.append(a)
            edge[key] = nv + len(src) - 1
        return edge[key]

    pos, neg = [], []
    for t in q["tri"]:
        si = s[t]
        if si.all():
            pos.append(t)
        elif not si.any():
            neg.append(t)
        else:
            lone = next(k for k in range(3) if si[k] != si[(k + 1) % 3] and si[k] != si[(k + 2) % 3])
            l, a, b = t[lone], t[(lone + 1) % 3], t[(lone + 2) % 3]
            x, y = cut(l, a), cut(l, b)
            (pos if s[l] else neg).append((l, x, y))
            (neg if s[l] else pos).extend([(x, a, b), (x, b, y)])
    full = {"p": np.concatenate([q["p"], np.reshape(new_p, (-1, 3))]), "n": np.concatenate([q["n"], np.reshape(new_n, (-1, 3))]),
            "w": np.concatenate([q["w"], np.reshape(new_w, (-1, NB))])}
    idx = np.concatenate([np.arange(nv), np.asarray(src, np.int64)])
    for k in ("reg", "opt", "hair", "off", "ramp", "uv", "fw"):
        full[k] = _vk(q, k)[idx]
    tris = np.asarray(pos + neg, np.int64).reshape(-1, 3)
    full["tri"] = tris
    k = np.zeros(len(tris), bool)
    k[:len(pos)] = True
    return sub(full, k), sub(full, ~k)


def vnormals(p: np.ndarray, tri: np.ndarray) -> np.ndarray:
    fn = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
    n = np.zeros_like(p)
    for c in range(3):
        np.add.at(n, tri[:, c], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def _weld(p: np.ndarray) -> np.ndarray:
    """each vertex's index among the places (vertices in the same place are one: the model splits its halves' normals)"""
    _, w = np.unique(np.round(p / 1e-5).astype(np.int64), axis=0, return_inverse=True)
    return w.reshape(-1)


def wnormals(p: np.ndarray, tri: np.ndarray) -> np.ndarray:
    """vertex normals with the vertices in the same place as one"""
    w = _weld(p)
    fn = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
    acc = np.zeros((w.max() + 1, 3))
    for c in range(3):
        np.add.at(acc, w[tri[:, c]], fn)
    n = acc[w]
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def lifted(q: dict, k: float, over: float = 0.03, reg: int | None = None, smooth: int = 0) -> dict:
    """a part moved out along its normals by `k` m (in, below 0), its edge staying where it is: the move grows from the
    edge over `over` m on a smooth ramp (a ramp with a corner shows as a ridge), along normals welded where the model's
    halves meet (pushed apart, they left a crease down the middle). `ramp` is that ramp. `smooth`: so many rounds of
    smoothing inside its edge (Taubin's, which does not shrink it), for a surface that is skin: the hair it was had
    creases the skin must not"""
    t = np.clip(_edge_dist(q) / over, 0.0, 1.0)
    ramp = t * t * (3 - 2 * t)
    out = {kk: v.copy() for kk, v in q.items()}
    p = q["p"] + wnormals(q["p"], q["tri"]) * (k * ramp)[:, None]
    if smooth:
        w = _weld(p)
        n = w.max() + 1
        tri = w[q["tri"]]
        e = np.unique(np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), axis=1), axis=0, return_counts=True)
        edges, count = e
        fixed = np.zeros(n, bool)
        fixed[edges[count == 1].ravel()] = True
        P = np.zeros((n, 3))
        P[w] = p
        deg = np.zeros(n)
        np.add.at(deg, edges[:, 0], 1)
        np.add.at(deg, edges[:, 1], 1)
        for _ in range(smooth):
            for f in (0.5, -0.53):
                acc = np.zeros((n, 3))
                np.add.at(acc, edges[:, 0], P[edges[:, 1]])
                np.add.at(acc, edges[:, 1], P[edges[:, 0]])
                d = acc / np.maximum(deg, 1)[:, None] - P
                P = np.where(fixed[:, None], P, P + f * d)
        p = P[w]
    out["p"] = p
    out["n"] = wnormals(out["p"], out["tri"])
    out["ramp"] = ramp
    if reg is not None:
        out["reg"][:] = reg
    return out


def shell(q: dict, d: float, reg: int) -> dict:
    """a garment laid over a piece of skin: the same surface `d` m out along it, the same weights"""
    out = {k: v.copy() for k, v in q.items()}
    out["p"] = q["p"] + q["n"] * d
    out["reg"][:] = reg
    return out


def weight_of(q: dict, *names: str) -> np.ndarray:
    return sum(q["w"][:, B[n]] for n in names)


# ---- the model's own parts, in their regions
REGION = {"skin": SKIN, "nails": PALM, "hair": HAIR, "brows_hair": HAIR, "lashes_hair": HAIR, "eyes_eyes": SCLERA,
          "eyes_pupil": EYE, "eyes_pupils": EYE, "lips": LIP, "makeup": DARK}
#: the rig's head bone
HEAD_B = B["head"]


class Model:
    """One of the two, in the rig's rest pose: its parts by name (the clothing and shoes split into their regions) and
    its skeleton (`h`, the eighteen bone heads)."""

    def __init__(self, female: bool):
        self.female = female
        parts, heads = load(female)
        self.h = rest_pose(parts, heads, female)
        self.hf = FINGER_REST[female]
        self.parts: dict[str, dict] = {}
        for q in parts:
            name = q["name"]
            if name in REGION:
                self.parts[name] = part(q["p"], q["n"], q["w"], q["tri"], REGION[name], fw=q["fw"])
            elif name == "shoes":
                sole, up = split(part(q["p"], q["n"], q["w"], q["tri"], SHOES), 0.018 - q["p"][:, 1])
                sole["reg"][:] = SOLE
                self.parts["shoes"], self.parts["sole"] = up, sole
            elif name == "clothing":
                c = part(q["p"], q["n"], q["w"], q["tri"], TOP)
                # the woman's crop top and hot pants are pieces of their own; the man's tee and trousers meet at his waist
                waist = 1.17 if female else self.h[B["hips"], 1] + 0.01
                top, bottom = split(c, c["p"][:, 1] - waist)
                top["reg"][:], bottom["reg"][:] = TOP, BOTTOM
                self.parts["top"], self.parts["bottom"] = top, bottom
        skin = self.parts["skin"]
        eyes = self.parts["eyes_eyes"]["p"]
        self.eye_y = float(eyes[:, 1].mean())
        # his hair is his cap and his beard (the front of it below his eyes)
        hair = self.parts["hair"]
        if female:
            self.parts["cap"] = hair
        else:
            c = hair["p"][hair["tri"]].mean(1)
            front = (c[:, 1] < self.eye_y - 0.02) & (c[:, 2] > -0.005)
            self.parts["beard"], self.parts["cap"] = sub(hair, front), sub(hair, ~front)
        cp = self.parts["cap"]["p"]
        hp = np.concatenate([skin["p"][skin["w"][:, HEAD_B] > 0.6], cp])
        self.head_c = np.array([0.0, 0.5 * (hp[:, 1].min() + cp[:, 1].max()), 0.5 * (cp[:, 2].min() + cp[:, 2].max())])


# ---- what the woman wears in town, laid over her body (the crop top and hot pants are the beach's)
def _cover_tee(m: Model, q: dict, sleeve: float, hem: float, neck_drop: float) -> np.ndarray:
    """> 0 where a top covers the body: below a neckline (lower at the front), above a hem, the arm down to `sleeve` m
    below the shoulder (0: none)"""
    p = q["p"]
    arm = weight_of(q, "upperArmL", "upperArmR", "forearmL", "forearmR", "handL", "handR")
    neck_y = m.h[B["neck"], 1] + 0.008 - neck_drop * np.clip((p[:, 2] - m.h[B["neck"], 2]) / 0.07, 0.0, 1.0)
    f_neck = neck_y - p[:, 1]
    f_hem = p[:, 1] - hem
    shoulder = m.h[B["upperArmL"], 1]
    f_arm = arm * (sleeve - (shoulder - p[:, 1])) + (1.0 - arm) * 0.05 if sleeve > 0 else 0.5 - arm
    return np.minimum(np.minimum(f_neck, f_hem), f_arm)


def _cover_trousers(m: Model, q: dict, top: float, ankle: float) -> np.ndarray:
    p = q["p"]
    arm = weight_of(q, "upperArmL", "upperArmR", "forearmL", "forearmR", "handL", "handR")
    return np.minimum(np.minimum(top - p[:, 1], p[:, 1] - ankle), 0.5 - arm)


def _skirt(m: Model, skin: dict, top: float, hem: float, flare: float, reg: int, rings_n: int = 7, kind: int | None = None,
           ease0: float = 0.006, ease1: float = 0.006, gap: float = 0.0, sway: float = 0.8, hang: bool = False) -> dict:
    """a skirt: rings from the waist down, each round the body at its height with a little ease, flaring below the
    hips; it moves with the hips at the waist and partly with each thigh towards the hem. Also a tunic's or a jacket's
    skirt below the waist (`kind`, a garment's): `ease0` the ease at its top ring (below 0: inside the cloth it hangs
    from, so its edge is hidden) and `ease1` at the others, `gap` the half-angle (radians) of an opening at the front
    at the hem, closing to none at the top (a jacket's fronts below its button), `sway` how much of the hem goes with
    the thighs, `hang` straight down from its top: never narrower, round one middle (a tunic drawn up short squeezes its
    rings together, and rings that followed the legs in and out lay in folds)"""
    p = skin["p"]
    arm = weight_of(skin, "upperArmL", "upperArmR", "forearmL", "forearmR", "handL", "handR")
    body = p[arm < 0.3]
    ys = np.linspace(top, hem, rings_n)
    n_around = 18
    rings, bare = [], None
    for k, y in enumerate(ys):
        win = 0.03
        band = body[np.abs(body[:, 1] - y) < win]
        while len(band) < 6:
            win *= 1.5
            band = body[np.abs(body[:, 1] - y) < win]
        t = k / (len(ys) - 1)
        x0, x1 = band[:, 0].min(), band[:, 0].max()
        z0, z1 = band[:, 2].min(), band[:, 2].max()
        cx, cz = 0.5 * (x0 + x1), 0.5 * (z0 + z1)
        # (round the widest the body has been above: a skirt hangs from the hips, it does not follow the legs in)
        rx, rz = 0.5 * (x1 - x0), 0.5 * (z1 - z0)
        if bare and hang:
            # (round the middle above, never narrower, grown where it must to take in all of the body here)
            rx, rz, cx, cz = max(bare[0], abs(cx - bare[2]) + rx), max(bare[1], abs(cz - bare[3]) + rz), bare[2], bare[3]
        elif bare:
            rx, rz = max(rx, bare[0] - flare * 0.4 / len(ys)), max(rz, bare[1] - flare * 0.4 / len(ys))
        bare = (rx, rz, cx, cz)
        # (the ease over the body, not over the ring above: added ring after ring it was a bell)
        ease = ease0 + (ease1 - ease0) * min(1.0, k / 3.0) + flare * t
        rings.append((cx, cz, rx + ease, rz + ease))
    pts, wts = [], []
    # (an opening at the front: the ring's columns spread over what is left of the turn)
    cols = n_around + (1 if gap > 0 else 0)
    for k, (y, (cx, cz, rx, rz)) in enumerate(zip(ys, rings)):
        t = k / (len(ys) - 1)
        g = gap * t
        for j in range(cols):
            # (a = 0 is the front)
            a = (2 * np.pi * j / n_around) if gap <= 0 else (g + (2 * np.pi - 2 * g) * j / n_around)
            x, z = cx + rx * np.sin(a), cz + rz * np.cos(a)
            pts.append((x, y, z))
            # (towards the hem it goes with the legs, each side with its own and the middle with both, so a stride
            # carries the cloth with it instead of coming through it)
            w = np.zeros(NB)
            sh = sway * t ** 1.2
            left = float(np.clip(0.5 + (x - cx) / max(rx, 1e-3) * 0.8, 0.0, 1.0))
            w[B["hips"]], w[B["thighL"]], w[B["thighR"]] = 1.0 - sh, sh * left, sh * (1.0 - left)
            wts.append(w)
    tri = []
    for k in range(len(ys) - 1):
        for j in range(n_around):
            a, b = k * cols + j, k * cols + ((j + 1) % cols if gap <= 0 else j + 1)
            c, d = a + cols, b + cols
            tri += [(a, c, b), (b, c, d)]
    pts = np.asarray(pts)
    tri = np.asarray(tri)
    q = part(pts, vnormals(pts, tri), np.asarray(wts), tri, reg, hair=(K_SKIRT if kind is None else kind) << 8)
    q["off"][:, 1] = pts[:, 1] - top
    return q


# ---- garments some wear and others do not (Kobina, 31 Oct 2026: "In Accra most men wear t shirts and jeans, khakis of
# different colors. some wear shorts, beach shirt and shorts, suits, kaftan ... even the women like to wear casual, non
# African print clothing too"): pieces laid over a variant's own clothes, each worn by those a switch of the
# simulation's says (wasm/accra-sim ped.rs G_*, in the record's look2). A piece's kind is K_GARMENT + 2 x its switch,
# + 1 where it is worn with the switch on (+ 0 with it off); the shader leaves out the rest at the cost of a fetch
# (src/npc/materials.ts). Nothing of what most people wear is cut for the others: a long trouser leg is whole and the
# shorts are a piece of their own, so no seam shows on the many for the few.
K_GARMENT = 32
G_SHORTS, G_SLEEVES, G_COLLAR, G_TUNIC, G_JACKET, G_LONG = range(6)
#: the kind of a tunic's rings, whose drop from its top the simulation's lengths draw up (a shirt worn out, a smock, a
#: kaftan): its `off` is that drop, as a skirt's is
K_TUNIC = K_GARMENT + 2 * G_TUNIC + 1
#: her legs under a skirt of length k (0 .. 2) are kind K_LEGS + k, drawn only under that length: whole from inside its
#: hem down (none under a skirt to the ankle). A stride's forward leg came through the front of a longer skirt; whole
#: for each length, they have no seam where a shorter one's would end
K_LEGS = 48


def worn(q: dict, switch: int, on: bool = True) -> dict:
    """a garment piece worn by those whose `switch` is on (`on`), or off"""
    q["hair"][:] = (K_GARMENT + 2 * switch + int(on)) << 8
    return q


def _out(q: dict, d, reg: int | None = None) -> dict:
    """a copy of a piece moved out along its welded normals by `d` m (a number, or one a vertex): a garment over what
    it covers (the model's own normals are split along its seams, and a copy moved out along them tears there)"""
    out = {k: v.copy() for k, v in q.items()}
    out["p"] = q["p"] + wnormals(q["p"], q["tri"]) * np.reshape(np.asarray(d, np.float64), (-1, 1))
    out["n"] = wnormals(out["p"], out["tri"])
    if reg is not None:
        out["reg"][:] = reg
    return out


def _slice(q: dict, y: float) -> np.ndarray:
    """where a piece crosses the height y: points along its outline (x, z)"""
    p, tri = q["p"], q["tri"]
    out = []
    for a, b in ((0, 1), (1, 2), (2, 0)):
        pa, pb = p[tri[:, a]], p[tri[:, b]]
        k = (pa[:, 1] - y) * (pb[:, 1] - y) < 0
        t = (y - pa[k, 1]) / (pb[k, 1] - pa[k, 1])
        out.append(pa[k] + (pb[k] - pa[k]) * t[:, None])
    pts = np.concatenate(out) if out else np.zeros((0, 3))
    return pts[:, [0, 2]]


def _weights_from(q: dict, src: dict) -> np.ndarray:
    """a made piece's bone weights: those of the nearest vertex of what it lies on"""
    from scipy.spatial import cKDTree
    _, j = cKDTree(src["p"]).query(q["p"])
    return src["w"][j]


#: a man's shorts end this far above his knee joint (m); his legs under them are his trousers' legs drawn in to a calf's
SHORTS_HEM = 0.045
#: a tunic hangs from this far above his trousers' top to its longest (mid-calf); the simulation draws it up to a shirt
#: worn out (to the seat), a smock (the thigh), a kaftan (the knee) or a long one (people.json `lengths`)
TUNIC_TOP, TUNIC_HEM = 0.05, 0.36
#: a dress's skirt is made to the ankle; the simulation draws it up to the knee, below it, mid-calf
SKIRT_HEM = 0.14
#: how far each length's hem is below the hips (a tunic's: a shirt worn out, a smock) or the knee joint (a kaftan, and a
#: skirt's: at the knee, below it, mid-calf); the longest is as made
TUNIC_HEMS = (("hips", -0.13), ("hips", -0.25), ("knee", -0.01))
SKIRT_HEMS = (("knee", -0.045), ("knee", -0.145), ("knee", -0.265))
#: each length as a share of the longest (people.json `lengths`; the shader draws a tunic's or a skirt's rings up by it),
#: filled as the variants are made
LENGTHS: dict[str, list[float]] = {}


def cloth_info() -> dict:
    """where the cloth looks' places are (people.json `cloth`, src/npc/clothLook.ts ClothMeta): his tee's neckline at the
    front and the back, his jacket's button, his wrist, and the middle of a tee's chest graphic on him and on her (m)"""
    m, f = Model(False), Model(True)
    tp = m.parts["top"]["p"]
    mid = np.abs(tp[:, 0]) < 0.03
    return {"neckF": round(float(tp[mid & (tp[:, 2] > 0), 1].max()), 4), "neckB": round(float(tp[mid & (tp[:, 2] < 0), 1].max()), 4),
            "button": round(float(m.h[B["spine"], 1] + 0.05), 4), "wrist": round(float(m.h[B["handL"], 1] + 0.025), 4),
            "chestM": round(float(m.h[B["neck"], 1] - 0.16), 4), "chestF": round(float(f.h[B["neck"], 1] - 0.12), 4)}


def _lengths(m: Model, top: float, longest: float, hems) -> list[float]:
    at = {"hips": m.h[B["hips"], 1], "knee": m.h[B["shinL"], 1]}
    return [round(float((top - (at[j] + d)) / (top - longest)), 4) for j, d in hems] + [1.0]


def _tee_sleeves(m: Model) -> dict:
    """his tee's short sleeves (what of it goes with his arms)"""
    top = m.parts["top"]
    arm = weight_of(top, "upperArmL", "upperArmR", "forearmL", "forearmR", "handL", "handR")
    return split(top, arm - 0.5)[0]


def _shirt_sleeves(m: Model, d_cuff: float, d_arm: float, reg: int, above_wrist: float = 0.025, over: dict | None = None) -> dict:
    """long sleeves: over his tee's short sleeves (or `over`, the tee as a jacket has it) and on down his forearms to
    the wrist, one surface, so nothing shows where the tee's sleeve ends; `d_cuff` m off the skin at the cuff and
    `d_arm` up the arm and over the rest"""
    skin = m.parts["skin"]
    arm = weight_of(skin, "upperArmL", "upperArmR", "forearmL", "forearmR", "handL", "handR")
    fa = sub(skin, (arm > 0.5)[skin["tri"]].all(1))
    wrist = m.h[B["handL"], 1] + above_wrist
    fa, _ = split(fa, fa["p"][:, 1] - wrist)
    fa = join([_tee_sleeves(m) if over is None else over, fa])
    y = fa["p"][:, 1]
    t = np.clip((y - wrist) / 0.08, 0.0, 1.0)
    return _out(fa, d_cuff + (d_arm - d_cuff) * t * t * (3 - 2 * t), reg)


def _collar(m: Model) -> dict:
    """a shirt's collar: a band standing up the neck from the tee's neckline and folded down over it, open at the
    front, its points coming down onto the chest; both sides drawn (its inside shows at the front)"""
    neck = m.parts["skin"]
    nk = sub(neck, ((neck["w"][:, B["neck"]] + neck["w"][:, B["head"]]) > 0.5)[neck["tri"]].all(1))
    top = m.parts["top"]
    # the neckline: how high the tee comes up the neck at the front and the back
    tp = top["p"]
    mid = np.abs(tp[:, 0]) < 0.03
    y_front, y_back = float(tp[mid & (tp[:, 2] > 0), 1].max()), float(tp[mid & (tp[:, 2] < 0), 1].max())
    ring = _slice(nk, y_back - 0.005)
    cx, cz = 0.5 * (ring[:, 0].min() + ring[:, 0].max()), 0.5 * (ring[:, 1].min() + ring[:, 1].max())
    rx, rz = 0.5 * (ring[:, 0].max() - ring[:, 0].min()), 0.5 * (ring[:, 1].max() - ring[:, 1].min())
    gap, cols = 0.30, 26
    rows = []
    for j in range(cols + 1):
        a = gap + (2 * np.pi - 2 * gap) * j / cols                # (a = 0: the front)
        front = ((1 + np.cos(a)) / 2) ** 4
        yb = y_back - (y_back - y_front) * ((1 + np.cos(a)) / 2) ** 2 - 0.006
        h = 0.030 - 0.012 * front
        s, c = np.sin(a), np.cos(a)
        at = lambda r, y: (cx + (rx + r) * s, y, cz + (rz + r) * c)
        # the stand from the neckline up the neck; the fall from its fold down over the tee, lower at the points
        rows.append([at(0.002, yb), at(0.005, yb + h), at(0.020 + 0.012 * front, yb - 0.010 - 0.034 * front)])
    pts = np.asarray(rows).reshape(-1, 3)
    tri = []
    for j in range(cols):
        for r in range(2):
            a, b = j * 3 + r, (j + 1) * 3 + r
            tri += [(a, b, a + 1), (b, b + 1, a + 1)]
    tri = np.asarray(tri)
    q = part(pts, vnormals(pts, tri), np.zeros((len(pts), NB)), tri, TOP)
    q["w"] = _weights_from(q, join([nk, top]))
    # (its underside: the same triangles turned, a millimetre in)
    under = {k: v.copy() for k, v in q.items()}
    under["tri"] = tri[:, ::-1]
    under["p"] = q["p"] - q["n"] * 0.0012
    under["n"] = -q["n"]
    return join([q, under])


def _jacket(m: Model, d: float = 0.012) -> list[dict]:
    """a suit's jacket: his tee and its short sleeves `d` m further out, open in a V from the button to the neck (the
    shirt and the tie show in it), sleeves of its own to just above his shirt's cuffs, and its skirt to the seat, its
    fronts parting below the button"""
    top = m.parts["top"]
    p = top["p"]
    button = m.h[B["spine"], 1] + 0.05
    neck = float(p[:, 1].max())
    t = np.clip((p[:, 1] - button) / (neck - button), 0.0, 1.0)
    w = 0.078 * t ** 0.85 - 0.0015
    body, _ = split(top, np.maximum(np.abs(p[:, 0]) - w, 0.02 - p[:, 2]))
    # (its body and sleeves one surface: as two, moved out each along its own normals, they parted at the shoulder)
    jacket = _shirt_sleeves(m, d - 0.002, d, OUTER, above_wrist=0.045, over=body)
    hips = m.h[B["hips"], 1]
    skirt = _skirt(m, join([m.parts["skin"], top, m.parts["bottom"]]), hips + TUNIC_TOP, hips - 0.15, 0.012, OUTER, rings_n=4,
                   kind=K_GARMENT + 2 * G_JACKET + 1, ease0=0.008, ease1=0.02, gap=0.42, sway=0.45, hang=True)
    return [worn(jacket, G_JACKET), skirt]


def _man_garments(m: Model) -> list[dict]:
    """what he may wear over or instead of his tee and trousers: shorts (and his legs under them), long sleeves, a
    collar, a tunic below the waist (a shirt worn out, a smock, a kaftan), a jacket"""
    P = m.parts
    bottom = P["bottom"]
    hem = m.h[B["shinL"], 1] + SHORTS_HEM
    trousers = worn({k: v.copy() for k, v in bottom.items()}, G_SHORTS, False)
    # the shorts: his trousers above the hem, opening out a little towards it
    shorts, _ = split(bottom, bottom["p"][:, 1] - hem)
    crotch = m.h[B["hips"], 1] - 0.12
    t = np.clip((crotch - shorts["p"][:, 1]) / (crotch - hem), 0.0, 1.0)
    shorts = worn(_out(shorts, 0.009 * t ** 1.5), G_SHORTS)
    # his legs under them: the trousers' legs from inside the shorts down, drawn in towards the bones to a calf and an
    # ankle
    legs, _ = split(bottom, hem + 0.09 - bottom["p"][:, 1])
    lp = legs["p"].copy()
    side = np.where(lp[:, 0] >= 0, "L", "R")
    knee = np.stack([m.h[B["shin" + s]] for s in side])
    ankle = np.stack([m.h[B["foot" + s]] for s in side])
    u = np.clip((knee[:, 1] - lp[:, 1]) / (knee[:, 1] - ankle[:, 1]), 0.0, 1.0)[:, None]
    axis = knee + (ankle - knee) * u
    s = 0.93 - 0.11 * u
    lp[:, [0, 2]] = axis[:, [0, 2]] + (lp[:, [0, 2]] - axis[:, [0, 2]]) * s[:, :1]
    legs["p"] = lp
    legs["n"] = wnormals(lp, legs["tri"])
    legs["reg"][:] = SKIN
    legs = worn(legs, G_SHORTS)
    sleeves = worn(_shirt_sleeves(m, 0.004, 0.006, TOP), G_SLEEVES)
    collar = worn(_collar(m), G_COLLAR)
    hips = m.h[B["hips"], 1]
    m.tunic_top = hips + TUNIC_TOP
    LENGTHS["tunic"] = _lengths(m, m.tunic_top, TUNIC_HEM, TUNIC_HEMS)
    tunic = _skirt(m, join([P["skin"], P["top"], bottom]), m.tunic_top, TUNIC_HEM, 0.02, TOP, rings_n=10, kind=K_TUNIC,
                   ease0=-0.002, ease1=0.014, sway=0.7, hang=True)
    return [trousers, shorts, legs, sleeves, collar, tunic] + _jacket(m)


def outfit(m: Model, kind: str) -> list[dict]:
    """the body and what is worn on it: `beach` her own crop top and hot pants (bare feet on a sandal's sole), `tee`
    his own tee and trousers (and what he may wear over or instead of them: _man_garments), `casual` a top and trousers
    over her body, `dress` a dress (or a blouse and skirt)"""
    P = m.parts
    if kind == "beach":
        foot = {k: v.copy() for k, v in P["shoes"].items()}
        foot["reg"][:] = SKIN
        return [P["skin"], P["nails"], P["top"], P["bottom"], foot, P["sole"]]
    if kind == "tee":
        return [P["skin"], P["nails"], P["top"], P["shoes"], P["sole"]] + _man_garments(m)
    # (the model has no skin under her crop top and hot pants: what is laid over her body is laid over those too)
    under = []
    for k in ("top", "bottom"):
        u = {kk: v.copy() for kk, v in P[k].items()}
        u["reg"][:] = SKIN
        under.append(u)
    skin = join([P["skin"]] + under)
    # (a garment is laid over its part of the body, and the body under it is not drawn but for a band under its edges:
    # cut at the edge itself, the inside showed between them from some angles)
    def lay(skin: dict, f: np.ndarray) -> tuple[dict, dict]:
        g, _ = split(skin, f)
        _, rest = split(skin, f - 0.012)
        return g, rest
    if kind == "casual":
        tee, skin = lay(skin, _cover_tee(m, skin, sleeve=0.10, hem=m.h[B["hips"], 1] - 0.045, neck_drop=0.03))
        legs, skin = lay(skin, _cover_trousers(m, skin, top=m.h[B["hips"], 1] + 0.06, ankle=0.135))
        return [skin, P["nails"], shell(tee, 0.007, TOP), shell(legs, 0.005, BOTTOM), P["shoes"], P["sole"]]
    if kind == "dress":
        waist = m.h[B["spine"], 1] + 0.01
        bodice, skin = lay(skin, _cover_tee(m, skin, sleeve=0.0, hem=waist - 0.02, neck_drop=0.05))
        # (the skirt is made to the ankle, in the bottom's colour: a dress is one colour, a blouse and skirt two; the
        # simulation draws it up to the knee or below it, people.json `lengths`)
        hem = m.h[B["shinL"], 1] + 0.03
        m.skirt_top = waist
        LENGTHS["skirt"] = _lengths(m, waist, SKIRT_HEM, SKIRT_HEMS)
        skirt = _skirt(m, join([P["skin"]] + under), waist, SKIRT_HEM, 0.05, BOTTOM, rings_n=10)
        # (the body inside the skirt is not drawn as far down as the shortest skirt's hem: a thigh at the end of a stride
        # came through its side)
        arm = weight_of(skin, "upperArmL", "upperArmR", "forearmL", "forearmR", "handL", "handR")
        _, skin = split(skin, np.minimum(np.minimum(skin["p"][:, 1] - (hem + 0.06), waist - skin["p"][:, 1]), 0.5 - arm))
        # her legs below that: whole from a little inside each length's hem down (none under a skirt to the ankle)
        leg = weight_of(skin, "thighL", "thighR", "shinL", "shinR", "footL", "footR")
        legs, skin = split(skin, np.minimum(hem + 0.06 - skin["p"][:, 1], leg - 0.5))
        knee = m.h[B["shinL"], 1]
        tops = [hem + 0.06] + [knee + d + 0.05 for _, d in SKIRT_HEMS[1:]]
        legs = [_kind(split(legs, top - legs["p"][:, 1])[0], K_LEGS + k, centres=False) for k, top in enumerate(tops)]
        # short sleeves, for a blouse or a kaba: over the top of her arms, a little looser than the bodice
        arm = weight_of(skin, "upperArmL", "upperArmR", "forearmL", "forearmR", "handL", "handR")
        shoulder = m.h[B["upperArmL"], 1]
        sl, _ = split(skin, np.minimum(skin["p"][:, 1] - (shoulder - 0.13), arm - 0.35))
        sleeves = worn(_out(sl, 0.0075, TOP), G_SLEEVES)
        return [skin, *legs, P["nails"], shell(bodice, 0.006, TOP), skirt, sleeves, P["shoes"], P["sole"]]
    raise ValueError(kind)


# ---- the bald head, which every hairstyle is laid over (lowhair.py)
def _edge_dist(q: dict) -> np.ndarray:
    """how far (m, along the mesh) each vertex is from the part's open edge (its hairline); vertices in the same place
    are one (the model's halves meet in a seam that is not an edge)"""
    _, weld = np.unique(np.round(q["p"] / 1e-5).astype(np.int64), axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    tri = weld[q["tri"]]
    e = np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), axis=1)
    uniq, count = np.unique(e, axis=0, return_counts=True)
    edge_v = np.unique(uniq[count == 1])
    import scipy.sparse as sp
    from scipy.sparse.csgraph import dijkstra
    n = int(weld.max()) + 1
    pw = np.zeros((n, 3))
    pw[weld] = q["p"]
    ln = np.linalg.norm(pw[uniq[:, 0]] - pw[uniq[:, 1]], axis=1)
    g = sp.coo_matrix((ln, (uniq[:, 0], uniq[:, 1])), shape=(n, n)).tocsr()
    if not len(edge_v):
        return np.full(len(q["p"]), 1.0)
    return dijkstra(g, directed=False, indices=edge_v).min(0)[weld]


def scalp(m: Model) -> dict:
    """the bald head (Kobina, 18 Oct 2026: "remove the default hairs that come with the models, making them bald by
    default"): the model's cap of hair, which is the top of its head, drawn in by 12 mm as skin (under the closest
    crop's 11), its edge staying against the face; every hairstyle is a layer over it"""
    return head_skin(m)[0]


#: (a scalp's vertices' ramp until person() has welded it to the face)
SCALP_MARK = 2.0



def shaven(m: Model) -> dict:
    """his face where the model has his beard (it has no chin under it): the beard drawn in by 6 mm as skin, always
    worn (a beard is a layer over it), with the body's skin, so the close level subdivides it with the face round it"""
    return head_skin(m)[1]


#: his chin of skin (Kobina, 18 Oct 2026: "the male chin is still pointy"): how far its pad comes forward under the
#: lower lip (m), how much wider its bottom is (it widens less upwards and outwards), how far the sides of its bottom
#: come down (m)
CHIN = {"pad": 0.004, "widen": 1.55, "bottom": 0.003}


def _chin(m: Model, q: dict) -> None:
    """his face drawn in from the beard has the beard's chin: narrow, closing to a point at the bottom, sloping back from
    the lip. A chin of skin: wider, most at its bottom (a U from the front, not a V), its pad forward under the lower lip,
    the sides of its bottom a little down. Nothing moves at the face's own edges (the lips' hole, where it meets the face)"""
    lips = m.parts["lips"]["p"]
    yLb = float(lips[:, 1].min())
    p = q["p"]
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    ax = np.abs(x)
    e = np.clip(_edge_dist(q) / 0.012, 0.0, 1.0)
    edge = e * e * (3 - 2 * e)
    front = z > float(np.percentile(z, 30))
    yMe = float(y[(ax < 0.003) & front].min())
    sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
    # (wider: the most at the bottom, nothing by the lower lip; across the chin, not out at the jaw)
    wy = 1.0 - sm(yMe + 0.006, yLb - 0.004, y)
    wx = 1.0 - sm(0.022, 0.048, ax)
    p[:, 0] = x * (1.0 + (CHIN["widen"] - 1.0) * wy * wx * edge)
    p[:, 2] = z + CHIN["pad"] * np.exp(-((y - (yLb - 0.019)) / 0.012) ** 2) * wx * edge
    u = np.clip(ax / 0.03, 0.0, 1.0)
    p[:, 1] = y - CHIN["bottom"] * np.exp(-((y - (yMe + 0.005)) / 0.008) ** 2) * np.sin(np.pi * u) ** 2 * edge
    q["n"] = wnormals(p, q["tri"])


def head_skin(m: Model) -> tuple[dict, dict | None]:
    """the bald head's scalp and (his) the face under his beard, and the face round them, as one smooth surface (Kobina,
    18 Oct 2026: "don't forget to remove the cheek, jawline, chin area seams"): the cap drawn in 12 mm and the beard
    6 mm, then a band 2.5 cm either side of where they meet the face smoothed (Taubin's), the face's own vertices in it
    too: the beard and the cap rose steeply from the face at their edges, and drawn in they kept that rise as a ridge
    round the cheek and the jaw. The face's vertices are moved in m.parts["skin"] (once); a copy each of the scalp and
    the shaven face, their ramp marking them (and the face's moved vertices) until person() welds the normals."""
    if getattr(m, "_head", None) is None:
        skin = m.parts["skin"]
        scalp_q = lifted(m.parts["cap"], -0.012, 0.03, SKIN, smooth=6)
        shaven_q = None if m.female else lifted(m.parts["beard"], -0.006, reg=SKIN, smooth=6)
        if shaven_q is not None:
            _chin(m, shaven_q)
        pieces = [skin, scalp_q] + ([shaven_q] if shaven_q is not None else [])
        P = np.concatenate([q["p"] for q in pieces])
        off = np.cumsum([0] + [len(q["p"]) for q in pieces])
        tri = np.concatenate([q["tri"] + off[k] for k, q in enumerate(pieces)])
        w = _weld(P)
        n = w.max() + 1
        t = w[tri]
        edges, count = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1), axis=0, return_counts=True)
        face = np.zeros(n, bool)
        face[w[:off[1]]] = True
        drawn = np.zeros(n, bool)
        drawn[w[off[1]:]] = True
        seam = face & drawn
        import scipy.sparse as sp
        from scipy.sparse.csgraph import dijkstra
        Pw = np.zeros((n, 3))
        Pw[w] = P
        ln = np.linalg.norm(Pw[edges[:, 0]] - Pw[edges[:, 1]], axis=1)
        g = sp.coo_matrix((ln, (edges[:, 0], edges[:, 1])), shape=(n, n)).tocsr()
        dist = dijkstra(g, directed=False, indices=np.nonzero(seam)[0], limit=0.05).min(0)
        fixed = np.ones(n, bool)
        fixed[dist < 0.025] = False
        fixed[np.unique(edges[count == 1].ravel())] = True          # (the holes for the eyes and the lips stay)
        deg = np.zeros(n)
        np.add.at(deg, edges[:, 0], 1)
        np.add.at(deg, edges[:, 1], 1)
        for _ in range(10):
            for f in (0.5, -0.53):
                acc = np.zeros((n, 3))
                np.add.at(acc, edges[:, 0], Pw[edges[:, 1]])
                np.add.at(acc, edges[:, 1], Pw[edges[:, 0]])
                Pw = np.where(fixed[:, None], Pw, Pw + f * (acc / np.maximum(deg, 1)[:, None] - Pw))
        P = Pw[w]
        moved = ~fixed[w]
        skin["p"] = P[:off[1]].copy()
        # (the face's moved vertices take their normals from their new shape, welded, when the head is joined: their ramp
        # marks them till then)
        skin["ramp"] = np.where(moved[:off[1]], SCALP_MARK, skin["ramp"])
        # (the cap of hair, which every hairstyle is made from, moves as its scalp did: their edges stay on the face)
        m.parts["cap"]["p"] = m.parts["cap"]["p"] + (P[off[1]:off[2]] - scalp_q["p"])
        out = []
        for k, q in enumerate(pieces[1:], 1):
            q["p"] = P[off[k]:off[k + 1]].copy()
            q["n"] = wnormals(q["p"], q["tri"])
            q["hair"][:] = 0
            q["ramp"][:] = SCALP_MARK
            out.append(q)
        m._head = (out[0], out[1] if len(out) > 1 else None)
    sc, sh = m._head
    cp = lambda q: None if q is None else {k: v.copy() for k, v in q.items()}
    return cp(sc), cp(sh)


# ---- faces: one kit a sex, reshaped per person by the shader (src/npc/faces.ts: each of the simulation's sixteen faces
# is a set of numbers, edited in the editor's face library). A face part carries its kind in the high byte of `hair`
# and its offset from its own centre in `off`
K_EYE, K_BROW, K_LIPS, K_LASHES, K_MAKEUP, K_BEARD, K_GOATEE, K_SHORT, K_SHAVEN = range(1, 10)
#: and a skirt's rings: the clothing library's skirt length draws them down from the waist (`off`: the drop from it)
K_SKIRT = 11
#: the kinds every level has (his beards and the skin under none: the face mask has a hole there)
K_ALWAYS = (K_BEARD, K_GOATEE, K_SHORT, K_SHAVEN)


def _kind(q: dict, kind: int, centres=None) -> dict:
    """a face part of `kind`: each side's piece (or the whole, `centres` False) measured from its own centre, or from
    the given centre of its side (lashes and liner from their eye's)"""
    out = {k: v.copy() for k, v in q.items()}
    out["hair"][:] = kind << 8
    if centres is not False:
        for left in (True, False):
            side = (q["p"][:, 0] >= 0) == left
            if side.any():
                c = centres[left] if centres else q["p"][side].mean(0)
                out["off"][side] = q["p"][side] - c
    return out


def faces(m: Model) -> list[dict]:
    P = m.parts
    eyes, pupils = P["eyes_eyes"], P.get("eyes_pupils", P.get("eyes_pupil"))
    eye_c = {left: eyes["p"][(eyes["p"][:, 0] >= 0) == left].mean(0) for left in (True, False)}
    lips = _kind(P["lips"], K_LIPS, centres=False)
    lips["off"] = P["lips"]["p"] - P["lips"]["p"].mean(0)
    # (the brows and the lashes are made on each level's skin: lowhair.face_hair; the model's own, solid shapes, are not
    # worn)
    out = [_kind(eyes, K_EYE, eye_c), _kind(pupils, K_EYE, eye_c), lips, _kind(P["makeup"], K_MAKEUP, eye_c)]
    if not m.female:
        # (the model's face has no chin under his beard: his face there is the beard drawn in, as skin; and each beard
        # is a layer over that face, its own edge coming down to the skin, with the hair's layers on it: hairShell.ts)
        face = shaven(m)
        face["ramp"][:] = 0.0
        ft = face["p"][face["tri"]]
        goatee = sub(face, (np.abs(ft[:, :, 0]).max(1) < 0.03) & (ft[:, :, 1].min(1) < float(P["lips"]["p"][:, 1].max())))
        for q, kind in ((lifted(face, 0.0025, 0.02, HAIR), K_BEARD), (lifted(goatee, 0.0025, 0.012, HAIR), K_GOATEE),
                        (lifted(face, 0.0008, 0.015, HAIR), K_SHORT)):
            out.append(_kind(q, kind, centres=False))
    return out


# ---- the close level: one step of Loop subdivision (Kobina, 18 Oct 2026: "when the camera gets up close with one, the
# triangle count increases and they look better")
def loop(q: dict) -> dict:
    """A part with each triangle in four and its surface smoothed (Loop's rules inside; an open edge stays where it is,
    so the piece beside it, which meets it there, still does: a beard and the cheek, a hem and the skin). Vertices in
    the same place are one first (the model's normals split them). Weights and ramps at the new points are their edge's
    ends' mean; normals smooth."""
    key = np.round(q["p"] / 1e-5).astype(np.int64)
    _, first, weld = np.unique(key, axis=0, return_index=True, return_inverse=True)
    weld = weld.reshape(-1)
    P, W, Rm, FW = q["p"][first], q["w"][first], q["ramp"][first], _vk(q, "fw")[first]
    tri = weld[q["tri"]]
    tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    n, T = len(P), len(tri)
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    opp = np.concatenate([tri[:, 2], tri[:, 0], tri[:, 1]])
    uniq, inv, cnt = np.unique(np.sort(e, axis=1), axis=0, return_inverse=True, return_counts=True)
    inv = inv.reshape(-1)
    a, b = uniq[:, 0], uniq[:, 1]
    bnd = cnt != 2
    oppsum = np.zeros((len(uniq), 3))
    np.add.at(oppsum, inv, P[opp])
    E = np.where(bnd[:, None], 0.5 * (P[a] + P[b]), 0.375 * (P[a] + P[b]) + 0.125 * oppsum)
    nsum, val = np.zeros((n, 3)), np.zeros(n)
    np.add.at(nsum, a, P[b]); np.add.at(nsum, b, P[a]); np.add.at(val, a, 1); np.add.at(val, b, 1)
    bcnt = np.zeros(n)
    np.add.at(bcnt, a[bnd], 1); np.add.at(bcnt, b[bnd], 1)
    beta = np.where(val == 3, 3.0 / 16.0, 3.0 / (8.0 * np.maximum(val, 1)))
    inner = (1 - val * beta)[:, None] * P + beta[:, None] * nsum
    V = np.where((bcnt > 0)[:, None], P, inner)
    newP = np.concatenate([V, E])
    newW = np.concatenate([W, 0.5 * (W[a] + W[b])])
    newR = np.concatenate([Rm, 0.5 * (Rm[a] + Rm[b])])
    m01, m12, m20 = inv[:T] + n, inv[T:2 * T] + n, inv[2 * T:] + n
    t0, t1, t2 = tri[:, 0], tri[:, 1], tri[:, 2]
    newT = np.concatenate([np.stack([t0, m01, m20], 1), np.stack([t1, m12, m01], 1), np.stack([t2, m20, m12], 1), np.stack([m01, m12, m20], 1)])
    out = part(newP, vnormals(newP, newT), newW, newT, int(q["reg"][0]), int(q["opt"][0]), int(q["hair"][0]), fw=np.concatenate([FW, 0.5 * (FW[a] + FW[b])]))
    out["ramp"] = newR
    # (a piece's id, which is the same over all of it: lowhair.PIECES)
    out["uv"][:, 0] = q["uv"][0, 0]
    return out


def _seam_normals(mesh: dict, a: np.ndarray, b: np.ndarray, both: bool = True) -> None:
    """the normals of two pieces (masks over the mesh's vertices) as one surface's, welded where they meet: all of b's,
    and (`both`) a's where it meets b (the rest of a keeps its own)"""
    tri = mesh["tri"][(a | b)[mesh["tri"]].all(1)]
    key = np.round(mesh["p"] / 1e-5).astype(np.int64)
    _, weld = np.unique(key, axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    p = mesh["p"].astype(np.float64)
    fn = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
    acc = np.zeros((weld.max() + 1, 3))
    for k in range(3):
        np.add.at(acc, weld[tri[:, k]], fn)
    n = acc[weld] / np.maximum(np.linalg.norm(acc[weld], axis=1, keepdims=True), 1e-12)
    meets = np.zeros(len(acc), bool)
    meets[weld[b]] = True
    take = b | (a & meets[weld]) if both else b
    mesh["n"][take] = n[take]


def _smooth_values(mesh: dict, k: np.ndarray, v: np.ndarray, rounds: int) -> np.ndarray:
    """a per-vertex value smoothed over the surface of the vertices `k` (vertices in the same place as one)"""
    w = _weld(mesh["p"])
    tri = mesh["tri"][k[mesh["tri"]].all(1)]
    t = w[tri]
    e = np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1), axis=0)
    n = w.max() + 1
    val, cnt = np.zeros(n), np.zeros(n)
    np.add.at(val, w[k], v[k])
    np.add.at(cnt, w[k], 1)
    val /= np.maximum(cnt, 1)
    deg = np.zeros(n)
    np.add.at(deg, e[:, 0], 1)
    np.add.at(deg, e[:, 1], 1)
    for _ in range(rounds):
        acc = np.zeros(n)
        np.add.at(acc, e[:, 0], val[e[:, 1]])
        np.add.at(acc, e[:, 1], val[e[:, 0]])
        val = np.where(deg > 0, val + 0.6 * (acc / np.maximum(deg, 1) - val), val)
    out = v.copy()
    out[k] = val[w[k]]
    return out


def _by_hair(q: dict) -> list[dict]:
    """a part in pieces of one hair value and region each (a style's surface, its bun, its ponytail and the band round
    it: their kinds or regions differ)"""
    out = []
    th = q["hair"][q["tri"]][:, 0] * 64 + q["reg"][q["tri"]][:, 0]
    for h in np.unique(th):
        out.append(sub(q, th == h))
    return out


# ---- the three levels
BLENDER = Path("/Applications/Blender.app/Contents/MacOS/Blender")
CACHE = ROOT / "pipeline" / "cache" / "npc" / "lowpoly"


def decimate(parts: list[tuple[dict, float, bool]]) -> list[dict]:
    """each (part, share of its triangles to keep, symmetric) with fewer triangles (Blender's collapse; cached by
    content), its normals smooth again"""
    import hashlib
    import subprocess
    h = hashlib.sha1()
    for q, r, s in parts:
        for k in ("p", "tri", "w", "ramp"):
            h.update(np.ascontiguousarray(q[k]).tobytes())
        h.update(f"{r:.4f}{int(s)}".encode())
    CACHE.mkdir(parents=True, exist_ok=True)
    res = CACHE / f"{h.hexdigest()[:16]}.npz"
    if not res.exists():
        arg = CACHE / "in.npz"
        data = {"count": len(parts)}
        for i, (q, r, s) in enumerate(parts):
            # (the hair library's ramp rides along as one more group)
            data |= {f"p{i}": q["p"], f"t{i}": q["tri"], f"w{i}": np.concatenate([q["w"], q["ramp"][:, None]], 1), f"r{i}": r, f"s{i}": int(s)}
        np.savez(arg, **data)
        subprocess.run([str(BLENDER), "--background", "--factory-startup", "--python", str(Path(__file__).with_name("decimate_blender.py")),
                        "--", str(arg), str(res)], check=True, capture_output=True)
    d = np.load(res)
    out = []
    for i, (q, r, s) in enumerate(parts):
        p, tri, w = d[f"p{i}"], d[f"t{i}"], d[f"w{i}"]
        ramp = w[:, NB] if w.shape[1] > NB else np.zeros(len(p))
        w = w[:, :NB] / np.maximum(w[:, :NB].sum(1, keepdims=True), 1e-9)
        out.append(part(p, vnormals(p, tri), w, tri, int(q["reg"][0]), int(q["opt"][0]), int(q["hair"][0])))
        out[-1]["ramp"] = np.clip(ramp, 0.0, 1.0)
        out[-1]["uv"][:, 0] = q["uv"][0, 0]
        # (a beard's kind is all a lower level needs of a face part: nothing there is reshaped)
    return out


def _pieces(q: dict) -> list[dict]:
    """a part in pieces of one region, one kind and one connected surface each (so a level of fewer triangles keeps
    where one colour ends, and no small piece is taken down to nothing with a big one)"""
    import scipy.sparse as sp
    from scipy.sparse.csgraph import connected_components
    out = []
    # (and of one kind: a garment worn by some lies on another worn by others, in the same place along their edges)
    rk = q["reg"] * 65536 + q["hair"]
    for r in np.unique(rk):
        k = (rk[q["tri"]] == r).all(1)
        if not k.any():
            continue
        g = sub(q, k)
        _, weld = np.unique(np.round(g["p"] / 1e-5).astype(np.int64), axis=0, return_inverse=True)
        t = weld.reshape(-1)[g["tri"]]
        n = int(t.max()) + 1
        e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]]])
        _, lab = connected_components(sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)
        tl = lab[t[:, 0]]
        for c in np.unique(tl):
            out.append(sub(g, tl == c))
    return out


#: the share of triangles each level keeps: the body and clothes, the hair, his beard. The middle level has no eyes,
#: brows or lips (a face there is a few pixels); the far one no beard
KEEP = {1: {"body": 0.24, "hair": 0.45, "beard": 0.35}, 2: {"body": 0.06, "hair": 0.12, "beard": 0.1}}
#: how much further out a hairstyle's surface or a beard stands at the middle and far levels (m)
INFLATE = {1: 0.003, 2: 0.006}
#: and the fewest triangles a piece is taken down to (below a third of it, a piece is left out: nails, the far level's soles)
FLOOR = {1: 24, 2: 12}


# The street's people from these two (in the simulation's order: the first two are Low's, three Medium's, all four
# High's and Ultra's). `beach`: worn at the beach only
VARIANTS = [
    {"name": "lp_f_beach", "female": True, "outfit": "beach", "closed": "trainer", "walk": "walkF", "beach": True},
    {"name": "lp_m_tee", "female": False, "outfit": "tee", "closed": "trainer", "walk": "walk"},
    {"name": "lp_f_casual", "female": True, "outfit": "casual", "closed": "trainer", "walk": "walkF"},
    {"name": "lp_f_dress", "female": True, "outfit": "dress", "closed": "flat", "walk": "walkF"},
]


def person(m: Model, kind: str, occlude: bool = True) -> list[dict]:
    """a variant at its levels (near, middle, far, close), each one mesh (p, n, w, tri, reg, opt, hair, off, ramp, shade)"""
    from . import ao
    head_skin(m)
    body = join(outfit(m, kind) + [scalp(m)] + ([] if m.female else [shaven(m)]))
    from . import lowhair
    made, HAIR_INFO["f" if m.female else "m"] = lowhair.hairstyles(m)
    styles = [q for _, q, _ in made]
    # (what a style has at each level of its own, as it is: locs and braids made for each, not smoothed or decimated)
    own = lambda lv: [x[lv] for _, _, x in made if lv in x]
    fs = faces(m)
    # (the middle and far levels keep only his beards and the skin under none of them: the eyes, brows and lips are a
    # few pixels there, and the face mask has a hole where the beard is)
    beards = [q for q in fs if (q["hair"][0] >> 8) in K_ALWAYS]
    style_pieces = [x for q in styles for x in _by_hair(q)]
    levels = []
    skin_of = lambda parts: join([sub(q, ((q["reg"] == SKIN) & (q["hair"] == 0))[q["tri"]].all(1)) for q in parts])
    for lv in range(4):
        if lv == 0:
            parts = [body] + styles + own(0) + fs + lowhair.face_hair(m, skin_of([body]))
        elif lv == 3:
            # close: the body, the hair and his beards smoothed; the eyes, brows and lips as they are (they are thin
            # layers over the face, and smoothing would shrink them)
            body3 = [loop(q) for q in _pieces(body)]
            parts = body3 + [loop(q) for q in style_pieces] + own(3)
            parts += [loop(q) for q in beards] + [q for q in fs if (q["hair"][0] >> 8) not in K_ALWAYS] + lowhair.face_hair(m, skin_of(body3))
        else:
            keep, floor = KEEP[lv], FLOOR[lv]
            share = lambda q, r: min(1.0, max(r, floor / max(len(q["tri"]), 1)))
            pieces = [q for q in _pieces(body) if len(q["tri"]) >= floor / 3 and not (lv == 2 and q["reg"][0] in (PALM, SOLE))]
            job = [(q, share(q, keep["body"]), False) for q in pieces]
            job += [(q, share(q, keep["hair"]), False) for q in style_pieces]
            job += [(b, share(b, keep["beard"]), False) for b in beards if len(b["tri"])]
            parts = decimate(job)
            # (what decimation leaves of a very small piece is dropped)
            parts = [q for q in parts if len(q["tri"])]
            # (a style's surface and a beard lie a few millimetres over the scalp and the face: taken down to fewer
            # triangles each its own way, the skin came through them; further out, they stand a little further off it,
            # as much as they are moved from their edge)
            for q in parts:
                kd = q["hair"] >> 8
                if q["reg"][0] == HAIR and (((q["hair"][0] & 255) > 0 and kd[0] in (0, 14, 15, 16)) or K_BEARD <= kd[0] <= K_SHORT):
                    q["p"] = q["p"] + q["n"] * (INFLATE[lv] * np.clip(q["ramp"] / 0.7, 0.0, 1.0))[:, None]
                    # (and is hair to its edge: the shader colours it by its ramp, and taken down to a few triangles
                    # nearly all its vertices were on its edge, where it is the skin's colour: a far head was bald)
                    q["ramp"] = np.maximum(q["ramp"], 0.75)
            parts += own(lv)
        mesh = join(parts)
        # The head as one surface: the face, the scalp and (his) the beard drawn in as skin, their normals welded where
        # they meet, so the bald head has no seam at the hairline, the temples or the cheeks; and each hairstyle's and
        # beard's layer has the face's normals along its edge, where it comes down to the skin
        kind = mesh["hair"] >> 8
        skin = (mesh["reg"] == SKIN) & (mesh["hair"] == 0)
        drawn = skin & (mesh["ramp"] > 1.5)
        mesh["ramp"][skin] = 0.0
        # (the face keeps the model's own normals, which hide a crease down its middle; the scalp and the beard drawn in
        # take theirs from their own smoothed shape, and the face's where they meet it)
        _seam_normals(mesh, skin & ~drawn, drawn)
        if not m.female:
            # (and his face where the beard was shaded softly: it has few points and a keel down the chin, and with its
            # normals as they are, a light from one side lit half the chin and left the other dark along a line)
            # (by distance, not by neighbours: the triangles fan in to the middle of his chin, a strip 5 mm wide)
            from scipy.spatial import cKDTree
            low = np.nonzero(drawn & (mesh["p"][:, 1] < m.eye_y - 0.035))[0]
            pl, nl = mesh["p"][low], mesh["n"][low].copy()
            tree = cKDTree(pl)
            out = np.zeros_like(nl)
            for i, near in enumerate(tree.query_ball_point(pl, 0.015)):
                wgt = np.exp(-np.sum((pl[near] - pl[i]) ** 2, 1) / (2 * 0.006 ** 2))
                out[i] = (nl[near] * wgt[:, None]).sum(0)
            mesh["n"][low] = out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
        headskin = skin
        hair = ((mesh["hair"] & 255) > 0) | ((kind >= K_BEARD) & (kind <= K_SHORT))
        for h in np.unique(mesh["hair"][hair]):
            _seam_normals(mesh, headskin, mesh["hair"] == h, both=False)
        # (a hairstyle's vertices: where they are from the head's centre, which the hair library scales; a skirt's, how
        # far below the waist, which the clothing library's length scales)
        hk = (mesh["hair"] & 255) > 0
        mesh["off"][hk] = mesh["p"][hk] - m.head_c
        sk = (mesh["hair"] >> 8) == K_SKIRT
        if sk.any():
            mesh["off"][sk] = 0.0
            mesh["off"][sk, 1] = mesh["p"][sk, 1] - m.skirt_top
        # (a tunic's, how far below its top: the simulation's lengths draw it up)
        tk = (mesh["hair"] >> 8) == K_TUNIC
        if tk.any():
            mesh["off"][tk] = 0.0
            mesh["off"][tk, 1] = mesh["p"][tk, 1] - m.tunic_top
        if occlude:
            # a hairstyle or a face comes and goes: shaded by the body and by itself only
            # (a style's parts, its surface and its locs or braids, shade each other)
            group = np.where(mesh["hair"] & 255, np.log2(np.maximum(mesh["hair"] & 255, 1)).astype(np.int64) + 1, 0)
            group = np.where(((mesh["hair"] & 255) == 0) & (mesh["hair"] >> 8 > 0), (mesh["hair"] >> 8) + 8, group)
            # (his beard drawn in as skin is shaded with the body, as the face it meets is)
            group = np.where((mesh["hair"] >> 8) == K_SHAVEN, 0, group)
            mesh["shade"] = ao.occlusion(mesh, group)
            # (the head's skin's shading smoothed over it, its halves as one: the bake is blotchy at the close level's
            # spacing and not quite the same either side of the face's middle, which showed as a line down the chin)
            head = (mesh["reg"] == SKIN) & (mesh["hair"] == 0) & (mesh["p"][:, 1] > m.h[B["neck"], 1] - 0.05)
            mesh["shade"] = _smooth_values(mesh, head, mesh["shade"], 8 if lv == 3 else 4)
        else:
            mesh["shade"] = np.ones(len(mesh["p"]))
        head = (mesh["reg"] == SKIN) & (mesh["hair"] == 0) & (mesh["p"][:, 1] > m.h[B["neck"], 1] - 0.05)
        # A hairstyle's or a beard's surface comes down onto the skin at its edge, where its colour is the skin's
        # (materials.ts): there it takes the skin's normals and shading too, so where it meets the skin it cannot be told
        # from it (it showed as pale facets at the temples)
        kind = mesh["hair"] >> 8
        hairy = (mesh["reg"] == HAIR) & ((((mesh["hair"] & 255) > 0) & np.isin(kind, (0, 14, 15, 16))) | ((kind >= K_BEARD) & (kind <= K_SHORT)))
        if hairy.any():
            from scipy.spatial import cKDTree
            hi, si = np.nonzero(hairy)[0], np.nonzero(head)[0]
            _, j = cKDTree(mesh["p"][si]).query(mesh["p"][hi])
            e = np.clip(mesh["ramp"][hi] / 0.7, 0.0, 1.0)
            cover = (e * e * (3 - 2 * e))[:, None]
            nb = mesh["n"][si[j]] * (1 - cover) + mesh["n"][hi] * cover
            mesh["n"][hi] = nb / np.maximum(np.linalg.norm(nb, axis=1, keepdims=True), 1e-9)
            mesh["shade"][hi] = mesh["shade"][si[j]] * (1 - cover[:, 0]) + mesh["shade"][hi] * cover[:, 0]
        # how far each hairstyle's surface and beard stands off the bald head under it (m): the shader lays the head's
        # shape (the face library's: src/npc/headMorph.ts) at that place under it, so it goes as the head does
        mesh["lift"] = np.zeros(len(mesh["p"]))
        surf = (mesh["reg"] == HAIR) & ((((mesh["hair"] & 255) > 0) & np.isin(kind, (0, 14, 15, 16))) | ((kind >= K_BEARD) & (kind <= K_SHORT)))
        if surf.any():
            from scipy.spatial import cKDTree
            k = head[mesh["tri"]].all(1)
            pts = ao._sow_tris(mesh["p"], mesh["tri"][k], 0.0015)
            mesh["lift"][surf] = cKDTree(pts).query(mesh["p"][surf])[0]
        levels.append(mesh)
    return levels


#: what the shader needs to know of each sex's hairstyles (lowhair.hairstyles: the men's hairline, the poles the women's
#: patterns are laid out from), filled as the variants are made: people.json `hair`
HAIR_INFO: dict[str, dict] = {}


def variants(levels=(0, 1, 2, 3), occlude: bool = True):
    """(spec, [mesh per level], skeleton) for each of VARIANTS; a mesh as build.variants gives one (`child` none)"""
    models = {f: Model(f) for f in (False, True)}
    for v in VARIANTS:
        m = models[v["female"]]
        meshes = person(m, v["outfit"], occlude)
        out = []
        for k, q in enumerate(meshes):
            if k not in levels:
                out.append(None)
                continue
            # (a face part's offset from its centre rides where a built person keeps its move to a child's shape: these
            # are never children)
            out.append({"p": q["p"].astype(np.float32), "n": q["n"], "reg": q["reg"].astype(np.uint8), "w": q["w"], "shade": q["shade"],
                        "opt": q["opt"].astype(np.uint8), "hair": q["hair"].astype(np.uint16), "child": q["off"], "ramp": q["ramp"],
                        "uv": q["uv"], "lift": q["lift"], "tri": q["tri"].astype(np.uint32),
                        # (the fingers' weights at the near and close levels; the middle and far fold them into the hand)
                        **({"fw": _vk(q, "fw")} if k in (0, 3) else {})})
        yield v, out, m.h


def crown(m: dict, female: bool) -> tuple[float, float, float]:
    """where a head load sits: the top of the short style (the model's own hair), in the rest pose"""
    k = (m["hair"] & 255) == (1 << (2 if female else 4))
    p = m["p"][k] if k.any() else m["p"]
    top = float(p[:, 1].max())
    cap = p[p[:, 1] > top - 0.03]
    return float(cap[:, 0].mean()), top, float(cap[:, 2].mean())


# ---- the head's landmarks, for the face library's shapes (Kobina, 18 Oct 2026: face shapes, head width and height, the
# nose, the chin, the philtrum, the cupid's bow, the mouth's corners). The people's vertex shader moves each vertex of a
# Sketchfab head by smooth fields laid out from these (src/npc/headMorph.ts), so the face parts, the hair and the beards
# go with the skin they sit on; the editor's preview runs the same code.
def landmarks(m: Model) -> list[float]:
    """eight vec4s, in the rest pose (metres): (eye height, mouth height, upper lip's top, lower lip's bottom), (mouth's
    half width, lips' front, nose tip's height and front), (subnasale's height and depth, nasion's height, pogonion's
    height), (pogonion's depth, mentolabial sulcus's height, menton's height, the ears' depth), (the jaw's corner: x, y,
    z; the crown's height), (the nose's half width at its wings, the lowest a vertex the fields move can be, an eye's
    centre x and z), (an eye's half width and height, the lower face's outline: its half width at the jaw's height and at
    the chin), (the outline's exponent, 0, 0, 0)"""
    P = m.parts
    head_skin(m)
    surf = [P["skin"]["p"]]
    if not m.female:
        # (his chin is his beard drawn in as skin: the face with no beard)
        surf.append(shaven(m)["p"])
    S = np.concatenate(surf)
    lips, eyes = P["lips"]["p"], P["eyes_eyes"]["p"]
    ey = float(eyes[:, 1].mean())
    yLt, yLb = float(lips[:, 1].max()), float(lips[:, 1].min())
    yM, mw, zLip = 0.5 * (yLt + yLb), float(np.abs(lips[:, 0]).max()), float(lips[:, 2].max())
    # the face's middle line, from the brow down to under the chin
    mid = S[(np.abs(S[:, 0]) < 0.0025) & (S[:, 1] > ey - 0.16) & (S[:, 2] > 0.0)]

    def most(lo: float, hi: float, sign: float) -> np.ndarray:
        q = mid[(mid[:, 1] > lo) & (mid[:, 1] < hi)]
        return q[np.argmax(sign * q[:, 2])]
    tip = most(yLt, ey, 1)
    sn = most(yLt + 0.002, tip[1] - 0.003, -1)
    na = most(tip[1] + 0.01, ey + 0.035, -1)
    pg = most(yLb - 0.06, yLb - 0.008, 1)
    yS = 0.5 * (yLb + pg[1])
    low = mid[mid[:, 2] > pg[2] - 0.035]
    yMe = float(low[:, 1].min())
    wings = S[(S[:, 1] > sn[1] - 0.002) & (S[:, 1] < tip[1]) & (S[:, 2] > sn[2] - 0.006)]
    xa = float(np.abs(wings[:, 0]).max())
    side = S[(S[:, 1] > tip[1] - 0.01) & (S[:, 1] < ey)]
    ears = side[np.abs(side[:, 0]) > np.abs(side[:, 0]).max() - 0.02]
    zE = float(ears[:, 2].mean())
    jaw = S[(S[:, 1] > yM - 0.025) & (S[:, 1] < yM - 0.005) & (S[:, 2] > zE - 0.01) & (S[:, 2] < zLip - 0.04)]
    g = jaw[np.argmax(np.abs(jaw[:, 0]))]
    top = float(P["cap"]["p"][:, 1].max())
    lowest = min(yM - 0.035, yMe - 0.03) - 0.002
    # the eyes: one's centre and half sizes (the face library's eye size moves the skin round them with them)
    right = eyes[eyes[:, 0] >= 0]
    ex, ez = float(right[:, 0].mean()), float(right[:, 2].mean())
    ax, ay = 0.5 * float(np.ptp(right[:, 0])), 0.5 * float(np.ptp(right[:, 1]))
    # the lower face's outline, from the front, from the jaw's height (yJ, the shader's) down to the chin: a half width
    # c + (w - c) (1 - t^n)^(1/n), t 0 at yJ and 1 at the menton, fitted to this head's (the jaw and chin settings bend
    # the curve from this one, so as they come they leave the face as made)
    w, n, c = _outline(m, yM - 0.005, yMe, zE, pg[2])
    out = [ey, yM, yLt, yLb, mw, zLip, tip[1], tip[2], sn[1], sn[2], na[1], pg[1], pg[2], yS, yMe, zE,
           abs(g[0]), g[1], g[2], top, xa, lowest, ex, ez, ax, ay, w, c, n, 0.0, 0.0, 0.0]
    return [round(float(x), 5) for x in out]


def _outline(m: Model, yJ: float, yMe: float, zE: float, zPg: float) -> tuple[float, float, float]:
    """the lower face's half width from the front (a silhouette of the face's front triangles, the cut moving forward
    towards the chin so the neck behind it is not counted) and the curve fitted to it: (width at yJ, n, chin's c)"""
    from . import preview as PV
    parts = [m.parts["skin"]] + ([] if m.female else [shaven(m)])
    P = np.concatenate([q["p"] for q in parts])
    off = np.cumsum([0] + [len(q["p"]) for q in parts])
    T = np.concatenate([q["tri"] + off[k] for k, q in enumerate(parts)])
    cen = P[T].mean(1)
    t_tri = np.clip((yJ - cen[:, 1]) / (yJ - yMe), 0, 1)
    keep = cen[:, 2] > zE + 0.01 + (zPg - 0.035 - zE - 0.01) * t_tri ** 2
    mesh = {"p": P, "n": np.zeros_like(P), "tri": T[keep], "reg": np.zeros(len(P), int), "shade": np.ones(len(P))}
    span, H = 0.2, 800
    hit = PV.raster(mesh, PV.view(0, 0), (0, yJ - 0.04, 0), span, (H, H))["hit"]
    ts = np.linspace(0, 0.98, 50)
    w0 = []
    for t in ts:
        row = int(round(H / 2 - ((yJ - t * (yJ - yMe)) - (yJ - 0.04)) * H / span))
        xs = np.nonzero(hit[row])[0]
        w0.append(max(abs(xs.min() - H / 2), abs(xs.max() - H / 2)) * span / H if len(xs) else np.nan)
    w0 = np.array(w0)
    W = float(w0[0])
    best = (np.inf, 2.0, 0.3 * W)
    for n in np.linspace(1.0, 6.0, 201):
        for c in np.linspace(0.0, W * 0.8, 161):
            e = np.nansum((c + (W - c) * (1 - ts ** n) ** (1 / n) - w0) ** 2)
            if e < best[0]:
                best = (e, n, c)
    return W, float(best[1]), float(best[2])


def heads() -> dict[str, list[float]]:
    """the man's and the woman's landmarks (`landmarks`), as people.json carries them"""
    return {"m": landmarks(Model(False)), "f": landmarks(Model(True))}
