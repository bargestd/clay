//! The clothes worker's fitting in Rust (Adam at scale, 13 Dec 2026; Kobina, 13 Dec 2026: "if anthing can be come
//! rust/wasm it must become rust/wasm"). Adam's own maths, ported as they are, nothing changed or approximated:
//! - cloth.ts: clothOf, ringsOf (its weld and its Dijkstra per opening), seatsOf (the union-find, the box grids, the
//!   closest points) and seat, waistOf, level and stiffen, placeRings (eigenSym3) and applyRings (ringAffine);
//! - fitter.ts: make's loops (the openings' cloth vertices, the glasses' parts and anchors, the own correctives'
//!   ids), levelAnchors, carried, skinned's render copies, hatVolume's crown, measureStance's sole sides and floor,
//!   footInShoe, overLayer (baseLayerIndices here, the shape by finish.rs's twin of BaseLayerShape), hash53 and the
//!   hidden masks' OR;
//! - heel.ts shellScales (footAtBall); lod.ts readLod's checks; worker.ts's base-vertex scan.
//!
//! Bit for bit with the TypeScript (proved on the street-life recordings: tools/human/scale/fitcheck.mjs), its traps
//! kept as clothrender.rs and finish.rs keep them:
//! - every sum and product in f64, in the TypeScript's order, rounded to f32 exactly where it stores into a
//!   Float32Array; `x ** 2` as `x * x` (V8's pow for 2); Math.hypot V8's (finish.rs); Math.min/max with NaN and ±0 as
//!   JavaScript has them; Math.round up from a half; a read past an array NaN, a write past it nothing;
//! - Math.sin, Math.cos and Math.atan2 are the engine's own (imported: Rust's atan2, musl's, differs from Node's in
//!   the last bit on 3683 of 5,000,000 random inputs, and an engine's may differ from another's). sin and cos run at
//!   make only (the waist's angles, its tilt's bins) and for a ring's edit; atan2 at make and in level, a call a band
//!   vertex a fit;
//! - Map and Set orders kept: string-keyed maps by numeric keys (a float's key by its bits, −0 as +0, one NaN, as a
//!   string key has them), each grid cell's ids in the order added, a Set's in the order first met; sorts stable, V8's
//!   for the three eigenvalues (its TimSort's run and binary insertion, so even a NaN goes where V8 puts it).
//! What differs, and only on inputs no garment has: a cell grid's coordinate beyond ±1e9 cells (the TypeScript loops
//! over it) holds nothing here; an infinite position (where the TypeScript never ends) is skipped.

use std::collections::HashMap;
use std::hash::{BuildHasherDefault, Hasher};

use wasm_bindgen::prelude::*;

use crate::clothrender::{to_render, vertex_normals};
use crate::finish::{hypot3, truthy, PoseFinish};
use crate::wardrobe::{wardrobe_footwear, wardrobe_hat_volume, wardrobe_sides, WardrobeBody, WardrobeEyewear, WardrobeGarment, WardrobeStack};

// ---- the engine's Math (imported on wasm; Rust's in the native tests)

#[cfg(target_arch = "wasm32")]
mod jsmath {
    use wasm_bindgen::prelude::*;
    #[wasm_bindgen]
    extern "C" {
        #[wasm_bindgen(js_namespace = Math)]
        pub fn sin(x: f64) -> f64;
        #[wasm_bindgen(js_namespace = Math)]
        pub fn cos(x: f64) -> f64;
        #[wasm_bindgen(js_namespace = Math)]
        pub fn atan2(y: f64, x: f64) -> f64;
    }
}
#[cfg(not(target_arch = "wasm32"))]
mod jsmath {
    pub fn sin(x: f64) -> f64 {
        x.sin()
    }
    pub fn cos(x: f64) -> f64 {
        x.cos()
    }
    pub fn atan2(y: f64, x: f64) -> f64 {
        y.atan2(x)
    }
}
use jsmath::atan2;

// ---- JavaScript's number semantics

const PI: f64 = std::f64::consts::PI;
/// `2 * Math.PI`
const TAU: f64 = 2.0 * PI;

/// a typed array's read: past its end, undefined (NaN to the maths)
#[inline(always)]
fn rd(a: &[f32], i: usize) -> f64 {
    match a.get(i) {
        Some(&x) => x as f64,
        None => f64::NAN,
    }
}
#[inline(always)]
fn rd64(a: &[f64], i: usize) -> f64 {
    match a.get(i) {
        Some(&x) => x,
        None => f64::NAN,
    }
}
/// a typed array's read at a number (undefined at NaN, past its end or below 0)
#[inline(always)]
fn rdf(a: &[f64], i: f64) -> f64 {
    if i >= 0.0 && i < a.len() as f64 {
        a[i as usize]
    } else {
        f64::NAN
    }
}
/// a Float32Array's `+=` (past its end, nothing)
#[inline(always)]
fn add32(a: &mut [f32], i: usize, x: f64) {
    if let Some(v) = a.get_mut(i) {
        *v = (*v as f64 + x) as f32;
    }
}
/// a Float32Array's `=`
#[inline(always)]
fn put32(a: &mut [f32], i: usize, x: f64) {
    if let Some(v) = a.get_mut(i) {
        *v = x as f32;
    }
}
#[inline(always)]
fn sq(x: f64) -> f64 {
    x * x
}
/// Math.min of two
#[inline(always)]
fn jmin(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if a < b {
        a
    } else if b < a {
        b
    } else if a.is_sign_negative() {
        a
    } else {
        b
    }
}
/// Math.max of two
#[inline(always)]
fn jmax(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if a > b {
        a
    } else if b > a {
        b
    } else if a.is_sign_positive() {
        a
    } else {
        b
    }
}
/// Math.max(a, b, c): from −∞, each in turn
#[inline(always)]
fn jmax3(a: f64, b: f64, c: f64) -> f64 {
    jmax(jmax(jmax(f64::NEG_INFINITY, a), b), c)
}
#[inline(always)]
fn jmin3(a: f64, b: f64, c: f64) -> f64 {
    jmin(jmin(jmin(f64::INFINITY, a), b), c)
}
/// Math.round (V8's: up from a half)
#[inline(always)]
fn jround(x: f64) -> f64 {
    let c = x.ceil();
    if c - 0.5 <= x {
        c
    } else {
        c - 1.0
    }
}
/// Math.sign
#[inline(always)]
fn jsign(x: f64) -> f64 {
    if x > 0.0 {
        1.0
    } else if x < 0.0 {
        -1.0
    } else {
        x
    }
}
/// V8's Math.hypot of two (finish.rs's algorithm: scaled by the largest, a compensated sum)
#[inline(always)]
fn hypot2(a: f64, b: f64) -> f64 {
    let nan = a.is_nan() || b.is_nan();
    let z = |x: f64| if x.is_nan() { 0.0 } else { x.abs() };
    let (a, b) = (z(a), z(b));
    let max = if b > a { b } else { a };
    if max == f64::INFINITY {
        return f64::INFINITY;
    }
    if nan {
        return f64::NAN;
    }
    if max == 0.0 {
        return 0.0;
    }
    let mut sum = 0.0f64;
    let mut compensation = 0.0f64;
    for x in [a, b] {
        let n = x / max;
        let summand = n * n - compensation;
        let preliminary = sum + summand;
        compensation = (preliminary - sum) - summand;
        sum = preliminary;
    }
    sum.sqrt() * max
}
/// a number's key as a string-keyed Map has it: −0 is +0, every NaN one key
#[inline(always)]
fn key64(x: f64) -> u64 {
    if x == 0.0 {
        0
    } else if x.is_nan() {
        0x7ff8_0000_0000_0000
    } else {
        x.to_bits()
    }
}
#[inline(always)]
fn key32(x: Option<&f32>) -> u32 {
    match x {
        None => 0xffff_ffff,
        Some(&x) if x == 0.0 => 0,
        Some(&x) if x.is_nan() => 0x7fc0_0000,
        Some(&x) => x.to_bits(),
    }
}

/// FxHash (rustc's): the maps here are looked up, never walked, so no order depends on it
#[derive(Default, Clone, Copy)]
struct Fx(u64);
impl Fx {
    #[inline(always)]
    fn mix(&mut self, x: u64) {
        self.0 = (self.0.rotate_left(5) ^ x).wrapping_mul(0x51_7c_c1_b7_27_22_0a_95);
    }
}
impl Hasher for Fx {
    fn finish(&self) -> u64 {
        self.0
    }
    fn write(&mut self, bytes: &[u8]) {
        for &b in bytes {
            self.mix(b as u64);
        }
    }
    fn write_u32(&mut self, x: u32) {
        self.mix(x as u64);
    }
    fn write_i32(&mut self, x: i32) {
        self.mix(x as u32 as u64);
    }
    fn write_u64(&mut self, x: u64) {
        self.mix(x);
    }
    fn write_usize(&mut self, x: usize) {
        self.mix(x as u64);
    }
}
type FxMap<K, V> = HashMap<K, V, BuildHasherDefault<Fx>>;

// ---- the cell grids (cloth.ts boxGrid, and ringsOf's and waistOf's own of the same kind)

/// the most cells a coordinate (beyond it, nothing: no garment is a million kilometres across)
const CELL_MAX: f64 = 1e9;

#[inline(always)]
fn cell_of(x: f64, s: f64) -> Option<i32> {
    let f = (x / s).floor();
    if f.is_nan() || f.abs() > CELL_MAX {
        None
    } else {
        Some(f as i32)
    }
}

/// boxGrid: each box's ids in every cell it touches, built whole and then asked. `near` gives the ids of the cells
/// within `r` cells of a point in the TypeScript's order: the cells by x, then y, then z; each cell's ids in the order
/// added; each id once, where first met (its Set)
struct Grid {
    s: f64,
    map: FxMap<(i32, i32, i32), u32>,
    pairs: Vec<(u32, u32)>,
    start: Vec<u32>,
    ids: Vec<u32>,
    stamp: Vec<u32>,
    mark: u32,
}

impl Grid {
    fn new(s: f64) -> Grid {
        Grid { s, map: FxMap::default(), pairs: Vec::new(), start: Vec::new(), ids: Vec::new(), stamp: Vec::new(), mark: 0 }
    }
    #[inline(always)]
    fn put(&mut self, k: (i32, i32, i32), id: u32) {
        let next = self.map.len() as u32;
        let slot = *self.map.entry(k).or_insert(next);
        self.pairs.push((slot, id));
    }
    /// boxGrid add: the cells from lo to hi
    fn add(&mut self, id: u32, lo: [f64; 3], hi: [f64; 3]) {
        let s = self.s;
        let (Some(x0), Some(x1), Some(y0), Some(y1), Some(z0), Some(z1)) =
            (cell_of(lo[0], s), cell_of(hi[0], s), cell_of(lo[1], s), cell_of(hi[1], s), cell_of(lo[2], s), cell_of(hi[2], s))
        else {
            return;
        };
        for x in x0..=x1 {
            for y in y0..=y1 {
                for z in z0..=z1 {
                    self.put((x, y, z), id);
                }
            }
        }
    }
    /// a point's one cell
    fn add_point(&mut self, id: u32, x: f64, y: f64, z: f64) {
        let s = self.s;
        if let (Some(a), Some(b), Some(c)) = (cell_of(x, s), cell_of(y, s), cell_of(z, s)) {
            self.put((a, b, c), id);
        }
    }
    /// the cells' lists, each in the order added (a counting sort by cell: stable)
    fn build(&mut self) {
        let cells = self.map.len();
        self.start.clear();
        self.start.resize(cells + 1, 0);
        let mut most = 0u32;
        for &(c, id) in &self.pairs {
            self.start[c as usize + 1] += 1;
            most = most.max(id + 1);
        }
        for c in 0..cells {
            self.start[c + 1] += self.start[c];
        }
        self.ids.clear();
        self.ids.resize(self.pairs.len(), 0);
        let mut at: Vec<u32> = self.start[..cells].to_vec();
        for &(c, id) in &self.pairs {
            self.ids[at[c as usize] as usize] = id;
            at[c as usize] += 1;
        }
        self.pairs = Vec::new();
        self.stamp.clear();
        self.stamp.resize(most as usize, 0);
        self.mark = 0;
    }
    #[inline(always)]
    fn cell(&self, x: i32, y: i32, z: i32) -> &[u32] {
        match self.map.get(&(x, y, z)) {
            Some(&c) => &self.ids[self.start[c as usize] as usize..self.start[c as usize + 1] as usize],
            None => &[],
        }
    }
    /// boxGrid near: the ids in the cells within `r` of the point's, each once (`out` cleared first)
    fn near(&mut self, px: f64, py: f64, pz: f64, r: i32, out: &mut Vec<u32>) {
        out.clear();
        let s = self.s;
        let (Some(cx), Some(cy), Some(cz)) = (cell_of(px, s), cell_of(py, s), cell_of(pz, s)) else {
            return;
        };
        if self.mark == u32::MAX {
            self.stamp.fill(0);
            self.mark = 0;
        }
        self.mark += 1;
        let mark = self.mark;
        for x in cx - r..=cx + r {
            for y in cy - r..=cy + r {
                for z in cz - r..=cz + r {
                    if let Some(&c) = self.map.get(&(x, y, z)) {
                        for k in self.start[c as usize]..self.start[c as usize + 1] {
                            let id = self.ids[k as usize];
                            let st = &mut self.stamp[id as usize];
                            if *st != mark {
                                *st = mark;
                                out.push(id);
                            }
                        }
                    }
                }
            }
        }
    }
}

// ---- triangles

/// the closest point of triangle abc to p (Ericson's) into `o` (and its u, v along ab and ac at 3 and 4); the squared
/// distance (cloth.ts closest)
#[allow(clippy::too_many_arguments)]
#[inline]
fn closest(p: &[f32], a: usize, b: usize, c: usize, px: f64, py: f64, pz: f64, o: &mut [f64; 5]) -> f64 {
    let (ax, ay, az) = (rd(p, 3 * a), rd(p, 3 * a + 1), rd(p, 3 * a + 2));
    let (abx, aby, abz) = (rd(p, 3 * b) - ax, rd(p, 3 * b + 1) - ay, rd(p, 3 * b + 2) - az);
    let (acx, acy, acz) = (rd(p, 3 * c) - ax, rd(p, 3 * c + 1) - ay, rd(p, 3 * c + 2) - az);
    let (apx, apy, apz) = (px - ax, py - ay, pz - az);
    let d1 = abx * apx + aby * apy + abz * apz;
    let d2 = acx * apx + acy * apy + acz * apz;
    let (mut u, mut v) = (0.0f64, 0.0f64);
    if !(d1 <= 0.0 && d2 <= 0.0) {
        let (bpx, bpy, bpz) = (px - rd(p, 3 * b), py - rd(p, 3 * b + 1), pz - rd(p, 3 * b + 2));
        let d3 = abx * bpx + aby * bpy + abz * bpz;
        let d4 = acx * bpx + acy * bpy + acz * bpz;
        let (cpx, cpy, cpz) = (px - rd(p, 3 * c), py - rd(p, 3 * c + 1), pz - rd(p, 3 * c + 2));
        let d5 = abx * cpx + aby * cpy + abz * cpz;
        let d6 = acx * cpx + acy * cpy + acz * cpz;
        let vc = d1 * d4 - d3 * d2;
        let vb = d5 * d2 - d1 * d6;
        let va = d3 * d6 - d5 * d4;
        if d3 >= 0.0 && d4 <= d3 {
            u = 1.0;
            v = 0.0;
        } else if d6 >= 0.0 && d5 <= d6 {
            u = 0.0;
            v = 1.0;
        } else if vc <= 0.0 && d1 >= 0.0 && d3 <= 0.0 {
            u = d1 / (d1 - d3);
            v = 0.0;
        } else if vb <= 0.0 && d2 >= 0.0 && d6 <= 0.0 {
            u = 0.0;
            v = d2 / (d2 - d6);
        } else if va <= 0.0 && d4 - d3 >= 0.0 && d5 - d6 >= 0.0 {
            let w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
            u = 1.0 - w;
            v = w;
        } else {
            let den = 1.0 / (va + vb + vc);
            u = vb * den;
            v = vc * den;
        }
    }
    o[0] = ax + u * abx + v * acx;
    o[1] = ay + u * aby + v * acy;
    o[2] = az + u * abz + v * acz;
    o[3] = u;
    o[4] = v;
    sq(px - o[0]) + sq(py - o[1]) + sq(pz - o[2])
}

