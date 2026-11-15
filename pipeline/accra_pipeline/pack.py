"""Stage 7: write public/data/v1 (manifest, packs, overview, terrain, json) + docs/data-report.md

Container format (read by src/data/container.ts):
  "ACR1" | u32 header length | header JSON | pad to 8 | sections (each 8-byte aligned)
  header.sections[name] = {offset, length, dtype, count}; offsets are from the start of the section area.
Files are gzip-compressed as a whole (decompressed in workers with DecompressionStream).
"""
from __future__ import annotations

import gzip
import json
import math
import os
import pickle
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

from . import clearance
from .common import BTYPE
from .fetch import CACHE, LOCK, ROOT as PIPE_ROOT
from .frame import CHUNK, CHUNKS_PER_PACK, DETAIL, PACK, PACK_GRID, QUANT, RING, frame_json

STAGE = CACHE / "stage"
REPO = PIPE_ROOT.parent
OUT = REPO / "public" / "data" / "v1"
DATA_VERSION = 3
H_OFFSET, H_STEP = -50.0, 0.02      # heightmap encoding: metres = H_OFFSET + u16 * H_STEP
T_OFFSET = -600.0                   # the same for terrain.bin, whose sea bed goes far below -50 m (terrain.py seabed)

DTYPES = {np.dtype("u1"): "u8", np.dtype("i1"): "i8", np.dtype("<u2"): "u16", np.dtype("<i2"): "i16",
          np.dtype("<u4"): "u32", np.dtype("<i4"): "i32", np.dtype("<f4"): "f32"}


def container(meta: dict, sections: dict[str, np.ndarray]) -> bytes:
    table, blobs, off = {}, [], 0
    for name, arr in sections.items():
        a = np.ascontiguousarray(arr)
        if a.dtype.byteorder == ">":
            a = a.astype(a.dtype.newbyteorder("<"))
        b = a.tobytes()
        table[name] = {"offset": off, "length": len(b), "dtype": DTYPES[a.dtype], "count": int(a.size)}
        pad = (-len(b)) % 8
        blobs.append(b + b"\0" * pad)
        off += len(b) + pad
    header = json.dumps({**meta, "sections": table}, separators=(",", ":")).encode()
    hpad = (-(8 + len(header))) % 8
    return b"ACR1" + np.uint32(len(header)).tobytes() + header + b" " * hpad + b"".join(blobs)


def write(path: Path, data: bytes) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    z = gzip.compress(data, compresslevel=9, mtime=0)
    path.write_bytes(z)
    return len(z)


