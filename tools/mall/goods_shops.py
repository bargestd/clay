"""What the mall's own shops sell that the city's stalls do not (28 Dec 2026): toys, make-up, scent, medicine, hair, books and shoe boxes, their labels drawn
here, and the wax prints of tools/trade/shops/wax.py by the fold, the hang and the roll. Run by goods.py, which gives it its own `item`, `cell`, `add` and `M`."""
import math
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFont

F = '/System/Library/Fonts/Supplemental/'
FACE = {k: F + v for k, v in dict(heavy='Arial Black.ttf', round='Arial Rounded Bold.ttf', slab='Rockwell.ttc', fine='Didot.ttc', geo='Futura.ttc', hand='Brush Script.ttf', tall='DIN Condensed Bold.ttf', bold='Arial Bold.ttf', serif='Georgia Bold.ttf').items()}


class Art:
    """a picture `w` by `h` metres at `k` pixels a metre, drawn twice as large"""
    def __init__(self, w, h, k, ground):
        self.w, self.h = round(w * k * 2), round(h * k * 2)
        self.im = Image.new('RGB', (self.w, self.h), ground)
        self.d = ImageDraw.Draw(self.im)

    def x(self, *v): return [q * (self.w if i % 2 == 0 else self.h) for i, q in enumerate(v)]
    def rect(self, a, b, c, d, col, r=0): self.d.rounded_rectangle(self.x(a, b, c, d), r * self.w, fill=col)
    def ell(self, cx, cy, r, col, sq=1.0): self.d.ellipse([cx * self.w - r * self.w, cy * self.h - r * self.w * sq, cx * self.w + r * self.w, cy * self.h + r * self.w * sq], fill=col)
    def poly(self, pts, col): self.d.polygon([(a * self.w, b * self.h) for a, b in pts], fill=col)
    def line(self, pts, col, t): self.d.line([(a * self.w, b * self.h) for a, b in pts], fill=col, width=max(1, round(t * self.w)), joint='curve')
    def grad(self, a, b):
        t = np.linspace(0, 1, self.h)[:, None, None]
        self.im.paste(Image.fromarray(np.broadcast_to(np.array(rgb(a)) * (1 - t) + np.array(rgb(b)) * t, (self.h, self.w, 3)).astype(np.uint8)))
    def text(self, s, cx, cy, wide, high, col, face='bold', edge=None):
        size = round(high * self.h)
        while size > 6:
            f = ImageFont.truetype(FACE[face], size)
            if self.d.textlength(s, font=f) <= wide * self.w: break
            size = round(size * .94)
        self.d.text((cx * self.w, cy * self.h), s, font=f, fill=col, anchor='mm', stroke_width=round(size * .07) if edge else 0, stroke_fill=edge)
    def done(self, scale=1 / 1.2):
        # (item() takes six tenths: what is handed over is that much larger)
        return self.im.resize((max(8, round(self.w * scale)), max(8, round(self.h * scale))), Image.LANCZOS)


