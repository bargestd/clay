//! The food court in the open (Kobina, 30 Dec 2026, with a video of the real one: "it's too occupied ... keep the umbrellas but only about 4. them look at the
//! pavement of ground, the water feature, the wall cladding and pillar protruding stone"): an open floor of blocks, the jets' pale pad in its middle, stone
//! pillars round it, clipped trees and hedges, cast benches; four tables under parasols down one side, a few in the open down the other.
//! Its places are in the court's own metres: x along its long side, y to the left of it, from its middle.
use super::{finish::*, fit::{inside, ring, Fit, Rng, Spot}, food::{self, lid, turned}, home, stock, Mall, Mesh, P, WAY};
use std::f32::consts::{PI, TAU};
use wasm_bindgen::prelude::*;

/// a pillar's side (m); a band of its stone, four courses, stands on the bands the shader draws (src/surface/ledge.ts: every 0.15 m of height)
pub const PILLAR: f32 = 0.66; const BAND: f32 = 0.15;
const STONE: [u8; 3] = [150, 147, 141]; const CAST: [u8; 3] = [196, 190, 176]; const CREAM: [u8; 3] = [216, 206, 184]; const STEEL: [u8; 3] = [176, 178, 182]; const SOIL: [u8; 3] = [62, 46, 34];

