"""The shops' goods laid out and looked at square on (19 Dec 2026): eight shelf walls of 1.2 x 2.4 m, the strips of goods that stand
on a counter and the ones that hang in the opening, each a picture of real models (kit.py) with its colour, normals,
roughness, depth and shade. pictures.py makes the game's textures of them.

Goods keep inside cells of 0.3 m (clothes 0.6) and inside their row, so the shader may take any cell from anywhere and no wall
reads as the one beside it.

  python3 tools/trade/slot.py /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/trade/shops/goods.py -- [name,name|all] [px a metre]
"""
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kit  # noqa: E402
import stock  # noqa: E402
from kit import PRODUCT, garment, hung, mat, mesh, plain, product, put, s_box, s_fold, s_grid, s_lathe, shoe, tube  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
BOARD = 0.022
FLAT = ('tin', 'box', 'corned', 'sardine', 'pack:44', 'pack:101', 'pack:93', 'roll4')          # what something can be laid on
TOP = ('tea', 'sugar', 'matches', 'soap', 'sardine', 'biscuits', 'toothpaste', 'paste-small')


def carcass(rows, board, wall, depth=0.30, front=0.0, uprights=True, height=2.4):
    """back wall and shelf boards"""
    P, F = s_box(1.4, height + .2, .02)
    put(plain('wall', P, F, wall, smooth=False, rough=.9), (.6, depth + .01, -.1))
    for r in range(rows + 1):
        P, F = s_box(1.4, BOARD, depth - front)
        put(plain('board', P, F, board, smooth=False, rough=.6), (.6, front + (depth - front) / 2, height - r * height / rows))


def cell(pid, v, x, z, rnd, room, w=.3, front=.012, dep=.28):
    """one cell's goods: so many across, so many high"""
    _, shape, (pw, ph, pd), style, (nx, nz, ny), vs = PRODUCT[pid]
    nz = min(nz, max(1, int((room - .004) / ph)))
    nz -= rnd.random() < .22 and nz > 1
    two = rnd.random() < .3 and nx > 1
    step = w / nx
    y0 = front + rnd.random() * .02
    for i in range(nx):
        vv = (v + (1 if two and i >= nx / 2 else 0)) % len(vs)
        me = product(pid, vv)
        n = nz
        first = 1 if rnd.random() < .07 and nz == 1 and ny > 1 else 0
        for j in range(n):
            for k in range(first, ny):
                if y0 + (k + 1) * pd > dep + .01:
                    break
                t = rnd.gauss(0, .06 if style in kit.ROUND else .022)
                put(me, (x + (i + .5) * step + rnd.gauss(0, .0012), y0 + pd / 2 + k * pd * 1.02 + rnd.random() * .004, z + j * ph), t)
    # (a shop packed to the next board: small boxes laid on what is flat on top)
    left = room - nz * ph
    if shape in FLAT and rnd.random() < .75:
        o = rnd.choice([q for q in TOP if PRODUCT[q][2][1] < left - .004] or [None])
        if o:
            (tw, th, td), (tn, _, _) = PRODUCT[o][2], PRODUCT[o][4]
            m = min(int((left - .004) / th), 4)
            for i in range(tn):
                for j in range(max(1, m - rnd.randrange(2))):
                    for k in range(2):
                        put(product(o, v % len(PRODUCT[o][5])), (x + (i + .5) * w / tn, y0 + td * (k + .5) + .01, z + nz * ph + j * th), rnd.gauss(0, .03))


def shelves(fam, rows, seed, order, board, wall):
    rnd = random.Random(seed)
    carcass(rows, board, wall)
    hr = 2.4 / rows
    for q, (pid, v) in enumerate(order):
        r, c = divmod(q, 4)
        z = 2.4 - (r + 1) * hr + BOARD
        if PRODUCT[pid][3] == 'hair' and PRODUCT[pid][1] == 'pouch-flat':
            hooks(pid, v, c * .3, 2.4 - r * hr - .006, rnd, 3)
        else:
            cell(pid, v, c * .3, z, rnd, hr - BOARD)


