"""The body's measurements, defined once on the base mesh so they follow the topology through every morph.

    node tools/py.mjs tools/human/measures.py

The DNA's measurement pins (body.measurementsLocked, PROMPT.md §3) are, in cm:
  height             crown to sole (the stature the bake sets)
  chest              girth through the bust's apex (found on the adult female, a ring on the same vertices for all)
  waist              the torso's narrowest girth from the navel to 10 cm above it (the natural waist)
  hips               the widest girth over the buttocks, above the crotch
  inseam             crotch to sole
  armLength          shoulder point (acromion) to the elbow's centre to the wrist's centre (hm08's elbows are bent)
  shoulderWidth      acromion to acromion
  neck               girth at mid-neck, halfway between the neck joint and the chin
  headCircumference  girth through the brow's most forward point and the back of the skull's most backward point
  handLength         the wrist's centre to the middle fingertip
  footLength         heel to the longest toe

A girth is a **ring**: the mesh's edges a plane crosses on the base, each kept as (vertex a, vertex b, t), walked in
order round the one loop that encloses the body part. On a morphed mesh the ring's points are a + t (b - a), so the
ring stays on the same anatomy; its girth is the convex hull's perimeter in the ring's plane (a tape measure bridges
hollows, like the cleavage). A length runs between **points**: a vertex, or the centroid of a few vertices round a
joint (the wrist), which tracks the joint centre as the arm thickens. MakeHuman's joint helpers (kept for tooling in
.cache/human/helpers.npz; they don't follow the targets) are used here only to find those vertices on the base.

Writes public/data/v1/npc/human/measures.json (the pack's, read by wasm/accra-human/src/measure.rs) and
docs/adam/phase-2/{measures.png, measures.json}.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np  # noqa: E402

from hbas import read_base  # noqa: E402
from htgt import read_bundle  # noqa: E402
from picture import render, sheet  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "public/data/v1/npc/human"
OUT = ROOT / "docs/adam/phase-2"
HELPERS = ROOT / ".cache/human/helpers.npz"
MID = 1e-4  # a midline vertex's |x|
WRIST_R = 0.035  # the wrist ring: vertices this close to the hand joint
ELBOW_R = 0.045  # the elbow's, to the elbow joint


def female_adult(pos: np.ndarray) -> np.ndarray:
    """the adult female macro body (sex 0, young, average muscle and weight; average cup and firmness are the
    neutral and carry no target): the base plus the macro targets at those factors, as calibrate_age.py builds it"""
    man = json.loads((PACK / "human.json").read_text())
    mb = next(b for b in man["bundles"] if b["name"] == "macro")
    _, rows = read_bundle(PACK / mb["file"])
    p = pos.copy()
    for meta, (idx, d) in zip(mb["targets"], rows):
        f = meta.get("factors", {})
        if f in ({"gender": "female", "age": "young"},
                 {"gender": "female", "age": "young", "muscle": "average", "weight": "average"}):
            p[idx] += d
    return p


def edges_of(faces) -> np.ndarray:
    e = set()
    for f in faces:
        for k in range(len(f)):
            a, b = f[k], f[(k + 1) % len(f)]
            e.add((min(a, b), max(a, b)))
    return np.array(sorted(e))


def hull_perimeter(p2: np.ndarray) -> float:
    """Andrew's monotone chain; the perimeter of the convex hull of 2D points"""
    pts = sorted(set(map(tuple, np.round(p2, 12))))
    if len(pts) < 3:
        return 0.0

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lo, hi = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(hi) >= 2 and cross(hi[-2], hi[-1], p) <= 0:
            hi.pop()
        hi.append(p)
    h = np.array(lo[:-1] + hi[:-1])
    return float(np.linalg.norm(np.roll(h, -1, 0) - h, axis=1).sum())


def inside(poly: np.ndarray, q: np.ndarray) -> bool:
    """even-odd point in polygon"""
    x, y = q
    c = False
    for (x0, y0), (x1, y1) in zip(poly, np.roll(poly, -1, 0)):
        if (y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0):
            c = not c
    return c


