//! The short waves the wind raises, six metres long down to a hand's breadth: the spectrum that src/render/gpuocean/windsea.wgsl
//! sets moving each frame (an ocean's waves summed by a fast Fourier transform: Tessendorf, "Simulating ocean water", 2001).
//! gpuocean's own layers are long-crested, one length each, and ended at a metre and a half; under them there was nothing down to
//! its ripples, and the surface close by was smooth humps with fine wrinkles on them (23 Dec 2026). Here is what lay between: waves
//! of every length and of every heading round the wind's, the short ones more scattered than the long.
//!
//! Three sheets, each a tile of its own size that lies its own way, with an octave or two of lengths in it, so that no two repeat
//! together. Made once at load, for a wind along x; the shader turns it into the wind there is.
use crate::froth::Rnd;

/// waves a side of a sheet (windsea.wgsl N), and how many sheets there are
pub const N: usize = 256;
pub const SHEETS: usize = 3;
/// a sheet: its side (m), how its tile lies against the wind (radians), its longest and its shortest waves (m)
pub const SHEET: [[f64; 4]; SHEETS] = [[53.0, 0.21, 5.8, 1.5], [15.1, 1.13, 1.5, 0.38], [4.3, -0.74, 0.38, 0.055]];

fn smooth(a: f64, b: f64, x: f64) -> f64 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }

/// each wave's start, as (re, im): `N` x `N` a sheet, the waves' numbers in the transform's own order (0 up, then the negative
/// ones). Scaled so that a sheet's slopes come to a mean square of 1
pub fn start() -> Vec<f32> { (0..SHEETS).flat_map(sheet).collect() }
/// one sheet's
fn sheet(c: usize) -> Vec<f32> {
    let mut out = Vec::with_capacity(N * N * 2);
    {
        let [side, lies, long, short] = SHEET[c];
        let mut rnd = Rnd(9176 + 7919 * c as i32);
        let (k0, k1) = ((std::f64::consts::TAU / long).ln(), (std::f64::consts::TAU / short).ln());
        let mut all = 0.0f64;
        for y in 0..N {
            for x in 0..N {
                // (two numbers spread as a bell: every place draws, whether it has a wave or not, so that a band moved leaves the rest)
                let (u, v) = (rnd.next().max(1e-12), rnd.next());
                let of = |i: usize| if i >= N / 2 { i as f64 - N as f64 } else { i as f64 } * std::f64::consts::TAU / side;
                let (kx, ky) = (of(x), of(y));
                let k = (kx * kx + ky * ky).sqrt();
                let mut amp = 0.0;
                if k > 0.0 && x != N / 2 && y != N / 2 {
                    let l = k.ln();
                    let band = smooth(k0 - 0.22, k0 + 0.22, l) * (1.0 - smooth(k1 - 0.22, k1 + 0.22, l));
                    // round the wind: the long ones close to it, the short ones all about; hardly any against it
                    // (closer still, all the light lay in long threads along the crests)
                    let s = 0.7 + 2.3 * smooth((std::f64::consts::TAU / 0.25).ln(), (std::f64::consts::TAU / 5.0).ln(), l);
                    let away = ky.atan2(kx) + lies;
                    let spread = ((0.5 * away).cos().abs().powf(2.0 * s) + 0.02) * (1.0 + std::f64::consts::PI * s).sqrt()
                        * if away.cos() < 0.0 { 0.45 } else { 1.0 };
                    // (as steep at every length: heights fall off as the fourth power of the wave's number, a field's worth each)
                    amp = (band * spread).sqrt() / (k * k);
                }
                if amp == 0.0 { out.extend([0.0, 0.0]); continue; }
                let (r, a) = ((-2.0 * u.ln()).sqrt(), std::f64::consts::TAU * v);
                let (re, im) = (amp * r * a.cos(), amp * r * a.sin());
                all += 2.0 * k * k * (re * re + im * im);
                out.push(re as f32);
                out.push(im as f32);
            }
        }
        let by = (1.0 / all.max(1e-30)).sqrt() as f32;
        for v in &mut out { *v *= by; }
    }
    out
}

/// seconds after which every wave is where it was (windsea.wgsl PERIOD)
const PERIOD: f64 = 240.0;
/// waves a side of the first sheet as they are summed here: down to 1.7 m long, and what is shorter a hull does not feel
const M: usize = 64;
/// how far the first sheet's water goes round against its height (windsea.ts SHARE)
const REACH: f64 = 1.25;

