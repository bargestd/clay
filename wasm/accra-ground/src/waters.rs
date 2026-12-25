//! Where there is water, how deep it is and how far off its banks: the maps the water worker makes of the heightmaps, the coast
//! field and the ground's classes (src/render/water/water.worker.ts, which only hands them on). In TypeScript there until 24 Dec
//! 2026; tools/sea/waterscheck.mjs holds this against it, to the bit but for one thing that was wrong there: a number just under
//! a power of two (1.9999 m) could become half of it as a half float, the carry out of its mantissa being lost (`half`).
//!
//! Every array here is over the whole ground, so what is done with is let go at once: the worker ends after one answer, but a
//! module's memory never shrinks while it lives.
use crate::js::{hi, hyp, jround, lo, or1};
use std::mem::take;
use wasm_bindgen::prelude::*;

/// a grid over the ground: cells a row and rows (north first), its north-west corner (east, north), a cell's size, m
#[derive(Clone, Copy)]
struct Grid { w: usize, h: usize, x0: f64, y1: f64, res: f64 }
impl Grid {
    fn read(a: &[f64]) -> Grid { Grid { w: a[0] as usize, h: a[1] as usize, x0: a[2], y1: a[3], res: a[4] } }
    fn x(&self, i: usize) -> f64 { self.x0 + (i as f64 + 0.5) * self.res }
    fn y(&self, j: usize) -> f64 { self.y1 - (j as f64 + 0.5) * self.res }
}
/// a heightmap's numbers in metres
#[derive(Clone, Copy)]
struct Metres { off: f64, step: f64 }
impl Metres {
    #[inline(always)]
    fn of(&self, u: u16) -> f64 { self.off + u as f64 * self.step }
    #[inline(always)]
    fn back(&self, z: f64) -> u16 { lo(65535.0, hi(0.0, jround((z - self.off) / self.step))) as u16 }
}

/// a half float, rounded; the carry goes on into the exponent
#[inline(always)]
fn half(v: f64) -> u16 {
    let x = (v as f32).to_bits();
    let sign = (x >> 16 & 0x8000) as u16;
    let (e, m) = ((x >> 23 & 0xff) as i32 - 112, x & 0x7f_ffff);
    if e <= 0 { return if e < -10 { sign } else { sign | ((((m | 0x80_0000) >> (1 - e)) + 0x1000) >> 13) as u16 }; }
    if e >= 31 { return sign | 0x7c00; }
    sign | (((e as u32) << 10) + ((m + 0x1000) >> 13)) as u16
}

// ---- how far

const FAR: f64 = 1e12;

/// Euclidean distance, in cells, from every cell to the nearest one that is `on` (Felzenszwalb and Huttenlocher: the squared
/// distance along the rows, then down the columns); `nearest`: that cell. Of two as near along a row, the one to the west
fn distance(on: &[u8], w: usize, h: usize, mut nearest: Option<&mut Vec<u32>>) -> Vec<f32> {
    let mut d = vec![0.0f32; w * h];
    let mut col = if nearest.is_some() { vec![0u32; w * h] } else { Vec::new() };
    // along a row: the nearest to the west and the nearest to the east
    for (j, (row, d)) in on.chunks_exact(w).zip(d.chunks_exact_mut(w)).enumerate() {
        let mut col = if col.is_empty() { None } else { Some(&mut col[j * w..(j + 1) * w]) };
        let Some(first) = row.iter().position(|v| *v != 0) else {
            d.fill(FAR as f32);
            if let Some(c) = &mut col { for (q, c) in c.iter_mut().enumerate() { *c = q as u32; } }
            continue;
        };
        let (mut west, mut q) = (first, 0);
        while q < w {
            // (from one that is on to the next: the first half goes to the one, the rest to the other)
            let east = if q <= first { first } else { row[q..].iter().position(|v| *v != 0).map_or(usize::MAX, |k| q + k) };
            let end = if east == usize::MAX { w } else { east + 1 };
            for q in q..end {
                let v = if q >= west && (east == usize::MAX || q - west <= east - q) { west } else { east };
                let s = q.abs_diff(v) as f64;
                d[q] = (s * s) as f32;
                if let Some(c) = &mut col { c[q] = v as u32; }
            }
            west = east;
            q = end;
        }
    }
    // down the columns, some side by side: a column's cells lie a row apart in memory
    const B: usize = 16;
    let (mut f, mut v, mut z) = (vec![0.0f64; B * h], vec![0u32; h], vec![0.0f64; h + 1]);
    for i0 in (0..w).step_by(B) {
        let n = B.min(w - i0);
        for (q, r) in d.chunks_exact(w).enumerate() { for c in 0..n { f[c * h + q] = r[i0 + c] as f64; } }
        for c in 0..n {
            let (f, i) = (&f[c * h..(c + 1) * h], i0 + c);
            let at = |q: usize, p: usize| {
                let (q1, p1) = (q as f64, p as f64);
                (f[q] + q1 * q1 - (f[p] + p1 * p1)) / (2.0 * q1 - 2.0 * p1)
            };
            let mut k = 0;
            (v[0], z[0], z[1]) = (0, -FAR, FAR);
            for q in 1..h {
                let mut s = at(q, v[k] as usize);
                while s <= z[k] { k -= 1; s = at(q, v[k] as usize); }
                k += 1;
                (v[k], z[k], z[k + 1]) = (q as u32, s, FAR);
            }
            k = 0;
            for q in 0..h {
                while z[k + 1] < q as f64 { k += 1; }
                let p = v[k] as usize;
                let s = q as f64 - p as f64;
                d[q * w + i] = (s * s + f[p]) as f32;
                if let Some(t) = nearest.as_deref_mut() { t[q * w + i] = (p * w) as u32 + col[p * w + i]; }
            }
        }
    }
    for v in &mut d { *v = v.sqrt(); }
    d
}

// ---- the sea's extent (src/gen/seaOutline.ts says what it is)

/// how far (ring texels, 62.5 m each) the default reaches inland of the sea, and the most nodes it has
const GROW: usize = 2;
const MAX_NODES: usize = 400;

/// the default extent traced from the ring heightmap: the sea joined to its southern edge, grown, its outline made simpler
fn default_ring(z: &[u16], g: &Grid, m: Metres) -> Vec<[f64; 2]> {
    let (w, h) = (g.w, g.h);
    let wet = |k: usize| m.of(z[k]) < 0.0;
    let mut cur = vec![0u8; w * h];
    let mut stack: Vec<u32> = Vec::new();
    for k in (h - 1) * w..h * w { if wet(k) { cur[k] = 1; stack.push(k as u32); } }
    while let Some(k) = stack.pop() {
        let k = k as usize;
        for q in beside(k, w, h).into_iter().flatten() { if cur[q] == 0 && wet(q) { cur[q] = 1; stack.push(q as u32); } }
    }
    for _ in 0..GROW {
        let was = cur.clone();
        for j in 0..h {
            for i in 0..w {
                let k = j * w + i;
                if (i > 0 && was[k - 1] != 0) || (i + 1 < w && was[k + 1] != 0) || (j > 0 && was[k - w] != 0) || (j + 1 < h && was[k + w] != 0) { cur[k] = 1; }
            }
        }
    }
    let pts: Vec<[f64; 2]> = boundary(&cur, w, h).into_iter().map(|k| [g.x0 + (k as usize % (w + 1)) as f64 * g.res, g.y1 - (k as usize / (w + 1)) as f64 * g.res]).collect();
    let mut tol = g.res;
    let mut out = simplify(&pts, tol);
    while out.len() > MAX_NODES { tol *= 1.4; out = simplify(&pts, tol); }
    out
}
/// the cells beside a cell: west, east, north, south
#[inline(always)]
fn beside(k: usize, w: usize, h: usize) -> [Option<usize>; 4] {
    let i = k % w;
    [(i > 0).then(|| k - 1), (i + 1 < w).then_some(k + 1), (k >= w).then(|| k - w), (k + w < w * h).then_some(k + w)]
}

