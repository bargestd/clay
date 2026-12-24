//! The balconies' instance lists, chosen in a worker (src/workers/balcony.worker.ts) so the page's main thread holds
//! no balcony and walks none (Kobina, 12 Dec 2026: what can move to Rust and wasm, moves). The building detail job's
//! parts (balcony.rs: seven lists of REC-float records and an index of IDX floats a balcony) come here a chunk at a
//! time; when the camera has moved or the view changed, `select` picks the balconies in range and in view and copies
//! their runs into one output, a region a mesh at fixed places, which the page hands to WebGL as it is.
//!
//! The rules are those the page used (src/render/balconies.ts): a balcony is taken within `far` of the camera and when
//! the view keeps it (src/render/viewCull.ts `keeps`, with its height 3 m for the shadow); its fine parts (balusters,
//! bars, slats) only within `fine`, the cards that stand for them only beyond 0.85 `fine`.
//!
//! Cost: a pass over the loaded balconies' index (18 floats each) and a copy of the chosen runs, twice nothing else;
//! no allocation once the output has grown to the caps the page asks for.

use crate::balcony::{IDX, LISTS, REC};
use wasm_bindgen::prelude::*;

/// the meshes (src/render/balconies.ts M_*): coarse box, fine box, coarse lathe, fine lathe, card, glass
pub const MESHES: usize = 6;
/// the list each goes to
const MESH_OF: [usize; LISTS] = [0, 1, 2, 3, 4, 4, 5];
/// the request: camera x, y (north), h; far, fine; the view (viewCull): margin, cx, cy, cz, sx, sz, sun on,
/// near keep, shadow max, then six planes (nx, ny, nz, d)
pub const P_LEN: usize = 14 + 24;

struct Chunk {
    key: u32,
    lists: [Vec<f32>; LISTS],
    index: Vec<f32>,
}

#[wasm_bindgen]
pub struct BalconySelect {
    chunks: Vec<Chunk>,
    out: Vec<f32>,
    caps: [usize; MESHES],
    base: [usize; MESHES],
    counts: [u32; MESHES],
    balconies: u32,
}

#[wasm_bindgen]
impl BalconySelect {
    #[wasm_bindgen(constructor)]
    pub fn new() -> BalconySelect {
        BalconySelect { chunks: Vec::new(), out: Vec::new(), caps: [0; MESHES], base: [0; MESHES], counts: [0; MESHES], balconies: 0 }
    }

    /// a chunk's parts (replacing what the key had)
    #[allow(clippy::too_many_arguments)]
    pub fn add(&mut self, key: u32, l0: Vec<f32>, l1: Vec<f32>, l2: Vec<f32>, l3: Vec<f32>, l4: Vec<f32>, l5: Vec<f32>, l6: Vec<f32>, index: Vec<f32>) {
        self.remove(key);
        self.chunks.push(Chunk { key, lists: [l0, l1, l2, l3, l4, l5, l6], index });
    }

    pub fn remove(&mut self, key: u32) {
        if let Some(i) = self.chunks.iter().position(|c| c.key == key) {
            self.chunks.swap_remove(i);
        }
    }

    /// the records each mesh's region holds: the page's buffers are this size
    pub fn set_caps(&mut self, caps: &[u32]) {
        let mut at = 0;
        for k in 0..MESHES {
            self.caps[k] = caps[k] as usize;
            self.base[k] = at;
            at += self.caps[k] * REC;
        }
        self.out.resize(at, 0.0);
    }

    /// Choose and copy. Returns false (and copies nothing) when a mesh would need more than its cap: `count(k)` then
    /// says how many, for the page to grow its buffers and ask again.
    pub fn select(&mut self, p: &[f32]) -> bool {
        if p.len() < P_LEN {
            return false;
        }
        let mut n = [0usize; MESHES];
        let nb = self.walk(p, &mut n, false);
        for k in 0..MESHES {
            self.counts[k] = n[k] as u32;
        }
        self.balconies = nb;
        if (0..MESHES).any(|k| n[k] > self.caps[k]) {
            return false;
        }
        let mut n = [0usize; MESHES];
        self.walk(p, &mut n, true);
        true
    }

    pub fn count(&self, k: usize) -> u32 { self.counts[k] }
    pub fn balconies(&self) -> u32 { self.balconies }
    pub fn out_ptr(&self) -> *const f32 { self.out.as_ptr() }
    pub fn out_len(&self) -> usize { self.out.len() }

    /// the balconies held within `r` of (x, y): each its centre, height, radius, distance, its first record (x, y,
    /// heading, length, depth) and its count in every list (the look tool: tools/looks/balconies.mjs)
    pub fn near(&self, x: f32, y: f32, r: f32) -> Vec<f32> {
        let mut o = Vec::new();
        for c in &self.chunks {
            for b in c.index.chunks_exact(IDX) {
                let d = (b[0] - x).hypot(b[1] - y);
                if d > r {
                    continue;
                }
                let s0 = b[4] as usize * REC;
                let l = &c.lists[0];
                o.extend_from_slice(&[b[0], b[1], b[2], b[3], d]);
                if s0 + 7 <= l.len() {
                    o.extend_from_slice(&[l[s0], l[s0 + 1], l[s0 + 3], l[s0 + 4], l[s0 + 6]]);
                } else {
                    o.extend_from_slice(&[0.0; 5]);
                }
                for k in 0..LISTS {
                    o.push(b[5 + 2 * k]);
                }
            }
        }
        o
    }
}

