"""Pebble's sheet, cut out of its own pictures (recipe.py)"""
from recipe import *
from S1 import glazed

FACE = .056
SIZES = {**CAR, 'dash': (2048, 560), 'screens': (928, 186), 'console': (192, 608), 'door': (720, 448), 'hub': (560, 416), 'seat': (368, 384), 'side': (224, 368), 'back': (352, 416), 'bench': (640, 288), 'benchpad': (560, 192), 'rear': (416, 160), 'roof': (400, 336), 'floor': (160, 160), 'visor': (304, 120), 'pad': (352, 304)}
CUTS = dict(
    seat=[(195.5, 102.6), (356.5, 262)], pad=[(196, 171), (356, 241)], padfront=[(193, 262), (358.6, 311.5)], back=[(191, 427.8), (360.6, 629)], head=[(241.5, 28.5), (310.3, 89.5)], headback=[(237.5, 346), (314, 416.5)],
    side=[(100.5, 778.6, 804.6), (110, 772.4, 808.5), (120, 766.7, 809.6), (129, 764.5, 809), (140, 761, 806.3), (148, 757.8, 803), (157, 753.6, 799), (164.5, 749.8, 795.5), (170, 746.4, 793), (175, 743, 790.4), (190.5, 732, 785.5), (207, 723.6, 780.2), (223.8, 719.5, 774.7), (238.7, 719, 771), (257, 721.6, 768)],
    padside=[(714, 268.6, 270.6), (700, 265.4, 274), (680, 259, 271.6), (660, 254.2, 270.4), (640, 251.2, 270.2), (620, 250.4, 270.6), (606, 251.6, 271.6), (596, 254.6, 278), (589, 261, 281), (587.6, 266, 277)],
    valance=[(766, 263, 279), (760, 257, 288), (750, 253.6, 304), (742, 255, 313), (735, 260.8, 314.5), (720, 269.6, 314.8), (700, 274.8, 314.8), (680, 272.6, 314.8), (660, 271.4, 314.8), (640, 271.2, 314.6), (620, 272.5, 313.4), (610, 275.5, 308), (601, 281, 295), (599.5, 282.5, 288)],
    bench=[(522, 408), (862.5, 556)], benchpad=[(502, 567), (881, 634)],
    dash=[(45, 75), (955, 350)], wheel=(233.6, 548), tube=12, hub=[(110, 498), (358, 682)], badge=(234.2, 560.5), console=[(915, 484), (915, 627.5), (432, 618.5), (432, 491.5)],
    door=[(253, 262), (780, 273), (781, 606), (300, 607)], roof=[(296, 180), (697, 436)], visor=[(262, 97), (384, 90), (384, 153), (256, 159)], lamp=[(463, 95), (538, 136)],
    floor=[(330, 568), (670, 596)], rear=[(262, 357), (738, 357), (712, 536), (288, 536)])
B = lambda x0, y0, x1, y1: ((x0 - 45) / 910, (y0 - 75) / 275, (x1 - 45) / 910, (y1 - 75) / 275)      # (a place on the dash's cut)
warmth = lambda a: (a[..., 0] - a[..., 2]) / (lum(a) + .02)
brass = lambda a: step(.42, .56, blur(warmth(a), .8)) * step(.12, .2, lum(a)); oat = lambda a: step(.10, .17, blur(warmth(a), 1)) * step(.2, .32, blur(lum(a), 1)) * (1 - brass(a)); dark = lambda a: 1 - step(.2, .34, blur(lum(a), 1.2))
OAT, SHY = hexc('#b09a7e'), np.array([.97, .95, .91], np.float32)             # its leather; and as it is on a seat's sides, which the sky's own blue light reaches


