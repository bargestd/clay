//! The bound roots onto a character, bit for bit with src/human/hair/fit.ts: headScale, vertexTurns (its polar
//! decomposition and toQuat), boundVertices, placeBound (frame), RootKeep (area2). f64 in the TypeScript's order of
//! operations; f32 where it stores into a Float32Array (the turns, the roots, their turns, the stretches); V8's hypot,
//! JavaScript's Math.min/max and `|| 1`.
use crate::js::{hypot3, hypot4, max, min, or1};
use crate::skin::{tri_normal, Bound};

/// a Float32Array read, past its end undefined (NaN)
#[inline(always)]
fn rd(a: &[f32], i: usize) -> f64 {
    match a.get(i) {
        Some(&x) => x as f64,
        None => f64::NAN,
    }
}

/// fit.ts headScale: the character's head against the base's (the first `count` anchors' spread about their middle)
pub fn head_scale(src: &[f32], dst: &[f32], count: usize) -> f64 {
    let spread = |p: &[f32]| {
        let (mut cx, mut cy, mut cz) = (0.0f64, 0.0f64, 0.0f64);
        for i in 0..count {
            cx += rd(p, i * 3);
            cy += rd(p, i * 3 + 1);
            cz += rd(p, i * 3 + 2);
        }
        let c = count as f64;
        cx /= c;
        cy /= c;
        cz /= c;
        let mut s = 0.0f64;
        for i in 0..count {
            let (dx, dy, dz) = (rd(p, i * 3) - cx, rd(p, i * 3 + 1) - cy, rd(p, i * 3 + 2) - cz);
            s += dx * dx + dy * dy + dz * dz;
        }
        (s / c).sqrt()
    };
    spread(dst) / max(1e-6, spread(src))
}

/// fit.ts toQuat: a rotation matrix (row-major) as a quaternion (x, y, z, w), Shepperd's way, normalised by V8's hypot
#[inline]
pub fn to_quat(r: &[f64; 9]) -> [f64; 4] {
    let (qx, qy, qz, qw);
    let tr = r[0] + r[4] + r[8];
    if tr > 0.0 {
        let s = (tr + 1.0).sqrt() * 2.0;
        qw = 0.25 * s;
        qx = (r[7] - r[5]) / s;
        qy = (r[2] - r[6]) / s;
        qz = (r[3] - r[1]) / s;
    } else if r[0] > r[4] && r[0] > r[8] {
        let s = (1.0 + r[0] - r[4] - r[8]).sqrt() * 2.0;
        qw = (r[7] - r[5]) / s;
        qx = 0.25 * s;
        qy = (r[1] + r[3]) / s;
        qz = (r[2] + r[6]) / s;
    } else if r[4] > r[8] {
        let s = (1.0 + r[4] - r[0] - r[8]).sqrt() * 2.0;
        qw = (r[2] - r[6]) / s;
        qx = (r[1] + r[3]) / s;
        qy = 0.25 * s;
        qz = (r[5] + r[7]) / s;
    } else {
        let s = (1.0 + r[8] - r[0] - r[4]).sqrt() * 2.0;
        qw = (r[3] - r[1]) / s;
        qx = (r[2] + r[6]) / s;
        qy = (r[5] + r[7]) / s;
        qz = 0.25 * s;
    }
    let l = or1(hypot4(qx, qy, qz, qw));
    [qx / l, qy / l, qz / l, qw / l]
}

/// fit.ts polar: the rotation nearest a 3×3 (Higham's scaled Newton iteration), in place. False where it is
/// degenerate or a reflection
pub fn polar(x: &mut [f64; 9]) -> bool {
    let mut c = [0.0f64; 9];
    for _ in 0..12 {
        let [a, b, cc, d, e, f, g, h, i] = *x;
        c[0] = e * i - f * h;
        c[1] = f * g - d * i;
        c[2] = d * h - e * g;
        c[3] = cc * h - b * i;
        c[4] = a * i - cc * g;
        c[5] = b * g - a * h;
        c[6] = b * f - cc * e;
        c[7] = cc * d - a * f;
        c[8] = a * e - b * d;
        let det = a * c[0] + b * c[1] + cc * c[2];
        if !(det > 1e-30) {
            return false;
        }
        let (mut nx, mut nc) = (0.0f64, 0.0f64);
        for k in 0..9 {
            nx += x[k] * x[k];
            nc += c[k] * c[k];
        }
        let gm = (nc.sqrt() / det / nx.sqrt()).sqrt();
        let ig = 1.0 / (gm * det);
        let mut moved = 0.0f64;
        for k in 0..9 {
            let y = 0.5 * (gm * x[k] + c[k] * ig);
            moved += (y - x[k]).abs();
            x[k] = y;
        }
        if moved < 1e-9 {
            break;
        }
    }
    true
}