/// triangle abc's axes into `o` (along ab, across it in the plane, the unit normal); false if degenerate (axesOf)
#[inline]
fn axes_of(p: &[f32], a: usize, b: usize, c: usize, o: &mut [f64; 9]) -> bool {
    let (ax, ay, az) = (rd(p, 3 * a), rd(p, 3 * a + 1), rd(p, 3 * a + 2));
    let (ex, ey, ez) = (rd(p, 3 * b) - ax, rd(p, 3 * b + 1) - ay, rd(p, 3 * b + 2) - az);
    let (fx, fy, fz) = (rd(p, 3 * c) - ax, rd(p, 3 * c + 1) - ay, rd(p, 3 * c + 2) - az);
    let mut nx = ey * fz - ez * fy;
    let mut ny = ez * fx - ex * fz;
    let mut nz = ex * fy - ey * fx;
    let l = hypot3(nx, ny, nz);
    let le = hypot3(ex, ey, ez);
    if l < 1e-12 || le < 1e-9 {
        return false;
    }
    nx /= l;
    ny /= l;
    nz /= l;
    let (tx, ty, tz) = (ex / le, ey / le, ez / le);
    o[0] = tx;
    o[1] = ty;
    o[2] = tz;
    o[3] = ny * tz - nz * ty;
    o[4] = nz * tx - nx * tz;
    o[5] = nx * ty - ny * tx;
    o[6] = nx;
    o[7] = ny;
    o[8] = nz;
    true
}

/// a triangle's box (Math.min and Math.max over its corners, from ±∞)
#[inline]
fn tri_box(p: &[f32], t: &[u32], i: usize) -> ([f64; 3], [f64; 3]) {
    let mut lo = [f64::INFINITY; 3];
    let mut hi = [f64::NEG_INFINITY; 3];
    for k in 0..3 {
        let v = t[3 * i + k] as usize;
        for a in 0..3 {
            let x = rd(p, 3 * v + a);
            lo[a] = jmin(lo[a], x);
            hi[a] = jmax(hi[a], x);
        }
    }
    (lo, hi)
}

/// the parts welded by the triangles (cloth.ts's union-find: path halving, the first's root under the second's)
struct Parts {
    up: Vec<u32>,
}
impl Parts {
    fn new(n: usize) -> Parts {
        Parts { up: (0..n as u32).collect() }
    }
    #[inline(always)]
    fn find(&mut self, mut i: usize) -> usize {
        while self.up[i] as usize != i {
            self.up[i] = self.up[self.up[i] as usize];
            i = self.up[i] as usize;
        }
        i
    }
    #[inline(always)]
    fn join(&mut self, a: usize, b: usize) {
        let x = self.find(a);
        let y = self.find(b);
        if x != y {
            self.up[x] = y as u32;
        }
    }
    fn weld(&mut self, t: &[u32]) {
        let mut k = 0;
        while k + 2 < t.len() {
            self.join(t[k] as usize, t[k + 1] as usize);
            self.join(t[k + 1] as usize, t[k + 2] as usize);
            k += 3;
        }
    }
}

// ---- the cloth (cloth.ts clothOf)

/// A packed garment level's cloth: rest positions on the authoring body (3 a cloth vertex), its triangles (render
/// triangle t is cloth triangle t), each vertex's rigid group, each render vertex's cloth vertex, each cloth vertex's
/// first render vertex
pub struct Cloth {
    pub pos: Vec<f32>,
    pub tri: Vec<u32>,
    pub group: Vec<u8>,
    pub of: Vec<u32>,
    pub first: Vec<u32>,
}

/// clothOf: the render vertices at one rest position (their three numbers as a string key) are one cloth vertex
pub fn cloth_of(positions: &[f32], indices: &[u32], rigid: &[u8], n: usize) -> Cloth {
    let mut at: FxMap<(u32, u32, u32), u32> = FxMap::with_capacity_and_hasher(n, Default::default());
    let mut of = vec![0u32; n];
    let mut first: Vec<u32> = Vec::new();
    for r in 0..n {
        let k = (key32(positions.get(3 * r)), key32(positions.get(3 * r + 1)), key32(positions.get(3 * r + 2)));
        let next = first.len() as u32;
        let c = *at.entry(k).or_insert(next);
        if c == next {
            first.push(r as u32);
        }
        of[r] = c;
    }
    let m = first.len();
    let mut pos = vec![0f32; 3 * m];
    let mut group = vec![0u8; m];
    for (c, &r) in first.iter().enumerate() {
        let r = r as usize;
        // (P.subarray(3r, 3r + 3): what is past its end is not copied)
        for a in 0..3 {
            if let Some(&x) = positions.get(3 * r + a) {
                pos[3 * c + a] = x;
            }
        }
        group[c] = rigid.get(r).copied().unwrap_or(0);
    }
    // (an index past the vertices: of[r] undefined, 0 in a Uint32Array)
    let tri = indices.iter().map(|&r| of.get(r as usize).copied().unwrap_or(0)).collect();
    Cloth { pos, tri, group, of, first }
}

// ---- the seats (cloth.ts seatsOf, seat)

/// cloth.ts SEAT
const SEAT_NEAR: f64 = 0.015;
const SEAT_SHARE: f64 = 0.8;
const SEAT_FLUSH: f64 = 0.0005;
const SEAT_THIN: f64 = 0.006;

/// cloth.ts Seats: the seated points, piece by piece (a base before what lies on it)
#[derive(Default)]
pub struct Seats {
    pub vertex: Vec<u32>,
    pub tri: Vec<u32>,
    pub at: Vec<f32>,
    pub start: Vec<u32>,
}

/// seatsOf: the pieces lying on the cloth as made, each with its points in the frames of the triangles under it
pub fn seats_of(c: &Cloth, body: Option<&[f32]>) -> Seats {
    let p = &c.pos;
    let n = p.len() / 3;
    let t = &c.tri;
    let nt = t.len() / 3;
    let empty = Seats { start: vec![0], ..Default::default() };
    let mut parts = Parts::new(n);
    for i in 0..nt {
        parts.join(t[3 * i] as usize, t[3 * i + 1] as usize);
        parts.join(t[3 * i + 1] as usize, t[3 * i + 2] as usize);
    }
    // (a rigid group's vertices together: each with the group's first)
    let mut group_at = [-1i64; 256];
    for v in 0..n {
        let g = c.group[v] as usize;
        if g != 0 {
            if group_at[g] < 0 {
                group_at[g] = v as i64;
            } else {
                parts.join(v, group_at[g] as usize);
            }
        }
    }
    // each part's area (a Map from its root, in the order first met)
    let mut slot = vec![u32::MAX; n];
    let mut roots: Vec<u32> = Vec::new();
    let mut area: Vec<f64> = Vec::new();
    for i in 0..nt {
        let (a, b, cc) = (t[3 * i] as usize, t[3 * i + 1] as usize, t[3 * i + 2] as usize);
        let (ex, ey, ez) = (rd(p, 3 * b) - rd(p, 3 * a), rd(p, 3 * b + 1) - rd(p, 3 * a + 1), rd(p, 3 * b + 2) - rd(p, 3 * a + 2));
        let (fx, fy, fz) = (rd(p, 3 * cc) - rd(p, 3 * a), rd(p, 3 * cc + 1) - rd(p, 3 * a + 1), rd(p, 3 * cc + 2) - rd(p, 3 * a + 2));
        let r = parts.find(a);
        if slot[r] == u32::MAX {
            slot[r] = roots.len() as u32;
            roots.push(r as u32);
            area.push(0.0);
        }
        let s = slot[r] as usize;
        area[s] += hypot3(ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx) / 2.0;
    }
    if roots.len() < 2 {
        return empty;
    }
    // larger first (the largest the cloth itself): `area(y) - area(x) || x - y`
    let mut order: Vec<usize> = (0..roots.len()).collect();
    order.sort_by(|&x, &y| {
        let d = area[y] - area[x];
        let d = if truthy(d) { d } else { roots[x] as f64 - roots[y] as f64 };
        d.partial_cmp(&0.0).unwrap_or(std::cmp::Ordering::Equal)
    });
    // rank by root
    let mut rank = vec![-1i32; n];
    for (i, &s) in order.iter().enumerate() {
        rank[roots[s] as usize] = i as i32;
    }
    // each part's members (vertex order)
    let k_parts = order.len();
    let mut mstart = vec![0u32; k_parts + 1];
    let mut root_of = vec![0u32; n];
    for v in 0..n {
        let r = parts.find(v);
        root_of[v] = r as u32;
        if rank[r] >= 0 {
            mstart[rank[r] as usize + 1] += 1;
        }
    }
    for i in 0..k_parts {
        mstart[i + 1] += mstart[i];
    }
    let mut members = vec![0u32; mstart[k_parts] as usize];
    {
        let mut at: Vec<u32> = mstart[..k_parts].to_vec();
        for v in 0..n {
            let r = root_of[v] as usize;
            if rank[r] >= 0 {
                let k = rank[r] as usize;
                members[at[k] as usize] = v as u32;
                at[k] += 1;
            }
        }
    }
    let tri_rank: Vec<i32> = (0..nt).map(|i| rank[root_of[t[3 * i] as usize] as usize]).collect();
    let mut grid = Grid::new(SEAT_NEAR);
    let mut ax = [0f64; 9];
    for i in 0..nt {
        // (a degenerate triangle has no frame)
        if !axes_of(p, t[3 * i] as usize, t[3 * i + 1] as usize, t[3 * i + 2] as usize, &mut ax) {
            continue;
        }
        let (lo, hi) = tri_box(p, t, i);
        grid.add(i as u32, lo, hi);
    }
    grid.build();
    // the body's vertices (the outside test)
    let mut body_grid = body.map(|b| {
        let mut g = Grid::new(0.02);
        for v in 0..b.len() / 3 {
            let (x, y, z) = (b[3 * v] as f64, b[3 * v + 1] as f64, b[3 * v + 2] as f64);
            g.add(v as u32, [x, y, z], [x, y, z]);
        }
        g.build();
        g
    });
    let mut bids: Vec<u32> = Vec::new();
    let mut near_body = |g: &mut Grid, b: &[f32], x: f64, y: f64, z: f64| -> i64 {
        let mut best = -1i64;
        let mut bd = f64::INFINITY;
        let mut r = 1;
        while r <= 3 && best < 0 {
            g.near(x, y, z, r, &mut bids);
            for &v in bids.iter() {
                let v = v as usize;
                let d = sq(rd(b, 3 * v) - x) + sq(rd(b, 3 * v + 1) - y) + sq(rd(b, 3 * v + 2) - z);
                if d < bd {
                    bd = d;
                    best = v as i64;
                }
            }
            r += 1;
        }
        best
    };
    let mut vs: Vec<u32> = Vec::new();
    let mut ts: Vec<u32> = Vec::new();
    let mut at: Vec<f64> = Vec::new();
    let mut start: Vec<u32> = vec![0];
    let mut ids: Vec<u32> = Vec::new();
    let mut f = [0f64; 5];
    let near2 = SEAT_NEAR * SEAT_NEAR;
    let mut best: Vec<i32> = Vec::new();
    let mut feet: Vec<f64> = Vec::new();
    let mut found: Vec<u32> = Vec::new();
    let mut seen = vec![false; nt];
    for k in 1..k_parts {
        let mine = &members[mstart[k] as usize..mstart[k + 1] as usize];
        let kk = k as i32;
        best.clear();
        best.resize(mine.len(), -1);
        feet.clear();
        let mut within = 0usize;
        let mut foot = [0f64; 3];
        for (i, &v) in mine.iter().enumerate() {
            let v = v as usize;
            let (px, py, pz) = (rd(p, 3 * v), rd(p, 3 * v + 1), rd(p, 3 * v + 2));
            let mut bd = near2;
            grid.near(px, py, pz, 1, &mut ids);
            for &tt in ids.iter() {
                let tt = tt as usize;
                if tri_rank[tt] >= kk {
                    continue;
                }
                let d = closest(p, t[3 * tt] as usize, t[3 * tt + 1] as usize, t[3 * tt + 2] as usize, px, py, pz, &mut f);
                if d < bd {
                    bd = d;
                    best[i] = tt as i32;
                    foot = [f[0], f[1], f[2]];
                }
            }
            if best[i] >= 0 {
                within += 1;
                feet.extend_from_slice(&[i as f64, foot[0], foot[1], foot[2]]);
            }
        }
        if (within as f64) < SEAT_SHARE * mine.len() as f64 {
            continue;
        }
        // thin on it (nine in ten of its points this near it)
        let mut close = 0usize;
        let mut j = 0;
        while j < feet.len() {
            let v = mine[feet[j] as usize] as usize;
            if hypot3(rd(p, 3 * v) - feet[j + 1], rd(p, 3 * v + 1) - feet[j + 2], rd(p, 3 * v + 2) - feet[j + 3]) <= SEAT_THIN {
                close += 1;
            }
            j += 4;
        }
        if (close as f64) < 0.9 * mine.len() as f64 {
            continue;
        }
        // not under the cloth itself
        if let (Some(g), Some(b)) = (body_grid.as_mut(), body) {
            let mut under = 0usize;
            let mut j = 0;
            while j < feet.len() {
                let i = feet[j] as usize;
                let v = mine[i] as usize;
                let bv = near_body(g, b, feet[j + 1], feet[j + 2], feet[j + 3]);
                j += 4;
                if bv < 0 || tri_rank[best[i] as usize] > 0 || hypot3(rd(p, 3 * v) - feet[j - 3], rd(p, 3 * v + 1) - feet[j - 2], rd(p, 3 * v + 2) - feet[j - 1]) <= SEAT_FLUSH {
                    continue;
                }
                let bv = bv as usize;
                let dp = sq(rd(p, 3 * v) - rd(b, 3 * bv)) + sq(rd(p, 3 * v + 1) - rd(b, 3 * bv + 1)) + sq(rd(p, 3 * v + 2) - rd(b, 3 * bv + 2));
                let df = sq(feet[j - 3] - rd(b, 3 * bv)) + sq(feet[j - 2] - rd(b, 3 * bv + 1)) + sq(feet[j - 1] - rd(b, 3 * bv + 2));
                if dp < df {
                    under += 1;
                }
            }
            if 2 * under > within {
                continue;
            }
        }
        // the triangles the others found (a Set: in the order first met)
        found.clear();
        for &tt in best.iter() {
            if tt >= 0 && !seen[tt as usize] {
                seen[tt as usize] = true;
                found.push(tt as u32);
            }
        }
        for &tt in found.iter() {
            seen[tt as usize] = false;
        }
        let from = vs.len();
        for (i, &v) in mine.iter().enumerate() {
            let vv = v as usize;
            let (px, py, pz) = (rd(p, 3 * vv), rd(p, 3 * vv + 1), rd(p, 3 * vv + 2));
            let mut tt = best[i] as i64;
            if tt < 0 {
                let mut bd = f64::INFINITY;
                for &u in found.iter() {
                    let u = u as usize;
                    let d = closest(p, t[3 * u] as usize, t[3 * u + 1] as usize, t[3 * u + 2] as usize, px, py, pz, &mut f);
                    if d < bd {
                        bd = d;
                        tt = u as i64;
                    }
                }
            }
            if tt < 0 {
                continue;
            }
            let tu = tt as usize;
            let (a, b, cc) = (t[3 * tu] as usize, t[3 * tu + 1] as usize, t[3 * tu + 2] as usize);
            if !axes_of(p, a, b, cc, &mut ax) {
                continue;
            }
            closest(p, a, b, cc, px, py, pz, &mut f);
            let (dx, dy, dz) = (px - f[0], py - f[1], pz - f[2]);
            vs.push(v);
            ts.push(tu as u32);
            at.extend_from_slice(&[
                f[3],
                f[4],
                dx * ax[0] + dy * ax[1] + dz * ax[2],
                dx * ax[3] + dy * ax[4] + dz * ax[5],
                dx * ax[6] + dy * ax[7] + dz * ax[8],
            ]);
        }
        if vs.len() > from {
            start.push(vs.len() as u32);
        }
    }
    drop(near_body);
    if start.len() < 2 {
        return empty;
    }
    Seats { vertex: vs, tri: ts, at: at.into_iter().map(|x| x as f32).collect(), start }
}

