//! What the sea's foam and its white water are drawn with (src/render/gpuocean/froth.wgsl), as tiling plates with their smaller
//! copies, made once at load:
//!
//! - `bubbles`: the river's own plate (src/render/fountain/vendor/river/bubbles.ts, Kobina's fountain project), line for line:
//!   round bubbles packed as a raft packs, each with a number that says how full the foam must be for it to be afloat;
//! - `plates`: one picture in four layers: where foam lies (torn patches of every size, frayed down to its grain), the heaps white
//!   water tumbles in, and the splashes it throws up, a short film of each;
//! - `film`: water torn off a hull under way, for the boats' spray (src/render/shore/splash.ts, kind 8).
use crate::js;

/// the river's and the plates' random numbers (mulberry32, as there)
pub(crate) struct Rnd(pub(crate) i32);
impl Rnd {
    pub(crate) fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6d2b79f5);
        let s = self.0;
        let mut t = (s ^ ((s as u32) >> 15) as i32).wrapping_mul(1 | s);
        t = t.wrapping_add((t ^ ((t as u32) >> 7) as i32).wrapping_mul(61 | t)) ^ t;
        ((t ^ ((t as u32) >> 14) as i32) as u32) as f64 / 4294967296.0
    }
}

/// discs that do not touch, the large ones first, on a tile of side `n` that wraps
struct Pack { n: f64, cell: f64, gn: i32, at: Vec<[f64; 3]>, grid: Vec<Vec<u32>> }
impl Pack {
    fn new(n: f64, cell: f64) -> Pack {
        let gn = (n / cell).round() as i32;
        Pack { n, cell, gn, at: Vec::new(), grid: vec![Vec::new(); (gn * gn) as usize] }
    }
    #[inline]
    fn cells(&self, x: f64, y: f64, r: f64, mut f: impl FnMut(usize) -> bool) -> bool {
        let q = |v: f64| (v / self.cell).floor() as i32;
        for j in q(y - r)..=q(y + r) {
            for i in q(x - r)..=q(x + r) {
                if f((j.rem_euclid(self.gn) * self.gn + i.rem_euclid(self.gn)) as usize) { return true; }
            }
        }
        false
    }
    /// one more, if there is room for it with `gap` round it
    fn put(&mut self, x: f64, y: f64, r: f64, gap: f64) -> bool {
        let n = self.n;
        let wrap = |d: f64| d - n * js::round(d / n);
        let hit = self.cells(x, y, r + gap, |c| self.grid[c].iter().any(|&k| {
            let [cx, cy, cr] = self.at[k as usize];
            let (dx, dy, rr) = (wrap(x - cx), wrap(y - cy), r + cr + gap);
            dx * dx + dy * dy < rr * rr
        }));
        if hit { return false; }
        let id = self.at.len() as u32;
        self.at.push([x, y, r]);
        let mut mine = Vec::new();
        self.cells(x, y, r + gap, |c| { mine.push(c); false });
        for c in mine { self.grid[c].push(id); }
        true
    }
}

