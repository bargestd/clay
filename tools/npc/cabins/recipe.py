"""What every design's sheet has in common (tools/npc/cabinsheet.py; docs/research/car-interiors/RECIPE.md): a design's own file is a table of where each surface lies in its
pictures (CUTS), what it is made of, what is painted out, and this lays it all on the sheet. H1 and M1 were made by hand before it, piece by piece, and stay as they are."""
from cabinsheet import *

# a car's sheet: how large each surface is (px of 2,048). A design changes what its own pictures need (its dash's height is its picture's)
CAR = dict(dash=(2048, 512), top=(1024, 256), rim=(1024, 88), hub=(560, 400), screens=(880, 200), door=(736, 448), console=(232, 640), seat=(384, 376), side=(232, 384), padside=(336, 96), back=(352, 416), pad=(376, 352),
           head=(400, 184), bench=(640, 296), benchpad=(640, 136), valance=(384, 144), roof=(248, 256), visor=(304, 128), lamp=(256, 80), floor=(256, 256), rear=(416, 200), plain=(64, 256))
MAP, SPEED = (.5378, .13, .9753, .9), (.0234, .13, .427, .9)       # the two displays on `screens`: a slab's `part`


def area(w, h, *polys):
    """where on a surface something is: polygons in parts of it"""
    m = Image.new('L', (w * 2, h * 2))
    for p in polys: ImageDraw.Draw(m).polygon([(x * w * 2, y * h * 2) for x, y in p], fill=255)
    return nd.gaussian_filter(np.asarray(m.resize((w, h), Image.BOX), np.float32) / 255, .8)


def hue(c, tol=.10):
    """a mask of one colour, whatever the light on it: how near a spot's colour is to `c` once both are as bright"""
    c = hexc(c); c = c / (lum(c[None, None])[0, 0] + .02)
    return lambda a: 1 - step(tol, tol * 2, np.abs(blur(a, .8) / (lum(blur(a, .8))[..., None] + .02) - c).max(-1))


def made_of(a, ro, kind, rules=()):
    """how a surface shines and its grain, place by place: `ro`, `kind`, and over them (a mask or what makes one, ro, kind) in turn"""
    r, k = np.full(a.shape[:2], ro, np.float32), np.full(a.shape[:2], kind, np.uint8)
    for m, ro_, kind_ in rules: m = m(a) if callable(m) else m; r = r * (1 - m) + ro_ * m; k = np.where(m > .5, kind_, k)
    return r, k


def copied(a, src, to, flip=False):
    """a piece of a surface (its box in parts of it) laid over another place of the same size, its edges run in: a thing hidden there shows as its twin does"""
    h, w = a.shape[:2]; x0, y0, x1, y1 = [round(q * s) for q, s in zip(src, (w, h, w, h))]; X, Y = round(to[0] * w), round(to[1] * h); p = a[y0:y1, x0:x1]; p = p[:, ::-1] if flip else p; H, W = p.shape[:2]
    y, x = np.mgrid[0:H, 0:W]; m = (step(0, .09, np.minimum(y, H - 1 - y) / H) * step(0, .09, np.minimum(x, W - 1 - x) / W))[..., None]; o = a.copy(); o[Y:Y + H, X:X + W] = o[Y:Y + H, X:X + W] * (1 - m) + p * m; return o


def shut(a, thr=.7, grow=4):
    """the wall seen through a thing (between a wheel's spokes) filled with what is round it, dark: `clean` takes only what is joined to the edge"""
    m = nd.binary_dilation((blur(lum(a), .8) > thr) & (np.ptp(blur(a, .8), -1) < .14), iterations=grow); i = nd.distance_transform_edt(m, return_distances=False, return_indices=True); return np.where(m[..., None], blur(a[i[0], i[1]], 3) * .55, a).astype(np.float32)


