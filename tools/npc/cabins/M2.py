"""Shuttle's sheet, cut out of its own pictures (recipe.py; what the vans and trucks share is in C2.py and C1.py). `python tools/npc/cabins/M2.py`: its seats again (tools/npc/seats.mjs)"""
import subprocess, sys, os
if __name__ == '__main__': sys.path[:0] = [os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from recipe import *
from C2 import Face, displays, edged, filled, prepared, rimless, wall

SIZES = {**{k: v for k, v in CAR.items() if k not in ('console', 'rear')}, 'dash': (2048, 560), 'hub': (464, 328), 'stack': (608, 312), 'door': (640, 480), 'sdoor': (832, 384), 'roof': (448, 464), 'floor': (160, 416), 'seat': (384, 400), 'back': (336, 400), 'side': (192, 384),
         'pad': (344, 320), 'screens': (880, 164), 'bench': (160, 72), 'benchpad': (160, 32), 'lamp': (128, 40), 'valance': (320, 112)}
SEAT_L = [(140, 82.6), (131, 83), (123, 85), (114.8, 90), (109.6, 100), (105.8, 114.4), (103.4, 126), (101.2, 139), (100.2, 159), (100.4, 180), (102, 200), (104.2, 213), (106, 221)]
BACK_L = [(140, 418.6), (126, 419.4), (117, 422), (109.6, 427.4), (105, 435), (102.2, 443), (100.4, 452), (99, 464), (98, 480), (97.6, 500), (97.8, 520), (98.6, 540), (100, 560)]
HEAD = [(146, 24.2), (139.6, 27.4), (135.2, 33), (133, 42), (131.8, 55), (131.2, 68), (131.6, 75), (134.4, 79.2), (140, 80.8), (148, 82.0)]
HEADBACK = [(142.4, 358), (137, 361), (133, 368), (130.8, 379), (129.6, 392), (129.4, 404), (130.4, 411.6), (133.4, 415.6), (140, 417)]
DASH = [(88, 60), (88, 104), (72, 118), (60, 138), (52, 165), (47, 190), (46, 205), (53, 232), (58, 250), (76, 295), (93, 325), (111, 351), (889, 350), (907, 325), (924, 295), (942, 250), (947, 232), (954, 205), (953, 190), (948, 165), (940, 138), (928, 118), (912, 104), (912, 60)]
STACK = [(516, 496), (560, 499.5), (720, 502.5), (870, 502), (921, 498.5), (923.5, 520), (921, 535), (911, 551), (902, 585), (893, 612), (880, 634), (862, 648), (842, 654), (800, 657), (712, 655), (700, 650), (693, 656), (685, 668), (670, 679), (640, 687.5), (600, 688), (572, 683), (556, 672), (544, 655), (533, 625), (524, 580), (518, 535)]


def inside(a, k, pts):
    """what of a picture lies in an outline (thousandths): 0 to 1"""
    h, w = a.shape[:2]; m = Image.new('L', (w, h)); ImageDraw.Draw(m).polygon([(x * k, y * k) for x, y in pts], fill=255); return np.asarray(m, np.float32) / 255


def over(a, k, box, side=3.0, seed=1):
    """a thing painted out of a picture: from what is left of it to what is right of it, with a fine grain"""
    x0, y0, x1, y1 = [round(q * k) for q in box]; n = round(side * k); L, R = nd.gaussian_filter1d(a[y0:y1, x0 - n:x0].mean(1), k * .5, axis=0), nd.gaussian_filter1d(a[y0:y1, x1:x1 + n].mean(1), k * .5, axis=0); t = ((np.arange(x1 - x0) + .5) / (x1 - x0))[None, :, None]
    a[y0:y1, x0:x1] = (L[:, None] * (1 - t) + R[:, None] * t) * (1 + .025 * noise(x1 - x0, y1 - y0, .9, seed))[..., None]; return a


def up_from(a, k, box, n=4, seed=2):
    """a stretch of a picture in the colour it has just under it, each place across its own"""
    x0, y0, x1, y1 = [round(q * k) for q in box]; r = nd.gaussian_filter1d(a[y1:y1 + round(4 * k), x0:x1].mean(0), 3 * k, axis=0, mode='nearest'); p = r[None] * (1 + .03 * noise(x1 - x0, y1 - y0, .8, seed))[..., None]; x = np.arange(x1 - x0); m = (step(0, n * k, x) * step(0, n * k, x1 - x0 - 1 - x))[None, :, None]; a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - m) + p * m; return a