def deal(fam, n, seed, heavy=()):
    """every product once, then again in its other labels, mixed"""
    rnd = random.Random(seed)
    out, k = [], 0
    while len(out) < n:
        p = list(fam)
        rnd.shuffle(p)
        out += [(q[0], (k + rnd.randrange(len(q[5]))) % len(q[5])) for q in p]
        k += 1
    return out[:n]


def provisions(a):
    o = deal(stock.PROVISIONS, 28 * 2, 11)
    o = o[:28] if a == 0 else [(p, v + 1) for p, v in o[28 - 4:28]] + o[32:56]
    o = [(p, v % len(PRODUCT[p][5])) for p, v in o]
    shelves(None, 7, 20 + a, o, '#b9a88c' if a == 0 else '#d9d6cc', '#cfd6cf' if a == 0 else '#c9c2b0')


def hooks(pid, v, x, ztop, rnd, deep, wall=.30):
    """cards and packs on a hook"""
    _, shape, (w, h, d), style, (nx, _, _), vs = PRODUCT[pid]
    step = .3 / nx
    for i in range(nx):
        n = max(1, deep - (rnd.random() < .35))
        vv = (v + (rnd.random() < .25)) % len(vs)
        cx = x + (i + .5) * step
        for k in range(n):
            y = wall - .03 - (k + .5) * max(d, .012) * 1.15
            o = put(product(pid, vv), (cx + rnd.gauss(0, .001), y, ztop - h - .014), rnd.gauss(0, .05), roll=rnd.gauss(0, .012))
            if shape == 'card' and k == n - 1:
                body(style, cx, y - .001, ztop - h - .014, w, h, rnd)
        put(tube('peg', [(0, 0, 0), (0, -.09, 0), (0, -.094, .008)], .0018, '#d4d6d8', metal=1), (cx, wall - .0, ztop - .012))


def body(style, x, y, z, w, h, rnd):
    """what the card holds, on its front"""
    if style == 'case':
        P, F = s_box(.07, .142, .009, .004)
        put(plain('case' + (c := rnd.choice(['#d92d2a', '#1b1a1c', '#2a62c9', '#f1c40f', '#e26aa6', '#4fae7a', '#e9e6df', '#6b3fa0'])), P, F, c, rough=.35), (x, y - .006, z + .012))
        P, F = s_box(.024, .03, .002, .0008)
        put(plain('lens', P, F, '#0c0d10', rough=.2), (x - .018, y - .0118, z + .115))
    elif style == 'charger':
        P, F = s_box(.042, .058, .026, .005)
        put(plain('chg' + (c := rnd.choice(['#f1f1ee', '#1b1a1c'])), P, F, c, rough=.35), (x, y - .014, z + .045))
    elif style in ('cable', 'earphones'):
        c = rnd.choice(['#f4f3ef', '#1b1a1c', '#d92d2a', '#2a62c9'])
        pts = [(.024 * math.cos(a) * (1 + .06 * math.sin(3 * a)), -.004 - .002 * a / 6.28, .075 + .036 * math.sin(a)) for a in np.linspace(0, 6.28 * 3.2, 70)]
        put(tube('coil' + c, pts, .0019, c, n=6, rough=.5), (x, y, z))
        for s in (-1, 1):
            if style == 'cable':
                P, F = s_box(.011, .026, .006, .0015)
                put(plain('plug' + c, P, F, c), (x + s * .012, y - .008, z + .028))
            else:
                P, F = s_lathe([(0, 0), (.006, .001), (.0065, .008), (.003, .016), (0, .017)], 14)
                put(plain('bud' + c, P, F, c), (x + s * .012, y - .014, z + .112), tilt=1.2)
    elif style == 'guard':
        P, F = s_box(.068, .14, .002, .0006)
        put(plain('glass', P, F, '#a9c3cf', rough=.08), (x, y - .003, z + .014))


def phones():
    o = deal(stock.PHONES, 32, 5)
    rnd = random.Random(8)
    P, F = s_box(1.4, 2.6, .02)
    put(plain('wallp', P, F, '#e7e4da', smooth=False, rough=.7), (.6, .13, -.1))
    for k in range(17):                      # (the board's grooves the hooks slide in)
        P, F = s_box(1.4, .006, .004)
        put(plain('groove', P, F, '#57534a', smooth=False), (.6, .1195, 2.4 - k * .15 - .002))
    for q, (pid, v) in enumerate(o):
        r, c = divmod(q, 4)
        hooks(pid, v, c * .3, 2.4 - r * .3 - .008, rnd, 3 if PRODUCT[pid][2][2] < .02 else 1 if PRODUCT[pid][2][2] > .06 else 2, wall=.12)


