//! A whole building's bounced light baked once, natively (examples/volume.rs): every lamp as it burns, summed, at points on one grid over it. For places
//! whose lamps stand still (src/mall): the room system reads it as one room, with no trace and no sum at run time.
use super::{off, placed::{self, DEF, EXT}, Rng, REC};
use crate::bvh::{dot, mad, sub, Scene};
use std::f32::consts::PI;
/// a lamp's bounce counts this far
const FAR: f32 = 14.0;

/// `bx` least and most corner of the points themselves; sixteen numbers a point (red, green, blue, the sky: a mean and a lean), lux and shares
#[allow(clippy::too_many_arguments)]
pub fn volume(s: &Scene, defs: &[f32], whole: usize, bx: [f32; 6], n: [usize; 3], paths: u32, bounces: usize, threads: usize) -> Vec<f32> {
    let lights = defs.len() / DEF; let direct = lights - whole / DEF;
    let (mut recs, mut exts, mut power) = (vec![0.0; lights * REC], vec![0.0; lights * EXT], vec![[0.0f32; 3]; lights]);
    let cells = |x: f32, z: f32| (((x - bx[0]) / FAR).floor() as i32 + 1, ((z - bx[2]) / FAR).floor() as i32 + 1);
    let (gx, gz) = { let c = cells(bx[3], bx[5]); (c.0 + 2, c.1 + 2) };
    let mut grid = vec![Vec::<usize>::new(); (gx * gz) as usize];
    for i in 0..lights {
        let mut d = [0.0; DEF];
        d.copy_from_slice(&defs[i * DEF..(i + 1) * DEF]);
        let (mut rec, mut e) = ([0.0; REC], [0.0; EXT]);
        placed::records(&d, &mut rec, &mut e);
        for c in 0..3 { power[i][c] = rec[8 + c] * d[DEF - 1] / placed::cd_per_lm(d[3] as u32, d[10], d[11]); }
        d[4] = 1.0; d[6] = 1.0; d[7] = 1.0; d[8] = 1.0; d[9] = 1000.0;
        placed::records(&d, &mut recs[i * REC..(i + 1) * REC], &mut exts[i * EXT..(i + 1) * EXT]);
        let c = cells(d[0], d[2]);
        for z in c.1 - 1..=c.1 + 1 { for x in c.0 - 1..=c.0 + 1 { if x >= 0 && z >= 0 && x < gx && z < gz { grid[(z * gx + x) as usize].push(i); } } }
    }
    let on = |k: usize, i: usize| if n[k] < 2 { bx[k] } else { bx[k] + (bx[k + 3] - bx[k]) * i as f32 / (n[k] - 1) as f32 };
    let m = n[0] * n[1] * n[2];
    let one = |pi: usize| -> ([f32; 16], bool) {
        let p = [on(0, pi % n[0]), on(1, pi / n[0] % n[1]), on(2, pi / (n[0] * n[1]))];
        let mut r = Rng((pi as u32 + 1).wrapping_mul(0x9E37_79B9) | 1); r.f();
        let (r1, r2) = (r.f(), r.f());
        let (mut sum, mut back, mut near) = ([0.0f32; 16], 0, 0);
        for i in 0..paths {
            let (a, b) = ((i as f64 * 0.754_877_666_246_69).fract() as f32 + r1, (i as f64 * 0.569_840_290_998_05).fract() as f32 + r2);
            let y = 1.0 - 2.0 * a.fract();
            let (sn, cs) = (2.0 * PI * b.fract()).sin_cos();
            let q = (1.0 - y * y).max(0.0).sqrt();
            let first = [q * cs, y, q * sn];
            let (mut o, mut d, mut through, mut got, mut sky) = (p, first, [1.0f32; 3], [0.0f32; 3], 0.0f32);
            for k in 0..bounces {
                let Some(h) = s.hit(o, d, 200.0, 2, false) else { if k == 0 { if d[1] > 0.0 { sky = 1.0 } else { back += 1 } } break };
                let (nn, rgb, _) = s.face[h.tri as usize];
                if dot(nn, d) > 0.0 { if k == 0 { back += 1; } break; }
                if k == 0 && h.t < 0.45 { near += 1; }
                let x = mad(mad(o, d, h.t), nn, 1e-3);
                for c in 0..3 { through[c] *= rgb[c]; }
                let c = cells(x[0], x[2]);
                if c.0 >= 0 && c.1 >= 0 && c.0 < gx && c.1 < gz { for &l in &grid[(c.1 * gx + c.0) as usize] {
                    let (rec, e) = (&recs[l * REC..(l + 1) * REC], &exts[l * EXT..(l + 1) * EXT]);
                    let v = sub([rec[0], rec[1], rec[2]], x);
                    let far = dot(v, v).sqrt();
                    if far > FAR { continue; }
                    let lux = placed::lux(rec, e, x, nn);
                    if lux <= 0.0 { continue; }
                    // (the lamps are set in the ceiling: the last of the way to one is not asked about)
                    if far > 0.1 && s.hit(x, [v[0] / far, v[1] / far, v[2] / far], far - 0.09, 2, true).is_some() { continue; }
                    for c in 0..3 { got[c] += through[c] * lux * power[l][c] / PI; }
                } }
                if k > 1 { let keep = through[0].max(through[1]).max(through[2]).min(0.95); if r.f() >= keep { break; } for c in &mut through { *c /= keep; } }
                d = off(nn, &mut r);
                o = x;
            }
            for c in 0..3 { let q = &mut sum[c * 4..c * 4 + 4]; q[0] += got[c]; for j in 0..3 { q[1 + j] += got[c] * first[j]; } }
            sum[12] += sky; for j in 0..3 { sum[13 + j] += sky * first[j]; }
        }
        let k = 1.0 / paths as f32;
        for c in 0..3 { sum[c * 4] *= PI * k; for j in 1..4 { sum[c * 4 + j] *= 2.0 * PI * k; } }
        sum[12] *= k; for j in 13..16 { sum[j] *= 2.0 * k; }
        // (the light straight from the lamps that are not drawn live; it leans no more than it has, or a ceiling, facing away, would lose light it does have)
        let c = cells(p[0], p[2]);
        if c.0 >= 0 && c.1 >= 0 && c.0 < gx && c.1 < gz { for &l in &grid[(c.1 * gx + c.0) as usize] {
            if l < direct { continue; }
            let (rec, e) = (&recs[l * REC..(l + 1) * REC], &exts[l * EXT..(l + 1) * EXT]);
            let v = sub([rec[0], rec[1], rec[2]], p); let far = dot(v, v).sqrt();
            if !(0.05..=FAR).contains(&far) { continue; }
            let w = [v[0] / far, v[1] / far, v[2] / far];
            let lux = placed::lux(rec, e, p, w);
            if lux <= 0.0 || (far > 0.1 && s.hit(p, w, far - 0.09, 2, true).is_some()) { continue; }
            for c in 0..3 { let g = lux * power[l][c]; sum[c * 4] += g * 0.35; for j in 0..3 { sum[c * 4 + 1 + j] += g * 0.35 * w[j]; } }
        } }
        // (shut in a gap nobody can be in, between two walls or under a deck's skin, it is dark, and would darken what stands beside it)
        (sum, (back as f32) < paths as f32 * 0.2 && (near as f32) < paths as f32 * 0.55)
    };
    let next = std::sync::atomic::AtomicUsize::new(0);
    let parts: Vec<Vec<(usize, [f32; 16], bool)>> = std::thread::scope(|sc| (0..threads).map(|_| sc.spawn(|| { let mut v = Vec::new(); loop { let a = next.fetch_add(256, std::sync::atomic::Ordering::Relaxed); if a >= m { return v; } for i in a..(a + 256).min(m) { let (s, g) = one(i); v.push((i, s, g)); } } })).collect::<Vec<_>>().into_iter().map(|h| h.join().unwrap()).collect());
    let (mut out, mut good) = (vec![0.0f32; m * 16], vec![false; m]);
    for (i, s, g) in parts.into_iter().flatten() { out[i * 16..i * 16 + 16].copy_from_slice(&s); good[i] = g; }
    // (what a few hundred paths leave of noise: each point shared with those beside it that it sees, twice)
    let at = |i: usize| [on(0, i % n[0]), on(1, i / n[0] % n[1]), on(2, i / (n[0] * n[1]))];
    let step = [1, n[0], n[0] * n[1]];
    let mut sees = vec![0u8; m];
    for i in 0..m { if !good[i] { continue; } let q = [i % n[0], i / n[0] % n[1], i / (n[0] * n[1])]; for k in 0..3 { if q[k] + 1 >= n[k] || !good[i + step[k]] { continue; } let (a, b) = (at(i), at(i + step[k])); let v = sub(b, a); let l = dot(v, v).sqrt(); let d = [v[0] / l, v[1] / l, v[2] / l]; if s.hit(a, d, l, 2, true).is_none() && s.hit(b, [-d[0], -d[1], -d[2]], l, 2, true).is_none() { sees[i] |= 1 << k; } } }
    for _ in 0..2 {
        let was = out.clone();
        for i in 0..m {
            if !good[i] { continue; }
            let (mut sum, mut w) = ([0.0f32; 16], 2.0);
            for c in 0..16 { sum[c] = was[i * 16 + c] * 2.0; }
            for k in 0..3 { for (j, ok) in [(i.wrapping_add(step[k]), sees[i] >> k & 1 == 1), (i.wrapping_sub(step[k]), i >= step[k] && sees[i.wrapping_sub(step[k])] >> k & 1 == 1)] { if ok { w += 1.0; for c in 0..16 { sum[c] += was[j * 16 + c]; } } } }
            for c in 0..16 { out[i * 16 + c] = sum[c] / w; }
        }
    }
    // (nothing under a point: it is outside the building, and no part of it)
    // (a point inside something takes what is beside it, a few steps in)
    for _ in 0..12 {
        let was = good.clone();
        for i in 0..m {
            if was[i] { continue; }
            let (x, y, z) = (i % n[0], i / n[0] % n[1], i / (n[0] * n[1]));
            let (mut sum, mut k) = ([0.0f32; 16], 0.0);
            for (dx, dy, dz) in [(-1i32, 0i32, 0i32), (1, 0, 0), (0, -1, 0), (0, 1, 0), (0, 0, -1), (0, 0, 1)] {
                let (a, b, c) = (x as i32 + dx, y as i32 + dy, z as i32 + dz);
                if a < 0 || b < 0 || c < 0 || a >= n[0] as i32 || b >= n[1] as i32 || c >= n[2] as i32 { continue; }
                let j = a as usize + n[0] * (b as usize + n[1] * c as usize);
                if was[j] { k += 1.0; for (a, b) in sum.iter_mut().zip(&out[j * 16..j * 16 + 16]) { *a += b; } }
            }
            if k > 0.0 { for (a, b) in out[i * 16..i * 16 + 16].iter_mut().zip(&sum) { *a = b / k; } good[i] = true; }
        }
    }
    out
}

