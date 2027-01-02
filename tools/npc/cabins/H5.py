"""Shift's sheet, cut out of its own pictures (recipe.py). Nearly all of it is as pale as the wall it was drawn before, so its outlines are said here instead of looked for. Its front seats are one piece with
their head rest: `node tools/npc/seats.mjs H5 --own=420,160,70 --other=210,84,60 --light=54,18,16`, and `pipeline/.venv/bin/python tools/npc/cabins/H5.py` after it draws them up to their height (H2.py)."""
import os, sys
sys.path[:0] = [p for p in (os.path.dirname(os.path.abspath(__file__)), os.path.dirname(os.path.dirname(os.path.abspath(__file__)))) if p not in sys.path]
from recipe import *

FACE, TALL = .085, 1.32
SIZES = {**{k: v for k, v in CAR.items() if k != 'console'}, 'dash': (2048, 460), 'screens': (640, 232), 'phone': (88, 208), 'door': (736, 480), 'hub': (576, 272), 'seat': (400, 568), 'side': (232, 544), 'back': (384, 600), 'bench': (640, 296), 'benchpad': (560, 200), 'roof': (304, 336), 'floor': (192, 192), 'visor': (304, 120), 'pad': (376, 336)}
CUTS = dict(
    seat=[(169.3, 17), (330.7, 248)], pad=[(169.5, 176), (330.5, 240)], padfront=[(170.5, 250.5), (329.5, 290.5)], back=[(164.6, 351.5), (335.4, 619)], head=[(615.5, 377.5), (681, 431)], headback=[(615.5, 377.5), (681, 431)],
    side=[(18.5, 667, 651), (24, 674.6, 646), (30, 676.8, 643.7), (40, 678.2, 641.5), (50, 678.6, 639.7), (60, 678.3, 638.2), (70, 677.2, 637), (80, 674.6, 636.5), (90, 668.4, 636.3), (100, 669.5, 635.7), (110, 676, 635.5), (120, 682, 635.3), (130, 687, 635.6), (140, 690.3, 637.4), (150, 693, 642), (160, 703, 646.6), (170, 710, 651), (180, 715.3, 655), (190, 720, 658.5), (200, 724, 661.6), (210, 728, 664.6), (220, 730.6, 667), (230, 730.8, 668.8), (240, 729, 670.4), (247, 726.6, 671)],
    padside=[(727, 268.6, 273.4), (740, 264.4, 279), (760, 258, 277.6), (780, 251.8, 275), (800, 247, 272.6), (820, 245.8, 271.6), (840, 248.4, 274.4), (852, 250.6, 278), (859, 254.6, 284), (864.5, 262, 280)],
    valance=[(677, 270, 288), (684, 261, 303), (690, 257.5, 311), (697, 256.6, 315.6), (710, 260.6, 315.6), (722, 268, 315.4), (737, 280.6, 315), (760, 278.8, 314.6), (800, 274.4, 314), (820, 273.4, 313.4), (840, 276.6, 310), (850, 279, 306), (854.6, 282, 298)],
    bench=[(567.6, 412.5), (932.4, 578.5)], benchpad=[(556, 581), (944, 623)],
    dash=[(22, 80), (978, 314)], wheel=(250, 562.8), tube=11.5, hub=[(108, 520), (392, 652)], badge=(250, 575),
    door=[(283, 276), (755, 288.5), (755, 604), (312, 604)], roof=[(400, 300), (600, 600)], visor=[(272, 113.5), (392, 100), (392, 161), (272, 169)], lamp=[(462, 88.5), (538.5, 88.5), (538.5, 141), (462, 141)], phone=[(357.4, 144.6), (386.6, 217)],
    floor=[(330, 525), (670, 595)], rear=[(330, 525), (670, 595)])
yellow = lambda a: step(.45, .62, (a[..., 0] - a[..., 2]) / (lum(a) + .02)) * step(.15, .25, lum(a)); pale = lambda a: step(.40, .52, blur(lum(a), .8)) * (1 - yellow(a))
LIGHT, DARK, CEIL = hexc('#a7a8a6'), hexc('#3f4145'), hexc('#7c7a75')
# how the dash's lines run across it: the pad's top edge, the slot's top and foot, the chrome's foot
ACROSS = [60, 100, 150, 200, 250, 310, 350, 400, 500, 600, 650, 700, 750, 800, 850, 900, 940]
LINES = [[145, 132.8, 129.2, 127, 125, 123.2, 122.4, 121.9, 121.6, 121.7, 122.3, 123.5, 124.9, 126.9, 129.2, 133, 145], [171.5, 173.1, 173.6, 173.8, 174, 174, 174, 174, 174, 174, 174, 174, 173.7, 173.5, 173.3, 172.7, 171.5],
         [196.5, 198, 198.5, 199, 199.5, 199.7, 200, 200, 200, 200, 199.8, 199.4, 198.9, 198.4, 197.8, 197.3, 196], [228.6, 230.3, 232.2, 233.6, 234.6, 235.6, 236.7, 237.3, 238, 237.6, 237.3, 236.4, 235.3, 233.8, 232.1, 230.1, 228.2]]
