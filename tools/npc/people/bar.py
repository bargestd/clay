"""The bars' motions (sitting, drinking, dancing: tools/npc/mocap/bake.mjs BAR) as rows of the street people's clips:
the rig's bones, then each other skeleton's joints beside them, as pack_models.py lays out people.bin's. A file of its
own, bar.bin and bar.json, read after people.bin where Quality.barLife is on (src/npc/barClips.ts), so the people pack
itself is not made again for them. It follows that pack's skeletons: run it again after pack_models.py --people.

    cd pipeline && uv run python ../tools/npc/people/bar.py [--check]      --check: also makes people.bin's own columns
                                                                           again this way and compares them

A clip that goes there and back is kept as its first `half` frames; the reader lays the way back.
"""
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from people import lowpoly, rig  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
NPC, SRC = ROOT / "public/data/v1/npc", ROOT / "tools/npc/mocap/baked"
NB = rig.NB
#: what a hand does in a motion (src/npc/fingers.ts): 2 the right one holds something, 4 a drink of the person's own, 8 in the
#: second drinking motion
GRIPS = {"drink": 6, "drinkF": 14}


def skeletons(meta: dict) -> list:
    """each skeleton's joints by the pack's own number"""
    out = [None] * meta["skeletons"]
    out[0] = np.asarray(rig.HEAD, float)
    by = {v["name"]: v["skel"] for v in meta["variants"] if v.get("skel")}
    for spec, _, h in lowpoly.variants():
        out[by[spec["name"]]] = np.asarray(h, float)
    for b in json.loads((NPC / "humans/index.json").read_text())["bodies"].values():
        out[b["skel"]] = np.asarray(b["joints"], float).reshape(-1, 3)
    missing = [k for k, h in enumerate(out) if h is None]
    assert not missing, f"skeletons {missing} have no joints"
    return [h[:NB] for h in out]


def columns(rows: np.ndarray, heads: list) -> np.ndarray:
    t = [lowpoly.retarget(rows, heads[0], h).reshape(len(rows), NB, 3, 4)[..., 3] for h in heads[1:]]
    pad = np.zeros((len(rows), NB, 1), np.float32)
    return np.concatenate([rows] + [np.concatenate([x, pad], -1).reshape(len(rows), NB * 4) for x in t], 1)


def hold_feet(out: np.ndarray, clips: list, heads: list) -> None:
    """The feet of the seated on the floor in every body. The bodies share the rig's turns and differ in their joints'
    places alone, so a longer shin put a tall body's feet up to 11 cm through the floor (seen from below in the
    two-storey bars, 22 Dec 2026). Each body is raised by what its lowest sole is under, 3 cm of it whole and the rest a
    third at the thigh, the knee and the foot each: no seam moves more than 3 cm against the next."""
    legs = [("thighL", "shinL", "footL"), ("thighR", "shinR", "footR")]
    no = {b[0] if isinstance(b, (tuple, list)) else b["name"]: i for i, b in enumerate(json.loads((NPC / "people.json").read_text())["bones"])}
    for c in clips:
        if not c["name"].startswith("sit"):
            continue
        r = out[c["at"]:c["at"] + c["keep"]]
        M = r[:, :NB * 12].reshape(len(r), NB, 3, 4)
        for k, h in enumerate(heads):
            # (a view into the rows: the rig's own translations, or this body's column of them)
            T = M[..., 3] if k == 0 else r[:, NB * 12 + (k - 1) * NB * 4:NB * 12 + k * NB * 4].reshape(len(r), NB, 4)[..., :3]
            for leg in legs:
                f = no[leg[2]]
                low = min(float((M[:, f, 1, :3] @ np.array([h[f][0], 0.0, h[f][2] + z]) + T[:, f, 1]).min()) for z in (-0.06, 0.0, 0.16))
                up = max(0.0, -low)
                leg_up = max(0.0, up - 0.03)
                for j, b in enumerate(leg):
                    T[:, no[b], 1] += leg_up * (j + 1) / 3
            low = min(float((M[:, f, 1, :3] @ np.array([h[f][0], 0.0, h[f][2] + z]) + T[:, f, 1]).min()) for f in (no["footL"], no["footR"]) for z in (-0.06, 0.0, 0.16))
            T[..., 1] += max(0.0, -low)


