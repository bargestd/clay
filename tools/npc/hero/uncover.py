"""What of the main character his clothes really hide (Kobina, 18 Nov 2026: "the human body has tears between their
neck and shirt collar, upper arm and sleeve, ankle and footwear").

dress.py marks his skin hidden under a garment where a line straight out of it (its normal) meets the garment's cloth
within 7 cm (12 for a shirt), and rings.py gives each such vertex a record so the game draws it only when an edit of
the clothes uncovers it (src/npc/hero.ts). That rule also takes skin that stands in the open beside cloth: the inner
side of his hands hanging by his trousers (684 triangles of his hands were never drawn: holes through them), his
forearm by the waistband, his arm by the shirt's side, his neck and the underside of his jaw over the collar, his ankle
over a shoe or just inside a trouser leg. And it hides skin right up to every opening, so as he moves and the cloth
slides a little on him, the hole behind the opening's edge shows: the tears.

This step goes over the built pack (hero.json, hero0.bin, hero1.bin) and keeps a vertex covered by a garment only if

1. it cannot be seen with that garment on: of RAYS directions within CAP degrees of straight out of it, fewer than
   SEEN_BY get REACH away through his body and that garment (a hand by the trousers, a neck over a collar, skin a
   little way in at a hem are seen; a thigh in its trouser leg is not; one or two rays out are a slit between the
   garment's pieces, not an opening). Each garment by itself: skin under a trouser leg's end is seen with the shoes
   off, which is how he may be dressed;
2. and it is more than the garment's MARGIN, over his surface, from skin that garment leaves open: a band of skin
   kept inside every opening, however tight (over his surface, not through the air: his hand hangs two centimetres
   from his hip, and is no reason to uncover the hip);
3. and it is not his arm or hand under the trousers or shoes, which cover neither.

1 and 2 uncover skin only within WINDOW inside one of the garment's openings (the planes of its rings there: the
waistband and each leg's end, the collar, the hem and each sleeve's end, each shoe's opening): deeper in, rays that
get out have found the garment's fit (his toes standing through a shoe's front), not a way to see him.

Skin that stands through the cloth over it by up to POKE (a garment's fit: his foot through a shoe's side, his crotch
through the trousers' front, where dress.py hides all of his legs whatever its lines meet) stays covered whatever the
three say: seen and drawn, it would show through the cloth.

A cover that fails is taken out of the vertex's record (its garment's vertex set to none); a record with none left
goes; and a hidden triangle any of whose corners has no record left is drawn always, with the rest of him.

And each triangle is wound the way its corners' normals face (a few hundred of each shirt's were not: seen from
outside they were holes in the cloth; the game draws cloth from both sides now, src/npc/materials.ts heroMaterial, and
lights a side by its winding).

Nothing else of the pack changes: his vertices, weights, rings and pictures are as they were, and the game reads it as
before.

Not done here, and still wrong: each shirt's cloth under his arms. dress.py fits a shirt with his arms raised and
brings it down with them, and the cloth between sleeve and body is left crumpled into a wad of faces folded over one
another (nine in ten of a shirt's sharply folded edges are there, 181 to 304 a shirt): a lump behind each arm as he
stands, a flap as he runs. Relaxing those faces here (tried, 18 Nov 2026) laid them smooth as he stands and threw
spikes out of his shoulders as he ran: the moved vertices keep the bones' shares of where they were. It is the fit's
to mend, with the weights, in dress.py.

    cd pipeline && uv run python ../tools/npc/hero/uncover.py IN_DIR OUT_DIR     (hero.json and its .bin files)

build.py runs it on what it has written (pack), so a rebuilt pack has it too.

The rays are marched through points sampled on the surfaces (every GRID m), a step at a time, a point within NEAR of
the ray's place stopping it: no ray caster to install, and a minute or so a level.
"""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree

#: the directions tried from a vertex, how far from straight out of it they go (degrees), and how many of them must
#: get out for it to be seen
RAYS = 40
CAP = 65.0
SEEN_BY = 3
#: a ray that gets this far (m) is in the open
REACH = 0.3
#: the march: its step, how near a surface's sampled point stops a ray, the spacing of those points, and from how far
#: along a ray the vertex's own surface counts (nearer, the points round it would stop every ray)
STEP = 0.003
NEAR = 0.0025
GRID = 0.002
OWN_FROM = 0.006
#: a ray starts this far off the surface
LIFT = 0.0015
#: skin with the garment's cloth within this far behind it (m) stands through the cloth, and stays covered (dress.py's
#: lines take a centimetre; his crotch stands 2 to 3 cm through the trousers' front)
POKE = 0.04
#: how far inside a garment's opening skin can be uncovered at all (m): by its garment, else the first
WINDOW = {"": 0.15, "shoes": 0.03}
#: a garment's openings: its rings there (hero.json's rings, their `ring`)
OPENINGS = {"pants": ("waist", "foot"), "tee": ("neck", "waist", "sleeve_end"), "shoes": ("opening",)}
#: the band of skin kept inside a garment's openings (m): by its garment, else the first
MARGIN = {"": 0.025, "shoes": 0.012}
#: his arms' bones (build.py ARMS): a vertex more than half theirs is his arm or hand
ARM_BONES = (5, 6, 7, 8, 9, 10)
#: the attributes of a level in the order they lie in its file (build.py pack), each from a 4-byte boundary
ORDER = ("pos", "nrm", "mat", "uv", "si", "sw", "ri", "rw", "idx", "cv", "cg", "ct", "ce", "cs", "cidx")


def sample(pos: np.ndarray, tri: np.ndarray, h: float = GRID) -> np.ndarray:
    """points on the triangles, no further apart than `h` along their sides"""
    a, b, c = pos[tri[:, 0]], pos[tri[:, 1]], pos[tri[:, 2]]
    longest = np.maximum(np.maximum(np.linalg.norm(b - a, axis=1), np.linalg.norm(c - b, axis=1)), np.linalg.norm(a - c, axis=1))
    n = np.maximum(1, np.ceil(longest / h).astype(int))
    out = []
    for k in np.unique(n):
        sel = n == k
        i, j = np.meshgrid(np.arange(k + 1), np.arange(k + 1), indexing="ij")
        ok = i + j <= k
        u, v = (i[ok] / k)[None, :, None], (j[ok] / k)[None, :, None]
        out.append((a[sel][:, None] + (b[sel] - a[sel])[:, None] * u + (c[sel] - a[sel])[:, None] * v).reshape(-1, 3))
    return np.concatenate(out) if out else np.zeros((0, 3))


def cap_dirs(n: int = RAYS, cap: float = CAP) -> np.ndarray:
    """`n` directions spread evenly over those within `cap` degrees of +z"""
    k = np.arange(n) + 0.5
    z = 1 - k / n * (1 - np.cos(np.radians(cap)))
    r = np.sqrt(np.maximum(0, 1 - z * z))
    t = k * np.pi * (3 - np.sqrt(5))
    return np.stack([r * np.cos(t), r * np.sin(t), z], 1)


def seen(P: np.ndarray, N: np.ndarray, cloth: cKDTree, own: cKDTree) -> np.ndarray:
    """which of the points `P` (their surface's way out `N`) can be seen: a ray from it gets REACH away past the
    cloth's points and its own surfaces' (`own`: his body, and the mesh it is of)"""
    n = len(P)
    if n == 0:
        return np.zeros(0, bool)
    N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
    # a frame on each: two directions across its normal
    ref = np.where(np.abs(N[:, 1:2]) < 0.9, np.array([[0.0, 1.0, 0.0]]), np.array([[1.0, 0.0, 0.0]]))
    t1 = np.cross(N, ref)
    t1 /= np.linalg.norm(t1, axis=1, keepdims=True) + 1e-12
    t2 = np.cross(N, t1)
    d = cap_dirs()
    O = P + N * LIFT
    got = np.zeros(n, int)
    # (a quarter of the directions first, spread over them all: most of what is seen is found by them, and its other
    # rays are not marched)
    for ks in (np.arange(0, RAYS, 4), np.setdiff1d(np.arange(RAYS), np.arange(0, RAYS, 4))):
        todo = np.flatnonzero(got < SEEN_BY)
        if not len(todo):
            break
        vi = np.repeat(todo, len(ks))
        ki = np.tile(ks, len(todo))
        D = t1[vi] * d[ki, 0:1] + t2[vi] * d[ki, 1:2] + N[vi] * d[ki, 2:3]
        s = STEP
        while len(vi) and s <= REACH:
            pts = O[vi] + D * s
            hit = np.isfinite(cloth.query(pts, distance_upper_bound=NEAR, workers=-1)[0])
            if s >= OWN_FROM:
                hit |= np.isfinite(own.query(pts, distance_upper_bound=NEAR, workers=-1)[0])
            vi, D = vi[~hit], D[~hit]
            s += STEP
        got += np.bincount(vi, minlength=n)
    return got >= SEEN_BY