def dash(a):
    # the column is the kit's own: the face goes on where it stood; the pod's glass is dark all over (what is on it stands a hair before it)
    a = run(a, B(186, 196, 352, 266), (B(353, 0, 0, 0)[0], B(400, 0, 0, 0)[0]), .10); a = run(a, B(186, 258, 372, 350), (B(770, 0, 0, 0)[0], B(850, 0, 0, 0)[0])); h, w = a.shape[:2]
    # (the foot's hollow over the console, and the wall through it)
    a = run(a, B(412, 300, 588, 350), (B(770, 0, 0, 0)[0], B(850, 0, 0, 0)[0]), .02)
    x, y = np.meshgrid(45 + (np.arange(w) + .5) / w * 910, 75 + (np.arange(h) + .5) / h * 275); d = np.hypot(np.maximum(np.abs(x - 395.4) - 178, 0), y - 146.4) - 44.5; m = (1 - step(-1.5, 0, d))[..., None]; return (a * (1 - m) + hexc('#0b0d0f') * m).astype(np.float32)


def displays(w, h):
    """what is on the pod: the speed in the arc of what is used, the way on a map, what is playing"""
    K = 4; im = Image.new('RGB', (w * K, h * K), '#0b0d0f'); d = ImageDraw.Draw(im); q = w * K / 928; T = lambda x, y, t, n, c='#efe7d8', an='mm': d.text((x * q, y * q), t, font=_face(n * q), fill=c, anchor=an)
    P = lambda pts: [(x * q, y * q) for x, y in pts]; gold, dim, line = '#d0a45c', '#8e8a82', '#23262a'; A = lambda x, y, r, a0, a1, c, wd: d.arc([(x - r) * q, (y - r) * q, (x + r) * q, (y + r) * q], a0, a1, fill=c, width=round(wd * q))
    # before the driver (432 wide): the speed; what is in the tank, the heat outside
    A(216, 90, 74, 155, 385, line, 9); A(216, 90, 74, 155, 214, gold, 9); T(216, 66, '0', 62); T(216, 106, 'km/h', 14, dim); T(216, 140, 'P', 20, gold)
    for x, t, u, k in ((62, '31°', 'outside', .35), (370, '420', 'km left', .68)): A(x, 92, 40, 130, 410, line, 6); A(x, 92, 40, 130, 130 + 280 * k, '#efe7d8' if x > 200 else gold, 6); T(x, 88, t, 21); T(x, 110, u, 10.5, dim)
    T(62, 166, '14:20', 15, dim); T(370, 166, 'D 38 km', 15, dim)
    # in the middle (from 432 on, 496 wide): the map, rounded; the song
    big = Image.new('RGB', im.size, '#1b1d1f'); m = ImageDraw.Draw(big); m.polygon(P([(432, 150), (520, 138), (610, 158), (740, 150), (740, 186), (432, 186)]), fill='#25313a')
    for pts, c, wd in (([(432, 46), (540, 62), (650, 40), (760, 34)], '#45423c', 8), ([(490, 0), (506, 70), (496, 120), (530, 186)], '#45423c', 8), ([(432, 112), (560, 104), (680, 118), (760, 96)], '#45423c', 8), ([(612, 0), (600, 70), (632, 130), (622, 186)], '#45423c', 8), ([(700, 0), (708, 90), (690, 186)], '#34322e', 5), ([(432, 80), (590, 84), (760, 66)], '#34322e', 5), ([(556, 0), (562, 100), (570, 186)], '#34322e', 5)): m.line(P(pts), fill=c, width=round(wd * q), joint='curve')
    m.line(P([(530, 186), (497, 122), (499, 108), (560, 104), (617, 109), (601, 70), (604, 50), (650, 40), (720, 36)]), fill=gold, width=round(7 * q), joint='curve'); m.polygon(P([(512, 138), (505, 156), (512, 152), (519, 156)]), fill='#ffffff')
    k = Image.new('L', im.size); ImageDraw.Draw(k).rounded_rectangle([444 * q, 12 * q, 742 * q, 174 * q], 14 * q, fill=255); im.paste(big, (0, 0), k)
    d.rounded_rectangle([456 * q, 22 * q, 560 * q, 52 * q], 8 * q, fill='#0b0d0f'); T(488, 37, '350 m', 16, an='lm'); d.polygon(P([(465, 45), (465, 34), (473, 34), (473, 28), (482, 37), (473, 46), (473, 40), (470, 40), (470, 45)]), fill=gold)
    T(836, 40, '14:20', 26); d.rounded_rectangle([756 * q, 66 * q, 916 * q, 174 * q], 14 * q, fill='#1b1d1f'); d.rounded_rectangle([768 * q, 78 * q, 808 * q, 118 * q], 8 * q, fill=gold); d.ellipse([778 * q, 88 * q, 798 * q, 108 * q], fill='#5d4319'); T(818, 90, 'Highlife', 16, an='lm'); T(818, 110, '90.5 FM', 12.5, dim, 'lm')
    d.rounded_rectangle([770 * q, 132 * q, 902 * q, 135 * q], q, fill='#3a3c3e'); d.rounded_rectangle([770 * q, 132 * q, 838 * q, 135 * q], q, fill=gold); d.polygon(P([(830, 146), (830, 164), (845, 155)]), fill='#efe7d8'); d.polygon(P([(802, 148), (802, 162), (790, 155)]), fill=dim); d.polygon(P([(870, 148), (870, 162), (882, 155)]), fill=dim)
    return np.asarray(im.resize((w, h), Image.LANCZOS), np.float32) / 255


