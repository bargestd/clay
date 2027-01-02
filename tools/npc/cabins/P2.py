"""Ranch's sheet, cut out of its own pictures (recipe.py): a chestnut saddle of a dash over a shelf of oak, one long low screen standing on it, nickel round the vents and the knobs, a wide console under an oak lid"""
import math
import cabinsheet
from recipe import *
from S1 import pale, mended, filled, spots, calm, plainvisor, glazed
from U1 import black, hexed, paled, walled
from U1 import level as straight
from U2 import Drawn, plainly, boxed, part
from U3 import inside, level

SIZES = {**CAR, 'dash': (2048, 548), 'screens': (1280, 240), 'top': (1024, 224), 'console': (256, 520), 'hub': (576, 252), 'back': (352, 424), 'door': (704, 480), 'roof': (256, 256), 'bench': (640, 240), 'benchpad': (640, 96), 'rear': (160, 80), 'floor': (160, 160), 'padside': (336, 80)}
CUTS = dict(
    seat=[(190.5, 90), (341, 246)], pad=[(230, 150), (302, 236)], padfront=[(192, 270), (330, 296)], back=[(188, 420), (346, 612)], head=[(233, 31), (301, 86)], headback=[(231, 363.5), (302, 412)],
    side=[(103.5, 623, 592.5), (110, 629.6, 591.5), (120, 634, 591), (130, 638.5, 593), (140, 643.5, 596.5), (148, 649, 600.5), (154, 654.5, 603), (160, 658.8, 605), (170, 665, 608.5), (180, 671, 612), (190, 676, 614.5), (200, 680.6, 616), (210, 684, 619), (220, 686.3, 621.4), (230, 687, 625), (240, 686.7, 628)],
    padside=[(690, 261.5, 265), (700, 259, 267), (714, 254, 267.5), (730, 249.5, 266.5), (747, 246.3, 264.5), (767, 244.6, 263), (788, 244.2, 262.3), (800, 245.2, 262.5), (806, 246.3, 266), (811, 248, 280), (815, 252, 274)],
    valance=[(636, 254, 275), (645, 248.5, 292), (655, 248, 303), (668, 254, 308), (682, 262, 309), (700, 268, 309), (720, 269.5, 309), (745, 267, 309), (770, 265, 309), (790, 265, 308), (800, 266, 305), (806, 272, 295)],
    bench=[(528.5, 412), (876.5, 541)], benchpad=[(520, 543), (886, 583)],
    dash=[(33, 84), (967, 334)], wheel=(316, 552), tube=12.5, hub=[(170, 506), (462, 634)], badge=(316, 556), console=[(637, 382), (810, 382), (814.5, 744), (632, 744)],
    door=[(276, 278), (728, 284), (757, 604), (304, 604)], roof=[(215, 390), (290, 425)], visor=[(205, 100), (410, 78), (420, 150), (200, 175)], lamp=[(450, 80), (550, 171)],
    floor=[(480, 400), (520, 440)], rear=[(390, 268), (650, 345)])
U, V = lambda x: (x - 33) / 934, lambda y: (y - 84) / 250
HIDE = np.array([.462, .306, .234], np.float32)
OAK, NICKEL, SUEDE = '#ab8058', '#a5a29c', '#a3907a'
tan = lambda a: step(.22, .42, (blur(a, .8)[..., 0] - blur(a, .8)[..., 2]) / (lum(blur(a, .8)) + .02))
hide = lambda a, k=1.0: like(a, tan(a), HIDE * k)
LEATHER = (.56, VINYL)
def skin(a, m, k=1.0, keep=.4, soft=20):
    """its leather with the studio's lamp off it, its seams kept, no edge of it much paler than the rest"""
    o = black(a, m, hexed(HIDE * k), keep, soft); g = np.minimum(1, 1.28 * lum(HIDE[None, None] * k)[0, 0] / np.maximum(blur(lum(o), .8), .01)); return (o * (1 - m * (1 - g))[..., None]).astype(np.float32)


