"""The body cage (the Wardrobe prompt §5): a coarse version of the universal topology that garments bind to (§7.1-7.2)
and layer on (§8). It is cut once, offline, from the base mesh, using the same half-edge collapses ordered by
Garland and Heckbert's quadric error that tools/human/levels.py cuts the street's levels with. So **every cage vertex
is a base vertex**: any body's cage is its bake gathered at those ids. Nothing is solved, and the ids are fixed (I3).

    node tools/py.mjs tools/human/wardrobe/cage.py

- The error is summed over the rest and levels.py's three poses, skinned with the rig's weights, so the joints keep
  the vertices they bend on, and over the shapes the Wardrobe fits: the reference bodies and the §14 matrix
  (.cache/human/wardrobe-bodies.bin, groups 0 and 1, which tools/human/wardrobe/lib.mjs bakes), each scaled to the
  rest body's height so an infant counts as much as an adult. Cut on the rest body alone, the cage drew the calf with
  long flat triangles that a muscular or heavy calf bulged 2-3.5 cm away from (Phase A's check).
- No collapse may leave a sliver (levels.py's quality test, QMIN) on any of those bodies or poses, not only the rest:
  an anchor's frame (§7.1) is its triangle's, and a sliver's frame turns over on a small change.
- Then edges are flipped where a triangle's smallest angle, on the worst of those bodies and poses, is under
  FLIP_BELOW degrees and the flip raises the pair's worst angle without folding them (their normals within 60° of
  the old ones on every body). A triangle can be thin before any collapse touches it (on the heavy man's belly), and
  the collapses' quality test only guards the triangles a collapse changes. A needle (a short edge two cage vertices
  close up on one body: the heavy man's belly folds two of them to within a millimetre) cannot be flipped away, so
  its short edge is collapsed instead, onto whichever end leaves the worst angle round it highest, under the same
  no-fold test; then the flips run again.
- Unlike levels.py, the face is not weighed up, UV seams are ignored (a cage has no UVs), and normals aren't
  constrained. The base mesh is closed, so the cage is too.
- Target: CAGE_TRIANGLES triangles, about 1.5k vertices (§5: "about 1-2k").
- Each base vertex is mapped to its closest cage triangle on the rest body, with barycentrics, so per-vertex body
  data (correctives, hide masks) can be read on the cage.
- Each cage triangle takes the region label (contract.bin) most of its corners have, ties to the lowest index.

Writes public/data/v1/npc/human/cage.bin (HCAG v1) and cage.json (counts, distances, the regions).

HCAG v1, little-endian:
  "HCAG" u16 version (1) u16 0, u32 n (base vertices), u32 the base's check, u32 cv (cage vertices), u32 ct (cage
  triangles); u16 vertex[cv] (the base vertex each cage vertex is), padded to 4; u16 tris[3ct] (counter-clockwise from
  the front), padded to 4; u16 mapTri[n] (each base vertex's cage triangle), padded to 4; u16 mapA[n], u16 mapB[n]
  (its barycentrics on that triangle's first two corners, unorm16; the third is 1 - a - b), padded to 4; u8 region[ct]
  (BODY_REGIONS' index), padded to 4.
"""
from __future__ import annotations

import json
import struct
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import numpy as np  # noqa: E402

import levels  # noqa: E402
from hbas import read_base  # noqa: E402

PACK = levels.PACK
CAGE_TRIANGLES = 3000
FLIP_BELOW = 8.0
VERSION = 1


