"""Pictures side by side, each with a label under it: strip.py <out.png> <in.png>... [--labels=a,b,c]
[--cols=N --thumb=W]: a grid N wide, each picture W pixels wide (a contact sheet)"""
from __future__ import annotations

import sys

from PIL import Image, ImageDraw, ImageFont


def main() -> None:
    opt = lambda k: next((a[len(k) + 3:] for a in sys.argv[1:] if a.startswith(f"--{k}=")), None)  # noqa: E731
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    labels = (opt("labels") or "").split(",") if opt("labels") else []
    out, ins = args[0], [Image.open(p).convert("RGB") for p in args[1:]]
    if opt("thumb"):
        tw = int(opt("thumb"))
        ins = [im.resize((tw, round(im.size[1] * tw / im.size[0])), Image.LANCZOS) for im in ins]
    cols = int(opt("cols") or len(ins))
    rows = (len(ins) + cols - 1) // cols
    w, h = ins[0].size
    sheet = Image.new("RGB", (w * cols, (h + 22) * rows), (246, 244, 240))
    d = ImageDraw.Draw(sheet)
    for i, im in enumerate(ins):
        x, y = (i % cols) * w, (i // cols) * (h + 22)
        sheet.paste(im, (x, y))
        if i < len(labels):
            d.text((x + 8, y + h + 5), labels[i], fill=(30, 30, 30), font=ImageFont.load_default())
    sheet.save(out, optimize=True)


if __name__ == "__main__":
    main()
