"""What was picked after looking at every step of every model (home.mjs's sheets, 29 Dec 2026): the last before something gave, near by and from 12 m on; and where
the makers' marks were. The counts are the triangles the remesher made, not what it was asked for: homepack.py takes no other. Their order is stock.rs's (home.rs is written from it): a new one goes at the end."""

# name: (near, far[, the side of its near picture, of its far one])
PICKED = {
    'bed-quilt': (2790, 1799, 1024, 256), 'bed-gilt': (1098, 688, 1024, 256), 'bed-stripe': (2790, 1800, 1024, 256), 'bed-ribbed': (2789, 895), 'bed-grey': (2789, 892), 'bed-satin': (763, 246),
    'bedside': (344, 164, 512, 128), 'dresser': (230, 108, 512, 128), 'dresser-2': (405, 108, 512, 128), 'stand-gilt': (828, 360, 512, 128), 'stand-round': (226, 98, 256, 128),
    'hob': (2910, 1026, 512, 128), 'range': (1337, 857, 1024, 256), 'oven': (1478, 984, 1024, 128), 'oven-small': (1158, 819, 1024, 128), 'wine': (980, 490, 1024, 128),
    'microwave': (434, 140, 1024, 128), 'washer': (361, 157, 1024, 512), 'fridge': (132, 90, 1024, 512),
    'casserole': (612, 261, 256, 128), 'saucepan': (1010, 440, 256, 128), 'keyboard': (134, 62), 'pallet': (456, 280, 512, 128), 'speaker': (1758, 779, 1024, 128), 'sub': (1172, 378),
    'cinema': (552, 240, 512, 128), 'bench': (1860, 600, 512, 128), 'seats': (1860, 598, 512, 128),
    'watch-strap': (1332, 527, 512, 128), 'watch-dive': (1379, 297, 512, 128), 'watch-gold': (328, 142, 256, 64), 'watch-silver': (328, 142, 256, 64), 'watch-gold-flat': (146, 94, 256, 64), 'watch-silver-flat': (146, 94, 256, 64),
    'kitchen': (7112, 3191, 1024, 256), 'lift': (370, 179), 'door-leaf': (52, 52, 128, 64), 'door-head': (88, 44, 128, 64), 'door-eye': (48, 32, 128, 64),
    'hat-bucket': (496, 160, 256, 64), 'hat-beanie': (735, 320, 256, 64), 'folded': (279, 90, 256, 64),
    'shoe-sneakers': (1102, 478, 512, 128), 'shoe-suede': (1104, 480, 512, 128), 'shoe-clogs': (1088, 457, 256, 64), 'shoe-flip-flops': (479, 240, 256, 64), 'shoe-heels': (480, 240, 256, 64), 'shoe-leather': (744, 240, 512, 128),
    'shoe-slides': (396, 128, 256, 64), 'shoe-skate': (1103, 479, 512, 128), 'shoe-derby': (744, 480, 512, 128), 'shoe-janes': (1063, 720, 512, 128), 'shoe-boots': (1102, 742, 512, 128),
    'wear-dress-wax': (557, 179, 512, 128), 'wear-dress-wax2': (558, 180, 512, 128), 'wear-jeans': (558, 180, 512, 128), 'wear-khaki': (557, 179, 512, 128),
    'wear-kaba': (558, 180, 512, 128), 'wear-tee-red': (558, 179, 512, 128), 'wear-polo-stripe': (558, 180, 512, 128), 'wear-shirt-wax2': (557, 180, 512, 128),
    'wear-tee-black': (558, 179, 512, 128), 'wear-jersey': (558, 180, 512, 128), 'wear-shirt-white': (558, 179, 512, 128), 'wear-shirt-check': (557, 180, 512, 128),
    'wear-smock': (558, 179, 512, 128), 'wear-skirt-wax': (557, 180, 512, 128), 'wear-shorts': (557, 179, 512, 128), 'wear-kids-dress': (557, 179, 512, 128),
    'wear-dress-plain': (556, 177, 512, 128), 'wear-jeans-dark': (558, 180, 512, 128),
    'bell-2': (58, 32, 256, 64), 'bell-5': (58, 32, 256, 64), 'bell-10': (58, 32, 256, 64), 'bell-20': (58, 32, 256, 64), 'bell-bar': (56, 20, 128, 64), 'bell-grip': (56, 20, 128, 64),
    'camera-slr': (949, 178, 512, 128), 'camera-old': (1392, 275, 512, 128), 'lens-zoom': (1149, 200, 512, 128),
    'atm': (1827, 535, 1024, 256), 'chair-task': (539, 270, 512, 128), 'cooler': (417, 109, 1024, 256), 'bottle': (299, 146, 64, 64),
    # made here (soft.py), and the drive's four fired pots
    'toy-bear': (1114, 358, 512, 128), 'football': (372, 120, 512, 128), 'bag-tote': (829, 414, 512, 128), 'bag-flap': (836, 206, 512, 128), 'lamp-table': (1768, 806, 512, 128),
    'scent-square': (180, 90, 256, 64), 'scent-round': (278, 90, 256, 64),
    'pot-jug': (631, 276, 512, 128), 'pot-beaker': (434, 140, 512, 128), 'pot-violet': (434, 140, 512, 128), 'pot-green': (433, 139, 512, 128),
}
# the restaurant's and the station's (packs.py), which had only their colour in the first pack
OLD = {'booth': (259, 120), 'slab': (84, 42), 'diner': (302, 146), 'table': (56, 36), 'sofa': (800, 300), 'lounge': (170, 69), 'caddy': (460, 184), 'bowl': (200, 119), 'plates': (480, 180), 'coffee': (585, 180), 'micro': (300, 90),
       'squeeze': (140, 50), 'donut': (230, 80), 'sugared': (230, 80), 'danish': (48, 30), 'swirl': (64, 44), 'salad': (511, 291), 'roller': (523, 284), 'press': (957, 386)}
