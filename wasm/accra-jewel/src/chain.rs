//! jewel.ts chainSkin and chainRest: where a chain rests round the neck (rest.ts's worker, a second and a half a chain
//! in TypeScript), with contract.ts's TriIndex (closest) and closestBary ported on our side, the same steps in the same
//! order, so the rest found is the TypeScript's to the bit.
//!
//! TriIndex keeps its triangles in a Map keyed ((i + 512)·1024 + (j + 512))·1024 + (k + 512), a list a cell in the
//! order they were added. Here they are a dense grid over the kept triangles' cells (built once a body by a counting
//! sort: two flat arrays), each cell's list in the same order; every cell is first put in the key's own form (its
//! coordinates as the key gives them back), so two cells the key makes one are one here too, and a cell asked of
//! outside the grid is an empty one, as a key the Map lacks.
//!
//! What closest skips, without changing what it finds (the same triangle and barycentrics to the bit): a triangle met
//! again in another cell of the same search (its distance was weighed the first time; the best only falls, and a
//! triangle as near as the best does not take its place), and a triangle whose box is further than the best found so
//! far by more than rounding could make up (1e-9 of it and 1e-14 m², where the closest point's rounding is ~1e-16 m:
//! its closest point is in its box, the barycentrics all in [0, 1]). And `inside` asks first of the point that was in
//! the skin last time: it only says whether any point is in, which the order cannot change.
use crate::js;
use crate::m4::{add, apply, cross, dot, len, sc, sub, V3};
use crate::place::{placement, F, P_EXTRA_AT, P_EXTRA_SIZE, P_EXTRA_TILT};

/// TriIndex's cell (m)
const CELL: f64 = 0.02;
/// the most cells the dense grid may have (a body's neck and shoulders take ~30 000); past it, the cells are looked up
/// by their key in a sorted list
const GRID_MAX: i64 = 1 << 22;
/// the tilts a chain is tried at, and the sizes it grows to (jewel.ts CHAIN_TILTS, CHAIN_SIZES: to 2.25 since 14 Dec
/// 2026, over a coarse level's collar)
const CHAIN_TILTS: [f64; 4] = [0.0, 8.0, 16.0, 24.0];
const CHAIN_SIZES: [f64; 9] = [1.0, 1.1, 1.2, 1.32, 1.45, 1.6, 1.8, 2.0, 2.25];
const NECK_RADIUS: f64 = crate::frame::NECK_RADIUS;

/// a cell's coordinates as TriIndex's key gives them back (the identity within ±512 cells, 10 m, of the origin)
#[inline(always)]
fn canon(i: i64, j: i64, k: i64) -> (i64, i64, i64) {
    if (-512..512).contains(&j) && (-512..512).contains(&k) {
        return (i, j, k);
    }
    let key = ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
    let kk = key.rem_euclid(1024) - 512;
    let r = key.div_euclid(1024);
    (r.div_euclid(1024) - 512, r.rem_euclid(1024) - 512, kk)
}

