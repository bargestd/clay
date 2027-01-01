//! The twelve companies (src/fuel/atlas.ts COMPANIES, in its order): what each paints its stations in. A company is changed here and every
//! station of it changes.
pub struct Band { /** share of the fascia's height, from its top */ pub k: f64, pub c: u32, /** how far it stands out (m) */ pub out: f64 }
const fn b(k: f64, c: u32, out: f64) -> Band { Band { k, c, out } }
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Pylon { /** a slab from the ground up */ Slab, /** cabinets on two posts */ Posts, /** one leg to a side */ Flag }
pub struct Brand {
    /// the fascia: how deep (m), its bands, which of them the name stands on
    pub fascia: f64, pub bands: &'static [Band], pub on: usize,
    /// the name at the middle of each long side, or near its ends
    pub ends: bool,
    /// the light under the fascia's edge
    pub glow: u32,
    pub column: u32, pub foot: u32, pub round: bool,
    /// the kerb's two colours, the guards
    pub kerb: [u32; 2], pub guard: u32,
    /// the pumps: sides and head, the band under the head
    pub pump: [u32; 2],
    /// the sign by the road: its form, its body, the field behind the mark, the field behind the shop's name, its prices in white
    pub pylon: Pylon, pub body: u32, pub field: u32, pub strip: u32, pub white: bool,
    /// the shop's walls and the band its name is on
    pub wall: u32, pub sign: u32,
}
const WHITE: u32 = 0xeeefec;
const GREY: u32 = 0xb9bcbd;
const YELLOW: u32 = 0xe9b91c;
const BLACK: u32 = 0x26282a;
pub const BRANDS: [Brand; 12] = [
    // BoilMax, after the billboard: red, a round yellow band along the lower third
    Brand { fascia: 1.05, bands: &[b(0.66, 0xc9251b, 0.0), b(0.15, 0xffc21a, 0.07), b(0.19, 0xb32018, 0.0)], on: 0, ends: true, glow: 0xffd257, column: WHITE, foot: 0xc9251b, round: false, kerb: [0xa9aaa6, 0xa9aaa6], guard: 0xf0b81a, pump: [0xc9251b, 0xffc21a],
        pylon: Pylon::Slab, body: 0xb9211a, field: 0xf4f1ea, strip: 0xb9211a, white: false, wall: WHITE, sign: 0xc9251b },
    // Subtotal: white, a red line along the top, a blue one under it all
    Brand { fascia: 0.95, bands: &[b(0.12, 0xc9203c, 0.03), b(0.76, 0xf1f2f0, 0.0), b(0.12, 0x27408b, 0.03)], on: 1, ends: true, glow: 0xe8eeff, column: WHITE, foot: 0xc9203c, round: false, kerb: [0xc9203c, 0xe6e6e2], guard: GREY, pump: [0xf0f0ee, 0xc9203c],
        pylon: Pylon::Flag, body: 0xc3c6c9, field: 0xffffff, strip: 0xf1f2f0, white: true, wall: WHITE, sign: 0xf1f2f0 },
    // Snail: yellow over red
    Brand { fascia: 1.0, bands: &[b(0.8, 0xf9c514, 0.0), b(0.2, 0xd02026, 0.04)], on: 0, ends: false, glow: 0xffe27a, column: 0xe9e8e3, foot: 0xf3c012, round: false, kerb: [0xf3c012, 0xd02026], guard: 0xd02026, pump: [0xf4f3ee, 0xf9c514],
        pylon: Pylon::Slab, body: 0xf3c012, field: 0xfbf7ea, strip: 0xfbf7ea, white: true, wall: 0xefeee8, sign: 0xf9c514 },
    // One Star: white, yellow, blue
    Brand { fascia: 1.1, bands: &[b(0.62, 0xeff1f2, 0.0), b(0.13, 0xf5a81c, 0.03), b(0.25, 0x1d4fa8, 0.0)], on: 0, ends: false, glow: 0xdfe9ff, column: WHITE, foot: 0x1d4fa8, round: true, kerb: [0x1d4fa8, 0xe6e6e2], guard: 0x1d4fa8, pump: [0xf0f1f1, 0x1d4fa8],
        pylon: Pylon::Posts, body: 0x1d4fa8, field: 0xffffff, strip: 0xeff1f2, white: true, wall: WHITE, sign: 0xeff1f2 },
    // Bush Cat: deep green and yellow
    Brand { fascia: 0.95, bands: &[b(0.84, 0x14593a, 0.0), b(0.16, 0xffd84a, 0.05)], on: 0, ends: true, glow: 0xfff0a8, column: 0xe4e7e2, foot: 0x14593a, round: false, kerb: [YELLOW, BLACK], guard: 0xffd84a, pump: [0x14593a, 0xffd84a],
        pylon: Pylon::Slab, body: 0x14593a, field: 0xf2efe2, strip: 0x14593a, white: false, wall: 0xe8e9e2, sign: 0x14593a },
    // Allegedly: navy and orange
    Brand { fascia: 0.9, bands: &[b(0.14, 0xf08a1c, 0.03), b(0.86, 0x173f80, 0.0)], on: 1, ends: false, glow: 0xffc98a, column: WHITE, foot: 0xf08a1c, round: false, kerb: [0xf08a1c, 0x173f80], guard: 0xf08a1c, pump: [0x173f80, 0xf08a1c],
        pylon: Pylon::Posts, body: 0x173f80, field: 0xf5f4ef, strip: 0x173f80, white: false, wall: 0xecebe6, sign: 0x173f80 },
    // Skimps: red and yellow
    Brand { fascia: 0.85, bands: &[b(0.84, 0xb80f29, 0.0), b(0.16, 0xf5c400, 0.03)], on: 0, ends: false, glow: 0xffdc7a, column: 0xe7e5df, foot: 0xb80f29, round: true, kerb: [YELLOW, BLACK], guard: 0xf5c400, pump: [0xf0efea, 0xb80f29],
        pylon: Pylon::Flag, body: 0xb80f29, field: 0xffffff, strip: 0xb80f29, white: true, wall: 0xe9e3d3, sign: 0xb80f29 },
    // Petrosorry: blue, a red line
    Brand { fascia: 0.9, bands: &[b(0.82, 0x1d3f8f, 0.0), b(0.18, 0xe3242b, 0.03)], on: 0, ends: false, glow: 0xbfd4ff, column: 0xe6e8ea, foot: 0x1d3f8f, round: false, kerb: [0xe3242b, 0xe6e6e2], guard: GREY, pump: [0xeceef0, 0x1d3f8f],
        pylon: Pylon::Posts, body: 0x1d3f8f, field: 0xffffff, strip: 0x1d3f8f, white: false, wall: 0xdfe4ea, sign: 0x1d3f8f },
    // Gulp: orange and navy
    Brand { fascia: 1.0, bands: &[b(0.82, 0xf07d1d, 0.0), b(0.18, 0x0b2f6e, 0.0)], on: 0, ends: true, glow: 0xffd0a0, column: WHITE, foot: 0x0b2f6e, round: false, kerb: [0xf07d1d, 0xe6e6e2], guard: 0x0b2f6e, pump: [0xf07d1d, 0x0b2f6e],
        pylon: Pylon::Slab, body: 0xf07d1d, field: 0xffffff, strip: 0xf6a867, white: true, wall: WHITE, sign: 0xf6a867 },
    // Zzzen: cream and green
    Brand { fascia: 0.85, bands: &[b(0.82, 0xf1ecd8, 0.0), b(0.18, 0x13753a, 0.02)], on: 0, ends: false, glow: 0xe8ffe0, column: 0xe9e6d8, foot: 0x13753a, round: true, kerb: [0x13753a, 0xe6e6e2], guard: 0x13753a, pump: [0xeeeadb, 0x13753a],
        pylon: Pylon::Flag, body: 0x13753a, field: 0xf7f3e3, strip: 0xf1ecd8, white: true, wall: 0xece7d6, sign: 0xf1ecd8 },
    // Top Up: red, yellow and black
    Brand { fascia: 0.95, bands: &[b(0.78, 0xbf1b22, 0.0), b(0.22, 0x22262b, 0.03)], on: 0, ends: false, glow: 0xffe27a, column: 0xe4e4e1, foot: 0x22262b, round: false, kerb: [YELLOW, BLACK], guard: 0xffcf1f, pump: [0x2b3036, 0xffcf1f],
        pylon: Pylon::Posts, body: 0x22262b, field: 0xffffff, strip: 0xbf1b22, white: false, wall: 0xe6e4dd, sign: 0xbf1b22 },
    // Good Luck: maroon and gold
    Brand { fascia: 0.9, bands: &[b(0.1, 0xf0c044, 0.02), b(0.8, 0x8e1119, 0.0), b(0.1, 0xf0c044, 0.02)], on: 1, ends: false, glow: 0xffe3a0, column: 0xe8dfc8, foot: 0x8e1119, round: true, kerb: [0x8e1119, 0xf0c044], guard: 0xf0c044, pump: [0x8e1119, 0xf0c044],
        pylon: Pylon::Slab, body: 0x8e1119, field: 0xfbf3dc, strip: 0x8e1119, white: false, wall: 0xeadfc4, sign: 0x8e1119 },
];