pub const BUBBLES: usize = 512;
/// RGBA8, the tile and its smaller copies one after another. RG the tilt of the bubble's dome there (0.5 flat), B its film (how
/// white: a large one is clear in its middle and bright at its rim, a small one a pale bead), A its number
pub fn bubbles() -> Vec<u8> {
    const N: usize = BUBBLES;
    const M: i32 = N as i32 - 1;
    let mut rnd = Rnd(0x2545f491);
    let mut p = Pack::new(N as f64, 16.0);
    for (r0, r1, count, tries) in [(24.0, 32.0, 4, 200), (14.0, 22.0, 22, 200), (8.0, 13.0, 110, 120), (4.5, 8.0, 520, 80), (2.6, 4.5, 2400, 40), (1.5, 2.6, 7000, 16)] {
        for _ in 0..count {
            for _ in 0..tries {
                let r = r0 + (r1 - r0) * rnd.next() * rnd.next();
                let x = rnd.next() * N as f64;
                let y = rnd.next() * N as f64;
                if p.put(x, y, r, 1.3) { break; }
            }
        }
    }
    let mut out = vec![0u8; N * N * 4];
    let mut near = vec![1e3f32; N * N];
    for o in out.chunks_exact_mut(4) { o.copy_from_slice(&[128, 128, 0, 255]); }
    for &[x, y, r] in &p.at {
        let reach = (r + 3.0).ceil() as i32;
        let late = (1.0 - (r - 1.5) / 7.0).clamp(0.0, 1.0);
        let num = js::round((0.02 + 0.58 * late + (0.6 - 0.22 * late) * rnd.next()) * 255.0) as u8;
        let dome = ((r - 3.0) / 5.0).clamp(0.0, 1.0);
        for j in y.floor() as i32 - reach..=y.floor() as i32 + reach + 1 {
            for i in x.floor() as i32 - reach..=x.floor() as i32 + reach + 1 {
                let (dx, dy) = (i as f64 + 0.5 - x, j as f64 + 0.5 - y);
                let d = js::hypot(dx, dy);
                let o = ((j & M) * N as i32 + (i & M)) as usize;
                if d - r < near[o] as f64 && d < r + 3.0 { near[o] = (d - r) as f32; out[o * 4 + 3] = num; }
                if d > r + 0.5 { continue; }
                let rho = (d / r).min(1.0);
                let cov = (r + 0.5 - d).min(1.0);
                let e = (rho - 0.86) / 0.11;
                let (rim, bead) = ((-(e * e)).exp(), 0.55 + 0.45 * rho * rho);
                let ring = 0.07 + 0.93 * rim;
                let film = cov * (bead + (ring - bead) * dome);
                let tilt = (rho * (1.0 + 0.35 * (1.0 - dome))).min(1.0);
                out[o * 4] = js::round(128.0 + 127.0 * (dx / d.max(1e-3)) * tilt * cov) as u8;
                out[o * 4 + 1] = js::round(128.0 + 127.0 * (dy / d.max(1e-3)) * tilt * cov) as u8;
                out[o * 4 + 2] = js::round(film.min(1.0) * 255.0) as u8;
            }
        }
    }
    with_mips(out, N)
}

/// a plate of bytes with every smaller copy of it behind it, each the mean of four
fn with_mips(mut out: Vec<u8>, n: usize) -> Vec<u8> {
    let (mut from, mut s) = (0usize, n);
    while s > 1 {
        let h = s / 2;
        let at = out.len();
        out.resize(at + h * h * 4, 0);
        let (big, small) = out.split_at_mut(at);
        let big = &big[from..];
        for y in 0..h {
            for x in 0..h {
                let a = (2 * y * s + 2 * x) * 4;
                for c in 0..4 {
                    let sum = big[a + c] as u32 + big[a + 4 + c] as u32 + big[a + s * 4 + c] as u32 + big[a + s * 4 + 4 + c] as u32;
                    small[(y * h + x) * 4 + c] = ((sum + 2) / 4) as u8;
                }
            }
        }
        from = at;
        s = h;
    }
    out
}

/// every value as the share of the plate that lies under it: 0 to 1, evenly spread
fn ranked(f: &[f32]) -> Vec<f32> {
    const B: usize = 8192;
    let (lo, hi) = f.iter().fold((f32::MAX, f32::MIN), |(a, b), &x| (a.min(x), b.max(x)));
    let k = (B - 1) as f32 / (hi - lo).max(1e-9);
    let mut n = vec![0u32; B + 1];
    for &x in f { n[((x - lo) * k) as usize + 1] += 1; }
    for i in 0..B { n[i + 1] += n[i]; }
    let s = 1.0 / f.len() as f32;
    f.iter().map(|&x| {
        let q = (x - lo) * k;
        let i = q as usize;
        let a = n[i] as f32;
        (a + (n[(i + 1).min(B)] as f32 - a) * (q - i as f32)) * s
    }).collect()
}

pub const MATS: usize = 1024;
/// the layers of that picture: the torn foam, the heaps, the splashes (two)
pub const LAYERS: usize = 4;
/// slopes are kept over this many to the side of a tile (froth.wgsl MAT_G)
const MAT_G: f32 = 153.6;

