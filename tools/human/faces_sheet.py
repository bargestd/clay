"""The 16 faces' proposal sheet (tools/human/faces_migration.mjs): their pictures four by four, each with its slot,
its sex, how near the sculpt came, and what waits for later phases.

    node tools/py.mjs tools/human/faces_sheet.py <folder with proposal.json and face-NN.png>
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

CELL = 300
LABEL = 64
PAD = 12
BG = (24, 21, 19)
INK = (236, 230, 222)
MUTED = (160, 150, 140)


def font(size: int) -> ImageFont.ImageFont:
    for name in ["/System/Library/Fonts/SFNS.ttf", "/System/Library/Fonts/Helvetica.ttc", "/Library/Fonts/Arial.ttf"]:
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def main() -> None:
    folder = Path(sys.argv[1])
    p = json.loads((folder / "proposal.json").read_text())
    head = 70
    w = 4 * CELL + 5 * PAD
    h = head + 4 * (CELL + LABEL) + 5 * PAD
    sheet = Image.new("RGB", (w, h), BG)
    d = ImageDraw.Draw(sheet)
    d.text((PAD, 14), "Clay's 16 faces on Adam: a proposal (nothing kept without Kobina's word)", fill=INK, font=font(22))
    d.text((PAD, 44), "Eyes, brows and lips as landmark offsets; iris tone; lashes. Brow thickness and beards wait for Clay's hair system (Phase 8); lip tint and liner for Phase 7.", fill=MUTED, font=font(13))
    for f in p["faces"]:
        k = f["slot"]
        x = PAD + (k % 4) * (CELL + PAD)
        y = head + PAD + (k // 4) * (CELL + LABEL + PAD)
        im = Image.open(folder / f["picture"]).convert("RGB").resize((CELL, CELL), Image.LANCZOS)
        sheet.paste(im, (x, y))
        m = f["mapped"]
        d.text((x, y + CELL + 6), f"{k:02d} · {f['sex']} · {m['sculpt']} landmarks · miss {m['sculptMissMm']:.2f} mm", fill=INK, font=font(13))
        waits = ", ".join(str(w["field"]) + (f" {w['value']}" if not isinstance(w["value"], bool) else "") for w in f["waits"]) or "nothing waits"
        d.text((x, y + CELL + 26), f"waits: {waits}"[:52], fill=MUTED, font=font(12))
        d.text((x, y + CELL + 44), f"lashes {m['eyelashes'][-2:]} · identity {m['identityD']:.2f}" + (" · pushed" if m["pushed"] else ""), fill=MUTED, font=font(12))
    sheet.save(folder / "sheet.png", optimize=True)
    print(f"{folder / 'sheet.png'}: {w} x {h}")


if __name__ == "__main__":
    main()
