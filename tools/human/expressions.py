"""Phase 6 (ADR-0010): ICT-FaceKit Light's expression shapes (MIT) wrapped once onto hm08's head, the universal
topology at rest. The bake carries them onto each character (wasm/accra-human/src/expr.rs).

    node tools/py.mjs tools/human/expressions.py [--pictures]

1. **Align.** ICT's neutral (cm) onto hm08's base (m) by paired landmarks: ICT's Multi-PIE 68 points (its README) and
   the midline points found the way landmarks.py defines them (nasion, glabella, chin, chin fold, menton). A rotation,
   one scale and a shift (Umeyama), then a thin-plate warp through the same points.
2. **Fit.** ICT's skin (face, head and neck, mouth socket, eye sockets) is drawn onto hm08's skin: closest points
   with the normals agreeing, the landmarks held, the edges kept near their shape; the stiffness eased over the
   rounds. Points are **labelled by side** round the eyes (above or below the line of the eye's corners) and the mouth
   (above or below the plane of its corners and stomion), on both heads: an upper lid never takes a lower lid's
   point, nor an upper lip a lower lip's, so the lids and lips part and close as ICT's do.
3. **Correspond.** Each hm08 head vertex takes the closest point on the fitted ICT skin of its own label, facing its
   way: a triangle and its barycentric weights.
4. **Carry.** A shape's move at an hm08 vertex is ICT's at its matched point, turned and scaled by the alignment
   alone (a turn by each fitted triangle's frame crumpled the lips, where ICT's triangles squash in the fit). Inside,
   the mouth's lining deeper than the lips, and LINING_FIRM or more of the mouth's rings in from the slit, follows its
   jaw's rigid move, and the deep eye sockets stay; the mouth's corner fold rides the corner point. The rest of the
   head (the scalp past ICT's, what lies between) takes a harmonic fill along hm08's own surface, out to the body past
   20 cm from the face, which stays still; within ARAP_M of the stomion the fill is then made as rigid as possible
   (arap(): the lips' inner roll, between the matched lips and the lining, turns with them rather than being
   stretched flat. The lining's edge was a parabola that came within 2 rings of the slit by the corners, and the
   harmonic fill between moved the inner roll's displacements, not its shape: in 'oh' its rings stretched 2.5 to 4
   times into a flat sheet, creased). The lining from LINING_RING to LINING_FIRM is filled and made rigid with the
   roll: held at LINING_RING, the roll by the corners folded over itself as a smile drew them up and back. The edges a
   shape stretches past TEAR times their length are reported.
5. **The parts' helpers:** the lashes' helpers take the lid skin of their side; the lower teeth and the tongue follow
   the lower jaw's rigid move (Kabsch over ICT's lower teeth, per shape); the upper teeth follow the upper's; the
   eyeballs take nothing, since a look turns them whole (`looks` in the manifest: ICT's eyeballs do not turn in its
   look shapes, so the angles are authored; the lids' measured turn is their cross-check).
6. **What ICT lacks:** tongueOut (no source has it) is authored here, the tongue's tip pushed out along its length;
   two internal shapes for idle life: "breathe" (the chest and shoulders) and "nostrilFlare" (MakeHuman's
   nose-dilatation units, CC0, on hm08 itself); and "lipSeal", always on: hm08's lips rest apart where ICT's, whose
   moves these are, rest shut, so the lower lip is lifted, as rigid as possible, till the slit is shut as seen at rest
   and at the Neutral preset (the manifest's `lips` lets the carry scale it to each face, column by column).

Writes into public/data/v1/npc/human/: expressions.htgt (one target per shape over the body's vertices then the
face's helper slots, the order of face.json's slots) and expressions.json; the report and pictures in
docs/adam/phase-6/.
"""
from __future__ import annotations

import hashlib
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402
from scipy import sparse  # noqa: E402
from scipy.sparse import linalg as splinalg  # noqa: E402
from scipy.sparse.csgraph import connected_components  # noqa: E402
from scipy.spatial import cKDTree  # noqa: E402

from carry_gnm import ThinPlate, bary, umeyama  # noqa: E402
from compare_heads import Surface, quads_to_tris, vertex_normals  # noqa: E402
from hbas import read_base  # noqa: E402
from htgt import Target, write_bundle  # noqa: E402
from makehuman import read_target_file  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "public/data/v1/npc/human"
ICT = ROOT / ".cache/sources/ict-facekit-light/download/FaceXModel"
HELPERS = ROOT / ".cache/human/helpers.npz"
LANDMARKS = ROOT / ".cache/human/landmarks.json"
UNITS = ROOT / ".cache/sources/makehuman-repo/repo/makehuman/data/targets/expression/units"
WRAP = ROOT / ".cache/human/ict-wrap.npz"
DOCS = ROOT / "docs/adam/phase-6"
SOURCE_ID = "ict-facekit-light"
CM = 0.01

# ICT's vertex ranges (its README), end exclusive
ICT_SKIN = (0, 14062)  # face, head and neck, mouth socket, eye sockets
ICT_FACE = (0, 9409)
ICT_MOUTH_SOCKET = (11248, 13294)
ICT_TEETH_UP = (17039, 19247)
ICT_TEETH_LOW = (19247, 21451)
ICT_EYE = {"l": (21451, 23021), "r": (23021, 24591)}  # sides decided by x below, not by the README's names

# ICT's Multi-PIE 68 points (README), 0-indexed vertices
MP68 = [1225, 1888, 1052, 367, 1719, 1722, 2199, 1447, 966, 3661, 4390, 3927, 3924, 2608, 3272, 4088, 3443, 268, 493,
        1914, 2044, 1401, 3615, 4240, 4114, 2734, 2509, 978, 4527, 4942, 4857, 1140, 2075, 1147, 4269, 3360, 1507, 1542,
        1537, 1528, 1518, 1511, 3742, 3751, 3756, 3721, 3725, 3732, 5708, 5695, 2081, 0, 4275, 6200, 6213, 6346, 6461,
        5518, 5957, 5841, 5702, 5711, 5533, 6216, 6207, 6470, 5517, 5966]
# our landmark -> the Multi-PIE points it is (their mean). The person's right is the picture's left: 17-21, 36-41, 48
PAIRS = {
    "brow-outer-r": [17], "brow-mid-r": [19], "brow-inner-r": [21], "brow-inner-l": [22], "brow-mid-l": [24],
    "brow-outer-l": [26],
    "eye-outer-r": [36], "eye-inner-r": [39], "lid-upper-r": [37, 38], "lid-lower-r": [40, 41],
    "eye-inner-l": [42], "eye-outer-l": [45], "lid-upper-l": [43, 44], "lid-lower-l": [46, 47],
    "nose-tip": [30], "nose-wing-r": [31], "subnasale": [33], "nose-wing-l": [35],
    "mouth-corner-r": [48], "bow-peak-r": [50], "upper-lip": [51], "bow-peak-l": [52], "mouth-corner-l": [54],
    "lower-lip": [57], "stomion": [62, 66],
}
MIDLINE = ["nasion", "glabella", "chin-fold", "chin", "menton"]  # found on ICT's profile, as landmarks.py defines them