/// the outline of the largest region of set cells, as cell corners (i + j (w + 1)), the region on its left
fn boundary(m: &[u8], w: usize, h: usize) -> Vec<u32> {
    let c = |i: usize, j: usize| (i + j * (w + 1)) as u32;
    let at = |i: usize, j: usize| m[j * w + i] != 0;
    // every edge between a set cell and one that is not, the set one on its left; out of a corner there go two at most (where
    // two set cells meet only there). `first`: the corners in the order they were come upon
    let (mut next, mut first): (Vec<[u32; 2]>, Vec<u32>) = (vec![[u32::MAX; 2]; (w + 1) * (h + 1)], Vec::new());
    let mut add = |a: u32, b: u32| {
        let l = &mut next[a as usize];
        if l[0] == u32::MAX { l[0] = b; first.push(a); } else { l[1] = b; }
    };
    for j in 0..h {
        for i in 0..w {
            if !at(i, j) { continue; }
            if j == 0 || !at(i, j - 1) { add(c(i + 1, j), c(i, j)); }
            if j + 1 >= h || !at(i, j + 1) { add(c(i, j + 1), c(i + 1, j + 1)); }
            if i == 0 || !at(i - 1, j) { add(c(i, j), c(i, j + 1)); }
            if i + 1 >= w || !at(i + 1, j) { add(c(i + 1, j + 1), c(i + 1, j)); }
        }
    }
    let row = (w + 1) as i64;
    let way = |a: u32, b: u32| { let (a, b) = (a as i64, b as i64); (b % row - a % row, b / row - a / row) };
    let mut best: Vec<u32> = Vec::new();
    for start in first {
        let mut run: Vec<u32> = Vec::new();
        let (mut k, mut prev) = (start, None);
        loop {
            let l = next[k as usize];
            if l[0] == u32::MAX { break; }
            // (of two, the leftmost turn: it keeps to the cell it came along, as the flood does, so each loop closes on itself)
            let mut pick = usize::from(l[1] != u32::MAX);
            if let (Some(p), true) = (prev, pick == 1) {
                let (dx, dy) = way(p, k);
                let turn = |b: u32| { let (ex, ey) = way(k, b); dx * ey - dy * ex };
                pick = usize::from(turn(l[1]) < turn(l[0]));
            }
            next[k as usize] = [l[1 - pick], u32::MAX];
            run.push(k);
            prev = Some(k);
            k = l[pick];
            if k == start { break; }
        }
        if run.len() > best.len() { best = run; }
    }
    best
}

/// Douglas and Peucker on a closed ring, split at its two farthest points
fn simplify(q: &[[f64; 2]], tol: f64) -> Vec<[f64; 2]> {
    let n = q.len();
    if n <= 4 { return q.to_vec(); }
    let (mut b, mut far) = (0, -1.0);
    for (i, p) in q.iter().enumerate().skip(1) {
        let d = (p[0] - q[0][0]) * (p[0] - q[0][0]) + (p[1] - q[0][1]) * (p[1] - q[0][1]);
        if d > far { (far, b) = (d, i); }
    }
    let mut keep = vec![false; n];
    (keep[0], keep[b]) = (true, true);
    let mut todo = vec![(0, b), (b, 0)];
    while let Some((s, e)) = todo.pop() {
        let len = (e + n - s) % n;
        if len < 2 { continue; }
        let (p0, p1) = (q[s], q[e]);
        let (dx, dy) = (p1[0] - p0[0], p1[1] - p0[1]);
        let l = or1(hyp(dx, dy));
        let (mut mi, mut md) = (0, -1.0);
        for t in 1..len {
            let k = (s + t) % n;
            let d = ((q[k][0] - p0[0]) * dy - (q[k][1] - p0[1]) * dx).abs() / l;
            if d > md { (md, mi) = (d, k); }
        }
        if md > tol { keep[mi] = true; todo.push((s, mi)); todo.push((mi, e)); }
    }
    q.iter().zip(&keep).filter(|(_, k)| **k).map(|(p, _)| *p).collect()
}

/// 1 where a cell's middle is inside the ring, a row at a time
fn raster(q: &[[f64; 2]], g: &Grid) -> Vec<u8> {
    let mut out = vec![0u8; g.w * g.h];
    let mut xs: Vec<f64> = Vec::new();
    for (j, row) in out.chunks_exact_mut(g.w).enumerate() {
        let y = g.y(j);
        xs.clear();
        let mut p = q[q.len() - 1];
        for &c in q {
            if (p[1] > y) != (c[1] > y) { xs.push(p[0] + ((y - p[1]) / (c[1] - p[1])) * (c[0] - p[0])); }
            p = c;
        }
        xs.sort_by(f64::total_cmp);
        for s in xs.chunks_exact(2) {
            let (a, b) = (hi(0.0, ((s[0] - g.x0) / g.res - 0.5).ceil()), lo(g.w as f64 - 1.0, ((s[1] - g.x0) / g.res - 0.5).floor()));
            if b >= a { row[a as usize..=b as usize].fill(1); }
        }
    }
    out
}

/// the terrain's quadtree (terrainMaps.ts NODE): its corner, the finest nodes' size and count a side, its levels
const NODE_X0: f64 = -40000.0;
const NODE_Y1: f64 = 40000.0;
const NODE: f64 = 156.25;
const NODES: usize = 512;
const LEVELS: usize = 10;

/// for every node 1 where all of it, and a cell round it, is inside the extent
fn node_flags(mask: &[u8], g: &Grid) -> Vec<u8> {
    let mut out = vec![0u8; (0..LEVELS).map(|l| (NODES >> l) * (NODES >> l)).sum()];
    let (w, h) = (g.w as i64, g.h as i64);
    for j in 0..NODES {
        let y1 = NODE_Y1 - j as f64 * NODE;
        let (b0, b1) = (((g.y1 - y1) / g.res).floor() as i64 - 1, ((g.y1 - (y1 - NODE)) / g.res).ceil() as i64);
        for i in 0..NODES {
            let x0 = NODE_X0 + i as f64 * NODE;
            let (a0, a1) = (((x0 - g.x0) / g.res).floor() as i64 - 1, ((x0 + NODE - g.x0) / g.res).ceil() as i64);
            let all = a0 >= 0 && b0 >= 0 && a1 < w && b1 < h && (b0..=b1).all(|b| mask[(b * w + a0) as usize..=(b * w + a1) as usize].iter().all(|m| *m != 0));
            out[j * NODES + i] = all as u8;
        }
    }
    // a coarser node is all sea when its four quarters are
    let mut at = 0;
    for l in 1..LEVELS {
        let (n, m) = (NODES >> l, NODES >> (l - 1));
        let (was, now) = out[at..].split_at_mut(m * m);
        for j in 0..n { for i in 0..n { let o = 2 * j * m + 2 * i; now[j * n + i] = was[o] & was[o + 1] & was[o + m] & was[o + m + 1]; } }
        at += m * m;
    }
    out
}

/// land is capped here in the sea bed's textures: only its sign matters there, and a bluff must not bleed into the depth
const CAP: f64 = 0.5;
/// a heightmap as the sea bed's texture: half floats, capped, land outside the extent
fn bed_texels(z: &[u16], m: Metres, inside: &[u8]) -> Vec<u16> {
    // (a table of all there can be: a heightmap has some hundred times as many cells as numbers)
    let of: Vec<u16> = (0..=u16::MAX).map(|u| half(lo(m.of(u), CAP))).collect();
    let land = half(CAP);
    z.iter().zip(inside).map(|(u, i)| if *i == 0 { land } else { of[*u as usize] }).collect()
}