def glass():
    d = Drawn(*SIZES['screens'], ground='#040608'); blue, sand, dim, ink = '#7fb4cc', '#e0b07a', '#7f8a90', '#e9ecee'; w, h = SIZES['screens']
    d.box(1, 1, w - 1, h - 1, NICKEL, 15); d.box(4.5, 4.5, w - 4.5, h - 4.5, '#040608', 12)
    # the driver's: the lane before the car between two dials
    x0, y0, x1, y1 = 48, 34, 516, 206; d.box(x0, y0, x1, y1, '#0a1218'); m = (x0 + x1) / 2
    for k in range(9): t = k / 8; q = [0x10 + int(26 * t), 0x20 + int(44 * t), 0x2b + int(58 * t)]; d.poly([(m - 150 + 9 * k, y0 + 66 + 3 * k), (m + 150 - 9 * k, y0 + 66 + 3 * k), (m + 190 - 9 * k, y1 - 4 * k), (m - 190 + 9 * k, y1 - 4 * k)], '#%02x%02x%02x' % tuple(q)) if k < 6 else None
    d.poly([(m - 16, y0 + 74), (m + 16, y0 + 74), (m + 92, y1), (m - 92, y1)], '#16242e')
    for s in (-1, 1): d.line([(m + s * 16, y0 + 74), (m + s * 92, y1)], '#cfe2ea', 2)
    d.line([(m, y0 + 80), (m, y0 + 92)], '#cfe2ea', 1.4); d.line([(m, y0 + 100), (m, y0 + 118)], '#cfe2ea', 1.8); d.line([(m - 110, y0 + 66), (m + 110, y0 + 66)], blue, 1.4)
    for x, big, small, at, c in ((x0 + 84, '0', 'km/h', 150, ink), (x1 - 84, 'P', '486 km', 330, sand)):
        d.disc(x, 120, 66, '#0b141b', '#2c3e49', 2); d.arc(x, 120, 66, 135, 405, blue, 3); d.arc(x, 120, 66, 135, at, sand, 5); d.text(x, 112, big, 50, c, wt=600); d.text(x, 150, small, 15, dim, wt=500)
        for k in range(9): a = math.radians(135 + 33.75 * k); d.line([(x + 54 * math.cos(a), 120 + 54 * math.sin(a)), (x + 60 * math.cos(a), 120 + 60 * math.sin(a))], '#9fb0b8', 1.4)
    d.text(m, y0 + 24, '14:20', 19, wt=600); d.text(m, y0 + 46, '29\u00b0C', 13, dim, wt=500)
    # the middle's: two sheets of light crossing, what is playing under them
    x0, x1 = 700, 1232; d.box(x0, y0, x1, y1, '#0a1115'); mix_ = lambda a, b, t: '#%02x%02x%02x' % tuple(int(p + (q - p) * t) for p, q in zip(a, b))
    for k in range(26): t = k / 25; d.poly([(x0 + 96 + 190 * t, 121 - 1 * t), (x0 + 262, 121), (x0 + 384 - 64 * t, y0 + 14 + 52 * t), (x0 + 330 - 40 * t, y0 + 30 + 60 * t)], mix_((14, 22, 27), (196, 146, 96), t ** 1.4))
    for k in range(26): t = k / 25; d.poly([(x0 + 440 - 60 * t, 88), (x0 + 336, 88), (x0 + 250 + 40 * t, 150 - 34 * t), (x0 + 300 + 20 * t, 150 - 34 * t)], mix_((12, 20, 25), (150, 122, 92), t ** 1.4))
    d.line([(x0 + 60, 122), (x0 + 250, 122), (x0 + 276, 116), (x0 + 300, 98), (x0 + 384, y0 + 16)], '#f0cfa2', 2.4); d.line([(x0 + 246, 154), (x0 + 296, 106), (x0 + 324, 91), (x0 + 350, 88), (x0 + 470, 88)], '#e6c79e', 2)
    d.text(x0 + 24, y0 + 24, 'Highlife', 22, an='lm'); d.text(x0 + 24, y0 + 48, '90.5 FM', 15, dim, 'lm', 500); d.text(x1 - 24, y0 + 24, '22\u00b0', 22, an='rm', wt=600)
    for k, x in enumerate((x1 - 108, x1 - 72, x1 - 36)): y = y1 - 26; d.poly([(x - 7, y - 9), (x - 7, y + 9), (x + 8, y)], ink) if k == 1 else d.poly([(x + 6 * (k - 1), y - 7), (x + 6 * (k - 1), y + 7), (x - 6 * (k - 1), y)][::-1] if k == 0 else [(x - 5, y - 7), (x - 5, y + 7), (x + 6, y)], dim)
    d.box(x0 + 24, y1 - 28, x0 + 300, y1 - 25, '#2a353b', 1); d.box(x0 + 24, y1 - 28, x0 + 130, y1 - 25, sand, 1); return d.done()