/// one size of noise laid over a whole plate that wraps: `px` by `py` cells to it
fn octave(f: &mut [f32], n: usize, px: i32, py: i32, amp: f32, seed: i32) {
    let at = |a: i32, b: i32| {
        let mut h = a.rem_euclid(px).wrapping_mul(374761393).wrapping_add(b.rem_euclid(py).wrapping_mul(668265263)).wrapping_add(seed.wrapping_mul(1442695041));
        h = (h ^ ((h as u32) >> 13) as i32).wrapping_mul(1274126177);
        ((h ^ ((h as u32) >> 16) as i32) as u32) as f32 / 4294967296.0 - 0.5
    };
    let s = |f: f32| f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    let along: Vec<(usize, f32)> = (0..n).map(|x| { let u = x as f32 / n as f32 * px as f32; (u as usize, s(u - u.floor())) }).collect();
    let mut row = vec![0f32; px as usize + 1];
    for y in 0..n {
        let v = y as f32 / n as f32 * py as f32;
        let (j, fy) = (v as i32, s(v - v.floor()));
        for (i, r) in row.iter_mut().enumerate() { let (a, b) = (at(i as i32, j), at(i as i32, j + 1)); *r = (a + (b - a) * fy) * amp; }
        for (o, &(i, fx)) in f[y * n..(y + 1) * n].iter_mut().zip(&along) { *o += row[i] + (row[i + 1] - row[i]) * fx; }
    }
}
/// noise over a whole plate: `amps` its sizes, each half of the last
fn sizes(n: usize, px: i32, py: i32, amps: &[f32], seed: i32) -> Vec<f32> {
    let mut f = vec![0f32; n * n];
    for (o, a) in amps.iter().enumerate() { octave(&mut f, n, px << o, py << o, *a, seed + 17 * o as i32); }
    f
}
/// a plate read between its texels, wrapping
#[inline]
fn tap(f: &[f32], n: usize, x: f32, y: f32) -> f32 {
    let m = n as i32 - 1;
    let (i, j) = (x.floor(), y.floor());
    let (fx, fy) = (x - i, y - j);
    let at = |a: i32, b: i32| f[((b & m) * n as i32 + (a & m)) as usize];
    let (i, j) = (i as i32, j as i32);
    (at(i, j) * (1.0 - fx) + at(i + 1, j) * fx) * (1.0 - fy) + (at(i, j + 1) * (1.0 - fx) + at(i + 1, j + 1) * fx) * fy
}
/// the mean over a square `2 r + 1` texels wide, wrapping (each way in one walk)
fn blurred(f: &[f32], n: usize, r: usize) -> Vec<f32> {
    let m = n - 1;
    let k = 1.0 / (2 * r + 1) as f32;
    let mut a = vec![0f32; n * n];
    for y in 0..n {
        let row = &f[y * n..(y + 1) * n];
        let mut s: f32 = (0..=2 * r).map(|i| row[(i + n - r) & m]).sum();
        for x in 0..n { a[y * n + x] = s * k; s += row[(x + r + 1) & m] - row[(x + n - r) & m]; }
    }
    let mut out = vec![0f32; n * n];
    let mut s = vec![0f32; n];
    for i in 0..=2 * r { let y = (i + n - r) & m; for x in 0..n { s[x] += a[y * n + x]; } }
    for y in 0..n {
        let (on, off) = ((y + r + 1) & m, (y + n - r) & m);
        for x in 0..n { out[y * n + x] = s[x] * k; s[x] += a[on * n + x] - a[off * n + x]; }
    }
    out
}
/// a plate of a height (0 to 1), its slope and a fourth number, as bytes
fn heights(out: &mut Vec<u8>, f: &[f32], even: &[f32], more: &[f32]) {
    const N: usize = MATS;
    let m = N as i32 - 1;
    let per = N as f32 / MAT_G;
    let byte = |x: f32| (x.clamp(0.0, 1.0) * 255.0 + 0.5) as u8;
    let mut o = vec![0u8; N * N * 4];
    for y in 0..N {
        for x in 0..N {
            let at = |i: i32, j: i32| even[(((y as i32 + j) & m) * N as i32 + ((x as i32 + i) & m)) as usize];
            let gx = (at(1, 0) - at(-1, 0) + 0.5 * (at(1, 1) - at(-1, 1) + at(1, -1) - at(-1, -1))) / 4.0;
            let gy = (at(0, 1) - at(0, -1) + 0.5 * (at(1, 1) - at(1, -1) + at(-1, 1) - at(-1, -1))) / 4.0;
            let k = y * N + x;
            o[k * 4..k * 4 + 4].copy_from_slice(&[byte(f[k]), byte(0.5 + gx * per), byte(0.5 + gy * per), byte(more[k])]);
        }
    }
    out.extend(with_mips(o, N));
}

