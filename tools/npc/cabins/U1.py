"""Summit's sheet, cut out of its own pictures (recipe.py): saddle tan, black and dark brushed metal, one long pane of glass over the dash, a second one lying in the console"""
import cabinsheet
from recipe import *
from S1 import pale, mended, filled, spots, calm, plainvisor, glazed
from U2 import Drawn, plainly, boxed, part

SIZES = {**CAR, 'dash': (2048, 544), 'screens': (1520, 172), 'top': (1024, 224), 'console': (232, 600), 'hub': (560, 376), 'back': (352, 400), 'door': (704, 432), 'roof': (256, 256), 'bench': (608, 264), 'benchpad': (608, 120), 'rear': (384, 184)}
CUTS = dict(
    seat=[(175.5, 85), (331.5, 243)], pad=[(184, 158), (322, 236)], padfront=[(186, 249), (318, 289)], back=[(168.5, 432), (336.5, 611)], head=[(220, 25), (286, 81)], headback=[(217, 371.5), (289, 426)],
    side=[(89, 645, 621), (95, 650, 616), (102, 655, 614.5), (112, 660.5, 613.5), (124, 665, 613.5), (136, 668.5, 616), (146, 674, 619), (155, 686, 623), (165, 698, 627.5), (176, 705.5, 632), (188, 711, 637), (200, 714.5, 640), (212, 715.5, 642.5), (224, 712.5, 645), (236, 707, 648)],
    padside=[(708, 259, 263.5), (716, 257, 268.5), (730, 253, 269), (750, 248, 268), (770, 245, 267), (790, 243, 266), (810, 243.5, 266), (822, 246, 270), (830, 249, 278), (836, 254, 272)],
    valance=[(655, 257, 283), (662, 250, 296), (672, 248, 306), (684, 250, 309), (700, 260.5, 310.5), (716, 270.5, 311), (740, 271, 311), (770, 269.5, 310.5), (800, 269, 310), (814, 270, 303), (821.5, 275, 299)],
    bench=[(549.5, 408), (904.5, 563)], benchpad=[(527, 570), (927.5, 637)],
    dash=[(43, 97), (957, 340)], wheel=(198.5, 561), tube=11.7, hub=[(78.5, 521), (318.5, 682)], badge=(198.5, 571), console=[(939, 482), (939, 680), (391, 668), (391, 494)],
    door=[(277, 268), (770, 277), (784, 612), (313, 612)], roof=[(290, 275), (345, 370)], visor=[(300, 100), (436, 90), (438, 146), (303, 160)], lamp=[(462, 98), (538, 170)],
    floor=[(290, 575), (370, 630)], rear=[(300, 480), (700, 480), (700, 545), (300, 545)])
U, V = lambda x: (x - 43) / 914, lambda y: (y - 97) / 243
TAN, BLACK, METAL, IVORY = '#b0744a', '#303236', '#6a6d70', '#cfc2ae'
A, B = (0, 0, 1296, 140), (1304, 0, 1520, 172)                    # its two panes on `screens`: the dash's, the console's
tan = lambda a: step(.22, .42, (blur(a, .8)[..., 0] - blur(a, .8)[..., 2]) / (lum(blur(a, .8)) + .02))
bright = lambda a: step(.36, .5, blur(lum(a), .7)) * (1 - step(.10, .18, np.ptp(blur(a, 1), -1)))


hexed = lambda c: '#%02x%02x%02x' % tuple(int(round(255 * q)) for q in c)


