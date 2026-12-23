"""The street people's fingers (22 Dec 2026: those who drink at the beach bars lifted an open, empty hand).

    uv run --no-project --with numpy python tools/npc/people/fingers.py [--fold]

Adam's street skin has a bone a finger joint (thirty after the rig's eighteen, src/npc/pose.ts FINGER_NAMES' order); the
street pack folded them into the hands, so the game had no fingers to close (src/npc/fingers.ts poses them: the hand
shapes, by the clip). tools/human/wardrobe/street_fingers.mjs wrote what was folded, from Adam's own bake of each body: a
vertex of a hand has the four bones and weights of the body's vertex at that place, to the bit. A cuff's or a sleeve's
vertex is not one of the body's: it stays with the hand it was on.

`put` is what the whole pack run does to each outfit's near and close level (people/adam.py). This, run by itself, does the
same to the packs as they are (their bones and weights alone, in place: the files' sizes and everything else stay) and
gives people.json each body's finger joints and how it holds a glass; `--fold` takes it back: the fingers' weights on their hands again."""
import json
import sys
from pathlib import Path

import numpy as np

NPC = Path(__file__).resolve().parents[3] / "public" / "data" / "v1" / "npc"
SOURCE = NPC / "human" / "dressed" / "fingers"
#: the rig's bones, and its hands (tools/npc/people/rig.py)
NB, HAND = 18, (7, 10)
#: a vertex of fingers.bin
REC = np.dtype([("p", "<f4", 3), ("i", "u1", 4), ("w", "u1", 4)])
#: the levels drawn with four bones: a record's place among an outfit's, and its file
LEVELS = ((0, ".0.bin"), (3, ".c.bin"))

_meta: dict = {}
_at: dict = {}


def meta() -> dict:
    if not _meta:
        _meta.update(json.loads(SOURCE.with_suffix(".json").read_text()))
    return _meta


def rest(body: str) -> list[float]:
    """a body's thirty finger joints in the street rest, 3 a joint (people.json fingers.rest)"""
    j = meta()["variants"][body]["joints"]
    assert len(j) == 3 * (NB + 30), body
    return j[3 * NB:]


def holds(skel: dict[str, int], n: int) -> list[dict]:
    """how each of the `n` skeletons' right hand holds a glass and a bottle through each drinking motion (people.json
    fingers.holds: tools/human/wardrobe/street_holds.mjs), by the skeleton (`skel`: a body's)"""
    out = []
    for name, by in json.loads((SOURCE.parent / "holds.json").read_text())["holds"].items():
        row: list = [None] * n
        for body, h in by.items():
            row[skel[body]] = h
        out.append({"name": name, "by": row})
    return out


def _hand(body: str) -> tuple[dict, np.ndarray]:
    if body not in _at:
        v = meta()["variants"][body]
        h = np.frombuffer(SOURCE.with_suffix(".bin").read_bytes(), REC, v["count"], v["at"])
        _at[body] = ({x.tobytes(): k for k, x in enumerate(h["p"])}, h)
    return _at[body]


def put(body: str, p: np.ndarray, si: np.ndarray, sw: np.ndarray) -> int:
    """a level's vertices of the hands on their fingers' bones (`si`, `sw` in place), by where each is; how many"""
    at, h = _hand(body)
    p = np.ascontiguousarray(p, "<f4")
    n = 0
    for k in np.flatnonzero((np.isin(si, HAND) & (sw > 0)).any(1)):
        j = at.get(p[k].tobytes())
        if j is not None:
            si[k], sw[k] = h["i"][j], h["w"][j]
            n += 1
    return n


def fold(si: np.ndarray, sw: np.ndarray) -> int:
    """the fingers' weights on their hands again"""
    on = np.flatnonzero(((si >= NB) & (sw > 0)).any(1))
    for k in on:
        to: dict = {}
        for b, w in zip(si[k], sw[k]):
            if w:
                b = HAND[(int(b) - NB) // 15] if b >= NB else int(b)
                to[b] = to.get(b, 0) + int(w)
        have = sorted(to.items(), key=lambda x: -x[1]) + [(0, 0)] * 4
        si[k], sw[k] = [b for b, _ in have[:4]], [w for _, w in have[:4]]
    return len(on)


def main() -> None:
    back = "--fold" in sys.argv
    ix = json.loads((NPC / "humans" / "index.json").read_text())
    people = json.loads((NPC / "people.json").read_text())
    done: dict = {}
    for o in ix["outfits"]:
        for lk, ext in LEVELS:
            if len(o["lods"]) <= lk:
                continue
            L, f = o["lods"][lk], NPC / "humans" / (o["file"] + ext)
            b = bytearray(f.read_bytes())
            n, v = L["nv"], L["v"]
            # (the planes, pack_models.py: the place, the hair's or skirt's word, the normal, the bones, their weights)
            p = np.frombuffer(b, "<f4", 3 * n, v).reshape(-1, 3)
            si = np.frombuffer(b, "u1", 4 * n, v + 17 * n).reshape(-1, 4)
            sw = np.frombuffer(b, "u1", 4 * n, v + 21 * n).reshape(-1, 4)
            assert (sw.sum(1) == 255).all(), f"{f.name}: weights that are not of 255"
            k = fold(si, sw) if back else put(o["body"], p, si, sw)
            assert (sw.sum(1) == 255).all() and int(si.max()) < NB + 30, f.name
            f.write_bytes(b)
            done.setdefault((o["body"], ext), set()).add(k)
    # (each body's joints beside the other skeletons': the hand shapes are made on them, src/npc/fingers.ts)
    for body, b in ix["bodies"].items():
        people["fingers"]["rest"][b["skel"]] = None if back else [round(float(x), 5) for x in rest(body)]
    people["fingers"].pop("holds", None)
    if not back:
        people["fingers"]["holds"] = holds({body: b["skel"] for body, b in ix["bodies"].items()}, len(people["fingers"]["rest"]))
    (NPC / "people.json").write_text(json.dumps(people, separators=(",", ":")))
    for (body, ext), ks in done.items():
        print(f"{body}{ext}: {', '.join(str(k) for k in sorted(ks))} vertices {'back on the hands' if back else 'on fingers'} an outfit")


if __name__ == "__main__":
    main()
