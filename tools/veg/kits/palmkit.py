"""The palms' kits (Kobina, 12 Dec 2026: "for the palms, if you could use the textures, bole and fronds from the models
and apply them to the old coconut and royal palm models which could be programmatically generated, that would be nice"):
the pictures and barks wasm/accra-trees palm.rs dresses its generated palms in, every one taken from a downloaded model.

  coconut  evolveduk, "Coconut Palm" (CC BY 4.0, sketchfab 26e787f2ff2e4c0fb004c3b0210805a3): its frond's photo (and the
           same dried for the dead fronds), its crown's boots, its frond stalk, its nut skin and its ringed bark;
           RWA, "kelapa ijo (green coconut)" (CC BY 4.0, sketchfab 30eeeda617d84e939af46ecac2c63175): the green nuts' skin
           and its second bark (Kobina, 12 Dec 2026: "use the coconut palm pack's bark as a bark variation our coconut so
           we have 2 kinds of barks"): the "Coconut Palm Pack" on his drive (no licence file came with it, its source
           not known; used at his word), its grey trunk bark with lens-shaped leaf scars in rings
  royal    PlantCatalog, "Realistic HD Royal palm (19/25)" (CC BY 4.0): one of its fronds baked flat from its own
           leaflets (their geometry and pictures), in four bands, a side's upper and lower rank each, as palm.rs lays a
           royal frond's four strips; its crownshaft, its leaf stalk and its trunk's bark. And from its "Realistic HD
           Royal palm (11/25)" (CC BY 4.0; Kobina, 12 Dec 2026: "the Royal palm 11 m (11/25) has dead and semi dead fronds
           and leaves. let's adopt"): its yellowing frond and its dead grey one, baked flat the same way, a band a side
           each, and their stalks' colours, in the kit's second 1024 px (atlas blocks 29 and 30)

Each kit, in tools/veg/kits/<name>/ (kept in git: the models it is made from are not; tools/veg/kits/kits.mjs turns
it into the raw bytes treebake reads):
  block_col.png, block_nrm.png    1024 x 512 (two atlas blocks side by side; the royal's 2048 x 512, four), RGBA, coded as the leaf shader
                                  reads the twig atlas (tools/veg/gametwigs.py): colour sRGB and coverage; slopes R G (GL,
                                  in the picture's own x and y), the light through the leaf B, a byte a leaflet A (0 on
                                  the wood: a rachis, a stalk, the boots, a nut)
  bark_col.png, bark_nrm.png      512 x 512, tiling both ways, a layer of the bark array
  bark2_col.png, bark2_nrm.png    the coconut's second bark, the same; kit.txt `bark2 <k>`: its picture read k times as far
                                  up the stem as round it (it covers more of a stem up than round)
  kit.txt                         `region <name> x0 y0 x1 y1` in pixels of the picture, y up from its foot; `<key> <value>`
                                  the rest (the bark's tile in metres, where a frond's rachis runs, ...)

  uv run --no-project --with numpy --with pillow python -I tools/veg/kits/palmkit.py [coconut] [royal]
(the royal's meshes come out of its GLB through Blender first: tools/veg/kits/extract.py)
"""
import io, os, subprocess, sys, zipfile
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../../..'))
sys.path.insert(0, HERE)
from kit import glb_maps, leaflets, load_npz  # noqa: E402

BLENDER = '/Applications/Blender.app/Contents/MacOS/Blender'
COCO = os.path.expanduser('~/WebstormProjects/flight-sim/src/sculptor/model-assets/beach/coconut_palm.glb')
GREEN_NUT = os.path.expanduser('~/WebstormProjects/flight-sim/src/sculptor/model-assets/beach/green_coconut.glb')
ROYAL = os.path.join(ROOT, 'models/realistic_hd_royal_palm_1925.glb')
ROYAL11 = os.path.join(ROOT, 'models/realistic_hd_royal_palm_1125.glb')
PACK = '/Volumes/Arx 1T/Coconut Palm Pack.zip'
W, H, BARK = 1024, 512, 512


