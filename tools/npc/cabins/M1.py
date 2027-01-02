"""Mate's sheet, cut out of its own pictures (tools/npc/cabinsheet.py)"""
from cabinsheet import *

# how large each surface is on the sheet (px of 2,048)
SIZES = dict(dash=(2048, 510), top=(1024, 256), rim=(1024, 88), hub=(640, 284), stack=(704, 464), door=(704, 472), sdoor=(880, 416), seat=(336, 344), side=(168, 336), padside=(336, 80), back=(312, 408), pad=(336, 320),
               head=(368, 136), valance=(256, 96), cloth=(704, 96), roof=(480, 368), floor=(168, 416), screens=(984, 200), plain=(64, 256))


def TOP_M1(p):
    # two slots along the glass; the deep tray over the radio, two ribs across it; a shallow one before the passengers; the hood over the dials; a vent in each corner
    for u in (.345, .665): p.slats(p.far(u, 40, 205, 8, 8), 14, 0)
    d = p.far(.515, 235, 205, 92, 24); m = p.pit(d, 34, 16, .62); p.h += 1.5 * np.exp(-((d - 3) / 4) ** 2)
    for u in (.44, .59): r = np.exp(-((p.X - u * p.wide) / 5) ** 2) * (1 - step(-22, -10, d)); p.h += 12 * r; p.dark *= 1 - .5 * r
    d = p.far(.79, 245, 168, 100, 30); p.pit(d, 10, 14, .22); p.h += 1.2 * np.exp(-((d - 3) / 4) ** 2)
    p.groove(p.far(.215, 330, 186, 190, 60), 2.2, 2.5)
    for u, s in ((.055, 1), (.945, -1)): p.slats(p.far(u, 270, 48, 24, 12, s * -.3), 13, s * .7)


def glass():
    """its two screens (1 Jan 2027, in place of its round dials, the old radio and a phone on a stand): the driver's between two arcs, the middle's with the way on a map.
    What moves on them when it is driven lies over this (`live` in M1.json; src/workers/instruments.ts): a place changed here is changed there"""
    from U2 import Drawn
    w, h = SIZES['screens']; d = Drawn(w, h, '#06090c', 4); blue, sun, dim, ink, card = '#58b8f0', '#f0a13c', '#8896a0', '#eef2f4', '#131b21'
    for x, n, t, c, to, big in ((116, '0', 'km/h', blue, 142, 50), (404, '0.8', 'x1000', sun, 168, 40)): d.arc(x, 104, 86, 140, 400, '#24303a', 10); d.arc(x, 104, 86, 140, to, c, 10); d.text(x, 97, n, big); d.text(x, 134, t, 14, dim)
    d.text(260, 32, '14:20', 21); d.text(260, 88, 'N', 46, blue); d.text(260, 130, '0.0 km', 15, dim); d.text(260, 152, 'N 0\u00b0', 13, dim); d.box(222, 174, 298, 179, '#24303a', 2); d.box(222, 174, 272, 179, '#4fc39a', 2)
    d.way((534, 6, 842, 192), '#17222a', '#3b4b56', blue, 8); d.box(545, 17, 633, 43, '#0a0f13', 7); d.text(589, 30, '350 m', 15.5)
    d.box(850, 6, 978, 62, card, 8); d.text(914, 34, '14:20', 27); d.box(850, 70, 978, 192, card, 8); d.box(861, 81, 897, 117, sun, 6); d.disc(879, 99, 9, '#5a3a10'); d.text(906, 91, 'Highlife', 13.5, an='lm'); d.text(906, 108, '90.5 FM', 11.5, dim, 'lm')
    d.box(861, 134, 967, 137, '#33414b', 1); d.box(861, 134, 915, 137, sun, 1); d.poly([(907, 153), (907, 175), (925, 164)], ink); d.poly([(882, 155), (882, 173), (868, 164)], dim); d.poly([(947, 155), (947, 173), (961, 164)], dim); return d.done()


