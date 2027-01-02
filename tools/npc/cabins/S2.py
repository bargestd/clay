"""Apex's sheet, cut out of its own pictures (recipe.py). Its front seats are one piece with their head rest (as Redline's): `node tools/npc/seats.mjs S2 --own=420,160,70 --other=210,84,60 --light=54,18,16`
makes them as tall as any back is, and `pipeline/.venv/bin/python tools/npc/cabins/S2.py` after it draws them up to their real height."""
import os, sys
sys.path[:0] = [p for p in (os.path.dirname(os.path.dirname(os.path.abspath(__file__))),) if p not in sys.path]
from recipe import *
from H2 import draw_up
from U2 import Drawn
from S1 import calm, plainvisor

SIZES = {**CAR, 'dash': (2048, 576), 'screens': (1024, 200), 'panel': (192, 384), 'console': (208, 640), 'door': (736, 408), 'hub': (560, 384), 'seat': (368, 560), 'side': (224, 500), 'back': (352, 512), 'bench': (608, 256), 'benchpad': (560, 160), 'roof': (160, 160), 'floor': (160, 160), 'visor': (304, 112), 'top': (1024, 256), 'rear': (320, 144)}
CUTS = dict(
    seat=[(235, 16), (392, 260)], pad=[(236, 172), (391, 256)], padfront=[(224, 276), (402, 314)], back=[(224, 349), (396, 601)], head=[(606, 389), (658, 428)], headback=[(606, 389), (658, 428)],
    side=[(18, 621, 610), (30, 620.5, 606.5), (50, 618, 603), (70, 616.5, 600.5), (80, 620, 599.5), (90, 624, 599), (100, 629, 598.5), (110, 633, 598.5), (120, 636, 598.5), (130, 639, 599), (140, 642, 600), (150, 645, 600.5), (160, 647, 601), (170, 655, 602), (180, 663, 603.5), (190, 671, 605.5), (200, 678, 608), (210, 684, 610), (220, 688, 612.5), (230, 690, 615), (240, 688, 618), (250, 684, 621), (258, 680, 624)],
    padside=[(686, 284, 295), (700, 278, 297), (715, 271.5, 294), (730, 266, 287.5), (745, 262.5, 279.5), (765, 261, 278), (785, 262.5, 279), (800, 265.5, 283.5), (810, 270.5, 292), (820, 280, 299)],
    valance=[(634, 280, 299), (641, 273, 309), (652, 271, 315), (664, 282, 315), (680, 292, 315), (700, 299.5, 314.5), (725, 295, 314), (745, 284, 313), (770, 283, 312.5), (790, 285, 311), (795, 288, 303)],
    bench=[(564, 408), (869, 544)], benchpad=[(533, 574), (900, 611)],
    dash=[(38, 56), (962, 315)], wheel=(248.5, 554), tube=11.7, hub=[(110, 505), (387, 695)], badge=(248.5, 559), console=[(691, 342), (803, 342), (803.5, 689), (689.5, 689)],
    door=[(198, 246), (814, 259), (843, 585), (300, 590)], roof=[(300, 250), (700, 600)], visor=[(262, 121), (430, 114), (430, 157), (262, 172)], lamp=[(456, 96), (545, 96), (545, 158), (456, 158)],
    floor=[(300, 562), (480, 566), (480, 588), (300, 586)], rear=[(375, 405), (495, 405), (495, 455), (375, 455)])

