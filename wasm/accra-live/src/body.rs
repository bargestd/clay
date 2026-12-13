//! live.ts BodyCollider: the posed body as a collider, its vertices' tangent planes, the nearest found by walking its
//! edges from a hint, and a grid of its skin vertices (buckets by a hash of the cell) rebuilt as it moves. Its arrays
//! are the page's Float32Arrays (read as f64, as JavaScript reads them).
use crate::cells::FxSet;
use crate::jsmath::to_int32;

const CELL: f64 = 0.03;
const MASK: i32 = (1 << 16) - 1;
const BUCKETS: usize = 1 << 16;

#[inline(always)]
fn cell(x: f64) -> f64 {
    (x / CELL).floor()
}
#[inline(always)]
fn hash(i: f64, j: f64, k: f64) -> usize {
    ((to_int32(i * 73856093.0) ^ to_int32(j * 19349663.0) ^ to_int32(k * 83492791.0)) & MASK) as usize
}

pub struct Body {
    pub pos: Vec<f32>,
    pub nrm: Vec<f32>,
    pub n: usize,
    /// each vertex's region (None: unknown, every vertex meets every point)
    pub part: Option<Vec<u8>>,
    start: Vec<i32>,
    adj: Vec<i32>,
    b_start: Vec<i32>,
    b_item: Vec<i32>,
    used: Vec<u8>,
    key: Vec<i32>,
    fill: Vec<i32>,
    /// the ground: the soles' height (the lowest skin vertex)
    pub floor: f64,
    /// the body where the last step left it; the ground then
    pub was: Vec<f32>,
    pub floor_was: f64,
}

impl Body {
    pub fn new(pos: Vec<f32>, nrm: Vec<f32>, tri: &[u32], part: Option<Vec<u8>>) -> Body {
        let n = pos.len() / 3;
        let was = pos.clone();
        let part = part.filter(|p| p.len() >= n);
        let mut deg = vec![0i32; n + 1];
        let mut seen: FxSet<u64> = FxSet::default();
        let mut pairs: Vec<u32> = Vec::new();
        let mut t = 0;
        while t + 2 < tri.len() {
            for k in 0..3 {
                let a = tri[t + k];
                let b = tri[t + (k + 1) % 3];
                if a == b {
                    continue;
                }
                let key = if a < b { a as u64 * n as u64 + b as u64 } else { b as u64 * n as u64 + a as u64 };
                if !seen.insert(key) {
                    continue;
                }
                pairs.push(a);
                pairs.push(b);
                deg[a as usize + 1] += 1;
                deg[b as usize + 1] += 1;
            }
            t += 3;
        }
        for v in 0..n {
            deg[v + 1] += deg[v];
        }
        let mut adj = vec![0i32; deg[n] as usize];
        let mut fill: Vec<i32> = deg[..n].to_vec();
        let mut i = 0;
        while i < pairs.len() {
            let (a, b) = (pairs[i] as usize, pairs[i + 1] as usize);
            adj[fill[a] as usize] = b as i32;
            fill[a] += 1;
            adj[fill[b] as usize] = a as i32;
            fill[b] += 1;
            i += 2;
        }
        let mut used = vec![0u8; n];
        for &p in &pairs {
            used[p as usize] = 1;
        }
        let mut b = Body {
            pos,
            nrm,
            n,
            part,
            start: deg,
            adj,
            b_start: vec![0; BUCKETS + 1],
            b_item: vec![0; n],
            used,
            key: vec![0; n],
            fill: vec![0; BUCKETS],
            floor: 0.0,
            was,
            floor_was: 0.0,
        };
        b.rebuild();
        b.floor_was = b.floor;
        b
    }

    /// the body moved (its topology the same): its arrays the pose's (copied into the ones it has)
    pub fn update(&mut self, pos: &[f32], nrm: &[f32]) {
        self.pos.clear();
        self.pos.extend_from_slice(pos);
        self.nrm.clear();
        self.nrm.extend_from_slice(nrm);
        self.rebuild();
    }

    /// the step reached the body's place: the next moves from here
    pub fn arrived(&mut self) {
        // (Float32Array.set: the lengths the setup's; a shorter pose's tail left as it was)
        let m = self.was.len().min(self.pos.len());
        self.was[..m].copy_from_slice(&self.pos[..m]);
        self.floor_was = self.floor;
    }

    fn rebuild(&mut self) {
        let n = self.n;
        let p = &self.pos;
        let s = &mut self.b_start;
        s.fill(0);
        let mut floor = f64::INFINITY;
        for v in 0..n {
            if self.used[v] == 0 {
                self.key[v] = -1;
                continue;
            }
            let y = p[3 * v + 1] as f64;
            if y < floor {
                floor = y;
            }
            let k = hash(cell(p[3 * v] as f64), cell(y), cell(p[3 * v + 2] as f64));
            self.key[v] = k as i32;
            s[k + 1] += 1;
        }
        self.floor = if floor.is_finite() { floor } else { 0.0 };
        for b in 0..BUCKETS {
            s[b + 1] += s[b];
        }
        // (the fill: each bucket's start, counted up as its items go in; the starts kept in b_start)
        self.fill.copy_from_slice(&s[..BUCKETS]);
        for v in 0..n {
            let k = self.key[v];
            if k >= 0 {
                let f = &mut self.fill[k as usize];
                self.b_item[*f as usize] = v as i32;
                *f += 1;
            }
        }
    }

    #[inline(always)]
    pub fn d2(&self, v: usize, x: f64, y: f64, z: f64) -> f64 {
        let p = &self.pos;
        let dx = p[3 * v] as f64 - x;
        let dy = p[3 * v + 1] as f64 - y;
        let dz = p[3 * v + 2] as f64 - z;
        dx * dx + dy * dy + dz * dz
    }

    /// the nearest skin vertex within `r` cells of the point (−1: none so near)
    pub fn search(&self, x: f64, y: f64, z: f64, r: i32) -> i32 {
        let (ci, cj, ck) = (cell(x), cell(y), cell(z));
        let mut best = -1i32;
        let rc = r as f64 * CELL;
        let mut bd = rc * rc;
        for i in -r..=r {
            for j in -r..=r {
                for k in -r..=r {
                    let b = hash(ci + i as f64, cj + j as f64, ck + k as f64);
                    for q in self.b_start[b]..self.b_start[b + 1] {
                        let v = self.b_item[q as usize];
                        let d = self.d2(v as usize, x, y, z);
                        if d < bd {
                            bd = d;
                            best = v;
                        }
                    }
                }
            }
        }
        best
    }

    /// the nearest skin vertex, walked over the body's edges from `from` (a local nearest)
    pub fn walk(&self, x: f64, y: f64, z: f64, from: i32) -> i32 {
        let mut v = from as usize;
        let mut d = self.d2(v, x, y, z);
        for _ in 0..96 {
            let mut best = v;
            let mut bd = d;
            for i in self.start[v]..self.start[v + 1] {
                let u = self.adj[i as usize] as usize;
                if self.used[u] == 0 {
                    continue;
                }
                let du = self.d2(u, x, y, z);
                if du < bd {
                    bd = du;
                    best = u;
                }
            }
            if best == v {
                break;
            }
            v = best;
            d = bd;
        }
        v as i32
    }
}
