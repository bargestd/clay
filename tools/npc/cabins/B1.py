"""Citylink's sheet, the low-floor city bus, cut out of its own pictures (recipe.py), and what the two buses share: a seat's picture put together longer on a strip of its own under the studio's, and a
seat's levels brought to a bus seat's own side view. `python tools/npc/cabins/B1.py`: its seats again (tools/npc/seats.mjs), then that"""
import json, subprocess, sys, os
if __name__ == '__main__': sys.path[:0] = [os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
from recipe import *
from C2 import Face, displays, edged, filled, prepared, scaled

SIZES = {**{k: v for k, v in CAR.items() if k not in ('console', 'rear')}, 'dash': (2048, 512), 'hub': (464, 306), 'stack': (320, 136), 'door': (512, 384), 'sdoor': (896, 384), 'roof': (512, 464), 'floor': (256, 640), 'seat': (384, 592), 'back': (336, 560), 'side': (160, 512), 'padside': (384, 112),
         'pad': (384, 352), 'head': (64, 32), 'screens': (824, 164), 'bench': (96, 48), 'benchpad': (96, 24), 'lamp': (96, 32), 'valance': (160, 56), 'visor': (256, 104)}


# ------------------------------------------------------------------ what both buses use
def strip(a, k, h):
    """a picture with `h` thousandths of its studio's wall under it, to put things together on (cabintrace.py measures there too)"""
    c = np.median(np.concatenate([a[:6].reshape(-1, 3), a[-6:].reshape(-1, 3)]), 0); return np.concatenate([a, np.full((round(h * k), a.shape[1], 3), c, np.float32)])


def lay(a, k, src, box, by):
    """a stretch of the picture `a` drawn from other places of `src`: `by` (x, y in thousandths) gives where each spot is taken from"""
    x0, y0, x1, y1 = [round(q * k) for q in box]; y, x = np.mgrid[y0:y1, x0:x1]; X, Y = np.broadcast_arrays(*by((x + .5) / k, (y + .5) / k))
    a[y0:y1, x0:x1] = np.stack([nd.map_coordinates(src[..., c], [Y * k - .5, X * k - .5], order=1, mode='nearest') for c in range(3)], -1); return a


def longer(a, k, src, box, by, at, more, soft=5.0):
    """the same, a thing drawn `more` longer: from `at` down it goes on from what lies `more` higher, one run into the other (a cloth whose pattern comes again after `more` shows no seam)"""
    b = lay(a.copy(), k, src, box, by); c = lay(a.copy(), k, src, box, lambda x, y: by(x, y - more)); x0, y0, x1, y1 = [round(q * k) for q in box]; y = (np.arange(y0, y1) + .5)[:, None, None] / k
    m = step(at - soft, at + soft, y); a[y0:y1, x0:x1] = b[y0:y1, x0:x1] * (1 - m) + c[y0:y1, x0:x1] * m; return a


def kept(a, k, box, pts, holes=()):
    """in a box of a picture what lies in an outline, the studio's wall round it and in its openings"""
    x0, y0, x1, y1 = [round(q * k) for q in box]; im = Image.new('L', ((x1 - x0) * 2, (y1 - y0) * 2)); d = ImageDraw.Draw(im); put = lambda p, v: d.polygon([((x * k - x0) * 2, (y * k - y0) * 2) for x, y in p], fill=v); put(pts, 255); [put(h, 0) for h in holes]
    m = np.asarray(im.resize((x1 - x0, y1 - y0), Image.BOX), np.float32)[..., None] / 255; a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * m + a[-1, -1] * (1 - m); return a


def inside(a, k, pts, soft=0.0):
    """what of a picture lies in an outline (thousandths): 0 to 1"""
    h, w = a.shape[:2]; m = Image.new('L', (w, h)); ImageDraw.Draw(m).polygon([(x * k, y * k) for x, y in pts], fill=255); m = np.asarray(m, np.float32) / 255; return nd.gaussian_filter(m, soft * k) if soft else m


def shaped(d, foot, top, rear, thick, drop=True, tall=.56, high=.60):
    """A design's seat as its own side view has it: its back from `foot` to `top` metres over where the kit stands a back's foot (the head is one with it, so the kit's own head rest is left out: `drop`),
    `rear` and `thick`, lines of (height 0 to 1, metres): where its back face is and how thick it is there. The levels are the remesher's; only their corners are moved, and turned to face as they then do"""
    f = f'{NUMBERS}{d}.seats.bin'; b = open(f, 'rb').read(); o, at = b'', 0; q = json.load(open(f'{NUMBERS}{d}.json'))['seat']; tb = lambda l, x: np.interp(x, [p[0] for p in l], [p[1] for p in l])
    # (how the kit's back runs before: examples/seat/form.rs)
    bell = lambda x, at, r: .5 + .5 * np.cos(np.pi * np.minimum(np.abs((x - at) / r), 1)); front = lambda v: .074 + .014 * bell(v, .33, .33) - .006 * step(.55, .95, v); back = lambda v: -(.086 - .034 * v)
    new = lambda x, v: tb(rear, v) + (x - back(v)) / (front(v) - back(v)) * tb(thick, v)
    for n in range(9):
        nv, nt = np.frombuffer(b, '<u2', 2, at); V = np.frombuffer(b, np.uint8, nv * 14, at + 4).reshape(nv, 14).copy(); T = b[at + 4 + nv * 14:at + 4 + nv * 14 + nt * 6]; at += 4 + int(nv) * 14 + int(nt) * 6
        if n < 3:
            p = V[:, :6].copy().view('<i2').astype(float) / 20000; m = V[:, 6:9].copy().view(np.int8).astype(float) / 127; v = p[:, 1] / high; e = 1e-3; S = (top - foot) / tall
            dx = (new(p[:, 0] + e, v) - new(p[:, 0] - e, v)) / 2 / e; dy = (new(p[:, 0], v + e) - new(p[:, 0], v - e)) / 2 / e / high; p[:, 0], p[:, 1] = new(p[:, 0], v), (foot + v * (top - foot)) * high / tall
            m = np.stack([m[:, 0] / dx, (m[:, 1] - dy * m[:, 0] / dx) / S, m[:, 2]], 1); m /= np.linalg.norm(m, axis=1, keepdims=True); V[:, :6] = np.round(p * 20000).astype('<i2').view(np.uint8).reshape(nv, 6); V[:, 6:9] = np.round(m * 127).astype(np.int8).view(np.uint8)
        elif n < 6:
            # (the cushion's back corners go in between the back's sides, and not out behind them)
            p = V[:, :6].copy().view('<i2').astype(float) / 20000; e = p[:, 0] < -.1; p[e, 0] = np.maximum(p[e, 0], -.12); p[e, 2] = np.clip(p[e, 2], -.234, .234); V[:, :6] = np.round(p * 20000).astype('<i2').view(np.uint8).reshape(nv, 6)
        if n >= 6 and drop: o += bytes(4); continue
        o += np.array([nv, nt], '<u2').tobytes() + V.tobytes() + T
    open(f, 'wb').write(o); print(d, 'its back from', foot, 'to', top)


def openings(d, seat, wheel):
    """writes a design's openings into its file (only that part of it): the seat's on its front's cut (0 to 1), the wheel's on its hub's (-1 to 1, 0 to 1)"""
    f = f'{NUMBERS}{d}.json'; t = open(f).read(); r = lambda h: json.dumps([[[round(float(x), 4), round(float(y), 4)] for x, y in l] for l in h])
    for part, h in (('seat', seat), ('wheel', wheel)):
        i = t.index('"holes": ', t.index(f'"{part}": {{')) + 9; e = i; n = 0
        while True:
            n += {'[': 1, ']': -1}.get(t[e], 0); e += 1
            if not n: break
        t = t[:i] + r(h) + t[e:]
    json.loads(t); open(f, 'w').write(t)


# ------------------------------------------------------------------ Citylink's pictures
MORE = 33.7                                                    # two stars of the cloth's pattern: how much longer the seat is drawn, for the back to be as tall as the kit has it with nothing stretched
LEFT = [(326.7, 32.6), (310, 33.5), (295.3, 35.3), (292.6, 36), (288.2, 38.4), (284.9, 41.7), (281.6, 46.1), (277.8, 53.2), (274.3, 62.1), (271, 72), (269.2, 76.7), (267.2, 88.6), (265, 104), (263.2, 119.6), (261.9, 139.6), (261.2, 159.5), (261, 179.4), (261, 199.4)]
GRIP = [(326.7, 42.3), (310, 43.2), (296.5, 45.4), (292.5, 48), (289.6, 52), (287.6, 56), (286.3, 60.3), (289, 61.2), (300, 59.8), (313, 58.6), (326.7, 58.1)]
REAR = [(180.6, 362.1), (147.8, 365.5), (144.3, 366.1), (139.9, 368.3), (136.5, 372.1), (133.2, 377.6), (129.5, 385.4), (125.5, 395.4), (122.1, 404.2), (120.8, 409.8), (118.8, 424.1), (117, 439.6), (115.5, 459.6), (114.6, 479.5), (114.4, 499.4), (114.6, 519.4), (115.5, 537), (116.6, 549.3), (117.2, 570)]
REARGRIP = [(180.6, 372.6), (147.8, 375.4), (144.3, 378), (141, 383.2), (138.8, 389.8), (138.4, 393.4), (150, 392.8), (165, 391.6), (180.6, 391.2)]
Y0 = 690.0                                                     # where the strip's own things stand: each its first line at Y0
TALL = 235.7                                                   # a back from its top to its foot, on the pictures' lengths


def seats_(a, k):
    src, a = a, strip(a, k, 300); low = lambda l, y0, at: [(x, y - y0 + Y0 + (MORE if y > at else 0)) for x, y in l]
    # the front, its middle at 90: the right seat of the two, which has no yellow handle
    front = low(LEFT, 33, 150); front = edged([(x - 326.7 + 90, y) for x, y in front] + [(24.3, Y0 + TALL + 6)], 90); hole = edged([(x - 326.7 + 90, y) for x, y in low(GRIP, 33, 150)], 90)
    # (its left half, and that turned over: the light on its two sides was not the same)
    a = longer(a, k, src, (10, Y0 - 4, 170, Y0 + 262), lambda x, y: (327.2 + (x - 90), np.where((y - Y0 > 157) & (np.abs(x - 90) < 63), 2 * (157 + 33) - (y - Y0 + 33), np.minimum(y - Y0 + 33, 190))), Y0 + 117, MORE, 3); a = kept(a, k, (10, Y0 - 4, 170, Y0 + 262), front, [hole])
    # the back, its middle at 270
    rear = low(REAR, 362.4, 480); rear = edged([(x - 181.9 + 270, y) for x, y in rear], 270); hole = edged([(x - 181.9 + 270, y) for x, y in low(REARGRIP, 362.4, 480)], 270)
    a = longer(a, k, src, (190, Y0 - 4, 350, Y0 + 262), lambda x, y: (181.9 - np.abs(x - 270), np.minimum(y - Y0 + 362.4, 547.5)), Y0 + 100, MORE, 20); a = kept(a, k, (190, Y0 - 4, 350, Y0 + 262), rear, [hole])
    # the cloth alone for the cushion's top, from under the back's one crease: 380 to 520, its edges the cloth's own; then on round, as the pattern comes again
    a = lay(a, k, src, (380, Y0, 520, Y0 + 170), lambda x, y: (327.2 + (x - 450) * .855, 121.5 + (y - Y0) % (2.0 * MORE + .4)))
    # its side: from the shell's own straight piece, the cloth's edge ahead of it and the shell behind; over it where the yellow handle is, the same turned up; the grip's legs the shell's alone
    F, R = lambda y: np.interp(y, [108, 120, 140, 160, 180, 190, 200, 210, 218, 226], [682.6, 688, 696.6, 701, 703.2, 703, 699, 704, 706, 708]), lambda y: np.interp(y, [108, 120, 140, 160, 180, 190, 200, 210, 218, 226], [655.6, 658.9, 665.3, 670.8, 674.6, 675.8, 677, 680, 684.6, 692])
    def side(x, y): d = y - Y0 + 33; s = np.where(d > 108 + MORE, d - MORE, 108.5 + 38 * (1 - np.abs(((108 + MORE - d) / 38) % 2 - 1))); s = np.clip(s, 108.5, 226); u = np.clip((x - 560) / 40, 0, 1); u = np.where(d < 60, .72 + .22 * u, u); return F(s) + (R(s) - F(s)) * u, s
    return lay(a, k, src, (560, Y0, 600, Y0 + TALL), side)


EDGE = ([712, 720, 740, 760, 780, 800, 820, 850, 950], [239.5, 236.5, 226, 213.5, 205, 201.5, 200.5, 200.5, 200.2])            # the front wall's own upper edge
DESK = [(249, 161), (258, 155), (270, 151.5), (300, 147), (340, 143), (380, 141.2), (420, 140.6), (460, 140.8), (500, 142.3), (540, 145.8), (600, 152.4), (640, 157.8), (665, 162.6), (682, 170), (693.5, 181), (702, 194), (709, 209), (712.5, 222), (712, 245), (709.5, 262), (699.5, 285), (686, 305), (676, 314), (655, 320), (620, 320.5), (580, 315), (545, 305), (530, 292), (520, 274), (505, 261),
        (490, 254), (462, 250), (459, 335), (378, 335), (376, 251), (365, 254), (350, 264), (330, 282), (310, 297), (290, 303), (262, 305), (235, 303), (212, 296.5), (210, 280), (212.6, 262), (216.6, 243), (221, 225), (229, 200), (239, 178)]
X0, X1, LIP, UP, FOOT = 209.0, 948.0, 140.6, 27.0, 195.4        # the dash put together: across the picture; its lip; how much over it, how much under
AT = (20.0, 790.0)                                             # where that stands on the strip: its left end, its lip


def dash_(a, k):
    """the whole front of the bus as one dash: the driver's desk as it is, its long arc made level, and on from it the wall before the other place, brought up to the desk's height; what the picture has
    under the desk is dark. The ticket reader and the displays are the kit's own boxes"""
    src = a.copy(); y, x = (np.arange(a.shape[0])[:, None] + .5) / k, (np.arange(a.shape[1])[None] + .5) / k
    # the steering's bare end out of the column's cover; the camera's display drawn
    q = np.s_[round(232 * k):round(300 * k), round(384 * k):round(452 * k)]; b = src[q]; v, u = np.mgrid[0:b.shape[0], 0:b.shape[1]]; m = np.hypot((u + .5) / k + 384 - 416.5, ((v + .5) / k + 232 - 262) * 1.02) > 21; src[q] = filled(b, m, 9)
    src = pasted(src, k, [(626.5, 252), (675.5, 256.2), (664, 283.5), (614, 278.8)], cameras())
    out = strip(a, k, 270); w, h = X1 - X0, UP + FOOT; box = (AT[0], AT[1] - UP, AT[0] + w, AT[1] + FOOT)
    plain = lambda x: 872 + 70 * np.abs((x / 70) % 2 - 1)
    # the wall: its curved edge drawn level; under its seam, and wherever the desk stands before it, its plain board
    def wall(X, Y):
        px, d = X - AT[0] + X0, Y - AT[1]; e = np.interp(px, *EDGE); s = e + d; low = (d > 69 - 7 * np.clip((px - 757) / 43, 0, 1)) & (px < 800.5); alone = px < 716
        sx = np.where(low | alone, plain(px), px); sy = np.where(low | alone, 200.4 + np.where(d < 64, 128 - d, np.where(d > 165, 330 - d, d)), s); return sx, np.where(sy > 366, 732 - sy, np.where(d < 1.5, 202, sy))
    W = lay(out.copy(), k, src, box, wall)
    # the desk: its arc level at its lip, untouched from its shelf down
    TOPS = ([249, 270, 300, 340, 380, 420, 460, 500, 540, 600, 640, 670], [155, 151.5, 147, 143, 141.2, 140.6, 140.8, 142.3, 145.8, 152.4, 157.8, 163.5]); fall = lambda x, d: (np.interp(x, *TOPS) - LIP) * (1 - np.clip(d / 98, 0, 1))
    D = lay(out.copy(), k, src, box, lambda X, Y: (X - AT[0] + X0, LIP + np.maximum(Y - AT[1], .8) + fall(X - AT[0] + X0, np.maximum(Y - AT[1], 0))))
    M = lay(np.zeros_like(out), k, np.repeat(nd.minimum_filter(inside(a, k, DESK), 7)[..., None], 3, 2), box, lambda X, Y: (X - AT[0] + X0, LIP + np.maximum(Y - AT[1], 2.2) + fall(X - AT[0] + X0, np.maximum(Y - AT[1], 0))))
    q = np.s_[round(box[1] * k):round(box[3] * k), round(box[0] * k):round(box[2] * k)]; m, W, D = M[q][..., :1], W[q], D[q]; Y, X = np.mgrid[0:m.shape[0], 0:m.shape[1]]; d, px = (Y + .5) / k - UP, (X + .5) / k + X0
    # (the desk's own shade on the wall beside it; the dark under it, which is the driver's foot well)
    far = nd.distance_transform_edt(m[..., 0] < .5) / k; W = W * (.42 + .58 * step(0, 15, far))[..., None]; under = (1 - step(676, 700, px)) * step(100, 116, d); W = W * (1 - under[..., None]) + hexc('#0b0d0f') * under[..., None]
    out[q] = W * (1 - m) + D * m; return out


def pasted(a, k, quad, p):
    """a drawn picture laid into four corners of another (thousandths)"""
    h, w = p.shape[:2]; m, b = [], []
    for (x, y), (u, v) in zip(quad, [(0, 0), (w, 0), (w, h), (0, h)]): x, y = x * k, y * k; m += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]; b += [u, v]
    g = np.linalg.solve(np.array(m, float), np.array(b, float)); xs, ys = [q[0] * k for q in quad], [q[1] * k for q in quad]; x0, x1, y0, y1 = int(min(xs)) - 1, int(max(xs)) + 2, int(min(ys)) - 1, int(max(ys)) + 2; Y, X = np.mgrid[y0 * 2:y1 * 2, x0 * 2:x1 * 2]; X, Y = (X + .5) / 2, (Y + .5) / 2
    n = g[6] * X + g[7] * Y + 1; u, v = (g[0] * X + g[1] * Y + g[2]) / n, (g[3] * X + g[4] * Y + g[5]) / n; o = np.stack([nd.map_coordinates(p[..., c], [v - .5, u - .5], order=1, mode='nearest') for c in range(3)] + [((u > 0) & (u < w) & (v > 0) & (v < h)).astype(np.float32)], -1).reshape(y1 - y0, 2, x1 - x0, 2, 4).mean((1, 3))
    a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - o[..., 3:]) + o[..., :3] * o[..., 3:]; return a


