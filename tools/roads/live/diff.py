"""Chunk records of the roads stage: put in the live chunk's order, compared exactly, and measured apart (tests).

Why the order: the stage run on the roads round an edit gives the same items as a whole-city run, but a few layers
(the drains and crossings, from an STRtree over what the run holds) come in another order. world.json keys some edits
by an item's place in its chunk (kerbs, drains, surfaces, furniture: tools/editor/bakepacks.py carries them on a
bake), so each layer's items are put back in the live chunk's order: an item the live chunk has takes its place there;
one it has not (what the edit changed) takes the place of the nearest item the live chunk lost, else goes last. A
chunk the edit did not change then equals the live one exactly, and is not sent.
"""
from __future__ import annotations

import math

import shapely

NEAR = 30.0                 # m: a changed item takes a lost one's place within this


def _key(v):
    """a hashable key that is equal exactly when the values are (geometry vertex for vertex)"""
    if hasattr(v, "geom_type"):
        return ("g", v.wkb)
    if isinstance(v, dict):
        return ("d", tuple((k, _key(v[k])) for k in sorted(v, key=repr)))
    if isinstance(v, (list, tuple)):
        return ("l", tuple(_key(x) for x in v))
    if hasattr(v, "shape") and hasattr(v, "dtype"):
        return ("a", str(v.dtype), v.shape, v.tobytes())
    return ("v", repr(v))


def _where(v):
    """a point for an item (its first geometry's centroid), or None"""
    if hasattr(v, "geom_type"):
        c = v.centroid
        return (c.x, c.y) if not c.is_empty else None
    if isinstance(v, (list, tuple)):
        for x in v:
            p = _where(x)
            if p is not None:
                return p
    if isinstance(v, dict):
        for x in v.values():
            p = _where(x)
            if p is not None:
                return p
    return None


def in_order(items: list, base: list) -> list:
    """`items` in `base`'s order (see the module's note)"""
    if not base or not items:
        return items
    slots: dict = {}
    for i, b in enumerate(base):
        slots.setdefault(_key(b), []).append(i)
    at: dict[int, object] = {}
    loose = []
    for x in items:
        free = slots.get(_key(x))
        if free:
            at[free.pop(0)] = x
        else:
            loose.append(x)
    if loose:
        lost = [i for i in range(len(base)) if i not in at]
        lp = {i: _where(base[i]) for i in lost}
        rest = []
        for x in loose:
            p = _where(x)
            best, bd = None, NEAR
            if p is not None:
                for i in lost:
                    q = lp[i]
                    if q is not None and i not in at:
                        d = math.hypot(p[0] - q[0], p[1] - q[1])
                        if d < bd:
                            best, bd = i, d
            if best is None:
                rest.append(x)
            else:
                at[best] = x
        return [at[i] for i in sorted(at)] + rest
    return [at[i] for i in sorted(at)]


def in_base_order(chunk: dict, base: dict | None) -> dict:
    """every layer of a chunk in the live chunk's order"""
    if not base:
        return chunk
    out = {}
    for k, v in chunk.items():
        b = base.get(k)
        out[k] = in_order(v, b) if isinstance(v, list) and isinstance(b, list) else v
    return out


def _same(a, b) -> bool:
    if a is b:
        return True
    ga, gb = hasattr(a, "geom_type"), hasattr(b, "geom_type")
    if ga or gb:
        return ga and gb and a.geom_type == b.geom_type and a.equals_exact(b, 0.0)
    if isinstance(a, dict):
        return isinstance(b, dict) and a.keys() == b.keys() and all(_same(a[k], b[k]) for k in a)
    if isinstance(a, (list, tuple)):
        return isinstance(b, (list, tuple)) and len(a) == len(b) and all(_same(x, y) for x, y in zip(a, b))
    if hasattr(a, "shape") and hasattr(a, "dtype"):
        import numpy as np
        return hasattr(b, "shape") and a.shape == b.shape and bool(np.array_equal(a, b))
    try:
        return bool(a == b)
    except Exception:  # noqa: BLE001
        return repr(a) == repr(b)


def same_chunk(a: dict | None, b: dict | None) -> bool:
    a, b = a or {}, b or {}
    for k in set(a) | set(b):
        if not _same(a.get(k) or [], b.get(k) or []):
            return False
    return True


def _geom(it):
    if hasattr(it, "geom_type"):
        return it
    if isinstance(it, (tuple, list)) and it and hasattr(it[0], "geom_type"):
        return it[0]
    if isinstance(it, dict):
        for v in it.values():
            if hasattr(v, "geom_type"):
                return v
    return None


def how_far(a: dict | None, b: dict | None) -> dict:
    """per layer that differs: counts and the area between them (lines and points widened by 1 cm)"""
    a, b = a or {}, b or {}
    out = {}
    for k in sorted(set(a) | set(b)):
        la, lb = a.get(k) or [], b.get(k) or []
        if _same(la, lb):
            continue

        def u(items):
            gs = [g for g in (_geom(x) for x in items) if g is not None]
            gs = [g.buffer(0.01) if g.geom_type.endswith(("LineString", "Point")) else g for g in gs]
            return shapely.union_all(gs) if gs else None
        ua, ub = u(la), u(lb)
        d = ua.symmetric_difference(ub).area if ua is not None and ub is not None else None
        out[k] = {"n": (len(la), len(lb)), "area": None if d is None else round(d, 3), "order_only": d == 0.0 and len(la) == len(lb)}
    return out