def rgb(c): return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def scene(p, what, r):
    """what is in a toy's box, large on its front"""
    a, c = p, (.5, .6)
    if what == 'car':
        a.rect(.12, .56, .88, .74, '#e02f2f', .04); a.poly([(.26, .57), (.36, .42), (.66, .42), (.78, .57)], '#e02f2f'); a.poly([(.32, .56), (.39, .455), (.5, .455), (.5, .56)], '#bfe6ff'); a.poly([(.53, .56), (.53, .455), (.64, .455), (.71, .56)], '#bfe6ff')
        for q in (.28, .72): a.ell(q, .75, .085, '#1b1b20'); a.ell(q, .75, .04, '#d8dbe0')
        for k in range(4): a.line([(.0, .5 + k * .07), (.09, .5 + k * .07)], '#ffffff', .012)
    elif what == 'blocks':
        for i, (x, y, col) in enumerate([(.2, .62, '#e4322b'), (.42, .62, '#2f6fe0'), (.64, .62, '#f5c21f'), (.31, .5, '#2fae5a'), (.53, .5, '#f07a24'), (.42, .38, '#8a45c8')]):
            a.rect(x, y, x + .2, y + .11, col, .01)
            for k in (.05, .15): a.rect(x + k - .03, y - .022, x + k + .03, y + .004, col)
            a.rect(x, y + .085, x + .2, y + .11, tuple(int(v * .75) for v in rgb(col)))
    elif what == 'robot':
        a.rect(.33, .5, .67, .78, '#9fb0c2', .03); a.rect(.37, .32, .63, .48, '#c9d5e0', .04)
        for q in (.44, .56): a.ell(q, .4, .035, '#ff4b3a'); a.ell(q, .4, .015, '#ffffff')
        a.line([(.5, .32), (.5, .26)], '#5a6673', .012); a.ell(.5, .25, .022, '#ffd23a'); a.rect(.42, .56, .58, .66, '#233244', .01)
        for s in (-1, 1): a.line([(.5 + s * .17, .54), (.5 + s * .27, .62), (.5 + s * .24, .72)], '#7d8d9e', .045)
    elif what == 'doll':
        a.ell(.5, .43, .19, '#1c1210'); a.ell(.5, .46, .14, '#8a5230')
        for q in (.45, .55): a.ell(q, .455, .018, '#140d0b')
        a.line([(.45, .52), (.5, .535), (.55, .52)], '#d0404e', .014); a.poly([(.4, .58), (.6, .58), (.74, .84), (.26, .84)], '#f2539b')
        for q in (.36, .5, .64): a.ell(q, .79, .02, '#ffe27a')
        for s in (-1, 1): a.ell(.5 + s * .15, .33, .06, '#1c1210'); a.ell(.5 + s * .1, .36, .03, '#ffd23a')
    elif what == 'rocket':
        for i in range(24): a.ell(r.random(), .2 + r.random() * .65, .004 + r.random() * .006, '#ffffff')
        a.poly([(.5, .26), (.6, .42), (.6, .7), (.4, .7), (.4, .42)], '#f3f5f7'); a.poly([(.5, .26), (.57, .37), (.43, .37)], '#e4322b'); a.ell(.5, .49, .045, '#2f6fe0'); a.ell(.5, .49, .028, '#bfe6ff')
        for s in (-1, 1): a.poly([(.5 + s * .1, .58), (.5 + s * .2, .74), (.5 + s * .1, .7)], '#e4322b')
        a.poly([(.43, .7), (.57, .7), (.5, .87)], '#ffb21f')
    elif what == 'board':
        a.rect(.2, .36, .8, .8, '#fff6e0', .01)
        for x, y, col in ((.2, .36, '#e4322b'), (.56, .36, '#2fae5a'), (.2, .62, '#2f6fe0'), (.56, .62, '#f5c21f')): a.rect(x, y, x + .24, y + .18, col); a.ell(x + .12, y + .09, .07, '#ffffff'); a.ell(x + .12, y + .09, .03, col)
        a.rect(.72, .68, .9, .84, '#ffffff', .03)
        for x, y in ((.77, .72), (.85, .72), (.81, .76), (.77, .8), (.85, .8)): a.ell(x, y, .012, '#16181c')
    elif what == 'oware':
        a.rect(.08, .5, .92, .74, '#8a5430', .06)
        for i in range(6):
            for y in (.57, .67):
                a.ell(.18 + i * .128, y, .048, '#5b3218')
                for k in range(3): a.ell(.17 + i * .128 + r.random() * .03, y - .012 + r.random() * .025, .011, '#d8d2c0')
    elif what == 'goat':
        a.ell(.5, .62, .2, '#f5f2ea', .75); a.ell(.72, .46, .1, '#f5f2ea'); a.rect(.34, .68, .39, .84, '#e6e0d2'); a.rect(.6, .68, .65, .84, '#e6e0d2')
        for s in (0, .05): a.line([(.7 + s, .39), (.66 + s, .3), (.6 + s, .28)], '#7a6a52', .022)
        a.ell(.76, .45, .014, '#16181c'); a.rect(.42, .5, .56, .57, '#2f6fe0'); a.line([(.49, .5), (.49, .4)], '#5a6673', .01); a.ell(.49, .39, .018, '#ff4b3a')
    elif what == 'jigsaw':
        a.grad('#ff8a3c', '#5b2a86'); a.ell(.5, .55, .14, '#ffe27a')
        a.poly([(0, .66), (.3, .56), (.6, .68), (1, .58), (1, 1), (0, 1)], '#1c2b4a')
        for i in range(1, 6): a.line([(i / 6, 0), (i / 6, 1)], '#00000040'[:7], .003)
        for i in range(1, 8): a.line([(0, i / 8), (1, i / 8)], '#2a2036', .003)
    else:
        a.ell(.5, .6, .24, '#7ad83a'); a.ell(.42, .55, .06, '#c6f59a'); a.poly([(.3, .7), (.36, .9), (.42, .74), (.5, .93), (.56, .74), (.66, .88), (.7, .7)], '#7ad83a')


