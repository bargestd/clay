//! figure.ts's editor-side loops (Adam's window: a click, a hover, a pick): the body under a ray, the rest's nearest
//! vertex, the hidden triangles' index, the rig's weights shown, the eyes' middle. JavaScript's semantics throughout
//! (js.rs): Float32Array reads as f64, a read past the end NaN (or 0 where a Uint32Array.from takes undefined).
use crate::js::at32;

/// `pos[3 * v + k]` as JavaScript reads it (NaN past the end, and where 3v overflows)
#[inline(always)]
fn at3(pos: &[f32], v: usize, k: usize) -> f64 {
    v.checked_mul(3).and_then(|i| i.checked_add(k)).map_or(f64::NAN, |i| at32(pos, i))
}

/// three's Ray.intersectTriangle (0.186, Woop, Benthin and Wald's watertight test, three.core.js) with backface
/// culling, as figure.ts pickBody calls it: the hit's distance along the ray (None: no hit). `o`, `d` the ray's origin
/// and direction, `a`, `b`, `c` the corners
#[inline(always)]
fn hit(o: [f64; 3], d: [f64; 3], a: [f64; 3], b: [f64; 3], c: [f64; 3]) -> Option<f64> {
    let (dx, dy, dz) = (d[0], d[1], d[2]);
    let (aox, aoy, aoz) = (a[0] - o[0], a[1] - o[1], a[2] - o[2]);
    let (box_, boy, boz) = (b[0] - o[0], b[1] - o[1], b[2] - o[2]);
    let (cox, coy, coz) = (c[0] - o[0], c[1] - o[1], c[2] - o[2]);
    let (adx, ady, adz) = (dx.abs(), dy.abs(), dz.abs());
    let (dkx, dky, dkz, akx, aky, akz, bkx, bky, bkz, ckx, cky, ckz);
    if adx >= ady && adx >= adz {
        dkz = dx; akz = aox; bkz = box_; ckz = cox;
        if dx >= 0.0 {
            dkx = dy; dky = dz; akx = aoy; aky = aoz; bkx = boy; bky = boz; ckx = coy; cky = coz;
        } else {
            dkx = dz; dky = dy; akx = aoz; aky = aoy; bkx = boz; bky = boy; ckx = coz; cky = coy;
        }
    } else if ady >= adz {
        dkz = dy; akz = aoy; bkz = boy; ckz = coy;
        if dy >= 0.0 {
            dkx = dz; dky = dx; akx = aoz; aky = aox; bkx = boz; bky = box_; ckx = coz; cky = cox;
        } else {
            dkx = dx; dky = dz; akx = aox; aky = aoz; bkx = box_; bky = boz; ckx = cox; cky = coz;
        }
    } else {
        dkz = dz; akz = aoz; bkz = boz; ckz = coz;
        if dz >= 0.0 {
            dkx = dx; dky = dy; akx = aox; aky = aoy; bkx = box_; bky = boy; ckx = cox; cky = coy;
        } else {
            dkx = dy; dky = dx; akx = aoy; aky = aox; bkx = boy; bky = box_; ckx = coy; cky = cox;
        }
    }
    if dkz == 0.0 {
        return None;
    }
    let (sx, sy, sz) = (dkx / dkz, dky / dkz, 1.0 / dkz);
    let (ax, ay) = (akx - sx * akz, aky - sy * akz);
    let (bx, by) = (bkx - sx * bkz, bky - sy * bkz);
    let (cx, cy) = (ckx - sx * ckz, cky - sy * ckz);
    let u = cx * by - cy * bx;
    let v = ax * cy - ay * cx;
    let w = bx * ay - by * ax;
    if u < 0.0 || v < 0.0 || w < 0.0 {
        return None;
    }
    let det = u + v + w;
    if det == 0.0 {
        return None;
    }
    let t_scaled = sz * (u * akz + v * bkz + w * ckz);
    if if det > 0.0 { t_scaled < 0.0 } else { t_scaled > 0.0 } {
        return None;
    }
    Some(t_scaled / det)
}

