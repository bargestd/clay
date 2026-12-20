//! Lines along the roads (src/gen/roads.ts walk, at, polyLength), and the project's hash (src/core/hash.ts).
use crate::walls::{hyp, jround};
use accra_ground::drape::On;

/// a place along a line as it is walked: where, the unit left normal (mitred at its corners), how far along, the ground
#[derive(Clone, Copy)]
pub struct Step { pub x: f64, pub y: f64, pub nx: f64, pub ny: f64, pub along: f64, pub h: f64 }

/// walk a line, visiting its corners and every point where it must bend to stay on the ground as drawn
pub fn walk(on: &On, p: &[f64], along0: f64, ts: &mut Vec<f64>, mut f: impl FnMut(Step)) {
    let n = p.len() / 2;
    let mut along = along0;
    for k in 0..n {
        let (x, y) = (p[2 * k], p[2 * k + 1]);
        let (px, py) = if k > 0 { (p[2 * k - 2], p[2 * k - 1]) } else { (x, y) };
        let (qx, qy) = if k + 1 < n { (p[2 * k + 2], p[2 * k + 3]) } else { (x, y) };
        let (mut tx1, mut ty1, mut tx2, mut ty2) = (x - px, y - py, qx - x, qy - y);
        let (l1, l2) = (hyp(tx1, ty1), hyp(tx2, ty2));
        if l1 > 0.0 { tx1 /= l1; ty1 /= l1; }
        if l2 > 0.0 { tx2 /= l2; ty2 /= l2; }
        if k > 0 && l1 == 0.0 { continue; }
        if k > 0 {
            ts.clear();
            on.line(px, py, x, y, ts);
            for &t in ts.iter() {
                let (ix, iy) = (px + (x - px) * t, py + (y - py) * t);
                f(Step { x: ix, y: iy, nx: -ty1, ny: tx1, along: along + l1 * t, h: on.h(ix, iy) });
            }
            along += l1;
        }
        let (mut tx, mut ty) = if k == 0 { (tx2, ty2) } else if k == n - 1 || l2 == 0.0 { (tx1, ty1) } else { (tx1 + tx2, ty1 + ty2) };
        let tl = hyp(tx, ty);
        if tl < 1e-9 { tx = tx1; ty = ty1; } else { tx /= tl; ty /= tl; }
        let (mut nx, mut ny) = (-ty, tx);
        if k > 0 && k < n - 1 && l2 > 0.0 {
            let c = super::poly::hi(0.5, nx * -ty1 + ny * tx1);
            nx /= c;
            ny /= c;
        }
        f(Step { x, y, nx, ny, along, h: on.h(x, y) });
    }
}

pub fn length(p: &[f64]) -> f64 {
    let mut t = 0.0;
    for i in 1..p.len() / 2 { t += hyp(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]); }
    t
}

/// point and unit left normal at distance `d` along a line
pub fn at(p: &[f64], d: f64) -> Option<[f64; 4]> {
    let mut acc = 0.0;
    for i in 1..p.len() / 2 {
        let (x0, y0, x1, y1) = (p[2 * i - 2], p[2 * i - 1], p[2 * i], p[2 * i + 1]);
        let l = hyp(x1 - x0, y1 - y0);
        if acc + l >= d && l > 0.0 {
            let f = (d - acc) / l;
            return Some([x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, -(y1 - y0) / l, (x1 - x0) / l]);
        }
        acc += l;
    }
    None
}

pub fn hash32(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7feb_352d);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846c_a68b);
    x ^ (x >> 16)
}
pub fn rand01(seed: u32, salt: u32) -> f64 { hash32(seed ^ salt.wrapping_add(0x9e37_79b9).wrapping_mul(0x85eb_ca6b)) as f64 / 4294967296.0 }
/// a number as JavaScript's `>>> 0` takes it
#[inline]
pub fn u32_of(v: f64) -> u32 { v as i64 as u32 }
/// the hash of a place, its x and y times `k` rounded
pub fn hash_at(x: f64, y: f64, k: f64) -> u32 { hash32(u32_of(jround(x * k)).wrapping_mul(73856093) ^ u32_of(jround(y * k)).wrapping_mul(19349663)) }
/// the hash's input for the square of `w` m a point is in
pub fn square(x: f64, y: f64, w: f64) -> u32 { u32_of((x / w).floor()).wrapping_mul(73856093) ^ u32_of((y / w).floor()).wrapping_mul(19349663) }