TOYS = [('blokit', 'BLOK-IT', '500 pieces, 498 under the sofa', 'blocks', '#ffd21f', '#d9251c', (.36, .27, .07)), ('racer', 'TROTRO RACER', 'stops everywhere', 'car', '#1f8fe0', '#ffffff', (.32, .22, .12)),
        ('robo', 'ROBO GOAT', 'chews real homework', 'goat', '#20b7a5', '#fff27a', (.26, .3, .14)), ('robot', 'MR. BOLT', 'obeys nobody', 'robot', '#3b2a78', '#ffd23a', (.22, .32, .13)), ('doll', 'AMA FASHION', 'more shoes than you', 'doll', '#ffc3dc', '#d3186f', (.2, .34, .08)),
        ('rocket', 'SPACE KENKEY', 'mission to Mars via Tema', 'rocket', '#101a44', '#ffd23a', (.24, .34, .1)), ('ludo', 'LUDO ROYALE', 'ends friendships', 'board', '#c51f2b', '#ffe27a', (.3, .3, .05)), ('oware', 'OWARE DELUXE', '48 seeds, no excuses', 'oware', '#f2e2c0', '#6a3514', (.4, .2, .07)),
        ('jigsaw', 'THE SUNSET', '1,000 pieces (999)', 'jigsaw', '#ff8a3c', '#ffffff', (.34, .25, .05)), ('slime', 'SLIME. WHY?', 'the carpet says hello', 'slime', '#7b2fd0', '#d8ff5a', (.17, .2, .09))]
BOOKS = [('trotro', 'The Last Trotro', 'Kojo Notreal', '#e2572b', '#fff4dc', 0), ('susu', 'Rich by Friday', 'Dr. Susu', '#0c6b43', '#ffd23a', 1), ('ghost', 'Ghost of Ridge', 'E. Boo', '#1c1f33', '#c9d6ff', 2), ('cook', 'Jollof: The Truth', 'Auntie Correct', '#f3b61f', '#7a1410', 3),
         ('love', 'Love in Traffic', 'Abena Honk', '#e88aa8', '#ffffff', 4), ('history', 'Chale: A History', 'Prof. Paa Dates', '#efe4cb', '#7a2a1a', 5), ('poem', 'Harmattan Poems', 'Dusty Mensah', '#d9a45c', '#2b1a10', 1), ('self', 'Stop Reading This', 'Yaw Wisdom', '#f5f5f2', '#d11f2b', 3)]
SCENTS = [('nuit', 'Nuit de Tema', '#14121c', '#d9b36a'), ('oud', 'Oud Enough', '#5a1a24', '#e8c98a'), ('citron', 'Citron Pressé', '#f3e27a', '#2b4a1c'), ('rose', 'Rose Alleged', '#f2c7cf', '#7a2438'), ('mer', 'La Mer Rouge-ish', '#bfe0e8', '#123a5a'), ('homme', 'Pour l\'Homme Maybe', '#20303c', '#e6edf0'), ('vanille', 'Vanille Fraud', '#f0e2c4', '#7a5a2c'), ('noir', 'Noir, Very', '#0a0a0a', '#f4f4f4')]
MAKEUP = [('lip', 'Smudge', 'lipstick', '#1a1014', '#ff4d7a', (.032, .085, .032)), ('found', 'Smudge', 'foundation', '#e8c9a8', '#3a241a', (.045, .12, .035)), ('palette', 'Smudge', 'eye palette', '#3a1430', '#ffd6e6', (.13, .09, .016)), ('mascara', 'Bat', 'mascara', '#111111', '#e8d15a', (.03, .14, .028)),
          ('lashes', 'Bat', 'lashes no. 9', '#f7dfe8', '#2b061e', (.11, .06, .018)), ('serum', 'Leaf & Nothing', 'serum of leaf', '#e9f1df', '#3a5a2a', (.045, .115, .045)), ('cream', 'Leaf & Nothing', 'day cream', '#f6f3ea', '#6a994e', (.075, .065, .075)), ('mask', 'Leaf & Nothing', 'clay mask', '#cfd9bf', '#33491f', (.1, .15, .012)), ('nail', 'Smudge', 'nail lacquer', '#d3186f', '#ffffff', (.03, .075, .03))]
