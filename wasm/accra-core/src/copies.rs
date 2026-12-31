//! One store of placed things (docs/core/README.md part 5): "fill the list again when the camera has moved or turned" stood in 22 systems, most of them loops in TypeScript over every
//! placement of every loaded chunk, twice (once to count, once to write). Here a system says once what kinds it has (a mesh for each level of detail, how far each goes, how big the thing is and
//! how high it stands) and hands over each chunk's placements; the lists come out of one pass.
//!
//! A list holds first the copies the picture may show, then those out of it whose shadow may fall into it: the main view draws the first `seen`, the sun's shadows all of them.
use accra_view::{List, View, OUT, VIEW};
use wasm_bindgen::prelude::*;

/// floats of a placement before its own: x, y, z (three's axes), the heading's cosine and sine, the size in three ways, the kind
const HEAD: usize = 9;
/// or, where a thing may lean or lie on a slope: its whole matrix (sixteen, three's order) and the kind
const WHOLE: usize = 17;
const LEVELS: usize = 3;

#[derive(Clone, Copy)]
struct Kind {
    /// the mesh of each level, -1 where there is none
    mesh: [i32; LEVELS],
    /// where the first and the second level end, and the last (m, squared)
    ends: [f32; LEVELS],
    /// the middle of the ball round it over its foot, the ball, and the height its shadow is thrown from (0: none), for a size of 1
    lift: f32,
    ball: f32,
    high: f32,
    /// what each level's model is stretched by besides
    stretch: [[f32; 3]; LEVELS],
}

struct Chunk {
    key: f64,
    recs: Vec<f32>,
    /// round all of its placements with what stands there: least and most of x, y, z
    b: [f32; 6],
}

#[wasm_bindgen]
pub struct Copies {
    /// floats of a placement's own, handed on to its mesh as they are
    extra: usize,
    /// records hold whole matrices
    whole: bool,
    /// what the game knocked down, where it stood: x, z, how near (m). Drawn there no more
    lost: Vec<[f32; 3]>,
    kinds: Vec<Kind>,
    chunks: Vec<Chunk>,
    lists: Vec<List>,
    /// whether each casts
    casts: Vec<bool>,
    pub looked: u32,
}

#[wasm_bindgen]
impl Copies {
    #[wasm_bindgen(constructor)]
    pub fn new(extra: usize, whole: bool) -> Copies { Copies { extra, whole, lost: Vec::new(), kinds: Vec::new(), chunks: Vec::new(), lists: Vec::new(), casts: Vec::new(), looked: 0 } }

    /// one more mesh: its number
    pub fn mesh(&mut self, casts: bool) -> u32 { self.lists.push(List::default()); self.casts.push(casts); self.lists.len() as u32 - 1 }

    /// a kind, or that kind other than it was: `meshes` a level (-1 none), `ends` a level (m), `stretch` three a level
    #[allow(clippy::too_many_arguments)]
    pub fn kind(&mut self, id: usize, meshes: &[i32], ends: &[f32], lift: f32, ball: f32, high: f32, stretch: &[f32]) {
        let none = Kind { mesh: [-1; LEVELS], ends: [0.0; LEVELS], lift: 0.0, ball: 0.0, high: 0.0, stretch: [[1.0; 3]; LEVELS] };
        if self.kinds.len() <= id { self.kinds.resize(id + 1, none); }
        let mut k = Kind { lift, ball, high, ..none };
        for l in 0..LEVELS.min(meshes.len()) {
            k.mesh[l] = if (meshes[l] as usize) < self.lists.len() && meshes[l] >= 0 { meshes[l] } else { -1 };
            k.ends[l] = ends[l] * ends[l];
            if stretch.len() >= l * 3 + 3 { k.stretch[l] = [stretch[l * 3], stretch[l * 3 + 1], stretch[l * 3 + 2]]; }
        }
        self.kinds[id] = k;
        for c in 0..self.chunks.len() { self.chunks[c].b = self.round(&self.chunks[c].recs); }
    }

