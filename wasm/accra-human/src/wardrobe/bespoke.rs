//! Bespoke's push-out query in Rust (PROMPT P3.4: the Make section's remake, its hottest query moved here): the
//! maker's body grid (src/human/wardrobe/bespoke/body.ts, built there and handed over flat) and `deepest` for a batch
//! of points, one call a pass of the push-out (mesh.ts finish). The same answers as body.ts deepest() and nearest()
//! to the bit: the cells visited in the same order, each cell's vertices in theirs, ties to the first, every sum in
//! f64 in the same order as JavaScript's (no fused multiply-add).

use wasm_bindgen::prelude::*;

/// the rest drape's stretch passes a substep (drape.rs Drape::stretch_passes)
pub const REST_STRETCH_PASSES: u32 = 4;
/// the least reach a free vertex has from its made place in the rest drape (m)
pub const REST_MAX_MIN: f32 = 0.012;
/// body.ts CELL: the grid's cell, m
const CELL: f64 = 0.02;
/// the regions a zone's bit mask can name (BODY_REGIONS: 18)
const REGIONS: usize = 32;

#[wasm_bindgen]
pub struct BespokeGrid {
    pos: Vec<f32>,
    normal: Vec<f32>,
    region: Vec<u8>,
    start: Vec<i32>,
    items: Vec<i32>,
    lo: [f64; 3],
    dims: [i32; 3],
}

impl BespokeGrid {
    #[inline]
    fn cell_of(&self, p: [f64; 3]) -> [i32; 3] {
        [
            ((p[0] - self.lo[0]) / CELL).floor() as i32,
            ((p[1] - self.lo[1]) / CELL).floor() as i32,
            ((p[2] - self.lo[2]) / CELL).floor() as i32,
        ]
    }

    #[inline]
    fn allowed(mask: u32, r: u8) -> bool {
        mask == 0 || (mask >> r) & 1 == 1
    }

    /// p's height over the tangent plane at v (+ outside)
    #[inline]
    fn height(&self, p: [f64; 3], v: usize) -> f64 {
        let (q, n) = (&self.pos[3 * v..3 * v + 3], &self.normal[3 * v..3 * v + 3]);
        (p[0] - q[0] as f64) * n[0] as f64 + (p[1] - q[1] as f64) * n[1] as f64 + (p[2] - q[2] as f64) * n[2] as f64
    }

    /// body.ts nearest(): shells of cells outward, stopping once the nearest found is nearer than the shell's inner face
    fn nearest(&self, p: [f64; 3], reach: f64, mask: u32) -> Option<usize> {
        let c = self.cell_of(p);
        let (mut best, mut bd) = (usize::MAX, f64::INFINITY);
        let rr = (reach / CELL).ceil() as i32;
        for r in 0..=rr {
            if best != usize::MAX && bd < ((r - 1) as f64 * CELL) * ((r - 1) as f64 * CELL) {
                break;
            }
            for i in -r..=r {
                for j in -r..=r {
                    for k in -r..=r {
                        if i.abs().max(j.abs()).max(k.abs()) != r {
                            continue;
                        }
                        let (x, y, z) = (c[0] + i, c[1] + j, c[2] + k);
                        if x < 0 || y < 0 || z < 0 || x >= self.dims[0] || y >= self.dims[1] || z >= self.dims[2] {
                            continue;
                        }
                        let cell = ((x * self.dims[1] + y) * self.dims[2] + z) as usize;
                        for &v in &self.items[self.start[cell] as usize..self.start[cell + 1] as usize] {
                            let v = v as usize;
                            if !Self::allowed(mask, self.region[v]) {
                                continue;
                            }
                            let dx = self.pos[3 * v] as f64 - p[0];
                            let dy = self.pos[3 * v + 1] as f64 - p[1];
                            let dz = self.pos[3 * v + 2] as f64 - p[2];
                            let d = dx * dx + dy * dy + dz * dz;
                            if d < bd {
                                bd = d;
                                best = v;
                            }
                        }
                    }
                }
            }
        }
        if best == usize::MAX || bd > reach * reach {
            None
        } else {
            Some(best)
        }
    }

