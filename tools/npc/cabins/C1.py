"""Rounds' sheet, cut out of its own pictures (recipe.py; what the vans and trucks share is in C2.py). `python tools/npc/cabins/C1.py`: its seats again (tools/npc/seats.mjs)"""
import subprocess, sys, os
if __name__ == '__main__': sys.path[:0] = [os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from recipe import *
from C2 import Face, copied, displays, edged, filled, prepared, rimless, twin, wall

SIZES = {**{k: v for k, v in CAR.items() if k not in ('console', 'rear')}, 'dash': (2048, 544), 'hub': (576, 292), 'stack': (608, 328), 'door': (672, 528), 'sdoor': (832, 384), 'roof': (416, 416), 'floor': (208, 576), 'seat': (384, 400), 'back': (320, 400), 'side': (192, 384),
         'pad': (344, 320), 'screens': (800, 200), 'bench': (160, 72), 'benchpad': (160, 32), 'lamp': (128, 40), 'valance': (320, 112)}
SEAT_L = [(224, 90.5), (213, 92), (206, 94.8), (200, 99.3), (195, 105), (191.5, 111), (189.8, 116), (187.4, 126), (185, 143), (183, 155), (181.4, 170), (180.3, 185), (180, 200), (181, 213), (183, 222), (187, 231), (189, 236)]
BACK_R = [(278, 420), (290, 421.5), (300, 426), (307, 433), (311.5, 440), (315, 451), (317.5, 463), (319.5, 478), (321, 495), (322, 515), (321.6, 530), (320.6, 545), (319.2, 558), (317, 568), (314, 578), (312, 586), (310, 593), (303, 598)]
DASH = [(37, 156), (22.5, 178), (22.5, 208), (30, 229), (38, 236), (35, 250), (33, 275), (37, 297), (45, 306), (60, 340), (75, 367), (97, 386), (905, 384), (922, 370), (940, 340), (953, 306), (964, 295), (966, 262), (957, 236), (966, 229), (975, 208), (974, 178), (957, 156), (930, 142), (890, 118), (700, 103), (500, 100), (320, 103), (150, 112), (80, 124), (50, 146)]


def laid(a, k, box, to, soft=2.5, both=False):
    """a piece of a picture (its box in thousandths) laid over another place of it, in the light it has to its right (`both`: to either side): what lies there goes, and its neighbour is there instead"""
    x0, y0, x1, y1 = [round(q * k) for q in box]; X, Y = round(to[0] * k), round(to[1] * k); p = a[y0:y1, x0:x1].copy(); H, W = p.shape[:2]; n = round(3 * k); row = lambda z: nd.gaussian_filter1d(lum(z).mean(1), 1.2 * k)
    l, r = [np.clip((row(o) + .02) / (row(q) + .02), .5, 2.2) for o, q in ((a[Y:Y + H, X - n:X], p[:, :n]), (a[Y:Y + H, X + W:X + W + n], p[:, -n:]))]; l = l if both else r; t = ((np.arange(W) + .5) / W)[None]; p = p * (l[:, None] * (1 - t) + r[:, None] * t)[..., None]
    x = np.arange(W); m = step(0, soft * k, np.minimum(x, W - 1 - x))[None, :, None]; a[Y:Y + H, X:X + W] = a[Y:Y + H, X:X + W] * (1 - m) + p * m; return a


def across(a, k, box, side=3.0, seed=1):
    """a thing painted out of a picture: from what is left of it to what is right of it, with a fine grain"""
    x0, y0, x1, y1 = [round(q * k) for q in box]; n = round(side * k); L, R = nd.gaussian_filter1d(a[y0:y1, x0 - n:x0].mean(1), k * .5, axis=0), nd.gaussian_filter1d(a[y0:y1, x1:x1 + n].mean(1), k * .5, axis=0); t = ((np.arange(x1 - x0) + .5) / (x1 - x0))[None, :, None]
    a[y0:y1, x0:x1] = (L[:, None] * (1 - t) + R[:, None] * t) * (1 + .025 * noise(x1 - x0, y1 - y0, .9, seed))[..., None]; return a


def front(a, k):
    a = wall(a, k, (150, 89.5, 250, 236), edged(SEAT_L, 250)); a = twin(a, k, (150, 20, 350, 262), 250); return twin(wall(a, k, (250, 419, 350, 640), edged(BACK_R, 250)), k, (150, 345, 350, 640), 250, True)


def dash_(a, k):
    h, w = a.shape[:2]; y, x = (np.arange(h)[:, None] + .5) / k, (np.arange(w)[None] + .5) / k
    # the clipboard and the cup out of the shelves: what is along them to the right is there too
    a = laid(a, k, (722, 172, 840, 238), (593, 172), both=True); a = laid(a, k, (752, 238, 911, 300), (589, 238)); a = across(a, k, (589, 298.5, 716, 307), 2, 3)
    # the picture's own lever (the kit has one): the plain panel it stands before
    a = across(a, k, (391, 306, 430, 340)); a = across(a, k, (374, 340, 452, 407), 2.5, 2)
    # (its bars are the pale grey the cabin's own picture has, not the studio's white; so are the wheel's trims)
    m = step(.42, .62, blur(lum(a), 1.2)) * ((y < 240) & (y > 100)); a = a * (1 - .24 * m)[..., None]
    p = Image.new('L', (w, h)); ImageDraw.Draw(p).polygon([(u * k, v * k) for u, v in [(90, 566), (102, 559), (146, 553), (166, 535), (210, 532.5), (254, 535), (274, 553), (318, 559), (330, 566), (330, 604), (318, 611), (274, 617), (250, 640), (170, 640), (146, 617), (102, 611), (90, 604)]], fill=255)
    m = np.asarray(p, np.float32) / 255 * step(.5, .72, blur(lum(a), .8)); return (a * (1 - .28 * m)[..., None]).astype(np.float32)


prepared('C1-seats', front); prepared('C1-dash', dash_)
CUTS = dict(
    seat=[(180, 91), (320, 240)], pad=[(196, 170), (304, 224)], padfront=[(192, 262), (308, 283)], back=[(178, 421), (322, 598)], head=[(217, 28.5), (283, 87)], headback=[(215, 351.5), (285, 415.5)],
    side=[(97, 649, 629), (105, 653, 627.5), (112, 657, 627), (120, 661, 627.6), (135, 669.6, 629.6), (142, 674, 631), (160, 684, 635.5), (180, 693, 641), (200, 700.5, 648), (215, 703.4, 650.6), (232, 701.5, 654)],
    padside=[(728, 254.5, 261.5), (745, 251.5, 261.5), (765, 248.6, 261.5), (790, 247, 262), (810, 248, 264.5), (825, 250, 269), (834, 253, 273)], valance=[(674, 270, 298), (700, 270, 302.5), (726, 265.5, 303.5), (760, 264, 304), (790, 266, 304), (815, 268, 302), (821, 270, 296)],
    bench=[(200, 95), (300, 225)], benchpad=[(210, 170), (290, 224)],
    dash=[(22.5, 96), (975, 386)], wheel=(210, 575.5), tube=11, hub=[(88, 526), (332, 650)], badge=(210, 585), stack=[(344, 306), (672, 470)],
    door=[(318, 301), (698, 301), (698, 614), (318, 614)], roof=[(150, 385), (850, 680)], visor=[(154, 253), (415, 322)], lamp=[(456, 250), (544, 284)], floor=[(400, 560), (680, 690)])
PLASTIC, SEAT = (.62, FINE), (.93, CLOTH)
blue = lambda a: step(.10, .26, (blur(a, .8)[..., 2] - blur(a, .8)[..., 0]) / (lum(blur(a, .8)) + .03))


def ply(w, h, quads, tone='#b0936c', seed=3, k=.9):
    """plywood off the load space's walls and floor: `quads` side by side, each a clear piece of it, its light evened out; one tone for them all"""
    n = [round(w * i / len(quads)) for i in range(len(quads) + 1)]; o = []
    for i, q in enumerate(quads): p = cut('C1-boot', q, n[i + 1] - n[i], h); p = p / blur(p, 60) * p.mean((0, 1)); o.append(hexc(tone) * (1 + k * (lum(p)[..., None] / lum(p).mean() - 1)) * (p / lum(p)[..., None] / (p.mean((0, 1)) / lum(p).mean())) ** .6)
    return np.clip(np.concatenate(o, 1), 0, 1).astype(np.float32)


WALLS = [[(728, 250), (822, 202), (822, 408), (738, 400)], [(163, 200), (258, 246), (256, 392), (160, 414)]]


def speed():
    f = Face(384, 200); f.box(6, 6, 378, 194, '#070b0f', 12); f.glow(192, 104, 92, 52, '#1b5a68', .75); c = '#bfe9ee'
    for s in (-1, 1): f.arc(192, 100, 84, 90 - 62 if s < 0 else 270 - 62, 90 + 62 if s < 0 else 270 + 62, '#0f1c22', .1); f.arc(192, 100, 76, 180 - 44 if s < 0 else -44, 180 + 44 if s < 0 else 44, c, 2.6)
    f.text(192, 94, '0', 54); f.text(192, 130, 'km/h', 12, '#86a9b0')
    f.line([(34, 62), (34, 150)], '#33525a', 1.4); f.line([(34, 40), (34, 78)], '#e0453a', 2.4); f.line([(350, 40), (350, 150)], c, 1.6); f.line([(342, 40), (350, 40)], c, 1.6); f.line([(342, 150), (350, 150)], c, 1.6)
    for i in range(5): f.box(50, 142 - 9 * i, 84, 147 - 9 * i, c if i < 4 else '#23383e', 1); f.box(300, 142 - 9 * i, 334, 147 - 9 * i, c if i < 3 else '#23383e', 1)
    f.text(67, 164, '\u00bd', 13, '#86a9b0'); f.text(317, 164, '88\u00b0', 13, '#86a9b0'); f.text(66, 44, '14:20', 14); f.text(318, 44, '31\u00b0', 14); f.text(192, 176, 'P', 15, '#6fe0b0'); return f.done()


def route():
    f = Face(288, 200); f.box(6, 6, 282, 194, '#0d161b', 10); f.glow(110, 100, 130, 70, '#123640', .8); c = '#8fe9ec'
    f.poly([(150, 6), (282, 6), (282, 90), (196, 194), (120, 194)], '#101d23'); f.line([(66, 142), (92, 122), (150, 122), (166, 108), (166, 78), (184, 62), (214, 62)], c, 3.4); f.line([(68, 48), (110, 48), (110, 78), (150, 84)], '#3f7d86', 2); f.line([(150, 122), (150, 152), (196, 152)], '#3f7d86', 2)
    f.box(58, 40, 74, 56, None, 2, c, 2.2); f.box(54, 130, 82, 156, c, 4); f.poly([(226, 48), (240, 62), (226, 76), (212, 62)], c); f.box(212, 136, 236, 156, None, 3, c, 2.2); f.line([(204, 162), (244, 162)], c, 2.4)
    f.text(24, 180, 'Stop 4 of 17', 13, '#cfeef0', 'lm'); f.text(264, 180, '1.2 km', 13, '#cfeef0', 'rm'); f.text(264, 24, '14:20', 12, '#7fa6ac', 'rm'); return f.done()


def stack(w, h):
    """under the dash: the row of buttons, the lever's box, the tray and the flap beside it, each brought to where the kit has its form"""
    a = pic('C1-dash'); k = a.shape[1] / 1000; v, u = (np.arange(h * 2) + .5) / (h * 2), (np.arange(w * 2) + .5) / (w * 2); x = np.interp((u - .5) * .94 / .94, np.array([0, .10, .435, 1]) - .5, [358, 372, 465, 702]); X, Y = np.meshgrid(x, np.interp(v, [0, .38, .40, 1], [306, 376, 379, 468]))
    # (the lever's box: its face under the gaiter; beside it what is there)
    box = (X > 368) & (X < 468); Y = np.where(box, np.interp(v, [0, .20, .38, .40, 1], [306, 343, 346, 409, 458])[:, None], np.interp(v, [0, .20, .38, 1], [306, 343, 380, 424])[:, None])
    o = crisp(np.stack([nd.map_coordinates(a[..., c], [Y * k - .5, X * k - .5], order=1, mode='nearest') for c in range(3)], -1).reshape(h, 2, w, 2, 3).mean((1, 3)).astype(np.float32))
    lab, n = nd.label(blur(lum(o), .8) > .55); big = 1 + np.flatnonzero(nd.sum_labels(np.ones_like(lab), lab, np.arange(1, n + 1)) > 700); p = nd.binary_dilation(np.isin(lab, big), iterations=4)[..., None]; return np.where(p, hexc('#161719'), o)


def upright(name, l, mid, w, h, y0, y1, inn=1.2):
    """a seat's front with its two edges (`l`: its left outline) drawn upright, from one height to another: a cushion's cloth"""
    l = np.array([(y, x + inn) for x, y in l]); ys = np.linspace(y0, y1, 24); xs = np.interp(ys, l[:, 0], l[:, 1]); return crisp(between(name, [(y, x, 2 * mid - x) for y, x in zip(ys, xs)], w, h))


def bars(w, h):
    """where on the dash its two pale bars are, and what joins them round the vents"""
    at = lambda pts: [((x - 22.5) / 952.5, (y - 157.5) / 228.5) for x, y in pts]; l = [(22, 157), (975, 157), (975, 210), (958, 237), (283, 237), (283, 217), (960, 217), (965, 212), (965, 180), (955, 176), (45, 176), (35, 182), (35, 210), (42, 216), (166, 216), (168, 235), (38, 236), (22, 210)]
    return area(w, h, at(l))


def paint():
    cloth = hexc('#3b3b3e'); of = lambda c: lambda a: like(like(a, (1 - blue(a)) * (lum(a) > .05), hexc(c)), blue(a), hexc('#384f69')) if blue(a).sum() > 50 else like(a, lum(a) > .05, hexc(c))
    def dash(a):
        h, w = a.shape[:2]; q = area(w, h, [((x - 22.5) / 952.5, (y - 96) / 290) for x, y in DASH]) > .5; a = filled(a, q, 2); x = (np.arange(w) + .5) / w * 952.5 + 22.5; y = (np.arange(h)[:, None] + .5) / h * 290 + 96
        # (the studio's lamp over the right half's ledge and knees: as dark as the left's are)
        m = step(560, 800, x) * step(262, 270, y); return a * (1 - .36 * m)[..., None]
    def door(a):
        h, w = a.shape[:2]; at = lambda pts: [((x - 318) / 380, (y - 301) / 313) for x, y in pts]
        q = area(w, h, at([(327, 301), (694, 301), (694, 478), (684, 492), (672, 505), (656, 522), (638, 548), (624, 577), (606, 596), (590, 604), (404, 604), (385, 598), (369, 580), (359, 545), (351, 470), (341, 400), (332, 330)])) > .5; return filled(a, q, 2) * (1.12 - .34 * (1 - nd.gaussian_filter(q.astype(np.float32), 2)))[..., None]
    s = car('C1', CUTS, face=.2121, tone=(.0, .01), sil=.95, plastic=PLASTIC, bay=((60, 150), (950, 150), (968, 610), (32, 610)), rules={'door': [(blue, .85, CLOTH)], 'dash': [(lambda a: bars(*a.shape[1::-1]), .42, NONE)]},
            fix=dict(dash=dash, door=door, stack=lambda a: stack(a.shape[1], a.shape[0]), back=lambda a: of('#323234')(rimless(a, 1.25)), side=lambda a: of('#39393b')(copied(a, (0, .36, .22, .47), (0, .235))), padside=lambda a: of('#343436')(a), head=lambda a: like(a, np.ones(a.shape[:2]), hexc('#3e3e40'))),
            swatch=cells('#4a4b4e', '#3b3b3e', '#a9a9a4', '#2d5f8b', '#333436', '#2b2c2e'))
    w, h = s.flat('pad'); t = int(h * .74); s.put('pad', np.concatenate([upright('C1-seats', SEAT_L, 250, w, t, 169, 222), of('#333335')(clean(cut('C1-seats', CUTS['padfront'], w, h - t)))], 0), *SEAT)
    # the dash's top: a graphite tray along the glass, its floor of plywood, the pod's foot before the driver, a rib across it
    w, h = s.flat('top'); p = Plan(w, h, 1710.0, 500.0); v = (np.arange(h)[:, None] + .5) / h; u = (np.arange(w)[None] + .5) / w; X = (u - .5) * .97 * 952.5 + 498.75; n = noise(w, h, 9, 9)
    a = np.ones((h, w, 1), np.float32) * hexc('#4b4c4f'); b = ply(w, h, [[(400, 545), (680, 545), (720, 690), (380, 690)]], '#a68c69'); tray = lambda x0, x1: step(x0, x0 + 4, X) * (1 - step(x1 - 4, x1, X)); d = np.maximum.reduce([tray(72, 150), tray(346, 632), tray(650, 905)]) * step(.60, .61, v) * (1 - step(.925, .935, v))
    a = a * (1 - d[..., None]) + b * d[..., None]; dark = step(.52, .60, v) * (1 - step(.60, .72, v)) * .45 + step(.94, .975, v) * (1 - step(.985, 1, v)) * .0; a = a * (1 - dark)[..., None]
    p.slats(p.far(.5, 46, 560, 8, 8), 15, 0); s.put('top', np.clip(a * ((1 + .012 * n) * (1 - p.dark))[..., None], .006, 1).astype(np.float32), .66, np.where(d > .5, NONE, FINE), h=p.h * .8)
    displays(s, [(0, speed()), (400, route())])
    # the ceiling: its pressed panel all the way back; ahead of it the open shelf over the windscreen, its lamps between the two halves, as they are from below
    w, h = s.flat('roof'); g = round(.21 * h); a = cut('C1-roof', CUTS['roof'], w, h - g); f = cut('C1-roof', [(150, 168), (850, 345)], w, g)[::-1]
    x, y = np.meshgrid((np.arange(w) + .5) / w, (np.arange(g) + .5) / g); m = (step(.40, .37, np.abs(x - .5)) if 0 else (np.abs(x - .5) > .135)) * step(.05, .02, y - .52); lip = np.median(f[int(.60 * g):int(.68 * g)], (0, 1)); f = np.where(m[..., None] > 0, lip * (1 + .02 * noise(w, g, .7, 4))[..., None], f)
    a = np.concatenate([f, a], 0); e = np.exp(-((np.arange(h) + .5 - g) / 3.0) ** 2)[:, None, None]; a = a * (1 - e) + blur(a, 4) * e; s.put('roof', np.clip(a * 1.12, 0, 1).astype(np.float32), .9, NAP, mm=.5)
    # the load space: plywood on its sides and on the sliding door, a lashing rail along it, a joint with its screws; over the panel the door's own dark sill
    w, h = s.flat('sdoor'); a = ply(w, h, WALLS); x, y = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); a = a * (1 - .55 * np.exp(-((x - .5) * w / 1.6) ** 2))[..., None]; H = np.zeros((h, w), np.float32)
    for sx in (.045, .47, .53, .955):
        for sy in (.20, .52, .80): r = np.hypot((x - sx) * w, (y - sy) * h); a = a * (1 - .7 * step(4.2, 3.0, r))[..., None]; H -= .8 * step(4, 3, r)
    r0, r1 = round(.265 * h), round(.35 * h); r = cut('C1-boot', [(737, 405), (850, 420.5), (850, 459), (738.5, 429)], w // 2, r1 - r0); a[r0:r1] = np.concatenate([r, r[:, ::-1]], 1) * 1.25; H[r0:r1] = 6; a[r1:r1 + 4] *= .6; ro = np.full((h, w), .62, np.float32); ro[r0:r1] = .42
    top_, foot = round(.125 * h), round(.93 * h); a[:top_] = hexc('#4a4b4e') * (1 + .03 * noise(w, top_, .8, 5))[..., None]; a[top_ - 3:top_ + 2] *= .45; a[foot:] = hexc('#333436') * (1 + .03 * noise(w, h - foot, .8, 6))[..., None]; s.put('sdoor', np.clip(a, 0, 1).astype(np.float32), ro, NONE, h=H)
    # its floor: ribbed rubber under the two in front, then plywood to the back doors, a steel edge between, worn down the middle
    w, h = s.flat('floor'); x, y = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); a = ply(w, h, [[(430, 530), (622, 530), (655, 700), (415, 700)]], '#a98e6c', k=1.1); n = noise(w, h, 5, 5) * .6 + noise(w, h, 1.6, 6) * .4; a = a * (1 - .10 * np.exp(-((x - .5) / .16) ** 2) * (1 + n * .5))[..., None]
    for z in (.52, .76): a = a * (1 - .5 * np.exp(-((y - z) * h / 1.1) ** 2))[..., None]
    c = step(FLOOR, FLOOR + .002, y)[..., None]; r = (hexc('#303134') * (1 + .05 * n)[..., None]); a = r * (1 - c) + a * c; e = np.exp(-((y - FLOOR) * h / 2.2) ** 4)[..., None]; a = a * (1 - e) + hexc('#8d9094') * e; s.put('floor', a.astype(np.float32), .82 - .14 * c[..., 0], np.where(c[..., 0] > .5, NONE, FINE), h=np.zeros((h, w))); return s


FLOOR = .29      # where the cab's rubber ends and the load's plywood begins, down the floor's picture
if __name__ == '__main__': subprocess.run(['node', f'{ROOT}/tools/npc/seats.mjs', 'C1'], check=True, cwd=ROOT)
