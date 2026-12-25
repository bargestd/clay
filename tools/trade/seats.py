"""How each chair, bench, stool and table of the stands is sat on and at (Kobina, 24 Dec 2026; docs/worklog/moves-share-session.md),
measured on the pieces' own meshes. tools/trade/pack.py writes what of it each recipe has into src/render/tradeKinds.json (`seats`),
the page gives it to wasm/accra-trade (set_seats), which finds a person's own chair by it where the stand's shuffle put it.

A seat: half its width and depth, how high it is where one sits, how far behind its middle the hip joints are (16.5 cm before
its back, which is what the largest of Adam's bodies in its clothes takes, measured on all ten; over the middle of a stool), and
how much room the shoulders have behind those before the back (30 cm over them; 0: it has no back; below 0: that much, and the seat has
arms, which somebody whose own arm hangs beside them would have through it): who leans back further than
that sits further forward (wasm/accra-sim sit.rs). A table: half its width and depth, its top."""
# (their slats stand upright, 21.3 cm behind the middle)
_bench, _chair = (0.66, 0.30, 0.42, 0.045, 0.168), (0.32, 0.30, 0.42, 0.045, 0.168)
SEATS = {
    'stool': (0.16, 0.16, 0.45, 0.0, 0),
    # (its back leans: 20 cm behind the middle at the seat, 30 cm at the shoulders)
    'chair': (0.28, 0.28, 0.41, 0.035, -0.26),
    'bench-plank': (0.72, 0.14, 0.44, 0.0, 0),
    **{f'beach-bench{k}': _bench for k in ('', '-bare', '-dark')},
    **{f'beach-chair{k}': _chair for k in ('', '-bare', '-dark')},
    # (cushions on a bench: the person sinks a centimetre into them)
    'beach-pad': (0.60, 0.28, 0.485, 0.045, 0.168), 'beach-pad-three': (0.60, 0.28, 0.485, 0.045, 0.168),
}
TABLES = {
    'table': (0.61, 0.298, 0.753), 'table-small': (0.32, 0.30, 0.652), 'cloth-table': (0.80, 0.35, 0.74),
    **{f'beach-table{k}': (0.48, 0.30, 0.62) for k in ('', '-bare', '-dark')},
}


def of(names, sits):
    """the rows of a recipe whose pieces are called `names` (in its table's order), if anybody sits at it: the piece, 1 a table,
    half its width and depth, its top, the hip joints' place, the room before its back"""
    if not sits:
        return []
    return [[k, 0, *SEATS[n]] if n in SEATS else [k, 1, *TABLES[n], 0, 0] for k, n in enumerate(names) if n in SEATS or n in TABLES]