def planes(v: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """int16 -> (low bytes, high bytes): separating the planes roughly halves the gzip size of small deltas."""
    u = v.astype("<i2").view("<u2")
    return (u & 0xFF).astype(np.uint8), (u >> 8).astype(np.uint8)


# ------------------------------------------------------------------------------------------- polylines
def encode_lines(lines: list[np.ndarray], unit: float = 0.1, max_step: float = 3000.0):
    """Polylines -> (len u32[n], start i32[2n], dlo u8[], dhi u8[]) with int16 deltas in `unit` metres."""
    lim = int(max_step / unit)
    lens, starts, deltas = [], [], []
    for xy in lines:
        q = np.round(np.asarray(xy, np.float64) / unit).astype(np.int64)
        # split long segments exactly so every delta fits int16 (k = n lands on the original vertex)
        pts = [q[0]]
        for p in q[1:]:
            base = pts[-1]
            d = p - base
            n = max(1, -(-int(np.abs(d).max()) // lim))
            for k in range(1, n + 1):
                pts.append(base + (d * k) // n)
        a = np.array(pts, np.int64)
        lens.append(len(a))
        starts.append(a[0])
        if len(a) > 1:
            deltas.append(np.diff(a, axis=0))
    start = np.array(starts, np.int64).reshape(-1, 2).astype("<i4").reshape(-1)
    d = np.concatenate(deltas).reshape(-1) if deltas else np.zeros(0, np.int64)
    assert np.abs(d).max(initial=0) < 32768
    lo, hi = planes(d)
    return np.array(lens, "<u4"), start, lo, hi


def line_sections(prefix: str, lines, unit=0.1) -> dict:
    n, s, lo, hi = encode_lines(lines, unit)
    return {f"{prefix}_len": n, f"{prefix}_start": s, f"{prefix}_dlo": lo, f"{prefix}_dhi": hi}


# ------------------------------------------------------------------------------------------- buildings
def chunk_centre(ci: int, cj: int) -> tuple[float, float]:
    return DETAIL[0] + (ci + 0.5) * CHUNK, DETAIL[1] + (cj + 0.5) * CHUNK


def ring_q(coords: np.ndarray, ox: float, oy: float) -> np.ndarray | None:
    c = np.asarray(coords, np.float64)
    if len(c) > 1 and np.allclose(c[0], c[-1]):
        c = c[:-1]
    q = np.round((c - (ox, oy)) / QUANT).astype(np.int64)
    keep = np.ones(len(q), bool)
    keep[1:] = np.any(q[1:] != q[:-1], axis=1)
    q = q[keep]
    if len(q) > 1 and np.all(q[0] == q[-1]):
        q = q[:-1]
    if len(q) < 3 or np.abs(q).max() >= 32768:
        return None
    return q


LINE_KIND = {"kerb": 0, "kerb_painted": 1, "drain_open": 10, "drain_slab": 11, "ditch": 12, "drain_crossing": 13,
             "mk_centre_dash": 20, "mk_centre_solid": 21, "mk_lane_dash": 22, "mk_edge": 23, "mk_stop": 24, "mk_zebra": 25,
             "mk_rut": 26, "mk_arrow": 27, "rail": 30, "guardrail": 31, "barrier": 32,
             # a paved carriageway's centre line, for the road shader's wear: width in ln_w, the rest in the ax_* columns
             "axis": 40}
# 3: a carriageway on a bridge over a cutting, drawn at the level of the ground beside it (cuts.py)
# 4: a median island between two carriageways (paved, or planted: material 11); a pedestrian landing is a surface (0)
SURF_KIND = {"surfaces": 0, "sidewalks": 1, "shoulders": 2, "decks": 3, "medians": 4, "landings": 0}
MARK_KIND = {0: "mk_centre_dash", 1: "mk_centre_solid", 2: "mk_lane_dash", 3: "mk_edge", 4: "mk_stop", 5: "mk_zebra",
             6: "mk_rut", 7: "mk_arrow"}
GUARD_KIND = {0: "guardrail", 1: "barrier"}
DRAIN_KIND = {1: "drain_open", 2: "drain_slab", 3: "ditch"}


def line_q(coords, ox: float, oy: float) -> np.ndarray | None:
    q = np.round((np.asarray(coords, np.float64)[:, :2] - (ox, oy)) / QUANT).astype(np.int64)
    keep = np.ones(len(q), bool)
    keep[1:] = np.any(q[1:] != q[:-1], axis=1)
    q = q[keep]
    if len(q) < 2 or np.abs(q).max() >= 32768:
        return None
    return q


def line_q_keep(coords, ox: float, oy: float):
    """line_q plus the mask of the vertices it kept (per-vertex attributes must drop the same ones)."""
    q = np.round((np.asarray(coords, np.float64)[:, :2] - (ox, oy)) / QUANT).astype(np.int64)
    keep = np.ones(len(q), bool)
    keep[1:] = np.any(q[1:] != q[:-1], axis=1)
    q = q[keep]
    if len(q) < 2 or np.abs(q).max() >= 32768:
        return None, None
    return q, keep


def write_packs(B: list[dict], R: dict, bkeys: set | None = None) -> tuple[list[dict], Counter]:
    """Packs carry, per 500 m chunk: building footprints (v1) and road data (v2): surface polygons, typed polylines
    (kerbs, drains, markings, rails), bridge decks with an elevation profile, furniture and cable spans.
    `bkeys` (with no buildings in B): the road packs alone, as a whole run writes them, for the chunks that have
    buildings (tools/editor/bakepacks.py, the editor's bake); no building pack is written."""
    stats = Counter()
    by_chunk = defaultdict(list)
    for b in B:
        ci = int(math.floor((b["cx"] - DETAIL[0]) / CHUNK)); cj = int(math.floor((b["cy"] - DETAIL[1]) / CHUNK))
        by_chunk[(ci, cj)].append(b)
    roads_only, bkeys = bkeys is not None, bkeys or set()
    keys = set(by_chunk) | set(R) | bkeys
    by_pack = defaultdict(list)
    for (ci, cj) in keys:
        by_pack[(ci // CHUNKS_PER_PACK, cj // CHUNKS_PER_PACK)].append((ci, cj))
    packs = []
    for (pi, pj) in sorted(by_pack):
        cols = defaultdict(list)
        chunk_ij, chunk_n = [], []
        rn = defaultdict(list)      # per-chunk counts of road items
        for (ci, cj) in sorted(by_pack[(pi, pj)], key=lambda c: (c[1], c[0])):
            ox, oy = chunk_centre(ci, cj)
            # OSM first, sorted by id so ids delta-code; Open Buildings after, in spatial order (their seed is derived
            # from the quantised first vertex at runtime, so no key is shipped)
            items = sorted(by_chunk.get((ci, cj), []), key=lambda b: (b["src"] == 2, b["key"] if b["src"] != 2 else 0,
                                                                     round(b["cy"], 1), round(b["cx"], 1)))
            n = 0
            prev_key = 0
            for b in items:
                p = b["poly"]
                rings = [ring_q(p.exterior.coords, ox, oy)] + [ring_q(r.coords, ox, oy) for r in p.interiors]
                if rings[0] is None:
                    stats["dropped_degenerate"] += 1
                    continue
                rings = [r for r in rings if r is not None]
                flags = (b["src"] & 3) | ((b["hsrc"] & 3) << 2) | ((1 if b.get("name") else 0) << 4) \
                    | ((1 if b.get("roof_colour") is not None else 0) << 5) | ((1 if b.get("colour") is not None else 0) << 6)
                if b["src"] == 2:
                    cols["b_kdelta"].append(0)
                else:
                    cols["b_kdelta"].append((b["key"] - prev_key) & 0xFFFFFFFF)
                    prev_key = b["key"]
                cols["b_flags"].append(flags)
                cols["b_type"].append(b["type"])
                cols["b_h"].append(min(65535, int(round(b["height"] * 10))))
                cols["b_minh"].append(min(65535, int(round(b["min_height"] * 10))))
                cols["b_levels"].append(min(255, int(b["levels_est"])))
                cols["b_roof"].append((b["roof_shape"] & 15) | ((b["roof_material"] & 15) << 4))
                cols["b_mat"].append(b["material"])
                cols["b_rcol"].append(b.get("roof_colour") or 0)
                cols["b_col"].append(b.get("colour") or 0)
                if "typ" in b:                       # M5 typology (typology.py); optional so older stage files still pack
                    cols["b_typ"].append(b["typ"]); cols["b_fl"].append(b["fl"]); cols["b_front"].append(b["front"])
                    cols["b_pal"].append(b["pal"]); cols["b_rdd"].append(b["rdd"]); cols["b_ctx"].append(b["ctx"])
                    cols["b_party"].append(b["party"])
                cols["b_rings"].append(len(rings))
                for r in rings:
                    cols["r_len"].append(len(r))
                    cols["v"].append(np.concatenate(([r[0]], np.diff(r, axis=0))))
                n += 1
                stats["buildings"] += 1
                stats["vertices"] += sum(len(r) for r in rings)
                stats[f"src{b['src']}"] += 1

            # ---- roads
            rc = R.get((ci, cj), {})
            ns = 0
            for key in ("surfaces", "sidewalks", "shoulders", "decks", "medians", "landings"):
                for poly, mat in rc.get(key, []):
                    rings = [ring_q(poly.exterior.coords, ox, oy)] + [ring_q(r.coords, ox, oy) for r in poly.interiors]
                    if rings[0] is None:
                        continue
                    rings = [r for r in rings if r is not None]
                    cols["rs_mat"].append(mat); cols["rs_kind"].append(SURF_KIND[key]); cols["rs_rings"].append(len(rings))
                    for r in rings:
                        cols["rs_rlen"].append(len(r)); cols["rs_v"].append(np.concatenate(([r[0]], np.diff(r, axis=0))))
                    ns += 1
            nl = 0
            # (kind 2: a painted kerb, set in the editor; the stage's own are kind 1, the runtime paints some of them)
            lines = [(g, "kerb_painted" if k == 2 else "kerb", 0) for g, k in rc.get("kerbs", [])]
            lines += [(g, DRAIN_KIND[typ], int(round(dw * 10))) for g, typ, dw in rc.get("drains", [])]
            lines += [(g, MARK_KIND[typ], int(round(min(25.0, wd) * 10))) for g, typ, wd in rc.get("marks", [])]
            lines += [(g, "rail", int(round(gauge * 100))) for g, gauge in rc.get("rails", [])]
            lines += [(g, GUARD_KIND[typ], 0) for g, typ in rc.get("guards", [])]
            lines += [(g, "drain_crossing", int(round(dw * 10))) for g, dw in rc.get("crossings", [])]
            for g, kind, param in lines:
                q = line_q(g.coords, ox, oy)
                if q is None:
                    continue
                cols["ln_kind"].append(LINE_KIND[kind]); cols["ln_w"].append(min(255, param)); cols["ln_len"].append(len(q))
                cols["ln_v"].append(np.concatenate(([q[0]], np.diff(q, axis=0))))
                nl += 1
            # wear axes, after the other lines: one ax_* entry per axis line, in line order (older stage files have none)
            for g, width, attr, seed, wear, s0 in rc.get("axes", []):
                q = line_q(g.coords, ox, oy)
                if q is None:
                    continue
                cols["ln_kind"].append(LINE_KIND["axis"]); cols["ln_w"].append(min(255, int(round(width * 10)))); cols["ln_len"].append(len(q))
                cols["ln_v"].append(np.concatenate(([q[0]], np.diff(q, axis=0))))
                cols["ax_a"].append(attr); cols["ax_b"].append(seed); cols["ax_c"].append(wear); cols["ax_s"].append(s0)
                nl += 1; stats["road_axes"] += 1
            nb = 0
            for br in rc.get("bridges", []):
                q, keep = line_q_keep(br["line"].coords, ox, oy)
                if q is None:
                    continue
                cols["br_w"].append(min(65535, int(round(br["width"] * 10)))); cols["br_mat"].append(br["mat"])
                cols["br_kind"].append(br["kind"]); cols["br_lanes"].append(min(127, br["lanes"]) | (128 if br["oneway"] else 0))
                cols["br_len"].append(len(q))
                cols["br_v"].append(np.concatenate(([q[0]], np.diff(q, axis=0))))
                cols["br_z"].append(np.clip(np.round((np.asarray(br["z"])[keep] - H_OFFSET) / H_STEP), 0, 65535).astype(np.int64))
                cols["br_f"].append(np.asarray(br["flags"], np.uint8)[keep])
                nb += 1
            nf = 0
            for typ, x, y, head, var in rc.get("furniture", []):
                qx, qy = round((x - ox) / QUANT), round((y - oy) / QUANT)
                if abs(qx) >= 32768 or abs(qy) >= 32768:
                    continue
                cols["fx_type"].append(typ); cols["fx_q"] += [qx, qy]
                cols["fx_head"].append(int(round((head % (2 * math.pi)) / (2 * math.pi) * 256)) % 256); cols["fx_var"].append(var & 255)
                nf += 1
            nc = 0
            for x0, y0, x1, y1 in rc.get("spans", []):
                q = [round((x0 - ox) / QUANT), round((y0 - oy) / QUANT), round((x1 - ox) / QUANT), round((y1 - oy) / QUANT)]
                if max(abs(v) for v in q) >= 32768:
                    continue
                cols["cb_q"] += q
                nc += 1
            if n or ns or nl or nb or nf or nc or (ci, cj) in bkeys:
                chunk_ij += [ci - pi * CHUNKS_PER_PACK, cj - pj * CHUNKS_PER_PACK]
                chunk_n.append(n)
                for k_, v_ in (("rs_n", ns), ("ln_n", nl), ("br_n", nb), ("fx_n", nf), ("cb_n", nc)):
                    rn[k_].append(v_)
                stats["road_polys"] += ns; stats["road_lines"] += nl; stats["bridges"] += nb
                stats["furniture"] += nf; stats["cable_spans"] += nc
        if not chunk_n:
            continue

        def planes_of(key):
            if not cols[key]:
                z = np.zeros(0, np.uint8)
                return z, z
            v = np.concatenate(cols[key]).reshape(-1)
            assert np.abs(v).max() < 32768
            return planes(v)
        lo, hi = planes_of("v")
        rs_lo, rs_hi = planes_of("rs_v")
        ln_lo, ln_hi = planes_of("ln_v")
        br_lo, br_hi = planes_of("br_v")
        sections = {
            "chunk_ij": np.array(chunk_ij, np.uint8), "chunk_n": np.array(chunk_n, "<u4"),
            "b_kdelta": np.array(cols["b_kdelta"], "<u4"), "b_flags": np.array(cols["b_flags"], np.uint8),
            "b_type": np.array(cols["b_type"], np.uint8), "b_h": np.array(cols["b_h"], "<u2"),
            "b_minh": np.array(cols["b_minh"], "<u2"), "b_levels": np.array(cols["b_levels"], np.uint8),
            "b_roof": np.array(cols["b_roof"], np.uint8), "b_mat": np.array(cols["b_mat"], np.uint8),
            "b_rcol": np.array(cols["b_rcol"], "<u2"), "b_col": np.array(cols["b_col"], "<u2"),
            "b_rings": np.array(cols["b_rings"], np.uint8), "r_len": np.array(cols["r_len"], "<u2"),
            **({"b_typ": np.array(cols["b_typ"], np.uint8), "b_fl": np.array(cols["b_fl"], np.uint8),
                "b_front": np.array(cols["b_front"], np.uint8), "b_pal": np.array(cols["b_pal"], np.uint8),
                "b_rdd": np.array(cols["b_rdd"], np.uint8), "b_ctx": np.array(cols["b_ctx"], np.uint8),
                "b_party": np.array(cols["b_party"], "<u2")} if cols["b_typ"] else {}),
            "v_lo": lo, "v_hi": hi,
            "rs_n": np.array(rn["rs_n"], "<u4"), "rs_mat": np.array(cols["rs_mat"], np.uint8),
            "rs_kind": np.array(cols["rs_kind"], np.uint8), "rs_rings": np.array(cols["rs_rings"], "<u2"),
            "rs_rlen": np.array(cols["rs_rlen"], "<u2"), "rs_lo": rs_lo, "rs_hi": rs_hi,
            "ln_n": np.array(rn["ln_n"], "<u4"), "ln_kind": np.array(cols["ln_kind"], np.uint8),
            "ln_w": np.array(cols["ln_w"], np.uint8), "ln_len": np.array(cols["ln_len"], "<u2"), "ln_lo": ln_lo, "ln_hi": ln_hi,
            # per axis line (ln_kind 40), in line order: lanes (bits 0-3) | one-way (bit 4) | traffic level (bits 5-7);
            # seed; wear 0..255; metres along the way at the line's first vertex
            **({"ln_ax_a": np.array(cols["ax_a"], np.uint8), "ln_ax_b": np.array(cols["ax_b"], np.uint8),
                "ln_ax_c": np.array(cols["ax_c"], np.uint8), "ln_ax_s": np.array(cols["ax_s"], "<f4")} if cols["ax_a"] else {}),
            "br_n": np.array(rn["br_n"], "<u4"), "br_w": np.array(cols["br_w"], "<u2"), "br_mat": np.array(cols["br_mat"], np.uint8),
            "br_kind": np.array(cols["br_kind"], np.uint8), "br_lanes": np.array(cols["br_lanes"], np.uint8),
            "br_len": np.array(cols["br_len"], "<u2"), "br_lo": br_lo, "br_hi": br_hi,
            "br_z": (np.concatenate(cols["br_z"]).astype("<u2") if cols["br_z"] else np.zeros(0, "<u2")),
            "br_f": (np.concatenate(cols["br_f"]).astype(np.uint8) if cols["br_f"] else np.zeros(0, np.uint8)),
            "fx_n": np.array(rn["fx_n"], "<u4"), "fx_type": np.array(cols["fx_type"], np.uint8),
            "fx_q": np.array(cols["fx_q"], "<i2"), "fx_head": np.array(cols["fx_head"], np.uint8), "fx_var": np.array(cols["fx_var"], np.uint8),
            "cb_n": np.array(rn["cb_n"], "<u4"), "cb_q": np.array(cols["cb_q"], "<i2"),
        }
        # buildings and roads ship as separate files: the city is flyable on the buildings alone, roads stream after
        road_keys = [k for k in sections if k[:3] in ("rs_", "ln_", "br_", "fx_", "cb_")]
        bsec = {k: v for k, v in sections.items() if k not in road_keys}
        rsec = {"chunk_ij": sections["chunk_ij"], "chunk_n": np.zeros(len(chunk_n), "<u4"), **{k: sections[k] for k in road_keys}}
        meta = {"kind": "pack", "version": DATA_VERSION, "pack": [pi, pj], "quant": QUANT, "hOffset": H_OFFSET, "hStep": H_STEP,
                "origin": "chunk centre", "buildings": int(sum(chunk_n))}
        raw = container(meta, bsec)
        rel = f"packs/p_{pi}_{pj}.bin"
        size = 0 if roads_only else write(OUT / rel, raw)
        entry = {"i": pi, "j": pj, "file": rel, "bytes": size, "raw": len(raw), "buildings": int(sum(chunk_n)), "chunks": len(chunk_n)}
        if any(len(sections[k]) for k in ("rs_mat", "ln_kind", "br_w", "fx_type", "cb_q")):
            rraw = container({**meta, "kind": "roads", "buildings": 0}, rsec)
            rrel = f"packs/r_{pi}_{pj}.bin"
            entry.update(roads=rrel, roadBytes=write(OUT / rrel, rraw), roadRaw=len(rraw))
        packs.append(entry)
    return packs, stats


# ------------------------------------------------------------------------------------------- compound walls (M5)
def write_walls(W: dict, packs: list[dict]) -> dict:
    """Wall polylines (clipped to 500 m chunks) and gates of walls.pkl as one `w_i_j.bin` per 2 km pack tile that has buildings.
    Sections: chunk_ij, wl_n / gt_n (per chunk counts), wl_mat, wl_h (dm), wl_typ, wl_cs (district | source << 4), wl_pal,
    wl_len + wl_lo/wl_hi (5 cm deltas relative to the chunk centre), gt_q (x, y), gt_head (256 steps), gt_w (dm), gt_typ, gt_cs, gt_pal."""
    from shapely import clip_by_rect
    from shapely.geometry import LineString
    by_chunk = defaultdict(lambda: {"lines": [], "gates": []})
    for w in W["walls"]:
        xy = np.asarray(w["xy"], np.float64)
        ci0, cj0 = int(math.floor((xy[:, 0].min() - DETAIL[0]) / CHUNK)), int(math.floor((xy[:, 1].min() - DETAIL[1]) / CHUNK))
        ci1, cj1 = int(math.floor((xy[:, 0].max() - DETAIL[0]) / CHUNK)), int(math.floor((xy[:, 1].max() - DETAIL[1]) / CHUNK))
        ls = None
        for ci in range(ci0, ci1 + 1):
            for cj in range(cj0, cj1 + 1):
                if ci0 == ci1 and cj0 == cj1:
                    parts = [xy]
                else:
                    ls = ls or LineString(xy)
                    x0, y0 = DETAIL[0] + ci * CHUNK, DETAIL[1] + cj * CHUNK
                    g = clip_by_rect(ls, x0, y0, x0 + CHUNK, y0 + CHUNK)
                    parts = [np.asarray(q.coords) for q in getattr(g, "geoms", [g]) if q.geom_type == "LineString" and q.length > 0.25]
                for part in parts:
                    by_chunk[(ci, cj)]["lines"].append((part, w))
    for g in W["gates"]:
        ci, cj = int(math.floor((g["x"] - DETAIL[0]) / CHUNK)), int(math.floor((g["y"] - DETAIL[1]) / CHUNK))
        by_chunk[(ci, cj)]["gates"].append(g)
    entries = {(p["i"], p["j"]): p for p in packs}
    by_pack = defaultdict(list)
    for (ci, cj) in by_chunk:
        by_pack[(ci // CHUNKS_PER_PACK, cj // CHUNKS_PER_PACK)].append((ci, cj))
    total = Counter()
    for (pi, pj), chunks in sorted(by_pack.items()):
        if (pi, pj) not in entries:
            continue
        cols = defaultdict(list)
        chunk_ij, wl_n, gt_n = [], [], []
        for (ci, cj) in sorted(chunks, key=lambda c: (c[1], c[0])):
            ox, oy = chunk_centre(ci, cj)
            nl = 0
            for xy, w in by_chunk[(ci, cj)]["lines"]:
                q = line_q(xy, ox, oy)
                if q is None:
                    continue
                cols["wl_mat"].append(w["mat"]); cols["wl_h"].append(min(255, w["h"])); cols["wl_typ"].append(w["typ"])
                cols["wl_cs"].append((w["ctx"] & 15) | ((w["src"] & 15) << 4)); cols["wl_pal"].append(w["pal"] & 255)
                cols["wl_len"].append(len(q)); cols["wl_v"].append(np.concatenate(([q[0]], np.diff(q, axis=0))))
                nl += 1
                total["lines"] += 1
                total["metres"] += int(LineString(xy).length)
                total[f"src{w['src']}_m"] += int(LineString(xy).length)
            ng = 0
            for g in by_chunk[(ci, cj)]["gates"]:
                qx, qy = round((g["x"] - ox) / QUANT), round((g["y"] - oy) / QUANT)
                if abs(qx) >= 32768 or abs(qy) >= 32768:
                    continue
                cols["gt_q"] += [qx, qy]
                cols["gt_head"].append(int(round((g["head"] % (2 * math.pi)) / (2 * math.pi) * 256)) % 256)
                cols["gt_w"].append(min(255, int(round(g["w"] * 10)))); cols["gt_typ"].append(g["typ"])
                cols["gt_cs"].append((g["ctx"] & 15) | ((g["src"] & 15) << 4)); cols["gt_pal"].append(g["pal"] & 255)
                ng += 1
                total["gates"] += 1
            if nl or ng:
                chunk_ij += [ci - pi * CHUNKS_PER_PACK, cj - pj * CHUNKS_PER_PACK]
                wl_n.append(nl); gt_n.append(ng)
        if not wl_n:
            continue
        v = np.concatenate(cols["wl_v"]).reshape(-1) if cols["wl_v"] else np.zeros(0, np.int64)
        lo, hi = planes(v) if len(v) else (np.zeros(0, np.uint8), np.zeros(0, np.uint8))
        sec = {"chunk_ij": np.array(chunk_ij, np.uint8), "wl_n": np.array(wl_n, "<u4"), "gt_n": np.array(gt_n, "<u4"),
               "wl_mat": np.array(cols["wl_mat"], np.uint8), "wl_h": np.array(cols["wl_h"], np.uint8), "wl_typ": np.array(cols["wl_typ"], np.uint8),
               "wl_cs": np.array(cols["wl_cs"], np.uint8), "wl_pal": np.array(cols["wl_pal"], np.uint8), "wl_len": np.array(cols["wl_len"], "<u2"),
               "wl_lo": lo, "wl_hi": hi, "gt_q": np.array(cols["gt_q"], "<i2"), "gt_head": np.array(cols["gt_head"], np.uint8),
               "gt_w": np.array(cols["gt_w"], np.uint8), "gt_typ": np.array(cols["gt_typ"], np.uint8), "gt_cs": np.array(cols["gt_cs"], np.uint8),
               "gt_pal": np.array(cols["gt_pal"], np.uint8)}
        raw = container({"kind": "walls", "version": DATA_VERSION, "pack": [pi, pj], "quant": QUANT, "origin": "chunk centre"}, sec)
        rel = f"packs/w_{pi}_{pj}.bin"
        size = write(OUT / rel, raw)
        entries[(pi, pj)].update(walls=rel, wallBytes=size)
        total["bytes"] += size
    return dict(total)


# ------------------------------------------------------------------------------------------- LOD2 blocks (M5)
def write_lod2(L2: dict, packs: list[dict]) -> dict:
    """Merged building blocks (lod2.py) as one `l_i_j.bin` per 2 km tile: per chunk block counts, then per block height (dm), type,
    district, colour index, ring count, and the rings as 5 cm deltas relative to the chunk centre (outer ring CCW, holes CW)."""
    from shapely.geometry.polygon import orient
    entries = {(p["i"], p["j"]): p for p in packs}
    by_pack = defaultdict(list)
    for (ci, cj) in L2["chunks"]:
        by_pack[(ci // CHUNKS_PER_PACK, cj // CHUNKS_PER_PACK)].append((ci, cj))
    total = Counter()
    for (pi, pj), chunks in sorted(by_pack.items()):
        if (pi, pj) not in entries:
            continue
        cols = defaultdict(list)
        chunk_ij, l2_n = [], []
        for (ci, cj) in sorted(chunks, key=lambda c: (c[1], c[0])):
            ox, oy = chunk_centre(ci, cj)
            nb = 0
            for blk in L2["chunks"][(ci, cj)]:
                g = orient(blk["poly"], 1.0)
                rings = [ring_q(g.exterior.coords, ox, oy)] + [ring_q(r.coords, ox, oy) for r in g.interiors]
                if rings[0] is None:
                    continue
                rings = [r for r in rings if r is not None]
                cols["l2_h"].append(min(65535, int(round(blk["h"] * 10)))); cols["l2_typ"].append(blk["typ"]); cols["l2_ctx"].append(blk["ctx"])
                cols["l2_pal"].append(blk["pal"]); cols["l2_rings"].append(len(rings))
                for r in rings:
                    cols["l2_rlen"].append(len(r))
                    cols["l2_v"].append(np.concatenate(([r[0]], np.diff(r, axis=0))))
                nb += 1
                total["blocks"] += 1
                total["vertices"] += sum(len(r) for r in rings)
            if nb:
                chunk_ij += [ci - pi * CHUNKS_PER_PACK, cj - pj * CHUNKS_PER_PACK]
                l2_n.append(nb)
        if not l2_n:
            continue
        lo, hi = planes(np.concatenate(cols["l2_v"]).reshape(-1))
        sec = {"chunk_ij": np.array(chunk_ij, np.uint8), "l2_n": np.array(l2_n, "<u4"), "l2_h": np.array(cols["l2_h"], "<u2"),
               "l2_typ": np.array(cols["l2_typ"], np.uint8), "l2_ctx": np.array(cols["l2_ctx"], np.uint8), "l2_pal": np.array(cols["l2_pal"], np.uint8),
               "l2_rings": np.array(cols["l2_rings"], np.uint8), "l2_rlen": np.array(cols["l2_rlen"], "<u2"), "l2_lo": lo, "l2_hi": hi}
        raw = container({"kind": "lod2", "version": DATA_VERSION, "pack": [pi, pj], "quant": QUANT, "origin": "chunk centre"}, sec)
        rel = f"packs/l_{pi}_{pj}.bin"
        size = write(OUT / rel, raw)
        entries[(pi, pj)].update(lod2=rel, lod2Bytes=size)
        total["bytes"] += size
    return dict(total)


# ------------------------------------------------------------------------------------------- main
def run() -> None:
    t0 = time.time()
    bsrc = STAGE / "buildings_t.pkl"
    if not bsrc.exists():
        bsrc = STAGE / "buildings_h.pkl"
    with open(bsrc, "rb") as f:
        bd = pickle.load(f)
    with open(STAGE / "overview.pkl", "rb") as f:
        ov = pickle.load(f)
    terr = np.load(STAGE / "terrain.npz")
    OUT.mkdir(parents=True, exist_ok=True)
    for old in (OUT / "packs").glob("*.bin") if (OUT / "packs").exists() else []:
        old.unlink()

    roads = {"chunks": {}}
    if (STAGE / "roads.pkl").exists():
        with open(STAGE / "roads.pkl", "rb") as f:
            roads = pickle.load(f)
    # (footprints that stood on carriageways are gone or cut back: clearance.py, from the roads stage)
    n_b = len(bd["buildings"])
    bd["buildings"] = clearance.apply(bd["buildings"])
    if len(bd["buildings"]) != n_b:
        print(f"  clear.pkl: {n_b - len(bd['buildings'])} buildings on carriageways left out", file=sys.stderr)
    packs, pstats = write_packs(bd["buildings"], roads["chunks"])
    if (STAGE / "walls.pkl").exists():
        with open(STAGE / "walls.pkl", "rb") as f:
            W = pickle.load(f)
        wst = write_walls(W, packs)
        bd["stats"]["walls"] = {**W["stats"], **{"packed": wst}}
        print(f"  walls: {wst}", file=sys.stderr)
    if (STAGE / "lod2.pkl").exists():
        with open(STAGE / "lod2.pkl", "rb") as f:
            L2 = pickle.load(f)
        lst = write_lod2(L2, packs)
        bd["stats"]["lod2"] = {**L2["stats"], "packed": lst}
        print(f"  lod2: {lst}", file=sys.stderr)
    print(f"  packs: {len(packs)} files, {sum(p['bytes'] for p in packs) / 1e6:.2f} MB gz "
          f"({sum(p['raw'] for p in packs) / 1e6:.2f} MB raw), {dict(pstats)}", file=sys.stderr)

    # overview vectors
    roads = ov["roads"]
    sec = {"rd_cls": np.array([r["cls"] for r in roads], np.uint8),
           "rd_surf": np.array([r["surface"] for r in roads], np.uint8),
           "rd_lanes": np.array([r["lanes"] for r in roads], np.uint8),
           "rd_flags": np.array([r["flags"] for r in roads], np.uint8),
           "rd_layer": np.array([r["layer"] for r in roads], np.int8),
           "rd_width": np.array([min(65535, int(round(r["width"] * 10))) for r in roads], "<u2"),
           **line_sections("rd", [r["xy"] for r in roads])}
    ww = ov["lines"]["waterway"]
    sec |= {"ww_cls": np.array([w["cls"] for w in ww], np.uint8), **line_sections("ww", [w["xy"] for w in ww])}
    sec |= line_sections("rl", [w["xy"] for w in ov["lines"]["railway"]])
    ae = ov["lines"]["aeroway"]
    sec |= {"ae_cls": np.array([a["cls"] for a in ae], np.uint8),
            "ae_width": np.array([int(round(a["width"] * 10)) for a in ae], "<u2"),
            **line_sections("ae", [a["xy"] for a in ae])}
    sec |= line_sections("br", [w["xy"] for w in ov["lines"]["barrier"]])
    sec |= line_sections("cl", [w["xy"] for w in ov["lines"]["coastline"]], unit=0.5)
    areas = ov["areas"]
    sec |= {"ar_cat": np.array([a["cat"] for a in areas], np.uint8),
            "ar_rings": np.array([len(a["rings"]) for a in areas], "<u2"),
            **line_sections("ar", [r for a in areas for r in a["rings"]], unit=0.1)}
    ov_bytes = write(OUT / "overview.bin", container({"kind": "overview", "version": DATA_VERSION,
                                                     "units": {"rd": 0.1, "ww": 0.1, "rl": 0.1, "ae": 0.1, "br": 0.1,
                                                               "cl": 0.5, "ar": 0.1}}, sec))

    t_bytes, tmeta = write_terrain(terr)
    # the inland water bodies' outlines, for the editor (not needed to fly: waterbodies.py)
    from .waterbodies import run as water_outlines
    water_outlines(OUT)
    # ground classes (10 m) load after the city is flyable, with the ground texture arrays
    g_bytes = 0
    if (STAGE / "ground.npz").exists():
        gr = np.load(STAGE / "ground.npz")
        gmeta = {"kind": "ground", "version": DATA_VERSION, "rowOrder": "north-first",
                 "classes": ["laterite", "earth", "grass", "leaves", "sparse", "sand", "mud", "rock", "concrete", "water"],
                 "grids": {"ground": {"bounds": DETAIL, "shape": list(gr["ground"].shape), "res": float(gr["res"])}},
                 "packing": "class in the low nibble, building coverage 0..15 in the high nibble"}
        g_bytes = write(OUT / "ground.bin", container(gmeta, {"ground": gr["ground"].astype(np.uint8)}))

    (OUT / "places.json").write_text(json.dumps(ov["places"], ensure_ascii=False, separators=(",", ":")))
    (OUT / "bookmarks.json").write_text(json.dumps(ov["bookmarks"], ensure_ascii=False, indent=1))
    (OUT / "landmarks.json").write_text(json.dumps(ov["landmarks"], ensure_ascii=False, indent=1))

    lock = json.loads(LOCK.read_text())
    sources = {k: {kk: v[kk] for kk in ("url", "catalogue", "year", "licence", "fetched") if kk in v} for k, v in lock.items()}
    manifest = {
        "version": DATA_VERSION, "generated": time.strftime("%Y-%m-%d"), "compression": "gzip",
        "frame": frame_json(), "packGrid": [PACK_GRID.nx, PACK_GRID.ny],
        "files": {"overview": "overview.bin", "terrain": "terrain.bin", "places": "places.json",
                  "bookmarks": "bookmarks.json", "landmarks": "landmarks.json", "ground": "ground.bin",
                  "macro": {"carpet": "ground/macro_carpet.ktx2", "ground": "ground/macro_ground.ktx2",
                            "ring": "ground/macro_ring.ktx2", "carpetHalf": "ground/macro_carpet_half.ktx2",
                            "groundHalf": "ground/macro_ground_half.ktx2", "ringHalf": "ground/macro_ring_half.ktx2",
                            "carpetQuarter": "ground/macro_carpet_quarter.ktx2"}},
        "bytes": {"overview": ov_bytes, "terrain": t_bytes, "ground": g_bytes, "packs": sum(p["bytes"] for p in packs),
                  "roadPacks": sum(p.get("roadBytes", 0) for p in packs), "wallPacks": sum(p.get("wallBytes", 0) for p in packs),
                  "lod2Packs": sum(p.get("lod2Bytes", 0) for p in packs)},
        "packs": [{k: p[k] for k in ("i", "j", "file", "bytes", "buildings", "chunks", "roads", "roadBytes", "walls", "wallBytes", "lod2", "lod2Bytes") if k in p} for p in packs],
        "stats": {"buildings": bd["stats"], "packs": dict(pstats), "overview": ov["stats"]},
        "sources": sources,
        "attribution": [
            "Map data © OpenStreetMap contributors (ODbL)",
            "Google Open Buildings v3 and 2.5D Temporal (CC BY 4.0)",
            "Copernicus DEM GLO-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA",
            "ESA WorldCover 2021 (CC BY 4.0); contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium",
            "Road surfaces classified from modified Copernicus Sentinel-2 data (2023-2025)",
            "Ground colour: modified Copernicus Sentinel-2 data (2023-2025)",
            "Road and ground textures: ambientCG (CC0)",
        ],
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
    tinfo = {"detail": (float(terr["dtm"].min()), float(terr["dtm"].max())), "ring": (float(terr["ring"].min()), float(terr["ring"].max())),
             "water": tmeta["water"], "airfield": tmeta["airfield"],
             "coast": json.loads(str(terr["coast_info"])) if "coast_info" in terr.files else None}
    ginfo = json.loads(str(np.load(STAGE / "ground.npz")["stats"])) if (STAGE / "ground.npz").exists() else {}
    report(manifest, bd["stats"], pstats, ov["stats"], packs, tinfo, ginfo)
    print(f"pack: {len(packs)} packs, overview {ov_bytes / 1e6:.2f} MB, terrain {t_bytes / 1e6:.2f} MB "
          f"in {time.time() - t0:.0f} s -> {OUT}", file=sys.stderr)


def write_terrain(terr) -> tuple[int, dict]:
    """terrain.bin: heightmaps, ring building coverage, the coast field; water bodies and airfield in the meta"""
    def enc_h(a):
        return np.clip(np.round((a - T_OFFSET) / H_STEP), 0, 65535).astype("<u2")
    ring_res = float(terr["ring_res"]) if "ring_res" in terr.files else 125.0
    # the built-up carpet's coverage at twice the ring's spacing (125 m): it raises the ground by a few metres beyond the
    # load radius only, where a 62.5 m cell is under a pixel (-0.31 MB before flyable, 15 Oct 2026)
    cr = terr["cover_ring"] if "cover_ring" in terr.files else np.zeros(terr["ring"].shape, np.float32)
    ch, cw = cr.shape[0] // 2 * 2, cr.shape[1] // 2 * 2
    cr = cr[:ch, :cw].reshape(ch // 2, 2, cw // 2, 2).mean(axis=(1, 3))
    cover_ring = np.clip(np.round(cr * 255), 0, 255).astype(np.uint8)
    def delta_planes(u: np.ndarray):
        """u16 heights -> per-row deltas (first column absolute) as int16 split into byte planes: smooth terrain makes
        the high plane almost constant, so gzip shrinks it ~3x better than raw u16"""
        d = u.astype(np.int32).copy()
        d[:, 1:] = np.diff(u.astype(np.int32), axis=1)
        assert np.abs(d[:, 1:]).max() < 32768
        d16 = d.astype(np.int64)
        d16[:, 1:] &= 0xFFFF
        lo = (d16 & 0xFF).astype(np.uint8)
        hi = ((d16 >> 8) & 0xFF).astype(np.uint8)
        return lo, hi
    def gradient_planes(u: np.ndarray):
        """u16 heights -> residuals of the left + up - upper-left prediction (the first row from the left, the first
        column from above) mod 2^16 as byte planes: 12% smaller than delta_planes on terrain (terrainMaps.ts
        decodeDeltaPlanes with `gradient`)"""
        v = u.astype(np.int64)
        p = np.zeros_like(v)
        p[0, 1:] = v[0, :-1]
        p[1:, 0] = v[:-1, 0]
        p[1:, 1:] = v[1:, :-1] + v[:-1, 1:] - v[:-1, :-1]
        d = (v - p) & 0xFFFF
        return (d & 0xFF).astype(np.uint8), ((d >> 8) & 0xFF).astype(np.uint8)
    hd_lo, hd_hi = gradient_planes(enc_h(terr["dtm"]))
    # Inside the detail box the ring is the detail terrain's 2 x 2 means (terrain.py), and nothing reads it there but
    # within the 600 m the runtime cross-fades over at the box's edge: away from the edge it is left flat here and the
    # world worker makes it again from the detail heights (h_ring.inner; -389 KB, 15 Oct 2026)
    hr = enc_h(terr["ring"])
    ring_inner = None
    if abs(ring_res - 2 * 31.25) < 1e-6:
        i0, j0 = int(round((DETAIL[0] - RING[0]) / ring_res)), int(round((RING[3] - DETAIL[3]) / ring_res))
        dh, dw = terr["dtm"].shape[0] // 2, terr["dtm"].shape[1] // 2
        m = 16                                              # 1 km: the cross-fade and the bicubic's reach, kept as they are
        if dh > 2 * m and dw > 2 * m:
            # the texels the means miss by more than a step (run() makes the ring's sea at least 0.3 m deep, and
            # gpuocean's "sea in view" reads its sign) are kept, as i, j, u16 (about 220 along the coast)
            hd = enc_h(terr["dtm"]).astype(np.int64)[: dh * 2, : dw * 2]
            means = (hd[0::2, 0::2] + hd[0::2, 1::2] + hd[1::2, 0::2] + hd[1::2, 1::2] + 2) >> 2
            core = (slice(j0 + m, j0 + dh - m), slice(i0 + m, i0 + dw - m))
            off = np.abs(hr[core].astype(np.int64) - means[m:dh - m, m:dw - m]) > 1
            kj, ki = np.nonzero(off)
            keep = np.stack([ki + i0 + m, kj + j0 + m, hr[core][off].astype(np.int64)], axis=1).ravel().tolist()
            ring_inner = {"cells": [i0 + m, j0 + m, i0 + dw - m, j0 + dh - m], "detailAt": [i0, j0], "keep": keep,
                          "from": "the mean of the detail heights' 2 x 2 texels over each ring texel (u16, rounded); "
                                  "then `keep` (i, j, u16 triples) as stored"}
            hr[core] = 0
    hr_lo, hr_hi = gradient_planes(hr)
    tsec = {"hd_lo": hd_lo, "hd_hi": hd_hi, "hr_lo": hr_lo, "hr_hi": hr_hi, "cover_ring": cover_ring}
    grids = {"h_detail": {"bounds": DETAIL, "shape": list(terr["dtm"].shape), "res": 31.25},
             "h_ring": {"bounds": RING, "shape": list(terr["ring"].shape), "res": ring_res, **({"inner": ring_inner} if ring_inner else {})},
             "cover_ring": {"bounds": RING, "shape": list(cover_ring.shape), "res": ring_res * 2}}
    if "coast" in terr.files:
        # four channels (waterline distance, bluff-line distance, bluff top, toe), each quantised to u16 around 32768
        # and delta-coded like the heights (0.31 MB gzip instead of 0.45 MB as float16)
        c = terr["coast"].copy()
        # beyond the bluffs' reach (|s| at its 150 m clamp) the top and toe heights are never read: coastModel's bluff
        # term is nothing past about 105 m and neighbouring texels differ by under 23 m, so one value there changes no
        # height and compresses to nothing (the east's diagonal coast made the field 7x larger: 1.1 -> 0.4 MB gzip)
        far = np.abs(c[1]) >= 149.9
        c[2][far] = 0.0
        c[3][far] = 0.0
        unit = [0.1, 0.1, 0.02, 0.02]
        for k, name in enumerate(("dw", "s", "top", "toe")):
            q = (np.clip(np.round(c[k] / unit[k]), -32768, 32767) + 32768).astype("<u2")
            tsec[f"co_{name}_lo"], tsec[f"co_{name}_hi"] = delta_planes(q)
        grids["coast"] = {"bounds": [float(v) for v in terr["coast_bounds"]], "shape": list(c.shape[1:]),
                          "res": json.loads(str(terr["coast_info"]))["res"], "channels": ["dw", "s", "top", "toe"],
                          "unit": unit, "encoding": "per channel: metres = (u16 - 32768) * unit, delta-coded as the heights"}
    tmeta = {"kind": "terrain", "version": DATA_VERSION, "hOffset": T_OFFSET, "hStep": H_STEP, "rowOrder": "north-first",
             "heightEncoding": "u16 in hStep steps from hOffset; residuals of the predictor mod 2^16; lo/hi byte planes",
             "heightPredictor": "gradient",
             "grids": grids,
             "water": json.loads(str(terr["water"])) if "water" in terr.files else [],
             "airfield": json.loads(str(terr["airfield"])) if "airfield" in terr.files else []}
    return write(OUT / "terrain.bin", container(tmeta, tsec)), tmeta


def terrain_only() -> None:
    """Rewrite terrain.bin alone (and its size in the manifest): python -m accra_pipeline.pack terrain"""
    t_bytes, _ = write_terrain(np.load(STAGE / "terrain.npz"))
    mf = OUT / "manifest.json"
    manifest = json.loads(mf.read_text())
    manifest["bytes"]["terrain"] = t_bytes
    mf.write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
    print(f"pack: terrain {t_bytes / 1e6:.2f} MB -> {OUT}", file=sys.stderr)


def report(manifest, bstats, pstats, ostats, packs, tinfo=None, ginfo=None) -> None:
    hs = bstats.get("height_sources", {})
    tot = sum(hs.values()) or 1
    cal = bstats.get("height_calibration", {})
    sizes = sorted(p["bytes"] for p in packs)
    lines = [
        "# Data report", "",
        f"Generated {manifest['generated']} by `npm run data` (pipeline stage `pack`). Data version {manifest['version']}.", "",
        "Encoding (M0 A/B on a 120k-building sample, gzip -9 city-wide estimate): 2 cm + raw keys 16.9 MB; 5 cm + delta OSM ids,"
        " no Open Buildings keys 13.2 MB (chosen); 10 cm 12.4 MB; varint coordinates 14.6 MB. zstd -19 and brotli -11 were only"
        " 3-4% smaller than gzip -9, which decodes natively (DecompressionStream), so packs ship gzip.", "",
        "## Buildings", "",
        "| Source | Count |", "|---|---|",
        f"| OSM footprints (ways + multipolygons) | {bstats.get('osm_buildings', 0):,} |",
        f"| OSM `building:part` outlines | {bstats.get('osm_parts', 0):,} |",
        f"| Open Buildings v3 gap-fill (confidence ≥ 0.75, ≤ 20% overlap with OSM) | {bstats.get('ob_added', 0):,} |",
        f"| Dropped: OSM outlines replaced by parts | {bstats.get('osm_replaced_by_parts', 0):,} |",
        f"| Dropped: degenerate after 2 cm quantisation | {pstats.get('dropped_degenerate', 0):,} |",
        f"| **Shipped** | **{pstats.get('buildings', 0):,}** ({pstats.get('vertices', 0):,} vertices) |", "",
        "## Heights by source", "",
        "| Source | Buildings | Share |", "|---|---|---|",
        *[f"| {k} | {v:,} | {100 * v / tot:.1f}% |" for k, v in hs.items()], "",
        f"Open Buildings 2.5D calibration against {cal.get('pairs', 0):,} OSM buildings with `building:levels`: "
        f"piecewise-linear through the per-level medians (raster knots {cal.get('knots_raster')} → heights "
        f"{cal.get('knots_height')}), MAE {cal.get('mae_raw_m')} m raw / {cal.get('mae_calibrated_m')} m calibrated.", "",
        "| Levels | Pairs | Raster median (m) | Target (m) |", "|---|---|---|---|",
        *[f"| {l} | {v['n']:,} | {v['raster_median']} | {v['target']} |" for l, v in cal.get("per_level", {}).items()], "",
        *typology_lines(bstats.get("typology")),
        *wall_lines(bstats.get("walls")),
        *lod2_lines(bstats.get("lod2")),
        "## Overview layer", "",
        f"Roads {ostats.get('roads', 0):,} ({ostats.get('road_vertices', 0):,} vertices), waterways {ostats.get('waterway', 0):,}, "
        f"railways {ostats.get('railway', 0)}, aeroways {ostats.get('aeroway', 0)}, walls/fences {ostats.get('barrier', 0)}, "
        f"coastline {ostats.get('coastline', 0)}, areas {ostats.get('areas', 0):,}, places {ostats.get('places', 0):,}.", "",
        *terrain_lines(tinfo, ginfo or {}),
        "## Bytes (gzip)", "",
        "| File | Size |", "|---|---|",
        f"| Building packs ({len(packs)} × 2 km) | {manifest['bytes']['packs'] / 1e6:.2f} MB (median {sizes[len(sizes) // 2] / 1e3:.0f} KB, max {sizes[-1] / 1e3:.0f} KB) |",
        f"| Road packs (loaded once the city is flyable) | {manifest['bytes'].get('roadPacks', 0) / 1e6:.2f} MB |",
        f"| Wall packs (compound walls and gates, only near the camera) | {manifest['bytes'].get('wallPacks', 0) / 1e6:.2f} MB |",
        f"| LOD2 block packs (far field) | {manifest['bytes'].get('lod2Packs', 0) / 1e6:.2f} MB |",
        f"| Overview vectors (night lights, after flyable) | {manifest['bytes']['overview'] / 1e6:.2f} MB |",
        f"| Terrain heights (31.25 m detail, 62.5 m ring) | {manifest['bytes']['terrain'] / 1e6:.2f} MB |",
        f"| Ground classes (10 m, after flyable) | {manifest['bytes'].get('ground', 0) / 1e6:.2f} MB |",
        *macro_lines((ginfo or {}).get("macro")), "",
    ]
    (REPO / "docs" / "data-report.md").write_text("\n".join(lines))


def typology_lines(t) -> list[str]:
    """M5: type distribution, district profiles and the neighbour-variety check (typology.py)."""
    if not t:
        return []
    tot = sum(t["types"].values()) or 1
    v = t["variety_violations"]
    return [
        "## Building types (M5)", "",
        "Rule cascade in `pipeline/accra_pipeline/typology.py`: OSM tags first (`building`, `amenity`, `religion`, `shop`, `tourism`, "
        "`healthcare`, `construction`), then land use, footprint shape and size, height, street proximity and the built-up context.", "",
        "| Type | Buildings | Share |", "|---|---|---|",
        *[f"| {k} | {n:,} | {100 * n / tot:.1f}% |" for k, n in t["types"].items()], "",
        f"{t['tagged_types']:,} types came from OSM tags alone. District profiles (built coverage within ~100 m, mean footprint, land use): "
        + ", ".join(f"{k} {n:,}" for k, n in t["contexts"].items()) + ".", "",
        "**Neighbour-variety check** (walls and roofs get a colour index by greedy colouring of the graph of buildings within 3 m of "
        f"each other, 16 wall and 12 roof indices): {v['adjacent_pairs']:,} adjacent pairs, **{v['same_both']} share both** a wall and a "
        f"roof index ({v['same_wall']} share a wall index, {v['same_roof']} a roof index); highest neighbour count {v['max_degree']}, "
        f"{v['buildings_over_16_neighbours']} buildings with more than 16 neighbours.", "",
        f"Heights of guessed buildings were refined from the known heights within ~65 m for {t['neighbour_heights']:,} buildings "
        f"({t['heights_changed']:,} changed; they stay counted as `type_guess` above).", "",
    ]


def wall_lines(w) -> list[str]:
    """M5: compound walls and gates (plots.py)."""
    if not w:
        return []
    pk = w.get("packed", {})
    return [
        "## Compound walls and gates (M5)", "",
        "Generated by `pipeline/accra_pipeline/plots.py`: the land is divided among the buildings (a Voronoi diagram of their footprints); a plot is "
        "a rectangle in its main building's axes inside its cell, sized by the building type, running up to the nearest street and kept 0.5 m clear "
        "of roads, sidewalks, shoulders, roadside drains, bridges, water and railway; buildings under 2.2 m apart share a compound and plots under "
        "2.5 m apart share one wall; stretches along facades are dropped; OSM `barrier=wall/fence` lines replace generated walls within 1.5 m. "
        "Check a run with `tools/walls/wallcheck.py`.", "",
        "| | Lines | Length | Gates |", "|---|---|---|---|",
        f"| Generated | {w['generated_lines']:,} | {w['generated_km']:,.1f} km | {w['gates']:,} |",
        f"| Mapped in OSM | {w['mapped_lines']:,} | {w['mapped_km']:,.1f} km | {w['mapped_gates']:,} |", "",
        f"{w['walled_buildings']:,} of {w['buildings']:,} buildings stand in a walled compound ({w['plots']:,} compounds). Packed into chunks "
        f"(lines clipped at chunk edges): {pk.get('lines', 0):,} lines, {pk.get('metres', 0) / 1000:,.1f} km, {pk.get('gates', 0):,} gates, "
        f"{pk.get('bytes', 0) / 1e6:.2f} MB gzip.", "",
    ]


def lod2_lines(l) -> list[str]:
    """M5: merged blocks for the far field (lod2.py)."""
    if not l:
        return []
    pk = l.get("packed", {})
    return [
        "## LOD2 blocks (M5)", "",
        f"`pipeline/accra_pipeline/lod2.py` merges the buildings of each 500 m chunk by 3 m height bin (grown 1.2 m, unioned, shrunk back, simplified to 1 m): "
        f"{l['buildings']:,} buildings become {pk.get('blocks', 0):,} blocks ({pk.get('blocks', 0) / max(l['buildings'], 1):.3f} per building, "
        f"{pk.get('vertices', 0):,} vertices), {pk.get('bytes', 0) / 1e6:.2f} MB gzip in 2 km tiles, fetched only beyond the full-detail radius.", "",
    ]


def macro_lines(m) -> list[str]:
    if not m:
        return []
    mb = lambda v: f"{v / 1e6:.2f} MB"
    return [f"| Ground colour, KTX2 (half resolution) | city {mb(m['carpet']['ktx2'])} ({mb(m['carpet']['ktx2_half'])}), ground without "
            f"roofs and roads {mb(m['ground']['ktx2'])} ({mb(m['ground']['ktx2_half'])}), ring {mb(m['ring']['ktx2'])} ({mb(m['ring']['ktx2_half'])}) |",
            f"| Ground colour, WebP (M3 A/B only) | {mb(m['carpet']['webp'])}, {mb(m['ground']['webp'])}, {mb(m['ring']['webp'])} |"]


def terrain_lines(tinfo, ginfo) -> list[str]:
    if not tinfo:
        return []
    kinds: dict[str, int] = {}
    for w in tinfo["water"]:
        kinds[w["kind"]] = kinds.get(w["kind"], 0) + 1
    named = [f"{w['name']} {w['level']:.2f} m" for w in tinfo["water"] if w.get("name") and w["area_m2"] > 100000]
    rw = [a for a in tinfo["airfield"] if a["kind"] == "runway"]
    main = max(rw, key=lambda a: a["length_m"]) if rw else None
    count = lambda k: sum(1 for a in tinfo["airfield"] if a["kind"] == k)
    out = ["## Terrain and ground", "",
           f"Bare-earth heights (Copernicus DEM GLO-30, buildings and trees removed): detail {tinfo['detail'][0]:.1f} to "
           f"{tinfo['detail'][1]:.1f} m at 31.25 m; ring {tinfo['ring'][0]:.1f} to {tinfo['ring'][1]:.1f} m at 62.5 m to 40 km.", "",
           f"Water flattened: {len(tinfo['water'])} bodies ({', '.join(f'{v} {k}' for k, v in sorted(kinds.items(), key=lambda x: -x[1]))}); "
           f"named levels: {', '.join(named)}.", ""]
    co = tinfo.get("coast")
    if co:
        out += [f"Coast field at {co['res']} m: a smooth waterline from the 10 m WorldCover sea, and coastal bluffs along "
                f"{co['bluff_km']} km of shore (rise p10 / p50 / p90 {' / '.join(f'{v:.1f}' for v in co['bluff_rise_m'])} m).", ""]
    if main:
        out += [f"Airfield: {count('runway')} runways, {count('taxiway')} taxiways and {count('apron')} aprons flattened by fitted "
                f"profiles; the main runway {main['length_m']:,} m from {main['start_m']:.1f} m at {main['gradient_pct']:+.2f}% "
                f"(fit RMS {main['fit_rms_m']:.2f} m).", ""]
    if ginfo.get("classes"):
        tot = sum(ginfo["classes"].values()) or 1
        out += ["Ground classes at 10 m (WorldCover, OSM areas and waterways, Sentinel-2 refinement):", "",
                "| Class | Share |", "|---|---|",
                *[f"| {k} | {100 * v / tot:.1f}% |" for k, v in sorted(ginfo["classes"].items(), key=lambda x: -x[1]) if v], "",
                f"Ground colour: Sentinel-2 dry-season composite, a uniform haze offset of {ginfo['haze']:.4f} then gains "
                f"{', '.join(f'{g:.2f}' for g in ginfo['gain'])} (red, green, blue), so the median land colour is the dry-season grey-brown.", ""]
    return out


if __name__ == "__main__":
    terrain_only() if sys.argv[1:] == ["terrain"] else run()
