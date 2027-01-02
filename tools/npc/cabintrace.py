#!/usr/bin/env python3
"""Reading a vehicle inside's pictures (docs/research/car-interiors/page/img/designs) for tools/npc/cabins/<id>.py: every number there is in thousandths of a picture's width.

  pipeline/.venv/bin/python tools/npc/cabintrace.py grid OUT.jpg H4-dash [H4-seats:150,0,350,320 ...]   the pictures (or a piece: x0,y0,x1,y1), a ruler laid over each
  pipeline/.venv/bin/python tools/npc/cabintrace.py measure H4      what the design's cuts say of its own outlines (the seat's, the back's, the dash's, the wheel's rim) into src/npc/cabins/H4.json
"""
import importlib, json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.dirname(os.path.abspath(__file__)) + '/cabins']
from cabinsheet import NUMBERS, SRC, cut, lum, pic


def thing(name):
    """where a picture is not its studio's wall: it is one colour, or a slow run of them, joined to the picture's edge"""
    a = pic(name); s = nd.gaussian_filter(a, (1.2, 1.2, 0)); h, w = s.shape[:2]; wall = np.median(np.concatenate([s[:6].reshape(-1, 3), s[-6:].reshape(-1, 3)]), 0)
    near = np.abs(s - wall).max(-1) < .085; lab, _ = nd.label(near); edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])); return ~np.isin(lab, edge[edge > 0])


def halves(name, quad, n=(0, .03, .07, .13, .22, .33, .45, .6, .8, 1)):
    """how far a thing reaches across its cut, half of it, down it: from its middle to the further of its two edges"""
    import cabinsheet as c; m = thing(name).astype(np.float32); w, h = 400, 400; q = c.warp(m, m.shape[1] / 1000, quad, w, h) > .5; out = []
    for v in n:
        j = min(h - 1, max(0, round(v * h + (2 if v < .02 else 0)))); r = np.flatnonzero(q[j]); out.append([v, round(float(max(abs(r[0] / w - .5), abs((r[-1] + 1) / w - .5)) * 2), 3) if len(r) else .5])
    return out


def grid(out, want):
    ims = []
    for a in want:
        n, _, r = a.partition(':'); im = Image.open(f'{SRC}{n}.jpg').convert('RGB'); k = im.width / 1000; x0, y0, x1, y1 = [float(q) for q in r.split(',')] if r else (0, 0, 1000, im.height / k)
        im = im.crop([round(q * k) for q in (x0, y0, x1, y1)]); W = 1400; z = W / (x1 - x0); im = im.resize((W, round((y1 - y0) * z)), Image.LANCZOS); d = ImageDraw.Draw(im, 'RGBA')
        span = x1 - x0; big = next(b for b in (5, 10, 20, 50, 100) if span / b <= 21); f = ImageFont.load_default(15); d.text((6, im.height - 22), a, fill=(255, 0, 200), font=f)
        for axis, lo, hi in ((0, x0, x1), (1, y0, y1)):
            t = np.ceil(lo / (big / 5)) * (big / 5)
            while t < hi:
                main = abs(t / big - round(t / big)) < 1e-6; p = (t - lo) * z; c = (255, 0, 120, 150 if main else 34); d.line([(p, 0), (p, im.height)] if axis == 0 else [(0, p), (W, p)], fill=c)
                if main: d.text((p + 2, 2) if axis == 0 else (2, p + 1), f'{t:g}', fill=(210, 0, 90), font=f, stroke_width=2, stroke_fill=(255, 255, 255))
                t += big / 5
        ims.append(im)
    s = Image.new('RGB', (1400, sum(i.height + 6 for i in ims))); y = 0
    for i in ims: s.paste(i, (0, y)); y += i.height + 6
    s.save(out, quality=86); print(out, s.size)


def measure(d):
    m = importlib.import_module(d); Q = m.CUTS; f = f'{NUMBERS}{d}.json'; j = json.load(open(f)); got = {}
    a = halves(f'{d}-seats', Q['seat']); got['seat'] = dict(front=a, rear=halves(f'{d}-seats', Q['back']), seen=[[v, round(x * .955 if v < .3 else x * .965, 3)] for v, x in a])
    got['dash'] = dict(sil=halves(f'{d}-dash', Q['dash'], (0, .05, .1, .16, .24, .33, .4, .5, .6, .7, .8, .9, 1)))
    q = got['dash']['sil']
    for i in range(6, len(q)): q[i][1] = max(q[i][1], round(q[i - 1][1] * .93, 3))    # (its foot is as wide as what is over it: a middle part that hangs lower is not its edge)
    # the rim: from the wheel's middle outwards all round, its outer edge
    (cx, cy), t = Q['wheel'], thing(f'{d}-dash'); k = t.shape[1] / 1000; lab, _ = nd.label(t); t = lab == lab[int(cy * k), int(cx * k)]    # (the wheel alone, not what lies beside it)
    reach = lambda x, y: next((r for r in np.arange(230, 60, -.5) if t[min(t.shape[0] - 1, max(0, int((cy + y * r) * k))), min(t.shape[1] - 1, max(0, int((cx + x * r) * k)))]), 0)
    ax, ay, q = np.mean([reach(1, 0), reach(-1, 0)]), np.mean([reach(0, 1), reach(0, -1)]), np.mean([reach(x * .7071, y * .7071) for x in (1, -1) for y in (1, -1)]); tube = Q['tube']
    # (how square: a corner's reach over a circle's)
    A, B = ax - tube, ay - tube; e = 2.0
    for e in np.arange(1.8, 4.0, .05):
        if ((.7071 / A) ** e + (.7071 / B) ** e) ** (-1 / e) >= q - tube: break
    got['wheel'] = dict(rim=[round(float(A), 1), round(float(B), 1), round(float(e), 2)], tube=tube)
    # (the hub's plate and the way from the wheel's middle to it, off its cut)
    (x0, y0), (x1, y1) = Q['hub']; got['wheel'].update(plate=[round((x1 - x0) / 2, 1), round((y1 - y0) / 2, 1)], drop=round(cy - (y0 + y1) / 2, 1))
    for k, v in got.items(): j[k].update(v)
    # (the badge: the pad's middle as the eye has it, on the hub's cut; how many metres the cut is across on a wheel of 1 m)
    bx, by = Q['badge']; j['badge'] = dict(mid=[round((bx - x0) / (x1 - x0), 4), round((by - y0) / (y1 - y0), 4)], across=round(1.176 * (x1 - x0) / float(max(A, B)), 3))
    write(f, j); print(json.dumps(got)[:1800])


def write(f, j):
    """a design's numbers as they are kept: a line to each, lists on one"""
    def out(v, n):
        if isinstance(v, dict) and n < 2: p = '  ' * (n + 1); return '{\n' + ',\n'.join(f'{p}{json.dumps(k)}: {out(x, n + 1)}' for k, x in v.items()) + '\n' + '  ' * n + '}'
        return json.dumps(v, ensure_ascii=False)
    open(f, 'w').write(out(j, 0) + '\n')


if __name__ == '__main__':
    if sys.argv[1] == 'grid': grid(sys.argv[2], sys.argv[3:])
    else: [measure(d) for d in sys.argv[2:]]
