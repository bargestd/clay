"""The people's clips, gathered from what baked them and packed once into the clips' store (wasm/accra-clips: each clip
its parts, each part once, the other bodies worked out at load). Since 25 Dec 2026; before it the rows of every body lay
in people.bin (5 MB of its 5.6), bar.bin and bar.low.bin, the player's in moves.bin, rage.bin and mocap.bin: the last three
are what their bakes write in public/data/v1/npc/src now, for this to read; the others are gone.

    cd pipeline && uv run python ../tools/npc/clips.py [street|game|kit ...] [--dry]       (none named: all three)

    clips.bin, clips.json            the street's and the bars': Mixamo's walks and reactions (mixamo_bake.mjs), the load
                                     walks (gait_bake.mjs), the standing (stand_bake.mjs), the bars'
                                     (mocap/bake.mjs --set=bar), the seated and their legs (seat_bake.mjs), calls and
                                     texting (hands_bake.mjs); every body's rest joints
    clips.game.bin, clips.game.json  the player's own: moves_bake.mjs, rage_bake.mjs, for the water water_bake.mjs and, for
                                     fists, clubs and guns, hands_bake.mjs
    clips.kit.bin, clips.kit.json    the moves kit's (mocap/bake.mjs: crouching, climbing, vaults)
    own (not with the rest)          public/people/own/clips.*: the people a project places (mocap/bake.mjs --set=own)

The .json holds what is told by name (in the .bin's order): how a clip was made, how far a one-off turns, its path, which
hands hold something. Each needs the ones before it only for the bodies' joints: run it again after pack_models.py
--people has changed a body.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pack_models as pm  # noqa: E402
from people import rig  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
NPC, BAKED, WORK = ROOT / "public/data/v1/npc", ROOT / "tools/npc/mocap/baked", ROOT / "pipeline/cache/npc/clips"
NB = rig.NB
#: the rig's right hand in the rest pose: its way to the fingers and its palm's normal (pack_models.hand_frame of the
#: first built person, m_tee, 25 Dec 2026)
PALM = (np.array([-0.06557896978312604, -0.9902424437252029, 0.12296056834336122]), np.array([0.9881119380811847, -0.08161542981125389, -0.1302832277699995]))
#: the sets (a bit each in Quality's reading, src/npc/clips.ts): the street's, those who sit, the bars' other motions
STREET, SEATS, BARS = 0, 1, 2
#: which hands hold something in the bars' (src/npc/fingers.ts): 2 the right one, 4 a drink of the person's own, 8 in the
#: second drinking motion
BAR_GRIPS = {"drink": 6, "drinkF": 14}
SIPS = 4096
#: who sits so and on what, as the file has it (accra-clips store.rs WHO, ON)
WHO, ON = {"any": 0, "m": 1, "w": 2, "o": 3}, {"chair": 0, "back": 1, "table": 2, "ground": 3}
#: standing motions that do for the seated as well (`busy`: only for those the simulation gives a glass or a phone to)
SAT = [
    {"name": "sitDrink", "of": "drink", "who": "any", "on": "chair", "legs": ["flat", "ahead", "one", "close"], "back": 6, "busy": True},
    {"name": "sitDrinkF", "of": "drinkF", "who": "any", "on": "chair", "legs": ["close", "over", "ankles", "flat"], "back": 6, "busy": True},
    {"name": "sitPhone", "of": "phone", "who": "any", "on": "chair", "legs": ["flat", "ankles", "overR", "close"], "back": 8, "prop": True, "busy": True, "rest": "L"},
]
#: told or laughed at: only for one with company (accra-clips store.rs WITH, a bit among the legs')
TOLD, WITH = ("sitTalk", "sitTell", "sitLaugh"), 1 << 23
#: the left hand lies on the thigh (store.rs RESTS)
RESTS = 1 << 22
#: where a hand that has nothing to do lies: its wrist from the middle of the hip joints, on the thigh (out, up, ahead)
REST = (0.12, 0.115, 0.22)


def floats(path: Path, dt: str = "<f4") -> np.ndarray:
    return np.frombuffer(path.read_bytes(), dt).reshape(-1, NB * 12).astype(np.float32)


def bodies() -> list:
    """every body's rest joints by the pack's own number (people.json's skeletons)"""
    from people import lowpoly
    meta = json.loads((NPC / "people.json").read_text())
    out: list = [None] * meta["skeletons"]
    out[0] = np.asarray(rig.HEAD, float)
    by = {v["name"]: v["skel"] for v in meta["variants"] if v.get("skel")}
    for spec, _, h in lowpoly.variants():
        out[by[spec["name"]]] = np.asarray(h, float)
    for b in json.loads((NPC / "humans/index.json").read_text())["bodies"].values():
        out[b["skel"]] = np.asarray(b["joints"], float).reshape(-1, 3)
    missing = [k for k, h in enumerate(out) if h is None]
    assert not missing, f"skeletons {missing} have no joints"
    return [h[:NB].tolist() for h in out]


#: standing motions whose captures twitch: a forearm that turns on the spot by 90 to 135 degrees from one frame to the next
TWITCHY = ("idleHip", "idleCrossed")


def steadied(rows: np.ndarray, side: str) -> np.ndarray:
    """a loop's forearm (and the hand with it) turned about its own length as the middle of the frames about each has it,
    smoothed: where the elbow and the wrist are, and how the hand is bent, stay as they are"""
    f = rows.reshape(len(rows), NB, 3, 4).astype(np.float64)
    u, a, h = (rig.B[n + side] for n in ("upperArm", "forearm", "hand"))
    head = [np.append(np.asarray(rig.HEAD[b], float), 1) for b in range(NB)]
    along0 = head[h][:3] - head[a][:3]
    along0 /= np.linalg.norm(along0)
    ref = np.cross(along0, [0.0, 0.0, 1.0])
    ref /= np.linalg.norm(ref)
    elbow, wrist = f[:, a] @ head[a], f[:, h] @ head[h]
    d = wrist - elbow
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    was = np.zeros(len(f))
    for i in range(len(f)):
        # (the upper arm's own turn carried over the elbow's bend, and how far the forearm is turned from that)
        d0, x0, x1 = f[i, u, :, :3] @ along0, f[i, u, :, :3] @ ref, f[i, a, :, :3] @ ref
        ax, co = np.cross(d0, d[i]), float(d0 @ d[i])
        x0 = x0 * co + np.cross(ax, x0) + ax * (ax @ x0) / (1 + co)
        was[i] = np.arctan2(np.cross(x0, x1) @ d[i], x0 @ x1)
    was = np.unwrap(was)
    round_ = lambda k: np.stack([np.roll(was if k is None else k, -j) for j in range(-9, 10)])
    mid = np.median(round_(None), axis=0)
    w = np.exp(-np.arange(-9, 10) ** 2 / 24.0)
    by = (round_(mid) * w[:, None]).sum(0) / w.sum() - was
    for i in range(len(f)):
        k = np.array([[0, -d[i, 2], d[i, 1]], [d[i, 2], 0, -d[i, 0]], [-d[i, 1], d[i, 0], 0]])
        t = np.eye(3) + np.sin(by[i]) * k + (1 - np.cos(by[i])) * k @ k
        for b in (a, h):
            f[i, b] = t @ f[i, b]
            f[i, b, :, 3] += elbow[i] - t @ elbow[i]
    return f.reshape(len(rows), NB * 12).astype(np.float32)


def street(heads: list) -> tuple[list, list, dict, list]:
    """the street's clips in the simulation's order (ped.rs C_*), each from the first of its makers that has it"""
    made = []
    for name, kind in (("mixamo", "mixamo"), ("gait", "gait"), ("stand", "spiderbench")):
        j = NPC / "src" / f"{name}.json"
        if j.exists():
            made.append((kind, {c["name"]: c for c in json.loads(j.read_text())["clips"]}, floats(NPC / "src" / f"{name}.bin")))
    clips, rows, at = [], [], 0
    for name in pm.CLIPS:
        kind, k, data = next((kind, by[name], data) for kind, by, data in made if name in by)
        rows.append(data[k["row"]:k["row"] + k["len"]])
        if name in TWITCHY:
            rows[-1] = steadied(steadied(rows[-1], "L"), "R")
        stride = round(float(k.get("stride", 0)), 4)
        clips.append({"name": name, "row": at, "len": k["len"], "stride": stride, "set": STREET, "made": kind,
                      "loop": kind != "mixamo" or k["kind"] == "loop", "kind": k.get("kind", "loop") if kind == "mixamo" else "loop",
                      **({"turn": k["turn"]} if "turn" in k else {}), **({"planted": True} if kind == "spiderbench" else {}),
                      **({"prop": True} if name in pm.PHONE_CLIPS else {})})
        at += k["len"]
    d, n = PALM
    flip = np.array([-1.0, 1.0, 1.0])
    palms = {"handR": (d, n), "handL": (d * flip, n * flip)}
    out = pm.grip_phones(np.concatenate(rows), clips, palms)
    rows = [out]
    j = json.loads((BAKED / "bar.json").read_text())
    data = floats(BAKED / "bar.bin", "<f4" if j.get("float") else "<f2")
    for c in j["clips"]:
        if c["name"].startswith("sit"):
            continue                                            # (seat_bake.mjs has them now, their legs apart)
        rows.append(data[c["row"]:c["row"] + c["len"]])
        clips.append({"name": c["name"], "row": at, "len": c["len"], "stride": 0, "set": BARS, "made": "rocketbox", "kind": "loop", "loop": True, "src": c.get("src"), **({"bits": SIPS} if c["name"] in BAR_GRIPS else {})})
        at += c["len"]
    grips = {**pm.GRIP_CLIPS, **BAR_GRIPS}
    # ---- those who sit (seat_bake.mjs): the upper body, and which legs may be under it
    j, data = json.loads((NPC / "src/seat.json").read_text()), floats(NPC / "src/seat.bin")
    pose = {p["name"]: k for k, p in enumerate(j["legs"])}
    legs = [v for p in j["legs"] for v in (int(p["ground"]), int(p["narrow"]), p["from"], 0, *p["feet"][0], *p["feet"][1])]

    def seated(c: dict, frames: np.ndarray, made: str) -> None:
        nonlocal at
        rows.append(frames)
        clips.append({"name": c["name"], "row": at, "len": len(frames), "stride": 0, "set": SEATS, "made": made, "kind": "loop", "loop": True, "seated": True, "src": c.get("src"),
                      "bits": WHO[c["who"]] << 4 | ON[c["on"]] << 6 | (256 if c.get("music") else 0) | (512 if c.get("few") else 0) | (1024 if c.get("low") else 0) | (2048 if c.get("busy") else 0) | (SIPS if c.get("of") in BAR_GRIPS else 0) | leans(frames) << 14 | (0 if c["on"] not in ("chair", "back") else (HANGS if hangs(frames, heads) else 0) | (0 if c.get("busy") else REACH[reaches(frames, heads)])),
                      "legs": sum(1 << pose[n] for n in c["legs"]) | (WITH if c["name"] in TOLD else 0) | (RESTS if c.get("rest") else 0), **({"prop": True} if c.get("prop") else {}), "sits": {"who": c["who"], "on": c["on"], "legs": c["legs"]}})
        at += len(frames)

    for c in j["clips"]:
        seated(c, data[c["row"]:c["row"] + c["len"]], "mixamo" if c["src"].startswith("Mixamo") else "rocketbox")
    # ---- calls and texting (hands_bake.mjs), after all the others, whose places in the list the simulation knows by number
    j, data = json.loads((NPC / "src/calls.json").read_text()), floats(NPC / "src/calls.bin")
    more_at = at
    more = [{**c, "row": at + c["row"], "set": STREET, "made": "mixamo", "loop": True} for c in j["clips"]]
    held = pm.grip_phones(data, [{**c} for c in j["clips"] if "looks" in c], palms, {c["name"]: c["looks"] for c in j["clips"] if "looks" in c})

    # (a standing motion sat down: its hips held still and level, or tipped back a little, all else as it is. Its trunk and
    # its arms are the parts the store has already)
    every = np.concatenate(rows)
    like = next(every[q["row"]] for q in clips if q["name"] == "sitWait")
    for c in SAT:
        k = next(q for q in clips if q["name"] == c["of"])
        seated({**c, "src": f"{c['of']}, sat down"}, sat(every[k["row"]:k["row"] + k["len"]], c.get("back", 0), c.get("rest"), like), k["made"])
        if c["of"] in grips:
            grips[c["name"]] = grips[c["of"]]
    for c in more:
        c["row"] += at - more_at
        grips[c["name"]] = 1 if c.get("left") else 2
    return clips + more, [*rows, held], grips, legs


def sat(rows: np.ndarray, back: float, rest: str | None = None, like: np.ndarray | None = None) -> np.ndarray:
    """a standing motion's frames with the hip joints at their place at rest: the hips' own turn and sway taken out of all of it,
    the whole tipped `back` degrees; the legs straight down (they are not used: accra-clips seat.rs).
    `rest`: that arm has nothing to do and lies on the thigh, turned as in `like`, a frame of one who sits so (the free hand
    of who stands with a phone hung in the air over the table, 25 Dec 2026)"""
    f = rows.reshape(len(rows), NB, 3, 4).astype(np.float64)
    a, h = np.radians(back), rig.HEAD
    tip = np.array([[1, 0, 0], [0, np.cos(a), np.sin(a)], [0, -np.sin(a), np.cos(a)]])
    mid = (np.asarray(h[rig.B["thighL"]], float) + np.asarray(h[rig.B["thighR"]], float)) / 2
    out = np.zeros_like(f)
    for i in range(len(f)):
        back_to = tip @ f[i, 0, :, :3].T
        out[i, :, :, :3] = np.einsum("ij,bjk->bik", back_to, f[i, :, :, :3])
        out[i, :, :, 3] = np.einsum("ij,bj->bi", back_to, f[i, :, :, 3] - f[i, 0, :, 3])
        out[i, :, :, 3] += mid - tip @ mid
        for b in ("thighL", "shinL", "footL", "thighR", "shinR", "footR"):
            out[i, rig.B[b]] = np.eye(3, 4)
    if rest:
        s, side = like.reshape(NB, 3, 4).astype(np.float64), 1 if rest == "L" else -1
        A, F, H = (rig.B[b + rest] for b in ("upperArm", "forearm", "hand"))
        at = lambda m, b: m[:, :3] @ h[b] + m[:, 3]
        near = lambda a, b: about(a / np.linalg.norm(a), b / np.linalg.norm(b))
        for i in range(len(f)):
            sh, to = at(out[i, A], A), mid + np.array(REST) * [side, 1, 1]
            up, low = np.linalg.norm(np.subtract(h[F], h[A])), np.linalg.norm(np.subtract(h[H], h[F]))
            d = to - sh
            L = min(np.linalg.norm(d), (up + low) * 0.995)
            u = d / np.linalg.norm(d)
            # (the elbow out and back, as in `like`)
            pole = at(s[F], F) - at(s[A], A)
            pole -= u * (pole @ u)
            pole /= np.linalg.norm(pole)
            x = (up * up - low * low + L * L) / (2 * L)
            el = sh + u * x + pole * np.sqrt(max(up * up - x * x, 0))
            wr = sh + u * L
            for b, a0, a1, p0, p1 in ((A, s[A][:, :3] @ np.subtract(h[F], h[A]), el - sh, h[A], sh), (F, s[F][:, :3] @ np.subtract(h[H], h[F]), wr - el, h[F], el)):
                r = near(a0, a1) @ s[b][:, :3]
                out[i, b, :, :3], out[i, b, :, 3] = r, p1 - r @ np.asarray(p0, float)
            r = s[H][:, :3]
            out[i, H, :, :3], out[i, H, :, 3] = r, wr - r @ np.asarray(h[H], float)
    return out.reshape(len(rows), NB * 12).astype(np.float32)


def about(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """the least turn that takes the direction `a` to `b`"""
    v, c = np.cross(a, b), float(a @ b)
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


#: how far behind the hip joints the shoulders of who sits so go (m, accra-clips seat.rs BEHIND: the four a clip can say)
BEHIND = (0.14, 0.19, 0.23, 0.26)


def leans(rows: np.ndarray) -> int:
    """which of BEHIND a seated motion's back reaches at most: from the chest's and the neck's joints, with what is behind each on
    Adam's ten bodies in their clothes (to 2 cm of the meshes' own, measured 25 Dec 2026)"""
    f, h = rows.reshape(len(rows), NB, 3, 4), [np.append(np.asarray(q, float), 1) for q in rig.HEAD]
    mid = (h[rig.B["thighL"]][2] + h[rig.B["thighR"]][2]) / 2
    far = max(float((mid - f[:, rig.B[b], 2] @ h[rig.B[b]]).max()) + more for b, more in (("chest", 0.12), ("neck", 0.13)))
    return next((k for k, v in enumerate(BEHIND) if far <= v + 0.012), len(BEHIND) - 1)


#: accra-clips store.rs F_HANGS; a seated one's reach (F_REACH, two bits), up to each of these (m; the last: further)
HANGS, REACH = 2, (0, 1024, 8192, 9216)
REACHES = (0.41, 0.48, 0.57)


def limbs(rows: np.ndarray, head: list) -> list:
    """the trunk's and the arms' lines of a seated motion on a body, from the middle of its hip joints, and how thick each is"""
    f = rows.reshape(len(rows), NB, 3, 4)[:, :, :, :3].astype(np.float64)
    h, p = [np.asarray(q, float) for q in head], [np.zeros((len(f), 3)) for _ in range(NB)]
    for b in range(1, NB):
        a = rig.PARENT[b]
        p[b] = p[a] + f[:, a] @ (h[b] - h[a])
    hip = (p[rig.B["thighL"]] + p[rig.B["thighR"]]) / 2
    p = [q - hip for q in p]
    out = [(p[rig.B["chest"]], p[rig.B["neck"]], 0.10), (p[rig.B["neck"]], p[rig.B["head"]], 0.09)]
    for side in "LR":
        up, fore, hand = (rig.B[n + side] for n in ("upperArm", "forearm", "hand"))
        out += [(p[up], p[fore], 0.05), (p[fore], p[hand], 0.04), (p[hand], p[hand] + f[:, hand] @ np.array([0, -0.17, 0]), 0.03)]
    return out


def hangs(rows: np.ndarray, heads: list) -> bool:
    """whether an arm of who sits so comes down through the arm of a chair, or outside it (the plastic one's, tools/trade/market/hard.py
    `chair`: 25 to 27 cm from its middle, 14 to 17 cm over the hip joints), on a woman and on two men: such a one is given other seats"""
    for s in (5, 10, 11):
        for u, v, _ in limbs(rows, heads[s])[2:]:
            for q in range(12):
                a, b = u + (v - u) * q / 12, u + (v - u) * (q + 1) / 12
                top = 0.135 + 0.03 * (0.255 - a[:, 2]) / 0.44
                if ((a[:, 2] < 0.27) & (a[:, 2] > -0.2) & ((a[:, 1] - top) * (b[:, 1] - top) <= 0) & (abs(a[:, 0]) > 0.265)).any():
                    return True
    return False


def reaches(rows: np.ndarray, heads: list) -> int:
    """how far ahead of the hip joints the trunk or an arm of who sits so ever is at the height of a table's top (the bars' and the
    stalls': 11 to 26 cm over them), on the same three: which of REACHES. They leaned into the nearest tables, 30 to 40 cm off"""
    far = 0.0
    for s in (5, 10, 11):
        for u, v, thick in limbs(rows, heads[s]):
            for q in range(25):
                p = u + (v - u) * q / 24
                at = (abs(p[:, 1:2] - np.array([0.115, 0.15, 0.21, 0.25])) < 0.025).any(1)
                far = max(far, float((p[at, 2] + thick).max(initial=0.0)))
    return next((k for k, r in enumerate(REACHES) if far <= r), 3)


def pack(name: str, clips: list, rows: list, heads: list, dry: bool, more: dict, legs: list = ()) -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    src, raw = WORK / f"{name}.json", WORK / f"{name}.f32"
    src.write_text(json.dumps({"heads": heads, "legs": list(legs), "clips": clips}))
    raw.write_bytes(np.concatenate(rows).astype("<f4").tobytes())
    out = WORK / f"{name}.bin" if dry else NPC / f"{name}.bin"
    crate = ROOT / "wasm/accra-clips"
    subprocess.run(["nice", "-n", "15", "cargo", "run", "-q", "--release", "-j", "4", "--features", "pack", "--example", "pack", "--", str(src), str(raw), str(out)], cwd=crate, check=True)
    told = [{k: v for k, v in c.items() if k not in ("row", "loop", "set", "planted", "prop", "left", "loose", "looks", "seated", "bits", "legs") and v is not None} for c in clips]
    (WORK if dry else NPC).joinpath(f"{name}.json").write_text(json.dumps({"v": 1, "nb": NB, "fps": 30, **more, "clips": told}, separators=(",", ":")))
    print(f"{out}: {out.stat().st_size:,} bytes")


def own(dry: bool) -> None:
    """the motions of the people a project places (mocap/bake.mjs --set=own: only what may be passed on with a game), with
    the rig's joints beside them as src/human/rig/clips.ts reads them: public/people/own (tools/human/ownpack.mjs)"""
    global NPC
    NPC = ROOT / "public/people/own"
    NPC.mkdir(parents=True, exist_ok=True)
    j, data = json.loads((BAKED / "own.json").read_text()), floats(BAKED / "own.bin", "<f2")
    clips = [{"name": c["name"], "row": c["row"], "len": c["len"], "stride": c["stride"], "set": 0, "made": "rocketbox" if "Rocketbox" in c["src"] else "cmu", "kind": "loop", "loop": True, "src": c["src"]} for c in j["clips"]]
    head = np.asarray(rig.HEAD, float)[:NB].tolist()
    pack("clips", clips, [data[c["row"]:c["row"] + c["len"]] for c in clips], [head], dry, {"grips": {}, "legs": []})
    (NPC / "people.json").write_text(json.dumps({"nb": NB, "bones": [{"head": h} for h in head]}))


def main() -> None:
    want = [a for a in sys.argv[1:] if not a.startswith("--")] or ["street", "game", "kit"]
    dry = "--dry" in sys.argv
    if len(want) > 1:
        # (each by itself, side by side)
        done = [subprocess.Popen([sys.executable, __file__, w, *(a for a in sys.argv[1:] if a.startswith("--"))]) for w in want]
        sys.exit(max(p.wait() for p in done))
    if want == ["own"]:
        own(dry)
        return
    heads = bodies()
    if "street" in want:
        clips, rows, grips, legs = street(heads)
        pack("clips", clips, rows, heads, dry, {"grips": grips, "legs": [p["name"] for p in json.loads((NPC / "src/seat.json").read_text())["legs"]]}, legs)
    # (the player's: the rig's joints alone; the bodies are clips.bin's)
    for name, files in (("game", ("rage", "moves", "water", "hands")), ("kit", ("mocap",))):
        if name not in want:
            continue
        clips, rows, at = [], [], 0
        for f in files:
            at0 = NPC / "src"
            j = json.loads((at0 / f"{f}.json").read_text())
            size = (at0 / f"{f}.bin").stat().st_size // (sum(c["len"] for c in j["clips"]) * NB * 12)
            data = floats(at0 / f"{f}.bin", {4: "<f4", 2: "<f2"}[size])
            for c in j["clips"]:
                rows.append(data[c["row"]:c["row"] + c["len"]])
                clips.append({**c, "row": at, "set": 0, "from": f, "made": c.get("made") or ("mocap" if f == "mocap" else "mixamo"), "loop": c["kind"] == "loop"})
                at += c["len"]
        pack(f"clips.{name}", clips, rows, heads[:1], dry, {})


if __name__ == "__main__":
    main()
