//! The turf map (20 Dec 2026, Kobina: "an option for sharp edges"): the grass patches round the camera as the ground, the
//! roads and the blades read them (src/render/turfMap.ts): for each texel how far the nearest outline that shows is and on
//! which side, how sharp that outline is there, and which patches lie either side of it. Made here in the grass worker
//! when the camera has moved on or a patch changed, never a frame's work; its cost is the outlines' length in the window.
//!
//! Patches lie in their order, a later one over an earlier. Where a texel lies in patch A, the outline that counts is A's
//! own or that of any patch over it, whichever is nearer: so both sides of an outline name the same two patches, and an
//! outline covered by a later patch counts for nothing.
use wasm_bindgen::prelude::*;

#[derive(Default)]
struct Ring { slot: u8, p: Vec<[f32; 2]>, sharp: Vec<f32>, lo: [f32; 2], hi: [f32; 2] }

#[wasm_bindgen]
#[derive(Default)]
pub struct TurfMap { rings: Vec<Ring>, best: Vec<f32>, id: Vec<u8>, under: Vec<u8> }

#[wasm_bindgen]
impl TurfMap {
    #[wasm_bindgen(constructor)]
    pub fn new() -> TurfMap { TurfMap::default() }

    /// the patches: their outlines one after another (x, z: world m), where each begins (and the end), each node's
    /// sharpness (0 natural .. 1 sharp), each patch's slot (1 ..)
    pub fn set(&mut self, pts: &[f32], start: &[u32], sharp: &[f32], slots: &[u8]) {
        self.rings.clear();
        for (k, &slot) in slots.iter().enumerate() {
            let (a, b) = (start[k] as usize, start[k + 1] as usize);
            if b < a + 3 { continue; }
            let p: Vec<[f32; 2]> = (a..b).map(|i| [pts[i * 2], pts[i * 2 + 1]]).collect();
            let (mut lo, mut hi) = ([f32::MAX; 2], [f32::MIN; 2]);
            for q in &p { for c in 0..2 { lo[c] = lo[c].min(q[c]); hi[c] = hi[c].max(q[c]); } }
            self.rings.push(Ring { slot, p, sharp: sharp[a..b].to_vec(), lo, hi });
        }
    }

