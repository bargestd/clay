"""Avenue's sheet, cut out of its own pictures (recipe.py)"""
import recipe
from contextlib import contextmanager
from recipe import *

SIZES = {**CAR, 'dash': (2048, 560), 'console': (184, 640), 'door': (704, 440), 'roof': (256, 320), 'bench': (608, 240), 'benchpad': (608, 120)}
CUTS = dict(
    seat=[(171, 79), (329, 236)], pad=[(177, 160), (323, 234)], padfront=[(172, 241), (328, 268)], back=[(167, 417), (333, 603)], head=[(207, 13), (293, 86)], headback=[(209, 349), (291, 411)],
    side=[(86, 842, 864.5), (92, 829, 867), (100, 821, 867), (110, 814.5, 866), (120, 810, 865), (131, 807.5, 862.5), (140, 805.5, 858.5), (150, 797, 854), (160, 790, 849.5), (170, 784, 845), (178, 780, 841), (186, 775.5, 834.5), (194, 772.5, 834.5), (204, 769.5, 835), (218, 769.5, 832), (230, 772, 829), (243, 777, 825.5)],
    padside=[(766, 255, 262.5), (740, 249, 262.5), (715, 243, 260), (690, 240.5, 257.5), (665, 242, 258.5), (648, 246, 260), (641, 249, 261.5)],
    valance=[(814, 251, 297), (800, 246, 299), (780, 256, 300), (760, 267, 301), (740, 267, 302), (700, 263, 302), (660, 264, 297), (643, 266, 291)],
    bench=[(544, 399), (946, 557)], benchpad=[(530, 567), (960, 628)],
    dash=[(43, 60), (957, 332)], wheel=(250.5, 548), tube=11.5, hub=[(112, 500), (389, 646)], badge=(250.5, 558), console=[(503, 634), (503, 477), (936, 487), (936, 627)],
    door=[(285, 264), (757, 269), (782, 603), (353, 605)], roof=[(230, 580), (320, 640)], visor=[(232, 102), (428, 94), (428, 153), (236, 163)], lamp=[(455, 106), (547, 168)],
    floor=[(400, 520), (640, 590)], rear=[(330, 400), (670, 400), (660, 470), (340, 470)])


