"""Volt's sheet, cut out of its own pictures (recipe.py; what the vans and trucks share is in C2.py and M2.py). `python tools/npc/cabins/M3.py`: its seats again (tools/npc/seats.mjs), with the white
grab loop on the back's top where another design's head rest is"""
import subprocess, sys, os
if __name__ == '__main__': sys.path[:0] = [os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from recipe import *
from C2 import Face, displays, edged, filled, prepared, twin, wall
from M2 import inside

SIZES = {**{k: v for k, v in CAR.items() if k not in ('rear',)}, 'dash': (2048, 560), 'hub': (464, 210), 'console': (240, 320), 'door': (640, 480), 'sdoor': (832, 384), 'roof': (448, 464), 'floor': (160, 416), 'seat': (384, 400), 'back': (336, 400), 'side': (192, 384),
         'pad': (344, 320), 'screens': (716, 164), 'bench': (160, 72), 'benchpad': (160, 32), 'lamp': (128, 40), 'valance': (320, 112), 'head': (64, 32)}
MID, BMID, WMID = 708.7, 222.5, 253.3
SEAT_L = [(700, 409.6), (690, 410), (675, 411.6), (666, 414), (657.5, 418), (652, 423), (647.2, 430), (643.8, 440), (641.8, 450), (640.8, 460), (640, 470), (639.4, 490), (639.4, 510), (640, 525), (642, 540), (645, 552)]
BACK_L = [(206, 413.2), (185, 414.6), (175, 417.4), (168, 422), (163.6, 430), (160.6, 440), (158.6, 450), (157, 465), (156, 480), (155.4, 500), (155.4, 520), (156, 540), (157.4, 560), (158, 579)]
DASH = [(62, 133), (62, 137), (48, 151), (38, 172), (29, 200), (22.5, 235), (21.5, 252), (30, 290), (53, 322), (82, 347), (108, 365.6), (360, 371.4), (396, 372.8), (440, 377.6), (560, 377.6), (604, 372.8), (640, 371.4), (894, 365.6), (918, 347), (946, 322), (968, 290), (976.5, 252), (975.5, 235), (969, 200), (960, 172), (950, 151), (936, 137), (936, 133)]
HUB = [(253.3, 520.6), (211, 523.6), (198, 527.6), (182, 541), (137, 547.2), (123.4, 558), (120.6, 568), (117, 584), (120, 589.6), (131, 592.6), (182, 602), (194, 616), (205, 632.6), (217.5, 640.8), (253.3, 643)]
GREEN, LINE, WHITE, GREY = '#64795f', '#6b9664', '#cdcdc8', '#393b3c'
leaf = lambda a: step(.05, .13, (blur(a, .8)[..., 1] - blur(a, .8)[..., ::2].mean(-1)) / (lum(blur(a, .8)) + .03))


def grey(a, k=.85):
    """its greys without the studio's blue"""
    b = blur(a, .8); m = (k * step(-.03, .01, b[..., 2] - b[..., 0]) * (1 - step(.0, .03, b[..., 1] - b[..., 2])))[..., None]; return a * (1 - m) + lum(a)[..., None] * m


def across(a, k, box, side=3.0, soft=0.0, only=None, seed=1):
    """a smooth thing's own rows drawn on over what stands before it: from its colour on the left to its colour on the right (`only`: one of them for all), its two ends softened"""
    x0, y0, x1, y1 = [round(q * k) for q in box]; n = round(side * k); L, R = nd.gaussian_filter1d(a[y0:y1, x0 - n:x0].mean(1), k * .6, axis=0), nd.gaussian_filter1d(a[y0:y1, x1:x1 + n].mean(1), k * .6, axis=0); L, R = (L, L) if only == 'l' else (R, R) if only == 'r' else (L, R); x = np.arange(x1 - x0) + .5; t = (x / (x1 - x0))[None, :, None]
    p = (L[:, None] * (1 - t) + R[:, None] * t) * (1 + .006 * noise(x1 - x0, y1 - y0, .9, seed))[..., None]; m = 1 if not soft else (step(0, soft * k, x) * step(0, soft * k, x1 - x0 - x))[None, :, None]; a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - m) + p * m; return a