fn points(p: &[f64]) -> Vec<[f64; 2]> { p.chunks_exact(2).map(|p| [p[0], p[1]]).collect() }

/// the sea's extent made into what each part of the game reads (water.worker.ts SeaAssets)
#[wasm_bindgen]
pub struct SeaExtent { ring: Vec<f64>, mask: Vec<u8>, nodes: Vec<u8>, bed_detail: Vec<u16>, bed_ring: Vec<u16> }
#[wasm_bindgen]
impl SeaExtent {
    /// `detail` (empty: no beds are asked for) and `ring`, the heightmaps, with their grids (cells a row, rows, west, north, size);
    /// metres are `off` + n x `step`; `pts`: the extent (x, y each), empty: the default
    #[wasm_bindgen(constructor)]
    pub fn new(detail: &[u16], dg: &[f64], ring: &[u16], rg: &[f64], off: f64, step: f64, pts: &[f64]) -> SeaExtent {
        let (g, m) = (Grid::read(rg), Metres { off, step });
        let q = if pts.len() >= 6 { points(pts) } else { default_ring(ring, &g, m) };
        let mask = raster(&q, &g);
        let nodes = node_flags(&mask, &g);
        let (bed_detail, bed_ring) = if detail.is_empty() { Default::default() } else { (bed_texels(detail, m, &raster(&q, &Grid::read(dg))), bed_texels(ring, m, &mask)) };
        SeaExtent { ring: q.concat(), mask, nodes, bed_detail, bed_ring }
    }
    // (each is given once)
    pub fn ring(&mut self) -> Vec<f64> { take(&mut self.ring) }
    pub fn mask(&mut self) -> Vec<u8> { take(&mut self.mask) }
    pub fn nodes(&mut self) -> Vec<u8> { take(&mut self.nodes) }
    pub fn bed_detail(&mut self) -> Vec<u16> { take(&mut self.bed_detail) }
    pub fn bed_ring(&mut self) -> Vec<u16> { take(&mut self.bed_ring) }
}

/// water behind a passage narrower than this (m) is sheltered from the open sea, which is water this far (m) from land
const PASSAGE: f64 = 250.0;
const OPEN_WATER: f64 = 300.0;
/// where the sea is not open sea, 0 to 1 in half floats: ground below sea level that the open sea (which reaches the ground's
/// edges) only gets to through a gap narrower than PASSAGE. Those are the lagoons that are open to it (the Densu delta) and the
/// basins behind breakwaters: still, silted water at sea level, which the heightmap cannot tell from sea
#[wasm_bindgen]
pub fn sea_sheltered(z: &[u16], w: usize, h: usize, res: f64, off: f64, step: f64) -> Vec<u16> {
    let m = Metres { off, step };
    let land: Vec<u8> = z.iter().map(|u| (m.of(*u) >= 0.0) as u8).collect();
    let mut open = vec![0u8; w * h];
    let reach = PASSAGE / 2.0 / res;
    {
        // flooded from the edges through water at least PASSAGE wide, and from there let back out to the shores. It starts where the
        // edge crosses wide water: a lagoon the edge cuts through is not the open sea
        let from = distance(&land, w, h, None);
        let mut stack: Vec<u32> = Vec::new();
        let mut seed = |o: usize, stack: &mut Vec<u32>| if open[o] == 0 && from[o] as f64 > reach { open[o] = 1; stack.push(o as u32); };
        let edges = (0..w).chain((h - 1) * w..h * w).chain((0..h).flat_map(|j| [j * w, j * w + w - 1]));
        for o in edges { if from[o] as f64 * res > OPEN_WATER { seed(o, &mut stack); } }
        while let Some(k) = stack.pop() { for q in beside(k as usize, w, h).into_iter().flatten() { seed(q, &mut stack); } }
    }
    let from = distance(&open, w, h, None);
    let mask: Vec<u8> = land.iter().zip(&from).map(|(l, d)| (*l == 0 && *d as f64 > reach + 1.5) as u8).collect();
    drop((land, open, from));
    // softened over a cell either way: the look changes across the mouth, not at a line
    let of: Vec<[u16; 10]> = (0..10).map(|n| std::array::from_fn(|s| half(s as f64 / hi(n as f64, 1.0)))).collect();
    let mut out = vec![0u16; w * h];
    for (j, row) in out.chunks_exact_mut(w).enumerate() {
        let rows = j.saturating_sub(1)..=(j + 1).min(h - 1);
        for (i, o) in row.iter_mut().enumerate() {
            let (a, b) = (i.saturating_sub(1), (i + 1).min(w - 1));
            let s: u8 = rows.clone().map(|j| mask[j * w + a..=j * w + b].iter().sum::<u8>()).sum();
            *o = of[rows.clone().count() * (b - a + 1)][s as usize];
        }
    }
    out
}

/// the coast field's distance to the waterline alone, in half floats: beyond what is stored, far off on the side it is on
/// (terrainMaps.ts coastTexels' first channel)
#[wasm_bindgen]
pub fn coast_distance(rows: &[i32], data: &[f32], w: usize, h: usize) -> Vec<u16> {
    let (land, sea) = (half(4096.0), half(-4096.0));
    let mut out = vec![0u16; w * h];
    for (row, r) in out.chunks_exact_mut(w).zip(rows.chunks_exact(4)).take(h) {
        let (i0, i1, o) = (r[0] as usize, r[1] as usize, r[2] as usize);
        let side = |bit: i32| if r[3] & bit != 0 { sea } else { land };
        if i1 <= i0 { row.fill(side(1)); continue; }
        row[..i0].fill(side(1));
        for (k, v) in row[i0..i1].iter_mut().enumerate() { *v = half(data[o + k * 4] as f64); }
        row[i1..].fill(side(2));
    }
    out
}

// ---- the sea's bed

/// smooth noise in -1..1 on a lattice of `l` m, an integer hash for its corners (the pipeline's _value_noise)
fn value_noise(x: f64, y: f64, l: f64, seed: u32) -> f64 {
    let (fx, fy) = (x / l, y / l);
    let (ix, iy) = (fx.floor(), fy.floor());
    let (tx, ty) = (fx - ix, fy - iy);
    let (tx, ty) = (tx * tx * (3.0 - 2.0 * tx), ty * ty * (3.0 - 2.0 * ty));
    let v = |i: f64, j: f64| {
        let mut h = (i as i64 as u32).wrapping_mul(1597334677) ^ (j as i64 as u32).wrapping_mul(3812015801) ^ seed.wrapping_mul(2654435761);
        h = (h ^ (h >> 15)).wrapping_mul(2246822519);
        h ^= h >> 13;
        h as f64 / 4294967295.0 * 2.0 - 1.0
    };
    (v(ix, iy) * (1.0 - tx) + v(ix + 1.0, iy) * tx) * (1.0 - ty) + (v(ix, iy + 1.0) * (1.0 - tx) + v(ix + 1.0, iy + 1.0) * tx) * ty
}
/// the bed's banks and hollows, -1..1 (the pipeline's SEA_ROUGH layers), as much of them as a grid of `res` m holds
fn rough(x: f64, y: f64, res: f64) -> f64 {
    const LAYERS: [(f64, f64); 5] = [(3000.0, 8.0), (1200.0, 4.5), (500.0, 2.2), (220.0, 1.0), (130.0, 0.5)];
    let mut n = 0.0;
    for (k, (l, a)) in LAYERS.into_iter().enumerate() { if l >= 4.0 * res { n += (a / 16.2) * value_noise(x + k as f64 * 977.0, y - k as f64 * 613.0, l, 80 + k as u32); } }
    n
}

