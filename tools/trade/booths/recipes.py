"""Writes recipes.json: every booth, kiosk, container shop and cooked food stand of this family, open and shut
(docs/worklog/markets-session.md has the keys). A name board is a recipe of its own, not an `any`: the middle mesh takes
the first of an `any`, and a shop would change its name as you walked up to it.

  python3 tools/trade/booths/recipes.py
"""
import json
from pathlib import Path

R = []
# What stands on the ground has no `chance`, no `stock` and at most 3 cm of `jitter`: a near stand's shadow is cast by its middle
# mesh, which holds every such piece at its own place (a bench left out by the seed still threw its shadow, 19 Dec 2026).
TEAL, CREAM, CORAL = '#0d5557', '#f3ead2', '#ee6a4d'
MOCA = {'a': [TEAL], 'b': [CREAM], 'c': [CORAL]}


def P(piece, x=0, y=0, z=0, turn=0, **k):
    q = {'any': piece} if isinstance(piece, list) else {'piece': piece}
    q['at'] = [x, y, z]
    if turn:
        q['turn'] = turn
    q.update(k)
    return q


def recipe(id, name, icon, tags, colours, pieces, shut=None, **k):
    """`shut`: the pieces that stand there out of hours, under the same colours, boxes and card (`far_shut`, `solid_shut`: its own)"""
    far_shut, solid_shut = k.pop('far_shut', None), k.pop('solid_shut', None)
    r = dict(id=id, name=name, icon=icon, tags=tags, colours=colours, pieces=pieces, customers=k.pop('customers', []), solid=k.pop('solid', []), **k)
    if shut:
        r['shut'] = id + '-shut'
    R.append(r)
    if shut:
        s = dict(id=id + '-shut', name=name + ', shut', icon=icon, tags=tags, colours=colours, pieces=shut, customers=[],
                 solid=solid_shut or r['solid'], hidden=True)
        for q in ('level', 'far', 'colourNames'):
            if q in r:
                s[q] = r[q]
        if far_shut:
            s['far'] = far_shut
        R.append(s)


# ------------------------------------------------------------------ MoCa
for r in [1]:
    recipe('moca-counter', 'MoCa counter', '📱', 'moca mobile cash agent money transfer counter umbrella box airtime', MOCA, [
        P('umbrella-foot', 0.62, 0, 0.42, paint={'a': 'A'}),
        P('umbrella', 0.62, 0.02, 0.42, tilt=[-3, 3]),
        P('moca-print', 0.62, 0.02, 0.42, tilt=[-3, 3]),
        P('moca-counter'),
        P('chair', 0.02, 0, 0.72, 4, paint={'a': '#e9e4d8'}, jitter=[0.03, 5]),
        P('stool', -0.62, 0, -0.10, paint={'a': 'A'}, jitter=[0.03, 60]),
        P('moca-board', 0.74, 0, -0.34, -14, jitter=[0.03, 5])],
        seller={'at': [0.02, 0, 0.70], 'pose': 'sit'}, customers=[[-0.10, -0.72], [-0.62, -0.95]], solid=[[0, 0.47, 0, 0.68, 0.94, 0.56]],
        lamp=[0.40, 1.85, 0.25], open=[7, 20], colourNames=['Ground', 'Word', 'Mark'],
        far=[{'cone': [0.62, 1.98, 0.42, 1.18, 0.48], 'colour': 'A'}, {'box': [0, 0.46, 0, 0.64, 0.92, 0.52], 'colour': 'A'}])
    recipe('moca-booth', 'MoCa booth', '📱', 'moca mobile cash agent money transfer booth kiosk small solar airtime', MOCA, [
        P('moca-booth-small'),
        P('moca-board', 0.82, 0, -0.62, -20, jitter=[0.03, 5])],
        [P('moca-booth-small-shut')],
        seller={'at': [0.02, 0.12, 0.10], 'pose': 'stand'}, customers=[[0, -1.15], [-1.20, -0.05], [0.45, -1.45]], solid=[[0, 1.15, 0, 1.06, 2.30, 1.06]],
        lamp=[0, 2.0, 0.05], open=[7, 21], level=True, colourNames=['Ground', 'Word', 'Mark'],
        far_shut=[{'box': [0, 1.15, 0, 1.0, 2.30, 1.0], 'colour': 'A'}],          # (its awnings are down)
        far=[{'box': [0, 1.15, 0, 1.0, 2.30, 1.0], 'colour': 'A'}, {'box': [-0.10, 2.22, -0.10, 1.45, 0.08, 1.45], 'colour': 'A'}])
    recipe('moca-booth-large', 'MoCa booth, two hatches', '📱', 'moca mobile cash agent money transfer booth kiosk large solar airtime', MOCA, [
        P('moca-booth-large'),
        P('moca-board', 1.0, 0, -1.10, -16, jitter=[0.03, 5]),
        P('chair', 0.45, 0.22, 0.22, 10, paint={'a': '#e9e4d8'}, jitter=[0.03, 5]),
        P('stool', -1.45, 0, 0.55, paint={'a': 'A'}, jitter=[0.03, 60])],
        [P('moca-booth-large-shut')],
        seller={'at': [-0.10, 0.22, 0.05], 'pose': 'stand'}, customers=[[-0.25, -1.35], [0.40, -1.40], [-1.75, 0.0]], solid=[[0, 1.1, 0, 2.15, 2.2, 1.4]],
        lamp=[0, 2.0, 0.05], open=[7, 21], level=True, colourNames=['Ground', 'Word', 'Mark'],
        far_shut=[{'box': [0, 1.1, 0, 2.10, 2.20, 1.36], 'colour': 'A'}],
        far=[{'box': [0, 1.1, 0, 2.10, 2.20, 1.36], 'colour': 'A'}, {'box': [-0.25, 2.10, -0.50, 2.0, 0.08, 1.6], 'colour': 'A'}])