    fn head(&self) -> usize { if self.whole { WHOLE } else { HEAD } }
    /// where a record stands, its size and its kind
    #[inline]
    fn place(whole: bool, r: &[f32]) -> ([f32; 3], f32, usize) {
        if !whole { return ([r[0], r[1], r[2]], r[5].max(r[6]).max(r[7]), r[8] as usize); }
        let s = (0..3).map(|k| r[k * 4] * r[k * 4] + r[k * 4 + 1] * r[k * 4 + 1] + r[k * 4 + 2] * r[k * 4 + 2]).fold(0.0f32, f32::max).sqrt();
        ([r[12], r[13], r[14]], s, r[16] as usize)
    }

    fn round(&self, recs: &[f32]) -> [f32; 6] {
        let mut b = [f32::INFINITY, f32::INFINITY, f32::INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY];
        for r in recs.chunks_exact(self.head() + self.extra) {
            let (at, s, kind) = Self::place(self.whole, r);
            let Some(k) = self.kinds.get(kind) else { continue };
            let (ball, y) = (k.ball * s, at[1] + k.lift * s);
            for (a, v) in [at[0], y, at[2]].into_iter().enumerate() { b[a] = b[a].min(v - ball); b[a + 3] = b[a + 3].max(v + ball); }
            b[1] = b[1].min(y - k.high * s);
        }
        b
    }

    /// a chunk's placements in place of what it had; none: it is gone
    pub fn set(&mut self, key: f64, recs: &[f32]) {
        let at = self.chunks.iter().position(|c| c.key == key);
        if recs.is_empty() { if let Some(i) = at { self.chunks.swap_remove(i); } return; }
        let mut kept = recs.to_vec();
        if !self.lost.is_empty() { Self::without(&mut kept, self.head() + self.extra, self.whole, &self.lost); }
        let c = Chunk { key, b: self.round(&kept), recs: kept };
        match at { Some(i) => self.chunks[i] = c, None => self.chunks.push(c) }
    }

    fn without(recs: &mut Vec<f32>, step: usize, whole: bool, lost: &[[f32; 3]]) {
        let (mut to, n) = (0, recs.len() / step);
        for i in 0..n {
            let (at, _, _) = Self::place(whole, &recs[i * step..(i + 1) * step]);
            if lost.iter().any(|l| (at[0] - l[0]).powi(2) + (at[2] - l[1]).powi(2) < l[2] * l[2]) { continue; }
            if to != i { recs.copy_within(i * step..(i + 1) * step, to * step); }
            to += 1;
        }
        recs.truncate(to * step);
    }
    /// what stood within `near` m of here is down: gone from every list, and from the chunk whenever it comes again
    pub fn lose(&mut self, x: f32, z: f32, near: f32) {
        let l = [x, z, near]; self.lost.push(l); let (step, whole) = (self.head() + self.extra, self.whole);
        for c in &mut self.chunks { if x > c.b[0] - near && x < c.b[3] + near && z > c.b[2] - near && z < c.b[5] + near { Self::without(&mut c.recs, step, whole, &[l]); } }
    }