/// contract.ts closestBary: the closest point of triangle abc to p, as barycentrics (Ericson 5.1.5)
#[inline(always)]
fn closest_bary(p: &V3, a: &V3, b: &V3, c: &V3) -> [f64; 3] {
    let (ab0, ab1, ab2) = (b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    let (ac0, ac1, ac2) = (c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    let (ap0, ap1, ap2) = (p[0] - a[0], p[1] - a[1], p[2] - a[2]);
    let d1 = ab0 * ap0 + ab1 * ap1 + ab2 * ap2;
    let d2 = ac0 * ap0 + ac1 * ap1 + ac2 * ap2;
    if d1 <= 0.0 && d2 <= 0.0 {
        return [1.0, 0.0, 0.0];
    }
    let (bp0, bp1, bp2) = (p[0] - b[0], p[1] - b[1], p[2] - b[2]);
    let d3 = ab0 * bp0 + ab1 * bp1 + ab2 * bp2;
    let d4 = ac0 * bp0 + ac1 * bp1 + ac2 * bp2;
    if d3 >= 0.0 && d4 <= d3 {
        return [0.0, 1.0, 0.0];
    }
    let vc = d1 * d4 - d3 * d2;
    if vc <= 0.0 && d1 >= 0.0 && d3 <= 0.0 {
        let v = d1 / (d1 - d3);
        return [1.0 - v, v, 0.0];
    }
    let (cp0, cp1, cp2) = (p[0] - c[0], p[1] - c[1], p[2] - c[2]);
    let d5 = ab0 * cp0 + ab1 * cp1 + ab2 * cp2;
    let d6 = ac0 * cp0 + ac1 * cp1 + ac2 * cp2;
    if d6 >= 0.0 && d5 <= d6 {
        return [0.0, 0.0, 1.0];
    }
    let vb = d5 * d2 - d1 * d6;
    if vb <= 0.0 && d2 >= 0.0 && d6 <= 0.0 {
        let w = d2 / (d2 - d6);
        return [1.0 - w, 0.0, w];
    }
    let va = d3 * d6 - d5 * d4;
    if va <= 0.0 && d4 - d3 >= 0.0 && d5 - d6 >= 0.0 {
        let w = (d4 - d3) / (d4 - d3 + (d5 - d6));
        return [0.0, 1.0 - w, w];
    }
    let den = 1.0 / (va + vb + vc);
    let v = vb * den;
    let w = vc * den;
    [1.0 - v - w, v, w]
}

/// jewel.ts DRESS_REACH, DRESS_GAP and its cell (DRESS_ROOM comes as `room`)
const DRESS_REACH: f64 = 0.12;
const DRESS_GAP: f64 = 0.03;
const DRESS_CELL: f64 = 0.02;

/// jewel.ts rayAlong: where the line o + t·d meets the triangle at a, b, c in `p` (its t; NaN: not)
#[inline(always)]
fn ray_along(o: &V3, d: &V3, p: &[f32], a: usize, b: usize, c: usize) -> f64 {
    let at = |i: usize| js::at32(p, i);
    let (e10, e11, e12) = (at(b) - at(a), at(b + 1) - at(a + 1), at(b + 2) - at(a + 2));
    let (e20, e21, e22) = (at(c) - at(a), at(c + 1) - at(a + 1), at(c + 2) - at(a + 2));
    let (h0, h1, h2) = (d[1] * e22 - d[2] * e21, d[2] * e20 - d[0] * e22, d[0] * e21 - d[1] * e20);
    let det = e10 * h0 + e11 * h1 + e12 * h2;
    if !(det.abs() >= 1e-12) {
        return f64::NAN;
    }
    let (s0, s1, s2) = (o[0] - at(a), o[1] - at(a + 1), o[2] - at(a + 2));
    let u = (s0 * h0 + s1 * h1 + s2 * h2) / det;
    if !(u >= 0.0 && u <= 1.0) {
        return f64::NAN;
    }
    let (q0, q1, q2) = (s1 * e12 - s2 * e11, s2 * e10 - s0 * e12, s0 * e11 - s1 * e10);
    let w = (d[0] * q0 + d[1] * q1 + d[2] * q2) / det;
    if !(w >= 0.0 && u + w <= 1.0) {
        return f64::NAN;
    }
    (e20 * q0 + e21 * q1 + e22 * q2) / det
}

/// jewel.ts dressedSkin: the skin a chain rests on with the clothes over it. `cloth_pos` and `cloth_tri` the garments'
/// positions and triangles one after another (each garment's triangles its own vertices'), `cloth_verts` and
/// `cloth_tris` how many floats and indices each has, `cloth_push` how far each stands off where drawn; `keep` the
/// regions dressed. Each vertex of them within 35 cm of
/// `oy` moved out along its normal past the garments over it (the first hit within DRESS_GAP of the skin, each next
/// within DRESS_GAP of the one before, all within DRESS_REACH), `room` past the outermost; the same to the bit
#[allow(clippy::too_many_arguments)]
pub fn dress(pos: &[f32], nrm: &[f32], labels: &[u8], keep: &[i32], oy: f64, cloth_pos: &[f32], cloth_tri: &[u32], cloth_verts: &[u32], cloth_tris: &[u32], cloth_push: &[f64], room: f64) -> Vec<f32> {
    let key = |i: i64, j: i64, k: i64| ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
    // (each garment's floats and indices in the packed arrays)
    let mut parts: Vec<(&[f32], &[u32])> = Vec::new();
    let (mut p0, mut t0) = (0usize, 0usize);
    for g in 0..cloth_verts.len().min(cloth_tris.len()) {
        let (np, nt) = (cloth_verts[g] as usize, cloth_tris[g] as usize);
        if p0 + np > cloth_pos.len() || t0 + nt > cloth_tri.len() {
            break;
        }
        parts.push((&cloth_pos[p0..p0 + np], &cloth_tri[t0..t0 + nt]));
        p0 += np;
        t0 += nt;
    }
    // (the triangles hashed on their boxes' cells, as the TypeScript's Map)
    let mut grid: std::collections::HashMap<i64, Vec<u32>> = std::collections::HashMap::new();
    let mut at: Vec<(u32, u32)> = Vec::new();
    for (g, &(pp, tt)) in parts.iter().enumerate() {
        let mut t = 0usize;
        while t + 2 < tt.len() {
            let (a, b, c) = (3 * tt[t] as usize, 3 * tt[t + 1] as usize, 3 * tt[t + 2] as usize);
            let s = at.len() as u32;
            at.push((g as u32, t as u32));
            let mut lo = [0.0f64; 3];
            let mut hi = [0.0f64; 3];
            for k in 0..3 {
                lo[k] = (js::min3(js::at32(pp, a + k), js::at32(pp, b + k), js::at32(pp, c + k)) / DRESS_CELL).floor();
                hi[k] = (js::max3(js::at32(pp, a + k), js::at32(pp, b + k), js::at32(pp, c + k)) / DRESS_CELL).floor();
            }
            if (lo[0] + lo[1] + lo[2] + hi[0] + hi[1] + hi[2]).is_finite() {
                for i in lo[0] as i64..=hi[0] as i64 {
                    for j in lo[1] as i64..=hi[1] as i64 {
                        for k in lo[2] as i64..=hi[2] as i64 {
                            grid.entry(key(i, j, k)).or_default().push(s);
                        }
                    }
                }
            }
            t += 3;
        }
    }
    let mut out = pos.to_vec();
    if parts.is_empty() {
        return out;
    }
    let mut met = vec![0u32; at.len()];
    // (a hit's distance and its garment's push)
    let mut hits: Vec<(f64, f64)> = Vec::new();
    let mut mark = 0u32;
    let mut v = 0usize;
    while 3 * v + 2 < pos.len() {
        let here = v;
        v += 1;
        let lab = labels.get(here).map_or(i32::MIN, |&l| l as i32);
        let y = pos[3 * here + 1] as f64;
        if !keep.contains(&lab) || !((y - oy).abs() < 0.35) {
            continue;
        }
        let n = |k: usize| js::at32(nrm, 3 * here + k);
        let l = (n(0) * n(0) + n(1) * n(1) + n(2) * n(2)).sqrt();
        if !(l > 0.0) {
            continue;
        }
        let o: V3 = [pos[3 * here] as f64, y, pos[3 * here + 2] as f64];
        let d: V3 = [n(0) / l, n(1) / l, n(2) / l];
        if !(o[0] + o[1] + o[2] + d[0] + d[1] + d[2]).is_finite() {
            continue;
        }
        mark = mark.wrapping_add(1);
        hits.clear();
        let mut cell: Option<i64> = None;
        let mut s = 0.0f64;
        while s <= DRESS_REACH + 1e-9 {
            let id = key(
                ((o[0] + d[0] * s) / DRESS_CELL).floor() as i64,
                ((o[1] + d[1] * s) / DRESS_CELL).floor() as i64,
                ((o[2] + d[2] * s) / DRESS_CELL).floor() as i64,
            );
            s += DRESS_CELL / 2.0;
            if cell == Some(id) {
                continue;
            }
            cell = Some(id);
            let Some(list) = grid.get(&id) else { continue };
            for &s2 in list {
                let s2 = s2 as usize;
                if met[s2] == mark {
                    continue;
                }
                met[s2] = mark;
                let (g, t) = (at[s2].0 as usize, at[s2].1 as usize);
                let (pp, tt) = parts[g];
                let h = ray_along(&o, &d, pp, 3 * tt[t] as usize, 3 * tt[t + 1] as usize, 3 * tt[t + 2] as usize);
                if h > 0.0 && h <= DRESS_REACH {
                    hits.push((h, cloth_push.get(g).copied().unwrap_or(0.0)));
                }
            }
        }
        if hits.is_empty() {
            continue;
        }
        hits.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal));
        let mut last = 0.0f64;
        let mut top = 0.0f64;
        let mut over = false;
        for &(h, push) in &hits {
            if h - last > DRESS_GAP {
                break;
            }
            last = h;
            top = js::max(top, h + push);
            over = true;
        }
        if over {
            for k in 0..3 {
                out[3 * here + k] = (o[k] + d[k] * (top + room)) as f32;
            }
        }
    }
    out
}

