//! The rocks of the sea bed (src/render/seaLife): the loose rock, the outcrop, the ledge and the pile of boulders, each at three levels of
//! detail. Made once a session in the place worker, in steps (`Rock`), for src/render/seaLife/models.ts seaModels, and with them the grid of a
//! rock's top (`tops`), on which its plants stand. (The rock shelves at the water's edge are rock.rs.)
//!
//! They were TypeScript until 23 Dec 2026: spheres pushed in and out by sines, smooth lumps from two metres off, and their feet were wrong. What
//! reached below the sand was folded back up by a sign fault, so the loose rock ended in a flat rim of long thin points, hollow under it; and
//! since a rock is set down by the bed's height at its middle, that rim lay bare wherever the bed slopes. Now the walls go on straight down from
//! where they meet the sand to 0.15 of the rock's length, below a bed that falls away by 15 degrees, and are open at the bottom. No sand is
//! heaped round the foot: an instance does not say how its bed slopes, so what was modelled there stood in the air on one side.
//!
//! A rock is a field, about how far out of it a place is (`Stone::at`): a mass of a few lumps cut by planes. The outcrop's and the ledge's is
//! broken up along their beds and two sets of joints into blocks (`broken`), each broken off at its own face; over it go cracks, small broken
//! faces, and on its worn top round edges, lumps with sharp valleys between them, and pools. Its surface is followed through a grid (`Flood`),
//! brought down to the level's triangles by the edges that change it least (`Less`), put back on the planes of the shape so that it breaks in
//! sharp edges (`settle`) with the triangles' sides along them (`along`), and lit by the shape's own slope, a vertex parted in two where it
//! breaks (`dress`). The middle and the far level are the same shape through coarser grids: the outline stays.
//!
//! The model: a unit long (its instance sizes and stretches it), y up, 0 where src/gen/place/seaLayout.ts sets it down, a little under the
//! sand. Arithmetic alone, none of the system's maths, so it is the same to the bit in the tests and in wasm.
use std::cmp::Ordering;
use std::collections::BinaryHeap;

type V = [f32; 3];
#[inline] fn add(a: V, b: V) -> V { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
#[inline] fn sub(a: V, b: V) -> V { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
#[inline] fn by(a: V, k: f32) -> V { [a[0] * k, a[1] * k, a[2] * k] }
#[inline] fn dot(a: V, b: V) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
#[inline] fn cross(a: V, b: V) -> V { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
#[inline] fn long(a: V) -> f32 { dot(a, a).sqrt() }
#[inline] fn unit(a: V) -> V { by(a, 1.0 / long(a).max(1e-20)) }
#[inline] fn mix(a: f32, b: f32, t: f32) -> f32 { a + (b - a) * t }
#[inline] fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }
/// the larger of two, the corner between them worn off over `k`
#[inline] fn smax(a: f32, b: f32, k: f32) -> f32 { let h = (k - (a - b).abs()).max(0.0); a.max(b) + h * h * 0.25 / k.max(1e-6) }
/// the sine and the cosine of an angle, by arithmetic alone: the system's own differ in their last bits from one system to the next, and the rocks
/// are to be the same here, in the tests and in wasm
fn sincos(a: f32) -> (f32, f32) {
    use std::f64::consts::FRAC_PI_2;
    let k = (a as f64 / FRAC_PI_2).round();
    let x = a as f64 - k * FRAC_PI_2;
    let y = x * x;
    let s = x * (1.0 - y / 6.0 * (1.0 - y / 20.0 * (1.0 - y / 42.0 * (1.0 - y / 72.0 * (1.0 - y / 110.0)))));
    let c = 1.0 - y / 2.0 * (1.0 - y / 12.0 * (1.0 - y / 30.0 * (1.0 - y / 56.0 * (1.0 - y / 90.0 * (1.0 - y / 132.0)))));
    let (s, c) = match k as i32 & 3 { 0 => (s, c), 1 => (c, -s), 2 => (-s, -c), _ => (-c, s) };
    (s as f32, c as f32)
}
/// core/hash.ts hash32
#[inline] fn hash(mut x: u32) -> u32 { x ^= x >> 16; x = x.wrapping_mul(0x7feb352d); x ^= x >> 15; x = x.wrapping_mul(0x846ca68b); x ^ (x >> 16) }
/// a number 0..1 for a place in a list, and one -1..1
#[inline] fn draw(seed: u32, k: u32) -> f32 { hash(seed.wrapping_mul(0x9e3779b1) ^ k.wrapping_mul(0x85ebca6b).wrapping_add(0x2f0b4c47)) as f32 / 4294967296.0 }
#[inline] fn spread(seed: u32, k: u32) -> f32 { draw(seed, k) * 2.0 - 1.0 }

/// the corners round a place in a noise: each one's hash, its share, and the place seen from it
#[inline] fn corners(p: V, seed: u32, mut f: impl FnMut(u32, f32, V)) {
    let o = [p[0].floor(), p[1].floor(), p[2].floor()];
    let (i, j, k) = ((o[0] as i32 as u32).wrapping_mul(0x27d4eb2d), (o[1] as i32 as u32).wrapping_mul(0x165667b1), (o[2] as i32 as u32).wrapping_mul(0x9e3779b1));
    let t = sub(p, o);
    let s = t.map(|t| t * t * t * (t * (t * 6.0 - 15.0) + 10.0));
    let seed = seed.wrapping_mul(0x2c1b3c6d);
    for c in 0..8u32 {
        let (a, b, d) = (c & 1, c >> 1 & 1, c >> 2);
        let h = hash(i.wrapping_add(a.wrapping_mul(0x27d4eb2d)) ^ j.wrapping_add(b.wrapping_mul(0x165667b1)) ^ k.wrapping_add(d.wrapping_mul(0x9e3779b1)) ^ seed);
        let w = (if a == 1 { s[0] } else { 1.0 - s[0] }) * (if b == 1 { s[1] } else { 1.0 - s[1] }) * (if d == 1 { s[2] } else { 1.0 - s[2] });
        f(h, w, [t[0] - a as f32, t[1] - b as f32, t[2] - d as f32]);
    }
}
#[inline] fn slope(h: u32, t: V) -> f32 { ((h & 255) as f32 - 127.5) * t[0] + ((h >> 8 & 255) as f32 - 127.5) * t[1] + ((h >> 16 & 255) as f32 - 127.5) * t[2] }
/// a smooth noise of a place, about -1..1, its lumps about one across
fn noise(p: V, seed: u32) -> f32 { let mut o = 0.0; corners(p, seed, |h, w, t| o += w * slope(h, t)); o * (1.0 / 95.0) }
/// three of them at once
fn noise3(p: V, seed: u32) -> V { let mut o = [0.0; 3]; corners(p, seed, |h, w, t| { o[0] += w * slope(h, t); o[1] += w * slope(h.wrapping_mul(0x9e3779b1) >> 8, t); o[2] += w * slope(h.wrapping_mul(0x85ebca6b) >> 7, t); }); by(o, 1.0 / 95.0) }

// ------------------------------------------------------------------ the shapes

/// where a stone is parted one way: its beds, or one set of its joints, lowest first
struct Cuts(Vec<f32>);
/// a place among them: its slab, the slab over the nearest parting, how far off that parting is
#[derive(Clone, Copy)]
struct Slab { k: i32, other: i32, near: f32 }
impl Cuts {
    /// partings from `a` to `b`, about `gap` apart, each moved by up to `loose` of half of that (two that come close are one)
    fn new(a: f32, b: f32, gap: f32, loose: f32, seed: u32) -> Cuts {
        let n = ((b - a) / gap).round().max(1.0) as u32;
        let mut c: Vec<f32> = (0..=n).map(|k| a + (b - a) * (k as f32 + loose * 0.5 * spread(seed, k)) / n as f32).collect();
        c.sort_by(f32::total_cmp);
        c.dedup_by(|x, y| *x - *y < gap * 0.35);
        Cuts(c)
    }
    #[inline]
    fn find(&self, x: f32) -> Slab {
        let (c, mut k) = (&self.0, 0);
        while k < c.len() && x >= c[k] { k += 1; }
        let lo = if k > 0 { x - c[k - 1] } else { f32::MAX };
        let hi = if k < c.len() { c[k] - x } else { f32::MAX };
        if lo < hi { Slab { k: k as i32, other: k as i32 - 1, near: lo } } else { Slab { k: k as i32, other: k as i32 + 1, near: hi } }
    }
    /// a place in slab `k`, `w` of the way across it
    fn inside(&self, k: usize, w: f32) -> f32 { let c = &self.0; let (a, b) = (if k == 0 { c[0] - 0.4 } else { c[k - 1] }, if k >= c.len() { c[c.len() - 1] + 0.4 } else { c[k] }); mix(a, b, w) }
}

/// a lump of a stone: its middle, its half lengths, and how round a box it is (0: no box, an ellipsoid)
struct Lump { at: V, half: V, round: f32 }
impl Lump {
    /// how far out of it a place is, and which way is out
    #[inline]
    fn at(&self, p: V) -> (f32, V) {
        let q = sub(p, self.at);
        if self.round > 0.0 {
            let r = self.round;
            let e = [q[0].abs() - self.half[0] + r, q[1].abs() - self.half[1] + r, q[2].abs() - self.half[2] + r];
            let o = e.map(|e| e.max(0.0));
            let l = long(o);
            if l > 1e-6 { return (l - r, [o[0].copysign(q[0]) / l, o[1].copysign(q[1]) / l, o[2].copysign(q[2]) / l]); }
            let k = if e[0] > e[1] && e[0] > e[2] { 0 } else if e[1] > e[2] { 1 } else { 2 };
            let mut n = [0.0; 3];
            n[k] = 1f32.copysign(q[k]);
            return (e[k] - r, n);
        }
        let a = [q[0] / self.half[0], q[1] / self.half[1], q[2] / self.half[2]];
        let g = [a[0] / self.half[0], a[1] / self.half[1], a[2] / self.half[2]];
        let (k0, k1) = (long(a), long(g).max(1e-6));
        (k0 * (k0 - 1.0) / k1, by(g, 1.0 / k1))
    }
}

/// what breaking and wear have done to a stone, in shares of its size
#[derive(Clone, Copy)]
struct Look {
    /// its planes are not ruled: how far they wander
    warp: f32,
    /// a bed is broken off upright, block by block, about at the stone's mass and up to `proud` out of it or into it, each face turned by up
    /// to `tilt`; nothing is broken off deeper than `gone`; half how wide its open joints are
    proud: f32, tilt: f32, gone: f32, gap: f32, sit: f32,
    /// how far its edges are worn off, more where it is worn: from `worn` up
    edge: f32, worn: f32,
    /// its cracks: how deep, half how wide
    crack: f32, wide: f32,
    /// its skin: small broken faces, how high and how many over its size; worn lumps with sharp valleys, the same; pools in its top, the same
    chip: f32, chips: f32, rough: f32, skin: f32, fine: f32, pit: f32, pits: f32,
    /// how far the sea has cut in under it at the sand, at what height and over how much
    under: f32, notch: [f32; 2],
}

/// one block of a stone, as its bed lies: its middle, its half lengths (none: it is gone), and the faces it is broken off at: the way
/// out of each and how far from its middle
#[derive(Clone, Copy)]
struct Block { at: V, half: V, cut: [(V, f32); 4] }
const NO_CUT: (V, f32) = ([0.0; 3], 9.0);
const GONE: Block = Block { at: [0.0; 3], half: [0.0; 3], cut: [NO_CUT; 4] };

struct Stone {
    /// its middle and size in the model, its ball (in its size: nothing of it further out), how it lies
    at: V, size: f32, ball: f32, turn: [V; 3],
    lumps: Vec<Lump>, soft: f32,
    /// broken faces: the way out, how far out, how round the edge
    faces: Vec<(V, f32, f32)>,
    /// the ways of its two sets of joints (0 and 2) and across its beds (1), and where they part it (no beds: it is one block)
    frame: [V; 3], cuts: [Cuts; 3],
    /// how far each bed stands out of the others, hard ones out and soft ones in; cracks that keep to no joint: the way over each, and where
    hard: Vec<f32>, cracks: Vec<(V, f32)>,
    blocks: Vec<Block>, lay: Vec<[f32; 4]>,
    /// under this its walls go straight down into the sand
    sink: f32,
    look: Look, seed: u32,
}
#[inline] fn turned(m: &[V; 3], p: V) -> V { [dot(m[0], p), dot(m[1], p), dot(m[2], p)] }
/// a wave of straight flanks, -1..1
#[inline] fn saw(x: f32) -> f32 { (x - x.floor() - 0.5).abs() * 4.0 - 1.0 }
/// a valley of straight flanks and a sharp bottom, 1 in it and 0 from `w` away
#[inline] fn valley(x: f32, w: f32) -> f32 { (1.0 - x.abs() / w).max(0.0) }

