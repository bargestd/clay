"""The beach's kinds (tools/trade/beach/recipes.json), 22 Dec 2026: what the editor places and the beaches are laid out with.
A set is an umbrella over a low table between two benches, the canopy in A and B, the wood in C. New kinds go to the end.
  python3 tools/trade/beach/recipes.py"""
import json
from pathlib import Path

WOODS = ['#a82a24', '#24509a', '#6a3a8c', '#2f7d43', '#d9b32a', '#e9e5da']
PAIRS = [['#e7b91f', '#2a2a2c'], ['#5a3a8e', '#ece8de'], ['#1f8f92', '#ece8de'], ['#2f8a45', '#e2c02c']]
A, B = [p[0] for p in PAIRS], ['#ece8de', '#2a2a2c', '#e2c02c']
out = []


def pc(piece, at=(0, 0, 0), **k):
    return {'piece': piece, 'at': list(at), **k}


def seats(kind, wood=None, z=0.98, top=None):
    """two benches face to face over a table; `wood` the paint its boards take (a slot or a colour), None bare; `top` the table's own"""
    p = {'paint': {'a': wood}} if wood else {}
    return [pc(f'beach-table{kind}', (0, 0, 0), jitter=[0.05, 5], **({'paint': {'a': top}} if top else p)),
            pc(f'beach-bench{kind}', (0, 0, -z), turn=180, jitter=[0.05, 5], **p),
            pc(f'beach-bench{kind}', (0, 0, z), jitter=[0.05, 5], **p)]


def add(id, name, icon, tags, pieces, a, b=(), c=(), names=None, solid=None, customers=(), far=(), **k):
    r = {'id': id, 'name': name, 'icon': icon, 'tags': f'beach sand sea {tags}', 'colours': {'a': list(a), 'b': list(b), 'c': list(c)}, 'pieces': pieces,
         'customers': [list(x) for x in customers], 'solid': solid or [], 'far': list(far),
         # (seen from the air and from along the shore: Quality.tradeLong)
         'long': True, **k}
    if names:
        r['colourNames'] = names
    out.append(r)


def round_(chance, *which, y=0.621):
    """what is being drunk at a table: a round for two or three, that reaches over the edge at no turn (0.6 m of table, 0.19 m of round,
    0.11 m both may be out of place). An umbrella set has a choice of two, not of all four: 500 stand on the two beaches, and each
    one's middle mesh has every round it could have (docs/worklog/drinks-session.md)"""
    return {'any': [f'served-{w}' for w in which], 'at': [0, y, 0], 'jitter': [0.06, 40], 'chance': chance}


ROUNDS = ('beer', 'soft', 'mixed', 'cups')
POLE = (0.52, -0.04, 0.0)
SET_SOLID = [[0, 0.31, 0, 0.95, 0.62, 0.6], [0, 0.44, -0.98, 1.38, 0.88, 0.62], [0, 0.44, 0.98, 1.38, 0.88, 0.62]]
CONE = lambda h=1.95, r=1.45: {'cone': [POLE[0], h, 0, r, 0.57], 'colour': 'A'}
low = lambda c: {'box': [0, 0.25, 0, 1.35, 0.5, 2.5], 'colour': c}
# (one stands by it, two sit on the benches: Quality.barLife; x, z, what they do, which way they face from its front)
WHO = [[-1.15, 0.3], [-0.3, 1.03, 'sit', 0], [0.28, -1.03, 'sit', 180], [0.36, 1.03, 'sit', 0]]
umb = lambda n, **k: pc(f'canopy-{n}', POLE, tilt=[2, -3], jitter=[0.05, 180], **k)

add('beach-set', 'Beach umbrella and benches', '🏖', 'umbrella benches table seats set', seats('', 'C') + [umb('alt'), round_(0.35, 'beer', 'soft')], A, B, WOODS, ['Umbrella 1', 'Umbrella 2', 'Benches'], SET_SOLID, WHO, [CONE(), low('C')])
add('beach-set-rings', 'Ringed umbrella and benches', '🏖', 'umbrella rings hoops benches table set', seats('', 'C') + [
    pc('beach-pad', (0, 0, 0.98), paint={'a': '#d8641c'}, chance=0.6), pc('beach-pad', (0, 0, -0.98), turn=180, paint={'a': '#d8641c'}, chance=0.6), umb('rings', paint={'c': '#d8641c'}), round_(0.35, 'beer', 'cups')], ['#2a5fae', '#2f7d43', '#24509a'], ['#efe9da', '#e2c02c'], WOODS, ['Rings 1', 'Rings 2', 'Benches'], SET_SOLID, WHO, [CONE(), low('C')])
