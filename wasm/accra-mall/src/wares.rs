//! The pieces the mall's own trades sell or show their goods on, made here: bags, hats, vases, watches, wigs, the dressed figures and the rest. As fit.rs's
//! pieces: x across, y towards who looks, z up, the middle of its foot at nothing; a copy brings its colour (OWN), and in a cloth's last three bits its pattern.
use super::{cross, finish::*, fit::{ring, skin, OWN, X}, sub, unit, Mesh, P};
use std::f32::consts::{PI, TAU};

pub const FIRST: usize = 15;
pub const BAG: usize = 15; pub const HAT: usize = 16; pub const CUSHION: usize = 17; pub const VASE: usize = 18; pub const BEAR: usize = 19; pub const BALL: usize = 20; pub const SCENT: usize = 21; pub const WIG: usize = 22; pub const WATCH: usize = 23; pub const RINGS: usize = 24;
pub const BUST: usize = 25; pub const FRAME: usize = 26; pub const LAMP_T: usize = 27; pub const BASKET_W: usize = 28; pub const CAR: usize = 29; pub const DRUM: usize = 30; pub const CAMERA: usize = 31; pub const POT: usize = 32; pub const WEIGHT: usize = 33; pub const SHOWN: usize = 34;
pub const SUIT: usize = 35; pub const DUMMY: usize = 36; pub const GOWN: usize = 37; pub const BOLT: usize = 38; pub const TESTER: usize = 39;
pub const TRAINER: usize = 40; pub const BROGUE: usize = 41; pub const PUMP: usize = 42; pub const SLIDE: usize = 43;
pub const PAST: usize = 44;

/// a cloth's pattern in its colour's last three bits (material.ts GARMENT): 0 to 2 plain, 3 thin stripes, 4 checks, 5 broad bands, 6 weave, 7 strands
pub const fn dye(c: [u8; 3], pattern: u8) -> [u8; 3] { [c[0], c[1], (c[2] & 0xf8) | pattern] }
const GOLD: [u8; 3] = [212, 168, 84]; const STEEL: [u8; 3] = [186, 189, 194]; const BLACK: [u8; 3] = [24, 24, 26]; const PALE: [u8; 3] = [236, 234, 228];

/// rings from the top down: height, radius
fn lathe(m: &mut Mesh, c: P, prof: &[(f32, f32)], n: usize, col: [u8; 3], f: u8) { let r: Vec<Vec<P>> = prof.iter().map(|q| ring([c[0], c[1], c[2] + q.0], q.1, q.1, n, 0.0, 0.0)).collect(); skin(m, &r, col, f); }
fn cap(m: &mut Mesh, q: &[P], col: [u8; 3], f: u8) { for i in 1..q.len() - 1 { m.tri(q[0], q[i], q[i + 1], col, f); } }
fn lid(m: &mut Mesh, c: P, r: f32, n: usize, col: [u8; 3], f: u8) { cap(m, &ring(c, r, r, n, 0.0, 0.0), col, f); }
fn ball(m: &mut Mesh, c: P, r: P, n: usize, k: usize, col: [u8; 3], f: u8) { let q: Vec<Vec<P>> = (0..=k).map(|i| { let a = 0.06 + (PI - 0.12) * i as f32 / k as f32; ring([c[0], c[1], c[2] + a.cos() * r[2]], a.sin() * r[0], a.sin() * r[1], n, 0.0, 0.0) }).collect(); skin(m, &q, col, f); }
/// a round of soft corners: `p` 1 an ellipse, less squarer
pub fn soft(c: P, rx: f32, ry: f32, n: usize, p: f32) -> Vec<P> { (0..n).map(|i| { let a = (i as f32 + 0.5) / n as f32 * TAU; let g = |v: f32| v.signum() * v.abs().powf(p); [c[0] + g(a.cos()) * rx, c[1] + g(a.sin()) * ry, c[2]] }).collect() }
/// a pipe along a path
pub fn tube(m: &mut Mesh, path: &[P], r: &[f32], n: usize, col: [u8; 3], f: u8) {
    // (a point named twice has no way along it: its ring would close to nothing, with no side to face)
    let kept: Vec<usize> = (0..path.len()).filter(|&i| i == 0 || { let d = sub(path[i], path[i - 1]); d[0] * d[0] + d[1] * d[1] + d[2] * d[2] > 1e-10 }).collect();
    if kept.len() < 2 { return; }
    let (path, r): (Vec<P>, Vec<f32>) = kept.iter().map(|&i| (path[i], r[i.min(r.len() - 1)])).unzip();
    // (one way up for the whole of it, so it does not turn about itself half way)
    let run = unit(sub(path[path.len() - 1], path[0])); let up = if run[2].abs() > 0.6 { [0.0, 1.0, 0.0] } else { [0.0, 0.0, 1.0] };
    let rings: Vec<Vec<P>> = (0..path.len()).map(|i| {
        let t = unit(sub(path[i.saturating_sub(1)], path[(i + 1).min(path.len() - 1)]));
        let u = unit(cross(up, t)); let v = cross(t, u); let q = r[i.min(r.len() - 1)];
        (0..n).map(|j| { let a = j as f32 / n as f32 * TAU; let (s, c) = a.sin_cos(); [0, 1, 2].map(|k| path[i][k] + (u[k] * c + v[k] * s) * q) }).collect()
    }).collect();
    skin(m, &rings, col, f);
    let last = rings.len() - 1; cap(m, &rings[0], col, f); let mut e = rings[last].clone(); e.reverse(); cap(m, &e, col, f);
}
fn arc(c: P, rx: f32, rz: f32, a: f32, b: f32, n: usize) -> Vec<P> { (0..=n).map(|i| { let t = a + (b - a) * i as f32 / n as f32; [c[0] + t.cos() * rx, c[1], c[2] + t.sin() * rz] }).collect() }