def dash_(a, k):
    h, w = a.shape[:2]; y, x = (np.arange(h)[:, None] + .5) / k, (np.arange(w)[None] + .5) / k; at = lambda *q: tuple(round(v * k) for v in q)
    # its two screens out of the white bar (the kit's stand before it), the vent running on behind them
    a = across(a, k, (157, 126, 586, 244), 4); a = across(a, k, (188, 231, 345, 247), 5, 4)
    # its dark top the same all along (the screens' shade is on it)
    y0, y1 = at(94, 132); c = np.median(a[y0:y1, round(330 * k):round(900 * k)], 1); c = lum(c[None])[0][:, None] * np.array([.99, 1, 1.01]); e = (step(62, 80, x) * (1 - step(920, 938, x)))[..., None]; a = a.copy(); a[y0:y1] = a[y0:y1] * (1 - e) + (c[:, None] * (1 + .02 * noise(w, y1 - y0, .8, 6))[..., None]) * e; a = np.concatenate([a[:y0], grey(a[y0:round(385 * k)]), a[round(385 * k):]], 0)
    # the column's hole in the shelf: the shelf from further along, put in with soft edges, its green line where the line is on either side
    o = a.copy(); X0, Y0, X1, Y1 = at(166, 243, 352, 353); d = nd.map_coordinates; v, u = np.mgrid[Y0:Y1, X0:X1].astype(np.float32); t = (u / k - 166) / 186; sx = (672 + (u / k - 166)) * k
    # (the line falls 291 to 292 here and runs 288 to 285 there)
    sy = v - ((290.6 + 1.4 * t) - (289.6 - 2.6 * t) - (1 - t) * 4.2 * np.interp(v / k, [250, 272.5, 289], [0, 1, 0])) * k; p = np.stack([d(a[..., c], [sy, sx], order=1, mode='nearest') for c in range(3)], -1); g = lambda x: blur(nd.gaussian_filter1d(a[Y0:Y1, round((x - 5) * k):round(x * k)].mean(1), 3 * k, axis=0)[:, None], 0.1); G = nd.gaussian_filter1d(p.mean(1), 3 * k, axis=0)[:, None]; p = p * ((g(166) * (1 - t[..., None]) + g(357) * t[..., None]) / (G + .01)); m = (step(0, 20, u / k - 166) * step(0, 16, 352 - u / k) * step(0, 5, v / k - 243))[..., None]; o[Y0:Y1, X0:X1] = a[Y0:Y1, X0:X1] * (1 - m) + p * m; a = o
    # the shelf's front edge brought to one line: it comes forward in the middle, which is the kit's form
    q = a[round(262 * k):round(330 * k)]; g = blur(leaf(q) * (lum(q) < .6), 1.5); xs = np.arange(80, 921, 8.0); e = [262 + float(np.average(np.arange(g.shape[0]), weights=g[:, round(c * k)] ** 3 + 1e-9)) / k for c in xs]; e = nd.median_filter(np.array(e), 5); e = np.interp(np.arange(w) / k, xs, nd.gaussian_filter1d(e, 1.0)); EDGE.append((round(float(e.min()), 1), round(float(e.max()), 1)))
    Y = np.where(y < 246, y, np.where(y < 292, 246 + (y - 246) / 46 * (e[None] - 246), e[None] + (y - 292) / 87 * (379 - e[None]))); b0, b1 = at(120, 382); XX = np.broadcast_to(np.arange(w, dtype=np.float32)[None], (b1 - b0, w)); o = a.copy(); o[b0:b1] = np.stack([d(a[..., c], [Y[b0:b1] * k - .5, XX], order=1, mode='nearest') for c in range(3)], -1); a = o
    return a.astype(np.float32)


EDGE = []


def seats_(a, k):
    a = twin(a, k, (638, 407, 782, 604), MID); a = wall(a, k, (630, 340, 712, 553), edged(SEAT_L, 760)); a = wall(a, k, (MID, 340, 790, 553), [(MID, 340)] + [(2 * MID - x, y) for x, y in SEAT_L] + [(MID, 553)]); a = wall(a, k, (630, 340, 790, 409.4), [(0, 0), (1, 0), (1, 1)])
    # its shell from behind: its lit half on both sides; its white kept apart from the wall's
    a = twin(a, k, (150, 405, 295, 592), BMID); m = inside(a, k, edged(BACK_L, BMID))[..., None]; x0, y0, x1, y1 = [round(q * k) for q in (146, 340, 294.6, 592)]; c = np.median(a[:6], (0, 1)); a[y0:y1, x0:x1] = (a * .82 * m + c * (1 - m))[y0:y1, x0:x1]; return a