/// figure.ts pickBody's search: the first index (a multiple of 3, of the body's first `tris` indices) of the triangle
/// the ray meets nearest its origin, or -1. `section`: the editor's cut, a triangle wholly at x > 0 skipped
pub fn pick_body(pos: &[f32], idx: &[u32], tris: usize, section: bool, o: [f64; 3], d: [f64; 3]) -> i32 {
    let corner = |i: usize| -> [f64; 3] {
        match idx.get(i) {
            Some(&v) => [at3(pos, v as usize, 0), at3(pos, v as usize, 1), at3(pos, v as usize, 2)],
            None => [f64::NAN; 3],
        }
    };
    let (mut best, mut best_tri) = (f64::INFINITY, -1i32);
    let mut t = 0;
    while t < tris {
        let (a, b, c) = (corner(t), corner(t + 1), corner(t + 2));
        if section && a[0] > 0.0 && b[0] > 0.0 && c[0] > 0.0 {
            t += 3;
            continue;
        }
        if let Some(s) = hit(o, d, a, b, c) {
            // (Ray.at: the origin plus the direction scaled; then distanceToSquared to the origin)
            let (px, py, pz) = (o[0] + d[0] * s, o[1] + d[1] * s, o[2] + d[2] * s);
            let (ex, ey, ez) = (px - o[0], py - o[1], pz - o[2]);
            let q = ex * ex + ey * ey + ez * ez;
            if q < best {
                best = q;
                best_tri = t as i32;
            }
        }
        t += 3;
    }
    best_tri
}

/// figure.ts nearestRest's loop: the vertex of the first `n` nearest `p` (-1: none)
pub fn nearest(pos: &[f32], n: usize, p: [f64; 3]) -> i32 {
    let (mut best, mut bd) = (-1i32, f64::INFINITY);
    for v in 0..n {
        let (x, y, z) = (at3(pos, v, 0) - p[0], at3(pos, v, 1) - p[1], at3(pos, v, 2) - p[2]);
        let q = x * x + y * y + z * z;
        if q < bd {
            bd = q;
            best = v as i32;
        }
    }
    best
}

/// figure.ts garmentHiddenIndex's loop: the corners of each triangle whose bit is set, of the first `tris` triangles
/// (a corner past the index 0, as Uint32Array.from makes undefined)
pub fn hidden_index(m: &[u32], f: &[u32], tris: usize) -> Vec<u32> {
    let n = tris.min(m.len() * 32);
    let mut out = Vec::new();
    for t in 0..n {
        if (m[t >> 5] >> (t & 31)) & 1 != 0 {
            for k in 0..3 {
                out.push(f.get(3 * t + k).copied().unwrap_or(0));
            }
        }
    }
    out
}

/// figure.ts setRigWeights's loop: the first four of each vertex's `k` influences, indices then weights (8n floats;
/// a read past the end NaN)
pub fn rig_weights(index: &[u8], weight: &[f32], n: usize, k: usize) -> Vec<f32> {
    let mut out = vec![0f32; 8 * n];
    let (si, sw) = out.split_at_mut(4 * n);
    for v in 0..n {
        for j in 0..k.min(4) {
            si[4 * v + j] = index.get(k * v + j).map_or(f32::NAN, |&x| x as f32);
            sw[4 * v + j] = weight.get(k * v + j).copied().unwrap_or(f32::NAN);
        }
    }
    out
}

/// figure.ts eyesMiddle's loop: the mean of the corners of a group's indices (`start`, `count`)
pub fn group_middle(pos: &[f32], idx: &[u32], start: usize, count: usize) -> [f64; 3] {
    let (mut x, mut y, mut z) = (0.0f64, 0.0f64, 0.0f64);
    for i in start..start + count {
        // (an index past the end is undefined: P[NaN] is undefined, the sum NaN)
        let v = idx.get(i).map_or(usize::MAX, |&v| v as usize);
        x += at3(pos, v, 0);
        y += at3(pos, v, 1);
        z += at3(pos, v, 2);
    }
    // (three's divideScalar: a multiply by the reciprocal)
    let s = 1.0 / (count.max(1) as f64);
    [x * s, y * s, z * s]
}