FIT_ROUNDS = [(20.0, 0.012), (8.0, 0.010), (4.0, 0.008), (2.0, 0.006), (1.0, 0.005), (0.5, 0.004), (0.3, 0.004), (0.2, 0.003)]
MATCH_M = 0.002  # an hm08 vertex takes ICT's skin this close (after the fit), facing its way
CORNER_M = 0.003  # hm08's mouth corners: within this, filled rather than matched
MOUTH_DEEP_M, SOCKET_DEEP_M = 0.008, 0.006  # the mouth's lining this far behind the stomion follows its jaw; the
# sockets this far behind the eye's corners stay
LINING_RING, LINING_FIRM = 6, 8  # and the lining no nearer the slit than this many of the mouth's rings (slit());
# the jaw holds it from LINING_FIRM in, and the band between joins the fill (a smile's corners rise and draw back 13 mm,
# and an inner roll held at LINING_RING folded over itself by the corners)
SLIT_IN, SLIT_OUT = 6, 5  # the mouth's loops looked at: this many rings into the mouth and out onto the lips
ARAP_M, ARAP_ITERS = 0.045, 12  # the fill this near the stomion made as rigid as possible (arap()), so many rounds
SEAL_MARGIN_M = 0.00025  # the lips' seal: the lower lip lifted this far past the upper's edge, as seen
SEAL_RINGS = (4, 5)  # the seal's lower lip: so many rings out from the slit and in, the next ones held
SEAL_ITERS, SEAL_ROUNDS = 20, 6  # the seal's rigid solve's rounds, and the lifts' corrections
SEAL_VIEWS_DEG = (-20.0, 0.0, 15.0)  # the slit is shut seen from the front and from below and above (pitch)
TEAR = 4.0  # a shape's jump across an edge, over the edge's length, reported as a tear
CONTEXT = {"mouthClose": "jawOpen"}  # a shape judged (untangled, pictured) over another at 1
# the pairs that get a corrective (PROMPT §6: "smile plus jaw open, or brow raise plus eye wide", and the lids' and
# the cheeks' pairs that stack), each side's own
CORRECTIVES = [(f"{a}{s}", f"{b}{s}" if b[-1] != "!" else b[:-1]) for s in ("Left", "Right") for a, b in (
    ("mouthSmile", "jawOpen!"), ("browOuterUp", "eyeWide"), ("eyeBlink", "eyeSquint"), ("eyeBlink", "cheekSquint"),
    ("mouthSmile", "cheekSquint"), ("eyeBlink", "eyeLookDown"), ("eyeBlink", "eyeLookUp"), ("mouthStretch", "jawOpen!"),
    ("eyeBlink", "eyeLookIn"), ("eyeBlink", "eyeLookOut"),
)] + [("browInnerUp", "eyeWideLeft"), ("browInnerUp", "eyeWideRight"), ("mouthPucker", "jawOpen"), ("mouthFunnel", "jawOpen")]
STACK = 0.5  # of the smaller move's share along the larger, taken off where a pair stacks
SHUT_M = 0.0015  # a blink and a look: where the blink moves a vertex this far or more, the look's move is taken off
# visemes (Meta's 15, the usual lip-sync set) as ARKit weights: Adam's own table (the PLAN's Visemes 02 download
# is not needed; ADR-0010)
VISEMES = {
    "sil": {},
    "PP": {"jawOpen": 0.08, "mouthClose": 0.08, "mouthPressLeft": 0.45, "mouthPressRight": 0.45},
    "FF": {"jawOpen": 0.08, "mouthRollLower": 0.55, "mouthUpperUpLeft": 0.2, "mouthUpperUpRight": 0.2},
    "TH": {"jawOpen": 0.15, "tongueOut": 0.3, "mouthStretchLeft": 0.1, "mouthStretchRight": 0.1},
    "DD": {"jawOpen": 0.15, "mouthStretchLeft": 0.15, "mouthStretchRight": 0.15},
    "kk": {"jawOpen": 0.22, "mouthStretchLeft": 0.2, "mouthStretchRight": 0.2},
    "CH": {"jawOpen": 0.12, "mouthFunnel": 0.5, "mouthPucker": 0.2, "mouthShrugUpper": 0.2},
    "SS": {"jawOpen": 0.06, "mouthStretchLeft": 0.35, "mouthStretchRight": 0.35, "mouthSmileLeft": 0.1, "mouthSmileRight": 0.1},
    "nn": {"jawOpen": 0.15, "mouthShrugUpper": 0.1, "mouthStretchLeft": 0.1, "mouthStretchRight": 0.1},
    "RR": {"jawOpen": 0.12, "mouthFunnel": 0.3, "mouthPucker": 0.25},
    "aa": {"jawOpen": 0.55, "mouthLowerDownLeft": 0.2, "mouthLowerDownRight": 0.2},
    "E": {"jawOpen": 0.3, "mouthStretchLeft": 0.35, "mouthStretchRight": 0.35, "mouthUpperUpLeft": 0.1, "mouthUpperUpRight": 0.1},
    "ih": {"jawOpen": 0.2, "mouthSmileLeft": 0.3, "mouthSmileRight": 0.3, "mouthStretchLeft": 0.2, "mouthStretchRight": 0.2},
    "oh": {"jawOpen": 0.35, "mouthFunnel": 0.6, "mouthPucker": 0.2},
    "ou": {"jawOpen": 0.15, "mouthPucker": 0.8, "mouthFunnel": 0.3},
}
# the expression presets (PROMPT §6), as FACS action units (prototypes after Ekman and Friesen's EMFACS; pain after
# Prkachin's PSPI units); R/L marks a one-sided unit, and an ARKit name stands for itself (mouthClose has no unit).
# The ARKit weights come through FACS (below). Neutral is a resting tone, not nothing: hm08's slit's ends sit 0.75 mm
# below its middle, which reads as the corners dropped, so the corners a touch up and the lips a touch pressed. The
# lips are shut by the always-on lipSeal (hm08's rest 1.3 mm apart at the middle, more by the corners), not here: the
# old tone (AU24 0.3 and mouthClose 0.1 to shut them) shut the middle only, and its smile opened the corners to the
# teeth. Smile is the closed-lip one (Happy shows the teeth)
PRESETS = {
    "neutral": {"AU12": 0.18, "AU24": 0.15},
    "smile": {"AU6": 0.25, "AU12": 0.4, "AU17": 0.2, "AU24": 0.6},
    "happy": {"AU6": 0.6, "AU12": 0.9, "AU25": 0.2},
    "sad": {"AU1": 0.7, "AU4": 0.4, "AU15": 0.7, "AU17": 0.3, "AU64": 0.2},
    "angry": {"AU4": 0.9, "AU5": 0.4, "AU7": 0.6, "AU24": 0.6, "AU9": 0.2},
    "fear": {"AU1": 0.8, "AU2": 0.6, "AU4": 0.4, "AU5": 0.8, "AU7": 0.3, "AU20": 0.6, "AU26": 0.35},
    "surprise": {"AU1": 0.9, "AU2": 0.9, "AU5": 0.7, "AU26": 0.6},
    "disgust": {"AU9": 0.8, "AU10": 0.6, "AU15": 0.4, "AU17": 0.4},
    "contempt": {"AU12R": 0.35, "AU14R": 0.6},
    "pain": {"AU4": 0.8, "AU6": 0.7, "AU7": 0.8, "AU9": 0.6, "AU10": 0.5, "AU43": 0.4},
    "effort": {"AU4": 0.7, "AU6": 0.3, "AU7": 0.6, "AU17": 0.5, "AU24": 0.8},
    "sleepy": {"AU43": 0.55, "AU64": 0.25, "AU26": 0.1},
}
# age-scaled limits (PROMPT §6, children): every weight but the exempt is capped at the cap for the age (linear between)
LIMITS = {"exempt": ["eyeBlinkLeft", "eyeBlinkRight", "eyeLookDownLeft", "eyeLookDownRight", "eyeLookInLeft",
                     "eyeLookInRight", "eyeLookOutLeft", "eyeLookOutRight", "eyeLookUpLeft", "eyeLookUpRight"],
          "byAge": [[0, 0.7], [1, 0.75], [6, 0.85], [12, 1.0]]}


def presets_json() -> dict:
    """each preset: its units, and the ARKit weights they make (a shape takes the most any unit asks of it)"""
    out = {}
    for name, units in PRESETS.items():
        w: dict[str, float] = {}
        for au, v in units.items():
            if au in ARKIT:
                w[au] = max(w.get(au, 0.0), v)
                continue
            if au.rstrip("LR") not in FACS:
                raise SystemExit(f"expressions.py: preset {name}: {au} is no unit nor ARKit shape")
            side = au[-1] if au[-1] in "LR" else None
            for shape in FACS[au.rstrip("LR")]:
                if side and not shape.endswith("Left" if side == "L" else "Right"):
                    continue
                w[shape] = max(w.get(shape, 0.0), v)
        out[name] = {"facs": units, "arkit": dict(sorted(w.items()))}
    return out
UNTANGLE_ROUNDS, FOLD_COS = 8, 0.0  # a fold: a triangle turned over, facing against its neighbours (cos below this)
EYE_ZONE_M, MOUTH_ZONE_M = 0.016, 0.030  # the labelled bands round the eyes' fissures and the mouth
DROP_M = 2e-5  # a move under 0.02 mm is left out of a shape

# the ARKit 52, in Apple's order, and ICT's name for each (ICT splits two of Apple's into sides)
ARKIT = [
    "browDownLeft", "browDownRight", "browInnerUp", "browOuterUpLeft", "browOuterUpRight", "cheekPuff", "cheekSquintLeft",
    "cheekSquintRight", "eyeBlinkLeft", "eyeBlinkRight", "eyeLookDownLeft", "eyeLookDownRight", "eyeLookInLeft",
    "eyeLookInRight", "eyeLookOutLeft", "eyeLookOutRight", "eyeLookUpLeft", "eyeLookUpRight", "eyeSquintLeft",
    "eyeSquintRight", "eyeWideLeft", "eyeWideRight", "jawForward", "jawLeft", "jawOpen", "jawRight", "mouthClose",
    "mouthDimpleLeft", "mouthDimpleRight", "mouthFrownLeft", "mouthFrownRight", "mouthFunnel", "mouthLeft",
    "mouthLowerDownLeft", "mouthLowerDownRight", "mouthPressLeft", "mouthPressRight", "mouthPucker", "mouthRight",
    "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper", "mouthSmileLeft", "mouthSmileRight",
    "mouthStretchLeft", "mouthStretchRight", "mouthUpperUpLeft", "mouthUpperUpRight", "noseSneerLeft", "noseSneerRight",
    "tongueOut",
]


def ict_name(arkit: str) -> list[str]:
    """ICT's file(s) for an ARKit name: Left/Right become _L/_R; browInnerUp and cheekPuff are ICT's two sides summed"""
    if arkit in ("browInnerUp", "cheekPuff"):
        return [f"{arkit}_L", f"{arkit}_R"]
    if arkit in ("jawLeft", "jawRight", "mouthLeft", "mouthRight"):  # directions, not sides
        return [arkit]
    for side, s in (("Left", "_L"), ("Right", "_R")):
        if arkit.endswith(side):
            return [arkit[: -len(side)] + s]
    return [arkit]


def read_ict(path: Path, faces: bool = False):
    """an ICT .obj: positions (cm), and its polygons' vertex indices if asked"""
    v, f = [], []
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            if line.startswith("v "):
                v.append(line.split()[1:4])
            elif faces and line.startswith("f "):
                f.append([int(t.split("/")[0]) - 1 for t in line.split()[1:]])
    return np.array(v, np.float64), f


def tris_of(polys: list[list[int]]) -> np.ndarray:
    return np.array([[p[0], p[k], p[k + 1]] for p in polys for k in range(1, len(p) - 1)], np.int64)


