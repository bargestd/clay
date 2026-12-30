//! Loose stones on a railway's ballast: one piece's worth, scattered again for every piece by the track's vertex shader
//! (src/rail/track.ts), which knows the piece and gives each stone its own place, turn and size there, so no two pieces are
//! alike. Crushed rock: an icosahedron with its corners pushed about and flattened, twelve corners and twenty faces, lit
//! flat in the fragment shader (so its corners are shared).

/// numbers a corner: from the stone's middle (3), its place along the piece (0..len) and across it (-1..1), its seed, 0..1
pub const STRIDE: usize = 6;

pub fn hash(mut x: u32) -> u32 {
    x ^= x >> 16; x = x.wrapping_mul(0x7feb_352d); x ^= x >> 15; x = x.wrapping_mul(0x846c_a68b); x ^ (x >> 16)
}
struct Dice(u32);
impl Dice {
    fn f(&mut self) -> f32 { self.0 = self.0.wrapping_add(0x9e37_79b9); (hash(self.0) >> 8) as f32 / 16_777_216.0 }
}

pub fn piece(len: f32, n: u32, seed: u32) -> (Vec<f32>, Vec<u32>) {
    let g = 1.618_034_f32;
    let k = 1.0 / (1.0 + g * g).sqrt();
    let ico: [[f32; 3]; 12] = [[-1.0, g, 0.0], [1.0, g, 0.0], [-1.0, -g, 0.0], [1.0, -g, 0.0], [0.0, -1.0, g], [0.0, 1.0, g],
        [0.0, -1.0, -g], [0.0, 1.0, -g], [g, 0.0, -1.0], [g, 0.0, 1.0], [-g, 0.0, -1.0], [-g, 0.0, 1.0]];
    const F: [[u32; 3]; 20] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
        [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    let mut d = Dice(seed);
    let (mut v, mut i) = (Vec::with_capacity(n as usize * 12 * STRIDE), Vec::with_capacity(n as usize * 60));
    for s in 0..n {
        // (EN 13450's 31.5 to 50 mm: half of that from the middle; longer than wide, wider than high)
        let r = 0.017 + 0.009 * d.f();
        let ax = [r * (1.0 + 0.45 * d.f()), r * (0.62 + 0.25 * d.f()), r * (0.85 + 0.25 * d.f())];
        let (u, w, id) = (len * (s as f32 + d.f()) / n as f32, d.f() * 2.0 - 1.0, d.f());
        let base = s * 12;
        for c in ico {
            let j = 0.8 + 0.4 * d.f();
            v.extend_from_slice(&[c[0] * k * ax[0] * j, c[1] * k * ax[1] * j, c[2] * k * ax[2] * j, u, w, id]);
        }
        for f in F { i.extend(f.iter().map(|q| base + q)); }
    }
    (v, i)
}

#[cfg(test)]
mod tests {
    #[test]
    fn faces_point_out() {
        let (v, i) = super::piece(9.6, 50, 7);
        for t in i.chunks(3) {
            let p = |q: u32| { let o = q as usize * super::STRIDE; [v[o], v[o + 1], v[o + 2]] };
            let (a, b, c) = (p(t[0]), p(t[1]), p(t[2]));
            let e = |a: [f32; 3], b: [f32; 3]| [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
            let (x, y) = (e(a, b), e(a, c));
            let n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
            assert!(n[0] * (a[0] + b[0] + c[0]) + n[1] * (a[1] + b[1] + c[1]) + n[2] * (a[2] + b[2] + c[2]) > 0.0);
        }
    }
}
