//! The two skeletons (tools/animals/rig.py writes the bones in this order) and a model's own measurements.
use crate::math::*;
pub const NB: usize = 30;
pub const ROOT: usize = 0;
// the quadruped's
pub const SPINE: usize = 1; pub const CHEST: usize = 2; pub const NECK0: usize = 3; pub const NECK1: usize = 4; pub const HEAD: usize = 5; pub const JAW: usize = 6;
pub const TAIL0: usize = 7; pub const EARL: usize = 10; pub const EARR: usize = 11;
/// scapula, humerus, radius, cannon, hoof (left; the right 5 on), femur, tibia, cannon, hoof (left; the right 4 on)
pub const FORE: usize = 12; pub const HIND: usize = 22;
// the bird's
pub const B_CHEST: usize = 1; pub const B_NECK0: usize = 2; pub const B_NECK1: usize = 3; pub const B_HEAD: usize = 4; pub const B_TAIL: usize = 5; pub const B_LEG: usize = 6; pub const B_WING: usize = 14;

#[derive(Clone, Copy, PartialEq)]
pub enum Kind { Horse, Dog, Cat, Cattle, Goat, Hen, Cock, Chick, Dove }
impl Kind {
    pub fn of(k: u32) -> Kind { use Kind::*; [Horse, Dog, Cat, Cattle, Goat, Hen, Cock, Chick, Dove][(k as usize).min(8)] }
    pub fn bird(self) -> bool { matches!(self, Kind::Hen | Kind::Cock | Kind::Chick | Kind::Dove) }
    /// eats off the ground with its head down for minutes on end
    pub fn grazer(self) -> bool { matches!(self, Kind::Horse | Kind::Cattle | Kind::Goat) }
}

#[derive(Clone)]
pub struct Model {
    pub kind: Kind, pub nb: usize, pub head: [V; NB], pub tail: [V; NB], pub par: [i32; NB],
    /// its legs' top (hip or shoulder) over the ground, how high its belly is, the nose's place, its size for the levels
    pub leg: f32, pub layer: f32, pub belly: f32, pub nose: V, pub size: f32,
    /// a horse's: the middle of the saddle's seat, the halter's left side where the ropes are tied
    pub ride: V, pub bit: V,
    /// its first tack list (lib.rs), under 0: none
    pub tack: i32,
}
impl Model {
    /// `f`: head and tail of each bone, then the belly's height, the size and its first picture
    pub fn new(kind: Kind, nb: usize, f: &[f32], par: &[f32]) -> Model {
        let mut m = Model { kind, nb, head: [[0.0; 3]; NB], tail: [[0.0; 3]; NB], par: [-1; NB], leg: 0.0, layer: f[nb * 6 + 2], belly: f[nb * 6], nose: [0.0; 3], ride: [0.0; 3], bit: [0.0; 3], tack: -1, size: f[nb * 6 + 1] };
        for b in 0..nb { let k = b * 6; m.head[b] = [f[k], f[k + 1], f[k + 2]]; m.tail[b] = [f[k + 3], f[k + 4], f[k + 5]]; m.par[b] = par[b] as i32; }
        m.leg = if kind.bird() { m.head[B_LEG][1] } else { m.head[HIND][1] };
        m.nose = if kind.bird() { m.tail[B_HEAD] } else { m.tail[HEAD] };
        m
    }
}

/// a leg: its joints from the top of what folds to the fetlock and the toe, and how each piece turns as it folds
#[derive(Clone, Copy)]
pub struct Leg { pub first: usize, pub fold: [f32; 3], pub lie: [f32; 4], pub top: usize }
// (legs in order: left fore 0, right fore 1, left hind 2, right hind 3)
/// `first` the first bone that folds (humerus, femur, a bird's thigh), `top` what carries it
pub fn leg(k: Kind, l: usize) -> Leg {
    if k.bird() { return Leg { first: B_LEG + l * 4, fold: [-0.75, 0.75, -0.6], lie: [-0.7, 1.1, -1.35, 0.0], top: ROOT }; }
    let paws = matches!(k, Kind::Dog | Kind::Cat);
    if l < 2 { Leg { first: FORE + l * 5 + 1, fold: [0.40, -0.70, 1.0], lie: if paws { [0.55, -1.45, -1.50, -0.1] } else { [0.45, -1.45, 1.35, 1.5] }, top: FORE + l * 5 } }
    else { Leg { first: HIND + (l - 2) * 4, fold: [-0.62, 0.62, -0.72], lie: if paws { [-0.85, 0.75, -1.25, -0.1] } else { [-0.85, 0.80, -1.30, -1.0] }, top: ROOT } }
}