def pokes(P: np.ndarray, N: np.ndarray, cloth: cKDTree, own: cKDTree) -> np.ndarray:
    """which of the points stand through the cloth: its points within NEAR of the line from the point to POKE under it,
    or to half way through him there where he is thinner than twice that (the top of his foot is 5 cm over its sole:
    the shoe's sole under it is not cloth his foot's top stands through)"""
    N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)
    ts = np.arange(0, POKE + 1e-9, 0.002)
    # how thick he is there: the first of his own surface met going in, from OWN_FROM
    thick = np.full(len(P), np.inf)
    for t in np.arange(OWN_FROM, 2 * POKE + 1e-9, 0.002):
        hit = np.isfinite(own.query(P - N * t, distance_upper_bound=NEAR, workers=-1)[0]) & ~np.isfinite(thick)
        thick[hit] = t
    depth = np.minimum(POKE, thick / 2)
    out = np.zeros(len(P), bool)
    for t in ts:
        out |= np.isfinite(cloth.query(P - N * t, distance_upper_bound=NEAR, workers=-1)[0]) & (t <= depth)
    return out


def along(pos: np.ndarray, tri: np.ndarray, verts: np.ndarray, start: np.ndarray, reach: float) -> np.ndarray:
    """how far each of `verts` is from the nearest of `start` over the surface (along the triangles' edges; its
    vertices that stand at one place, as at a seam of its pictures, are one), inf past `reach`"""
    key = np.round(pos * 1e5).astype(np.int64)
    _, node = np.unique(key, axis=0, return_inverse=True)
    node = node.reshape(-1)
    n = int(node.max()) + 1
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    w = np.linalg.norm(pos[e[:, 0]] - pos[e[:, 1]], axis=1)
    a, b = node[e[:, 0]], node[e[:, 1]]
    ok = a != b
    g = coo_matrix((w[ok], (a[ok], b[ok])), shape=(n, n)).tocsr()
    src = np.unique(node[start])
    if not len(src):
        return np.full(len(verts), np.inf)
    d = dijkstra(g, directed=False, indices=src, limit=reach, min_only=True)
    return d[node[verts]]


def rewind(pos: np.ndarray, nrm: np.ndarray, tri: np.ndarray) -> tuple[np.ndarray, int]:
    """the triangles each wound the way its corners' normals face (their sum), and how many were turned"""
    if not len(tri):
        return tri, 0
    t = tri.astype(int)
    fn = np.cross(pos[t[:, 1]] - pos[t[:, 0]], pos[t[:, 2]] - pos[t[:, 0]])
    vn = nrm[t[:, 0]] + nrm[t[:, 1]] + nrm[t[:, 2]]
    # (only where the normals say so plainly: a third of a unit of the three's sum along the face's own)
    fl = np.linalg.norm(fn, axis=1) + 1e-20
    turn = np.einsum("ij,ij->i", fn, vn) / fl < -0.33
    out = tri.copy()
    out[turn] = out[turn][:, [0, 2, 1]]
    return out, int(turn.sum())


def by_opening(pos: np.ndarray, gverts: np.ndarray, rings: list[dict], window: float) -> np.ndarray:
    """which points lie within `window` inside one of the openings `rings` stand at, or outside it: each ring's plane
    (its centre, its frame's second axis), its inside the side the garment's own vertices (`gverts`) are on; a ring of
    one side (l: x > 0) for that side's points only. A ring with no size (a shirt's sleeve end that rings.py did not
    find) is no test: everything is by it."""
    out = np.zeros(len(pos), bool)
    for r in rings:
        if max(r["radii"]) <= 0.011:
            return np.ones(len(pos), bool)
        c, n = np.array(r["centre"]), np.array(r["frame"][3:6])
        gp, sel = pos[gverts], np.ones(len(pos), bool)
        if r.get("side"):
            left = r["side"] == "l"
            gp = gp[(gp[:, 0] > 0) == left]
            sel = (pos[:, 0] > 0) == left
        inner = 1.0 if len(gp) and np.median((gp - c) @ n) > 0 else -1.0
        out |= sel & (inner * ((pos - c) @ n) < window)
    return out