def kabsch(a: np.ndarray, b: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """the rigid move (R, t) taking points a onto b, least squares: b ≈ a @ R.T + t"""
    ca, cb = a.mean(0), b.mean(0)
    u, _, vt = np.linalg.svd((a - ca).T @ (b - cb))
    d = np.sign(np.linalg.det(vt.T @ u.T))
    R = vt.T @ np.diag([1, 1, d]) @ u.T
    return R, cb - ca @ R.T


def side_labels(P: np.ndarray, lm: dict[str, np.ndarray]) -> np.ndarray:
    """per point: 0 unlabelled, 1/2 above/below the left eye's fissure, 3/4 the right eye's, 5/6 above/below the mouth"""
    lab = np.zeros(len(P), np.int8)
    fwd = np.array([0.0, 0.0, 1.0])
    for s, base in (("l", 1), ("r", 3)):
        i, o = lm[f"eye-inner-{s}"], lm[f"eye-outer-{s}"]
        a = (o - i) / np.linalg.norm(o - i)
        up = np.cross(fwd, a) if s == "l" else np.cross(a, fwd)
        up /= np.linalg.norm(up)
        up = up if up[1] > 0 else -up
        t = np.clip((P - i) @ a, 0, np.linalg.norm(o - i))
        near = np.linalg.norm(P - (i + t[:, None] * a), axis=1) < EYE_ZONE_M
        h = (P - i) @ up
        lab[near & (h >= 0)] = base
        lab[near & (h < 0)] = base + 1
    cl, cr, st = lm["mouth-corner-l"], lm["mouth-corner-r"], lm["stomion"]
    n = np.cross(cl - st, cr - st)
    n /= np.linalg.norm(n)
    n = n if n[1] > 0 else -n
    mid = (cl + cr + st) / 3
    near = np.linalg.norm(P - mid, axis=1) < MOUTH_ZONE_M
    h = (P - st) @ n
    lab[near & (h >= 0)] = 5
    lab[near & (h < 0)] = 6
    return lab


def compatible(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """labels a and b may match: either unlabelled, or the same, or not each other's opposite"""
    opp = np.zeros(7, np.int8)
    opp[[1, 2, 3, 4, 5, 6]] = [2, 1, 4, 3, 6, 5]
    return (a == 0) | (b == 0) | (opp[a] != b)


def labelled_closest(surf: Surface, tri_lab: np.ndarray, p: np.ndarray, lab: np.ndarray, k: int = 48):
    """closest points on a triangle soup, only on triangles whose label suits each point's"""
    from compare_heads import closest_on_tris
    _, j = surf.tree.query(p, k=k)
    q = closest_on_tris(p[:, None, :], surf.a[j], surf.b[j], surf.c[j])
    d = np.linalg.norm(q - p[:, None, :], axis=-1)
    d = np.where(compatible(np.broadcast_to(lab[:, None], j.shape), tri_lab[j]), d, np.inf)
    i = d.argmin(1)
    r = np.arange(len(p))
    return q[r, i], d[r, i], j[r, i]


def tri_label(tris: np.ndarray, lab: np.ndarray) -> np.ndarray:
    """a triangle's label: its vertices' if they agree (unlabelled ones aside), else 0"""
    t = lab[tris]
    m = t.max(1)
    agree = ((t == m[:, None]) | (t == 0)).all(1)
    return np.where(agree, m, 0).astype(np.int8)


def frames(a: np.ndarray, b: np.ndarray, c: np.ndarray) -> np.ndarray:
    """a triangle's frame (edge, edge, unit normal) as columns"""
    e1, e2 = b - a, c - a
    n = np.cross(e1, e2)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-18)
    return np.stack([e1, e2, n], 2)


def rotation_scale(F0: np.ndarray, F1: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """per triangle: the rotation and the isotropic scale of the map F0 -> F1 (polar decomposition)"""
    M = F1 @ np.linalg.inv(F0)
    u, s, vt = np.linalg.svd(M)
    d = np.sign(np.linalg.det(u @ vt))
    u[:, :, 2] *= d[:, None]
    R = u @ vt
    scale = np.sqrt(np.abs(np.linalg.det(M)))  # the in-plane area's ratio, square-rooted (the normal maps to a unit)
    return R, scale


def midline_points(mid: np.ndarray, lm: dict[str, np.ndarray]) -> dict[str, np.ndarray]:
    """nasion, glabella, chin fold, chin and menton on a head's midline profile (points, m, hm08's frame), as
    landmarks.py defines them"""
    eye_y = 0.5 * (lm["eye-inner-l"][1] + lm["eye-inner-r"][1])
    brow_y = 0.5 * (lm["brow-inner-l"][1] + lm["brow-inner-r"][1])
    tip, ll = lm["nose-tip"], lm["lower-lip"]
    out = {}
    front = mid[mid[:, 2] > tip[2] - 0.05]
    band = front[(front[:, 1] > eye_y - 0.005) & (front[:, 1] < brow_y + 0.005)]
    out["nasion"] = band[band[:, 2].argmin()]
    band = front[(front[:, 1] > out["nasion"][1]) & (front[:, 1] < brow_y + 0.025)]
    out["glabella"] = band[band[:, 2].argmax()]
    band = front[(front[:, 1] < ll[1] - 0.012) & (front[:, 1] > ll[1] - 0.045)]
    out["chin"] = band[band[:, 2].argmax()]
    band = front[(front[:, 1] < ll[1] - 0.002) & (front[:, 1] > out["chin"][1])]
    out["chin-fold"] = band[band[:, 2].argmin()]
    band = mid[(mid[:, 2] > out["chin"][2] - 0.025) & (mid[:, 1] < out["chin"][1])]
    out["menton"] = band[band[:, 1].argmin()]
    return out


def tri_normals(P: np.ndarray, tris: np.ndarray) -> np.ndarray:
    n = np.cross(P[tris[:, 1]] - P[tris[:, 0]], P[tris[:, 2]] - P[tris[:, 0]])
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-18)


def triangle_neighbours(tris: np.ndarray) -> list[np.ndarray]:
    """per triangle: the triangles sharing an edge with it"""
    e = np.sort(np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]]), axis=1)
    t = np.tile(np.arange(len(tris)), 3)
    order = np.lexsort((e[:, 1], e[:, 0]))
    e, t = e[order], t[order]
    same = (e[1:] == e[:-1]).all(1)
    nb: list[list[int]] = [[] for _ in range(len(tris))]
    for i in np.flatnonzero(same):
        nb[t[i]].append(int(t[i + 1]))
        nb[t[i + 1]].append(int(t[i]))
    return [np.array(x, np.int64) for x in nb]


def edges_from(tris: np.ndarray) -> np.ndarray:
    e = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]])
    return np.unique(np.sort(e, 1), axis=0)


def fit_ict(Y: np.ndarray, tris: np.ndarray, lab: np.ndarray, lm_idx: np.ndarray, lm_dst: np.ndarray,
            target: Surface, target_lab: np.ndarray, target_n: np.ndarray) -> tuple[np.ndarray, list[dict]]:
    """ICT's skin (Y, aligned) drawn onto hm08's: closest compatible points, the landmarks held, the edges stiff"""
    n = len(Y)
    e = edges_from(tris)
    m = len(e)
    D = sparse.coo_matrix((np.r_[np.ones(m), -np.ones(m)], (np.r_[np.arange(m), np.arange(m)], np.r_[e[:, 0], e[:, 1]])), shape=(m, n)).tocsr()
    rest = D @ Y
    Lm = sparse.coo_matrix((np.ones(len(lm_idx)), (np.arange(len(lm_idx)), lm_idx)), shape=(len(lm_idx), n)).tocsr()
    X = Y.copy()
    log = []
    for stiff, reach in FIT_ROUNDS:
        nrm = vertex_normals(X, tris, n)
        q, d, j = labelled_closest(target, target_lab, X, lab)
        ok = (d < reach) & ((nrm * target_n[j]).sum(1) > 0.5)
        w = ok.astype(float)
        Wd = sparse.diags(w)
        A = Wd + stiff * (D.T @ D) + 100.0 * (Lm.T @ Lm)
        rhs = Wd @ q + stiff * (D.T @ rest) + 100.0 * (Lm.T @ lm_dst)
        solve = splinalg.factorized(A.tocsc())
        X = np.column_stack([solve(rhs[:, k]) for k in range(3)])
        _, d2, _ = labelled_closest(target, target_lab, X, lab)
        log.append({"stiffness": stiff, "reachMm": reach * 1e3, "matched": int(ok.sum()),
                    "medianMm": round(float(np.median(d2[ok]) * 1e3), 3), "p95Mm": round(float(np.percentile(d2[ok], 95) * 1e3), 3)})
    return X, log


def quad_loop(nb: dict, vf: dict, a: int, b: int, most: int = 400) -> list[int] | None:
    """the edge loop through a→b on a quad mesh (straight on through each vertex of four faces), until it closes;
    None if it meets another valence first"""
    out = [a, b]
    while len(out) < most:
        fs = vf[a] & vf[b]
        nxt = [c for c in nb[b] if c != a and not ((vf[b] & vf[c]) & fs)]
        if len(nb[b]) != 4 or len(nxt) != 1:
            return None
        if nxt[0] == out[0]:
            return out
        out.append(nxt[0])
        a, b = b, nxt[0]
    return None


def slit(H: np.ndarray, hq: np.ndarray, st_v: int, rings_in: int, rings_out: int) -> tuple[list[list[int]], np.ndarray]:
    """hm08's lips round their slit: concentric edge loops of one length about the mouth, each from its midline lower
    vertex toward +x, so the k-th vertex of every loop lies on one radial line (a column). The loop through the
    stomion's vertex is the slit's (the lower lip's contact row, round the corners, the upper's); returned are the
    loops from `rings_out` out to `rings_in` in (the slit's at index rings_out), and per body vertex its ring into the
    mouth from the slit's (0 on it, 1 the next in, ...; -1 outside the mouth, the side the face is on)"""
    nb: dict[int, set[int]] = {}
    vf: dict[int, set[int]] = {}
    for fi, f in enumerate(hq):
        f = list(dict.fromkeys(int(x) for x in f))
        for i in range(len(f)):
            a, b = f[i], f[(i + 1) % len(f)]
            nb.setdefault(a, set()).add(b)
            nb.setdefault(b, set()).add(a)
            vf.setdefault(a, set()).add(fi)

    def through(v: int) -> list[int]:
        side = sorted((u for u in nb[v] if H[u, 0] > 1e-5), key=lambda u: abs(H[u, 1] - H[v, 1]))
        lp = quad_loop(nb, vf, v, side[0])
        if lp is None:
            raise SystemExit(f"expressions.py: no edge loop round the mouth through vertex {v}")
        return lp

    zero = through(st_v)
    on = set(zero)
    # into the mouth: the side of the slit's loop the mouth's lining is on (the smaller part, the mouth's pocket)
    seen = np.full(len(H), -1, np.int64)
    parts = []
    for s in (u for u in nb[st_v] if u not in on):
        if seen[s] >= 0:
            continue
        comp, todo = [s], [s]
        seen[s] = len(parts)
        while todo:
            v = todo.pop()
            for u in nb.get(v, ()):
                if u not in on and seen[u] < 0:
                    seen[u] = len(parts)
                    comp.append(u)
                    todo.append(u)
        parts.append(comp)
    if len(parts) != 2:
        raise SystemExit("expressions.py: the slit's loop doesn't part the mouth from the face")
    inside = set(min(parts, key=len))
    ring = np.full(len(H), -1, np.int64)
    ring[zero] = 0
    front = list(zero)
    k = 0
    while front:
        k += 1
        nxt = []
        for v in front:
            for u in nb[v]:
                if u in inside and ring[u] < 0:
                    ring[u] = k
                    nxt.append(u)
        front = nxt
    # the radial line through the stomion's vertex, both ways, and a loop through each vertex on it
    mid_in = [u for u in nb[st_v] if u in inside and abs(H[u, 0]) < 1e-5]
    mid_out = [u for u in nb[st_v] if u not in inside and u not in on and abs(H[u, 0]) < 1e-5]
    line_in, line_out = [st_v, mid_in[0]], [st_v, mid_out[0]]
    for line, n in ((line_in, rings_in), (line_out, rings_out)):
        while len(line) < n + 1:
            fs = vf[line[-2]] & vf[line[-1]]
            nxt = [c for c in nb[line[-1]] if c != line[-2] and not ((vf[line[-1]] & vf[c]) & fs)]
            line.append(nxt[0])
    loops = [through(v) for v in line_out[1:][::-1]] + [zero] + [through(v) for v in line_in[1:]]
    if len({len(x) for x in loops}) != 1:
        raise SystemExit(f"expressions.py: the mouth's loops differ in length: {[len(x) for x in loops]}")
    return loops, ring


