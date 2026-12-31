"""The plants' pictures for projects that are not the city (the Plants pack, src/player/packs/plants.ts): the game's own atlases with
everything taken out whose source is not cleared for passing on (ATTRIBUTION.md, "Our trees" and "The station's ... bananas"): the
coloured leaves, the orange tree's, the flower heads, the coconut's second bark, the bananas' and plantains' leaves.

    uv run --no-project --with pillow python tools/veg/ownpack.py
    node tools/veg/impbake.mjs --plain --only=3,8,13,18,23,28,38,93,98,103,108,110,111,112,113,114 --out=<dir>   (the far trees')

writes public/veg/own/*.webp; CREDITS.md beside them is written by hand and goes out with every game that has them. Which kinds are offered is src/veg/own.ts READY: keep the two in step."""
import json, os, re
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
VEG, OUT = os.path.join(ROOT, 'public/veg'), os.path.join(ROOT, 'public/veg/own')
os.makedirs(OUT, exist_ok=True)
CELL = 256
# the twig atlas's blocks (tools/veg/treebake.mjs's order: 2 x 2 cells each, eight a row from the bottom left), those kept
KEEP = {0: 'neem', 1: 'almond', 2: 'ceiba', 3: 'flamboyant', 4: 'raintree', 5: 'mango', 7: 'broadleaf', 18: 'ash', 19: 'aspen', 20: 'oak', 21: 'pine',
        22: 'bush1', 23: 'bush2', 24: 'bush3', **{b: 'palms' for b in range(25, 31)}}

def save(im, name, q):
    im.save(os.path.join(OUT, name), 'WEBP', quality=q, alpha_quality=100, method=6, exact=True)
    print(name, im.size, os.path.getsize(os.path.join(OUT, name)) // 1024, 'kB')

for f, empty in (('eden_twigs_col.webp', (0, 0, 0, 0)), ('eden_twigs_nrm.webp', None)):
    a = Image.open(os.path.join(VEG, f)); H = a.height; blank = empty if empty else a.convert('RGBA').getpixel((a.width - 1, 0))
    a = a.convert('RGBA'); out = Image.new('RGBA', a.size, blank)
    for b, kind in KEEP.items():
        x, y = (b % 8) * 2 * CELL, H - (b // 8 + 1) * 2 * CELL
        out.paste(a.crop((x, y, x + 2 * CELL, y + 2 * CELL)), (x, y))
        # (the flowering twig, over the second one: the second twig as it is, so a tree in a flowering tone is a green one)
        if kind != 'palms': out.paste(a.crop((x + CELL, y + CELL, x + 2 * CELL, y + 2 * CELL)), (x + CELL, y))
    save(out, f, 90)
for f in ('eden_bark_col.webp', 'eden_bark_nrm.webp'):
    a = Image.open(os.path.join(VEG, f)); W = a.width
    # (layer 10, the second bark: the coconut's first, layer 8, in its place)
    a.paste(a.crop((0, 8 * W, W, 9 * W)), (0, 10 * W))
    save(a, f, 88)
layers = json.load(open(os.path.join(ROOT, 'tools/veg/shrubtex.json')))['layers']
for f in ('shrub_col.webp', 'shrub_nrm.webp'):
    a = Image.open(os.path.join(VEG, f)).convert('RGBA'); W = a.width
    assert a.height // W == len(layers)
    for i, n in enumerate(layers):
        if n.startswith('ban-'): a.paste((0, 0, 0, 0) if 'col' in f else (128, 128, 0, 255), (0, i * W, W, (i + 1) * W))
    save(a, f, 90)
kinds = re.search(r'SHRUB_KINDS = \[(.*?)\]', open(os.path.join(ROOT, 'src/veg/shrubs.ts')).read(), re.S)[1].replace("'", '').replace('\n', '').split(',')
kinds = [k.strip() for k in kinds if k.strip()]
a = Image.open(os.path.join(VEG, 'shrub_far.webp')).convert('RGBA'); W = a.width
for i, n in enumerate(kinds):
    if n in ('plantain', 'banana'): a.paste((0, 0, 0, 0), (0, 2 * i * W, W, (2 * i + 2) * W))
save(a, 'shrub_far.webp', 90)