XS = [U(x) for x in (33, 60, 100, 149.5, 330, 500, 593, 640, 760, 880, 920, 967)]
ROWS = [[V(q) for q in r] for r in (
    [84] * 12,
    (136, 136, 135, 131, 129, 127, 127, 127.4, 130.5, 134, 135, 136), (156.5, 156.5, 156.5, 156, 154.5, 153.2, 153.2, 152.6, 154.3, 156.2, 157, 157), (170, 170, 170, 169, 168, 167.3, 167.3, 167.4, 168.8, 170, 170.5, 170.5),
    (209.3, 209.3, 209.3, 209.3, 210.3, 210.6, 210.5, 210, 209.5, 208.5, 208, 208), (231, 231, 231.2, 231.3, 232.5, 232.7, 232.7, 232.7, 231.8, 231, 230.5, 230.5), (272, 272, 273, 273.5, 276, 279.6, 278, 276, 274.5, 271, 269, 267), [334] * 12)]
TO = [V(q) for q in (84, 131, 155, 168.5, 210, 232, 275, 334)]
poly = lambda *q: [(U(x), V(y)) for x, y in q]
OAKS = poly((98, 168.5), (905, 168.5), (918, 178), (941, 201), (942, 210), (58, 210), (59, 200), (80, 182))
RECESS = poly((72, 137), (90, 131), (905, 131), (925, 137), (920, 145), (903, 156), (903, 168.5), (98, 168.5), (98, 158), (78, 145))
VENT = poly((58, 208), (942, 208), (942, 214), (935, 228), (920, 235.5), (75, 235.5), (62, 226))
KEYS, KNOBS = poly((69, 245), (139, 245), (141, 250), (137, 270), (79, 269)), poly((377, 233), (621, 233), (603, 257), (397, 257))
FOOT = poly((20, 272), (980, 272), (980, 340), (20, 340))


def dash(_):
    w, h = SIZES['dash'][0], round(SIZES['dash'][1] / (1 - V(100))); a = cut('P2-dash', CUTS['dash'], w, h)
    a = inside(a, poly((34.5, 215), (36, 180), (41, 160), (46, 146), (53, 134.5), (63, 124), (81, 114), (101, 107.5), (121, 103.5), (874, 102.5), (894, 109.5), (919, 117.5), (936.5, 128), (948.5, 144), (955.5, 165), (961.5, 190), (965, 215), (963.5, 238), (957, 249.5), (949, 261), (942, 277), (928, 299), (903, 324), (898, 331), (610, 334), (400, 334), (98, 331), (81, 311), (61, 284), (49, 261), (41, 245), (36, 232)), 1)
    a = straight(a, XS, ROWS, TO); a = run(a, (U(146), 0, U(598), V(194)), take=(U(604), U(790)), side=.01)
    # the column's opening and the console's: the dark behind them
    a = plainly(a, boxed(a, U(190), V(199), U(314), V(297), .004), '#151516', keep=.2); a = plainly(a, boxed(a, U(385), V(283), U(616), 1.2, .006), '#1c1c1e', keep=0)
    m = lambda *p: area(w, h, *p); foot = m(FOOT); a = black(a, foot, '#262628', keep=.3); m_ = np.clip(1 - m(OAKS, RECESS, VENT, KEYS, KNOBS) - foot - boxed(a, U(186), V(192), U(316), V(300), .004), 0, 1); a = skin(a, m_, 1.0, .35)
    a = level(a, m(OAKS), OAK, .5, 50); r = m(RECESS) * tan(a); a = a * (1 + .35 * r[..., None]); a = a * (.84 + .16 * step(V(103), V(116), spots(a)[1]))[..., None]; return np.clip(a, 0, 1).astype(np.float32)