/// seat: `pos` (a fit) with each seated piece put back over what it lies on, as made (in place)
fn seat(c: &Cloth, s: &Seats, pos: &mut [f32], tgt: &mut Vec<f64>) {
    let t = &c.tri;
    let mut ax = [0f64; 9];
    let mut mean = [[0f64; 4]; 256];
    let mut used: Vec<u8> = Vec::new();
    let mut p = 0;
    while p + 1 < s.start.len() {
        let (a0, a1) = (s.start[p] as usize, s.start[p + 1] as usize);
        tgt.clear();
        for i in a0..a1 {
            let tt = s.tri[i] as usize;
            let (a, b, cc) = (t[3 * tt] as usize, t[3 * tt + 1] as usize, t[3 * tt + 2] as usize);
            let k = 5 * i;
            let (u, v) = (s.at[k] as f64, s.at[k + 1] as f64);
            let mut x = rd(pos, 3 * a) + u * (rd(pos, 3 * b) - rd(pos, 3 * a)) + v * (rd(pos, 3 * cc) - rd(pos, 3 * a));
            let mut y = rd(pos, 3 * a + 1) + u * (rd(pos, 3 * b + 1) - rd(pos, 3 * a + 1)) + v * (rd(pos, 3 * cc + 1) - rd(pos, 3 * a + 1));
            let mut z = rd(pos, 3 * a + 2) + u * (rd(pos, 3 * b + 2) - rd(pos, 3 * a + 2)) + v * (rd(pos, 3 * cc + 2) - rd(pos, 3 * a + 2));
            // (a triangle the fit collapsed: the point on it, without its offset)
            if axes_of(pos, a, b, cc, &mut ax) {
                let (d0, d1, d2) = (s.at[k + 2] as f64, s.at[k + 3] as f64, s.at[k + 4] as f64);
                x += d0 * ax[0] + d1 * ax[3] + d2 * ax[6];
                y += d0 * ax[1] + d1 * ax[4] + d2 * ax[7];
                z += d0 * ax[2] + d1 * ax[5] + d2 * ax[8];
            }
            tgt.extend_from_slice(&[x, y, z]);
        }
        // a rigid group's points by their mean move; the cloth's to their seats
        for &g in &used {
            mean[g as usize] = [0.0; 4];
        }
        used.clear();
        for i in a0..a1 {
            let v = s.vertex[i] as usize;
            let g = c.group.get(v).copied().unwrap_or(0);
            if g == 0 {
                continue;
            }
            let j = 3 * (i - a0);
            let m = &mut mean[g as usize];
            if m[3] == 0.0 && !used.contains(&g) {
                used.push(g);
            }
            m[0] += tgt[j] - rd(pos, 3 * v);
            m[1] += tgt[j + 1] - rd(pos, 3 * v + 1);
            m[2] += tgt[j + 2] - rd(pos, 3 * v + 2);
            m[3] += 1.0;
        }
        for i in a0..a1 {
            let v = s.vertex[i] as usize;
            let g = c.group.get(v).copied().unwrap_or(0);
            let j = 3 * (i - a0);
            if g != 0 {
                let m = mean[g as usize];
                add32(pos, 3 * v, m[0] / m[3]);
                add32(pos, 3 * v + 1, m[1] / m[3]);
                add32(pos, 3 * v + 2, m[2] / m[3]);
            } else {
                put32(pos, 3 * v, tgt[j]);
                put32(pos, 3 * v + 1, tgt[j + 1]);
                put32(pos, 3 * v + 2, tgt[j + 2]);
            }
        }
        p += 1;
    }
}

// ---- the waist (cloth.ts waistOf, level, stiffen)

/// cloth.ts WAIST
const W_BINS: usize = 36;
const W_BAND: f64 = 0.03;
const W_FADE: f64 = 0.08;
const W_ROW: f64 = 0.01;
const W_SAMPLE: f64 = 0.008;
const W_MOST: f64 = 0.04;
const W_ONTO: f64 = 0.03;
const W_PASSES: usize = 24;
const W_RATE: f64 = 0.5;
const W_RIDE: [f64; 2] = [0.006, 0.012];

/// an angle's two bins and the share of the second (binsOf); a bin NaN (None) where the angle is not finite
#[inline(always)]
fn bins_of(t: f64, nb: usize) -> (Option<usize>, Option<usize>, f64) {
    let nbf = nb as f64;
    let f = ((t + PI) / TAU) * nbf - 0.5;
    let i = f.floor();
    let b0 = ((i % nbf) + nbf) % nbf;
    let b1 = (((i + 1.0) % nbf) + nbf) % nbf;
    let ok = |b: f64| if b >= 0.0 && b < nbf { Some(b as usize) } else { None };
    (ok(b0), ok(b1), f - i)
}
#[inline(always)]
fn line_at(line: &[f64], t: f64) -> f64 {
    let (i, j, f) = bins_of(t, line.len());
    let a = i.map_or(f64::NAN, |i| line[i]);
    let b = j.map_or(f64::NAN, |j| line[j]);
    a * (1.0 - f) + b * f
}

/// lineOf: the loop's heights a bin, an empty bin's between its neighbours round the loop
fn line_of(lp: &[u32], th: &[f32], p: &[f32], nb: usize) -> Vec<f64> {
    let mut s = vec![0f64; nb];
    let mut k = vec![0f64; nb];
    let mut out = vec![f64::NAN; nb];
    for &v in lp {
        let v = v as usize;
        let (i, j, f) = bins_of(rd(th, v), nb);
        let y = rd(p, 3 * v + 1);
        if let Some(i) = i {
            s[i] += (1.0 - f) * y;
            k[i] += 1.0 - f;
        }
        if let Some(j) = j {
            s[j] += f * y;
            k[j] += f;
        }
    }
    for i in 0..nb {
        if k[i] > 1e-6 {
            out[i] = s[i] / k[i];
        }
    }
    for i in 0..nb {
        if out[i].is_nan() {
            let (mut a, mut b) = (1usize, 1usize);
            while a < nb && out[(i + nb - a) % nb].is_nan() {
                a += 1;
            }
            while b < nb && out[(i + b) % nb].is_nan() {
                b += 1;
            }
            if a >= nb {
                out.fill(0.0);
                return out;
            }
            let ya = out[(i + nb - a) % nb];
            let yb = out[(i + b) % nb];
            out[i] = ya + ((yb - ya) * a as f64) / (a + b) as f64;
        }
    }
    out
}

/// tiltOf's bins: each one's angle's sine and cosine (the engine's)
fn tilt_table(nb: usize) -> Vec<(f64, f64)> {
    (0..nb)
        .map(|i| {
            let t = ((i as f64 + 0.5) / nb as f64) * TAU - PI;
            (jsmath::sin(t), jsmath::cos(t))
        })
        .collect()
}

/// tiltOf: a + b sin θ + c cos θ fitted to the line, weighted cos² θ (and a little everywhere)
fn tilt_of(line: &[f64], sc: &[(f64, f64)]) -> [f64; 3] {
    let nb = line.len();
    let mut a = [0f64; 9];
    let mut r = [0f64; 3];
    for i in 0..nb {
        let (s, c) = sc[i];
        let row = [1.0, s, c];
        let w = c * c + 0.05;
        for p in 0..3 {
            r[p] += w * row[p] * line[i];
            for q in 0..3 {
                a[3 * p + q] += w * row[p] * row[q];
            }
        }
    }
    let det = |m: &[f64; 9]| m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
    let d = det(&a);
    let mut out = [0f64; 3];
    for k in 0..3 {
        let mut m = a;
        for p in 0..3 {
            m[3 * p + k] = r[p];
        }
        out[k] = det(&m) / d;
    }
    out
}

/// cloth.ts Waist's stiff band
pub struct Stiff {
    vertex: Vec<u32>,
    start: Vec<u32>,
    nbr: Vec<u32>,
    rider: Vec<u32>,
    on: Vec<u32>,
    share: Vec<f32>,
}

/// cloth.ts Waist, and what level reads of it made once: the made line's tilt, the bins' sines and cosines, and each
/// band vertex's angle's
pub struct Waist {
    lp: Vec<u32>,
    theta: Vec<f32>,
    depth: Vec<f32>,
    made: Vec<f64>,
    band: f64,
    main: Vec<u8>,
    on: Vec<i32>,
    at: Vec<f32>,
    stiff: Option<Stiff>,
    sc: Vec<(f64, f64)>,
    tm: [f64; 3],
    sin: Vec<f64>,
    cos: Vec<f64>,
}

/// waistOf: a garment's waist as made (`lp` its opening's cloth vertices, `width` its category's waistband), its stiff
/// band the triangles in `stiff` ([first, count] pairs: a belt's material's)
pub fn waist_of(c: &Cloth, lp: &[u32], width: f64, stiff: &[u32]) -> Waist {
    let p = &c.pos;
    let n = p.len() / 3;
    let t = &c.tri;
    let (mut cx, mut cz) = (0.0f64, 0.0f64);
    for &v in lp {
        cx += rd(p, 3 * v as usize);
        cz += rd(p, 3 * v as usize + 2);
    }
    cx /= lp.len() as f64;
    cz /= lp.len() as f64;
    let mut theta = vec![0f32; n];
    for v in 0..n {
        theta[v] = atan2(rd(p, 3 * v) - cx, rd(p, 3 * v + 2) - cz) as f32;
    }
    let made = line_of(lp, &theta, p, W_BINS);
    let mut depth = vec![0f32; n];
    for v in 0..n {
        depth[v] = (line_at(&made, theta[v] as f64) - rd(p, 3 * v + 1)) as f32;
    }
    // the largest welded part (the first of the most, in the order the parts were first met)
    let mut parts = Parts::new(n);
    parts.weld(t);
    let mut count = vec![0u32; n];
    let mut met: Vec<u32> = Vec::new();
    let mut root_of = vec![0u32; n];
    for v in 0..n {
        let r = parts.find(v);
        root_of[v] = r as u32;
        if count[r] == 0 {
            met.push(r as u32);
        }
        count[r] += 1;
    }
    let (mut root, mut most) = (-1i64, -1i64);
    for &r in &met {
        if count[r as usize] as i64 > most {
            most = count[r as usize] as i64;
            root = r as i64;
        }
    }
    let main: Vec<u8> = (0..n).map(|v| (root_of[v] as i64 == root) as u8).collect();
    // the other pieces' points near the waist on the main part's triangles (within WAIST.onto)
    let mut on = vec![-1i32; n];
    let mut at = vec![0f32; 2 * n];
    let zone = width + W_BAND + W_FADE + 0.03;
    {
        let mut grid = Grid::new(W_ONTO);
        let mut ids: Vec<u32> = Vec::new();
        let mut f = [0f64; 5];
        let nt = t.len() / 3;
        for i in 0..nt {
            let a = t[3 * i] as usize;
            if main.get(a).copied().unwrap_or(0) == 0 {
                continue;
            }
            let (lo, hi) = tri_box(p, t, i);
            if line_at(&made, rd(&theta, a)) - hi[1] > zone + 0.05 {
                continue;
            }
            grid.add(i as u32, lo, hi);
        }
        grid.build();
        for v in 0..n {
            if main[v] != 0 || depth[v] as f64 > zone {
                continue;
            }
            let mut bd = W_ONTO * W_ONTO;
            let (px, py, pz) = (rd(p, 3 * v), rd(p, 3 * v + 1), rd(p, 3 * v + 2));
            grid.near(px, py, pz, 1, &mut ids);
            for &tt in ids.iter() {
                let tt = tt as usize;
                let d = closest(p, t[3 * tt] as usize, t[3 * tt + 1] as usize, t[3 * tt + 2] as usize, px, py, pz, &mut f);
                if d < bd {
                    bd = d;
                    on[v] = tt as i32;
                    at[2 * v] = f[3] as f32;
                    at[2 * v + 1] = f[4] as f32;
                }
            }
        }
    }
    // the stiff band's edges (a Map of Sets: each in the order first met)
    let mut idx = vec![u32::MAX; n];
    let mut vertex: Vec<u32> = Vec::new();
    let mut sets: Vec<Vec<u32>> = Vec::new();
    let mut s = 0;
    while s + 1 < stiff.len() {
        let (first, k) = (stiff[s] as usize, stiff[s + 1] as usize);
        for tt in first..first + k {
            if 3 * tt + 2 >= t.len() {
                // (past the triangles: both ends undefined, and `a === b`)
                continue;
            }
            for e in 0..3 {
                let a = t[3 * tt + e] as usize;
                let b = t[3 * tt + (e + 1) % 3] as usize;
                if c.group.get(a).copied().unwrap_or(0) != 0 || c.group.get(b).copied().unwrap_or(0) != 0 || a == b {
                    continue;
                }
                for (x, y) in [(a, b), (b, a)] {
                    if idx[x] == u32::MAX {
                        idx[x] = vertex.len() as u32;
                        vertex.push(x as u32);
                        sets.push(Vec::new());
                    }
                    let set = &mut sets[idx[x] as usize];
                    if !set.contains(&(y as u32)) {
                        set.push(y as u32);
                    }
                }
            }
        }
        s += 2;
    }
    let mut st: Option<Stiff> = None;
    if !vertex.is_empty() {
        let mut start = vec![0u32];
        let mut nbr: Vec<u32> = Vec::new();
        for set in &sets {
            for &u in set {
                nbr.push(idx[u as usize]);
            }
            start.push(nbr.len() as u32);
        }
        // the riders: a point of another piece (or a rigid group) near it as made and no nearer the waist's axis
        let (r0, r1) = (W_RIDE[0], W_RIDE[1]);
        let mut cell = Grid::new(r1);
        for (i, &v) in vertex.iter().enumerate() {
            let v = v as usize;
            cell.add_point(i as u32, rd(p, 3 * v), rd(p, 3 * v + 1), rd(p, 3 * v + 2));
        }
        cell.build();
        let mut rider: Vec<u32> = Vec::new();
        let mut ron: Vec<u32> = Vec::new();
        let mut share: Vec<f32> = Vec::new();
        for v in 0..n {
            if main[v] != 0 || idx[v] != u32::MAX {
                continue;
            }
            let (x, y, z) = (rd(p, 3 * v), rd(p, 3 * v + 1), rd(p, 3 * v + 2));
            let (Some(cx0), Some(cy0), Some(cz0)) = (cell_of(x, r1), cell_of(y, r1), cell_of(z, r1)) else {
                continue;
            };
            let mut best = -1i64;
            let mut bd = r1;
            for a in -1..=1 {
                for b in -1..=1 {
                    for e in -1..=1 {
                        for &i in cell.cell(cx0 + a, cy0 + b, cz0 + e) {
                            let u = vertex[i as usize] as usize;
                            let d = hypot3(rd(p, 3 * u) - x, rd(p, 3 * u + 1) - y, rd(p, 3 * u + 2) - z);
                            if d < bd {
                                bd = d;
                                best = i as i64;
                            }
                        }
                    }
                }
            }
            if best < 0 {
                continue;
            }
            let u = vertex[best as usize] as usize;
            if hypot2(x - cx, z - cz) < hypot2(rd(p, 3 * u) - cx, rd(p, 3 * u + 2) - cz) - 0.001 {
                continue;
            }
            rider.push(v as u32);
            ron.push(best as u32);
            share.push((if bd <= r0 { 1.0 } else { 1.0 - (bd - r0) / (r1 - r0) }) as f32);
        }
        st = Some(Stiff { vertex, start, nbr, rider, on: ron, share });
    }
    let band = width + W_BAND;
    let sc = tilt_table(W_BINS);
    let tm = tilt_of(&made, &sc);
    // (level's sines and cosines of the band's angles, the engine's: made once here, as the angles are)
    let mut sin = vec![f64::NAN; n];
    let mut cos = vec![f64::NAN; n];
    for v in 0..n {
        let h = depth[v] as f64;
        if h >= band + W_FADE {
            continue;
        }
        let tv = theta[v] as f64;
        sin[v] = jsmath::sin(tv);
        cos[v] = jsmath::cos(tv);
    }
    Waist { lp: lp.to_vec(), theta, depth, made, band, main, on, at, stiff: st, sc, tm, sin, cos }
}