add('beach-set-stripes', 'Striped umbrella and red benches', '🏖', 'umbrella stripes pink blue white benches table set', seats('-bare') + [pc('beach-pad', (0, 0, 0.98), paint={'a': '#a32323'}, chance=0.6), pc('beach-pad', (0, 0, -0.98), turn=180, paint={'a': '#a32323'}, chance=0.6), umb('stripes'), round_(0.35, 'soft', 'cups')],
    ['#c8257d', '#5f9fd0'], ['#efece4'], ['#5f9fd0', '#d58d84'], ['Stripe 1', 'Between', 'Stripe 2'], SET_SOLID, WHO, [CONE(), low('#6b5a48')])
add('beach-set-ghana', 'Ghana umbrella and white benches', '🏖', 'umbrella ghana flag red gold green black star benches table set', seats('', '#e6e2d8') + [
    pc('beach-pad-three', (0, 0, 0.98), chance=0.7), pc('beach-pad-three', (0, 0, -0.98), turn=180, chance=0.5), pc('beach-drape', (0.25, 0, 0.98), chance=0.4), umb('ghana'), round_(0.35, 'beer', 'cups')],
    ['#b8242f'], ['#e8bd4a'], ['#176b43'], ['Red', 'Gold', 'Green'], SET_SOLID, WHO, [CONE(), low('#e6e2d8')])
add('beach-set-wood', 'Beach umbrella and bare benches', '🏖', 'umbrella weathered wood benches table set', seats('-dark') + [umb('alt'), round_(0.35, 'beer', 'mixed')], ['#6d4a34', '#5fa0c8', '#ece8de', '#c9795f'], ['#ece4d2'], [], ['Umbrella 1', 'Umbrella 2'], SET_SOLID, WHO, [CONE(), low('#4d3d30')])
add('beach-set-shut', 'Closed umbrella and bare benches', '🏖', 'umbrella closed folded shut benches table set', seats('-dark') + [pc('canopy-shut', POLE, jitter=[0.05, 180])], ['#54382a', '#7a2a35', '#2a5fae'], ['#e9e0c8'], [], ['Umbrella 1', 'Umbrella 2'], SET_SOLID, (),
    [{'box': [POLE[0], 1.65, 0, 0.32, 1.6, 0.32], 'colour': 'A'}, low('#4d3d30')])
add('beach-seats', 'Beach benches and table', '🪑', 'benches table seats painted wood', seats('', 'A') + [round_(0.35, *ROUNDS)], WOODS, names=['Wood'], solid=SET_SOLID, customers=WHO, far=[low('A')])
add('beach-seats-wood', 'Bare benches and table', '🪑', 'benches table seats weathered wood', [pc('beach-table-bare', jitter=[0.06, 8]), pc('beach-bench-bare', (0, 0, -1.02), turn=180, jitter=[0.08, 9]), pc('beach-chair-bare', (-0.36, 0, 1.0), jitter=[0.05, 12]), pc('beach-chair-bare', (0.42, 0, 1.0), jitter=[0.05, 12])],
    [], solid=SET_SOLID, far=[low('#6b5a48')])
for kind, nm, tg, a, b, c, nn in (('alt', 'Beach umbrella, two colours', 'panels', A, B, [], ['Panels 1', 'Panels 2']), ('rings', 'Beach umbrella, rings', 'rings hoops', ['#2a5fae', '#2f7d43'], ['#efe9da', '#e2c02c'], ['#d8641c', '#b8242f'], ['Rings 1', 'Rings 2', "Cap's brim"]),
                                  ('stripes', 'Beach umbrella, stripes', 'stripes', ['#c8257d', '#5f9fd0'], ['#efece4'], ['#5f9fd0', '#d58d84'], ['Stripe 1', 'Between', 'Stripe 2']),
                                  ('ghana', 'Beach umbrella, Ghana', 'ghana flag black star', ['#b8242f'], ['#e8bd4a'], ['#176b43'], ['Red', 'Gold', 'Green'])):
    add(f'beach-umbrella-{kind}', nm, '⛱', f'umbrella parasol shade {tg}', [pc(f'canopy-{kind}', (0, -0.04, 0), tilt=[3, -3])], a, b, c, nn, [[0, 1, 0, 0.12, 2, 0.12]], far=[{'cone': [0, 1.95, 0, 1.45, 0.57], 'colour': 'A'}])
