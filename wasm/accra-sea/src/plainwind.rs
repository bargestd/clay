//! The wind's short waves for the sea of Low and Medium (src/render/water/plainSurf.ts): one small picture of their slopes, which
//! the sheet's shader lays at two or three sizes. What it had before was 48 sine waves a tile, each a straight line of
//! rows as long as the tile, laid as tiles are: rows, and where two sizes crossed a weave like cloth (23 Dec 2026).
//!
//! This is made as the High sea's sheets are (windsea.rs, windsea.wgsl): waves of every length and of every heading round the
//! wind's, as steep at one length as at the next, the short ones more scattered than the long, added up by a Fourier transform;
//! then every place is pulled towards the crests, which makes them sharp and the troughs between them wide, as water has them.
//! It stands still: the shader moves it. Made once, for a wind along +x.
//!
//! Four bytes a place:
//!  r, g  the slope down the wind and across it, about a half (127.5): `SLOPE` times the mean slope at either end
//!  b     the wind's patches, a sixth of a tile across and a third of one long down the wind, about a half: where it takes hold of the
//!        water and where not
//!  a     the slope squared, 1 for `SQUARE` times its mean. Its own smaller pictures (mipmaps) hold the mean of the squares,
//!        and the slopes' the mean of the slopes: what lies between the two is what a pixel that far off no longer shows
use std::f32::consts::{PI, TAU};

/// the longest and the shortest waves, in waves a side (the shortest is four places long: finer, and the picture's own grid shows)
pub const LONG: f32 = 4.5;
pub const SHORT: f32 = 60.0;
/// the ends of the bytes, against the mean slope (its square's root), and against the mean square
pub const SLOPE: f32 = 3.0;
pub const SQUARE: f32 = 9.0;
/// how far the crests are pulled together: this much of what would fold them over, on the mean
const SHARP: f32 = 0.22;

fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }

/// numbers from 0 to 1, the same ones every time (mulberry32)
struct Rnd(u32);
impl Rnd {
    fn next(&mut self) -> f32 {
        self.0 = self.0.wrapping_add(0x6d2b_79f5);
        let mut t = (self.0 ^ (self.0 >> 15)).wrapping_mul(self.0 | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        ((t ^ (t >> 14)) >> 8) as f32 / 16_777_216.0
    }
    /// a wave's start: its height about 1, somewhere on its way. (Heights spread as a bell's, as a sea's are, gave one wave in
    /// thousands four times its share, and its rows were what the eye found first)
    fn start(&mut self) -> [f32; 2] {
        let (r, a) = (0.75 + 0.5 * self.next(), TAU * self.next());
        [r * a.cos(), r * a.sin()]
    }
}

type Pair = [f32; 2];
fn turn(a: Pair, b: Pair) -> Pair { [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]] }

/// waves into places, in place: the inverse Fourier transform of `n` numbers (n a power of two), unscaled
fn sum(a: &mut [Pair], w: &[Pair]) {
    let n = a.len();
    let bits = n.trailing_zeros();
    for i in 0..n { let j = i.reverse_bits() >> (usize::BITS - bits); if i < j { a.swap(i, j); } }
    let mut half = 1;
    while half < n {
        let step = n / (2 * half);
        for block in a.chunks_exact_mut(2 * half) {
            let (lo, hi) = block.split_at_mut(half);
            for (k, (p, q)) in lo.iter_mut().zip(hi).enumerate() {
                let t = turn(*q, w[k * step]);
                *q = [p[0] - t[0], p[1] - t[1]];
                *p = [p[0] + t[0], p[1] + t[1]];
            }
        }
        half *= 2;
    }
}
/// and of an n x n field of them: its rows, then its columns
fn field(a: &mut [Pair], n: usize, w: &[Pair]) {
    for row in a.chunks_exact_mut(n) { sum(row, w); }
    let mut col = vec![[0.0f32; 2]; n];
    for x in 0..n {
        for y in 0..n { col[y] = a[y * n + x]; }
        sum(&mut col, w);
        for y in 0..n { a[y * n + x] = col[y]; }
    }
}

