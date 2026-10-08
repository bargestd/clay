"""Run pipeline stages in order (npm run data): uv run python -m accra_pipeline.run [stage ...]"""
from __future__ import annotations

import sys
import time

from . import buildings, fetch, ground, heights, openbuildings, osm, overview, pack, roads, sentinel, terrain

STAGES = {
    "fetch": lambda: fetch.main(["all"]),
    "osm": osm.run,
    "openbuildings": openbuildings.run,
    "buildings": buildings.run,
    "heights": heights.run,
    "terrain": terrain.run,
    "overview": overview.run,
    "sentinel": sentinel.run,       # Sentinel-2 dry-season composites: road-surface classifier, ground colour (detail + ring)
    "roads": roads.run,
    "ground": ground.run,           # ground classes and Sentinel-2 ground colour (after roads: inpaints their surfaces)
    "pack": pack.run,
}
# not in the default run (needs a basisu build): uv run python -m accra_pipeline.textures


def main(argv: list[str]) -> None:
    for name in argv or list(STAGES):
        t0 = time.time()
        print(f"== {name}", file=sys.stderr, flush=True)
        STAGES[name]()
        print(f"== {name} done in {time.time() - t0:.0f} s", file=sys.stderr, flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