/// a point far darker than what is beside it takes the mean of those, `steps` times over: where a room is narrower than the points are apart, the dark outside its walls must not show on their inside
pub fn bleed(v: &mut [f32], n: [usize; 3], steps: usize) {
    let lit = |v: &[f32], i: usize| v[i * 16] + v[i * 16 + 4] + v[i * 16 + 8];
    for _ in 0..steps {
        let was = v.to_vec();
        for i in 0..n[0] * n[1] * n[2] {
            let p = [i % n[0], i / n[0] % n[1], i / (n[0] * n[1])]; let step = [1, n[0], n[0] * n[1]];
            let (mut sum, mut k, own) = ([0.0f32; 16], 0.0f32, lit(&was, i));
            for d in 0..3 { for j in [(p[d] > 0).then(|| i - step[d]), (p[d] + 1 < n[d]).then(|| i + step[d])].into_iter().flatten() {
                if lit(&was, j) > own * 2.0 + 1.0 { k += 1.0; for c in 0..16 { sum[c] += was[j * 16 + c]; } }
            } }
            if k > 0.0 { for c in 0..16 { v[i * 16 + c] = sum[c] / k; } }
        }
    }
}
#[test]
fn light_bleeds_only_so_far() {
    let mut v = vec![0.0f32; 16 * 7]; for c in [0, 4, 8] { v[c] = 100.0; } bleed(&mut v, [7, 1, 1], 2);
    assert_eq!((0..7).map(|i| v[i * 16]).collect::<Vec<_>>(), [100.0, 100.0, 100.0, 0.0, 0.0, 0.0, 0.0]);
}