/// the four sides of a square standing on a place
pub fn round(p: P, d: [f32; 2], r: f32) -> Vec<[f32; 4]> { let q = [(-r, -r), (r, -r), (r, r), (-r, r)].map(|(x, y)| [p[0] + d[0] * x - d[1] * y, p[1] + d[1] * x + d[0] * y]); (0..4).map(|i| { let e = q[(i + 1) % 4]; [q[i][0], q[i][1], e[0], e[1]] }).collect() }
/// how far a band of stones stands out or back, always the same for the same one
fn out(a: i32, b: i32) -> f32 { let mut x = (a.wrapping_mul(374_761_393) ^ b.wrapping_mul(668_265_263)) as u32; x = (x ^ (x >> 13)).wrapping_mul(1_274_126_177); ((x ^ (x >> 16)) & 0xffff) as f32 / 65_535.0 }
/// stone laid up round a block: each band its own size, so the corners are broken as laid stones' are
fn stacked(m: &mut Mesh, p: P, d: [f32; 2], w: f32, dep: f32, top: f32, seed: i32) {
    let first = ((p[2] - 0.05) / BAND).floor() as i32; let last = ((p[2] + top) / BAND).ceil() as i32;
    for k in first..last {
        let z = (k as f32 * BAND).max(p[2] - 0.05); let h = ((k + 1) as f32 * BAND).min(p[2] + top) - z; if h <= 0.0 { continue; }
        let j = |i: i32| (out(k * 7 + i, seed) - 0.5) * 0.026;
        let c = [p[0] + d[0] * j(0) * 0.5 - d[1] * j(1) * 0.5, p[1] + d[1] * j(0) * 0.5 + d[0] * j(1) * 0.5, z];
        m.block(c, d, w + j(2), dep + j(3), h, STONE, LEDGE);
    }
}
/// a pillar from the floor to the roof, and its steel light, a tube that shines up and down
pub fn pillar(m: &mut Mesh, p: P, d: [f32; 2]) { stacked(m, p, d, PILLAR, PILLAR, WAY - 0.3, (p[0] * 10.0) as i32 ^ ((p[1] * 10.0) as i32) << 8); let s = Spot { o: p, d }; light(m, &s, 0.0, PILLAR * 0.5, 2.55); light(m, &Spot { o: p, d: [-d[0], -d[1]] }, 0.0, PILLAR * 0.5, 2.55); }
fn light(m: &mut Mesh, s: &Spot, x: f32, y: f32, z: f32) {
    s.boxed(m, x, y + 0.03, z + 0.12, 0.06, 0.08, 0.08, STEEL, ANODISED); let c = s.at(x, y + 0.105, z);
    turned(m, c, &[(0.32, 0.052), (0.32, 0.055), (0.0, 0.055), (0.0, 0.050), (0.02, 0.048)], 12, STEEL, ANODISED);
    lid(m, [c[0], c[1], c[2] + 0.318], 0.05, 12, [255, 226, 178], LAMP); let r = ring([c[0], c[1], c[2] + 0.012], 0.049, 0.049, 12, 0.0, 0.0); for k in 1..11 { m.tri(r[0], r[k + 1], r[k], [255, 226, 178], LAMP); }
}
impl Mall {
    pub(crate) fn court_frame(&self) -> Spot { let g = &self.court_ring; let n = g.len() as f32; let c = [g.iter().map(|p| p[0]).sum::<f32>() / n, g.iter().map(|p| p[1]).sum::<f32>() / n]; let l = (g[2][0] - g[1][0]).hypot(g[2][1] - g[1][1]); Spot { o: [c[0], c[1], self.floor(c[0], c[1])], d: [(g[2][0] - g[1][0]) / l, (g[2][1] - g[1][1]) / l] } }
    /// what holds the roof round the court: where, and the way that side runs
    pub(crate) fn court_posts(&self) -> Vec<(P, [f32; 2])> {
        let g = &self.court_ring; let mut v = Vec::new();
        for i in 0..g.len() { let (a, b) = (g[i], g[(i + 1) % g.len()]); let l = (b[0] - a[0]).hypot(b[1] - a[1]); let d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; let n = (l / 6.0).round().max(1.0) as usize;
            for k in 0..n { let t = l * k as f32 / n as f32; let (x, y) = (a[0] + d[0] * t + d[1] * 0.15, a[1] + d[1] * t - d[0] * 0.15); v.push(([x, y, self.floor(x, y)], d)); } }
        v
    }
}
/// a flat piece lying on the floor, `z` over it
fn flat(m: &mut Mesh, s: &Spot, x: f32, y: f32, z: f32, w: f32, dep: f32, c: [u8; 3], f: u8) { let q = [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0f32)].map(|(i, j)| s.at(x + i * w * 0.5, y + j * dep * 0.5, z)); m.quad(q, c, f); }
/// the jets' pad, half as long and half as wide as this; the jets themselves are the fountains' (src/mall/index.ts `jets`)
pub const PAD: [f32; 2] = [4.0, 2.0]; pub const JETS: [usize; 2] = [8, 4];
fn pad(m: &mut Mesh, s: &Spot, r: &mut Rng) {
    let [w, h] = PAD;
    // its border of pale slabs, the drain round it, the pad, each laid with open joints over what is dark under them
    flat(m, s, 0.0, 0.0, 0.002, w * 2.0 + 1.5, h * 2.0 + 1.5, [58, 54, 48], CONCRETE);
    let slab = |m: &mut Mesh, x: f32, y: f32, a: f32, b: f32, z: f32, r: &mut Rng| { let k = 0.94 + 0.08 * r.f(); flat(m, s, x, y, z, a - 0.006, b - 0.006, CREAM.map(|c| (c as f32 * k) as u8), CONCRETE); };
    for i in 0..8 { for j in 0..4 { slab(m, -w + 0.5 + i as f32, -h + 0.5 + j as f32, 1.0, 1.0, 0.005, r); } }
    let (bw, bh) = (w + 0.45, h + 0.45);
    for side in [-1.0f32, 1.0] { for i in 0..9 { let a = 2.0 * (bw + 0.3) / 9.0; slab(m, -bw - 0.3 + a * (i as f32 + 0.5), side * bh, a, 0.6, 0.006, r); } for j in 0..4 { let a = 2.0 * (bh - 0.3) / 4.0; slab(m, side * bw, -bh + 0.3 + a * (j as f32 + 0.5), 0.6, a, 0.006, r); } }
    // (the drain's grating: a flat ring, its bars and its channel drawn in depth: src/surface/grate.ts)
    let ring = |k: usize, by: f32| { let c = [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0f32)][k % 4]; s.at(c.0 * (w + by), c.1 * (h + by), 0.007) };
    for k in 0..4 { m.quad([ring(k, 0.15), ring(k + 1, 0.15), ring(k + 1, 0.0), ring(k, 0.0)], [104, 101, 98], GRATE); }
    // the nozzles, sunk in their steel rings
    for i in 0..JETS[0] { for j in 0..JETS[1] { let c = jet(i, j); let p = s.at(c[0], c[1], 0.007); lid(m, p, 0.062, 12, STEEL, CHROME); lid(m, [p[0], p[1], p[2] + 0.001], 0.034, 10, [22, 24, 26], PAINT); lid(m, [p[0], p[1], p[2] + 0.002], 0.014, 8, STEEL, CHROME); } }
}
/// a jet's place on the pad (the fountains' own grid: src/data/waterFeatures.ts `deck`)
fn jet(i: usize, j: usize) -> [f32; 2] { [-PAD[0] + 2.0 * PAD[0] / JETS[0] as f32 * (i as f32 + 0.5), -PAD[1] + 2.0 * PAD[1] / JETS[1] as f32 * (j as f32 + 0.5)] }

