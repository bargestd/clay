"""The packs' printed things made the mall's own (Kobina, 28 Dec 2026: "I remesh and place the Zeps3D models and the booth, leaving out real brands"; "change the
dollars to cedis"; "just ₵"): labels, bags, cans, cartons and adverts cut from the pictures of "Gas Station Convenience Store Interior" by Zeps3D, whatever was a
name, a seal or a price painted over.

  uv run --no-project --with numpy --with pillow python -I tools/mall/pack_art.py <folder with station/> [--sheet out.jpg]

Out: pipeline/cache/mall/packs/art/<id>.png and art.json (goods.py reads both). Left out: what is a real maker's or too near one (the colas, the car supplies, the
filled croissants, the tea bags, the till's screen in dollars)."""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SRC, OUT = Path(sys.argv[1]) / 'station', ROOT / 'pipeline/cache/mall/packs/art'
OUT.mkdir(parents=True, exist_ok=True)
Q = 966 / 2048                                           # places are read off a sheet of four pictures, 966 a picture
SUP = '/System/Library/Fonts/Supplemental/'
font = lambda name, s: ImageFont.truetype(f'{SUP}{name}.ttf', round(s))
BOLD, HAND = 'Arial Bold', 'Brush Script'
pics = {}


def sheet(name):
    if name not in pics:
        pics[name] = Image.open(SRC / f'{name}_base_color.png').convert('RGBA')
    return pics[name]


class Cut:
    """a piece of a sheet, painted on in the sheet's own places"""

    def __init__(self, name, x0, y0, x1, y1):
        s = sheet(name)
        self.o, self.k = (x0, y0), s.width / 966
        im = s.crop(tuple(round(v * self.k) for v in (x0, y0, x1, y1)))
        a = np.asarray(im).astype(float)
        on = a[..., 3] > 200
        # (what was cut away round it takes its edge's colour)
        fill = np.median(a[on][:, :3], axis=0)
        k = a[..., 3:] / 255
        self.im = Image.fromarray((a[..., :3] * k + fill * (1 - k)).astype(np.uint8))

    def at(self, *p):
        return [(v - self.o[i % 2]) * self.k for i, v in enumerate(p)]

    def near(self, x0, y0, x1, y1):
        """the colour round a place"""
        a, b, c, d = (int(v) for v in self.at(x0, y0, x1, y1))
        z = np.asarray(self.im).astype(float)
        h, w = z.shape[:2]
        m = np.zeros((h, w), bool)
        m[max(0, b - 5):d + 5, max(0, a - 5):c + 5] = True
        m[max(0, b):d, max(0, a):c] = False
        return tuple(int(v) for v in np.median(z[m], axis=0))

    def hide(self, x0, y0, x1, y1, colour=None, soft=2):
        """painted over: with what is round it, blended from its edges"""
        a, b, c, d = (int(round(v)) for v in self.at(x0, y0, x1, y1))
        z = np.asarray(self.im).astype(float).copy()
        H, W = z.shape[:2]
        a, b, c, d = max(a, 1), max(b, 1), min(c, W - 1), min(d, H - 1)
        if colour is None:
            u, v = np.linspace(0, 1, c - a)[None, :, None], np.linspace(0, 1, d - b)[:, None, None]
            blur = lambda e: np.stack([np.convolve(np.pad(e[:, k], 12, 'edge'), np.ones(25) / 25, 'valid') for k in range(3)], 1)
            L, R_, T, B_ = blur(z[b:d, a - 1]), blur(z[b:d, c]), blur(z[b - 1, a:c]), blur(z[d, a:c])
            wx, wy = 1 / (np.minimum(u, 1 - u) + .02), 1 / (np.minimum(v, 1 - v) + .02)
            z[b:d, a:c] = ((L[:, None] * (1 - u) + R_[:, None] * u) * wx + (T[None] * (1 - v) + B_[None] * v) * wy) / (wx + wy)
        else:
            z[b:d, a:c] = colour
        new = Image.fromarray(np.clip(z, 0, 255).astype(np.uint8))
        m = Image.new('L', new.size, 0)
        ImageDraw.Draw(m).rectangle([a, b, c - 1, d - 1], fill=255)
        self.im = Image.composite(new, self.im, m.filter(ImageFilter.GaussianBlur(soft)) if soft else m)
        return self

    def disc(self, x, y, rx, ry, colour):
        ImageDraw.Draw(self.im).ellipse(self.at(x - rx, y - ry, x + rx, y + ry), fill=colour)
        return self

    def text(self, x, y, s, size, colour, face=BOLD, turn=0, edge=None):
        f = font(face, size * self.k)
        w, h = (round(v) for v in (f.getlength(s) + 40, size * self.k * 2))
        t = Image.new('RGBA', (w, h), (*colour, 0))
        ImageDraw.Draw(t).text((w / 2, h / 2), s, font=f, fill=(*colour, 255), anchor='mm', stroke_width=round(size * self.k * .06) if edge else 0, stroke_fill=edge)
        t = t.rotate(turn, Image.BICUBIC, True)
        p = self.at(x, y)
        self.im.paste(t, (round(p[0] - t.width / 2), round(p[1] - t.height / 2)), t)
        return self

    def front(self, x):
        """round a can: the picture turned so that `x` is in the middle"""
        a = np.asarray(self.im)
        self.im = Image.fromarray(np.roll(a, round(a.shape[1] / 2 - self.at(x, 0)[0]), axis=1))
        return self