/// the bed as the editor shapes it (water.worker.ts BedShape): depth, edge, falloff, taper
struct Shape { depth: f64, edge: f64, falloff: f64, taper: f64 }
impl Shape {
    /// how far down the bed falls (0 at the edge .. 1 at full depth) at `d` m from the shore
    fn fall(&self, d: f64) -> f64 {
        let u = lo(1.0, hi(0.0, (d - self.edge) / hi(self.falloff, 1.0)));
        let p = 1.0 + 6.0 * (self.taper - 0.5).abs();
        if self.taper < 0.5 { 1.0 - (1.0 - u).powf(p) } else { u.powf(p) }
    }
    /// a height `z0` at (x, y), `d` m off the shore, on a grid of `res` m
    fn at(&self, z0: f64, d: f64, x: f64, y: f64, res: f64) -> f64 {
        let s = self.fall(d);
        if s <= 0.0 { return z0; }
        // (banks and hollows of an eighth of the depth either way, as deep water's in the pipeline's bed)
        let zt = lo(-1.0, -self.depth + 0.12 * lo(self.depth, 100.0) * rough(x, y, res));
        lo(-0.3, z0 + (zt - z0) * s)
    }
}

/// the sea on a grid: inside the extent, below sea level; the first row that has some and the one after the last
struct Wet { inside: Vec<u8>, sea: Vec<u8>, rows: [usize; 2] }
impl Wet {
    fn new(q: &[[f64; 2]], z: &[u16], g: &Grid, m: Metres) -> Wet {
        let inside = raster(q, g);
        let sea: Vec<u8> = inside.iter().zip(z).map(|(i, u)| (*i == 1 && m.of(*u) < 0.0) as u8).collect();
        let some = |r: &[u8]| r.iter().any(|v| *v != 0);
        let end = sea.chunks_exact(g.w).rposition(some).map_or(0, |j| j + 1);
        Wet { rows: [sea.chunks_exact(g.w).position(some).unwrap_or(end), end], inside, sea }
    }
    fn off_shore(&self, g: &Grid) -> Vec<f32> { distance(&self.sea.iter().map(|s| 1 - s).collect::<Vec<u8>>(), g.w, g.h, None) }
}

/// the bed shaped in both heightmaps
fn shaped(s: &Shape, d0: &[u16], dg: &Grid, sd: &Wet, r0: &[u16], rg: &Grid, sr: &Wet, m: Metres) -> (Vec<u16>, Vec<u16>) {
    let (mut detail, mut ring) = (d0.to_vec(), r0.to_vec());
    // distance from the shore, m: on the ring, which holds the whole coast; on the detail grid its own, but never more than the
    // ring's (land beyond the detail box is only in the ring)
    let (from_r, from_d) = (sr.off_shore(rg), sd.off_shore(dg));
    let on_ring = |x: f64, y: f64| {
        let (fi, fj) = ((x - rg.x0) / rg.res - 0.5, (rg.y1 - y) / rg.res - 0.5);
        let (i, j) = (lo(rg.w as f64 - 2.0, hi(0.0, fi.floor())), lo(rg.h as f64 - 2.0, hi(0.0, fj.floor())));
        let (tx, ty, o) = (lo(1.0, hi(0.0, fi - i)), lo(1.0, hi(0.0, fj - j)), j as usize * rg.w + i as usize);
        let at = |k: usize| from_r[k] as f64;
        ((at(o) * (1.0 - tx) + at(o + 1) * tx) * (1.0 - ty) + (at(o + rg.w) * (1.0 - tx) + at(o + rg.w + 1) * tx) * ty) * rg.res
    };
    for j in sd.rows[0]..sd.rows[1] {
        let y = dg.y(j);
        for i in 0..dg.w {
            let o = j * dg.w + i;
            if sd.sea[o] == 0 { continue; }
            let x = dg.x(i);
            let dist = lo((from_d[o] as f64 - 0.5) * dg.res, on_ring(x, y));
            detail[o] = m.back(s.at(m.of(d0[o]), dist, x, y, dg.res));
        }
    }
    // the ring: inside the detail box moved by what the bed moved there (its 2 x 2 means), outside the same bed with the layers
    // it can hold
    let (i0, j0) = (jround((dg.x0 - rg.x0) / rg.res) as i64, jround((rg.y1 - dg.y1) / rg.res) as i64);
    let (dw, dh) = ((dg.w >> 1) as i64, (dg.h >> 1) as i64);
    for j in sr.rows[0]..sr.rows[1] {
        let y = rg.y(j);
        for i in 0..rg.w {
            let o = j * rg.w + i;
            if sr.sea[o] == 0 { continue; }
            let (a, b) = (i as i64 - i0, j as i64 - j0);
            ring[o] = if a >= 0 && b >= 0 && a < dw && b < dh {
                let mut delta = 0.0;
                for q in 0..4 { let k = (2 * b as usize + (q >> 1)) * dg.w + 2 * a as usize + (q & 1); delta += (detail[k] as f64 - d0[k] as f64) * m.step; }
                m.back(m.of(r0[o]) + delta / 4.0)
            } else {
                m.back(s.at(m.of(r0[o]), (from_r[o] as f64 - 0.5) * rg.res, rg.x(i), y, rg.res))
            };
        }
    }
    (detail, ring)
}

/// how steep the ground is, east and north, in half floats, and that halved again and again down to one cell, one after another
fn slope_mips(z: &[u16], g: &Grid, step: f64) -> Vec<u16> {
    let (w, h) = (g.w, g.h);
    let mut cur = vec![[0.0f32; 2]; w * h];
    for j in 0..h {
        let (jn, js) = (j.saturating_sub(1), (j + 1).min(h - 1));
        let (row, north, south) = (&z[j * w..(j + 1) * w], &z[jn * w..(jn + 1) * w], &z[js * w..(js + 1) * w]);
        let down = (js - jn) as f64 * g.res;
        for (i, c) in cur[j * w..(j + 1) * w].iter_mut().enumerate() {
            let (a, b) = (i.saturating_sub(1), (i + 1).min(w - 1));
            *c = [((row[b] as f64 - row[a] as f64) * step / ((b - a) as f64 * g.res)) as f32, ((north[i] as f64 - south[i] as f64) * step / down) as f32];
        }
    }
    let (mut cw, mut ch) = (w, h);
    let mut out = Vec::with_capacity(w * h * 2 * 4 / 3 + 64);
    loop {
        out.extend(cur.iter().flatten().map(|v| half(*v as f64)));
        if cw == 1 && ch == 1 { return out; }
        let (nw, nh) = ((cw >> 1).max(1), (ch >> 1).max(1));
        // (in place: what is written lies before what is still to be read)
        for j in 0..nh {
            let (j0, j1) = ((2 * j).min(ch - 1) * cw, (2 * j + 1).min(ch - 1) * cw);
            for i in 0..nw {
                let (i0, i1) = ((2 * i).min(cw - 1), (2 * i + 1).min(cw - 1));
                let q = [cur[j0 + i0], cur[j0 + i1], cur[j1 + i0], cur[j1 + i1]];
                cur[j * nw + i] = std::array::from_fn(|c| (0.25 * (q[0][c] as f64 + q[1][c] as f64 + q[2][c] as f64 + q[3][c] as f64)) as f32);
            }
        }
        cur.truncate(nw * nh);
        (cw, ch) = (nw, nh);
    }
}

