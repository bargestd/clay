"""What the beach bars are fitted out with (Kobina, 22 Dec 2026: "they all look alike and lack character ... I'm not
impressed with where they serve or the bar counters ... AAA"): the pieces a counter, a back bar, a lamp or a wall is put
together from, each cut from its own place in the scans and pictures of public/textures/bar_*.ktx2
(pipeline/accra_pipeline/bartex.py, drawn by src/surface/bar.ts). blender/lib/bar_looks.py is what each bar has.

A piece takes one plank's or cane's strip of its layer, at a random place along the grain, and is never longer than the
scan without a joint: so the joints of the thing are the texture's seams, and nothing repeats (CLAUDE.md).

Kit(f) gathers one bar's pieces in the frame f (u along the counter, v away from its customers, z up) and makes one mesh
of them. In the full model that is a near part (drawn within the detail range, one draw a bar), over a plain mass
in the main mesh; in the plain model (LOW) the same pieces with fewer faces."""
import json
import math
import random

import bpy
from mathutils import Matrix, Vector

import accra as A

TEX = json.loads((A.ROOT / "public/textures/bar.json").read_text())
LAY = {q["name"]: q for q in TEX["layers"]}
FIN = {"bamboo": "bamb", "stone": "slab"}                    # (a layer's finish in the material's name, where it differs)
PIC = TEX["pictures"]
_letters = A.ROOT / "pipeline/cache/barkit/letters.json"     # (the name boards' words as outlines: accra_pipeline.barletters)
LETTERS = json.loads(_letters.read_text()) if _letters.exists() else {}
AS_IS = "#bcbcbc"                                            # the tint that leaves a scan as it is


def shade(c: str, k: float) -> str:
    c = c.lstrip("#")
    return "#" + "".join(f"{max(0, min(255, round(int(c[i:i + 2], 16) * k))):02x}" for i in (0, 2, 4))


def look(lay, tint=None, rough=None, metal=None, glow=None):
    """a layer's material: tint None the scan as it is, a natural wood or straw at its own brightness (bar.json
    `natural`)"""
    if tint is None:
        n = LAY[lay].get("natural", 1.0) if lay in LAY else 1.0
        g = round(255 * (0.5 * n) ** (1 / 2.2))
        tint = f"#{g:02x}{g:02x}{g:02x}"
    return A.op(FIN.get(lay, lay), tint, rough, metal, glow)


class Mat:
    """a material named before the scene it goes into is there (A.reset() clears every material): made when it is used"""
    def __init__(self, *a):
        self.a = a


V3 = lambda p: Vector(p)


