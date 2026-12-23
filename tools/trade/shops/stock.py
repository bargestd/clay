"""What the shops sell, as a table both the label maker (labels.py) and the goods' builder (goods.py, in Blender) read
(docs/worklog/markets-shops.md), 19 Dec 2026. Every name is invented for this city; none is a real product's.

A product: (id, shape, (w, h, d) in metres, style of its label, how it stands on the shelf (across a 0.3 m cell, high, deep),
[(brand, what it is, colours)...])

`shape`: 'pack:<n>' the food pack's item n (its shape only, scaled to the size), or one built by goods.py: tin, box, can,
sardine, roll, bar.
"""
R, G, B, Y, W, K = '#c3201f', '#1d7a3c', '#1f4fa3', '#f2c21a', '#f6f2e8', '#1b1a1c'
O, T, M, P, N, C = '#e8731c', '#0f7f84', '#8a1538', '#5b2a86', '#14284f', '#f7e3b0'
BR, LB, LG, PK, SV = '#5c2f16', '#6fb7e0', '#9ccc3c', '#e5699a', '#c9ccd0'

PROVISIONS = [
    ('paste-small', 'tin', (0.054, 0.052, 0.054), 'tin', (5, 5, 2), [('Kofima', 'tomato paste', (R, Y, W)), ('Adomila', 'tomato mix', (G, R, W))]),
    ('paste-big', 'tin', (0.074, 0.112, 0.074), 'tin', (4, 2, 2), [('Kofima', 'tomato paste', (R, Y, W)), ('Dwenti', 'tomato puree', (M, C, W))]),
    ('milk-tin', 'tin', (0.073, 0.079, 0.073), 'tin', (4, 3, 2), [('Nsroma', 'evaporated milk', (B, W, R)), ('Selorna', 'filled milk', (LB, W, N))]),
    ('sardine', 'sardine', (0.106, 0.024, 0.062), 'flat', (2, 10, 2), [('Osuwa', 'sardines in oil', (Y, B, R)), ('Volora', 'sardines', (R, Y, W))]),
    ('mackerel', 'tin', (0.066, 0.088, 0.066), 'tin', (4, 3, 2), [('Osuwa', 'mackerel in tomato', (N, R, Y)), ('Bremfa', 'mackerel', (T, Y, W))]),
    ('corned', 'corned', (0.092, 0.084, 0.056), 'box', (3, 3, 2), [('Tantriba', 'corned beef', (M, Y, W)), ('Zongolo', 'corned beef', (G, Y, W))]),
    ('drum', 'pack:38', (0.128, 0.152, 0.128), 'drum', (2, 2, 1), [('Mawuna', 'chocolate drink', (BR, Y, W)), ('Nsroma', 'milk powder', (Y, B, W))]),
    ('tub', 'pack:23', (0.09, 0.128, 0.09), 'drum', (3, 2, 2), [('Sikanu', 'margarine', (Y, G, W)), ('Abotare', 'cocoa spread', (BR, O, W))]),
    ('mayo', 'pack:57', (0.076, 0.142, 0.076), 'jar', (4, 2, 2), [('Esiwaa', 'mayonnaise', (W, B, Y)), ('Bremfa', 'salad cream', (C, G, R))]),
    ('squeeze', 'pack:97', (0.082, 0.17, 0.05), 'bottle', (3, 1, 3), [('Adomila', 'ketchup', (R, W, G)), ('Kukrana', 'mustard', (Y, R, W))]),
    ('pepper-sauce', 'pack:11', (0.045, 0.18, 0.045), 'bottle', (6, 1, 3), [('Kukrana', 'shito pepper sauce', (K, R, Y)), ('Kukrana', 'hot sauce', (O, Y, R))]),
    ('oil-1l', 'pack:25', (0.08, 0.27, 0.08), 'oil', (3, 1, 3), [('Volora', 'vegetable oil', (Y, G, W)), ('Sikanu', 'frying oil', (Y, R, W))]),
    ('oil-tall', 'pack:36', (0.07, 0.285, 0.07), 'oil', (4, 1, 2), [('Lamptor', 'groundnut oil', ('#e3a52b', N, W)), ('Adomila', 'red palm oil', ('#b8360f', G, W))]),
    ('soy', 'pack:55', (0.062, 0.2, 0.062), 'bottle', (4, 1, 3), [('Wofaka', 'soy sauce', (K, Y, R)), ('Wofaka', 'vinegar', (W, G, K))]),
    ('cereal', 'pack:44', (0.19, 0.285, 0.062), 'box', (1, 1, 4), [('Abotare', 'corn flakes', (Y, R, G)), ('Mawuna', 'choco pops', (BR, LB, W))]),
    ('oats', 'pack:101', (0.14, 0.2, 0.06), 'box', (2, 1, 3), [('Selorna', 'white oats', (W, B, R)), ('Esiwaa', 'custard powder', (O, Y, W))]),
    ('sugar', 'box', (0.118, 0.062, 0.058), 'box', (2, 4, 3), [('Asukra', 'cube sugar', (B, W, R)), ('Asukra', 'cube sugar', (R, W, B))]),
    ('tea', 'box', (0.098, 0.066, 0.06), 'box', (3, 3, 3), [('Dokona', 'green tea', (G, Y, W)), ('Dokona', 'black tea', (R, Y, K))]),
    ('noodles', 'pack:28', (0.118, 0.032, 0.095), 'flatpouch', (2, 8, 3), [('Zongolo', 'instant noodles', (R, Y, W)), ('Mawuna', 'noodles chicken', (Y, R, G))]),
    ('spaghetti', 'pack:35', (0.07, 0.25, 0.04), 'window', (4, 1, 4), [('Lamptor', 'spaghetti', (B, Y, R)), ('Esiwaa', 'spaghetti', (G, Y, W))]),
    ('biscuits', 'roll', (0.145, 0.05, 0.05), 'roll', (2, 5, 3), [('Osuwa', 'cabin biscuits', (O, B, W)), ('Selorna', 'digestive', (BR, Y, W))]),
    ('chips', 'pack:39', (0.15, 0.215, 0.05), 'pouch', (2, 1, 4), [('Tantriba', 'plantain chips', (G, Y, O)), ('Tantriba', 'potato chips', (R, Y, W))]),
    ('milk-pouch', 'pack:17', (0.135, 0.19, 0.06), 'pouch', (2, 1, 4), [('Nsroma', 'milk powder', (W, B, R)), ('Abotare', 'choco drink', (P, Y, W))]),
    ('tall-can', 'pack:77', (0.075, 0.235, 0.075), 'tin', (4, 1, 2), [('Tantriba', 'crisps', (G, Y, W)), ('Kukrana', 'insect spray', (R, K, Y))]),
    ('drink-can', 'can', (0.066, 0.122, 0.066), 'can', (4, 2, 2), [('Ahomkana', 'malt drink', (K, Y, R)), ('Zibbo', 'orange soda', (O, W, G))]),
    ('tissue', 'roll4', (0.215, 0.2, 0.105), 'window', (1, 1, 3), [('Fitaa', 'toilet roll', (W, LB, PK)), ('Fitaa', 'toilet roll', (W, LG, B))]),
    ('soap', 'box', (0.094, 0.036, 0.06), 'box', (3, 7, 3), [('Fitaa', 'bath soap', (PK, W, M)), ('Adwinta', 'medicated soap', (G, W, Y))]),
    ('washing', 'pack:17', (0.14, 0.21, 0.06), 'pouch', (2, 1, 4), [('Adwinta', 'washing powder', (B, O, W)), ('Pramfa', 'detergent', (T, PK, W))]),
    ('matches', 'box', (0.118, 0.052, 0.072), 'box', (2, 5, 3), [('Ogyaba', 'safety matches', (R, K, Y)), ('Ogyaba', 'candles', (W, R, B))]),
    ('toothpaste', 'pack:93', (0.19, 0.042, 0.05), 'box', (1, 6, 3), [('Fitaa', 'toothpaste', (R, W, G)), ('Sesefa', 'herbal toothpaste', (G, W, LG))]),
]
COSMETICS = [
    ('hair-braid', 'pouch-flat', (0.094, 0.275, 0.022), 'hair', (3, 1, 2), [('Akonoba', 'braid hair', (P, PK, W)), ('Sheba Line', 'braids 1B', (K, Y, W)), ('Akonoba', 'passion twist', (M, O, W)), ('Nyansaba', 'kinky bulk', (T, Y, W))]),
    ('weave-box', 'box', (0.092, 0.25, 0.03), 'hair', (3, 1, 3), [('Sheba Line', 'weave 14 in', (R, K, Y)), ('Nyansaba', 'curly weave', (N, PK, W))]),
    ('cream-tub', 'lidtub', (0.086, 0.07, 0.086), 'tin', (3, 3, 3), [('Serwatta', 'cocoa butter', (BR, Y, W)), ('Serwatta', 'shea cream', (C, G, BR)), ('Adufa', 'hair food', (G, Y, W))]),
    ('lotion', 'pack:97', (0.075, 0.205, 0.045), 'bottle', (3, 1, 4), [('Serwatta', 'body lotion', (W, PK, M)), ('Lumiya', 'lotion', (O, W, Y)), ('Adufa', 'baby oil', (LB, W, B))]),
    ('shampoo', 'pack:36', (0.055, 0.21, 0.055), 'bottle', (5, 1, 3), [('Adufa', 'shampoo', (G, W, Y)), ('Lumiya', 'conditioner', (P, W, PK))]),
    ('relaxer', 'box', (0.145, 0.165, 0.07), 'box', (2, 1, 2), [('Nyansaba', 'relaxer kit', (PK, K, W)), ('Akonoba', 'hair relaxer', (Y, M, W))]),
    ('perfume', 'box', (0.062, 0.145, 0.045), 'box', (4, 1, 3), [('Noir Osu', 'eau de toilette', (K, Y, W)), ('Sika Night', 'perfume', (N, SV, Y)), ('Ama Rose', 'perfume', (PK, W, M))]),
    ('spray', 'pack:77', (0.052, 0.2, 0.052), 'tin', (5, 1, 3), [('Lumiya', 'body spray', (B, K, W)), ('Noir Osu', 'body spray', (K, R, W))]),
    ('gel', 'lidtub', (0.098, 0.1, 0.098), 'tin', (3, 2, 3), [('Nyansaba', 'styling gel', (B, LB, W)), ('Nyansaba', 'olive gel', (LG, G, W))]),
    ('soap-bar', 'box', (0.094, 0.036, 0.06), 'box', (3, 6, 3), [('Serwatta', 'black soap', (K, C, W)), ('Lumiya', 'turmeric soap', (O, Y, W))]),
]
PHONES = [
    ('case', 'card', (0.092, 0.19, 0.014), 'case', (3, 1, 1), [('Kasavo', 'phone case', (W, K, R)), ('Kasavo', 'phone case', (K, LB, W)), ('Kasavo', 'phone case', (Y, P, K)), ('Kasavo', 'phone case', (W, PK, M))]),
    ('charger', 'card', (0.092, 0.175, 0.03), 'charger', (3, 1, 1), [('Anyina', 'fast charger', (O, W, K)), ('Voltera', 'travel charger', (G, W, Y)), ('Anyina', 'car charger', (K, Y, W))]),
    ('cable', 'card', (0.075, 0.2, 0.018), 'cable', (4, 1, 1), [('Voltera', 'USB cable', (W, G, K)), ('Anyina', 'type C cable', (R, W, K))]),
    ('earphones', 'card', (0.075, 0.19, 0.018), 'earphones', (4, 1, 1), [('Dwomlet', 'earphones', (B, W, Y)), ('Dwomlet', 'bass earphones', (R, K, W)), ('Dwomlet', 'earphones', (PK, W, P))]),
    ('guard', 'card', (0.092, 0.19, 0.006), 'guard', (3, 1, 1), [('Kasavo', 'tempered glass', (N, O, W)), ('Kasavo', 'privacy glass', (K, R, W))]),
    ('power', 'box', (0.09, 0.17, 0.034), 'box', (3, 1, 1), [('Voltera', 'power bank', (K, G, W)), ('Anyina', '20000 mAh', (W, O, K))]),
    ('headset', 'box', (0.19, 0.215, 0.07), 'headset', (1, 1, 1), [('Dwomlet', 'headset', (K, R, W)), ('Dwomlet', 'wireless', (W, B, K))]),
    ('phone-box', 'box', (0.085, 0.165, 0.048), 'phone', (3, 1, 2), [('Kasavo', 'K5 dual SIM', (W, B, K)), ('Kasavo', 'K2 torch', (B, Y, W))]),
]

