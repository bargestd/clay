//! The mall's own trades, a recipe each (kinds 10 on; fit.rs has clothes and phones, food.rs what is eaten): what lines the walls, what stands on the floor,
//! where it is paid for and what the window shows, after photographs of the real mall's shops. Built of a few bays and stands, each filled from the stock
//! (stock.rs) and the pieces made here (wares.rs), so a new trade is a new row in `of`.
use super::{finish::*, fit::{self, inside, Fit, Rng, Spot, X}, home, market, stock::{self, Stock}, wares::{self, *}, Mesh, Unit, P, ROOM};
use std::f32::consts::PI;

#[path = "kiosk.rs"] pub mod kiosk;
#[path = "bank.rs"] pub mod bank;
pub const FIRST: u8 = 10;
type C = [u8; 3];
const DARK: C = [30, 30, 33]; const STEEL: C = [170, 172, 176]; const WHITE: C = [216, 215, 210]; const GOLD: C = [196, 156, 84]; const WARM: C = [255, 226, 184];
const OAK: C = [168, 128, 86]; const WALNUT: C = [96, 66, 46];
/// the board ids a shop's own signs and posters have (src/mall/boards.ts), its number added
pub const POSTER: f32 = 400.0; pub const POSTER_B: f32 = 500.0; pub const HEAD: f32 = 600.0; pub const HEAD_B: f32 = 700.0; pub const NAME: f32 = 800.0;

/// what a length of wall is
#[derive(Clone, Copy, PartialEq)]
enum Bay {
    /// labelled goods on lit shelves (department, how many shelves); the same on hooks
    Rows(usize, u8), Hooks(usize),
    /// pieces on shelves: which, how far apart, how many shelves
    Ware(&'static [usize], f32, u8), Shoes, Bags, Pictures, Mirror, Poster, Screens, White(u8), Folds, Lengths, Bolts, Niches, Watches, Heads, Station, Basin, Slats, Suits, Tools, Loud,
    /// a doctor's door
    Consult,
    /// clothes: two rails; folded on shelves; one shown full face over a rail
    Hung(Wear, Wear), Piles, Faced(Wear),
}
/// what hangs on a rail
#[derive(Clone, Copy, PartialEq)]
enum Wear { Shirts, Suits, Trousers, Jeans, Prints, Frocks }
/// what stands on the floor
#[derive(Clone, Copy, PartialEq)]
enum Stand { Gondola(usize), Table(&'static [usize], f32), Case(usize), Bed, Lounge, Bench, WaxTable, Island(usize), Block, Weights, Heaps, Works, Cutting, Hobs, Figures(usize), Rail(Wear), Folded, Waiting, None }
struct Trade { bays: &'static [Bay], floor: &'static [Stand], case: Option<usize>, till: bool, wood: C, fin: u8, back: C, back_f: u8, window: &'static [usize], tints: &'static [C] }

const BOLD: [C; 8] = [[206, 36, 44], [24, 104, 178], [240, 176, 30], [34, 132, 76], [232, 102, 34], [110, 50, 134], [22, 150, 160], [214, 60, 120]];
const HIDES: [C; 8] = [[122, 74, 44], [40, 34, 32], [176, 126, 82], [150, 40, 46], [214, 196, 170], [54, 66, 88], [92, 96, 66], [206, 120, 130]];
const EARTH: [C; 8] = [[196, 164, 128], [92, 110, 96], [176, 96, 66], [232, 226, 212], [70, 82, 104], [206, 168, 84], [128, 72, 84], [58, 58, 60]];
const SPORT: [C; 7] = [[30, 32, 38], [226, 228, 230], [214, 46, 50], [28, 92, 170], [244, 190, 40], [40, 140, 90], [240, 110, 40]];
/// what the lighter dumbbells are dipped in
const BELLS: [C; 6] = [[196, 40, 50], [26, 92, 168], [232, 168, 30], [36, 132, 88], [206, 74, 132], [92, 60, 146]];
const MENS: [C; 7] = [[32, 36, 52], [58, 62, 70], [240, 240, 236], [176, 196, 224], [74, 54, 42], [130, 34, 44], [92, 88, 78]];
const DENIMS: [C; 6] = [[44, 62, 96], [70, 96, 138], [206, 204, 196], [30, 32, 40], [158, 60, 46], [116, 140, 172]];
const HAIRS: [C; 6] = [[26, 20, 22], [30, 22, 16], [70, 40, 24], [120, 72, 40], [92, 24, 40], [186, 142, 88]];
const JEWEL: [C; 3] = [[24, 32, 44], [70, 20, 34], [228, 222, 210]];
const SCENTS: [C; 7] = [[232, 176, 96], [240, 204, 210], [150, 190, 214], [204, 226, 190], [92, 44, 96], [246, 232, 200], [196, 92, 70]];

/// whether a trade has a mirror to look in
pub fn mirrors(kind: u8) -> bool { (10..=42).contains(&kind) && of(kind).bays.iter().any(|b| matches!(b, Bay::Mirror | Bay::Station)) }
fn of(kind: u8) -> Trade {
    use Bay::*; use Stand as S;
    let base = Trade { bays: &[Slats], floor: &[], case: None, till: true, wood: OAK, fin: WOOD, back: WHITE, back_f: PAINT, window: &[], tints: &BOLD };
    match kind {
        // sports
        10 => Trade { bays: &[Shoes, Shoes, Ware(&[BALL], 0.3, 4), Poster, Shoes, Ware(&[HAT], 0.27, 6), Suits], floor: &[S::Weights, S::Bench, S::Heaps, S::Figures(DUMMY)], wood: [58, 60, 64], fin: SATIN, back: [206, 208, 210], back_f: SLATS, window: &[DUMMY, BALL], tints: &SPORT, ..base },
        // photo
        11 => Trade { bays: &[Pictures, Ware(&[CAMERA], 0.24, 5), Pictures, Hooks(stock::HANG), Pictures], floor: &[S::Case(CAMERA), S::Works], wood: DARK, fin: SATIN, back: [228, 226, 220], window: &[CAMERA], ..base },
        // souvenirs
        12 => Trade { bays: &[Ware(&[BASKET_W, DRUM], 0.4, 4), Lengths, Ware(&[VASE, BEAR], 0.26, 5), Pictures, Ware(&[BAG, HAT], 0.36, 5), Folds], floor: &[S::Table(&[BASKET_W, DRUM], 0.42), S::Table(&[RINGS, BUST], 0.24), S::WaxTable], wood: [128, 78, 44], back: [198, 160, 118], back_f: WOOD, window: &[DRUM, BASKET_W, GOWN], tints: &EARTH, ..base },
        // appliances
        13 => Trade { bays: &[White(0), White(1), Screens, White(2), Ware(&[POT], 0.34, 4)], floor: &[S::Block, S::Hobs, S::Table(&[POT], 0.4)], wood: [190, 192, 194], fin: ANODISED, back: [60, 62, 66], window: &[POT], ..base },
        // electronics
        14 => Trade { bays: &[Screens, Rows(stock::BOXES, 5), Hooks(stock::HANG), Loud, Screens, Ware(&[CAMERA], 0.26, 4), Rows(stock::PHONES, 5)], floor: &[S::Island(stock::BOXES), S::Case(CAMERA)], wood: DARK, fin: SATIN, back: [52, 54, 58], window: &[CAMERA], ..base },
        // a tailor
        15 => Trade { bays: &[Bolts, Suits, Mirror, Folds, Suits, Bolts], floor: &[S::Cutting, S::Figures(wares::DUMMY)], wood: WALNUT, back: [226, 214, 192], window: &[DUMMY, BOLT], tints: &EARTH, ..base },
        // toys
        16 => Trade { bays: &[Rows(stock::TOYS, 5), Ware(&[BEAR], 0.23, 5), Rows(stock::TOYS, 5), Ware(&[CAR], 0.34, 7), Rows(stock::TOYS, 5), Ware(&[BALL, BEAR], 0.27, 5)], floor: &[S::Island(stock::TOYS), S::Heaps, S::Table(&[CAR, BEAR], 0.32)], wood: [255, 213, 72], fin: SATIN, back: [92, 178, 226], window: &[BEAR, CAR, BALL], ..base },
        // jewels, 18 the cheap ones, 19 watches
        17 => Trade { bays: &[Niches, Slats, Niches, Mirror, Niches], floor: &[S::Case(RINGS), S::Case(BUST)], case: Some(RINGS), wood: [44, 38, 36], fin: SATIN, back: [58, 48, 44], window: &[BUST, RINGS], tints: &JEWEL, ..base },
        18 => Trade { bays: &[Niches, Bags, Niches, Mirror, Ware(&[BUST, HAT], 0.27, 5)], floor: &[S::Case(RINGS), S::Case(WATCH), S::Table(&[BUST, BAG], 0.32)], case: Some(BUST), wood: [214, 196, 168], fin: SATIN, back: [246, 240, 232], window: &[BUST, BAG], tints: &HIDES, ..base },
        19 => Trade { bays: &[Watches, Watches, Poster], floor: &[S::Case(WATCH)], case: Some(WATCH), wood: [36, 38, 46], fin: SATIN, back: [70, 74, 84], window: &[WATCH], tints: &HIDES, ..base },
        // books
        20 => Trade { bays: &[Rows(stock::SPINES, 6), Rows(stock::BOOKS, 5), Rows(stock::SPINES, 6), Rows(stock::SPINES, 6), Ware(&[BEAR, VASE], 0.26, 4)], floor: &[S::Island(stock::BOOKS), S::Table(&[BEAR, VASE], 0.3)], wood: [142, 98, 62], back: [118, 80, 50], back_f: WOOD, window: &[BEAR], tints: &EARTH, ..base },
        // the home: 21 decor, 22 kitchen
        21 => Trade { bays: &[Ware(&[VASE], 0.27, 5), Pictures, Ware(&[CUSHION], 0.45, 4), Ware(&[LAMP_T, VASE], 0.4, 4), Pictures, Ware(&[BASKET_W, VASE], 0.36, 4)], floor: &[S::Lounge, S::Table(&[VASE, LAMP_T], 0.34), S::Table(&[CUSHION], 0.46)], wood: [176, 140, 100], back: [222, 212, 196], window: &[LAMP_T, VASE, CUSHION], tints: &EARTH, ..base },
        22 => Trade { bays: &[Ware(&[POT], 0.33, 5), Ware(&[VASE], 0.26, 5), Ware(&[POT, BASKET_W], 0.36, 4), Ware(&[CUSHION], 0.45, 4), Ware(&[LAMP_T], 0.36, 4)], floor: &[S::Table(&[POT, VASE], 0.34), S::Table(&[CUSHION], 0.46), S::Table(&[POT], 0.34)], wood: [186, 148, 104], back: [250, 240, 222], window: &[POT, VASE], tints: &EARTH, ..base },
        // a pharmacy, a clinic
        23 => Trade { bays: &[Rows(stock::MEDS, 7), Rows(stock::MEDS, 7), Rows(stock::CARE, 6), Rows(stock::MEDS, 7), Rows(5, 5)], floor: &[S::Gondola(stock::CARE), S::Gondola(5), S::Gondola(stock::MEDS)], wood: WHITE, fin: SATIN, back: [214, 236, 224], window: &[], ..base },
        24 => Trade { bays: &[Consult, Poster, Consult, Pictures, Consult], floor: &[S::Waiting, S::Waiting, S::Waiting], wood: [222, 226, 228], fin: SATIN, back: [206, 224, 236], window: &[], ..base },
        25 => Trade { bays: &[Ware(&[CUSHION], 0.45, 5), Slats, Poster, Pictures], floor: &[S::Bed], wood: [188, 152, 112], back: [224, 226, 232], window: &[CUSHION, LAMP_T], tints: &EARTH, ..base },
        // a bureau de change, a bank
        // shoes; 28 bags as well
        27 => Trade { bays: &[Shoes, Shoes, Poster, Shoes, Rows(stock::SHOEBOX, 6), Shoes], floor: &[S::Bench, S::Island(stock::SHOEBOX)], wood: [176, 138, 96], back: [236, 234, 228], window: &[], tints: &HIDES, ..base },
        28 => Trade { bays: &[Bags, Bags, Mirror, Shoes, Bags], floor: &[S::Table(&[BAG], 0.4), S::Bench], wood: WALNUT, back: [226, 208, 182], window: &[BAG, BAG], tints: &HIDES, ..base },
        // scent, make-up (31 lashes, 32 creams)
        29 => Trade { bays: &[Rows(stock::PERFUME, 6), Ware(&[SCENT], 0.09, 6), Poster, Rows(stock::PERFUME, 6), Rows(stock::PERFUME, 6)], floor: &[S::Island(stock::PERFUME), S::Table(&[SCENT], 0.11)], wood: [22, 21, 24], fin: GLOSS, back: [46, 40, 48], window: &[SCENT], tints: &SCENTS, ..base },
        30 => Trade { bays: &[Rows(stock::MAKEUP, 6), Mirror, Rows(stock::MAKEUP, 6), Poster, Ware(&[TESTER], 0.33, 5)], floor: &[S::Table(&[TESTER], 0.34), S::Island(stock::MAKEUP)], wood: [28, 26, 30], fin: SATIN, back: [66, 60, 66], window: &[TESTER, SCENT], tints: &SCENTS, ..base },
        31 => Trade { bays: &[Rows(stock::LASH, 6), Mirror, Rows(stock::LASH, 6), Station], floor: &[S::Table(&[TESTER], 0.34)], wood: [240, 214, 222], fin: SATIN, back: [252, 236, 240], window: &[TESTER], tints: &SCENTS, ..base },
        32 => Trade { bays: &[Rows(stock::LEAF, 5), Rows(stock::LEAF, 5), Mirror, Rows(stock::CARE, 5)], floor: &[S::Table(&[VASE, SCENT], 0.24), S::Island(stock::LEAF)], wood: [206, 178, 140], back: [230, 238, 222], window: &[VASE, SCENT], tints: &EARTH, ..base },
        // wigs, a salon
        33 => Trade { bays: &[Heads, Hooks(stock::HAIR), Heads, Mirror, Hooks(stock::HAIR), Rows(stock::CARE, 5)], floor: &[S::Table(&[WIG], 0.36)], wood: WHITE, fin: SATIN, back: [246, 214, 224], window: &[WIG, WIG], tints: &HAIRS, ..base },
        34 => Trade { bays: &[Station, Station, Basin, Station, Rows(stock::CARE, 5)], floor: &[S::Bench], wood: [150, 104, 70], back: [250, 232, 212], window: &[WIG], tints: &HAIRS, ..base },
        // wax prints
        35 => Trade { bays: &[Folds, Folds, Lengths, Folds, Bolts], floor: &[S::WaxTable, S::WaxTable, S::Figures(GOWN)], wood: [120, 72, 40], back: [246, 240, 226], window: &[GOWN, GOWN], ..base },
        // clothes: 37 a gentleman's, 38 jeans, 39 the family's, 40 fashion, 41 made of wax print, 42 shirts
        37 => Trade { bays: &[Hung(Wear::Suits, Wear::Trousers), Faced(Wear::Suits), Piles, Hung(Wear::Suits, Wear::Trousers), Poster, Faced(Wear::Shirts), Shoes], floor: &[S::Figures(DUMMY), S::Folded, S::Rail(Wear::Suits)], wood: WALNUT, back: [206, 196, 180], window: &[DUMMY], tints: &MENS, ..base },
        38 => Trade { bays: &[Piles, Hung(Wear::Jeans, Wear::Jeans), Faced(Wear::Prints), Piles, Poster, Hung(Wear::Shirts, Wear::Jeans)], floor: &[S::Folded, S::Rail(Wear::Prints), S::Figures(DUMMY)], wood: [112, 80, 54], back: [150, 84, 62], back_f: TILED, window: &[DUMMY], tints: &DENIMS, ..base },
        39 => Trade { bays: &[Hung(Wear::Prints, Wear::Jeans), Faced(Wear::Prints), Piles, Hung(Wear::Frocks, Wear::Trousers), Poster, Hung(Wear::Shirts, Wear::Jeans), Faced(Wear::Frocks)], floor: &[S::Rail(Wear::Prints), S::Folded, S::Rail(Wear::Frocks), S::Figures(DUMMY), S::Rail(Wear::Shirts), S::Folded], wood: [226, 226, 224], fin: SATIN, back: [246, 244, 238], window: &[DUMMY, GOWN], ..base },
        40 => Trade { bays: &[Hung(Wear::Frocks, Wear::Trousers), Faced(Wear::Frocks), Mirror, Hung(Wear::Frocks, Wear::Shirts), Bags, Poster, Faced(Wear::Shirts)], floor: &[S::Rail(Wear::Frocks), S::Figures(GOWN), S::Folded], wood: [60, 56, 54], fin: SATIN, back: [232, 222, 208], window: &[GOWN, GOWN, DUMMY], tints: &EARTH, ..base },
        41 => Trade { bays: &[Hung(Wear::Frocks, Wear::Shirts), Folds, Faced(Wear::Frocks), Faced(Wear::Shirts), Mirror], floor: &[S::Figures(GOWN), S::Rail(Wear::Shirts), S::WaxTable], wood: [150, 96, 54], back: [250, 226, 186], window: &[GOWN, DUMMY], ..base },
        42 => Trade { bays: &[Piles, Piles, Faced(Wear::Shirts), Piles, Hung(Wear::Shirts, Wear::Shirts), Poster], floor: &[S::Folded, S::Figures(DUMMY)], wood: [84, 60, 44], back: [224, 220, 210], window: &[DUMMY], tints: &MENS, ..base },
        // the one that has been opening since 2019 (36)
        _ => Trade { bays: &[Tools, Slats, Tools], floor: &[S::Works], till: false, wood: [190, 156, 112], back: [178, 176, 170], window: &[], ..base },
    }
}

/// whether a board was painted (src/mall/boards.json, whose keys are the boards' numbers)
fn painted(id: usize) -> bool {
    static ALL: std::sync::OnceLock<std::collections::HashSet<usize>> = std::sync::OnceLock::new();
    ALL.get_or_init(|| include_str!("../../../src/mall/boards.json").split('"').filter_map(|k| k.parse().ok()).collect()).contains(&id)
}
pub(crate) struct Kit<'a> { pub u: &'a Unit, pub st: &'a Stock, pub f: Fit, pub m: Mesh, pub r: Rng, taken: Vec<[f32; 3]>, wood: C, fin: u8, back: C, back_f: u8, tints: &'static [C], door: [f32; 2], along: [f32; 2], into: [f32; 2], beds: usize, seed: usize }
impl<'a> Kit<'a> {
    pub fn new(u: &'a Unit, st: &'a Stock, seed: u32) -> Kit<'a> {
        let (a, b, _, out, _) = u.edge(u.door.max(0) as usize); let gap = u.doorway(); let (_, _, d, _, _) = u.edge(u.door.max(0) as usize); let t = (gap.0 + gap.1) * 0.5; let _ = b;
        Kit { u, st, f: Fit::empty(), m: Mesh::default(), r: Rng::new(seed), taken: Vec::new(), wood: OAK, fin: WOOD, back: WHITE, back_f: PAINT, tints: &BOLD, door: [a[0] + d[0] * t, a[1] + d[1] * t], along: [out[1], -out[0]], into: [-out[0], -out[1]], beds: 0, seed: seed as usize }
    }
    fn b(&mut self, s: &Spot, x: f32, y: f32, z: f32, w: f32, d: f32, h: f32, c: C, f: u8) { s.boxed(&mut self.m, x, y, z, w, d, h, c, f); }
    fn put(&mut self, k: usize, s: &Spot, x: f32, y: f32, z: f32, turn: f32, size: f32, c: C) { let (k, size) = real(k, size, c); self.f.put(k, s, x, y, z, turn, size, c); }
    /// an outside model as it is (home.rs)
    fn own(&mut self, k: usize, s: &Spot, x: f32, y: f32, z: f32, turn: f32, size: f32) { self.f.put(stock::FIRST_MESH + k, s, x, y, z, turn, size, WHOLE); }
    /// a dumbbell from its parts, each drawn once for all of them: a bar, silver or dark, and the side its weight has (2, 5, 10 or 20 kg) at both ends in its colour
    #[allow(clippy::too_many_arguments)]
    fn bell(&mut self, s: &Spot, x: f32, y: f32, z: f32, turn: f32, kg: usize, head: C, silver: bool) {
        let size = |k: usize| home::SIZE[k - home::BED_QUILT]; let (side, bar) = (home::BELL_2 + kg, if silver { home::BELL_BAR } else { home::BELL_GRIP }); let (q, b) = (size(side), size(bar));
        self.f.put(stock::FIRST_MESH + bar, s, x, y, z + (q[1] - b[1]) * 0.5, turn, 1.0, if silver { WHOLE } else { [40, 41, 45] });
        let reach = (b[0] + q[0]) * 0.5 - 0.001; for (e, t) in [(reach, 0.0), (-reach, PI)] { self.f.put(stock::FIRST_MESH + side, s, x + turn.cos() * e, y + turn.sin() * e, z, turn + t, 1.0, head); }
    }
    fn tint(&mut self) -> C { let t = self.tints; self.r.of(t) }
    fn pair(&mut self, k: usize, s: &Spot, x: f32, y: f32, z: f32, turn: f32, c: C) { self.put(k, s, x, y, z, turn, 1.0, c); }
    /// a sign or a poster standing out from the wall by `y`, its middle at `z`
    /// the poster asked for, or the other one where a shop has only that; None: nothing was painted for it
    pub fn bill(&self, id: f32) -> Option<f32> { [id, POSTER + POSTER_B - id].into_iter().find(|&b| painted(b as usize + self.u.word)) }
    pub fn sign(&mut self, s: &Spot, x: f32, y: f32, z: f32, w: f32, h: f32, id: f32) { let id = if id == POSTER || id == POSTER_B { let Some(b) = self.bill(id) else { return; }; b } else { id }; let q = s.at(x, y, z); self.f.boards.push([q[0], q[1], q[2], -s.d[0], -s.d[1], w, h, id]); }
    /// a strip with words over a bay, on its own board
    fn head(&mut self, s: &Spot, w: f32, y: f32, z: f32) { let id = if self.r.f() < 0.5 { HEAD } else { HEAD_B }; let w = (w - 0.1).min(1.5); self.b(s, 0.0, y - 0.012, z - w / 16.0 - 0.012, w + 0.03, 0.02, w / 8.0 + 0.024, DARK, SATIN); self.sign(s, 0.0, y, z, w, w / 8.0, id); }
    /// a pane, seen from both sides
    fn pane(&mut self, q: [P; 4]) { self.f.panes.quad(q, [255; 3], GLOSS); }
    /// a bay's back, its sides and its foot
    fn carcass(&mut self, s: &Spot, w: f32, dep: f32, h: f32) {
        let (c, f, bc, bf) = (self.wood, self.fin, self.back, self.back_f);
        self.b(s, 0.0, 0.012, 0.0, w, 0.024, h, bc, bf);
        for q in [-0.5f32, 0.5] { self.b(s, q * (w - 0.03), dep * 0.5, 0.0, 0.03, dep, h, c, f); }
        self.b(s, 0.0, dep * 0.5, 0.0, w - 0.06, dep - 0.04, 0.09, DARK, SATIN); self.b(s, 0.0, dep * 0.5, h, w, dep + 0.01, 0.035, c, f);
        self.b(s, 0.0, dep - 0.06, h - 0.012, w - 0.1, 0.025, 0.01, WARM, LAMP);
    }
    fn board(&mut self, s: &Spot, w: f32, dep: f32, z: f32, lit: bool) { let (c, f) = (self.wood, self.fin); self.b(s, 0.0, dep * 0.5 + 0.012, z - 0.024, w - 0.06, dep - 0.03, 0.024, c, f); if lit { self.b(s, 0.0, dep - 0.045, z - 0.03, w - 0.1, 0.014, 0.006, WARM, LAMP); } }
    fn shelved(&mut self, s: &Spot, w: f32, dep: f32, h: f32, n: u8, mut fill: impl FnMut(&mut Self, f32, f32, u8)) {
        self.carcass(s, w, dep, h); let gap = (h - 0.12) / n as f32;
        for l in 0..n { let z = 0.115 + gap * l as f32; self.board(s, w, dep, z, l > 0); fill(self, z, gap, l); }
    }
    fn clear(&self, s: &Spot, w: f32, d: f32) -> f32 { [(-w, -d), (w, -d), (w, d), (-w, d), (0.0, 0.0f32)].iter().map(|q| { let p = s.at(q.0 * 0.5, q.1 * 0.5, 0.0); inside(&self.u.ring, p[0], p[1]) }).fold(f32::MAX, f32::min) }

