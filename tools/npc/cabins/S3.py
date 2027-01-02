"""Commuter's sheet, cut out of its own pictures (recipe.py). Its dash is laid anew along straight lines: in the picture the padded band dips in the middle, and two screens and the column's hole stand in it."""
from recipe import *

FACE = .1654
SIZES = {**CAR, 'dash': (2048, 484), 'screens': (848, 232), 'hub': (560, 392), 'console': (208, 640), 'door': (736, 464), 'bench': (640, 304), 'benchpad': (640, 152), 'side': (232, 376), 'lamp': (240, 100), 'visor': (304, 96), 'floor': (200, 200), 'roof': (232, 240)}
CUTS = dict(
    seat=[(178.6, 80.5), (321.4, 233)], pad=[(180.6, 152), (319.4, 222)], padfront=[(175.5, 253), (324.5, 288.5)], back=[(170.4, 431), (329.6, 611)], head=[(219.6, 17), (280.4, 71)], headback=[(213.6, 351), (286.4, 417)],
    side=[(91.5, 829, 851), (95, 822.5, 857), (100, 816.5, 859.3), (110, 808, 860.7), (120, 801, 860.7), (130, 797.5, 859.5), (140, 796.8, 857.6), (150, 791, 854.6), (160, 785.3, 850), (180, 772.6, 842.5), (200, 762.8, 836), (220, 762.2, 830.5), (238, 766, 826.5), (246, 770, 824)],
    padside=[(768, 256.5, 262), (743.5, 255.5, 265), (715, 247, 264), (686.8, 241.5, 262.6), (668, 241, 261.6), (655, 242.5, 261.6), (649.5, 245, 262)],
    valance=[(817, 262, 290), (803, 250.5, 300), (785, 254.5, 301.5), (770, 263.5, 302.5), (740, 267, 302), (700, 266.6, 302), (676, 266.6, 296), (664, 267.5, 286), (654, 270, 279)],
    bench=[(584.6, 403.5), (915.4, 559)], benchpad=[(549, 582), (951, 638)],
    dash=[(28, 56), (971, 322)], wheel=(265.6, 560), tube=12.6, hub=[(128, 507), (403, 700)], badge=(265.5, 571), console=[(662, 392), (812, 392), (807.5, 748), (664, 748)],
    door=[(273, 260), (768, 282), (768, 617), (322, 617)], roof=[(400, 300), (600, 420)], visor=[(170, 117), (397, 117), (397, 176), (170, 188)], lamp=[(437, 118.5), (563, 118.5), (563, 171.5), (437, 171.5)],
    floor=[(695, 490), (735, 490), (735, 560), (695, 560)], rear=[(316, 345), (690, 345), (690, 432), (316, 432)])
NAVY, GREY, PLASTIC, PAD_, CEIL = [hexc(c) for c in ('#3a424d', '#626264', '#898a89', '#a2a3a2', '#74736f')]
bluish = lambda a, r=1.6: (blur(a, r)[..., 2] - blur(a, r)[..., 0]) / (blur(lum(a), r) + .02); navy = lambda a: step(.115, .165, bluish(a, 2.2)); lit = lambda a, lo=.10: step(lo, lo + .06, blur(lum(a), .8))
outline = [(88, 130), (46, 130), (39, 138), (32, 162), (35, 172), (32, 183), (31.5, 194), (39, 203), (43, 222), (54, 253), (77, 292), (97, 314), (410, 321), (590, 321), (900, 317), (924, 299), (948, 262), (959, 228), (961, 206), (968, 195), (967, 183), (958, 173), (965, 167), (968, 160), (963, 142), (953, 131), (953, 126), (938, 112), (916, 100), (870, 92), (850, 60), (148, 60), (100, 92), (84, 100), (62, 112), (47, 125)]
# where its lines run, from left to right: the band's seam, its foot
ACROSS = [28, 100, 180, 335, 360, 378, 400, 500, 600, 622, 650, 700, 800, 900, 971]
SEAM = [186, 186, 185, 186, 189.5, 193.5, 196.8, 197.8, 196.8, 196.2, 195.4, 193.9, 190.7, 185.7, 182.8]; FOOT = [204.6, 207.5, 206.5, 207.5, 213, 213.6, 211.8, 211.8, 211.8, 216.4, 216, 214, 210.4, 207.1, 204.2]; TOP_, BAND, SEAM_, FOOT_ = 145.7, 166.4, 191.0, 211.0


