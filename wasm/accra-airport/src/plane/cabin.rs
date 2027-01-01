//! The cabin round the seats: floor, walls with their windows let in, bins, ceiling and the light along it, what is over each row, the galleys, the two lavatories and the way in.
use super::{hull, lining, over, rows, surf::*, DOOR, FLOOR, PAIR, WINDOWS, WINDOW_Z};
use accra_rooms::{finish as F, Mesh, P};

/// finishes the plane has of its own (src/airport/planeShader.ts): moulded lining, a picture off its sheet, one that is lit, rubber, what takes the airline's colour, cabin carpet, worktop laminate
pub const LINING: u8 = 40; pub const PIC: u8 = 41; pub const LIT: u8 = 42; pub const RUBBER: u8 = 43; pub const OURS: u8 = 44; pub const RUG: u8 = 45; pub const LAMINATE: u8 = 46;
pub const TOP: f32 = 4.205;
const WALL: Paint = ([226, 224, 217], LINING);
const LOW: Paint = ([158, 160, 162], LINING);
const BIN: Paint = ([232, 231, 226], LINING);
const GAP: Paint = ([60, 60, 60], F::PAINT);
const STEEL: Paint = ([172, 174, 176], F::ANODISED);
const PANEL: Paint = ([214, 210, 200], LAMINATE);
pub const FRONT: f32 = 3.64; pub const BACK: f32 = 25.0;
/// what stands on the floor at the ends, each from the aisle's edge out: from, to, where its aisle face is
pub const CLOSET: [f32; 3] = [FRONT, 4.20, 0.36]; pub const GALLEY: [f32; 3] = [FRONT, 4.15, -0.36]; pub const PANTRY: [f32; 3] = [5.36, 5.98, 0.34]; pub const LAV: [f32; 3] = [5.36, 6.24, -0.34];
pub const AFT_GALLEY: [f32; 3] = [24.15, BACK, 0.32]; pub const AFT_LAV: [f32; 3] = [24.15, BACK, -0.32];
/// (which windows have one of those behind them: no way through)
pub fn shut(i: usize) -> bool { i == 0 || i == 23 }

