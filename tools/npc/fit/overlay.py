"""My model laid over Kobina's reference picture, in the reference's own pixels.
  cd pipeline && uv run python ../tools/npc/fit/overlay.py man|woman|side [--zoom=x0,y0,x1,y1] [--fine] [--level=0] [--out=name]
Renders the person with the camera of the reference (orthographic; yaw, pitch, roll and scale per reference, below),
and writes one sheet: reference | mine | the two blended half and half | reference's left half against my right half |
the outlines of both (reference yellow, mine cyan) on the blend. Prints the head's outline row by row in millimetres
for both, so a difference is a number."""
import sys, time, pickle
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from people import tube, preview, look, head, faces, hair, build, rig, body

ROOT = Path(__file__).resolve().parents[3]
REF = ROOT / 'docs/screens/citylife/ref'               # Kobina's reference pictures (13 Oct 2026)
HERE = ROOT / 'docs/screens/citylife/ref-fit'          # where the sheets go
CACHE = ROOT / 'pipeline/cache/npc'                    # the faces' forms (shared with the packer) and the bodies
HERE.mkdir(parents=True, exist_ok=True)

# a reference's camera: the model point `anchor` lies at pixel `at`; `k` pixels a metre; the camera's yaw, pitch, roll
VIEWS = {
    'man': dict(file='man_front.png', female=False, cell=0, style='fade', yaw=4.5, pitch=0.0, roll=0.0, k=2012.0, anchor=(0, 1.7525, 0), at=(246.5, 33), sun=(-0.42, 0.50, 0.76),
                variant='m_tee', skin=(0.235, 0.080, 0.038), look={'top': (0.80, 0.80, 0.80)}),
    'woman': dict(file='woman_front.png', female=True, cell=8, style='puff', yaw=15.0, pitch=-4.0, roll=-2.5, k=1490.0, anchor=(0, 1.633, 0.078), at=(195, 279), sun=(-0.30, 0.55, 0.78),
                  variant='f_kaba', skin=(0.20, 0.068, 0.030), look={'top': (0.78, 0.55, 0.06)}),
    'side': dict(file='woman_side.png', female=True, cell=8, style='puff', yaw=90.0, pitch=0.0, roll=7.0, k=1158.0, anchor=(0, 1.715, 0.090), at=(152, 146), sun=(-0.6, 0.6, 0.5),
                 variant='f_kaba', skin=(0.21, 0.098, 0.054), look={'top': (0.78, 0.55, 0.06)}),
}


def camera(yaw, pitch, roll):
    c = preview.view(yaw, pitch)
    r = np.radians(roll)
    right, up = c[0] * np.cos(r) + c[1] * np.sin(r), -c[0] * np.sin(r) + c[1] * np.cos(r)
    return np.stack([right, up, c[2]])


def body_mesh(variant: str):
    """the person without head and hair (these change while a face is fitted; the body does not): made once"""
    f = CACHE / f'body_{variant}.pkl'
    if f.exists():
        return pickle.loads(f.read_bytes())
    v = next(v for v in build.VARIANTS if v['name'] == variant)
    p = build.Person(v)
    ms = []
    for t, both in p.parts:
        if t.name == 'head' or t.name.startswith('hair_') or t.name == 'band' or t.levels == (2,) or t.name.startswith('far_'):
            continue
        m = t.mesh(0)
        if m is None:
            continue
        ms.append(m)
        if both:
            ms.append(tube.mirror(m, body.SWAP))
    m = tube.join(ms)
    f.write_bytes(pickle.dumps(m))
    return m


def person(V, level=0, fine=False):
    female = V['female']
    h = head.head_tube(female)
    if fine:
        import copy
        h = copy.copy(h); h.theta = None; h.sides = (240, 0, 0); h.rings = (200, 0, 0); h.keys = ((), (), ()); h.gap = 0.0
    parts = [h.mesh(0 if fine else level)]
    st = next(s for s in build.styles(female) if s[0] == V['style'])
    for p in st[2]:
        ts = [hair.band(female, 1)] if p == 'band' else [hair.rimmed('wrap', female, 1, rig.TOP)] if p == 'wrap' else hair.puff(female, 1) if p == 'puff' else [hair.volume(p, female, 1)]
        for t in ts:
            m = t.mesh(level)
            if m is not None:
                parts.append(m)
    b = body_mesh(V['variant'])
    # the body's own optional parts: sandals off, the closed shoe on, jewels on, no cap, bag or glasses
    want = rig.O_CLOSED | (rig.O_JEWEL if female else 0)
    vis = (b['opt'].astype(int) & ~want) == 0
    b = dict(b); b['tri'] = b['tri'][vis[b['tri']].all(1)]
    m = tube.join(parts + [b])
    skin = np.isin(m['reg'], (rig.SKIN, rig.FACE))
    m['shade'] = np.where(skin, m['shade'] * (1.0 - 0.9 * head.chin_shadow(m['p'], female)), m['shade'])
    return m, st[1]


