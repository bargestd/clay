//! hm08's triangles hashed on a lattice and roots bound to the closest of them: src/human/hair/fit.ts SkinIndex (its
//! cells, `bind`), closestBary and triNormal, with grow.ts's restOf (the cards' rest: the bound kept) and onTheSkin
//! (the strands' roots put on the skin), ported bit for bit.
//!
//! The same answers as the TypeScript, to the bit:
//! - the arithmetic is f64 in the TypeScript's order (a sum of three is ((a + b) + c)); f32 only where it stores into a
//!   Float32Array (the bindings' barycentrics and lifts) and where it reads one (the base places, the roots);
//! - the cells are the TypeScript's Map, keyed by its own key (`key`, an integer as the TypeScript's number is, with the
//!   same collisions past ±512 cells), each cell's triangles in the order they were pushed (ascending: the build runs
//!   the triangles in order), and they are searched in its order: rings out from the root's cell, each ring's cells in
//!   the loops' order (i, then j, then k), a triangle that is only as near as the best kept losing (`d < bestD`);
//! - the search skips only what cannot change that answer: cells outside the box of cells that hold triangles, where no
//!   key can stand for another cell (j and k within ±512, which makes the key one cell's alone). Anything else (a root
//!   5 m off) runs the TypeScript's loop as written, on the map;
//! - what carries over in the TypeScript carries over here: `best` from the last root found, for a root that finds none
//!   with no reach (it takes triangle 0, as the TypeScript does); an unbound root's triangle, barycentrics and vertex
//!   left 0 (a new typed array's);
//! - Math.hypot is V8's (js.rs), `|| 1` takes 0 and NaN, Math.min is JavaScript's.
use crate::js::{hypot3, min, or1};

/// the lattice's step (m): SkinIndex's `cell`
pub const CELL: f64 = 0.01;

#[cfg(feature = "probe")]
pub static mut HITS: [u64; 32] = [0; 32];
macro_rules! hit {
    ($i:expr) => {
        #[cfg(feature = "probe")]
        // SAFETY: single-threaded wasm (the harness only)
        unsafe {
            (*std::ptr::addr_of_mut!(crate::skin::HITS))[$i] += 1;
        }
    };
}
pub(crate) use hit;

/// probe slots
#[allow(dead_code)]
pub mod at {
    pub const CB_A: usize = 0;
    pub const CB_B: usize = 1;
    pub const CB_AB: usize = 2;
    pub const CB_C: usize = 3;
    pub const CB_AC: usize = 4;
    pub const CB_BC: usize = 5;
    pub const CB_FACE: usize = 6;
    pub const ROOT: usize = 7;
    pub const UNBOUND: usize = 8;
    pub const FALLBACK_T0: usize = 9;
    pub const SLOW_RING: usize = 10;
    pub const FAST_RING: usize = 11;
    pub const NONFINITE_CELL: usize = 12;
    pub const CLOSER: usize = 13;
    pub const NOT_CLOSER: usize = 14;
    pub const STOP_SET: usize = 15;
    pub const ALL_RINGS: usize = 16;
    pub const LIFT_UNDER: usize = 17;
    pub const ONSKIN_SET: usize = 18;
    pub const ONSKIN_LASH: usize = 19;
    pub const REST_DROPPED: usize = 20;
    pub const VTX_A: usize = 21;
    pub const VTX_B: usize = 22;
    pub const VTX_C: usize = 23;
    pub const NORMAL_ZERO: usize = 24;
    pub const NEAR_SHIFT: usize = 25;
    pub const NEAR_SKIP: usize = 26;
    pub const NEAR_NULL: usize = 27;
    pub const SKIP_SEEN: usize = 28;
    pub const SKIP_FAR: usize = 29;
}

/// SkinIndex.key: a cell's key, as the TypeScript's number
#[inline(always)]
fn key(i: i64, j: i64, k: i64) -> i64 {
    ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512)
}

const EMPTY: i64 = i64::MIN;