add('beach-umbrella-shut', 'Beach umbrella, closed', '⛱', 'umbrella parasol folded closed', [pc('canopy-shut', (0, -0.04, 0), tilt=[1, -2])], ['#54382a', '#7a2a35', '#2a5fae'], ['#e9e0c8'], [], ['Panels 1', 'Panels 2'], [[0, 1.2, 0, 0.3, 2.4, 0.3]],
    far=[{'box': [0, 1.65, 0, 0.32, 1.6, 0.32], 'colour': 'A'}])
add('beach-bench', 'Beach bench', '🪑', 'bench seat slatted wood', [pc('beach-bench')], WOODS, names=['Wood'], solid=[[0, 0.44, 0, 1.38, 0.88, 0.62]], far=[{'box': [0, 0.25, 0, 1.35, 0.4, 0.6], 'colour': 'A'}])
add('beach-chair', 'Beach chair', '🪑', 'chair seat slatted wood', [pc('beach-chair')], WOODS, names=['Wood'], solid=[[0, 0.44, 0, 0.68, 0.88, 0.62]], far=[{'box': [0, 0.25, 0, 0.66, 0.4, 0.6], 'colour': 'A'}])
add('beach-table', 'Beach table', '🪵', 'table slatted wood', [pc('beach-table')], WOODS, names=['Wood'], solid=[[0, 0.31, 0, 0.95, 0.62, 0.6]], far=[{'box': [0, 0.31, 0, 0.95, 0.62, 0.6], 'colour': 'A'}])
add('beach-plastic', 'Plastic chairs and table', '🪑', 'plastic table chairs drinking spot', [pc('table', paint={'a': 'A', 'b': 'A', 'c': 'A'}, jitter=[0.05, 10])] + [pc('chair', (x, 0, z), turn=t, paint={'a': 'A'}, jitter=[0.08, 18]) for x, z, t in ((-0.35, 0.64, 0), (0.4, 0.66, 0), (-0.3, -0.64, 180), (1.0, 0.0, 90))] + [round_(0.5, *ROUNDS, y=0.753)],
    ['#e9e7e0', '#e9e7e0', '#d9b32a', '#24509a', '#a82a24'], names=['Plastic'], solid=[[0, 0.38, 0, 1.2, 0.76, 0.6]], customers=[[-0.35, 0.71, 'sit', 0], [0.4, 0.73, 'sit', 0], [-0.3, -0.71, 'sit', 180]], far=[{'box': [0, 0.4, 0, 1.2, 0.7, 0.6], 'colour': 'A'}])
add('beach-loungers', 'Loungers under a straw parasol', '🏝', 'lounger sun bed straw thatch parasol hotel', [pc('parasol-straw', (0, -0.04, 0.35)), pc('beach-lounger', (-0.72, 0, 0), jitter=[0.05, 5]), pc('beach-lounger', (0.72, 0, 0), jitter=[0.05, 5])], ['#2a6f9e', '#efece4', '#2f8a86'], names=['Cushions'],
    solid=[[-0.72, 0.25, 0, 0.64, 0.5, 1.85], [0.72, 0.25, 0, 0.64, 0.5, 1.85]], far=[{'cone': [0, 1.90, 0.35, 1.46, 0.98], 'colour': '#8a7b65'}, {'box': [0, 0.95, 0.35, 0.09, 1.9, 0.09], 'colour': '#4a3222'}, {'box': [0, 0.3, 0, 2.0, 0.25, 1.8], 'colour': 'A'}])
