//! The catch: fish out of the water, dead, as the canoes bring them in (src/render/catch.ts, in the place worker). Head pans heaped with them,
//! a heap on the sand, one in the bottom of a canoe, and the big ones laid in a row on a sheet. The fish are the sea's own
//! (public/fish/fish.bin, tools/fish), at the levels it draws them with a little further off; nothing here is a model of its own but the pan and the sheet.
//!
//! A heap is what shows of one: a hump, and on it one layer of fish lying on their sides, each over the next as shingles are. A fish is laid on the
//! hump corner by corner (its length and its height along the hump, its thickness out from it), so it hangs over a rim and
//! lies along the sand, and none of them floats or stands through the heap. What shows between them is the hump, in the dark skins of the ones under them.
use crate::craft_table::MIDDLE;
use wasm_bindgen::prelude::*;

/// what the pack has of a fish at a level: its corners (in lengths of it), their normals and places on its picture, its faces
struct Fish { places: Vec<[f32; 3]>, normals: Vec<[f32; 3]>, uvs: Vec<u16>, index: Vec<u16>, layer: u8 }

#[wasm_bindgen]
#[derive(Default)]
pub struct Catch { fish: Vec<Fish> }

/// a catch made: corners (m), normals (4 x i8), places on the picture (2 x u16), its shade and which picture (4 x u8; 255: none, its colour alone)
#[wasm_bindgen]
#[derive(Default)]
pub struct CatchMesh { places: Vec<f32>, normals: Vec<i8>, uvs: Vec<u16>, looks: Vec<u8>, index: Vec<u32> }
#[wasm_bindgen]
impl CatchMesh {
    pub fn places(&self) -> Vec<f32> { self.places.clone() }
    pub fn normals(&self) -> Vec<i8> { self.normals.clone() }
    pub fn uvs(&self) -> Vec<u16> { self.uvs.clone() }
    pub fn looks(&self) -> Vec<u8> { self.looks.clone() }
    pub fn indices(&self) -> Vec<u32> { self.index.clone() }
}

const LEVELS: usize = 3;
/// from how far (m) its second and third levels are drawn
const FAR: [f32; LEVELS - 1] = [7.0, 22.0];
/// the catch that is a table with the pans on it, and how high its top is (m)
const STAND: u32 = 6;
const TOP: f32 = 0.62;
/// the picture that is none
const PLAIN: u8 = 255;
/// the same of what is cloth: it does not shine (src/render/catch.ts)
const CLOTH: u8 = 254;

/// numbers in a row from a seed (0..1)
struct Rnd(u32);
impl Rnd {
    fn next(&mut self) -> f32 {
        self.0 = self.0.wrapping_add(0x9e3779b9);
        let mut x = self.0;
        x ^= x >> 16; x = x.wrapping_mul(0x7feb352d); x ^= x >> 15; x = x.wrapping_mul(0x846ca68b); x ^= x >> 16;
        (x & 0xffffff) as f32 / 16777216.0
    }
    fn span(&mut self, a: f32, b: f32) -> f32 { a + (b - a) * self.next() }
}

/// what the fish lie on: how high it is at x, z
#[derive(Clone, Copy)]
enum Hump {
    /// a pan of radius `r` and depth `deep` heaped `up` over its rim
    Pan { r: f32, deep: f32, up: f32 },
    /// on the ground, `a` by `b` (half its length and width), `up` high
    Heap { a: f32, b: f32, up: f32 },
    /// between a canoe's sides, whose bottom it takes the shape of underneath: higher at its sides than a heap
    Hold { a: f32, b: f32, up: f32 },
    /// a sheet on the ground
    Sheet,
}
impl Hump {
    fn at(&self, x: f32, z: f32) -> f32 {
        match *self {
            // (over the rim they lie on it and hang a little outside)
            Hump::Pan { r, deep, up } => {
                let q = (x * x + z * z).sqrt() / r;
                deep + 0.006 + if q < 1.0 { up * (1.0 - q * q) } else { -(q - 1.0) * r * 0.75 }
            }
            Hump::Heap { a, b, up } => { let q = ((x / a).powi(2) + (z / b).powi(2)).min(1.0); up * (1.0 - q) * (1.0 - q * 0.35) }
            Hump::Sheet => sheet_at(x, z) + 0.003,
            Hump::Hold { a, b, up } => { let (p, q) = ((x / a).abs().min(1.0), (z / b).abs().min(1.0)); up * (1.0 - p.powi(4)) * (1.0 - 0.45 * q.powi(3)) }
        }
    }
    /// the way out of it
    fn out(&self, x: f32, z: f32) -> [f32; 3] {
        const E: f32 = 0.004;
        unit([(self.at(x - E, z) - self.at(x + E, z)) / (2.0 * E), 1.0, (self.at(x, z - E) - self.at(x, z + E)) / (2.0 * E)])
    }
    /// how far a fish's middle may be, and how wide it is all told
    fn reach(&self) -> [f32; 2] { match *self { Hump::Pan { r, .. } => [r * 0.86, r * 0.86], Hump::Heap { a, b, .. } => [a * 0.97, b * 0.97], Hump::Hold { a, b, .. } => [a * 0.93, b * 0.8], Hump::Sheet => [0.0; 2] } }
}