def cot_weights(P: np.ndarray, hq: np.ndarray, n: int) -> sparse.csr_matrix:
    """the cotangent weights of the quads' edges (each quad split both ways, half each, so a weight doesn't hang on
    the split; the diagonals take theirs), clamped to [0.01, 10]: symmetric, n × n"""
    t = np.concatenate([hq[:, [0, 1, 2]], hq[:, [0, 2, 3]], hq[:, [0, 1, 3]], hq[:, [1, 2, 3]]])
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    a, b, c = P[t[:, 0]], P[t[:, 1]], P[t[:, 2]]

    def cot(u, v):
        return (u * v).sum(1) / np.maximum(np.linalg.norm(np.cross(u, v), axis=1), 1e-18)

    w = 0.25 * np.r_[cot(b - a, c - a), cot(a - b, c - b), cot(a - c, b - c)]
    i, j = np.r_[t[:, 1], t[:, 2], t[:, 0]], np.r_[t[:, 2], t[:, 0], t[:, 1]]
    W = sparse.coo_matrix((w, (i, j)), shape=(n, n)).tocsr()
    W = (W + W.T).tocsr()
    W.data = np.clip(W.data, 0.01, 10.0)
    return W


def arap(P: np.ndarray, X: np.ndarray, free: np.ndarray, W: sparse.csr_matrix, iters: int) -> np.ndarray:
    """as rigid as possible (Sorkine and Alexa 2007): positions X (shapes, n, 3) with the `free` vertices moved so
    that each one-ring is as near its rest (P) turned whole as it can be, the others held. A move filled by a harmonic
    fill shears a roll that ought to turn (a lip everting); this turns it. Returns the new X"""
    n = len(P)
    is_free = np.zeros(n, bool)
    is_free[free] = True
    act = np.union1d(free, W[free].indices)  # the free and their neighbours: their rotations are used
    Wa = W[act].tocoo()
    ei, ej, we = act[Wa.row], Wa.col, Wa.data
    E = P[ei] - P[ej]
    row = np.searchsorted(act, ei)
    M = sparse.csr_matrix((we, (row, np.arange(len(ei)))), shape=(len(act), len(ei)))
    # the global step's system on the free vertices, and the edges out of them
    L = (sparse.diags(np.asarray(W.sum(1)).ravel()) - W).tocsr()
    solve = splinalg.factorized(L[free][:, free].tocsc())
    Lfx = L[free][:, np.flatnonzero(~is_free)]
    fe = is_free[ei]
    Mf = sparse.csr_matrix((we[fe], (np.searchsorted(free, ei[fe]), np.arange(int(fe.sum())))), shape=(len(free), int(fe.sum())))
    jr = np.searchsorted(act, ej[fe])
    X = X.copy()
    for s in range(len(X)):
        x = X[s]
        held = Lfx @ x[~is_free]
        for _ in range(iters):
            Ed = x[ei] - x[ej]
            S = (M @ (E[:, :, None] * Ed[:, None, :]).reshape(len(ei), 9)).reshape(-1, 3, 3)
            u, _, vt = np.linalg.svd(S)
            d = np.sign(np.linalg.det(vt.transpose(0, 2, 1) @ u.transpose(0, 2, 1)))
            u[:, :, 2] *= d[:, None]
            Rv = vt.transpose(0, 2, 1) @ u.transpose(0, 2, 1)
            Rm = 0.5 * (Rv[row[fe]] + Rv[jr])
            b = Mf @ np.einsum("mij,mj->mi", Rm, E[fe])
            rhs = b - held
            x[free] = np.column_stack([solve(rhs[:, c]) for c in range(3)])
        X[s] = x
    return X


def slit_open(P: np.ndarray, cols: np.ndarray, tris: np.ndarray) -> np.ndarray:
    """per column across the slit (its lower band's vertices) and view (SEAL_VIEWS_DEG): how far open the slit is as
    seen (m; shut < 0): the upper band's lowest point in the picture, where it crosses the plane x of the column's slit
    vertex, less the lower band's highest. A view from `a` above has the picture's up (0, cos a, -sin a) (expr.rs
    lip_open, the same)"""
    a = np.radians(np.array(SEAL_VIEWS_DEG))
    up = np.stack([np.zeros_like(a), np.cos(a), -np.sin(a)], 1)  # (views, 3)
    E = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]])
    out = np.full((len(cols), len(a)), np.nan)
    for j, c in enumerate(cols):
        xc = P[c[0], 0]
        xa, xb = P[E[:, 0], 0] - xc, P[E[:, 1], 0] - xc
        cut = (xa * xb < 0) | (xa == 0)
        if not cut.any():
            continue
        u = np.where(xa[cut] == 0, 0.0, xa[cut] / np.where(xa[cut] == xb[cut], 1.0, xa[cut] - xb[cut]))
        pts = P[E[cut, 0]] + u[:, None] * (P[E[cut, 1]] - P[E[cut, 0]])
        out[j] = (pts @ up.T).min(0) - (P[c] @ up.T).max(0)
    return out