# ---------------------------------------------------------------- for a pale design (U1 and P2 take these too)
@contextmanager
def pale(sat=.045, thr=.78, hole='#120e0d'):
    """leather as pale as the studio's wall: the wall is told by having no colour at all, and what is seen between a wheel's spokes is the dark behind it"""
    was = recipe.clean, recipe.shut
    def holes(a):
        m = (blur(lum(a), .8) > max(thr, .87)) & (np.ptp(blur(a, .8), -1) < sat); m = nd.binary_dilation(nd.binary_opening(m, iterations=7), iterations=11) & nd.binary_dilation(m, iterations=3); m[:m.shape[0] // 3] = 0; k = blur(m.astype(np.float32), 1.5)[..., None]; return (a * (1 - k) + hexc(hole) * k).astype(np.float32)
    recipe.clean, recipe.shut = (lambda a, grow=3, *_, **k: clean(a, grow, thr, sat)), holes
    try: yield
    finally: recipe.clean, recipe.shut = was


def mended(a, box, grain, top=False, soft=2.0):
    """a stretch of a surface drawn again from what is round it (its box in parts of it): run across from its left to its right, and up from what is under it (and down from what is over it: `top`), with the
    grain of another place on it. For what lay over a seat or a dash, where the light under it is another than beside it"""
    h, w = a.shape[:2]; x0, y0, x1, y1 = [round(q * s) for q, s in zip(box, (w, h, w, h))]; n = 5; H, W = y1 - y0, x1 - x0; y, x = np.mgrid[0:H, 0:W]; s, t = ((x + .5) / W)[..., None], ((y + .5) / H)[..., None]
    L, R = a[y0:y1, x0 - n:x0].mean(1), a[y0:y1, x1:x1 + n].mean(1); B = blur(a[y1:y1 + n].mean(0, keepdims=True), 1)[0, x0:x1] if y1 < h else None; T = a[y0 - n:y0, x0:x1].mean(0) if top else None
    f = L[:, None] * (1 - s) + R[:, None] * s
    if B is not None: b = blur(B[None], 6)[0]; d = b - (L[-1] * (1 - s[0]) + R[-1] * s[0]); f = f + d[None] * t ** soft
    if T is not None: b = blur(T[None], 6)[0]; d = b - (L[0] * (1 - s[0]) + R[0] * s[0]); f = f + d[None] * (1 - t) ** soft
    gx0, gy0, gx1, gy1 = [round(q * z) for q, z in zip(grain, (w, h, w, h))]; g = lum(a[gy0:gy1, gx0:gx1]); g = g / blur(g, 5) - 1; g = np.concatenate([g, g[:, ::-1]] * 8, 1); g = np.concatenate([g, g[::-1]] * 8, 0)[:H, :W]
    m = (step(0, 3, np.minimum(x, W - 1 - x)) * (step(0, 6, H - 1 - y) if y1 < h else 1) * (step(0, 6, y) if top else 1))[..., None]; o = a.copy(); o[y0:y1, x0:x1] = o[y0:y1, x0:x1] * (1 - m) + np.clip(f * (1 + g[..., None]), 0, 1) * m; return o


def calm(a, n=9, thr=.05, soft=3):
    """a cushion's cloth without its picture's own grain, which is laid out long along the seat and reads as wood there: run together along the seat, its seams and stitches left (the grain comes from the
    relief, at its real size)"""
    b = nd.gaussian_filter1d(a, n, axis=0, mode='nearest'); d = np.abs(blur(lum(a) - lum(b), 1.2)); m = 1 - step(thr * .5, thr, nd.maximum_filter(d, 7)); m = blur(m, soft)[..., None]; return (a * (1 - m) + b * m).astype(np.float32)


def plainvisor(s, colour, seam, kind=NAP, ro=.8):
    """the visor in the ceiling's cloth, with its own seam round it: its picture is laid out long over it"""
    w, h = s.flat('visor'); a = knit(colour, w, h, .03) * (1 + .03 * noise(w, h, 40, 3))[..., None]; y, x = np.mgrid[0:h, 0:w]; e = np.minimum(np.minimum(x, w - 1 - x) / w * .38, np.minimum(y, h - 1 - y) / h * .17); g = np.exp(-((e - .010) / .0012) ** 2); k = np.exp(-((e - .0145) / .0009) ** 2) * (np.sin((x + y) / 2.2) > -.3)
    a = a * (1 - .5 * g[..., None]); a = a * (1 - .7 * k[..., None]) + np.asarray(hexc(seam)) * .7 * k[..., None]; s.put('visor', np.clip(a, 0, 1).astype(np.float32), ro, kind, h=-.5 * g)


def twotone(s, outer, inner, at, seams=(), groove='#1a1412', ro=.5, thread=None):
    """a rim in two leathers, one round its outer edge, the other on the side to the driver (`at`: how far across it they meet), stitched across at `seams` (parts of the way from its top to its foot)"""
    w, h = s.flat('rim'); v, u = np.mgrid[0:h, 0:w]; u, v = (u + .5) / w, (v + .5) / h; m = step(at - .012, at + .012, v)[..., None]; a = hexc(outer) * (1 - m) + hexc(inner) * m; d = np.zeros((h, w), np.float32)
    line = np.exp(-((v - at) / .022) ** 2); d += .7 * line; k = .6 * line
    for q in seams: g = np.exp(-(((u - q) * w) / 1.6) ** 2); d += .6 * g; k = np.maximum(k, .45 * g)
    if thread: t = np.exp(-((v - at - .055) / .014) ** 2) * (np.sin(u * w / 3.2 * 2) > -.2); a = a * (1 - .7 * t[..., None]) + hexc(thread) * .7 * t[..., None]
    a = a * (1 + .007 * noise(w, h, 5, 4))[..., None]; a = a * (1 - k[..., None]) + hexc(groove) * k[..., None]; s.put('rim', np.clip(a, 0, 1).astype(np.float32), ro, VINYL, h=-d)


def glazed(s, cloth, panes, kind=NAP, **_):
    """a ceiling with windows in it, their blinds drawn (its box in parts of the ceiling, from the windscreen back): the roof over it is the vehicle's painted metal, and glass painted here was
    a window onto nothing. A blind is a panel of the same cloth, a little paler, sunk in a rolled frame, its pull at the front. Where a body has real glass the kit cuts the lining open and
    this is not used"""
    w, h = s.flat('roof'); v, u = np.mgrid[0:h, 0:w]; x, y = (u + .5) / w * 1320, (v + .5) / h * 1500; c = np.array(cloth, np.float32); a = knit(c, w, h, .011); hh = np.zeros((h, w), np.float32)
    for x0, y0, x1, y1 in panes:
        far = lambda cx, cy, hw, hd, r: np.hypot(np.maximum(np.abs(x - cx) - hw + r, 0), np.maximum(np.abs(y - cy) - hd + r, 0)) + np.minimum(np.maximum(np.abs(x - cx) - hw + r, np.abs(y - cy) - hd + r), 0) - r
        cx, cy, hw, hd = 660 * (x0 + x1), 750 * (y0 + y1), 660 * (x1 - x0), 750 * (y1 - y0); d = far(cx, cy, hw, hd, 60); q = 1320 / w
        roll = np.exp(-((d - 12) / 11) ** 2); gap = np.exp(-(d / max(4, q * .8)) ** 2); inn = 1 - step(-6, 2, d); shade = inn * np.exp(-np.clip(-d, 0, None) / 45)
        a = a * (1 + .05 * roll + .06 * inn - .20 * shade - .62 * gap)[..., None]; hh += 5 * roll - 5 * inn - 2 * gap
        p = far(cx, cy - hd + 62, 78, 15, 14); pull = 1 - step(-3, 1, p); lip = np.exp(-(p / max(3, q * .6)) ** 2); a = a * (1 - .30 * pull - .30 * lip)[..., None]; hh -= 4 * pull
    s.put('roof', np.clip(a, 0, 1).astype(np.float32), .95, kind, h=hh)


# ---------------------------------------------------------------- Avenue's own
def filled(a, m, grow=4, soft=3):
    """what a mask marks takes the nearest that it does not"""
    m = nd.binary_dilation(m > .5, iterations=grow); i = nd.distance_transform_edt(m, return_distances=False, return_indices=True); return np.where(m[..., None], blur(a[i[0], i[1]], soft), a).astype(np.float32)


def spots(a): h, w = a.shape[:2]; v, u = np.mgrid[0:h, 0:w]; return (u + .5) / w, (v + .5) / h
def corners(a, below, side=.16, thr=.40): u, v = spots(a); return filled(a, (v > below) & (np.minimum(u, 1 - u) < side) & (blur(lum(a), 1) < thr))      # (the plastic beside a seat's foot)


walnut = lambda a: step(.5, .75, (a[..., 0] - a[..., 2]) / (lum(a) + .02)) * (1 - step(.45, .6, lum(a)))
metal = lambda a: step(.34, .46, blur(lum(a), .7)) * (1 - step(.035, .07, np.ptp(blur(a, 1), -1)))
LEATHER, CREAM = (.55, VINYL), np.array([.74, .66, .545], np.float32)
hide = lambda a: like(a, step(.3, .45, blur(lum(a), 1)), CREAM)
trim = lambda a, k=1.0: like(a, step(.34, .5, blur(lum(a), 1)) * (1 - metal(a)) * (1 - walnut(a)), CREAM * k)
PX, PY = lambda x: (x - 43) / 914, lambda y: (y - 60) / 272


def top_(p):
    # the slots along the glass; the speaker's fine grille behind the screen
    p.slats(p.far(.5, 40, 330, 8, 8), 15, 0); d = p.far(.5, 300, 170, 34, 30); m = 1 - step(-3, 0, d); dots = step(.35, .75, np.sin(p.X / 7 * np.pi) * np.sin(p.Y / 7 * np.pi)); p.h -= m * (.5 + 1.0 * dots); p.dark = np.maximum(p.dark, m * (.12 + .42 * dots)); p.groove(d, 1.6, 1.2)


def dash(a):
    # the console's front goes (it is a part of its own): the dash's leather runs on behind it
    h, w = a.shape[:2]; a = trim(a, .86); a = mended(a, (PX(399), PY(272), PX(606), 1.0), (.72, .86, .92, .96), top=True)
    # the leather over it in its own tone, the studio's light off it: down to the silver line, and round the screen
    m = area(w, h, [(PX(x), PY(y)) for x, y in ((40, 55), (960, 55), (960, 153), (850, 151), (760, 148.8), (700, 140.7), (680, 138), (650, 132), (623, 127.3), (619, 119), (613, 107), (608, 99.5), (601, 93.5), (594, 91.5), (160, 91.5), (150, 98.5), (145, 107), (140, 117), (134, 130), (131, 137.5), (110, 143), (80, 150), (54, 152.5), (40, 153))])[..., None]
    dark = area(w, h, [(PX(x), PY(y)) for x, y in ((160, 95), (600, 95), (600, 176), (160, 176))])[..., None]; a = a * (1 - dark) + hexc('#07090b') * dark
    b = blur(a, 22); near = lum(a) / (lum(b) + .02); near = np.clip(near, .55, 1.6); c = hexc('#3f3531') * (np.clip(lum(b) / .5, .45, 1.2) ** .4 * near)[..., None]; return np.clip(a * (1 - m) + c * m, 0, 1).astype(np.float32)


def seat(a):
    # (the head rest's shadow and foot off its top, the piping drawn on behind them)
    w, h = SIZES['seat']; return hide(mended(even(recipe.clean(cut('S1-seats', CUTS['seat'], w, h))), ((211 - 171) / 158, 0, (289 - 171) / 158, (112 - 79) / 157), (.25, .22, .75, .29)))


def head(a):
    # (its back is a flat panel: the studio's shade in its seam comes up)
    u = spots(a)[0]; k = (np.median(lum(a)) / (blur(lum(a), 7) + .02)).clip(.8, 1.7) ** .75; return hide(np.clip(a * np.where(u > .5, k, 1)[..., None], 0, 1).astype(np.float32))


def back(a): u, v = spots(a); return hide(corners(filled(a, (u > .93) & (v > .08) & (v < .3) & (lum(a) < .62), 5), .85))


def hub(a):
    # (the paddles behind its spokes go)
    u, v = spots(a); return trim(filled(a, (np.minimum(u, 1 - u) < .19) & (v < .19) & (np.ptp(blur(a, 1), -1) < .085), 3), .97)


def bench(a):
    # its right place is the left one's mirror (no belt); its head rests are parts of their own: the cloth and its piping run on behind them
    h, w = a.shape[:2]; a = a.copy(); a[:, w - w // 2:] = a[:, :w // 2][:, ::-1]; u, v = spots(a)
    for x0, x1 in ((.110, .330), (.670, .890)): a = mended(a, (x0, 0, x1, .24), (.14, .24, .31, .31))
    return hide(a)


def door(a):
    # what is past the panel's own edge, the rubber round the door, takes the leather beside it
    u, v = spots(a); return trim(filled(a, (np.minimum(np.minimum(u, 1 - u), 1 - v) < .05) & (blur(lum(a), 1) < .30) & (v > .4) & ~((u > .66) & (u < .97) & (v < .96)), 3), .96)


def bay(t):
    # the covers beside the cowl, the panels down both sides and across the front; the engine's long cover, the brace over it, the towers
    t.box([(90, 90), (910, 90), (905, 135), (95, 135)], 262); t.box([(160, 142), (305, 142), (285, 200), (215, 285), (160, 275)], 236, soft=3); t.box([(695, 142), (860, 142), (880, 285), (800, 275), (720, 200)], 236, soft=3)
    t.box([(-5, 130), (140, 285), (88, 400), (90, 500), (150, 590), (215, 640), (215, 760), (-5, 760)], 238); t.box([(1005, 130), (862, 285), (912, 400), (910, 500), (850, 590), (785, 640), (785, 760), (1005, 760)], 238); t.box([(150, 632), (850, 632), (850, 760), (150, 760)], 246)
    t.box([(430, 170), (570, 170), (590, 300), (588, 505), (560, 526), (440, 526), (415, 505), (415, 420), (335, 410), (345, 290), (420, 235)], 226, soft=4); t.box([(225, 291), (775, 291), (775, 311), (225, 311)], 250)
    for x in (243, 755): t.disc(x, 330, 48, 206, 6)
    # the filter's box and its hose, the runners, the big hose, the pots and their caps, the fuses, the fan's shroud
    t.box([(142, 408), (252, 410), (240, 520), (165, 520), (115, 470)], 214, soft=3); t.tube([(250, 480), (300, 492), (350, 520), (385, 560)], 27, 205, 205, 196); t.box([(592, 228), (662, 240), (668, 420), (592, 425)], 188, soft=4); t.tube([(590, 508), (640, 506), (678, 545), (694, 612)], 17, 190, 194, 186)
    t.disc(767, 425, 30, 206, 12); t.disc(785, 543, 29, 210, 10); t.disc(214, 565, 21, 216, 8); t.disc(282, 597, 21, 226, 6); t.disc(147, 207, 19, 238, 6); t.box([(808, 405), (882, 408), (876, 500), (814, 500)], 216, soft=3); t.disc(650, 437, 21, 200, 8); t.disc(385, 225, 20, 196, 6)
    t.box([(385, 582), (615, 582), (665, 620), (335, 620)], 206, soft=2); t.tube([(715, 335), (722, 395), (708, 430)], 9, 196, 190); t.tube([(738, 480), (722, 560), (735, 615)], 9, 190, 196)


def paint():
    glass = area(*SIZES['dash'], [(.08, -.1), (.65, -.1), (.67, .40), (.075, .40)])
    with pale():
        s = car('S1', CUTS, form=top_, blocks=bay, plastic=LEATHER, cloth=LEATHER, face=.08, tone=(-1, -.5), sil=.9, cap=.02, bay_ro=.5,
                rules={'dash': [(walnut, .5, NONE), (metal, .45, NONE), (lambda a: (1 - step(.10, .16, blur(lum(a), 1))) * glass, .14, NONE)], 'door': [(walnut, .5, NONE), (metal, .45, NONE)], 'console': [(walnut, .5, NONE), (metal, .45, NONE)], 'hub': [(metal, .45, NONE)], 'valance': [(lambda a: np.ones(a.shape[:2], np.float32), .62, FINE)]},
                fix=dict(dash=dash, bench=bench, door=door, seat=seat, head=head, side=hide, padside=hide, back=back, benchpad=lambda a: calm(hide(a)), console=lambda a: trim(a, .97), hub=hub, pad=lambda a: calm(hide(corners(a, .85, .2)))),
                swatch=cells('#9c8768', '#bda686', '#b9a588', '#5b3f2b', '#8a775d', '#241f1e', cloth_kind=VINYL, cloth_ro=.55))
    twotone(s, '#3d302c', '#bda686', .42, (.276, .773)); w, h = s.flat('roof'); glazed(s, np.median(cut('S1-roof', CUTS['roof'], w, h), (0, 1)), [(.2, .21, .8, .50), (.215, .575, .785, .80)])
    ceiling = np.median(cut('S1-roof', CUTS['roof'], w, h), (0, 1)); plainvisor(s, ceiling, '#8d7a60', ro=.93); return s