def closest_on_tris(P: np.ndarray, A: np.ndarray, B: np.ndarray, C: np.ndarray):
    """for points P (m, 3) against triangles (t, 3) each: (squared distance (m, t), barycentrics on A and B (m, t))
    by Ericson's region test, vectorised over every pair (chunked by the caller)"""
    ab, ac = B - A, C - A
    ap = P[:, None, :] - A[None]
    d1 = np.einsum("mtk,tk->mt", ap, ab)
    d2 = np.einsum("mtk,tk->mt", ap, ac)
    bp = P[:, None, :] - B[None]
    d3 = np.einsum("mtk,tk->mt", bp, ab)
    d4 = np.einsum("mtk,tk->mt", bp, ac)
    cp = P[:, None, :] - C[None]
    d5 = np.einsum("mtk,tk->mt", cp, ab)
    d6 = np.einsum("mtk,tk->mt", cp, ac)
    va = d3 * d6 - d5 * d4
    vb = d5 * d2 - d1 * d6
    vc = d1 * d4 - d3 * d2
    # the face region first, then the edges and corners override where they hold
    den = va + vb + vc
    den = np.where(np.abs(den) < 1e-30, 1e-30, den)
    v = vb / den
    w = vc / den
    u = 1 - v - w
    # edge ab
    m = (vc <= 0) & (d1 >= 0) & (d3 <= 0)
    t = d1 / np.where(np.abs(d1 - d3) < 1e-30, 1e-30, d1 - d3)
    u, v, w = np.where(m, 1 - t, u), np.where(m, t, v), np.where(m, 0, w)
    # edge ac
    m = (vb <= 0) & (d2 >= 0) & (d6 <= 0)
    t = d2 / np.where(np.abs(d2 - d6) < 1e-30, 1e-30, d2 - d6)
    u, v, w = np.where(m, 1 - t, u), np.where(m, 0, v), np.where(m, t, w)
    # edge bc
    m = (va <= 0) & ((d4 - d3) >= 0) & ((d5 - d6) >= 0)
    t = (d4 - d3) / np.where(np.abs((d4 - d3) + (d5 - d6)) < 1e-30, 1e-30, (d4 - d3) + (d5 - d6))
    u, v, w = np.where(m, 0, u), np.where(m, 1 - t, v), np.where(m, t, w)
    # corners
    for mask, uu, vv, ww in (((d1 <= 0) & (d2 <= 0), 1, 0, 0), ((d3 >= 0) & (d4 <= d3), 0, 1, 0),
                             ((d6 >= 0) & (d5 <= d6), 0, 0, 1)):
        u, v, w = np.where(mask, uu, u), np.where(mask, vv, v), np.where(mask, ww, w)
    Q = u[..., None] * A[None] + v[..., None] * B[None] + w[..., None] * C[None]
    d2s = ((P[:, None, :] - Q) ** 2).sum(-1)
    return d2s, u, v


BODIES = HERE.parents[2] / ".cache/human/wardrobe-bodies.bin"


def read_bodies(n: int) -> list[tuple[str, int, np.ndarray]]:
    """the Wardrobe's bodies as lib.mjs bakes them (baked here too when missing or older than their inputs): u32 count,
    u32 n, then per body u32 len, label, u32 group, f32 pos[3n]"""
    crate = HERE.parents[2] / "wasm/accra-human"
    inputs = [crate / "examples/wardrobe_bodies.rs", PACK / "base.bin", PACK / "human.json"]
    if not BODIES.exists() or any(f.stat().st_mtime > BODIES.stat().st_mtime for f in inputs):
        BODIES.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["cargo", "run", "--release", "--locked", "-q", "--example", "wardrobe_bodies", "--", str(BODIES)],
                       cwd=crate, check=True)
    raw = BODIES.read_bytes()
    count, nn = struct.unpack_from("<II", raw, 0)
    assert nn == n, f"{BODIES}: {nn} vertices, the base has {n}"
    at, out = 8, []
    for _ in range(count):
        (ln,) = struct.unpack_from("<I", raw, at)
        at += 4
        label = raw[at:at + ln].decode()
        at += ln
        (group,) = struct.unpack_from("<I", raw, at)
        at += 4
        out.append((label, group, np.frombuffer(raw, "<f4", 3 * n, at).reshape(n, 3).astype(float)))
        at += 12 * n
    return out


