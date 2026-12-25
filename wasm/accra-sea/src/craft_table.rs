//! What each craft is, in numbers, for whoever floats it, rides it, sits in it or climbs into it (docs/research/water-play/PLAN.md,
//! "What passes between them", 2). No wasm-bindgen: accra-phys, accra-shore take this crate with `default-features = false` and read
//! `accra_sea::craft::kind(k)`. One place for them: the drawn models (craft.rs) are made from the same shapes.
//!
//! A craft's own axes, metres: **x ahead, y up, z to the right** (starboard). y 0 is her model's floor line, x 0 and z 0 her middle. The
//! drawn models have their bow at -x (as the canoes always had): a place here is at (-x, y, -z) of the model (`model`), a turn of half a
//! circle about y. Ways are unit (x, z); angles in radians.
//!
//! Her hull is a table of sections (`Section`): half her width, her keel and her side's top at a place along her, and between keel and
//! side the width goes as `hull::wide` has it, the same volume the sea is kept out of. `displaces` is that volume under a level.
use crate::hull;

pub type P = [f32; 3];

/// the kinds, one number each, never reordered (src/render/craft.ts KINDS)
pub const CANOE: u32 = 0;
pub const BOW: u32 = 1;
pub const STERN: u32 = 2;
pub const BROKEN: u32 = 3;
pub const JET: u32 = 4;
/// one or two paddlers, no motor
pub const CANOE_SMALL: u32 = 5;
pub const CANOE_LARGE: u32 = 6;
/// the purse-seine canoes
pub const CANOE_LARGEST: u32 = 7;
pub const FISHING_BOAT: u32 = 8;
pub const HOW_MANY: u32 = 9;
// (what is held in the hands, drawn models only: no numbers of a craft)
pub const PADDLE: u32 = 9;
/// the long oar a canoe is steered with at her stern
pub const OAR: u32 = 10;
pub const ROD: u32 = 11;

/// what is done in a seat
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Does {
    /// the handlebar, the tiller or the wheel (which one: `Drive::by`)
    Steer,
    /// a paddle on her left side, on her right
    PaddleLeft,
    PaddleRight,
    Sit,
    Stand,
}

/// a place for one person
#[derive(Clone, Copy, Debug)]
pub struct Seat {
    pub does: Does,
    /// the middle of what is sat on, its top; standing: the floor between the feet
    pub at: P,
    /// which way they face, from ahead towards the right (rad)
    pub faces: f32,
    /// one leg on either side of it (the jet ski's saddle)
    pub astride: bool,
    /// the soles, left and right
    pub feet: [P; 2],
    /// what the hands hold, left and right (a grip's middle, the craft's steering at rest); none: the hand is free
    pub hands: [Option<P>; 2],
    /// a wreck, a jet ski turned over: from here one is thrown clear this way (x, z)
    pub off: [f32; 2],
}

/// where a swimmer gets in
#[derive(Clone, Copy, Debug)]
pub struct Climb {
    /// at the still water line, against her side: the swimmer's hands go up from here to `hold`
    pub at: P,
    /// what the hands take hold of: the middle between them, on her rail, her swim board
    pub hold: P,
    /// the way in (x, z)
    pub into: [f32; 2],
    /// where the feet come down inside, and the seat (an index of `seats`) gone to from there
    pub lands: P,
    pub seat: usize,
}

/// what she is steered by
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum By { Bars, Tiller, Wheel }

/// an engine
#[derive(Clone, Copy, Debug)]
pub struct Drive {
    pub by: By,
    /// where the push is: the screw's middle, the pump's mouth
    pub screw: P,
    /// what turns when she is steered: a point of its axis (upright): the outboard on its clamp, the bars' column, the wheel's boss
    pub pivot: P,
    /// how far it turns either way (rad), and how far the push turns with it (the bars turn further than the jet)
    pub turns: f32,
    pub pushes: f32,
    /// the most push (N), ahead and astern, and how fast she goes with it on flat water with her usual crew (m/s)
    pub thrust: f32,
    pub astern: f32,
    pub top: f32,
    /// from idle to all of it (s)
    pub spools: f32,
}

/// half her width, her keel and her side's top at `x` along her
#[derive(Clone, Copy, Default, Debug, PartialEq)]
pub struct Section { pub x: f32, pub half: f32, pub keel: f32, pub side: f32 }
pub const SECTIONS: usize = hull::STATIONS;

pub struct Kind {
    pub name: &'static str,
    /// over all, the widest of her, and from her keel to her side's top amidships (m)
    pub long: f32,
    pub beam: f32,
    pub deep: f32,
    /// the still water's level against her with her usual crew aboard (y): how deep she sits is this less her keel
    pub water: f32,
    /// what she weighs with her gear, her engine and its fuel, nobody aboard (kg), and where that is (its middle)
    pub mass: f32,
    pub heavy: P,
    /// people aboard as a rule, and the most she carries
    pub crew: u32,
    pub most: u32,
    /// 0: her sections are round; else the height she is widest at (hull.rs `wide`)
    pub rail: f32,
    /// she can be stood and walked in, and takes water in over her side (the jet ski: no)
    pub open: bool,
    /// the floor one stands on amidships (y)
    pub floor: f32,
    pub drive: Option<Drive>,
    pub seats: &'static [Seat],
    pub climbs: &'static [Climb],
    shape: Shape,
}

/// how a hull's sections are had
enum Shape { Canoe(Canoe), Cut([[f32; 3]; SECTIONS]) }

/// a canoe's hull as sums (a dugout with planks raised on her: craft.rs draws the same, src/render/shore/boats.ts and accra-shore ask it of
/// `CraftPack`): `t` 0 at her bow, 1 at her stern
#[derive(Clone, Copy, Debug)]
pub struct Canoe {
    pub long: f64,
    /// half her width at her middle, and how full she is towards her ends (the smaller the fuller)
    pub wide: f64,
    pub full: f64,
    /// from her keel to her side's top at her middle; how much deeper she is towards her ends: by e^4 (a share of it; under 0 she closes
    /// there) and by e^2 (m; bow, stern), e from 0 at her middle to 1 at an end
    pub deep: f64,
    pub deeper: f64,
    pub sheer: [f64; 2],
    /// how far her ends rise, keel and all (m; bow, stern), and how late (the power of e)
    pub rise: [f64; 2],
    pub late: f64,
}
impl Canoe {
    /// her section at t along her (0 bow, 1 stern), a round it from the model's +z gunwale (0 to pi): (z, y)
    pub fn section(&self, t: f64, a: f64) -> [f64; 2] {
        use std::f64::consts::PI;
        let half = self.wide * (PI * t.clamp(0.001, 0.999)).sin().powf(self.full).max(0.07 * 1.05 / self.wide);
        let e = 2.0 * t - 1.0;
        let end = (e > 0.0) as usize;
        let (depth, rise) = (self.deep * (1.0 + self.deeper * e.powi(4)) + self.sheer[end] * e * e, self.rise[end] * e.abs().powf(self.late));
        [a.cos() * half, rise + depth * (1.0 - a.sin() * 0.95) + 0.05 - depth * 0.05]
    }
    /// how far out her inside is at the height `y` there (m; under 0: her bottom is higher)
    pub fn within(&self, t: f64, y: f64) -> f64 {
        let ([z, top], [_, low]) = (self.section(t, 0.0), self.section(t, std::f64::consts::PI / 2.0));
        let s = (top - (y - IN_Y)) / (top - low);
        if s >= 1.0 { -1.0 } else { (1.0 - s.max(0.0).powi(2)).sqrt() * z * IN_Z }
    }
    /// how high the inside of her planks is there, `z` from her middle (over her side from where they end)
    pub fn planks(&self, t: f64, z: f64) -> f64 {
        let ([half, top], [_, low]) = (self.section(t, 0.0), self.section(t, std::f64::consts::PI / 2.0));
        top - (top - low) * (1.0 - (z / (half * IN_Z)).powi(2)).max(0.0).sqrt() + IN_Y
    }
}
/// her inside against her outside: so much narrower, so much higher (m)
pub const IN_Z: f64 = 0.94;
pub const IN_Y: f64 = 0.04;

