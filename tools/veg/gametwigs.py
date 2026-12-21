"""The game's twig cells and barks from the playground's photo cards and bark scans (Kobina, 11 Dec 2026: "convert the
game's species" to Eden Tree; "photo textures, not painted"). For tools/veg/treebake.mjs, which hands the cells to
wasm/accra-trees treebake (paint.rs atlas: photo cells in place of the painted ones) and the barks to its strip.

A game card is a twig, not a leaf: the photo leaves laid out on a stem as Eden Tree lays them on a twig (ez.rs: `count`
along it from `start`, each turned round the stem and tilted `angle` off it, sizes varied, one more at the tip), so a
crown keeps the playground's leaves at their own size with one card a twig (wasm/accra-trees eden.rs), about the old
crowns' counts. The leaves round the back of the stem are drawn first and darker; the stem is coded as bare twig.

The game's leaf shader (src/render/vegetation.ts leafMaterial) draws the photo's own colour since 11 Dec 2026 (Kobina:
"I want to see the tree as I see them in the playground"), so a cell is written as the playground shows it:
  colour atlas  RGB the photo (sRGB, the preset's leaf tint multiplied in, in linear light, as the playground's material
                does), A coverage; the bare stem a bark brown
  normal atlas  R G the photo's slopes (GL: green up), B the light through the leaf (the veins and the midrib, darker
                in the photo, pass less), A a byte a leaflet, the same over the whole leaflet, 0 on the stem (the
                dry-leaf scatter keys on it)
A flowering twig (the cell the shader moves a share of a flowering tree's cards to) is the kind's first twig with photo
flower heads on it, their petals in the kind's bloom colour, lit by their own light (as the playground's flowering card).
The clump cell is the card scattered into a puff, written the same way.

Leaves: the playground's twig cards (twig:<name>, tools/veg/cards, from tools/veg/twigs.py) or EZ-Tree's own single
leaves (ez:<ash|aspen|oak|pine>, tools/veg/leaves/ez). Barks: Poly Haven's scans (ph:<name>) and EZ-Tree's (ez:BarkNNN),
from the copies in tools/veg/barks (taken off the drive by reads that agreed, 11 Dec 2026: it gave three different
normal maps for one file), the preset's bark tint multiplied in.

    python3 tools/veg/gametwigs.py <out dir> '<json: {"blocks": [{"name": "neem", "leaf": "twig:neem", "tint": 0xffffff,
        "angle": deg, "count": n, "start": 0..1, "size": s, "var": v, "twig": the twigs' length (the preset's units),
        "flower": "twig:bougainvillea" (optional: the card its flower heads are cut from), "heads": n, "bloom": [r, g, b]
        (linear)}], "barks": [{"name": "tree_bark_03", "bark": "ph:tree_bark_03", "tint": 0xffffff}]}>'

writes <out>/cells/<name>_<t0|t1|clump|flower>_<col|nrm>.rgba (256 x 256 RGBA, top row first), <out>/bark/<name>_<col|nrm>.rgba
(512 x 512 RGBA), and prints a JSON line {"<block name>": stem share} (the stem's length over the cell's height: eden.rs
sizes a card by it).
"""
import json, math, os, random, sys
from PIL import Image, ImageChops, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
CARDS = os.path.join(HERE, "cards")         # the twig cards (tools/veg/twigs.py OUT)
EZ_LEAVES = os.path.join(HERE, "leaves/ez")  # EZ-Tree's leaves (MIT, ATTRIBUTION.md)
BARKS = os.path.join(HERE, "barks")         # the bark scans (Poly Haven CC0, ambientCG CC0 by way of EZ-Tree)
STEM = (83, 71, 60)                         # the bare stem, sRGB (linear 0.085, 0.06, 0.042: the old code's twig)
CELL, BARK = 256, 512


def card_of(leaf, tint=0xFFFFFF):
    """a leaf set's card (colour RGBA, normal RGB), 1024 square, foot at the bottom middle, the tint multiplied in"""
    kind, name = leaf.split(":", 1)
    if kind == "twig":
        col = steady_open(f"{CARDS}/{name}_color.png").convert("RGBA")
        nrm = steady_open(f"{CARDS}/{name}_normal.png").convert("RGB")
    elif kind == "ez":
        # (EZ-Tree's leaf: one leaf, its foot at the picture's bottom middle as its quad is; no normal map of its own)
        col = steady_open(f"{EZ_LEAVES}/{name}.png").convert("RGBA").resize((1024, 1024), Image.Resampling.LANCZOS)
        nrm = Image.new("RGB", col.size, (128, 128, 255))
    else:
        raise SystemExit(f"gametwigs: {leaf}: no such leaf set (twig:* or ez:*)")
    return tinted(col, tint), nrm


