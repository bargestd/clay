"""Haul's sheet, cut out of its own pictures (recipe.py), and what the vans' and trucks' designs share beyond a car's: pictures put straight before they are cut, displays of their own, a bench made of
the front seat's cloth, a head rest that grows out of its back. `python tools/npc/cabins/C2.py`: its seats again (tools/npc/seats.mjs) with the head rest let down onto the back"""
import subprocess, sys, os
if __name__ == '__main__': sys.path[:0] = [os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
import cabinsheet as sheet
from recipe import *


# ------------------------------------------------------------------ pictures put straight
def prepared(name, f):
    """a design's picture as `f` leaves it, for everything that reads it (cabintrace.py measures the same)"""
    a = pic(name).copy(); sheet._pics[name] = np.clip(f(a, a.shape[1] / 1000), 0, 1).astype(np.float32)


def wall(a, k, box, keep):
    """in a box of a picture nothing but one thing: round its outline (`keep`: its corners) the studio's wall"""
    x0, y0, x1, y1 = [round(q * k) for q in box]; c = np.median(np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3)]), 0); m = Image.new('L', ((x1 - x0) * 2, (y1 - y0) * 2)); ImageDraw.Draw(m).polygon([((x * k - x0) * 2, (y * k - y0) * 2) for x, y in keep], fill=255)
    m = np.asarray(m.resize((x1 - x0, y1 - y0), Image.BOX), np.float32)[..., None] / 255; a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * m + c * (1 - m); return a


def twin(a, k, box, mid, right=False):
    """a thing the same on both sides: in a box its left half laid over its right one, turned over (`right`: the other way): the belt, a lever, a buckle go with it"""
    x0, y0, x1, y1 = [round(q * k) for q in box]; m = round(mid * k); n = min(m - x0, x1 - m)
    if right: a[y0:y1, m - n:m] = a[y0:y1, m:m + n][:, ::-1]
    else: a[y0:y1, m:m + n] = a[y0:y1, m - n:m][:, ::-1]
    return a


def moved(a, k, box, by):
    """a stretch of a picture drawn on from other places of it: `by` (x, y in thousandths) gives where each spot is taken from"""
    x0, y0, x1, y1 = [round(q * k) for q in box]; y, x = np.mgrid[y0:y1, x0:x1]; X, Y = by((x + .5) / k, (y + .5) / k); o = a.copy()
    o[y0:y1, x0:x1] = np.stack([nd.map_coordinates(a[..., c], [Y * k - .5, X * k - .5], order=1, mode='nearest') for c in range(3)], -1); return o


def filled(a, m, soft=3):
    """what lies outside a mask takes the colour nearest to it inside: no wall, no edge of light behind a thing"""
    i = nd.distance_transform_edt(~m, return_distances=False, return_indices=True); o = blur(a[i[0], i[1]], soft); k = nd.gaussian_filter(m.astype(np.float32), .7)[..., None]; return (a * k + o * (1 - k)).astype(np.float32)


def rimless(a, over=1.12):
    """a shell without the bright line the studio's light drew along its rim"""
    l = blur(lum(a), .8); m = np.median(l, 1, keepdims=True) * over; return a * np.minimum(1, m / (l + 1e-3))[..., None]


def edged(l, r=None):
    """an outline from its left edge (x, y from the top down), the right one its mirror about `r`"""
    return l + [(2 * r - x, y) for x, y in reversed(l)]