# ------------------------------------------------------------------ food kiosks
METAL = {'abena': ("Maa Abena's Kitchen", ['#d2571a', '#b8401c', '#d97a1e'], ['#f6f1e6'], ['#b3221c']),
         'nhyira': ('Nhyira Kitchen', ['#1f6f8f', '#2b6b4a', '#c23a22'], ['#f6f1e6'], ['#e2a61c']),
         'adepa': ('Adepa Fast Food', ['#c9302a', '#1f6b46', '#205a8c'], ['#f6f1e6'], ['#f0c12b'])}
for k, (name, a, b, c) in METAL.items():
    sign = P('name-' + k, -0.28, 2.185, -1.125)
    recipe('kitchen-' + k, name, '🍛', 'food kiosk kitchen chop bar metal jollof fried rice glass ' + k, {'a': a, 'b': b, 'c': c}, [
        P('food-kiosk-metal'), sign,
        P('food-trays', -0.34, 1.035, -0.72, stock=0.15),
        P('sauce-bottles', 0.42, 1.035, -0.66, 10, jitter=[0.02, 12]),
        P('wok-stove', 0.48, 0.12, 0.42, 180),
        P('water-bags', -0.78, 0.12, 0.42, 90, scale=0.8, stock=0.72),   # (inside, at the back: the middle form leaves them out)
        P('gas-cylinder', -1.0, 0, 1.17, 30, paint={'a': '#3f5f8f'}, jitter=[0.02, 40]),
        P('bench-plank', -0.1, 0, -2.05, 2, jitter=[0.03, 5])],
        [P('food-kiosk-metal-shut'), sign],
        seller={'at': [-0.10, 0.12, -0.18], 'pose': 'stand'}, customers=[[-0.45, -1.62], [0.35, -1.65], [-1.0, -1.75]], solid=[[0, 1.38, -0.05, 2.45, 2.76, 2.1]],
        lamp=[0, 2.0, 0.0], open=[9, 22], level=True, colourNames=['Walls', 'Letters', 'Second line'],
        far=[{'box': [0, 1.05, 0, 2.40, 2.10, 1.90], 'colour': 'A'}, {'box': [0, 2.34, -1.04, 2.50, 0.83, 0.17], 'colour': 'A'}])