/// Where foam lies. R how late a place loses its foam (evenly spread, so foam that lies where R > 1 - c covers c of the water), GB
/// the slope of that, A a slow noise, evenly spread. Broken water leaves its foam in rafts, drawn out one way (x), torn at their
/// edges into flecks and riddled with pinholes a finger or a hand wide
fn torn(out: &mut Vec<u8>) {
    const N: usize = MATS;
    let f = sizes(N, 3, 5, &[1.0, 0.72, 0.52, 0.36, 0.22, 0.12], 11);
    // (the flecks and the pinholes: as long as they are wide)
    let speck = sizes(N, 56, 64, &[1.0, 0.9, 0.7], 901);
    // (threads: where a second noise is near its middle)
    let g = sizes(N, 4, 7, &[1.0, 0.55, 0.3, 0.17, 0.1], 211);
    let (wx, wy) = (sizes(N, 4, 4, &[1.0, 0.5, 0.25, 0.13], 401), sizes(N, 4, 4, &[1.0, 0.5, 0.25, 0.13], 503));
    let k = 0.085 * N as f32;
    let mut h = vec![0f32; N * N];
    for y in 0..N {
        for x in 0..N {
            let o = y * N + x;
            let (px, py) = (x as f32 + k * wx[o], y as f32 + k * 0.6 * wy[o]);
            let thread = (-(tap(&g, N, px, py) / 0.11).powi(2)).exp();
            h[o] = tap(&f, N, px, py) + 0.3 * thread + 0.55 * speck[o];
        }
    }
    let h = ranked(&h);
    let slow = ranked(&sizes(N, 4, 4, &[1.0, 0.55, 0.3, 0.17, 0.09], 151));
    // (its slope without the grain: that is no relief of the raft's)
    heights(out, &h, &blurred(&h, N, 2), &slow);
}

/// The heaps white water tumbles in: round on round, each size on the back of the last, with a crease wherever two meet. R how high,
/// GB its slope, A how much of the sky gets down to it
fn heaped(out: &mut Vec<u8>) {
    const N: usize = MATS;
    // one size of them: a round top in every cell, the highest that reaches a place
    let rounds = |cells: i32, seed: i32| -> Vec<f32> {
        let rnd = |a: i32, b: i32, k: i32| {
            let mut h = a.rem_euclid(cells).wrapping_mul(374761393).wrapping_add(b.rem_euclid(cells).wrapping_mul(668265263)).wrapping_add((seed * 7 + k).wrapping_mul(1442695041));
            h = (h ^ ((h as u32) >> 13) as i32).wrapping_mul(1274126177);
            ((h ^ ((h as u32) >> 16) as i32) as u32) as f32 / 4294967296.0
        };
        let c = N as f32 / cells as f32;
        let mut h = vec![0f32; N * N];
        for j in 0..cells {
            for i in 0..cells {
                let (x, y) = ((i as f32 + rnd(i, j, 0)) * c, (j as f32 + rnd(i, j, 1)) * c);
                let r = c * (0.62 + 0.75 * rnd(i, j, 2) * rnd(i, j, 3));
                let up = 0.55 + 0.45 * rnd(i, j, 4);
                let e = r.ceil() as i32;
                for v in y as i32 - e..=y as i32 + e {
                    for u in x as i32 - e..=x as i32 + e {
                        let (dx, dy) = ((u as f32 + 0.5 - x) / r, (v as f32 + 0.5 - y) / r);
                        let q = 1.0 - dx * dx - dy * dy;
                        if q <= 0.0 { continue; }
                        let o = ((v & (N as i32 - 1)) * N as i32 + (u & (N as i32 - 1))) as usize;
                        let z = up * q.sqrt();
                        if z > h[o] { h[o] = z; }
                    }
                }
            }
        }
        h
    };
    let mut h = vec![0f32; N * N];
    {
        // (let go of before the next seven planes are made: four megabytes each, and a module's memory never shrinks)
        let (a, b, c, d) = (rounds(5, 1), rounds(12, 2), rounds(29, 3), rounds(67, 4));
        let (wx, wy) = (sizes(N, 6, 6, &[1.0, 0.6, 0.36, 0.2], 71), sizes(N, 6, 6, &[1.0, 0.6, 0.36, 0.2], 83));
        let grain = sizes(N, 128, 128, &[1.0, 0.8], 97);
        for y in 0..N {
            for x in 0..N {
                let o = y * N + x;
                let (u, v) = (wx[o], wy[o]);
                let at = |f: &[f32], k: f32| tap(f, N, x as f32 + k * u, y as f32 + k * v);
                h[o] = 0.52 * at(&a, 74.0) + 0.26 * at(&b, 40.0) + 0.13 * at(&c, 16.0) + 0.045 * at(&d, 7.0) + 0.015 * grain[o];
            }
        }
    }
    // (water, not stone: no crease of it is a cut)
    let mut h = blurred(&h, N, 2);
    let (lo, hi) = h.iter().fold((f32::MAX, f32::MIN), |(a, b), &x| (a.min(x), b.max(x)));
    for q in &mut h { *q = (*q - lo) / (hi - lo); }
    // ---- the sky a place is kept from by what stands round it, near and farther off
    let round: [Vec<f32>; 4] = [blurred(&h, N, 4), blurred(&h, N, 12), blurred(&h, N, 34), blurred(&h, N, 90)];
    let open: Vec<f32> = (0..N * N).map(|o| {
        let under: f32 = round.iter().zip([0.6, 1.0, 1.3, 1.1]).map(|(r, k)| (r[o] - h[o]).max(-0.06) * k).sum();
        (0.78 - 1.1 * under).clamp(0.0, 1.0)
    }).collect();
    heights(out, &h, &blurred(&h, N, 1), &open);
}

