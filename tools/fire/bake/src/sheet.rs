//! The books laid on two sheets (a layer each of one texture), with the burnt patch on the ground beside them: `firebake pack <folder> [--half]`.
//!   layer 0: the ball, 8 x 8 of 256.   layer 1: the puff, 8 x 8 of 128, top left; the flame, 8 x 8 of 128 x 192, right; the burnt patch, 1,024, under the puff.
use crate::sim::{hash, rnd};
fn read(p: &str) -> (usize, usize, Vec<u8>, usize) {
    let mut r = png::Decoder::new(std::io::BufReader::new(std::fs::File::open(p).unwrap_or_else(|e| panic!("{p}: {e}")))).read_info().unwrap();
    let mut b = vec![0; r.output_buffer_size().unwrap()]; let i = r.next_frame(&mut b).unwrap(); (i.width as usize, i.height as usize, b, i.color_type.samples())
}
/// `src` put at (x, y), made `w` x `h` (an average of what each place covers)
fn put(d: &mut [u8], dw: usize, s: &(usize, usize, Vec<u8>, usize), x: usize, y: usize, w: usize, h: usize) {
    let (sw, sh, b, ch) = s; for j in 0..h { for i in 0..w {
        let (x0, x1, y0, y1) = (i * sw / w, ((i + 1) * sw).div_ceil(w), j * sh / h, ((j + 1) * sh).div_ceil(h)); let mut a = [0u32; 4]; let mut n = 0;
        for v in y0..y1.min(*sh) { for u in x0..x1.min(*sw) { for c in 0..4 { a[c] += if c < *ch { b[(v * sw + u) * ch + c] as u32 } else { 255 }; } n += 1; } }
        for c in 0..4 { d[((y + j) * dw + x + i) * 4 + c] = ((a[c] + n / 2) / n.max(1)) as u8; }
    } }
}
fn save(p: &str, w: usize, h: usize, d: &[u8]) { let mut e = png::Encoder::new(std::io::BufWriter::new(std::fs::File::create(p).unwrap()), w as u32, h as u32); e.set_color(png::ColorType::Rgba); e.set_depth(png::BitDepth::Eight); e.set_compression(png::Compression::Fast); e.write_header().unwrap().write_image_data(d).unwrap(); }

