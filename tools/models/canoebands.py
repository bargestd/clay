"""The fishing canoes' painted sides, for the craft's pictures (tools/models/craftpack.mjs runs this and packs them): the props kit's
bands (pipeline/accra_pipeline/props_textures.py canoe_band: the same colours, stripes, teeth and mottoes) drawn again at twice the
size and in the hull's own proportions. A side of the kit's was 512 x 256 over 5.6 m by 1.08 m of hull, so its letters stood
nearly three times as wide as they were drawn and its stars were squashed pentagons; here everything is laid out in metres.

  uv run --no-project --with numpy --with pillow python tools/models/canoebands.py <out dir>

Out: bands0.rgb and bands1.rgb, 1024 x 1024 x 3: two sides of 1024 x 512 each, 5.6 m along and 1.08 m from the gunwale down, for the
14 m canoe; bands2 the large canoes' two (6.8 by 1.33 m), bands3 the purse-seiners' (8.4 by 1.68 m), bands4 the dugouts' four (5 by 0.5 m). The
wear here is the paint's own (faded, streaked by rain, grimy at the bottom); what the planks do to it, their relief, lines and
chips, comes from the kit's scan of painted wood in the shader (src/render/kit/material.ts), so it is one with the rest of the
hull. A side's two ends meet without a step: a hull has it twice, end to end."""
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT = Path(sys.argv[1])
FONT = Path(__file__).resolve().parents[2] / 'pipeline/cache/fonts/Bangers-Regular.ttf'
# (each with a sign of its own on either side of it)
SIDES = [("GOD'S TIME IS THE BEST", 19, 'star'), ('SEA NEVER DRY', 20, 'fish'), ('NO KING AS GOD', 21, 'crown'), ('ONYAME NHYIRA', 22, 'heart')]
W, H = 1024, 512
LONG, DEEP = 5.6, 1.08          # what a side covers (m)
P = 1024                        # pixels a metre, as drawn


def sign(d, kind, x, y, r, out, c, line):
    """a sign painted by hand, its middle at (x, y), `r` half its height (m), `out` -1 or 1: the way it faces"""
    q = lambda pts: [((x + out * a * r) * P, (y + b * r) * P) for a, b in pts]

    def ink(pts, w):
        # (its outline: the same shape, its edge drawn wide)
        d.polygon(q(pts), fill=line)
        d.line(q(pts) + q(pts[:2]), fill=line, width=int(2 * w * P), joint='curve')
        d.polygon(q(pts), fill=c)
    if kind == 'star':
        d.ellipse([(x - r) * P, (y - r) * P, (x + r) * P, (y + r) * P], fill=line)
        d.ellipse([(x - 0.9 * r) * P, (y - 0.9 * r) * P, (x + 0.9 * r) * P, (y + 0.9 * r) * P], fill=c)
        d.polygon([((x + (0.84 if k % 2 == 0 else 0.33) * r * math.sin(math.pi * k / 5)) * P, (y - (0.84 if k % 2 == 0 else 0.33) * r * math.cos(math.pi * k / 5)) * P) for k in range(10)], fill=line)
    elif kind == 'fish':
        body = [(1.35 * math.cos(t), 0.62 * math.sin(t) * (1 - 0.25 * math.cos(t))) for t in np.linspace(0.42, 2 * math.pi - 0.42, 40)]
        # (its nose is the way it goes; the body's gap at the tail)
        body = [(-a, b) for a, b in body]
        ink([(-1.2, 0.18), (-1.95, 0.72), (-1.78, 0), (-1.95, -0.72), (-1.2, -0.18)] + body[::-1], 0.02)
        d.line([((x + out * 0.72 * r) * P, (y - 0.42 * r) * P), ((x + out * 0.56 * r) * P, y * P), ((x + out * 0.72 * r) * P, (y + 0.42 * r) * P)], fill=line, width=int(0.022 * P), joint='curve')
        e = (x + out * 0.98 * r, y - 0.14 * r)
        d.ellipse([(e[0] - 0.09 * r) * P, (e[1] - 0.09 * r) * P, (e[0] + 0.09 * r) * P, (e[1] + 0.09 * r) * P], fill=line)
        for k in range(3):
            d.arc([(x + out * (0.1 - 0.42 * k) * r - 0.3 * r) * P, (y - 0.3 * r) * P, (x + out * (0.1 - 0.42 * k) * r + 0.3 * r) * P, (y + 0.3 * r) * P], -60 if out > 0 else 120, 60 if out > 0 else 240, fill=line, width=int(0.018 * P))
    elif kind == 'crown':
        ink([(-0.95, 0.75), (-1.15, -0.55), (-0.5, 0.08), (0, -0.95), (0.5, 0.08), (1.15, -0.55), (0.95, 0.75)], 0.02)
        for a, b in [(-1.15, -0.62), (0, -1.0), (1.15, -0.62)]:
            d.ellipse([(x + (a - 0.15) * r) * P, (y + (b - 0.15) * r) * P, (x + (a + 0.15) * r) * P, (y + (b + 0.15) * r) * P], fill=line)
        d.rectangle([(x - 0.9 * r) * P, (y + 0.42 * r) * P, (x + 0.9 * r) * P, (y + 0.52 * r) * P], fill=line)
    else:
        heart = [(16 * math.sin(t) ** 3 / 15.5, -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 15.5) for t in np.linspace(0, 2 * math.pi, 60)[:-1]]
        ink(heart, 0.02)