/// how high the sheet lies, its folds with it
fn sheet_at(x: f32, z: f32) -> f32 { 0.016 + 0.006 * ((x * 5.1 + z * 2.0).sin() * (z * 6.3 - x).cos() + (x * 2.2).cos()) }

fn unit(v: [f32; 3]) -> [f32; 3] { let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt().max(1e-9); [v[0] / l, v[1] / l, v[2] / l] }

/// how one fish lies: its middle, the way its head points (cos, sin on the ground), which side is up, its length, its bend, how far off the hump
/// its middle and its tail are, its shade
struct Lie { x: f32, z: f32, way: [f32; 2], side: f32, long: f32, bend: f32, lift: f32, tilt: f32, shade: f32 }

impl CatchMesh {
    fn fish(&mut self, f: &Fish, on: &Hump, l: &Lie) {
        let first = (self.places.len() / 3) as u32;
        let ([tx, tz], s) = (l.way, l.side);
        // (its back, on the ground: up turned across the way it points; on its other side, the other way)
        let (bx, bz) = (s * tz, -s * tx);
        for (p, n) in f.places.iter().zip(&f.normals) {
            let (along, back, thick) = (p[0] * l.long, p[1] * l.long + l.bend * p[0] * p[0] * l.long, p[2] * l.long * s);
            let (x, z) = (l.x + tx * along + bx * back, l.z + tz * along + bz * back);
            let (o, up) = (on.out(x, z), on.at(x, z));
            // (never under what it lies on: its under side's fins lie flat on it)
            let off = (thick + l.lift + l.tilt * p[0]).max(0.001);
            self.places.extend([x + o[0] * off, up + o[1] * off, z + o[2] * off]);
            let (nx, ny, nz) = (n[0], n[1], n[2] * s);
            // (its own axes along the hump there)
            let drop = |v: [f32; 2]| { let k = v[0] * o[0] + v[1] * o[2]; unit([v[0] - o[0] * k, -o[1] * k, v[1] - o[2] * k]) };
            let (t, b) = (drop([tx, tz]), drop([bx, bz]));
            let m = unit([t[0] * nx + b[0] * ny + o[0] * nz, t[1] * nx + b[1] * ny + o[1] * nz, t[2] * nx + b[2] * ny + o[2] * nz]);
            self.normals.extend(m.map(|v| (v * 127.0) as i8)); self.normals.push(0);
            // (darker low down between the others)
            let k = l.shade * (0.62 + 0.38 * ((thick + l.lift) / (0.09 * l.long)).clamp(0.0, 1.0));
            let k = (k.min(1.0) * 255.0) as u8;
            self.looks.extend([k, k, k, f.layer]);
        }
        self.uvs.extend(&f.uvs);
        // (three's faces turn the same way whichever side is up: it is turned over, not mirrored)
        self.index.extend(f.index.iter().map(|i| first + *i as u32));
    }
    /// a plain corner
    fn corner(&mut self, p: [f32; 3], n: [f32; 3], c: [f32; 3]) -> u32 {
        self.places.extend(p); self.normals.extend(unit(n).map(|v| (v * 127.0) as i8)); self.normals.push(0);
        self.uvs.extend([0, 0]); self.looks.extend(c.map(|v| (v.clamp(0.0, 1.0) * 255.0) as u8)); self.looks.push(PLAIN);
        (self.places.len() / 3 - 1) as u32
    }
    /// a grid of corners `n` round (closed) by `m` out, the last given by the next round's first
    fn weave(&mut self, first: u32, round: u32, rings: u32, closed: bool) {
        for j in 0..rings - 1 { for i in 0..if closed { round } else { round - 1 } {
            let (a, b) = (first + j * round + i, first + j * round + (i + 1) % round);
            self.index.extend([a, a + round, b, b, a + round, b + round]);
        } }
    }
    /// the hump itself, a finger under the fish: patches of their flanks, turned any way, in the dark there
    fn hump(&mut self, on: &Hump, fine: u32, skins: &[(u8, [u16; 4])]) {
        let (round, rings, [a, b]) = (12 + 4 * fine, 3 + fine, match *on { Hump::Pan { r, .. } => [r * 0.985, r * 0.985], Hump::Heap { a, b, .. } | Hump::Hold { a, b, .. } => [a, b], Hump::Sheet => return });
        let mut r = Rnd(round * 7919);
        for j in 0..rings - 1 { for i in 0..round {
            let (layer, [u0, v0, u1, v1]) = skins[(r.next() * skins.len() as f32) as usize % skins.len()];
            let (turn, uv) = ((r.next() * 4.0) as usize, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
            let first = (self.places.len() / 3) as u32;
            let shade = (r.span(0.36, 0.5) * 255.0) as u8;
            for (k, (dj, di)) in [(0, 0), (1, 0), (1, 1), (0, 1)].into_iter().enumerate() {
                let (q, th) = ((j + dj) as f32 / (rings - 1) as f32, ((i + di) % round) as f32 / round as f32 * std::f32::consts::TAU);
                let (x, z) = (q * a * th.cos(), -q * b * th.sin());
                self.corner([x, (on.at(x, z) - 0.008).max(0.002), z], on.out(x, z), [0.0; 3]);
                let (n, m) = (self.uvs.len(), self.looks.len());
                self.uvs[n - 2..].copy_from_slice(&uv[(k + turn) % 4]);
                self.looks[m - 4..].copy_from_slice(&[shade, shade, shade, layer]);
            }
            self.index.extend([first, first + 1, first + 3]);
            self.index.extend([first + 3, first + 1, first + 2]);
        } }
    }
    /// an enamel pan: its outside, its rolled rim, a little of its inside
    fn pan(&mut self, r: f32, deep: f32, colour: [f32; 3], rim: [f32; 3], fine: u32) {
        // (radius, height, the way out: out and up)
        let way: &[([f32; 2], [f32; 2], bool)] = &[([0.0, 0.004], [0.0, -1.0], false), ([0.68, 0.004], [0.3, -1.0], false), ([0.74, 0.03], [1.0, -0.5], false), ([0.95, 0.94], [1.0, -0.2], false), ([1.0, 0.965], [0.6, -0.8], true), ([1.045, 0.985], [1.0, 0.0], true), ([1.02, 1.01], [0.2, 1.0], true),
            ([0.965, 0.99], [-0.8, 0.5], true), ([0.93, 0.86], [-1.0, 0.2], false)];
        let (round, first) = (14 + 10 * fine, (self.places.len() / 3) as u32);
        for (p, n, edge) in way { for i in 0..round {
            let th = i as f32 / round as f32 * std::f32::consts::TAU;
            let (c, s) = (th.cos(), -th.sin());
            let y = if p[1] < 0.02 { p[1] } else { p[1] * deep };
            self.corner([p[0] * r * c, y, p[0] * r * s], [n[0] * c, n[1], n[0] * s], if *edge { rim } else { colour });
        } }
        let from = self.index.len();
        self.weave(first, round, way.len() as u32, true);
        // (its rings run up its outside: the other way to the hump's)
        for t in self.index[from..].chunks_exact_mut(3) { t.swap(1, 2); }
    }
    /// a sheet on the ground, not quite flat
    fn sheet(&mut self, a: f32, b: f32, colour: [f32; 3], fine: u32) {
        let (n, m, first) = (7 + 9 * fine, 5 + 5 * fine, (self.places.len() / 3) as u32);
        for j in 0..m { for i in 0..n {
            let (x, z) = ((i as f32 / (n - 1) as f32 * 2.0 - 1.0) * a, (j as f32 / (m - 1) as f32 * 2.0 - 1.0) * b);
            // (its edge wanders, and lies on the sand)
            let (e, x1, z1) = ((x / a).abs().max((z / b).abs()), x + 0.03 * (z * 9.0).sin(), z + 0.03 * (x * 7.0).sin());
            let up = sheet_at;
            self.corner([x1, if e > 0.99 { 0.003 } else { up(x, z) }, z1], [up(x - 0.01, z) - up(x + 0.01, z), 0.02, up(x, z - 0.01) - up(x, z + 0.01)],
                // (sand trodden into it, more towards its edge, and its hem)
                { let s = (0.04 + 0.42 * e.powi(6) + 0.05 * (x * 7.3 + z * 4.1).sin() * (z * 11.0 - x * 3.0).cos()).clamp(0.0, 0.5); let (sand, f) = ([0.30, 0.23, 0.16], if e > 0.99 { 0.8 } else { 1.0 }); std::array::from_fn(|k| (colour[k] * (1.0 - s) + sand[k] * s) * f) });
        } }
        for w in self.looks[first as usize * 4..].iter_mut().skip(3).step_by(4) { *w = CLOTH; }
        self.weave(first, n, m, false);
    }
    /// a trestle table under a plastic cover that hangs over its edge: its half length and breadth, how high its top is
    fn table(&mut self, [a, b]: [f32; 2], top: f32, cover: [f32; 3], fine: u32) {
        let wood = [0.23, 0.17, 0.12];
        // (legs and a rail on each long side: boxes of the sides that show)
        for (x, z, h, y0, y1) in [(-a + 0.12, -b + 0.09, [0.03, 0.03], 0.0, top), (a - 0.12, -b + 0.09, [0.03, 0.03], 0.0, top), (-a + 0.12, b - 0.09, [0.03, 0.03], 0.0, top), (a - 0.12, b - 0.09, [0.03, 0.03], 0.0, top),
            (0.0, -b + 0.09, [a - 0.12, 0.015], 0.2, 0.27), (0.0, b - 0.09, [a - 0.12, 0.015], 0.2, 0.27)] {
            for (n, u) in [([1.0, 0.0], [0.0, -1.0]), ([-1.0, 0.0], [0.0, 1.0]), ([0.0, 1.0], [1.0, 0.0]), ([0.0, -1.0], [-1.0, 0.0])] {
                let at = |s: f32, y: f32| [x + n[0] * h[0] + u[0] * s * h[0], y, z + n[1] * h[1] + u[1] * s * h[1]];
                let (out, dark) = ([n[0], 0.0, n[1]], wood.map(|v| v * 0.55));
                let c = [self.corner(at(-1.0, y0), out, wood), self.corner(at(1.0, y0), out, wood), self.corner(at(1.0, y1), out, dark), self.corner(at(-1.0, y1), out, dark)];
                self.index.extend([c[0], c[1], c[2], c[0], c[2], c[3]]);
            }
            let up = [(-1.0, 1.0), (1.0, 1.0), (1.0, -1.0), (-1.0, -1.0)].map(|(i, j)| self.corner([x + i * h[0], y1, z + j * h[1]], [0.0, 1.0, 0.0], wood));
            self.index.extend([up[0], up[1], up[2], up[0], up[2], up[3]]);
        }
        // (the cover: its top from the middle out, its edge turned over, its hem hanging in folds)
        let (along, across) = (4 + 5 * fine, 2 + 2 * fine);
        let mut edge: Vec<([f32; 2], [f32; 2])> = Vec::new();
        for (n, p, q, out) in [(along, [-a, b], [a, b], [0.0, 1.0]), (across, [a, b], [a, -b], [1.0, 0.0]), (along, [a, -b], [-a, -b], [0.0, -1.0]), (across, [-a, -b], [-a, b], [-1.0, 0.0])] {
            for i in 0..n { let t = i as f32 / n as f32; edge.push(([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], if i == 0 { let k = [p[0].signum(), p[1].signum()]; [k[0] * 0.7071, k[1] * 0.7071] } else { out })); }
        }
        let round = edge.len() as u32;
        let middle = self.corner([0.0, top + 0.006, 0.0], [0.0, 1.0, 0.0], cover);
        let first = middle + 1;
        for (out, y, up, deep) in [(0.0, 0.006, 1.0, 1.0), (0.007, 0.0, 0.5, 1.0), (0.012, -0.08, 0.05, 0.86), (0.02, -0.17, 0.0, 0.7)] {
            for (i, (p, n)) in edge.iter().enumerate() {
                // (folds: more of them further down, none at the top)
                let hang = (-y / 0.17f32).max(0.0);
                let (w, fold) = ((i as f32 * 2.1).sin() * 0.6 + (i as f32 * 0.9 + 1.0).sin() * 0.4, 0.018 * hang);
                let o = out + fold * w;
                let side = [-n[1], n[0]];
                let lean = (i as f32 * 2.1).cos() * 0.5 * hang;
                let c = cover.map(|v| v * deep * (1.0 + 0.10 * w * hang));
                self.corner([p[0] + n[0] * o, top + y - 0.012 * hang * w, p[1] + n[1] * o], [n[0] * (1.0 - up) + side[0] * lean, up + 0.02, n[1] * (1.0 - up) + side[1] * lean], c);
            }
        }
        for i in 0..round { self.index.extend([middle, first + i, first + (i + 1) % round]); }
        self.weave(first, round, 4, true);
    }
}

/// which fish a catch is of and how long they are (m), how high a fish is to its length; as many of each as `share`
struct Of { fish: usize, long: [f32; 2], tall: f32, share: f32 }

impl Fish {
    /// a piece of its flank on its picture (u, v from and to), behind the gills and clear of the fins
    fn flank(&self) -> (u8, [u16; 4]) {
        let mut b = [u16::MAX, u16::MAX, 0, 0];
        for (p, uv) in self.places.iter().zip(self.uvs.chunks_exact(2)) {
            if p[2] > 0.0 && (-0.12..0.18).contains(&p[0]) && p[1].abs() < 0.05 { b = [b[0].min(uv[0]), b[1].min(uv[1]), b[2].max(uv[0]), b[3].max(uv[1])]; }
        }
        // (too few corners there: the middle of the picture's)
        if b[2] <= b[0] || b[3] <= b[1] { b = [28000, 30000, 38000, 36000]; }
        (self.layer, b)
    }
}

#[wasm_bindgen]
impl Catch {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Catch { Catch::default() }
    pub fn far() -> Vec<f32> { FAR.to_vec() }
    /// a kind of fish at a level of the pack's, one after the other: for each kind its nearer and its farther level (src/render/catch.ts KINDS)
    pub fn fish(&mut self, layer: u8, places: &[i16], normals: &[i8], uvs: &[u16], index: &[u16]) {
        // (the pack's index runs over all the kinds' corners: only this kind's are kept)
        let (lo, hi) = index.iter().fold((u16::MAX, 0), |(a, b), i| (a.min(*i), b.max(*i)));
        let of = |v: &[f32]| [v[0], v[1], v[2]];
        self.fish.push(Fish {
            places: places[lo as usize * 4..(hi as usize + 1) * 4].chunks_exact(4).map(|p| of(&[p[0] as f32 / 16383.5, p[1] as f32 / 16383.5, p[2] as f32 / 16383.5])).collect(),
            normals: normals[lo as usize * 4..(hi as usize + 1) * 4].chunks_exact(4).map(|p| of(&[p[0] as f32 / 127.0, p[1] as f32 / 127.0, p[2] as f32 / 127.0])).collect(),
            uvs: uvs[lo as usize * 2..(hi as usize + 1) * 2].to_vec(), index: index.iter().map(|i| i - lo).collect(), layer,
        });
    }

