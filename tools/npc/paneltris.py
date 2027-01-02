"""Every vehicle's doors, bonnet, boot and bumpers as triangles, once: src/npc/paneltris.json, which the packer (carpack.py) and the vehicles editor
(src/editor/carPanels.ts) read where the outlines used to be (Kobina, 31 Dec 2026: "pls use the triangle one and maybe decommision the outline since it's bad,
usually cutting the top side of doors wrongly").
   cd pipeline && uv run python ../tools/npc/paneltris.py [--lids=<lids.json>] [--cars=<name>,...] [--fix]
What was marked by hand holds, but for the teeth in it (each vehicle's changed marks are said). What was not was a guess by the outline, a triangle in by its middle, and left teeth where the model has no edge
under the line: here such a triangle goes to the side that gives the panel the shortest border, one along the model's own creases and joins of paint, glass and
trim counting for less (a minimum cut). Run again only for a vehicle that is new (it wears a little more off a panel each time): afterwards the triangles are the editor's to change, not this script's, but for --fix:
the panels as they are, with only what is written below as seen to be wrong (SEEN, LID, MIRROR), the wipers put right and the outside mirrors found (side_mirrors). That may run any number of times.
{car: [how many triangles its source has, then runs: panel, first id, count]}, panels as carpack.py PANEL_IDS (0 the body), 8 a side mirror."""
import json, sys
from collections import defaultdict
from pathlib import Path
import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import breadth_first_order, connected_components, maximum_flow
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[1]; sys.path.insert(0, str(HERE))
OUT = ROOT / "src" / "npc" / "paneltris.json"
#: how strongly a triangle holds to what it was guessed as (1/m: a tooth or a notch narrower than about 2 / HOLD goes): hand-marked vehicles, the others
HOLD, HOLD_FREE = 7.0, 9.0
#: how much more a triangle marked by hand holds than one that was only guessed: enough to keep what was meant, not enough to keep a tooth (Kobina, 31 Dec 2026:
#: "some current designations have issues so you may have to fix 'em")
MARKED = 2.5
#: vehicles whose triangles are large beside their panels' corners: less, so that no corner stands out as a tooth
HOLD_OWN = {"lp-mercedes-amg-c63-coupe": 3.5, "lp-porsche-cayenne": 4.0, "lp-aston-martin-db11": 4.0, "lp-toyota-gt86": 3.5}
#: a border along a crease, or where one material meets another, counts for this much of its length
EDGE = 0.3
#: seen to be so on the model itself, from behind: a boot that goes down to the lip its own skin has (half of it: how far out, how high)
BEHIND = {"lp-mercedes-amg-c63-coupe": [(0, .712), (.42, .72), (.50, .735), (.54, .77), (.455, .782), (.455, .915), (.50, .98), (0, 1.06)],
          "lp-toyota-gt86": [(0, .655), (.36, .655), (.42, .68), (.475, .775), (.44, .86), (0, .9)], "lp-aston-martin-db11": [(0, .655), (.285, .645), (.33, .79), (0, .82)]}
#: one triangle of the shell too many in a panel, past the groove the model itself has there: {vehicle: [(panel, its middle: x, y)]}, both sides
TOOTH = {"lp-lamborghini-urus": [(2, -1.358, 1.062)]}
#: a door whose own lines the model draws, with big triangles of it left out (the fire engine's front door was shut along the diagonal of its lower half):
#: {vehicle: [(panel, side, x from, x to, y from, y to, z from, z to)]}, what lies wholly in it
WHOLE = {"lp-fire-engine": [(1, -1, 2.505, 3.37, .49, 2.135, .92, 1.1595), (1, 1, 2.605, 3.47, .49, 2.135, .78, .999), (2, -1, 1.76, 2.505, .95, 2.135, .92, 1.1595), (2, 1, 1.86, 2.605, .95, 2.135, .78, .999)]}
def _g63(P, part):  # the back door between its own two upright lines, with its window, its inside and the wheel on it; the corners, the lamps and the bumper's top are the body's
    z, x, y = np.abs(P[:, :, 2]).max(1), P[:, :, 0], P[:, :, 1]
    door = (z < .62) & (x.max(1) < -1.94) & (x.min(1) > -2.13) & (y.min(1) > .56) & (y.max(1) < 1.815) & ~((x.max(1) < -2.02) & (y.max(1) < .69))
    return (door | (x.max(1) < -2.05) & (y.min(1) > .76) & (z < .67)) & ~np.isin(part, (7, 8, 23))
