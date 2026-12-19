//! The editor's grass picks (Kobina, 17 Dec 2026: "if anything can be rust/wasm it must become rust/wasm"): the loops
//! over mesh triangles and sample points behind a click on road or site grass, moved from src/editor/grassPatches.ts
//! and src/editor/modules/grass.tsx, value for value (the TypeScript is kept behind `?turf=ts` for the A/B).
//!
//! - `Turf`: the grass triangles of the road and site meshes round a click (a road's grass layer, 11; a site's made
//!   ground's grass finish, 13), the one under the point, every one joined to it by a corner, laid on a grid as runs
//!   (turfRingAt); and, for a site's mesh, a point on each stretch of its grass whose middle is in an outline
//!   (siteTurfSeeds).
//! - `turf_hit`: whether a mesh's grass lies under an outline (turfIn).
//! - `ring_grid`, `any_inside`: points on a grid inside an outline, and whether one is inside another outline
//!   (cityMediansUnder, turfIn).
//! - `ring_runs`: the class grid's cells whose middles are inside an outline (ringRuns).
//!
//! - `walls.rs`: the walls' and fences' picks, and the fence round a telecom mast.
//!
//! A click's work, never a frame's. Everything in f64, in the TypeScript's order of operations, so the answers are the
//! same bit for bit.
use wasm_bindgen::prelude::*;

mod patches;
pub use patches::*;
mod walls;
pub use walls::*;

/// JavaScript's Math.round (halves up, towards +infinity)
#[inline]
fn js_round(v: f64) -> i64 { (v + 0.5).floor() as i64 }

/// src/gen/place/geom.ts inside: even-odd, over (x, y) pairs
#[inline]
fn inside(x: f64, y: f64, ring: &[f64]) -> bool {
    let n = ring.len() / 2;
    let mut c = false;
    let mut j = n.wrapping_sub(1);
    for i in 0..n {
        let (xi, yi, xj, yj) = (ring[i * 2], ring[i * 2 + 1], ring[j * 2], ring[j * 2 + 1]);
        if (yi > y) != (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi { c = !c; }
        j = i;
    }
    c
}

fn bbox(ring: &[f64]) -> (f64, f64, f64, f64) {
    let (mut xa, mut ya, mut xb, mut yb) = (f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY);
    for p in ring.chunks_exact(2) {
        xa = xa.min(p[0]); xb = xb.max(p[0]); ya = ya.min(p[1]); yb = yb.max(p[1]);
    }
    (xa, ya, xb, yb)
}

/// points (x, y pairs) on a grid of `step` inside `ring`, rows from its south edge, the first at half a step in; `cap`
/// (0: none) stops before a row once that many are found
#[wasm_bindgen]
pub fn ring_grid(ring: &[f64], step: f64, cap: u32) -> Vec<f64> {
    let mut out = Vec::new();
    if ring.len() < 6 { return out; }
    let (xa, ya, xb, yb) = bbox(ring);
    let mut y = ya + step / 2.0;
    while y < yb && (cap == 0 || out.len() / 2 < cap as usize) {
        let mut x = xa + step / 2.0;
        while x < xb {
            if inside(x, y, ring) { out.push(x); out.push(y); }
            x += step;
        }
        y += step;
    }
    out
}

/// whether any of the points (x, y pairs) is inside `ring`
#[wasm_bindgen]
pub fn any_inside(pts: &[f64], ring: &[f64]) -> bool {
    pts.chunks_exact(2).any(|p| inside(p[0], p[1], ring))
}

/// whether any of the points (x, y pairs) is inside an area: `rings` its outline then its holes, each starting at the
/// pair `starts` gives (the points first kept to the outline's box)
#[wasm_bindgen]
pub fn any_in_area(pts: &[f64], rings: &[f64], starts: &[u32]) -> bool {
    if starts.is_empty() { return false; }
    let ring = |k: usize| {
        let a = starts[k] as usize * 2;
        let b = starts.get(k + 1).map_or(rings.len(), |&e| e as usize * 2);
        &rings[a..b]
    };
    let outer = ring(0);
    let (ra, sa, rb, sb) = bbox(outer);
    pts.chunks_exact(2).any(|p| {
        let (x, y) = (p[0], p[1]);
        x >= ra && x <= rb && y >= sa && y <= sb && inside(x, y, outer) && !(1..starts.len()).any(|k| inside(x, y, ring(k)))
    })
}

/// the cells of a grid (`w` by `h`, west edge `x0`, north edge `y1`, `cell` m) whose middles are inside `ring`, as runs
/// (row, first, past the last)
#[wasm_bindgen]
pub fn ring_runs(ring: &[f64], w: i32, h: i32, x0: f64, y1: f64, cell: f64) -> Vec<u16> {
    let mut out = Vec::new();
    let n = ring.len() / 2;
    if n < 3 { return out; }
    let (mut ya, mut yb) = (f64::INFINITY, f64::NEG_INFINITY);
    for p in ring.chunks_exact(2) { ya = ya.min(p[1]); yb = yb.max(p[1]); }
    let j0 = 0f64.max(((y1 - yb) / cell).floor()) as i64;
    let j1 = ((h - 1) as f64).min(((y1 - ya) / cell).ceil()) as i64;
    let mut xs: Vec<f64> = Vec::with_capacity(16);
    for j in j0..=j1 {
        let y = y1 - (j as f64 + 0.5) * cell;
        xs.clear();
        let mut b = n - 1;
        for a in 0..n {
            let (ax, ay, bx, by) = (ring[a * 2], ring[a * 2 + 1], ring[b * 2], ring[b * 2 + 1]);
            if (ay > y) != (by > y) { xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax)); }
            b = a;
        }
        xs.sort_by(|p, q| p.partial_cmp(q).unwrap_or(core::cmp::Ordering::Equal));
        let mut k = 0;
        while k + 1 < xs.len() {
            let i0 = 0f64.max(((xs[k] - x0) / cell - 0.5).ceil()) as i64;
            let i1 = ((w - 1) as f64).min(((xs[k + 1] - x0) / cell - 0.5).floor()) as i64;
            if i1 >= i0 { out.push(j as u16); out.push(i0 as u16); out.push((i1 + 1) as u16); }
            k += 2;
        }
    }
    out
}