def packed(x0, names, rnd, z, w=.6):
    """a full rail seen across: the clothes' edges"""
    put(tube('rail', [(0, 0, 0), (w, 0, 0)], .011, '#b9bcc0', metal=1), (x0, .25, z))
    n = len(names)
    for i, g in enumerate(names):
        hung(g, (x0 + .045 + (w - .09) * i / (n - 1), .25, z), turn=math.radians(90 + rnd.uniform(-13, 13)) * (1 if rnd.random() < .5 else -1), rnd=rnd, scale=.98)


def faced(x0, front, behind, rnd, z, w=.6, s=.97):
    put(tube('rail', [(0, 0, 0), (w, 0, 0)], .011, '#b9bcc0', metal=1), (x0, .17, z))
    for k, (g, dx) in enumerate(behind):
        hung(g, (x0 + w / 2 + dx, .235 - .01 * k, z), turn=rnd.gauss(0, .1), rnd=rnd, scale=s * .97)
    for k, (g, dx) in enumerate(front):
        hung(g, (x0 + w / 2 + dx, .1 - .035 * k, z), turn=rnd.gauss(0, .07), roll=rnd.gauss(0, .012), rnd=rnd, scale=s)


def clothes(a):
    rnd = random.Random(31 + a)
    P, F = s_box(1.4, 2.6, .02)
    put(plain('wall', P, F, '#cfcabd', smooth=False, rough=.9), (.6, .31, -.1))
    z = [2.4 - .05, 1.2 - .05]
    mid = [2.4 - .65, 1.2 - .65]
    if a == 0:
        faced(0, [('shirt-wax', 0)], [('polo', -.02), ('shirt-check', .015)], rnd, z[0])
        packed(.6, ['tee-red', 'polo-stripe', 'shirt-white', 'tee-black', 'jersey', 'shirt-check', 'polo', 'tee-white', 'shirt-wax2', 'tee-red', 'vest'], rnd, z[0])
        faced(0, [('dress-wax', 0)], [('dress-plain', -.03), ('dress-wax2', .03)], rnd, z[1])
        faced(.6, [('jeans', -.07), ('khaki', .06)], [('trousers', 0)], rnd, z[1], s=.95)
    else:
        faced(0, [('kaba', 0)], [('kaba2', -.03), ('dress-wax2', .04)], rnd, z[0])
        for zz, g in ((z[0], ('kids-dress', 'kids-wax')), (mid[0], ('shorts', 'shorts'))):
            faced(.6, [(g[0], -.14), (g[1], .14)], [], rnd, zz, s=.78 if g[0] != 'shorts' else .55)
        packed(0, ['dress-wax', 'kaba', 'dress-plain', 'skirt-wax', 'dress-wax2', 'kaba2', 'dress-wax', 'jeans-dark', 'dress-wax2', 'smock', 'skirt-wax'], rnd, z[1])
        faced(.6, [('tee-black', 0)], [('polo-stripe', 0), ('jersey', .02)], rnd, z[1])
    # what is folded, under the short things
    fl = [(.15, 1.2), (.45, 1.2), (.75, 1.2), (1.05, 1.2)] if a == 0 else [(.75, 0), (1.05, 0), (.75, 1.2), (1.05, 1.2)]
    for x, zz in fl:
        P, F = s_box(.3, .018, .28)
        put(plain('ledge', P, F, '#b9a88c', smooth=False), (x, .15, zz))
        fold_stack(x, zz + .018, (.28 if a == 0 else .22 if zz == 0 else .13) * (1 if x != 1.05 or a else .5), rnd, lambda: rnd.choice(['own', 'plain']) + str(rnd.randrange(14)), w=.27, h=(.016, .024))