TIMBER = {'gracious': ('Gracious Kitchen', '#f4efe2'), 'faithful': ('Faithful Kitchen', '#f4efe2'), 'mercy': ("Mercy's Kitchen", '#f4efe2')}
for k, (name, b) in TIMBER.items():
    sign = P('name-' + k, 0, 2.05, -1.012)
    recipe('timber-' + k, name, '🪵', 'food kiosk kitchen chop bar wood timber slats ' + k, {'a': ['#c23a22', '#1d4f91', '#2f7d4a'], 'b': [b], 'c': []}, [
        P('food-kiosk-timber'), sign,
        P('glass-box', 0.72, 1.067, -0.76),
        P('bofrot-heap', 0.72, 1.095, -0.76, stock=0.72),        # (over 0.7: the middle form leaves it out, its 153 triangles do not fit there)
        P('food-trays', -0.30, 1.067, -0.80, stock=0.2, scale=[0.9, 1, 0.9]),
        P('food-tubs', -1.02, 1.067, -0.86, 8, scale=0.8, jitter=[0.02, 10]),
        P('wok-stove', 0.55, 0.14, 0.32, 180),
        P('fridge', -0.92, 0.14, 0.48, paint={'a': 'A'}),
        P('stool', -0.55, 0, -1.75, paint={'a': 'A'}, jitter=[0.03, 60])],
        [P('food-kiosk-timber-shut'), sign],
        seller={'at': [-0.05, 0.14, -0.28], 'pose': 'stand'}, customers=[[-0.15, -1.50], [0.95, -1.55]], solid=[[0, 1.22, -0.08, 2.66, 2.45, 1.95]],
        lamp=[0, 2.1, 0.0], open=[8, 21], level=True, colourNames=['Stools', 'Letters'],
        far=[{'box': [0, 1.10, 0, 2.60, 2.20, 1.70], 'colour': '#a8733f'}, {'box': [0, 2.25, -0.90, 2.72, 0.55, 0.26], 'colour': '#b98555'}])

recipe('food-joint', 'Fast food joint', '🍗', 'fried rice check check chicken fast food joint glass box banner night street food', {'a': ['#c9302a', '#1f5f8f', '#2f7d4a', '#d9861c'], 'b': ['#f6f1e6'], 'c': []}, [
    P('food-joint'),
    P('food-trays', 0.05, 0.888, -0.395, stock=0.1),
    P('sauce-bottles', -0.45, 0.888, -0.10, 180, jitter=[0.02, 12]),
    P('wok-stove', -0.28, 0, 0.88, 180, jitter=[0.03, 3]),
    P('gas-cylinder', 0.42, 0, 0.95, 60, paint={'a': '#b5482a'}, jitter=[0.03, 50]),
    P('ice-chest', -1.38, 0, -0.20, 84, paint={'a': '#2b5fa3'}, jitter=[0.03, 5]),
    P('table', 1.95, 0, -0.75, 92, jitter=[0.03, 5]),
    P('chair', 1.95, 0, -1.65, 180, paint={'a': 'A'}, jitter=[0.03, 5]),
    P('chair', 1.95, 0, 0.10, paint={'a': 'A'}, jitter=[0.03, 5])],
    seller={'at': [-0.10, 0, 0.32], 'pose': 'stand'}, customers=[[0.10, -1.15], [-0.55, -1.25], [0.75, -1.35]], solid=[[0, 0.68, -0.28, 1.95, 1.36, 0.68]],
    lamp=[0, 1.92, 0.15], open=[11, 23.5], colourNames=['Frame'],
    far=[{'box': [0, 0.45, -0.30, 1.90, 0.88, 0.62], 'colour': 'A'}, {'box': [0, 2.16, 0.14, 2.26, 0.12, 1.90], 'colour': '#8f9394'}])