/// The first sheet's heights on this side, for what floats: the same waves at the same moment as the shader has them (windsea.wgsl
/// waveAt and settle). (Until 23 Dec 2026 what floats knew only gpuocean's own long waves: a canoe lay still among the waves one saw,
/// and they ran under her keel)
pub struct Heights {
    /// each wave there is, its mirror left out: its place in the transform and its mirror's, its start and its mirror's, how often it goes
    /// round in PERIOD, and which way it runs
    waves: Vec<(u16, u16, [f32; 4], f32, [f32; 2])>,
    /// the height and the way of the water along the sheet's x (a real sum each, through one complex one), and its way along z
    field: [Vec<[f32; 2]>; 2],
    line: [[f32; 2]; M],
    turn: [[f32; 2]; M],
    /// how it lies, as the shader has it (windsea.ts state): cos and sin of its turn, one over its side, how steep, how long its waves are
    /// against their own lengths, the clock
    at: [f64; 6],
}

impl Heights {
    pub fn new() -> Self {
        let (all, side) = (sheet(0), SHEET[0][0]);
        let get = |x: usize, y: usize| { let o = (y * N + x) * 2; [all[o], all[o + 1]] };
        let half = M as i64 / 2;
        let mut waves = Vec::new();
        for ky in 0..half {
            for kx in (1 - half)..half {
                // (half of them: the other half are their mirrors)
                if ky == 0 && kx <= 0 { continue; }
                let of = |k: i64, n: usize| k.rem_euclid(n as i64) as usize;
                let (p, q) = (get(of(kx, N), of(ky, N)), get(of(-kx, N), of(-ky, N)));
                if p == [0.0; 2] && q == [0.0; 2] { continue; }
                let k = ((kx * kx + ky * ky) as f64).sqrt() * std::f64::consts::TAU / side;
                let turns = ((9.81 * k + 7.4e-5 * k * k * k).sqrt() * PERIOD / std::f64::consts::TAU).round();
                let n = ((kx * kx + ky * ky) as f64).sqrt();
                waves.push(((of(ky, M) * M + of(kx, M)) as u16, (of(-ky, M) * M + of(-kx, M)) as u16, [p[0], p[1], q[0], q[1]], turns as f32, [(kx as f64 / n) as f32, (ky as f64 / n) as f32]));
            }
        }
        let turn = std::array::from_fn(|i| { let (s, c) = (std::f64::consts::TAU * i as f64 / M as f64).sin_cos(); [c as f32, s as f32] });
        Heights { waves, field: [vec![[0.0; 2]; M * M], vec![[0.0; 2]; M * M]], line: [[0.0; 2]; M], turn, at: [0.0; 6] }
    }
    /// the sheet as it is at that moment. `at`: see there
    pub fn set(&mut self, at: [f64; 6]) {
        if at == self.at { return; }
        self.at = at;
        if at[3] <= 0.0 { return; }
        for f in &mut self.field { f.fill([0.0; 2]); }
        let (rough, round) = (at[3] as f32, at[5] / PERIOD);
        for &(a, b, [px, py, qx, qy], turns, [nx, nz]) in &self.waves {
            let (s, c) = ((turns as f64 * round).fract() as f32 * std::f32::consts::TAU).sin_cos();
            let (re, im) = (rough * (px * c + py * s + qx * c + qy * s), rough * (py * c - px * s + qx * s - qy * c));
            let (a, b) = (a as usize, b as usize);
            // (its way across is its height a quarter turn on: height + i across, in one)
            self.field[0][a] = [re * (1.0 - nx), im * (1.0 - nx)];
            self.field[0][b] = [re * (1.0 + nx), -im * (1.0 + nx)];
            self.field[1][a] = [-nz * im, nz * re];
            self.field[1][b] = [-nz * im, -nz * re];
        }
        for f in 0..2 {
            for y in 0..M { self.sum(f, y * M, 1); }
            for x in 0..M { self.sum(f, x, M); }
        }
    }
    /// the sum along a line of a field, in place
    fn sum(&mut self, f: usize, from: usize, step: usize) {
        let bits = M.trailing_zeros();
        for i in 0..M { self.line[((i as u32).reverse_bits() >> (32 - bits)) as usize] = self.field[f][from + i * step]; }
        let mut half = 1;
        while half < M {
            let every = M / (2 * half);
            for block in self.line.chunks_exact_mut(2 * half) {
                let (lo, hi) = block.split_at_mut(half);
                for (k, (a, b)) in lo.iter_mut().zip(hi).enumerate() {
                    let w = self.turn[k * every];
                    let t = [b[0] * w[0] - b[1] * w[1], b[0] * w[1] + b[1] * w[0]];
                    *b = [a[0] - t[0], a[1] - t[1]];
                    *a = [a[0] + t[0], a[1] + t[1]];
                }
            }
            half *= 2;
        }
        for i in 0..M { self.field[f][from + i * step] = self.line[i]; }
    }
    /// height, and the way across along x and z, at a place in the sheet (its own small one's texels)
    fn mixed(&self, px: f64, py: f64) -> [f64; 3] {
        let (x, y) = (px.floor(), py.floor());
        let (fx, fy) = (px - x, py - y);
        let (i, j) = (x as i64 as usize & (M - 1), y as i64 as usize & (M - 1));
        let (i1, j1) = ((i + 1) & (M - 1), (j + 1) & (M - 1));
        let mix = |f: usize, k: usize| {
            let at = |i: usize, j: usize| self.field[f][j * M + i][k] as f64;
            let (a, b) = (at(i, j) + (at(i1, j) - at(i, j)) * fx, at(i, j1) + (at(i1, j1) - at(i, j1)) * fx);
            a + (b - a) * fy
        };
        [mix(0, 0), mix(0, 1), mix(1, 0)]
    }
    /// how high it stands at a place in the world (x, z), m
    pub fn height(&self, x: f64, z: f64) -> f64 {
        let [c, s, by, rough, size, _] = self.at;
        if rough <= 0.0 { return 0.0; }
        // (the picture's texels have their middles half a texel on)
        let m = M as f64;
        let late = 0.5 * m / N as f64;
        let (u, v) = ((x * c + z * s) * by, (z * c - x * s) * by);
        let (hx, hy) = ((u - u.floor()) * m - late, (v - v.floor()) * m - late);
        // (which water has come to stand there: settle)
        let reach = REACH * m / SHEET[0][0];
        let (mut px, mut py) = (hx, hy);
        let mut now = self.mixed(px, py);
        for _ in 0..4 {
            px += (hx - reach * now[1] - px) * 0.85;
            py += (hy - reach * now[2] - py) * 0.85;
            now = self.mixed(px, py);
        }
        now[0] * size
    }
    /// the same as a mesh with cells `cell` m wide draws it (froth.wgsl windHigh): from a coarser copy of the picture the wider they are, and none of
    /// it past some 2 m. That copy's softness is taken as it is for a wave of 4.2 m, the middle of the sheet's
    pub fn height_in(&self, x: f64, z: f64, cell: f64) -> f64 {
        let l = (cell * self.at[2] * N as f64).max(1.0).log2() + 0.9;
        let left = 1.0 - smooth(2.4, 4.0, l);
        if left <= 0.0 { return 0.0; }
        let a = std::f64::consts::PI * l.exp2() / (self.at[2] * N as f64) / 4.2;
        self.height(x, z) * left * if l > 0.9 { (a.sin() / a).powi(2) } else { 1.0 }
    }
}