    fn bay(&mut self, k: Bay, s: &Spot, w: f32) {
        let st = self.st;
        match k {
            Bay::Rows(d, n) => {
                let h = 2.24;
                self.shelved(s, w, 0.36, h, n, |t, z, gap, l| { st.shelf(&mut t.f, s, 0.33, z, [gap - 0.045, 0.3], d, w - 0.08, &mut t.r); if l > 0 { market::prices(&mut t.m, &Spot { o: s.at(0.0, 0.0, 0.0), d: s.d }, 0.351, z - 0.034, &mut t.r); } });
                self.head(s, w, 0.375, 2.4);
            }
            Bay::Hooks(d) => {
                let (c, f) = (self.back, SLATS); self.b(s, 0.0, 0.02, 0.0, w, 0.04, 2.3, c, f); let i0 = st.pick(d, &mut self.r); let q = st.items[i0]; let (sx, sz) = (q.w + 0.025, q.h + 0.05); let (nx, nz) = (((w - 0.06) / sx) as i32, ((2.15 - 0.3) / sz) as i32);
                for j in 0..nz { let z = 0.28 + j as f32 * sz; let run = st.pick(d, &mut self.r); for i in 0..nx { if self.r.f() < 0.04 { continue; } let k = if self.r.f() < 0.25 { st.pick(d, &mut self.r) } else { run }; let x = (i as f32 - (nx - 1) as f32 * 0.5) * sx; self.b(s, x, 0.15, z + q.h - 0.012, 0.005, 0.22, 0.005, STEEL, METAL); st.row(&mut self.f, s, x, 0.21, z, k, [q.w * 0.6, sz, 0.14], 1, 0.0, &mut self.r); } }
                self.head(s, w, 0.075, 2.42);
            }
            Bay::Ware(ks, step, n) => {
                let h = 2.24; let dep = if step > 0.3 { 0.42 } else { 0.34 };
                self.shelved(s, w, dep, h, n, |t, z, gap, l| {
                    let k = ks[l as usize % ks.len()]; let m = (((w - 0.1) / step) as i32).max(1); let tall = SIZES[k - wares::FIRST]; let size = ((gap - 0.06) / tall).min(1.0); let run = t.tint();
                    for i in 0..m { if t.r.f() < 0.05 { continue; } let c = if t.r.f() < 0.4 { run } else { t.tint() }; let c = dyed(k, c, &mut t.r); let turn = turned(k, &mut t.r); let y = dep * 0.55; t.put(k, s, (i as f32 - (m - 1) as f32 * 0.5) * step, y, z, turn, size, c); if k == SCENT { t.put(k, s, (i as f32 - (m - 1) as f32 * 0.5) * step, y - 0.08, z, turn, size, c); } }
                });
                self.head(s, w, dep + 0.015, 2.4);
            }
            // shoes a pair to a place, before a wall that glows
            Bay::Shoes => {
                let (bc, wc, wf) = (self.back, self.wood, self.fin); self.b(s, 0.0, 0.02, 0.0, w, 0.04, 2.45, bc, PAINT); self.b(s, 0.0, 0.2, 0.0, w, 0.36, 0.28, wc, wf);
                for l in 0..6 { let z = 0.62 + l as f32 * 0.30; self.b(s, 0.0, 0.16, z - 0.02, w - 0.03, 0.26, 0.02, wc, wf); self.b(s, 0.0, 0.045, z - 0.027, w - 0.06, 0.012, 0.006, WARM, LAMP); }
                let n = ((w - 0.08) / 0.27) as i32;
                for l in 0..7 { let z = if l == 0 { 0.28 } else { 0.32 + l as f32 * 0.30 }; let mine: &[usize] = if self.tints.len() == SPORT.len() { &[TRAINER, TRAINER, TRAINER, SLIDE] } else { &[TRAINER, BROGUE, PUMP, BROGUE, PUMP, SLIDE] }; let kind = self.r.of(mine); let run = shoe(kind, &mut self.r); for i in 0..n { if self.r.f() < 0.04 { continue; } let c = if self.r.f() < 0.45 { run } else { shoe(kind, &mut self.r) }; let turn = (self.r.f() - 0.5) * 0.16; self.put(kind, s, (i as f32 - (n - 1) as f32 * 0.5) * 0.27, 0.17, z, turn, 1.0, c); } }
                self.head(s, w, 0.055, 2.36);
            }
            Bay::Bags => self.shelved(s, w, 0.38, 2.24, 4, |t, z, _, l| { let n = ((w - 0.1) / 0.38) as i32; for i in 0..n { let c = t.tint(); let turn = (t.r.f() - 0.5) * 0.3; if l == 0 { let k = t.r.of(&[PUMP, PUMP, SLIDE]); let c = shoe(k, &mut t.r); t.pair(k, s, (i as f32 - (n - 1) as f32 * 0.5) * 0.38, 0.2, z, 0.5, c); } else { let q = 1.0 + t.r.f() * 0.2; t.put(BAG, s, (i as f32 - (n - 1) as f32 * 0.5) * 0.38, 0.2, z, turn, q, c); } } }),
            Bay::Pictures => { let (c, f) = (self.back, PAINT); self.b(s, 0.0, 0.01, 0.0, w, 0.02, 2.5, c, f); let n = (w / 0.7).max(1.0) as i32; for (z, q) in [(1.92f32, 1.0f32), (1.08, 0.78)] { for i in 0..n { let c = self.r.of(&BOLD); let e = self.r.of(&EARTH); let c = if self.r.f() < 0.5 { c } else { e }; let j = (self.r.f() * 200.0) as u8; self.put(FRAME, s, (i as f32 - (n - 1) as f32 * 0.5) * 0.68, 0.02, z, 0.0, q, [c[0], c[1] ^ (j & 7), c[2] ^ (j >> 4)]); } } let (c, f) = (self.wood, self.fin); self.b(s, 0.0, 0.18, 0.0, w - 0.04, 0.34, 0.52, c, f); let k = self.r.of(&[VASE, BASKET_W]); let t = self.tint(); let t = dyed(k, t, &mut self.r); self.put(k, s, 0.0, 0.18, 0.52, 0.0, 0.8, t); }
            Bay::Mirror => { let (bc, wc, wf) = (self.back, self.wood, self.fin); self.b(s, 0.0, 0.01, 0.0, w, 0.02, 2.5, bc, PAINT); let q = (w - 0.16).min(0.9); self.b(s, 0.0, 0.03, 0.16, q + 0.08, 0.03, 2.08, wc, wf); self.b(s, 0.0, 0.048, 0.2, q, 0.01, 2.0, [196, 206, 208], MIRROR); for (x, z, w, h) in [(0.0, 0.2, q, 0.022), (0.0, 2.178, q, 0.022), (q * 0.5 - 0.011, 0.2, 0.022, 2.0), (0.011 - q * 0.5, 0.2, 0.022, 2.0f32)] { self.b(s, x, 0.0545, z, w, 0.003, h, [140, 150, 153], MIRROR); } for x in [-0.5f32, 0.5] { self.b(s, x * (q + 0.02), 0.05, 0.2, 0.014, 0.014, 2.0, WARM, LAMP); } }
            Bay::Poster => { let (c, wc, wf) = (self.back, self.wood, self.fin); self.b(s, 0.0, 0.012, 0.0, w, 0.024, 2.5, c, PAINT); let q = (w - 0.12).min(1.08); let id = if self.r.f() < 0.5 { POSTER } else { POSTER_B }; if self.bill(id).is_some() { self.b(s, 0.0, 0.035, 1.42 - q * 0.667 - 0.03, q + 0.06, 0.04, q * 1.333 + 0.06, DARK, SATIN); self.sign(s, 0.0, 0.058, 1.42, q, q * 1.333, id); } self.b(s, 0.0, 0.16, 0.0, w - 0.04, 0.3, 0.45, wc, wf); }
            Bay::Screens => { let (c, wc, wf) = (self.back, self.wood, self.fin); self.b(s, 0.0, 0.02, 0.0, w, 0.04, 2.5, c, PAINT); for (z, k) in [(1.72f32, 1.0f32), (0.98, 1.0)] { let q = (w - 0.08) * k; self.b(s, 0.0, 0.065, z, q, 0.05, q * 0.6, [14, 14, 16], GLOSS); let c = [(self.r.f() * 255.0) as u8, (self.r.f() * 255.0) as u8, 128]; st.thing(&mut self.f, s, stock::PANEL, 0.0, 0.0925, z + 0.022, 0.0, q - 0.044, c); } self.b(s, 0.0, 0.2, 0.0, w - 0.03, 0.38, 0.5, wc, wf); self.b(s, 0.0, 0.36, 0.52, (w - 0.3).max(0.4), 0.08, 0.07, [20, 20, 22], SATIN); }
            // the large machines: 0 a fridge, 1 washers one on another, 2 a cooker under its hood
            Bay::White(v) => {
                let (c, f) = (self.back, PAINT); self.b(s, 0.0, 0.01, 0.0, w, 0.02, 2.5, c, f);
                match v {
// a fridge, and a wine cooler, an oven and a small oven one on another in a tall housing
                    0 => {
                        self.own(home::FRIDGE, s, -0.297, 0.36, 0.0, 0.0, 1.0); let x = 0.316; let (hc, hf) = (WHITE, SATIN); self.b(s, x, 0.17, 0.0, 0.6, 0.32, 0.1, DARK, SATIN); for e in [-0.303f32, 0.303] { self.b(s, x + e, 0.19, 0.0, 0.014, 0.36, 2.42, hc, hf); }
                        for z in [1.094f32, 1.662, 2.118] { self.b(s, x, 0.19, z, 0.6, 0.35, 0.014, hc, hf); } self.b(s, x, 0.19, 2.132, 0.6, 0.35, 0.288, hc, hf); self.b(s, x, 0.37, 2.15, 0.59, 0.016, 0.262, [70, 72, 76], SATIN);
                        for (k, z) in [(home::WINE, 0.1f32), (home::OVEN, 1.11), (home::OVEN_SMALL, 1.678)] { self.oven(k, s, x, 0.205, z); }
                    }
                    1 => {
                        self.own(home::WASHER, s, -0.296, 0.32, 0.0, 0.0, 0.9); self.cooker(s, 0.316, 0.33, 0.0); let (wc, wf) = (self.wood, self.fin);
                        for z in [1.26f32, 1.72] { self.b(s, 0.0, 0.2, z, w - 0.04, 0.4, 0.03, wc, wf); self.b(s, 0.0, 0.36, z - 0.006, w - 0.1, 0.014, 0.006, WARM, LAMP); for x in [-0.3f32, 0.3] { let c = self.r.of(&ENAMEL); let t = (self.r.f() - 0.5) * 0.1; self.f.put(stock::FIRST_MESH + home::MICROWAVE, s, x, 0.21, z + 0.03, t, 1.0, c); } }
                    }
                    _ => {
                        self.own(home::RANGE, s, 0.0, 0.345, 0.0, 0.0, 1.0); for e in [-1.0f32, 1.0] { let x = e * (w * 0.25 + 0.217); let d = w * 0.5 - 0.436; self.b(s, x, 0.31, 0.0, d, 0.6, 0.88, WHITE, SATIN); self.b(s, x, 0.315, 0.88, d, 0.62, 0.03, [58, 58, 62], GLOSS); }
                        self.own(home::CASSEROLE, s, -0.24, 0.42, 0.926, 0.35, 1.0); self.own(home::SAUCEPAN, s, 0.25, 0.44, 0.926, 0.5, 1.1);
                        self.b(s, 0.0, 0.26, 1.72, 0.9, 0.5, 0.06, STEEL, METAL); self.b(s, 0.0, 0.16, 1.78, 0.28, 0.28, 0.72, STEEL, METAL); self.b(s, 0.0, 0.26, 1.714, 0.5, 0.1, 0.006, WARM, LAMP);
                    }
                }
                self.head(s, w, 0.06, 2.42);
            }
            // folded prints, a shelf a family of colours, the brass edge between
            Bay::Folds => self.shelved(s, w, 0.34, 2.24, 7, |t, z, gap, _| { let n = ((w - 0.08) / 0.31) as i32; let run = t.r.f(); for i in 0..n { let high = ((gap - 0.07) / 0.05) as i32; let high = high - (t.r.f() * 1.6) as i32; for j in 0..high.max(1) { let p = if t.r.f() < 0.55 { run } else { t.r.f() }; let e = (t.r.f() - 0.5) * 0.03; st.thing(&mut t.f, s, stock::WAX_FOLD, (i as f32 - (n - 1) as f32 * 0.5) * 0.31, 0.19, z + j as f32 * 0.049, e, 1.0, [(p * 254.0) as u8, 0, 0]); } } }),
            Bay::Lengths => { let (c, wc, wf) = (self.back, self.wood, self.fin); self.b(s, 0.0, 0.012, 0.0, w, 0.024, 2.5, c, PAINT); for z in [2.32f32, 1.2] { self.b(s, 0.0, 0.17, z, w - 0.04, 0.03, 0.03, GOLD, METAL); let n = ((w - 0.06) / 0.4) as i32; for i in 0..n { let p = self.r.f(); st.thing(&mut self.f, s, stock::WAX_HUNG, (i as f32 - (n - 1) as f32 * 0.5) * 0.4, 0.17, z + 0.02, 0.0, 0.98, [(p * 254.0) as u8, 0, 0]); } } self.b(s, 0.0, 0.17, 0.0, w - 0.02, 0.32, 0.1, wc, wf); }
            Bay::Bolts => { let (c, wc, wf) = (self.back, self.wood, self.fin); self.b(s, 0.0, 0.012, 0.0, w, 0.024, 2.5, c, PAINT); self.b(s, 0.0, 0.2, 0.0, w - 0.02, 0.36, 0.1, wc, wf); self.b(s, 0.0, 0.2, 1.42, w - 0.02, 0.36, 0.03, wc, wf); let n = ((w - 0.06) / 0.135) as i32; let wax = self.fin == WOOD && self.wood == [120, 72, 40]; for i in 0..n { let x = (i as f32 - (n - 1) as f32 * 0.5) * 0.135; if wax { let p = self.r.f(); st.thing(&mut self.f, s, stock::WAX_ROLL, x, 0.2, 0.1, 0.0, 1.0, [(p * 254.0) as u8, 0, 0]); } else { let c = self.r.of(&fit::SUITS); let p = self.r.of(&[0u8, 3, 4, 0]); self.put(BOLT, s, x, 0.2, 0.1, 0.0, 1.0, dye(c, p)); } } for i in 0..((w - 0.1) / 0.3) as i32 { let x = (i as f32 + 0.5) * 0.3 - w * 0.5 + 0.05; for j in 0..5 { let c = self.r.of(&fit::SHIRTS); self.f.put(fit::FOLDED, s, x, 0.2, 1.45 + j as f32 * 0.036, 0.0, 1.0, dye(c, 3)); } } }
            // lit boxes in the wall, a frame round each
            Bay::Niches => {
                let (c, wc) = (self.back, self.wood); let (y0, dep) = (0.03, 0.26); self.b(s, 0.0, 0.01, 0.0, w, 0.02, 2.6, c, PAINT); self.b(s, 0.0, y0 + dep * 0.5, 0.0, w, dep, 0.86, wc, SATIN); self.b(s, 0.0, y0 + dep * 0.5, 2.24, w, dep, 0.36, wc, SATIN); self.b(s, 0.0, y0 + dep * 0.5, 1.51, w, dep, 0.08, wc, SATIN);
                let n = (w / 0.62).max(1.0) as i32; let p = w / n as f32; for i in 0..=n { self.b(s, i as f32 * p - w * 0.5, y0 + dep * 0.5, 0.86, 0.07, dep, 1.4, wc, SATIN); }
                for j in 0..2 { for i in 0..n { let (x, z) = ((i as f32 + 0.5) * p - w * 0.5, 0.86 + j as f32 * 0.73); let (q, h) = (p - 0.07, 0.65); let velvet = self.r.of(&JEWEL); self.b(s, x, 0.028, z, q, 0.016, h, velvet, CLOTH); self.b(s, x, 0.15, z, q, 0.24, 0.012, velvet, CLOTH); self.b(s, x, 0.2, z + h - 0.01, q - 0.04, 0.03, 0.008, WARM, LAMP);
                    for (a, b, e, g) in [(0.0, -0.004, q + 0.03, 0.014), (0.0, h - 0.01, q + 0.03, 0.014)] { self.b(s, x + a, y0 + dep + 0.004, z + b, e, 0.012, g, GOLD, METAL); } for e in [-0.5f32, 0.5] { self.b(s, x + e * (q + 0.016), y0 + dep + 0.004, z, 0.014, 0.012, h, GOLD, METAL); }
                    let k = if j == 1 { BUST } else { self.r.of(&[RINGS, BUST, WATCH]) }; let c = self.r.of(&JEWEL); if k == WATCH { for e in [-0.12f32, 0.0, 0.12] { let c = self.r.of(&HIDES); self.put(WATCH, s, x + e, 0.16, z + 0.012, 0.0, 1.15, c); } } else { for e in if k == RINGS { &[-0.1f32, 0.1][..] } else { &[0.0f32][..] } { self.put(k, s, x + e, 0.15, z + 0.012, 0.0, 1.25, c); } }
                    let a = |e: f32, v: f32| s.at(x + e * q * 0.5, y0 + dep, z + v); self.pane([a(1.0, 0.0), a(-1.0, 0.0), a(-1.0, h), a(1.0, h)]); } }
            }
            // white boards that lean, the watches on pegs up them
            Bay::Watches => { let (c, wc) = (self.back, self.wood); self.b(s, 0.0, 0.012, 0.0, w, 0.024, 2.6, c, PAINT); self.b(s, 0.0, 0.17, 0.0, w, 0.32, 0.72, wc, SATIN); let n = (w / 0.58).max(1.0) as i32; let p = w / n as f32; for i in 0..n { let x = (i as f32 + 0.5) * p - w * 0.5; self.b(s, x, 0.07, 0.8, p - 0.09, 0.07, 1.5, WHITE, SATIN); self.b(s, x, 0.04, 0.78, p - 0.05, 0.012, 1.54, WARM, GLOWS); for j in 0..5 { let z = 0.92 + j as f32 * 0.26; let run = self.tint(); self.b(s, x, 0.125, z - 0.014, p - 0.13, 0.045, 0.006, STEEL, METAL); for e in -1..=1 { let c = if self.r.f() < 0.5 { run } else { self.tint() }; self.put(WATCH, s, x + e as f32 * 0.12, 0.128, z - 0.008, 0.0, 1.12, c); } } } }
            Bay::Heads => self.shelved(s, w, 0.36, 2.24, 4, |t, z, _, _| { let n = ((w - 0.08) / 0.34) as i32; for i in 0..n { let c = t.tint(); let turn = (t.r.f() - 0.5) * 0.5; t.put(WIG, s, (i as f32 - (n - 1) as f32 * 0.5) * 0.34, 0.18, z, turn, 1.12, dye(c, 7)); } }),
            // a chair before a tall arched mirror with its light round it
            Bay::Station => {
                let (c, wc, wf) = (self.back, self.wood, self.fin); self.b(s, 0.0, 0.012, 0.0, w, 0.024, 2.75, c, PAINT); let r = ((w - 0.3) * 0.5).min(0.4); arch(&mut self.m, s, r, 0.98, 1.9);
                self.b(s, 0.0, 0.2, 0.78, w - 0.1, 0.36, 0.045, wc, wf); self.b(s, 0.0, 0.2, 0.52, w - 0.24, 0.3, 0.26, wc, wf); for i in 0..2 { self.b(s, (i as f32 - 0.5) * (w - 0.24) * 0.5, 0.353, 0.61, 0.16, 0.012, 0.012, GOLD, METAL); }
                st.row(&mut self.f, s, 0.32, 0.3, 0.825, st.pick(stock::CARE, &mut Rng::new(self.taken.len() as u32 + 5)), [0.3, 0.3, 0.1], 3, 0.0, &mut self.r); let c = self.tint(); self.put(WIG, s, -0.38, 0.2, 0.825, 0.2, 0.9, dye(c, 7));
                chair(&mut self.m, &Spot { o: s.at(0.0, 1.05, 0.0), d: s.d }); self.f.stop(s, 0.0, 1.05, 0.62, 0.62); let q = s.at(0.0, 1.05, 0.0); self.taken.push([q[0], q[1], 0.75]);
            }
            Bay::Basin => { let (c, wc, wf) = (self.back, self.wood, self.fin); self.b(s, 0.0, 0.012, 0.0, w, 0.024, 1.3, c, TILED); self.b(s, 0.0, 0.012, 1.3, w, 0.024, 1.2, c, PAINT); self.b(s, 0.0, 0.17, 1.55, w - 0.1, 0.3, 0.03, wc, wf); st.shelf(&mut self.f, s, 0.3, 1.58, [0.3, 0.24], stock::CARE, w - 0.12, &mut self.r); let q = Spot { o: s.at(0.0, 0.42, 0.0), d: s.d }; basin(&mut self.m, &q); chair(&mut self.m, &Spot { o: s.at(0.0, 1.0, 0.0), d: [-s.d[0], -s.d[1]] }); self.f.stop(s, 0.0, 0.7, 0.62, 1.2); }
            // a window to be served at
            // loudspeakers, a pair standing on the pair that plays the low notes
            Bay::Loud => {
                let (c, wc, wf) = (self.back, self.wood, self.fin); self.b(s, 0.0, 0.012, 0.0, w, 0.024, 2.5, c, SLATS); self.b(s, 0.0, 0.25, 0.0, w, 0.5, 0.12, wc, wf);
                for x in [-0.3f32, 0.3] { self.own(home::SUB, s, x, 0.26, 0.12, 0.0, 0.9); self.own(home::SPEAKER, s, x, 0.25, 0.588, x * -0.3, 1.0); self.own(home::SPEAKER, s, x, 0.25, 0.96, x * -0.3, 1.0); }
                self.b(s, 0.0, 0.2, 1.56, w - 0.04, 0.36, 0.03, wc, wf); for x in [-0.34f32, 0.34] { self.own(home::SPEAKER, s, x, 0.2, 1.59, 0.0, 0.8); } self.head(s, w, 0.055, 2.3);
            }
            Bay::Slats => { let (wc, wf) = (self.wood, self.fin); self.b(s, 0.0, 0.015, 0.0, w, 0.03, 2.7, wc, if wf == WOOD { WOOD } else { SLATS }); }
            Bay::Suits => {
                let (bc, wc, wf) = (self.back, self.wood, self.fin); self.b(s, 0.0, 0.012, 0.0, w, 0.024, 2.4, bc, PAINT); for e in [-0.5f32, 0.5] { self.b(s, e * (w - 0.04), 0.2, 0.0, 0.03, 0.36, 2.4, wc, wf); } self.b(s, 0.0, 0.2, 2.4, w, 0.4, 0.04, wc, wf); self.b(s, 0.0, 0.36, 2.388, w - 0.1, 0.03, 0.012, WARM, LAMP);
                let sport = self.tints.len() == SPORT.len(); for z in [2.2f32, 1.16] { self.b(s, 0.0, 0.24, z, w - 0.06, 0.025, 0.025, STEEL, METAL); let mut x = -w * 0.5 + 0.1; let mut c = self.r.of(&fit::SUITS); while x < w * 0.5 - 0.1 { if self.r.f() < 0.25 { c = if sport { self.tint() } else { self.r.of(&fit::SUITS) }; } let p = if sport { 0 } else { self.r.of(&[0u8, 0, 3]) }; let t = PI * 0.5 + (self.r.f() - 0.5) * 0.14; if z > 2.0 && !sport { self.put(fit::JACKET, s, x, 0.24, z, t, 0.98, dye(c, p)); x += 0.07; } else { let n = c[0] as usize + c[2] as usize; let l: &[usize] = if !sport { &TROUSERS_ } else if z > 2.0 { &KIT } else { &[home::WEAR_SHORTS, stock::WEAR + 9] }; self.worn(l[n % l.len()], s, x, 0.24, z, t, 0.98); x += 0.088; } } }
            }
            Bay::Hung(a, b) => { let (h, low) = (2.42, if a == Wear::Frocks { 0.86 } else { 1.14 }); self.carcass(s, w, 0.42, h); for (z, k) in [(2.24f32, a), (low, b)] { self.rod(s, w - 0.06, 0.24, z); self.hang(s, -w * 0.5 + 0.1, w * 0.5 - 0.1, 0.24, z, k); } }
            Bay::Piles => { let jeans = self.tints.len() == DENIMS.len(); self.shelved(s, w, 0.38, 2.42, 7, |t, z, gap, _| { let n = ((w - 0.1) / 0.31) as i32; let pal: &[C] = if jeans { &fit::DENIM } else { &fit::SHIRTS }; let run = t.r.of(pal); let p = if jeans { 0 } else { t.r.of(&[0u8, 0, 3, 4]) }; let most = ((gap - 0.07) / 0.036) as i32; for i in 0..n { let c = if t.r.f() < 0.35 { t.r.of(pal) } else { run }; for j in 0..(most - (t.r.f() * 3.0) as i32).max(1) { let (dx, e) = ((t.r.f() - 0.5) * 0.012, (t.r.f() - 0.5) * 0.05); t.put(fit::FOLDED, s, (i as f32 - (n - 1) as f32 * 0.5) * 0.31 + dx, 0.2, z + j as f32 * 0.036, e, 1.0, dye(c, p)); } } }); }
            Bay::Consult => { let (c, wc) = (self.back, self.u.ink); let oak = [178, 142, 100]; self.b(s, 0.0, 0.012, 0.0, w, 0.024, 2.7, c, PAINT); self.b(s, 0.0, 0.026, 0.0, w, 0.008, 1.0, self.wood, SATIN); for x in [-0.47f32, 0.47] { self.b(s, x, 0.05, 0.0, 0.06, 0.08, 2.16, WHITE, SATIN); } self.b(s, 0.0, 0.05, 2.1, 1.0, 0.08, 0.06, WHITE, SATIN); self.b(s, 0.0, 0.05, 0.005, 0.88, 0.044, 2.09, oak, WOOD); self.b(s, 0.27, 0.075, 1.1, 0.12, 0.006, 0.8, [190, 206, 212], GLOSS); self.b(s, 0.36, 0.1, 1.02, 0.12, 0.02, 0.02, STEEL, METAL); self.b(s, 0.0, 0.075, 0.02, 0.84, 0.004, 0.2, STEEL, ANODISED); self.b(s, 0.0, 0.05, 2.28, 0.9, 0.05, 0.18, wc, SATIN); self.sign(s, 0.0, 0.0765, 2.37, 0.86, 0.1075, HEAD); }
            // a few shown full face, the rest of them hung to the side; shoes or piles under
            Bay::Faced(k) => {
                self.carcass(s, w, 0.42, 2.42); self.rod(s, w - 0.06, 0.24, 2.22); let e = 0.05;
                let (c, p) = self.cloth(k); if k == Wear::Suits { self.put(SUIT, s, -w * 0.5 + 0.38, 0.32, 2.22, 0.0, 1.0, dye(c, p)); } else { let i = self.r.of(rail(k)); self.worn(i, s, -w * 0.5 + 0.38, 0.34, 2.22, 0.0, 1.04); }
                self.hang(s, -w * 0.5 + 0.7, w * 0.5 - 0.1, 0.24, 2.22, k); let z = if k == Wear::Frocks { 0.72 } else { 1.04 }; self.board(s, w, 0.4, z, true); let n = ((w - 0.1) / 0.31) as i32; for i in 0..n { let (c, p) = self.cloth(Wear::Shirts); for j in 0..3 + (self.r.f() * 3.0) as i32 { self.put(fit::FOLDED, s, (i as f32 - (n - 1) as f32 * 0.5) * 0.31, 0.2, z + j as f32 * 0.036, e * (j % 3) as f32 - e, 1.0, dye(c, p)); } }
                self.board(s, w, 0.4, 0.5, true); let men = matches!(k, Wear::Suits | Wear::Shirts); for z in [0.09f32, 0.5] { for i in 0..n { let q = if men { self.r.of(&[BROGUE, BROGUE, TRAINER]) } else { self.r.of(&[PUMP, TRAINER, SLIDE, PUMP]) }; let c = shoe(q, &mut self.r); self.pair(q, s, (i as f32 - (n - 1) as f32 * 0.5) * 0.31, 0.22, z, 0.45, c); } }
            }
            // what the painters left
            Bay::Tools => { self.b(s, 0.0, 0.012, 0.0, w, 0.024, 2.2, [198, 170, 126], WOOD); let c = self.r.of(&BOLD); for i in 0..3 { let p = s.at(-0.3 + i as f32 * 0.26, 0.35, 0.0); fit::skin(&mut self.m, &[fit::ring([p[0], p[1], p[2] + 0.26], 0.105, 0.105, 14, 0.0, 0.0), fit::ring(p, 0.1, 0.1, 14, 0.0, 0.0)], WHITE, SATIN); let q = fit::ring([p[0], p[1], p[2] + 0.245], 0.1, 0.1, 14, 0.0, 0.0); for j in 1..13 { self.m.tri(q[0], q[j], q[j + 1], if i == 1 { c } else { [226, 224, 216] }, GLOSS); } } }
        }
    }

