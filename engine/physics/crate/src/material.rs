// Materials: what a collider is made of decides its density (and so its mass), how it slides and how it bounces. Each
// collider carries one of these by index; the table is fixed at build time so a material is a byte everywhere (the
// snapshot, the events, the page's colours).
//
// A pair slides by the smaller friction and bounces by the larger restitution (Rapier's combine rules), so a rubber ball
// bounces off concrete as rubber does, and ice is slippery under a tyre or a shoe alike.

#[derive(Clone, Copy, Debug)]
pub struct Material {
    pub name: &'static str,
    /// kg/m3
    pub density: f32,
    pub friction: f32,
    pub restitution: f32,
}

pub const DEFAULT: u8 = 0;
pub const CONCRETE: u8 = 1;
pub const WOOD: u8 = 2;
pub const STEEL: u8 = 3;
pub const RUBBER: u8 = 4;
pub const GLASS: u8 = 5;
pub const PLASTIC: u8 = 6;
pub const ICE: u8 = 7;
pub const FLESH: u8 = 8;
pub const FOAM: u8 = 9;
pub const ASPHALT: u8 = 10;
pub const MUD: u8 = 11;
pub const TYRE: u8 = 12;
/// a vehicle's crumple zone: the energy goes into the crush, not the bounce
pub const CRUSH: u8 = 13;
/// a sole: a body's feet grip as a shoe does
pub const SOLE: u8 = 14;
/// hardened steel balls (a Newton's cradle): almost no energy lost in a hit
pub const BEARING: u8 = 15;

pub const MATERIALS: [Material; 16] = [
    Material { name: "default", density: 1000.0, friction: 0.6, restitution: 0.2 },
    Material { name: "concrete", density: 2400.0, friction: 0.8, restitution: 0.15 },
    Material { name: "wood", density: 700.0, friction: 0.5, restitution: 0.35 },
    Material { name: "steel", density: 7850.0, friction: 0.45, restitution: 0.3 },
    Material { name: "rubber", density: 1100.0, friction: 1.0, restitution: 0.8 },
    Material { name: "glass", density: 2500.0, friction: 0.4, restitution: 0.25 },
    Material { name: "plastic", density: 950.0, friction: 0.35, restitution: 0.45 },
    Material { name: "ice", density: 917.0, friction: 0.03, restitution: 0.1 },
    Material { name: "flesh", density: 1050.0, friction: 0.7, restitution: 0.05 },
    Material { name: "foam", density: 60.0, friction: 0.9, restitution: 0.1 },
    Material { name: "asphalt", density: 2300.0, friction: 0.9, restitution: 0.1 },
    Material { name: "mud", density: 1800.0, friction: 0.35, restitution: 0.0 },
    Material { name: "tyre", density: 1100.0, friction: 1.0, restitution: 0.3 },
    Material { name: "crush", density: 600.0, friction: 0.5, restitution: 0.0 },
    Material { name: "sole", density: 1100.0, friction: 1.1, restitution: 0.02 },
    Material { name: "bearing", density: 7850.0, friction: 0.15, restitution: 0.95 },
];

#[inline]
pub fn get(i: u8) -> &'static Material {
    &MATERIALS[(i as usize).min(MATERIALS.len() - 1)]
}
