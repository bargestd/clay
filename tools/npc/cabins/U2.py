"""Trail's sheet, cut out of its own pictures (recipe.py): matt black and graphite, one bare metal line, nothing hung on it. (`bent`, `plainly`, `faced`, `drawn`, `gauge`: used by U3 and P1 too)"""
import cabinsheet
from recipe import *

SIZES = {**CAR, 'dash': (2048, 616), 'screens': (912, 224), 'bench': (600, 272), 'benchpad': (600, 128), 'floor': (352, 104), 'roof': (192, 192), 'rear': (352, 168), 'back': (336, 400), 'top': (1024, 224), 'valance': (352, 128), 'door': (720, 440)}
CUTS = dict(
    seat=[(173.5, 90), (326.5, 243)], pad=[(181, 197), (319, 241)], padfront=[(184, 250), (316, 283)], back=[(169, 430), (331, 600)], head=[(221.5, 22), (278.5, 75.5)], headback=[(219.5, 355), (280.5, 411)],
    side=[(98, 829, 856), (104, 822, 857.5), (112, 816, 858.5), (124, 810, 858.5), (136, 805.5, 856), (150, 799.5, 851), (165, 789.5, 845), (180, 780, 839), (195, 772.5, 834.5), (210, 769, 830), (225, 768.5, 826), (242, 772, 823)],
    padside=[(758, 257, 262.5), (740, 252.5, 264), (720, 249, 265), (700, 246.5, 265), (680, 245, 264), (661, 245, 263.5), (652, 246, 270), (645.5, 248, 262)],
    valance=[(816, 260, 273), (811, 254, 285), (806, 251, 290), (797, 251, 300), (788, 252.5, 306), (765, 260, 308), (740, 266.5, 308), (700, 267, 308), (680, 266, 307), (671, 265.5, 301), (663, 266, 292), (657, 268, 283)],
    bench=[(570, 421), (929, 575)], benchpad=[(557, 579), (943, 636)],
    dash=[(70, 56), (930, 333)], wheel=(248, 558.5), tube=12, hub=[(117, 512), (379, 692)], badge=(248, 569), console=[(479, 649), (479, 478.5), (951, 484), (951, 645)],
    door=[(265, 284), (776, 288.5), (782, 610), (313, 610)], roof=[(350, 250), (650, 600)], visor=[(241, 111), (430, 98), (431, 152), (250, 167)], lamp=[(460, 98), (546, 121)],
    floor=[(400, 550), (600, 600)], rear=[(278, 284), (725, 284), (690, 455), (312, 455)])


# ---- what the shared table has no name for
def bent(a, pts):
    """a surface drawn on along its height: `pts` (how far down it is to lie, how far down it is now)"""
    h = a.shape[0]; v = np.interp((np.arange(h) + .5) / h, *zip(*pts)) * h - .5; i = np.clip(np.floor(v).astype(int), 0, h - 2); t = np.clip(v - i, 0, 1)[:, None, None]; return (a[i] * (1 - t) + a[i + 1] * t).astype(np.float32)


def plainly(a, m, c=None, k=8, keep=1.0):
    """where `m` is, one colour (`c`, else what is most there) with the picture's own grain on it: a lamp's glare, a thing's leftover"""
    m = np.clip(m, 0, 1); c = np.median(a[m > .9], 0) if c is None else hexc(c) if isinstance(c, str) else c; l = lum(a) + .01; return (a * (1 - m[..., None]) + np.clip(c * np.clip(1 + keep * (l / blur(l, k) - 1), .6, 1.5)[..., None], 0, 1) * m[..., None]).astype(np.float32)


def boxed(a, x0, y0, x1, y1, soft=.006):
    """a soft box on a surface, in parts of it"""
    h, w = a.shape[:2]; v, u = np.mgrid[0:h, 0:w]; u, v = (u + .5) / w, (v + .5) / h; q = soft * w / h; return (step(x0 - soft, x0 + soft, u) * (1 - step(x1 - soft, x1 + soft, u)) * step(y0 - q, y0 + q, v) * (1 - step(y1 - q, y1 + q, v))).astype(np.float32)


def flatly(a, box, soft=.008):
    """a stretch of a surface that is the same all along it (its box in parts of it): what it is down it, without the studio's cloud"""
    h, w = a.shape[:2]; x0, y0, x1, y1 = [round(q * s) for q, s in zip(box, (w, h, w, h))]; p = nd.gaussian_filter1d(np.median(a[:, x0:x1], 1), 5, axis=0, mode='nearest')[:, None]; return plainly(a, boxed(a, *box, soft), 0, keep=0) if y1 <= y0 else (a * (1 - (m := boxed(a, *box, soft)[..., None])) + p * m).astype(np.float32)