SHOE_LIST = [('clogs', None), ('clogs', '#d9486e'), ('clogs', '#2b57b0'), ('sneakers', '#d9a521'), ('sneakers', '#b3262a'), ('suede-sneaker', '#27406b'), ('police-derby-shoes', None),
             ('slides', None), ('slides', '#c93a2e'), ('slides', '#e0b23a'), ('flip-flops', '#1f4fa3'), ('flip-flops', '#c3201f'), ('flip-flops', '#1d7a3c'), ('high-heels', None),
             ('mary-janes', None), ('leather-shoes', '#5c3018'), ('cebo', None), ('suede-sneaker', '#e4e1da'), ('spiky-sandals', None), ('flip-flops', '#e8731c')]


def shoes():
    rnd = random.Random(4)
    hr = 2.4 / 11
    carcass(11, '#e9e6de', '#dcd7cb', depth=.29, front=.115)
    o = []
    while len(o) < 44:
        p = SHOE_LIST[:]
        rnd.shuffle(p)
        o += p
    for q in range(44):
        r, c = divmod(q, 4)
        x, z = c * .3, 2.4 - (r + 1) * hr + BOARD
        m, t = o[q]
        if m in ('flip-flops', 'slides', 'clogs', 'mary-janes', 'spiky-sandals') or rnd.random() < .45:      # a pair, toes out
            s = .94 if m != 'spiky-sandals' else .86
            for sd, dx in (('R', -.062), ('L', .062)):
                put(shoe(m, sd, t), (x + .15 + dx, .15, z), rnd.gauss(0, .05), scale=s)
        else:                                                       # one seen from its side, its fellow behind
            d = rnd.choice((-1, 1))
            put(shoe(m, 'L' if d > 0 else 'R', t), (x + .15, .17, z), d * (1.571 - .28), scale=.98)


def fold_mesh(cloth, rnd, w, h, d):
    P, F, c = s_fold(w, h, d, rnd)
    ou, ov = rnd.random(), rnd.random()
    n = len(P) // c
    q = P[:c]
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]) / .36
    uv = np.array([((P[i * c + k, 0]) / .36 + ou, run[k] + ov) for i in range(n) for k in range(c)])
    return mesh('fold', P, F, uv=uv, smooth=True, mats=[mat('cl-' + cloth, kit.SRC / 'cloth' / f'{cloth}.png', rough=.8, scale=1.0)], angle=70)


def fold_stack(x, z, room, rnd, pick, w=.27, d=.25, y=.018, h=(.026, .036)):
    t = 0
    while True:
        k = rnd.uniform(*h)
        if t + k > room:
            break
        put(fold_mesh(pick(), rnd, w * rnd.uniform(.96, 1), k, d), (x + rnd.gauss(0, .003), y + d / 2 + abs(rnd.gauss(0, .004)), z + t), rnd.gauss(0, .012))
        t += k * .97


def fabric():
    rnd = random.Random(9)
    carcass(7, '#8d7350', '#cbbfa6')
    hr = 2.4 / 7
    for r in range(7):
        for c in range(4):
            x, z = c * .3 + .15, 2.4 - (r + 1) * hr + BOARD
            some = rnd.sample(range(16), 5)
            plainly = rnd.random() < .2
            fold_stack(x, z, hr - BOARD - rnd.uniform(.004, .05), rnd, lambda: f'plain{rnd.randrange(3, 14)}' if plainly else f'wax{rnd.choice(some)}', w=.28)


def cosmetics():
    o = deal(stock.COSMETICS, 32, 3)
    hair = [('hair-braid', 0), ('weave-box', 0), ('hair-braid', 2), ('weave-box', 1), ('hair-braid', 1), ('hair-braid', 3), ('weave-box', 0), ('hair-braid', 0)]
    shelves(None, 8, 13, hair + [q for q in o if 'hair' not in q[0]] + [('lotion', 1), ('perfume', 0), ('gel', 1), ('cream-tub', 2), ('spray', 1), ('shampoo', 1), ('relaxer', 1), ('lotion', 0)], '#f1efe9', '#e6dfe4')


# ---------------------------------------------------------------- strips

def carton(x, z, w, h, d, y=.0, c='#b08a5c'):
    """an open carton, its front cut low"""
    for mid, s in (((x, y + .004, z), (w, h * .6, .005)), ((x, y + d, z), (w, h, .005)), ((x - w / 2, y + d / 2, z), (.005, h * .85, d)), ((x + w / 2, y + d / 2, z), (.005, h * .85, d))):
        P, F = s_box(s[0], s[1], s[2])
        put(plain('ctn' + c, P, F, c, smooth=False, rough=.9), mid)