/// the three corners of each marked triangle of a mesh, by index; `stride`/`offset` place a vertex's mark in `mark`
/// (aLayer: 1, 0; aCol: 4, 3), `strip` takes the flag of 128 off it first
fn marked<'a>(idx: &'a [u32], n_vert: usize, mark: &'a [u8], stride: usize, offset: usize, want: u8, strip: bool) -> impl Iterator<Item = [usize; 3]> + 'a {
    let n = if idx.is_empty() { n_vert } else { idx.len() };
    let is = move |v: usize| {
        let mut f = mark.get(v * stride + offset).copied().unwrap_or(255);
        if strip && f >= 128 { f -= 128; }
        f == want
    };
    (0..n / 3).filter_map(move |t| {
        let k = t * 3;
        let vs = if idx.is_empty() { [k, k + 1, k + 2] } else { [idx[k] as usize, idx[k + 1] as usize, idx[k + 2] as usize] };
        if is(vs[0]) && is(vs[1]) && is(vs[2]) { Some(vs) } else { None }
    })
}

/// sorted (key, triangle) pairs of each triangle's corners, and the triangles at a key, ascending (the TypeScript's map
/// of lists, built in triangle order)
struct Corners { keys: Vec<([i64; 3], u32)> }
impl Corners {
    fn new(mut keys: Vec<([i64; 3], u32)>) -> Corners {
        keys.sort_unstable();
        Corners { keys }
    }
    fn at(&self, k: [i64; 3]) -> &[([i64; 3], u32)] {
        let lo = self.keys.partition_point(|e| e.0 < k);
        let hi = lo + self.keys[lo..].partition_point(|e| e.0 == k);
        &self.keys[lo..hi]
    }
}

#[wasm_bindgen]
pub struct Turf {
    /// each triangle's three corners' world x and z, and their heights
    tri: Vec<f64>,
    tri_y: Vec<f64>,
    /// the mesh it came from (as add numbered it)
    src: Vec<u32>,
    seed: i64,
    seed_src: u32,
    /// the triangles joined to the seed, in the order they were reached
    comp: Vec<u32>,
    gx0: f64,
    gz0: f64,
    cell: f64,
}

impl Default for Turf { fn default() -> Self { Self::new() } }

