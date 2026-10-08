"""Labelled grid of screenshots, for comparing variants or milestones side by side.

  uv run --no-project --with pillow python tools/sheet.py out.jpg 3 "a=test-results/variants/cbd-a.jpg" "b=..." ...
  (output file, columns, then label=path pairs; each tile is scaled to 640 px wide)
"""
import sys

from PIL import Image, ImageDraw

out, cols = sys.argv[1], int(sys.argv[2])
items = [a.split("=", 1) for a in sys.argv[3:]]
W = 640
tiles = []
for label, path in items:
    im = Image.open(path)
    t = im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)
    d = ImageDraw.Draw(t)
    d.rectangle([0, 0, 8 + 7 * len(label), 18], fill=(0, 0, 0))
    d.text((4, 3), label, fill=(255, 255, 255))
    tiles.append(t)
rows = (len(tiles) + cols - 1) // cols
H = max(t.height for t in tiles)
sheet = Image.new("RGB", (W * cols, H * rows), (20, 20, 20))
for i, t in enumerate(tiles):
    sheet.paste(t, ((i % cols) * W, (i // cols) * H))
sheet.save(out, quality=88)
print(out, sheet.size)
