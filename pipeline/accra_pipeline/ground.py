"""Stage: ground (M3) -> cache/stage/ground.npz, public/data/v1/ground/macro_*.{ktx2,webp}

Ground classes at 10 m over the detail domain; each is a layer of the ground texture array (textures.py GROUND,
src/render/terrainMaterial.ts):
  0 laterite   1 compacted earth   2 grass   3 leaf litter   4 sparse grass on dirt
  5 sand       6 mud               7 rock    8 concrete      9 water
Built from WorldCover (10 m), refined by OSM land use, by the Sentinel-2 composite (vegetation and bare red soil at
10 m: the real distribution, dry season) and by distance to the sea (beach sand). One byte per cell: class in the low
nibble, building coverage (0..15) in the high nibble.

Macro colour: the Sentinel-2 dry-season median as albedo, with dark-object subtraction for harmattan haze.
  ground: buildings and paved roads inpainted from the ground around them (seen between the 3D buildings and roads)
  carpet: as photographed, roofs and all (beyond the building radius, where it reads as the city)
  ring:   40 m over +-40 km
"""
from __future__ import annotations

import json
import pickle
import subprocess
import sys
import time

import numpy as np
import shapely
from rasterio.features import rasterize
from scipy import ndimage

from .fetch import CACHE, ROOT as PIPE_ROOT, WC_TILES
from .frame import DETAIL, REGION, RING
from .terrain import WC, grid_transform, warp

STAGE = CACHE / "stage"
OUT = PIPE_ROOT.parent / "public" / "data" / "v1" / "ground"
BASISU = CACHE / "tools" / "basis_universal" / "bin" / "basisu"
RES = 10.0

LATERITE, EARTH, GRASS, LEAVES, SPARSE, SAND, MUD, ROCK, CONCRETE, WATER = range(10)
CLASS_NAMES = ["laterite", "earth", "grass", "leaves", "sparse", "sand", "mud", "rock", "concrete", "water"]
# WorldCover compact class (terrain.WC values) -> ground class
FROM_WC = {1: LEAVES, 2: SPARSE, 3: GRASS, 4: SPARSE, 5: EARTH, 6: LATERITE, 8: WATER, 9: MUD, 10: MUD, 11: GRASS}


def osm_class(t: dict) -> int | None:
    lu, nat, lei, am, ae = t.get("landuse"), t.get("natural"), t.get("leisure"), t.get("amenity"), t.get("aeroway")
    if nat == "water" or lu in ("reservoir", "basin", "salt_pond") or t.get("waterway") == "riverbank":
        return WATER
    if nat in ("beach", "sand"):
        return SAND
    if nat in ("bare_rock", "cliff", "scree") or lu == "quarry":
        return ROCK
    if nat == "wetland":
        return MUD
    if nat == "wood" or lu == "forest":
        return LEAVES
    if nat in ("scrub", "heath") or lu in ("farmland", "orchard", "farmyard", "meadow", "greenhouse_horticulture"):
        return SPARSE
    if nat == "grassland" or lu in ("grass", "recreation_ground", "village_green", "cemetery") \
            or lei in ("park", "pitch", "golf_course", "garden", "playground", "nature_reserve"):
        return GRASS
    if lu in ("construction", "brownfield", "landfill", "dump") or am == "waste_dump_site":
        return LATERITE
    if lu in ("industrial", "commercial", "retail", "garages", "railway") or ae in ("apron",) \
            or am in ("parking", "marketplace", "bus_station", "fuel"):
        return CONCRETE
    return None


# order in which OSM areas are burnt in (later wins): broad land use first, specific features last
OSM_ORDER = [SPARSE, GRASS, LEAVES, CONCRETE, LATERITE, MUD, SAND, ROCK, WATER]


def inpaint_fast(img: np.ndarray, hole: np.ndarray, blur: float = 1.5) -> np.ndarray:
    """Nearest-neighbour fill of the hole, then a blur limited to the filled cells."""
    if not hole.any():
        return img
    idx = ndimage.distance_transform_edt(hole, return_distances=False, return_indices=True)
    filled = img[(slice(None),) + tuple(idx)] if img.ndim == 3 else img[tuple(idx)]
    out = img.copy()
    for c in range(img.shape[0]):
        sm = ndimage.gaussian_filter(filled[c], blur)
        out[c][hole] = sm[hole]
    return out


def to_albedo(d: dict, gain: np.ndarray, dark: np.ndarray) -> np.ndarray:
    """reflectance -> (haze offset, per-band white balance) linear albedo -> sRGB bytes, shape (3, h, w)"""
    rgb = np.stack([d["red"], d["green"], d["blue"]]).astype(np.float32)
    rgb = np.nan_to_num(rgb, nan=0.04)
    lin = np.clip((rgb - dark[:, None, None]) * gain[:, None, None], 0, 1)
    srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)
    return np.clip(srgb * 255 + 0.5, 0, 255).astype(np.uint8)