# ------------------------------------------------------------------ displays
class Face:
    """a display drawn at three times its size: places in parts of a panel `w` by `h`"""
    def __init__(s, w, h, back='#05080b'): s.k = 3; s.w, s.h = w, h; s.im = Image.new('RGB', (w * 3, h * 3), back); s.d = ImageDraw.Draw(s.im)
    def font(s, n): f = ImageFont.truetype(f'{ROOT}/pipeline/cache/fonts/PlusJakartaSans-VariableFont_wght.ttf', round(n * 3)); f.set_variation_by_axes([700]); return f
    def text(s, x, y, t, n, c='#eef2f4', an='mm'): s.d.text((x * 3, y * 3), t, font=s.font(n), fill=c, anchor=an)
    def box(s, x0, y0, x1, y1, c, r=0, line=None, w=1): s.d.rounded_rectangle([x0 * 3, y0 * 3, x1 * 3, y1 * 3], r * 3, fill=c, outline=line, width=round(w * 3))
    def line(s, pts, c, w): s.d.line([(x * 3, y * 3) for x, y in pts], fill=c, width=round(w * 3), joint='curve')
    def poly(s, pts, c): s.d.polygon([(x * 3, y * 3) for x, y in pts], fill=c)
    def arc(s, x, y, r, a, b, c, w): s.d.arc([(x - r) * 3, (y - r) * 3, (x + r) * 3, (y + r) * 3], a, b, fill=c, width=round(w * 3))
    def dot(s, x, y, r, c): s.d.ellipse([(x - r) * 3, (y - r) * 3, (x + r) * 3, (y + r) * 3], fill=c)
    def glow(s, x, y, rx, ry, c, k=1.0):
        a = np.asarray(s.im, np.float32); v, u = np.mgrid[0:s.h * 3, 0:s.w * 3]; q = np.exp(-(((u / 3 - x) / rx) ** 2 + ((v / 3 - y) / ry) ** 2))[..., None] * k; s.im = Image.fromarray(np.clip(a + q * hexc(c) * 255, 0, 255).astype(np.uint8)); s.d = ImageDraw.Draw(s.im)
    def dial(s, x, y, r, marks, at, c, top='#eef2f4', red=None, n=9, size=None):
        """a round dial with its numbers and its needle (`at`: 0 to 1 round it)"""
        s.arc(x, y, r, 140, 400, '#33424c', 1.2)
        if red: s.arc(x, y, r, 140 + 260 * red, 400, '#d8342c', 2.2)
        for i in range(n * 4 + 1): t = np.radians(140 + 260 * i / (n * 4)); big = i % 4 == 0; q = r * (.86 if big else .93); s.line([(x + q * np.cos(t), y + q * np.sin(t)), (x + r * .985 * np.cos(t), y + r * .985 * np.sin(t))], '#e8eef0' if big else '#7d8a92', .9 if big else .5)
        for i, m in enumerate(marks): t = np.radians(140 + 260 * i / (len(marks) - 1)); s.text(x + r * .70 * np.cos(t), y + r * .70 * np.sin(t), m, size or r * .15, '#cfd8dc')
        t = np.radians(140 + 260 * at); s.line([(x, y), (x + r * .84 * np.cos(t), y + r * .84 * np.sin(t))], c, 1.6); s.dot(x, y, r * .07, c)
    def done(s): return np.asarray(s.im.resize((s.w, s.h), Image.LANCZOS), np.float32) / 255


def displays(s, panels):
    """the design's own displays side by side on `screens`, each its place across it in dots; what a slab's `part` says of them is (x0 / w, 0, x1 / w, 1)"""
    w, h = s.flat('screens'); a = np.full((h, w, 3), .012, np.float32)
    for x, p in panels: a[:p.shape[0], x:x + p.shape[1]] = p
    s.put('screens', a, .16, NONE, h=np.zeros((h, w)))


# ------------------------------------------------------------------ seats
def scaled(a, w, h): return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS), np.float32) / 255


def rows_of(place, w, h):
    """a bench out of one seat's cloth: `place` a seat's picture as wide as its own place, laid twice; between them an arm rest of its middle's cloth, a dark seam down either side"""
    pw = round(.352 * w); at = [round(.027 * w), w - round(.027 * w) - pw]; p = scaled(place, pw, h); c = p[:, round(.36 * pw):round(.64 * pw)]; n = at[1] - at[0] - pw; a = np.zeros((h, w, 3), np.float32); arm = np.concatenate([c, c[:, ::-1]] * 3, 1)[:, :n]; x = np.minimum(np.arange(n), n - 1 - np.arange(n)); a[:, at[0] + pw:at[1]] = arm * (.25 + .75 * step(0, 5, x))[None, :, None]
    for x in at: a[:, x:x + pw] = p
    a[:, :at[0]] = p[:, :at[0]][:, ::-1]; a[:, at[1] + pw:] = p[:, -(w - at[1] - pw):][:, ::-1]; return a


