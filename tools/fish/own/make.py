"""Our own five fish, made the way the fish kit's maker makes his (CC0: models/fish-kit/making, scripts/fishgen): a side photo and the same photo without its
fins become a body, fin sheets and eyes. This adds our rows (species.json) to his table and, for what his fish have not, three things of our own; nothing of
his is edited:
  "solid": t     the fins but the tail have thickness (t of the length at the root) and are stiff, as a shark's are; the tail has it and swings with the body
  "wing": {...}  the pectorals are held out from the body like wings, `out` degrees from hanging, and do not fold (they lift the shark: it cannot fold them)
  "hammer": {...} the head's two lobes, a wing across the snout: the photo sees it end on, with an eye at each end
  "blunt", "small_fins", "even_back"  below
  Blender -b --factory-startup -P make.py -- <his scripts/fishgen> <id> ..."""
import json, math, os, sys
import numpy as np
args = sys.argv[sys.argv.index("--") + 1:]
sys.path.insert(0, args[0])
import build as b  # noqa: E402  (his stand-in for a missing <id>_nofins.png too)
fg = b.fg
rows = {k: v for k, v in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "species.json"))).items() if k != "about"}
for sid, r in rows.items():
    fg.SPECIES[sid] = {**fg.NEW_FISH, **{k: (tuple(v) if k == "sec" else v) for k, v in r.items() if k != "actor"}}

his_eyes, his_fins = fg.build_eyes, fg.build_fins


def inside(mask, steps=24, px=2):
    """how deep in a shape each of its pixels lies, 0 at its edge to 1 at `steps` * px in"""
    d, m = np.zeros(mask.shape, np.float32), mask.copy()
    for _ in range(steps):
        m = fg.erode(m, px)
        if not m.any():
            break
        d += m
    return d / steps


def fins(F):
    parts, cfg = his_fins(F), F.cfg
    wing, t = cfg.get("wing"), cfg.get("solid", 0)
    L, out = cfg["length"], []
    for q in parts:
        pix = q["pix"]
        if q["kind"] == "pect" and wing:
            (x0, y0), (x1, y1) = F.pect_base
            side = 1.0 if q["piv"][1] > 0 else -1.0
            a = math.radians(wing["out"])
            k = np.clip((pix[:, 0] - x0) / (x1 - x0), 0, 1)
            xb, yb = x0 + k * (x1 - x0), y0 + k * (y1 - y0)
            w = np.asarray(F.surface_y(np.clip(xb, F.XF, F.XB), yb), float) - 0.006 * L
            X, Z = F.to_m(pix[:, 0], pix[:, 1])
            _, Zb = F.to_m(xb, yb)
            down = Zb - Z                       # how far it hangs below its root in the photo
            # (it curves down a little towards its tip, as a shark's does)
            tip = np.clip(down / max(down.max(), 1e-9), 0, 1)
            dr = a - math.radians(wing.get("droop", 8)) * tip
            q["verts"] = np.stack([X, side * (w + down * np.sin(dr)), Zb - down * np.cos(dr)], -1)
            q["part"], q["weight"] = 5, np.zeros(len(pix))
            q["piv"] = np.array([float(F.to_m(np.mean([x0, x1]), 0)[0]), side * float(np.mean(w)), float(F.to_m(0, np.mean([y0, y1]))[1])])
        tail = q["kind"].startswith("median") and F._is_caudal(q["mask"])
        if t and (q["kind"].startswith("median") or q["kind"] == "pect"):
            d = inside(q["mask"])
            yi, xi = np.clip(pix[:, 1].astype(int), 0, F.H - 1), np.clip(pix[:, 0].astype(int), 0, F.W - 1)
            # (thickest at its root and a third of the way back from its front edge; nothing at its rim)
            ys, xs = np.nonzero(q["mask"])
            root = (np.abs(pix[:, 1] - np.clip(pix[:, 1], F.TOP(np.clip(pix[:, 0], F.XF, F.XB)), F.BOT(np.clip(pix[:, 0], F.XF, F.XB)))) / max(ys.max() - ys.min(), 1))
            if q["kind"] == "pect":
                root = np.clip((pix[:, 1] - np.mean([p[1] for p in F.pect_base])) / max(ys.max() - ys.min(), 1), 0, 1)
            th = t * L * np.sqrt(np.clip(d[yi, xi], 0, 1)) * (1 - 0.65 * np.clip(root, 0, 1)) * (0.6 if tail else 1)
            V, Fc = np.asarray(q["verts"], float), q["faces"]
            N = np.zeros_like(V)
            for f in Fc:
                c = np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]]) + np.cross(V[f[2]] - V[f[0]], V[f[3]] - V[f[0]])
                for i in f:
                    N[i] += c
            N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
            n = len(V)
            q["verts"] = np.vstack([V + N * th[:, None], V - N * th[:, None]])
            q["faces"] = list(Fc) + [tuple(i + n for i in f[::-1]) for f in Fc]
            q["pix"] = np.vstack([pix, pix])
            wt = q.get("weight", np.ones(n))
            q["weight"] = np.concatenate([wt, wt])
            if q["part"] == 1 and not tail:
                q["weight"] = -np.ones(2 * n)
        out.append(q)
    return out