/// the TypeScript's Map from a key to its cell's list, as an open-addressed table: key -> the cell's number (also the
/// clothes' shell's cells, shell.rs)
pub(crate) struct Keys {
    pub(crate) keys: Vec<i64>,
    vals: Vec<u32>,
    shift: u32,
    mask: usize,
}
impl Keys {
    pub(crate) fn new(n: usize) -> Keys {
        let cap = (n * 2).next_power_of_two().max(64);
        Keys { keys: vec![EMPTY; cap], vals: vec![0; cap], shift: 64 - cap.trailing_zeros(), mask: cap - 1 }
    }
    #[inline(always)]
    fn slot(&self, k: i64) -> usize {
        ((k as u64).wrapping_mul(0x9e37_79b9_7f4a_7c15) >> self.shift) as usize
    }
    #[inline]
    pub(crate) fn get(&self, k: i64) -> Option<u32> {
        let mut i = self.slot(k);
        loop {
            let x = self.keys[i];
            if x == k {
                return Some(self.vals[i]);
            }
            if x == EMPTY {
                return None;
            }
            i = (i + 1) & self.mask;
        }
    }
    /// the key's cell, made (numbered `next`) when new; whether it was new
    pub(crate) fn get_or_insert(&mut self, k: i64, next: u32) -> (u32, bool) {
        let mut i = self.slot(k);
        loop {
            let x = self.keys[i];
            if x == k {
                return (self.vals[i], false);
            }
            if x == EMPTY {
                self.keys[i] = k;
                self.vals[i] = next;
                return (next, true);
            }
            i = (i + 1) & self.mask;
        }
    }
    pub(crate) fn grow(&mut self) {
        let old_k = std::mem::take(&mut self.keys);
        let old_v = std::mem::take(&mut self.vals);
        let cap = old_k.len() * 2;
        self.keys = vec![EMPTY; cap];
        self.vals = vec![0; cap];
        self.shift = 64 - cap.trailing_zeros();
        self.mask = cap - 1;
        for (k, v) in old_k.into_iter().zip(old_v) {
            if k != EMPTY {
                let mut i = self.slot(k);
                while self.keys[i] != EMPTY {
                    i = (i + 1) & self.mask;
                }
                self.keys[i] = k;
                self.vals[i] = v;
            }
        }
    }
}

/// a binding (fit.ts Binding), in buffers kept from call to call
#[derive(Default)]
pub struct Bound {
    pub count: usize,
    pub tri: Vec<u32>,
    pub bary: Vec<f32>,
    pub lift: Vec<f32>,
    pub vertex: Vec<u32>,
}
impl Bound {
    /// n roots, every field 0 (a new typed array's)
    pub fn reset(&mut self, n: usize) {
        self.count = n;
        self.tri.clear();
        self.tri.resize(n * 3, 0);
        self.bary.clear();
        self.bary.resize(n * 3, 0.0);
        self.lift.clear();
        self.lift.resize(n, 0.0);
        self.vertex.clear();
        self.vertex.resize(n, 0);
    }
}

/// fit.ts SkinIndex
pub struct SkinIndex {
    pos: Vec<f32>,
    tri: Vec<u32>,
    keys: Keys,
    /// cell c's triangles (their first indices): list[start[c]..start[c + 1]]
    start: Vec<u32>,
    list: Vec<u32>,
    /// the box of cells that hold triangles, and each one's cell + 1 there (0: none); None when a held cell's key
    /// could stand for another (j or k past ±512) or the box is too big
    dense: Option<Dense>,
    /// each triangle's corners (f64, as the TypeScript reads them) and its box: [lo xyz, hi xyz]
    corner: Vec<[f64; 9]>,
    bound: Vec<[f64; 6]>,
    /// the root that last tried each triangle (bind's `mark`)
    stamp: Vec<u32>,
    mark: u32,
    /// bind's scratch, carried between roots as the TypeScript's are
    pub out: Bound,
}
struct Dense {
    lo: [i64; 3],
    hi: [i64; 3],
    nj: i64,
    nk: i64,
    cell: Vec<u32>,
}

