//! Which signs are drawn at which level, and which face layer each shows. The signs come in lists (a road chunk's, the
//! junctions', the editor's), packed as records of REC floats; `select` (when the lists or the view changed, or the camera
//! has moved: src/render/signs/signs.ts) walks them once, a few hundred, and writes each shape and level's instances
//! (its matrix, its face and its age) into buffers the page copies through views of this memory. Faces with lettering
//! have layers of two kinds (0 boards, 1 street names), given out by the text they show and taken back from the one shown
//! longest ago; never from one shown in the same pass. What must be drawn into a layer is listed in `asked`.
use std::collections::HashMap;
use wasm_bindgen::prelude::*;

/// a record: x, y, foot's height, heading (radians clockwise from north: the way its face looks), shape, fixed design
/// (-1 none), text (an id, -1 none), ground colour, age (0 new to 1 worn out; under 0: its own, from where it stands),
/// hidden (1: knocked down)
pub const REC: usize = 10;
/// an instance: its matrix (16), then its layer (-1: the plain ground), ground colour, seed, age
pub const INST: usize = 20;
pub const SHAPES: usize = 10;
const NAME: usize = 4;
const BOARD: usize = 5;
const OVERHEAD: usize = 7;

struct Layers {
    /// the text each layer shows (-1 none), when it was last shown, whether its picture is in
    text: Vec<i32>,
    used: Vec<u32>,
    ready: Vec<bool>,
}
impl Layers {
    fn new(n: usize) -> Layers {
        Layers { text: vec![-1; n], used: vec![0; n], ready: vec![false; n] }
    }
    /// the layer for `text` now, or -1 while it is being drawn or none is free
    fn of(&mut self, text: i32, pass: u32, kind: u32, asked: &mut Vec<u32>) -> f32 {
        if let Some(k) = self.text.iter().position(|&t| t == text) {
            self.used[k] = pass;
            return if self.ready[k] { k as f32 } else { -1.0 };
        }
        let Some(k) = (0..self.text.len()).filter(|&k| self.used[k] != pass).min_by_key(|&k| self.used[k]) else { return -1.0 };
        (self.text[k], self.used[k], self.ready[k]) = (text, pass, false);
        asked.extend_from_slice(&[kind, k as u32, text as u32]);
        -1.0
    }
}

#[wasm_bindgen]
pub struct Signs {
    lists: HashMap<u32, Vec<f32>>,
    /// lists drawn however far (the chunks': they come and go with their chunk); the others within the range
    near_only: HashMap<u32, bool>,
    order: Vec<u32>,
    /// each shape's sphere about its foot: its centre's height, its radius with the centre's offset, its top
    sphere: Vec<f32>,
    out: Vec<Vec<f32>>,
    counts: Vec<u32>,
    layers: [Layers; 2],
    asked: Vec<u32>,
    pass: u32,
}

/// 0..1 from where a sign stands: the same every time
fn seed(x: f32, y: f32) -> f32 {
    let (a, b) = ((x * 100.0).round() as i32 as u32, (y * 100.0).round() as i32 as u32);
    let mut h = a.wrapping_mul(0x27d4_eb2d) ^ b.wrapping_mul(0x1656_67b1);
    h ^= h >> 15;
    h = h.wrapping_mul(0x2c1b_3c6d);
    h ^= h >> 12;
    h = h.wrapping_mul(0x297a_2d39);
    h ^= h >> 15;
    (h & 0xff_ffff) as f32 / 16_777_216.0
}