def behind(a, box, left, right, soft=.004):
    """what runs along behind a thing: down its box, what is seen down a strip on either side of it, the one passing into the other (nothing repeats along it)"""
    h, w = a.shape[:2]; col = lambda q: np.median(a[:, round(q[0] * w):max(round(q[0] * w) + 2, round(q[1] * w))], 1)[:, None]; t = np.clip(((np.arange(w) + .5) / w - box[0]) / (box[2] - box[0]), 0, 1)[None, :, None]; n = nd.gaussian_filter(np.random.default_rng(4).standard_normal((h, w)).astype(np.float32), .8); m = boxed(a, *box, soft)[..., None]
    return (a * (1 - m) + np.clip((col(left) * (1 - t) + col(right) * t) * (1 + .05 * n[..., None]), 0, 1) * m).astype(np.float32)


def dull(a, top=1.10, k=7):
    """a piece of cloth without the studio's light on its edges: no stretch of it much paler than most of it is (its stitches stay)"""
    l = lum(a); b = blur(l, k); return (a * np.minimum(1, top * np.median(l) / np.maximum(b, .01))[..., None]).astype(np.float32)


def edged(a, top=0.0, foot=0.0, sides=0.0):
    """a surface's upper and lower edge as what is just inside them (turned over)"""
    a = a.copy(); n, m = round(top * a.shape[0]), round(foot * a.shape[0])
    if n: a[:n] = a[n:2 * n][::-1]
    if m: a[-m:] = a[-2 * m:-m][::-1]
    if sides: q = round(sides * a.shape[1]); a[:, :q] = a[:, q:2 * q][:, ::-1]; a[:, -q:] = a[:, -2 * q:-q][:, ::-1]
    return a


def grey(a, k=.85, tint=(.985, 1.0, 1.03)):
    """the studio's warm and olive light out of what is black"""
    return (a * (1 - k) + k * lum(a)[..., None] * np.array(tint, np.float32)).astype(np.float32)


def sat(a, seat=.58, y=.42, sx=1.6, sy=9.0):
    """a bench's cushion, seen nearly edge on in its picture, laid at its full depth: its seams kept (from `y` down is its front, laid from `seat`), its cloth's threads, drawn out to streaks, taken off (the grain is the shader's)"""
    a = bent(a, [(0, 0), (seat, y), (1, 1)]); h = a.shape[0]; b = nd.gaussian_filter(a, (sy, sx, 0), mode='nearest'); m = (1 - step(seat - .10, seat - .02, (np.arange(h) + .5) / h))[:, None, None]; return (a * (1 - m) + b * m).astype(np.float32)


def faced(n): return ImageFont.truetype(f'{ROOT}/pipeline/cache/fonts/PlusJakartaSans-VariableFont_wght.ttf', max(6, round(n)))


