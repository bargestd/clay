//! What is eaten and where it is bought: the supermarket (kind 3: aisles of shelves, chillers round the walls, fruit, freezers, tills), the food counters
//! (4: a counter, its kitchen behind, a menu over it, tables), the bottle shop (5), and the court's tables. Shelves are filled by the run, a shelf's width
//! of one product in one copy (stock.rs).
use super::{racks, finish::*, shops, wares::{dye, lump, pad, tube}, fit::{inside, ring, skin, Fit, Rng, Spot, OWN, X}, market, Mesh, stock::{self, Stock}, Unit, P, ROOM};
use std::f32::consts::PI;

pub const CHAIR: usize = 6; pub const TABLE: usize = 7; pub const CUP: usize = 8; pub const BURGER: usize = 9; pub const PIZZA: usize = 10; pub const BUCKET: usize = 11; pub const PASTRY: usize = 12; pub const PLATE: usize = 13; pub const CHOC: usize = 14;

/// the pack's meshes, as pieces
const OF: usize = stock::FIRST_MESH;
const PALE: [u8; 3] = [246, 244, 236]; const STEEL: [u8; 3] = [176, 178, 182]; const DARK: [u8; 3] = [34, 34, 38];
/// a turned thing: rings from the top down (height, radius), its colour
pub(crate) fn turned(m: &mut Mesh, c: P, prof: &[(f32, f32)], n: usize, col: [u8; 3], f: u8) { let r: Vec<Vec<P>> = prof.iter().map(|q| ring([c[0], c[1], c[2] + q.0], q.1, q.1, n, 0.0, 0.0)).collect(); skin(m, &r, col, f); }
pub(crate) fn lid(m: &mut Mesh, c: P, r: f32, n: usize, col: [u8; 3], f: u8) { let q = ring(c, r, r, n, 0.0, 0.0); for i in 1..n - 1 { m.tri(q[0], q[i], q[i + 1], col, f); } }
pub fn piece(k: usize, far: bool) -> Mesh {
    let mut m = Mesh::default();
    let n = if far { 5 } else { 10 };
    match k {
        // timber legs and a bent back, a padded seat
        CHAIR => {
            let oak = [150, 108, 70]; for (x, y) in [(-0.19f32, -0.2f32), (0.19, -0.2), (0.18, 0.18), (-0.18, 0.18)] { if far { m.block([x, y, 0.0], X, 0.03, 0.03, if y < 0.0 { 0.8 } else { 0.43 }, oak, WOOD); } else { let top = if y < 0.0 { [x * 0.98, y - 0.03, 0.82] } else { [x, y, 0.43] }; tube(&mut m, &[top, [x, y, 0.43], [x * 1.08, y * 1.1, 0.0]], &[0.013, 0.018, 0.011], 6, oak, WOOD); } }
            m.block([0.0, -0.01, 0.4], X, 0.4, 0.4, 0.035, oak, WOOD); if far { m.block([0.0, -0.01, 0.435], X, 0.42, 0.41, 0.045, OWN, LEATHER); m.block([0.0, -0.215, 0.62], X, 0.42, 0.022, 0.2, oak, WOOD); } else {
                pad(&mut m, [0.0, -0.01, 0.43], [0.213, 0.208, 0.055], 0.03, 16, OWN);
                let at = |i: usize, z: f32, o: f32| { let x = (i as f32 / 6.0 - 0.5) * 0.43; [x, -0.245 + x * x * 0.75 + o - (z - 0.6) * 0.12, z] };
                for i in 0..6 { m.quad([at(i, 0.6, 0.012), at(i + 1, 0.6, 0.012), at(i + 1, 0.83, 0.012), at(i, 0.83, 0.012)].map(|p| p), oak, SATIN); m.quad([at(i + 1, 0.6, -0.006), at(i, 0.6, -0.006), at(i, 0.83, -0.006), at(i + 1, 0.83, -0.006)], oak, SATIN); m.quad([at(i, 0.83, 0.012), at(i + 1, 0.83, 0.012), at(i + 1, 0.83, -0.006), at(i, 0.83, -0.006)], oak, SATIN); m.quad([at(i, 0.6, -0.006), at(i + 1, 0.6, -0.006), at(i + 1, 0.6, 0.012), at(i, 0.6, 0.012)], oak, SATIN); }
            }
        }
        TABLE => { turned(&mut m, [0.0; 3], &[(0.75, 0.38), (0.72, 0.38)], if far { 8 } else { 20 }, [120, 84, 56], WOOD); lid(&mut m, [0.0, 0.0, 0.75], 0.38, if far { 8 } else { 20 }, OWN, GLOSS); turned(&mut m, [0.0; 3], &[(0.72, 0.03), (0.03, 0.03), (0.02, 0.24), (0.0, 0.24)], n, [60, 60, 64], METAL); }
        CUP => { turned(&mut m, [0.0; 3], &[(0.14, 0.042), (0.0, 0.03)], n, OWN, GLOSS); turned(&mut m, [0.0; 3], &[(0.15, 0.036), (0.146, 0.045), (0.136, 0.045)], n, PALE, GLOSS); lid(&mut m, [0.0, 0.0, 0.15], 0.036, n, PALE, GLOSS); if !far { m.block([0.012, 0.0, 0.14], X, 0.006, 0.006, 0.08, [220, 60, 60], GLOSS); turned(&mut m, [0.0; 3], &[(0.1, 0.0397), (0.055, 0.0365)], n, PALE, LABEL); } }
        // in its paper: a toasted bun, lettuce with a ruffled edge, a thick patty, cheese hanging at its corners, tomato
        BURGER => {
            m.block([0.0, 0.0, 0.0], X, 0.17, 0.15, 0.004, PALE, PAINT); let bun = dye([206, 134, 58], 0); let n = if far { 8 } else { 18 };
            turned(&mut m, [0.0, 0.0, 0.004], &[(0.024, 0.05), (0.016, 0.055), (0.004, 0.053), (0.0, 0.046)], n, bun, FOOD);
            let leaf = |z: f32, r: f32, k: f32| -> Vec<P> { (0..n * 2).map(|i| { let a = i as f32 / n as f32 * PI; let w = if far { 0.0 } else { (a * 9.0).sin() * k }; [a.cos() * (r + w), a.sin() * (r + w), z + (a * 9.0 + 1.0).sin() * k * 0.9] }).collect() };
            skin(&mut m, &[leaf(0.036, 0.03, 0.0), leaf(0.032, 0.061, 0.004), leaf(0.028, 0.03, 0.0)], dye([104, 160, 48], 4), FOOD);
            lump(&mut m, [0.0, 0.0, 0.043], [0.057, 0.057, 0.014], n, if far { 3 } else { 6 }, 0.035, 2.0, dye([112, 62, 34], 2), FOOD);
            if !far { let q = |x: f32, y: f32| [x, y, 0.057 - ((x.abs() + y.abs() - 0.055).max(0.0)) * 0.55]; for i in 0..4 { for j in 0..4 { let g = |a: usize| (a as f32 / 4.0 - 0.5) * 0.116; m.quad([q(g(i), g(j)), q(g(i + 1), g(j)), q(g(i + 1), g(j + 1)), q(g(i), g(j + 1))], [246, 178, 44], GLOSS); m.quad([q(g(i), g(j + 1)), q(g(i + 1), g(j + 1)), q(g(i + 1), g(j)), q(g(i), g(j))], [246, 178, 44], GLOSS); } } }
            turned(&mut m, [0.0, 0.0, 0.055], &[(0.008, 0.048), (0.0, 0.05)], n, [198, 42, 28], GLOSS);
            turned(&mut m, [0.0, 0.0, 0.062], &[(0.043, 0.004), (0.041, 0.018), (0.033, 0.037), (0.02, 0.052), (0.008, 0.057), (0.0, 0.051)], n, bun, FOOD);
            if !far { for i in 0..26 { let a = i as f32 * 2.4; let d = 0.007 + (i as f32 / 26.0).sqrt() * 0.036; let z = 0.062 + 0.0435 - d * d * 7.4; m.block([a.cos() * d, a.sin() * d, z], [a.cos(), a.sin()], 0.0045, 0.0026, 0.0016, [250, 232, 190], GLOSS); } }
        }
        // on its tray: a crust that stands up and browns, cheese over tomato, the meat and the peppers on it
        PIZZA => {
            let n = if far { 10 } else { 28 }; lid(&mut m, [0.0, 0.0, 0.004], 0.18, n, STEEL, METAL);
            let wob = |z: f32, r: f32| -> Vec<P> { (0..n).map(|i| { let a = i as f32 / n as f32 * PI * 2.0; let w = 1.0 + 0.012 * (a * 5.0).sin() + 0.009 * (a * 11.0 + 1.0).sin(); [a.cos() * r * w, a.sin() * r * w, z * (1.0 + 0.16 * (a * 7.0).sin())] }).collect() };
            skin(&mut m, &[wob(0.017, 0.137), wob(0.026, 0.145), wob(0.026, 0.154), wob(0.016, 0.163), wob(0.004, 0.158)], dye([212, 146, 70], 0), FOOD); let top = wob(0.0175, 0.139); for i in 1..n - 1 { m.tri(top[0], top[i], top[i + 1], dye([190, 54, 24], 3), FOOD); }
            if !far { for i in 0..13 { let (a, d) = (i as f32 * 2.4, 0.112 * (i as f32 / 13.0).sqrt() + 0.012); let c = [a.cos() * d, a.sin() * d, 0.0165]; turned(&mut m, c, &[(0.0055, 0.0165), (0.0065, 0.0185), (0.0, 0.0195)], 10, [150, 34, 22], GLOSS); lid(&mut m, [c[0], c[1], c[2] + 0.0052], 0.0168, 10, [172, 46, 28], GLOSS); } for i in 0..12 { let (a, d) = (i as f32 * 2.4 + 1.1, 0.108 * ((i as f32 + 0.6) / 12.0).sqrt() + 0.01); let e = i as f32 * 1.7; m.block([a.cos() * d, a.sin() * d, 0.019], [e.cos(), e.sin()], 0.022, 0.005, 0.004, [76, 126, 44], GLOSS); } }
        }
        BUCKET => {
            let n = if far { 8 } else { 22 }; turned(&mut m, [0.0; 3], &[(0.172, 0.094), (0.168, 0.0965), (0.164, 0.092), (0.0, 0.068)], n, OWN, SATIN); turned(&mut m, [0.0; 3], &[(0.125, 0.0868), (0.05, 0.0758)], n, PALE, LABEL);
            // (drumsticks, their bones up and out)
            for i in 0..if far { 3 } else { 7 } { let (a, d) = (i as f32 * 2.4, if i == 0 { 0.012 } else { 0.05 }); let c = [a.cos() * d, a.sin() * d, 0.17 + if i == 0 { 0.034 } else { 0.004 * (i % 3) as f32 }]; let q = if far { (5, 3) } else { (11, 7) }; lump(&mut m, c, [0.036, 0.034, 0.047], q.0, q.1, 0.09, i as f32 * 3.1, dye([198, 118, 44], 2), FOOD);
                if i % 2 == 1 && !far { let t = [a.cos(), a.sin()]; let at = |k: f32, z: f32| [c[0] + t[0] * k, c[1] + t[1] * k, c[2] + z]; tube(&mut m, &[at(0.012, 0.03), at(0.03, 0.062), at(0.038, 0.082)], &[0.011, 0.0062, 0.0085], 7, [240, 226, 200], GLOSS); } }
        }
        // a rolled, buttered croissant: its turns stepping up to the middle and curling round at the tips
        PASTRY => { let k = if far { 3 } else { 9 }; for i in 0..k { let t = (i as f32 / (k - 1) as f32 - 0.5) * 2.0; let r = 0.034 * (1.0 - t * t * 0.72) * if i % 2 == 0 { 1.0 } else { 0.9 }; let a = t * 0.95; let (s, c) = a.sin_cos(); lump(&mut m, [s * 0.072, 0.045 - c * 0.045 * 1.5 + 0.02, r * 0.92], [r * if far { 1.1 } else { 0.78 }, r * 1.12, r], if far { 5 } else { 11 }, if far { 3 } else { 7 }, 0.03, i as f32, dye(if i % 2 == 0 { [214, 146, 64] } else { [186, 112, 42] }, 0), FOOD); } }
        // jollof, a fried drumstick, plantain, salad
        PLATE => {
            let n = if far { 9 } else { 26 }; turned(&mut m, [0.0; 3], &[(0.02, 0.134), (0.022, 0.138), (0.017, 0.136), (0.0, 0.08)], n, PALE, GLOSS); turned(&mut m, [0.0; 3], &[(0.012, 0.001), (0.012, 0.088), (0.02, 0.134)], n, PALE, GLOSS);
            lump(&mut m, [-0.034, 0.012, 0.012], [0.066, 0.062, 0.042], if far { 7 } else { 16 }, if far { 3 } else { 8 }, 0.035, 1.0, dye([208, 84, 34], 1), FOOD);
            lump(&mut m, [0.052, 0.03, 0.032], [0.034, 0.026, 0.024], if far { 5 } else { 12 }, if far { 3 } else { 7 }, 0.08, 4.0, dye([170, 92, 36], 2), FOOD); if !far { tube(&mut m, &[[0.07, 0.04, 0.034], [0.096, 0.053, 0.036], [0.106, 0.058, 0.037]], &[0.011, 0.006, 0.0085], 7, [240, 226, 200], GLOSS); }
            for i in 0..if far { 1 } else { 5 } { lump(&mut m, [0.02 + i as f32 * 0.016, -0.046 - (i % 2) as f32 * 0.02, 0.019 + (i % 2) as f32 * 0.004], [0.02, 0.013, 0.006], 8, 4, 0.02, i as f32, dye([226, 150, 40], 0), FOOD); }
            for i in 0..if far { 1 } else { 6 } { let a = i as f32 * 1.2; lump(&mut m, [-0.05 + a.cos() * 0.022, -0.068 + a.sin() * 0.014, 0.02 + (i % 3) as f32 * 0.005], [0.021, 0.017, 0.006], 7, 4, 0.16, i as f32, if i % 3 == 2 { [196, 44, 30] } else { dye([96, 154, 52], 4) }, if i % 3 == 2 { GLOSS } else { FOOD }); }
        }
        CHOC => { m.block([0.0, 0.0, 0.0], X, 0.2, 0.14, 0.035, OWN, GLOSS); m.block([0.0, 0.0, 0.0], X, 0.202, 0.024, 0.037, [214, 170, 80], GLOSS); if !far { m.quad([[-0.08, -0.055, 0.0358], [0.08, -0.055, 0.0358], [0.08, -0.018, 0.0358], [-0.08, -0.018, 0.0358]], [246, 226, 190], LABEL); } }
        _ => {}
    }
    m
}

