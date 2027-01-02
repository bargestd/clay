"""Redline's sheet, cut out of its own pictures (recipe.py). Its front seats are one piece with their head rest: `node tools/npc/seats.mjs H2 --own=420,160,70 --other=210,84,60 --light=54,18,16`
makes them as tall as any back is, and `pipeline/.venv/bin/python tools/npc/cabins/H2.py` after it draws them up to their real height (the kit's own head rest, the bench's, is then inside them)."""
import os, sys
sys.path[:0] = [p for p in (os.path.dirname(os.path.dirname(os.path.abspath(__file__))),) if p not in sys.path]
from recipe import *

FACE, TALL = .049, 1.375                                          # where the dash's face begins; the one-piece back over the kit's
SIZES = {**CAR, 'dash': (2048, 552), 'screens': (1024, 232), 'console': (200, 640), 'door': (736, 440), 'hub': (560, 416), 'seat': (368, 560), 'side': (224, 500), 'back': (352, 520), 'bench': (640, 256), 'benchpad': (560, 144), 'rear': (352, 168), 'roof': (160, 160), 'floor': (160, 160), 'visor': (304, 112)}
CUTS = dict(
    seat=[(176.5, 20), (323.5, 248)], pad=[(178, 170), (322, 233)], padfront=[(172, 250), (326, 283)], back=[(170, 353), (330, 602)], head=[(631, 380), (681, 412)], headback=[(631, 380), (681, 412)],
    side=[(21.5, 668, 654), (30, 671.5, 652), (50, 672, 648.5), (72, 671.5, 645), (80, 667, 644.5), (90, 672, 644), (100, 677, 643.5), (110, 680, 643.5), (120, 682, 644.2), (130, 684.5, 645.2), (140, 688, 646.6), (150, 692, 648.5), (160, 699.5, 650.5), (170, 707, 653), (180, 713, 655.6), (190, 718.5, 658.4), (200, 723, 661), (210, 726, 663.5), (220, 727, 666), (230, 724, 668.4), (240, 719, 671), (247, 716, 672.5)],
    padside=[(732, 257, 263), (750, 252, 262.5), (770, 243, 261), (790, 236.5, 260), (810, 236, 261), (830, 241, 266), (845, 250, 271), (852, 262, 270)],
    valance=[(676, 251, 274), (690, 247, 287), (705, 252, 294), (720, 259, 296), (740, 264, 297), (780, 262, 298), (800, 262, 298), (820, 264, 296), (835, 268, 290), (838.5, 271, 284)],
    bench=[(602, 393), (898, 550)], benchpad=[(549, 569), (951, 622)],
    dash=[(35, 76), (965, 316)], wheel=(216, 556), tube=11.5, hub=[(88, 500), (344, 690)], badge=(216.3, 558), console=[(437, 652), (437, 545), (963.5, 545), (963.5, 651)],
    door=[(224, 265), (806, 277), (806, 606), (291, 606)], roof=[(300, 250), (700, 420)], visor=[(252, 119), (410, 112), (410, 151), (254, 159)], lamp=[(452, 88), (552, 122)],
    floor=[(420, 508), (700, 517)], rear=[(275, 455), (440, 500)])
B = lambda x0, y0, x1, y1: ((x0 - 35) / 930, (y0 - 76) / 240, (x1 - 35) / 930, (y1 - 76) / 240)      # (a place on the dash's cut)
Y = lambda y: ((y - 76) if y < 139 else (y - 76) + 25 * min(1, (y - 139) / 11)) / 265                  # (and down it once the slab's ledge is let out)


