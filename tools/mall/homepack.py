"""The mall's second pack: every model that came with its look baked (tools/mall/home.py, home.mjs), each a colour, a normal and a shine picture, the names of real
makers wiped off and African Star Engineering's put on, laid in squares on a few sheets.

    uv run --offline --no-project --with numpy --with scipy --with pillow python tools/mall/homepack.py [--geo] [--front name … --out folder]

Writes public/textures/mall_home.bin (as mall_goods.bin's meshes: positions, normals, uvs with the sheet's number in the whole part of u, four bytes a corner), and
mall_home_{color,normal,orm}.ktx2 with their halves, and src/mall/home.json. The shine picture: red what is shut in, green rough, blue 0 its copy's own colour, 128 as
painted, 255 metal. The four bytes: how much of it is lit, its rough, its metal and its own colour on the whole, for the preset that reads no shine picture."""
import json
import re
import struct
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[2]
D, PACKS = ROOT / 'pipeline/cache/mall/home', ROOT / 'pipeline/cache/mall/packs'
SIDE = 2048
sys.path.insert(0, str(Path(__file__).parent))
from homepicks import DULL, PICKED, SCREENS, WIPES, STAMPS, OLD, HUNG, PAIRS  # noqa: E402
from homepaint import PAINT  # noqa: E402


