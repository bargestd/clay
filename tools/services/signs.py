"""The workshops' painted signs (src/services/draw.ts): a board of four to one for each row of workshops.json, in the order
places.mjs writes them, painted with the street boards' own brush (pipeline/accra_pipeline/props_textures.py: its fonts, its
wear), the car company's with its real logo (public/brand). 1024 x 256 each, one texture array with a pale roughness in the
fourth channel.
  cd pipeline && PYTHONPATH=. uv run python ../tools/services/signs.py [--png <dir>]     writes src/services/assets/signs.ktx2
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
from accra_pipeline.props_textures import BASISU, centred, wear  # noqa: E402

W, H = 1024, 256
TRADE = {"vulcanizer": ("VULCANIZER", "Tyres • Patching • Wheel balancing"), "spraying": ("AUTO SPRAYING", "Body works • Oven baked • All colours"),
         "wash": ("CAR WASH", "Body • Engine • Carpet • Polish"), "engine": ("ENGINE WORKS", "Overhaul • Gearbox • Diagnosis")}
RED, BLUE, YELLOW, WHITE, BLACK, GREEN = (190, 24, 28), (22, 62, 150), (250, 208, 40), (246, 244, 236), (22, 22, 24), (20, 110, 58)
# ground, title, trade, line, title's font, the border
LOOKS = {
    "vulcanizer": [(YELLOW, RED, BLACK, BLUE, "marker", RED), (WHITE, BLUE, RED, BLACK, "brush", BLUE), (RED, WHITE, YELLOW, WHITE, "alfa", WHITE)],
    "spraying": [(WHITE, RED, BLUE, BLACK, "bangers", None), ((24, 92, 168), WHITE, YELLOW, WHITE, "archivo", YELLOW), ((252, 250, 244), GREEN, RED, BLACK, "alfa", GREEN)],
    "wash": [((32, 122, 196), WHITE, YELLOW, WHITE, "bangers", WHITE), (WHITE, (16, 110, 190), RED, BLUE, "marker", (16, 110, 190)), ((244, 250, 252), BLUE, GREEN, BLACK, "brush", GREEN)],
    "engine": [(BLACK, YELLOW, WHITE, YELLOW, "anton", YELLOW), (GREEN, WHITE, YELLOW, WHITE, "marker", YELLOW), ((236, 232, 220), BLACK, RED, BLUE, "alfa", BLACK)],
}


def art(d, kind, x, y, c, c2):
    """a small picture at the board's end, as sign painters put one: a tyre, a spray of paint, drops, a cog"""
    import math
    if kind == "vulcanizer":
        d.ellipse([x - 70, y - 70, x + 70, y + 70], fill=(24, 24, 26)); d.ellipse([x - 40, y - 40, x + 40, y + 40], fill=(205, 207, 210)); d.ellipse([x - 12, y - 12, x + 12, y + 12], fill=(60, 60, 64))
        for k in range(5):
            a = k * math.tau / 5; d.ellipse([x + 26 * math.cos(a) - 5, y + 26 * math.sin(a) - 5, x + 26 * math.cos(a) + 5, y + 26 * math.sin(a) + 5], fill=(60, 60, 64))
    elif kind == "spraying":
        for k, q in enumerate([RED, YELLOW, GREEN, BLUE]):
            d.polygon([(x + 62, y - 6), (x - 74, y - 72 + k * 36), (x - 74, y - 38 + k * 36)], fill=q)
        d.rectangle([x + 44, y - 18, x + 84, y + 10], fill=(70, 72, 76)); d.polygon([(x + 62, y + 8), (x + 84, y + 8), (x + 92, y + 64), (x + 70, y + 64)], fill=(70, 72, 76))
    elif kind == "wash":
        for dx, dy, r in [(-34, 18, 30), (22, -6, 38), (52, 48, 20), (-22, -48, 18)]:
            d.ellipse([x + dx - r, y + dy - r, x + dx + r, y + dy + r], fill=(206, 234, 250), outline=(90, 160, 210), width=4); d.ellipse([x + dx - r * 0.5, y + dy - r * 0.6, x + dx - r * 0.1, y + dy - r * 0.2], fill=(255, 255, 255))
    else:
        pts = []
        for k in range(20):
            for r, o in ((70, -0.07), (70, 0.07)) if k % 2 == 0 else ((50, -0.07), (50, 0.07)):
                a = k * math.tau / 20 + o; pts.append((x + r * math.cos(a), y + r * math.sin(a)))
        d.polygon(pts, fill=c); d.ellipse([x - 24, y - 24, x + 24, y + 24], fill=c2)


