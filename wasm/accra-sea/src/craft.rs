//! The fishing canoes, whole and broken, and the jet skis, as the props kit's material draws them (src/render/kit/material.ts), each at
//! three levels of detail: near, middle and far (levels.rs picks between them). One call a model and a level, in the place worker
//! (src/render/craft.ts), once a session. The canoes were TypeScript until 23 Dec 2026 (src/render/kit/models.ts).
//!
//! A canoe's hull is its section (`section`, the same as models.ts canoeSection, by which her flags, her volume in the water and the
//! boats that take on water go) at stations along her and rows round her, her normals the section's own, so what a level has fewer of
//! is corners in her outline and nothing else. Her painted sides are the hull's own planks with a picture over them (one surface: a
//! second skin over the first showed the hull through it in a dotted line). Her motor and the jet skis are models from outside, brought
//! down by Kobina's remesher and packed by tools/models/craftpack.mjs (public/textures/craft.bin): without the pack a canoe has none.
//!
//! Her model: x along her (her bow at -x), y up, z across; metres. Texture coordinates as the kit's: metres over the layer's tile.
use crate::hull::STATIONS;
use std::f64::consts::PI;

type V = [f64; 3];

/// a canoe's length and half her beam (models.ts CANOE_LN, CANOE_B)
pub const LONG: f64 = 14.0;
/// the posts at her ends: how far inside her end each stands, how far out from there it goes, half its width (m)
const POST_IN: f64 = 0.04;
const POST_OUT: f64 = 0.085;
const POST_HALF: f64 = 0.0935;
const WIDE: f64 = 1.05;
/// the inside of her planks against their outside: how much narrower, how much higher (m)
const IN_Z: f64 = 0.94;
const IN_Y: f64 = 0.04;
/// how far down her side the painted band goes (of the half round from gunwale to gunwale), and from where to where along her
const BAND: f64 = 0.36;
const BAND_FROM: f64 = 0.1;
const BAND_TO: f64 = 0.9;

/// the kit's layers (src/render/kit/build.ts L), their tiles (m), and where the craft's own pictures begin (material.ts)
const TIMBER: usize = 5;
const PAINTED: usize = 6;
const PLASTIC: usize = 7;
const FABRIC: usize = 8;
const RUBBER: usize = 9;
const TILE: [f64; 13] = [1.5, 1.5, 1.2, 1.2, 1.5, 2.0, 1.5, 1.0, 0.6, 0.5, 2.0, 1.0, 1.2];
const CRAFT: usize = 32;
/// the layer of the craft's pictures with the first two of the canoes' painted sides
const BANDS: usize = 5;
/// the canoes' hull colours, by design
const TINTS: [u32; 4] = [0x1f6fb5, 0xc23b22, 0x2e8b4a, 0xe8b820];

pub const LEVELS: usize = 3;
/// what there is to make
pub const CANOE: u32 = 0;
pub const BOW: u32 = 1;
pub const STERN: u32 = 2;
pub const BROKEN: u32 = 3;
pub const JET: u32 = 4;
/// from how far off (m) a model's middle and far levels are drawn: where the steps they were brought down by first show nothing on a
/// screen 1080 high (tools/models/stepdown.mjs; the motor's middle from 9 m, the hull's corners from 16)
pub fn far(kind: u32) -> [f32; LEVELS - 1] { if kind == JET { [9.0, 35.0] } else { [16.0, 60.0] } }

/// a canoe's section at t along her (0 bow, 1 stern), a round it from the +z gunwale (0 to pi): (z, y)
pub fn section(t: f64, a: f64) -> [f64; 2] {
    const D: f64 = 0.95;
    let half = WIDE * (PI * t.clamp(0.001, 0.999)).sin().powf(0.55).max(0.07);
    let e = 2.0 * t - 1.0;
    let (depth, sheer) = (D * (1.0 + 0.55 * e.powi(4)), 0.45 * e.powi(6));
    [a.cos() * half, sheer + depth * (1.0 - a.sin() * 0.95) + 0.05 - depth * 0.05]
}
fn x_of(t: f64) -> f64 { (t - 0.5) * LONG }

