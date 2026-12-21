"""Twig cards composed from photographed leaves (Kobina, 11 Dec 2026: "great bark and leaves textures ... cut the cartoon
nonsense"). Poly Haven's tree scans (CC0) come with sheets of single photographed leaves (an alpha cut-out, colour and
normal map); EZ-Tree's leaves are photos of whole twigs. This lays the photo leaves along a stem (a strip of the same
tree's branch scan) into twig cards in EZ-Tree's form: base at the bottom middle, the twig growing up the card, so
EZ-Tree's quads (base on the branch) carry them. The leaves are only moved, turned and scaled: their colour, veins and
normals are the photograph's (the normals turned with them), and a leaf over another darkens it a little, as it would.

    python3 tools/veg/twigs.py [name ...]     (all, by default)   -> tools/veg/cards/<name>_{color,normal}.png (git-ignored)

The leaves are found as the islands of the sheet's alpha. A twig's layout:
  alternate  leaves in turn left and right up the stem, smaller to the tip, one at the tip
  whorl      leaves crowded round the stem's tip, fanning out and up (mango, almond: leaves at the ends of the shoots)
  palmate    a few hand-shaped leaves on long stalks from the tip (ceiba)

A twig that was photographed whole is taken as it is (PHOTOS): cut from its background (black, in a model's texture),
turned so its stalk is at the bottom middle and it grows up the card, scaled to fill it, its normals from its shading.
The mango's (Kobina, 11 Dec 2026: "the mango tree leaves are wrong", with pictures of real ones: long, narrow,
pointed, the midrib pale) is the leaf texture of stealth86's Mango Tree on Sketchfab (CC BY 4.0, ATTRIBUTION.md).
"""
import math, os, random, sys
from collections import deque
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageMath

# (the scans in the project, tools/veg/textures, git-ignored: copied off the drive on 12 Dec 2026, which changes files
# after they are written; the cards too, tools/veg/cards)
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "textures", "polyhaven")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cards")
N = 1024  # the card's size

# name: (scan, where a leaf's stalk is in the sheet, layout, leaves, leaf length (card heights), spread (deg), seed,
#        the stem's scan)
TWIGS = {
    "almond": ("island_tree_02", "bottom", "whorl", 9, 0.42, 75, 7, "island_tree_02_branches"),
    "broadleaf": ("island_tree_03", "bottom", "alternate", 13, 0.30, 52, 11, "island_tree_03_branches"),
    "pinnate": ("jacaranda_tree", "left", "alternate", 5, 0.5, 62, 5, "jacaranda_tree_branches"),
    "palmate": ("pachira_aquatica_01", "center", "palmate", 5, 0.40, 70, 4, "island_tree_01_branches"),
}


def islands(alpha):
    """the sheet's leaves: bounding boxes of the alpha's islands (found at 256, so a stalk a pixel wide joins its leaf)"""
    S = 256
    a = alpha.resize((S, S), Image.Resampling.BILINEAR).point(lambda v: 255 if v > 60 else 0)
    a = a.filter(ImageFilter.MaxFilter(3))
    px = a.load()
    seen = [[False] * S for _ in range(S)]
    out = []
    for y in range(S):
        for x in range(S):
            if px[x, y] == 0 or seen[y][x]:
                continue
            q = deque([(x, y)]); seen[y][x] = True
            x0 = x1 = x; y0 = y1 = y; n = 0
            comp = Image.new("L", (S, S), 0); cp = comp.load()
            while q:
                cx, cy = q.popleft(); n += 1; cp[cx, cy] = 255
                x0, x1, y0, y1 = min(x0, cx), max(x1, cx), min(y0, cy), max(y1, cy)
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < S and 0 <= ny < S and not seen[ny][nx] and px[nx, ny]:
                            seen[ny][nx] = True; q.append((nx, ny))
            if n > 120:
                out.append((n, (x0, y0, x1 + 1, y1 + 1), comp))
    k = alpha.width / S
    return [(n, tuple(int(v * k) for v in b), comp) for n, b, comp in out]


def turn_normals(nrm, deg):
    """a normal map turned as its image is: (x, y) turned by the same angle (GL: y up, the image's y down)"""
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    r, g, b = nrm.split()
    x = ImageMath.eval("float(r) / 127.5 - 1.0", r=r)
    y = ImageMath.eval("float(g) / 127.5 - 1.0", g=g)
    xr = ImageMath.eval("convert(max(min((x * c - y * s + 1.0) * 127.5, 255), 0), 'L')", x=x, y=y, c=c, s=s)
    yr = ImageMath.eval("convert(max(min((x * s + y * c + 1.0) * 127.5, 255), 0), 'L')", x=x, y=y, c=c, s=s)
    return Image.merge("RGB", (xr, yr, b))


