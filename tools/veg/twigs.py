"""Twig cards composed from photographed leaves (Kobina, 11 Dec 2026: "great bark and leaves textures ... cut the cartoon
nonsense"). Poly Haven's tree scans (CC0) come with sheets of single photographed leaves (an alpha cut-out, colour and
normal map); EZ-Tree's leaves are photos of whole twigs. This lays the photo leaves along a stem (a strip of the same
tree's branch scan) into twig cards in EZ-Tree's form: base at the bottom middle, the twig growing up the card, so
EZ-Tree's quads (base on the branch) carry them. The leaves are only moved, turned and scaled: their colour, veins and
normals are the photograph's (the normals turned with them), and a leaf over another darkens it a little, as it would.

    python3 tools/veg/twigs.py [name ...]     (all, by default)   -> /Volumes/Arx 1T/trees/textures/twigs/<name>_{color,normal}.png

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

SRC = "/Volumes/Arx 1T/trees/textures/polyhaven"
OUT = "/Volumes/Arx 1T/trees/textures/twigs"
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


# name: (a model on the drive, its image's index, where the twig's stalk is in that image (pixels), the brightness
#        under which a pixel is background (0..255))
PHOTOS = {
    "mango": ("/Volumes/Arx 1T/trees/mango_tree.glb", 3, (124, 724), 16),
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


def photo_twig(name):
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


if __name__ == "__main__":
    for n in sys.argv[1:] or list(TWIGS) + list(PHOTOS):
        photo_twig(n) if n in PHOTOS else twig(n)