#[wasm_bindgen]
impl Turf {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Turf {
        Turf { tri: Vec::new(), tri_y: Vec::new(), src: Vec::new(), seed: -1, seed_src: 0, comp: Vec::new(), gx0: 0.0, gz0: 0.0, cell: 0.0 }
    }

    /// a mesh's marked triangles, where they stand (`m`: its world matrix, column-major), and the first that holds the
    /// point (`wx`, `wz`: world x and z) the seed if none is yet
    #[allow(clippy::too_many_arguments)]
    pub fn add(&mut self, pos: &[f32], idx: &[u32], mark: &[u8], stride: u32, offset: u32, want: u8, strip: bool, m: &[f64], src: u32, wx: f64, wz: f64) {
        let e = m;
        for vs in marked(idx, pos.len() / 3, mark, stride as usize, offset as usize, want, strip) {
            for v in vs {
                let (lx, ly, lz) = (pos[v * 3] as f64, pos[v * 3 + 1] as f64, pos[v * 3 + 2] as f64);
                self.tri.push(e[0] * lx + e[4] * ly + e[8] * lz + e[12]);
                self.tri.push(e[2] * lx + e[6] * ly + e[10] * lz + e[14]);
                self.tri_y.push(e[1] * lx + e[5] * ly + e[9] * lz + e[13]);
            }
            self.src.push(src);
            let t = self.src.len() - 1;
            if self.seed < 0 && self.in_tri(wx, wz, t) { self.seed = t as i64; self.seed_src = src; }
        }
    }

    fn in_tri(&self, px: f64, pz: f64, t: usize) -> bool {
        let q = &self.tri[t * 6..t * 6 + 6];
        let (ax, az, bx, bz, cx, cz) = (q[0], q[1], q[2], q[3], q[4], q[5]);
        let d1 = (px - bx) * (az - bz) - (ax - bx) * (pz - bz);
        let d2 = (px - cx) * (bz - cz) - (bx - cx) * (pz - cz);
        let d3 = (px - ax) * (cz - az) - (cx - ax) * (pz - az);
        !((d1 < 0.0 || d2 < 0.0 || d3 < 0.0) && (d1 > 0.0 || d2 > 0.0 || d3 > 0.0))
    }

    /// the seed's mesh (-1: no grass under the point)
    pub fn seed_src(&self) -> i32 { if self.seed < 0 { -1 } else { self.seed_src as i32 } }