/// the waist's centre as fitted (its loop's mean, across)
fn centre_of(w: &Waist, pos: &[f32]) -> (f64, f64) {
    let (mut cx, mut cz) = (0.0f64, 0.0f64);
    for &v in &w.lp {
        cx += rd(pos, 3 * v as usize);
        cz += rd(pos, 3 * v as usize + 2);
    }
    (cx / w.lp.len() as f64, cz / w.lp.len() as f64)
}

/// level's scratch
#[derive(Default)]
struct LevelScratch {
    r: Vec<f64>,
    dy: Vec<f64>,
    dr: Vec<f64>,
    d: Vec<f64>,
}

/// level: `pos` (a fit) with its waist's line as made (in place)
fn level(c: &Cloth, w: &Waist, pos: &mut [f32], sc: &mut LevelScratch) {
    let n = pos.len() / 3;
    let nb = W_BINS;
    let nbf = nb as f64;
    let bb = w.band;
    let ff = W_FADE;
    let tw = tilt_of(&line_of(&w.lp, &w.theta, pos, nb), &w.sc);
    let tm = w.tm;
    let (cx, cz) = centre_of(w, pos);
    let (mut y0, mut y1) = (f64::INFINITY, f64::NEG_INFINITY);
    for &v in &w.lp {
        let y = rd(pos, 3 * v as usize + 1);
        y0 = jmin(y0, y);
        y1 = jmax(y1, y);
    }
    y0 -= bb + ff + 0.06;
    y1 += 0.06;
    let rows_f = ((y1 - y0) / W_ROW).ceil() + 1.0;
    // (new Float64Array(rows): NaN or below 0 is 0, as ToIndex has it)
    let rows = if rows_f >= 1.0 && rows_f < 1e9 { rows_f as usize } else { 0 };
    let rr = &mut sc.r;
    rr.clear();
    rr.resize(nb * rows, f64::NAN);
    let t = &c.tri;
    let main = &w.main;
    {
        let mut put = |x: f64, y: f64, z: f64| {
            if y < y0 || y > y1 {
                return;
            }
            let (ox, oz) = (x - cx, z - cz);
            let r = hypot2(ox, oz);
            let k = jround((y - y0) / W_ROW) * nbf + jmin(nbf - 1.0, (((atan2(ox, oz) + PI) / TAU) * nbf).floor());
            if k >= 0.0 && k < rr.len() as f64 {
                let slot = &mut rr[k as usize];
                if !(*slot >= r) {
                    *slot = r;
                }
            }
        };
        let mut i = 0;
        while i + 2 < t.len() {
            let (a, b, d) = (t[i] as usize, t[i + 1] as usize, t[i + 2] as usize);
            i += 3;
            if main.get(a).copied().unwrap_or(0) == 0 {
                continue;
            }
            let (ya, yb, yd) = (rd(pos, 3 * a + 1), rd(pos, 3 * b + 1), rd(pos, 3 * d + 1));
            if jmax3(ya, yb, yd) < y0 || jmin3(ya, yb, yd) > y1 {
                continue;
            }
            let (xa, za, xb, zb, xd, zd) = (rd(pos, 3 * a), rd(pos, 3 * a + 2), rd(pos, 3 * b), rd(pos, 3 * b + 2), rd(pos, 3 * d), rd(pos, 3 * d + 2));
            let e = jmax3(hypot3(xb - xa, yb - ya, zb - za), hypot3(xd - xa, yd - ya, zd - za), hypot3(xd - xb, yd - yb, zd - zb));
            let k = jmin(40.0, (e / W_SAMPLE).ceil());
            let mut ii = 0.0f64;
            while ii <= k {
                let mut jj = 0.0f64;
                while ii + jj <= k {
                    let (u, v) = (ii / k, jj / k);
                    let s = 1.0 - u - v;
                    put(s * xa + u * xb + v * xd, s * ya + u * yb + v * yd, s * za + u * zb + v * zd);
                    jj += 1.0;
                }
                ii += 1.0;
            }
        }
    }
    let rr = &sc.r;
    let radius = |tt: f64, y: f64, some: bool| -> f64 {
        let (i, i2, f) = bins_of(tt, nb);
        let g = (y - y0) / W_ROW;
        let j = g.floor();
        let h = g - j;
        // (a NaN row: no cell, NaN either way)
        if !(j >= 0.0) || j + 1.0 >= rows as f64 {
            return f64::NAN;
        }
        let j = j as usize;
        let cell = |row: usize, b: Option<usize>| b.map_or(f64::NAN, |b| rdf(rr, (row * nb + b) as f64));
        let (mut s, mut k) = (0.0f64, 0.0f64);
        for (r, q) in [
            (cell(j, i), (1.0 - f) * (1.0 - h)),
            (cell(j, i2), f * (1.0 - h)),
            (cell(j + 1, i), (1.0 - f) * h),
            (cell(j + 1, i2), f * h),
        ] {
            if r.is_finite() {
                s += r * q;
                k += q;
            } else if !some {
                return f64::NAN;
            }
        }
        if k > 1e-6 {
            s / k
        } else {
            f64::NAN
        }
    };
    let dy = &mut sc.dy;
    let dr = &mut sc.dr;
    dy.clear();
    dy.resize(n, 0.0);
    dr.clear();
    dr.resize(n, 0.0);
    for v in 0..n {
        let h = rd(&w.depth, v);
        if h >= bb + ff {
            continue;
        }
        let tt = rd(&w.theta, v);
        let x = if h <= bb { 0.0 } else { (h - bb) / ff };
        let keep = 1.0 - x * x * (3.0 - 2.0 * x);
        let (s, cc) = (rd64(&w.sin, v), rd64(&w.cos, v));
        let line = tw[0] + tw[1] * s + tw[2] * cc + line_at(&w.made, tt) - (tm[0] + tm[1] * s + tm[2] * cc);
        let d = jmax(-W_MOST, jmin(W_MOST, (line - h - rd(pos, 3 * v + 1)) * keep));
        if d.abs() < 1e-5 {
            continue;
        }
        let (ox, oz) = (rd(pos, 3 * v) - cx, rd(pos, 3 * v + 2) - cz);
        let tv = atan2(ox, oz);
        let r = radius(tv, rd(pos, 3 * v + 1) + d, false) - radius(tv, rd(pos, 3 * v + 1), true);
        dy[v] = d;
        if r.is_finite() {
            dr[v] = jmax(-d.abs(), jmin(d.abs(), r));
        }
    }
    // the moves: each point's own; another piece's point on the main part as the main's triangle under it moves there,
    // a rigid group's by its points' mean
    let dd = &mut sc.d;
    dd.clear();
    dd.resize(3 * n, 0.0);
    for v in 0..n {
        if dy[v] == 0.0 && dr[v] == 0.0 {
            continue;
        }
        let (ox, oz) = (rd(pos, 3 * v) - cx, rd(pos, 3 * v + 2) - cz);
        let l = hypot2(ox, oz);
        let l = if truthy(l) { l } else { 1.0 };
        dd[3 * v] = (ox / l) * dr[v];
        dd[3 * v + 1] = dy[v];
        dd[3 * v + 2] = (oz / l) * dr[v];
    }
    for v in 0..n {
        let tt = match w.on.get(v) {
            Some(&x) => x,
            // (past the waist's own: undefined, and `undefined < 0` is false: NaN moves)
            None => {
                for i in 0..3 {
                    dd[3 * v + i] = f64::NAN;
                }
                continue;
            }
        };
        if tt < 0 {
            continue;
        }
        let tt = tt as usize;
        let (a, b, d) = (t[3 * tt] as usize, t[3 * tt + 1] as usize, t[3 * tt + 2] as usize);
        let (u, s) = (w.at[2 * v] as f64, w.at[2 * v + 1] as f64);
        let r = 1.0 - u - s;
        for i in 0..3 {
            dd[3 * v + i] = r * rd64(dd, 3 * a + i) + u * rd64(dd, 3 * b + i) + s * rd64(dd, 3 * d + i);
        }
    }
    let mut g = [[0f64; 4]; 256];
    for v in 0..n {
        let gv = c.group.get(v).copied().unwrap_or(0) as usize;
        if gv != 0 {
            let m = &mut g[gv];
            m[0] += dd[3 * v];
            m[1] += dd[3 * v + 1];
            m[2] += dd[3 * v + 2];
            m[3] += 1.0;
        }
    }
    for v in 0..n {
        let gv = c.group.get(v).copied().unwrap_or(0) as usize;
        for i in 0..3 {
            let x = if gv != 0 { g[gv][i] / g[gv][3] } else { dd[3 * v + i] };
            add32(pos, 3 * v + i, x);
        }
    }
}

/// stiffen's scratch
#[derive(Default)]
struct StiffScratch {
    d: Vec<f64>,
    n: Vec<f64>,
    r0: Vec<f64>,
    mv: Vec<f64>,
}

/// stiffen: the waist's stiff band with its move from as made smoothed over it, never inward of where it is, and its
/// riders carried by its nearest point's change (a rigid group by its points' mean); in place
fn stiffen(c: &Cloth, w: &Waist, pos: &mut [f32], sc: &mut StiffScratch) {
    let Some(s) = w.stiff.as_ref() else {
        return;
    };
    let vv = &s.vertex;
    let k = vv.len();
    let m = &c.pos;
    let (cx, cz) = centre_of(w, pos);
    let (d, nn, r0) = (&mut sc.d, &mut sc.n, &mut sc.r0);
    d.clear();
    d.resize(3 * k, 0.0);
    nn.clear();
    nn.resize(3 * k, 0.0);
    r0.clear();
    r0.resize(k, 0.0);
    for i in 0..k {
        let v = vv[i] as usize;
        for a in 0..3 {
            d[3 * i + a] = rd(pos, 3 * v + a) - rd(m, 3 * v + a);
        }
        r0[i] = hypot2(rd(pos, 3 * v) - cx, rd(pos, 3 * v + 2) - cz);
    }
    for _ in 0..W_PASSES {
        for i in 0..k {
            let (j0, j1) = (s.start[i] as usize, s.start[i + 1] as usize);
            if j1 == j0 {
                for a in 0..3 {
                    nn[3 * i + a] = d[3 * i + a];
                }
                continue;
            }
            for a in 0..3 {
                let mut sum = 0.0f64;
                for j in j0..j1 {
                    sum += d[3 * s.nbr[j] as usize + a];
                }
                nn[3 * i + a] = (1.0 - W_RATE) * d[3 * i + a] + (W_RATE * sum) / (j1 - j0) as f64;
            }
            let v = vv[i] as usize;
            let ox = rd(m, 3 * v) + nn[3 * i] - cx;
            let oz = rd(m, 3 * v + 2) + nn[3 * i + 2] - cz;
            let r = hypot2(ox, oz);
            if r < r0[i] && r > 1e-9 {
                nn[3 * i] += (ox / r) * (r0[i] - r);
                nn[3 * i + 2] += (oz / r) * (r0[i] - r);
            }
        }
        d.copy_from_slice(nn);
    }
    // (the change: N, by its points)
    for i in 0..k {
        let v = vv[i] as usize;
        for a in 0..3 {
            let x = rd(m, 3 * v + a) + d[3 * i + a];
            nn[3 * i + a] = x - rd(pos, 3 * v + a);
            put32(pos, 3 * v + a, x);
        }
    }
    let mv = &mut sc.mv;
    mv.clear();
    mv.resize(3 * s.rider.len(), 0.0);
    let mut g = [[0f64; 4]; 256];
    let mut any = [false; 256];
    for (j, &v) in s.rider.iter().enumerate() {
        for a in 0..3 {
            mv[3 * j + a] = rd64(nn, 3 * s.on[j] as usize + a) * s.share[j] as f64;
        }
        let gv = c.group.get(v as usize).copied().unwrap_or(0) as usize;
        if gv != 0 {
            let m = &mut g[gv];
            m[0] += mv[3 * j];
            m[1] += mv[3 * j + 1];
            m[2] += mv[3 * j + 2];
            m[3] += 1.0;
            any[gv] = true;
        }
    }
    // (a rigid group's points: all of them by the mean of those riding)
    for v in 0..pos.len() / 3 {
        let gv = c.group.get(v).copied().unwrap_or(0) as usize;
        if gv != 0 && any[gv] {
            for a in 0..3 {
                add32(pos, 3 * v + a, g[gv][a] / g[gv][3]);
            }
        }
    }
    for (j, &v) in s.rider.iter().enumerate() {
        if c.group.get(v as usize).copied().unwrap_or(0) == 0 {
            for a in 0..3 {
                add32(pos, 3 * v as usize + a, mv[3 * j + a]);
            }
        }
    }
}