/// what a canoe has in her to sit and tread on, along the model's x (her bow at -x): craft.rs draws it, `tread` stands on it
pub struct Stow {
    /// her thwarts: where along her (x), half as wide as (m), how far their tops are under her side's (`Stow::top`), and no higher than `high`
    pub thwarts: &'static [f64],
    pub broad: f64,
    pub under: f64,
    pub high: f64,
    /// boards laid over her bottom at this height (a dugout's is her own wood, left thick there): over the sand she beds into (`bed`)
    pub floor: f64,
    /// the net aboard: from where to where (x), how high it lies on, how high it is heaped (y), how broad one flake of it is (m)
    pub net: [f64; 5],
}
static STOWED: [Stow; 4] = [
    // (the last of each is the one she is steered from: under whoever leans aft from it to the tiller, abaft her tank, its hose under it. A hand's breadth lower than they were, and the net with them:
    // 0.75 m over her boards whoever sat there stood on straight legs, the plank through their thighs: 25 Dec 2026)
    Stow { thwarts: &[-3.5, -1.4, 0.7, 2.8, 4.67], broad: 0.09, under: 0.2, high: 0.79, floor: 0.135, net: [-2.1, 1.3, 0.24, 0.62, 0.3] },
    Stow { thwarts: &[-1.55, 1.75], broad: 0.1, under: 0.1, high: 9.0, floor: 0.125, net: [-0.62, 0.78, 0.13, 0.36, 0.2] },
    Stow { thwarts: &[-5.9, -4.55, -3.2, -1.85, -0.5, 0.85, 2.2, 3.55, 4.95], broad: 0.24, under: 0.12, high: 9.0, floor: 0.42, net: [-2.3, 1.5, 0.5, 1.5, 0.3] },
    Stow { thwarts: &[-7.3, -5.8, -4.3, -2.8, -1.3, 0.2, 1.7, 3.2, 4.85, 6.5], broad: 0.27, under: 0.12, high: 9.0, floor: 0.6, net: [-3.7, 3.4, 0.7, 2.1, 0.34] },
];
/// a wreck's too: the 14 m one's
pub fn stowed(k: u32) -> Option<&'static Stow> {
    Some(&STOWED[match k { CANOE | BOW | STERN | BROKEN => 0, CANOE_SMALL => 1, CANOE_LARGE => 2, CANOE_LARGEST => 3, _ => return None }])
}
impl Stow {
    /// how high the top of her thwart at `x` is
    pub fn top(&self, c: &Canoe, x: f64) -> f64 { (c.section(x / c.long + 0.5, 0.0)[1] - self.under).min(self.high) }
    /// how many flakes the net lies in
    pub fn flakes(&self) -> usize { ((self.net[1] - self.net[0]) / self.net[4]).round() as usize }
    /// a place on the net's heap, `s` from its fore end to its after one and `q` from her one side (-1) to the other (1): x and y; `roll`: how far
    /// up its flake (0 in the crease, about 1 on top)
    pub fn heap(&self, s: f64, q: f64, roll: f64) -> [f64; 2] {
        let [x0, x1, y0, y1, broad] = self.net;
        // (a flake wanders a little as it goes across, all of them much the same: they lie on one another's edges)
        let x = x0 + (x1 - x0) * s + broad * (0.42 * (2.3 * q + 3.0 * s).sin() + 0.2 * (5.9 * q - 7.0 * s).sin()) * (1.0 - (2.0 * s - 1.0).powi(4));
        let over = (1.0 - q.abs().powf(2.4)).max(0.0).powf(0.55);
        // (the heap: soft hills, the flakes on it, each as high as it happened to fall, and drawn in at places)
        let hill = 0.86 + 0.09 * (4.1 * s * (self.flakes() as f64).sqrt() + 1.7 * q).sin() + 0.07 * (3.3 * q - 6.0 * s).sin();
        let high = y1 - y0;
        // (its edge lies against her side a third of the way up, not down on her boards)
        [x, y0 + Self::end(s) * (0.34 + 0.66 * over) * (high * hill + 0.42 * broad * (roll - 0.6))]
    }
    /// how far out the heap goes there, at the height `y` (q of it: m from her middle)
    pub fn heaped(&self, c: &Canoe, s: f64, q: f64, [x, y]: [f64; 2]) -> f64 {
        let t = (x / c.long + 0.5).clamp(0.01, 0.99);
        // (as broad as she is inside there, no broader higher up, and nowhere through her planks)
        (c.within(t, self.net[2] + 0.35 * (self.net[3] - self.net[2])).max(0.05) * (0.55 + 0.45 * Self::end(s)) * 0.97).min(c.within(t, y).max(0.03) * 0.96 / q.abs().max(0.05))
    }
    fn end(s: f64) -> f64 { (1.0 - (2.0 * s - 1.0).abs().powf(2.6)).max(0.0).powf(0.6) }
    /// how high the net is at a place of the model's, the tops of its flakes evened out (none: not on it)
    fn net_at(&self, c: &Canoe, x: f64, z: f64) -> Option<f64> {
        const TOP: f64 = 0.9;
        let [x0, x1, ..] = self.net;
        if x < x0 - 0.3 || x > x1 + 0.3 { return None; }
        // (which place of the heap lies there: sought from where it would be if no flake wandered)
        let (mut s, mut q, mut y) = (((x - x0) / (x1 - x0)).clamp(0.0, 1.0), 0.0, 0.0);
        for _ in 0..8 {
            let p = self.heap(s, q, TOP);
            y = p[1];
            q = (z / self.heaped(c, s, q, p)).clamp(-1.0, 1.0);
            s = (s + (x - p[0]) / (x1 - x0)).clamp(0.0, 1.0);
        }
        let p = self.heap(s, q, TOP);
        ((p[0] - x).abs() < 0.05 && (self.heaped(c, s, q, p) * q - z).abs() < 0.05).then_some(y)
    }
}

