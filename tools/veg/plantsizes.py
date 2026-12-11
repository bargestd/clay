"""Large, medium and small presets for our trees, the way EZ-Tree has them for its own (Kobina, 11 Dec 2026: "let's copy
the ez tree size presets idea, let's make large, medium, small presets for ours too"). Each of our species' presets is
its large (a grown tree, tools/veg/plants/presets/accra_<species>_large.json); this makes its medium and small from
it by the steps EZ-Tree's own ash, oak, pine and aspen take between their sizes:

  the trunk about 0.85 and 0.55 as long, 0.6 and 0.3 as thick; the limbs shorter (0.7 and 0.45, their twigs 0.75 and
  0.55), fewer of them (0.8 and 0.65), a little more upright; a small tree one level of branching less where the large
  has three; more leaf cards on each shoot (1.3 and 1.4), each smaller, but less so than EZ-Tree's (0.8 and 0.65: a
  card is a twig or a compound leaf, and a young tree's leaves are no smaller than an old one's); the root base a
  young tree's: less flare (0.8 and 0.5), lobes standing out less (0.65 and 0.3), fewer surface roots (0.7 and 0.4),
  shorter (0.8 and 0.6).

Only medium and small are written, and only where the playground's Save has not made them the species' own: a file
with "edited": true is left as it is (tools/veg/plants.ts Save). Run again after changing a large.

    python3 tools/veg/plantsizes.py [species ...]     (all accra_*_large.json by default)
"""
import copy, glob, json, os, sys

DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "plants", "presets")

# size: (trunk length, trunk radius, limb length, twig length, children, angle add (deg), level drop, leaf count,
#        leaf size, flare, lobe strength, roots, root length)
STEPS = {
    "medium": (0.85, 0.6, 0.7, 0.75, 0.8, 6, 0, 1.3, 0.8, 0.8, 0.65, 0.7, 0.8),
    "small": (0.55, 0.3, 0.45, 0.55, 0.65, 10, 1, 1.4, 0.65, 0.5, 0.3, 0.4, 0.6),
}


def sized(large, size):
    tl, tr, ll, tw, ch, ang, drop, lc, ls, fl, la, ro, rl = STEPS[size]
    p = copy.deepcopy(large)
    p.pop("edited", None)
    b = p["branch"]
    b["length"]["0"] = round(b["length"]["0"] * tl, 3)
    b["radius"]["0"] = round(b["radius"]["0"] * tr, 3)
    if "1" in b["length"]:
        b["length"]["1"] = round(b["length"]["1"] * ll, 3)
    for k in ("2", "3"):
        if k in b["length"]:
            b["length"][k] = round(b["length"][k] * tw, 3)
    for k in list(b["children"]):
        if k in ("0", "1"):
            b["children"][k] = max(1, round(b["children"][k] * ch))
    for k in list(b["angle"]):
        b["angle"][k] = round(min(110, b["angle"][k] + ang), 2)
    if drop and b["levels"] >= 3:
        b["levels"] -= drop
    # (the clear trunk shortens with the trunk)
    if p.get("trunk", {}).get("clear", 0) > 0:
        p["trunk"]["clear"] = round(p["trunk"]["clear"] * tl, 3)
    lv = p["leaves"]
    lv["count"] = max(1, round(lv["count"] * lc))
    lv["size"] = round(lv["size"] * ls, 3)
    if "foot" in p:
        f = p["foot"]
        f["flare"] = round(f["flare"] * fl, 3)
        f["lobeAmp"] = round(f["lobeAmp"] * la, 3)
        f["roots"] = round(f["roots"] * ro)
        f["rootLen"] = round(f["rootLen"] * rl, 3)
    return p


def main(names):
    larges = sorted(glob.glob(os.path.join(DIR, "accra_*_large.json")))
    for path in larges:
        sp = os.path.basename(path)[len("accra_"):-len("_large.json")]
        if names and sp not in names:
            continue
        large = json.load(open(path))
        for size in STEPS:
            out = os.path.join(DIR, f"accra_{sp}_{size}.json")
            if os.path.exists(out) and json.load(open(out)).get("edited"):
                print(f"{sp} {size}: edited in the playground, left as it is")
                continue
            with open(out, "w") as fh:
                json.dump(sized(large, size), fh, indent=2)
                fh.write("\n")
            print(f"{sp} {size}: written")


if __name__ == "__main__":
    main(sys.argv[1:])
