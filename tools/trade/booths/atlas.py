"""Where each picture of the booths' four layers lies (1024 px; x, y, width, height, with 8 px of gutter round each), and how
many metres it shows, read by the painter (tex.py) and the builder (booths.py). 19 Dec 2026.

  0 metal   1 wood and block   2 signs and print   3 food and goods"""
S = 1024
AT = {
    # painted steel (its paint is the stand's colour; rust, dust and bare metal its own)
    'cont': (0, 8, 8, 1008, 400), 'steel': (0, 8, 424, 440, 592), 'clad': (0, 464, 424, 552, 280), 'roof': (0, 464, 720, 552, 296),
    'boards': (1, 8, 8, 496, 448), 'pboards': (1, 520, 8, 496, 448), 'slats': (1, 8, 472, 560, 544), 'ply': (1, 584, 472, 280, 280),
    'block': (1, 880, 472, 136, 96), 'leaves': (1, 880, 584, 136, 168), 'plank': (1, 584, 768, 432, 64), 'planks': (1, 584, 848, 432, 104),
    'rusty': (1, 584, 968, 432, 48),
    'solar': (2, 8, 8, 240, 320), 'rates': (2, 264, 8, 232, 320), 'agent': (2, 512, 8, 352, 112), 'notice1': (2, 880, 8, 136, 176),
    'notice2': (2, 880, 200, 136, 176), 'cico': (2, 512, 136, 352, 72), 'mcash': (2, 512, 224, 352, 56), 'alu': (2, 624, 344, 240, 32),
    'joint': (2, 8, 344, 600, 200), 'menu': (2, 624, 392, 392, 152), 'noodlesign': (2, 8, 560, 600, 160), 'waakyesign': (2, 624, 560, 392, 160),
    'phone': (2, 8, 736, 480, 56), 'till': (2, 504, 736, 160, 120), 'posters': (2, 680, 736, 336, 120), 'prov1': (2, 8, 808, 480, 104),
    'prov2': (2, 8, 928, 480, 88), 'shop1': (2, 504, 872, 512, 64), 'shop2': (2, 504, 952, 512, 64),
    **{f'dish{i}': (3, 8 + 184 * i, 8, 168, 168) for i in range(5)}, 'husk': (3, 928, 8, 88, 168),
    **{k: (3, 8 + 168 * i, 192, 152, 152) for i, k in enumerate(('friedrice', 'jollof', 'waakye', 'stew', 'spag', 'chicken'))},
    'eggs': (3, 8, 360, 152, 152), 'fish': (3, 176, 360, 152, 152), 'fridge': (3, 344, 360, 232, 464), 'carton1': (3, 592, 360, 200, 136),
    'carton2': (3, 808, 360, 208, 136), 'packs': (3, 592, 512, 424, 136), 'bagtop': (3, 8, 528, 320, 232), 'bagside': (3, 8, 776, 320, 88),
    'cartons': (3, 592, 664, 424, 160), 'sweets': (3, 8, 880, 480, 136), 'oil': (3, 504, 880, 512, 136),
}


def layer(k):
    return AT[k][0]


def uv(k, part=(0, 0, 1, 1)):
    """a chart's rectangle, or a part of it (u0, v0, u1, v1; v down)"""
    _, x, y, w, h = AT[k]
    return ((x + part[0] * w) / S, (y + part[1] * h) / S, (x + part[2] * w) / S, (y + part[3] * h) / S)


def overlaps():
    bad = []
    n = list(AT.items())
    for i, (a, (l, x, y, w, h)) in enumerate(n):
        if x < 8 or y < 8 or x + w > S - 8 or y + h > S - 8:
            bad.append((a, 'out of the layer'))
        for b, (m, p, q, r, s) in n[i + 1:]:
            if l == m and x < p + r + 16 and p < x + w + 16 and y < q + s + 16 and q < y + h + 16:
                bad.append((a, b))
    return bad


if __name__ == '__main__':
    print(overlaps() or 'every chart has its gutter')
