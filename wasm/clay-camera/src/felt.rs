//! How hard the thing one is in was just knocked, from its speed alone: a crash, a landing, a boat's slam. Nobody has to say which; whatever takes
//! its speed away or gives it some in a twentieth of a second is felt. Braking and turning, a g or so, are not.

/// steps looked back over (120 a second: a twentieth of a second, about what springs take to stop a fall)
const BACK: usize = 6;
/// a change of speed over them that is not felt yet, and the one felt whole (m/s)
const FROM: f32 = 1.7;
const WHOLE: f32 = 11.0;

#[derive(Default)]
pub struct Felt {
    was: [[f32; 3]; BACK],
    who: i32,
    n: usize,
}
impl Felt {
    /// once a step: who it is (another: nothing of before counts) and its speed; 0 .. 1
    pub fn step(&mut self, who: i32, v: [f32; 3]) -> f32 {
        if who != self.who {
            self.who = who;
            self.n = 0;
        }
        let k = self.n % BACK;
        let old = self.was[k];
        self.was[k] = v;
        self.n += 1;
        if self.n <= BACK {
            return 0.0;
        }
        let d = [v[0] - old[0], v[1] - old[1], v[2] - old[2]];
        // (falling is not felt: what it gives is left out)
        let fall = (-9.81 * BACK as f32 / 120.0).max(d[1].min(0.0));
        let l = (d[0] * d[0] + (d[1] - fall).powi(2) + d[2] * d[2]).sqrt();
        ((l - FROM) / (WHOLE - FROM)).clamp(0.0, 1.0).sqrt()
    }
    /// put somewhere else: nothing of before counts
    pub fn fresh(&mut self) {
        self.n = 0;
    }
    /// of a fall ended on one's feet (m/s)
    pub fn landed(v: f32) -> f32 {
        ((v - 5.0) / 9.0).clamp(0.0, 1.0).sqrt() * 0.8
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// the most felt over a run of speeds
    fn most(f: &mut Felt, v: impl Iterator<Item = [f32; 3]>) -> f32 {
        v.fold(0.0, |m, v| f.step(1, v).max(m))
    }
    #[test]
    fn driving_is_not_felt() {
        let mut f = Felt::default();
        // (a g and a half of brakes, then a fall)
        assert_eq!(most(&mut f, (0..120).map(|k| [30.0 - k as f32 * 0.12, 0.0, 0.0])), 0.0);
        let mut f = Felt::default();
        assert_eq!(most(&mut f, (0..120).map(|k| [5.0, -9.81 * k as f32 / 120.0, 0.0])), 0.0);
    }
    #[test]
    fn a_crash_and_a_landing_are() {
        let mut f = Felt::default();
        let hard = most(&mut f, (0..60).map(|k| [if k < 30 { 20.0 } else { 6.0 }, 0.0, 0.0]));
        assert_eq!(hard, 1.0);
        let mut f = Felt::default();
        let light = most(&mut f, (0..60).map(|k| [if k < 30 { 20.0 } else { 17.0 }, 0.0, 0.0]));
        assert!(light > 0.25 && light < 0.5, "{light}");
        // (a fall of 1.5 m, 5.4 m/s, taken up by the springs in a tenth of a second)
        let mut f = Felt::default();
        let land = most(&mut f, (0..60).map(|k| [15.0, if k < 30 { -5.4 } else { (-5.4 + (k - 30) as f32 * 0.45).min(0.0) }, 0.0]));
        assert!(land > 0.2 && land < 0.6, "{land}");
    }
    #[test]
    fn another_is_not_a_crash() {
        let mut f = Felt::default();
        for _ in 0..20 {
            f.step(1, [30.0, 0.0, 0.0]);
        }
        assert_eq!(f.step(2, [0.0; 3]), 0.0);
        assert!(Felt::landed(4.0) == 0.0 && Felt::landed(9.0) > 0.4);
    }
}