def lobe(F):
    """the hammer's outline, from the photo: `front`, `back`, `y`, `thick` px; `half` its half span, a share of the length"""
    h = F.cfg["hammer"]
    return h, h["half"] * F.cfg["length"], h["thick"] * F.S


def eyes(F):
    obs = his_eyes(F)
    if F.cfg.get("hammer"):
        h, W, T = lobe(F)
        for (ex, ey, r), ob in zip(F.eyes, obs):
            ys = float(F.surface_y(ex, ey))
            for v in ob.data.vertices:
                s = 1 if v.co[1] > 0 else -1
                v.co[1] = s * (W + 0.7 * (abs(v.co[1]) - ys) - 0.3 * r * F.S)
                v.co[2] -= 0.01 * F.cfg["length"]
                v.co[0] += h.get("eye_dx", 0) * F.S
    return obs


def hammer(F):
    h, W, T = lobe(F)
    L = F.cfg["length"]
    # stations out from the middle; past `flat` it rounds off to its end
    flat, n_in, n_end, NR = 0.86, 12, 6, 20
    q = np.concatenate([flat * np.linspace(0, 1, n_in) ** 1.25, flat + (1 - flat) * np.sin(np.linspace(0, np.pi / 2, n_end + 1)[1:])])
    x0, x1, yc = h["front"], h["back"], h["y"]
    verts, faces, skin, end = [], [], [], []
    for side in (1, -1):
        o = len(verts)
        for i, a in enumerate(q):
            e = 0.7 + 0.3 * math.sqrt(max(0.0, 1 - ((a - flat) / (1 - flat)) ** 2)) if a > flat else 1.0
            if i == len(q) - 1:
                e = 0.6
            # its front edge sweeps back and is notched in the middle and halfway out; its back edge runs into the neck
            neck = math.exp(-(a / 0.3) ** 2)
            sweep = h.get("sweep", 0.022) * L / F.S * a * a
            notch = h.get("notch", 6) * (math.exp(-(a / 0.10) ** 2) + 0.7 * math.exp(-((a - 0.52) / 0.09) ** 2))
            f0, f1 = x0 + sweep + notch, x1 - h.get("back_in", 18) * a * (1 - a) * 4 + 0.25 * sweep + h.get("neck", 70) * neck
            c, hc = 0.5 * (f0 + f1), 0.5 * (f1 - f0) * e
            for k in range(NR):
                t = 2 * np.pi * k / NR
                cx, sy = np.cos(t), np.sin(t)
                xx = c - hc * cx
                # a wing's section: its front blunt, its back drawn out; thicker where it runs into the head
                ty = h["thick"] * e * abs(sy) ** 0.9 * (0.72 + 0.42 * cx - 0.14 * cx * cx) * (1.15 - 0.15 * a) * (1 + 0.5 * neck)
                yy = yc - ty if sy > 0 else yc + 0.85 * ty
                X, Z = F.to_m(xx, yy)
                verts.append((X, side * a * W * (1.0 if i < len(q) - 1 else 0.985), Z - 0.01 * L * a * a))
                end.append((xx, yy))
                # its skin is the back's above and the throat's below, from the plain stretch behind the head (the photo sees the lobe only end on)
                sx = h["skin"][0] + (h["skin"][1] - h["skin"][0]) * (0.5 - 0.5 * cx) * 0.5 + (h["skin"][1] - h["skin"][0]) * 0.5 * a
                tp, bt = float(F.TOP(sx)), float(F.BOT(sx))
                up = (0.12 + 0.24 * (1 - abs(sy)) ** 0.7) if sy > 1e-6 else (0.95 - 0.2 * (1 - abs(sy)) ** 0.7) if sy < -1e-6 else 0.5
                skin.append((sx, tp + (bt - tp) * up))
        tip = len(verts)
        c = 0.5 * (x0 + x1) + 0.5 * h.get("sweep", 0.022) * L / F.S
        X, Z = F.to_m(c, yc)
        verts.append((X, side * W, Z - 0.01 * L)); end.append((c, yc)); skin.append((c, yc))
        for i in range(len(q) - 1):
            for k in range(NR):
                k2 = (k + 1) % NR
                f = (o + i * NR + k, o + i * NR + k2, o + (i + 1) * NR + k2, o + (i + 1) * NR + k)
                faces.append((f if side > 0 else f[::-1], i >= len(q) - 3))
        for k in range(NR):
            f = (o + (len(q) - 1) * NR + k, o + (len(q) - 1) * NR + (k + 1) % NR, tip)
            faces.append((f if side > 0 else f[::-1], True))

    def at(P):
        P = np.asarray(P, float)
        x = np.clip(P[:, 0], F.XF + 4, F.XB)
        u, v = fg.body_uv_of(F, x, np.clip(P[:, 1], F.TOP(x) + 3, F.BOT(x) - 3))
        return np.stack([u, v], -1)
    UV = {False: at(skin), True: at(end)}
    ob = fg.mesh_from(F.sid + "_hammer", verts, [f for f, _ in faces], [tuple(tuple(UV[tip][i]) for i in f) for f, tip in faces])
    me, V, f0 = ob.data, np.asarray(verts), faces[0][0]
    if np.dot(np.cross(V[f0[1]] - V[f0[0]], V[f0[3]] - V[f0[0]]), V[f0[0]] - V[:NR].mean(0)) < 0:
        me.flip_normals()
    fin = np.zeros((len(verts), 3)); fin[:, 0] = 10        # goes with the head, as a barbel's root does
    fg.set_attr(me, "_FIN", fin)
    fg.set_attr(me, "_PIV", np.zeros((len(verts), 3)))
    return ob