/// src/render/viewCull.ts pack's numbers, and its `keeps`
struct View<'a>(&'a [f32]);
impl View<'_> {
    fn sees(&self, x: f32, y: f32, z: f32, r: f32) -> bool {
        self.0[9..33].chunks_exact(4).all(|p| p[0] * x + p[1] * y + p[2] * z + p[3] >= -r)
    }
    fn keeps(&self, x: f32, y: f32, z: f32, r: f32, h: f32) -> bool {
        let v = self.0;
        if v[0] <= 0.0 {
            return true;
        }
        let (dx, dy, dz, n) = (x - v[1], y - v[2], z - v[3], v[7] + r);
        if dx * dx + dy * dy + dz * dz < n * n || self.sees(x, y, z, r) {
            return true;
        }
        if h <= 0.0 || v[6] < 0.5 {
            return false;
        }
        let (mut ox, mut oz) = (v[4] * h, v[5] * h);
        let len = ox.hypot(oz);
        if len > v[8] {
            (ox, oz) = (ox * v[8] / len, oz * v[8] / len);
        }
        self.sees(x + ox * 0.5, y - h * 0.5, z + oz * 0.5, r + (len.min(v[8]) + h) * 0.5)
    }
}

#[wasm_bindgen]
impl Signs {
    /// `sphere`: three floats a shape; `boards`, `names`: layers of each kind
    #[wasm_bindgen(constructor)]
    pub fn new(sphere: &[f32], boards: u32, names: u32) -> Signs {
        Signs {
            lists: HashMap::new(), near_only: HashMap::new(), order: Vec::new(), sphere: sphere.to_vec(), out: vec![Vec::new(); SHAPES * 2], counts: vec![0; SHAPES * 2],
            layers: [Layers::new(boards as usize), Layers::new(names as usize)], asked: Vec::new(), pass: 0,
        }
    }

    /// a list's records, replacing what it had (empty: none); `ranged`: only within the range
    pub fn set(&mut self, id: u32, recs: &[f32], ranged: bool) {
        self.order.retain(|&k| k != id);
        self.lists.remove(&id);
        if recs.is_empty() {
            return;
        }
        self.lists.insert(id, recs.to_vec());
        self.near_only.insert(id, ranged);
        self.order.push(id);
    }
    pub fn list_ptr(&mut self, id: u32) -> *mut f32 {
        self.lists.get_mut(&id).map_or(std::ptr::null_mut(), |l| l.as_mut_ptr())
    }
    pub fn list_len(&self, id: u32) -> u32 {
        self.lists.get(&id).map_or(0, |l| l.len() as u32)
    }