/// How high one stands at a place in an open craft, her own axes (y): the highest there of her boards or her bottom's planks, a thwart and the heap of
/// net, whose flakes are evened out (within about 4 cm of the drawn one's tops). Over her side: her side's top. The fishing boat's deck, the jet
/// ski's tray: `floor`. Sums only, nothing allocated: a few times a step
pub fn tread(k: u32, x: f32, z: f32) -> f32 {
    let Some(kind) = kind(k) else { return 0.0 };
    let (Some(c), Some(stow)) = (canoe_hull(k), stowed(k)) else { return kind.bottom(x, z).map_or(kind.floor, |y| y.max(kind.floor)) };
    let (x, z) = (-(x as f64).clamp(-c.long / 2.0, c.long / 2.0), -z as f64);
    let t = x / c.long + 0.5;
    let [half, top] = c.section(t, 0.0);
    if z.abs() >= half * IN_Z { return top as f32; }
    let mut y = c.planks(t, z).max(stow.floor);
    // (a thwart goes across her at the height of her side over its middle)
    if let Some(&at) = stow.thwarts.iter().find(|at| (x - **at).abs() <= stow.broad) { y = y.max(stow.top(c, at)); }
    if let Some(net) = stow.net_at(c, x, z) { y = y.max(net); }
    y as f32
}
/// the 14 m canoe as she always was
pub const MIDDLE: Canoe = Canoe { long: 14.0, wide: 1.05, full: 0.55, deep: 0.95, deeper: 0.55, sheer: [0.0; 2], rise: [0.45; 2], late: 6.0 };
/// a dugout and nothing else: low, slim, nearly straight along her side
pub const SMALL: Canoe = Canoe { long: 6.2, wide: 0.42, full: 0.5, deep: 0.46, deeper: -0.55, sheer: [0.09, 0.05], rise: [0.27, 0.21], late: 4.0 };
/// after FAO's drawing GHA-1 of a canoe measured at Chorkor (15.1 x 1.9 x 1.1 m, bow 2.4 m and stern 2.0 m over her keel; 8 knots with 40
/// horsepower): her side sweeps up from her middle, her keel only near her ends, where she closes
pub const LARGE: Canoe = Canoe { long: 17.0, wide: 1.2, full: 0.58, deep: 1.25, deeper: -1.56, sheer: [1.6, 1.45], rise: [1.35, 1.1], late: 6.5 };
pub const LARGEST: Canoe = Canoe { long: 21.0, wide: 1.45, full: 0.55, deep: 1.6, deeper: -1.4, sheer: [1.95, 1.75], rise: [1.6, 1.25], late: 7.0 };

/// a fishing rod in the hand (ROD): x along it to its tip, y up, its reel under it; 0 where the reel's foot sits. Bent by `bend` (how far its
/// tip is pulled aside, y and z, m), the shader draws it as `rod_at` has it (src/render/rod.ts)
pub const ROD_TIP: P = [2.2495, -0.0049, 0.0];
/// the rings the line runs through, from the tip down, and where it leaves the spool
pub const ROD_RINGS: [P; 4] = [ROD_TIP, [1.7015, -0.0123, 0.0], [1.1548, -0.0195, 0.0], [0.6145, -0.0236, 0.0]];
pub const ROD_SPOOL: P = [0.107, -0.096, 0.0];
/// where the grip ends and the rod begins to give; the crank's axle, along z
pub const ROD_GIVES: f32 = 0.16;
pub const ROD_CRANK: P = [-0.0129, -0.1248, -0.0235];
/// the most it is bent (m aside at its tip)
pub const ROD_MOST: f32 = 1.1;
/// a place of the rod's once it is bent
pub fn rod_at(p: P, bend: [f32; 2]) -> P {
    let long = ROD_TIP[0] - ROD_GIVES;
    let t = (p[0] - ROD_GIVES).max(0.0) / long;
    let (b2, up) = (bend[0] * bend[0] + bend[1] * bend[1], 2.0 * t / long);
    // (the rod's middle goes aside by the square of the way along it, and comes back by what that is longer; the rest of it stands square to that)
    let (dy, dz) = (bend[0] * up, bend[1] * up);
    let c = 1.0 / (1.0 + dy * dy + dz * dz).sqrt();
    [p[0] - (2.0 / 3.0) * b2 * t * t * t / long - (p[1] * dy + p[2] * dz) * c, p[1] + bend[0] * t * t, p[2] + bend[1] * t * t]
}