    /// the triangles joined to the seed by a corner (2 cm), at most about `cap`; then laid on a grid (a quarter of a
    /// metre, coarser for a large one) as runs (row, first, past the last), north to south; empty: no seed
    pub fn runs(&mut self, cap: u32) -> Vec<u16> {
        self.comp.clear();
        if self.seed < 0 { return Vec::new(); }
        let nt = self.src.len();
        let key = |t: usize, k: usize| [js_round(self.tri[t * 6 + k * 2] * 50.0), js_round(self.tri[t * 6 + k * 2 + 1] * 50.0), 0];
        let mut keys = Vec::with_capacity(nt * 3);
        for t in 0..nt { for k in 0..3 { keys.push((key(t, k), t as u32)); } }
        let at = Corners::new(keys);
        let mut seen = vec![false; nt];
        let seed = self.seed as usize;
        seen[seed] = true;
        self.comp.push(seed as u32);
        let mut todo = vec![seed as u32];
        while let Some(t) = if !todo.is_empty() && self.comp.len() < cap as usize { todo.pop() } else { None } {
            for k in 0..3 {
                for &(_, o) in at.at(key(t as usize, k)) {
                    if !seen[o as usize] { seen[o as usize] = true; self.comp.push(o); todo.push(o); }
                }
            }
        }
        let (mut xa, mut za, mut xb, mut zb) = (f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY);
        for &t in &self.comp {
            for k in 0..3 {
                let (px, pz) = (self.tri[t as usize * 6 + k * 2], self.tri[t as usize * 6 + k * 2 + 1]);
                xa = xa.min(px); xb = xb.max(px); za = za.min(pz); zb = zb.max(pz);
            }
        }
        let cell = 0.25f64.max((xb - xa).max(zb - za) / 4000.0);
        let (gx0, gz0) = (xa - cell, za - cell);
        let w = ((xb - xa) / cell).ceil() as i64 + 3;
        let h = ((zb - za) / cell).ceil() as i64 + 3;
        self.gx0 = gx0; self.gz0 = gz0; self.cell = cell;
        let mut grid = vec![0u8; (w * h) as usize];
        for &t in &self.comp {
            let t = t as usize;
            let mut q = [[0f64; 2]; 3];
            for (k, qk) in q.iter_mut().enumerate() {
                *qk = [(self.tri[t * 6 + k * 2] - gx0) / cell, (self.tri[t * 6 + k * 2 + 1] - gz0) / cell];
            }
            let r0 = 0f64.max(q[0][1].min(q[1][1]).min(q[2][1]).floor()) as i64;
            let r1 = ((h - 1) as f64).min(q[0][1].max(q[1][1]).max(q[2][1]).ceil()) as i64;
            for r in r0..=r1 {
                let cz = r as f64 + 0.5;
                let (mut lo, mut hi) = (f64::INFINITY, f64::NEG_INFINITY);
                for k in 0..3 {
                    let ([ax, az], [bx, bz]) = (q[k], q[(k + 1) % 3]);
                    if (az > cz) != (bz > cz) {
                        let ix = ax + ((cz - az) / (bz - az)) * (bx - ax);
                        lo = lo.min(ix); hi = hi.max(ix);
                    }
                }
                if hi < lo { continue; }
                let c0 = 0f64.max((lo - 0.5).ceil()) as i64;
                let c1 = ((w - 1) as f64).min((hi - 0.5).floor()) as i64;
                for c in c0..=c1 { grid[(r * w + c) as usize] = 1; }
            }
        }
        let mut out = Vec::new();
        for r in 0..h {
            let mut c = 0;
            while c < w {
                if grid[(r * w + c) as usize] == 0 { c += 1; continue; }
                let c0 = c;
                while c < w && grid[(r * w + c) as usize] != 0 { c += 1; }
                out.push(r as u16); out.push(c0 as u16); out.push(c as u16);
            }
        }
        out
    }

    /// the grid `runs` laid: its west edge (world x), its north edge (world z) and its cell (m)
    pub fn grid(&self) -> Vec<f64> { vec![self.gx0, self.gz0, self.cell] }

    /// the joined triangles' own surface, for the height under a point (`Surface`)
    pub fn surface(&self) -> Surface { Surface::new(&self.comp_xz(), &self.comp_y()) }

    /// the joined triangles' corners (x, z each) and heights, in the order they were reached
    pub fn comp_xz(&self) -> Vec<f64> {
        let mut o = Vec::with_capacity(self.comp.len() * 6);
        for &t in &self.comp { o.extend_from_slice(&self.tri[t as usize * 6..t as usize * 6 + 6]); }
        o
    }
    pub fn comp_y(&self) -> Vec<f64> {
        let mut o = Vec::with_capacity(self.comp.len() * 3);
        for &t in &self.comp { o.extend_from_slice(&self.tri_y[t as usize * 3..t as usize * 3 + 3]); }
        o
    }
}

/// the height of grass's own surface under a point, from its triangles (a bridge's slope, a cutting's bank stand
/// above the ground): the triangles in a 2 m grid, the one under the point found, its height by its corners'; off them
/// all, the one it is least outside of, carried on up to about a third of its size
#[wasm_bindgen]
pub struct Surface { p: Vec<f64>, y: Vec<f64>, cells: Vec<([i64; 2], u32)> }

const SC: f64 = 2.0;

#[wasm_bindgen]
impl Surface {
    /// `p`: each triangle's corners' x and z; `y`: their heights
    #[wasm_bindgen(constructor)]
    pub fn new(p: &[f64], y: &[f64]) -> Surface {
        let mut cells = Vec::new();
        for (n, t) in p.chunks_exact(6).enumerate() {
            let (x0, x1) = (t[0].min(t[2]).min(t[4]), t[0].max(t[2]).max(t[4]));
            let (z0, z1) = (t[1].min(t[3]).min(t[5]), t[1].max(t[3]).max(t[5]));
            for i in (x0 / SC).floor() as i64..=(x1 / SC).floor() as i64 {
                for j in (z0 / SC).floor() as i64..=(z1 / SC).floor() as i64 { cells.push(([i, j], n as u32)); }
            }
        }
        cells.sort_unstable();
        Surface { p: p.to_vec(), y: y.to_vec(), cells }
    }