def dash_(a, k):
    h, w = a.shape[:2]; y, x = (np.arange(h)[:, None] + .5) / k, (np.arange(w)[None] + .5) / k
    # what the dash's own top shows (the bag's lid, the vents by the pillars) out of its face's top edge
    a = up_from(a, k, (640, 92, 930, 131), 14); a = up_from(a, k, (50, 92, 146, 125))
    # the glass: the kit's screen stands before it; under the bar with the knobs the console stands
    m = inside(a, k, [(156, 124), (582, 126), (582, 215), (156, 206)])[..., None]; a = a * (1 - m) + hexc('#07090c') * m; c = np.median(a[round(290 * k):round(294 * k), round(470 * k):round(600 * k)], (0, 1)); m = nd.gaussian_filter(inside(a, k, [(352, 291), (660, 291), (660, 356), (352, 356)]), 2)[..., None]; a = a * (1 - m) + c * m
    # the lever out of the console's own picture (the kit has one), and the wall from round it
    a = over(a, k, (566, 512.5, 650, 634)); q = np.s_[round(480 * k):round(700 * k), round(500 * k):round(940 * k)]; a[q] = filled(a[q], inside(a, k, STACK)[q] > .5, 3)
    a = a * (1 - .24 * (1 - step(106, 128, y)) * inside(a, k, [(86, 104), (130, 78), (200, 66), (800, 66), (870, 78), (914, 104), (930, 130), (70, 130)]))[..., None]
    # (its silver as the cabin's own picture has it, not the studio's white; so are the wheel's trims; between its lower spokes the dark behind it)
    m = step(.42, .62, blur(lum(a), 1.2)) * ((y < 296) & (y > 112)); a = a * (1 + .02 * m)[..., None]
    m = inside(a, k, [(176, 533), (118, 545), (114, 580), (166, 592), (206, 676), (222, 692), (262, 692), (278, 676), (318, 592), (370, 580), (366, 545), (308, 533)]) * step(.45, .7, blur(lum(a), .8)); a = a * (1 - .36 * m)[..., None]
    m = nd.gaussian_filter(inside(a, k, [(221, 631), (263, 631), (257, 662), (251, 666.5), (234, 666.5), (228, 662)]), 1)[..., None]; return (a * (1 - m) + hexc('#0d0f11') * m).astype(np.float32)


def door_(a, k): return over(a, k, (288.5, 285, 318, 456), 2.5)


def bonnet(a, k):
    """its navy metal and its lamps' corners as pale metal: the vehicle's own paint goes there"""
    blue = step(.22, .45, (blur(a, 1)[..., 2] - blur(a, 1)[..., 0]) / (lum(blur(a, 1)) + .03)); r = [(0, 180), (66, 185), (52, 330), (60, 430), (130, 520), (225, 600), (775, 600), (870, 520), (940, 430), (948, 330), (934, 185), (1000, 180), (1000, 700), (0, 700)]
    m = step(.03, .07, blur(lum(a), 1)) * np.maximum(inside(a, k, r), np.maximum(inside(a, k, [(72, 238), (100, 208), (178, 206), (206, 242), (200, 284), (124, 296), (82, 282)]), inside(a, k, [(928, 238), (900, 208), (822, 206), (794, 242), (800, 284), (876, 296), (918, 282)]))) * blue; lamp = np.maximum(inside(a, k, [(0, 440), (45, 520), (205, 690), (0, 690)]), inside(a, k, [(1000, 440), (955, 520), (795, 690), (1000, 690)]))
    a = a * (1 - m[..., None]) + np.clip(.34 + 2.0 * lum(a), 0, .78)[..., None] * m[..., None]; return a * (1 - lamp[..., None]) + .62 * lamp[..., None]