# the cells of the provision shelves (row from the top, cell from the left) whose goods are bottles, jars and cans. They are left open
# (pieces.py) and real ones stand in them near the eye (tools/trade/drinks/make.py; docs/worklog/drinks-session.md, 22 Dec 2026); what the
# picture has there is what is seen from far off. (a list of drinks there, how many across, how many deep). None taller than 25 cm: the
# wooden kiosks press these shelves to 0.78 of their height, and a bottle keeps its own
BOTTLES = {
    'shelf-provisions': {(0, 1): ('ketchup', 3, 1), (0, 2): ('shop-bitters', 4, 1), (0, 3): ('shop-flasks', 4, 1), (1, 1): ('oils-yellow', 4, 1),
                         (2, 2): ('hot-sauce', 5, 2), (2, 3): ('mayo', 3, 2), (6, 2): ('shop-cans', 4, 2)},
    'shelf-provisions-b': {(0, 2): ('shop-malt', 4, 1), (1, 2): ('shito', 3, 1), (1, 3): ('oils-yellow', 4, 1), (4, 1): ('mayo', 3, 2),
                           (5, 0): ('shop-ginger', 3, 2), (5, 2): ('oils-small', 4, 2), (6, 1): ('shop-malt', 4, 2)},
}
SHELF_W, SHELF_H, SHELF_ROWS, SHELF_BOARD = 1.2, 2.4, 7, .022