/// closest point of triangle abc to p, as barycentrics (fit.ts closestBary: Ericson 5.1.5)
#[inline(always)]
fn closest_bary(p: &[f64; 3], a: &[f64; 3], b: &[f64; 3], c: &[f64; 3], out: &mut [f64; 3]) {
    let (ab0, ab1, ab2, ac0, ac1, ac2) = (b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    let (ap0, ap1, ap2) = (p[0] - a[0], p[1] - a[1], p[2] - a[2]);
    let d1 = ab0 * ap0 + ab1 * ap1 + ab2 * ap2;
    let d2 = ac0 * ap0 + ac1 * ap1 + ac2 * ap2;
    if d1 <= 0.0 && d2 <= 0.0 {
        hit!(at::CB_A);
        *out = [1.0, 0.0, 0.0];
        return;
    }
    let (bp0, bp1, bp2) = (p[0] - b[0], p[1] - b[1], p[2] - b[2]);
    let d3 = ab0 * bp0 + ab1 * bp1 + ab2 * bp2;
    let d4 = ac0 * bp0 + ac1 * bp1 + ac2 * bp2;
    if d3 >= 0.0 && d4 <= d3 {
        hit!(at::CB_B);
        *out = [0.0, 1.0, 0.0];
        return;
    }
    let vc = d1 * d4 - d3 * d2;
    if vc <= 0.0 && d1 >= 0.0 && d3 <= 0.0 {
        hit!(at::CB_AB);
        let v = d1 / (d1 - d3);
        *out = [1.0 - v, v, 0.0];
        return;
    }
    let (cp0, cp1, cp2) = (p[0] - c[0], p[1] - c[1], p[2] - c[2]);
    let d5 = ab0 * cp0 + ab1 * cp1 + ab2 * cp2;
    let d6 = ac0 * cp0 + ac1 * cp1 + ac2 * cp2;
    if d6 >= 0.0 && d5 <= d6 {
        hit!(at::CB_C);
        *out = [0.0, 0.0, 1.0];
        return;
    }
    let vb = d5 * d2 - d1 * d6;
    if vb <= 0.0 && d2 >= 0.0 && d6 <= 0.0 {
        hit!(at::CB_AC);
        let w = d2 / (d2 - d6);
        *out = [1.0 - w, 0.0, w];
        return;
    }
    let va = d3 * d6 - d5 * d4;
    if va <= 0.0 && d4 - d3 >= 0.0 && d5 - d6 >= 0.0 {
        hit!(at::CB_BC);
        let w = (d4 - d3) / (d4 - d3 + (d5 - d6));
        *out = [0.0, 1.0 - w, w];
        return;
    }
    hit!(at::CB_FACE);
    let den = 1.0 / (va + vb + vc);
    let v = vb * den;
    let w = vc * den;
    *out = [1.0 - v - w, v, w];
}

/// fit.ts triNormal (into `out`)
#[inline]
pub fn tri_normal(p: &[f32], i: usize, j: usize, k: usize, out: &mut [f64; 3]) {
    let (ux, uy, uz) = (p[j * 3] as f64 - p[i * 3] as f64, p[j * 3 + 1] as f64 - p[i * 3 + 1] as f64, p[j * 3 + 2] as f64 - p[i * 3 + 2] as f64);
    let (vx, vy, vz) = (p[k * 3] as f64 - p[i * 3] as f64, p[k * 3 + 1] as f64 - p[i * 3 + 1] as f64, p[k * 3 + 2] as f64 - p[i * 3 + 2] as f64);
    let (nx, ny, nz) = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    let h = hypot3(nx, ny, nz);
    if h == 0.0 || h.is_nan() {
        hit!(at::NORMAL_ZERO);
    }
    let l = or1(h);
    *out = [nx / l, ny / l, nz / l];
}

impl SkinIndex {
    /// SkinIndex's constructor: the triangles with a corner at or above `min_y`, each listed in every cell its box
    /// touches
    pub fn new(pos: &[f32], tri: &[u32], min_y: f64) -> SkinIndex {
        // (each triangle's cell box, or None: below the cut, or a NaN corner (the TypeScript's loops run none))
        let boxes = |t: usize| -> Option<([i64; 3], [i64; 3])> {
            let (a, b, c) = (tri[t] as usize * 3, tri[t + 1] as usize * 3, tri[t + 2] as usize * 3);
            if (pos[a + 1] as f64) < min_y && (pos[b + 1] as f64) < min_y && (pos[c + 1] as f64) < min_y {
                return None;
            }
            let mut lo = [0i64; 3];
            let mut hi = [0i64; 3];
            for k in 0..3 {
                let (x, y, z) = (pos[a + k] as f64, pos[b + k] as f64, pos[c + k] as f64);
                let l = (crate::js::min(crate::js::min(x, y), z) / CELL).floor();
                let h = (jmax(jmax(x, y), z) / CELL).floor();
                if !l.is_finite() || !h.is_finite() {
                    return None;
                }
                lo[k] = l as i64;
                hi[k] = h as i64;
            }
            Some((lo, hi))
        };
        let mut keys = Keys::new(1024);
        let mut count: Vec<u32> = Vec::new();
        let mut where_: Vec<[i64; 3]> = Vec::new();
        let mut aliased = false;
        let nt = tri.len() / 3 * 3;
        // (counted, then filled: each cell's list in the order the TypeScript pushes it)
        for t in (0..nt).step_by(3) {
            let Some((lo, hi)) = boxes(t) else { continue };
            for i in lo[0]..=hi[0] {
                for j in lo[1]..=hi[1] {
                    for k in lo[2]..=hi[2] {
                        if keys.keys.len() < (count.len() + 1) * 2 {
                            keys.grow();
                        }
                        let (c, new) = keys.get_or_insert(key(i, j, k), count.len() as u32);
                        if new {
                            count.push(0);
                            where_.push([i, j, k]);
                            if !(-512..512).contains(&j) || !(-512..512).contains(&k) {
                                aliased = true;
                            }
                        }
                        count[c as usize] += 1;
                    }
                }
            }
        }
        let cells = count.len();
        let mut start = vec![0u32; cells + 1];
        for c in 0..cells {
            start[c + 1] = start[c] + count[c];
        }
        let mut fill: Vec<u32> = start[..cells].to_vec();
        let mut list = vec![0u32; start[cells] as usize];
        for t in (0..nt).step_by(3) {
            let Some((lo, hi)) = boxes(t) else { continue };
            for i in lo[0]..=hi[0] {
                for j in lo[1]..=hi[1] {
                    for k in lo[2]..=hi[2] {
                        let c = keys.get(key(i, j, k)).unwrap() as usize;
                        list[fill[c] as usize] = t as u32;
                        fill[c] += 1;
                    }
                }
            }
        }
        // (the box of held cells, densely, where every key in it is one cell's alone)
        let mut dense = None;
        if cells > 0 && !aliased {
            let mut lo = [i64::MAX; 3];
            let mut hi = [i64::MIN; 3];
            for w in &where_ {
                for a in 0..3 {
                    lo[a] = lo[a].min(w[a]);
                    hi[a] = hi[a].max(w[a]);
                }
            }
            let (ni, nj, nk) = (hi[0] - lo[0] + 1, hi[1] - lo[1] + 1, hi[2] - lo[2] + 1);
            if ni * nj * nk <= 1 << 24 {
                let mut cell = vec![0u32; (ni * nj * nk) as usize];
                for (c, w) in where_.iter().enumerate() {
                    cell[(((w[0] - lo[0]) * nj + (w[1] - lo[1])) * nk + (w[2] - lo[2])) as usize] = c as u32 + 1;
                }
                dense = Some(Dense { lo, hi, nj, nk, cell });
            }
        }
        let ntri = tri.len() / 3;
        let mut corner = vec![[0.0f64; 9]; ntri];
        let mut bound = vec![[0.0f64; 6]; ntri];
        for t in 0..ntri {
            for (q, &v) in tri[t * 3..t * 3 + 3].iter().enumerate() {
                for k in 0..3 {
                    corner[t][q * 3 + k] = pos[v as usize * 3 + k] as f64;
                }
            }
            let c = &corner[t];
            for k in 0..3 {
                bound[t][k] = c[k].min(c[3 + k]).min(c[6 + k]);
                bound[t][3 + k] = c[k].max(c[3 + k]).max(c[6 + k]);
            }
        }
        SkinIndex { pos: pos.to_vec(), tri: tri.to_vec(), keys, start, list, dense, corner, bound, stamp: vec![0; ntri], mark: 0, out: Bound::default() }
    }

    /// SkinIndex.bind: roots given in his head space (3 a root; `s`, `f` the hair head's fit: fromHead), into `out`.
    /// With a finite `reach` (m), a root farther than that from the skin is left unbound: its lift NaN
    pub fn bind(&mut self, roots: &[f32], reach: f64, s: f64, f: [f64; 3]) {
        let n = roots.len() / 3;
        let mut out = std::mem::take(&mut self.out);
        out.reset(n);
        let (pp, tt) = (&self.pos[..], &self.tri[..]);
        let (corner, bound) = (&self.corner[..], &self.bound[..]);
        let mut stamp = std::mem::take(&mut self.stamp);
        let mut mark = self.mark;
        let mut p = [0.0f64; 3];
        let mut w = [0.0f64; 3];
        let mut best = [0.0f64; 3];
        let mut nn = [0.0f64; 3];
        let finite = reach.is_finite();
        let rings_f = if finite { min(10.0, (reach / CELL).ceil()) } else { 6.0 };
        let rings = rings_f as i64;
        for r in 0..n {
            hit!(at::ROOT);
            // (a new root: no triangle tried yet)
            mark = mark.wrapping_add(1);
            if mark == 0 {
                stamp.fill(0);
                mark = 1;
            }
            // (fromHead)
            for q in 0..3 {
                p[q] = (roots[r * 3 + q] as f64 - f[q]) / s;
            }
            let (fi, fj, fk) = ((p[0] / CELL).floor(), (p[1] / CELL).floor(), (p[2] / CELL).floor());
            let mut best_d = f64::INFINITY;
            let mut best_t: i64 = -1;
            let cell_ok = fi.is_finite() && fj.is_finite() && fk.is_finite();
            if !cell_ok {
                hit!(at::NONFINITE_CELL);
            }
            let (ci, cj, ck) = if cell_ok { (fi as i64, fj as i64, fk as i64) } else { (0, 0, 0) };
            // (a triangle's closest point; the nearest kept, the first of equals)
            // Two skips that cannot change the answer (the TypeScript's search tries a triangle once for each cell its box
            // touches, some 150 tries a root):
            // - a triangle this root has tried already: its d is the same, and the best kept is now at most that, so
            //   `d < bestD` is false again;
            // - a triangle whose box is farther than the best kept: its d (the distance to a point on it, within a few
            //   ulps of its coordinates) is at least the box's, so it is not nearer. The margin (a millionth, and 1e-16
            //   m², a 10 nm distance) is many times the rounding in both, so only a triangle surely farther is skipped
            //   (checked over every recorded root: 0 bits differ).
            let mut visit = |t: u32, best_d: &mut f64, best_t: &mut i64, best: &mut [f64; 3]| {
                let t = t as usize;
                let ti = t / 3;
                if stamp[ti] == mark {
                    hit!(at::SKIP_SEEN);
                    return;
                }
                stamp[ti] = mark;
                let bx = &bound[ti];
                let gx = if p[0] < bx[0] { bx[0] - p[0] } else if p[0] > bx[3] { p[0] - bx[3] } else { 0.0 };
                let gy = if p[1] < bx[1] { bx[1] - p[1] } else if p[1] > bx[4] { p[1] - bx[4] } else { 0.0 };
                let gz = if p[2] < bx[2] { bx[2] - p[2] } else if p[2] > bx[5] { p[2] - bx[5] } else { 0.0 };
                if gx * gx + gy * gy + gz * gz > *best_d * (1.0 + 1e-6) + 1e-16 {
                    hit!(at::SKIP_FAR);
                    return;
                }
                let cr = &corner[ti];
                let a = [cr[0], cr[1], cr[2]];
                let b = [cr[3], cr[4], cr[5]];
                let c = [cr[6], cr[7], cr[8]];
                closest_bary(&p, &a, &b, &c, &mut w);
                let x = w[0] * a[0] + w[1] * b[0] + w[2] * c[0] - p[0];
                let y = w[0] * a[1] + w[1] * b[1] + w[2] * c[1] - p[1];
                let z = w[0] * a[2] + w[1] * b[2] + w[2] * c[2] - p[2];
                let d = x * x + y * y + z * z;
                if d < *best_d {
                    hit!(at::CLOSER);
                    *best_d = d;
                    *best_t = t as i64;
                    *best = w;
                } else {
                    hit!(at::NOT_CLOSER);
                }
            };
            let mut stop = rings;
            let mut ring: i64 = 0;
            while ring <= stop {
                if cell_ok {
                    let fast = match &self.dense {
                        Some(_) => cj - ring >= -512 && cj + ring < 512 && ck - ring >= -512 && ck + ring < 512,
                        None => false,
                    };
                    if fast {
                        hit!(at::FAST_RING);
                        let d = self.dense.as_ref().unwrap();
                        // (the ring's shell, in the TypeScript's order, within the box of held cells: every cell
                        // outside it is empty and its key no other's)
                        let (i0, i1) = ((ci - ring).max(d.lo[0]), (ci + ring).min(d.hi[0]));
                        let (j0, j1) = ((cj - ring).max(d.lo[1]), (cj + ring).min(d.hi[1]));
                        let (k0, k1) = ((ck - ring).max(d.lo[2]), (ck + ring).min(d.hi[2]));
                        let mut cell_at = |i: i64, j: i64, k: i64, best_d: &mut f64, best_t: &mut i64, best: &mut [f64; 3]| {
                            let c = d.cell[(((i - d.lo[0]) * d.nj + (j - d.lo[1])) * d.nk + (k - d.lo[2])) as usize];
                            if c == 0 {
                                return;
                            }
                            let c = c as usize - 1;
                            for &t in &self.list[self.start[c] as usize..self.start[c + 1] as usize] {
                                visit(t, best_d, best_t, best);
                            }
                        };
                        let mut i = i0;
                        while i <= i1 {
                            let si = (i - ci).abs() == ring;
                            let mut j = j0;
                            while j <= j1 {
                                if si || (j - cj).abs() == ring {
                                    let mut k = k0;
                                    while k <= k1 {
                                        cell_at(i, j, k, &mut best_d, &mut best_t, &mut best);
                                        k += 1;
                                    }
                                } else {
                                    // (ring >= 1 here: the shell's two cells of this row)
                                    let (ka, kb) = (ck - ring, ck + ring);
                                    if ka >= k0 && ka <= k1 {
                                        cell_at(i, j, ka, &mut best_d, &mut best_t, &mut best);
                                    }
                                    if kb >= k0 && kb <= k1 {
                                        cell_at(i, j, kb, &mut best_d, &mut best_t, &mut best);
                                    }
                                }
                                j += 1;
                            }
                            i += 1;
                        }
                    } else {
                        hit!(at::SLOW_RING);
                        // (the TypeScript's loop as written, on the map)
                        for i in ci - ring..=ci + ring {
                            for j in cj - ring..=cj + ring {
                                for k in ck - ring..=ck + ring {
                                    if (i - ci).abs().max((j - cj).abs()).max((k - ck).abs()) < ring {
                                        continue;
                                    }
                                    let Some(c) = self.keys.get(key(i, j, k)) else { continue };
                                    let c = c as usize;
                                    for &t in &self.list[self.start[c] as usize..self.start[c + 1] as usize] {
                                        visit(t, &mut best_d, &mut best_t, &mut best);
                                    }
                                }
                            }
                        }
                    }
                }
                if best_t >= 0 && stop == rings {
                    hit!(at::STOP_SET);
                    stop = min(rings_f, (ring + 1) as f64) as i64;
                }
                ring += 1;
            }
            if best_t < 0 {
                hit!(at::ALL_RINGS);
            }
            if finite && (best_t < 0 || best_d > reach * reach) {
                hit!(at::UNBOUND);
                out.lift[r] = f32::NAN;
                continue;
            }
            if best_t < 0 {
                hit!(at::FALLBACK_T0);
                best_t = 0;
            }
            let bt = best_t as usize;
            let (i0, i1, i2) = (tt[bt] as usize, tt[bt + 1] as usize, tt[bt + 2] as usize);
            out.tri[r * 3] = i0 as u32;
            out.tri[r * 3 + 1] = i1 as u32;
            out.tri[r * 3 + 2] = i2 as u32;
            out.bary[r * 3] = best[0] as f32;
            out.bary[r * 3 + 1] = best[1] as f32;
            out.bary[r * 3 + 2] = best[2] as f32;
            tri_normal(pp, i0, i1, i2, &mut nn);
            let mut lift = 0.0f64;
            for q in 0..3 {
                lift += (p[q] - (best[0] * pp[i0 * 3 + q] as f64 + best[1] * pp[i1 * 3 + q] as f64 + best[2] * pp[i2 * 3 + q] as f64)) * nn[q];
            }
            if lift < 0.0 {
                hit!(at::LIFT_UNDER);
            }
            out.lift[r] = lift as f32;
            out.vertex[r] = if best[0] >= best[1] && best[0] >= best[2] {
                hit!(at::VTX_A);
                i0 as u32
            } else if best[1] >= best[2] {
                hit!(at::VTX_B);
                i1 as u32
            } else {
                hit!(at::VTX_C);
                i2 as u32
            };
        }
        self.out = out;
        self.stamp = stamp;
        self.mark = mark;
    }

    /// grow.ts onTheSkin on the last binding's lifts: a root under the skin put on it, not a lash's (rnd's w over 4.5;
    /// `rnd` None: the head's, no lashes)
    pub fn on_the_skin(&mut self, rnd: Option<&[f32]>) {
        let lift = &mut self.out.lift;
        for r in 0..lift.len() {
            if !(lift[r] < 0.0) {
                continue;
            }
            if let Some(rnd) = rnd {
                // (past its end the TypeScript reads undefined: not over 4.5)
                if rnd.get(r * 4 + 3).is_some_and(|&x| x > 4.5) {
                    hit!(at::ONSKIN_LASH);
                    continue;
                }
            }
            hit!(at::ONSKIN_SET);
            lift[r] = 0.0;
        }
    }

    /// grow.ts restOf's keeping, after `bind`: the roots bound (lift not NaN), packed to the front of the buffers in
    /// order, their indices into `vertex`; how many
    pub fn keep_bound(&mut self, vertex: &mut Vec<u32>) -> usize {
        let o = &mut self.out;
        vertex.clear();
        let mut m = 0;
        for i in 0..o.count {
            if o.lift[i].is_nan() {
                hit!(at::REST_DROPPED);
                continue;
            }
            vertex.push(i as u32);
            for q in 0..3 {
                o.tri[m * 3 + q] = o.tri[i * 3 + q];
                o.bary[m * 3 + q] = o.bary[i * 3 + q];
            }
            o.lift[m] = o.lift[i];
            o.vertex[m] = o.vertex[i];
            m += 1;
        }
        o.count = m;
        o.tri.truncate(m * 3);
        o.bary.truncate(m * 3);
        o.lift.truncate(m);
        o.vertex.truncate(m);
        m
    }
}

/// Math.max(a, b)
#[inline]
fn jmax(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if b > a || (b == 0.0 && a == 0.0 && a.is_sign_negative() && !b.is_sign_negative()) {
        b
    } else {
        a
    }
}