impl Stone {
    /// its mass before it was broken: how far out a place is, and which way is out
    #[inline]
    fn mass(&self, e: V, wear: f32) -> (f32, V) {
        let (mut d, mut g) = self.lumps[0].at(e);
        for o in &self.lumps[1..] {
            let (x, n) = o.at(e);
            let h = (0.5 + 0.5 * (x - d) / self.soft).clamp(0.0, 1.0);
            d = mix(x, d, h) - self.soft * h * (1.0 - h);
            g = [mix(n[0], g[0], h), mix(n[1], g[1], h), mix(n[2], g[2], h)];
        }
        for (w, c, round) in &self.faces {
            let t = dot(e, *w) - c;
            if t > d { g = *w; }
            d = smax(d, t, *round * (1.0 + 3.0 * wear));
        }
        (d, g)
    }
    /// a place along the frame as a bed has it: a bed's joints are its own, turned a little and not in line with those over it (in line they
    /// were a built wall's)
    #[inline]
    fn bed(&self, b: i32, q: V) -> V { let l = &self.lay[(b.max(0) as usize).min(self.lay.len() - 1)]; [l[0] * q[0] + l[1] * q[2] + l[2], q[1], l[0] * q[2] - l[1] * q[0] + l[3]] }
    /// how far out of the block over there a place (as its bed has it) is, if it is less than `d`: `d` if not
    #[inline]
    fn block(&self, c: [i32; 3], q: V, round: f32, d: f32) -> f32 {
        let n = [self.cuts[0].0.len() as i32, self.cuts[1].0.len() as i32, self.cuts[2].0.len() as i32];
        if c[0] < 0 || c[2] < 0 || c[0] > n[0] || c[1] > n[1] || c[2] > n[2] { return d; }
        let b = &self.blocks[((c[0] * (n[1] + 1) + c[1].max(0)) * (n[2] + 1) + c[2]) as usize];
        if b.half[0] <= 0.0 { return d; }
        let (q, r) = (sub(q, b.at), round.min(b.half[1] * 0.8));
        let e = [q[0].abs() - b.half[0] + r, q[1].abs() - b.half[1] + r, q[2].abs() - b.half[2] + r];
        let mut x = long(e.map(|e| e.max(0.0))) + e[0].max(e[1]).max(e[2]).min(0.0) - r;
        // (what is broken off it only takes it further away)
        for (n, c) in &b.cut { if x >= d { return d; } if *c < 9.0 { x = smax(x, dot(*n, q) - c, r * 1.6); } }
        x.min(d)
    }
    /// broken up into its blocks: there where its mass is, more or less; none in the air or alone, no hole one block wide, and under the sand
    /// what stands on it
    fn broken(mut self) -> Stone {
        let n = [self.cuts[0].0.len() + 1, self.cuts[1].0.len() + 1, self.cuts[2].0.len() + 1];
        let sink = (self.sink - self.at[1]) / self.size;
        let sky = [self.turn[0][1], self.turn[1][1], self.turn[2][1]];
        let (l, f) = (self.look, self.frame);
        let mut all = vec![GONE; n[0] * n[1] * n[2]];
        let id = |u: usize, b: usize, v: usize| (u * n[1] + b) * n[2] + v;
        let place = |x: f32, y: f32, z: f32| add(add(by(f[0], x), by(f[1], y)), by(f[2], z));
        // (the lowest bed that stands clear of the sand: those under it are what it stands on)
        let mut low = 1;
        while low + 2 < n[1] && dot(place(0.0, self.cuts[1].inside(low, 0.5), 0.0), sky) < sink + 0.02 / self.size { low += 1; }
        self.lay = (0..n[1]).map(|b| { let k = b.max(low) as u32; let (s, c) = sincos(0.17 * spread(self.seed ^ 15, k)); [c, s, 0.09 * spread(self.seed ^ 11, k), 0.09 * spread(self.seed ^ 12, k)] }).collect();
        for b in (low..n[1] - 1).chain((0..low).rev()) {
            let (y0, y1) = (self.cuts[1].inside(b, 0.0), self.cuts[1].inside(b, 1.0));
            if b < low {
                // (the same blocks, on down: no parting between what stands on the sand and what is under it)
                for u in 0..n[0] { for v in 0..n[2] { all[id(u, b, v)] = all[id(u, b + 1, v)]; } }
                continue;
            }
            let y = self.lay[b];
            let hard = self.hard.get(b).copied().unwrap_or(0.0);
            // (its middle as its bed lies, how far out of the mass that is, and the way out there, as its bed lies)
            let mid = |u: usize, v: usize| {
                let m = [self.cuts[0].inside(u, 0.5), (y0 + y1) * 0.5, self.cuts[2].inside(v, 0.5)];
                let (a, c) = (m[0] - y[2], m[2] - y[3]);
                let p = place(y[0] * a - y[1] * c, m[1], y[1] * a + y[0] * c);
                let h = dot(p, sky);
                let (d, g) = self.mass(if h < sink { add(p, by(sky, (sink - h) * 0.88)) } else { p }, 0.0);
                let g = turned(&f, unit(g));
                (m, d, [y[0] * g[0] + y[1] * g[2], g[1], y[0] * g[2] - y[1] * g[0]])
            };
            let mut want = vec![false; n[0] * n[2]];
            for u in 1..n[0] - 1 { for v in 1..n[2] - 1 {
                let (_, d, g) = mid(u, v);
                want[u * n[2] + v] = d < hard.max(0.0) + l.proud * spread(self.seed ^ 13, id(u, b, v) as u32) - 0.3 * (y1 - y0) * g[1].max(0.0);
            } }
            let on = |w: &[bool], u: i32, v: i32| u >= 0 && v >= 0 && (u as usize) < n[0] && (v as usize) < n[2] && w[u as usize * n[2] + v as usize];
            let round = |w: &[bool], u: i32, v: i32| [(1, 0), (-1, 0), (0, 1), (0, -1)].iter().filter(|o| on(w, u + o.0, v + o.1)).count();
            let mut shut = want.clone();
            for u in 1..n[0] as i32 - 1 { for v in 1..n[2] as i32 - 1 {
                let r = round(&want, u, v);
                if r >= 3 { shut[u as usize * n[2] + v as usize] = true; } else if r == 0 { shut[u as usize * n[2] + v as usize] = false; }
            } }
            for u in 1..n[0] - 1 { for v in 1..n[2] - 1 {
                let k = id(u, b, v);
                // (and only on one that lies under it)
                if !shut[u * n[2] + v] || !(b == low || all[id(u, b - 1, v)].half[0] > 0.0) { continue; }
                let (at, d, g) = mid(u, v);
                let w = |j: u32| spread(self.seed ^ 14 ^ j << 8, k as u32);
                let open = |j: u32| l.gap * smooth(-0.2, 0.9, w(j));
                let half = [(self.cuts[0].inside(u, 1.0) - self.cuts[0].inside(u, 0.0)) * 0.5 - open(5), (y1 - y0) * 0.5 - 0.3 * open(6), (self.cuts[2].inside(v, 1.0) - self.cuts[2].inside(v, 0.0)) * 0.5 - open(7)];
                let mut o = Block { at, half, cut: [NO_CUT; 4] };
                let side = (g[0] * g[0] + g[2] * g[2]).sqrt();
                let reach = |n: V| n[0].abs() * half[0] + n[1].abs() * half[1] + n[2].abs() * half[2];
                if side > 0.25 {
                    // (the way out there, level, turned by an angle)
                    let way = |a: f32| { let (s, c) = sincos(a); [(g[0] * c - g[2] * s) / side, (g[0] * s + g[2] * c) / side] };
                    let a = l.tilt * w(1);
                    let face = way(a);
                    // (upright, or leaning a little: a face lying back would leave the bed's end a feather)
                    let lean = if b == low { 0.0 } else { l.tilt * 0.8 * w(2) };
                    let n = unit([face[0], lean, face[1]]);
                    let c = ((hard + l.proud * (0.4 + 0.6 * w(0)) - d) / side.max(0.5)).max(0.4 * half[0].min(half[2]));
                    if c < reach(n) { o.cut[0] = (n, c); }
                    let c = c.min(reach(n));
                    if c < reach(n) * 1.01 + 0.04 && d > -0.16 {
                        // (its corners are off, and here and there its upper edge)
                        for (j, s) in [(1usize, 1.0f32), (2, -1.0)] {
                            let k = way(a + s * (0.75 + 0.35 * w(10 + j as u32)));
                            let n = [k[0], 0.1 * w(12 + j as u32) * (b != low) as u32 as f32, k[1]];
                            let r = reach(n);
                            o.cut[j] = (n, (r * (0.80 + 0.14 * w(14 + j as u32))).min(c * 1.35));
                        }
                        if w(20) > -0.1 { let (s, t) = sincos(0.75 + 0.3 * w(21)); let n = [face[0] * t, s, face[1] * t]; o.cut[3] = (n, c * t + half[1] * s - 0.03 * (1.0 + 0.6 * w(22)) * (half[1] / 0.04).min(1.0)); }
                    }
                }
                // (one that stands on the sand goes on down into it: its faces stay where they are)
                if b == low {
                    let deep = self.cuts[1].0[0] - 0.4;
                    o.half[1] = (y1 - deep) * 0.5;
                    o.at[1] = (y1 + deep) * 0.5;
                    for (n, c) in o.cut.iter_mut() { *c += n[1] * (at[1] - o.at[1]); }
                }
                all[k] = o;
            } }
        }
        // (an upper edge is broken off only where nothing lies on it: under a block it was a mouth, beside one a horn)
        for u in 0..n[0] { for b in low..n[1] - 1 { for v in 0..n[2] {
            let o = all[id(u, b, v)];
            if o.cut[3].1 > 8.0 { continue; }
            let y = self.lay[b];
            let (a, c) = (o.at[0] + o.cut[0].0[0] * o.half[0] * 0.5 - y[2], o.at[2] + o.cut[0].0[2] * o.half[2] * 0.5 - y[3]);
            let q = self.bed(b as i32 + 1, [y[0] * a - y[1] * c, 0.0, y[1] * a + y[0] * c]);
            let (f, g) = (self.cuts[0].find(q[0]), self.cuts[2].find(q[2]));
            let on = [(f.k, g.k), (f.other, g.k), (f.k, g.other), (f.other, g.other)].iter().any(|(f, g)| *f >= 0 && *g >= 0 && (*f as usize) < n[0] && (*g as usize) < n[2] && all[id(*f as usize, b + 1, *g as usize)].half[0] > 0.0);
            if on { for b in if b == low { 0..=low } else { b..=b } { all[id(u, b, v)].cut[3] = NO_CUT; } }
        } } }
        self.blocks = all;
        self
    }
    /// about how far out of the stone a place is (less than 0: in it)
    fn at(&self, p: V) -> f32 {
        let (l, s) = (&self.look, self.seed);
        let mut r = by(sub(p, self.at), 1.0 / self.size);
        // (under the sand its walls go nearly straight down, with all that is on them: a foot that spread there was a flap on a bed that falls away)
        let sink = (self.sink - self.at[1]) / self.size;
        if r[1] < sink { r[1] = sink + (r[1] - sink) * 0.12; }
        let q = turned(&self.turn, r);
        let w = noise3(by(q, 2.1), s);
        let e = add(q, by(w, l.warp));
        let wear = smooth(l.worn - 0.16, l.worn + 0.1, r[1]);
        let (mass, g) = self.mass(e, wear);
        // (far off or deep in: near enough by its mass alone)
        let (far, deep) = (l.proud + 0.14, -l.gone - 0.1);
        if mass > far { return (mass - far + 0.05) * self.size; }
        if mass < deep { return (mass - deep - 0.05) * self.size; }
        let up = (dot(g, [self.turn[0][1], self.turn[1][1], self.turn[2][1]]) / long(g).max(1e-6)).max(0.0);
        let worn = wear * smooth(0.1, 0.6, up);
        let mut d = mass;
        if self.blocks.len() > 0 {
            // the blocks round it: four in its own bed, four in the next, whose joints are not in line with these; behind them all its mass
            let q = turned(&self.frame, e);
            let b = self.cuts[1].find(q[1]);
            let round = l.edge * mix(0.6, 8.0, wear);
            d = mass + l.gone;
            for k in [b.k, b.other] {
                let q = self.bed(k, q);
                let (u, v) = (self.cuts[0].find(q[0]), self.cuts[2].find(q[2]));
                let mut own = f32::MAX;
                for (a, c) in [(u.k, v.k), (u.other, v.k), (u.k, v.other), (u.other, v.other)] { own = self.block([a, k, c], q, round, own); }
                // (a bed sits on the one under it: what is left between them is a crease, not a slit to look through)
                d = -smax(-d, -own, l.sit);
            }
            // (what stands out of its worn top is worn off with it)
            if wear > 0.0 { d = smax(d, mass - mix(0.1, l.proud * 0.5, wear), 0.05); }
        } else if self.hard.len() > 0 {
            // beds in one block: hard ones stand out, soft ones are cut back
            let y = dot(self.frame[1], e);
            let b = self.cuts[1].find(y);
            let h = |k: i32| self.hard.get(k.max(0) as usize).copied().unwrap_or(0.0);
            d -= mix(h(b.k), h(b.other), 0.5 * (1.0 - b.near / 0.025).max(0.0)) * (1.0 - 0.7 * worn);
        }
        for (k, (n, c)) in self.cracks.iter().enumerate() {
            let t = (dot(*n, q) - c + 0.05 * w[k % 3]).abs();
            if t < l.wide { d += l.crack * valley(t, l.wide) * smooth(-0.25, 0.2, w[(k + 1) % 3]); }
        }
        // small broken faces: flat flanks the ways of a few planes, so that they meet in edges; worn low where it is worn
        if l.chip > 0.0 {
            let z = add(q, by([w[1], w[2], w[0]], 0.08));
            let x = |a: V, k: f32, o: f32| saw(dot(a, z) * l.chips * k + o);
            let h = 0.42 * x([0.74, 0.42, 0.52], 1.0, 0.13) + 0.30 * x([-0.45, 0.61, 0.65], 1.73, 0.71) + 0.30 * x([0.36, 0.33, -0.87], 1.31, 0.37) + 0.2 * x([0.18, -0.93, 0.31], 2.61, 0.05) + l.rough * (x([-0.83, -0.29, 0.48], 3.67, 0.61) + x([0.53, -0.31, 0.79], 4.13, 0.23));
            d += l.chip * h * mix(1.0, 0.35, worn);
        }
        // its worn skin: lumps with sharp valleys
        let mut rag = 0.0;
        if l.skin > 0.0 && up > 0.1 {
            let z = by(q, l.fine);
            rag = noise([z[0], z[1] * 1.6, z[2]], s ^ 21);
            let a = (1.0 - (rag * 3.4).abs()).max(0.0);
            d += l.skin * (a * a * 1.3 - 0.4) * worn;
        }
        if l.pit > 0.0 && up > 0.3 {
            let z = [q[0] * l.pits, q[2] * l.pits];
            let (i, j) = ((z[0] - 0.5).floor(), (z[1] - 0.5).floor());
            for c in 0..4 {
                let (a, b) = (i + (c & 1) as f32, j + (c >> 1) as f32);
                let h = hash((a as i32 as u32).wrapping_mul(0x27d4eb2d) ^ (b as i32 as u32).wrapping_mul(0x165667b1) ^ s ^ 31);
                if h & 3 != 0 { continue; }
                let o = [a + 0.5 + ((h >> 8 & 255) as f32 / 255.0 - 0.5) * 0.6 - z[0], b + 0.5 + ((h >> 16 & 255) as f32 / 255.0 - 0.5) * 0.6 - z[1]];
                let rr = 0.25 + 0.25 * (h >> 24) as f32 / 255.0;
                // (ragged: a round one looks bored)
                let t = 1.0 - (o[0] * o[0] + o[1] * o[1]) / (rr * rr) + 2.2 * rag;
                if t > 0.0 { d += l.pit * smooth(0.0, 1.2, t) * smooth(0.5, 0.85, up); }
            }
        }
        // the notch the sea has cut at the sand, deeper here and there
        if l.under > 0.0 {
            // (from there on down it stays as deep: below it the wall came out again, and on a bed that falls away that was a flap)
            let t = valley((p[1] - l.notch[0]).max(0.0), l.notch[1]);
            if t > 0.0 { d += l.under * (1.0 - up * up).max(0.0) * t * t * (3.0 - 2.0 * t) * (0.45 + 0.9 * noise([r[0] * 2.7, 0.3, r[2] * 2.7], s ^ 41)).max(0.0); }
        }
        d * self.size
    }
}