def leaves_of(scan, base):
    pre = f"{SRC}/{scan}/{scan}_leaves_"
    col = Image.open(pre + "diff_2k.jpg").convert("RGB")
    alp = Image.open(pre + "alpha_2k.png").convert("L")
    nrm = Image.open(pre + "nor_gl_2k.jpg").convert("RGB") if os.path.exists(pre + "nor_gl_2k.jpg") else Image.new("RGB", col.size, (128, 128, 255))
    found = islands(alp)
    big = max(n for n, _, _ in found)
    out = []
    for n, b, comp in found:
        if n < big * 0.18:
            continue  # bits of stalk, specks
        pad = 6
        b = (max(0, b[0] - pad), max(0, b[1] - pad), min(col.width, b[2] + pad), min(col.height, b[3] + pad))
        c, a, m = col.crop(b), alp.crop(b), nrm.crop(b)
        # (only this island: the bits of the leaves round it in the sheet left out)
        k = 256 / col.width
        own = comp.crop(tuple(int(v * k) for v in b)).resize(a.size, Image.Resampling.BILINEAR).point(lambda v: 255 if v > 0 else 0)
        a = ImageChops.multiply(a, own)
        # (the sheet's stalks are thin black strokes, not photographed: left out, the twig's stem carries the leaves)
        a = ImageChops.multiply(a, c.convert("L").point(lambda v: 255 if v > 28 else 0).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3)))
        # (each leaf stood up, its stalk at the bottom middle)
        # (PIL turns anticlockwise: a stalk on the left goes to the bottom by +90)
        turn = {"bottom": 0, "left": 90, "right": -90, "top": 180, "center": 0}[base]
        if turn:
            c, a, m = c.rotate(turn, expand=True), a.rotate(turn, expand=True), turn_normals(m.rotate(turn, expand=True), turn)
        rgba = c.copy(); rgba.putalpha(a)
        out.append((rgba, m))
    return out


def stem_strip(scan, length, w0, w1):
    """the stem: a strip of the branch scan, narrowing from w0 to w1 up its length"""
    bark = Image.open(f"{SRC}/{scan.split('_branch')[0]}/{scan}_diff_2k.jpg").convert("RGB")
    strip = bark.crop((0, 0, 160, 2048)).resize((max(2, int(w0)), length))
    mask = Image.new("L", strip.size, 0)
    d = ImageDraw.Draw(mask)
    d.polygon([(0, length), (w0, length), (w0 / 2 + w1 / 2, 0), (w0 / 2 - w1 / 2, 0)], fill=255)
    strip = strip.point(lambda v: int(v * 0.8))
    strip.putalpha(mask)
    return strip


