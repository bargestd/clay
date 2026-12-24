"""The props kit's textures (the editor's Accra asset library, src/render/kit): one 2D array of 512 px layers.

  public/textures/props_{albedo,normal,orm}.ktx2 + props.json

Materials are CC0 ambientCG scans (downloaded on first use, as textures.py does). The painted ones keep where the paint
is in the AO/roughness texture's third channel (ORM.b): there the albedo is the paint's own shading on a neutral grey,
so the shader tints it with any colour (a container painted yellow, a kiosk blue) and the chips, scratches and rust
under it stay as scanned. The sign layers are this project's own: shop boards, billboards, church and school signs,
banners and the painted bands of fishing canoes, lettered with open fonts (SIL OFL / Apache, from github.com/google/fonts,
downloaded on first use) and invented names (no real brand). Two designs a layer, one above the other.

    cd pipeline && uv run --with pillow python -m accra_pipeline.props_textures
"""
from __future__ import annotations

import glob
import json
import math
import random
import subprocess
import sys
import urllib.request

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from .fetch import CACHE
from .textures import BASISU, OUT, SRC, WORK, fetch_asset

SIZE = 512
FONTS = CACHE / "fonts"
FONT_URL = "https://raw.githubusercontent.com/google/fonts/main/"
FONT_FILES = {
    "anton": "ofl/anton/Anton-Regular.ttf", "bebas": "ofl/bebasneue/BebasNeue-Regular.ttf",
    "archivo": "ofl/archivoblack/ArchivoBlack-Regular.ttf", "alfa": "ofl/alfaslabone/AlfaSlabOne-Regular.ttf",
    "marker": "apache/permanentmarker/PermanentMarker-Regular.ttf", "brush": "ofl/caveatbrush/CaveatBrush-Regular.ttf",
    "kalam": "ofl/kalam/Kalam-Bold.ttf", "bangers": "ofl/bangers/Bangers-Regular.ttf",
}

# (layer, ambientCG asset, paint rule, metres a tile): the paint rule says where the scan's paint is (it takes the tint)
MATERIALS = [
    ("steel_paint", "PaintedMetal004", "red", 1.5),          # painted steel sheet, chipped to bare metal
    ("steel_rusty", "PaintedMetal006", "green", 1.5),        # old paint over rust
    ("galvanised", "CorrugatedSteel005", None, 1.2),         # zinc roofing sheet, corrugated
    ("sheet_painted", "CorrugatedSteel007A", "all", 1.2),    # painted corrugated sheet
    ("rust", "Metal041B", None, 1.5),                        # rusted galvanised steel
    ("timber", "Planks023A", None, 2.0),                     # weathered planks
    ("wood_painted", "PaintedWood007A", "blue", 1.5),        # painted boards
    ("plastic", "Plastic010", "all", 1.0),                   # moulded plastic (chairs, tanks, basins)
    ("fabric", "Fabric030", "all", 0.6),                     # canvas, tarpaulin, umbrella cloth
    ("rubber", "Rubber004", None, 0.5),                      # tyres, hoses
    ("concrete", "Concrete034", None, 2.0),                  # blocks, slabs, kerbs
    ("steel", "Metal032", None, 1.0),                        # bare and galvanised steel: poles, frames
    ("plywood", "Wood089", None, 1.2),                       # plywood and boards
]


def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    f = FONTS / FONT_FILES[name].split("/")[-1]
    if not f.exists():
        FONTS.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(FONT_URL + FONT_FILES[name], headers={"User-Agent": "accra-flight-pipeline/1.0"})
        with urllib.request.urlopen(req, timeout=60) as r:
            f.write_bytes(r.read())
        print(f"  fetched font {f.name}", file=sys.stderr)
    return ImageFont.truetype(str(f), size)


def load(asset: str, kind: str, mode: str, size: int) -> Image.Image:
    fetch_asset(asset)
    f = glob.glob(str(SRC / asset / f"*_{kind}.jpg"))
    if not f:
        raise FileNotFoundError(f"{asset} {kind}")
    return Image.open(f[0]).convert(mode).resize((size, size), Image.LANCZOS)