def door(a):
    h, w = a.shape[:2]
    def P(x, y): t = (y - 278) / 326; x0, x1 = 276 + 28 * t, 728 + 29 * t; q = (x - x0) / (x1 - x0); return q, (y - 278 - 6 * q) / (326 - 6 * q)
    m = lambda *p: area(w, h, [P(*q) for q in p]); oak = m((270, 312), (308, 312), (328, 304.5), (570, 304.5), (541, 338), (270, 338)); metal = m((568, 304), (684, 304), (672, 338), (660, 343), (270, 343), (270, 337.5), (541, 337.5))
    a = black(a, m((260, 270), (740, 270), (740, 301), (715, 303.5), (330, 304), (305, 311), (260, 312)), '#3b3a39', keep=.35); a = level(a, oak, OAK, .5, 40); t = tan(a) * np.clip(1 - oak - metal, 0, 1); a = black(a, (t > .5).astype(np.float32) * t, hexed(HIDE * .97), keep=.5, soft=16)
    low = step(.42, .5, (np.arange(h) + .5) / h)[:, None] * (1 - tan(a)); a = np.clip(a * (1 + .5 * low[..., None]), 0, 1).astype(np.float32)
    # (outside the card's foot the picture shows the door's own frame: the card's black there)
    q = lambda *p: area(w, h, [(x / 1400, y / 954) for x, y in p]); out = np.maximum(q((-20, 600), (12, 600), (24, 700), (36, 800), (62, 865), (110, 915), (175, 938), (290, 948), (290, 980), (-20, 980)), q((1420, 860), (1385, 895), (1335, 940), (1320, 980), (1420, 980)))
    return plainly(a, blur(out, 1.2), '#2e2e2f', keep=0)


def console(_):
    w, h = SIZES['console']; a = cut('P2-dash', CUTS['console'], w, h); Y = lambda y: (y - 382) / 362
    def X(x, y): t = Y(y); x0, x1 = 637 - 5 * t, 810 + 4.5 * t; return (x - x0) / (x1 - x0)
    P = lambda *p: [(X(x, y), Y(y)) for x, y in p]; a = inside(a, P((640, 392), (644, 385), (652, 383), (795, 383), (803, 385), (807, 392), (812, 560), (813, 740), (634, 740), (635.5, 560)), 1); oak = area(w, h, P((657, 380), (788.5, 380), (790, 568), (655, 568)))
    a = level(a, oak, OAK, .95, 26); a = black(a, oak * (1 - step(.10, .24, spots(a)[1])) * tan(a), OAK, .2, 18); t = tan(a) * (1 - oak); return skin(a, t, .97, .3)


walls = lambda a: walled(a)
def seat(a): u, v = spots(a); e = np.minimum(u, 1 - u); a = filled(a, ((v > .84) & (e < .11) | (e < .03)) & (tan(a) < .5), 4); return skin(mended(a, (.24, 0, .76, .062), (.35, .12, .6, .25)), tan(a), 1.0, .5, 26)
def head(a): a = walls(a); return skin(a, tan(a), 1.0, .4, 14)
# (its shell black, without the studio's blue)
shell = lambda a, k=.78: a * tan(a)[..., None] + (lum(a) * k)[..., None] * np.array([1.02, 1, .97], np.float32) * (1 - tan(a))[..., None]
def side(a):
    # (its shoulder plain: the seams that run together there are pulled long over the seat's top)
    a = skin(filled(a, paled(a, .5), 5), tan(a), .97, .45); m = np.maximum(boxed(a, -1, -1, 2, .10, .02), boxed(a, -1, -1, .24, .37, .02)); return shell(plainly(a, m, hexed(HIDE * .97), keep=.12))
def padside(a):
    # drawn (its picture is a narrow strip, and pulled long at the back): plain leather, the black piping along its top, a row of stitches under it
    h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w]; o = np.broadcast_to(HIDE * .97, (h, w, 3)) * (1 + .02 * noise(w, h, 30, 5) + .012 * noise(w, h, 3, 6))[..., None]; p = np.exp(-((y - 5) / 2.2) ** 2)[..., None]; t = (np.exp(-((y - 15) / 1.2) ** 2) * (np.sin(x * 1.1) > -.2))[..., None]; o = o * (1 - p) + hexc('#1d1d1e') * p; return np.clip(o * (1 - .3 * t), 0, 1).astype(np.float32)