def tinted(img, tint):
    """the picture times a colour (0xRRGGBB, sRGB), in linear light as three.js multiplies a map by its material's colour"""
    if tint is None or tint == 0xFFFFFF:
        return img
    k = [((tint >> sh) & 255) / 255 for sh in (16, 8, 0)]
    k = [c ** 2.2 for c in k]
    lut = [[int(255 * ((v / 255) ** 2.2 * kc) ** (1 / 2.2) + 0.5) for v in range(256)] for kc in k]
    ch = img.split()
    out = [ch[i].point(lut[i]) for i in range(3)] + list(ch[3:])
    return Image.merge(img.mode, out)


def steady_open(path, tries=5):
    """a picture read whole from the drive, read again when it comes back garbled: the exFAT drive (macOS's FSKit driver)
    now and then gives a bad read of a good file (11 Dec 2026: the same file failed, then read fine minutes later)"""
    import io, time
    for k in range(tries):
        try:
            im = Image.open(io.BytesIO(open(path, "rb").read()))
            im.load()
            return im
        except OSError:
            if k == tries - 1:
                raise
            time.sleep(1 + k)


def pct(vals, q):
    v = sorted(vals)
    return v[min(len(v) - 1, int(q * len(v)))] if v else 1.0


def encode(col, nrm, seed):
    """a photo card as the leaf shader reads it: (col RGBA, nrm RGBA) images, CELL square (the module's head)"""
    c = col.resize((CELL, CELL), Image.Resampling.LANCZOS)
    n = nrm.resize((CELL, CELL), Image.Resampling.BILINEAR)
    px, npx = list(c.getdata()), list(n.getdata())
    lin = [(r / 255) ** 2.2 * 0.2126 + (g / 255) ** 2.2 * 0.7152 + (b / 255) ** 2.2 * 0.0722 for r, g, b, a in px]
    leaf = [a > 127 for r, g, b, a in px]
    l95 = max(pct([l for l, k in zip(lin, leaf) if k], 0.95), 1e-4)
    # (a byte a leaflet: the coverage eaten in a little, so leaflets touching at the stem come apart, and numbered)
    core = Image.new("L", (CELL, CELL)); core.putdata([255 if k else 0 for k in leaf])
    core = core.filter(ImageFilter.MinFilter(3))
    lab = label(list(core.getdata()), CELL, CELL)
    rnd = random.Random(seed)
    vals = [0.8] + [rnd.uniform(0.5, 1.0) for _ in range(max(lab) if lab else 0)]
    Bimg = Image.new("L", (CELL, CELL)); Bimg.putdata([int(vals[k] * 255) for k in lab])
    Bimg = Bimg.filter(ImageFilter.MaxFilter(3))
    thru = [int(255 * min(1.0, 0.3 + 0.7 * min(1.0, l / l95))) for l in lin]
    nout = Image.new("RGBA", (CELL, CELL))
    nout.putdata([(p[0], p[1], t, b) for p, t, b in zip(npx, thru, Bimg.getdata())])
    return bleed(c), nout


def paint_petals(c, pm, bloom):
    """the petals under the mask `pm` (L) painted in `bloom` (linear), lit by their own light stretched over their range
    (5th to 95th percentile, as the playground's flowering card): in place"""
    px, mk = c.load(), pm.load()
    lin = {}
    for y in range(c.height):
        for x in range(c.width):
            if mk[x, y] > 127 and px[x, y][3] > 127:
                r, g, b, _ = px[x, y]
                lin[(x, y)] = 0.2126 * (r / 255) ** 2.2 + 0.7152 * (g / 255) ** 2.2 + 0.0722 * (b / 255) ** 2.2
    if not lin:
        return
    v = sorted(lin.values())
    p05, p95 = v[int(0.05 * (len(v) - 1))], v[int(0.95 * (len(v) - 1))]
    p95 = max(p95, p05 + 1e-4)
    for (x, y), l in lin.items():
        t = 0.25 + 0.75 * min(1.0, max(0.0, (l - p05) / (p95 - p05))) ** 0.8
        k = 1.1 * (0.42 + 0.72 * t)
        a = px[x, y][3]
        px[x, y] = tuple(int(255 * min(1.0, ch * k) ** (1 / 2.2)) for ch in bloom) + (a,)


