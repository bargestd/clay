"""The bus shelters' adverts (src/render/shelters.ts setAds), from Kobina's pictures (tools/ads/catalogue.json):

  public/textures/shelterads_{512,256}.ktx2   CAMPAIGNS x 6 layers, a campaign's six in shelters.ts SLOT order (the back
                                              panel's face to the road and its rear, the small side's inner and outer,
                                              the large side's inner and outer), each layer the face's picture made to
                                              the face's own shape and stretched to the square (the face's uv spans the
                                              layer: u right, v down as the face is seen), ETC1S. 512 for High and Ultra,
                                              256 below (the shelters are drawn on High and Ultra only)

Each campaign carries the shelters' own posters (tools/ads/shelterposters.mjs: made to the faces' shapes, Kobina 16 Dec
2026 "make new posters for the bus shelters") on the faces to the road and inside, and Kobina's pictures on the others.

A picture close to its face's shape (within FIT) fills it, its edges cropped; one further off is fitted whole inside the
face and the rest of the face is the same picture blurred and darkened behind it, as a printed backlit poster is made up
for a panel of another shape: nothing of a headline is cut off.

  node tools/ads/shelterposters.mjs
  uv run --no-project --with pillow --with numpy python tools/ads/shelters.py
"""
import json, subprocess
from pathlib import Path

from PIL import Image, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / 'pipeline/cache/ads'
OUT = ROOT / 'public/textures'
BASISU = ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu'
TMP = DIR / 'tmp'
TMP.mkdir(exist_ok=True)

# the slots' faces (m, as src/render/shelters.ts builds them: the lightbox less its 0.1 m frame): back panel SPAN - 0.1
# by 1.35, small side DS by 1.75, large side TW - 0.08 by 1.85
SPAN, DS, TW = 1.85 + 1.9, 1.2, 0.54
FACE = [(SPAN - 0.2, 1.25), (SPAN - 0.2, 1.25), (DS - 0.1, 1.65), (DS - 0.1, 1.65), (TW - 0.18, 1.75), (TW - 0.18, 1.75)]
# a picture whose shape is within this ratio of its face's fills it (cropped); further off, fitted whole
FIT = 1.15
CAMPAIGNS = 6
# (keep in step with src/render/ads/stands.ts SHELTER_CAMPAIGNS)

cat = json.loads((ROOT / 'tools/ads/catalogue.json').read_text())['ads']
by_kind = lambda *ks: [a for a in cat if a['kind'] in ks]
boards, posters, narrow = by_kind('billboard'), by_kind('poster'), by_kind('banner', 'portrait')


OWN = ROOT / 'pipeline/cache/ads/shelter'
own = {k: sorted(OWN.glob(f'{k}_*.png'), key=lambda f: int(f.stem.split('_')[1])) for k in ('wide', 'tall', 'strip')}
assert all(own.values()), 'run node tools/ads/shelterposters.mjs first'


def campaign(c):
    """a campaign's six pictures (a catalogue id or a poster file), SLOT order: the back panel's face to the road the
    shelters' own and its rear one of Kobina's billboards, the small side's inner face the shelters' own and its outer
    one of his posters, the narrow large side the shelters' own strip inside and his banner or tall picture outside;
    spread so neighbouring campaigns differ on every face"""
    nb, np_, nn = len(boards), len(posters), len(narrow)
    w, t, s = own['wide'], own['tall'], own['strip']
    return [w[c % len(w)], boards[c % nb]['id'], t[c % len(t)], posters[(c + 5) % np_]['id'], s[c % len(s)], narrow[c % nn]['id']]


def made(im, fw, fh, px):
    """picture `im` made to a face fw x fh (m), as a px x px layer (stretched: the face's uv spans it)"""
    W, H = (px, max(1, round(px * fh / fw))) if fw >= fh else (max(1, round(px * fw / fh)), px)
    fa, pa = fw / fh, im.width / im.height
    def cover(img):
        if img.width / img.height > fa:
            w = round(img.height * fa); x = (img.width - w) // 2; img = img.crop((x, 0, x + w, img.height))
        else:
            h = round(img.width / fa); y = (img.height - h) // 2; img = img.crop((0, y, img.width, y + h))
        return img.resize((W, H), Image.LANCZOS)
    if max(fa, pa) / min(fa, pa) <= FIT:
        out = cover(im)
    else:
        back = cover(im).filter(ImageFilter.GaussianBlur(max(W, H) / 18))
        out = ImageEnhance.Brightness(back).enhance(0.45)
        s = min(W / im.width, H / im.height)
        fg = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
        out.paste(fg, ((W - fg.width) // 2, (H - fg.height) // 2))
    return out.resize((px, px), Image.LANCZOS)


def encode(name, files):
    out = OUT / name
    subprocess.run([str(BASISU), '-ktx2', '-q', '255', '-comp_level', '2', '-srgb', '-mipmap', '-tex_array', *map(str, files),
                    '-output_file', str(out)], check=True, stdout=subprocess.DEVNULL)
    print(f'{name}: {out.stat().st_size // 1024} KB')


src = {a['id']: Image.open(DIR / 'art' / a['file']).convert('RGB') for a in cat}
for px in (512, 256):
    fs = []
    for c in range(CAMPAIGNS):
        for s, a in enumerate(campaign(c)):
            f = TMP / f'shelter{px}_{c}_{s}.png'
            made(src[a] if isinstance(a, str) else Image.open(a).convert('RGB'), *FACE[s], px).save(f)
            fs.append(f)
    encode(f'shelterads_{px}.ktx2', fs)
for c in range(CAMPAIGNS):
    print(c, ', '.join(a if isinstance(a, str) else a.stem for a in campaign(c)))