/// a garment's trunk by rings (height, half width, half depth, how far its folds stand), and its sleeves
pub fn trunk(m: &mut Mesh, r: &[(f32, f32, f32, f32)], n: usize, col: [u8; 3], f: u8) {
    let q: Vec<Vec<P>> = r.iter().map(|q| (0..n).map(|i| { let a = i as f32 / n as f32 * TAU; let k = 1.0 + q.3 * ((a * 5.0 + 0.7).sin() * 0.6 + (a * 8.0 + q.0 * 3.0).sin() * 0.4); let g = |v: f32, p: f32| v.signum() * v.abs().powf(p); [g(a.cos(), 0.82) * q.1 * k, g(a.sin(), 0.9) * q.2 * k, q.0] }).collect()).collect();
    skin(m, &q, col, f);
}
pub fn sleeve(m: &mut Mesh, s: f32, path: &[(P, f32)], n: usize, col: [u8; 3], f: u8) { let p: Vec<P> = path.iter().map(|q| [q.0[0] * s, q.0[1], q.0[2]]).collect(); let r: Vec<f32> = path.iter().map(|q| q.1).collect(); tube(m, &p, &r, n, col, f); }
fn face(m: &mut Mesh, q: [P; 4], s: f32, col: [u8; 3], f: u8) { if s > 0.0 { m.quad(q, col, f) } else { m.quad([q[1], q[0], q[3], q[2]].map(|p| [-p[0], p[1], p[2]]), col, f) } }
pub fn hanger(m: &mut Mesh, z: f32, fine: bool) { if !fine { m.block([0.0, 0.0, z - 0.012], X, 0.34, 0.018, 0.02, [104, 74, 46], WOOD); m.block([0.0, 0.0, z], X, 0.006, 0.006, -z, STEEL, METAL); return; } m.block([0.0, 0.0, z - 0.012], X, 0.34, 0.018, 0.02, [104, 74, 46], WOOD); let mut p = vec![[0.0, 0.0, z]]; p.extend(arc([0.0, 0.0, -0.022], 0.02, 0.022, -PI * 0.5, PI * 0.9, 5)); tube(m, &p, &[0.0025], 4, STEEL, METAL); }
/// where a trunk's front is at a place across and up it, from its own rings
fn chest(r: &[(f32, f32, f32, f32)], x: f32, z: f32) -> f32 { let mut q = r[r.len() - 1]; for w in r.windows(2) { if z <= w[0].0 && z >= w[1].0 { let k = (w[0].0 - z) / (w[0].0 - w[1].0).max(1e-6); q = (z, w[0].1 + (w[1].1 - w[0].1) * k, w[0].2 + (w[1].2 - w[0].2) * k, w[0].3 + (w[1].3 - w[0].3) * k); break; } } q.2 * (1.0 + q.3 * 0.5) * (1.0 - (x.abs() / q.1).min(1.0).powf(2.44)).powf(0.45) }
/// a piece of cloth laid on it, between two edges, from one height to another
fn laid(m: &mut Mesh, r: &[(f32, f32, f32, f32)], z: [f32; 2], n: usize, edge: impl Fn(f32) -> [f32; 2], o: f32, c: [u8; 3], f: u8) {
    for i in 0..n { let at = |i: usize, k: usize| { let t = i as f32 / n as f32; let h = z[0] + (z[1] - z[0]) * t; let x = edge(t)[k]; [x, chest(r, x, h) + o, h] }; m.quad([at(i, 0), at(i, 1), at(i + 1, 1), at(i + 1, 0)], c, f); }
}
/// lapels, shirt and tie on a chest, from its top down
pub fn dressed(m: &mut Mesh, r: &[(f32, f32, f32, f32)], top: f32, n: usize) {
    let v = |t: f32| 0.07 * (1.0 - t).max(0.0).powf(0.85); for s in [[-1.0f32, 0.0], [0.0, 1.0]] { laid(m, r, [top, top - 0.34], n, |t| [v(t) * s[0], v(t) * s[1]], 0.004, PALE, CLOTH); }
    laid(m, r, [top - 0.012, top - 0.31], n, |t| { let w = if t < 0.12 { 0.019 } else { 0.012 + t * 0.018 }; [-w, w] }, 0.008, [122, 26, 40], CLOTH);
    for s in [-1.0f32, 1.0] { let e = |t: f32| { let i = v(t * 1.05); let o = i + if t < 0.42 { 0.014 + t * 0.12 } else { (1.0 - t) * 0.11 }; if s > 0.0 { [i, o] } else { [-o, -i] } }; laid(m, r, [top + 0.004, top - 0.35], n + 2, e, 0.0085, OWN, GARMENT); }
    if n > 3 { for i in 0..2 { let z = top - 0.4 - i as f32 * 0.1; m.block([0.015, chest(r, 0.0, z), z], X, 0.018, 0.012, 0.018, BLACK, GLOSS); } }
}

