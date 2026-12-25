"""The side photos made ready for the kit's method: pics.py <photos> <his refs/fish>. What is not the body or a fin is painted out (barbels, a far fin), the
catfish's body is cut by a line drawn along it, and each picture's outlines go beside it (pectoral fin, eye: in the picture's own pixels)."""
import json, sys
import cv2
import numpy as np
SRC, OUT = sys.argv[1:3]
rd = lambda n: cv2.imread(f"{SRC}/{n}.png", cv2.IMREAD_COLOR)
def bg(a): e = np.concatenate([a[:12].reshape(-1, 3), a[-12:].reshape(-1, 3)]); return np.median(e, 0)
def poly(a, pts, soft=0): m = np.zeros(a.shape[:2], np.uint8); cv2.fillPoly(m, [np.round(np.asarray(pts, float)).astype(np.int32)], 255); return m
def smooth(pts, n=12):
    """a closed line through points, rounded"""
    P = np.asarray(pts, float); o = []
    for i in range(len(P)):
        a, b, c, d = P[i - 1], P[i], P[(i + 1) % len(P)], P[(i + 2) % len(P)]
        for t in np.arange(n) / n: o.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.asarray(o)
def stroke(a, pts, w): m = np.zeros(a.shape[:2], np.uint8); cv2.polylines(m, [np.round(np.asarray(pts, float)).astype(np.int32)], False, 255, w, cv2.LINE_AA); return m
def put(a, m, c):
    k = (cv2.GaussianBlur(m, (0, 0), 0.8).astype(float) / 255)[..., None]; return np.clip(a * (1 - k) + np.asarray(c) * k, 0, 255).astype(np.uint8)
save = lambda n, a: cv2.imwrite(f"{OUT}/{n}.png", a)
def note(n, **k):
    for w, v in k.items(): json.dump(v, open(f"{OUT}/{n}_{w}.json", "w"))

# the great white: its pictures as they are
# (but for the tail's dark back edge, lifted off the dark behind it so that it is taken for fish)
def lift(a, pts, to=74): k = (cv2.GaussianBlur(poly(a, pts), (0, 0), 0.7).astype(float) / 255)[..., None]; return (a * (1 - k) + np.maximum(a, to) * k).astype(np.uint8)
save("white", lift(rd("white"), [[1186, 368], [1190, 406], [1196, 437], [1203, 468], [1211, 491], [1226, 517], [1238, 539], [1214, 539], [1188, 525], [1163, 502], [1150, 450], [1150, 368]])); save("white_nofins", rd("white_nofins"))
note("white", pect={"poly": [[393, 463], [398, 448], [408, 442], [430, 443], [450, 446], [470, 451], [490, 458], [510, 465], [530, 472], [542, 479], [540, 487], [531, 496], [525, 506], [524, 520], [527, 540], [530, 560], [536, 580], [542, 592], [545, 605], [550, 622], [552, 634], [548, 641], [535, 640], [520, 635], [505, 626], [490, 614], [470, 594], [458, 578], [445, 558], [430, 532], [415, 505], [405, 482], [399, 470]], "base": [[398, 462], [482, 464]]})

# the marlin: the body ends where the tail's stem does, before the fork
save("marlin", rd("marlin")); a = rd("marlin_nofins"); b = bg(a)
m = np.zeros(a.shape[:2], np.uint8); m[:, 1448:] = 255; save("marlin_nofins", put(a, m, b))
note("marlin", eye={"x": 350, "y": 434, "r": 17}, pect={"poly": [[521, 498], [530, 489], [545, 485], [560, 481], [580, 476], [600, 472], [630, 469], [660, 468], [690, 469], [715, 473], [740, 479], [765, 486], [790, 493], [775, 493], [750, 491], [720, 490], [690, 491], [660, 495], [640, 500], [620, 505], [600, 510], [580, 514], [562, 519], [551, 517], [545, 508], [532, 501]], "base": [[526, 497], [553, 514]]})

# the hammerhead: the far pectoral, that shows behind the near one, goes
P = [[352, 470], [360, 461], [375, 457], [395, 458], [415, 461], [432, 469], [450, 479], [470, 485], [481, 488], [483, 493], [480, 499], [471, 506], [465, 516], [462, 528], [462, 541], [465, 556], [468, 571], [470, 585], [471, 600], [469, 609], [462, 611], [450, 607], [435, 598], [420, 586], [405, 569], [392, 549], [380, 526], [370, 506], [361, 488], [355, 478]]
a = rd("hammerhead"); b = bg(a); m = poly(a, [[462, 506], [500, 504], [512, 512], [512, 590], [462, 590]]) & ~poly(a, P); save("hammerhead", lift(put(a, m, b), [[1055, 505], [1095, 498], [1113, 538], [1098, 540], [1072, 530], [1048, 514]])); save("hammerhead_nofins", rd("hammerhead_nofins"))
note("hammerhead", eye={"x": 123, "y": 398, "r": 12}, pect={"poly": P, "base": [[358, 468], [432, 474]]})

