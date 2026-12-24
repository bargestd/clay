//! What the camera sees, for the boats' part of a frame: a wake nobody looks at is not drawn (run.rs), a hull behind the eye is not
//! asked of every pixel of the sea (hull.rs), a boat out of the picture is neither drawn (levels.rs) nor throws water (spray.rs). The
//! page tells it once a frame (src/render/water/boatRuns.ts `look`). Never told, as in the place worker: everything is seen.
//!
//! A little more counts as seen than is: three degrees to every side and half as much again as the camera has just turned, for the page
//! may tell it a frame late, and what each asks for in metres on top. So nothing comes or goes at the picture's edge. After a cut to
//! somewhere else everything is seen for that frame.
use std::cell::Cell;

#[derive(Clone, Copy, Debug)]
pub struct View {
    eye: [f64; 3],
    turn: [f64; 4],
    /// the picture's four sides, into it, through the eye
    sides: [[f64; 3]; 4],
    /// the camera is somewhere else than it was: all of it
    cut: bool,
    /// how many pixels a metre takes a metre off
    pub px: f64,
}
/// three degrees, and a turn from one frame to the next that is none (rad)
const MORE: f64 = 0.052;
const CUT: f64 = 0.5;

thread_local! { static NOW: Cell<Option<View>> = const { Cell::new(None) }; }
pub fn now() -> Option<View> { NOW.with(Cell::get) }
pub fn tell(v: Option<View>) { NOW.with(|n| n.set(v)); }