def bonnet(a, k):
    """its white body round the bay: pale, where the vehicle's own paint goes; the lamps' corners plain"""
    lamp = np.maximum(inside(a, k, [(0, 355), (60, 355), (110, 420), (200, 610), (165, 640), (0, 560)]), inside(a, k, [(1000, 355), (945, 355), (895, 420), (805, 610), (840, 640), (1000, 560)]))[..., None]; return a * (1 - lamp) + np.clip(.40 + .35 * lum(a), 0, .7)[..., None] * lamp


prepared('M3-dash', dash_); prepared('M3-seats', seats_); prepared('M3-bonnet', bonnet)
CUTS = dict(
    seat=[(640, 410.4), (777.4, 552)], pad=[(183, 468), (297, 468), (252, 537), (108, 534)], padfront=[(640, 562), (777.4, 600)], back=[(155.6, 414), (289.4, 578)], head=[(165, 440), (175, 450)], headback=[(165, 440), (175, 450)],
    side=[(94, 634.5, 614), (100, 639.6, 614.4), (110, 644, 615), (120, 648.4, 617), (130, 652.6, 620.6), (140, 657, 623.6), (150, 662, 626.6), (160, 667, 629.6), (170, 671.6, 632.6), (180, 675, 635.6), (190, 678, 638.4), (200, 679.4, 640.4), (210, 679.4, 641.6), (220, 677.4, 642.6), (227, 674, 643)],
    padside=[(674, 233, 263), (690, 228.4, 264), (705, 225.4, 264), (720, 223, 264), (738, 222, 264), (755, 222.6, 264), (770, 226, 263.6), (780, 230, 263), (787, 237, 258)], valance=[(651, 238, 256), (660, 232, 262), (670, 231, 264), (684, 240, 264.6), (700, 242, 264.6), (730, 240, 264), (755, 239.6, 264), (775, 244.6, 263), (787, 250, 258)],
    bench=[(650, 420), (767, 550)], benchpad=[(650, 470), (767, 550)],
    dash=[(20, 95), (978, 379)], wheel=(253.3, 559), tube=12, hub=[(113, 519), (393.6, 646)], badge=(253.3, 574), console=[(452, 402), (556, 506)],
    door=[(200, 340), (690, 620)], roof=[(197, 48), (803, 700)], visor=[(238, 74), (416, 124)], lamp=[(460, 62), (540, 101)], floor=[(620, 470), (690, 530)])
PLASTIC, SEAT, SHELL = (.62, FINE), (.93, CLOTH), (.42, NONE)
# what is not cloth on a seat: the white shell, hard and smooth
shell = lambda a: (1 - leaf(a)) * step(.30, .42, blur(lum(a), .8))


def plain(c, w, h, k=.012, seed=5): return knit(hexc(c), w, h, k, seed)
def greened(a, ref=GREEN, k=.85):
    """its cloth in one green wherever it was cut from: each picture has a lamp of its own colour"""
    m = leaf(a); c = hexc(ref); return np.clip(a * (1 - k * m[..., None]) + (k * m * lum(a) * lum(c[None, None])[0, 0] / max(float((lum(a) * m).sum() / m.sum()), .05))[..., None] * c / lum(c[None, None])[0, 0], 0, 1).astype(np.float32) if m.sum() > 60 else a


def wood(w, h):
    """a long piece of its oak, off the shelf's own close picture: two boards of it, one turned end for end, as its grain is that fine"""
    j = round(h * .52); a, b = cut('M3-dash', [(566, 494), (905, 520)], w, j), cut('M3-dash', [(585, 497), (890, 519)], w, h - j)[::-1, ::-1]; a, b = [like(q, np.ones(q.shape[:2]), hexc('#a88f6d')) for q in (a, b)]; a = np.concatenate([a, b], 0)
    s = np.clip(1 - np.abs(np.arange(h) - j) / 5, 0, 1)[:, None, None]; a = a * (1 - s) + nd.gaussian_filter1d(a, 3, axis=0) * s; m = nd.gaussian_filter1d(blur(a, 14), 60, axis=1, mode='nearest'); return np.clip(a / (m + .01) * (m * .35 + hexc('#a88f6d') * .65), 0, 1).astype(np.float32)