add('beach-lounger', 'Lounger', '🛏', 'lounger sun bed', [pc('beach-lounger')], ['#2a6f9e', '#efece4', '#2f8a86'], names=['Cushions'], solid=[[0, 0.25, 0, 0.64, 0.5, 1.85]], far=[{'box': [0, 0.3, 0, 0.64, 0.25, 1.8], 'colour': 'A'}])
add('beach-parasol-straw', 'Straw parasol', '🏝', 'straw thatch parasol palm umbrella', [pc('parasol-straw', (0, -0.04, 0))], [], solid=[[0, 1, 0, 0.14, 2, 0.14]], far=[{'cone': [0, 1.90, 0, 1.46, 0.98], 'colour': '#8a7b65'}, {'box': [0, 0.95, 0, 0.09, 1.9, 0.09], 'colour': '#4a3222'}])
P4 = lambda w, l, h: [[x, h / 2, z, 0.12, h, 0.12] for x in (-w, w) for z in (-l, l)]
add('beach-tent-peak', 'Peaked marquee', '⛺', 'tent marquee canopy white event', [pc('tent-peak')], ['#f1efe9'], names=['Cloth'], solid=P4(1.96, 1.96, 2.3), far=[{'cone': [0, 2.1, 0, 2.5, 1.9], 'colour': '#e9e7e1'}])
add('beach-tent', 'Ridge tent', '⛺', 'tent canopy gazebo black purple green', [pc('tent-ridge')], ['#2b2b2e', '#2b2b2e', '#5b2f68', '#8a9a3c', '#6b4240'], names=['Cloth'], solid=P4(1.48, 2.2, 2.1), far=[{'box': [0, 2.3, 0, 3, 0.75, 4.5], 'colour': 'A'}])
add('beach-tyres', 'Half-buried tyres', '🛞', 'tyres row marker sand', [pc('tyre-half', (-1.5 + 0.75 * q, 0, 0), jitter=[0.02, 5], paint={'a': 'ABC'[q % 3]}) for q in range(5)], ['#e9e5da', '#26262a'], ['#a82a24', '#26262a'], ['#d9b32a', '#26262a'],
    ['Tyres 1', 'Tyres 2', 'Tyres 3'], [[0, 0.15, 0, 3.6, 0.3, 0.25]], far=[{'box': [0, 0.13, 0, 3.6, 0.26, 0.2], 'colour': '#2c2b2b'}])
add('beach-grill', 'Beach grill', '🍢', 'grill kebab chicken fish food seller drinks ice chest', [pc('drum-grill', (-0.45, 0, 0)), pc('beach-table', (0.62, 0, 0), paint={'a': 'C'}), pc('ice-chest', (1.4, 0, 0.35), turn=80, paint={'a': '#2b5fa3'}), pc('food-tubs', (0.835, 0.62, -0.05)), pc('fried-fish-tray', (0.36, 0.62, 0.05), stock=0.2),
    pc('charcoal-bag', (-1.2, 0, 0.5)), pc('canopy-alt', (0.1, -0.04, 0.55), tilt=[3, 0])], A, B, WOODS, ['Umbrella 1', 'Umbrella 2', 'Table'], [[-0.45, 0.4, 0, 0.9, 0.8, 0.7], [0.62, 0.31, 0, 0.95, 0.62, 0.6]], [[0.1, -0.95], [-0.7, -1.0]],
    [{'cone': [0.1, 1.95, 0.55, 1.45, 0.57], 'colour': 'A'}, {'box': [0, 0.35, 0, 2.2, 0.7, 0.6], 'colour': '#4d4038'}], seller={'at': [0.0, 0, 0.75], 'pose': 'stand'})
# ---- the bars' (pipeline/accra_pipeline/beach.py bars(): along each counter and back shelf, in the kitchens and on the
# floors of blender/sites/beach-bars.json; each stands on the bar's floor, its foot at the floor's height)
TOP, BOARDS = 1.08, (0.98, 1.38, 1.75)
bar = lambda id, name, icon, tags, pieces, **k: add(id, name, icon, f'bar {tags}', pieces, k.pop('a', []), long=False, **k)
bar('bar-shelf', "Bar's back shelf, stocked", '🍾', 'shelf bottles drinks', # (tools/trade/drinks: beers and minerals low, bitters and spirits over them, glasses and cups at the top)
    [pc('row-beers-half', (-0.252, BOARDS[0], 0.0)), {'any': ['row-soft-half', 'row-pet-half'], 'at': [0.252, BOARDS[0], 0.0]}, pc('row-bitters-half', (-0.252, BOARDS[1], 0.0)), pc('row-spirits-half', (0.252, BOARDS[1], 0.0)),
     {'any': ['row-spirits-half', 'row-bitters-half', 'row-mixed-half'], 'at': [-0.252, BOARDS[2], 0.0]}, {'any': ['cup-stack', 'row-glasses-half'], 'at': [0.255, BOARDS[2], 0.0]}],
    far=[{'box': [0, 1.5, 0, 1.0, 0.75, 0.1], 'colour': '#5b4a33'}])