class Kit:
    def __init__(self, f, low=False, seed=1):
        self.f, self.low = f, low
        self.rnd = random.Random(seed)
        self.pts, self.faces, self.uvs, self.mi, self.smooth, self.mats, self.at_ = [], [], [], [], [], [], {}
        self.top_is = None                                   # the colour of the counter's top laid last (beach.py counter)

    # ---- the mesh
    def m(self, mat):
        if isinstance(mat, Mat):
            mat = A.op(*mat.a)
        i = self.at_.get(mat.name)
        if i is None:
            i = self.at_[mat.name] = len(self.mats)
            self.mats.append(mat)
        return i

    def add(self, pts):
        n = len(self.pts)
        self.pts += [tuple(p) for p in pts]
        return range(n, n + len(pts))

    def face(self, ix, uv, mat, smooth=False):
        self.faces.append(tuple(ix)); self.uvs += [tuple(q) for q in uv]; self.mi.append(self.m(mat)); self.smooth.append(smooth)

    def quad(self, pts, uv, mat, smooth=False):
        self.face(self.add(pts), uv, mat, smooth)

    def tris(self):
        return sum(len(q) - 2 for q in self.faces)

    def done(self, name, most=None):
        """the mesh as an object; with `most`, no object has more materials than that: those over it are objects of their
        own, <name>-2 and on (the model editor's materials are a byte a vertex)"""
        if not self.faces:
            return None
        if not most or len(self.mats) <= most:
            return self.object(name, self.pts, self.faces, self.uvs, self.mi, self.smooth, self.mats)
        at, first, out = 0, [], []
        for q in self.faces:
            first.append(at)
            at += len(q)
        for i in range(0, len(self.mats), most):
            ks, new = [k for k, m in enumerate(self.mi) if i <= m < i + most], {}
            faces = [tuple(new.setdefault(p, len(new)) for p in self.faces[k]) for k in ks]
            uvs = [q for k in ks for q in self.uvs[first[k]:first[k] + len(self.faces[k])]]
            out.append(self.object(name + (f"-{i // most + 1}" if i else ""), [self.pts[p] for p in new], faces, uvs, [self.mi[k] - i for k in ks], [self.smooth[k] for k in ks], self.mats[i:i + most]))
        return out[0]

    @staticmethod
    def object(name, pts, faces, uvs, mi, smooth, mats):
        me = bpy.data.meshes.new(name)
        me.from_pydata(pts, [], faces)
        for mt in mats:
            me.materials.append(mt)
        me.polygons.foreach_set("material_index", mi)
        me.polygons.foreach_set("use_smooth", smooth)
        lay = me.uv_layers.new(name="UVMap")
        lay.data.foreach_set("uv", [c for q in uvs for c in q])
        me.update()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob

    # ---- places
    def P(self, u, v, z):
        return Vector(self.f.P(u, v, z))

    def D(self, u, v, z=0.0):
        """a direction of the frame"""
        return Vector((self.f.cs * u - self.f.sn * v, self.f.sn * u + self.f.cs * v, z)).normalized()

    # ---- where a piece is cut from
    def strip(self, lay, w, pick=None):
        """u0, u1 of a piece w metres across, from one plank or cane of the layer (pick: which, or a list of which)"""
        q = LAY[lay]
        s = q["strips"]
        i = self.rnd.choice(pick) if isinstance(pick, (list, tuple)) else pick if pick is not None else self.rnd.randrange(len(s))
        a, b = s[i % len(s)]
        inset = 1.5 / TEX["size"]
        a, b = a + inset, b - inset
        k = w / q["m"][0]
        if k < b - a:
            a += self.rnd.random() * (b - a - k); b = a + k
        return (b, a) if self.rnd.random() < 0.5 else (a, b)

    # ---- a board
    def board(self, a, b, n, w, t, lay, tint=None, pick=None, ch=0.0, rough=None, back=False, ends=True, edges=True, k=None, joint=True, end_k=0.55, uv=None, joined=None, backed=False):
        """a plank from a to b (points of the frame) along the middle of its face, the face looking along n (a direction of
        the frame), w across and t thick behind the face; ch its edges' chamfer. Longer than its scan it is laid in pieces,
        their joints staggered by whoever lays them. joined: (a direction across it, whether another plank lies against it on
        the side that comes from, and on the side it goes to). Inside a joint it is dark: no lamp of the game's throws a
        shadow, and a plank's hidden side caught the one behind the wall as a bright white line. backed: something dark lies
        behind the joints (`wall_boards`), so nothing at all is drawn in them. ends: both, or (at a, at b)"""
        A_, B_ = self.P(*a) if not isinstance(a, Vector) else a, self.P(*b) if not isinstance(b, Vector) else b
        N = self.D(*n) if not isinstance(n, Vector) else n
        L = (B_ - A_).length
        if L < 1e-3:
            return
        T = (B_ - A_) / L
        N = (N - T * N.dot(T)).normalized()
        S_ = T.cross(N)
        mh = LAY[lay]["m"][1]
        e0, e1 = ends if isinstance(ends, tuple) else (ends, ends)
        near_, far_ = joined[1:] if joined else (False, False)     # (another against its side at -h, at +h)
        if joined and self.D(*joined[0]).dot(S_) < 0:
            near_, far_ = far_, near_
        if joint and L > mh * 1.02:                           # (in two or more, at an uneven place)
            c = max(0.35, min(0.65, 0.5 + 0.12 * (self.rnd.random() * 2 - 1)))
            M = A_ + T * L * c
            gap = T * (0.0 if self.low else 0.0012)
            for p, q, e in ((A_, M - gap, (e0, not backed)), (M + gap, B_, (not backed, e1))):
                self.board(p, q, N, w, t, lay, tint, pick, ch, rough, back, e, edges, k, joint, end_k, None, joined, backed)
            return
        tone = k if k is not None else self.rnd.choice((0.9, 1.0, 1.08))
        base = tint or look(lay).name.split("_")[2]
        mat = look(lay, shade(base, tone), rough)
        u0, u1 = uv or self.strip(lay, w, pick)
        v0 = self.rnd.random()
        v1 = v0 + L / mh
        h = w / 2
        c = 0.0 if self.low else min(ch, h * 0.4, t * 0.45)
        du = (u1 - u0) * c / w
        F = lambda s, l, d: A_ + S_ * s + T * l - N * d
        self.quad([F(-h + c, 0, 0), F(h - c, 0, 0), F(h - c, L, 0), F(-h + c, L, 0)], [(u0 + du, v0), (u1 - du, v0), (u1 - du, v1), (u0 + du, v1)], mat)
        if edges:
            ue = (u1 - u0) * min(1.0, t / w)
            for hid, s in ((far_, 1), (near_, -1)):
                if hid and backed:
                    continue
                em = look(lay, shade(base, 0.4), 1.0) if hid else mat
                p, q = (u1, u1 - du) if s > 0 else (u0, u0 + du)
                if c:
                    self.quad([F(s * (h - c), 0, 0), F(s * h, 0, c), F(s * h, L, c), F(s * (h - c), L, 0)][::s], [(q, v0), (p, v0), (p, v1), (q, v1)][::s], em)
                self.quad([F(s * h, 0, c), F(s * h, 0, t), F(s * h, L, t), F(s * h, L, c)][::s], [(p, v0), (p - s * ue, v0), (p - s * ue, v1), (p, v1)][::s], em)
        if back:
            self.quad([F(h, 0, t), F(-h, 0, t), F(-h, L, t), F(h, L, t)], [(u0, v0 + .37), (u1, v0 + .37), (u1, v1 + .37), (u0, v1 + .37)], mat)
        if (e0 or e1) and not self.low:
            em = look(lay, shade(base, tone * end_k), rough)
            ve = t / mh
            for l, s in ((0, -1),) * bool(e0) + ((L, 1),) * bool(e1):
                q = [F(-h, l, c), F(h, l, c), F(h, l, t), F(-h, l, t)]
                uvq = [(u0, v0), (u1, v0), (u1, v0 + ve), (u0, v0 + ve)]
                self.quad(q[::s], uvq[::s], em)

    def wall_boards(self, u0, u1, v, z0, z1, lay, w=0.12, t=0.02, tint=None, pick=None, gap=0.003, upright=True, n=(0, -1, 0), ch=0.003, tints=None, w_var=0.25, rough=None, u_axis=True):
        """boards side by side over a wall's face: upright (or level) from u0 to u1 and z0 to z1, the face at v. With
        `tints` each takes one of them; [layer, tint, pick] entries mix layers. Behind their joints one dark face"""
        P = (lambda a, z: (a, v, z)) if u_axis else (lambda a, z: (v, a, z))
        lo, hi = (u0, u1) if upright else (z0, z1)
        at = lo
        q = [(P(a, z)[0] - n[0] * t * 0.92, P(a, z)[1] - n[1] * t * 0.92, z) for a, z in ((u0, z0), (u1, z0), (u1, z1), (u0, z1))]
        cs = [c_ or look(l).name.split("_")[2] for l, c_, _ in tints or [(lay, tint, None)]]
        cs = [[int(c_.lstrip("#")[i:i + 2], 16) for i in (0, 2, 4)] for c_ in cs]
        dark = A.op("render", "#" + "".join(f"{round(0.3 * sum(c_[i] for c_ in cs) / len(cs)):02x}" for i in range(3)), 1.0, 0.0, 0.0)
        q = [self.P(*p) for p in q]
        self.quad(q if (q[1] - q[0]).cross(q[2] - q[1]).dot(self.D(*n)) > 0 else q[::-1], ((0, 0), (1, 0), (1, 1), (0, 1)), dark)
        while at < hi - 0.01:
            wi = min(w * (1 + w_var * (self.rnd.random() * 2 - 1)), hi - at)
            if hi - at - wi < w * 0.45:
                wi = hi - at
            c = at + wi / 2
            l_, t_, p_ = (lay, tint, pick) if not tints else self.rnd.choice(tints)
            dz = 0.0 if self.low else self.rnd.random() * 0.004
            nn = n
            off = lambda q: (q[0] + nn[0] * -dz, q[1] + nn[1] * -dz, q[2])
            j = ((0, 0, 1) if not upright else (1, 0, 0) if u_axis else (0, 1, 0), at > lo, at + wi < hi - 0.01)
            if upright:
                self.board(off(P(c, z0)), off(P(c, z1)), n, wi - gap, t, l_, t_, p_, ch, rough, joined=j, backed=True)
            else:
                self.board(off(P(u0, c)), off(P(u1, c)), n, wi - gap, t, l_, t_, p_, ch, rough, joined=j, backed=True)
            at += wi

    def top_boards(self, u0, u1, v0, v1, z, lay, w=0.14, t=0.04, tint=None, pick=None, ch=0.004, gap=0.002, rough=None, tints=None, over=0.0):
        """a top of planks along u, its upper face at z; over: how unevenly their ends run"""
        n = max(1, round((v1 - v0) / w))
        ws = [1 + 0.18 * (self.rnd.random() * 2 - 1) for _ in range(n)]
        k = (v1 - v0) / sum(ws)
        at = v0
        for i, q in enumerate(ws):
            wi = q * k
            l_, t_, p_ = (lay, tint, pick) if not tints else self.rnd.choice(tints)
            o0, o1 = (self.rnd.random() * over for _ in range(2)) if over and not self.low else (0, 0)
            self.board((u0 - o0, at + wi / 2, z), (u1 + o1, at + wi / 2, z), (0, 0, 1), wi - gap, t, l_, t_, p_, ch, rough, joined=((0, 1, 0), i > 0, i < n - 1))
            at += wi

    # ---- a pole
    def pole(self, a, b, r0, r1=None, lay="bamboo", tint=None, pick=None, seg=None, caps=True, rough=None, k=None, nodes=True, v0=None):
        """a round pole or cane from a to b, tapering from r0 to r1; canes in lengths between nodes, each its own cane of the scan"""
        A_, B_ = self.P(*a) if not isinstance(a, Vector) else a, self.P(*b) if not isinstance(b, Vector) else b
        r1 = r0 if r1 is None else r1
        L = (B_ - A_).length
        if L < 1e-3:
            return
        T = (B_ - A_) / L
        S_ = T.cross(Vector((0, 0, 1)))
        S_ = Vector((1, 0, 0)) if S_.length < 1e-3 else S_.normalized()
        N = S_.cross(T).normalized()
        seg = seg or (4 if self.low else 8 if r0 > 0.012 else 5)
        if seg % 2:
            seg += 1
        q = LAY[lay]
        mh = q["m"][1]
        n = max(1, math.ceil(L / (mh * 0.95)))
        if self.low:
            n = max(1, math.ceil(L / (mh * 2)))
        tone = k if k is not None else self.rnd.choice((0.88, 1.0, 1.1))
        base = tint or look(lay).name.split("_")[2]
        mat = look(lay, shade(base, tone), rough)
        cuts = [0.0] + sorted((i + 0.25 * (self.rnd.random() * 2 - 1)) / n for i in range(1, n)) + [1.0]
        for i in range(n):
            t0, t1 = cuts[i], cuts[i + 1]
            u0, u1 = self.strip(lay, 99, pick)
            vv = self.rnd.random() if v0 is None else v0
            rows = [(t0, 1.0), (t1, 1.0)]
            if nodes and lay == "bamboo" and not self.low and r0 > 0.012 and i < n - 1:
                e = 0.007 / L
                rows = [(t0, 1.0), (t1 - e, 1.0), (t1, 1.09)]
            elif nodes and lay == "bamboo" and not self.low and r0 > 0.012 and i > 0:
                e = 0.007 / L
                rows = [(t0, 1.09), (t0 + e, 1.0), (t1, 1.0)]
            ring = []
            for t, kr in rows:
                r = (r0 + (r1 - r0) * t) * kr
                c = A_ + T * L * t
                ring.append((self.add([c + (S_ * math.cos(2 * math.pi * j / seg) + N * math.sin(2 * math.pi * j / seg)) * r for j in range(seg)]), vv + (t - t0) * L / mh))
            half = seg // 2
            U = lambda j: u0 + (u1 - u0) * ((j if j <= half else seg - j) / half)
            for (ra, va), (rb, vb) in zip(ring, ring[1:]):
                for j in range(seg):
                    e = (j + 1) % seg
                    ue = U(j + 1)
                    self.face([ra[j], ra[e], rb[e], rb[j]], [(U(j), va), (ue, va), (ue, vb), (U(j), vb)], mat, True)
        if caps and not self.low:
            em = look(lay, shade(base, tone * 0.5), rough)
            for c, r, s in ((A_, r0, -1), (B_, r1, 1)):
                ring = self.add([c + (S_ * math.cos(2 * math.pi * j / seg) + N * math.sin(2 * math.pi * j / seg)) * r for j in range(seg)])
                u0, u1 = self.strip(lay, 0.02, pick)
                uv = [(u0 + (u1 - u0) * (0.5 + 0.5 * math.cos(2 * math.pi * j / seg)), 0.3 + 0.01 * math.sin(2 * math.pi * j / seg)) for j in range(seg)]
                self.face(list(ring)[::s], uv[::s], em)

    def split(self, a, b, n, w, lay="bamboo", tint=None, pick=None, bulge=0.4, k=None):
        """a cane split in half, its round side looking along n: a cladding's"""
        A_, B_ = self.P(*a), self.P(*b)
        N = self.D(*n)
        L = (B_ - A_).length
        T = (B_ - A_) / L
        S_ = T.cross(N)
        mh = LAY[lay]["m"][1]
        tone = k if k is not None else self.rnd.choice((0.86, 0.95, 1.02, 1.1))
        base = tint or look(lay).name.split("_")[2]
        mat = look(lay, shade(base, tone))
        u0, u1 = self.strip(lay, 99, pick)
        v0 = self.rnd.random()
        prof = [(-0.5, 0.0), (0.5, 0.0)] if self.low else [(-0.5, 0.0), (-0.36, 0.7), (0.0, 1.0), (0.36, 0.7), (0.5, 0.0)]
        r = [self.add([A_ + T * L * t + S_ * (x * w) + N * (y * w * bulge) for x, y in prof]) for t in (0, 1)]
        for i in range(len(prof) - 1):
            ua, ub = (u0 + (u1 - u0) * (prof[j][0] + 0.5) for j in (i, i + 1))
            self.face([r[0][i], r[0][i + 1], r[1][i + 1], r[1][i]], [(ua, v0), (ub, v0), (ub, v0 + L / mh), (ua, v0 + L / mh)], mat, True)
        if not self.low:                                      # (its cut end)
            e = [A_ + T * L + S_ * (x * w) + N * (y * w * bulge) for x, y in prof]
            self.quad(e, [(u0 + (u1 - u0) * (x + 0.5), v0) for x, _ in prof], look(lay, shade(base, tone * 0.55)))

    def lash(self, c, axis, r, h=0.05, tint="#c2ab80", turns=None):
        """rope wound round a joint: about the axis (a direction of the frame), r from it, h wide"""
        if self.low:
            return
        C, T = self.P(*c), self.D(*axis)
        S_ = T.cross(Vector((0, 0, 1)))
        S_ = Vector((1, 0, 0)) if S_.length < 1e-3 else S_.normalized()
        N = S_.cross(T).normalized()
        seg = 8
        mat = look("odds", tint)
        a, b = LAY["odds"]["strips"][1]
        a, b = a + 0.003, b - 0.003
        k = min(1.0, h / (0.0625 * LAY["odds"]["m"][0]))
        per = 2 * math.pi * r / LAY["odds"]["m"][1]
        rows = [(-0.5, 0.0), (-0.42, 1.0), (0.42, 1.0), (0.5, 0.0)]
        ring = [self.add([C + T * h * x + (S_ * math.cos(2 * math.pi * j / seg) + N * math.sin(2 * math.pi * j / seg)) * (r + 0.006 * y) for j in range(seg + 1)]) for x, y in rows]
        for i in range(3):
            ua, ub = (a + (b - a) * k * (rows[q][0] + 0.5) for q in (i, i + 1))
            for j in range(seg):
                self.face([ring[i][j], ring[i][j + 1], ring[i + 1][j + 1], ring[i + 1][j]], [(ua, per * j / seg), (ua, per * (j + 1) / seg), (ub, per * (j + 1) / seg), (ub, per * j / seg)], mat, True)

    def rope(self, a, b, r=0.011, sag=0.0, n=None, tint="#c2ab80"):
        """a rope from a to b, hanging `sag` in the middle"""
        n = n or (1 if sag == 0 else (3 if self.low else 8))
        P_ = [Vector(a) + (Vector(b) - Vector(a)) * (i / n) - Vector((0, 0, sag * 4 * (i / n) * (1 - i / n))) for i in range(n + 1)]
        P_ = [self.P(*p) for p in P_]
        self.tube(P_, r, "odds", tint, 1)

    def tube(self, P_, r, lay, tint=None, pick=None, seg=None, rough=None, close=False):
        """a round line through world points, its texture along it"""
        seg = seg or (3 if self.low else 6)
        mat = look(lay, tint, rough) if lay in LAY else lay
        q = LAY.get(lay)
        u0, u1 = self.strip(lay, 99, pick) if q else (0, 1)
        vv, rings = self.rnd.random(), []
        up = Vector((0, 0, 1))
        for i, p in enumerate(P_):
            d = (P_[min(i + 1, len(P_) - 1)] - P_[max(i - 1, 0)])
            if close:
                d = P_[(i + 1) % len(P_)] - P_[i - 1]
            d.normalize()
            s = d.cross(up)
            s = Vector((1, 0, 0)) if s.length < 1e-3 else s.normalized()
            n = s.cross(d).normalized()
            if i:
                vv += (p - P_[i - 1]).length / (q["m"][1] if q else 1)
            rings.append((self.add([p + (s * math.cos(2 * math.pi * j / seg) + n * math.sin(2 * math.pi * j / seg)) * r for j in range(seg)]), vv))
        pairs = list(zip(rings, rings[1:]))
        if close:
            pairs.append((rings[-1], (rings[0][0], vv + (P_[0] - P_[-1]).length / (q["m"][1] if q else 1))))
        U = lambda j: u0 + (u1 - u0) * (1 - abs(1 - 2 * j / seg))
        for (ra, va), (rb, vb) in pairs:
            for j in range(seg):
                e = (j + 1) % seg
                self.face([ra[j], ra[e], rb[e], rb[j]], [(U(j), va), (U(j + 1), va), (U(j + 1), vb), (U(j), vb)], mat, True)

    def rail(self, u0, u1, v0, v1, z0, z1, lay, tint=None, rough=None, skip="b"):
        """a long rail of a sheet layer (rust): its scan in metres along it, there and back again so it never starts over at a cut"""
        q, m = LAY.get(lay), look(lay, tint, rough)
        w, h = q["m"]
        o, y = self.rnd.random(), self.rnd.random()

        def side(p, along, up, L, H):                          # (from the corner p: `along` its length, `up` its width)
            s = 0.0
            while s < L - 1e-6:
                t = (s / w + o) % 2
                e = min(L, s + (1 - t % 1) * w)
                a, b = (t, t + (e - s) / w) if t < 1 else (2 - t, 2 - t - (e - s) / w)
                at = lambda d, r: self.P(*(p[i] + along[i] * d + up[i] * r for i in range(3)))
                self.quad([at(s, 0), at(e, 0), at(e, H), at(s, H)], [(a, y), (b, y), (b, y + H / h), (a, y + H / h)], m)
                s = e
        D, W, H = u1 - u0, v1 - v0, z1 - z0
        for c, a in (("f", ((u0, v0, z0), (1, 0, 0), (0, 0, 1), D, H)), ("b", ((u1, v1, z0), (-1, 0, 0), (0, 0, 1), D, H)), ("t", ((u0, v0, z1), (1, 0, 0), (0, 1, 0), D, W)),
                     ("d", ((u0, v1, z0), (1, 0, 0), (0, -1, 0), D, W)), ("l", ((u0, v1, z0), (0, -1, 0), (0, 0, 1), W, H)), ("r", ((u1, v0, z0), (0, 1, 0), (0, 0, 1), W, H))):
            if c not in skip:
                side(*a)

    # ---- plain solids
    def box(self, u0, u1, v0, v1, z0, z1, mat, skip="", ch=0.0):
        """a box of a plain material (metal, plaster, lamp): skip its faces by letter: f(ront) b(ack) l(eft) r(ight) t(op) d(own)"""
        P = self.P
        c = 0.0 if self.low else ch
        w = lambda pts: self.quad(pts, [(0, 0), (1, 0), (1, 1), (0, 1)][:len(pts)], mat)
        a0, a1, b0, b1, c0, c1 = u0 + c, u1 - c, v0 + c, v1 - c, z0 + c, z1 - c
        S_ = {
            "f": [(a0, v0, c0), (a1, v0, c0), (a1, v0, c1), (a0, v0, c1)], "b": [(a1, v1, c0), (a0, v1, c0), (a0, v1, c1), (a1, v1, c1)],
            "l": [(u0, b1, c0), (u0, b0, c0), (u0, b0, c1), (u0, b1, c1)], "r": [(u1, b0, c0), (u1, b1, c0), (u1, b1, c1), (u1, b0, c1)],
            "t": [(a0, b0, z1), (a1, b0, z1), (a1, b1, z1), (a0, b1, z1)], "d": [(a0, b1, z0), (a1, b1, z0), (a1, b0, z0), (a0, b0, z0)]}
        for k, q in S_.items():
            if k not in skip:
                w([P(*p) for p in q])
        if c:                                                 # the twelve edges, and the corners
            for (x0, x1) in ((a0, a1),):
                for (y, yo), (z, zo) in (((b0, v0), (c0, z0)), ((b0, v0), (c1, z1)), ((b1, v1), (c0, z0)), ((b1, v1), (c1, z1))):
                    w([P(x0, yo, z), P(x1, yo, z), P(x1, y, zo), P(x0, y, zo)])
            for (x, xo), (z, zo) in (((a0, u0), (c0, z0)), ((a0, u0), (c1, z1)), ((a1, u1), (c0, z0)), ((a1, u1), (c1, z1))):
                w([P(xo, b0, z), P(xo, b1, z), P(x, b1, zo), P(x, b0, zo)])
            for (x, xo), (y, yo) in (((a0, u0), (b0, v0)), ((a0, u0), (b1, v1)), ((a1, u1), (b0, v0)), ((a1, u1), (b1, v1))):
                w([P(xo, y, c0), P(x, yo, c0), P(x, yo, c1), P(xo, y, c1)])

    def slab_box(self, u0, u1, v0, v1, z0, z1, kind, tint, ch=0.006, cell=0.6, joint=None, rough=0.25, glow=None):
        """a stone top or panel: cells of the scan's slabs (terrazzo, black, white, cement), each turned its own way, thin joints
        between them (joint: a material, brass or none)"""
        U, V = {"terrazzo": (0.0, 0.5), "black": (0.5, 0.5), "white": (0.0, 0.0), "cement": (0.5, 0.0)}[kind]
        mat = look("stone", tint, rough, None, glow)
        e = 2.5 / TEX["size"]
        P = self.P

        def cellq(pts, w, h):
            """a cell's quad (corners anticlockwise), w x h metres"""
            a, b = min(1.0, w / cell), min(1.0, h / cell)
            t = self.rnd.randrange(8)
            ou, ov = self.rnd.random() * (1 - a), self.rnd.random() * (1 - b)
            q = [(ou, ov), (ou + a, ov), (ou + a, ov + b), (ou, ov + b)]
            if t & 1: q = [(1 - x, y) for x, y in q]
            if t & 2: q = [(x, 1 - y) for x, y in q]
            if t & 4: q = [(y, x) for x, y in q]
            self.quad(pts, [(U + e + x * (0.5 - 2 * e), V + e + y * (0.5 - 2 * e)) for x, y in q], mat)
        n = max(1, math.ceil((u1 - u0) / cell - 0.05))
        nv = max(1, math.ceil((v1 - v0) / cell - 0.05))
        nz = max(1, math.ceil((z1 - z0) / cell - 0.05))
        g = 0.0 if self.low or not joint else 0.0022
        c = 0.0 if self.low else ch
        for i in range(n):
            a, b = u0 + (u1 - u0) * i / n + (g if i else 0), u0 + (u1 - u0) * (i + 1) / n - (g if i < n - 1 else 0)
            for j in range(nv):
                p, q = v0 + c + (v1 - v0 - 2 * c) * j / nv + (g if j else 0), v0 + c + (v1 - v0 - 2 * c) * (j + 1) / nv - (g if j < nv - 1 else 0)
                cellq([P(a, p, z1), P(b, p, z1), P(b, q, z1), P(a, q, z1)], b - a, q - p)
            for j in range(nz):
                p, q = z0 + (z1 - c - z0) * j / nz, z0 + (z1 - c - z0) * (j + 1) / nz
                cellq([P(a, v0, p), P(b, v0, p), P(b, v0, q), P(a, v0, q)], b - a, q - p)
                cellq([P(b, v1, p), P(a, v1, p), P(a, v1, q), P(b, v1, q)], b - a, q - p)
            if c:
                cellq([P(a, v0, z1 - c), P(b, v0, z1 - c), P(b, v0 + c, z1), P(a, v0 + c, z1)], b - a, c)
                cellq([P(b, v1, z1 - c), P(a, v1, z1 - c), P(a, v1 - c, z1), P(b, v1 - c, z1)], b - a, c)
        for u, s in ((u0, -1), (u1, 1)):
            pts = [P(u, v1, z0), P(u, v0, z0), P(u, v0, z1 - c), P(u, v0 + c, z1), P(u, v1 - c, z1), P(u, v1, z1 - c)] if c else [P(u, v1, z0), P(u, v0, z0), P(u, v0, z1), P(u, v1, z1)]
            w, h = v1 - v0, z1 - z0
            uvq = [(0, 0), (w, 0), (w, h - c), (w - c, h), (c, h), (0, h - c)] if c else [(0, 0), (w, 0), (w, h), (0, h)]
            k = (0.5 - 2 * e) / max(cell, w)
            uvq = [(U + e + x * k, V + e + y * k) for x, y in uvq]
            self.quad(pts[::-s], uvq[::-s], mat)
        if g:
            for i in range(1, n):
                u = u0 + (u1 - u0) * i / n
                self.box(u - g, u + g, v0 + c * 0.6, v1 - c * 0.6, z1 - 0.004, z1 + 0.0003, joint, "bdlrf")
                self.box(u - g, u + g, v0 - 0.0003, v0 + 0.004, z0, z1 - c, joint, "bdlrt")
            for j in range(1, nv):
                v = v0 + (v1 - v0) * j / nv
                self.box(u0, u1, v - g, v + g, z1 - 0.004, z1 + 0.0003, joint, "bdlrf")

    def paving(self, u0, u1, v0, v1, z, kind, tint, cell=0.6, rough=0.75, vary=0.07, bond=True, tilt=(0.0, 0.0)):
        """a terrace's slabs laid flat: each its own cut of the scan, turned its own way, a little lighter or darker than the
        next; every other row half a slab on (`bond`). The game draws the joint round each (src/surface/bar.ts BAR_PAVE), by
        the slab's width, which the finish's wear carries. z is its height at (0, 0), `tilt` how it rises a metre along u and v"""
        up = lambda u, v: self.P(u, v, z + tilt[0] * u + tilt[1] * v)
        if self.low:                                     # (one face: tiles of the slabs' size, drawn from its metres)
            s, c = 0.3 / cell, "#" + "".join(f"{round(255 * (int(tint[i:i + 2], 16) / 255) * 0.6 ** (1 / 2.2)):02x}" for i in (1, 3, 5))
            q = ((u0, v0), (u1, v0), (u1, v1), (u0, v1))
            return self.quad([up(*p) for p in q], [((u - u0) * s, (v - v0) * s) for u, v in q], A.op("paver", c, rough, None, 0.0))
        U, V = {"terrazzo": (0.0, 0.5), "black": (0.5, 0.5), "white": (0.0, 0.0), "cement": (0.5, 0.0)}[kind]
        e = 2.5 / TEX["size"]
        n, nv = max(1, round((u1 - u0) / cell)), max(1, round((v1 - v0) / cell))
        mats = [A.op("paver", shade(tint, 1 + vary * t), rough, None, (u1 - u0) / n / 2) for t in (-1, -0.35, 0, 0.35, 1)]
        for j in range(nv):
            off = 0.5 if bond and j % 2 else 0.0
            for i in range(n + (off > 0)):
                x0, x1 = max(i - off, 0.0), min(i + 1 - off, n)
                a, b, p, q = u0 + (u1 - u0) * x0 / n, u0 + (u1 - u0) * x1 / n, v0 + (v1 - v0) * j / nv, v0 + (v1 - v0) * (j + 1) / nv
                c0, c1 = x0 - (i - off), x1 - (i - off)                 # (a slab cut at the end of its row: that much of it)
                uv, t = [(c0, 0), (c1, 0), (c1, 1), (c0, 1)], self.rnd.randrange(8)
                if t & 1: uv = [(1 - x, y) for x, y in uv]
                if t & 2: uv = [(x, 1 - y) for x, y in uv]
                if t & 4: uv = [(y, x) for x, y in uv]
                self.quad([up(a, p), up(b, p), up(b, q), up(a, q)], [(U + e + x * (0.5 - 2 * e), V + e + y * (0.5 - 2 * e)) for x, y in uv], self.rnd.choice(mats))

    def lathe(self, c, prof, mat, seg=None, lay=None, axis=None, uv_m=None, caps=False, pick=None):
        """turned about an axis through c (a direction of the frame; up): prof [(radius, height)]; of a layer: its strip round it,
        mirrored, and along the profile"""
        C = self.P(*c)
        T = self.D(*axis) if axis else Vector((0, 0, 1))
        S_ = T.cross(Vector((0, 0, 1)))
        S_ = Vector((1, 0, 0)) if S_.length < 1e-3 else S_.normalized()
        N = S_.cross(T).normalized() if axis else Vector((0, 1, 0))
        seg = seg or 12
        if self.low:
            seg = max(4, seg // 2)
            prof = prof if len(prof) < 4 else [prof[0], *prof[2:-1:2], prof[-1]]
        if seg % 2:
            seg += 1
        rings, l = [], 0.0
        for i, (r, h) in enumerate(prof):
            if i:
                l += math.dist(prof[i], prof[i - 1])
            rings.append((self.add([C + T * h + (S_ * math.cos(2 * math.pi * j / seg) + N * math.sin(2 * math.pi * j / seg)) * r for j in range(seg)]), l))
        q = LAY.get(lay) if lay else None
        if q:
            a, b = q["strips"][pick or 0]
            a, b = a + 0.002, b - 0.002
            rm = max(r for r, _ in prof)
            rep = max(1, round(math.pi * 2 * rm / ((b - a) * q["m"][0]) / 2))   # (there and back round it, so many times)
            v0 = self.rnd.random()

            def U(j):
                x = j / seg * rep * 2
                x = x % 2
                return a + (b - a) * (x if x <= 1 else 2 - x)
            V = lambda s: v0 + s / q["m"][1]
        else:
            U, V = (lambda j: j / seg), (lambda s: s)
        for (ra, va), (rb, vb) in zip(rings, rings[1:]):
            for j in range(seg):
                e = (j + 1) % seg
                self.face([ra[j], ra[e], rb[e], rb[j]], [(U(j), V(va)), (U(j + 1), V(va)), (U(j + 1), V(vb)), (U(j), V(vb))], mat, True)
        if caps:
            for (r, l_), s in ((rings[0], -1), (rings[-1], 1)):
                self.face(list(r)[::s], [(0.5, 0.5)] * seg, mat)

    # ---- cloth, mats and pictures
    def sheet(self, p00, p10, p11, p01, lay, pick=None, tint=None, size=None, div=1, bow=None, v0=None, u_off=None, rough=None, big=1.0):
        """a mat, weave or net stretched between four corners (of the frame; from below left, anticlockwise from its front), cut from its
        layer at the scale it has (`big` times that), mirrored where it is wider than the scan"""
        q = LAY[lay]
        a, b = q["strips"][pick] if pick is not None else (0.0, 1.0)
        a, b = a + 0.002, b - 0.002
        Q = [self.P(*p) for p in (p00, p10, p11, p01)]
        W_ = ((Q[1] - Q[0]).length + (Q[2] - Q[3]).length) / 2
        h0, h1 = (Q[3] - Q[0]).length, (Q[2] - Q[1]).length      # (as high as each side is: a sloping top cuts the mat, it does not bend it)
        up = lambda s, t: v0 + t * (h0 + (h1 - h0) * s) / hm
        sw, hm = (b - a) * q["m"][0] * big, q["m"][1] * big
        mat = look(lay, tint, rough)
        off = self.rnd.random() if u_off is None else u_off
        v0 = self.rnd.random() if v0 is None else v0
        xs = [0.0]                                            # cuts where the strip turns back
        x = (1 - off) * sw
        while x < W_ - 1e-3:
            xs.append(x / W_); x += sw
        xs.append(1.0)
        fine = max(1, div if not self.low else max(1, div // 3))
        us = sorted(set(xs) | {i / fine for i in range(1, fine)})
        ny = max(1, fine if bow else 1)
        n = (Q[1] - Q[0]).cross(Q[3] - Q[0]).normalized()

        def pt(s, t):
            p = (Q[0] * (1 - s) + Q[1] * s) * (1 - t) + (Q[3] * (1 - s) + Q[2] * s) * t
            return p + bow(s, t, n) if bow else p

        def uu(s, mid):
            d = off * sw + s * W_
            k = math.floor((off * sw + mid * W_) / sw)
            fr = d / sw - k
            return a + (b - a) * (fr if k % 2 == 0 else 1 - fr)
        for s0, s1 in zip(us, us[1:]):
            if s1 - s0 < 1e-5:
                continue
            m_ = (s0 + s1) / 2
            for j in range(ny):
                t0, t1 = j / ny, (j + 1) / ny
                self.quad([pt(s0, t0), pt(s1, t0), pt(s1, t1), pt(s0, t1)],
                          [(uu(s0, m_), up(s0, t0)), (uu(s1, m_), up(s1, t0)), (uu(s1, m_), up(s1, t1)), (uu(s0, m_), up(s0, t1))], mat, bool(bow))

    def pic(self, name, c, w=None, h=None, right=(1, 0, 0), up=(0, 0, 1), glow=None, day=None, tint=AS_IS, rough=0.6, crop=None, bow=None, div=1, flip=False):
        """a painted picture (a poster, a sign, a cloth, a tile) by its name, its middle at c, seen from the front of right x up"""
        q = PIC.get(name)
        if not q:
            missing.add(name)
            return 0.0, 0.0
        w = w or q["w"]
        h = h or w * q["h"] / q["w"]
        C, R, U = self.P(*c), self.D(*right), self.D(*up)
        u0, t, u1, bt = q["r"]
        va, vb = 1 - bt, 1 - t
        if crop:                                              # (x0, x1, y0, y1 of the picture, from below left)
            u0, u1, va, vb = u0 + (u1 - u0) * crop[0], u0 + (u1 - u0) * crop[1], va + (vb - va) * crop[2], va + (vb - va) * crop[3]
        if flip:
            u0, u1 = u1, u0
        mat = A.op(TEX["layers"][q["l"]]["name"], tint, rough, day, glow)     # (day: how much of its glow it keeps by day)
        if not bow:
            self.quad([C - R * w / 2 - U * h / 2, C + R * w / 2 - U * h / 2, C + R * w / 2 + U * h / 2, C - R * w / 2 + U * h / 2], [(u0, va), (u1, va), (u1, vb), (u0, vb)], mat)
            if name in LETTERS and not (self.low or crop or flip or glow):
                self.words(LETTERS[name], C, R * w, U * h)
            return w, h
        n, N = max(2, div // 3 if self.low else div), R.cross(U)
        for i in range(n):
            for j in range(n if not self.low else 1):
                m_ = n if not self.low else 1
                q4 = [(i / n, j / m_), ((i + 1) / n, j / m_), ((i + 1) / n, (j + 1) / m_), (i / n, (j + 1) / m_)]
                self.quad([C + R * (s - 0.5) * w + U * (t_ - 0.5) * h + bow(s, t_, N) for s, t_ in q4], [(u0 + (u1 - u0) * s, va + (vb - va) * t_) for s, t_ in q4], mat, True)
        return w, h

    def words(self, q, C, R, U):
        """a board's own words over its picture, which holds them in 6 mm steps: painted ones a hair off it, gilt ones cut
        out and stood on it; R and U its whole width and height"""
        from mathutils.geometry import tessellate_polygon
        N = R.cross(U).normalized()
        at = lambda p, o: C + R * (p[0] / 10 / q["w"] - 0.5) + U * (0.5 - p[1] / 10 / q["h"]) + N * o
        up = 0
        for r in q["runs"]:
            gilt = r["k"] == "gilt"
            up += not gilt
            o = 0.009 if gilt else 0.002 * up
            mat = A.op("metal", r["c"], 0.36, 0.7, 0.0) if gilt else A.op("render", r["c"], 0.72, 0.0, 0.34)
            for rings in r["p"]:
                flat = [p for ring in rings for p in ring]
                ix = self.add([at(p, o) for p in flat])
                for i, j, l in tessellate_polygon([[Vector((x, -y, 0)) for x, y in ring] for ring in rings]):
                    a, b, c = flat[i], flat[j], flat[l]
                    s = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
                    if s:                                     # (y runs down the picture; its corners shared)
                        self.face([ix[i], ix[j], ix[l]] if s < 0 else [ix[i], ix[l], ix[j]], [(0, 0)] * 3, mat)
                if gilt:
                    for k, ring in enumerate(rings):
                        turn = sum(p[0] * n[1] - n[0] * p[1] for p, n in zip(ring, ring[1:] + ring[:1])) > 0
                        for p, n in zip(ring, ring[1:] + ring[:1]):
                            if turn != (k > 0):
                                p, n = n, p
                            self.quad([at(p, 0), at(n, 0), at(n, o), at(p, o)], [(0, 0)] * 4, mat)

    def tiles(self, u0, u1, z0, z1, v, names, size=None, n=(0, -1, 0), flat=False, grout=None, rough=0.35, tint=AS_IS):
        """a wall (or with `flat` a floor or top: z0..z1 then along v and v its height) of square picture tiles laid in rows, one of
        `names` each or one name for all"""
        names = [names] if isinstance(names, str) else names
        q = PIC.get(names[0])
        if not q:
            missing.add(names[0])
            return
        s = size or q["w"]
        nu, nz = max(1, round((u1 - u0) / s)), max(1, round((z1 - z0) / s))
        w, h = (u1 - u0) / nu, (z1 - z0) / nz
        for i in range(nu):
            for j in range(nz):
                nm = names[(i + j) % len(names)] if len(names) == 2 else self.rnd.choice(names)
                c = (u0 + w * (i + 0.5), z0 + h * (j + 0.5))
                if flat:
                    self.pic(nm, (c[0], c[1], v), w, h, (1, 0, 0), (0, 1, 0), tint=tint, rough=rough)
                else:
                    self.pic(nm, (c[0], v, c[1]), w, h, (-n[1], n[0], 0), (0, 0, 1), tint=tint, rough=rough)


missing: set = set()


def report():
    if missing:
        print("bar kit: pictures not there yet:", ", ".join(sorted(missing)))