/// the lowest and the highest ground of every node at every level, from the heights that can reach it: the bicubic takes two
/// cells more, and a metre for where it swings over (terrainMaps.ts nodeBounds, without the coast and the gradings)
fn node_bounds(grids: [(&[u16], &Grid); 2], m: Metres) -> Vec<f32> {
    let mut range = vec![[u16::MAX, u16::MIN]; NODES * NODES];
    // the cells each node of a row, or a column, takes in: first and one after the last
    let reach = |n: usize, at: &dyn Fn(usize) -> f64, r: f64| {
        let mut out = vec![[usize::MAX, 0]; NODES];
        for i in 0..n {
            let c = at(i);
            let (a, b) = (hi(0.0, ((c - r) / NODE).floor()), lo(NODES as f64 - 1.0, ((c + r) / NODE).floor()));
            if b >= a { for o in &mut out[a as usize..=b as usize] { *o = [o[0].min(i), i + 1]; } }
        }
        out
    };
    for (z, g) in grids {
        let cols = reach(g.w, &|i| g.x(i) - NODE_X0, 2.0 * g.res);
        let rows = reach(g.h, &|j| NODE_Y1 - g.y(j), 2.0 * g.res);
        for (nj, r) in rows.iter().enumerate() {
            for j in r[0].min(r[1])..r[1] {
                let row = &z[j * g.w..(j + 1) * g.w];
                for (o, c) in range[nj * NODES..(nj + 1) * NODES].iter_mut().zip(&cols) {
                    for u in &row[c[0].min(c[1])..c[1]] { *o = [o[0].min(*u), o[1].max(*u)]; }
                }
            }
        }
    }
    let mut out = vec![0.0f32; (0..LEVELS).map(|l| (NODES >> l) * (NODES >> l) * 2).sum()];
    for (o, r) in out.chunks_exact_mut(2).zip(&range) {
        let none = r[0] > r[1];
        o[0] = if none { f32::INFINITY } else { (m.of(r[0]) as f32 as f64 - 1.0) as f32 };
        o[1] = if none { f32::NEG_INFINITY } else { (m.of(r[1]) as f32 as f64 + 1.0) as f32 };
    }
    let mut at = 0;
    for l in 1..LEVELS {
        let (n, p) = (NODES >> l, NODES >> (l - 1));
        let (was, now) = out[at..].split_at_mut(p * p * 2);
        for j in 0..n {
            for i in 0..n {
                let q = (2 * j * p + 2 * i) * 2;
                let four = [q, q + 2, q + 2 * p, q + 2 * p + 2];
                now[(j * n + i) * 2] = four.iter().fold(f32::INFINITY, |a, k| a.min(was[*k]));
                now[(j * n + i) * 2 + 1] = four.iter().fold(f32::NEG_INFINITY, |a, k| a.max(was[*k + 1]));
            }
        }
        at += p * p * 2;
    }
    out
}

/// the sea bed in both heightmaps, and what the renderers make of them (water.worker.ts SeaBedAssets)
#[wasm_bindgen]
pub struct SeaBedMaps { detail: Vec<u16>, ring: Vec<u16>, rows: [usize; 4], slopes: [Vec<u16>; 2], nodes: Vec<f32>, beds: [Vec<u16>; 2] }
#[wasm_bindgen]
impl SeaBedMaps {
    /// as SeaExtent's; `shape`: depth, edge, falloff, taper, or empty: the bed as it is
    #[wasm_bindgen(constructor)]
    #[allow(clippy::too_many_arguments)]
    pub fn new(detail: Vec<u16>, dg: &[f64], ring: Vec<u16>, rg: &[f64], off: f64, step: f64, pts: &[f64], shape: &[f64]) -> SeaBedMaps {
        let (dg, rg, m) = (Grid::read(dg), Grid::read(rg), Metres { off, step });
        let q = if pts.len() >= 6 { points(pts) } else { default_ring(&ring, &rg, m) };
        let (sd, sr) = (Wet::new(&q, &detail, &dg, m), Wet::new(&q, &ring, &rg, m));
        let (detail, ring) = match shape {
            &[depth, edge, falloff, taper] => shaped(&Shape { depth, edge, falloff, taper }, &detail, &dg, &sd, &ring, &rg, &sr, m),
            _ => (detail, ring),
        };
        SeaBedMaps {
            rows: [sd.rows[0], sd.rows[1], sr.rows[0], sr.rows[1]],
            beds: [bed_texels(&detail, m, &sd.inside), bed_texels(&ring, m, &sr.inside)],
            slopes: [slope_mips(&detail, &dg, step), slope_mips(&ring, &rg, step)],
            nodes: node_bounds([(&ring, &rg), (&detail, &dg)], m),
            detail, ring,
        }
    }
    pub fn detail(&mut self) -> Vec<u16> { take(&mut self.detail) }
    pub fn ring(&mut self) -> Vec<u16> { take(&mut self.ring) }
    /// the rows that hold sea: the detail grid's first and one after its last, the ring's
    pub fn rows(&self) -> Vec<u32> { self.rows.map(|r| r as u32).to_vec() }
    /// (0: the detail grid's, 1: the ring's)
    pub fn slopes(&mut self, which: usize) -> Vec<u16> { take(&mut self.slopes[which]) }
    pub fn beds(&mut self, which: usize) -> Vec<u16> { take(&mut self.beds[which]) }
    pub fn nodes(&mut self) -> Vec<f32> { take(&mut self.nodes) }
}

// ---- inland water

/// it reaches this far (m) beyond the class cells (water.worker.ts INLAND_REACH says why); a texel of `wet` with water in it;
/// class cells a texel of the coarse levels; a cell of the grid of looks, m
const REACH: f64 = 12.0;
const WET: f64 = -1000.0;
const COARSE: usize = 8;
const LOOK_CELL: f64 = 160.0;

/// a line or a ring of a body with a look of its own
struct Piece { pts: Vec<[f64; 2]>, half: f64, ring: bool }
impl Piece {
    fn has(&self, x: f64, y: f64) -> bool {
        if self.ring {
            let (mut c, mut p) = (false, self.pts[self.pts.len() - 1]);
            for &q in &self.pts {
                if (q[1] > y) != (p[1] > y) && x < ((p[0] - q[0]) * (y - q[1])) / (p[1] - q[1]) + q[0] { c = !c; }
                p = q;
            }
            return c;
        }
        self.pts.windows(2).any(|s| {
            let (a, e) = (s[0], [s[1][0] - s[0][0], s[1][1] - s[0][1]]);
            let l = match hyp(e[0], e[1]) { 0.0 => 1e-9, l => l };
            let t = hi(0.0, lo(1.0, ((x - a[0]) * e[0] + (y - a[1]) * e[1]) / (l * l)));
            hyp(a[0] + e[0] * t - x, a[1] + e[1] * t - y) < self.half
        })
    }
}
/// the bodies with a look of their own (water.worker.ts ownLooks): each its slot, its lines (width, points, x and y each), its
/// rings (points, x and y each)
fn own_looks(v: &[f64]) -> Vec<(u8, Vec<Piece>)> {
    let (mut v, mut out) = (v.iter().copied(), Vec::new());
    let mut next = || v.next();
    while let Some(slot) = next() {
        let mut pieces = Vec::new();
        for ring in [false, true] {
            for _ in 0..next().unwrap_or(0.0) as usize {
                let half = if ring { 0.0 } else { next().unwrap_or(0.0) / 2.0 + 3.0 };
                let n = next().unwrap_or(0.0) as usize;
                let pts = (0..n).map(|_| [next().unwrap_or(0.0), next().unwrap_or(0.0)]).collect();
                pieces.push(Piece { pts, half, ring });
            }
        }
        out.push((slot as u8, pieces));
    }
    out
}