def dash(a):
    # the two screens stand on it as things of their own, the column is the kit's, the gear lever too: the dash as it is beside them
    a = copied(a, B(683, 76, 813, 145), B(187, 76, 0, 0)[:2], True); a = copied(a, B(566, 76, 694, 145), B(437, 76, 0, 0)[:2]); a = copied(a, B(640, 130, 772, 153), B(435, 130, 0, 0)[:2])
    a = copied(a, B(645, 128, 812, 252), B(172, 128, 0, 0)[:2]); a = copied(a, B(745, 226, 902, 330), B(174, 226, 0, 0)[:2])
    a = copied(a, B(431, 253, 471, 294), B(480.5, 253, 0, 0)[:2]); a = without(a, B(474, 291, 526, 316))
    # (the slab as bright at one end as at the other, its vents left out of the reckoning)
    h, w = a.shape[:2]; x, y = np.meshgrid(35 + (np.arange(w) + .5) / w * 930, 76 + (np.arange(h) + .5) / h * 240); own = 1 - np.maximum.reduce([1 - step(31, 35, np.hypot(x - c, y - 182)) for c in (84, 397, 465, 533.5, 602, 916)]); own = own * step(50, 54, x) * (1 - step(946, 950, x)); k = step(139, 141, y) * (1 - step(234, 237, y)) * own
    s = 28 * w / 930; l = blur(lum(a), 2); g = lambda q, z: nd.gaussian_filter1d(q, z, axis=1, mode='nearest'); near = g(l * own, s) / (g(own, s) + 1e-3); a = a * (1 - k + k * np.clip((l * own).sum(1, keepdims=True) / own.sum(1, keepdims=True) / (near + .01), .4, 2.2))[..., None]
    # (the picture sees the slab's ledge from low down: it gets the room it has; the studio's lamp on the shelf's edge is taken down)
    h = a.shape[0]; y = np.interp((np.arange(h) + .5) / h * 265, [0, 63, 99, 265], [0, 63, 74, 240]) / 240 * h - .5; i = np.clip(np.floor(y).astype(int), 0, h - 2); t = np.clip(y - i, 0, 1)[:, None, None]; a = (a[i] * (1 - t) + a[i + 1] * t).astype(np.float32)
    # (the slab's weave laid anew at one size all over it, on the light the picture has: the picture's own is drawn out on the ledge and broken where the column was; its vents stay)
    w = a.shape[1]; x, y = np.meshgrid(35 + (np.arange(w) + .5) / w * 930, 76 + (np.arange(h) + .5) / h * 265); Yb = lambda v: 76 + Y(v) * 265
    vent = np.maximum.reduce([1 - step(31.5, 36, np.hypot(x - c, y - Yb(182))) for c in (84, 397, 465, 533.5, 602, 916)]); m = step(Yb(139) - 1, Yb(139) + 2, y) * (1 - step(Yb(237) - 2, Yb(237) + 1, y)) * (1 - vent)
    X, V = np.meshgrid(np.arange(w), np.arange(h)); T = 5; i, j = X // T, V // T; warp = (i + j) % 4 < 2; across = np.where(warp, X % T, V % T) / (T - 1) - .5; tow = np.where(warp, 1.26, .74) * (1 - .9 * across ** 2) + .05 * noise(w, h, 3, 5)
    row = np.median(blur(lum(a), 3)[:, int(.72 * w):int(.92 * w)], 1); row = nd.gaussian_filter1d(row, 2); wide = 1 + .10 * noise(w, h, 260, 9); c = (row[:, None] * wide * tow)[..., None] * hexc('#5c6064') / lum(hexc('#5c6064')[None, None])[0, 0]; a = a * (1 - m[..., None]) + c * m[..., None]
    v = (np.arange(h) + .5) / h * 265 + 76; return a * (.42 + .58 * step(90, 102, v))[:, None, None]


def console(a):
    # (the lever stands on it as a thing of its own: its knob's picture goes, the gaiter closes over it)
    h, w = a.shape[:2]; u, v = np.meshgrid(652 - (np.arange(w) + .5) / w * 107, 437 + (np.arange(h) + .5) / h * 526.5); d = np.hypot(u - 598, v - 574); m = (1 - step(17, 21, d))[..., None]
    return a * (1 - m) + knit(np.median(a[(d > 21) & (d < 25)], 0) * .8, w, h, .05) * m


SPOKES = [(112, 526.5), (172, 533), (166, 572), (110.5, 555.5)], [(260, 533), (319, 526.5), (322.5, 556), (266, 572)], [(190, 604), (242, 604), (229.8, 686), (203, 686)]
DRILLED = (123.5, 544, 5.9), (147.5, 548.5, 8.7), (285, 548.5, 8.2), (308.5, 544, 5.9), (216.5, 629.5, 8.7), (216, 652.5, 6.5), (216, 672, 4.7)