def mine(n, name='H3-seats', to=None):
    # (cut again: the leather is as pale as the wall the pictures stand before, and has its colour alone to tell it by)
    w, h = to or SIZES[n]; return clean(cut(name, CUTS[n], w, h), 3, .66, .055)


def _face(n): f = ImageFont.truetype(f'{ROOT}/pipeline/cache/fonts/PlusJakartaSans-VariableFont_wght.ttf', round(n)); f.set_variation_by_axes([700]); return f


def both(a, right=True): w = a.shape[1]; k = w // 2; b = a[:, w - k:] if right else a[:, :k]; o = a.copy(); o[:, :k] = b[:, ::-1] if right else b; o[:, w - k:] = b if right else b[:, ::-1]; return o


def outside(a, m, grain=.05):
    """what is past a panel's edge (`m`: 1 on it): the nearest of the panel, out of focus"""
    o = m < .5; i = nd.distance_transform_edt(nd.binary_dilation(o, iterations=3), return_distances=False, return_indices=True); f = blur(a[i[0], i[1]], 5); h, w = o.shape; return np.where(o[..., None], f * (1 + grain * noise(w, h, .6, 4))[..., None], a).astype(np.float32)


def seat(a):
    a = plain(capped(mine('seat')), .05)
    # (its right half is clean: the left has a label sewn on; at the foot the frame's hinge shows on both sides: the leather over it goes on)
    a = both(even(a)); h, w = a.shape[:2]; j = round(.875 * h); m = np.zeros((h, w)); y, x = np.mgrid[0:h, 0:w]; side = (np.abs(x / w - .5) > .30); f = a[np.clip(2 * j - np.arange(h), 0, h - 1)]; m = (step(j - 6, j, y) * blur(side.astype(np.float32), 3))[..., None]; return (a * (1 - m) + f * m).astype(np.float32)


def bench(a):
    a = mine('bench')
    # its head rests are parts of their own; the plastic lids beside them, the belt's loop, the hinges at its feet
    q = lambda x0, y0, x1=0, y1=0: ((x0 - 522) / 340.5, (y0 - 408) / 156, (x1 - 522) / 340.5, (y1 - 408) / 156); h, w = a.shape[:2]; a = both(a)
    P = lambda *p: [q(x, y)[:2] for x, y in p]; m = area(w, h, *[P((x0 - 4, 400), (x1 + 4, 400), (x1 + 2, 432), (x1 - 8, 446), (x0 + 8, 446), (x0 - 2, 432)) for x0, x1 in ((561, 633), (751.5, 823.5))], P((661, 400), (723.5, 400), (722, 423), (662.5, 423)), P((683, 426), (701, 426), (701, 435), (683, 435)), P((533, 400), (565, 400), (565, 414), (533, 414)), P((819, 400), (851, 400), (851, 414), (819, 414))); a = outside(a, 1 - m, .012)
    # (below where its side steps in: the leather beside it, from the step up)
    j = round(q(0, 515)[1] * h); x = np.arange(w) / w; s = blur((np.abs(x - .5) > .5 - (552 - 522) / 340.5).astype(np.float32)[None], 0)[0]; f = a[np.clip(2 * j - np.arange(h), 0, h - 1)]; m = (step(j - 6, j, np.arange(h))[:, None] * nd.gaussian_filter1d(s, 3))[..., None]; return (a * (1 - m) + f * m).astype(np.float32)


