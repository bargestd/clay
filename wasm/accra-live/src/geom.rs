//! live.ts's geometry helpers, in its order of operations: normalsAt, closest (Ericson's regions), frameOn, dihedral.
use crate::jsmath::atan2;

/// area-weighted unit normals of `x` at points `p` over triangles `t` (the triangles at them)
pub fn normals_at(x: &[f64], t: &[i32], p: &[i32], out: &mut [f64]) {
    for &v in p {
        let o = 3 * v as usize;
        out[o] = 0.0;
        out[o + 1] = 0.0;
        out[o + 2] = 0.0;
    }
    let mut i = 0;
    while i + 2 < t.len() {
        let (a, b, c) = (3 * t[i] as usize, 3 * t[i + 1] as usize, 3 * t[i + 2] as usize);
        let (ux, uy, uz) = (x[b] - x[a], x[b + 1] - x[a + 1], x[b + 2] - x[a + 2]);
        let (vx, vy, vz) = (x[c] - x[a], x[c + 1] - x[a + 1], x[c + 2] - x[a + 2]);
        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
        out[a] += nx;
        out[a + 1] += ny;
        out[a + 2] += nz;
        out[b] += nx;
        out[b + 1] += ny;
        out[b + 2] += nz;
        out[c] += nx;
        out[c + 1] += ny;
        out[c + 2] += nz;
        i += 3;
    }
    for &v in p {
        let o = 3 * v as usize;
        let l = (out[o] * out[o] + out[o + 1] * out[o + 1] + out[o + 2] * out[o + 2]).sqrt();
        if l > 0.0 {
            out[o] /= l;
            out[o + 1] /= l;
            out[o + 2] /= l;
        }
    }
}

/// the closest point to p on triangle (a, b, c) (offsets into x): its barycentric weights and its squared distance,
/// into q (Ericson's regions)
pub fn closest(x: &[f64], p: usize, a: usize, b: usize, c: usize, q: &mut [f64; 4]) {
    let (abx, aby, abz) = (x[b] - x[a], x[b + 1] - x[a + 1], x[b + 2] - x[a + 2]);
    let (acx, acy, acz) = (x[c] - x[a], x[c + 1] - x[a + 1], x[c + 2] - x[a + 2]);
    let (apx, apy, apz) = (x[p] - x[a], x[p + 1] - x[a + 1], x[p + 2] - x[a + 2]);
    let d1 = abx * apx + aby * apy + abz * apz;
    let d2 = acx * apx + acy * apy + acz * apz;
    let (u, v, w);
    if d1 <= 0.0 && d2 <= 0.0 {
        (u, v, w) = (1.0, 0.0, 0.0);
    } else {
        let (bpx, bpy, bpz) = (x[p] - x[b], x[p + 1] - x[b + 1], x[p + 2] - x[b + 2]);
        let d3 = abx * bpx + aby * bpy + abz * bpz;
        let d4 = acx * bpx + acy * bpy + acz * bpz;
        let (cpx, cpy, cpz) = (x[p] - x[c], x[p + 1] - x[c + 1], x[p + 2] - x[c + 2]);
        let d5 = abx * cpx + aby * cpy + abz * cpz;
        let d6 = acx * cpx + acy * cpy + acz * cpz;
        let vc = d1 * d4 - d3 * d2;
        let vb = d5 * d2 - d1 * d6;
        let va = d3 * d6 - d5 * d4;
        if d3 >= 0.0 && d4 <= d3 {
            (u, v, w) = (0.0, 1.0, 0.0);
        } else if d6 >= 0.0 && d5 <= d6 {
            (u, v, w) = (0.0, 0.0, 1.0);
        } else if vc <= 0.0 && d1 >= 0.0 && d3 <= 0.0 {
            let t = d1 / (d1 - d3);
            (u, v, w) = (1.0 - t, t, 0.0);
        } else if vb <= 0.0 && d2 >= 0.0 && d6 <= 0.0 {
            let t = d2 / (d2 - d6);
            (u, v, w) = (1.0 - t, 0.0, t);
        } else if va <= 0.0 && d4 - d3 >= 0.0 && d5 - d6 >= 0.0 {
            let t = (d4 - d3) / (d4 - d3 + (d5 - d6));
            (u, v, w) = (0.0, 1.0 - t, t);
        } else {
            let den = 1.0 / (va + vb + vc);
            let vv = vb * den;
            let ww = vc * den;
            (u, v, w) = (1.0 - vv - ww, vv, ww);
        }
    }
    let qx = u * x[a] + v * x[b] + w * x[c] - x[p];
    let qy = u * x[a + 1] + v * x[b + 1] + w * x[c + 1] - x[p + 1];
    let qz = u * x[a + 2] + v * x[b + 2] + w * x[c + 2] - x[p + 2];
    q[0] = u;
    q[1] = v;
    q[2] = w;
    q[3] = qx * qx + qy * qy + qz * qz;
}