def _cayenne(P, part): return (np.isin(part, (1, 24)) | (part == 10) & (np.ptp(P[:, :, [0, 2]], axis=1).max(1) > .12)) & (np.abs(P[:, :, 2]).max(1) < .858) & (P[:, :, 1].min(1) > .775)
def _mini(P, part): return ~((part == 6) & ((P[:, :, 0].max(1) < 1.1) | (np.abs(P[:, :, 2]).min(1) > .55)))
def _saloon(P, part): return ~((np.abs(P[:, :, 2]) > .70) & (P[:, :, 0] > 1.80)).any(1)
#: a lid nobody marked, seen on the model to be wrong: what of it is its own (True: and all else of that kind there is too), its panel as the editor numbers them
LIDS = {"lp-mercedes-amg-g63": (5, _g63, True), "lp-porsche-cayenne": (3, _cayenne, False), "lp-mini-jcw": (3, _mini, False), "lp-police-saloon": (3, _saloon, False)}
#: the same body as another's: its bonnet from there (the police van's guess was the guard over its windscreen)
LIKE = {"lp-sprinter-police-van": ("lp-sprinter-panel-van", 3)}
#: a piece of the cabin this far (m) from a lid's skin is none of the lid's
INSIDE = 0.20
#: seen on the model to be in the wrong panel, marked by hand or not: {vehicle: (the panel it is, [the triangles' middles: x, y, |z|])}, both sides (Kobina, 31 Dec 2026: "Fix the
#: wrong stuff"). Escalade: its bonnet stopped short of the fold along the wing and stepped down it. G63, Urus: a corner left out. M3: a strip of the wing too many.
#: Cayenne: the piece round the front door's handle, up to its shut line, was the rear door's.
#: Mini: two of the roof's triangles that end at the tailgate
#: BMW 4: the strip of its boot's lid along the window
SEEN = {"lp-cadillac-escalade": (3, [(1.392, 1.337, .539), (1.472, 1.322, .643), (1.375, 1.327, .666), (1.642, 1.305, .639), (1.642, 1.301, .703), (1.722, 1.292, .744), (1.373, 1.324, .735), (1.470, 1.315, .777)]),
        "lp-mercedes-amg-g63": (3, [(2.066, 1.176, .480), (2.132, 1.168, .417), (2.191, 1.157, .427)]), "lp-lamborghini-urus": (3, [(1.169, 1.186, .802), (1.374, 1.159, .773), (1.951, 1.083, .616), (2.024, 1.061, .605)]),
        "lp-bmw-m3-e46": (0, [(1.185, .816, .768), (1.122, .826, .759), (1.402, .791, .753), (1.321, .805, .749)]),
        "lp-porsche-cayenne": (1, [(-.152, .967, .942), (-.160, .973, .939), (-.171, .978, .941), (-.162, .987, .935), (-.169, .994, .935), (-.153, .921, .947), (-.177, .928, .947), (-.212, .935, .946),
                                   (-.198, .979, .944), (-.194, 1.054, .911), (-.231, 1.046, .914), (-.198, .990, .941), (-.158, 1.056, .910), (-.182, .989, .928), (-.182, .984, .938), (-.179, .976, .933),
                                   (-.177, .974, .941), (-.157, 1.002, .935), (-.157, .969, .935), (-.178, .998, .927), (-.180, .996, .934), (-.179, .990, .947), (-.175, .984, .951), (-.168, .991, .955),
                                   (-.163, .984, .958), (-.151, .974, .960), (-.152, 1.002, .947), (-.168, .975, .955), (-.176, .976, .950), (-.169, .999, .950), (-.177, .997, .945)]),
        "lp-bmw-4-series": (5, [(-1.901, 1.036, .551), (-1.907, 1.042, .505), (-1.852, 1.048, .535), (-1.848, 1.054, .479), (-1.952, 1.042, .407), (-1.951, 1.046, .349), (-1.902, 1.052, .391), (-1.890, 1.057, .323),
                                (-1.976, 1.049, .097), (-1.933, 1.055, .182), (-1.916, 1.060, .085), (-1.804, 1.064, .465)]),
        "lp-mini-jcw": (0, [(-1.343, 1.350, .063)]),
        # its bonnet's front edge went up and down in two teeth beside each lamp: on along the grille's top to the lamp's corner
        "lp-aston-martin-db11": (3, [(2.281, .566, .455), (2.233, .561, .538)]),
        # the back leaves' foot, one long triangle a side: it was the bumper's, and stood up in the doorway as a wedge of paint
        **{n: (5, [(-2.773, .577, .583)]) for n in ("lp-sprinter-ambulance", "lp-sprinter-police-van", "lp-sprinter-police-minibus")},
        # (the wheel arch's own lining, eight centimetres in from the door: a black flap at the open door's foot)
        "lp-fire-engine": (0, [(2.549, 0.828, 1.036), (2.567, 0.788, 1.049), (2.618, 0.718, 1.04), (2.626, 0.675, 1.051), (2.657, 0.595, 1.041), (2.653, 0.551, 1.053)])}
#: the driver's side marked right and the other not (looked at, both sides of every vehicle, 31 Dec 2026): roof rail, posts or wing went with the passenger's doors, or a door was not marked at
#: all (the older G-class, the Cybertruck). The doors on that side are taken from the driver's
MIRROR = {n: -1 for n in ("lp-mercedes-amg-g63", "mercedes-benz-g-class-w263", "tesla-cybertruck", "lp-bmw-4-series", "lp-lamborghini-urus", "lp-cadillac-escalade", "lp-range-rover-sport", "lp-toyota-gt86",
                                "lp-bmw-m3-e46", "lp-mini-jcw", "lp-generic-pickup", "lp-police-pickup")}
#: a tailgate that had the bumper's top lip with it, and hung from under it: what lies wholly below this height (m) is the bumper's (seen in the game, 1 Jan 2027)
LIP = {"lp-generic-pickup": .60, "lp-police-pickup": .60}
#: a mirror left on the body while its foot goes with the door: {vehicle: (x from, to, y from, to, |z| from)}
HOUSING = {"lp-bmw-4-series": (.25, .75, .93, 1.25, .87)}
def _ural(P, part):  # from the black line the model itself has round its bonnet's back, to the fold over the louvres
    return (P[:, :, 0].min(1) > 2.185) & (P[:, :, 1].min(1) > 1.725) & (np.abs(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])[:, 1]) > 1e-5)
def _outline(at, line, band=(-.04, .12)):  # what lies within a half outline from behind (|z|, y), in the lid's own sheet (`line`: how far back it is at a height; `band` round that)
    at, line = np.array(at), np.array(line)
    def own(P, part):
        c = P.mean(1, keepdims=True); q = c + (P - c) * .9; s = np.stack([np.abs(q[:, :, 2]), q[:, :, 1]], -1); off = c[:, 0, 0] - np.interp(c[:, 0, 1], line[:, 0], line[:, 1])
        far = (P[:, :, 0] - np.interp(P[:, :, 1], line[:, 0], line[:, 1])).max(1)  # (a roof's triangle that only ends at the lid is the roof's)
        return inside(s, at).all(1) & (off > band[0]) & (off < band[1]) & (far < band[1] + .1) & ~np.isin(part, (7, 8, 10, 11, 12, 23))
    return own