def lowered(d, by, light=None):
    """the head rest of a design's seat (the third piece of its seats' levels) let down by `by` metres, for one that grows out of its back: the kit stands it on two posts a hand's width over it"""
    f = f'{NUMBERS}{d}.seats.bin'; b = bytearray(open(f, 'rb').read()); at = 0; two = lambda i: int.from_bytes(b[i:i + 2], 'little')
    for k in range(9):
        nv, nt = two(at), two(at + 2)
        if k >= 6:
            for i in range(nv): j = at + 4 + i * 14 + 2; y = int.from_bytes(b[j:j + 2], 'little', signed=True) - round((by if k > 6 or light is None else light) * 20000); b[j:j + 2] = max(-32768, y).to_bytes(2, 'little', signed=True)
        at += 4 + nv * 14 + nt * 6
    open(f, 'wb').write(b)


def seats(d, by, light=None): subprocess.run(['node', f'{ROOT}/tools/npc/seats.mjs', d], check=True, cwd=ROOT); lowered(d, by, light); print(d, 'head rest down', by)


# ------------------------------------------------------------------ Haul
SIZES = {**{k: v for k, v in CAR.items() if k not in ('console', 'rear')}, 'dash': (2048, 517), 'stack': (640, 340), 'roof': (448, 240), 'floor': (312, 312), 'seat': (400, 400), 'back': (352, 400), 'side': (232, 400), 'door': (704, 496)}
SEAT_L = [(236.7, 16.6), (226.5, 18.6), (220, 21.4), (215.6, 27), (212.6, 34.7), (209.4, 50), (204.4, 70), (200.6, 87.3), (196.4, 102.7), (193.4, 119.4), (192, 126.4), (189.6, 141.2), (187.6, 154), (187, 165.6), (187.3, 179.7), (189, 190), (193, 201.5), (199.2, 215.7), (201, 221)]
BACK_R = [(263, 350), (274, 352), (281, 356), (286.8, 364), (295.4, 391.6), (302.6, 425), (306.6, 441), (310.2, 467), (313.6, 490), (315.4, 505), (315.2, 530), (313.6, 545), (310.2, 558), (305.6, 570), (303, 578)]


def front(a, k):
    a = wall(a, k, (140, 2, 250, 222), edged(SEAT_L, 250)); a = twin(a, k, (165, 2, 335, 259), 250); a = wall(a, k, (335, 2, 345, 222), [(0, 0), (1, 0), (1, 1)])
    a = wall(a, k, (250, 340, 345, 579), edged(BACK_R, 250)); return twin(a, k, (155, 340, 345, 579), 250, True)


def straight(a, k):
    """the middle of the dash as it is seen square on: in its picture it turns away, and every line of it falls to the right"""
    def by(x, y):
        go = np.where(x < 527, np.clip(x - 348, 0, None), 179 * (1 - step(527, 590, x))); s = y
        for _ in range(6): s = y + go * np.interp(s, [60, 87, 160, 190, 300, 330, 385], [.10, .150, .178, .205, .215, .20, .04])
        return x, s
    return moved(a, k, (330, 45, 600, 400), by)