    /// the height under (x, y: map metres, y north); NaN: off it
    pub fn height_at(&self, x: f64, y: f64) -> f64 {
        let (px, pz) = (x, -y);
        let (mut best, mut best_y) = (f64::NEG_INFINITY, f64::NAN);
        let (ci, cj) = ((px / SC).floor() as i64, (pz / SC).floor() as i64);
        for di in -1..=1 {
            for dj in -1..=1 {
                let k = [ci + di, cj + dj];
                let lo = self.cells.partition_point(|e| e.0 < k);
                let hi = lo + self.cells[lo..].partition_point(|e| e.0 == k);
                for &(_, t) in &self.cells[lo..hi] {
                    let (t, p, yy) = (t as usize, &self.p, &self.y);
                    let (ax, az, bx, bz, cx, cz) = (p[t * 6], p[t * 6 + 1], p[t * 6 + 2], p[t * 6 + 3], p[t * 6 + 4], p[t * 6 + 5]);
                    let det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
                    if det.abs() <= 1e-12 { continue; }
                    let u = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / det;
                    let v = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / det;
                    let w = 1.0 - u - v;
                    let m = u.min(v).min(w);
                    let h = u * yy[t * 3] + v * yy[t * 3 + 1] + w * yy[t * 3 + 2];
                    if m >= -1e-4 { return h; }
                    if m > best { best = m; best_y = h; }
                }
            }
        }
        if best > -0.35 { best_y } else { f64::NAN }
    }
}

/// A site's grass under an outline: of a mesh's grass triangles (aCol's alpha, the finish, 13, its flag taken off)
/// those whose middles (where they stand, `m`) are inside `ring` (map x, y pairs: y = -z), joined by a corner where they
/// stand (2 cm, in three dimensions), and for each stretch the middle of its first triangle in the mesh's own frame
/// (x, y, z each)
#[wasm_bindgen]
pub fn site_seeds(pos: &[f32], idx: &[u32], col: &[u8], m: &[f64], ring: &[f64]) -> Vec<f64> {
    let mut out = Vec::new();
    if ring.len() < 6 { return out; }
    let (xa, ya, xb, yb) = bbox(ring);
    let e = m;
    // (three.js Vector3.applyMatrix4, as the TypeScript used it)
    let world = |v: usize| {
        let (x, y, z) = (pos[v * 3] as f64, pos[v * 3 + 1] as f64, pos[v * 3 + 2] as f64);
        let w = 1.0 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
        [(e[0] * x + e[4] * y + e[8] * z + e[12]) * w, (e[1] * x + e[5] * y + e[9] * z + e[13]) * w, (e[2] * x + e[6] * y + e[10] * z + e[14]) * w]
    };
    let key = |p: [f64; 3]| [js_round(p[0] * 50.0), js_round(p[1] * 50.0), js_round(p[2] * 50.0)];
    let mut tris: Vec<[usize; 3]> = Vec::new();
    let mut keys: Vec<([i64; 3], u32)> = Vec::new();
    for vs in marked(idx, pos.len() / 3, col, 4, 3, 13, true) {
        let (mut cx, mut cy) = (0.0f64, 0.0f64);
        let mut ks = [[0i64; 3]; 3];
        for (c, &v) in vs.iter().enumerate() {
            let p = world(v);
            cx += p[0] / 3.0; cy -= p[2] / 3.0;
            ks[c] = key(p);
        }
        if cx < xa || cx > xb || cy < ya || cy > yb || !inside(cx, cy, ring) { continue; }
        let k = tris.len() as u32;
        tris.push(vs);
        for kk in ks { keys.push((kk, k)); }
    }
    if tris.is_empty() { return out; }
    let at = Corners::new(keys);
    let mut seen = vec![false; tris.len()];
    let mut todo: Vec<u32> = Vec::new();
    for s in 0..tris.len() {
        if seen[s] { continue; }
        let (mut gx, mut gy, mut gz) = (0.0f64, 0.0f64, 0.0f64);
        for &v in &tris[s] { gx += pos[v * 3] as f64 / 3.0; gy += pos[v * 3 + 1] as f64 / 3.0; gz += pos[v * 3 + 2] as f64 / 3.0; }
        out.push(gx); out.push(gy); out.push(gz);
        seen[s] = true;
        todo.push(s as u32);
        while let Some(t) = todo.pop() {
            for &v in &tris[t as usize] {
                for &(_, o) in at.at(key(world(v))) {
                    if !seen[o as usize] { seen[o as usize] = true; todo.push(o); }
                }
            }
        }
    }
    out
}