# ---- the dash: what is behind the wheel's middle in the picture (x 226) stands where the wheel does in a car, the spine in the middle
KNOTS = [(38, 38), (98, 98), (142, 174), (320, 326), (430, 430), (570, 570), (904, 904), (962, 962)]      # (in the picture, on the sheet)
G = lambda x: float(np.interp(x, *zip(*KNOTS)))
U = lambda x: (G(x) - 38) / 924
V = lambda y: (y - 56) / 259
FAR = [(38, 130), (95, 122), (115, 113), (150, 100), (200, 91), (300, 80), (400, 76), (500, 74), (600, 76), (700, 80), (800, 91), (850, 100), (885, 113), (905, 122), (962, 130)]      # (its far edge; the driver's side as the other one)
LIP = [(110, 131), (150, 134), (316, 134), (350, 135), (400, 143), (450, 158), (490, 174), (500, 177), (510, 174), (550, 158), (600, 143), (650, 136), (700, 133), (850, 131), (890, 128)]
CLUSTER = [(142, 137), (145, 126), (152, 119), (162, 115.5), (180, 112.5), (200, 107), (215, 100), (222, 88), (240, 77), (258, 74), (280, 76), (300, 88), (314, 104), (318, 135), (300, 166), (150, 166)]
HOOD = [(172, 110), (178, 95), (190, 77), (200, 70), (215, 64), (235, 62), (268, 66), (305, 63), (322, 61.5), (338, 64), (352, 72), (366, 84), (382, 103), (378, 109), (330, 112), (172, 112)]
SPINE = [(150, 145), (218, 145), (300, 146), (345, 146), (375, 150), (400, 160), (430, 178), (455, 196), (468, 215), (532, 215), (545, 196), (570, 178), (600, 160), (625, 150), (655, 146), (905, 146), (905, 162), (655, 162), (620, 170), (590, 190), (572, 212), (566, 240), (566, 315), (434, 315), (434, 240), (428, 212), (410, 190), (380, 170), (345, 162), (150, 162)]
grey = lambda a, k=.75, tint=(1.01, 1.0, 1.0): (a * (1 - k) + k * lum(a)[..., None] * np.array(tint, np.float32)).astype(np.float32)
metal = lambda a: step(.30, .42, blur(lum(a), .8)) * (1 - step(.10, .18, np.ptp(blur(a, .8), -1)))
amber = lambda a: step(.4, .6, (a[..., 0] - a[..., 2]) / (lum(a) + .02)) * step(.15, .25, lum(a)) * step(1.15, 1.4, a[..., 1] / (a[..., 2] + .02))


def zone(w, h, *polys, box=None): (x0, y0), (x1, y1) = box or CUTS['dash']; return area(w, h, *[[((x - x0) / (x1 - x0), (y - y0) / (y1 - y0)) for x, y in p] for p in polys])
def grid(w, h, box): (x0, y0), (x1, y1) = box; return np.meshgrid(x0 + (np.arange(w) + .5) / w * (x1 - x0), y0 + (np.arange(h) + .5) / h * (y1 - y0))


def dash(a):
    h, W = a.shape[0], 2600; box = CUTS['dash']; a = cut('S2-dash', box, W, h); x, y = grid(W, h, box)
    # (the hood and the dials the picture has before the driver: one wide screen stands there, so its other side is laid there turned round)
    # (down to under the metal line, where it is plain dark leather from side to side: no seam of it shows)
    m = ((1 - step(497, 501, x)) * (1 - step(168, 176, y)))[..., None]; a = a * (1 - m) + a[:, ::-1] * m
    # the wall over it, under it and past its ends; the hard ledge along the glass, which the top's own surface is
    suede = knit(hexc('#343336'), W, h, .05); far = np.interp(x, *zip(*FAR)); over = 1 - step(-.6, 1.2, y - far); lip = np.interp(x, *zip(*LIP))
    low = np.interp(np.minimum(x, 1000 - x), [38, 46, 47, 60, 90, 113, 435.5, 437.5], [186, 190, 200, 224, 259, 279.5, 281, 400]); under = step(-2.5, -.5, y - low)
    vents = np.minimum(np.hypot(x - 66.5, y - 157), np.hypot(x - 933.5, y - 157)); out = step(30.5, 32, vents) * (np.minimum(x, 1000 - x) < 62) * (y < 200) * (np.minimum(x, 1000 - x) < 62 - np.clip(y - 118, 0, 30) * .2) * (y > 96); under = np.maximum(under, out * (y > 157)); over = np.maximum(over, out * (y <= 157))
    # the suede in its own dark tone, the studio's light off it (its stitches stay); the leather under the metal as dark as it is in the car
    m = zone(W, h, [(38, 50), (962, 50), *LIP[::-1]]) * (1 - step(-1, 1, 40 - vents)) * (1 - over); m = blur(m, 1); l = lum(a); b = blur(l, 30); a = a * (1 - m[..., None]) + (grey(a, .6) / (b[..., None] + .02) * (.205 + .10 * (b - .30))[..., None]) * m[..., None]
    a = a * (1 - over[..., None]) + suede * over[..., None]; a = a * (1 - under[..., None]) + hexc('#141516') * under[..., None]; a = a * (1 + .3 * step(168, 176, y) * (1 - metal(a)))[..., None]
    k = (.65 * (1 - amber(a)))[..., None]; a = a * (1 - k) + k * lum(a)[..., None] * np.array([1.01, 1.0, 1.0])
    # the upright screen, which is a thing of its own
    s = blur(zone(W, h, [(468, 201), (532, 201), (532, 330), (468, 330)]), 1)[..., None]; a = a * (1 - s) + hexc('#0b0c0d') * s
    # across it: from the picture to the sheet
    w = SIZES['dash'][0]; at = np.interp(38 + (np.arange(w) + .5) / w * 924, *zip(*[(q, p) for p, q in KNOTS])); at = nd.gaussian_filter1d(at, 6, mode='nearest'); at = (at - 38) / 924 * W - .5; a = nd.gaussian_filter1d(a, .5, axis=1); i = np.clip(np.floor(at).astype(int), 0, W - 2); t = np.clip(at - i, 0, 1)[None, :, None]; return (a[:, i] * (1 - t) + a[:, i + 1] * t).astype(np.float32)