prepared('C2-seats', front); prepared('C2-dash', straight)
CUTS = dict(
    seat=[(186, 70), (314, 220)], pad=[(187, 142), (313, 197)], padfront=[(179.5, 223), (320.5, 258)], back=[(184, 404), (316, 578)], head=[(195, 16.5), (305, 72)], headback=[(194, 350.5), (306, 406)],
    side=[(72, 683.4, 649.5), (90, 688, 648), (110, 692, 649), (124, 693.6, 651), (130, 695.6, 652), (145, 705.2, 655.5), (160, 713, 659.8), (171, 717, 662)],
    padside=[(733, 233, 255), (760, 229.6, 256.4), (790, 228, 256.6), (815, 228.6, 257), (830, 232, 256.6), (837, 240, 254)], valance=[(680, 234, 266), (690, 225, 274), (705, 227, 275.5), (718, 250, 276), (740, 259.5, 275), (775, 258.5, 274), (821, 258, 272), (828, 259, 267)],
    bench=[(200, 70), (300, 220)], benchpad=[(200, 142), (300, 197)],
    dash=[(27, 50), (980, 313)], wheel=(250, 559.5), tube=12.5, hub=[(98, 492), (402, 668)], badge=(250, 566), stack=[(348, 219), (677, 393)],
    door=[(320, 331), (690.5, 342), (688, 596), (331, 596)], roof=[(100, 190), (900, 600)], visor=[(668, 74), (852, 165)], lamp=[(296, 314), (296, 238), (330, 238), (330, 314)], floor=[(300, 100), (500, 200)])


def top_(p):
    # the slot along the glass; the sunken tray before the passenger; a slanted vent in the far corner, one in the near
    p.slats(p.far(.5, 40, 560, 8, 8), 15, 0); d = p.far(.60, 290, 215, 92, 26); p.pit(d, 14, 16, .16); p.h += 1.6 * np.exp(-((d - 4) / 4) ** 2); p.groove(p.far(.21, 330, 190, 160, 60), 2.2, 2.0)
    for u, s in ((.05, 1), (.95, -1)): p.slats(p.far(u, 240, 44, 20, 9, s * -.35), 13, s * .6)


def speed():
    f = Face(452, 200); f.box(8, 8, 444, 192, '#070d12', 10); f.glow(226, 150, 110, 60, '#1c5a78', .8); f.dial(98, 104, 74, ['0', '20', '40', '60', '80', '100', '120'], .02, '#e9f3f6', n=6); f.dial(354, 104, 74, ['0', '5', '10', '15', '20', '25', '30'], .20, '#e9f3f6', red=.80, n=6)
    f.text(98, 122, '0', 25); f.text(98, 141, 'km/h', 9.5, '#8fa2ab'); f.text(354, 134, 'x100 /min', 9, '#8fa2ab')
    for s in (-1, 1): f.line([(226 + s * 58, 178), (226 + s * 10, 92)], '#4fb6d2', 1.6)
    f.box(212, 120, 240, 146, '#c9d7dc', 3); f.box(209, 134, 243, 156, '#a9bcc4', 3); f.dot(216, 157, 4, '#0a0f13'); f.dot(236, 157, 4, '#0a0f13')
    f.text(226, 32, '14:20', 15); f.text(226, 52, '31\u00b0', 11, '#8fa2ab'); f.text(226, 74, 'N', 19, '#5fd08a'); f.box(170, 172, 282, 176, '#26333b', 2); f.box(170, 172, 252, 176, '#5fd08a', 2); return f.done()


def truck():
    f = Face(380, 200); f.box(8, 8, 372, 192, '#0a171f', 10); f.glow(190, 110, 140, 80, '#0f4252', .8); c = '#58c4d6'
    for x in (30, 52): f.box(x - 7, 26, x + 7, 40, '#143440', 3)
    for i, y in enumerate((62, 92, 122, 152)): f.dot(30, y, 5.5, c if i == 0 else '#24505e')
    # the truck from over it: its axles, the pressure at each wheel
    f.box(150, 54, 206, 84, None, 6, c, 1.8); f.line([(178, 84), (178, 172)], c, 2)
    for y, t in ((70, ('8.6', '8.5')), (138, ('8.3', '8.4')), (164, ('8.3', '8.2'))): f.line([(150, y), (206, y)], '#3a8b9b', 1.4); [f.box(x - 5, y - 9, x + 5, y + 9, '#5fe0c8', 2) for x in (146, 210)]; f.text(122, y, t[0], 11.5); f.text(236, y, t[1], 11.5)
    f.box(268, 56, 352, 176, '#0f2a35', 7); f.text(310, 72, 'Air', 11, '#9cc3cd'); f.box(284, 88, 336, 94, '#1d4653', 3); f.box(284, 88, 326, 94, '#5fe0c8', 3); f.text(310, 108, '9.8 bar', 13); f.text(310, 132, 'Load', 11, '#9cc3cd'); f.text(310, 152, '11.4 t', 15)
    f.text(190, 34, 'Vehicle', 14); f.text(352, 34, '14:20', 12, '#9cc3cd', 'rm'); return f.done()