class Drawn:
    """a display switched on, drawn at three times its size: places in px of the sheet"""
    def __init__(s, w, h, ground='#030405', K=3): s.w, s.h, s.K = w, h, K; s.im = Image.new('RGB', (w * K, h * K), ground); s.d = ImageDraw.Draw(s.im)
    def text(s, x, y, t, n, c='#e9ecee', an='mm', wt=700): f = faced(n * s.K); f.set_variation_by_axes([wt]); s.d.text((x * s.K, y * s.K), t, font=f, fill=c, anchor=an)
    def box(s, x0, y0, x1, y1, c, r=0, line=None, wide=1): k = s.K; s.d.rounded_rectangle([x0 * k, y0 * k, x1 * k, y1 * k], r * k, fill=c, outline=line, width=round(wide * k))
    def line(s, pts, c, wide): s.d.line([(x * s.K, y * s.K) for x, y in pts], fill=c, width=max(1, round(wide * s.K)), joint='curve')
    def poly(s, pts, c): s.d.polygon([(x * s.K, y * s.K) for x, y in pts], fill=c)
    def disc(s, x, y, r, c=None, line=None, wide=1): k = s.K; s.d.ellipse([(x - r) * k, (y - r) * k, (x + r) * k, (y + r) * k], fill=c, outline=line, width=round(wide * k))
    def arc(s, x, y, r, a, b, c, wide): k = s.K; s.d.arc([(x - r) * k, (y - r) * k, (x + r) * k, (y + r) * k], a, b, fill=c, width=round(wide * k))
    def gauge(s, x, y, r, at, marks, name, big, *, ring='#5f666c', ink='#e9ecee', hand='#e8ecef', red=0, core='#10151a'):
        """a round dial: `marks` round it, its hand `at` of the way, the last `red` of it red"""
        s.disc(x, y, r, core); s.arc(x, y, r, 135, 405, ring, r * .035); n = len(marks); on = lambda t, q: (x + r * q * np.cos(np.radians(135 + 270 * t)), y + r * q * np.sin(np.radians(135 + 270 * t)))
        if red: s.arc(x, y, r * .97, 405 - 270 * red, 405, '#c8402e', r * .07)
        for k in range((n - 1) * 5 + 1): t = k / ((n - 1) * 5); s.line([on(t, .95), on(t, .82 if k % 5 == 0 else .89)], ink if k % 5 == 0 else ring, r * (.03 if k % 5 == 0 else .016))
        for k, m in enumerate(marks): s.text(*on(k / (n - 1), .66), m, r * .17, ink, wt=600)
        s.line([on(at, .30), on(at, .88)], hand, r * .05); s.text(x, y - r * .03, big, r * .30, ink); s.text(x, y + r * .22, name, r * .13, '#8b9399', wt=500)
    def way(s, box, ground, road, ink, r=4):
        """a piece of the city's map with the way drawn on it, in a rounded box"""
        x0, y0, x1, y1 = box; k = s.K; big = Image.new('RGB', s.im.size); m = Drawn(1, 1); m.im, m.d, m.K = big, ImageDraw.Draw(big), k; P = lambda pts: [(x0 + u * (x1 - x0), y0 + v * (y1 - y0)) for u, v in pts]; q = (y1 - y0) / 100
        m.box(x0, y0, x1, y1, ground); m.poly(P([(0, .84), (.3, .78), (.6, .9), (1, .86), (1, 1), (0, 1)]), '#1c3c48')
        for pts, w in (([(0, .21), (.28, .28), (.64, .17), (1, .09)], 4.5), ([(.14, 0), (.2, .35), (.17, .70), (.29, 1)], 4.5), ([(0, .6), (.34, .56), (.74, .63), (1, .51)], 4.5), ([(.54, 0), (.5, .35), (.59, .66), (.56, 1)], 4.5), ([(.81, 0), (.84, .43), (.77, .87)], 2.4), ([(0, .4), (.44, .44), (1, .31)], 2.4), ([(.34, 0), (.37, .56), (.39, .87)], 2.4), ([(.64, .35), (.94, .74)], 2.4), ([(.68, .05), (.72, .5)], 1.8), ([(.05, .1), (.10, .55)], 1.8)): m.line(P(pts), road, w * q)
        a = P([(.29, 1), (.17, .70), (.185, .58), (.34, .56), (.53, .59), (.5, .35), (.52, .21), (.64, .17), (.89, .11)]); m.line(a, ink, 4.4 * q); c = P([(.185, .58)])[0]; m.disc(*c, 5.2 * q, '#ffffff'); m.disc(*c, 3.4 * q, ink)
        z = Image.new('L', s.im.size); ImageDraw.Draw(z).rounded_rectangle([x0 * k, y0 * k, x1 * k, y1 * k], r * k, fill=255); s.im.paste(big, (0, 0), z); s.d = ImageDraw.Draw(s.im)
    def done(s): return np.asarray(s.im.resize((s.w, s.h), Image.LANCZOS), np.float32) / 255


def part(size, x0, y0, x1, y1): return [round(x0 / size[0], 4), round(y0 / size[1], 4), round(x1 / size[0], 4), round(y1 / size[1], 4)]      # a slab's `part`, from px


# ---- Trail's own
GLASS = dict(speed=(4, 4, 512, 220), map=(524, 4, 904, 220))                    # its two displays on `screens`