def level(a, m, over, k=.8):
    """the picture's own shade out of one stuff (`m`), as far as `over` px see it"""
    m = m.astype(np.float32); l = lum(a); g = lambda q: nd.gaussian_filter(q, over, mode='nearest'); near = g(l * m) / (g(m) + 1e-3); mid = (l * m).sum() / (m.sum() + 1e-3); return np.clip(a * (1 - m + m * (mid / (near + .02)) ** k)[..., None], 0, 1).astype(np.float32)


def outside(a, keep, grain=.012, grow=3, soft=5):
    """what is past a panel's edge (`keep`: 1 on it): the nearest of the panel, out of focus"""
    o = keep < .5; i = nd.distance_transform_edt(nd.binary_dilation(o, iterations=grow), return_distances=False, return_indices=True); f = blur(a[i[0], i[1]], soft); h, w = o.shape; return np.where(o[..., None], f * (1 + grain * noise(w, h, .6, 4))[..., None], a).astype(np.float32)


def inside(w, h, box, pts): (x0, y0), (x1, y1) = box; return area(w, h, [((x - x0) / (x1 - x0), (y - y0) / (y1 - y0)) for x, y in pts])
def both(a, right=False): w = a.shape[1]; k = w // 2; b = a[:, w - k:] if right else a[:, :k]; o = a.copy(); o[:, :k] = b[:, ::-1] if right else b; o[:, w - k:] = b if right else b[:, ::-1]; return o


def tone(a, over=45, k=.65):
    """its blue leather and its grey cloth the same in every picture, the light each was drawn in taken off them"""
    n = navy(a); g = (1 - n) * lit(a, .16); n = n * lit(a, .06); a = level(level(a, n, over, k), g, over, k)
    for m, c in ((n, NAVY), (g, GREY)):
        if m.sum() > 300: a = like(a, m, c); a = a + (lum(a)[..., None] * c / lum(c[None, None])[0, 0] - a) * (.7 * m)[..., None]
    return a.astype(np.float32)


def dash(a):
    p = pic('S3-dash'); q = p.shape[1] / 1000; h, w = a.shape[:2]; (x0, y0), (x1, y1) = CUTS['dash']; x, y = np.meshgrid(x0 + (np.arange(w) + .5) / w * (x1 - x0), y0 + (np.arange(h) + .5) / h * (y1 - y0)); at = lambda X, Y: np.stack([nd.map_coordinates(p[..., c], [Y * q - .5, X * q - .5], order=1, mode='nearest') for c in range(3)], -1)
    s, f = (lambda X: np.interp(X, ACROSS, SEAM)), (lambda X: np.interp(X, ACROSS, FOOT))
    def down(X, Y): S, F = s(X), f(X); return np.where(Y < BAND, Y, np.where(Y < SEAM_, BAND + (Y - BAND) / (SEAM_ - BAND) * (S - BAND), np.where(Y < FOOT_, S + (Y - SEAM_) / (FOOT_ - SEAM_) * (F - S), F + (Y - FOOT_) / (322 - FOOT_) * (322 - F))))
    # above the band's foot: one clear stretch of it from vent to vent
    t = (x - 150) % 400; X = 634 + np.where(t < 200, t, 400 - t); mid = at(X, down(X, y)); r = np.median(mid[:, round(.14 * w):round(.86 * w)], 1, keepdims=True); mid = mid * np.clip((r + .02) / (nd.gaussian_filter1d(blur(mid, 1), 30, axis=1, mode='nearest') + .02), .6, 1.6)
    own = at(x, down(x, y)); m = (step(146, 160, x) * (1 - step(838, 850, x)) * (1 - step(FOOT_ - .6, FOOT_ + .6, y)))[..., None]; a = own * (1 - m) + mid * m
    # below it: the column's hole closed as the panel beside it is
    row = lambda u0, u1: np.median(a[:, round((u0 - x0) / (x1 - x0) * w):round((u1 - x0) / (x1 - x0) * w)], 1)[:, None]; u = np.clip((x - 166) / 182, 0, 1)[..., None]; e = (nd.gaussian_filter1d(row(150, 162), 2, axis=0) * (1 - u) + nd.gaussian_filter1d(row(346, 358), 2, axis=0) * u) * (1 + .012 * noise(w, h, 1.1, 3))[..., None]; m = (step(168, 184, x) * (1 - step(338, 350, x)) * step(FOOT_ - .4, FOOT_ + 1, y))[..., None]; a = (a * (1 - m) + e * m).astype(np.float32)
    # each stuff in one tone: the blue top, the pale band, the pale foot
    I = lambda *pts: inside(w, h, CUTS['dash'], pts); up = I((28, 40), (971, 40), (971, 127), (880, 129), (862, 141), (845, 144.6), (150, 144.6), (135, 141), (110, 130.5), (28, 129)); pod = I((374, 208), (624, 208), (606, 262), (586, 286), (592, 330), (408, 330), (414, 286), (394, 262))
    band = I((28, 173.8), (108, 173.8), (150, 167), (845, 167), (890, 173.8), (971, 173.8), (971, 210.5), (28, 210.5)); low = I((28, 211.5), (971, 211.5), (971, 330), (28, 330)) * (1 - pod) * lit(a, .10)
    a = like(level(a, up, 70, .85), up, NAVY * 1.22); a = like(level(a, band * lit(a, .3), 60, .45), band * lit(a, .3), PAD_); a = like(level(a, low, 60, .8), low, PLASTIC * .96)
    k = step(.5, 1, nd.gaussian_filter(I(*outline), 2.0))[..., None]; v = step(140, 170, y)[..., None]; return (a * k + (NAVY * .8 * (1 - v) + PLASTIC * .5 * v) * (1 - k)).astype(np.float32)


