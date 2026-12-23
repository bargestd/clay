"""Can the beaches' bars be used? For every bar of blender/sites/beach-bars.json a person (a capsule 0.3 m across its
radius, 2.0 m clear over the feet, stepping 0.30 m up or down at most) is walked over the game's ground and the site's own colliders
(<id>-col.glb, the ones every preset collides with): from the open ground round it to its way in, to each counter, behind it, into
the kitchen, to the stair's foot, up to its top, the balcony and the upper room, then to a point of each free rectangle.
Prints ok, or what it cannot reach and what stands there. The city's own walls, trees and stands are not in it.
--stands: with the bars' tables, stoves and loudspeakers where accra_pipeline.beach last put them, as solid as the game has them
(tradeKinds.json `solid`): can one still get everywhere between them? (The points of the free floor are left out then.)

  uv run --no-project --with numpy python tools/look/beachcheck.py [--dir=public/data/v1/landmarks] [--only=labadi-deck-house] [--walks=out.json] [--stands]
"""
import gzip
import heapq
import json
import re
import math
import struct
import sys
from collections import deque
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
opt = lambda k, d: next((a.split("=", 1)[1] for a in sys.argv if a.startswith(f"--{k}=")), d)
R, TALL, STEP, D = 0.3, 2.0, 0.30, 0.15       # (2.0 m: the player's 1.8 m and what he rises as he steps up)
DIR, ONLY = ROOT / opt("dir", "public/data/v1/landmarks"), opt("only", "")


def triangles(path, exact=False):
    """(`exact`: as the game sorts them; else a walked slope among the ground, though the game has it solid)"""
    b = path.read_bytes()
    if b[:2] == b"\x1f\x8b":
        b = gzip.decompress(b)                               # (as the game has them: tools/hero/nearpack.mjs)
    n = struct.unpack_from("<I", b, 12)[0]
    j, bin_ = json.loads(b[20:20 + n]), b[20 + n + 8:]

    def acc(i):
        a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]
        t = {5126: "<f4", 5125: "<u4", 5123: "<u2"}[a["componentType"]]; k = {"SCALAR": 1, "VEC3": 3}[a["type"]]
        return np.frombuffer(bin_, t, a["count"] * k, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, k)
    out = {"ground": [], "solid": []}
    for m in j["meshes"]:
        for p in m["primitives"]:
            q = acc(p["attributes"]["POSITION"])[acc(p["indices"])[:, 0]].reshape(-1, 3, 3)
            q = np.stack([q[..., 0], -q[..., 2], q[..., 1]], -1).astype(float)
            out["ground" if re.search("00ff00" if exact else "00ff00|_slope", j["materials"][p["material"]]["name"]) else "solid"].append(q)
    return {k: np.concatenate(v) if v else np.zeros((0, 3, 3)) for k, v in out.items()}


def samples(t, s=0.06):
    """points over triangles, no further than s apart"""
    out = []
    for a, b, c in t:
        n = max(1, math.ceil(max(np.linalg.norm(b - a), np.linalg.norm(c - a), np.linalg.norm(c - b)) / s))
        i, j = np.meshgrid(np.arange(n + 1), np.arange(n + 1)); k = i + j <= n
        u, v = i[k] / n, j[k] / n
        out.append(a + u[:, None] * (b - a) + v[:, None] * (c - a))
    return np.concatenate(out) if out else np.zeros((0, 3))


