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
pub mod make;
pub mod plants;
pub mod turf;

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
    /// the mown patches: their outlines (world x, z) and the box round each (x0, z0, x1, z1)
    mown: Vec<(Vec<(f32, f32)>, [f32; 4])>,
    /// the grass fields that are not mown: their outlines, boxes and how much grass they hold (2 all of it, 1 thin).
    /// Grass in their outline whatever the ground classes under it: a field drawn on bare earth is all grass (Kobina, 20
    /// Dec 2026: "the grass and grass field system should work everywhere")
    fields: Vec<(Vec<(f32, f32)>, [f32; 4], u8)>,
    /// counted up whenever any of the above changes: what is remembered below is then asked again
    version: u32,
    /// the ground under each ring's tiles as last asked (a tile's grass does not change as the camera moves; one a
    /// ring): `w` x `w` tiles, a tile in the place its own number wraps to
    under: Vec<Tiles>,
    /// each kind's plants round the camera, whatever the view (one a kind)
    stood: Vec<Stood>,
    /// the frame's lists, one after another (read in place by the worker), and a ring's six while they are made
    tiles: Vec<u16>,
    parts: [Vec<u16>; 6],
    stand: Vec<f32>,
    far: Vec<f32>,
}

/// tiles' ground remembered: the tile's size and the version it was asked at; each place's tile (its numbers east and
/// south, NONE before any) and its ground
#[derive(Default)]
struct Tiles { t: f32, mown: bool, version: u32, at: Vec<(i32, i32, u8)> }

/// a kind's plants in the cells [i0, i1] x [j0, j1], in the cells' order: x, z, two seeds
#[derive(Default)]
struct Stood { kind: [f32; 4], version: u32, cells: [i32; 4], list: Vec<[f32; 4]> }
/// how far past their reach the plants remembered go (m): they are placed again when the camera has gone this far
const STOOD_OUT: f32 = 8.0;

/// how far past its outline a mown patch's grass may stand (m): a natural edge's blades are dealt 1.25 m either way
const MOWN_OUT: f32 = 2.0;