recipe('noodle-stand', 'Noodle stand', '🍜', 'noodles indomie style eggs fried night street food umbrella cartons', {'a': ['#b3261e', '#c8871a', '#1f6b3a', '#1d4f91'], 'b': ['#ece6d6', '#d9b13b'], 'c': []}, [
    P('umbrella-foot', 0.98, 0, 0.45),
    P('umbrella', 0.98, 0.02, 0.45, tilt=[-4, 7]),
    P('noodle-counter', paint={'a': 'A'}),
    P('noodle-packs', 0.56, 0.891, -0.10, jitter=[0.02, 6]),
    P('egg-trays', 0.14, 0.891, 0.04, 4, stock=0.2, jitter=[0.02, 5]),
    P('sauce-bottles', -0.20, 0.891, -0.22, jitter=[0.02, 10]),
    P('food-tubs', -0.55, 0.891, -0.18, 5, jitter=[0.02, 8]),
    P('wok-stove', -1.42, 0, 0.10, 4, jitter=[0.03, 5]),
    P('gas-cylinder', -1.62, 0, 0.66, 20, paint={'a': '#3f5f8f'}, jitter=[0.03, 60]),
    P('noodle-cartons', 0.35, 0, 1.12, 3),
    P('egg-trays', -0.50, 0, 0.95, 12, jitter=[0.03, 5]),
    P('bench-plank', 0.05, 0, -0.92, 2, jitter=[0.03, 4])],
    [P('noodle-counter', paint={'a': 'A'}), P('bench-plank', 0.02, 0.0, 0.62, 2)],
    seller={'at': [-0.30, 0, 0.60], 'pose': 'stand'}, customers=[[0.10, -0.80], [0.60, -1.35], [-0.70, -1.30]],
    solid=[[0, 0.45, 0, 1.70, 0.90, 0.68], [-1.42, 0.45, 0.10, 0.95, 0.90, 0.50]], lamp=[0.70, 1.85, 0.25], open=[10, 23], colourNames=['Umbrella, counter', 'Umbrella'],
    solid_shut=[[0, 0.45, 0, 1.70, 0.90, 0.68]],
    far_shut=[{'box': [0, 0.45, 0, 1.66, 0.90, 0.64], 'colour': 'A'}],       # (the umbrella goes home)
    far=[{'cone': [0.98, 1.98, 0.45, 1.18, 0.48], 'colour': 'A'}, {'box': [0, 0.45, 0, 1.66, 0.90, 0.64], 'colour': 'A'}])

CLOTHS = {'a': ['#1f6b3a', '#b3261e', '#5b2a6e', '#1d4f91'], 'b': ['#ece6d6', '#d9b13b'], 'c': ['#a8322a', '#2b5fa3', '#2f7d4a']}
recipe('waakye', 'Waakye', '🍛', 'waakye rice beans stew spaghetti gari shito leaves breakfast food table umbrella', CLOTHS, [
    P('umbrella-foot', -0.62, 0, 0.60),
    P('umbrella', -0.62, 0.02, 0.60, tilt=[-5, -5]),
    P('cloth-table'),
    P('waakye-pot', 0.46, 0.742, 0.03, stock=0.05),
    P('stew-pot', 0.00, 0.742, 0.12, jitter=[0.01, 30]),
    P('spaghetti-bowl', -0.36, 0.742, 0.15, jitter=[0.01, 60]),
    P('fried-fish-tray', -0.56, 0.742, -0.12, 20, stock=0.3, scale=0.8),
    P('waakye-leaves', -0.22, 0.742, -0.16, 75, scale=0.9, stock=0.1, jitter=[0.01, 8]),
    P('food-tubs', 0.02, 0.742, -0.27, scale=[0.8, 0.8, 0.6], jitter=[0.01, 4]),
    P('waakye-sign', 1.42, 0, 0.10, -14, paint={'b': 'B'}, jitter=[0.03, 5]),
    P('coal-pot', -1.25, 0, 0.35, 20),
    P('pot-lidded', -1.25, 0.29, 0.35, 10),
    P('bench-plank', -0.10, 0, -1.10, -3, jitter=[0.03, 5]),
    P('stool', 0.50, 0, 0.95, paint={'a': 'C'}, jitter=[0.03, 60])],
    seller={'at': [0.10, 0, 0.70], 'pose': 'stand'}, customers=[[0.35, -0.85], [-0.35, -0.80], [0.95, -1.10], [-1.05, -0.95]],
    solid=[[0, 0.37, 0, 1.60, 0.74, 0.70]], lamp=[-0.30, 1.85, 0.40], open=[6, 14], colourNames=['Umbrella', 'Umbrella, board', 'Stool'],
    far=[{'cone': [-0.62, 1.98, 0.60, 1.18, 0.48], 'colour': 'A'}, {'box': [0, 0.45, 0, 1.58, 0.90, 0.68], 'colour': '#8f6a52'}])
