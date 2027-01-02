"""Site's sheet, cut out of its own pictures (recipe.py): a black tool box of a dash between two rubber ends, a screen in a rubber frame, grey cloth and black, sewn in orange"""
import cabinsheet
from recipe import *
from U2 import Drawn, behind, bent, boxed, dull, edged, flatly, grey, part, plainly
from U3 import inside, level, panel

SIZES = {**CAR, 'dash': (2048, 648), 'screens': (904, 220), 'frame': (288, 216), 'bench': (600, 264), 'benchpad': (600, 128), 'roof': (160, 160), 'floor': (160, 160), 'rear': (160, 80), 'back': (336, 400), 'top': (1024, 224), 'valance': (352, 128), 'door': (704, 480), 'console': (224, 640), 'visor': (256, 112), 'lamp': (224, 80), 'padside': (336, 88)}
CUTS = dict(
    seat=[(174, 83), (326, 238)], pad=[(174, 150), (326, 215)], padfront=[(188, 268), (312, 289)], back=[(167, 431), (333, 628)], head=[(218, 20), (282, 77)], headback=[(214, 355), (287, 422)],
    side=[(93, 822, 850), (100, 820, 853), (110, 819, 853.5), (122, 815, 853.5), (134, 810.5, 852), (146, 803.5, 848), (158, 794.5, 844), (170, 787.5, 839.5), (184, 781, 835), (198, 776, 831), (212, 772.5, 827), (226, 771, 824.5), (240, 772.5, 822)],
    padside=[(764, 259.5, 263), (750, 257, 264.5), (735, 254, 265.5), (720, 250, 266), (700, 246.5, 266), (680, 243.5, 266), (660, 242, 265.5), (645, 241.5, 264.5), (638, 243, 266), (634, 246, 264)],
    valance=[(776, 260, 292), (768, 264.5, 299), (757, 268, 301), (740, 270, 301), (728, 273, 302), (715, 271.5, 302), (700, 270.5, 302), (680, 269.5, 301.5), (660, 268.5, 301), (648, 268.5, 299), (639, 269.5, 295)],
    bench=[(568, 421), (932, 572)], benchpad=[(553, 600), (695, 634)],
    dash=[(30, 76), (970, 378)], wheel=(300, 556), tube=13, hub=[(172, 505), (428, 662)], badge=(300, 556), console=[(646.5, 398), (773.5, 398), (788, 746), (636.5, 746)],
    door=[(303, 273), (697, 293), (733, 614), (332, 612)], roof=[(300, 360), (700, 420)], visor=[(243, 119), (396, 112), (395, 178), (245, 184)], lamp=[(442, 64), (558, 64), (551, 108), (450, 108)],
    floor=[(300, 432), (460, 460)], rear=[(200, 560), (300, 592)])
LIGHT, DARK, HARD, RUBBER = '#4c4c4e', '#2f2f32', '#3b3d40', '#7c7f80'
STITCH = '#a35e3d'

U = lambda x: (x - 30) / 940
V = lambda y: (y - 76) / 302
orange = lambda a: step(.45, .8, (a[..., 0] - a[..., 2]) / (lum(a) + .02)) * step(.16, .24, lum(a))


def sewn(a, pts, c=STITCH, wide=.0038, long=5, gap=2.5):
    """a row of stitches along a line on a cloth (`pts`: in parts of it; `long`, `gap`: px of it), in the seam's shade"""
    h, w = a.shape[:2]; K = 3; im = Image.new('L', (w * K, h * K)); d = ImageDraw.Draw(im); q = np.array(pts, np.float32) * (w, h); l = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))]); at = lambda t: tuple(np.interp(t, l, q[:, k]) * K for k in (0, 1)); t = 0
    while t < l[-1]: d.line([at(t), at(min(t + long, l[-1]))], fill=255, width=max(2, round(wide * w * K))); t += long + gap
    m = np.asarray(im.resize((w, h), Image.BOX), np.float32)[..., None] / 255; g = Image.new('L', (w, h)); ImageDraw.Draw(g).line([tuple(p) for p in q], fill=255, width=3); g = nd.gaussian_filter(np.asarray(g, np.float32) / 255, 1.2)[..., None]; return np.clip(a * (1 - .35 * g) * (1 - m) + hexc(c) * m, 0, 1).astype(np.float32)