/// a cast bench: a slab on two legs of its own thickness, square at every corner, inside and out; `stone`: laid stone under it
fn bench(f: &mut Fit, m: &mut Mesh, s: &Spot, w: f32, stone: bool) {
    let (h, dep, t) = (0.45, 0.52, 0.10); let (half, e) = (w * 0.5, dep * 0.5);
    let line = |x: f32, z: f32| [[-x, 0.0], [-x, z], [x, z], [x, 0.0f32]]; let (o, i) = (line(half, h), line(half - t, h - t)); let q = |a: [f32; 2], y: f32| s.at(a[0], y, a[1]);
    for k in 0..3 {
        m.quad([q(o[k], -e), q(o[k + 1], -e), q(o[k + 1], e), q(o[k], e)], CAST, CONCRETE); m.quad([q(i[k], e), q(i[k + 1], e), q(i[k + 1], -e), q(i[k], -e)], CAST, CONCRETE);
        m.quad([q(i[k], -e), q(i[k + 1], -e), q(o[k + 1], -e), q(o[k], -e)], CAST, CONCRETE); m.quad([q(o[k], e), q(o[k + 1], e), q(i[k + 1], e), q(i[k], e)], CAST, CONCRETE);
    }
    if stone { stacked(m, s.o, s.d, w - t * 2.0 - 0.01, dep - 0.10, h - t, 5); }
    f.stop(s, 0.0, 0.0, w, dep);
}
/// a low planter: laid stone, a cast coping, a clipped hedge in it
fn planter(f: &mut Fit, m: &mut Mesh, greens: &mut Vec<Green>, s: &Spot, w: f32, dep: f32, r: &mut Rng) {
    let h = 0.45; let wall = 0.16;
    for (x, y, a, b) in [(0.0, -dep * 0.5 + wall * 0.5, w, wall), (0.0, dep * 0.5 - wall * 0.5, w, wall), (-w * 0.5 + wall * 0.5, 0.0, wall, dep - wall * 2.0), (w * 0.5 - wall * 0.5, 0.0, wall, dep - wall * 2.0)] {
        stacked(m, s.at(x, y, 0.0), s.d, a, b, h - 0.07, (x * 31.0) as i32 + (y * 57.0) as i32); let (ca, cb) = if a > b { (a + 0.07, b + 0.07) } else { (a + 0.07, b - 0.0) }; m.block(s.at(x, y, h - 0.07), s.d, ca, cb, 0.07, CAST, CONCRETE);
    }
    flat(m, s, 0.0, 0.0, h - 0.09, w - wall, dep - wall, SOIL, CARPET);
    let n = ((w - 0.5) / 0.9).round().max(1.0) as usize; let step = (w - 0.5) / n as f32;
    for i in 0..n { greens.push(Green { kind: HEDGE, p: s.at(-(w - 0.5) * 0.5 + step * (i as f32 + 0.5), 0.0, h - 0.09), d: s.d, turn: if r.f() < 0.5 { PI } else { 0.0 }, size: [step, 0.92 + 0.12 * r.f(), (dep - 0.42) / 0.7] }); s.boxed(m, -(w - 0.5) * 0.5 + step * (i as f32 + 0.5), 0.0, h - 0.1, step + 0.002, (dep - 0.42) * 0.80, 0.40, [30, 46, 18], CARPET); }
    f.stop(s, 0.0, 0.0, w, dep);
}
/// a tree in the paving: a square of cast concrete, the round hole of earth in it
fn tree(f: &mut Fit, m: &mut Mesh, greens: &mut Vec<Green>, s: &Spot, size: f32, r: &mut Rng) {
    let half = 0.65; let hole = 0.40; let n = 24usize;
    let edge = |a: f32| { let (c, q) = (a.cos(), a.sin()); let k = half / c.abs().max(q.abs()); [c * k, q * k] };
    for k in 0..n { let (a, b) = (k as f32 / n as f32 * TAU + PI * 0.25, (k + 1) as f32 / n as f32 * TAU + PI * 0.25); let (ea, eb) = (edge(a), edge(b)); let (ia, ib) = ([a.cos() * hole, a.sin() * hole], [b.cos() * hole, b.sin() * hole]);
        m.quad([s.at(ia[0], ia[1], 0.03), s.at(ea[0], ea[1], 0.03), s.at(eb[0], eb[1], 0.03), s.at(ib[0], ib[1], 0.03)], [206, 188, 158], CONCRETE); m.quad([s.at(ea[0], ea[1], 0.0), s.at(eb[0], eb[1], 0.0), s.at(eb[0], eb[1], 0.03), s.at(ea[0], ea[1], 0.03)], [206, 188, 158], CONCRETE); m.quad([s.at(ib[0], ib[1], 0.003), s.at(ia[0], ia[1], 0.003), s.at(ia[0], ia[1], 0.03), s.at(ib[0], ib[1], 0.03)], [150, 138, 118], CONCRETE); }
    lid(m, s.at(0.0, 0.0, 0.004), hole, n, SOIL, CARPET);
    // (the tree itself is one of Eden Tree's: src/mall/green.ts)
    let which = greens.iter().filter(|g| g.kind < HEDGE).count() % HEDGE; greens.push(Green { kind: which, p: s.at(0.0, 0.0, -0.02), d: s.d, turn: r.f() * TAU, size: [size; 3] });
    for e in round(s.at(0.0, 0.0, 0.0), s.d, 0.15) { f.solids.push(e); }
}

