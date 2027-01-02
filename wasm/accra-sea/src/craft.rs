//! What floats and is ridden, as the props kit's material draws it (src/render/kit/material.ts), each at three levels of detail: near, middle
//! and far (levels.rs picks between them): the fishing canoes from a paddler's dugout to the purse-seiners, whole and broken, the jet skis,
//! the fishing boat; and what is held aboard: paddles, the steering oar, the fishing rod. One call a model and a level, in the place worker
//! (src/render/craft.ts), once a session.
//!
//! A canoe's hull is her sums (craft_table.rs `Canoe`, by which her flags, her volume in the water, the boats that take on water and the
//! physics go too) at stations along her and rows round her, her normals the section's own, so what a level has fewer of is corners in her
//! outline and nothing else. Her painted sides are the hull's own planks with a picture over them (one surface: a second skin over the first
//! showed the hull through it in a dotted line). What each size carries is in FITS. Her motor, the jet skis, the fishing boat and the rod are
//! models from outside, brought down by Kobina's remesher and packed by tools/models/craftpack.mjs (public/textures/craft.bin): without the
//! pack a canoe has no motor and the others are not there.
//!
//! A model: x along it (a craft's bow at -x), y up, z across; metres. Texture coordinates as the kit's: metres over the layer's tile.
pub use crate::craft_table::*;
use crate::hull::STATIONS;
use std::f64::consts::PI;

type V = [f64; 3];

/// the 14 m canoe's length
pub const LONG: f64 = MIDDLE.long;
/// the posts at her ends: how far inside her end each stands, how far out from there it goes, half its width (m)
const POST_IN: f64 = 0.04;
const POST_OUT: f64 = 0.085;
const POST_HALF: f64 = 0.0935;
/// how far down her side the painted band goes (of the half round from gunwale to gunwale), and from where to where along her (a dugout's
/// runs from end to end: Fit)
const BAND: f64 = 0.36;
const BAND_FROM: f64 = 0.1;
const BAND_TO: f64 = 0.9;
/// where the planks stand on the dugout, of the half round (rad): the strip that covers the seam (GHA-1: 0.69 of 1.1 m up)
const SEAM: f64 = 0.4;

/// the kit's layers (src/render/kit/build.ts L), their tiles (m), and where the craft's own pictures begin (material.ts)
const TIMBER: usize = 5;
/// a corner of the fishing boat that is the kit's timber and not her picture's (tools/models/craftpack.mjs)
const WOOD: u8 = 7;
const PAINTED: usize = 6;
const PLASTIC: usize = 7;
const FABRIC: usize = 8;
const RUBBER: usize = 9;
const TILE: [f64; 13] = [1.5, 1.5, 1.2, 1.2, 1.5, 2.0, 1.5, 1.0, 0.6, 0.5, 2.0, 1.0, 1.2];
const CRAFT: usize = 32;
/// the layer of the craft's pictures with the first of the canoes' painted sides (craftpack.mjs BANDS, material.ts)
const BANDS: usize = 7;
/// the net's picture (tools/models/netpic.py), which runs on over its edges, and how large it is (m)
const NET: usize = 6;
const NET_TILE: f64 = 0.9;

/// what a size of canoe has aboard and how she is painted
struct Fit {
    /// her painted sides: which of the layers from BANDS on, how many pictures lie in one, how often one is laid along her, and the wood's
    /// grain under them (how much longer it is drawn than on the 14 m one, halved, a byte; 0: not)
    layer: usize,
    share: usize,
    times: f64,
    grain: u8,
    /// her hull's colours by design, and of what stands out on her (the seam's strip, the tips' heads)
    tints: [u32; 4],
    marks: [u32; 4],
    /// from where to where along her they are
    band: [f64; 2],
    /// stations along her at each level
    along: [usize; LEVELS],
    /// the boards along her gunwales against the 14 m one's (a dugout's rim is her own wood)
    rim: f64,
    /// a strip over the seam, and how far her stems reach up over her sides (bow, stern; m)
    seam: bool,
    tips: [f64; 2],
    /// her motor: its clamp's top, how much longer its shaft, its tiller raised by (rad)
    motor: Option<(V, f64, f64)>,
    /// corks along her net (where that, her thwarts and her boards are: craft_table.rs Stow)
    corks: usize,
    /// her flags: where along her, how high the pole, the flag's length and height (m)
    flags: &'static [[f64; 4]],
}
impl Fit {
    /// how many pictures of her sides there are (her other designs have them again, on another hull)
    fn pictures(&self) -> usize { if self.layer == 0 { 4 } else { self.share } }
}
const FITS: [Fit; 4] = [
    Fit {
        layer: 0, share: 2, times: 2.0, grain: 0, tints: [0x1f6fb5, 0xc23b22, 0x2e8b4a, 0xe8b820], marks: [0xffffff; 4], band: [BAND_FROM, BAND_TO], along: [30, 20, 11], rim: 1.0,
        seam: false, tips: [0.0; 2], motor: Some(([5.4, 0.728, -0.85], 0.0, RAISED)),
        corks: 7, flags: &[[0.04, 1.6, 0.7, 0.45], [0.96, 1.6, 0.7, 0.45], [0.5, 1.6, 0.7, 0.45]],
    },
    // the dugout: her own wood, a painted band, two boards to sit on
    Fit {
        layer: 4, share: 4, times: 1.0, grain: 113, tints: [0x9f754e, 0x529cc9, 0xa67951, 0xaa644e], marks: [0xffffff; 4], band: [0.0, 1.0], along: [20, 13, 8], rim: 0.35,
        seam: false, tips: [0.0; 2], motor: None,
        corks: 0, flags: &[],
    },
    // ali and poli: broad thwarts from end to end, boards over her bottom, the net amidships
    Fit {
        layer: 2, share: 2, times: 2.0, grain: 155, tints: [0x1d4f8f, 0x17623a, 0xa3271d, 0x23252b], marks: [0xf0c419, 0xd8261c, 0xf4f1e6, 0xf0c419], band: [BAND_FROM, BAND_TO], along: [34, 22, 12], rim: 1.25,
        seam: true, tips: [0.75, 0.5],
        motor: Some(([5.8, 1.05, -1.02], LEG[0] as f64, RAISED)),
        corks: 14, flags: &[[0.05, 2.0, 0.9, 0.6], [0.95, 1.8, 0.8, 0.5], [0.33, 2.2, 0.9, 0.6]],
    },
    // the purse-seiners: the largest, a hill of net from her middle aft
    Fit {
        layer: 3, share: 2, times: 2.0, grain: 191, tints: [0xb3281e, 0x1f5fa8, 0x1c7a48, 0x2a2c33], marks: [0xf4f1e6, 0xf0c419, 0xd8261c, 0xf0c419], band: [BAND_FROM, BAND_TO], along: [36, 24, 13], rim: 1.4,
        seam: true, tips: [0.95, 0.65],
        motor: Some(([7.3, 1.4, -1.2], LEG[1] as f64, RAISED)),
        corks: 22, flags: &[[0.05, 2.3, 1.05, 0.7], [0.95, 2.0, 0.9, 0.6], [0.3, 2.6, 1.05, 0.7], [0.72, 2.4, 0.9, 0.6]],
    },
];
fn fit(kind: u32) -> &'static Fit { &FITS[match kind { CANOE_SMALL => 1, CANOE_LARGE => 2, CANOE_LARGEST => 3, _ => 0 }] }

pub const LEVELS: usize = 3;
/// from how far off (m) a model's middle and far levels are drawn: where the steps they were brought down by first show nothing on a
/// screen 1080 high (tools/models/stepdown.mjs; the motor's middle from 9 m, the hull's corners from 16; a jet ski's far one has her paint in a
/// picture, smeared from nearer than 25 m on Low, which halves these)
pub fn far(kind: u32) -> [f32; LEVELS - 1] {
    match kind { JET => [9.0, 50.0], FISHING_BOAT => [16.0, 70.0], ROD => [5.0, 9.0], PADDLE | OAR => [6.0, 20.0], _ => [16.0, 60.0] }
}

/// the same of the player's own, `times` the preset's (Quality.assetLods): he sits on her, his camera two to seven metres behind, and on Low her
/// middle model began at four and a half. Nobody else has his, so it costs one boat's triangles
pub fn far_own(kind: u32, times: f64) -> [f64; LEVELS - 1] {
    let f = far(kind).map(|v| v as f64 * times);
    [f[0].max(9.0), f[1].max(20.0)]
}

/// the 14 m canoe's section at t along her (0 bow, 1 stern), a round it from the +z gunwale (0 to pi): (z, y)
pub fn section(t: f64, a: f64) -> [f64; 2] { MIDDLE.section(t, a) }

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
    /// what of it turns when it is steered: where in its triangles that begins, how many corners it has (craft_table.rs Drive: about what, how
    /// far): a jet ski's bars, a motor but for its clamp, the wheel; of a rod its crank. None: 0, 0
    pub steers: [u32; 2],
    /// what of it is taken out of her and used: where in its corners that begins, how many, always the last: the fishing boat's rod, which is not
    /// in her while it is in somebody's hands (src/render/water/driven.ts). None: 0, 0
    pub lent: [u32; 2],
}