impl Default for BalconySelect {
    fn default() -> Self { Self::new() }
}

impl BalconySelect {
    /// one pass: count (and with `copy`, copy) the runs of the balconies kept; returns the balconies kept
    fn walk(&mut self, p: &[f32], n: &mut [usize; MESHES], copy: bool) -> u32 {
        let (x, y, h, far, fine) = (p[0], p[1], p[2], p[3], p[4]);
        let view = View::of(&p[5..]);
        let mut nb = 0;
        let out = &mut self.out;
        for c in &self.chunks {
            for b in c.index.chunks_exact(IDX) {
                let (bx, by, bh, r) = (b[0], b[1], b[2], b[3]);
                let d = ((bx - x) * (bx - x) + (by - y) * (by - y) + (bh - h) * (bh - h)).sqrt();
                if d - r > far {
                    continue;
                }
                // (three's axes: x east, y up, z south)
                if !view.keeps(bx, bh, -by, r, 3.0) {
                    continue;
                }
                nb += 1;
                let near = d - r < fine;
                let beyond = d + r > fine * 0.85;
                for l in 0..LISTS {
                    let cnt = b[5 + 2 * l] as usize;
                    if cnt == 0 || ((l == 1 || l == 3) && !near) || (l == 5 && !beyond) {
                        continue;
                    }
                    let k = MESH_OF[l];
                    if copy {
                        let s0 = b[4 + 2 * l] as usize * REC;
                        let o = self.base[k] + n[k] * REC;
                        out[o..o + cnt * REC].copy_from_slice(&c.lists[l][s0..s0 + cnt * REC]);
                    }
                    n[k] += cnt;
                }
            }
        }
        nb
    }
}

/// src/render/viewCull.ts's view, as numbers
struct View {
    on: bool,
    c: [f32; 3],
    sx: f32,
    sz: f32,
    sun: bool,
    near_keep: f32,
    shadow_max: f32,
    pl: [f32; 24],
}

impl View {
    fn of(v: &[f32]) -> View {
        let mut pl = [0.0; 24];
        pl.copy_from_slice(&v[9..33]);
        View { on: v[0] > 0.0, c: [v[1], v[2], v[3]], sx: v[4], sz: v[5], sun: v[6] > 0.5, near_keep: v[7], shadow_max: v[8], pl }
    }

    fn sees(&self, x: f32, y: f32, z: f32, r: f32) -> bool {
        self.pl.chunks_exact(4).all(|p| p[0] * x + p[1] * y + p[2] * z + p[3] >= -r)
    }

    /// viewCull.keeps: in the view or near, or its shadow can fall in the view
    fn keeps(&self, x: f32, y: f32, z: f32, r: f32, h: f32) -> bool {
        if !self.on {
            return true;
        }
        let (dx, dy, dz, n) = (x - self.c[0], y - self.c[1], z - self.c[2], self.near_keep + r);
        if dx * dx + dy * dy + dz * dz < n * n || self.sees(x, y, z, r) {
            return true;
        }
        if h <= 0.0 || !self.sun {
            return false;
        }
        let (mut ox, mut oz) = (self.sx * h, self.sz * h);
        let len = ox.hypot(oz);
        if len > self.shadow_max {
            ox *= self.shadow_max / len;
            oz *= self.shadow_max / len;
        }
        self.sees(x + ox / 2.0, y - h / 2.0, z + oz / 2.0, r + len.min(self.shadow_max) / 2.0 + h / 2.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rec(x: f32) -> Vec<f32> {
        let mut r = vec![0.0; REC];
        r[0] = x;
        r
    }

    #[test]
    fn picks_by_range_and_fine() {
        let mut s = BalconySelect::new();
        // one balcony at (100, 0): a slab in list 0, a baluster in list 3, a card in list 5
        let mut idx = vec![0.0; IDX];
        idx[0] = 100.0;
        idx[3] = 2.0;
        idx[5] = 1.0; // list 0: start 0, count 1
        idx[11] = 1.0; // list 3
        idx[15] = 1.0; // list 5
        s.add(7, rec(1.0), vec![], vec![], rec(2.0), vec![], rec(3.0), vec![], idx);
        s.set_caps(&[4, 4, 4, 4, 4, 4]);
        let mut p = vec![0.0; P_LEN];
        p[3] = 400.0; // far
        p[4] = 60.0; // fine: 100 m out, the baluster is not drawn, its card is
        assert!(s.select(&p));
        assert_eq!((s.count(0), s.count(3), s.count(4)), (1, 0, 1));
        assert_eq!(s.out[s.base[4]], 3.0);
        p[4] = 200.0; // fine: the baluster, no card
        assert!(s.select(&p));
        assert_eq!((s.count(0), s.count(3), s.count(4)), (1, 1, 0));
        assert_eq!(s.out[s.base[3]], 2.0);
        p[3] = 50.0; // out of range
        assert!(s.select(&p));
        assert_eq!(s.balconies(), 0);
        s.set_caps(&[0, 4, 4, 4, 4, 4]);
        p[3] = 400.0;
        assert!(!s.select(&p));
        assert_eq!(s.count(0), 1);
        s.remove(7);
        assert!(s.select(&p));
        assert_eq!(s.balconies(), 0);
    }
}