def glass():
    d = Drawn(*SIZES['screens']); sand, grey, teal = '#d8b98a', '#8b9399', '#5e9aa6'
    x0, y0, x1, y1 = GLASS['speed']; my = (y0 + y1) / 2 + 4
    d.gauge(x0 + 112, my, 92, .02, [str(k) for k in range(0, 7)], 'x1000 rpm', '0.8', red=.17); d.gauge(x1 - 112, my, 92, .0, ['0', '30', '60', '90', '120', '150', '180', '210'], 'km/h', '0')
    m = (x0 + x1) / 2; d.text(m, y0 + 26, '14:20', 17); d.text(m, my - 14, 'P', 40, sand); d.text(m, my + 18, '4H', 16, teal); d.text(m, my + 62, '31\u00b0', 15, grey); d.box(m - 26, my + 80, m + 26, my + 85, '#262c31', 2); d.box(m - 26, my + 80, m + 10, my + 85, teal, 2)
    x0, y0, x1, y1 = GLASS['map']; x0, y0, x1, y1 = x0 + 24, y0 + 15, x1 - 24, y1 - 15
    d.box(x0, y0, x1, y1, '#12181c', 3); d.text(x0 + 12, y0 + 15, '14:20', 15, an='lm'); d.text(x1 - 12, y0 + 15, '31\u00b0', 14, grey, 'rm'); d.way((x0 + 8, y0 + 30, x1 - 112, y1 - 8), '#1d262b', '#46535b', '#d99a4e')
    d.box(x0 + 16, y0 + 38, x0 + 92, y0 + 60, '#0c1114', 5); d.poly([(x0 + 24, y0 + 54), (x0 + 24, y0 + 46), (x0 + 30, y0 + 46), (x0 + 30, y0 + 42), (x0 + 38, y0 + 48), (x0 + 30, y0 + 54), (x0 + 30, y0 + 50), (x0 + 28, y0 + 50), (x0 + 28, y0 + 54)], sand); d.text(x0 + 45, y0 + 49, '350 m', 13, an='lm')
    a, b = x1 - 104, x1 - 8; d.box(a, y0 + 30, b, y0 + 112, '#1b2328', 4); d.box(a + 8, y0 + 38, a + 42, y0 + 72, teal, 3); d.disc(a + 25, y0 + 55, 10, '#1b2328'); d.disc(a + 25, y0 + 55, 3, teal); d.text(a + 50, y0 + 47, 'Highlife', 11.5, an='lm'); d.text(a + 50, y0 + 63, '90.5 FM', 10, grey, 'lm'); d.box(a + 8, y0 + 82, b - 8, y0 + 85, '#3a444a', 1); d.box(a + 8, y0 + 82, a + 52, y0 + 85, sand, 1)
    d.poly([(a + 44, y0 + 94), (a + 44, y0 + 106), (a + 54, y0 + 100)], '#e9ecee'); d.poly([(a + 24, y0 + 94), (a + 24, y0 + 106), (a + 15, y0 + 100)], grey); d.poly([(a + 74, y0 + 94), (a + 74, y0 + 106), (a + 83, y0 + 100)], grey)
    d.box(a, y0 + 118, b, y1 - 8, '#1b2328', 4); d.text(a + 10, y0 + 136, '22\u00b0', 17, an='lm'); d.text(b - 10, y0 + 136, 'Auto', 11, grey, 'rm'); d.box(a + 8, y0 + 150, b - 8, y0 + 153, '#3a444a', 1); d.box(a + 8, y0 + 150, a + 34, y0 + 153, teal, 1)
    return d.done()


V = lambda y: (y - 56) / 277
U = lambda x: (x - 70) / 860


def top_(p):
    # the slot along the glass, the loudspeaker's grille, the seam of the hood over the dials
    p.slats(p.far(.5, 46, 560, 9, 9), 15, 0); d = p.far(.5, 190, 120, 34, 10); p.pit(d, 1.5, 3, .25); p.groove(d, 1.6, 1.5); p.h += .9 * np.sin(p.X * .9) * np.sin(p.Y * .9) * (d < -8); p.groove(p.far(.21, 420, 170, 200, 60), 2.2, 2.0)


