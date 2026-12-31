//! What a supermarket's goods stand in, made here (Kobina, 28 Dec 2026): the chest freezers down its middle, the open fridges along its walls and the tills.
//! Each is a length of 1.24 m (a till 2.6), an outline drawn along it, so a long run costs a few dozen triangles a length.
use super::{finish::*, fit::{Rng, Spot}, Mesh, P};

const STEEL: [u8; 3] = [176, 178, 182]; const DARK: [u8; 3] = [34, 34, 38]; const WHITE: [u8; 3] = [236, 236, 232]; const GREY: [u8; 3] = [148, 152, 156]; const COLD: [u8; 3] = [236, 246, 255];

/// an outline (out, up) drawn along a length: it goes up its outside, so out of the thing is to its right; smooth where it turns under 40 degrees
pub(crate) fn drawn(m: &mut Mesh, s: &Spot, x: f32, w: f32, line: &[(f32, f32)], col: [u8; 3], f: u8) {
    let n = line.len();
    let side: Vec<(f32, f32)> = line.windows(2).map(|q| { let (a, b) = (q[1].1 - q[0].1, q[0].0 - q[1].0); let l = a.hypot(b).max(1e-6); (a / l, b / l) }).collect();
    let turn = |k: usize, own: usize| -> P {
        let mut v = side[own];
        if k > 0 && k < n - 1 { let o = if own == k { side[k - 1] } else { side[k] }; if v.0 * o.0 + v.1 * o.1 > 0.76 { v = (v.0 + o.0, v.1 + o.1); let l = v.0.hypot(v.1); v = (v.0 / l, v.1 / l); } }
        [-s.d[1] * v.0, s.d[0] * v.0, v.1]
    };
    for k in 0..n - 1 {
        let (a, b) = (line[k], line[k + 1]); let (na, nb) = (turn(k, k), turn(k + 1, k));
        let i = [m.vert(s.at(x + w * 0.5, a.0, a.1), na, col, f), m.vert(s.at(x - w * 0.5, a.0, a.1), na, col, f), m.vert(s.at(x - w * 0.5, b.0, b.1), nb, col, f), m.vert(s.at(x + w * 0.5, b.0, b.1), nb, col, f)];
        m.idx.extend([i[0], i[1], i[2], i[0], i[2], i[3]]);
    }
}
/// the end of a run: a flat board cut to an outline (seen from both sides, `t` thick), its points going round with the outside to the right
fn board(m: &mut Mesh, s: &Spot, x: f32, t: f32, line: &[(f32, f32)], col: [u8; 3], f: u8) {
    let c = line.iter().fold((0.0, 0.0), |a, q| (a.0 + q.0 / line.len() as f32, a.1 + q.1 / line.len() as f32));
    for k in 0..line.len() { let (a, b) = (line[k], line[(k + 1) % line.len()]);
        m.tri(s.at(x + t * 0.5, c.0, c.1), s.at(x + t * 0.5, a.0, a.1), s.at(x + t * 0.5, b.0, b.1), col, f);
        m.tri(s.at(x - t * 0.5, c.0, c.1), s.at(x - t * 0.5, b.0, b.1), s.at(x - t * 0.5, a.0, a.1), col, f); }
    let mut shut = line.to_vec(); shut.push(line[0]); drawn(m, s, x, t, &shut, col, f);
}
/// a strip of prices, facing out
pub(crate) fn prices(m: &mut Mesh, s: &Spot, y: f32, z: f32, r: &mut Rng) {
    let q = [(0.62, 0.0), (-0.62, 0.0), (-0.62, 1.0), (0.62, 1.0f32)].map(|q| s.at(q.0, y, z + q.1 * 0.036));
    let at = m.col.len(); m.quad(q, [255; 3], TICKETS); let own = (r.f() * 255.0) as u8; let step = (m.col.len() - at) / 4;
    for (k, uv) in [[0, 255], [255, 255], [255, 0], [0, 0u8]].iter().enumerate() { m.col[at + k * step..at + k * step + 3].copy_from_slice(&[uv[0], uv[1], own]); }
}
/// a grille: a dark slot with its bars, standing (`up`) or lying
fn grille(m: &mut Mesh, s: &Spot, y: f32, z: f32, h: f32, up: bool, bars: usize) {
    let p = |x: f32, k: f32, o: f32| if up { s.at(x, y + o, z + k) } else { s.at(x, y - k, z + o) };
    m.quad([p(0.6, 0.0, 0.0), p(-0.6, 0.0, 0.0), p(-0.6, h, 0.0), p(0.6, h, 0.0)], [22, 24, 26], PAINT);
    for i in 0..bars { let k = h * (i as f32 + 0.3) / bars as f32; let t = h / bars as f32 * 0.42; m.quad([p(0.6, k, 0.003), p(-0.6, k, 0.003), p(-0.6, k + t, 0.003), p(0.6, k + t, 0.003)], GREY, METAL); }
}
/// one side of a chest freezer, its middle at y 0
pub(crate) fn freezer(m: &mut Mesh, s: &Spot, accent: [u8; 3], r: &mut Rng) {
    let w = 1.24;
    drawn(m, s, 0.0, w, &[(0.40, 0.0), (0.40, 0.11)], DARK, PAINT);
    grille(m, s, 0.402, 0.02, 0.075, true, 4);
    // the tub: its foot drawn in, its side leaning out a little, a round rail to push a trolley against, its rim
    drawn(m, s, 0.0, w, &[(0.40, 0.11), (0.44, 0.115), (0.475, 0.14), (0.49, 0.18), (0.50, 0.36)], WHITE, GLOSS);
    drawn(m, s, 0.0, w, &[(0.50, 0.36), (0.504, 0.60)], accent, GLOSS);
    drawn(m, s, 0.0, w, &[(0.504, 0.60), (0.507, 0.70)], WHITE, GLOSS);
    drawn(m, s, 0.0, w, &[(0.507, 0.70), (0.528, 0.705), (0.543, 0.722), (0.547, 0.745), (0.543, 0.768), (0.528, 0.785), (0.512, 0.79)], [58, 60, 64], GLOSS);
    drawn(m, s, 0.0, w, &[(0.512, 0.79), (0.514, 0.86), (0.506, 0.882), (0.488, 0.892), (0.455, 0.894)], WHITE, GLOSS);
    drawn(m, s, 0.0, w, &[(0.455, 0.894), (0.438, 0.885), (0.434, 0.50)], COLD, GLOSS);
    for i in 0..3 { s.boxed(m, 0.0, 0.436, 0.8 + i as f32 * 0.022, 1.2, 0.004, 0.009, STEEL, METAL); }
    // what holds the middle apart, its lamp under, and the wire between one kind and the next
    drawn(m, s, 0.0, w, &[(0.022, 0.5), (0.022, 0.93), (0.05, 0.935), (0.05, 0.965), (0.0, 0.97)], WHITE, GLOSS);
    s.boxed(m, 0.0, 0.036, 0.923, 1.18, 0.018, 0.008, COLD, LAMP);
    prices(m, s, 0.0515, 0.932, r);
    for i in 0..9 { let y = 0.05 + i as f32 * 0.047; super::wares::tube(m, &[s.at(0.618, y, 0.5), s.at(0.618, y, 0.82)], &[0.0025], 3, STEEL, METAL); }
    s.boxed(m, 0.618, 0.235, 0.82, 0.006, 0.4, 0.006, STEEL, METAL);
}
/// the board where a run of freezers ends, on this side of the last (-1, 1)
pub(crate) fn freezer_end(m: &mut Mesh, s: &Spot, end: f32) {
    {
        board(m, s, end * 0.63, 0.03, &[(0.0, 0.0), (0.42, 0.0), (0.42, 0.10), (0.475, 0.13), (0.505, 0.2), (0.52, 0.6), (0.53, 0.86), (0.51, 0.905), (0.46, 0.915), (0.09, 0.915), (0.06, 0.975), (0.0, 0.98)], WHITE, GLOSS);
        // (how cold it is)
        s.boxed(m, end * 0.647, 0.2, 0.74, 0.006, 0.12, 0.06, DARK, GLOSS); s.boxed(m, end * 0.651, 0.2, 0.752, 0.002, 0.09, 0.036, [40, 190, 90], SCREEN);
    }
}
/// an open fridge against a wall
pub(crate) const FRIDGE: [(f32, f32); 4] = [(0.72, 0.36), (0.50, 0.80), (0.48, 1.20), (0.46, 1.58)];
pub(crate) fn fridge(m: &mut Mesh, s: &Spot, accent: [u8; 3], r: &mut Rng) {
    let w = 1.24;
    drawn(m, s, 0.0, w, &[(0.76, 0.0), (0.76, 0.10)], DARK, PAINT);
    grille(m, s, 0.762, 0.015, 0.075, true, 4);
    drawn(m, s, 0.0, w, &[(0.76, 0.10), (0.82, 0.105), (0.852, 0.125), (0.862, 0.16), (0.862, 0.235)], WHITE, GLOSS);
    drawn(m, s, 0.0, w, &[(0.862, 0.235), (0.876, 0.24), (0.886, 0.255), (0.886, 0.285), (0.876, 0.30), (0.862, 0.305)], [58, 60, 64], GLOSS);
    drawn(m, s, 0.0, w, &[(0.862, 0.305), (0.862, 0.40), (0.852, 0.42), (0.83, 0.424), (0.81, 0.415), (0.805, 0.36)], WHITE, GLOSS);
    grille(m, s, 0.80, 0.362, 0.08, false, 5);
    prices(m, s, 0.8635, 0.345, r);
    // its back, full of small holes the cold comes through, and the shelves on their brackets
    drawn(m, s, 0.0, w, &[(0.06, 0.34), (0.06, 1.98)], [224, 230, 234], GLOSS);
    for i in 0..3 { let z = 0.72 + i as f32 * 0.4; s.boxed(m, 0.0, 0.062, z, 1.18, 0.004, 0.012, GREY, PAINT); }
    for x in [-0.6f32, 0.6] { s.boxed(m, x, 0.07, 0.36, 0.03, 0.03, 1.6, STEEL, METAL); }
    s.boxed(m, 0.0, 0.40, 0.345, w, 0.70, 0.015, WHITE, GLOSS);
    for &(d, z) in &FRIDGE[1..] {
        drawn(m, s, 0.0, 1.22, &[(0.06, z - 0.022), (d + 0.02, z - 0.022)], WHITE, GLOSS);
        drawn(m, s, 0.0, 1.22, &[(d + 0.02, z - 0.034), (d + 0.032, z - 0.028), (d + 0.032, z + 0.014), (d + 0.024, z + 0.018), (d + 0.02, z), (0.06, z)], WHITE, GLOSS);
        prices(m, s, d + 0.0335, z - 0.026, r);
        s.boxed(m, 0.0, d - 0.01, z - 0.031, 1.16, 0.016, 0.008, COLD, LAMP);
    }
    // the hood: a bow over the front, its underside with the slot the cold falls from and the lamp, its board
    drawn(m, s, 0.0, w, &[(0.06, 1.96), (0.42, 1.98), (0.60, 1.965)], WHITE, GLOSS);
    drawn(m, s, 0.0, w, &[(0.60, 1.965), (0.64, 1.93), (0.70, 1.925), (0.735, 1.94)][..], WHITE, GLOSS);
    s.boxed(m, 0.0, 0.56, 1.948, 1.18, 0.05, 0.014, COLD, LAMP);
    drawn(m, s, 0.0, w, &[(0.735, 1.94), (0.752, 1.955), (0.757, 1.98)], WHITE, GLOSS);
    drawn(m, s, 0.0, w, &[(0.757, 1.98), (0.757, 2.15), (0.745, 2.21), (0.715, 2.255), (0.67, 2.28)], accent, GLOSS);
    drawn(m, s, 0.0, w, &[(0.67, 2.28), (0.62, 2.29), (0.0, 2.29)], WHITE, GLOSS);
    s.boxed(m, 0.0, 0.70, 1.915, 1.2, 0.03, 0.022, [70, 72, 76], GLOSS);
}
/// the boards where a run of fridges ends
pub(crate) fn fridge_ends(m: &mut Mesh, s: &Spot, left: bool, right: bool) {
    for (on, x) in [(left, -0.625f32), (right, 0.625)] { if on {
        board(m, s, x, 0.035, &[(0.0, 0.0), (0.76, 0.0), (0.77, 0.10), (0.85, 0.12), (0.875, 0.17), (0.875, 0.42), (0.84, 0.47), (0.70, 0.60), (0.63, 0.80), (0.61, 1.10), (0.62, 1.50), (0.67, 1.80), (0.75, 1.93), (0.77, 1.98), (0.77, 2.16), (0.74, 2.25), (0.68, 2.29), (0.0, 2.30)], WHITE, GLOSS);
    } }
}
/// a till, 2.6 m along x: who pays walks on its +y side, who serves sits behind it (-y); goods come from -x
pub(crate) fn till(m: &mut Mesh, s: &Spot, accent: [u8; 3], open: bool) {
    let front = [(0.29, 0.0), (0.29, 0.09), (0.33, 0.10), (0.35, 0.13), (0.35, 0.60)]; let up = [(0.35, 0.60), (0.366, 0.605), (0.376, 0.625), (0.376, 0.665), (0.366, 0.685), (0.35, 0.69)];
    // the body, its rail, its steel edge; the serving side plain, with a gap to sit at
    drawn(m, s, 0.0, 2.6, &front[..2], DARK, PAINT); drawn(m, s, 0.0, 2.6, &front[1..], accent, GLOSS); drawn(m, s, 0.0, 2.6, &up, [58, 60, 64], GLOSS); drawn(m, s, 0.0, 2.6, &[(0.35, 0.69), (0.35, 0.80)], accent, GLOSS);
    drawn(m, s, 0.0, 2.6, &[(0.35, 0.80), (0.362, 0.804), (0.367, 0.82), (0.367, 0.90), (0.36, 0.912), (0.345, 0.912), (0.338, 0.90), (0.338, 0.85)], STEEL, METAL);
    for x in [-1.29f32, 1.29] { s.boxed(m, x, 0.0, 0.0, 0.02, 0.68, 0.845, accent, GLOSS); s.boxed(m, x, 0.0, 0.62, 0.05, 0.72, 0.07, [58, 60, 64], GLOSS); }
    s.boxed(m, -0.72, -0.33, 0.0, 1.14, 0.02, 0.84, [206, 208, 206], PAINT); s.boxed(m, 0.86, -0.33, 0.0, 0.86, 0.02, 0.84, [206, 208, 206], PAINT);
    // the belt: a black band between steel lips, turning down over its rollers, a stick to keep one's things apart
    s.boxed(m, -0.55, 0.0, 0.815, 1.46, 0.68, 0.022, STEEL, METAL);
    let q = |x: f32, y: f32, z: f32| s.at(x, y, z);
    m.quad([q(-1.24, -0.23, 0.852), q(0.12, -0.23, 0.852), q(0.12, 0.27, 0.852), q(-1.24, 0.27, 0.852)], [30, 30, 32], CLOTH);
    for x in [-1.255f32, 0.135] { s.boxed(m, x, 0.02, 0.832, 0.03, 0.5, 0.018, STEEL, METAL); }
    s.boxed(m, -0.56, 0.30, 0.837, 1.42, 0.06, 0.02, STEEL, METAL); s.boxed(m, -0.56, -0.28, 0.837, 1.42, 0.09, 0.02, STEEL, METAL);
    let bar = Spot { o: s.at(-0.35, 0.02, 0.852), d: [-s.d[1], s.d[0]] };
    drawn(m, &bar, 0.0, 0.42, &[(0.024, 0.0), (0.0, 0.044), (-0.024, 0.0)], [222, 60, 48], GLOSS); for x in [-0.215f32, 0.215] { bar.boxed(m, x, 0.0, 0.0, 0.012, 0.05, 0.046, DARK, GLOSS); }
    // the scanner: glass in a steel plate, and its upright eye
    s.boxed(m, 0.36, 0.0, 0.815, 0.40, 0.68, 0.034, STEEL, METAL); s.boxed(m, 0.36, 0.02, 0.849, 0.28, 0.26, 0.004, [16, 20, 24], GLOSS);
    for (a, w, d) in [(0.0f32, 0.16f32, 0.006f32), (0.0, 0.006, 0.14)] { s.boxed(m, 0.36 + a, 0.02, 0.8532, w, d, 0.0008, [150, 30, 30], SCREEN); }
    s.boxed(m, 0.36, 0.235, 0.849, 0.28, 0.07, 0.13, [44, 46, 50], GLOSS); s.boxed(m, 0.36, 0.198, 0.872, 0.2, 0.006, 0.085, [16, 20, 24], GLOSS);
    // where it is packed: a steel tray falling away, a rail down its middle
    m.quad([q(0.56, -0.33, 0.849), q(1.28, -0.33, 0.77), q(1.28, 0.335, 0.77), q(0.56, 0.335, 0.849)], STEEL, METAL);
    m.quad([q(0.56, -0.33, 0.77), q(0.56, -0.33, 0.849), q(1.28, -0.33, 0.77), q(1.28, -0.33, 0.769)], STEEL, METAL);
    s.boxed(m, 1.27, 0.0, 0.76, 0.02, 0.68, 0.13, STEEL, METAL); s.boxed(m, 0.94, 0.02, 0.80, 0.68, 0.012, 0.07, [70, 72, 76], GLOSS);
    for i in 0..3 { s.boxed(m, 1.12, -0.29, 0.86 + i as f32 * 0.004, 0.26, 0.05, 0.05, [222, 224, 222], CLOTH); }
    // who serves: the screen on its arm, the keys, the drawer under, the paper; and on this side the price and the card machine
    // (the screen itself is a copy of the office monitor: food.rs) and what it comes to, turned to who pays
    s.boxed(m, 0.16, -0.16, 0.849, 0.03, 0.03, 0.26, DARK, GLOSS); s.boxed(m, 0.16, -0.15, 1.1, 0.2, 0.03, 0.07, DARK, GLOSS); s.boxed(m, 0.16, -0.134, 1.112, 0.17, 0.003, 0.045, [40, 150, 120], SCREEN);
    s.boxed(m, 0.12, -0.30, 0.857, 0.24, 0.12, 0.02, [52, 54, 58], GLOSS); for i in 0..3 { s.boxed(m, 0.12, -0.335 + i as f32 * 0.035, 0.877, 0.21, 0.024, 0.006, [196, 198, 200], GLOSS); }
    s.boxed(m, 0.30, -0.30, 0.70, 0.40, 0.09, 0.10, DARK, PAINT);
    s.boxed(m, 0.66, -0.26, 0.845, 0.13, 0.15, 0.12, [60, 62, 66], GLOSS); s.boxed(m, 0.66, -0.23, 0.965, 0.08, 0.002, 0.07, [248, 248, 246], CLOTH);
    s.boxed(m, 0.62, 0.315, 0.90, 0.022, 0.022, 0.17, DARK, GLOSS); let c = Spot { o: s.at(0.62, 0.34, 1.06), d: s.d };
    c.boxed(m, 0.0, 0.0, 0.0, 0.082, 0.045, 0.16, [40, 42, 46], GLOSS); c.boxed(m, 0.0, 0.0235, 0.095, 0.062, 0.002, 0.05, [150, 200, 220], SCREEN);
    for a in 0..3 { for b in 0..4 { c.boxed(m, -0.021 + a as f32 * 0.021, 0.0235, 0.012 + b as f32 * 0.018, 0.015, 0.003, 0.012, if b == 0 { [[70, 170, 90], [226, 190, 40], [210, 60, 50]][a] } else { [206, 208, 210] }, GLOSS); } }
    // its lamp on a pole: lit when it is open
    s.boxed(m, 1.2, -0.28, 0.80, 0.035, 0.035, 1.38, STEEL, METAL); s.boxed(m, 1.2, -0.28, 2.18, 0.28, 0.28, 0.03, DARK, GLOSS); s.boxed(m, 1.2, -0.28, 2.21, 0.26, 0.26, 0.2, if open { [120, 235, 150] } else { [92, 74, 72] }, if open { SCREEN } else { GLOSS }); s.boxed(m, 1.2, -0.28, 2.41, 0.28, 0.28, 0.02, DARK, GLOSS);
}