/// smooth noise on a lattice, 0 .. 1; `wrap`: how many cells across before it comes round
fn noise(x: f32, y: f32, seed: u32, wrap: i32) -> f32 {
    let (fx, fy) = (x.floor(), y.floor()); let (tx, ty) = (x - fx, y - fy); let (sx, sy) = (tx * tx * (3.0 - 2.0 * tx), ty * ty * (3.0 - 2.0 * ty));
    let g = |i: i32, j: i32| { let i = if wrap > 0 { (fx as i32 + i).rem_euclid(wrap) } else { fx as i32 + i }; rnd(hash((i as u32).wrapping_mul(0x9e3779b1) ^ ((fy as i32 + j) as u32).wrapping_mul(0x85ebca77) ^ seed.wrapping_mul(0xc2b2ae3d))) };
    let l = |a: f32, b: f32, t: f32| a + (b - a) * t; l(l(g(0, 0), g(1, 0), sx), l(g(0, 1), g(1, 1), sx), sy)
}
fn fbm(x: f32, y: f32, seed: u32, oct: u32) -> f32 { let (mut a, mut f, mut s, mut n) = (0.0, 1.0, 0.5, 0.0); for o in 0..oct { a += s * noise(x * f, y * f, seed + o * 13, 0); n += s; f *= 2.03; s *= 0.52; } a / n }
fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }
/// what a burst and a fire leave on the ground, seen from over it: (ash, bare burnt middle, grit, how black)
fn burnt(n: usize) -> Vec<u8> {
    let mut d = vec![0u8; n * n * 4];
    for j in 0..n { for i in 0..n {
        let (x, y) = ((i as f32 + 0.5) / n as f32 * 2.0 - 1.0, (j as f32 + 0.5) / n as f32 * 2.0 - 1.0); let r = (x * x + y * y).sqrt(); let a = y.atan2(x) / std::f32::consts::TAU + 0.5;
        // (its outline wanders: nothing in it is round)
        let (wx, wy) = (fbm(x * 2.1 + 4.0, y * 2.1, 71, 4) - 0.5, fbm(x * 2.1, y * 2.1 + 8.0, 72, 4) - 0.5); let (px, py) = (x + 0.34 * wx, y + 0.34 * wy); let q = (px * px + py * py).sqrt();
        let lump = fbm(x * 2.3 + 9.0, y * 2.3, 21, 5); let grain = fbm(x * 26.0, y * 26.0, 33, 4); let fine = fbm(x * 9.0, y * 9.0 + 3.0, 34, 4); let speck = noise(x * 160.0, y * 160.0, 44, 0);
        // streaks thrown outwards: a feathering of very many fine ones, thick in some quarters and thin in others, gone soon after the edge
        let b = a + 0.012 * (fbm(x * 5.0, y * 5.0, 73, 3) - 0.5); let spoke = |n: i32, s: u32| noise(b * n as f32, 3.7 + r * 2.2, s, n);
        let quarter = smooth(0.34, 0.68, 0.6 * noise(a * 7.0, 1.3, 1, 7) + 0.4 * noise(a * 17.0, 5.1, 2, 17)); let thread = (0.45 * spoke(97, 4) + 0.55 * spoke(230, 5)).powf(1.6) * 1.5;
        let edge = 0.36 + 0.3 * (lump - 0.5); let body = (1.0 - smooth(edge * 0.55, edge * 1.35, q)).powf(0.8);
        let ray = (1.0 - smooth(edge * 0.8, edge * (1.35 + 0.95 * quarter), r)) * thread * (0.3 + 0.55 * quarter) * smooth(0.14, 0.3, r);
        let halo = 0.5 * (1.0 - smooth(0.18, 0.98, q + 0.3 * (lump - 0.5))).powf(1.3) * (0.35 + 1.1 * (fine - 0.25)).clamp(0.0, 1.0);
        let black = (body * (0.72 + 0.5 * (fine - 0.3)) * (0.8 + 0.4 * grain)).max(ray * (0.55 + 0.8 * grain)).max(halo * (0.7 + 0.6 * grain)) + 0.10 * (speck - 0.5) * body;
        // a few spots flung clear of it, drawn out along their way
        let drop = { let (u, v) = (a * 46.0, r * 9.0); let (iu, iv) = (u.floor(), v.floor()); let k = hash((iu as i32 as u32).wrapping_mul(7919) ^ (iv as i32 as u32).wrapping_mul(104729)); let (cx, cy) = (iu + 0.3 + 0.4 * rnd(k), iv + 0.3 + 0.4 * rnd(k ^ 77)); let wide = 0.12 * r * 6.2832 * 9.0 / 46.0; let (du, dv) = ((u - cx) * r * 6.2832 / 46.0 * 9.0, (v - cy) * (0.35 + 0.5 * rnd(k ^ 5))); let q = (du * du + dv * dv).sqrt() * (0.8 + 0.5 * grain); let size = (0.03 + 0.13 * rnd(k ^ 99).powi(3)).min(0.3 + wide); if rnd(k ^ 1234) < 0.2 { (1.0 - smooth(size * 0.5, size, q)) * (0.35 + 0.4 * rnd(k ^ 31)) } else { 0.0 } };
        let black = black.max(drop * smooth(0.3, 0.45, r) * (1.0 - smooth(0.55, 0.92, r))) * (1.0 - smooth(0.86, 0.99, r));
        let ash = smooth(0.52, 0.8, fbm(x * 7.0 + 3.0, y * 7.0, 55, 4)) * (1.0 - smooth(0.1, 0.55, q)) * (0.4 + 0.9 * grain);
        let oil = smooth(0.5, 0.66, fbm(x * 3.1, y * 3.1 + 5.0, 66, 4)) * (1.0 - smooth(0.15, 0.5, q));
        let by = |v: f32| (v.clamp(0.0, 1.0) * 255.0 + 0.5) as u8; let k = (j * n + i) * 4; d[k] = by(ash); d[k + 1] = by(oil); d[k + 2] = by(0.5 * grain + 0.5 * speck); d[k + 3] = by(black);
    } }
    d
}
pub fn pack(dir: &str, half: bool) {
    let z = if half { 2 } else { 1 }; let n = 2048 / z; let tag = if half { "_half" } else { "" }; let mark = (1024 / z, 1024 / z, burnt(1024 / z), 4);
    for s in ["a", "b"] {
        let mut d = vec![0u8; n * n * 4]; put(&mut d, n, &read(&format!("{dir}/ball_{s}.png")), 0, 0, n, n); d[n * n * 3..].fill(0); save(&format!("{dir}/sheet_{s}0{tag}.png"), n, n, &d); // (the ball is held at its 44th picture, wasm/accra-ground/src/blaze.rs HOLD: the last two rows are never drawn)
        let mut d = vec![0u8; n * n * 4]; put(&mut d, n, &read(&format!("{dir}/puff_{s}.png")), 0, 0, n / 2, n / 2); put(&mut d, n, &read(&format!("{dir}/flame_{s}.png")), n / 2, 0, n / 2, n * 3 / 4); put(&mut d, n, &mark, 0, n / 2, n / 2, n / 2); save(&format!("{dir}/sheet_{s}1{tag}.png"), n, n, &d);
    }
    if half { return; }
    let m = 512; let mut d = vec![128u8; m * m * 4]; put(&mut d, m, &read(&format!("{dir}/ball_v.png")), 0, 0, m, m); save(&format!("{dir}/sheet_v0.png"), m, m, &d);
    let mut d = vec![128u8; m * m * 4]; put(&mut d, m, &read(&format!("{dir}/puff_v.png")), 0, 0, m / 2, m / 2); put(&mut d, m, &read(&format!("{dir}/flame_v.png")), m / 2, 0, m / 2, m * 3 / 4); save(&format!("{dir}/sheet_v1.png"), m, m, &d);
    save(&format!("{dir}/burnt.png"), mark.0, mark.1, &mark.2);
}