fn low(x: f32) -> f32 { (2.84 - 1.42 * (1.0 - (x / 1.272) * (x / 1.272)).max(0.0).sqrt()).max(FLOOR) }
/// how high the hull itself is over a place to the side, a hand's breadth of skin aside
fn roof_at(x: f32) -> f32 { let mut z = 4.40; while z > 3.0 && hull(z) < x { z -= 0.005; } z - 0.008 }
/// a wall across the plane between two sides, floor to roof, with a doorway if asked (its sides, its head)
fn across(m: &mut Mesh, y: f32, thick: f32, x0: f32, x1: f32, hole: Option<[f32; 3]>, sides: u8, p: Paint) {
    let mut xs = steps(x0.max(-1.262), x1.min(1.262), 0.14);
    if let Some(h) = hole { xs.extend([h[0], h[1]]); xs.sort_by(f32::total_cmp); xs.dedup_by(|a, b| (*a - *b).abs() < 1e-3); }
    for w in xs.windows(2) {
        let in_hole = hole.is_some_and(|h| w[0] >= h[0] - 1e-3 && w[1] <= h[1] + 1e-3);
        let top = |x: f32| over(x) - if y < 3.9 { 0.010 } else { 0.0 }; let foot = |x: f32| if in_hole { hole.unwrap()[2] } else { low(x) };
        for (k, at, d) in [(1u8, y, -1.0f32), (2, y + thick, 1.0)] { if sides & k != 0 { flat(m, [[w[0], at, foot(w[0])], [w[1], at, foot(w[1])], [w[1], at, top(w[1])], [w[0], at, top(w[0])]], 0.30, Look::Way([0.0, d, 0.0]), p); } }
    }
    if let Some(h) = hole {
        for (x, d) in [(h[0], 1.0), (h[1], -1.0)] { flat(m, [[x, y, FLOOR], [x, y + thick, FLOOR], [x, y + thick, h[2]], [x, y, h[2]]], 0.3, Look::Way([d, 0.0, 0.0]), STEEL); }
        flat(m, [[h[0], y, h[2]], [h[1], y, h[2]], [h[1], y + thick, h[2]], [h[0], y + thick, h[2]]], 0.3, Look::Way([0.0, 0.0, -1.0]), STEEL);
    }
}
/// a cupboard from floor to roof: its two ends and the face to the aisle
fn cupboard(m: &mut Mesh, c: [f32; 3], ends: u8, p: Paint) {
    let (a, b) = if c[2] > 0.0 { (c[2], 1.262) } else { (-1.262, c[2]) };
    across(m, c[0], c[1] - c[0], a, b, None, ends, p);
    flat(m, [[c[2], c[0], FLOOR], [c[2], c[1], FLOOR], [c[2], c[1], over(c[2])], [c[2], c[0], over(c[2])]], 0.25, Look::Way([-c[2].signum(), 0.0, 0.0]), p);
}
/// a rounded window's edge: `n` places round it, from low right going up
fn oval(half: [f32; 2], r: f32, n: usize) -> Vec<[f32; 2]> {
    (0..n).map(|i| { let a = std::f32::consts::TAU * i as f32 / n as f32; let (s, c) = a.sin_cos(); let e = |v: f32| v.signum() * v.abs().powf(r); [e(c) * half[0], e(s) * half[1]] }).collect()
}
/// the wall's panel round one window: y from, to; which side; the pane let in, its blind pulled down by so much of its height
fn window(m: &mut Mesh, y0: f32, y1: f32, i: usize, s: f32, blind: f32) {
    const N: usize = 28; const LO: f32 = 2.80; const HI: f32 = 3.80;
    let (c, z) = (WINDOWS[i], WINDOW_Z[(s < 0.0) as usize]);
    let on = |y: f32, z: f32, out: f32| -> P { [s * (lining(z) + (hull(z) - lining(z)) * out), y, z] };
    let look = Look::Axis(0.0, 3.2);
    if shut(i) { sheet(m, &steps(y0, y1, 0.3).iter().map(|&y| steps(LO, HI, 0.12).iter().map(|&z| on(y, z, 0.0)).collect()).collect::<Vec<_>>(), look, WALL); return; }
    // from the panel's edge in to the frame, the frame's lip standing out a little, then the funnel out to the pane
    let (lip, inner, pane) = (oval([0.196, 0.262], 0.62, N), oval([0.176, 0.240], 0.62, N), oval([0.140, 0.195], 0.58, N));
    let edge: Vec<[f32; 2]> = lip.iter().map(|q| { let (a, b) = (if q[0] > 0.0 { y1 - c } else { c - y0 }, if q[1] > 0.0 { HI - z } else { z - LO }); let k = (a / q[0].abs().max(1e-4)).min(b / q[1].abs().max(1e-4)); [q[0] * k, q[1] * k] }).collect();
    let ring = |q: &[[f32; 2]], out: f32| -> Vec<P> { (0..=N).map(|k| { let v = q[k % N]; on(c + v[0], z + v[1], out) }).collect() };
    let mix = |t: f32| -> Vec<[f32; 2]> { (0..N).map(|k| [edge[k][0] + (lip[k][0] - edge[k][0]) * t, edge[k][1] + (lip[k][1] - edge[k][1]) * t]).collect() };
    // (the rectangle's own corners, which the round of places passes by)
    for (sy, sz) in [(1.0f32, 1.0f32), (-1.0, 1.0), (1.0, -1.0), (-1.0, -1.0)] {
        let cor = [if sy > 0.0 { y1 - c } else { y0 - c }, if sz > 0.0 { HI - z } else { LO - z }];
        let (mut a, mut b) = (None, None);
        for k in 0..N { let (p, q) = (edge[k], edge[(k + 1) % N]); let flat_z = |v: [f32; 2]| (v[1] - cor[1]).abs() < 1e-3 && v[0] * sy > 0.0; let flat_y = |v: [f32; 2]| (v[0] - cor[0]).abs() < 1e-3 && v[1] * sz > 0.0;
            if (flat_z(p) && flat_y(q)) || (flat_y(p) && flat_z(q)) { a = Some(p); b = Some(q); } }
        if let (Some(a), Some(b)) = (a, b) { sheet(m, &[vec![on(c + a[0], z + a[1], 0.0), on(c + cor[0], z + cor[1], 0.0)], vec![on(c + b[0], z + b[1], 0.0), on(c + cor[0], z + cor[1], 0.0)]], look, WALL); }
    }
    sheet(m, &[ring(&edge, 0.0), ring(&mix(0.55), 0.0), ring(&lip, 0.0)], look, WALL);
    sheet(m, &[ring(&lip, 0.0), ring(&inner, -0.05), ring(&oval([0.166, 0.228], 0.62, N), 0.10), ring(&oval([0.150, 0.207], 0.60, N), 0.62), ring(&pane, 0.90)], look, ([236, 235, 230], LINING));
    // (the inner pane's dark seal, and the blind)
    sheet(m, &[ring(&pane, 0.88), ring(&oval([0.130, 0.185], 0.58, N), 0.90)], look, ([70, 72, 74], RUBBER));
    if blind > 0.02 {
        let (top, foot) = (0.200, 0.200 - 0.40 * blind);
        let r: Vec<Vec<P>> = [0.150f32, 0.0, -0.150].iter().map(|&y| steps(foot, top, 0.12).iter().map(|&v| on(c + y, z + v, 0.60)).collect()).collect();
        sheet(m, &r, look, ([222, 219, 210], LINING));
        soft(m, Soft { c: on(c, z + foot + 0.012, 0.56), h: [0.006, 0.055, 0.008], e: [0.5, 0.5], tilt: 0.0, n: 8, k: 4 }, LOW);
    }
}
/// the bins' outline, from the wall in under them, up their front and back to the light along the ceiling (x, z)
const UNDER: [[f32; 2]; 5] = [[1.030, 3.790], [0.98, 3.762], [0.86, 3.738], [0.74, 3.730], [0.680, 3.736]];
const FACE: [[f32; 2]; 10] = [[0.680, 3.736], [0.642, 3.752], [0.612, 3.785], [0.588, 3.835], [0.566, 3.895], [0.546, 3.955], [0.532, 4.005], [0.526, 4.035], [0.534, 4.056], [0.556, 4.066]];
const CEILING: [[f32; 2]; 6] = [[0.470, 4.118], [0.445, 4.136], [0.380, 4.156], [0.270, 4.183], [0.140, 4.200], [0.0, 4.205]];
fn mirror(q: &[[f32; 2]], s: f32) -> Vec<[f32; 2]> { q.iter().map(|v| [v[0] * s, v[1]]).collect() }