out = {}


def keep(id_, brand, what, size, kind, depts, c, px, rough=.33):
    """`px` pixels across its front"""
    im = c.im if isinstance(c, Cut) else c
    im = im.resize((px, round(px * im.height / im.width)), Image.LANCZOS)
    im.save(OUT / f'{id_}.png')
    out[id_] = dict(brand=brand, what=what, size=size, kind=kind, depts=depts, rough=rough)


# ---------------------------------------------------------------- cartons, their fronts
keep('carton-orange', 'Adomila', 'orange juice', (.074, .185, .074), 'BOX', 'chill drinks', Cut('cartons', 243, 99, 356, 371), 210, .4)
keep('carton-lowfat', 'Bremfa', 'low fat milk', (.074, .162, .074), 'BOX', 'chill breakfast', Cut('cartons', 612, 128, 725, 375), 210, .4)
keep('carton-milk', 'Kofima', 'milk', (.074, .175, .074), 'BOX', 'chill breakfast', Cut('cartons', 248, 601, 357, 862), 210, .4)
keep('carton-apple', 'Adomila', 'apple juice', (.078, .16, .078), 'BOX', 'chill drinks', Cut('cartons', 598, 600, 716, 841), 210, .4)
# ---------------------------------------------------------------- cans
D2 = 'drinks'
c = Cut(D2, 16, 95, 469, 390)
keep('can-lemon-green', 'Volora', 'lemonade', (.057, .125, .057), 'TIN', 'drinks chill', c.front(180), 420, .3)
keep('can-lemon-cream', 'Volora', 'lemonade', (.057, .125, .057), 'TIN', 'drinks chill', Cut(D2, 497, 86, 953, 398).front(648), 420, .3)
keep('can-orange', 'Volora', 'orange', (.057, .125, .057), 'TIN', 'drinks chill', Cut(D2, 12, 585, 473, 866).front(142), 420, .3)
c = Cut(D2, 498, 576, 951, 888)
c.hide(572, 612 - 32, 622, 624, c.near(572, 612 - 32, 622, 624)).text(596, 601, 'Zesty', 15, (250, 236, 220), HAND)
keep('can-lemon-red', 'Volora', 'lemonade', (.057, .125, .057), 'TIN', 'drinks chill', c.front(652), 420, .3)
for id_, what, x, y, ink, deep in (('zibbo-grape', 'grape', 0, 0, (255, 150, 60), (58, 22, 120)), ('zibbo-mint', 'mint and apple', 0, 486, (120, 255, 190), (10, 92, 104)), ('zibbo-melon', 'watermelon', 483, 486, (190, 255, 90), (128, 18, 92))):
    c = Cut('drinks_2', x + 12, y + 20, x + 470, y + 440)
    X, Y = x + 239, y + 205
    c.disc(X, Y, 78, 35, (236, 236, 246)).disc(X, Y, 76, 33, deep).text(X, Y, 'ZIBBO', 34, ink, BOLD)
    keep(id_, 'Zibbo', f'energy drink, {what}', (.066, .165, .066), 'TIN', 'drinks', c.front(X), 440, .3)