#: a lid marked in part or not at all, whole as the model draws it: the Mini had no tailgate, the Range Rover's was only its lower half, the Cayenne's left its window's frame
def _lined(axes, line, near):  # what lies within a line the model itself draws, seen along the axis that is left (`axes`: the two across; |z| where z is one of a pair's), as `near` has it there
    line = np.array(line)
    def own(P, part):
        c = P.mean(1, keepdims=True); q = c + (P - c) * .985; s = np.stack([np.abs(q[:, :, a]) if a == 2 else q[:, :, a] for a in axes], -1)
        return inside(s, line).all(1) & near(P) & ~np.isin(part, (10, 11, 12, 23))
    return own
def _leaves(P, part):  # the armoured car's two: all within their white frame, and the strip between them; the frame stays (its corners lie at |z| .51 to .56, its head over 1.88, its foot under .75)
    z, y = np.abs(P[:, :, 2]), P[:, :, 1]
    return (P[:, :, 0].max(1) < -2.3) & (z.max(1) < .575) & ((y.min(1) > .70) | (z.max(1) < .05) & (y.min(1) > .66)) & (y.max(1) < 1.94) & ~((part == 0) & ((z.max(1) > .505) | (y.min(1) > 1.88) | (y.max(1) < .75)))
#: the older G-class had only its front doors, the armoured car no way in at its back (Kobina, 31 Dec 2026: "deal with the wrong things"): each along the grooves its model has
LID = {"mercedes-benz-g-class-w263": [(5, _lined((2, 1), [(-.01, .592), (.546, .592), (.546, 1.891), (-.01, 1.891)], lambda P: P[:, :, 0].max(1) < -1.75)),
                                      (2, _lined((0, 1), [(-.931, 1.793), (-.975, 1.132), (-.975, .911), (-.682, .469), (-.154, .469), (-.138, .742), (-.138, 1.793)], lambda P: np.abs(P[:, :, 2]).min(1) > .57)),
                                      (3, _lined((0, 2), [(.85, -.01), (.85, .733), (.888, .815), (.968, .825), (1.236, .751), (1.888, .560), (2.178, .487), (2.178, -.01)], lambda P: (P[:, :, 1].min(1) > 1.0) & ~((P[:, :, 0].max(1) < .94) & (P[:, :, 1].min(1) < 1.16))))],
       "lp-police-armoured": (5, _leaves),
       "lp-ural-4320": (3, _ural),
       "lp-mini-jcw": (5, _outline([(0, .60), (.527, .632), (.537, .74), (.537, .87), (.549, .97), (.556, 1.012), (.602, 1.03), (.602, 1.056), (.588, 1.06), (.56, 1.175), (.53, 1.29), (.42, 1.345), (.22, 1.372), (0, 1.372)],
                                [(.6, -1.85), (.9, -1.85), (1.02, -1.70), (1.06, -1.68), (1.35, -1.46)], (-.085, .17))),
       "lp-range-rover-sport": (5, _outline([(0, 1.30), (.662, 1.30), (.662, 1.318), (.625, 1.63), (.42, 1.645), (0, 1.65)], [(1.30, -2.30), (1.34, -2.28), (1.64, -1.92)], (-.07, .13))),
       "lp-porsche-cayenne": (5, _outline([(0, 1.22), (.602, 1.225), (.606, 1.312), (.606, 1.40), (.52, 1.458), (.21, 1.49), (0, 1.49)], [(1.2, -9), (1.5, -9)], (0, 8.0)))}
#: how far in from a door's skin its own things go, m: an arm rest and its pocket are nearer, a seat, the wheel or the dash's end further
ARM = 0.17
#: and how deep its lining may be, m
LINING = 0.27
#: how far past a door's own edge a triangle nobody marked may reach (m)
LONG = 0.30
GRID = np.array([(a / 6, b / 6) for a in range(7) for b in range(7 - a)])

def inside(p, poly):
    x, y = p[..., 0], p[..., 1]; c = np.zeros(x.shape, bool)
    for a, b in zip(poly, np.roll(poly, 1, 0)):
        with np.errstate(divide="ignore", invalid="ignore"): c ^= ((a[1] > y) != (b[1] > y)) & (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0])
    return c