def sign(w, k, seed) -> Image.Image:
    kind, title = w["kind"], w["title"].upper()
    trade, line = TRADE[kind]
    if w["title"] == "Ahenfie Motors":
        # the company's own board: its white logo on its dark ground, printed, not painted
        im = Image.new("RGB", (W, H), (16, 20, 28)); d = ImageDraw.Draw(im)
        logo = Image.open(ROOT / "public/brand/ahenfie-motors-white.png").convert("RGBA"); logo = logo.crop(logo.getbbox())
        s = min(430 / logo.width, 190 / logo.height); logo = logo.resize((round(logo.width * s), round(logo.height * s)), Image.LANCZOS)
        im.paste(logo, (40 + (430 - logo.width) // 2, (H - logo.height) // 2), logo)
        d.rectangle([506, 40, 510, 216], fill=(214, 168, 60))
        centred(d, trade, "archivo", 44, 450, 100, (250, 250, 248), width=500, x0=520)
        centred(d, line, "kalam", 150, 450, 56, (214, 168, 60), width=500, x0=520)
        return wear(im, seed, 0.3)
    bg, fg, tr, ln, face, edge = LOOKS[kind][k % 3]
    im = Image.new("RGB", (W, H), bg); d = ImageDraw.Draw(im)
    if edge:
        d.rectangle([8, 8, W - 9, H - 9], outline=edge, width=9)
    left = k % 2 == 0
    art(d, kind, 116 if left else W - 116, 128, fg if kind == "engine" else tr, bg)
    x0, width = (210, W - 236) if left else (26, W - 236)
    centred(d, title, face, 24, width - 30, 92, fg, width=width, x0=x0)
    centred(d, trade, "archivo" if face != "archivo" else "anton", 122, width - 60, 66, tr, width=width, x0=x0)
    centred(d, line, "kalam", 190, width - 60, 46, ln, width=width, x0=x0)
    return wear(im, seed, 0.8)


def main(args):
    rows = json.loads((Path(__file__).parent / "workshops.json").read_text())
    seen = {}
    out = ROOT / "src/services/assets/signs.ktx2"; out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as t:
        files = []
        for i, w in enumerate(rows):
            k = seen.get(w["kind"], 0); seen[w["kind"]] = k + (w["title"] != "Ahenfie Motors")
            im = sign(w, k, 40 + i).convert("RGBA"); im.putalpha(Image.new("L", im.size, 200 if w["title"] != "Ahenfie Motors" else 120))
            f = Path(t) / f"{i:02d}.png"; im.save(f); files.append(f)
            if "--png" in args:
                d = Path(args[args.index("--png") + 1]); d.mkdir(parents=True, exist_ok=True); im.convert("RGB").save(d / f"{i:02d}_{w['id']}.png")
        subprocess.run([str(BASISU), "-ktx2", "-mipmap", "-tex_type", "2darray", "-q", "190", "-comp_level", "2", "-output_file", str(out), *map(str, files)], check=True, stdout=subprocess.DEVNULL)
    print(f"{out}: {out.stat().st_size / 1e3:.0f} KB, {len(rows)} signs")


if __name__ == "__main__":
    main(sys.argv[1:])