/// whether one of `pts` (map x, y pairs) lies in a grass triangle of a mesh (`mark` one byte a vertex, `want` its value)
/// where it stands (`m`)
#[wasm_bindgen]
pub fn turf_hit(pos: &[f32], idx: &[u32], mark: &[u8], want: u8, m: &[f64], pts: &[f64]) -> bool {
    if pts.is_empty() { return false; }
    let (xa, ya, xb, yb) = bbox(pts);
    let e = m;
    let x = |v: usize| e[0] * pos[v * 3] as f64 + e[4] * pos[v * 3 + 1] as f64 + e[8] * pos[v * 3 + 2] as f64 + e[12];
    let y = |v: usize| -(e[2] * pos[v * 3] as f64 + e[6] * pos[v * 3 + 1] as f64 + e[10] * pos[v * 3 + 2] as f64 + e[14]);
    for vs in marked(idx, pos.len() / 3, mark, 1, 0, want, false) {
        let tri = [x(vs[0]), y(vs[0]), x(vs[1]), y(vs[1]), x(vs[2]), y(vs[2])];
        let txa = tri[0].min(tri[2]).min(tri[4]);
        let txb = tri[0].max(tri[2]).max(tri[4]);
        let tya = tri[1].min(tri[3]).min(tri[5]);
        let tyb = tri[1].max(tri[3]).max(tri[5]);
        if txb < xa || txa > xb || tyb < ya || tya > yb { continue; }
        for p in pts.chunks_exact(2) {
            if p[0] >= txa && p[0] <= txb && p[1] >= tya && p[1] <= tyb && inside(p[0], p[1], &tri) { return true; }
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    const ID: [f64; 16] = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];

    #[test]
    fn js_round_is_halves_up() {
        assert_eq!(js_round(2.5), 3);
        assert_eq!(js_round(-2.5), -2);
        assert_eq!(js_round(-2.6), -3);
    }

    #[test]
    fn two_squares_of_grass_joined_and_one_apart() {
        // two quads touching at x = 1 (grass), one far off (grass), one under the point not grass
        let pos: Vec<f32> = vec![
            0., 0., 0., 1., 0., 0., 1., 0., -1., 0., 0., -1., // quad a: x 0..1, north 0..1
            1., 0., 0., 2., 0., 0., 2., 0., -1., 1., 0., -1., // quad b: x 1..2
            9., 0., 0., 10., 0., 0., 10., 0., -1., 9., 0., -1., // quad c, apart
        ];
        let idx: Vec<u32> = vec![0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11];
        let mark = vec![11u8; 12];
        let mut t = Turf::new();
        t.add(&pos, &idx, &mark, 1, 0, 11, false, &ID, 7, 0.5, -0.5);
        assert_eq!(t.seed_src(), 7);
        let runs = t.runs(60000);
        assert!(!runs.is_empty());
        assert_eq!(t.comp.len(), 4);
        let ring = [-1.0, -1.0, 3.0, -1.0, 3.0, 2.0, -1.0, 2.0];
        let seeds = site_seeds(&pos, &idx, &[13u8, 13, 13, 13].repeat(12), &ID, &ring);
        assert_eq!(seeds.len(), 3);
        assert!(turf_hit(&pos, &idx, &mark, 11, &ID, &[1.5, 0.5]));
        assert!(!turf_hit(&pos, &idx, &mark, 11, &ID, &[5.0, 0.5]));
    }

    #[test]
    fn ring_runs_of_a_square() {
        let ring = [0.0, 0.0, 30.0, 0.0, 30.0, 30.0, 0.0, 30.0];
        let r = ring_runs(&ring, 100, 100, 0.0, 30.0, 10.0);
        assert_eq!(r, vec![0, 0, 3, 1, 0, 3, 2, 0, 3]);
        assert_eq!(ring_grid(&ring, 10.0, 0).len(), 18);
        assert!(any_inside(&[5.0, 5.0], &ring));
    }
}