/// inland water (water.worker.ts InlandAssets): the cells the ground's classes call water, where the ground is not below sea level
/// (that is the sea's) and not the open coast's beach (cells the 10 m land cover calls water there are surf)
#[wasm_bindgen]
#[derive(Default)]
pub struct InlandMaps { shore: Vec<u16>, wet: Vec<u16>, level: Vec<u16>, coarse: Vec<u16>, look: Vec<u8>, range: [f64; 2], cells: usize }

#[wasm_bindgen]
impl InlandMaps {
    /// `classes` over `g` (cells a row, rows, west, north, size, east, south); `detail` over `dg`, metres as `off` + n x `step`; the
    /// coast field's rows and numbers over `cg` (none: empty); `bodies`: x, y, level (NaN: none), area, look (0: its name does
    /// not say) each; `rings`: their outlines, one after another: level, how many points, x and y each (none: empty); `levels`: x, y,
    /// level each, the editor's; `own`: see own_looks
    #[wasm_bindgen(constructor)]
    #[allow(clippy::too_many_arguments)]
    pub fn new(classes: &[u8], g: &[f64], detail: &[u16], dg: &[f64], off: f64, step: f64, coast_rows: &[i32], coast: &[f32], cg: &[f64], bodies: &[f64], rings: &[f64], levels: &[f64], own: &[f64]) -> InlandMaps {
        let (east, south, g, dg) = (g[5], g[6], Grid::read(g), Grid::read(dg));
        let (w, h, res) = (g.w, g.h, g.res);
        let bodies: Vec<&[f64]> = bodies.chunks_exact(5).collect();
        // the terrain's height at a cell's middle, bilinear
        let height = |o: usize| -> f64 {
            let fx = lo(hi((g.x(o % w) - dg.x0) / dg.res - 0.5, 0.0), dg.w as f64 - 1.001);
            let fy = lo(hi((dg.y1 - g.y(o / w)) / dg.res - 0.5, 0.0), dg.h as f64 - 1.001);
            let (tx, ty, p) = (fx - fx.floor(), fy - fy.floor(), fy as usize * dg.w + fx as usize);
            let at = |k: usize| detail[k] as f64;
            off + step * ((at(p) * (1.0 - tx) + at(p + 1) * tx) * (1.0 - ty) + (at(p + dg.w) * (1.0 - tx) + at(p + dg.w + 1) * tx) * ty)
        };
        // the cells it may be (not the open coast's beach); then each stretch of them (connected cells) at the level of the body
        // found in it: its surface is no longer the ground under it (the pipeline gives the beds their depth: terrain.py
        // inland_depth), and a body's stretch is inland water however deep its bed. A stretch no body was made for is at the
        // ground's height, which the pipeline left at its surface, and below sea level it is the sea's
        let mut water = vec![0u8; w * h];
        let field = (!cg.is_empty()).then(|| Coast { rows: coast_rows, data: coast, g: Grid::read(cg) });
        for j in 0..h {
            for i in 0..w {
                if classes[j * w + i] & 15 != 9 { continue; }
                let dw = field.as_ref().map_or(f64::NAN, |c| c.at(g.x(i), g.y(j)));
                water[j * w + i] = !(dw.abs() < 55.0) as u8;
            }
        }
        let mut stretch = vec![u32::MAX; w * h];
        let (mut settled, mut todo): (Vec<bool>, Vec<u32>) = (Vec::new(), Vec::new());
        for o in 0..w * h {
            if water[o] == 0 || stretch[o] != u32::MAX { continue; }
            let id = settled.len() as u32;
            settled.push(false);
            stretch[o] = id;
            todo.push(o as u32);
            while let Some(k) = todo.pop() {
                for n in beside(k as usize, w, h).into_iter().flatten() { if water[n] != 0 && stretch[n] == u32::MAX { stretch[n] = id; todo.push(n as u32); } }
            }
        }
        // Connected water may hold several bodies at their own levels (the Weija reservoir, the Densu below its dam and the salt
        // ponds at its mouth are one stretch): each cell takes the level of the body nearest it through the water (a flood from
        // every body's point at once). The editor's levels (drawn or reshaped water) stand for their stretch
        let mut seeds: Vec<(usize, u32, f64, bool)> = Vec::new();
        let mut settle = |x: f64, y: f64, lv: f64, over: bool| {
            let (ci, cj) = (((x - g.x0) / res).floor() as i64, ((g.y1 - y) / res).floor() as i64);
            for r in 0..=4i64 {
                for j in cj - r..=cj + r {
                    for i in ci - r..=ci + r {
                        if i < 0 || j < 0 || i >= w as i64 || j >= h as i64 { continue; }
                        let o = j as usize * w + i as usize;
                        if stretch[o] != u32::MAX { seeds.push((o, stretch[o], lv, over)); settled[stretch[o] as usize] = true; return; }
                    }
                }
            }
        };
        for b in &bodies { if !b[2].is_nan() { settle(b[0], b[1], b[2] - 0.3, false); } }
        for l in levels.chunks_exact(3) { settle(l[0], l[1], l[2], true); }
        let mut over = vec![false; settled.len()];
        for s in &seeds { if s.3 { over[s.1 as usize] = true; } }
        let mut level = vec![f32::NAN; w * h];
        // (first the cells inside a body's own outline, where its bed is under its level, the smaller body's over the larger's: a flood from one point a
        // body does not come through a neck narrower than a cell, and the lagoon behind Labadi's beach was drawn at its bed, 1.2 m under its level, and
        // half of the salt ponds at their neighbour's: 25 Dec 2026)
        for o in within(&g, rings) {
            let (o, lv) = (o.0 as usize, o.1);
            let c = stretch[o];
            if c == u32::MAX || over[c as usize] || height(o) >= lv { continue; }
            level[o] = lv as f32;
            settled[c as usize] = true;
            todo.push(o as u32);
        }
        for (o, c, lv, mine) in seeds { if (mine || !over[c as usize]) && level[o].is_nan() { level[o] = lv as f32; todo.push(o as u32); } }
        let mut head = 0;
        while head < todo.len() {
            let k = todo[head] as usize;
            head += 1;
            for n in beside(k, w, h).into_iter().flatten() { if water[n] != 0 && level[n].is_nan() { level[n] = level[k]; todo.push(n as u32); } }
        }
        drop(todo);
        let mut cells = 0;
        for o in 0..w * h { if water[o] != 0 { if !settled[stretch[o] as usize] && height(o) < -0.05 { water[o] = 0; } else { cells += 1; } } }
        drop(stretch);

        // distance to the bank from inside, and to the water from outside (with which water that is), at the cells' middles
        let inside = distance(&water.iter().map(|v| 1 - v).collect::<Vec<u8>>(), w, h, None);
        let mut from = vec![0u32; w * h];
        let outside = distance(&water, w, h, Some(&mut from));
        let mut out = InlandMaps { cells, range: [f64::INFINITY, f64::NEG_INFINITY], ..Default::default() };
        out.shore = (0..w * h).map(|o| {
            let s = (if water[o] != 0 { -(inside[o] as f64 - 0.5) } else { outside[o] as f64 - 0.5 }) * res - REACH;
            half(if s.abs() > 150.0 { s.signum() * 4096.0 } else { s })
        }).collect();
        // at half resolution: whether there is any of it in a texel, and the level of the water nearest to it
        let (ww, wh, reach) = (w >> 1, h >> 1, (REACH + res) / res);
        let mut any = vec![0u8; ww * wh];
        out.level = vec![0; ww * wh];
        for j in 0..wh {
            for i in 0..ww {
                let o = j * 2 * w + i * 2;
                any[j * ww + i] = [o, o + 1, o + w, o + w + 1].iter().any(|k| (outside[*k] as f64) < reach) as u8;
                let src = if cells > 0 { from[o] as usize } else { o };
                let lv = if level[src].is_nan() { height(src) } else { level[src] as f64 };
                out.level[j * ww + i] = half(lv);
                out.range = [lo(out.range[0], lv), hi(out.range[1], lv)];
            }
        }
        drop(level);
        out.wet = wet_mips(any, ww, wh);
        out.look = looks(&g, (east - g.x0, g.y1 - south), &water, &inside, &outside, &from, cells, &bodies, own);
        // (the coarse levels: the half-resolution grid's texel at the middle of each block)
        let (cw, ch) = (w.div_ceil(COARSE), h.div_ceil(COARSE));
        out.coarse = (0..cw * ch).map(|k| {
            let mid = |c: usize, n: usize| (n - 1).min((c * COARSE + COARSE / 2) >> 1);
            out.level[mid(k / cw, wh) * ww + mid(k % cw, ww)]
        }).collect();
        out
    }
    pub fn shore(&mut self) -> Vec<u16> { take(&mut self.shore) }
    /// at half the classes' resolution, then halved again and again down to one, one after another
    pub fn wet(&mut self) -> Vec<u16> { take(&mut self.wet) }
    pub fn level(&mut self) -> Vec<u16> { take(&mut self.level) }
    pub fn level_coarse(&mut self) -> Vec<u16> { take(&mut self.coarse) }
    pub fn look(&mut self) -> Vec<u8> { take(&mut self.look) }
    pub fn range(&self) -> Vec<f64> { self.range.to_vec() }
    pub fn cells(&self) -> usize { self.cells }
}