    /// the lists for this eye (`view`: VIEW floats, viewCull.ts pack; `x`, `y`, `z` the eye itself). `flat`: levels go by the distance over the ground
    pub fn fill(&mut self, view: &[f32], x: f32, y: f32, z: f32, flat: bool) {
        for l in &mut self.lists { l.clear(); }
        if view.len() < VIEW { return; }
        let v = View::of(view);
        let (head, whole) = (self.head(), self.whole);
        let (kinds, lists, casts, step, extra) = (&self.kinds, &mut self.lists, &self.casts, head + self.extra, self.extra);
        let far = kinds.iter().flat_map(|k| (0..LEVELS).filter(|&l| k.mesh[l] >= 0).map(|l| k.ends[l])).fold(0.0f32, f32::max);
        self.looked = 0;
        for c in &self.chunks {
            // (a whole chunk too far, or out of the picture with its shadows)
            let b = &c.b;
            let (dx, dz) = ((b[0] - x).max(x - b[3]).max(0.0), (b[2] - z).max(z - b[5]).max(0.0));
            if dx * dx + dz * dz > far { continue; }
            if v.on {
                let (m, h) = ([(b[0] + b[3]) / 2.0, (b[1] + b[4]) / 2.0, (b[2] + b[5]) / 2.0], [(b[3] - b[0]) / 2.0, (b[4] - b[1]) / 2.0, (b[5] - b[2]) / 2.0]);
                let r = (h[0] * h[0] + h[1] * h[1] + h[2] * h[2]).sqrt();
                if !v.keeps(m[0], m[1], m[2], r, b[4] - b[1]) { continue; }
            }
            for r in c.recs.chunks_exact(step) {
                self.looked += 1;
                let (at, s, kind) = Self::place(whole, r);
                let Some(k) = kinds.get(kind) else { continue };
                let (dx, dy, dz) = (at[0] - x, if flat { 0.0 } else { at[1] - y }, at[2] - z);
                let d = dx * dx + dy * dy + dz * dz;
                let Some(l) = (0..LEVELS).find(|&l| d < k.ends[l]) else { continue };
                if k.mesh[l] < 0 { continue; }
                let mesh = k.mesh[l] as usize;
                let how = v.how(at[0], at[1] + k.lift * s, at[2], k.ball * s, if casts[mesh] { k.high * s } else { 0.0 });
                if how == OUT { continue; }
                let e = &k.stretch[l];
                let m = if whole { let mut m: [f32; 16] = r[..16].try_into().unwrap(); for c in 0..3 { for a in 0..3 { m[c * 4 + a] *= e[c]; } } m } else {
                let (co, si) = (r[3], r[4]);
                let (sx, sy, sz) = (r[5] * e[0], r[6] * e[1], r[7] * e[2]);
                [co * sx, 0.0, -si * sx, 0.0, 0.0, sy, 0.0, 0.0, si * sz, 0.0, co * sz, 0.0, r[0], r[1], r[2], 1.0] };
                lists[mesh].add(how, &m, &r[head..head + extra]);
            }
        }
        for l in lists.iter_mut() { l.close(); }
    }

    pub fn count(&self, mesh: usize) -> u32 { self.lists[mesh].count() }
    pub fn seen(&self, mesh: usize) -> u32 { self.lists[mesh].seen }
    pub fn mats_ptr(&self, mesh: usize) -> *const f32 { self.lists[mesh].mats.as_ptr() }
    pub fn own_ptr(&self, mesh: usize) -> *const f32 { self.lists[mesh].own.as_ptr() }
    pub fn placed(&self) -> u32 { self.chunks.iter().map(|c| (c.recs.len() / (self.head() + self.extra)) as u32).sum() }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// looking along -z from the origin, 45 degrees to each side, the sun in the west: shadows fall east
    fn view(margin: f32) -> Vec<f32> {
        let q = std::f32::consts::FRAC_1_SQRT_2;
        let mut v = vec![margin, 0.0, 1.7, 0.0, 1.0, 0.0, 1.0, 30.0, 120.0];
        for p in [[q, 0.0, -q, 0.0], [-q, 0.0, -q, 0.0], [0.0, q, -q, 0.0], [0.0, -q, -q, 0.0], [0.0, 0.0, -1.0, 0.0], [0.0, 0.0, 1.0, 1e4]] { v.extend(p); }
        v
    }
    fn rec(x: f32, z: f32, s: f32, kind: f32, own: f32) -> Vec<f32> { vec![x, 0.0, z, 1.0, 0.0, s, s, s, kind, own] }