recipe('kenkey', 'Kenkey and fish', '🐟', 'kenkey fried fish pepper shito husk food table umbrella evening', CLOTHS, [
    P('umbrella-foot', 0.60, 0, 0.60),
    P('umbrella', 0.60, 0.02, 0.60, tilt=[-5, 5]),
    P('cloth-table'),
    P('kenkey-basin', 0.46, 0.742, 0.02, stock=0.1),
    P('fried-fish-tray', -0.04, 0.742, -0.10, 30, stock=0.05),
    P('fried-fish-tray', -0.48, 0.742, -0.08, 200, stock=0.45, scale=0.95),
    P('food-tubs', -0.30, 0.742, 0.24, jitter=[0.01, 6]),
    P('basin', -1.18, 0, 0.12, jitter=[0.03, 40]),
    P('coal-pot', 1.28, 0, 0.35, 160),
    P('pot-lidded', 1.28, 0.29, 0.35, 10),
    P('stool', -0.20, 0, 0.95, paint={'a': 'C'}, jitter=[0.03, 60])],
    seller={'at': [0.05, 0, 0.70], 'pose': 'stand'}, customers=[[0.30, -0.85], [-0.45, -0.85], [0.95, -1.05]],
    solid=[[0, 0.37, 0, 1.60, 0.74, 0.70]], lamp=[0.30, 1.85, 0.40], open=[10, 21], colourNames=['Umbrella', 'Umbrella', 'Stool'],
    far=[{'cone': [0.60, 1.98, 0.60, 1.18, 0.48], 'colour': 'A'}, {'box': [0, 0.45, 0, 1.58, 0.90, 0.68], 'colour': '#8f6a52'}])

# ------------------------------------------------------------------ provisions and container shops
# (the shops' shelves: 1.25 x 2.42, their back 0.30 behind their place; the strips hang 0.74 down to theirs)
SHELF, SHELF2 = 'shelf-provisions', 'shelf-provisions-b'
for k, name, body, sign, w, pal in (('gods-time', "God's Time provisions", 'provisions-kiosk', 'sign-gods-time', 0.433, {'a': ['#8f2b22'], 'b': ['#f4ecd6', '#e9d9a6'], 'c': []}),
                                    ('nyame-nae', 'Nyame Nae store', 'provisions-kiosk-painted', 'sign-nyame-nae', 0.367, {'a': ['#2f6f9f', '#3f7f58', '#b8862c', '#a5432e'], 'b': ['#f4ecd6', '#f6f1e6'], 'c': []})):
    s = P(sign, 0, 2.527, -1.02)       # (its foot on the zinc)
    recipe('provisions-' + k, name, '🧺', 'provisions kiosk store container wood boards wawa shop drinks sachet ' + k, pal, [
        P(body), s,
        P(SHELF, 0.58, 0.25, 0.555, scale=[0.92, 0.78, 1]),
        P(SHELF2, -0.58, 0.25, 0.555, scale=[0.92, 0.78, 1]),
        P('counter-goods', 0.48, 1.182, -0.84, stock=0.1),
        P('sachet-strips', -0.58, 1.56, -0.84, scale=[0.72, 0.72, 1], stock=0.2),
        P('water-bags', 1.55, 0, -0.45, 90, jitter=[0.03, 5]),
        P('bench-plank', -1.62, 0, -0.10, 88, jitter=[0.03, 5])],
        [P(body + '-shut'), s],
        seller={'at': [-0.20, 0.24, -0.25], 'pose': 'stand'}, customers=[[-0.30, -1.45], [-0.85, -1.55], [0.50, -1.60]], solid=[[0, 1.25, 0, 2.46, 2.50, 1.86]],
        lamp=[0.25, 1.95, -0.20], open=[6, 22], level=True, colourNames=['Boards', 'Name board'],
        far=[{'box': [0, 1.21, 0, 2.40, 2.42, 1.80], 'colour': 'A' if 'painted' in body else '#8a7862'}, {'box': [0, 2.46, -0.20, 2.76, 0.10, 2.30], 'colour': '#8f9394'}])

