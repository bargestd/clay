"""Family's sheet, cut out of its own pictures (recipe.py): a black top and a teal band over warm stone, one long display, piping in the band's teal"""
import cabinsheet
from recipe import *
from U2 import Drawn, behind, bent, boxed, dull, edged, flatly, plainly, part

SIZES = {**CAR, 'dash': (2048, 568), 'screens': (1024, 208), 'roof': (288, 560), 'floor': (128, 128), 'console': (256, 640), 'rear': (384, 176), 'back': (352, 400), 'top': (1024, 224), 'valance': (352, 128), 'door': (704, 520), 'bench': (608, 280), 'benchpad': (608, 160), 'padside': (320, 80), 'visor': (256, 104), 'lamp': (224, 72)}
CUTS = dict(
    seat=[(279.5, 83), (428.5, 229)], pad=[(284, 160), (424, 224)], padfront=[(284, 263), (411, 279)], back=[(277, 425), (423, 592)], head=[(323, 30), (386, 79.5)], headback=[(315, 364), (385, 418)],
    side=[(88, 783, 803), (94, 776, 806), (101, 769.5, 807.5), (111, 764.5, 808), (122, 761, 807), (130, 765, 803), (134, 768, 800.5), (142, 763, 797.5), (152, 755.5, 793), (164, 746.5, 788.5), (177, 739, 784), (190, 733.5, 784.5), (203, 729, 783), (216, 726, 780.5), (228, 726, 777), (238, 729, 773.5)],
    padside=[(713, 251.5, 257), (700, 247.3, 257.3), (680, 240.8, 256.3), (660, 236.6, 255.5), (640, 234.4, 254.8), (620, 235.4, 254), (606, 238.4, 252.5), (601, 240, 256), (597.5, 243, 257)],
    valance=[(765, 246, 266), (758, 243, 276), (748, 243, 284), (735, 246, 291), (720, 252, 294), (700, 258.5, 296), (680, 258.5, 297), (660, 257.5, 296.5), (640, 257, 295), (625, 256, 291), (612, 255.5, 285), (605, 255.5, 274)],
    bench=[(553, 414), (652, 544)], benchpad=[(532, 577), (662, 593)],
    dash=[(44, 74), (956, 370)], wheel=(237, 561), tube=13, hub=[(112, 518), (362, 690)], badge=(237, 566), console=[(450, 667), (450, 462.5), (954, 479), (954, 653)],
    door=[(302, 284), (760, 284), (776, 629), (318, 629)], roof=[(395, 490), (610, 560)], visor=[(318, 72), (440, 66), (442, 103), (322, 111)], lamp=[(456, 302), (544, 302), (543, 325), (457, 325)],
    floor=[(300, 432), (460, 460)], rear=[(290, 427), (720, 427), (747, 508), (252, 508)])
STONE, TEAL = '#a99f8e', '#456068'
WARM = np.array([.95, .915, .865], np.float32)      # (its stone a little deeper than the studio's lamps had it: the game's own sky is blue)


def inside(a, pts, soft=2):
    """a cut-out with only what lies in `pts` (in parts of it) its own: past its edge, the nearest of it"""
    h, w = a.shape[:2]; m = area(w, h, pts) > .5; i = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); b = a[i[0], i[1]]; q = np.where(m, 0, 1).astype(np.float32); f = nd.gaussian_filter(b, (soft * 2, soft * 2, 0)); return (b * (1 - q[..., None]) + f * q[..., None]).astype(np.float32)


def level(a, m, c, k=.75, s=40):
    """the studio's light out of one stuff (`m`: where it is): its broad shades brought to `c`, its seams and its grain left"""
    m = np.clip(m, 0, 1).astype(np.float32); l = lum(a); b = blur(l * m, s) / np.maximum(blur(m, s), 1e-3); t = lum(hexc(c)[None, None])[0, 0]; g = (t / np.maximum(b, .02)) ** k; return np.clip(a * (1 + (np.clip(g, .4, 2.6) - 1) * m)[..., None], 0, 1).astype(np.float32)