def main() -> None:
    t0 = time.time()
    pictures = "--pictures" in sys.argv
    # --out=<dir>: everything this writes goes there instead of the pack, the docs and the cache (a dry run)
    dry = next((Path(x.split("=", 1)[1]) for x in sys.argv if x.startswith("--out=")), None)
    pack_out, docs_out, wrap_out = (dry, dry / "docs", dry / "ict-wrap.npz") if dry else (PACK, DOCS, WRAP)
    if dry:
        dry.mkdir(parents=True, exist_ok=True)
    man = json.loads((PACK / "human.json").read_text())
    face_json = json.loads((PACK / "face.json").read_text())
    slots = np.array(face_json["slots"]["helpers"], np.int64)
    hz = np.load(HELPERS, allow_pickle=False)
    full = hz["pos"].astype(np.float64)
    n_body = int(hz["n_body"])
    hfaces, hgroup = hz["faces"], hz["group"]
    base = read_base(PACK / "base.bin")
    if np.abs(base["pos"] - full[:n_body]).max() > 1e-5:
        raise SystemExit("expressions.py: helpers.npz and base.bin disagree")
    hq = np.array([f if len(f) == 4 else f + [f[2]] for f in base["faces"]], np.int64)
    htris = quads_to_tris(hq)
    htris = htris[(htris[:, 0] != htris[:, 1]) & (htris[:, 1] != htris[:, 2]) & (htris[:, 0] != htris[:, 2])]
    H = full[:n_body]
    lm_rows = json.loads(LANDMARKS.read_text())["landmarks"]
    hlm = {r["id"]: H[r["vertex"]] for r in lm_rows}

    def helper(name: str) -> np.ndarray:
        v = np.unique(hfaces[hgroup == name])
        return v[v >= 0]

    # ---- ICT
    names_ict = sorted({x for a in ARKIT if a != "tongueOut" for x in ict_name(a)})
    X0, polys = read_ict(ICT / "generic_neutral_mesh.obj", faces=True)
    shapes = {nm: read_ict(ICT / f"{nm}.obj")[0] - X0 for nm in names_ict}
    itris_all = tris_of(polys)
    skin = (itris_all < ICT_SKIN[1]).all(1)
    itris = itris_all[skin]
    ilm = {k: X0[[MP68[i] for i in v]].mean(0) for k, v in PAIRS.items()}

    # ---- align: Umeyama on the paired points (then with ICT's midline points found in hm08's frame), then a thin
    # plate through them all
    keys0 = list(PAIRS)
    R, s, t = umeyama(np.array([ilm[k] * CM for k in keys0]), np.array([hlm[k] for k in keys0]))
    sim = lambda x: s * (x * CM) @ R.T + t  # noqa: E731
    on_mid = np.flatnonzero(np.abs(X0[: ICT_FACE[1], 0]) < 1e-4)
    found = midline_points(sim(X0[on_mid]), {k: sim(v[None])[0] for k, v in ilm.items()})
    inv = lambda y: ((y - t) @ R / s) / CM  # noqa: E731
    for k in MIDLINE:
        ilm[k] = inv(found[k][None])[0]
    keys = keys0 + MIDLINE
    dst = np.array([hlm[k] for k in keys])
    R, s, t = umeyama(np.array([ilm[k] * CM for k in keys]), dst)
    sim_err = np.linalg.norm(sim(np.array([ilm[k] for k in keys])) - dst, axis=1) * 1e3
    tps = ThinPlate(sim(np.array([ilm[k] for k in keys])), dst)
    Y = tps(sim(X0[: ICT_SKIN[1]]))

    # ---- labels on both heads (hm08's landmarks; ICT's as warped, which sit on them)
    hlab = side_labels(H, hlm)
    ylm = {k: tps(sim(ilm[k][None]))[0] for k in keys}
    ilab = side_labels(Y, ylm)
    target = Surface(H, htris)
    target_lab = tri_label(htris, hlab)
    tn = np.cross(target.b - target.a, target.c - target.a)
    tn /= np.maximum(np.linalg.norm(tn, axis=1, keepdims=True), 1e-18)
    # the held points: the landmarks' nearest ICT vertices go to hm08's landmarks
    tree_y = cKDTree(Y)
    lm_idx = tree_y.query(np.array([ylm[k] for k in keys]))[1]
    Xf, fit_log = fit_ict(Y, itris, ilab, lm_idx, dst, target, target_lab, tn)

    # ---- correspond: each hm08 head vertex onto ICT's outer skin as fitted (face, head and neck: not the mouth's
    # lining nor the sockets, whose shapes differ from hm08's), of its label, facing its way, close
    otris = itris[(itris < ICT_MOUTH_SOCKET[0]).all(1)]
    fitted = Surface(Xf, otris)
    ftri_lab = tri_label(otris, ilab)
    centre = dst.mean(0)
    head = np.flatnonzero(np.linalg.norm(H - centre, axis=1) < 0.20)
    hn = vertex_normals(H, htris, n_body)
    q, d, j = labelled_closest(fitted, ftri_lab, H[head], hlab[head])
    fn = np.cross(fitted.b - fitted.a, fitted.c - fitted.a)
    fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-18)
    ok = (d < MATCH_M) & ((hn[head] * fn[j]).sum(1) > 0.5)
    # the mouth's corners are a fold of short edges on hm08 where the lips meet: not matched; each rides its corner
    # point (below), so the corner stays a corner as the lips part
    folds = {}
    for c in ("mouth-corner-l", "mouth-corner-r"):
        near_c = np.linalg.norm(H[head] - hlm[c], axis=1) <= CORNER_M
        ok &= ~near_c
        cq, _, cj = fitted.closest(hlm[c][None])
        folds[c] = (head[near_c], int(cj[0]), bary(cq, fitted.a[cj], fitted.b[cj], fitted.c[cj])[0])
    corr_v, corr_t = head[ok], j[ok]
    corr_w = bary(q[ok], fitted.a[j[ok]], fitted.b[j[ok]], fitted.c[j[ok]])
    match_d = d[ok]

    # (no local turn: the move is ICT's turned and scaled by the alignment alone. The fit's own triangles squash where
    # ICT's lips are denser than hm08's, and turning each move by its triangle's frame crumpled the lips; the bake's
    # per-character carry (expr.rs) is where local frames come in, on hm08's own smooth topology)

    lin = s * CM * R  # an ICT move (cm, a column) into hm08's frame (m), before the fit's local turn
    inv_sim = lambda y: ((y - t) @ R / s) / CM  # noqa: E731  (hm08 m -> ICT cm)

    # ---- the ARKit shapes over the matched skin: ICT's move at each match, turned and scaled by the fit's local frame
    names = list(ARKIT)
    n_all = n_body + len(slots)
    out = np.zeros((len(names), n_all, 3))
    shape_ict = {}
    for k, a in enumerate(names):
        if a == "tongueOut":
            continue
        dI = sum(shapes[nm] for nm in ict_name(a))  # (n_ict, 3) cm
        shape_ict[a] = dI
    # the jaws' rigid moves per shape (Kabsch over ICT's upper and lower teeth)
    jaw = {}
    for part, rng in (("upper", ICT_TEETH_UP), ("lower", ICT_TEETH_LOW)):
        vs = np.arange(*rng)
        for a, dI in shape_ict.items():
            jaw[(part, a)] = kabsch(X0[vs], X0[vs] + dI[vs])

    def rigid(part: str, a: str, P: np.ndarray) -> np.ndarray:
        """the move of hm08 points P under a jaw's rigid move in shape a"""
        Rj, tj = jaw[(part, a)]
        return sim(inv_sim(P) @ Rj.T + tj) - P

    # ---- anchors inside: the mouth's lining deeper than the lips follows the jaw of its half (the upper half the
    # skull's, the lower half the jaw's); the sockets behind the eyeballs stay
    st = hlm["stomion"]
    nm_ = np.cross(hlm["mouth-corner-l"] - st, hlm["mouth-corner-r"] - st)
    nm_ = nm_ / np.linalg.norm(nm_) * (1 if nm_[1] > 0 else -1)
    # deeper than the lips' line at its own x (the line bends back round the mouth: hm08's corners sit 10.7 mm behind
    # the stomion, so a flat plane 8 mm behind the stomion took the corners and the skin beside them for lining, and
    # pinned them to the jaw: a smile's corners rose half ICT's), and facing into the mouth (away from an axis 30 mm
    # behind the stomion), not out of it
    half = 0.5 * abs(hlm["mouth-corner-l"][0] - hlm["mouth-corner-r"][0])
    corner_z = 0.5 * (hlm["mouth-corner-l"][2] + hlm["mouth-corner-r"][2])
    lip_z = st[2] + (corner_z - st[2]) * np.clip(H[:, 0] / half, -1.0, 1.0) ** 2
    away = np.c_[H[:, 0], np.zeros(len(H)), H[:, 2] - (st[2] - 0.03)]
    into = (hn * away).sum(1) < 0.0
    inner = (H[:, 2] < lip_z - MOUTH_DEEP_M) & into & (np.abs(H[:, 0]) < 0.035) & (np.abs(H[:, 1] - st[1]) < 0.035) \
        & (H[:, 2] > st[2] - 0.08)
    # and no nearer the slit than LINING_RING of the mouth's rings: by the corners the lip line's parabola reached
    # two rings in from the slit, and the lips' inner roll, pinned to the jaw there, stretched flat (to 4 times its
    # length) and creased as a funnel pushed the lips out
    st_v = next(int(r["vertex"]) for r in lm_rows if r["id"] == "stomion")
    loops, ring_in = slit(H, hq, st_v, SLIT_IN, SLIT_OUT)
    inner &= ring_in >= LINING_RING
    inner[corr_v] = False
    for fv, _, _ in folds.values():
        inner[fv] = False
    mouth_in = np.flatnonzero(inner)
    lower_in = mouth_in[(H[mouth_in] - st) @ nm_ < 0]
    upper_in = mouth_in[(H[mouth_in] - st) @ nm_ >= 0]
    sockets = []
    for side in ("L", "R"):
        ec = man_joints()[f"eye.{side}____head"]
        corner_z = 0.5 * (hlm[f"eye-inner-{side.lower()}"][2] + hlm[f"eye-outer-{side.lower()}"][2])
        sk = (np.linalg.norm(H - ec, axis=1) < 0.022) & (H[:, 2] < corner_z - SOCKET_DEEP_M)
        sk[corr_v] = False
        sockets.append(np.flatnonzero(sk))
    sockets = np.concatenate(sockets)

    e = edges_from(htris)
    adj = sparse.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n_body, n_body)).tocsr()
    L = sparse.diags(np.asarray(adj.sum(1)).ravel()) - adj
    el = np.linalg.norm(H[e[:, 0]] - H[e[:, 1]], axis=1)
    for k, a in enumerate(names):
        if a not in shape_ict:
            continue
        dI = shape_ict[a]
        out[k, corr_v] = (dI[otris[corr_t]] * corr_w[:, :, None]).sum(1) @ lin.T  # (m, 3) in hm08's frame
        for fv, fj, fw in folds.values():
            out[k, fv] = (dI[otris[fj]] * fw[:, None]).sum(0) @ lin.T
        out[k, lower_in] = rigid("lower", a, H[lower_in])
        out[k, upper_in] = rigid("upper", a, H[upper_in])
    # the rest of the head: harmonic along hm08's surface, the matched and the anchors held, the body past the head
    # still (carry_gnm.py's fill)
    anchor = np.zeros(n_body, bool)
    firm = mouth_in[ring_in[mouth_in] >= LINING_FIRM]  # (the band nearer the slit is filled, then made rigid)
    anchor[firm] = True
    anchor[sockets] = True
    for fv, _, _ in folds.values():
        anchor[fv] = True
    fixed = np.ones(n_body, bool)
    fixed[head] = False
    fixed[corr_v] = True
    fixed[anchor] = True
    free = np.flatnonzero(~fixed)
    solve = splinalg.factorized(L[free][:, free].tocsc())
    rhs = -L[free][:, np.flatnonzero(fixed)] @ out[:, :n_body][:, fixed].transpose(1, 0, 2).reshape(int(fixed.sum()), -1)
    sol = np.column_stack([solve(rhs[:, c]) for c in range(rhs.shape[1])])
    out[:, free] = sol.reshape(len(free), len(names), 3).transpose(1, 0, 2)
    # round the mouth, the fill made as rigid as possible: a harmonic fill interpolates moves, so a roll that ought to
    # turn (the lips' inner roll as a funnel everts them, between the matched outer lip and the lining) is sheared
    # flat instead, the more so toward the corners; ARAP turns each one-ring whole (cotangent weights, the matched,
    # the anchors and the fill further out held)
    wts = cot_weights(H, hq, n_body)
    zone = free[np.linalg.norm(H[free] - st, axis=1) < ARAP_M]
    ks = [k for k, a in enumerate(names) if a in shape_ict]
    out[ks, :n_body] = arap(H, H + out[ks, :n_body], zone, wts, ARAP_ITERS) - H
    # the tears, reported: an edge where the skin shows that some shape stretches or shears past TEAR times its own
    # length (ICT's own skin reaches 5.5 where the lips part, which hm08's edges don't cross). Letting such matches go
    # and filling them did not lower the count (tried over four rounds: 13, 17, 20, 17, 15), so the matches stay
    jump = np.max(np.linalg.norm(out[:, e[:, 0]] - out[:, e[:, 1]], axis=2), axis=0) / np.maximum(el, 5e-4)
    shows = ~(anchor[e[:, 0]] | anchor[e[:, 1]])
    tear = (jump > TEAR) & shows
    worst = np.argsort(-np.where(shows, jump, 0))[:5]
    tears = {"edges": int(tear.sum()), "threshold": TEAR, "worst": [
        {"edge": [int(x) for x in e[i]], "jump": round(float(jump[i]), 2),
         "shape": names[int(np.argmax(np.linalg.norm(out[:, e[i, 0]] - out[:, e[i, 1]], axis=1)))]} for i in worst]}

    # ---- untangle: where a shape folds the skin over (a triangle turned over and facing against its neighbours, at
    # the mouth's corners, where ICT's and hm08's folds differ), the folded triangles' vertices
    # and rings round them are let go and filled harmonically from round them, shape by shape, a ring further each round
    ht = htris[np.isin(htris, head).all(1)]
    tri_nb = triangle_neighbours(ht)
    n_rest = tri_normals(H, ht)
    in_head = np.isin(np.arange(n_body), head)
    nb_r = [i for i, x in enumerate(tri_nb) for _ in (x if len(x) else [i])]
    nb_c = [j for i, x in enumerate(tri_nb) for j in (x if len(x) else [i])]
    nb_sum = sparse.csr_matrix((np.ones(len(nb_r)), (nb_r, nb_c)), shape=(len(ht), len(ht)))  # each triangle's neighbours

    def untangle(field: np.ndarray, ctx) -> tuple[np.ndarray, dict | None]:
        """a body move field with its folds filled out (over `ctx`, a move it is judged over); the log, if it folded"""
        orig = field.copy()
        field = field.copy()
        free_k = np.zeros(n_body, bool)
        before = None

        def folded(f: np.ndarray) -> np.ndarray:
            nd = tri_normals(H + ctx + f, ht)
            nb_n = nb_sum @ nd
            nb_n /= np.maximum(np.linalg.norm(nb_n, axis=1, keepdims=True), 1e-18)
            # folded: turned over (against its rest) and facing against its neighbours as they are now; a lid's margin
            # rolling over the eyeball turns its whole patch together, and stays
            return ((nd * n_rest).sum(1) < 0.0) & ((nd * nb_n).sum(1) < FOLD_COS)

        for rnd in range(UNTANGLE_ROUNDS + 1):
            bad = folded(field)
            if before is None:
                before = int(bad.sum())
            if not bad.any() or rnd == UNTANGLE_ROUNDS:
                break
            # the folded triangles' vertices and rnd + 1 rings round them (a fold the fill keeps reaches further out)
            grow = np.zeros(n_body, bool)
            grow[np.unique(ht[bad])] = True
            for _ in range(rnd + 1):
                grow |= np.asarray(adj[np.flatnonzero(grow)].sum(0)).ravel() > 0
            free_k |= grow & in_head
            fr = np.flatnonzero(free_k)
            fx = np.flatnonzero(~free_k & (np.asarray(adj[fr].sum(0)).ravel() > 0))  # the free set's boundary
            Lf = L[fr][:, fr].tocsc()
            rhs_k = -L[fr][:, fx] @ field[fx]
            harm = np.column_stack([splinalg.spsolve(Lf, rhs_k[:, c]) for c in range(3)])
            # as little of the fill as unfolds it: the harmonic fill flattens a shape's peak there (a fill never
            # passes its rim: a smile's corner, the farthest-moving point, fell to half ICT's), so each freed patch's
            # move is the fill plus as much of the shape's own as stays unfolded (a, bisected, patch by patch); none
            # if even the fill folds, and the next round frees further
            field[fr] = harm
            n_c, comp = connected_components(adj[fr][:, fr], directed=False)
            for ci in range(n_c):
                vs = fr[comp == ci]
                hv = harm[comp == ci]
                near = np.isin(ht, vs).any(1)
                lo, hi = 0.0, 1.0
                for _ in range(7):
                    a = 0.5 * (lo + hi)
                    field[vs] = hv + a * (orig[vs] - hv)
                    if folded(field)[near].any():
                        hi = a
                    else:
                        lo = a
                field[vs] = hv + lo * (orig[vs] - hv)
        return field, ({"before": before, "after": int(bad.sum()), "freed": int(free_k.sum())} if before else None)

    folds_log = {}
    for k, a in enumerate(names):
        if not np.abs(out[k, :n_body]).any():
            continue
        # a shape that only means anything over another is judged there: mouthClose closes the lips over jawOpen
        ctx = out[names.index(CONTEXT[a]), :n_body] if a in CONTEXT else 0.0
        out[k, :n_body], log = untangle(out[k, :n_body], ctx)
        if log:
            folds_log[a] = log
    # the corners' reach: a mouth shape's move at hm08's corner against ICT's at its own (Multi-PIE 54 and 48, the
    # points the alignment pairs), turned and scaled into hm08's frame; the corner leads a smile, so a corner that
    # moves less than ICT's reads as a sag
    lm_v = {r["id"]: int(r["vertex"]) for r in lm_rows}
    reach = {}
    for k, a in enumerate(names):
        if a not in shape_ict or not a.startswith(("mouth", "jaw")):
            continue
        for c, mp in (("mouth-corner-l", 54), ("mouth-corner-r", 48)):
            ict = shape_ict[a][MP68[mp]] @ lin.T
            if np.linalg.norm(ict) < 1e-3:
                continue
            got = out[k, lm_v[c]]
            reach[f"{a}:{c[-1]}"] = {"mm": [round(float(x) * 1e3, 2) for x in got],
                                     "ictMm": [round(float(x) * 1e3, 2) for x in ict],
                                     "ratio": round(float(got @ ict / (ict @ ict)), 2)}

    # ---- the lips' seal (internal, always on: the editor weighs it 1). hm08's lips rest 1.3 mm apart, the slit's
    # ends further, where ICT's rest shut: with every shape at 0 the slit was open, and the Neutral preset (a touch of
    # smile and press, and mouthClose) shut its middle but left the corners open to the teeth. Column by column across
    # the slit, the lower lip is lifted straight up till its band (the slit's row and the next two in) rises past the
    # upper lip's band (one ring out to two in: the lips, not the lining), as seen from the front and from below and
    # above (slit_open), at rest and at the Neutral preset, and SEAL_MARGIN_M on. The lower lip round it (SEAL_RINGS)
    # follows as rigid as possible, turning as it rises; the lifts are corrected till each column ends at the margin.
    # The carry (expr.rs) measures each face's own opening the same way and scales the seal to it, column by column
    nl = len(loops[0])
    sl = loops[SLIT_OUT]
    cp = int(np.argmax(H[sl[: nl // 2], 0]))  # the slit's corners: the loop's widest on each side
    cm = nl // 2 + int(np.argmin(H[sl[nl // 2:], 0]))
    lower_cols = [j for j in range(nl) if j <= cp or j >= cm]
    lower_cols.sort(key=lambda j: H[sl[j], 0])
    band_lo = np.array([[loops[SLIT_OUT + r][j] for r in range(3)] for j in lower_cols])
    up_loops = loops[SLIT_OUT - 1: SLIT_OUT + 3]  # the upper lip's band: one ring out to two in
    band_up = np.array([t for r in range(len(up_loops) - 1) for j in range(cp, cm) for t in (
        (up_loops[r][j], up_loops[r][j + 1], up_loops[r + 1][j + 1]), (up_loops[r][j], up_loops[r + 1][j + 1], up_loops[r + 1][j]))])
    neutral_w = presets_json()["neutral"]["arkit"]
    # (no corrective fires at the Neutral preset: the carry's closedAt sums its shapes as they are)
    assert not any((a, b) in CORRECTIVES for a in neutral_w for b in neutral_w), "a corrective fires at Neutral"
    closed_at = {"rest": H, "neutral": H + sum(v * out[names.index(a), :n_body] for a, v in neutral_w.items())}
    cos_v = np.cos(np.radians(np.array(SEAL_VIEWS_DEG)))
    open0 = {nm: slit_open(P, band_lo, band_up) for nm, P in closed_at.items()}  # (cols, views)
    # the lift each column needs, straight up (a view from a sees a rise r as r·cos a), and the vertex it holds:
    # the band's highest in the view that needs most
    want = np.stack([(o + SEAL_MARGIN_M) / cos_v for o in open0.values()])  # (sets, cols, views)
    flat = want.reshape(len(want), len(band_lo), -1).transpose(1, 0, 2).reshape(len(band_lo), -1)
    seal_lift = np.nanmax(np.where(np.isnan(flat), -np.inf, flat), axis=1)
    seal_lift = np.where(np.isfinite(seal_lift), np.maximum(seal_lift, 0.0), 0.0)
    seal_handles = band_lo[:, 0]
    region = np.array([loops[SLIT_OUT + r][j] for r in range(-SEAL_RINGS[0], SEAL_RINGS[1] + 1) for j in lower_cols], np.int64)
    seal_free = np.setdiff1d(region, seal_handles)
    for _ in range(SEAL_ROUNDS):
        Xs = H.copy()
        Xs[seal_handles, 1] += seal_lift
        seal_move = arap(H, Xs[None], seal_free, wts, SEAL_ITERS)[0] - H
        after = np.stack([slit_open(P + seal_move, band_lo, band_up) for P in closed_at.values()])
        worst = np.nanmax(np.where(np.isnan(after), -np.inf, (after + SEAL_MARGIN_M) / cos_v), axis=(0, 2))
        worst = np.where(np.isfinite(worst), worst, 0.0)
        seal_lift = np.maximum(seal_lift + worst, 0.0)
    Xs = H.copy()
    Xs[seal_handles, 1] += seal_lift
    seal_move = arap(H, Xs[None], seal_free, wts, SEAL_ITERS)[0] - H
    seal_after = {nm: slit_open(P + seal_move, band_lo, band_up) for nm, P in closed_at.items()}
    mm = lambda x: None if not np.isfinite(x) else round(float(x) * 1e3, 2)  # noqa: E731
    seal_report = {"columns": [{"x": round(float(H[band_lo[c, 0], 0]) * 1e3, 1),
                                **{f"{nm}Mm": mm(np.nanmax(open0[nm][c])) for nm in closed_at},
                                "liftMm": round(float(seal_move[band_lo[c], 1].max()) * 1e3, 2),
                                **{f"{nm}AfterMm": mm(np.nanmax(seal_after[nm][c])) for nm in closed_at}}
                               for c in range(len(lower_cols))],
                   "maxMm": round(float(np.linalg.norm(seal_move, axis=1).max()) * 1e3, 2), "vertices": int(len(region)),
                   "note": "per column across the slit: how far open it is as seen (the most of the views; shut < 0, mm), "
                           "at rest and at Neutral, before the seal and after, and the seal's lift"}

    # ---- the parts' helpers (the slots)
    slot_of = {int(v): n_body + k for k, v in enumerate(slots)}
    grp = {nm: np.array([v for v in helper(nm) if int(v) in slot_of], np.int64) for nm in (
        "helper-l-eye", "helper-r-eye", "helper-upper-teeth", "helper-lower-teeth", "helper-tongue",
        "helper-l-eyelashes-1", "helper-l-eyelashes-2", "helper-r-eyelashes-1", "helper-r-eyelashes-2")}
    unknown = sorted(set(slot_of) - {int(v) for g in grp.values() for v in g})
    if unknown:
        raise SystemExit(f"expressions.py: {len(unknown)} slots in no known helper group, e.g. {unknown[:4]}")
    for nm, part in (("helper-upper-teeth", "upper"), ("helper-lower-teeth", "lower"), ("helper-tongue", "lower")):
        hv = grp[nm]
        for k, a in enumerate(names):
            if a in shape_ict:
                out[k, [slot_of[int(v)] for v in hv]] = rigid(part, a, full[hv])
    # the lashes: each helper vertex rides the lid skin of its side: the skin's move at its root, plus the skin's turn
    # about the root (so a lash's tip swings with the lid instead of sliding)
    lash = np.concatenate([grp[n] for n in ("helper-l-eyelashes-1", "helper-l-eyelashes-2", "helper-r-eyelashes-1", "helper-r-eyelashes-2")])
    llab = side_labels(full[lash], hlm)
    lq, ld, lj = labelled_closest(fitted, ftri_lab, full[lash], llab)
    lw = bary(lq, fitted.a[lj], fitted.b[lj], fitted.c[lj])
    root_h = lq  # the root on the fitted skin ≈ on hm08's skin
    for k, a in enumerate(names):
        if a not in shape_ict:
            continue
        dI = shape_ict[a]
        g = (dI[otris[lj]] * lw[:, :, None]).sum(1) @ lin.T
        tri0 = X0[otris[lj]]
        Rs, _ = rotation_scale(frames(tri0[:, 0], tri0[:, 1], tri0[:, 2]), frames(*(tri0 + dI[otris[lj]]).transpose(1, 0, 2)))
        Rh = np.einsum("ij,njk,lk->nil", R, Rs, R)  # the skin's turn in hm08's frame
        arm = full[lash] - root_h
        out[k, [slot_of[int(v)] for v in lash]] = g + np.einsum("nij,nj->ni", Rh, arm) - arm
    eye_slots = [slot_of[int(v)] for v in np.concatenate([grp["helper-l-eye"], grp["helper-r-eye"]])]
    out[:, eye_slots] = 0.0  # a look turns the eyeballs whole (below); no shape moves them

    # ---- the looks. ICT's eyeballs do not move in its look shapes (its lids do: they follow the gaze), so the angles
    # are authored, a common range for ARKit's looks at 1: 30° in, out and down, 25° up. Yaw turns the gaze toward
    # +x (the person's left), pitch up. The lids' own turn about ICT's eyeball is measured as the cross-check: the
    # upper lid follows a down gaze nearly whole, an up gaze by about half, a sideways one little
    def sphere(P: np.ndarray) -> tuple[np.ndarray, float]:
        A = np.c_[2 * P, np.ones(len(P))]
        c = np.linalg.lstsq(A, (P * P).sum(1), rcond=None)[0]
        return c[:3], float(np.sqrt(c[3] + c[:3] @ c[:3]))

    looks = {}
    for rng in ICT_EYE.values():
        vs = np.arange(*rng)
        c_eye, r_eye = sphere(X0[vs])
        sd = "l" if c_eye[0] > 0 else "r"
        out_x = 1.0 if sd == "l" else -1.0  # looking out is toward +x for the left eye
        lid = np.arange(ICT_SKIN[1])
        lid = lid[(np.linalg.norm(X0[lid] - c_eye, axis=1) < 1.25 * r_eye) & (X0[lid, 2] > c_eye[2])]
        for a, yaw, pitch in (("eyeLookIn", -30.0 * out_x, 0.0), ("eyeLookOut", 30.0 * out_x, 0.0),
                              ("eyeLookUp", 0.0, 25.0), ("eyeLookDown", 0.0, -30.0)):
            a = a + ("Left" if sd == "l" else "Right")
            dI = shape_ict[a]
            top = lid[np.argsort(-np.linalg.norm(dI[lid], axis=1))[:20]]
            p0, p1 = X0[top] - c_eye, X0[top] - c_eye + dI[top]
            ax = 1 if pitch else 0
            turn = np.degrees(np.arctan2(p1[:, ax], p1[:, 2]) - np.arctan2(p0[:, ax], p0[:, 2]))
            looks[a] = {"eye": sd, "yawDeg": yaw, "pitchDeg": pitch, "lidTurnDeg": round(float(np.median(turn)), 1)}

    # ---- tongueOut (no source has it): the tongue pushed out along its length, the tip most, a little down, with the
    # jaw a fifth open so it can pass the lips
    k_t = names.index("tongueOut")
    tv = grp["helper-tongue"]
    tz = full[tv, 2]
    u = np.clip((tz - tz.min()) / max(tz.max() - tz.min(), 1e-9), 0, 1)
    u = u * u * (3 - 2 * u)
    tongue_move = np.stack([np.zeros_like(u), -0.004 * u, 0.026 * u], 1)
    k_j = names.index("jawOpen")
    out[k_t] = 0.2 * out[k_j]
    out[k_t, [slot_of[int(v)] for v in tv]] += tongue_move

    # ---- idle life's internal shapes
    internal = []
    jn = man_joints()
    # nostrilFlare: MakeHuman's nose dilatation units, both sides, the three variants a third each (the frozen race
    # macro's mix, import_makehuman.py)
    flare = np.zeros((n_all, 3))
    sx = np.array([-1.0 if man["base"]["xFlipped"] else 1.0, 1.0, 1.0])
    for unit in ("nose-left-dilatation", "nose-right-dilatation"):
        for race in ("african", "asian", "caucasian"):
            idx, dlt = read_target_file(UNITS / race / f"{unit}.target")
            keep = idx < n_body
            flare[idx[keep]] += dlt[keep] * 0.1 * sx / 3.0
    internal.append(("nostrilFlare", flare, "makehuman-repo", "MakeHuman's nose-left/right-dilatation expression units (CC0)"))
    # breathe: the chest and the belly forward along their normals, the shoulders up a little
    chest_c = 0.5 * (jn["clavicle.L____head"] + jn["clavicle.R____head"])
    nip = jn["breast.L____tail"]
    belly_y = jn["spine03____head"][1]
    bn = vertex_normals(H, htris, n_body)
    br = np.zeros((n_all, 3))
    front = (bn[:, 2] > 0.2) & (np.abs(H[:, 0]) < 0.17)
    yc = (H[:, 1] - belly_y) / max(chest_c[1] - belly_y, 1e-6)  # 0 at the belly's spine joint, 1 at the clavicles
    chest = np.clip(1 - np.abs(yc - 0.62) / 0.42, 0, 1)
    chest = chest * chest * (3 - 2 * chest) * np.clip(1 - np.abs(H[:, 0]) / 0.17, 0, 1) ** 0.5
    br[:n_body] += (0.004 * chest * front)[:, None] * bn
    belly = np.clip(1 - np.abs(yc - 0.05) / 0.3, 0, 1)
    br[:n_body] += (0.002 * belly * belly * front)[:, None] * bn
    shoulder = np.clip(1 - np.linalg.norm(H - np.where(H[:, :1] >= 0, jn["clavicle.L____tail"], jn["clavicle.R____tail"]), axis=1) / 0.12, 0, 1)
    br[:n_body, 1] += 0.0015 * shoulder * shoulder
    internal.append(("breathe", br, None, "authored: the chest 4 mm and the belly 2 mm along their normals, the shoulders 1.5 mm up"))
    # the lips' seal (above), always on
    seal_full = np.zeros((n_all, 3))
    seal_full[:n_body] = seal_move
    internal.append(("lipSeal", seal_full, None, "authored on hm08: the lower lip lifted till the slit is shut at rest and at the "
                     "Neutral preset, as rigid as possible; always on (weight 1), scaled per column for each face by the carry"))
    _ = nip

    # ---- the correctives for common pairs (PROMPT §6), fired at w_a·w_b. Derived here, from two rules:
    # - no double stacking: where both move a vertex the same way (a blink and a look down both lower the lid), the
    #   smaller one's share along the larger is halved;
    # - a shut eye stays shut: a blink with a look keeps the blink's lids (a look lifts or lowers them to follow the
    #   gaze, which would open a shut eye: the seal check, examples/seal_check.rs), so where the blink moves a vertex
    #   (SHUT_M or more, fading to nothing), the look's move is taken off; the eyeball still turns under the lids;
    # - no folds: the pair's sum (so stacked) untangled as a single shape is.
    # The corrective is what the rules change of the plain sum; the body only (the jaws' rigid moves don't pair).
    correctives = []
    for a, b in CORRECTIVES:
        A, B = out[names.index(a), :n_body], out[names.index(b), :n_body]
        la, lb = np.linalg.norm(A, axis=1), np.linalg.norm(B, axis=1)
        if a.startswith("eyeBlink") and b.startswith("eyeLook"):
            c = -B * np.clip(la / SHUT_M, 0.0, 1.0)[:, None]
        else:
            big = np.where((la >= lb)[:, None], A, B)
            small = np.where((la >= lb)[:, None], B, A)
            u = big / np.maximum(np.linalg.norm(big, axis=1, keepdims=True), 1e-12)
            par = np.clip((small * u).sum(1), 0.0, None)
            c = -STACK * np.minimum(par, np.linalg.norm(big, axis=1))[:, None] * u
        fixed_sum, log = untangle(A + B + c, 0.0)
        c = fixed_sum - (A + B)
        full = np.zeros((n_all, 3))
        full[:n_body] = c
        correctives.append((f"{a}__{b}", full, a, b, log, float(np.linalg.norm(c, axis=1).max())))

    # ---- shapes an artist authored on hm08 (--authored=<dir>: <name>.obj over hm08's base, its vertices in base.bin's
    # order): an ARKit shape, an internal one or a corrective (<a>__<b>.obj) is replaced by it (PROMPT §6: the tooling to
    # import what an artist makes)
    authored = {}
    adir = next((x.split("=", 1)[1] for x in sys.argv if x.startswith("--authored=")), None)
    if adir:
        for f in sorted(Path(adir).glob("*.obj")):
            P = np.array([[float(t) for t in ln.split()[1:4]] for ln in f.read_text().splitlines() if ln.startswith("v ")])
            if len(P) != n_body:
                raise SystemExit(f"expressions.py: {f.name} has {len(P)} vertices; hm08's base has {n_body}")
            authored[f.stem] = P - H

    # ---- the bundle: ARKit 52, the internal shapes, then the correctives, over the body then the slots
    all_names = names + [n for n, *_ in internal] + [n for n, *_ in correctives]
    D = np.concatenate([out, np.stack([x for _, x, *_ in internal]), np.stack([x for _, x, *_ in correctives])])
    for nm, d in authored.items():
        if nm not in all_names:
            raise SystemExit(f"expressions.py: authored {nm} is no shape (the names: expressions.json)")
        D[all_names.index(nm), :n_body] = d
    tg = []
    for k in range(len(all_names)):
        keep = np.abs(D[k]).max(1) >= DROP_M
        tg.append(Target(np.flatnonzero(keep), D[k][keep]))
    info = write_bundle(pack_out / "expressions.htgt", tg, n_all, man["base"]["check"])
    np.savez_compressed(wrap_out, Xf=Xf.astype(np.float32), corr_v=corr_v, corr_t=corr_t, corr_w=corr_w, D=D.astype(np.float32))

    region = {}
    for a in all_names:
        region[a] = ("brow" if a.startswith("brow") else "eyes" if a.startswith("eye") else "jaw" if a.startswith("jaw")
                     else "mouth" if a.startswith("mouth") or a in ("tongueOut", "lipSeal") else "cheeks" if a.startswith("cheek")
                     else "nose" if a.startswith("nose") or a == "nostrilFlare" else "body")
    corr = {n: (a, b, log) for n, _, a, b, log, _ in correctives}
    for n, (a, b, _) in corr.items():
        region[n] = region[a] if region[a] == region[b] else f"{region[a]}+{region[b]}"
    shapes_json = []
    for k, a in enumerate(all_names):
        side = "l" if a.endswith("Left") or a.endswith("Left__jawOpen") else "r" if a.endswith("Right") or a.endswith("Right__jawOpen") else None
        if a in corr:
            side = next((s_ for s_ in ("l", "r") if any(x.endswith("Left" if s_ == "l" else "Right") for x in corr[a][:2])), None)
        kind = "arkit" if a in names else "corrective" if a in corr else "internal"
        src_id = "authored" if a in authored else SOURCE_ID if a in shape_ict or a in corr else ("authored" if a in ("tongueOut", "breathe", "lipSeal") else "makehuman-repo")
        row = {"name": a, "kind": kind, "side": side, "region": region[a], "source": src_id,
               "ict": ict_name(a) if a in shape_ict else None,
               "vertices": int(len(tg[k].idx)), "maxMm": round(float(np.linalg.norm(D[k], axis=1).max() * 1e3), 2)}
        if a in corr:
            row["of"] = list(corr[a][:2])
            row["what"] = ("derived: a shut eye stays shut (the look's move taken off where the blink moves) and no folds, "
                           "less the plain sum") if corr[a][0].startswith("eyeBlink") and corr[a][1].startswith("eyeLook") \
                else "derived: the pair's sum with no double stacking and no folds, less the plain sum"
        if a in authored:
            row["what"] = "authored on hm08 (--authored)"
        if a == "lipSeal":
            row["always"] = True
        shapes_json.append(row)
    for row, (nm, _, sid, what) in zip(shapes_json[len(names):], internal):
        row["what"] = what
    row_t = shapes_json[k_t]
    row_t["what"] = "authored (no source has it): the tongue out along its length, 26 mm at the tip, with 0.2 of jawOpen"
    expr = {
        "version": 1, "tool": "tools/human/expressions.py",
        "about": "ARKit 52 on hm08's head (ICT-FaceKit Light, MIT, wrapped once), idle life's internal shapes, then the "
                 "correctives for common pairs (fired at the product of their pair's weights). Each "
                 "is a target over the body's vertices then the face's helper slots (face.json slots.helpers, in order); "
                 "the bake carries it onto each character (expr.rs). A look turns the eyeballs whole by `looks`.",
        "count": len(all_names), "arkit": len(names), "bodyVertices": n_body, "slots": int(len(slots)),
        "shapes": shapes_json, "looks": looks,
        "visemes": VISEMES, "presets": presets_json(), "limits": LIMITS,
        # the lips' seal, for the carry: the shape; per column across the slit (by x), the lower lip's band (the slit's
        # row and the next two in); the upper lip's band as triangles; the weights the slit is shut at, and the margin
        "lips": {"seal": "lipSeal", "columns": band_lo.tolist(), "upper": band_up.tolist(),
                 "closedAt": [{}, neutral_w], "marginM": SEAL_MARGIN_M},
        "jaw": {"pivot": [round(float(x), 6) for x in jn["jaw____head"]]},
        "facs": FACS,
        "file": "expressions.htgt", "bytes": info["bytes"],
        "sha256": hashlib.sha256((pack_out / "expressions.htgt").read_bytes()).hexdigest(),
        "files": {"expressions.htgt": {"sources": [SOURCE_ID, "makehuman-repo"]}, "expressions.json": {"sources": [SOURCE_ID, "makehuman-repo"]},
                  "LICENSE-ICT.txt": {"sources": [SOURCE_ID]}},
    }
    (pack_out / "expressions.json").write_text(json.dumps(expr, indent=1) + "\n")
    # ICT's licence asks that its notice go with substantial portions: the shapes are carried from its, so it ships
    (pack_out / "LICENSE-ICT.txt").write_text(
        "expressions.htgt and expressions.json carry ICT-FaceKit Light's expression shapes (FaceXModel), wrapped onto "
        "MakeHuman's hm08 head by Adam's tools/human/expressions.py; tongueOut, the look angles and breathe are "
        "Adam's own. ICT-FaceKit Light's licence:\n\n" + (ICT.parent / "LICENSE").read_text())

    report = {
        "tool": "tools/human/expressions.py",
        "align": {"pairs": len(keys), "scale": round(float(s * CM), 6),
                  "similarityMm": {"median": round(float(np.median(sim_err)), 2), "max": round(float(sim_err.max()), 2),
                                   "worst": keys[int(sim_err.argmax())]}},
        "fit": fit_log,
        "labels": {"hm08": {int(k): int((hlab == k).sum()) for k in range(1, 7)}, "ict": {int(k): int((ilab == k).sum()) for k in range(1, 7)}},
        "correspond": {"headVertices": int(len(head)), "matched": int(len(corr_v)), "filled": int(len(free)),
                       "mouthLining": {"lower": int(len(lower_in)), "upper": int(len(upper_in)), "firm": int(len(firm))}, "sockets": int(len(sockets)),
                       "medianMm": round(float(np.median(match_d) * 1e3), 3), "p95Mm": round(float(np.percentile(match_d, 95) * 1e3), 3)},
        "tears": tears,
        "folds": folds_log,
        "cornerReach": reach,
        "lipSeal": seal_report,
        "correctives": {n: {"of": [a, b], "maxMm": round(mx * 1e3, 2), "folds": log} for n, _, a, b, log, mx in correctives},
        "authored": sorted(authored),
        "looks": looks,
        "bundle": {"shapes": len(all_names), "bytes": info["bytes"], "nonzero": int(sum(len(x.idx) for x in tg))},
        "seconds": round(time.time() - t0, 1),
    }
    docs_out.mkdir(parents=True, exist_ok=True)
    (docs_out / "expressions.json").write_text(json.dumps(report, indent=1) + "\n")
    print(json.dumps({k: v for k, v in report.items() if k not in ("fit", "looks")}, indent=1))
    if pictures:
        picture_sheet(H, hq, D, all_names, dst.mean(0), docs_out)


def man_joints() -> dict[str, np.ndarray]:
    rig = json.loads((PACK / "rig.json").read_text())
    return {nm: np.array(p, np.float64) for nm, p in zip(rig["joints"]["names"], rig["joints"]["base"])}


def picture_sheet(H: np.ndarray, hq: np.ndarray, D: np.ndarray, names: list[str], centre: np.ndarray, docs: Path) -> None:
    from picture import render, sheet
    near = np.linalg.norm(H - centre, axis=1) < 0.13
    fq = [list(f) for f in hq if near[f].all()]
    frame = (centre - [0.09, 0.11, 0.05], centre + [0.09, 0.09, 0.08])
    pics = [render(H, fq, view="front", size=260, frame=frame, label="neutral")]
    for k, nm in enumerate(names):
        P = H + D[k, : len(H)]
        if nm in CONTEXT:
            P = P + D[names.index(CONTEXT[nm]), : len(H)]
        label = f"{nm} (over {CONTEXT[nm]})" if nm in CONTEXT else nm
        pics.append(render(P, fq, view="front" if "Left" not in nm and "Right" not in nm else "34", size=260, frame=frame, label=label))
    sheet(pics, 8, "ARKit 52 and the internal shapes on hm08's head at weight 1 (body only; tools/human/expressions.py)").save(docs / "shapes.png")


# the FACS action units each ARKit shape answers (ICT's README); presets are written in units (expressions.ts)
FACS = {
    "AU1": ["browInnerUp"], "AU2": ["browOuterUpLeft", "browOuterUpRight"], "AU4": ["browDownLeft", "browDownRight"],
    "AU5": ["eyeWideLeft", "eyeWideRight"], "AU6": ["cheekSquintLeft", "cheekSquintRight"],
    "AU7": ["eyeSquintLeft", "eyeSquintRight"], "AU9": ["noseSneerLeft", "noseSneerRight"], "AU10": ["mouthShrugUpper"],
    "AU11": ["mouthUpperUpLeft", "mouthUpperUpRight"], "AU12": ["mouthSmileLeft", "mouthSmileRight"],
    "AU14": ["mouthDimpleLeft", "mouthDimpleRight"], "AU15": ["mouthFrownLeft", "mouthFrownRight"],
    "AU16": ["mouthLowerDownLeft", "mouthLowerDownRight"], "AU17": ["mouthShrugLower"], "AU18": ["mouthPucker"],
    "AU20": ["mouthStretchLeft", "mouthStretchRight"], "AU22": ["mouthFunnel"], "AU24": ["mouthPressLeft", "mouthPressRight"],
    "AU25": ["mouthLowerDownLeft", "mouthLowerDownRight"], "AU26": ["jawOpen"], "AU27": ["jawOpen"], "AU28": ["mouthRollLower", "mouthRollUpper"], "AU29": ["jawForward"],
    "AU33": ["cheekPuff"], "AU43": ["eyeBlinkLeft", "eyeBlinkRight"], "AU45": ["eyeBlinkLeft", "eyeBlinkRight"],
    "AU61": ["eyeLookOutLeft", "eyeLookInRight"], "AU62": ["eyeLookOutRight", "eyeLookInLeft"],
    "AU63": ["eyeLookUpLeft", "eyeLookUpRight"], "AU64": ["eyeLookDownLeft", "eyeLookDownRight"],
}


if __name__ == "__main__":
    main()