EDGE = [(86, 128), (88, 118), (100, 100), (900, 100), (912, 118), (914, 128), (930, 135), (946, 144), (959, 158), (969, 178), (973.5, 200), (973, 213), (966, 224), (963, 240), (945, 262), (924, 284), (898, 302), (882, 306), (640, 314), (372, 313.5), (105, 307.5), (90, 300), (60, 272), (36, 242), (33.5, 226), (26, 214), (25.5, 200), (30, 178), (40, 158), (54, 144), (70, 135)]


def outside(a, keep, grain=.012, grow=3, soft=5):
    """what is past a panel's edge (`keep`: 1 on it): the nearest of the panel, out of focus"""
    o = keep < .5; i = nd.distance_transform_edt(nd.binary_dilation(o, iterations=grow), return_distances=False, return_indices=True); f = blur(a[i[0], i[1]], soft); h, w = o.shape; return np.where(o[..., None], f * (1 + grain * noise(w, h, .6, 4))[..., None], a).astype(np.float32)


def inside(w, h, box, pts): (x0, y0), (x1, y1) = box; return area(w, h, [((x - x0) / (x1 - x0), (y - y0) / (y1 - y0)) for x, y in pts])
def both(a, right=False): w = a.shape[1]; k = w // 2; b = a[:, w - k:] if right else a[:, :k]; o = a.copy(); o[:, :k] = b[:, ::-1] if right else b; o[:, w - k:] = b if right else b[:, ::-1]; return o
def mine(n, q=None, to=None): w, h = to or SIZES[n]; return clean(cut('H5-seats', q or CUTS[n], w, h), 3, .79, .06)
def beyond(a, raw, grow=2):
    # (past a seat's outline is its dark side, never the piping's yellow run out)
    l = lum(raw); wall = (blur(l, .8) > .79) & (np.ptp(blur(raw, .8), -1) < .06); lab, n = nd.label(wall); e = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])); m = nd.binary_dilation(np.isin(lab, e[e > 0]), iterations=grow); m = blur(m.astype(np.float32), .7)[..., None]
    return (a * (1 - m) + DARK * (1 + .03 * noise(a.shape[1], a.shape[0], .8, 6))[..., None] * m).astype(np.float32)