STEEL = ['#2f5f9a', '#b0482a', '#2f7a58', '#8a2f2a', '#c08a2a', '#5d6a70']
SHADE = [P('awning-zinc', 0, 0.0, -1.5)]
for k, name, sign, shade in (('blessed-hour', 'Blessed Hour Ventures', 'sign-blessed-hour', False), ('grace-sons', 'Grace & Sons cold store', 'sign-grace-sons', True)):
    s = P(sign, 0, 2.80 if shade else 2.43, -1.50 if shade else -1.505)
    cold = k == 'grace-sons'
    inside = [P('fridge', x, 0.23, 1.10, paint={'a': c}) for x, c in ((-0.95, '#b3221c'), (-0.28, '#2558a8'))] if cold else [P(SHELF, -0.95, 0.245, 1.145), P(SHELF2, 0.32, 0.245, 1.145)]
    recipe('container-' + k, name, '🏪', 'container shop steel store provisions drinks cold ' + k, {'a': STEEL, 'b': ['#f4ecd6', '#f6f1e6'], 'c': []}, [
        P('container-small'), s, P('container-doors', 0, 0.28, -1.50), *(SHADE if shade else []), *inside,
        P(SHELF, 1.295, 0.245, 0.45, 90),
        P('counter-goods', 0.45, 1.032, -0.85, stock=0.1),
        P('cloth-table', 0.20, 0.23, -0.92, scale=[0.95, 1.08, 0.8]),
        P('sachet-strips', -0.45, 1.60, -1.42, scale=[0.8, 1, 1], stock=0.2),
        P('water-bags', 1.25, 0.0, -2.35 if shade else -2.05, 90, jitter=[0.03, 5]),
        P('chair', -1.25, 0, -2.25, 150, paint={'a': '#2b5fa3'}, jitter=[0.03, 5])],
        [P('container-small'), s, P('container-doors-shut', 0, 0.28, -1.50), *(SHADE if shade else [])],
        seller={'at': [0.10, 0.23, -0.15], 'pose': 'stand'}, customers=[[-0.35, -2.05], [0.45, -2.15], [-0.80, -1.95]], solid=[[0, 1.40, 0, 3.30, 2.80, 3.0]],
        lamp=[0, 2.6, 0.10], open=[7, 21], level=True, colourNames=['Container', 'Name board'],
        far=[{'box': [0, 1.39, 0, 3.30, 2.78, 3.0], 'colour': 'A'}] + ([{'box': [0, 2.28, -2.2, 2.80, 0.06, 1.4], 'colour': '#8f9394'}] if shade else []))
s = P('sign-blessed-hour', 1.5, 2.43, -1.225)
recipe('container-20', 'Container shop, 20 ft', '🏪', 'container shop steel store provisions boutique long twenty foot', {'a': STEEL, 'b': ['#f4ecd6', '#f6f1e6'], 'c': []}, [
    P('container-20ft'), s, P('container-doors', 1.5, 0.28, -1.22), P('container-flap', -1.45, 1.25, -1.22),
    P(SHELF, 2.15, 0.245, 0.865), P(SHELF2, 0.88, 0.245, 0.865), P(SHELF2, -0.88, 0.245, 0.865), P(SHELF, -2.15, 0.245, 0.865),
    P('fridge', 0.12, 0.23, 0.78, paint={'a': '#b3221c'}),
    P('counter-goods', -1.0, 1.235, -0.92, stock=0.1), P('cloth-table', -1.45, 0.23, -0.80, scale=[1.2, 1.35, 0.9]),
    P('sachet-strips', 1.05, 1.60, -1.14, scale=[0.75, 1, 1], stock=0.2),
    P('water-bags', 0.02, 0, -1.65, 0, jitter=[0.03, 5]),
    P('bench-plank', -2.2, 0, -2.0, 3, jitter=[0.03, 5])],
    [P('container-20ft'), s, P('container-doors-shut', 1.5, 0.28, -1.22), P('container-flap-shut', -1.45, 1.25, -1.22)],
    seller={'at': [-0.9, 0.23, -0.10], 'pose': 'stand'}, customers=[[1.5, -1.95], [-1.1, -1.95], [-1.8, -2.1]], solid=[[0, 1.40, 0, 6.06, 2.80, 2.44]],
    lamp=[1.5, 2.6, 0.10], open=[7, 20], level=True, colourNames=['Container', 'Name board'],
    far=[{'box': [0, 1.39, 0, 6.06, 2.78, 2.44], 'colour': 'A'}])

f = Path(__file__).with_name('recipes.json')
f.write_text('[\n' + ',\n'.join('  ' + json.dumps(r, ensure_ascii=False) for r in R) + '\n]\n')
print(len(R), 'recipes:', ', '.join(r['id'] for r in R))