/// a rock's shape: its stones; the box it is looked for in, its bottom deep in the sand, how finely, and over which places (x, z); which way is
/// across its beds, if it lies in beds; how rough it is (255: quite)
struct Shape { stones: Vec<Stone>, step: f32, lo: V, hi: V, seeds: Vec<[f32; 2]>, beds: V, rough: u8 }
impl Shape {
    /// about how far out of it a place is (less than 0: in it)
    fn at(&self, p: V) -> f32 {
        let mut d = f32::MAX;
        for s in &self.stones { if long(sub(p, s.at)) - s.size * s.ball < d { d = d.min(s.at(p)); } }
        d
    }
}

/// a frame from the dip of the beds and the way of a set of joints: the joints, the beds, the other joints
fn laid(dip: f32, toward: f32, joints: f32, lean: f32) -> [V; 3] {
    let ((ds, dc), (ts, tc), (js, jc)) = (sincos(dip), sincos(toward), sincos(joints));
    let n = unit([ds * tc, dc, ds * ts]);
    let a = unit([jc, lean, js]);
    let u = unit(sub(a, by(n, dot(a, n))));
    [u, n, cross(u, n)]
}
/// a stone's lie: turned by `yaw`, leaning by `lean` towards `to`
fn spun(yaw: f32, lean: f32, to: f32) -> [V; 3] {
    let ((ls, lc), (ts, tc), (ys, yc)) = (sincos(lean), sincos(to), sincos(yaw));
    let y = unit([ls * tc, lc, ls * ts]);
    let a = [yc, 0.0, ys];
    let x = unit(sub(a, by(y, dot(a, y))));
    [x, y, cross(x, y)]
}
const FLAT: [V; 3] = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];

fn shape(kind: usize) -> Shape {
    let e = |x: f32, y: f32, z: f32, a: f32, b: f32, c: f32| Lump { at: [x, y, z], half: [a, b, c], round: 0.0 };
    let bx = |x: f32, y: f32, z: f32, a: f32, b: f32, c: f32, r: f32| Lump { at: [x, y, z], half: [a, b, c], round: r };
    match kind {
        0 => {
            let look = Look { warp: 0.06, proud: 0.0, tilt: 0.0, gone: 0.0, gap: 0.0, sit: 0.01, edge: 0.02, worn: 0.5, crack: 0.12, wide: 0.05,
                chip: 0.055, chips: 1.7, rough: 0.16, skin: 0.016, fine: 4.0, pit: 0.04, pits: 2.2, under: 0.04, notch: [0.11, 0.08] };
            // (a block and a piece broken off it: its middle, its half lengths, its turn, its lean and the way of that)
            pile(&[([-0.06, 0.03, 0.02], [0.49, 0.26, 0.43], [0.35, 0.14, 2.2]), ([0.28, 0.0, -0.14], [0.21, 0.22, 0.25], [0.5, 0.12, 4.0])],
                look, 9194, 1.0 / 56.0, [-0.68, -0.17, -0.64], [0.68, 0.46, 0.64], 0.05, 0.075)
        }
        1 => {
            let look = Look { warp: 0.045, proud: 0.04, tilt: 0.35, gone: 0.09, gap: 0.01, sit: 0.01, edge: 0.007, worn: 0.36, crack: 0.028, wide: 0.024,
                chip: 0.015, chips: 5.2, rough: 0.12, skin: 0.006, fine: 9.0, pit: 0.014, pits: 5.0, under: 0.0, notch: [0.0, 0.1] };
            let s = Stone { at: [0.0; 3], size: 1.0, ball: 0.9, turn: FLAT, lumps: vec![e(0.02, 0.05, -0.02, 0.53, 0.30, 0.29), e(-0.16, 0.12, -0.02, 0.28, 0.32, 0.23), e(0.22, 0.05, 0.07, 0.30, 0.22, 0.25), e(-0.37, 0.03, 0.08, 0.20, 0.18, 0.18)], soft: 0.05,
                faces: vec![(unit([0.85, 0.3, 0.45]), 0.47, 0.02), (unit([-0.8, 0.25, -0.5]), 0.45, 0.02), (unit([0.15, 0.6, 0.78]), 0.35, 0.03)],
                frame: laid(0.17, 2.6, 0.42, 0.06), cuts: [Cuts::new(-0.74, 0.74, 0.21, 0.9, 65), Cuts(vec![-0.3, -0.03, 0.055, 0.155, 0.2, 0.31, 0.42, 0.5]), Cuts::new(-0.55, 0.55, 0.19, 0.9, 67)], hard: vec![0.0, 0.0, -0.01, 0.025, -0.03, 0.02, 0.0, -0.1, -0.1],
                cracks: vec![(unit([0.5, 0.1, 0.85]), -0.1), (unit([-0.7, 0.2, 0.7]), 0.12)], blocks: vec![], lay: vec![], sink: 0.0, look, seed: 8218 }.broken();
            Shape { beds: s.frame[1], stones: vec![s], step: 1.0 / 72.0, lo: [-0.7, -0.15, -0.46], hi: [0.7, 0.52, 0.46], seeds: vec![[0.0, 0.0]], rough: 235 }
        }
        2 => {
            let look = Look { warp: 0.035, proud: 0.035, tilt: 0.25, gone: 0.08, gap: 0.01, sit: 0.01, edge: 0.006, worn: 0.42, crack: 0.024, wide: 0.022,
                chip: 0.014, chips: 5.2, rough: 0.12, skin: 0.006, fine: 9.0, pit: 0.014, pits: 5.0, under: 0.0, notch: [0.05, 0.08] };
            let f = laid(0.2, -1.45, 0.35, 0.0);
            let s = Stone { at: [-0.005, 0.0, 0.01], size: 0.97, ball: 0.9, turn: FLAT, lumps: vec![bx(0.0, 0.06, -0.01, 0.53, 0.26, 0.19, 0.08), bx(0.1, 0.05, 0.0, 0.38, 0.27, 0.215, 0.06)], soft: 0.03,
                faces: vec![(f[1], 0.235, 0.02)],
                frame: f, cuts: [Cuts::new(-0.7, 0.7, 0.23, 1.1, 84), Cuts(vec![-0.3, 0.0, 0.05, 0.165, 0.235, 0.34]), Cuts::new(-0.45, 0.45, 0.18, 1.0, 86)], hard: vec![0.0, 0.0, -0.055, 0.025, 0.01, -0.1, -0.1],
                cracks: vec![(unit([0.9, 0.1, 0.35]), 0.14)], blocks: vec![], lay: vec![], sink: 0.0, look, seed: 11150 }.broken();
            Shape { beds: f[1], stones: vec![s], step: 1.0 / 72.0, lo: [-0.7, -0.15, -0.4], hi: [0.7, 0.42, 0.4], seeds: vec![[0.0, 0.0]], rough: 235 }
        }
        _ => {
            let look = Look { warp: 0.05, proud: 0.0, tilt: 0.0, gone: 0.0, gap: 0.0, sit: 0.01, edge: 0.03, worn: 0.45, crack: 0.07, wide: 0.06,
                chip: 0.05, chips: 1.7, rough: 0.14, skin: 0.014, fine: 4.0, pit: 0.02, pits: 3.0, under: 0.0, notch: [0.0, 0.1] };
            // (its middle, its half lengths, its turn, its lean and the way of that: two large ones, a slab lying across them, the rest where they
            // rolled: within the old pile's box)
            pile(&[
                ([-0.17, 0.15, -0.10], [0.26, 0.23, 0.20], [0.5, 0.2, 2.6]),
                ([0.19, 0.10, -0.03], [0.20, 0.17, 0.22], [-0.3, 0.15, 0.5]),
                ([0.06, 0.335, -0.06], [0.23, 0.075, 0.16], [0.2, 0.32, 0.0]),
                ([-0.02, 0.05, 0.24], [0.17, 0.13, 0.12], [-0.4, 0.2, 1.2]),
                ([-0.33, 0.04, 0.17], [0.12, 0.10, 0.13], [0.9, 0.25, 3.6]),
                ([0.24, 0.03, 0.28], [0.10, 0.085, 0.08], [1.2, 0.3, 0.4]),
                ([0.03, 0.04, -0.31], [0.15, 0.11, 0.09], [0.15, 0.15, 4.5]),
                ([-0.18, 0.015, 0.33], [0.06, 0.055, 0.055], [0.3, 0.3, 1.0]),
                ([0.36, 0.015, 0.13], [0.055, 0.05, 0.05], [1.3, 0.2, 2.0]),
            ], look, 1387, 1.0 / 72.0, [-0.6, -0.15, -0.55], [0.6, 0.56, 0.55], 0.0, 0.045)
        }
    }
}