def smooth(pos, tri, part, wheel, pid, marks, hold, share, hand):
    """the panels again: `pid` the guess, `marks` what is by hand (255 not), `share` {panel: how much of each triangle is in it, where a better guess is known}"""
    P = pos[tri].astype(np.float64); fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); L = np.linalg.norm(fn, axis=1); area = L / 2; fn /= np.maximum(L, 1e-12)[:, None]; cz = P[:, :, 2].mean(1)
    _, w = np.unique(np.round(pos * 5000).astype(np.int64), axis=0, return_inverse=True); w = w.reshape(-1); T = w[tri]; free = wheel[tri].max(1) == 0; n = len(tri)
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e.sort(1); who = np.tile(np.arange(n), 3); length = np.concatenate([np.linalg.norm(P[:, k] - P[:, (k + 1) % 3], axis=1) for k in range(3)])
    o = np.lexsort((e[:, 1], e[:, 0])); e, who, length = e[o], who[o], length[o]; same = (e[1:] == e[:-1]).all(1); a, b, l = who[:-1][same], who[1:][same], length[1:][same]
    ok = (a != b) & free[a] & free[b]; a, b, l = a[ok], b[ok], l[ok]
    soft = (part[a] != part[b]) | (np.abs((fn[a] * fn[b]).sum(1)) < 0.90); cost = l * np.where(soft, EDGE, 1.0)
    _, comp = connected_components(csr_matrix((np.ones(len(a)), (a, b)), (n, n)), directed=False); size = np.bincount(comp, area); out = pid.copy(); flips = {}
    for k, side in ((1, -1), (1, 1), (2, -1), (2, 1), (3, 0), (5, 0), (6, 0), (7, 0)):
        mine = (cz * side > 0) if side else np.ones(n, bool); inn = (out == k) & mine; sh = share.get(k)
        f = inn.astype(float) if sh is None else np.where(marks == 255, sh, inn)
        if not (f > 0).any(): continue
        # (a piece of its own, a handle, a card, a lamp: all of it or none, by most of it. A piece as large as the shell is cut. On a vehicle marked by hand, as it was seen when it was marked)
        whole = size[comp] < 0.25; fr = np.bincount(comp, area * f, len(size)) / np.maximum(np.bincount(comp, area, len(size)), 1e-12); f = np.where(whole & (marks == 255), (fr[comp] > 0.5).astype(float), f) if not hand else f
        lo, hi = P[f > 0.5].reshape(-1, 3).min(0) - 0.15, P[f > 0.5].reshape(-1, 3).max(0) + 0.15
        near = ((P.max(1) >= lo) & (P.min(1) <= hi)).all(1) & free & mine & ((out == 0) | (out == k)) & (part != 23); idx = np.flatnonzero(near); at = np.full(n, -1); at[idx] = np.arange(len(idx))
        cin, cout = hold * area[idx] * (1 - f[idx]), hold * area[idx] * f[idx]; mk = marks[idx]; BIG = 50.0; mine2 = MARKED * hold * area[idx]
        cin = np.where(mk == 255, cin, np.where(mk == k, 0, mine2)); cout = np.where(mk == 255, cout, np.where(mk == k, mine2, 0)); far = whole[idx]; cin = np.where(far & (f[idx] < .5), BIG, cin); cout = np.where(far & (f[idx] > .5), BIG, cout)
        # (a bonnet, or a lid that is not a tailgate, never takes the glass)
        q = (at[a] >= 0) & (at[b] >= 0); ia, ib, c = at[a[q]], at[b[q]], cost[q]; m = len(idx); s, t = m, m + 1; r = np.arange(m)
        rows = np.concatenate([ia, ib, np.full(m, s), r]); cols = np.concatenate([ib, ia, r, np.full(m, t)]); cap = np.concatenate([c, c, cout, cin])
        g = csr_matrix(((cap * 1e5).round().astype(np.int32), (rows, cols)), (m + 2, m + 2)); g.eliminate_zeros(); res = g - maximum_flow(g, s, t).flow; res.data = np.maximum(res.data, 0); res.eliminate_zeros()
        got = breadth_first_order(res, s, return_predecessors=False); now = np.zeros(n, bool); now[idx[got[got < m]]] = True
        flips[(k, side)] = int((now[idx] != inn[idx]).sum()); out[idx] = np.where(now[idx], k, np.where(out[idx] == k, 0, out[idx]))
    return out, flips

#: the outside mirrors (carpack.py SIDE_MIRROR), found from their glass, on every vehicle that has any; what is hard to tell by the rule, seen on each from the side and
#: from ahead: {vehicle: how far out (m) one of its triangles goes at least: what stays nearer in is the pillar's or the window corner's}; those whose two sides are not the
#: same: only what both have (1), what either has (-1); {vehicle: (how far past the body's outline, how far behind the glass, how far back the outline is taken from)}
MIRROR_OUT = {"lp-cadillac-escalade": .925, "lp-aston-martin-db11": .83, "lp-ford-focus-rs": .81, "lp-range-rover-sport": .885, "lp-toyota-gt86": .785, "lp-rubbish-truck": .86}
MIRROR_BOTH = {n: 1 for n in ("lp-bmw-m3-e46", "lp-mercedes-amg-c63-coupe", "lp-mercedes-amg-g63", "lp-lamborghini-urus", "lp-vw-golf-gti", "lp-porsche-cayenne", "lp-ford-focus-rs", "lp-cadillac-escalade")} | {"lp-bmw-4-series": -1}
#: nothing of a mirror is further back than this, or lower (x, y): the Sprinters' rubbing strip along the front door, and a pane of the armoured car's window, were taken for one
MIRROR_IN = {n: (1.0, 1.0) for n in ("lp-sprinter-ambulance", "lp-sprinter-panel-van", "lp-sprinter-police-van", "lp-sprinter-minibus", "lp-sprinter-police-minibus")} | {"lp-police-armoured": (.7, 1.0)}
MIRROR_OWN = {"lp-police-saloon": (.012, .14, .75), "lp-flatbed-tow-truck": (.05, .55, .4)}
EVEN = np.array([(a / 12, b / 12, 1 - (a + b) / 12) for a in range(13) for b in range(13 - a)])


