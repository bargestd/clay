//! What dirt, mud, rust and soot are laid out by on a vehicle (src/npc/wear.ts): one small square of four patterns, each told out evenly, so that a place is covered where its number is over
//! one less the share that is to be covered. Made once at load, in the worker that makes the vehicles; it runs on over its edges. Read at two sizes that do not divide each other, over a
//! body a few metres long: no repeat of it is ever on one car (CLAUDE.md, "No texture is ever seen repeating").
//! Red: cloudy patches, large and small together. Green: fine grain. Blue: splashes, drops and their tails. Alpha: runs down a side (the square's second way is down).

fn hash(x: u32, y: u32, s: u32) -> f32 {
    let mut h = x.wrapping_mul(0x9E37_79B1) ^ y.wrapping_mul(0x85EB_CA77) ^ s.wrapping_mul(0xC2B2_AE3D);
    h ^= h >> 16; h = h.wrapping_mul(0x7FEB_352D); h ^= h >> 15; h = h.wrapping_mul(0x846C_A68B); h ^= h >> 16;
    (h >> 8) as f32 / 16_777_216.0
}
/// smooth noise of `px` by `py` cells over the square, its edges meeting
fn noise(u: f32, v: f32, px: u32, py: u32, s: u32) -> f32 {
    let (x, y) = (u * px as f32, v * py as f32); let (i, j) = (x.floor(), y.floor()); let (f, g) = (x - i, y - j);
    let e = |t: f32| t * t * t * (t * (t * 6.0 - 15.0) + 10.0); let (a, b) = (e(f), e(g)); let at = |q: u32, r: u32| hash((i as u32 + q) % px, (j as u32 + r) % py, s);
    let m = |p: f32, q: f32, t: f32| p + (q - p) * t; m(m(at(0, 0), at(1, 0), a), m(at(0, 1), at(1, 1), a), b)
}
fn cloud(u: f32, v: f32, p: u32, n: u32, s: u32) -> f32 { let (mut a, mut w, mut t) = (0.0, 1.0, 0.0); for o in 0..n { a += noise(u, v, p << o, p << o, s + o) * w; t += w; w *= 0.58; } a / t }

/// each number becomes its rank among all: as many of every height
fn even(v: &[f32]) -> Vec<u8> {
    let mut o: Vec<u32> = (0..v.len() as u32).collect(); o.sort_unstable_by(|&a, &b| v[a as usize].total_cmp(&v[b as usize]));
    let mut r = vec![0u8; v.len()]; for (k, &i) in o.iter().enumerate() { r[i as usize] = (k * 256 / v.len()) as u8; } r
}

/// `n` by `n`, four bytes each
pub fn tile(n: usize) -> Vec<u8> {
    let of = |f: &dyn Fn(f32, f32) -> f32| -> Vec<u8> { even(&(0..n * n).map(|i| f((i % n) as f32 / n as f32, (i / n) as f32 / n as f32)).collect::<Vec<_>>()) };
    let r = of(&|u, v| { let w = (noise(u, v, 4, 4, 91) - 0.5) * 0.12; cloud((u + w).rem_euclid(1.0), (v - w).rem_euclid(1.0), 3, 6, 1) });
    let g = of(&|u, v| noise(u, v, 64, 64, 20) * 0.6 + noise(u, v, 128, 128, 21) * 0.4 + cloud(u, v, 16, 2, 22) * 0.5);
    // (each drop a round hill, now and then with a tail; the highest at a place counts)
    let mut drops = vec![0.0f32; n * n];
    for k in 0..900u32 {
        let (x, y, big) = (hash(k, 1, 5), hash(k, 2, 5), hash(k, 3, 5).powi(7)); let rad = 0.004 + 0.032 * big; let (dir, long) = (hash(k, 4, 5) * std::f32::consts::TAU, 1.0 + 2.2 * hash(k, 5, 5).powi(3)); let (c, s) = (dir.cos(), dir.sin());
        let reach = (rad * long * n as f32).ceil() as i32 + 1; let (cx, cy) = ((x * n as f32) as i32, (y * n as f32) as i32); let tall = 0.5 + 0.5 * hash(k, 6, 5);
        for dy in -reach..=reach { for dx in -reach..=reach {
            let (a, b) = (dx as f32 / n as f32, dy as f32 / n as f32); let (p, q) = ((a * c + b * s) / (rad * long), (-a * s + b * c) / rad); let d = p * p + q * q; if d >= 1.0 { continue; }
            let i = (cy + dy).rem_euclid(n as i32) as usize * n + (cx + dx).rem_euclid(n as i32) as usize; drops[i] = drops[i].max((1.0 - d).sqrt() * tall);
        } }
    }
    let b = of(&|u, v| drops[(v * n as f32) as usize * n + (u * n as f32) as usize] + 0.35 * cloud(u, v, 8, 4, 40));
    let a = of(&|u, v| { let w = (noise(u, v, 6, 6, 60) - 0.5) * 0.02; let x = (u + w).rem_euclid(1.0); noise(x, v, 40, 3, 61) * 0.6 + noise(x, v, 90, 5, 62) * 0.4 + 0.15 * cloud(u, v, 8, 2, 63) });
    (0..n * n).flat_map(|i| [r[i], g[i], b[i], a[i]]).collect()
}

#[cfg(test)]
mod tests {
    #[test]
    fn told_out_evenly_and_meeting() {
        let n = 128; let t = super::tile(n); assert_eq!(t.len(), n * n * 4);
        for c in 0..4 { let over = (0..n * n).filter(|i| t[i * 4 + c] >= 179).count() as f32 / (n * n) as f32; assert!((over - 0.3).abs() < 0.01, "{c} {over}"); }
        // (from the last column to the first no greater a step than between two others)
        for c in [0, 3] { let step = |a: usize, b: usize| (0..n).map(|y| (t[(y * n + a) * 4 + c] as f32 - t[(y * n + b) * 4 + c] as f32).abs()).sum::<f32>() / n as f32; assert!(step(n - 1, 0) < 2.0 * step(40, 41).max(step(80, 81)) + 4.0); }
    }
}