PLASTIC, SEAT = (.62, FINE), (.93, CLOTH)
red = lambda a: step(.16, .34, (a[..., 0] - .5 * (a[..., 1] + a[..., 2])) / (lum(a) + .03))


def dash(a):
    # the studio's light off the far half's top and off the table: the near half has none
    # (and the wall over its far end out of it)
    h, w = a.shape[:2]; X, Y = (np.arange(w) + .5) / w * 953 + 27, (np.arange(h)[:, None] + .5) / h * 263 + 50; a = filled(a, ((Y > np.interp(X, [27, 640, 700, 760, 848, 925, 950, 963], [0, 79, 81.5, 83, 86.5, 94, 101, 112])) & (X < np.interp(Y, [60, 98, 112, 128, 160, 230, 313], [948, 948, 966, 974, 973, 960, 925]))) | (X < 640), 14)
    h, w = a.shape[:2]; at = lambda *p: area(w, h, *[[((x - 27) / 953, (y - 50) / 263) for x, y in q] for q in p]); soft = lambda m, r: nd.gaussian_filter(m, r)
    m = soft(at([(0, 0), (560, 0), (560, 66), (420, 72), (0, 72)]), 6) * .35 + soft(at([(452, 0), (1000, 0), (1000, 128), (724, 127), (600, 146), (560, 118), (520, 76)]), 9) * .42 + soft(at([(583, 178), (690, 150), (730, 178), (728, 200), (604, 222), (566, 196)]), 6) * .40; return a * (1 - m)[..., None]


def side(a):
    # the lowest it is seen at is over the arm rest: from there down, what is over that turned up
    h = a.shape[0]; n = round(.70 * h); b = scaled(a, a.shape[1], n); o = np.concatenate([b, b[::-1][:h - n]], 0); return copied(o, (.40, .50, .735, .84), (.41, .05))      # (and the lever out of it)


def door(a):
    # a lamp's glow under the pocket; the shadow of something that lay on the beige: down to the pocket's mouth it is as light as it is beside it
    a = without(a, (.24, .935, .46, .995), 0, (.3, .8, .6, .9)); h, w = a.shape[:2]; u, v = (np.arange(w) + .5) / w, (np.arange(h)[:, None] + .5) / h; l = nd.gaussian_filter(lum(a), 5); i = lambda u: int(u * w); r = l[:, i(.50):i(.60)].mean(1, keepdims=True); k = l[i(.30):i(.32)].mean(0, keepdims=True) / r[i(.30):i(.32)].mean()
    m = step(.105, .12, u) * (1 - step(.46, .50, u)) * step(.34, .44, v) * (nd.gaussian_filter((a[..., 0] - a[..., 2] > .035).astype(np.float32), 1)); return a * (1 - m + m * np.clip(r * k / (l + .01), .8, 2.2))[..., None]


def flathead(w, h):
    """its built-in head rest, its rounded top opened out to a full width, so the piped edge runs down the sides and nothing beside it is a smear"""
    l = np.array([(y, x + 1.2) for x, y in SEAT_L]); ys = np.linspace(20, 72, 24); xs = np.minimum(np.interp(ys, l[:, 0], l[:, 1]), 214) - 13; a = clean(between('C2-seats', [(y, x, 500 - x) for y, x in zip(ys, xs)], w, h), 5, .55); return a * (1 + .04 * nd.gaussian_filter(np.random.default_rng(3).standard_normal((h, w)), .7))[..., None]