BIG = {}


def render(V, ss=2, level=0, fine=False, cells=None):
    ref = Image.open(REF / V['file']).convert('RGB')
    W, H = ref.size
    cam = camera(V['yaw'], V['pitch'], V['roll'])
    k = V['k'] * ss
    ax, ay = V['at'][0] * ss, V['at'][1] * ss
    c = np.asarray(V['anchor'], float) - cam[0] * ((ax - W * ss / 2) / k) - cam[1] * ((H * ss / 2 - ay) / k)
    m, crop = person(V, level, fine)
    g = preview.raster(m, cam, c, H * ss / k, (W * ss, H * ss))
    sheet = faces.sheet(CACHE, only=[V['cell']])
    L = dict(V['look']); L.update(skin=V['skin'], face=V['cell'], crop=crop)
    a, r = look.albedo(g, L, sheet)
    img = preview.to_srgb(preview.light(g, a, r, bg=(0.35, 0.55, 0.85), sun=np.asarray(V['sun']) @ cam))      # (the sun is given in the camera's frame)
    BIG['mine'] = Image.fromarray(np.round(img * 255).astype(np.uint8))
    BIG['ref'] = ref.resize((W * ss, H * ss), Image.LANCZOS)
    mine = BIG['mine'].resize((W, H), Image.LANCZOS)
    headm = g['hit'] & np.isin(g['reg'], (rig.FACE, rig.SKIN, rig.HAIR, rig.WHITE, rig.GOLD)) & (g['rest'][..., 1] > 1.40)
    headm = np.asarray(Image.fromarray((headm * 255).astype(np.uint8)).resize((W, H), Image.BILINEAR)) > 127
    return ref, mine, headm