def paint_mask(c: np.ndarray, rule: str | None) -> np.ndarray:
    """0..1 where the scan is paint (soft at the edges of chips)"""
    r, g, b = (c[..., k].astype(np.float32) / 255 for k in range(3))
    if rule is None:
        return np.zeros(r.shape, np.float32)
    if rule == "all":
        return np.ones(r.shape, np.float32)
    own, lo, span = {"red": (r - np.maximum(g, b), 0.08, 0.06), "green": (g - np.maximum(r, b) * 0.9, 0.03, 0.06),
                     "blue": (b - np.maximum(r, g) * 0.95, 0.015, 0.04)}[rule]
    # (sharp: a scratch to bare metal is a hair wide and must not take the paint's colour; it is also brighter than
    # any paint here, which is what tells a pink-edged scratch on red paint from the paint)
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    return (np.clip((own - lo) / span, 0, 1) * np.clip((0.62 - lum) / 0.12, 0, 1)).astype(np.float32)


def neutral(c: np.ndarray, m: np.ndarray) -> np.ndarray:
    """the paint taken to a grey of its own shading (mean 0.5 under the mask), the rest as scanned"""
    lum = (0.2126 * c[..., 0] + 0.7152 * c[..., 1] + 0.0722 * c[..., 2]).astype(np.float32) / 255
    w = m > 0.5
    k = 0.5 / max(1e-3, float(lum[w].mean())) if w.any() else 1.0
    grey = np.clip(0.5 + (lum * k - 0.5) * 0.6, 0, 1)[..., None] * 255     # the paint's shading, its range narrowed
    return np.clip(c * (1 - m[..., None]) + grey * m[..., None], 0, 255).astype(np.uint8)