/// the picture, `n` x `n` (n a power of two), four bytes a place, row after row
pub fn tile(n: usize) -> Vec<u8> {
    let n = n.max(16).next_power_of_two();
    let w: Vec<Pair> = (0..n / 2).map(|k| { let a = TAU * k as f32 / n as f32; [a.cos(), a.sin()] }).collect();
    let mut rnd = Rnd(9176);
    // ---- the waves. Two fields that are real go through the transform as one: the slopes; how far a place is pulled (down the wind,
    // across it); how much closer together that brings its neighbours along x and along y; and the shear, with the patches beside it
    let mut f: [Vec<Pair>; 4] = std::array::from_fn(|_| vec![[0.0; 2]; n * n]);
    let half = (n / 2) as i32;
    let (l0, l1) = (LONG.ln(), SHORT.min(n as f32 / 4.0).ln());
    let put = |f: &mut Vec<Pair>, kx: i32, ky: i32, a: Pair, b: Pair| {
        // (a wave and its other half, which makes the sum real; the second field a quarter turn on)
        let at = |x: i32, y: i32| y.rem_euclid(n as i32) as usize * n + x.rem_euclid(n as i32) as usize;
        let (p, q) = (at(kx, ky), at(-kx, -ky));
        f[p] = [f[p][0] + a[0] - b[1], f[p][1] + a[1] + b[0]];
        f[q] = [f[q][0] + a[0] + b[1], f[q][1] - a[1] + b[0]];
    };
    for ky in -half + 1..half {
        for kx in 0..half {
            if kx == 0 && ky <= 0 { continue; }
            // (every wave draws its numbers, there or not: a band moved leaves the rest as they were)
            let (g, p) = (rnd.start(), rnd.start());
            let (x, y) = (kx as f32, ky as f32);
            let k = (x * x + y * y).sqrt();
            let l = k.ln();
            if k < 9.0 {
                // the wind's patches: a sixth of a tile across, longer down the wind than across it (23 Dec 2026: they lay the other way)
                let r = ((x / 0.6) * (x / 0.6) + y * y).sqrt();
                let amp = smooth(0.5, 1.0, r) * (1.0 - smooth(4.0, 7.5, r)) / r.max(0.6).powf(0.8);
                put(&mut f[3], kx, ky, [0.0; 2], [amp * p[0], amp * p[1]]);
            }
            let band = smooth(l0 - 0.2, l0 + 0.2, l) * (1.0 - smooth(l1 - 0.2, l1 + 0.2, l));
            if band <= 0.0 { continue; }
            // round the wind: the long ones closer to it, the short ones all about; few against it
            let s = 8.0 - 6.0 * smooth(l0, l1, l);
            let away = y.atan2(x);
            for (flip, head) in [(1.0, away), (-1.0, away + PI)] {
                // (a wave and the same one coming the other way are one row of numbers here: both shares go in)
                let spread = ((0.5 * head).cos().abs().powf(2.0 * s) + 0.02) * (1.0 + PI * s).sqrt() * if head.cos() < 0.0 { 0.45 } else { 1.0 };
                let amp = (band * spread).sqrt() / (k * k);
                let g = if flip > 0.0 { g } else { p };
                let h = [amp * g[0], amp * g[1]];
                let (nx, ny) = (x / k, y / k);
                let ih = [-h[1], h[0]];
                let by = |v: Pair, m: f32| [v[0] * m, v[1] * m];
                put(&mut f[0], kx, ky, by(ih, x), by(ih, y));
                put(&mut f[1], kx, ky, by(ih, nx), by(ih, ny));
                put(&mut f[2], kx, ky, by(h, -x * nx), by(h, -y * ny));
                put(&mut f[3], kx, ky, by(h, -x * ny), [0.0; 2]);
            }
        }
    }
    for f in &mut f { field(f, n, &w); }
    let [slope, pull, close, shear] = &f;
    // ---- the crests: the water seen at a place comes from a little way off, where the pull has brought it here (windsea.wgsl settle)
    let m = (n * n) as f32;
    let fold = (close.iter().map(|c| (c[0] + c[1]) * (c[0] + c[1])).sum::<f32>() / m).sqrt().max(1e-12);
    let go = SHARP / fold;
    let tap = |a: &[Pair], x: f32, y: f32| {
        let (i, j) = (x.floor(), y.floor());
        let (u, v) = (x - i, y - j);
        let at = |x: i32, y: i32| a[y.rem_euclid(n as i32) as usize * n + x.rem_euclid(n as i32) as usize];
        let (i, j) = (i as i32, j as i32);
        let (a, b, c, d) = (at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
        [0, 1].map(|k| (a[k] + (b[k] - a[k]) * u) * (1.0 - v) + (c[k] + (d[k] - c[k]) * u) * v)
    };
    // (the waves are numbered by the tile, the places by the byte: a turn of the tile is n places and TAU of a wave's phase)
    let reach = go * n as f32 / TAU;
    let mut out = Vec::with_capacity(n * n);
    let mean = (slope.iter().map(|s| s[0] * s[0] + s[1] * s[1]).sum::<f32>() / m).sqrt().max(1e-12);
    for y in 0..n {
        for x in 0..n {
            let (hx, hy) = (x as f32, y as f32);
            let (mut px, mut py) = (hx, hy);
            for _ in 0..6 {
                let d = tap(pull, px, py);
                px += 0.8 * (hx - reach * d[0] - px);
                py += 0.8 * (hy - reach * d[1] - py);
            }
            let (s, c, h) = (tap(slope, px, py), tap(close, px, py), tap(shear, px, py));
            let (a, b, e) = (1.0 + go * c[0], 1.0 + go * c[1], go * h[0]);
            let j = (a * b - e * e).max(0.3) * mean;
            let (sx, sy) = ((b * s[0] - e * s[1]) / j, (a * s[1] - e * s[0]) / j);
            // (no slope runs away with it where a crest is about to fold)
            let k = 1.0 / (1.0 + 0.12 * (sx * sx + sy * sy)).sqrt();
            out.push([sx * k, sy * k, h[1]]);
        }
    }
    // ---- about a half: no lean over the whole tile, a mean square of 1, the patches 0.21 to either side of their middle
    let of = |c: usize| out.iter().map(|t| t[c]).sum::<f32>() / m;
    let mid = [of(0), of(1), of(2)];
    for t in &mut out { for c in 0..3 { t[c] -= mid[c]; } }
    let by = 1.0 / (out.iter().map(|t| t[0] * t[0] + t[1] * t[1]).sum::<f32>() / m).sqrt().max(1e-12);
    // (no patch far darker or lighter than the rest: the one black spot among them was found again in every piece laid that had it, 23 Dec 2026)
    let one = 1.0 / (out.iter().map(|t| t[2] * t[2]).sum::<f32>() / m).sqrt().max(1e-12);
    for t in &mut out { let v = t[2] * one; t[2] = v / (1.0 + 0.6 * v * v).sqrt(); }
    let mid = out.iter().map(|t| t[2]).sum::<f32>() / m;
    for t in &mut out { t[2] -= mid; }
    let wide = 1.0 / (out.iter().map(|t| t[2] * t[2]).sum::<f32>() / m).sqrt().max(1e-12);
    let byte = |v: f32| (v * 255.0 + 0.5).clamp(0.0, 255.0) as u8;
    out.iter().flat_map(|t| {
        let (x, y) = ((t[0] * by).clamp(-SLOPE, SLOPE), (t[1] * by).clamp(-SLOPE, SLOPE));
        [byte(0.5 + 0.5 * x / SLOPE), byte(0.5 + 0.5 * y / SLOPE), byte(0.5 + 0.21 * t[2] * wide), byte((x * x + y * y) / SQUARE)]
    }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    const N: usize = 256;
    fn at(t: &[u8], x: usize, y: usize, c: usize) -> f32 { t[((y % N) * N + x % N) * 4 + c] as f32 }

    #[test]
    fn its_edges_meet() {
        // over an edge the step from place to place is no greater than inside
        let t = tile(N);
        assert_eq!(t.len(), N * N * 4);
        for c in 0..4 {
            let step = |x: usize, across: bool| (0..N).map(|y| if across { at(&t, x + 1, y, c) - at(&t, x, y, c) } else { at(&t, y, x + 1, c) - at(&t, y, x, c) }).map(|d| d * d).sum::<f32>().sqrt();
            for across in [true, false] {
                let all: Vec<f32> = (0..N).map(|x| step(x, across)).collect();
                let mean = all.iter().sum::<f32>() / N as f32;
                // (two lines that do not belong together, half a tile apart: what an edge that did not meet would be)
                let apart = (0..N).map(|y| if across { at(&t, N - 1, y, c) - at(&t, N / 2, y, c) } else { at(&t, y, N - 1, c) - at(&t, y, N / 2, c) }).map(|d| d * d).sum::<f32>().sqrt();
                println!("channel {c}: {} over the edge, {mean} inside, {apart} apart", all[N - 1]);
                assert!(all[N - 1] < 1.75 * mean && apart > 1.75 * mean, "channel {c}: {} over the edge, {mean} inside, {apart} apart", all[N - 1]);
            }
        }
    }

    #[test]
    fn the_slopes_lie_about_a_half_and_their_squares_are_told_right() {
        let t = tile(N);
        let mean = |c: usize| t.chunks_exact(4).map(|p| p[c] as f64).sum::<f64>() / (N * N) as f64;
        assert!((mean(0) - 127.5).abs() < 0.6 && (mean(1) - 127.5).abs() < 0.6, "{} {}", mean(0), mean(1));
        assert!((mean(2) - 127.5).abs() < 2.0, "{}", mean(2));
        let s = |v: u8| (v as f64 / 255.0 - 0.5) * 2.0 * SLOPE as f64;
        let square = t.chunks_exact(4).map(|p| s(p[0]).powi(2) + s(p[1]).powi(2)).sum::<f64>() / (N * N) as f64;
        assert!((square - 1.0).abs() < 0.05, "mean square {square}");
        assert!((mean(3) / 255.0 * SQUARE as f64 - square).abs() < 0.05, "told {}", mean(3) / 255.0 * SQUARE as f64);
        // (down the wind they are steeper than across it, and neither is nothing)
        let (a, b) = (t.chunks_exact(4).map(|p| s(p[0]).powi(2)).sum::<f64>(), t.chunks_exact(4).map(|p| s(p[1]).powi(2)).sum::<f64>());
        assert!(a > b && b > 0.35 * a, "{a} {b}");
    }

    #[test]
    fn its_patches_lie_down_the_wind_and_none_stands_out() {
        let t = tile(N);
        let b: Vec<f64> = t.chunks_exact(4).map(|p| (p[2] as f64 - 127.5) / 255.0).collect();
        let square = b.iter().map(|v| v * v).sum::<f64>() / b.len() as f64;
        assert!((square.sqrt() - 0.21).abs() < 0.01, "{}", square.sqrt());
        // (the darkest and the lightest against the usual one: four times it, one of them was seen wherever it was laid)
        let far = b.iter().fold(0.0f64, |m, v| m.max(v.abs())) / square.sqrt();
        // how far on a place is still half like the one it began at
        let goes = |dx: usize, dy: usize| (1..N / 2).find(|d| (0..N * N).map(|i| b[i] * b[(i / N + d * dy) % N * N + (i + d * dx) % N]).sum::<f64>() < 0.5 * square * (N * N) as f64).unwrap_or(N);
        let (down, across) = (goes(1, 0), goes(0, 1));
        println!("a patch goes on for {down} places down the wind and {across} across it; the farthest out is {far} of the usual one");
        assert!(far < 2.0, "{far}");
        assert!(down as f64 > 1.3 * across as f64 && down < N / 6, "{down} down the wind, {across} across it");
    }

    /// how strong each length of wave is along the rows (or the columns), the mean of all of them
    fn power(t: &[u8], c: usize, rows: bool) -> Vec<f64> {
        let turn: Vec<(f64, f64)> = (0..N).map(|i| (i as f64 / N as f64 * std::f64::consts::TAU).sin_cos()).collect();
        (1..N / 2).map(|k| (0..N).map(|j| {
            let (mut re, mut im) = (0.0, 0.0);
            for i in 0..N { let v = if rows { at(t, i, j, c) } else { at(t, j, i, c) } as f64 - 127.5; let (s, o) = turn[(k * i) % N]; re += v * o; im += v * s; }
            re * re + im * im
        }).sum::<f64>()).collect()
    }
    #[test]
    fn no_length_stands_out_along_its_rows_or_columns() {
        let t = tile(N);
        for (c, rows) in [(0, true), (0, false), (1, true), (1, false)] {
            let p = power(&t, c, rows);
            for k in 6..58 {
                let round = (k - 5..=k + 5).filter(|i| *i != k).map(|i| p[i]).sum::<f64>() / 10.0;
                assert!(p[k] < 2.2 * round, "channel {c}, {} waves a tile: {} against {round}", k + 1, p[k]);
            }
        }
    }
    #[test]
    fn no_one_wave_is_seen_in_it() {
        // (of the old tile's 48 the strongest had a thirtieth of all there was, and its rows ran the whole width)
        let t = tile(N);
        let w: Vec<Pair> = (0..N / 2).map(|k| { let a = TAU * k as f32 / N as f32; [a.cos(), a.sin()] }).collect();
        let mut a: Vec<Pair> = t.chunks_exact(4).map(|p| [p[0] as f32 - 127.5, 0.0]).collect();
        field(&mut a, N, &w);
        let all: f32 = a.iter().map(|v| v[0] * v[0] + v[1] * v[1]).sum();
        let most = a.iter().map(|v| v[0] * v[0] + v[1] * v[1]).fold(0.0, f32::max);
        assert!(2.0 * most < 0.02 * all, "one wave has {} of it", 2.0 * most / all);
    }
}