prepared('M2-seats', lambda a, k: wall(a, k, (84, 82, 166, 219), edged(SEAT_L, 200)))
prepared('M2-seats', lambda a, k: wall(a, k, (166.4, 82, 250, 219), [(332.8 - x, y) for x, y in SEAT_L] + [(166.4, 221), (166.4, 82.6)])); prepared('M2-dash', dash_); prepared('M2-door', door_); prepared('M2-bonnet', bonnet)
CUTS = dict(
    seat=[(100.6, 83.4), (232.2, 220)], pad=[(110, 170), (222, 217)], padfront=[(98.4, 223), (230.4, 262)], back=[(98.6, 421), (232.8, 556)], head=[(131, 23.5), (201.6, 82)], headback=[(129.4, 357.4), (201.4, 417.4)],
    side=[(88, 769.6, 752), (95, 772.2, 753), (105, 777.2, 755.4), (115, 782.2, 757.4), (125, 788.6, 760), (135, 794.8, 764), (150, 803.2, 771), (165, 811.2, 777), (172, 814.6, 779.6)],
    padside=[(662, 220.6, 232), (675, 217.6, 234), (690, 215.8, 236), (705, 215, 238), (718, 215.6, 240)], valance=[(614, 230, 252), (622, 223, 262), (636, 224, 269.5), (645, 233.5, 272.5), (660, 238.5, 273), (690, 240.5, 272.5), (712, 243.5, 270.5), (725, 248.5, 265.5), (729, 253.5, 261)],
    bench=[(110, 90), (222, 215)], benchpad=[(110, 170), (222, 217)],
    dash=[(45, 60), (955, 352)], wheel=(242, 559.6), tube=11, hub=[(115, 512), (369, 692)], badge=(242, 565.5), stack=[(515, 497), (923, 688)],
    door=[(285, 295), (697, 605)], roof=[(187, 62), (813, 704)], visor=[(256, 68), (420, 107)], lamp=[(457, 53), (544, 120)], floor=[(560, 590), (640, 650)])
PLASTIC, SEAT = (.62, FINE), (.93, CLOTH)
CLOTH_, WINE = '#38383b', '#5a373c'
red = lambda a: step(.07, .16, (blur(a, .8)[..., 0] - blur(a, .8)[..., 2]) / (lum(blur(a, .8)) + .03))


def tones(cloth, wine):
    """a piece of a seat with its cloth and its leather in the tones the front has"""
    def f(a): m = red(a); a = like(a, (1 - m) * (lum(a) > .03), hexc(cloth)) if m.mean() < .97 else a; g = lum(a); return (a * (1 - m[..., None]) + np.clip(hexc(wine) * (g / ((g * m).sum() / m.sum()))[..., None] ** .65, 0, 1) * m[..., None]).astype(np.float32) if m.sum() > 60 else a
    return f