/// vertexTurns' edges: the triangle from corner v (its two edges, and its normal at their scale)
#[inline]
fn edges(p: &[f32], v: usize, a: usize, b: usize, e: &mut [f64; 9]) {
    for q in 0..3 {
        e[q] = rd(p, a * 3 + q) - rd(p, v * 3 + q);
        e[3 + q] = rd(p, b * 3 + q) - rd(p, v * 3 + q);
    }
    let nx = e[1] * e[5] - e[2] * e[4];
    let ny = e[2] * e[3] - e[0] * e[5];
    let nz = e[0] * e[4] - e[1] * e[3];
    let s = 1.0 / or1((nx * nx + ny * ny + nz * nz).sqrt()).sqrt();
    e[6] = nx * s;
    e[7] = ny * s;
    e[8] = nz * s;
}

/// fit.ts vertexTurns: the vertices `verts`' turns from the base to the character (x, y, z, w each, into `out` at the
/// vertex): the polar part of their triangles' edges' and normals' cross-covariance
pub fn vertex_turns(vt_at: &[u32], vt_tri: &[u32], tri: &[u32], bpos: &[f32], cpos: &[f32], verts: &[u32], out: &mut [f32]) {
    let mut eb = [0.0f64; 9];
    let mut ec = [0.0f64; 9];
    for &v in verts {
        let v = v as usize;
        let mut s = [0.0f64; 9];
        // (vt.at read past its end: undefined, no triangles)
        let (x0, x1) = match (vt_at.get(v), vt_at.get(v + 1)) {
            (Some(&a), Some(&b)) => (a as usize, b as usize),
            _ => (0, 0),
        };
        for x in x0..x1 {
            let t = vt_tri[x] as usize;
            let k = if tri[t] as usize == v {
                0
            } else if tri[t + 1] as usize == v {
                1
            } else {
                2
            };
            let a = tri[t + (k + 1) % 3] as usize;
            let b = tri[t + (k + 2) % 3] as usize;
            edges(bpos, v, a, b, &mut eb);
            edges(cpos, v, a, b, &mut ec);
            for e in (0..9).step_by(3) {
                for r in 0..3 {
                    for c in 0..3 {
                        s[r * 3 + c] += ec[e + r] * eb[e + c];
                    }
                }
            }
        }
        let o = v * 4;
        if o + 4 > out.len() {
            continue;
        }
        if x1 > x0 && polar(&mut s) {
            let q = to_quat(&s);
            for k in 0..4 {
                out[o + k] = q[k] as f32;
            }
        } else {
            out[o] = 0.0;
            out[o + 1] = 0.0;
            out[o + 2] = 0.0;
            out[o + 3] = 1.0;
        }
    }
}

/// fit.ts boundVertices: the vertices the bindings' roots stand on, once each, ascending
pub fn bound_vertices(binds: &[&Bound], n: usize, out: &mut Vec<u32>) {
    let mut mark = vec![0u8; n];
    for b in binds {
        for &v in &b.tri[..(b.count * 3).min(b.tri.len())] {
            if let Some(m) = mark.get_mut(v as usize) {
                *m = 1;
            }
        }
    }
    out.clear();
    out.extend((0..n).filter(|&v| mark[v] != 0).map(|v| v as u32));
}