# the mudfish: its barbels go (they are made as tubes); its nostrils' stay on the head as they are
a = rd("mudfish"); b = bg(a); body = cv2.dilate((np.abs(cv2.GaussianBlur(rd("mudfish_nofins"), (0, 0), 1.5).astype(float) - b).sum(-1) > 26).astype(np.uint8) * 255, np.ones((3, 3), np.uint8))
m = np.zeros(a.shape[:2], np.uint8)
for l in ([[126, 344], [100, 306], [84, 284], [78, 268], [82, 254]], [[116, 352], [90, 328], [73, 312], [60, 295], [53, 276], [54, 268]], [[115, 424], [95, 440], [75, 465], [55, 492], [44, 518]], [[120, 428], [100, 455], [86, 485], [77, 520], [73, 545], [82, 566]], [[108, 432], [95, 455], [90, 480], [94, 500], [100, 508]], [[125, 430], [108, 455], [101, 490], [104, 515], [112, 530], [122, 536]], [[150, 425], [165, 440], [200, 470], [240, 503], [275, 533], [300, 542], [332, 554]], [[215, 452], [240, 466], [270, 488], [300, 502], [332, 514]]): m |= stroke(a, l, 17)
m[body > 0] = 0; m |= poly(a, [[40, 440], [104, 440], [112, 436], [135, 445], [135, 575], [40, 575]]) & ~body
save("mudfish", put(a, m, b)); save("mudfish_nofins", rd("mudfish_nofins"))
note("mudfish", eye={"x": 163, "y": 367, "r": 12}, pect={"poly": [[332, 435], [340, 426], [350, 419], [362, 413], [375, 412], [385, 418], [390, 428], [400, 429], [415, 430], [430, 430], [445, 431], [458, 433], [468, 438], [475, 446], [478, 456], [479, 466], [478, 477], [472, 485], [462, 490], [450, 491], [440, 487], [425, 481], [410, 476], [395, 471], [380, 464], [365, 456], [350, 446], [340, 441]], "base": [[342, 438], [374, 418]]})

# the silver catfish: its body by a line along it (its finless picture is made here, not drawn anew); barbels out of both
a = rd("catfish"); b = bg(a)
L = smooth([[35, 492], [40, 478], [55, 462], [80, 449], [110, 437], [140, 429], [180, 419], [240, 399], [300, 383], [350, 370], [400, 357], [450, 344], [480, 338], [520, 341], [560, 345], [620, 350], [700, 355], [760, 359], [820, 364], [880, 368], [940, 373], [980, 381], [1030, 391], [1090, 400], [1150, 409], [1200, 412], [1250, 411], [1290, 409], [1325, 416], [1345, 436], [1350, 462], [1345, 488], [1325, 507], [1290, 516], [1250, 518], [1200, 520], [1150, 527], [1100, 540], [1050, 553], [1000, 567], [950, 580], [920, 583], [870, 588], [800, 589], [760, 595], [700, 601], [650, 606], [560, 610], [500, 607], [450, 602], [415, 598], [370, 594], [335, 589], [300, 581], [250, 568], [200, 557], [150, 544], [120, 534], [90, 527], [60, 517], [45, 508], [37, 500]])
body = poly(a, L)
out = np.zeros(a.shape[:2], np.uint8)
for l in ([[78, 522], [60, 550], [40, 590], [33, 628]], [[84, 526], [78, 550], [88, 590], [102, 620], [121, 646]], [[112, 532], [145, 566], [180, 591], [220, 604], [282, 613]]): out |= stroke(a, l, 13)
save("catfish", put(a, out & ~body, b))
P = [[326, 566], [334, 555], [348, 551], [362, 558], [375, 566], [390, 577], [405, 589], [420, 597], [450, 613], [480, 629], [503, 642], [511, 651], [514, 665], [516, 680], [514, 695], [518, 712], [519, 725], [519, 737], [524, 750], [530, 765], [534, 775], [542, 786], [556, 799], [540, 797], [520, 790], [500, 779], [480, 767], [460, 752], [440, 734], [420, 712], [404, 693], [389, 671], [374, 648], [361, 626], [349, 606], [339, 591], [331, 578]]
hole = cv2.dilate(poly(a, P), np.ones((9, 9), np.uint8)) | stroke(a, [[58, 501], [100, 506], [180, 513], [250, 521], [320, 535], [380, 546], [455, 550]], 9) | stroke(a, [[338, 566], [400, 594], [425, 598]], 9)
# (what the pectoral lay on is filled with the skin beside it, 95 pixels further back at the same height over the belly's line; the thin barbel's line from what is round it)
fill = cv2.inpaint(a, hole & body, 7, cv2.INPAINT_TELEA); k = poly(a, [[300, 545], [440, 545], [440, 612], [300, 612]]) & hole
sh = np.roll(np.roll(a, -118, 1), -14, 0); w = (cv2.GaussianBlur(k, (0, 0), 3).astype(float) / 255)[..., None]; fill = (fill * (1 - w) + sh * w).astype(np.uint8)
save("catfish_nofins", put(np.tile(b, (*a.shape[:2], 1)).astype(np.uint8), body, fill))
note("catfish", eye={"x": 144, "y": 462, "r": 24}, pect={"poly": P, "base": [[334, 572], [356, 556]]})