def dash(a):
    h, w = a.shape[:2]; v, u = np.mgrid[0:h, 0:w]; u, v = (u + .5) / w, (v + .5) / h; black = np.array(hexc('#3b3d40'))
    # its top's front edge in its own plastic: the studio's lamp lay on it, the windscreen's strip behind it
    hood = np.interp(u, [U(x) for x in (138, 146, 158, 170, 180, 330, 344, 356, 368, 378)], [V(y) for y in (88, 87, 81, 73, 64.6, 64.6, 71, 78, 85, 88)]); m = (1 - step(-.004, .006, v - hood))
    a = plainly(a, m * 1.0, black, keep=0); a = plainly(a, (1 - step(V(83), V(88), v)) * (1 - step(U(130), U(146), u) * (1 - step(U(364), U(380), u))), black, keep=.3)
    e = np.minimum(u, 1 - u); a = plainly(a, step(.0, .006, .034 - e - np.maximum(0, v - V(84)) * .16) * (1 - step(V(104), V(107), v)), black, keep=0)      # (the room behind its round corners)
    # the column, cut open in the picture: the dials' frame, the ledge, the metal line and the panel under them run on behind it
    a = behind(a, (U(181), V(152), U(330), V(246)), (U(174), U(180)), (U(329), U(336))); a = without(a, (U(178), V(243), U(332), V(332)), 0, (U(640), V(280), U(840), V(330)))
    # the gear lever before the middle (its twin's half of the cubby), the console's end
    a = copied(a, (U(500), V(258), U(568), V(333)), (U(432), V(258)), True)
    a = plainly(a, boxed(a, U(410), V(323), U(590), 1.2, .004), '#101214', keep=.3)
    # the studio's light off the long panel and off the dials' glass
    a = flatly(a, (U(628), V(95), U(853), V(181))); a = plainly(a, boxed(a, U(160), V(76), U(342), V(158), .004), '#07090b', keep=0); a = plainly(a, boxed(a, U(342), V(100), U(352.5), V(127), .004), None, keep=0); return grey(a)


def console(a):
    a = grey(a)
    # (the lever is a thing of its own, standing on it: its well is left)
    return plainly(plainly(a, boxed(a, .15, .188, .47, .225, .01)), boxed(a, .185, .215, .445, .355, .012), '#191a1c', keep=.2)


def seat(a):
    # (its hinges' covers beside its foot are not its cloth)
    a = run(a, (0, .85, .075, 1), (.085, .15), .01); return run(a, (.925, .85, 1, 1), (.85, .915), .01)


def pad(a):
    # (the frame's covers at the back corners of its foot; the lever by its front)
    for u0, u1, t in ((0, .10, (.115, .17)), (.90, 1, (.83, .885))): a = run(a, (u0, .56, u1, .735), t, .01)
    return dull(edged(run(a, (.935, .85, 1, 1), (.86, .915), .01), sides=.03))


def back(a):
    for u0, u1, t in ((0, .11, (.12, .165)), (.89, 1, (.835, .88))): a = run(a, (u0, .87, u1, 1), t, .01)
    return edged(a, .02)