/// fit.ts frame: a triangle's frame: its first edge, its normal, their cross (rows)
#[inline]
fn frame(p: &[f32], i: usize, j: usize, k: usize, f: &mut [f64; 9]) {
    let (mut ex, mut ey, mut ez) = (rd(p, j * 3) - rd(p, i * 3), rd(p, j * 3 + 1) - rd(p, i * 3 + 1), rd(p, j * 3 + 2) - rd(p, i * 3 + 2));
    let l = or1(hypot3(ex, ey, ez));
    ex /= l;
    ey /= l;
    ez /= l;
    let mut n = [0.0f64; 3];
    tri_normal(p, i, j, k, &mut n);
    let [nx, ny, nz] = n;
    f[3] = nx;
    f[4] = ny;
    f[5] = nz;
    f[0] = ex;
    f[1] = ey;
    f[2] = ez;
    f[6] = ny * ez - nz * ey;
    f[7] = nz * ex - nx * ez;
    f[8] = nx * ey - ny * ex;
}

/// fit.ts placeBound: the bound roots on a character (`bpos` hm08's base places, `cpos` the character's): each root's
/// place into `root` (every `stride`), its turn into `quat` (x, y, z with w >= 0, w set to 1), blended from its
/// triangle's corners' `turns`, or without them its triangle's frame's
pub fn place_bound(bind: &Bound, bpos: &[f32], cpos: &[f32], root: &mut [f32], quat: &mut [f32], stride: usize, turns: Option<&[f32]>) {
    let mut f0 = [0.0f64; 9];
    let mut f1 = [0.0f64; 9];
    let mut r9 = [0.0f64; 9];
    let mut q0 = [0.0f64, 0.0, 0.0, 1.0];
    let (mut li, mut lj, mut lk) = (u32::MAX, u32::MAX, u32::MAX);
    let mut first = true;
    // (a store past a typed array's end is dropped)
    let put = |a: &mut [f32], i: usize, x: f64| {
        if let Some(y) = a.get_mut(i) {
            *y = x as f32;
        }
    };
    for r in 0..bind.count {
        let (i, j, k) = (bind.tri[r * 3], bind.tri[r * 3 + 1], bind.tri[r * 3 + 2]);
        let (u, v, w) = (bind.bary[r * 3] as f64, bind.bary[r * 3 + 1] as f64, bind.bary[r * 3 + 2] as f64);
        if first || i != li || j != lj || k != lk {
            first = false;
            li = i;
            lj = j;
            lk = k;
            frame(cpos, i as usize, j as usize, k as usize, &mut f1);
            if turns.is_none() {
                frame(bpos, i as usize, j as usize, k as usize, &mut f0);
                // R = F1^T F0: a direction in the base triangle's frame, put in the character's
                for a in 0..3 {
                    for b in 0..3 {
                        r9[a * 3 + b] = f1[a] * f0[b] + f1[3 + a] * f0[3 + b] + f1[6 + a] * f0[6 + b];
                    }
                }
                q0 = to_quat(&r9);
            }
        }
        let (i, j, k) = (i as usize, j as usize, k as usize);
        let lift = bind.lift[r] as f64;
        for q in 0..3 {
            put(root, r * stride + q, u * rd(cpos, i * 3 + q) + v * rd(cpos, j * 3 + q) + w * rd(cpos, k * 3 + q) + f1[3 + q] * lift);
        }
        let o = r * 4;
        if let Some(t) = turns {
            // (the corners' turns, each on the first's side of the sphere, weighted and normalised)
            let (a, b, c) = (i * 4, j * 4, k * 4);
            let dot = |x: usize, y: usize| rd(t, x) * rd(t, y) + rd(t, x + 1) * rd(t, y + 1) + rd(t, x + 2) * rd(t, y + 2) + rd(t, x + 3) * rd(t, y + 3);
            let sb = if dot(a, b) < 0.0 { -v } else { v };
            let sc = if dot(a, c) < 0.0 { -w } else { w };
            let mut l = 0.0f64;
            for q in 0..4 {
                let x = u * rd(t, a + q) + sb * rd(t, b + q) + sc * rd(t, c + q);
                put(quat, o + q, x);
                l += x * x;
            }
            let l = 1.0 / or1(l.sqrt());
            for q in 0..4 {
                if let Some(y) = quat.get_mut(o + q) {
                    *y = (*y as f64 * l) as f32;
                }
            }
        } else {
            for q in 0..4 {
                put(quat, o + q, q0[q]);
            }
        }
        if let Some(qq) = quat.get_mut(o..o + 4) {
            if qq[3] < 0.0 {
                qq[0] = -qq[0];
                qq[1] = -qq[1];
                qq[2] = -qq[2];
            }
            qq[3] = 1.0;
        }
    }
}