def ref_mask(name, ref):
    """the reference's head (skin and hair) against its background and clothes"""
    a = np.asarray(ref).astype(np.int32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(-1), a.min(-1)
    if name == 'man':
        bg = (b > r + 6) | ((g > r + 12) & (g > b)) | ((mn > 150) & (mx - mn < 60))
    elif name == 'woman':
        bg = ((g > r + 10) & (g > b + 10)) | ((r > 150) & (g > 120) & (b < 130) & (r - b > 70))          # green, and the yellow dress
        bg &= ~((mx < 70))
    else:
        bg = (b > r + 25) & (b > 90)
        bg |= (r > 150) & (g > 120) & (r - b > 70)
    m = ~bg
    m = ndi.binary_opening(m, iterations=2)
    lab, n = ndi.label(m)
    if n > 1:
        sizes = ndi.sum(m, lab, range(1, n + 1))
        m = lab == (1 + int(np.argmax(sizes)))
    return ndi.binary_fill_holes(m)


def outline(mask):
    return mask & ~ndi.binary_erosion(mask, iterations=1)


def main():
    name = sys.argv[1]
    opts = dict(a[2:].split('=') if '=' in a else (a[2:], '1') for a in sys.argv[2:] if a.startswith('--'))
    V = dict(VIEWS[name])
    for key in ('yaw', 'pitch', 'roll', 'k'):
        if key in opts: V[key] = float(opts[key])
    if 'cell' in opts: V['cell'] = int(opts['cell'])
    t0 = time.time()
    ref, mine, mm = render(V, level=int(opts.get('level', 0)), fine='fine' in opts)
    W, H = ref.size
    rm = ref_mask(name, ref)
    R, M = np.asarray(ref).astype(float), np.asarray(mine).astype(float)
    blend = 0.5 * R + 0.5 * M
    # the reference's half against mine, split down the face's own middle
    mid = int(V.get('mid', V['at'][0] if name != 'man' else 232))
    split = M.copy(); split[:, :mid] = R[:, :mid]
    lines = blend.copy()
    lines[outline(rm)] = (255, 235, 0)
    lines[outline(mm)] = (0, 255, 255)
    # the reference with my outline on it, and mine with the reference's
    ro = R.copy(); ro[outline(mm)] = (0, 255, 255)
    mo = M.copy(); mo[outline(rm)] = (255, 235, 0)
    tiles = [R, M, blend, split, mo, ro]
    out = Image.new('RGB', (W * len(tiles), H))
    for i, t in enumerate(tiles):
        out.paste(Image.fromarray(np.clip(t, 0, 255).astype(np.uint8)), (W * i, 0))
    d = ImageDraw.Draw(out)
    for i, s in enumerate(('reference', 'mine', 'blend', 'ref | mine', 'mine + ref outline', 'ref + my outline')):
        d.text((W * i + 6, 4), s, fill=(255, 255, 255))
    f = HERE / (opts.get('out', 'ov_' + name) + '.png')
    out.save(f)
    if 'zoom' in opts:
        x0, y0, x1, y1 = [int(v) * 2 for v in opts['zoom'].split(',')]
        a, b = BIG['ref'].crop((x0, y0, x1, y1)), BIG['mine'].crop((x0, y0, x1, y1))
        w, h = a.size
        z = Image.new('RGB', (w * 3, h))
        z.paste(a, (0, 0)); z.paste(b, (w, 0)); z.paste(Image.blend(a, b, 0.5), (w * 2, 0))
        z.save(HERE / (opts.get('out', 'ov_' + name) + '_zoom.png'))
    # the outline as numbers: each 20th row, the head's left and right edge in the reference and in mine (mm from the anchor's column)
    k = V['k'] / 1000.0
    print(f'{name}: rows (px) -> left, right edge in mm from x={V["at"][0]}: reference | mine | mine - reference')
    for y in range(20, H, 20):
        a, b = np.nonzero(rm[y])[0], np.nonzero(mm[y])[0]
        if len(a) == 0 and len(b) == 0: continue
        ra = ((a[0] - V['at'][0]) / k, (a[-1] - V['at'][0]) / k) if len(a) else (np.nan, np.nan)
        mb = ((b[0] - V['at'][0]) / k, (b[-1] - V['at'][0]) / k) if len(b) else (np.nan, np.nan)
        print(f'  {y:4d}  {ra[0]:7.1f} {ra[1]:7.1f} | {mb[0]:7.1f} {mb[1]:7.1f} | {mb[0] - ra[0]:6.1f} {mb[1] - ra[1]:6.1f}')
    PROBES = {'man': {'forehead': (232, 150), 'forehead L': (150, 165), 'cheek L': (150, 318), 'cheek R': (300, 318), 'bridge': (228, 300), 'nose tip': (230, 338), 'upper lip': (232, 405),
                      'lower lip': (232, 425), 'chin': (232, 472), 'jaw L': (128, 440), 'neck': (240, 545), 'hair': (250, 70), 'brow L': (160, 240), 'under brow L': (160, 262), 'iris L': (162, 281),
                      'white L': (147, 283), 'far side': (385, 300)},
              'woman': {'forehead': (215, 195), 'cheek near': (270, 320), 'cheek far': (140, 320), 'nose tip': (197, 320), 'upper lip': (190, 368), 'lower lip': (190, 386), 'chin': (195, 415),
                        'neck': (230, 460), 'hair': (240, 100), 'brow': (245, 242), 'iris': (240, 277)}}.get(name, {})
    print('colours (sRGB), reference | mine:')
    for nm, (px, py) in PROBES.items():
        a, b = R[py - 2:py + 3, px - 2:px + 3].mean((0, 1)), M[py - 2:py + 3, px - 2:px + 3].mean((0, 1))
        print(f'  {nm:14s} {a[0]:4.0f} {a[1]:4.0f} {a[2]:4.0f} | {b[0]:4.0f} {b[1]:4.0f} {b[2]:4.0f}')
    iou = (rm & mm).sum() / max((rm | mm).sum(), 1)
    print(f'outline overlap (intersection over union): {iou:.3f}   {time.time() - t0:.0f} s   -> {f}')


if __name__ == '__main__':
    main()
