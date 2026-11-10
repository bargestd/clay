//! The grass's culling and the plants' places, for the grass worker (src/workers/grass.worker.ts). Kobina, 9 Nov 2026:
//! "Are we culling aggressively? ... are we doing this in wasm?"
//!
//! Where the grass is: the pipeline's ground classes that grow it (grass, the sparse class, the forest floor: the
//! Grass settings' "grows on"), a bit a 10 m cell, widened by a
//! cell (the terrain jitters its class borders by about that); and the lawns and the roads' grass, found once in each
//! mesh that brings them (a landmark's `lawn` finish, a road's grass layer) as their triangles' boxes, counted in 2 m
//! cells in blocks of 128 m, so a mesh that leaves takes its own out again.
//!
//! A frame: for each ring of blade tiles round the camera, the tiles worth drawing: in the (padded) view, within the
//! reach, not inside the ring within, with grass under them. And for each kind of plant, the plants that stand round
//! the camera: one a cell at most, by the dice, the kind's patches, the grass under it, the view; near ones and far
//! ones apart (two models). The GPU still checks each blade and plant against its field (roads, paving, floors).
use std::collections::HashMap;
use wasm_bindgen::prelude::*;

/// the extra grass's cells (m) and the cells a block holds a side; its coarse cells (m), for large tiles
const CELL: f32 = 2.0;
const BLOCK: i32 = 64;
const COARSE: f32 = 16.0;

#[wasm_bindgen]
pub struct Grass {
    /// the classes' grass, a bit a cell, widened: its cells east and north, the domain's west and north edges (local m);
    /// and the cells of open ground's grass (all but the ground under trees, the forest floor: its tiles are listed apart,
    /// drawn with fewer blades and only near)
    cls: Vec<u64>,
    full: Vec<u64>,
    cw: i32,
    ch: i32,
    cx0: f32,
    cy1: f32,
    /// the lawns' and roads' grass: counts a 2 m cell, by block (world x / 128, z / 128)
    extra: HashMap<(i32, i32), Box<[u8]>>,
    /// what each mesh added: (block, cell index) a cell
    meshes: HashMap<u32, Vec<(i32, i32, u16)>>,
    /// the extra grass's cells counted a 16 m cell (world x / 16, z / 16): a large tile asks these
    coarse: HashMap<(i32, i32), u32>,
}

impl Default for Grass {
    fn default() -> Self { Self::new() }
}

#[inline]
fn hash2(x: f32, y: f32) -> f32 {
    // the shaders' grsHash, in double for the same answer on every machine (the CPU's own: the GPU never redoes it)
    let (mut px, mut py) = ((x as f64 * 123.34).fract(), (y as f64 * 456.21).fract());
    if px < 0.0 { px += 1.0; }
    if py < 0.0 { py += 1.0; }
    let d = px * (px + 45.32) + py * (py + 45.32);
    px += d;
    py += d;
    let v = (px * py).fract();
    (if v < 0.0 { v + 1.0 } else { v }) as f32
}

#[inline]
fn noise(x: f32, y: f32) -> f32 {
    let (ix, iy) = (x.floor(), y.floor());
    let (fx, fy) = (x - ix, y - iy);
    let (ux, uy) = (fx * fx * (3.0 - 2.0 * fx), fy * fy * (3.0 - 2.0 * fy));
    let a = hash2(ix, iy);
    let b = hash2(ix + 1.0, iy);
    let c = hash2(ix, iy + 1.0);
    let d = hash2(ix + 1.0, iy + 1.0);
    (a + (b - a) * ux) + ((c + (d - c) * ux) - (a + (b - a) * ux)) * uy
}