def min_angles(P: np.ndarray, T: np.ndarray) -> np.ndarray:
    """each triangle's smallest angle in degrees, on the worst of the shapes P (k, n, 3)"""
    A, B, C = P[:, T[:, 0]], P[:, T[:, 1]], P[:, T[:, 2]]
    out = np.full(len(T), 180.0)
    for o, u, w in ((A, B, C), (B, C, A), (C, A, B)):
        x, y = u - o, w - o
        c = np.einsum("ktj,ktj->kt", x, y) / np.maximum(np.linalg.norm(x, axis=2) * np.linalg.norm(y, axis=2), 1e-30)
        out = np.minimum(out, np.degrees(np.arccos(np.clip(c, -1, 1))).min(0))
    return out


def flip_slivers(P: np.ndarray, T: np.ndarray) -> tuple[np.ndarray, int]:
    """edge flips that raise the worst angle of a sliver's pair on every shape, until none is left to make"""
    T = T.copy()
    flips = 0
    for _ in range(20):
        ang = min_angles(P, T)
        edge: dict[tuple[int, int], list[int]] = {}
        for t, tr in enumerate(T):
            for e in range(3):
                a, b = int(tr[e]), int(tr[(e + 1) % 3])
                edge.setdefault((min(a, b), max(a, b)), []).append(t)
        done = False
        for t in np.argsort(ang):
            if ang[t] >= FLIP_BELOW:
                break
            best = None
            for e in range(3):
                a, b = int(T[t][e]), int(T[t][(e + 1) % 3])
                pair = edge[(min(a, b), max(a, b))]
                if len(pair) != 2:
                    continue
                u = pair[0] if pair[1] == t else pair[1]
                c = int(T[t][(e + 2) % 3])
                d = next(int(x) for x in T[u] if x != a and x != b)
                if (min(c, d), max(c, d)) in edge:
                    continue  # the new edge is there already: not a manifold
                new = np.array([[c, a, d], [d, b, c]])
                old = np.array([T[t], T[u]])
                n_old = np.cross(P[:, old[:, 1]] - P[:, old[:, 0]], P[:, old[:, 2]] - P[:, old[:, 0]]).sum(1)
                n_new = np.cross(P[:, new[:, 1]] - P[:, new[:, 0]], P[:, new[:, 2]] - P[:, new[:, 0]])
                cos = np.einsum("kij,kj->ki", n_new, n_old) / np.maximum(np.linalg.norm(n_new, axis=2) * np.linalg.norm(n_old, axis=1)[:, None], 1e-30)
                if cos.min() < 0.5:
                    continue
                gain = min_angles(P, new).min() - min(ang[t], ang[u])
                if gain > 0.5 and (best is None or gain > best[0]):
                    best = (gain, u, new)
            if best:
                _, u, new = best
                T[t], T[u] = new[0], new[1]
                flips += 1
                done = True
                break  # the edge map is stale: build it again
        if not done:
            break
    return T, flips