def glass():
    d = Drawn(*SIZES['screens'], ground='#040607'); teal, sand, dim = '#6fb5b0', '#d9b48a', '#7d878c'
    # behind the wheel: the speed, the lane before the car, the range
    x0, x1 = 34, 372; m = (x0 + x1) / 2; d.box(x0, 12, x1, 128, '#0a1015', 4); d.poly([(m - 9, 58), (m + 9, 58), (m + 74, 126), (m - 74, 126)], '#17242b')
    for s in (-1, 1): d.line([(m + s * 9, 58), (m + s * 74, 126)], teal, 1.8)
    d.line([(m, 62), (m, 70)], '#dfe5e6', 1.2); d.line([(m, 76), (m, 86)], '#dfe5e6', 1.6); d.box(m - 13, 92, m + 13, 108, '#c9ced0', 4); d.box(m - 9, 94, m + 9, 99, '#1a2227', 2); d.box(m - 14, 105, m - 8, 108, '#c8402e', 1); d.box(m + 8, 105, m + 14, 108, '#c8402e', 1)
    d.text(m, 34, '14:20', 15, wt=600); d.text(x0 + 58, 62, '0', 50, wt=600); d.text(x0 + 58, 97, 'km/h', 13, dim, wt=500); d.text(x1 - 52, 54, 'P', 34, sand); d.text(x1 - 52, 88, '412 km', 14, wt=600); d.box(x1 - 84, 102, x1 - 20, 107, '#26333a', 2); d.box(x1 - 84, 102, x1 - 40, 107, teal, 2)
    # the middle: the way, with the car's row of signs beside it
    x0, x1 = 462, 844; d.box(x0, 12, x1, 128, '#0c1318', 4); d.way((x0 + 34, 14, x1 - 2, 126), '#16222a', '#3a4b54', sand)
    for k in range(4): y = 28 + 28 * k; c = sand if k == 0 else '#aeb7ba'; q = x0 + 17; (d.poly([(q - 6, y), (q, y - 6), (q + 6, y), (q + 6, y + 6), (q - 6, y + 6)], c) if k == 0 else d.poly([(q, y - 7), (q + 6, y + 6), (q, y + 2), (q - 6, y + 6)], c) if k == 1 else (d.disc(q - 3, y + 4, 3, c), d.line([(q, y + 4), (q, y - 6), (q + 5, y - 4)], c, 1.6)) if k == 2 else (d.disc(q, y, 6, None, c, 1.6), d.disc(q, y, 2, c)))
    d.box(x0 + 44, 22, x0 + 138, 48, '#0a1014', 6); d.poly([(x0 + 52, 42), (x0 + 52, 33), (x0 + 60, 33), (x0 + 60, 28), (x0 + 69, 35), (x0 + 60, 42), (x0 + 60, 37), (x0 + 56, 37), (x0 + 56, 42)], teal); d.text(x0 + 78, 35, '350 m', 15, an='lm')
    # the passenger's: a wave of light, what is playing
    x0, x1 = 910, 1262; d.box(x0, 12, x1, 128, '#0a1116', 4); x = np.linspace(0, 1, 60)
    for k in range(9):
        t = k / 8; c = ['#123038', '#174049', '#1d525a', '#24666c', '#2e7d80', '#3f9693', '#5fb0a9', '#8fcac2', '#c9e6df'][k]; d.line([(x0 + 4 + q * (x1 - x0 - 8), 84 + (26 - 20 * t) * np.sin(q * 5.2 + .5 * t) * (1 - .4 * q) - 8 * t) for q in x], c, 1.5)
    d.text(x0 + 18, 34, 'Highlife', 18, an='lm'); d.text(x0 + 18, 54, '90.5 FM', 13, dim, 'lm', 500); d.poly([(x1 - 42, 26), (x1 - 42, 42), (x1 - 29, 34)], '#e9ecee'); d.poly([(x1 - 62, 28), (x1 - 62, 40), (x1 - 71, 34)], dim); d.poly([(x1 - 22, 28), (x1 - 22, 40), (x1 - 13, 34)], dim)
    # the console's: the air
    x0, y0, x1, y1 = B; d.box(x0, y0, x1, y1, '#040607'); d.box(x0 + 9, y0 + 9, x1 - 9, y1 - 9, '#0a1116', 5); q, y = (x0 + x1) / 2, 78
    d.arc(q, y, 40, 135, 405, '#26333a', 5); d.arc(q, y, 40, 135, 300, sand, 5); d.text(q, y - 3, '22\u00b0', 27, wt=600); d.text(q, y + 21, 'Auto', 11, dim, wt=500)
    for s in (-1, 1): d.text(q + s * 74, y - 3, '22\u00b0', 17, '#c9ced0', wt=600); d.poly([(q + s * 74 - 6, y - 21), (q + s * 74 + 6, y - 21), (q + s * 74, y - 29)], teal); d.poly([(q + s * 74 - 6, y + 14), (q + s * 74 + 6, y + 14), (q + s * 74, y + 22)], teal)
    for k in range(5): d.box(q - 52 + 22 * k, 138, q - 36 + 22 * k, 143, teal if k < 3 else '#26333a', 2)
    return d.done()