def jar(x, z, rnd, c=('#d92d2a', '#f2c21a', '#4fae7a', '#e26aa6')):
    """a sweet jar, full"""
    put(plain('jarb', *s_lathe([(0, 0), (.056, 0), (.06, .006), (.06, .014), (.053, .016), (.053, .15), (.06, .152), (.05, .176)], 28), '#b9c4c6', rough=.15), (x, .07, z))
    put(plain('lid', *s_lathe([(0, .004), (.054, .176), (.056, .18), (.056, .2), (.05, .204), (0, .204)], 28), '#c3201f', rough=.35), (x, .07, z))
    ball = s_lathe([(0, 0), (.0065, .002), (.0095, .01), (.0065, .018), (0, .02)], 10)
    for j in range(8):
        for k in range(10):
            a = -1.65 + 3.3 * (k + .5 * (j % 2)) / 9.5 + rnd.gauss(0, .05)
            col = rnd.choice(c)
            put(plain('sweet' + col, *ball, col, rough=.25), (x + .05 * math.sin(a), .07 - .05 * math.cos(a), z + .014 + j * .0168 + rnd.gauss(0, .001)), rnd.random() * 6, rnd.gauss(0, .4))


def loaf(x, y, z, rnd, w=.27):
    """a sugar loaf in its clear bag, long side out"""
    P, F = s_box(w, .1, .115, .03)
    import bmesh
    b = bmesh.new()
    bv = [b.verts.new(q) for q in P]
    for f in F:
        b.faces.new([bv[k] for k in f])
    bmesh.ops.subdivide_edges(b, edges=b.edges[:], cuts=5, use_grid_fill=True)
    b.verts.index_update()
    P, F = np.array([q.co[:] for q in b.verts]), [tuple(q.index for q in f.verts) for f in b.faces]
    b.free()
    P[:, 2] *= .9 + .13 * np.abs(np.cos((P[:, 0] / w + .5) * math.pi * 3 + math.pi / 2)) * (P[:, 2] / .1)
    c = rnd.choice(['#b4713a', '#a9632c', '#bd7d45'])
    put(plain('loaf' + c, P, F, c, rough=.3, angle=180), (x, y, z), rnd.gauss(0, .03))
    P, F = s_box(.1, .05, .002, .0005)
    put(mesh('bl', P, F, uv=np.stack([P[:, 0] / .1 + .5, P[:, 2] / .05], 1), mats=[mat('breadl', kit.SRC / 'labels' / 'biscuits_0.png', rough=.3)]), (x, y - .062, z + .025))


def eggs(x, z, rnd, trays=3):
    egg = s_lathe([(0, 0), (.012, .003), (.02, .014), (.0215, .024), (.018, .038), (.01, .049), (0, .053)], 18)
    for t in range(trays):
        P, F = s_box(.285, .026, .24, .004)
        put(plain('tray', P, F, '#8f8a83', rough=.95), (x, .13, z + t * .058))
        for i in range(6):
            for j in range(5 if t == trays - 1 else 1):
                c = rnd.choice(['#d9a877', '#e2bb90', '#cf9763', '#ead0b0'])
                put(plain('egg' + c, *egg, c, rough=.5), (x - .119 + i * .0476, .034 + j * .0476, z + t * .058 + .016), rnd.random())


def row(pid, v, x, z, rnd, n=None, high=None, y=.03, w=.28, deep=2):
    p = PRODUCT[pid]
    n = n or p[4][0]
    for i in range(n):
        for j in range(high or 1):
            for k in range(deep):
                put(product(pid, v % len(p[5])), (x - w / 2 + (i + .5) * w / n, y + p[2][2] * (k + .5) * 1.03, z + j * p[2][1]), rnd.gauss(0, .04))