#[inline]
fn smooth(a: f32, b: f32, x: f32) -> f32 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// the six planes of a view-projection matrix (column-major), each (a, b, c, d): inside where ax + by + cz + d >= 0
fn planes(m: &[f32]) -> [[f32; 4]; 6] {
    let row = |r: usize| [m[r], m[4 + r], m[8 + r], m[12 + r]];
    let (r0, r1, r2, r3) = (row(0), row(1), row(2), row(3));
    let p = |a: [f32; 4], s: f32| [r3[0] + s * a[0], r3[1] + s * a[1], r3[2] + s * a[2], r3[3] + s * a[3]];
    [p(r0, 1.0), p(r0, -1.0), p(r1, 1.0), p(r1, -1.0), p(r2, 1.0), p(r2, -1.0)]
}

/// whether a box is at least partly inside the planes
#[inline]
fn box_in(pl: &[[f32; 4]; 6], lo: [f32; 3], hi: [f32; 3]) -> bool {
    for p in pl {
        let x = if p[0] >= 0.0 { hi[0] } else { lo[0] };
        let y = if p[1] >= 0.0 { hi[1] } else { lo[1] };
        let z = if p[2] >= 0.0 { hi[2] } else { lo[2] };
        if p[0] * x + p[1] * y + p[2] * z + p[3] < 0.0 { return false; }
    }
    true
}

/// a bit raster (w x h) widened by a cell: a cell is set where it or any of its eight neighbours is
fn widen(raw: &[u64], w: i32, h: i32) -> Vec<u64> {
    let get = |i: i32, j: i32| -> bool {
        if i < 0 || j < 0 || i >= w || j >= h { return false; }
        let k = (j * w + i) as usize;
        raw[k >> 6] >> (k & 63) & 1 == 1
    };
    let mut out = vec![0u64; raw.len()];
    for j in 0..h {
        for i in 0..w {
            let mut any = false;
            'n: for dj in -1..=1 { for di in -1..=1 { if get(i + di, j + dj) { any = true; break 'n; } } }
            if any { let k = (j * w + i) as usize; out[k >> 6] |= 1u64 << (k & 63); }
        }
    }
    out
}

#[wasm_bindgen]
impl Grass {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Grass {
        Grass { cls: Vec::new(), full: Vec::new(), cw: 0, ch: 0, cx0: 0.0, cy1: 0.0, extra: HashMap::new(), meshes: HashMap::new(), coarse: HashMap::new() }
    }

    /// the ground classes (a byte a 10 m cell, the class in its low nibble; rows north to south from y1), as the terrain
    /// has them, which of them grow grass (a bit a class: the Grass settings' "grows on"; grass 2 and the sparse class 4
    /// by default, the forest floor 3 too) and which in the open (all but the forest floor: its tiles are listed apart),
    /// each widened by a cell
    pub fn set_classes(&mut self, classes: &[u8], w: u32, h: u32, x0: f32, y1: f32, grows: u32, full: u32) {
        let (w, h) = (w as i32, h as i32);
        let words = ((w * h) as usize).div_ceil(64);
        let (mut raw, mut rawf) = (vec![0u64; words], vec![0u64; words]);
        for (i, &c) in classes.iter().enumerate().take((w * h) as usize) {
            let k = c & 15;
            if grows >> k & 1 == 1 { raw[i >> 6] |= 1u64 << (i & 63); }
            if full >> k & 1 == 1 { rawf[i >> 6] |= 1u64 << (i & 63); }
        }
        self.cls = widen(&raw, w, h);
        self.full = widen(&rawf, w, h);
        self.cw = w;
        self.ch = h;
        self.cx0 = x0;
        self.cy1 = y1;
    }