/// fit.ts ROOTS_OVER
pub const ROOTS_OVER: f64 = 1.5;

/// fit.ts area2: a triangle's area, twice over
#[inline]
fn area2(p: &[f32], i: usize, j: usize, k: usize) -> f64 {
    let (ax, ay, az) = (rd(p, j * 3) - rd(p, i * 3), rd(p, j * 3 + 1) - rd(p, i * 3 + 1), rd(p, j * 3 + 2) - rd(p, i * 3 + 2));
    let (bx, by, bz) = (rd(p, k * 3) - rd(p, i * 3), rd(p, k * 3 + 1) - rd(p, i * 3 + 1), rd(p, k * 3 + 2) - rd(p, i * 3 + 2));
    hypot3(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx)
}

/// fit.ts RootKeep: the share of a bound set's roots kept on a character, so the hair is as thick on every triangle
pub struct RootKeep {
    /// each root's triangle (its place in `tris`), or -1: always kept
    at: Vec<i32>,
    /// the set's triangles (their first indices in the triangle list), and each one's stretch at the last fit
    tris: Vec<u32>,
    stretch: Vec<f32>,
}

impl RootKeep {
    pub fn new(bind: &Bound, tri: &[u32], vt_at: &[u32], vt_tri: &[u32], rnd: &[f32], facial: bool) -> RootKeep {
        let n = bind.count;
        let mut at = vec![-1i32; n];
        // (the TypeScript's Map from a triangle to its slot, as an array by the triangle's number: its keys are first
        // indices, multiples of 3)
        let mut slot = vec![-1i32; tri.len() / 3 + 1];
        let mut first: Vec<u32> = Vec::new();
        for r in 0..n {
            if facial && rnd.get(r * 4 + 3).is_some_and(|&x| x as f64 > 4.5) {
                continue;
            }
            let (i, j, k) = (bind.tri[r * 3], bind.tri[r * 3 + 1], bind.tri[r * 3 + 2]);
            let (x0, x1) = match (vt_at.get(i as usize), vt_at.get(i as usize + 1)) {
                (Some(&a), Some(&b)) => (a as usize, b as usize),
                _ => (0, 0),
            };
            for x in x0..x1 {
                let f = vt_tri[x] as usize;
                let (a, b, c) = (tri[f], tri[f + 1], tri[f + 2]);
                if !((a == j || b == j || c == j) && (a == k || b == k || c == k)) {
                    continue;
                }
                let s = &mut slot[f / 3];
                if *s < 0 {
                    *s = first.len() as i32;
                    first.push(f as u32);
                }
                at[r] = *s;
                break;
            }
        }
        let m = first.len();
        RootKeep { at, tris: first, stretch: vec![0.0; m] }
    }

    /// RootKeep.apply: the share kept of each root on the character into `quat`'s w (4 a root)
    pub fn apply(&mut self, bind: &Bound, tri: &[u32], bpos: &[f32], cpos: &[f32], quat: &mut [f32]) {
        let (mut ab, mut ac) = (0.0f64, 0.0f64);
        for s in 0..self.tris.len() {
            let f = self.tris[s] as usize;
            let (i, j, k) = (tri[f] as usize, tri[f + 1] as usize, tri[f + 2] as usize);
            let b = area2(bpos, i, j, k);
            let c = area2(cpos, i, j, k);
            self.stretch[s] = (if b > 0.0 { c / b } else { 1.0 }) as f32;
            ab += b;
            ac += c;
        }
        let whole = if ab > 0.0 { (ac / ab) * ROOTS_OVER } else { 1.0 };
        for r in 0..bind.count {
            let s = self.at[r];
            let x = if s < 0 { 1.0 } else { min(1.0, self.stretch[s as usize] as f64 / whole) };
            if let Some(y) = quat.get_mut(r * 4 + 3) {
                *y = x as f32;
            }
        }
    }
}
