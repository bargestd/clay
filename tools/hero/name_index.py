"""Searchable names of the authored buildings (Fly-to, src/ui/menu.ts "Building"): every named spec in
src/hero/areas/*.ts (not the generic ones: "House", "Office block", descriptions in brackets) and every hand-built model
of tools/hero/landmark_registry.py that is not already a landmark in public/data/v1/landmarks.json; positions from the
pipeline's buildings (the spec's footprint centroid) or the model's anchor. Annexes, podiums and wings fold into their
building ("Stanbic Heights annex" -> "Stanbic Heights").

  cd pipeline && uv run python ../tools/hero/name_index.py       -> src/hero/names.gen.ts
"""
from __future__ import annotations

import glob
import json
import pickle
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools/hero"))
from landmark_registry import MODELS  # noqa: E402

SRC = {0: "w", 1: "r", 2: "ob", 3: "p"}
GENERIC = re.compile(r"^(house|houses|annex|lodge|store|office block|office villa|apartment block|airport car-park shade|"
                     r"cargo village (shed|block|office|offices)|cargo terminal block|airport warehouse|airport cargo shed|"
                     r"opeibea block|liberation rd residential slab|tower under construction|residential tower|"
                     r"construction site|dark glass tower|bypass frontage block|house by)\b", re.I)
PART = re.compile(r"\s+(annex|podium|wing|canopy|shop and food court)$", re.I)     # always folds into its building


def bars() -> dict[str, tuple[float, float, float]]:
    """the beaches' bars by the names on their boards (blender/sites/beach-bars.json), as "Golden Hour, Labadi Beach"."""
    out = {}
    for b in json.load(open(ROOT / "blender/sites/beach-bars.json"))["bars"]:
        if b["name"] != "KIOSK":
            ring = b["outline"]
            n = re.sub(r"'S\b", "'s", b["name"].title()).replace(" Of The ", " of the ").replace(" The ", " the ")
            out[f"{n}, {b['site'].title()} Beach"] = (sum(q[0] for q in ring) / len(ring), sum(q[1] for q in ring) / len(ring), 1.0)
    return out


def main() -> None:
    pairs = []
    for f in sorted(glob.glob(str(ROOT / "src/hero/areas/*.ts"))):
        s = open(f).read()
        for m in re.finditer(r"id: '([^']+)', name: '((?:[^'\\]|\\.)*)'", s):
            pairs.append((m.group(1), m.group(2).replace("\\'", "'")))
        for m in re.finditer(r"\b(\w+)\('([^']+)', '((?:[^'\\]|\\.)*)'", s):
            if m.group(1) not in ("SKIP", "skip"):
                pairs.append((m.group(2), m.group(3).replace("\\'", "'")))
        # [id, name, storeys(, more fields)] tables (n4Legon.ts CAMPUS, legonHill.ts HILL, accraAcademy.ts CAMPUS)
        for m in re.finditer(r"\['([^']+)', '((?:[^'\\]|\\.)+)', \d+(?:, [^\]]*)?\]", s):
            pairs.append((m.group(1), m.group(2).replace("\\'", "'")))
    bt = pickle.load(open(ROOT / "pipeline/cache/stage/buildings_t.pkl", "rb"))["buildings"]
    pos = {SRC[b["src"]] + str(b["key"]): (float(b["cx"]), float(b["cy"]), float(b["poly"].area)) for b in bt if b["src"] != 2}
    names: dict[str, tuple[float, float, float]] = {}
    for bid, name in pairs:
        # descriptions ("car park in front of ...", a skip's "... duplicate") are not names; a skipped footprint with a
        # real name (drawn by a landmark model, accraAcademy.ts) keeps it
        if not name or GENERIC.match(name) or "(" in name or name[:1].islower() or name.endswith(" duplicate"):
            continue
        base = name.split(",")[0].strip()                       # "The Signature, south-east tower" -> "The Signature"
        short = PART.sub("", base).strip()
        if short != base:
            # "Ibis Styles annex" -> "Ibis Styles Accra Airport": the building whose name it starts
            full = [n2.split(",")[0].strip() for _, n2 in pairs if n2.startswith(short + " ") and not PART.search(n2.split(",")[0])]
            base = full[0] if full else short
        elif base.endswith(" tower") and any(n2 == base[:-6] for _, n2 in pairs):
            base = base[:-6]                                     # "Nester Square tower" -> "Nester Square"
        if bid.startswith("ob@"):
            x, y = (float(v) for v in bid[3:].split(","))
            a = 1.0
        elif bid in pos:
            x, y, a = pos[bid]
        else:
            continue
        if base not in names or a > names[base][2]:
            names[base] = (x, y, a)
    known = {l["name"] for l in json.load(open(ROOT / "public/data/v1/landmarks.json"))}
    lm_ids = {l["id"] for l in json.load(open(ROOT / "public/data/v1/landmarks.json"))}
    gen = (ROOT / "src/hero/landmarks.gen.ts").read_text()
    for mid, m in MODELS.items():
        if m["site"] in lm_ids or mid not in gen:
            continue
        s = json.load(open(ROOT / "blender/sites" / f"{m['site']}.json"))
        names.setdefault(m["name"], (s["anchor"][0], s["anchor"][1], 1e9))
    names.update(bars())
    # the fuel stations (src/fuel/stations.gen.ts) whose name says more than the brand ("Dansoman Goil", "TotalEnergies
    # Adabraka"): a bare "Shell" or "Goil" would find one of many
    plain = {"goil", "shell", "total", "totalenergies", "star", "oil", "puma", "energy", "energies", "fuel", "filling", "station",
             "service", "services", "petroleum", "gas", "and", "&", "ltd", "limited", "co", "company", "ghana", "the", "of"}
    fuel = ROOT / "src/fuel/stations.gen.ts"
    if fuel.exists():
        for line in fuel.read_text().splitlines():
            line = line.strip().rstrip(",")
            if not line.startswith("{"):
                continue
            r = json.loads(line)
            n = (r.get("n") or "").strip()
            if n and any(w not in plain for w in re.findall(r"[a-z0-9&]+", n.lower())):
                names.setdefault(n, (r["x"], r["y"], 1.0))
    rows = [{"n": n, "x": round(x, 1), "y": round(y, 1)} for n, (x, y, _) in sorted(names.items()) if n not in known]
    out = ROOT / "src/hero/names.gen.ts"
    out.write_text("// Generated by tools/hero/name_index.py: names of the authored buildings and hand-built models, for the\n"
                   "// Fly-to search (src/ui/menu.ts). Do not edit by hand.\n"
                   "export const HERO_NAMES: { n: string; x: number; y: number }[] = " + json.dumps(rows, indent=0, ensure_ascii=False) + ";\n")
    print(f"{len(rows)} names -> {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