pub fn piece(k: usize, far: bool) -> Mesh {
    let mut m = Mesh::default(); let m = &mut m;
    let n = if far { 6 } else { 14 };
    match k {
        BAG => {
            let q: Vec<Vec<P>> = [(0.225, 0.118, 0.03), (0.215, 0.13, 0.044), (0.12, 0.142, 0.058), (0.02, 0.15, 0.064), (0.0, 0.142, 0.056)].iter().map(|q| soft([0.0, 0.0, q.0], q.1, q.2, if far { 6 } else { 16 }, 0.55)).collect(); skin(m, &q, OWN, LEATHER); cap(m, &q[0], [40, 32, 28], CLOTH);
            for y in if far { &[0.0f32][..] } else { &[-0.04f32, 0.04][..] } { let mut p = vec![[0.072, *y, 0.17]]; p.extend(arc([0.0, *y * 0.8, 0.27], 0.062, 0.1, 0.0, PI, if far { 3 } else { 9 })); p.push([-0.072, *y, 0.17]); tube(m, &p, &[0.007], if far { 3 } else { 6 }, OWN, LEATHER); }
            if !far { m.block([0.0, 0.052, 0.118], X, 0.2, 0.012, 0.085, OWN, LEATHER); m.block([0.0, 0.062, 0.112], X, 0.03, 0.01, 0.022, GOLD, METAL); for x in [-0.072f32, 0.072] { m.block([x, 0.05, 0.165], X, 0.016, 0.012, 0.016, GOLD, METAL); } }
        }
        HAT => {
            let q: Vec<Vec<P>> = [(0.118, 0.012, 0.015), (0.112, 0.05, 0.06), (0.088, 0.083, 0.095), (0.045, 0.094, 0.108), (0.0, 0.094, 0.11)].iter().map(|q| ring([0.0, 0.0, q.0], q.1, q.2, n, 0.0, 0.0)).collect(); skin(m, &q, OWN, GARMENT);
            let k = if far { 3 } else { 8 }; for i in 0..k { let at = |i: usize, o: f32| { let a = PI * (0.12 + 0.76 * i as f32 / k as f32); [a.cos() * 0.094, a.sin() * (0.108 + o), 0.006 - o * 0.25 * a.sin()] }; m.quad([at(i, 0.0), at(i, 0.075), at(i + 1, 0.075), at(i + 1, 0.0)], OWN, GARMENT); m.quad([at(i + 1, 0.0), at(i + 1, 0.075), at(i, 0.075), at(i, 0.0)], OWN, CLOTH); }
            if !far { m.block([0.0, 0.098, 0.035], X, 0.06, 0.012, 0.035, PALE, CLOTH); m.block([0.0, 0.0, 0.116], X, 0.014, 0.014, 0.008, OWN, CLOTH); }
        }
        // standing on its edge, leaning a little back
        CUSHION => {
            let g = if far { 2 } else { 7 }; let at = |i: usize, j: usize, s: f32| { let (a, b) = (i as f32 / g as f32 * 2.0 - 1.0, j as f32 / g as f32 * 2.0 - 1.0); let t = ((1.0 - a * a) * (1.0 - b * b)).max(0.0).powf(0.42) * 0.085 * s; let z = 0.21 + b * 0.21 * (1.0 - 0.09 * (1.0 - a * a)); [a * 0.21 * (1.0 - 0.09 * (1.0 - b * b)), t - z * 0.22 + 0.05, z] };
            for s in [1.0f32, -1.0] { let b0 = (m.pos.len() / 3) as u32; for j in 0..=g { for i in 0..=g { let e = |v: usize, d: i32| (v as i32 + d).clamp(0, g as i32) as usize; let nn = unit(cross(sub(at(i, e(j, 1), s), at(i, e(j, -1), s)), sub(at(e(i, 1), j, s), at(e(i, -1), j, s)))); m.vert(at(i, j, s), nn.map(|v| v * s), OWN, GARMENT); } }
                let w = g as u32 + 1; for j in 0..g as u32 { for i in 0..g as u32 { let q = [b0 + j * w + i, b0 + j * w + i + 1, b0 + (j + 1) * w + i + 1, b0 + (j + 1) * w + i]; if s > 0.0 { m.idx.extend([q[0], q[2], q[1], q[0], q[3], q[2]]) } else { m.idx.extend([q[0], q[1], q[2], q[0], q[2], q[3]]) } } } }
        }
        VASE => { let p = [(0.34, 0.042), (0.325, 0.036), (0.28, 0.034), (0.24, 0.05), (0.18, 0.085), (0.11, 0.1), (0.05, 0.082), (0.012, 0.055), (0.0, 0.05)]; if far { lathe(m, [0.0; 3], &[p[0], p[2], p[5], p[8]], 6, OWN, GLOSS) } else { lathe(m, [0.0; 3], &p, 18, OWN, GLOSS); lathe(m, [0.0, 0.0, 0.0], &[(0.12, 0.1005), (0.1, 0.1005)], 18, GOLD, METAL); } lid(m, [0.0, 0.0, 0.332], 0.037, n, BLACK, PAINT); }
        BEAR => {
            let (a, b) = if far { (5, 3) } else { (10, 6) }; let mut o = |c: P, r: P, col: [u8; 3]| ball(m, c, r, a, b, col, GARMENT);
            o([0.0, 0.0, 0.1], [0.075, 0.062, 0.095], OWN); o([0.0, 0.005, 0.235], [0.066, 0.06, 0.06], OWN);
            for s in [-1.0f32, 1.0] { o([0.05 * s, 0.065, 0.032], [0.032, 0.06, 0.032], OWN); o([0.082 * s, 0.028, 0.135], [0.026, 0.05, 0.03], OWN); if !far { o([0.05 * s, 0.0, 0.288], [0.024, 0.013, 0.024], OWN); o([0.026 * s, 0.056, 0.25], [0.0075, 0.006, 0.0075], BLACK); o([0.05 * s, 0.122, 0.034], [0.02, 0.006, 0.02], [238, 214, 178]); } }
            if !far { o([0.0, 0.055, 0.222], [0.03, 0.026, 0.024], [238, 214, 178]); o([0.0, 0.081, 0.232], [0.01, 0.006, 0.008], BLACK); m.block([0.0, 0.052, 0.166], X, 0.06, 0.016, 0.022, [206, 36, 44], CLOTH); }
        }
        BALL => { let (a, b) = if far { (7, 4) } else { (18, 12) }; ball(m, [0.0, 0.0, 0.11], [0.11; 3], a, b, OWN, LEATHER); if !far { for i in 0..12 { let (h, t) = ((i as f32 + 0.5) / 6.0 - 1.0, i as f32 * 2.4); let q = (1.0 - h * h).sqrt(); let c = [q * t.cos(), q * t.sin(), h]; let u = unit(cross(if h.abs() > 0.8 { [1.0, 0.0, 0.0] } else { [0.0, 0.0, 1.0] }, c)); let v = cross(c, u); let p: Vec<P> = (0..5).map(|j| { let a = j as f32 / 5.0 * TAU; [0, 1, 2].map(|k| { let w = c[k] + (u[k] * a.cos() + v[k] * a.sin()) * 0.3; w }) }).map(|w| { let w = unit(w); [w[0] * 0.1112, w[1] * 0.1112, 0.11 + w[2] * 0.1112] }).collect(); cap(m, &p, [26, 28, 34], LEATHER); } } }
        SCENT => { if far { m.block([0.0; 3], X, 0.052, 0.026, 0.1, OWN, GLOSS); } else {
            let q: Vec<Vec<P>> = [(0.07, 0.022, 0.009), (0.066, 0.026, 0.013), (0.004, 0.026, 0.013), (0.0, 0.024, 0.011)].iter().map(|q| soft([0.0, 0.0, q.0], q.1, q.2, 12, 0.3)).collect(); skin(m, &q, OWN, GLOSS); cap(m, &q[0], OWN, GLOSS);
            m.block([0.0, 0.0131, 0.02], X, 0.032, 0.001, 0.03, PALE, LABEL); lathe(m, [0.0, 0.0, 0.07], &[(0.008, 0.008), (0.0, 0.008)], 8, GOLD, METAL); m.block([0.0, 0.0, 0.077], X, 0.026, 0.018, 0.026, BLACK, GLOSS); } }
        WIG => {
            let skin_c = [150, 100, 72];
            lathe(m, [0.0; 3], &[(0.13, 0.042), (0.06, 0.046), (0.02, 0.075), (0.0, 0.08)], n, skin_c, SATIN); ball(m, [0.0, 0.012, 0.215], [0.068, 0.084, 0.108], n, if far { 4 } else { 9 }, skin_c, SATIN);
            if !far { ball(m, [0.0, 0.097, 0.2], [0.009, 0.013, 0.02], 6, 4, skin_c, SATIN); m.block([0.0, 0.086, 0.162], X, 0.03, 0.006, 0.009, [140, 44, 52], SATIN); for s in [-1.0f32, 1.0] { m.block([0.028 * s, 0.085, 0.222], X, 0.022, 0.005, 0.005, [40, 26, 20], SATIN); } }
            // the hair: from the crown down past the neck, open at the face
            let rows: &[(f32, f32, f32)] = &[(0.334, 0.012, 0.0), (0.328, 0.05, 0.05), (0.3, 0.079, 0.2), (0.26, 0.094, 0.55), (0.21, 0.101, 0.78), (0.14, 0.108, 0.86), (0.06, 0.112, 0.94), (0.0, 0.106, 1.0)]; let w = if far { 6 } else { 22 };
            let at = |j: usize, i: usize| { let (z, r, open) = rows[j]; let g = open * 1.05; let a = PI * 0.5 + g + (TAU - 2.0 * g) * i as f32 / w as f32; let c = 1.0 + 0.05 * (i as f32 * 2.1 + j as f32 * 0.8).sin(); [a.cos() * r * c, a.sin() * r * 1.12 * c + 0.004 - j as f32 * 0.002, z] };
            for j in (0..rows.len() - 1).step_by(if far { 2 } else { 1 }) { let j1 = (j + if far { 2 } else { 1 }).min(rows.len() - 1); let b0 = (m.pos.len() / 3) as u32; for (jj, _) in [(j, 0), (j1, 1)] { for i in 0..=w { let p = at(jj, i); let nn = unit([p[0], p[1], 0.03]); m.vert(p, nn, OWN, GARMENT); } } let s = w as u32 + 1; for i in 0..w as u32 { let q = [b0 + i, b0 + s + i, b0 + s + i + 1, b0 + i + 1]; m.idx.extend([q[0], q[1], q[2], q[0], q[2], q[3], q[2], q[1], q[0], q[3], q[2], q[0]]); } }
        }
        // round its cushion, its face up at who looks
        WATCH => {
            let w = if far { 6 } else { 14 }; let at = |i: usize, x: f32, r: f32| { let a = i as f32 / w as f32 * TAU; [x, a.cos() * 0.022 * r, 0.03 + a.sin() * 0.028 * r] };
            for i in 0..w { m.quad([at(i, 0.0095, 1.0), at(i + 1, 0.0095, 1.0), at(i + 1, -0.0095, 1.0), at(i, -0.0095, 1.0)], OWN, LEATHER); }
            m.block([0.0, 0.0, 0.008], X, 0.05, 0.034, 0.042, PALE, CLOTH);
            let c = [0.0, 0.0215, 0.04]; let up = unit([0.0, 0.8, 0.6]); let v = unit(cross(up, [1.0, 0.0, 0.0])); let d = |r: f32, o: f32, k: usize| -> Vec<P> { (0..k).map(|i| { let a = -(i as f32) / k as f32 * TAU; [0, 1, 2].map(|j| c[j] + up[j] * o + ([1.0, 0.0, 0.0][j] * a.cos() + v[j] * a.sin()) * r) }).collect() };
            let k = if far { 6 } else { 18 }; let (a, b) = (d(0.0175, 0.007, k), d(0.019, 0.0, k)); skin(m, &[a.iter().rev().copied().collect(), b.iter().rev().copied().collect()], STEEL, METAL); let mut f = d(0.0165, 0.0071, k); f.reverse(); cap(m, &a.iter().rev().copied().collect::<Vec<_>>(), GOLD, METAL); cap(m, &f.iter().map(|p| [p[0], p[1] + 0.0003, p[2] + 0.0002]).collect::<Vec<_>>(), [18, 22, 34], GLOSS);
            if !far { for (a, l) in [(0.9f32, 0.008f32), (2.6, 0.0125)] { let q = |t: f32, s: f32| [0, 1, 2].map(|j| c[j] + up[j] * 0.0076 + ([1.0, 0.0, 0.0][j] * (a.cos() * t - a.sin() * s) + v[j] * (a.sin() * t + a.cos() * s))); m.quad([q(0.0, 0.0007), q(0.0, -0.0007), q(l, -0.0007), q(l, 0.0007)], PALE, GLOSS); m.quad([q(l, 0.0007), q(l, -0.0007), q(0.0, -0.0007), q(0.0, 0.0007)], PALE, GLOSS); } }
        }
        RINGS => { m.block([0.0; 3], X, 0.15, 0.09, 0.022, OWN, CLOTH); for j in 0..2 { for i in 0..4 { let c = [(i as f32 - 1.5) * 0.034, (j as f32 - 0.5) * 0.04, 0.022]; if far { m.block(c, X, 0.018, 0.005, 0.014, GOLD, METAL); continue; } tube(m, &arc(c, 0.0085, 0.0105, 0.0, PI, 7), &[0.0014], 5, if (i + j) % 2 == 0 { GOLD } else { STEEL }, METAL); lathe(m, [c[0], c[1], c[2] + 0.01], &[(0.006, 0.0015), (0.004, 0.0042), (0.0, 0.0008)], 6, [[214, 232, 246], [180, 24, 60], [30, 120, 90], [40, 70, 180]][(i * 3 + j) % 4], GLOSS); } } }
        BUST => {
            let q: Vec<Vec<P>> = [(0.24, 0.034, 0.03), (0.2, 0.04, 0.034), (0.165, 0.062, 0.04), (0.13, 0.092, 0.05), (0.06, 0.082, 0.052), (0.0, 0.06, 0.046)].iter().map(|q| ring([0.0, 0.0, q.0], q.1, q.2, n, 0.0, 0.0)).collect(); skin(m, &q, OWN, CLOTH); cap(m, &q[0], OWN, CLOTH);
            let c = if far { 5 } else { 13 }; let p: Vec<P> = (0..=c).map(|i| { let t = i as f32 / c as f32 * 2.0 - 1.0; [t * 0.048, 0.046 + 0.013 * (1.0 - t * t) - 0.012 * t.abs(), 0.196 - 0.088 * (1.0 - t * t).powf(0.8)] }).collect(); tube(m, &p, &[0.0022], if far { 3 } else { 5 }, GOLD, METAL); if !far { for i in 2..c - 1 { ball(m, [p[i][0], p[i][1] + 0.003, p[i][2]], [0.0042; 3], 6, 4, GOLD, METAL); } }
            ball(m, [0.0, 0.066, 0.094], [0.009, 0.006, 0.013], 8, 5, [40, 120, 150], GLOSS);
        }
        // hung by its middle: 0.6 by 0.8, its picture worked out by the shader from the colour
        FRAME => { m.quad([[0.27, 0.012, -0.37], [-0.27, 0.012, -0.37], [-0.27, 0.012, 0.37], [0.27, 0.012, 0.37]], OWN, ART); for (x, z, w, h) in [(0.0, -0.4, 0.6, 0.032), (0.0, 0.368, 0.6, 0.032), (-0.285, -0.37, 0.03, 0.74), (0.285, -0.37, 0.03, 0.74f32)] { m.block([x, 0.015, z], X, w, 0.03, h, [44, 36, 30], WOOD); } }
        LAMP_T => { lathe(m, [0.0; 3], &[(0.3, 0.008), (0.25, 0.012), (0.2, 0.055), (0.12, 0.072), (0.05, 0.05), (0.012, 0.05), (0.0, 0.06)], n, OWN, GLOSS); lathe(m, [0.0; 3], &[(0.5, 0.1), (0.29, 0.155)], if far { 8 } else { 22 }, [255, 226, 178], GLOWS); }
        // (the market's own basket is put there: shops.rs `put`)
        BASKET_W => m.block([0.0; 3], X, 0.01, 0.01, 0.01, OWN, CLOTH),
        CAR => {
            let q: Vec<Vec<P>> = [(0.062, 0.128, 0.05), (0.055, 0.14, 0.058), (0.026, 0.144, 0.06), (0.018, 0.136, 0.054)].iter().map(|q| soft([0.0, 0.0, q.0], q.1, q.2, 14, 0.4)).collect(); skin(m, &q, OWN, GLOSS); cap(m, &q[0], OWN, GLOSS);
            let c: Vec<Vec<P>> = [(0.1, 0.055, 0.04), (0.094, 0.063, 0.045), (0.06, 0.09, 0.052)].iter().map(|q| soft([-0.012, 0.0, q.0], q.1, q.2, 12, 0.45)).collect(); skin(m, &c, [30, 40, 52], GLOSS); cap(m, &c[0], OWN, GLOSS);
            for x in [-0.085f32, 0.085] { for y in [-0.055f32, 0.055] { let p = [[x, y - 0.011, 0.028], [x, y + 0.011, 0.028]]; tube(m, &p, &[0.028], if far { 6 } else { 14 }, [26, 26, 28], SATIN); if !far { tube(m, &[[x, y - 0.0125, 0.028], [x, y + 0.0125, 0.028]], &[0.014], 10, STEEL, METAL); } } }
            for y in [-0.036f32, 0.036] { m.block([0.142, y, 0.036], X, 0.006, 0.018, 0.012, [255, 244, 200], GLOSS); }
        }
        DRUM => {
            lathe(m, [0.0; 3], &[(0.5, 0.15), (0.4, 0.152), (0.3, 0.115), (0.22, 0.07), (0.12, 0.085), (0.0, 0.12)], n + 4, OWN, WOOD); lid(m, [0.0, 0.0, 0.503], 0.148, n + 4, [232, 216, 186], CLOTH); lathe(m, [0.0; 3], &[(0.503, 0.149), (0.485, 0.159), (0.468, 0.157)], n + 4, [40, 30, 26], CLOTH);
            if !far { let k = 16; for i in 0..k { let a = |j: f32| j / k as f32 * TAU; let p = |j: f32, r: f32, z: f32| [a(j).cos() * r, a(j).sin() * r, z]; tube(m, &[p(i as f32, 0.157, 0.475), p(i as f32 + 0.5, 0.147, 0.36), p(i as f32 + 0.5, 0.122, 0.295)], &[0.003], 4, PALE, CLOTH); tube(m, &[p(i as f32 + 1.0, 0.157, 0.475), p(i as f32 + 0.5, 0.147, 0.36)], &[0.003], 4, PALE, CLOTH); } lathe(m, [0.0; 3], &[(0.302, 0.12), (0.288, 0.114)], 18, [206, 36, 44], CLOTH); }
        }
        CAMERA => { let q: Vec<Vec<P>> = [(0.078, 0.058, 0.02), (0.074, 0.063, 0.024), (0.004, 0.063, 0.024), (0.0, 0.06, 0.021)].iter().map(|q| soft([0.0, 0.0, q.0], q.1, q.2, 14, 0.35)).collect(); skin(m, &q, BLACK, LEATHER); cap(m, &q[0], BLACK, SATIN); m.block([0.0, 0.0, 0.076], X, 0.04, 0.036, 0.02, BLACK, SATIN); for (a, b, r) in [(0.02, 0.05, 0.03), (0.05, 0.075, 0.027f32)] { tube(m, &[[0.0, a, 0.038], [0.0, b, 0.038]], &[r], n + 4, [34, 34, 36], SATIN); } tube(m, &[[0.0, 0.07, 0.038], [0.0, 0.0758, 0.038]], &[0.021], n, [40, 34, 84], GLOSS); m.block([-0.045, 0.0, 0.077], X, 0.016, 0.016, 0.007, STEEL, METAL); }
        POT => { lathe(m, [0.0; 3], &[(0.15, 0.125), (0.144, 0.122), (0.012, 0.122), (0.0, 0.112)], n + 6, OWN, SATIN); lathe(m, [0.0, 0.0, 0.15], &[(0.034, 0.012), (0.03, 0.05), (0.012, 0.11), (0.0, 0.127)], n + 6, OWN, SATIN); lathe(m, [0.0, 0.0, 0.18], &[(0.03, 0.012), (0.024, 0.018), (0.0, 0.01)], 10, BLACK, SATIN); lid(m, [0.0, 0.0, 0.21], 0.012, 8, BLACK, SATIN); for s in [-1.0f32, 1.0] { tube(m, &[[0.12 * s, -0.035, 0.115], [0.155 * s, -0.03, 0.118], [0.155 * s, 0.03, 0.118], [0.12 * s, 0.035, 0.115]], &[0.007], if far { 3 } else { 6 }, BLACK, SATIN); } }
        WEIGHT => { tube(m, &[[-0.07, 0.0, 0.05], [0.07, 0.0, 0.05]], &[0.014], 8, STEEL, METAL); for s in [-1.0f32, 1.0] { let q: Vec<P> = [0.06f32, 0.066, 0.124, 0.13].iter().map(|x| [x * s, 0.0, 0.05]).collect(); tube(m, &q, &[0.04, 0.05, 0.05, 0.04], if far { 6 } else { 12 }, OWN, SATIN); } }
        // a shirt hung to be seen from in front: the hook at nothing
        SHOWN | SUIT => {
            let j = k == SUIT; let nn = if far { 8 } else { 30 }; let long = if j { 0.80 } else { 0.74 };
            let r: Vec<(f32, f32, f32, f32)> = [(0.0, 0.066, 0.05, 0.0), (0.018, 0.115, 0.062, 0.0), (0.06, 0.198, 0.075, 0.0), (0.12, 0.225, 0.088, 0.01), (0.26, 0.218, 0.095, 0.03), (0.5, if j { 0.2 } else { 0.212 }, 0.086, 0.055), (0.76, 0.215, 0.082, 0.08), (0.985, 0.226, 0.08, 0.1), (1.0, 0.222, 0.074, 0.1)].iter().step_by(if far { 2 } else { 1 }).map(|q| (-0.085 - q.0 * long, q.1, q.2, q.3)).collect();
            trunk(m, &r, nn, OWN, GARMENT);
            for s in [-1.0f32, 1.0] { let e = if j { -0.66 } else { -0.33 }; sleeve(m, s, &[([0.12, 0.0, -0.165], 0.05), ([0.19, 0.0, -0.182], 0.06), ([0.24, 0.0, -0.225], 0.066), ([0.272, 0.006, if j { -0.4 } else { -0.27 }], if j { 0.055 } else { 0.066 }), ([0.285, 0.012, e], if j { 0.046 } else { 0.07 })], if far { 5 } else { 14 }, OWN, GARMENT); if j && !far { for i in 0..3 { m.block([0.285 * s, 0.056, e + 0.02 + i as f32 * 0.02], X, 0.008, 0.005, 0.008, BLACK, GLOSS); } } }
            if j { dressed(m, &r, -0.092, if far { 2 } else { 6 }); if !far { for s in [-1.0f32, 1.0] { m.block([0.12 * s, chest(&r, 0.12, -0.56) - 0.002, -0.58], X, 0.12, 0.014, 0.035, OWN, GARMENT); } m.block([0.12, chest(&r, 0.12, -0.3) - 0.001, -0.31], X, 0.07, 0.008, 0.018, PALE, CLOTH); } }
            else if !far { let q: Vec<P> = (0..=16).map(|i| { let a = i as f32 / 16.0 * TAU; [a.cos() * 0.07, a.sin() * 0.053, -0.086 - 0.02 * a.sin().max(0.0)] }).collect(); tube(m, &q, &[0.007], 6, OWN, GARMENT); }
            hanger(m, -0.075, true);
        }
        // a dressed figure, headless, in the shop's off-white
        DUMMY | GOWN => {
            let g = k == GOWN; let nn = if far { 7 } else { 26 }; let body = [226, 222, 214]; let a8 = if far { 5 } else { 12 };
            lathe(m, [0.0; 3], &[(0.022, 0.17), (0.0, 0.18)], n + 6, STEEL, METAL); lid(m, [0.0, 0.0, 0.022], 0.17, n + 6, STEEL, METAL);
            lathe(m, [0.0, 0.0, 0.0], &[(1.545, 0.045), (1.52, 0.05), (1.46, 0.056), (1.43, 0.08)], n, body, SATIN); lid(m, [0.0, 0.0, 1.545], 0.045, n, [150, 120, 84], WOOD);
            if g { trunk(m, &[(1.43, 0.12, 0.066, 0.0), (1.37, 0.158, 0.088, 0.0), (1.25, 0.158, 0.112, 0.0), (1.09, 0.122, 0.09, 0.02), (0.98, 0.15, 0.108, 0.03), (0.84, 0.19, 0.14, 0.05), (0.62, 0.22, 0.17, 0.09), (0.42, 0.265, 0.205, 0.13), (0.415, 0.24, 0.185, 0.13)], nn, OWN, GARMENT); }
            else {
                trunk(m, &[(1.46, 0.072, 0.056, 0.0), (1.425, 0.13, 0.072, 0.0), (1.38, 0.192, 0.09, 0.0), (1.27, 0.205, 0.118, 0.01), (1.12, 0.18, 0.112, 0.04), (0.98, 0.178, 0.11, 0.05), (0.83, 0.188, 0.118, 0.07), (0.825, 0.17, 0.1, 0.05)], nn, OWN, GARMENT);
                for s in [-1.0f32, 1.0] { sleeve(m, s, &[([0.085, 0.0, 0.9], 0.092), ([0.09, 0.0, 0.76], 0.086), ([0.095, 0.012, 0.5], 0.064), ([0.1, 0.0, 0.2], 0.056), ([0.1, 0.0, 0.085], 0.06)], a8, dye([52, 60, 84], 0), GARMENT); }
            }
            for s in [-1.0f32, 1.0] {
                let e = if g { 0.44 } else { 0.72 };
                if g { sleeve(m, s, &[([0.075, 0.0, e], 0.052), ([0.078, 0.01, 0.36], 0.05), ([0.082, 0.0, 0.1], 0.03)], a8, body, SATIN); } 
                sleeve(m, s, &[([0.11, 0.0, 1.375], 0.046), ([0.17, 0.0, 1.355], 0.054), ([0.215, 0.0, 1.3], 0.057), ([0.236, 0.0, 1.16], 0.06)], a8, OWN, GARMENT);
                sleeve(m, s, &[([0.225, 0.0, 1.2], 0.041), ([0.246, 0.0, 1.08], 0.037), ([0.262, 0.03, 0.9], 0.027), ([0.262, 0.05, 0.84], 0.03), ([0.256, 0.062, 0.76], 0.016)], if far { 4 } else { 10 }, body, SATIN);
                if far { continue; }
                let q: Vec<Vec<P>> = [(0.095, 0.035, 0.04), (0.06, 0.042, 0.07), (0.03, 0.046, 0.12), (0.0, 0.044, 0.122)].iter().map(|q| soft([0.09 * s, 0.045, q.0 + 0.022], q.1, q.2, 12, 0.7)).collect(); skin(m, &q, if g { [30, 26, 28] } else { PALE }, LEATHER); cap(m, &q[0], if g { [30, 26, 28] } else { PALE }, LEATHER);
            }
        }
        BOLT => { lathe(m, [0.0; 3], &[(1.18, 0.06), (0.0, 0.06)], n + 2, OWN, GARMENT); lathe(m, [0.0; 3], &[(1.24, 0.018), (1.18, 0.018)], 8, [176, 146, 104], PAINT); lid(m, [0.0, 0.0, 1.18], 0.06, n + 2, OWN, CLOTH); }
        // a rack of colours to try
        TESTER => { m.block([0.0; 3], X, 0.3, 0.09, 0.03, BLACK, GLOSS); m.block([0.0, -0.03, 0.03], X, 0.3, 0.03, 0.03, BLACK, GLOSS); let c = [[176, 30, 52], [206, 84, 96], [120, 24, 44], [222, 130, 110], [150, 60, 90], [196, 40, 90], [90, 30, 34], [236, 160, 150]]; for j in 0..2 { for i in 0..8 { let p = [(i as f32 - 3.5) * 0.035, 0.018 - j as f32 * 0.048, 0.03 + j as f32 * 0.03]; if far { if i % 2 == 0 { m.block(p, X, 0.03, 0.014, 0.05, c[(i + j * 3) % 8], GLOSS); } continue; } lathe(m, p, &[(0.03, 0.008), (0.0, 0.008)], 8, STEEL, METAL); lathe(m, p, &[(0.055, 0.0015), (0.048, 0.006), (0.03, 0.006)], 8, c[(i + j * 3) % 8], SATIN); } } }
        TRAINER | BROGUE | PUMP | SLIDE => shoe(m, k, far),
        _ => {}
    }
    std::mem::take(m)
}