    fn rod(&mut self, s: &Spot, w: f32, y: f32, z: f32) { let (a, b) = (s.at(-w * 0.5, y, z), s.at(w * 0.5, y, z)); wares::tube(&mut self.m, &[a, b], &[0.0125], 8, STEEL, METAL); }
    /// a colour and a pattern for a kind of clothes
    fn cloth(&mut self, k: Wear) -> (C, u8) { match k { Wear::Suits | Wear::Trousers => (self.r.of(&fit::SUITS), self.r.of(&[0, 0, 3])), Wear::Jeans => (self.r.of(&fit::DENIM), 0), Wear::Shirts => (self.r.of(&fit::SHIRTS), self.r.of(&[0, 0, 3, 4])), _ => (self.tint(), self.r.of(&[0, 0, 5, 4, 3])) } }
    /// a rail filled: in runs of one thing, as a shop hangs them
    fn hang(&mut self, s: &Spot, x0: f32, x1: f32, y: f32, z: f32, k: Wear) {
        let (mut x, mut left, mut c, mut own) = (x0, 0, dye([0; 3], 0), 0);
        while x < x1 {
            if left == 0 { let (a, b) = self.cloth(k); c = dye(a, b); if k != Wear::Suits { own = self.r.of(rail(k)); } left = 3 + (self.r.f() * 5.0) as i32; } left -= 1;
            let (t, q) = (PI * 0.5 + (self.r.f() - 0.5) * 0.16, 0.95 + self.r.f() * 0.05);
            if k == Wear::Suits { self.put(fit::JACKET, s, x, y, z, t, q, c); } else { self.worn(own, s, x, y, z, t, q); }
            x += match k { Wear::Suits => 0.078, Wear::Frocks => 0.095, _ => 0.086 } * (0.85 + self.r.f() * 0.4);
        }
    }
    /// something on its own hanger, its hook over a rail at `z`: made no longer than what is under it leaves
    #[allow(clippy::too_many_arguments)]
    fn worn(&mut self, k: usize, s: &Spot, x: f32, y: f32, z: f32, turn: f32, size: f32) { let h = self.st.mesh[k][1].max(0.1); self.own(k, s, x, y, z + 0.012, turn, size.min((z - 0.13) / h)); }
    /// an oven, or a cooler, with the glass of its door
    fn oven(&mut self, k: usize, s: &Spot, x: f32, y: f32, z: f32) {
        self.own(k, s, x, y, z, 0.0, 1.0); let (a, b, lo, hi) = match k { home::WINE => (-0.237, 0.237, 0.175, 0.927), home::OVEN => (-0.237, 0.237, 0.065, 0.375), _ => (-0.171, 0.238, 0.063, 0.375) };
        let q = |a: f32, h: f32| s.at(x + a, y + 0.168, z + h); self.pane([q(b, lo), q(a, lo), q(a, hi), q(b, hi)]);
    }

