"""Longroad's sheet, the intercity coach, cut out of its own pictures (recipe.py; what it shares with the city bus is in B1.py). `python tools/npc/cabins/B2.py`: its seats again (tools/npc/seats.mjs),
then brought to its own side view"""
import subprocess, sys, os
if __name__ == '__main__': sys.path[:0] = [os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from recipe import *
from C2 import Face, displays, edged, filled, prepared
from B1 import strip, lay, kept, inside, openings, shaped, flat_lit, board, rounded

SIZES = {**{k: v for k, v in CAR.items() if k not in ('console', 'rear')}, 'dash': (2048, 560), 'hub': (464, 306), 'stack': (416, 256), 'door': (512, 448), 'sdoor': (832, 320), 'roof': (448, 512), 'floor': (192, 512), 'seat': (352, 592), 'back': (352, 592), 'side': (128, 512),
         'padside': (320, 112), 'pad': (352, 320), 'head': (64, 32), 'screens': (578, 164), 'bench': (96, 48), 'benchpad': (96, 24), 'lamp': (96, 32), 'valance': (160, 56), 'visor': (224, 96)}

# ------------------------------------------------------------------ its seat: head and back in one, drawn 36 longer (12 cm) where it is plain: down, up again and down, so that its weave is as it was
Q, TALL, Y0 = 18.0, 232.0, 690.0; MORE = 2 * Q
LEFT = [(183, 33.7), (160, 35.2), (150, 36.6), (143.5, 38.8), (138.2, 42.5), (133.4, 49.5), (130.2, 59), (128.3, 70), (127.1, 83), (125.9, 100), (124, 118), (122.3, 140), (121.2, 160), (120.8, 180), (121, 195), (121.2, 206), (121.2, 230)]
REAR = [(181.8, 361.8), (160, 362.9), (145, 364.9), (138.8, 366), (135.4, 368.4), (132, 374), (128.6, 384), (125.6, 397), (123.3, 415), (122.2, 435), (121, 455), (119.8, 475), (118.9, 492), (118.5, 510), (119, 530), (119.6, 545), (120.4, 560)]
zz = lambda s, b: np.where(s <= b, s, np.where(s <= b + Q, 2 * b - s, s - MORE))


def level(a, k, box, mid):
    """a stretch of a seat's picture with its shading running evenly from its top to its foot, as its `mid`dle has it: no band where its cloth was turned"""
    x0, y0, x1, y1 = [round(q * k) for q in box]; i, j = round(mid[0] * k), round(mid[1] * k); l = nd.gaussian_filter1d(lum(a[y0 - 20:y1 + 20, i:j]).mean(1), 1.2 * k, mode='nearest')[20:-20]; g = np.linspace(l[0], l[-1], len(l)) / np.maximum(l, .02); a[y0:y1, x0:x1] = np.clip(a[y0:y1, x0:x1] * g[:, None, None], 0, 1); return a


def seats_(a, k):
    src, a = a, strip(a, k, 300); low = lambda l, y0, at, by: [(x + by, y - y0 + Y0 + (MORE if y > at else 0)) for x, y in l]
    front = low(LEFT, 33.7, 186, 90 - 183); a = lay(a, k, src, (10, Y0 - 4, 170, Y0 + 244), lambda x, y: (183 - np.abs(x - 90), (lambda s: np.where(s > 204, 408 - s, s))(zz(y - Y0 + 33.7, 186)))); a = level(a, k, (10, Y0 + 108, 170, Y0 + 238), (62, 118)); a = kept(a, k, (10, Y0 - 4, 170, Y0 + 244), edged(front + [(28.2, Y0 + 250)], 90))
    rear = low(REAR, 361.8, 428, 270 - 181.8); a = lay(a, k, src, (190, Y0 - 4, 350, Y0 + 244), lambda x, y: (x - 270 + 181.8, zz(y - Y0 + 361.8, 428))); a = level(a, k, (190, Y0 + 16, 350, Y0 + 103), (225, 315)); a = kept(a, k, (190, Y0 - 4, 350, Y0 + 244), edged(rear + [(208.6, Y0 + 250)], 270))
    # the cushion's cloth: the back's own middle, beside itself and under itself, turned each time
    tri = lambda q, n: n - np.abs(q % (2 * n) - n); a = lay(a, k, src, (380, Y0, 510, Y0 + 130), lambda x, y: (153 + tri(x - 380, 59), 136 + tri(y - Y0, 62)))
    # its side, from behind the piping to the back: where the arm rest is (159 to 191) and under it what is over it, turned up and down
    F, R = lambda y: np.interp(y, [38, 45, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 165, 190, 200, 210], [594, 597, 598.5, 599, 598.3, 597, 595.3, 595.5, 597.6, 602.4, 608, 614.6, 621, 626.8, 629, 635.4, 636, 634.6]), lambda y: np.interp(y, [41, 45, 60, 80, 100, 120, 140, 155, 170, 190, 210], [569.6, 568.6, 568.8, 570.6, 574, 582, 589.4, 595, 600.6, 605.6, 610.4])
    def side(x, y): s = np.maximum(y - Y0 + 33.7, 42); s = np.where(s > 157, 130 + tri(s - 157 + 27, 27), s); u = (x - 560) / 40; f, b = F(s) - 2.2, R(s) + 2.6; return f + (b - f) * u, s
    return lay(a, k, src, (560, Y0, 600, Y0 + TALL), side)


# ------------------------------------------------------------------ its dash
LIP = ([24, 52, 60, 80, 110, 150, 165, 185, 230, 265, 310, 346, 362, 381, 420, 465, 520, 563, 620], [123, 116, 110.5, 102.4, 94, 84.4, 79.6, 75.6, 72.5, 72, 73.5, 77, 81, 86.5, 93.4, 100.4, 112, 122.4, 136])
RAIL = ([24, 40, 100, 158, 206, 322, 362, 402, 420, 500, 597, 613, 620], [220, 219, 216.5, 211, 210, 207.5, 209.5, 215, 218, 230, 244, 241, 240])                 # the bright strip's upper edge, the driver's
FAR = ([612, 664, 680, 700, 760, 966], [230, 207, 202, 199, 196, 193]); OVER = ([612, 690, 800, 870, 886, 898, 966], [98, 97, 104.5, 110, 114, 139, 141])      # and the other place's; where its face begins there
SET = [(54, 117.4), (61, 111.6), (80, 103.5), (110, 95.2), (150, 85.6), (165, 80.8), (185, 76.8), (230, 73.5), (265, 73), (310, 74.5), (346, 78), (362, 82), (381, 87.5), (420, 94.4), (465, 101.4), (520, 113), (563, 123.4), (585, 134), (597, 148), (604, 165), (607.5, 190), (610.5, 225), (612, 240), (612, 258), (597, 252.6), (500, 238.2), (402, 223),
       (402, 305), (339.5, 302.4), (327.5, 268), (325, 237.5), (225, 237.5), (225, 300.4), (130, 305), (119, 296), (104, 274.6), (98, 225.4), (37, 230.6), (27, 230.6), (28, 215), (31.6, 190), (35.8, 166), (41, 146), (48, 128)]
X0, X1, UP, FOOT, ROD = 24.0, 966.0, 27.0, 235.0, 135.0; AT = (20.0, 790.0)      # the dash put together: across the picture, over its lip, under it; how deep under its lip the strip is


def dash_(a, k):
    """the driver's place and the other as one dash: the long lip drawn level, the bright strip level under it. Out of it: the microphone and its lead, the guide's folded seat (plain board as beside them),
    the console, which is the kit's own"""
    # (the wheel: its left half on both sides, its right spoke is as bright as the wall there; the leather from under the maker's plate over it)
    i, j, p, q = [round(z * k) for z in (251.2, 388, 508, 692)]; Y, X = np.mgrid[p:q, i:j] / k; m = step(137, 134, np.hypot(X - 251.2, Y - 557))[..., None]; a[p:q, i:j] = a[p:q, i:j] * (1 - m) + a[p:q, 2 * i - j:i][:, ::-1] * m
    i, j, p, q = [round(z * k) for z in (207, 295.4, 541, 569)]; Y, X = np.mgrid[p:q, i:j] / k; m = (step(208, 212, X) * step(294.4, 290.4, X) * step(541, 545, Y))[..., None]; a[p:q, i:j] = a[p:q, i:j] * (1 - m) + a[q:2 * q - p, i:j][::-1] * m
    src = a; out = strip(a, k, 300); w = X1 - X0; box = (AT[0], AT[1] - UP, AT[0] + w, AT[1] + FOOT); tri = lambda q, n: n - np.abs(q % (2 * n) - n)
    def wall(X, Y):
        px, d = X - AT[0] + X0, Y - AT[1]; sx = np.where(px < 676, 664 + tri(px - 676, 12), px); up = ROD - d; sx = np.where((up < 4) & (px < 726), 726 + tri(726 - px, 200), sx); up = np.where((up < 0) & (px < 608), np.where(up > -23, -23 - tri(23 + up, 10), up), up); s = np.interp(sx, *FAR); o = np.interp(np.maximum(px, 676), *OVER); hi = np.where(up <= 58, s - up, s - 58 - (np.maximum(up, 58) - 58) * (s - 58 - o) / (ROD - 58))
        # (under the strip: the board beside the folded seat, a lid drawn in it)
        return np.where(up < -17, np.where(px < 898, 899 + tri(px - 898, 6), np.minimum(px, 957)), sx), np.where(up < -17, 193.6 - up, np.maximum(hi, o - 4))
    W = lay(out.copy(), k, src, box, wall)
    def mine(X, Y): px, d = X - AT[0] + X0, Y - AT[1]; l, r = np.interp(px, *LIP), np.interp(px, *RAIL); d = np.maximum(d, 1.2); return px, np.where(d < ROD, l + d * (r - l) / ROD, r + d - ROD)
    D = lay(out.copy(), k, src, box, mine); M = lay(np.zeros_like(out), k, np.repeat(nd.minimum_filter(inside(a, k, SET), 5)[..., None], 3, 2), box, mine)
    q = np.s_[round(box[1] * k):round(box[3] * k), round(box[0] * k):round(box[2] * k)]; m, W, D = M[q][..., :1], W[q], D[q]; Y, X = np.mgrid[0:m.shape[0], 0:m.shape[1]]; d, px = (Y + .5) / k - UP, (X + .5) / k + X0
    # (the studio's lamp off the top of the other place: as dark as its foot is; the lid's own lines)
    l = blur(lum(W), 9 * k); g = np.clip(.262 / np.maximum(l, .02), .2, 1.25); g = np.where((d < ROD - 2), g, 1 - (1 - g) * step(ROD, ROD - 6, d)); W = W * blur(g.astype(np.float32), 3)[..., None]; q0 = (d < ROD - 2)[..., None]; W = np.where(q0, W * np.array([.98, 1., 1.03]), W)
    W = W * (1 - .6 * np.exp(-((px - 698) / .8) ** 2) * (d > ROD + 37))[..., None]
    left = 1 - step(300, 330, px); under = np.maximum(left, (1 - step(606, 640, px)) * step(166, 190, d)); far = nd.distance_transform_edt(m[..., 0] < .5) / k; W = W * (.5 + .5 * step(0, 13, far))[..., None]; W = W * (1 - under[..., None]) + hexc('#0c0d0f') * under[..., None]
    out[q] = W * (1 - m) + D * m; return out


TEAL, PALE = '#4bb7cf', '#dfe6ea'
def dials():
    f = Face(344, 164, '#07090c'); f.box(2, 2, 342, 162, '#07090c', 14); f.glow(172, 150, 130, 60, '#12465a', .8); f.dial(74, 84, 60, ['0', '20', '40', '60', '80', '100', '120'], .02, '#e9f3f6', n=4, size=10); f.dial(270, 84, 60, ['0', '5', '10', '15', '20', '25'], .20, '#e9f3f6', red=.84, n=5, size=10)
    f.text(74, 101, '0', 20); f.text(74, 117, 'km/h', 8, '#8fa2ab'); f.text(270, 110, 'x100', 8, '#8fa2ab'); f.text(172, 26, '06:45', 14); f.text(172, 43, '27\u00b0', 10, '#8fa2ab'); f.text(172, 74, 'N', 22, TEAL)
    for i, (t, q) in enumerate((('Air', .82), ('Fuel', .91))): y = 104 + i * 15; f.text(143, y, t, 8, '#8fa2ab', 'lm'); f.box(166, y - 2, 204, y + 2, '#22303a', 2); f.box(166, y - 2, 166 + 38 * q, y + 2, TEAL, 2)
    return f.done()


def way():
    """the road ahead: Accra to Kumasi"""
    f = Face(226, 164, '#0b0f14'); f.box(0, 0, 226, 164, '#101a21', 6)
    for p, c, w in (([(0, 120), (70, 112), (150, 130), (226, 118)], '#1f3640', 5), ([(30, 164), (52, 90), (40, 30), (60, 0)], '#1f3640', 5), ([(226, 40), (150, 52), (52, 90)], '#1f3640', 4), ([(128, 164), (120, 118), (96, 84), (104, 48), (88, 30)], TEAL, 6)): f.line(p, c, w)
    f.poly([(120, 104), (129, 124), (120, 119), (111, 124)], '#ffffff'); f.dot(88, 28, 6, '#e0b25a')
    f.box(6, 6, 220, 28, '#0b1318', 5); f.text(14, 17, 'Kumasi', 11, '#ffffff', 'lm'); f.text(212, 17, '248 km', 10, PALE, 'rm'); f.box(150, 60, 220, 104, '#0b1318', 5); f.text(185, 75, '4 h 10', 13); f.text(185, 92, '10:55', 10, '#9fb0b8'); return f.done()


def roof_(a, k):
    """the lockers' arms are left out of the gap beside them: what is a little further on in it"""
    for x0, x1 in ((382.6, 401), (599, 617.4)):
        for y0, y1 in ((380, 408), (574, 604)): i, j, p, q = round(x0 * k), round(x1 * k), round(y0 * k), round(y1 * k); m = (step(0, 6, np.arange(q - p)) * step(0, 6, np.arange(q - p)[::-1]))[:, None, None]; a[p:q, i:j] = a[p:q, i:j] * (1 - m) + a[p + (q - p) * 2:q + (q - p) * 2, i:j][:q - p] * m
    return a


prepared('B2-seats', seats_); prepared('B2-dash', dash_); prepared('B2-roof', roof_)
CUTS = dict(
    seat=[(26.4, Y0), (153.6, Y0 + TALL)], back=[(205.2, Y0), (334.8, Y0 + TALL)], pad=[(381, Y0), (509, Y0 + 119)], padfront=[(119.6, 215.4), (244.6, 253)], head=[(160, 45), (200, 65)], headback=[(160, 375), (200, 395)],
    side=[(Y0, 560, 600), (Y0 + TALL, 560, 600)], padside=[(618, 223, 250), (624, 218.4, 262), (640, 217.6, 266.6), (660, 218.8, 268), (690, 217.4, 266.6), (705, 216.6, 263), (716, 216.6, 255.6), (728, 217.4, 252), (738, 221, 250), (742.6, 228, 246)],
    valance=[(420, 440, 465), (480, 440, 465)], bench=[(385, Y0), (505, Y0 + 60)], benchpad=[(385, Y0), (505, Y0 + 30)],
    dash=[(AT[0], AT[1] - UP), (AT[0] + X1 - X0, AT[1] + FOOT)], wheel=(251.2, 557), tube=11.5, hub=[(116, 510), (386.4, 690)], badge=(251.2, 556), stack=[(722, 555), (865, 600)],
    door=[(579, 352), (389, 352), (389, 561), (579, 561)], roof=[(262, 227), (738, 735)], visor=[(440, 200), (560, 251)], lamp=[(409.5, 300), (409.5, 262), (414.5, 262), (414.5, 300)], floor=[(0, 0), (1, 1)])

PLASTIC, SEAT = (.60, FINE), (.93, CLOTH); BOARD, KICK = '#3d4046', '#1d1e21'
silver = lambda a: step(.46, .60, blur(lum(a), .8)); gold = lambda a: step(.10, .17, blur(a, .7)[..., 0] - blur(a, .7)[..., 2]) * step(.42, .50, blur(a, .7)[..., 1])


def top_(p):
    p.slats(p.far(.5, 38, 690, 8, 8), 15, 0)
    # (the lid before the other place goes on over the lip; the driver's hood has its stitched edge)
    p.groove(p.far(.8055, p.deep, .102 * p.wide, .46 * p.deep, 34), 1.6, 1.4)


def stack(s):
    """the console's face, put together on plain board: a row of switches with the hazard's in it over the heating's own panel, to the right of the lever, whose frame is the kit's ledge; the drawer's line under them"""
    w, h = s.flat('stack'); g = noise(w, h, .7, 31) * .02 + noise(w, h, 30, 32) * .02; a = (hexc('#3a3d42') * (1 + g)[..., None]).astype(np.float32); y, x = np.mgrid[0:h, 0:w]; u, v = (x + .5) / w, (y + .5) / h
    def piece(box, at, r=.10):
        i, j, p, q = round(at[0] * w), round(at[2] * w), round(at[1] * h), round(at[3] * h); b = cut('B2-dash', [(box[0], box[1]), (box[2], box[3])], j - i, q - p); Y, X = np.mgrid[0:q - p, 0:j - i]; d = rounded((X + .5) / (j - i), (Y + .5) / (q - p), 0, 0, 1, 1, r, (j - i) / (q - p)); m = step(0, .03, -d)[..., None]; a[p:q, i:j] = a[p:q, i:j] * (1 - m) + b * m
    piece((722, 553.4, 865.4, 600.6), (.475, .075, .945, .315)); piece((719.4, 616.6, 862, 681.6), (.475, .40, .945, .735), .14); piece((565.4, 551, 605.4, 591), (.19, .10, .32, .33), .5)
    r = rounded(u, v, .07, .80, .93, 1.3, .05, w / h); a = a * (1 - .6 * np.exp(-(r / .007) ** 2))[..., None]; s.put('stack', np.clip(a, 0, 1).astype(np.float32), *made_of(a, *PLASTIC, [(silver, .3, NONE)]))


def paint():
    def hub(a):
        # between the lower spokes it is dark, for the light form
        h, w = a.shape[:2]; at = lambda p: area(w, h, [((x - 116) / 270.4, (y - 510) / 180) for x, y in p]); m = at([(219, 644), (283, 644), (291, 651), (300, 667), (300, 679), (291, 687), (251, 692), (211, 687), (202, 679), (202, 667), (211, 651)])[..., None]; a = a * (1 - .20 * silver(a))[..., None]; return a * (1 - m) + hexc('#0d0f11') * m
    s = car('B2', CUTS, form=top_, face=UP / (UP + FOOT), tone=(.0, .01), sil=1.0, plastic=PLASTIC, cloth=SEAT, bay=((158, 220), (842, 220), (842, 556), (158, 556)), blocks=bay, mat=False, rules={'hub': [(silver, .3, NONE)], 'dash': [(silver, .32, NONE)]}, fix=dict(hub=hub),
            swatch=cells('#3b3e43', '#5a222a', '#a59d92', '#b8924a', '#26282b', '#2b2d31'))
    # the seat: wine and charcoal cloth in a gold piping; its back has a table and a net of grey plastic
    def one(n, l, mid, y0, at):
        w, h = s.flat(n); a = clean(cut('B2-seats', CUTS[n], w, h), 4, .66); (x0, q0), (x1, q1) = CUTS[n]; p = edged([((x - mid[0] + mid[1] + .9 - x0) / (x1 - x0), (y + .5 - y0 + Y0 + (MORE if y > at else 0) - q0) / (q1 - q0)) for x, y in l] + [((l[-1][0] - mid[0] + mid[1] + .9 - x0) / (x1 - x0), 1.02)], (mid[1] - x0) / (x1 - x0)); return filled(a, area(w, h, p) > .6, 1.5)
    a = one('seat', LEFT, (183, 90), 33.7, 186); h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w]; x, y = np.abs((x + .5) / w - .5) * 127.2, (y + .5) / h * TALL; l = np.array(LEFT); d = np.interp(y, l[:, 1] - 33.7 + MORE * (l[:, 1] > 200), 183 - l[:, 0]) - x
    # (its piping drawn as a round cord 3 wide, sewn in: the picture's own is a hair on the very edge)
    m = (step(3.3, 2.9, d) * step(5, 9, y))[..., None]; c = hexc('#b08e5c') * (.62 + .5 * np.sqrt(np.clip(1 - ((d - 1.5) / 1.8) ** 2, 0, 1)))[..., None]; a = (a * (1 - .5 * np.exp(-((d - 3.7) / .6) ** 2) * step(5, 9, y))[..., None] * (1 - m) + c * m).astype(np.float32); s.put('seat', a, *made_of(a, *SEAT, [(gold, .55, NONE)])); front = a
    a = one('back', REAR, (181.8, 270), 361.8, 428); h, w = a.shape[:2]; at = lambda *b: [((x - 181.8 + 270 - 205.2) / 129.6, (y - 361.8 + (MORE if y > 428 else 0)) / TALL) for x, y in b]
    hard = np.clip(area(w, h, at((139, 433), (145, 431.6), (217, 431.6), (223, 433), (229, 460), (231, 486), (130.6, 486), (133, 460))) + area(w, h, at((132, 500), (231, 500), (231, 555), (132, 555))) - area(w, h, at((141, 503), (222, 503), (222, 547), (141, 547))) - area(w, h, at(*[(209.5 + 8 * np.cos(t), 448.5 + 8 * np.sin(t)) for t in np.arange(16) * np.pi / 8])), 0, 1); s.put('back', a, *made_of(a, *SEAT, [(gold, .55, NONE), (hard, .58, FINE)]))
    w, h = s.flat('side'); a = crisp(between('B2-seats', CUTS['side'], w, h)); s.put('side', a, *made_of(a, *SEAT))
    w, h = s.flat('padside'); a = crisp(between('B2-seats', CUTS['padside'], w, h, True)); s.put('padside', a, *made_of(a, *SEAT, [(nd.gaussian_filter(step(.30, .38, lum(a)), 1.5), .55, FINE)]))
    # its cushion: the wine cloth from side to side, sewn down twice as its front is, the piping along its edges
    w, h = s.flat('pad'); t = int(h * .74); b = clean(cut('B2-seats', CUTS['padfront'], w, h - t), 3, .66); a = flat_lit(flat_lit(cut('B2-seats', CUTS['pad'], w, t), .05), .05, 1); wine = lambda c: (c[..., 0] - c[..., 2] > .08).astype(np.float32); tone = np.median(front[wine(front) > .5], 0) * np.array([.84, .86, .96]); a = like(a, np.ones(a.shape[:2]), tone); b = like(b, wine(b), np.median(front[wine(front) > .5], 0) * np.array([.92, .88, .84])); u = (np.arange(w) + .5) / w
    seam = np.exp(-((u - .205) / .005) ** 2) + np.exp(-((u - .77) / .005) ** 2); a = a * (1 - .5 * seam)[None, :, None]; e = np.minimum(u, 1 - u); m = step(.030, .024, e); a = a * (1 - m[None, :, None]) + hexc('#b08e5c') * (m * (.7 + .4 * np.sin(np.pi * np.clip(e / .028, 0, 1))))[None, :, None]; a = np.concatenate([a, b], 0).astype(np.float32); s.put('pad', a, *made_of(a, *SEAT, [(gold, .55, NONE)]))
    w, h = s.flat('valance'); s.put('valance', knit(hexc('#4a4c4f'), w, h, .02), .6, FINE); w, h = s.flat('head'); s.put('head', knit(hexc('#5a222a'), w, h, .03), *SEAT)
    w, h = s.flat('dash'); top(s, np.full((h, w, 3), hexc('#3b3f45'), np.float32), 1.0, top_); stack(s); displays(s, [(0, dials()), (352, way())])
    w, h = s.flat('roof'); a = cut('B2-roof', CUTS['roof'], w, h); s.put('roof', np.clip(a, 0, 1), .92, NAP, mm=.5)
    # the floor: a near black carpet with small gold and grey flecks
    w, h = s.flat('floor'); g, f = noise(w, h, .5, 51), noise(w, h, .7, 52); a = hexc('#1f1f21') * (1 + .10 * g)[..., None]; m = step(1.5, 2.4, f)[..., None] * .35; a = a * (1 - m) + hexc('#6b5d43') * m; s.put('floor', a.astype(np.float32), .97, NAP, h=.4 * g)
    # the saloon's sides under the windows: a ledge, a charcoal board, a bright line over the carpet turned up the wall
    def wall(u, v): j = lambda x: np.exp(-((u - x) / .0016) ** 2); return 9 * step(.128, .142, v) * (1 - step(.188, .204, v)) + 3 * step(.440, .446, v) * (1 - step(.462, .468, v)) - 2.2 * (j(.27) + j(.5) + j(.73)) * (v > .205) * (v < .44)
    board(s, 'sdoor', BOARD, wall, KICK, 0.0, .466); x, y, w, h = s.at('sdoor'); q = np.s_[y + round(.445 * h):y + round(.462 * h), x:x + w]; s.rgb[q] = hexc('#8d8f92'); s.ro[q] = .35
    # a door's card: its own door's, the other way round (its front is to the left there), the strip of cloth in it wine as the seats are
    w, h = s.flat('door'); a = cut('B2-door', CUTS['door'], w, h); u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); m = step(.70, .80, v) * step(.86, .93, u); a = a * (1 - m[..., None]) + hexc('#1a1c1f') * m[..., None]; red = lambda c: step(.05, .10, blur(c, .8)[..., 0] - blur(c, .8)[..., 2]); s.put('door', a.astype(np.float32), *made_of(a, *PLASTIC, [(lambda c: red(c) * (1 - step(.62, .68, v)), *SEAT)])); return s