    /// The signs drawn from (x, y) (local metres): `near` m of full detail, faces with lettering to `lettered` m, the
    /// ranged lists to `range` m. Whether a face is still wanted is told by `asked_len`.
    pub fn select(&mut self, view: &[f32], x: f32, y: f32, near: f32, lettered: f32, range: f32) {
        self.pass += 1;
        self.asked.clear();
        self.out.iter_mut().for_each(|o| o.clear());
        let vw = View(view);
        // (two walks: the near ones have the layers before the far)
        for far in [false, true] {
            for id in &self.order {
                let ranged = self.near_only[id];
                for r in self.lists[id].chunks_exact(REC) {
                    let (dx, dy) = (r[0] - x, r[1] - y);
                    let d2 = dx * dx + dy * dy;
                    if (d2 >= near * near) != far || r[9] > 0.5 || (ranged && d2 > range * range) {
                        continue;
                    }
                    let shape = (r[4] as usize).min(SHAPES - 1);
                    let s = &self.sphere[shape * 3..shape * 3 + 3];
                    if !vw.keeps(r[0], r[2] + s[0], -r[1], s[1], if far { 0.0 } else { s[2] }) {
                        continue;
                    }
                    let sd = seed(r[0], r[1]);
                    // (most are worn, a few new, a few in ruins)
                    let age = if r[8] >= 0.0 { r[8] } else { 0.18 + 0.72 * (sd * 7.13).fract().powf(1.25) };
                    let layer = if r[6] < 0.0 { r[5] } else if d2 < lettered * lettered {
                        let k = if shape == NAME { 1 } else { 0 };
                        self.layers[k].of(r[6] as i32, self.pass, k as u32, &mut self.asked)
                    } else { -1.0 };
                    // a post never stands quite straight: up to 1.4 degrees, 3 for the worst; a mast is bolted down
                    let lean = if shape == OVERHEAD { 0.0 } else { (0.008 + 0.03 * age * age) * if shape >= BOARD && shape <= OVERHEAD { 0.6 } else { 1.0 } };
                    let (la, lb) = (((sd * 31.7).fract() - 0.5) * 2.0 * lean, ((sd * 57.3).fract() - 0.5) * 2.0 * lean);
                    let (sn, cs) = (-r[3]).sin_cos();
                    // turned about the vertical, then its top pushed over by (la, lb) along x and z
                    let o = &mut self.out[far as usize * SHAPES + shape];
                    o.extend_from_slice(&[
                        cs, -la * cs + lb * sn, -sn, 0.0,
                        la, 1.0, lb, 0.0,
                        sn, -la * sn - lb * cs, cs, 0.0,
                        r[0], r[2], -r[1], 1.0,
                        layer, r[7], sd, age,
                    ]);
                }
            }
        }
        for (c, o) in self.counts.iter_mut().zip(&self.out) {
            *c = (o.len() / INST) as u32;
        }
    }
    /// instances of shape `s` at level `l` (0 near, 1 far)
    pub fn count(&self, l: usize, s: usize) -> u32 {
        self.counts[l * SHAPES + s]
    }
    pub fn out_ptr(&self, l: usize, s: usize) -> *const f32 {
        self.out[l * SHAPES + s].as_ptr()
    }
    /// what to draw: (kind, layer, text) each
    pub fn asked(&self) -> Vec<u32> {
        self.asked.clone()
    }
    /// a layer's picture is in: shown from the next `select` on (false: the layer shows another text by now)
    pub fn drawn(&mut self, kind: usize, layer: usize, text: i32) -> bool {
        let l = &mut self.layers[kind];
        let same = l.text[layer] == text;
        l.ready[layer] |= same;
        same
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn rec(x: f32, y: f32, shape: f32, text: f32) -> [f32; REC] {
        [x, y, 0.0, 0.0, shape, -1.0, text, 0.0, -1.0, 0.0]
    }
    #[test]
    fn layers_go_round_and_never_from_one_in_view() {
        let mut s = Signs::new(&[1.5, 3.0, 4.0].repeat(SHAPES), 2, 1);
        let v = [0.0f32; 33];
        let l: Vec<f32> = [rec(0.0, 5.0, 5.0, 1.0), rec(0.0, 9.0, 6.0, 2.0), rec(0.0, 12.0, 5.0, 3.0), rec(4.0, 0.0, 4.0, 9.0), rec(0.0, 90.0, 5.0, 4.0)].concat();
        s.set(1, &l, true);
        s.select(&v, 0.0, 0.0, 50.0, 60.0, 700.0);
        assert_eq!(s.asked(), vec![0, 0, 1, 0, 1, 2, 1, 0, 9], "two boards and the name; no layer left for the third");
        assert_eq!((s.count(0, 5), s.count(0, 6), s.count(1, 5)), (2, 1, 1));
        assert!(s.drawn(0, 0, 1) && !s.drawn(0, 1, 7));
        s.select(&v, 0.0, 0.0, 50.0, 60.0, 700.0);
        assert!(s.asked().is_empty());
        assert_eq!(s.out[5][16], 0.0);
        assert_eq!(s.out[6][16], -1.0);
        // far on, the first gives its layer up
        s.select(&v, 0.0, 95.0, 50.0, 60.0, 700.0);
        assert_eq!(&s.asked()[..3], &[0, 0, 4]);
        s.set(1, &[], true);
        s.select(&v, 0.0, 0.0, 50.0, 60.0, 700.0);
        assert_eq!(s.count(0, 5), 0);
    }
}