    /// a cooker made of what is sharp already: the oven built in under the hob, as wide as the old one (0.6 m), its worktop at 0.9
    fn cooker(&mut self, s: &Spot, x: f32, y: f32, z: f32) {
        self.b(s, x, y - 0.02, z, 0.58, 0.5, 0.1, DARK, SATIN); for e in [-0.303f32, 0.303] { self.b(s, x + e, y, z + 0.1, 0.014, 0.58, 0.756, WHITE, SATIN); }
        for (h, t) in [(0.1f32, 0.014f32), (0.664, 0.192)] { self.b(s, x, y, z + h, 0.594, 0.57, t, WHITE, SATIN); } self.b(s, x, y + 0.292, z + 0.674, 0.584, 0.016, 0.172, [72, 76, 80], SATIN);
        self.b(s, x, y - 0.276, z + 0.1, 0.6, 0.012, 0.756, WHITE, SATIN); self.b(s, x, y, z + 0.856, 0.62, 0.62, 0.03, [214, 210, 202], MARBLED);
        self.oven(home::OVEN, s, x, y + 0.11, z + 0.114); self.own(home::HOB, s, x, y, z + 0.832, 0.0, 1.0);
    }

    /// what a stand takes up, half of it each way, and whether both its long sides are walked by
    fn size(k: Stand) -> [f32; 2] { match k { Stand::Gondola(_) => [1.24, 0.8], Stand::Table(..) => [1.5, 0.85], Stand::Case(_) => [1.3, 0.55], Stand::Bed => [2.7, 2.3], Stand::Hobs => [1.95, 0.72], Stand::Lounge => [2.2, 2.0], Stand::Bench => [1.4, 0.55], Stand::WaxTable => [1.9, 0.95], Stand::Island(_) => [1.24, 0.72], Stand::Block => [1.95, 0.7], Stand::Weights => [1.4, 0.55], Stand::Heaps => [0.9, 0.9], Stand::Works => [1.6, 0.9], Stand::Cutting => [1.9, 0.95], Stand::Figures(_) => [1.5, 0.7], Stand::Rail(_) => [1.6, 0.6], Stand::Folded => [1.7, 0.95], Stand::Waiting => [2.15, 1.45], Stand::None => [0.0; 2] } }
    fn stand(&mut self, k: Stand, s: &Spot) {
        let st = self.st; let (wc, wf, a) = (self.wood, self.fin, self.u.accent); let turned_s = Spot { o: s.o, d: [-s.d[0], -s.d[1]] };
        match k {
            Stand::Gondola(d) | Stand::Island(d) => {
                let tall = matches!(k, Stand::Gondola(_)); let (h, n) = if tall { (1.42, 4) } else { (0.98, 2) }; let dep = if tall { 0.38 } else { 0.32 };
                self.b(s, 0.0, 0.0, 0.0, 1.24, dep * 2.0, 0.09, DARK, SATIN); self.b(s, 0.0, 0.0, 0.09, 1.2, 0.03, h - 0.09, self.back, PAINT); self.b(s, 0.0, 0.0, h, 1.24, if tall { 0.12 } else { dep * 2.0 }, 0.035, wc, wf);
                for e in [-0.605f32, 0.605] { self.b(s, e, 0.0, 0.09, 0.03, dep * 2.0, h - 0.09, wc, wf); }
                for p in [*s, turned_s] { for l in 0..n { let gap = (h - 0.1) / n as f32; let z = 0.1 + l as f32 * gap; self.b(&p, 0.0, dep * 0.5, z - 0.02, 1.18, dep - 0.02, 0.02, wc, wf); st.shelf(&mut self.f, &p, dep - 0.02, z, [gap - 0.035, dep - 0.05], d, 1.18, &mut self.r); if l > 0 { market::prices(&mut self.m, &p, dep - 0.008, z - 0.034, &mut self.r); } } }
                if !tall { for p in [*s, turned_s] { let i = st.pick(d, &mut self.r); st.row(&mut self.f, &p, -0.28, 0.24, h + 0.035, i, [0.5, 0.32, 0.18], 5, 0.0, &mut self.r); let i = st.pick(d, &mut self.r); st.row(&mut self.f, &p, 0.3, 0.24, h + 0.035, i, [0.44, 0.32, 0.18], 5, 0.0, &mut self.r); } }
                self.f.stop(s, 0.0, 0.0, 1.24, dep * 2.0);
            }
            // two levels, the lower under the edge of the upper; what is on them faces both ways
            Stand::Table(ks, step) => {
                self.b(s, 0.0, 0.0, 0.74, 1.5, 0.85, 0.045, wc, wf); self.b(s, 0.0, 0.0, 0.2, 1.36, 0.7, 0.03, wc, wf); for (x, y) in [(-0.7, -0.37), (0.7, -0.37), (0.7, 0.37), (-0.7, 0.37f32)] { self.b(s, x, y, 0.0, 0.045, 0.045, 0.74, DARK, SATIN); }
                let riser = self.r.f() < 0.6; if riser { self.b(s, 0.0, 0.0, 0.785, 0.7, 0.34, 0.16, WHITE, SATIN); }
                let n = (1.36 / step) as i32; for p in [*s, turned_s] { let run = self.tint(); for i in 0..n { let kk = ks[i as usize % ks.len()]; let c = if self.r.f() < 0.5 { run } else { self.tint() }; let c = dyed(kk, c, &mut self.r); let x = (i as f32 - (n - 1) as f32 * 0.5) * step; if riser && x.abs() < 0.34 && SIZES[kk - wares::FIRST] > 0.2 { continue; } let turn = turned(kk, &mut self.r); self.put(kk, &p, x, 0.28, 0.785, turn, (0.5 / SIZES[kk - wares::FIRST]).min(1.0), c); if i % 2 == 0 && step > 0.2 { let c = self.tint(); let c = dyed(kk, c, &mut self.r); self.put(kk, &p, x, 0.16, 0.23, turn, (0.45 / SIZES[kk - wares::FIRST]).min(1.0), c); } } }
                if riser { let kk = ks[0]; let c = self.tint(); let c = dyed(kk, c, &mut self.r); let t = if self.r.f() < 0.5 { 0.0 } else { PI }; self.put(kk, s, 0.0, 0.0, 0.945, t, 1.0, c); }
                self.f.stop(s, 0.0, 0.0, 1.5, 0.85);
            }
            Stand::Case(k) => { self.case(s, 0.0, 0.0, 1.3, k); self.f.stop(s, 0.0, 0.0, 1.3, 0.5); }
            // one of six, a table each side of its head where there is one to go with it, its price at its foot
            Stand::Bed => {
                let n = self.beds; self.beds += 1; let k = [home::BED_QUILT, home::BED_GILT, home::BED_RIBBED, home::BED_GREY, home::BED_STRIPE, home::BED_SATIN][(n + self.seed) % 6]; let z = home::SIZE[k - home::BED_QUILT];
                self.own(k, s, 0.0, 0.0, 0.0, if matches!(k, home::BED_QUILT | home::BED_GILT | home::BED_STRIPE) { PI } else { 0.0 }, 1.0); let t = match k { home::BED_GILT => home::STAND_GILT, home::BED_STRIPE | home::BED_GREY | home::BED_SATIN => home::STAND_ROUND, _ => home::BEDSIDE }; let q = home::SIZE[t - home::BED_QUILT];
                for e in [-1.0f32, 1.0] { let (x, y) = (e * (z[0] * 0.5 + q[0] * 0.5 + 0.03), -z[2] * 0.5 + q[2] * 0.5 + 0.06); self.own(t, s, x, y, 0.0, 0.0, 1.0); if t != home::STAND_GILT && e > 0.0 { let c = self.r.of(&EARTH); self.put(LAMP_T, s, x, y, if t == home::BEDSIDE { 0.65 } else { 0.46 }, 0.0, 0.85, c); } }
                let y = z[2] * 0.5 + 0.16; self.b(s, 0.0, y, 0.0, 0.2, 0.16, 0.012, DARK, SATIN); self.b(s, 0.0, y, 0.012, 0.02, 0.02, 0.7, STEEL, METAL); self.b(s, 0.0, y, 0.7, 0.2, 0.012, 0.264, WHITE, PAINT); let id = if n % 2 == 0 { POSTER } else { POSTER_B }; self.sign(s, 0.0, y + 0.0068, 0.832, 0.19, 0.253, id);
                self.f.stop(s, 0.0, 0.0, z[0], z[2]); self.f.stop(s, 0.0, -z[2] * 0.5 + 0.25, z[0] + q[0] * 2.0 + 0.06, 0.5);
            }
            Stand::Lounge => {
                let c = self.r.of(&[[142, 50, 52], [70, 86, 98], [196, 182, 160], [92, 106, 82], [58, 60, 66]]); let (m, f) = (&mut self.m, &mut self.f);
                s.boxed(m, 0.0, -0.62, 0.09, 2.1, 0.82, 0.22, c, CLOTH); puff(m, s, 0.0, -0.96, 0.12, 1.06, 0.12, 0.72, c); for x in [-0.98f32, 0.98] { puff(m, s, x, -0.6, 0.12, 0.11, 0.44, 0.5, c); } for x in [-0.44f32, 0.44] { puff(m, s, x, -0.55, 0.3, 0.44, 0.38, 0.17, c); puff(m, s, x, -0.82, 0.44, 0.42, 0.11, 0.42, c); }
                for (x, y) in [(-0.95, -0.95), (0.95, -0.95), (0.95, -0.28), (-0.95, -0.28f32)] { s.boxed(m, x, y, 0.0, 0.05, 0.05, 0.1, [70, 50, 36], WOOD); }
                for x in [-0.7f32, 0.7] { let c = self.r.of(&EARTH); let p = self.r.of(&[0u8, 4, 3, 5]); f.put(CUSHION, s, x, -0.6, 0.48, -x * 0.4, 0.95, dye(c, p)); }
                s.boxed(m, 0.0, 0.1, 0.0, 2.3, 1.7, 0.012, [190, 176, 154], CARPET); s.boxed(m, 0.0, 0.42, 0.36, 1.05, 0.58, 0.035, wc, wf); for (x, y) in [(-0.47, 0.19), (0.47, 0.19), (0.47, 0.65), (-0.47, 0.65f32)] { s.boxed(m, x, y, 0.0, 0.04, 0.04, 0.36, wc, wf); }
                let c = self.tint(); self.put(VASE, s, 0.2, 0.42, 0.395, 0.0, 0.8, c); self.b(s, 1.32, -0.7, 0.0, 0.4, 0.4, 0.5, wc, wf); let c = self.tint(); self.put(LAMP_T, s, 1.32, -0.7, 0.5, 0.0, 1.0, c); self.f.stop(s, 0.0, -0.6, 2.2, 0.9); self.f.stop(s, 0.0, 0.42, 1.05, 0.58);
            }
            Stand::Bench => { let c = if self.tints.len() == SPORT.len() { a } else { [92, 72, 58] }; let m = &mut self.m; puff(m, s, 0.0, 0.0, 0.32, 0.68, 0.23, 0.13, c); s.boxed(m, 0.0, 0.0, 0.29, 1.3, 0.4, 0.03, wc, wf); for (x, y) in [(-0.58, -0.15), (0.58, -0.15), (0.58, 0.15), (-0.58, 0.15f32)] { s.boxed(m, x, y, 0.0, 0.035, 0.035, 0.29, STEEL, METAL); } let k = if self.tints.len() == SPORT.len() { TRAINER } else { self.r.of(&[BROGUE, PUMP, TRAINER]) }; let c = shoe(k, &mut self.r); self.pair(k, s, 0.3, 0.42, 0.0, 0.4, c); self.f.stop(s, 0.0, 0.0, 1.36, 0.46); }
            Stand::WaxTable => {
                self.b(s, 0.0, 0.0, 0.0, 1.9, 0.95, 0.74, wc, wf); self.b(s, 0.0, 0.0, 0.74, 1.96, 1.0, 0.035, wc, wf);
                for (j, p) in [*s, turned_s].into_iter().enumerate() { let run = self.r.f(); for i in 0..6 { let q = if self.r.f() < 0.5 { run } else { self.r.f() }; let high = 3 + (self.r.f() * 4.0) as i32; for l in 0..high { let e = (self.r.f() - 0.5) * 0.06; st.thing(&mut self.f, &p, stock::WAX_FOLD, (i as f32 - 2.5) * 0.31, 0.3, 0.775 + l as f32 * 0.049, e, 1.0, [(if self.r.f() < 0.7 { q } else { self.r.f() } * 254.0) as u8, 0, 0]); } } let _ = j; }
                for i in 0..3 { let q = self.r.f(); st.thing(&mut self.f, s, stock::WAX_FOLD, (i as f32 - 1.0) * 0.4, 0.0, 0.775, PI * 0.5, 1.0, [(q * 254.0) as u8, 0, 0]); } self.f.stop(s, 0.0, 0.0, 1.96, 1.0);
            }
            Stand::Block => {
                self.b(s, 0.0, -0.02, 0.0, 1.96, 0.7, 0.05, WHITE, SATIN); for x in [-0.65f32, 0.65] { self.own(home::WASHER, s, x, 0.0, 0.05, 0.0, 0.9); } self.cooker(s, 0.0, 0.0, 0.05); self.f.stop(s, 0.0, 0.0, 1.96, 0.7);
            }
            // two hobs let into a worktop, a pot on each
            Stand::Hobs => {
                self.b(s, 0.0, 0.0, 0.0, 1.84, 0.58, 0.09, DARK, SATIN); self.b(s, 0.0, 0.0, 0.09, 1.9, 0.66, 0.77, [58, 62, 66], SATIN); self.b(s, 0.0, 0.0, 0.86, 1.95, 0.72, 0.04, [214, 210, 202], MARBLED); for i in 0..4 { for p in [*s, turned_s] { self.b(&p, (i as f32 - 1.5) * 0.475, 0.333, 0.13, 0.462, 0.012, 0.7, [72, 76, 80], SATIN); } }
                for x in [-0.48f32, 0.48] { self.own(home::HOB, s, x, 0.0, 0.846, 0.0, 1.0); } self.own(home::CASSEROLE, s, 0.62, 0.13, 0.946, 0.5, 1.0); self.own(home::SAUCEPAN, s, -0.34, 0.13, 0.946, 0.4, 1.0); self.f.stop(s, 0.0, 0.0, 1.95, 0.72);
            }
            // dumbbells on three tiers: small ones in colours, a pair of each, then dark and steel ones, the heaviest at the foot
            Stand::Weights => {
                for (z, y, row) in [(0.16f32, 0.12f32, &[(3usize, 8i32)][..]), (0.5, 0.0, &[(2, 10)]), (0.84, -0.12, &[(0, 7), (1, 6)])] {
                    self.b(s, 0.0, y, z, 1.4, 0.26, 0.03, DARK, SATIN);
                    let gap = |kg: usize| home::SIZE[home::BELL_2 + kg - home::BED_QUILT][2] + 0.024;
                    let mut x = -row.iter().map(|q| gap(q.0) * q.1 as f32).sum::<f32>() * 0.5;
                    for &(kg, n) in row {
                        let first = (self.r.f() * BELLS.len() as f32) as usize;
                        for i in 0..n {
                            let (head, silver) = match kg { 0 | 1 => (BELLS[(first + i as usize / 2) % BELLS.len()], true), _ if i * 2 < n => ([44, 45, 49], true), 2 => ([150, 153, 158], false), _ => ([126, 30, 34], true) };
                            self.bell(s, x + gap(kg) * 0.5, y, z + 0.03, PI * 0.5, kg, head, silver); x += gap(kg);
                        }
                    }
                }
                for x in [-0.68f32, 0.68] { self.b(s, x, -0.12, 0.0, 0.05, 0.05, 1.0, DARK, SATIN); self.b(s, x, 0.0, 0.0, 0.05, 0.5, 0.05, DARK, SATIN); } self.f.stop(s, 0.0, 0.0, 1.4, 0.5);
            }
            // a wire bin of balls, or bears
            Stand::Heaps => { let bear = self.tints.len() != SPORT.len() && self.r.f() < 0.5; for z in [0.12f32, 0.34, 0.56, 0.76] { for (x, y, w, d) in [(0.0, 0.42, 0.86, 0.012), (0.0, -0.42, 0.86, 0.012), (0.42, 0.0, 0.012, 0.86), (-0.42, 0.0, 0.012, 0.86f32)] { self.b(s, x, y, z, w, d, 0.012, a, SATIN); } } for i in 0..7 { let e = (i as f32 - 3.0) * 0.14; for y in [-0.42f32, 0.42] { self.b(s, e, y, 0.0, 0.01, 0.01, 0.77, a, SATIN); self.b(s, y, e, 0.0, 0.01, 0.01, 0.77, a, SATIN); } } self.b(s, 0.0, 0.0, 0.1, 0.84, 0.84, 0.02, DARK, SATIN); self.b(s, 0.0, 0.0, 0.44, 0.82, 0.82, 0.02, DARK, SATIN); for l in 0..2 { for i in 0..3 - l { for j in 0..3 - l { let c = self.tint(); let t = self.r.f() * 6.0; let o = (2 - l) as f32 * 0.5; let p = [(i as f32 - o) * 0.26, (j as f32 - o) * 0.26]; let k = if bear { BEAR } else { BALL }; let c = dyed(k, c, &mut self.r); self.put(k, s, p[0], p[1], 0.46 + l as f32 * 0.17, t, 1.12, c); } } } self.f.stop(s, 0.0, 0.0, 0.9, 0.9); }
            // a ladder, dust sheets and a pile of board; in a photographer's, the machine that prints
            Stand::Works => {
                if self.wood == DARK { self.b(s, 0.0, 0.0, 0.0, 1.3, 0.6, 0.95, [226, 228, 230], SATIN); self.b(s, -0.2, 0.0, 0.95, 0.8, 0.5, 0.28, [70, 72, 76], SATIN); self.b(s, 0.42, 0.05, 0.95, 0.36, 0.42, 0.03, WHITE, SATIN); st.thing(&mut self.f, s, stock::MONITOR, 0.42, 0.0, 0.98, 0.0, 0.7, stock::shows(2)); self.own(home::KEYBOARD, s, 0.42, 0.19, 0.98, 0.0, 0.7); self.f.stop(s, 0.0, 0.0, 1.3, 0.6); return; }
                for e in [-0.25f32, 0.25] { for (y0, y1) in [(-0.45f32, -0.03f32), (0.45, 0.03)] { let (p, q) = (s.at(e, y0, 0.0), s.at(e * 0.7, y1, 1.9)); wares::tube(&mut self.m, &[p, q], &[0.022], 6, [222, 170, 40], SATIN); } } for i in 1..6 { let t = i as f32 / 6.5; self.b(s, 0.0, 0.45 - 0.42 * t, 1.9 * t, 0.5 - 0.15 * t, 0.09, 0.025, STEEL, METAL); }
                self.own(home::PALLET, s, 0.95, 0.1, 0.0, 0.06, 1.0); for i in 0..5 { self.b(s, 0.95 + (i % 2) as f32 * 0.02, 0.1, 0.124 + i as f32 * 0.03, 0.9, 1.6, 0.028, [206, 200, 188], PAINT); } self.b(s, -0.75, 0.0, 0.0, 0.8, 1.9, 0.006, [214, 218, 220], CLOTH); self.f.put(HAT, s, 0.9, 0.4, 0.272, 0.6, 1.0, [240, 190, 40]); self.f.stop(s, 0.0, 0.0, 0.6, 0.95);
            }
            Stand::Cutting => { self.b(s, 0.0, 0.0, 0.86, 1.9, 0.95, 0.05, wc, wf); for x in [-0.8f32, 0.8] { self.b(s, x, 0.0, 0.0, 0.1, 0.8, 0.86, wc, wf); } let c = self.r.of(&fit::SUITS); self.b(s, -0.1, 0.0, 0.91, 1.3, 0.8, 0.006, dye(c, 3), GARMENT); self.b(s, 0.1, 0.36, 0.917, 1.0, 0.04, 0.004, [240, 206, 70], SATIN); for i in 0..4 { let c = self.r.of(&fit::SUITS); self.put(fit::FOLDED, s, 0.74, -0.22, 0.91 + i as f32 * 0.036, 0.1, 1.0, dye(c, 4)); } self.f.stop(s, 0.0, 0.0, 1.9, 0.95); }
            Stand::Figures(k) => { self.b(s, 0.0, 0.0, 0.0, 1.5, 0.7, 0.14, WHITE, SATIN); for (x, t) in [(-0.38f32, 0.25f32), (0.38, -0.2)] { let c = self.tint(); let p = self.r.of(&[0u8, 4, 5, 3]); self.put(k, s, x, 0.0, 0.14, t, 1.0, dye(c, p)); } self.f.stop(s, 0.0, 0.0, 1.5, 0.7); }
            Stand::Rail(k) => { let z = if k == Wear::Frocks { 1.5 } else { 1.38 }; self.rod(s, 1.6, 0.0, z); for x in [-0.8f32, 0.8] { let p = [s.at(x, 0.0, z), s.at(x, 0.0, 0.03)]; wares::tube(&mut self.m, &p, &[0.0125], 8, STEEL, METAL); self.b(s, x, 0.0, 0.0, 0.035, 0.56, 0.03, STEEL, METAL); } self.hang(s, -0.72, 0.72, 0.0, z, k); self.f.stop(s, 0.0, 0.0, 1.66, 0.52); }
            Stand::Folded => {
                self.b(s, 0.0, 0.0, 0.76, 1.7, 0.92, 0.045, wc, wf); self.b(s, 0.0, 0.0, 0.24, 1.56, 0.78, 0.03, wc, wf); for (x, y) in [(-0.8, -0.41), (0.8, -0.41), (0.8, 0.41), (-0.8, 0.41f32)] { self.b(s, x, y, 0.0, 0.045, 0.045, 0.76, DARK, SATIN); }
                let jeans = self.tints.len() == DENIMS.len(); for p in [*s, turned_s] { for i in 0..5 { let (c, q) = self.cloth(if jeans { Wear::Jeans } else { Wear::Shirts }); let x = (i as f32 - 2.0) * 0.32; for j in 0..2 + (self.r.f() * 5.0) as i32 { let (dx, e) = ((self.r.f() - 0.5) * 0.014, (self.r.f() - 0.5) * 0.06); self.put(fit::FOLDED, &p, x + dx, 0.23, 0.805 + j as f32 * 0.036, e, 1.0, dye(c, q)); } if i % 2 == 0 { for j in 0..5 { self.put(fit::FOLDED, &p, x, 0.18, 0.27 + j as f32 * 0.036, 0.0, 1.0, dye(c, q)); } } } }
                self.f.stop(s, 0.0, 0.0, 1.7, 0.92);
            }
            // two rows of seats, back to back
            Stand::Waiting => { for p in [*s, turned_s] { self.own(home::BENCH, &p, 0.0, 0.365, 0.0, 0.0, 1.0); } self.f.stop(s, 0.0, 0.0, 2.1, 1.4); }
            Stand::None => {}
        }
    }
    /// a case with a glass top half, `k` shown in it
    fn case(&mut self, s: &Spot, x: f32, y: f32, w: f32, k: usize) {
        let (wc, wf) = (self.wood, self.fin); let (d, lo, hi) = (0.5, 0.62, 0.98);
        self.b(s, x, y, 0.0, w - 0.06, d - 0.06, 0.08, DARK, SATIN); self.b(s, x, y, 0.08, w, d, lo - 0.08, wc, wf); self.b(s, x, y, lo, w - 0.02, d - 0.02, 0.012, [236, 230, 218], CLOTH);
        for (a, b) in [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0f32)] { self.b(s, x + a * (w * 0.5 - 0.006), y + b * (d * 0.5 - 0.006), lo, 0.012, 0.012, hi - lo, GOLD, METAL); }
        for e in [-1.0f32, 1.0] { self.b(s, x, y + e * (d * 0.5 - 0.006), hi, w, 0.012, 0.012, GOLD, METAL); self.b(s, x + e * (w * 0.5 - 0.006), y, hi, 0.012, d, 0.012, GOLD, METAL); } self.b(s, x, y - d * 0.5 + 0.03, hi - 0.02, w - 0.04, 0.016, 0.012, WARM, LAMP);
        let q = |a: f32, b: f32, z: f32| s.at(x + a * w * 0.5, y + b * d * 0.5, z);
        self.pane([q(1.0, 1.0, lo), q(-1.0, 1.0, lo), q(-1.0, 1.0, hi), q(1.0, 1.0, hi)]); for e in [-1.0f32, 1.0] { self.pane([q(e, 1.0, lo), q(e, -1.0, lo), q(e, -1.0, hi), q(e, 1.0, hi)]); } self.pane([q(-1.0, -1.0, hi), q(1.0, -1.0, hi), q(1.0, 1.0, hi), q(-1.0, 1.0, hi)]);
        let step = match k { RINGS => 0.2, WATCH => 0.13, _ => 0.23 }; let n = ((w - 0.1) / step) as i32; for (j, yy) in [0.09f32, -0.1].into_iter().enumerate() { for i in 0..n { let c = self.r.of(if k == WATCH { &HIDES[..] } else { &JEWEL[..] }); let kk = if j == 1 && k == RINGS { BUST } else { k }; let kk = if kk == BUST && i % 2 == 1 { RINGS } else { kk }; if kk == WATCH { let xx = x + (i as f32 - (n - 1) as f32 * 0.5) * step; if j == 0 { let q = [home::WATCH_STRAP, home::WATCH_STRAP, home::WATCH_GOLD_FLAT, home::WATCH_SILVER_FLAT][(c[0] as usize + i as usize) & 3]; self.own(q, s, xx * 0.96 + x * 0.04, y + 0.1, lo + 0.013, 0.0, 0.95); } else { self.b(s, xx, y - 0.13, lo + 0.012, 0.07, 0.07, 0.05, JEWEL[0], CLOTH); self.put(WATCH, s, xx, y - 0.13, lo + 0.062, 0.0, 1.0, c); } continue; } self.put(kk, s, x + (i as f32 - (n - 1) as f32 * 0.5) * step, y + yy, lo + 0.012 + j as f32 * 0.03, 0.0, if kk == BUST || kk == CAMERA { 1.0 } else { 1.15 }, c); } }
    }
    /// something longer than a bay against a wall
    fn along_wall(&mut self, g: usize, s: &Spot, w: f32) {
        let (c, wc, wf) = (self.back, self.wood, self.fin); self.b(s, 0.0, 0.012, 0.0, w, 0.024, 2.6, c, PAINT); let q = home::SIZE[g - home::BED_QUILT]; let y = q[2] * 0.5 + 0.03; self.own(g, s, 0.0, y, 0.0, 0.0, 1.0); self.f.stop(s, 0.0, y, q[0], q[2]);
        match g {
            home::KITCHEN => {}
            home::BENCH => { let id = if self.r.f() < 0.5 { POSTER } else { POSTER_B }; self.b(s, 0.0, 0.03, 1.28, 0.63, 0.02, 0.83, DARK, SATIN); self.sign(s, 0.0, 0.042, 1.695, 0.6, 0.8, id); }
            // (a sideboard dressed: a lamp, a vase or two, a mirror over it)
            _ => { let c = self.r.of(&EARTH); self.put(LAMP_T, s, 0.58, y, q[1], 0.0, 1.0, c); for (x, z) in [(-0.6f32, 1.0f32), (-0.36, 0.72)] { let c = self.r.of(&EARTH); self.put(VASE, s, x, y, q[1], x * 3.0, z, c); } self.b(s, 0.0, 0.035, 1.18, 0.86, 0.03, 1.06, wc, wf); self.b(s, 0.0, 0.052, 1.21, 0.8, 0.008, 1.0, [196, 206, 208], MIRROR); }
        }
    }
    /// where it is paid for, before the wall furthest from the door, its name behind it
    fn till(&mut self, s: &Spot, w: f32, case: Option<usize>) {
        let u = self.u; self.b(s, 0.0, 0.03, 0.0, w, 0.06, 2.75, u.accent, SLATS); self.b(s, 0.0, 0.075, 1.72, (w - 0.3).min(2.3) + 0.04, 0.03, (w - 0.3).min(2.3) / 4.0 + 0.04, DARK, SATIN);
        let q = (w - 0.3).min(2.3); self.sign(s, 0.0, 0.092, 1.74 + q / 8.0, q, q / 4.0, NAME); self.b(s, 0.0, 0.1, 1.68, q, 0.03, 0.012, WARM, LAMP);
        match case {
            Some(k) => { for x in [-0.66f32, 0.66] { self.case(s, x, 1.35, 1.3, k); } let st = self.st; st.thing(&mut self.f, s, stock::MONITOR_OFFICE, 0.9, 1.3, 0.992, PI, 0.7, stock::shows(1)); self.f.stop(s, 0.0, 1.35, 2.62, 0.55); let p = s.at(0.0, 2.15, 0.0); self.f.pays.push(p); }
            None => { let u = self.u; fit::counter(&mut self.f, &mut self.m, s, u, self.st, 1, &mut self.r); self.sign(s, 0.0, 1.35 + 0.309, 0.58, 1.3, 0.325, NAME); }
        }
        let q = s.at(0.0, 0.9, 0.0); self.taken.push([q[0], q[1], 1.5]); let q = s.at(0.0, 2.0, 0.0); self.taken.push([q[0], q[1], 0.9]);
    }
    /// an air conditioner's face in a ceiling `z` up
    fn cassette(&mut self, s: &Spot, z: f32) { self.b(s, 0.0, 0.0, z - 0.03, 0.84, 0.84, 0.03, WHITE, SATIN); for i in 0..5 { self.b(s, 0.0, (i as f32 - 2.0) * 0.07, z - 0.036, 0.4, 0.012, 0.007, [120, 122, 124], SATIN); } for (x, y, w, d) in [(0.0, 0.33, 0.6, 0.05), (0.0, -0.33, 0.6, 0.05), (0.33, 0.0, 0.05, 0.6), (-0.33, 0.0, 0.05, 0.6f32)] { self.b(s, x, y, z - 0.034, w, d, 0.005, [46, 48, 50], SATIN); } }
    /// lamps on tracks under the ceiling, along the way the shop runs
    pub fn tracks(&mut self) {
        let (mut s0, mut s1, mut t1) = (f32::MAX, f32::MIN, 0.0f32); for p in &self.u.ring { let d = [p[0] - self.door[0], p[1] - self.door[1]]; let (s, t) = (d[0] * self.along[0] + d[1] * self.along[1], d[0] * self.into[0] + d[1] * self.into[1]); s0 = s0.min(s); s1 = s1.max(s); t1 = t1.max(t); }
        let gap = if (s1 - s0) * t1 > 400.0 { 5.2 } else { 2.5 }; let mut t = 1.3; let up = ROOM - 0.24;
        while t < t1 - 0.6 {
            let at = |k: &Kit, s: f32| Spot { o: [k.door[0] + k.along[0] * s + k.into[0] * t, k.door[1] + k.along[1] * s + k.into[1] * t, k.u.z], d: k.along };
            let ok = |k: &Kit, s: f32| { let p = at(k, s).o; inside(&k.u.ring, p[0], p[1]) > 0.55 };
            let (mut a, step) = (s0, 0.2); while a < s1 { while a < s1 && !ok(self, a) { a += step; } let mut b = a; while b + step < s1 && ok(self, b + step) { b += step; } if b - a > 1.2 {
                let s = at(self, (a + b) * 0.5); let l = b - a; self.b(&s, 0.0, 0.0, up, l, 0.036, 0.03, [26, 26, 28], SATIN); for e in 0..=((l / 2.4) as i32).max(1) { let x = (e as f32 / ((l / 2.4) as i32).max(1) as f32 - 0.5) * (l - 0.2); self.b(&s, x, 0.0, up + 0.03, 0.01, 0.01, 0.21, [26, 26, 28], SATIN); }
                let n = (l / 1.15) as i32; for i in 0..n { let x = (i as f32 - (n - 1) as f32 * 0.5) * 1.15; let g = if i % 2 == 0 { 1.0 } else { -1.0 }; let (p, q) = (s.at(x, 0.02 * g, up - 0.05), s.at(x, 0.11 * g, up - 0.2)); self.b(&s, x, 0.0, up - 0.05, 0.016, 0.016, 0.05, [26, 26, 28], SATIN); wares::tube(&mut self.m, &[p, q], &[0.036, 0.042], 10, [30, 30, 32], SATIN); let v = super::unit(super::sub(q, p)); let e = [0, 1, 2].map(|k| q[k] + v[k] * 0.002); let o = [0, 1, 2].map(|k| q[k] + v[k] * 0.003); wares::tube(&mut self.m, &[e, o], &[0.034], 10, [255, 240, 214], LAMP); } }
                a = b + step; }
            let mid = at(self, (s0 + s1) * 0.5); if self.u.above[1] > 200 && inside(&self.u.ring, mid.o[0], mid.o[1]) > 1.4 && (t / gap) as i32 % 2 == 0 { let s = Spot { o: mid.at(0.0, gap * 0.5, 0.0), d: mid.d }; if self.clear(&s, 0.9, 0.9) > 0.3 { self.cassette(&s, ROOM); } }
            t += gap;
        }
    }
}

