"""Cloth below the knee goes with the shin (25 Dec 2026, the seats' session). Adam's weights are taken from the nearest
of the body, and at the back of a wide trouser leg, a jogger or a pair of jeans the nearest was here and there the thigh
or the hips, down to the hem: standing it does not show, but as the knee bends that cloth stays behind, and under a seat
it hung in strips. Here the hips' share fades out between the crotch and the knee, and the thigh's from the knee down;
what is over goes to the thigh and the shin of the same leg. Skirts and dresses are left: they hang from the hips, and are laid on the lap as they sit
(src/human/lap.ts).

adam.py does it to every outfit it packs; `uv run python ../tools/npc/people/shins.py [undo.npz]` (from pipeline/) does it to the
packs as they are (public/data/v1/npc/humans), keeping what it changed for `--undo undo.npz`."""
import json
import re
import sys
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

HUMANS = Path(__file__).resolve().parents[3] / "public/data/v1/npc/humans"
HIPS, THIGH, SHIN = 0, (11, 14), (12, 15)
LEFT = re.compile("skirt|dress-")


def shins(p: np.ndarray, tri: np.ndarray, reg: np.ndarray, si: np.ndarray, sw: np.ndarray, joints: np.ndarray) -> np.ndarray:
    """`si`, `sw` (a row a corner, sw to 255) mended in place; the corners that changed. `reg`: 1 the top, 2 the bottom"""
    x, y = p[:, 0], p[:, 1]
    ease = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    hip, knee, foot = joints[11, 1], joints[12, 1], joints[13, 1]
    u, t = (y - foot) / (knee - foot), (y - knee) / (hip - knee)
    # what the hips may have between the knee and the crotch, and what is over the knee may have under it
    hips, most = 255.0 * ease((t - 0.35) / 0.45), 255.0 * ease((u - 0.6) / 0.5)
    leg = lambda b: np.where(np.isin(si, b), sw.astype(np.float64), 0).sum(1)
    lean = leg((11, 12, 13)) - leg((14, 15, 16))
    right = np.where(np.abs(lean) > 12, lean < 0, x < 0)
    legs = np.isin(reg, (1, 2)) & (t < 0.8) & (u > -0.5) & (np.abs(x) < 0.3)
    # (a sleeve that hangs beside the thigh is the arm's)
    legs &= np.where((si >= 5) & (si <= 10) | (si > 16), sw, 0).sum(1) < 8
    # (the two legs are apart under the crotch: each piece of cloth down there is one leg's, whatever side of the middle a
    # wide hem reaches to. Welded by place, for its seams are cut)
    low = legs & (t < 0.55)
    _, weld = np.unique(np.round(p * 2000).astype(np.int64), axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    e = tri[low[tri].all(1)]
    e = weld[np.concatenate([e[:, :2], e[:, 1:]])]
    n = int(weld.max()) + 1
    _, piece = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)
    of = piece[weld[low]]
    mid = np.bincount(of, x[low], minlength=n) / np.maximum(np.bincount(of, minlength=n), 1)
    sure = np.abs(mid[of]) > 0.03
    right[np.nonzero(low)[0][sure]] = mid[of][sure] < 0
    changed = np.zeros(len(y), bool)

    def give(k: int, w: np.ndarray, bone: int, more: float) -> None:
        at = np.nonzero((si[k] == bone) & (w > 0))[0]
        if not len(at):
            # (a place for it: an empty one, or the lightest)
            at = [int(np.argmin(w))]
            more += w[at[0]]
            si[k, at[0]] = bone
            w[at[0]] = 0
        w[at[0]] += more

    for k in np.nonzero(legs)[0]:
        w, side, did = sw[k].astype(np.float64), int(right[k]), False
        for bones, cap, to in (((HIPS,), hips[k], THIGH[side]), ((HIPS, *THIGH), most[k], SHIN[side])):
            up = np.isin(si[k], bones) & (w > 0)
            over = w[up].sum() - cap
            if over >= 2:
                w[up] *= cap / w[up].sum()
                give(k, w, to, over)
                did = True
        if did:
            r = np.floor(w)
            r[np.argmax(w)] += round(255 - r.sum())
            sw[k] = r
            si[k][sw[k] == 0] = 0
            changed[k] = True
    return changed


def main() -> None:
    undo = "--undo" in sys.argv
    keep = next((a for a in sys.argv[1:] if not a.startswith("--")), None)
    ix = json.loads((HUMANS / "index.json").read_text())
    old = dict(np.load(keep)) if undo else {}
    n = files = 0
    for o in ix["outfits"]:
        if LEFT.search(o["kind"]):
            continue
        j = np.array(ix["bodies"][o["body"]]["joints"]).reshape(-1, 3)
        by = {}
        for l, L in enumerate(o["lods"]):
            if L:
                by.setdefault({0: ".0.bin", 3: ".c.bin"}.get(l, ".bin"), []).append(L)
        for ext, levels in by.items():
            f = HUMANS / (o["file"] + ext)
            b = bytearray(f.read_bytes())
            touched = 0
            for L in levels:
                nv, at = L["nv"], L["v"]
                p = np.frombuffer(b, "<f4", nv * 3, at).reshape(-1, 3)
                si = np.frombuffer(b, "u1", nv * 4, at + nv * 17).reshape(-1, 4)
                sw = np.frombuffer(b, "u1", nv * 4, at + nv * 21).reshape(-1, 4)
                ra = np.frombuffer(b, "u1", nv * 4, at + nv * 25).reshape(-1, 4)
                tri = np.frombuffer(b, "<u2", L["nt"] * 3, L["i"]).reshape(-1, 3).astype(np.int64)
                key = f"{f.name}@{at}"
                if undo:
                    if key in old:
                        k = old[key][:, 0]
                        si[k], sw[k] = old[key][:, 1:5], old[key][:, 5:9]
                        touched += len(k)
                    continue
                was = np.concatenate([si, sw], 1).astype(np.int32)
                c = np.nonzero(shins(p, tri, ra[:, 0], si, sw, j))[0]
                if len(c):
                    old[key] = np.concatenate([c[:, None].astype(np.int32), was[c]], 1)
                    touched += len(c)
            if touched:
                f.write_bytes(b)
                n, files = n + touched, files + 1
    if keep and not undo:
        np.savez_compressed(keep, **old)
    print(f"{n} corners in {files} files")


if __name__ == "__main__":
    main()