def level(d, name, count):
    """the step of the remesher's that came to `count` triangles, made from the source as it is now (the one with the largest picture): positions, normals, uvs, triangles, its pictures"""
    src, made = d / f'{name}_src.bin', []
    for q in d.glob(f'{name}_*.bin'):
        asked = q.stem[len(name) + 1:]
        if asked.isdigit() and (not src.exists() or q.stat().st_mtime >= src.stat().st_mtime):
            with q.open('rb') as f:
                made.append((struct.unpack('<II', f.read(12)[4:])[1] // 3, q.with_name(f'{q.stem}_color.rgba').stat().st_size, int(asked)))
    # (never the nearest: what was asked for and what came of it differ, and a lighter one than was looked at went out on 29 Dec 2026)
    if not any(m[0] == count for m in made):
        raise SystemExit(f'{name}: no step of {count} triangles from its present source; there are {sorted({m[0] for m in made})}')
    count = max(m for m in made if m[0] == count)[2]
    b = (d / f'{name}_{count}.bin').read_bytes()
    nv, ni = struct.unpack('<II', b[4:12])
    f = np.frombuffer(b, '<f4', nv * 8, 12).astype(float)
    tex = {}
    for k in ('color', 'normal', 'orm', 'mask'):
        q = d / f'{name}_{count}_{k}.rgba'
        if q.exists():
            a = np.fromfile(q, 'u1')
            s = round((len(a) / 4) ** .5)
            tex[k] = a.reshape(s, s, 4)[..., :3].copy()
    return f[:nv * 3].reshape(-1, 3), f[nv * 3:nv * 6].reshape(-1, 3), f[nv * 6:].reshape(-1, 2), np.frombuffer(b, '<u4', ni, 12 + nv * 32).astype(np.int64).reshape(-1, 3), tex


def places(p, u, t, px):
    """where on the model each spot of its picture is, and which way it faces there (nan: nothing)"""
    at, to = np.full((px, px, 3), np.nan), np.zeros((px, px, 3))
    for a, b, c in t:
        q, w = u[[a, b, c]] * px - .5, p[[a, b, c]]
        n = np.cross(w[1] - w[0], w[2] - w[0])
        n /= max(np.linalg.norm(n), 1e-20)
        lo, hi = np.floor(q.min(0) - 1.5).astype(int).clip(0, px - 1), np.ceil(q.max(0) + 1.5).astype(int).clip(0, px - 1)
        x, y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
        e = np.array([q[1] - q[0], q[2] - q[0]]).T
        det = np.linalg.det(e)
        if abs(det) < 1e-9:
            continue
        s = np.linalg.solve(e, np.stack([x.ravel() - q[0, 0], y.ravel() - q[0, 1]]))
        # (a spot and a half past its edge too: the gutter is painted with it)
        slack = 1.5 / np.sqrt(abs(det))
        k = (s[0] > -slack) & (s[1] > -slack) & (s.sum(0) < 1 + slack)
        inside = (s[0] >= 0) & (s[1] >= 0) & (s.sum(0) <= 1)
        yy, xx = y.ravel()[k], x.ravel()[k]
        put = inside[k] | np.isnan(at[yy, xx, 0])
        at[yy[put], xx[put]] = (w[0] + s[:1, k][:, put].T * (w[1] - w[0]) + s[1:, k][:, put].T * (w[2] - w[0]))
        to[yy[put], xx[put]] = n
    return at, to


# a face as one stands before it: which way it looks, its right and its up
FACES = {'front': ((0, 0, -1), (-1, 0, 0), (0, 1, 0)), 'top': ((0, 1, 0), (-1, 0, 0), (0, 0, 1)), 'left': ((1, 0, 0), (0, 0, -1), (0, 1, 0)), 'back': ((0, 0, 1), (1, 0, 0), (0, 1, 0))}


def on(face, at, to, tilt=.5):
    n, r, u = (np.array(v, float) for v in FACES[face])
    q = np.nan_to_num(at, nan=1e9)
    return ~np.isnan(at[..., 0]) & (to @ n > tilt), q @ r, q @ u, q @ n


STAR = [np.array(re.findall(r'([\d.]+) ([\d.]+)', ring), float) for ring in re.search(r' d="([^"]+)"', (ROOT / 'pipeline/cache/mall/african-star-logo.svg').read_text() if (ROOT / 'pipeline/cache/mall/african-star-logo.svg').exists() else next((ROOT / 'pipeline/cache').rglob('african-star-logo.svg')).read_text()).group(1).split('Z') if ring.strip()]


def art(what, tall=256):
    """a mark, white on nothing: the star, the name, or both side by side"""
    lo = np.concatenate(STAR).min(0)
    k = tall / np.ptp(np.concatenate(STAR)[:, 1])
    star = Image.new('L', (round(np.ptp(np.concatenate(STAR)[:, 0]) * k), tall))
    for q in STAR:
        ImageDraw.Draw(star).polygon([tuple((v - lo) * k) for v in q], fill=255)
    if what == 'star':
        return star
    font = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', round(tall * (.62 if what == 'both' else .9)))
    word = 'AFRICAN STAR' if what in ('both', 'name') else what
    w = round(font.getlength(word))
    im = Image.new('L', ((star.width + round(tall * .28) if what == 'both' else 0) + w + 8, tall))
    if what == 'both':
        im.paste(star, (0, 0))
    ImageDraw.Draw(im).text((im.width - w - 4, tall / 2), word, font=font, fill=255, anchor='lm')
    return im


def cash(w=1344, h=1144):
    """the bank's machine waiting for a card: its name, what it asks, and what each answer costs"""
    f = lambda px, bold=False: ImageFont.truetype(f'/System/Library/Fonts/Supplemental/Arial{" Bold" if bold else ""}.ttf', px)
    im = Image.new('RGB', (w, h), (247, 239, 224))
    g = ImageDraw.Draw(im)
    g.rectangle([0, 0, w, 220], fill=(107, 29, 42))
    g.rectangle([0, 220, w, 232], fill=(217, 164, 65))
    g.text((w / 2, 112), 'Last National Bank', font=f(112, True), fill=(251, 238, 211), anchor='mm')
    g.text((w / 2, 350), 'Please insert your card', font=f(96, True), fill=(60, 26, 32), anchor='mm')
    g.text((w / 2, 450), 'We already know your balance.', font=f(58), fill=(120, 88, 84), anchor='mm')
    for k, (what, fee) in enumerate((('Withdraw', 5), ('Balance', 10), ('Regret', 20))):
        y = 560 + k * 178
        g.rounded_rectangle([110, y, w - 110, y + 142], 26, fill=(107, 29, 42))
        g.text((170, y + 71), what, font=f(80, True), fill=(251, 238, 211), anchor='lm')
        # (the cedi sign is drawn: the face has none)
        n = f(80, True)
        x = w - 170 - n.getlength(f'{fee}.00')
        g.text((x, y + 71), f'{fee}.00', font=n, fill=(240, 196, 96), anchor='lm')
        c = x - 14 - n.getlength('C')
        g.text((c, y + 71), 'C', font=n, fill=(240, 196, 96), anchor='lm')
        g.line([(c + n.getlength('C') * .54, y + 28), (c + n.getlength('C') * .54, y + 114)], fill=(240, 196, 96), width=8)
    return np.asarray(im)


def marked(name, p, u, t, tex):
    """a level's pictures with a real maker's marks wiped off and ours laid on, by where things are on the model itself; or all of it painted anew (homepaint.py)"""
    if name in PAINT:
        for k in tex:
            tex[k] = np.asarray(Image.fromarray(tex[k]).resize((len(tex[k]) * 2,) * 2, Image.BICUBIC))
        at, to = places(p, u, t, len(tex['color']))
        PAINT[name](tex, at, to, art)
        return
    if name in DULL:
        way, rough, metal = DULL[name]
        k = np.ones(tex['orm'].shape[:2], bool)
        if way:
            at, to = (np.nan_to_num(q) for q in places(p, u, t, len(tex['color'])))
            if way == 'x':
                k = abs(to[..., 0]) > .6
            else:                                        # (the mirror: inside the black frame on the back wall)
                k = ~((at[..., 2] > .9) & (at[..., 0] > -.75) & (at[..., 0] < .77) & (at[..., 1] > 1.09) & (at[..., 1] < 2.6))
        tex['orm'][k, 1] = np.maximum(tex['orm'][k, 1], round(rough * 255))
        if not metal:
            tex['orm'][k, 2] = 0
    if name in SCREENS:
        face, x0, y0, x1, y1, what = SCREENS[name]
        ok, x, y, _ = on(face, *places(p, u, t, len(tex['color'])))
        in_ = ok & (x > x0) & (x < x1) & (y > y0) & (y < y1)
        pic = {'cash': cash}[what]()
        # (shrunk first to about the picture's own spots, so its letters stay even)
        k = max(1, round(pic.shape[1] / max(1, np.sqrt(in_.sum() * (x1 - x0) / (y1 - y0)))))
        pic = np.asarray(Image.fromarray(pic).resize((pic.shape[1] // k, pic.shape[0] // k), Image.BOX))
        tex['color'][in_] = pic[((y1 - y[in_]) / (y1 - y0) * pic.shape[0]).astype(int).clip(0, pic.shape[0] - 1), ((x[in_] - x0) / (x1 - x0) * pic.shape[1]).astype(int).clip(0, pic.shape[1] - 1)]
        tex['mask'][in_, 1] = 255
        tex['normal'][in_] = (128, 128, 255)
    todo = WIPES.get(name, []) + STAMPS.get(name, [])
    if not todo:
        return
    px = len(tex['color'])
    at, to = places(p, u, t, px)
    flat = {'normal': (128, 128, 255)}
    for face, x0, y0, x1, y1, *how in WIPES.get(name, []):
        ok, x, y, _ = on(face, at, to)
        in_ = ok & (x > x0) & (x < x1) & (y > y0) & (y < y1)
        if not in_.any():
            continue
        # (each spot takes what is just outside the patch, left and right of it, or above and under it)
        side = ok & ~in_
        tree, col = cKDTree(np.column_stack([x[side], y[side]])), {k: tex[k][side].astype(float) for k in ('color', 'orm')}
        g, upright = 6e-3, 'y' in how
        a, b = (np.column_stack([x[in_], np.full(in_.sum(), v)]) if upright else np.column_stack([np.full(in_.sum(), v), y[in_]]) for v in ((y0 - g, y1 + g) if upright else (x0 - g, x1 + g)))
        s = ((y[in_] - y0) / (y1 - y0) if upright else (x[in_] - x0) / (x1 - x0))[:, None]
        for k in col:
            c = [np.median(col[k][tree.query(v, 9)[1]], axis=1) for v in (a, b)]
            tex[k][in_] = np.round(c[1] if 'r' in how else c[0] * (1 - s) + c[1] * s)
        tex['normal'][in_] = flat['normal']
    for face, what, cx, cy, wide, colour, rough, metal, *how in STAMPS.get(name, []):
        ok, x, y, z = on(face, at, to)
        im = art(what)
        tall = wide * im.height / im.width
        # (as many spots of the mark as the picture can show: shrunk first, so it stays even)
        dens = np.median(np.linalg.norm(np.diff(at, axis=1), axis=2)[(ok[:, 1:] & ok[:, :-1])]) if ok.any() else 1
        w = max(8, min(im.width, round(wide / max(dens, 1e-6) * 1.6)))
        m = np.asarray(im.resize((w, max(4, round(w * tall / wide))), Image.LANCZOS), float) / 255
        i, j = ((x - cx) / wide + .5) * m.shape[1] - .5, (.5 - (y - cy) / tall) * m.shape[0] - .5
        in_ = ok & (i > -.5) & (j > -.5) & (i < m.shape[1] - .5) & (j < m.shape[0] - .5)
        i, j = i[in_], j[in_]
        i0, j0 = np.floor(i).astype(int), np.floor(j).astype(int)
        fi, fj = i - i0, j - j0
        g = lambda jj, ii: m[jj.clip(0, m.shape[0] - 1), ii.clip(0, m.shape[1] - 1)]
        a = ((g(j0, i0) * (1 - fi) + g(j0, i0 + 1) * fi) * (1 - fj) + (g(j0 + 1, i0) * (1 - fi) + g(j0 + 1, i0 + 1) * fi) * fj)[:, None]
        tex['color'][in_] = np.round(tex['color'][in_] * (1 - a) + np.array(colour) * a)
        tex['orm'][in_] = np.round(tex['orm'][in_] * (1 - a) + np.array([255, rough * 255, metal * 255]) * a)
        if 'mask' in tex:
            tex['mask'][in_] = np.round(tex['mask'][in_] * (1 - a))


def made(job):
    """a model's two levels, ready to lay on the sheets"""
    id_, d, name, near, far, sides, old = job
    out = []
    for count, side in zip((near, far), sides or (0, 0)):
        p, n, u, t, tex = level(d, name, count)
        orm = tex['orm']
        if old:                                          # (the restaurant's packs: their red said what takes its copy's colour)
            own, lit = (orm[..., 0] < 128).astype(float), np.zeros(orm.shape[:2])
            orm[..., 0] = 255
        marked(name, p, u, t, tex)
        px, orm = len(tex['color']), tex['orm']
        if not old:
            own, lit = tex['mask'][..., 0] / 255, tex['mask'][..., 1] / 255
            if name == 'shoe-heels':                     # (white outside: the copy's colour; its insole and sole stay)
                c = tex['color'].astype(float)
                own = ((c.min(-1) > 150) & (np.ptp(c, axis=-1) < 24)).astype(float)
        metal = orm[..., 2] / 255
        orm[..., 2] = np.round(np.where(own > .5, 128 * (1 - own), 128 + 127 * metal))
        # what each corner is on the whole
        c = (u[t].mean(1) * px).astype(int).clip(0, px - 1)
        at = c[:, 1], c[:, 0]
        s = np.zeros((len(p), 5))
        for k, v in enumerate((lit, orm[..., 1] / 255, metal, own)):
            np.add.at(s[:, k], t.reshape(-1), np.repeat(v[at], 3))
        np.add.at(s[:, 4], t.reshape(-1), 1)
        surf = np.round(255 * s[:, :4] / np.maximum(s[:, 4:], 1))
        if px < (side or 0):
            raise SystemExit(f'{name}: its step of {count} has a picture of {px}, not the {side} picked: step it again with --px={side}')
        if side and side < px:
            for k in tex:
                tex[k] = np.asarray(Image.fromarray(tex[k]).resize((side, side), Image.BOX))
            px, orm = side, tex['orm']
        if name in PAIRS:                                # (a shoe's other foot, the same one turned over)
            gap = PAIRS[name]
            m = np.array([-1, 1, 1])
            q = p - [(p[:, 0].min() + p[:, 0].max()) / 2, 0, 0]
            half = np.ptp(q[:, 0]) / 2 + gap / 2
            t = np.concatenate([t, t[:, ::-1] + len(p)])
            p, n, u, surf = np.concatenate([q + [half, 0, 0], q * m - [half, 0, 0]]), np.concatenate([n, n * m]), np.concatenate([u, u]), np.concatenate([surf, surf])
        if name.startswith(HUNG):
            p = p - [0, p[:, 1].max(), 0]
        out.append((p, n, u, surf, t, px, {k: tex[k] for k in ('color', 'normal', 'orm')}))
    return id_, out


def fronts(names, out):
    """a model's near level as one stands before it, a metre marked in tenths: for finding where its marks are"""
    for name in names:
        face = 'front'
        if ':' in name:
            name, face = name.split(':')
        p, n, u, t, tex = level(D, name, PICKED[name][0])
        if '--raw' not in sys.argv:
            marked(name, p, u, t, tex)
        px = len(tex['color'])
        at, to = places(p, u, t, px)
        ok, x, y, z = on(face, at, to, .3)
        lo, hi = np.array([x[ok].min(), y[ok].min()]), np.array([x[ok].max(), y[ok].max()])
        k = 1000 / (hi - lo).max()
        w, h = (np.ceil((hi - lo) * k).astype(int) + 1)
        gx, gy = np.meshgrid(np.arange(w), np.arange(h))
        o = np.argsort(z[ok])
        d, i = cKDTree(np.column_stack([x[ok], y[ok]])).query(np.column_stack([gx.ravel() / k + lo[0], hi[1] - gy.ravel() / k]), 6)
        zz = z[ok][i]
        best = i[np.arange(len(i)), np.where(d < 2.5 * d[:, :1] + 1e-3, zz, -1e9).argmax(1)]
        im = Image.fromarray(tex['color'][ok][best].reshape(h, w, 3))
        g = ImageDraw.Draw(im)
        for axis in (0, 1):
            step = 10 ** np.floor(np.log10((hi - lo).max())) / 10
            for v in np.arange(np.ceil(lo[axis] / step), hi[axis] / step) * step:
                q = round((v - lo[0]) * k) if axis == 0 else round((hi[1] - v) * k)
                g.line([(q, 0), (q, 12)] if axis == 0 else [(0, q), (12, q)], fill=(255, 0, 255), width=2)
                if round(v / step) % 5 == 0:
                    g.text((q + 2, 12) if axis == 0 else (14, q - 5), f'{v:.3f}', fill=(255, 0, 255))
        im.save(Path(out) / f'{name}_{face}.png')
        print(name, face, lo.round(3), hi.round(3))


def laid(tiles):
    """squares, the largest first, each into the next free place of its own size: where each goes (sheet, x, y) and how many sheets"""
    free, sheets, where = {}, 0, {}
    for key, px in sorted(tiles, key=lambda q: (-q[1], str(q[0]))):
        s = px
        while s <= SIDE and not free.get(s):
            s *= 2
        if s > SIDE:
            free.setdefault(SIDE, []).append((sheets, 0, 0))
            sheets, s = sheets + 1, SIDE
        l, x, y = free[s].pop(0)
        while s > px:
            s //= 2
            free.setdefault(s, []).extend([(l, x + s, y), (l, x, y + s), (l, x + s, y + s)])
        where[key] = (l, x, y)
    return where, sheets


def main():
    jobs = [(name, D, name, *PICKED[name][:2], PICKED[name][2:], False) for name in PICKED] + [(f'pack-{name}', PACKS, name, near, far, (), True) for name, (near, far) in OLD.items()]
    with ProcessPoolExecutor(6) as pool:
        things = list(pool.map(made, jobs))
    where, sheets = laid([((id_, k), q[5]) for id_, two in things for k, q in enumerate(two)])
    pics = {k: np.full((sheets, SIDE, SIDE, 3), v, np.uint8) for k, v in (('color', 120), ('normal', (128, 128, 255)), ('orm', (255, 160, 128)))}
    out, table = [b'MHD1', struct.pack('<I', len(things))], []
    for id_, two in things:
        row = {'id': id_}
        for k, (p, n, u, surf, t, px, tex) in enumerate(two):
            l, x, y = where[id_, k]
            for q in pics:
                pics[q][l, y:y + px, x:x + px] = tex[q]
            v = np.column_stack([l + (x + u[:, 0].clip(0, 1) * px) / SIDE, (y + u[:, 1].clip(0, 1) * px) / SIDE])
            nn = np.column_stack([np.round(n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9) * 127), np.zeros(len(n))])
            out.append(struct.pack('<II', len(p), t.size) + p.astype('<f4').tobytes() + nn.clip(-127, 127).astype('i1').tobytes() + v.astype('<f4').tobytes() + surf.clip(0, 255).astype('u1').tobytes() + t.astype('<u4').tobytes())
            row[('near', 'far')[k]] = len(t)
        row['size'] = np.ptp(two[0][0], axis=0).round(3).tolist()
        table.append(row)
    (ROOT / 'public/textures/mall_home.bin').write_bytes(b''.join(out))
    (ROOT / 'src/mall/home.json').write_text(json.dumps({'sheets': sheets, 'meshes': table}, separators=(',', ':')) + '\n')
    # (their numbers for the shops' own code: goods.json's first, the new ones after them)
    known = [q['id'] for q in json.loads((ROOT / 'src/mall/goods.json').read_text())['meshes']]
    new = [q for q in table if q['id'] not in known]
    (ROOT / 'wasm/accra-mall/src/home.rs').write_text('//! Written by tools/mall/homepack.py: the outside models\' numbers after the first pack\'s meshes (stock.rs), and how wide, high and deep each is.\n'
        + '\n'.join(f"pub const {q['id'].upper().replace('-', '_')}: usize = {len(known) + i};" for i, q in enumerate(new)) + f'\npub const PAST: usize = {len(known) + len(new)};\n'
        + '#[rustfmt::skip]\npub const SIZE: [[f32; 3]; ' + str(len(new)) + '] = [' + ', '.join(f"[{', '.join(f'{v:.3f}' for v in q['size'])}]" for q in new) + '];\n')
    print(len(things), 'models on', sheets, 'sheets,', sum(map(len, out)) // 1024, 'KB of meshes')
    if '--geo' in sys.argv:
        return
    tmp = D / 'sheets'
    tmp.mkdir(exist_ok=True)
    jobs, basisu = [], str(ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu')
    how = {'color': ['-q', '255', '-comp_level', '2', '-srgb'], 'normal': ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '3.0', '-ktx2_zstandard_level', '18', '-linear', '-normal_map'], 'orm': ['-q', '255', '-comp_level', '2', '-linear']}
    for k, a in pics.items():
        for tag, side in (('', SIDE if k != 'orm' else SIDE // 2), ('_small', SIDE // 2 if k != 'orm' else SIDE // 4)):
            files = []
            for l in range(sheets):
                f = tmp / f'{k}{l}{tag}.png'
                im = Image.fromarray(a[l])
                (im if side == SIDE else im.resize((side, side), Image.BOX)).save(f, compress_level=1)
                files += ['-file', str(f)]
            jobs.append([basisu, '-ktx2', *how[k], '-mipmap', '-tex_type', '2darray', *files, '-output_file', str(ROOT / f'public/textures/mall_home_{k}{tag}.ktx2')])
    for two in (jobs[i:i + 2] for i in range(0, len(jobs), 2)):
        if any(q.wait() for q in [subprocess.Popen(j, stdout=subprocess.DEVNULL) for j in two]):
            raise SystemExit('not encoded')
    print({f.name: f.stat().st_size // 1024 for f in sorted((ROOT / 'public/textures').glob('mall_home*'))}, 'KB')


if __name__ == '__main__':
    if '--front' in sys.argv:
        k = sys.argv.index('--front')
        o = sys.argv.index('--out')
        fronts([a for a in sys.argv[k + 1:] if not a.startswith('--') and a != sys.argv[o + 1]], sys.argv[o + 1])
    else:
        main()