const BRIGHT: [[u8; 3]; 12] = [[206, 36, 44], [18, 104, 178], [240, 176, 30], [34, 132, 76], [232, 102, 34], [110, 50, 134], [250, 220, 90], [22, 160, 170], [180, 24, 84], [120, 78, 44], [46, 54, 110], [150, 196, 60]];
/// the market's fruit and vegetables that are sold loose here (stock.rs meshes)
const HEAPS: [usize; 14] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
struct Hall { door: [f32; 2], along: [f32; 2], into: [f32; 2], z: f32 }
impl Hall {
    fn of(u: &Unit) -> Hall { let (a, b, _, out, _) = u.edge(u.door.max(0) as usize); Hall { door: [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5], along: [out[1], -out[0]], into: [-out[0], -out[1]], z: u.z } }
    /// a place `s` along from the door and `t` in, facing `along` turned so out is: 0 in, 1 back to the door, 2 along, 3 the other way
    fn at(&self, s: f32, t: f32, face: u8) -> Spot {
        let p = [self.door[0] + self.along[0] * s + self.into[0] * t, self.door[1] + self.along[1] * s + self.into[1] * t, self.z];
        let y = match face { 0 => self.into, 1 => [-self.into[0], -self.into[1]], 2 => self.along, _ => [-self.along[0], -self.along[1]] };
        Spot { o: p, d: [y[1], -y[0]] }
    }
}
fn clear(u: &Unit, s: &Spot, w: f32, d: f32) -> f32 { [(-w, -d), (w, -d), (w, d), (-w, d), (0.0, 0.0)].iter().map(|q| { let p = s.at(q.0 * 0.5, q.1 * 0.5, 0.0); inside(&u.ring, p[0], p[1]) }).fold(f32::MAX, f32::min) }
pub fn market(u: &Unit, st: &Stock, seed: u32) -> Fit {
    let mut f = Fit::empty(); let mut r = Rng::new(seed);
    let mut m = Mesh::default();
    let h = Hall::of(u);
    let white = [236, 236, 232];
    let (mut s0, mut s1, mut t1) = (f32::MAX, f32::MIN, 0.0f32);
    for p in &u.ring { let d = [p[0] - h.door[0], p[1] - h.door[1]]; let (s, t) = (d[0] * h.along[0] + d[1] * h.along[1], d[0] * h.into[0] + d[1] * h.into[1]); s0 = s0.min(s); s1 = s1.max(s); t1 = t1.max(t); }
    // the lamps: long ones in rows down the aisles
    let (na, nt) = (((s1 - s0) / 3.1) as i32, ((t1 - 1.0) / 2.6) as i32);
    for a in 0..=na { for b in 0..nt { let s = h.at(s0 + a as f32 * 3.1 + 1.55, 1.6 + b as f32 * 2.6, 0); if clear(u, &s, 0.3, 2.4) < 0.3 { continue; } s.boxed(&mut m, 0.0, 0.0, ROOM - 0.05, 0.16, 1.5, 0.045, white, METAL); let q = [(-0.06, -0.72), (-0.06, 0.72), (0.06, 0.72), (0.06, -0.72f32)].map(|q| s.at(q.0, q.1, ROOM - 0.053)); m.quad(q, [255, 250, 240], LAMP); } }
    // the shelves
    let mid = na / 2;
    for a in 0..=na {
        let s = s0 + a as f32 * 3.1; let cold = a == mid || a == mid + 1; let dept = (a as usize) % 8; let mut shown = false; let mut last = [99u32; 2];
        for b in 0..((t1 - 11.0) / 1.24) as i32 {
            if b % 13 == 12 || b % 13 == 11 { continue; }
            let t = 10.5 + b as f32 * 1.24;
            if clear(u, &h.at(s, t, 2), 1.24, 1.0) < 1.75 { continue; }
            if !shown { shown = true; for face in [1u8, 0] { let p = h.at(s + 1.55, t + if face == 1 { 0.0 } else { 0.05 }, face); if clear(u, &p, 1.0, 1.0) > 1.0 { let q = p.at(0.0, 0.0, 2.62); f.boards.push([q[0], q[1], q[2], -p.d[0], -p.d[1], 1.6, 0.4, (a % 8) as f32]); } } }
            for face in [2u8, 3] {
                let p = h.at(s, t, face);
                if cold {
                    // (a run ends where the next length would not stand, or at a way across)
                    let ends = |k: i32| { let b = b as i32 + k; b < 0 || b >= ((t1 - 11.0) / 1.24) as i32 || b % 13 == 12 || b % 13 == 11 || clear(u, &h.at(s, 10.5 + b as f32 * 1.24, 2), 1.24, 1.0) < 1.75 };
                    let q = p.at(1.0, 0.0, 0.0); let on = if (q[0] - p.o[0]) * h.into[0] + (q[1] - p.o[1]) * h.into[1] > 0.0 { 1 } else { -1 };
                    let end = if ends(on) { 1.0 } else if ends(-on) { -1.0 } else { 0.0 }; if end != 0.0 { market::freezer_end(&mut m, &p, end); }
                    f.racks.push((racks::key(racks::FREEZER, 0, racks::other(racks::FREEZER, &mut last[face as usize - 2], &mut r)), p, u.accent));
                    continue;
                }
                f.racks.push((racks::key(racks::AISLE, dept as u32, racks::other(racks::AISLE, &mut last[face as usize - 2], &mut r)), p, u.accent));
            }
            f.stop(&h.at(s, t, 2), 0.0, 0.0, 1.24, 1.0);
        }
    }
    // the chillers along the walls
    for i in 0..u.ring.len() {
        if u.kinds[i] == 2 { continue; }
        let (a, _, d, _, l) = u.edge(i);
        let n = ((l - 1.6) / 1.24).floor().max(0.0) as usize; let mut last = 0u32;
        for k in 0..n {
            let t = (l - n as f32 * 1.24) * 0.5 + 1.24 * (k as f32 + 0.5);
            let s = Spot { o: [a[0] + d[0] * t - d[1] * 0.125, a[1] + d[1] * t + d[0] * 0.125, u.z], d };
            let q = s.at(0.0, 1.5, 0.0); if inside(&u.ring, q[0], q[1]) < 1.0 { continue; }
            // (not where people come in)
            let dd = [q[0] - h.door[0], q[1] - h.door[1]]; if dd[0] * h.into[0] + dd[1] * h.into[1] < 3.5 { continue; }
            let gap = |k: i32| { if k < 0 || k >= n as i32 { return true; } let t = (l - n as f32 * 1.24) * 0.5 + 1.24 * (k as f32 + 0.5); let s = Spot { o: [a[0] + d[0] * t - d[1] * 0.125, a[1] + d[1] * t + d[0] * 0.125, u.z], d }; let q = s.at(0.0, 1.5, 0.0); inside(&u.ring, q[0], q[1]) < 1.0 || (q[0] - h.door[0]) * h.into[0] + (q[1] - h.door[1]) * h.into[1] < 3.5 };
            market::fridge_ends(&mut m, &s, gap(k as i32 - 1) || k % 4 == 0, gap(k as i32 + 1));
            // (five together with drinks, or with a shelf of other things)
            let (from, many) = [(0, 4), (0, 4), (4, 2), (6, 2)][(i * 3 + k / 5) % 4]; let v = from + if many == 2 { k as u32 % 2 } else { let n = last % 4; let v = (n + 1 + (r.f() * 3.0) as u32 % 3) % 4; last = v; v };
            f.racks.push((racks::key(racks::FRIDGE, 0, v), s, u.accent));
            f.stop(&s, 0.0, 0.42, 1.24, 0.84);
        }
    }
    // tills one side of the way in, fruit on the other, and the trolleys
    for i in 0..10 {
        let p = h.at(-4.0 - i as f32 * 2.15, 5.4, 2);
        if clear(u, &p, 2.4, 1.2) < 0.9 { continue; }
        market::till(&mut m, &p, u.accent, i % 3 != 0); st.thing(&mut f, &p, stock::MONITOR_OFFICE, 0.36, -0.25, 0.86, std::f32::consts::PI, 0.72, stock::shows(if i % 3 != 0 { 0 } else { 3 }));
        for j in 0..3 { if r.f() < 0.5 { let d = r.of(&[2usize, 3, 4, 6, 7]); let i = st.pick(d, &mut r); st.row(&mut f, &p, -1.0 + j as f32 * 0.3, 0.1, 0.853, i, [0.2, 0.1, 0.1], 2, (r.f() - 0.5) * 0.8, &mut r); } }
        f.stop(&p, 0.0, 0.0, 2.6, 0.74); f.pays.push(p.at(0.2, 0.75, 0.0));
    }
    for a in 0..7 { for b in 0..2 {
        let p = h.at(4.6 + a as f32 * 2.6, 4.2 + b as f32 * 3.0, 1);
        if clear(u, &p, 1.3, 1.2) < 1.0 { continue; }
        p.boxed(&mut m, 0.0, 0.0, 0.0, 1.3, 1.1, 0.5, [122, 88, 58], WOOD); p.boxed(&mut m, 0.0, -0.3, 0.5, 1.3, 0.5, 0.18, [122, 88, 58], WOOD);
        for x in [-0.31f32, 0.31] { for (y, z) in [(0.26f32, 0.5f32), (-0.3, 0.68)] {
            // (a tray, and a heap in it)
            for (a, b, w, d) in [(0.0, 0.23, 0.6, 0.018), (0.0, -0.23, 0.6, 0.018), (0.29, 0.0, 0.018, 0.46), (-0.29, 0.0, 0.018, 0.46f32)] { p.boxed(&mut m, x + a, y + b, z, w, d, 0.1, [176, 132, 84], WOOD); }
            p.boxed(&mut m, x, y, z, 0.58, 0.45, 0.012, [58, 92, 60], PAINT);
            let k = r.of(&HEAPS); let q = st.mesh[k]; let size = (0.56 / q[0]).min(0.44 / q[2]).min(1.3); st.thing(&mut f, &p, k, x, y, z + 0.012, 0.0, size, [255; 3]);
        } }
        f.stop(&p, 0.0, 0.0, 1.3, 1.1);
    } }
    for row in 0..2 { for i in 0..9 { let p = h.at(-6.0 - i as f32 * 0.3, 1.5 + row as f32 * 0.75, 2); if clear(u, &p, 0.6, 1.0) > 0.35 { st.thing(&mut f, &p, stock::CART, 0.0, 0.0, 0.0, 0.0, 1.0, [255; 3]); } } let p = h.at(-7.2, 1.5 + row as f32 * 0.75, 2); if clear(u, &p, 0.6, 2.8) > 0.2 { f.stop(&p, 0.0, 0.0, 0.6, 3.0); } }
    // baskets in piles by the way in, each set in the one under it
    for a in 0..3 { let p = h.at(2.2 + a as f32 * 0.55, 1.6, 1); if clear(u, &p, 0.5, 0.5) < 0.3 { continue; } p.boxed(&mut m, 0.0, 0.0, 0.0, 0.5, 0.36, 0.1, DARK, PAINT); let n = 5 + (r.f() * 5.0) as usize; for i in 0..n { st.thing(&mut f, &p, stock::BASKET, 0.0, 0.0, 0.1 + i as f32 * 0.06, 0.0, 1.0, [255; 3]); } f.stop(&p, 0.0, 0.0, 0.5, 0.4); }
    f.room = m;
    f
}