# ------------------------------------------------------------------ its displays, drawn
TEAL, PALE = '#3fc3c0', '#dfe9ea'
def cameras():
    """the doors from over them, four small views"""
    f = Face(150, 88); f.box(0, 0, 150, 88, '#0a0f12', 3)
    for i in range(4): x, y = 4 + 72 * (i % 2), 4 + 41 * (i // 2); f.box(x, y, x + 69, y + 38, '#1c2a2e', 2); f.poly([(x + 8, y + 37), (x + 26, y + 9), (x + 44, y + 9), (x + 60, y + 37)], '#33474a'); f.line([(x + 26, y + 9), (x + 8, y + 37)], '#f0c02e', 1.4); f.line([(x + 44, y + 9), (x + 60, y + 37)], '#f0c02e', 1.4); f.text(x + 7, y + 6, str(i + 1), 8, PALE)
    return f.done()


def dials():
    f = Face(404, 164, '#07090b'); f.box(2, 2, 402, 162, '#07090b', 16); f.glow(202, 150, 120, 60, '#0f4a4c', .7); f.dial(86, 84, 66, ['0', '20', '40', '60', '80', '100'], .02, '#e9f3f6', n=5, size=11); f.dial(318, 84, 66, ['0', '5', '10', '15', '20', '25'], .22, '#e9f3f6', red=.84, n=5, size=11)
    f.text(86, 102, '0', 22); f.text(86, 119, 'km/h', 8.5, '#8fa2ab'); f.text(318, 112, 'x100', 8.5, '#8fa2ab'); f.text(202, 26, '14:20', 15); f.text(202, 45, '31\u00b0', 11, '#8fa2ab'); f.text(202, 80, 'N', 24, TEAL)
    for i, (t, q) in enumerate((('Air 1', .82), ('Air 2', .78), ('Fuel', .64))): y = 106 + i * 15; f.text(166, y, t, 8, '#8fa2ab', 'lm'); f.box(194, y - 2, 240, y + 2, '#22303a', 2); f.box(194, y - 2, 194 + 46 * q, y + 2, TEAL, 2)
    return f.done()


def route():
    """the line, its stops, how it runs"""
    f = Face(256, 164, '#0b0d0f'); f.box(5, 5, 251, 159, '#0d1b20', 7); f.box(5, 5, 251, 30, '#123a3e', 7); f.box(14, 10, 42, 25, '#f0c02e', 3); f.text(28, 17.5, '12', 11, '#14181a'); f.text(50, 17.5, 'Circle', 11, PALE, 'lm'); f.text(242, 17.5, '14:20', 11, PALE, 'rm')
    f.line([(30, 46), (30, 146)], '#1d6a6c', 4); f.line([(30, 46), (30, 74)], TEAL, 4)
    for i, (n, t) in enumerate((('Tema Station', '14:18'), ('Ridge', '14:22'), ('Kanda', '14:27'), ('37', '14:33'), ('Circle', '14:41'))): y = 46 + i * 25; f.dot(30, y, 5.5, '#0d1b20'); f.dot(30, y, 4.2, TEAL if i < 2 else '#5f8587'); f.text(44, y, n, 11 if i == 1 else 9.5, '#ffffff' if i == 1 else '#9fb4b6', 'lm'); f.text(160, y, t, 9.5, '#9fb4b6', 'rm')
    f.box(174, 40, 242, 92, '#123036', 5); f.text(208, 55, '+1', 20, '#6fe0a0'); f.text(208, 77, 'min', 9, '#9fb4b6'); f.box(174, 99, 242, 151, '#123036', 5); f.text(208, 116, '18', 20, PALE); f.text(208, 138, 'on board', 9, '#9fb4b6'); return f.done()


def reader():
    """where a card is held: its body with the display in it"""
    f = Face(146, 164, '#46494c'); f.box(9, 8, 137, 156, '#15191c', 9); f.box(20, 18, 126, 92, '#0f4b50', 5); f.glow(73, 55, 60, 40, '#1f8a8c', .8); f.text(73, 38, 'Tap here', 13); f.text(73, 70, '2.50', 18, '#f0c02e')
    for r in (10, 17, 24): f.arc(64, 124, r, -48, 48, '#cfd8da', 2.6)
    f.dot(62, 124, 3.4, '#cfd8da'); return f.done()


def roof_(a, k):
    """its ceiling without the rails, the straps and what is behind them (the rails are the kit's): from what is left of each to what is right of it, whatever is yellow there left out"""
    y0, y1 = round(372 * k), round(724 * k); gold = lambda b: step(.07, .03, b[..., 0] - b[..., 2])
    def run(x):
        n = round(3 * k); b = a[y0:y1, round(x * k):round(x * k) + n]; w = gold(b).min(1) + 1e-4; f = lambda q: nd.gaussian_filter1d(q, 9 * k, axis=0, mode='nearest'); return f(b.mean(1) * w[:, None]) / f(w)[:, None]
    for x0, x1 in ((318, 371), (629, 682)):
        i, j = round(x0 * k), round(x1 * k); L, R = run(x0 - 3), run(x1); t = ((np.arange(j - i) + .5) / (j - i))[None, :, None]; a[y0:y1, i:j] = (L[:, None] * (1 - t) + R[:, None] * t) * (1 + .010 * noise(j - i, y1 - y0, .9, 4))[..., None]
    # (the brackets' feet on the edge of the lights, and what they coloured beside them: the rows over them again, turned up)
    p, q = round(564 * k), round(706 * k)
    for x0, x1 in ((318, 384), (616, 682)): i, j = round(x0 * k), round(x1 * k); a[p:q, i:j] = a[p - (q - p):p, i:j][::-1]
    return a


prepared('B1-seats', seats_); prepared('B1-dash', dash_); prepared('B1-roof', roof_)
D0, D1 = (AT[0], AT[1] - UP), (AT[0] + X1 - X0, AT[1] + FOOT)
CUTS = dict(
    seat=[(20.6, Y0), (159.4, Y0 + TALL)], back=[(201.6, Y0), (338.4, Y0 + TALL)], pad=[(380, Y0), (520, Y0 + 166)], padfront=[(262, 197.4), (392.4, 226.6)], head=[(300, 34.5), (355, 41.5)], headback=[(150, 363.5), (211, 371)],
    side=[(Y0, 560, 600), (Y0 + TALL, 560, 600)], padside=[(703.5, 194.4, 226.4), (712, 197, 226.4), (730, 198.8, 226), (750, 197.4, 226), (780, 195, 226.2), (795, 196.4, 226), (804, 201, 225.6), (810.5, 207, 224.6)],
    valance=[(700, 420, 470), (770, 420, 470)], bench=[(385, Y0), (515, Y0 + 60)], benchpad=[(385, Y0), (515, Y0 + 30)],
    dash=[D0, D1], wheel=(293.4, 562), tube=11.8, hub=[(158.4, 512), (428.4, 690)], badge=(293.4, 567), stack=[(556, 326), (697, 374)],
    door=[(240, 415), (270, 540)], roof=[(294, 379), (706, 717)], visor=[(441, 400), (559, 448)], lamp=[(384.5, 300), (384.5, 260), (399.5, 260), (399.5, 300)], floor=[(445, 645), (615, 720)])

PLASTIC, SEAT = (.60, FINE), (.92, CLOTH)
teal = lambda a: step(.10, .22, (blur(a, .8)[..., 2] - blur(a, .8)[..., 0]) / (lum(blur(a, .8)) + .03))
SHELL = lambda a: teal(blur(a, 1.4)) > .72


def shell(a):
    """a piece of the seat with its moulded shell told from its cloth by how much colour is in it over a patch: the cloth's own fine lines are teal too"""
    m = nd.gaussian_filter(teal(a), 7); return step(.80, .92, m)


def flat_lit(a, over=.10, axis=0):
    """a cloth without the studio's light on it: every row (or column) as light as the whole"""
    m = nd.gaussian_filter1d(lum(a).mean(1 - axis), over * a.shape[axis], mode='nearest'); m = m.mean() / m; return np.clip(a * (m[:, None, None] if axis == 0 else m[None, :, None]), 0, 1).astype(np.float32)


def top_(p):
    # a slot along the windscreen; over the driver's dials nothing; the pale ledge before the other place (its colour is `paint`'s) with one round lid in it
    p.slats(p.far(.5, 38, 690, 8, 8), 15, 0); p.groove(p.far(.80, 300, 48, 48, 48), 1.6, 1.2)


def board(s, n, base, form, low, kick, at, ro=.55):
    """a wall of the saloon no picture shows square on, in the picture's colours: `form` its relief (mm) over (u, v), dark from `at` down"""
    w, h = s.flat(n); u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); m = step(at - .004, at + .004, v)[..., None]; c = hexc(base) * (1 - m) + hexc(low) * m; g = noise(w, h, .8, 11) * .5 + noise(w, h, 40, 12) * .35
    s.relief(n, c * (1 + .014 * g)[..., None] * (1 + .10 * m * (noise(w, h, .7, 9) > 1.9)[..., None] * kick), form(u, v), np.where(m[..., 0] > .5, .78, ro), FINE, 3.0)