SERVES = [[-0.45, -0.95, 'drink', 200], [0.4, -0.92]]
# (nothing stands at x -0.42 of `bar-counter`: each bar has a sign of its own there, in its model; 22 Dec 2026)
bar('bar-counter', "Bar counter's drinks, with a barman", '🍹', 'counter drinks cups bottles barman', [pc('cup-stack', (0.05, TOP, 0.12)), {'any': ['row-bitters-half', 'row-beers-half', 'row-mixed-half', 'bottle-row'], 'at': [0.44, TOP, 0.08], 'jitter': [0.012, 3]},
    {'any': ['served-beer', 'served-mixed', 'tray-tots', 'mugs-drawn', 'pair-sunrise'], 'at': [0.0, TOP, -0.13], 'jitter': [0.03, 25], 'chance': 0.8, 'paint': {'a': '#d8246c'}}, pc('sauce-bottles', (0.46, TOP, -0.20), jitter=[0.03, 20], chance=0.5)],
    # (`room`: its tots would come out of the air at 12 m on Low, tools/trade/pack.py)
    customers=SERVES, seller={'at': [0.05, 0, 0.78], 'pose': 'stand'}, far=[{'box': [0, TOP + 0.1, 0, 1.1, 0.2, 0.15], 'colour': '#6a5436'}], room=740)
bar('bar-counter-food', "Bar counter's food", '🍗', 'counter food fish glass box', [pc('glass-box', (-0.35, TOP, 0.03)), pc('bofrot-heap', (-0.35, TOP + 0.085, 0.03), stock=0.3), pc('fried-fish-tray', (0.35, TOP, 0.0), stock=0.2), pc('sauce-bottles', (0.0, TOP, 0.18))],
    customers=[[0.35, -0.95], [-0.4, -0.98, 'drink', 170]], far=[{'box': [-0.2, TOP + 0.2, 0, 0.9, 0.35, 0.4], 'colour': '#8f6f45'}])
bar('bar-counter-cold', "Bar counter's cold drinks", '🧃', 'counter juice dispenser cold', [pc('dispenser', (-0.25, TOP, 0.0)), {'any': ['juice-berry', 'juice-orange', 'juice-sobolo', 'juice-tiger'], 'at': [-0.25, TOP, 0.0]}, pc('cup-stack', (0.28, TOP, 0.1)), pc('bottle-row-sobolo', (0.45, TOP, -0.12), jitter=[0.03, 8])],
    customers=[[0.3, -0.95, 'drink', 185]], far=[{'box': [-0.1, TOP + 0.25, 0, 0.8, 0.45, 0.4], 'colour': '#7a4a3a'}])
bar('bar-kitchen', "Bar's kitchen", '🍳', 'kitchen cook stove gas pots fridge crates', [pc('wok-stove', (-0.15, 0, 0.0)), pc('gas-cylinder', (-0.95, 0, 0.1)), pc('fridge', (0.85, 0, 0.0)), pc('pot-lidded', (1.45, 0, -0.05)), pc('crate-lager', (-1.4, 0, 0.0), jitter=[0.02, 5], paint={'a': '#d2920f'}), pc('crate-kola', (-1.4, 0.304, 0.0), jitter=[0.02, 7], paint={'a': '#b3161d'})],
    seller={'at': [-0.15, 0, -0.62], 'pose': 'stand'}, solid=[[-0.15, 0.5, 0, 1.14, 1.0, 0.52], [0.85, 0.95, 0, 0.6, 1.9, 0.64], [-1.4, 0.3, 0, 0.5, 0.6, 0.35]], far=[{'box': [0.85, 0.95, 0, 0.6, 1.9, 0.6], 'colour': '#d9d9d6'}, {'box': [-0.2, 0.5, 0, 1.1, 1.0, 0.5], 'colour': '#77787a'}])
bar('bar-prep', "Bar's kitchen table", '🔪', 'kitchen table fish tubs eggs pot', [pc('cloth-table'), pc('fried-fish-tray', (-0.5, 0.74, 0.0), jitter=[0.03, 20]), pc('food-tubs', (0.05, 0.74, 0.12), jitter=[0.03, 8]), pc('egg-trays', (0.55, 0.74, 0.05), jitter=[0.03, 12]), pc('stew-pot', (0.02, 0.74, -0.16), jitter=[0.03, 40]), pc('basin', (1.15, 0, 0.0)), pc('oil-bottles', (-0.95, 0, 0.05), jitter=[0.04, 20])],
    solid=[[0, 0.38, 0, 1.6, 0.76, 0.7]], far=[{'box': [0, 0.42, 0, 1.6, 0.8, 0.7], 'colour': '#8a7f74'}])