    /// body.ts deepest(): each region's nearest vertex within `near`, and of those the one p is deepest under
    fn deepest(&self, p: [f64; 3], mask: u32, reach: f64, near: f64, best_v: &mut [usize; REGIONS], best_d: &mut [f64; REGIONS], touched: &mut [u8; REGIONS]) -> Option<usize> {
        let n2 = near * near;
        let c = self.cell_of(p);
        let rr = (near / CELL).ceil() as i32;
        let mut nt = 0usize;
        for x in (c[0] - rr).max(0)..=(c[0] + rr).min(self.dims[0] - 1) {
            for y in (c[1] - rr).max(0)..=(c[1] + rr).min(self.dims[1] - 1) {
                let row = (x * self.dims[1] + y) * self.dims[2];
                for z in (c[2] - rr).max(0)..=(c[2] + rr).min(self.dims[2] - 1) {
                    let cell = (row + z) as usize;
                    for &v in &self.items[self.start[cell] as usize..self.start[cell + 1] as usize] {
                        let v = v as usize;
                        let r = self.region[v];
                        if !Self::allowed(mask, r) {
                            continue;
                        }
                        let dx = self.pos[3 * v] as f64 - p[0];
                        let dy = self.pos[3 * v + 1] as f64 - p[1];
                        let dz = self.pos[3 * v + 2] as f64 - p[2];
                        let d2 = dx * dx + dy * dy + dz * dz;
                        if d2 > n2 {
                            continue;
                        }
                        let r = r as usize;
                        if best_d[r] == f64::INFINITY {
                            touched[nt] = r as u8;
                            nt += 1;
                        }
                        if d2 < best_d[r] {
                            best_d[r] = d2;
                            best_v[r] = v;
                        }
                    }
                }
            }
        }
        if nt == 0 {
            return self.nearest(p, reach, mask);
        }
        let (mut ov, mut od) = (usize::MAX, f64::INFINITY);
        for &r in &touched[..nt] {
            let r = r as usize;
            let v = best_v[r];
            best_d[r] = f64::INFINITY;
            let d = self.height(p, v);
            if d < od {
                od = d;
                ov = v;
            }
        }
        Some(ov)
    }
}

#[wasm_bindgen]
impl BespokeGrid {
    /// the maker's body as body.ts holds it: positions, unit normals, each vertex's region, the flat grid (a cell's
    /// vertices are items[start[c] .. start[c + 1]]), its low corner and its size in cells
    #[wasm_bindgen(constructor)]
    pub fn new(pos: &[f32], normal: &[f32], region: &[u8], start: &[i32], items: &[i32], lo: &[f64], dims: &[i32]) -> Result<BespokeGrid, String> {
        let n = pos.len() / 3;
        if normal.len() != pos.len() || region.len() != n || items.len() != n || lo.len() != 3 || dims.len() != 3 {
            return Err("BespokeGrid: the arrays don't agree".into());
        }
        if region.iter().any(|&r| r as usize >= REGIONS) {
            return Err(format!("BespokeGrid: a region past {REGIONS}"));
        }
        let cells = dims[0] as usize * dims[1] as usize * dims[2] as usize;
        if start.len() != cells + 1 || start[cells] as usize != n {
            return Err("BespokeGrid: the grid's start doesn't match its size".into());
        }
        Ok(BespokeGrid {
            pos: pos.to_vec(),
            normal: normal.to_vec(),
            region: region.to_vec(),
            start: start.to_vec(),
            items: items.to_vec(),
            lo: [lo[0], lo[1], lo[2]],
            dims: [dims[0], dims[1], dims[2]],
        })
    }