def band(text, seed, kind):
    rnd = random.Random(seed)
    pal = [(214, 36, 36), (248, 200, 32), (24, 120, 60), (20, 80, 170), (245, 245, 235), (20, 20, 22)]
    rnd.shuffle(pal)
    w, h = int(LONG * P), int(DEEP * P)
    im = Image.new('RGB', (w, h), pal[0])
    d = ImageDraw.Draw(im)
    at = lambda k: k / 256 * DEEP                       # (the kit's rows)
    box = lambda y0, y1, c: d.rectangle([0, int(y0 * P), w, int(y1 * P)], fill=c)
    box(0, at(40), pal[1])
    box(at(40), at(52), pal[5])
    n = 24
    for k in range(n):
        d.polygon([(k / n * w, at(52) * P), ((k + 0.5) / n * w, at(84) * P), ((k + 1) / n * w, at(52) * P)], fill=pal[2])
    box(at(200), at(214), pal[5])
    box(at(214), DEEP, pal[3])
    # stars and dots along the bottom stripe, evenly, so the two ends meet
    n, y = 18, at(235)
    for k in range(n):
        x, r = (k + 0.5) / n * LONG, 0.052
        if k % 2:
            d.polygon([((x + (r if e % 2 == 0 else 0.42 * r) * math.sin(math.pi * e / 5)) * P, (y - (r if e % 2 == 0 else 0.42 * r) * math.cos(math.pi * e / 5)) * P) for e in range(10)], fill=pal[4])
        else:
            d.ellipse([(x - 0.036) * P, (y - 0.036) * P, (x + 0.036) * P, (y + 0.036) * P], fill=pal[1])
    # the motto, 0.4 m high or as wide as leaves room for its signs, its middle half way between the stripes
    s, y = 700, at(142)
    while True:
        f = ImageFont.truetype(str(FONT), s)
        l, t, r, b = d.textbbox((0, 0), text, font=f)
        if r - l <= 3.95 * P and b - t <= 0.4 * P:
            break
        s -= 4
    d.text((w / 2 - (l + r) / 2, y * P - (t + b) / 2), text, font=f, fill=pal[4], stroke_width=int(0.022 * P), stroke_fill=pal[5])
    half, size = (r - l) / 2 / P, 0.2 if kind != 'fish' else 0.19
    gap = min(LONG / 2 - half - 0.42, 0.5)
    for out in (-1, 1):
        sign(d, kind, LONG / 2 + out * (half + gap), y, size, out, pal[3] if kind == 'heart' else pal[4], pal[5])
    return wear(im.resize((W, H), Image.LANCZOS), seed)