/// a splash's film: frames, splashes, the side of a cell (texels), how much of a splash it shows across and up (its highest drop
/// rises 1) and where the water stands in it
pub const FRAMES: usize = 8;
pub const SPLASHES: usize = 4;
const CELL: usize = 256;
const SEEN: f32 = 1.24;
const FOOT: f32 = 0.06;
/// Water thrown up, two splashes a layer, a row of four frames after another: jets that leave together, each a few threads of
/// drops that wander off it as they fly, faster at their tips, so they draw out, thin and part; loose drops off the jets in
/// bursts; and the thick white water they stand in, higher under a jet than between two. Every piece flies as a thrown stone
/// does and is drawn out over the sixtieth of a second an eye takes to see it. R how much it hides, GB which way it leans, A how
/// thick it is
fn splashed(out: &mut Vec<u8>) {
    const N: usize = MATS;
    const G: f32 = 9.81;
    const BLUR: f32 = 0.016;
    let top = (2.0 * G).sqrt();
    let life = 2.0 * top / G;
    let mut rnd = Rnd(0x51a7e2b9);
    // where from, how fast, how large, how solid, whether it is of the thick water
    struct Bit { x: f32, vx: f32, vy: f32, r: f32, a: f32, thick: bool }
    struct Jet { x: f32, vy: f32, vx: f32, w: f32, bow: f32 }
    for _ in 0..SPLASHES / 2 {
        let mut layer = vec![[0f32; 4]; N * N];
        for one in 0..2 {
            let mut r = || rnd.next() as f32;
            let mut bits: Vec<Bit> = Vec::with_capacity(6500);
            let n = 9 + (r() * 6.0) as usize;
            let mut jets: Vec<Jet> = (0..n).map(|k| {
                let x = ((k as f32 + r()) / n as f32 - 0.5) * 0.60;
                let high = (0.12 + 0.88 * r() * r().sqrt()) * (1.0 - 1.3 * x * x);
                Jet { x, vy: high, vx: x + (r() - 0.5) * 0.8, w: 0.4 + 0.6 * r(), bow: (r() - 0.5) * 0.6 }
            }).collect();
            // (the highest rises 1)
            let most = jets.iter().fold(0.0, |m: f32, j| m.max(j.vy));
            for j in &mut jets { j.vy = top * (0.97 * j.vy / most).sqrt(); }
            // (a number near 0 mostly, seldom past 1.7 either way)
            macro_rules! about { () => { (r() + r() + r() + r() - 2.0) * 0.866 } }
            // the thick water
            for _ in 0..2600 {
                if r() < 0.6 {
                    let j = &jets[(r() * n as f32) as usize];
                    let v = 0.05 + 0.62 * r().powf(1.6);
                    let q = r();
                    bits.push(Bit { x: j.x + about!() * 0.045, vx: j.vx * v * 0.8 + about!() * 0.16, vy: j.vy * v, r: 0.0035 + 0.014 * q * q * r(), a: 0.75, thick: true });
                } else {
                    let x = (r() + r() - 1.0) * 0.36;
                    let (p, q) = (r(), r());
                    bits.push(Bit { x, vx: x * 0.8 + about!() * 0.22, vy: top * (0.004 + 0.20 * p * p).sqrt(), r: 0.005 + 0.016 * q * q, a: 0.75, thick: true });
                }
            }
            // the threads
            for j in &jets {
                for th in 0..1 + (3.0 * j.w) as usize {
                    let (dx, dv, dvx) = (about!() * 0.012, if th > 0 { 1.0 - 0.25 * r() } else { 1.0 }, about!() * 0.10);
                    let (ph, wind) = (r() * 6.28, 9.0 + 14.0 * r());
                    let r0 = 0.0035 + 0.006 * r() * j.w;
                    for i in 0..70 {
                        let s = (i as f32 + r()) / 70.0;
                        let v = 0.35 + 0.65 * s;
                        bits.push(Bit { x: j.x + dx, vx: (j.vx + dvx) * v + j.bow * s * s + 0.05 * (ph + wind * s).sin() + about!() * 0.018, vy: j.vy * dv * v, r: r0 * (1.2 - 0.75 * s) * (0.55 + 0.9 * r()), a: 0.85, thick: false });
                    }
                }
            }
            // the loose drops, more of the small than of the large
            for _ in 0..1300 {
                let j = &jets[(r() * n as f32) as usize];
                let (q, z) = (r(), r());
                let v = j.vy * (0.35 + 0.72 * q.powf(0.7)) + about!() * 0.35;
                bits.push(Bit { x: j.x + about!() * 0.03, vx: j.vx + j.bow * q + about!() * 0.38, vy: v.min(top * 1.05), r: 0.0012 + 0.0062 * z.powi(5), a: 0.95, thick: false });
            }
            for frame in 0..FRAMES {
                let t = (frame as f32 + 0.6) / FRAMES as f32 * life;
                let old = t / life;
                let (cx, cy) = ((frame % 4) * CELL, (one * 2 + frame / 4) * CELL);
                let k = CELL as f32 / SEEN;
                for b in &bits {
                    let y = b.vy * t - 0.5 * G * t * t;
                    if y < -FOOT { continue; }
                    let (px, py) = ((b.x + b.vx * t + 0.5 * SEEN) * k, (y + FOOT) * k);
                    let rad = b.r * k * if b.thick { 1.0 + 0.5 * old } else { 1.0 - 0.35 * old };
                    // (half the way it goes while it is looked at)
                    let (hx, hy) = (b.vx * BLUR * 0.5 * k, (b.vy - G * t) * BLUR * 0.5 * k);
                    let hh = hx * hx + hy * hy;
                    // (what is smaller than a texel is thinner, not larger; what is drawn out is thinner too)
                    let (rr, thin) = if rad < 0.6 { (0.6, (rad / 0.6).powi(2)) } else { (rad, 1.0) };
                    let a = b.a * thin * ((1.35 * rr + 0.35) / (rr + 0.8 * hh.sqrt())).min(1.0) * if b.thick { 1.0 - 0.55 * old } else { 1.0 };
                    if a < 0.02 { continue; }
                    let (ex, ey) = ((rr + 1.0 + hx.abs()).ceil() as i32, (rr + 1.0 + hy.abs()).ceil() as i32);
                    // (nothing within two texels of a cell's edge: the next cell's smaller copies would see it)
                    let (u0, u1) = ((px as i32 - ex).max(3), (px as i32 + ex).min(CELL as i32 - 4));
                    let (v0, v1) = ((py as i32 - ey).max(1), (py as i32 + ey).min(CELL as i32 - 4));
                    for v in v0..=v1 {
                        for u in u0..=u1 {
                            let (dx, dy) = (u as f32 + 0.5 - px, v as f32 + 0.5 - py);
                            let on = ((dx * hx + dy * hy) / hh.max(1e-6)).clamp(-1.0, 1.0);
                            let (dx, dy) = (dx - on * hx, dy - on * hy);
                            let d = (dx * dx + dy * dy).sqrt();
                            let c = (rr + 0.5 - d).clamp(0.0, 1.0) * a;
                            if c <= 0.0 { continue; }
                            let q = &mut layer[(cy + v as usize) * N + cx + u as usize];
                            let deep = (1.0 - (d / rr).min(1.0).powi(2)).sqrt();
                            q[0] = 1.0 - (1.0 - q[0]) * (1.0 - c);
                            q[1] += (dx / rr - q[1]) * c * 0.6;
                            q[2] += (dy / rr - q[2]) * c * 0.6;
                            q[3] += deep * rr / k * c;
                        }
                    }
                }
            }
        }
        let byte = |x: f32| (x.clamp(0.0, 1.0) * 255.0 + 0.5) as u8;
        let o: Vec<u8> = layer.iter().flat_map(|q| [byte(q[0]), byte(0.5 + 0.5 * q[1]), byte(0.5 + 0.5 * q[2]), byte(1.0 - (-q[3] * 14.0).exp())]).collect();
        out.extend(with_mips(o, N));
    }
}

