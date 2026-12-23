"""What colour each drink is from far off (22 Dec 2026).

Past their reach (Quality.drinks) the bottles, cups and tanks are a few painted faces each (make.py's prism): the body, the band its
label runs round, the cap. Their colours were a law of the glass and the drink, near enough for the clear ones and two to four times
too dark for the juices, the minerals and the milks. So the drinks' page photographs every one of them once, straight on, on a board
before a plain wall, with no tone curve and without the bright beach mirrored in it; what is in each band, against the wall, is what
is painted there.

  PAGE='<a lock>' BOTTLES_URL=<server> uv run --no-project --with numpy --with pillow python tools/trade/drinks/seen.py [shoot] [read]
        shoot: -> pipeline/cache/trade/drinks/seen/{as,at}{0,1}.png
        read:  -> tools/trade/drinks/seen.json {drink: [its body, its label's band or null]; a can: [its foot, its middle, its top]}, linear, for
        make.py
"""
import json
import math
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE.parent / 'bottles'))
import drinks as dr  # noqa: E402

OUT = ROOT / 'pipeline/cache/trade/drinks/seen'
DRINKS = [d for d in json.loads((ROOT / 'src/render/tradeBottles.json').read_text())['drinks'] if not d['id'].startswith('crown-')]
W, H, ROW, BACK, MID, FAR, PX = 1.9, 1.6, 0.4, .24, .10, 11.5, 1000       # (metres; pixels a metre)
WALL, BOARD = '#8d857a', '#7d6a52'                                         # (a bar's own: neither its white tiles nor its black boards)


def lin(c):
    return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def places():
    """two pictures' [drink, x, y, z, yaw], in rows of 1.9 m"""
    out, x, r = [[]], -W / 2 + .05, 0
    for d in DRINKS:
        w = max(d['w'], d['d'])
        if x + w > W / 2 - .03:
            x, r = -W / 2 + .05, r + 1
            if r == round(H / ROW):
                out.append([])
                r = 0
        out[-1].append([d['id'], round(x + w / 2, 4), round(H - (r + 1) * ROW + .03, 4), MID, 0])
        x += w + .045
    return out


def shoot():
    OUT.mkdir(parents=True, exist_ok=True)
    fov = math.degrees(2 * math.atan(H / 2 / (FAR + MID)))
    for bug, tag, light in (('polar', 'as', 1.2), ('world', 'at', .5)):
        views = []
        for k, at in enumerate(places()):
            (OUT / f'{tag}{k}.png').unlink(missing_ok=True)
            c = {'at': at, 'wall': WALL if tag == 'as' else '#000000', 'board': BOARD if tag == 'as' else '#000000', 'boards': [round(H - (r + 1) * ROW + .03, 4) for r in range(round(H / ROW))], 'w': W, 'h': H, 'back': BACK, 'light': light}
            st = {'set': 'cells', 'light': 'shade', 'fill': .97, 'cold': 0, 'turn': 0, 'open': False, 'cells': c}
            views.append(f"{tag}{k}.png|{json.dumps(st, separators=(',', ':'))}|cam 0,{40 + H / 2},{-FAR}|to 0,{40 + H / 2},0|{fov:.4f}")
        subprocess.run([*os.environ.get('PAGE', '').split(), 'node', 'tools/trade/bottles/shots.mjs', str(OUT), f'q=high&ui=0&light=shade&bug={bug}', ';'.join(views), str(round(W * PX)), str(round(H * PX)), '1'], cwd=ROOT)
        for k in range(len(places())):                 # (the page's exit code counts its warnings too)
            if not (OUT / f'{tag}{k}.png').exists():
                raise SystemExit(f'no {tag}{k}.png')


def picture(name):
    return lin(np.asarray(Image.open(OUT / name).convert('RGB')).astype(np.float64) / 255)


def read():
    size = {d['id']: d for d in DRINKS}
    out, wall = {}, lin(np.array([int(WALL[i:i + 2], 16) / 255 for i in (1, 3, 5)]))
    for k, at in enumerate(places()):
        shot, there = picture(f'as{k}.png'), picture(f'at{k}.png').max(-1) > .06
        for id_, x, y, _, _ in at:
            d, front = size[id_], dr.D[id_].get('front')
            # (the picture's left is +x)
            cx, y0, hw = (W / 2 - x) * PX, (H - y) * PX, max(d['w'], d['d']) / 2 * PX
            rows, cols = slice(max(0, round(y0 - d['h'] * PX) - 4), round(y0) + 1), slice(max(0, round(cx - hw) - 2), round(cx + hw) + 3)
            on, seen = there[rows, cols], shot[rows, cols]
            by = np.zeros(there.shape, bool)                                   # (the wall on both sides, a finger off)
            by[rows, max(0, round(cx - hw) - 20):max(0, round(cx - hw) - 8)] = by[rows, round(cx + hw) + 8:round(cx + hw) + 20] = True
            light = np.median(shot[by & ~there], 0) / wall
            up = ((y0 - 1 - np.arange(rows.start, rows.stop)) / PX)[:, None]   # (each row's height on it, m)
            on = on & (up < .86 * d['h']) if not d['open'] and not dr.D[id_].get('can') else on
            if d['open']:
                # (a glass's painted faces end where the drink in it does (make.py prism): with the empty glass over it, and the
                #  wall through that, an orange juice was tan)
                on = on & (up < .95 * d['fill'])
            if dr.D[id_].get('can'):
                # (a can: three bands, a third of it each, without the bare rims. Its foot and its top are the ground its print stands on, its
                #  middle all the print, so together they are as light as the whole can. One mean of a black one with a flash of lime
                #  was khaki, and of a red one with white letters pink)
                on = on & (up >= .05 * d['h']) & (up < .93 * d['h'])
                foot, top = (np.median(seen[on & q], 0) / light for q in (up < d['h'] / 3, up >= d['h'] * 2 / 3))
                q = [foot, np.clip(3 * seen[on].mean(0) / light - foot - top, 0, .95), top]
                out[id_] = [np.round(c, 4).tolist() for c in q]
                print(f'{id_:16} foot {np.round(q[0], 3)} middle {np.round(q[1], 3)} top {np.round(q[2], 3)}')
                continue
            band = (up >= front[1] / 1000) & (up < front[2] / 1000) if front and not d['open'] else np.zeros_like(up, bool)
            body, label = (seen[on & q].mean(0) / light if (on & q).sum() > 40 else None for q in (~band, band))
            body = label if body is None else body
            out[id_] = [np.round(body, 4).tolist(), None if label is None else np.round(label, 4).tolist()]
            print(f'{id_:16} body {np.round(body, 3)} label {None if label is None else np.round(label, 3)}, brightest {seen[on].max():.2f}')
    (HERE / 'seen.json').write_text('{\n' + ',\n'.join(f' {json.dumps(n)}: {json.dumps(v)}' for n, v in out.items()) + '\n}\n')


if __name__ == '__main__':
    todo = sys.argv[1:] or ['shoot', 'read']
    if 'shoot' in todo:
        shoot()
    if 'read' in todo:
        read()