def onsheet(*polys, n=24):
    """a zone of the dash's picture where it lies on the sheet"""
    w, h = SIZES['dash']; face = V(60); return area(w, h, *[[(U(p[0] + (q[0] - p[0]) * k / n), (V(p[1] + (q[1] - p[1]) * k / n) - face) / (1 - face)) for p, q in zip(z, z[1:] + z[:1]) for k in range(n)] for z in polys])


def top_(p):
    # the loudspeaker's mesh along the glass, the two rows of stitches down the middle
    p.slats(p.far(.5, 34, 620, 7, 7), 14, 0); d = p.far(.5, 95, 210, 40, 36); m = 1 - step(-3, 0, d); dots = step(.35, .75, np.sin(p.X / 6 * np.pi) * np.sin(p.Y / 6 * np.pi)); p.h -= m * (.5 + .9 * dots); p.dark = np.maximum(p.dark, m * (.1 + .4 * dots)); p.groove(d, 1.6, 1.2)
    k = np.exp(-((np.abs(p.X - 750) - 7) / 1.6) ** 2) * (p.Y > 170) * (np.sin(p.Y / 5.5 * np.pi) > -.3); p.h += .7 * k; p.dark = np.minimum(p.dark, 1) - .9 * k; p.h -= 1.6 * np.exp(-((p.X - 750) / 1.6) ** 2) * (p.Y > 170)


HOLES = [(145, 557.5), (150, 552.5), (190.5, 551.5), (194.5, 566), (151, 563)], [(240.5, 625.5), (256.5, 625.5), (254.5, 669), (242.5, 669)]
def hub(_):
    # the metal is as pale as the wall: said where it is, its holes too
    w, h = SIZES['hub']; box = CUTS['hub']; a = cut('S2-dash', box, w, h); x, y = grid(w, h, box); X = 248.5 - np.abs(x - 248.5)
    half = [(505, 0), (510.5, 0), (513, 22), (518, 36), (526, 46), (535, 50.5), (538, 75), (541, 101), (544, 124), (549, 135.5), (553, 137), (563, 137), (567, 135), (570.5, 118), (575, 92), (580, 58), (585, 50), (595, 44), (606, 34), (612, 30.5), (640, 24.5), (680, 16.5), (695, 13.5)]
    on = step(1.0, 2.4, np.interp(y, *zip(*half)) - np.abs(x - 248.5)); (x0, y0), (x1, y1) = box; hole = zone(w, h, *HOLES, [(497 - p, q) for p, q in HOLES[0]], box=box); i = nd.distance_transform_edt(on < .98, return_distances=False, return_indices=True); a = np.where((on < .98)[..., None], a[i[0], i[1]], a)
    rr = np.hypot(x - 248.5, y - 560); edge = step(44, 47, rr) * (1 - step(66, 74, rr)) * (1 - step(49, 51.5, rr) * np.maximum((np.abs(y - 561) < 23), (np.abs(x - 248.5) < 33) * (y > 580))); a = a * (1 - edge[..., None]) + hexc('#232426') * edge[..., None]; hole = blur(hole, 1.0)[..., None]; a = grey(a, .7) * (1 - hole) + hexc('#0c0d0e') * hole; return a.astype(np.float32)