const WHOLE: C = [255; 3];
/// the microwaves' cases
const ENAMEL: [C; 5] = [[206, 206, 202], [172, 30, 36], [40, 42, 46], [206, 206, 202], [120, 166, 160]];
/// what hangs on a rail of each kind, by the packs' numbers
const TROUSERS_: [usize; 2] = [stock::WEAR + 3, home::WEAR_JEANS_DARK];
const KIT: [usize; 4] = [stock::WEAR + 9, stock::WEAR + 5, stock::WEAR + 8, stock::WEAR + 9];
fn rail(k: Wear) -> &'static [usize] {
    const W: usize = stock::WEAR;
    match k {
        Wear::Suits | Wear::Trousers => &TROUSERS_, Wear::Jeans => &[W + 2, home::WEAR_JEANS_DARK, W + 3, W + 2, home::WEAR_SHORTS],
        Wear::Shirts => &[home::WEAR_SHIRT_WHITE, home::WEAR_SHIRT_CHECK, W + 6, W + 7, home::WEAR_SHIRT_WHITE, W + 8],
        Wear::Prints => &[W + 5, W + 6, W + 7, W + 8, W + 9, home::WEAR_SMOCK, W + 4, home::WEAR_SHIRT_CHECK],
        Wear::Frocks => &[W, W + 1, W + 4, home::WEAR_DRESS_PLAIN, home::WEAR_SKIRT_WAX, home::WEAR_KIDS_DRESS],
    }
}
/// a piece once made here, as the model it is drawn as now, and how large; which of several goes by its colour, so a run of one colour is a run of one thing
fn real(k: usize, size: f32, c: C) -> (usize, f32) {
    let n = c[0] as usize * 7 + c[1] as usize * 13 + c[2] as usize / 8; let of = |l: &[(usize, f32)]| { let q = l[n % l.len()]; (stock::FIRST_MESH + q.0, size * q.1) };
    match k {
        BASKET_W => of(&[(stock::WOVEN, 0.7)]), POT => of(&[(home::CASSEROLE, 1.0), (home::CASSEROLE, 0.86), (home::SAUCEPAN, 1.15)]), HAT => of(&[(home::HAT_BUCKET, 0.8), (home::HAT_BEANIE, 1.0)]),
        WATCH => of(&[(home::WATCH_GOLD, 1.0), (home::WATCH_SILVER, 1.0), (home::WATCH_DIVE, 1.3)]), fit::FOLDED => of(&[(home::FOLDED, 0.86)]),
        TRAINER => of(&[(stock::SHOES, 1.0), (stock::SHOES + 1, 1.0), (stock::SHOES + 5, 1.0), (home::SHOE_SKATE, 1.0), (stock::SHOES + 1, 1.0)]), BROGUE => of(&[(home::SHOE_DERBY, 1.0), (home::SHOE_DERBY, 1.0), (home::SHOE_BOOTS, 1.0)]),
        PUMP => of(&[(home::SHOE_HEELS, 1.0), (home::SHOE_HEELS, 1.0), (home::SHOE_JANES, 1.0)]), SLIDE => of(&[(stock::SHOES + 6, 1.0), (stock::SHOES + 3, 1.0), (stock::SHOES + 4, 1.0)]),
        VASE => of(&[(home::POT_VIOLET, 1.0), (home::POT_JUG, 1.0), (home::POT_GREEN, 1.0), (home::POT_VIOLET, 1.25), (home::POT_BEAKER, 1.0), (home::POT_JUG, 0.8)]), LAMP_T => of(&[(home::LAMP_TABLE, 0.95)]), BEAR => of(&[(home::TOY_BEAR, 0.95)]), BALL => of(&[(home::FOOTBALL, 1.0)]),
        SCENT => of(&[(home::SCENT_SQUARE, 1.0), (home::SCENT_ROUND, 1.0)]), BAG => of(&[(home::BAG_TOTE, 0.98), (home::BAG_FLAP, 1.0), (home::BAG_TOTE, 0.84)]),
        CAMERA => of(&[(home::CAMERA_SLR, 1.0), (home::CAMERA_SLR, 1.0), (home::LENS_ZOOM, 1.0), (home::CAMERA_OLD, 1.0), (home::CAMERA_SLR, 1.0)]),
        _ => (k, size),
    }
}
/// what is longer than a bay in each trade: which, the length of wall it needs, whether there is one on every wall
fn wides(kind: u8) -> &'static [(usize, f32, bool)] {
    match kind { 13 | 22 => &[(home::KITCHEN, 3.0, false)], 21 => &[(home::DRESSER_2, 1.72, false), (home::DRESSER, 1.72, false)], 25 => &[(home::DRESSER, 1.72, false), (home::DRESSER_2, 1.72, false)], 24 | 26 => &[(home::BENCH, 2.2, true)], _ => &[] }
}
/// how tall each piece of wares.rs stands, in its order
const SIZES: [f32; 31] = [0.38, 0.13, 0.42, 0.34, 0.32, 0.22, 0.11, 0.34, 0.07, 0.05, 0.25, 0.8, 0.5, 0.27, 0.11, 0.51, 0.1, 0.22, 0.1, 0.9, 0.9, 1.6, 1.6, 1.25, 0.12, 0.11, 0.1, 0.15, 0.08, 1.12, 0.76];
fn dyed(k: usize, c: C, r: &mut Rng) -> C { match k { CUSHION => dye(c, r.of(&[0, 0, 3, 4, 5])), BEAR => dye(r.of(&[[176, 118, 70], [214, 180, 134], [236, 228, 214], [110, 72, 48], [222, 150, 170]]), 0), HAT => dye(c, r.of(&[0, 0, 0, 4])), WIG => dye(c, 7), DRUM => r.of(&[[130, 74, 42], [96, 56, 34], [160, 98, 54]]), POT => r.of(&[[168, 32, 38], [44, 46, 50], [34, 92, 122], [206, 208, 210], [226, 170, 60]]), DUMMY | GOWN => dye(c, r.of(&[0, 3, 4, 5])), _ => c } }
fn turned(k: usize, r: &mut Rng) -> f32 { match k { CAR => 0.5 + (r.f() - 0.5) * 0.4, VASE | DRUM | BALL => r.f() * 6.0, _ => (r.f() - 0.5) * 0.16 } }
fn shoe(k: usize, r: &mut Rng) -> C { match k { TRAINER => dye(r.of(&[[232, 232, 230], [40, 42, 48], [206, 48, 52], [36, 92, 168], [240, 240, 236], [60, 140, 110], [236, 132, 60], [120, 124, 132], [214, 90, 140]]), 0), BROGUE => r.of(&[[30, 26, 26], [78, 44, 28], [126, 74, 42], [30, 26, 26], [92, 30, 32], [168, 116, 70]]), PUMP => r.of(&[[26, 22, 24], [186, 28, 42], [214, 182, 150], [40, 52, 92], [224, 222, 216], [196, 150, 70], [204, 110, 130]]), _ => r.of(&[[30, 30, 32], [132, 86, 54], [230, 228, 222], [30, 80, 140], [190, 50, 56]]) } }
/// a stuffed thing: a box with its edges and corners let go, `w` and `d` half of it
fn puff(m: &mut Mesh, s: &Spot, x: f32, y: f32, z: f32, w: f32, d: f32, h: f32, c: C) {
    let c = dye(c, 0);
    let e = (h * 0.38).min(w * 0.4).min(d * 0.45).min(0.07);
    // (as few as Kobina's remesher left before the outline gave, 28 Dec 2026: a seat's 258 triangles came to 150 within 2 mm, a mattress's to no fewer than 218)
    let big = w.max(d) > 0.5; let rows: &[(f32, f32)] = if big { &[(1.0, 1.0), (0.985, 0.45), (0.9, 0.1), (0.75, 0.0), (0.25, 0.0), (0.08, 0.15), (0.0, 0.6)] } else { &[(1.0, 1.0), (0.96, 0.3), (0.78, 0.0), (0.12, 0.08), (0.0, 0.6)] }; let n = if big { 20 } else { 16 };
    let r: Vec<Vec<P>> = rows.iter().map(|q| (0..n).map(|i| { let a = (i as f32 + 0.5) / n as f32 * std::f32::consts::TAU; let g = |v: f32| v.signum() * v.abs().powf(0.32); s.at(x + g(a.cos()) * (w - q.1 * e), y + g(a.sin()) * (d - q.1 * e), z + q.0 * h) }).collect()).collect();
    fit::skin(m, &r, c, GARMENT); let t = &r[0]; for i in 1..n - 1 { m.tri(t[0], t[i], t[i + 1], c, GARMENT); }
}
/// an arched mirror, `r` half its width, and the tube of light round it
fn arch(m: &mut Mesh, s: &Spot, r: f32, lo: f32, hi: f32) {
    let n = 16; let edge = |k: f32| -> Vec<[f32; 2]> { let mut v = vec![[k, lo - (k - r)], [k, hi - r]]; v.extend((1..n).map(|i| { let a = PI * i as f32 / n as f32; [a.cos() * k, hi - r + a.sin() * k] })); v.extend([[-k, hi - r], [-k, lo - (k - r)]]); v };
    let q: Vec<P> = edge(r).iter().map(|p| s.at(p[0], 0.05, p[1])).collect(); for i in 1..q.len() - 1 { m.tri(q[0], q[i], q[i + 1], [226, 230, 232], MIRROR); let _ = X; }
    let l: Vec<P> = edge(r + 0.03).iter().map(|p| s.at(p[0], 0.045, p[1])).collect(); wares::tube(m, &l, &[0.014], 6, WARM, LAMP);
}
/// a salon's chair, facing the wall
fn chair(m: &mut Mesh, s: &Spot) { let c = [34, 32, 34]; let p = s.at(0.0, 0.0, 0.0); let up = |z: f32| [p[0], p[1], p[2] + z]; fit::skin(m, &[fit::ring(up(0.4), 0.035, 0.035, 12, 0.0, 0.0), fit::ring(up(0.05), 0.035, 0.035, 12, 0.0, 0.0), fit::ring(up(0.03), 0.26, 0.26, 20, 0.0, 0.0)].map(|r| (0..20).map(|i| r[i * r.len() / 20]).collect()), STEEL, METAL); puff(m, s, 0.0, 0.0, 0.42, 0.26, 0.25, 0.14, c); puff(m, s, 0.0, 0.26, 0.5, 0.25, 0.06, 0.5, c); for e in [-0.3f32, 0.3] { puff(m, s, e, 0.02, 0.66, 0.035, 0.2, 0.05, c); s.boxed(m, e, 0.02, 0.44, 0.03, 0.05, 0.22, STEEL, METAL); } s.boxed(m, 0.0, -0.4, 0.16, 0.34, 0.1, 0.03, STEEL, METAL); s.boxed(m, 0.0, -0.28, 0.2, 0.04, 0.3, 0.03, STEEL, METAL); }
fn basin(m: &mut Mesh, s: &Spot) { let c = [30, 30, 33]; puff(m, s, 0.0, 0.0, 0.78, 0.27, 0.24, 0.2, c); let p = s.at(0.0, 0.0, 0.982); let q = fit::ring(p, 0.19, 0.17, 20, 0.0, 0.0); for i in 1..19 { m.tri(q[0], q[i], q[i + 1], [12, 12, 13], GLOSS); } s.boxed(m, 0.0, -0.05, 0.0, 0.2, 0.2, 0.8, [226, 226, 224], SATIN); wares::tube(m, &[s.at(0.0, -0.2, 0.97), s.at(0.0, -0.2, 1.14), s.at(0.0, -0.08, 1.16)], &[0.014], 8, STEEL, METAL); }