fn turned(q: [f64; 4], v: [f64; 3]) -> [f64; 3] {
    let cross = |a: [f64; 3], b: [f64; 3]| [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let u = [q[0], q[1], q[2]];
    let t = cross(u, v).map(|e| 2.0 * e);
    let c = cross(u, t);
    std::array::from_fn(|k| v[k] + q[3] * t[k] + c[k])
}

impl View {
    /// an eye there, turned so (x, y, z, w), its projection's 1st, 6th, 9th and 10th numbers (three.js), the picture `tall` pixels high;
    /// `was`: the frame before
    pub fn new(eye: [f64; 3], turn: [f64; 4], lens: [f64; 4], tall: f64, was: Option<&View>) -> View {
        let by = was.map_or(0.0, |w| 2.0 * w.turn.iter().zip(&turn).map(|(a, b)| a * b).sum::<f64>().abs().min(1.0).acos());
        let wide = |t: f64| (t.atan() + MORE + 1.5 * by).min(1.5).tan();
        let [p0, p5, p8, p9] = lens;
        let (left, right, low, high) = (wide((1.0 - p8) / p0), wide((1.0 + p8) / p0), wide((1.0 - p9) / p5), wide((1.0 + p9) / p5));
        let side = |x: f64, y: f64, t: f64| { let l = (1.0 + t * t).sqrt(); turned(turn, [x / l, y / l, -t / l]) };
        View { eye, turn, sides: [side(1.0, 0.0, left), side(-1.0, 0.0, right), side(0.0, 1.0, low), side(0.0, -1.0, high)], cut: by > CUT, px: 0.5 * tall * p5 }
    }
    /// how far inside each side a place is (m; less than 0: outside)
    fn within(&self, p: [f64; 3]) -> [f64; 4] {
        let d = [p[0] - self.eye[0], p[1] - self.eye[1], p[2] - self.eye[2]];
        self.sides.map(|n| n[0] * d[0] + n[1] * d[1] + n[2] * d[2])
    }
    /// any of a ball
    pub fn sees(&self, p: [f64; 3], round: f64) -> bool { self.cut || self.within(p).iter().all(|d| *d > -round) }
    /// any of many balls: no one side has all of them beyond it
    pub fn sees_some(&self, balls: impl Iterator<Item = ([f64; 3], f64)>) -> bool {
        if self.cut { return true; }
        let mut most = [f64::NEG_INFINITY; 4];
        for (p, r) in balls { for (m, d) in most.iter_mut().zip(self.within(p)) { *m = m.max(d + r); } }
        most.iter().all(|m| *m > 0.0)
    }
    /// how far off (m) a wake is still a pixel and a half high in the picture: its 130 m of water lie the flatter to the eye the farther
    /// and the lower that is, and stand on waves half a metre high
    pub fn wake_reach(&self) -> f64 {
        let half = 0.5 * self.px;
        (half + (half * half + 6.0 * 130.0 * self.eye[1].abs().max(0.5) * self.px).sqrt()) / 3.0
    }
}
pub fn sees(v: &Option<View>, p: [f64; 3], round: f64) -> bool { v.as_ref().is_none_or(|v| v.sees(p, round)) }

#[cfg(feature = "wasm")]
mod page {
    use wasm_bindgen::prelude::*;
    /// the camera of this frame: where, how turned (a quaternion), its projection's elements 0, 5, 8 and 9, and how high the picture is
    #[wasm_bindgen]
    #[allow(clippy::too_many_arguments)]
    pub fn view_set(x: f64, y: f64, z: f64, qx: f64, qy: f64, qz: f64, qw: f64, p0: f64, p5: f64, p8: f64, p9: f64, tall: f64) {
        super::tell(Some(super::View::new([x, y, z], [qx, qy, qz, qw], [p0, p5, p8, p9], tall, super::now().as_ref())));
    }
    /// no camera to go by: everything is seen
    #[wasm_bindgen]
    pub fn view_none() { super::tell(None); }
}

#[cfg(test)]
pub mod tests {
    use super::*;
    /// an eye looking level along `way` (rad, round from -z to its left), 60 degrees high, 16:9, 1080 pixels
    pub fn level(eye: [f64; 3], way: f64, was: Option<&View>) -> View {
        let p5 = 1.0 / 30f64.to_radians().tan();
        View::new(eye, [0.0, (0.5 * way).sin(), 0.0, (0.5 * way).cos()], [p5 * 9.0 / 16.0, p5, 0.0, 0.0], 1080.0, was)
    }
    #[test]
    fn sees_what_the_picture_has() {
        let v = level([10.0, 2.0, 20.0], 0.7, None);
        let p5 = 1.0 / 30f64.to_radians().tan();
        let (mut inside, mut left_out) = (0, 0);
        for i in 0..40000 {
            // (places all round it, near and far)
            let h = |k: u32| ((i as u32).wrapping_mul(747796405).wrapping_add(k.wrapping_mul(2891336453)).wrapping_mul(277803737) >> 8) as f64 / 16777216.0;
            let (a, d, y) = (h(1) * std::f64::consts::TAU, 1.0 + 800.0 * h(2) * h(2), 6.0 * h(3) - 3.0);
            let p = [10.0 + d * a.sin(), y, 20.0 + d * a.cos()];
            // (in the camera's own frame, turned back)
            let c = turned([0.0, -(0.35f64).sin(), 0.0, (0.35f64).cos()], [p[0] - 10.0, y - 2.0, p[2] - 20.0]);
            let on = c[2] < 0.0 && (p5 * 9.0 / 16.0 * c[0]).abs() <= -c[2] && (p5 * c[1]).abs() <= -c[2];
            if on { inside += 1; assert!(v.sees(p, 0.0), "{p:?}"); } else if !v.sees(p, 1.0) { left_out += 1; }
        }
        assert!(inside > 8000 && left_out > 20000, "{inside} {left_out}");
        // (turning, more of it is seen to the sides; a cut: all)
        let behind = [10.0 + 100.0 * (0.7f64 + 1.1).sin() * -1.0, 0.0, 20.0 - 100.0 * (0.7f64 + 1.1).cos()];
        assert!(!v.sees(behind, 0.0) && level([10.0, 2.0, 20.0], 0.7, Some(&level([10.0, 2.0, 20.0], 0.45, None))).sees(behind, 0.0));
        assert!(level([10.0, 2.0, 20.0], 0.7, Some(&level([10.0, 2.0, 20.0], 3.0, None))).sees([10.0, 0.0, 500.0], 0.0));
        // (from eye level some six hundred metres, from a roof all of the nine hundred)
        assert!((level([0.0, 1.7, 0.0], 0.0, None).wake_reach() - 560.0).abs() < 40.0 && level([0.0, 8.0, 0.0], 0.0, None).wake_reach() > 900.0);
    }
}