MEDS = [('headgone', 'Headgone', '500 mg', '#ffffff', '#d11f2b'), ('coughnot', 'Coughnot', 'syrup 100 ml', '#ffffff', '#0a7d4f'), ('snorel', 'Snorel', 'night tablets', '#1f2f6b', '#ffffff'), ('tummy', 'Tummease', 'after waakye', '#ff8fb1', '#7a1040'), ('vitam', 'Vita-Maybe', 'C + hope', '#ff9a1f', '#ffffff'), ('plaster', 'Ouchies', '40 plasters', '#f3d3ae', '#7a3a14'),
        ('malaz', 'Mozzigon', 'repellent', '#0f7a6a', '#fff27a'), ('eye', 'Blinkwell', 'eye drops', '#dff1fb', '#0b4f8a'), ('balm', 'Robbo', 'balm, very hot', '#0f5a34', '#ffd23a'), ('test', 'Am I?', 'home test', '#e9e2f7', '#6b3fb0')]
SHOEBOX = [('sb-orange', 'TWO LEFT', '#e8662a', '#ffffff'), ('sb-navy', 'HEADMASTER', '#1c2b4a', '#e8d9b0'), ('sb-white', 'SOFTIES', '#f2f3f4', '#0b6fae'), ('sb-green', 'RUN CHALE', '#0e6b4a', '#d8ff5a')]