class Place:
    """the levels one can stand on round a bar"""

    def __init__(self, bar, site, tri, h):
        ax, ay = site["anchor"]
        self.g0 = g0 = terrain(h, 0, 0)
        pts = [p for f in bar["floors"] + bar.get("decks", []) for p in f["outline"]] + bar["outline"]
        m = 13.0
        self.x0, self.y0 = min(p[0] for p in pts) - ax - m, min(p[1] for p in pts) - ay - m
        x1, y1 = max(p[0] for p in pts) - ax + m, max(p[1] for p in pts) - ay + m
        self.nx, self.ny = int((x1 - self.x0) / D), int((y1 - self.y0) / D)
        self.off = (ax, ay)
        hit = lambda t: t[(t[..., 0].max(1) > self.x0 - 1) & (t[..., 0].min(1) < x1 + 1) & (t[..., 1].max(1) > self.y0 - 1) & (t[..., 1].min(1) < y1 + 1)]
        G, X = hit(tri["ground"]), hit(tri["solid"])
        lo = terrain(h, 0, 0) * 0 - 30
        self.bins = {}
        q = samples(X)
        q = np.concatenate([q, samples(G, 0.12)])
        q = q[(q[:, 0] > self.x0 - 1) & (q[:, 0] < x1 + 1) & (q[:, 1] > self.y0 - 1) & (q[:, 1] < y1 + 1)]
        key = (np.floor((q[:, 0] - self.x0) / R).astype(int) + 100) * 100000 + np.floor((q[:, 1] - self.y0) / R).astype(int)
        o = np.argsort(key, kind="stable"); q, key = q[o], key[o]
        cut = np.flatnonzero(np.diff(key)) + 1
        for a, b in zip(np.r_[0, cut], np.r_[cut, len(key)]):
            if b > a:
                self.bins[int(key[a])] = q[a:b]
        # the levels of each cell: the terrain, and every ground triangle over its middle
        self.lev = [[terrain(h, self.x0 + (i + .5) * D, self.y0 + (j + .5) * D) - g0] for j in range(self.ny) for i in range(self.nx)]
        for a, b, c in G:
            d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(d) < 1e-9:
                continue
            for j in range(max(0, int((min(a[1], b[1], c[1]) - self.y0) / D) - 1), min(self.ny, int((max(a[1], b[1], c[1]) - self.y0) / D) + 2)):
                for i in range(max(0, int((min(a[0], b[0], c[0]) - self.x0) / D) - 1), min(self.nx, int((max(a[0], b[0], c[0]) - self.x0) / D) + 2)):
                    x, y = self.x0 + (i + .5) * D, self.y0 + (j + .5) * D
                    l0 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d
                    l1 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d
                    if l0 >= -1e-6 and l1 >= -1e-6 and l0 + l1 <= 1 + 1e-6:
                        self.lev[j * self.nx + i].append(l0 * a[2] + l1 * b[2] + (1 - l0 - l1) * c[2])
        self.ok = {}

    def cell(self, p):
        return int((p[0] - self.off[0] - self.x0) / D), int((p[1] - self.off[1] - self.y0) / D)

    def levels(self, i, j):
        if not (0 <= i < self.nx and 0 <= j < self.ny):
            return ()
        k = j * self.nx + i
        if k not in self.ok:
            z = sorted(self.lev[k])
            top = []
            for n, a in enumerate(z):                        # (a level just under another is that one's underside)
                if n + 1 < len(z) and z[n + 1] - a < TALL:
                    if z[n + 1] - a > 1e-3:
                        continue
                    if top and abs(top[-1] - a) < 1e-3:
                        continue
                if top and abs(top[-1] - a) < 1e-3:
                    continue
                top.append(a)
            self.ok[k] = tuple(a for a in top if self.block(i, j, a) is None)
        return self.ok[k]

    def block(self, i, j, z):
        """what a person standing here is in: a point of it, or None"""
        x, y = self.x0 + (i + .5) * D, self.y0 + (j + .5) * D
        a, b = math.floor((x - self.x0) / R) + 100, math.floor((y - self.y0) / R)
        for u in (-1, 0, 1):
            for v in (-1, 0, 1):
                q = self.bins.get((a + u) * 100000 + b + v)
                if q is None:
                    continue
                # the capsule's two round ends: narrower at the feet and the head
                s = q[(q[:, 2] > z + STEP + 0.03) & (q[:, 2] < z + TALL)]
                if len(s):
                    dz = np.maximum(0, np.maximum(z + R - s[:, 2], s[:, 2] - (z + TALL - R)))
                    d2 = (s[:, 0] - x) ** 2 + (s[:, 1] - y) ** 2 + dz ** 2
                    n = int(np.argmin(d2))
                    if d2[n] < (R - 0.01) ** 2:
                        return s[n]
        return None

    def walk(self, starts, done):
        """breadth first from `starts` until `done(node)`; the nodes on the way, or None and all it saw"""
        seen = {s: None for s in starts}
        q = deque(starts)
        while q:
            n = q.popleft()
            if done(n):
                out = [n]
                while seen[out[-1]] is not None:
                    out.append(seen[out[-1]])
                return out[::-1], seen
            i, j, z = n
            for u, v in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                for w in self.levels(i + u, j + v):
                    m = (i + u, j + v, w)
                    if m not in seen and abs(w - z) <= STEP:
                        seen[m] = n; q.append(m)
        return None, seen

    def way(self, starts, done):
        """the way from `starts` to `done` that keeps off edges, drops and walls where there is room"""
        tight = {}

        def cost(n):
            if n not in tight:
                i, j, z = n
                tight[n] = 1 if all(any(abs(w - z) <= STEP for w in self.levels(i + u, j + v)) for u, v in ((3, 0), (-3, 0), (0, 3), (0, -3))) else 5
            return tight[n]
        best, came, q = {s: 0 for s in starts}, {s: None for s in starts}, [(0, s) for s in starts]
        while q:
            c, n = heapq.heappop(q)
            if c > best[n]:
                continue
            if done(n):
                out = [n]
                while came[out[-1]] is not None:
                    out.append(came[out[-1]])
                return out[::-1]
            i, j, z = n
            for u, v in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                for w in self.levels(i + u, j + v):
                    m = (i + u, j + v, w)
                    if abs(w - z) <= STEP and c + cost(m) < best.get(m, 1e9):
                        best[m] = c + cost(m); came[m] = n; heapq.heappush(q, (best[m], m))
        return None

    def world(self, n):
        return [round(self.off[0] + self.x0 + (n[0] + .5) * D, 2), round(self.off[1] + self.y0 + (n[1] + .5) * D, 2), round(self.g0 + n[2], 2)]