/// how far a pull at its tip bends it (y and z, m): `pull` in newtons, as the rod lies; what goes along the rod bends nothing. A trout's
/// tug (5 N) a hand, 20 N three quarters of all it gives, and never past ROD_MOST
pub fn rod_bend(pull: P) -> [f32; 2] {
    let f = (pull[1] * pull[1] + pull[2] * pull[2]).sqrt();
    if f < 1e-4 { return [0.0; 2]; }
    let b = ROD_MOST * (1.0 - (-f / 16.0).exp()) / f;
    [pull[1] * b, pull[2] * b]
}
/// how many places the line is drawn through: the spool, the rings, and from the tip to its end
pub const ROD_LINE: usize = 26;
/// the line's places: from the spool through the rings to the tip of the rod bent by `bend`, straight from each to the next as a line under any
/// pull is, and from there to `end` with `slack` m more of it out than the way is long, hanging in a bow. From the rod's origin, along the
/// world's axes (y up); `turned`: the rod's x, y and z there
pub fn rod_line(turned: [P; 3], bend: [f32; 2], end: P, slack: f32, out: &mut [f32]) {
    let world = |p: P| -> P { let q = rod_at(p, bend); std::array::from_fn(|k| turned[0][k] * q[0] + turned[1][k] * q[1] + turned[2][k] * q[2]) };
    let first = ROD_RINGS.len();
    let tip = world(ROD_TIP);
    let (d, up): (P, _) = (std::array::from_fn(|k| end[k] - tip[k]), ROD_LINE - 1 - first);
    let (flat, long) = ((d[0] * d[0] + d[2] * d[2]).sqrt(), (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt().max(1e-3));
    // (a shallow bow is 8/3 of its depth squared over its length longer than the straight way; it hangs, so the more upright the less of it)
    let sag = (0.375 * slack.max(0.0) * long).sqrt().min(long) * flat / long;
    for (i, o) in out.chunks_exact_mut(3).take(ROD_LINE).enumerate() {
        let p = if i == 0 { world(ROD_SPOOL) } else if i <= first { world(ROD_RINGS[first - i]) } else {
            let t = (i - first) as f32 / up as f32;
            std::array::from_fn(|k| tip[k] + d[k] * t - if k == 1 { sag * 4.0 * t * (1.0 - t) } else { 0.0 })
        };
        o.copy_from_slice(&p);
    }
}

/// the numbers of a kind; none: a wreck, which is nobody's to ride
pub fn kind(k: u32) -> Option<&'static Kind> {
    Some(match k { CANOE => &KINDS[0], JET => &KINDS[1], CANOE_SMALL => &KINDS[2], CANOE_LARGE => &KINDS[3], CANOE_LARGEST => &KINDS[4], FISHING_BOAT => &KINDS[5], _ => return None })
}
/// where the ground is asked for under what lies on it: at so many places from its bow to its stern, then to its right and its left amidships
pub const LIES_AT: usize = 11;
/// how deep a craft drawn up on a beach has bedded into the sand along her keel (m): shallower, she stands on a knife's edge and looks to
/// hover over it; a jet ski until the edges of her bottom touch (25 Dec 2026). A whole canoe no deeper than the boards over her bottom stand
/// above her keel (Stow `floor`): at 11 cm the sand lay in the 14 m one, whose planks are 4 thick; a wreck may have it in her
pub fn bed(k: u32) -> f32 { match k { JET => 0.12, CANOE => 0.06, CANOE_SMALL => 0.04, FISHING_BOAT => 0.2, _ => 0.11 } }
/// how a thing `long` and `beam` m lies on the ground, which is `ground` m high at LIES_AT places under it: turned up by the first towards its
/// stern and by the second towards its left (rad), its model's origin at the third (m). It bears as a thing does that is let down on it: on
/// the ground's highest places under its keel to either side of its middle, across a dip or on the crest between, bedded in the
/// sand; `foot`: its model's lowest point, for what has no keel in the table
pub fn lies(kind_: u32, long: f32, beam: f32, foot: f32, ground: &[f32]) -> [f32; 3] {
    let Ok(g) = <&[f32; LIES_AT + 2]>::try_from(ground) else { return [0.0; 3] };
    let (k, at) = (kind(kind_), |i: usize| i as f32 / (LIES_AT - 1) as f32);
    let (size, mid) = (k.map_or(1.0, |k| long / k.long), LIES_AT / 2);
    // (how high her origin would have to be for her keel to clear the ground there)
    let h: [(f32, f32); LIES_AT] = std::array::from_fn(|i| { let x = (at(i) - 0.5) * long; (x, g[i] - k.map_or(foot, |k| k.section(-x / size).keel * size)) });
    // the line over all of them that is lowest at her middle: the highest there of those from a place before it to one behind
    let mut top = h[mid].1;
    for a in &h[..mid] { for b in &h[mid + 1..] { top = top.max(a.1 + (b.1 - a.1) * -a.0 / (b.0 - a.0)); } }
    let up = h[mid + 1..].iter().map(|q| (q.1 - top) / q.0).fold(f32::MIN, f32::max);
    let down = h[..mid].iter().map(|q| (q.1 - top) / q.0).fold(f32::MAX, f32::min);
    let pitch = ((up + down) / 2.0).clamp(-0.45, 0.45);
    let roll = ((g[LIES_AT + 1] - g[LIES_AT]) / beam.max(0.1)).clamp(-0.45, 0.45);
    let up = h.iter().map(|q| q.1 - pitch * q.0).fold(f32::MIN, f32::max);
    [pitch.atan(), roll.atan(), up - if k.is_some() { bed(kind_) } else { 0.0 }]
}
/// a canoe's hull as sums (a wreck's too: she was the 14 m one)
pub fn canoe_hull(k: u32) -> Option<&'static Canoe> {
    Some(match k { CANOE | BOW | STERN | BROKEN => &MIDDLE, CANOE_SMALL => &SMALL, CANOE_LARGE => &LARGE, CANOE_LARGEST => &LARGEST, _ => return None })
}
/// a place of hers in her drawn model, and back
pub fn model(p: P) -> P { [-p[0], p[1], -p[2]] }

/// an open hull as something that takes on water, for wasm/accra-shore boats.rs (its HULL) and in her model's frame: her length, her wood's
/// thickness (mm), how far in her inside is drawn (m), her engine (kg; its place if it is no outboard), how much of her there is to move
/// besides (kg), `load` as it is given (kg, her usual one), half her width, her keel and her side's top at `stations` places from her bow to
/// her stern; and where she is not round, half her outside at each. None: nothing that fills
pub fn floods(k: u32, load: f32, stations: usize) -> Option<Vec<f32>> {
    const NO: f32 = f32::NAN;
    let c = kind(k).filter(|c| c.open)?;
    // (four fingers of wood in a canoe of 14 m, FAO/IDAF working paper 35; a dugout is cut thinner, for her crew carries her up the beach; the
    // boat's planks, her frames and her ceiling taken together. The boat's diesel stands under her deck, abaft her wheelhouse)
    let (wood, wall, engine) = match k {
        CANOE_SMALL => (35.0, 0.0, [0.0, NO, NO, NO]),
        CANOE_LARGE => (90.0, 0.0, [130.0, NO, NO, NO]),
        CANOE_LARGEST => (100.0, 0.0, [160.0, NO, NO, NO]),
        FISHING_BOAT => (100.0, 0.25, [650.0, 0.3, 0.75, 0.0]),
        _ => (80.0, 0.0, [120.0, NO, NO, NO]),
    };
    let mut o = vec![c.long, wood, wall];
    o.extend(engine);
    o.extend([c.mass / 1.08, load]);
    let at = |i: usize| i as f32 / (stations - 1) as f32;
    for i in 0..stations { let s = c.section(c.long * (0.5 - at(i))); o.extend([s.half, s.keel, s.side]); }
    if k == FISHING_BOAT {
        for i in 0..stations {
            let u = at(i) * (BOAT_SKIN.len() - 1) as f32;
            let j = (u as usize).min(BOAT_SKIN.len() - 2);
            for (p, q) in BOAT_SKIN[j].iter().zip(&BOAT_SKIN[j + 1]) { o.extend([0, 1].map(|e| p[e] + (q[e] - p[e]) * (u - j as f32))); }
        }
    }
    Some(o)
}
/// half the fishing boat's outside, measured on her near model at 16 places from her bow to her stern: nine points one as far as the next from
/// her side's top to her keel, how far out and how high (within 4 cm of her planks along her middle, 7 at her ends)
#[rustfmt::skip]
const BOAT_SKIN: [[P2; 9]; 16] = [
    [[0.17, 2.58], [0.07, 2.45], [0.00, 2.30], [0.00, 2.08], [0.00, 1.86], [0.00, 1.64], [0.00, 1.43], [0.00, 1.21], [0.00, 0.99]],
    [[0.66, 2.48], [0.58, 2.32], [0.48, 2.17], [0.40, 1.96], [0.34, 1.74], [0.28, 1.52], [0.23, 1.30], [0.16, 1.08], [0.00, 0.97]],
    [[1.04, 2.34], [0.94, 2.16], [0.89, 1.90], [0.82, 1.64], [0.71, 1.39], [0.56, 1.16], [0.40, 0.94], [0.21, 0.74], [0.00, 0.60]],
    [[1.29, 2.24], [1.24, 1.99], [1.20, 1.70], [1.10, 1.42], [0.94, 1.17], [0.74, 0.94], [0.47, 0.81], [0.23, 0.65], [0.00, 0.49]],
    [[1.49, 2.16], [1.44, 1.89], [1.40, 1.58], [1.31, 1.28], [1.11, 1.04], [0.85, 0.86], [0.56, 0.74], [0.26, 0.61], [0.00, 0.46]],
    [[1.61, 2.09], [1.57, 1.81], [1.54, 1.48], [1.43, 1.17], [1.18, 0.96], [0.90, 0.80], [0.59, 0.70], [0.28, 0.58], [0.00, 0.44]],
    [[1.68, 2.02], [1.65, 1.73], [1.62, 1.40], [1.50, 1.10], [1.23, 0.90], [0.93, 0.77], [0.61, 0.67], [0.30, 0.56], [0.00, 0.44]],
    [[1.72, 1.95], [1.69, 1.66], [1.67, 1.33], [1.53, 1.04], [1.26, 0.85], [0.95, 0.73], [0.62, 0.65], [0.31, 0.54], [0.00, 0.43]],
    [[1.72, 1.92], [1.70, 1.62], [1.68, 1.29], [1.53, 1.01], [1.27, 0.81], [0.95, 0.72], [0.63, 0.64], [0.31, 0.55], [0.00, 0.45]],
    [[1.71, 1.88], [1.69, 1.59], [1.68, 1.27], [1.53, 0.99], [1.26, 0.80], [0.95, 0.72], [0.63, 0.64], [0.31, 0.55], [0.00, 0.47]],
    [[1.69, 1.86], [1.67, 1.57], [1.66, 1.25], [1.52, 0.98], [1.25, 0.80], [0.94, 0.73], [0.62, 0.65], [0.31, 0.57], [0.00, 0.50]],
    [[1.67, 1.85], [1.65, 1.57], [1.63, 1.26], [1.50, 0.98], [1.24, 0.81], [0.93, 0.74], [0.62, 0.67], [0.31, 0.60], [0.00, 0.53]],
    [[1.62, 1.85], [1.60, 1.56], [1.59, 1.29], [1.53, 1.06], [1.28, 0.86], [0.96, 0.77], [0.64, 0.70], [0.32, 0.63], [0.00, 0.57]],
    [[1.58, 1.86], [1.54, 1.57], [1.54, 1.34], [1.53, 1.12], [1.28, 0.92], [0.98, 0.81], [0.65, 0.74], [0.33, 0.67], [0.00, 0.62]],
    [[1.52, 1.89], [1.49, 1.60], [1.49, 1.43], [1.48, 1.17], [1.25, 0.96], [0.95, 0.85], [0.64, 0.78], [0.32, 0.73], [0.00, 0.68]],
    [[1.47, 1.90], [1.44, 1.64], [1.45, 1.48], [1.39, 1.20], [1.11, 1.10], [0.83, 1.05], [0.54, 1.04], [0.24, 1.04], [0.00, 0.99]],
];
type P2 = [f32; 2];

