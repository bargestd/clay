# A contact sheet of rendered pictures: python3 sheet.py <dir> '<glob>' <out.png>
import sys, glob, os
from PIL import Image, ImageDraw
d, pat, out = sys.argv[1], sys.argv[2], sys.argv[3]
fs = sorted(glob.glob(os.path.join(d, pat)))
cols = 6; w, h = 320, 200
rows = (len(fs) + cols - 1) // cols
im = Image.new('RGB', (cols * w, rows * h), 'white')
dr = ImageDraw.Draw(im)
for i, f in enumerate(fs):
    t = Image.open(f).convert('RGB').resize((w, h))
    im.paste(t, ((i % cols) * w, (i // cols) * h))
    dr.text(((i % cols) * w + 6, (i // cols) * h + 4), os.path.basename(f)[:-4], fill='black')
im.save(out)