bar('bar-stores', "Bar's crates and water", '📦', 'crates water bags bucket stores', [pc('crate-lager', (-0.72, 0.304 * y, 0.02), jitter=[0.014, 5], paint={'a': '#d2920f'}, chance=(1, 1, 0.7)[y]) for y in range(3)] + [pc('crate-kola', (-0.29, 0.248 * y, 0.02), jitter=[0.014, 5], paint={'a': '#b3161d'}, chance=(1, 0.9)[y]) for y in range(2)] +
    [pc('crate-stout', (0.16, 0, 0.02), jitter=[0.014, 6], paint={'a': '#1c1a1c'}), pc('crate-gold', (0.16, 0.248, 0.02), jitter=[0.016, 8], paint={'a': '#0f5a34'}, chance=0.6)] + [pc('water-bags', (0.95, 0, 0.0), jitter=[0.03, 6]), pc('bucket', (-1.1, 0, -0.05))],
    solid=[[-0.3, 0.4, 0, 1.1, 0.85, 0.4], [0.95, 0.3, 0, 0.9, 0.6, 0.7]], far=[{'box': [-0.35, 0.4, 0, 1.05, 0.8, 0.35], 'colour': '#77756f'}, {'box': [0.95, 0.3, 0, 0.9, 0.6, 0.7], 'colour': '#c9d2d8'}])
# (drawn up to the table: who sits there has their hands on it, its edge 38 cm before the hips; 25 Dec 2026)
CHAIRS = [(-0.32, 0.6, 0), (0.32, 0.6, 0), (-0.32, -0.6, 180), (0.32, -0.6, 180)]
SAT = [[x, round(z + (0.06 if z > 0 else -0.06), 2), 'sit', t] for x, z, t in CHAIRS]
PLASTIC = ['#e9e7e0', '#24509a', '#a82a24', '#d9b32a', '#2f7d43']
seat4 = [pc('chair', (x, 0, z), turn=t, paint={'a': 'A'}, jitter=[0.04, 9]) for x, z, t in CHAIRS]
table4 = pc('table', paint={'a': 'A', 'b': 'A', 'c': 'A'}, jitter=[0.02, 3])
T, low4 = 0.753, [{'box': [0, 0.4, 0, 1.2, 0.72, 1.45], 'colour': 'A'}]
bar('bar-table', 'Bar table with drinks', '🍻', 'table chairs drinks bottles plastic', [table4, *seat4, {'any': ['table-round', 'served-beer', 'served-soft', 'served-mixed', 'mugs-drawn', 'pair-lagoon'], 'at': [-0.05, T, 0.0], 'jitter': [0.05, 14], 'chance': 0.9}], a=PLASTIC, names=['Plastic'], customers=SAT, solid=[[0, 0.38, 0, 1.2, 0.76, 0.6]], far=low4)
bar('bar-table-food', 'Bar table with food', '🍽', 'table chairs food fish plates plastic', [table4, *seat4, pc('fried-fish-tray', (-0.25, T, 0.0), jitter=[0.03, 40], stock=0.3), pc('sauce-bottles', (0.12, T, 0.1), jitter=[0.03, 30]), pc('food-tubs', (0.32, T, -0.08), jitter=[0.03, 12])], a=PLASTIC, names=['Plastic'], customers=SAT, solid=[[0, 0.38, 0, 1.2, 0.76, 0.6]], far=low4)
bar('bar-table-two', 'Small bar table for two', '🥂', 'table chairs two drinks', [pc('table-small'), pc('beach-chair', (0, 0, 0.62), paint={'a': 'A'}, jitter=[0.04, 7]), pc('beach-chair', (0, 0, -0.62), turn=180, paint={'a': 'A'}, jitter=[0.04, 7]), {'any': ['served-mixed', 'served-beer', 'served-soft', 'pair-sunrise', 'pair-lagoon', 'pair-rocks'], 'at': [0.0, 0.652, 0.0], 'jitter': [0.04, 40], 'chance': 0.9}],
    a=WOODS, names=['Wood'], customers=[[0, 0.68, 'sit', 0], [0, -0.68, 'sit', 180]], solid=[[0, 0.33, 0, 0.64, 0.65, 0.6]], far=[{'box': [0, 0.4, 0, 0.64, 0.6, 1.45], 'colour': 'A'}])