impl Kind {
    /// her section at `x` along her (bow: long / 2)
    pub fn section(&self, x: f32) -> Section {
        let t = (0.5 - x / self.long).clamp(0.0, 1.0);
        match &self.shape {
            Shape::Canoe(c) => {
                let ([z, side], [_, keel]) = (c.section(t as f64, 0.0), c.section(t as f64, std::f64::consts::FRAC_PI_2));
                Section { x, half: z as f32, keel: keel as f32, side: side as f32 }
            }
            Shape::Cut(s) => {
                let u = t * (SECTIONS - 1) as f32;
                let i = (u as usize).min(SECTIONS - 2);
                let at = |k: usize| s[i][k] + (s[i + 1][k] - s[i][k]) * (u - i as f32);
                Section { x, half: at(0), keel: at(1), side: at(2) }
            }
        }
    }
    /// the same at SECTIONS places from her bow to her stern: a hull to ask often is these, kept
    pub fn sections(&self) -> [Section; SECTIONS] {
        std::array::from_fn(|i| self.section(self.long * (0.5 - i as f32 / (SECTIONS - 1) as f32)))
    }
    /// half her width at the height `y` of a section (0 outside it)
    pub fn half_at(&self, s: &Section, y: f32) -> f32 {
        if y <= s.keel || y >= s.side { return 0.0; }
        s.half * hull::wide(self.rail as f64, y as f64, s.keel as f64, s.side as f64) as f32
    }
    /// how low her bottom is at (x, z) (none: that is outside her)
    pub fn bottom(&self, x: f32, z: f32) -> Option<f32> {
        if x.abs() > self.long * 0.5 { return None; }
        let s = self.section(x);
        let c = z.abs() / s.half.max(1e-4);
        if c >= 1.0 { return None; }
        let up = if self.rail > 0.0 { self.rail.min(s.side) } else { s.side };
        Some(s.keel + (up - s.keel) * if self.rail > 0.0 { c * c } else { 1.0 - (1.0 - c * c).sqrt() })
    }
    /// how much water she pushes aside sunk level to `y` (m3)
    pub fn displaces(&self, y: f32) -> f32 {
        const ALONG: usize = 64;
        const UP: usize = 24;
        let mut v = 0.0;
        for i in 0..ALONG {
            let s = self.section(self.long * (0.5 - (i as f32 + 0.5) / ALONG as f32));
            let top = y.min(s.side);
            if top <= s.keel { continue; }
            let h = (top - s.keel) / UP as f32;
            for k in 0..UP { v += 2.0 * self.half_at(&s, s.keel + (k as f32 + 0.5) * h) * h; }
        }
        v * self.long / ALONG as f32
    }
    /// the still water's level against her with nobody aboard, moored or adrift: where she pushes aside what she weighs
    pub fn moored(&self) -> f32 {
        let (mut lo, mut hi) = (self.section(0.0).keel, self.water);
        for _ in 0..16 { let m = (lo + hi) * 0.5; if self.displaces(m) * 1025.0 < self.mass { lo = m } else { hi = m } }
        hi
    }
    /// how deep she sits with her usual crew (m)
    pub fn draught(&self) -> f32 { self.water - self.section(0.0).keel }
}

