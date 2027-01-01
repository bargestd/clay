# The menus' own small sounds (src/sound/menu.ts), cut from recordings the game already had (Kobina, 1 Jan 2027: "add game menu sound effects ... they should be subtle"):
# a soft sole on a floor, two taps on wood, a car door's handle, a card box. Made by
#     node tools/sound/fetch.mjs tools/sound/menu/sources.json && cd pipeline && uv run python ../tools/mall/sounds.py tools/sound/menu menu
# All as loud as each other here; how loud each is played is in menu.ts.
HITS = ('move', 'choose', 'open', 'on', 'done')
SHOTS = [
    # (one closing is the one opening, lower; a switch off the one on)
    # from one line to the next: five takes, so a list run down never sounds like a machine
    ('move', 490951, 7.654, 0.09, -30, 0.05, 140), ('move', 490951, 9.892, 0.09, -30, 0.05, 140), ('move', 490951, 5.510, 0.09, -30, 0.05, 140),
    ('move', 490951, 8.796, 0.09, -30, 0.05, 140), ('move', 490951, 6.568, 0.09, -30, 0.05, 140),
    ('choose', 86232, 4.436, 0.12, -30, 0.06, 140),
    ('open', 346169, 0.996, 0.20, -30, 0.10, 90),
    ('on', 86232, 6.340, 0.08, -30, 0.04, 200), ('on', 86232, 3.876, 0.08, -30, 0.04, 200),
    ('done', 543685, 8.880, 0.12, -30, 0.06, 120), ('done', 543685, 7.852, 0.12, -30, 0.06, 120),
]