/// between the places of a table
fn along(t: &[(f32, f32)], y: f32) -> f32 { for w in t.windows(2) { if y <= w[1].0 { let k = ((y - w[0].0) / (w[1].0 - w[0].0)).clamp(0.0, 1.0); let k = k * k * (3.0 - 2.0 * k); return w[0].1 + (w[1].1 - w[0].1) * k; } } t[t.len() - 1].1 }
/// a stuffed thing: its foot's middle, half its width and depth and its whole height, how far its edge is rounded
pub fn pad(m: &mut Mesh, c: P, h: P, e: f32, n: usize, col: [u8; 3]) {
    let e = e.min(h[0] * 0.6).min(h[1] * 0.8); let r: Vec<Vec<P>> = [(1.0f32, e), (1.0 - e * 0.35 / h[2], e * 0.35), (1.0 - e / h[2], 0.0), (e * 0.8 / h[2], 0.0), (0.0, e * 0.5)].iter().map(|q| soft([c[0], c[1], c[2] + q.0 * h[2]], h[0] - q.1, h[1] - q.1, n, 0.36)).collect();
    skin(m, &r, col, LEATHER); cap(m, &r[0], col, LEATHER);
}
/// a lump: an ellipsoid whose skin stands in and out by `k`
pub fn lump(m: &mut Mesh, c: P, r: P, n: usize, q: usize, k: f32, seed: f32, col: [u8; 3], f: u8) {
    let v: Vec<Vec<P>> = (0..=q).map(|i| { let a = 0.05 + (PI - 0.1) * i as f32 / q as f32; (0..n).map(|j| { let b = j as f32 / n as f32 * TAU; let u = [a.sin() * b.cos(), a.sin() * b.sin(), a.cos()]; let s = 1.0 + k * ((u[0] * 5.1 + seed * 1.7).sin() * (u[1] * 4.3 + seed).cos() + 0.6 * (u[2] * 7.7 + u[0] * 6.1 + seed * 2.3).sin()); [c[0] + u[0] * r[0] * s, c[1] + u[1] * r[1] * s, c[2] + u[2] * r[2] * s] }).collect() }).collect(); skin(m, &v, col, f);
}
/// one shoe, its toe to who looks: half its width, how high it stands and how high its foot is by where along it; an opening with its lining; its sole
fn shoe(m: &mut Mesh, k: usize, far: bool) {
    let (a, b) = (-0.135f32, 0.145f32); let slim = match k { TRAINER => 1.0, BROGUE => 0.93, PUMP => 0.8, _ => 1.02 };
    let half = |y: f32| along(&[(-0.135, 0.012), (-0.122, 0.028), (-0.09, 0.034), (-0.03, 0.031), (0.05, 0.044), (0.09, 0.0445), (0.125, if k == PUMP { 0.022 } else { 0.034 }), (0.145, if k == PUMP { 0.006 } else { 0.013 })], y) * slim;
    let foot = |y: f32| match k { TRAINER => 0.026 + along(&[(-0.135, 0.006), (-0.04, 0.002), (0.08, 0.0), (0.145, 0.006)], y), BROGUE => along(&[(-0.135, 0.024), (-0.05, 0.022), (0.02, 0.008), (0.1, 0.007), (0.145, 0.012)], y), PUMP => along(&[(-0.135, 0.092), (-0.09, 0.088), (0.04, 0.012), (0.09, 0.005), (0.145, 0.008)], y), _ => 0.03 };
    let high = |y: f32| match k { TRAINER => along(&[(-0.135, 0.062), (-0.1, 0.066), (-0.04, 0.05), (0.0, 0.066), (0.05, 0.05), (0.1, 0.034), (0.145, 0.014)], y), BROGUE => along(&[(-0.135, 0.056), (-0.1, 0.058), (-0.04, 0.046), (0.0, 0.062), (0.05, 0.044), (0.1, 0.031), (0.145, 0.012)], y), PUMP => along(&[(-0.135, 0.05), (-0.08, 0.046), (0.0, 0.024), (0.06, 0.03), (0.1, 0.024), (0.145, 0.008)], y), _ => 0.0 };
    let (dark, pale) = ([30, 27, 26], [234, 232, 226]); let f = match k { TRAINER => GARMENT, _ => LEATHER };
    let (ny, na) = if far { (6, 5) } else { (22, 13) };
    if k != SLIDE {
        // (the upper, over from one edge of the sole to the other; where the foot goes in it turns down to the lining)
        let gape = |y: f32| match k { PUMP => along(&[(-0.128, 0.0), (-0.11, 0.8), (0.0, 0.86), (0.045, 0.6), (0.062, 0.0)], y), _ => along(&[(-0.126, 0.0), (-0.108, 0.62), (-0.04, 0.66), (-0.012, 0.5), (0.006, 0.0)], y) };
        let at = |i: usize, j: usize| -> (P, bool) { let y = a + (b - a) * i as f32 / ny as f32; let t = PI * j as f32 / na as f32; let (w, h) = (if i == 0 || i == ny { 0.0 } else { half(y) }, high(y)); let lean = if y < 0.0 { 0.80 } else { 1.0 }; let (c, s) = (t.cos(), t.sin().max(0.0)); let side = c.signum() * c.abs().powf(0.62); let up = s.powf(if y < 0.0 { 0.55 } else { 0.72 }); let x = side * w * (1.0 - (1.0 - lean) * up); let inn = gape(y) > 0.02 && side.abs() < gape(y); if inn { ([x * 0.92, y, foot(y) + 0.012], true) } else { ([x, y, foot(y) + up * h], false) } };
        let b0 = (m.pos.len() / 3) as u32;
        for i in 0..=ny { for j in 0..=na {
            let (p, inn) = at(i, j); let (u0, u1) = (at(i.saturating_sub(1), j).0, at((i + 1).min(ny), j).0); let (v0, v1) = (at(i, j.saturating_sub(1)).0, at(i, (j + 1).min(na)).0); let q = unit(cross(sub(u1, u0), sub(v0, v1)));
            // (toe cap, heel piece and tongue in the other colour on a trainer)
            let y = p[1]; let c = if inn { dark } else if k == TRAINER && (y > 0.108 || (y < -0.095 && p[2] < 0.075)) { pale } else { OWN }; m.vert(p, if q[2] < 0.0 && !inn { q.map(|v| -v) } else { q }, c, if inn { CLOTH } else { f });
        } }
        let w = na as u32 + 1; for i in 0..ny as u32 { for j in 0..na as u32 { let q = [b0 + i * w + j, b0 + i * w + j + 1, b0 + (i + 1) * w + j + 1, b0 + (i + 1) * w + j]; m.idx.extend([q[0], q[1], q[2], q[0], q[2], q[3], q[2], q[1], q[0], q[3], q[2], q[0]]); } }
    }
    // the sole round the same outline
    let rim = |out: f32, z: &dyn Fn(f32) -> f32| -> Vec<P> { let e = if far { 5 } else { 13 }; let mut v: Vec<P> = (0..=e).map(|i| { let y = a + (b - a) * i as f32 / e as f32; [half(y) + out, if i == 0 { y - out } else if i == e { y + out } else { y }, z(y)] }).collect(); let back: Vec<P> = v.iter().rev().map(|p| [-p[0], p[1], p[2]]).collect(); v.extend(back); v };
    let sole = |m: &mut Mesh, tops: &[(f32, f32)], c: [u8; 3], under: f32| { let r: Vec<Vec<P>> = tops.iter().map(|q| rim(q.0, &|y| (foot(y) + 0.003 - under * q.1).max(0.0005 * (1.0 - q.1)))).collect(); skin(m, &r, c, SATIN); let n = r[0].len(); for i in 0..n / 2 - 1 { let q = [r[0][i], r[0][i + 1], r[0][n - 2 - i], r[0][n - 1 - i]]; m.quad(q, c, SATIN); } };
    match k {
        TRAINER => { sole(m, &[(0.001, 0.0), (0.005, 0.12), (0.0065, 0.55), (0.004, 1.0)], pale, 0.036); if !far {
            for i in 0..5 { let y = 0.004 + i as f32 * 0.016; let z = foot(y) + high(y) + 0.0015; let w = 0.017 - i as f32 * 0.001; tube(m, &[[-w, y - 0.003, z - 0.007], [0.0, y, z], [w, y + 0.003, z - 0.007]], &[0.0028], 5, pale, CLOTH); }
            for s in [-1.0f32, 1.0] { for i in 0..2 { let q = |y: f32, z: f32| { let h = (z / high(y)).clamp(0.0, 0.98); [s * (half(y) * (1.0 - h.powf(3.2) * 0.45) + 0.0022), y, foot(y) + z] }; let y = 0.018 - i as f32 * 0.026; face(m, [[s * q(y, 0.008)[0], q(y, 0.008)[1], q(y, 0.008)[2]], [s * q(y + 0.012, 0.008)[0], y + 0.012, q(y + 0.012, 0.008)[2]], [s * q(y - 0.012, 0.034)[0], y - 0.012, q(y - 0.012, 0.034)[2]], [s * q(y - 0.024, 0.034)[0], y - 0.024, q(y - 0.024, 0.034)[2]]], -s, pale, LEATHER); } }
        } }
        BROGUE => { sole(m, &[(0.001, 0.0), (0.004, 0.2), (0.004, 1.0)], [44, 30, 22], 0.009); let r: Vec<Vec<P>> = [0.0235f32, 0.0].iter().map(|z| soft([0.0, -0.098, *z], 0.034 * slim, 0.038, 12, 0.6)).collect(); skin(m, &r, [30, 22, 18], SATIN); if !far { for i in 0..4 { let y = 0.002 + i as f32 * 0.013; let z = foot(y) + high(y) + 0.001; tube(m, &[[-0.012, y, z - 0.004], [0.0, y, z], [0.012, y, z - 0.004]], &[0.0016], 4, dark, CLOTH); } let q: Vec<P> = (0..=8).map(|i| { let x = (i as f32 / 4.0 - 1.0) * 0.8; let y = 0.092 - 0.012 * x * x; [x * half(y), y, foot(y) + high(y) * (1.0 - x * x).max(0.0).powf(0.36) + 0.0006] }).collect(); tube(m, &q, &[0.0012], 4, OWN, LEATHER); } }
        PUMP => { sole(m, &[(0.0, 0.0), (0.0015, 0.4), (0.0, 1.0)], [150, 34, 40], 0.006); tube(m, &[[0.0, -0.112, 0.092], [0.0, -0.118, 0.055], [0.0, -0.121, 0.0]], &[0.017, 0.008, 0.0055], if far { 4 } else { 8 }, OWN, LEATHER); }
        _ => { sole(m, &[(-0.004, 0.0), (0.0, 0.14), (0.001, 0.6), (-0.003, 1.0)], [38, 36, 38], 0.03); let e = if far { 4 } else { 12 }; let g = |i: usize, y: f32, o: f32| { let t = PI * i as f32 / e as f32; [t.cos() * (half(y) + 0.003 + o), y, 0.024 + t.sin().max(0.0).powf(0.7) * (0.042 + o - (y - 0.03) * 0.18)] }; for i in 0..e { for (o, back) in [(0.0f32, false), (-0.004, true)] { let q = [g(i, 0.0, o), g(i, 0.085, o), g(i + 1, 0.085, o), g(i + 1, 0.0, o)]; m.quad(if back { [q[3], q[2], q[1], q[0]] } else { q }, OWN, LEATHER); } } }
    }
}