def cushions(a):
    a = mine('benchpad')
    # the buckles' mouths in the middle of it; seen low, so its stuff is laid on again at its own size
    q = lambda x, y: ((x - 502) / 379, (y - 567) / 67); h, w = a.shape[:2]; a = both(a); m = area(w, h, [q(640, 560), q(742, 560), q(742, 578), q(640, 578)])[..., None]; a = a * (1 - m) + knit(np.median(a[round(.18 * h):round(.3 * h), round(.45 * w):round(.55 * w)], (0, 1)), w, h, .008) * m
    r = np.clip(noise(w, h * 2, 1.2, 3)[::2] * .045 + noise(w, h, 7, 4) * .008, -.12, .12) * (.25 + .75 * dark(a)); m = step(.4, .6, nd.gaussian_filter(dark(a), (2.2, .8), mode='nearest'))[..., None]
    own = lambda k: nd.gaussian_filter(a * k, (2, 2.4, 0), mode='nearest') / (nd.gaussian_filter(k, (2, 2.4, 0), mode='nearest') + 1e-3); return ((own(m) * m + own(1 - m) * (1 - m)) * (1 + r)[..., None]).astype(np.float32)


def hub(_):
    # the wall is paler than the leather and has no colour of its own
    w, h = SIZES['hub']; a = cut('H3-dash', CUTS['hub'], w, h); (x0, y0), (x1, y1) = CUTS['hub']; wall = nd.binary_dilation((blur(lum(a), .8) > .66) & (np.ptp(blur(a, .8), -1) < .055), iterations=3).astype(np.float32); u, v = np.meshgrid(x0 + (np.arange(w) + .5) / w * (x1 - x0), y0 + (np.arange(h) + .5) / h * (y1 - y0))
    lab, n = nd.label(wall); big = np.bincount(lab.ravel()) > 2500; big[0] = False; wall = big[lab].astype(np.float32)
    wall *= np.hypot(u - 234.2, v - 560.5) > 62; m = blur(wall, 1)[..., None]; return (a * (1 - m) + hexc('#17181a') * m).astype(np.float32)


def door(a):
    h, w = a.shape[:2]; k = lambda x, y: (x / 2.5 + 240, y / 2.5 + 250); m = np.zeros((h, w), np.float32)
    # (what is past the panel's edge: the door's own metal, its seal)
    quad = CUTS['door']; edge = [(30, 28), (330, 36), (700, 44), (1190, 53), (1210, 62), (1318, 62), (1336, 95), (1350, 280), (1350, 630), (1345, 735), (1315, 800), (1245, 865), (1160, 888), (900, 893), (420, 893), (300, 880), (215, 830), (165, 750), (125, 640), (95, 480), (72, 280)]
    x, y = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); X = (quad[0][0] * (1 - x) + quad[1][0] * x) * (1 - y) + (quad[3][0] * (1 - x) + quad[2][0] * x) * y; V = (quad[0][1] * (1 - x) + quad[1][1] * x) * (1 - y) + (quad[3][1] * (1 - x) + quad[2][1] * x) * y
    im = Image.new('L', (1400, 931)); ImageDraw.Draw(im).polygon(edge, fill=255); m = nd.map_coordinates(np.asarray(im, np.float32) / 255, [(V - 250) * 2.5, (X - 240) * 2.5], order=1, mode='nearest'); return outside(a, m)


def leather(n): w, h = SIZES[n]; return clean(crisp(between('H3-seats', CUTS[n], w, h, n != 'side')), 3, .66, .055)


def pad(_):
    w, h = SIZES['pad']; t = int(h * .74); f = both(cut('H3-seats', CUTS['padfront'], w, h - t), False); return np.concatenate([both(clean(cut('H3-seats', CUTS['pad'], w, t), 3, .66, .055)), clean(f, 3, .66, .055)], 0)


