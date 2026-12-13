//! live.ts's helpers for making a garment: `Cells` (points into cells of a size, for the near ones about a place) and
//! `Heap` (a binary heap of (key, vertex)), each the same order as the TypeScript's: a cell's points in the order they
//! were added, the cells about a place in i, j, k order, the heap's pops as its sift-up and sift-down make them.
use crate::jsmath::key_bits;
use std::collections::HashMap;
use std::hash::{BuildHasherDefault, Hasher};

/// a small fast hasher for integer keys (rustc's FxHasher): SipHash is slow on integers, and nothing here is keyed
/// by anyone's input but the page's own meshes
#[derive(Default, Clone, Copy)]
pub struct Fx(u64);
impl Hasher for Fx {
    #[inline]
    fn finish(&self) -> u64 {
        self.0
    }
    #[inline]
    fn write(&mut self, bytes: &[u8]) {
        for &b in bytes {
            self.write_u64(b as u64);
        }
    }
    #[inline]
    fn write_u64(&mut self, i: u64) {
        self.0 = (self.0.rotate_left(5) ^ i).wrapping_mul(0x51_7c_c1_b7_27_22_0a_95);
    }
    #[inline]
    fn write_u32(&mut self, i: u32) {
        self.write_u64(i as u64);
    }
    #[inline]
    fn write_usize(&mut self, i: usize) {
        self.write_u64(i as u64);
    }
}
pub type FxMap<K, V> = HashMap<K, V, BuildHasherDefault<Fx>>;
pub type FxSet<K> = std::collections::HashSet<K, BuildHasherDefault<Fx>>;

/// a cell's key: `${i},${j},${k}` as the TypeScript's (−0 is "0", every NaN "NaN")
#[inline]
fn key(i: f64, j: f64, k: f64) -> [u64; 3] {
    [key_bits(i), key_bits(j), key_bits(k)]
}

/// points into cells of `size` (live.ts Cells)
pub struct Cells {
    size: f64,
    m: FxMap<[u64; 3], Vec<u32>>,
}
impl Cells {
    pub fn new(size: f64) -> Cells {
        Cells { size, m: FxMap::default() }
    }
    #[inline]
    pub fn add(&mut self, v: u32, x: f64, y: f64, z: f64) {
        let s = self.size;
        let k = key((x / s).floor(), (y / s).floor(), (z / s).floor());
        self.m.entry(k).or_default().push(v);
    }
    /// `v` in every cell its box (lo..hi) meets
    pub fn add_box(&mut self, v: u32, lo: &[f64; 3], hi: &[f64; 3]) {
        let s = self.size;
        let (i1, j1, k1) = ((hi[0] / s).floor(), (hi[1] / s).floor(), (hi[2] / s).floor());
        let mut i = (lo[0] / s).floor();
        while i <= i1 {
            let mut j = (lo[1] / s).floor();
            while j <= j1 {
                let mut k = (lo[2] / s).floor();
                while k <= k1 {
                    self.m.entry(key(i, j, k)).or_default().push(v);
                    k += 1.0;
                }
                j += 1.0;
            }
            i += 1.0;
        }
    }
    /// each point in the cells within `r` of the place's
    #[inline]
    pub fn near(&self, x: f64, y: f64, z: f64, r: i32, mut f: impl FnMut(u32)) {
        let s = self.size;
        let (ci, cj, ck) = ((x / s).floor(), (y / s).floor(), (z / s).floor());
        for i in -r..=r {
            for j in -r..=r {
                for k in -r..=r {
                    if let Some(vs) = self.m.get(&key(ci + i as f64, cj + j as f64, ck + k as f64)) {
                        for &v in vs {
                            f(v);
                        }
                    }
                }
            }
        }
    }
}

/// a binary heap of (key, vertex) (live.ts Heap)
pub struct Heap {
    k: Vec<f64>,
    v: Vec<i32>,
    pub size: usize,
}
impl Heap {
    pub fn new(cap: usize) -> Heap {
        let c = cap.max(16);
        Heap { k: vec![0.0; c], v: vec![0; c], size: 0 }
    }
    pub fn push(&mut self, key: f64, val: i32) {
        if self.size == self.k.len() {
            let n = 2 * self.size;
            self.k.resize(n, 0.0);
            self.v.resize(n, 0);
        }
        let mut i = self.size;
        self.size += 1;
        while i > 0 {
            let p = (i - 1) >> 1;
            if self.k[p] <= key {
                break;
            }
            self.k[i] = self.k[p];
            self.v[i] = self.v[p];
            i = p;
        }
        self.k[i] = key;
        self.v[i] = val;
    }
    pub fn pop(&mut self) -> (f64, i32) {
        let top = (self.k[0], self.v[0]);
        self.size -= 1;
        let key = self.k[self.size];
        let val = self.v[self.size];
        let mut i = 0;
        loop {
            let l = 2 * i + 1;
            let r = l + 1;
            if l >= self.size {
                break;
            }
            let m = if r < self.size && self.k[r] < self.k[l] { r } else { l };
            if self.k[m] >= key {
                break;
            }
            self.k[i] = self.k[m];
            self.v[i] = self.v[m];
            i = m;
        }
        self.k[i] = key;
        self.v[i] = val;
        top
    }
}