def evened(a, box, over=.12):
    """a stretch of a dash with the studio's light out of it: even along it, as dark at one end as at the other (its box in parts of the picture; `over`: how long the light is, of its width)"""
    h, w = a.shape[:2]; v, u = np.mgrid[0:h, 0:w]; u, v = (u + .5) / w, (v + .5) / h; m = (step(box[0], box[0] + .02, u) * (1 - step(box[2] - .02, box[2], u)) * step(box[1] - .01, box[1] + .01, v) * (1 - step(box[3] - .02, box[3], v)))[..., None]
    soft = lambda z: nd.gaussian_filter1d(blur(a, 2), z * w, axis=1, mode='nearest'); return np.clip(a * (1 - m + m * soft(over) / (soft(.003) + .01)), 0, 1).astype(np.float32)


def run(a, box, take, side=.05):
    """a stretch of a surface as another place of it is, all the way down (`take`: from where to where across it): for what is the same along it, a dash between two of its vents"""
    h, w = a.shape[:2]; x0, y0, x1, y1 = [round(q * s) for q, s in zip(box, (w, h, w, h))]; i, j = [round(q * w) for q in take]; p = a[y0:y1, i:j]; p = np.concatenate([p, p[:, ::-1]] * (2 + (x1 - x0) // (2 * (j - i))), 1)[:, :x1 - x0]; c = blur(p, 2).mean(1, keepdims=True); p = c + (p - blur(p, 5))
    y, x = np.mgrid[0:y1 - y0, 0:x1 - x0]; m = (step(0, side, np.minimum(x, x1 - x0 - 1 - x) / (x1 - x0)) * (step(0, .06, (y1 - y0 - 1 - y) / (y1 - y0)) if y1 < h else 1))[..., None]; o = a.copy(); o[y0:y1, x0:x1] = o[y0:y1, x0:x1] * (1 - m) + np.clip(p, 0, 1) * m; return o


def car(d, C, *, plastic=(.62, FINE), cloth=(.93, CLOTH), rules=None, fix=None, sizes=None, face=.2, sil=.925, tone=(.2, .3), form=None, shine=None, roof=None, floor=None, blocks=None, bay=((70, 135), (930, 135), (930, 690), (70, 690)), bay_ro=.55, cap=.02, bare=None, mat=True, swatch=()):
    """the whole of a design's sheet. `C`: its CUTS. `plastic`, `cloth`: what the hard parts and the seats are (roughness, grain). `rules`: by surface, what else is on it (made_of). `fix`: by surface, what is
    done to its picture before it is laid (painted out, brought to one tone). `bare`: a mask of the picture's own body paint under the bonnet, which the vehicle's takes the place of. `form`: the dash's top (Plan). `blocks`: what stands up under the bonnet (Tall)."""
    s = Sheet(d); rules, fix = rules or {}, fix or {}; S, D = f'{d}-seats', f'{d}-dash'
    def lay(n, a, base): a = fix[n](a) if n in fix else a; s.put(n, a, *made_of(a, *base, rules.get(n, rules.get('*seat', ()) if base is cloth else ()))); return a
    def flat(n, pic_=S, q=None): w, h = s.flat(n); return clean(cut(pic_, q or C[n], w, h))
    # the seats: the front, and everything else in its cloth's tone (`tones`: the two spots of the front its side and its back are brought to are the design's `fix`)
    lay('seat', capped(even(flat('seat'))), cloth); lay('back', capped(flat('back'), cap), cloth)
    for n in ('side', 'padside', 'valance'):
        w, h = s.flat(n); a = crisp(between(S, C[n], w, h, n != 'side'))
        if n == 'side': m = h * 2 // 5; a = np.concatenate([a[:m], clean(a[m:])], 0)
        lay(n, a, plastic if n == 'valance' else cloth)
    w, h = s.flat('head'); a, b = clean(cut(S, C['head'], w // 2, h)), clean(cut(S, C['headback'], w // 2, h)); q = np.s_[h // 4:-h // 4, w // 8:-w // 8]; b = np.clip(b * (np.median(a[q], (0, 1)) / np.median(b[q], (0, 1))), 0, 1).astype(np.float32); lay('head', np.concatenate([a, b], 1), cloth)    # (its back in its front's tone)
    w, h = s.flat('pad'); t = int(h * .74); lay('pad', np.concatenate([even(clean(cut(S, C['pad'], w, t)), .7), clean(cut(S, C['padfront'], w, h - t))], 0), cloth)
    lay('bench', flat('bench'), cloth); lay('benchpad', flat('benchpad'), cloth)
    # the dash from its lip down; its top is a picture of its own
    w, h = s.flat('dash'); h0 = round(h / (1 - face)); a = clean(cut(D, C['dash'], w, h0)); a = fix['dash'](a) if 'dash' in fix else a; a = toned(a, *tone)[-h:]
    s.put('dash', a, *made_of(a, *plastic, rules.get('dash', ()))); top(s, a, sil, form or (lambda p: p.slats(p.far(.5, 46, 480, 9, 9), 15, 0)))
    if 'screens' in s.rect: w, h = s.flat('screens'); s.put('screens', screens(np.full((h, w, 3), .012, np.float32)), .16, NONE, h=np.zeros((h, w)))
    w, h = s.flat('rim'); a = unrolled(D, C['wheel'], numbers(d)['wheel']['rim'], C['tube'], w, h); a = fix['rim'](a) if 'rim' in fix else a; s.put('rim', wrapped(a, .4), *(shine or (.5, VINYL)))
    lay('hub', shut(flat('hub', D)), plastic); lay('door', toned(flat('door', f'{d}-door'), .03, .14, .7), plastic)
    if 'console' in s.rect: lay('console', flat('console', D), plastic)
    for n in ('stack', 'phone'):
        if n in s.rect: lay(n, flat(n, D), plastic if n == 'stack' else (.2, NONE))
    # the ceiling: its cloth's colour, off a clear piece of it; the visor, the lamp
    w, h = s.flat('roof'); a = cut(f'{d}-roof', C['roof'], w, h); c = np.median(a, (0, 1)); s.put('roof', knit(c, w, h, .011), *(roof or (.95, NAP)), h=np.zeros((h, w)))
    w, h = s.flat('visor'); s.put('visor', cut(f'{d}-roof', C['visor'], w, h), .8, NAP, mm=.4); w, h = s.flat('lamp'); s.put('lamp', cut(f'{d}-roof', C['lamp'], w, h), .35, NONE)
    # the carpet, off a clear piece of the boot's; the back of the rear seats
    w, h = s.flat('floor'); a = cut(f'{d}-boot', C['floor'], w, h); c = np.median(a, (0, 1)); s.put('floor', knit(c * .95, w, h, .06), *(floor or (.97, TUFT)), h=np.zeros((h, w)))
    if 'rear' in s.rect: w, h = s.flat('rear'); a = cut(f'{d}-boot', C['rear'], w, h); a = fix['rear'](a) if 'rear' in fix else a; s.put('rear', a, .96, NAP)
    # under the bonnet: a few blocks for what stands highest; the picture does the rest
    t = Tall(); blocks and blocks(t); engine(s, f'{d}-bonnet', list(bay), t, bay_ro, bare); lid(s, mat)
    # plain colours, by the kit's places: 0 the hard plastic, 1 the seats' cloth, 2 the ceiling, 3 the accent, 4 near black, 5 chrome, 6 the dark plastic (the column, the console's sides), 7 dark cloth,
    # 8 a lamp's orange, 9 pale plastic, 10 black, 11 the sides' carpet, 12 mid grey, 13 red, 14 hard and smooth, 15 the seat's frame
    swatches(s, swatch); return s


def numbers(d): return json.load(open(f'{NUMBERS}{d}.json'))
def cells(plastic, cloth, ceiling, accent, dark, carpet, *, cloth_kind=CLOTH, cloth_ro=.93):
    """the sixteen plain colours of a car (swatches), from its own six"""
    return [(plastic, .62, FINE), (cloth, cloth_ro, cloth_kind), (ceiling, .95, NAP), (accent, .4, NONE), ('#17191b', .55, FINE), ('#9ea2a5', .3, NONE), (dark, .7, FINE), (cloth, cloth_ro, cloth_kind), ('#e8732a', .5, NONE), ('#d9d6c8', .45, NONE), ('#050607', .9, NONE), (carpet, .97, NAP),
            ('#8d9095', .5, NONE), ('#c0281e', .5, NONE), (plastic, .5, NONE), ('#6d7074', .4, NONE)]