def rounded(u, v, x0, y0, x1, y1, r, ax=1.0):
    """how far from a rounded box's edge (parts of the height; under 0: in it)"""
    x, y = np.abs(u - (x0 + x1) / 2) * ax - (x1 - x0) / 2 * ax + r, np.abs(v - (y0 + y1) / 2) - (y1 - y0) / 2 + r; return np.hypot(np.maximum(x, 0), np.maximum(y, 0)) + np.minimum(np.maximum(x, y), 0) - r


WALL, KICK = '#8d9092', '#33363a'
def paint():
    green = lambda a: step(.2, .4, blur(a, .6)[..., 1] - blur(a, .6)[..., 0]); silver = lambda a: step(.42, .56, blur(lum(a), .8))
    def trims(a): return a * (1 - .22 * silver(a))[..., None]
    def hub(a):
        h, w = a.shape[:2]; at = lambda p: area(w, h, [((x - 158.4) / 270, (y - 512) / 178) for x, y in p]); m = at([(255, 653), (331, 653), (341, 664), (347, 676), (346, 700), (241, 700), (240, 676), (246, 664)])[..., None]; return trims(a) * (1 - m) + hexc('#0d0f11') * m
    s = car('B1', CUTS, form=top_, face=UP / (UP + FOOT), tone=(.0, .01), sil=1.0, plastic=PLASTIC, cloth=SEAT, bay=((110, 292), (892, 292), (892, 604), (110, 604)), blocks=bay, mat=False, rules={'hub': [(silver, .3, NONE)], 'dash': [(green, .35, NONE)]}, fix=dict(hub=hub),
            swatch=cells('#3f4245', '#4b535b', '#a3a4a1', '#f0c02e', '#2b2d30', '#3a3d40'))
    # the seat: a grey cloth with teal lines in a teal shell, its grip a hard black rubber; where the handle is open it is dark, for the light form, which has no hole there
    def seat(n, l, hole, mid, y0, at):
        w, h = s.flat(n); a = clean(cut('B1-seats', CUTS[n], w, h), 4, .66); (x0, q0), (x1, q1) = CUTS[n]; put = lambda p: [((x - x0) / (x1 - x0), (y - q0) / (q1 - q0)) for x, y in p]; low = lambda l: [(x - mid[0] + mid[1], y - y0 + Y0 + (MORE if y > at else 0)) for x, y in l]
        a = filled(a, area(w, h, put(edged([(x + 1.0, y + .6) for x, y in low(l)] + [(x0 + 5, q1 + 3)], mid[1]))) > .6, 1.5); m = area(w, h, put(edged(low(hole), mid[1])))
        # (the wall's pale line round its opening: what is beside it)
        a = filled(a, ~nd.binary_dilation(nd.binary_dilation(m > .3, iterations=7) & (lum(a) > .42) & (np.ptp(a, -1) < .20), iterations=1), .8); m = m[..., None]; return a * (1 - m) + hexc('#12191b') * m
    def edge(n):
        """how much a spot is the seat's outer edge: 8 spots in from its line, and all over its grip"""
        w, h = s.flat(n); (x0, q0), (x1, q1) = CUTS[n]; l, mid, y0, at = (LEFT, (326.7, 90), 33, 150) if n == 'seat' else (REAR, (181.9, 270), 362.4, 480); d = nd.distance_transform_edt(area(w, h, edged([((x - mid[0] + mid[1] - x0) / (x1 - x0), (y - y0 + Y0 + (MORE if y > at else 0) - q0) / (q1 - q0)) for x, y in l] + [((l[-1][0] - mid[0] + mid[1] - x0) / (x1 - x0), 1.02)], .5)) > .5); return np.maximum(1 - step(6, 9, d), (np.arange(h)[:, None] < .15 * h).astype(np.float32))
    def grained(n, a, sm):
        h = a.shape[0]; g = (np.ptp(blur(a, 1), -1) < .07) & (np.arange(h)[:, None] < .075 * h); r, k = made_of(a, *SEAT, [(sm, .42, NONE)]); s.put(n, a.astype(np.float32), np.where(g, .8, r), np.where(g, VINYL, k))
    a = seat('seat', LEFT, GRIP, (326.7, 90), 33, 150); grained('seat', a, shell(a) * edge('seat')); front = a; a = seat('back', REAR, REARGRIP, (181.9, 270), 362.4, 480); grained('back', a, np.ones(a.shape[:2], np.float32))
    x, y, w, h = s.at('seat'); ref = np.median(s.rgb[y + h // 3:y + h * 3 // 4, x + w // 4:x + w * 3 // 4], (0, 1))
    for n in ('side', 'padside'):
        w, h = s.flat(n); a = between('B1-seats', CUTS[n], w, h, n != 'side'); m = 1 - shell(a); q = m * (np.arange(h)[:, None] > (.13 * h if n == 'side' else 0)); a = like(a, q, ref)
        if n == 'side':
            # (its cloth is the front's own, gone on round the edge, in the light the side's picture has it in: that picture has it end on)
            X, Y = np.meshgrid(np.arange(w) * .85 + 150, 200 + (np.arange(h) * 1.13) % (MORE * 2 / TALL * front.shape[0])); c = np.stack([nd.map_coordinates(front[..., i], [Y, X], order=1, mode='reflect') for i in range(3)], -1); l = blur(lum(a), 5); a = a * (1 - q[..., None]) + c * np.clip(l / max(np.median(l[q > .5]), 1e-3), .45, 1.25)[..., None] * q[..., None]
        s.put(n, a, *made_of(a, *SEAT, [(shell(a), .42, NONE)]))
    w, h = s.flat('pad'); t = int(h * .74); a, b = cut('B1-seats', CUTS['pad'], w, t), clean(cut('B1-seats', CUTS['padfront'], w, h - t), 3, .66); a = flat_lit(a, .03); m = 1 - shell(b); a = np.concatenate([a, like(b, m, np.median(a, (0, 1)))], 0).astype(np.float32); m = shell(a); m[:t] = 0; s.put('pad', a, *made_of(a, *SEAT, [(m, .42, NONE)]))
    w, h = s.flat('valance'); s.put('valance', knit(hexc('#36393c'), w, h, .02), .62, FINE); w, h = s.flat('head'); s.put('head', knit(hexc('#3a3d40'), w, h, .02), .8, VINYL)
    # the dash's top: dark over the desk, the pale ledge beyond it
    w, h = s.flat('dash'); top(s, np.full((h, w, 3), hexc('#3c4043'), np.float32), 1.0, top_); x, y, W, H = s.at('top'); q = np.s_[y:y + H, x:x + W]; u, v = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H); m = step(.683, .689, u) * (1 - step(.955, .975, v)) * step(.10, .115, v); s.rgb[q] = s.rgb[q] * (1 - m[..., None]) + s.rgb[q] / hexc('#3c4043') * hexc('#838a8f') * m[..., None]
    displays(s, [(0, dials()), (412, route()), (676, reader())])
    # the ceiling as its picture has it, its two lines of light; its grilles are drawn, so nothing stands out of it
    w, h = s.flat('roof'); a = cut('B1-roof', CUTS['roof'], w, h); s.put('roof', np.clip(a, 0, 1), .9, NAP, mm=.5)
    # the floor: a hard dark sheet with fine pale and dark grains in it
    w, h = s.flat('floor'); c = hexc('#55585c'); g = noise(w, h, .45, 21); a = c * (1 + .02 * noise(w, h, 30, 22))[..., None] * (1 + .20 * step(1.5, 3.0, g) - .16 * step(1.5, 3.0, -g))[..., None]; s.put('floor', a.astype(np.float32), .74, FINE, h=np.zeros((h, w)))
    # the saloon's sides under the windows: a ledge, the plain grey board, a rail, the floor's sheet turned up the wall; under that (the sliding door's lower half alone) the door's dark frame
    def wall(u, v): j = lambda x: np.exp(-((u - x) / .0016) ** 2); return 9 * step(.128, .142, v) * (1 - step(.188, .204, v)) + 4 * step(.448, .454, v) * (1 - step(.470, .476, v)) - 2.4 * (j(.27) + j(.5) + j(.73)) * (v > .205) * (v < .448) + 6 * step(.0, .012, -rounded(u, v, .08, .60, .92, .95, .05, 2.3))
    board(s, 'sdoor', WALL, wall, KICK, 1.0, .473)
    # a door's card in the same: the ledge, a dark arm rest across it, a pocket's line, the kick plate
    def card(u, v): return 7 * (1 - step(.075, .10, v)) + 10 * step(0, .012, -rounded(u, v, .10, .33, .90, .44, .05, 1.33)) - 5 * step(0, .010, -rounded(u, v, .12, .56, .80, .74, .035, 1.33)) + 4 * step(.82, .828, v)
    board(s, 'door', WALL, card, KICK, 1.0, .824); x, y, w, h = s.at('door'); q = np.s_[y:y + h, x:x + w]; u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); m = step(0, .010, -rounded(u, v, .10, .33, .90, .44, .05, 1.33))[..., None]; s.rgb[q] = s.rgb[q] * (1 - m) + s.rgb[q] / hexc(WALL) * hexc('#3f4245') * m; return s