def back(a): u, v = spots(a); a = filled(a, paled(a, .5), 5); return shell(skin(a, tan(a), .97, .5), .95)


def bench(a):
    # its right place is the left one's mirror (the gap where it folds goes); the buckles, the head rests' feet, the brackets at its foot are painted out
    h, w = a.shape[:2]; a = a.copy(); a[:, w - w // 2:] = a[:, :w // 2][:, ::-1]; u, v = spots(a); a = filled(a, (v > .7) & (tan(a) < .4) & (np.minimum(u, 1 - u) < .06), 5); a = filled(a, (a[..., 0] > 2.6 * a[..., 1]) & (v > .85) | (v > .95) & (lum(a) < .2), 6, 4)
    for x0, x1 in ((.12, .31), (.69, .88)): a = mended(a, (x0, 0, x1, .045), (.18, .10, .30, .20))
    a = mended(a, (.40, 0, .60, .10), (.44, .25, .56, .5)); return skin(a, tan(a), 1.0, .5, 26)


def pad(a):
    # its cushion drawn (the picture sees it edge on): a perforated panel in two, plain leather round it, a black piping along each edge
    h, w = a.shape[:2]; t = int(h * .74); y, x = np.mgrid[0:t, 0:w]; u, v = (x + .5) / w, (y + .5) / t; b = np.broadcast_to(HIDE, (t, w, 3)) * (1 + .02 * noise(w, t, 30, 5) + .012 * noise(w, t, 3, 6))[..., None]; e = .235 - .015 * np.sin(v * np.pi); d = np.minimum(np.minimum(u - e, 1 - e - u) * 505, (.90 - .04 * (2 * u - 1) ** 2 - v) * 450)      # (mm in from the panel's seam)
    hole = (np.cos(2 * np.pi * x / 5) * np.cos(2 * np.pi * y / 5) > .55) * step(9, 13, d); across = np.where(d > 0, np.abs(v - .46) * 450, 99); seam = np.maximum(np.exp(-(d / 2.0) ** 2), np.exp(-(across / 2.2) ** 2)); thread = np.exp(-((np.abs(d) - 6.5) / 1.1) ** 2) * (np.sin((x + y) * 1.1) > -.2)
    pipe = np.exp(-(((np.minimum(u, 1 - u) - .035) * 505) / 2.6) ** 2); b = b * (1 - .25 * hole * (across > 9) - .62 * seam + .14 * thread * (1 - seam))[..., None]; b = b * (1 - pipe[..., None]) + hexc('#1d1d1e') * pipe[..., None]; o = np.concatenate([b, skin(walls(a[t:]), np.ones((h - t, w)), .97, .3)], 0); return np.clip(o, 0, 1).astype(np.float32)
def benchpad(a):
    # drawn as well: three places, the outer two in a seam of their own, one along its front edge
    h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w]; u, v = (x + .5) / w, (y + .5) / h; o = np.broadcast_to(HIDE, (h, w, 3)) * (1 + .02 * noise(w, h, 30, 5) + .010 * noise(w, h, 3, 6))[..., None]; X, Y = np.minimum(u, 1 - u) * 1300, v * 600; q = np.minimum(np.minimum(X - 75, 395 - X), 400 - Y)
    k = np.maximum.reduce([.62 * np.exp(-((X - 455) / 2.4) ** 2), .5 * np.exp(-((Y - 440) / 5) ** 2) * (X > 20), .55 * np.exp(-(q / 3.4) ** 2)]); return np.clip(o * (1 - k)[..., None], 0, 1).astype(np.float32)