def label(m, w, h):
    """4-connected components of a mask (a flat list, 0 off), numbered from 1 (0: none)"""
    lab = [0] * (w * h)
    k = 0
    for i in range(w * h):
        if m[i] and not lab[i]:
            k += 1
            st = [i]
            lab[i] = k
            while st:
                j = st.pop()
                y, x = divmod(j, w)
                for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                    if 0 <= ny < h and 0 <= nx < w:
                        q = ny * w + nx
                        if m[q] and not lab[q]:
                            lab[q] = k
                            st.append(q)
    return lab


def bleed(img):
    """the RGB of covered texels spread into the clear ones (alpha kept), so mips at a leaf's edge stay in code"""
    a = img.getchannel("A")
    have = a.point(lambda v: 255 if v > 8 else 0)
    rgb = img.convert("RGB")
    out = rgb
    for rad in (2, 6, 18, 54):
        # (premultiplied blur over the covered texels, divided by the blurred cover)
        pre = Image.composite(rgb, Image.new("RGB", rgb.size), have)
        b = pre.filter(ImageFilter.GaussianBlur(rad))
        w = have.filter(ImageFilter.GaussianBlur(rad))
        wl = list(w.getdata())
        fill = Image.new("RGB", rgb.size)
        fill.putdata([(min(255, int(r * 255 / max(k, 1))), min(255, int(g * 255 / max(k, 1))), min(255, int(bb * 255 / max(k, 1)))) for (r, g, bb), k in zip(b.getdata(), wl)])
        out = Image.composite(out, fill, have)
        have = ImageChops.lighter(have, w.point(lambda v: 255 if v > 12 else 0))
        rgb = out
    res = out.convert("RGBA"); res.putalpha(a)
    return res


def turn_normals(n, deg):
    """a normal map's slopes turned as its image is"""
    t = math.radians(deg)
    c, si = math.cos(t), math.sin(t)
    out = Image.new("RGB", n.size)
    out.putdata([(max(0, min(255, int(((r / 127.5 - 1) * c - (g / 127.5 - 1) * si + 1) * 127.5))),
                  max(0, min(255, int(((r / 127.5 - 1) * si + (g / 127.5 - 1) * c + 1) * 127.5))), b) for r, g, b in n.getdata()])
    return out