def hub(_):
    # the metal is as pale as the wall: said where it is, its holes too
    w, h = SIZES['hub']; (x0, y0), (x1, y1) = CUTS['hub']; a = cut('H2-dash', CUTS['hub'], w, h); u, v = np.meshgrid(x0 + (np.arange(w) + .5) / w * (x1 - x0), y0 + (np.arange(h) + .5) / h * (y1 - y0))
    metal = area(w, h, *[[((x - x0) / (x1 - x0), (y - y0) / (y1 - y0)) for x, y in p] for p in SPOKES]); wall = nd.binary_dilation((blur(lum(a), .8) > .6) & (metal < .5), iterations=3) | (nd.binary_dilation(metal < .5, iterations=2) & (np.ptp(blur(a, .8), -1) > .13))
    out = np.maximum(blur(wall.astype(np.float32), 1), 0) * (metal < .98); a = a * (1 - out[..., None]) + hexc('#1b1d1f') * out[..., None]
    for x, y, r in DRILLED: d = np.hypot(u - x, v - y) / r; m = 1 - step(.88, 1.06, d); a = a * (1 - m[..., None]) + hexc('#0b0c0d') * m[..., None]
    return a.astype(np.float32)


def displays(w, h):
    """its two wide screens (1 Jan 2027, in place of two small square ones): the driver's, what the engine turns bent round the speed, the gear in its gap; the middle's, the way on a map, what is playing.
    What moves on them when it is driven lies over this (`live` in H2.json; src/workers/instruments.ts): a place changed here is changed there"""
    from U2 import Drawn
    d = Drawn(w, h, '#07090b', 4); red, dim, ink, card = '#e0343c', '#8b9198', '#eef1f4', '#12161a'; cx, cy = 245, 124
    d.arc(cx, cy, 108, 150, 390, '#262c32', 12); d.arc(cx, cy, 108, 150, 174, '#dfe4e8', 12); d.arc(cx, cy, 108, 345, 390, red, 12)
    for k in range(17): t = np.radians(150 + 15 * k); b = k % 2 == 0; d.line([(cx + 92 * np.cos(t), cy + 92 * np.sin(t)), (cx + (85 if b else 88) * np.cos(t), cy + (85 if b else 88) * np.sin(t))], red if k > 13 else '#cfd5da', 2.2 if b else 1.2)
    for k in range(9): t = np.radians(150 + 30 * k); d.text(cx + 75 * np.cos(t), cy + 75 * np.sin(t), str(k), 12.5, red if k > 6 else '#cfd5da')
    d.text(cx, 112, '0', 58); d.text(cx, 150, 'km/h', 14, dim); d.text(cx, 192, 'N', 30, red)
    for x0, y0, name, v in ((14, 62, 'Trip', '0.0 km'), (14, 122, 'Heading', 'N 0\u00b0'), (366, 62, 'Outside', '31\u00b0'), (366, 122, 'Engine', '92 \u00b0C')): d.box(x0, y0, x0 + 110, y0 + 52, card, 8); d.text(x0 + 12, y0 + 15, name, 11, dim, 'lm'); d.text(x0 + 12, y0 + 35, v, 17, ink, 'lm')
    d.text(26, 34, '14:20', 20, ink, 'lm'); d.box(394, 22, 476, 47, red, 12); d.text(435, 34.5, 'Sport', 14, '#ffffff')
    d.way((508, 10, 868, 222), '#171d23', '#3d4751', red, 10); d.box(520, 22, 610, 50, '#0a0d10', 7); d.text(565, 36, '350 m', 16)
    d.box(880, 10, 1012, 74, card, 9); d.text(946, 42, '14:20', 30); d.box(880, 82, 1012, 222, card, 9); d.box(892, 94, 930, 132, red, 6); d.disc(911, 113, 10, '#5a1216'); d.text(939, 105, 'Highlife', 14, an='lm'); d.text(939, 123, '90.5 FM', 12, dim, 'lm')
    d.box(892, 150, 1000, 153, '#333b43', 1); d.box(892, 150, 950, 153, red, 1); d.poly([(939, 176), (939, 200), (958, 188)], ink); d.poly([(914, 178), (914, 198), (898, 188)], dim); d.poly([(980, 178), (980, 198), (996, 188)], dim); return d.done()


def _face(n): f = ImageFont.truetype(f'{ROOT}/pipeline/cache/fonts/PlusJakartaSans-VariableFont_wght.ttf', round(n)); f.set_variation_by_axes([700]); return f