    /// A window of `n` x `n` texels of `s` m from its west and north corner (x0, z0), `band` m either side of an outline.
    /// A row is `n` texels of two bytes, then `n` more: the distance (128 at the outline, more inside; `band` m at 1 and
    /// 255) and the sharpness; then the patch whose outline it is (0: none near and no patch here) and the patch on its
    /// other side (0: the ground's own). Two blocks side by side in a two-byte texture.
    pub fn draw(&mut self, x0: f32, z0: f32, s: f32, n: u32, band: f32) -> Vec<u8> {
        let n = n as usize;
        let (nn, size) = (n * n, n as f32 * s);
        self.id.clear(); self.id.resize(nn, 0);
        self.under.clear(); self.under.resize(nn, 0);
        self.best.clear(); self.best.resize(nn, band);
        let near: Vec<&Ring> = self.rings.iter().filter(|r| r.hi[0] > x0 - band && r.lo[0] < x0 + size + band && r.hi[1] > z0 - band && r.lo[1] < z0 + size + band).collect();
        let mut out = vec![0u8; nn * 4];
        if near.is_empty() { return out; }
        // which patch each texel is in, and the one under it
        let mut xs: Vec<f32> = Vec::new();
        for r in &near {
            let j0 = (((r.lo[1] - z0) / s).floor().max(0.0) as usize).min(n);
            let j1 = (((r.hi[1] - z0) / s).ceil().max(0.0) as usize).min(n);
            for j in j0..j1 {
                let z = z0 + (j as f32 + 0.5) * s;
                xs.clear();
                let mut b = r.p[r.p.len() - 1];
                for &a in &r.p {
                    if (a[1] > z) != (b[1] > z) { xs.push(a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
                    b = a;
                }
                xs.sort_unstable_by(|p, q| p.total_cmp(q));
                for c in xs.chunks_exact(2) {
                    let i0 = ((c[0] - x0) / s - 0.5).ceil().clamp(0.0, n as f32) as usize;
                    let i1 = (((c[1] - x0) / s - 0.5).floor() + 1.0).clamp(0.0, n as f32) as usize;
                    for k in j * n + i0..j * n + i1.max(i0) { self.under[k] = self.id[k]; self.id[k] = r.slot; }
                }
            }
        }
        for j in 0..n { for i in 0..n {
            let (k, o) = (j * n + i, (j * n * 2 + i) * 2);
            if self.id[k] > 0 { out[o] = 255; out[o + n * 2] = self.id[k]; out[o + n * 2 + 1] = self.under[k]; }
        } }
        // the nearest outline that shows
        let enc = 127.0 / band;
        for r in &near {
            let m = r.p.len();
            for e in 0..m {
                let (a, b, sa, sb) = (r.p[e], r.p[(e + 1) % m], r.sharp[e], r.sharp[(e + 1) % m]);
                let (dx, dz) = (b[0] - a[0], b[1] - a[1]);
                let l2 = (dx * dx + dz * dz).max(1e-9);
                let i0 = ((a[0].min(b[0]) - band - x0) / s).floor().clamp(0.0, n as f32) as usize;
                let i1 = ((a[0].max(b[0]) + band - x0) / s).ceil().clamp(0.0, n as f32) as usize;
                let j0 = ((a[1].min(b[1]) - band - z0) / s).floor().clamp(0.0, n as f32) as usize;
                let j1 = ((a[1].max(b[1]) + band - z0) / s).ceil().clamp(0.0, n as f32) as usize;
                for j in j0..j1 {
                    let pz = z0 + (j as f32 + 0.5) * s - a[1];
                    // (the part of the row within the band of the edge's line: a long slanting edge's box is mostly empty)
                    let (mut k0, mut k1) = (i0, i1);
                    if dz.abs() > 1e-6 {
                        let (mid, w) = (a[0] + dx * pz / dz, band * l2.sqrt() / dz.abs());
                        k0 = k0.max(((mid - w - x0) / s).floor().clamp(0.0, n as f32) as usize);
                        k1 = k1.min(((mid + w - x0) / s).ceil().clamp(0.0, n as f32) as usize);
                    }
                    for i in k0..k1 {
                        let k = j * n + i;
                        let here = self.id[k];
                        if here > r.slot { continue; }
                        let px = x0 + (i as f32 + 0.5) * s - a[0];
                        let t = ((px * dx + pz * dz) / l2).clamp(0.0, 1.0);
                        let (qx, qz) = (px - dx * t, pz - dz * t);
                        let d = (qx * qx + qz * qz).sqrt();
                        if d >= self.best[k] { continue; }
                        self.best[k] = d;
                        let inside = here == r.slot;
                        let o = (j * n * 2 + i) * 2;
                        out[o] = (128.0 + if inside { d } else { -d } * enc + 0.5) as u8;
                        // (an edge between two sharp nodes is sharp; from a sharp one to a natural one it passes over)
                        out[o + 1] = ((sa + (sb - sa) * t) * 255.0 + 0.5) as u8;
                        out[o + n * 2] = r.slot;
                        out[o + n * 2 + 1] = if inside { self.under[k] } else { here };
                    }
                }
            }
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn map() -> TurfMap {
        let mut m = TurfMap::new();
        // a 40 m lawn with a 10 m pitch inside it
        m.set(&[0., 0., 40., 0., 40., 40., 0., 40., 10., 10., 20., 10., 20., 20., 10., 20.], &[0, 4, 8], &[1., 1., 0., 0., 1., 1., 1., 1.], &[1, 2]);
        m
    }
    fn at(o: &[u8], x: f32, z: f32) -> [u8; 4] { let k = ((z + 8.0) as usize * 128 + (x + 8.0) as usize) * 2; [o[k], o[k + 1], o[k + 128], o[k + 129]] }
    #[test]
    fn both_sides_of_an_outline_name_the_same_patches() {
        let o = map().draw(-8.0, -8.0, 1.0, 64, 4.0);
        let (a, b) = (at(&o, 10.5, 15.5), at(&o, 9.5, 15.5));
        assert!(a[0] > 128 && b[0] < 128);
        assert_eq!((a[2], a[3]), (2, 1));
        assert_eq!((b[2], b[3]), (2, 1));
        // outside the lawn, beside it
        let c = at(&o, -0.5, 5.5);
        assert!(c[0] < 128 && c[2] == 1 && c[3] == 0);
        // deep in it, and far from everything
        assert_eq!(at(&o, 30.5, 30.5), [255, 0, 1, 0]);
        assert_eq!(at(&o, -7.5, -7.5)[2], 0);
    }
    #[test]
    fn sharpness_follows_the_nodes() {
        let o = map().draw(-8.0, -8.0, 1.0, 64, 4.0);
        assert_eq!(at(&o, 5.5, 0.5)[1], 255);
        assert_eq!(at(&o, 25.5, 39.5)[1], 0);
        let mid = at(&o, 39.5, 20.5)[1];
        assert!(mid > 100 && mid < 150);
    }
}