def spray(col, nrm, s, seed):
    """a twig: the leaf card laid along a stem as ez.rs lays a twig's leaves, in a square card whose foot is the stem's
    foot (bottom middle); returns (colour RGBA, normal RGB, stem mask L, the stem's share of the height)"""
    rnd = random.Random(seed)
    th = math.radians(s["angle"])
    n, start, size, var, L = int(s["count"]), s["start"], s["size"], s["var"], s["twig"]
    big = size * (1 + var)
    # (the card holds the stem and the tip leaf above it, and the leaves out to either side)
    C = max(L + big * 1.02, 2.1 * big * max(math.sin(th), 0.35) + 0.2 * L)
    W = col.width
    px = W / C
    leaves = []
    step = (1 - start) / max(n, 1)
    slots = list(range(n)); rnd.shuffle(slots)
    off = rnd.random()
    for i in range(n):
        t = start + (i + rnd.random()) * step
        ang = math.tau * (off + (slots[i] + rnd.uniform(-0.5, 0.5)) / n)
        sz = size * (1 + rnd.uniform(-var, var))
        leaves.append((t, ang, th, sz))
    leaves.append((1.0, math.pi / 2, 0.0, size))  # the tip
    C_img, N_img = Image.new("RGBA", (W, W), (0, 0, 0, 0)), Image.new("RGB", (W, W), (128, 128, 255))
    # (the far side first, a little darker)
    for t, ang, tilt, sz in sorted(leaves, key=lambda l: math.sin(l[1])):
        dx, dy = math.sin(tilt) * math.cos(ang), math.cos(tilt)
        fl = max(math.hypot(dx, dy), 0.25)
        turn = -math.degrees(math.atan2(dx, dy))
        w, h = max(2, int(sz * px)), max(2, int(sz * px * fl))
        c = col.resize((w, h), Image.Resampling.LANCZOS)
        nn = nrm.resize((w, h), Image.Resampling.BILINEAR)
        if math.sin(ang) < 0:
            r, g, b, a = c.split()
            c = Image.merge("RGBA", [ch.point(lambda v: int(v * 0.8)) for ch in (r, g, b)] + [a])
        # (turned about the leaf's foot: the card's bottom middle)
        pad = Image.new("RGBA", (2 * max(w, h), 2 * max(w, h)), (0, 0, 0, 0))
        padn = Image.new("RGB", pad.size, (128, 128, 255))
        fx, fy = pad.width // 2, pad.height // 2
        pad.paste(c, (fx - w // 2, fy - h), c)
        padn.paste(nn, (fx - w // 2, fy - h), c.split()[3])
        pad = pad.rotate(turn, center=(fx, fy), resample=Image.Resampling.BICUBIC)
        padn = turn_normals(padn.rotate(turn, center=(fx, fy), resample=Image.Resampling.BICUBIC, fillcolor=(128, 128, 255)), turn)
        sx, sy = W / 2, W - 1 - t * L * px
        at = (int(sx - fx), int(sy - fy))
        C_img.alpha_composite(pad, (max(at[0], 0), max(at[1], 0)), (max(-at[0], 0), max(-at[1], 0)))
        N_img.paste(padn, at, pad.split()[3])
    stem = Image.new("L", (W, W), 0)
    from PIL import ImageDraw
    ImageDraw.Draw(stem).line([(W / 2, W - 1), (W / 2, W - 1 - L * px)], fill=255, width=max(3, int(W * 0.012)))
    return C_img, N_img, stem, L / C


def is_petal(r, g, b):
    """a flower's pixel, by its hue: not a leaf's green, not a stem's dull brown"""
    import colorsys
    h, sat, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    deg = h * 360
    if sat > 0.18 and 62 <= deg <= 175:
        return False  # leaf
    if v < 0.5 and sat < 0.6 and (deg < 50 or deg > 330 or sat < 0.25):
        return False  # stem, bark, shadow
    if 15 <= deg <= 75 and 0.12 < sat < 0.5:
        return False  # a pale stem, or a leaf's cream edge (a yellow petal is more coloured; a white one less)
    return True


def flower_heads(leaf):
    """a flowering twig card's flower head: its petals (or bracts) cut from the card by colour, cropped to them; (colour
    RGBA with only the petals covered, normal RGB). A petal is what is neither leaf (yellow-green to cyan, coloured) nor
    stem (dull and dark): red, pink, orange, yellow, blue, purple, or white; its own leaves and stem are left behind for
    the species' own"""
    col, nrm = card_of(leaf)
    m = Image.new("L", col.size)
    m.putdata([255 if a > 127 and is_petal(r, g, b) else 0 for r, g, b, a in col.getdata()])
    m = m.filter(ImageFilter.MedianFilter(5))
    # (the crumbs the cut leaves, small pieces apart from the heads, would float in the air beside the twig)
    lab = label([1 if v else 0 for v in m.getdata()], m.width, m.height)
    area = [0] * (max(lab) + 1)
    for k in lab:
        area[k] += 1
    big = max(area[1:], default=0)
    m.putdata([255 if k and area[k] > 0.02 * big else 0 for k in lab])
    box = m.getbbox()
    c = col.copy(); c.putalpha(ImageChops.multiply(col.getchannel("A"), m))
    return c.crop(box), nrm.crop(box)


def flowering(col, nrm, s, head, seed):
    """the species' first twig (spray: the same leaves, so the card's outline barely grows) with flower heads laid on
    its outer leaves: wasm/accra-trees treebake puts it in the cell under the second twig, where the shader moves a
    share of a flowering tree's twig cards (src/render/vegetation.ts leafMaterial, vFlower); returns (colour, normal,
    stem, petal mask)"""
    c, n, st, _ = spray(col, nrm, s, seed)
    return c, n, st, lay_heads(c, n, head, s.get("heads", 4), seed)


def lay_heads(c, n, head, count, seed):
    """flower heads laid on a card's outer leaves, in place (colour and normal); returns the petal mask"""
    hc, hn = head
    W = c.width
    rnd = random.Random(seed + 5)
    # (the heads' centres inside the twig's outline, so the card's outline grows little)
    # (where the heads go: on leaves, in the upper three quarters, apart from each other; the top-most first. A card of
    # thin leaflets (neem's one leaf) has no room so far in: the fit loosened until there is)
    for shrink in (9, 5, 3, 1):
        a = c.getchannel("A").resize((64, 64)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(shrink))
        spots = [(x, y) for y in range(4, 48) for x in range(6, 58) if a.getpixel((x, y)) > 127]
        if len(spots) >= 3 * count:
            break
    spots.sort(key=lambda p: p[1])
    picked = []
    if spots:
        picked.append(spots[0])
        rnd.shuffle(spots)
        for p in spots:
            if len(picked) >= count:
                break
            if all((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 > 15 ** 2 for q in picked):
                picked.append(p)
    pm = Image.new("L", (W, W), 0)
    for x, y in picked:
        sz = int(W * rnd.uniform(0.22, 0.3))
        k = sz / max(hc.width, hc.height)
        w, h = max(2, int(hc.width * k)), max(2, int(hc.height * k))
        turn = rnd.uniform(-40, 40)
        hcol = hc.resize((w, h), Image.Resampling.LANCZOS).rotate(turn, resample=Image.Resampling.BICUBIC, expand=True)
        hnrm = turn_normals(hn.resize((w, h), Image.Resampling.BILINEAR).rotate(turn, resample=Image.Resampling.BICUBIC, expand=True, fillcolor=(128, 128, 255)), turn)
        cx, cy = x * W / 64, y * W / 64
        at = (int(cx - hcol.width / 2), int(cy - hcol.height / 2))
        at = (max(0, min(W - hcol.width, at[0])), max(0, min(W - hcol.height, at[1])))
        c.alpha_composite(hcol, at)
        n.paste(hnrm, at, hcol.getchannel("A"))
        pm.paste(255, at, hcol.getchannel("A").point(lambda v: 255 if v > 127 else 0))
    return pm


def flowering_card(col, nrm, head, count, bloom, seed):
    """the playground's flowering card of a kind (tools/veg/plants.ts shows it on a share of the twigs, as the game
    does): its own leaf card with the heads on it, the petals in the colour the game draws them (`bloom`, linear)"""
    c, n = col.copy(), nrm.copy()
    paint_petals(c, lay_heads(c, n, head, count, seed), bloom)
    return c, n


def clump(col, nrm, seed):
    """the card scattered into a round puff of leaves (the mid and far crowns' clump card)"""
    W = col.width
    rnd = random.Random(seed)
    C, N = Image.new("RGBA", (W, W), (0, 0, 0, 0)), Image.new("RGB", (W, W), (128, 128, 255))
    for k in range(34):
        # (kept inside the cell: a leaf cut by its edge would show a straight line in the crown)
        r = W * 0.24 * math.sqrt(rnd.random())
        a = rnd.uniform(0, math.tau)
        cx, cy = W / 2 + r * math.cos(a), W / 2 + r * math.sin(a)
        s = int(W * rnd.uniform(0.26, 0.34))
        turn = rnd.uniform(0, 360)
        c = col.resize((s, s), Image.Resampling.LANCZOS).rotate(turn, resample=Image.Resampling.BICUBIC, expand=True)
        n = turn_normals(nrm.resize((s, s), Image.Resampling.BILINEAR).rotate(turn, resample=Image.Resampling.BICUBIC, expand=True, fillcolor=(128, 128, 255)), turn)
        at = (int(cx - c.width / 2), int(cy - c.height / 2))
        C.alpha_composite(c, at)
        N.paste(n, at, c.split()[3])
    return C, N


def bark_of(key, tint=0xFFFFFF):
    """a bark set's colour and normal (GL), BARK square, the preset's bark tint multiplied into the colour"""
    kind, name = key.split(":", 1)
    if kind == "ph":
        name = name.split("/")[0]
        col, nrm = f"{BARKS}/{name}_diff_2k.jpg", f"{BARKS}/{name}_nor_gl_2k.jpg"
    elif kind == "ez":
        col, nrm = f"{BARKS}/{name}_Color.jpg", f"{BARKS}/{name}_NormalGL.jpg"
    else:
        raise SystemExit(f"gametwigs: {key}: no such bark set")
    c = steady_open(col).convert("RGBA").resize((BARK, BARK), Image.Resampling.LANCZOS)
    n = steady_open(nrm).convert("RGBA").resize((BARK, BARK), Image.Resampling.LANCZOS)
    return tinted(c, tint), n


def stemmed(ec, en, stem):
    """the bare stem drawn where no leaf covers it: bark brown, no leaflet byte (the dry-leaf scatter passes it by)"""
    sm = stem.resize(ec.size, Image.Resampling.BILINEAR)
    free = ImageChops.multiply(sm.point(lambda v: 255 if v > 100 else 0), ec.getchannel("A").point(lambda v: 255 if v < 128 else 0))
    return (Image.composite(Image.new("RGBA", ec.size, STEM + (255,)), ec, free),
            Image.composite(Image.new("RGBA", en.size, (128, 128, 90, 0)), en, free))


def main(out, spec):
    blocks, barks = spec["blocks"], spec.get("barks", [])
    if os.environ.get("GAMETWIGS_CARDS"):
        # (treebake.mjs --cards: only the playground's flowering cards, nothing for the game)
        for i, s in enumerate(blocks):
            if s.get("flower") and s.get("bloom"):
                col, nrm = card_of(s["leaf"], s.get("tint"))
                pc, pn = flowering_card(col, nrm, flower_heads(s["flower"]), max(2, s.get("heads", 4) // 2), s["bloom"], 7 * i + 3)
                pc.save(f"{CARDS}/{s['name']}_flowering_color.png"); pn.save(f"{CARDS}/{s['name']}_flowering_normal.png")
        print("{}")
        return
    os.makedirs(f"{out}/cells", exist_ok=True)
    os.makedirs(f"{out}/bark", exist_ok=True)
    shares = {}
    png = os.environ.get("GAMETWIGS_PNG")
    put = lambda name, part, ec, en: (open(f"{out}/cells/{name}_{part}_col.rgba", "wb").write(ec.tobytes()), open(f"{out}/cells/{name}_{part}_nrm.rgba", "wb").write(en.tobytes()),
                                      png and (ec.save(f"{out}/cells/{name}_{part}_col.png"), en.save(f"{out}/cells/{name}_{part}_nrm.png")))
    for i, s in enumerate(blocks):
        name = s["name"]
        col, nrm = card_of(s["leaf"], s.get("tint"))
        c0, n0, st0, share = spray(col, nrm, s, 7 * i + 1)
        c1, n1, st1, _ = spray(col, nrm, s, 7 * i + 2)
        shares[name] = share
        for part, (c, n, st) in (("t0", (c0, n0, st0)), ("t1", (c1, n1, st1)), ("clump", (*clump(col, nrm, 100 + i), None))):
            ec, en = encode(c, n, 1000 * i + len(part))
            if st is not None:
                ec, en = stemmed(ec, en, st)
            put(name, part, ec, en)
        if s.get("flower") and s.get("bloom"):
            heads = flower_heads(s["flower"])
            fc, fn, fst, pm = flowering(col, nrm, s, heads, 7 * i + 1)
            paint_petals(fc, pm, s["bloom"])
            # (the playground's flowering card of the kind, as the game draws it)
            pc, pn = flowering_card(col, nrm, heads, max(2, s.get("heads", 4) // 2), s["bloom"], 7 * i + 3)
            pc.save(f"{CARDS}/{name}_flowering_color.png"); pn.save(f"{CARDS}/{name}_flowering_normal.png")
            ec, en = encode(fc, fn, 1000 * i + 9)
            ec, en = stemmed(ec, en, fst)
            put(name, "flower", ec, en)
        print(f"gametwigs: {name} {s['leaf']}{' + ' + s['flower'] if s.get('flower') else ''}", file=sys.stderr)
    for b in barks:
        bc, bn = bark_of(b["bark"], b.get("tint"))
        open(f"{out}/bark/{b['name']}_col.rgba", "wb").write(bc.tobytes())
        open(f"{out}/bark/{b['name']}_nrm.rgba", "wb").write(bn.tobytes())
        print(f"gametwigs: bark {b['name']} {b['bark']}", file=sys.stderr)
    print(json.dumps(shares))


if __name__ == "__main__":
    main(sys.argv[1], json.loads(sys.argv[2]))
