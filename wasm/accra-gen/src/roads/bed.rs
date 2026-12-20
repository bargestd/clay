//! Which of the terrain's cells a chunk's surfaces touch, so the ground is laid flat under them (src/gen/roads.ts bedOf).
use accra_ground::terrain::{BED_N, MESH_STEP};
use super::poly::{hi, lo};

const N: usize = BED_N as usize;
const W: usize = N + 1;

/// Mark the corners of the mesh cells a ring touches (the cells its edges pass through and those whose centre is inside
/// it) in a chunk's mask: BED_N + 1 corners a side, row 0 the north edge, (x0, y1) the chunk's north-west corner.
pub fn mark(mask: &mut [u8], r: &[f64], x0: f64, y1: f64, uv: &mut Vec<[f64; 2]>, xs: &mut Vec<f64>) {
    let n = r.len() / 2;
    let top = N as f64;
    let mut cell = |cu: f64, cv: f64| {
        if cu < 0.0 || cv < 0.0 || cu >= top || cv >= top { return; }
        let k = cv as usize * W + cu as usize;
        mask[k] = 1;
        mask[k + 1] = 1;
        mask[k + W] = 1;
        mask[k + W + 1] = 1;
    };
    let mut b = super::poly::NO_BOX;
    uv.clear();
    for p in r.chunks_exact(2) {
        let q = [(p[0] - x0) / MESH_STEP, (y1 - p[1]) / MESH_STEP];
        b = [lo(b[0], q[0]), lo(b[1], q[1]), hi(b[2], q[0]), hi(b[3], q[1])];
        uv.push(q);
    }
    if b[2] < 0.0 || b[3] < 0.0 || b[0] > top || b[1] > top { return; }
    // the cells each edge passes through (a grid walk: the next line it crosses, east-west or north-south)
    for a in 0..n {
        let ([au, av], [bu, bv]) = (uv[a], uv[(a + 1) % n]);
        if hi(au, bu) < 0.0 || hi(av, bv) < 0.0 || lo(au, bu) > top || lo(av, bv) > top { continue; }
        let (mut cu, mut cv, eu, ev, du, dv) = (au.floor(), av.floor(), bu.floor(), bv.floor(), bu - au, bv - av);
        let sign = |d: f64| if d > 0.0 { 1.0 } else if d < 0.0 { -1.0 } else { 0.0 };
        let (su, sv) = (sign(du), sign(dv));
        let tdu = if su != 0.0 { (1.0 / du).abs() } else { f64::INFINITY };
        let tdv = if sv != 0.0 { (1.0 / dv).abs() } else { f64::INFINITY };
        let first = |s: f64, c: f64, v: f64, t: f64| if s > 0.0 { (c + 1.0 - v) * t } else if s < 0.0 { (v - c) * t } else { f64::INFINITY };
        let (mut tu, mut tv) = (first(su, cu, au, tdu), first(sv, cv, av, tdv));
        cell(cu, cv);
        let mut guard = (eu - cu).abs() + (ev - cv).abs() + 2.0;
        while (cu != eu || cv != ev) && guard > 0.0 {
            if tu < tv { cu += su; tu += tdu; } else { cv += sv; tv += tdv; }
            cell(cu, cv);
            guard -= 1.0;
        }
    }
    // the cells whose centre is inside (even-odd along the row of centres)
    let mut cv = hi(0.0, b[1].floor());
    let last = lo(top - 1.0, b[3].floor());
    while cv <= last {
        let yc = cv + 0.5;
        xs.clear();
        for a in 0..n {
            let ([ua, va], [ub, vb]) = (uv[a], uv[(a + 1) % n]);
            if (va <= yc) != (vb <= yc) { xs.push(ua + ((yc - va) * (ub - ua)) / (vb - va)); }
        }
        accra_ground::small::sort_f64(xs);
        for s in xs.chunks_exact(2) {
            let mut cu = hi(0.0, (s[0] - 0.5).ceil());
            let c1 = lo(top - 1.0, (s[1] - 0.5).floor());
            while cu <= c1 { cell(cu, cv); cu += 1.0; }
        }
        cv += 1.0;
    }
}
pub const CORNERS: usize = W * W;