HUNG = 'wear-'
# a shoe's other foot beside it, this far off (m)
PAIRS = {f'shoe-{n}': .012 for n in ('sneakers', 'suede', 'clogs', 'flip-flops', 'heels', 'leather', 'slides', 'skate', 'derby', 'janes', 'boots')}

INK, SILVER, PALE = (38, 40, 44), (232, 234, 236), (206, 209, 213)
# what is wiped off, on a face as one stands before it (homepack.py FACES): from here to there (m), filled from its left and right, from above and below ('y'), or its right alone ('r')
WIPES = {
    'washer': [('front', -.29, .345, .30, .89)], 'fridge': [('front', -.275, 1.33, .292, 1.755)], 'microwave': [('front', -.05, .018, .035, .052), ('front', -.2505, .252, -.2, .2885, 'r')],
    'range': [('front', -.055, .218, .01, .27)],
}
# what came as a mirror and is not one: from which way it faces (x: its sides alone; cabin: all but the mirror on its back wall), the least rough it is, whether it stays metal
DULL = {'fridge': ('x', .5, 0), 'door-leaf': ('', .5, 1), 'door-head': ('', .5, 1), 'lift': ('cabin', .42, 1)}
# what is lit on a dark screen: on a face as one stands before it, from here to there (m), and homepack.py's painter of it
SCREENS = {'atm': ('front', -.254, .961, .082, 1.247, 'cash')}
# African Star Engineering's own: the star, its name, or both; its middle, how wide (m), its colour, rough, metal
STAMPS = {
    'scent-square': [('front', 'EAU NO', 0, .036, .024, INK, .5, 0)], 'scent-round': [('front', 'OUD LA LA', 0, .034, .021, INK, .5, 0)],
    'washer': [('front', 'both', 0, .80, .27, INK, .35, 0)], 'fridge': [('front', 'both', 0, 1.62, .23, SILVER, .22, 1)], 'microwave': [('front', 'name', -.03, .035, .085, PALE, .3, 0)], 'range': [('front', 'star', 0, .244, .034, INK, .3, 0)],
    'oven': [('front', 'name', 0, .034, .17, PALE, .3, 0)], 'oven-small': [('front', 'name', -.07, .408, .16, PALE, .3, 0)], 'wine': [('front', 'name', 0, .966, .17, PALE, .3, 0)],
    'hob': [('top', 'name', .235, -.24, .085, INK, .35, 0)],
    **{f'bell-{kg}': [('left', f'{kg} KG', 0, h * .3, h * .56, PALE, .4, 0), ('left', 'star', 0, h * .63, h * .33, PALE, .4, 0)] for kg, h in ((2, .065), (5, .088), (10, .111), (20, .14))},
    'camera-slr': [('front', 'name', .0115, .081, .034, PALE, .4, 0)],
    'camera-old': [('top', 'name', .029, .018, .026, INK, .5, 0)],
    'speaker': [('front', 'star', 0, .189, .042, SILVER, .25, 1)], 'sub': [('front', 'star', -.003, .095, .032, SILVER, .25, 1)],
}