def phone(x, z, rnd, c):
    """a phone on its little stand, its screen lit"""
    P, F = s_box(.072, .15, .009, .004)
    put(plain('ph' + c, P, F, '#15161a', rough=.2), (x, .06, z + .014), rnd.gauss(0, .05), -.25)
    P, F = s_box(.065, .134, .001)
    put(mesh('scr', P, F, uv=np.stack([P[:, 0] / .065 + .5, P[:, 2] / .134], 1), mats=[mat('phone' + c, kit.SRC / 'labels' / f'phone-box_{c}.png', rough=.1)]), (x, .0545, z + .022), rnd.gauss(0, .0), -.25)
    P, F = s_box(.05, .02, .06, .003)
    put(plain('stand', P, F, '#e8e8e6', rough=.2), (x, .07, z))


def strip(k, z):
    """six strips of things that stand on a counter, four cells each"""
    rnd = random.Random(70 + k)
    X = [.15, .45, .75, 1.05]
    if k == 0:
        jar(X[0] - .07, z, rnd); jar(X[0] + .07, z, rnd, ('#f6f2e8', '#6fb7e0'))
        carton(X[1], z, .27, .13, .24)
        row('biscuits', 0, X[1], z + .02, rnd, n=2, high=3, y=.02, w=.28)
        eggs(X[2], z, rnd)
        for j in range(3):
            loaf(X[3], .07, z + j * .1, rnd, .27 - .01 * j)
            loaf(X[3], .19, z + j * .1, rnd, .27 - .01 * j)
    elif k == 1:
        carton(X[0], z, .27, .16, .24, c='#a67c4c'); row('milk-tin', 0, X[0], z + .01, rnd, n=3, high=2, y=.015, w=.25)
        row('tea', 1, X[1], z, rnd, n=2, high=3, w=.2); row('matches', 0, X[1], z + .198, rnd, n=2, high=1, w=.24)
        jar(X[2], z, rnd, ('#5c2f16', '#f2c21a')); row('soap', 0, X[2] + .1, z, rnd, n=1, high=4, w=.09); row('soap', 1, X[2] - .1, z, rnd, n=1, high=3, w=.09)
        carton(X[3], z, .27, .12, .24); row('noodles', 1, X[3], z + .01, rnd, n=2, high=5, y=.02, w=.25)
    elif k == 2:
        for i in range(3):
            phone(X[0] - .095 + i * .095, z, rnd, str(i % 2))
            phone(X[3] - .095 + i * .095, z, rnd, str((i + 1) % 2))
        row('phone-box', 0, X[1], z, rnd, n=3, high=2)
        row('headset', 0, X[2], z, rnd, n=1, high=1, w=.2)
    elif k == 3:
        row('cream-tub', 0, X[0], z, rnd, n=3, high=3); row('lotion', 1, X[1], z, rnd, n=3)
        row('perfume', 1, X[2], z, rnd, n=4, high=2); row('gel', 1, X[3], z, rnd, n=2, high=2, w=.22)
    elif k == 4:
        for i, x in enumerate(X):
            kind = ('own', 'plain', 'own', 'plain')[i]
            fold_stack(x, z, (.24, .3, .18, .27)[i], rnd, lambda: f'{kind}{rnd.randrange(0, 14)}', w=.26, h=(.016, .024))
    else:
        for i, x in enumerate(X):
            n = (3, 2, 1, 3)[i]
            for j in range(n):
                P, F = s_box(.28, .095, .24)
                c = rnd.choice(['#c3201f', '#1b1a1c', '#e9e6de', '#1f4fa3', '#e8731c', '#9b8b74'])
                t = rnd.gauss(0, .03)
                put(plain('sb' + c, P, F, c, smooth=False), (x, .13, z + j * .098), t)
                P, F = s_box(.285, .03, .245)
                put(plain('sl' + c, P, F, '#f3f1ea' if c != '#e9e6de' else '#c3201f', smooth=False), (x, .13, z + j * .098 + .067), t)
            if n < 3:
                m = [('sneakers', '#b3262a'), ('leather-shoes', '#5c3018')][i % 2]
                put(shoe(m[0], 'L', m[1]), (x, .13, z + n * .098), 1.35)


def strips():
    for k in range(6):
        strip(k, 2.4 - (k + 1) * .4)


SACHETS = [('milk-pouch', 0), ('milk-pouch', 1), ('washing', 0), ('washing', 1), ('chips', 0), ('chips', 1), ('oats', 1), ('relaxer', 0), ('relaxer', 1), ('cereal', 1)]