def side_mirrors(cid, P, part, still, pid):
    """which triangles (n, 3, 3) are the outside mirrors', housing, glass and arms: what is round the glass and ahead of it and stands out past the outline the body has
    just behind it, and what is joined to that; a small piece much of which is there, whole"""
    from scipy.spatial import cKDTree
    c = P.mean(1); on = np.zeros(len(P), bool); az = np.abs(P[:, :, 2]); past, back, far = MIRROR_OWN.get(cid, (.05, 0, .75)); glass = {}
    for s in (-1, 1):
        q = (c[:, 2] * s > .6) & still & (part == 9); q = q & np.isin(pid, (1, 8)) if (q & np.isin(pid, (1, 8))).any() else q
        if q.any(): v = np.c_[P[q].reshape(-1, 3)[:, :2], az[q].reshape(-1)]; glass[s] = (v.min(0), v.max(0), q)
    if not glass: return on
    _, w = np.unique(np.round(P.reshape(-1, 3) * 2000).astype(np.int64), axis=0, return_inverse=True); w = w.reshape(-1, 3)
    for s in (-1, 1):
        # (a side whose glass is not marked: where the other's is)
        lo, hi, q = glass.get(s) or (*glass[-s][:2], np.zeros(len(P), bool)); tall = hi[1] - lo[1] > .4; b = back or (.3 if tall else .14); X, Y = P[:, :, 0], P[:, :, 1]
        mine = (c[:, 2] * s > 0) & still & ((part != 3) | (az.min(1) > lo[2] - (.4 if cid == "lp-police-armoured" else .02)) & (c[:, 1] > lo[1] - .2) & (c[:, 1] < hi[1] + .2))
        side = (c[:, 2] * s > 0) & still & (part != 9) & (X.min(1) < lo[0] - .12) & (X.max(1) > lo[0] - far) & (Y.min(1) < hi[1] + .5) & (Y.max(1) > lo[1] - .5)
        v = np.einsum("wk,nkd->nwd", EVEN, P[side]).reshape(-1, 3); v = v[(v[:, 0] < lo[0] - .12) & (v[:, 0] > lo[0] - far)]; at = np.floor(v[:, 1] / .02).astype(int); hs = np.unique(at)
        skin = np.maximum(np.interp(Y, (hs + .5) * .02, [np.quantile(np.abs(v[at == h][:, 2]), .95) for h in hs]), lo[2] - .3)
        near = mine & (X.min(1) > lo[0] - b) & (X.max(1) < hi[0] + .36) & ((Y.min(1) > lo[1] - .45) & (Y.max(1) < hi[1] + .45) & (az.max(1) > lo[2] - .32) if tall else (Y.min(1) > lo[1] - .18) & (Y.max(1) < hi[1] + .16))
        pick = near & ((az - skin).max(1) > past)
        for _ in range(6): pick |= near & (np.isin(w, np.unique(w[pick])).sum(1) >= 2) & ((az - skin).max(1) > .004) & ((az - skin).mean(1) > -.02)
        on |= pick & (az.max(1) > MIRROR_OUT.get(cid, 0)) | q
    nv = int(w.max()) + 1; _, piece = connected_components(csr_matrix((np.ones(2 * len(w)), (np.r_[w[:, 0], w[:, 1]], np.r_[w[:, 1], w[:, 2]])), (nv, nv)), directed=False); piece = piece[w[:, 0]]
    for g in np.unique(piece[on]):
        z = piece == g
        if (np.ptp(P[z].reshape(-1, 3), axis=0) < 1.3).all(): on[z] = on[z].mean() > .3 and still[z].all() and not (cid == "lp-rubbish-truck" and az[z].max() < 1.1)  # (the lamps on its roof)
    k = MIRROR_BOTH.get(cid, 0); other = c * [1, 1, -1]
    if k == 1: on &= cKDTree(other[on]).query(c)[0] < .01
    if k == -1: on |= still & (np.abs(c[:, 2]) > .6) & (cKDTree(other[on]).query(c)[0] < .008)
    x, y = MIRROR_IN.get(cid, (-9, -9)); on &= (P[:, :, 0].min(1) > x) & (P[:, :, 1].min(1) > y)
    # (and whatever lies wholly within one, as far out as its glass: three panes of the Golf's own, the lamp in the BMW 4's. Left behind, they hung in the air where it had been)
    for s in (-1, 1):
        m = on & (c[:, 2] * s > 0); g = m & (part == 9)
        if g.any(): v = P[m].reshape(-1, 3); on |= (c[:, 2] * s > 0) & still & (P.min(1) > v.min(0) - .012).all(1) & (P.max(1) < v.max(0) + .012).all(1) & (az.max(1) > az[g].min() + .02)
    return on


def runs(n_src, ids, pid, n_ids):
    a = np.zeros(n_ids, int); a[ids] = pid; e = np.flatnonzero(np.r_[True, a[1:] != a[:-1], True]); return [int(n_src)] + [int(x) for i, j in zip(e[:-1], e[1:]) if a[i] for x in (a[i], i, j - i)]