// ---- the rings (cloth.ts ringsOf, dijkstra, placeRings, eigenSym3, ringAffine, applyRings)

/// cloth.ts Rings: the openings' loops (the whole's empty, last), two rings a cloth vertex and their shares
pub struct Rings {
    defs: Vec<Vec<u32>>,
    ring: Vec<u8>,
    share: Vec<f32>,
}

/// an opening's loop as `Uint32Array.from(new Set(ids.map((r) => c.of[r])))`: each once, in the order first met (one
/// past the render vertices, undefined, its own member, 0 in the array)
fn loop_of(of: &[u32], m: usize, ids: &[u32], seen: &mut Vec<bool>) -> Vec<u32> {
    seen.clear();
    seen.resize(m + 1, false);
    let mut out = Vec::with_capacity(ids.len());
    for &r in ids {
        let (k, x) = match of.get(r as usize) {
            Some(&c) => (c as usize, c),
            None => (m, 0),
        };
        let k = k.min(m);
        if !seen[k] {
            seen[k] = true;
            out.push(x);
        }
    }
    out
}

/// dijkstra on a binary heap of [distance, vertex], as cloth.ts's (its ties popped in the same order)
struct Heap {
    h: Vec<(f64, u32)>,
}
impl Heap {
    #[inline]
    fn push(&mut self, x: (f64, u32)) {
        self.h.push(x);
        let mut i = self.h.len() - 1;
        while i > 0 {
            let p = (i - 1) >> 1;
            if self.h[p].0 <= self.h[i].0 {
                break;
            }
            self.h.swap(p, i);
            i = p;
        }
    }
    #[inline]
    fn pop(&mut self) -> (f64, u32) {
        let top = self.h[0];
        let last = self.h.pop().unwrap();
        if !self.h.is_empty() {
            self.h[0] = last;
            let len = self.h.len();
            let mut i = 0;
            loop {
                let l = 2 * i + 1;
                let r = l + 1;
                let mut m = i;
                if l < len && self.h[l].0 < self.h[m].0 {
                    m = l;
                }
                if r < len && self.h[r].0 < self.h[m].0 {
                    m = r;
                }
                if m == i {
                    break;
                }
                self.h.swap(m, i);
                i = m;
            }
        }
        top
    }
}

/// ringsOf: one ring per opening (`ids` their render vertices, `lengths` how many each), then the whole
pub fn rings_of(c: &Cloth, ids: &[u32], lengths: &[u32]) -> Rings {
    let m = c.pos.len() / 3;
    let mut seen = Vec::new();
    let mut defs: Vec<Vec<u32>> = Vec::with_capacity(lengths.len() + 1);
    let mut k = 0usize;
    for &l in lengths {
        let l = l as usize;
        let to = (k + l).min(ids.len());
        defs.push(loop_of(&c.of, m, &ids[k.min(ids.len())..to], &mut seen));
        k += l;
    }
    defs.push(Vec::new());
    let n = m;
    let open = defs.len() - 1;
    let mut ring = vec![0u8; 2 * n];
    let mut share = vec![0f32; 2 * n];
    if open == 0 {
        return Rings { defs, ring, share };
    }
    let p = &c.pos;
    let t = &c.tri;
    // the cloth's edges and its vertices at one place joined (adjacency in the order pushed)
    let mut at: FxMap<(u64, u64, u64), u32> = FxMap::with_capacity_and_hasher(n, Default::default());
    let mut welds: Vec<(u32, u32)> = Vec::new();
    for v in 0..n {
        let key = (key64(jround(rd(p, 3 * v) * 1e5)), key64(jround(rd(p, 3 * v + 1) * 1e5)), key64(jround(rd(p, 3 * v + 2) * 1e5)));
        match at.get(&key) {
            None => {
                at.insert(key, v as u32);
            }
            Some(&u) => welds.push((u, v as u32)),
        }
    }
    let mut deg = vec![0u32; n + 1];
    let tl = t.len() - t.len() % 3;
    for i in (0..tl).step_by(3) {
        for e in 0..3 {
            deg[t[i + e] as usize + 1] += 1;
            deg[t[i + (e + 1) % 3] as usize + 1] += 1;
        }
    }
    for &(u, v) in &welds {
        deg[u as usize + 1] += 1;
        deg[v as usize + 1] += 1;
    }
    for v in 0..n {
        deg[v + 1] += deg[v];
    }
    let start = deg;
    let mut adj = vec![0u32; start[n] as usize];
    {
        let mut cur: Vec<u32> = start[..n].to_vec();
        let mut put = |a: u32, b: u32| {
            adj[cur[a as usize] as usize] = b;
            cur[a as usize] += 1;
        };
        for i in (0..tl).step_by(3) {
            for e in 0..3 {
                let (a, b) = (t[i + e], t[i + (e + 1) % 3]);
                put(a, b);
                put(b, a);
            }
        }
        for &(u, v) in &welds {
            put(u, v);
            put(v, u);
        }
    }
    let len = |a: usize, b: usize| hypot3(rd(p, 3 * a) - rd(p, 3 * b), rd(p, 3 * a + 1) - rd(p, 3 * b + 1), rd(p, 3 * a + 2) - rd(p, 3 * b + 2));
    // each opening's distances along the edges, the two nearest kept a vertex as cloth.ts's loop over them keeps them
    let mut d = vec![f64::INFINITY; n];
    let mut heap = Heap { h: Vec::new() };
    let (mut d0, mut d1) = (vec![f64::INFINITY; n], vec![f64::INFINITY; n]);
    let (mut i0, mut i1) = (vec![0u32; n], vec![0u32; n]);
    for (i, def) in defs[..open].iter().enumerate() {
        d.fill(f64::INFINITY);
        heap.h.clear();
        for &f in def {
            if (f as usize) < n {
                d[f as usize] = 0.0;
            }
            heap.push((0.0, f));
        }
        while !heap.h.is_empty() {
            let (dv, v) = heap.pop();
            let v = v as usize;
            if dv > rd64(&d, v) {
                continue;
            }
            if v >= n {
                continue;
            }
            for k in start[v]..start[v + 1] {
                let u = adj[k as usize] as usize;
                let nd = dv + len(v, u);
                if nd < d[u] {
                    d[u] = nd;
                    heap.push((nd, u as u32));
                }
            }
        }
        for v in 0..n {
            let dd = d[v];
            if dd < d0[v] {
                d1[v] = d0[v];
                i1[v] = i0[v];
                d0[v] = dd;
                i0[v] = i as u32;
            } else if dd < d1[v] {
                d1[v] = dd;
                i1[v] = i as u32;
            }
        }
    }
    let mut far: Vec<u32> = Vec::new();
    for v in 0..n {
        if !d0[v].is_finite() {
            far.push(v as u32);
            continue;
        }
        if !d1[v].is_finite() || open < 2 {
            ring[2 * v] = i0[v] as u8;
            ring[2 * v + 1] = i0[v] as u8;
            share[2 * v] = 1.0;
            continue;
        }
        let w0 = 1.0 / sq(d0[v] + 0.01);
        let w1 = 1.0 / sq(d1[v] + 0.01);
        ring[2 * v] = i0[v] as u8;
        ring[2 * v + 1] = i1[v] as u8;
        share[2 * v] = (w0 / (w0 + w1)) as f32;
        share[2 * v + 1] = (w1 / (w0 + w1)) as f32;
    }
    // a piece the cloth's edges don't reach from any opening takes the rings of its nearest reached vertex in space (a
    // cell grid of 2 cm, searched outwards)
    if !far.is_empty() && far.len() < n {
        let cell = 0.02;
        let mut reached = vec![true; n];
        for &v in &far {
            reached[v as usize] = false;
        }
        let mut grid = Grid::new(cell);
        for v in 0..n {
            if reached[v] {
                grid.add_point(v as u32, rd(p, 3 * v), rd(p, 3 * v + 1), rd(p, 3 * v + 2));
            }
        }
        grid.build();
        for &v in &far {
            let v = v as usize;
            let (px, py, pz) = (rd(p, 3 * v), rd(p, 3 * v + 1), rd(p, 3 * v + 2));
            let (Some(ci), Some(cj), Some(ck)) = (cell_of(px, cell), cell_of(py, cell), cell_of(pz, cell)) else {
                continue;
            };
            let mut best = -1i64;
            let mut bd = f64::INFINITY;
            let mut r = 0i32;
            while best < 0 || (r as f64) <= (bd.sqrt() / cell).ceil() {
                for i in -r..=r {
                    for j in -r..=r {
                        for k in -r..=r {
                            if i.abs().max(j.abs()).max(k.abs()) != r {
                                continue;
                            }
                            for &u in grid.cell(ci + i, cj + j, ck + k) {
                                let u = u as usize;
                                let dd = sq(rd(p, 3 * u) - px) + sq(rd(p, 3 * u + 1) - py) + sq(rd(p, 3 * u + 2) - pz);
                                if dd < bd {
                                    bd = dd;
                                    best = u as i64;
                                }
                            }
                        }
                    }
                }
                if r > 200 {
                    break;
                }
                r += 1;
            }
            if best < 0 {
                continue;
            }
            let b = best as usize;
            ring[2 * v] = ring[2 * b];
            ring[2 * v + 1] = ring[2 * b + 1];
            share[2 * v] = share[2 * b];
            share[2 * v + 1] = share[2 * b + 1];
        }
    }
    Rings { defs, ring, share }
}

/// V8's Array.prototype.sort of three with a comparator (TimSort: CountAndMakeRun, its run reversed when it starts
/// strictly descending, then BinaryInsertionSort; a comparator's NaN is 0, as the spec's SortCompare has it), so ties
/// and NaNs go where V8 puts them
fn sort3(cmp: impl Fn(usize, usize) -> f64) -> [usize; 3] {
    let c = |x: usize, y: usize| {
        let o = cmp(x, y);
        if o.is_nan() {
            0.0
        } else {
            o
        }
    };
    let mut a = [0usize, 1, 2];
    let desc = c(a[1], a[0]) < 0.0;
    let o = c(a[2], a[1]);
    let run = if (desc && o >= 0.0) || (!desc && o < 0.0) { 2 } else { 3 };
    if desc {
        a[..run].reverse();
    }
    for start in run..3 {
        let pivot = a[start];
        let (mut left, mut right) = (0usize, start);
        while left < right {
            let mid = left + ((right - left) >> 1);
            if c(pivot, a[mid]) < 0.0 {
                right = mid;
            } else {
                left = mid + 1;
            }
        }
        let mut p = start;
        while p > left {
            a[p] = a[p - 1];
            p -= 1;
        }
        a[left] = pivot;
    }
    a
}

/// eigenSym3: a symmetric 3×3's eigenvectors (rows, smallest eigenvalue first), by Jacobi
fn eigen_sym3(a0: &[f64; 9]) -> [[f64; 3]; 3] {
    let mut a = *a0;
    let mut v = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0f64];
    const PQ: [(usize, usize); 3] = [(0, 1), (0, 2), (1, 2)];
    for _ in 0..32 {
        let mut off = 0.0f64;
        for (p, q) in PQ {
            off += sq(a[3 * p + q]);
        }
        if off < 1e-30 {
            break;
        }
        for (p, q) in PQ {
            let apq = a[3 * p + q];
            if apq.abs() < 1e-30 {
                continue;
            }
            let th = (a[3 * q + q] - a[3 * p + p]) / (2.0 * apq);
            let t = jsign(if truthy(th) { th } else { 1.0 }) / (th.abs() + (th * th + 1.0).sqrt());
            let cs = 1.0 / (t * t + 1.0).sqrt();
            let sn = t * cs;
            for k in 0..3 {
                let (akp, akq) = (a[3 * k + p], a[3 * k + q]);
                a[3 * k + p] = cs * akp - sn * akq;
                a[3 * k + q] = sn * akp + cs * akq;
            }
            for k in 0..3 {
                let (apk, aqk) = (a[3 * p + k], a[3 * q + k]);
                a[3 * p + k] = cs * apk - sn * aqk;
                a[3 * q + k] = sn * apk + cs * aqk;
            }
            for k in 0..3 {
                let (vkp, vkq) = (v[3 * k + p], v[3 * k + q]);
                v[3 * k + p] = cs * vkp - sn * vkq;
                v[3 * k + q] = sn * vkp + cs * vkq;
            }
        }
    }
    let ids = sort3(|x, y| a[4 * x] - a[4 * y]);
    ids.map(|i| [v[i], v[3 + i], v[6 + i]])
}

/// a place's numbers (placeRings' RingPlace): centre 3, frame 9 (u, n, w), radii 2, the box 3, and 1 where it has a box
/// (a ring with no loop: the whole), else 0 (its box NaN)
pub const PLACE: usize = 18;

/// placeRings: where each ring stands on `pos` (a fit of the cloth), PLACE numbers a ring
fn place_rings(r: &Rings, pos: &[f32], out: &mut Vec<f64>) {
    // (`pos.length / 3`, a fraction where the length is not a multiple of 3, as the TypeScript's)
    let nf = pos.len() as f64 / 3.0;
    let mut lo = [f64::INFINITY; 3];
    let mut hi = [f64::NEG_INFINITY; 3];
    let mut ac = [0f64; 3];
    let mut v = 0usize;
    while (v as f64) < nf {
        for k in 0..3 {
            let x = rd(pos, 3 * v + k);
            lo[k] = jmin(lo[k], x);
            hi[k] = jmax(hi[k], x);
            ac[k] += x / nf;
        }
        v += 1;
    }
    out.clear();
    for d in &r.defs {
        if d.is_empty() {
            let centre = [(lo[0] + hi[0]) / 2.0, (lo[1] + hi[1]) / 2.0, (lo[2] + hi[2]) / 2.0];
            let bx = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
            out.extend_from_slice(&centre);
            out.extend_from_slice(&[1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0]);
            out.extend_from_slice(&[bx[0] / 2.0, bx[2] / 2.0]);
            out.extend_from_slice(&bx);
            out.push(1.0);
            continue;
        }
        let m = d.len() as f64;
        let mut c = [0f64; 3];
        for &v in d {
            for k in 0..3 {
                c[k] += rd(pos, 3 * v as usize + k) / m;
            }
        }
        // the loop's plane: the covariance's smallest axis is n, out through the opening
        let mut cv = [0f64; 9];
        for &v in d {
            let v = v as usize;
            let p = [rd(pos, 3 * v) - c[0], rd(pos, 3 * v + 1) - c[1], rd(pos, 3 * v + 2) - c[2]];
            for i in 0..3 {
                for j in 0..3 {
                    cv[3 * i + j] += p[i] * p[j];
                }
            }
        }
        let mut nn = eigen_sym3(&cv)[0];
        let o = [c[0] - ac[0], c[1] - ac[1], c[2] - ac[2]];
        if nn[0] * o[0] + nn[1] * o[1] + nn[2] * o[2] < 0.0 {
            nn = [-nn[0], -nn[1], -nn[2]];
        }
        let rf: [f64; 3] = if nn[0].abs() < 0.7 { [1.0, 0.0, 0.0] } else { [0.0, 0.0, 1.0] };
        let dn = rf[0] * nn[0] + rf[1] * nn[1] + rf[2] * nn[2];
        let u0 = [rf[0] - dn * nn[0], rf[1] - dn * nn[1], rf[2] - dn * nn[2]];
        let lu = hypot3(u0[0], u0[1], u0[2]);
        let lu = if truthy(lu) { lu } else { 1.0 };
        let u = [u0[0] / lu, u0[1] / lu, u0[2] / lu];
        let w = [nn[1] * u[2] - nn[2] * u[1], nn[2] * u[0] - nn[0] * u[2], nn[0] * u[1] - nn[1] * u[0]];
        let (mut su, mut sw) = (0.0f64, 0.0f64);
        for &v in d {
            let v = v as usize;
            let p = [rd(pos, 3 * v) - c[0], rd(pos, 3 * v + 1) - c[1], rd(pos, 3 * v + 2) - c[2]];
            su += sq(p[0] * u[0] + p[1] * u[1] + p[2] * u[2]);
            sw += sq(p[0] * w[0] + p[1] * w[1] + p[2] * w[2]);
        }
        out.extend_from_slice(&c);
        out.extend_from_slice(&u);
        out.extend_from_slice(&nn);
        out.extend_from_slice(&w);
        out.extend_from_slice(&[((2.0 * su) / m).sqrt(), ((2.0 * sw) / m).sqrt()]);
        out.extend_from_slice(&[f64::NAN, f64::NAN, f64::NAN, 0.0]);
    }
}

