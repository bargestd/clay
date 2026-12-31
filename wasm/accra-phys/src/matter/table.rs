//! The materials: what each weighs, how it grips and bounces, what it takes to dent, crack and break it, how it goes
//! and which recordings it makes (docs/research/physics-properties, decisions 1 to 4, 8, 10, 11). One row a material;
//! a child gives only what differs from its parent (`N`: as the parent). The measured numbers and their sources are in
//! docs/research/physics-properties/materials-measured.json; the two energies are ours, set so that the things people
//! know break as they do (tests in mod.rs) and lie near strength squared over twice the stiffness.
use std::f32::consts::PI;

/// what can be set, in this order, on a material, a model's part or one copy's part (NaN: not set here)
pub mod f {
    pub const DENSITY: usize = 0; // kg/m3
    pub const DRY: usize = 1; // grip, dry and wet (against itself; a pair's is the geometric mean of the two)
    pub const WET: usize = 2;
    pub const BOUNCE: usize = 3; // 0 .. 1
    pub const YIELD: usize = 4; // MPa, what a dent's depth comes from
    pub const GIVES: usize = 5; // kJ a cubic metre of it takes before it dents or cracks
    pub const BREAKS: usize = 6; // kJ a cubic metre of it takes before it breaks
    pub const WAY: usize = 7; // how it goes: WAY_*
    pub const HARD: usize = 8; // 0 foam .. 1 steel: which recording, and whose bounce wins
    pub const SOUND: usize = 9; // a sound set (SETS)
    pub const PITCH: usize = 10;
    pub const LOUD: usize = 11;
    pub const THICK: usize = 12; // mm of sheet or shell; 0 solid
    // (an object's own from here on)
    pub const TOUGH: usize = 13; // times both energies: weak 0.4, normal 1, tough 3, never 1e9
    pub const KG: usize = 14; // the weight typed over
    pub const HOLD: usize = 15; // how it is held: HOLD_*
    pub const HOLD_J: usize = 16; // J that knock it off what holds it
    pub const MOVER: usize = 17; // what moves it: MOVE_*
    pub const BACK: usize = 18; // 1 it comes back once the player has left
    pub const MAT: usize = 19; // another material than the part was made with (a row of MATS)
    pub const N: usize = 20;
}
/// the fields a material has
pub const MAT_F: usize = 13;

pub const HOLDS: f32 = 0.0;
pub const DENTS: f32 = 1.0;
pub const CRACKS: f32 = 2.0;
pub const CRUMBLES: f32 = 3.0;
pub const SHATTERS: f32 = 4.0;
pub const SPLINTERS: f32 = 5.0;
pub const TEARS: f32 = 6.0;
pub const SQUASHES: f32 = 7.0;
pub const BURSTS: f32 = 8.0;
/// all at once into small dice (toughened glass)
pub const DICES: f32 = 9.0;
/// one tear, its shell whole, and what was in it runs out (a tank, a jerrycan)
pub const SPLITS: f32 = 10.0;
/// cracks all over and hangs together in a dish (a windscreen)
pub const SAGS: f32 = 11.0;

/// nothing to bump into, fixed for good, fixed until hit hard, loose
pub const HOLD_GHOST: f32 = 0.0;
pub const HOLD_FIXED: f32 = 1.0;
pub const HOLD_UNTIL: f32 = 2.0;
pub const HOLD_LOOSE: f32 = 3.0;
/// welded to the thing's other welded parts: they bend as one and never come apart
pub const HOLD_WELD: f32 = 4.0;
/// a post in the ground: struck past a twelfth of its J it leans at its foot, as far as the blow pays for (its J lays it flat), and stays so
pub const HOLD_ROOT: f32 = 5.0;
/// on hinges, latched: past its J the latch goes and it swings, at the side nearest the part it is on
pub const HOLD_HINGE: f32 = 6.0;
/// nailed into a frame that leans over, whole, before a vehicle breaks it
pub const HOLD_NAIL: f32 = 7.0;

/// solid, sheet that dents, cloth, soft, loose ground, liquid, creature, vehicle
pub const MOVE_SHEET: f32 = 1.0;
pub const MOVE_CLOTH: f32 = 2.0;
pub const MOVE_SOFT: f32 = 3.0;
pub const MOVE_LOOSE: f32 = 4.0;
pub const MOVE_LIQUID: f32 = 5.0;

const N: f32 = f32::NAN;