def paint():
    s = Sheet('M1')
    blue = lambda a: step(.12, .3, (a[..., 2] - a[..., 0]) / (lum(a) + .05)); orange = lambda a: step(.35, .7, (a[..., 0] - a[..., 2]) / (lum(a) + .05))
    def vinyl(a): o = orange(a); return .42 + .5 * o, np.where(o > .5, CLOTH, VINYL)
    w, h = s.flat('seat'); a = even(clean(cut('M1-seats', [(658, 407), (792, 543)], w, h))); mid = lambda w: (np.abs((np.arange(w) + .5) / w - .5) < .36)[None, :]; a = capped(only(a, np.maximum(blue(a), orange(a) * mid(w)))); s.put('seat', a, *vinyl(a)); hide = a[int(.4 * h):int(.7 * h), int(.08 * w):int(.18 * w)].mean((0, 1))   # (the blue every other piece of the seat is brought to)
    w, h = s.flat('back'); a = capped(clean(cut('M1-seats', [(165, 421.5), (290, 578)], w, h)), .02); s.put('back', like(a, blue(a), hide * .85), .42, VINYL)   # (from under the front's cloth: that comes over the top with the front)
    # (its side above the arm rest that hides the rest of it; the cushion's as its front is)
    w, h = s.flat('side'); a = crisp(between('M1-seats', [(96.9, 652.6, 634.4), (104.2, 659.9, 633.5), (111.4, 664.1, 633.9), (127.6, 670.5, 636.1), (144.6, 676.0, 641.2), (167.9, 682.0, 648.0)], w, h)); a = only(a, blue(a)); s.put('side', like(a, np.ones((h, w)), hide), .42, VINYL)
    w, h = s.flat('padside'); a = cut('M1-seats', [(664, 556), (786, 582)], w, h); s.put('padside', like(only(a, blue(a)), np.ones((h, w)), hide * .9), .42, VINYL)
    w, h = s.flat('valance'); x, y = np.meshgrid(np.arange(w) / w, np.arange(h) / h); s.relief('valance', hexc('#2b2c2e'), 6 * step(.02, .08, np.minimum(x, 1 - x)) * step(.05, .2, np.minimum(y, 1 - y)) + 5 * step(.26, .28, x) * step(-.6, -.58, -x) * step(.34, .4, y) * step(-.6, -.54, -y), .6, FINE, 1.4)
    w, h = s.flat('head'); a = clean(cut('M1-seats', [(696, 354), (754, 398)], w // 2, h)); c = cut('M1-seats', [(688, 468), (762, 523)], w // 2, h); a = c / blur(c, 9) * blur(a, 9)
    a = np.concatenate([a, clean(cut('M1-seats', [(198, 360), (257, 405)], w // 2, h))], 1).astype(np.float32); s.put('head', a, *vinyl(a))
    w, h = s.flat('pad'); t = int(h * .76); a, b = cut('M1-seats', [(662, 440), (789, 540)], w, t), cut('M1-seats', [(663, 557), (786, 582)], w, h - t); a = np.concatenate([only(a, np.maximum(blue(a), orange(a) * mid(w))), only(b, blue(b))], 0); s.put('pad', a, *vinyl(a))
    w, h = s.flat('sdoor'); a = cut('M1-door', [(166, 292), (836, 622)], w, h); b = blue(a); s.put('sdoor', a, .45, np.where(b > .5, VINYL, NONE))
    w, h = s.flat('dash'); f = .195; h0 = round(h / (1 - f)); a = clean(cut('M1-dash', [(25, 66), (974, 350)], w, h0), thr=.79)
    # (the phone stands on the dash as a thing of its own: the picture's goes, and its lead)
    g = (.20, .04, .33, .10); a = without(without(a, (.352, .125, .414, .30), 0, g, take=1), (.376, .485, .402, .62), 0, g); a = toned(a, .20, .32)
    # (the folded cloth in its middle tray, out: the tray's own dark back, drawn down over it)
    y0, y1, x0, x1 = [round(q * z) for q, z in ((.322, h0), (.527, h0), (.577, w), (.675, w))]; b = a[round(.303 * h0):round(.337 * h0), x0:x1]; i = np.linspace(0, b.shape[0] - 1, y1 - y0).round().astype(int); Y, X = np.mgrid[0:y1 - y0, 0:x1 - x0]; m = (step(0, 5, np.minimum(X, x1 - x0 - 1 - X)) * step(0, 4, np.minimum(Y, y1 - y0 - 1 - Y)))[..., None]; a = a.copy(); a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - m) + b[i] * (1 + .35 * (Y / (y1 - y0)) ** 2)[..., None] * m
    a = a[-h:]; s.put('dash', a, .6, FINE); top(s, a, .905, TOP_M1)
    w, h = s.flat('stack'); a = clean(cut('M1-dash', [(345, 236), (672, 458)], w, h)); s.put('stack', a, .58, FINE)
    w, h = s.flat('rim'); a = crisp(unrolled('M1-dash', (247, 569), (150, 147, 2.0), 11.5, w, h)); s.put('rim', wrapped(a, .22), .5, VINYL)
    w, h = s.flat('hub'); a = clean(cut('M1-dash', [(100, 530), (395, 660)], w, h)); s.put('hub', a, .5, VINYL)
    # the ceiling without its rails (they are parts of their own): what is on either side drawn across
    w, h = s.flat('roof'); a = cut('M1-roof', [(130, 40), (870, 711)], w, h)
    for x0, x1 in ((205, 246), (490, 531)):
        i0, i1 = [round((z / 740) * w) for z in (x0, x1)]; t = np.linspace(0, 1, i1 - i0)[None, :, None]; c = blur(a, 3); a[:, i0:i1] = (c[:, i0 - 4:i0 - 3] * (1 - t) + c[:, i1 + 3:i1 + 4] * t) * (1 + .018 * noise(i1 - i0, h, .7, x0)[..., None])
    s.put('roof', a, .85, NAP, mm=.5)
    t = Tall()
    # the firewall, its seal; the wings, the strut towers, the rails, the panel across the front
    t.box([(50, 90), (950, 90), (950, 141), (50, 141)], 268); t.box([(75, 140), (925, 140), (925, 215), (75, 215)], 175, 70)
    t.box([(58, 291), (237, 313), (241, 416), (215, 528), (152, 514), (112, 420)], 100, paint=True); t.box([(76, 213), (188, 217), (212, 286), (197, 315), (58, 288)], 195, paint=True); t.box([(805, 213), (916, 217), (936, 286), (876, 315), (794, 288)], 195, paint=True)
    t.box([(-5, 130), (72, 140), (32, 330), (22, 545), (-5, 545)], 240, paint=True); t.box([(930, 140), (1005, 130), (1005, 545), (978, 545), (964, 330)], 240, paint=True); t.box([(215, 290), (300, 300), (265, 640), (200, 620)], 70, paint=True)
    t.box([(-5, 525), (30, 530), (100, 575), (250, 628), (300, 642), (700, 642), (750, 628), (900, 575), (975, 530), (1005, 525), (1005, 760), (-5, 760)], 244, paint=True)
    for x in (130, 867): t.disc(x, 235, 28, 214); t.disc(x, 227, 13, 226, 8)
    # the engine: its rocker cover, the runners either side, the throttle, the pipes to it
    t.box([(429, 232), (496, 228), (510, 286), (508, 432), (492, 449), (425, 449), (414, 429), (420, 286)], 218, soft=3); t.disc(444, 385, 22, 238, 5); t.box([(400, 300), (545, 300), (540, 470), (405, 470)], 150)
    t.box([(362, 285), (390, 285), (395, 420), (355, 425), (345, 380)], 188, soft=4); t.tube([(365, 300), (420, 300)], 13, 168, 160); t.tube([(372, 420), (400, 432), (418, 428)], 16, 165, 160); t.tube([(345, 375), (326, 400), (335, 440)], 15, 150, 120, 90)
    t.tube([(541, 205), (543, 286), (541, 385)], 11, 206, 208, 200); t.box([(555, 288), (612, 353)], 196); t.disc(580, 275, 21, 200, 6); t.tube([(545, 432), (581, 411), (603, 382), (608, 356)], 17, 160, 165, 160)
    t.tube([(402, 330), (430, 318), (470, 312), (530, 320)], 4, 212, 226, 226, 212); t.box([(545, 445), (625, 445), (625, 495), (550, 495)], 150); t.disc(612, 455, 16, 176, 4)
    # the breather, the coolant's hoses, the belt's wheels, the fan and the radiator
    t.tube([(612, 317), (644, 317), (662, 349), (666, 402), (668, 440), (688, 483), (720, 532), (745, 592)], 31, 212, 216, 214, 208, 200, 188); t.tube([(456, 462), (483, 483), (514, 496), (603, 496), (644, 510), (666, 536), (672, 590)], 18, 178, 190, 194, 190, 184)
    t.tube([(398, 243), (420, 212), (465, 203), (514, 210), (534, 243)], 12, 190, 200, 200, 190); t.tube([(552, 225), (556, 196), (590, 192), (625, 225), (690, 232)], 11, 170, 176, 170, 160); t.tube([(656, 214), (664, 250), (672, 300), (664, 320)], 9, 195, 170, 140)
    t.disc(349, 483, 42, 168, 6); t.disc(340, 537, 20, 158); t.disc(465, 530, 43, 118); t.disc(599, 536, 32, 128); t.tube([(330, 520), (465, 508), (610, 518)], 5, 150, 152, 150)
    t.box([(365, 595), (385, 570), (440, 552), (500, 548), (560, 553), (615, 572), (642, 595)], 200, soft=2); t.box([(297, 590), (700, 590), (702, 640), (297, 640)], 210); t.box([(249, 597), (278, 590), (293, 606), (290, 662), (252, 664)], 252); t.box([(712, 594), (742, 590), (755, 610), (755, 664), (714, 660)], 252)
    # the pots, the battery with its clamp, the fuse box, the wiper's motor, the brakes
    t.disc(230, 335, 36, 186); t.disc(224, 297, 22, 210, 5); t.tube([(218, 358), (200, 405), (170, 425), (135, 445)], 9, 175, 160, 150, 160); t.tube([(255, 375), (258, 420), (245, 470), (265, 530), (300, 585)], 11, 165, 150, 140, 130, 110)
    t.box([(34, 420), (148, 436), (155, 536), (90, 556), (30, 505)], 184, soft=3); t.disc(74, 451, 24, 206, 5); t.tube([(118, 475), (150, 545), (210, 570), (285, 572)], 7, 195, 190, 200, 214); t.box([(42, 340), (87, 342), (88, 390), (48, 388)], 205)
    t.box([(143, 145), (262, 150), (260, 186), (150, 200)], 216); t.box([(601, 161), (688, 161), (684, 220), (606, 220)], 208, soft=3); t.disc(654, 165, 20, 230, 5)
    t.disc(738, 237, 62, 150, 12); t.box([(724, 215), (778, 215), (778, 272), (727, 272)], 196); t.disc(758, 226, 19, 216, 5); t.disc(752, 300, 18, 130)
    t.box([(755, 367), (840, 358), (895, 484), (800, 508)], 204); t.box([(728, 385), (757, 370), (802, 506), (772, 570)], 170, 90); t.box([(778, 504), (895, 482), (890, 545), (778, 572)], 195, 90); t.tube([(755, 442), (815, 425), (880, 420)], 9, 214, 218, 214); t.tube([(692, 410), (720, 375), (760, 372)], 7, 150, 195, 212)
    t.box([(863, 322), (925, 322), (956, 402), (892, 425)], 210); t.disc(943, 451, 24, 216, 5); t.tube([(938, 470), (922, 530), (902, 566)], 15, 165, 130, 100)
    engine(s, 'M1-bonnet', [(62, 135), (938, 135), (962, 690), (38, 690)], t, .7); lid(s, False)
    w, h = s.flat('cloth'); a = cut('M1-cabin', [(246, 160), (754, 192)], w, h); s.put('cloth', a, .9, CLOTH)
    w, h = s.flat('screens'); s.put('screens', glass(), .16, NONE, h=np.zeros((h, w)))
    # what no picture shows: the front doors' and the rear doors' plain card, the ribbed rubber
    base = hexc('#5d5f61')
    w, h = s.flat('door'); x, y = np.meshgrid(np.arange(w) / w, np.arange(h) / h)
    r = lambda x0, y0, x1, y1, e=.012: step(x0 - e, x0 + e, x) * (1 - step(x1 - e, x1 + e, x)) * step(y0 - e * 1.4, y0 + e * 1.4, y) * (1 - step(y1 - e * 1.4, y1 + e * 1.4, y))
    f = 9 * r(.04, .06, .96, .30) + 6 * r(.08, .36, .92, .52) - 16 * r(.10, .66, .62, .88)
    sp = r(.70, .62, .93, .92); f += sp * 5 - 3.5 * sp * (np.sin(y * 2 * np.pi * 44) > .2)
    s.relief('door', base, f, .62, FINE, 1.3)
    # (its ribs are the shader's, RIBS; here its rubber, worn pale down the middle where they walk, dust gone to the sides and to the back)
    w, h = s.flat('floor'); x, y = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); n = noise(w, h, 5, 5) * .6 + noise(w, h, 1.6, 6) * .4
    worn = np.exp(-((x - .56) / .10) ** 2) * step(.12, .3, y); dust = np.clip(.35 + .22 * n + .5 * step(.30, .46, np.abs(x - .5)), 0, 1)
    a = hexc('#343331') * (1 + .20 * worn + .05 * n)[..., None]; a = a * (1 - .20 * dust[..., None]) + hexc('#6d5c47') * (.20 * dust)[..., None]; s.put('floor', a.astype(np.float32), .82 - .10 * worn, RIBS, h=np.zeros((h, w)))
    swatches(s, [('#6b6d6e', .62, FINE), ('#2450a4', .42, VINYL), ('#8c877e', .85, NAP), ('#c8601f', .92, CLOTH), ('#222324', .7, FINE), ('#9a9c9c', .35, NONE), ('#3a3b3c', .7, FINE), ('#c9ccca', .45, NONE),
        ('#d8b13a', .5, NONE), ('#d9d6c8', .45, NONE), ('#050607', .9, NONE), ('#2b2a28', .85, FINE), ('#b9b7b0', .4, NONE), ('#c0281e', .5, NONE), ('#a98f63', .95, CLOTH), ('#4c4a46', .5, NONE)])
    return s
