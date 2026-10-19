"""Registry of the hand-built landmark models -> src/hero/landmarks.gen.ts (read by the runtime loader and by the
generation workers, which leave out the shipped footprints a model replaces).

For each model: its site (blender/sites/<site>.json, the anchor), the OSM outlines it stands in for, and from those the
pack footprints to leave out: every shipped footprint that overlaps the union of the outlines by more than a third of
its own area, and any listed under "drop" (footprints the model draws itself, such as a compound's gatehouses).

  cd pipeline && uv run python ../tools/hero/landmark_registry.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))
import shapely  # noqa: E402
from shapely.geometry import Polygon  # noqa: E402

# model id -> site, display name, OSM outlines it replaces
MODELS = {
    "black-star-square": {
        "site": "black-star-gate", "name": "Black Star Square: Black Star Gate, Independence Arch, grandstands",
        "replaces": ["w169866126", "w169866122", "w169866121", "w169866123", "w169866124", "w169866125", "w169866127", "w169866128",
                     "w169866129", "w169866130"],
        # the parade ground is empty: footprints detected inside it (event tents in the imagery) go too
        "clear": ["w11529315"],
    },
    "nkrumah-mausoleum": {
        "site": "nkrumah-mausoleum", "name": "Kwame Nkrumah Mausoleum and Memorial Park",
        "replaces": ["w316143864"],
        # the moat and the reflecting pool were detected as buildings in the imagery
        "clear": ["r4254180", "r4254181"],
    },
    "jamestown-lighthouse": {
        "site": "jamestown-lighthouse", "name": "Jamestown Lighthouse and keeper's house",
        "replaces": ["w316143859", "p777917225", "p777917226", "w272612102"],
    },
    "osu-castle": {
        "site": "osu-castle", "name": "Osu Castle (Fort Christiansborg)",
        "replaces": ["w557305325", "w557305326"],
    },
    "national-theatre": {
        "site": "national-theatre", "name": "National Theatre of Ghana",
        "replaces": ["w156362159", "p775640495", "p775640496", "p775640497", "p775640498", "p775640499", "p775640500", "p775640501",
                     "p775640503"],
    },
    "sports-stadium": {
        "site": "sports-stadium", "name": "Accra Sports Stadium",
        "replaces": ["w169866131", "w169866120"],
        # the model's ground level is the pitch's (flat in the terrain, pipeline terrain.flatten_stadiums)
        "ground": [46, -4],
    },
    "kotoka-t3": {
        "site": "kotoka-t3", "name": "Kotoka International Airport Terminal 3",
        "replaces": ["w598559575", "w940757709", "w1068436501", "w1210036876", "w1338018704", "w1338018705", "w1338018706",
                     "w1338018707", "w1338018708", "w1338018709", "w1210009229", "w1210009230"],
        # parked aircraft were detected as buildings on the aprons
        "clear": ["w1250943682", "w1250943683"],
    },
    "world-trade-centre": {
        "site": "world-trade-centre", "name": "World Trade Centre Accra (tower and annex)",
        "replaces": ["w155291670", "w155291658"],
    },
    "balme-library": {
        "site": "balme-library", "name": "The Balme Library, University of Ghana",
        "replaces": ["r7304886"],
        # the campus has no compound walls round its buildings (the satellite, Commons photos): none generated in the core
        "nowalls": [[-480, -480, 480, 480]],
    },
    "octagon": {
        "site": "octagon", "name": "The Octagon",
        "replaces": ["w663861439", "p389939159"],
    },
    # street 3 (Independence Avenue): distinctive buildings modelled in Blender rather than authored as specs
    "calbank-hq": {"site": "calbank-hq", "name": "CalBank head office", "replaces": ["w902213083"]},
    "ecobank-hq": {"site": "ecobank-hq", "name": "Ecobank Ghana head office", "replaces": ["w1306326896"]},
    "stanchart-hq": {"site": "stanchart-hq", "name": "Standard Chartered head office", "replaces": ["w766565426"]},
    "accra-temple": {"site": "accra-temple", "name": "Accra Ghana Temple", "replaces": ["w295287636"]},
    "christ-the-king": {"site": "christ-the-king", "name": "Christ the King Parish", "replaces": ["w600309582"]},
    # street 4 (N1)
    # Sal Heights (the id is from before it had a name). OSM has it in three outlines, one of them (w1424426389) lying
    # over the yard south of it; the model has the plot's walls and gate, so the generated ones round the old plot go
    "n1-green": {"site": "n1-green", "name": "Sal Heights", "replaces": ["w1424426389", "w1424426390", "w1424426388"],
                 "nowalls": [[-36, -15, 14, 32]]},
    # street 5, other places: Legon Hill
    "great-hall": {
        "site": "great-hall", "name": "Great Hall, University of Ghana", "replaces": ["w720486436"],
        # Legon Hill, like the campus core, has no compound walls round its buildings
        "nowalls": [[-260, -360, 520, 300]],
    },
    "ug-stadium": {
        "site": "ug-stadium", "name": "University of Ghana Sports Stadium",
        "replaces": ["w1273337670", "w1273337671", "w1273337672", "w1273337673"],  # the OB stand building: skip spec in ugSouth.ts
        # the pitch is flat in the terrain (terrain.flatten_stadiums): the model stands on it
        "ground": [0, 0],
    },
    # street 5: the city's other landmarks
    "national-mosque": {"site": "national-mosque", "name": "Ghana National Mosque", "replaces": ["r13161605"]},
    "jubilee-house": {
        "site": "jubilee-house", "name": "Jubilee House", "replaces": ["r7892588"],
        # footprints detected on the compound that the model draws itself: the forecourt (a 7,400 m2 block), the two
        # gatehouses, the porte-cochere and the drive at the back
        "drop": ["ob@3582.8,-3393.6", "ob@3625.4,-3449.7", "ob@3654.6,-3394.3", "ob@3462.6,-3344.6", "ob@3453.7,-3324.1",
                 "ob@3440.8,-3316.8"],
        # the compound (u -155..155, v -80..178 in the model's frame) in boxes: the model has its own front wall
        "nowalls": [[-145, -128, -59, -43], [-89, -159, -2, -74], [-32, -191, 54, -105], [24, -222, 111, -136], [-115, -74, -29, 12], [-59, -105, 28, -20], [-2, -136, 84, -51], [54, -168, 141, -82], [-85, -20, 1, 66], [-29, -51, 58, 35], [28, -82, 114, 3], [84, -113, 171, -28], [-55, 35, 32, 120], [1, 3, 88, 89], [58, -28, 144, 58], [114, -59, 201, 26], [-25, 89, 62, 174], [32, 58, 118, 143], [88, 26, 174, 112], [144, -5, 231, 81]],
    },
    # street 5: Oxford Street (Osu)
    "number-one-oxford": {"site": "number-one-oxford", "name": "Number One Oxford Street", "replaces": ["w853036295"]},
    # the next places: Kwame Nkrumah Circle, Adabraka, Asylum Down, North Ridge
    "su-tower": {"site": "su-tower", "name": "SU Tower", "replaces": ["w607178005"]},
    "kaneshie-market": {"site": "kaneshie-market", "name": "Kaneshie Market Complex", "replaces": ["w276981508"]},
    # the whole campus, its buildings and grounds (blender/landmarks/accra_academy.py): every shipped footprint on it goes,
    # and the generated compound walls inside it (the model has the perimeter wall and gates)
    "accra-academy": {
        "site": "accra-academy", "name": "Accra Academy", "replaces": [], "clear": ["w339660117"],
        "nowalls": [[-340, -16, -300, 24], [-340, 24, -300, 64], [-340, 64, -300, 104], [-300, -56, -260, -16], [-300, -16, -260, 24], [-300, 24, -260, 64], [-300, 64, -260, 104], [-300, 104, -260, 144], [-260, -56, -220, -16], [-260, -16, -220, 24], [-260, 24, -220, 64], [-260, 64, -220, 104], [-260, 104, -220, 144], [-260, 144, -220, 184], [-220, -96, -180, -56], [-220, -56, -180, -16], [-220, -16, -180, 24], [-220, 24, -180, 64], [-220, 64, -180, 104], [-220, 104, -180, 144], [-220, 144, -180, 184], [-180, -136, -140, -96], [-180, -96, -140, -56], [-180, -56, -140, -16], [-180, -16, -140, 24], [-180, 24, -140, 64], [-180, 64, -140, 104], [-180, 104, -140, 144], [-180, 144, -140, 184], [-180, 184, -140, 224], [-140, -136, -100, -96], [-140, -96, -100, -56], [-140, -56, -100, -16], [-140, -16, -100, 24], [-140, 24, -100, 64], [-140, 64, -100, 104], [-140, 104, -100, 144], [-140, 144, -100, 184], [-140, 184, -100, 224], [-100, -176, -60, -136], [-100, -136, -60, -96], [-100, -96, -60, -56], [-100, -56, -60, -16], [-100, -16, -60, 24], [-100, 24, -60, 64], [-100, 64, -60, 104], [-100, 104, -60, 144], [-100, 144, -60, 184], [-100, 184, -60, 224], [-60, -176, -20, -136], [-60, -136, -20, -96], [-60, -96, -20, -56], [-60, -56, -20, -16], [-60, -16, -20, 24], [-60, 24, -20, 64], [-60, 64, -20, 104], [-60, 104, -20, 144], [-60, 144, -20, 184], [-20, -216, 20, -176], [-20, -176, 20, -136], [-20, -136, 20, -96], [-20, -96, 20, -56], [-20, -56, 20, -16], [-20, -16, 20, 24], [-20, 24, 20, 64], [-20, 64, 20, 104], [-20, 104, 20, 144], [-20, 144, 20, 184], [20, -256, 60, -216], [20, -216, 60, -176], [20, -176, 60, -136], [20, -136, 60, -96], [20, -96, 60, -56], [20, -56, 60, -16], [20, -16, 60, 24], [20, 24, 60, 64], [20, 64, 60, 104], [20, 104, 60, 144], [20, 144, 60, 184], [20, 184, 60, 224], [60, -256, 100, -216], [60, -216, 100, -176], [60, -176, 100, -136], [60, -136, 100, -96], [60, -96, 100, -56], [60, -56, 100, -16], [60, -16, 100, 24], [60, 24, 100, 64], [60, 64, 100, 104], [60, 104, 100, 144], [60, 144, 100, 184], [100, -256, 140, -216], [100, -216, 140, -176], [100, -176, 140, -136], [100, -136, 140, -96], [100, -96, 140, -56], [100, -56, 140, -16], [100, -16, 140, 24], [100, 24, 140, 64], [100, 64, 140, 104], [100, 104, 140, 144], [100, 144, 140, 184], [140, -256, 180, -216], [140, -216, 180, -176], [140, -176, 180, -136], [140, -136, 180, -96], [140, -96, 180, -56], [140, -56, 180, -16], [140, -16, 180, 24], [140, 24, 180, 64], [140, 64, 180, 104], [140, 104, 180, 144], [180, -216, 220, -176], [180, -176, 220, -136], [180, -136, 220, -96], [180, -96, 220, -56], [180, -56, 220, -16], [180, -16, 220, 24], [180, 24, 220, 64], [180, 64, 220, 104], [180, 104, 220, 144], [220, -136, 260, -96], [220, -96, 260, -56], [220, -56, 260, -16], [220, -16, 260, 24], [220, 24, 260, 64], [220, 64, 260, 104], [260, -56, 300, -16], [260, -16, 300, 24], [260, 24, 300, 64], [300, -16, 340, 24], [300, 24, 340, 64]],
    },
    # the court building, the Judicial Service blocks behind it (relation/4007661) and the covered walkway over the road
    # between them (way/1211246299, layer -1); the model has its own fence along the south road and the High Street
    "supreme-court": {
        "site": "supreme-court", "name": "Supreme Court of Ghana", "replaces": ["w1211246299", "w1211246300", "r4007661"],
        "nowalls": [[-68, -63, 152, 62]],
    },
    # the High Court's divisions under one roof (relation/8448044); the model draws the annex on the High Street and the
    # gatehouse on Liberia Avenue too, and its own fence
    "law-courts": {
        "site": "law-courts", "name": "Law Courts Complex", "replaces": ["r8448044"],
        # and the car park's shades on the west, which Open Buildings took for buildings
        "drop": ["w888719649", "w888719650", "ob@2344.3,-6841.5", "ob@2340.0,-6822.0", "ob@2338.9,-6816.9", "ob@2333.1,-6800.1"],
        "nowalls": [[-48, -92, 96, 82]],
    },
    # the block, and the generated walls round its old plot: the forecourt and the path in front are open lawn
    "achimota-admin": {"site": "achimota-admin", "name": "Achimota School Administration Block", "replaces": ["w146922939"],
                       "nowalls": [[-50, -105, 40, 35]]},
    # the cathedral and its bell tower (the notch at the north-east corner of OSM's plan); it has its own fence
    # (and an Open Buildings ghost of the south transept's end, 18 m, where the satellite has trees and parking)
    "holy-spirit": {"site": "holy-spirit", "name": "Holy Spirit Cathedral", "replaces": ["w426158380"],
                    "drop": ["ob@1450.3,-5280.0"], "nowalls": [[-50, -40, 70, 32]]},
    # the gate's two towers (OSM traced them round their pent roofs); the model has the fence along La Road
    "la-palm-gate": {"site": "la-palm-gate", "name": "La-Palm Royal Beach Hotel gate", "replaces": ["w538212838", "w538212840"],
                     "nowalls": [[-110, -35, 80, 15]]},
    # the classroom building and the laboratory block (OSM's "Asa Auditorium"); the model has its own fence
    "stem-academy": {
        "site": "stem-academy", "name": "Accra STEM Academy", "replaces": ["w1492579168", "w1492579169"],
        "nowalls": [[-60, -75, 95, 45]],
    },
    # a family compound that neither OSM nor Open Buildings has: no footprint to replace, so it is drawn at every quality
    # (the full model on High and Ultra, koomsons-low.glb on Low and Medium); it has its own walls
    "koomsons": {"site": "koomsons", "name": "The Koomson's", "replaces": [], "extent": 26, "low": True,
                 "nowalls": [[-10, -22, 22.5, 20.5]]},
    # two offices on the N1 (Kobina's pictures, 12 Oct 2026). The NPA's first block is four Open Buildings pieces, its
    # new block stands where three older footprints are; MultiChoice is one large footprint and three slivers of it
    "npa-office": {"site": "npa-office", "name": "National Petroleum Authority", "replaces": [], "extent": 62,
                   "drop": ["ob@2890.2,759.4", "ob@2895.6,777.1", "ob@2893.2,787.3", "ob@2920.0,782.9",
                            "ob@2839.6,734.3", "ob@2856.3,738.0", "ob@2836.5,750.9"],
                   "nowalls": [[-84, -64, 42, 30]]},
    "multichoice": {"site": "multichoice", "name": "MultiChoice Ghana", "replaces": [], "extent": 55,
                    "drop": ["ob@513.3,481.6", "ob@485.9,466.2", "ob@510.1,469.6", "ob@467.4,473.3"],
                    "nowalls": [[-62, -34, 80, 34]]},
    # the cuttings under the roundabouts (pipeline cuts.py lays the sites out; blender/landmarks/cut_*.py): retaining
    # walls, bridges, barriers. They carry roads, so each has a low-poly version drawn on Low and Medium
    "cut-dimples": {"site": "cut-dimples", "name": "Dimples Roundabout", "replaces": [], "extent": 730, "low": True},
    # the University of Ghana's main gate (Kobina's pictures, 12 Oct 2026): the gatehouse and the south wing from OSM, the
    # north wing and the pool's paved court (taken for a building) from Open Buildings; the forecourt is open
    "ug-main-gate": {"site": "ug-main-gate", "name": "University of Ghana main gate", "replaces": ["w320073867", "w452701541"],
                     "drop": ["ob@4306.9,4520.2", "ob@4361.4,4494.5"], "nowalls": [[-34, -37, 96, 31]]},
    "cut-legon": {"site": "cut-legon", "name": "Legon Roundabout", "replaces": [], "extent": 260, "low": True},
    # (the interchange's earthworks: pitched banks, the motorway's bridge over the N4, its abutments and stairs;
    # pipeline earthworks.py lays the site out)
    "cut-tq": {"site": "cut-tq", "name": "Tetteh Quarshie Interchange", "replaces": [], "extent": 420, "low": True},
    # (the whole interchange: the cutting, the lids and the pit, the flyover and its ramps)
    "cut-ako-adjei": {"site": "cut-ako-adjei", "name": "Ako Adjei Interchange", "replaces": [], "extent": 340, "low": True},
    "bank-square": {
        "site": "bank-square", "name": "The Bank Square, Bank of Ghana head office",
        "replaces": ["w1336499411", "w1336499412", "w1336499413", "w1336499414"],
        # the site (OSM landuse "The Bank Square"): sheds detected inside it during the works go too; it has its own wall
        "clear": ["w1336499415"],
        "nowalls": [[-95, -138, 128, 86]],
    },
    # Sandbox Beach Club (Kobina's pictures, 18 Oct 2026): not in OSM; Open Buildings has ten pieces of it; the club has
    # its own walls down to the beach
    "sandbox-beach-club": {"site": "sandbox-beach-club", "name": "Sandbox Beach Club", "replaces": [], "extent": 42,
                           "drop": ["ob@6480.6,-6158.7", "ob@6513.6,-6152.6", "ob@6468.7,-6150.4", "ob@6506.7,-6148.8",
                                    "ob@6483.5,-6147.0", "ob@6502.2,-6137.8", "ob@6509.2,-6129.3", "ob@6518.4,-6143.6",
                                    "ob@6524.3,-6138.7", "ob@6532.7,-6135.3"],
                           "nowalls": [[-40, -33, 45, 32]]},
}


def poly(rings):
    out = []
    for r in rings:
        p = Polygon(r["outer"], r["holes"])
        if p.is_valid and p.area > 0:
            out.append(p)
    return shapely.union_all(out) if out else None


def main() -> None:
    entries = []
    for mid, m in MODELS.items():
        glb = ROOT / "public/data/v1/landmarks" / f"{mid}.glb"
        if not glb.exists():
            print(f"{mid}: no model yet ({glb.relative_to(ROOT)}), skipped")
            continue
        s = json.load(open(ROOT / "blender/sites" / f"{m['site']}.json"))
        geoms = [poly(f["rings"]) for f in s["features"] if f["id"] in m["replaces"] and f["kind"] != "area"]
        union = shapely.union_all([g for g in geoms if g is not None]).buffer(0.5)
        clear = [poly(f["rings"]) for f in s["features"] if f["id"] in m.get("clear", [])]
        clear_u = shapely.union_all([c for c in clear if c is not None]) if clear else None
        # the model's extent: its outlines, the areas it clears (a whole campus), or a square round the anchor (a tower
        # missing from the data)
        extent = union
        if clear_u is not None:
            extent = shapely.union_all([g for g in (union, clear_u) if not g.is_empty])
        if extent.is_empty:
            e = m.get("extent", 10)
            extent = shapely.box(-e, -e, e, e)
        replace = []
        for fp in s["footprints"]:
            g = poly(fp["rings"])
            if g is None:
                continue
            if g.intersection(union).area > g.area / 3 or (clear_u is not None and clear_u.contains(g.representative_point())) \
                    or fp["id"] in m.get("drop", []):
                replace.append(fp["id"])
        minx, miny, maxx, maxy = extent.bounds
        ax, ay = s["anchor"]
        entries.append({"id": mid, "name": m["name"], "file": f"landmarks/{mid}.glb", "anchor": [ax, ay],
                        "bounds": [round(ax + minx - 20), round(ay + miny - 20), round(ax + maxx + 20), round(ay + maxy + 20)],
                        "replace": sorted(replace), **({"ground": m["ground"]} if "ground" in m else {}),
                        **({"low": f"landmarks/{mid}-low.glb"} if m.get("low") else {}),
                        **({"noWalls": [[ax + r[0], ay + r[1], ax + r[2], ay + r[3]] for r in m["nowalls"]]} if "nowalls" in m else {})})
        print(f"{mid}: replaces {len(replace)} shipped footprints")
    out = ROOT / "src/hero/landmarks.gen.ts"
    out.write_text("// Generated by tools/hero/landmark_registry.py: hand-built landmark models (blender/landmarks/*.py) and the shipped\n"
                   "// footprints each replaces. Do not edit by hand.\n"
                   "export interface LandmarkEntry {\n"
                   "  id: string; name: string; file: string; anchor: [number, number]; bounds: [number, number, number, number]; replace: string[];\n"
                   "  /** where the model's ground level is sampled, metres from the anchor (default the anchor) */\n"
                   "  ground?: [number, number];\n"
                   "  /** world rectangles [x0, y0, x1, y1] where generated compound walls are left out (open forecourts) */\n"
                   "  noWalls?: [number, number, number, number][];\n"
                   "  /** a low-poly version drawn on Low and Medium: a place missing from the building data */\n"
                   "  low?: string;\n"
                   "}\n\n"
                   f"export const LANDMARKS: LandmarkEntry[] = {json.dumps(entries, indent=2)};\n")
    print(f"wrote {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