class Pic:
    """the kit's picture as floats, rows from its foot up (y up, as the atlas's uv runs)"""

    def __init__(self, w=W):
        self.col = np.zeros((H, w, 4))
        self.nrm = np.zeros((H, w, 4))
        self.nrm[..., :3] = [0.5, 0.5, 1.0]
        self.regions = {}
        self.extra = {}

    def put(self, name, region, col, nrm, along=False):
        """a picture (RGBA float arrays, its top row first, as an image is) into its region; `along`: its rows laid along
        x, the picture turned a quarter (its top row at the region's left), its slopes turned with it"""
        x0, y0, x1, y1 = region
        w, h = x1 - x0, y1 - y0
        if along:
            col = np.transpose(col, (1, 0, 2))
            nrm = np.transpose(nrm, (1, 0, 2)).copy()
            # (picture row r runs to +x, picture column to +y: a slope along x was down the picture, -G; along y, R)
            nrm[..., 0], nrm[..., 1] = 1.0 - nrm[..., 1].copy(), nrm[..., 0].copy()
        else:
            col, nrm = col[::-1], nrm[::-1]
        self.col[y0:y1, x0:x1] = resize(col, w, h, Image.Resampling.LANCZOS)
        # (the slopes weighted by the picture's coverage, not by their own alpha: that is a leaflet's byte, 0 on the wood,
        # and weighted by it every nut, boot, stalk and rachis lost its slopes to (0, 0, 0), which the leaf shader reads as
        # a normal tipped hard over: nuts patched glaring and black, ribs and stalks black (Kobina's shot, 12 Dec 2026).
        # The bytes themselves taken nearest, never blended into bytes of no leaflet)
        n = resize(np.concatenate([nrm[..., :3], col[..., 3:4]], 2), w, h, Image.Resampling.BILINEAR)
        ids = np.asarray(Image.fromarray(nrm[..., 3].astype(np.float32), 'F').resize((w, h), Image.Resampling.NEAREST), np.float64)
        self.nrm[y0:y1, x0:x1] = np.concatenate([n[..., :3], ids[..., None]], 2)
        self.regions[name] = region

    def write(self, out, bark_col, bark_nrm, tile, notes, bark2=None):
        os.makedirs(out, exist_ok=True)
        flip = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)[::-1], 'RGBA')
        pics = [('block_col', flip(self.col)), ('block_nrm', flip(self.nrm)), ('bark_col', to_img(bark_col)), ('bark_nrm', to_img(bark_nrm))]
        if bark2 is not None:
            pics += [('bark2_col', to_img(bark2[0])), ('bark2_nrm', to_img(bark2[1]))]
            self.extra['bark2'] = bark2[2]
        for name, im in pics:
            im.save(os.path.join(out, f'{name}.png'))
        lin = np.where(self.col[..., :3] <= 0.04045, self.col[..., :3] / 12.92, ((self.col[..., :3] + 0.055) / 1.055) ** 2.4)
        # (the leaves' mean over the live fronds only: not the dead frond, the wood or the nuts)
        live = np.zeros(self.col.shape[:2], bool)
        for k, (x0, y0, x1, y1) in self.regions.items():
            if k.startswith('frond'): live[y0:y1, x0:x1] = True
        leaf = live & (self.col[..., 3] > 0.5) & (self.nrm[..., 3] > 0.5 / 255)
        mean = (lin * leaf[..., None]).sum((0, 1)) / max(leaf.sum(), 1)
        with open(os.path.join(out, 'kit.txt'), 'w') as f:
            f.write(f'# {notes}\n')
            for k, (x0, y0, x1, y1) in self.regions.items():
                f.write(f'region {k} {x0} {y0} {x1} {y1}\n')
            f.write(f'tile {tile}\nleaf {mean[0]:.4f} {mean[1]:.4f} {mean[2]:.4f}\n')
            for k, v in self.extra.items():
                f.write(f'{k} {" ".join(str(round(x, 5)) for x in np.atleast_1d(v))}\n')
        print(f'{os.path.basename(out)}: ' + ', '.join(f'{k} {r[2] - r[0]}x{r[3] - r[1]}' for k, r in self.regions.items())
              + f'; leaves\' mean {np.round(mean, 4).tolist()}')


def arr(im):
    return np.asarray(im.convert('RGBA'), np.float64) / 255


