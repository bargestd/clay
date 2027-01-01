//! Tables, chairs and what is padded on them: the mall's food court's own (wasm/accra-mall food.rs), kept here so that every large building sits on the same ones. `own`: the colour of the
//! seat's cushion and of the table's top; `far`: the few triangles they are seen with from a distance.
use crate::{finish::*, shape::*, Mesh, P};
const X: [f32; 2] = [1.0, 0.0];

/// a stuffed thing: its foot's middle, half its width and depth and its whole height, how far its edge is rounded
pub fn pad(m: &mut Mesh, c: P, h: P, e: f32, n: usize, col: [u8; 3]) {
    let e = e.min(h[0] * 0.6).min(h[1] * 0.8); let r: Vec<Vec<P>> = [(1.0f32, e), (1.0 - e * 0.35 / h[2], e * 0.35), (1.0 - e / h[2], 0.0), (e * 0.8 / h[2], 0.0), (0.0, e * 0.5)].iter().map(|q| soft([c[0], c[1], c[2] + q.0 * h[2]], h[0] - q.1, h[1] - q.1, n, 0.36)).collect();
    skin(m, &r, col, LEATHER); cap(m, &r[0], col, LEATHER);
}
/// timber legs and a bent back, a padded seat
pub fn chair(m: &mut Mesh, far: bool, own: [u8; 3]) {
            let oak = [150, 108, 70]; for (x, y) in [(-0.19f32, -0.2f32), (0.19, -0.2), (0.18, 0.18), (-0.18, 0.18)] { if far { m.block([x, y, 0.0], X, 0.03, 0.03, if y < 0.0 { 0.8 } else { 0.43 }, oak, WOOD); } else { let top = if y < 0.0 { [x * 0.98, y - 0.03, 0.82] } else { [x, y, 0.43] }; tube(m, &[[top[0], top[1], top[2] + 0.004], top, [x, y, 0.43], [x * 1.08, y * 1.1, 0.0]], &[0.0005, 0.013, 0.018, 0.011], 6, oak, WOOD); } }
            m.block([0.0, -0.01, 0.4], X, 0.4, 0.4, 0.035, oak, WOOD); if far { m.block([0.0, -0.01, 0.435], X, 0.42, 0.41, 0.045, own, LEATHER); m.block([0.0, -0.215, 0.62], X, 0.42, 0.022, 0.2, oak, WOOD); } else {
                pad(m, [0.0, -0.01, 0.43], [0.213, 0.208, 0.055], 0.03, 16, own);
                let at = |i: usize, z: f32, o: f32| { let x = (i as f32 / 6.0 - 0.5) * 0.43; [x, -0.245 + x * x * 0.75 + o - (z - 0.6) * 0.12, z] };
                for i in [0usize, 6] { let v = [at(i, 0.6, -0.006), at(i, 0.6, 0.012), at(i, 0.83, 0.012), at(i, 0.83, -0.006)]; m.quad(if i == 0 { [v[1], v[0], v[3], v[2]] } else { v }, oak, SATIN); } // (its two ends)
                for i in 0..6 { m.quad([at(i + 1, 0.6, 0.012), at(i, 0.6, 0.012), at(i, 0.83, 0.012), at(i + 1, 0.83, 0.012)], oak, SATIN); m.quad([at(i, 0.6, -0.006), at(i + 1, 0.6, -0.006), at(i + 1, 0.83, -0.006), at(i, 0.83, -0.006)], oak, SATIN); m.quad([at(i, 0.83, -0.006), at(i + 1, 0.83, -0.006), at(i + 1, 0.83, 0.012), at(i, 0.83, 0.012)], oak, SATIN); m.quad([at(i, 0.6, 0.012), at(i + 1, 0.6, 0.012), at(i + 1, 0.6, -0.006), at(i, 0.6, -0.006)], oak, SATIN); }
            }
        }
/// a round top on a post
pub fn table(m: &mut Mesh, far: bool, own: [u8; 3]) { let n = if far { 5 } else { 10 };  turned(m, [0.0; 3], &[(0.75, 0.38), (0.72, 0.38)], if far { 8 } else { 20 }, [120, 84, 56], WOOD); lid(m, [0.0, 0.0, 0.75], 0.38, if far { 8 } else { 20 }, own, GLOSS); turned(m, [0.0; 3], &[(0.72, 0.03), (0.03, 0.03), (0.02, 0.24), (0.0, 0.24)], n, [60, 60, 64], METAL); }