/// a shop of one of these trades fitted out
/// a bank with a hall of its own (a window for changing money is a shop like the rest)
pub fn is_hall(u: &Unit, kind: u8) -> bool { kind == 26 && u.door >= 0 && u.ring.len() == 4 && u.tris.chunks_exact(6).map(|t| ((t[2] - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (t[3] - t[1])).abs() * 0.5).sum::<f32>() > 150.0 }
pub fn fit(u: &Unit, st: &Stock, kind: u8, seed: u32) -> Fit {
    if kind == 26 { return if is_hall(u, kind) { bank::fit(u, st, seed) } else { bank::forex(u, st, seed) }; }
    let t = of(kind); let mut k = Kit::new(u, st, seed);
    k.wood = t.wood; k.fin = t.fin; k.back = t.back; k.back_f = t.back_f; k.tints = t.tints;
    let long = |i: usize| u.edge(i).4;
    let walls: Vec<usize> = (0..u.ring.len()).filter(|&i| u.kinds[i] != 2 && long(i) > 1.0).collect();
    let from = |i: usize| { let (p, q, _, _, l) = u.edge(i); ((p[0] + q[0]) * 0.5 - k.door[0]).hypot((p[1] + q[1]) * 0.5 - k.door[1]) + l.min(6.0) * 0.3 };
    // (the wall it is paid at is long, far in, and has room before it)
    let back = walls.iter().copied().filter(|&i| { let (a, b, d, _, l) = u.edge(i); let q = [(a[0] + b[0]) * 0.5 - d[1] * 2.6, (a[1] + b[1]) * 0.5 + d[0] * 2.6]; l > 2.1 && inside(&u.ring, q[0], q[1]) > 0.5 }).max_by(|&a, &b| from(a).total_cmp(&from(b)));
    let mut n_bay = (seed % 3) as usize;
    // the till first, so nothing is put before it
    const BAY: f32 = 1.24;
    if let (Some(i), true) = (back, t.till) { let (a, _, d, _, l) = u.edge(i); let s = Spot { o: [a[0] + d[0] * l * 0.5 - d[1] * 0.125, a[1] + d[1] * l * 0.5 + d[0] * 0.125, u.z], d }; k.till(&s, (l - 0.3).min(3.0), t.case); }
    let gone = k.taken.len(); let big = wides(kind); let mut n_big = 0;
    for &i in &walls {
        let (a, _, d, _, l) = u.edge(i); let mine = Some(i) == back;
        let s0 = |t: f32| Spot { o: [a[0] + d[0] * t - d[1] * 0.125, a[1] + d[1] * t + d[0] * 0.125, u.z], d };
        // (either side of the till, or the whole wall)
        let runs: Vec<(f32, f32)> = if mine && t.till { let h = (l - 0.3).min(3.0) * 0.5; vec![(0.12, l * 0.5 - h), (l * 0.5 + h, l - 0.12)] } else { vec![(0.12, l - 0.12)] };
        for (mut r0, r1) in runs {
            // (a kitchen, a sideboard, a bench: before the bays, where there is a length of wall for it)
            if let Some(&(g, wide, again)) = big.get(n_big) { if r1 - r0 > wide { let s = s0(r0 + wide * 0.5); let free = [-0.5f32, 0.0, 0.5].iter().all(|x| { let p = s.at(x * wide, 1.3, 0.0); inside(&u.ring, p[0], p[1]) > 0.1 }); if free { k.along_wall(g, &s, wide - 0.02); r0 += wide; if !again { n_big += 1; } } } }
            let long = r1 - r0; if long < 0.85 { continue; } let n = (long / BAY).round().max(1.0) as usize; let w = long / n as f32;
            for j in 0..n {
                let s = s0(r0 + w * (j as f32 + 0.5)); n_bay += 1; let bay = t.bays[n_bay % t.bays.len()];
                let need = match bay { Bay::White(_) => 0.8, Bay::Station | Bay::Basin => 1.9, _ => 0.6 };
                let room = |y: f32| [-0.42f32, 0.0, 0.42].iter().map(|x| { let p = s.at(x * w, y, 0.0); inside(&u.ring, p[0], p[1]) }).fold(f32::MAX, f32::min);
                let bay = if room(need) < 0.2 { Bay::Slats } else { bay }; if room(0.5) < 0.12 { continue; }
                // (not a deep one in a corner another wall's bays already stand in)
                k.bay(bay, &s, w - 0.008); if !matches!(bay, Bay::Slats | Bay::Station | Bay::Basin | Bay::Consult) { k.f.stop(&s, 0.0, 0.19, w, 0.38); }
            }
        }
    }
    let _ = gone;
    // the floor, in rows from the door in, clear of the walls and of the way in
    let (mut s0, mut s1, mut t1) = (f32::MAX, f32::MIN, 0.0f32); for p in &u.ring { let d = [p[0] - k.door[0], p[1] - k.door[1]]; let (s, t) = (d[0] * k.along[0] + d[1] * k.along[1], d[0] * k.into[0] + d[1] * k.into[1]); s0 = s0.min(s); s1 = s1.max(s); t1 = t1.max(t); }
    if !t.floor.is_empty() && t.floor[0] != Stand::None {
        let big = t.floor.iter().map(|q| Kit::size(*q)).fold([0.0f32; 2], |a, b| [a[0].max(b[0]), a[1].max(b[1])]); let (gs, gt) = (big[0] + 1.15, big[1] + 1.2);
        let cols = (((s1 - s0 - 1.2) / gs) as i32).max(1); let mid = (s0 + s1) * 0.5; let mut i = seed as usize % t.floor.len(); let mut tt = 1.5 + big[1] * 0.5;
        while tt < t1 { for c in 0..cols {
            let sx = mid + (c as f32 - (cols - 1) as f32 * 0.5) * gs; let o = [k.door[0] + k.along[0] * sx + k.into[0] * tt, k.door[1] + k.along[1] * sx + k.into[1] * tt, u.z]; let s = Spot { o, d: k.along };
            // (faces the door)
            let q = t.floor[i % t.floor.len()]; let z = Kit::size(q); let far = z[0].hypot(z[1]) * 0.5; let wall = if matches!(q, Stand::Bed | Stand::Lounge) { 0.5 } else { 0.98 };
            if k.clear(&s, z[0], z[1]) < wall || k.taken.iter().any(|t| (t[0] - o[0]).hypot(t[1] - o[1]) < t[2] + far * 0.8) || (sx.abs() < 0.8 + z[0] * 0.5 && tt < 1.9 + z[1] * 0.5) { continue; }
            // (a room being built has a ladder here and there, not a row of them)
            let s = if kind == 36 { if i % 5 != 2 { i += 1; continue; } let (w, dx) = ((k.r.f() - 0.5) * 1.6, (k.r.f() - 0.5) * 0.6); Spot { o: [o[0] + k.along[0] * dx, o[1] + k.along[1] * dx, o[2]], d: [k.along[0] * w.cos() - k.along[1] * w.sin(), k.along[0] * w.sin() + k.along[1] * w.cos()] } } else { s };
            i += 1; k.stand(q, &s);
        } tt += gt; }
    }
    // the windows: a low stage, what the shop would have you come in for, now and then a poster
    for i in (0..u.ring.len()).filter(|&i| u.kinds[i] == 2) {
        let (a, _, d, _, l) = u.edge(i); let gap = if i as i32 == u.door { u.doorway() } else { (-1.0, -1.0) }; let n = (l / 1.25) as usize;
        for j in 0..n {
            let e = l * (j as f32 + 0.5) / n.max(1) as f32; if e > gap.0 - 0.5 && e < gap.1 + 0.5 { continue; }
            let s = Spot { o: [a[0] + d[0] * e - d[1] * 0.6, a[1] + d[1] * e + d[0] * 0.6, u.z], d: [-d[0], -d[1]] }; if inside(&u.ring, s.o[0], s.o[1]) < 0.4 { continue; }
            // (what is shown keeps off the shelves of the wall beside it: it moves along the glass until both its ends are clear)
            let bill = t.window.is_empty() || j % 3 == 2; let free = |dx: f32| [-0.47f32, 0.47].iter().all(|x| { let p = s.at(dx + x, 0.0, 0.0); inside(&u.ring, p[0], p[1]) > 0.46 });
            let off = (0..14).map(|q| (if q % 2 == 0 { 1.0 } else { -1.0 }) * ((q + 1) / 2) as f32 * 0.05).find(|&dx| free(dx)); if bill && off.is_none() { continue; } let off = off.unwrap_or(0.0);
            if bill { let s = Spot { o: s.at(off, 0.0, 0.0), d: s.d }; if kind == 23 || kind == 24 || kind == 26 || kind == 36 || k.bill(POSTER).is_none() { continue; } let up = if u.look.kind == crate::front::TIMBER { 0.6 } else { 0.0 }; /* over the low wall of a timber front */ k.b(&s, 0.0, 0.1, 0.0, 0.66, 0.3, 0.1 + up, DARK, SATIN); k.b(&s, 0.0, 0.1, 0.1 + up, 0.9, 0.05, 1.26, DARK, SATIN); k.sign(&s, 0.0, 0.127, 0.73 + up, 0.86, 1.147, if j % 2 == 0 { POSTER } else { POSTER_B }); k.f.stop(&s, 0.0, 0.1, 0.9, 0.2); continue; }
            let w = l / n as f32; k.b(&s, 0.0, 0.0, 0.0, w + 0.002, 0.8, 0.12, WHITE, SATIN); let s = Spot { o: s.at(off, 0.0, 0.0), d: s.d }; let ware = t.window[j % t.window.len()]; let c = k.tint(); let c = dyed(ware, c, &mut k.r); let turn = turned(ware, &mut k.r); let tall = SIZES[ware - wares::FIRST];
            if tall > 1.0 { k.put(ware, &s, 0.0, 0.0, 0.12, turn, 1.0, c); }
            else { for (x, h) in [(-0.24f32, 0.86f32), (0.24, 0.58)] { let (wc, wf) = (k.wood, k.fin); k.b(&s, x, 0.0, 0.12, 0.4, 0.4, h, if wf == WOOD { WHITE } else { wc }, SATIN); let c = k.tint(); let c = dyed(ware, c, &mut k.r); let (q, step) = if ware == CAMERA { (2, 0.18) } else if tall < 0.13 { (3, 0.12) } else { (1, 0.0) }; for e in 0..q { k.put(ware, &s, x + (e as f32 - (q - 1) as f32 * 0.5) * step, 0.0, 0.12 + h, turn, if tall < 0.13 && ware != CAMERA && ware != CAR { 1.2 } else { 1.0 }, c); } } }
            k.f.stop(&s, 0.0, 0.0, w.min(1.0), 0.7);
        }
    }
    k.tracks();
    let mut f = k.f; f.room = k.m; f
}