/// a frame on triangle (a, b, c) at barycentric (u0, u1, u2) into f: its place, then a tangent along the edge a→b,
/// the binormal and the normal (the points' normals blended; the face's where they cancel)
#[allow(clippy::too_many_arguments)]
pub fn frame_on(x: &[f64], nrm: &[f64], a: usize, b: usize, c: usize, u0: f64, u1: f64, u2: f64, f: &mut [f64; 12]) {
    for k in 0..3 {
        f[k] = u0 * x[a + k] + u1 * x[b + k] + u2 * x[c + k];
    }
    let mut nx = u0 * nrm[a] + u1 * nrm[b] + u2 * nrm[c];
    let mut ny = u0 * nrm[a + 1] + u1 * nrm[b + 1] + u2 * nrm[c + 1];
    let mut nz = u0 * nrm[a + 2] + u1 * nrm[b + 2] + u2 * nrm[c + 2];
    let (ex, ey, ez) = (x[b] - x[a], x[b + 1] - x[a + 1], x[b + 2] - x[a + 2]);
    let mut l = (nx * nx + ny * ny + nz * nz).sqrt();
    if l < 0.3 {
        let (gx, gy, gz) = (x[c] - x[a], x[c + 1] - x[a + 1], x[c + 2] - x[a + 2]);
        nx = ey * gz - ez * gy;
        ny = ez * gx - ex * gz;
        nz = ex * gy - ey * gx;
        l = (nx * nx + ny * ny + nz * nz).sqrt();
    }
    if l < 1e-12 {
        nx = 0.0;
        ny = 0.0;
        nz = 1.0;
        l = 1.0;
    }
    nx /= l;
    ny /= l;
    nz /= l;
    let en = ex * nx + ey * ny + ez * nz;
    let mut tx = ex - en * nx;
    let mut ty = ey - en * ny;
    let mut tz = ez - en * nz;
    let mut tl = (tx * tx + ty * ty + tz * tz).sqrt();
    if tl < 1e-12 {
        tx = if nx.abs() < 0.9 { 1.0 } else { 0.0 };
        ty = if tx != 0.0 { 0.0 } else { 1.0 };
        tz = 0.0;
        let d = tx * nx + ty * ny;
        tx -= d * nx;
        ty -= d * ny;
        tz -= d * nz;
        tl = (tx * tx + ty * ty + tz * tz).sqrt();
    }
    tx /= tl;
    ty /= tl;
    tz /= tl;
    f[3] = tx;
    f[4] = ty;
    f[5] = tz;
    f[6] = ny * tz - nz * ty;
    f[7] = nz * tx - nx * tz;
    f[8] = nx * ty - ny * tx;
    f[9] = nx;
    f[10] = ny;
    f[11] = nz;
}

/// the signed dihedral angle at hinge (1, 2; far corners 3, 4), as bend() measures it
pub fn dihedral(x: &[f64], i1: usize, i2: usize, i3: usize, i4: usize) -> f64 {
    let (p1, p2, p3, p4) = (3 * i1, 3 * i2, 3 * i3, 3 * i4);
    let (ex, ey, ez) = (x[p2] - x[p1], x[p2 + 1] - x[p1 + 1], x[p2 + 2] - x[p1 + 2]);
    let el = (ex * ex + ey * ey + ez * ez).sqrt();
    let (ax, ay, az) = (x[p1] - x[p3], x[p1 + 1] - x[p3 + 1], x[p1 + 2] - x[p3 + 2]);
    let (bx, by, bz) = (x[p2] - x[p3], x[p2 + 1] - x[p3 + 1], x[p2 + 2] - x[p3 + 2]);
    let n1x = ay * bz - az * by;
    let n1y = az * bx - ax * bz;
    let n1z = ax * by - ay * bx;
    let (cx, cy, cz) = (x[p2] - x[p4], x[p2 + 1] - x[p4 + 1], x[p2 + 2] - x[p4 + 2]);
    let (dx, dy, dz) = (x[p1] - x[p4], x[p1 + 1] - x[p4 + 1], x[p1 + 2] - x[p4 + 2]);
    let n2x = cy * dz - cz * dy;
    let n2y = cz * dx - cx * dz;
    let n2z = cx * dy - cy * dx;
    let q1 = (n1x * n1x + n1y * n1y + n1z * n1z).sqrt();
    let q2 = (n2x * n2x + n2y * n2y + n2z * n2z).sqrt();
    if el < 1e-12 || q1 < 1e-12 || q2 < 1e-12 {
        return 0.0;
    }
    let (m1x, m1y, m1z) = (n1x / q1, n1y / q1, n1z / q1);
    let (m2x, m2y, m2z) = (n2x / q2, n2y / q2, n2z / q2);
    let sn = ((m1y * m2z - m1z * m2y) * ex + (m1z * m2x - m1x * m2z) * ey + (m1x * m2y - m1y * m2x) * ez) / el;
    atan2(sn, m1x * m2x + m1y * m2y + m1z * m2z)
}