/// the cells whose middles lie in the waters' outlines (`rings`: level, how many points, x and y each), each with its water's level, 0.3 m under its
/// shore's as the pipeline laid it: the largest water's first
fn within(g: &Grid, rings: &[f64]) -> Vec<(u32, f64)> {
    let mut all: Vec<(f64, f64, &[f64])> = Vec::new();
    let mut i = 0;
    while i + 2 <= rings.len() {
        let (level, n) = (rings[i], rings[i + 1] as usize);
        let Some(p) = rings.get(i + 2..i + 2 + 2 * n) else { break };
        i += 2 + 2 * n;
        let area: f64 = (0..n).map(|k| { let q = (k + 1) % n; p[2 * k] * p[2 * q + 1] - p[2 * q] * p[2 * k + 1] }).sum();
        if n > 2 && level.is_finite() { all.push((area.abs(), level - 0.3, p)); }
    }
    all.sort_by(|a, b| b.0.total_cmp(&a.0));
    let (mut out, mut cut) = (Vec::new(), Vec::new());
    for (_, level, p) in all {
        let (n, mut lo_y, mut hi_y) = (p.len() / 2, f64::INFINITY, f64::NEG_INFINITY);
        for k in 0..n { lo_y = lo(lo_y, p[2 * k + 1]); hi_y = hi(hi_y, p[2 * k + 1]); }
        let row = |y: f64| ((g.y1 - y) / g.res).floor().clamp(0.0, g.h as f64 - 1.0) as usize;
        for j in row(hi_y)..=row(lo_y) {
            let y = g.y(j);
            cut.clear();
            for k in 0..n {
                let (q, a, b) = ((k + 1) % n, p[2 * k + 1], p[2 * ((k + 1) % n) + 1]);
                if (a > y) != (b > y) { cut.push(p[2 * k] + (y - a) / (b - a) * (p[2 * q] - p[2 * k])); }
            }
            cut.sort_by(f64::total_cmp);
            for c in cut.chunks_exact(2) {
                let (a, b) = (((c[0] - g.x0) / g.res - 0.5).ceil().max(0.0), ((c[1] - g.x0) / g.res - 0.5).floor().min(g.w as f64 - 1.0));
                if a <= b { out.extend((a as usize..=b as usize).map(|i| ((j * g.w + i) as u32, level))); }
            }
        }
    }
    out
}

/// the coast field as it is stored (terrainSampler.ts CoastGrid)
struct Coast<'a> { rows: &'a [i32], data: &'a [f32], g: Grid }
impl Coast<'_> {
    /// the distance to the waterline, m, + on land; NaN where it is not stored
    fn at(&self, x: f64, y: f64) -> f64 {
        let g = &self.g;
        let (fx, fy) = ((x - g.x0) / g.res - 0.5, (g.y1 - y) / g.res - 0.5);
        if !(fx >= 0.0 && fy >= 0.0 && fx < g.w as f64 - 1.0 && fy < g.h as f64 - 1.0) { return f64::NAN; }
        let (i, j) = (fx as i32, fy as usize);
        let (r, s) = (&self.rows[j * 4..j * 4 + 3], &self.rows[j * 4 + 4..j * 4 + 7]);
        if i < r[0] || i + 1 >= r[1] || i < s[0] || i + 1 >= s[1] { return f64::NAN; }
        let (tx, ty) = (fx - fx.floor(), fy - fy.floor());
        let (a, b) = ((r[2] + (i - r[0]) * 4) as usize, (s[2] + (i - s[0]) * 4) as usize);
        let d = |k: usize| self.data[k] as f64;
        (d(a) * (1.0 - tx) + d(a + 4) * tx) * (1.0 - ty) + (d(b) * (1.0 - tx) + d(b + 4) * tx) * ty
    }
}

/// "is there water in here" at every size: a texel of the next level takes every texel of this one its rectangle touches, for
/// sizes need not be even
fn wet_mips(mut a: Vec<u8>, mut aw: usize, mut ah: usize) -> Vec<u16> {
    let of = [half(0.5), half(WET)];
    let mut out = Vec::with_capacity(aw * ah * 4 / 3 + 64);
    loop {
        out.extend(a.iter().map(|v| of[*v as usize]));
        if aw == 1 && ah == 1 { return out; }
        let (bw, bh) = ((aw >> 1).max(1), (ah >> 1).max(1));
        let span = |k: usize, n: usize, m: usize| k * n / m..((k + 1) * n).div_ceil(m).min(n);
        a = (0..bw * bh).map(|k| { let i = span(k % bw, aw, bw); span(k / bw, ah, bh).any(|q| a[q * aw + i.start..q * aw + i.end].iter().any(|v| *v != 0)) as u8 }).collect();
        (aw, ah) = (bw, bh);
    }
}