def rim(a): h = a.shape[0]; a = a.copy(); a[h - h // 2:] = a[:h // 2][::-1] * .86; return a      # (its inner side runs into the spokes: as its outer one is)


def bench(a):
    # (the picture's middle head rest: the kit has its own; the brackets at its foot)
    h, w = a.shape[:2]; n, m = round(.075 * h), round(.09 * h); i, j = round(.40 * w), round(.60 * w); a = a.copy(); a[:m, i:j] = a[m:2 * m, i:j][::-1]
    for u0, u1, t in ((0, .085, (.095, .15)), (.915, 1, (.85, .905))): a = run(a, (u0, .60, u1, 1), t, .02)
    return a


def bay(t):
    # the cowl; the wings and the panel across the front
    t.box([(110, 128), (890, 128), (890, 166), (110, 166)], 268); t.box([(92, 180), (128, 176), (62, 540), (25, 540)], 236, paint=True); t.box([(872, 176), (908, 180), (975, 540), (938, 540)], 236, paint=True); t.box([(25, 528), (95, 560), (262, 612), (738, 612), (905, 560), (975, 528), (975, 645), (25, 645)], 240, paint=True)
    # the engine under its flat cover; the air box, its hose, the blower and its shield
    t.box([(447, 188), (555, 188), (562, 300), (580, 340), (580, 395), (562, 414), (448, 414), (431, 395), (431, 340), (440, 300)], 250, soft=3); t.box([(140, 290), (250, 285), (268, 330), (262, 405), (118, 395)], 215, soft=3); t.tube([(262, 345), (305, 372), (350, 385), (385, 355)], 25, 208, 205, 200, 195); t.disc(372, 330, 40, 192, 8); t.box([(318, 230), (430, 215), (430, 290), (345, 310)], 185, soft=4)
    # the two batteries, the fuses, the brakes, the pots
    t.box([(100, 425), (275, 425), (270, 520), (90, 520)], 205); t.box([(735, 425), (905, 425), (912, 520), (735, 520)], 205); t.box([(745, 345), (880, 345), (890, 410), (750, 410)], 212); t.disc(735, 235, 62, 180, 12); t.box([(722, 210), (778, 210), (778, 278), (725, 278)], 216); t.disc(755, 226, 17, 232, 5); t.box([(795, 275), (870, 275), (870, 330), (800, 340)], 190)
    t.box([(140, 225), (218, 225), (218, 288), (140, 288)], 215, soft=3); t.disc(183, 235, 18, 230, 5); t.disc(256, 232, 28, 208, 8); t.disc(790, 550, 27, 218, 6); t.disc(655, 440, 22, 215, 5)
    # the pipes, the belt's wheels, the radiator and its shroud, the bonnet's catches
    t.tube([(562, 318), (610, 318), (655, 345), (680, 400), (697, 440)], 25, 215, 215, 205, 185); t.tube([(480, 475), (560, 475), (640, 478), (690, 512), (706, 556)], 15, 196, 200, 200, 196); t.tube([(303, 300), (305, 235), (340, 215), (395, 192), (440, 210)], 8, 190, 205, 205, 205); t.disc(365, 490, 38, 172, 6); t.disc(451, 508, 25, 160); t.disc(615, 520, 35, 145)
    t.box([(320, 556), (420, 525), (570, 525), (660, 556)], 205, soft=2); t.box([(305, 563), (695, 563), (695, 610), (305, 610)], 225); t.box([(258, 565), (292, 565), (297, 632), (255, 632)], 250); t.box([(708, 565), (742, 565), (745, 632), (703, 632)], 250)


def bared():
    """its own wings are dark: brought up to a bare grey, which the vehicle's paint takes the place of (cabinsheet.py `engine`)"""
    a = pic('U2-bonnet').copy(); k = a.shape[1] / 1000; m = Image.new('L', a.shape[1::-1]); d = ImageDraw.Draw(m)
    for q in ([(88, 170), (130, 172), (70, 530), (262, 605), (738, 605), (930, 530), (870, 172), (912, 170), (985, 560), (985, 650), (15, 650), (15, 560)],): d.polygon([(x * k, y * k) for x, y in q], fill=255)
    m = nd.gaussian_filter(np.asarray(m, np.float32) / 255, 3)[..., None]; l = lum(a)[..., None]; cabinsheet._pics['U2-bonnet'] = (a * (1 - m) + m * np.clip(np.where(l > .16, l * 2.3, l), 0, .8)).astype(np.float32)


PLASTIC, SEAT = (.62, FINE), (.95, CLOTH)


def paint():
    bared(); metal = lambda a: step(.42, .56, lum(a)); graphite = np.array(hexc('#454547')); tone = lambda a: like(a, np.ones(a.shape[:2]), graphite * 1.02)
    s = car('U2', CUTS, plastic=PLASTIC, cloth=SEAT, form=top_, face=.02, tone=(.0, .001), sil=.97, blocks=bay, bay=((110, 148), (890, 148), (968, 642), (32, 642)), floor=(.8, RIBS), cap=.006, rules={'dash': [(metal, .3, NONE)], 'console': [(lambda a: boxed(a, .02, .515, .98, .92, .01), .5, VINYL)]},
        fix=dict(seat=seat, hub=grey, door=grey, dash=dash, bench=bench, console=console, rim=rim, side=lambda a: tone(dull(a, 1.06)), padside=lambda a: tone(dull(edged(a, .06, .16), 1.04)), back=lambda a: tone(dull(back(a), 1.06)), pad=lambda a: like(pad(a), np.ones(a.shape[:2]), graphite * .98), benchpad=lambda a: sat(plainly(a, 1 - hue('#4a4a4c', .22)(a), graphite * .8, keep=0))), swatch=cells('#3b3d40', '#454547', '#2f2f31', '#9fa6b0', '#26282b', '#1f2022', cloth_ro=.95))
    w, h = s.flat('screens'); s.put('screens', glass(), .16, NONE, h=np.zeros((h, w))); w, h = s.flat('visor'); s.put('visor', cut('U2-roof', CUTS['visor'], w, h) * .72, .85, NAP, mm=.4)
    # (the boot's mat: rubber, a rib to the hand's width, all the way back)
    w, h = s.flat('floor'); x = (np.arange(w) + .5) / w * 14 % 1; rib = (step(.30, .36, x) * (1 - step(.64, .70, x)))[None].repeat(h, 0); a = hexc('#2c2d30') * (1 + .16 * rib - .22 * (np.abs(np.gradient(rib, axis=1)) > .15) + .03 * noise(w, h, 3, 6))[..., None]; s.put('floor', a.astype(np.float32), .8, FINE, h=2.2 * rib)
    w, h = s.flat('lamp'); s.put('lamp', cut('U2-cabin', CUTS['lamp'], w, h), .4, NONE); return s