def eyes_and_hammer(F):
    """(his make() joins what its lists hold; the hammer has its own place on the picture already, as the eyes have, so it goes in with them)"""
    return eyes(F) + ([hammer(F)] if F.cfg.get("hammer") else [])


fg.build_eyes, fg.build_fins = eyes_and_hammer, fins

his_width, his_finding = fg.Fish.HW, fg.Fish._fins


def width(self, x):
    """"blunt": [e, n]  a broad round snout seen from above, over the first `e` of the body (a catfish's); his ends every head in a point"""
    w, bl = his_width(self, x), self.cfg.get("blunt")
    if not bl:
        return w
    e, n = bl
    u = np.clip((np.asarray(x, float) - self.XF) / (self.XB - self.XF), 0, 1)
    full = float(his_width(self, self.XF + e * (self.XB - self.XF)))
    r = full * np.clip(1 - np.clip(1 - u / e, 0, 1) ** n, 0, 1) ** (1 / n)
    return np.where(u < e, np.maximum(r, 0.8), w)


def finding(self):
    """"small_fins": [[x0, y0, x1, y1]]  fins too small for his threshold (a shark's second dorsal), by the box they are in"""
    his_finding(self)
    for x0, y0, x1, y1 in self.cfg.get("small_fins", []):
        box = np.zeros(self.fish.shape, bool); box[y0:y1, x0:x1] = True
        near = fg.erode(fg.dilate((self.fish | self.body) & box, 4), 4) & box
        cs = sorted(fg.components(near & ~self.body, 1), key=lambda c: -c.sum())
        if cs:
            self.median.append(cs[0]); print("small fin", int(cs[0].sum()))


def back_line(self, x):
    """"even_back": [from, to, over]  the back's outline made even between two places along the body (shares of its length), over so much of it: where a tall fin
    stood, his outline has a step, which goes into the body's width too and ran round it as a seam"""
    ev = self.cfg.get("even_back")
    if not ev:
        return np.interp(x, self._xs, self._top)
    if getattr(self, "_even_of", None) is not self._top:
        xs, y, L = np.asarray(self._xs, float), np.asarray(self._top, float), self.XB - self.XF
        r = xs[:, None] - xs[None, :]; w = np.exp(-0.5 * (r / (ev[2] * L)) ** 2) * np.gradient(xs)[None, :]
        # (a line through what is near, not a mean of it: a mean sinks where the back is round)
        m = lambda q: (w * q).sum(1)
        a, b, c, d, e = m(np.ones_like(r)), m(-r), m(r * r), m(y[None, :]), m(-r * y[None, :])
        line = (c * d - b * e) / (a * c - b * b)
        u = (xs - self.XF) / L; on = fg.ss(ev[0], ev[0] + 0.06, u) * (1 - fg.ss(ev[1] - 0.06, ev[1], u))
        self._even, self._even_of = y + (line - y) * on, self._top
    return np.interp(x, self._xs, self._even)


fg.Fish.HW, fg.Fish._fins, fg.Fish.TOP = width, finding, back_line
for sid in args[1:]:
    try:
        fg.make(sid)
    except Exception as e:  # noqa: BLE001
        import traceback
        traceback.print_exc()
        print("FISHFAIL", sid, e)