def bay(t):
    # (a rear engine from behind: the radiator on one side, the block across, its pipes and belts)
    t.box([(110, 300), (300, 300), (300, 600), (110, 600)], 170, soft=4); t.box([(340, 330), (680, 330), (680, 470), (340, 470)], 205, soft=5); t.box([(360, 470), (660, 470), (660, 560), (360, 560)], 150, soft=5); t.box([(710, 320), (880, 320), (880, 560), (710, 560)], 160, soft=4)
    t.tube([(300, 340), (420, 318), (560, 322), (700, 345)], 13, 214, 224, 222, 210)


if __name__ == '__main__':
    subprocess.run(['node', f'{ROOT}/tools/npc/seats.mjs', 'B1', '--other=170,84,4', '--own=340,160,4', '--light=24,24,4'], check=True, cwd=ROOT)
    # its grip's opening a little in from what the picture shows dark round it, and the one between the wheel's lower spokes
    (x0, y0), (x1, y1) = CUTS['seat']; g = [(326.7, 43.2), (297.3, 46.4), (289.4, 54.5), (287.8, 60), (326.7, 57.4)]; g = edged([(x - 326.7 + 90, y - 33 + Y0) for x, y in g], 90); g = [p for i, p in enumerate(g) if np.hypot(p[0] - g[i - 1][0], p[1] - g[i - 1][1]) > .3]
    openings('B1', [[((x - x0) / (x1 - x0), (y - y0) / (y1 - y0)) for x, y in g]], [[((x - 293.4) / 135, (y - 512) / 178) for x, y in [(256, 654), (331, 654), (340, 664), (345.4, 676), (344, 684), (330, 690.4), (293.4, 693), (257, 690.4), (242, 684), (241.4, 676), (247, 664)]]])
    # (its back face straight, forward from the cushion's end up; the shell and its pad 85 mm there, the handle 34)
    shaped('B1', -.10, .64, [(0, -.088), (.12, -.084), (.34, -.052), (.50, -.036), (.80, -.028), (.90, -.020), (1, -.020)], [(0, .162), (.13, .160), (.34, .128), (.55, .104), (.78, .092), (.835, .080), (.875, .042), (1, .040)])
