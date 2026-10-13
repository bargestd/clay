"""A screenshot from the game laid over Kobina's reference picture.
  node tools/npc/peopleshots.mjs --face=0 --hair=2 --adult --nocap --aim --dist=5 --fov=6 --side=4.5 ... (prints px/m)
  cd pipeline && uv run python ../tools/npc/fit/ingame.py man|woman <screenshot.jpg> <px per metre x the person's scale x 1.06> [--roll=deg] [--out=name]
The screenshot is brought to the reference's scale, then moved (and its scale trimmed) to where it agrees best with my
own render of the same person in the reference's camera (overlay.py: same model, so the two agree strongly), and the
sheet is written: reference | the game | the two blended | reference's half against the game's | outlines."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
from PIL import Image, ImageDraw
from scipy.signal import fftconvolve
import overlay as ov

HERE = ov.HERE


def grey(a):
    return (np.asarray(a).astype(float) @ np.array([0.3, 0.59, 0.11])) / 255.0


def best_shift(img, tpl, mask, near=None, reach=110):
    """where the masked template lies best in the image (least mean squared difference): its top-left corner, and the
    difference. `near`: where its corner is expected (the camera was aimed at the person's eyes): looked for within `reach`"""
    m = mask.astype(float)
    t = tpl * m
    # sum m (I - T)^2 = sum m I^2 - 2 sum I (m T) + sum m T^2, each a correlation
    a = fftconvolve(img * img, m[::-1, ::-1], mode='valid')
    b = fftconvolve(img, t[::-1, ::-1], mode='valid')
    d = (a - 2 * b + (t * tpl).sum()) / m.sum()
    if near is not None:
        yy, xx = np.mgrid[0:d.shape[0], 0:d.shape[1]]
        d = np.where((np.abs(xx - near[0]) > reach) | (np.abs(yy - near[1]) > reach), 9.0, d)
    y, x = np.unravel_index(np.argmin(d), d.shape)
    return x, y, float(d[y, x])


#: where the eyes are in each reference (the game's camera is aimed at them)
EYES = {'man': (232, 281), 'woman': (195, 279)}


def main():
    name, shot, k_game = sys.argv[1], sys.argv[2], float(sys.argv[3])
    opts = dict(a[2:].split('=') if '=' in a else (a[2:], '1') for a in sys.argv[4:] if a.startswith('--'))
    V = dict(ov.VIEWS[name])
    ref, mine, mm = ov.render(V)
    W, H = ref.size
    game = Image.open(shot).convert('RGB')
    if 'roll' in opts:
        game = game.rotate(float(opts['roll']), Image.BICUBIC)
    # the head's own box in my render: the template
    ys, xs = np.nonzero(mm)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    tpl, mask = grey(mine)[y0:y1, x0:x1], mm[y0:y1, x0:x1]
    best = None
    for s in np.linspace(0.92, 1.08, 9):
        f = V['k'] / k_game * s
        g = game.resize((int(round(game.width * f)), int(round(game.height * f))), Image.LANCZOS)
        if g.width <= tpl.shape[1] or g.height <= tpl.shape[0]:
            continue
        x, y, d = best_shift(grey(g), tpl, mask, (g.width / 2 - (EYES[name][0] - x0), g.height / 2 - (EYES[name][1] - y0)))
        if best is None or d < best[0]:
            best = (d, s, x, y, g)
    d, s, x, y, g = best
    # the game's picture cut so the head lies where the reference's does
    aligned = Image.new('RGB', (W, H), (90, 120, 160))
    aligned.paste(g, (int(x0 - x), int(y0 - y)))
    R, G = np.asarray(ref).astype(float), np.asarray(aligned).astype(float)
    rm = ov.ref_mask(name, ref)
    blend = 0.5 * R + 0.5 * G
    mid = 232 if name == 'man' else V['at'][0]
    split = G.copy(); split[:, :mid] = R[:, :mid]
    go = G.copy(); go[ov.outline(rm)] = (255, 235, 0)
    tiles = [R, G, blend, split, go]
    out = Image.new('RGB', (W * len(tiles), H))
    for i, t in enumerate(tiles):
        out.paste(Image.fromarray(np.clip(t, 0, 255).astype(np.uint8)), (W * i, 0))
    dr = ImageDraw.Draw(out)
    for i, t in enumerate(('reference', 'the game', 'blend', 'ref | game', 'game + ref outline')):
        dr.text((W * i + 6, 4), t, fill=(255, 255, 255))
    f = HERE / (opts.get('out', 'game_' + name) + '.png')
    out.save(f)
    print(f'{name}: scale trim {s:.2f}, mean squared difference to my render {d:.4f} -> {f}')
    PROBES = {'man': {'forehead': (232, 150), 'cheek L': (150, 318), 'cheek R': (300, 318), 'bridge': (228, 300), 'upper lip': (232, 405), 'lower lip': (232, 425), 'chin': (232, 472),
                      'jaw L': (128, 440), 'neck': (240, 545), 'hair': (250, 70), 'brow L': (160, 240), 'under brow L': (160, 262)},
              'woman': {'forehead': (215, 195), 'cheek near': (270, 320), 'cheek far': (140, 320), 'nose tip': (197, 320), 'upper lip': (190, 368), 'lower lip': (190, 386), 'chin': (195, 415),
                        'neck': (230, 460), 'hair': (240, 100)}}.get(name, {})
    print('colours (sRGB), reference | the game:')
    for nm, (px, py) in PROBES.items():
        a, b = R[py - 2:py + 3, px - 2:px + 3].mean((0, 1)), G[py - 2:py + 3, px - 2:px + 3].mean((0, 1))
        print(f'  {nm:14s} {a[0]:4.0f} {a[1]:4.0f} {a[2]:4.0f} | {b[0]:4.0f} {b[1]:4.0f} {b[2]:4.0f}')


if __name__ == '__main__':
    main()
