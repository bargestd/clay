//! The baker's finish in wasm SIMD (Adam at scale, plan item 4, 14 Dec 2026): `finish_with`'s normals, tangents and
//! hash, the same bits as the scalar in bake.rs, taken when `crate::simd::on()` (src/simd.rs says how a lane keeps the
//! scalar's order). A child of bake.rs, kept in a file of its own so the baker's own code is not touched: bake.rs only
//! asks here first.
//!
//! A 3-vector rides in lanes 0 to 2. The sums are kept one float longer than the scalar's, so a vertex's three are added
//! as four with the fourth -0.0, which leaves the neighbour's value as it was (x + -0.0 is x for every x).

use super::Baker;
use crate::hash32;
use crate::simd::v::*;

impl Baker {
    pub(super) fn finish_simd(&mut self, nacc: &mut Vec<f32>, sacc: &mut Vec<f32>, tacc: &mut Vec<f32>) -> u32 {
        let p = &self.morphed;
        let t = &self.topo;
        let (n3, r3) = (p.len(), 3 * t.vertices());
        nacc.clear();
        nacc.resize(n3 + 1, 0.0);
        sacc.clear();
        sacc.resize(r3 + 1, 0.0);
        tacc.clear();
        tacc.resize(r3 + 1, 0.0);
        for tri in t.tris.chunks_exact(3) {
            let (r0, r1, r2) = (tri[0] as usize, tri[1] as usize, tri[2] as usize);
            let (v0, v1, v2) = (t.src[r0] as usize, t.src[r1] as usize, t.src[r2] as usize);
            let (a, b, c) = (ld3(p, 3 * v0), ld3(p, 3 * v1), ld3(p, 3 * v2));
            let e1 = f32x4_sub(b, a);
            let e2 = f32x4_sub(c, a);
            let n = no3(cross(e1, e2));
            acc4(nacc, 3 * v0, n);
            acc4(nacc, 3 * v1, n);
            acc4(nacc, 3 * v2, n);
            let (u0, w0) = (t.uv[2 * r0], t.uv[2 * r0 + 1]);
            let (du1, dv1) = (t.uv[2 * r1] - u0, t.uv[2 * r1 + 1] - w0);
            let (du2, dv2) = (t.uv[2 * r2] - u0, t.uv[2 * r2 + 1] - w0);
            let det = du1 * dv2 - du2 * dv1;
            if det == 0.0 || !det.is_finite() {
                continue;
            }
            let r = f32x4_splat(1.0 / det);
            let s = no3(f32x4_mul(f32x4_sub(f32x4_mul(e1, f32x4_splat(dv2)), f32x4_mul(e2, f32x4_splat(dv1))), r));
            let tt = no3(f32x4_mul(f32x4_sub(f32x4_mul(e2, f32x4_splat(du1)), f32x4_mul(e1, f32x4_splat(du2))), r));
            for rv in [r0, r1, r2] {
                acc4(sacc, 3 * rv, s);
                acc4(tacc, 3 * rv, tt);
            }
        }
        let mut h: u32 = 0x9E37_79B9;
        let up = f32x4(0.0, 1.0, 0.0, 0.0);
        for (rv, &v) in t.src.iter().enumerate() {
            let v = v as usize;
            let pos = ld3(p, 3 * v);
            let mut n = ld4(nacc, 3 * v);
            let len = dot3(n, n).sqrt();
            n = if len > 0.0 { f32x4_div(n, f32x4_splat(len)) } else { up };
            let s = ld4(sacc, 3 * rv);
            let d = dot3(n, s);
            let mut tg = f32x4_sub(s, f32x4_mul(n, f32x4_splat(d)));
            let tl = dot3(tg, tg).sqrt();
            if tl > 1e-12 {
                tg = f32x4_div(tg, f32x4_splat(tl));
            } else {
                // no UV gradient here (a degenerate UV patch): any unit vector orthogonal to the normal, as the scalar
                let (n0, n1, n2) = (f32x4_extract_lane::<0>(n), f32x4_extract_lane::<1>(n), f32x4_extract_lane::<2>(n));
                let g = if n0.abs() < 0.9 { [1.0 - n0 * n0, -n0 * n1, -n0 * n2] } else { [-n1 * n0, 1.0 - n1 * n1, -n1 * n2] };
                let l = (g[0] * g[0] + g[1] * g[1] + g[2] * g[2]).sqrt();
                tg = f32x4(g[0] / l, g[1] / l, g[2] / l, 0.0);
            }
            let b = ld4(tacc, 3 * rv);
            let hand: f32 = if dot3(cross(n, tg), b) < 0.0 { -1.0 } else { 1.0 };
            st3(&mut self.position, 3 * rv, pos);
            st3(&mut self.normal, 3 * rv, n);
            st4(&mut self.tangent, 4 * rv, f32x4_replace_lane::<3>(tg, hand));
            h = hash32(h ^ u32x4_extract_lane::<0>(pos));
            h = hash32(h ^ u32x4_extract_lane::<1>(pos));
            h = hash32(h ^ u32x4_extract_lane::<2>(pos));
            h = hash32(h ^ u32x4_extract_lane::<0>(n));
            h = hash32(h ^ u32x4_extract_lane::<1>(n));
            h = hash32(h ^ u32x4_extract_lane::<2>(n));
            h = hash32(h ^ u32x4_extract_lane::<0>(tg));
            h = hash32(h ^ u32x4_extract_lane::<1>(tg));
            h = hash32(h ^ u32x4_extract_lane::<2>(tg));
            h = hash32(h ^ hand.to_bits());
        }
        h
    }
}