if __name__ == "__main__":
    import carpack, carpreview, pack_models as pm
    from PIL import Image
    opt = {a[2:].split("=")[0]: (a.split("=", 1) + ["1"])[1] for a in sys.argv[1:] if a.startswith("--")}; lids = json.loads(Path(opt["lids"]).read_text()) if "lids" in opt else {}
    models = [m for m in json.loads((ROOT / "public/data/v1/npc/vehicles.json").read_text())["models"] if m and m.get("panels") and m.get("g") and m.get("cabin")]
    cat = {r["id"]: r for r in json.loads((carpack.CARS / "cars.json").read_text())["cars"]}; have = json.loads(OUT.read_text()) if OUT.exists() else {}
    names = opt["cars"].split(",") if "cars" in opt else [m["name"] for m in models]; carpack.WHOLE = True; carpack.TRIS = {}
    # (the packer as it is, stopped where it has a vehicle's panels: its geometry with every edit in it, its triangles' ids)
    class Got(Exception): pass
    was = carpack.cut_panels; box = {}; FIX = {}; SAME = {}
    def tap(cid, pos, nrm, tri, corner, prim, part, ids, wheel, marks=None, cut=True):
        if not cut: return was(cid, pos, nrm, tri, corner, prim, part, ids, wheel, marks, cut)
        r = was(cid, pos, nrm, tri, corner, prim, part.copy(), ids, wheel, marks, cut); box.update(pos=pos, tri=tri, part=part, ids=ids, wheel=wheel, marks=marks, pid=r[8]); raise Got()
    carpack.cut_panels = tap
    for cid in names:
        n_src = 0
        try: carpack.pack(cat[cid], {"white": pm.A_WHITE, "tile": pm.A_TILE, "flat": pm.A_WHITE, "police": pm.A_POLICE, "moto": pm.A_MOTO, "flat_moto": pm.A_WHITE})
        except Got: pass
        pos, tri, part, ids, wheel, pid = (box[k] for k in ("pos", "tri", "part", "ids", "wheel", "pid")); marks = box["marks"] if box["marks"] is not None else np.full(len(tri), 255); hand = (marks != 255).any(); share = {}
        n_src = next(m for m in models if m["name"] == cid)["base"]["ni"] // 3 if next(m for m in models if m["name"] == cid).get("base") else int(ids.max()) + 1
        for panel, view, at in (lids.get(cid, []) if not hand else []):
            # (a lid nobody has marked: by how much of a triangle the lid found from where it is looked at covers; what lies under the skin there is not it)
            half = np.array(at); m = half[::-1] * ([1, -1] if view == 1 else [-1, 1]); poly = np.concatenate([half, m]); P = pos[tri]; q = np.stack([P[:, :, 0], P[:, :, 2]] if view == 1 else [P[:, :, 2], P[:, :, 1]], -1)
            pts = q[:, None, 0] + GRID[None, :, :1] * (q[:, None, 1] - q[:, None, 0]) + GRID[None, :, 1:] * (q[:, None, 2] - q[:, None, 0]); f = inside(pts, poly).mean(1); c = P.mean(1); fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1), 1e-12)[:, None]
            up = np.abs(fn[:, 1 if view == 1 else 0]) > (0.45 if view == 1 else 0.3); top = np.zeros(len(tri), bool)
            # (on top there: nothing of the shell further out over its middle)
            order = np.argsort(-c[:, 1] if view == 1 else c[:, 0]); cell = defaultdict(lambda: None); k2 = np.floor((c[:, [0, 2]] if view == 1 else c[:, [2, 1]]) / 0.12).astype(int)
            for t in order:
                if part[t] in (10, 11, 12) and view == 2: continue
                key = tuple(k2[t]); v = c[t, 1] if view == 1 else -c[t, 0]
                if cell[key] is None: cell[key] = v
                top[t] = v > cell[key] - 0.12
            if panel == 3: f = np.where(part == 3, 0, f)
            share[3 if panel == 3 else 5] = f * up * top
        out, flips = smooth(pos, tri, part, wheel, pid, marks, HOLD_OWN.get(cid, HOLD if hand else HOLD_FREE), share, hand)
        if cid.startswith("lp-sprinter"):
            # (the back doors go down to the bumper's own top: the painted wedge over it, which the guess gave the bumper, is theirs)
            P = pos[tri]; fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1), 1e-12)[:, None]; wedge = (out == 7) & np.isin(part, (1, 24, 25)) & (marks == 255) & (np.abs(fn[:, 0]) > 0.6) & (np.abs(P[:, :, 2]).max(1) < 1.0); out[wedge] = 5; print("  the wedge over the bumper:", cid, int(wedge.sum()))
        # (a lid's: a piece of the cabin standing well inside it, a parcel shelf or a seat's back, is not it, marked or not: it went up with the lid)
        _, w = np.unique(np.round(pos * 2000).astype(np.int64), axis=0, return_inverse=True); w = w.reshape(-1)[tri]; nv = int(w.max()) + 1; _, piece = connected_components(csr_matrix((np.ones(2 * len(w)), (np.r_[w[:, 0], w[:, 1]], np.r_[w[:, 1], w[:, 2]])), (nv, nv)), directed=False); piece = piece[w[:, 0]]
        for k in (3, 5):
            m = out == k; skin = m & np.isin(part, (0, 1, 24, 25))
            if skin.sum() < 4: continue
            mid = pos[tri].mean(1); face = pos[tri][skin].reshape(-1, 3)
            for q in np.unique(piece[m]):
                z = m & (piece == q)
                if np.isin(part[z], (10, 11, 12)).all() and np.median([np.linalg.norm(face - c, axis=1).min() for c in mid[z]]) > INSIDE: print("  inside, not the lid's:", cid, k, int(z.sum()), "marked", int((marks[z] != 255).sum())); out[z] = 0
        # (a door's likewise: a seat, the steering wheel, the dash's end or the floor, that stand further in from its skin than any arm rest, are the cabin's: they swung out with it)
        P = pos[tri]; X = P[:, :, 0]; mid = P.mean(1); fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1), 1e-12)[:, None]
        for k in (1, 2):
            for sd in (-1, 1):
                m = (out == k) & (mid[:, 2] * sd > 0); skin = m & np.isin(part, (0, 1, 3, 24, 25)) & (np.abs(fn[:, 2]) > 0.5)
                if skin.sum() < 4: continue
                # (how far out the door is at a place: the outermost of its faces within a hand's breadth of it)
                w3 = np.array([(a, b, 1 - a - b) for a in np.linspace(0, 1, 9) for b in np.linspace(0, 1 - a, max(2, int(9 * (1 - a)) + 1))]); q = np.einsum("wk,nkd->nwd", w3, P[skin]).reshape(-1, 3)
                c2 = np.floor(q[:, :2] / 0.05).astype(int); far = {}
                for (i, j), z in zip(map(tuple, c2), np.abs(q[:, 2])): far[(i, j)] = max(far.get((i, j), 0.0), z)
                # (a mirror is no skin: at a height the door is no further out than a hand's breadth past what most of its length there is)
                band = defaultdict(list)
                for (i, j), z in far.items(): band[j].append(z)
                far = {(i, j): min(z, float(np.median(band[j])) + 0.06) for (i, j), z in far.items()}
                at = np.array([max((far.get((int(np.floor(x / 0.05)) + i, int(np.floor(y / 0.05)) + j), 0.0) for i in (-1, 0, 1) for j in (-1, 0, 1)), default=0.0) for x, y in mid[m][:, :2]]); dep = np.full(len(tri), -1.0); dep[m] = at - np.abs(mid[m][:, 2]); deep = dep > ARM
                # (and with it what is left of the same piece, where most of it is that deep)
                for g in np.unique(piece[deep]):
                    z = m & (piece == g)
                    if deep[z].mean() > 0.5: deep |= z & ~np.isin(part, (3,))
                # (its own lining is as deep on a few: an upright sheet nearly as long as the door, and what hangs on it no deeper; it stays, or it would stand in the open doorway)
                flat = np.flatnonzero(m & (np.abs(fn[:, 2]) > 0.6) & (dep > 0.05) & (dep < LINING)); reach = X[m & skin].max() - X[m & skin].min()
                if len(flat):
                    fw = w[flat]; _, gp = connected_components(csr_matrix((np.ones(2 * len(fw)), (np.r_[fw[:, 0], fw[:, 1]], np.r_[fw[:, 1], fw[:, 2]])), (nv, nv)), directed=False); gp = gp[fw[:, 0]]
                    for h in np.unique(gp):
                        z = flat[gp == h]
                        if np.ptp(X[z]) > 0.55 * reach and np.ptp(P[z][:, :, 1]) > 0.22:
                            deep[z] = False; near = m & (dep < LINING) & np.isin(w, np.unique(w[z])).any(1); deep[near] = False
                deep &= ~np.isin(part, (3, 9))
                if deep.any(): print("  inside, not the door's:", cid, k, sd, int(deep.sum()), "marked", int((marks[deep] != 255).sum()), "parts", dict(zip(*[x.tolist() for x in np.unique(part[deep], return_counts=True)])), "area", round(float((np.linalg.norm(np.cross(P[deep][:, 1] - P[deep][:, 0], P[deep][:, 2] - P[deep][:, 0]), axis=1) / 2).sum()), 2), "box", np.round(P[deep].reshape(-1, 3).min(0), 2).tolist(), np.round(P[deep].reshape(-1, 3).max(0), 2).tolist(), "door out", round(float(max(far.values())), 2)); out[deep] = 0
        # (a door's: one long triangle of the shell that goes on past the door's own edge, a van's sill strip, stays the body's: whole, it would stand out as a spike)
        X = pos[tri][:, :, 0]; cz = pos[tri][:, :, 2].mean(1); Y = pos[tri][:, :, 1]; area = np.linalg.norm(np.cross(pos[tri][:, 1] - pos[tri][:, 0], pos[tri][:, 2] - pos[tri][:, 0]), axis=1) / 2
        for k in (1, 2):
            for sd in (-1, 1):
                m = (out == k) & (cz * sd > 0)
                if m.sum() < 4: continue
                ys = np.linspace(Y[m].min(), Y[m].max(), 26)[1:-1]; lo = np.median([X[m][(Y[m].min(1) <= y) & (Y[m].max(1) >= y)].min() if ((Y[m].min(1) <= y) & (Y[m].max(1) >= y)).any() else np.nan for y in ys]); hi = np.median([X[m][(Y[m].min(1) <= y) & (Y[m].max(1) >= y)].max() if ((Y[m].min(1) <= y) & (Y[m].max(1) >= y)).any() else np.nan for y in ys])
                far = m & (marks == 255) & ((X.min(1) < lo - LONG) | (X.max(1) > hi + LONG)) & (area > 0.01)
                if far.any(): print("  past its edge:", cid, k, sd, int(far.sum()), round(float(area[far].sum()), 3)); out[far] = 0
        if cid in BEHIND:
            P = pos[tri]; c = P.mean(1); on = inside(np.stack([np.abs(c[:, 2]), c[:, 1]], -1), np.array(BEHIND[cid])) & (c[:, 0] < pos[:, 0].min() + .7) & ~np.isin(part, (3, 7, 8, 10, 11, 12, 23)) & (wheel[tri].max(1) == 0)
            out[on] = 5
        P = pos[tri]; still = wheel[tri].max(1) == 0; free = marks == 255
        if cid in LIDS:
            k, own, grow = LIDS[cid]; on = own(P, part); was_n = int((out == k).sum()); out[free & (out == k) & ~on] = 0
            if grow: out[free & still & on] = k
            print("  its lid as seen:", cid, k, was_n, "to", int((out == k).sum()))
        for to, (of, k) in LIKE.items():
            if cid == of: a = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); SAME[to] = P[(out == k) & (np.linalg.norm(a, axis=1) > .01) & np.isin(part, (0, 1, 24, 25))]
            if cid == to and to in SAME:
                # (seen from above, within one of its triangles and at its height: this one is cut otherwise, its letters are triangles of their own)
                c = P.mean(1); on = np.zeros(len(tri), bool)
                for q in SAME[to]:
                    e1, e2 = q[1, [0, 2]] - q[0, [0, 2]], q[2, [0, 2]] - q[0, [0, 2]]; dt = e1[0] * e2[1] - e1[1] * e2[0]
                    if abs(dt) < 1e-7: continue
                    d = c[:, [0, 2]] - q[0, [0, 2]]; u = (d[:, 0] * e2[1] - d[:, 1] * e2[0]) / dt; v = (e1[0] * d[:, 1] - e1[1] * d[:, 0]) / dt; on |= (u > -.01) & (v > -.01) & (u + v < 1.01) & (np.abs(q[0, 1] + u * (q[1, 1] - q[0, 1]) + v * (q[2, 1] - q[0, 1]) - c[:, 1]) < .03)
                out[free & (out == k)] = 0; on &= free & still & ~np.isin(part, (3, 7, 8, 10, 11, 12)); out[on] = k; print("  as on", of, ":", cid, k, int(on.sum()), "for", len(SAME[to]))
        if cid.startswith("lp-sprinter"): out[free & (out == 3) & (part == 6)] = 0  # (its wipers)
        for k, x, y in TOOTH.get(cid, []):
            c = P.mean(1); on = free & (out == k) & (np.hypot(c[:, 0] - x, c[:, 1] - y) < 0.006); out[on] = 0; print("  a tooth off:", cid, k, int(on.sum()))
        for k, side, x0, x1, y0, y1, z0, z1 in WHOLE.get(cid, []):
            z = P[:, :, 2] * side; on = free & (P[:, :, 0].min(1) > x0) & (P[:, :, 0].max(1) < x1) & (P[:, :, 1].min(1) > y0) & (P[:, :, 1].max(1) < y1) & (z.min(1) > z0) & (z.max(1) < z1) & ~np.isin(part, (7, 8, 9, 10, 11, 12)); print("  whole door:", cid, k, side, int((on & (out != k)).sum()), "more"); out[on] = k
        if "fix" in opt: out = pid.copy()
        c = P.mean(1)
        if cid in SEEN:
            k, at = SEEN[cid]; on = np.zeros(len(tri), bool)
            for x, y, z in at: on |= (np.abs(c[:, 0] - x) < .004) & (np.abs(c[:, 1] - y) < .004) & (np.abs(np.abs(c[:, 2]) - z) < .004)
            print("  seen:", cid, k, int((on & (out != k)).sum()), "of", 2 * len(at)); out[on] = k
        for k, own in LID[cid] if isinstance(LID.get(cid), list) else [LID[cid]] if cid in LID else []: on = own(P, part) & still & np.isin(out, (0, k)); print("  its lid whole:", cid, k, int((out == k).sum()), "and", int((on & (out != k)).sum())); out[on & (out != k)] = k; out[(out == 3) & ~on & (cid == "lp-ural-4320")] = 0  # (its grille is the front's)
        if cid in HOUSING:
            x0, x1, y0, y1, z0 = HOUSING[cid]; on = (P[:, :, 0].min(1) > x0) & (P[:, :, 0].max(1) < x1) & (P[:, :, 1].min(1) > y0) & (P[:, :, 1].max(1) < y1) & (np.abs(P[:, :, 2]).min(1) > z0) & (out == 0); print("  its mirror on the door:", cid, int(on.sum())); out[on] = 1
        if cid in LIP:
            y = LIP[cid]; on = (out == 5) & still & (P[:, :, 1].max(1) < y); out[on] = 7; print("  the bumper's, not its tailgate's:", cid, int(on.sum()), "marked", int((marks[on] != 255).sum()))
        if cid in MIRROR:
            s = MIRROR[cid]; good = np.flatnonzero((c[:, 2] * s > .02) & still); Q = P[good] * [1, 1, -1]; n_m = 0; mid = Q.mean(1); lo, hi = Q.min(1) - .001, Q.max(1) + .001
            for i in np.flatnonzero((c[:, 2] * s < -.02) & still):
                d = np.abs(mid - c[i]).max(1); j = good[d.argmin()] if d.min() < .006 else None
                if j is None:  # (cut otherwise there: the one its middle lies on)
                    for q in np.flatnonzero(((lo <= c[i]) & (hi >= c[i])).all(1)):
                        e1, e2 = Q[q, 1] - Q[q, 0], Q[q, 2] - Q[q, 0]; nn = np.cross(e1, e2); l2 = nn @ nn
                        if l2 < 1e-14: continue
                        v = c[i] - Q[q, 0]; a1, a2 = np.cross(v, e2) @ nn / l2, np.cross(e1, v) @ nn / l2
                        if a1 > -.02 and a2 > -.02 and a1 + a2 < 1.02 and abs(v @ nn) / l2 ** .5 < .012: j = good[q]; break
                if j is not None and out[i] != out[j] and (out[i] in (1, 2) or out[j] in (1, 2)): out[i] = out[j]; n_m += 1
            print("  as its other side:", cid, n_m)
        # (a pane is one thing: whole the panel's that has most of it. Half of the Urus's back window went up with its boot and half stayed, a shut line across the glass)
        gl = np.flatnonzero((part == 3) & still); gn = np.cross(P[gl][:, 1] - P[gl][:, 0], P[gl][:, 2] - P[gl][:, 0]); ga = np.linalg.norm(gn, axis=1); gn /= np.maximum(ga, 1e-12)[:, None]; at_e = defaultdict(list); ea, eb = [], []
        for q, t in enumerate(w[gl]):
            for x, y in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
                for o in at_e[(min(x, y), max(x, y))]:
                    if abs(gn[q] @ gn[o]) > .9: ea.append(q); eb.append(o)
                at_e[(min(x, y), max(x, y))].append(q)
        _, pane = connected_components(csr_matrix((np.ones(len(ea)), (ea, eb)), (len(gl), len(gl))), directed=False) if len(gl) else (0, np.zeros(0, int))
        for h in np.unique(pane):
            z = pane == h; of = np.bincount(out[gl[z]], ga[z], 9)
            if (of > 0).sum() > 1: k = int(of.argmax()); m = gl[z & (out[gl] != k)]; print("  its pane whole:", cid, k, len(m), "of", int(z.sum()), "marked", int((marks[m] != 255).sum())); out[m] = k
        # (a wiper stays with the scuttle: a piece of its own at the bonnet's back edge or behind it, over the glass, went up with the bonnet)
        lid = (out == 3) & still
        if lid.any():
            ar = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1); g = np.bincount(piece[lid], ar[lid]).argmax(); main = P[lid & (piece == g)].reshape(-1, 3); n_w = 0
            for h in np.unique(piece[lid]):
                z = lid & (piece == h)
                if h == g or ar[z].sum() > .3: continue
                # (the bonnet's own back edge over the piece's width)
                lo, hi = P[z][:, :, 2].min() - .08, P[z][:, :, 2].max() + .08; over = main[(main[:, 2] > lo) & (main[:, 2] < hi)]
                if c[z][:, 0].mean() < np.quantile(main[:, 0], .02) + .06 or len(over) and c[z][:, 0].mean() < over[:, 0].min() + .05: n_w += int(z.sum()); out[z] = 0
            if n_w: print("  its wipers off the bonnet:", cid, n_w)
        on = side_mirrors(cid, P, part, still, out); out[out == 8] = 1; out[on] = 8; print("  its mirrors:", cid, int((on & (c[:, 2] < 0)).sum()), int((on & (c[:, 2] > 0)).sum()))
        mk = marks != 255; ch = mk & (out != marks); FIX[cid] = sorted({(int(i), int(p)) for i, p in zip(ids[ch], out[ch])}) if ch.any() else []; have[cid] = runs(n_src, ids, out, max(int(ids.max()) + 1, n_src)); print(f"{cid}: {'by hand' if hand else 'guessed'}, moved {flips}, {len(have[cid]) // 3} runs; {len(FIX[cid])} of {int(mk.sum())} marks changed")
    if "fixes" in opt: Path(opt["fixes"]).write_text(json.dumps(FIX))
    OUT.write_text("{\n" + ",\n".join(f'"{k}":{json.dumps(v, separators=(",", ":"))}' for k, v in have.items()) + "\n}\n"); print(OUT.stat().st_size)