    /// catch `which` (src/render/catch.ts CATCHES) at a level, near to far
    pub fn make(&self, which: u32, level: usize) -> CatchMesh {
        let mut m = CatchMesh::default();
        let fine = [2, 1, 0][level.min(2)];
        let of = |fish, a, b, tall, share| Of { fish, long: [a, b], tall, share };
        let (white, blue, tin, green) = ([0.80, 0.81, 0.78], [0.05, 0.12, 0.32], [0.52, 0.54, 0.55], [0.06, 0.24, 0.14]);
        let pan = |m: &mut CatchMesh, seed, colour, rim, of: &[Of]| { let p = Hump::Pan { r: 0.33, deep: 0.15, up: 0.1 }; m.pan(0.33, 0.15, colour, rim, fine); m.hump(&p, fine, &self.skins(of)); self.lay(m, &p, of, seed, level, 0.0); };
        match which {
            0 => pan(&mut m, 11, white, blue, &[of(0, 0.18, 0.24, 0.24, 1.0)]),
            1 => pan(&mut m, 23, tin, tin, &[of(1, 0.2, 0.3, 0.42, 0.32), of(2, 0.2, 0.28, 0.36, 0.3), of(3, 0.26, 0.36, 0.3, 0.38)]),
            2 => pan(&mut m, 37, white, green, &[of(4, 0.24, 0.32, 0.24, 1.0)]),
            3 => { let (h, f) = (Hump::Heap { a: 0.8, b: 0.6, up: 0.23 }, [of(0, 0.22, 0.29, 0.24, 0.7), of(5, 0.22, 0.3, 0.34, 0.3)]); m.hump(&h, fine + 2, &self.skins(&f)); self.lay(&mut m, &h, &f, 41, level, 0.0); }
            4 => { let (h, f) = (Hump::Hold { a: 1.0, b: 0.4, up: 0.26 }, [of(0, 0.22, 0.29, 0.24, 0.6), of(4, 0.26, 0.34, 0.24, 0.4)]); m.hump(&h, fine + 2, &self.skins(&f)); self.lay(&mut m, &h, &f, 53, level, 0.6);
                // (in the 14 m canoe's own axes, on her planks under her foremost thwart, ahead of her net (craft.rs FITS: it runs from -2.1 aft): it is placed where she is, and lies as she
                // lies: src/render/assetGeo.ts HOLD. Her planks are 4 cm thick there: craft.rs IN_Y)
                let (x, y) = (-3.35, MIDDLE.section(0.5 - 3.35 / 14.0, std::f64::consts::FRAC_PI_2)[1] as f32 + 0.04);
                for p in m.places.chunks_exact_mut(3) { p[0] += x; p[1] += y; } }
            // (a fishmonger's table by the road: the three pans on it, each the pan it is by itself)
            STAND => {
                m.table([1.08, 0.39], TOP, blue.map(|v| v * 1.5), fine);
                for (which, x, z, turn) in [(0, -0.71, 0.02, 0.9f32), (1, 0.01, -0.02, 2.2), (2, 0.72, 0.01, 4.1)] {
                    let (p, first, (s, c)) = (self.make(which, level), (m.places.len() / 3) as u32, turn.sin_cos());
                    for v in p.places.chunks_exact(3) { m.places.extend([x + v[0] * c + v[2] * s, TOP + 0.006 + v[1], z - v[0] * s + v[2] * c]); }
                    for v in p.normals.chunks_exact(4) { let (i, k) = (v[0] as f32, v[2] as f32); m.normals.extend([(i * c + k * s) as i8, v[1], (k * c - i * s) as i8, 0]); }
                    m.uvs.extend(&p.uvs); m.looks.extend(&p.looks); m.index.extend(p.index.iter().map(|i| first + i));
                }
            }
            _ => {
                m.sheet(1.5, 0.85, blue, fine);
                // (kind, length, where its middle is along the sheet, how far across)
                let row: [(usize, f32, f32); 8] = [(6, 0.95, -1.18), (8, 0.8, -0.8), (6, 0.88, -0.45), (7, 1.05, -0.12), (9, 0.72, 0.17), (10, 0.92, 0.55), (7, 0.9, 0.86), (8, 0.7, 1.16)];
                let mut r = Rnd(67);
                for (k, (kind, long, x)) in row.iter().enumerate() {
                    let th = std::f32::consts::FRAC_PI_2 + r.span(-0.12, 0.12);
                    let f = &self.fish[kind * 2 + (level > 0) as usize];
                    // (its middle as high as its body is thick: what is under that lies pressed on the sheet)
                    let mut z: Vec<f32> = f.places.iter().map(|p| p[2].abs()).collect();
                    z.sort_by(f32::total_cmp);
                    let thick = z[z.len() * 7 / 10];
                    m.fish(f, &Hump::Sheet, &Lie { x: *x, z: r.span(-0.06, 0.06), way: [th.cos(), th.sin()], side: if k % 5 == 3 { -1.0 } else { 1.0 }, long: *long, bend: r.span(-0.08, 0.08), lift: thick * long, tilt: 0.0, shade: 1.0 });
                }
            }
        }
        m
    }
}

impl Catch {
    fn skins(&self, of: &[Of]) -> Vec<(u8, [u16; 4])> { of.iter().map(|o| self.fish[o.fish * 2].flank()).collect() }
    /// a heap's fish: spread over it as evenly as seeds in a sunflower's head, each lying any way (`along`: how far they are turned to lie along it), over and
    /// under one another by turns
    fn lay(&self, m: &mut CatchMesh, on: &Hump, of: &[Of], seed: u32, level: usize, along: f32) {
        let [a, b] = on.reach();
        let foot: f32 = of.iter().map(|o| o.share * ((o.long[0] + o.long[1]) / 2.0).powi(2) * o.tall).sum();
        // (as many as cover it nearly twice over; far off fewer, and larger for it)
        let (cover, large) = ([1.8, 1.3, 0.6][level], [1.0, 1.1, 1.45][level]);
        let n = (std::f32::consts::PI * a * b * 1.12 * cover / foot) as usize;
        let mut r = Rnd(seed.wrapping_mul(0x9e3779b1));
        for k in 0..n {
            let (q, th) = (((k as f32 + 0.5) / n as f32).sqrt(), k as f32 * 2.399963 + r.span(-0.2, 0.2));
            let mut pick = r.next();
            let o = of.iter().find(|o| { pick -= o.share; pick < 0.0 }).unwrap_or(&of[of.len() - 1]);
            let long = r.span(o.long[0], o.long[1]) * large;
            let mut way = r.next() * std::f32::consts::TAU;
            // (turned to lie along it)
            if along > 0.0 { way = (way.sin() * (1.0 - along)).atan2(way.cos()); }
            // (those at a pan's edge point across it more than along: they would stand off the rim)
            let up = r.next();
            m.fish(&self.fish[o.fish * 2 + (level > 0) as usize], on, &Lie { x: q * a * th.cos(), z: q * b * th.sin(), way: [way.cos(), way.sin()], side: if r.next() < 0.5 { 1.0 } else { -1.0 }, long,
                bend: r.span(-0.35, 0.35), lift: long * (0.012 + 0.085 * up), tilt: long * r.span(-0.07, 0.07), shade: 0.8 + 0.2 * r.next() });
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// every face of the stand's table looks out the way its corners say (the material turns the light on a face seen from behind), stands on the ground and
    /// carries its cover at the pans' height
    #[test]
    fn table_faces_out() {
        for fine in 0..3 {
            let mut m = CatchMesh::default();
            m.table([1.08, 0.39], TOP, [0.1, 0.2, 0.5], fine);
            let at = |i: u32| { let i = i as usize; ([m.places[i * 3], m.places[i * 3 + 1], m.places[i * 3 + 2]], [m.normals[i * 4] as f32, m.normals[i * 4 + 1] as f32, m.normals[i * 4 + 2] as f32]) };
            for t in m.index.chunks_exact(3) {
                let [(a, n0), (b, n1), (c, n2)] = [at(t[0]), at(t[1]), at(t[2])];
                let (u, v) = ([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
                let f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
                let d: f32 = (0..3).map(|k| f[k] * (n0[k] + n1[k] + n2[k])).sum();
                assert!(d > 0.0, "a face looks in: {a:?} {b:?} {c:?} at {fine}");
            }
            let y: Vec<f32> = m.places.chunks_exact(3).map(|p| p[1]).collect();
            assert_eq!(y.iter().cloned().fold(f32::MAX, f32::min), 0.0);
            assert!((y.iter().cloned().fold(0.0, f32::max) - TOP - 0.006).abs() < 1e-5);
            assert!(m.index.len() / 3 < [220, 320, 420][fine as usize], "{} triangles", m.index.len() / 3);
        }
    }
}