def band(w, h, c):
    """the green line: round over, its light above"""
    v = (np.arange(h) + .5) / h; return np.clip(hexc(c) * (1.16 - .42 * v)[:, None, None] * np.ones((1, w, 1)) * np.where((v < .1) | (v > .88), .45, 1)[:, None, None], 0, 1).astype(np.float32)


def door(w, h):
    """a front door's card, which its cabin's picture has: grey leather under the window, the green line, the white panel with its pull and its speaker, the arm rest with the switches on it, the dark foot"""
    a = plain(WHITE, w, h, .008); v = (np.arange(h) + .5) / h; r = lambda *q: tuple(round(z * (w if i % 2 == 0 else h)) for i, z in enumerate(q))
    a *= (1 - .10 * step(.2, .46, v) - .05 * step(.52, .66, v))[:, None, None]; j = round(.168 * h); a[:j] = like(cut('M3-cabin', [(66, 334), (206, 299.5), (206, 308.6), (66, 368)], w, j), np.ones((j, w)), hexc('#474949')); i = round(.205 * h); a[j:i] = band(w, i - j, LINE)
    x0, y0, x1, y1 = r(.64, .235, .90, .440); p = cut('M3-cabin', [(143, 346.5), (199, 329.5), (199, 361), (143, 381)], x1 - x0, y1 - y0); e = area(x1 - x0, y1 - y0, [(.03, .16), (.10, .05), (.55, .04), (.93, .05), (.985, .2), (.985, .7), (.9, .93), (.5, .96), (.10, .95), (.03, .82)]); e = blur(e, 1.6)[..., None]; g = hexc(WHITE) * .93 / np.median(p[blur(lum(p), 1) > .6], 0); a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - e) + np.clip(p * g, 0, 1) * e
    # the arm rest: shade under it, the switches along its top, two seams along its side
    s = lambda y0, y1, q: (step(y0, y0 + .006, v) * (1 - step(y1 - .006, y1, v)) * q)[:, None, None]; a = a * (1 - s(.668, .70, .5)) * (1 + s(.474, .53, .10)); x0, y0, x1, y1 = r(.40, .478, .88, .522); p, e = switches(x1 - x0, y1 - y0); a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - e) + p * e
    for y in (.586, .600): t = round(y * h); a[t] *= .62; a[t + 1] *= 1.08
    j = round(.685 * h); f = cut('M3-door', [(206, 540), (690, 592)], w, h - j); a[j:] = like(grey(f), np.ones((h - j, w)), hexc('#303232')); a[j:j + 6] *= np.linspace(.35, 1, 6)[:, None, None]; return np.clip(a, 0, 1).astype(np.float32)


def switches(w, h):
    """the strip on an arm rest with the four windows' switches and the locks' in it, and where it is"""
    q = 4; m, p = Image.new('L', (w * q, h * q)), Image.new('RGB', (w * q, h * q), '#2a2c2d'); ImageDraw.Draw(m).rounded_rectangle([0, 0, w * q - 1, h * q - 1], h * q * .42, fill=255); d = ImageDraw.Draw(p); d.rounded_rectangle([3, 3, w * q - 4, h * q - 4], h * q * .38, outline='#4b4e50', width=3)
    for x in (.36, .49, .62, .75, .88):
        x0, x1 = (x - .048) * w * q, (x + .048) * w * q; d.rounded_rectangle([x0, .2 * h * q, x1, .8 * h * q], 10, fill='#17191a'); d.rounded_rectangle([x0 + 5, .24 * h * q, x1 - 5, .5 * h * q], 7, fill='#43474a'); d.line([(x * w * q - 14, .64 * h * q), (x * w * q + 14, .64 * h * q)], fill='#b9bfbf', width=5)
    f = lambda i: np.asarray(i.resize((w, h), Image.LANCZOS), np.float32) / 255; return f(p), f(m)[..., None]