/// what a thing is heard by: the game's one-shots from SOUND0 on, one a set, each with its softer and its harder
/// recordings (tools/sound/bank.py SHOT_KITS says which clips); `needs`: what is still to be recorded, where the clips
/// played are only a stand-in
pub struct Set { pub id: &'static str, pub name: &'static str, pub needs: &'static str }
const fn set(id: &'static str, name: &'static str, needs: &'static str) -> Set { Set { id, name, needs } }
/// (wasm/accra-audio layout.rs SH_MATTER)
pub const SOUND0: u32 = 24;
pub const SETS: [Set; 21] = [
    set("none", "Silent", ""),
    set("masonry", "Block and concrete", "a block dropped on concrete, a block breaking"),
    set("stone", "Stone and kerb", "stone on stone"),
    set("ceramic", "Tile and clay", "a floor tile and a clay pot breaking"),
    set("sheet", "Roofing and thin sheet", "a roofing sheet struck and dropped"),
    set("steel", "Heavy steel", ""),
    set("container", "Container wall", "a container's side struck"),
    set("wood", "Timber", "a plank dropped flat"),
    set("board", "Plywood and boards", "plywood breaking"),
    set("glass", "Glass", "a tap on a pane that holds"),
    set("plastic", "Plastic", "a plastic chair dropped, a jerrycan, a polytank"),
    set("rubber", "Rubber and tyres", "a tyre dropped"),
    set("cloth", "Cloth and foam", "cloth pulled tight and torn"),
    set("card", "Card and paper", "a carton crushed"),
    set("produce", "Yam, plantain, fruit", "a tomato and a yam dropped"),
    set("flesh", "Flesh", ""),
    set("ground", "Earth and gravel", "gravel and laterite underfoot"),
    set("sand", "Sand and mud", "a thing landing in sand"),
    set("leaves", "Leaves and thatch", ""),
    set("water", "Water", ""),
    set("vehicle", "Car body", "a car door and a wing struck by hand"),
];
/// what each set's clips were recorded from, kg (a thing heavier than that is played lower), and how much higher to play them
pub const RECORDED: [(f32, f32); 21] = [
    (3.0, 1.0), (15.0, 1.0), (15.0, 1.3), (3.0, 0.8), (6.0, 1.0), (20.0, 1.0), (1300.0, 1.0), (5.0, 1.0), (5.0, 1.0), (3.0, 1.0), (4.0, 1.0),
    (12.0, 0.9), (3.0, 1.0), (1.0, 1.0), (1.0, 1.1), (75.0, 1.0), (60.0, 0.9), (60.0, 0.8), (3.0, 1.0), (3.0, 1.0), (1300.0, 1.0),
];
/// the sets something is asked of by name
pub mod heard {
    pub const MASONRY: usize = 1;
    pub const CERAMIC: usize = 3;
    pub const SHEET: usize = 4;
    pub const STEEL: usize = 5;
    pub const CONTAINER: usize = 6;
    pub const GLASS: usize = 9;
    pub const PLASTIC: usize = 10;
    pub const FULL: usize = 11;
    pub const FLESH: usize = 15;
    pub const GROUND: usize = 16;
    pub const SAND: usize = 17;
    pub const WATER: usize = 19;
    pub const VEHICLE: usize = 20;
}

pub struct Mat { pub id: &'static str, pub name: &'static str, pub parent: &'static str, pub group: &'static str, pub v: [f32; MAT_F], pub mover: f32, pub look: u8, pub hue: u32 }
#[allow(clippy::too_many_arguments)]
const fn m(id: &'static str, name: &'static str, parent: &'static str, group: &'static str, mover: f32, look: u8, hue: u32, v: [f32; MAT_F]) -> Mat {
    Mat { id, name, parent, group, v, mover, look, hue }
}

// what the pictures draw it as (src/matter/look.ts LOOK)
pub const L_MASONRY: u8 = 0;
pub const L_STONE: u8 = 1;
pub const L_METAL: u8 = 2;
pub const L_PAINT: u8 = 3;
pub const L_WOOD: u8 = 4;
pub const L_GLASS: u8 = 5;
pub const L_PLASTIC: u8 = 6;
pub const L_RUBBER: u8 = 7;
pub const L_CLOTH: u8 = 8;
pub const L_CERAMIC: u8 = 9;
pub const L_EARTH: u8 = 10;
pub const L_CARD: u8 = 11;
pub const L_FRUIT: u8 = 12;
pub const L_WATER: u8 = 13;
pub const L_GRASS: u8 = 14;
pub const L_THATCH: u8 = 15;
pub const L_ALLOY: u8 = 16; // metal that never rusts

const W: &str = "Walls and structures";
const R: &str = "Roofs and sheet";
const T: &str = "Timber";
const M: &str = "Metal";
const G: &str = "Glass and plastic";
const O: &str = "Goods and living";
const E: &str = "Ground";
const Q: &str = "Liquids";

/// row 0 is "nothing said"; the first row of each family is its parent. A number in the world's colliders is a row's
/// place here, so rows are only ever added at the end
pub const MATS: [Mat; 58] = [
    //                                                                             density dry   wet   bounce yield  gives  breaks way       hard  sound pitch loud thick
    m("unset", "Not set", "", "", 0.0, 0, 0xff00ff,                               [2000.0, 0.65, 0.5,  0.2,  20.0,  8.0,   21.0,  CRUMBLES,  0.6,  0.0,  1.0,  1.0, 0.0]),
    m("masonry", "Masonry", "", W, 0.0, L_MASONRY, 0xa9a399,                      [2000.0, 0.65, 0.55, 0.15, 12.0,  8.0,   21.0,  CRUMBLES,  0.72, 1.0,  1.0,  1.0, 0.0]),
    m("sandcrete", "Sandcrete block", "masonry", W, 0.0, L_MASONRY, 0xa8a296,     [N,      N,    N,    N,    N,     N,     N,     N,         N,    N,    N,    N,   N]),
    m("concrete", "Reinforced concrete", "masonry", W, 0.0, L_MASONRY, 0xb3b0a9,  [2320.0, 0.72, 0.6,  N,    30.0,  60.0,  400.0, CRACKS,    0.86, N,    0.92, N,   N]),
    m("render", "Cement render", "masonry", W, 0.0, L_MASONRY, 0xd9d0bd,          [2268.0, N,    N,    N,    N,     6.0,   18.0,  N,         N,    N,    N,    N,   N]),
    m("earth_wall", "Earth wall", "masonry", W, 0.0, L_EARTH, 0x9c6a45,           [1600.0, N,    0.45, 0.08, 1.35,  4.0,   12.0,  N,         0.5,  16.0, N,    0.7, N]),
    m("brick", "Burnt brick", "masonry", W, 0.0, L_MASONRY, 0x9a4f35,             [1600.0, N,    N,    N,    7.0,   15.0,  45.0,  CRACKS,    0.78, N,    1.1,  N,   N]),
    m("granite", "Granite", "masonry", W, 0.0, L_STONE, 0x8d8a88,                 [2700.0, N,    N,    0.3,  130.0, 120.0, 500.0, CRACKS,    0.95, 2.0,  1.1,  N,   N]),
    m("kerb", "Kerbstone", "concrete", W, 0.0, L_MASONRY, 0xb8b5ad,               [2300.0, N,    N,    N,    N,     30.0,  150.0, N,         N,    2.0,  1.0,  N,   N]),
    m("ceramic", "Floor tile", "", W, 0.0, L_CERAMIC, 0xe6ddc9,                   [2258.0, 0.55, 0.3,  0.2,  53.0,  2.0,   6.0,   SHATTERS,  0.93, 3.0,  1.0,  0.8, 10.0]),
    m("terrazzo", "Terrazzo", "ceramic", W, 0.0, L_STONE, 0xc9c1b2,               [2500.0, 0.6,  0.35, N,    8.0,   10.0,  40.0,  CRACKS,    N,    2.0,  0.9,  1.0, 0.0]),
    m("clay", "Clay pot", "ceramic", O, 0.0, L_CERAMIC, 0xa85a35,                 [1900.0, 0.6,  0.5,  0.15, 2.8,   3.0,   9.0,   N,         0.85, N,    0.85, N,   9.0]),
    m("roofing", "Roofing sheet (aluzinc)", "steel", R, MOVE_SHEET, L_METAL, 0xb9bec2, [N, N,   0.35, 0.1,  550.0, N,     4000.0, DENTS,    0.9,  4.0,  1.0,  1.0, 0.4]),
    m("aluminium_sheet", "Aluminium sheet", "aluminium", R, MOVE_SHEET, L_ALLOY, 0xc9ccce, [N, N, 0.35, 0.1, N,    N,     2500.0, DENTS,    0.85, 4.0,  1.15, 0.9, 0.5]),
    m("fibre_cement", "Asbestos cement sheet", "ceramic", R, 0.0, L_MASONRY, 0xa7a7a0, [1491.0, 0.6, 0.5, 0.1, 22.0, 3.0,   9.0,   CRACKS,    0.8,  3.0,  0.8,  N,   6.0]),
    m("roof_tile", "Clay roof tile", "ceramic", R, 0.0, L_CERAMIC, 0x9c4a30,      [2000.0, N,    N,    N,    2.8,   2.5,   7.0,   N,         0.85, N,    1.0,  N,   12.0]),
    m("thatch", "Thatch", "cloth", R, 0.0, L_THATCH, 0x8f7a4d,                    [75.0,   0.8,  0.7,  0.02, 0.1,   5.0,   20.0,  TEARS,     0.1,  18.0, 1.0,  0.8, 0.0]),
    m("wood", "Wawa (soft wood)", "", T, 0.0, L_WOOD, 0xc9a877,                   [380.0,  0.62, 0.3,  0.35, 59.8,  60.0,  150.0, SPLINTERS, 0.45, 7.0,  1.1,  0.9, 0.0]),
    m("odum", "Odum (hardwood)", "wood", T, 0.0, L_WOOD, 0x7b4f2a,                [660.0,  N,    N,    N,    97.0,  150.0, 400.0, N,         0.55, N,    0.9,  1.0, N]),
    m("plywood", "Plywood", "wood", T, 0.0, L_WOOD, 0xb98f5b,                     [500.0,  N,    N,    0.25, 38.5,  100.0, 250.0, N,         0.45, 8.0,  1.0,  N,   12.0]),
    m("bamboo", "Bamboo", "wood", T, 0.0, L_WOOD, 0xb3a05a,                       [675.0,  N,    N,    0.4,  122.0, 120.0, 300.0, N,         0.5,  N,    1.3,  0.9, N]),
    m("trunk", "Tree trunk", "wood", T, 0.0, L_WOOD, 0x5d4a35,                    [850.0,  N,    N,    0.2,  60.0,  150.0, 400.0, N,         0.4,  N,    0.7,  N,   N]),
    m("palm", "Palm trunk", "trunk", T, 0.0, L_WOOD, 0x7a6a52,                    [970.0,  N,    N,    N,    N,     N,     N,     N,         0.35, N,    N,    N,   N]),
    m("steel", "Mild steel", "", M, 0.0, L_METAL, 0x8a8f93,                       [7820.0, 0.57, 0.45, 0.3,  250.0, N0,    20000.0, DENTS,   1.0,  5.0,  1.0,  1.0, 0.0]),
    m("container", "Container steel", "steel", M, MOVE_SHEET, L_PAINT, 0x2f5f86,  [N,      N,    N,    0.15, 340.0, N,     17000.0, N,       N,    6.0,  1.0,  N,   1.6]),
    m("kiosk_sheet", "Kiosk sheet", "steel", M, MOVE_SHEET, L_PAINT, 0x2e7a55,    [N,      N,    N,    0.12, N,     N,     8000.0, N,        0.95, 4.0,  0.85, N,   0.8]),
    m("gate_steel", "Gate steel", "steel", M, MOVE_SHEET, L_PAINT, 0x23272b,      [N,      N,    N,    0.15, N,     N,     12000.0, N,       N,    5.0,  1.0,  N,   1.5]),
    m("pole_steel", "Galvanised pole", "steel", M, 0.0, L_METAL, 0x9aa0a3,        [N,      N,    N,    N,    N,     N,     N,     N,         N,    5.0,  0.9,  N,   4.0]),
    m("iron", "Cast iron", "steel", M, 0.0, L_METAL, 0x4a4643,                    [7200.0, N,    N,    0.2,  200.0, 40.0,  150.0, CRACKS,    N,    5.0,  0.8,  N,   N]),
    m("aluminium", "Aluminium", "steel", M, 0.0, L_ALLOY, 0xb9bdc0,               [2800.0, 0.61, N,    0.3,  110.0, N,     3000.0, N,        0.85, 4.0,  1.2,  0.9, N]),
    m("chain_link", "Chain-link", "steel", M, MOVE_SHEET, L_METAL, 0xa3a7a8,      [N,      N,    N,    0.05, N,     N,     3000.0, TEARS,    0.7,  4.0,  1.3,  0.7, 0.3]),
    m("glass", "Window glass", "", G, 0.0, L_GLASS, 0xbfe0dc,                     [2520.0, 0.6,  0.35, 0.3,  41.0,  5.0,   8.0,   SHATTERS,  0.95, 9.0,  1.0,  1.0, 4.0]),
    m("tempered", "Toughened glass", "glass", G, 0.0, L_GLASS, 0xb5d8d6,          [N,      N,    N,    N,    69.0,  55.0,  60.0,  DICES,         N,    N,    1.1,  N,   5.0]),
    m("laminated", "Windscreen", "glass", G, 0.0, L_GLASS, 0xb9d9d2,              [N,      N,    N,    0.1,  N,     0.4,   300.0, SAGS,    N,    N,    0.85, 0.8, 6.0]),
    m("bottle", "Bottle glass", "glass", G, 0.0, L_GLASS, 0x4f7a3a,               [N,      N,    N,    0.35, N,     12.0,  28.0,  N,         N,    N,    1.25, 0.8, 3.0]),
    m("plastic", "Moulded plastic (chair)", "", G, 0.0, L_PLASTIC, 0xe8e6e0,      [912.0,  0.35, 0.25, 0.45, 32.0,  30.0,  100.0, CRACKS,    0.4,  10.0, 1.2,  0.8, 3.0]),
    m("jerrycan", "Jerrycan", "plastic", G, 0.0, L_PLASTIC, 0xe2b93b,             [950.0,  N,    N,    0.4,  38.0,  150.0, 400.0, SPLITS,    N,    N,    1.0,  N,   2.0]),
    m("polytank", "Polytank", "plastic", G, 0.0, L_PLASTIC, 0x1f2224,             [938.0,  N,    N,    0.25, 20.0,  60.0,  220.0, SPLITS,    0.35, N,    0.55, 1.0, 7.0]),
    m("pet", "Plastic bottle", "plastic", G, 0.0, L_PLASTIC, 0xcfe6ee,            [1380.0, 0.3,  N,    0.4,  65.0,  600.0, 2000.0, BURSTS,   0.35, N,    1.6,  0.5, 0.35]),
    m("rubber", "Rubber", "", G, 0.0, L_RUBBER, 0x2a2a2b,                         [1150.0, 0.85, 0.6,  0.7,  16.0,  2000.0, 9000.0, SQUASHES, 0.12, 11.0, 1.0,  0.9, 0.0]),
    m("tyre", "Tyre", "rubber", G, 0.0, L_RUBBER, 0x232324,                       [N,      0.9,  0.62, 0.65, N,     N,     N,     N,         N,    N,    0.8,  N,   14.0]),
    m("foam", "Foam", "cloth", G, MOVE_SOFT, L_CLOTH, 0xe7dcae,                   [30.0,   0.7,  0.6,  0.15, 0.22,  500.0, 3000.0, SQUASHES,  0.03, N,    0.8,  0.4, 0.0]),
    m("cloth", "Cloth and tarpaulin", "", O, MOVE_CLOTH, L_CLOTH, 0x2f63a8,       [700.0,  0.55, 0.5,  0.02, 20.0,  500.0, 2000.0, TEARS,    0.05, 12.0, 1.0,  0.6, 0.6]),
    m("sack", "Sack of rice", "cloth", O, MOVE_SOFT, L_CLOTH, 0xe4ddcb,           [800.0,  0.6,  N,    0.02, N,     50.0,  400.0, TEARS,     0.2,  N,    0.7,  1.0, 0.0]),
    m("card", "Cardboard", "", O, 0.0, L_CARD, 0xb48a5c,                          [140.0,  0.6,  0.45, 0.08, 1.0,   3.0,   60.0,  SQUASHES,  0.12, 13.0, 1.0,  0.6, 5.0]),
    m("produce", "Yam", "", O, 0.0, L_FRUIT, 0x6b4a31,                            [1050.0, 0.5,  0.35, 0.15, 1.0,   3.0,   15.0,  CRACKS,    0.25, 14.0, 1.0,  0.7, 0.0]),
    m("tomato", "Tomato", "produce", O, 0.0, L_FRUIT, 0xc8341f,                   [990.0,  N,    N,    0.05, 0.1,   1.0,   3.0,   BURSTS,    0.08, N,    1.4,  0.5, N]),
    m("coconut", "Coconut", "produce", O, 0.0, L_FRUIT, 0x6f5232,                 [650.0,  N,    N,    0.25, 48.0,  8.0,   22.0,  N,         0.5,  7.0,  0.9,  0.9, N]),
    m("flesh", "Flesh and bone", "", O, 0.0, L_FRUIT, 0x8a5a44,                   [1059.0, 0.6,  0.5,  0.05, 1.0,   1e9,   1e9,   HOLDS,     0.15, 15.0, 1.0,  1.0, 0.0]),
    m("ground", "Laterite (red earth)", "", E, MOVE_LOOSE, L_EARTH, 0x9b5230,     [1600.0, 0.65, 0.42, 0.08, 1.0,   1e9,   1e9,   HOLDS,     0.4,  16.0, 1.0,  0.8, 0.0]),
    m("asphalt", "Asphalt", "ground", E, 0.0, L_STONE, 0x4b4a49,                  [2360.0, 0.78, 0.55, 0.35, N,     N,     N,     N,         0.85, 1.0,  1.1,  1.0, N]),
    m("gravel", "Gravel", "ground", E, MOVE_LOOSE, L_STONE, 0x98907f,             [1680.0, 0.55, 0.5,  0.05, N,     N,     N,     N,         0.5,  N,    1.2,  N,   N]),
    m("sand", "Sand", "ground", E, MOVE_LOOSE, L_EARTH, 0xd3b98a,                 [1555.0, 0.7,  0.75, 0.01, N,     N,     N,     N,         0.05, 17.0, N,    0.6, N]),
    m("mud", "Mud", "ground", E, MOVE_LOOSE, L_EARTH, 0x5a3d28,                   [1730.0, 0.4,  0.25, 0.01, N,     N,     N,     N,         0.04, 17.0, 0.8,  0.6, N]),
    m("grass", "Grass", "ground", E, MOVE_LOOSE, L_GRASS, 0x5d7a34,               [1280.0, 0.5,  0.32, 0.06, N,     N,     N,     N,         0.15, 17.0, 1.0,  0.5, N]),
    m("water", "Fresh water", "", Q, MOVE_LIQUID, L_WATER, 0x6fa3a8,              [1000.0, 0.45, 0.45, 0.0,  0.0,   1e9,   1e9,   HOLDS,     0.0,  19.0, 1.0,  1.0, 0.0]),
    m("palm_oil", "Palm oil", "water", Q, MOVE_LIQUID, L_WATER, 0xc4571a,         [914.0,  0.1,  0.1,  N,    N,     N,     N,     N,         N,    N,    0.9,  N,   N]),
    // (what a vehicle strikes with: it crunches; it does not ring as an empty container does)
    m("car_body", "Car body", "container", M, MOVE_SHEET, L_PAINT, 0x9aa3a8,      [N,      N,    N,    N,    N,     N,     N,     N,         N,    20.0, 1.0,  0.85, 0.8]),
];
/// (steel gives by its dent's own sum, not by its volume: mod.rs dent_depth)
const N0: f32 = 0.0;

pub fn by_id(id: &str) -> usize { MATS.iter().position(|m| m.id == id).unwrap_or(0) }

/// Pairs whose grip the mean of the two gets wrong: dry, wet (docs/research/physics-properties 04: the tyre table and the
/// Engineering ToolBox)
pub const PAIRS: [(&str, &str, f32, f32); 16] = [
    ("tyre", "asphalt", 0.85, 0.6), ("tyre", "concrete", 0.85, 0.62), ("tyre", "ground", 0.65, 0.42), ("tyre", "gravel", 0.55, 0.5),
    ("tyre", "grass", 0.42, 0.25), ("tyre", "sand", 0.55, 0.6), ("tyre", "mud", 0.4, 0.22), ("tyre", "ceramic", 0.7, 0.2),
    ("steel", "steel", 0.57, 0.3), ("wood", "wood", 0.5, 0.35), ("glass", "glass", 0.9, 0.3), ("plastic", "ceramic", 0.25, 0.12),
    ("steel", "ceramic", 0.35, 0.18), ("rubber", "ceramic", 0.7, 0.25), ("cloth", "wood", 0.4, 0.35), ("steel", "asphalt", 0.45, 0.4),
];

/// a cylinder's volume by its radii at the foot and the top, or the shell's `t` thick with its two ends
pub fn round_volume(r0: f32, r1: f32, h: f32, t: f32) -> f32 {
    let of = |a: f32, b: f32, h: f32| PI * h / 3.0 * (a * a + a * b + b * b);
    if t <= 0.0 { of(r0, r1, h) } else { (of(r0, r1, h) - of((r0 - t).max(0.0), (r1 - t).max(0.0), (h - 2.0 * t).max(0.0))).max(0.0) }
}