def bay(t):
    # (a rear engine from behind: the radiator and its fan on one side, the block across, its filter)
    t.box([(165, 235), (330, 235), (330, 540), (165, 540)], 165, soft=4); t.box([(370, 260), (660, 260), (660, 400), (370, 400)], 205, soft=5); t.box([(390, 400), (640, 400), (640, 520), (390, 520)], 150, soft=5); t.box([(690, 250), (835, 250), (835, 520), (690, 520)], 160, soft=4)


if __name__ == '__main__':
    subprocess.run(['node', f'{ROOT}/tools/npc/seats.mjs', 'B2', '--other=204,84,4', '--own=360,160,4', '--light=44,26,4'], check=True, cwd=ROOT)
    openings('B2', [], [[((x - 251.2) / 135.2, (y - 510) / 180) for x, y in [(219.5, 645.4), (283, 645.4), (291, 652), (299, 667), (299, 678), (290, 686), (251, 690), (212, 686), (203, 678), (203, 667), (211, 652)]]])
    # (off its side view, its lean out of it: hollow behind the shoulders by 3 cm, forward again at the head)
    shaped('B2', -.10, .68, [(0, -.078), (.40, -.078), (.468, -.082), (.528, -.095), (.627, -.106), (.709, -.112), (.843, -.103), (.956, -.080), (1, -.072)], [(0, .150), (.13, .146), (.40, .140), (.528, .140), (.627, .118), (.709, .116), (.78, .126), (.843, .138), (.90, .136), (.956, .104), (1, .074)])