class Cutter:
    def __init__(self, pos, faces):
        self.pos, self.faces = pos, faces

    def loops(self, origin, normal):
        """the plane's crossing loops, each a list of (a, b, t) with a < b"""
        d = (self.pos - origin) @ normal
        side = d >= 0
        nbr: dict[tuple, list] = {}
        for f in self.faces:
            cr = []
            for k in range(len(f)):
                a, b = f[k], f[(k + 1) % len(f)]
                if side[a] != side[b]:
                    cr.append((min(a, b), max(a, b)))
            for i in range(0, len(cr) - 1, 2):  # 2 crossings, or 4 on a saddle quad: paired in order
                e1, e2 = cr[i], cr[i + 1]
                nbr.setdefault(e1, []).append(e2)
                nbr.setdefault(e2, []).append(e1)
        seen, loops = set(), []
        for start in sorted(nbr):
            if start in seen:
                continue
            loop, prev, cur = [], None, start
            while cur not in seen:
                seen.add(cur)
                loop.append(cur)
                nxt = [e for e in nbr[cur] if e != prev and e not in seen]
                if not nxt:
                    break
                prev, cur = cur, nxt[0]
            loops.append([(a, b, float(d[a] / (d[a] - d[b]))) for a, b in loop])
        return loops

    def points(self, ring):
        return np.array([self.pos[a] + t * (self.pos[b] - self.pos[a]) for a, b, t in ring])

    def ring(self, origin, normal, u, v, keep):
        """the loop whose outline (in the plane's u, v) encloses `keep`, or None"""
        for lp in self.loops(origin, normal):
            if len(lp) < 6:
                continue
            p = self.points(lp)
            poly = np.stack([(p - origin) @ u, (p - origin) @ v], 1)
            if inside(poly, np.array([(keep - origin) @ u, (keep - origin) @ v])):
                return lp, hull_perimeter(poly)
        return None, 0.0