def rim(a):
    """its rim in two leathers: grey outside, white along the inner side from the spokes' tops down to the foot, a groove between them and the stitches at the inner edge"""
    h, w = a.shape[:2]; u, v = (np.arange(w) + .5) / w, ((np.arange(h) + .5) / h)[:, None]; e = np.interp(u, [0, .275, .29, .31, .34, .40, .55, .8, 1], [1.3, 1.3, .92, .66, .52, .44, .41, .45, .50])[None]; m = step(-.012, .012, v - e)[..., None]; g = grey(a, 1); g = g / np.median(lum(g)) * .235
    c = hexc('#c6c6c0') * (.93 + .07 * np.sin(np.pi * v) + .012 * noise(w, h, 1.0, 21))[..., None]; o = g * (1 - m) + c * m; o *= (1 - .62 * np.exp(-((v - e) / .022) ** 2))[..., None]; s = (np.exp(-((v - .90) / .018) ** 2) * (np.sin(u * w * .55) > -.2) * .5)[..., None]; return np.clip(o * (1 - s * m), 0, 1).astype(np.float32)


def side_door(w, h):
    """a side's lining and the sliding door's: white under the window, the green line, a run of oak, white again; on the door alone its dark foot under a hollow"""
    a = plain(WHITE, w, h, .008, 9); v = (np.arange(h) + .5) / h; J = lambda q: round(q * h); a *= (1.03 - .09 * step(.42, .58, v))[:, None, None]; a[J(.180):J(.212)] = band(w, J(.212) - J(.180), LINE)
    a[J(.240):J(.410)] = wood(w, J(.410) - J(.240)); s = lambda y, d, q: np.exp(-((v - y) / d) ** 2) * q; a = a * (1 - s(.240, .006, .55) - s(.411, .006, .45) - s(.232, .010, .12) + s(.420, .008, .08))[:, None, None]
    j = J(.585); f = cut('M3-door', [(226, 536), (690, 604)], w, h - j); a[j:] = like(grey(f), np.ones((h - j, w)), hexc('#303232')); return np.clip(a, 0, 1).astype(np.float32)


def console(w, h):
    """the bin under the dash's middle, down to the floor: its top (under the dash), its mouth and its foot as the cabin's picture has them, the mat before it"""
    a = plain('#1c1d1e', w, h, .03); i, j = round(.40 * h), round(.76 * h); p = cut('M3-cabin', [(453, 398), (556, 398), (553, 505), (457, 505)], w, j - i); a[i:j] = np.clip(grey(p) * 1.9 + .012, 0, .5); a[j:] = plain('#232425', w, h - j, .07); a[j:j + 4] *= .4; return a


def glass():
    """the screen before the driver and the one beside it, both pale, as its picture lights them"""
    f = Face(407, 164); f.box(0, 0, 407, 164, '#07090b'); f.box(9, 9, 398, 155, '#c3d0cb', 5); f.glow(90, 150, 150, 90, '#7fae86', -.32); f.glow(330, 30, 120, 90, '#8fb0b5', -.20); k = '#1d2a26'; g = '#3c7a45'
    f.arc(92, 88, 56, 140, 400, '#9fb0a9', 5); f.arc(92, 88, 56, 140, 176, g, 5); f.text(92, 82, '0', 38, k); f.text(92, 112, 'km/h', 11, '#4c5b55'); f.text(204, 34, '14:20', 15, k); f.text(204, 58, 'D', 20, g)
    f.poly([(193, 82), (215, 82), (250, 146), (158, 146)], '#aebdb7'); f.line([(193, 82), (158, 146)], g, 2.4); f.line([(215, 82), (250, 146)], g, 2.4); f.box(196, 100, 212, 122, '#33413c', 4)
    f.arc(316, 88, 56, 140, 400, '#9fb0a9', 5); f.arc(316, 88, 56, 140, 353, g, 5); f.text(316, 80, '82 %', 23, k); f.text(316, 106, '214 km', 12, '#4c5b55')
    m = Face(303, 164); m.box(0, 0, 303, 164, '#07090b'); m.box(9, 9, 294, 155, '#c9d3cd', 5)
    for p in ([(9, 40), (120, 30), (170, 9)], [(9, 118), (90, 108), (190, 120), (294, 104)], [(84, 9), (92, 108), (80, 155)], [(200, 9), (190, 120), (205, 155)], [(120, 30), (200, 62), (294, 54)]): m.line(p, '#eef2ef', 6)
    m.poly([(212, 70), (284, 62), (284, 98), (208, 108)], '#a4c0a0'); m.line([(80, 150), (91, 108), (190, 120), (197, 62), (290, 55)], g, 4.5); m.dot(91, 108, 8, '#f4f7f5'); m.dot(91, 108, 5, g); m.box(16, 16, 112, 50, '#e9eeeb', 6); m.poly([(26, 38), (35, 24), (44, 38), (35, 34)], g); m.text(78, 33, '1.4 km', 13, k); return f.done(), m.done()