def make(item, cell, add, M, wax, KIND):
    BOX, POUCH, LYING, BOTTLE = KIND
    r = random.Random(28)
    for id_, name, line, what, ground, ink, size in TOYS:
        p = Art(size[0], size[1], 700, ground)
        for k in range(18): p.poly([(.5, .58), (.5 + 1.4 * math.cos(k * .349), .58 + 1.4 * math.sin(k * .349)), (.5 + 1.4 * math.cos(k * .349 + .17), .58 + 1.4 * math.sin(k * .349 + .17))], tuple(min(255, int(v * .9 + 25)) for v in rgb(ground)))
        scene(p, what, r)
        p.text(name, .5, .13, .9, .2, ink, 'round', '#ffffff' if sum(rgb(ink)) < 380 else '#1a1430'); p.rect(0, .9, 1, 1, '#1a1430'); p.text(line, .5, .95, .92, .06, '#ffffff', 'bold'); p.ell(.88, .82, .07, '#ffffff'); p.text('3+', .88, .82, .1, .06, '#d11f2b', 'heavy')
        item(id_, name.title(), line, size, BOX, p.done(), .32, 0, [14])
    for id_, name, who, ground, ink, lay in BOOKS:
        p = Art(.14, .21, 1500, ground); words = name.split(' ')
        if lay == 0: p.poly([(0, .55), (1, .4), (1, 1), (0, 1)], '#2a1a12'); p.rect(.18, .5, .82, .68, '#f5c21f', .03); [p.ell(q, .69, .06, '#111111') for q in (.32, .68)]; [p.rect(q, .53, q + .13, .59, '#bfe6ff') for q in (.24, .43, .62)]
        elif lay == 1: [p.ell(.5, .68, .34 - k * .055, ink if k % 2 == 0 else ground) for k in range(6)]
        elif lay == 2: p.ell(.62, .5, .2, '#e8ecff'); p.poly([(0, .8), (.25, .62), (.25, .8), (.4, .58), (.55, .8), (.7, .7), (1, .86), (1, 1), (0, 1)], '#0c0e1c')
        elif lay == 3: p.rect(0, .6, 1, .92, ink); p.ell(.5, .76, .2, ground); p.ell(.5, .76, .12, ink)
        elif lay == 4: p.ell(.38, .62, .17, ink); p.ell(.62, .62, .17, ink); p.poly([(.23, .66), (.77, .66), (.5, .86)], ink)
        else: [p.line([(.12, .55 + k * .05), (.88, .55 + k * .05 + .02 * math.sin(k))], ink, .012) for k in range(7)]
        for k, w in enumerate(words): p.text(w, .5, .1 + k * .105, .86, .1, ink, 'serif' if lay in (2, 5) else 'geo' if lay == 1 else 'heavy')
        p.text(who, .5, .95, .8, .045, ink if lay not in (0, 2) else '#fff4dc', 'bold')
        item(f'book-{id_}', name, who, (.14, .21, .024), BOX, p.done(), .4, 0, [18])
    # (a run of spines, as they stand on a shelf)
    for k in range(4):
        p = Art(.24, .23, 1300, '#17120f'); x = 0.0
        while x < 1:
            w, top, (_, name, _, g, ink, _) = .06 + r.random() * .07, r.random() * .14, r.choice(BOOKS); g = r.choice([g, g, '#2f4858', '#8a1c1c', '#d8cfbf', '#33658a', '#4a5d23'])
            p.rect(x, top, min(1, x + w - .004), 1, g); p.rect(x, top + .05, x + w - .004, top + .065, ink); p.rect(x, .9, x + w - .004, .915, ink)
            t = Image.new('L', (round(.62 * p.h), round(w * p.w))); ImageDraw.Draw(t).text((t.width / 2, t.height / 2), name.upper(), font=ImageFont.truetype(FACE['tall'], round(w * p.w * .62)), fill=255, anchor='mm'); t = t.rotate(-90, expand=True)
            p.im.paste(Image.new('RGB', t.size, ink if sum(abs(a - b) for a, b in zip(rgb(ink), rgb(g))) > 160 else ('#ffffff' if sum(rgb(g)) < 380 else '#111111')), (round(x * p.w), round((top + .1) * p.h)), t)
            x += w
        item(f'spines-{k}', '', 'books', (.24, .23, .15), BOX, p.done(), .5, 0, [18, 21])
    for id_, name, ground, ink in SCENTS:
        p = Art(.075, .115, 2600, ground); p.d.rectangle(p.x(.06, .04, .94, .96), outline=ink, width=3); a, _, b = name.rpartition(' ')
        p.text(a or name, .5, .4, .74, .12, ink, 'fine'); p.text(b if a else '', .5, .52, .74, .12, ink, 'fine'); p.line([(.35, .64), (.65, .64)], ink, .008); p.text('EAU DE PARDON', .5, .74, .6, .045, ink, 'geo'); p.text('100 ml', .5, .86, .4, .04, ink, 'geo')
        item(f'scent-{id_}', name, 'eau de pardon 100 ml', (.075, .115, .045), BOX, p.done(), .25, 0, [19])
    for id_, brand, what, ground, ink, size in MAKEUP:
        p = Art(size[0], size[1], 2600, ground)
        if size[0] > size[1]:
            p.text(brand, .5, .28, .8, .3, ink, 'geo'); p.text(what, .5, .86, .8, .14, ink, 'bold')
            if id_ == 'palette': [p.ell(.14 + k * .145, .6, .055, c) for k, c in enumerate(('#f2c6a0', '#d98a6a', '#a8442f', '#6a2a3a', '#c9a23a', '#3a2a5a'))]
            if id_ == 'lashes': [p.line([(q + k * .035, .62), (q + k * .042 - .02, .5 - .06 * math.sin(k * .5))], '#111111', .008) for q in (.16, .56) for k in range(8)]
        else:
            p.rect(0, 0, 1, .16, ink); p.text(brand, .5, .34, .84, .11, ink, 'geo'); p.text(what, .5, .74, .84, .07, ink, 'bold'); p.ell(.5, .55, .16, ink); p.ell(.5, .55, .11, ground)
        item(f'mk-{id_}', brand, what, size, BOX, p.done(), .25, 0, [15] + ([22] if brand[0] == 'L' else [23] if brand == 'Bat' else []))
    for id_, name, what, ground, ink in MEDS:
        w, h = (.12, .07) if id_ not in ('coughnot', 'malaz', 'eye') else (.055, .13); p = Art(w, h, 2200, ground)
        p.poly([(0, .72), (1, .55), (1, 1), (0, 1)], ink); p.text(name, .5, .3, .86, .28 if w > h else .13, ink, 'round'); p.text(what, .5, .87, .86, .13 if w > h else .06, ground, 'bold'); p.rect(.06, .5, .13, .62, '#d11f2b')
        item(f'med-{id_}', name, what, (w, h, .035 if w > h else .05), BOX, p.done(), .4, 0, [16])
    for k, (tone, name) in enumerate([('#17110f', 'no. 1'), ('#3a2016', 'no. 4'), ('#7a3a1a', 'no. 30'), ('#8a1a2a', 'bug'), ('#c9a05a', 'no. 27')]):
        p = Art(.13, .42, 1100, '#e8e3ec'); p.rect(0, 0, 1, .16, ('#5f0f40', '#0b6fae', '#d3186f', '#0e6b4a', '#1a1430')[k]); p.text('WIG REPUBLIC', .5, .06, .88, .045, '#ffffff', 'heavy'); p.text(f'braid, {name}', .5, .12, .8, .028, '#ffffff')
        for q in range(46): x = .12 + q * .0165; s = r.random() * 6; p.line([(x + .02 * math.sin(s + t * 2.2), .18 + t * .078) for t in range(11)], tuple(int(min(255, v * (.7 + .8 * r.random()) + 8)) for v in rgb(tone)), .012)
        item(f'braid-{k}', 'Wig Republic', f'braid {name}', (.13, .42, .03), POUCH, p.done(), .3, 0, [17])
    for id_, name, ground, ink in SHOEBOX:
        p = Art(.33, .13, 700, ground); p.rect(0, 0, 1, .28, tuple(int(v * .86) for v in rgb(ground))); p.text(name, .4, .62, .6, .34, ink, 'heavy'); p.rect(.76, .4, .95, .88, '#ffffff'); p.text(str(r.randint(38, 45)), .855, .56, .16, .28, '#111111', 'heavy'); [p.rect(.78 + q * .02, .72, .79 + q * .02, .84, '#111111') for q in range(8)]
        item(id_, name.title(), 'shoes', (.33, .13, .2), BOX, p.done(), .6, 0, [20])
    # the wax prints: eight side by side, a copy's colour says which (goods.ts finish 5)
    strip = Image.new('RGB', (8 * 256, 256))
    for k, n in enumerate((0, 1, 2, 3, 4, 5, 7, 9)): strip.paste(Image.open(wax / f'wax{n}.png').convert('RGB').resize((256, 256), Image.LANCZOS), (k * 256, 0))
    cell('wax', strip)
    WHITE, PRINT = (255, 255, 255, 0), 5
    def sheet(at, nu, nv, u, v, back=False):
        """a surface by its place at (0..1, 0..1), `u` by `v` of one print over it"""
        P = np.array([at(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)], float); T = np.array([[(.004 + .992 * u * i / nu) / 8, .004 + .992 * v * j / nv] for j in range(nv + 1) for i in range(nu + 1)])
        I = [q for j in range(nv) for i in range(nu) for a in [j * (nu + 1) + i] for q in (a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1)]
        return P, T, np.array(I if not back else I[::-1])
    def fold(n):
        # (cloth folded over and over: its front a soft edge, the layers showing down its sides)
        w, d, h = .29, .24, .048; line = [(d / 2, 0.0)] + [(-d / 2 + h * .5 - h * .5 * math.cos(q), h * .5 + h * .5 * math.sin(q)) for q in np.linspace(-math.pi / 2, math.pi / 2, n)] + [(d / 2, h)]
        s = np.concatenate([[0], np.cumsum([math.dist(a, b) for a, b in zip(line, line[1:])])]); s /= s[-1]; m = M()
        P, T, I = sheet(lambda a, b: (w * (a - .5), line[round(b * (len(line) - 1))][1], line[round(b * (len(line) - 1))][0]), 1, len(line) - 1, .8, 1); T[:, 1] = np.repeat(.004 + .992 * s, 2)
        m.tris(P, T, I[::-1], 'wax', WHITE, PRINT)
        for q in (-1, 1): m.box(q * (w / 2 - .003), .004, .004, .004, h - .008, d - .02, (225, 215, 200), 0)
        return m
    add('wax-fold', fold(6), fold(3))
    def hung(nu, nv):
        m = M(); at = lambda a, b: (.42 * (a - .5) * (1 - .12 * b), -1.05 * b, .012 + .022 * math.sin(a * 20.4 + b * 1.1) * (.35 + .65 * b))
        P, T, I = sheet(at, nu, nv, 1, 1); m.tris(P, T, I[::-1], 'wax', WHITE, PRINT); m.tris(P - [0, 0, .004], T, I, 'wax', WHITE, PRINT); return m
    add('wax-hung', hung(20, 5), hung(5, 1))
    def roll(n):
        m = M(); R = .055; at = lambda a, b: (R * math.cos(a * math.tau), .9 * b, R * math.sin(a * math.tau)); P, T, I = sheet(at, n, 1, .95, 1); T[:, 1] = T[:, 1]; m.tris(P, T, I[::-1], 'wax', WHITE, PRINT)
        ring = [(R * math.cos(k * math.tau / n), .9, R * math.sin(k * math.tau / n)) for k in range(n)]; m.tris(np.array(ring), None, np.array([q for k in range(1, n - 1) for q in (0, k + 1, k)]), 'white', (214, 196, 168, 0), 0); return m
    add('wax-roll', roll(12), roll(6))