/// the side of the picture the boats' spray is drawn with (texels), and of one of its four pieces
pub const FILM: usize = 512;
const PIECE: usize = FILM / 2;
/// Water torn off a hull under way (splash.ts, kind 8), four pieces of it side by side, each flying up its picture: a thin sheet at its
/// foot with holes opening in it, held between threads that wander, thin and part into beads, and round them the drops they have
/// already gone to. As strings cut out of a photograph of foam it was a sheaf of brush strokes (24 Dec 2026). R how much it hides, GB
/// which way it leans (0.5: at the eye), A how long it lasts: 1 to the end of its flight, 0 gone at once. With its smaller copies
pub fn film() -> Vec<u8> {
    const N: usize = FILM;
    let mut rnd = Rnd(0x2f6e2b1d);
    let mut r = || rnd.next() as f32;
    let mut at = vec![[0f32; 4]; N * N];
    for piece in 0..4 {
        let (cx, cy) = ((piece % 2) * PIECE, piece / 2 * PIECE);
        // a soft round bit at x (-1 to 1 across), y (-1 its foot, 1 its tip), its size across and along (of half a piece), how much it
        // hides and how long it lasts
        let mut bit = |x: f32, y: f32, rx: f32, ry: f32, a: f32, last: f32, soft: f32| {
            let k = PIECE as f32 * 0.5;
            let (px, py) = ((x + 1.0) * k, (y + 1.0) * k);
            // (what is smaller than a texel is thinner, not larger)
            let (ax, ay) = ((rx * k).max(0.7), (ry * k).max(0.7));
            let a = a * (rx * k / ax).min(1.0) * (ry * k / ay).min(1.0);
            if a < 0.004 { return; }
            let (u0, u1) = (((px - ax - 1.0) as i32).max(2), ((px + ax + 1.0) as i32).min(PIECE as i32 - 3));
            let (v0, v1) = (((py - ay - 1.0) as i32).max(2), ((py + ay + 1.0) as i32).min(PIECE as i32 - 3));
            for v in v0..=v1 {
                for u in u0..=u1 {
                    let (dx, dy) = ((u as f32 + 0.5 - px) / ax, (v as f32 + 0.5 - py) / ay);
                    let d = (dx * dx + dy * dy).sqrt();
                    let edge = (0.5 + 0.7 / ax.min(ay) * 0.5).min(1.0);
                    let c = if soft > 0.5 { (1.0 - d * d).max(0.0).powi(2) } else { ((1.0 + 0.5 / ax.min(ay) - d) / (1.0 - edge * 0.6).max(0.05)).clamp(0.0, 1.0) } * a;
                    if c <= 0.0 { continue; }
                    let q = &mut at[(cy + v as usize) * N + cx + u as usize];
                    q[0] = 1.0 - (1.0 - q[0]) * (1.0 - c);
                    let w = c * if soft > 0.5 { 0.25 } else { 0.8 };
                    q[1] += (dx.clamp(-1.0, 1.0) - q[1]) * w;
                    q[2] += (dy.clamp(-1.0, 1.0) - q[2]) * w;
                    q[3] += (last - q[3]) * c.min(1.0);
                }
            }
        };
        // the threads: where from, which way they lean out, how thick; the first few carry the sheet
        // (few and short, and curled: long ones side by side were the hairs of a brush, Kobina, 24 Dec 2026)
        let n = 6 + (r() * 3.0) as usize;
        let threads: Vec<[f32; 8]> = (0..n).map(|k| {
            let x = ((k as f32 + 0.2 + 0.6 * r()) / n as f32 - 0.5) * 1.1;
            [x, x * 0.55 + (r() - 0.5) * 0.9, -0.45 + 0.75 * r(), r() * 6.28, 3.0 + 5.0 * r(), 0.009 + 0.024 * r() * r(), r(), 0.30 * r() * r()]
        }).collect();
        let way = |t: &[f32; 8], s: f32| {
            // (s 0 at its foot, 1 at its tip)
            let y = -0.92 + s * (0.92 + t[2]);
            (t[0] * 0.72 + t[1] * s + 0.15 * s * (t[3] + t[4] * s).sin() + 0.035 * (t[3] * 3.1 + t[4] * 2.7 * s).sin(), y)
        };
        // the haze about it all
        for _ in 0..70 {
            let t = threads[(r() * n as f32) as usize];
            let s = r();
            let (x, y) = way(&t, s);
            let w = 0.10 + 0.16 * r();
            bit(x + (r() - 0.5) * 0.3, y, w, w * 1.5, 0.05 + 0.05 * (1.0 - s), 0.35 + 0.3 * r(), 1.0);
        }
        // the sheet between them, torn wider the farther it has gone
        for k in 0..n - 1 {
            let (a, b) = (threads[k], threads[k + 1]);
            let far = 0.28 + 0.42 * r();
            for _ in 0..230 {
                let s = 0.02 + far * r() * r().sqrt();
                let f = r();
                // (its foot is torn too: ruled off, it stood on the water like a paling)
                let from = a[7] + (b[7] - a[7]) * f;
                if s < from { continue; }
                let ((x0, y0), (x1, y1)) = (way(&a, s), way(&b, s));
                // (holes: where two slow waves run against each other)
                let hole = ((x0 + (x1 - x0) * f) * 17.0 + a[3]).sin() * ((y0 + (y1 - y0) * f) * 11.0 + b[3]).sin();
                if hole > 0.55 - 1.1 * s / far { continue; }
                let w = 0.018 + 0.040 * r();
                bit(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, w, w * (1.0 + 0.6 * r()), 0.20 * (1.15 - s / far) * ((s - from) * 9.0).min(1.0), 0.15 + 0.5 * r() * (1.0 - s), 1.0);
            }
        }
        for t in &threads {
            // a thread: beads closer than their own length at its foot, parted at its tip
            let m = 90;
            let gap = 5.0 + 9.0 * t[6];
            for i in 0..m {
                let s = (i as f32 + r()) / m as f32;
                if s < t[7] * 0.7 { continue; }
                let (x, y) = way(t, s);
                let thick = 0.5 + 0.5 * (t[3] * 7.0 + s * gap * 6.28).sin();
                let on = 0.55 + 0.6 * thick - 0.95 * s;
                if on < 0.12 { continue; }
                let w = t[5] * (1.25 - 0.8 * s) * (0.55 + 0.7 * thick);
                bit(x + (r() - 0.5) * 0.012, y, w, w * (1.0 + 0.3 * r()), (0.9 * on).min(0.95) * ((s - t[7] * 0.7) * 14.0 + 0.1).min(1.0), 0.45 + 0.55 * thick * (0.5 + 0.5 * r()), 0.0);
            }
        }
        // the drops, many small and a few large, thrown wide of the threads and past their tips
        // (round, as drops are, and in clusters: one breaks out of the other)
        let knots: Vec<[f32; 3]> = (0..34).map(|_| {
            let up = r().powf(0.85);
            [(r() + r() - 1.0) * (0.42 + 0.40 * up), -0.88 + 1.66 * up, 0.05 + 0.16 * r()]
        }).collect();
        for _ in 0..1150 {
            let k = knots[(r() * knots.len() as f32) as usize];
            let (dx, dy) = (r() + r() - 1.0, r() + r() - 1.0);
            let w = 0.0040 + 0.026 * r().powi(9);
            bit(k[0] + dx * k[2], k[1] + dy * k[2], w, w * (1.0 + 0.15 * r()), 0.92, 0.55 + 0.45 * r(), 0.0);
        }
    }
    let byte = |x: f32| (x.clamp(0.0, 1.0) * 255.0 + 0.5) as u8;
    let o: Vec<u8> = at.iter().flat_map(|q| [byte(q[0]), byte(0.5 + 0.5 * q[1]), byte(0.5 + 0.5 * q[2]), byte(q[3])]).collect();
    with_mips(o, N)
}

/// the four layers, RGBA8, each with its smaller copies
pub fn plates() -> Vec<u8> {
    let mut out = Vec::with_capacity(LAYERS * MATS * MATS * 4 * 4 / 3 + 64);
    torn(&mut out);
    heaped(&mut out);
    splashed(&mut out);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn size(n: usize) -> usize { let (mut s, mut t) = (n, 0); while s > 0 { t += s * s; s /= 2; } t }

    /// writes the plates where ACCRA_PLATES says, to be looked at
    #[test]
    #[ignore]
    fn show() { if let Ok(at) = std::env::var("ACCRA_PLATES") { std::fs::write(at, plates()).unwrap(); } }

    #[test]
    fn plates_are_whole() {
        assert_eq!(bubbles().len(), size(BUBBLES) * 4);
        let m = plates();
        assert_eq!(m.len(), size(MATS) * 4 * LAYERS);
        // foam where R > 1 - c covers c of the plate
        for c in [0.1, 0.35, 0.7] {
            let n = m[..MATS * MATS * 4].chunks_exact(4).filter(|t| t[0] as f32 / 255.0 > 1.0 - c).count() as f32 / (MATS * MATS) as f32;
            assert!((n - c).abs() < 0.01, "{c}: {n}");
        }
    }
}