def top_(p):
    # the slot along the glass, the fine grille in the middle, a line round the whole
    p.slats(p.far(.5, 40, 560, 8, 8), 15, 0); p.groove(p.far(.5, 250, 660, 150, 60), 1.8, 1.4); p.groove(p.far(.5, 330, 150, 44, 40), 1.4, 1.0)


def paint():
    got = lambda q, l, mid, inn: (lambda a: filled(a, area(a.shape[1], a.shape[0], [((x - q[0][0]) / (q[1][0] - q[0][0]), (y - q[0][1]) / (q[1][1] - q[0][1])) for x, y in edged([(x + inn * min(1, (mid - x) / 40), y + inn * .7) for x, y in l], mid)]) > .6, 2))
    size = lambda a: (a.shape[1], a.shape[0]); C = CUTS; SE, DA = 'M3-seats', 'M3-dash'
    def dash(a): w, h = size(a); return filled(cut(DA, C['dash'], w, h), area(w, h, [((x - 20) / 958, (y - 95) / 284) for x, y in [(499 + (x - 499) * .994, 250 + (y - 250) * .99) if y > 134 else (x, y) for x, y in DASH]]) > .6, 2)
    def hub(a): w, h = size(a); q = C['hub']; b = cut(DA, q, w, h); return filled(b, area(w, h, [((x - q[0][0]) / (q[1][0] - q[0][0]), (y - q[0][1]) / (q[1][1] - q[0][1])) for x, y in edged([(WMID + (x - WMID) * .985, y + (.8 if y < 560 else -.8)) for x, y in HUB], WMID)]) > .6, 2) * (1 - .10 * step(.6, .75, blur(lum(b), 1)))[..., None]
    def pad(a): w, h = size(a); t = int(h * .74); b = cut('M3-saloon', C['pad'], w, t); m = leaf(b) > .6; m = nd.binary_erosion(nd.binary_fill_holes(m), iterations=3, border_value=1); b = greened(filled(b, m, 2)); f = cut(SE, C['padfront'], w, h - t); return np.concatenate([b, greened(f)], 0).astype(np.float32)
    white = [(shell, *SHELL)]
    s = car('M3', C, form=top_, face=(133 - 95) / 284, tone=(-2, -1), sil=.92, plastic=PLASTIC, bay=((60, 190), (940, 190), (905, 655), (95, 655)), blocks=bay, mat=True,
            rules={'*seat': white, 'dash': [(leaf, .4, NONE)], 'door': [(leaf, .4, NONE)]},
            fix=dict(dash=dash, hub=hub, door=lambda a: door(*size(a)), console=lambda a: console(*size(a)), seat=lambda a: greened(got(C['seat'], SEAT_L, MID, 1.6)(cut(SE, C['seat'], *size(a)))), back=lambda a: got(C['back'], BACK_L, BMID, 2.2)(cut(SE, C['back'], *size(a))) * 1.24,
                     side=lambda a: greened(crisp(between(SE, C['side'], *size(a)))), padside=lambda a: greened(crisp(between(SE, C['padside'], *size(a), True))), valance=lambda a: crisp(between(SE, C['valance'], *size(a), True)), head=lambda a: plain('#d2d2cd', *size(a)), pad=pad),
            swatch=cells(GREY, GREEN, '#aeafab', LINE, '#2c2e2f', '#262829'))
    # (after the shared recipe: that brings a rim to one leather)
    w, h = s.flat('rim'); s.put('rim', rim(unrolled('M3-dash', C['wheel'], numbers('M3')['wheel']['rim'], C['tube'], w, h)), .5, VINYL)
    a = np.full((60, 400, 3), 1, np.float32) * hexc('#47494a'); top(s, a, .92, top_)
    p, q = glass(); displays(s, [(0, p), (413, q)])
    # the ceiling as its picture has it: its two blinds, its rails and their straps out of it (the kit hangs its own), its lights left in
    w, h = s.flat('roof'); r = pic('M3-roof').copy(); k = r.shape[1] / 1000
    for x0, x1, o in ((206, 431, 'l'), (569, 794, 'r')):
        up = r[round(146 * k):round(152 * k), round(x0 * k):round(x1 * k)].mean(0); up = nd.gaussian_filter1d(up, 6 * k, axis=0, mode='nearest'); y0, y1 = round(40 * k), round(147 * k); r[y0:y1, round(x0 * k):round(x1 * k)] = up[None] * (1 + .006 * noise(round(x1 * k) - round(x0 * k), y1 - y0, .9, 4))[..., None]
    for y0, y1, far in ((144, 187, 431), (185, 640, 397.6), (636, 700, 431)): across(r, k, (346, y0, far, y1), 3, 0, 'l'); across(r, k, (1000 - far, y0, 654, y1), 3, 0, 'r')
    a = warp(r, k, CUTS['roof'], w, h); l = step(.86, .93, blur(lum(a), .6))[..., None]; a = np.clip(a * .80 * (1 - l) + .97 * l, 0, .97); s.put('roof', a.astype(np.float32), .85, NONE, mm=.5)
    w, h = s.flat('visor'); s.put('visor', np.clip(cut('M3-roof', CUTS['visor'], w, h) * .86, 0, .9), .8, NONE, mm=.4)
    w, h = s.flat('sdoor'); a = side_door(w, h); s.put('sdoor', a, *made_of(a, .5, FINE, [(leaf, .4, NONE)]))
    # the floor: dark mats in the cab, pale and flecked from behind it on
    w, h = s.flat('floor'); a = plain('#9fa09d', w, h, .012, 11); v = (np.arange(h) + .5) / h; m = (1 - step(.245, .25, v))[:, None, None]; a = a * (1 - m) + plain('#2a2c2f', w, h, .10, 12) * m; a *= (1 - .6 * np.exp(-((v - .25) / .004) ** 2))[:, None, None]; s.put('floor', a.astype(np.float32), .6, FINE, h=np.zeros((h, w))); return s


