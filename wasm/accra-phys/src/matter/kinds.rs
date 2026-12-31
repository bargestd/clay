//! The things of the playground, as parts: what each part is made of, its shape, where it sits, what holds it and what it
//! rests on (docs/research/physics-properties, decision 5: settings per part). The game's own models will say the same of
//! themselves when this is wired in: a list of parts beside the model, nothing else.
//!
//! Axes: x along, y up, z across; a thing stands on y = 0. A part's shape: half extents of a box; a round's radii at the
//! foot and the top and half its height, upright; a ball's radius; a ring's (a tyre's), its axis z; a rough stone's half
//! extents; a cloth's or a soft thing's half extents and how many points across.
use super::table::*;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Shape {
    Cuboid(f32, f32, f32),
    Round(f32, f32, f32),
    Ball(f32),
    Ring(f32, f32),
    Stone(f32, f32, f32),
    /// half its length and depth, points along each, and how: hung by its corners (0) or thrown over what is under it (1)
    Cloth(f32, f32, u8, u8),
    Soft(f32, f32, f32, u8),
}
use Shape::*;

#[derive(Clone, Copy)]
pub struct PartDef {
    pub name: &'static str,
    pub mat: &'static str,
    pub shape: Shape,
    pub at: [f32; 3],
    /// turned about x, then y, then z (degrees)
    pub turn: [f32; 3],
    /// the parts it rests on or is fixed to (a bit each): with half of them gone it comes away too
    pub on: u64,
    pub set: &'static [(usize, f32)],
    /// its colour, where it is not the material's own
    pub hue: u32,
}
pub struct KindDef {
    pub id: &'static str,
    pub name: &'static str,
    pub group: &'static str,
    pub parts: &'static [PartDef],
    /// litres in it, and of what: spilled when it bursts
    pub fill: (&'static str, f32),
    /// what it is here for
    pub say: &'static str,
}

const O: [f32; 3] = [0.0; 3];
const fn p(name: &'static str, mat: &'static str, shape: Shape, at: [f32; 3]) -> PartDef { PartDef { name, mat, shape, at, turn: O, on: 0, set: &[], hue: 0 } }
impl PartDef {
    const fn on(mut self, on: u64) -> Self { self.on = on; self }
    const fn set(mut self, s: &'static [(usize, f32)]) -> Self { self.set = s; self }
    const fn turn(mut self, x: f32, y: f32, z: f32) -> Self { self.turn = [x, y, z]; self }
    const fn hue(mut self, h: u32) -> Self { self.hue = h; self }
}
const fn k(id: &'static str, name: &'static str, group: &'static str, say: &'static str, parts: &'static [PartDef]) -> KindDef { KindDef { id, name, group, parts, fill: ("", 0.0), say } }
impl KindDef { const fn fill(mut self, m: &'static str, l: f32) -> Self { self.fill = (m, l); self } }

/// how it is held: fixed until this many J
macro_rules! until { ($j:expr $(, $f:expr => $v:expr)*) => { &[(f::HOLD, HOLD_UNTIL), (f::HOLD_J, $j) $(, ($f, $v))*] } }
macro_rules! joined { ($j:expr $(, $f:expr => $v:expr)*) => { &[(f::HOLD, HOLD_LOOSE), (f::HOLD_J, $j) $(, ($f, $v))*] } }
/// welded into the thing's shell
macro_rules! weld { ($($f:expr => $v:expr),*) => { &[(f::HOLD, HOLD_WELD) $(, ($f, $v))*] } }
const FIXED: &[(usize, f32)] = &[(f::HOLD, HOLD_FIXED)];
/// a post in the ground, by the J that lay it flat; a latched leaf on hinges; nailed into a frame that leans
macro_rules! root { ($j:expr $(, $f:expr => $v:expr)*) => { &[(f::HOLD, HOLD_ROOT), (f::HOLD_J, $j) $(, ($f, $v))*] } }
macro_rules! hinge { ($j:expr $(, $f:expr => $v:expr)*) => { &[(f::HOLD, HOLD_HINGE), (f::HOLD_J, $j) $(, ($f, $v))*] } }
macro_rules! nail { ($j:expr $(, $f:expr => $v:expr)*) => { &[(f::HOLD, HOLD_NAIL), (f::HOLD_J, $j) $(, ($f, $v))*] } }
/// a frame of hollow section, 2 mm

const BUILD: &str = "Built";
const SHOP: &str = "Shops and kiosks";
const YARD: &str = "Yard and street";
const HOUSE: &str = "Household";
const FOOD: &str = "Food and goods";
const SOFT: &str = "Cloth and soft";

/// a wall of true blocks in stretcher bond, 3.15 m by 1.8 m: eight courses, seven to a course and two halves in every other.
/// Each lies on the one or two under it, and its mortar lets go before it breaks
const COURSES: usize = 8;
const fn blocks() -> [PartDef; 60] {
    let mut o = [p("blocks", "sandcrete", Cuboid(0.225, 0.1125, 0.075), O).set(until!(2000.0, f::TOUGH => 6.5)); 60];
    let (mut r, mut i) = (0, 0);
    while r < COURSES {
        let half = r % 2 == 1;
        let n = if half { 8 } else { 7 };
        let under = if r == 0 { 0 } else { i - if half { 7 } else { 8 } };
        let mut c = 0;
        while c < n {
            let end = half && (c == 0 || c == 7);
            let x = if !half { -1.35 + 0.45 * c as f32 } else if c == 0 { -1.46 } else if c == 7 { 1.46 } else { -1.575 + 0.45 * c as f32 };
            if end { o[i].shape = Cuboid(0.115, 0.1125, 0.075); }
            o[i].at = [x, 0.1125 + 0.225 * r as f32, 0.0];
            if r > 0 {
                o[i].on = if half { (if c > 0 { 1 << (under + c - 1) } else { 0 }) | (if c < 7 { 1 << (under + c) } else { 0 }) } else { 1 << (under + c) | 1 << (under + c + 1) };
            }
            i += 1;
            c += 1;
        }
        r += 1;
    }
    o
}
const WALL: [PartDef; 60] = blocks();
const WELDED: &[(usize, f32)] = &[(f::HOLD, HOLD_WELD)];
const NEVER: &[(usize, f32)] = &[(f::TOUGH, 1e9)];
/// a vehicle to strike with, or to be struck: its body and cabin one shell that crushes, its wheels, and whoever sits on it
pub fn vehicle(r: &Ram) -> Vec<PartDef> {
    let Cuboid(x, y, z) = r.shape else { return vec![] };
    let bike = r.kg < 500.0;
    let mut v = match r.id {
        // (a bonnet a person goes up on, not a wall)
        "saloon" => vec![p("body", r.mat, Cuboid(x, 0.3, z), [0.0, 0.55, 0.0]).set(WELDED).hue(r.hue), p("cabin", r.mat, Cuboid(0.95, 0.28, 0.72), [-0.25, 1.13, 0.0]).set(&[(f::HOLD, HOLD_WELD), (f::KG, 200.0)]).hue(r.hue)],
        "okada" => vec![p("bike", r.mat, Cuboid(x, 0.3, 0.14), [0.0, 0.55, 0.0]).set(WELDED).hue(r.hue), p("rider", "flesh", Cuboid(0.36, 0.45, 0.22), [-0.11, 1.33, 0.0]).set(&[(f::HOLD, HOLD_LOOSE), (f::HOLD_J, 1500.0), (f::KG, 85.0), (f::TOUGH, 1e9)])],
        _ => vec![p("body", r.mat, r.shape, [0.0, r.up, 0.0]).set(WELDED).hue(r.hue)],
    };
    let rad = if bike { 0.3 } else { (r.up - y) * 1.25 };
    for (i, j) in [(-1.0f32, -1.0f32), (-1.0, 1.0), (1.0, -1.0), (1.0, 1.0)] {
        if bike && j < 0.0 { continue; }
        v.push(p("wheel", "tyre", Round(rad, rad, if bike { 0.05 } else { 0.1 }), [i * (x - rad * 1.15), rad, if bike { 0.0 } else { j * (z - 0.08) }]).turn(90.0, 0.0, 0.0).set(NEVER).on(1));
    }
    v
}

pub const KINDS: [KindDef; 46] = [
    k("block_wall", "Block wall", BUILD, "150 mm sandcrete blocks in mortar: a stone chips it, a sledgehammer opens a block in a few blows, a car leaves a hole its own width and the ends standing", &WALL),
    k("block", "Sandcrete block", BUILD, "A solid six-inch block, 30 kg: breaks when dropped from two metres", &[p("block", "sandcrete", Cuboid(0.225, 0.1125, 0.075), [0.0, 0.1125, 0.0])]),
    k("brick", "Burnt brick", BUILD, "Stronger than a block for its size", &[p("brick", "brick", Cuboid(0.1125, 0.0375, 0.05), [0.0, 0.0375, 0.0])]),
    k("kerb", "Kerbstone", BUILD, "Bedded in concrete, 15 cm of it showing: chips, and a car's wheels go up it", &[p("kerbstone", "kerb", Cuboid(0.45, 0.125, 0.0625), [0.0, 0.03, 0.0]).set(until!(14000.0))]),
    k("tile", "Floor tile", BUILD, "Breaks from table height", &[p("tile", "ceramic", Cuboid(0.2, 0.005, 0.2), [0.0, 0.005, 0.0])]),
    k("stone", "Stone", YARD, "Something to throw", &[p("stone", "granite", Stone(0.075, 0.055, 0.065), [0.0, 0.055, 0.0])]),
    k("rock", "Boulder", YARD, "170 kg of granite", &[p("boulder", "granite", Stone(0.32, 0.24, 0.28), [0.0, 0.24, 0.0])]),
    k("window", "Window", BUILD, "4 mm glass in an aluminium frame, in its wall: a stone leaves a hole with points of glass round it, a car takes the lot", &[
        p("sill", "aluminium", Cuboid(0.65, 0.03, 0.04), [0.0, 0.93, 0.0]).set(until!(2500.0, f::THICK => 2.0)).on(0b1000_0000),
        p("head", "aluminium", Cuboid(0.65, 0.03, 0.04), [0.0, 2.07, 0.0]).set(until!(2500.0, f::THICK => 2.0)).on(0b10100),
        p("left jamb", "aluminium", Cuboid(0.03, 0.54, 0.04), [-0.62, 1.5, 0.0]).set(until!(2500.0, f::THICK => 2.0)).on(0b1),
        p("mullion", "aluminium", Cuboid(0.02, 0.54, 0.03), [0.0, 1.5, 0.0]).set(until!(900.0, f::THICK => 2.0)).on(0b11),
        p("right jamb", "aluminium", Cuboid(0.03, 0.54, 0.04), [0.62, 1.5, 0.0]).set(until!(2500.0, f::THICK => 2.0)).on(0b1),
        p("left pane", "glass", Cuboid(0.284, 0.54, 0.002), [-0.305, 1.5, 0.0]).set(until!(400.0)).on(0b1),
        p("right pane", "glass", Cuboid(0.284, 0.54, 0.002), [0.305, 1.5, 0.0]).set(until!(400.0)).on(0b1),
        p("wall under", "sandcrete", Cuboid(0.65, 0.45, 0.075), [0.0, 0.45, 0.0]).set(until!(9000.0, f::TOUGH => 3.0)),
    ]),
    k("shop_glass", "Shop front", SHOP, "Toughened glass: stands a stone; a hammer or a car turns the whole pane to dice at once", &[
        p("left post", "aluminium", Cuboid(0.04, 1.2, 0.05), [-1.24, 1.2, 0.0]).set(until!(4000.0, f::THICK => 2.0)),
        p("right post", "aluminium", Cuboid(0.04, 1.2, 0.05), [1.24, 1.2, 0.0]).set(until!(4000.0, f::THICK => 2.0)),
        p("rail", "aluminium", Cuboid(1.28, 0.04, 0.05), [0.0, 2.44, 0.0]).set(until!(3000.0, f::THICK => 2.0)).on(0b11),
        p("left pane", "tempered", Cuboid(0.59, 1.18, 0.005), [-0.6, 1.2, 0.0]).set(until!(3000.0)),
        p("right pane", "tempered", Cuboid(0.59, 1.18, 0.005), [0.6, 1.2, 0.0]).set(until!(3000.0)),
    ]),
    k("windscreen", "Windscreen", YARD, "Laminated: cracks all over, dishes in, and hangs together; hit hard enough it comes out in one", &[
        p("frame", "steel", Cuboid(0.75, 0.03, 0.03), [0.0, 0.5, 0.0]).set(joined!(2500.0, f::THICK => 2.0)).on(0b100),
        p("glass", "laminated", Cuboid(0.7, 0.4, 0.003), [0.0, 0.93, -0.12]).turn(-16.0, 0.0, 0.0).set(joined!(900.0)).on(0b1),
        p("stand", "steel", Cuboid(0.5, 0.235, 0.2), [0.0, 0.235, 0.0]).set(&[(f::HOLD, HOLD_LOOSE), (f::THICK, 1.2), (f::KG, 120.0)]).hue(0x3b3f42),
    ]),
    k("container_shop", "Container shop", SHOP, "2 mm ribbed steel welded to its rails and posts, standing on its own weight: caves in where it is struck and is shoved along whole. Only the doors are on hinges", &[
        p("floor", "steel", Cuboid(1.5, 0.05, 1.2), [0.0, 0.05, 0.0]).set(weld!(f::THICK => 3.0)).hue(0x4a4440),
        p("back", "container", Cuboid(1.42, 1.16, 0.02), [0.0, 1.26, 1.17]).set(weld!()),
        p("left side", "container", Cuboid(0.02, 1.16, 1.12), [-1.47, 1.26, 0.0]).set(weld!()),
        p("right side", "container", Cuboid(0.02, 1.16, 1.12), [1.47, 1.26, 0.0]).set(weld!()),
        p("roof", "container", Cuboid(1.44, 0.02, 1.14), [0.0, 2.5, 0.0]).set(weld!()),
        p("left door", "container", Cuboid(0.7, 1.18, 0.02), [-1.62, 1.3, -1.9]).turn(0.0, 78.0, 0.0).set(hinge!(600.0)).on(0b100),
        p("right door", "container", Cuboid(0.7, 1.18, 0.02), [1.62, 1.3, -1.9]).turn(0.0, -78.0, 0.0).set(hinge!(600.0)).on(0b1000),
        p("counter", "plywood", Cuboid(1.3, 0.02, 0.2), [0.0, 1.0, -0.95]).set(joined!(300.0)).on(0b1100),
        p("front left post", "container", Cuboid(0.06, 1.2, 0.06), [-1.45, 1.3, -1.15]).set(weld!(f::THICK => 5.0)),
        p("front right post", "container", Cuboid(0.06, 1.2, 0.06), [1.45, 1.3, -1.15]).set(weld!(f::THICK => 5.0)),
        p("back left post", "container", Cuboid(0.06, 1.2, 0.06), [-1.45, 1.3, 1.15]).set(weld!(f::THICK => 5.0)),
        p("back right post", "container", Cuboid(0.06, 1.2, 0.06), [1.45, 1.3, 1.15]).set(weld!(f::THICK => 5.0)),
        p("front top rail", "container", Cuboid(1.39, 0.04, 0.04), [0.0, 2.47, -1.16]).set(weld!(f::THICK => 3.0)),
        p("back top rail", "container", Cuboid(1.39, 0.04, 0.04), [0.0, 2.47, 1.16]).set(weld!(f::THICK => 3.0)),
        p("left top rail", "container", Cuboid(0.04, 0.04, 1.09), [-1.46, 2.47, 0.0]).set(weld!(f::THICK => 3.0)),
        p("right top rail", "container", Cuboid(0.04, 0.04, 1.09), [1.46, 2.47, 0.0]).set(weld!(f::THICK => 3.0)),
    ]),
    k("wood_kiosk", "Wooden kiosk", SHOP, "Plywood on wawa posts under a roofing sheet: a slow car leans it over; a fast one snaps the posts, the walls fall away and the roof comes down in one", &[
        p("front left post", "wood", Cuboid(0.04, 1.1, 0.04), [-0.96, 1.1, -0.76]).set(nail!(900.0, f::TOUGH => 0.35)),
        p("front right post", "wood", Cuboid(0.04, 1.1, 0.04), [0.96, 1.1, -0.76]).set(nail!(900.0, f::TOUGH => 0.35)),
        p("back left post", "wood", Cuboid(0.04, 1.0, 0.04), [-0.96, 1.0, 0.76]).set(nail!(900.0, f::TOUGH => 0.35)),
        p("back right post", "wood", Cuboid(0.04, 1.0, 0.04), [0.96, 1.0, 0.76]).set(nail!(900.0, f::TOUGH => 0.35)),
        p("back", "plywood", Cuboid(0.92, 0.95, 0.008), [0.0, 1.0, 0.77]).set(nail!(260.0)).on(0b1100).hue(0x3f7fa6),
        p("left side", "plywood", Cuboid(0.008, 0.95, 0.72), [-0.97, 1.0, 0.0]).set(nail!(260.0)).on(0b101).hue(0x3f7fa6),
        p("right side", "plywood", Cuboid(0.008, 0.95, 0.72), [0.97, 1.0, 0.0]).set(nail!(260.0)).on(0b1010).hue(0x3f7fa6),
        p("front", "plywood", Cuboid(0.92, 0.45, 0.008), [0.0, 0.5, -0.77]).set(nail!(260.0)).on(0b11).hue(0x3f7fa6),
        p("counter", "wood", Cuboid(0.98, 0.015, 0.16), [0.0, 0.97, -0.86]).set(nail!(180.0)).on(0b11),
        p("shutter", "plywood", Cuboid(0.9, 0.36, 0.008), [0.0, 2.14, -1.08]).turn(68.0, 0.0, 0.0).set(nail!(150.0)).on(0b11).hue(0x3f7fa6),
        p("roof", "roofing", Cuboid(1.12, 0.004, 1.0), [0.0, 2.17, 0.0]).turn(-6.0, 0.0, 0.0).set(nail!(420.0)).on(0b1111),
    ]),
    k("booth", "Metal booth", SHOP, "A mobile-money booth of thin sheet: light and welded: struck by a car it folds up and flies off whole", &[
        p("back", "kiosk_sheet", Cuboid(0.6, 1.05, 0.012), [0.0, 1.05, 0.6]).set(weld!()).hue(0xf2c21a),
        p("left side", "kiosk_sheet", Cuboid(0.012, 1.05, 0.58), [-0.59, 1.05, 0.0]).set(weld!()).hue(0xf2c21a),
        p("right side", "kiosk_sheet", Cuboid(0.012, 1.05, 0.58), [0.59, 1.05, 0.0]).set(weld!()).hue(0xf2c21a),
        p("front", "kiosk_sheet", Cuboid(0.58, 0.5, 0.012), [0.0, 0.5, -0.6]).set(weld!()).hue(0xf2c21a),
        p("counter", "kiosk_sheet", Cuboid(0.6, 0.015, 0.16), [0.0, 1.02, -0.66]).set(weld!()).hue(0x2b2b2b),
        p("roof", "kiosk_sheet", Cuboid(0.68, 0.015, 0.72), [0.0, 2.12, -0.04]).set(weld!()).hue(0xf2c21a),
    ]),
    k("gate", "Steel gate", YARD, "Two sheeted leaves latched to one another: the latch goes first and they swing on their hinges; struck itself, a post leans", &[
        p("left post", "gate_steel", Cuboid(0.06, 1.1, 0.06), [-1.76, 1.1, 0.0]).set(root!(25000.0, f::THICK => 3.0)),
        p("right post", "gate_steel", Cuboid(0.06, 1.1, 0.06), [1.76, 1.1, 0.0]).set(root!(25000.0, f::THICK => 3.0)),
        p("left leaf", "gate_steel", Cuboid(0.83, 0.98, 0.02), [-0.85, 1.05, 0.0]).set(hinge!(2500.0)).on(0b1),
        p("right leaf", "gate_steel", Cuboid(0.83, 0.98, 0.02), [0.85, 1.05, 0.0]).set(hinge!(2500.0)).on(0b10),
    ]),
    k("road_sign", "Road sign", YARD, "Aluminium plate on a steel post: a car folds the post over at its foot, as far as the blow pays for", &[
        p("post", "pole_steel", Round(0.03, 0.03, 1.3), [0.0, 1.3, 0.0]).set(root!(4900.0)),
        p("plate", "aluminium_sheet", Cuboid(0.36, 0.36, 0.004), [0.0, 2.2, -0.038]).set(joined!(2500.0)).on(0b1).hue(0x1f5fae),
    ]),
    k("bollard", "Concrete bollard", YARD, "Reinforced: cracks and leans at its foot, held by its bars; a lorry lays it down", &[p("bollard", "concrete", Round(0.12, 0.1, 0.45), [0.0, 0.45, 0.0]).set(root!(22000.0))]),
    k("fence", "Chain-link fence", YARD, "The mesh bellies in, comes off its ties and goes along with what struck it; the posts fold", &[
        p("left post", "pole_steel", Round(0.025, 0.025, 0.9), [-1.2, 0.9, 0.0]).set(root!(3300.0)),
        p("right post", "pole_steel", Round(0.025, 0.025, 0.9), [1.2, 0.9, 0.0]).set(root!(3300.0)),
        p("mesh", "chain_link", Cuboid(1.17, 0.85, 0.004), [0.0, 0.9, 0.0]).set(until!(1500.0, f::WAY => DENTS, f::BREAKS => 1e5)).on(0b11),
    ]),
    k("manhole", "Manhole cover", YARD, "Cast iron in its frame, flush with the road: clanks under a wheel, and no vehicle breaks it", &[
        p("frame", "iron", Round(0.37, 0.37, 0.005), [0.0, 0.005, 0.0]).set(&[(f::HOLD, HOLD_FIXED), (f::TOUGH, 1e9)]),
        p("cover", "iron", Round(0.3, 0.3, 0.007), [0.0, 0.01, 0.0]).set(&[(f::HOLD, HOLD_FIXED), (f::TOUGH, 1e9)]),
    ]),
    k("tyre", "Tyre", YARD, "Bounces and rolls", &[p("tyre", "tyre", Ring(0.24, 0.085), [0.0, 0.325, 0.0])]),
    k("roof_sheet", "Roofing sheet", YARD, "0.4 mm aluzinc: rattles, dents under a foot", &[p("sheet", "roofing", Cuboid(0.9, 0.004, 0.45), [0.0, 0.004, 0.0])]),
    k("plank", "Wawa plank", YARD, "Soft and light: splinters along its grain, and floats", &[p("plank", "wood", Cuboid(1.2, 0.0125, 0.075), [0.0, 0.0125, 0.0])]),
    k("odum_plank", "Odum plank", YARD, "The same plank in hardwood: over twice as hard to break", &[p("plank", "odum", Cuboid(1.2, 0.0125, 0.075), [0.0, 0.0125, 0.0])]),
    k("bamboo", "Bamboo pole", YARD, "Light, and rings like a marimba", &[p("pole", "bamboo", Round(0.04, 0.035, 1.2), [0.0, 0.04, 0.0]).turn(0.0, 0.0, 90.0).set(&[(f::THICK, 9.0)])]),
    k("table", "Odum table", HOUSE, "Four legs, each its own", &[
        p("top", "odum", Cuboid(0.55, 0.015, 0.35), [0.0, 0.735, 0.0]),
        p("leg 1", "odum", Cuboid(0.03, 0.36, 0.03), [-0.48, 0.36, -0.28]).set(joined!(170.0)).on(0b1),
        p("leg 2", "odum", Cuboid(0.03, 0.36, 0.03), [0.48, 0.36, -0.28]).set(joined!(170.0)).on(0b1),
        p("leg 3", "odum", Cuboid(0.03, 0.36, 0.03), [-0.48, 0.36, 0.28]).set(joined!(170.0)).on(0b1),
        p("leg 4", "odum", Cuboid(0.03, 0.36, 0.03), [0.48, 0.36, 0.28]).set(joined!(170.0)).on(0b1),
    ]),
    k("chair", "Plastic chair", HOUSE, "One moulding: sent flying whole; only a hard one snaps a leg at its root", &[
        p("seat", "plastic", Cuboid(0.22, 0.006, 0.21), [0.0, 0.42, 0.0]).set(&[(f::TOUGH, 5.0)]),
        p("back", "plastic", Cuboid(0.2, 0.2, 0.005), [0.0, 0.64, 0.23]).turn(8.0, 0.0, 0.0).set(joined!(380.0, f::TOUGH => 4.0)).on(0b1),
        p("leg 1", "plastic", Cuboid(0.02, 0.305, 0.022), [-0.205, 0.305, -0.185]).set(joined!(300.0, f::TOUGH => 3.0)).on(0b1),
        p("leg 2", "plastic", Cuboid(0.02, 0.305, 0.022), [0.205, 0.305, -0.185]).set(joined!(300.0, f::TOUGH => 3.0)).on(0b1),
        p("leg 3", "plastic", Cuboid(0.024, 0.207, 0.02), [-0.19, 0.207, 0.18]).set(joined!(300.0, f::TOUGH => 3.0)).on(0b1),
        p("leg 4", "plastic", Cuboid(0.024, 0.207, 0.02), [0.19, 0.207, 0.18]).set(joined!(300.0, f::TOUGH => 3.0)).on(0b1),
        p("left arm", "plastic", Cuboid(0.02, 0.012, 0.215), [-0.205, 0.62, 0.02]).set(joined!(260.0, f::TOUGH => 3.0)).on(0b10),
        p("right arm", "plastic", Cuboid(0.02, 0.012, 0.215), [0.205, 0.62, 0.02]).set(joined!(260.0, f::TOUGH => 3.0)).on(0b10),
    ]),
    k("bottle", "Beer bottle", HOUSE, "Breaks from waist height on concrete, not on grass", &[
        p("body", "bottle", Round(0.036, 0.036, 0.075), [0.0, 0.075, 0.0]).set(&[(f::TOUGH, 0.4)]),
        p("shoulder", "bottle", Round(0.036, 0.015, 0.025), [0.0, 0.175, 0.0]).set(joined!(6.0)).on(0b1),
        p("neck", "bottle", Round(0.015, 0.013, 0.03), [0.0, 0.23, 0.0]).set(joined!(6.0)).on(0b10),
    ]),
    k("pot", "Clay pot", HOUSE, "An earthenware bowl: goes into big curved pieces", &[
        p("bowl", "clay", Round(0.1, 0.17, 0.07), [0.0, 0.07, 0.0]).set(&[(f::THICK, 6.0)]),
        p("shoulder", "clay", Round(0.17, 0.12, 0.03), [0.0, 0.17, 0.0]).set(joined!(12.0, f::THICK => 6.0)).on(0b1),
        p("rim", "clay", Round(0.13, 0.14, 0.01), [0.0, 0.21, 0.0]).set(joined!(8.0, f::THICK => 6.0)).on(0b10),
    ]),
    k("polytank", "Polytank", HOUSE, "500 litres on a steel stand: knocked off its stand it splits and runs out over the yard", &[
        p("stand", "steel", Cuboid(0.5, 0.02, 0.5), [0.0, 0.82, 0.0]).set(weld!(f::THICK => 4.0)).hue(0x5b3a2c),
        p("tank", "polytank", Round(0.42, 0.42, 0.44), [0.0, 1.28, 0.0]).set(joined!(900.0, f::KG => 480.0)).on(0b1),
        p("lid", "polytank", Round(0.4, 0.14, 0.06), [0.0, 1.78, 0.0]).set(joined!(90.0)).on(0b10),
        p("leg 1", "steel", Cuboid(0.025, 0.4, 0.025), [-0.45, 0.4, -0.45]).set(weld!(f::THICK => 3.0)).hue(0x5b3a2c),
        p("leg 2", "steel", Cuboid(0.025, 0.4, 0.025), [0.45, 0.4, -0.45]).set(weld!(f::THICK => 3.0)).hue(0x5b3a2c),
        p("leg 3", "steel", Cuboid(0.025, 0.4, 0.025), [-0.45, 0.4, 0.45]).set(weld!(f::THICK => 3.0)).hue(0x5b3a2c),
        p("leg 4", "steel", Cuboid(0.025, 0.4, 0.025), [0.45, 0.4, 0.45]).set(weld!(f::THICK => 3.0)).hue(0x5b3a2c),
    ]).fill("water", 480.0),
    k("drum", "Oil drum", YARD, "Empty, 1 mm steel: dents, rolls, floats", &[p("drum", "steel", Round(0.29, 0.29, 0.44), [0.0, 0.44, 0.0]).set(&[(f::THICK, 1.0), (f::SOUND, 6.0), (f::PITCH, 1.3)]).hue(0x7d2b1d)]),
    k("gas", "Gas cylinder", HOUSE, "14.5 kg size, 3 mm steel: hard to dent (burning comes later)", &[
        p("cylinder", "steel", Round(0.15, 0.15, 0.24), [0.0, 0.26, 0.0]).set(&[(f::THICK, 3.0)]).hue(0x9b1f1f),
        p("collar", "steel", Round(0.08, 0.08, 0.05), [0.0, 0.55, 0.0]).set(joined!(2500.0, f::THICK => 2.5)).on(0b1).hue(0x9b1f1f),
    ]),
    k("jerrycan", "Jerrycan of palm oil", HOUSE, "25 litres: hold it up high, let go, and mind the floor after", &[
        p("can", "jerrycan", Cuboid(0.135, 0.2, 0.12), [0.0, 0.2, 0.0]).set(&[(f::KG, 23.0)]),
        p("cap", "jerrycan", Round(0.03, 0.03, 0.02), [0.07, 0.42, 0.0]).set(joined!(40.0)).on(0b1).hue(0xb3261e),
    ]).fill("palm_oil", 22.0),
    k("water_bottle", "Plastic bottle", HOUSE, "Empty: weighs nothing, crackles, floats", &[p("bottle", "pet", Round(0.032, 0.026, 0.1), [0.0, 0.1, 0.0])]),
    k("carton", "Carton", FOOD, "Crushes and stays crushed", &[p("carton", "card", Cuboid(0.2, 0.15, 0.15), [0.0, 0.15, 0.0])]),
    k("yam", "Yam", FOOD, "Lands with a thud, and may split", &[p("yam", "produce", Round(0.045, 0.06, 0.17), [0.0, 0.06, 0.0]).turn(0.0, 0.0, 90.0)]),
    k("tomatoes", "Tomatoes", FOOD, "A few at a time: each bursts", &[
        p("tomato", "tomato", Ball(0.035), [0.0, 0.035, 0.0]),
    ]),
    k("coconut", "Coconut", FOOD, "Floats; cracks on concrete from a palm's height", &[p("coconut", "coconut", Ball(0.09), [0.0, 0.09, 0.0])]).fill("water", 0.35),
    k("tarpaulin", "Tarpaulin on poles", SOFT, "A 2.4 m tarpaulin by its corners: sags, takes what lands on it (truly bends on High and Ultra)", &[
        p("pole 1", "wood", Cuboid(0.03, 1.0, 0.03), [-1.22, 1.0, -1.22]).set(until!(260.0)),
        p("pole 2", "wood", Cuboid(0.03, 1.0, 0.03), [1.22, 1.0, -1.22]).set(until!(260.0)),
        p("pole 3", "wood", Cuboid(0.03, 1.0, 0.03), [-1.22, 1.0, 1.22]).set(until!(260.0)),
        p("pole 4", "wood", Cuboid(0.03, 1.0, 0.03), [1.22, 1.0, 1.22]).set(until!(260.0)),
        p("sheet", "cloth", Cloth(1.2, 1.2, 13, 0), [0.0, 2.0, 0.0]).set(FIXED).on(0b1111),
    ]),
    k("mattress", "Foam mattress", SOFT, "Soft: a bottle dropped on it lives", &[p("foam", "foam", Soft(0.9, 0.08, 0.4, 9), [0.0, 0.08, 0.0]).hue(0xb0507a)]),
    k("rice", "Sack of rice", SOFT, "50 kg: does not bounce at all", &[p("sack", "sack", Soft(0.36, 0.09, 0.22, 6), [0.0, 0.1, 0.0])]),
    k("car", "Parked saloon", YARD, "1,300 kg with its brakes on: both cars crush, the softer face further, and they go on together", &[
        p("body", "car_body", Cuboid(2.12, 0.3, 0.88), [0.0, 0.55, 0.0]).set(&[(f::HOLD, HOLD_WELD), (f::KG, 1020.0)]),
        p("cabin", "car_body", Cuboid(0.95, 0.28, 0.72), [-0.25, 1.13, 0.0]).set(&[(f::HOLD, HOLD_WELD), (f::KG, 200.0)]),
        p("wheel 1", "tyre", Round(0.3125, 0.3125, 0.1), [-1.54, 0.3125, -0.77]).turn(90.0, 0.0, 0.0).set(NEVER).on(1),
        p("wheel 2", "tyre", Round(0.3125, 0.3125, 0.1), [-1.54, 0.3125, 0.77]).turn(90.0, 0.0, 0.0).set(NEVER).on(1),
        p("wheel 3", "tyre", Round(0.3125, 0.3125, 0.1), [1.54, 0.3125, -0.77]).turn(90.0, 0.0, 0.0).set(NEVER).on(1),
        p("wheel 4", "tyre", Round(0.3125, 0.3125, 0.1), [1.54, 0.3125, 0.77]).turn(90.0, 0.0, 0.0).set(NEVER).on(1),
    ]),
    k("cow", "Cow", YARD, "380 kg, most of it above a car's bonnet: its legs go from under it and the body comes onto the windscreen", &[
        p("body", "flesh", Cuboid(0.72, 0.33, 0.25), [0.0, 1.05, 0.0]).set(&[(f::KG, 330.0)]).hue(0x9a6b45),
        p("head", "flesh", Cuboid(0.22, 0.14, 0.11), [0.9, 1.24, 0.0]).set(&[(f::KG, 16.0)]).hue(0x8a5d3a),
        p("leg 1", "flesh", Cuboid(0.05, 0.36, 0.05), [-0.58, 0.36, -0.17]).set(&[(f::KG, 8.0)]).hue(0x8a5d3a),
        p("leg 2", "flesh", Cuboid(0.05, 0.36, 0.05), [0.58, 0.36, -0.17]).set(&[(f::KG, 8.0)]).hue(0x8a5d3a),
        p("leg 3", "flesh", Cuboid(0.05, 0.36, 0.05), [-0.58, 0.36, 0.17]).set(&[(f::KG, 8.0)]).hue(0x8a5d3a),
        p("leg 4", "flesh", Cuboid(0.05, 0.36, 0.05), [0.58, 0.36, 0.17]).set(&[(f::KG, 8.0)]).hue(0x8a5d3a),
    ]),
    k("dummy", "Crash dummy", YARD, "A grown person's size and weight, to see what a bumper does: legs taken from under it, onto the bonnet, then thrown", &[
        p("legs", "flesh", Cuboid(0.15, 0.43, 0.1), [0.0, 0.43, 0.0]).set(&[(f::KG, 25.0)]).hue(0x2f3e55),
        p("body", "flesh", Cuboid(0.2, 0.3, 0.12), [0.0, 1.16, 0.0]).set(&[(f::KG, 40.0)]).hue(0xd98e2b),
        p("head", "flesh", Ball(0.12), [0.0, 1.6, 0.0]).set(&[(f::KG, 5.0)]).hue(0xd98e2b),
    ]),
    k("goat", "Goat", YARD, "28 kg and lower than a bumper: knocked ahead, not over the bonnet", &[
        p("body", "flesh", Cuboid(0.32, 0.15, 0.11), [0.0, 0.5, 0.0]).set(&[(f::KG, 21.0)]).hue(0xb9a98f),
        p("head", "flesh", Cuboid(0.12, 0.08, 0.06), [0.42, 0.68, 0.0]).set(&[(f::KG, 3.0)]).hue(0xa08d72),
        p("leg 1", "flesh", Cuboid(0.025, 0.175, 0.025), [-0.25, 0.175, -0.08]).set(&[(f::KG, 1.0)]).hue(0x8d7b62),
        p("leg 2", "flesh", Cuboid(0.025, 0.175, 0.025), [0.25, 0.175, -0.08]).set(&[(f::KG, 1.0)]).hue(0x8d7b62),
        p("leg 3", "flesh", Cuboid(0.025, 0.175, 0.025), [-0.25, 0.175, 0.08]).set(&[(f::KG, 1.0)]).hue(0x8d7b62),
        p("leg 4", "flesh", Cuboid(0.025, 0.175, 0.025), [0.25, 0.175, 0.08]).set(&[(f::KG, 1.0)]).hue(0x8d7b62),
    ]),
    k("lamp_post", "Street light", YARD, "A 6 m steel pole: leans at its foot and stays there", &[
        p("pole", "pole_steel", Round(0.075, 0.045, 3.0), [0.0, 3.0, 0.0]).set(root!(30000.0)),
        p("arm", "pole_steel", Cuboid(0.55, 0.025, 0.025), [0.5, 5.95, 0.0]).set(joined!(6000.0, f::THICK => 2.0)).on(0b1),
        p("lamp", "aluminium", Cuboid(0.24, 0.05, 0.1), [1.1, 5.92, 0.0]).set(joined!(3000.0, f::THICK => 2.0)).on(0b10),
    ]),
    k("concrete_pole", "Electricity pole", YARD, "600 kg of reinforced concrete: cracks at its foot; past half way over its own weight takes it down", &[
        p("pole", "concrete", Round(0.13, 0.09, 3.6), [0.0, 3.6, 0.0]).set(root!(42000.0)),
        p("crossarm", "odum", Cuboid(0.75, 0.05, 0.05), [0.0, 6.8, 0.0]).set(joined!(6000.0)).on(0b1),
    ]),
    k("guard_rail", "Guard rail", YARD, "A 2.7 mm steel beam on posts driven into the ground: bellies out where it is struck, and holds", &[
        p("beam", "pole_steel", Cuboid(2.4, 0.155, 0.02), [0.0, 0.62, -0.09]).set(weld!(f::THICK => 2.7, f::TOUGH => 0.5)),
        p("post 1", "pole_steel", Cuboid(0.05, 0.39, 0.06), [-1.9, 0.39, 0.0]).set(weld!(f::THICK => 5.0, f::TOUGH => 0.3)),
        p("post 2", "pole_steel", Cuboid(0.05, 0.39, 0.06), [0.0, 0.39, 0.0]).set(weld!(f::THICK => 5.0, f::TOUGH => 0.3)),
        p("post 3", "pole_steel", Cuboid(0.05, 0.39, 0.06), [1.9, 0.39, 0.0]).set(weld!(f::THICK => 5.0, f::TOUGH => 0.3)),
        p("footing 1", "concrete", Cuboid(0.16, 0.015, 0.16), [-1.9, 0.015, 0.0]).set(FIXED),
        p("footing 2", "concrete", Cuboid(0.16, 0.015, 0.16), [0.0, 0.015, 0.0]).set(FIXED),
        p("footing 3", "concrete", Cuboid(0.16, 0.015, 0.16), [1.9, 0.015, 0.0]).set(FIXED),
    ]),
];

/// What a thing is struck with: a weight set going at a speed. A vehicle here is a plain weight on wheels, for the numbers, as long, as wide and as high as its model is;
/// the game's own cars meet the same rules when this is wired in
pub struct Ram { pub id: &'static str, pub name: &'static str, pub mat: &'static str, pub shape: Shape, pub kg: f32, pub kmh: f32, pub up: f32, pub wheels: bool, pub hue: u32 }
const fn ram(id: &'static str, name: &'static str, mat: &'static str, shape: Shape, kg: f32, kmh: f32, up: f32, wheels: bool, hue: u32) -> Ram { Ram { id, name, mat, shape, kg, kmh, up, wheels, hue } }
pub const RAMS: [Ram; 11] = [
    ram("stone", "A thrown stone", "granite", Stone(0.045, 0.035, 0.04), 0.6, 45.0, 1.3, false, 0),
    ram("block", "A thrown half block", "sandcrete", Cuboid(0.14, 0.1125, 0.075), 18.0, 18.0, 1.0, false, 0),
    ram("hammer", "A sledgehammer", "steel", Round(0.03, 0.03, 0.07), 6.0, 36.0, 1.0, false, 0x3a3d40),
    ram("ball", "A football", "rubber", Ball(0.11), 0.43, 70.0, 0.9, false, 0xf1efe8),
    ram("person", "A dummy, 75 kg", "flesh", Round(0.2, 0.2, 0.8), 75.0, 18.0, 0.82, false, 0x8a5a44),
    ram("animal", "A goat", "flesh", Cuboid(0.35, 0.2, 0.13), 30.0, 20.0, 0.45, false, 0x8b6f54),
    ram("okada", "An okada and rider", "car_body", Cuboid(1.0, 0.35, 0.2), 210.0, 40.0, 0.6, true, 0x8f1d1d),
    ram("saloon", "A saloon car", "car_body", Cuboid(2.22, 0.45, 0.88), 1300.0, 40.0, 0.7, true, 0x9aa3a8),
    ram("trotro", "A trotro", "car_body", Cuboid(3.15, 1.13, 1.0), 2600.0, 40.0, 1.43, true, 0xe6e1d3),
    ram("tipper", "A loaded tipper", "car_body", Cuboid(3.8, 1.2, 1.28), 22000.0, 30.0, 1.62, true, 0xc98a1b),
    ram("container", "A dropped weight", "iron", Round(0.18, 0.18, 0.16), 200.0, 0.0, 2.0, false, 0x33302e),
];