def main() -> None:
    meta = json.loads((NPC / "people.json").read_text())
    heads = skeletons(meta)
    if "--check" in sys.argv:
        w = NB * 12 + (len(heads) - 1) * NB * 4
        have = np.frombuffer((NPC / "people.bin").read_bytes(), "<f2", meta["frames"] * w, meta["anim"]).reshape(-1, w).astype(np.float32)
        made = columns(have[:, :NB * 12], heads)
        d = np.abs(made - have)
        # (its standing clips' feet are held on top, pack_models.py hold_feet: those differ, and nothing else may)
        plain = np.ones(len(have), bool)
        for c in meta["clips"]:
            if c.get("planted"):
                plain[c["row"]:c["row"] + c["len"]] = False
        print(f"people.bin's columns again: {plain.sum()} frames, off by at most {d[plain].max() * 1000:.1f} mm")
    src = json.loads((SRC / "bar.json").read_text())
    data = np.frombuffer((SRC / "bar.bin").read_bytes(), "<f2").reshape(-1, NB * 12).astype(np.float32)
    rows, clips, at, full = [], [], 0, 0
    for c in src["clips"]:
        r = data[c["row"]:c["row"] + c["len"]]
        n = c.get("half", c["len"])
        if n < c["len"]:
            back = r[1:n - 1][::-1]
            assert np.allclose(r[n:], back, atol=4e-3), f"{c['name']} does not come back the way it went"
        rows.append(r[:n])
        clips.append({"name": c["name"], "at": at, "row": full, "len": c["len"], "keep": n, "stride": 0})
        at, full = at + n, full + c["len"]
    out = columns(np.concatenate(rows), heads)
    hold_feet(out, clips, heads)
    out = out.astype("<f2")
    (NPC / "bar.bin").write_bytes(out.tobytes())
    (NPC / "bar.json").write_text(json.dumps({"v": 1, "nb": NB, "skeletons": len(heads), "frames": full, "grips": GRIPS, "clips": clips}, separators=(",", ":")))
    print(f"bar.bin: {len(clips)} clips, {full} frames from {at} kept, {out.nbytes / 1e6:.2f} MB")
    # Low's (Quality.barLife 1): only those who sit, a row every eight frames or so. The shader goes between two rows, and
    # the simulation plays them that much slower: a stride below 0 is how many frames a row is (wasm/accra-sim hawk.rs)
    rows, few, at, full = [], [], 0, 0
    wide = out.astype(np.float32)
    for c in clips[:5]:
        assert c["name"].startswith("sit") and c["keep"] * 2 - 2 == c["len"], c
        n = 2 * round(c["len"] / 16)
        for k in range(n // 2 + 1):
            f = k * c["len"] / n
            a, b = c["at"] + int(f), c["at"] + min(int(f) + 1, c["keep"] - 1)
            rows.append(wide[a] + (wide[b] - wide[a]) * (f % 1))
        few.append({"name": c["name"], "at": at, "row": full, "len": n, "keep": n // 2 + 1, "stride": -c["len"] / n})
        at, full = at + n // 2 + 1, full + n
    low = np.array(rows, "<f2")
    (NPC / "bar.low.bin").write_bytes(low.tobytes())
    (NPC / "bar.low.json").write_text(json.dumps({"v": 1, "nb": NB, "skeletons": len(heads), "frames": full, "grips": {}, "clips": few}, separators=(",", ":")))
    print(f"bar.low.bin: {len(few)} clips, {full} rows from {at} kept, {low.nbytes / 1e3:.0f} kB")


main()
