"""The real bottles in the shelves' printed picture (22 Dec 2026).

The provision shelves' picture (goods.py) has drawn bottles in fourteen of its cells. Close by, those cells stand open and hold the
game's own bottles (stock.BOTTLES; tools/trade/drinks/make.py); the picture is what is seen past their reach, and in the rooms behind
the buildings' shop fronts (Quality.shopRoom). So the drinks' page photographs the same bottles in the same cells, straight on, before
the shelf's own wall, with no tone curve; their colour against the wall's is what is printed.

  PAGE='<a lock>' BOTTLES_URL=<server> uv run --no-project --with numpy --with pillow python tools/trade/shops/real.py [shoot] [lay]
        shoot: -> pipeline/cache/trade/shops/src/real/{cells,world}{0,1}.png
        lay:   -> pipeline/cache/trade/shops/src/shots/provisions{0,1}-real.npz, laid over the shots by pictures.py
"""
import json
import math
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import stock  # noqa: E402

ROOT = HERE.parents[2]
SRC = ROOT / 'pipeline/cache/trade/shops/src'
OUT, SHOTS = SRC / 'real', SRC / 'shots'
DRINKS = {d['id']: d for d in json.loads((ROOT / 'src/render/tradeBottles.json').read_text())['drinks']}
LISTS = json.loads((ROOT / 'pipeline/cache/trade/drinks/sets.json').read_text())['lists']
W, H, ROWS, BOARD, BACK = stock.SHELF_W, stock.SHELF_H, stock.SHELF_ROWS, stock.SHELF_BOARD, .30
PX, PY = 1024, 2048                               # (the shots' size: the shelf's front, 1.2 by 2.4 m)
CW, CH = W / 4, H / ROWS
LOOK = {'shelf-provisions': ('#cfd6cf', '#b9a88c'), 'shelf-provisions-b': ('#c9c2b0', '#d9d6cc')}       # wall, board (goods.py)
DIM, BRIGHT = .5, 1.5                             # (the exposures: the normals kept under 1, the bottles over the whole range)
FAR, MID = 11.5, .06                              # the eye's distance (the page allows 12 m), and how deep the front bottles' middles stand: true to size there