def bay(t):
    # the firewall's shelf, the wings, the towers, the panel across the front
    t.box([(110, 60), (890, 60), (905, 195), (95, 195)], 262); t.box([(0, 60), (60, 60), (95, 195), (90, 350), (40, 350), (0, 340)], 238, paint=True); t.box([(1000, 60), (940, 60), (905, 195), (910, 350), (960, 350), (1000, 340)], 238, paint=True)
    t.box([(98, 200), (225, 205), (238, 300), (190, 345), (98, 330)], 200, soft=4, paint=True); t.box([(902, 200), (775, 205), (765, 270), (900, 285)], 200, soft=4, paint=True); t.box([(170, 615), (830, 615), (820, 655), (180, 655)], 235); t.box([(0, 630), (170, 625), (300, 655), (700, 655), (830, 625), (1000, 630), (1000, 760), (0, 760)], 228, paint=True)
    t.box([(0, 360), (55, 365), (110, 430), (195, 600), (170, 625), (0, 560)], 232); t.box([(1000, 360), (945, 365), (890, 430), (805, 600), (830, 625), (1000, 560)], 232)
    for x in (170, 829): t.disc(x, 215, 25, 222)
    # the inverter with its orange cables, the pots, the battery, the fuses, the radiator
    t.box([(302, 280), (492, 280), (500, 388), (290, 388)], 236, soft=1.5); t.box([(290, 388), (500, 388), (490, 440), (300, 430)], 190, 120); t.box([(276, 305), (302, 305), (302, 342), (274, 342)], 205); t.box([(494, 298), (528, 300), (528, 382), (494, 382)], 205); t.box([(330, 405), (520, 405), (525, 500), (340, 490)], 130, soft=4)
    t.tube([(436, 236), (395, 260), (330, 268), (285, 280), (268, 312), (280, 330)], 12, 214, 226, 224, 205); t.tube([(530, 312), (570, 325), (598, 370), (590, 425), (545, 462), (450, 465), (380, 470), (345, 500), (335, 525)], 14, 205, 214, 212, 205, 190, 160); t.tube([(600, 325), (640, 365), (650, 430), (690, 470), (740, 480)], 9, 190, 196, 190, 176)
    t.disc(592, 262, 43, 206, 8); t.disc(595, 232, 20, 232); t.disc(674, 240, 18, 224); t.box([(650, 215), (692, 215), (690, 272), (652, 272)], 200, soft=3); t.box([(692, 300), (795, 290), (815, 395), (690, 400)], 222, soft=2); t.box([(690, 400), (815, 395), (800, 450), (690, 455)], 205, 90); t.box([(805, 287), (905, 288), (915, 372), (812, 378)], 214); t.box([(812, 378), (915, 372), (905, 410), (820, 410)], 200, 120)
    t.tube([(612, 270), (620, 330), (615, 420), (650, 480), (705, 515), (712, 540)], 13, 190, 180, 170, 170, 165); t.disc(785, 457, 25, 220, 4); t.box([(300, 540), (692, 540), (690, 612), (305, 612)], 205); t.box([(330, 515), (680, 515), (690, 540), (310, 540)], 190)