def hub(_):
    """its cushion, two arms with their keys in nickel frames; what is past them, dark"""
    w, h = SIZES['hub']; b = cut('P2-dash', CUTS['hub'], w, h); q = [(0, 507.5), (44, 509.5), (55, 514), (61, 521), (85, 525.5), (111, 528.5), (125, 526), (150, 516), (150, 594), (125, 587.5), (114, 588), (88, 592), (72, 597), (62, 606), (50, 618), (38, 627), (22, 632), (0, 633)]
    P = lambda x, y: ((x - 170) / 292, (y - 506) / 128); m = blur((area(w, h, [P(316 + x, y) for x, y in q] + [P(316 - x, y) for x, y in q[::-1]]) > .5).astype(np.float32), .8); i = nd.distance_transform_edt(m < .5, return_distances=False, return_indices=True); a = (b * m[..., None] + blur(b[i[0], i[1]], 3) * .16 * (1 - m[..., None])).astype(np.float32); a = skin(a, tan(a) * m, .97, .45)
    # (its edge, which the plate's thickness is drawn with: one stuff along it, leather over the arms, black under them)
    e = (m > .5) & (nd.distance_transform_edt(m > .5) < 6); y = np.arange(h)[:, None] / h; x = np.abs(np.arange(w)[None] / w - .5); over = e & (y < .28) & (x > .21); under = e & (y > .55); f = blur(np.where(over, 1, 0).astype(np.float32), .7)[..., None]; g = blur(np.where(under, 1, 0).astype(np.float32), .7)[..., None]; a = a * (1 - f) + HIDE * .9 * f; return (a * (1 - g) + hexc('#1c1c1d') * g).astype(np.float32)


def rim():
    """chestnut all round, sewn along its inner edge, a seam across it at each hand and at its foot"""
    w, h = SIZES['rim']; v, u = np.mgrid[0:h, 0:w]; u, v = (u + .5) / w, (v + .5) / h; a = np.broadcast_to(HIDE * .97, (h, w, 3)) * (1 + .010 * noise(w, h, 5, 4) + .02 * noise(w, h, 40, 9))[..., None]; k = np.maximum.reduce([np.exp(-(((u - q) * w) / 1.7) ** 2) for q in (.24, .775, .997)])
    t = np.exp(-((v - .955) / .018) ** 2) * (np.sin(u * w / 1.6) > -.2); a = a * (1 - .5 * t[..., None]) + hexc('#c08d6c') * .5 * t[..., None]; return np.clip(a * (1 - .6 * k[..., None]), 0, 1).astype(np.float32), .7 * k


def top_(p):
    # the slot along the glass, the loudspeaker in the middle in its frame, the two seams along the roll
    p.slats(p.far(.5, 40, 640, 8, 8), 15, 0); d = p.far(.5, 130, 170, 42, 30); m = 1 - step(-3, 0, d); dots = step(.35, .75, np.sin(p.X / 6 * np.pi) * np.sin(p.Y / 6 * np.pi)); p.h -= m * (.5 + 1.0 * dots); p.dark = np.maximum(p.dark, m * (.30 + .40 * dots)); p.groove(d, 1.6, 1.4)
    p.groove(p.Y - 455 - 14 * ((p.X / p.wide - .5) * 2) ** 2, 1.4, 1.2)