impl Mesh {
    /// its triangles cut in two where they cross x, what is on either side as it was
    fn cut_x(&mut self, x: f32) {
        let mut made = std::collections::HashMap::new();
        let mut more = vec![];
        for t in 0..self.index.len() / 3 {
            let c: [u16; 3] = std::array::from_fn(|k| self.index[t * 3 + k]);
            let s = c.map(|v| self.at[v as usize * 3] - x);
            // (the corner alone on its side of it; one that stands on it is on neither)
            let Some(a) = (0..3).find(|&k| s[k] * s[(k + 1) % 3] < 0.0 && s[k] * s[(k + 2) % 3] < 0.0 && s.iter().all(|d| d.abs() > 1e-4)) else { continue };
            let [p, q, r] = [c[a], c[(a + 1) % 3], c[(a + 2) % 3]];
            let [pq, pr] = [(q, s[(a + 1) % 3]), (r, s[(a + 2) % 3])].map(|(o, so)| *made.entry((p.min(o), p.max(o))).or_insert_with(|| self.between(p, o, s[a] / (s[a] - so))));
            self.index[t * 3..t * 3 + 3].copy_from_slice(&[p, pq, pr]);
            more.extend([pq, q, r, pq, r, pr]);
        }
        self.index.extend(more);
    }
    /// a new corner, `t` of the way from one to another
    fn between(&mut self, a: u16, b: u16, t: f32) -> u16 {
        fn mix<T: Copy>(l: &mut Vec<T>, n: usize, a: u16, b: u16, f: impl Fn(T, T) -> T) { for k in 0..n { let v = f(l[a as usize * n + k], l[b as usize * n + k]); l.push(v); } }
        let (f, g) = (|p: f32, q: f32| p + (q - p) * t, |p: u8, q: u8| (p as f32 + (q as f32 - p as f32) * t).round() as u8);
        mix(&mut self.at, 3, a, b, f); mix(&mut self.normal, 3, a, b, f); mix(&mut self.uv, 2, a, b, f);
        mix(&mut self.colour, 3, a, b, g); mix(&mut self.kit, 4, a, b, g);
        let i = self.at.len() / 3 - 1;
        let n = &mut self.normal[i * 3..];
        let l = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt().max(1e-6);
        for v in n { *v /= l; }
        i as u16
    }
    fn new() -> Mesh { Mesh { at: vec![], normal: vec![], colour: vec![], uv: vec![], kit: vec![], index: vec![], lo: [f32::INFINITY; 3], hi: [f32::NEG_INFINITY; 3], bare: false, frame: STILL, lent: [0; 2], steers: [0; 2] } }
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

/// how finely each level is made: rows round her outside, a wreck's, and her inside (shares of the half round)
const ROWS: [&[f64]; LEVELS] = [&[0.0, 0.09, 0.18, 0.27, BAND, 0.43, 0.5, 0.57, 1.0 - BAND, 0.73, 0.82, 0.91, 1.0], &[0.0, 0.12, 0.24, BAND, 0.5, 1.0 - BAND, 0.76, 0.88, 1.0], &[0.0, 0.18, BAND, 0.5, 1.0 - BAND, 0.82, 1.0]];
const TORN: [&[f64]; LEVELS] = [&[0.0, 0.06, 0.12, 0.18, 0.24, 0.3, BAND, 0.407, 0.453, 0.5, 0.547, 0.593, 1.0 - BAND, 0.7, 0.76, 0.82, 0.88, 0.94, 1.0], &[0.0, 0.09, 0.18, 0.27, BAND, 0.43, 0.5, 0.57, 1.0 - BAND, 0.73, 0.82, 0.91, 1.0], ROWS[2]];
const INSIDE: [usize; LEVELS] = [8, 5, 3];

/// the places along her a level has corners at: closer together towards her ends, where she closes, and where the band begins and ends
fn stations(n: usize, band: [f64; 2]) -> Vec<f64> {
    let mut t: Vec<f64> = (0..=n).map(|i| { let s = i as f64 / n as f64; 0.4 * s + 0.6 * (0.5 - 0.5 * (PI * s).cos()) }).collect();
    for e in band {
        let k = (0..=n).min_by(|a, b| (t[*a] - e).abs().total_cmp(&(t[*b] - e).abs())).unwrap();
        t[k] = e;
    }
    t
}

/// `lip`: how far her inside comes up over her section at her gunwale (m): not over a thin rim
struct Hull { c: &'static Canoe, brk: Option<Break>, lip: f64 }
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
    fn x(&self, t: f64) -> f64 { (t - 0.5) * self.c.long }
    fn at(&self, t: f64, a: f64, inside: bool) -> V {
        let [z, y] = self.c.section(t, a);
        if inside { [self.x(t), y + if self.lip < IN_Y { self.lip + (IN_Y - self.lip) * a.sin() } else { IN_Y }, z * IN_Z] } else { [self.x(t), y, z] }
    }
    /// the way her outside faces there (the inside the other way)
    fn faces(&self, t: f64, a: f64) -> V {
        const E: f64 = 2e-4;
        let (u, v) = (t.clamp(0.004, 0.996), a);
        let n = unit(cross(sub(self.at(u + E, v, false), self.at(u - E, v, false)), sub(self.at(u, v + E, false), self.at(u, v - E, false))));
        let ([z, y], [_, top]) = (self.c.section(u, v), self.c.section(u, 0.0));
        if dot(n, [0.0, y - top - 0.05, z]) < 0.0 { mul(n, -1.0) } else { n }
    }
    /// how far out her inside is at the height `y` there (m; under 0: her bottom is higher)
    fn within(&self, t: f64, y: f64) -> f64 {
        self.c.within(t, y)
    }
    /// a strip along her: `edge` its corners at t, a face between each and the next; `to`: which way each of them looks; `faces`: those there are
    fn along(&self, m: &mut Mesh, at: &[f64], faces: u8, s: &Surf, to: &[V], edge: impl Fn(f64) -> Vec<V>) {
        for (k, &to) in to.iter().enumerate() {
            if faces >> k & 1 == 0 { continue; }
            let (first, mut run) = (m.at.len() / 3, 0.0);
            for (i, &t) in at.iter().enumerate() {
                let e = edge(t);
                let u = t.clamp(0.004, 0.996);
                let mid = |v: f64| { let q = edge(v); lerp(q[k], q[k + 1], 0.5) };
                let n = unit(cross(sub(mid(u + 2e-4), mid(u - 2e-4)), sub(e[k + 1], e[k])));
                let n = if dot(n, to) < 0.0 { mul(n, -1.0) } else { n };
                if i > 0 { run += (t - at[i - 1]) * self.c.long; }
                let wide = dot(sub(e[k + 1], e[k]), sub(e[k + 1], e[k])).sqrt();
                m.put(e[k], n, [run / s.tile, 0.31 * k as f64], s);
                m.put(e[k + 1], n, [run / s.tile, 0.31 * k as f64 + wide / s.tile], s);
            }
            for i in 0..at.len() - 1 { let q = first + i * 2; m.quad(q, q + 1, q + 3, q + 2); }
        }
    }
    fn skin(&self, m: &mut Mesh, ts: &[f64], rows: &[f64], inside: bool, s: &Surf, uv: impl Fn(f64, f64) -> [f64; 2]) {
        if ts.len() < 2 { return; }
        let (first, w) = (m.at.len() / 3, rows.len());
        for &t in ts {
            for &r in rows {
                let a = r * PI;
                let t = self.clip(t, a);
                let n = self.faces(t, a);
                m.put(self.at(t, a, inside), if inside { mul(n, -1.0) } else { n }, uv(t, r), s);
            }
        }
        for i in 0..ts.len() - 1 { for j in 0..w - 1 { let a = first + i * w + j; m.quad(a, a + 1, a + w + 1, a + w); } }
    }
    /// the board along the top of her side `sd` (1: +z): it caps the planks' outside and their inside. `faces`: under it, its outside, its
    /// top, its inside
    fn gunwale(&self, m: &mut Mesh, ts: &[f64], sd: f64, faces: u8, s: &Surf, rim: f64) {
        let a = if sd > 0.0 { 0.0 } else { PI };
        let edge = |t: f64| -> Vec<V> {
            let [z, y] = self.c.section(t, 0.0);
            // (narrower at her ends, where the posts close her)
            let out = 0.012 + (0.036 * rim - 0.012).max(0.0) * ((t.min(1.0 - t) / 0.03).min(1.0));
            let (o, i) = (z + out, (z * IN_Z - 0.016 * rim).max(0.004));
            [[z - 0.006, y - 0.034 * rim], [o, y - 0.034 * rim], [o, y + 0.055 * rim], [i, y + 0.055 * rim], [i, y + 0.012]].iter().map(|p| [self.x(t), p[1], p[0] * sd]).collect()
        };
        // (it breaks a hand's breadth from the planks under it)
        let mut at: Vec<f64> = ts.iter().map(|t| match self.brk { Some(b) => if b.bow { t.min(b.at(a) - 0.004) } else { t.max(b.at(a) + 0.004) }, None => *t }).collect();
        at.dedup_by(|a, b| (*a - *b).abs() < 1e-9);
        if at.len() < 2 { return; }
        self.along(m, &at, faces, s, &[[0.0, -1.0, 0.0], [0.0, 0.0, sd], [0.0, 1.0, 0.0], [0.0, 0.0, -sd]], edge);
        if let Some(b) = self.brk {
            let e = edge(if b.bow { at[at.len() - 1] } else { at[0] });
            m.face(&[e[1], e[2], e[3], e[4]], [if b.bow { 1.0 } else { -1.0 }, 0.0, 0.0], &timber(0xe2cfaa));
        }
    }
}

/// a whole canoe in any of her designs: which is not in the model but in each placement (one model a size, one draw for all of a beach, where
/// there was one a design; src/render/kit/material.ts KIT_CRAFT). What is painted by design has one of three layers of its own a size from ANYS
/// on: her hull's paint, what stands out on her, her painted sides
pub const ANY: usize = 99;
const ANYS: usize = 96;
/// those sizes, and what their designs are: nine fours each. The layer of her sides' first picture, how many lie in a layer, how many she has,
/// the painted wood's own layer; then her hull's colours, then the others
const PAINTS: [u32; 4] = [CANOE, CANOE_SMALL, CANOE_LARGE, CANOE_LARGEST];
pub fn paints() -> Vec<f32> {
    PAINTS.iter().flat_map(|k| {
        let f = fit(*k);
        let mut o = vec![(CRAFT + BANDS + f.layer) as f32, f.share as f32, f.pictures() as f32, PAINTED as f32];
        for c in f.tints.iter().chain(&f.marks) { o.extend(bytes(light(*c)).map(|v| v as f32 / 255.0)); o.push(1.0); }
        o
    }).collect()
}
/// a canoe, whole or the piece of her up to a break (a wreck: her paint bleached towards the grey of old timber, the break's raw wood and
/// splinters showing, no motor, flags or nets)
fn canoe(m: &mut Mesh, kind: u32, design: usize, level: usize, brk: Option<Break>, flags: bool) {
    let (f, w, any) = (fit(kind), stowed(kind).unwrap_or(&stowed(CANOE).unwrap()), if design == ANY { PAINTS.iter().position(|k| *k == kind) } else { None });
    let design = if any.is_some() { 0 } else { design & 3 };
    let by_design = |s: Surf, what: usize| match any { Some(k) => Surf { kit: [(ANYS + k * 3 + what) as u8, s.kit[1], s.kit[2], s.kit[3]], colour: [255; 3], ..s }, None => s };
    let h = Hull { c: canoe_hull(kind).unwrap_or(&MIDDLE), brk, lip: IN_Y * f.rim.min(1.0) };
    let section = |t: f64, a: f64| h.c.section(t, a);
    let x_of = |t: f64| h.x(t);
    let tint = { let c = light(f.tints[design]); bytes(if brk.is_some() { let g = light(0xb3ab9c); [0, 1, 2].map(|e| c[e] + (g[e] - c[e]) * 0.45) } else { c }) };
    let paint = by_design(Surf { colour: tint, ..surf(PAINTED, true, 0) }, 0);
    let ts = h.kept(&stations(f.along[level], f.band));
    let rows = if brk.is_some() { TORN[level] } else { ROWS[level] };
    // outside: the painted side on either hand of her, the bare paint under them and at her ends. On the +z side the gunwale is the first
    // row and the picture runs with x; on the other the last, and it runs against x: read from bow to stern on one, from stern to bow on
    // the other, the right way up on both
    let part = |a: f64, b: f64| -> Vec<f64> { ts.iter().copied().filter(|t| *t >= a - 1e-9 && *t <= b + 1e-9).collect() };
    // (a layer holds `share` of a size's pictures, one over the other; what she has more designs than pictures has them again on another hull)
    let (share, own) = (f.share, design % f.pictures());
    let side = by_design(Surf { kit: [(CRAFT + BANDS + f.layer + own / share) as u8, 255, f.grain, 0], tile: 1.0, colour: [255; 3] }, 2);
    let (v0, high) = ((own % share) as f64 / share as f64, 1.0 / share as f64);
    // (the grain as long as under the pictures: material.ts)
    let grain = if f.grain == 0 { 1.0 } else { 2.0 * f.grain as f64 / 255.0 };
    let wood = |t: f64, r: f64| [t * h.c.long / TILE[PAINTED], r * 2.4 * grain * 2.0 * high / TILE[PAINTED]];
    let (near, keel, far): (Vec<f64>, Vec<f64>, Vec<f64>) = (rows.iter().copied().filter(|r| *r <= BAND).collect(), rows.iter().copied().filter(|r| *r >= BAND && *r <= 1.0 - BAND).collect(), rows.iter().copied().filter(|r| *r >= 1.0 - BAND).collect());
    let along = |t: f64| (t - f.band[0]) / (f.band[1] - f.band[0]) * f.times;
    let down = |k: f64| v0 + high * (0.003 + 0.994 * k / BAND);
    let amid = part(f.band[0], f.band[1]);
    h.skin(m, &amid, &near, false, &side, |t, r| [along(t), down(r)]);
    h.skin(m, &amid, &far, false, &side, |t, r| [f.times - along(t), down(1.0 - r)]);
    h.skin(m, &ts, &keel, false, &paint, wood);
    for end in [part(0.0, f.band[0]), part(f.band[1], 1.0)] { for r in [&near, &far] { h.skin(m, &end, r, false, &paint, wood); } }
    // inside: bare timber (a wreck's on the rows of her outside: the break's two edges meet)
    let inner: Vec<f64> = if brk.is_some() { rows.to_vec() } else { (0..=INSIDE[level]).map(|j| j as f64 / INSIDE[level] as f64).collect() };
    h.skin(m, &ts, &inner, true, &timber(0xb89a7a), |t, r| [t * h.c.long / TILE[TIMBER], r * 2.4 * grain * 2.0 * high / TILE[TIMBER]]);
    // the posts that close her ends, their outer edge taken off, and the board between her gunwales there (without the one the sea was
    // seen through her from inside, a slot a hand wide from her floor to her rail, 23 Dec 2026)
    let inside = timber(0xb89a7a);
    for t in [0.0, 1.0] {
        if !h.keeps(t, PI / 2.0) { continue; }
        let ([_, top], [_, keel]) = (section(t, 0.0), section(t, PI / 2.0));
        let (x, out, y0, y1) = (x_of(t) + if t > 0.0 { -POST_IN } else { POST_IN }, if t > 0.0 { 1.0 } else { -1.0 }, keel - 0.012, top + 0.085 * f.rim.min(1.0));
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
    for sd in [1.0, -1.0] { h.gunwale(m, &ts, sd, [0b1111, 0b1110, 0b0110][level], &timber(0xffffff), f.rim); }
    for &x in w.thwarts {
        let t = x / h.c.long + 0.5;
        if [-0.01, 0.01].iter().any(|e| !h.keeps(t + e, 0.0) || !h.keeps(t + e, PI)) { continue; }
        // (as long as she is broad inside there: its ends are in her planks, not through them)
        let (y, z) = (w.top(h.c, x), h.within(t, w.top(h.c, x) - 0.05) + 0.02);
        // (a broad one is two planks, seen from near by)
        let planks: &[f64] = if w.broad > 0.15 && level == 0 { &[-0.5, 0.5] } else { &[0.0] };
        let wide = if planks.len() > 1 { w.broad / 2.0 - 0.006 } else { w.broad };
        for k in planks { m.boxed(Frame { at: [x + k * w.broad, y - 0.025, 0.0], ..STILL }, [wide, 0.025, z], &timber(if planks.len() > 1 && *k > 0.0 { 0xeadfcb } else { 0xffffff }), if level == 2 { 0b000100 } else { 0b001111 }); }
    }
    if let Some(b) = brk { return broken_end(m, &h, b, rows, level); }
    {
        let y = w.floor;
        let at: Vec<f64> = ts.iter().copied().filter(|t| h.within(*t, y) > 0.07 * h.c.wide).collect();
        h.along(m, &at, 1, &timber(0xd2c3a6), &[[0.0, 1.0, 0.0]], |t| { let z = h.within(t, y).max(0.05) - 0.02; vec![[h.x(t), y, -z], [h.x(t), y, z]] });
    }
    let mark = by_design(surf(PAINTED, true, f.marks[design]), 1);
    if f.seam && level < 2 {
        let at = part(0.03, 0.97);
        for sd in [1.0, -1.0] {
            let a = if sd > 0.0 { SEAM } else { PI - SEAM };
            let edge = |t: f64| -> Vec<V> { let (p, n) = (h.at(t, a, false), h.faces(t, a)); [[0.03, -0.004], [0.022, 0.03], [-0.022, 0.03], [-0.03, -0.004]].iter().map(|k| add(add(p, [0.0, k[0], 0.0]), mul(n, k[1]))).collect() };
            h.along(m, &at, 0b111, &mark, &[[0.0, 1.0, 0.0], [0.0, 0.0, sd], [0.0, -1.0, 0.0]], edge);
        }
    }
    // the stems: from her keel's end out and up past her sides, their heads in the other colour (GHA-1); her bow's horns on her gunwales
    m.bare = true;
    for (t, up) in [(0.0, f.tips[0]), (1.0, f.tips[1])] {
        if up <= 0.0 { continue; }
        let ([_, top], [_, keel], out) = (section(t, 0.0), section(t, PI / 2.0), if t > 0.0 { 1.0 } else { -1.0 });
        let x = x_of(t) + out * (POST_OUT - POST_IN - 0.03);
        let reach = 0.45 * (top - keel) + 0.3 * up;
        let (foot, neck, head) = ([0.0, keel + 0.03], [reach * 0.72, top + up * 0.35], [reach, top + up]);
        let (back, nape) = ([reach - 0.24, top + up * 0.88], [reach * 0.72 - 0.26, top + up * 0.35 - 0.02]);
        let half = 0.075;
        for (poly, s) in [(vec![foot, neck, nape, [-0.05, top + 0.06]], &paint), (vec![neck, head, back, nape], &mark)] {
            let at = |q: [f64; 2], z: f64| [x + out * q[0], q[1], z];
            for z in [half, -half] { let p: Vec<V> = poly.iter().map(|q| at(*q, z)).collect(); m.face(&p, [0.0, 0.0, z], s); }
            for i in 0..poly.len() {
                let (a, b) = (poly[i], poly[(i + 1) % poly.len()]);
                // (not where the two meet, nor on her own post)
                if (a == neck && b == nape) || (a == nape && b == neck) || b == foot { continue; }
                m.face(&[at(a, half), at(b, half), at(b, -half), at(a, -half)], [out * (b[1] - a[1]), a[0] - b[0], 0.0], s);
            }
        }
        if level == 0 && t == 0.0 {
            for sd in [1.0, -1.0] {
                let p = |x: f64, up: f64| { let [z, y] = section(x / h.c.long + 0.5, 0.0); [x, y + 0.055 * f.rim + up, sd * (z + 0.004)] };
                let x = -0.41 * h.c.long;
                let q = [p(x, 0.0), p(x + 0.55, 0.0), p(x + 0.62, 0.2), p(x + 0.3, 0.06)];
                for f in [1.0, -1.0] { m.face(&q, [0.0, 0.0, f], &mark); }
            }
        }
    }
    m.bare = false;
    if flags {
        for (i, [x, foot, high, fly, hoist]) in poles(kind).into_iter().enumerate() {
            let col = [0xf2b705, 0xc62828, 0x2e7d32, 0xf2f2ee][i & 3];
            m.boxed(Frame { at: [x, foot + high / 2.0, 0.0], ..STILL }, [0.016, high / 2.0, 0.016], &timber(0xffffff), 0b110011);
            let (a, b) = (foot + high - 0.025, foot + high - 0.025 - hoist);
            for f in [1.0, -1.0] { m.face(&[[x - fly - 0.01, b, 0.0], [x - 0.01, b, 0.0], [x - 0.01, a, 0.0], [x - fly - 0.01, a, 0.0]], [0.0, 0.0, f], &surf(FABRIC, true, col)); }
        }
    }
    let heap = Heap { c: h.c, w, n: w.flakes() };
    heap.lay(m, level);
    if level < 2 && f.corks > 0 {
        // the net's head rope with its floats, over the heap from end to end
        let at = |u: f64| { let (s, q) = (0.1 + 0.8 * u, 0.3 * (11.0 * u).sin() + 0.12 * (27.0 * u).sin()); let p = heap.at(s, q); [p[0], p[1] + 0.03, p[2]] };
        let n = f.corks * if level == 0 { 3 } else { 2 };
        m.tube(&(0..=n).map(|i| at(i as f64 / n as f64)).collect::<Vec<_>>(), 0.011, 3, &surf(FABRIC, true, 0xc9b27c));
        if level == 0 { for i in 0..f.corks {
            let (u, e) = ((i as f64 + 0.5) / f.corks as f64, 0.004);
            let (p, w) = (at(u), unit(sub(at(u + e), at(u - e))));
            m.rounded(Frame::new(p, 0.3 * (7.0 * u).sin(), (-w[2]).atan2(w[0]), w[1].asin()), [0.075, 0.042, 0.042], 0.02, &surf(PLASTIC, true, if i % 5 == 0 { 0xf0f0ea } else { 0xe07a1c }));
        } }
    }
    if f.tips[0] > 0.0 && level < 2 {
        // two paddles and the steering oar on her thwarts
        let lie = |x: f64, z: f64, turn: f64| Frame::new([x, w.top(h.c, x) + 0.02, z], 0.0, turn, 0.0);
        let at = w.thwarts[2];
        for (dx, z, turn, blade) in [(0.2, 0.3, 0.05, 1), (0.45, 0.52, -0.04, 3)] { paddle(m, lie(at + dx, z, turn), blade, level + 1); }
        // (its blade under the last ones, on the side away from her motor and whoever steers with it)
        oar(m, lie(w.thwarts[w.thwarts.len() - 3], 0.38, PI - 0.02), level + 1);
    }
}

/// a net as a crew stows it: flaked down across her, one flake beside the other over a heap that fills her from side to side; each flake a soft
/// roll with a dark crease to the next, no two as high, and the panels of the net in two or three colours
struct Heap { c: &'static Canoe, w: &'static Stow, n: usize }
impl Heap {
    fn some(i: usize, k: usize) -> f64 { let v = ((i * 37 + k * 101 + 11) as f64 * 12.9898).sin() * 43758.5453; v - v.floor() }
    /// a place on it, `s` from its fore end to its after one and `q` from her one side (-1) to the other (1); `i`: the flake it is of
    fn on(&self, s: f64, q: f64, i: usize) -> V {
        let u = (s * self.n as f64 - i as f64).clamp(0.0, 1.0) * 2.0 - 1.0;
        let roll = (1.0 - 0.94 * u * u).max(0.0).sqrt() * (0.75 + 0.5 * Self::some(i, 0)) * (0.85 + 0.25 * (4.0 * q + 6.3 * Self::some(i, 1)).sin());
        let at = self.w.heap(s, q, roll);
        [at[0], at[1], self.w.heaped(self.c, s, q, at) * q]
    }
    fn at(&self, s: f64, q: f64) -> V { self.on(s, q, ((s * self.n as f64) as usize).min(self.n - 1)) }
    fn lay(&self, m: &mut Mesh, level: usize) {
        // (corners across a flake, from crease to crease, and along it; far off two flakes are one, without their creases)
        let (across, along): (&[f64], usize) = [(&[0.0, 0.16, 0.5, 0.84, 1.0][..], 10), (&[0.0, 0.5, 1.0][..], 6), (&[0.0, 1.0][..], 4)][level];
        let step = if level == 2 { 3 } else { 1 };
        for i in (0..self.n).step_by(step) {
            let last = (i + step).min(self.n);
            let tint = light([0x2f7a50, 0x2c4f8c, 0x1f6a66][(Self::some((i + 1) / 4, 7) * 3.0) as usize]);
            let (du, dv, first) = (Self::some(i, 3), Self::some(i, 4), m.at.len() / 3);
            for &c in across {
                for k in 0..=along {
                    let q = 2.0 * k as f64 / along as f64 - 1.0;
                    let q = q.signum() * q.abs().powf(0.85);
                    let s = (i as f64 + c * (last - i) as f64) / self.n as f64;
                    let own = if c == 1.0 { last - 1 } else { i };
                    let p = self.on(s, q, own);
                    // (which way it looks there: on its own side of the crease, over as much of it as this level's corners are apart)
                    let (e, z) = ([0.12, 0.45, 1.0][level] / self.n as f64, [0.04, 0.2, 0.3][level]);
                    let (s0, s1) = if c < 0.12 { (s, s + e) } else if c > 0.88 { (s - e, s) } else { (s - e, s + e) };
                    let n = unit(cross(sub(self.on(s, (q + z).min(1.0), own), self.on(s, (q - z).max(-1.0), own)), sub(self.on(s1, q, own), self.on(s0, q, own))));
                    let n = unit(add(n, [0.0, 0.1, 0.0]));
                    let crease = if level == 2 { 0.72 } else { 1.0 - 0.72 * (2.0 * c - 1.0).abs().powi(4) };
                    let dark = crease * (1.0 - 0.55 * q.abs().powi(6)) * 2.3;
                    m.put(p, n, [(p[2] + 0.5 * p[1] * q) / NET_TILE + du, ((s - i as f64 / self.n as f64) * (self.w.net[1] - self.w.net[0]) * 1.25) / NET_TILE + dv],
                        &Surf { kit: [(CRAFT + NET) as u8, NET as u8 + 1, 0, 0], tile: 1.0, colour: bytes(tint.map(|v| (v * dark).min(1.0))) });
                }
            }
            let w = along + 1;
            for a in 0..across.len() - 1 { for k in 0..along {
                let o = first + a * w + k;
                m.tri(o, o + 1, o + w); m.tri(o + 1, o + w + 1, o + w);
            } }
        }
    }
}

/// a paddle as they are cut at the coast, its blade in three points (GHA-1: 1.3 m long, 0.5 by 0.25 of it blade): along x, its blade's tip at
/// 0.7, flat (its face up), 0 between the hands
fn paddle(m: &mut Mesh, f: Frame, design: usize, level: usize) {
    let was = m.frame;
    m.frame = Frame { x: was.way(f.x), y: was.way(f.y), z: was.way(f.z), at: was.to(f.at) };
    let wood = timber(0xdcc9a4);
    let blade = surf(PAINTED, true, [0xd8261c, 0xf4f1e6, 0x1f5fa8, 0xf0c419][design & 3]);
    m.tube(&[[-0.62, 0.0, 0.0], [-0.2, 0.0, 0.0], [0.24, 0.0, 0.0]], 0.0165, [7, 5, 3][level.min(2)], &wood);
    m.boxed(Frame { at: [-0.63, 0.0, 0.0], ..STILL }, [0.022, 0.019, 0.05], &wood, 0b111111);
    let edge: &[[f64; 2]] = if level < 2 { &[[0.17, 0.0], [0.17, 0.02], [0.23, 0.075], [0.31, 0.112], [0.44, 0.125], [0.58, 0.122], [0.68, 0.128], [0.615, 0.062], [0.7, 0.0]] } else { &[[0.17, 0.0], [0.23, 0.075], [0.4, 0.125], [0.68, 0.125], [0.7, 0.0]] };
    for sd in [1.0, -1.0] {
        for up in [1.0, -1.0] {
            // (thickest along its middle)
            let p = |q: [f64; 2]| [q[0], up * (0.013 - 0.055 * q[1]), sd * q[1]];
            for w in edge.windows(2) { m.face(&[p([0.48, 0.0]), p(w[0]), p(w[1])], [0.0, up, sd * 0.055], if w[1][0] < 0.24 { &wood } else { &blade }); }
        }
        if level == 0 {
            for w in edge[1..].windows(2) { let at = |q: [f64; 2], up: f64| [q[0], up * (0.013 - 0.055 * q[1]), sd * q[1]]; m.face(&[at(w[0], 1.0), at(w[1], 1.0), at(w[1], -1.0), at(w[0], -1.0)], [w[1][1] - w[0][1], 0.0, sd * (w[1][0] - w[0][0])].map(|v| v), &wood); }
        }
    }
    m.frame = was;
}
/// the steering oar (GHA-1: 5.15 m of plank, 0.18 wide at its blade and 0.05 at its grip): along x, its blade at -2.6
fn oar(m: &mut Mesh, f: Frame, level: usize) {
    let was = m.frame;
    m.frame = Frame { x: was.way(f.x), y: was.way(f.y), z: was.way(f.z), at: was.to(f.at) };
    let wood = timber(0xe2d2b0);
    let at: &[[f64; 3]] = if level == 0 { &[[-2.6, 0.075, 0.011], [-2.45, 0.09, 0.014], [-1.4, 0.078, 0.018], [0.0, 0.05, 0.024], [1.6, 0.03, 0.024], [2.55, 0.024, 0.022]] } else if level == 1 { &[[-2.6, 0.085, 0.011], [-1.4, 0.078, 0.018], [0.4, 0.045, 0.024], [2.55, 0.024, 0.022]] } else { &[[-2.6, 0.085, 0.012], [2.55, 0.026, 0.024]] };
    for w in at.windows(2) {
        let ([x, z, y], [x1, z1, y1]) = (w[0], w[1]);
        for d in [1.0, -1.0] {
            m.face(&[[x, d * y, -z], [x1, d * y1, -z1], [x1, d * y1, z1], [x, d * y, z]], [0.0, d, 0.0], &wood);
            m.face(&[[x, -y, d * z], [x1, -y1, d * z1], [x1, y1, d * z1], [x, y, d * z]], [0.0, 0.0, d], &wood);
        }
    }
    for (e, d) in [(at[0], -1.0), (at[at.len() - 1], 1.0)] { m.face(&[[e[0], -e[2], -e[1]], [e[0], -e[2], e[1]], [e[0], e[2], e[1]], [e[0], e[2], -e[1]]], [d, 0.0, 0.0], &wood); }
    m.frame = was;
}

/// the break: the planks' raw ends between her outside and her inside, round the section, and splinters off them
fn broken_end(m: &mut Mesh, h: &Hull, b: Break, rows: &[f64], level: usize) {
    let (raw, out) = (timber(0xe2cfaa), if b.bow { 1.0 } else { -1.0 });
    for face in [out, -out] {
        let first = m.at.len() / 3;
        for &r in rows {
            let a = r * PI;
            for inside in [false, true] { m.put(h.at(b.at(a), a, inside), [face, 0.0, 0.0], [r * 3.0 / raw.tile, if inside { 0.025 } else { 0.0 }], &raw); }
        }
        for j in 0..rows.len() - 1 { let a = first + j * 2; m.quad(a, a + 1, a + 3, a + 2); }
    }
    if level == 2 { return; }
    for (a, len, tilt) in [(0.18, 0.42, 0.25), (0.55, 0.3, -0.35), (1.2, 0.36, 0.15), (1.95, 0.28, -0.2), (2.6, 0.45, 0.3), (2.95, 0.25, -0.1)] {
        // (a sliver of the plank, sticking out of the break and bent off its line)
        let p = h.at(b.at(a), a, false);
        m.boxed(Frame::new([p[0] + out * len * 0.42, p[1] + 0.02, p[2] * 0.97], 0.0, tilt * out, tilt * 0.6), [len / 2.0, 0.0125, 0.03 + 0.02 * (a % 1.0)], &timber(0xd9c49e), 0b111111);
    }
}

/// how far it is tilted up on the beach (radians), about its clamp's top, its tiller with it (folded back beside it, it went through a strut)
const TILTED: f64 = 1.08;
/// how far its tiller is moved across (m): the model's is out to one side of the motor, against the canoe's side, where no hand goes
/// round it; in the middle it comes out of the cover's front and clears her side as it is swung
const ACROSS: f64 = -0.18;

/// the two beams across her gunwales the motor hangs from, the forward one first: how far aft of her middle, how high, how far out their gunwale is (the
/// model's metres; each is 9 cm square). The arm at the tiller goes round them (accra-phys craft_ride.rs)
pub fn motor_beams(kind: u32) -> Option<[(f64, f64, f64); 2]> {
    let (f, c) = (fit(kind), canoe_hull(kind)?);
    let at = f.motor?.0[0];
    Some([0.6, 0.32].map(|on| { let [z, y] = c.section((at - on) / c.long + 0.5, 0.0); (at - on, y + 0.1 * f.rim, z) }))
}
/// the motor and what it hangs from, at her stern on her right: two beams across her gunwales, lashed down, two posts off the after one,
/// a board between them low enough for the propeller to be well under water, struts to it, a tank of fuel and its hose. `up`: tilted up, on
/// a beach
fn motor(m: &mut Mesh, pack: &Pack, kind: u32, level: usize, up: bool) {
    let (Some(p), Some((at, leg, raised)), Some(c)) = (pack.parts.get(MOTOR + level), fit(kind).motor, canoe_hull(kind)) else { return };
    m.bare = true;
    let (wood, dark) = (timber(0xe8dcc4), timber(0xc9b492));
    let board = |x: f64, y0: f64, y1: f64| (Frame { at: [x, (y0 + y1) / 2.0, at[2]], ..STILL }, [0.025, (y1 - y0) / 2.0, 0.24]);
    let side = |x: f64| c.section(x / c.long + 0.5, 0.0);
    let [fore, aft] = motor_beams(kind).unwrap_or_default();
    let (f, h) = board(at[0] - 0.178, at[1] - 0.288, at[1] - 0.028);
    m.boxed(f, h, &wood, 0b111111);
    for (i, (x, y, z)) in [fore, aft].into_iter().enumerate() {
        if level == 2 && i == 0 { continue; }
        let (a, b) = (z + 0.1, at[2] - 0.25);
        m.boxed(Frame { at: [x, y, (a + b) / 2.0], ..STILL }, [0.045, 0.045, (a - b) / 2.0], &dark, if level == 2 { 0b001111 } else { 0b111111 });
        if level == 0 { for z in [z - 0.01, -z + 0.01] { m.lashed(Frame { x: [0.0, 0.0, 1.0], y: [1.0, 0.0, 0.0], z: [0.0, 1.0, 0.0], at: [x, y, z] }, [0.0485, 0.0485], 4); } }
    }
    if level < 2 {
        let post = at[0] - 0.238;
        let (low, high) = (at[1] - 0.308, aft.1 + 0.144);
        for z in [at[2] + 0.195, at[2] - 0.195] {
            m.boxed(Frame { at: [post, (low + high) / 2.0, z], ..STILL }, [0.035, (high - low) / 2.0, 0.03], &dark, 0b111111);
            if level == 0 {
                for y in [aft.1 + 0.066, aft.1 - 0.066] { m.lashed(Frame { x: [0.0, 1.0, 0.0], y: [0.0, 0.0, 1.0], z: [1.0, 0.0, 0.0], at: [post, y, z] }, [0.033, 0.038], 2); }
                // (a strut from the forward beam's end down to the board's foot; the inner one went into her side and only its tip was seen)
                if z > at[2] { continue; }
                let (a, b) = ([fore.0 + 0.02, fore.1 - 0.05, z], [post - 0.022, at[1] - 0.238, z]);
                let w = unit(sub(b, a));
                m.boxed(Frame { x: w, y: [-w[1], w[0], 0.0], z: [0.0, 0.0, 1.0], at: lerp(a, b, 0.5) }, [dot(sub(b, a), sub(b, a)).sqrt() / 2.0, 0.022, 0.02], &dark, 0b111111);
            }
        }
        // the tank, on her floor ahead of the feet of whoever steers her, and its hose: aft along the floor on their left, under their thwart, up
        // her right side behind them and over it behind the beams, clear of the arm at the tiller, to the side of the cover
        let red = surf(PLASTIC, true, 0xc62828);
        let x = at[0] - 1.7;
        let floor = |x: f64, z: f64| (c.planks(x / c.long + 0.5, z) + 0.01).max(stowed(kind).map_or(0.0, |w| w.floor));
        let foot = floor(x, 0.0);
        let tank = Frame { at: [x, foot + 0.14, 0.0], ..STILL };
        if level == 0 {
            m.rounded(tank, [0.24, 0.14, 0.16], 0.045, &red);
            m.boxed(Frame { at: [x + 0.12, foot + 0.295, -0.05], ..STILL }, [0.035, 0.018, 0.035], &surf(PLASTIC, true, 0x1a1a1c), 0b110111);
            m.boxed(Frame { at: [x - 0.03, foot + 0.305, 0.0], ..STILL }, [0.09, 0.014, 0.018], &red, 0b110111);
            let over = at[0] - 0.16;
            let g = side(over);
            let on = |x: f64, z: f64| [x, floor(x, z) + 0.024, z];
            let up = |k: f64| { let y = floor(over, 0.0) * (1.0 - k) + g[1] * k; [over, y, 0.058 - c.within(over / c.long + 0.5, y)] };
            // (over the gunwale and the strip on it, both ways a finger clear)
            let (rim, out) = (g[1] + 0.055 * fit(kind).rim, g[0] + 0.036 * fit(kind).rim + 0.045);
            let p = [[x + 0.16, foot + 0.26, 0.04], [x + 0.29, foot + 0.23, 0.06], [x + 0.37, foot + 0.12, 0.09], on(x + 0.5, 0.14), on(at[0] - 0.95, 0.2), on(at[0] - 0.7, 0.1), on(over - 0.03, -0.1),
                up(0.25), up(0.6), [over, g[1] - 0.05, 0.1 - g[0]], [over, rim + 0.022, 0.09 - g[0]], [over, rim + 0.042, 0.06 - g[0]],
                [over, rim + 0.042, -g[0] - 0.01], [over, rim + 0.012, -out], [over + 0.01, at[1] + 0.34, at[2] + 0.135], [at[0] - 0.1, at[1] + 0.2, at[2] + 0.09]];
            m.tube(&p, 0.011, 5, &surf(RUBBER, false, 0xffffff));
        } else {
            m.boxed(tank, [0.24, 0.14, 0.16], &red, 0b110111);
        }
    }
    let first = m.index.len() + p.clamp;
    p.hang(m, 0, at, Some(if up { (TILTED, TILTED - raised, ACROSS) } else { (0.0, -raised, ACROSS) }), leg);
    m.steers = [first as u32, (m.index.len() - first) as u32];
    m.bare = false;
}

/// where each model from outside is in the pack (tools/models/craftpack.mjs MESHES): the jet ski's three levels, the motor's; the fishing
/// boat's outside, inside, wheel, then all of her in one, middle and far; the rod, its reel, the crank, the middle rod, the reels of the middle
/// and the far one; the fishing boat's names and stripe, on her near level and her middle one; the jet ski as she is under the player, and
/// the hire number of each of her paints
const SKI: usize = 0;
const MOTOR: usize = 3;
const SHIP: usize = 6;
const RODS: usize = 11;
const LETTERS: usize = 17;
const RIDDEN: usize = 19;
const HIRED: usize = 20;
const HIRED_MID: usize = 23;
#[cfg(test)]
const PARTS: usize = 26;
/// the jet ski's paints: her hull and deck, her panels, her trim, her bottom, her mats, her saddle (tools/models/skipaint.py JOBS, which has them
/// for the pictures of her middle and far levels; near by each corner is told which of them it has, tools/models/skicut.mjs)
const JOBS: [[u32; 6]; 3] = [
    [0xe9edef, 0x1557b0, 0x12233f, 0xdfe4e7, 0x2b3036, 0xa3c0eb],
    [0xc4161c, 0xeceae6, 0x17181a, 0xe6e4e0, 0x26272a, 0xe8a2a3],
    [0xf4bd0c, 0x16181b, 0x16181b, 0x1a1c20, 0x3a3d42, 0xf8dca6],
];

/// the models from outside (tools/models/craftpack.mjs writes it: "CRF3")
#[derive(Default)]
pub struct Pack { parts: Vec<Part> }
struct Part {
    at: Vec<[f32; 3]>,
    normal: Vec<[f32; 3]>,
    uv: Vec<[f32; 2]>,
    /// a colour a corner where it has no picture, or the first of the four which of JOBS it is painted with (0: as pictured); none
    colour: Vec<[u8; 4]>,
    index: Vec<u16>,
    /// how many of its indices, the first, are a motor's clamp's (a jet ski's bars'), then its tiller's
    clamp: usize,
    tiller: usize,
    /// a paint job each: the layer of its picture (under 0: none, a colour a corner), of its normals, where it is there and how large
    pics: [[f32; 5]; 3],
}

impl Pack {
    pub fn read(b: &[u8]) -> Pack {
        let u = |o: usize| b.get(o..o + 4).map(|v| u32::from_le_bytes(v.try_into().unwrap()) as usize);
        let read = || -> Option<Vec<Part>> {
            if b.get(..4)? != b"CRF3" { return None; }
            let n = u(4)?;
            let mut o = 8 + n * 76;
            (0..n).map(|k| {
                let h = 8 + k * 76;
                let (nv, ni) = (u(h)?, u(h + 4)?);
                let mut pics = [[0.0; 5]; 3];
                for (p, pic) in pics.iter_mut().enumerate() { for (e, v) in pic.iter_mut().enumerate() { *v = f32::from_bits(u(h + 16 + p * 20 + e * 4)? as u32); } }
                let mut floats = |per: usize| -> Option<Vec<f32>> { let v = b.get(o..o + nv * per * 4)?; o += nv * per * 4; Some(v.chunks_exact(4).map(|c| f32::from_le_bytes(c.try_into().unwrap())).collect()) };
                let (at, normal, uv) = (floats(3)?, floats(3)?, floats(2)?);
                let colour = if pics[0][0] < 0.0 || pics[1][0] == -2.0 { let v = b.get(o..o + nv * 4)?; o += nv * 4; v.chunks_exact(4).map(|c| c.try_into().unwrap()).collect() } else { vec![] };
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
    /// set into a model at `to`, in paint job `k`; `tilt`: a motor's all but its clamp turned up by the first about its clamp's top, its
    /// tiller by the second about its own root and moved across by the third; `leg`: its shaft longer by that
    fn hang(&self, m: &mut Mesh, k: usize, to: V, tilt: Option<(f64, f64, f64)>, leg: f64) {
        // (one picture does for every paint where each corner says which paint it has)
        let pic = self.pics[if self.pics[1][0] == -2.0 { 0 } else { k.min(2) }];
        let first = m.at.len() / 3;
        // (a corner is its clamp's, its tiller's or neither's: they are pieces of their own, sharing none)
        let mut whose = vec![2u8; self.at.len()];
        for (i, v) in self.index.iter().enumerate().take(self.clamp + self.tiller) { whose[*v as usize] = (i >= self.clamp) as u8; }
        let turn = |p: V, by: f64, about: [f64; 2]| { let ((s, c), x, y) = (by.sin_cos(), p[0] - about[0], p[1] - about[1]); [about[0] + x * c - y * s, about[1] + x * s + y * c, p[2]] };
        let paints: [[u8; 3]; 7] = std::array::from_fn(|i| if i == 0 { [255; 3] } else { bytes(light(JOBS[k.min(2)][i - 1])) });
        const PIVOT: [f64; 2] = [-0.02, 0.0];
        const ROOT: [f64; 2] = [-0.136, 0.1];
        for i in 0..self.at.len() {
            let (mut p, mut n) = (self.at[i].map(|v| v as f64), self.normal[i].map(|v| v as f64));
            if leg > 0.0 && whose[i] == 2 && p[1] < -0.3 { p[1] -= leg; }
            if let Some((all, own, across)) = tilt {
                if whose[i] == 1 {
                    let root = turn([ROOT[0], ROOT[1], 0.0], all, PIVOT);
                    p = add(turn(p, own, ROOT), [root[0] - ROOT[0], root[1] - ROOT[1], across]);
                    n = turn(n, own, [0.0; 2]);
                } else if whose[i] == 2 { p = turn(p, all, PIVOT); n = turn(n, all, [0.0; 2]); }
            }
            // (wood is the kit's, stained: its uvs are in the kit's tiles and the colour follows the number)
            let wood = pic[0] >= 0.0 && self.colour.get(i).is_some_and(|c| c[0] == WOOD);
            let s = if pic[0] < 0.0 { let c = self.colour[i]; Surf { kit: [PLASTIC as u8, 255, 0, 0], tile: 1.0, colour: [c[0], c[1], c[2]] } }
                else if wood { let c = self.colour[i]; Surf { kit: [TIMBER as u8, 255, 0, 0], tile: 1.0, colour: [c[1], c[2], c[3]] } }
                else { Surf { kit: [CRAFT as u8 + pic[0] as u8, pic[1] as u8 + 1, 72, 0], tile: 1.0, colour: self.colour.get(i).map_or([255; 3], |c| paints[c[0].min(6) as usize]) } };
            let uv = if wood { [self.uv[i][0] as f64, self.uv[i][1] as f64] } else if pic[0] < 0.0 { [p[0] + p[1], p[2] + p[1]] } else { [(pic[2] + pic[4] * self.uv[i][0]) as f64, (pic[3] + pic[4] * self.uv[i][1]) as f64] };
            m.put(add(p, to), n, uv, &s);
        }
        m.index.extend(self.index.iter().map(|v| v + first as u16));
    }
}

/// Where the fishing boat's rod stands: in a steel holder bolted to the inner edge of her rail's plank (z 1.425, 1.73 to 1.93 up), on her left by where one fishes from her (accra-phys rod.rs AFT):
/// the middle of the bolted plate (her model's axes: bow at -x, left +z), and the way the rod leans, aft
const ROD_STANDS: (V, V) = ([1.6, 1.83, 1.418], [0.2, 1.0, 0.0]);
/// The rod in her, at `level` (0, 1), what of her is lent out. (Kobina, 2 Jan 2027: "I didn't see the fishing rod in it")
fn rod_in_her(m: &mut Mesh, pack: &Pack, level: usize) {
    let (at, along) = ROD_STANDS;
    let x = unit(along);
    // (its reel to the deck's side)
    let y = unit(sub([0.0, 0.0, 1.0], mul(x, x[2])));
    let (was, bare) = (m.frame, m.bare);
    let butt = pack.parts.get(RODS + 3).map_or(-0.3, |p| p.at.iter().fold(0.0f32, |a, v| a.min(v[0]))) as f64;
    // (the plate is 85 mm up the holder, the holder's middle 34 mm in from it)
    (m.frame, m.bare) = (Frame { x, y, z: cross(x, y), at: sub(sub(at, mul(x, butt + 0.085)), mul(y, 0.034)) }, true);
    const STEEL: usize = 11;
    let steel = Surf { kit: [STEEL as u8, 0, 220, 0], tile: TILE[STEEL], colour: [255; 3] };
    // (the holder is hers and stays: a tube, and the plate it is bolted to her side by)
    let sides = [12, 6][level];
    m.tube(&[[butt - 0.03, 0.0, 0.0], [butt + 0.2, 0.0, 0.0]], 0.027, sides, &steel);
    m.tube(&[[butt + 0.2, 0.0, 0.0], [butt + 0.201, 0.0, 0.0]], 0.032, sides, &steel);
    m.boxed(Frame { at: [butt + 0.085, 0.034, 0.0], ..STILL }, [0.07, 0.008, 0.035], &steel, 0b111111);
    let first = m.index.len() as u32;
    for k in [[3, 4], [3, 5]][level] { if let Some(p) = pack.parts.get(RODS + k) { p.hang(m, 0, [0.0; 3], None, 0.0); } }
    m.lent = [first, m.index.len() as u32 - first];
    (m.frame, m.bare) = (was, bare);
}

/// a model (CANOE .. JET) of a design (a canoe's, or a jet ski's paint job) at a level; `up`: her motor tilted up (a jet ski: the one the player
/// rides, whose nearest level is finer, the camera two to five metres off her); `flags`: with her flags in the model. None: nothing to make it from
pub fn make(pack: &Pack, kind: u32, design: usize, level: usize, up: bool, flags: bool) -> Option<Mesh> {
    let mut m = Mesh::new();
    let level = level.min(LEVELS - 1);
    // (half of her has its own middle at the model's; broken diagonally, the stern piece pulled off a little and turned)
    match kind {
        CANOE | CANOE_SMALL | CANOE_LARGE | CANOE_LARGEST => { canoe(&mut m, kind, design, level, None, flags); motor(&mut m, pack, kind, level, up); }
        BOW | STERN => { m.frame.at[0] = if kind == BOW { 3.5 } else { -3.5 }; canoe(&mut m, kind, design, level, Some(Break { bow: kind == BOW, t0: 0.5, slant: 0.01 }), false); }
        BROKEN => {
            canoe(&mut m, kind, design, level, Some(Break { bow: true, t0: 0.47, slant: 0.11 }), false);
            m.frame = Frame::new([0.75, 0.0, 0.4], 0.0, -0.16, 0.0);
            canoe(&mut m, kind, design, level, Some(Break { bow: false, t0: 0.47, slant: 0.11 }), false);
        }
        JET => {
            let p = pack.parts.get(if level == 0 && up { RIDDEN } else { SKI + level })?;
            p.hang(&mut m, design, [0.0; 3], None, 0.0);
            m.steers = [0, p.clamp as u32];
            if level < 2 { m.bare = true; if let Some(p) = pack.parts.get([HIRED, HIRED_MID][level] + design.min(2)) { p.hang(&mut m, 0, [0.0; 3], None, 0.0); } }
        }
        FISHING_BOAT if level > 0 => {
            pack.parts.get(SHIP + 2 + level)?.hang(&mut m, 0, [0.0; 3], None, 0.0);
            // (her name in the middle model's picture could not be read; far off it is in the picture)
            if level == 1 { m.bare = true; if let Some(p) = pack.parts.get(LETTERS + 1) { p.hang(&mut m, 0, [0.0; 3], None, 0.0); } rod_in_her(&mut m, pack, 1); }
        }
        FISHING_BOAT => {
            // (her wheel first: what turns. What stands about her deck is not her length or her beam)
            m.bare = true;
            for k in [2, 1, 0] { m.bare = k > 0; pack.parts.get(SHIP + k)?.hang(&mut m, 0, [0.0; 3], None, 0.0); if k == 2 { m.steers = [0, m.index.len() as u32]; } }
            m.bare = true;
            if let Some(p) = pack.parts.get(LETTERS) { p.hang(&mut m, 0, [0.0; 3], None, 0.0); }
            rod_in_her(&mut m, pack, 0);
        }
        PADDLE => paddle(&mut m, STILL, design, level),
        OAR => oar(&mut m, STILL, level),
        ROD => {
            // (the crank first; of one in the hand, `up`, what turns has a one in the kit's last number, src/render/rod.ts)
            for &k in [&[2, 1, 0][..], &[4, 3], &[5, 3]][level] {
                pack.parts.get(RODS + k)?.hang(&mut m, 0, [0.0; 3], None, 0.0);
                if k == 2 { m.steers = [0, m.index.len() as u32]; if up { for c in m.kit.chunks_exact_mut(4) { c[3] = 255; } } }
            }
            // (straight, the remesher left a tube from ring to ring; one that is to bend has corners every so far along it)
            let n = [18, 9, 6][level];
            if up { for i in 0..n { m.cut_x(ROD_GIVES + (ROD_TIP[0] - ROD_GIVES) * (i as f32 + 0.35) / n as f32); } }
        }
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
    const RAIL: f32 = 0.35;
    let last = (STATIONS - 1) as f32;
    if let (Some(c), Some(_)) = (canoe_hull(kind), crate::craft_table::kind(kind)) {
        // (with the posts at her ends: without them the sea was drawn over the outer half of each, 24 Dec 2026)
        let long = c.long + 2.0 * (POST_OUT - POST_IN);
        let mut o = vec![long as f32];
        for i in 0..STATIONS {
            let t = ((i as f64 / last as f64 - 0.5) * long / c.long + 0.5).clamp(0.0, 1.0);
            let ([z, y], [_, floor]) = (c.section(t, 0.0), c.section(t, PI / 2.0));
            let end = i == 0 || i == STATIONS - 1;
            o.extend([(z.max(if end { POST_HALF } else { 0.0 }) * 0.97) as f32, (floor + if end { -0.002 } else { 0.01 }) as f32, y as f32]);
        }
        o.push(0.0);
        return Some(o);
    }
    if kind == FISHING_BOAT {
        let k = crate::craft_table::kind(kind)?;
        let mut o = vec![k.long];
        for s in k.sections() { o.extend([s.half * 0.97, s.keel + 0.01, s.side]); }
        o.push(k.rail);
        return Some(o);
    }
    let part = if kind == JET { pack.parts.get(SKI)? } else { return None };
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
        // (her flank just under the rail: the rail itself stands out over the water)
        let wide = cut.iter().fold(0.0f32, |m, c| m.max(c[1])).min(at(RAIL - 0.05).max(0.05) * 1.02);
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

/// a canoe's flags, for the flag asset (src/render/flags): of each where its pole stands in her model (x, y; on her middle), how high it is,
/// the flag's length and height (m)
pub fn flags(kind: u32) -> Vec<f32> { poles(kind).into_iter().flatten().map(|v| v as f32).collect() }
/// the same: a pole stands on what is under it (a thwart, the net, her planks), its top as high over her side as `Fit::flags` says
fn poles(kind: u32) -> Vec<[f64; 5]> {
    let (Some(c), Some(_)) = (canoe_hull(kind), crate::craft_table::kind(kind)) else { return vec![] };
    fit(kind).flags.iter().map(|&[t, high, fly, hoist]| {
        let x = (t - 0.5) * c.long;
        let foot = tread(kind, -x as f32, 0.0) as f64 - 0.02;
        [x, foot, c.section(t, 0.0)[1] + high - foot, fly, hoist]
    }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    /// no flag's pole hangs in the air: its foot is in what one treads on there, and it is long enough to stand over her side
    #[test]
    fn poles_stand() {
        for kind in [CANOE, CANOE_LARGE, CANOE_LARGEST] {
            let all = poles(kind);
            assert!(all.len() >= 3);
            for [x, foot, high, ..] in all {
                let under = tread(kind, -x as f32, 0.0) as f64;
                let side = canoe_hull(kind).unwrap().section(x / canoe_hull(kind).unwrap().long + 0.5, 0.0)[1];
                println!("kind {kind}: a pole at {x:.2}, from {foot:.2} (her side {side:.2}), {high:.2} m");
                assert!((under - foot - 0.02).abs() < 1e-6 && foot + high > side + 1.5 && high < 5.0);
            }
        }
    }
    /// the hands the game puts on what steers her are round what is drawn there: the middle of the tiller, or of the wheel's rim or the bars, cut across
    /// at the hand (the steering hand was shut on nothing 17 cm beside the tiller of all three canoes, seen from ahead and from above only)
    #[test]
    fn tiller_in_the_hand() {
        let pack = pack();
        for kind in [CANOE, CANOE_LARGE, CANOE_LARGEST, FISHING_BOAT, JET] {
            let m = make(&pack, kind, 0, 0, false, true).unwrap();
            let k = crate::craft_table::kind(kind).unwrap();
            let of = if fit(kind).motor.is_some() && kind != FISHING_BOAT && kind != JET { pack.parts[MOTOR].tiller } else { m.steers[1] as usize };
            let at = |i: usize| { let v = m.index[m.steers[0] as usize + i] as usize * 3; [-m.at[v] as f64, m.at[v + 1] as f64, -m.at[v + 2] as f64] };
            let mut hands: Vec<V> = k.seats[0].hands.into_iter().flatten().map(|h| h.map(|v| v as f64)).collect();
            // (a wheel's two are its width: held at ten and two, 0.96 rad from its top, at 0.97 of its half: accra-phys board.rs rim_hands)
            if kind == FISHING_BOAT {
                let (mid, half) = (lerp(hands[0], hands[1], 0.5), (hands[1][2] - hands[0][2]) / 2.0 * 0.97);
                hands = [-1.0, 1.0].iter().map(|s| add(mid, [0.0, half * 0.96f64.cos(), s * half * 0.96f64.sin()])).collect();
            }
            for hand in hands {
                // (which way it runs there: a raised tiller, the wheel's rim round its middle, the bars)
                let w = match kind {
                    JET => [0.0, 0.0, 1.0],
                    FISHING_BOAT => {
                        let c: [f64; 3] = std::array::from_fn(|e| { let (lo, hi) = (0..of).map(|i| at(i)[e]).fold((9.0f64, -9.0f64), |b, v| (b.0.min(v), b.1.max(v))); (lo + hi) / 2.0 });
                        unit([0.0, hand[2] - c[2], c[1] - hand[1]])
                    }
                    _ => unit([RAISED.cos(), RAISED.sin(), -0.107]),
                };
                let (mut lo, mut hi) = ([9.0f64; 3], [-9.0f64; 3]);
                for t in 0..of / 3 { for e in 0..3 {
                    let (a, b) = (sub(at(t * 3 + e), hand), sub(at(t * 3 + (e + 1) % 3), hand));
                    let (da, db) = (dot(a, w), dot(b, w));
                    if da * db > 0.0 || da == db { continue; }
                    let p = lerp(a, b, da / (da - db));
                    if dot(p, p) < 0.07 * 0.07 { for i in 0..3 { lo[i] = lo[i].min(p[i]); hi[i] = hi[i].max(p[i]); } }
                } }
                let mid: [f64; 3] = std::array::from_fn(|i| (lo[i] + hi[i]) / 2.0);
                println!("kind {kind}: hand {hand:.3?}, the middle of what is drawn there {mid:.3?} from it, {:.3?} across", sub(hi, lo));
                assert!(dot(mid, mid).sqrt() < 0.02 && hi[1] > lo[1]);
            }
        }
    }
    /// the one model in any design, its codes read as the shader reads them (material.ts KIT_CRAFT), is the model of each design
    #[test]
    fn one_model_is_every_design() {
        let (pack, p) = (pack(), paints());
        for (slot, kind) in PAINTS.iter().enumerate() { for level in 0..LEVELS {
            let any = make(&pack, *kind, ANY, level, false, true).unwrap();
            for d in 0..4 {
                let own = make(&pack, *kind, d, level, false, true).unwrap();
                assert_eq!((&any.at, &any.index), (&own.at, &own.index));
                for i in 0..any.at.len() / 3 {
                    let (mut kit, mut c, mut v) = (any.kit[i * 4] as usize, [0, 1, 2].map(|e| any.colour[i * 3 + e] as f32 / 255.0), any.uv[i * 2 + 1]);
                    if kit >= ANYS {
                        let (k, what) = ((kit - ANYS) / 3, (kit - ANYS) % 3);
                        assert_eq!(k, slot);
                        let at = k * 36;
                        if what < 2 { kit = p[at + 3] as usize; for e in 0..3 { c[e] *= p[at + 4 + what * 16 + d * 4 + e]; } }
                        else { let n = d % p[at + 2] as usize; let s = p[at + 1] as usize; kit = p[at] as usize + n / s; v += (n % s) as f32 / s as f32; }
                    }
                    assert_eq!(kit, own.kit[i * 4] as usize, "{kind} {d} {i}");
                    assert_eq!(any.kit[i * 4 + 1..i * 4 + 4], own.kit[i * 4 + 1..i * 4 + 4]);
                    assert!((0..3).all(|e| (c[e] - own.colour[i * 3 + e] as f32 / 255.0).abs() < 1e-5) && (v - own.uv[i * 2 + 1]).abs() < 1e-5 && any.uv[i * 2] == own.uv[i * 2]);
                }
            }
        } }
    }
    fn pack() -> Pack { Pack::read(&std::fs::read(std::env::var("CRAFT").unwrap_or("../../public/textures/craft.bin".into())).unwrap_or_default()) }

    /// every model at every level: whole numbers, unit normals facing the way their triangles do, no corner left out, fewer triangles a level
    #[test]
    fn crafts() {
        let pack = pack();
        assert!(pack.parts.len() == PARTS, "public/textures/craft.bin: node tools/models/craftpack.mjs");
        for (kind, name) in [(CANOE, "canoe"), (BOW, "bow half"), (STERN, "stern half"), (BROKEN, "broken"), (JET, "jet ski"), (CANOE_SMALL, "small canoe"), (CANOE_LARGE, "large canoe"), (CANOE_LARGEST, "purse-seine canoe"), (FISHING_BOAT, "fishing boat"), (PADDLE, "paddle"), (OAR, "oar"), (ROD, "rod")] {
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
                    if ![JET, FISHING_BOAT, ROD].contains(&kind) { for t in m.index.chunks_exact(3) {
                        let p: Vec<V> = t.iter().map(|i| m.place(*i as usize)).collect();
                        let f = cross(sub(p[1], p[0]), sub(p[2], p[0]));
                        if m.kit[t[0] as usize * 4] >= 33 && m.kit[t[0] as usize * 4] <= 34 || m.kit[t[0] as usize * 4] == PLASTIC as u8 { continue; }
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
    /// a canoe's net lies within her planks, corners and faces, at every level (its foot stood out through the largest two, 25 Dec 2026)
    #[test]
    fn nets_are_aboard() {
        let p = pack();
        for kind in [CANOE, CANOE_SMALL, CANOE_LARGE, CANOE_LARGEST] { for level in 0..LEVELS {
            let (m, c) = (make(&p, kind, 0, level, false, false).unwrap(), canoe_hull(kind).unwrap());
            let mut most = 0.0f64;
            for t in m.index.chunks_exact(3).filter(|t| m.kit[t[0] as usize * 4] == (CRAFT + NET) as u8) {
                let q: Vec<V> = t.iter().map(|i| m.place(*i as usize)).collect();
                for k in [[1.0, 0.0, 0.0], [0.5, 0.5, 0.0], [0.0, 0.5, 0.5], [0.5, 0.0, 0.5], [0.34, 0.33, 0.33]] {
                    let at = add(add(mul(q[0], k[0]), mul(q[1], k[1])), mul(q[2], k[2]));
                    let u = at[0] / c.long + 0.5;
                    let ([z, top], [_, low]) = (c.section(u, 0.0), c.section(u, PI / 2.0));
                    let half = (1.0 - ((top - at[1]) / (top - low)).clamp(0.0, 1.0).powi(2)).sqrt() * z;
                    most = most.max(at[2].abs() / half.max(0.02));
                }
            }
            assert!(most > 0.6 && most < 0.955, "{kind} level {level}: her net to {most:.3} of her side");
        } }
    }
    /// every paint job of the jet ski shows its own picture and its own colours at every level (the second and third were black near by, 25 Dec 2026)
    #[test]
    fn jet_paints() {
        let p = pack();
        for level in 0..LEVELS { for up in [false, true] { for design in 0..3 {
            let m = make(&p, JET, design, level, up, false).unwrap();
            let number = if level < 2 { p.parts[[HIRED, HIRED_MID][level] + design].at.len() } else { 0 };
            assert_eq!(m.kit.chunks_exact(4).filter(|c| c[0] == PLASTIC as u8).count(), number, "level {level}, paint {design}");
            if level < 2 { for job in &JOBS[design][..3] { let c = bytes(light(*job)); assert!(m.colour.chunks_exact(3).any(|q| q == c), "level {level}, paint {design}: no {job:06x}"); } }
        } } }
    }
    /// a rod in the hand has corners often enough along it to bend round: nowhere along what bends does a triangle span more than two of its lengths
    #[test]
    fn rod_in_hand() {
        let p = pack();
        for level in 0..LEVELS {
            let (still, m) = (make(&p, ROD, 0, level, false, false).unwrap(), make(&p, ROD, 0, level, true, false).unwrap());
            let most = m.index.chunks_exact(3).map(|t| { let x = [0, 1, 2].map(|k| m.at[t[k] as usize * 3]); x.iter().fold(f32::MIN, |a, b| a.max(*b)) - x.iter().fold(f32::MAX, |a, b| a.min(b.max(ROD_GIVES))) }).fold(0.0, f32::max);
            println!("rod {level}: {} triangles, in the hand {}, the longest {most:.3} m, its crank {:?}", still.index.len() / 3, m.index.len() / 3, m.steers);
            assert!(most < 2.05 * (ROD_TIP[0] - ROD_GIVES) / [18.0, 9.0, 6.0][level]);
            assert!((level == 0) == (m.steers[1] > 0) && m.kit.chunks_exact(4).filter(|c| c[3] == 255).count() == if level == 0 { m.index[..m.steers[1] as usize].iter().collect::<std::collections::HashSet<_>>().len() } else { 0 });
        }
    }
    /// the sea is kept out of her: a table a boat, as wide, as low and as high as she is
    #[test]
    fn hulls_of_all() {
        let p = pack();
        assert!(hull(&p, BOW).is_none() && hull(&Pack::default(), JET).is_none());
        for (kind, long, wide, deep) in [(CANOE, 14.09, 1.05, 0.95), (JET, 3.42, 0.53, 0.47), (CANOE_SMALL, 6.29, 0.42, 0.46), (CANOE_LARGE, 17.09, 1.2, 1.25), (CANOE_LARGEST, 21.09, 1.45, 1.6), (FISHING_BOAT, 8.48, 1.68, 1.5)] {
            let h = hull(&p, kind).unwrap();
            println!("{:.3} long: {}", h[0], h[1..1 + STATIONS * 3].chunks_exact(3).map(|s| format!("{:.2}/{:.2}..{:.2}", s[0], s[1], s[2])).collect::<Vec<_>>().join(" "));
            assert!(h.len() == 2 + STATIONS * 3 && (h[0] - long).abs() < 0.02 && (h[49] > 0.2) == (kind == JET || kind == FISHING_BOAT));
            let most = h[1..1 + STATIONS * 3].chunks_exact(3).fold(0.0f32, |m, s| m.max(s[0]));
            assert!((most - 0.97 * wide).abs() < 0.03, "{most}");
            for s in h[1..1 + STATIONS * 3].chunks_exact(3) { assert!(s[0] > 0.03 && s[1] >= 0.0 && s[2] > s[1] && s[2] - s[1] < 2.0 * deep && s[0] < wide + 0.05); }
            // (a jet ski's goes down to her keel's flat, but at her bow and her stern's end, and up over her tray's sides)
            if kind == JET { for s in h[1..1 + STATIONS * 3].chunks_exact(3).skip(4).take(9) { assert!(s[1] < 0.09 && s[2] > 0.43, "{s:?}"); } }
        }
    }
    /// a foot put down where `tread` says stands on what is drawn there: her boards, a thwart, the net's flakes, nowhere through them and nowhere over them
    #[test]
    fn trodden() {
        let p = pack();
        for kind in [CANOE, CANOE_SMALL, CANOE_LARGE, CANOE_LARGEST] {
            let (m, c) = (make(&p, kind, 0, 0, false, false).unwrap(), canoe_hull(kind).unwrap());
            // (what lies loose on it is not trodden on: the net's rope and corks, paddles, oar, tank)
            let ts: Vec<([V; 3], bool)> = m.index.chunks_exact(3).filter(|t| { let k = m.kit[t[0] as usize * 4]; k != FABRIC as u8 && k != PLASTIC as u8 })
                .map(|t| ([0, 1, 2].map(|e| m.place(t[e] as usize)), m.kit[t[0] as usize * 4] == (CRAFT + NET) as u8)).collect();
            // (the highest drawn under a place and not over `lid`, and whether it is net)
            let under = |x: f64, z: f64, lid: f64| ts.iter().filter_map(|(q, net)| {
                let d = (q[1][0] - q[0][0]) * (q[2][2] - q[0][2]) - (q[2][0] - q[0][0]) * (q[1][2] - q[0][2]);
                let u = ((x - q[0][0]) * (q[2][2] - q[0][2]) - (q[2][0] - q[0][0]) * (z - q[0][2])) / d;
                let v = ((q[1][0] - q[0][0]) * (z - q[0][2]) - (x - q[0][0]) * (q[1][2] - q[0][2])) / d;
                (d.abs() > 1e-9 && u >= 0.0 && v >= 0.0 && u + v <= 1.0).then(|| (q[0][1] + (q[1][1] - q[0][1]) * u + (q[2][1] - q[0][1]) * v, *net)).filter(|y| y.0 < lid)
            }).fold((f64::MIN, false), |a, b| if b.0 > a.0 { b } else { a });
            let (mut most, mut sum, mut n) = ([[0.0f64; 2]; 2], [0.0f64; 2], [0usize; 2]);
            let mut far = 0;
            for i in 0..90 { for j in 0..9 {
                let (x, k) = ((i as f64 / 89.0 - 0.5) * 0.76 * c.long, (j as f64 / 8.0 - 0.5) * 1.5);
                let z = k * c.section(x / c.long + 0.5, 0.0)[0] * 0.8;
                let y = tread(kind, -x as f32, -z as f32) as f64;
                // (on the net a shoe, a hand wide, stands on the highest under it; the paddles lie 2 cm over the thwarts)
                let here = under(x, z, y + 0.12);
                let got = if here.1 { [[0.0, 0.0], [0.05, 0.0], [-0.05, 0.0], [0.0, 0.04], [0.0, -0.04]].map(|e| under(x + e[0], z + e[1], y + 0.12)).into_iter().fold(here, |a, b| if b.0 > a.0 && b.1 { b } else { a }) } else { here };
                let (w, off) = (got.1 as usize, y - got.0);
                // (on a thwart's very edge the drawn one may have ended)
                if stowed(kind).unwrap().thwarts.iter().any(|t| ((x - t).abs() - stowed(kind).unwrap().broad).abs() < 0.01) { continue; }
                far += (off.abs() > 0.1) as usize;
                most[w] = [most[w][0].min(off), most[w][1].max(off)];
                sum[w] += off.abs(); n[w] += 1;
            } }
            println!("{kind}: wood {:.3?} mean {:.3} of {}; net {:.3?} mean {:.3} of {}", most[0], sum[0] / n[0] as f64, n[0], most[1], sum[1] / n[1] as f64, n[1]);
            // (the few: a net's outermost corners, a paddle on a thwart)
            assert!(far <= 8 && n[1] > 150 && sum[0] / (n[0] as f64) < 0.015 && sum[1] / (n[1] as f64) < 0.03, "{kind}: {far} far off");
        }
        let (now, mut all) = (std::time::Instant::now(), 0.0);
        for i in 0..10000 { all += tread(CANOE_LARGEST, (i % 160) as f32 * 0.1 - 8.0, (i % 17) as f32 * 0.1 - 0.8); }
        println!("{:.2} us each ({all})", now.elapsed().as_secs_f64() * 100.0);
    }
    /// drawn up on a beach she has no sand in her: her boards are over what she beds in, from end to end of where her planks are not (seen in the
    /// game, 25 Dec 2026: a smooth tongue of sand between the 14 m canoe's thwarts and another in the dugout)
    #[test]
    fn no_sand_in_her() {
        for kind in [CANOE, CANOE_SMALL, CANOE_LARGE, CANOE_LARGEST] {
            let c = canoe_hull(kind).unwrap();
            let (h, y) = (Hull { c, brk: None, lip: IN_Y }, stowed(kind).unwrap().floor);
            let sand = c.section(0.5, PI / 2.0)[1] + crate::craft_table::bed(kind) as f64;
            assert!(y > sand + 0.02 && (crate::craft_table::kind(kind).unwrap().floor as f64 - y).abs() < 1e-6, "{kind}: sand to {sand}, boards at {y}");
            for i in 0..=200 {
                let t = i as f64 / 200.0;
                let planks = c.section(t, PI / 2.0)[1] + IN_Y;
                assert!(h.within(t, y) > 0.07 * c.wide || planks > sand + 0.02, "{kind} at {t}: planks {planks}, sand {sand}");
            }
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