def sachet(pid, v):
    key = f'sachet-{pid}{v}'
    if key not in kit._mesh:
        P, F = s_grid(.068, .078, .012, 10, 10, random.Random(v))
        kit._mesh[key] = mesh(key, P, F, uv=np.stack([P[:, 0] / .068 + .5, P[:, 2] / .078], 1), smooth=True, mats=[mat(key, kit.SRC / 'labels' / f'{pid}_{v}.png', rough=.3)], angle=180)
    return kit._mesh[key]


def sachets(z, h=.8, w=1.2, seed=3):
    rnd = random.Random(seed)
    put(tube('wire', [(0, 0, 0), (w, 0, 0)], .003, '#8e9094', metal=1), (0, .05, z + h - .012))
    for i in range(round(w / .075)):
        s, n = rnd.choice(SACHETS), rnd.randrange(6, 10)
        y, sw = rnd.uniform(.03, .07), rnd.gauss(0, .03)
        for j in range(n):
            put(sachet(*s), (.0375 + i * .075 + sw * .02 * j * .2, y + .004 * math.sin(j + i), z + h - .016 - (j + 1) * .0785), rnd.gauss(sw, .06), rnd.gauss(0, .06))


def bag(x, z, c, rnd):
    P, F = s_box(.24, .19, .09, .018)
    P[:, 0] *= 1 - .18 * (P[:, 2] / .19)
    put(plain('bag' + c, P, F, c, rough=.45), (x, .1, z), rnd.gauss(0, .1))
    P, F = s_box(.2, .07, .012, .004)
    put(plain('flap' + c, P, F, c, rough=.4), (x, .048, z + .1))
    P, F = s_box(.03, .02, .006, .002)
    put(plain('clasp', P, F, '#d8b34a', rough=.3, metal=1), (x, .04, z + .1))
    put(tube('strap' + c, [(-.085, 0, .18), (-.075, 0, .3), (0, 0, .4), (.075, 0, .3), (.085, 0, .18)], .006, c), (x, .1, z))


def hang():
    sachets(1.6)
    rnd = random.Random(6)
    put(tube('rail2', [(0, 0, 0), (1.2, 0, 0)], .011, '#b9bcc0', metal=1), (0, .12, 1.6 - .02))
    for i, g in enumerate(('tee-white', 'shirt-wax2')):
        hung(g, (.3 + i * .6, .12, 1.6 - .02), turn=rnd.gauss(0, .12), rnd=rnd, scale=.86)
    put(tube('wire2', [(0, 0, 0), (1.2, 0, 0)], .003, '#8e9094', metal=1), (0, .1, .8 - .012))
    for i, t in enumerate((('#c3201f', '#1f4fa3'), None, ('#1d7a3c', '#e8731c'), None)):
        x = .15 + i * .3
        if t:
            for dx, c in ((-.07, t[0]), (.07, t[1])):
                for lv in range(2):
                    put(tube('string', [(0, 0, 0), (0, 0, .34)], .0015, '#d8d4c8'), (x + dx, .1, .8 - .36 - lv * .02))
                    for s, side in ((-.028, 'R'), (.028, 'L')):
                        put(shoe('flip-flops', side, c), (x + dx + s, .1 + (.02 if side == 'L' else 0), .8 - .27 - lv * .25), rnd.gauss(0, .15), 1.45, scale=.85)
        else:
            bag(x, .8 - .42, ('#7a2f1c', '#1b1a1c')[i // 2], rnd)


SHEETS = {'provisions0': lambda: provisions(0), 'provisions1': lambda: provisions(1), 'cosmetics': cosmetics, 'phones': phones, 'clothes0': lambda: clothes(0),
          'clothes1': lambda: clothes(1), 'shoes': shoes, 'fabric': fabric, 'strips': strips, 'hang': hang}
if __name__ == '__main__':
    px = float(args[1]) if len(args) > 1 else 1024 / 1.2
    for n in (list(SHEETS) if not args or args[0] == 'all' else args[0].split(',')):
        kit.start()
        SHEETS[n]()
        kit.shoot(kit.SRC / 'shots' / (n if px > 800 else n + '-small'), 0, 1.2, 0, 2.4, px, 24 if px > 800 else 8)
