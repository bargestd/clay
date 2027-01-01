//! What the airport has beside its jets: the runway's paint, and what of the jumbo and its stairs truck is solid. Worked out once, when the jets come in (src/airport/cityJets.ts).
use std::f32::consts::PI;

/// a mark's record: east and north of its four corners (one end's left and right, the other end's right and left), then along and across it at each, as the city's road paint takes them
pub const MARK: usize = 16;
/// as far as a strip of paint goes before the ground under it is asked again (m)
const REST: f32 = 12.0;
/// strokes of the two runway numbers: from and to in a letter's box (0 to 1 across, 0 to 1 up), for the figures 0, 1, 2 and 3
const FIGURES: [&[[f32; 4]]; 4] = [
    &[[0.0, 0.0, 0.0, 1.0], [1.0, 0.0, 1.0, 1.0], [0.0, 1.0, 1.0, 1.0], [0.0, 0.0, 1.0, 0.0]],
    &[[0.5, 0.0, 0.5, 1.0]],
    &[[0.0, 1.0, 1.0, 1.0], [1.0, 0.5, 1.0, 1.0], [0.0, 0.5, 1.0, 0.5], [0.0, 0.0, 0.0, 0.5], [0.0, 0.0, 1.0, 0.0]],
    &[[0.0, 1.0, 1.0, 1.0], [1.0, 0.0, 1.0, 1.0], [0.0, 0.5, 1.0, 0.5], [0.0, 0.0, 1.0, 0.0]],
];

/// a runway's paint (ICAO Annex 14, a precision runway, 45 or 60 m wide): from its threshold at `x`, `y`, `long` metres the way `way` goes (rad, clockwise from north), its two numbers
pub fn paint(x: f64, y: f64, way: f32, long: f32, wide: f32, near: [usize; 2], far: [usize; 2]) -> Vec<f32> {
    let mut o = Vec::new(); let (s, c) = way.sin_cos();
    // a strip from `a` to `b` along the runway (or across it), `w` wide: along the runway from its start, to its right
    let mut strip = |a: [f32; 2], b: [f32; 2], w: f32| {
        let d = [b[0] - a[0], b[1] - a[1]]; let l = d[0].hypot(d[1]); let (u, h) = ([d[0] / l, d[1] / l], w * 0.5); let n = (l / REST).ceil().max(1.0) as usize;
        for i in 0..n { let (p, q) = (l * i as f32 / n as f32, l * (i + 1) as f32 / n as f32); let mut at = [0.0f32; MARK];
            for (k, (t, r)) in [(p, -1.0f32), (p, 1.0), (q, 1.0), (q, -1.0)].into_iter().enumerate() { let (e, f) = (a[0] + u[0] * t - u[1] * h * r, a[1] + u[1] * t + u[0] * h * r);
                at[k * 2] = (x + (e * s + f * c) as f64) as f32; at[k * 2 + 1] = (y + (e * c - f * s) as f64) as f32; at[8 + k * 2] = t; at[9 + k * 2] = r; }
            o.extend(at); } };
    // the edges, and the middle's dashes: 30 m and 20 m of gap, 0.9 m wide
    for r in [-1.0, 1.0] { strip([0.0, r * (wide * 0.5 - 0.9)], [long, r * (wide * 0.5 - 0.9)], 0.9); }
    let (from, to) = (78.0, long - 78.0); let n = ((to - from + 20.0) / 50.0).floor(); let step = (to - from + 20.0) / n; for i in 0..n as usize { let a = from + step * i as f32; strip([a, 0.0], [a + 30.0, 0.0], 0.9); }
    for (end, back, name) in [(0.0, false, near), (long, true, far)] {
        let d = if back { -1.0 } else { 1.0 }; let mut put = |a: [f32; 2], b: [f32; 2], w: f32| strip([end + d * a[0], d * a[1]], [end + d * b[0], d * b[1]], w);
        // the threshold: a line across it, and its bars: sixteen at 60 m, twelve at 45
        put([0.6, -wide * 0.5 + 1.4], [0.6, wide * 0.5 - 1.4], 1.2); for k in 0..if wide > 50.0 { 8 } else { 6 } { for r in [-1.0, 1.0] { let f = r * (2.7 + 3.45 * k as f32); put([6.0, f], [36.0, f], 1.8); } }
        // its number, 9 m tall, read by who lands over it
        for (k, n) in name.into_iter().enumerate() { let left = if k == 0 { -4.4 } else { 1.4 }; for q in FIGURES[n.min(3)] { let (w, h) = (1.5f32, 0.75f32);
            let p = |a: f32, b: f32| [48.0 + h + b * (9.0 - w), left + h + a * (3.0 - w)]; let (a, b) = (p(q[0], q[1]), p(q[2], q[3])); let l = (b[0] - a[0]).hypot(b[1] - a[1]); let u = [(b[0] - a[0]) / l * h, (b[1] - a[1]) / l * h]; let up = u[0].abs() > u[1].abs();
            // (strokes meet end to side, not one over another: paint drawn twice is twice as thick)
            if up { let (lo, hi) = (if q[1] == 0.0 && n != 1 { h } else if n == 1 { -h } else { h }, if q[3] == 1.0 && n == 1 { h } else { -h }); put([a[0] + lo, a[1]], [b[0] + hi, b[1]], w * 0.8); } else { put([a[0] - u[0], a[1] - u[1]], [b[0] + u[0], b[1] + u[1]], w); } } }
        // where the wheels go down: three, two, two, one and one bar a side, 150 m apart, the aiming point between them
        for r in [-1.0, 1.0] { for (k, m) in [(1, 3), (2, 0), (3, 2), (4, 2), (5, 1), (6, 1)] { for j in 0..m { let f = r * (wide * 0.5 - if wide > 50.0 { 19.5 } else { 13.5 } + 4.5 * j as f32); put([150.0 * k as f32, f], [150.0 * k as f32 + 22.5, f], 3.0); } } for j in 0..3 { let f = r * (10.5 + 3.0 * j as f32); put([400.0, f], [460.0, f], 3.0); } }
    }
    o
}

