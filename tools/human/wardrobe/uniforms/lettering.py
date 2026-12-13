"""The railway vest's lettering, for the Ghana railway uniform's back print (ghana-railway.json `prints.back`).

The Tema Harbour platform photo (Graphic, 2025: docs/screens/rail/refs/stations/tema-harbour-platform-2025-graphic.jpg)
shows a member of staff from behind in the hi-vis vest: GHANA / RAILWAY / DEVELOPMENT / AUTHORITY in four centred lines
of heavy dark capitals across the upper back, between the braces. Drawn here in Archivo Black (SIL OFL 1.1, the signs'
font: ATTRIBUTION.md), the lines' heights equal and two fifths of a line apart (as the photo's), dark ink on a clear ground; the
uniform importer places it (import.mjs frontPrint, its `width` the block's).

    uv run --no-project --with pillow python tools/human/wardrobe/uniforms/lettering.py
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[4]
FONT = ROOT / "pipeline" / "cache" / "fonts" / "ArchivoBlack-Regular.ttf"
OUT = Path(__file__).resolve().parent / "ghana-railway" / "back.png"
LINES = ["GHANA", "RAILWAY", "DEVELOPMENT", "AUTHORITY"]
#: the ink: a near-black with the green the photo's print has (sRGB)
INK = (24, 34, 26, 255)
#: a line's cap height (px) and the space between lines (of a line)
CAP, GAP = 120, 0.4
#: the clear margin round the block (px), so the sampler's edge never cuts a letter
MARGIN = 16


def main() -> None:
    font = ImageFont.truetype(str(FONT), int(CAP / 0.72))
    # (each line's ink box: its cap height from the font's own metrics, so every line is the same height)
    boxes = [font.getbbox(t) for t in LINES]
    cap = max(b[3] - b[1] for b in boxes)
    width = max(b[2] - b[0] for b in boxes)
    height = len(LINES) * cap + (len(LINES) - 1) * int(GAP * cap)
    im = Image.new("RGBA", (width + 2 * MARGIN, height + 2 * MARGIN), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    y = MARGIN
    for t, b in zip(LINES, boxes):
        w = b[2] - b[0]
        d.text((MARGIN + (width - w) / 2 - b[0], y - b[1]), t, font=font, fill=INK)
        y += cap + int(GAP * cap)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    im.save(OUT)
    print(f"{OUT}: {im.size[0]} x {im.size[1]} px, the block {width / height:.2f} as wide as high")


if __name__ == "__main__":
    main()