def read(folder: Path, L: dict) -> dict:
    buf = (folder / L["file"]).read_bytes()
    it = "<u2" if L["index"] == "u16" else "<u4"
    nv, nt, nc, nct = L["nv"], L["nt"], L.get("nc", 0), L.get("nct", 0)
    shape = {"pos": ("<f4", (nv, 3)), "nrm": ("i1", (nv, 4)), "mat": ("u1", (nv,)), "uv": ("<u2", (nv, 2)), "si": ("u1", (nv, 4)),
             "sw": ("u1", (nv, 4)), "ri": ("u1", (nv, 4)), "rw": ("u1", (nv, 4)), "idx": (it, (nt, 3)), "cv": (it, (nc,)),
             "cg": (it, (nc, 2)), "ct": ("i1", (nc, 2)), "ce": ("u1", (nc, 4)), "cs": ("u1", (nc, 4)), "cidx": (it, (nct, 3))}
    return {k: np.frombuffer(buf, t, int(np.prod(s)), L[k]).reshape(s).copy() for k, (t, s) in shape.items()}


def write(folder: Path, L: dict, cols: dict) -> None:
    blob = bytearray()
    for k in ORDER:
        while len(blob) % 4:
            blob.append(0)
        L[k] = len(blob)
        blob += cols[k].tobytes()
    (folder / L["file"]).write_bytes(bytes(blob))