/// the court: an open floor, and what stands round it
pub fn court(m0: &Mall, seed: u32) -> (Fit, Vec<Green>) {
    let mut f = Fit::empty(); let mut r = Rng::new(seed); let mut m = Mesh::default(); let mut greens = Vec::new();
    let s = m0.court_frame(); let g = &m0.court_ring;
    let at = |x: f32, y: f32, turn: f32| -> Spot { let p = s.at(x, y, 0.0); let (sn, cs) = turn.sin_cos(); Spot { o: [p[0], p[1], m0.floor(p[0], p[1])], d: [s.d[0] * cs - s.d[1] * sn, s.d[1] * cs + s.d[0] * sn] } };
    pad(&mut m, &s, &mut r);
    // the four parasols, down the long side by the counters, each over its table
    let (a, b) = (g[2], g[3]); let l = (b[0] - a[0]).hypot(b[1] - a[1]); let d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; let side = |t: f32, into: f32| -> Spot { let p = [a[0] + d[0] * t - d[1] * into, a[1] + d[1] * t + d[0] * into]; Spot { o: [p[0], p[1], m0.floor(p[0], p[1])], d } };
    let eat = [food::BURGER, food::PIZZA, food::BUCKET, food::PLATE]; let black = [34, 34, 37];
    for (i, c) in [[196u8, 44, 34], [236, 156, 30], [30, 84, 150], [38, 120, 82]].iter().enumerate() {
        let q = side(10.6 + i as f32 * 4.6, 3.5 + if i % 2 == 0 { 0.0 } else { 0.35 }); food::table(&mut f, &q, 4, black, &eat, &mut r);
        // (its lamp, a ring under the cloth)
        let o = q.o; turned(&mut m, o, &[(2.29, 0.03), (2.23, 0.13), (2.22, 0.13)], 10, [34, 34, 38], METAL); let w = ring([o[0], o[1], o[2] + 2.225], 0.12, 0.12, 10, 0.0, 0.0); for k in 1..9 { m.tri(w[0], w[k + 1], w[k], [255, 214, 150], LAMP); }
        f.lamps.extend([o[0], o[1], o[2] + 2.2]);
        f.put(stock::FIRST_MESH + stock::PARASOL + [0, 2, 1, 0][i], &q, 0.0, 0.0, 0.0, r.f() * 6.0, 1.09, *c);
    }
    // tables in the open by the hall's side, close to the pillars
    for (x, y) in [(-6.6, 4.4), (-3.4, 8.2), (-0.2, 12.0), (1.6, 15.6), (12.2, -9.6), (15.0, -8.6)] { let q = at(x, y, 0.2); if inside(g, q.o[0], q.o[1]) < 1.5 { continue; } food::table(&mut f, &q, 4, black, &eat, &mut r); }
    // the trees, the planters, the benches round the pad
    for (x, y, k) in [(-7.0, -6.6, 1.08), (-1.0, -7.4, 0.92), (5.0, -7.4, 1.0), (10.6, -6.0, 0.95), (-8.2, -0.4, 1.0), (1.4, 7.2, 1.04), (4.6, 12.4, 0.94)] { let q = at(x, y, 0.0); tree(&mut f, &mut m, &mut greens, &q, k, &mut r); }
    for (x, y, w) in [(-4.2, -11.0, 5.2), (4.4, -11.0, 5.2)] { planter(&mut f, &mut m, &mut greens, &at(x, y, 0.0), w, 1.0, &mut r); }
    for (x, y, w, t, k) in [(-2.4, -4.7, 1.9, 0.0, false), (2.4, -4.7, 1.9, 0.0, true), (-2.4, 4.7, 1.9, 0.0, false), (2.4, 4.7, 1.9, 0.0, false), (7.0, 0.0, 1.9, PI * 0.5, true)] { bench(&mut f, &mut m, &at(x, y, t), w, k); }
    // covers in the paving
    for (x, y) in [(-9.0, -8.6), (8.6, -8.9), (-6.0, 1.9), (6.9, 5.4)] { flat(&mut m, &s, x, y, 0.002, 0.72, 0.72, [70, 66, 60], CONCRETE); flat(&mut m, &s, x, y, 0.004, 0.64, 0.64, [196, 188, 172], CONCRETE); for k in [-0.22f32, 0.22] { flat(&mut m, &s, x + k, y, 0.005, 0.05, 0.10, [60, 60, 62], METAL); } }
    // the pillars' lights, by night
    for (p, d) in m0.court_posts() { for k in [1.0f32, -1.0] { let y = (PILLAR * 0.5 + 0.105) * k; f.lamps.extend([p[0] - d[1] * y, p[1] + d[0] * y, p[2] + 2.54]); } }
    let _ = home::BENCH;
    f.room = m;
    (f, greens)
}