/// a lamp on its cord, its shade's rim at `z`
fn hung(m: &mut Mesh, q: P, z: f32, c: [u8; 3]) { turned(m, q, &[(ROOM, 0.005), (z + 0.2, 0.005)], 4, DARK, PAINT); turned(m, q, &[(z + 0.21, 0.02), (z + 0.2, 0.035), (z + 0.14, 0.05), (z + 0.09, 0.1), (z, 0.155)], 16, c, SATIN); turned(m, q, &[(z, 0.15), (z + 0.09, 0.095), (z + 0.14, 0.045)], 16, [250, 238, 214], PAINT); lid(m, [q[0], q[1], q[2] + z + 0.05], 0.05, 10, [255, 226, 180], LAMP); let mut e = ring([q[0], q[1], q[2] + z + 0.048], 0.05, 0.05, 10, 0.0, 0.0); e.reverse(); for i in 1..9 { m.tri(e[0], e[i], e[i + 1], [255, 226, 180], LAMP); } }
/// a table and its chairs, sometimes with what is being eaten
pub(crate) fn table(f: &mut Fit, s: &Spot, chairs: usize, seat: [u8; 3], food: &[usize], r: &mut Rng) {
    let turn = r.f() * 0.5;
    f.put(TABLE, s, 0.0, 0.0, 0.0, 0.0, 1.0, [226, 220, 208]);
    for i in 0..chairs { let a = turn + i as f32 / chairs as f32 * PI * 2.0 + (r.f() - 0.5) * 0.2; let d = 0.52 + r.f() * 0.16; f.put(CHAIR, s, a.sin() * -d, a.cos() * d, 0.0, a + PI, 1.0, seat); if r.f() < 0.32 { f.put(food[(r.f() * food.len() as f32) as usize % food.len()], s, a.sin() * -0.2, a.cos() * 0.2, 0.75, a, 1.0, r.of(&[[206, 84, 40], [220, 120, 50], [196, 70, 40]])); f.put(CUP, s, (a + 0.7).sin() * -0.26, (a + 0.7).cos() * 0.26, 0.75, a, 1.0, r.of(&BRIGHT)); } }
    f.stop(s, 0.0, 0.0, 0.7, 0.7);
}
/// one of the packs' adverts on a wall, its middle at eye height; false where a shop has none and its own drawings hang
fn advert(f: &mut Fit, st: &Stock, s: &Spot, style: u32, x: f32, n: usize) -> bool {
    let of: &[usize] = match style { 0 => &[0, 4], 2 => &[3, 6, 5, 4], 3 => &[0, 1, 7, 2], _ => return false };
    let k = of[n % of.len()]; let tall = stock::AD[k][1];
    // (an upright one is narrow: two side by side)
    if k > 3 { for (o, k) in [(-0.4f32, k), (0.4, of[(n + 1) % of.len()].max(4))] { st.thing(f, s, stock::ADS + k, x + o, 0.034, 1.72 - tall * 0.5 + 0.1, 0.0, 1.0, stock::BARE); } } else { st.thing(f, s, stock::ADS + k, x, 0.034, 1.72 - tall * 0.5 + 0.1, 0.0, 1.0, stock::BARE); }
    true
}
/// how far along one of its walls a shop's door opens, when it opens within the depth of a kitchen and its counter there
fn behind(u: &Unit, i: usize) -> Option<f32> { let (a, _, d, _, l) = u.edge(i); let (p, _, e, _, _) = u.edge(u.door.max(0) as usize); let (s, t) = u.doorway(); let m = (s + t) * 0.5; let q = [p[0] + e[0] * m - a[0], p[1] + e[1] * m - a[1]]; let (x, y) = (q[0] * d[0] + q[1] * d[1], q[1] * d[0] - q[0] * d[1]); (y < 2.7 && x > -1.5 && x < l + 1.5).then_some(x) }
/// `style`: 0 chicken, 1 pizza, 2 coffee and pastries, 3 burgers, 4 chocolate, 5 a restaurant
pub fn counter(u: &Unit, st: &Stock, style: u32, seed: u32) -> Fit {
    let mut f = Fit::empty(); let mut r = Rng::new(seed);
    let mut m = Mesh::default();
    let h = Hall::of(u);
    let shown: &[usize] = match style { 0 => &[BUCKET, BUCKET, CUP], 1 => &[PIZZA], 2 => &[OF + stock::DONUT, PASTRY, OF + stock::DANISH, OF + stock::SUGARED, OF + stock::SWIRL], 3 => &[BURGER, BURGER, CUP], 4 => &[CHOC], _ => &[PLATE] };
    let eaten: &[usize] = match style { 0 => &[BUCKET], 1 => &[PIZZA], 2 | 4 => &[PASTRY, OF + stock::DONUT, OF + stock::SWIRL, OF + stock::SUGARED], 3 => &[BURGER], _ => &[PLATE] };
    let tint = |r: &mut Rng| match style { 0 | 3 => u.accent, 1 => [226, 150, 60], 2 => [120, 72, 44], 4 => r.of(&[[70, 38, 22], [120, 30, 40], [30, 70, 60]]), _ => [206, 84, 40] };
    // the wall it works against: long, away from the door, with room before it
    let back = (0..u.ring.len()).filter(|&i| { let (a, b, d, _, l) = u.edge(i); let q = [(a[0] + b[0]) * 0.5 - d[1] * 3.3, (a[1] + b[1]) * 0.5 + d[0] * 3.3]; u.kinds[i] != 2 && l > 2.6 && inside(&u.ring, q[0], q[1]) > 0.5 })
        // (one whose counter the door would open behind only when there is no other)
        .max_by(|&a, &b| { let v = |i: usize| { let (p, q, _, _, l) = u.edge(i); ((p[0] + q[0]) * 0.5 - h.door[0]).hypot((p[1] + q[1]) * 0.5 - h.door[1]) * 0.6 + l.min(10.0) - if behind(u, i).is_some() { 20.0 } else { 0.0 } }; v(a).total_cmp(&v(b)) })
        .or_else(|| (0..u.ring.len()).filter(|&i| i as i32 != u.door).max_by(|&a, &b| u.edge(a).4.total_cmp(&u.edge(b).4)));
    let mut work: Option<(Spot, f32)> = None;
    if let Some(i) = back {
        let (a, _, d, _, l) = u.edge(i);
        // (a door that opens within the counter's depth of this wall: the kitchen and its counter stand past it, so one comes in on the side where one queues)
        let (mut from, mut to) = (0.25f32, l - 0.25);
        if let Some(x) = behind(u, i) { if to - x > x - from { from = from.max(x + 2.4); } else { to = to.min(x - 2.4); } }
        let len = (to - from).min(11.0); let mid = (from + to) * 0.5; let n = (len / 1.1).floor().max(1.0) as usize;
        let s = Spot { o: [a[0] + d[0] * mid - d[1] * 0.125, a[1] + d[1] * mid + d[0] * 0.125, u.z], d };
        let w = n as f32 * 1.1;
        s.boxed(&mut m, 0.0, 0.02, 0.0, w, 0.03, 2.05, [204, 202, 194], TILE); s.boxed(&mut m, 0.0, 0.02, 2.05, w, 0.035, ROOM - 2.06, u.accent, PAINT);
        for k in 0..n {
            let x = (k as f32 + 0.5) * 1.1 - w * 0.5;
            let kind = match style { 1 => [0, 0, 3, 2][k % 4], 2 | 4 => [4, 2, 3][k % 3], _ => [1, 5, 2, 0, 3][k % 5] };
            match kind {
                // an oven, two doors and its light
                0 => { s.boxed(&mut m, x, 0.42, 0.0, 1.06, 0.78, 1.6, STEEL, METAL); for z in [0.5f32, 1.05] { s.boxed(&mut m, x, 0.815, z, 0.86, 0.012, 0.4, DARK, GLOSS); s.boxed(&mut m, x, 0.823, z + 0.1, 0.7, 0.004, 0.2, [255, 150, 60], SCREEN); s.boxed(&mut m, x, 0.85, z + 0.42, 0.8, 0.03, 0.03, STEEL, METAL); } }
                // a fryer: two baskets in the oil
                1 => { s.boxed(&mut m, x, 0.4, 0.0, 1.06, 0.74, 0.88, STEEL, METAL); s.boxed(&mut m, x, 0.06, 0.88, 1.06, 0.06, 0.35, STEEL, METAL); for o in [-0.26f32, 0.26] { s.boxed(&mut m, x + o, 0.42, 0.881, 0.4, 0.5, 0.004, [196, 130, 40], GLOSS); for (a, b) in [(0.0, 0.2), (0.0, -0.2), (0.16, 0.0), (-0.16, 0.0f32)] { s.boxed(&mut m, x + o + a, 0.42 + b, 0.87, if a == 0.0 { 0.34 } else { 0.012 }, if a == 0.0 { 0.012 } else { 0.4 }, 0.12, STEEL, METAL); } s.boxed(&mut m, x + o, 0.78, 0.97, 0.03, 0.26, 0.02, DARK, PAINT); } }
                // a table to work at, shelves of cups and boxes over it
                2 => { s.boxed(&mut m, x, 0.36, 0.86, 1.08, 0.7, 0.04, STEEL, METAL); s.boxed(&mut m, x, 0.36, 0.3, 1.04, 0.62, 0.03, STEEL, METAL); for o in [-0.5f32, 0.5] { s.boxed(&mut m, x + o, 0.66, 0.0, 0.04, 0.04, 0.86, STEEL, METAL); } s.boxed(&mut m, x, 0.2, 1.4, 1.04, 0.32, 0.025, STEEL, METAL); match style {
                        5 => { for j in 0..3 { st.thing(&mut f, &s, stock::PLATES, x - 0.36 + j as f32 * 0.28, 0.2, 1.425, j as f32, 1.0, stock::BARE); } st.thing(&mut f, &s, stock::BOWL, x + 0.38, 0.2, 1.425, 0.0, 0.8, stock::BARE); }
                        0 | 3 => { for j in 0..6 { st.thing(&mut f, &s, stock::SQUEEZE, x - 0.44 + j as f32 * 0.075, 0.2, 1.425, j as f32, 1.0, [[190, 24, 20], [232, 168, 20], [240, 236, 222]][j / 2]); } for j in 0..3 { f.put(CUP, &s, x + 0.12 + j as f32 * 0.14, 0.22, 1.425, 0.0, 1.0, u.accent); } }
                        _ => for j in 0..7 { f.put(CUP, &s, x - 0.42 + j as f32 * 0.14, 0.22, 1.425, 0.0, 1.0, u.accent); },
                    }
                    let own = match style { 3 if k % 2 == 0 => { st.thing(&mut f, &s, stock::PRESS, x - 0.26, 0.38, 0.9, 0.0, 1.0, stock::BARE); true } 0 | 3 | 5 => { st.thing(&mut f, &s, stock::MICRO, x - 0.22, 0.34, 0.9, 0.0, 1.0, stock::BARE); true } _ => false };
                    for j in 0..3 { if own && j < 2 { continue; } f.put(if style == 4 { CHOC } else { shown[0] }, &s, x - 0.32 + j as f32 * 0.32, 0.42, 0.9, 0.0, 1.0, tint(&mut r)); } }
                3 => { s.boxed(&mut m, x, 0.4, 0.0, 1.0, 0.74, 1.95, [206, 208, 212], METAL); for o in [-0.25f32, 0.25] { s.boxed(&mut m, x + o, 0.775, 0.12, 0.47, 0.012, 1.78, STEEL, METAL); s.boxed(&mut m, x + o * 0.2, 0.8, 0.8, 0.025, 0.03, 0.5, DARK, GLOSS); } }
                // the coffee machine
                4 => { s.boxed(&mut m, x, 0.36, 0.0, 1.08, 0.7, 0.9, [92, 66, 46], WOOD); s.boxed(&mut m, x, 0.36, 0.9, 1.1, 0.74, 0.03, [226, 222, 214], GLOSS); st.thing(&mut f, &s, stock::COFFEE, x - 0.27, 0.4, 0.93, 0.0, 1.0, stock::BARE); if k % 2 == 0 { st.thing(&mut f, &s, stock::COFFEE, x + 0.25, 0.4, 0.93, 0.0, 1.0, stock::BARE); } else { for a in 0..3 { for b in 0..2 { for l in 0..3 + (a + b) % 3 { f.put(CUP, &s, x + 0.08 + a as f32 * 0.13, 0.26 + b as f32 * 0.14, 0.93 + l as f32 * 0.028, 0.0, 0.8, u.accent); } } } } }
                // a hob and its pots
                _ => {
                    s.boxed(&mut m, x, 0.4, 0.1, 1.06, 0.74, 0.78, STEEL, METAL); s.boxed(&mut m, x, 0.38, 0.0, 1.0, 0.66, 0.1, DARK, PAINT); s.boxed(&mut m, x, 0.4, 0.88, 1.06, 0.76, 0.022, [30, 31, 34], GLOSS); s.boxed(&mut m, x, 0.05, 0.9, 1.06, 0.03, 0.3, STEEL, METAL);
                    // (its oven: a window in the door, a rail, a knob a ring)
                    s.boxed(&mut m, x, 0.778, 0.16, 0.94, 0.014, 0.5, [150, 153, 158], METAL); s.boxed(&mut m, x, 0.787, 0.26, 0.6, 0.006, 0.26, DARK, GLOSS); s.boxed(&mut m, x, 0.822, 0.69, 0.84, 0.022, 0.022, STEEL, METAL); for o in [-0.38f32, 0.38] { s.boxed(&mut m, x + o, 0.8, 0.69, 0.02, 0.045, 0.02, STEEL, METAL); }
                    for o in 0..4 { s.boxed(&mut m, x - 0.36 + o as f32 * 0.24, 0.79, 0.775, 0.045, 0.04, 0.045, DARK, GLOSS); }
                    for (o, y) in [(-0.27f32, 0.22f32), (0.27, 0.22), (-0.27, 0.58), (0.27, 0.58)] { let p = s.at(x + o, y, 0.902); turned(&mut m, p, &[(0.012, 0.05), (0.0, 0.055)], 10, DARK, PAINT); lid(&mut m, [p[0], p[1], p[2] + 0.012], 0.05, 10, [66, 62, 58], METAL); for (a, b) in [(0.24f32, 0.012f32), (0.012, 0.24)] { s.boxed(&mut m, x + o, y, 0.914, a, b, 0.012, DARK, PAINT); } }
                    for (o, y, rr, hh, shut) in [(-0.27f32, 0.5f32, 0.135f32, 0.15f32, true), (0.27, 0.24, 0.12, 0.23, false)] { let p = s.at(x + o, y, 0.926);
                        turned(&mut m, p, &[(hh, rr + 0.006), (hh - 0.008, rr + 0.006), (hh - 0.012, rr), (0.016, rr), (0.0, rr - 0.016)], 20, STEEL, METAL); turned(&mut m, p, &[(0.02, rr - 0.008), (hh, rr - 0.004)], 20, [120, 122, 126], METAL);
                        for e in [-1.0f32, 1.0] { let q = |a: f32, b: f32, z: f32| s.at(x + o + e * (rr + a), y + b, 0.926 + hh * 0.72 + z); tube(&mut m, &[q(-0.004, -0.045, 0.0), q(0.034, -0.03, 0.006), q(0.034, 0.03, 0.006), q(-0.004, 0.045, 0.0)], &[0.006, 0.006, 0.006, 0.006], 6, STEEL, METAL); }
                        if shut { turned(&mut m, p, &[(hh + 0.034, 0.02), (hh + 0.026, rr * 0.55), (hh + 0.006, rr + 0.002), (hh, rr + 0.004)], 20, [196, 198, 202], METAL); turned(&mut m, p, &[(hh + 0.066, 0.004), (hh + 0.06, 0.018), (hh + 0.05, 0.016), (hh + 0.034, 0.008)], 10, DARK, GLOSS); }
                        else { lid(&mut m, [p[0], p[1], p[2] + hh * 0.8], rr - 0.004, 20, dye([190, 70, 26], 1), FOOD); } }
                }
            }
        }
        f.stop(&s, 0.0, 0.4, w, 0.8);
        // the hood over the heat, and the menu before it
        if style != 2 && style != 4 { s.boxed(&mut m, 0.0, 0.45, 2.02, w, 0.86, 0.16, STEEL, METAL); s.boxed(&mut m, 0.0, 0.5, 2.012, w * 0.9, 0.05, 0.01, [255, 236, 200], LAMP); }
        let boards = ((w / 2.3) as usize).clamp(1, 3);
        for k in 0..boards { let q = s.at((k as f32 - (boards - 1) as f32 * 0.5) * 2.15, 0.93, 2.72); s.boxed(&mut m, (k as f32 - (boards - 1) as f32 * 0.5) * 2.15, 0.9, 2.2, 2.04, 0.05, 1.04, DARK, GLOSS); f.boards.push([q[0], q[1], q[2], -s.d[0], -s.d[1], 1.96, 0.98, 100.0]); }
        // the counter, a way round it at one end
        let cw = (w - 0.95).max(1.8); let cy = 2.35;
        // (a wall that slants in cuts it short)
        let (mut e0, mut e1) = (-w * 0.5, -w * 0.5 + cw);
        let hits = |x: f32| [1.95f32, 2.75].iter().any(|y| { let p = s.at(x, *y, 0.0); inside(&u.ring, p[0], p[1]) < 0.16 });
        while hits(e0) && e1 - e0 > 1.2 { e0 += 0.1; }
        while hits(e1) && e1 - e0 > 1.2 { e1 -= 0.1; }
        let (cw, cx) = (e1 - e0, (e0 + e1) * 0.5);
        { let (c, k) = if style == 2 || style == 4 || style == 5 { ([134, 94, 60], WOOD) } else { (u.accent, SLATS) }; s.boxed(&mut m, cx, cy, 0.0, cw, 0.62, 0.96, c, k); if cw > 2.2 { let w = (cw - 0.8).min(2.0); let q = s.at(cx, cy + 0.332, 0.54); s.boxed(&mut m, cx, cy + 0.318, 0.54 - w * 0.125 - 0.02, w + 0.04, 0.02, w * 0.25 + 0.04, STEEL, METAL); f.boards.push([q[0], q[1], q[2], -s.d[0], -s.d[1], w, w * 0.25, shops::NAME]); } } s.boxed(&mut m, cx, cy, 0.96, cw + 0.08, 0.74, 0.04, if style == 2 || style == 4 { [150, 104, 66] } else { [236, 234, 230] }, if style == 2 || style == 4 { WOOD } else { GLOSS }); s.boxed(&mut m, cx, cy + 0.32, 0.0, cw, 0.012, 0.1, DARK, METAL);
        let tills = if cw > 5.0 { 2 } else { 1 };
        for t in 0..tills { let x = cx + cw * 0.5 - 0.45 - t as f32 * 2.6; st.thing(&mut f, &s, stock::MONITOR_OFFICE, x, cy + 0.06, 1.0, std::f32::consts::PI, 0.74, stock::shows(1)); f.pays.push(s.at(x, cy + 0.85, 0.0)); }
        // the case: two shelves under a lamp
        let kw = (cw - 1.6 - (tills - 1) as f32 * 1.4).max(0.9).min(if style == 5 { 7.0 } else { 5.0 }); let kx = cx - cw * 0.5 + 0.15 + kw * 0.5;
        if style == 5 {
            let n = (kw / 1.02).floor().max(1.0) as usize; let on = 0.99f32;
            for j in 0..n { st.thing(&mut f, &s, stock::SALAD, kx + (j as f32 - (n - 1) as f32 * 0.5) * on, cy + 0.03, 0.94, 0.0, 0.98, stock::BARE); }
            let w = n as f32 * on; for (x, y, a, b) in [(0.0, -0.245, w, 0.016), (0.0, 0.285, w, 0.016), (-w * 0.5, 0.02, 0.016, 0.53), (w * 0.5, 0.02, 0.016, 0.53f32)] { s.boxed(&mut m, kx + x, cy + y, 1.0, a, b, 0.026, STEEL, METAL); }
            // (its guard: glass from the shelf down to the hand)
            f.panes.quad([s.at(kx + w * 0.5, cy + 0.33, 1.14), s.at(kx - w * 0.5, cy + 0.33, 1.14), s.at(kx - w * 0.5, cy + 0.27, 1.46), s.at(kx + w * 0.5, cy + 0.27, 1.46)], [255; 3], GLOSS);
        } else {
        for x in [kx - kw * 0.5, kx, kx + kw * 0.5] { s.boxed(&mut m, x, cy + 0.02, 1.0, 0.02, 0.42, 0.46, STEEL, METAL); }
        s.boxed(&mut m, kx, cy + 0.02, 1.22, kw, 0.34, 0.012, STEEL, METAL); s.boxed(&mut m, kx, cy + 0.02, 1.46, kw + 0.04, 0.46, 0.03, STEEL, METAL); s.boxed(&mut m, kx, cy + 0.02, 1.452, kw * 0.96, 0.05, 0.008, [255, 226, 180], LAMP);
        { let (a, b, y) = (kx - kw * 0.5, kx + kw * 0.5, cy + 0.235); f.panes.quad([s.at(b, y, 1.0), s.at(a, y, 1.0), s.at(a, y, 1.46), s.at(b, y, 1.46)], [255; 3], GLOSS); for x in [a, b] { f.panes.quad([s.at(x, y, 1.0), s.at(x, y - 0.42, 1.0), s.at(x, y - 0.42, 1.46), s.at(x, y, 1.46)], [255; 3], GLOSS); } }
        }
        // lamps over it
        for i in 0..(cw / 0.95) as usize { let q = s.at(cx + (i as f32 + 0.5 - (cw / 0.95).floor() * 0.5) * 0.95, cy + 0.12, 0.0); hung(&mut m, q, 2.06, if style == 2 || style == 4 { [40, 38, 38] } else { u.second }); }
        let step = if style == 1 { 0.36 } else { 0.22 };
        // (what is baked: two deep, as close as it lies on a tray)
        if style == 2 { for z in [1.0f32, 1.232] { let n = ((kw - 0.12) / 0.142) as usize; for j in 0..n { for b in 0..2 { let k = shown[(j / 4 + b + if z > 1.1 { 2 } else { 0 }) % shown.len()]; if r.f() < 0.06 { continue; } f.put(k, &s, kx + (j as f32 - (n - 1) as f32 * 0.5) * 0.142, cy - 0.05 + b as f32 * 0.15, z, r.f() * 6.0, 1.0, tint(&mut r)); } } } }
        if style != 2 && style != 5 { for z in [1.0f32, 1.232] { let n = ((kw - 0.1) / step) as usize; for j in 0..n { let k = shown[(j / 3) % shown.len()]; let k = if z < 1.1 || k == CHOC || k == PASTRY || k == PIZZA || k == PLATE || k == BURGER { k } else { eaten[0] }; let c = if k == CUP { u.accent } else { tint(&mut r) }; f.put(k, &s, kx + (j as f32 - (n - 1) as f32 * 0.5) * step, cy + 0.04, z, (r.f() - 0.5) * 0.4, 1.0, c); } } }
        f.stop(&s, cx, cy, cw, 0.74);
        work = Some((s, w));
    }
    let near_work = |p: P| work.map_or(false, |(s, w)| { let d = [p[0] - s.o[0], p[1] - s.o[1]]; let (x, y) = (d[0] * s.d[0] + d[1] * s.d[1], -d[0] * s.d[1] + d[1] * s.d[0]); x.abs() < w * 0.5 + 0.9 && y < 4.4 });
    let mut drawn: Vec<(usize, f32)> = vec![]; let mut taken: Vec<(Spot, f32)> = vec![]; let top = if style == 5 { [96, 62, 42] } else { [206, 168, 120] };
    // the other walls: a band to the height of a chair's back, pictures over it
    for i in 0..u.ring.len() {
        if u.kinds[i] == 2 || Some(i) == back { continue; }
        let (a, _, d, _, l) = u.edge(i); if l < 1.0 { continue; }
        let s = Spot { o: [a[0] + d[0] * l * 0.5 - d[1] * 0.125, a[1] + d[1] * l * 0.5 + d[0] * 0.125, u.z], d };
        let (c, k) = if style == 0 || style == 3 { (u.accent, GLOSS) } else { ([116, 78, 50], WOOD) };
        s.boxed(&mut m, 0.0, 0.015, 0.0, l - 0.25, 0.03, 1.02, c, k); s.boxed(&mut m, 0.0, 0.025, 1.02, l - 0.25, 0.05, 0.04, [236, 230, 218], GLOSS);
        // a drawing right along the longest of them, small pictures on the rest
        let mural = l > 4.0 && drawn.iter().all(|&(_, m)| l > m * 0.6) && drawn.len() < 2; let mw = (l - 0.9).min(5.6);
        if mural { drawn.push((i, l)); let q = s.at(0.0, 0.022, 1.16 + mw * 0.125 + 0.06); s.boxed(&mut m, 0.0, 0.012, 1.06, l - 0.25, 0.018, 2.0, [222, 214, 198], PAINT); f.boards.push([q[0], q[1], q[2], -s.d[0], -s.d[1], mw, mw * 0.25, 800.0 + 100.0 * drawn.len().min(3) as f32]); }
        // (a wall longer than its drawing: pictures and shelves of what is sold, by turns, out to its ends)
        if mural { let mut x = mw * 0.5 + 1.2; let mut j = 0; while x + 0.95 < l * 0.5 { for e in [-1.0f32, 1.0] {
            if (j % 2 == 0) == (e > 0.0) { if advert(&mut f, st, &s, style, x * e, i + j) { continue; } let q = s.at(x * e, 0.072, 1.85); s.boxed(&mut m, x * e, 0.045, 1.4, 1.86, 0.05, 0.9, DARK, WOOD); f.boards.push([q[0], q[1], q[2], -s.d[0], -s.d[1], 1.76, 0.8, 200.0 + ((i + j) % 2) as f32 * 100.0]); }
            else { for z in [1.42f32, 1.86] { s.boxed(&mut m, x * e, 0.12, z, 1.7, 0.2, 0.03, top, WOOD); for b in [-0.7f32, 0.7] { s.boxed(&mut m, x * e + b, 0.105, z - 0.008, 0.026, 0.16, 0.008, DARK, SATIN); s.boxed(&mut m, x * e + b, 0.026, z - 0.12, 0.026, 0.01, 0.12, DARK, SATIN); } for g in 0..5 { let k = if style == 5 { OF + if (g + j) % 3 == 0 { stock::BOWL } else { stock::PLATES } } else if (g + j) % 2 == 0 { CUP } else { shown[(g + j) % shown.len()] }; let c = if k == CUP { u.accent } else { tint(&mut r) }; f.put(k, &s, x * e + (g as f32 - 2.0) * 0.32, 0.13, z + 0.03, r.f() * 6.0, if k == CUP { 1.0 } else { 0.7 }, c); } } }
        } x += 2.3; j += 1; } }
        let n = if mural { 0 } else { ((l - 0.6) / 3.1) as usize };
        for j in 0..n { let x = (j as f32 - (n - 1) as f32 * 0.5) * 3.1; if advert(&mut f, st, &s, style, x, i + j) { continue; } let q = s.at(x, 0.052, 1.85); s.boxed(&mut m, x, 0.02, 1.4, 1.86, 0.05, 0.9, DARK, WOOD); f.boards.push([q[0], q[1], q[2], -s.d[0], -s.d[1], 1.76, 0.8, 200.0 + ((i + j) % 2) as f32 * 100.0]); }
        // benches in pairs along it, a table between each pair
        if style == 2 || style == 4 {
            let n = ((l - 0.8) / 2.7) as usize;
            for j in 0..n {
                let x = (j as f32 - (n - 1) as f32 * 0.5) * 2.7; if [-1.3f32, 0.0, 1.3].iter().any(|o| { let p = s.at(x + o, 2.4, 0.0); inside(&u.ring, p[0], p[1]) < 0.3 }) { continue; }
                let p = s.at(x, 0.8, 0.0); if near_work(p) || (p[0] - h.door[0]).hypot(p[1] - h.door[1]) < 2.8 { continue; }
                st.thing(&mut f, &s, stock::SOFA, x, 0.5, 0.0, 0.0, 0.95, if j & 1 == 0 { [96, 104, 92] } else { [150, 96, 66] }); f.stop(&s, x, 0.5, 1.9, 0.8);
                st.thing(&mut f, &s, stock::LOUNGE, x, 1.42, 0.0, 0.0, 0.9, stock::BARE); f.stop(&s, x, 1.42, 0.7, 0.7);
                for (a, b) in [(-0.18f32, 0.08f32), (0.2, -0.06)] { f.put(eaten[(r.f() * eaten.len() as f32) as usize % eaten.len()], &s, x + a, 1.42 + b, 0.434, r.f() * 6.0, 1.0, tint(&mut r)); f.put(CUP, &s, x + a * 0.6, 1.42 - b * 2.4, 0.434, r.f() * 6.0, 0.9, u.accent); }
                hung(&mut m, s.at(x, 1.42, 0.0), 1.9, u.accent); taken.push((s, x));
            }
            continue;
        }
        let nb = ((l - 0.7) / 1.84) as usize;
        for j in 0..nb {
            let x = (j as f32 - (nb - 1) as f32 * 0.5) * 1.84; if [-0.92f32, 0.0, 0.92].iter().any(|o| { let p = s.at(x + o, 2.2, 0.0); inside(&u.ring, p[0], p[1]) < 0.25 }) { continue; }
            let p = s.at(x, 0.75, 0.0); if near_work(p) || (p[0] - h.door[0]).hypot(p[1] - h.door[1]) < 2.4 { continue; }
            let c = if style == 5 { [[92, 34, 34], [54, 62, 52]][j & 1] } else if j & 1 == 0 { u.accent } else { u.second };
            for (o, t) in [(-0.63f32, -PI * 0.5), (0.63, PI * 0.5)] { st.thing(&mut f, &s, stock::BENCH, x + o, 0.7, 0.0, t, 1.0, c); f.stop(&s, x + o, 0.7, 0.58, 1.22); }
            st.thing(&mut f, &s, stock::PLANK, x, 0.72, 0.0, PI * 0.5, 0.97, stock::BARE); f.stop(&s, x, 0.72, 0.7, 1.16); if style == 5 { st.thing(&mut f, &s, stock::CADDY, x, 0.28, 0.716, 0.0, 1.0, stock::BARE); } else { st.thing(&mut f, &s, stock::SQUEEZE, x - 0.04, 0.24, 0.716, 0.0, 0.9, [190, 24, 20]); st.thing(&mut f, &s, stock::SQUEEZE, x + 0.04, 0.24, 0.716, 0.0, 0.9, [232, 168, 20]); }
            for (o, y) in [(-0.2f32, 0.46f32), (0.2, 0.95), (0.2, 0.46)] { if r.f() < 0.4 { f.put(eaten[(r.f() * eaten.len() as f32) as usize % eaten.len()], &s, x + o * 0.7, y, 0.716, r.f() * 6.0, 1.0, tint(&mut r)); f.put(CUP, &s, x + o * 0.3, y + 0.17, 0.716, r.f() * 6.0, 1.0, r.of(&BRIGHT)); } }
            if style == 5 { hung(&mut m, s.at(x, 0.72, 0.0), 1.86, u.accent); }
            taken.push((s, x));
        }
    }
    // tables over the rest of the floor
    let seat = if style == 5 { [96, 44, 36] } else { u.accent }; let (gx, gy) = if style == 2 || style == 4 { (2.15, 2.1) } else { (2.35, 2.45) };
    for a in -7..=7 { for b in 0..10 {
        let s = h.at(a as f32 * gx, 2.0 + b as f32 * gy, ((a + b) & 1) as u8 * 2);
        let booth = taken.iter().any(|(t, x)| { let d = [s.o[0] - t.o[0], s.o[1] - t.o[1]]; let (p, q) = (d[0] * t.d[0] + d[1] * t.d[1], -d[0] * t.d[1] + d[1] * t.d[0]); (p - x).abs() < 1.95 && q > -0.5 && q < 2.5 });
        if clear(u, &s, 0.1, 0.1) < 1.0 || booth || near_work(s.o) || (a == 0 && b < 2) { continue; }
        if style == 2 || style == 4 {
            // (by the front one stands or perches)
            if b < 2 { st.thing(&mut f, &s, stock::HIGHTOP, 0.0, 0.0, 0.0, 0.0, 0.92, [255; 3]); for (x, y) in [(-0.45f32, -0.55f32), (0.45, -0.55), (-0.45, 0.55), (0.45, 0.55)] { if r.f() < 0.8 { st.thing(&mut f, &s, stock::STOOL, x, y, 0.0, if y < 0.0 { 0.0 } else { PI }, 0.95, [255; 3]); } } f.put(CUP, &s, 0.2, 0.1, 0.968, 0.0, 1.0, u.accent); f.stop(&s, 0.0, 0.0, 1.5, 0.7); hung(&mut m, s.at(0.0, 0.0, 0.0), 2.0, u.accent); continue; }
            table(&mut f, &s, if r.f() < 0.35 { 2 } else { 3 }, seat, eaten, &mut r);
        } else if style == 5 {
            // (a restaurant's: a square table, four chairs to it, its salt and its sauces in the middle)
            st.thing(&mut f, &s, stock::SQUARE, 0.0, 0.0, 0.0, 0.0, 1.0, stock::BARE); st.thing(&mut f, &s, stock::CADDY, 0.0, 0.0, 0.754, 0.4, 1.0, stock::BARE); f.stop(&s, 0.0, 0.0, 0.86, 0.86); let two = r.f() < 0.3;
            for i in 0..4 { if two && i % 2 == 1 { continue; } let a = i as f32 * PI * 0.5; let d = 0.56 + r.f() * 0.12; st.thing(&mut f, &s, stock::DINER, a.sin() * -d, a.cos() * d, 0.0, a + PI + (r.f() - 0.5) * 0.2, 1.0, seat); if r.f() < 0.42 { let k = if r.f() < 0.3 { OF + stock::BOWL } else { eaten[0] }; f.put(k, &s, a.sin() * -0.27, a.cos() * 0.27, 0.755, a, if k == eaten[0] { 0.92 } else { 0.8 }, tint(&mut r)); f.put(CUP, &s, (a + 0.7).sin() * -0.33, (a + 0.7).cos() * 0.33, 0.755, 0.0, 1.0, r.of(&BRIGHT)); } }
        } else {
            st.thing(&mut f, &s, stock::PLANK, 0.0, 0.0, 0.0, 0.0, 0.97, stock::BARE); f.stop(&s, 0.0, 0.0, 1.16, 0.7); let two = r.f() < 0.3;
            for (x, y) in [(-0.29f32, -0.56f32), (0.29, 0.56), (0.29, -0.56), (-0.29, 0.56)] { if two && x * y < 0.0 { continue; } let out = r.f() * 0.12; f.put(CHAIR, &s, x, y + y.signum() * out, 0.0, if y < 0.0 { 0.0 } else { PI } + (r.f() - 0.5) * 0.24, 1.0, seat); if r.f() < 0.36 { f.put(eaten[0], &s, x, y * 0.36, 0.716, r.f() * 6.0, 1.0, tint(&mut r)); f.put(CUP, &s, x + 0.19, y * 0.3, 0.716, 0.0, 1.0, r.of(&BRIGHT)); } }
        }
        if style == 5 || style == 2 || style == 4 { hung(&mut m, s.at(0.0, 0.0, 0.0), 1.94, u.accent); }
    } }
    f.room = m;
    f
}
/// the bottle shop: shelves of bottles round the walls, a counter
pub fn bottles(u: &Unit, st: &Stock, seed: u32) -> Fit {
    let mut f = Fit::empty(); let mut r = Rng::new(seed); let mut m = Mesh::default(); let h = Hall::of(u); let wood = [92, 62, 42];
    let back = (0..u.ring.len()).filter(|&i| u.kinds[i] != 2 && u.edge(i).4 > 3.0).max_by(|&a, &b| { let v = |i: usize| { let (p, q, _, _, _) = u.edge(i); ((p[0] + q[0]) * 0.5 - h.door[0]).hypot((p[1] + q[1]) * 0.5 - h.door[1]) }; v(a).total_cmp(&v(b)) });
    for i in 0..u.ring.len() {
        if u.kinds[i] == 2 { continue; }
        let (a, _, d, _, l) = u.edge(i); let n = ((l - 0.5) / 1.24).floor().max(0.0) as usize; let mut last = 99u32; let mut end: Option<Spot> = None;
        // (each bay has the upright on its left: the last of a run gets the one that closes it)
        let close = |m: &mut Mesh, s: Option<Spot>| if let Some(s) = s { s.boxed(m, 0.632, 0.18, 0.0, 0.026, 0.36, 2.56, racks::OAK, WOOD); };
        for k in 0..n {
            let t = (l - n as f32 * 1.24) * 0.5 + 1.24 * (k as f32 + 0.5); let s = Spot { o: [a[0] + d[0] * t - d[1] * 0.125, a[1] + d[1] * t + d[0] * 0.125, u.z], d };
            let q = s.at(0.0, 0.8, 0.0); if inside(&u.ring, q[0], q[1]) < 0.5 { close(&mut m, end.take()); continue; }
            end = Some(Spot { o: s.o, d: s.d });
            f.racks.push((racks::key(racks::WALL, 0, racks::other(racks::WALL, &mut last, &mut r)), s, u.accent));
            f.stop(&s, 0.0, 0.18, 1.24, 0.36);
        }
        close(&mut m, end);
        if Some(i) == back { let s = Spot { o: [a[0] + d[0] * l * 0.5 - d[1] * 0.125, a[1] + d[1] * l * 0.5 + d[0] * 0.125, u.z], d }; s.boxed(&mut m, 0.0, 1.5, 0.0, 2.2, 0.6, 0.96, u.accent, PAINT); s.boxed(&mut m, 0.0, 1.5, 0.96, 2.3, 0.7, 0.04, wood, WOOD); s.boxed(&mut m, 0.6, 1.46, 1.0, 0.3, 0.05, 0.26, DARK, GLOSS); let i = st.pick(stock::SPIRITS, &mut r); st.row(&mut f, &s, -0.6, 1.75, 1.0, i, [0.4, 0.4, 0.1], 3, 0.0, &mut r); f.stop(&s, 0.0, 1.5, 2.3, 0.7); }
    }
    for b in 0..3 { let s = h.at(0.0, 2.6 + b as f32 * 1.9, 1); if clear(u, &s, 1.2, 1.0) < 1.3 { continue; } s.boxed(&mut m, 0.0, 0.0, 0.0, 1.2, 0.7, 0.55, wood, WOOD); for y in [0.3f32, 0.02] { st.shelf(&mut f, &s, y, 0.55, [0.36, 0.26], stock::SPIRITS, 1.16, &mut r); } f.stop(&s, 0.0, 0.0, 1.2, 0.7); }
    f.room = m;
    f
}
