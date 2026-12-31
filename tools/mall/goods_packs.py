"""What goods.py takes from Kobina's three packs and from the beach, 28 Dec 2026: the restaurant's and the station's furniture and machines as his remesher left them
(packs.py, stepdown.mjs: pipeline/cache/mall/packs), the packs' labels with the real names taken off (pack_art.py), and the beach's own umbrellas for the court
(tools/trade/beach/beach.py). Zeps3D "Restaurant" and "Gas Station Convenience Store Interior", Eddie Ataberk "Restaurant Booth"."""
import json
import struct

import numpy as np
from PIL import Image

MATT, GLOSS, METAL, SCREEN = range(4)
# (in the order of stock.rs) near and far: the remesher's steps
PIECES = (('booth', 260, 120), ('slab', 84, 44), ('diner', 310, 150), ('table', 56, 36), ('sofa', 800, 300), ('lounge', 170, 70), ('caddy', 480, 200), ('bowl', 200, 120), ('plates', 480, 180), ('coffee', 650, 240), ('micro', 300, 90),
          ('squeeze', 140, 50), ('donut', 230, 80), ('sugared', 230, 80), ('danish', 48, 30), ('swirl', 64, 44), ('salad', 520, 300), ('roller', 600, 300), ('press', 1000, 400))
CANOPIES = ('alt', 'stripes', 'rings')