/// a 3×3 product as cloth.ts's `mul`
#[inline]
fn mul3(a: &[f64; 9], b: &[f64; 9]) -> [f64; 9] {
    let mut o = [0f64; 9];
    for i in 0..3 {
        for j in 0..3 {
            o[3 * i + j] = a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j];
        }
    }
    o
}

/// ringAffine: ring place `p` (PLACE numbers) with edit `e` (10 numbers: its 9, and its 10th or 1) as a 3×4 affine
fn ring_affine(p: &[f64], e: &[f64]) -> [f64; 12] {
    let f = &p[3..12];
    let has_box = p[17] != 0.0;
    let ff = [f[0], f[3], f[6], f[1], f[4], f[7], f[2], f[5], f[8]];
    let d2r = PI / 180.0;
    let (x, y, z) = (e[3] * d2r, e[4] * d2r, e[5] * d2r);
    let (cx, sx, cy, sy, cz, sz) = (jsmath::cos(x), jsmath::sin(x), jsmath::cos(y), jsmath::sin(y), jsmath::cos(z), jsmath::sin(z));
    let r = [
        cy * cz,
        -cy * sz,
        sy,
        cx * sz + sx * sy * cz,
        cx * cz - sx * sy * sz,
        -sx * cy,
        sx * sz - cx * sy * cz,
        sx * cz + cx * sy * sz,
        cx * cy,
    ];
    let s = [e[6] * e[7], if has_box { e[6] * e[9] } else { 1.0 }, e[6] * e[8]];
    let ft = [ff[0], ff[3], ff[6], ff[1], ff[4], ff[7], ff[2], ff[5], ff[8]];
    let m = mul3(&mul3(&mul3(&ff, &r), &[s[0], 0.0, 0.0, 0.0, s[1], 0.0, 0.0, 0.0, s[2]]), &ft);
    let c = &p[0..3];
    let dv = [e[1], e[0], e[2]];
    let mut out = [0f64; 12];
    for i in 0..3 {
        let v = ff[3 * i] * dv[0] + ff[3 * i + 1] * dv[1] + ff[3 * i + 2] * dv[2] + c[i];
        out[4 * i] = m[3 * i];
        out[4 * i + 1] = m[3 * i + 1];
        out[4 * i + 2] = m[3 * i + 2];
        out[4 * i + 3] = v - (m[3 * i] * c[0] + m[3 * i + 1] * c[1] + m[3 * i + 2] * c[2]);
    }
    out
}

#[inline(always)]
fn apply_affine(a: &[f64; 12], x: f64, y: f64, z: f64) -> [f64; 3] {
    [a[0] * x + a[1] * y + a[2] * z + a[3], a[4] * x + a[5] * y + a[6] * z + a[7], a[8] * x + a[9] * y + a[10] * z + a[11]]
}

/// applyRings' move: `pos` by the rings' edits (`edits`: 10 a ring, in the rings' order), the places stood in `places`
fn apply_rings(r: &Rings, pos: &[f32], places: &[f64], edits: &[f64], out: &mut Vec<f32>) {
    let k = r.defs.len();
    let aa: Vec<[f64; 12]> = (0..k).map(|i| ring_affine(&places[PLACE * i..PLACE * (i + 1)], &edits[10 * i..10 * (i + 1)])).collect();
    let whole = aa[k - 1];
    let n = pos.len() / 3;
    out.clear();
    out.resize(pos.len(), 0.0);
    for v in 0..n {
        let (x, y, z) = (pos[3 * v] as f64, pos[3 * v + 1] as f64, pos[3 * v + 2] as f64);
        let (s0, s1) = (rd(&r.share, 2 * v), rd(&r.share, 2 * v + 1));
        let a = if s0 + s1 > 0.0 {
            let a = apply_affine(&aa[r.ring[2 * v] as usize], x, y, z);
            let b = apply_affine(&aa[r.ring[2 * v + 1] as usize], x, y, z);
            apply_affine(&whole, s0 * a[0] + s1 * b[0], s0 * a[1] + s1 * b[1], s0 * a[2] + s1 * b[2])
        } else {
            apply_affine(&whole, x, y, z)
        };
        out[3 * v] = a[0] as f32;
        out[3 * v + 1] = a[1] as f32;
        out[3 * v + 2] = a[2] as f32;
    }
}

// ---- the garment level's cloth, made ready once (fitter.ts make) and worked on at each fit

/// A garment level's cloth and what the fit does to it after the wasm's fit (cloth.ts), held in the clothes worker's
/// memory once a garment level (its people share it: fitter.ts ReadyStore): the cloth (clothOf), its rings
/// (ringsOf), the pieces seated on it (seatsOf), its waist (waistOf). A fit's cloth goes in and its render copy comes
/// out, read through the getters (one copy each)
#[wasm_bindgen]
pub struct ClothFit {
    cloth: Cloth,
    rings: Option<Rings>,
    seats: Option<Seats>,
    waist: Option<Waist>,
    tgt: Vec<f64>,
    lv: LevelScratch,
    st: StiffScratch,
    places: Vec<f64>,
    ringed: Vec<f32>,
    cnrm: Vec<f32>,
    rpos: Vec<f32>,
    rnrm: Vec<f32>,
    // (skinned's)
    skin_index: Vec<u16>,
    skin_weight: Vec<f32>,
    morph_keys: Vec<u32>,
    morph_start: Vec<u32>,
    morph_index: Vec<u32>,
    morph_delta: Vec<f32>,
}

#[wasm_bindgen]
impl ClothFit {
    /// clothOf: the level's render positions (3 a vertex, `vertices` of them), its triangles, its rigid groups
    #[wasm_bindgen(constructor)]
    pub fn new(positions: &[f32], indices: &[u32], rigid: &[u8], vertices: u32) -> ClothFit {
        ClothFit {
            cloth: cloth_of(positions, indices, rigid, vertices as usize),
            rings: None,
            seats: None,
            waist: None,
            tgt: Vec::new(),
            lv: LevelScratch::default(),
            st: StiffScratch::default(),
            places: Vec::new(),
            ringed: Vec::new(),
            cnrm: Vec::new(),
            rpos: Vec::new(),
            rnrm: Vec::new(),
            skin_index: Vec::new(),
            skin_weight: Vec::new(),
            morph_keys: Vec::new(),
            morph_start: Vec::new(),
            morph_index: Vec::new(),
            morph_delta: Vec::new(),
        }
    }
    /// the cloth's vertices
    pub fn vertices(&self) -> u32 {
        (self.cloth.pos.len() / 3) as u32
    }
    /// the cloth's rest positions (Cloth.pos)
    pub fn pos(&self) -> Vec<f32> {
        self.cloth.pos.clone()
    }
    /// its triangles (Cloth.tri)
    pub fn tri(&self) -> Vec<u32> {
        self.cloth.tri.clone()
    }
    /// each cloth vertex's rigid group (Cloth.group)
    pub fn group(&self) -> Vec<u8> {
        self.cloth.group.clone()
    }
    /// each render vertex's cloth vertex (Cloth.of)
    pub fn of(&self) -> Vec<u32> {
        self.cloth.of.clone()
    }
    /// each cloth vertex's first render vertex (Cloth.first)
    pub fn first(&self) -> Vec<u32> {
        self.cloth.first.clone()
    }
    /// render vertices to their cloth vertices (`Uint32Array.from(ids, (r) => of[r])`: one past them 0)
    pub fn cloth_ids(&self, ids: &[u32]) -> Vec<u32> {
        ids.iter().map(|&r| self.cloth.of.get(r as usize).copied().unwrap_or(0)).collect()
    }
    /// fitter.ts make's openings: each opening's render vertices (`ids`, `lengths` a one) as its cloth vertices, each
    /// once (`[...new Set(ids.map((r) => of[r]))]`), as [count, ids...] an opening; one past the render vertices
    /// (undefined in the TypeScript) 0xffffffff
    pub fn loops(&self, ids: &[u32], lengths: &[u32]) -> Vec<u32> {
        let m = self.cloth.pos.len() / 3;
        let mut seen: Vec<bool> = vec![false; m + 1];
        let mut out = Vec::with_capacity(ids.len() + lengths.len());
        let mut k = 0usize;
        for &l in lengths {
            let l = l as usize;
            let at = out.len();
            out.push(0);
            let mut cnt = 0u32;
            for &r in &ids[k.min(ids.len())..(k + l).min(ids.len())] {
                let (s, x) = match self.cloth.of.get(r as usize) {
                    Some(&c) => ((c as usize).min(m), c),
                    None => (m, u32::MAX),
                };
                if !seen[s] {
                    seen[s] = true;
                    out.push(x);
                    cnt += 1;
                }
            }
            // (each opening's own Set)
            for &x in &out[at + 1..] {
                let s = if x == u32::MAX { m } else { (x as usize).min(m) };
                seen[s] = false;
            }
            out[at] = cnt;
            k += l;
        }
        out
    }
    /// ringsOf: the level's openings (`ids` their render vertices, `lengths` a one), in the manifest's order
    pub fn set_rings(&mut self, ids: &[u32], lengths: &[u32]) {
        self.rings = Some(rings_of(&self.cloth, ids, lengths));
    }
    /// the rings' count (the openings and the whole)
    pub fn ring_count(&self) -> u32 {
        self.rings.as_ref().map_or(0, |r| r.defs.len() as u32)
    }
    /// Rings.ring and Rings.share (for the A/B)
    pub fn ring_of(&self) -> Vec<u8> {
        self.rings.as_ref().map_or(Vec::new(), |r| r.ring.clone())
    }
    pub fn ring_share(&self) -> Vec<f32> {
        self.rings.as_ref().map_or(Vec::new(), |r| r.share.clone())
    }
    /// ring `i`'s loop (Rings.defs[i].loop)
    pub fn ring_loop(&self, i: u32) -> Vec<u32> {
        self.rings.as_ref().and_then(|r| r.defs.get(i as usize)).cloned().unwrap_or_default()
    }
    /// seatsOf on the reference's vertices `body`
    pub fn set_seats(&mut self, body: &[f32]) {
        self.seats = Some(seats_of(&self.cloth, Some(body)));
    }
    /// the seated points (Seats.vertex.length)
    pub fn seat_count(&self) -> u32 {
        self.seats.as_ref().map_or(0, |s| s.vertex.len() as u32)
    }
    /// Seats' arrays (for the A/B): vertex, tri, at, start
    pub fn seats_vertex(&self) -> Vec<u32> {
        self.seats.as_ref().map_or(Vec::new(), |s| s.vertex.clone())
    }
    pub fn seats_tri(&self) -> Vec<u32> {
        self.seats.as_ref().map_or(Vec::new(), |s| s.tri.clone())
    }
    pub fn seats_at(&self) -> Vec<f32> {
        self.seats.as_ref().map_or(Vec::new(), |s| s.at.clone())
    }
    pub fn seats_start(&self) -> Vec<u32> {
        self.seats.as_ref().map_or(Vec::new(), |s| s.start.clone())
    }
    /// waistOf: its opening's cloth vertices, its category's waistband (m), its belt's triangles ([first, count] pairs)
    pub fn set_waist(&mut self, lp: &[u32], width: f64, stiff: &[u32]) {
        self.waist = Some(waist_of(&self.cloth, lp, width, stiff));
    }
    pub fn has_waist(&self) -> bool {
        self.waist.is_some()
    }
    /// Waist's arrays (for the A/B): theta, depth, made, main, on, at; and the stiff band's (an empty array: none)
    pub fn waist_theta(&self) -> Vec<f32> {
        self.waist.as_ref().map_or(Vec::new(), |w| w.theta.clone())
    }
    pub fn waist_depth(&self) -> Vec<f32> {
        self.waist.as_ref().map_or(Vec::new(), |w| w.depth.clone())
    }
    pub fn waist_made(&self) -> Vec<f64> {
        self.waist.as_ref().map_or(Vec::new(), |w| w.made.clone())
    }
    pub fn waist_band(&self) -> f64 {
        self.waist.as_ref().map_or(f64::NAN, |w| w.band)
    }
    pub fn waist_main(&self) -> Vec<u8> {
        self.waist.as_ref().map_or(Vec::new(), |w| w.main.clone())
    }
    pub fn waist_on(&self) -> Vec<i32> {
        self.waist.as_ref().map_or(Vec::new(), |w| w.on.clone())
    }
    pub fn waist_at(&self) -> Vec<f32> {
        self.waist.as_ref().map_or(Vec::new(), |w| w.at.clone())
    }
    /// the stiff band's: which 0 vertex, 1 start, 2 nbr, 3 rider, 4 on (u32); its share by stiff_share
    pub fn waist_stiff(&self, which: u32) -> Vec<u32> {
        let Some(s) = self.waist.as_ref().and_then(|w| w.stiff.as_ref()) else {
            return Vec::new();
        };
        match which {
            0 => s.vertex.clone(),
            1 => s.start.clone(),
            2 => s.nbr.clone(),
            3 => s.rider.clone(),
            _ => s.on.clone(),
        }
    }
    pub fn waist_stiff_share(&self) -> Vec<f32> {
        self.waist.as_ref().and_then(|w| w.stiff.as_ref()).map_or(Vec::new(), |s| s.share.clone())
    }
    pub fn has_stiff(&self) -> bool {
        self.waist.as_ref().is_some_and(|w| w.stiff.is_some())
    }