def wear(im, seed):
    """props_textures.py wear(), its blotches and streaks round and even on the hull, and the same at both ends"""
    rnd = np.random.default_rng(seed)
    a = np.asarray(im, np.float32) / 255
    a = a * 0.82 + a.mean(axis=2, keepdims=True) * 0.18

    def cloud(cell):
        nx, ny = round(LONG / cell), round(DEEP / cell) + 1
        n = np.pad(rnd.random((ny, nx)), ((0, 0), (3, 3)), mode='wrap')
        sx = W / nx
        big = Image.fromarray((n * 255).astype(np.uint8)).resize((round((nx + 6) * sx), H), Image.BICUBIC)
        x0 = round(3 * sx)
        return np.asarray(big, np.float32)[:, x0:x0 + W] / 255
    a *= 1 - 0.14 * (0.6 * cloud(0.24) + 0.4 * cloud(0.07))[..., None]
    streak = rnd.random(W // 6 + 1).repeat(6)[:W] ** 8
    streak = (np.roll(streak, 1) + 2 * streak + np.roll(streak, -1)) / 4
    v = np.linspace(0, 1, H)
    a *= 1 - 0.1 * (streak[None, :, None] * (1 - v)[:, None, None] ** 3)
    g = 0.25 * v[:, None, None] ** 6
    a = a * (1 - g) + np.array([0.55, 0.42, 0.3]) * g
    return np.clip(a * 255, 0, 255).astype(np.uint8)


# ---- the other sizes (25 Dec 2026): from FAO's drawing of a canoe measured at Chorkor (GHA-1: carved arrows, a framed panel amidships, a
# cross in a ring, wavy snakes, a strip over the seam) and photographs of Jamestown's harbour (white sides, a blue panel amidships, rows of
# teeth). The mottoes are ones people write there; none is a boat's of theirs copied whole
INK, WHITE, CREAM = (22, 22, 26), (240, 238, 228), (232, 222, 196)
RED, YELLOW, GREEN, BLUE, SKY = (206, 38, 32), (244, 196, 34), (26, 118, 62), (24, 78, 160), (96, 168, 206)


def large(w_m, h_m, seam, text, seed, ground, panel, mark, ink, teeth, kind):
    """a side of a large canoe: `w_m` along her by `h_m` down; the seam between her planks and the dugout at `seam`"""
    w, h = int(w_m * P), int(h_m * P)
    im = Image.new('RGB', (w, h), ground)
    d = ImageDraw.Draw(im)
    X = lambda x: x * P
    # the dugout under the seam in the panel's colour, a line of the mark's over it
    d.rectangle([0, X(seam), w, h], fill=panel)
    d.rectangle([0, X(seam + 0.14), w, X(seam + 0.19)], fill=mark)
    # along the gunwale: teeth hanging down
    n = round(w_m / 0.3)
    for k in range(n):
        d.polygon([(k / n * w, 0), ((k + 0.5) / n * w, X(0.11)), ((k + 1) / n * w, 0)], fill=teeth[k % len(teeth)])
    d.rectangle([0, 0, w, X(0.035)], fill=ink)
    # amidships a framed panel with the motto, arrows from it to a ringed cross at the picture's ends
    top, low = 0.15, seam - 0.055
    s = 900
    while True:
        f = ImageFont.truetype(str(FONT), s)
        l, t, r, b = d.textbbox((0, 0), text, font=f)
        if r - l <= 0.56 * w and b - t <= (low - top - 0.07) * P:
            break
        s -= 4
    half = (r - l) / 2 / P + 0.16
    mid, y = w_m / 2, (top + low) / 2
    d.rectangle([X(mid - half - 0.04), X(top - 0.04), X(mid + half + 0.04), X(low + 0.04)], fill=ink)
    d.rectangle([X(mid - half), X(top), X(mid + half), X(low)], fill=panel)
    d.text((X(mid) - (l + r) / 2, X(y) - (t + b) / 2), text, font=f, fill=WHITE, stroke_width=int(0.016 * P), stroke_fill=ink)
    for out in (-1, 1):
        x0, x1 = mid + out * (half + 0.16), mid + out * (w_m / 2 - 0.86)
        for dy, c in ((-0.09, mark), (0.09, ink)):
            d.line([(X(x0), X(y + dy)), (X(x1), X(y + dy))], fill=c, width=int(0.035 * P))
            for a, e in ((x0, 1), (x1, -1)):
                d.polygon([(X(a), X(y + dy)), (X(a + out * e * 0.17), X(y + dy - 0.055)), (X(a + out * e * 0.17), X(y + dy + 0.055))], fill=c)
        sign(d, kind, mid + out * (w_m / 2 - 0.42), y, 0.165 if kind != 'fish' else 0.15, out, mark, ink)
    # under the seam: a snake the length of her, a dot in each of its bends
    n = round(w_m / 0.55)
    pts = [(X(x), X(seam + 0.36 + 0.05 * math.sin(2 * math.pi * n * x / w_m))) for x in np.linspace(0, w_m, 400)]
    d.line(pts, fill=WHITE, width=int(0.03 * P), joint='curve')
    for k in range(2 * n):
        x, yy = (k + 0.5) / (2 * n) * w_m, seam + 0.36 + (0.035 if k % 2 else -0.035)
        d.ellipse([X(x - 0.022), X(yy - 0.022), X(x + 0.022), X(yy + 0.022)], fill=mark)
    return im


def small(w_m, h_m, seed, ground, bands, motto, ink):
    """a dugout's side: her own wood, a painted band under her rim that has mostly worn off, a name on two of them"""
    w, h = int(w_m * P), int(h_m * P)
    im = Image.new('RGB', (w, h), ground)
    d = ImageDraw.Draw(im)
    y = 0.03
    for c, tall in bands:
        d.rectangle([0, int(y * P), w, int((y + tall) * P)], fill=c)
        y += tall
    if motto:
        f = ImageFont.truetype(str(FONT), int(0.2 * P))
        l, t, r, b = d.textbbox((0, 0), motto, font=f)
        d.text((w / 2 - (l + r) / 2, (0.05 + (y - 0.05) / 2) * P - (t + b) / 2), motto, font=f, fill=ink, stroke_width=int(0.006 * P), stroke_fill=INK)
    # the grain, long and dark, where there is no paint
    rnd = np.random.default_rng(seed)
    a = np.asarray(im, np.float32)
    n = np.asarray(Image.fromarray((rnd.random((90, 12)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32)[..., None] / 255
    return Image.fromarray(np.clip(a * (0.8 + 0.4 * n), 0, 255).astype(np.uint8))


def laid(im, w_m, h_m, high, seed, bare=None, gone=0.0):
    """worn (wear() goes by LONG, DEEP, H), and with `bare` its paint gone in patches to that wood"""
    global LONG, DEEP, H
    was = LONG, DEEP, H
    LONG, DEEP, H = w_m, h_m, high
    a = wear(im.resize((W, H), Image.LANCZOS), seed)
    LONG, DEEP, H = was
    if bare is not None:
        rnd = np.random.default_rng(seed + 7)
        n = np.zeros((high, W))
        for cell, k in ((60, 0.5), (22, 0.3), (8, 0.2)):
            g = np.pad(rnd.random((high // max(cell // 4, 3) + 2, W // cell)), ((0, 0), (1, 1)), mode='wrap')
            n += k * np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((round(W * g.shape[1] / (g.shape[1] - 2)), high), Image.BICUBIC), np.float32)[:, round(W / (g.shape[1] - 2)):][:, :W] / 255
        k = np.clip((n - (1 - gone) * 0.62) * 14, 0, 1)[..., None]
        a = (a * (1 - k) + np.array(bare) * (0.75 + 0.5 * n[..., None]) * k).astype(np.uint8)
    return a


# (what a picture covers: wasm/accra-sea craft.rs FITS `times`, craft_table.rs' hulls; the seam at 0.4 of the round, the band 0.36 pi of it)
def larges():
    L1, D1, L2, D2 = 6.8, 1.33, 8.4, 1.68
    one = [('WAIT AND SEE', 41, WHITE, BLUE, YELLOW, INK, (RED, YELLOW, GREEN), 'fish'), ('NYAMEKYE', 42, YELLOW, GREEN, RED, INK, (RED, WHITE), 'star')]
    two = [('HAD I KNOWN', 43, CREAM, RED, YELLOW, INK, (BLUE, RED), 'crown'), ('GOD NEVER SLEEPS', 44, WHITE, BLUE, RED, INK, (GREEN, YELLOW, RED), 'fish')]
    for list_, L, D in ((one, L1, D1), (two, L2, D2)):
        yield np.concatenate([laid(large(L, D, D * 0.4 / (0.36 * math.pi), t, s, g, p, m, i, te, k), L, D, 512, s) for t, s, g, p, m, i, te, k in list_])


def smalls():
    wood = (104, 74, 48)
    of = [(51, wood, [((158, 148, 128), 0.05)], None, WHITE), (52, (52, 102, 134), [(WHITE, 0.05), ((52, 102, 134), 0.2), (YELLOW, 0.04)], 'TSUI', WHITE),
          (53, (120, 82, 50), [(BLUE, 0.07), (YELLOW, 0.035), (RED, 0.07)], None, WHITE), (54, (130, 50, 38), [(YELLOW, 0.05), ((130, 50, 38), 0.21), (WHITE, 0.03)], 'PARADISE', YELLOW)]
    return np.concatenate([laid(small(4.96, 0.5, s, g, b, m, i), 4.96, 0.5, 256, s, bare=wood, gone={51: 0.52, 53: 0.3}.get(s, 0.17)) for s, g, b, m, i in of])


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    of = [np.concatenate([band(*SIDES[k]), band(*SIDES[k + 1])]) for k in range(0, 4, 2)] + [*larges(), smalls()]
    for k, a in enumerate(of):
        assert a.shape == (1024, 1024, 3), a.shape
        (OUT / f'bands{k}.rgb').write_bytes(a.astype(np.uint8).tobytes())
