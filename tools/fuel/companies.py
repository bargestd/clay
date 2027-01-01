"""What the city calls a fuel company (Kobina, 1 Jan 2027: every one of them a name of our own; the twelve: src/fuel/names.ts, docs/research/fuel-stations/README.md). Used where
names come from the map: the places' names (pipeline/accra_pipeline/names.py), the buildings' (tools/hero/name_index.py). Streets keep theirs: Puma Avenue is a street, not a company.

  cd pipeline && uv run python ../tools/fuel/companies.py      public/data/v1/names.json as it stands, its points called by the city's names (in place; what the stage writes too)
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ALIKE = [
    (r"goil", "BoilMax"), (r"total ?energies", "Subtotal"), (r"shell", "Snail"), (r"star ?oil", "One Star"), (r"puma(?: energy)?", "Bush Cat"), (r"allied oil|allied(?= (?:fuel|filling))", "Allegedly"),
    (r"frimps(?: oil)?", "Skimps"), (r"petrosol", "Petrosorry"), (r"zen petroleum|zen", "Zzzen"), (r"top oil", "Top Up"), (r"lucky oil", "Good Luck"), (r"engen", "Gulp"), (r"mobil", "Subtotal"),
]
COMPANIES = {to for _, to in ALIKE}
# ("Total" alone is a word: only as all of a name, or the last of one, as the stops have it: "Baatsona Total")
TOTAL = re.compile(r"(?:^|(?<=\s))total$", re.I)
ANY = re.compile(r"\b(?:" + "|".join(p for p, _ in ALIKE) + r")\b", re.I)


def in_the_city(name: str) -> str:
    """a name of the map with the company in it called as the city calls it"""
    for p, to in ALIKE:
        name = re.sub(rf"\b(?:{p})\b", to, name, flags=re.I)
    return TOTAL.sub("Subtotal", name)


def is_fuel(name: str) -> bool:
    return bool(ANY.search(name) or TOTAL.search(name))


if __name__ == "__main__":
    f = ROOT / "public/data/v1/names.json"
    d = json.loads(f.read_text())
    was = [p[0] for p in d["pts"]]
    for p in d["pts"]:
        p[0] = in_the_city(p[0])
    said = [f"{a} -> {p[0]}" for a, p in zip(was, d["pts"]) if a != p[0]]
    f.write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(said)} names: " + "; ".join(said), file=sys.stdout)