def lin(hexa):
    c = np.array([int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
    return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def places(k):
    """[drink, x, y, z, yaw] of every bottle: as make.shop_shelves lays them"""
    g, at = np.random.default_rng(80 + k), []
    for (r, c), (what, nx, nz) in list(stock.BOTTLES.values())[k].items():
        ids = LISTS.get(what, [what])
        w = max(DRINKS[i]['w'] for i in ids)
        step = (CW - w - .008) / max(1, nx - 1)
        pick = ids[int(g.integers(len(ids)))]
        for i in range(nx):
            if i % 2 == 0:
                pick = ids[(ids.index(pick) + 1) % len(ids)]
            x = (c - 1.5) * CW + (i - (nx - 1) / 2) * step
            for j in range(nz):
                at.append([pick, round(-x + g.normal(0, .0012), 4), round(H - (r + 1) * CH + BOARD, 4), round(.026 + w / 2 + j * (w + .006) + g.uniform(-.003, .003), 4), round(g.normal(0, .07), 3)])
    return at


def shoot():
    OUT.mkdir(parents=True, exist_ok=True)
    fov = math.degrees(2 * math.atan(H / 2 / (FAR + MID)))
    for bug, tag in (('polar', 'cells'), ('world', 'world')):       # (through a polariser: a shop has no bright beach to mirror)
        views = []
        for k, (wall, board) in enumerate(LOOK.values()):
            (OUT / f'{tag}{k}.png').unlink(missing_ok=True)
            c = {'at': places(k), 'wall': '#000000' if tag == 'world' else wall, 'board': '#000000' if tag == 'world' else board, 'boards': [round(H - (r + 1) * CH + BOARD, 4) for r in range(ROWS)], 'w': W, 'h': H, 'back': BACK, 'light': DIM if tag == 'world' else BRIGHT}
            st = {'set': 'cells', 'light': 'shade', 'fill': .97, 'cold': 0, 'turn': 0, 'open': False, 'cells': c}
            views.append(f"{tag}{k}.png|{json.dumps(st, separators=(',', ':'))}|cam 0,{40 + H / 2},{-FAR}|to 0,{40 + H / 2},0|{fov:.4f}")
        subprocess.run([*os.environ.get('PAGE', '').split(), 'node', 'tools/trade/bottles/shots.mjs', str(OUT), f'q=high&ui=0&light=shade&bug={bug}', ';'.join(views), str(PX), str(PY), '2'], cwd=ROOT)
        for k in range(len(LOOK)):                  # (the page's exit code counts its warnings too)
            if not (OUT / f'{tag}{k}.png').exists():
                raise SystemExit(f'no {tag}{k}.png')


def picture(name):
    c = np.asarray(Image.open(OUT / name).convert('RGB')).astype(np.float32) / 255
    if c.shape[:2] != (PY, PX):
        raise SystemExit(f'{name}: {c.shape}')
    return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def soft(a, px):
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(px))
    return np.asarray(im).astype(np.float32) / 255


def lay():
    y, x = np.mgrid[0:PY, 0:PX]
    X, Y = W / 2 - (x + .5) / PX * W, H - (y + .5) / PY * H                       # (the picture's left is +x)
    for k, (cells, (wall, _)) in enumerate(zip(stock.BOTTLES.values(), LOOK.values())):
        shot, world = picture(f'cells{k}.png'), picture(f'world{k}.png') / DIM
        z = {n: v.astype(np.float32) for n, v in np.load(SHOTS / f'provisions{k}.npz').items()}
        there = world.max(-1) > .2                                                # (a normal's largest part, against the black wall's shine)
        n = world * 2 - 1
        n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
        alb, nrm, mat, pos = (z[n_].copy() for n_ in ('alb', 'nrm', 'mat', 'pos'))
        dark = 1 - .42 * soft(there, 9) * ~there                                   # (the wall close behind a bottle)
        mask = np.zeros((PY, PX), bool)
        edge = soft(there, 1.2)[..., None] > .02                                    # (their own pixels and those their edges run into)
        bare = z['pos'][..., 0] > .27 * np.maximum(z['pos'][..., 1], 1e-3)          # (the picture's own wall: how its shade falls from the board above)
        for (r, c) in cells:
            y0, y1, x0, x1 = round(r * PY / ROWS), round((r + 1) * PY / ROWS - BOARD / H * PY), c * PX // 4, (c + 1) * PX // 4
            here = np.zeros_like(mask)
            here[y0:y1, x0:x1] = True
            w = here & ~there & (soft(there, 5) < .02)
            light = np.median(shot[w], 0) / lin(wall)
            print(f'provisions{k} {(r, c)}: {there[here].mean():.2f} covered, the wall\'s light {np.round(light, 3)}, brightest {shot[here].max():.2f}')
            alb[here] = np.where(edge, np.clip(shot / light, 0, 1.06), lin(wall))[here]
            fall = np.array([np.median(z['mat'][j][bare[j], 2]) if bare[j].sum() > 20 else np.nan for j in range(y0, y1)])
            fall = np.interp(np.arange(len(fall)), np.nonzero(~np.isnan(fall))[0], fall[~np.isnan(fall)]) if (~np.isnan(fall)).any() else np.full(len(fall), .8)
            shade = np.repeat(fall[:, None], x1 - x0, 1) * dark[y0:y1, x0:x1]
            # (at the cell's sides its shade runs into the wall's beside it)
            for col, step in ((x0 - 3, 1), (x1 + 2, -1)):
                if not 0 < col < PX or (r, col * 4 // PX) in cells:
                    continue
                on = bare[y0:y1, col - 2:col + 3].all(1)
                if on.sum() < 12:
                    continue
                next_ = np.interp(np.arange(y1 - y0), np.nonzero(on)[0], z['mat'][y0:y1, col - 2:col + 3, 2].mean(1)[on])
                next_ = np.convolve(np.pad(next_, 7, 'edge'), np.ones(15) / 15, 'valid')
                t = np.clip(np.arange(x1 - x0) / 70, 0, 1)[::step]
                t = (t * t * (3 - 2 * t))[None]
                near = np.interp(np.arange(y1 - y0), [np.nonzero(on)[0][0] - 1, np.nonzero(on)[0][0], np.nonzero(on)[0][-1], np.nonzero(on)[0][-1] + 25], [1, 1, 1, 0])[:, None]
                shade *= 1 + (1 - t) * near * (next_[:, None] / np.maximum(fall[:, None], .05) - 1)
            for ax in (0, 1):                                                     # (no line where a neighbour's goods end)
                k_ = np.exp(-(np.arange(-14, 15) / 6) ** 2 / 2)
                shade = np.apply_along_axis(lambda v: np.convolve(np.pad(v, 14, 'edge'), k_ / k_.sum(), 'valid'), ax, shade)
            shade[there[y0:y1, x0:x1]] = .96
            mat[y0:y1, x0:x1] = np.stack([np.where(there[y0:y1, x0:x1], .42, .8), np.zeros_like(shade), shade], -1)
            # (goods.py's own coding: x right, y into the shelf, z up, halved about a half)
            nw = np.stack([-n[..., 0], n[..., 2], n[..., 1]], -1)
            nrm[y0:y1, x0:x1] = np.where(there[y0:y1, x0:x1, None], nw[y0:y1, x0:x1], [0, -1, 0]) * .5 + .5
            mask |= here
        # how deep each bottle's front is: the front row's, its half width at every height
        deep = np.full((PY, PX), .30, np.float32)
        for (id_, bx, by, bz, _) in sorted(places(k), key=lambda p: -p[3]):
            d = DRINKS[id_]
            on = there & (abs(X - bx) < d['w'] / 2 + .002) & (Y > by - .004) & (Y < by + d['h'] + .012)
            for j in np.nonzero(on.any(1))[0]:
                i = np.nonzero(on[j])[0]
                hw = max(abs(X[j, i] - bx).max(), .004)
                deep[j, i] = np.clip(bz - hw * d['d'] / d['w'] * np.sqrt(np.clip(1 - ((X[j, i] - bx) / hw) ** 2, 0, 1)), .004, .29)
        pos[mask] = np.stack([deep, np.ones_like(deep), np.zeros_like(deep)], -1)[mask]
        if pos.shape[-1] != 3:
            raise SystemExit('the shots keep another form')
        np.savez_compressed(SHOTS / f'provisions{k}-real.npz', mask=mask, **{n_: v[mask].astype(np.float16) for n_, v in (('alb', alb), ('nrm', nrm), ('mat', mat), ('pos', pos))})


if __name__ == '__main__':
    for a in sys.argv[1:] or ['shoot', 'lay']:
        globals()[a]()