def head(w, h):
    """the head rest, its front and its back, each inside its own outline: the white cover is the wall's own white, so nothing there is told by its colour"""
    o = []
    for q, l, mid, cover in ((CUTS['head'], HEAD, 166.3, [(146, 22), (186.5, 22), (190.5, 40), (193, 62), (192.5, 83), (141, 83), (140.5, 62), (142.8, 40)]), (CUTS['headback'], HEADBACK, 165.4, [(143.6, 356), (186.6, 356), (186, 376.6), (143.6, 376.2)])):
        (x0, y0), (x1, y1) = q; a = cut('M2-seats', q, w // 2, h); at = lambda l: area(w // 2, h, [((x - x0) / (x1 - x0), (y - y0) / (y1 - y0)) for x, y in l]); a = filled(a, at(edged([(x + 1.2, y + .6) for x, y in l], mid)) > .6, 1.5); c = at(cover); p = step(.30, .42, blur(lum(a), .7))[..., None] * (1 - c[..., None]); a = a * (1 - p) + hexc(WINE) * p; a = tones('#3a3a3d', WINE)(a * (1 - c[..., None]) + hexc(CLOTH_) * c[..., None]) * (1 - c[..., None]) + np.clip(a * .76, 0, .72) * c[..., None]
        # (the kit lays a half of it by the rest's own length, round its sides to their middle: the picture's front is the middle of that, and its sides are the leather the side view has)
        u = .5 + ((np.arange(w // 2) + .5) / (w // 2) - .5) / .72; i = np.clip((u * (w // 2)).round().astype(int), 0, w // 2 - 1); e = (step(.0, .035, u) * (1 - step(.965, 1, u)))[None, :, None]; o.append(a[:, i] * e + (hexc(WINE) * (1 + .03 * noise(w // 2, h, .8, 7))[..., None]) * (1 - e))
    return np.concatenate(o, 1).astype(np.float32)


def upright(name, l, mid, w, h, y0, y1, inn=1.2):
    """a seat's front with its two edges (`l`: its left outline) drawn upright, from one height to another: a cushion's cloth"""
    l = np.array([(y, x + inn) for x, y in l]); ys = np.linspace(y0, y1, 24); xs = np.interp(ys, l[:, 0], l[:, 1]); return crisp(between(name, [(y, x, 2 * mid - x) for y, x in zip(ys, xs)], w, h))


def stack(w, h):
    """the console under the dash: the lever's box with its framed plate on the left, the tray with the cups' places on the right, each brought to where the kit has its form"""
    a = pic('M2-dash'); k = a.shape[1] / 1000; v, s = (np.arange(h * 2) + .5) / (h * 2), (np.arange(w * 2) + .5) / (w * 2); u = (s - .5) / .94 + .5; x = np.interp(u, [0, .100, .435, 1], [519, 522, 699, 918]); X, _ = np.meshgrid(x, v)
    box = (u > .100) & (u < .435); Y = np.where(box[None], np.interp(v, [0, .39, .40, .88, 1], [505, 512, 512, 655, 682])[:, None], np.interp(v, [0, .92, 1], [506, 651, 655])[:, None])
    return crisp(np.stack([nd.map_coordinates(a[..., c], [Y * k - .5, X * k - .5], order=1, mode='nearest') for c in range(3)], -1).reshape(h, 2, w, 2, 3).mean((1, 3)).astype(np.float32))


def glass():
    """the one wide screen: the driver's two arcs and the lane between them, the map at the other end"""
    f = Face(880, 164); f.box(1.5, 1.5, 878.5, 162.5, '#05080b', 12, '#8f959b', 1.6); f.glow(110, 82, 120, 90, '#0f3a55', .9); f.glow(330, 82, 90, 80, '#0f3a55', .5); c = '#7fd0ec'
    for x, n, t in ((112, '0', 'km/h'), (318, '88\u00b0', '')):
        f.arc(x, 84, 56, 140, 400, '#1d3a49', 3); f.arc(x, 84, 56, 140, 250 if n == '0' else 300, c, 3); f.arc(x, 84, 48, 140, 400, '#12242e', 1); f.text(x, 80 if t else 84, n, 32 if n == '0' else 22); t and f.text(x, 106, t, 10, '#86a9b0')
    f.poly([(203, 74), (227, 74), (262, 140), (168, 140)], '#0e2836'); f.line([(203, 74), (168, 140)], c, 1.6); f.line([(227, 74), (262, 140)], c, 1.6); f.line([(215, 78), (215, 88)], '#e8f4f8', 1.6); f.line([(215, 100), (215, 114)], '#e8f4f8', 1.8); f.text(215, 40, '14:20', 15); f.text(215, 60, 'D', 14, '#6fe0b0')
    f.line([(180, 150), (250, 150)], '#3f7d96', 1.6); f.text(560 - 90, 82, '', 10)
    # the map: blocks between pale streets, the way to go
    f.box(560, 14, 862, 150, '#0f1d28', 6)
    for p in ([(566, 20), (640, 20), (622, 66), (566, 74)], [(652, 20), (742, 20), (748, 60), (634, 66)], [(754, 20), (856, 20), (856, 50), (760, 58)], [(566, 84), (620, 76), (606, 120), (566, 126)], [(632, 76), (700, 70), (708, 116), (618, 122)], [(712, 69), (782, 63), (792, 108), (720, 114)], [(794, 62), (856, 56), (856, 100), (804, 106)], [(566, 136), (640, 129), (644, 146), (566, 146)], [(654, 128), (740, 121), (744, 146), (656, 146)], [(752, 120), (856, 110), (856, 146), (756, 146)]): f.poly(p, '#27424f')
    f.line([(612, 146), (626, 72), (704, 65), (715, 118), (798, 111), (790, 62), (856, 54)], '#8fe0ff', 3); f.dot(715, 118, 5, '#eef6fa'); f.dot(715, 118, 3, '#2f8fd0'); f.text(520, 54, '1.4 km', 15); f.line([(500, 104), (500, 86), (530, 86)], c, 3); f.poly([(528, 79), (540, 86), (528, 93)], c); return f.done()


def top_(p):
    # the slot along the glass; the tray over the screen; the bag's lid before the passenger; a slanted vent by each pillar
    p.slats(p.far(.5, 40, 540, 8, 8), 15, 0); d = p.far(.505, 330, 165, 74, 14); p.pit(d, 16, 12, .5); p.h += 1.8 * np.exp(-((d - 4) / 4) ** 2); p.groove(p.far(.775, 330, 160, 105, 44), 2.2, 2.0)
    for u, s in ((.06, 1), (.94, -1)): p.slats(p.far(u, 330, 46, 20, 9, s * -.35), 13, s * .6)


def paint():
    of = lambda c, r=WINE: tones(c, r); within = lambda a, q, l, mid: filled(a, area(a.shape[1], a.shape[0], [((x - q[0][0]) / (q[1][0] - q[0][0]), (y - q[0][1]) / (q[1][1] - q[0][1])) for x, y in edged([(x + 1.6 * min(1, (mid - x) / 40), y + .8) for x, y in l], mid)]) > .6, 2); silver = lambda a: step(.40, .52, blur(lum(a), .8))
    def dash(a): h, w = a.shape[:2]; return filled(a, area(w, h, [((x - 45) / 910, (y - 60) / 292) for x, y in [(500 + (x - 500) * .9935, 204 + (y - 204) * .985) for x, y in DASH]]) > .6, 2)
    s = car('M2', CUTS, form=top_, face=.1507, tone=(.26, .52), sil=.95, plastic=PLASTIC, bay=((62, 180), (938, 180), (905, 645), (95, 645)), blocks=bay, mat=True, rules={'*seat': [(red, .56, VINYL)], 'dash': [(silver, .32, NONE)], 'door': [(silver, .32, NONE)], 'stack': [(silver, .3, NONE)], 'hub': [(silver, .3, NONE)]},
            fix=dict(dash=dash, stack=lambda a: stack(a.shape[1], a.shape[0]), door=lambda a: a[:, ::-1] * (1 + .22 * silver(a[:, ::-1]))[..., None], seat=lambda a: of(CLOTH_)(within(a, CUTS['seat'], SEAT_L, 166.4)), back=lambda a: of('#313134')(within(a, CUTS['back'], BACK_L, 165.6)), side=of(CLOTH_), padside=of(CLOTH_), head=lambda a: head(a.shape[1], a.shape[0]), valance=lambda a: like(a, np.ones(a.shape[:2]), hexc('#3a3c40'))),
            swatch=cells('#45474c', CLOTH_, '#8d8c88', '#652b37', '#313338', '#26272a'))
    w, h = s.flat('pad'); t = int(h * .74); a = np.concatenate([of('#343437')(upright('M2-seats', SEAT_L, 166.4, w, t, 172, 217)), of('#343437')(clean(cut('M2-seats', CUTS['padfront'], w, h - t)))], 0).astype(np.float32); s.put('pad', a, *made_of(a, *SEAT, [(red, .56, VINYL)]))
    displays(s, [(0, glass())])
    # the ceiling as its picture has it, the racks and their light down either side; its two blinds are the kit's own: the beam behind them is there instead
    w, h = s.flat('roof'); r = pic('M2-roof').copy(); k = r.shape[1] / 1000
    for x0, x1 in ((214, 448), (552, 786)): up_from(r, k, (x0, 50, x1, 119), 3)
    a = warp(r, k, CUTS['roof'], w, h); s.put('roof', np.clip(a, 0, 1).astype(np.float32), .9, NAP, mm=.5)
    w, h = s.flat('visor'); s.put('visor', cut('M2-roof', CUTS['visor'], w, h) * .86, .8, NAP, mm=.4)
    # the sides and the sliding door: a silver band under the window, stitched leather, a ledge; below it, on the door alone, its pull and the lit step
    w, h = s.flat('sdoor'); a = pic('M2-door'); k = a.shape[1] / 1000; v, u = (np.arange(h * 2) + .5) / (h * 2), (np.arange(w * 2) + .5) / (w * 2); Y = np.interp(v, [0, .185, .262, .565, .71, 1], [299, 323.5, 349.5, 468, 500, 604])
    X = lambda x0, x1: [np.broadcast_to(z, (h * 2, w * 2)) * k - .5 for z in (Y[:, None], (x0 + (x1 - x0) * u)[None])]; get = lambda q: np.stack([nd.map_coordinates(a[..., c], q, order=1, mode='nearest') for c in range(3)], -1).reshape(h, 2, w, 2, 3).mean((1, 3))
    m = step(.572, .584, (np.arange(h) + .5) / h)[:, None, None]; o = crisp((get(X(446, 694)) * (1 - m) + get(X(288, 711)) * m).astype(np.float32)); x0, x1, y0, y1 = round(.05 * w), round(.185 * w), round(.584 * h), round(.706 * h)
    p = cut('M2-door', [(319, 344), (383, 403)], x1 - x0, y1 - y0); q = area(x1 - x0, y1 - y0, [(.02, .10), (.06, .03), (.90, .03), (.98, .12), (.92, .5), (.72, .93), (.64, .98), (.08, .98), (.03, .9)])[..., None]; o[y0:y1, x0:x1] = o[y0:y1, x0:x1] * (1 - q) + p * q
    o = o * (1 + .15 * silver(o))[..., None]; s.put('sdoor', np.clip(o, 0, 1).astype(np.float32), *made_of(o, .6, FINE, [(silver, .32, NONE)])); return s


def bay(t):
    # the firewall's shelf, the wings, the towers, the panel across the front
    t.box([(50, 100), (950, 100), (935, 190), (65, 190)], 262); t.box([(70, 205), (205, 205), (205, 285), (66, 292)], 190, paint=True); t.box([(785, 205), (915, 205), (920, 292), (780, 285)], 190, paint=True)
    t.box([(-5, 170), (52, 185), (38, 300), (44, 430), (-5, 430)], 238, paint=True); t.box([(1005, 170), (948, 185), (962, 300), (956, 430), (1005, 430)], 238, paint=True); t.box([(-5, 425), (45, 428), (225, 612), (775, 612), (955, 428), (1005, 425), (1005, 720), (-5, 720)], 242, paint=True)
    for x in (147, 853): t.disc(x, 233, 26, 214)
    # the engine: its cover, the rail along it, the pipes, the shield; the belts' side; the radiator
    t.box([(300, 285), (515, 285), (515, 372), (300, 372)], 215, soft=3); t.box([(320, 372), (500, 372), (500, 388), (320, 388)], 222); t.box([(322, 392), (488, 392), (465, 470), (430, 500), (375, 500), (345, 462)], 185, soft=4); t.tube([(375, 290), (400, 262), (470, 258), (520, 268), (575, 285), (610, 320)], 19, 214, 222, 224, 220, 200)
    t.disc(579, 467, 40, 170, 6); t.box([(545, 365), (620, 365), (620, 440), (545, 440)], 185, soft=3); t.disc(488, 508, 28, 130); t.disc(536, 528, 18, 128); t.box([(265, 450), (345, 450), (345, 540), (265, 540)], 168, soft=4); t.box([(300, 570), (700, 570), (700, 612), (300, 612)], 214)
    # the pots, the battery, the fuses, the brakes
    t.disc(108, 350, 54, 205, 8); t.disc(98, 322, 21, 226); t.disc(76, 412, 27, 205, 5); t.disc(150, 432, 34, 186); t.disc(146, 408, 24, 206); t.box([(200, 235), (255, 235), (250, 300), (202, 300)], 200, soft=3); t.disc(219, 242, 17, 218); t.box([(655, 225), (708, 225), (700, 290), (660, 290)], 205, soft=3); t.disc(688, 242, 16, 224)
    t.box([(725, 312), (845, 312), (865, 440), (722, 440)], 214, soft=2); t.box([(722, 440), (865, 440), (850, 505), (725, 495)], 205, 90); t.box([(855, 312), (942, 312), (950, 402), (860, 410)], 206); t.tube([(600, 370), (625, 345), (650, 380), (670, 470), (735, 530)], 11, 205, 214, 205, 180, 160); t.tube([(625, 440), (650, 490), (700, 530), (712, 590)], 19, 160, 175, 175, 170)


if __name__ == '__main__': subprocess.run(['node', f'{ROOT}/tools/npc/seats.mjs', 'M2'], check=True, cwd=ROOT)