def collapse_needles(P: np.ndarray, T: np.ndarray, ids: np.ndarray) -> tuple[np.ndarray, np.ndarray, int]:
    """half-edge collapses of the short edge of each needle under 5° (on the worst shape), while one helps"""
    T, ids = T.copy(), ids.copy()
    done = 0
    for _ in range(50):
        ang = min_angles(P[:, ids], T)
        Q = P[:, ids]
        best = None
        for t in np.argsort(ang):
            if ang[t] >= 5.0 or best:
                break
            tr = T[t]
            # the worst shape's shortest edge
            L = np.linalg.norm(Q[:, tr[[1, 2, 0]]] - Q[:, tr], axis=2)  # (k, 3): edge e is tr[e] -> tr[e + 1]
            kk = int(np.argmin(L.min(1)))
            e = int(np.argmin(L[kk]))
            a, b = int(tr[e]), int(tr[(e + 1) % 3])
            for u, v in ((a, b), (b, a)):
                around = [x for x in range(len(T)) if u in T[x]]
                both = [x for x in around if v in T[x]]
                if len(both) != 2:
                    continue
                link_u = {int(y) for x in around for y in T[x]} - {u}
                link_v = {int(y) for x in range(len(T)) if v in T[x] for y in T[x]} - {v}
                third = {int(y) for x in both for y in T[x]} - {u, v}
                if link_u & link_v != third:
                    continue
                keep = [x for x in around if x not in both]
                old = T[keep]
                new = old.copy()
                new[new == u] = v
                n0 = np.cross(Q[:, old[:, 1]] - Q[:, old[:, 0]], Q[:, old[:, 2]] - Q[:, old[:, 0]])
                n1 = np.cross(Q[:, new[:, 1]] - Q[:, new[:, 0]], Q[:, new[:, 2]] - Q[:, new[:, 0]])
                cos = np.einsum("kij,kij->ki", n0, n1) / np.maximum(np.linalg.norm(n0, axis=2) * np.linalg.norm(n1, axis=2), 1e-30)
                if cos.min() < 0.5:
                    continue
                worst = min_angles(Q, new).min()
                if worst > ang[around].min() + 0.5 and (best is None or worst > best[0]):
                    best = (worst, u, v, both, keep, new)
        if not best:
            break
        _, u, v, both, keep, new = best
        T[keep] = new
        T = np.delete(T, both, axis=0)
        ids = np.delete(ids, u)
        T[T > u] -= 1
        done += 1
    return T, ids, done