const AHEAD: f32 = 0.0;
/// somebody on a thwart, their feet before them on what is there (`floor`: how high under the left one, the right one), nothing in their hands
const fn thwart(does: Does, x: f32, y: f32, z: f32, floor: [f32; 2], off: f32) -> Seat {
    Seat { does, at: [x, y, z], faces: AHEAD, astride: false, feet: [[x + 0.42, floor[0], z - 0.12], [x + 0.42, floor[1], z + 0.12]], hands: [None, None], off: [0.0, off] }
}
/// on a thwart too high over her boards for their feet and as broad as a bench: the thighs along it, the legs down before it from the knee (how far
/// the soles are before the seat's middle and under its top: level thighs, for a leg of 0.87 m)
const HANGS: [f32; 2] = [0.53, 0.43];
const fn bench(x: f32, y: f32, z: f32, off: f32) -> Seat {
    Seat { does: Does::Sit, at: [x, y, z], faces: AHEAD, astride: false, feet: [[x + HANGS[0], y - HANGS[1], z - 0.12], [x + HANGS[0], y - HANGS[1], z + 0.12]], hands: [None, None], off: [0.0, off] }
}
/// in over her side by the thwart at `x`: `z` her side there, `y` the water, `rail` her side's top
const fn over(x: f32, z: f32, y: f32, rail: f32, floor: f32, seat: usize) -> Climb {
    let way = if z > 0.0 { -1.0 } else { 1.0 };
    Climb { at: [x, y, z - 0.12 * way], hold: [x, rail, z], into: [0.0, way], lands: [x, floor, z + 0.55 * way], seat }
}
/// the outboard on her right at her stern, its screw 0.66 m under its clamp, `leg` more on a long shaft
const fn outboard(clamp: P, leg: f32, thrust: f32, top: f32) -> Drive {
    Drive { by: By::Tiller, screw: [clamp[0] - 0.22, clamp[1] - 0.66 - leg, clamp[2]], pivot: clamp, turns: 0.6, pushes: 0.6, thrust, astern: thrust * 0.35, top, spools: 1.2 }
}

/// the outboard's grip with its tiller raised by RAISED, from its clamp: over a canoe's high side (the 14 m one's too since 25 Dec 2026, and the largest's
/// clamp a hand higher: the arm down to it went through the beam the motor hangs from)
pub const RAISED: f64 = 0.75;
/// (on the drawn tiller, 7 cm from its end, on the clamp's middle line: craft.rs tiller_in_the_hand holds it there. It was 17 cm beside it until 25 Dec 2026)
const GRIP: [f32; 2] = [0.437, 0.379];
/// at the tiller of a high one: as on a bench, the feet towards her middle, clear of her side
const fn helm(at: P, faces: f32, pivot: P) -> Seat {
    let [x, y] = [at[0] + HANGS[0], at[1] - HANGS[1]];
    Seat { does: Does::Steer, at, faces, astride: false, feet: [[x, y, at[2] - 0.2], [x, y, at[2] + 0.04]], hands: [None, Some([pivot[0] + GRIP[0], pivot[1] + GRIP[1], pivot[2]])], off: [0.0, -1.0] }
}
const LARGE_MOTOR: P = [-5.8, 1.05, 1.02];
const LARGEST_MOTOR: P = [-7.3, 1.4, 1.2];
/// how much longer the shaft of theirs is (m)
pub const LEG: [f32; 2] = [0.12, 0.35];

