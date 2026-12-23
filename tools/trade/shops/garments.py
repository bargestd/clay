"""The hung clothes (19 Dec 2026): each pattern (patterns.py) cut front and back, sewn at its seams and let hang from a hanger
or clips in Blender's cloth simulation, so its folds are its own. Saved as meshes for goods.py.

  python3 tools/trade/slot.py /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/trade/shops/garments.py [-- name,name]
"""
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

sys.path.insert(0, str(Path(__file__).resolve().parent))
from patterns import GARMENTS, X0, X1, Z0, Z1  # noqa: E402

OUT = Path(__file__).resolve().parents[3] / 'pipeline/cache/trade/shops/src/garments'
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
want = args[0].split(',') if args else list(GARMENTS)
STEP = 0.0125


def cut(line):
    """the pattern's points: the outline sampled, the inside on a jittered grid; which are sewn"""
    pts, sewn = [], []
    half = [(p, k) for p, k in line]
    ring = []
    for i in range(len(half) - 1):
        a, b = np.array(half[i][0]), np.array(half[i + 1][0])
        if half[i][1] == 'x':
            continue
        n = max(1, round(np.linalg.norm(b - a) / STEP))
        for q in range(n):
            ring.append((a + (b - a) * q / n, half[i][1] == 's'))
        ring.append((b, half[i][1] == 's' or (i + 2 < len(half) and half[i + 1][1] == 's')))
    # (a corner is sewn when either stretch at it is)
    right = []
    for p, s in ring:
        if right and np.linalg.norm(right[-1][0] - p) < 1e-6:
            right[-1] = (p, right[-1][1] or s)
        else:
            right.append((p, s))
    left = [(np.array([-p[0], p[1]]), s) for p, s in reversed(right) if p[0] > 1e-6]
    loop = right + left
    out = np.array([p for p, _ in loop])
    sew = np.array([s for _, s in loop])
    # the inside
    rnd = random.Random(3)
    lo, hi = out.min(0), out.max(0)
    ins = []
    edges = list(zip(out, np.roll(out, -1, 0)))
    A = np.array([e[0] for e in edges]); B = np.array([e[1] for e in edges])
    z, row = lo[1] + STEP * 0.6, 0
    while z < hi[1]:
        x = lo[0] + (STEP / 2 if row % 2 else 0)
        while x < hi[0]:
            p = np.array([x + rnd.uniform(-1, 1) * STEP * 0.12, z + rnd.uniform(-1, 1) * STEP * 0.12])
            c = ((A[:, 1] > p[1]) != (B[:, 1] > p[1]))
            with np.errstate(divide='ignore', invalid='ignore'):
                xs = (B[:, 0] - A[:, 0]) * (p[1] - A[:, 1]) / (B[:, 1] - A[:, 1]) + A[:, 0]
            if (c & (p[0] < xs)).sum() % 2:
                d = B - A
                t = np.clip(((p - A) * d).sum(1) / np.maximum((d * d).sum(1), 1e-12), 0, 1)
                if np.linalg.norm(A + d * t[:, None] - p, axis=1).min() > STEP * 0.55:
                    ins.append(p)
            x += STEP
        z += STEP * 0.866
        row += 1
    V = [Vector(p) for p in out] + [Vector(p) for p in ins]
    E = [(i, (i + 1) % len(out)) for i in range(len(out))]
    v, _, f, *_ = delaunay_2d_cdt(V, E, [list(range(len(out)))], 1, 1e-7)
    assert len(v) == len(V), 'the pattern crosses itself'
    return np.array([(p.x, p.y) for p in v]), np.array([t for t in f if len(t) == 3]), np.concatenate([sew, np.zeros(len(ins), bool)])


for name in want:
    line, hang, cloth, trim = GARMENTS[name]
    rnd = random.Random(sum(map(ord, name)))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    P, F, sew = cut(line)
    n = len(P)
    top = P[:, 1].max()
    # a body's worth of air between front and back, nothing at the seams
    dist = np.full(n, 1e9)
    sp = P[sew]
    for a in range(0, n, 512):
        dist[a:a + 512] = np.linalg.norm(P[a:a + 512, None] - sp[None], axis=2).min(1)
    gap = 0.045 * (1 - np.exp(-dist / 0.06)) + 0.0008
    back = np.where(sew, np.arange(n), n + np.cumsum(~sew) - 1)
    idx = np.where(~sew)[0]
    pos = np.concatenate([np.stack([P[:, 0], np.where(sew, 0, -gap), P[:, 1]], 1), np.stack([P[idx, 0], gap[idx], P[idx, 1]], 1)])
    faces = np.concatenate([F, back[F][:, ::-1]])
    uvp = np.concatenate([P, P[idx]])
    me = bpy.data.meshes.new(name)
    me.from_pydata(pos.tolist(), [], faces.tolist())
    o = bpy.data.objects.new(name, me)
    sc.collection.objects.link(o)
    g = o.vertex_groups.new(name='pin')
    if hang == 'hanger':
        w = 0.15 if max(p[0] for p, _ in line) > 0.2 else 0.1
        inn = [p for p, _ in line][2]
        for i, (x, z) in enumerate(uvp):
            if inn[0] - 0.004 < abs(x) < w + 0.03 and z > -0.012 - 0.3 * (abs(x) - inn[0]):
                g.add([i], 1.0, 'REPLACE')
    else:
        for i, (x, z) in enumerate(uvp):
            if z > -0.02 and (0.11 < abs(x) < 0.16):
                g.add([i], 1.0, 'REPLACE')
    m = o.modifiers.new('c', 'CLOTH')
    s = m.settings
    s.quality = 7
    s.mass = 0.18 if 'jeans' not in name else 0.4
    s.tension_stiffness = s.compression_stiffness = 22
    s.shear_stiffness = 8
    s.bending_stiffness = 0.05 if 'jeans' not in name and 'smock' not in name else 1.2
    s.tension_damping = s.compression_damping = s.shear_damping = 8
    s.air_damping = 2
    s.vertex_group_mass = 'pin'
    m.collision_settings.use_collision = False
    m.collision_settings.use_self_collision = False
    # (each is hung by hand: a draught that dies away leaves it creased its own way)
    bpy.ops.object.effector_add(type='TURBULENCE', location=(rnd.uniform(-1, 1), -0.5, rnd.uniform(-1, 0)))
    tb = bpy.context.object
    tb.field.strength, tb.field.size, tb.field.noise = 5.0, 0.16, 1.5
    tb.field.seed = rnd.randrange(1, 100)
    m.point_cache.frame_start, m.point_cache.frame_end = 1, 90
    sc.frame_start, sc.frame_end = 1, 90
    for f in range(1, 91):
        if f == 46:
            tb.field.strength = 0.8
        sc.frame_set(f)
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    q = np.empty(len(pos) * 3)
    ev.data.vertices.foreach_get('co', q)
    q = q.reshape(-1, 3)
    uv = np.stack([(uvp[:, 0] - X0) / (X1 - X0), (uvp[:, 1] - Z0) / (Z1 - Z0)], 1)
    np.savez(OUT / f'{name}.npz', pos=q.astype(np.float32), faces=faces.astype(np.int32), uv=uv.astype(np.float32), front=len(F))
    print('GARMENT', name, len(pos), 'size', np.ptp(q, 0).round(3), flush=True)