# ------------------------------------------------------------------ the grab loop
def loops(d, half=.112, tall=.088, r=.0125):
    """in place of a head rest's three levels (the last three pieces of the seats' file: accra-cabin's Kit::piece) a white loop standing on the back's top, its legs over the kit's two posts"""
    f = f'{NUMBERS}{d}.seats.bin'; b = open(f, 'rb').read(); at = 0; two = lambda i: int.from_bytes(b[i:i + 2], 'little')
    for k in range(6): at += 4 + two(at) * 14 + two(at + 2) * 6
    out = bytearray(b[:at])
    # (the light one is without its inner side)
    for sides, turn, foot in ((2, 1, .012), (4, 2, .035), (6, 4, .035)):
        # up one leg, round a corner of `turn` steps, along, and down
        light = sides == 2; c = .036; arc = [(half - c + c * np.cos(t), tall - c + c * np.sin(t)) for t in np.linspace(0, np.pi / 2, turn + 1)] if turn > 1 else [(half - .012, tall)]
        p = [(half, -.045)] + arc; p = np.array(p + [(-z, y) for z, y in reversed(p)]); n = len(p); g = np.gradient(p, axis=0); g[0], g[-1] = p[1] - p[0], p[-1] - p[-2]; g /= np.linalg.norm(g, axis=1)[:, None]; vs, ts = [], []
        for i in range(n):
            a = np.array([0, -g[i][1], g[i][0]]) * -1    # (across the tube, in the loop's own plane: x ahead, y up, z)
            a = np.array([0, g[i][0], -g[i][1]]); w = 1 / max(.6, np.dot(g[i], (p[min(i + 1, n - 1)] - p[max(i - 1, 0)]) / np.linalg.norm(p[min(i + 1, n - 1)] - p[max(i - 1, 0)])))
            for j in range(sides + 1): t = 2 * np.pi * (j + (1.25 if light else .5)) / (3 if light else sides); m = np.array([np.cos(t), 0, 0]) + a * np.sin(t); vs.append((np.array([0, p[i][1] - foot, p[i][0]]) + m * r * w, m, (.42 + .16 * j / sides, .42 + .16 * i / (n - 1))))
        for i in range(n - 1):
            for j in range(sides): q = i * (sides + 1) + j; e = q + sides + 1; ts += [(q, q + 1, e + 1), (q, e + 1, e)]
        s = np.dot(np.cross(vs[ts[0][1]][0] - vs[ts[0][0]][0], vs[ts[0][2]][0] - vs[ts[0][0]][0]), vs[ts[0][0]][1] + vs[ts[0][2]][1])
        if s < 0: ts = [(q, u, e) for q, e, u in ts]
        out += len(vs).to_bytes(2, 'little') + len(ts).to_bytes(2, 'little')
        for o, m, uv in vs: out += b''.join(int(round(x * 20000)).to_bytes(2, 'little', signed=True) for x in o) + b''.join(int(round(x * 127)).to_bytes(1, 'little', signed=True) for x in m) + bytes([5]) + b''.join(int(round(x * 65535)).to_bytes(2, 'little') for x in uv)
        for t in ts: out += b''.join(int(x).to_bytes(2, 'little') for x in t)
        print(d, 'loop', len(ts))
    open(f, 'wb').write(out)


if __name__ == '__main__': subprocess.run(['node', f'{ROOT}/tools/npc/seats.mjs', 'M3'], check=True, cwd=ROOT); loops('M3')