mod masts { include!("../../accra-airport/src/masts.rs"); }
/// the apron's floodlight masts: each one's place and the way it faces (degrees), in the airport's own plan
pub fn masts() -> Vec<f32> { masts::MASTS.concat() }

/// a solid box as the physics takes one (wasm/accra-phys statics.rs PRIM_REC): its middle in the model's own axes (x to its left, up, z to its front), half sides, laid where the model stands, turned `turn` about up as three turns it
struct Solids { at: [f32; 3], turn: f32, o: Vec<f32> }
impl Solids {
    /// street furniture that is not knocked loose (src/render/props.ts)
    const FIXED: f32 = 12.0;
    fn put(&mut self, m: [f32; 3], h: [f32; 3]) { let (s, c) = self.turn.sin_cos(); self.o.extend([0.0, self.at[0] + m[0] * c + m[2] * s, self.at[1] + m[0] * s - m[2] * c, self.at[2] + m[1], h[0], h[2], h[1], self.turn, Self::FIXED, 0.0, -self.turn, 0.0, 0.0, 0.0]); }
}
/// the stairs truck: its twenty-six steps one over another, the platform at the jumbo's door, its rails, its cab and bed
pub fn truck(e: f32, n: f32, up: f32, turn: f32) -> Vec<f32> {
    let mut q = Solids { at: [e, n, up], turn, o: vec![] }; const STEPS: usize = 26; let (z0, z1, top, low) = (-4.71f32, 2.66f32, 5.43f32, 0.38f32); let run = (z1 - z0) / STEPS as f32;
    for k in 0..STEPS { let t = low + (top - low) * k as f32 / (STEPS - 1) as f32; q.put([0.01, t - 0.2, z0 + run * (k as f32 + 0.5)], [0.76, 0.2, run * 0.5]); }
    // (its lowest step hangs 38 cm up, more than one's legs take at a walk: half a step under its lip)
    q.put([0.01, 0.0, z0 - 0.02], [0.76, 0.2, 0.16]);
    q.put([0.0, top - 0.06, 5.0], [0.8, 0.11, 2.35]); q.put([0.02, top - 0.06, 5.68], [1.72, 0.11, 1.28]);
    // (the rails beside the steps lean with them: a short upright piece every few steps; then round the platform, open at the door)
    for k in 0..13 { let t = low + (top - low) * (k as f32 + 0.5) / 13.0; for r in [-1.0, 1.0] { q.put([0.01 + r * 0.82, t + 0.45, z0 + run * (k as f32 * 2.0 + 1.0)], [0.05, 0.75, run]); } }
    for r in [-1.0, 1.0] { q.put([r * 0.84, top + 0.55, 3.55], [0.05, 0.55, 0.9]); q.put([0.02 + r * 1.72, top + 0.55, 5.68], [0.05, 0.55, 1.28]); q.put([0.02 + r * 1.28, top + 0.55, 4.42], [0.46, 0.55, 0.05]); }
    q.put([-0.04, 0.72, 0.2], [1.46, 0.5, 2.6]); q.put([-0.04, 1.3, 2.35], [0.85, 1.0, 1.1]); q.o
}
/// the jumbo: its body, over one's head but for its legs and engines; its wheels
pub fn jumbo(e: f32, n: f32, up: f32, turn: f32) -> Vec<f32> {
    let mut q = Solids { at: [e, n, up], turn, o: vec![] }; q.put([0.0, 5.6, -34.0], [3.05, 3.3, 32.0]);
    for r in [-1.0, 1.0] { q.put([r * 5.04, 0.9, -28.25], [1.05, 0.9, 1.8]); q.put([r * 1.93, 0.9, -31.5], [1.05, 0.9, 1.8]); for (x, y, z) in [(21.727, 3.509, -33.6), (12.2, 2.565, -25.0)] { q.put([r * x, y, z], [1.25, 1.3, 2.6]); }
        // (a wing in three pieces, swept)
        for (x, h, y, z, l) in [(8.0, 5.0, 4.3, -27.0, 5.5), (17.0, 4.5, 5.0, -33.0, 4.0), (26.0, 4.7, 5.9, -39.5, 2.8)] { q.put([r * x, y, z], [h, 0.35, l]); } }
    q.put([0.0, 0.7, -5.875], [0.6, 0.7, 0.7]); q.o
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn the_paint_lies_on_the_runway() {
        let m = paint(0.0, 0.0, 0.0, 3400.0, 60.0, [2, 1], [0, 3]); assert!(m.len().is_multiple_of(MARK) && m.len() / MARK < 1600, "{}", m.len() / MARK);
        for q in m.chunks_exact(MARK) { for k in 0..4 { assert!(q[k * 2].abs() < 30.0 && q[k * 2 + 1] > -0.1 && q[k * 2 + 1] < 3400.1, "{q:?}"); } let (a, b) = ([q[2] - q[0], q[3] - q[1]], [q[4] - q[2], q[5] - q[3]]); assert!((a[0] * b[0] + a[1] * b[1]).abs() < 0.05); }
        // (every piece faces up: turned the same way)
        for q in m.chunks_exact(MARK) { let (a, b) = ([q[2] - q[0], q[3] - q[1]], [q[6] - q[0], q[7] - q[1]]); assert!(a[0] * b[1] - a[1] * b[0] > 0.0, "{q:?}"); }
    }
    #[test] fn a_box_stands_where_its_model_does() {
        // turned a quarter: the model's front goes east, its left north... as three turns it (x, 0, z) by PI / 2 is (z, 0, -x)
        let mut q = Solids { at: [10.0, 20.0, 5.0], turn: PI / 2.0, o: vec![] }; q.put([1.0, 2.0, 3.0], [0.1, 0.2, 0.3]); let o = &q.o; assert!((o[1] - 13.0).abs() < 1e-4 && (o[2] - 21.0).abs() < 1e-4 && o[3] == 7.0, "{o:?}"); assert!(o[4] == 0.1 && o[5] == 0.3 && o[6] == 0.2);
        let t = truck(0.0, 0.0, 0.0, 0.0); let mut tops: Vec<f32> = t.chunks_exact(14).take(26).map(|p| p[3] + p[6]).collect(); tops.dedup(); assert!(tops.windows(2).all(|w| w[1] - w[0] > 0.15 && w[1] - w[0] < 0.25), "{tops:?}");
    }
}