/// The strongest of the first sheet's waves, for the height at one place a frame: the water at the eye, which says what side of it the
/// eye is on and how near (lib.rs Sea::frame). Without them it was off by as much as the wind raises, and with the eye low over the sea
/// a crest that came up to it was cut open by the near plane: a hole with the bare bed in it (23 Dec 2026)
pub struct Crests {
    /// its number along the sheet's x and z, how often it goes round in PERIOD, its height at the start as (re, im) of the wave and of
    /// its mirror taken together (what the clock turns: cos's share, sin's share, for each of the two), the way it runs
    waves: Vec<([f32; 2], f32, [f32; 4], [f32; 2])>,
}
/// how many of them, out of some two thousand
const CRESTS: usize = 260;

impl Crests {
    pub fn new() -> Self {
        let (all, side) = (sheet(0), SHEET[0][0]);
        let half = M as i64 / 2;
        let of = |k: i64| k.rem_euclid(N as i64) as usize;
        let get = |x: i64, y: i64| { let o = (of(y) * N + of(x)) * 2; [all[o], all[o + 1]] };
        let mut waves = Vec::new();
        for ky in 0..half {
            for kx in (1 - half)..half {
                if ky == 0 && kx <= 0 { continue; }
                let (p, q) = (get(kx, ky), get(-kx, -ky));
                let strong = p[0] * p[0] + p[1] * p[1] + q[0] * q[0] + q[1] * q[1];
                if strong == 0.0 { continue; }
                let n = ((kx * kx + ky * ky) as f64).sqrt();
                let k = n * std::f64::consts::TAU / side;
                let turns = ((9.81 * k + 7.4e-5 * k * k * k).sqrt() * PERIOD / std::f64::consts::TAU).round();
                // (as `Heights::set` has them: re = (p.x + q.x) cos + (p.y + q.y) sin, im = (p.y - q.y) cos + (q.x - p.x) sin)
                waves.push((strong, ([kx as f32, ky as f32], turns as f32, [p[0] + q[0], p[1] + q[1], p[1] - q[1], q[0] - p[0]], [(kx as f64 / n) as f32, (ky as f64 / n) as f32])));
            }
        }
        waves.sort_by(|a, b| b.0.total_cmp(&a.0));
        waves.truncate(CRESTS);
        Crests { waves: waves.into_iter().map(|w| w.1).collect() }
    }
    /// the height at a place in the world (x, z), `at` as `Heights::set` has it
    pub fn height(&self, at: &[f64; 6], x: f64, z: f64) -> f64 {
        let [c, s, by, rough, size, clock] = *at;
        if rough <= 0.0 || self.waves.is_empty() { return 0.0; }
        let late = 0.5 / N as f64;
        let (u, v) = ((x * c + z * s) * by, (z * c - x * s) * by);
        let (hx, hy) = (u - u.floor() - late, v - v.floor() - late);
        let round = clock / PERIOD;
        let sum = |px: f64, py: f64| {
            let mut o = [0.0f32; 3];
            for &([kx, ky], turns, [a, b, d, e], [nx, nz]) in &self.waves {
                let (sn, cs) = ((turns as f64 * round).fract() as f32 * std::f32::consts::TAU).sin_cos();
                let (re, im) = (a * cs + b * sn, d * cs + e * sn);
                let (sn, cs) = (((kx as f64 * px + ky as f64 * py).fract()) as f32 * std::f32::consts::TAU).sin_cos();
                let on = re * sn + im * cs;
                o[0] += re * cs - im * sn;
                o[1] -= nx * on;
                o[2] -= nz * on;
            }
            o.map(|v| v as f64 * 2.0 * rough)
        };
        // (which water has come to stand there: twice is near enough for the eye)
        let reach = REACH / SHEET[0][0];
        let (mut px, mut py) = (hx, hy);
        let mut now = sum(px, py);
        for _ in 0..2 {
            px += (hx - reach * now[1] - px) * 0.9;
            py += (hy - reach * now[2] - py) * 0.9;
            now = sum(px, py);
        }
        now[0] * size
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// the strongest waves alone come to what all of them do, near enough to say how far the eye is from the water
    #[test]
    fn crests_are_near_enough() {
        let (mut h, c) = (Heights::new(), Crests::new());
        let (mut mean, mut far, mut most, mut all) = (0.0f64, 0.0f64, 0.0f64, 0.0f64);
        let n = 400;
        for g in 0..n {
            let at = [0.8, 0.6, 1.0 / SHEET[0][0], 0.21, 1.0, 3.0 + 0.61 * (g / 20) as f64];
            h.set(at);
            let (x, z) = (((g * 131) % 977) as f64 * 0.37 - 90.0, ((g * 59) % 613) as f64 * 0.53);
            let (a, b) = (h.height(x, z), c.height(&at, x, z));
            mean += (a - b).powi(2) / n as f64;
            all += a * a / n as f64;
            far = far.max((a - b).abs());
            most = most.max(a.abs());
        }
        println!("{} waves: heights of {:.3} m as a rule, {most:.3} at most; off by {:.3} as a rule, {far:.3} at most", c.waves.len(), all.sqrt(), mean.sqrt());
        // (what is asked of it is whether the eye is within a metre of the water: ocean.wgsl EYE_NEAR)
        assert!(mean.sqrt() < 0.05 && far < 0.16);
    }
    /// what floats feels is what is drawn: the fast sum against the waves one by one, at a moment
    #[test]
    fn heights_are_the_sum() {
        let mut h = Heights::new();
        let (side, t, rough) = (SHEET[0][0], 77.3, 0.21);
        h.set([1.0, 0.0, 1.0 / side, rough, 1.0, t]);
        let all = start();
        let half = M as i64 / 2;
        // the water that is at (px, py) when all is still: its height now, and how far it has gone along x and z
        let slow = |px: f64, py: f64| {
            let mut o = [0.0; 3];
            for ky in (1 - half)..half {
                for kx in (1 - half)..half {
                    let at = (ky.rem_euclid(N as i64) as usize * N + kx.rem_euclid(N as i64) as usize) * 2;
                    let (re, im) = (all[at] as f64, all[at + 1] as f64);
                    if re == 0.0 && im == 0.0 { continue; }
                    let (x, y) = (kx as f64 * std::f64::consts::TAU / side, ky as f64 * std::f64::consts::TAU / side);
                    let k = (x * x + y * y).sqrt();
                    let turns = ((9.81 * k + 7.4e-5 * k * k * k).sqrt() * PERIOD / std::f64::consts::TAU).round();
                    // (each wave and its mirror: twice the real part; its way across is a quarter turn on)
                    let (s, c) = (x * px + y * py - std::f64::consts::TAU * (turns * t / PERIOD).fract()).sin_cos();
                    let (up, on) = (2.0 * rough * (re * c - im * s), -2.0 * rough * (re * s + im * c));
                    o[0] += up; o[1] += on * x / k; o[2] += on * y / k;
                }
            }
            o
        };
        let off = 0.5 * side / N as f64;
        let (mut most, mut far, mut mean, mut sums) = (0.0f64, 0.0f64, 0.0f64, 0.0f64);
        for g in 0..60 {
            let (px, py) = (((g * 29) % 64) as f64 * 0.77, ((g * 17) % 64) as f64 * 0.71);
            let w = slow(px, py);
            // (that water stands at this place now, and it is the only one that does)
            let got = h.height(px + REACH * w[1] + off, py + REACH * w[2] + off);
            most = most.max(w[0].abs());
            far = far.max((w[0] - got).abs());
            mean += (w[0] - got).powi(2) / 60.0;
            // (and the sums themselves, at the small sheet's own places)
            let (i, j) = ((g * 29) % M, (g * 17) % M);
            let (m, w) = (h.mixed(i as f64, j as f64), slow(i as f64 * side / M as f64, j as f64 * side / M as f64));
            for k in 0..3 { sums = sums.max((m[k] - w[k]).abs()); }
        }
        println!("waves up to {most:.3} m; the sums at most {sums:.5} m apart; read between its places {:.3} m as a rule, at most {far:.3}", mean.sqrt());
        // (what is lost between them is the shortest, half as long as a hull is wide)
        assert!(most > 0.1 && sums < 1e-3 && mean.sqrt() < 0.03 && far < 0.08, "{most} {sums} {far} {mean}");
    }
    /// the slopes a sheet has at a moment (the shader's sum, the slow way, along one line of it): about 1 all told
    #[test]
    fn as_rough_as_said() {
        let s = start();
        assert_eq!(s.len(), N * N * 2 * SHEETS);
        for c in 0..SHEETS {
            let h = &s[c * N * N * 2..(c + 1) * N * N * 2];
            let side = SHEET[c][0];
            // (the waves with any height at all)
            let mut waves = Vec::new();
            for y in 0..N {
                for x in 0..N {
                    let (re, im) = (h[(y * N + x) * 2] as f64, h[(y * N + x) * 2 + 1] as f64);
                    if re != 0.0 || im != 0.0 {
                        let of = |i: usize| if i >= N / 2 { i as f64 - N as f64 } else { i as f64 } * std::f64::consts::TAU / side;
                        waves.push((of(x), of(y), re, im));
                    }
                }
            }
            assert!(waves.len() > 2000, "sheet {c}: {} waves", waves.len());
            let (mut sum, mut n) = (0.0, 0);
            for i in 0..160 {
                let (px, py) = (i as f64 * side * 0.61803 % side, i as f64 * side * 0.41421 % side);
                let (mut sx, mut sy) = (0.0, 0.0);
                for (kx, ky, re, im) in &waves {
                    // (2 Re(i k h e^ikx): the wave and its mirror)
                    let (sn, cs) = (kx * px + ky * py).sin_cos();
                    let d = -2.0 * (re * sn + im * cs);
                    sx += kx * d;
                    sy += ky * d;
                }
                sum += sx * sx + sy * sy;
                n += 1;
            }
            let mean = sum / n as f64;
            assert!((0.7..1.4).contains(&(mean / 1.0)), "sheet {c}: {mean}");
        }
    }
}
