"""Run pipeline stages in order (npm run data): uv run python -m accra_pipeline.run [stage ...]"""
from __future__ import annotations

import sys
import time

from . import buildings, fetch, grasspatches, ground, heights, lod2, names, openbuildings, osm, overview, pack, plots, roads, sentinel, terrain, traffic, typology, vegetation

STAGES = {
    "fetch": lambda: fetch.main(["all"]),
    "osm": osm.run,
    "openbuildings": openbuildings.run,
    "buildings": buildings.run,
    "heights": heights.run,
    "terrain": terrain.run,
    "overview": overview.run,
    "names": names.run,             # detailed names: junctions, stops, public places, street names (labels, search)
    "typology": typology.run,       # M5: building types, street context, neighbour-aware palettes, final heights
    "plots": plots.run,             # M5: compound plots, walls and gates (after typology and roads)
    "lod2": lod2.run,               # M5: merged blocks for the far field
    "sentinel": sentinel.run,       # Sentinel-2 dry-season composites: road-surface classifier, ground colour (detail + ring)
    "roads": roads.run,
    "traffic": traffic.run,         # the lane graph for the traffic and street-life simulation (after roads)
    "ground": ground.run,           # ground classes and Sentinel-2 ground colour (after roads: inpaints their surfaces)
    "grasspatches": grasspatches.run,  # the grass as patches the editor picks (after ground and roads; editor only)
    "vegetation": vegetation.run,   # M8: every tree and shrub, placed from NDVI, WorldCover and OSM (after ground and roads)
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