def level(a, xs, rows, to):
    """a dash whose lines sag towards its middle laid straight: at each of `xs` (its places across) where its lines are down it (`rows`, one list a line), and where they go (`to`)"""
    h, w = a.shape[:2]; x = (np.arange(w) + .5) / w; src = np.stack([np.interp(x, xs, r) for r in rows], 0); y = (np.arange(h) + .5) / h; o = np.empty_like(a)
    for i in range(w): v = np.interp(y, to, src[:, i]) * h - .5; k = np.clip(np.floor(v).astype(int), 0, h - 2); t = np.clip(v - k, 0, 1)[:, None]; o[:, i] = a[k, i] * (1 - t) + a[k + 1, i] * t
    return o


def black(a, m, c=BLACK, keep=.55, soft=20):
    """black leather with the studio's lamp off it, where `m` is: its own colour, its seams and its grain kept, a little of what lies over it"""
    l = lum(a); b = blur(l, soft); near = np.clip(l / (blur(l, 5) + .015), .4, 1.9); q = hexc(c) * (np.clip(b / max(float(np.median(b[m > .5])), .02), .6, 1.5) ** keep * near)[..., None]; m = m[..., None]; return np.clip(a * (1 - m) + q * m, 0, 1).astype(np.float32)


LEATHER = (.58, VINYL)
hide = lambda a, k=1.0: like(a, tan(a), HIDE * k)
HIDE = np.array([.61, .388, .262], np.float32)
paled = lambda a, t=.62: (blur(lum(a), .8) > t) & (np.ptp(blur(a, .8), -1) < .16)
XS = [U(x) for x in (43, 70, 100, 150, 180, 330, 400, 500, 600, 670, 750, 850, 900, 940, 957)]
ROWS = [[V(q) for q in r] for r in (
    [97] * 15, [136] * 15,
    (197.5, 198, 199, 201, 202, 202.5, 204.5, 205, 204.5, 203.5, 202, 199.5, 198, 197, 197),
    (230.5, 231, 232.5, 235.5, 236.5, 238, 241.5, 242, 241.5, 240, 238, 234, 231, 230, 230),
    (256, 258, 261, 262.5, 263, 266, 268, 269, 268, 266.5, 264, 259, 256, 252, 251),
    [340] * 15)]
TO = [V(q) for q in (97, 136, 202, 238, 265, 340)]


def dash(a):
    h, w = a.shape[:2]; a = level(a, XS, ROWS, TO); u, v = spots(a); e = np.minimum(u, 1 - u)
    # its top and the ledge under the glass: black leather, the studio's lamp off it
    a = black(a, area(w, h, [(0, 0), (1, 0), (1, V(133)), (U(850), V(133)), (U(850), V(118)), (U(150), V(118)), (U(150), V(133)), (0, V(133))]), '#444445')
    a = black(a, area(w, h, [(U(43), V(180)), (U(95), V(174)), (U(150), V(176)), (U(156), V(186)), (U(844), V(186)), (U(850), V(176)), (U(905), V(174)), (U(957), V(180)), (U(957), V(206.5)), (U(43), V(206.5))]) * (1 - tan(a)) * (1 - bright(a)), '#58585a')
    # behind the glass, and what is seen past its ends: the brushed metal runs on
    a = plainly(a, boxed(a, U(214), V(117), U(786), V(181), .004), '#050607', keep=0)
    for x0, x1, t in ((147, 218, 0), (782, 853, 1)): a = without(a, (U(x0), V(97), U(x1), V(180)), take=t, grain=(U(100), V(145), U(145), V(172)), side=.004)
    # the console's front goes (it is a part of its own): the dark under the dash runs on behind it
    a = plainly(a, boxed(a, U(372), V(271), U(628), 1.2, .006), '#101011', keep=0)
    m = step(V(262), V(270), v) * (1 - tan(a)); a = a * (1 + .55 * m[..., None]); m = area(w, h, [(U(40), V(137)), (U(218), V(137)), (U(218), V(174)), (U(95), V(174)), (U(50), V(198))], [(U(782), V(137)), (U(960), V(137)), (U(950), V(198)), (U(905), V(174)), (U(782), V(174))]); a = a * (1 + .5 * m[..., None]); return np.clip(a, 0, 1).astype(np.float32)