def dash(a):
    h, w = a.shape[:2]; v, u = np.mgrid[0:h, 0:w]; u, v = (u + .5) / w, (v + .5) / h; ends = np.clip((u < U(62)).astype(np.float32) + (u > U(937.5)), 0, 1)
    a = inside(a, [(U(x), V(y)) for x, y in ((50, 60), (950, 60), (957, 112), (966, 122), (968, 200), (960, 215), (952, 224), (957, 245), (954, 285), (936, 325), (913, 357), (850, 366), (612, 370), (600, 375), (400, 375), (388, 362), (350, 359), (150, 357), (90, 359), (62, 312), (41, 262), (41, 240), (46, 222), (34, 206), (31.5, 198), (33, 130), (42, 112))], 1)
    # the notebook in its tray, the brown of it on the tray's roof
    a = behind(a, (U(668), V(157), U(860), V(196)), (U(652), U(666)), (U(862), U(872))); a = plainly(a, boxed(a, U(690), V(127), U(880), V(156), .01), '#0d0f11', keep=.2); a = plainly(a, boxed(a, U(650), V(176), U(884), V(194.5), .006), '#191b1d', keep=0)
    # the column, cut open in the picture; the pieces of its shroud
    a = plainly(a, boxed(a, U(196), V(296), U(318), V(326), .005), '#0a0b0d', keep=.2)
    # its top's own plastic up to the lip: the studio's lamp lay on it (the hood over the dials, a thing of its own, is let be)
    hood = np.interp(u, [U(x) for x in (120, 128, 143, 160, 178, 318, 334, 348, 362, 372)], [V(y) for y in (124, 121, 98, 84, 78, 78, 84, 100, 118, 124)]); m = (1 - step(-.004, .006, v - hood)); a = plainly(a, m * (1 - ends * (v > V(108))), HARD, keep=.25)
    a = plainly(a, (1 - step(V(118), V(123), v)) * (1 - step(U(112), U(126), u) * (1 - step(U(366), U(380), u))) * (1 - ends), HARD, keep=.25); a = plainly(a, (1 - step(V(100), V(108), v)) * ends, '#6d7071', keep=.25)
    for x in (74, 862): a = plainly(a, boxed(a, U(x), -1, U(x + 58), V(118.5), .003), HARD, keep=0)
    # the dials' housing, black: they are drawn; behind the screen's frame, plain
    a = plainly(a, np.maximum(boxed(a, U(138), V(92), U(349), V(184), .003), np.maximum(boxed(a, U(142), V(170), U(224), V(190), .003), boxed(a, U(266), V(170), U(346), V(190), .003))), '#08090b', keep=0); a = plainly(a, boxed(a, U(409), V(84), U(592), V(222), .003), '#232527', keep=0)
    return a


def frame(s):
    """the screen's rubber frame, its glass black"""
    w, h = s.flat('frame'); a = cut('P1-dash', [(411.5, 94), (589.5, 230)], w, h); X = lambda x: (x - 411.5) / 178; Y = lambda y: (y - 94) / 136
    a = inside(a, [(X(x), Y(y)) for x, y in ((420, 102), (430, 97), (572, 97), (581, 102), (587, 112), (587, 212), (577, 224), (566, 228), (434, 228), (424, 224), (413.5, 212), (413.5, 112))], 1); a = grey(level(a, 1 - boxed(a, X(424), Y(120), X(577), Y(215), .004), RUBBER, .8, 24) * .6, .8)
    a = plainly(a, boxed(a, X(427), Y(125), X(574), Y(211.5), .006), '#050607', keep=0); s.put('frame', a, .8, FINE)


