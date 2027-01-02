"""Loom's sheet, cut out of its own pictures (tools/npc/cabinsheet.py)"""
from cabinsheet import *

# how large each surface is on the sheet (px of 2,048)
SIZES = dict(dash=(2048, 402), top=(1024, 256), rim=(1024, 88), hub=(640, 312), screens=(1024, 200), door=(816, 560), console=(232, 640), seat=(384, 376), side=(232, 384), padside=(336, 96), back=(352, 416), pad=(376, 352),
               head=(400, 184), bench=(720, 328), benchpad=(720, 152), valance=(384, 144), roof=(248, 400), visor=(304, 128), lamp=(256, 80), floor=(256, 256), rear=(416, 200), plain=(64, 256))


def TOP_H1(p):
    # the slot the glass is cleared by; a speaker under its mesh; the air bag's lid; a vent in each corner
    p.slats(p.far(.5, 46, 480, 9, 9), 15, 0); d = p.far(.50, 170, 118, 34, 34); m = 1 - step(-6, 0, d); q = np.minimum(np.hypot((p.X / 9 + (np.floor(p.Y / 7.8) % 2) * .5) % 1 - .5, (p.Y / 7.8) % 1 - .5) * 9, 9); hole = (1 - step(1.7, 3.3, q)) * m; p.h -= 2.5 * hole; p.dark = np.maximum(p.dark, .8 * hole); p.groove(d)
    p.groove(p.far(.765, 300, 165, 92, 26))
    for u, s in ((.075, 1), (.925, -1)): p.slats(p.far(u, 255, 46, 24, 12, s * -.5), 13, s * .55)