walled = lambda a: filled(a, (tan(a) < .45) & (blur(lum(a), .8) > .42), 6, 5)      # (what is left of the pale room round a thing of tan leather)
def seat(a): u, v = spots(a); return hide(mended(filled(walled(a), (v > .86) & (np.minimum(u, 1 - u) < .10) & (tan(a) < .5), 4), (.22, 0, .78, .075), (.13, .12, .25, .19)))
def back(a): u, v = spots(a); e = np.minimum(u, 1 - u); return hide(filled(filled(a, (tan(a) < .5) & (e < .11), 5, 4), (tan(a) < .4) & (v > .9), 4))
def side(a): u, v = spots(a); return hide(filled(a, (tan(a) < .45) & ((u < .32) & ((v < .12) | (blur(lum(a), .8) > .42)) | (u > .93)) | (v < .14) & (u > .5) & (lum(a) < .3), 5, 4))
def bench(a):
    # its right place is the left one's mirror (no belts); its head rests are parts of their own, the brackets at its foot are not its cloth
    h, w = a.shape[:2]; a = a.copy(); a[:, w - w // 2:] = a[:, :w // 2][:, ::-1]; u, v = spots(a); a = filled(walled(a), (v > .74) & (tan(a) < .35), 5)
    for x0, x1 in ((.352, .43), (.57, .648)): a = mended(a, (x0, .73, x1, 1), (.44, .25, .56, .5), top=True)
    for x0, x1, y in ((.10, .335, .085), (.665, .90, .085), (.395, .605, .09)): a = mended(a, (x0, 0, x1, y), (.068, .11, .115, .20))
    return hide(a)


def pad(a):
    # its cushion drawn (the picture sees it edge on): a perforated panel in its seams, plain leather round it
    h, w = a.shape[:2]; t = int(h * .74); y, x = np.mgrid[0:t, 0:w]; u, v = (x + .5) / w, (y + .5) / t; b = np.broadcast_to(HIDE, (t, w, 3)) * (1 + .02 * noise(w, t, 30, 5) + .012 * noise(w, t, 3, 6))[..., None]; e = .215 - .02 * np.sin(v * np.pi); d = np.minimum(np.minimum(u - e, 1 - e - u) * 500, (.86 - .05 * (2 * u - 1) ** 2 - v) * 430)      # (mm in from the panel's seam)
    hole = (np.cos(2 * np.pi * x / 5) * np.cos(2 * np.pi * y / 5) > .55) * step(9, 13, d); seam = np.exp(-(d / 2.0) ** 2); thread = np.maximum(np.exp(-((np.abs(d) - 6.5) / 1.1) ** 2), 0) * (np.sin((x + y) * 1.1) > -.2)
    b = b * (1 - .25 * hole - .62 * seam + .12 * thread * (1 - seam))[..., None]; o = np.concatenate([b, hide(walled(a[t:]))], 0); return np.clip(o, 0, 1).astype(np.float32)
def benchpad(a): u, v = spots(a); return calm(hide(filled(a, (v < .16) & (((lum(a) < .3)) | (a[..., 0] > 3.2 * a[..., 1])), 5)))
def head(a): a = walled(a); u = spots(a)[0]; k = (np.median(lum(a)) / (blur(lum(a), 7) + .02)).clip(.8, 1.6) ** .7; return hide(np.clip(a * np.where(u > .5, k, 1)[..., None], 0, 1).astype(np.float32))


def hub(a):
    # (black leather in the middle, tan arms, metal round the keys, dark metal down the fork)
    h, w = a.shape[:2]; X = lambda x: (x - 78.5) / 240; Y = lambda y: (y - 521) / 161
    m = area(w, h, [(X(x), Y(y)) for x, y in ((138, 560), (143, 540), (152, 531), (170, 527), (227, 527), (245, 531), (254, 540), (259, 560), (258, 585), (253, 605), (246, 616), (232, 630), (198, 635), (165, 630), (151, 616), (144, 605), (139, 585))]); a = black(a, m * (1 - tan(a)), '#3e3e40', keep=.45)
    v, u = np.mgrid[0:h, 0:w]; u, v = (u + .5) / w, (v + .5) / h; return hide(filled(a, (m < .5) & ((v < .06) | paled(a, .5) & (v < Y(546)) & (np.abs(u - .5) < .44)), 3), .96)


def rim(a, s=None):
    """black round its outer edge and over its top, tan on the driver's side from the hands down"""
    w, h = SIZES['rim']; v, u = np.mgrid[0:h, 0:w]; u, v = (u + .5) / w, (v + .5) / h; at = .40 + .60 * (1 - step(.300, .318, u)); m = step(-.012, .012, v - at) * step(.300, .306, u); a = hexc('#3a3938') * (1 - m[..., None]) + HIDE * .97 * m[..., None]
    line = np.exp(-((v - at) / .022) ** 2) * step(.300, .306, u); d = .7 * line; k = .6 * line
    for q, only in ((.272, 0), (.735, 1), (.997, 0)): g = np.exp(-(((u - q) * w) / 1.6) ** 2) * (1 - m if only else 1); d += .6 * g; k = np.maximum(k, .5 * g)
    t = np.exp(-((v - .955) / .016) ** 2) * (np.sin(u * w / 1.6) > -.2); a = a * (1 - .5 * t[..., None]) + hexc('#c9b59c') * .5 * t[..., None]; a = a * (1 + .007 * noise(w, h, 5, 4))[..., None]; a = a * (1 - k[..., None]) + hexc('#141414') * k[..., None]
    return np.clip(a, 0, 1).astype(np.float32), d


def door(a):
    h, w = a.shape[:2]; u, v = spots(a); a = black(a, area(w, h, [(-.1, -.1), (1.1, -.1), (1.1, .125), (-.1, .135)]) * (1 - bright(a)), '#444445'); a = a * (1 + .45 * area(w, h, [(-.1, .13), (1.1, .12), (1.1, .295), (-.1, .28)])[..., None] * (1 - bright(a))[..., None] * (1 - tan(a))[..., None]); m = step(.60, .64, v)[..., None]; a = a * (1 + .5 * m); return hide(np.clip(a, 0, 1).astype(np.float32), .97)


def console(a):
    # (under its glass, and out to its two sides there: a part of its own lies over it)
    a = plainly(a, boxed(a, -1, -1, 2, .185, .01), '#19191a', keep=0); a = plainly(a, boxed(a, -1, -1, .085, .2, .01) + boxed(a, .915, -1, 2, .2, .01), hexed(HIDE), keep=0); return hide(a, .97)


def top_(p):
    # the slot along the glass, the broad loudspeaker in the middle under its fine grille, the two seams beside it
    p.slats(p.far(.5, 40, 640, 8, 8), 15, 0); d = p.far(.5, 210, 230, 50, 60); m = 1 - step(-3, 0, d); dots = step(.35, .75, np.sin(p.X / 6 * np.pi) * np.sin(p.Y / 6 * np.pi)); p.h -= m * (.5 + 1.0 * dots); p.dark = np.maximum(p.dark, m * (.10 + .40 * dots)); p.groove(d, 1.6, 1.4)


def bay(t):
    # the cowl over its whole width; the wings and the panel across the front
    t.box([(100, 60), (900, 60), (890, 128), (730, 132), (690, 150), (310, 150), (270, 132), (110, 128)], 262); t.box([(-5, 130), (75, 150), (18, 330), (30, 440), (130, 545), (210, 600), (215, 760), (-5, 760)], 238, paint=False); t.box([(1005, 130), (925, 150), (982, 330), (970, 440), (870, 545), (790, 600), (785, 760), (1005, 760)], 238); t.box([(140, 640), (860, 640), (860, 760), (140, 760)], 240)
    # the two covers, the brace to each tower, the towers
    t.box([(398, 172), (485, 166), (488, 340), (478, 352), (412, 345), (380, 300)], 236, soft=4); t.box([(515, 166), (602, 172), (620, 300), (588, 345), (522, 352), (512, 340)], 236, soft=4)
    t.box([(320, 152), (342, 158), (200, 236), (180, 218)], 222, soft=2); t.box([(658, 158), (680, 152), (820, 218), (800, 236)], 222, soft=2)
    for x in (238, 762): t.disc(x, 232, 52, 200, 8)
    # the air boxes and their hoses
    t.box([(100, 308), (212, 308), (232, 390), (228, 415), (70, 408), (74, 380)], 222, soft=4); t.box([(788, 308), (900, 308), (930, 400), (925, 415), (770, 415), (768, 390)], 222, soft=4)
    t.tube([(225, 365), (275, 356), (325, 340), (385, 322)], 27, 206, 208, 208); t.tube([(772, 365), (725, 356), (675, 340), (615, 322)], 27, 206, 208, 208)
    # the heads' covers, the filler, the thermostat and its hose, the belt's wheels
    t.box([(308, 395), (395, 372), (418, 395), (400, 435), (312, 440)], 190, soft=4); t.box([(600, 380), (680, 395), (690, 440), (610, 435)], 190, soft=4); t.disc(470, 385, 21, 222, 6); t.tube([(515, 385), (560, 420), (610, 462), (690, 470), (735, 505)], 19, 198, 202, 200, 190); t.disc(447, 474, 31, 178, 5); t.disc(513, 448, 25, 190, 5); t.disc(365, 486, 36, 170, 6)
    t.box([(395, 512), (600, 512), (640, 540), (360, 540)], 208, soft=2); t.box([(290, 600), (710, 600), (710, 648), (290, 648)], 214)
    # the pots, their caps
    t.disc(192, 492, 26, 216, 8); t.disc(828, 482, 26, 216, 8); t.disc(768, 284, 28, 214, 8); t.disc(740, 160, 24, 226, 6); t.box([(100, 206), (132, 206), (134, 238), (102, 240)], 216, soft=2)


def carpet(s):
    # the back of the rear seats: carpet, split where they fold, a tan tab to pull each by
    w, h = s.flat('rear'); v, u = np.mgrid[0:h, 0:w]; u, v = (u + .5) / w, (v + .5) / h; a = knit(hexc('#36363a'), w, h, .06); g = np.maximum.reduce([np.exp(-((u - q) * w / 1.8) ** 2) for q in (.36, .64)] + [np.exp(-((v - .93) * h / 1.6) ** 2)]); a = a * (1 - .75 * g[..., None]); k = np.full((h, w), NAP, np.uint8); ro = np.full((h, w), .96, np.float32)
    for q in (.18, .82): m = ((np.abs(u - q) < .012) & (v > .10) & (v < .34)); a = np.where(m[..., None], HIDE * .9, a); k = np.where(m, VINYL, k); ro = np.where(m, .55, ro)
    s.put('rear', a.astype(np.float32), ro, k, h=-1.2 * g)


def paint():
    a = pic('U1-bonnet'); cabinsheet._pics['U1-bonnet'] = (.80 * np.clip(a, 0, 1) ** 1.45).astype(np.float32)      # (its room is brighter than a bay is: black covers came out grey in the sun)
    metal = lambda a: step(.30, .42, blur(lum(a), .7)) * (1 - step(.10, .18, np.ptp(blur(a, 1), -1))); w, h = SIZES['dash']; hidef = (tan, .52, VINYL)
    recess = area(w, h, [(U(40), V(137)), (U(200), V(137)), (U(200), V(174)), (U(95), V(174)), (U(50), V(196))], [(U(800), V(137)), (U(960), V(137)), (U(950), V(196)), (U(905), V(174)), (U(800), V(174))])
    with pale(thr=.80, sat=.05):
        s = car('U1', CUTS, form=top_, blocks=bay, plastic=(.6, FINE), cloth=LEATHER, face=V(99), tone=(-1, -.5), sil=.9, cap=.012, bay_ro=.55,
                rules={'dash': [(area(w, h, [(0, 0), (1, 0), (1, V(207)), (0, V(207))]), .58, VINYL), (recess, .42, NONE), (metal, .36, NONE), hidef], 'door': [(metal, .36, NONE), hidef], 'console': [(metal, .36, NONE), hidef], 'hub': [(metal, .34, NONE), hidef]},
                fix=dict(dash=dash, seat=seat, back=back, side=side, padside=side, valance=lambda a: filled(a, paled(a, .5), 5), head=head, bench=bench, benchpad=benchpad, pad=pad, hub=hub, door=door, console=console),
                swatch=cells('#38393b', hexed(HIDE * .97), '#b9ac98', '#b9ac98', '#1f2021', '#1e1e20', cloth_kind=VINYL, cloth_ro=.58))
    w, h = s.flat('screens'); s.put('screens', glass(), .16, NONE, h=np.zeros((h, w))); a, d = rim(None); s.put('rim', a, .52, VINYL, h=-d); x, y, w, h = s.at('plain'); s.rgb[y:y + h, x + w:x + w + 64] = hexc('#b9ac98'); w, h = s.flat('roof'); c = np.median(cut('U1-roof', CUTS['roof'], w, h), (0, 1)); glazed(s, c, [(.17, .10, .83, .84)], glass='#93a5a6'); plainvisor(s, c, '#8f8068', ro=.93); carpet(s); return s