    /// fitOne after the wasm's fit (in place on `pos`): a bottom's waist line as made (level), the pieces put back over
    /// the cloth (seat), then its belt and what rides it (stiffen)
    pub fn finish(&mut self, pos: &mut [f32]) {
        if let Some(w) = self.waist.as_ref() {
            level(&self.cloth, w, pos, &mut self.lv);
        }
        if let Some(s) = self.seats.as_ref() {
            if !s.vertex.is_empty() {
                seat(&self.cloth, s, pos, &mut self.tgt);
            }
        }
        if let Some(w) = self.waist.as_ref() {
            stiffen(&self.cloth, w, pos, &mut self.st);
        }
    }
    /// cloth.ts level alone (the A/B)
    pub fn level_only(&mut self, pos: &mut [f32]) {
        if let Some(w) = self.waist.as_ref() {
            level(&self.cloth, w, pos, &mut self.lv);
        }
    }
    /// cloth.ts seat alone (the A/B)
    pub fn seat_only(&mut self, pos: &mut [f32]) {
        if let Some(s) = self.seats.as_ref() {
            seat(&self.cloth, s, pos, &mut self.tgt);
        }
    }
    /// cloth.ts stiffen alone (the A/B)
    pub fn stiffen_only(&mut self, pos: &mut [f32]) {
        if let Some(w) = self.waist.as_ref() {
            stiffen(&self.cloth, w, pos, &mut self.st);
        }
    }

    /// fit's rings and render copy: where the rings stand on `pos` (placeRings, PLACE numbers a ring: returned), the
    /// cloth moved by their `edits` (10 a ring; none: not moved, the fit as it is) read by `ringed`, and the render
    /// copy of what results (toRender of it and of its vertexNormals) read by render_positions and render_normals
    pub fn ring_fit(&mut self, pos: &[f32], edits: &[f64]) -> Vec<f64> {
        let Some(r) = self.rings.as_ref() else {
            return Vec::new();
        };
        place_rings(r, pos, &mut self.places);
        let moved = !edits.is_empty() && edits.len() >= 10 * r.defs.len();
        if moved {
            let mut out = std::mem::take(&mut self.ringed);
            apply_rings(r, pos, &self.places, edits, &mut out);
            self.ringed = out;
            let ringed = std::mem::take(&mut self.ringed);
            self.render_into(&ringed);
            self.ringed = ringed;
        } else {
            self.ringed.clear();
            self.render_into(pos);
        }
        self.places.clone()
    }
    /// the last ring_fit's cloth moved by its edits
    pub fn ringed(&self) -> Vec<f32> {
        self.ringed.clone()
    }
    /// the render copy of cloth positions `pos` and of their normals (toRender, vertexNormals), read by
    /// render_positions and render_normals
    pub fn render(&mut self, pos: &[f32]) {
        self.render_into(pos);
    }
    pub fn render_positions(&self) -> Vec<f32> {
        self.rpos.clone()
    }
    pub fn render_normals(&self) -> Vec<f32> {
        self.rnrm.clone()
    }
    /// toRender of `values`, `k` a cloth vertex
    pub fn to_render(&self, values: &[f32], k: u32) -> Vec<f32> {
        let mut out = Vec::new();
        to_render(&self.cloth.of, values, k as usize, &mut out);
        out
    }
    /// pose_render's map set on a garment (WardrobeGarment.set_render(of, tri), copied here, not through JavaScript)
    pub fn set_render_on(&self, x: &mut WardrobeGarment) {
        x.set_render(&self.cloth.of, &self.cloth.tri);
    }

    /// fitter.ts make's garment: `new WardrobeGarment(cloth.pos, cloth.tri, cloth.group, scaled, pinned, category,
    /// template)` on this cloth, without its arrays through JavaScript
    pub fn garment(&self, scaled: &[u8], pinned: &[u32], category: &str, template: &str) -> Result<WardrobeGarment, String> {
        WardrobeGarment::new(&self.cloth.pos, &self.cloth.tri, &self.cloth.group, scaled, pinned, category, template)
    }
    /// fitter.ts make's placed glasses: with the editor level's 15 `anchors`, the level's rest with them after it (each
    /// with its part) and `ids` theirs; else the level's rest and `ids` (WardrobeEyewear's order) on it
    pub fn eyewear(&self, anchors: &[f32], ids: &[u32], reference: &str) -> Result<WardrobeEyewear, String> {
        let with = anchors.len() == 15;
        WardrobeEyewear::new(&self.eyewear_pos_of(with, anchors), &self.eyewear_parts(with), ids, reference)
    }
    /// fitOne's fit: the wasm's fit under what is worn (`X.fit_under(W, stack, true)`), then `finish` on it
    pub fn fit_under(&mut self, x: &mut WardrobeGarment, body: &WardrobeBody, stack: &WardrobeStack) -> Result<Vec<f32>, String> {
        let mut pos = x.fit_under(body, stack, true)?;
        self.finish(&mut pos);
        Ok(pos)
    }
    /// tuckOf's: `X.hide(W, cloth.pos, loops, lengths)`, on the cloth as made
    pub fn hide_rest(&self, x: &mut WardrobeGarment, body: &WardrobeBody, loops: &[u32], lengths: &[u32]) -> Result<Vec<u32>, String> {
        x.hide(body, &self.cloth.pos, loops, lengths)
    }
    /// tuckOf's: `X.tucked_under(W, cloth.pos, covered)`, on the cloth as made
    pub fn tucked_under_rest(&self, x: &WardrobeGarment, body: &WardrobeBody, covered: &[u32]) -> Result<Vec<u32>, String> {
        x.tucked_under(body, &self.cloth.pos, covered)
    }
    /// fitter.ts hatVolume: the crown's triangles (`brim` −1: none), and `wardrobe_hat_volume` of `pos` over them; none
    /// (undefined) where no triangle is the crown's
    pub fn hat_volume(&self, pos: &[f32], brim: i32, rim: &[u32], landmarks: &str) -> Result<Option<Vec<f32>>, String> {
        let crown = self.crown(brim);
        if crown.is_empty() {
            return Ok(None);
        }
        wardrobe_hat_volume(pos, &crown, rim, landmarks).map(Some)
    }
    /// measureStance's `wardrobe_sides(st, cloth.tri, crotch)`
    pub fn sides(&self, pos: &[f32], crotch: &[f32]) -> Result<Vec<i8>, String> {
        wardrobe_sides(pos, &self.cloth.tri, crotch)
    }
    /// measureStance's `wardrobe_footwear(W, foot, st, cloth.tri, side, landmarks)`
    pub fn footwear(&self, body: &WardrobeBody, foot: bool, pos: &[f32], side: &[i8], landmarks: &str) -> Result<String, String> {
        wardrobe_footwear(body, foot, pos, &self.cloth.tri, side, landmarks)
    }

    /// placed glasses' parts (`Uint8Array.from(group, (x) => Math.max(0, x - 1))`), and with `anchors` the editor
    /// level's five after them (0, 1, 2, 1, 2)
    pub fn eyewear_parts(&self, anchors: bool) -> Vec<u8> {
        let mut out: Vec<u8> = self.cloth.group.iter().map(|&x| x.saturating_sub(1)).collect();
        if anchors {
            out.extend_from_slice(&[0, 1, 2, 1, 2]);
        }
        out
    }
    /// placed glasses' rest with the editor level's five anchors after the level's own vertices
    pub fn eyewear_pos(&self, anchors: &[f32]) -> Vec<f32> {
        self.eyewear_pos_of(true, anchors)
    }
    /// fitter.ts levelAnchors: placed glasses' anchors on a level other than the editor's (the bridge, the left and
    /// right hinges, the left and right tips)
    pub fn level_anchors(&self) -> Vec<u32> {
        let p = &self.cloth.pos;
        let g = &self.cloth.group;
        let n = p.len() / 3;
        let (mut lo, mut hi) = (f64::INFINITY, f64::NEG_INFINITY);
        for v in 0..n {
            lo = jmin(lo, p[3 * v] as f64);
            hi = jmax(hi, p[3 * v] as f64);
        }
        let cx = (lo + hi) / 2.0;
        let arg = |group: u8, f: &dyn Fn(usize) -> f64| -> u32 {
            let (mut best, mut top) = (-1i64, f64::NEG_INFINITY);
            for v in 0..n {
                if g[v] == group && f(v) > top {
                    top = f(v);
                    best = v as i64;
                }
            }
            best.max(0) as u32
        };
        let z = |v: usize| p[3 * v + 2] as f64;
        vec![
            arg(1, &|v| -(p[3 * v] as f64 - cx).abs() * 10.0 + p[3 * v + 1] as f64),
            arg(2, &z),
            arg(3, &z),
            arg(2, &|v| -z(v)),
            arg(3, &|v| -z(v)),
        ]
    }
    /// fitter.ts carried, then the render copy: placed glasses' `pos` carried by bone `b` (its street matrix, 12 a bone,
    /// after its map from the rest), read by render_positions and render_normals
    pub fn carried(&mut self, pos: &[f32], street: &[f32], from_rest: &[f32], b: u32) {
        let b = 12 * b as usize;
        let s = |i: usize| rd(street, b + i);
        let f = |i: usize| rd(from_rest, b + i);
        let mut m = [0f32; 12];
        for r in 0..3 {
            for c in 0..4 {
                m[4 * r + c] = (s(4 * r) * f(c) + s(4 * r + 1) * f(4 + c) + s(4 * r + 2) * f(8 + c) + if c == 3 { s(4 * r + 3) } else { 0.0 }) as f32;
            }
        }
        let out = transform(pos, &m);
        self.render_into(&out);
    }
    /// skinned's glasses: their rest carried to the street rest by the head's own map (`from_rest` bone `b`), read by
    /// render_positions and render_normals
    pub fn carried_rest(&mut self, pos: &[f32], from_rest: &[f32], b: u32) {
        let b = 12 * b as usize;
        let mut m = [0f32; 12];
        for (i, x) in m.iter_mut().enumerate() {
            *x = from_rest.get(b + i).copied().unwrap_or(f32::NAN);
        }
        let out = transform(pos, &m);
        self.render_into(&out);
    }
    /// fitter.ts skinned's loops for one garment at a skin level: its street rest's render copy (render_positions,
    /// render_normals), each render vertex's bones and weights (skin_index, skin_weight: `influences` a vertex), and its
    /// correctives' morphs on the render vertices (morph_keys, and morph_start into morph_index and morph_delta)
    pub fn skinned(&mut self, x: &WardrobeGarment, level: u32) -> u32 {
        let st = x.street_rest();
        self.render_into(&st);
        let k = x.skin_influences(level) as usize;
        let bones = x.skin_bones(level);
        let w = x.skin_weights(level);
        let of = &self.cloth.of;
        let nr = of.len();
        self.skin_index.clear();
        self.skin_index.resize(nr * k, 0);
        self.skin_weight.clear();
        self.skin_weight.resize(nr * k, 0.0);
        for r in 0..nr {
            let c = of[r] as usize;
            // (set(subarray(c k, c k + k), r k): what the subarray has)
            for i in 0..k {
                if let Some(&b) = bones.get(c * k + i) {
                    self.skin_index[r * k + i] = b;
                }
                if let Some(&ww) = w.get(c * k + i) {
                    self.skin_weight[r * k + i] = ww;
                }
            }
        }
        // (a cloth vertex's render vertices, in order)
        let m = self.cloth.pos.len() / 3;
        let mut rs = vec![0u32; m + 1];
        for &c in of {
            if (c as usize) < m {
                rs[c as usize + 1] += 1;
            }
        }
        for c in 0..m {
            rs[c + 1] += rs[c];
        }
        let mut renders = vec![0u32; rs[m] as usize];
        {
            let mut at: Vec<u32> = rs[..m].to_vec();
            for (r, &c) in of.iter().enumerate() {
                if (c as usize) < m {
                    renders[at[c as usize] as usize] = r as u32;
                    at[c as usize] += 1;
                }
            }
        }
        self.morph_keys.clear();
        self.morph_start.clear();
        self.morph_start.push(0);
        self.morph_index.clear();
        self.morph_delta.clear();
        let count = if level == 2 { 0 } else { x.corrective_count() };
        for key in 0..count {
            let ids = x.corrective_ids(key);
            if ids.is_empty() {
                continue;
            }
            let d = x.corrective_deltas(key);
            for (i, &c) in ids.iter().enumerate() {
                let c = c as usize;
                if c >= m {
                    continue;
                }
                for j in rs[c]..rs[c + 1] {
                    self.morph_index.push(renders[j as usize]);
                    for a in 0..3 {
                        self.morph_delta.push(d.get(3 * i + a).copied().unwrap_or(f32::NAN));
                    }
                }
            }
            self.morph_keys.push(key);
            self.morph_start.push(self.morph_index.len() as u32);
        }
        k as u32
    }
    pub fn skin_index(&self) -> Vec<u16> {
        self.skin_index.clone()
    }
    pub fn skin_weight(&self) -> Vec<f32> {
        self.skin_weight.clone()
    }
    pub fn morph_keys(&self) -> Vec<u32> {
        self.morph_keys.clone()
    }
    pub fn morph_start(&self) -> Vec<u32> {
        self.morph_start.clone()
    }
    pub fn morph_index(&self) -> Vec<u32> {
        self.morph_index.clone()
    }
    pub fn morph_delta(&self) -> Vec<f32> {
        self.morph_delta.clone()
    }
    /// fitter.ts hatVolume's crown: the triangles none of whose corners is in the brim's group (`brim` −1: none)
    pub fn crown(&self, brim: i32) -> Vec<u32> {
        let (g, t) = (&self.cloth.group, &self.cloth.tri);
        let gi = |v: u32| g.get(v as usize).map_or(i32::MIN, |&x| x as i32);
        let mut out = Vec::new();
        let mut i = 0;
        while i + 2 < t.len() {
            if gi(t[i]) != brim && gi(t[i + 1]) != brim && gi(t[i + 2]) != brim {
                out.extend_from_slice(&t[i..i + 3]);
            }
            i += 3;
        }
        out
    }
    /// measureStance's soles: each cloth vertex's side where its rigid group is one of `anchored`, else 0
    pub fn sole_side(&self, side: &[i8], anchored: &[u8]) -> Vec<i8> {
        let mut is = [false; 256];
        for &a in anchored {
            is[a as usize] = true;
        }
        side.iter().enumerate().map(|(v, &sd)| if self.cloth.group.get(v).is_some_and(|&g| is[g as usize]) { sd } else { 0 }).collect()
    }
}

impl ClothFit {
    fn eyewear_pos_of(&self, with: bool, anchors: &[f32]) -> Vec<f32> {
        let mut out = self.cloth.pos.clone();
        if with {
            let mut a = [0f32; 15];
            for (i, x) in anchors.iter().take(15).enumerate() {
                a[i] = *x;
            }
            out.extend_from_slice(&a);
        }
        out
    }
    fn render_into(&mut self, pos: &[f32]) {
        vertex_normals(pos, &self.cloth.tri, pos.len() / 3, &mut self.cnrm);
        to_render(&self.cloth.of, pos, 3, &mut self.rpos);
        to_render(&self.cloth.of, &self.cnrm, 3, &mut self.rnrm);
    }
}

