"""a reference picture, enlarged, with a labelled grid in its own pixels: for reading landmarks off it
  grid.py man_front x0 y0 x1 y1 times step out.png"""
import sys
from PIL import Image, ImageDraw
from pathlib import Path
REF = str(Path(__file__).resolve().parents[3] / 'docs/screens/citylife/ref') + '/'
name, x0, y0, x1, y1, k, step = sys.argv[1], *[int(v) for v in sys.argv[2:8]]
im = Image.open(REF + name + '.png').convert('RGB').crop((x0, y0, x1, y1))
im = im.resize((im.width * k, im.height * k), Image.LANCZOS)
d = ImageDraw.Draw(im)
for x in range((x0 // step + 1) * step, x1, step):
    d.line([((x - x0) * k, 0), ((x - x0) * k, im.height)], fill=(255, 255, 0) if x % (step * 5) == 0 else (255, 255, 255), width=1)
    d.text(((x - x0) * k + 2, 2), str(x), fill=(255, 255, 0))
for y in range((y0 // step + 1) * step, y1, step):
    d.line([(0, (y - y0) * k), (im.width, (y - y0) * k)], fill=(255, 255, 0) if y % (step * 5) == 0 else (255, 255, 255), width=1)
    d.text((2, (y - y0) * k + 2), str(y), fill=(255, 255, 0))
im.save(sys.argv[8])
print(im.size)