def terrain(h, x, y):
    fx, fy = (x - h["x0"]) / h["step"], (y - h["y0"]) / h["step"]
    i, j = min(max(int(fx), 0), h["w"] - 2), min(max(int(fy), 0), h["h"] - 2)
    tx, ty = min(max(fx - i, 0), 1), min(max(fy - j, 0), 1)
    a, k, w = h["cm"], j * h["w"] + i, h["w"]
    return ((a[k] * (1 - tx) + a[k + 1] * tx) * (1 - ty) + (a[k + w] * (1 - tx) + a[k + w + 1] * tx) * ty) / 100


def furniture(site, g0):
    """the bars' stands as boxes, two triangles a side, where the site's colliders are"""
    ax, ay = site["anchor"]
    solid = {k["id"]: k.get("solid", []) for k in json.loads((ROOT / "src/render/tradeKinds.json").read_text())["kinds"]}
    out = []
    for kind, x, y, z, h in json.loads((ROOT / "pipeline/cache/barkit/stands.json").read_text()):
        for cx, cy, cz, sx, sy, sz in solid[kind]:
            c, s = math.cos(h), math.sin(h)
            at = lambda i, j, k: (x - ax + (cx + i * sx / 2) * c - (cz + k * sz / 2) * s, y - ay - (cx + i * sx / 2) * s - (cz + k * sz / 2) * c, z - g0 + cy + j * sy / 2)
            for q in [[at(i, j, k) for j, k in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for i in (-1, 1)] + [[at(i, j, k) for i, k in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for j in (-1, 1)] \
                    + [[at(i, j, k) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for k in (-1, 1)]:
                out += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
    return np.array(out)


def main():
    stands = "--stands" in sys.argv
    bars = json.loads((ROOT / "blender/sites/beach-bars.json").read_text())["bars"]
    bad, walks, cache = 0, {}, {}
    for b in bars:
        if ONLY and ONLY not in b["id"]:
            continue
        lid = b["site"] + "-beach"
        if lid not in cache:
            cache[lid] = (json.loads((ROOT / f"blender/sites/{lid}.json").read_text()), triangles(DIR / f"{lid}-col.glb"), json.loads((ROOT / f"blender/sites/{lid}-heights.json").read_text()))
            if stands:
                site, tri, h = cache[lid]
                tri["solid"] = np.concatenate([tri["solid"], furniture(site, terrain(h, 0, 0))])
        P = Place(b, *cache[lid])
        rim = [(i, j, z) for j in range(P.ny) for i in range(P.nx) if i in (0, P.nx - 1) or j in (0, P.ny - 1) for z in P.levels(i, j)]
        near = lambda p, r: (lambda n: abs(n[2] + P.g0 - p[2]) < 0.35 and math.hypot(P.x0 + (n[0] + .5) * D + P.off[0] - p[0], P.y0 + (n[1] + .5) * D + P.off[1] - p[1]) < r)
        goals = [("way in", p, 0.45, 0) for p in b["entrances"]]
        for k, c in enumerate(b["counters"]):
            a = math.radians(c["heading"]); fx, fy = math.sin(a), math.cos(a)
            d = c["depth"] / 2
            goals.append((f"counter {k + 1}", (c["x"] + fx * (d + .65), c["y"] + fy * (d + .65), c["z"]), 0.45, 1.6))
            goals.append((f"behind it", (c["x"] - fx * (d + .5), c["y"] - fy * (d + .5), c["z"]), 0.3, 0))
        ck = b["check"]
        goals += [(n, ck[k], 0.35, 0) for k, n in (("door", "kitchen door"), ("kitchen", "kitchen"), ("foot", "stair's foot"), ("top", "stair's top"), ("balcony", "balcony"), ("room", "upper room")) if k in ck]
        for f in b["floors"] + b.get("decks", []) if not stands else ():
            for r in f["free"]:
                goals.append(("free floor", (sum(p[0] for p in r) / 4, sum(p[1] for p in r) / 4, f["z"]), 0.3, 0))
        at, said, path, fails = rim, [], [], []
        whole, seen = P.walk(rim, lambda n: False)
        for name, p, r, deep in goals:
            to = near(p, r)
            if deep:                                         # (a customer may stand on the ground outside, lower than the floor)
                c = b["counters"][int(name.split()[1]) - 1]
                h = math.radians(c["heading"]); fx, fy = math.sin(h), math.cos(h)

                def to(n):
                    dx, dy = P.x0 + (n[0] + .5) * D + P.off[0] - c["x"], P.y0 + (n[1] + .5) * D + P.off[1] - c["y"]
                    return abs(n[2] + P.g0 - c["z"]) < deep and abs(dx * fy - dy * fx) < c["length"] / 2 and 0.3 < dx * fx + dy * fy - c["depth"] / 2 < 1.0
            w = P.way(at, to)
            if w:
                l = sum(math.dist(u[:2], v[:2]) * D for u, v in zip(w, w[1:]))
                if name != "free floor":
                    said.append(f"{name} {l:.0f} m" if at is not rim else name)
                    path.append((name, [P.world(n) for n in (w[-60:] if at is rim else w)]))
                    at = [w[-1]]
            else:
                i, j = P.cell(p)
                z = p[2] - P.g0
                s = P.block(i, j, z)
                gap = min((math.hypot(n[0] - i, n[1] - j) * D for n in seen if abs(n[2] - z) < 0.35), default=None)
                fails.append(f"{name}: " + (f"something stands there at ({s[0] + P.off[0]:.2f}, {s[1] + P.off[1]:.2f}, {s[2] + P.g0:.2f})" if s is not None else f"cut off, levels here {[round(float(v + P.g0), 2) for v in P.lev[j * P.nx + i]]} for {p[2]:.2f}")
                             + (f"; the nearest one gets at that level is {gap:.1f} m off" if gap is not None else "; that level is never reached"))
        for s in b["stairs"]:
            run = math.dist(s["foot"][:2], s["top"][:2]); up = s["top"][2] - s["foot"][2]
            said.append(f"[stair {up:.2f} m up, {math.degrees(math.atan2(up, run)):.0f} deg, {s['width']} m wide]")
        bad += len(fails)
        print(f"{'ok  ' if not fails else 'STOP'} {b['id']}: {', '.join(said)}" + "".join(f"\n       {f}" for f in fails), flush=True)
        walks[b["id"]] = path
    if opt("walks", ""):
        Path(opt("walks", "")).write_text(json.dumps(walks))
    print(f"{len(walks)} bars, {bad} faults")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