/// which look each stretch of water has, on a coarse grid (0: no water there): in the order they are tried, what a body says for
/// itself within its own extent, what the connected water is named by, its shape
#[allow(clippy::too_many_arguments)]
fn looks(g: &Grid, size: (f64, f64), water: &[u8], inside: &[f32], outside: &[f32], from: &[u32], cells: usize, bodies: &[&[f64]], own_rows: &[f64]) -> Vec<u8> {
    let (w, h, res) = (g.w, g.h, g.res);
    let around = |i: usize, j: usize, w: usize, h: usize| (j.saturating_sub(1)..=(j + 1).min(h - 1)).flat_map(move |b| (i.saturating_sub(1)..=(i + 1).min(w - 1)).map(move |a| b * w + a));
    // connected water, corners too: its cells, how far its middle is from its banks
    let mut comp = vec![0u32; w * h];
    let (mut area, mut widest, mut stack) = (vec![0.0f64], vec![0.0f64], Vec::<u32>::new());
    if cells > 0 {
        for o in 0..w * h {
            if water[o] == 0 || comp[o] != 0 { continue; }
            let c = area.len() as u32;
            let (mut n, mut wide) = (0.0, 0.0f32);
            comp[o] = c;
            stack.push(o as u32);
            while let Some(p) = stack.pop() {
                let p = p as usize;
                n += 1.0;
                wide = wide.max(inside[p]);
                for q in around(p % w, p / w, w, h) { if water[q] != 0 && comp[q] == 0 { comp[q] = c; stack.push(q as u32); } }
            }
            area.push(n);
            widest.push(wide as f64);
        }
    }
    // connected water is named by the largest of the pipeline's bodies whose middle lies on it
    let mut named = vec![(0u8, 0.0f64); area.len()];
    for b in bodies {
        let (i, j) = (((b[0] - g.x0) / res).floor(), ((g.y1 - b[1]) / res).floor());
        if b[4] == 0.0 || i < 0.0 || j < 0.0 || i >= w as f64 || j >= h as f64 { continue; }
        // (a river's can lie beside it: the nearest water within 150 m)
        let o = j as usize * w + i as usize;
        let c = if water[o] != 0 { comp[o] } else if outside[o] as f64 * res < 150.0 { comp[from[o] as usize] } else { 0 } as usize;
        if c != 0 && b[3] > named[c].1 { named[c] = (b[4] as u8, b[3]); }
    }
    // Connected water is not always one kind (the reservoir, the river below its dam and the salt works at its mouth are one
    // stretch), and salt works are many pans between dikes, mapped one by one as ponds. So first of all a body of five hectares or
    // more that says what it is speaks for the water within its own extent (a disc of its area)
    let fields: Vec<_> = bodies.iter().filter(|b| b[4] != 0.0 && b[3] > 5e4).map(|b| (b[0], b[1], b[3] / std::f64::consts::PI, b[4] as u8)).collect();
    let field = |x: f64, y: f64| {
        let (mut look, mut best) = (0, 1.0);
        for f in &fields { let d = ((x - f.0) * (x - f.0) + (y - f.1) * (y - f.1)) / f.2; if d < best { (best, look) = (d, f.3); } }
        look
    };
    // unnamed water is a river if it is long for its width (area over half-width squared: a disc scores 3, a stretch of stream 10 m
    // wide and 160 m long 16, a channel 60 m wide and 500 m long 30) and nowhere much over 100 m across; or very long whatever its
    // width; else it is still water
    let shape = |c: usize| { let s = area[c] / hi(widest[c] * widest[c], 1.0); if (s > 16.0 && widest[c] * res < 60.0) || s > 30.0 { 2 } else { 1 } };
    let (lw, lh, k) = ((size.0 / LOOK_CELL).ceil() as usize, (size.1 / LOOK_CELL).ceil() as usize, LOOK_CELL / res);
    let cell = |i: usize, j: usize| (j as f64 / k) as usize * lw + (i as f64 / k) as usize;
    let (mut own, mut width, mut big) = (vec![0u8; lw * lh], vec![0.0f32; lw * lh], vec![0usize; lw * lh]);
    for j in 0..h {
        for i in 0..w {
            let o = j * w + i;
            if water[o] == 0 { continue; }
            let q = cell(i, j);
            width[q] = width[q].max(inside[o]);
            if area[comp[o] as usize] > area[big[q]] { big[q] = comp[o] as usize; }
        }
    }
    for j in 0..lh {
        for i in 0..lw {
            let q = j * lw + i;
            let c = big[q];
            if c == 0 { continue; }
            let f = field(g.x0 + (i as f64 + 0.5) * LOOK_CELL, g.y1 - (j as f64 + 0.5) * LOOK_CELL);
            own[q] = if f != 0 { f } else if named[c].0 != 0 { named[c].0 } else { shape(c) };
            if f == 3 { continue; }
            // a narrow arm of something wider (the river that feeds a lagoon or a reservoir) is a river
            let wide = around(i, j, lw, lh).fold(0.0f64, |a, p| hi(a, width[p] as f64));
            if own[q] != 2 && area[c] * res * res >= 1e4 && wide * res < 45.0 { own[q] = 2; }
        }
    }
    // a body the editor gave a look of its own wears it: each cell takes the slot of the body that has most of its water (and the
    // bodies' looks are kept apart by the camera's view, as the three are: the instance wears one)
    let (mut most, mut n, mut seen) = (vec![0u16; lw * lh], vec![0u16; lw * lh], Vec::<usize>::new());
    for (slot, pieces) in own_looks(own_rows) {
        for p in pieces.iter().filter(|p| !p.pts.is_empty()) {
            let pad = p.half + res;
            let of = |c: usize, pick: fn(f64, f64) -> f64| p.pts.iter().map(|q| q[c]).reduce(pick).unwrap();
            let (i0, i1) = (hi(0.0, ((of(0, lo) - pad - g.x0) / res).floor()), lo(w as f64 - 1.0, ((of(0, hi) + pad - g.x0) / res).ceil()));
            let (j0, j1) = (hi(0.0, ((g.y1 - (of(1, hi) + pad)) / res).floor()), lo(h as f64 - 1.0, ((g.y1 - (of(1, lo) - pad)) / res).ceil()));
            if i1 < i0 || j1 < j0 { continue; }
            for j in j0 as usize..=j1 as usize {
                for i in i0 as usize..=i1 as usize {
                    if water[j * w + i] == 0 || !p.has(g.x(i), g.y(j)) { continue; }
                    let q = cell(i, j);
                    if n[q] == 0 { seen.push(q); }
                    n[q] = n[q].wrapping_add(1);
                }
            }
        }
        for q in seen.drain(..) { if n[q] > most[q] { most[q] = n[q]; own[q] = slot; } n[q] = 0; }
    }
    // (and the cells next to water count as having it: the renderer culls by this grid)
    (0..lw * lh).map(|q| if own[q] != 0 { own[q] } else { around(q % lw, q / lw, lw, lh).map(|p| own[p]).find(|v| *v != 0).unwrap_or(0) }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn distances_are_the_nearest() {
        // against every pair, on a scatter; and nothing on at all
        let (w, h) = (37, 29);
        let on: Vec<u8> = (0..w * h).map(|k| (k * 7919 % 101 == 3) as u8).collect();
        let mut near = vec![0; w * h];
        let d = distance(&on, w, h, Some(&mut near));
        for k in 0..w * h {
            let to = |q: usize| ((k % w).abs_diff(q % w).pow(2) + (k / w).abs_diff(q / w).pow(2)) as f32;
            let want = (0..w * h).filter(|q| on[*q] != 0).map(to).fold(f32::INFINITY, f32::min).sqrt();
            assert_eq!(d[k], want);
            assert!(on[near[k] as usize] != 0 && to(near[k] as usize).sqrt() == want);
        }
        assert!(distance(&vec![0; w * h], w, h, None).iter().all(|v| *v > 9e5));
    }
    #[test]
    fn halves_carry() {
        assert_eq!((half(1.0), half(2.0), half(-0.5), half(0.0)), (0x3c00, 0x4000, 0xb800, 0));
        assert_eq!((half(1.9999), half(3.9999), half(-7.9999)), (half(2.0), half(4.0), half(-8.0)));
    }
    #[test]
    fn an_extent_goes_round_the_sea() {
        // land to the north, sea to the south, a bay in the middle
        let g = Grid { w: 60, h: 50, x0: 0.0, y1: 0.0, res: 10.0 };
        let z: Vec<u16> = (0..g.w * g.h).map(|k| if k / g.w > 30 || (k / g.w > 20 && (25..35).contains(&(k % g.w))) { 0 } else { 200 }).collect();
        let q = default_ring(&z, &g, Metres { off: -10.0, step: 0.1 });
        assert!(q.len() >= 8 && q.len() < 40, "{}", q.len());
        let m = raster(&q, &g);
        assert!((0..g.w * g.h).all(|k| z[k] != 0 || m[k] == 1));
        assert_eq!(m[5 * g.w + 10], 0);
    }
}
