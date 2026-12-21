//! The leaves' pictures, painted here: for each plant two shapes at five ages. Two images a layer: colour with cover,
//! and the slope of its surface, how much light comes through it, and its gloss. And the litter: a tile of packed leaves
//! stamped from those same pictures, dry and rotten, which is what a drift's inside shows.
use crate::math::*;
use crate::species::*;
pub const TW: usize = 128;
pub const TH: usize = 256;
pub const LAYERS: usize = NS * 2 * STAGES;
pub const LT: usize = if cfg!(feature = "game") { 512 } else { 1024 };
/// metres a side of the litter tile
pub const LT_M: f32 = 2.0;

fn rgb(h: u32) -> [f32; 3] { [(h >> 16 & 255) as f32 / 255.0, (h >> 8 & 255) as f32 / 255.0, (h & 255) as f32 / 255.0] }
fn mix3(a: [f32; 3], b: [f32; 3], t: f32) -> [f32; 3] { [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)] }

#[derive(Clone, Copy)]
struct Hit { d: f32, u: f32, #[allow(dead_code)] t: f32, vein: f32, id: f32 }
/// one blade: x across it and y along it in metres from its stalk's end, its length and width. d: metres inside (+)
fn blade(s: &Species, x: f32, y: f32, l: f32, w: f32, seed: f32) -> Hit {
    let t = y / l;
    let out = Hit { d: -1.0, u: 0.0, t, vein: 0.0, id: seed };
    if !(0.0..=1.0).contains(&t) { return out; }
    let hw = w * 0.5 * (1.0 - s.sickle - s.wave * 0.5);
    let p = s.peak; let k = s.point;
    let mut f = (t / p).max(1e-5).powf(p * k) * ((1.0 - t) / (1.0 - p)).max(1e-5).powf((1.0 - p) * k);
    if s.tooth > 0.0 { let z = t * 12.0 + 0.2; f *= 1.0 - s.tooth * (1.0 - (z - z.floor())) * ss(0.02, 0.15, t); }
    f *= 1.0 + s.wave * (t * 19.0 + seed * 7.0 + if x > 0.0 { 1.3 } else { 0.0 }).sin() * 0.6;
    let cx = x - s.sickle * w * ((t * 3.14159).sin() - 0.5) - 0.02 * w * (t * 5.0 + seed * 9.0).sin();
    let h = hw * f.max(0.0);
    let d = h - cx.abs();
    let u = if h > 1e-6 { cx / h } else { 0.0 };
    // the midrib, and the side veins bending up to the edge
    let mid = 1.0 - ss(0.0, 0.0016 + 0.03 * hw * (1.0 - t), cx.abs());
    let q = (t - 0.34 * (cx.abs() / l) * 1.6 - 0.05 * (cx.abs() / hw).powi(2)) * s.veins + if cx > 0.0 { 0.35 } else { 0.0 };
    let fq = (q - q.floor() - 0.5).abs();
    let side = (1.0 - ss(0.0, 0.10, fq)) * (1.0 - 0.5 * u.abs()) * ss(0.02, 0.08, t);
    Hit { d, u, t, vein: mid.max(side * 0.62), id: seed }
}
fn shape(sp: usize, var: usize, x: f32, y: f32) -> Hit {
    let s = &SPECIES[sp]; let (l, w) = s.size[var];
    let st = l * 0.085; // its stalk
    let stalk = |len: f32, th: f32| { let d = th - (x - 0.01 * l * (y / l * 6.0).sin()).abs(); if y < len && y > 0.004 * l { d } else { -1.0 } };
    if var == 0 || s.compound == 0 {
        let mut h = if s.compound == 2 { comb(x, y - st, l - st, w, 0.3) } else { blade(s, x, y - st, l - st, w, sp as f32 * 0.37 + var as f32) };
        let sd = stalk(st * 1.3, 0.0009 + 0.004 * w);
        if sd > h.d { h = Hit { d: sd, u: 0.0, t: 0.0, vein: 1.0, id: 0.0 }; }
        return h;
    }
    // a whole compound leaf: leaflets in pairs along its stalk
    let (n, ll, lw, ang): (i32, f32, f32, f32) = match (s.compound, sp) { (2, _) => (9, 0.096, 0.022, 1.02), (_, 0) => (6, 0.072, 0.019, 0.82), _ => (3, 0.105, 0.042, 0.95) };
    let mut h = Hit { d: stalk(l * 0.9, 0.0011), u: 0.0, t: 0.0, vein: 1.0, id: 0.0 };
    for i in 0..n { for side in [-1.0f32, 1.0] {
        let k = i as f32 / (n - 1) as f32; let id = i as f32 * 2.0 + if side > 0.0 { 1.0 } else { 0.0 };
        let j = hash2(id as i32, sp as i32, 5);
        if j < 0.07 { continue; } // one lost
        let oy = l * (0.2 + 0.62 * k) + side * 0.006;
        let size = (1.0 - 0.35 * (k - 0.45).abs() * 1.6) * (0.9 + 0.2 * j);
        let a = (ang - 0.25 * k + (j - 0.5) * 0.25) * side; let (sa, ca) = a.sin_cos();
        let (dx, dy) = (x, y - oy);
        let (lx, ly) = (dx * ca - dy * sa, dx * sa + dy * ca);
        let hh = if s.compound == 2 { comb(lx, ly - 0.004, ll * size, lw * size, id) } else { blade(s, lx, ly - 0.004, ll * size, lw * size, id * 0.31) };
        if hh.d > h.d { h = hh; h.id = id + 1.0; }
    } }
    if s.compound == 1 { let hh = blade(s, x, y - l * 0.83, (ll * 0.95).min(l * 0.165), lw, 0.77); if hh.d > h.d { h = hh; h.id = 40.0; } }
    h
}
/// a flamboyant's pinna: a thin stalk with a comb of tiny leaflets down both sides
fn comb(x: f32, y: f32, l: f32, w: f32, id: f32) -> Hit {
    let t = y / l;
    if !(0.0..=1.0).contains(&t) { return Hit { d: -1.0, u: 0.0, t, vein: 0.0, id }; }
    let rib = 0.0006 - x.abs();
    let q = (t - x.abs() / l * 0.35) * 19.0 + if x > 0.0 { 0.0 } else { 0.5 };
    let c = q.floor(); let f = q - c;
    let lost = hash2(c as i32 + if x > 0.0 { 100 } else { 0 }, (id * 10.0) as i32, 9) < 0.1;
    let hw = w * 0.5 * (1.0 - (2.0 * t - 1.0).powi(4) * 0.5);
    let u = x.abs() / hw;
    let half = 0.42 * (1.0 - (2.0 * u - 1.0).abs().powi(3)).max(0.0).sqrt();
    let d = if lost || u > 1.0 { -1.0 } else { (half - (f - 0.5).abs()) * l / 19.0 };
    if rib > d { Hit { d: rib, u: 0.0, t, vein: 1.0, id } } else { Hit { d, u: (f - 0.5) * 2.0, t, vein: (1.0 - ss(0.0, 0.2, (f - 0.5).abs())) * 0.4, id: id + c * 0.1 } }
}

pub struct Atlas { pub col: Vec<u8>, pub nrm: Vec<u8> }
impl Atlas {
    pub fn new() -> Atlas { Atlas { col: vec![0; LAYERS * TW * TH * 4], nrm: vec![0; LAYERS * TW * TH * 4] } }
    pub fn layer(sp: usize, var: usize, stage: usize) -> usize { (sp * 2 + var) * STAGES + stage }
    /// paint one plant's shape at its five ages
    pub fn paint(&mut self, sp: usize, var: usize) {
        let s = &SPECIES[sp]; let (l, w) = s.size[var];
        let px = l / TH as f32; let pxx = w / TW as f32;
        let sd = (sp * 31 + var * 7) as i32;
        let hits: Vec<Hit> = (0..TW * TH).map(|i| shape(sp, var, ((i % TW) as f32 + 0.5 - TW as f32 * 0.5) * pxx * 1.04, ((i / TW) as f32 + 0.5) * px)).collect();
        let pal: Vec<[f32; 3]> = s.col.iter().map(|&c| rgb(c)).collect();
        let mut hgt = vec![0.0f32; TW * TH];
        for stage in 0..STAGES {
            let lay = Self::layer(sp, var, stage) * TW * TH * 4;
            for i in 0..TW * TH {
                let h = hits[i];
                let (mx, my) = ((i % TW) as f32 * pxx, (i / TW) as f32 * px); // metres on the leaf
                let m = fbm(mx * 55.0, my * 55.0, sd + stage as i32 * 13);
                let fine = noise(mx * 520.0, my * 520.0, sd + 3);
                let blot = fbm(mx * 130.0 + 5.0, my * 130.0, sd + 60 + stage as i32);
                let edge = 1.0 - clamp(h.d / (w * 0.12).min(0.006), 0.0, 1.0);
                let idv = hash2((h.id * 10.0) as i32, sd, 4);
                let c; let aw: f32;
                match stage {
                    0 => { let e = ss(0.62, 0.8, m + edge * 0.12 + idv * 0.1); 
                        c = mix3(mix3(pal[0], pal[1], e * 0.5), [pal[0][0] * 1.35, pal[0][1] * 1.25, pal[0][2] * 1.3], h.vein * 0.75); }
                    1 => { let two = ss(0.40, 0.95, m + (idv - 0.5) * 0.2); let g = ss(0.3, 0.75, h.vein * 0.8 + (1.0 - m) * 0.5 - edge * 0.5); aw = ss(0.55, 0.8, edge * 0.6 + m * 0.5);
                        let b = mix3(mix3(pal[1], pal[2], two), pal[0], g * 0.55); c = mix3(b, pal[4], aw * 0.7 + ss(0.72, 0.8, blot) * 0.75); }
                    2 => { aw = ss(0.45, 0.75, m); let b = mix3(pal[3], pal[2], (1.0 - aw) * 0.35); c = mix3(mix3(b, pal[4], aw * 0.6 + edge * 0.3), mix3(pal[3], [0.8, 0.68, 0.48], 0.4), h.vein * 0.55); }
                    3 => { let b = mix3(pal[4], pal[3], ss(0.5, 0.75, m) * 0.6); c = mix3(mix3(b, [0.16, 0.11, 0.075], ss(0.6, 0.78, blot) * 0.6), mix3(pal[3], [0.7, 0.6, 0.45], 0.3), h.vein * 0.4); }
                    _ => { let b = mix3(pal[5], [0.10, 0.07, 0.05], m); c = mix3(mix3(b, pal[4], ss(0.6, 0.8, blot) * 0.4), [0.33, 0.25, 0.16], h.vein * 0.6); }
                }
                let sh = 0.86 + 0.28 * fine * 0.6 + 0.1 * (idv - 0.5);
                // holes: insects' first, then the flesh between the veins goes and the skeleton is left
                let hole = match stage { 0 => 0.0, 1 => ss(0.83, 0.85, blot), 2 => ss(0.79, 0.81, blot), 3 => ss(0.72, 0.74, blot - h.vein * 0.1), _ => ss(0.50, 0.54, blot - h.vein * 0.55) };
                let mut a = clamp(h.d / (0.9 * px.max(pxx)) + 0.5, 0.0, 1.0) * (1.0 - hole);
                if stage >= 3 { a *= 1.0 - ss(0.60, 0.66, fbm(mx * 70.0, my * 70.0, sd + 90) + edge * 0.22 - h.vein * 0.2); }
                for k in 0..3 { self.col[lay + i * 4 + k] = (clamp(c[k] * sh, 0.0, 1.0) * 255.0) as u8; }
                self.col[lay + i * 4 + 3] = (a * 255.0) as u8;
                hgt[i] = -h.vein * (0.0007 + 0.0005 * (stage == 2) as u8 as f32) * (w / 0.05).min(1.5).sqrt() + (m - 0.5) * [0.0012, 0.002, 0.005, 0.007, 0.002][stage] * (w / 0.06).min(1.4) + (1.0 - h.u * h.u) * 0.0005;
                let thr = [0.75, 0.95, 0.6, 0.36, 0.1][stage] * (1.0 - 0.75 * h.vein) * (0.75 + 0.4 * m);
                self.nrm[lay + i * 4 + 2] = (clamp(thr, 0.0, 1.0) * 255.0) as u8;
                self.nrm[lay + i * 4 + 3] = (clamp(s.gloss * [1.0, 0.7, 0.35, 0.2, 0.5][stage] * (0.8 + 0.4 * fine), 0.0, 1.0) * 255.0) as u8;
            }
            for y in 0..TH { for x in 0..TW {
                let at = |x: usize, y: usize| hgt[y.min(TH - 1) * TW + x.min(TW - 1)];
                let gx = (at(x + 1, y) - at(x.saturating_sub(1), y)) / (2.0 * pxx); let gy = (at(x, y + 1) - at(x, y.saturating_sub(1))) / (2.0 * px);
                let i = lay + (y * TW + x) * 4;
                self.nrm[i] = (clamp(0.5 - gx * 0.5, 0.0, 1.0) * 255.0) as u8; self.nrm[i + 1] = (clamp(0.5 - gy * 0.5, 0.0, 1.0) * 255.0) as u8;
            } }
        }
    }
}
/// The packed leaves inside a drift: a tile that wraps, stamped from the plants' own leaves. Layer 0 dry, 1 rotten.
/// rgb, and a height (for its slope and its holes)
pub fn litter(at: &Atlas, mixw: &[f32; NS], green: f32, dry: f32, out: &mut [u8], seed: u32) {
    let tot: f32 = mixw.iter().sum::<f32>().max(1e-6);
    // (layer 2: the top of the heap, the loose leaves as they lie, for where they are no longer drawn singly)
    for rot in 0..3usize {
        let o = rot * LT * LT * 4; let mut r = Rng(seed ^ (0x9e37 + rot as u32 * 771));
        for i in 0..LT * LT { let (x, y) = ((i % LT) as f32 / LT as f32, (i / LT) as f32 / LT as f32);
            let n = hash2((x * 512.0) as i32, (y * 512.0) as i32, 3) * 0.5 + 0.5 * hash2((x * 170.0) as i32, (y * 170.0) as i32, 4);
            let b = if rot == 1 { [0.085, 0.06, 0.042] } else { [0.20, 0.135, 0.08] };
            for k in 0..3 { out[o + i * 4 + k] = ((b[k] * (0.6 + 0.8 * n)) * 255.0) as u8; } out[o + i * 4 + 3] = (n * 40.0) as u8; }
        let mut area = 0.0f32; let goal = if rot == 1 { 3.4 } else if rot == 2 { 4.0 } else { 5.0 } * LT_M * LT_M; let mut k = 0;
        while area < goal && k < 14000 {
            k += 1;
            let mut q = r.f() * tot; let mut sp = 0; while sp < NS - 1 && q > mixw[sp] { q -= mixw[sp]; sp += 1; }
            let s = &SPECIES[sp]; let var = (r.f() < s.alt) as usize; let (l, w) = s.size[var];
            let lvl = area / goal; // the last laid are the top
            let stage = if rot == 1 { if r.f() < 0.82 { 4 } else { 3 } } else if rot == 2 { let q = r.f(); if q < green { 0 } else { let t = (q - green) / (1.0 - green).max(1e-3); if t < 0.5 * (1.0 - dry) { 1 } else if t < 1.0 - 0.75 * dry * dry { 2 } else { 3 } } } else if r.f() < 0.6 - 0.2 * lvl { 3 } else { 2 };
            let lay = Atlas::layer(sp, var, stage) * TW * TH * 4;
            let sc = r.r(0.75, 1.1); let (l, w) = (l * sc, w * sc * if rot == 1 { 1.0 } else { r.r(0.6, 1.0) });
            area += l * w * 0.6;
            let (sa, ca) = (r.f() * 6.2832).sin_cos(); let (cx, cy) = (r.f() * LT as f32, r.f() * LT as f32);
            let ppm = LT as f32 / LT_M; let (lp, wp) = (l * ppm, w * ppm);
            let ext = ((lp + wp) * 0.5) as i32 + 1;
            let (bright, tilt) = ((if rot == 2 { 0.66 + 0.34 * lvl } else { 0.5 + 0.5 * lvl }) * r.r(0.75, 1.2) * if rot == 1 { if stage == 4 { 1.75 } else { 1.0 } } else if rot == 2 { 1.0 } else { 1.1 }, r.s() * 0.35);
            // (each row only across the leaf: the columns where u and v can be inside, two pixels' margin, worked out from the
            // same sums; every pixel in it still tested as before, so the litter is the same to the byte, in a fifth of the time)
            for yy in -ext..=ext { let fy = yy as f32; let (mut lo, mut hi) = (-ext as f32, ext as f32);
                let mut cut = |a: f32, b: f32, k: f32| { if k.abs() > 1e-3 { let (p, q) = (a / k, b / k); lo = lo.max(p.min(q)); hi = hi.min(p.max(q)); } };
                cut(-0.5 * wp - fy * sa, 0.5 * wp - fy * sa, ca); cut(0.5 * lp + fy * ca, -0.5 * lp + fy * ca, sa);
                let (x0, x1) = (((lo.floor() as i32) - 2).max(-ext), ((hi.ceil() as i32) + 2).min(ext));
                for xx in x0..=x1 {
                let (fx, fy) = (xx as f32, yy as f32); let (u, v) = ((fx * ca + fy * sa) / wp + 0.5, (fy * ca - fx * sa) / lp + 0.5);
                // its shade on what it lies on
                let di = (((cy as i32 + yy).rem_euclid(LT as i32)) as usize * LT + (cx as i32 + xx).rem_euclid(LT as i32) as usize) * 4 + o;
                if !(0.0..1.0).contains(&u) || !(0.0..1.0).contains(&v) { continue; }
                let si = lay + ((v * TH as f32) as usize * TW + (u * TW as f32) as usize) * 4;
                let a = at.col[si + 3] as f32 / 255.0;
                if a < 0.4 { continue; }
                let lum = bright * (1.0 + tilt * (u - 0.5) * 2.0);
                for c in 0..3 { out[di + c] = clamp(at.col[si + c] as f32 * lum, 0.0, 255.0) as u8; }
                out[di + 3] = clamp((lvl * 0.75 + 0.15 + tilt * (u - 0.5) * 0.25) * 255.0, 0.0, 255.0) as u8;
            } }
        }
        // the top's heights as ranks, even from 0 to 1: the share c of the tile above 1 - c is c of it, in whole leaves,
        // so the shader shows as many as lie there
        if rot == 2 { let mut h = [0u32; 256]; for i in 0..LT * LT { h[out[o + i * 4 + 3] as usize] += 1; } let mut r = [0u8; 256]; let mut a = 0u32; for k in 0..256 { r[k] = ((a as f32 + h[k] as f32 * 0.5) / (LT * LT) as f32 * 255.0) as u8; a += h[k]; } for i in 0..LT * LT { let q = o + i * 4 + 3; out[q] = r[out[q] as usize]; } }
    }
}

/// the smaller levels of `n` layers of w x h RGBA pictures, one level after another with all its layers, each the mean of
/// four (colours averaged as light where `srgb`, as the GPU's own are)
pub fn mips(src: &[u8], w: usize, h: usize, n: usize, srgb: bool) -> Vec<u8> { let mut out = vec![]; mips_into(src, w, h, n, srgb, &mut out); out }
/// the same into `out`, reused: the first level made straight from `src`, none of it copied first
pub fn mips_into(src: &[u8], w: usize, h: usize, n: usize, srgb: bool, out: &mut Vec<u8>) {
    let lin: Vec<f32> = (0..256).map(|i| { let v = i as f32 / 255.0; if !srgb { v } else if v <= 0.04045 { v / 12.92 } else { ((v + 0.055) / 1.055).powf(2.4) } }).collect();
    let mut back = vec![0u8; 4097]; for (i, b) in back.iter_mut().enumerate() { let v = (i as f32 / 4096.0).powi(2); let v = if !srgb { v } else if v <= 0.0031308 { v * 12.92 } else { 1.055 * v.powf(1.0 / 2.4) - 0.055 }; *b = (v * 255.0 + 0.5) as u8; }
    out.clear(); let (mut at, mut w, mut h) = (0usize, w, h);
    while w > 1 || h > 1 { let (nw, nh) = ((w / 2).max(1), (h / 2).max(1)); let next = out.len(); out.resize(next + nw * nh * 4 * n, 0); let (a, b) = out.split_at_mut(next); let a: &[u8] = if next == 0 { &src[..w * h * 4 * n] } else { &a[at..] };
        for l in 0..n { for y in 0..nh { for x in 0..nw { let (x1, y1) = ((x * 2 + 1).min(w - 1), (y * 2 + 1).min(h - 1)); let q = [(x * 2).min(w - 1) + (y * 2).min(h - 1) * w, x1 + (y * 2).min(h - 1) * w, (x * 2).min(w - 1) + y1 * w, x1 + y1 * w];
            for c in 0..4 { let o = (l * nw * nh + y * nw + x) * 4 + c; let g = |i: usize| a[(l * w * h + q[i]) * 4 + c]; b[o] = if c == 3 { ((g(0) as u32 + g(1) as u32 + g(2) as u32 + g(3) as u32 + 2) / 4) as u8 } else { back[(((lin[g(0) as usize] + lin[g(1) as usize] + lin[g(2) as usize] + lin[g(3) as usize]) / 4.0).sqrt() * 4096.0 + 0.5) as usize] }; } } } }
        at = next; w = nw; h = nh; }
}