// ------------------------------------------------------------------ what is green
/// a clipped plant: which, where its foot (a hedge) or its middle (a crown) is, how it is turned, how large along, up and across
#[derive(Clone, Copy)]
pub struct Green { kind: usize, p: P, d: [f32; 2], turn: f32, size: [f32; 3] }
/// the first three kinds are the trees Eden Tree grew (tools/mall/trees.mjs)
const HEDGE: usize = 3;
/// a point on a metre of hedge (a box, no ends), and the way out there
fn on(r: &mut Rng) -> (P, P) {
    let (w, h) = (0.35, 0.48); let u = r.f() * (2.0 * h + 2.0 * w); let x = r.f() - 0.5;
    if u < h { ([x, -w, u], [0.0, -0.96, 0.28]) } else if u < 2.0 * h { ([x, w, u - h], [0.0, 0.96, 0.28]) } else { ([x, u - 2.0 * h - w, h], [0.0, 0.0, 1.0]) }
}
/// a metre of clipped hedge's leaves: sprays from the trees' own pictures (public/mall/green.webp, tools/mall/green.py) laid over its skin, `share` of them, each larger the fewer there are.
/// Nine numbers a corner, three's axes: place, the way it is lit (the plant's own, not the card's), its spot on the picture, how much light reaches it
#[wasm_bindgen]
pub fn hedge(share: f32) -> Vec<f32> {
    let mut r = Rng::new(92); let n = (150.0 * share.clamp(0.1, 1.0)) as usize; let grow = share.clamp(0.1, 1.0).powf(-0.5); let mut v = Vec::with_capacity(n * 36);
    for _ in 0..n {
        let (p, q) = on(&mut r); let size = 0.23 * (0.75 + 0.5 * r.f()) * grow * 0.5; let deep = r.f();
        // (it lies along the skin, tipped any way by up to half a right angle)
        let tip = super::unit([q[0] + (r.f() - 0.5) * 1.3, q[1] + (r.f() - 0.5) * 1.3, q[2] + (r.f() - 0.5) * 1.3]); let a = r.f() * TAU; let h = if tip[2].abs() > 0.9 { [1.0, 0.0, 0.0] } else { [0.0, 0.0, 1.0] };
        let t0 = super::unit(super::cross(h, tip)); let b0 = super::cross(tip, t0); let (sn, cs) = a.sin_cos(); let t = [0, 1, 2].map(|k| t0[k] * cs + b0[k] * sn); let b = [0, 1, 2].map(|k| b0[k] * cs - t0[k] * sn);
        let c = [0, 1, 2].map(|k| p[k] - q[k] * (0.07 * deep + 0.02)); let low = (p[2] / 0.45).clamp(0.0, 1.0);
        let shade = (0.80 + 0.20 * low) * (1.0 - 0.38 * deep) * (0.9 + 0.2 * r.f());
        // (three pictures, side by side)
        let cell = (r.f() * 3.0).min(2.0) as usize as f32;
        for (i, j) in [(-1.0f32, -1.0f32), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)] { let e = [0, 1, 2].map(|k| c[k] + (t[k] * i + b[k] * j) * size); v.extend([e[0], e[2], -e[1], q[0], q[2], -q[1], (cell + 0.5 + i * 0.49) / 3.0, 0.5 + j * 0.49, shade]); }
    }
    v
}
#[wasm_bindgen]
impl Mall {
    /// where the plants of a kind stand: a matrix each (three's axes)
    pub fn green_places(&self, kind: usize) -> Vec<f32> {
        self.greens.iter().filter(|g| g.kind == kind).flat_map(|g| { let a = g.d[1].atan2(g.d[0]) + g.turn; let (sn, cs) = a.sin_cos(); let [x, z, y] = g.size; [cs * x, 0.0, -sn * x, 0.0, 0.0, z, 0.0, 0.0, sn * y, 0.0, cs * y, 0.0, g.p[0], g.p[2], -g.p[1], 1.0] }).collect()
    }
    /// the jets' pad: its middle (east, north, up), the way its long side runs (rad, anticlockwise from east), its size, its jets along and across
    pub fn court_pad(&self) -> Vec<f32> { let s = self.court_frame(); vec![s.o[0], s.o[1], s.o[2], s.d[1].atan2(s.d[0]), PAD[0] * 2.0, PAD[1] * 2.0, JETS[0] as f32, JETS[1] as f32] }
}