def paint():
    grey = lambda a: like(a, (1 - red(a)) * (lum(a) > .05), hexc('#37373a')); whole = lambda a: np.ones(a.shape[:2], np.float32)
    s = car('C2', CUTS, form=top_, face=.0837, tone=(.0, .01), sil=.95, cap=.01, plastic=(.62, FINE), bay=((300, 285), (690, 285), (690, 745), (300, 745)), rules={'back': [(whole, .6, FINE)], 'dash': [(lambda a: area(*a.shape[1::-1], [((781 - 27) / 953, (131 - 50) / 263), ((889 - 27) / 953, (129 - 50) / 263), ((889 - 27) / 953, (165 - 50) / 263), ((781 - 27) / 953, (167 - 50) / 263)]), .42, NONE)]},
            fix=dict(dash=dash, back=rimless, head=lambda a: np.concatenate([flathead(a.shape[1] // 2, a.shape[0]), rimless(a[:, a.shape[1] // 2:], 1.05)], 1), side=lambda a: grey(side(a)), padside=lambda a: grey(clean(a)), valance=clean, door=door), swatch=cells('#3a3b3e', '#38383a', '#a3957f', '#5c2027', '#26272a', '#1e1f21'))
    # (its spokes' keys have bright frames: only the wall itself is filled)
    w, h = s.flat('hub'); s.put('hub', shut(clean(cut('C2-dash', CUTS['hub'], w, h)), .795, 3), *PLASTIC); w, h = s.flat('dash'); top(s, np.full((h, w, 3), hexc('#46474a'), np.float32), .95, top_)
    # the cushion's cloth is the back's lowest, its edges drawn upright; the bench a crew cab has: this cloth, two places and an arm rest
    w, h = s.flat('pad'); t = int(h * .74); low = lambda w, h: flatseat(w, h, 142, 197); s.put('pad', np.concatenate([low(w, t), clean(cut('C2-seats', CUTS['padfront'], w, h - t))], 0) * .88, *SEAT)
    w, h = s.flat('bench'); s.put('bench', rows_of(flatseat(480, 420), w, h), *SEAT); w, h = s.flat('benchpad'); s.put('benchpad', rows_of(low(480, 200), w, h) * .88, *SEAT)
    displays(s, [(0, speed()), (480, truck())])
    w, h = s.flat('roof'); a = cut('C2-roof', CUTS['roof'], w, h); s.put('roof', a, .93, NAP, mm=.5)
    # a rubber floor: a mat with a raised rim, its face in low studs
    w, h = s.flat('floor'); x, y = np.meshgrid((np.arange(w) + .5) / w * 1.9, (np.arange(h) + .5) / h * 1.3); d = np.minimum.reduce([np.abs(np.abs(x - .95) - .50) * 0 + .50 - np.abs(np.abs(x - .95) - .48) * 1.25, y - .10, 1.24 - y]); f = 4 * step(0, .012, d) - 2.5 * step(.03, .042, d)
    s.relief('floor', hexc('#2b2c2e'), f + 1.0 * step(.05, .06, d) * (np.sin(x * 78) * np.sin(y * 78) > .25), .84, FINE, 5.0); return s


def flatseat(w, h, y0=70, y1=216):
    """the seat's front with its two edges drawn upright, from one height to another: a cushion, a bench's place"""
    l = np.array([(y, x + 1.2) for x, y in SEAT_L]); ys = np.linspace(y0, y1, 24); xs = np.interp(ys, l[:, 0], l[:, 1]); return crisp(between('C2-seats', [(y, x, 500 - x) for y, x in zip(ys, xs)], w, h))


if __name__ == '__main__': seats('C2', .092, .05)
