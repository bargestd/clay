//! The foot of a railway's ballast (docs/research/train, 29 Dec 2026): one rule for the bank the road worker lays
//! (wasm/accra-gen roads/rail.rs) and the loose stones the modelled track scatters down it (src/rail/track.ts).
//! The foot lay a fixed 2.1 m out and dropped to the ground there: where the ground falls away the bank stood as a wall.
//! Here it runs out along its own 1:1.5 to where it meets the ground, no nearer than a hand past the crest, no further
//! than FOOT_MAX (a road or a wall may stand there: past it the face is steeper).

pub const CREST: f64 = 1.6;
pub const FOOT_MAX: f64 = 3.8;
const RUN: f64 = 1.5;
/// how far under the ground the foot is buried
pub const BURIED: f64 = 0.03;

/// how far from the line the foot is, its top at `zt`; `ground`: the ground's height that far out
pub fn foot(zt: f64, ground: impl Fn(f64) -> f64) -> f64 {
    // (where the slope and the ground cross, by secants: exact at once where the ground falls evenly)
    let gap = |o: f64| CREST + RUN * (zt - ground(o) + BURIED) - o;
    let within = |o: f64| o.clamp(CREST + 0.15, FOOT_MAX);
    let (mut a, mut ga) = (CREST + RUN * 0.33, gap(CREST + RUN * 0.33));
    if ga.abs() < 0.005 { return a; }
    let mut off = within(a + ga);
    for _ in 0..3 {
        let g = gap(off);
        if g.abs() < 0.005 || (off - a).abs() < 1e-6 { break; }
        let k = (g - ga) / (off - a);
        (a, ga) = (off, g);
        // (the ground falling as steeply as the bank: they never meet, so as far as it may go)
        off = if k > -0.05 { if g > 0.0 { FOOT_MAX } else { CREST + 0.15 } } else { within(off - g / k) };
    }
    off
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn meets_the_ground_on_its_slope() {
        for fall in [-0.1, 0.0, 0.1, 0.2, 0.3] {
            let g = |o: f64| -fall * o;
            let o = foot(0.3, g);
            assert!(o >= CREST + 0.15 && o <= FOOT_MAX);
            if o < FOOT_MAX - 0.01 && o > CREST + 0.16 { assert!((o - CREST - RUN * (0.33 - g(o))).abs() < 0.02, "{fall}: {o}"); }
        }
        assert!((foot(0.3, |_| 0.0) - 2.095).abs() < 0.01);
    }
}