/// blocks lying on each other, each its middle, its half lengths, its turn, its lean and the way of that
fn pile(parts: &[(V, V, [f32; 3])], look: Look, seed: u32, step: f32, lo: V, hi: V, sink: f32, beds: f32) -> Shape {
    let stones = parts.iter().enumerate().map(|(k, (c, h, t))| {
        let sd = seed + k as u32;
        let w = |j: u32| spread(sd, j);
        let q = h[0].max(h[1]).max(h[2]);
        let h = by(*h, 1.0 / q);
        // (planes that take its corners and edges off, each at a share of how far the block reaches that way)
        let faces = (0..9u32).map(|j| {
            let (a, y) = (j as f32 * 2.4 + 0.5 * w(20 + j), if j == 8 { 0.95 } else { 0.62 * w(30 + j) });
            let k = (1.0f32 - y * y).max(0.0).sqrt();
            let (s, c) = sincos(a);
            let n = [c * k, y, s * k];
            (n, (n[0].abs() * h[0] + n[1].abs() * h[1] + n[2].abs() * h[2]) * (0.74 + 0.08 * w(40 + j)), 0.03)
        }).collect();
        // (the larger ones show their beds, hard ones standing out by up to `beds`)
        Stone { at: *c, size: q, ball: 1.7, turn: spun(t[0], t[1], t[2]), lumps: vec![Lump { at: [0.0; 3], half: h, round: 0.14 }], soft: 0.2, faces,
            frame: laid(0.12 + 0.1 * w(70), 3.0 * w(71), 0.0, 0.0), cuts: [Cuts(vec![]), Cuts::new(-1.1, 1.1, 0.34, 1.0, sd * 3 + 1), Cuts(vec![])], hard: if q > 0.18 { (0..8).map(|j| beds * w(80 + j)).collect() } else { vec![] },
            cracks: if q > 0.4 { vec![(unit([0.9, 0.3 * w(61), 0.7 * w(62)]), 0.35 * w(63)), (unit([0.5 * w(64), 0.3 * w(65), 0.9]), 0.3 * w(66))] } else if q > 0.16 { vec![(unit([w(60), 0.4 * w(61), w(62)]), 0.3 * w(63))] } else { vec![] }, blocks: vec![], lay: vec![],
            // (one that lies clear of the sand keeps its underside)
            sink: if c[1] - h[1] * q > sink { -1.0 } else { sink }, look, seed: sd }
    }).collect();
    Shape { stones, step, lo, hi, seeds: parts.iter().map(|(c, _, _)| [c[0], c[2]]).collect(), beds: [0.0; 3], rough: if parts.len() == 2 { 242 } else { 235 } }
}

// ------------------------------------------------------------------ its surface