def make(item, cell, add, M, depts, read, trade, own, kinds):
    art = json.loads((own / 'art/art.json').read_text())
    for id_, q in art.items():
        if q['kind'] == 'AD':
            continue
        (w, h, d), rings = q['size'], None
        if q['kind'] == 'TIN':
            r = w / 2
            # (a can's neck and rim; a tube of crisps goes straight up to its lid)
            rings = np.array([[r, 0, 1, 0], [r, h * .975, 1, 0], [r * .97, h, .6, .8], [0, h, 0, 1]] if id_.startswith('tube') else [[r * .84, 0, .8, -.6], [r, h * .07, 1, 0], [r, h * .92, 1, 0], [0, h * .99, 0, 1]], float)
        item(id_, q['brand'], q['what'], (w, h, d), kinds[q['kind']], Image.open(own / f'art/{id_}.png').convert('RGB'), q['rough'], .3 if id_.startswith(('can', 'zibbo')) else 0, depts(q['depts']), rings, int(id_.startswith(('can', 'zibbo'))))
    screens = Image.open(own / 'art/screens.png').convert('RGB')
    for name, *steps in PIECES:
        both = []
        for lod, step in zip(('near', 'far'), steps):
            b = (own / f'{name}_{step}.bin').read_bytes()
            nv, ni = struct.unpack('<II', b[4:12])
            f = np.frombuffer(b, '<f4', nv * 8, 12).astype(float)
            p, n, u, t = f[:nv * 3].reshape(-1, 3), f[nv * 3:nv * 6].reshape(-1, 3), f[nv * 6:].reshape(-1, 2), np.frombuffer(b, '<u4', ni, 12 + nv * 32).astype(np.int64).reshape(-1, 3)
            raw = (own / f'{name}_{step}_color.rgba').read_bytes()
            px = round((len(raw) / 4) ** .5)
            im, orm = Image.frombytes('RGBA', (px, px), raw).convert('RGB'), np.fromfile(own / f'{name}_{step}_orm.rgba', 'u1').reshape(px, px, 4)
            side = min(px, 256 if lod == 'near' or name == 'sofa' else 128) if name != 'sofa' or lod == 'near' else 256
            where = cell(f'pack-{name}:{lod}', im.resize((side, side), Image.LANCZOS) if side != px else im)
            # what each triangle is of: the middle one of four places on it
            at = np.stack([np.einsum('k,ikj->ij', np.array(w), u[t]) for w in ((.34, .33, .33), (.7, .15, .15), (.15, .7, .15), (.15, .15, .7))], 1)
            of = orm[np.clip((at[..., 1] * px).astype(int), 0, px - 1), np.clip((at[..., 0] * px).astype(int), 0, px - 1)]
            of = np.sort(of, axis=1)[:, 1:3].mean(1)
            kind = (of[:, 0] < 128) * 4 + np.where(of[:, 2] > 128, METAL, np.where(of[:, 1] < 120, GLOSS, MATT))
            m = M()
            for k in np.unique(kind):
                ks, w = np.unique(t[kind == k], return_inverse=True)
                m.tris(p[ks], u[ks], w.reshape(-1), where, (255, 255, 255, 255 if k > 3 else 0), int(k % 4), n[ks])
            if (own / f'{name}_laid.npz').exists():
                z = np.load(own / f'{name}_laid.npz')
                q, v = z['p'].reshape(-1, 3), z['uv'].reshape(-1, 2)
                lo, hi = v.min(0), v.max(0)
                pic = screens.crop((round(lo[0] * screens.width), round(lo[1] * screens.height), round(hi[0] * screens.width), round(hi[1] * screens.height)))
                m.tris(q + [0, 0, -.0015], (v - lo) / (hi - lo), np.arange(len(q)), cell(f'pack-{name}:screen', pic), (0, 0, 0, 0), SCREEN, np.tile([0, 0, -1.0], (len(q), 1)))
            both.append(m)
        add('pack-' + name, *both)
    # the packs' adverts, each a lit sheet in a thin black frame, its foot at 0 and its back to the wall (a black copy, or the picture is shifted: goods.ts)
    for id_, q in art.items():
        if q['kind'] != 'AD':
            continue
        w, h = q['size']
        im = Image.open(own / f'art/{id_}.png').convert('RGB')
        k = min(1.0, 640 / max(im.size))
        where = cell(id_, im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS))
        face = lambda m: m.tris([[-w / 2, 0, .0312], [w / 2, 0, .0312], [w / 2, h, .0312], [-w / 2, h, .0312]], [[0, 1], [1, 1], [1, 0], [0, 0]], [0, 1, 2, 0, 2, 3], where, (0, 0, 0, 0), SCREEN, None, True)
        add(id_, face(M().box(0, -.025, -.015, w + .05, h + .05, .03, (4, 4, 5), GLOSS)), face(M().box(0, -.025, -.015, w + .05, h + .05, .03, (4, 4, 5), GLOSS)))
    # the beach's umbrellas on their stone feet: what the vendor paints A takes the copy's colour, the rest is cream; the cloth's under side is a little darker
    weave = np.asarray(Image.open(trade / 'umbrella/layer0_albedo.png').convert('RGB').resize((512, 512), Image.LANCZOS), float)
    # (the market's shader takes a middle grey as the vendor's own colour: here as white)
    cloth = cell('canopy', Image.fromarray(np.clip(weave / np.percentile(weave, 80) * 238, 0, 255).astype(np.uint8)))
    lin = lambda c: 255 * (np.asarray(c, float) / 255) ** 2.2
    for name in CANOPIES:
        both = []
        for lod in ('near', 'mid'):
            m = M()
            for f in (f'beach/canopy-{name}', 'umbrella/umbrella-foot'):
                p, n, uv, a, i = read(trade / f'{f}_{lod}.bin')
                i = i.reshape(-1, 3)
                for soft in (False, True):
                    for paint in (range(4) if soft else (None,)):
                        on = (a[i[:, 0], 1] == 3) == soft
                        if soft:
                            on &= a[i[:, 0], 7] == paint
                        if not on.any():
                            continue
                        ks, w = np.unique(i[on], return_inverse=True)
                        w = w.reshape(-1, 3)
                        if soft:
                            own_ = paint == 1 or (paint == 3 and name == 'stripes')
                            tint = (255, 255, 255, 255) if own_ else (*lin((222, 98, 34) if paint == 3 else (240, 232, 214)), 0)
                            m.tris(p[ks], uv[ks], w, cloth, tint, MATT, n[ks]).tris(p[ks] - n[ks] * .002, uv[ks], w[:, ::-1], cloth, tint, MATT, -n[ks])
                        else:
                            m.tris(p[ks], None, w, 'white', np.column_stack([lin(a[ks, 4:7]), np.zeros(len(ks))]), GLOSS, n[ks])
            both.append(m)
        add('parasol-' + name, *both)
    # the street's own things that do for the mall too (Kobina, 28 Dec 2026: "always look for options that can be reused"): the popcorn machine and its bags for the
    # cinema (tools/trade/stands), the market's woven basket for the home shops. TRP1's kinds: a picture, a plain colour, clear (the machine's panes are the mall's own
    # glass, a bag's clear top is drawn pale), and what glows
    for name, path in (('popcorn-machine', 'stands'), ('popcorn-bags', 'stands'), ('basket', 'market')):
        both = []
        for lod in ('near', 'mid'):
            p, n, uv, a, i = read(trade / f'{path}/{name}_{lod}.bin')
            i, m = i.reshape(-1, 3), M()
            for layer, kind in sorted({(int(x), int(y)) for x, y in a[i[:, 0], :2]}):
                if kind == 2 and name == 'popcorn-machine':
                    continue
                ks, w = np.unique(i[(a[i[:, 0], 0] == layer) & (a[i[:, 0], 1] == kind)], return_inverse=True)
                occ = (.35 + .65 * a[ks, 2:3] / 255.0) if kind == 0 else 1.0
                t = np.column_stack([lin(a[ks, 4:7]) * occ, np.zeros(len(ks))])
                if kind == 0:
                    lo, hi = uv[ks].min(0), uv[ks].max(0)
                    pic = Image.open(trade / f'{path}/layer{layer}_albedo.png').convert('RGB')
                    pic = pic.crop(tuple(int(v) for v in (*np.floor(lo * pic.width), *np.ceil(hi * pic.width))))
                    k = min(1.0, (400 if lod == 'near' else 128) / max(pic.size))
                    where = cell(f'street-{name}:{lod}:{layer}', pic.resize((round(pic.width * k), round(pic.height * k)), Image.LANCZOS))
                    m.tris(p[ks], (uv[ks] - lo) / np.maximum(hi - lo, 1e-9), w.reshape(-1), where, t, MATT if name == 'basket' else GLOSS, n[ks])
                else:
                    m.tris(p[ks], None, w.reshape(-1), 'white', t, GLOSS, n[ks])
            both.append(m)
        add('street-' + name, *both)
