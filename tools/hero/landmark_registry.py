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
        # (rebuilt 22 Oct 2026 from Kobina's pictures) Open Buildings pieces the model now draws: a stray block under the
        # departures curb, the CIP hall's west porch, the stair box at the north-west mosaic box; and one under the
        # viaduct's deck at the frontage's south end (the deck as seen from above)
        "drop": ["ob@5161.2,-848.7", "ob@5146.7,-940.3", "ob@5216.7,-795.9", "ob@5134.4,-919.7"],
        # the generated sheet walls that hugged the old outline: along the pier's apron face, round the processor's front
        # corners, at the pier's north end
        "nowalls": [[-40, -200, -20, -180], [-60, -180, -20, -160], [-60, -160, 0, -140], [-60, -140, -40, -120], [-20, -140, 0, -120],
                    [-60, -120, 20, -100], [-40, -100, 20, -80], [-20, -80, 20, -60], [-60, -60, 40, -40], [-100, -40, -40, -20],
                    [20, -40, 40, -20], [-100, -20, -60, 0], [20, -20, 60, 0], [40, 0, 60, 20], [40, 20, 60, 40], [60, 40, 80, 60],
                    [-60, 60, -40, 80], [60, 60, 80, 80], [-60, 80, -20, 100], [60, 80, 100, 100], [80, 100, 100, 120],
                    [60, 120, 120, 140], [60, 140, 80, 160], [100, 140, 120, 160], [60, 160, 120, 180],
                    # (22 Oct 2026) a plot's wall under the viaduct's deck at the frontage's south end
                    [-110, -35, -90, -15]],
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
        # (and the gate's roof over Jubilee Drive, w765264264, which the model draws)
        "replaces": ["w1273337670", "w1273337671", "w1273337672", "w1273337673", "w765264264"],  # the OB stand building: skip spec in ugSouth.ts
        # the pitch is flat in the terrain (terrain.flatten_stadiums): the model stands on it
        "ground": [0, 0],
        # the warm-up track (OSM r18357328), draped by the model
        "grounds": [[-236, -257, -65, -36]],
        # no generated compound walls anywhere in the grounds or round the warm-up track (Kobina, 30 Oct 2026: "delete
        # the walls completely", after the main stand's plot drew one across the track)
        "nowalls": [[-120, -140, 100, 140], [-240, -260, -60, -36], [-95, 150, -45, 205]],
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
    "cut-dimples": {"site": "cut-dimples", "name": "Dimples Roundabout", "replaces": [], "extent": 730, "low": True, "col": "low"},
    # the University of Ghana's main gate (Kobina's pictures, 12 Oct 2026): the gatehouse and the south wing from OSM, the
    # north wing and the pool's paved court (taken for a building) from Open Buildings; the forecourt is open
    "ug-main-gate": {"site": "ug-main-gate", "name": "University of Ghana main gate", "replaces": ["w320073867", "w452701541"],
                     "drop": ["ob@4306.9,4520.2", "ob@4361.4,4494.5"], "nowalls": [[-34, -37, 96, 31]]},
    "cut-legon": {"site": "cut-legon", "name": "Legon Roundabout", "replaces": [], "extent": 260, "low": True, "col": "low"},
    # (the interchange's earthworks: pitched banks, the motorway's bridge over the N4, its abutments and stairs;
    # pipeline earthworks.py lays the site out)
    "cut-tq": {"site": "cut-tq", "name": "Tetteh Quarshie Interchange", "replaces": [], "extent": 420, "low": True, "col": "low"},
    # (the whole interchange: the cutting, the lids and the pit, the flyover and its ramps)
    "cut-ako-adjei": {"site": "cut-ako-adjei", "name": "Ako Adjei Interchange", "replaces": [], "extent": 340, "low": True, "col": "low"},
    # (the N6 dug under the Tantra Hills roundabout, Kobina 29 Oct 2026: walls, railings, the two slabs and their pier)
    "cut-tantra": {"site": "cut-tantra", "name": "Tantra Hills Roundabout", "replaces": [], "extent": 380, "low": True, "col": "low"},
    # (the Achimota Overhead's earthworks, Kobina 30 Oct 2026: the N6 dug under a level N1, the banks, the abutments and
    # the bridge; pipeline earthworks.py lays the site out)
    "cut-achimota": {"site": "cut-achimota", "name": "Achimota Overhead", "replaces": [], "extent": 380, "low": True, "col": "low"},
    # (Nsawam Road over Obibini Street and the railway at Alajo, Kobina 8 Nov 2026: pipeline earthworks.py lays it out)
    "cut-alajo": {"site": "cut-alajo", "name": "Alajo Bridge", "replaces": [], "extent": 320, "low": True, "col": "low"},
    # (the Spintex - East Legon underpass under the motorway, Kobina 8 Nov 2026: pipeline earthworks.py lays it out)
    "cut-underpass": {"site": "cut-underpass", "name": "Spintex - East Legon Underpass", "replaces": [], "extent": 230, "low": True, "col": "low"},
    # (the Kwame Nkrumah Interchange at Circle and its fountain plaza, Kobina 8 Nov 2026: viaducts.py INTERCHANGES)
    "circle": {"site": "circle", "name": "Kwame Nkrumah Interchange", "replaces": [], "extent": 650, "low": True, "col": "low"},
    # (the Flower Pot Interchange on Spintex Road, Kobina 8 Nov 2026: pipeline viaducts.py INTERCHANGES lays the roads)
    "flowerpot": {"site": "flowerpot", "name": "Flower Pot Interchange", "replaces": [], "extent": 560, "low": True, "col": "low"},
    # (Nsawam Road over the Odaw at Caprice on a five-cell box culvert, Kobina 8 Nov 2026: the road is the packs' bare deck)
    "caprice-culvert": {"site": "caprice-culvert", "name": "Caprice culvert", "replaces": [], "extent": 30, "low": True, "col": "low"},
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
    # the two beaches of La (Kobina's pictures and the satellite, 22 Dec 2026; docs/hero/la-labadi/labadi-beach.md,
    # laboma-beach.md): the bars at the back of the sand. The plants are the beach layout's to clear (accra_pipeline/
    # beach.py treeless), not the box's: the belt of trees behind Labadi stays
    "labadi-beach": {
        "site": "labadi-beach", "name": "Labadi Beach (La Pleasure Beach)", "replaces": [], "grounds": [[-235, -75, 242, 92]], "low": True,
        "nowalls": [[-240, -90, 98, 47], [15, 40, 72, 72], [98, -20, 245, 95]],
        "drop": [
        "ob@8760.7,-5326.3", "ob@8769.5,-5323.6", "ob@8777.3,-5313.6", "ob@8788.5,-5305.5", "ob@8805.5,-5285.0",
        "ob@8857.8,-5305.1", "ob@8860.4,-5285.8", "ob@8869.9,-5271.5", "ob@8873.7,-5285.0", "ob@8885.2,-5264.3",
        "ob@8887.8,-5276.2", "ob@8892.5,-5309.5", "ob@8895.1,-5300.3", "ob@8898.1,-5276.3", "ob@8898.7,-5290.9",
        "ob@8899.9,-5307.2", "ob@8901.8,-5247.4", "ob@8910.6,-5241.7", "ob@8916.0,-5283.1", "ob@8918.8,-5288.9",
        "ob@8996.1,-5245.8", "ob@9013.5,-5247.2", "ob@9016.1,-5237.8", "ob@9018.1,-5246.1", "ob@9022.7,-5229.6",
        "ob@9029.3,-5243.4", "ob@9034.8,-5231.9", "ob@9043.1,-5223.8", "ob@9044.2,-5230.8", "ob@9047.7,-5223.2",
        "ob@9048.2,-5232.1", "ob@9052.6,-5222.0", "ob@9055.7,-5228.0", "ob@9082.4,-5217.8", "ob@9114.0,-5193.6",
        "ob@9126.0,-5188.9", "ob@9129.0,-5194.2", "ob@9145.2,-5193.3", "ob@9145.4,-5216.6", "ob@9158.2,-5187.5",
        "ob@9159.9,-5211.3", "ob@9167.1,-5175.1", "ob@9171.5,-5184.8", "ob@9177.0,-5200.6", "ob@9230.9,-5188.1",
        "ob@9233.2,-5167.8",      # (the blue round bar's own roof as the footprints have it, 5 m off)
        "w640971453", "w640971454", "w640971455", "w640971456", "w640971457", "w640971458", "w640971459",
        "w640971460", "w640971461", "w899927906", "w899927907", "w899927908"]},
    "laboma-beach": {
        "site": "laboma-beach", "name": "Laboma Beach", "replaces": [], "grounds": [[-130, -45, 224, 86]], "low": True,
        "nowalls": [[-128, -45, 224, 17], [16, 38, 58, 86], [128, 17, 224, 50]],
        "drop": [
        "ob@9580.4,-5083.8", "ob@9583.3,-5076.9", "ob@9588.8,-5041.1", "ob@9601.6,-5078.7", "ob@9602.0,-5038.0",
        "ob@9615.7,-5078.3", "ob@9656.2,-5056.6", "ob@9682.7,-5039.2", "ob@9683.6,-5059.4", "ob@9689.5,-5040.9",
        "ob@9710.2,-5042.4", "ob@9714.4,-5042.5", "ob@9718.5,-5077.3", "ob@9720.3,-5045.3", "ob@9725.8,-5041.6",
        "ob@9726.2,-5061.8", "ob@9736.4,-4988.7", "ob@9741.8,-4973.4", "ob@9746.3,-5057.2", "ob@9747.3,-4994.9",
        "ob@9753.3,-4976.8", "ob@9755.3,-5050.4", "ob@9759.1,-4987.9", "ob@9761.1,-5070.7", "ob@9769.1,-5056.6",
        "ob@9833.7,-5036.1", "ob@9834.3,-5042.6", "ob@9840.9,-5033.9", "ob@9848.1,-5039.3", "ob@9849.9,-5021.6",
        "ob@9864.8,-5012.0", "ob@9867.1,-5040.9", "ob@9871.3,-5012.4", "ob@9883.7,-5037.3", "ob@9896.8,-5027.9"]},
    # the National Cathedral of Ghana as designed (Kobina's renders and site plan, 21 Oct 2026): the site is OSM's
    # construction area from the Ridge roundabout to Haile Selassie Street, cleared of every footprint and generated wall
    # (the old bungalows are gone); the model has its podium, plazas, gardens and tower
    "national-cathedral": {
        "site": "national-cathedral", "name": "National Cathedral of Ghana", "replaces": [], "clear": ["w1109043804"],
        "nowalls": [[120, -200, 180, -180], [100, -180, 200, -160], [80, -160, 220, -140], [60, -140, 220, -120],
                    [40, -120, 220, -100], [20, -100, 200, -80], [0, -80, 160, -60], [-20, -60, 140, -40],
                    [-40, -40, 120, -20], [-80, -20, 100, 0], [-100, 0, 80, 20], [-120, 20, 60, 40], [-140, 40, 40, 60],
                    [-160, 60, 20, 80], [-180, 80, 0, 100], [-200, 100, -40, 120], [-220, 120, -60, 140],
                    [-220, 140, -80, 160], [-220, 160, -100, 180], [-200, 180, -120, 200], [-200, 200, -140, 220],
                    [-180, 220, -160, 240]],
    },
    # Job 600 (OSM's slab); Open Buildings has its left stair tower again 15 m in front of the slab at the mast's height
    # (67 m), which stood as a dark tower before it
    "job-600": {"site": "job-600", "name": "Job 600", "replaces": ["w25413948"], "drop": ["ob@3273.0,-5725.1"]},
    # Parliament House: the chamber's pavilion and its annex (way 25413931), the white front building on the forecourt
    # (way 584458750), the forecourt's clock tower (Open Buildings has its base, 3 m) and fountains
    "parliament-house": {"site": "parliament-house", "name": "Parliament House of Ghana", "replaces": ["w25413931", "w584458750"],
                         "drop": ["ob@3255.9,-5821.3"], "grounds": [[-152, -2, -20, 132]]},
    # the State Banquet Hall, Parliament's twin pavilion across the drive (way 881616803)
    "banquet-hall": {"site": "banquet-hall", "name": "State Banquet Hall", "replaces": ["w881616803"]},
    # Accra Mall (relation 8418096): the arcades, the Shoprite and NE blocks' barrels, the cinema box, both towers
    # (22 Oct 2026, Kobina: "not seated on the correct ground shape and the entrances+gates and car parks are not that
    # good") level blocks on its own graded ground (blender/sites/accra-mall-ground.json), the forecourts, terraces, car
    # parks, fence and gates; the north car park's cabin is modelled
    "accra-mall": {"site": "accra-mall", "name": "Accra Mall", "replaces": ["r8418096"], "drop": ["ob@5158.6,1483.2"],
                   "nowalls": [[-110, -120, -30, -100], [-170, -100, 10, -80], [-170, -80, 30, -60], [-170, -60, 50, -40], [-150, -40, 70, -20],
                               [-130, -20, 90, 0], [-130, 0, 110, 20], [-110, 20, 130, 40], [-110, 40, 110, 60], [-90, 60, 110, 80],
                               [-70, 80, 110, 100], [-70, 100, 110, 120], [-50, 120, 110, 140], [-30, 140, 50, 160], [-10, 160, 30, 180]],
                   "grounds": [[-180, -119, 127, 190]], "low": True, "col": "low"},
    # its shut doors and the court's glazing, a model of their own: there until the mall's inside is loaded (src/mall/city.ts); its
    # collision is the inside's floors, walls and fittings (tools/mall/col.mjs)
    "accra-mall-doors": {"site": "accra-mall", "name": "Chale City Mall (doors)", "replaces": [], "extent": 128, "low": True, "pit": "accra-mall-pit"},
    # Action Chapel International's Prayer Cathedral, Spintex Road (22 Oct 2026); its annexes, terrace and forecourt (Open Buildings pieces) and its grounds
    "action-chapel": {"site": "action-chapel", "name": "Action Chapel International Prayer Cathedral", "replaces": ["w169117992"], "drop": ["ob@6118.8,1680.1", "ob@6163.7,1693.7", "ob@6128.7,1667.7", "ob@6150.0,1661.0", "ob@6099.0,1710.4", "ob@6095.0,1725.6", "ob@6165.1,1714.9", "ob@6158.0,1738.9"], "grounds": [[-49, -90, 62, 47]]},
    # the National Museum of Ghana (1957), Barnes Road (22 Oct 2026); its own fence, lawns and paths
    "national-museum": {"site": "national-museum", "name": "National Museum of Ghana", "replaces": ["w187124244"], "nowalls": [[-73, -44, -40, 13], [-40, -43.2, 47, 13], [-42.5, 13, 47, 36.35], [-59, 13, -42.5, 34.5], [30, -62, 44, -43.2], [30, 36.35, 44, 58]], "grounds": [[-16, -50, 41, 40]]},
    # the Perez Dome, Perez Chapel International, Dzorwulu (22 Oct 2026); its paved compound is open to the service roads
    "perez-dome": {"site": "perez-dome", "name": "Perez Dome, Perez Chapel International", "replaces": ["w403277958"], "nowalls": [[-53, -55, -12, 16], [-53, 12, 14, 52], [10, 13, 31, 52], [29, -21, 48, 14], [-16, -55, 48, -17]], "grounds": [[-66.3, -60.2, 48.3, 53.6]]},
    # James Fort (1673), Jamestown (22 Oct 2026): the fort on its rocks, the prison yard's walls and blocks
    "james-fort": {"site": "james-fort", "name": "James Fort", "replaces": ["w177958818", "w777917235", "w777917232", "w880987959"], "nowalls": [[-8, -40, 8, -32], [-32, -32, -24, -24], [-8, -32, 16, -24], [-40, -24, 24, -16], [-40, -16, 32, -8], [-40, -8, 32, 0], [-40, 0, 40, 8], [-40, 8, 32, 16], [-32, 16, 24, 24], [-24, 24, 16, 32], [-24, 32, 8, 40], [-24, 40, 8, 48], [-24, 48, 8, 56], [-16, 56, 8, 64], [-16, 64, 0, 72], [-8, 72, 0, 80], [-8, 80, 0, 88]], "grounds": [[-41, 0, 4, 84]]},
    # Ussher Fort (Dutch, 1649, rebuilt 1839), High Street (22 Oct 2026): OSM has it only in pieces; the model draws them and the yards
    "ussher-fort": {"site": "ussher-fort", "name": "Ussher Fort", "replaces": ["w776059839", "w776059838", "w776442380", "w776442379", "w776442381", "w776442382", "w776059828", "w776059829", "w776059830"], "drop": ["ob@1248.4,-7918.8", "ob@1256.3,-7910.1", "ob@1269.6,-7895.3", "ob@1333.2,-7891.4"], "nowalls": [[-32, -48, -24, -40], [-40, -40, -16, -32], [-56, -32, -8, -24], [8, -32, 16, -24], [-56, -24, 24, -16], [-56, -16, 24, -8], [-48, -8, 32, 0], [-40, 0, 40, 8], [-32, 8, 40, 16], [-24, 16, 32, 24], [-16, 24, 16, 32], [-8, 32, 8, 40]], "grounds": [[-46, -32, 30, 22]]},
    # the Qodesh, Lighthouse Chapel International's headquarters, North Kaneshie (22 Oct 2026): the hall, the chapels and the street range with its gatehouses and spire; the site's radius takes in the range's south end
    "qodesh": {"site": "qodesh", "name": "The Qodesh, Lighthouse Chapel International", "replaces": ["w514527353", "w615188108", "w615188107", "w615188109", "w514527352"], "drop": ["ob@-1069.4,-2407.3", "ob@-1052.3,-2451.2", "ob@-1041.5,-2486.0", "ob@-1033.2,-2527.5", "ob@-1028.6,-2569.0"], "nowalls": [[30, -60, 92, 86], [86, -110, 104, -60], [86, -148, 109, -110], [-22, -100, 8, -40]], "grounds": [[-48, -115, 90, 56], [55, -149, 110, 84]]},
    # the Kingdom Hall of Jehovah's Witnesses at Lapaz, Nii Okaiman West Main Rd (Kobina's link, 22 Oct 2026); its forecourt is open, its own wall on Anorhuma Street
    "jw-lapaz": {"site": "jw-lapaz", "name": "Kingdom Hall of Jehovah's Witnesses, Lapaz", "replaces": ["w1232068400"], "nowalls": [[-17.0, -10.0, -5.7, 1.9], [-13.6, -1.0, -2.4, 10.8], [-9.1, -12.5, 0.8, -1.0], [-5.7, -3.5, 4.2, 7.8], [-2.6, -15.0, 7.4, -3.5], [0.8, -6.0, 10.7, 5.4], [-10.2, 8.8, -3.4, 14.6]], "grounds": [[-16.8, -15.7, 10.3, 9.4]]},
    # the Okaiman Kingdom Hall of Jehovah's Witnesses, Esi Ahoofe Link (Kobina's link, 22 Oct 2026), in its 2026 cream; not in OSM, Open Buildings has it; its own fence, gates and walls
    "jw-okaiman": {"site": "jw-okaiman", "name": "Okaiman Kingdom Hall of Jehovah's Witnesses", "replaces": [], "drop": ["ob@-4497.7,789.4"], "nowalls": [[-20.1, -14.4, -8.4, -2.1], [-23.8, -5.3, -12.1, 7.0], [-12.1, -11.2, -1.0, 0.9], [-15.8, -2.1, -4.7, 10.0], [-4.7, -8.2, 6.4, 3.9], [-8.4, 0.9, 2.7, 13.0], [2.7, -5.2, 14.8, 7.3], [-1.0, 3.9, 11.1, 16.4]], "grounds": [[-24.1, -13.6, 14.0, 18.4]], "extent": 20},
    # (22 Oct 2026, batch 2) the hotel and The Galleria; its specs in ministries.ts went
    "kempinski": {"site": "kempinski", "name": "Kempinski Hotel Gold Coast City", "replaces": ["w601291993", "w601291983", "w601291991"], "nowalls": [[-80, -36, 62, 88], [-28, -97, 80, -36]], "grounds": [[-62, -29, -8, -2]]},
    # (22 Oct 2026, batch 2) the Anglican cathedral and its tower; its specs in cbd.ts went
    "holy-trinity": {"site": "holy-trinity", "name": "Holy Trinity Cathedral", "replaces": ["w546664046", "p775888068", "p1443189771"], "nowalls": [[-18.2, -21.0, -2.2, -7.7], [-31.3, -11.8, -15.3, 1.4], [-15.3, -16.9, 1.3, -2.8], [-28.4, -7.7, -11.9, 6.3], [-15.1, -12.6, 7.8, 7.7], [-9.4, -4.4, 13.5, 15.9], [-3.7, 3.8, 20.4, 25.7]], "grounds": [[-22.3, -14.7, -11.2, -4.9], [-31.3, -9.0, -19.4, 1.4], [-19.4, -10.6, -8.3, -0.8], [-28.4, -4.9, -16.5, 5.5], [-15.4, -6.6, 1.0, 11.5], [-6.2, 6.5, 9.6, 23.8]]},
    # (22 Oct 2026, batch 2) the bent slab, the balcony drum and the podium; its spec in independenceAve.ts went
    "movenpick": {"site": "movenpick", "name": "Movenpick Ambassador Hotel", "replaces": ["w169866119", "w175996663"], "nowalls": [[-80, -110, 70, 72]]},
    # (22 Oct 2026, batch 2) the old terminals, the landside block and pavilion, the old tower, the arrivals shed
    "kotoka-t1t2": {"site": "kotoka-t1t2", "name": "Kotoka International Airport Terminals 1 and 2", "replaces": ["w369427338", "w369427336", "w369427337", "w579949088", "w493875244", "w1218836852", "w1218836853", "w579948584"], "drop": ["ob@5346.4,-303.6", "ob@5379.1,-250.3"], "nowalls": [[-110.6, -177.7, 13.6, -37.5], [-65.7, -70.8, 50.4, 50.1], [-125.1, -39.1, -56.3, 30.8], [-2.0, 19.6, 71.5, 115.0], [-45.7, -194.7, 18.8, -153.1], [30.9, -16.0, 87.5, 13.9], [-87.6, -202.1, -40.7, -157.3]], "grounds": [[-108.9, -153.0, -13.3, 27.6], [-123.1, -34.8, -61.1, 27.6], [5.3, 46.8, 36.7, 112.4]]},
    # (22 Oct 2026, batch 2) the ziggurat on its raised terrace; its spec in ministries.ts went
    "aicc": {"site": "aicc", "name": "Accra International Conference Centre", "replaces": ["w25414035"], "drop": ["ob@2960.0,-6112.3", "ob@2990.0,-6213.4", "ob@2942.5,-6215.1"], "nowalls": [[0, -100, 14, -80], [-23, -80, 32, -60], [-45, -60, 50, -40], [-67, -40, 68, -20], [-87, -20, 86, 0], [-86, 0, 100, 20], [-68, 20, 97, 40], [-50, 40, 75, 60], [-32, 60, 52, 80], [-14, 80, 30, 100], [4, 100, 8, 120]], "grounds": [[-76, -75, 96, 97]]},
    # (22 Oct 2026, batch 2) the main building, chalets, pool, village and grounds; the gate is la-palm-gate; its spec in laLabadi.ts went
    "la-palm": {"site": "la-palm", "name": "La-Palm Royal Beach Hotel", "replaces": ["w175996170", "w175996162", "w175996158", "w175996160", "w175996168", "w175996177", "w1143170187", "w175996164", "w175996182", "w175996166", "w1143170188", "w175996183", "w175996179", "w527598419", "w527598420", "w527598421", "w527598422"], "drop": ["ob@8531.2,-5359.2", "ob@8549.1,-5360.5", "ob@8542.5,-5373.9", "ob@8569.7,-5359.8", "ob@8544.9,-5346.0", "ob@8584.9,-5292.3", "ob@8567.6,-5291.5", "ob@8594.4,-5366.8", "ob@8698.9,-5204.7", "ob@8688.8,-5195.3", "ob@8677.8,-5183.3"], "nowalls": [[-270, -203, -228, -156], [-244, -203, -109, -136], [-125, -152, -6, -110], [-22, -126, 87, -75], [71, -91, 173, -48], [157, -64, 213, -20]], "grounds": [[-273, -196, 296, 135]]},
    # (22 Oct 2026, batch 2) the auditorium, its extension and blocks, the Body Temple and the courts (site radius 220 m for the Body Temple)
    "icgc-christ-temple": {"site": "icgc-christ-temple", "name": "ICGC Christ Temple", "replaces": ["w251497742", "w1065884718", "w1003273598", "w881017870", "w887586974", "w879762031"], "nowalls": [[-104, -129, -60, 42], [-60, -129, 50, 58]], "grounds": [[-104, -129, 50, 58], [-8, 139, 62, 205]]},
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
        # grounds the model lays out beyond its buildings (a forecourt, lawns): in its bounds, so nothing is planted there
        for g in m.get("grounds", []):
            extent = shapely.union_all([extent, shapely.box(*g)])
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
        # the hedges the script lays out (blender/landmarks/*.py A.write_hedges): the game's own, with the editor's
        hf = ROOT / "blender/sites" / f"{mid}-hedges.json"
        hedges = json.loads(hf.read_text()) if hf.exists() else []
        entries.append({"id": mid, "name": m["name"], "file": f"landmarks/{mid}.glb", "anchor": [ax, ay],
                        "bounds": [round(ax + minx - 20), round(ay + miny - 20), round(ax + maxx + 20), round(ay + maxy + 20)],
                        "replace": sorted(replace), **({"ground": m["ground"]} if "ground" in m else {}),
                        **({"low": f"landmarks/{mid}-low.glb"} if m.get("low") else {}),
                        # its collision for the game (blender/lib/accra.py col_* objects), when the script made one
                        # (or its plain low version, `"col": "low"`: the cuttings' have solid parapets)
                        **({"col": f"landmarks/{mid}-col.glb"} if (ROOT / f"public/data/v1/landmarks/{mid}-col.glb").exists()
                           else {"col": f"landmarks/{mid}-low.glb"} if m.get("col") == "low" and m.get("low") else {}),
                        **({"noWalls": [[ax + r[0], ay + r[1], ax + r[2], ay + r[3]] for r in m["nowalls"]]} if "nowalls" in m else {}),
                        # where the ground is open under it: triangles (blender/sites/<pit>.json, metres from the anchor)
                        **({"pit": [round(c + (ax, ay)[k % 2], 2) for k, c in enumerate(json.loads((ROOT / "blender/sites" / f"{m['pit']}.json").read_text()))]} if "pit" in m else {}),
                        **({"hedges": hedges} if hedges else {})})
        print(f"{mid}: replaces {len(replace)} shipped footprints")
    out = ROOT / "src/hero/landmarks.gen.ts"
    out.write_text("// Generated by tools/hero/landmark_registry.py: hand-built landmark models (blender/landmarks/*.py) and the shipped\n"
                   "// footprints each replaces. Do not edit by hand.\n"
                   "import type { HedgeLine } from '../data/worldEdits';\n\n"
                   "export interface LandmarkEntry {\n"
                   "  id: string; name: string; file: string; anchor: [number, number]; bounds: [number, number, number, number]; replace: string[];\n"
                   "  /** where the model's ground level is sampled, metres from the anchor (default the anchor) */\n"
                   "  ground?: [number, number];\n"
                   "  /** world rectangles [x0, y0, x1, y1] where generated compound walls are left out (open forecourts) */\n"
                   "  noWalls?: [number, number, number, number][];\n"
                   "  /** a low-poly version drawn on Low and Medium: a place missing from the building data */\n"
                   "  low?: string;\n"
                   "  /** its hedges, drawn by the game's hedges with the editor's (src/render/lines.ts linesFor) */\n"
                   "  hedges?: HedgeLine[];\n"
                   "  /** its collision for the game (blender/lib/accra.py col_*, or its low version: decks driven on, piers and parapets\n"
                   "   *  solid; src/gen/collide.ts landmarkSolids) */\n"
                   "  col?: string;\n"
                   "  /** the ground is open under it (a floor lower than the terrain): triangles, x and y a corner, cut out of the ground's\n"
                   "   *  collision (src/workers/gen.worker.ts); what is drawn there marks its own pixels (src/mall/city.ts) */\n"
                   "  pit?: number[];\n"
                   "}\n\n"
                   f"export const LANDMARKS: LandmarkEntry[] = {json.dumps(entries, indent=2)};\n")
    print(f"wrote {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