/// a 3×4 (rows, f32) on positions, into new f32s
fn transform(pos: &[f32], m: &[f32; 12]) -> Vec<f32> {
    let mut out = vec![0f32; pos.len()];
    let mut v = 0;
    while v + 2 < pos.len() {
        let (x, y, z) = (pos[v] as f64, pos[v + 1] as f64, pos[v + 2] as f64);
        for r in 0..3 {
            out[v + r] = (m[4 * r] as f64 * x + m[4 * r + 1] as f64 * y + m[4 * r + 2] as f64 * z + m[4 * r + 3] as f64) as f32;
        }
        v += 3;
    }
    // (a last partial vertex: as the TypeScript's loop, which reads past the end there)
    if v < pos.len() {
        let (x, y, z) = (rd(pos, v), rd(pos, v + 1), rd(pos, v + 2));
        for r in 0..3 {
            if v + r < pos.len() {
                out[v + r] = (m[4 * r] as f64 * x + m[4 * r + 1] as f64 * y + m[4 * r + 2] as f64 * z + m[4 * r + 3] as f64) as f32;
            }
        }
    }
    out
}

// ---- the base layer the garments go over under 18 (fitter.ts overLayer)

/// fitter.ts overLayer's shape: baseLayerIndices' layer and exposed skin on the base's own triangles (each base vertex
/// its own render vertex), the shape by finish.rs's twin of BaseLayerShape (PoseFinish's layer), made once a Fitter
#[wasm_bindgen]
pub struct OverLayer {
    fin: PoseFinish,
    n: usize,
    tri: Vec<u32>,
    inlayer: Vec<bool>,
    nrm: Vec<f32>,
}

#[wasm_bindgen]
impl OverLayer {
    /// `tri` the base's triangles, `n` its vertices, `field` the layer's field a base vertex, `iso` and `offset` the
    /// contract's
    #[wasm_bindgen(constructor)]
    pub fn new(tri: &[u32], n: u32, field: &[f32], iso: f64, offset: f64) -> Result<OverLayer, String> {
        let nv = n as usize;
        let field = &field[..nv.min(field.len())];
        // baseLayerIndices(tri, tri.length, field, iso): its layer and its exposed skin
        let mut layer: Vec<u32> = Vec::new();
        let mut exposed = vec![0u8; field.len()];
        let fat = |v: u32| rd(field, v as usize);
        let mut t = 0;
        while t < tri.len() {
            let (ia, ib, ic) = (tri[t], tri.get(t + 1).copied().unwrap_or(u32::MAX), tri.get(t + 2).copied().unwrap_or(u32::MAX));
            let (a, b, c) = (fat(ia), fat(ib), fat(ic));
            if jmax3(a, b, c) > iso - 0.05 {
                layer.extend_from_slice(&[ia, ib, ic]);
            }
            if jmin3(a, b, c) > 0.7 {
            } else {
                for v in [ia, ib, ic] {
                    if let Some(e) = exposed.get_mut(v as usize) {
                        *e = 1;
                    }
                }
            }
            t += 3;
        }
        let mut fin = PoseFinish::new(n, 0, 0);
        let src: Vec<u32> = (0..n).collect();
        fin.set_layer(&src, &layer, n, field, &exposed, offset, &[], false)?;
        let mut inlayer = vec![false; nv];
        for &r in &layer {
            if let Some(x) = inlayer.get_mut(r as usize) {
                *x = true;
            }
        }
        Ok(OverLayer { fin, n: nv, tri: tri.to_vec(), inlayer, nrm: Vec::new() })
    }
    /// the body `pos` (3 a base vertex) with the layer's shape on it: `out = pos.slice()`, then BaseLayerShape.apply
    /// (pos, vertexNormals(pos, tri, n), out, …) over it
    pub fn apply(&mut self, pos: &[f32]) -> Vec<f32> {
        let n = self.n;
        vertex_normals(pos, &self.tri, n, &mut self.nrm);
        let np = 3 * n;
        // SAFETY: position_ptr and normal_ptr each hold 3 n floats (PoseFinish::new(n, …)); `np` floats are written
        unsafe {
            let p = std::slice::from_raw_parts_mut(self.fin.position_ptr(), np);
            for (i, x) in p.iter_mut().enumerate() {
                *x = pos.get(i).copied().unwrap_or(f32::NAN);
            }
            let q = std::slice::from_raw_parts_mut(self.fin.normal_ptr(), np);
            q.copy_from_slice(&self.nrm[..np]);
        }
        self.fin.finish();
        let mut out = pos.to_vec();
        let sp = self.fin.shape_pos_ptr();
        if !sp.is_null() {
            // SAFETY: the layer's shape holds 3 n floats (its set-up's vertices, n)
            let shape = unsafe { std::slice::from_raw_parts(sp, np) };
            for r in 0..n.min(out.len() / 3) {
                if self.inlayer[r] {
                    out[3 * r..3 * r + 3].copy_from_slice(&shape[3 * r..3 * r + 3]);
                }
            }
        }
        out
    }
}

// ---- fitter.ts and heel.ts loops over the body

/// fitter.ts footInShoe: the foot inside a shoe, a side at a time, OR'd into `covered` (a bit a base vertex)
#[wasm_bindgen]
pub fn wardrobe_foot_in_shoe(covered: &mut [u32], body: &[f32], shoe: &[f32], loops: &[u32], lengths: &[u32]) {
    let mut ys: Vec<f64> = Vec::new();
    for side in [-1.0f64, 1.0] {
        let mut lo = [f64::INFINITY; 3];
        let mut hi = [f64::NEG_INFINITY; 3];
        let mut v = 0;
        while v < shoe.len() {
            if jsign(shoe[v] as f64) != side {
                v += 3;
                continue;
            }
            for a in 0..3 {
                let x = rd(shoe, v + a);
                lo[a] = jmin(lo[a], x);
                hi[a] = jmax(hi[a], x);
            }
            v += 3;
        }
        if !lo[0].is_finite() {
            continue;
        }
        let mut collar = hi[1] - 0.03;
        let mut k = 0usize;
        for &l in lengths {
            let lp = &loops[k.min(loops.len())..(k + l as usize).min(loops.len())];
            k += l as usize;
            if lp.is_empty() || jsign(at3(shoe, lp[0], 0)) != side {
                continue;
            }
            ys.clear();
            ys.extend(lp.iter().map(|&v| at3(shoe, v, 1)));
            sort_numbers(&mut ys);
            collar = ys[ys.len() / 4];
        }
        let mut b = 0usize;
        while 3 * b < body.len() {
            let (x, y, z) = (rd(body, 3 * b), rd(body, 3 * b + 1), rd(body, 3 * b + 2));
            if jsign(x) == side && y < collar - 0.01 && x > lo[0] - 0.005 && x < hi[0] + 0.005 && z > lo[2] - 0.005 && z < hi[2] + 0.005 {
                if let Some(w) = covered.get_mut(b >> 5) {
                    *w |= 1 << (b & 31);
                }
            }
            b += 1;
        }
    }
}

/// `ys.sort((a, b) => a - b)` as V8 sorts: without a NaN, any stable sort's order (equal numbers, ±0 among them, keep
/// theirs); with one, under 64 numbers V8's TimSort is one binary insertion sort after its first run, done so here
/// (64 or more with a NaN: a stable sort, not checked against V8's merges)
fn sort_numbers(ys: &mut [f64]) {
    if ys.len() < 64 && ys.iter().any(|x| x.is_nan()) {
        let c = |a: f64, b: f64| {
            let o = a - b;
            if o.is_nan() {
                0.0
            } else {
                o
            }
        };
        let n = ys.len();
        if n < 2 {
            return;
        }
        let desc = c(ys[1], ys[0]) < 0.0;
        let mut run = 2;
        while run < n {
            let o = c(ys[run], ys[run - 1]);
            if (desc && o >= 0.0) || (!desc && o < 0.0) {
                break;
            }
            run += 1;
        }
        if desc {
            ys[..run].reverse();
        }
        for start in run..n {
            let pivot = ys[start];
            let (mut left, mut right) = (0usize, start);
            while left < right {
                let mid = left + ((right - left) >> 1);
                if c(pivot, ys[mid]) < 0.0 {
                    right = mid;
                } else {
                    left = mid + 1;
                }
            }
            let mut p = start;
            while p > left {
                ys[p] = ys[p - 1];
                p -= 1;
            }
            ys[left] = pivot;
        }
        return;
    }
    ys.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
}

/// `a[3 v + k]` for a vertex id from JavaScript (0xffffffff its undefined: NaN), without wrapping on wasm32
#[inline(always)]
fn at3(a: &[f32], v: u32, k: u64) -> f64 {
    let i = 3 * v as u64 + k;
    if i < a.len() as u64 {
        a[i as usize] as f64
    } else {
        f64::NAN
    }
}

/// heel.ts footAtBall: a foot's width and height at the ball (`ball` its landmark, empty: none), or none
fn foot_at_ball(pos: &[f32], ball: &[f64]) -> Option<(f64, f64)> {
    // (none: null; an empty one meets no vertex, null too)
    if ball.is_empty() {
        return None;
    }
    let ball = [rd64(ball, 0), rd64(ball, 1), rd64(ball, 2)];
    let (mut lo, mut hi, mut floor, mut top) = (f64::INFINITY, f64::NEG_INFINITY, f64::INFINITY, f64::NEG_INFINITY);
    let mut v = 0;
    while v + 2 < pos.len() {
        let (x, y, z) = (pos[v] as f64, pos[v + 1] as f64, pos[v + 2] as f64);
        v += 3;
        if jsign(x) != jsign(ball[0]) || (z - ball[2]).abs() > 0.012 || y > ball[1] + 0.06 {
            continue;
        }
        lo = jmin(lo, x);
        hi = jmax(hi, x);
        floor = jmin(floor, y);
        top = jmax(top, y);
    }
    if hi > lo && top > floor {
        Some((hi - lo, top - floor))
    } else {
        None
    }
}

/// heel.ts shellScales: a shell's scales on a target foot, across and upright (each ball its landmark, or empty)
#[wasm_bindgen]
pub fn wardrobe_shell_scales(ref_pos: &[f32], ref_ball: &[f64], pos: &[f32], ball: &[f64]) -> Vec<f64> {
    match (foot_at_ball(ref_pos, ref_ball), foot_at_ball(pos, ball)) {
        (Some(r), Some(t)) => vec![jmax(1.0, t.0 / r.0), jmax(1.0, t.1 / r.1)],
        _ => vec![1.0, 1.0],
    }
}

/// measureStance's floor: the lowest of the street rest's heights (Math.min over every third from the second)
#[wasm_bindgen]
pub fn wardrobe_floor(rest: &[f32]) -> f64 {
    let mut floor = f64::INFINITY;
    let mut v = 1;
    while v < rest.len() {
        floor = jmin(floor, rest[v] as f64);
        v += 3;
    }
    floor
}

/// fitter.ts fit's hidden mask: each garment's mask OR'd in (`masks` one after another, `words` each)
#[wasm_bindgen]
pub fn wardrobe_or_masks(hidden: &mut [u32], masks: &[u32]) {
    let w = hidden.len();
    if w == 0 {
        return;
    }
    for m in masks.chunks(w) {
        for (h, &x) in hidden.iter_mut().zip(m) {
            *h |= x;
        }
    }
}

/// fitter.ts hide's union: the garments' covered masks (`all`, `words` each) OR'd
#[wasm_bindgen]
pub fn wardrobe_mask_union(all: &[u32], words: u32) -> Vec<u32> {
    let w = words as usize;
    let mut out = vec![0u32; w];
    if w == 0 {
        return out;
    }
    for m in all.chunks(w) {
        for (h, &x) in out.iter_mut().zip(m) {
            *h |= x;
        }
    }
    out
}

/// fitter.ts fit's hide of a garment with ring edits: `hidden |= (mask & ~(made & ~as)) | (as & ~made)`, word by word
#[wasm_bindgen]
pub fn wardrobe_hide_edit(hidden: &mut [u32], mask: &[u32], made: &[u32], as_edited: &[u32]) {
    for (w, h) in hidden.iter_mut().enumerate() {
        let (m, d, a) = (mask.get(w).copied().unwrap_or(0), made.get(w).copied().unwrap_or(0), as_edited.get(w).copied().unwrap_or(0));
        *h |= (m & !(d & !a)) | (a & !d);
    }
}

/// fitter.ts hash53 (cyrb53) of a string's UTF-16 code units, as hex
#[wasm_bindgen]
pub fn wardrobe_hash53(s: &str, seed: u32) -> String {
    let (mut h1, mut h2) = (0xdead_beef ^ seed, 0x41c6_ce57 ^ seed);
    for c in s.encode_utf16() {
        h1 = (h1 ^ c as u32).wrapping_mul(2_654_435_761);
        h2 = (h2 ^ c as u32).wrapping_mul(1_597_334_677);
    }
    h1 = (h1 ^ (h1 >> 16)).wrapping_mul(2_246_822_507) ^ (h2 ^ (h2 >> 13)).wrapping_mul(3_266_489_909);
    h2 = (h2 ^ (h2 >> 16)).wrapping_mul(2_246_822_507) ^ (h1 ^ (h1 >> 13)).wrapping_mul(3_266_489_909);
    let v = 4_294_967_296u64 * (2_097_151 & h2) as u64 + h1 as u64;
    format!("{v:x}")
}

/// lod.ts readLod's checks of a level: 0 none failed; 1 a vertex's rigid group past the groups, 2 an index past the
/// vertices, 3 an anchor past the cage; [what, where]
#[wasm_bindgen]
pub fn wardrobe_lod_check(rigid: &[u8], groups: u32, indices: &[u32], vertices: u32, cage_tri: &[u16], cage_triangles: u32) -> Vec<u32> {
    if let Some(i) = rigid.iter().position(|&g| g as u32 > groups) {
        return vec![1, i as u32];
    }
    if let Some(i) = indices.iter().position(|&x| x >= vertices) {
        return vec![2, i as u32];
    }
    if let Some(i) = cage_tri.iter().position(|&x| x as u32 >= cage_triangles) {
        return vec![3, i as u32];
    }
    vec![0, 0]
}

/// worker.ts 'load': the base's vertices (the most a base triangle names, plus one)
#[wasm_bindgen]
pub fn wardrobe_body_vertices(w: &WardrobeBody) -> u32 {
    w.triangles().iter().fold(0u32, |n, &v| if v >= n { v + 1 } else { n })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sort3_is_stable_and_ascending() {
        let k = [3.0, 1.0, 2.0];
        assert_eq!(sort3(|x, y| k[x] - k[y]), [1, 2, 0]);
        let k = [1.0, 1.0, 0.0];
        assert_eq!(sort3(|x, y| k[x] - k[y]), [2, 0, 1]);
        let k = [3.0, 2.0, 1.0];
        assert_eq!(sort3(|x, y| k[x] - k[y]), [2, 1, 0]);
    }

    #[test]
    fn hypot2_is_v8s() {
        assert_eq!(hypot2(3.0, 4.0), 5.0);
        assert_eq!(hypot2(0.0, -0.0), 0.0);
        assert!(hypot2(f64::NAN, 1.0).is_nan());
        assert_eq!(hypot2(f64::NAN, f64::INFINITY), f64::INFINITY);
    }
}