def main() -> None:
    base = read_base(PACK / "base.bin")
    pos, faces = base["pos"].astype(np.float64), base["faces"]
    cal = json.loads((PACK / "calibration.json").read_text())["landmarks"]
    crown, sole = cal["crown"], cal["sole"]
    H = pos[crown, 1] - pos[sole, 1]
    hz = np.load(HELPERS, allow_pickle=False)
    hpos, hfaces, hgroup = hz["pos"].astype(np.float64), hz["faces"], hz["group"]

    def joint(name):
        vs = np.unique(hfaces[hgroup == name].ravel())
        return hpos[vs[vs >= 0]].mean(0)

    cut = Cutter(pos, faces)
    X, Y, Z = np.eye(3)
    mid = np.where(np.abs(pos[:, 0]) < MID)[0]
    centre_torso = lambda y: np.array([0.0, y, pos[mid[np.abs(pos[mid, 1] - y) < 0.02], 2].mean()])  # noqa: E731

    rings, notes = {}, {}

    # chest: horizontal on the base through the vertex that is the bust's apex on the adult female. The base's own
    # most forward point in the band sat under the female bust (0.695 H: 71 cm round a woman of 163 cm, an underbust)
    fem = female_adult(pos)
    hf = fem[crown, 1] - fem[sole, 1]
    yf = fem[:, 1] - fem[sole, 1]
    band = np.where((yf > 0.68 * hf) & (yf < 0.78 * hf) & (np.abs(fem[:, 0]) > 0.03) & (np.abs(fem[:, 0]) < 0.15))[0]
    bust = band[np.argmax(fem[band, 2])]
    y = pos[bust, 1]
    rings["chest"], g = cut.ring(np.array([0, y, 0]), Y, X, Z, centre_torso(y))
    notes["chest"] = {"y": round(y, 4), "bustVertex": int(bust), "femaleApexYOverH": round(float(yf[bust] / hf), 4), "baseCm": round(g * 100, 2)}

    # waist and hips: scan for the narrowest and the widest torso girth
    def scan(lo, hi, pick):
        best = None
        for y in np.arange(lo * H, hi * H, 0.002):
            lp, g = cut.ring(np.array([0, y, 0]), Y, X, Z, centre_torso(y))
            if lp is not None and (best is None or pick(g, best[1])):
                best = (lp, g, y)
        return best

    crotch = int(mid[np.argmin(pos[mid, 1])])
    belly = mid[(pos[mid, 1] > 0.55 * H) & (pos[mid, 1] < 0.66 * H) & (pos[mid, 2] > 0.0)]
    navel = int(belly[np.argmin(pos[belly, 2])])  # the front midline's deepest point on the belly
    y_nav = pos[navel, 1]
    w = scan(y_nav / H, (y_nav + 0.06 * H) / H, lambda g, b: g < b)
    h = scan(max(0.46, (pos[crotch, 1] + 0.03) / H), 0.58, lambda g, b: g > b)
    rings["waist"], rings["hips"] = w[0], h[0]
    notes["waist"] = {"y": round(w[2], 4), "aboveNavelCm": round((w[2] - y_nav) * 100, 2), "baseCm": round(w[1] * 100, 2)}
    notes["hips"] = {"y": round(h[2], 4), "baseCm": round(h[1] * 100, 2)}

    # neck: horizontal at mid-neck, halfway between the neck joint and the menton
    yn = (joint("joint-neck")[1] + pos[cal["menton"], 1]) / 2
    rings["neck"], g = cut.ring(np.array([0, yn, 0]), Y, X, Z, np.array([0, yn, joint("joint-neck")[2]]))
    notes["neck"] = {"y": round(yn, 4), "baseCm": round(g * 100, 2)}

    # head: through glabella (the brow's most forward midline point) and opisthocranion (the skull's most backward)
    yc = pos[crown, 1]
    gb = mid[(pos[mid, 1] > yc - 0.12) & (pos[mid, 1] < yc - 0.07)]
    glabella = int(gb[np.argmax(pos[gb, 2])])
    ob = mid[(pos[mid, 1] > yc - 0.14) & (pos[mid, 1] < yc - 0.03) & (pos[mid, 2] < pos[crown, 2])]
    opis = int(ob[np.argmin(pos[ob, 2])])
    vdir = pos[glabella] - pos[opis]
    vdir /= np.linalg.norm(vdir)
    hn = np.cross(X, vdir)  # level left-right
    hn /= np.linalg.norm(hn)
    rings["headCircumference"], g = cut.ring(pos[glabella], hn, X, vdir, joint("joint-head"))
    notes["headCircumference"] = {"glabella": glabella, "opisthocranion": opis, "baseCm": round(g * 100, 2)}

    for k, r in rings.items():
        if r is None:
            raise SystemExit(f"{k}: no ring found")

    # points: vertices, or centroids of vertex sets
    def nearest(q, among=None):
        idx = np.arange(len(pos)) if among is None else among
        return int(idx[np.argmin(np.linalg.norm(pos[idx] - q, axis=1))])

    left = np.where(pos[:, 0] > 0.0)[0]
    points = {}
    for s, sign in (("l", 1.0), ("r", -1.0)):
        sh = joint(f"joint-{s}-shoulder")
        points[f"acromion_{s}"] = [nearest(sh + np.array([sign * 0.01, 0.05, 0.0]))]
        ej = joint(f"joint-{s}-elbow")
        points[f"elbow_{s}"] = [int(v) for v in np.where(np.linalg.norm(pos - ej, axis=1) < ELBOW_R)[0]]
        hj = joint(f"joint-{s}-hand")
        points[f"wrist_{s}"] = [int(v) for v in np.where(np.linalg.norm(pos - hj, axis=1) < WRIST_R)[0]]
    f3, f4 = joint("joint-l-finger-3-3"), joint("joint-l-finger-3-4")
    near = np.where(np.linalg.norm(pos - f4, axis=1) < 0.03)[0]
    points["fingertip_l"] = [int(near[np.argmax((pos[near] - f4) @ (f4 - f3))])]
    foot = left[(pos[left, 1] < 0.06 * H)]
    points["heel_l"] = [int(foot[np.argmin(pos[foot, 2])])]
    points["toe_l"] = [int(foot[np.argmax(pos[foot, 2])])]
    points["crown"], points["sole"], points["crotch"] = [crown], [sole], [crotch]

    def P(k):
        return pos[points[k]].mean(0)

    # a length is a path through points: "y" measures the height between the first two, "3d" the path's length
    lengths = {
        "height": {"path": ["crown", "sole"], "how": "y"},
        "inseam": {"path": ["crotch", "sole"], "how": "y"},
        "armLength": {"path": ["acromion_l", "elbow_l", "wrist_l"], "how": "3d"},
        "shoulderWidth": {"path": ["acromion_l", "acromion_r"], "how": "3d"},
        "handLength": {"path": ["wrist_l", "fingertip_l"], "how": "3d"},
        "footLength": {"path": ["heel_l", "toe_l"], "how": "3d"},
    }
    planes = {
        "chest": {"u": X.tolist(), "v": Z.tolist()},
        "waist": {"u": X.tolist(), "v": Z.tolist()},
        "hips": {"u": X.tolist(), "v": Z.tolist()},
        "neck": {"u": X.tolist(), "v": Z.tolist()},
        "headCircumference": {"u": X.tolist(), "v": [round(float(c), 6) for c in vdir]},
    }
    base_cm = {}
    for k, L in lengths.items():
        q = [P(x) for x in L["path"]]
        d = q[0][1] - q[1][1] if L["how"] == "y" else sum(np.linalg.norm(b - a) for a, b in zip(q, q[1:]))
        base_cm[k] = round(float(d) * 100, 2)
    for k in rings:
        base_cm[k] = notes[k]["baseCm"]

    out = {"version": 1, "points": points, "lengths": lengths,
           "rings": {k: {"edges": [[a, b, round(t, 6)] for a, b, t in r], **planes[k]} for k, r in rings.items()}}
    (PACK / "measures.json").write_text(json.dumps(out) + "\n")
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "measures.json").write_text(json.dumps({"baseCm": base_cm, "rings": notes,
                                                  "points": {k: v if len(v) > 1 else v[0] for k, v in points.items()},
                                                  "ringSizes": {k: len(r) for k, r in rings.items()}}, indent=1) + "\n")

    # the picture: rings as dots, points as marks
    dots = [p for r in rings.values() for p in cut.points(r)]
    marks = [P(k) for k in points]
    lo, hi = pos.min(0) - 0.05, pos.max(0) + 0.05
    imgs = [render(pos, faces, v, 420, frame=(lo, hi), marks=marks, dots=dots, label=v) for v in ("front", "left")]
    hb = (pos[crown] - [0.14, 0.32, 0.16], pos[crown] + [0.14, 0.03, 0.14])
    imgs.append(render(pos, faces, "34", 420, frame=hb, dots=dots, marks=marks, label="head and neck rings"))
    hb = (P("wrist_l") - [0.08, 0.16, 0.08], P("wrist_l") + [0.08, 0.06, 0.16])
    imgs.append(render(pos, faces, "front", 420, frame=hb, dots=dots, marks=marks, label="wrist centre, fingertip"))
    sheet(imgs, 4, "measurements on the base: rings (dots) and points (marks); base: " +
          ", ".join(f"{k} {v:g}" for k, v in base_cm.items()) + " cm").save(OUT / "measures.png")
    for k, v in base_cm.items():
        print(f"{k:18s} {v:7.2f} cm")
    print({k: len(r) for k, r in rings.items()})


if __name__ == "__main__":
    main()