bar('bar-music', 'Loudspeakers and a dance floor', '🔊', 'music speakers dancing party', [pc('speaker-stack', (-0.95, 0, 0.0), turn=-8), pc('speaker-stack', (0.95, 0, 0.0), turn=8)],
    customers=[[-0.7, -1.5, 'dance', 200], [0.6, -1.4, 'dance', 150], [-0.1, -2.3, 'dance', 10], [1.2, -2.2, 'dance', 60]], solid=[[-0.95, 0.67, 0, 0.62, 1.33, 0.5], [0.95, 0.67, 0, 0.62, 1.33, 0.5]], far=[{'box': [-0.95, 0.67, 0, 0.6, 1.33, 0.46], 'colour': '#2a2725'}, {'box': [0.95, 0.67, 0, 0.6, 1.33, 0.46], 'colour': '#2a2725'}])
bar('bar-shelf-b', "Bar's back shelf, bottles and cartons", '🍾', 'shelf bottles drinks cartons cups', [pc('bottle-row-sobolo', (-0.27, BOARDS[0], 0.0), jitter=[0.02, 3]), pc('sauce-bottles', (0.2, BOARDS[0], 0.0), jitter=[0.02, 5]), pc('egg-trays', (0.27, BOARDS[1], 0.0), jitter=[0.01, 3]),
    pc('cup-stack', (-0.38, BOARDS[1], 0.0)), pc('bottle-row', (-0.05, BOARDS[1], 0.0), jitter=[0.02, 3]), pc('row-spirits-half', (-0.25, BOARDS[2], 0.0)), pc('oil-bottles', (0.28, BOARDS[2], 0.0), jitter=[0.02, 6])], far=[{'box': [0, 1.5, 0, 1.0, 0.75, 0.1], 'colour': '#5b4a33'}])
# (as `beach-seats`, the table painted by itself: Kobina's tenth picture)
add('beach-seats-top', 'Beach benches, white-topped table', '🪑', 'benches table seats painted wood white top', seats('', 'A', top='B') + [round_(0.75, *ROUNDS)], WOODS, ['#efece4'], names=['Benches', 'Table'], solid=SET_SOLID, customers=WHO, far=[low('A')])
# (the magenta canopy and the food seller's lit case of Kobina's tenth picture; what is in the case thins out over the day)
add('beach-tent-pop', 'Pop-up gazebo', '⛺', 'tent canopy gazebo stall party event shade', [pc('tent-gazebo')], ['#c8206e', '#1d5fa8', '#e9e7e0', '#b8241c', '#2f7d43', '#e2b400'], names=['Cloth'], solid=P4(1.465, 1.465, 2.3),
    far=[{'cone': [0, 2.1, 0, 1.95, 1.15], 'colour': 'A'}])
add('food-case', 'Glass food case', '🥧', 'food glass case showcase bofrot pie fish chicken seller street', [pc('food-case'), pc('bofrot-heap', (-0.22, 0.655, 0.0), jitter=[0.02, 180], stock=0.4), pc('egg-trays', (0.21, 0.655, 0.03), jitter=[0.02, 5], stock=0.7),
    pc('fried-fish-tray', (-0.21, 1.003, 0.0), jitter=[0.01, 8], stock=0.3), pc('food-tubs', (0.2, 1.003, 0.04), jitter=[0.015, 5]), pc('sauce-bottles', (-0.05, 1.323, 0.05), jitter=[0.12, 30])],
    ['#eef2f2', '#7fb6c9', '#2f6fb0', '#d9b32a'], names=['Frame'], solid=[[0, 0.83, 0, 0.96, 1.66, 0.5]], customers=[[0.1, -0.85]], far=[{'box': [0, 1.15, 0, 0.96, 1.0, 0.5], 'colour': '#c9cfc6'}, {'box': [0, 0.35, 0, 0.9, 0.6, 0.44], 'colour': '#8f9494'}],
    seller={'at': [0.0, 0, 0.72], 'pose': 'stand'}, lamp=[0, 1.5, -0.16])
(Path(__file__).parent / 'recipes.json').write_text('[\n' + ',\n'.join('  ' + json.dumps(r, ensure_ascii=False) for r in out) + '\n]\n')
print(len(out), 'kinds')