def main() -> None:
    t0 = time.time()
    b = read_base(PACK / "base.bin")
    pos = np.asarray(b["pos"], float)
    tris = []
    for f in b["faces"]:
        tris.append(f[:3])
        if len(f) == 4:
            tris.append([f[0], f[2], f[3]])
    tris = np.array(tris, np.int64)
    n = len(pos)
    names, parent, J, W = levels.read_rig(n)
    height = np.ptp(pos[:, 1])
    shapes, seen = [], set()
    for label, group, p in read_bodies(n):
        key = p.tobytes()
        if group > 1 or key in seen:
            continue
        seen.add(key)
        floor = p[:, 1].min()
        shapes.append((p - [0, floor, 0]) * (height / np.ptp(p[:, 1])) + [0, pos[:, 1].min(), 0])
    print(f"cage: the rest, {len(levels.POSES)} poses and {len(shapes)} bodies")
    poses = np.stack([pos] + [levels.pose_body(pos, names, parent, J, W, s) for s in levels.POSES.values()] + shapes)
    zeros = np.zeros_like(tris)
    mesh = levels.Mesh(poses, tris, zeros, np.zeros((1, 2)), np.ones(n))
    mesh.keep_uv = False
    mesh.nmin = False
    mesh.q_all = True
    mesh.run(CAGE_TRIANGLES)
    alive = mesh.t[mesh.alive]
    ids = np.unique(alive)
    remap = np.full(n, -1, np.int64)
    remap[ids] = np.arange(len(ids))
    ctris = remap[alive]
    print(f"cage: {len(ids)} vertices, {len(ctris)} triangles from {n} and {len(tris)} ({time.time() - t0:.1f} s)")
    before = min_angles(poses[:, ids], ctris)
    flips_total, needles = 0, 0
    for _ in range(4):
        while True:
            ctris, flips = flip_slivers(poses[:, ids], ctris)
            flips_total += flips
            if not flips:
                break
        ctris, ids, c = collapse_needles(poses, ctris, ids)
        needles += c
        if not c:
            break
    after = min_angles(poses[:, ids], ctris)
    print(f"cage: {flips_total} flips, {needles} needles collapsed; smallest angle on the worst body {before.min():.2f}° -> "
          f"{after.min():.2f}°, {int((before < FLIP_BELOW).sum())} -> {int((after < FLIP_BELOW).sum())} under {FLIP_BELOW}°; "
          f"{len(ids)} vertices, {len(ctris)} triangles")
    # each base vertex's closest cage triangle on the rest body (chunked: m x t pairs)
    A, B, C = pos[ids[ctris[:, 0]]], pos[ids[ctris[:, 1]]], pos[ids[ctris[:, 2]]]
    map_tri = np.zeros(n, np.int64)
    map_a = np.zeros(n)
    map_b = np.zeros(n)
    dist = np.zeros(n)
    for s in range(0, n, 256):
        P = pos[s:s + 256]
        d2, u, v = closest_on_tris(P, A, B, C)
        k = np.argmin(d2, axis=1)  # (ties: the lowest triangle id, argmin's first)
        r = np.arange(len(P))
        map_tri[s:s + 256] = k
        map_a[s:s + 256] = u[r, k]
        map_b[s:s + 256] = v[r, k]
        dist[s:s + 256] = np.sqrt(d2[r, k])
    # the region labels (contract.bin) per cage triangle: the most corners', ties to the lowest index
    con = (PACK / "contract.bin").read_bytes()
    assert con[:4] == b"HCON"
    nn = struct.unpack_from("<I", con, 8)[0]
    assert nn == n
    labels = np.frombuffer(con, np.uint8, n, 16).astype(np.int64)
    corner = labels[ids[ctris]]
    region = np.zeros(len(ctris), np.int64)
    for t in range(len(ctris)):
        c = np.bincount(corner[t], minlength=32)
        region[t] = int(np.argmax(c))
    check = struct.unpack_from("<I", (PACK / "base.bin").read_bytes(), 20)[0]
    qa = np.clip(np.round(map_a * 65535), 0, 65535).astype("<u2")
    qb = np.clip(np.round(map_b * 65535), 0, 65535).astype("<u2")

    def pad(raw: bytearray) -> None:
        raw += b"\0" * (-len(raw) % 4)

    raw = bytearray(struct.pack("<4sHHIIII", b"HCAG", VERSION, 0, n, check, len(ids), len(ctris)))
    raw += ids.astype("<u2").tobytes()
    pad(raw)
    raw += ctris.astype("<u2").tobytes()
    pad(raw)
    raw += map_tri.astype("<u2").tobytes()
    pad(raw)
    raw += qa.tobytes() + qb.tobytes()
    pad(raw)
    raw += region.astype(np.uint8).tobytes()
    pad(raw)
    (PACK / "cage.bin").write_bytes(bytes(raw))
    regions = json.loads((PACK / "contract.json").read_text())["regions"]
    meta = {
        "format": "HCAG v1", "tool": "tools/human/wardrobe/cage.py", "file": "cage.bin", "bytes": len(raw),
        "base": {"vertices": n, "triangles": len(tris), "check": int(check)},
        "cage": {"vertices": int(len(ids)), "triangles": int(len(ctris))},
        "poses": list(levels.POSES),
        "shapes": len(shapes),
        "flips": flips_total,
        "needlesCollapsed": needles,
        "smallestAngleDeg": round(float(after.min()), 2),
        "baseToCageMm": {"mean": round(float(dist.mean()) * 1000, 2),
                         "p95": round(float(np.percentile(dist, 95)) * 1000, 2),
                         "max": round(float(dist.max()) * 1000, 2)},
        "trianglesByRegion": {r: int((region == k).sum()) for k, r in enumerate(regions)},
    }
    (PACK / "cage.json").write_text(json.dumps(meta, indent=1) + "\n")
    print(f"cage.bin {len(raw)} bytes; base to cage mean {meta['baseToCageMm']['mean']} p95 "
          f"{meta['baseToCageMm']['p95']} max {meta['baseToCageMm']['max']} mm ({time.time() - t0:.1f} s)")


if __name__ == "__main__":
    main()