fn sub(a: V, b: V) -> V { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn add(a: V, b: V) -> V { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
fn mul(a: V, s: f64) -> V { [a[0] * s, a[1] * s, a[2] * s] }
fn dot(a: V, b: V) -> f64 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn cross(a: V, b: V) -> V { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn unit(a: V) -> V { mul(a, 1.0 / dot(a, a).sqrt().max(1e-12)) }
fn lerp(a: V, b: V, t: f64) -> V { add(a, mul(sub(b, a), t)) }

/// a colour as it reads (sRGB) to light
fn light(hex: u32) -> [f64; 3] {
    [16, 8, 0].map(|s| { let c = ((hex >> s) & 255) as f64 / 255.0; if c <= 0.04045 { c / 12.92 } else { ((c + 0.055) / 1.055).powf(2.4) } })
}
fn bytes(c: [f64; 3]) -> [u8; 3] { c.map(|v| (v.min(1.0) * 255.0).round() as u8) }

/// what a face is made of: the four numbers of the kit's `aKit` (a layer; for the kit's: how much takes the paint, metal, glow; for a
/// picture of the craft's: whose normals, how rough) and its colour
#[derive(Clone, Copy)]
struct Surf { kit: [u8; 4], tile: f64, colour: [u8; 3] }
fn surf(layer: usize, paint: bool, tint: u32) -> Surf {
    Surf { kit: [layer as u8, if paint { 255 } else { 0 }, 0, 0], tile: TILE[layer], colour: bytes(light(tint)) }
}
fn timber(tint: u32) -> Surf { surf(TIMBER, false, tint) }

/// a turn and a move
#[derive(Clone, Copy)]
struct Frame { x: V, y: V, z: V, at: V }
const STILL: Frame = Frame { x: [1.0, 0.0, 0.0], y: [0.0, 1.0, 0.0], z: [0.0, 0.0, 1.0], at: [0.0; 3] };
impl Frame {
    /// at `p`, turned about x, then y, then z of its own (three.js' Euler XYZ)
    fn new(p: V, rx: f64, ry: f64, rz: f64) -> Frame {
        let ((sa, a), (sb, b), (sc, c)) = (rx.sin_cos(), ry.sin_cos(), rz.sin_cos());
        Frame { x: [b * c, a * sc + sa * sb * c, sa * sc - a * sb * c], y: [-b * sc, a * c - sa * sb * sc, sa * c + a * sb * sc], z: [sb, -sa * b, a * b], at: p }
    }
    fn way(&self, v: V) -> V { add(add(mul(self.x, v[0]), mul(self.y, v[1])), mul(self.z, v[2])) }
    fn to(&self, p: V) -> V { add(self.way(p), self.at) }
}

/// a model as the kit's material draws it
pub struct Mesh {
    pub at: Vec<f32>,
    pub normal: Vec<f32>,
    pub colour: Vec<u8>,
    pub uv: Vec<f32>,
    pub kit: Vec<u8>,
    pub index: Vec<u16>,
    /// its box, but for what is hung on it (`bare`): a canoe's motor is not what she stands on
    pub lo: [f32; 3],
    pub hi: [f32; 3],
    bare: bool,
    frame: Frame,
}

impl Mesh {
    fn new() -> Mesh { Mesh { at: vec![], normal: vec![], colour: vec![], uv: vec![], kit: vec![], index: vec![], lo: [f32::INFINITY; 3], hi: [f32::NEG_INFINITY; 3], bare: false, frame: STILL } }
    fn put(&mut self, p: V, n: V, uv: [f64; 2], s: &Surf) -> usize {
        let (p, n) = (self.frame.to(p), self.frame.way(n));
        for e in 0..3 {
            self.at.push(p[e] as f32);
            self.normal.push(n[e] as f32);
            if !self.bare { self.lo[e] = self.lo[e].min(p[e] as f32); self.hi[e] = self.hi[e].max(p[e] as f32); }
        }
        self.colour.extend(s.colour);
        self.uv.extend([uv[0] as f32, uv[1] as f32]);
        self.kit.extend(s.kit);
        self.at.len() / 3 - 1
    }
    fn place(&self, i: usize) -> V { [0, 1, 2].map(|e| self.at[i * 3 + e] as f64) }
    fn facing(&self, i: usize) -> V { [0, 1, 2].map(|e| self.normal[i * 3 + e] as f64) }
    /// a triangle, wound the way its corners face; none where it has no size (a hull's rows past her break)
    fn tri(&mut self, a: usize, b: usize, c: usize) {
        let (p, q, r) = (self.place(a), self.place(b), self.place(c));
        let n = cross(sub(q, p), sub(r, p));
        if dot(n, n) < 1e-13 { return; }
        let to = add(add(self.facing(a), self.facing(b)), self.facing(c));
        let (b, c) = if dot(n, to) < 0.0 { (c, b) } else { (b, c) };
        self.index.extend([a as u16, b as u16, c as u16]);
    }
    /// four corners in a row round it, cut along the shorter way across
    fn quad(&mut self, a: usize, b: usize, c: usize, d: usize) {
        let far = |i: usize, j: usize| { let v = sub(self.place(i), self.place(j)); dot(v, v) };
        if far(a, c) <= far(b, d) + 1e-9 { self.tri(a, b, c); self.tri(a, c, d); } else { self.tri(a, b, d); self.tri(b, c, d); }
    }
    /// a flat face from its corners in a row, its texture by the way it faces (build.ts 'box')
    fn face(&mut self, p: &[V], n: V, s: &Surf) {
        let (n, f) = (unit(n), self.frame);
        let w = f.way(n).map(f64::abs);
        let k: Vec<usize> = p.iter().map(|&q| {
            let g = f.to(q);
            let uv = if w[1] >= w[0] && w[1] >= w[2] { [g[0], g[2]] } else if w[0] >= w[2] { [g[2], -g[1]] } else { [g[0], -g[1]] };
            self.put(q, n, [uv[0] / s.tile, uv[1] / s.tile], s)
        }).collect();
        if k.len() == 4 { self.quad(k[0], k[1], k[2], k[3]); } else { for i in 1..k.len() - 1 { self.tri(k[0], k[i], k[i + 1]); } }
    }
    /// a box about `f`'s middle, half as long as `h` along each of its ways; `sides`: which of its faces (+x -x +y -y +z -z)
    fn boxed(&mut self, f: Frame, h: V, s: &Surf, sides: u8) {
        let was = self.frame;
        self.frame = Frame { x: was.way(f.x), y: was.way(f.y), z: was.way(f.z), at: was.to(f.at) };
        for k in 0..6 {
            if sides >> k & 1 == 0 { continue; }
            let (e, d) = (k / 2, if k % 2 == 0 { 1.0 } else { -1.0 });
            let (u, v) = ((e + 1) % 3, (e + 2) % 3);
            let at = |a: f64, b: f64| { let mut p = [0.0; 3]; p[e] = d * h[e]; p[u] = a * h[u]; p[v] = b * h[v]; p };
            let mut n = [0.0; 3];
            n[e] = d;
            self.face(&[at(-1.0, -1.0), at(1.0, -1.0), at(1.0, 1.0), at(-1.0, 1.0)], n, s);
        }
        self.frame = was;
    }
    /// the same with its edges taken off by `r`, its corners' normals the faces', so it looks round there
    fn rounded(&mut self, f: Frame, h: V, r: f64, s: &Surf) {
        let was = self.frame;
        self.frame = Frame { x: was.way(f.x), y: was.way(f.y), z: was.way(f.z), at: was.to(f.at) };
        // (a corner of the box is three of the body's: one a face)
        let mut id = [[0usize; 3]; 8];
        for (c, at) in id.iter_mut().enumerate() {
            let d = [0, 1, 2].map(|e| if c >> e & 1 == 1 { 1.0 } else { -1.0 });
            for (e, i) in at.iter_mut().enumerate() {
                let p = [0, 1, 2].map(|q| d[q] * (h[q] - if q == e { 0.0 } else { r }));
                let mut n = [0.0; 3];
                n[e] = d[e];
                let uv = match e { 0 => [p[2], -p[1]], 1 => [p[0], p[2]], _ => [p[0], -p[1]] };
                *i = self.put(p, n, [uv[0] / s.tile, uv[1] / s.tile], s);
            }
        }
        for e in 0..3 {
            let (u, v) = (1 << ((e + 1) % 3), 1 << ((e + 2) % 3));
            for d in [0, 1 << e] { self.quad(id[d][e], id[d | u][e], id[d | u | v][e], id[d | v][e]); }
            // (the four edges that run along e: between the two other faces)
            let (fu, fv) = ((e + 1) % 3, (e + 2) % 3);
            for c in [0, u, v, u | v] { self.quad(id[c][fu], id[c | 1 << e][fu], id[c | 1 << e][fv], id[c][fv]); }
        }
        for c in id { self.tri(c[0], c[1], c[2]); }
        self.frame = was;
    }
    /// a tube of `sides` along `p`, its texture running with it
    fn tube(&mut self, p: &[V], r: f64, sides: usize, s: &Surf) {
        let way = |i: usize| unit(sub(p[(i + 1).min(p.len() - 1)], p[i.saturating_sub(1)]));
        let (mut run, mut up) = (0.0, if way(0)[1].abs() < 0.9 { [0.0, 1.0, 0.0] } else { [1.0, 0.0, 0.0] });
        let first = self.at.len() / 3;
        for (i, &q) in p.iter().enumerate() {
            let w = way(i);
            if i > 0 { run += dot(sub(q, p[i - 1]), sub(q, p[i - 1])).sqrt(); }
            up = unit(sub(up, mul(w, dot(up, w))));
            let side = cross(w, up);
            for k in 0..=sides {
                let (sn, c) = (2.0 * PI * k as f64 / sides as f64).sin_cos();
                let n = add(mul(up, c), mul(side, sn));
                self.put(add(q, mul(n, r)), n, [run / s.tile, 2.0 * PI * r * k as f64 / sides as f64 / s.tile], s);
            }
        }
        let w = sides + 1;
        for i in 0..p.len() - 1 { for k in 0..sides { let a = first + i * w + k; self.quad(a, a + 1, a + w + 1, a + w); } }
    }
    /// rope wound `turns` times round what is `h` either way from `f`'s middle, along its x
    fn lashed(&mut self, f: Frame, h: [f64; 2], turns: usize) {
        let s = surf(FABRIC, true, 0xb09a70);
        for k in 0..turns {
            let x = (k as f64 - (turns - 1) as f64 / 2.0) * 0.021;
            for (e, d) in [(0, 1.0), (0, -1.0), (1, 1.0), (1, -1.0)] {
                let at = |a: f64, b: f64| { let mut p = [x + a * 0.0085, 0.0, 0.0]; p[1 + e] = d * h[e]; p[2 - e] = b * h[1 - e]; f.to(p) };
                let mut n = [0.0; 3];
                n[1 + e] = d;
                self.face(&[at(-1.0, -1.0), at(1.0, -1.0), at(1.0, 1.0), at(-1.0, 1.0)], f.way(n), &s);
            }
        }
    }
    /// a soft lump: a ball drawn out to `r`, its facets by `level` (80, 20 or 8), its skin uneven by `seed`
    fn lump(&mut self, f: Frame, r: V, level: usize, seed: f64, s: &Surf) {
        let (mut p, mut t): (Vec<V>, Vec<[usize; 3]>) = if level == 2 {
            (vec![[1.0, 0.0, 0.0], [-1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, -1.0, 0.0], [0.0, 0.0, 1.0], [0.0, 0.0, -1.0]],
             vec![[2, 4, 0], [2, 0, 5], [2, 5, 1], [2, 1, 4], [3, 0, 4], [3, 5, 0], [3, 1, 5], [3, 4, 1]])
        } else {
            let g = (1.0 + 5f64.sqrt()) / 2.0;
            let p = [[-1.0, g, 0.0], [1.0, g, 0.0], [-1.0, -g, 0.0], [1.0, -g, 0.0], [0.0, -1.0, g], [0.0, 1.0, g], [0.0, -1.0, -g], [0.0, 1.0, -g], [g, 0.0, -1.0], [g, 0.0, 1.0], [-g, 0.0, -1.0], [-g, 0.0, 1.0]];
            (p.map(unit).to_vec(), vec![[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]])
        };
        if level == 0 {
            let mut mid = std::collections::BTreeMap::new();
            let mut half = |a: usize, b: usize, p: &mut Vec<V>| *mid.entry((a.min(b), a.max(b))).or_insert_with(|| { p.push(unit(add(p[a], p[b]))); p.len() - 1 });
            t = t.iter().flat_map(|&[a, b, c]| { let (x, y, z) = (half(a, b, &mut p), half(b, c, &mut p), half(c, a, &mut p)); [[a, x, z], [b, y, x], [c, z, y], [x, y, z]] }).collect();
        }
        let k: Vec<usize> = p.iter().map(|&d| {
            let w = if level == 2 { 1.0 } else { 1.0 + 0.09 * (3.1 * d[0] + seed).sin() + 0.08 * (4.3 * d[2] - 2.0 * seed + 2.0 * d[1]).sin() };
            let q = [d[0] * r[0] * w, d[1] * r[1] * w, d[2] * r[2] * w];
            let n = unit([d[0] / r[0], d[1] / r[1], d[2] / r[2]]);
            self.put(f.to(q), f.way(n), [(q[0] + 0.6 * q[1]) / s.tile, (q[2] + 0.6 * q[1]) / s.tile], s)
        }).collect();
        for [a, b, c] in t { self.tri(k[a], k[b], k[c]); }
    }
}

/// where a broken canoe broke: the piece kept runs from its end (the bow's, or the stern's) to the break, which crosses the hull at
/// t = `at(a)`, a little ragged: the planks gave at different places round her
#[derive(Clone, Copy)]
struct Break { bow: bool, t0: f64, slant: f64 }
impl Break {
    fn at(&self, a: f64) -> f64 { self.t0 + self.slant * a.cos() + 0.009 * (a * 7.3 + 1.1).sin() + 0.006 * (a * 13.1).sin() }
    fn keeps(&self, t: f64, a: f64) -> bool { if self.bow { t <= self.at(a) } else { t >= self.at(a) } }
    fn clip(&self, t: f64, a: f64) -> f64 { if self.bow { t.min(self.at(a)) } else { t.max(self.at(a)) } }
}

/// how finely each level is made: stations along her, rows round her outside, a wreck's, and her inside (shares of the half round)
const ALONG: [usize; LEVELS] = [30, 20, 11];
const ROWS: [&[f64]; LEVELS] = [&[0.0, 0.09, 0.18, 0.27, BAND, 0.43, 0.5, 0.57, 1.0 - BAND, 0.73, 0.82, 0.91, 1.0], &[0.0, 0.12, 0.24, BAND, 0.5, 1.0 - BAND, 0.76, 0.88, 1.0], &[0.0, 0.18, BAND, 0.5, 1.0 - BAND, 0.82, 1.0]];
const TORN: [&[f64]; LEVELS] = [&[0.0, 0.06, 0.12, 0.18, 0.24, 0.3, BAND, 0.407, 0.453, 0.5, 0.547, 0.593, 1.0 - BAND, 0.7, 0.76, 0.82, 0.88, 0.94, 1.0], &[0.0, 0.09, 0.18, 0.27, BAND, 0.43, 0.5, 0.57, 1.0 - BAND, 0.73, 0.82, 0.91, 1.0], ROWS[2]];
const INSIDE: [usize; LEVELS] = [8, 5, 3];

/// the places along her a level has corners at: closer together towards her ends, where she closes, and where the band begins and ends
fn stations(level: usize) -> Vec<f64> {
    let n = ALONG[level];
    let mut t: Vec<f64> = (0..=n).map(|i| { let s = i as f64 / n as f64; 0.4 * s + 0.6 * (0.5 - 0.5 * (PI * s).cos()) }).collect();
    for e in [BAND_FROM, BAND_TO] {
        let k = (0..=n).min_by(|a, b| (t[*a] - e).abs().total_cmp(&(t[*b] - e).abs())).unwrap();
        t[k] = e;
    }
    t
}

struct Hull { brk: Option<Break> }
impl Hull {
    fn clip(&self, t: f64, a: f64) -> f64 { self.brk.map_or(t, |b| b.clip(t, a)) }
    fn keeps(&self, t: f64, a: f64) -> bool { self.brk.is_none_or(|b| b.keeps(t, a)) }
    /// those of the places along her that are on the piece kept, and the one past the break
    fn kept(&self, ts: &[f64]) -> Vec<f64> {
        let Some(b) = self.brk else { return ts.to_vec() };
        let ends = (0..=40).map(|i| b.at(PI * i as f64 / 40.0));
        if b.bow {
            let far = ends.fold(0.0, f64::max);
            let k = ts.iter().take_while(|t| **t < far).count();
            ts[..(k + 1).min(ts.len())].to_vec()
        } else {
            let far = ends.fold(1.0, f64::min);
            let k = ts.iter().take_while(|t| **t <= far).count();
            ts[k.saturating_sub(1)..].to_vec()
        }
    }
    fn at(t: f64, a: f64, inside: bool) -> V {
        let [z, y] = section(t, a);
        if inside { [x_of(t), y + IN_Y, z * IN_Z] } else { [x_of(t), y, z] }
    }
    /// the way her outside faces there (the inside the other way)
    fn faces(t: f64, a: f64) -> V {
        const E: f64 = 2e-4;
        let (u, v) = (t.clamp(0.004, 0.996), a);
        let n = unit(cross(sub(Hull::at(u + E, v, false), Hull::at(u - E, v, false)), sub(Hull::at(u, v + E, false), Hull::at(u, v - E, false))));
        let ([z, y], [_, top]) = (section(u, v), section(u, 0.0));
        if dot(n, [0.0, y - top - 0.05, z]) < 0.0 { mul(n, -1.0) } else { n }
    }
    fn skin(&self, m: &mut Mesh, ts: &[f64], rows: &[f64], inside: bool, s: &Surf, uv: impl Fn(f64, f64) -> [f64; 2]) {
        if ts.len() < 2 { return; }
        let (first, w) = (m.at.len() / 3, rows.len());
        for &t in ts {
            for &r in rows {
                let a = r * PI;
                let t = self.clip(t, a);
                let n = Hull::faces(t, a);
                m.put(Hull::at(t, a, inside), if inside { mul(n, -1.0) } else { n }, uv(t, r), s);
            }
        }
        for i in 0..ts.len() - 1 { for j in 0..w - 1 { let a = first + i * w + j; m.quad(a, a + 1, a + w + 1, a + w); } }
    }
    /// the board along the top of her side `sd` (1: +z): it caps the planks' outside and their inside. `faces`: under it, its outside, its
    /// top, its inside
    fn gunwale(&self, m: &mut Mesh, ts: &[f64], sd: f64, faces: u8, s: &Surf) {
        let a = if sd > 0.0 { 0.0 } else { PI };
        let edge = |t: f64| -> [V; 5] {
            let [z, y] = section(t, 0.0);
            // (narrower at her ends, where the posts close her)
            let out = 0.012 + 0.024 * ((t.min(1.0 - t) / 0.03).min(1.0));
            let (o, i) = (z + out, (z * IN_Z - 0.016).max(0.004));
            [[z - 0.006, y - 0.034], [o, y - 0.034], [o, y + 0.055], [i, y + 0.055], [i, y + 0.012]].map(|p| [x_of(t), p[1], p[0] * sd])
        };
        // (it breaks a hand's breadth from the planks under it)
        let mut at: Vec<f64> = ts.iter().map(|t| match self.brk { Some(b) => if b.bow { t.min(b.at(a) - 0.004) } else { t.max(b.at(a) + 0.004) }, None => *t }).collect();
        at.dedup_by(|a, b| (*a - *b).abs() < 1e-9);
        if at.len() < 2 { return; }
        for k in 0..4 {
            if faces >> k & 1 == 0 { continue; }
            let to = [[0.0, -1.0, 0.0], [0.0, 0.0, sd], [0.0, 1.0, 0.0], [0.0, 0.0, -sd]][k];
            let (first, mut run) = (m.at.len() / 3, 0.0);
            for (i, &t) in at.iter().enumerate() {
                let e = edge(t);
                let u = t.clamp(0.004, 0.996);
                let mid = |v: f64| { let q = edge(v); lerp(q[k], q[k + 1], 0.5) };
                let n = unit(cross(sub(mid(u + 2e-4), mid(u - 2e-4)), sub(e[k + 1], e[k])));
                let n = if dot(n, to) < 0.0 { mul(n, -1.0) } else { n };
                if i > 0 { run += (t - at[i - 1]) * LONG; }
                let wide = dot(sub(e[k + 1], e[k]), sub(e[k + 1], e[k])).sqrt();
                m.put(e[k], n, [run / s.tile, 0.31 * k as f64], s);
                m.put(e[k + 1], n, [run / s.tile, 0.31 * k as f64 + wide / s.tile], s);
            }
            for i in 0..at.len() - 1 { let q = first + i * 2; m.quad(q, q + 1, q + 3, q + 2); }
        }
        if let Some(b) = self.brk {
            let e = edge(if b.bow { at[at.len() - 1] } else { at[0] });
            m.face(&[e[1], e[2], e[3], e[4]], [if b.bow { 1.0 } else { -1.0 }, 0.0, 0.0], &timber(0xe2cfaa));
        }
    }
}

/// a canoe, whole or the piece of her up to a break (a wreck: her paint bleached towards the grey of old timber, the break's raw wood and
/// splinters showing, no motor, flags or nets)
fn canoe(m: &mut Mesh, design: usize, level: usize, brk: Option<Break>, flags: bool) {
    let h = Hull { brk };
    let tint = { let c = light(TINTS[design & 3]); bytes(if brk.is_some() { let g = light(0xb3ab9c); [0, 1, 2].map(|e| c[e] + (g[e] - c[e]) * 0.45) } else { c }) };
    let paint = Surf { colour: tint, ..surf(PAINTED, true, 0) };
    let ts = h.kept(&stations(level));
    let rows = if brk.is_some() { TORN[level] } else { ROWS[level] };
    // outside: the painted side on either hand of her, the bare paint under them and at her ends. On the +z side the gunwale is the first
    // row and the picture runs with x; on the other the last, and it runs against x: read from bow to stern on one, from stern to bow on
    // the other, the right way up on both
    let part = |a: f64, b: f64| -> Vec<f64> { ts.iter().copied().filter(|t| *t >= a - 1e-9 && *t <= b + 1e-9).collect() };
    let side = Surf { kit: [(CRAFT + BANDS + (design >> 1 & 1)) as u8, 255, 0, 0], tile: 1.0, colour: [255; 3] };
    let v0 = (design & 1) as f64 * 0.5;
    let wood = |t: f64, r: f64| [t * LONG / TILE[PAINTED], r * 2.4 / TILE[PAINTED]];
    let (near, keel, far): (Vec<f64>, Vec<f64>, Vec<f64>) = (rows.iter().copied().filter(|r| *r <= BAND).collect(), rows.iter().copied().filter(|r| *r >= BAND && *r <= 1.0 - BAND).collect(), rows.iter().copied().filter(|r| *r >= 1.0 - BAND).collect());
    let along = |t: f64| (t - BAND_FROM) / (BAND_TO - BAND_FROM) * 2.0;
    let down = |k: f64| v0 + 0.5 * (0.003 + 0.994 * k / BAND);
    let amid = part(BAND_FROM, BAND_TO);
    h.skin(m, &amid, &near, false, &side, |t, r| [along(t), down(r)]);
    h.skin(m, &amid, &far, false, &side, |t, r| [2.0 - along(t), down(1.0 - r)]);
    h.skin(m, &ts, &keel, false, &paint, wood);
    for end in [part(0.0, BAND_FROM), part(BAND_TO, 1.0)] { for r in [&near, &far] { h.skin(m, &end, r, false, &paint, wood); } }
    // inside: bare timber (a wreck's on the rows of her outside: the break's two edges meet)
    let inner: Vec<f64> = if brk.is_some() { rows.to_vec() } else { (0..=INSIDE[level]).map(|j| j as f64 / INSIDE[level] as f64).collect() };
    h.skin(m, &ts, &inner, true, &timber(0xb89a7a), |t, r| [t * LONG / TILE[TIMBER], r * 2.4 / TILE[TIMBER]]);
    // the posts that close her ends, their outer edge taken off, and the board between her gunwales there (without the one the sea was
    // seen through her from inside, a slot a hand wide from her floor to her rail, 23 Dec 2026)
    let inside = timber(0xb89a7a);
    for t in [0.0, 1.0] {
        if !h.keeps(t, PI / 2.0) { continue; }
        let ([_, top], [_, keel]) = (section(t, 0.0), section(t, PI / 2.0));
        let (x, out, y0, y1) = (x_of(t) + if t > 0.0 { -POST_IN } else { POST_IN }, if t > 0.0 { 1.0 } else { -1.0 }, keel - 0.012, top + 0.085);
        let plan = [[-0.08, POST_HALF], [0.03, POST_HALF], [POST_OUT, 0.045], [POST_OUT, -0.045], [0.03, -POST_HALF], [-0.08, -POST_HALF]];
        for k in 0..6 {
            let (a, b) = (plan[k], plan[(k + 1) % 6]);
            let p = |q: [f64; 2], y: f64| [x + out * q[0], y, q[1]];
            // (the last is the one that faces into her: bare timber, as all of her inside)
            m.face(&[p(a, y0), p(b, y0), p(b, y1), p(a, y1)], [out * (a[1] - b[1]), 0.0, b[0] - a[0]], if k == 5 { &inside } else { &paint });
        }
        m.face(&plan.map(|q| [x + out * q[0], y1, q[1]]), [0.0, 1.0, 0.0], &paint);
        m.face(&plan.map(|q| [x + out * q[0], y0, q[1]]), [0.0, -1.0, 0.0], &paint);
        if level == 2 { continue; }
        let on = |q: f64| -> [V; 2] { let u = if t > 0.0 { 1.0 - q } else { q }; let [z, y] = section(u, 0.0); [1.0, -1.0].map(|sd| [x_of(u), y + 0.012, sd * (z * IN_Z - 0.004)]) };
        let (a, b, c) = (on(0.004), on(0.016), on(0.036));
        let s = timber(0xe8dcc4);
        for (p, q) in [(a, b), (b, c)] { m.face(&[p[0], p[1], q[1], q[0]], [out * 0.1, 1.0, 0.0], &s); }
        let edge = c.map(|p| [p[0], p[1] - 0.03, p[2]]);
        m.face(&[c[0], c[1], edge[1], edge[0]], [-out, 0.0, 0.0], &s);
    }
    for sd in [1.0, -1.0] { h.gunwale(m, &ts, sd, [0b1111, 0b1110, 0b0110][level], &timber(0xffffff)); }
    for t in [0.25, 0.4, 0.55, 0.7] {
        if [-0.01, 0.01].iter().any(|e| !h.keeps(t + e, 0.0) || !h.keeps(t + e, PI)) { continue; }
        let [z, y] = section(t, 0.0);
        m.boxed(Frame { at: [x_of(t), y - 0.125, 0.0], ..STILL }, [0.09, 0.025, z * 0.95], &timber(0xffffff), if level == 2 { 0b000100 } else { 0b001111 });
    }
    if let Some(b) = brk { return broken_end(m, b, rows, level); }
    if flags {
        for (t, col) in [(0.04, 0xf2b705), (0.96, 0xc62828), (0.5, 0x2e7d32)] {
            let (x, y) = (x_of(t), section(t, 0.0)[1]);
            m.boxed(Frame { at: [x, y + 0.8, 0.0], ..STILL }, [0.016, 0.8, 0.016], &timber(0xffffff), 0b110011);
            for f in [1.0, -1.0] { m.face(&[[x - 0.71, y + 1.125, 0.0], [x - 0.01, y + 1.125, 0.0], [x - 0.01, y + 1.575, 0.0], [x - 0.71, y + 1.575, 0.0]], [0.0, 0.0, f], &surf(FABRIC, true, col)); }
        }
    }
    // a heap of nets amidships
    let y = section(0.45, PI / 2.0)[1] + 0.25;
    for i in 0..6 {
        let s = surf(FABRIC, true, [0x2f6b4a, 0x2a4a7a, 0x1d5a5a][i % 3]);
        m.lump(Frame::new([-1.5 + i as f64 * 0.45, y, ((i % 2) as f64 - 0.5) * 0.25], 0.0, i as f64, 0.0), [0.455, 0.175 + 0.02 * (i % 3) as f64, 0.35], level, i as f64 * 1.7, &s);
    }
}

/// the break: the planks' raw ends between her outside and her inside, round the section, and splinters off them
fn broken_end(m: &mut Mesh, b: Break, rows: &[f64], level: usize) {
    let (raw, out) = (timber(0xe2cfaa), if b.bow { 1.0 } else { -1.0 });
    for face in [out, -out] {
        let first = m.at.len() / 3;
        for &r in rows {
            let a = r * PI;
            for inside in [false, true] { m.put(Hull::at(b.at(a), a, inside), [face, 0.0, 0.0], [r * 3.0 / raw.tile, if inside { 0.025 } else { 0.0 }], &raw); }
        }
        for j in 0..rows.len() - 1 { let a = first + j * 2; m.quad(a, a + 1, a + 3, a + 2); }
    }
    if level == 2 { return; }
    for (a, len, tilt) in [(0.18, 0.42, 0.25), (0.55, 0.3, -0.35), (1.2, 0.36, 0.15), (1.95, 0.28, -0.2), (2.6, 0.45, 0.3), (2.95, 0.25, -0.1)] {
        // (a sliver of the plank, sticking out of the break and bent off its line)
        let p = Hull::at(b.at(a), a, false);
        m.boxed(Frame::new([p[0] + out * len * 0.42, p[1] + 0.02, p[2] * 0.97], 0.0, tilt * out, tilt * 0.6), [len / 2.0, 0.0125, 0.03 + 0.02 * (a % 1.0)], &timber(0xd9c49e), 0b111111);
    }
}

/// where the motor hangs: its own origin (its clamp's top) in her model; the board it is clamped to is under it
const MOTOR: V = [5.4, 0.728, -0.85];
/// how far it is tilted up on the beach (radians), about its clamp's top, and its tiller folded back from that
const TILTED: f64 = 1.08;
const FOLDED: f64 = -0.7;

/// the motor and what it hangs from, at her stern on her right: two beams across her gunwales, lashed down, two posts off the after one,
/// a board between them low enough for the propeller to be well under water, struts to it, a tank of fuel and its hose. `up`: tilted up, on
/// a beach
fn motor(m: &mut Mesh, pack: &Pack, level: usize, up: bool) {
    let Some(p) = pack.parts.get(3 + level) else { return };
    m.bare = true;
    let (wood, dark) = (timber(0xe8dcc4), timber(0xc9b492));
    let board = |x: f64, y0: f64, y1: f64| (Frame { at: [x, (y0 + y1) / 2.0, -0.85], ..STILL }, [0.025, (y1 - y0) / 2.0, 0.24]);
    let side = |x: f64| section(x / LONG + 0.5, 0.0);
    let (fore, aft) = (4.8, 5.08);
    let beam = |x: f64| { let [z, y] = side(x); (x, y + 0.1, z) };
    let (fore, aft) = (beam(fore), beam(aft));
    let (f, h) = board(MOTOR[0] - 0.178, 0.44, MOTOR[1] - 0.028);
    m.boxed(f, h, &wood, 0b111111);
    for (i, (x, y, z)) in [fore, aft].into_iter().enumerate() {
        if level == 2 && i == 0 { continue; }
        let (a, b) = (z + 0.1, -1.1);
        m.boxed(Frame { at: [x, y, (a + b) / 2.0], ..STILL }, [0.045, 0.045, (a - b) / 2.0], &dark, if level == 2 { 0b001111 } else { 0b111111 });
        if level == 0 { for z in [z - 0.01, -z + 0.01] { m.lashed(Frame { x: [0.0, 0.0, 1.0], y: [1.0, 0.0, 0.0], z: [0.0, 1.0, 0.0], at: [x, y, z] }, [0.0485, 0.0485], 4); } }
    }
    if level < 2 {
        for z in [-0.655, -1.045] {
            m.boxed(Frame { at: [5.162, 0.91, z], ..STILL }, [0.035, 0.49, 0.03], &dark, 0b111111);
            if level == 0 {
                for y in [aft.1 + 0.066, aft.1 - 0.066] { m.lashed(Frame { x: [0.0, 1.0, 0.0], y: [0.0, 0.0, 1.0], z: [1.0, 0.0, 0.0], at: [5.162, y, z] }, [0.033, 0.038], 2); }
                // (a strut from the forward beam's end down to the board's foot)
                let (a, b) = ([fore.0 + 0.02, fore.1 - 0.05, z], [5.14, 0.49, z]);
                let w = unit(sub(b, a));
                m.boxed(Frame { x: w, y: [-w[1], w[0], 0.0], z: [0.0, 0.0, 1.0], at: lerp(a, b, 0.5) }, [dot(sub(b, a), sub(b, a)).sqrt() / 2.0, 0.022, 0.02], &dark, 0b111111);
            }
        }
        // the tank, on her floor, and its hose over her side to the cowl
        let red = surf(PLASTIC, true, 0xc62828);
        let foot = section(0.8, 1.178)[1] + 0.03;
        let at = Frame { at: [4.2, foot + 0.14, 0.0], ..STILL };
        if level == 0 {
            m.rounded(at, [0.24, 0.14, 0.16], 0.045, &red);
            m.boxed(Frame { at: [4.32, foot + 0.295, 0.05], ..STILL }, [0.035, 0.018, 0.035], &surf(PLASTIC, true, 0x1a1a1c), 0b110111);
            m.boxed(Frame { at: [4.17, foot + 0.305, 0.0], ..STILL }, [0.09, 0.014, 0.018], &red, 0b110111);
            let g = side(4.62);
            let p = [[4.36, foot + 0.26, -0.03], [4.44, foot + 0.4, -0.12], [4.5, 0.75, -0.33], [4.58, g[1] - 0.02, -g[0] + 0.1], [4.64, g[1] + 0.075, -g[0] - 0.02], [4.72, g[1] - 0.06, -g[0] - 0.13], [4.86, 0.97, -0.79], [5.0, 0.9, -0.83], [5.14, 0.905, -0.85]];
            m.tube(&p, 0.011, 5, &surf(RUBBER, false, 0xffffff));
        } else {
            m.boxed(at, [0.24, 0.14, 0.16], &red, 0b110111);
        }
    }
    p.hang(m, 0, MOTOR, up.then_some((TILTED, FOLDED)));
    m.bare = false;
}

/// the models from outside (tools/models/craftpack.mjs writes it: "CRF2")
#[derive(Default)]
pub struct Pack { parts: Vec<Part> }
struct Part {
    at: Vec<[f32; 3]>,
    normal: Vec<[f32; 3]>,
    uv: Vec<[f32; 2]>,
    colour: Vec<[u8; 4]>,
    index: Vec<u16>,
    /// a motor's triangles: how many indices are its clamp's, then its tiller's
    clamp: usize,
    tiller: usize,
    /// a paint job each: the layer of its picture (under 0: none, a colour a corner), of its normals, where it is there and how large
    pics: [[f32; 5]; 3],
}

impl Pack {
    pub fn read(b: &[u8]) -> Pack {
        let u = |o: usize| b.get(o..o + 4).map(|v| u32::from_le_bytes(v.try_into().unwrap()) as usize);
        let read = || -> Option<Vec<Part>> {
            if b.get(..4)? != b"CRF2" { return None; }
            let n = u(4)?;
            let mut o = 8 + n * 76;
            (0..n).map(|k| {
                let h = 8 + k * 76;
                let (nv, ni) = (u(h)?, u(h + 4)?);
                let mut pics = [[0.0; 5]; 3];
                for (p, pic) in pics.iter_mut().enumerate() { for (e, v) in pic.iter_mut().enumerate() { *v = f32::from_bits(u(h + 16 + p * 20 + e * 4)? as u32); } }
                let mut floats = |per: usize| -> Option<Vec<f32>> { let v = b.get(o..o + nv * per * 4)?; o += nv * per * 4; Some(v.chunks_exact(4).map(|c| f32::from_le_bytes(c.try_into().unwrap())).collect()) };
                let (at, normal, uv) = (floats(3)?, floats(3)?, floats(2)?);
                let colour = if pics[0][0] < 0.0 { let v = b.get(o..o + nv * 4)?; o += nv * 4; v.chunks_exact(4).map(|c| c.try_into().unwrap()).collect() } else { vec![] };
                let index: Vec<u16> = b.get(o..o + ni * 2)?.chunks_exact(2).map(|c| u16::from_le_bytes(c.try_into().unwrap())).collect();
                o += (ni + ni % 2) * 2;
                let v3 = |v: Vec<f32>| v.chunks_exact(3).map(|c| [c[0], c[1], c[2]]).collect();
                Some(Part { at: v3(at), normal: v3(normal), uv: uv.chunks_exact(2).map(|c| [c[0], c[1]]).collect(), colour, index, clamp: u(h + 8)?, tiller: u(h + 12)?, pics })
            }).collect()
        };
        Pack { parts: read().unwrap_or_default() }
    }
}

impl Part {
    /// set into a model at `to`, in paint job `k`; `tilt`: a motor's all but its clamp turned up by the first about its clamp's top, and its
    /// tiller by the second about its own root
    fn hang(&self, m: &mut Mesh, k: usize, to: V, tilt: Option<(f64, f64)>) {
        let pic = self.pics[k.min(2)];
        let first = m.at.len() / 3;
        // (a corner is its clamp's, its tiller's or neither's: they are pieces of their own, sharing none)
        let mut whose = vec![2u8; self.at.len()];
        for (i, v) in self.index.iter().enumerate().take(self.clamp + self.tiller) { whose[*v as usize] = (i >= self.clamp) as u8; }
        let turn = |p: V, by: f64, about: [f64; 2]| { let ((s, c), x, y) = (by.sin_cos(), p[0] - about[0], p[1] - about[1]); [about[0] + x * c - y * s, about[1] + x * s + y * c, p[2]] };
        const PIVOT: [f64; 2] = [-0.02, 0.0];
        const ROOT: [f64; 2] = [-0.136, 0.1];
        for i in 0..self.at.len() {
            let (mut p, mut n) = (self.at[i].map(|v| v as f64), self.normal[i].map(|v| v as f64));
            if let Some((all, own)) = tilt {
                if whose[i] == 1 {
                    let root = turn([ROOT[0], ROOT[1], 0.0], all, PIVOT);
                    p = add(turn(p, own, ROOT), [root[0] - ROOT[0], root[1] - ROOT[1], 0.0]);
                    n = turn(n, own, [0.0; 2]);
                } else if whose[i] == 2 { p = turn(p, all, PIVOT); n = turn(n, all, [0.0; 2]); }
            }
            let s = if pic[0] < 0.0 { let c = self.colour[i]; Surf { kit: [PLASTIC as u8, 255, 0, 0], tile: 1.0, colour: [c[0], c[1], c[2]] } }
                else { Surf { kit: [CRAFT as u8 + pic[0] as u8, pic[1] as u8 + 1, 72, 0], tile: 1.0, colour: [255; 3] } };
            let uv = if pic[0] < 0.0 { [p[0] + p[1], p[2] + p[1]] } else { [(pic[2] + pic[4] * self.uv[i][0]) as f64, (pic[3] + pic[4] * self.uv[i][1]) as f64] };
            m.put(add(p, to), n, uv, &s);
        }
        m.index.extend(self.index.iter().map(|v| v + first as u16));
    }
}

/// a model (CANOE .. JET) of a design (a canoe's, or a jet ski's paint job) at a level; `up`: her motor tilted up; `flags`: with her flags
/// in the model. None: nothing to make it from
pub fn make(pack: &Pack, kind: u32, design: usize, level: usize, up: bool, flags: bool) -> Option<Mesh> {
    let mut m = Mesh::new();
    let level = level.min(LEVELS - 1);
    // (half of her has its own middle at the model's; broken diagonally, the stern piece pulled off a little and turned)
    match kind {
        CANOE => { canoe(&mut m, design, level, None, flags); motor(&mut m, pack, level, up); }
        BOW | STERN => { m.frame.at[0] = if kind == BOW { 3.5 } else { -3.5 }; canoe(&mut m, design, level, Some(Break { bow: kind == BOW, t0: 0.5, slant: 0.01 }), false); }
        BROKEN => {
            canoe(&mut m, design, level, Some(Break { bow: true, t0: 0.47, slant: 0.11 }), false);
            m.frame = Frame::new([0.75, 0.0, 0.4], 0.0, -0.16, 0.0);
            canoe(&mut m, design, level, Some(Break { bow: false, t0: 0.47, slant: 0.11 }), false);
        }
        JET => pack.parts.get(level)?.hang(&mut m, design, [0.0; 3], None),
        _ => return None,
    }
    Some(m)
}

/// a boat's inside as a volume, for the sea kept out of it (hull.rs): her length, then half her width, her floor and her side at STATIONS
/// places from bow to stern (m, her model's own). A canoe's are her section; a jet ski's are cut from her near model: as wide as she is at
/// the black edge round her, and up to it (over that the water runs on her deck), and from as low down as a round of that width lies
/// inside her: her bottom is a V, and with her keel for its floor the sea before it was taken for water within her and left out, so that
/// she hung over the water on her white bottom (24 Dec 2026). None: what else there is lies on land or is solid
pub fn hull(pack: &Pack, kind: u32) -> Option<Vec<f32>> {
    // a jet ski's black rail, the widest of her, at this height all along (m)
    const RAIL: f32 = 0.275;
    let last = (STATIONS - 1) as f32;
    if kind == CANOE {
        // (with the posts at her ends: without them the sea was drawn over the outer half of each, 24 Dec 2026)
        let long = LONG + 2.0 * (POST_OUT - POST_IN);
        let mut o = vec![long as f32];
        for i in 0..STATIONS {
            let t = ((i as f64 / last as f64 - 0.5) * long / LONG + 0.5).clamp(0.0, 1.0);
            let ([z, y], [_, floor]) = (section(t, 0.0), section(t, PI / 2.0));
            let end = i == 0 || i == STATIONS - 1;
            o.extend([(z.max(if end { POST_HALF } else { 0.0 }) * 0.97) as f32, (floor + if end { -0.002 } else { 0.01 }) as f32, y as f32]);
        }
        o.push(0.0);
        return Some(o);
    }
    let part = if kind == JET { pack.parts.first()? } else { return None };
    let (lo, hi) = part.at.iter().fold((f32::INFINITY, f32::NEG_INFINITY), |a, p| (a.0.min(p[0]), a.1.max(p[0])));
    let half = hi.max(-lo);
    let mut o = vec![2.0 * half];
    for i in 0..STATIONS {
        let x = (half * (2.0 * i as f32 / last - 1.0)).clamp(lo + 0.01, hi - 0.01);
        // (where the plane across her there cuts her triangles' sides: how high, how far out)
        // (two after each other: one triangle's)
        let mut cut: Vec<[f32; 2]> = Vec::new();
        for t in part.index.chunks_exact(3) {
            let had = cut.len();
            for e in 0..3 {
                let (a, b) = (part.at[t[e] as usize], part.at[t[(e + 1) % 3] as usize]);
                if (a[0] < x) != (b[0] < x) { let f = (x - a[0]) / (b[0] - a[0]); cut.push([a[1] + (b[1] - a[1]) * f, (a[2] + (b[2] - a[2]) * f).abs()]); }
            }
            if (cut.len() - had) % 2 == 1 { cut.truncate(had); }
        }
        // how wide she is at a height there
        let at = |y: f32| cut.chunks_exact(2).filter(|s| (s[0][0] - y) * (s[1][0] - y) <= 0.0).fold(0.0f32, |m, s| {
            let f = if (s[1][0] - s[0][0]).abs() < 1e-6 { 0.0 } else { (y - s[0][0]) / (s[1][0] - s[0][0]) };
            m.max(s[0][1] + (s[1][1] - s[0][1]) * f)
        });
        let wide = cut.iter().fold(0.0f32, |m, c| m.max(c[1]));
        let floor = cut.iter().fold(f32::INFINITY, |m, c| m.min(c[0]));
        let half = wide * 0.97;
        // (hull.rs `wide` with her rail, the most of it that keeps within her own section: from her keel up to the top of her hood, and of her tray's
        // sides, so that no wave comes up in the tray or out through her flank. With a round section up to her rail only the band from 12 to 28 cm
        // was in it, and the sea stood in her tray and before her bottom as she came off a wave, 24 Dec 2026)
        let keeps = |y: f32, low: f32| half * crate::hull::wide(RAIL as f64, y as f64, low as f64, 1.0) as f32 <= at(y) + 0.014;
        let mut low = floor + 0.003;
        while low < RAIL - 0.05 && !(1..12).all(|k| { let y = low + k as f32 / 12.0 * (RAIL - low); y > cut.iter().fold(0.0, |m: f32, c| m.max(c[0])) || keeps(y, low) }) { low += 0.004; }
        let mut top = RAIL.max(low + 0.03).min(cut.iter().fold(0.0, |m: f32, c| m.max(c[0])).max(low + 0.02));
        while top < 0.74 && at(top + 0.01) > 0.0 && keeps(top + 0.01, low) { top += 0.01; }
        o.extend([half, low, top]);
    }
    o.push(RAIL);
    Some(o)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn pack() -> Pack { Pack::read(&std::fs::read("../../public/textures/craft.bin").unwrap_or_default()) }

    /// every model at every level: whole numbers, unit normals facing the way their triangles do, no corner left out, fewer triangles a level
    #[test]
    fn crafts() {
        let pack = pack();
        assert!(pack.parts.len() == 6, "public/textures/craft.bin: node tools/models/craftpack.mjs");
        for (kind, name) in [(CANOE, "canoe"), (BOW, "bow half"), (STERN, "stern half"), (BROKEN, "broken"), (JET, "jet ski")] {
            let mut was = usize::MAX;
            let mut line = format!("{name}:");
            for level in 0..LEVELS {
                for up in [false, true] {
                    let m = make(&pack, kind, 1, level, up, true).unwrap();
                    let n = m.at.len() / 3;
                    assert!(n < 65536 && m.normal.len() == n * 3 && m.uv.len() == n * 2 && m.colour.len() == n * 3 && m.kit.len() == n * 4 && m.index.len() % 3 == 0);
                    assert!(m.at.iter().chain(&m.normal).chain(&m.uv).all(|v| v.is_finite()));
                    for q in m.normal.chunks_exact(3) { let l = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2]).sqrt(); assert!((l - 1.0).abs() < 0.03, "{name} {level}: a normal {l} long"); }
                    let mut used = vec![false; n];
                    for t in m.index.iter() { used[*t as usize] = true; }
                    let idle = used.iter().filter(|u| !**u).count();
                    assert!(idle * 12 < n, "{name} {level}: {idle} of {n} corners idle");
                    if kind != JET { for t in m.index.chunks_exact(3) {
                        let p: Vec<V> = t.iter().map(|i| m.place(*i as usize)).collect();
                        let f = cross(sub(p[1], p[0]), sub(p[2], p[0]));
                        if m.kit[t[0] as usize * 4] >= 35 && m.kit[t[0] as usize * 4] <= 36 || m.kit[t[0] as usize * 4] == PLASTIC as u8 { continue; }
                        for i in t { assert!(dot(unit(f), m.facing(*i as usize)) > -0.05, "{name} {level}: a face the other way"); }
                    } }
                    if up { continue; }
                    let tris = m.index.len() / 3;
                    line += &format!(" {tris} triangles ({n} corners, y {:.3} to {:.3}, z {:.3} to {:.3})", m.lo[1], m.hi[1], m.lo[2], m.hi[2]);
                    assert!(tris < was, "{name}: level {level} is no leaner");
                    was = tris;
                }
            }
            println!("{line}");
        }
    }
    /// the sea is kept out of her: a table a boat, as wide, as low and as high as she is
    #[test]
    fn hulls_of_all() {
        let p = pack();
        assert!(hull(&p, BOW).is_none() && hull(&Pack::default(), JET).is_none());
        for (kind, long, wide, deep) in [(CANOE, 14.09, 1.05, 0.95), (JET, 2.28, 0.37, 0.4)] {
            let h = hull(&p, kind).unwrap();
            println!("{:.3} long: {}", h[0], h[1..1 + STATIONS * 3].chunks_exact(3).map(|s| format!("{:.2}/{:.2}..{:.2}", s[0], s[1], s[2])).collect::<Vec<_>>().join(" "));
            assert!(h.len() == 2 + STATIONS * 3 && (h[0] - long).abs() < 0.02 && (h[49] > 0.2) == (kind == JET) && (kind == JET || h[49] == 0.0));
            let most = h[1..1 + STATIONS * 3].chunks_exact(3).fold(0.0f32, |m, s| m.max(s[0]));
            assert!((most - 0.97 * wide).abs() < 0.03, "{most}");
            for s in h[1..1 + STATIONS * 3].chunks_exact(3) { assert!(s[0] > 0.03 && s[1] >= 0.0 && s[2] > s[1] && s[2] - s[1] < 2.0 * deep); }
            // (a jet ski's goes down to her keel's flat, but at her bow and her stern's end, and up over her tray's sides)
            if kind == JET { for s in h[1..1 + STATIONS * 3].chunks_exact(3).skip(4).take(9) { assert!(s[1] < 0.09 && s[2] > 0.43, "{s:?}"); } }
        }
    }
    /// the hull is shut: her outside and her inside are capped along both gunwales, and her box is hers alone
    #[test]
    fn hull_is_hers() {
        let m = make(&pack(), CANOE, 0, 0, false, false).unwrap();
        // (her ends stand 1.93 m up, their posts' tops a little over that)
        assert!((m.lo[1] - 0.05).abs() < 0.002 && m.hi[1] < 2.0, "{:?} {:?}", m.lo, m.hi);
        assert!(m.lo[0] > -7.13 && m.hi[0] < 7.13 && m.hi[2] < 1.1 && m.lo[2] > -1.1);
        // (without the pack: the hull alone)
        let bare = make(&Pack::default(), CANOE, 0, 0, false, false).unwrap();
        assert!(bare.index.len() < m.index.len() && make(&Pack::default(), JET, 0, 0, false, false).is_none());
        // (the section is models.ts canoeSection's)
        let [z, y] = section(0.88, 0.0);
        assert!((z - 0.6056).abs() < 1e-3 && (y - 1.2046).abs() < 1e-3, "{z} {y}");
    }
}