def displays(w, h):
    """its two displays: the tablet (421 of 848 wide), the driver's (the upper right)"""
    K = 4; q = w * K / 848; y, x = np.mgrid[0:h * K, 0:w * K].astype(np.float32); x /= q; y /= q; a = np.zeros((h * K, w * K, 3), np.float32) + hexc('#07090c'); glow = lambda cx, cy, rx, ry: np.exp(-((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2)[..., None]
    left = ((x < 412) & (x > 9) & (y > 9) & (y < 223))[..., None]; ox = 427; right = ((x > ox + 9) & (x < ox + 412) & (y > 8) & (y < 167))[..., None]
    a = np.where(left, hexc('#10202a') + hexc('#2f6f86') * .75 * glow(170, 40, 190, 90) + hexc('#7fb6bf') * .30 * np.exp(-((y - 175 + .35 * x - 26 * np.sin(x / 62)) / 26) ** 2)[..., None], a); a = np.where(right, hexc('#0a121d') + hexc('#2c5f9a') * .8 * glow(ox + 210, 78, 120, 62), a)
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im); P = lambda pts: [(u * q, v * q) for u, v in pts]; T = lambda u, v, t, n, c='#f1f4f6', an='mm': d.text((u * q, v * q), t, font=_face(n * q), fill=c, anchor=an); R = lambda u0, v0, u1, v1, r, c: d.rounded_rectangle([u0 * q, v0 * q, u1 * q, v1 * q], r * q, fill=c); L = lambda pts, c, wd: d.line(P(pts), fill=c, width=round(wd * q), joint='curve'); blue, dim, card = '#7cc4ff', '#a9b6c0', '#16252f'
    # the tablet: a rail of buttons, the way, what is playing, the air
    R(9, 9, 52, 223, 4, '#0c151b')
    for i, v in enumerate((38, 80, 122, 164, 206)): R(21, v - 9, 40, v + 9, 5, '#2f7fd0' if i == 0 else '#24343f'); R(27, v - 3, 34, v + 3, 2, '#e9eef1')
    T(70, 26, '07:45', 17, an='lm'); T(398, 26, '29°', 17, an='rm'); R(66, 44, 238, 178, 9, card)
    for s in ([(66, 96), (238, 84)], [(66, 150), (238, 156)], [(110, 44), (120, 178)], [(190, 44), (182, 178)]): L(s, '#31444f', 6)
    L([(119, 170), (114, 92), (187, 88), (190, 56)], '#3f9bf0', 6); d.polygon(P([(118, 152), (111, 170), (118, 165), (125, 170)]), fill='#ffffff'); R(74, 51, 152, 74, 5, '#0c151b'); T(113, 62.5, '4.2 km', 14)
    R(248, 44, 402, 106, 9, card); R(256, 52, 302, 98, 6, '#3a7fa0'); d.ellipse([(268) * q, 64 * q, 290 * q, 86 * q], fill='#d9e8ee'); T(312, 65, 'Morning', 14, an='lm'); T(312, 84, '97.3 FM', 12, dim, 'lm')
    R(248, 116, 402, 178, 9, card); T(260, 134, 'Hybrid', 12, dim, 'lm'); T(260, 157, '4.1 L/100', 17, an='lm'); [R(360 + 9 * i, 164 - 7 * i - 4, 366 + 9 * i, 168, 1, blue if i < 3 else '#35505f') for i in range(4)]
    R(66, 188, 402, 217, 9, '#0c151b'); T(96, 202.5, '22°', 17); T(372, 202.5, '22°', 17); [R(182 + 22 * i, 199, 198 + 22 * i, 206, 2, blue if i < 3 else '#2c3d48') for i in range(5)]
    # before the driver: what the motor gives, the speed, the way ahead between them
    for cx, a0, part, c in ((ox + 88, 140, .32, '#58d3a2'), (ox + 333, 140, .02, blue)):
        b = [(cx - 56) * q, (76 - 56) * q, (cx + 56) * q, (76 + 56) * q]; d.arc(b, a0, a0 + 260, fill='#25384a', width=round(8 * q)); d.arc(b, a0, a0 + 260 * part, fill=c, width=round(8 * q))
    T(ox + 88, 70, '18', 34); T(ox + 88, 95, '% power', 12, dim); T(ox + 333, 70, '0', 38); T(ox + 333, 95, 'km/h', 12, dim); T(ox + 210, 24, '07:45', 15); T(ox + 210, 46, 'D', 21, blue)
    d.polygon(P([(ox + 198, 62), (ox + 222, 62), (ox + 252, 150), (ox + 168, 150)]), fill='#1a2a3a'); L([(ox + 198, 62), (ox + 168, 150)], '#dfe8ee', 2.4); L([(ox + 222, 62), (ox + 252, 150)], '#dfe8ee', 2.4); R(ox + 199, 78, ox + 221, 94, 4, '#cfd8dd'); R(ox + 202, 73, ox + 218, 84, 3, '#879aa6'); R(ox + 200.5, 88, ox + 205, 91, 1, '#e0453a'); R(ox + 215, 88, ox + 219.5, 91, 1, '#e0453a')
    T(ox + 24, 154, '640 km', 13, an='lm'); T(ox + 397, 154, '18 204 km', 13, dim, 'rm'); return np.asarray(im.resize((w, h), Image.LANCZOS), np.float32) / 255


def _face(n): f = ImageFont.truetype(f'{ROOT}/pipeline/cache/fonts/PlusJakartaSans-VariableFont_wght.ttf', round(n)); f.set_variation_by_axes([700]); return f


def console(_):
    # its cups and its gear buttons at their own size; the arm rest, plain leather, takes what is left of the length
    w, h = SIZES['console']; a = clean(cut('S3-dash', CUTS['console'], w, h)); v = (np.arange(h) + .5) / h; y = np.interp(v, [0, .20, .485, .58, .62, 1], [392, 490, 621, 665, 681, 747]); i = np.clip((y - 392) / 356 * h - .5, 0, h - 1.001); j = i.astype(int); a = a[j] * (1 - (i - j))[:, None, None] + a[j + 1] * (i - j)[:, None, None]
    m = (step(.60, .64, v)[:, None] * np.ones((1, w))) * lit(a, .12); return like(level(a.astype(np.float32), m, 40, .8), m, NAVY * 1.05)


def bench(_):
    # its head rests are parts of their own, the lids by them go: the cloth under them turned up over them
    w, h = SIZES['bench']; a = clean(cut('S3-seats', CUTS['bench'], w, h)); row, col = (lambda y: round((y - 403.5) / 155.5 * h)), (lambda x: round((x - 584.6) / 330.8 * w)); i0, i1 = col(717), col(783)
    k = row(414.5); a[:k] = a[k:2 * k][::-1]; k = row(424.5); a[:k, i0:i1] = a[k:2 * k, i0:i1][::-1]; return tone(both(a), 60, .6)


def cushions(_): w, h = SIZES['benchpad']; return tone(both(clean(cut('S3-seats', CUTS['benchpad'], w, h))), 40, .6)


def pad(_):
    w, h = SIZES['pad']; t = int(h * .74); a = both(clean(cut('S3-seats', CUTS['pad'], w, t))); b = both(clean(cut('S3-seats', CUTS['padfront'], w, h - t))); return np.concatenate([tone(a), tone(b)], 0).astype(np.float32)


def seat(_):
    # (the shade in the fold over the cushion is as blue as the leather: the middle is cloth all the way down)
    w, h = SIZES['seat']; a = both(clean(cut('S3-seats', CUTS['seat'], w, h))); a = capped(a); g = inside(w, h, CUTS['seat'], [(212, 200), (288, 200), (288, 224), (283, 240), (217, 240), (212, 224)]); q = plain(tone(a), .045); c = lum(like(level(a, g, 40, .7), g, GREY))[..., None] * GREY / lum(GREY[None, None])[0, 0]; g = (g * step(200, 218, 80.5 + (np.mgrid[0:h, 0:w][0] + .5) / h * 152.5))[..., None]; return (q * (1 - g) + c * g).astype(np.float32)


def plain(a, v):
    """over the top of a thing no line is drawn: the front's and the back's would not meet there"""
    h, w = a.shape[:2]; m = 1 - step(v * .75, v * 1.5, (np.arange(h) + .5) / h); return outside(a, np.repeat((m < .5)[:, None], w, 1).astype(np.float32), .012) * m[:, None, None] + a * (1 - m[:, None, None])


def head(_): w, h = SIZES['head']; a, b = (both(clean(cut('S3-seats', CUTS[n], w // 2, h)), True) for n in ('head', 'headback')); return np.concatenate([plain(like(level(q, lit(q, .05), 40, .6), lit(q, .05), NAVY), .10) for q in (a, b)], 1).astype(np.float32)


def back(a):
    # the grey cloth comes over its top to a stitched seam, as in the cabin's own picture
    a = tone(both(a), 45, .75); h, w = a.shape[:2]; x, y = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h * h / w); line = .075 + .10 * np.abs(2 * x - 1) ** 3; k = (1 - step(line - .004, line + .004, y))[..., None]; a = a * (1 - k) + knit(GREY, w, h, .02) * k
    a = a * (1 - .45 * np.exp(-((y - line) / .006) ** 2))[..., None]; st = np.exp(-((y - line - .016) / .0035) ** 2) * (np.sin(x * w * .9) > -.2); return (a * (1 - .55 * st[..., None]) + hexc('#9aa0a8') * .55 * st[..., None]).astype(np.float32)


def side(a):
    h, w = a.shape[:2]; k = np.ones((h, w), np.float32); k[:, round(.965 * w):] = 0; a = outside(a, k, .012, 0, 2); a = tone(a, 60, .5)
    # its grey cloth laid clean, over the shoulder as far as the back's seam and down the front of it
    over = area(w, h, [(-.1, -.1), (1.1, -.1), (1.1, .052), (.85, .058), (.66, .095), (.50, .165), (.37, .27), (.30, .335), (.22, .36), (.17, .44), (.145, .62), (.10, .80), (.02, .92), (-.1, .95)]); over = (blur(over, 7) > .5).astype(np.float32); k = blur(over, .7)[..., None]; line = np.exp(-(nd.distance_transform_edt(over < .5) / 1.6) ** 2)[..., None] * (1 - k); d = nd.distance_transform_edt(over < .5); st = (np.exp(-((d - 5) / 1.0) ** 2) * (np.sin((np.mgrid[0:h, 0:w].sum(0)) * .9) > -.2) * (1 - step(.45, .6, np.mgrid[0:h, 0:w][1] / w)))[..., None]
    a = a * (1 - .5 * line); a = a * (1 - .5 * st) + hexc('#9aa0a8') * .5 * st; return (a * (1 - k) + GREY * (1 + .05 * noise(w, h, 1.1, 7) * step(.05, .3, np.mgrid[0:h, 0:w][0] / h))[..., None] * k).astype(np.float32)


def valance(a): h, w = a.shape[:2]; return outside(a, 1 - area(w, h, [(-.1, .2), (0, .38), (.035, .62), (.075, .85), (.14, 1.1), (-.1, 1.1)]), .012, 7, 3)


PLATE = [(130, 545), (150, 537.5), (172, 534.5), (200, 530), (214, 520), (230, 513), (264.5, 511), (302, 513), (318, 520), (332.5, 531), (360, 534.5), (381, 537.5), (401, 546), (401.5, 576), (393, 580.5), (336.5, 597), (323, 610), (315, 628), (299.5, 679), (288, 692), (264.5, 696), (243, 692), (231.5, 679), (216, 628), (208, 610), (194.5, 597), (138, 580.5), (129.5, 576)]
def hub(_): w, h = SIZES['hub']; b = CUTS['hub']; a = cut('S3-dash', b, w, h); hole = inside(w, h, b, [(237, 636.5), (296, 636.5), (285, 675), (247.5, 675)]); k = blur(inside(w, h, b, PLATE) * (1 - hole), .6)[..., None]; return (a * k + hexc('#15171a') * (1 - k)).astype(np.float32)      # (what shows between the spokes: plain dark)


def door(_):
    w, h = SIZES['door']; a = cut('S3-door', CUTS['door'], w, h); edge = [(272, 261), (276, 261.5), (450, 269), (600, 275.5), (702, 279.5), (764, 283.5), (767, 312), (775, 330), (775, 361), (772, 500), (769, 560), (753, 592), (700, 617), (430, 619.5), (383, 601), (343, 566), (323, 516), (305, 420), (292, 341), (283, 338)]
    q = CUTS['door']; X, Y = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); mix4 = lambda k: (q[0][k] * (1 - X) + q[1][k] * X) * (1 - Y) + (q[3][k] * (1 - X) + q[2][k] * X) * Y; im = Image.new('L', (2200, 3000)); ImageDraw.Draw(im).polygon([((x - 250) * 3.8, (y - 250) * 7.22) for x, y in edge], fill=255); keep = nd.map_coordinates(np.asarray(im, np.float32) / 255, [(mix4(1) - 250) * 7.22, (mix4(0) - 250) * 3.8], order=1, mode='nearest')
    n = navy(a) * lit(a, .07); g = step(.035, .06, bluish(a, 2.5)) * (1 - navy(a)) * lit(a, .15); p = (1 - step(.01, .035, bluish(a, 2.5))) * lit(a, .15)
    a = like(level(a, n, 50, .5), n, NAVY * 1.05); a = like(a, g, GREY); a = like(level(a, p, 70, .5), p, PLASTIC * 1.04); v = step(.42, .50, Y)[..., None]; return (outside(a, keep, .012, 3, .8) * (1 - v) + outside(a, keep, .012, 6, 9) * v).astype(np.float32)


def bay(t):
    # the cowl and the bulkhead; the wings, the towers; the cover over the engine, its inlet pipes; the inverter, its cables; the air box and its hose; the battery, the fuses; the bottles; the panel across the front
    t.box([(100, 40), (940, 40), (930, 135), (110, 135)], 262); t.box([(70, 150), (225, 140), (232, 235), (80, 275)], 196, paint=True); t.box([(775, 140), (935, 150), (930, 235), (785, 235)], 196, paint=True); t.box([(-5, 160), (45, 170), (40, 430), (-5, 430)], 226, paint=True); t.box([(965, 170), (1005, 160), (1005, 430), (965, 430)], 226, paint=True)
    for x in (150, 852): t.disc(x, 167, 30, 214)
    t.box([(245, 215), (505, 215), (515, 235), (515, 335), (480, 342), (440, 340), (240, 340), (238, 260)], 236, soft=3); t.disc(300, 300, 22, 240, 3); t.box([(290, 345), (450, 345), (430, 440), (430, 492), (330, 492), (300, 440)], 186, 130); t.box([(130, 320), (205, 318), (215, 420), (140, 420)], 176); t.box([(245, 435), (320, 435), (325, 515), (250, 515)], 176, soft=4)
    t.box([(592, 205), (715, 200), (735, 262), (738, 370), (610, 378), (592, 330)], 244); t.box([(435, 380), (540, 380), (540, 485), (435, 485)], 214); t.tube([(545, 432), (590, 440), (640, 455), (690, 490)], 27, 205, 208, 206, 200); t.box([(612, 505), (735, 500), (740, 600), (610, 595)], 214)
    t.box([(700, 398), (845, 372), (895, 450), (890, 500), (765, 520)], 210); t.box([(822, 240), (930, 245), (942, 360), (850, 368), (822, 320)], 226); t.box([(780, 215), (802, 225), (805, 310), (785, 310)], 222)
    t.box([(110, 440), (170, 432), (215, 490), (210, 530), (160, 520)], 196); t.disc(140, 440, 21, 214, 5); t.box([(228, 175), (290, 175), (300, 205), (240, 215)], 210); t.disc(250, 167, 22, 226, 4); t.disc(38, 188, 17, 232, 4)
    t.tube([(532, 168), (580, 160), (612, 162), (628, 190)], 9, 226, 234, 236, 244); t.tube([(668, 190), (675, 168), (710, 168), (745, 205), (764, 280), (752, 340), (715, 392), (660, 440)], 9, 244, 236, 236, 236, 234, 224, 212, 200); t.tube([(690, 370), (688, 400), (655, 440)], 11, 226, 216, 200)
    t.tube([(75, 420), (78, 320), (95, 252), (160, 268), (205, 215), (232, 225)], 6, 190, 205, 214, 214, 220, 214); t.tube([(168, 290), (170, 380), (200, 460), (232, 520)], 11, 208, 200, 190, 184); t.tube([(100, 455), (190, 512), (330, 535), (420, 528)], 7, 196, 196, 196, 196); t.tube([(505, 170), (555, 210), (560, 300), (575, 370), (640, 400)], 11, 210, 214, 206, 200, 190)
    t.disc(347, 535, 18, 224, 5); t.box([(265, 548), (610, 548), (610, 575), (265, 575)], 214); t.box([(240, 575), (820, 575), (830, 640), (230, 640)], 226)


def paint():
    w, h = SIZES['dash']; F = lambda y: ((y - 56) / 266 - FACE) / (1 - FACE); U = lambda x: (x - 28) / 943; strip = area(w, h, [(U(120), F(133)), (U(150), F(146)), (U(845), F(146)), (U(868), F(133)), (U(966), F(133)), (U(966), F(171)), (U(860), F(171)), (U(840), F(165)), (U(150), F(165)), (U(115), F(171)), (U(34), F(171)), (U(34), F(133))]); pod = area(w, h, [(U(385), F(212)), (U(617), F(212)), (U(598), F(265)), (U(580), F(280)), (U(420), F(280)), (U(400), F(265))])
    fabric = [(navy, .58, VINYL)]; plain = lambda n: [(np.ones(SIZES[n][::-1]), .58, VINYL)]
    s = car('S3', CUTS, plastic=(.64, FINE), cloth=(.93, CLOTH), form=lambda p: (p.slats(p.far(.5, 40, 560, 8, 8), 15, 0), *[p.slats(p.far(u, 330, 60, 20, 8, k * -.35), 13, k * .5) for u, k in ((.085, 1), (.915, -1))]), blocks=bay, bay=((60, 60), (940, 60), (940, 640), (60, 640)), face=FACE, tone=(0, .02), sil=.95,
        bare=lambda a: step(.18, .30, bluish(a, 1.2)) * (1 - step(.62, .80, bluish(a, 1.2))) * step(.10, .16, blur(lum(a), 1)),
        rules={'*seat': fabric, 'back': plain('back'), 'side': fabric, 'padside': plain('padside'), 'head': plain('head'), 'dash': [(strip, .4, NONE), (pod, .4, NONE)], 'console': [(area(*SIZES['console'], [(0, .58), (1, .58), (1, 1), (0, 1)]), .58, VINYL)], 'door': [(navy, .6, VINYL), (lambda a: step(.035, .06, bluish(a, 2.5)) * (1 - navy(a)) * lit(a, .15), .93, CLOTH)]},
        fix=dict(dash=dash, console=console, seat=seat, back=back, side=side, valance=valance, padside=lambda a: like(level(a, lit(a, .06), 40, .6), lit(a, .06), NAVY), pad=pad, bench=bench, benchpad=cushions, head=head, hub=hub, door=door), swatch=cells('#34383e', '#686b70', '#8d8c88', '#9ea2a5', '#212428', '#303236'))
    w, h = SIZES['screens']; s.put('screens', displays(w, h), .16, NONE, h=np.zeros((h, w)))
    for n in ('visor', 'lamp'):
        x, y, w, h = s.at(n); q = np.s_[y:y + h, x:x + w]; m = lit(s.rgb[q], .3); s.rgb[q] = like(s.rgb[q], m, CEIL * 1.05)
    # the ceiling as dark as in its own picture
    x, y, w, h = s.at('roof'); q = np.s_[y:y + h, x:x + w]; s.rgb[q] = like(s.rgb[q], np.ones((h, w), np.float32), CEIL); return s
