//! A made garment's folds (detail.ts `foldRings`, `bendOf` and `setFolds`, ported bit for bit): each fold region's three
//! rings, the render vertices whose UVs fall in the ring's boxes, found once a detail; then at each pose the region's
//! bend at its middle ring (the turn of the rings' centroids) against the fitted rest's, eased into the region's blend
//! from FOLD_REST at rest to 1 by FOLD_FULL; a hem's always FOLD_HEM. The arithmetic is JavaScript's: f64 sums of the
//! Float32Array's values in the TypeScript's order, V8's Math.hypot, the page's own Math.acos, Math.min and Math.max's
//! NaN. The rest's bends are kept (the TypeScript works them out again at every pose, from the same numbers).
use crate::jsmath;

/// detail.ts DETAIL_REGIONS: the regions a garment's blends are kept for
pub const REGIONS: usize = 9;
const FOLD_REST: f64 = 0.1;
const FOLD_HEM: f64 = 0.6;

/// a typed array's read: past its end, undefined (NaN to the maths)
#[inline(always)]
fn at(a: &[f32], i: usize) -> f64 {
    match a.get(i) {
        Some(&x) => x as f64,
        None => f64::NAN,
    }
}

/// a garment's fold regions: each region's rings as runs of `vertex` (`ring_at[r]..ring_at[r + 1]`), `first[k]` its
/// first ring and `rings[k]` how many, `hem[k]` its kind a hem's
#[derive(Default)]
pub struct Folds {
    pub vertex: Vec<u32>,
    pub ring_at: Vec<u32>,
    pub first: Vec<u32>,
    pub rings: Vec<u32>,
    pub hem: Vec<bool>,
    /// each region's bend on the fitted rest (None: bendOf's null), the regions below REGIONS
    pub rest: Vec<Option<f64>>,
}

impl Folds {
    /// detail.ts foldRings: `layout` is the regions' count, then for each region its hem flag (1 a hem) and its rings'
    /// count, then each ring's boxes' count; `boxes` 4 numbers a box (u0, v0, u1, v1) in that order
    pub fn rings(uv: &[f32], layout: &[u32], boxes: &[f64]) -> Folds {
        let mut f = Folds::default();
        let mut li = 0usize;
        let mut bi = 0usize;
        let mut next = || {
            let x = layout.get(li).copied().unwrap_or(0);
            li += 1;
            x
        };
        let regions = next() as usize;
        // (`v < g.uvs.length / 2`: a last odd UV's vertex too, its v undefined)
        let nv = (uv.len() + 1) / 2;
        f.ring_at.push(0);
        for _ in 0..regions {
            let hem = next() == 1;
            let rings = next() as usize;
            f.hem.push(hem);
            f.first.push((f.ring_at.len() - 1) as u32);
            f.rings.push(rings as u32);
            for _ in 0..rings {
                let nb = next() as usize;
                let b = &boxes[bi.min(boxes.len())..(bi + 4 * nb).min(boxes.len())];
                bi += 4 * nb;
                for v in 0..nv {
                    let (u, w) = (at(uv, 2 * v), at(uv, 2 * v + 1));
                    // (boxes.some: the first that holds it)
                    let mut k = 0;
                    while k + 4 <= b.len() {
                        if u >= b[k] && u <= b[k + 2] && w >= b[k + 1] && w <= b[k + 3] {
                            f.vertex.push(v as u32);
                            break;
                        }
                        k += 4;
                    }
                }
                f.ring_at.push(f.vertex.len() as u32);
            }
        }
        f
    }

    /// the regions setFolds writes (DETAIL_REGIONS at most)
    #[inline]
    pub fn count(&self) -> usize {
        self.hem.len().min(REGIONS)
    }

    /// detail.ts bendOf for region `k` on `pos`: the turn of its rings' centroids at the middle one (radians), or null
    pub fn bend(&self, k: usize, pos: &[f32]) -> Option<f64> {
        if self.rings[k] != 3 {
            return None;
        }
        let r0 = self.first[k] as usize;
        let mut c = [[0.0f64; 3]; 3];
        for (i, ci) in c.iter_mut().enumerate() {
            let (s, e) = (self.ring_at[r0 + i] as usize, self.ring_at[r0 + i + 1] as usize);
            if s == e {
                return None;
            }
            let (mut x, mut y, mut z) = (0.0f64, 0.0f64, 0.0f64);
            for &v in &self.vertex[s..e] {
                let v = v as usize;
                x += at(pos, 3 * v);
                y += at(pos, 3 * v + 1);
                z += at(pos, 3 * v + 2);
            }
            let n = (e - s) as f64;
            *ci = [x / n, y / n, z / n];
        }
        let a = [c[1][0] - c[0][0], c[1][1] - c[0][1], c[1][2] - c[0][2]];
        let b = [c[2][0] - c[1][0], c[2][1] - c[1][1], c[2][2] - c[1][2]];
        let la = jsmath::hypot3(a[0], a[1], a[2]);
        let lb = jsmath::hypot3(b[0], b[1], b[2]);
        if la < 1e-6 || lb < 1e-6 {
            return None;
        }
        Some(jsmath::acos(jsmath::max(-1.0, jsmath::min(1.0, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb)))))
    }

    /// the rest's bends kept (setFolds' `bendOf(rings[k], g.positions)`), for the regions it is asked of
    pub fn set_rest(&mut self, rest: &[f32]) {
        let n = self.count();
        self.rest.clear();
        for k in 0..n {
            let b = if self.hem[k] || self.rings[k] == 0 { None } else { self.bend(k, rest) };
            self.rest.push(b);
        }
    }

    /// detail.ts setFolds: each region's blend on `posed` (`at_rest`: the posed is the rest itself) into `out`
    pub fn blends(&self, posed: &[f32], at_rest: bool, out: &mut [f64]) {
        let full = (70.0 * jsmath::PI) / 180.0;
        for k in 0..self.count() {
            if self.hem[k] || self.rings[k] == 0 {
                out[k] = FOLD_HEM;
                continue;
            }
            let rest = self.rest.get(k).copied().flatten();
            let now = if at_rest { rest } else { self.bend(k, posed) };
            let t = match (now, rest) {
                (Some(n), Some(r)) => jsmath::min(1.0, jsmath::max(0.0, (n - r) / full)),
                _ => 0.0,
            };
            out[k] = FOLD_REST + (1.0 - FOLD_REST) * t * t * (3.0 - 2.0 * t);
        }
    }
}