def panel(w, h, name, x0, x1, y0, y1, turns=2):
    """a stretch of quilted cloth laid end to end with its own mirror (its channels run on; nothing along them to be seen twice)"""
    q = [cut(name, [(x0, y0), (x1, y1)], w, -(-h // turns))]; a = np.concatenate([q[0] if k % 2 else q[0][::-1] for k in range(turns)], 0)[:h]; b = np.median(a, 1, keepdims=True); return np.clip(a * (np.median(a, (0, 1)) / np.maximum(blur(b, 6), .02)) ** .85, 0, 1).astype(np.float32)


U = lambda x: (x - 44) / 912
V = lambda y: (y - 74) / 296
teal = lambda a: step(.02, .09, (a[..., 2] - a[..., 0]) / (lum(a) + .02)) * step(.05, .1, lum(a))
stone = lambda a: step(.03, .08, (a[..., 0] - a[..., 2]) / (lum(a) + .02))


def warm(a):
    m = step(.02, .06, (a[..., 0] - a[..., 2]) / (lum(a) + .02)) * step(.2, .34, lum(a)); return stoned(a, blur(m.astype(np.float32), 1.2))


def stoned(a, m):
    c = hexc(STONE); return (a * (1 - m[..., None]) + np.minimum(lum(a), .8)[..., None] * .925 * c / lum(c[None, None])[0, 0] * m[..., None]).astype(np.float32)


def piped(a, pts, wide=.012, c='#24464c'):
    """a line of piping laid on a cloth (`pts`: along it, in parts of it): its colour, the shade beside it"""
    h, w = a.shape[:2]; K = 3; im = Image.new('L', (w * K, h * K)); d = ImageDraw.Draw(im); q = [(x * w * K, y * h * K) for x, y in pts]; n = wide * w * K; d.line(q, fill=255, width=round(n), joint='curve')
    for x, y in q: d.ellipse([x - n / 2, y - n / 2, x + n / 2, y + n / 2], fill=255)
    m = np.asarray(im.resize((w, h), Image.BOX), np.float32) / 255; g = blur(m, 2.2); a = a * (1 - .38 * np.clip(g * 1.6 - m, 0, 1))[..., None]; k = hexc(c); return np.clip(a * (1 - m[..., None]) + k * m[..., None], 0, 1).astype(np.float32)


def dash(a):
    h, w = a.shape[:2]; v, u = np.mgrid[0:h, 0:w]; u, v = (u + .5) / w, (v + .5) / h
    a = inside(a, [(U(x), V(y)) for x, y in ((58, 60), (942, 60), (942, 158), (948, 168), (958, 180), (960, 232), (956, 270), (949, 305), (934, 362), (860, 366), (640, 371), (610, 373), (400, 373), (372, 370), (160, 363), (72, 362), (52, 305), (45, 262), (42, 232), (42, 180), (50, 168), (58, 158))])
    # the two demisters in its top's ends; the display (it stands by itself), its shelf black behind it
    a = behind(a, (U(838), V(100), U(908), V(130)), (U(815), U(835)), (U(906), U(912))); a = behind(a, (U(90), V(100), U(113), V(131)), (U(82), U(89)), (U(82), U(89)))
    a = plainly(a, boxed(a, U(394), V(321), U(618), 2, .006), '#141415', keep=0); a = plainly(a, boxed(a, U(606), V(60), U(612.5), V(158), .002), '#35373b', keep=0)
    a = plainly(a, boxed(a, U(108), V(60), U(610.5), V(200.5), .003), '#0b0c0d', keep=0); a = plainly(a, 1 - step(V(120.5), V(124.5), v), '#3b3d41', keep=0)
    # one teal, one stone, whatever the lamp did
    p = (v > V(121)) * (v < V(158)) * (u > U(606)) * (1 - teal(a)); a = level(a, blur(p.astype(np.float32), 1.5), '#35373b', .9); t = teal(a) * (v > V(152)) * (v < V(264)); a = level(a, blur(t.astype(np.float32), 1.5), TEAL, .55); s = stone(a) * (v > V(225)) * step(.17, .24, lum(blur(a, 2))); return warm(level(a, blur(s.astype(np.float32), 1.5), '#9a9286', .6))


def door(a):
    P = lambda x, y: ((x - 302 - 16 * (y - 284) / 345) / 458, (y - 284) / 345)
    a = inside(a, [P(*q) for q in ((302, 280), (761, 280), (764, 364), (777, 366), (771, 430), (754, 556), (731, 600), (694, 621), (424, 624), (393, 612), (366, 587), (352, 540), (328, 440), (321, 374), (305, 372))])
    v = ((np.arange(a.shape[0]) + .5) / a.shape[0])[:, None]; s = blur((stone(a) * (v > .25)).astype(np.float32), 1.5); a = level(a, s, '#a49c90', .6, 60); return warm(level(a, blur((teal(a) * (v < .25)).astype(np.float32), 1.5), TEAL, .35, 60))


def hub(a):
    # (its cushion is as pale as the wall: what is the wheel's is said by its outline; between its spokes, dark)
    h, w = a.shape[:2]; P = lambda q: [((x - 112) / 250, (y - 518) / 172) for x, y in q]; b = cut('U3-dash', CUTS['hub'], w, h); one = lambda q: area(w, h, P(q)) * 1.0
    pad_ = one([(196, 524), (215, 520.5), (258, 520.5), (277, 524), (287, 531), (289, 545), (289.5, 600), (287, 616), (281, 627), (270, 634), (258, 638.5), (216, 638.5), (204, 634), (193, 627), (186, 616), (182, 600), (181, 545), (184, 531)])
    arms = one([(119, 533), (128, 531.5), (168, 531.5), (176, 536), (182, 536), (182, 578), (128, 576.5), (118, 572)]) + one([(355, 533), (346, 531.5), (306, 531.5), (298, 536), (288, 536), (288, 578), (346, 576.5), (355, 572)]); fork = one([(182, 600), (290, 600), (288, 662), (281, 675), (262, 682), (212, 682), (192, 675), (184, 662)]) - one([(211, 636), (260, 636), (259, 655), (253, 663), (218, 663), (211, 655)])
    b = stoned(level(b, pad_, STONE, .6, 40), np.clip(pad_, 0, 1)); m = blur(np.clip(pad_ + arms + np.clip(fork, 0, 1), 0, 1).astype(np.float32), .8); i = nd.distance_transform_edt(m < .5, return_distances=False, return_indices=True); return warm((b * m[..., None] + blur(b[i[0], i[1]], 3) * np.array([.12, .12, .125]) * (1 - m[..., None])).astype(np.float32))


def console(a):
    h, w = a.shape[:2]; b = cut('U3-dash', CUTS['console'], w, h); P = lambda x, y: ((667 - 14 * (x - 450) / 504 - y) / (204.5 - 30.5 * (x - 450) / 504), (x - 450) / 504)
    return warm(inside(b, [P(*q) for q in ((449, 666.5), (500, 665.5), (560, 662.5), (620, 658.5), (670, 652), (705, 649), (745, 653), (841, 653.5), (848, 653), (915, 652), (936, 647), (948, 635), (952, 600), (953, 565), (952, 530), (948, 500), (936, 484), (915, 480.5), (848, 479.5), (841, 480), (745, 480.5), (705, 482.5), (670, 477), (620, 471), (560, 466.5), (500, 464.5), (449, 463.5))], 1))


def seat(a):
    # (the head rest's shadow on its shoulders; the frame's covers at its foot)
    a = edged(level(a, np.ones(a.shape[:2]), STONE, .3, 60), .075); a = inside(a, [((x - 279.5) / 149, (y - 83) / 146) for x, y in ((317, 82), (306, 89), (294, 99), (291, 112), (292.5, 125), (291, 150), (290.5, 190), (292.5, 208), (297, 218), (297, 230), (412, 230), (412, 218), (416.5, 208), (418.5, 190), (418, 150), (416.5, 125), (418, 112), (415, 99), (403, 89), (392, 82))], 1)
    y = np.linspace(.245, 1, 40); x = np.interp(y, [.13, .22, .33, .45, .6, .8, 1], [.85, .885, .94, .965, .99, .99, .97]) * .447; a = warm(a)
    for z in (-1, 1): a = piped(a, list(zip(.5 + z * x, y)), .009)
    return a


def pad(a):
    # its cushion: the back's own channels carried on (its picture has it edge on), a seam before its front
    h, w = a.shape[:2]; t = int(h * .74); b = a[t:]; p = panel(w, t, 'U3-seats', 284.5, 423.5, 170, 219); m = w // 2; b = np.concatenate([b[:, :m], b[:, :w - m][:, ::-1]], 1)
    p[-3:] *= .72; a = np.concatenate([p, b], 0); return warm(level(a, np.ones((h, w)), STONE, .5, 30))


def back(a, tone):
    # its shell and its stone top, the piping round that laid inside its edge
    a = inside(tone(a), [(x / 352, y / 400) for x, y in ((100, 22), (76, 27), (56, 42), (42, 62), (33, 88), (29, 108), (12, 118), (12, 400), (340, 400), (340, 118), (323, 108), (319, 88), (310, 62), (296, 42), (276, 27), (252, 22))], 1); a = level(a, blur((stone(a) * step(.40, .5, lum(a))).astype(np.float32), 1), STONE, .8, 26); l = [(.055, .285), (.075, .225), (.10, .165), (.145, .105), (.21, .066), (.30, .050), (.5, .046)]
    q = np.array(l + [(1 - x, y) for x, y in l[::-1]]); k = np.linspace(0, len(q) - 1, 90); q = np.stack([nd.gaussian_filter1d(np.interp(k, np.arange(len(q)), q[:, c]), 4, mode='nearest') for c in (0, 1)], 1)
    return piped(warm(a), q, .009)


def side(a, tone):
    # (plain leather on its shoulder; its picture had the front's own quilt there, seen edge on)
    a = tone(a); a = level(a, blur((stone(a) * step(.36, .46, lum(a))).astype(np.float32), 1), STONE, .8, 26); a = run(a, (0, 0, .56, .262), (.60, .86), .06); a = run(a, (0, .285, .3, .44), (.32, .6), .3); a = edged(a, .075); return warm(run(run(a, (.90, .40, 1, .60), (.84, .90), .01), (.94, .60, 1, 1), (.86, .93), .01))


def bench(a):
    # two chairs, and the third row's middle place between them
    h, w = a.shape[:2]; j = round(w * .405); k = w - 2 * j; l = cut('U3-seats', [(552, 414), (655, 545)], j, h); r = cut('U3-seats', [(744, 414), (847, 545)], j, h); c = cut('U3-seats', [(680.5, 436), (712.5, 484)], k, h)
    fit = lambda q: clean(run(run(run(run(q, (0, 0, .09, .12), (.10, .18), .01), (.91, 0, 1, .12), (.82, .90), .01), (0, .70, .085, 1), (.09, .15), .01), (.915, .70, 1, 1), (.85, .91), .01)); e = [(.115, 0), (.10, .16), (.105, .28), (.165, .355), (.185, .42), (.14, .455), (.09, .53), (.075, .66), (.10, .72), (.10, 1)]; l, r = [dull(inside(edged(fit(q), .085), e + [(1 - x, y) for x, y in e[::-1]], 1.5), 1.08, 12) for q in (l, l)]; k_ = j // 2; l[:, j - k_:] = l[:, :k_][:, ::-1]; r = l; c = like(c, np.ones(c.shape[:2]), np.median(l, (0, 1))); a = np.concatenate([l, c, r], 1)
    v, u = np.mgrid[0:h, 0:w]; u, v = (u + .5) / w, (v + .5) / h
    for q in (.012, .398, .602, .988): a = plainly(a, boxed(a, q - .0022, .22, q + .0022, 2, .0012), '#24464c', keep=0)
    for q in (.405, .595): a = plainly(a, boxed(a, q - .002, -1, q + .002, 2, .0015), '#57524a', keep=0)
    return warm(level(a, np.ones((h, w)), STONE, .3, 60))


def benchpad(a):
    h, w = a.shape[:2]; t = round(h * .62); j = round(w * .405); k = w - 2 * j; p = panel(j, t, 'U3-seats', 546, 659, 489, 507, 4); c = cut('U3-seats', [(682, 440), (710, 484)], k, t); c = like(c, np.ones(c.shape[:2]), np.median(p, (0, 1)))
    f = cut('U3-seats', [(536, 577), (658, 592)], j, h - t); g = like(cut('U3-seats', [(560, 577), (620, 592)], k, h - t), np.ones((h - t, k)), np.median(f, (0, 1))); a = np.concatenate([np.concatenate([p, c, p[:, ::-1]], 1), np.concatenate([f, g, f[:, ::-1]], 1)], 0)
    for q in (.405, .595): a = plainly(a, boxed(a, q - .002, -1, q + .002, 2, .0015), '#57524a', keep=0)
    for q in (.010, .395, .605, .990): a = plainly(a, boxed(a, q - .0022, -1, q + .0022, .62, .0012), '#24464c', keep=0)
    a[t - 1:t + 1] *= .72; return warm(level(a, np.ones((h, w)), STONE, .5, 30))


# ---- its one long display
GLASS = (16, 15, 1008, 193)


def glass():
    W, H = SIZES['screens']; d = Drawn(W, H, '#050607'); pale, grey, sea = '#dfe5e6', '#87949a', '#4fa3a8'
    d.line([(92, 14), (92, H - 14)], '#aab0b3', 1.6)
    # its left: how fast, how far, what gear
    m = 108; d.gauge(210, m, 82, .0, ['0', '40', '80', '120', '160', '200', '240'], 'km/h', '0', ring='#3e7d84', core='#0a1416'); d.gauge(476, m, 82, .13, [str(k) for k in range(0, 9)], 'x1000 rpm', '0.8', ring='#3e7d84', red=.14, core='#0a1416')
    d.text(343, 28, '14:20', 17); d.text(343, 66, 'P', 40, sea); d.text(343, 98, 'R  N  D', 12, grey); d.box(310, 122, 376, 128, '#22303a', 3); d.box(310, 122, 354, 128, sea, 3); d.text(343, 142, '520 km', 13, grey)
    # its right: the way, what is playing, the air
    x0, x1 = 588, 1006; d.box(x0, 18, x1 - 4, H - 18, '#0f171a', 6); d.way((x0 + 8, 22, x0 + 238, H - 22), '#1b272b', '#41555c', '#5cc2c4'); d.box(x0 + 18, 32, x0 + 104, 56, '#0b1113', 6); d.text(x0 + 61, 44, 'Tema  9 km', 13)
    a, b = x0 + 246, x1 - 8; d.box(a, 22, b, 124, '#18242a', 5); d.box(a + 10, 32, a + 56, 78, '#2f7c83', 4); d.disc(a + 33, 55, 14, '#18242a'); d.disc(a + 33, 55, 4, '#2f7c83'); d.text(a + 66, 46, 'Family drive', 13.5, an='lm'); d.text(a + 66, 65, 'Osibisa', 12, grey, 'lm'); d.box(a + 10, 90, b - 10, 93, '#33444b', 1); d.box(a + 10, 90, a + 74, 93, sea, 1)
    c = (a + b) / 2; d.poly([(c - 6, 101), (c - 6, 117), (c + 8, 109)], pale); d.poly([(c - 28, 102), (c - 28, 116), (c - 40, 109)], grey); d.poly([(c + 30, 102), (c + 30, 116), (c + 42, 109)], grey)
    d.box(a, 130, c - 3, H - 22, '#18242a', 5); d.box(c + 3, 130, b, H - 22, '#18242a', 5); d.text((a + c) / 2, 150, '22\u00b0', 20); d.text((a + c) / 2, 170, 'Front', 11, grey); d.text((b + c) / 2, 150, '23\u00b0', 20); d.text((b + c) / 2, 170, 'Rear', 11, grey); return d.done()


def top_(p):
    p.slats(p.far(.5, 40, 620, 9, 9), 15, 0); d = p.far(.5, 150, 230, 34, 18); m = 1 - step(-4, 0, d); q = np.hypot((p.X / 8) % 1 - .5, (p.Y / 8) % 1 - .5) * 8; p.h -= 1.0 * m * (1 - step(1.5, 2.4, q)); p.groove(d, 1.6, 1.4)


LONG, WIDE = 2.75, 1.42           # the ceiling, laid flat (m)


def ceiling(s):
    """its own things on the ceiling's cloth, each at its size: the blind of the glass roof, the long lamps' console with the folded screen, four vents, the lamp at the back"""
    w, h = s.flat('roof'); c = np.median(cut('U3-roof', CUTS['roof'], 60, 30), (0, 1)) * WARM * .95; a = knit(c, w, h, .011); hh = np.zeros((h, w), np.float32); ro = np.full((h, w), .95, np.float32); P = w / WIDE, h / LONG
    for (x0, y0, x1, y1), (X, Y, L, B), soft in (((374, 138, 628, 272), (0, .60, .84, .44), .06), ((448, 292, 552, 490), (0, 1.42, .34, .66), .05), ((347, 324, 387, 364), (-.44, 1.42, .13, .13), .1), ((613, 324, 653, 364), (.44, 1.42, .13, .13), .1), ((353, 563, 393, 603), (-.42, 2.28, .13, .13), .1), ((607, 563, 647, 603), (.42, 2.28, .13, .13), .1), ((462, 572, 538, 610), (0, 2.28, .25, .125), .08)):
        i, j = round((X + WIDE / 2 - L / 2) * P[0]), round((Y - B / 2) * P[1]); n, m = round(L * P[0]), round(B * P[1]); q = cut('U3-roof', [(x0, y0), (x1, y1)], n, m); e = np.concatenate([q[0], q[-1], q[:, 0], q[:, -1]]); q = np.clip(q * (c / np.median(e, 0)), 0, 1)
        v, u = np.mgrid[0:m, 0:n]; k = np.minimum.reduce([(u + .5) / n, 1 - (u + .5) / n, (v + .5) / m, 1 - (v + .5) / m]); k = step(0, soft, k)[..., None]; a[j:j + m, i:i + n] = a[j:j + m, i:i + n] * (1 - k) + q * k; l = np.log(lum(np.clip(q, .03, 1))); hh[j:j + m, i:i + n] = np.clip(blur(l, .7) - blur(l, 6), -.8, .3) * 1.6 * k[..., 0]; dark = step(.30, .2, lum(q)) if False else 1 - step(.18, .3, lum(q)); ro[j:j + m, i:i + n] = .95 - .55 * dark * k[..., 0]
    s.put('roof', a.astype(np.float32), ro, NAP, h=hh); w, h = s.flat('visor'); a = cut('U3-roof', CUTS['visor'], w, h); s.put('visor', like(a, np.ones((h, w)), c), .93, NAP, mm=.4)


def bay(t):
    t.box([(85, 88), (915, 88), (915, 150), (700, 125), (500, 116), (300, 125), (85, 160)], 268); t.box([(90, 152), (230, 152), (262, 215), (190, 235), (95, 235)], 238, paint=True); t.box([(768, 152), (915, 152), (915, 235), (812, 228), (760, 192)], 238, paint=True); t.disc(177, 168, 24, 246, 6); t.disc(827, 168, 24, 246, 6)
    t.box([(55, 175), (92, 175), (88, 420), (72, 545), (35, 545)], 252); t.box([(915, 175), (948, 175), (968, 545), (930, 545), (920, 420)], 252)
    t.box([(310, 212), (540, 208), (585, 240), (592, 420), (540, 468), (340, 468), (275, 420), (285, 240)], 250, soft=5); t.box([(88, 245), (110, 238), (175, 262), (178, 350), (150, 372), (90, 355)], 222, soft=3); t.disc(123, 270, 22, 238, 5)
    t.box([(635, 275), (660, 235), (750, 228), (757, 330), (750, 345), (635, 338)], 224, soft=3); t.tube([(584, 245), (625, 238), (668, 262)], 24, 222, 225, 220); t.box([(800, 238), (905, 238), (918, 320), (905, 335), (803, 330)], 220); t.box([(655, 372), (838, 372), (845, 490), (645, 482)], 212); t.box([(628, 482), (755, 482), (758, 532), (622, 532)], 190)
    t.box([(635, 148), (690, 148), (692, 195), (650, 200)], 225, soft=3); t.disc(672, 172, 20, 238, 5); t.disc(147, 425, 20, 208, 5); t.tube([(150, 440), (168, 505)], 21, 195, 185); t.disc(328, 490, 38, 172, 6); t.box([(195, 350), (265, 335), (285, 440), (225, 460)], 180, soft=4)
    t.box([(150, 538), (790, 538), (795, 577), (150, 577)], 242); t.box([(275, 645), (735, 645), (735, 692), (285, 692)], 225); t.disc(247, 615, 25, 230, 6); t.box([(40, 555), (145, 598), (185, 692), (40, 692)], 236, paint=True); t.box([(800, 598), (955, 555), (955, 692), (792, 692)], 236, paint=True)


def bared():
    """its own wings are blue: brought up to a bare grey, which the vehicle's paint takes the place of (cabinsheet.py `engine`)"""
    a = pic('U3-bonnet').copy(); l = lum(blur(a, 1)); b = blur(a, 1.5); m = step(.22, .5, (b[..., 2] - b[..., 0]) / (l + .02)) * step(.03, .07, l); m = nd.gaussian_filter(m, 1.5)[..., None]; g = np.clip(.18 + 1.9 * lum(a), 0, .78)[..., None]; cabinsheet._pics['U3-bonnet'] = (a * (1 - m) + g * m).astype(np.float32)


PLASTIC, SEAT = (.6, FINE), (.58, VINYL)


def paint():
    bared(); c = hexc(STONE); D = lambda x, y: ((x - 302 - 16 * (y - 284) / 345) / 458, (y - 284) / 345); shiny = area(*SIZES['door'], [D(*q) for q in ((302, 360), (640, 358), (640, 340), (700, 322), (702, 355), (764, 360), (764, 371), (302, 376))]); chrome = lambda a: step(.55, .68, lum(a)) * (1 - step(.05, .09, np.ptp(blur(a, 1), -1) / (lum(a) + .02))); dark = lambda a: 1 - step(.30, .38, lum(a)); tone = lambda a, k=1.0: like(a, stone(a) * step(.36, .46, lum(a)), c * k)
    s = car('U3', CUTS, plastic=PLASTIC, cloth=SEAT, form=top_, face=.145, tone=(.0, .001), sil=.97, blocks=bay, bay=((80, 100), (920, 100), (955, 690), (45, 690)), cap=0, floor=(.97, TUFT),
        rules={'dash': [(lambda a: chrome(a) * boxed(a, 0, .1, .66, .66, .01), .28, NONE), (lambda a: teal(a) * (np.linspace(0, 1, a.shape[0])[:, None] < .62), .55, VINYL)], 'door': [(lambda a: chrome(a) * shiny, .28, NONE)], 'console': [(lambda a: chrome(a) * boxed(a, .12, .03, .88, .97, .02), .28, NONE)], 'back': [(dark, .62, FINE)], 'side': [(dark, .62, FINE)]},
        fix=dict(dash=dash, door=door, seat=seat, pad=pad, bench=bench, benchpad=benchpad, side=lambda a: side(a, tone), back=lambda a: back(a, tone), hub=hub, console=console, padside=lambda a: warm(edged(tone(a), 0, 0, .045)), head=lambda a: warm(level(a, np.ones(a.shape[:2]), STONE, .5, 40))),
        swatch=cells('#857a69', '#a1907a', '#80766a', '#3b565d', '#3b3732', '#2a2a2b', cloth_kind=VINYL, cloth_ro=.58))
    w, h = s.flat('screens'); s.put('screens', glass(), .14, NONE, h=np.zeros((h, w))); ceiling(s); return s