// (the canoes' hulls and thwarts are craft.rs'; the jet ski's and the fishing boat's sections are cut from their models. The tests hold the
// seats, the floors and the weights to them)
static KINDS: [Kind; 6] = [
    // the 14 m canoe with an outboard of 40 horsepower
    Kind {
        name: "canoe", long: 14.0, beam: 2.1, deep: 0.95, water: 0.42, mass: 3780.0, heavy: [-0.3, 0.45, 0.0], crew: 5, most: 12, rail: 0.0, open: true, floor: 0.135,
        drive: Some(outboard([-5.4, 0.728, 0.85], 0.0, 1500.0, 7.5)),
        seats: &[
            // (on a thwart's fore edge, which the thigh then goes over and not through; nobody paddles one with a motor: her paddles lie on her thwarts)
            Seat { does: Does::Steer, at: [-4.6, 0.79, 0.1], faces: 0.35, astride: false, feet: [[-4.18, 0.135, 0.0], [-4.18, 0.15, 0.24]], hands: [None, Some([-5.4 + GRIP[0], 0.728 + GRIP[1], 0.85])], off: [0.0, -1.0] },
            thwart(Does::Sit, 3.57, 0.791, 0.3, [0.135, 0.263], 1.0), thwart(Does::Sit, 3.57, 0.791, -0.3, [0.263, 0.135], -1.0),
            // (the feet of the first on the net's end)
            thwart(Does::Sit, 1.47, 0.753, 0.0, [0.42, 0.44], 1.0), thwart(Does::Sit, -2.73, 0.767, 0.0, [0.135; 2], -1.0),
        ],
        climbs: &[over(2.45, 0.98, 0.42, 1.01, 0.2, 3), over(2.45, -0.98, 0.42, 1.01, 0.2, 3), over(-2.1, 1.0, 0.42, 1.01, 0.2, 0), over(-2.1, -1.0, 0.42, 1.01, 0.2, 0)],
        shape: Shape::Canoe(MIDDLE),
    },
    // the jet ski: a runabout for two or three, 1.6 litres
    Kind {
        name: "jet ski", long: 3.36, beam: 1.24, deep: 0.47, water: 0.255, mass: 385.0, heavy: [-0.3, 0.38, 0.0], crew: 1, most: 3, rail: 0.35, open: false, floor: 0.35,
        drive: Some(Drive { by: By::Bars, screw: [-1.55, 0.16, 0.0], pivot: [0.5, 0.88, 0.0], turns: 0.42, pushes: 0.35, thrust: 3800.0, astern: 700.0, top: 27.0, spools: 0.45 }),
        seats: &[
            Seat { does: Does::Steer, at: [-0.12, 0.78, 0.0], faces: AHEAD, astride: true, feet: [[0.12, 0.35, -0.4], [0.12, 0.35, 0.4]], hands: [Some([0.33, 1.01, -0.33]), Some([0.33, 1.01, 0.33])], off: [0.0, 1.0] },
            Seat { does: Does::Sit, at: [-0.62, 0.88, 0.0], faces: AHEAD, astride: true, feet: [[-0.42, 0.36, -0.4], [-0.42, 0.36, 0.4]], hands: [None, None], off: [0.0, -1.0] },
        ],
        // over her stern: the swim board
        climbs: &[Climb { at: [-1.85, 0.255, 0.0], hold: [-1.4, 0.45, 0.0], into: [1.0, 0.0], lands: [-1.3, 0.45, 0.0], seat: 0 }],
        shape: Shape::Cut([
            [0.05, 0.34, 0.40], [0.27, 0.28, 0.48], [0.43, 0.13, 0.55], [0.52, 0.06, 0.60], [0.57, 0.02, 0.60], [0.60, 0.01, 0.54], [0.61, 0.0, 0.49], [0.62, 0.0, 0.47],
            [0.62, 0.0, 0.47], [0.62, 0.0, 0.47], [0.61, 0.0, 0.47], [0.61, 0.0, 0.48], [0.61, 0.0, 0.49], [0.61, 0.0, 0.49], [0.60, 0.05, 0.45], [0.30, 0.34, 0.39],
        ]),
    },
    // the small dugout: one or two, with paddles
    Kind {
        name: "small canoe", long: 6.2, beam: 0.84, deep: 0.46, water: 0.21, mass: 130.0, heavy: [0.0, 0.2, 0.0], crew: 2, most: 3, rail: 0.0, open: true, floor: 0.125,
        drive: None,
        seats: &[
            thwart(Does::PaddleRight, -1.75, 0.4, 0.0, [0.125; 2], 1.0), thwart(Does::PaddleLeft, 1.55, 0.41, 0.0, [0.173; 2], -1.0),
        ],
        climbs: &[over(0.0, 0.42, 0.21, 0.49, 0.125, 0), over(0.0, -0.42, 0.21, 0.49, 0.125, 0)],
        shape: Shape::Canoe(SMALL),
    },
    Kind {
        name: "large canoe", long: 17.0, beam: 2.4, deep: 1.25, water: 0.505, mass: 5400.0, heavy: [-0.4, 0.55, 0.0], crew: 10, most: 20, rail: 0.0, open: true, floor: 0.42,
        drive: Some(outboard(LARGE_MOTOR, LEG[0], 1600.0, 6.5)),
        seats: &[
            helm([-5.1, 1.40, 0.5], 0.35, LARGE_MOTOR),
            bench(4.55, 1.424, 0.5, 1.0), bench(4.55, 1.424, -0.5, -1.0),
            // (beside the paddles, beside the oar)
            bench(3.2, 1.298, 0.3, 1.0), bench(-2.2, 1.202, 0.3, 1.0),
        ],
        climbs: &[over(2.5, 1.125, 0.505, 1.41, 0.42, 3), over(2.5, -1.125, 0.505, 1.41, 0.42, 3), over(-2.9, 1.1, 0.505, 1.43, 0.42, 0), over(-2.9, -1.1, 0.505, 1.43, 0.42, 0)],
        shape: Shape::Canoe(LARGE),
    },
    Kind {
        name: "purse-seine canoe", long: 21.0, beam: 2.9, deep: 1.6, water: 0.6, mass: 9900.0, heavy: [-0.5, 0.7, 0.0], crew: 18, most: 35, rail: 0.0, open: true, floor: 0.6,
        drive: Some(outboard(LARGEST_MOTOR, LEG[1], 1700.0, 5.5)),
        seats: &[
            helm([-6.6, 1.818, 0.55], 0.35, LARGEST_MOTOR),
            bench(5.8, 1.842, 0.6, 1.0), bench(5.8, 1.842, -0.6, -1.0),
            bench(4.3, 1.704, 0.35, 1.0), bench(-4.85, 1.713, 0.45, 1.0),
        ],
        climbs: &[over(3.6, 1.33, 0.6, 1.81, 0.6, 3), over(3.6, -1.33, 0.6, 1.81, 0.6, 3), over(-4.0, 1.305, 0.6, 1.82, 0.6, 0), over(-4.0, -1.305, 0.6, 1.82, 0.6, 0)],
        shape: Shape::Canoe(LARGEST),
    },
    // the wooden fishing boat: an inboard diesel, a wheelhouse forward, her working deck aft
    Kind {
        name: "fishing boat", long: 8.48, beam: 3.38, deep: 1.5, water: 0.98, mass: 4200.0, heavy: [-0.42, 0.95, 0.0], crew: 3, most: 7, rail: 1.2, open: true, floor: 0.87,
        drive: Some(Drive { by: By::Wheel, screw: [-3.05, 0.35, 0.0], pivot: [1.18, 1.916, -0.41], turns: 4.7, pushes: 0.6, thrust: 5200.0, astern: 2600.0, top: 4.6, spools: 2.2 }),
        seats: &[
            // (in the wheelhouse, behind the wheel, a hand on either side of its rim)
            // (her wheel: the two ends of its width, the rim a little in from them; the hands go to ten and two on it: accra-phys board.rs rim_hands)
            Seat { does: Does::Steer, at: [0.80, 0.97, -0.41], faces: AHEAD, astride: false, feet: [[0.80, 0.97, -0.55], [0.80, 0.97, -0.27]], hands: [Some([1.19, 1.913, -0.655]), Some([1.19, 1.913, -0.161])], off: [-1.0, 0.0] },
            Seat { does: Does::Stand, at: [-3.0, 0.87, 0.95], faces: 1.57, astride: false, feet: [[-2.86, 0.87, 0.95], [-3.14, 0.87, 0.95]], hands: [None, None], off: [0.0, 1.0] },
            Seat { does: Does::Stand, at: [-3.0, 0.87, -0.95], faces: -1.57, astride: false, feet: [[-3.14, 0.87, -0.95], [-2.86, 0.87, -0.95]], hands: [None, None], off: [0.0, -1.0] },
        ],
        climbs: &[over(-0.75, 1.72, 0.98, 1.98, 0.88, 1), over(-0.75, -1.72, 0.98, 1.98, 0.88, 2)],
        shape: Shape::Cut([
            [0.05, 1.10, 2.62], [0.22, 0.83, 2.50], [0.67, 0.69, 2.36], [1.05, 0.64, 2.26], [1.32, 0.59, 2.18], [1.48, 0.58, 2.11], [1.60, 0.54, 2.04], [1.67, 0.53, 1.97],
            [1.68, 0.49, 1.94], [1.68, 0.52, 1.90], [1.67, 0.53, 1.88], [1.64, 0.54, 1.87], [1.60, 0.58, 1.87], [1.54, 0.62, 1.88], [1.48, 0.69, 1.91], [1.30, 1.10, 1.92],
        ]),
    },
];

#[cfg(test)]
mod tests {
    use super::*;
    const PERSON: f32 = 72.0;

