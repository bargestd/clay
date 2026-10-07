"""Shared helpers: deterministic hashes (mirrored in src/core/hash.ts), tag parsing, enums."""
from __future__ import annotations

import re

M32 = 0xFFFFFFFF


def hash32(x: int) -> int:
    """lowbias32 (C. Wellons). Identical to hash32() in src/core/hash.ts."""
    x &= M32
    x ^= x >> 16
    x = (x * 0x7FEB352D) & M32
    x ^= x >> 15
    x = (x * 0x846CA68B) & M32
    x ^= x >> 16
    return x


def fnv1a32(s: str) -> int:
    h = 0x811C9DC5
    for b in s.encode():
        h ^= b
        h = (h * 0x01000193) & M32
    return h


NUM_RE = re.compile(r"[-+]?\d*\.?\d+")


def parse_length(v) -> float | None:
    """'12', '12 m', '40 ft', "12'6\"" -> metres (None if absent or implausible)."""
    if v is None:
        return None
    s = str(v).strip().lower().replace(",", ".")
    m = NUM_RE.search(s)
    if not m:
        return None
    x = float(m.group())
    if "'" in s or "ft" in s or "feet" in s:
        x *= 0.3048
    return x if 0 < x < 700 else None


def parse_levels(v) -> float | None:
    x = parse_length(v)
    return x if x is not None and x < 120 else None


def first(v: str | None) -> str | None:
    if v is None:
        return None
    return v.split(";")[0].strip().lower() or None


# Building type (coarse, M0). M5 replaces this with the full typology classifier.
BTYPE = {
    "unknown": 0, "house": 1, "apartments": 2, "commercial": 3, "kiosk": 4, "industrial": 5, "church": 6,
    "mosque": 7, "school": 8, "hospital": 9, "hotel": 10, "civic": 11, "shed": 12, "roof": 13,
    "construction": 14, "stadium": 15, "transport": 16, "office": 17, "retail": 18, "mixed": 19,
}
BUILDING_TAG_TYPE = {
    "house": "house", "detached": "house", "semidetached_house": "house", "bungalow": "house", "residential": "house",
    "terrace": "house", "farm": "house", "cabin": "house",
    "apartments": "apartments", "dormitory": "apartments",
    "commercial": "commercial", "commercial;residential": "mixed", "residential;commercial": "mixed",
    "retail": "retail", "supermarket": "retail", "office": "office",
    "kiosk": "kiosk", "container": "kiosk",
    "industrial": "industrial", "warehouse": "industrial", "factory": "industrial", "manufacture": "industrial",
    "church": "church", "cathedral": "church", "chapel": "church", "mosque": "mosque",
    "school": "school", "university": "school", "college": "school", "kindergarten": "school",
    "hospital": "hospital", "clinic": "hospital", "hotel": "hotel",
    "public": "civic", "civic": "civic", "government": "civic", "fire_station": "civic", "police": "civic",
    "shed": "shed", "hut": "shed", "garage": "shed", "garages": "shed", "toilets": "shed", "kitchen": "shed",
    "service": "shed", "carport": "roof", "roof": "roof", "construction": "construction",
    "stadium": "stadium", "grandstand": "stadium", "transportation": "transport", "train_station": "transport",
}
AMENITY_TYPE = {
    "place_of_worship": None, "school": "school", "college": "school", "university": "school", "kindergarten": "school",
    "hospital": "hospital", "clinic": "hospital", "fuel": "roof", "marketplace": "commercial", "bank": "office",
}

ROOF_SHAPE = {
    "flat": 1, "gabled": 2, "hipped": 3, "pyramidal": 4, "skillion": 5, "dome": 6, "half-hipped": 7,
    "gambrel": 8, "mansard": 9, "round": 10, "onion": 11, "cone": 12, "saltbox": 13, "gabled_row": 14,
    "side_hipped": 7, "side_half-hipped": 7, "cross_gabled": 2, "lean_to": 5, "shed": 5, "pitched": 2, "ga": 2,
}
MATERIAL = {
    "cement_block": 1, "concrete": 2, "wood": 3, "metal": 4, "brick": 5, "glass": 6, "stone": 7, "plaster": 8,
    "loam": 9, "mud": 9, "sandcrete": 1, "cement": 1, "steel": 4, "canvas": 10, "plastic": 10, "timber_framing": 3,
}
ROOF_MATERIAL = {
    "metal": 1, "metal_sheet": 1, "tin": 1, "concrete": 2, "roof_tiles": 3, "tile": 3, "asbestos": 4,
    "thatch": 5, "glass": 6, "wood": 7, "slate": 8, "tar_paper": 9, "plastic": 10, "aluminium": 1, "steel": 1,
}

NAMED_COLOURS = {
    "white": (255, 255, 255), "black": (20, 20, 20), "grey": (128, 128, 128), "gray": (128, 128, 128),
    "red": (170, 50, 40), "darkred": (120, 30, 25), "brown": (120, 72, 45), "maroon": (110, 30, 30),
    "orange": (210, 120, 40), "yellow": (225, 200, 70), "green": (60, 120, 60), "darkgreen": (30, 80, 40),
    "blue": (50, 90, 160), "lightblue": (140, 180, 220), "darkblue": (30, 50, 110), "purple": (110, 60, 130),
    "pink": (220, 150, 170), "beige": (225, 205, 165), "cream": (240, 230, 200), "silver": (190, 192, 195),
    "gold": (200, 160, 60), "teal": (40, 130, 130), "turquoise": (60, 180, 170),
}


def parse_colour(v: str | None) -> int | None:
    """OSM colour -> RGB565 (None when absent/unparsable)."""
    if not v:
        return None
    s = v.split(";")[0].strip().lower().replace(" ", "").replace("_", "")
    rgb = None
    if s.startswith("#") and len(s) in (4, 7):
        h = s[1:]
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        try:
            rgb = tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
        except ValueError:
            return None
    else:
        rgb = NAMED_COLOURS.get(s)
    if rgb is None:
        return None
    r, g, b = rgb
    return ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)
