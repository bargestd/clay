"""Side-by-side contact sheet of two screenshot sets (e.g. this milestone vs the previous one).

  uv run --no-project --with pillow python tools/contact_sheet.py M1 M0 "M1,M0"
  -> docs/screens/M1-contact-sheet.jpg (14 bookmarks x [A overview, B overview, A low, B low])
"""
import glob
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

a, b = sys.argv[1], sys.argv[2]
la, lb = (sys.argv[3].split(",") if len(sys.argv) > 3 else [a, b])
root = os.path.join(os.path.dirname(__file__), "..")
bms = json.load(open(os.path.join(root, "public/data/v1/bookmarks.json")))
TW, TH, PAD, HEAD = 400, 225, 6, 22
cols = [(a, "overview", f"{la} · 600 m"), (b, "overview", f"{lb} · 600 m"), (a, "low", f"{la} · low pass"), (b, "low", f"{lb} · low pass")]
W = len(cols) * (TW + PAD) + PAD
H = 40 + len(bms) * (TH + HEAD + PAD) + PAD
sheet = Image.new("RGB", (W, H), (24, 28, 36))
d = ImageDraw.Draw(sheet)
try:
    font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 15)
    big = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 18)
except OSError:
    font = big = ImageFont.load_default()
d.text((PAD, 10), f"Accra Flight · {la} vs {lb}, same camera poses (docs/screens/{a}, docs/screens/{b})", fill=(235, 235, 235), font=big)
for i, bm in enumerate(bms):
    y = 40 + i * (TH + HEAD + PAD)
    for c, (folder, view, label) in enumerate(cols):
        x = PAD + c * (TW + PAD)
        if c == 0:
            d.text((x, y + 2), f"{i + 1}. {bm['name']}", fill=(255, 179, 122), font=font)
        elif i == 0:
            d.text((x, y + 2), label, fill=(170, 180, 195), font=font)
        f = glob.glob(os.path.join(root, f"docs/screens/{folder}/*-{bm['id']}-{view}.jpg"))
        if f:
            sheet.paste(Image.open(f[0]).convert("RGB").resize((TW, TH), Image.LANCZOS), (x, y + HEAD))
out = os.path.join(root, f"docs/screens/{a}-contact-sheet.jpg")
sheet.save(out, quality=82)
print(os.path.relpath(out, root), sheet.size)
