//! The poser's skinning loops in wasm SIMD (Adam at scale, plan item 4, 14 Dec 2026): `lbs`, `dqs` and `street_lbs`,
//! each the same bits as its scalar twin in pose.rs, taken when `crate::simd::on()` (src/simd.rs says how a lane keeps
//! the scalar's order). A child of pose.rs, kept in a file of its own so the poser's own code is not touched: pose.rs
//! only asks here first.

use super::{add, app, matq, qconj, qmat, qmul, scale4, Poser, Quat};
use crate::rig::{Rig, INFLUENCES, STREET};
use crate::simd::v::*;
use core::arch::wasm32::v128;

thread_local! {
    /// the full bones' turns and shifts as columns for lbs_simd, reused pose after pose (one set a worker)
    static COLS: std::cell::RefCell<Vec<[v128; 4]>> = const { std::cell::RefCell::new(Vec::new()) };
}

impl Poser {
    /// lbs's blend: each bone's turn and shift as four columns, a vertex's sum in lanes 0 to 2
    pub(super) fn lbs_simd(&self, out: &mut [f32]) {
        COLS.with(|c| {
            let mut cols = c.borrow_mut();
            cols.clear();
            cols.extend(self.g.iter().zip(&self.t).map(|(g, t)| cols33(g, t)));
            let inf = &self.inf;
            for v in 0..inf.offsets.len() - 1 {
                let (x, y, z) = (f32x4_splat(out[3 * v]), f32x4_splat(out[3 * v + 1]), f32x4_splat(out[3 * v + 2]));
                let mut o = f32x4_splat(0.0);
                for k in inf.offsets[v] as usize..inf.offsets[v + 1] as usize {
                    o = f32x4_add(o, f32x4_mul(affine(&cols[inf.bone[k] as usize], x, y, z), f32x4_splat(inf.w[k])));
                }
                st3(out, 3 * v, o);
            }
        })
    }

    /// dqs's blend: a quaternion in the four lanes, the sign test and the sums lane by lane in the scalar's order; the
    /// turn applied as the scalar applies it
    pub(super) fn dqs_simd(&self, rest: &[f32], out: &mut [f32]) {
        let ld = |q: &Quat| f32x4(q[0], q[1], q[2], q[3]);
        let lanes = |q: v128| -> Quat {
            [f32x4_extract_lane::<0>(q), f32x4_extract_lane::<1>(q), f32x4_extract_lane::<2>(q), f32x4_extract_lane::<3>(q)]
        };
        let dq: Vec<(v128, v128)> = self
            .g
            .iter()
            .zip(&self.t)
            .map(|(g, t)| {
                let r = matq(g);
                (ld(&r), ld(&scale4(qmul([t[0], t[1], t[2], 0.0], r), 0.5)))
            })
            .collect();
        let inf = &self.inf;
        for v in 0..inf.offsets.len() - 1 {
            let (mut br, mut bd) = (f32x4_splat(0.0), f32x4_splat(0.0));
            let first = dq[inf.bone[inf.offsets[v] as usize] as usize].0;
            for k in inf.offsets[v] as usize..inf.offsets[v + 1] as usize {
                let (r, d) = dq[inf.bone[k] as usize];
                let w = inf.w[k];
                let w = f32x4_splat(if dot4(r, first) < 0.0 { -w } else { w });
                br = f32x4_add(br, f32x4_mul(w, r));
                bd = f32x4_add(bd, f32x4_mul(w, d));
            }
            let n = f32x4_splat(1.0 / dot4(br, br).sqrt());
            let (br, bd) = (lanes(f32x4_mul(br, n)), lanes(f32x4_mul(bd, n)));
            let x = [rest[3 * v], rest[3 * v + 1], rest[3 * v + 2]];
            let t = qmul(bd, qconj(br));
            let o = add(app(&qmat(br), x), [2.0 * t[0], 2.0 * t[1], 2.0 * t[2]]);
            out[3 * v..3 * v + 3].copy_from_slice(&o);
        }
    }

    /// street_lbs: the 18 matrices as columns, a vertex's sum in lanes 0 to 2
    pub(super) fn street_lbs_simd(rig: &Rig, rest: &[f32], m: &[f32], out: &mut [f32]) {
        let mut cols = [[f32x4_splat(0.0); 4]; STREET];
        for (b, c) in cols.iter_mut().enumerate() {
            *c = cols34(&m[12 * b..12 * b + 12]);
        }
        for v in 0..rest.len() / 3 {
            let (x, y, z) = (f32x4_splat(rest[3 * v]), f32x4_splat(rest[3 * v + 1]), f32x4_splat(rest[3 * v + 2]));
            let mut o = f32x4_splat(0.0);
            for k in 0..INFLUENCES {
                let w = rig.skin_w[v][k];
                if w == 0.0 {
                    continue;
                }
                let mut b = rig.skin_bone[v][k] as usize;
                while b >= STREET {
                    b = rig.street_parent[b] as usize; // fingers move with their hand
                }
                o = f32x4_add(o, f32x4_mul(affine(&cols[b], x, y, z), f32x4_splat(w)));
            }
            st3(out, 3 * v, o);
        }
    }
}