def console(_):
    # the lever stands on it as a thing of its own: the gate's plate as it is without it
    w, h = SIZES['console']; a = cut('S2-dash', CUTS['console'], w, h); q = CUTS['console']; x, y = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); x, y = 691 + 112 * x - 1.5 * y * (1 - x) + .5 * y * x, 342 + 347 * y; P = lambda pts: blur(area(w, h, [((p - 691) / 112, (r - 342) / 347) for p, r in pts]), .7)
    d = zone(w, h, [(722.5, 340), (767.5, 340), (767.5, 384), (722.5, 384)], box=[(691, 342), (803, 689)]); c = np.linspace(.035, .055, h)[:, None, None] * np.ones((1, w, 3), np.float32); a = a * (1 - blur(d, 1.5)[..., None]) + c * blur(d, 1.5)[..., None]
    rim = P([(729, 384.5), (764, 384.5), (767, 394), (768, 433), (724.5, 433), (726, 394)]); plate = P([(730, 386), (763, 386), (765.5, 395), (766.3, 431.5), (726, 431.5), (727.5, 395)]); brush = (1 + .05 * nd.gaussian_filter(np.random.default_rng(3).standard_normal((h, w)), (.4, 6)) * 3)[..., None]; sheen = (.55 + .16 * np.cos((x - 742) / 14))[..., None]
    a = a * (1 - rim[..., None]) + hexc('#101113') * rim[..., None]; a = a * (1 - plate[..., None]) + np.array([.98, 1, 1.02]) * sheen * brush * plate[..., None]
    gate = np.maximum.reduce([P([(cx - 2.6, 396), (cx + 2.6, 396), (cx + 2.6, 423), (cx - 2.6, 423)]) for cx in (736.5, 746.2, 756)] + [P([(734, 407), (758.5, 407), (758.5, 412.5), (734, 412.5)])]); a = a * (1 - gate[..., None]) + hexc('#08090a') * gate[..., None]
    for cx, cy in ((732.2, 390), (760.6, 390), (730.5, 427.5), (762, 427.5)): r = np.hypot(x - cx, y - cy); m = (1 - step(1.7, 2.3, r))[..., None]; a = a * (1 - m) + (.16 + .5 * step(.9, 1.5, r))[..., None] * m
    return np.clip(soft_(a), 0, 1)


def door(_):
    w, h = SIZES['door']; a = cut('S2-door', CUTS['door'], w, h); k = (.7 * (1 - amber(a)))[..., None]; return (a * (1 - k) + k * lum(a)[..., None] * np.array([1.01, 1.0, 1.0])).astype(np.float32)


def holes(n, thr=.62):
    # (the straps' two openings: dark, not the wall)
    a = unred(clean(cut('S2-seats', CUTS[n], *SIZES[n]), 6)); m = nd.binary_dilation((blur(lum(a), .8) > thr) & (np.ptp(blur(a, .8), -1) < .10), iterations=4); m = blur(m.astype(np.float32), 1)[..., None]; return (a * (1 - m) + hexc('#0b0c0d') * m).astype(np.float32)


def leather(a, k=1.0, top=1.35):
    # (anthracite) one tone all over, as dark as the front; the wall's light on an edge is taken down to the leather's own
    front = np.array([.236, .237, .242], np.float32) * k; keep = amber(a)[..., None]; b = like(grey(a, .8), step(.05, .10, lum(a)), front); l = lum(b); t = top * lum(front[None, None])[0, 0]; b = b * (np.where(l > t, t + (l - t) * .3, l) / (l + 1e-4))[..., None]; return (b * (1 - keep) + a * keep).astype(np.float32)