    /// a mesh that brings grass: its positions (xyz), its triangles (none: in order), a byte a vertex (1: on grass), its
    /// world matrix (column-major). Each grass triangle's box marks the 2 m cells under it
    pub fn add_mesh(&mut self, id: u32, pos: &[f32], index: &[u32], mark: &[u8], m: &[f32]) {
        self.remove_mesh(id);
        let n = pos.len() / 3;
        let tri = if index.is_empty() { n / 3 } else { index.len() / 3 };
        let vi = |t: usize, k: usize| -> usize { if index.is_empty() { t * 3 + k } else { index[t * 3 + k] as usize } };
        let world = |v: usize| -> (f32, f32) {
            let (x, y, z) = (pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
            (m[0] * x + m[4] * y + m[8] * z + m[12], m[2] * x + m[6] * y + m[10] * z + m[14])
        };
        let mut seen: HashMap<(i32, i32), ()> = HashMap::new();
        for t in 0..tri {
            let (a, b, c) = (vi(t, 0), vi(t, 1), vi(t, 2));
            if a >= n || b >= n || c >= n || mark.get(a).copied().unwrap_or(0) == 0 || mark.get(b).copied().unwrap_or(0) == 0 || mark.get(c).copied().unwrap_or(0) == 0 { continue; }
            let (pa, pb, pc) = (world(a), world(b), world(c));
            let (x0, x1) = (pa.0.min(pb.0).min(pc.0), pa.0.max(pb.0).max(pc.0));
            let (z0, z1) = (pa.1.min(pb.1).min(pc.1), pa.1.max(pb.1).max(pc.1));
            for gz in (z0 / CELL).floor() as i32..=(z1 / CELL).floor() as i32 {
                for gx in (x0 / CELL).floor() as i32..=(x1 / CELL).floor() as i32 {
                    seen.insert((gx, gz), ());
                }
            }
        }
        let mut added = Vec::with_capacity(seen.len());
        for (gx, gz) in seen.into_keys() {
            let (bx, bz) = (gx.div_euclid(BLOCK), gz.div_euclid(BLOCK));
            let k = (gz.rem_euclid(BLOCK) * BLOCK + gx.rem_euclid(BLOCK)) as u16;
            let blk = self.extra.entry((bx, bz)).or_insert_with(|| vec![0u8; (BLOCK * BLOCK) as usize].into_boxed_slice());
            blk[k as usize] = blk[k as usize].saturating_add(1);
            *self.coarse.entry(Self::coarse_of(gx, gz)).or_insert(0) += 1;
            added.push((bx, bz, k));
        }
        if !added.is_empty() { self.meshes.insert(id, added); }
    }

    /// a mesh left: its grass out of the cells it marked
    pub fn remove_mesh(&mut self, id: u32) {
        if let Some(list) = self.meshes.remove(&id) {
            for (bx, bz, k) in list {
                if let Some(blk) = self.extra.get_mut(&(bx, bz)) { blk[k as usize] = blk[k as usize].saturating_sub(1); }
                let (gx, gz) = (bx * BLOCK + (k as i32 % BLOCK), bz * BLOCK + (k as i32 / BLOCK));
                if let Some(c) = self.coarse.get_mut(&Self::coarse_of(gx, gz)) { *c = c.saturating_sub(1); }
            }
        }
    }

    /// the coarse cell a 2 m cell is in
    fn coarse_of(gx: i32, gz: i32) -> (i32, i32) {
        (((gx as f32 + 0.5) * CELL / COARSE).floor() as i32, ((gz as f32 + 0.5) * CELL / COARSE).floor() as i32)
    }

    /// whether there is grass anywhere in the box [x0, x1] x [z0, z1] (world x, z)
    fn grass_in(&self, x0: f32, z0: f32, x1: f32, z1: f32) -> bool { self.grass_at(x0, z0, x1, z1) > 0 }

    /// the grass in the box [x0, x1] x [z0, z1] (world x, z): 0 none, 1 under trees only, 2 in the open (a class that
    /// grows it there, a lawn, the roads' grass)
    fn grass_at(&self, x0: f32, z0: f32, x1: f32, z1: f32) -> u8 {
        let mut thin = false;
        if self.cw > 0 {
            // (local map y is -z)
            let i0 = ((x0 - self.cx0) / 10.0).floor() as i32;
            let i1 = ((x1 - self.cx0) / 10.0).floor() as i32;
            let j0 = ((self.cy1 + z0) / 10.0).floor() as i32;
            let j1 = ((self.cy1 + z1) / 10.0).floor() as i32;
            for j in j0.max(0)..=j1.min(self.ch - 1) {
                for i in i0.max(0)..=i1.min(self.cw - 1) {
                    let k = (j * self.cw + i) as usize;
                    if self.full[k >> 6] >> (k & 63) & 1 == 1 { return 2; }
                    if self.cls[k >> 6] >> (k & 63) & 1 == 1 { thin = true; }
                }
            }
        } else {
            // (no classes yet: everything may be grass)
            return 2;
        }
        let t = if thin { 1 } else { 0 };
        if self.extra.is_empty() { return t; }
        // (a large tile asks the coarse cells: a few lookups, not one a 2 m cell)
        if x1 - x0 > 4.0 {
            for cz in (z0 / COARSE).floor() as i32..=(z1 / COARSE).floor() as i32 {
                for cx in (x0 / COARSE).floor() as i32..=(x1 / COARSE).floor() as i32 {
                    if self.coarse.get(&(cx, cz)).copied().unwrap_or(0) > 0 { return 2; }
                }
            }
            return t;
        }
        let (g0x, g1x) = ((x0 / CELL).floor() as i32, (x1 / CELL).floor() as i32);
        let (g0z, g1z) = ((z0 / CELL).floor() as i32, (z1 / CELL).floor() as i32);
        for gz in g0z..=g1z {
            for gx in g0x..=g1x {
                if let Some(blk) = self.extra.get(&(gx.div_euclid(BLOCK), gz.div_euclid(BLOCK))) {
                    if blk[(gz.rem_euclid(BLOCK) * BLOCK + gx.rem_euclid(BLOCK)) as usize] > 0 { return 2; }
                }
            }
        }
        t
    }

    /// The tiles each ring should draw this frame, in three parts by their nearest distance (each part is drawn thinned
    /// for its own nearest distance: a ring's square reaches well past its own distance at its corners), each part's
    /// tiles in the open and under trees only apart (those under trees are drawn with fewer blades, and only within
    /// their own reach).
    ///   cam: camera x, y, z (world), the ground's height under it, the reach (m); [7] the reach under trees (m)
    ///   vp: the view-projection to cull with (padded by the caller), column-major
    ///   rings: per ring tile (m), half its square (m), the index of the ring within it (-1: none), and the distances
    ///   (m) its second and third parts begin at
    ///   out: per ring, part and ground (full, thin) its tiles (i, j a pair, from its square's west and north corner),
    ///   at offsets of `cap` pairs a list
    ///   info: per ring its six lists' tile counts, then its square's corner (x0, z0)
    pub fn cull(&self, cam: &[f32], vp: &[f32], rings: &[f32], cap: u32, out: &mut [u16], info: &mut [f32]) {
        let (cx, cz, gy, reach) = (cam[0], cam[2], cam[3], cam[4]);
        let under_reach = cam.get(7).copied().unwrap_or(f32::INFINITY);
        let pl = planes(vp);
        let nr = rings.len() / 5;
        let mut corners: Vec<(f32, f32, f32)> = Vec::with_capacity(nr);
        for r in 0..nr {
            let (t, half) = (rings[r * 5], rings[r * 5 + 1]);
            let x0 = (cx / t).round() * t - half;
            let z0 = (cz / t).round() * t - half;
            corners.push((x0, z0, half));
        }
        for r in 0..nr {
            let (t, half, inner, d1, d2) = (rings[r * 5], rings[r * 5 + 1], rings[r * 5 + 2] as i32, rings[r * 5 + 3], rings[r * 5 + 4]);
            let (x0, z0, _) = corners[r];
            let hole = if inner >= 0 { let (a, b, h) = corners[inner as usize]; Some((a, b, a + 2.0 * h, b + 2.0 * h)) } else { None };
            let w = (2.0 * half / t).round() as i32;
            let mut n = [0usize; 6];
            // (a ring draws its whole square: the ring round it leaves that square out, so a tile past this ring's own
            // distance but inside its square is this ring's to draw, or no one's)
            for j in 0..w {
                for i in 0..w {
                    let (tx0, tz0) = (x0 + i as f32 * t, z0 + j as f32 * t);
                    let (tx1, tz1) = (tx0 + t, tz0 + t);
                    if let Some((a, b, c, d)) = hole { if tx0 >= a && tz0 >= b && tx1 <= c && tz1 <= d { continue; } }
                    // its nearest point within the reach
                    let dx = (tx0 - cx).max(0.0).max(cx - tx1);
                    let dz = (tz0 - cz).max(0.0).max(cz - tz1);
                    let near = (dx * dx + dz * dz).sqrt();
                    if near > reach { continue; }
                    // (the ground there: the camera's, give or take a slope's worth; the tallest grass on it)
                    let slack = 2.0 + 0.2 * near;
                    if !box_in(&pl, [tx0, gy - slack, tz0], [tx1, gy + slack + 3.0, tz1]) { continue; }
                    let ground = self.grass_at(tx0, tz0, tx1, tz1);
                    if ground == 0 || (ground == 1 && near >= under_reach) { continue; }
                    let part = (if near < d1 { 0 } else if near < d2 { 1 } else { 2 }) * 2 + if ground == 1 { 1 } else { 0 };
                    if n[part] >= cap as usize { continue; }
                    let o = ((r * 6 + part) * cap as usize + n[part]) * 2;
                    out[o] = i as u16;
                    out[o + 1] = j as u16;
                    n[part] += 1;
                }
            }
            for (p, c) in n.iter().enumerate() { info[r * 8 + p] = *c as f32; }
            info[r * 8 + 6] = x0;
            info[r * 8 + 7] = z0;
        }
    }

    /// The plants that stand round the camera, each kind's near ones and far ones.
    ///   cam: camera x, y, z (world), the ground's height under it, the blades' reach, the near models' reach (m), the
    ///   plants' reach (m)
    ///   vp: the view-projection to cull with (padded), column-major
    ///   kinds: per kind its plants a m² on average, its patches' size (m), its tallest (m), a share of the cell it fills
    ///   out: per kind and model (near, far) its plants as (x, z from the camera's 4 m cell corner, seed, -), at offsets
    ///   of `cap` plants each; counts: per kind and model how many
    pub fn plants(&self, cam: &[f32], vp: &[f32], kinds: &[f32], cap: u32, out: &mut [f32], counts: &mut [u32]) {
        let (cx, cz, gy, reach, near_r) = (cam[0], cam[2], cam[3], cam[6], cam[5]);
        let pl = planes(vp);
        let (ox, oz) = ((cx / 4.0).floor() * 4.0, (cz / 4.0).floor() * 4.0);
        let nk = kinds.len() / 4;
        for k in 0..nk {
            let (dens, patch, tall, fill) = (kinds[k * 4], kinds[k * 4 + 1], kinds[k * 4 + 2], kinds[k * 4 + 3]);
            let (mut nn, mut nf) = (0usize, 0usize);
            if dens > 0.0 {
                // a cell holds a plant about `fill` of the time where the kind's patches are thickest (3 times its average)
                let c = (fill / (dens * 3.0)).sqrt().clamp(0.75, 16.0);
                let most = (dens * 3.0 * c * c).min(1.0);
                let kf = k as f32;
                let (i0, i1) = (((cx - reach) / c).floor() as i32, ((cx + reach) / c).floor() as i32);
                let (j0, j1) = (((cz - reach) / c).floor() as i32, ((cz + reach) / c).floor() as i32);
                for j in j0..=j1 {
                    for i in i0..=i1 {
                        let (fi, fj) = (i as f32 + kf * 17.31, j as f32 + kf * 5.17);
                        let h1 = hash2(fi, fj);
                        if h1 >= most { continue; }
                        let x = (i as f32 + 0.15 + 0.7 * hash2(fi + 3.1, fj + 3.1)) * c;
                        let z = (j as f32 + 0.15 + 0.7 * hash2(fi + 7.9, fj + 7.9)) * c;
                        // its kind's patches: where a slow noise is high, thicker towards their middles
                        let (mx, my) = (x, -z);
                        let pn = noise(mx / patch + kf * 13.7, my / patch + kf * 13.7) * 0.7 + noise(mx / (patch * 0.37) + kf * 3.3, my / (patch * 0.37) + kf * 3.3) * 0.3;
                        if h1 >= most * smooth(0.5, 0.75, pn) { continue; }
                        let d = ((x - cx) * (x - cx) + (z - cz) * (z - cz)).sqrt();
                        if d >= reach { continue; }
                        let r = tall * 0.7 + 0.2;
                        if !box_in(&pl, [x - r, gy - 2.0 - 0.2 * d, z - r], [x + r, gy + 2.0 + 0.2 * d + tall, z + r]) { continue; }
                        if !self.grass_in(x - 0.5, z - 0.5, x + 0.5, z + 0.5) { continue; }
                        let far = d >= near_r;
                        let slot = k * 2 + far as usize;
                        let m = if far { &mut nf } else { &mut nn };
                        if *m >= cap as usize { continue; }
                        let o = (slot * cap as usize + *m) * 4;
                        out[o] = x - ox;
                        out[o + 1] = z - oz;
                        out[o + 2] = hash2(fi + 11.3, fj + 11.3);
                        out[o + 3] = hash2(fi + 19.7, fj + 19.7);
                        *m += 1;
                    }
                }
            }
            counts[k * 2] = nn as u32;
            counts[k * 2 + 1] = nf as u32;
        }
        let _ = (ox, oz);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_tile_out_of_view_or_without_grass_is_not_drawn() {
        let mut g = Grass::new();
        // a 4 x 4 cell domain (40 m), grass only in its north-west cell
        let mut cls = vec![0u8; 16];
        cls[0] = 2;
        g.set_classes(&cls, 4, 4, 0.0, 40.0, 1 << 2 | 1 << 4, 1 << 2);
        assert!(g.grass_in(0.0, -40.0, 5.0, -35.0));
        // (widened by a cell: the cell east of it counts, two cells off does not)
        assert!(g.grass_in(12.0, -38.0, 14.0, -36.0));
        assert!(!g.grass_in(25.0, -15.0, 28.0, -12.0));
    }

    #[test]
    fn ground_under_trees_is_told_from_open_grass() {
        let mut g = Grass::new();
        // a 6 x 1 cell strip: grass in its first cell, the forest floor in its last
        let cls = [2u8, 0, 0, 0, 0, 3];
        g.set_classes(&cls, 6, 1, 0.0, 10.0, 1 << 2 | 1 << 3, 1 << 2);
        assert_eq!(g.grass_at(1.0, -9.0, 2.0, -8.0), 2);
        assert_eq!(g.grass_at(55.0, -9.0, 56.0, -8.0), 1);
        assert_eq!(g.grass_at(31.0, -9.0, 32.0, -8.0), 0);
    }

    #[test]
    fn a_mesh_marks_its_grass_and_takes_it_back() {
        let mut g = Grass::new();
        let pos = [100.0, 0.0, 100.0, 104.0, 0.0, 100.0, 100.0, 0.0, 104.0];
        let id = [1.0f32, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];
        g.add_mesh(7, &pos, &[], &[1, 1, 1], &id);
        g.cw = 0;
        // (no classes: everything counts; with an empty class raster only the mesh's cells do)
        g.set_classes(&[0u8; 4], 2, 2, -1000.0, 1000.0, 1 << 2 | 1 << 4, 1 << 2);
        assert!(g.grass_in(101.0, 101.0, 102.0, 102.0));
        assert!(!g.grass_in(140.0, 140.0, 141.0, 141.0));
        g.remove_mesh(7);
        assert!(!g.grass_in(101.0, 101.0, 102.0, 102.0));
    }
}