    #[test]
    fn levels_view_and_casters() {
        let mut c = Copies::new(1, false);
        let (near, far) = (c.mesh(true), c.mesh(false));
        c.kind(0, &[near as i32, far as i32, -1], &[50.0, 200.0, 0.0], 1.0, 1.0, 2.0, &[]);
        let mut r = rec(0.0, -40.0, 1.0, 0.0, 7.0);
        for (x, z, o) in [(0.0, -100.0, 8.0), (0.0, -300.0, 9.0), (0.0, 45.0, 10.0), (-36.0, -32.0, 11.0), (-41.5, 38.0, 12.0), (3.0, 20.0, 13.0)] { r.extend(rec(x, z, 1.0, 0.0, o)); }
        c.set(1.0, &r);
        c.fill(&view(4.0), 0.0, 1.7, 0.0, true);
        // in front near; close behind (kept whichever way one looks); then beside the picture with its shadow in it
        assert_eq!((c.count(0), c.seen(0)), (3, 2));
        assert_eq!(c.lists[0].own, vec![7.0, 13.0, 11.0]);
        assert_eq!((c.count(1), c.seen(1), c.lists[1].own.clone()), (1, 1, vec![8.0]));
        // no culling by view: all in reach
        c.fill(&view(0.0), 0.0, 1.7, 0.0, true);
        assert_eq!((c.count(0), c.count(1)), (4, 2));
        c.set(1.0, &[]);
        c.fill(&view(4.0), 0.0, 1.7, 0.0, true);
        assert_eq!((c.count(0), c.count(1), c.placed()), (0, 0, 0));
    }

    /// a record with its whole matrix comes out as it went in, and what is knocked down stays away
    #[test]
    fn whole_matrices_and_what_is_lost() {
        let mut c = Copies::new(1, true);
        let a = c.mesh(true); c.kind(0, &[a as i32], &[100.0], 0.0, 1.0, 1.0, &[]);
        let mut r: Vec<f32> = vec![0.0, 2.0, 0.0, 0.0, -2.0, 0.0, 0.0, 0.0, 0.0, 0.0, 2.0, 0.0, 1.0, 0.5, -20.0, 1.0, 0.0, 5.0];
        let one = r.clone(); r.extend(&one); r[18 + 12] = 9.0;
        c.set(1.0, &r); c.fill(&view(4.0), 0.0, 1.7, 0.0, true);
        assert_eq!((c.count(0), &c.lists[0].mats[..16]), (2, &one[..16]));
        c.lose(9.2, -20.1, 0.6); c.fill(&view(4.0), 0.0, 1.7, 0.0, true);
        assert_eq!((c.count(0), c.lists[0].mats[12]), (1, 1.0));
        c.set(1.0, &r); c.fill(&view(4.0), 0.0, 1.7, 0.0, true);
        assert_eq!(c.count(0), 1);
    }

    /// leaving whole chunks out never changes a list
    #[test]
    fn chunks_left_out_hold_nothing_kept() {
        let mut s = 7u32;
        let mut rnd = || { s = s.wrapping_mul(1664525).wrapping_add(1013904223); (s >> 8) as f32 / 16777216.0 };
        let (mut many, mut one) = (Copies::new(0, false), Copies::new(0, false));
        for c in [&mut many, &mut one] { let (a, b) = (c.mesh(true), c.mesh(true)); c.kind(0, &[a as i32, b as i32], &[60.0, 500.0], 2.0, 3.0, 5.0, &[1.0, 1.0, 1.0, 2.0, 0.5, 2.0]); }
        let mut all = Vec::new();
        for k in 0..64 {
            let (cx, cz) = ((k % 8) as f32 * 150.0 - 600.0, (k / 8) as f32 * 150.0 - 600.0);
            let r: Vec<f32> = (0..40).flat_map(|_| { let mut r = rec(cx + rnd() * 150.0, cz + rnd() * 150.0, 0.5 + rnd(), 0.0, 0.0); r.pop(); r }).collect();
            many.set(k as f64, &r); all.extend(r);
        }
        // (one chunk is as wide as the city: never left out)
        one.set(0.0, &all);
        for margin in [0.0, 4.0] {
            many.fill(&view(margin), 0.0, 1.7, 0.0, true); one.fill(&view(margin), 0.0, 1.7, 0.0, true);
            for m in 0..2 {
                assert_eq!((many.count(m), many.seen(m)), (one.count(m), one.seen(m)));
                assert!(many.count(m) > 5, "{}", many.count(m));
                let sum = |c: &Copies| c.lists[m].mats.iter().map(|&v| v as f64).sum::<f64>();
                assert!((sum(&many) - sum(&one)).abs() < 1e-2);
            }
        }
        assert!(many.looked < one.looked / 2);
    }
}