c = Cut('drinks_2', 494, 14, 954, 440)
c.text(724, 72, 'VOLORA', 20, (20, 62, 92))
keep('can-water', 'Volora', 'spring water', (.066, .165, .066), 'TIN', 'drinks chill', c.front(724), 440, .3)
# ---------------------------------------------------------------- bags
c = Cut('chips', 130, 46, 336, 414)
c.hide(284, 78, 314, 116)
keep('crisps-yellow', 'Tantriba', 'crisps', (.17, .3, .06), 'POUCH', 'snacks', c, 280)
keep('crisps-bbq', 'Tantriba', 'BBQ chips', (.17, .3, .06), 'POUCH', 'snacks', Cut('chips', 618, 46, 816, 394), 280)
c = Cut('chips', 40, 540, 440, 896)
c.hide(311, 566, 358, 608)
keep('crisps-blue', 'Tantriba', 'crisps, sharing', (.225, .2, .06), 'POUCH', 'snacks', c, 340)
keep('crisps-red', 'Tantriba', 'crisps, chilli', (.165, .3, .06), 'POUCH', 'snacks', Cut('chips', 638, 530, 814, 906), 280)
keep('popcorn-cheese', 'Nsroma', 'cheese popcorn', (.165, .295, .065), 'POUCH', 'snacks', Cut('popcorn', 138, 36, 344, 430), 280)
c = Cut('popcorn', 614, 68, 828, 434)
c.hide(690, 78, 754, 116)
c.text(722, 98, 'Nsroma', 21, (240, 240, 214), HAND)
keep('popcorn-green', 'Nsroma', 'popcorn', (.17, .29, .065), 'POUCH', 'snacks', c, 280)
keep('popcorn-caramel', 'Nsroma', 'caramel popcorn', (.18, .28, .065), 'POUCH', 'snacks', Cut('popcorn', 137, 548, 358, 890), 280)
C = 'candy'
keep('sweets-berry', 'Kaya', 'strawberry sweets', (.125, .215, .035), 'POUCH', 'snacks', Cut(C, 122, 16, 342, 460), 240)
keep('sweets-gummy', 'Kaya', 'gummy bears', (.16, .2, .04), 'POUCH', 'snacks', Cut(C, 562, 20, 886, 452), 260)
c = Cut(C, 108, 499, 370, 950)
c.hide(196, 653, 276, 669, c.near(196, 653, 276, 669), 0).text(240, 661, 'TANTRIBA', 13, (84, 62, 32), 'Times New Roman Bold')
keep('sweets-bites', 'Tantriba', 'fruit bites', (.13, .205, .04), 'POUCH', 'snacks', c, 260)
keep('choc-bag', 'Bremfa', 'chocolate', (.12, .178, .03), 'POUCH', 'snacks', Cut(C, 584, 512, 876, 950), 240)
c = Cut('popcorn', 626, 527, 844, 921)
a = np.asarray(c.im).astype(float) / 255                 # (its purple is somebody's: a deep green)
hue = (a[..., 2] - a[..., 1])
m = np.clip((hue - .10) / .16, 0, 1)[..., None] * np.clip((a[..., 2:] - a[..., :1]) / .08, 0, 1)
lum = a.mean(-1, keepdims=True)
c.im = Image.fromarray(np.clip((a * (1 - m) + lum * np.array([.18, 1.25, .92]) * 1.02 * m) * 255, 0, 255).astype(np.uint8))
keep('choc-box', 'Bremfa', 'dark chocolate', (.085, .155, .014), 'BOX', 'snacks', c, 220, .35)
# ---------------------------------------------------------------- crisps in a tube: the grasscutter on them is ours to name
# (its ribbon: middle, half its width and height, how far it leans; then what else goes)
for id_, what, box, rib, lean, over in (
        ('tube-cream', 'sour cream and onion', (4, 18, 476, 476), (181, 247, 82, 27), 8, [(384, 404, 456, 470)]),
        ('tube-salami', 'salami', (490, 20, 958, 476), (690, 274, 80, 28), 8, []),
        ('tube-cheese', 'cheese', (10, 494, 474, 962), (198, 715, 84, 28), 8, [(272, 504, 340, 562)]),
        ('tube-dill', 'dill', (494, 498, 954, 946), (780, 682, 72, 25), 10, [(836, 870, 902, 936)])):
    c = Cut('chips_can', *box)
    for b in over:
        c.hide(*b)
    x, y, w, h = rib
    f = c.k
    t = Image.new('RGBA', (round(2 * w * f), round(2 * h * f)))
    ImageDraw.Draw(t).rounded_rectangle([0, 0, t.width - 1, t.height - 1], h * f * .5, fill=(158, 22, 26, 255))
    t = t.filter(ImageFilter.GaussianBlur(3)).rotate(lean, Image.BICUBIC, True)
    p = c.at(x, y)
    c.im.paste(t, (round(p[0] - t.width / 2), round(p[1] - t.height / 2)), t)
    c.text(x, y, "Akrantie's", 44 if w > 75 else 38, (255, 250, 240), HAND, lean)
    keep(id_, "Akrantie's", f'crisps, {what}', (.076, .232, .076), 'TIN', 'snacks', c.front(x), 480, .3)