def plain(a, v):
    """over the top of a thing no line is drawn: the front's and the back's would not meet there"""
    h, w = a.shape[:2]; m = 1 - step(v * .75, v * 1.5, (np.arange(h) + .5) / h); return outside(a, np.repeat((m < .5)[:, None], w, 1).astype(np.float32), .012) * m[:, None, None] + a * (1 - m[:, None, None])


def head(_): w, h = SIZES['head']; return np.concatenate([plain(both(mine(n, to=(w // 2, h))), .16) for n in ('head', 'headback')], 1).astype(np.float32)


def lining(s):
    # the ceiling's cloth, and the blind of the window in it, drawn: the Mini's roof is painted metal
    glazed(s, hexc('#a8947a'), [(.203, .256, .797, .664)])


def bay(t):
    # the cowl; the wings, the towers, the rails and the panel across the front; the coolant's pot, the motor's cover, the brake's pot, the battery, the fuses, the filter's box and its hose, the shield, the alternator, the mount
    t.box([(95, 150), (905, 150), (905, 203), (95, 203)], 268); t.box([(60, 205), (225, 205), (238, 300), (75, 300)], 190, paint=True); t.box([(785, 205), (930, 205), (925, 300), (800, 288)], 190, paint=True)
    t.box([(5, 195), (62, 200), (52, 340), (48, 430), (5, 420)], 236, paint=True); t.box([(995, 195), (938, 200), (948, 340), (952, 430), (995, 420)], 236, paint=True); t.box([(10, 405), (58, 372), (128, 480), (215, 590), (215, 640), (130, 610), (60, 520)], 238, paint=True); t.box([(990, 405), (942, 372), (872, 480), (790, 590), (790, 640), (870, 610), (940, 520)], 238, paint=True); t.box([(205, 592), (795, 592), (795, 640), (205, 640)], 242, paint=True)
    for x in (153.6, 846.4): t.disc(x, 230.5, 26, 212)
    t.disc(130, 347, 52, 212, 14); t.disc(118, 317, 23, 232, 5); t.box([(272, 257), (528, 257), (549, 285), (549, 382), (505, 411), (278, 408), (253, 385), (255, 282)], 234, soft=3); t.disc(311, 318, 26, 238)
    t.box([(623, 221), (668, 221), (668, 279), (623, 279)], 200); t.disc(651, 248, 18, 216, 4); t.box([(674, 260), (795, 260), (816, 300), (816, 400), (674, 395)], 206); t.box([(821, 300), (912, 300), (936, 385), (838, 396)], 212); t.box([(707, 430), (800, 430), (815, 512), (707, 512)], 226, 190); t.box([(645, 511), (818, 511), (825, 545), (655, 545)], 170)
    t.tube([(548, 476), (600, 476), (655, 476), (706, 476)], 22, 212, 214, 214, 212); t.box([(355, 438), (490, 438), (485, 520), (400, 522)], 190, 120); t.box([(393, 521), (478, 521), (470, 578), (410, 578)], 130); t.box([(255, 462), (350, 462), (350, 545), (258, 545)], 165); t.box([(186, 366), (232, 370), (228, 474), (190, 474)], 180); t.box([(655, 552), (775, 552), (777, 603), (660, 606)], 200, soft=3)
    t.disc(118, 424, 22, 202, 5); t.tube([(126, 440), (140, 485), (165, 520)], 12, 190, 170, 140); t.tube([(550, 345), (600, 352), (632, 390), (648, 432)], 13, 200, 208, 200, 190); t.tube([(580, 510), (610, 550), (618, 588)], 14, 170, 185, 180); t.tube([(140, 365), (165, 430), (192, 495), (205, 545), (270, 556), (380, 572)], 8, 200, 196, 192, 192, 190, 180); t.tube([(182, 360), (225, 330), (242, 300), (262, 290)], 8, 205, 205, 208, 212)


def paint():
    w, h = SIZES['dash']; h0 = h / (1 - FACE); soft = area(w, h, [(-.1, -.1), (1.1, -.1), (1.1, ((250 - 75) / 275 - FACE) / (1 - FACE)), (B(700, 0, 0, 0)[0], ((252 - 75) / 275 - FACE) / (1 - FACE)), (.4, ((253 - 75) / 275 - FACE) / (1 - FACE)), (-.1, ((244 - 75) / 275 - FACE) / (1 - FACE))])
    x, y = np.meshgrid(45 + (np.arange(w) + .5) / w * 910, 75 + ((np.arange(h) + .5) / h * (1 - FACE) + FACE) * 275); near = lambda cx, cy, hw, r: np.hypot(np.maximum(np.abs(x - cx) - hw, 0), y - cy) - r; hard = np.maximum.reduce([1 - step(-1, 1, near(395.4, 146.4, 178, 48)), 1 - step(-1, 1, near(87, 180, 0, 33)), 1 - step(-1, 1, near(914, 180, 0, 33)), 1 - step(-1, 1, near(500, 251, 76, 17.5))])
    seats = [(dark, .93, CLOTH), (brass, .35, NONE)]; tone = lambda a: like(a, oat(a), OAT)
    s = car('H3', CUTS, plastic=(.62, FINE), cloth=(.5, VINYL), form=lambda p: (p.slats(p.far(.5, 40, 560, 8, 8), 15, 0), *[p.slats(p.far(u, 400, 44, 17, 8, k * -.3), 13, k * .5) for u, k in ((.10, 1), (.90, -1))]), blocks=bay, bay=((60, 165), (940, 165), (940, 660), (60, 660)), face=FACE, tone=(.02, .5), sil=.94,
        bare=lambda a: step(.10, .17, blur(warmth(a), 1.5)) * (1 - step(.42, .55, blur(warmth(a), 1.5))) * step(.16, .3, lum(a)),
        rules={'*seat': seats, 'dash': [(soft * (1 - hard), .93, CLOTH), (hard, .3, NONE), (brass, .35, NONE)], 'door': [(dark, .93, CLOTH), (oat, .5, VINYL), (brass, .35, NONE)], 'hub': [(oat, .5, VINYL), (brass, .35, NONE)], 'console': [(oat, .5, VINYL), (brass, .35, NONE)], 'rear': []},
        fix=dict(dash=dash, seat=lambda a: tone(seat(a)), pad=lambda a: tone(pad(a)), back=lambda a: tone(both(capped(mine('back'), .012))), side=lambda a: tone(leather('side')) * SHY, console=lambda a: tone(mine('console', 'H3-dash')), rim=lambda a: knit(OAT * 1.04, *SIZES['rim'], .02) * (lum(np.median(a, 1, keepdims=True)) / np.median(lum(a)))[..., None] ** .8, padside=lambda a: tone(leather('padside')) * SHY, bench=lambda a: tone(bench(a)), benchpad=lambda a: tone(cushions(a)), head=lambda a: tone(head(a)), hub=lambda a: tone(hub(a)), door=lambda a: tone(door(a))), swatch=cells('#2b2c2e', '#b09a7e', '#a8947a', '#a98448', '#232426', '#1b1b1d', cloth_kind=VINYL, cloth_ro=.5))
    w, h = s.flat('screens'); s.put('screens', displays(w, h), .16, NONE, h=np.zeros((h, w))); lining(s)
    for n in ('visor', 'lamp'): x, y, w, h = s.at(n); q = np.s_[y:y + h, x:x + w]; s.rgb[q] = np.clip(s.rgb[q] * hexc('#a8947a') / np.median(s.rgb[q], (0, 1)), 0, 1); s.ro[q] = .8
    # (the shelf is the same knit as the face)
    x, y, w, h = s.at('top'); q = np.s_[y:y + h, x:x + w]; soft = s.k[q] != NONE; s.ro[q] = np.where(soft, .93, s.ro[q]); s.k[q] = np.where(soft, CLOTH, s.k[q])
    c = np.median(s.rgb[q], (0, 1)); s.rgb[q] = np.where(soft[..., None], hexc('#46474b') * (s.rgb[q] / c) ** .35 * (1 + .02 * noise(w, h, 1.5, 7))[..., None], s.rgb[q]); return s