/// a surface: places, and triangles (outward by the right hand)
#[derive(Default, Clone)]
struct Net { p: Vec<V>, f: Vec<[u32; 3]> }
/// the shape felt at the corners of a grid, each where it is first asked for, and evened out over a cell: nothing finer than the grid can
/// show is left in it (a crack narrower than a cell came out as teeth); and its surface, followed from cell to cell. Where two sheets of
/// it go through one cell each has a place of its own there: with one between them the net was pinched, and its slivers could not be taken out
struct Flood {
    step: f32, n: [usize; 3], raw: Vec<f32>, even: Vec<f32>, felt: usize,
    /// each cell's number in `on`, and the cells still to look at
    cell: Vec<u32>, todo: Vec<[usize; 3]>,
    /// the cells the surface goes through, and which place each of a cell's twelve sides belongs to
    on: Vec<([usize; 3], [u32; 12])>, p: Vec<V>,
}
const NONE: u32 = u32::MAX - 1;
/// a side of a cell from its corner `a` the way `d`: the way it goes, then which of the four that go that way
#[inline] fn side(a: usize, d: usize) -> usize { d * 4 + (a >> ((d + 1) % 3) & 1) + 2 * (a >> ((d + 2) % 3) & 1) }
impl Flood {
    fn new(s: &Shape, step: f32) -> Flood {
        let n = [0, 1, 2].map(|k| ((s.hi[k] - s.lo[k]) / step).ceil() as usize + 1);
        let all = n[0] * n[1] * n[2];
        let mut g = Flood { step, n, raw: vec![f32::NAN; all], even: vec![f32::NAN; all], felt: 0, cell: vec![u32::MAX; all], todo: vec![], on: vec![], p: vec![] };
        // (from above, down to the first of it over each seed)
        for z in &s.seeds {
            let (i, k) = (((z[0] - s.lo[0]) / step) as usize, ((z[1] - s.lo[2]) / step) as usize);
            let mut j = n[1] - 1;
            while j > 0 && g.get(s, i, j, k) > 0.0 { j -= 1; }
            g.todo.push([i, j, k]);
        }
        g
    }
    #[inline] fn id(&self, i: usize, j: usize, k: usize) -> usize { (i * self.n[1] + j) * self.n[2] + k }
    fn raw(&mut self, s: &Shape, i: usize, j: usize, k: usize) -> f32 {
        let q = self.id(i, j, k);
        if self.raw[q].is_nan() {
            self.raw[q] = s.at([s.lo[0] + i as f32 * self.step, s.lo[1] + j as f32 * self.step, s.lo[2] + k as f32 * self.step]);
            self.felt += 1;
        }
        self.raw[q]
    }
    fn get(&mut self, s: &Shape, i: usize, j: usize, k: usize) -> f32 {
        let q = self.id(i, j, k);
        if self.even[q].is_nan() {
            const W: [f32; 3] = [0.14, 0.72, 0.14];
            let mut sum = 0.0;
            for a in 0..3 { for b in 0..3 { for c in 0..3 {
                let at = |x: usize, o: usize, n: usize| (x + o).clamp(1, n) - 1;
                sum += W[a] * W[b] * W[c] * self.raw(s, at(i, a, self.n[0]), at(j, b, self.n[1]), at(k, c, self.n[2]));
            } } }
            self.even[q] = sum;
        }
        self.even[q]
    }
    /// follow the surface on, until about `work` more places have been felt; whether there is more of it
    fn run(&mut self, s: &Shape, work: usize) -> bool {
        let (n, h, lo, until) = (self.n, self.step, s.lo, self.felt + work);
        while let Some([i, j, k]) = self.todo.pop() {
            if i + 1 >= n[0] || j + 1 >= n[1] || k + 1 >= n[2] { continue; }
            let id = self.id(i, j, k);
            if self.cell[id] != u32::MAX { continue; }
            let mut c = [0.0f32; 8];
            for (q, c) in c.iter_mut().enumerate() { *c = self.get(s, i + (q & 1), j + (q >> 1 & 1), k + (q >> 2)); }
            let inside = |a: usize| c[a] < 0.0;
            // (round each face of the cell from side to side: two of them are crossed, or all four, and then it goes round the two corners across from
            // each other that are the less in, or out, of the rock: the other two are joined in the middle)
            let mut sheet = [0u8, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
            let mut one = |a: usize, b: usize| { let (a, b) = (sheet[a], sheet[b]); for s in sheet.iter_mut() { if *s == a { *s = b; } } };
            for f in 0..3 { for far in [0, 1usize] {
                let (u, v) = ((f + 1) % 3, (f + 2) % 3);
                let q = [far << f, far << f | 1 << u, far << f | 1 << u | 1 << v, far << f | 1 << v];
                let e = [side(q[0], u), side(q[1], v), side(q[3], u), side(q[0], v)];
                let cut = [0, 1, 2, 3].map(|j| inside(q[j]) != inside(q[(j + 1) % 4]));
                match cut.iter().filter(|c| **c).count() {
                    2 => { let a = cut.iter().position(|c| *c).unwrap(); one(e[a], e[cut.iter().rposition(|c| *c).unwrap()]); }
                    4 => if c[q[0]] * c[q[2]] < c[q[1]] * c[q[3]] { one(e[0], e[3]); one(e[1], e[2]); } else { one(e[0], e[1]); one(e[2], e[3]); },
                    _ => {}
                }
            } }
            let mut at = [([0.0f32; 3], 0.0f32); 12];
            for a in 0..8usize { for d in 0..3 {
                let b = a | 1 << d;
                if b == a || inside(a) == inside(b) { continue; }
                let mut q = [(a & 1) as f32, (a >> 1 & 1) as f32, (a >> 2) as f32];
                q[d] += c[a] / (c[a] - c[b]);
                let o = &mut at[sheet[side(a, d)] as usize];
                *o = (add(o.0, q), o.1 + 1.0);
            } }
            if at.iter().all(|o| o.1 == 0.0) { self.cell[id] = NONE; continue; }
            self.cell[id] = self.on.len() as u32;
            let mut put = [NONE; 12];
            for (put, (q, m)) in put.iter_mut().zip(at) { if m > 0.0 {
                *put = self.p.len() as u32;
                self.p.push([lo[0] + (i as f32 + q[0] / m) * h, lo[1] + (j as f32 + q[1] / m) * h, lo[2] + (k as f32 + q[2] / m) * h]);
            } }
            self.on.push(([i, j, k], sheet.map(|s| put[s as usize])));
            // (on to the cells over the faces it runs through)
            for f in 0..3 { for far in [false, true] {
                let sum = (0..8).filter(|a| (a >> f & 1 == 1) == far && inside(*a)).count();
                if sum == 0 || sum == 4 || (!far && [i, j, k][f] == 0) { continue; }
                let mut o = [i, j, k];
                if far { o[f] += 1; } else { o[f] -= 1; }
                self.todo.push(o);
            } }
            if self.felt >= until { return !self.todo.is_empty(); }
        }
        false
    }
    /// the surface as a net of about one square a cell, open at the bottom, which is deep in the sand; what hangs loose in the air, or never
    /// comes up out of the sand, is left out
    fn net(mut self, s: &Shape) -> Net {
        let mut f: Vec<[u32; 3]> = Vec::with_capacity(self.on.len() * 2);
        let on = std::mem::take(&mut self.on);
        for (o, _) in &on {
            let a = self.get(s, o[0], o[1], o[2]) < 0.0;
            for d in 0..3 {
                let mut e = *o;
                e[d] += 1;
                if (self.get(s, e[0], e[1], e[2]) < 0.0) == a { continue; }
                let (u, v) = ((d + 1) % 3, (d + 2) % 3);
                if o[u] == 0 || o[v] == 0 { continue; }
                let of = |du: usize, dv: usize| { let mut q = *o; q[u] -= du; q[v] -= dv; let c = self.cell[self.id(q[0], q[1], q[2])]; if c >= NONE { NONE } else { on[c as usize].1[d * 4 + du + 2 * dv] } };
                let q = [of(1, 1), of(0, 1), of(0, 0), of(1, 0)];
                if q.iter().any(|x| *x >= NONE) { continue; }
                let q = if a { q } else { [q[3], q[2], q[1], q[0]] };
                let l = |x: usize, y: usize| { let e = sub(self.p[q[x] as usize], self.p[q[y] as usize]); dot(e, e) };
                if l(0, 2) <= l(1, 3) { f.push([q[0], q[1], q[2]]); f.push([q[0], q[2], q[3]]); } else { f.push([q[1], q[2], q[3]]); f.push([q[1], q[3], q[0]]); }
            }
        }
        // (its pieces: those that go down into the sand and stand out of it)
        let mut to: Vec<u32> = (0..self.p.len() as u32).collect();
        fn root(to: &mut [u32], mut a: u32) -> u32 { while to[a as usize] != a { to[a as usize] = to[to[a as usize] as usize]; a = to[a as usize]; } a }
        for t in &f { for v in &t[1..] { let (a, b) = (root(&mut to, t[0]), root(&mut to, *v)); to[b as usize] = a; } }
        let mut tall = vec![[f32::MAX, f32::MIN]; self.p.len()];
        for v in 0..self.p.len() { let (t, y) = (&mut tall[root(&mut to, v as u32) as usize], self.p[v][1]); *t = [t[0].min(y), t[1].max(y)]; }
        f.retain(|t| { let t = tall[root(&mut to, t[0]) as usize]; t[0] < s.lo[1] + self.step * 1.5 && t[1] > 0.04 });
        Net { p: self.p, f }
    }
}

// ------------------------------------------------------------------ fewer triangles

/// the sum of the squared distances to some planes, by their areas (its ten numbers, and the area)
#[derive(Clone, Copy, Default)]
struct Planes([f64; 11]);
type W = [f64; 3];
#[inline] fn wide(p: V) -> W { p.map(|x| x as f64) }
#[inline] fn near(p: W) -> V { p.map(|x| x as f32) }
#[inline] fn add3(a: W, b: W) -> W { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
#[inline] fn sub3(a: W, b: W) -> W { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
#[inline] fn by3(a: W, k: f64) -> W { a.map(|x| x * k) }
#[inline] fn dot3(a: W, b: W) -> f64 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
#[inline] fn cross3(a: W, b: W) -> W { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
/// how even a triangle is (1: all its sides alike, 0: a line), and its way out, as long as twice its area
#[inline]
fn even([a, b, c]: [W; 3]) -> (f64, W) {
    let (u, v, w) = (sub3(b, a), sub3(c, a), sub3(c, b));
    let n = cross3(u, v);
    (3.4641 * dot3(n, n).sqrt() / (dot3(u, u) + dot3(v, v) + dot3(w, w)).max(1e-30), n)
}
impl Planes {
    fn of(n: W, d: f64, w: f64) -> Planes {
        Planes([n[0] * n[0] * w, n[0] * n[1] * w, n[0] * n[2] * w, n[1] * n[1] * w, n[1] * n[2] * w, n[2] * n[2] * w, n[0] * d * w, n[1] * d * w, n[2] * d * w, d * d * w, w])
    }
    fn plus(&self, o: &Planes) -> Planes { let mut q = self.0; for (a, b) in q.iter_mut().zip(&o.0) { *a += b; } Planes(q) }
    fn at(&self, [x, y, z]: W) -> f64 {
        let q = &self.0;
        q[0] * x * x + 2.0 * q[1] * x * y + 2.0 * q[2] * x * z + q[3] * y * y + 2.0 * q[4] * y * z + q[5] * z * z + 2.0 * (q[6] * x + q[7] * y + q[8] * z) + q[9]
    }
    /// where it is least, held a little to `m`
    fn least(&self, m: W) -> W {
        let q = &self.0;
        let k = (q[0] + q[3] + q[5]) * 4e-3 + 1e-14;
        let (a, b, c, d, e, f) = (q[0] + k, q[1], q[2], q[3] + k, q[4], q[5] + k);
        let r = [k * m[0] - q[6], k * m[1] - q[7], k * m[2] - q[8]];
        let (c0, c1, c2) = (d * f - e * e, c * e - b * f, b * e - c * d);
        let i = 1.0 / (a * c0 + b * c1 + c * c2);
        [(c0 * r[0] + c1 * r[1] + c2 * r[2]) * i, (c1 * r[0] + (a * f - c * c) * r[1] + (b * c - a * e) * r[2]) * i, (c2 * r[0] + (b * c - a * e) * r[1] + (a * d - b * b) * r[2]) * i]
    }
}

/// an edge waiting to go: what it would cost, its ends, and how often they had moved when it was weighed
struct Edge { cost: f32, a: u32, b: u32, was: u32 }
impl PartialEq for Edge { fn eq(&self, o: &Edge) -> bool { self.cmp(o) == Ordering::Equal } }
impl Eq for Edge {}
impl PartialOrd for Edge { fn partial_cmp(&self, o: &Edge) -> Option<Ordering> { Some(self.cmp(o)) } }
// (the least first out of a heap that gives its greatest; then by its ends, so that every run is the same)
impl Ord for Edge { fn cmp(&self, o: &Edge) -> Ordering { o.cost.total_cmp(&self.cost).then(o.a.cmp(&self.a)).then(o.b.cmp(&self.b)).then(o.was.cmp(&self.was)) } }

/// how a net is brought down: to how many triangles, how much long edges are held against flat places, the longest edge there may be, the least
/// even triangle
#[derive(Clone, Copy)]
struct Down { most: usize, even: f64, long: f64, thin: f64 }
/// a net brought down to fewer triangles, an edge at a time, the one that changes its surface least first
struct Less {
    p: Vec<W>, q: Vec<Planes>, f: Vec<[u32; 3]>, of: Vec<Vec<u32>>, moved: Vec<u32>,
    /// which places are on its open edge, down in the sand
    rim: Vec<bool>,
    /// how far each place lies in a hollow, less than 0 on a ridge (it goes with the places as they become one)
    hollow: Vec<f32>,
    left: usize, heap: BinaryHeap<Edge>, round: i32,
}
impl Less {
    fn new(net: &Net, hollow: Vec<f32>) -> Less {
        let p: Vec<W> = net.p.iter().map(|p| wide(*p)).collect();
        let n = p.len();
        let (mut q, mut of, mut rim) = (vec![Planes::default(); n], vec![Vec::with_capacity(8); n], vec![false; n]);
        for (k, t) in net.f.iter().enumerate() {
            let c = t.map(|v| p[v as usize]);
            let (_, n) = even(c);
            let l = dot3(n, n).sqrt();
            for v in t { of[*v as usize].push(k as u32); }
            if l < 1e-18 { continue; }
            // (what is deep in the sand hardly counts)
            let seen = 0.12 + 0.88 * smooth(-0.12, -0.04, ((c[0][1] + c[1][1] + c[2][1]) / 3.0) as f32);
            let n = by3(n, 1.0 / l);
            let e = Planes::of(n, -dot3(n, c[0]), l * 0.5 * seen as f64);
            for v in t { q[*v as usize] = q[*v as usize].plus(&e); }
        }
        for (k, t) in net.f.iter().enumerate() { for j in 0..3 {
            let (a, b) = (t[j], t[(j + 1) % 3]);
            if of[a as usize].iter().all(|f| *f == k as u32 || !net.f[*f as usize].contains(&b)) {
                for v in [a as usize, b as usize] { rim[v] = true; let mut e = Planes::of([0.0, 1.0, 0.0], -p[v][1], 1e-3); e.0[10] = 0.0; q[v] = q[v].plus(&e); }
            }
        } }
        Less { q, f: net.f.clone(), of, moved: vec![0; n], rim, hollow: if hollow.is_empty() { vec![0.0; n] } else { hollow }, left: net.f.len(), p, heap: BinaryHeap::new(), round: -1 }
    }
    fn corners(&self, t: [u32; 3]) -> [W; 3] { t.map(|v| self.p[v as usize]) }
    /// what it would cost to make `a` and `b` one place, and where
    fn weigh(&self, a: u32, b: u32, even: f64) -> (f32, W) {
        let (i, j) = (a as usize, b as usize);
        let q = self.q[i].plus(&self.q[j]);
        let (pa, pb) = (self.p[i], self.p[j]);
        let x = if self.rim[i] == self.rim[j] { q.least(by3(add3(pa, pb), 0.5)) } else if self.rim[i] { pa } else { pb };
        let e = sub3(pa, pb);
        ((q.at(x).max(0.0) + even * dot3(e, e) * q.0[10]) as f32, x)
    }
    /// may `a` and `b` become one at `x`: no triangle turned over or made a sliver, no edge longer than `most`
    fn may(&self, a: u32, b: u32, x: W, most: f64, thin: f64, turn: f64) -> bool {
        let (fa, fb) = (&self.of[a as usize], &self.of[b as usize]);
        // (the two of them share as many neighbours as triangles, or the surface would fold on itself; four triangles where two sheets of it touch
        // along an edge)
        let both = fa.iter().filter(|f| self.f[**f as usize].contains(&b)).count();
        if both == 0 || both == 3 || both > 4 || (both > 1 && self.rim[a as usize] && self.rim[b as usize]) { return false; }
        let (mut round, mut n, mut shared) = ([0u32; 24], 0, 0);
        for (me, fs) in [(a, fa), (b, fb)] {
            let from = n;
            for f in fs { for v in self.f[*f as usize] {
                if v == a || v == b || round[from..n].contains(&v) { continue; }
                if n == 24 { return false; }
                if me == b && round[..from].contains(&v) { shared += 1; }
                round[n] = v; n += 1;
            } }
        }
        // (in the last cleaning, `turn` below 0, a pinhole between the two may close on itself rather than leave a sliver by it)
        if shared < both || shared > both + (turn < 0.0) as usize || n > 16 { return false; }
        for (me, fs) in [(a, fa), (b, fb)] { for f in fs {
            let t = self.f[*f as usize];
            if t.contains(&a) && t.contains(&b) { continue; }
            let new = t.map(|v| if v == me { x } else { self.p[v as usize] });
            for j in 0..3 { let e = sub3(new[j], new[(j + 1) % 3]); if dot3(e, e) > most * most { return false; } }
            let ((good, n), (was, o)) = (even(new), even(self.corners(t)));
            if dot3(n, o) < turn * (dot3(n, n) * dot3(o, o)).sqrt() || (good < thin && good < was) { return false; }
        } }
        true
    }
    /// `me` and `gone` one place, at `x`
    fn join(&mut self, me: u32, gone: u32, x: W) {
        let (a, b) = (me as usize, gone as usize);
        let (wa, wb) = (self.q[a].0[10] as f32, self.q[b].0[10] as f32);
        self.hollow[a] = (self.hollow[a] * wa + self.hollow[b] * wb) / (wa + wb).max(1e-20);
        self.p[a] = x;
        self.q[a] = self.q[a].plus(&self.q[b]);
        self.rim[a] |= self.rim[b];
        for f in std::mem::take(&mut self.of[b]) {
            let t = &mut self.f[f as usize];
            if t.contains(&me) {
                let c = *t.iter().find(|v| **v != me && **v != gone).unwrap();
                *t = [0; 3];
                self.left -= 1;
                self.of[a].retain(|x| *x != f);
                self.of[c as usize].retain(|x| *x != f);
            } else {
                for v in t.iter_mut() { if *v == gone { *v = me; } }
                self.of[a].push(f);
            }
        }
        self.moved[a] += 1;
    }
    fn wait(&mut self, a: u32, b: u32, even: f64) {
        let (a, b) = (a.min(b), a.max(b));
        self.heap.push(Edge { cost: self.weigh(a, b, even).0, a, b, was: self.moved[a as usize] + self.moved[b as usize] });
    }
    /// brought down by up to `work` edges looked at; whether there is more to do. When nothing more may go, what may is loosened a little at a
    /// time until enough has
    fn down(&mut self, d: Down, work: usize) -> bool {
        for _ in 0..work {
            if self.left <= d.most { return false; }
            let Some(e) = self.heap.pop() else {
                self.round += 1;
                if self.round > 7 { return false; }
                for k in 0..self.f.len() { let t = self.f[k]; if t[0] != t[1] { for j in 0..3 {
                    let (a, b) = (t[j], t[(j + 1) % 3]);
                    // (each once: by the triangle that has it this way round, and those of its open edge)
                    if a < b || (self.rim[a as usize] && self.rim[b as usize]) { self.wait(a, b, d.even); }
                } } }
                continue;
            };
            let (a, b) = (e.a as usize, e.b as usize);
            if self.of[a].is_empty() || self.of[b].is_empty() || self.moved[a] + self.moved[b] != e.was { continue; }
            let (_, x) = self.weigh(e.a, e.b, d.even);
            let loose = (0..self.round).fold(1.0, |k, _| k * 1.35);
            if !self.may(e.a, e.b, x, d.long * loose, d.thin / loose, (0.45 - 0.09 * self.round as f64).max(0.05)) { continue; }
            self.join(e.a, e.b, x);
            let (mut round, mut n) = ([0u32; 24], 0);
            for f in &self.of[a] { for v in self.f[*f as usize] { if v != e.a && n < 24 && !round[..n].contains(&v) { round[n] = v; n += 1; } } }
            for v in &round[..n] { self.wait(e.a, *v, d.even); }
        }
        true
    }
    /// how deep in a hollow or how far out on a ridge each place is, in shares of `size`: how far it moves towards those round it as all are
    /// evened out, a little and a lot
    fn feel(&mut self, size: f32) {
        let live: Vec<usize> = (0..self.p.len()).filter(|v| !self.of[*v].is_empty() && !self.rim[*v]).collect();
        let (mut now, mut next) = (self.p.clone(), self.p.clone());
        for k in 1..=12 {
            for &v in &live {
                let (mut s, mut n) = ([0.0; 3], 0.0);
                for f in &self.of[v] { for w in self.f[*f as usize] { if w as usize != v { s = add3(s, now[w as usize]); n += 1.0; } } }
                next[v] = by3(s, 1.0 / n);
            }
            std::mem::swap(&mut now, &mut next);
            if k == 2 || k == 12 { for &v in &live {
                let out = self.of[v].iter().fold([0.0; 3], |n, f| add3(n, even(self.corners(self.f[*f as usize])).1));
                self.hollow[v] += (dot3(sub3(now[v], self.p[v]), out) / (dot3(out, out).sqrt().max(1e-20) * size as f64)) as f32 * if k == 2 { 0.65 } else { 0.35 };
            } }
        }
    }
    /// each place put where the shape's planes round it meet (`lie`: a triangle each), by no more than `far`, so that an edge is broken sharp
    /// (evened out over the grid it was a pillow's); and no place sharper than a block's own corner: a thorn is drawn in until it is one
    fn settle(&mut self, lie: &[Lie], far: f64) {
        for v in 0..self.p.len() {
            if self.rim[v] || self.of[v].is_empty() { continue; }
            let p = self.p[v];
            let mut q = Planes::default();
            for f in &self.of[v] { let l = &lie[*f as usize]; let n = wide(l.out); q = q.plus(&Planes::of(n, l.far as f64 - dot3(n, wide(l.at)), l.area as f64)); }
            let go = sub3(q.least(p), p);
            let mut go = by3(go, (far / dot3(go, go).sqrt().max(1e-12)).min(1.0));
            for _ in 0..3 {
                let x = add3(p, go);
                let fine = self.of[v].iter().all(|f| {
                    let t = self.f[*f as usize];
                    let (was, (now, n)) = (even(self.corners(t)).0, even(t.map(|w| if w as usize == v { x } else { self.p[w as usize] })));
                    now > was.min(0.3) && dot3(n, wide(lie[*f as usize].out)) > 0.35 * dot3(n, n).sqrt()
                });
                if fine { self.p[v] = x; break; }
                go = by3(go, 0.5);
            }
        }
        for _ in 0..2 { for v in 0..self.p.len() { if !self.rim[v] && !self.of[v].is_empty() {
            let (p, mut m, mut l, mut n) = (self.p[v], [0.0; 3], 0.0, 0.0);
            for f in &self.of[v] { for w in self.f[*f as usize] { if w as usize != v { let e = sub3(self.p[w as usize], p); m = add3(m, e); l += dot3(e, e).sqrt(); n += 1.0; } } }
            let r = dot3(m, m).sqrt() / f64::max(l, 1e-12);
            if r > 0.72 { self.p[v] = add3(p, by3(m, (1.0 - 0.72 / r) / n)); }
        } } }
    }
    /// no sliver left (a triangle less even than `thin`): the short side of one goes, or the long side of a flat one is laid the other way
    fn clean(&mut self, thin: f64) {
        for (turn, least) in [(0.5, thin), (0.5, thin), (0.2, thin), (-0.2, thin), (-0.2, thin * 0.5)] { for f in 0..self.f.len() {
            let t = self.f[f];
            if t[0] == t[1] || even(self.corners(t)).0 >= least { continue; }
            let long = |j: usize| { let e = sub3(self.p[t[j] as usize], self.p[t[(j + 1) % 3] as usize]); dot3(e, e) };
            let mut by_length = [0usize, 1, 2];
            by_length.sort_by(|a, b| long(*a).total_cmp(&long(*b)));
            // (in the last rounds any side of it may go)
            let gone = by_length[..if turn < 0.5 { 3 } else { 1 }].iter().any(|j| {
                let (a, b) = (t[*j], t[(*j + 1) % 3]);
                let (pa, pb) = (self.p[a as usize], self.p[b as usize]);
                let to = match (self.rim[a as usize], self.rim[b as usize]) { (true, false) => [pa; 3], (false, true) => [pb; 3], _ => [by3(add3(pa, pb), 0.5), pa, pb] };
                match to.into_iter().find(|x| self.may(a, b, *x, 9.0, least, turn)) { Some(x) => { self.join(a, b, x); true } None => false }
            });
            if !gone { self.lay(f as u32, by_length[2], turn); }
        } }
    }
    /// what lies over the side `j` of a triangle: its neighbour, the side's ends, and the corners across from it, this one's and the
    /// neighbour's; none where it may not be laid the other way
    fn over(&self, f: u32, j: usize) -> Option<(u32, [u32; 4])> {
        let t = self.f[f as usize];
        let (a, b, c) = (t[j], t[(j + 1) % 3], t[(j + 2) % 3]);
        let mut over = self.of[a as usize].iter().filter(|g| **g != f && self.f[**g as usize].contains(&b));
        let (Some(&g), None) = (over.next(), over.next()) else { return None };
        let d = *self.f[g as usize].iter().find(|v| **v != a && **v != b).unwrap();
        if c == d || self.of[c as usize].iter().any(|h| self.f[*h as usize].contains(&d)) { return None; }
        Some((g, [a, b, c, d]))
    }
    /// the side `j` of a triangle laid the other way across it and its neighbour, if both are the better for it and lie much as they did
    fn lay(&mut self, f: u32, j: usize, turn: f64) {
        let Some((g, [a, b, c, d])) = self.over(f, j) else { return };
        let [(gt, _), (gu, nu), (gx, nx), (gy, ny)] = [self.f[f as usize], self.f[g as usize], [a, d, c], [d, b, c]].map(|t| even(self.corners(t)));
        let like = |n: W| dot3(n, nu) >= turn * (dot3(n, n) * dot3(nu, nu)).sqrt();
        if gx.min(gy) > gt.min(gu) && like(nx) && like(ny) { self.turn(f, g, [a, b, c, d]); }
    }
    /// the sides that cut across where the shape breaks laid along it (across it they were teeth along the edge of a block, each lit as one or
    /// the other of its faces): of the two ways to part a pair of triangles the one that lies nearer the shape where they cross. Twice round, the
    /// second time only where the first has changed something; on from triangle `k`, until about `work` places of the shape have been felt;
    /// whether there are more
    fn along(&mut self, s: &Shape, k: &mut usize, felt: &mut usize, work: usize) -> bool {
        let until = *felt + work;
        while *k < self.f.len() * 2 {
            let f = *k % self.f.len();
            *k += 1;
            for j in 0..3 {
                let t = self.f[f];
                if t[0] == t[1] { break; }
                if t[j] > t[(j + 1) % 3] { continue; }
                let Some((g, v)) = self.over(f as u32, j) else { continue };
                if *k > self.f.len() && v.iter().all(|v| self.moved[*v as usize] == 0) { continue; }
                let [a, b, c, d] = v.map(|v| self.p[v as usize]);
                if a[1].max(b[1]).max(c[1]).max(d[1]) < -0.04 { continue; }
                // (where the two ways come nearest each other)
                let (u, w, o) = (sub3(b, a), sub3(d, c), sub3(a, c));
                let (uu, uw, ww, uo, wo) = (dot3(u, u), dot3(u, w), dot3(w, w), dot3(u, o), dot3(w, o));
                let den = uu * ww - uw * uw;
                if den < 1e-3 * uu * ww { continue; }
                let (i, l) = ((uw * wo - ww * uo) / den, (uu * wo - uw * uo) / den);
                if i < 0.1 || i > 0.9 || l < 0.1 || l > 0.9 { continue; }
                let (x, y) = (add3(a, by3(u, i)), add3(c, by3(w, l)));
                let gap = dot3(sub3(x, y), sub3(x, y)).sqrt();
                if gap < 0.05 * (uu * ww).sqrt().sqrt() { continue; }
                let [(gt, nt), (gu, nu), (gx, nx), (gy, ny)] = [self.f[f], self.f[g as usize], [v[0], v[3], v[2]], [v[3], v[1], v[2]]].map(|t| even(self.corners(t)));
                let n = add3(nt, nu);
                let like = |m: W| dot3(m, n) > 0.25 * (dot3(m, m) * dot3(n, n)).sqrt();
                if gx.min(gy) < gt.min(gu).min(0.3) || !like(nx) || !like(ny) { continue; }
                *felt += 2;
                if (s.at(near(y)).abs() as f64) < s.at(near(x)).abs() as f64 - 0.1 * gap { self.turn(f as u32, g, v); }
            }
            if *felt >= until { return true; }
        }
        false
    }
    fn turn(&mut self, f: u32, g: u32, [a, b, c, d]: [u32; 4]) {
        for v in [a, b, c, d] { self.moved[v as usize] += 1; }
        self.f[f as usize] = [a, d, c];
        self.f[g as usize] = [d, b, c];
        self.of[a as usize].retain(|h| *h != g);
        self.of[b as usize].retain(|h| *h != f);
        self.of[c as usize].push(g);
        self.of[d as usize].push(f);
    }
    /// what is left, and each place's hollow; its open edge straight down at `low`, however few triangles are left: on a bed that falls away it
    /// must not show
    fn net(&self, low: f32) -> (Net, Vec<f32>) {
        let mut to = vec![u32::MAX; self.p.len()];
        let (mut out, mut hollow) = (Net::default(), Vec::new());
        // (two triangles on the same three places lie back to back: a pocket gone flat, nothing to see)
        let back = |k: usize, t: &[u32; 3]| self.of[t[0] as usize].iter().any(|f| *f != k as u32 && t.iter().all(|v| self.f[*f as usize].contains(v)));
        for (k, t) in self.f.iter().enumerate() { if t[0] != t[1] && !back(k, t) {
            out.f.push(t.map(|v| {
                let k = v as usize;
                if to[k] == u32::MAX { to[k] = out.p.len() as u32; let p = near(self.p[k]); out.p.push([p[0], if self.rim[k] { low } else { p[1] }, p[2]]); hollow.push(self.hollow[k]); }
                to[k]
            }));
        } }
        (out, hollow)
    }
}

// ------------------------------------------------------------------ the models

/// a model as src/render/seaLife/models.ts SeaMesh has it: its places; its normals (127 to one); its colours; four bytes a vertex: how far the
/// surge moves it (0), its phase (0), its roughness, its metalness (0: stone; 255 was the sand of the old rocks' skirts, and there is none);
/// its triangles; its highest place
#[derive(Default, Clone, PartialEq)]
pub struct Mesh { pub pos: Vec<f32>, pub nrm: Vec<i8>, pub col: Vec<u8>, pub ext: Vec<u8>, pub idx: Vec<u16>, pub top: f32 }

/// how the shape itself lies round a triangle's middle: that middle, the way out there, how far out of the shape it is, and the triangle's area
struct Lie { at: V, out: V, far: f32, area: f32 }
/// that of a net's triangles, on from those done, until about `work` more places have been felt; whether there are more
fn lies(s: &Shape, net: &Net, e: f32, done: &mut Vec<Lie>, work: usize) -> bool {
    let to = (done.len() + work / 4 + 1).min(net.f.len());
    for t in &net.f[done.len()..to] {
        let [a, b, c] = t.map(|v| net.p[v as usize]);
        let at = by(add(add(a, b), c), 1.0 / 3.0);
        let (mut g, mut m) = ([0.0; 3], 0.0);
        for w in [[1.0, -1.0, -1.0], [-1.0, -1.0, 1.0], [-1.0, 1.0, -1.0], [1.0, 1.0, 1.0]] { let d = s.at(add(at, by(w, e))); g = add(g, by(w, d)); m += d * 0.25; }
        let (n, l) = (cross(sub(b, a), sub(c, a)), long(g));
        let (area, face) = (long(n) * 0.5, unit(n));
        // (g is four times e times the slope; where the shape turns over under it, the triangle's own way out)
        let out = by(g, 1.0 / l.max(1e-12));
        done.push(if l < e || dot(out, face) < 0.2 { Lie { at, out: face, far: 0.0, area } } else { Lie { at, out, far: m / (l / (4.0 * e)).max(0.5), area } });
    }
    to < net.f.len()
}

/// what a rock's net becomes: its normals the shape's own, a vertex parted in two where the shape breaks by more than `part`; its colours
fn dress(s: &Shape, net: &Net, hollow: &[f32], lie: &[Lie], part: f32) -> Mesh {
    let mut of: Vec<Vec<u32>> = vec![Vec::with_capacity(8); net.p.len()];
    for (k, t) in net.f.iter().enumerate() { for v in t { of[*v as usize].push(k as u32); } }
    // (each triangle's way out: the shape's, unless it bridges a crease and lies otherwise; and its own, as long as twice its area)
    let way: Vec<(V, V)> = net.f.iter().zip(lie).map(|(t, l)| { let [a, b, c] = t.map(|v| net.p[v as usize]); let own = cross(sub(b, a), sub(c, a)); (if dot(l.out, unit(own)) < 0.8 { unit(own) } else { l.out }, own) }).collect();
    let mut m = Mesh::default();
    let mut idx = vec![[0u32; 3]; net.f.len()];
    let mut kin: Vec<(V, V, Vec<u32>)> = Vec::new();
    for (v, fs) in of.iter_mut().enumerate() {
        // the triangles round it in groups that lie alike, the largest first
        kin.clear();
        fs.sort_by(|a, b| lie[*b as usize].area.total_cmp(&lie[*a as usize].area).then(a.cmp(b)));
        for f in fs.iter() {
            let ((out, own), area) = (way[*f as usize], lie[*f as usize].area);
            match kin.iter_mut().filter(|k| dot(unit(k.0), out) > part).max_by(|a, b| dot(unit(a.0), out).total_cmp(&dot(unit(b.0), out))) {
                Some(k) => { k.0 = add(k.0, by(out, area)); k.1 = add(k.1, own); k.2.push(*f); }
                None => kin.push((by(out, area), own, vec![*f])),
            }
        }
        // (one small triangle that lies otherwise is no break: it goes with those it is most like, unless it is the back of a thin place: with the
        // front's normal it was lit from behind)
        let all: f32 = kin.iter().map(|k| long(k.0)).sum();
        let mut i = kin.len();
        while i > 1 && kin.len() > 1 {
            i -= 1;
            if long(kin[i].0) > all * 0.22 { continue; }
            let me = unit(kin[i].0);
            let (to, like) = (0..kin.len()).filter(|k| *k != i).map(|k| (k, dot(unit(kin[k].0), me))).max_by(|a, b| a.1.total_cmp(&b.1)).unwrap();
            if like < 0.1 { continue; }
            let k = kin.remove(i);
            let to = &mut kin[if to > i { to - 1 } else { to }];
            to.0 = add(to.0, k.0); to.1 = add(to.1, k.1); to.2.extend(k.2);
        }
        let p = net.p[v];
        for (n, own, fs) in &kin {
            let (mut n, own) = (unit(*n), unit(*own));
            if dot(n, own) < 0.6 { n = unit(add(by(own, 1.2), n)); }
            let id = (m.pos.len() / 3) as u32;
            for f in fs { for j in 0..3 { if net.f[*f as usize][j] as usize == v { idx[*f as usize][j] = id; } } }
            m.pos.extend(p);
            m.nrm.extend(n.map(|x| (x * 127.0).round() as i8));
            m.col.extend(colour(s, p, n, hollow[v]).map(|c| (c.clamp(0.0, 1.0) * 255.0).round() as u8));
            m.ext.extend([0, 0, s.rough, 0]);
            m.top = m.top.max(p[1]);
        }
    }
    m.idx = idx.iter().flatten().map(|v| *v as u16).collect();
    m
}
/// the bare stone (the kind's colour is laid on it, and what grows on it is the material's: index.ts SL_ROCK): darker in its hollows and
/// underneath, and where it lies in beds, a little lighter and darker along them
fn colour(s: &Shape, p: V, n: V, hollow: f32) -> V {
    let g = noise(by(p, 14.0), 71) * 0.06 + noise(by(p, 31.0), 72) * 0.05 + if s.beds != [0.0; 3] { noise([0.37, dot(p, s.beds) * 17.0, 0.61], 73) * 0.12 } else { 0.0 };
    let dark = (1.0 - 0.55 * smooth(0.0, 1.0, hollow) + 0.06 * smooth(0.0, 0.8, -hollow)) * mix(0.72, 1.0, smooth(-0.7, 0.1, n[1])) * (0.93 + g);
    by([0.96, 0.95, 0.92], dark)
}

/// the most triangles each kind has near, in the middle and far
pub const MOST: [[usize; 3]; 4] = [[4000, 500, 180], [11600, 1088, 380], [11600, 1088, 380], [10400, 1536, 380]];
/// what is being done to a level
enum Doing { Flood(Flood), Down(Less), Settle(Net, Less, Vec<Lie>), Along(Less, usize), Dress(Net, Vec<f32>, Vec<Lie>), Done }
/// one of the four in the making (0 the loose rock, 1 the outcrop, 2 the ledge, 3 the pile of boulders): its three levels, one after the
/// other, in steps, so that the worker that makes them gets back to its other work between them (it rides the hulls on the waves)
pub struct Rock { kind: usize, s: Shape, area: f32, side: f32, doing: Doing, pub levels: Vec<Mesh>, felt: usize }
impl Rock {
    pub fn new(kind: usize) -> Rock { let s = shape(kind); Rock { kind, area: 0.0, side: 0.0, doing: Doing::Flood(Flood::new(&s, s.step)), s, levels: vec![], felt: 0 } }
    /// at how many places its shape has been felt so far
    pub fn felt(&self) -> usize { self.felt + if let Doing::Flood(g) = &self.doing { g.felt } else { 0 } }
    /// (the side of an even triangle of its share of the surface)
    fn share(&self, l: usize) -> f32 { (self.area / MOST[self.kind][l] as f32 * 2.31).sqrt() }
    /// a step more, of about `work` places of the shape felt; whether there is more to do
    pub fn step(&mut self, work: usize) -> bool {
        let l = self.levels.len();
        self.doing = match std::mem::replace(&mut self.doing, Doing::Done) {
            Doing::Done => return false,
            Doing::Flood(mut g) => if g.run(&self.s, work) { Doing::Flood(g) } else {
                self.felt += g.felt;
                let net = g.net(&self.s);
                if l == 0 { self.area = net.f.iter().map(|t| { let [a, b, c] = t.map(|v| net.p[v as usize]); 0.5 * long(cross(sub(b, a), sub(c, a))) }).sum(); self.side = self.share(0); }
                let mut less = Less::new(&net, vec![]);
                if l > 0 { less.feel(self.side * 0.32); }
                Doing::Down(less)
            },
            Doing::Down(mut less) => if less.down(Down { most: MOST[self.kind][l], even: [2e-3, 4e-4, 2e-4][l], long: (self.side * [2.4, 3.0, 4.0][l]) as f64, thin: [0.35, 0.3, 0.25][l] }, work / 6 + 1) { Doing::Down(less) } else {
                if l == 0 { less.feel(self.side * 0.32); }
                let (net, hollow) = less.net(self.s.lo[1]);
                let less = Less::new(&net, hollow);
                Doing::Settle(net, less, vec![])
            },
            Doing::Settle(net, mut less, mut lie) => if self.lies(&net, &mut lie, work) { Doing::Settle(net, less, lie) } else {
                less.settle(&lie, self.side as f64 * [0.6, 0.5, 0.35][l]);
                Doing::Along(less, 0)
            },
            Doing::Along(mut less, mut k) => if less.along(&self.s, &mut k, &mut self.felt, work) { Doing::Along(less, k) } else {
                less.clean(0.2);
                let (net, hollow) = less.net(self.s.lo[1]);
                Doing::Dress(net, hollow, vec![])
            },
            Doing::Dress(net, hollow, mut lie) => if self.lies(&net, &mut lie, work) { Doing::Dress(net, hollow, lie) } else {
                self.levels.push(dress(&self.s, &net, &hollow, &lie, [0.788, 0.719, 0.643][l]));
                if l == 2 { return false; }
                // (from afar one mass: the gaps between its blocks and the holes behind them are left out by a net of its own, or they would keep
                // half its triangles)
                self.side = self.share(l + 1);
                Doing::Flood(Flood::new(&self.s, self.side * 0.33))
            },
        };
        true
    }
    fn lies(&mut self, net: &Net, lie: &mut Vec<Lie>, work: usize) -> bool { let n = lie.len(); let more = lies(&self.s, net, self.side * 0.22, lie, work); self.felt += (lie.len() - n) * 4; more }
}

/// the grid of a rock's top: places a side, where the first is, how far apart (src/render/seaLife/models.ts TopField)
pub const TOPS: (usize, f64, f64) = (64, -0.65, 1.3 / 63.0);
/// how high a rock's highest surface is over each place of that grid (across x, down z), and far down where there is none: what grows on it
/// stands there (src/gen/place/seaAmbient.ts)
pub fn tops(m: &Mesh) -> Vec<f32> {
    let (n, x0, step) = TOPS;
    let mut h = vec![-1e9f32; n * n];
    for t in m.idx.chunks_exact(3) {
        let [a, b, c] = [t[0], t[1], t[2]].map(|v| { let v = v as usize * 3; [m.pos[v] as f64, m.pos[v + 1] as f64, m.pos[v + 2] as f64] });
        // (sand is not rock)
        if m.ext[t[0] as usize * 4 + 3] > 127 { continue; }
        let den = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
        if den.abs() < 1e-9 { continue; }
        let span = |k: usize| { let (lo, hi) = (a[k].min(b[k]).min(c[k]), a[k].max(b[k]).max(c[k])); (((lo - x0) / step).floor().max(0.0) as usize, ((hi - x0) / step).ceil().min(n as f64 - 1.0) as usize) };
        let ((i0, i1), (j0, j1)) = (span(0), span(2));
        for j in j0..=j1 { for i in i0..=i1 {
            let (x, z) = (x0 + i as f64 * step - c[0], x0 + j as f64 * step - c[2]);
            let u = ((b[2] - c[2]) * x + (c[0] - b[0]) * z) / den;
            let v = ((c[2] - a[2]) * x + (a[0] - c[0]) * z) / den;
            let w = 1.0 - u - v;
            if u < -1e-4 || v < -1e-4 || w < -1e-4 { continue; }
            let y = (u * a[1] + v * b[1] + w * c[1]) as f32;
            if y > h[j * n + i] { h[j * n + i] = y; }
        } }
    }
    h
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;
    use std::f64::consts::TAU;
    use std::sync::OnceLock;

    const NAMES: [&str; 4] = ["rock", "outcrop", "ledge", "boulders"];
    /// the old models (TypeScript, 23 Dec 2026): triangles a level; how long, high and wide the near one was; of its top's grid, the places with
    /// rock and those a plant could stand on (0: it has none)
    const OLD: [([usize; 3], [f32; 3], [usize; 2]); 4] = [
        ([1620, 500, 180], [1.159, 0.328, 1.048], [0, 0]),
        ([4692, 1088, 380], [1.149, 0.445, 0.687], [1286, 635]),
        ([4692, 1088, 380], [1.083, 0.301, 0.446], [964, 658]),
        ([4168, 1536, 380], [0.902, 0.499, 0.825], [972, 480]),
    ];
    /// one made in steps of `work`, and the most places felt in one
    fn made(kind: usize, work: usize) -> (Rock, usize) {
        let (mut r, mut most, mut had) = (Rock::new(kind), 0, 0);
        while r.step(work) { most = most.max(r.felt() - had); had = r.felt(); }
        (r, most)
    }
    fn all() -> &'static [Rock; 4] { static ALL: OnceLock<[Rock; 4]> = OnceLock::new(); ALL.get_or_init(|| [0, 1, 2, 3].map(|k| made(k, 8000).0)) }
    fn place(m: &Mesh, v: u16) -> V { let o = v as usize * 3; [m.pos[o], m.pos[o + 1], m.pos[o + 2]] }
    fn normal(m: &Mesh, v: u16) -> V { let o = v as usize * 3; [m.nrm[o], m.nrm[o + 1], m.nrm[o + 2]].map(|x| x as f32 / 127.0) }
    /// a triangle's corners, its way out and its area
    fn face(m: &Mesh, t: &[u16]) -> ([V; 3], V, f32) { let p = [t[0], t[1], t[2]].map(|v| place(m, v)); let n = cross(sub(p[1], p[0]), sub(p[2], p[0])); (p, unit(n), long(n) * 0.5) }
    fn each(mut f: impl FnMut(usize, usize, &str, &Mesh)) { for (k, r) in all().iter().enumerate() { for (l, m) in r.levels.iter().enumerate() { f(k, l, &format!("{} {l}", NAMES[k]), m); } } }
    /// a sum of every number of a model, to lay beside what wasm makes
    fn sum(m: &Mesh) -> u32 {
        let mut h = 0x811c9dc5u32;
        let mut eat = |b: u8| h = (h ^ b as u32).wrapping_mul(0x01000193);
        for x in &m.pos { for b in x.to_le_bytes() { eat(b); } }
        for x in &m.nrm { eat(*x as u8); }
        for x in m.col.iter().chain(&m.ext) { eat(*x); }
        for x in &m.idx { for b in x.to_le_bytes() { eat(b); } }
        h
    }

    /// the arrays models.ts SeaMesh has; at most two and a half times the old triangles near, no more than the old ones further off
    #[test]
    fn arrays_and_triangles() {
        each(|k, l, name, m| {
            let (n, tris) = (m.pos.len() / 3, m.idx.len() / 3);
            println!("{name}: {tris} triangles, {n} vertices, {} bytes, sum {:08x}", n * 22 + tris * 6, sum(m));
            assert!(m.nrm.len() == n * 3 && m.col.len() == n * 3 && m.ext.len() == n * 4 && m.idx.len() == tris * 3 && n < 65536);
            assert!(tris <= MOST[k][l] && tris * 10 > MOST[k][l] * 9 && tris * 2 <= OLD[k].0[l] * if l == 0 { 5 } else { 2 }, "{name}: {tris} triangles");
            let mut used = vec![false; n];
            for v in &m.idx { used[*v as usize] = true; }
            assert!(used.iter().all(|u| *u), "{name}: a vertex in no triangle");
            assert!(m.pos.iter().all(|x| x.is_finite()) && m.top == m.pos.chunks_exact(3).map(|p| p[1]).fold(f32::MIN, f32::max));
            // (stone: it does not sway, and none of it is the bed's sand)
            assert!(m.ext.chunks_exact(4).all(|e| e[0] == 0 && e[1] == 0 && e[2] > 200 && e[3] == 0));
        });
    }
    /// as long, as high and as wide as the old ones, within a tenth of their length; the further levels as the near one
    #[test]
    fn as_large_as_before() {
        let mut near = [0.0; 3];
        each(|k, l, name, m| {
            let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]);
            for p in m.pos.chunks_exact(3) { for j in 0..3 { lo[j] = lo[j].min(p[j]); hi[j] = hi[j].max(p[j]); } }
            let now = [hi[0] - lo[0], hi[1], hi[2] - lo[2]];
            println!("{name}: {now:.3?}, was {:.3?}", OLD[k].1);
            if l == 0 { near = now; for j in 0..3 { assert!((now[j] - OLD[k].1[j]).abs() < 0.1, "{name}: {now:?}"); } }
            for j in 0..3 { assert!((now[j] - near[j]).abs() < 0.045, "{name}: {now:?}, near {near:?}"); }
            // (its middle over the place it is set down at)
            assert!((lo[0] + hi[0]).abs() < 0.12 && (lo[2] + hi[2]).abs() < 0.12);
        });
    }
    /// one piece, closed but for its rim at the very bottom, its triangles all the same way round
    #[test]
    fn one_closed_piece() {
        each(|k, _, name, m| {
            let low = all()[k].s.lo[1];
            // (its vertices by place: they are parted where it breaks)
            let mut id: HashMap<[u32; 3], usize> = HashMap::new();
            let of: Vec<usize> = m.pos.chunks_exact(3).map(|p| { let n = id.len(); *id.entry([p[0].to_bits(), p[1].to_bits(), p[2].to_bits()]).or_insert(n) }).collect();
            let mut sides: HashMap<(usize, usize), i32> = HashMap::new();
            let mut to: Vec<usize> = (0..id.len()).collect();
            fn root(to: &mut [usize], mut a: usize) -> usize { while to[a] != a { to[a] = to[to[a]]; a = to[a]; } a }
            for t in m.idx.chunks_exact(3) {
                let t = [t[0], t[1], t[2]].map(|v| of[v as usize]);
                assert!(t[0] != t[1] && t[1] != t[2] && t[2] != t[0]);
                for j in 0..3 {
                    *sides.entry((t[j], t[(j + 1) % 3])).or_insert(0) += 1;
                    let (a, b) = (root(&mut to, t[0]), root(&mut to, t[j]));
                    to[b] = a;
                }
            }
            assert!((0..id.len()).all(|v| root(&mut to, v) == root(&mut to, 0)), "{name}: in pieces");
            let y: HashMap<usize, f32> = of.iter().zip(m.pos.chunks_exact(3)).map(|(v, p)| (*v, p[1])).collect();
            let mut pinched = 0;
            for ((a, b), n) in &sides {
                if sides.get(&(*b, *a)) == Some(n) { pinched += (*n > 1) as usize; continue; }
                assert!(y[a] == low && y[b] == low, "{name}: open at {} {}", y[a], y[b]);
            }
            assert!(pinched / 2 <= 4, "{name}: {} edges where two sheets of it touch", pinched / 2);
        });
    }
    /// no sliver, no thorn; its near edges short
    #[test]
    fn even_triangles() {
        each(|_, l, name, m| {
            let (mut thin, mut most, mut sum, mut n) = (1.0f64, 0.0f32, 0.0, 0.0);
            for t in m.idx.chunks_exact(3) {
                let (p, _, _) = face(m, t);
                thin = thin.min(even(p.map(wide)).0);
                // (what is deep in the sand is not seen)
                if p.iter().all(|p| p[1] > -0.05) { for j in 0..3 { let e = long(sub(p[j], p[(j + 1) % 3])); most = most.max(e); sum += e; n += 1.0; } }
            }
            println!("{name}: least even {thin:.3}, edges {:.4} of its length, at most {most:.3}", sum / n);
            assert!(thin > 0.1, "{name}: a sliver, {thin}");
            if l == 0 { assert!(most < 0.1 && sum / n < 0.04, "{name}: edges {} at most {most}", sum / n); }
        });
    }
    /// its normals are a unit long and lie with its triangles, though they are the shape's own; next to nothing of it is lit from behind
    #[test]
    fn lit_by_its_shape() {
        each(|_, l, name, m| {
            let (mut sum, mut back, mut all) = (0.0, 0.0, 0.0);
            for v in 0..m.pos.len() / 3 { assert!((long(normal(m, v as u16)) - 1.0).abs() < 0.02, "{name}"); }
            for t in m.idx.chunks_exact(3) {
                let (_, n, a) = face(m, t);
                let d = [t[0], t[1], t[2]].map(|v| dot(n, normal(m, v)));
                sum += (d[0] + d[1] + d[2]) / 3.0 * a; all += a;
                if d.iter().any(|d| *d < 0.0) { back += a; }
            }
            println!("{name}: normals along their triangles {:.3}, {:.3}% of it lit from behind", sum / all, back / all * 100.0);
            assert!(sum / all > [0.95, 0.92, 0.9][l] && back < all * [0.001, 0.004, 0.004][l], "{name}: {} {}", sum / all, back / all);
        });
    }
    /// where the sand lies in a model's own numbers over a bed that rises by `t` a metre towards `way`, the rock stretched by `st` and set down as
    /// src/gen/place/seaLayout.ts does it: a loose rock by the bed at its middle, a formation by the lowest of that and four places round it (from
    /// `turn`: its own turn is any)
    fn sand(kind: usize, t: f64, way: f64, turn: f64, st: f64) -> impl Fn(V) -> f32 {
        let c = if kind == 0 { 0.08 } else { [0.0, 0.42, 0.24, 0.45][kind] * 0.08 + (0..4).map(|a| -0.35 * t * (a as f64 * 1.571 + turn).cos()).fold(0.0, f64::max) };
        move |p| ((c + t * (p[0] as f64 * way.cos() + p[2] as f64 * way.sin()) / st.sqrt()) / st) as f32
    }
    /// on a bed of up to 15 degrees whichever way it slopes, at every stretch there is: its rim stays in the sand, and next to nothing that looks
    /// down is laid bare at its foot (a block over a soft bed; the old ones: 607, 256, 373 and 24 cm2 of it on a rock a metre long)
    #[test]
    fn stands_in_the_sand() {
        each(|k, l, name, m| {
            let (low, sink) = (all()[k].s.lo[1], if k == 0 { 0.05 } else { 0.0 });
            let (mut least, mut bare) = (f32::MAX, 0.0f32);
            let faces: Vec<_> = m.idx.chunks_exact(3).map(|t| face(m, t)).collect();
            for deg in [0.0f64, 5.0, 10.0, 15.0] { for way in 0..24 { for turn in [0.0, 0.7854] { for st in if k == 0 { [0.85, 1.0, 1.15] } else { [0.8, 1.0, 1.25] } {
                let bed = sand(k, deg.to_radians().tan(), way as f64 / 24.0 * TAU, turn, st);
                let mut under = 0.0;
                for (p, n, a) in &faces {
                    for q in p { if q[1] == low { least = least.min(bed(*q) - low); } }
                    let mid = by(add(add(p[0], p[1]), p[2]), 1.0 / 3.0);
                    if n[1] < -0.85 && mid[1] < 0.0 && mid[1] > bed(mid) { under += a; }
                }
                bare = bare.max(under);
            } } } }
            println!("{name}: its rim at least {least:.3} under the sand, {:.0} cm2 of its underside bare at worst", bare * 1e4);
            assert!(least > 0.01, "{name}: its rim out of the sand by {}", -least);
            assert!(bare < 15e-4, "{name}: {bare} bare");
            // (and under the sand it does not spread: its walls go down where they met it)
            if l == 0 {
                let s = &all()[k].s;
                let wide = m.pos.chunks_exact(3).filter(|p| p[1] < sink - 0.02).map(|p| s.at([p[0], sink, p[2]])).fold(f32::MIN, f32::max);
                println!("{name}: its foot at most {wide:.3} out of its wall at the sand");
                assert!(wide < 0.05, "{name}: its foot spreads by {wide}");
            }
        });
    }
    /// the grid of the tops lies on the shape, reaches as high as the model, and leaves a plant as much room as the old one did
    /// (src/gen/place/seaAmbient.ts topOf: a cell whose four corners are rock, not steeper than 1.2)
    #[test]
    fn tops_are_true() {
        let (n, x0, step) = TOPS;
        for k in 1..4 {
            let (r, t) = (&all()[k], tops(&all()[k].levels[0]));
            let high = t.iter().copied().fold(f32::MIN, f32::max);
            assert!(t.len() == n * n && high <= r.levels[0].top && high > r.levels[0].top - 0.02);
            let mut off: Vec<f32> = (0..n * n).filter(|c| t[*c] > -1e8).map(|c| r.s.at([(x0 + (c % n) as f64 * step) as f32, t[c], (x0 + (c / n) as f64 * step) as f32]).abs()).collect();
            off.sort_by(f32::total_cmp);
            let mut room = 0;
            for j in 1..n - 2 { for i in 1..n - 2 {
                let q = [t[j * n + i], t[j * n + i + 1], t[(j + 1) * n + i], t[(j + 1) * n + i + 1]];
                let steep = (q[1] - q[0]).abs().max((q[2] - q[0]).abs()).max((q[3] - q[1]).abs()).max((q[3] - q[2]).abs()) as f64 / step;
                room += (q.iter().all(|h| *h > -1e8) && steep <= 1.2) as usize;
            } }
            println!("{}: {} places with rock (were {}), room on {room} (was {}), {:.4} off the shape, 95 of 100 within {:.4}", NAMES[k], off.len(), OLD[k].2[0], OLD[k].2[1], off[off.len() / 2], off[off.len() * 95 / 100]);
            assert!(off[off.len() * 95 / 100] < 0.02, "{}: its tops lie off it", NAMES[k]);
            assert!(off.len() * 10 > OLD[k].2[0] * 9 && room * 10 > OLD[k].2[1] * 9);
        }
    }
    /// the same rock at every level: the same outline from above, as high at every place
    #[test]
    fn levels_are_alike() {
        for (k, r) in all().iter().enumerate() {
            let near = tops(&r.levels[0]);
            for l in 1..3 {
                let far = tops(&r.levels[l]);
                let (mut both, mut one, mut off) = (0, 0, 0.0);
                for (a, b) in near.iter().zip(&far) { match (*a > 0.0, *b > 0.0) { (true, true) => { both += 1; off += (a - b).abs(); } (false, false) => {} _ => one += 1 } }
                let (share, off) = (both as f32 / (both + one) as f32, off / both as f32);
                println!("{} {l}: {share:.3} of its outline from above the near one's, {off:.4} off it in height", NAMES[k]);
                assert!(share > [1.0, 0.94, 0.9][l] && off < [0.0, 0.012, 0.022][l], "{} {l}: {share} {off}", NAMES[k]);
            }
        }
    }
    /// the same however it is cut into steps, and none of them much longer than was asked
    #[test]
    fn steps() {
        for (kind, work) in [(0, 700), (0, usize::MAX / 2), (3, 3000)] { assert!(made(kind, work).0.levels == all()[kind].levels, "{} in steps of {work}", NAMES[kind]); }
        for k in 0..4 { let (r, most) = made(k, 8000); println!("{}: its shape felt at {} places, at most {most} in a step", NAMES[k], r.felt()); assert!(most < 11000 && r.felt() < 220000); }
    }
    #[test]
    fn sines() { for k in -4000..4000 { let a = k as f32 * 0.0021; let (s, c) = sincos(a); assert!((s as f64 - (a as f64).sin()).abs() < 1e-7 && (c as f64 - (a as f64).cos()).abs() < 1e-7); } }
}