def paint():
    s = Sheet('H1')
    sand = lambda a: step(.10, .2, (a[..., 0] - a[..., 2]) / (lum(a) + .02)) * step(.25, .4, lum(a))
    copper = lambda a: step(.42, .6, (a[..., 0] - a[..., 2]) / (lum(a) + .02))
    def cloth(a, plain=.62, pk=FINE):                          # the sand is woven, the slate is the soft plastic, the copper is metal
        w, c = sand(a), copper(a); return plain + (.93 - plain) * w * (1 - c) - (plain - .33) * c, np.where(c > .5, NONE, np.where(w > .5, CLOTH, pk))
    w, h = s.flat('door'); a = clean(cut('H1-door', [(268, 268), (786, 284), (772, 607), (306, 607)], w, h))
    # (its opener and its pull are painted out: Kobina, 31 Dec 2026, "we can ignore the door inner knobs")
    a = without(without(a, (.54, .10, .832, .335), -.022), (.572, .28, .815, .56)); s.put('door', a, *cloth(a))
    w, h = s.flat('seat'); a = even(clean(cut('H1-seats', [(231, 97), (384, 247)], w, h))); a = capped(a); s.put('seat', a, .93, CLOTH); y0, y1, x0, x1 = (np.array([.08, .2, .25, .75]) * [h, h, w, w]).astype(int); oat = a[y0:y1, x0:x1].mean((0, 1)); y0, y1 = int(.6 * h), int(.9 * h); slate_ = a[y0:y1, x0:x1].mean((0, 1)); cut_ = (lum(oat[None, None]) * lum(slate_[None, None]))[0, 0] ** .5
    tone = lambda a: like(like(a, blur(lum(a), 1.5) > cut_, oat), blur(lum(a), 1.5) <= cut_, slate_ * .92)   # (the side and the back in the front's own cloth)
    w, h = s.flat('back'); a = capped(clean(cut('H1-seats', [(227, 420), (389, 612)], w, h)), .05); s.put('back', tone(a), .93, CLOTH)
    # the seat from its side: the back's, from its front edge to its rear; the cushion's, from the back to the knees
    w, h = s.flat('side'); a = crisp(between('H1-seats', [(102.0, 765.3, 780.6), (111.4, 750.0, 784.0), (127.6, 742.8, 785.7), (146.7, 735.5, 784.4), (170.1, 720.2, 777.2), (191.3, 710.0, 765.3), (212.6, 704.5, 756.4), (233.8, 704.5, 749.1), (252.6, 710.9, 744.9)], w, h)); n = h * 2 // 5; a = np.concatenate([a[:n], clean(a[n:])], 0); s.put('side', tone(a), .93, CLOTH)
    w, h = s.flat('padside'); a = crisp(between('H1-seats', [(699.4, 257.7, 263.6), (671.8, 251.7, 264.9), (637.8, 245.3, 264.5), (603.7, 244.9, 265.7), (588.9, 251.7, 269.6)], w, h, True)); s.put('padside', a, .93, CLOTH)
    w, h = s.flat('head'); a = np.concatenate([clean(cut('H1-seats', [(279, 37), (337, 91)], w // 2, h)), clean(cut('H1-seats', [(275, 354), (340, 411)], w // 2, h))], 1); s.put('head', a, .93, CLOTH)
    w, h = s.flat('pad'); t = int(h * .74); a = np.concatenate([even(clean(cut('H1-seats', [(236, 156), (380, 240)], w, t)), .7), clean(cut('H1-seats', [(238, 258), (380, 289)], w, h - t))], 0); s.put('pad', a, .93, CLOTH)
    w, h = s.flat('bench'); a = clean(cut('H1-seats', [(527, 408), (842, 548)], w, h)); s.put('bench', a, .93, CLOTH)
    w, h = s.flat('benchpad'); a = clean(cut('H1-seats', [(511, 570), (856, 624)], w, h)); s.put('benchpad', a, .93, CLOTH)
    w, h = s.flat('valance'); a = crisp(between('H1-seats', [(749.1, 273.8, 278.5), (741.9, 257.7, 285.7), (729.2, 253.4, 295.1), (714.3, 256.0, 299.3), (680.3, 269.6, 302.7), (629.3, 268.7, 302.7), (603.7, 274.7, 298.5), (596.1, 279.8, 289.1)], w, h, True)); s.put('valance', a, .6, FINE)
    # the dash as it is without its screens: the soft top goes on behind them (its right half, turned round)
    w, h = s.flat('dash'); f = .33; h0 = round(h / (1 - f)); a = clean(cut('H1-dash', [(45, 85), (955, 352)], w, h0)); full, h = h, h0
    u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    m = step(.125, .138, u) * (1 - step(.62, .635, u)) * step(.128, .14, v) * (1 - step(.47, .495, v))
    # (its own look a hand's width to the left of them and to the right, one run into the other; the grain of the right side over it)
    c0, c1 = [blur(a[:, int(x0 * w):int(x1 * w)], 1).mean(1, keepdims=True) for x0, x1 in ((.095, .118), (.642, .70))]
    t = step(.12, .64, u)[..., None]; g = a[:, int(.65 * w):int(.79 * w)]; g = g - blur(g, 8); g = np.concatenate([g, g[:, ::-1]] * 4, 1)[:, :w]
    a = a * (1 - m[..., None]) + (c0 * (1 - t) + c1 * t + g) * m[..., None]
    # (and even along it: the studio's light left it in clouds)
    m = (step(.10, .14, u) * (1 - step(.93, .96, u)) * step(.40, .415, v) * (1 - step(.47, .485, v)))[..., None]; run = lambda q, z: nd.gaussian_filter1d(q, z, axis=1, mode='nearest'); a = a * (1 - m + m * run(blur(a, 2), 260) / (run(blur(a, 2), 5) + .01))
    a = toned(a, .33, .36)[-full:]; s.put('dash', a, *cloth(a)); top(s, a, .925, TOP_H1)
    w, h = s.flat('screens'); s.put('screens', screens(cut('H1-dash', [(173, 122), (607, 208)], w, h) * .55), .16, NONE, h=np.zeros((h, w)))
    w, h = s.flat('rim'); a = healed(crisp(unrolled('H1-dash', (272, 553.5), (147, 138, 2.7), 13.5, w, h)), .515, .575, .62); s.put('rim', wrapped(a), .5, VINYL)
    w, h = s.flat('hub'); a = clean(cut('H1-dash', [(135, 510), (410, 642)], w, h)); s.put('hub', a, *cloth(a, .5))
    w, h = s.flat('console'); a = clean(cut('H1-dash', [(664, 392), (793, 749)], w, h)); s.put('console', a, *cloth(a, .5))
    # (a knitted cloth with nothing on it: its colour is the picture's, its knit as fine one way as the other)
    w, h = s.flat('roof'); a = cut('H1-roof', [(262, 330), (742, 620)], w, h); s.put('roof', knit(a.mean((0, 1)), w, h, .011), .95, NAP, h=np.zeros((h, w)))
    w, h = s.flat('visor'); s.put('visor', cut('H1-roof', [(222, 127), (421, 115), (416, 170), (233, 181)], w, h), .8, NAP, mm=.4)   # (inside its own edge, under the arm and the clip)
    w, h = s.flat('lamp'); s.put('lamp', cut('H1-roof', [(448, 119), (552, 149)], w, h), .35, NONE)
    t = Tall()
    # the firewall's seal; the wings, the strut towers and their caps, the rails the bonnet shuts on, the backs of the lamps
    t.box([(95, 120), (905, 120), (890, 187), (765, 206), (240, 206), (110, 187)], 268)
    t.box([(32, 271), (75, 253), (217, 316), (185, 452), (81, 443), (45, 362)], 95, paint=True); t.box([(78, 178), (226, 192), (238, 253), (217, 320), (113, 292), (74, 253)], 190, paint=True); t.box([(880, 285), (950, 250), (965, 330), (945, 380)], 120, paint=True)
    t.box([(782, 197), (927, 190), (946, 253), (886, 292), (796, 262)], 190, paint=True); t.box([(-5, 150), (74, 160), (34, 330), (-5, 345)], 236, paint=True); t.box([(926, 160), (1005, 150), (1005, 350), (962, 332)], 236, paint=True)
    for x in (155, 854): t.disc(x, 213, 27, 204); t.disc(x, 206, 13, 214, 10)
    t.box([(-5, 380), (30, 384), (85, 440), (140, 500), (185, 566), (155, 650), (60, 560)], 205); t.box([(925, 440), (980, 380), (1005, 380), (1005, 420), (960, 540), (850, 640), (800, 566), (850, 505)], 205)
    # the motor under its cover, its mount, the pots, the battery with its clamp, the fuse box
    t.box([(282, 249), (538, 249), (573, 289), (577, 434), (533, 492), (280, 492), (243, 441), (266, 289)], 226, soft=3); t.box([(262, 470), (555, 470), (540, 515), (285, 515)], 190, 110)
    t.box([(122, 398), (165, 385), (230, 368), (238, 420), (208, 482), (178, 485), (172, 420)], 125); t.box([(135, 500), (182, 495), (186, 560), (150, 565)], 130); t.disc(151, 484, 22, 188, 6)
    t.box([(629, 205), (683, 205), (683, 272), (633, 272)], 172); t.disc(661, 233, 22, 200, 5); t.disc(648, 283, 17, 120)
    t.box([(700, 280), (789, 273), (831, 395), (716, 409)], 196); t.box([(716, 405), (831, 393), (831, 455), (722, 465)], 190, 90); t.box([(683, 262), (742, 296)], 212); t.tube([(703, 332), (760, 326), (824, 332)], 7, 208, 212, 208)
    t.box([(827, 285), (922, 283), (944, 385), (872, 395), (835, 342)], 210); t.box([(836, 385), (942, 380), (930, 432), (850, 436)], 200, 100)
    # what runs over and between them: the orange leads, the coolant's pot and hoses
    t.box([(578, 362), (614, 414)], 165); t.tube([(597, 346), (628, 362), (651, 398), (656, 452), (646, 497), (653, 528)], 9.5, 172, 178, 168, 150, 120); t.tube([(556, 465), (549, 502), (520, 529), (452, 536), (384, 536), (350, 562)], 10, 150, 168, 165, 160, 150)
    t.tube([(588, 455), (592, 500), (615, 540), (635, 570)], 15, 110, 118, 100); t.tube([(660, 479), (610, 484), (592, 520), (550, 543)], 9, 172, 168, 150, 140); t.tube([(785, 484), (818, 488), (823, 511), (791, 545)], 9, 165, 160, 130, 110)
    t.tube([(580, 285), (600, 292), (598, 318), (575, 320)], 9, 140, 145, 140); t.tube([(248, 285), (215, 330), (175, 355), (118, 372), (110, 420), (140, 470)], 6, 175, 165, 150, 130, 120); t.tube([(392, 246), (402, 222), (450, 215)], 10, 150, 165, 160)
    t.box([(658, 453), (785, 453), (783, 538), (662, 538)], 188, soft=3); t.disc(708, 463, 22, 214, 5); t.box([(675, 535), (775, 570)], 150)
    # the panel across the front, the catch let into it
    t.box([(150, 563), (850, 563), (880, 760), (120, 760)], 250); t.hole([(462, 622), (480, 606), (545, 615), (567, 655), (565, 682), (490, 680), (488, 655), (462, 652)], 205)
    engine(s, 'H1-bonnet', [(70, 165), (930, 165), (905, 690), (95, 690)], t, .55); lid(s, True)
    w, h = s.flat('floor'); a = cut('H1-boot', [(300, 500), (556, 500), (560, 606), (250, 606)], w, h); s.put('floor', knit(a.mean((0, 1)) * .95, w, h, .06), .97, TUFT, h=np.zeros((h, w)))
    w, h = s.flat('rear'); a = cut('H1-boot', [(240, 318), (756, 318), (712, 482), (290, 482)], w, h); s.put('rear', a, .96, NAP)
    slate, dark = '#3b4046', '#25282c'
    swatches(s, [(slate, .62, FINE), ('#b9aa8e', .93, CLOTH), ('#c4c2ba', .95, NAP), ('#b46a43', .33, NONE), ('#17191b', .55, FINE), ('#9ea2a5', .3, NONE), (dark, .7, FINE), ('#404449', .93, CLOTH),
        ('#e8732a', .5, NONE), ('#d9d6c8', .45, NONE), ('#050607', .9, NONE), ('#2c2f33', .97, NAP), ('#8d9095', .5, NONE), ('#c0281e', .5, NONE), (slate, .5, NONE), ('#6d7074', .4, NONE)])
    return s