def to_img(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')


def resize(a, w, h, how):
    """a float RGBA array resized, its colour weighted by its coverage (no dark fringe where the cut-out ends)"""
    al = a[..., 3:4]
    pre = np.concatenate([a[..., :3] * al, al], 2)
    chans = [np.asarray(Image.fromarray(pre[..., c].astype(np.float32), 'F').resize((w, h), how), np.float64) for c in range(4)]
    r = np.stack(chans, 2)
    out = r.copy()
    cov = np.clip(r[..., 3:4], 0, 1)
    # (where nothing covers, the colour of what does nearby: bled out, so the mips do not grey the edges)
    out[..., :3] = np.where(cov > 1e-3, r[..., :3] / np.maximum(cov, 1e-3), 0)
    out[..., 3:4] = cov
    if (a[..., 3] < 0.999).any():
        out[..., :3] = bleed(out[..., :3], cov[..., 0] > 0.02)
    return np.clip(out, 0, 1)


def bleed(rgb, mask, steps=12):
    """the covered pixels' colour spread outward a pixel a step into the uncovered"""
    rgb, m = rgb.copy(), mask.copy()
    for _ in range(steps):
        acc, n = np.zeros_like(rgb), np.zeros(m.shape)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            acc += np.roll(np.roll(rgb * m[..., None], dy, 0), dx, 1)
            n += np.roll(np.roll(m, dy, 0), dx, 1)
        grow = (~m) & (n > 0)
        rgb[grow] = acc[grow] / n[grow][:, None]
        m = m | grow
    return rgb


# how much light a rachis or a leaf stalk passes, seen against the sun (the leaflets' is 0.3 to 1, from their brightness)
RACHIS_THRU = 0.3


def thin_wood(nrm, thru=RACHIS_THRU):
    """a stalk's coded slopes as a rachis's: a little light through, its own leaflet byte (128)"""
    out = nrm.copy()
    out[..., 2] = thru
    out[..., 3] = 128 / 255
    return out


def flatter(nrm, k):
    """a GL normal map (0..1) with its slopes times k, renormalised"""
    v = nrm[..., :3] * 2 - 1
    v[..., :2] *= k
    v /= np.linalg.norm(v, axis=-1, keepdims=True)
    out = nrm.copy()
    out[..., :3] = v * 0.5 + 0.5
    return out


def coded(nrm, col, wood=None, thru=True, ids=None):
    """a GL normal map coded as the leaf shader reads it: B the light through (from the photo's brightness, as
    gametwigs.py does), A a byte a leaflet (`ids`, or the pieces left once `wood` is taken out; 0 on the wood)"""
    out = nrm.copy()
    lin = (col[..., :3] ** 2.2) @ [0.2126, 0.7152, 0.0722]
    leaf = col[..., 3] > 0.5
    l95 = max(np.percentile(lin[leaf], 95) if leaf.any() else 1, 1e-4)
    out[..., 2] = np.minimum(1, 0.3 + 0.7 * np.minimum(1, lin / l95)) if thru else 0
    if ids is not None:
        out[..., 3] = ids / 255
    elif wood is None:
        out[..., 3] = 0
    else:
        lab = leaflets(col[..., 3], wood)
        vals = np.concatenate([[0], np.random.default_rng(3).uniform(128, 255, 255)])
        out[..., 3] = np.where(lab > 0, vals[lab], 0) / 255
    return out


def dried(col):
    """a frond's photo as a dead frond's: each leaflet's light and shade kept, taken from green to the straw and grey-brown
    a coconut's old fronds hang in"""
    lum = col[..., :3] @ [0.299, 0.587, 0.114]
    lum = lum / max(np.percentile(lum[col[..., 3] > 0.5], 90), 1e-3)
    straw, grey = np.array([0.62, 0.50, 0.33]), np.array([0.45, 0.40, 0.34])
    h, w = lum.shape
    k = Image.fromarray((np.random.default_rng(5).random((h // 64 + 1, w // 64 + 1)) * 255).astype(np.uint8)).resize((w, h), Image.Resampling.BICUBIC)
    t = (np.asarray(k, np.float64) / 255)[..., None]
    rgb = np.clip(lum[..., None] * (straw * (1 - t) + grey * t) * 1.05, 0, 1)
    return np.concatenate([rgb, col[..., 3:]], 2)


def tileable_rows(a, blend):
    """an array tiling across already, made to tile down too: its last `blend` rows faded into its first"""
    a = a.copy()
    t = np.linspace(0, 1, blend)[:, None, None]
    a[:blend] = a[:blend] * t + a[-blend:] * (1 - t)
    return a[:-blend]


# ------------------------------------------------------------------------------------------------------------ coconut
def coconut():
    maps, extras = glb_maps(COCO)
    p = Pic()
    G = 4
    # the frond: its photo along x (the model tiles it twice along a frond, palm.rs as often as its length asks); the
    # rachis the wood down its middle
    fm = maps['Tree_2Mat']
    fc = arr(fm['color'])
    fw = fc.shape[1]
    band = fc[:, fw // 2 - 40: fw // 2 + 40, 3].mean(0)
    rc = fw // 2 - 40 + int(np.argmax(band))
    RW = 9
    wood = np.abs(np.arange(fw)[None, :].repeat(fc.shape[0], 0) - rc) <= RW
    # (the rachis made a solid band: the photo's lower leaflets stop short of it, and the sky showed through the gap
    # as a pale line along every frond seen from below; its colour the rachis's own, row by row)
    fc = fc.copy()
    core = fc[:, rc - 2:rc + 3]
    rcol = (core[..., :3] * core[..., 3:]).sum(1) / np.maximum(core[..., 3].sum(1), 1e-3)[:, None]
    fc[:, rc - RW:rc + RW + 1, :3] = rcol[:, None, :]
    fc[:, rc - RW:rc + RW + 1, 3] = 1
    fn = coded(arr(fm['normal'].resize(fm['color'].size)), fc, wood=wood)
    # (the rachis, which palm.rs's ribs are dressed in, passes a little light and counts as a leaflet of its own (byte
    # 128): as wood it took none, and from under the crown, the sun behind, every rib was a black stick among the
    # glowing leaflets (Kobina's shot, 12 Dec 2026))
    fn[wood, 2] = RACHIS_THRU
    fn[wood, 3] = 128 / 255
    p.put('frond', (G, G, 640 - G, H - G), fc, fn, along=True)
    # (the rachis's place across the frond's region, 0 at its foot edge, and the side of it each half lies)
    p.extra['rachis'] = [rc / fw, (RW + 0.5) / fw]
    dc = dried(fc)
    p.put('dead', (640 + G, 192 + G, W - G, H - G), dc, coded(arr(fm['normal'].resize(fm['color'].size)), dc, wood=wood), along=True)
    bm = maps['Tree_1Mat']
    bc = arr(bm['color'])
    p.put('boot', (640 + G, G, 832 - G, 192 - G), bc, coded(arr(bm['normal'].resize(bm['color'].size)), bc, thru=False))
    sm = maps['Tree_3Mat']
    sc = arr(sm['color'])
    sn = arr(sm['normal'].resize(sm['color'].size)) if sm['normal'] is not None else np.dstack([np.full(sc.shape[:2] + (2,), 0.5), np.ones(sc.shape[:2] + (2,))])
    p.put('stalk', (832 + G, 96 + G, W - G, 192 - G), sc, thin_wood(coded(sn, sc, thru=False)), along=True)
    # the nuts: the green coconut's skin (most of Accra's), and the model's own yellow
    gm, gx = glb_maps(GREEN_NUT)
    g = arr(list(gm.values())[0]['color'])[50:230, 200:500]
    # (its photo lit bright and flat: darkened to the green of a nut in the crown's shade, 12 Dec)
    g[..., :3] = g[..., :3] * 0.78
    flat = lambda c: np.dstack([np.full(c.shape[:2], 0.5), np.full(c.shape[:2], 0.5), np.zeros(c.shape[:2]), np.zeros(c.shape[:2])])
    p.put('nut_green', (832 + G, G, 928 - G, 96 - G), g, flat(g))
    nm = maps['Tree_4Mat']
    yc = arr(nm['color'])
    p.put('nut_yellow', (928 + G, G, W - G, 96 - G), yc, coded(arr(nm['normal'].resize(nm['color'].size)), yc, thru=False))
    # the bark: the model's ringed stem, 1024 px round a stem of 0.63 m and up 0.47 m of it; tiles both ways as the model
    # wraps it. palm.rs lays it a tile every 0.9 m (its leaf scars some 9 cm apart on a grown stem)
    bk = maps['Tree_0Mat']
    bcol = np.asarray(bk['color'].convert('RGBA').resize((BARK, BARK), Image.Resampling.LANCZOS), np.float64) / 255
    bnrm = np.asarray(bk['normal'].convert('RGBA').resize((BARK, BARK), Image.Resampling.BILINEAR), np.float64) / 255
    # (its slopes at 0.4: the game's bark shader takes them up by 1.35 and more where its cells blend, and as the model
    # had them each ring's ledge faced the sky and its foot the ground, a pale and a black stripe a ring (Kobina's shot
    # from under the crown, 12 Dec 2026))
    bnrm = flatter(bnrm, 0.4)
    bnrm[..., 3] = 1
    p.write(os.path.join(HERE, 'coconut'), bcol, bnrm, 0.9,
            f'coconut: evolveduk "Coconut Palm" ({extras.get("license", "CC BY 4.0")}), green nuts RWA "kelapa ijo" ({gx.get("license", "CC BY 4.0")}); '
            'bark2 the "Coconut Palm Pack" (no licence file; at Kobina\'s word, 12 Dec 2026)', bark2=pack_bark())


# the pack's wood: m of stem per unit of its uv round and up, over the triangles on its bark (the picture's left half),
# measured from its OBJ (12 Dec 2026: median 1.055 round, 1.482 up)
PACK_ROUND, PACK_UP = 1.055, 1.482


def pack_bark():
    """the Coconut Palm Pack's trunk bark: its wood picture's left half (u 0 to 0.5, all of v), grey with lens-shaped leaf
    scars in rings, tiling round and up as the pack wraps its stems with it. Two of it side by side (0.53 m of stem round
    each) make the picture, read at the kit's tile round a stem; up it covers 1.48 m against 1.06 round, so the shader
    reads it `round / up` as far up (kit.txt bark2), the scars their own shape"""
    z = zipfile.ZipFile(PACK)
    half = lambda f: np.asarray(Image.open(io.BytesIO(z.read(f))).convert('RGBA'), np.float64)[:, :1024] / 255
    col, nrm = half('coconutpalm1.png'), half('coconutpalm1_Normal.png')
    two = lambda a: np.concatenate([a, a], 1)
    col = np.asarray(Image.fromarray((two(col) * 255 + 0.5).astype(np.uint8), 'RGBA').resize((BARK, BARK), Image.Resampling.LANCZOS), np.float64) / 255
    nrm = np.asarray(Image.fromarray((two(nrm) * 255 + 0.5).astype(np.uint8), 'RGBA').resize((BARK, BARK), Image.Resampling.BILINEAR), np.float64) / 255
    # (its slopes softened as the first bark's were: the game's bark shader takes them up by 1.35, more where its cells
    # blend)
    nrm = flatter(nrm, BARK2_SLOPES)
    col[..., 3] = nrm[..., 3] = 1
    return col, nrm, round(2 * 0.5 * PACK_ROUND / PACK_UP, 4)


BARK2_SLOPES = 0.6


# ------------------------------------------------------------------------------------------------------------- royal
def meshes_of(glb, name):
    """a model's meshes taken out through Blender (tools/veg/kits/extract.py), kept out of git in tools/veg/kits/out"""
    npz = os.path.join(HERE, f'out/{name}/src.npz')
    os.makedirs(os.path.dirname(npz), exist_ok=True)
    if not os.path.exists(npz):
        subprocess.run([BLENDER, '-b', '-P', os.path.join(HERE, 'extract.py'), '--', glb, npz], check=True, stdout=subprocess.DEVNULL)
    return load_npz(npz)


def frond_rachises(meshes, min_verts):
    """the fronds' rachises: each leaf stalk's rings (its uv's v) averaged to a centreline, from its foot, densified; each
    leaflet given to the frond whose rachis passes nearest its foot"""
    shaft = next(m for m in meshes if 'crownshaft' in m['name'])
    top = shaft['pos'][shaft['pos'][:, 1] > np.percentile(shaft['pos'][:, 1], 40)]
    axis = np.array([np.median(top[:, 0]), 0, np.median(top[:, 2])])
    rachises = []
    for m in meshes:
        if 'leaf stalk' not in m['name']:
            continue
        T = m['tri'].reshape(-1, 3)
        for piece in range(m['isl'].max() + 1):
            vi = np.unique(T[m['isl'] == piece])
            if len(vi) < min_verts:
                continue
            v = np.round(m['uv'][vi, 1], 4)
            c = np.array([m['pos'][vi][v == k].mean(0) for k in np.unique(v)])
            if np.hypot(*(c[-1] - axis)[[0, 2]]) < np.hypot(*(c[0] - axis)[[0, 2]]):
                c = c[::-1]
            rachises.append({'c': c, 'mesh': m, 'mat': m['mat'], 'tris': np.where(m['isl'] == piece)[0], 'len': np.linalg.norm(np.diff(c, axis=0), axis=1).sum()})
    # (densified, for the nearest point of a leaflet's foot)
    for r in rachises:
        c = r['c']
        seg = np.linalg.norm(np.diff(c, axis=0), axis=1)
        sc = np.concatenate([[0], np.cumsum(seg)])
        ss = np.linspace(0, sc[-1], 400)
        r['pts'] = np.stack([np.interp(ss, sc, c[:, k]) for k in range(3)], 1)
        r['s'] = ss
        tng = np.gradient(r['pts'], axis=0)
        r['t'] = tng / np.linalg.norm(tng, axis=1, keepdims=True)
        r['leaflets'] = []
    for m in meshes:
        if 'leaflet' not in m['name']:
            continue
        T = m['tri'].reshape(-1, 3)
        order = np.argsort(m['isl'])
        bounds = np.searchsorted(m['isl'][order], np.arange(m['isl'].max() + 2))
        for piece in range(m['isl'].max() + 1):
            tris = order[bounds[piece]:bounds[piece + 1]]
            vi = np.unique(T[tris])
            q = m['pos'][vi]
            best = None
            for ri, r in enumerate(rachises):
                d = np.linalg.norm(q[:, None, :] - r['pts'][None, ::4, :], axis=2)
                k = np.unravel_index(np.argmin(d), d.shape)
                if best is None or d[k] < best[0]:
                    best = (d[k], ri, vi[k[0]], k[1] * 4)
            if best[0] < 0.08:
                rachises[best[1]]['leaflets'].append((m, tris, best[2], best[3]))
    return rachises


def flatten(fr, tex, seed):
    """a frond laid flat: a leaflet's points measured from its foot's point on the rachis, along the rachis, out to its
    side and up or down from it; each leaflet turned about the rachis into the frond's plane (its rank's angle is
    palm.rs's to give back), its side and rank picking its band. Returns the leaflets (band key, xy in m, depth, uv,
    normals, picture, id, triangles), the rachis itself as one more, the leaflets' reach, their angles off the rachis"""
    rng = np.random.default_rng(seed)
    items = []
    ymax = 0.0
    angles = []
    for (m, tris, foot, k) in fr['leaflets']:
        c0, t = fr['pts'][k], fr['t'][k]
        side_v = np.cross(t, [0.0, 1.0, 0.0])
        side_v /= np.linalg.norm(side_v)
        face = np.cross(side_v, t)
        T = m['tri'].reshape(-1, 3)[tris]
        vi = np.unique(T)
        P3, U = m['pos'][vi], m['uv'][vi]
        q = P3 - c0
        a, l, v = q @ t, q @ side_v, q @ face
        tip = np.argmax(l * l + v * v)
        side = 'L' if l[tip] > 0 else 'R'
        rank = 1 if v[tip] > 0 else -1
        # the blade straightened: its own picture's v runs along it, u across. Its length the 3D length of its middle
        # line, its width as wide as it is; laid from its foot on the rachis at the angle it leaves the rachis at (its
        # droop and its rank's angle are palm.rs's to give back)
        v0, v1 = U[:, 1].min(), U[:, 1].max()
        tb = (U[:, 1] - v0) / max(v1 - v0, 1e-6)
        if np.linalg.norm(P3[np.argmin(U[:, 1])] - c0) > np.linalg.norm(P3[np.argmax(U[:, 1])] - c0):
            tb = 1 - tb
        bins = np.minimum((tb * 12).astype(int), 11)
        mids = np.array([P3[bins == j].mean(0) if (bins == j).any() else np.full(3, np.nan) for j in range(12)])
        mids = mids[~np.isnan(mids[:, 0])]
        blen = np.linalg.norm(np.diff(mids, axis=0), axis=1).sum() * 12 / max(len(mids) - 1, 1)
        uc = 0.5 * (U[:, 0].min() + U[:, 0].max())
        ku = np.median([np.ptp(np.linalg.norm(P3[bins == j] - mids[min(j, len(mids) - 1)], axis=1)) * 2 / max(np.ptp(U[bins == j, 0]), 1e-3)
                        for j in range(2, 10) if (bins == j).sum() > 2] or [1.0])
        early = q[(tb > 0.12) & (tb < 0.3)].mean(0) if ((tb > 0.12) & (tb < 0.3)).any() else q[tip]
        th = np.arctan2(np.hypot(early @ side_v, early @ face), early @ t)
        angles.append(np.degrees(th))
        along, across = tb * blen, (U[:, 0] - uc) * ku
        d = np.array([np.cos(th), np.sin(th)])
        pp = np.array([-np.sin(th), np.cos(th)])
        xy = np.array([fr['s'][k], 0.0]) + along[:, None] * d + across[:, None] * pp
        # (each leaflet folded a little along its midrib, the slopes across it)
        fold = 0.35 * np.sign(across)
        nn = np.stack([fold * pp[0], fold * pp[1], np.ones(len(vi))], 1)
        remap = {g: i for i, g in enumerate(vi)}
        tri = np.vectorize(remap.get)(T)
        # (the nearer the frond's face, the later drawn: a leaflet over the one below it)
        items.append(((side, rank), xy, v * rank + 0.01 * along, U, nn, tex[m['mat']], int(rng.integers(1, 256)), tri))
        ymax = max(ymax, np.percentile(xy[:, 1], 99))
    # the rachis itself, the wood along every band's foot edge
    m = fr['mesh']
    T = m['tri'].reshape(-1, 3)[fr['tris']]
    vi = np.unique(T)
    q = m['pos'][vi]
    d = np.linalg.norm(q[:, None, :] - fr['pts'][None, :, :], axis=2)
    k = np.argmin(d, 1)
    rel = q - fr['pts'][k]
    rx = fr['s'][k] + np.einsum('ij,ij->i', rel, fr['t'][k])
    ry = np.minimum(np.linalg.norm(rel, axis=1), 0.03)
    remap = {g: i for i, g in enumerate(vi)}
    tri = np.vectorize(remap.get)(T)
    stalk_item = (np.stack([rx, ry], 1), np.zeros(len(vi)), m['uv'][vi], np.tile([0, 0, 1.0], (len(vi), 1)), tex[m['mat']], 0, tri)
    return items, stalk_item, ymax, angles


def bake_bands(p, items, stalk_item, L, ymax, bands, x0, x1, name, bh=112):
    """the flat frond's leaflets rastered into its bands of the kit's picture (`bands`: key -> foot row; a key a side's
    rank, or a side alone, both its ranks in one band), the rachis along each band's foot edge. Supersampled, the
    coverage averaged down"""
    SS = 2
    for key, y0 in bands.items():
        bw, bhh = (x1 - x0) * SS, (bh - 4) * SS
        col = np.zeros((bhh, bw, 4))
        nrm = np.zeros((bhh, bw, 4))
        ids = np.zeros((bhh, bw))
        depth = np.full((bhh, bw), -1e9)
        group = [it for it in items if it[0] == key or (len(key) == 1 and it[0][0] == key)]
        to_px = lambda xy: np.stack([xy[:, 0] / L * bw, xy[:, 1] / ymax * bhh], 1)
        for (_, xy, dep, uv, nn, tx, lid, tri) in group + [(key,) + stalk_item]:
            raster(to_px(xy), dep, uv, nn, tx, lid, tri, col, nrm, ids, depth)
        cov = col[..., 3:4]
        prem = np.concatenate([col[..., :3] * cov, cov, nrm[..., :3] * cov], 2)
        small = prem.reshape(bhh // SS, SS, bw // SS, SS, 7).mean((1, 3))
        cv = small[..., 3:4]
        c = np.concatenate([np.where(cv > 1e-3, small[..., :3] / np.maximum(cv, 1e-3), 0), cv], 2)
        nv = np.where(cv > 1e-3, small[..., 4:7] / np.maximum(cv, 1e-3), [0.5, 0.5, 1.0])
        idm = ids.reshape(bhh // SS, SS, bw // SS, SS).max((1, 3))
        c[..., :3] = bleed(c[..., :3], cv[..., 0] > 0.02)
        nm4 = coded(np.concatenate([nv, np.ones(cv.shape)], 2), c, ids=idm)
        # (the rows run from the band's foot up: from the rachis out)
        yb = y0 + 2
        p.col[yb:yb + bhh // SS, x0:x1] = c
        p.nrm[yb:yb + bhh // SS, x0:x1] = nm4
        tag = (key[0] + ('u' if key[1] > 0 else 'd')) if len(key) == 2 else key
        p.regions[f'{name}_{tag}'] = (x0, yb, x1, yb + bhh // SS)


def royal():
    meshes = meshes_of(ROYAL, 'royal')
    maps, extras = glb_maps(ROYAL)
    p = Pic(2 * W)
    G = 4
    tex = {k: arr(v['color']) for k, v in maps.items()}
    rachises = frond_rachises(meshes, 500)
    for i, r in enumerate(rachises):
        print(f'  royal frond {i}: {r["len"]:.2f} m, {len(r["leaflets"])} leaflets')
    # the fullest frond, long and its leaflets all there
    fr = max((r for r in rachises if r['len'] > 3.0), key=lambda r: len(r['leaflets']))
    L = fr['s'][-1]
    print(f'  baking the frond of {L:.2f} m with {len(fr["leaflets"])} leaflets')
    items, stalk_item, ymax, angles = flatten(fr, tex, 17)
    print(f'  leaflets leave the rachis at {np.percentile(angles, 10):.0f} to {np.percentile(angles, 90):.0f} degrees (median {np.median(angles):.0f})')
    print(f'  leaflets reach {ymax:.2f} m from the rachis')
    p.extra['frond_len'] = L
    p.extra['frond_reach'] = ymax
    bake_bands(p, items, stalk_item, L, ymax, {('L', 1): 400, ('L', -1): 288, ('R', 1): 176, ('R', -1): 64}, G, W - G, 'frond')
    # ---- the crownshaft (its picture's rows run up it, the spear's after) and the leaf stalk, along x
    sh = maps['Roy_crownshaft']
    p.put('shaft', (G, 20, W - G, 60), arr(sh['color']), coded(arr(sh['normal']), arr(sh['color']), thru=False), along=True)
    # (the strip's v at the crownshaft's foot and a model metre's worth up it: glTF v = 0.1857 z - 2.171)
    shaft = next(m for m in meshes if 'crownshaft' in m['name'])
    sp = shaft['pos'][:, 1]
    A = np.polyfit(sp, shaft['uv'][:, 1], 1)                    # (extract.py's v is glTF's)
    p.extra['shaft_v'] = [A[0] * sp.min() + A[1], A[0]]
    p.extra['shaft_len'] = 2.7
    plain = lambda sc: np.dstack([np.full(sc.shape[:2] + (2,), 0.5), np.ones(sc.shape[:2] + (2,))])
    st = maps['Roy_leaf_stalk_02']
    sc = arr(st['color'])
    p.put('stalk', (G, 4, W - G, 16), sc, thin_wood(coded(plain(sc), sc, thru=False)), along=True)

    # ---- the dying fronds, from the 11 m model (Kobina, 12 Dec 2026: "the Royal palm 11 m (11/25) has dead and semi dead
    # fronds and leaves. let's adopt"): its four oldest fronds hang from the crownshaft against the stem, their stalks
    # yellow-green (03), yellow going grey (04) and grey (04_1), their leaflets drying from the tips (each leaflet's
    # picture runs green to straw to grey along it, and the dying ones are laid further along it: their leaflets' mean
    # (sRGB) 118 111 50 on 02, 140 120 75 on 03, 147 127 104 on 04, 149 132 116 on 04_1). The yellowing one (stalk 03)
    # and the dead one (04_1) baked flat as the live frond is, a band a side (both ranks in it: a dying frond's
    # leaflets fall in from their ranks), into the kit's second 1024 px
    m11 = meshes_of(ROYAL11, 'royal11')
    maps11, _ = glb_maps(ROYAL11)
    tex11 = {k: arr(v['color']) for k, v in maps11.items()}
    r11 = frond_rachises(m11, 200)
    X0, X1 = W + G, 2 * W - G
    for name, mat, rows in (('semi', 'Roy_leaf_stalk_03', (400, 288)), ('dead', 'Roy_leaf_stalk_04_1', (176, 64))):
        fr = max((r for r in r11 if r['mat'] == mat), key=lambda r: len(r['leaflets']))
        L = fr['s'][-1]
        items, stalk_item, ymax, angles = flatten(fr, tex11, 23)
        print(f'  royal 11/25 {name} frond ({mat}): {L:.2f} m, {len(fr["leaflets"])} leaflets reaching {ymax:.2f} m, at {np.median(angles):.0f} degrees off the rachis')
        p.extra[f'{name}_len'] = L
        p.extra[f'{name}_reach'] = ymax
        bake_bands(p, items, stalk_item, L, ymax, {'L': rows[0], 'R': rows[1]}, X0, X1, name)
        sc = tex11[mat]
        p.put(f'stalk_{name}', (X0, 4 if name == 'semi' else 20, X1, 16 if name == 'semi' else 32), sc, thin_wood(coded(plain(sc), sc, thru=False)), along=True)

    # ---- the bark: the trunk's strip (64 px round 0.71 of the stem, 1024 px up 26.6 m of it) at the middle of the
    # stem, a 1.25 m square of it, faded to tile up and down
    tk = maps['Roy_trunk']
    tc, tn = arr(tk['color']), arr(tk['normal'])
    r0 = 720
    rows = 48 + 8
    bcol = tileable_rows(tc[r0:r0 + rows], 8)
    bnrm = tileable_rows(tn[r0:r0 + rows], 8)
    up = lambda a: np.stack([np.asarray(Image.fromarray(np.tile(a[..., c], (3, 3)).astype(np.float32), 'F').resize((BARK * 3, BARK * 3), Image.Resampling.BICUBIC))[BARK:2 * BARK, BARK:2 * BARK] for c in range(4)], 2)
    bcol, bnrm = np.clip(up(bcol), 0, 1), np.clip(up(bnrm), 0, 1)
    bcol[..., 3] = bnrm[..., 3] = 1
    p.write(os.path.join(HERE, 'royal'), bcol, bnrm, 1.25, f'royal: PlantCatalog "Realistic HD Royal palm (19/25)" ({extras.get("license", "CC BY 4.0")}); '
            f'its dying fronds from their "Realistic HD Royal palm (11/25)" (CC BY 4.0)')


def raster(xy, depth, uv, nn, tx, lid, tri, col, nrm, ids, zbuf):
    """triangles into the arrays (pixel xy, y up from row 0), the nearest (highest `depth`) kept: the model's own picture
    at each pixel's uv, its normal in the frond's frame"""
    th, tw = tx.shape[:2]
    h, w = zbuf.shape
    for a, b, c in tri:
        P = xy[[a, b, c]]
        x0, y0 = np.floor(P.min(0)).astype(int)
        x1, y1 = np.ceil(P.max(0)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, w - 1), min(y1, h - 1)
        if x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        d = (P[1, 1] - P[2, 1]) * (P[0, 0] - P[2, 0]) + (P[2, 0] - P[1, 0]) * (P[0, 1] - P[2, 1])
        if abs(d) < 1e-9:
            continue
        l0 = ((P[1, 1] - P[2, 1]) * (gx - P[2, 0]) + (P[2, 0] - P[1, 0]) * (gy - P[2, 1])) / d
        l1 = ((P[2, 1] - P[0, 1]) * (gx - P[2, 0]) + (P[0, 0] - P[2, 0]) * (gy - P[2, 1])) / d
        l2 = 1 - l0 - l1
        inside = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
        if not inside.any():
            continue
        z = l0 * depth[a] + l1 * depth[b] + l2 * depth[c]
        sub = zbuf[y0:y1 + 1, x0:x1 + 1]
        win = inside & (z > sub)
        if not win.any():
            continue
        u = l0 * uv[a, 0] + l1 * uv[b, 0] + l2 * uv[c, 0]
        v = l0 * uv[a, 1] + l1 * uv[b, 1] + l2 * uv[c, 1]
        # (extract.py's uv are glTF's: v from the picture's top row)
        px = (np.mod(u, 1.0) * tw).astype(int).clip(0, tw - 1)
        py = (np.mod(v, 1.0) * th).astype(int).clip(0, th - 1)
        n = l0[..., None] * nn[a] + l1[..., None] * nn[b] + l2[..., None] * nn[c]
        n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-9
        sl = (slice(y0, y1 + 1), slice(x0, x1 + 1))
        cc = col[sl]
        cc[win] = np.concatenate([tx[py, px][win][:, :3], np.ones((win.sum(), 1))], 1)
        nr = nrm[sl]
        nr[win] = np.concatenate([n[win] * 0.5 + 0.5, np.ones((win.sum(), 1))], 1)
        ids[sl][win] = lid
        sub[win] = z[win]


if __name__ == '__main__':
    which = sys.argv[1:] or ['coconut', 'royal']
    if 'coconut' in which:
        coconut()
    if 'royal' in which:
        royal()