    /// she weighs, with her usual crew, what the water she pushes aside weighs at the level she is drawn at; each seat is in her, each
    /// climb at her side, each screw under water
    #[test]
    fn craft_table() {
        let mut off = 0;
        for k in 0..HOW_MANY {
            let Some(c) = kind(k) else { assert!((BOW..=BROKEN).contains(&k)); continue };
            let (aside, weighs) = (c.displaces(c.water) * 1025.0, c.mass + c.crew as f32 * PERSON);
            println!("{:18} {:5.1} x {:.2} x {:.2} m, draws {:.2}, afloat at {aside:6.0} kg, weighs {weighs:6.0}, brimful {:6.0}", c.name, c.long, c.beam, c.deep, c.draught(), c.displaces(9.0) * 1025.0);
            let mid = (0..64).map(|i| c.section(c.long * (0.5 - i as f32 / 63.0))).fold(0.0f32, |m, s| m.max(s.half));
            assert!((2.0 * mid - c.beam).abs() < 0.08, "{} beam {}", c.name, 2.0 * mid);
            let at = (0..400).map(|i| i as f32 * 0.005).find(|y| c.displaces(*y) * 1025.0 >= weighs).unwrap_or(9.0);
            println!("  lies at {at:.3}; side at her seats {:?}, floors at her climbs {:?}", c.seats.iter().map(|s| (s.at[0], c.section(s.at[0]).side, c.section(s.at[0]).half)).collect::<Vec<_>>(), c.climbs.iter().map(|s| (c.section(s.at[0]).half, c.section(s.at[0]).side)).collect::<Vec<_>>());
            for s in c.seats {
                let q = c.section(s.at[0]);
                assert!(s.at[2].abs() < q.half && s.at[1] > q.keel, "{} {s:?}", c.name);
            }
            if (at - c.water).abs() > 0.03 { println!("  she does not lie at her water line"); off += 1; continue; }
            for w in c.climbs {
                assert!((w.at[1] - c.water).abs() < 1e-3 && w.seat < c.seats.len() && w.hold[1] > c.water, "{} {w:?}", c.name);
                assert!(w.at[0].abs() > c.long * 0.5 || c.bottom(w.at[0], w.at[2]).is_none_or(|b| b > c.water - 0.05), "{} {w:?}", c.name);
            }
            if let Some(d) = c.drive { assert!(d.screw[1] < c.water - 0.08, "{}", c.name); }
        }
        assert_eq!(off, 0);
    }
    /// the rod keeps its length as it bends, and is as it was where it is held
    #[test]
    fn rod_line_runs() {
        let mut o = [0.0; ROD_LINE * 3];
        let level = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
        let bend = rod_bend([-3.0, -14.0, 0.0]);
        assert!(bend[0] < -0.5 && bend[0] > -ROD_MOST && bend[1] == 0.0 && rod_bend([9.0, 0.0, 0.0]) == [0.0; 2]);
        rod_line(level, bend, [12.0, -1.5, 3.0], 0.4, &mut o);
        let at = |i: usize| -> P { [o[i * 3], o[i * 3 + 1], o[i * 3 + 2]] };
        let tip = rod_at(ROD_TIP, bend);
        assert!((0..3).all(|k| (at(ROD_RINGS.len())[k] - tip[k]).abs() < 1e-5 && (at(ROD_LINE - 1)[k] - [12.0, -1.5, 3.0][k]).abs() < 1e-5));
        // (as long as was let out, near enough; and it hangs under the straight way)
        let d = |a: P, b: P| ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)).sqrt();
        let out: f32 = (ROD_RINGS.len()..ROD_LINE - 1).map(|i| d(at(i), at(i + 1))).sum();
        let way = d(tip, [12.0, -1.5, 3.0]);
        println!("the line out: {out:.2} over {way:.2} m");
        assert!((out - way - 0.4).abs() < 0.08, "{out} {way}");
    }
    #[test]
    fn rod_bends() {
        for bend in [[0.0, 0.0], [-0.4, 0.2], [-1.0, 0.0], [0.6, -0.6]] {
            let (mut l, mut was) = (0.0, rod_at([-0.4, 0.0, 0.0], bend));
            assert!(was == [-0.4, 0.0, 0.0]);
            for i in 1..=400 { let q = rod_at([-0.4 + i as f32 / 400.0 * (ROD_TIP[0] + 0.4), 0.0, 0.0], bend); l += ((q[0] - was[0]).powi(2) + (q[1] - was[1]).powi(2) + (q[2] - was[2]).powi(2)).sqrt(); was = q; }
            println!("{bend:?}: {l:.3} of {:.3}, its tip at {was:?}", ROD_TIP[0] + 0.4);
            assert!((l / (ROD_TIP[0] + 0.4) - 1.0).abs() < 0.03);
        }
    }
    /// whoever sits in a canoe sits on a thwart she is drawn with, and whoever climbs in comes down beside them (two of the 14 m one's seats had been
    /// put where the model's x has them, bow for stern, and her helmsman sat on nothing: 25 Dec 2026)
    #[test]
    fn seats_have_wood_under_them() {
        for k in [CANOE, CANOE_SMALL, CANOE_LARGE, CANOE_LARGEST] {
            let c = kind(k).unwrap();
            let off: Vec<_> = c.seats.iter().map(|s| (s, tread(k, s.at[0], s.at[2]))).filter(|(s, y)| (s.at[1] - y).abs() > 0.005).map(|(s, y)| format!("{:?} sits at {:?}, over {y:.3}", s.does, s.at)).collect();
            assert!(off.is_empty(), "{}: {off:#?}", c.name);
            // (and their soles are on what is there, or hang over it as far as a leg does: never in it)
            let in_wood: Vec<_> = c.seats.iter().flat_map(|s| s.feet.iter().map(move |f| (s, f, tread(k, f[0], f[2])))).filter(|(s, f, y)|
                (f[1] - y).abs() > 0.03 && (f[1] < *y || (s.at[1] - f[1] - HANGS[1]).abs() > 0.01)).map(|(s, f, y)| format!("{:?} at {:?} has a sole at {f:?}, over {y:.3}", s.does, s.at)).collect();
            assert!(in_wood.is_empty(), "{}: {in_wood:#?}", c.name);
            for s in c.climbs { assert!(stowed(k).unwrap().thwarts.iter().all(|x| (-*x as f32 - s.lands[0]).abs() > 0.3), "{}: {:?}", c.name, s.lands); }
        }
    }
    /// drawn up on a beach a craft lies along it: her keel in the sand a little and nowhere far off it, and level ground leaves her level
    #[test]
    fn lies_on_the_beach() {
        for k in [CANOE, JET, CANOE_SMALL, CANOE_LARGE, CANOE_LARGEST, FISHING_BOAT] {
            let c = kind(k).unwrap();
            for slope in [0.0f32, 0.1, -0.16] {
                let ground = |x: f32, z: f32| 3.0 + x * slope + z * 0.05;
                let mut g: Vec<f32> = (0..LIES_AT).map(|i| ground((i as f32 / (LIES_AT - 1) as f32 - 0.5) * c.long, 0.0)).collect();
                g.extend([ground(0.0, -c.beam / 2.0), ground(0.0, c.beam / 2.0)]);
                let [p, r, up] = lies(k, c.long, c.beam, 0.0, &g);
                assert!((p.tan() - slope).abs() < 0.012 && (r.tan() - 0.05).abs() < 1e-3, "{k}: {p} {r}");
                let gap = (0..40).map(|i| { let x = (i as f32 / 39.0 - 0.5) * c.long; up + p.tan() * x + c.section(-x).keel - ground(x, 0.0) }).fold(f32::MAX, f32::min);
                assert!((-bed(k) - 0.02..=-bed(k) + 0.01).contains(&gap), "{k}: {gap} off the sand");
            }
            // (over a dip she bears at both ends; the sand is nowhere in her)
            let dip = |x: f32| if x > 0.0 { 0.5 * x } else { -0.1 * x };
            let g: Vec<f32> = (0..LIES_AT).map(|i| dip((i as f32 / (LIES_AT - 1) as f32 - 0.5) * c.long)).chain([0.0, 0.0]).collect();
            let [p, _, up] = lies(k, c.long, c.beam, 0.0, &g);
            let over = |x: f32| up + p.tan() * x + c.section(-x).keel - dip(x);
            let (bow, stern) = ((0..20).map(|i| over(-c.long * 0.5 * i as f32 / 19.0)).fold(f32::MAX, f32::min), (0..20).map(|i| over(c.long * 0.5 * i as f32 / 19.0)).fold(f32::MAX, f32::min));
            assert!((bow + bed(k)).abs() < 0.05 && (stern + bed(k)).abs() < 0.05, "{k}: {bow} {stern} over a dip");
        }
    }
}