SUEDE = [(.5 + s * p, q) for s in (-1, 1) for p, q in ([(0, .478), (.16, .485), (.215, .51), (.24, .56), (.265, .70), (.29, .99), (0, .99)][::s])]
STRIPE = lambda x: (x - 235) / 157
def bench(a):
    # its head rests are parts of their own: the leather over each place runs on behind them; the right place is the left one's mirror
    h, w = a.shape[:2]; a = a.copy(); a[:, w - w // 2:] = a[:, :w // 2][:, ::-1]; u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    for x0, x1 in ((602, 662), (771, 831)):
        c = area(w, h, [((x - 564) / 305, (y - 408) / 136) for x, y in ((x0, 400), (x1, 400), (x1, 424), (x1 - 4, 430), (x1 - 9, 432), (x0 + 9, 432), (x0 + 4, 430), (x0, 424))]); m = blur(c, 2)[..., None]; col = a[round(.21 * h):round(.24 * h), round(.09 * w):round(.12 * w)].mean((0, 1)); a = a * (1 - m) + knit(col, w, h, .03) * m
    return leather(a)


def napped(w, h, tone=.20):
    """suede as it lies: its nap brushed this way and that, no longer one way than the other"""
    n = .07 * noise(w, h, 26, 5) + .05 * noise(w, h, 11, 6) + .035 * noise(w, h, 4, 7); return (knit((tone * 1.02, tone, tone), w, h, .05) * (1 + n)[..., None]).astype(np.float32)


def renap(a, *polys, keep=.05, tone=.20, soft=3):
    """the suede of these places laid new; what is drawn on it (the stripe, a seam, stitches) stays"""
    h, w = a.shape[:2]; l = lum(a); line = nd.maximum_filter(np.maximum(amber(a), step(keep * .5, keep, np.abs(blur(l, .7) - nd.median_filter(l, (1, 25))))), 5); m = blur(area(w, h, *polys) * (1 - line), soft)[..., None]; m = m * (1 - nd.maximum_filter(amber(a), 5)[..., None]); return (a * (1 - m) + napped(w, h, tone) * m).astype(np.float32)


def pad(a):
    # the seat's middle and its sides go on over the front's edge: the front's own suede in the middle, the sides' leather beside it
    h, w = a.shape[:2]; t = int(h * .74); a = unred(a); up = a[t - (h - t):t][::-1]; mid = clean(cut('S2-seats', [(247, 278), (379, 312)], round(.54 * w), h - t)); x0 = round(.23 * w); f = up.copy() * .92; mid = mid * (lum(a[round(.3 * h):t, x0 + 9:x0 + 30]).mean() / lum(mid[:, 9:30]).mean()); f[:, x0:x0 + mid.shape[1]] = mid; e = 3; f[:, x0 - e:x0 + 1] *= .45; f[:, x0 + mid.shape[1] - 1:x0 + mid.shape[1] + e] *= .45; a[t:] = f; return renap(soft_(a), [(.245, .15), (.46, .15), (.46, .985), (.245, .985)], [(.54, .15), (.755, .15), (.755, .985), (.54, .985)])


def lift(a, k):
    """the dark cloths brought up as far as the light in a car needs (the pictures' studio is brighter), the metal, the amber and what is lit left alone"""
    m = (1 - step(.30, .42, lum(a))) * (1 - amber(a)); return np.clip(a * (1 + (k - 1) * m)[..., None], 0, 1).astype(np.float32)


def unred(a):
    """the belts' red buckles out of a seat: the leather beside each goes on over its place"""
    m = nd.binary_dilation((a[..., 0] - 1.55 * np.maximum(a[..., 1], a[..., 2]) > .05) & (nd.maximum_filter(amber(a), 5) < .3), iterations=9); i = nd.distance_transform_edt(m, return_distances=False, return_indices=True); k = blur(m.astype(np.float32), 2)[..., None]; return (a * (1 - k) + blur(a[i[0], i[1]], 4) * k).astype(np.float32)


def soft_(a):
    """the studio's cold light out of the leather and the suede, the amber left as it is"""
    k = (.7 * (1 - amber(a)))[..., None]; return (a * (1 - k) + k * lum(a)[..., None] * np.array([1.01, 1.0, 1.0])).astype(np.float32)


def benchpad(a):
    # (as dark as the back over it, the light that lies on it in the picture taken off; its suede and its stripe laid straight on from the back's)
    a = calm(leather(unred(a), .95), 7); h, w = a.shape[:2]; u = (np.arange(w) + .5) / w; u = np.minimum(u, 1 - u); m = (step(.112, .116, u) * (1 - step(.352, .356, u)))[None, :, None]; new = napped(w, h); v = ((np.arange(h) + .5) / h)[:, None]
    seam = np.exp(-((u - .114) / .0022) ** 2) + np.exp(-((u - .354) / .0022) ** 2); new = new * (1 - .55 * np.exp(-((v - .52) / .012) ** 2))[..., None]; a = a * (1 - m) + new * m; a = a * (1 - .6 * seam[None, :, None]); d = np.abs(u - .2186)
    k = (1 - step(.0088, .0108, d))[None, :, None]; a = a * (1 - k) + hexc('#c8793a') * k; t = np.exp(-((d - .0155) / .0011) ** 2)[None] * (np.sin(np.arange(h) / 1.6) > -.3)[:, None]; return (a * (1 - .5 * t[..., None]) + hexc('#8b8076') * .5 * t[..., None]).astype(np.float32)


def glass():
    """the one wide screen over the dash (1 Jan 2027, in place of its round dials): what the engine turns along its top, the speed, the gear; the way on a map; what is playing, the air.
    What moves on it when it is driven lies over this (`live` in S2.json; src/workers/instruments.ts): a place changed here is changed there"""
    w, h = SIZES['screens']; d = Drawn(w, h, '#050607', 4); hot, dim, ink, card = '#e8812a', '#8d9399', '#eceff1', '#14181b'
    d.box(24, 18, 416, 34, '#262b30', 8); d.box(24, 18, 62, 34, hot, 8); d.box(368, 18, 416, 34, '#c8342c', 8)
    for k in range(9): x = 24 + 49 * k; d.line([(x, 39), (x, 45)], '#aeb5ba' if k < 7 else '#e0483c', 1.8); d.text(min(max(x, 29), 411), 54, str(k), 12.5, '#c3c9cd' if k < 7 else '#e0483c')
    d.text(220, 112, '0', 72); d.text(220, 160, 'km/h', 15, dim); d.text(356, 118, 'N', 66, hot); d.text(28, 88, '14:20', 21, ink, 'lm'); d.text(28, 114, 'N 0\u00b0', 14, dim, 'lm'); d.text(28, 140, '0.0 km', 15, ink, 'lm'); d.text(28, 168, '31\u00b0 outside', 12.5, dim, 'lm')
    d.way((452, 10, 818, 190), '#171c20', '#3e474e', hot, 10); d.box(464, 21, 552, 48, '#0a0d0f', 7); d.text(508, 34.5, '350 m', 16)
    d.box(830, 10, 1014, 106, card, 9); d.box(842, 22, 882, 62, hot, 6); d.disc(862, 42, 11, '#14181b'); d.disc(862, 42, 4, hot); d.text(893, 33, 'Highlife', 16, an='lm'); d.text(893, 52, '90.5 FM', 12.5, dim, 'lm'); d.box(842, 78, 1002, 81, '#343b41', 1); d.box(842, 78, 916, 81, hot, 1)
    d.box(830, 114, 1014, 190, card, 9); d.text(844, 145, '22\u00b0', 27, an='lm'); d.text(1000, 145, 'Auto', 14, dim, 'rm'); [d.box(844 + 32 * k, 170, 870 + 32 * k, 175, hot if k < 3 else '#343b41', 2) for k in range(5)]; return d.done()


def screen():
    """the upright one in the spine: how the car is set, the air; a silver frame round it"""
    w, h = SIZES['panel']; d = Drawn(w, h, '#0a0b0c', 4); hot, dim, ink, card = '#e8812a', '#8d9399', '#eceff1', '#15191c'; d.box(0, 0, w, h, '#17181a', 0); d.box(1.5, 1.5, w - 1.5, h - 1.5, '#b4b8bc', 22); d.box(6.5, 6.5, w - 6.5, h - 6.5, '#5d6165', 19); d.box(9, 9, w - 9, h - 9, '#050607', 17); x0, x1 = 24, w - 24
    d.text(w / 2, 38, 'Drive', 18, dim)
    for k, (t, s) in enumerate((('Road', 'soft'), ('Sport', 'firm'), ('Track', 'hard'))): y = 60 + 58 * k; on = k == 1; d.box(x0, y, x1, y + 50, hot if on else card, 8); d.text(x0 + 14, y + 25, t, 19, '#1a0d04' if on else ink, 'lm'); d.text(x1 - 12, y + 25, s, 12.5, '#4a2609' if on else dim, 'rm')
    d.box(x0, 244, x1, 350, card, 8); d.text(w / 2, 278, '22\u00b0', 32); d.text(w / 2, 306, 'Auto', 13, dim); [d.box(x0 + 14 + 24 * k, 328, x0 + 32 + 24 * k, 333, hot if k < 3 else '#343b41', 2) for k in range(5)]; return d.done()


def rim(s):
    # dark suede, an amber band at the top, a seam at each hand, sewn along its inner side
    w, h = s.flat('rim'); v, u = np.mgrid[0:h, 0:w]; u, v = (u + .5) / w, (v + .5) / h; a = knit(hexc('#29282a'), w, h, .05) * (1 + .05 * noise(w, h, 9, 5))[..., None]; m = (1 - step(.0098, .0118, u))[..., None]; a = a * (1 - m) + hexc('#cf7f30') * (1 + .02 * noise(w, h, 1, 2))[..., None] * m; g = np.exp(-(((u - .0112) * w) / 1.1) ** 2) + np.exp(-(((u - .288) * w) / 1.4) ** 2)
    n = np.arange(w) % 9; k = (((n > 0) & (n < 6))[None] * np.exp(-((np.arange(h) - .9 * h) / 1.3) ** 2)[:, None] * (u > .012))[..., None]; a = a * (1 - .6 * np.clip(g, 0, 1)[..., None]); a = a * (1 - k * .7) + hexc('#8f8578') * k * .7; s.put('rim', np.clip(a, 0, 1).astype(np.float32), np.where(m[..., 0] > .5, .5, .92), np.where(m[..., 0] > .5, VINYL, NAP), h=-.6 * np.clip(g, 0, 1))


def bay(t):
    # the cowl; the wings, the towers, the panel across the front; the brace from tower to tower and to the wall; the runners, the hoses, the battery, the filter's box, the pots
    t.box([(130, 75), (870, 60), (880, 135), (120, 150)], 262); t.box([(-5, 145), (70, 148), (56, 430), (-5, 430)], 238, paint=True); t.box([(930, 148), (1005, 145), (1005, 430), (944, 430)], 238, paint=True); t.box([(150, 606), (850, 606), (880, 690), (120, 690)], 246)
    for x in (183, 818): t.disc(x, 272, 66, 190, 10); t.disc(x, 272, 40, 204, 8)
    # (a hand wider than they are drawn, so that what goes down beside them is the dark next to them and not their metal run long)
    t.tube([(209, 300), (272, 280), (350, 265), (408, 261), (500, 261), (592, 261), (665, 265), (732, 282), (791, 299)], 18, 206, 214, 220, 222, 222, 222, 220, 214, 206); t.tube([(268, 275), (379, 230), (483, 192)], 15, 214, 220, 226); t.tube([(737, 277), (631, 231), (517, 192)], 15, 214, 220, 226)
    t.box([(446, 250), (554, 250), (554, 358), (446, 358)], 216, soft=5); t.tube([(455, 288), (396, 290), (356, 314), (336, 356)], 26, 210, 208, 200, 184); t.tube([(455, 330), (402, 332), (364, 356)], 24, 206, 202, 190); t.tube([(545, 288), (604, 290), (640, 314), (660, 356)], 26, 210, 208, 200, 184); t.tube([(545, 330), (598, 332), (632, 356)], 24, 206, 202, 190)
    t.tube([(500, 352), (500, 440), (482, 492), (440, 512), (372, 512)], 32, 200, 202, 200, 198, 198); t.tube([(372, 512), (330, 500), (318, 440), (320, 380), (350, 330)], 24, 196, 192, 188, 188, 184); t.box([(114, 350), (244, 350), (240, 468), (134, 464), (108, 410)], 220, soft=3)
    t.box([(682, 150), (820, 168), (800, 236), (672, 214)], 232, soft=3); t.box([(245, 196), (291, 196), (288, 252), (245, 252)], 208); t.disc(265, 204, 17, 230, 6); t.disc(364, 206, 14, 206, 6); t.box([(364, 378), (450, 380), (450, 464), (370, 460)], 188); t.box([(560, 376), (632, 380), (628, 464), (555, 462)], 188)
    t.disc(664, 452, 25, 206, 8); t.disc(708, 459, 17, 200, 6); t.disc(500, 548, 36, 176, 6); t.disc(563, 515, 25, 180, 6); t.disc(229, 543, 17, 218, 6); t.box([(290, 568), (366, 566), (366, 606), (290, 606)], 214); t.disc(330, 588, 18, 228, 5); t.disc(793, 526, 20, 220, 6); t.box([(784, 415), (815, 412), (812, 462), (786, 462)], 200)


def paint():
    w, h = SIZES['dash']; box = [(691, 342), (803, 689)]; dw, dh = SIZES['door']; suede = area(dw, dh, [(.03, .33), (.33, .14), (.40, .30), (.86, .31), (.80, .42), (.72, .52), (.13, .52), (.07, .60)], [(.58, .10), (.99, .04), (.99, .17), (.88, .27), (.80, .27)])
    lea, whole = (.52, VINYL), lambda a: np.ones(a.shape[:2], np.float32); body = np.maximum.reduce([onsheet([(38, 50), (962, 50), *LIP[::-1]])]); bw, bh = SIZES['bench']; pw, ph = SIZES['benchpad']
    # (the vehicle's own metal is a dark grey in the picture, as its plastic is: brought up where it is for its paint to be laid on)
    s = car('S2', CUTS, plastic=(.6, FINE), cloth=lea, form=top_, blocks=bay, face=V(60), tone=(-1, -.5), sil=1.0, cap=.012, bay=((62, 140), (938, 140), (938, 672), (62, 672)),
            rules={'*seat': [(amber, .5, VINYL)], 'seat': [(area(*SIZES['seat'], SUEDE), .93, NAP), (amber, .5, VINYL)], 'pad': [(area(*SIZES['pad'], [(.23, 0), (.77, 0), (.77, 1), (.23, 1)]), .93, NAP), (amber, .5, VINYL)],
                   'bench': [(area(bw, bh, [(.09, .28), (.29, .28), (.33, .99), (.10, .99)], [(.71, .28), (.91, .28), (.90, .99), (.67, .99)]), .93, NAP), (amber, .5, VINYL)], 'benchpad': [(area(pw, ph, [(.114, 0), (.354, 0), (.354, 1), (.114, 1)], [(.646, 0), (.886, 0), (.886, 1), (.646, 1)]), .93, NAP), (amber, .5, VINYL)],
                   'dash': [(body, .93, NAP), (lambda a: metal(a) * (1 - body), .42, NONE)], 'door': [(suede, .93, NAP), (lambda a: metal(a) * area(dw, dh, [(.42, .30), (.86, .30), (.86, .75), (.42, .75)]), .42, NONE)], 'hub': [(metal, .42, NONE)], 'console': [(metal, .42, NONE), (amber, .55, NONE)], 'back': [(whole, .62, VINYL)], 'valance': [(whole, .62, FINE)]},
            fix=dict(dash=lambda a: lift(dash(a), 1.15), bench=bench, seat=lambda a: lift(soft_(even(holes('seat'))), 1.2), pad=lambda a: lift(pad(a), 1.1), back=lambda a: leather(holes('back'), .8), side=lambda a: leather(clean(a, 5), .95), padside=lambda a: leather(a, .95), head=leather, benchpad=benchpad, hub=hub, console=lambda a: lift(console(a), 1.1), door=door, roof=lambda a: soft_(a) * np.array([1.25, 1.2, 1.15], np.float32), lamp=soft_),
            swatch=cells('#262627', '#2d2d2f', '#2d2c2e', '#2d2c2e', '#1a1b1d', '#141516', cloth_kind=VINYL, cloth_ro=.52))
    plainvisor(s, hexc('#343335'), '#77706a', ro=.93); w, h = SIZES['screens']; s.put('screens', glass(), .16, NONE, h=np.zeros((h, w))); w, h = SIZES['panel']; s.put('panel', screen(), .16, NONE, h=np.zeros((h, w))); rim(s)
    x, y, w, h = s.at('top'); q = np.s_[y:y + h, x:x + w]; soft = s.k[q] != NONE; s.ro[q] = np.where(soft, .93, s.ro[q]); s.k[q] = np.where(soft, NAP, s.k[q]); s.rgb[q] *= (hexc('#343336') / np.median(s.rgb[q], (0, 1)) * (1 + .04 * noise(w, h, 14, 21) + .02 * noise(w, h, 4, 22))[..., None]); return s


if __name__ == '__main__': draw_up(f'{NUMBERS}S2.seats.bin', 1.38)
