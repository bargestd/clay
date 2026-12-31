"""Models whose own pictures were not good enough, given new ones: every spot of the picture painted by where on the model it is (homepack.py `places`), twice as fine as it
was baked. Each takes the level's pictures (colour, normal, shine: red shut in, green rough, blue metal; mask: green lit) and what homepack.py knows of the place."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont

F = lambda px, bold=True: ImageFont.truetype(f'/System/Library/Fonts/Supplemental/Arial{" Bold" if bold else ""}.ttf', px)


def grain(at, size, seed=0):
    """an even noise fixed to the model, -1 to 1, of lumps `size` m across"""
    q = np.nan_to_num(at) / size + 100
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    def h(a, b, c):
        n = (a * 73856093) ^ (b * 19349663) ^ (c * 83492791) ^ (seed * 2654435)
        n = ((n ^ (n >> 13)) * 1274126177) & 0x7fffffff
        return (n >> 8 & 0xffff) / 32767.5 - 1
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                out = out + h(i[..., 0] + a, i[..., 1] + b, i[..., 2] + c) * (f[..., 0] if a else 1 - f[..., 0]) * (f[..., 1] if b else 1 - f[..., 1]) * (f[..., 2] if c else 1 - f[..., 2])
    return out


def laid_on(tex, ok, x, y, cx, cy, wide, im, rough, lit=False):
    """a picture (RGBA) on a face, `wide` m across"""
    tall = wide * im.height / im.width
    in_ = ok & (abs(x - cx) < wide / 2) & (abs(y - cy) < tall / 2)
    if not in_.any():
        return
    dx = np.abs(np.diff(x, axis=1))[ok[:, 1:] & ok[:, :-1]]
    dy = np.abs(np.diff(y, axis=1))[ok[:, 1:] & ok[:, :-1]]
    w = int(np.clip(wide / np.median(np.hypot(dx, dy)) * 1.5, 8, im.width))
    m = np.asarray(im.resize((w, max(4, round(w * im.height / im.width))), Image.LANCZOS), float)
    i = (((x[in_] - cx) / wide + .5) * m.shape[1]).astype(int).clip(0, m.shape[1] - 1)
    j = ((.5 - (y[in_] - cy) / tall) * m.shape[0]).astype(int).clip(0, m.shape[0] - 1)
    c, a = m[j, i, :3], m[j, i, 3:] / 255
    tex['color'][in_] = tex['color'][in_] * (1 - a) + c * a
    tex['orm'][in_] = tex['orm'][in_] * (1 - a) + np.array([255, rough * 255, 0]) * a
    if lit:
        tex['mask'][in_, 1] = np.maximum(tex['mask'][in_, 1], (a[:, 0] * c.max(1)).clip(0, 255))


def cooler(tex, at, to, art):
    """The water dispenser: silver steel sides and frame, a gloss black front, a stainless alcove with chrome taps, a red and a blue lever, a slotted tray, a lit display; and the bank's own notice"""
    x, y, z = (np.nan_to_num(at[..., k], nan=9.) for k in range(3))
    sx, has = -x, ~np.isnan(at[..., 0])                      # (as one stands before it: right is -x)
    front, side, up, back = to[..., 2] < -.5, abs(to[..., 0]) > .6, to[..., 1] > .6, to[..., 2] > .6
    c, o, m = np.zeros(at.shape), np.zeros(at.shape), np.zeros(at.shape)
    fine, broad, tiny = grain(at, .004), grain(at, .11, 3), grain(at, .0021, 5)
    was = tex['orm'][..., 0] / 255

    def paint(where, colour, rough, metal=0., speck=0., wear=0.):
        k = where & has
        c[k] = np.array(colour, float) * (1 + speck * tiny[k] + wear * broad[k])[:, None]
        o[k] = np.stack([was[k] * 255, 255 * (rough + .05 * broad[k] + .03 * fine[k]), np.full(k.sum(), 255. * metal)], -1)

    # its sheet steel, powder coated: silver, a little darker and duller toward the floor where mops and shoes meet it
    paint(has, (171, 174, 177), .4, .0, .035, .02)
    low = has & (y < .22) & (y > .03)
    s = np.clip((.22 - y) / .19, 0, 1) ** 2 * (.6 + .4 * broad)
    c[low] *= (1 - .16 * s[low])[:, None]
    # the back: a grey plate and the black grid behind it
    paint(back & (y < 1.17), (96, 98, 101), .6, 0, .05, .04)
    paint(back & (abs(x) < .137) & (y > .255) & (y < .87), (26, 27, 29), .55, 0, .06, .05)
    # the front between its silver edges: black, glossy, with the smears a cloth leaves; the lower half a door with a gap all round
    face = front & (z < -.185) & (abs(x) < .166) & (y > .03) & (y < 1.18)
    paint(face, (19, 20, 23), .17, 0, .03, .1)
    o[face, 1] += 255 * .1 * np.clip(grain(at * [1, .35, 1], .05, 9)[face], 0, 1)
    gap = face & (((abs(abs(x) - .162) < .0022)) | ((abs(y - .648) < .0022)) | (abs(y - .036) < .0022))
    paint(gap, (4, 4, 5), .8)
    paint((abs(x) < .09) & (y > 1.035) & (y < 1.172) & (z < -.206) & ~front, (10, 11, 13), .2)
    # its lid, the collar the bottle stands in and the foot
    paint(y > 1.176, (34, 36, 39), .34, 0, .04)
    paint(y > 1.214, (15, 15, 16), .62)
    paint(y < .031, (17, 17, 18), .75, 0, .1, .1)
    # the alcove: black cheeks, a brushed steel back that is duller where it is splashed
    deep = (abs(x) < .134) & (y > .69) & (y < 1.004) & (z > np.where(front, -.2, -.2145)) & (z < -.05) & ~back & ~((z < -.2) & (abs(x) > .13))
    paint(deep, (24, 25, 27), .3, 0, .04)
    wall = deep & front & (z > -.1)
    brush = grain(at * [1, .02, 1], .0023, 7)
    paint(wall, (178, 181, 184), .3, 1)
    c[wall] *= (1 + .05 * brush[wall])[:, None]
    o[wall, 1] += 255 * (.07 * brush[wall] + .12 * np.clip((.8 - y[wall]) / .1, 0, 1))
    # the taps: a black spout, a chrome body, a lever to press
    tap = (abs(abs(x) - .06) < .031) & (y > .85) & (y < .975) & (z < -.094) & (z > -.185)
    paint(tap, (22, 22, 24), .35)
    paint(tap & (y > .897), (205, 207, 210), .14, 1)
    paint(tap & (y > .937) & (sx < 0), (200, 22, 20), .25)
    paint(tap & (y > .937) & (sx > 0), (18, 84, 196), .25)
    # the tray: a black lip, and a steel grid with slots over what is spilt
    tray = (abs(x) < .145) & (y > .645) & (y < .716) & (z < -.05) & (up | (z < -.208) | (y < .69)) & ~back
    paint(tray, (20, 20, 22), .4, 0, .04)
    grid = tray & up
    paint(grid, (186, 188, 191), .28, 1)
    slot = grid & (np.mod(x, .0125) < .0055) & (abs(x) < .115)
    paint(slot, (7, 7, 8), .9)
    # the door's pull
    paint(front & (abs(x) < .0125) & (y > .195) & (y < .36) & (z < -.212), (208, 210, 213), .18, 1)
    pull = (abs(x) < .0135) & (y > .195) & (y < .36) & (z < -.2135)
    paint(pull, (208, 210, 213), .18, 1)
    for k, v in (('color', c), ('orm', o), ('mask', m)):
        tex[k] = v
    ok = has & front & (z < -.185)
    arch = ok & (y > 1.04) & (y < 1.165) & ((x / .078) ** 2 + (np.maximum(y - 1.046, 0) / .114) ** 2 < 1)
    tex['color'][arch] = (8, 9, 11)
    tex['orm'][arch] = (255, 20, 0)
    # how hot, how cold, and three lamps
    im = Image.new('RGBA', (560, 420), (0, 0, 0, 0))
    g = ImageDraw.Draw(im)
    for q, what, col in ((140, '94°', (255, 92, 58)), (426, '6°', (96, 186, 255))):
        g.text((q, 300), what, font=F(158), fill=col + (255,), anchor='mm')
    for q, col in ((190, (70, 235, 120)), (280, (255, 178, 40)), (370, (90, 180, 255))):
        g.ellipse([q - 20, 92, q + 20, 132], fill=col + (255,))
    laid_on(tex, arch, sx, y, 0, 1.092, .128, im, .1, lit=True)
    im = Image.new('RGBA', (1000, 110), (0, 0, 0, 0))
    g = ImageDraw.Draw(im)
    g.text((205, 55), 'HOT', font=F(104), fill=(236, 74, 58, 255), anchor='mm')
    g.text((795, 55), 'COLD', font=F(104), fill=(92, 164, 246, 255), anchor='mm')
    laid_on(tex, ok, sx, y, 0, 1.0225, .19, im, .3)
    # its maker's name on the door, in silver
    a = np.asarray(art('both'))
    star = Image.fromarray(np.dstack([np.full(a.shape, 214, 'u1'), np.full(a.shape, 217, 'u1'), np.full(a.shape, 220, 'u1'), a]))
    laid_on(tex, ok, sx, y, 0, .595, .19, star, .25)
    # and what the bank has to say about it, on a sheet of paper taped to the door
    im = Image.new('RGBA', (720, 460), (244, 241, 232, 255))
    g = ImageDraw.Draw(im)
    g.rectangle([0, 0, 719, 92], fill=(107, 29, 42, 255))
    g.text((360, 47), 'NOTICE', font=F(72), fill=(251, 238, 211, 255), anchor='mm')
    g.text((360, 190), 'Water is free', font=F(98), fill=(38, 30, 32, 255), anchor='mm')
    g.text((360, 340), 'Cup:  C 5.00', font=F(100), fill=(107, 29, 42, 255), anchor='mm')
    n = F(100)
    q = 360 - n.getlength('Cup:  C 5.00') / 2 + n.getlength('Cup:  ') + n.getlength('C') * .54
    g.line([(q, 288), (q, 392)], fill=(107, 29, 42, 255), width=10)
    laid_on(tex, ok, sx, y, .062, .47, .142, im, .85)
    for k in tex:
        tex[k] = np.round(np.clip(tex[k], 0, 255)).astype('u1')


PAINT = {'cooler': cooler}
