"""The live road preview's hooks in the roads stage, put into the preview root's own copy of roads.py when the root is
made (root.py). The tree's roads.py, which every build runs, is never changed: a build cannot be touched by the
preview. Each hook does nothing while roads.LIVE is None.

  - LIVE: the preview's object (core.Live), set only in the preview's own process
  - the classifier's training pairs: the city's, with those of the roads round the edit as the edit makes them
    (LIVE.training); a road's id rides with its pairs for that
  - the chunks laid out: those round the edit alone (LIVE.cells), in this process (no pool for a few chunks), and the
    ring round them as ground only (LIVE.context_only: their carriageways, footways and landings, which the poles,
    signs and guardrails near the edit's chunks are tested against; no kerbs, drains or markings), and of each only
    the strip along the edit's chunks (LIVE.strip)

If roads.py changes where a hook goes in, `apply` says which one, and the preview stays off until this file follows.
"""
from __future__ import annotations

from pathlib import Path

HOOKS = [
    ('STAGE = CACHE / "stage"\n',
     'STAGE = CACHE / "stage"\n'
     '# the editor\'s live road preview (tools/roads/live) runs this stage on the roads round an edit and sets this;\n'
     '# None in every build, where nothing below changes\n'
     'LIVE = None\n'),
    ('    Ftr = []                    # each training pair\'s way is one of the first city\'s\n',
     '    Ftr = []                    # each training pair\'s way is one of the first city\'s\n'
     '    Itr = []                    # (and its id, for the live preview)\n'),
    ('                    Ftr.append(w["first"])\n',
     '                    Ftr.append(w["first"])\n'
     '                    Itr.append(w["id"])\n'),
    ('    Xtr, ytr, Ptr, Ltr = np.array(Xtr), np.array(ytr), np.array(Ptr), np.array(Ltr)\n',
     '    if LIVE is not None:       # (the city\'s pairs, with the roads round the edit as they are now)\n'
     '        Xtr, ytr, Ptr, Ltr, Ftr = LIVE.training(Itr, Xtr, ytr, Ptr, Ltr, Ftr)\n'
     '    Xtr, ytr, Ptr, Ltr = np.array(Xtr), np.array(ytr), np.array(Ptr), np.array(Ltr)\n'),
    ('    cells = [(ci, cj) for cj in range(ny_c) for ci in range(nx_c)]\n',
     '    cells = [(ci, cj) for cj in range(ny_c) for ci in range(nx_c)]\n'
     '    if LIVE is not None:       # (only the chunks round the edit)\n'
     '        cells = LIVE.cells(cells)\n'),
    ('    with get_context("fork").Pool(workers) as pool:\n'
     '        results = memo.roads_tiles(pool, batches) if memo.ON else pool.map(_tiles, batches, chunksize=1)\n',
     '    if LIVE is not None:       # (a few chunks: in this process)\n'
     '        results = [_tiles(b) for b in batches]\n'
     '    else:\n'
     '        with get_context("fork").Pool(workers) as pool:\n'
     '            results = memo.roads_tiles(pool, batches) if memo.ON else pool.map(_tiles, batches, chunksize=1)\n'),
    ('        big = box(x0 - MARGIN, y0 - MARGIN, x0 + CHUNK + MARGIN, y0 + CHUNK + MARGIN)\n',
     '        big = box(x0 - MARGIN, y0 - MARGIN, x0 + CHUNK + MARGIN, y0 + CHUNK + MARGIN)\n'
     '        if LIVE is not None and LIVE.context_only((ci, cj)):   # (a ring chunk: its strip along the edit\'s chunks)\n'
     '            rect = LIVE.strip((ci, cj), rect)\n'
     '            big = box(rect.bounds[0] - MARGIN, rect.bounds[1] - MARGIN, rect.bounds[2] + MARGIN, rect.bounds[3] + MARGIN)\n'),
    ('        # median islands: what is left of the corridors between paired carriageways. Narrow ones are paved, wide ones\n',
     '        if LIVE is not None and LIVE.context_only((ci, cj)):   # (a chunk round the edit\'s: its ground and no more)\n'
     '            occ = shapely.union_all([roads, sidewalks] + ([land] if not land.is_empty else [])).intersection(rect)\n'
     '            tl["occupied"] = [q for q in getattr(occ, "geoms", [occ]) if q.geom_type == "Polygon"]\n'
     '            out[(ci, cj)] = tl\n'
     '            continue\n'
     '        # median islands: what is left of the corridors between paired carriageways. Narrow ones are paved, wide ones\n'),
]


class HookMissing(RuntimeError):
    pass


def apply(path: Path) -> None:
    """the hooks put into the roads.py at `path` (the preview root's copy)"""
    s = path.read_text()
    for i, (a, b) in enumerate(HOOKS):
        n = s.count(a)
        if n != 1:
            raise HookMissing(f"roads.py has changed where the live preview's hook {i + 1} goes in ({n} matches for "
                              f"{a.strip()[:60]!r}): tools/roads/live/hooks.py must follow it")
        s = s.replace(a, b)
    path.write_text(s)