def uncover(L: dict, cols: dict, meta: dict, say=print) -> dict:
    """one level: its covers that hold (cols' cg, and the records and hidden triangles left), and its json's counts"""
    pos = cols["pos"].astype(float)
    nrm = cols["nrm"][:, :3].astype(float) / 127
    parts = L["parts"]
    none = 0xFFFF if L["index"] == "u16" else 0xFFFFFFFF
    nv = L["nv"]
    part_of = np.zeros(nv, int)
    for i, p in enumerate(parts):
        part_of[p["v0"]:p["v0"] + p["nv"]] = i
    tris = lambda p: np.concatenate([cols["idx"][p["t0"]:p["t0"] + p["nt"]], cols["cidx"][p["c0"]:p["c0"] + p["nct"]]]).astype(int)
    body = next(p for p in parts if p["name"] == "body")
    body_pts = sample(pos, tris(body))
    cloth_trees: dict[int, cKDTree] = {}
    cv, cg = cols["cv"].astype(int), cols["cg"].astype(np.int64)
    cg[cg == none] = -1
    arm = cols["sw"][:, :].astype(float)
    arm = np.where(np.isin(cols["si"], ARM_BONES), arm, 0).sum(1) > 0.5 * 255
    kept = cg >= 0
    was = int(kept.sum())
    for pi, p in enumerate(parts):
        if not p["nct"]:
            continue
        recs = np.flatnonzero(part_of[cv] == pi)
        if not len(recs):
            continue
        # (its own surfaces: his body, and the mesh itself where it is a garment: the trousers' top under a shirt)
        own = cKDTree(body_pts if p is body else np.concatenate([body_pts, sample(pos, tris(p))]))
        for gi, g in enumerate(parts):
            pick = (cg[recs] >= 0) & (part_of[np.maximum(cg[recs], 0)] == gi)          # (records, 2)
            if not pick.any():
                continue
            if gi not in cloth_trees:
                cloth_trees[gi] = cKDTree(sample(pos, tris(g)))
            under = np.unique(cv[recs[pick.any(1)]])
            # (only by the garment's openings: its rings there, a shirt's its own)
            kind = g.get("garment", g["name"])
            rs = next((x["rings"] for x in meta.get("shirts", []) if x["part"] == g["name"]), meta.get("rings", []))
            rs = [r for r in rs if r["garment"] == kind and r["ring"] in OPENINGS.get(kind, ())]
            allow = by_opening(pos, np.arange(g["v0"], g["v0"] + g["nv"]), rs, WINDOW.get(kind, WINDOW[""])) if rs else np.ones(nv, bool)
            # (what stands through the cloth stays covered, whatever is found below)
            through = np.zeros(nv, bool)
            through[under] = pokes(pos[under], nrm[under], cloth_trees[gi], own)
            vis = np.zeros(nv, bool)
            vis[under] = seen(pos[under], nrm[under], cloth_trees[gi], own) & ~through[under] & allow[under]
            n_seen = int(vis.sum())
            # (his arms and hands under the trousers or the shoes: never)
            n_arm = 0
            if p is body and g.get("garment", g["name"]) in ("pants", "shoes"):
                n_arm = int((arm[under] & ~vis[under]).sum())
                vis[under[arm[under]]] = True
                through[under[arm[under]]] = False
            # the band inside its openings: within the margin of this mesh's skin the garment leaves open (what it has
            # no cover over, and what is seen)
            covered = np.zeros(nv, bool)
            covered[under] = ~vis[under]
            mine = np.arange(p["v0"], p["v0"] + p["nv"])
            open_ = mine[~covered[mine]]
            still = np.flatnonzero(covered)
            margin = MARGIN.get(g.get("garment", g["name"]), MARGIN[""])
            n_band = 0
            if len(still) and len(open_):
                near = np.isfinite(along(pos, tris(p), still, open_, margin)) & ~through[still] & allow[still]
                covered[still[near]] = False
                n_band = int(near.sum())
            drop = pick & ~covered[cv[recs]][:, None]
            rows = np.repeat(recs[:, None], 2, 1)[drop]
            colsj = np.tile(np.arange(2), (len(recs), 1))[drop]
            kept[rows, colsj] = False
            say(f"    {p['name']} under {g['name']}: {len(under)} vertices covered; {n_seen} seen, {n_arm} his arms', {n_band} in the band"
                f" inside its openings; {int(covered.sum())} still covered ({int(through.sum())} standing through it)")
    cg[~kept] = -1
    # the records with a cover left, and the vertices that still have one
    live = (cg >= 0).any(1)
    has = np.zeros(nv, bool)
    has[cv[live]] = True
    new = {k: v for k, v in cols.items()}
    it = cols["cg"].dtype
    cg_out = cg.copy()
    cg_out[cg_out < 0] = none
    new["cv"] = cols["cv"][live]
    new["cg"] = cg_out[live].astype(it)
    for k in ("ct", "ce", "cs"):
        new[k] = cols[k][live]
    # each mesh's triangles: the hidden ones any of whose corners has no record left go with the drawn
    idx, cidx = [], []
    t0 = c0 = 0
    for p in parts:
        drawn = cols["idx"][p["t0"]:p["t0"] + p["nt"]]
        hid = cols["cidx"][p["c0"]:p["c0"] + p["nct"]]
        stay = has[hid.astype(int)].all(1) if len(hid) else np.zeros(0, bool)
        d2 = np.concatenate([drawn, hid[~stay]]) if len(hid) else drawn
        h2 = hid[stay] if len(hid) else hid
        if len(hid):
            say(f"    {p['name']}: {len(drawn)} triangles drawn -> {len(d2)}, {len(hid)} hidden under the clothes -> {len(h2)}")
        idx.append(d2)
        cidx.append(h2)
        p.update(t0=t0, nt=len(d2), c0=c0, nct=len(h2))
        t0 += len(d2)
        c0 += len(h2)
    new["idx"] = np.concatenate(idx).astype(cols["idx"].dtype)
    new["cidx"] = np.concatenate(cidx).astype(cols["cidx"].dtype).reshape(-1, 3)
    # each triangle wound as its corners' normals face
    turned = []
    for p in parts:
        n_t = 0
        for k, a, b in (("idx", p["t0"], p["nt"]), ("cidx", p["c0"], p["nct"])):
            new[k][a:a + b], n = rewind(pos, nrm, new[k][a:a + b])
            n_t += n
        if n_t:
            turned.append(f"{p['name']} {n_t}")
    say("    triangles wound against their normals, turned: " + (", ".join(turned) or "none"))
    L.update(nt=t0, nct=c0, nc=int(live.sum()))
    say(f"    covers {was} -> {int((cg >= 0).sum())}; records {len(cv)} -> {int(live.sum())}")
    return new


def patch(src: Path, out: Path, say=print) -> None:
    """the pack in `src` with its covers gone over, written to `out` (which may be `src`)"""
    meta = json.loads((src / "hero.json").read_text())
    # (once only: a second pass would take the band inside the openings in again from where the first left it)
    if meta.get("uncovered"):
        say("  already gone over: left as it is")
        return
    meta["uncovered"] = 1
    done = []
    for i, L in enumerate(meta["levels"]):
        if not L.get("nc"):
            continue
        say(f"  level {i}:")
        cols = read(src, L)
        done.append((L, uncover(L, cols, meta, say)))
    out.mkdir(parents=True, exist_ok=True)
    if out.resolve() != src.resolve():
        for f in src.glob("hero*"):
            if f.is_file():
                shutil.copy2(f, out / f.name)
    for L, cols in done:
        write(out, L, cols)
    (out / "hero.json").write_text(json.dumps(meta, indent=1))
    say(f"  wrote {out / 'hero.json'} and its levels")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    patch(Path(sys.argv[1]), Path(sys.argv[2]))