# ---------------------------------------------------------------- sandwiches, the window side
c = Cut('sandwich', 2, 138, 122, 484)
c.disc(59, 158, 46, 14, (252, 250, 244)).text(59, 158, 'BREMFA', 16, (196, 40, 30))
keep('sandwich-chicken', 'Bremfa', 'chicken sandwich', (.065, .185, .09), 'BOX', 'chill', c, 170, .4)
keep('sandwich-cheddar', 'Bremfa', 'cheddar sandwich', (.066, .185, .09), 'BOX', 'chill', Cut('sandwich', 497, 21, 630, 410), 170, .4)
keep('sandwich-egg', 'Bremfa', 'ham and egg sandwich', (.066, .185, .09), 'BOX', 'chill', Cut('sandwich', 6, 494, 140, 874), 170, .4)
keep('sandwich-ham', 'Bremfa', 'ham and cheese sandwich', (.066, .185, .09), 'BOX', 'chill', Cut('sandwich', 496, 494, 626, 860), 170, .4)
# ---------------------------------------------------------------- the adverts: lit screens in the food shops (`AD`: width, height in metres)
RED = (190, 14, 32)
c = Cut('screens', 1, 1, 582, 306)
c.disc(121, 126, 66, 44, (184, 10, 30)).text(121, 126, '₵65', 62, (255, 255, 255))
keep('ad-burger', '', '', (1.5, .79), 'AD', '', c, 640)
c = Cut('screens', 1, 311, 582, 617)
b = c.near(82, 410, 196, 505)
c.hide(82, 410, 196, 505, b, 4).text(138, 456, '₵38', 62, (255, 255, 255), turn=8)
keep('ad-dog', '', '', (1.5, .79), 'AD', '', c, 640)
c = Cut('screens', 588, 534, 965, 964)
b = c.near(730, 860, 928, 944)
c.hide(730, 860, 928, 944, b, 4).text(826, 901, '₵38', 66, (255, 255, 255))
keep('ad-dog-tall', '', '', (.9, 1.02), 'AD', '', c, 460)
P = 'posters'
keep('ad-coffees', '', '', (1.5, 1.04), 'AD', '', Cut(P, 263, 2, 964, 485), 760)
keep('ad-taste', '', '', (.62, 1.24), 'AD', '', Cut(P, 3, 490, 238, 964), 330)
c = Cut(P, 241, 490, 473, 964)
paper, blue = (246, 236, 200), (44, 98, 214)
c.hide(250, 617, 342, 643, paper, 1).text(296, 630, 'HOT COFFEE', 15, blue)
HOT = [22, 28, 38, 42, 43, 29, 43, 46]
for j, v in enumerate(HOT):
    y = 661.5 + j * 13.75
    c.hide(317, y - 6, 343.5, y + 6, paper, 1).text(330, y, f'₵{v}', 11, blue)
for j, v in enumerate([32, 44, 49, 49, 42, 47]):
    y = 819 + j * 16.6
    c.hide(442, y - 7, 468.5, y + 7, paper, 1).text(455.5, y, f'₵{v}', 12, blue)
keep('ad-prices', '', '', (.62, 1.24), 'AD', '', c, 420)
keep('ad-latte', '', '', (.62, 1.24), 'AD', '', Cut(P, 476, 490, 708, 964), 330)
c = Cut(P, 712, 490, 962, 964)
c.disc(777, 864, 31, 32, (255, 255, 255)).text(777, 868, '₵45', 28, (16, 16, 16), turn=6)
keep('ad-ultimate', '', '', (.65, 1.24), 'AD', '', c, 340)
# the coffee machine's own screen, on the picture packs.py laid it on (its uvs are that picture's): the maker's language and date off it
c = Cut('screens', 0, 0, 966, 966)
c.hide(930, 14, 966, 80).text(949, 44, '₵ ready', 12, (230, 226, 220), turn=-90)
c.im.save(OUT / 'screens.png')
(OUT / 'art.json').write_text(json.dumps(out, indent=1, ensure_ascii=False))
print(len(out), 'pictures', sum(v['kind'] != 'AD' for v in out.values()), 'products')
if '--sheet' in sys.argv:
    names, w, h = list(out), 200, 330
    im = Image.new('RGB', (w * 10, h * math.ceil(len(names) / 10)), (60, 60, 66))
    for k, n in enumerate(names):
        q = Image.open(OUT / f'{n}.png')
        q.thumbnail((w - 8, h - 22))
        im.paste(q, (k % 10 * w + 4, k // 10 * h + 18))
        ImageDraw.Draw(im).text((k % 10 * w + 4, k // 10 * h + 3), n, fill=(255, 255, 0), font=font('Arial', 12))
    im.save(sys.argv[sys.argv.index('--sheet') + 1], quality=92)