/// whether a box [x0, x1] x [z0, z1] touches the inside of an outline
fn box_on(ring: &[(f32, f32)], x0: f32, z0: f32, x1: f32, z1: f32) -> bool {
    let (mx, mz) = ((x0 + x1) * 0.5, (z0 + z1) * 0.5);
    let mut inside = false;
    let mut a = ring[ring.len() - 1];
    for &b in ring {
        // an edge through the box (clipped to it), or the box's middle inside the outline
        let (dx, dz) = (b.0 - a.0, b.1 - a.1);
        let (mut t0, mut t1) = (0f32, 1f32);
        for (p, q) in [(-dx, a.0 - x0), (dx, x1 - a.0), (-dz, a.1 - z0), (dz, z1 - a.1)] {
            if p == 0.0 { if q < 0.0 { t1 = -1.0; } } else if p < 0.0 { t0 = t0.max(q / p); } else { t1 = t1.min(q / p); }
        }
        if t0 <= t1 { return true; }
        if (a.1 > mz) != (b.1 > mz) && mx < dx * (mz - a.1) / dz + a.0 { inside = !inside; }
        a = b;
    }
    inside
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

/// a bit raster `d` places on (d > 0) or back, sixty-four at a time
fn moved(a: &[u64], d: isize) -> Vec<u64> {
    let (words, bits) = (d.unsigned_abs() >> 6, (d.unsigned_abs() & 63) as u32);
    let get = |i: isize| if i < 0 { 0 } else { a.get(i as usize).copied().unwrap_or(0) };
    (0..a.len() as isize).map(|i| {
        let (p, q) = if d > 0 { (get(i - words as isize), get(i - words as isize - 1)) } else { (get(i + words as isize), get(i + words as isize + 1)) };
        match (bits, d > 0) { (0, _) => p, (b, true) => p << b | q >> (64 - b), (b, false) => p >> b | q << (64 - b) }
    }).collect()
}
/// a bit raster (w x h) widened by a cell: a cell is set where it or any of its eight neighbours is
fn widen(raw: &[u64], w: i32, h: i32) -> Vec<u64> {
    // (a row's first cell takes nothing from the row before, its last nothing from the row after)
    let (mut first, mut last) = (vec![0u64; raw.len()], vec![0u64; raw.len()]);
    for j in 0..h as usize {
        let (a, b) = (j * w as usize, (j + 1) * w as usize - 1);
        first[a >> 6] |= 1u64 << (a & 63);
        last[b >> 6] |= 1u64 << (b & 63);
    }
    let (e, o) = (moved(raw, 1), moved(raw, -1));
    let mut row: Vec<u64> = (0..raw.len()).map(|i| raw[i] | (e[i] & !first[i]) | (o[i] & !last[i])).collect();
    // (nothing past the last cell)
    let end = (w as usize * h as usize) & 63;
    let tail = if end > 0 { (1u64 << end) - 1 } else { u64::MAX };
    if let Some(l) = row.last_mut() { *l &= tail; }
    let (s, n) = (moved(&row, w as isize), moved(&row, -(w as isize)));
    let mut out: Vec<u64> = (0..raw.len()).map(|i| row[i] | s[i] | n[i]).collect();
    if let Some(l) = out.last_mut() { *l &= tail; }
    out
}

#[wasm_bindgen]
impl Grass {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Grass {
        Grass { cls: Vec::new(), full: Vec::new(), cw: 0, ch: 0, cx0: 0.0, cy1: 0.0, extra: HashMap::new(), meshes: HashMap::new(), coarse: HashMap::new(), mown: Vec::new(), fields: Vec::new(), version: 1,
            under: Vec::new(), stood: Vec::new(), tiles: Vec::new(), parts: Default::default(), stand: Vec::new(), far: Vec::new() }
    }

    /// the ground classes (a byte a 10 m cell, the class in its low nibble; rows north to south from y1), as the terrain
    /// has them, which of them grow grass (a bit a class: the Grass settings' "grows on"; grass 2 and the sparse class 4
    /// by default, the forest floor 3 too) and which in the open (all but the forest floor: its tiles are listed apart),
    /// each widened by a cell
    pub fn set_classes(&mut self, classes: &[u8], w: u32, h: u32, x0: f32, y1: f32, grows: u32, full: u32) {
        self.version += 1;
        let (w, h) = (w as i32, h as i32);
        let words = ((w * h) as usize).div_ceil(64);
        let (mut raw, mut rawf) = (vec![0u64; words], vec![0u64; words]);
        for (o, c) in classes[..classes.len().min((w * h) as usize)].chunks(64).enumerate() {
            let (mut a, mut b) = (0u64, 0u64);
            for (i, &c) in c.iter().enumerate() {
                let k = c & 15;
                a |= ((grows >> k & 1) as u64) << i;
                b |= ((full >> k & 1) as u64) << i;
            }
            raw[o] = a;
            rawf[o] = b;
        }
        self.cls = widen(&raw, w, h);
        self.full = widen(&rawf, w, h);
        self.cw = w;
        self.ch = h;
        self.cx0 = x0;
        self.cy1 = y1;
    }

    /// the mown patches' outlines (world x, z; `start`: where each begins, and the end)
    pub fn set_mown(&mut self, pts: &[f32], start: &[u32]) {
        self.version += 1;
        self.mown.clear();
        for w in start.windows(2) {
            let ring: Vec<(f32, f32)> = pts[w[0] as usize * 2..w[1] as usize * 2].chunks_exact(2).map(|p| (p[0], p[1])).collect();
            if ring.len() < 3 { continue; }
            let b = ring.iter().fold([f32::MAX, f32::MAX, f32::MIN, f32::MIN], |b, p| [b[0].min(p.0), b[1].min(p.1), b[2].max(p.0), b[3].max(p.1)]);
            self.mown.push((ring, b));
        }
    }

    /// the fields that are not mown (as set_mown), and each one's grass: 2 all of it, 1 thin, 0 none
    pub fn set_fields(&mut self, pts: &[f32], start: &[u32], grass: &[u8]) {
        self.version += 1;
        self.fields.clear();
        for (k, w) in start.windows(2).enumerate() {
            let g = grass.get(k).copied().unwrap_or(0);
            let ring: Vec<(f32, f32)> = pts[w[0] as usize * 2..w[1] as usize * 2].chunks_exact(2).map(|p| (p[0], p[1])).collect();
            if ring.len() < 3 || g == 0 { continue; }
            let b = ring.iter().fold([f32::MAX, f32::MAX, f32::MIN, f32::MIN], |b, p| [b[0].min(p.0), b[1].min(p.1), b[2].max(p.0), b[3].max(p.1)]);
            self.fields.push((ring, b, g));
        }
    }

    /// the most grass a field gives the box (0: on none); its natural edge's blades stand a little past its outline
    fn field_in(&self, x0: f32, z0: f32, x1: f32, z1: f32) -> u8 {
        let (x0, z0, x1, z1) = (x0 - MOWN_OUT, z0 - MOWN_OUT, x1 + MOWN_OUT, z1 + MOWN_OUT);
        let mut most = 0;
        for (r, b, g) in &self.fields {
            if *g > most && x1 >= b[0] && x0 <= b[2] && z1 >= b[1] && z0 <= b[3] && box_on(r, x0, z0, x1, z1) { most = *g; if most == 2 { break; } }
        }
        most
    }

    /// whether a mown patch's grass may stand in the box
    fn mown_in(&self, x0: f32, z0: f32, x1: f32, z1: f32) -> bool {
        let (x0, z0, x1, z1) = (x0 - MOWN_OUT, z0 - MOWN_OUT, x1 + MOWN_OUT, z1 + MOWN_OUT);
        self.mown.iter().any(|(r, b)| x1 >= b[0] && x0 <= b[2] && z1 >= b[1] && z0 <= b[3] && box_on(r, x0, z0, x1, z1))
    }

    /// a mesh that brings grass: its positions (xyz), its triangles (none: in order), what tells its grass a vertex (a
    /// road's layer, a byte each: 11 is grass; or a landmark's colours, four bytes each, the finish in the last, plus 128
    /// on a flat polygon: 13 and 14 are grass), its world matrix (column-major). Each grass triangle's box marks the 2 m
    /// cells under it
    pub fn add_mesh(&mut self, id: u32, pos: &[f32], index: &[u32], layer: &[u8], col: &[u8], m: &[f32]) {
        let grass = |v: usize| if !layer.is_empty() { layer.get(v) == Some(&11) } else { matches!(col.get(v * 4 + 3), Some(f) if matches!(f & 127, 13 | 14)) };
        self.remove_mesh(id);
        self.version += 1;
        let n = pos.len() / 3;
        let tri = if index.is_empty() { n / 3 } else { index.len() / 3 };
        let vi = |t: usize, k: usize| -> usize { if index.is_empty() { t * 3 + k } else { index[t * 3 + k] as usize } };
        let world = |v: usize| -> (f32, f32) {
            let (x, y, z) = (pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
            (m[0] * x + m[4] * y + m[8] * z + m[12], m[2] * x + m[6] * y + m[10] * z + m[14])
        };
        // (each cell once: the triangles' cells as numbers, sorted)
        let mut seen: Vec<u64> = Vec::new();
        for t in 0..tri {
            let (a, b, c) = (vi(t, 0), vi(t, 1), vi(t, 2));
            if a >= n || b >= n || c >= n || !grass(a) || !grass(b) || !grass(c) { continue; }
            let (pa, pb, pc) = (world(a), world(b), world(c));
            let (x0, x1) = (pa.0.min(pb.0).min(pc.0), pa.0.max(pb.0).max(pc.0));
            let (z0, z1) = (pa.1.min(pb.1).min(pc.1), pa.1.max(pb.1).max(pc.1));
            for gz in (z0 / CELL).floor() as i32..=(z1 / CELL).floor() as i32 {
                for gx in (x0 / CELL).floor() as i32..=(x1 / CELL).floor() as i32 {
                    let k = (gx as u32 as u64) << 32 | gz as u32 as u64;
                    if seen.last() != Some(&k) { seen.push(k); }
                }
            }
        }
        seen.sort_unstable();
        seen.dedup();
        let mut added = Vec::with_capacity(seen.len());
        for k in seen {
            let (gx, gz) = ((k >> 32) as u32 as i32, k as u32 as i32);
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
            self.version += 1;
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
        let on = if self.fields.is_empty() { 0 } else { self.field_in(x0, z0, x1, z1) };
        if on == 2 { return 2; }
        let mut thin = on == 1;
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
    ///   (m) its second and third parts begin at, and 1 for a ring of mown blades (its tiles over mown patches only)
    ///   info: per ring its six lists' tile counts (full and thin ground, a part after another), then its square's
    ///   corner (x0, z0)
    /// The tiles themselves (i, j a pair, from the square's west and north corner), a list after another: tiles_ptr,
    /// tiles_len.
    ///
    /// What it costs is the tiles in view: a row's stretch in view is worked out, not looked for tile by tile, and the
    /// ground under a tile is asked once, when the ring first comes over it.
    pub fn cull(&mut self, cam: &[f32], vp: &[f32], rings: &[f32], info: &mut [f32]) {
        let (cx, cz, gy, reach) = (cam[0], cam[2], cam[3], cam[4]);
        let under_reach = cam.get(7).copied().unwrap_or(f32::INFINITY);
        let pl = planes(vp);
        let nr = rings.len() / 6;
        let corner = |r: usize| {
            let (t, half) = (rings[r * 6], rings[r * 6 + 1]);
            ((cx / t).round() * t - half, (cz / t).round() * t - half, half)
        };
        let mut under = std::mem::take(&mut self.under);
        under.resize_with(nr, Tiles::default);
        let (mut out, mut parts) = (std::mem::take(&mut self.tiles), std::mem::take(&mut self.parts));
        out.clear();
        for (r, mem) in under.iter_mut().enumerate() {
            let (t, half, inner, d1, d2) = (rings[r * 6], rings[r * 6 + 1], rings[r * 6 + 2] as i32, rings[r * 6 + 3], rings[r * 6 + 4]);
            let mown = rings[r * 6 + 5] > 0.5;
            let (x0, z0, _) = corner(r);
            let hole = if inner >= 0 { let (a, b, h) = corner(inner as usize); Some((a, b, a + 2.0 * h, b + 2.0 * h)) } else { None };
            let w = (2.0 * half / t).round() as i32;
            if mem.t != t || mem.mown != mown || mem.version != self.version || mem.at.len() != (w * w) as usize {
                mem.at.clear();
                mem.at.resize((w * w) as usize, (i32::MIN, 0, 0));
                (mem.t, mem.mown, mem.version) = (t, mown, self.version);
            }
            // (the square's corner in tiles, and where its first lies in what is remembered)
            let (ti, tj) = ((x0 / t).round() as i32, (z0 / t).round() as i32);
            let i_of = ti.rem_euclid(w);
            // (a ring draws its whole square: the ring round it leaves that square out, so a tile past this ring's own
            // distance but inside its square is this ring's to draw, or no one's)
            for j in 0..w {
                let tz0 = z0 + j as f32 * t;
                let tz1 = tz0 + t;
                let dz = (tz0 - cz).max(0.0).max(cz - tz1);
                if dz > reach { continue; }
                // the tiles the planes may leave of the row, at the most slack any has; each is tested below all the same
                let far = half + t;
                let slack = 2.0 + 0.2 * reach.min((dz * dz + far * far).sqrt());
                let (mut a, mut b) = (0f32, w as f32);
                for p in &pl {
                    // (p.x x + most >= 0, x the tile's far side along p.x)
                    let most = (p[1] * (gy - slack)).max(p[1] * (gy + slack + 3.0)) + (p[2] * tz0).max(p[2] * tz1) + p[3];
                    if p[0] > 1e-9 { a = a.max((-most / p[0] - x0) / t - 1.0); }
                    else if p[0] < -1e-9 { b = b.min((-most / p[0] - x0) / t + 1.0); }
                    else if most < -0.01 { b = -1.0; }
                }
                // (a tile more either way, for the rounding)
                let (i0, i1) = (((a - 1.0).max(0.0)) as i32, ((b + 1.0).clamp(0.0, w as f32)) as i32);
                let in_hole = hole.filter(|h| tz0 >= h.1 && tz1 <= h.3);
                let row = (tj + j).rem_euclid(w) * w;
                let mut i = i0;
                while i < i1 {
                    let tx0 = x0 + i as f32 * t;
                    let tx1 = tx0 + t;
                    let at = i;
                    i += 1;
                    if let Some((a, _, c, _)) = in_hole { if tx0 >= a && tx1 <= c {
                        // (on to the hole's far side)
                        i = i.max(((c - x0) / t).floor() as i32);
                        continue;
                    } }
                    // its nearest point within the reach
                    let dx = (tx0 - cx).max(0.0).max(cx - tx1);
                    let near = (dx * dx + dz * dz).sqrt();
                    if near > reach { continue; }
                    // (the ground there: the camera's, give or take a slope's worth; the tallest grass on it)
                    let slack = 2.0 + 0.2 * near;
                    if !box_in(&pl, [tx0, gy - slack, tz0], [tx1, gy + slack + 3.0, tz1]) { continue; }
                    let (wi, k) = (ti + at, i_of + at);
                    let m = &mut mem.at[(row + if k >= w { k - w } else { k }) as usize];
                    if m.0 != wi || m.1 != tj + j {
                        *m = (wi, tj + j, if mown { if self.mown_in(tx0, tz0, tx1, tz1) { 2 } else { 0 } } else { self.grass_at(tx0, tz0, tx1, tz1) });
                    }
                    let ground = m.2;
                    if ground == 0 || (ground == 1 && near >= under_reach) { continue; }
                    let part = (if near < d1 { 0 } else if near < d2 { 1 } else { 2 }) * 2 + if ground == 1 { 1 } else { 0 };
                    parts[part].extend_from_slice(&[at as u16, j as u16]);
                }
            }
            for (p, l) in parts.iter_mut().enumerate() { info[r * 8 + p] = (l.len() / 2) as f32; out.append(l); }
            info[r * 8 + 6] = x0;
            info[r * 8 + 7] = z0;
        }
        (self.under, self.tiles, self.parts) = (under, out, parts);
    }
    pub fn tiles_ptr(&self) -> *const u16 { self.tiles.as_ptr() }
    pub fn tiles_len(&self) -> usize { self.tiles.len() }
    pub fn plants_ptr(&self) -> *const f32 { self.stand.as_ptr() }
    pub fn plants_len(&self) -> usize { self.stand.len() }

    /// The plants that stand round the camera, each kind's near ones and far ones.
    ///   cam: camera x, y, z (world), the ground's height under it, the blades' reach, the near models' reach (m), the
    ///   plants' reach (m)
    ///   vp: the view-projection to cull with (padded), column-major
    ///   kinds: per kind its plants a m² on average, its patches' size (m; 0 or under: placed evenly, out to minus it if
    ///   under), its tallest (m), a share of the cell it fills
    ///   cap: the most plants a kind and model; counts: per kind and model how many
    /// The plants themselves (x, z from the camera's 4 m cell corner, two seeds), a kind's near ones, its far ones, the
    /// next kind's: plants_ptr, plants_len.
    ///
    /// Where a plant stands is the world's, not the view's: each kind's are placed once, a little past the reach, and
    /// again when the camera has gone that far; a frame asks them only their distance and the view.
    pub fn plants(&mut self, cam: &[f32], vp: &[f32], kinds: &[f32], cap: u32, counts: &mut [u32]) {
        let (cx, cz, gy, reach, near_r) = (cam[0], cam[2], cam[3], cam[6], cam[5]);
        let pl = planes(vp);
        let (ox, oz) = ((cx / 4.0).floor() * 4.0, (cz / 4.0).floor() * 4.0);
        let nk = kinds.len() / 4;
        let cap = cap as usize * 4;
        let mut stood = std::mem::take(&mut self.stood);
        stood.resize_with(nk, Stood::default);
        let (mut near, mut far) = (std::mem::take(&mut self.stand), std::mem::take(&mut self.far));
        near.clear();
        for (k, st) in stood.iter_mut().enumerate() {
            let kind = [kinds[k * 4], kinds[k * 4 + 1], kinds[k * 4 + 2], kinds[k * 4 + 3]];
            let (dens, tall, fill) = (kind[0], kind[2], kind[3]);
            // (a kind placed evenly may stand nearer than the plants' reach: its size, negative, says how near; Mission
            // grass's heads, carried further off by the blades' own)
            // (that size is minus its reach and the least share of the varieties before Mission grass any patch has:
            // -(15 + 0.4); only cells of the blades' varieties at or over it hold one)
            let reach = if kind[1] < 0.0 { (-kind[1]).floor().min(reach) } else { reach };
            let from = near.len();
            far.clear();
            if dens > 0.0 {
                // a cell holds a plant about `fill` of the time where the kind's patches are thickest (3 times its average;
                // a kind with no patches of its own, size 0, as thick everywhere: Mission grass's heads, which the blades'
                // varieties place)
                let c = (fill / (dens * if kind[1] > 0.0 { 3.0 } else { 1.0 })).sqrt().clamp(0.75, 16.0);
                let cells = |r: f32| [((cx - r) / c).floor() as i32, ((cx + r) / c).floor() as i32, ((cz - r) / c).floor() as i32, ((cz + r) / c).floor() as i32];
                let (a, b) = (cells(reach), st.cells);
                if st.kind != kind || st.version != self.version || a[0] < b[0] || a[1] > b[1] || a[2] < b[2] || a[3] > b[3] {
                    (st.kind, st.version, st.cells) = (kind, self.version, cells(reach + STOOD_OUT));
                    self.place(k, c, st);
                }
                let r = tall * 0.7 + 0.2;
                // (Mission grass's heads by the straight line from the eye, as the shader fades them: none from high up)
                let up = if kind[1] < 0.0 { (cam[1] - gy) * (cam[1] - gy) } else { 0.0 };
                for &[x, z, s1, s2] in &st.list {
                    let d = ((x - cx) * (x - cx) + (z - cz) * (z - cz)).sqrt();
                    if d >= reach || up > 0.0 && d * d + up >= reach * reach { continue; }
                    if !box_in(&pl, [x - r, gy - 2.0 - 0.2 * d, z - r], [x + r, gy + 2.0 + 0.2 * d + tall, z + r]) { continue; }
                    let (l, n) = if d >= near_r { let n = far.len(); (&mut far, n) } else { let n = near.len() - from; (&mut near, n) };
                    if n < cap { l.extend_from_slice(&[x - ox, z - oz, s1, s2]); }
                }
            }
            counts[k * 2] = ((near.len() - from) / 4) as u32;
            counts[k * 2 + 1] = (far.len() / 4) as u32;
            near.extend_from_slice(&far);
        }
        (self.stood, self.stand, self.far) = (stood, near, far);
    }

    /// a kind's plants in its cells of `c` m: one a cell at most, by the dice, the kind's patches and the grass under it
    fn place(&self, k: usize, c: f32, st: &mut Stood) {
        let ([dens, patch, ..], kf, [i0, i1, j0, j1]) = (st.kind, k as f32, st.cells);
        let even = patch <= 0.0;
        let most = (dens * if even { 1.0 } else { 3.0 } * c * c).min(1.0);
        st.list.clear();
        for j in j0..=j1 {
            for i in i0..=i1 {
                let (fi, fj) = (i as f32 + kf * 17.31, j as f32 + kf * 5.17);
                let h1 = hash2(fi, fj);
                if h1 >= most { continue; }
                let x = (i as f32 + 0.15 + 0.7 * hash2(fi + 3.1, fj + 3.1)) * c;
                let z = (j as f32 + 0.15 + 0.7 * hash2(fi + 7.9, fj + 7.9)) * c;
                // its kind's patches: where a slow noise is high, thicker towards their middles
                if !even {
                    let (mx, my) = (x, -z);
                    let pn = noise(mx / patch + kf * 13.7, my / patch + kf * 13.7) * 0.7 + noise(mx / (patch * 0.37) + kf * 3.3, my / (patch * 0.37) + kf * 3.3) * 0.3;
                    if h1 >= most * smooth(0.5, 0.75, pn) { continue; }
                }
                if !self.grass_in(x - 0.5, z - 0.5, x + 0.5, z + 0.5) { continue; }
                let mut s2 = hash2(fi + 19.7, fj + 19.7);
                if patch < 0.0 {
                    // Mission grass's heads: only in the blades' Mission grass cells (the least any patch makes them), the
                    // cell's dice carried in the second seed's whole part for the shader to set against its patch's share
                    // (grassPlants.ts): worked out once here, not at every vertex of every head every frame
                    let ku = make::variety(x, -z);
                    if ku < (-patch).fract() { continue; }
                    s2 += (ku * 1023.0).floor();
                }
                st.list.push([x, z, hash2(fi + 11.3, fj + 11.3), s2]);
            }
        }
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
    fn widening_is_the_eight_neighbours() {
        for (w, h) in [(7, 9), (64, 5), (65, 70), (200, 3), (1, 130)] {
            let mut raw = vec![0u64; ((w * h) as usize).div_ceil(64)];
            for k in 0..w * h { if hash2(k as f32, w as f32) > 0.93 { raw[k as usize >> 6] |= 1 << (k & 63); } }
            let bit = |a: &[u64], i: i32, j: i32| i >= 0 && j >= 0 && i < w && j < h && a[(j * w + i) as usize >> 6] >> ((j * w + i) & 63) & 1 == 1;
            let out = widen(&raw, w, h);
            for j in 0..h { for i in 0..w { assert_eq!(bit(&out, i, j), (-1..=1).any(|a| (-1..=1).any(|b| bit(&raw, i + a, j + b))), "{w} x {h} at {i}, {j}"); } }
        }
    }

    #[test]
    fn a_field_on_bare_earth_is_grass() {
        let mut g = Grass::new();
        // (all earth: no class grows grass)
        g.set_classes(&vec![1u8; 100 * 100], 100, 100, -500.0, 500.0, 0b100, 0b100);
        assert_eq!(g.grass_at(0.0, 0.0, 8.0, 8.0), 0);
        g.set_fields(&[-20.0, -20.0, 20.0, -20.0, 20.0, 20.0, -20.0, 20.0], &[0, 4], &[2]);
        assert_eq!(g.grass_at(0.0, 0.0, 8.0, 8.0), 2);
        assert_eq!(g.grass_at(40.0, 40.0, 48.0, 48.0), 0);
        g.set_fields(&[-20.0, -20.0, 20.0, -20.0, 20.0, 20.0, -20.0, 20.0], &[0, 4], &[1]);
        assert_eq!(g.grass_at(0.0, 0.0, 8.0, 8.0), 1);
        g.set_fields(&[], &[0], &[]);
        assert_eq!(g.grass_at(0.0, 0.0, 8.0, 8.0), 0);
    }

    #[test]
    fn mown_tiles_are_those_on_a_mown_patch() {
        let mut g = Grass::new();
        // an L: 100 m a side, its north-east quarter out
        g.set_mown(&[0.0, 0.0, 100.0, 0.0, 100.0, 50.0, 50.0, 50.0, 50.0, 100.0, 0.0, 100.0], &[0, 6]);
        assert!(g.mown_in(20.0, 20.0, 20.5, 20.5));
        assert!(g.mown_in(100.5, 10.0, 101.0, 10.5));
        assert!(!g.mown_in(80.0, 80.0, 80.5, 80.5));
        assert!(!g.mown_in(-10.0, 20.0, -9.5, 20.5));
        // (a tile larger than the patch)
        g.set_mown(&[4.0, 4.0, 5.0, 4.0, 5.0, 5.0], &[0, 3]);
        assert!(g.mown_in(0.0, 0.0, 16.0, 16.0));
        g.set_mown(&[], &[0]);
        assert!(!g.mown_in(0.0, 0.0, 16.0, 16.0));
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
        g.add_mesh(7, &pos, &[], &[11, 11, 11], &[], &id);
        g.cw = 0;
        // (no classes: everything counts; with an empty class raster only the mesh's cells do)
        g.set_classes(&[0u8; 4], 2, 2, -1000.0, 1000.0, 1 << 2 | 1 << 4, 1 << 2);
        assert!(g.grass_in(101.0, 101.0, 102.0, 102.0));
        assert!(!g.grass_in(140.0, 140.0, 141.0, 141.0));
        g.remove_mesh(7);
        assert!(!g.grass_in(101.0, 101.0, 102.0, 102.0));
    }
}