# ------------------------------------------------------------------------------------------- signs
def wear(img: Image.Image, seed: int, amount: float) -> Image.Image:
    """sun-faded, dusty, streaked by rain from the top edge, a little grime at the bottom"""
    rnd = np.random.default_rng(seed)
    a = np.asarray(img, np.float32) / 255
    h, w = a.shape[:2]
    lum = a.mean(axis=2, keepdims=True)
    a = a * (1 - 0.18 * amount) + lum * 0.18 * amount                 # faded
    noise = np.asarray(Image.fromarray((rnd.random((h // 8, w // 8)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255
    a *= (1 - 0.12 * amount * noise[..., None])                       # blotches
    streak = rnd.random(w // 3 + 1).repeat(3)[:w] ** 8
    a *= 1 - 0.1 * amount * (streak[None, :, None] * np.linspace(1, 0, h)[:, None, None] ** 3)
    a = a * (1 - 0.25 * amount * np.linspace(0, 1, h)[:, None, None] ** 6) + np.array([0.55, 0.42, 0.3]) * 0.25 * amount * np.linspace(0, 1, h)[:, None, None] ** 6
    return Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8))


def fit(d: ImageDraw.ImageDraw, text: str, name: str, box_w: int, box_h: int, start: int) -> ImageFont.FreeTypeFont:
    s = start
    while s > 8:
        f = font(name, s)
        l, t, r, b = d.textbbox((0, 0), text, font=f)
        if r - l <= box_w and b - t <= box_h:
            return f
        s -= 2
    return font(name, 8)


def centred(d, text, name, y, box_w, box_h, fill, width=512, start=120, stroke=0, stroke_fill=None, x0=0):
    f = fit(d, text, name, box_w - 2 * stroke, box_h, start)
    l, t, r, b = d.textbbox((0, 0), text, font=f, stroke_width=stroke)
    d.text((x0 + (width - (r - l)) / 2 - l, y + (box_h - (b - t)) / 2 - t), text, font=f, fill=fill, stroke_width=stroke, stroke_fill=stroke_fill)


def board(title, sub, bg, fg, sub_fg, title_font="marker", sub_font="kalam", border=None, seed=0, icon=None) -> Image.Image:
    """a hand-painted shop board, 512 x 256"""
    im = Image.new("RGB", (512, 256), bg)
    d = ImageDraw.Draw(im)
    if border:
        d.rectangle([6, 6, 505, 249], outline=border, width=8)
    if icon == "cross":
        d.rectangle([22, 88, 78, 112], fill=fg); d.rectangle([38, 72, 62, 128], fill=fg)
    if icon == "arrow":
        d.polygon([(440, 140), (490, 158), (440, 176)], fill=fg); d.rectangle([380, 152, 445, 164], fill=fg)
    if icon == "cross":
        centred(d, title, title_font, 22, 400, 130, fg, width=420, x0=90)
    else:
        centred(d, title, title_font, 22, 470, 120 if icon == "arrow" else 130, fg)
    centred(d, sub, sub_font, 178 if icon == "arrow" else 160, 450, 60 if icon == "arrow" else 70, sub_fg)
    return wear(im, seed, 0.8)


def printed(title, sub, bg1, bg2, fg, sub_fg, title_font="anton", seed=0, art=None) -> Image.Image:
    """a printed flex billboard face, 512 x 256: a gradient, the brand, its line, some art"""
    im = Image.new("RGB", (512, 256))
    a = np.linspace(0, 1, 512)[None, :, None]
    im = Image.fromarray((np.array(bg1)[None, None] * (1 - a) + np.array(bg2)[None, None] * a).repeat(256, axis=0).astype(np.uint8))
    d = ImageDraw.Draw(im)
    rnd = random.Random(seed)
    if art == "waves":
        for k in range(5):
            pts = [(x, 200 + 10 * k + 8 * math.sin(x / 40 + k)) for x in range(0, 513, 8)]
            d.line(pts, fill=(255, 255, 255), width=3)
    elif art == "swatches":
        cols = [(214, 40, 40), (247, 176, 30), (40, 150, 70), (30, 90, 170), (120, 50, 150), (240, 240, 230)]
        for k, c in enumerate(cols):
            d.rectangle([20 + k * 80, 196, 90 + k * 80, 240], fill=c)
    elif art == "sun":
        d.ellipse([380, 20, 500, 140], fill=(255, 210, 60))
        for k in range(12):
            ang = k * math.pi / 6
            d.line([(440 + 70 * math.cos(ang), 80 + 70 * math.sin(ang)), (440 + 95 * math.cos(ang), 80 + 95 * math.sin(ang))], fill=(255, 210, 60), width=6)
    elif art == "kente":
        kc = [(240, 190, 30), (30, 120, 60), (200, 30, 40), (20, 20, 20)]
        for k in range(32):
            d.rectangle([k * 16, 210, k * 16 + 16, 256], fill=kc[k % 4])
            if k % 2:
                d.rectangle([k * 16 + 4, 218, k * 16 + 12, 248], fill=kc[(k + 2) % 4])
    elif art == "bottle":
        d.rounded_rectangle([420, 40, 470, 230], 18, fill=(60, 30, 10))
        d.rectangle([435, 10, 455, 50], fill=(60, 30, 10)); d.rectangle([425, 110, 465, 160], fill=(220, 170, 50))
    side = art in ("sun", "bottle")
    centred(d, title, title_font, 18, 350 if side else 480, 140, fg, width=370 if side else 512, start=140)
    centred(d, sub, "bebas", 150, 350 if side else 470, 46, sub_fg, width=370 if side else 512)
    _ = rnd
    return wear(im, seed, 0.35)


def canoe_band(text, seed) -> Image.Image:
    """the painted side of a fishing canoe, 512 x 256: bands of colour, a row of triangles, the canoe's motto"""
    rnd = random.Random(seed)
    pal = [(214, 36, 36), (248, 200, 32), (24, 120, 60), (20, 80, 170), (245, 245, 235), (20, 20, 22)]
    rnd.shuffle(pal)
    im = Image.new("RGB", (512, 256), pal[0])
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 512, 40], fill=pal[1]); d.rectangle([0, 40, 512, 52], fill=pal[5])
    for k in range(17):
        d.polygon([(k * 32, 52), (k * 32 + 16, 84), (k * 32 + 32, 52)], fill=pal[2])
    d.rectangle([0, 200, 512, 214], fill=pal[5]); d.rectangle([0, 214, 512, 256], fill=pal[3])
    for k in range(9):
        cx = 28 + k * 58
        d.regular_polygon((cx, 235, 12), 5, fill=pal[4]) if k % 2 else d.ellipse([cx - 9, 226, cx + 9, 244], fill=pal[1])
    centred(d, text, "bangers", 92, 470, 100, pal[4], start=96, stroke=4, stroke_fill=pal[5])
    return wear(im, seed, 1.0)


SIGNS = [
    # shop boards (hand-painted)
    lambda: board("GOD IS KING ENTERPRISE", "Provisions • Drinks • Toiletries", (250, 214, 40), (190, 20, 30), (20, 50, 140), border=(20, 50, 140), seed=1),
    lambda: board("BLESSED HANDS", "Beauty Salon & Hair Braiding", (240, 120, 170), (255, 255, 255), (60, 20, 60), title_font="brush", seed=2),
    lambda: board("NYAME ADOM", "Spare Parts Dealer • Fitting", (30, 70, 160), (255, 255, 255), (250, 210, 40), title_font="alfa", seed=3),
    lambda: board("SWEET MOTHER CHOP BAR", "Banku • Fufu • Tilapia • Kenkey", (30, 120, 60), (255, 236, 120), (255, 255, 255), seed=4),
    lambda: board("MoCa MOBILE CASH", "Cash In • Cash Out • Airtime", (13, 85, 87), (243, 234, 210), (238, 106, 77), title_font="archivo", border=(243, 234, 210), seed=5),
    lambda: board("VULCANIZER", "Tyre repair • Gas • Puncture", (236, 232, 222), (200, 20, 20), (30, 30, 30), border=(200, 20, 20), seed=6, icon="arrow"),
    lambda: board("AUNTIE ESI WAAKYE", "Every morning from 6am", (240, 120, 30), (255, 255, 255), (60, 20, 0), title_font="brush", seed=7),
    lambda: board("CHEMICAL SELLER", "Licensed • Open 24 hours", (245, 245, 240), (20, 120, 60), (20, 20, 20), title_font="archivo", seed=8, icon="cross"),
    lambda: board("ABEIKU PHONE REPAIRS", "Screens • Batteries • Unlocking", (190, 30, 40), (255, 255, 255), (255, 220, 60), seed=9),
    lambda: board("FRESH COCONUT", "Sweet & cold • 5 cedis", (60, 140, 50), (255, 250, 220), (250, 220, 120), title_font="kalam", seed=10),
    # billboards (printed)
    lambda: printed("VOLTA WATER", "Pure. Cool. Ghanaian.", (20, 90, 170), (80, 180, 230), (255, 255, 255), (230, 245, 255), seed=11, art="waves"),
    lambda: printed("AKWAABA BANK", "Banking for every Ghanaian", (70, 20, 110), (130, 40, 160), (250, 205, 60), (255, 255, 255), seed=12),
    lambda: printed("LABADI PAINTS", "Colour your home", (245, 245, 240), (225, 225, 215), (190, 30, 40), (40, 40, 40), seed=13, art="swatches"),
    lambda: printed("SUNRISE FM 97.3", "The voice of Accra", (230, 90, 20), (250, 150, 30), (255, 255, 255), (60, 20, 0), seed=14, art="sun"),
    lambda: printed("GOLD COAST MALT", "Strength in every bottle", (50, 25, 10), (110, 60, 20), (240, 190, 60), (255, 235, 200), seed=15, art="bottle"),
    lambda: printed("KENTE TELECOM 5G", "Stay connected", (20, 20, 22), (40, 60, 40), (250, 200, 30), (255, 255, 255), seed=16, art="kente"),
    # church, school
    lambda: board("CHRIST VICTORY CHAPEL", "Sunday service 7:00am & 9:30am • All are welcome", (245, 245, 240), (20, 50, 150), (190, 20, 30), title_font="alfa", border=(20, 50, 150), seed=17),
    lambda: board("ST. MARY'S BASIC SCHOOL", "Knowledge is light • Est. 1962", (20, 60, 140), (255, 255, 255), (250, 210, 40), title_font="archivo", border=(250, 210, 40), seed=18),
    # canoes
    lambda: canoe_band("GOD'S TIME IS THE BEST", 19),
    lambda: canoe_band("SEA NEVER DRY", 20),
    lambda: canoe_band("NO KING AS GOD", 21),
    lambda: canoe_band("ONYAME NHYIRA", 22),
]
SIGN_NAMES = ["God is King Enterprise", "Blessed Hands salon", "Nyame Adom spare parts", "Sweet Mother chop bar", "MoCa mobile cash",
              "Vulcanizer", "Auntie Esi waakye", "Chemical seller", "Abeiku phone repairs", "Fresh coconut",
              "Volta Water", "Akwaaba Bank", "Labadi Paints", "Sunrise FM", "Gold Coast Malt", "Kente Telecom",
              "Christ Victory Chapel", "St. Mary's Basic School",
              "God's time is the best", "Sea never dry", "No king as God", "Onyame nhyira"]


def run() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    albedo, normal, orm, layers = [], [], [], []
    half = (SIZE // 2, SIZE // 2)

    def keep(name: str, c: Image.Image, n: Image.Image, o: Image.Image) -> None:
        for lst, img, tag in ((albedo, c, "albedo"), (normal, n, "normal"), (orm, o, "orm")):
            p = WORK / f"props_{name}_{tag}.png"
            img.save(p)
            lst.append(p)
        layers.append(name)

    tint = {}
    for name, asset, rule, _tile in MATERIALS:
        c = np.asarray(load(asset, "Color", "RGB", SIZE))
        m = paint_mask(c, rule)
        if rule:
            # the paint's own colour: the tint the layer has when nothing else is asked for
            w = m > 0.5
            tint[name] = "#%02x%02x%02x" % tuple(int(v) for v in (c[w].mean(axis=0) if w.any() else c.reshape(-1, 3).mean(axis=0)))
            if rule == "red":
                # (the bare steel in its scratches is grey: the scan's is pink with the red round it)
                g = (0.2126 * c[..., 0] + 0.7152 * c[..., 1] + 0.0722 * c[..., 2])[..., None]
                c = np.clip(c * m[..., None] + np.repeat(g, 3, axis=-1) * (1 - m[..., None]), 0, 255).astype(np.uint8)
            c = neutral(c, m)
        n = load(asset, "NormalGL", "RGB", SIZE // 2)
        r = np.asarray(load(asset, "Roughness", "L", SIZE // 2))
        try:
            ao = np.asarray(load(asset, "AmbientOcclusion", "L", SIZE // 2))
        except FileNotFoundError:
            ao = np.full_like(r, 255)
        mm = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize(half, Image.BILINEAR))
        keep(name, Image.fromarray(c), n, Image.fromarray(np.stack([ao, r, mm], axis=-1)))
        print(f"  {name}: {asset}{' (paint ' + tint[name] + ')' if rule else ''}", file=sys.stderr)
    flat_n = Image.new("RGB", half, (128, 128, 255))
    flat_o = Image.new("RGB", half, (255, 150, 0))
    for k in range(0, len(SIGNS), 2):
        sheet = Image.new("RGB", (SIZE, SIZE))
        for j, make in enumerate(SIGNS[k:k + 2]):
            sheet.paste(make().resize((SIZE, SIZE // 2), Image.LANCZOS), (0, j * SIZE // 2))
        keep(f"signs{k // 2}", sheet, flat_n, flat_o)
    print(f"  {len(SIGNS)} sign designs in {math.ceil(len(SIGNS) / 2)} layers", file=sys.stderr)

    sizes = {}
    UASTC = ["-uastc", "-uastc_level", "2"]
    for tag, files, flags in (("albedo", albedo, ["-q", "255", "-srgb"]), ("normal", normal, UASTC + ["-uastc_rdo_l", "3", "-linear", "-normal_map"]),
                              ("orm", orm, ["-q", "220", "-linear"])):
        out = OUT / f"props_{tag}.ktx2"
        subprocess.run([str(BASISU), "-ktx2", "-mipmap", "-tex_type", "2darray", *flags, "-output_file", str(out), *map(str, files)],
                       check=True, stdout=subprocess.DEVNULL)
        sizes[tag] = out.stat().st_size
        print(f"  props_{tag}.ktx2: {sizes[tag] / 1e6:.2f} MB", file=sys.stderr)
    # each layer's mean albedo (sRGB) and AO, roughness, paint: the stand-in where the textures are not loaded (Low)
    means = []
    for a_, o_ in zip(albedo, orm):
        ca = np.asarray(Image.open(a_).convert("RGB"), np.float32).reshape(-1, 3).mean(axis=0)
        co = np.asarray(Image.open(o_).convert("RGB"), np.float32).reshape(-1, 3).mean(axis=0)
        means.append([int(v) for v in (*ca, *co)])
    (OUT / "props.json").write_text(json.dumps({
        "layers": layers, "size": SIZE, "mean": means,
        "tile": {n: t for n, _a, _r, t in MATERIALS},
        "paint": tint,
        "signs": SIGN_NAMES,
        "source": {**{n: f"ambientCG {a} (CC0)" for n, a, _r, _t in MATERIALS},
                   "signs": "this project (open fonts: " + ", ".join(sorted({p.split('/')[-1] for p in FONT_FILES.values()})) + "; SIL OFL / Apache 2.0)"},
        "bytes": sizes,
    }, indent=1))


if __name__ == "__main__":
    run()
