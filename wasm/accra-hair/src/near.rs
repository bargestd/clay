//! src/human/hair/place.ts nearAnchors, bit for bit: each card vertex's four nearest of the head's anchors (in his head
//! space; their render vertices) and their weights. f64 throughout as the TypeScript's numbers, the weights stored to
//! f32 (its Float32Array) and divided there by the f64 sum, as `w[v * 4 + k] /= sum` reads and writes them. The four
//! kept (`bd`, `bi`) are the TypeScript's: `bi` carries over from the vertex before (only a NaN distance leaves a slot
//! unfilled), and the comparisons are written as it writes them (a NaN compares false).
#[allow(unused_imports)]
use crate::skin::{at, hit};

pub struct Near {
    /// the head's anchors' places in his head space (PlaceCtx.anchorAt) as the TypeScript reads them (f64), by axis,
    /// and a vertex's distances to them; the anchors' base vertices (anchorIds), each base vertex's render vertex
    /// (renderOf), how many are the head's (anchorHead)
    ax: Vec<f64>,
    ay: Vec<f64>,
    az: Vec<f64>,
    d: Vec<f64>,
    ids: Vec<u32>,
    of: Vec<u32>,
    na: usize,
    pub at: Vec<u32>,
    pub w: Vec<f32>,
}

impl Near {
    pub fn new(anchor_at: &[f32], ids: &[u32], of: &[u32], anchor_head: u32) -> Near {
        let na = (anchor_head as usize).min(anchor_at.len() / 3);
        let axis = |k: usize| (0..na).map(|q| anchor_at[q * 3 + k] as f64).collect::<Vec<f64>>();
        Near { ax: axis(0), ay: axis(1), az: axis(2), d: vec![0.0; na], ids: ids.to_vec(), of: of.to_vec(), na: anchor_head as usize, at: Vec::new(), w: Vec::new() }
    }

    /// nearAnchors(c, pos): false where the TypeScript returns null (fewer than 4 of the head's anchors)
    pub fn near(&mut self, pos: &[f32]) -> bool {
        // (anchorHead counts some of the anchors (placeCtx), so the head's are all in anchorAt)
        let na = self.na.min(self.ax.len());
        if self.na < 4 {
            hit!(at::NEAR_NULL);
            return false;
        }
        let n = pos.len() / 3;
        self.at.clear();
        self.at.resize(n * 4, 0);
        self.w.clear();
        self.w.resize(n * 4, 0.0);
        let (at, w) = (&mut self.at, &mut self.w);
        // (each vertex's distances first, in one pass the compiler can vectorise: the same operations in the same
        // order as the TypeScript's, so the same bits; then the four kept, in the anchors' order)
        let (ax, ay, az, dd) = (&self.ax[..na], &self.ay[..na], &self.az[..na], &mut self.d[..na]);
        let mut bd: [f64; 4];
        let mut bi = [0usize; 4];
        for v in 0..n {
            bd = [f64::INFINITY; 4];
            let (x, y, z) = (pos[v * 3] as f64, pos[v * 3 + 1] as f64, pos[v * 3 + 2] as f64);
            for q in 0..na {
                let (dx, dy, dz) = (ax[q] - x, ay[q] - y, az[q] - z);
                dd[q] = dx * dx + dy * dy + dz * dz;
            }
            for q in 0..na {
                let d = dd[q];
                if d >= bd[3] {
                    hit!(at::NEAR_SKIP);
                    continue;
                }
                let mut k = 3;
                while k > 0 && bd[k - 1] > d {
                    hit!(at::NEAR_SHIFT);
                    bd[k] = bd[k - 1];
                    bi[k] = bi[k - 1];
                    k -= 1;
                }
                bd[k] = d;
                bi[k] = q;
            }
            let mut sum = 0.0f64;
            for k in 0..4 {
                let q = 1.0 / (bd[k] + 1e-4);
                w[v * 4 + k] = q as f32;
                sum += q;
                at[v * 4 + k] = self.of[self.ids[bi[k]] as usize];
            }
            for k in 0..4 {
                w[v * 4 + k] = (w[v * 4 + k] as f64 / sum) as f32;
            }
        }
        true
    }
}