def shell(n):
    # (the piping along the outline is the side's: here too it would be there twice)
    w, h = SIZES[n]; raw = cut('H5-seats', CUTS[n], w, h); a = mine(n); w3 = blur(raw, .7); y = nd.binary_dilation((w3[..., 0] - w3[..., 2]) / (lum(w3) + .02) > .17, iterations=4); y[round(h * (.565 if n == 'seat' else 1)):] = False
    if n == 'seat': i = nd.distance_transform_edt(y | (lum(blur(raw, .8)) > .79) | (lum(blur(raw, .8)) < .5), return_distances=False, return_indices=True); a = np.where(y[..., None], blur(a[i[0], i[1]], 1.5), a)
    a = both(beyond(a.astype(np.float32), raw))
    if n == 'back':
        # (its pale shell, whole; round it nothing but the dark side)
        m = blur(lum(a), 1) > .40; m[:round(.012 * h)] = False; lab, _ = nd.label(m); m = nd.binary_fill_holes(lab == lab[round(.3 * h), w // 2]) if lab[round(.3 * h), w // 2] else nd.binary_fill_holes(lab == np.bincount(lab[lab > 0]).argmax())
        m = nd.binary_closing(np.pad(m, 20), iterations=9)[20:-20, 20:-20]; m = nd.binary_opening(m, iterations=6); i = nd.distance_transform_edt(~nd.binary_erosion(m, iterations=2), return_distances=False, return_indices=True); d = nd.distance_transform_edt(~m); k = blur(m.astype(np.float32), 1.0)[..., None]
        a = a[i[0], i[1]] * k + DARK * (.55 + .45 * step(0, 7, d) + .03 * noise(w, h, .8, 6))[..., None] * (1 - k)
    return a.astype(np.float32)


def tone(a, k=1.0):
    """its light cloth and its dark one the same in every picture"""
    # (told by what has no colour: the yellow line's own light on the cloth beside it does not count)
    l = lum(a)[..., None]; a = (l + (a - l) * np.maximum(step(.26, .46, (a[..., 0] - a[..., 2]) / (l[..., 0] + .02)), a[..., 2] > a[..., 0])[..., None]).astype(np.float32); grey = np.ptp(blur(a, 1), -1) < .07; l = blur(lum(a), .8); p = pale(a)
    for m, c in ((p, LIGHT * k), ((1 - step(.40, .52, l)) * (1 - yellow(a)) * step(.1, .16, l), DARK)):
        q = grey & (m > .5)
        if q.sum() > 200: a = np.clip(a * (1 + (c / (a[q].mean(0) + 1e-3) - 1) * blur(m.astype(np.float32), 1.2)[..., None]), 0, 1).astype(np.float32)
    return a


def level(a, m, over, k=.8):
    """the picture's own shade out of one cloth (`m`), as far as `over` px see it"""
    m = m.astype(np.float32); l = lum(a); g = lambda q: nd.gaussian_filter(q, over, mode='nearest'); near = g(l * m) / (g(m) + 1e-3); mid = (l * m).sum() / (m.sum() + 1e-3); return np.clip(a * (1 - m + m * (mid / (near + .02)) ** k)[..., None], 0, 1).astype(np.float32)


def dash(a):
    """from the picture anew: its middle is one stretch of it, clear of the screens, the phone, the column and the sun's patches, laid along the lines the dash really has; its right end is its left one turned over"""
    p = pic('H5-dash'); k = p.shape[1] / 1000; h, w = a.shape[:2]; x, y = np.meshgrid(22 + (np.arange(w) + .5) / w * 956, 80 + (np.arange(h) + .5) / h * 234); at = lambda X, Y: np.stack([nd.map_coordinates(p[..., c], [Y * k - .5, X * k - .5], order=1, mode='nearest') for c in range(3)], -1)
    line = lambda X: [np.full_like(X, 96.0), *[np.interp(X, ACROSS, l) for l in LINES], np.full_like(X, 246.0)]
    t = (x - 150) % 220; X = 614 + np.where(t < 110, t, 220 - t); d, s = line(x), line(X); Y = y.copy()
    for j in range(5): f = (y - d[j]) / (d[j + 1] - d[j]); Y = np.where((f >= 0) & (f < 1), s[j] + f * (s[j + 1] - s[j]), Y)
    mid = at(X, Y); flat = np.median(mid[:, round(.14 * w):round(.86 * w)], 1, keepdims=True); mid = mid * np.clip((flat + .02) / (nd.gaussian_filter1d(blur(mid, 1), 24, axis=1, mode='nearest') + .02), .6, 1.6); xe = np.where(x > 500, 1000 - x, x); end = at(xe, y)
    # (the end's light brought to the middle's, line by line)
    soft = nd.gaussian_filter1d(blur(end, 1), 14, axis=1, mode='nearest'); white = step(.35, .5, lum(soft)) * step(.35, .5, lum(blur(end, 1))) * step(98, 100, y) * (1 - step(226, 229, y)); shelf = (y < np.interp(xe, ACROSS, LINES[0]))[..., None]; c = np.where(shelf, np.median(flat[(y[:, 0] > 103) & (y[:, 0] < 114)], (0, 1)), np.median(flat[(y[:, 0] > 135) & (y[:, 0] < 150)], (0, 1))); end = end * (1 + (np.clip(c / (soft + .02), .6, 1.5) - 1) * .85 * white[..., None])
    m = (step(146, 156, x) * (1 - step(844, 854, x)))[..., None]; upper = end * (1 - m) + mid * m
    # below the chrome: the picture's own, but for the column and what hangs in its shade
    foot = at(x, y); col = np.stack([np.interp(y[:, 0], np.linspace(80, 316, 300), nd.gaussian_filter1d(np.median(at(*np.meshgrid(np.linspace(613, 625, 12), np.linspace(80, 316, 300)))[..., c], 1), 1)) for c in range(3)], -1); q = (step(58, 70, x) * (1 - step(374, 384, x)))[..., None]; foot = foot * (1 - q) + col[:, None] * (1 + .04 * noise(w, h, 1.2, 8))[..., None] * q
    c = np.interp(x, ACROSS, LINES[3]); v = step(-.4, .8, y - c)[..., None]; a = upper * (1 - v) * .84 + foot * v
    k = inside(w, h, CUTS['dash'], EDGE); k = step(.5, 1, nd.gaussian_filter(k, 2.5))[..., None]; v = step(-1, 2, y - c)[..., None]; return (a * k + (hexc('#77797c') * (1 - v) + hexc('#141517') * v) * (1 - k)).astype(np.float32)      # (past its ends: plain, as its edge is in the shade of the door)


def aurora(w, h, k=1.0, turn=0.0):
    """the picture on its screens: two hills of light, a warm one and a cool one, in the dark"""
    x, y = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); ridge = .60 + .16 * np.sin(4.4 * x + turn) - .10 * x; g = np.exp(-np.maximum(y - ridge, 0) / .16) * step(-.012, .006, y - ridge) + .35 * np.exp(-np.maximum(ridge - y, 0) / .10) * (y < ridge)
    r2 = .78 - .22 * np.sin(3.1 * x + .6 + turn); g2 = np.exp(-np.maximum(y - r2, 0) / .12) * step(-.012, .006, y - r2); warm, cool, back = hexc('#e8925a'), hexc('#3fb7ae'), hexc('#10161c'); mix_ = np.clip(1.25 - 1.5 * x, 0, 1)[..., None] if turn else np.clip(1.5 * x - .25, 0, 1)[..., None]
    return np.clip(back + (cool * (1 - mix_) + warm * mix_) * (g * .62)[..., None] * k + (warm * (1 - mix_) + cool * mix_) * (g2 * .34)[..., None] * k, 0, 1)


def displays(w, h):
    """its tablet (376 of 640 wide), the driver's screen (the upper right)"""
    K = 4; q = w * K / 640; im = Image.fromarray((np.zeros((h * K, w * K, 3)) + hexc('#0a0d10') * 255).astype(np.uint8)); T = lambda x, y, t, n, c='#f1f3f4', an='mm': d.text((x * q, y * q), t, font=_face(n * q), fill=c, anchor=an)
    P = lambda pts: [(x * q, y * q) for x, y in pts]; gold, dim = '#f0b92f', '#a3acb2'; R = lambda x0, y0, x1, y1, r, c: d.rounded_rectangle([x0 * q, y0 * q, x1 * q, y1 * q], r * q, fill=c)
    im.paste(Image.fromarray((aurora(round(360 * q), round(216 * q)) * 255).astype(np.uint8)), (round(8 * q), round(8 * q))); d = ImageDraw.Draw(im)
    # the tablet: the way, what is playing, its row of buttons
    T(22, 24, '14:20', 15, an='lm'); T(354, 24, '31°', 15, an='rm'); R(20, 42, 150, 176, 10, '#1a2127'); d = ImageDraw.Draw(im)
    for pts, c, wd in (([(20, 90), (150, 78)], '#39434b', 5), ([(52, 42), (60, 176)], '#39434b', 5), ([(112, 42), (104, 176)], '#39434b', 5), ([(20, 140), (150, 146)], '#39434b', 5)): d.line(P(pts), fill=c, width=round(wd * q))
    d.line(P([(59, 160), (55, 88), (110, 83), (113, 56)]), fill=gold, width=round(5 * q), joint='curve'); d.polygon(P([(59, 150), (53, 166), (59, 162), (65, 166)]), fill='#ffffff'); R(26, 48, 84, 68, 5, '#0a0d10'); T(55, 58, '350 m', 12)
    R(232, 42, 352, 108, 10, '#1a2127'); R(242, 52, 278, 88, 6, gold); d.ellipse([(251) * q, 61 * q, 269 * q, 79 * q], fill='#7a5c12'); T(286, 62, 'Highlife', 13, an='lm'); T(286, 79, '90.5 FM', 11, dim, 'lm'); R(242, 96, 342, 99, 1, '#3c464d'); R(242, 96, 300, 99, 1, gold)
    R(232, 116, 352, 176, 10, '#1a2127'); T(244, 134, 'Battery', 11, dim, 'lm'); T(244, 156, '78 %', 20, an='lm'); R(300, 140, 342, 160, 4, '#3c464d'); R(300, 140, 333, 160, 4, '#4fc3a1')
    R(8, 190, 368, 224, 0, '#0a0d10')
    for i, x in enumerate((48, 104, 160, 216, 272, 328)): d.ellipse([(x - 8) * q, 199 * q, (x + 8) * q, 215 * q], outline=gold if i == 2 else '#c4cbd0', width=round(2 * q)); d.ellipse([(x - 2.5) * q, 204.5 * q, (x + 2.5) * q, 209.5 * q], fill=gold if i == 2 else '#c4cbd0')
    # before the driver, right of it: the lane it is in, the speed, how far it goes
    ox = 380; im.paste(Image.fromarray((aurora(round(248 * q), round(114 * q), .55, 1.7) * 255).astype(np.uint8)), (round((ox + 6) * q), round(6 * q))); d = ImageDraw.Draw(im)
    d.polygon(P([(ox + 118, 44), (ox + 142, 44), (ox + 196, 120), (ox + 64, 120)]), fill='#20282e'); [d.line(P(s), fill='#e8ecee', width=round(2.4 * q)) for s in ([(ox + 118, 44), (ox + 64, 120)], [(ox + 142, 44), (ox + 196, 120)])]
    R(ox + 116, 60, ox + 144, 78, 5, '#d5dadd'); R(ox + 120, 55, ox + 140, 67, 4, '#8c979e'); R(ox + 118, 71, ox + 123, 74.5, 1, '#e0453a'); R(ox + 137, 71, ox + 142, 74.5, 1, '#e0453a')
    T(ox + 130, 24, '0', 36); T(ox + 164, 31, 'km/h', 11, dim); T(ox + 20, 22, '14:20', 13, an='lm'); T(ox + 240, 22, 'P', 18, gold, 'rm'); T(ox + 20, 56, '78 %', 16, an='lm'); T(ox + 20, 72, 'battery', 10.5, dim, 'lm'); T(ox + 240, 56, '312', 16, an='rm'); T(ox + 240, 72, 'km left', 10.5, dim, 'rm')
    return np.asarray(im.resize((w, h), Image.LANCZOS), np.float32) / 255


def phone(a):
    # who is to be fetched, and where
    h, w = a.shape[:2]; K = 4; im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((w * K, h * K)); d = ImageDraw.Draw(im); q = w * K / 88; P = lambda pts: [(x * q, y * q) for x, y in pts]; T = lambda x, y, t, n, c='#ffffff': d.text((x * q, y * q), t, font=_face(n * q), fill=c, anchor='mm')
    d.rectangle([0, 0, w * K, h * K], fill='#15181b'); d.rounded_rectangle([4 * q, 5 * q, 84 * q, 188 * q], 9 * q, fill='#27323a'); [d.line(P(s), fill='#4a5962', width=round(6 * q)) for s in ([(4, 60), (84, 50)], [(30, 5), (36, 128)], [(66, 5), (60, 128)], [(4, 100), (84, 106)])]; d.line(P([(35, 122), (32, 58), (63, 54), (65, 26)]), fill='#f0b92f', width=round(6 * q), joint='curve')
    d.ellipse([58 * q, 18 * q, 72 * q, 32 * q], fill='#ffffff'); d.rounded_rectangle([4 * q, 122 * q, 84 * q, 188 * q], 9 * q, fill='#f2f3f2'); T(44, 136, 'Pick up', 13, '#1b1e20'); T(44, 152, '4 min', 13, '#6b7278'); d.rounded_rectangle([11 * q, 162 * q, 77 * q, 181 * q], 6 * q, fill='#e5b52a'); T(44, 171.5, 'Go', 12, '#1b1e20'); return np.asarray(im.resize((w, h), Image.LANCZOS), np.float32) / 255


def _face(n): f = ImageFont.truetype(f'{ROOT}/pipeline/cache/fonts/PlusJakartaSans-VariableFont_wght.ttf', round(n)); f.set_variation_by_axes([700]); return f


def back(_):
    # its hard shell, evenly lit; what is on the little screen in it
    a = shell('back'); m = pale(a); a = level(tone(a), m, 26, .75); w, h = SIZES['back']; (x0, y0), (x1, y1) = CUTS['back']; X, Y = lambda x: round((x - x0) / (x1 - x0) * w), lambda y: round((y - y0) / (y1 - y0) * h)
    i, j, u, v = X(224.5), Y(425.5), X(275.5), Y(460.5); a[j:v, i:u] = aurora(u - i, v - j, .8, 1.7); return a.astype(np.float32)


def pad(_):
    # the cushion: the back's own channels, set as wide as they are along the cushion's front edge, the dark sides with their yellow line beside them
    w, h = SIZES['pad']; t = int(h * .74); a = both(cut('H5-seats', CUTS['pad'], w, t)); u = (np.arange(w) + .5) / w; px = 169.5 + np.interp(u, [0, .030, .112, .120, .162, .170, .5, .830, .838, .880, .888, .970, 1], [1.2, 5, 11.5, 14, 32.5, 34.5, 80.5, 126.5, 128.5, 147, 149.5, 156, 159.8]) ; i = np.clip((px - 169.5) / 161 * w - .5, 0, w - 1.001); j = i.astype(int); f = (i - j)[None, :, None]; a = a[:, j] * (1 - f) + a[:, j + 1] * f
    e = np.minimum(u, 1 - u); m = (1 - step(.096, .104, e))[None, :, None]; a = tone(a.astype(np.float32)) * (1 - m) + DARK * (1 + .05 * noise(w, t, .9, 5))[..., None] * m; d = np.abs(e[None] - (.052 - .034 * step(.80, 1.0, (np.arange(t) + .5) / t))[:, None]); a = a * (1 - .35 * np.exp(-(np.maximum(d - .009, 0) / .009) ** 2))[..., None]; m = (1 - step(.0065, .0105, d))[..., None]; a = a * (1 - m) + hexc('#c4962a') * (1.12 - .5 * (d / .010)[..., None] ** 2) * m      # (its piping, drawn: one line along each edge)
    b = both(clean(cut('H5-seats', CUTS['padfront'], w, h - t), 3, .79, .06)); return tone(np.concatenate([a, b], 0).astype(np.float32))


def padside(_):
    # (its piping lies along the cushion's own edge: under it is the dark side, all the way)
    a = tone(side('padside')); h, w = a.shape[:2]; y = blur(yellow(a), .7) > .25; o = a.copy(); r = np.array([np.nonzero(y[:, j])[0].max() if y[:, j].any() else 0 for j in range(w)], np.float32); r = nd.maximum_filter1d(nd.median_filter(r, 15, mode='nearest'), 9).astype(int) + 7
    for j in range(w): k = min(r[j], h // 2 - 1); o[:k, j] = a[np.minimum(k + (k - 1 - np.arange(k)) % max(h - k - 8, 1), h - 1), j]
    m = step(.45, .6, blur(lum(o), 1))[..., None]; return (o * (1 - m) + DARK * m).astype(np.float32)


def bench(_):
    # the picture's head rests, the lids beside them and the light along its top edge: the kit makes its own head rests
    w, h = SIZES['bench']; a = mine('bench'); u = np.abs((np.arange(w) + .5) / w - .5); m = step(.44, .455, u)[None, :, None]; a = both((a * (1 - m) + beyond(a, cut('H5-seats', CUTS['bench'], w, h)) * m).astype(np.float32))
    row = lambda y: round((y - 412.5) / 166 * h); col = lambda x: round((x - 567.6) / 364.8 * w)
    y0 = row(419.5); a[:y0] = a[y0:2 * y0][::-1] * (1 + (blur(a[y0:y0 + 3].mean(0, keepdims=True), 0) / (nd.gaussian_filter(a[y0:2 * y0][::-1], (2, 9, 0)) + .02) - 1) * .8)      # (its top edge, without the light on it and the lids)
    k = row(456) - row(443); g = a[row(443):row(443) + k]; g = np.clip(g / (nd.gaussian_filter(g, (3, 3, 0)) + .02), .9, 1.1); grain = np.concatenate([g[::-1], g] * 4, 0)[-row(443):]      # (its own weave, off the clear cloth just under)
    for x0, x1 in ((607, 689), (811, 893)):
        i0, i1, y1 = col(x0), col(x1), row(443); s = np.linspace(0, 1, i1 - i0)[None, :, None]; L, R = (np.median(nd.gaussian_filter1d(a[:y1], 2, axis=0)[:, q], 1)[:, None] for q in (np.s_[i0 - 8:i0], np.s_[i1:i1 + 8])); m = (step(0, 5, np.arange(i1 - i0)) * (1 - step(i1 - i0 - 6, i1 - i0 - 1, np.arange(i1 - i0))))[None, :, None] * (1 - step(y1 - 8, y1 - 1, np.arange(y1)))[:, None, None]
        a[:y1, i0:i1] = a[:y1, i0:i1] * (1 - m) + (L * (1 - s) + R * s) * grain[:y1, i0:i1] * m
    for x0, x1 in ((707, 725), (775, 793)): i0, i1, y1 = col(x0), col(x1), row(434); a[:y1, i0:i1] = a[y1:2 * y1, i0:i1][::-1]
    a = np.clip(a, 0, 1).astype(np.float32); a = level(a, pale(a), 26, .7)
    return tone(a)


def cushions(_):
    # seen low in the picture: each stuff laid on again at its own size; the buckles in the gaps go
    w, h = SIZES['benchpad']; a = both(clean(cut('H5-seats', CUTS['benchpad'], w, h), 3, .79, .06)); Q = lambda x, y: ((x - 556) / 388, (y - 581) / 42); a = outside(a, 1 - area(w, h, [Q(560, 570), Q(940, 570), Q(940, 588), Q(560, 588)]) * (1 - step(.30, .36, 0)) * area(w, h, [Q(690, 570), Q(810, 570), Q(810, 588), Q(690, 588)]), .01, 2, 2)
    r = noise(w, h * 2, 1.1, 3)[::2] * .014; a = (nd.gaussian_filter(a, (5, 1.0, 0), mode='nearest') * (1 + r)[..., None]).astype(np.float32); return tone(level(a, pale(a), 34, .85))


def head(_): w, h = SIZES['head']; a = both(clean(cut('H5-seats', CUTS['head'], w // 2, h), 3, .79, .06)); return tone(level(np.concatenate([a, a], 1), np.ones((h, w)), 30, .6))


PLATE = [(187, 541), (200, 531), (215, 526.5), (285, 526.5), (300, 531), (313, 541), (318, 539), (357, 545.5), (378, 546), (389, 560), (389, 582), (376, 594.5), (330, 604), (322, 606), (300, 636), (288, 644), (250, 648.5), (212, 644), (200, 636), (178, 606), (170, 604), (124, 594.5), (111, 582), (111, 560), (122, 546), (143, 545.5), (182, 539)]
PAD = [(215, 526.5), (285, 526.5), (300, 531), (313, 541), (318.5, 560), (317, 580), (310, 597), (297, 618), (285, 629), (250, 633.5), (215, 629), (203, 618), (190, 597), (183, 580), (181.5, 560), (187, 541), (200, 531)]


def hub(_): w, h = SIZES['hub']; a = outside(cut('H5-dash', CUTS['hub'], w, h), inside(w, h, CUTS['hub'], PLATE), 0); m = inside(w, h, CUTS['hub'], PAD); return like(a, m * (lum(a) > .4), LIGHT * 1.12)


def door(_):
    w, h = SIZES['door']; a = cut('H5-door', CUTS['door'], w, h); edge = [(270, 280.5), (400, 281.5), (500, 284.5), (704, 289), (752, 293), (762, 300), (762, 500), (755, 560), (735, 588), (690, 602), (420, 603), (385, 599), (352, 571), (332, 530), (320, 480), (313.5, 455), (308, 420), (299, 350), (296, 332), (290, 327), (286, 326), (270, 300)]
    q = CUTS['door']; X, Y = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); mix4 = lambda k: (q[0][k] * (1 - X) + q[1][k] * X) * (1 - Y) + (q[3][k] * (1 - X) + q[2][k] * X) * Y; im = Image.new('L', (2000, 2600)); ImageDraw.Draw(im).polygon([((x - 250) * 3.8, (y - 250) * 3.8 * 1.9) for x, y in edge], fill=255); keep = nd.map_coordinates(np.asarray(im, np.float32) / 255, [(mix4(1) - 250) * 7.22, (mix4(0) - 250) * 3.8], order=1, mode='nearest')
    a = outside(tone(a, 1.04), keep, .012, 3, .8)
    # its strap a little smaller and nearer the switches: the panels beside the back seat are laid with the door's rear third, and showed the half of it
    x0, x1, y0, y1 = round(.175 * w), round(.345 * w), round(.225 * h), round(.415 * h); p = a[y0:y1, x0:x1].copy(); m = blur(nd.binary_dilation(yellow(p) > .3, iterations=2).astype(np.float32), 1.0); W = x1 - x0
    L, R = (np.median(a[y0:y1, q], 1)[:, None] for q in (np.s_[x0 - 6:x0], np.s_[x1:x1 + 6])); s = np.linspace(0, 1, W)[None, :, None]; src = a[y0:y1, x0 - W + 8:x0 + 8][:, ::-1]; e = (step(0, 8, np.arange(W)) * (1 - step(W - 9, W - 1, np.arange(W))))[None, :, None]; fill = (L * (1 - s) + R * s) * np.clip(src / (nd.gaussian_filter(src, (0, 6, 0)) + .02), .9, 1.1); a[y0:y1, x0:x1] = p * (1 - e) + fill * e
    q = .8; H = y1 - y0; hh, ww = round(H * q), round(W * q); P, M = (np.asarray(Image.fromarray((np.clip(z, 0, 1) * 255).astype(np.uint8)).resize((ww, hh), Image.LANCZOS), np.float32) / 255 for z in (p, m)); X, Y = x1 + round(.028 * w) - ww, y1 - hh; a[Y:Y + hh, X:X + ww] = a[Y:Y + hh, X:X + ww] * (1 - M[..., None]) + P * M[..., None]
    return a.astype(np.float32)


def rear(a):
    # behind the back seat: its hard dark shell in two halves, a yellow loop on each
    h, w = a.shape[:2]; o = knit(hexc('#3a3d41'), w, h, .02); x, y = np.meshgrid((np.arange(w) + .5) / w * 1000, (np.arange(h) + .5) / h * 480); box = lambda cx, cy, hw, hh, r: np.hypot(np.maximum(np.abs(x - cx) - hw + r, 0), np.maximum(np.abs(y - cy) - hh + r, 0)) - r
    for cx, hw in ((300, 285), (795, 190)): d = np.abs(box(cx, 240, hw, 215, 26)); o *= (1 - .45 * np.exp(-(d / 5) ** 2))[..., None]
    for cx in (300, 795): m = (1 - step(-2, 2, np.abs(box(cx, 80, 34, 20, 14)) - 6))[..., None]; o = o * (1 - m) + hexc('#d9a828') * m
    return o


def lining(s):
    # the ceiling's cloth and a long soft light down each side of it: the kit lays it over the whole lining, its front edge first
    w, h = s.flat('roof'); a = knit(CEIL, w, h, .014); x, y = np.meshgrid((np.arange(w) + .5) / w * 1320, (np.arange(h) + .5) / h * 1700); d = np.minimum(*[np.hypot(x - c, np.maximum(np.abs(y - 960) - 610, 0)) for c in (215, 1105)]); m = (1 - step(19, 25, d))[..., None]
    a = a * (1 + .42 * np.exp(-np.maximum(d - 22, 0) / 45))[..., None] * np.array([1.0, .99, .97]); a = np.clip(a * (1 - m) + hexc('#fffaf0') * m, 0, 1).astype(np.float32); s.put('roof', a, .95 - .5 * m[..., 0], np.where(m[..., 0] > .5, NONE, NAP), h=-1.0 * m[..., 0])


def bay(t):
    # the cowl; the wings, the towers, the rails, the panel across the front, the lamps' backs; the tub with its lid and its foot; the pots, the brake's pot, the washer, the control box, the fuses, the inverters, the orange cables
    t.box([(70, 60), (930, 60), (930, 148), (70, 148)], 262); t.box([(75, 150), (245, 150), (255, 200), (200, 240), (90, 240)], 190, paint=True); t.box([(755, 150), (925, 150), (912, 260), (800, 235), (745, 200)], 190, paint=True); t.box([(-5, 100), (75, 100), (90, 250), (85, 420), (-5, 420)], 232, paint=True); t.box([(925, 100), (1005, 100), (1005, 420), (915, 420), (910, 250)], 232, paint=True)
    t.box([(195, 556), (805, 556), (805, 604), (195, 604)], 240, paint=True); t.box([(15, 420), (90, 420), (190, 545), (195, 640), (100, 590), (30, 500)], 214); t.box([(985, 420), (910, 420), (815, 545), (805, 640), (900, 590), (970, 500)], 214)
    for x in (176.5, 822): t.disc(x, 164, 22, 208)
    t.box([(312, 390), (690, 390), (660, 440), (345, 440)], 190); t.box([(345, 220), (655, 220), (705, 250), (708, 350), (655, 402), (345, 402), (293, 350), (296, 250)], 246, soft=3)
    t.box([(100, 262), (185, 258), (192, 318), (180, 330), (105, 322)], 212); t.disc(142, 249, 20, 226, 4); t.box([(182, 268), (250, 268), (250, 322), (235, 336), (190, 330)], 204); t.disc(210, 271, 16, 218, 4); t.box([(95, 335), (180, 335), (188, 410), (100, 405)], 208); t.disc(128, 341, 20, 222, 4); t.disc(158, 428, 21, 222, 4); t.tube([(168, 445), (172, 480), (190, 520)], 13, 180, 150, 110)
    t.box([(255, 170), (308, 166), (305, 232), (252, 230)], 196); t.disc(270, 197, 19, 210, 4); t.box([(752, 236), (785, 236), (787, 350), (742, 348)], 216); t.box([(797, 240), (895, 240), (902, 335), (795, 335)], 226); t.box([(345, 440), (490, 440), (490, 500), (350, 500)], 176); t.box([(518, 440), (635, 440), (640, 495), (515, 500)], 176); t.box([(585, 470), (640, 470), (640, 503), (585, 503)], 192)
    t.tube([(405, 442), (410, 490), (440, 512), (480, 498), (508, 445)], 9, 190, 200, 206, 204, 195); t.tube([(640, 490), (690, 478), (712, 440), (715, 392)], 11, 196, 208, 214, 220); t.tube([(640, 460), (680, 450), (700, 420), (702, 392)], 9, 190, 202, 210, 216); t.tube([(445, 218), (470, 200), (525, 198), (555, 216)], 9, 200, 210, 210, 204); t.tube([(565, 212), (580, 182), (600, 184)], 9, 204, 206, 200)
    t.tube([(162, 290), (180, 340), (192, 420), (250, 440), (300, 468), (345, 468)], 11, 200, 200, 196, 196, 192, 186); t.tube([(200, 340), (205, 470), (235, 525), (320, 528), (370, 510), (385, 470)], 11, 190, 184, 180, 180, 180, 180); t.tube([(665, 425), (700, 430), (765, 410), (770, 350)], 10, 196, 200, 204, 206); t.tube([(560, 520), (640, 525), (720, 470), (780, 455), (825, 420), (820, 372)], 9, 172, 176, 186, 192, 200, 204)


def paint():
    w, h = SIZES['dash']; F = lambda y: ((y - 80) / 234 - FACE) / (1 - FACE); U = lambda x: (x - 22) / 956; ln = lambda j, o=0: [(U(x), F(y + o)) for x, y in zip(ACROSS, LINES[j])]
    slot = area(w, h, [(U(61), F(171.5)), *ln(1)[1:-1], (U(939), F(171.5)), (U(939), F(196)), *ln(2)[1:-1][::-1], (U(61), F(196))]); chrome = area(w, h, [*ln(3, -4.6), *ln(3)[::-1]]); up = area(w, h, [(-.1, -.1), (1.1, -.1), (1.1, F(228)), *ln(3, -4.6)[::-1], (-.1, F(228))]) * (1 - slot)
    seats = [(lambda a: (1 - step(.40, .52, blur(lum(a), .8))) * (1 - yellow(a)), .55, VINYL), (yellow, .5, NONE)]
    s = car('H5', CUTS, plastic=(.62, FINE), cloth=(.6, VINYL), form=lambda p: (p.slats(p.far(.5, 40, 620, 8, 8), 15, 0), *[p.slats(p.far(u, 330, 60, 18, 8, k * -.3), 13, k * .5) for u, k in ((.085, 1), (.915, -1))]), blocks=bay, bay=((60, 105), (940, 105), (940, 605), (60, 605)), face=FACE, tone=(0, .02), sil=.95, floor=(.7, RIBS),
        bare=lambda a: step(.24, .36, (a[..., 0] - a[..., 2]) / (lum(a) + .02)) * step(.58, .66, a[..., 1] / (a[..., 0] + .01)) * step(.10, .2, lum(a)),
        rules={'*seat': seats, 'back': [(np.ones(SIZES['back'][::-1]), .55, FINE), *seats], 'dash': [(up, .6, VINYL), (slot, .5, NONE), (chrome, .32, NONE), (yellow, .4, NONE)], 'door': [(pale, .6, VINYL), (yellow, .55, NONE)], 'phone': [(np.ones(SIZES['phone'][::-1]), .2, NONE)],
               'hub': [(lambda a: (lum(a) < .14).astype(np.float32), .22, NONE), (lambda a: step(.5, .6, lum(a)), .32, NONE), (inside(*SIZES['hub'], CUTS['hub'], PAD), .6, VINYL)]},
        fix=dict(dash=dash, seat=lambda a: level(tone(shell('seat')), pale(shell('seat')), 60, .5), back=back, side=lambda a: tone(side('side')), padside=padside, pad=pad, bench=bench, benchpad=cushions, head=head, hub=hub, door=door, rear=rear, phone=phone), swatch=cells('#33363a', '#a7a8a6', '#9b9994', '#d9a828', '#2b2d30', '#1d1f21', cloth_kind=VINYL, cloth_ro=.6))
    w, h = SIZES['screens']; s.put('screens', displays(w, h), .16, NONE, h=np.zeros((h, w))); lining(s)
    x, y, w, h = s.at('top'); q = np.s_[y:y + h, x:x + w]; s.rgb[q] = np.clip(s.rgb[q] * .74, 0, 1)      # (the shelf behind the pad is the darker grey)
    w, h = s.flat('floor'); s.put('floor', knit(hexc('#2b2d30'), w, h, .05), .72, RIBS, h=np.zeros((h, w)))
    for n in ('visor', 'lamp'): x, y, w, h = s.at(n); q = np.s_[y:y + h, x:x + w]; s.rgb[q] = np.clip(s.rgb[q] * CEIL / np.median(s.rgb[q], (0, 1)), 0, 1)
    return s


def side(n): w, h = SIZES[n]; return crisp(between('H5-seats', CUTS[n], w, h, n != 'side'))


if __name__ == '__main__': from H2 import draw_up; draw_up(f'{NUMBERS}H5.seats.bin', TALL)
