"""The licence gate (PROMPT.md §2.3, §15): every file in the pack names its sources, and every source has a line in
ATTRIBUTION.md and a record in tools/human/sources.json.

    node tools/py.mjs tools/human/licences.py

Reads the "files" maps ({path: {"sources": [ids]}}) of the pack's manifests (human.json, face.json, expressions.json) and of
tools/human/pack-files.json (the files whose tools write no manifest). Prints one line per file and fails on a file
with no entry, an entry with no source, or a source that ATTRIBUTION.md or sources.json doesn't know.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PACK = ROOT / "public" / "data" / "v1" / "npc" / "human"
ATTR = (ROOT / "ATTRIBUTION.md").read_text()
SOURCES = json.loads((ROOT / "tools" / "human" / "sources.json").read_text())["sources"]

MANIFESTS = ["human.json", "face.json", "expressions.json", "wrinkles.json", "skin.json", "lips.json"]
# first-party: no download and no one else's licence, so no record in sources.json (a line in ATTRIBUTION.md still)
FIRST_PARTY = {"adam", "clay-hair"}
listed: dict[str, dict] = {}
for src in [PACK / m for m in MANIFESTS if (PACK / m).exists()] + [ROOT / "tools" / "human" / "pack-files.json"]:
    for rel, entry in json.loads(src.read_text()).get("files", {}).items():
        have = listed.setdefault(rel, {"sources": []})["sources"]
        have += [x for x in entry.get("sources", []) if x not in have]
bad = 0
for p in sorted(q for q in PACK.rglob("*") if q.is_file()):
    rel = p.relative_to(PACK).as_posix()
    if rel in MANIFESTS and rel not in listed:
        continue  # a manifest names the sources of what it lists
    srcs = listed.get(rel, {}).get("sources")
    problems = []
    if not srcs:
        problems.append("no sources listed (a manifest, or tools/human/pack-files.json)")
    for s in srcs or []:
        if f"`{s}`" not in ATTR:
            problems.append(f"source {s} has no line in ATTRIBUTION.md")
        if s not in SOURCES and s not in FIRST_PARTY:
            problems.append(f"source {s} not in tools/human/sources.json")
    bad += bool(problems)
    print(f"{'FAIL' if problems else 'ok  '} {rel:40s} {', '.join(srcs or [])}{'  <- ' + '; '.join(problems) if problems else ''}")
for rel in sorted(set(listed) - {q.relative_to(PACK).as_posix() for q in PACK.rglob('*') if q.is_file()}):
    print(f"note listed but missing: {rel}")
print("licences:", "OK" if not bad else f"{bad} file(s) FAIL")
sys.exit(1 if bad else 0)