def write_image(rgb: np.ndarray, name: str, quarter: bool = False) -> dict:
    """RGB bytes (3, h, w) -> PNG (work), KTX2 ETC1S with mipmaps at full and half size (and a quarter: Low's first
    view of the city colour, before flyable), WebP (A/B); returns sizes."""
    from PIL import Image
    OUT.mkdir(parents=True, exist_ok=True)
    work = STAGE / "ground"
    work.mkdir(exist_ok=True)
    img = Image.fromarray(np.moveaxis(rgb, 0, -1))
    png = work / f"{name}.png"
    img.save(png)
    half = img.resize((img.width // 2, img.height // 2), Image.LANCZOS)
    png_h = work / f"{name}_half.png"
    half.save(png_h)
    srcs = [(png, ""), (png_h, "_half")]
    if quarter:
        png_q = work / f"{name}_quarter.png"
        img.resize((img.width // 4 // 4 * 4, img.height // 4 // 4 * 4), Image.LANCZOS).save(png_q)
        srcs.append((png_q, "_quarter"))
    webp = OUT / f"{name}.webp"
    img.save(webp, quality=88, method=6)
    out = {"webp": webp.stat().st_size, "w": img.width, "h": img.height}
    for src, tag in srcs:
        ktx = OUT / f"{name}{tag}.ktx2"
        subprocess.run([str(BASISU), "-ktx2", "-mipmap", "-q", "200", "-srgb", "-output_file", str(ktx), str(src)],
                       check=True, stdout=subprocess.DEVNULL)
        out["ktx2" + tag] = ktx.stat().st_size
    return out


def run() -> None:
    t0 = time.time()
    s2 = dict(np.load(STAGE / "s2_composite.npz"))
    s2r = dict(np.load(STAGE / "s2_ring.npz"))
    ter = np.load(STAGE / "terrain.npz")
    h, w = s2["red"].shape
    assert (h, w) == (int((DETAIL[3] - DETAIL[1]) / RES), int((DETAIL[2] - DETAIL[0]) / RES))

    # ---------------------------------------------------------------- base classes from WorldCover at 10 m
    wcs = [CACHE / "worldcover" / f"ESA_WorldCover_10m_2021_v200_{t}_Map.tif" for t in WC_TILES]
    wc = warp(wcs, STAGE / "rasters" / "lc_detail10.tif", DETAIL, RES, "near", "Byte")
    lut = np.full(256, EARTH, np.uint8)
    for code, cls in WC.items():
        lut[code] = FROM_WC.get(cls, EARTH)
    lut[0] = WATER
    cls = lut[wc]

    # ---------------------------------------------------------------- building coverage at 10 m
    with open(STAGE / "buildings.pkl", "rb") as f:
        B = pickle.load(f)["buildings"]
    sub = 4
    fine = rasterize(((b["poly"], 1) for b in B), out_shape=(h * sub, w * sub),
                     transform=grid_transform(DETAIL, RES / sub), fill=0, dtype="uint8")
    cover = fine.reshape(h, sub, w, sub).mean(axis=(1, 3)).astype(np.float32)
    del fine, B
    print(f"  WorldCover and building coverage at 10 m ({time.time() - t0:.0f} s)", file=sys.stderr)

    # ---------------------------------------------------------------- Sentinel-2 refinement (the real distribution)
    red, nir, green = s2["red"], s2["nir"], s2["green"]
    ndvi = np.nan_to_num((nir - red) / (nir + red + 1e-6))
    redness = np.nan_to_num(red / (green + 1e-6))
    bright = np.nan_to_num((s2["red"] + s2["green"] + s2["blue"]) / 3)
    built = cls == EARTH
    cls[built & (ndvi > 0.33)] = GRASS
    cls[built & (ndvi > 0.5)] = LEAVES
    cls[built & (ndvi < 0.12) & (redness > 1.22) & (bright > 0.11) & (cover < 0.25)] = LATERITE
    veg = np.isin(cls, (GRASS, SPARSE))
    cls[veg & (ndvi < 0.2)] = SPARSE
    cls[veg & (ndvi < 0.1) & (redness > 1.18)] = LATERITE
    cls[(cls == SPARSE) & (ndvi > 0.45)] = GRASS

    # ---------------------------------------------------------------- OSM land use
    with open(STAGE / "osm.pkl", "rb") as f:
        osm = pickle.load(f)
    tf = grid_transform(DETAIL, RES)
    dom = shapely.box(*DETAIL)
    by = {c: [] for c in OSM_ORDER}
    for key, t, g in osm["areas"]:
        c = osm_class(t)
        if c is None or g.is_empty or not g.intersects(dom):
            continue
        by[c].append(shapely.make_valid(g))
    for c in OSM_ORDER:
        if by[c]:
            m = rasterize(((g, 1) for g in by[c]), out_shape=(h, w), transform=tf, fill=0, dtype="uint8").astype(bool)
            if c in (GRASS, SPARSE, LEAVES):
                m &= ndvi > (0.18 if c == GRASS else 0.1)   # a mapped park can still be bare in the dry season
            cls[m] = c

    # ---------------------------------------------------------------- sea, beach sand
    sea = cls == WATER
    lab, _ = ndimage.label(sea)
    south = np.unique(lab[-1, :])
    sea = np.isin(lab, south[south > 0])
    d_sea = ndimage.distance_transform_edt(~sea) * RES
    shore = (d_sea > 0) & (d_sea < 70) & np.isin(cls, (EARTH, LATERITE, SPARSE, GRASS)) & (bright > 0.13) & (ndvi < 0.25)
    cls[shore] = SAND
    # rivers, canals and streams mapped as lines (the Odaw, the Densu below Weija): water at their usual widths, after the
    # sea mask so their banks do not become beach
    ww_w = {"river": 14.0, "canal": 10.0, "stream": 5.0}
    ww = [shapely.LineString(xy).buffer(ww_w[t["waterway"]] / 2, quad_segs=2)
          for kind, _id, t, xy, _ids in osm["lines"] if kind == "waterway" and t.get("waterway") in ww_w and len(xy) >= 2]
    if ww:
        m = rasterize(((g, 1) for g in ww), out_shape=(h, w), transform=tf, fill=0, dtype="uint8", all_touched=False).astype(bool)
        cls[m & ~sea] = WATER
    # the storm drains laid by hand (stormdrains.py) are concrete channels, not water: the land beside them
    from . import stormdrains
    n_dry = stormdrains.dry(cls, osm)
    print(f"  classes refined by Sentinel-2 and OSM, {len(ww)} waterways, {n_dry} cells over storm drains made land "
          f"({time.time() - t0:.0f} s)", file=sys.stderr)

    q_cover = np.clip(np.round(cover * 15), 0, 15).astype(np.uint8)
    packed = (cls & 15) | (q_cover << 4)

    # ---------------------------------------------------------------- macro colour
    land = ~sea & np.isfinite(red)
    # (measured on the first city's land alone, as before the east came, 15 Oct 2026: its farmland would shift the city's
    # colour; the east takes the same correction)
    r0 = REGION[0]
    land[:int(round((DETAIL[3] - r0[3]) / RES)), :] = False
    land[int(round((DETAIL[3] - r0[1]) / RES)):, :] = False
    land[:, :int(round((r0[0] - DETAIL[0]) / RES))] = False
    land[:, int(round((r0[2] - DETAIL[0]) / RES)):] = False
    # Harmattan haze is a near-uniform additive veil: take the same offset off every band (a per-band dark object tinted
    # the city magenta), then white-balance so the median land colour is the dry-season grey-brown of the reference pass
    haze = float(min(np.nanpercentile(s2[b][land], 0.4) for b in ("red", "green", "blue"))) * 0.8
    dark = np.full(3, haze, np.float32)
    target = np.array([132, 116, 100], np.float32) / 255
    target_lin = np.where(target <= 0.04045, target / 12.92, ((target + 0.055) / 1.055) ** 2.4)
    med = np.array([np.nanmedian(s2[b][land]) - haze for b in ("red", "green", "blue")], np.float32)
    gain = (target_lin / med).astype(np.float32)
    carpet = to_albedo(s2, gain, dark)
    # ground: inpaint under buildings and the road meshes (every surface and shoulder of the road stage, 4 m wider for
    # the 10 m pixels' bleed) from the ground beside them, so no road-coloured halo shows along the road edges
    roadmask = np.zeros((h, w), bool)
    road_polys = []
    with open(STAGE / "roads.pkl", "rb") as f:
        for ch in pickle.load(f)["chunks"].values():
            road_polys += [g.buffer(4.0, quad_segs=2) for g, _m in ch["surfaces"]] + [g.buffer(4.0, quad_segs=2) for g, _m in ch["shoulders"]]
    if road_polys:
        roadmask = rasterize(((g, 1) for g in road_polys), out_shape=(h, w), transform=tf, fill=0, dtype="uint8").astype(bool)
    hole = ((cover > 0.3) | roadmask) & ~sea
    ground = inpaint_fast(carpet, hole)
    ring_rgb = to_albedo(s2r, gain, dark)
    sizes = {"ground": write_image(ground, "macro_ground"), "carpet": write_image(carpet, "macro_carpet", quarter=True),
             "ring": write_image(ring_rgb, "macro_ring")}
    print(f"  macro colour gain {np.round(gain, 2).tolist()}, haze {haze:.4f}, files {sizes} ({time.time() - t0:.0f} s)",
          file=sys.stderr)

    counts = {CLASS_NAMES[c]: int((cls == c).sum()) for c in range(10)}
    np.savez_compressed(STAGE / "ground.npz", ground=packed, res=RES, bounds=np.array(DETAIL),
                        stats=json.dumps({"classes": counts, "macro": sizes, "gain": gain.tolist(), "haze": haze}))
    print(f"ground: classes {counts} in {time.time() - t0:.0f} s", file=sys.stderr)


if __name__ == "__main__":
    run()