def place(card, ncard, shade, leaf, nmap, at, ang, length):
    """a leaf with its stalk at `at` (card pixels), turned `ang` degrees from up (clockwise), `length` pixels long"""
    k = length / leaf.height
    lw, lh = max(2, int(leaf.width * k)), max(2, int(leaf.height * k))
    lf = leaf.resize((lw, lh), Image.Resampling.LANCZOS)
    nm = nmap.resize((lw, lh), Image.Resampling.BILINEAR)
    # (turned about its stalk: the stalk is at the bottom middle of the leaf image)
    big = int(math.hypot(lw, lh) * 2) + 4
    L = Image.new("RGBA", (big, big), (0, 0, 0, 0)); M = Image.new("RGB", (big, big), (128, 128, 255))
    ox, oy = big // 2 - lw // 2, big // 2 - lh
    L.paste(lf, (ox, oy)); M.paste(nm, (ox, oy), lf.split()[3])
    L = L.rotate(-ang, resample=Image.Resampling.BICUBIC, center=(big // 2, big // 2))
    M = turn_normals(M.rotate(-ang, resample=Image.Resampling.BICUBIC, center=(big // 2, big // 2), fillcolor=(128, 128, 255)), -ang)
    pos = (int(at[0] - big // 2), int(at[1] - big // 2))
    a = L.split()[3]
    # (the leaf darkens what it lies over, a little, offset as by light from the top left)
    sh = Image.new("L", card.size, 0); sh.paste(a, (pos[0] + 6, pos[1] + 8))
    sh = sh.filter(ImageFilter.GaussianBlur(7)).point(lambda v: int(v * 0.35))
    shade.paste(ImageChops.lighter(shade, sh))
    card.alpha_composite(L, pos)
    ncard.paste(M, pos, a)
    # (a leaf laid now is lit, so the shade it lies under is taken off under it)
    clear = Image.new("L", card.size, 0); clear.paste(a, pos)
    shade.paste(ImageChops.subtract(shade, clear))


def twig(name):
    scan, base, layout, count, llen, spread, seed, stem_scan = TWIGS[name]
    rnd = random.Random(seed)
    lv = leaves_of(scan, base)
    card = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    ncard = Image.new("RGB", (N, N), (128, 128, 255))
    shade = Image.new("L", (N, N), 0)
    L = llen * N
    # (room above the stem for the tip leaf, so it stays on the card)
    top = N * (0.55 if layout in ("whorl", "palmate") else max(0.12, llen * 0.62 + 0.02))
    stem_len = int(N - 4 - top)
    st = stem_strip(stem_scan, stem_len, 16 if layout == "alternate" else 20, 5)
    card.alpha_composite(st, (N // 2 - st.width // 2, int(top)))
    tip = (N / 2, top + 2)
    jobs = []
    if layout == "alternate":
        for i in range(count):
            t = (i + 1) / (count + 1)
            y = N - 4 - (N - 4 - top) * (0.18 + 0.82 * t)
            side = -1 if i % 2 else 1
            ang = side * (spread + rnd.uniform(-10, 10)) * (1.0 - 0.5 * t)
            jobs.append(((N / 2, y), ang, L * (1.05 - 0.45 * t) * rnd.uniform(0.85, 1.05)))
        jobs.append((tip, rnd.uniform(-6, 6), L * 0.62))
    elif layout == "whorl":
        for i in range(count):
            f = i / (count - 1) * 2 - 1
            ang = f * spread + rnd.uniform(-8, 8)
            jobs.append(((tip[0] + rnd.uniform(-4, 4), tip[1] + abs(f) * 30 + rnd.uniform(0, 30)), ang, L * rnd.uniform(0.82, 1.05) * (1.0 - 0.12 * abs(f))))
        # (outer leaves first, so the upright ones lie over them)
        jobs.sort(key=lambda j: -abs(j[1]))
    else:
        for i in range(count):
            f = i / (count - 1) * 2 - 1
            ang = f * spread + rnd.uniform(-6, 6)
            r = rnd.uniform(0.16, 0.24) * N
            # (a palmate leaf hangs on its stalk: the stalk drawn, the leaf's middle at its end)
            end = (tip[0] + math.sin(math.radians(ang)) * r, tip[1] - math.cos(math.radians(ang)) * r * 0.6 + 0.12 * N)
            d = ImageDraw.Draw(card)
            d.line([tip, end], fill=(74, 82, 44, 255), width=4)
            jobs.append(((end[0], end[1] + L * 0.5), ang, L * rnd.uniform(0.85, 1.0)))
    for at, ang, ln in jobs:
        leaf, nm = lv[rnd.randrange(len(lv))]
        place(card, ncard, shade, leaf, nm, at, ang, ln)
    # (the shade on the leaves' colour)
    r, g, b, a = card.split()
    inv = shade.point(lambda v: 255 - v)
    r, g, b = (ImageChops.multiply(ch, inv) for ch in (r, g, b))
    card = Image.merge("RGBA", (r, g, b, a))
    # (colour bled into the transparent texels, so mips and filtering at the edge never pull in black)
    bleed = card.convert("RGB")
    for rad in (3, 9, 27):
        blur = card.filter(ImageFilter.GaussianBlur(rad))
        bleed = Image.composite(bleed, blur.convert("RGB"), a.point(lambda v: 255 if v > 8 else 0))
    out = bleed.copy(); out.putalpha(a)
    os.makedirs(OUT, exist_ok=True)
    out.save(f"{OUT}/{name}_color.png")
    ncard.save(f"{OUT}/{name}_normal.png")
    print(name, len(lv), "leaves in the sheet")


# name: (a model (copied off the drive with the scans), its image's index, where the twig's stalk is in that image (pixels), the brightness
#        under which a pixel is background (0..255))
PHOTOS = {
    "mango": (os.path.join(os.path.dirname(SRC), "models", "mango_tree.glb"), 3, (124, 724), 16),
}


def glb_image(path, index):
    """an image of a binary glTF, by its index"""
    import io, json, struct
    b = open(path, "rb").read()
    jl = struct.unpack_from("<I", b, 12)[0]
    j = json.loads(b[20:20 + jl])
    bv = j["bufferViews"][j["images"][index]["bufferView"]]
    o = 20 + jl + 8 + bv.get("byteOffset", 0)
    return Image.open(io.BytesIO(b[o:o + bv["byteLength"]])).convert("RGB")


def premul_bleed(rgb, alpha, radii=(2, 6, 16, 40)):
    """the colour under the cut-out's edge carried out into the clear texels (blurs of the colour times its cover over
    blurs of the cover), so a coarse mip's edge is leaf, not black"""
    out = rgb
    # (only the leaf's solid inside gives colour: the photograph's edge is darkened by its black ground)
    solid = alpha.point(lambda v: 255 if v > 235 else 0).filter(ImageFilter.MinFilter(3))
    alpha = solid
    for rad in reversed(radii):
        cov = alpha.filter(ImageFilter.GaussianBlur(rad))
        bands = []
        for ch in rgb.split():
            pm = ImageChops.multiply(ch, alpha).filter(ImageFilter.GaussianBlur(rad))
            bands.append(ImageMath.lambda_eval(lambda a: a["convert"](a["min"](a["p"] * 255 / a["max"](a["c"], 1), 255), "L"), p=pm, c=cov)
            if hasattr(ImageMath, "lambda_eval") else ImageMath.eval("convert(min(p * 255 / max(c, 1), 255), 'L')", p=pm, c=cov))
        fill = Image.merge("RGB", bands)
        out = Image.composite(out, fill, cov.point(lambda v: 0 if v > 3 else 255)) if False else Image.composite(fill, out, cov.point(lambda v: 255 if v > 2 else 0))
    return Image.composite(rgb, out, solid)


# Kobina's coloured branches (11 Dec 2026: "I'm gathering orange, red, yellow, pink, purple leaves so that we create real
# plants ... so we can make better branches"), from /Volumes/Arx 1T/colored-leaves: whole branches, each cut as the mango
# is. name: (file, about where its stalk is (pixels: snapped to the nearest leaf or stem), its background: "alpha" (a
# real cut-out) or "checker" (a grey and white checkerboard painted into the picture, keyed out by its lack of colour)).
# Sources and licences in ATTRIBUTION.md.
# (his leaf and flower photos, brought into the project on 11 Dec 2026 from /Volumes/Arx 1T/colored-leaves, which was
# changing files: tools/veg/leaves, git-ignored, each file checked whole when copied; only the files below are kept there)
COLOURED = os.path.join(os.path.dirname(os.path.abspath(__file__)), "leaves")
FILES = {
    "red_compound": (f"{COLOURED}/3922 copy.png", (990, 1930), "alpha"),
    "orange_branch": (f"{COLOURED}/e0886d48-9271-4c75-acd5-06e91a533853.jpg", (2202, 2410), "checker"),
    "bougainvillea": (f"{COLOURED}/f06ef540-55f8-4d4b-a7ab-f9e80ac444cd.jpg", (488, 3267), "checker"),
    "red_maple": (f"{COLOURED}/—Pngtree—vibrant red maple branch_20957811.png", (2048, 4046), "alpha"),
    # (his two variegated branches, 11 Dec 2026: the Vecteezy white-and-green and the Dreamstime 467549372 yellow-and-green,
    # their marks taken off by Kobina; attributed in ATTRIBUTION.md)
    "white_variegated": (f"{COLOURED}/white-green-variegated-branch_vecteezy_mark-removed-by-kobina.webp", (535, 1995), "alpha"),
    "yellow_variegated": (f"{COLOURED}/yellow-green-variegated-branch_dreamstime-467549372_mark-removed-by-kobina.png", (80, 860), "alpha"),
    # (Kobina's flower shots of 11 Dec evening, at the drive's root, on white: keyed as the checkerboard is, a pixel kept
    # by its colour or by being darker than the white; the apple blossom is a real cut-out, its white petals kept.
    # Left out: the orange blossom (Vecteezy marks over it), the jacaranda and the pomegranate (stock marks across the
    # middle), the flamboyant flower (painted))
    "orchid_yellow": (f"{COLOURED}/premium-quality-image-branch-yellow-orchid-flowers-isolated-white_1235831-337482.jpg", (0, 480), "checker"),
    "apple_blossom": (f"{COLOURED}/pngtree-white-flowers-a-branch-of-apple-branch-with-flowers-png-image_10092132.png", (60, 170), "alpha"),
    "blue_blossom": (f"{COLOURED}/360_F_2237071831_CI0qDZHk00x5NR3azO6dab74Bi3uUxro.jpg", (0, 248), "checker"),
    "hibiscus": (f"{COLOURED}/branch-red-hibiscus-flowers-with-variegated-leaves-isolated-white-background_720013-31051.avif", (739, 215), "checker"),
    # (Kobina's orange twigs, 11 Dec 2026 night, "these are leaf stalks for oranges": cut-outs, the stalk at the right end)
    "orange_leaves": (f"{COLOURED}/orange_leaves.png", (668, 192), "alpha"),
    "orange_fruit": (f"{COLOURED}/orange_fruit.png", (668, 192), "alpha"),
    "orange_fruit_hidden": (f"{COLOURED}/orange_fruit_hidden.png", (668, 192), "alpha"),
    "red_leaves": (f"{COLOURED}/red-leaves-branch-autumn-sunlight-isolated-white-background_660230-76203.avif", (5, 175), "checker"),
}


# (cards whose picture has stray marks apart from the branch: only what is joined to the branch is kept)
JOINED = {"red_leaves"}


def joined_only(al):
    """the alpha with only what is joined to the thick of the branch: a seed of what survives an erosion (leaves, not
    lines) grown back inside the alpha until it stops growing, so stems and leaf tips come back and a loose line does not"""
    solid = al.point(lambda v: 255 if v > 40 else 0)
    grown = solid.filter(ImageFilter.MinFilter(9))
    for _ in range(200):
        nxt = ImageChops.darker(grown.filter(ImageFilter.MaxFilter(9)), solid)
        if ImageChops.difference(nxt, grown).getbbox() is None:
            break
        grown = nxt
    return ImageChops.darker(al, grown.filter(ImageFilter.MaxFilter(3)))


def file_rgba(name):
    """one of FILES cut from its background, and its stalk snapped onto the branch"""
    path, (sx, sy), bg = FILES[name]
    try:
        im = Image.open(path)
        im.load()
    except OSError:
        # (a PNG whose data Pillow refuses (the variegated one, saved again on 11 Dec) is read through macOS's sips)
        import subprocess, tempfile
        tmp = os.path.join(tempfile.mkdtemp(), "twig.png")
        subprocess.run(["sips", "-s", "format", "png", path, "--out", tmp], check=True, capture_output=True)
        im = Image.open(tmp)
    if bg == "alpha":
        rgba = im.convert("RGBA")
    else:
        # (the checkerboard is grey and white with no colour: a pixel is branch by its colour or by being darker than
        # the board; the edges blend over a few levels, specks cleared)
        rgb = im.convert("RGB")
        r, g, b = rgb.split()
        hi = ImageChops.lighter(ImageChops.lighter(r, g), b)
        lo = ImageChops.darker(ImageChops.darker(r, g), b)
        chroma = ImageChops.subtract(hi, lo).point(lambda v: max(0, min(255, (v - 12) * 255 // 26)))
        dark = hi.point(lambda v: max(0, min(255, (205 - v) * 255 // 30)))
        al = ImageChops.lighter(chroma, dark).filter(ImageFilter.MedianFilter(5))
        rgba = rgb.copy(); rgba.putalpha(al)
    if name in JOINED:
        rgba.putalpha(joined_only(rgba.getchannel("A")))
    # (the stalk: the nearest pixel of the branch to where it was marked)
    S = 8
    a = rgba.getchannel("A").resize((rgba.width // S, rgba.height // S))
    px = a.load()
    best = None
    for y in range(a.height):
        for x in range(a.width):
            if px[x, y] > 160:
                d = (x * S - sx) ** 2 + (y * S - sy) ** 2
                if best is None or d < best[0]: best = (d, x * S + S // 2, y * S + S // 2)
    return rgba, (best[1], best[2])


def photo_twig(name):
    if name in FILES:
        rgba, stem = file_rgba(name)
    else:
        path, index, stem, floor = PHOTOS[name]
        rgb = glb_image(path, index)
        # (the cut: by the brightest channel over the black, a soft edge of a few levels; specks of noise cleared)
        r, g, b = rgb.split()
        m = ImageChops.lighter(ImageChops.lighter(r, g), b)
        al = m.point(lambda v: max(0, min(255, (v - floor) * 255 // 14))).filter(ImageFilter.MedianFilter(5))
        rgba = rgb.copy(); rgba.putalpha(al)
    # (turned about the stalk, so the line from the stalk to the twig's middle points up)
    w, h = rgba.size
    big = Image.new("RGBA", (w * 3, h * 3), (0, 0, 0, 0))
    big.paste(rgba, (w * 3 // 2 - stem[0], h * 3 // 2 - stem[1]))
    small = big.getchannel("A").resize((w * 3 // 8, h * 3 // 8))
    sw, sh = small.size
    px = small.load()
    sx = sy = n = 0
    for y in range(sh):
        for x in range(sw):
            if px[x, y] > 128: sx += x; sy += y; n += 1
    cx, cy = sx / n * 8 - w * 3 / 2, sy / n * 8 - h * 3 / 2
    ang = math.degrees(math.atan2(-cy, cx))
    big = big.rotate(90 - ang, resample=Image.Resampling.BICUBIC, center=(w * 3 / 2, h * 3 / 2))
    l, t, rr, bb = big.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()
    ox, oy = w * 3 / 2, h * 3 / 2
    sc = min(0.97 * N / max(oy - t, 1), 0.49 * N / max(ox - l, rr - ox, 1))
    big = big.resize((round(big.width * sc), round(big.height * sc)), Image.Resampling.LANCZOS)
    card = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    card.paste(big, (round(N / 2 - ox * sc), round(N * 0.985 - oy * sc)))
    a = card.getchannel("A")
    col = premul_bleed(card.convert("RGB"), a)
    out = col.copy(); out.putalpha(a)
    # (normals from the photograph's shading: its brightness as a height, gently; GL: green up)
    lum = col.convert("L").filter(ImageFilter.GaussianBlur(1.5))
    dx = lum.filter(ImageFilter.Kernel((3, 3), [0, 0, 0, 1, 0, -1, 0, 0, 0], 1, 128))
    dy = lum.filter(ImageFilter.Kernel((3, 3), [0, -1, 0, 0, 0, 0, 0, 1, 0], 1, 128))
    k = 1.6
    nx = dx.point(lambda v: max(0, min(255, round(128 + (v - 128) * k))))
    ny = dy.point(lambda v: max(0, min(255, round(128 + (v - 128) * k))))
    nz = Image.new("L", (N, N), 240)
    Image.merge("RGB", (nx, ny, nz)).save(f"{OUT}/{name}_normal.png")
    os.makedirs(OUT, exist_ok=True)
    out.save(f"{OUT}/{name}_color.png")
    print(name, "photo twig, turned", round(90 - ang), "degrees")


# a compound leaf of photographed leaflets reshaped to a species' own (Kobina, 11 Dec 2026, of the neem: "the neem leaves
# aren't correct", with three pictures: one stem, nine to fifteen narrow leaflets nearly opposite in pairs and one at
# the tip, each curved like a sickle towards the tip, its edge sawn, the teeth pointing forward). The leaflets are cut
# from a Poly Haven leaf sheet (CC0) by their stalk and tip on the 2k sheet, narrowed, bent and sawn; colour, veins,
# midrib and normals stay the photograph's.
# name: (scan, [(stalk, tip) of each leaflet used], narrowing, bend (leaflet lengths), teeth a side, tooth depth
#        (share of the half width), pairs, leaflet length (card heights), angle from the stem (deg) low and high, seed,
#        the leaflets' mean colour (sRGB: the scan's own variation kept round it; pachira's is darker than neem's))
COMPOUND = {
    "neem": ("pachira_aquatica_01", [((585, 770), (410, 95)), ((610, 765), (925, 320)), ((575, 785), (85, 820))],
             0.5, 0.16, 22, 0.2, 6, 0.30, (58, 38), 3, (90, 134, 50)),
}


def leaflet(col, alp, nrm, stalk, tip, narrow, bend, teeth, depth):
    """one leaflet cut from the sheet (stalk at the bottom middle, tip up), narrowed, bent to its left like a sickle and
    its edge sawn with teeth pointing to the tip; returns (rgba, normals)"""
    bx, by = stalk
    vx, vy = tip[0] - bx, tip[1] - by
    ln = math.hypot(vx, vy)
    turn = math.degrees(math.atan2(vx, -vy))  # clockwise from up; PIL turns anticlockwise, so this stands it up
    c = col.rotate(turn, center=stalk, resample=Image.Resampling.BICUBIC)
    a = alp.rotate(turn, center=stalk, resample=Image.Resampling.BICUBIC)
    m = turn_normals(nrm.rotate(turn, center=stalk, resample=Image.Resampling.BICUBIC, fillcolor=(128, 128, 255)), turn)
    hw = int(ln * 0.26)
    box = (int(bx - hw), int(by - ln - 8), int(bx + hw), int(by + 4))
    c, a, m = c.crop(box), a.crop(box), m.crop(box)
    W, H = a.size
    # (only this leaflet: a wedge from its stalk, so the leaflets beside it at the hub are left out)
    wedge = Image.new("L", (W, H), 0)
    t22 = math.tan(math.radians(24))
    ImageDraw.Draw(wedge).polygon([(W / 2, H - 2), (W / 2 - min(hw, (H - 2) * t22), 0), (W / 2 + min(hw, (H - 2) * t22), 0)], fill=255)
    ImageDraw.Draw(wedge).rectangle([W / 2 - hw * 0.9, 0, W / 2 + hw * 0.9, H * 0.72], fill=255)
    a = ImageChops.multiply(a, wedge)
    # (narrowed: neem's leaflets are four to five times as long as wide)
    nw = max(8, int(W * narrow))
    # (the leaflet's upper two thirds only, stretched back to its length: pachira's are widest towards the tip and
    # narrow to the stalk, so the part from below its widest to its tip is already a taper to a point, and the lance
    # below mostly squeezes rows instead of stretching a narrow base wide, which fattened the midrib)
    keep = int(H * 0.66)
    c, a, m = (im.crop((0, 0, W, keep)).resize((nw, H), Image.Resampling.LANCZOS) for im in (c, a, m))
    # (re-profiled to a lance: each row's leaf stretched or squeezed about its middle to the width a neem leaflet has
    # there, widest a third of the way up, a rounded base, a long taper to the tip; the veins keep their own way)
    pa = a.load()
    spans = []
    for y in range(H):
        xs = [x for x in range(nw) if pa[x, y] > 100]
        spans.append((xs[0], xs[-1]) if len(xs) > 2 else None)
    widest = max((s[1] - s[0] for s in spans if s), default=nw) / 2
    def lance(t):
        return (max(t, 0.0) / 0.32) ** 0.55 if t < 0.32 else max(0.0, (1.0 - t) / 0.68) ** 1.15
    C0 = Image.new("RGB", (nw, H)); A0 = Image.new("L", (nw, H), 0); M0 = Image.new("RGB", (nw, H), (128, 128, 255))
    for y in range(H):
        sp = spans[y]
        if not sp:
            continue
        t = (H - 1 - y) / H
        half = widest * lance(t)
        if half < 0.6:
            continue
        mid = (sp[0] + sp[1]) / 2
        w = max(2, int(round(half * 2)))
        row = (sp[0], y, sp[1] + 1, y + 1)
        x = int(round(mid - half))
        C0.paste(c.crop(row).resize((w, 1), Image.Resampling.BILINEAR), (x, y))
        A0.paste(a.crop(row).resize((w, 1), Image.Resampling.BILINEAR), (x, y))
        M0.paste(m.crop(row).resize((w, 1), Image.Resampling.BILINEAR), (x, y))
    c, a, m = C0, A0.filter(ImageFilter.MedianFilter(5)), M0
    # (bent: each row moved left by bend x length x t^2, t from the stalk (0) to the tip (1))
    pad = int(bend * H) + 4
    C = Image.new("RGB", (nw + pad, H)); A = Image.new("L", (nw + pad, H), 0); M = Image.new("RGB", (nw + pad, H), (128, 128, 255))
    for y in range(H):
        t = max(0.0, (H - 1 - y) / H)
        dx = pad - 2 - int(bend * H * t * t)
        row = (0, y, nw, y + 1)
        C.paste(c.crop(row), (dx, y)); A.paste(a.crop(row), (dx, y)); M.paste(m.crop(row), (dx, y))
    # (sawn: in each row, a tooth's depth in from either edge rising towards the tip and falling at once, so the
    # teeth point forward; none at the stalk or the very tip)
    px = A.load()
    period = H / teeth
    for y in range(H):
        t = (H - 1 - y) / H
        if t < 0.06 or t > 0.96:
            continue
        xs = [x for x in range(A.width) if px[x, y] > 128]
        if len(xs) < 4:
            continue
        x0, x1 = xs[0], xs[-1]
        cut = depth * (x1 - x0) * 0.5 * ((H - 1 - y) % period) / period * min(1.0, t / 0.2, (1 - t) / 0.15)
        # (the teeth on the two sides half a tooth apart, as on the leaf)
        cut2 = depth * (x1 - x0) * 0.5 * ((H - 1 - y + period * 0.5) % period) / period * min(1.0, t / 0.2, (1 - t) / 0.15)
        for x in range(x0, min(x1 + 1, int(x0 + cut + 1))):
            px[x, y] = 0
        for x in range(max(x0, int(x1 - cut2)), x1 + 1):
            px[x, y] = 0
    # (only the leaflet itself: the largest island left, no specks of its neighbours at the hub)
    big = max(islands(A), key=lambda i: i[0], default=None)
    if big:
        own = big[2].resize(A.size, Image.Resampling.BILINEAR).point(lambda v: 255 if v > 0 else 0).filter(ImageFilter.MaxFilter(5))
        A = ImageChops.multiply(A, own)
    A = A.filter(ImageFilter.GaussianBlur(0.6))
    out = C.copy(); out.putalpha(A)
    return out, M


def mirror(rgba, nrm):
    """a leaflet bent the other way: mirrored, its normals' x turned over"""
    r, g, b = nrm.transpose(Image.Transpose.FLIP_LEFT_RIGHT).split()
    return rgba.transpose(Image.Transpose.FLIP_LEFT_RIGHT), Image.merge("RGB", (r.point(lambda v: 255 - v), g, b))


def compound(name):
    scan, cuts, narrow, bend, teeth, depth, pairs, llen, (a_lo, a_hi), seed, mean = COMPOUND[name]
    rnd = random.Random(seed)
    pre = f"{SRC}/{scan}/{scan}_leaves_"
    col = Image.open(pre + "diff_2k.jpg").convert("RGB")
    alp = Image.open(pre + "alpha_2k.png").convert("L")
    nrm = Image.open(pre + "nor_gl_2k.jpg").convert("RGB")
    lv = [leaflet(col, alp, nrm, s, t, narrow, bend, teeth, depth) for s, t in cuts]
    # (each leaflet's colour scaled channel by channel to the species' mean, over its own pixels)
    def recolour(rgba):
        from PIL import ImageStat
        a = rgba.getchannel("A").point(lambda v: 255 if v > 200 else 0)
        st = ImageStat.Stat(rgba.convert("RGB"), a).mean
        chans = [ch.point(lambda v, k=mean[i] / max(st[i], 1.0): min(255, int(v * k))) for i, ch in enumerate(rgba.convert("RGB").split())]
        return Image.merge("RGBA", (*chans, rgba.getchannel("A")))
    lv = [(recolour(l), m) for l, m in lv]
    card = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    ncard = Image.new("RGB", (N, N), (128, 128, 255))
    shade = Image.new("L", (N, N), 0)
    L = llen * N
    # (the stem: from the card's bottom middle, a bare stalk first, arching a little; leaflets from 0.2 of it)
    top = N * 0.1
    pts = [(N / 2 + 0.035 * N * math.sin(math.pi * u), N - 4 - (N - 4 - top) * u) for u in (i / 60 for i in range(61))]
    d = ImageDraw.Draw(card)
    for i in range(60):
        w = int(7 - 4 * i / 60)
        d.line([pts[i], pts[i + 1]], fill=(112, 128, 62, 255), width=w)
    at = lambda u: pts[min(60, int(u * 60))]
    jobs = []
    for k in range(pairs):
        u = 0.22 + 0.66 * k / (pairs - 1)
        size = L * (0.78 + 0.3 * math.sin(math.pi * min(1.0, (u - 0.1) / 0.85))) * rnd.uniform(0.92, 1.05)
        ang = a_lo + (a_hi - a_lo) * k / (pairs - 1)
        for side, du in ((-1, 0.0), (1, 0.022)):
            jobs.append((at(u + du), side * (ang + rnd.uniform(-5, 5)), size, side))
    jobs.append((pts[60], rnd.uniform(-4, 4), L * 0.85, 0))
    # (from the tip down, so a lower leaflet lies over the base of the one above it)
    for p, ang, ln, side in reversed(jobs):
        leaf, nm = lv[rnd.randrange(len(lv))]
        # (bent towards the stem's tip: the right-hand leaflets as cut (bent left), the left-hand ones mirrored)
        if side < 0:
            leaf, nm = mirror(leaf, nm)
        place(card, ncard, shade, leaf, nm, p, ang, ln)
    r, g, b, a = card.split()
    inv = shade.point(lambda v: 255 - v)
    r, g, b = (ImageChops.multiply(ch, inv) for ch in (r, g, b))
    card = Image.merge("RGBA", (r, g, b, a))
    bleed = card.convert("RGB")
    for rad in (3, 9, 27):
        blur = card.filter(ImageFilter.GaussianBlur(rad))
        bleed = Image.composite(bleed, blur.convert("RGB"), a.point(lambda v: 255 if v > 8 else 0))
    out = bleed.copy(); out.putalpha(a)
    os.makedirs(OUT, exist_ok=True)
    out.save(f"{OUT}/{name}_color.png")
    ncard.save(f"{OUT}/{name}_normal.png")
    print(name, "compound leaf,", pairs * 2 + 1, "leaflets")


# (Kobina, 11 Dec 2026: "where are the pink, white, orange, purple, red yellow only leaves": plants of one colour of
# leaf. Red, red maple, copper (his compound leaf), orange and bougainvillea are his own photos as they are; the colours
# he has no clean photo of (his yellow and white are watermarked, his purple a painting) are his red-leaves photo (yellow:
# his orange autumn branch)
# with its leaves turned to the colour (hue set, saturation and light scaled, the photo's own veins, light and edges
# kept; the stems, dull and dark, left as they are): name -> (card, hue in degrees or None to keep, saturation x,
# light power (under 1 lighter))
RECOLOUR = {
    "pink_leaves": ("red_leaves", 335, 0.55, 0.62),
    "purple_leaves": ("red_leaves", 282, 0.72, 0.95),
    "yellow_leaves": ("orange_branch", 50, 0.95, 0.75),
    "white_leaves": ("red_leaves", None, 0.07, 0.38),
}


def recolour(name):
    src, hue, sk, gamma = RECOLOUR[name]
    col = Image.open(f"{OUT}/{src}_color.png").convert("RGBA")
    rgb, a = col.convert("RGB"), col.getchannel("A")
    h, sv, v = rgb.convert("HSV").split()
    h2 = Image.new("L", h.size, int(hue / 360 * 255) % 256) if hue is not None else h
    s2 = sv.point(lambda x: int(min(255, x * sk)))
    v2 = v.point(lambda x: int(255 * (x / 255) ** gamma))
    new = Image.merge("HSV", (h2, s2, v2)).convert("RGB")
    # (a leaf is coloured and lit; a stem is dull or dark: the weight eases in over both, so the edges blend)
    w = ImageChops.multiply(sv.point(lambda x: max(0, min(255, (x - 70) * 255 // 60))), v.point(lambda x: max(0, min(255, (x - 40) * 255 // 50))))
    out = Image.composite(new, rgb, w)
    out.putalpha(a)
    out.save(f"{OUT}/{name}_color.png")
    Image.open(f"{OUT}/{src}_normal.png").save(f"{OUT}/{name}_normal.png")
    print(f"{name} from {src}")


CUT = ("white_variegated", "yellow_variegated", "red_maple", "red_compound", "orange_branch", "bougainvillea", "orchid_yellow", "apple_blossom", "blue_blossom", "hibiscus", "red_leaves", "orange_leaves", "orange_fruit", "orange_fruit_hidden")  # (of FILES, the ones used: see above)

if __name__ == "__main__":
    for n in sys.argv[1:] or list(TWIGS) + list(PHOTOS) + list(CUT) + list(COMPOUND) + list(RECOLOUR):
        compound(n) if n in COMPOUND else recolour(n) if n in RECOLOUR else photo_twig(n) if n in PHOTOS or n in FILES else twig(n)
    # (the playground lists the cards when tools/veg/plants.ts is read; its server has hot reload off, so it is touched)
    os.utime(os.path.join(os.path.dirname(os.path.abspath(__file__)), "plants.ts"))