def cushions(a):
    # (seen low in the picture: its light and its lines kept, the stuff itself laid on at its own size)
    h, w = a.shape[:2]; r = np.clip(noise(w, h, 1.6, 3) * .022 + noise(w, h, 7, 4) * .012 + noise(w, h, 24, 6) * .012, -.1, .1); return (nd.gaussian_filter(a, (1.4, .5, 0), mode='nearest') * (1 + r)[..., None]).astype(np.float32)


def rear(a):
    # behind the back seat: dark carpet, split in two, the red brace across it
    h, w = a.shape[:2]; o = knit(hexc('#1b1c1e'), w, h, .05); v = (np.arange(h) + .5) / h; o[:, int(.595 * w):int(.603 * w)] *= .35
    c = cut('H2-boot', [(240, 430), (760, 455)], w, round(.17 * h)); y = round(.52 * h); o[y:y + c.shape[0]] = c; s = round(.05 * h); o[y + c.shape[0]:y + c.shape[0] + s] *= np.linspace(.45, 1, s)[:, None, None]; return o


def bay(t):
    # the cowl; the wings, the towers, the rails and the panel across the front; the coolant's pot, the motor's cover, the pipe to the filter's box, the battery, the fuses, the pots, the mount
    t.box([(70, 60), (930, 60), (960, 140), (40, 140)], 268); t.box([(70, 150), (190, 150), (215, 200), (200, 240), (80, 250)], 190, paint=True); t.box([(805, 145), (925, 160), (935, 245), (850, 245), (800, 215)], 190, paint=True)
    t.box([(-5, 145), (58, 148), (45, 425), (-5, 430)], 236, paint=True); t.box([(942, 148), (1005, 145), (1005, 430), (955, 425)], 236, paint=True)
    t.box([(20, 440), (60, 440), (110, 520), (200, 595), (190, 640), (120, 600), (40, 500)], 236); t.box([(940, 440), (985, 440), (960, 500), (880, 600), (810, 640), (800, 595), (890, 520)], 236); t.box([(200, 625), (800, 625), (830, 690), (170, 690)], 245)
    for x in (147, 852): t.disc(x, 178, 28, 214)
    t.disc(148, 312, 58, 214, 14); t.disc(138, 295, 29, 236, 5); t.box([(290, 262), (320, 248), (545, 248), (575, 280), (578, 400), (555, 440), (310, 440), (282, 400)], 234, soft=3); t.disc(330, 330, 27, 240)
    t.tube([(545, 230), (580, 226), (610, 252), (632, 300), (638, 350), (640, 390)], 26, 214, 222, 220, 214); t.box([(612, 385), (788, 388), (800, 505), (605, 500)], 226, 190); t.box([(600, 495), (815, 498), (815, 520), (605, 515)], 170); t.box([(670, 200), (775, 200), (797, 365), (675, 355)], 206); t.box([(840, 258), (925, 258), (932, 380), (855, 372)], 212); t.box([(805, 250), (840, 250), (845, 355), (812, 355)], 200)
    t.box([(612, 205), (655, 205), (658, 262), (615, 262)], 190); t.disc(638, 232, 17, 212, 4); t.box([(255, 565), (740, 565), (735, 622), (262, 622)], 232); t.disc(795, 555, 32, 206, 8); t.box([(178, 385), (215, 385), (212, 470), (182, 470)], 170); t.disc(273, 425, 17, 180); t.box([(300, 450), (520, 455), (505, 500), (320, 500)], 160, 110)
    t.tube([(178, 290), (180, 345), (215, 355), (250, 320), (300, 290)], 8, 205, 200, 190, 200); t.tube([(285, 185), (260, 240), (240, 300)], 8, 190, 200, 190); t.tube([(215, 540), (260, 535), (340, 560)], 10, 180, 190, 190); t.tube([(555, 450), (545, 510), (570, 545), (730, 545), (745, 575)], 8, 190, 180, 185, 200, 200); t.tube([(163, 395), (155, 480), (175, 530), (205, 545)], 8, 185, 170, 180)


METAL = [(60, 150), (225, 150), (235, 235), (70, 260)], [(800, 145), (940, 150), (940, 250), (850, 250), (795, 215)], [(-5, 145), (58, 148), (45, 430), (-5, 430)], [(942, 148), (1005, 145), (1005, 430), (955, 430)]