def door(a):
    h, w = a.shape[:2]
    def P(x, y): t = (y - 283) / 330; x0, x1 = 303 + 29 * t, 697 + 36 * t; q = (x - x0) / (x1 - x0); return q, (y - 273 - 20 * q) / (339 - 18 * q)
    # the tape measure in its pocket; what is past the panel's own edge
    b = (*P(496, 519), *P(560.5, 562.6)); a = behind(a, b, (P(470, 540)[0], P(494, 540)[0]), (P(561.5, 540)[0], P(566, 540)[0]), .004)
    a = inside(a, [P(*q) for q in ((303, 276), (460, 274.5), (530, 284), (690, 296), (694, 330), (700, 380), (722, 440), (733, 500), (731, 585), (715, 606), (690, 611), (390, 611), (356, 598), (334, 560), (322, 500), (313, 420))], 1)
    return grey(level(a, 1 - step(.42, .6, lum(a)), HARD, .35, 60), .5)


def console(a):
    """its lever is a thing of its own, standing on it: the picture's is taken off its cubby and its well"""
    h, w = a.shape[:2]; X = lambda x: (x - 641) / 140; Y = lambda y: (y - 398) / 348
    a = inside(a, [(.03, .02), (.97, .02), (.985, .3), (.985, .66), (.97, .73), (.985, 1), (.015, 1), (.03, .73), (.015, .66), (.015, .3)], 1); a = plainly(a, boxed(a, .10, -1, .90, Y(455), .01), '#0c0d0f', keep=0)
    a = behind(a, (X(655), Y(451), X(700), Y(465)), (X(702.5), X(708)), (X(702.5), X(708)), .008); return plainly(a, boxed(a, X(661), Y(471), X(702), Y(521), .02), '#17181a', keep=.1) * (.8 - .17 * step(.69, .71, (np.arange(h) + .5) / h))[:, None, None]


def hub(a):
    """its cushion, two arms with their switches, two square spokes under it; what is between them, dark"""
    h, w = a.shape[:2]; b = cut('P1-dash', CUTS['hub'], w, h); P = lambda q: [((x - 172) / 256, (y - 505) / 157) for x, y in q]; one = lambda q: area(w, h, P(q)); two = lambda q: one(q) + one([(600 - x, y) for x, y in q])
    pad_ = one([(258, 508.5), (300, 506.5), (342, 508.5), (352, 513), (360, 523), (361.5, 540), (361.5, 590), (359, 606), (349, 618), (336, 626), (264, 626), (251, 618), (241, 606), (238.5, 590), (238.5, 540), (240, 523), (248, 513)]); arms = two([(243, 525), (200, 529), (180, 532), (174.5, 538), (174.5, 572), (180, 578), (205, 582), (243, 587)]); legs = two([(240, 588), (239, 604), (212, 638), (224, 652), (236, 656), (266, 624), (300, 624), (300, 588)])
    m = blur(np.clip(pad_ + arms + legs, 0, 1).astype(np.float32), .8); i = nd.distance_transform_edt(m < .5, return_distances=False, return_indices=True); return (b * m[..., None] + blur(b[i[0], i[1]], 3) * .16 * (1 - m[..., None])).astype(np.float32)


def bared():
    """its own wings are orange red: brought up to a bare grey, which the vehicle's paint takes the place of (cabinsheet.py `engine`); its lamps, off the edge of it, dark"""
    a = pic('P1-bonnet').copy(); H, W = a.shape[:2]; l = lum(blur(a, 1)); b = blur(a, 1.5); m = step(.25, .5, (b[..., 0] - b[..., 2]) / (l + .02)) * (1 - step(.60, .70, b[..., 1] / (b[..., 0] + .02))) * step(.04, .08, l)
    for x0, y0, x1, y1 in ((720, 380, 785, 425), (115, 380, 145, 405), (225, 220, 290, 280)): m[int(y0 * W / 1000):int(y1 * W / 1000), int(x0 * W / 1000):int(x1 * W / 1000)] = 0
    m = nd.gaussian_filter(m, 1.5)[..., None]; g = np.clip(.18 + 1.7 * lum(a), 0, .78)[..., None]; a = a * (1 - m) + g * m; k = 1000 / W; f = lambda q: area(W, H, [(x / 1000, y / 1000 * W / H) for x, y in q]); q = f([(0, 380), (28, 440), (45, 500), (75, 545), (120, 590), (165, 640), (175, 700), (0, 700)]) + f([(1000, 380), (972, 440), (955, 500), (925, 545), (880, 590), (835, 640), (825, 700), (1000, 700)]); q = blur(q, 2)[..., None]; cabinsheet._pics['P1-bonnet'] = (a * (1 - q) + a * .25 * q).astype(np.float32)