/// the skin a chain rests on (jewel.ts chainSkin's TriIndex), and what a rest is found with
pub struct ChainSkin {
    pos: Vec<f32>,
    tri: Vec<u32>,
    /// each kept triangle's corners (f64, as the TypeScript reads them) and its first-corner index in `tri`
    corners: Vec<[f64; 9]>,
    first: Vec<u32>,
    /// each kept triangle's box (lowest x y z, highest x y z), and the search that last met it
    boxes: Vec<[f64; 6]>,
    met: Vec<u32>,
    search: u32,
    /// the grid: its lowest cell, its size, and each cell's kept triangles (CSR: `start` a cell + 1, `list` slots)
    lo: [i64; 3],
    dim: [i64; 3],
    start: Vec<u32>,
    list: Vec<u32>,
    /// past GRID_MAX: each cell's key, sorted (then by slot), its slot at the same place in `list`
    keys: Vec<i64>,
    /// scratch: the chain's points placed, and the last of them found in the skin
    world: Vec<f32>,
    last_in: usize,
}

impl ChainSkin {
    /// chainSkin: the triangles all of whose corners are in `keep`'s regions, whose first corner is within 35 cm of
    /// `oy` in height, hashed on 2 cm cells
    pub fn new(pos: &[f32], tri: &[u32], labels: &[u8], keep: &[i32], oy: f64) -> ChainSkin {
        let lab = |v: u32| -> i32 { labels.get(v as usize).map_or(i32::MIN, |&l| l as i32) };
        let p = |i: usize| js::at32(pos, i);
        let mut corners = Vec::new();
        let mut first = Vec::new();
        let mut fboxes: Vec<[f64; 6]> = Vec::new();
        let mut boxes: Vec<[i64; 6]> = Vec::new();
        let mut t = 0usize;
        while t < tri.len() {
            let (ta, tb, tc) = (tri[t], *tri.get(t + 1).unwrap_or(&u32::MAX), *tri.get(t + 2).unwrap_or(&u32::MAX));
            let ok = [ta, tb, tc].iter().all(|&v| keep.contains(&lab(v))) && (p(3 * ta as usize + 1) - oy).abs() < 0.35;
            if ok {
                let (a, b, c) = (ta as usize * 3, tb as usize * 3, tc as usize * 3);
                let mut lo = [0i64; 3];
                let mut hi = [0i64; 3];
                for k in 0..3 {
                    lo[k] = (js::min3(p(a + k), p(b + k), p(c + k)) / CELL).floor() as i64;
                    hi[k] = (js::max3(p(a + k), p(b + k), p(c + k)) / CELL).floor() as i64;
                }
                let cs = [p(a), p(a + 1), p(a + 2), p(b), p(b + 1), p(b + 2), p(c), p(c + 1), p(c + 2)];
                // (NaN corners: a NaN box, which no test skips)
                let lo3 = |k: usize| if cs[k].is_nan() || cs[k + 3].is_nan() || cs[k + 6].is_nan() { f64::NAN } else { cs[k].min(cs[k + 3]).min(cs[k + 6]) };
                let hi3 = |k: usize| if cs[k].is_nan() || cs[k + 3].is_nan() || cs[k + 6].is_nan() { f64::NAN } else { cs[k].max(cs[k + 3]).max(cs[k + 6]) };
                fboxes.push([lo3(0), lo3(1), lo3(2), hi3(0), hi3(1), hi3(2)]);
                corners.push(cs);
                first.push(t as u32);
                boxes.push([lo[0], lo[1], lo[2], hi[0], hi[1], hi[2]]);
            }
            t += 3;
        }
        // (the cells each triangle marks, in the key's form)
        let mut cells: Vec<(i64, i64, i64, u32)> = Vec::new();
        for (slot, bx) in boxes.iter().enumerate() {
            for i in bx[0]..=bx[3] {
                for j in bx[1]..=bx[4] {
                    for k in bx[2]..=bx[5] {
                        let (ci, cj, ck) = canon(i, j, k);
                        cells.push((ci, cj, ck, slot as u32));
                    }
                }
            }
        }
        let mut lo = [i64::MAX; 3];
        let mut hi = [i64::MIN; 3];
        for &(i, j, k, _) in &cells {
            lo = [lo[0].min(i), lo[1].min(j), lo[2].min(k)];
            hi = [hi[0].max(i), hi[1].max(j), hi[2].max(k)];
        }
        let nk = corners.len();
        let mut s = ChainSkin {
            pos: pos.to_vec(),
            tri: tri.to_vec(),
            corners,
            first,
            boxes: fboxes,
            met: vec![0; nk],
            search: 0,
            lo: [0; 3],
            dim: [0; 3],
            start: vec![0],
            list: Vec::new(),
            keys: Vec::new(),
            world: Vec::new(),
            last_in: 0,
        };
        if cells.is_empty() {
            return s;
        }
        let dim = [hi[0] - lo[0] + 1, hi[1] - lo[1] + 1, hi[2] - lo[2] + 1];
        if dim[0].saturating_mul(dim[1]).saturating_mul(dim[2]) > GRID_MAX {
            let mut keyed: Vec<(i64, u32)> = cells.iter().map(|&(i, j, k, t)| ((((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512)), t)).collect();
            keyed.sort_unstable();
            s.keys = keyed.iter().map(|&(k, _)| k).collect();
            s.list = keyed.iter().map(|&(_, t)| t).collect();
            return s;
        }
        let n = (dim[0] * dim[1] * dim[2]) as usize;
        let at = |i: i64, j: i64, k: i64| (((i - lo[0]) * dim[1] + (j - lo[1])) * dim[2] + (k - lo[2])) as usize;
        let mut start = vec![0u32; n + 1];
        for &(i, j, k, _) in &cells {
            start[at(i, j, k) + 1] += 1;
        }
        for c in 0..n {
            start[c + 1] += start[c];
        }
        let mut fill = start.clone();
        let mut list = vec![0u32; cells.len()];
        // (in the order the triangles were added: a cell's list is TriIndex's, slot after slot)
        for &(i, j, k, t) in &cells {
            let c = at(i, j, k);
            list[fill[c] as usize] = t;
            fill[c] += 1;
        }
        s.lo = lo;
        s.dim = dim;
        s.start = start;
        s.list = list;
        s
    }

    /// a cell's kept triangles' slots: where they are in `list` (none: an empty range)
    #[inline(always)]
    fn cell(&self, i: i64, j: i64, k: i64) -> (usize, usize) {
        let (i, j, k) = canon(i, j, k);
        if !self.keys.is_empty() {
            let key = ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
            let a = self.keys.partition_point(|&x| x < key);
            let b = self.keys.partition_point(|&x| x <= key);
            return (a, b);
        }
        let (x, y, z) = (i - self.lo[0], j - self.lo[1], k - self.lo[2]);
        if x < 0 || y < 0 || z < 0 || x >= self.dim[0] || y >= self.dim[1] || z >= self.dim[2] {
            return (0, 0);
        }
        let c = ((x * self.dim[1] + y) * self.dim[2] + z) as usize;
        (self.start[c] as usize, self.start[c + 1] as usize)
    }
    /// TriIndex.closest(p, bary, rings): the closest kept triangle to p (its first-corner index; −1 none within
    /// `rings` cells) and the barycentrics there
    fn closest(&mut self, p: &V3, bary: &mut [f64; 3], rings: i64) -> i64 {
        if !(p[0].is_finite() && p[1].is_finite() && p[2].is_finite()) {
            // (NaN: the TypeScript's loops never run; ±∞ never meets a body)
            return -1;
        }
        // (this search's mark on the triangles it meets; every mark cleared when the count comes round)
        self.search = self.search.wrapping_add(1);
        if self.search == 0 {
            self.met.fill(0);
            self.search = 1;
        }
        let mark = self.search;
        let ci = (p[0] / CELL).floor() as i64;
        let cj = (p[1] / CELL).floor() as i64;
        let ck = (p[2] / CELL).floor() as i64;
        let mut best = f64::INFINITY;
        let mut best_t: i64 = -1;
        let mut stop = rings;
        let mut ring = 0i64;
        while ring <= stop {
            for i in ci - ring..=ci + ring {
                for j in cj - ring..=cj + ring {
                    for k in ck - ring..=ck + ring {
                        if (i - ci).abs().max((j - cj).abs()).max((k - ck).abs()) < ring {
                            continue;
                        }
                        let (from, to) = self.cell(i, j, k);
                        for at in from..to {
                            let slot = self.list[at] as usize;
                            if self.met[slot] == mark {
                                continue;
                            }
                            self.met[slot] = mark;
                            let bx = &self.boxes[slot];
                            let gx = (bx[0] - p[0]).max(p[0] - bx[3]).max(0.0);
                            let gy = (bx[1] - p[1]).max(p[1] - bx[4]).max(0.0);
                            let gz = (bx[2] - p[2]).max(p[2] - bx[5]).max(0.0);
                            if gx * gx + gy * gy + gz * gz > best * (1.0 + 1e-9) + 1e-14 {
                                continue;
                            }
                            let c = &self.corners[slot];
                            let a: V3 = [c[0], c[1], c[2]];
                            let b: V3 = [c[3], c[4], c[5]];
                            let d: V3 = [c[6], c[7], c[8]];
                            let w = closest_bary(p, &a, &b, &d);
                            let x = w[0] * a[0] + w[1] * b[0] + w[2] * d[0] - p[0];
                            let y = w[0] * a[1] + w[1] * b[1] + w[2] * d[1] - p[1];
                            let z = w[0] * a[2] + w[1] * b[2] + w[2] * d[2] - p[2];
                            let dd = x * x + y * y + z * z;
                            if dd < best {
                                best = dd;
                                best_t = self.first[slot] as i64;
                                *bary = w;
                            }
                        }
                    }
                }
            }
            // (one more ring after the first hit: a nearer triangle a cell over is not missed)
            if best_t >= 0 && stop == rings {
                stop = rings.min(ring + 1);
            }
            ring += 1;
        }
        best_t
    }

    /// the positions the skin was made from
    pub fn positions(&self) -> &[f32] {
        &self.pos
    }

    /// closest, for the proof
    pub fn closest_probe(&mut self, p: &V3, bary: &mut [f64; 3], rings: i64) -> i64 {
        self.closest(p, bary, rings)
    }

    /// chainRest's `inside`: whether a point of the chain placed (`world`) is in the skin, moved by d
    fn inside(&mut self, n: usize, d: &V3, tol: f64) -> bool {
        let mut w = [0.0f64; 3];
        let first = if self.last_in < n { self.last_in } else { 0 };
        for step in 0..n {
            let i = if first + step < n { first + step } else { first + step - n };
            let q: V3 = [self.world[3 * i] as f64 + d[0], self.world[3 * i + 1] as f64 + d[1], self.world[3 * i + 2] as f64 + d[2]];
            let t = self.closest(&q, &mut w, 2);
            if t < 0 {
                continue;
            }
            let t = t as usize;
            let sp = &self.pos;
            let st = &self.tri;
            let (a, b, c) = (3 * st[t] as usize, 3 * st[t + 1] as usize, 3 * st[t + 2] as usize);
            let aa: V3 = [sp[a] as f64, sp[a + 1] as f64, sp[a + 2] as f64];
            let bb: V3 = [sp[b] as f64, sp[b + 1] as f64, sp[b + 2] as f64];
            let cc: V3 = [sp[c] as f64, sp[c + 1] as f64, sp[c + 2] as f64];
            let p: V3 = [
                w[0] * aa[0] + w[1] * bb[0] + w[2] * cc[0],
                w[0] * aa[1] + w[1] * bb[1] + w[2] * cc[1],
                w[0] * aa[2] + w[1] * bb[2] + w[2] * cc[2],
            ];
            let nn = cross(&sub(&bb, &aa), &sub(&cc, &aa));
            let r = sub(&q, &p);
            if dot(&r, &nn) < 0.0 && len(&r) > tol {
                self.last_in = i;
                return true;
            }
        }
        false
    }

    /// jewel.ts chainRest: `pts` the chain's points in its frame (m), `f` the neck's frame, `params` its placement's
    /// piece (place.rs; the extra's move, tilt and size are this one's); its rest: the move in the neck's frame, the
    /// tilt and the size
    pub fn chain_rest(&mut self, pts: &[f32], f: &F, params: &[f64], tol: f64) -> ([f64; 3], f64, f64) {
        let n = pts.len() / 3;
        self.world.clear();
        self.world.resize(3 * n, 0.0);
        self.last_in = 0;
        let mut pp = [0.0f64; crate::place::PARAMS_LEN];
        pp.copy_from_slice(&params[..crate::place::PARAMS_LEN]);
        pp[P_EXTRA_AT] = 0.0;
        pp[P_EXTRA_AT + 1] = 0.0;
        pp[P_EXTRA_AT + 2] = 0.0;
        let up = f.y;
        let fwd = f.z;
        let own = js::min(1.5, js::max(0.6, f.radius.unwrap_or(NECK_RADIUS) / NECK_RADIUS));
        let nf = n as f64;
        for &grow in &CHAIN_SIZES {
            let size = own * grow;
            let mut best: Option<([f64; 3], f64, f64)> = None;
            let mut best_y = f64::INFINITY;
            for &tilt in &CHAIN_TILTS {
                pp[P_EXTRA_TILT] = tilt;
                pp[P_EXTRA_SIZE] = size;
                let m = placement(f, &pp);
                let mut mean_y = 0.0f64;
                for i in 0..n {
                    let p = apply(&m, pts[3 * i] as f64, pts[3 * i + 1] as f64, pts[3 * i + 2] as f64);
                    self.world[3 * i] = p[0] as f32;
                    self.world[3 * i + 1] = p[1] as f32;
                    self.world[3 * i + 2] = p[2] as f32;
                    mean_y += dot(&p, &up) / nf;
                }
                for k in -6i32..=8 {
                    let slide = sc(&fwd, k as f64 * 0.006);
                    // (from the first height it is free at, from 14 cm over the place, down until it would go in:
                    // halved steps)
                    let mut lo = -0.12f64;
                    let mut hi = 0.14f64;
                    while hi > 0.06 && self.inside(n, &add(&slide, &sc(&up, hi)), tol) {
                        hi -= 0.02;
                    }
                    if self.inside(n, &add(&slide, &sc(&up, hi)), tol) {
                        continue;
                    }
                    for _ in 0..14 {
                        let mid = (lo + hi) / 2.0;
                        if self.inside(n, &add(&slide, &sc(&up, mid)), tol) {
                            lo = mid;
                        } else {
                            hi = mid;
                        }
                    }
                    if mean_y + hi < best_y - 1e-5 {
                        best_y = mean_y + hi;
                        let d = add(&slide, &sc(&up, hi));
                        best = Some(([dot(&d, &f.x), dot(&d, &f.y), dot(&d, &f.z)], tilt, size));
                    }
                }
            }
            if let Some(b) = best {
                return b;
            }
        }
        ([0.0, 0.0, 0.0], 0.0, 1.0)
    }

    /// whether any of the points `idx` of the chain placed (`world`) is in the skin, moved by d (inside's test, on a
    /// part of the chain)
    fn inside_of(&mut self, idx: &[u32], d: &V3, tol: f64) -> bool {
        let mut w = [0.0f64; 3];
        for &i in idx {
            let i = i as usize;
            let q: V3 = [self.world[3 * i] as f64 + d[0], self.world[3 * i + 1] as f64 + d[1], self.world[3 * i + 2] as f64 + d[2]];
            let t = self.closest(&q, &mut w, 2);
            if t < 0 {
                continue;
            }
            let (p, nn) = self.on_tri(t as usize, &w);
            let r = sub(&q, &p);
            if dot(&r, &nn) < 0.0 && len(&r) > tol {
                return true;
            }
        }
        false
    }

    /// the point at barycentrics `w` of the skin's triangle `t` (its first corner's index) and the triangle's normal
    /// (not unit)
    fn on_tri(&self, t: usize, w: &[f64; 3]) -> (V3, V3) {
        let sp = &self.pos;
        let st = &self.tri;
        let (a, b, c) = (3 * st[t] as usize, 3 * st[t + 1] as usize, 3 * st[t + 2] as usize);
        let aa: V3 = [sp[a] as f64, sp[a + 1] as f64, sp[a + 2] as f64];
        let bb: V3 = [sp[b] as f64, sp[b + 1] as f64, sp[b + 2] as f64];
        let cc: V3 = [sp[c] as f64, sp[c + 1] as f64, sp[c + 2] as f64];
        let p: V3 = [
            w[0] * aa[0] + w[1] * bb[0] + w[2] * cc[0],
            w[0] * aa[1] + w[1] * bb[1] + w[2] * cc[1],
            w[0] * aa[2] + w[1] * bb[2] + w[2] * cc[2],
        ];
        (p, cross(&sub(&bb, &aa), &sub(&cc, &aa)))
    }

    /// The chain draped over what it rests on (14 Dec 2026, Kobina: "chains kindof hang not sitting on the wearers body
    /// or cloths"). The rest moves the chain whole, so its loop keeps the shape it was made in, and the front of it, made
    /// to hang down a flat chest, stood 1 to 8 cm off a chest that slopes out under it. Here the chain at its rest
    /// (`params`: its placement's piece with the rest's move, tilt and size) is cut into DRAPE_PARTS parts by the angle
    /// round its own y (its loop goes once round it), and each part is moved straight toward the nearest point of the
    /// skin it rests on (dressed: over the clothes as drawn) until one of its points would go in more than `tol`: a part
    /// that lies on the shoulders or a collar already does not move, a part hanging free comes down onto the chest. The
    /// moves, in the chain's own frame (its mesh's: the vertex shader adds them, each vertex the two parts' round it by
    /// its angle, jewellery/placed.ts), then each part's distance moved (m)
    pub fn chain_drape(&mut self, pts: &[f32], f: &F, params: &[f64], tol: f64) -> Vec<f64> {
        let n = pts.len() / 3;
        let m = placement(f, params);
        self.world.clear();
        self.world.resize(3 * n, 0.0);
        let mut parts: Vec<Vec<u32>> = vec![Vec::new(); DRAPE_PARTS];
        let mut mid = [[0.0f64; 3]; DRAPE_PARTS];
        for i in 0..n {
            let (x, y, z) = (pts[3 * i] as f64, pts[3 * i + 1] as f64, pts[3 * i + 2] as f64);
            let p = apply(&m, x, y, z);
            self.world[3 * i] = p[0] as f32;
            self.world[3 * i + 1] = p[1] as f32;
            self.world[3 * i + 2] = p[2] as f32;
            let k = part_of(x, z);
            parts[k].push(i as u32);
            for c in 0..3 {
                mid[k][c] += p[c];
            }
        }
        let mut moved = [[0.0f64; 3]; DRAPE_PARTS];
        let mut dist = [0.0f64; DRAPE_PARTS];
        let mut w = [0.0f64; 3];
        for k in 0..DRAPE_PARTS {
            let idx = std::mem::take(&mut parts[k]);
            if idx.is_empty() {
                continue;
            }
            let c = sc(&mid[k], 1.0 / idx.len() as f64);
            // (toward the nearest of the skin within reach of the part's middle; none: it stays)
            let t = self.closest(&c, &mut w, DRAPE_RINGS);
            if t >= 0 {
                let (p, _) = self.on_tri(t as usize, &w);
                let to = sub(&p, &c);
                let l = len(&to);
                if l > 1e-6 && !self.inside_of(&idx, &[0.0; 3], tol) {
                    let d = sc(&to, 1.0 / l);
                    // (out from the part's place in steps till one of its points would go in, then halved steps)
                    let (mut lo, mut hi) = (0.0f64, f64::NAN);
                    let mut s = DRAPE_STEP;
                    while s <= DRAPE_REACH + 1e-9 {
                        if self.inside_of(&idx, &sc(&d, s), tol) {
                            hi = s;
                            break;
                        }
                        lo = s;
                        s += DRAPE_STEP;
                    }
                    if !hi.is_nan() {
                        for _ in 0..8 {
                            let h = (lo + hi) / 2.0;
                            if self.inside_of(&idx, &sc(&d, h), tol) {
                                hi = h;
                            } else {
                                lo = h;
                            }
                        }
                    }
                    // (a millimetre short of touching: between two parts' middles the shader mixes their moves, and a
                    // link there would go in by what the skin bends away between them)
                    let lo = (lo - DRAPE_BACK).max(0.0);
                    moved[k] = sc(&d, lo);
                    dist[k] = lo;
                }
            }
            parts[k] = idx;
        }
        // (a part with none of the chain's points: its neighbours' move between them, round the loop)
        let has: Vec<usize> = (0..DRAPE_PARTS).filter(|&k| !parts[k].is_empty()).collect();
        if has.len() > 1 {
            for k in 0..DRAPE_PARTS {
                if !parts[k].is_empty() {
                    continue;
                }
                let next = *has.iter().find(|&&j| j > k).unwrap_or(&has[0]);
                let prev = *has.iter().rev().find(|&&j| j < k).unwrap_or(&has[has.len() - 1]);
                let span = (next + DRAPE_PARTS - prev) % DRAPE_PARTS;
                let t = ((k + DRAPE_PARTS - prev) % DRAPE_PARTS) as f64 / span.max(1) as f64;
                for c in 0..3 {
                    moved[k][c] = moved[prev][c] * (1.0 - t) + moved[next][c] * t;
                }
            }
        }
        // (into the chain's own frame: the placement's linear part undone)
        let inv = inverse3(&m);
        let mut out = vec![0.0f64; 4 * DRAPE_PARTS];
        for k in 0..DRAPE_PARTS {
            let v = moved[k];
            for r in 0..3 {
                out[3 * k + r] = inv[r] * v[0] + inv[3 + r] * v[1] + inv[6 + r] * v[2];
            }
            out[3 * DRAPE_PARTS + k] = dist[k];
        }
        out
    }
}

/// the parts a chain is draped by (its angle round its own y cut evenly), how far a part's middle looks for the skin
/// it comes down onto (TriIndex rings of 2 cm), the most a part moves, its first steps and how far short of touching
/// it stops (m)
pub const DRAPE_PARTS: usize = 32;
const DRAPE_RINGS: i64 = 5;
const DRAPE_REACH: f64 = 0.1;
const DRAPE_STEP: f64 = 0.002;
const DRAPE_BACK: f64 = 0.001;

/// the part a point of the chain is in, by its angle round the chain's own y (atan2(x, z), from −π): the vertex
/// shader's (jewellery/placed.ts DRAPE_MAIN) with each part's move at its middle
#[inline]
fn part_of(x: f64, z: f64) -> usize {
    let a = x.atan2(z);
    let k = ((a + js::PI) / (2.0 * js::PI) * DRAPE_PARTS as f64).floor();
    if k.is_nan() || k < 0.0 {
        0
    } else {
        (k as usize).min(DRAPE_PARTS - 1)
    }
}

/// the inverse of a placement's linear part (3 × 3 by columns, from the 4 × 4's): the adjugate over the determinant
fn inverse3(m: &[f64; 16]) -> [f64; 9] {
    let (a, b, c) = (m[0], m[4], m[8]);
    let (d, e, f) = (m[1], m[5], m[9]);
    let (g, h, i) = (m[2], m[6], m[10]);
    let co = [e * i - f * h, -(d * i - f * g), d * h - e * g];
    let det = a * co[0] + b * co[1] + c * co[2];
    if det.abs() < 1e-30 {
        return [0.0; 9];
    }
    let k = 1.0 / det;
    // (rows of the inverse: r0 = (ei−fh, ch−bi, bf−ce), r1 = (fg−di, ai−cg, cd−af), r2 = (dh−eg, bg−ah, ae−bd); by columns)
    let r0 = [co[0], c * h - b * i, b * f - c * e];
    let r1 = [co[1], a * i - c * g, c * d - a * f];
    let r2 = [co[2], b * g - a * h, a * e - b * d];
    [r0[0] * k, r1[0] * k, r2[0] * k, r0[1] * k, r1[1] * k, r2[1] * k, r0[2] * k, r1[2] * k, r2[2] * k]
}