def paint():
    pale = lambda a: step(.36, .5, blur(lum(a), .8)) * (1 - step(.10, .18, np.ptp(blur(a, .8), -1))); red = lambda a: step(.45, .7, (a[..., 0] - a[..., 2]) / (lum(a) + .02)) * step(.08, .14, lum(a))
    w, h = SIZES['dash']; band = lambda y0, y1, x0=0, x1=1: area(w, h, [(x0, (Y(y0) - FACE) / (1 - FACE)), (x1, (Y(y0) - FACE) / (1 - FACE)), (x1, (Y(y1) - FACE) / (1 - FACE)), (x0, (Y(y1) - FACE) / (1 - FACE))])
    dw, dh = SIZES['door']; suede = area(dw, dh, [(.02, .27), (.62, .235), (.72, .28), (.66, .40), (.60, .475), (.03, .49)])
    # (the vehicle's own metal is a dark grey in the picture, as its plastic is: said where it is, and brought up for its paint to be laid on)
    p = pic('H2-bonnet'); k = p.shape[1] / 1000; m = Image.new('L', (p.shape[1], p.shape[0])); [ImageDraw.Draw(m).polygon([(x * k, y * k) for x, y in q], fill=255) for q in METAL]; m = (np.asarray(m) > 0) & (lum(p) > .17); m = blur(m.astype(np.float32), 1.5)[..., None]; p[...] = p * (1 - m) + np.minimum(lum(p)[..., None] * 1.5, .66) * m
    front = np.median(cut('H2-seats', [(183, 180), (191, 215)], 40, 160), (0, 1))
    def holes(n):
        # (the belt's two openings: dark, not the wall)
        a = clean(cut('H2-seats', CUTS[n], *SIZES[n]), 7); m = nd.binary_dilation((blur(lum(a), .8) > .7) & (np.ptp(blur(a, .8), -1) < .14), iterations=4); m = blur(m.astype(np.float32), 1)[..., None]; return (a * (1 - m) + hexc('#0c0d0e') * m).astype(np.float32)
    def leather(a, k=.8):
        # (as dark as the front; the wall's light on an edge is taken down to the leather's own)
        a = like(a, step(.1, .16, lum(a)), front * k); l = lum(a); top = 1.35 * lum(front[None, None])[0, 0] * k; low = np.where(l > top, top + (l - top) * .25, l); return (a * (low / (l + 1e-4))[..., None]).astype(np.float32)
    def bench(a):
        # (the picture's head rests, the belt and its tongue: the kit makes its own head rests)
        q = lambda x0, y0, x1=0, y1=0: ((x0 - 602) / 296, (y0 - 393) / 157, (x1 - 602) / 296, (y1 - 393) / 157); a = copied(a, q(786, 393, 816, 550), q(684, 393)[:2], True)
        h, w = a.shape[:2]; m = area(w, h, *[[(q(x, y)[0], q(x, y)[1]) for x, y in ((x0 - 1, 412), (x0 + 8, 402), (x0 + 16, 390), (x1 - 16, 390), (x1 - 8, 402), (x1 + 1, 412), (x1 + 1, 423), (x0 - 1, 423))] for x0, x1 in ((620, 688), (813, 881))])[..., None]
        a = a * (1 - m) + knit(np.median(a[int(.17 * h):int(.25 * h), int(.10 * w):int(.24 * w)], (0, 1)), w, h, .07) * m
        a = copied(a, q(722, 418, 778, 440), q(718, 394)[:2]); a = without(a, q(720, 410, 780, 417))
        # (its top edge is leather from end to end)
        h, w = a.shape[:2]; m = (1 - step(.045, .075, (np.arange(h) + .5) / h))[:, None, None]; return (a * (1 - m) + knit(np.median(a[int(.3 * h):int(.6 * h), int(.44 * w):int(.56 * w)], (0, 1)) * 1.05, w, h, .03) * m).astype(np.float32)
    s = car('H2', CUTS, plastic=(.6, FINE), cloth=(.5, VINYL), form=lambda p: (p.slats(p.far(.5, 40, 560, 8, 8), 15, 0), p.groove(p.far(.76, 300, 170, 100, 30)), *[p.slats(p.far(u, 330, 60, 22, 10, k * -.3), 13, k * .5) for u, k in ((.085, 1), (.915, -1))]), blocks=bay, face=FACE, tone=(0, .02), sil=.93, cap=.012,
        rules={'*seat': [(red, .5, NONE)], 'seat': [(area(*SIZES['seat'], [(.20, .43), (.80, .43), (.78, .60), (.80, .99), (.20, .99), (.22, .60)]), .93, NAP), (red, .5, NONE)], 'pad': [(area(*SIZES['pad'], [(.21, 0), (.79, 0), (.79, .74), (.88, .76), (.88, 1), (.12, 1), (.12, .76), (.21, .74)]), .93, NAP)],
               'bench': [(area(*SIZES['bench'], [(.04, .18), (.32, .18), (.31, .99), (.04, .99)], [(.68, .18), (.96, .18), (.96, .99), (.69, .99)]), .93, NAP)], 'dash': [(band(80, 124), .93, NAP), (band(139, 237), .42, NONE), (pale, .35, NONE), (red, .4, NONE)], 'door': [(suede, .93, NAP), (pale, .4, NONE)], 'hub': [(pale, .3, NONE)], 'console': [(pale, .35, NONE)], 'back': [(red, .5, NONE), (lambda a: np.ones(a.shape[:2]), .62, VINYL)]},
        fix=dict(dash=dash, rear=rear, bench=bench, seat=lambda a: even(holes('seat')), benchpad=cushions, back=lambda a: leather(holes('back'), .6), side=lambda a: leather(clean(a, 6)), padside=leather, hub=hub, console=console), swatch=cells('#26282b', '#2e3134', '#212223', '#b3202a', '#1b1d1f', '#131415', cloth_kind=VINYL, cloth_ro=.5))
    w, h = SIZES['screens']; s.put('screens', displays(w, h), .16, NONE, h=np.zeros((h, w)))
    # (the shelf is suede; the rim is stitched in red along its inner side)
    x, y, w, h = s.at('top'); q = np.s_[y:y + h, x:x + w]; soft = s.k[q] != NONE; s.ro[q] = np.where(soft, .93, s.ro[q]); s.k[q] = np.where(soft, NAP, s.k[q]); s.rgb[q] *= hexc('#2b2d30') / np.median(s.rgb[q], (0, 1)) * (1 + .035 * noise(w, h, 14, 21) + .02 * noise(w, h, 4, 22))[..., None]
    x, y, w, h = s.at('rim'); u = np.arange(w) % 10; k = (step(-.5, 1, u) * (1 - step(6, 7.5, u)))[None] * np.exp(-((np.arange(h) - .9 * h) / 1.5) ** 2)[:, None]; q = np.s_[y:y + h, x:x + w]; s.rgb[q] = s.rgb[q] * (1 - k[..., None]) + hexc('#a8222b') * k[..., None]
    return s