def rim(a): h = a.shape[0]; a = a.copy(); a[h - h // 2:] = a[:h // 2][::-1] * .86; return a


tone = lambda a, c: like(a, np.ones(a.shape[:2]), hexc(c))


def crown(a, k=.045, over=None):
    """what goes over the roll of a seat's top: the cloth's colours just under it, straight up, without the weave and the corner's piping, which would run there"""
    h = a.shape[0]; v = ((np.arange(h) + .5) / h)[:, None, None]; m = 1 - step(k * .7, k * 1.1, v); b = nd.gaussian_filter1d(np.median(a[round(k * h):round(k * 1.6 * h)], 0), 1.5, axis=0, mode='nearest')[None]; a = a * (1 - m) + b * m
    if over: q = 1 - step(.018, .024, v); g = np.exp(-((v - .023) / .004) ** 2); a = (a * (1 - q) + hexc(over) * q) * (1 - .5 * g)      # (its back's black comes over the top as far as a seam)
    return a.astype(np.float32)


def head(a):
    # the dust on it, in blotches: only its weave and its seams
    g = level(a, np.ones(a.shape[:2]), DARK, .85, 14); return grey(dull(g, 1.12, 2), .6)


def seat(a):
    # past its own outline, the nearest of its cloth; its hinges' covers and the buckle beside its foot
    a = edged(a, .035)
    a = inside(a, [((x - 174) / 152, (y - 83) / 155) for x, y in ((206, 82), (197, 90), (190.5, 100), (186.5, 110), (182, 126), (178.5, 150), (176, 170), (175.5, 195), (178, 212), (182, 222), (194, 232), (200, 240), (300, 240), (306, 232), (316.5, 222), (321.5, 212), (324, 195), (324, 170), (321.5, 150), (318, 126), (313.5, 110), (309.5, 100), (303, 90), (294, 82))], 1); return crown(dull(a, 1.35, 12), over=DARK)


def pad(a):
    h, w = a.shape[:2]; t = int(h * .74); p = panel(w, t, 'P1-seats', 175.5, 324.5, 152, 205); f = cut('P1-seats', CUTS['padfront'], w, h - t); f = tone(edged(f, 0, 0, .02), DARK); p[-4:] *= .65; return np.concatenate([p, f], 0)


def back(a):
    a = inside(a, [((x - 167) / 166, (y - 431) / 197) for x, y in ((200, 431), (190, 436), (180, 447), (174, 462), (170.5, 485), (168.5, 510), (168.5, 560), (172, 583), (181, 590), (181, 630), (319, 630), (319, 590), (328, 583), (331, 560), (331, 510), (329.5, 485), (326, 462), (320, 447), (310, 436), (300, 431))], 1); a = edged(tone(dull(a, 1.12), DARK), .03)
    l = [(.0, .40), (.03, .385), (.05, .33), (.075, .22), (.115, .13), (.18, .075), (.27, .055), (.5, .05)]; q = np.array(l + [(1 - x, y) for x, y in l[::-1]]); k = np.linspace(0, len(q) - 1, 90); q = np.stack([nd.gaussian_filter1d(np.interp(k, np.arange(len(q)), q[:, c]), 4, mode='nearest') for c in (0, 1)], 1); return sewn(crown(a), q)


def bench(a):
    # one seat of it, its mirror, and between them the lid of the middle's arm rest (the picture has a belt and a head rest over them)
    h, w = a.shape[:2]; j = round(w * .5); l = cut('P1-seats', [(568, 421), (750, 572)], j, h); X = lambda x: (x - 568) / 182; Y = lambda y: (y - 421) / 151
    l = behind(l, (X(715), -1, 2, Y(441)), (X(706), X(713)), (X(706), X(713))); l = run(l, (X(692), Y(541), X(712), 1), (X(675), X(688)), .1); l = run(l, (0, Y(538), X(584), 1), (X(586), X(600)), .02); l = edged(l, .04); l = inside(l, [(X(x), Y(y)) for x, y in ((582, 419), (578, 440), (574, 480), (570.5, 520), (571, 545), (574, 575), (760, 575), (760, 419))], 1)
    return dull(np.concatenate([l, l[:, ::-1]], 1)[:, :w], 1.5, 12)


def benchpad(a):
    h, w = a.shape[:2]; t = round(h * .66); j = round(w * .37); k = w - 2 * j; p = panel(j, t, 'P1-seats', 574, 703, 486, 535, 2); c = cut('P1-seats', [(596, 428), (684, 466)], k, t); c = tone(level(c, np.ones(c.shape[:2]), DARK, .9, 12), DARK); f = tone(cut('P1-seats', [(556, 608), (694, 632)], j, h - t), DARK); g = tone(cut('P1-seats', [(710, 608), (790, 632)], k, h - t), DARK)
    a = np.concatenate([np.concatenate([p, c, p[:, ::-1]], 1), np.concatenate([f, g, f[:, ::-1]], 1)], 0); a[t - 2:t + 1] *= .65
    for q in (.37, .63): a = plainly(a, boxed(a, q - .0025, -1, q + .0025, 2, .0015), '#141416', keep=0)
    return a


# ---- its two displays
GLASS = dict(dials=(8, 8, 512, 211), map=(536, 8, 896, 211))


def glass():
    d = Drawn(*SIZES['screens'], '#060708'); amber, pale, dim = '#f07a30', '#e8e6e0', '#8a8d8e'
    for x, marks, name, at, red in ((112, [str(k) for k in range(8)], 'x1000 rpm', .115, .16), (404, ['0', '20', '40', '60', '80', '100', '120', '140', '160', '180'], 'km/h', .0, 0)):
        y, r = 110, 88; on = lambda t, q: (x + r * q * np.cos(np.radians(135 + 270 * t)), y + r * q * np.sin(np.radians(135 + 270 * t))); d.disc(x, y, r + 7, '#a5a8aa'); d.disc(x, y, r + 3.5, '#4b4e50'); d.disc(x, y, r + 1, '#131517'); n = len(marks)
        if red: d.arc(x, y, r * .96, 405 - 270 * red, 405, '#d2432c', 6)
        for k in range((n - 1) * 4 + 1): t = k / ((n - 1) * 4); d.line([on(t, .95), on(t, .82 if k % 4 == 0 else .89)], pale if k % 4 == 0 else dim, 2.6 if k % 4 == 0 else 1.4)
        for k, m in enumerate(marks): d.text(*on(k / (n - 1), .66), m, 15 if n < 9 else 13, pale, wt=600)
        d.text(x, y + r * .36, name, 11.5, dim, wt=500); d.line([on(at + .5, .16), on(at, .88)], amber, 4.4); d.disc(x, y, 11, '#26282a'); d.disc(x, y, 6, '#3a3d40')
    m = 258; d.box(m - 40, 58, m + 40, 178, '#10181d', 4); d.text(m, 74, '14:20', 15); d.box(m - 11, 90, m + 11, 134, '#5d6c75', 6); d.box(m - 8, 100, m + 8, 109, '#10181d', 2); d.box(m - 8, 122, m + 8, 128, '#10181d', 2); d.text(m - 26, 112, 'P', 17, amber); d.text(m + 27, 112, '2H', 13, pale); d.text(m, 148, '61 204 km', 10.5, dim); d.box(m - 28, 160, m + 28, 165, '#29353c', 2); d.box(m - 28, 160, m + 12, 165, amber, 2)
    # the middle one: a list down its side, the job's card, two more
    x0, y0, x1, y1 = GLASS['map']; x0, y0, x1, y1 = x0 + 14, y0 + 12, x1 - 14, y1 - 12; d.box(x0, y0, x1, y1, '#141d24', 5); d.text(x0 + 12, y0 + 13, '14:20', 13, an='lm'); d.text(x1 - 12, y0 + 13, '31\u00b0', 13, dim, 'rm')
    for k in range(4): y = y0 + 28 + k * 37; d.box(x0 + 8, y, x0 + 44, y + 31, amber if k == 0 else '#22303a', 4)
    a = x0 + 17; y = y0 + 34; d.poly([(a + 9, y), (a + 19, y + 9), (a - 1, y + 9)], '#141d24'); d.box(a + 2, y + 9, a + 16, y + 19, '#141d24'); y += 37; d.disc(a + 9, y + 10, 8, None, pale, 2); d.line([(a + 9, y + 10), (a + 9, y + 4)], pale, 2); d.line([(a + 9, y + 10), (a + 13, y + 12)], pale, 2); y += 37; d.poly([(a + 4, y + 1), (a + 4, y + 19), (a + 18, y + 10)], pale); y += 37
    for q in range(3): d.line([(a, y + 3 + 7 * q), (a + 18, y + 3 + 7 * q)], pale, 2.4)
    b = x0 + 52; c = x1 - 118; d.way((b, y0 + 28, c, y1 - 8), '#1c2830', '#42525c', amber); d.box(b + 8, y0 + 35, b + 78, y0 + 55, '#0e151a', 4); d.text(b + 43, y0 + 45, 'Site 4  3 km', 10.5)
    a, b = c + 8, x1 - 8; d.box(a, y0 + 28, b, y0 + 96, '#22303a', 4); d.box(a, y0 + 28, b, y0 + 46, amber, 4); d.text((a + b) / 2, y0 + 37, 'Load', 11, '#141d24'); d.text((a + b) / 2, y0 + 64, '640 kg', 18); d.box(a + 10, y0 + 80, b - 10, y0 + 85, '#384853', 2); d.box(a + 10, y0 + 80, a + 62, y0 + 85, amber, 2)
    d.box(a, y0 + 102, b, y1 - 8, '#22303a', 4); d.text((a + b) / 2, y0 + 117, 'Tyres  bar', 10.5, dim)
    for q, t in (((a + 28, y0 + 136), '2.4'), ((b - 28, y0 + 136), '2.4'), ((a + 28, y0 + 155), '2.6'), ((b - 28, y0 + 155), '2.6')): d.text(*q, t, 13)
    return d.done()


def top_(p):
    # the slot along the glass; the shallow tray in its middle, before the screen
    p.slats(p.far(.5, 40, 640, 9, 9), 15, 0); d = p.far(.62, 250, 560, 150, 30); p.pit(d, 1.4, 3, .15); p.groove(d, 1.6, 1.5)


def bay(t):
    t.box([(108, 178), (892, 178), (892, 205), (108, 205)], 262); t.box([(70, 200), (112, 200), (72, 420), (62, 540), (20, 540)], 236, paint=True); t.box([(888, 200), (930, 200), (980, 540), (938, 540), (928, 420)], 236, paint=True); t.box([(20, 530), (80, 545), (150, 590), (850, 590), (920, 545), (980, 530), (980, 640), (20, 640)], 238, paint=True)
    t.box([(440, 208), (555, 205), (568, 260), (580, 330), (572, 400), (560, 450), (430, 450), (424, 400), (430, 300)], 250, soft=3); t.box([(132, 256), (262, 256), (258, 300), (300, 330), (262, 350), (248, 372), (112, 366)], 226, soft=3); t.tube([(255, 325), (300, 345), (335, 385), (345, 430), (315, 440)], 24, 214, 210, 200, 192); t.tube([(392, 410), (380, 450), (345, 490), (312, 515)], 17, 205, 200, 196, 190)
    t.tube([(585, 352), (640, 352), (675, 385), (692, 440), (697, 490), (680, 545)], 18, 212, 214, 210, 205, 198, 190); t.box([(345, 300), (400, 270), (425, 300), (420, 390), (365, 400)], 188, soft=4); t.disc(625, 440, 36, 178, 6)
    t.box([(85, 408), (262, 405), (262, 510), (75, 502)], 206); t.box([(738, 410), (915, 405), (930, 515), (738, 525)], 206); t.box([(775, 328), (892, 326), (900, 385), (780, 395)], 212); t.disc(728, 252, 55, 182, 12); t.box([(735, 235), (785, 235), (782, 285), (740, 285)], 216, soft=3); t.disc(762, 240, 16, 230, 5); t.box([(805, 270), (870, 265), (880, 320), (815, 325)], 192)
    t.disc(258, 246, 19, 222, 5); t.box([(178, 540), (228, 540), (230, 590), (175, 590)], 208, soft=3); t.disc(196, 543, 18, 222, 5); t.disc(803, 537, 20, 222, 5); t.box([(395, 540), (430, 510), (570, 508), (610, 540)], 208, soft=2); t.box([(290, 548), (708, 548), (708, 588), (290, 588)], 226)


PLASTIC, SEAT = (.68, FINE), (.95, CLOTH)


def paint():
    bared()
    s = car('P1', CUTS, plastic=PLASTIC, cloth=SEAT, form=top_, face=.02, tone=(.0, .001), sil=.97, blocks=bay, bay=((95, 172), (905, 172), (985, 640), (15, 640)), floor=(.97, TUFT), cap=.004,
        rules={'dash': [(orange, .45, NONE), (lambda a: np.clip((np.abs(np.linspace(-.5, .5, a.shape[1])) > .467)[None, :] * (np.linspace(0, 1, a.shape[0])[:, None] < .47), 0, 1).astype(np.float32), .85, FINE)], 'console': [(lambda a: boxed(a, .02, .69, .98, 2, .01), .64, VINYL)]},
        fix=dict(dash=dash, door=door, console=console, hub=hub, rim=rim, seat=seat, pad=pad, head=head, back=back, bench=bench, benchpad=benchpad, side=lambda a: tone(dull(edged(a, .05), 1.12), DARK), padside=lambda a: tone(dull(edged(a, 0, 0, .04), 1.15), DARK), rear=lambda a: tone(cut('P1-seats', CUTS['rear'], a.shape[1], a.shape[0]), DARK)),
        swatch=[(c if k != 12 else ('#5c5f5f', .8, FINE)) for k, c in enumerate(cells(HARD, DARK, '#8d857b', '#d9692f', '#26282b', '#1f2022', cloth_ro=.95))])
    w, h = s.flat('screens'); s.put('screens', glass(), .16, NONE, h=np.zeros((h, w))); frame(s); c = np.median(cut('P1-roof', CUTS['roof'], 60, 30), (0, 1)) * .9
    w, h = s.flat('roof'); s.put('roof', knit(c, w, h, .011), .95, NAP, h=np.zeros((h, w))); w, h = s.flat('visor'); s.put('visor', tone(cut('P1-roof', CUTS['visor'], w, h), '#%02x%02x%02x' % tuple(int(q * 255) for q in c)), .85, VINYL, mm=.4)
    w, h = s.flat('lamp'); s.put('lamp', tone(cut('P1-cabin', CUTS['lamp'], w, h), '#%02x%02x%02x' % tuple(int(q * 245) for q in c)), .5, NONE); w, h = s.flat('floor'); s.put('floor', knit(hexc('#1f2021'), w, h, .06), .95, TUFT, h=np.zeros((h, w))); return s