def bay(t):
    t.box([(110, 60), (890, 60), (885, 165), (700, 172), (300, 172), (115, 165)], 262); t.box([(-5, 130), (75, 150), (62, 330), (50, 420), (110, 540), (95, 760), (-5, 760)], 238, paint=False); t.box([(1005, 130), (925, 150), (938, 330), (950, 420), (890, 540), (905, 760), (1005, 760)], 238); t.box([(115, 535), (235, 535), (270, 512), (730, 512), (770, 535), (885, 535), (925, 640), (905, 692), (95, 692), (70, 640)], 240)
    # the engine's cover, the raised part of it, its filler
    t.box([(352, 212), (425, 205), (580, 205), (648, 214), (660, 300), (666, 345), (640, 392), (560, 436), (440, 436), (345, 390), (331, 335), (340, 270)], 232, soft=5); t.box([(428, 206), (574, 206), (552, 350), (536, 398), (466, 398), (448, 350)], 242, soft=4); t.disc(634, 342, 20, 246, 4)
    # the brake's pot, the fuses, the power box with its cables
    t.disc(238, 236, 27, 232, 6); t.box([(120, 220), (196, 220), (196, 292), (106, 292)], 214, soft=3); t.box([(712, 222), (812, 220), (822, 330), (728, 342)], 226, soft=3); t.box([(810, 232), (855, 236), (858, 295), (822, 300)], 218, soft=3); t.box([(862, 288), (905, 290), (910, 332), (868, 330)], 206, soft=2)
    t.tube([(748, 212), (790, 189), (832, 196), (878, 235), (914, 305), (906, 392)], 7, 226, 230, 226, 214, 205); t.tube([(843, 300), (838, 342), (790, 370), (722, 392)], 8, 212, 212, 208, 200)
    # the air boxes, their hoses, the hose across the front
    t.box([(122, 328), (240, 324), (236, 420), (228, 474), (84, 462)], 218, soft=4); t.box([(786, 382), (884, 388), (914, 460), (795, 456)], 218, soft=4); t.tube([(245, 418), (290, 424), (332, 446), (356, 486)], 25, 208, 208, 200, 190); t.tube([(772, 432), (715, 428), (655, 418)], 25, 206, 206, 204); t.tube([(572, 438), (608, 470), (690, 476), (728, 506)], 14, 198, 202, 200, 190)
    t.disc(160, 505, 27, 218, 8); t.disc(838, 500, 27, 218, 8)


def paint():
    a = pic('P2-bonnet'); H, W = a.shape[:2]; f = lambda *q: [(x / 1000, y / 1000 * W / H) for x, y in q]; m = area(W, H, f((-5, 300), (100, 300), (75, 420), (112, 500), (150, 540), (95, 640), (-5, 640)), f((1005, 300), (905, 300), (935, 430), (890, 505), (860, 535), (905, 640), (1005, 640))); cabinsheet._pics['P2-bonnet'] = (.86 * np.clip(a, 0, 1) ** 1.25 * (1 - .72 * blur(m, 6))[..., None]).astype(np.float32)      # (its room is brighter than a bay is)
    metal = lambda a: step(.30, .42, blur(lum(a), .7)) * (1 - step(.12, .20, np.ptp(blur(a, 1), -1))); w, h = SIZES['dash']; hidef = (tan, *LEATHER)
    # (the rules see the dash from its lip down)
    H = round(h / (1 - V(100))); oak = area(w, H, OAKS)[-h:]; doak = lambda a: step(.42, .5, lum(blur(a, 1))) * tan(a) * (np.arange(a.shape[0])[:, None] < a.shape[0] * .19)
    with pale(thr=.80, sat=.05):
        s = car('P2', CUTS, form=top_, blocks=bay, plastic=(.6, FINE), cloth=LEATHER, face=V(100), tone=(-1, -.5), sil=.9, cap=.012, bay_ro=.55,
                rules={'dash': [hidef, (oak, .44, NONE), (metal, .36, NONE)], 'door': [hidef, (doak, .44, NONE), (metal, .36, NONE)], 'console': [hidef, (lambda a: area(a.shape[1], a.shape[0], [(.115, -.1), (.875, -.1), (.875, .513), (.115, .513)]), .44, NONE), (metal, .36, NONE)], 'hub': [hidef, (metal, .34, NONE)]},
                fix=dict(dash=dash, seat=seat, back=back, side=side, padside=padside, valance=lambda a: shell(filled(a, paled(a, .5), 5)), head=head, bench=bench, benchpad=benchpad, pad=pad, hub=hub, door=door, console=console),
                swatch=cells('#2f3032', hexed(HIDE * .97), SUEDE, SUEDE, '#1f2021', '#1e1e20', cloth_kind=VINYL, cloth_ro=.56))
    w, h = s.flat('screens'); s.put('screens', glass(), .16, NONE, h=np.zeros((h, w))); a, d = rim(); s.put('rim', a, .52, VINYL, h=-d); x, y, w, h = s.at('plain'); s.rgb[y:y + h, x + w:x + w + 64] = hexc(SUEDE)
    c = np.array(hexc(SUEDE)); glazed(s, c, [(.18, .16, .82, .50), (.18, .53, .82, .86)], glass='#93a5a6'); plainvisor(s, c, '#8f7d64', ro=.93); return s
