//! Small 3-vectors for the Wardrobe's kernel: f32 like the bakes, plain arrays, inlined.

pub type V3 = [f32; 3];

#[inline]
pub fn get(pos: &[f32], i: usize) -> V3 {
    [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]]
}
#[inline]
pub fn set(pos: &mut [f32], i: usize, v: V3) {
    pos[3 * i..3 * i + 3].copy_from_slice(&v);
}
#[inline]
pub fn add(a: V3, b: V3) -> V3 {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
#[inline]
pub fn sub(a: V3, b: V3) -> V3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
#[inline]
pub fn scale(a: V3, k: f32) -> V3 {
    [a[0] * k, a[1] * k, a[2] * k]
}
/// a + b·k
#[inline]
pub fn mad(a: V3, b: V3, k: f32) -> V3 {
    [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
}
#[inline]
pub fn dot(a: V3, b: V3) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
#[inline]
pub fn cross(a: V3, b: V3) -> V3 {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
#[inline]
pub fn len2(a: V3) -> f32 {
    dot(a, a)
}
#[inline]
pub fn len(a: V3) -> f32 {
    dot(a, a).sqrt()
}
/// a unit vector, or zero for a vector too short to have a direction
#[inline]
pub fn normalize(a: V3) -> V3 {
    let l = len(a);
    if l > 1e-20 {
        scale(a, 1.0 / l)
    } else {
        [0.0; 3]
    }
}
/// αa + βb + γc
#[inline]
pub fn bary(a: V3, b: V3, c: V3, w: [f32; 3]) -> V3 {
    [w[0] * a[0] + w[1] * b[0] + w[2] * c[0], w[0] * a[1] + w[1] * b[1] + w[2] * c[1], w[0] * a[2] + w[1] * b[2] + w[2] * c[2]]
}
#[inline]
pub fn min3(a: V3, b: V3) -> V3 {
    [a[0].min(b[0]), a[1].min(b[1]), a[2].min(b[2])]
}
#[inline]
pub fn max3(a: V3, b: V3) -> V3 {
    [a[0].max(b[0]), a[1].max(b[1]), a[2].max(b[2])]
}

/// a mesh's triangles from flat indices
pub fn tris_of(indices: &[u32]) -> Vec<[u32; 3]> {
    indices.chunks_exact(3).map(|t| [t[0], t[1], t[2]]).collect()
}

/// the closest point on triangle abc to p (Ericson, Real-Time Collision Detection §5.1.5, as contract.ts's
/// closestBary): its barycentrics on a, b, c
pub fn closest_bary(p: V3, a: V3, b: V3, c: V3) -> [f32; 3] {
    let ab = sub(b, a);
    let ac = sub(c, a);
    let ap = sub(p, a);
    let d1 = dot(ab, ap);
    let d2 = dot(ac, ap);
    if d1 <= 0.0 && d2 <= 0.0 {
        return [1.0, 0.0, 0.0];
    }
    let bp = sub(p, b);
    let d3 = dot(ab, bp);
    let d4 = dot(ac, bp);
    if d3 >= 0.0 && d4 <= d3 {
        return [0.0, 1.0, 0.0];
    }
    let vc = d1 * d4 - d3 * d2;
    if vc <= 0.0 && d1 >= 0.0 && d3 <= 0.0 {
        let v = d1 / (d1 - d3);
        return [1.0 - v, v, 0.0];
    }
    let cp = sub(p, c);
    let d5 = dot(ab, cp);
    let d6 = dot(ac, cp);
    if d6 >= 0.0 && d5 <= d6 {
        return [0.0, 0.0, 1.0];
    }
    let vb = d5 * d2 - d1 * d6;
    if vb <= 0.0 && d2 >= 0.0 && d6 <= 0.0 {
        let w = d2 / (d2 - d6);
        return [1.0 - w, 0.0, w];
    }
    let va = d3 * d6 - d5 * d4;
    if va <= 0.0 && (d4 - d3) >= 0.0 && (d5 - d6) >= 0.0 {
        let w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
        return [0.0, 1.0 - w, w];
    }
    let den = va + vb + vc;
    if den.abs() < 1e-30 {
        // a degenerate triangle: its closest corner
        let (da, db, dc) = (len2(ap), len2(bp), len2(cp));
        return if da <= db && da <= dc { [1.0, 0.0, 0.0] } else if db <= dc { [0.0, 1.0, 0.0] } else { [0.0, 0.0, 1.0] };
    }
    let v = vb / den;
    let w = vc / den;
    [1.0 - v - w, v, w]
}