def draw_up(f, tall=TALL):
    """the one-piece back drawn up to its real height, thinner to its top (a piece: its count of corners and of faces, each corner 14 bytes, each face 6)"""
    b = bytearray(open(f, 'rb').read()); at = 0
    for level in range(3):
        nv, nt = np.frombuffer(bytes(b[at:at + 4]), '<u2'); v = np.frombuffer(bytes(b[at + 4:at + 4 + nv * 14]), np.uint8).reshape(nv, 14).copy(); p = v[:, :6].copy().view('<i2').astype(np.float64) / 20000; n = v[:, 6:9].copy().view(np.int8).astype(np.float64)
        if p[:, 1].max() > .62: print('drawn up before'); return
        t = p[:, 1] / .6; k = 1 - .42 * step(.58, .86, t); off = -.012 * step(.6, .9, t); p[:, 0] = p[:, 0] * k + off; p[:, 1] *= tall; n[:, 0] /= k; n[:, 1] /= tall; n /= np.linalg.norm(n, axis=1, keepdims=True)
        v[:, :6] = np.round(p * 20000).astype('<i2').view(np.uint8).reshape(nv, 6); v[:, 6:9] = np.round(n * 127).astype(np.int8).view(np.uint8); b[at + 4:at + 4 + nv * 14] = v.tobytes(); at += 4 + int(nv) * 14 + int(nt) * 6
    open(f, 'wb').write(b); print('drawn up', f)


if __name__ == '__main__': draw_up(f'{NUMBERS}H2.seats.bin')