/// the cabin, all but its seats; `door`: the left one stands open
pub fn cabin(door: bool) -> Mesh {
    let mut m = Mesh::default(); let m = &mut m; let axis = Look::Axis(0.0, 3.2); let up = Look::Way([0.0, 0.0, 1.0]);
    // ---- the floor: hard at the way in, carpet to the back; the tracks the seats stand on; the line that shows the way out in the dark
    let f = lining(FLOOR) + 0.012;
    flat(m, [[-f, FRONT - 0.04, FLOOR], [f, FRONT - 0.04, FLOOR], [f, 5.42, FLOOR], [-f, 5.42, FLOOR]], 0.24, up, ([92, 94, 96], F::PAINT));
    flat(m, [[-f, 5.42, FLOOR], [f, 5.42, FLOOR], [f, BACK, FLOOR], [-f, BACK, FLOOR]], 0.24, up, ([38, 41, 50], RUG));
    flat(m, [[-0.34, 5.405, FLOOR + 0.004], [0.34, 5.405, FLOOR + 0.004], [0.34, 5.435, FLOOR + 0.004], [-0.34, 5.435, FLOOR + 0.004]], 0.4, up, STEEL);
    for s in [-1.0f32, 1.0] {
        for x in [PAIR - 0.215, PAIR + 0.215] { let (a, b) = (s * x - 0.017, s * x + 0.017); flat(m, [[a, 6.3, FLOOR + 0.004], [b, 6.3, FLOOR + 0.004], [b, 24.1, FLOOR + 0.004], [a, 24.1, FLOOR + 0.004]], 0.5, up, STEEL); }
        let (a, b) = (s * 0.232 - 0.011, s * 0.232 + 0.011); flat(m, [[a, 6.0, FLOOR + 0.004], [b, 6.0, FLOOR + 0.004], [b, 24.1, FLOOR + 0.004], [a, 24.1, FLOOR + 0.004]], 0.5, up, ([188, 204, 150], F::SATIN));
    }
    // ---- the sides
    for s in [1.0f32, -1.0] {
        let left = s > 0.0; let side = (s < 0.0) as usize;
        let foot = |zs: &[f32]| -> Vec<[f32; 2]> { zs.iter().map(|&z| [s * lining(z), z]).collect() };
        let start = if left { DOOR[1] } else { FRONT };
        sweep(m, &foot(&[FLOOR, 2.45, 2.60, 2.72, 2.752]), &steps(start, BACK, 0.30), axis, LOW);
        // (a rail between the two, and the vents along the floor)
        sweep(m, &[[s * lining(2.752), 2.752], [s * (lining(2.76) - 0.014), 2.760], [s * (lining(2.785) - 0.014), 2.785], [s * lining(2.80), 2.80]], &steps(start, BACK, 0.6), axis, WALL);
        for w in steps(6.4, 24.0, 0.76).windows(2) { sweep(m, &[[s * (lining(2.40) - 0.004), 2.40], [s * (lining(2.455) - 0.004), 2.455]], &[w[0] + 0.08, w[1] - 0.08], axis, ([84, 86, 88], F::PAINT)); }
        // the panels, one a window, a dark joint between
        let mut at: Vec<f32> = WINDOWS.windows(2).map(|w| 0.5 * (w[0] + w[1])).collect(); at.insert(0, 5.36); at.push(BACK);
        let mut seed = 7u32 + side as u32 * 977;
        for i in 0..24 { seed = seed.wrapping_mul(1664525).wrapping_add(1013904223); let k = (seed >> 20) % 100; let blind = if k < 58 { 0.0 } else if k < 72 { 1.0 } else { (k - 72) as f32 / 40.0 + 0.1 };
            window(m, at[i] + 0.003, at[i + 1] - 0.003, i, s, if (i == 14) || (i == 15) { 0.0 } else { blind });
            sheet(m, &[steps(2.80, 3.80, 0.25).iter().map(|&z| [s * (lining(z) + 0.004), at[i] - 0.003, z]).collect::<Vec<P>>(), steps(2.80, 3.80, 0.25).iter().map(|&z| [s * (lining(z) + 0.004), at[i] + 0.003, z]).collect()], axis, GAP);
        }
        // the exits over the wing: their edge, the handle under its cover, how it is opened
        for w in [WINDOWS[14], WINDOWS[15]] {
            let h = 0.292; let e = |y: f32, z: f32| -> P { [s * (lining(z) - 0.003), y, z] };
            let zs = steps(2.40, 3.735, 0.15);
            for y in [w - h, w + h] { sheet(m, &[zs.iter().map(|&z| e(y - 0.006, z)).collect::<Vec<_>>(), zs.iter().map(|&z| e(y + 0.006, z)).collect()], axis, GAP); }
            for z in [2.40, 3.735] { sheet(m, &[vec![e(w - h, z - 0.006), e(w - h, z + 0.006)], vec![e(w + h, z - 0.006), e(w + h, z + 0.006)]], axis, GAP); }
            soft(m, Soft { c: [s * (lining(3.62) - 0.008), w, 3.62], h: [0.016, 0.115, 0.036], e: [0.4, 0.4], tilt: 0.0, n: 14, k: 6 }, ([178, 30, 26], F::SATIN));
            let (z0, z1, x) = (2.86, 2.96, 0.008); let (a, b) = if left { (w + 0.09, w - 0.09) } else { (w - 0.09, w + 0.09) };
            picture(m, [[s * (lining(z0) - x), a, z0], [s * (lining(z0) - x), b, z0], [s * (lining(z1) - x), b, z1], [s * (lining(z1) - x), a, z1]], [200, 76, 236, 96], PIC);
        }
        // ---- the way in: the wall up into the roof, round the doorway
        let whole: Vec<f32> = steps(FLOOR, 3.95, 0.13);
        let roof = |z0: f32| -> Vec<[f32; 2]> { let mut q: Vec<[f32; 2]> = whole.iter().filter(|&&z| z > z0 + 0.01).map(|&z| [s * lining(z), z]).collect(); q.insert(0, [s * lining(z0), z0]); for x in [0.74f32, 0.62, 0.48, 0.32, 0.16, 0.0] { q.push([s * x, over(x)]); } q };
        let bins = if left { PANTRY[1] } else { LAV[1] };
        if left { sweep(m, &roof(4.08), &steps(DOOR[0], DOOR[1], 0.26), axis, WALL); sweep(m, &roof(FLOOR), &[FRONT, 3.93, DOOR[0]], axis, WALL); sweep(m, &roof(FLOOR), &[DOOR[1], 5.36], axis, WALL); }
        else { sweep(m, &roof(FLOOR), &steps(FRONT, 5.36, 0.26), axis, WALL);
            // (the service door, shut: its edge, its lever, its little round window)
            let e = |y: f32, z: f32| -> P { [s * (lining(z) - 0.003), y, z] }; let zs = steps(2.36, 3.80, 0.15);
            for y in [4.30, 5.25] { sheet(m, &[zs.iter().map(|&z| e(y - 0.006, z)).collect::<Vec<_>>(), zs.iter().map(|&z| e(y + 0.006, z)).collect()], axis, GAP); }
            sheet(m, &[vec![e(4.30, 3.794), e(4.30, 3.806)], vec![e(5.25, 3.794), e(5.25, 3.806)]], axis, GAP);
            soft(m, Soft { c: [s * (lining(3.05) - 0.02), 4.78, 3.05], h: [0.018, 0.17, 0.022], e: [0.4, 0.4], tilt: 0.0, n: 14, k: 6 }, ([178, 30, 26], F::SATIN));
            soft(m, Soft { c: [s * (lining(2.72) - 0.03), 4.78, 2.72], h: [0.05, 0.36, 0.13], e: [0.35, 0.3], tilt: 0.0, n: 20, k: 8 }, LOW); }
        sweep(m, &roof(3.80), &steps(5.36, bins, 0.3), axis, WALL);
        sweep(m, &roof(3.80), &steps(24.15, BACK, 0.3), axis, WALL);
        // ---- the bins
        let to = 24.15f32; let n = ((to - bins) / 1.52).round().max(1.0); let long = (to - bins) / n;
        let (under, front, cove) = (mirror(&UNDER, s), mirror(&FACE, s), mirror(&CEILING, s));
        sweep(m, &[[s * lining(3.80), 3.80], under[0]], &steps(bins, to, 0.5), Look::Way([0.0, 0.0, -1.0]), ([255, 236, 205], F::GLOWS));
        sweep(m, &under, &steps(bins, to, 0.38), Look::Way([0.0, 0.0, -1.0]), ([206, 206, 202], LINING));
        sweep(m, &mirror(&[[0.690, 3.745], [0.600, 3.86], [0.545, 4.00], [0.545, 4.060]], s), &[bins, to], axis, GAP);
        for i in 0..n as usize { let (a, b) = (bins + long * i as f32 + 0.004, bins + long * (i + 1) as f32 - 0.004); sweep(m, &front, &steps(a, b, 0.38), axis, BIN);
            let y = 0.5 * (a + b); soft(m, Soft { c: [s * 0.604, y, 3.782], h: [0.012, 0.052, 0.020], e: [0.4, 0.4], tilt: 0.0, n: 12, k: 6 }, ([128, 130, 132], F::SATIN)); }
        for (y, d) in [(bins, -1.0f32), (to, 1.0)] { let mut p: Vec<[f32; 2]> = UNDER.to_vec(); p.extend(&FACE[1..]); let r = vec![p.iter().map(|q| [q[0] * s, y, q[1]]).collect::<Vec<P>>(), p.iter().map(|q| { let x = lining(q[1].max(3.80)).max(q[0]); [x * s, y, q[1]] }).collect()]; sheet(m, &r, Look::Way([0.0, d, 0.0]), BIN); }
        // (and over the bins, between the curve of their ceiling and the flatter one of the way in and of the back)
        { let top: Vec<[f32; 2]> = CEILING.iter().rev().copied().chain([[0.562, 4.066], [0.74, 4.066], [0.86, 4.0], [0.96, 3.9]]).collect(); let hi = |x: f32| [0.0f32, 0.16, 0.32, 0.48, 0.62, 0.74].windows(2).find(|w| x <= w[1]).map_or(over(0.74), |w| over(w[0]) + (over(w[1]) - over(w[0])) * (x - w[0]) / (w[1] - w[0]));
          for (y, d) in [(bins, -1.0f32), (to, 1.0)] { sheet(m, &[top.iter().map(|q| [q[0] * s, y, q[1] - 0.002]).collect::<Vec<P>>(), top.iter().map(|q| [q[0] * s, y, (hi(q[0]).max(q[1]) + 0.04).min(roof_at(q[0]))]).collect()], Look::Way([0.0, d, 0.0]), WALL); } }
        // the light along the ceiling, behind the bins' top edge, and the ceiling
        for i in 0..n as usize { let (a, b) = (bins + long * i as f32 + 0.02, bins + long * (i + 1) as f32 - 0.02);
            sweep(m, &mirror(&[[0.552, 4.070], [0.512, 4.098], [0.474, 4.116]], s), &steps(a, b, 0.38), axis, ([255, 247, 232], F::LAMP)); }
        sweep(m, &mirror(&[[0.562, 4.066], [0.476, 4.121]], s), &[bins, to], axis, GAP);
        sweep(m, &cove, &steps(bins, to, 0.38), Look::Way([0.0, 0.0, -1.0]), WALL);
        // ---- over each row: its two lamps, its air, the call button, the signs, its number
        for (r, y) in rows(left).into_iter().enumerate() {
            let y = y - 0.36; let z = |x: f32| -> f32 { let x = x.abs(); UNDER.windows(2).find(|w| x <= w[0][0] && x >= w[1][0]).map_or(3.74, |w| w[0][1] + (w[1][1] - w[0][1]) * (x - w[0][0]) / (w[1][0] - w[0][0])) };
            flat(m, [[s * 0.76, y - 0.16, z(0.76) - 0.006], [s * 1.0, y - 0.16, z(1.0) - 0.006], [s * 1.0, y + 0.16, z(1.0) - 0.006], [s * 0.76, y + 0.16, z(0.76) - 0.006]], 0.4, Look::Way([0.0, 0.0, -1.0]), LOW);
            for k in [-1.0f32, 1.0] {
                let q = [s * 0.92, y + k * 0.095, z(0.92) - 0.006]; turned(m, q, [0.0, 0.0, -1.0], &[(0.0, 0.026), (0.010, 0.022), (0.004, 0.014)], 12, ([120, 122, 124], F::SATIN)); turned(m, [q[0], q[1], q[2] - 0.005], [0.0, 0.0, -1.0], &[(0.0, 0.014), (0.0005, 0.0)], 10, (if (r * 5 + k as usize) % 7 == 0 { [255, 238, 205] } else { [70, 68, 62] }, F::GLOWS));
                let a = [s * 0.845, y + k * 0.095, z(0.845) - 0.006]; turned(m, a, [0.0, 0.0, -1.0], &[(0.0, 0.024), (0.012, 0.019), (0.020, 0.010), (0.021, 0.0)], 12, ([204, 204, 200], F::SATIN));
            }
            let q = |x: f32, dy: f32| -> P { [s * x, y + dy, z(x) - 0.0075] };
            picture(m, if left { [q(0.900, 0.055), q(0.900, -0.055), q(0.835, -0.055), q(0.835, 0.055)] } else { [q(0.900, -0.055), q(0.900, 0.055), q(0.835, 0.055), q(0.835, -0.055)] }, [40, 50, 70, 64], LIT);
            // (on the bin's lip, to be read from the aisle)
            let (a, b) = ([s * 0.6385, 3.7532], [s * 0.6135, 3.7825]); let (y0, y1) = if left { (y + 0.05, y - 0.05) } else { (y - 0.05, y + 0.05) };
            let o = 0.0015 * -s; let (u, v) = ((r % 8) as u8 * 18, 76 + (r / 8) as u8 * 9 + if left { 0 } else { 28 });
            picture(m, [[a[0] + o, y0, a[1] - 0.001], [a[0] + o, y1, a[1] - 0.001], [b[0] + o, y1, b[1] - 0.001], [b[0] + o, y0, b[1] - 0.001]], [u, v, u + 18, v + 9], PIC);
        }
    }
    // ---- the front: the flight deck's wall and its door laid back; the coats and the crew's folding seat to the left, the galley to the right
    across(m, FRONT - 0.04, 0.04, -1.262, 1.262, Some([-0.29, 0.29, 4.10]), 3, PANEL);
    // (its seal to the hull, which is 4 cm farther out than the lining: tools/airport/planepoke.py `edge` at 3.60; daylight came in round it)
    const RIM: [f32; 20] = [1.260, 1.291, 1.323, 1.348, 1.349, 1.349, 1.349, 1.350, 1.331, 1.301, 1.271, 1.240, 1.186, 1.117, 1.049, 0.984, 0.886, 0.757, 0.626, 0.350];
    let rim = |z: f32| { let t = ((z - 2.3) * 10.0).clamp(0.0, 18.999); let i = t as usize; RIM[i] + (RIM[i + 1] - RIM[i]) * (t - i as f32) - 0.004 }; let y = FRONT - 0.038; let seal: Paint = ([62, 65, 70], RUBBER);
    for s in [-1.0f32, 1.0] { sheet(m, &[steps(FLOOR, 4.12, 0.1).iter().map(|&z| [s * (lining(z) - 0.03), y, z]).collect::<Vec<P>>(), steps(FLOOR, 4.12, 0.1).iter().map(|&z| [s * rim(z), y, z]).collect()], Look::Way([0.0, -1.0, 0.0]), seal); }
    sheet(m, &[4.11f32, 4.15, 4.20, 4.24].iter().map(|&z| { let w = if z > 4.21 { 0.20 } else { rim(z) }; [-1.0f32, -0.5, 0.0, 0.5, 1.0].iter().map(|k| [k * w, y, z]).collect::<Vec<P>>() }).collect::<Vec<_>>(), Look::Way([0.0, -1.0, 0.0]), seal);
    boxed(m, [0.292, 3.02, FLOOR + 0.01], [0.322, FRONT - 0.05, 3.92], 0.3, 0, PANEL);
    soft(m, Soft { c: [0.285, 3.09, 3.28], h: [0.018, 0.045, 0.018], e: [0.5, 0.5], tilt: 0.0, n: 12, k: 6 }, STEEL);
    cupboard(m, CLOSET, 2, PANEL);
    let y = CLOSET[1];
    for (a, b) in [(0.40f32, 0.72f32), (0.73, 1.05)] { boxed(m, [a, y, 3.42], [b, y + 0.014, 4.0f32.min(over(b) - 0.04)], 0.3, 4, PANEL); boxed(m, [a + 0.13, y + 0.014, 3.46], [b - 0.13, y + 0.026, 3.485], 0.5, 4, STEEL); }
    jump(m, [0.72, y, 2.62], 1.0);
    galley(m, GALLEY[1], -1.12, GALLEY[2] - 0.02, 1.0);
    cupboard(m, GALLEY, 0, PANEL);
    // ---- behind the way in: a pantry to the left, the front lavatory to the right
    cupboard(m, PANTRY, 3, PANEL); cupboard(m, LAV, 3, PANEL);
    boxed(m, [0.42, PANTRY[0] - 0.012, 3.0], [1.12, PANTRY[0], 3.62], 0.3, 8, ([255, 255, 255], OURS));
    picture(m, [[0.47, PANTRY[0] - 0.0135, 3.13], [1.07, PANTRY[0] - 0.0135, 3.13], [1.07, PANTRY[0] - 0.0135, 3.49], [0.47, PANTRY[0] - 0.0135, 3.49]], [100, 132, 160, 168], PIC);
    folding(m, LAV, 1.0); folding(m, AFT_LAV, 1.0);
    for k in 0..2 { let y = PANTRY[0] + 0.05 + 0.27 * k as f32; boxed(m, [PANTRY[2] - 0.012, y, 2.40], [PANTRY[2], y + 0.25, 3.98], 0.3, 2, PANEL); boxed(m, [PANTRY[2] - 0.022, y + 0.10, 3.20], [PANTRY[2] - 0.012, y + 0.15, 3.23], 0.5, 2, STEEL); }
    // ---- the back: a galley and a lavatory, the hold's wall and the second crew seat
    cupboard(m, AFT_GALLEY, 1, PANEL); cupboard(m, AFT_LAV, 1, PANEL);
    for k in 0..2 { let y = AFT_GALLEY[0] + 0.08 + 0.36 * k as f32; cart(m, AFT_GALLEY[2], y, -1.0); boxed(m, [AFT_GALLEY[2] - 0.014, y, 3.46], [AFT_GALLEY[2], y + 0.33, 4.0], 0.3, 2, PANEL); boxed(m, [AFT_GALLEY[2] - 0.026, y + 0.12, 3.50], [AFT_GALLEY[2] - 0.014, y + 0.21, 3.525], 0.5, 2, STEEL); }
    across(m, BACK, 0.04, -0.33, 0.33, None, 1, PANEL);
    jump_facing(m, BACK);
    // ---- the ways out, lit: over the front, the middle and the back
    for (y, d) in [(5.33f32, 1.0f32), (23.98, -1.0), (17.76, 1.0), (17.74, -1.0)] {
        let (a, b, z0, z1) = (-0.115, 0.115, 4.075, 4.155); let e = y + d * 0.013;
        boxed(m, [a - 0.012, y - 0.012, z0 - 0.012], [b + 0.012, y + 0.012, 4.20], 1.0, 0, ([205, 205, 200], F::SATIN));
        picture(m, if d > 0.0 { [[b, e, z0], [a, e, z0], [a, e, z1], [b, e, z1]] } else { [[a, e, z0], [b, e, z0], [b, e, z1], [a, e, z1]] }, [0, 50, 40, 64], LIT);
    }
    // ---- the lamps over the way in, and at the back
    for (x, y) in [(0.0f32, 4.02f32), (0.0, 4.80), (0.0, 5.66), (0.0, 24.55)] { turned(m, [x, y, over(x) - 0.001], [0.0, 0.0, -1.0], &[(0.0, 0.115), (0.014, 0.105), (0.012, 0.09)], 24, ([210, 210, 206], F::SATIN)); turned(m, [x, y, over(x) - 0.010], [0.0, 0.0, -1.0], &[(0.0, 0.092), (0.001, 0.0)], 20, ([255, 246, 230], F::LAMP)); }
    // ---- the doorway's own edge, from the lining out to the shell
    let zs = steps(DOOR[2] + 0.02, 4.08, 0.15);
    for (y, d) in [(DOOR[0], 1.0f32), (DOOR[1], -1.0)] { sheet(m, &[zs.iter().map(|&z| [lining(z), y, z]).collect::<Vec<P>>(), zs.iter().map(|&z| [hull(z) - 0.004, y, z]).collect()], Look::Way([0.0, d, 0.0]), ([196, 197, 196], F::SATIN));
        sheet(m, &[zs.iter().map(|&z| [lining(z) + 0.045, y + d * 0.012, z]).collect::<Vec<P>>(), zs.iter().map(|&z| [lining(z) + 0.075, y + d * 0.012, z]).collect()], Look::Way([0.0, d, 0.0]), ([34, 35, 36], RUBBER)); }
    flat(m, [[lining(4.08), DOOR[0], 4.08], [hull(4.08) - 0.004, DOOR[0], 4.08], [hull(4.08) - 0.004, DOOR[1], 4.08], [lining(4.08), DOOR[1], 4.08]], 0.4, Look::Way([0.0, 0.0, -1.0]), ([196, 197, 196], F::SATIN));
    flat(m, [[1.13, DOOR[0], FLOOR + 0.003], [hull(FLOOR) - 0.004, DOOR[0], FLOOR + 0.003], [hull(FLOOR) - 0.004, DOOR[1], FLOOR + 0.003], [1.13, DOOR[1], FLOOR + 0.003]], 0.3, up, STEEL);
    if !door { leaf(m); }
    std::mem::take(m)
}
/// the same as a thing of its own: drawn while the door is shut (src/airport/plane.ts)
pub fn shut_door() -> Mesh { let mut m = Mesh::default(); leaf(&mut m); m }
/// the front left door shut, from inside: its panel, its lever, how it is opened
fn leaf(m: &mut Mesh) {
    let prof: Vec<[f32; 2]> = steps(FLOOR + 0.02, 4.07, 0.13).iter().map(|&z| [lining(z) - 0.002, z]).collect();
    sweep(m, &prof, &steps(DOOR[0] + 0.008, DOOR[1] - 0.008, 0.26), Look::Axis(0.0, 3.2), WALL);
    soft(m, Soft { c: [lining(3.12) - 0.025, 4.78, 3.12], h: [0.020, 0.20, 0.026], e: [0.4, 0.4], tilt: 0.0, n: 16, k: 6 }, ([178, 30, 26], F::SATIN));
    soft(m, Soft { c: [lining(2.70) - 0.03, 4.78, 2.70], h: [0.06, 0.40, 0.17], e: [0.35, 0.3], tilt: 0.0, n: 20, k: 8 }, LOW);
    let (z0, z1) = (3.30, 3.46); picture(m, [[lining(z0) - 0.008, 4.93, z0], [lining(z0) - 0.008, 4.63, z0], [lining(z1) - 0.008, 4.63, z1], [lining(z1) - 0.008, 4.93, z1]], [200, 76, 236, 96], PIC);
}
/// a crew seat folded up against a wall that looks aft, its middle at `c`
fn jump(m: &mut Mesh, c: P, d: f32) {
    let e = [0.3, 0.3];
    soft(m, Soft { c: [c[0], c[1] + d * 0.045, c[2] + 0.02], h: [0.20, 0.045, 0.20], e, tilt: 0.0, n: 18, k: 8 }, super::seat::LEATHER);
    soft(m, Soft { c: [c[0], c[1] + d * 0.030, c[2] + 0.46], h: [0.20, 0.032, 0.21], e, tilt: 0.0, n: 18, k: 8 }, super::seat::LEATHER);
    for s in [-1.0f32, 1.0] { bar(m, &[[c[0] + s * 0.10, c[1] + d * 0.068, c[2] + 0.62], [c[0] + s * 0.07, c[1] + d * 0.075, c[2] + 0.28]], 0.012, 6, ([24, 26, 30], F::CLOTH)); }
}
fn jump_facing(m: &mut Mesh, y: f32) { jump(m, [0.0, y, 2.70], -1.0); }
/// a galley's face that looks aft: carts under the top, the oven and the boilers over it, boxes in the rack
fn galley(m: &mut Mesh, y: f32, x0: f32, x1: f32, d: f32) {
    let w = x1 - x0; let one = w / 2.0;
    across(m, y - 0.02, 0.02, x0 - 0.12, x1 + 0.02, None, 2, PANEL);
    for k in 0..2 { let a = x0 + one * k as f32 + 0.012; cart_aft(m, a, a + one - 0.024, y); }
    boxed(m, [x0 - 0.04, y, 3.235], [x1, y + 0.035, 3.262], 0.3, 4, STEEL);
    // the oven to the left, two boilers beside it
    boxed(m, [x0, y, 3.30], [x0 + 0.40, y + d * 0.016, 3.62], 0.3, 4, STEEL); boxed(m, [x0 + 0.03, y + 0.016, 3.34], [x0 + 0.28, y + 0.020, 3.58], 0.4, 4, ([22, 24, 26], F::GLOSS)); boxed(m, [x0 + 0.05, y + 0.020, 3.585], [x0 + 0.26, y + 0.040, 3.600], 0.5, 4, STEEL);
    picture(m, [[x0 + 0.39, y + 0.0175, 3.36], [x0 + 0.30, y + 0.0175, 3.36], [x0 + 0.30, y + 0.0175, 3.56], [x0 + 0.39, y + 0.0175, 3.56]], [236, 76, 254, 116], LIT);
    for k in 0..2 { let a = x0 + 0.42 + 0.16 * k as f32; boxed(m, [a, y, 3.30], [a + 0.145, y + 0.016, 3.62], 0.3, 4, STEEL); soft(m, Soft { c: [a + 0.07, y + 0.045, 3.42], h: [0.016, 0.030, 0.012], e: [0.5, 0.5], tilt: 0.0, n: 10, k: 5 }, ([30, 30, 32], F::SATIN)); soft(m, Soft { c: [a + 0.07, y + 0.022, 3.55], h: [0.010, 0.010, 0.010], e: [1.0, 1.0], tilt: 0.0, n: 8, k: 5 }, ([200, 30, 24], F::GLOWS)); }
    for k in 0..2 { let a = x0 + one * k as f32 + 0.006; let b = a + one - 0.012; let top = (over(a.abs().max(b.abs())) - 0.03).min(3.98); boxed(m, [a, y, 3.67], [b, y + 0.014, top.max(3.70)], 0.3, 4, ([188, 190, 190], F::ANODISED)); latch(m, [0.5 * (a + b), y + 0.014, 3.695], 1.0); }
}
fn latch(m: &mut Mesh, c: P, d: f32) { soft(m, Soft { c: [c[0], c[1] + d * 0.006, c[2]], h: [0.030, 0.007, 0.011], e: [0.4, 0.4], tilt: 0.0, n: 10, k: 4 }, ([196, 34, 28], F::SATIN)); }
/// a cart's end, that looks aft
fn cart_aft(m: &mut Mesh, a: f32, b: f32, y: f32) {
    boxed(m, [a, y, FLOOR + 0.07], [b, y + 0.030, 3.19], 0.3, 4, ([184, 186, 188], F::ANODISED)); boxed(m, [a + 0.025, y + 0.030, FLOOR + 0.14], [b - 0.025, y + 0.036, 3.08], 0.3, 4, ([196, 198, 200], F::ANODISED));
    boxed(m, [a + 0.04, y + 0.036, 3.10], [b - 0.04, y + 0.058, 3.125], 0.5, 4, ([40, 42, 44], F::SATIN)); latch(m, [0.5 * (a + b), y + 0.036, 2.98], 1.0); boxed(m, [a, y, FLOOR + 0.012], [b, y + 0.020, FLOOR + 0.07], 0.5, 4, ([30, 30, 32], RUBBER));
    latch(m, [a + 0.05, y + 0.012, 3.212], 1.0); latch(m, [b - 0.05, y + 0.012, 3.212], 1.0);
}
/// and one that looks to the aisle
fn cart(m: &mut Mesh, x: f32, y: f32, d: f32) {
    let (a, b) = (y, y + 0.31); let (p, q) = (x + d * 0.030, x + d * 0.036); let s = if d < 0.0 { 2 } else { 1 };
    boxed(m, [p.min(x), a, FLOOR + 0.07], [p.max(x), b, 3.19], 0.3, s, ([184, 186, 188], F::ANODISED)); boxed(m, [q.min(p), a + 0.025, FLOOR + 0.14], [q.max(p), b - 0.025, 3.08], 0.3, s, ([196, 198, 200], F::ANODISED));
    boxed(m, [(q + d * 0.02).min(q), a + 0.04, 3.10], [(q + d * 0.02).max(q), b - 0.04, 3.125], 0.5, s, ([40, 42, 44], F::SATIN));
    soft(m, Soft { c: [q + d * 0.006, 0.5 * (a + b), 2.98], h: [0.007, 0.030, 0.011], e: [0.4, 0.4], tilt: 0.0, n: 10, k: 4 }, ([196, 34, 28], F::SATIN));
}
/// a lavatory's folding door in its face to the aisle, its lock and its sign
fn folding(m: &mut Mesh, c: [f32; 3], _d: f32) {
    let x = c[2]; let s = -x.signum(); let (a, b) = (0.5 * (c[0] + c[1]) - 0.31, 0.5 * (c[0] + c[1]) + 0.31); let mid = 0.5 * (a + b); let skip = if s > 0.0 { 1 } else { 2 };
    let face = |m: &mut Mesh, y0: f32, y1: f32, z0: f32, z1: f32, o0: f32, o1: f32, p: Paint| boxed(m, [(x + s * o0).min(x + s * o1), y0, z0], [(x + s * o0).max(x + s * o1), y1, z1], 0.3, skip, p);
    face(m, a - 0.03, a, FLOOR, 4.08, 0.0, 0.018, STEEL); face(m, b, b + 0.03, FLOOR, 4.08, 0.0, 0.018, STEEL); face(m, a - 0.03, b + 0.03, 4.05, 4.08, 0.0, 0.018, STEEL);
    face(m, a + 0.004, mid - 0.003, FLOOR + 0.02, 4.045, 0.0, 0.010, PANEL); face(m, mid + 0.003, b - 0.004, FLOOR + 0.02, 4.045, 0.0, 0.010, PANEL);
    for k in 0..5 { let z = FLOOR + 0.12 + 0.022 * k as f32; face(m, a + 0.07, mid - 0.07, z, z + 0.009, 0.010, 0.014, LOW); }
    soft(m, Soft { c: [x + s * 0.018, a + 0.05, 3.30], h: [0.010, 0.020, 0.045], e: [0.4, 0.4], tilt: 0.0, n: 10, k: 6 }, STEEL);
    let o = x + s * 0.0115; let q = |y: f32, z: f32| -> P { [o, y, z] }; let (l, r) = (mid + 0.24, mid + 0.06);
    picture(m, if s > 0.0 { [q(r, 3.66), q(l, 3.66), q(l, 3.75), q(r, 3.75)] } else { [q(l, 3.66), q(r, 3.66), q(r, 3.75), q(l, 3.75)] }, [160, 76, 196, 94], PIC);
}