    /// Bespoke's rest drape (ADR-0036): the made cloth (its outer surface: `rest` x y z a vertex, `tris` three a
    /// triangle) let fall under gravity onto this body for `frames` frames (drape.rs: stretch hard, bending `flat` of
    /// the way to lying flat, each free vertex tethered to its nearest `pinned` one and within its reach of its made
    /// place, by `height`, its height over the body), kept drape.rs CLEAR off the skin of its zone (`masks`, a vertex's
    /// regions as a bit mask, 0 every region): the draped positions. Nothing pinned: the cloth as made
    pub fn drape(&self, rest: &[f32], tris: &[u32], pinned: &[u8], height: &[f32], masks: &[u32], flat: f32, frames: u32) -> Result<Vec<f32>, String> {
        use super::drape::{Drape, REACH};
        use super::geom::laplacian::Adjacency;
        let n = rest.len() / 3;
        if rest.len() != 3 * n || tris.len() % 3 != 0 || pinned.len() != n || height.len() != n || masks.len() != n {
            return Err("BespokeGrid.drape: the arrays don't agree".into());
        }
        if tris.iter().any(|&t| t as usize >= n) {
            return Err("BespokeGrid.drape: a triangle past the vertices".into());
        }
        if !pinned.iter().any(|&p| p != 0) {
            return Ok(rest.to_vec());
        }
        let t3: Vec<[u32; 3]> = tris.chunks_exact(3).map(|t| [t[0], t[1], t[2]]).collect();
        let adj = Adjacency::of(n, &t3);
        let mut d = Drape::with_flat(rest, &t3, &adj, pinned.iter().map(|&p| p != 0).collect(), height, flat.clamp(0.0, 1.0));
        d.stretch_passes = REST_STRETCH_PASSES;
        d.tether_along(rest, &adj);
        // (it settles: no further from where it was made than its height over the body, and at least REST_MAX_MIN. At
        // the hang's reach, three times it, a loose leg's hem swung 6 cm in under the spread leg of the editor's pose)
        for (m, &h) in d.max.iter_mut().zip(height) {
            *m = h.max(REST_MAX_MIN);
        }
        // (the deepest skin vertex's tangent plane in the vertex's own zone: the push-out's own query, so the cloth ends
        // where the push-out keeps it)
        let scratch = std::cell::RefCell::new(([0usize; REGIONS], [f64::INFINITY; REGIONS], [0u8; REGIONS]));
        let near = |v: usize, q: [f32; 3]| -> Option<([f32; 3], [f32; 3])> {
            let p = [q[0] as f64, q[1] as f64, q[2] as f64];
            let mut c = scratch.borrow_mut();
            let (bv, bd, tc) = &mut *c;
            let u = self.deepest(p, masks[v], REACH as f64, 0.04, bv, bd, tc)?;
            let h = self.height(p, u) as f32;
            let nn = [self.normal[3 * u], self.normal[3 * u + 1], self.normal[3 * u + 2]];
            Some(([q[0] - nn[0] * h, q[1] - nn[1] * h, q[2] - nn[2] * h], nn))
        };
        let mut x = Vec::new();
        d.solve_frames(rest, near, frames.max(1), &mut x);
        Ok(x)
    }

    /// deepest() for each point (x y z a point), within its zone's bit mask (0: every region): out takes the height
    /// and the vertex's normal (4 a point), the height NaN where none was found
    pub fn deepest_all(&self, pts: &[f64], masks: &[u32], reach: f64, near: f64, out: &mut [f64]) {
        let n = pts.len() / 3;
        assert!(masks.len() == n && out.len() == 4 * n, "BespokeGrid.deepest_all: the arrays don't agree");
        let mut best_v = [0usize; REGIONS];
        let mut best_d = [f64::INFINITY; REGIONS];
        let mut touched = [0u8; REGIONS];
        for i in 0..n {
            let p = [pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]];
            let o = &mut out[4 * i..4 * i + 4];
            match self.deepest(p, masks[i], reach, near, &mut best_v, &mut best_d, &mut touched) {
                Some(v) => {
                    o[0] = self.height(p, v);
                    o[1] = self.normal[3 * v] as f64;
                    o[2] = self.normal[3 * v + 1] as f64;
                    o[3] = self.normal[3 * v + 2] as f64;
                }
                None => o[0] = f64::NAN,
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// a tiny body: two regions' vertices on a plane, normals up; the deepest under region 1 at a crease
    #[test]
    fn deepest_picks_the_region_p_is_deepest_under() {
        let pos: Vec<f32> = vec![0.0, 0.0, 0.0, 0.01, 0.0, 0.0, 0.0, 0.0, 0.01];
        let normal: Vec<f32> = vec![0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 1.0, 0.0, 0.0];
        let region = vec![0u8, 0, 1];
        let lo = [-0.02f64, -0.02, -0.02];
        let dims = [4i32, 3, 4];
        let cells = 48;
        let mut start = vec![0i32; cells + 1];
        let cell = |p: &[f32]| (((p[0] as f64 - lo[0]) / CELL).floor() as i32 * dims[1] + ((p[1] as f64 - lo[1]) / CELL).floor() as i32) * dims[2] + ((p[2] as f64 - lo[2]) / CELL).floor() as i32;
        let mut by: Vec<(i32, i32)> = (0..3).map(|v| (cell(&pos[3 * v..3 * v + 3]), v as i32)).collect();
        by.sort();
        for &(c, _) in &by {
            start[c as usize + 1] += 1;
        }
        for c in 0..cells {
            start[c + 1] += start[c];
        }
        let items: Vec<i32> = by.iter().map(|&(_, v)| v).collect();
        let g = BespokeGrid::new(&pos, &normal, &region, &start, &items, &lo, &dims).unwrap();
        let mut out = vec![0.0; 8];
        // (p 1 mm below the plane and 2 mm along +x of region 1's vertex, whose normal is +x: under region 0's skin)
        g.deepest_all(&[0.002, -0.001, 0.01, 0.5, 0.5, 0.5], &[0, 0], 0.1, 0.04, &mut out);
        assert!((out[0] - -0.001).abs() < 1e-9 && out[2] == 1.0, "{out:?}");
        assert!(out[4].is_nan());
    }
}
