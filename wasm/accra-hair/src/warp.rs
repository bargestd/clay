//! fit.ts HeadWarp (the cards' warp: base head -> character through the anchors, a polyharmonic radial basis solved
//! densely and sampled once on a lattice) and warpCards, ported bit for bit:
//! - the solve is fit.ts `solve` as written: Gaussian elimination with partial pivoting in f64, the same order of every
//!   operation (its row updates are element by element, so the compiler's vector form of them is the same bits);
//! - the lattice: every node's displacement is its affine part, then each anchor's `B * r` added in the anchors' order,
//!   as the TypeScript adds them; here a row of nodes at a time (the anchors outermost, the row's nodes innermost: each
//!   node's own sum in the same order, the row's nodes side by side for the compiler's vectors), stored to f32 as the
//!   Float32Array does;
//! - `read` is the TypeScript's trilinear read with JavaScript's Math.min/max (NaN through), a NaN point (or anything
//!   past the lattice) reading NaN as `undefined` does;
//! - warpCards turns the normal and the strand's direction by the Jacobian, V8's hypot, Math.round, ToInt8.
use crate::js::{at32, hypot3, max, min, or, or1, round, to_i8};

/// the lattice's box in his head space (fit.ts BOX_MIN, BOX_MAX) and its step (CELL, m)
const BOX_MIN: [f64; 3] = [-0.32, -0.62, -0.34];
const BOX_MAX: [f64; 3] = [0.32, 0.26, 0.26];
const CELL: f64 = 0.02;

/// fit.ts solve: A x = B in place for m right-hand sides; A n × n row-major, B n × m
pub fn solve(a: &mut [f64], b: &mut [f64], n: usize, m: usize) {
    for c in 0..n {
        let mut p = c;
        let mut best = a[c * n + c].abs();
        for r in c + 1..n {
            let v = a[r * n + c].abs();
            if v > best {
                best = v;
                p = r;
            }
        }
        if p != c {
            for k in 0..n {
                a.swap(c * n + k, p * n + k);
            }
            for k in 0..m {
                b.swap(c * m + k, p * m + k);
            }
        }
        let d = or(a[c * n + c], 1e-12);
        let (top, rest) = a.split_at_mut((c + 1) * n);
        let pivot = &top[c * n + c..c * n + n];
        for r in c + 1..n {
            let row = &mut rest[(r - c - 1) * n..(r - c) * n];
            let f = row[c] / d;
            if f == 0.0 {
                continue;
            }
            for (x, &y) in row[c..n].iter_mut().zip(pivot) {
                *x -= f * y;
            }
            for k in 0..m {
                let y = b[c * m + k];
                b[r * m + k] -= f * y;
            }
        }
    }
    for c in (0..n).rev() {
        for k in 0..m {
            let mut s = b[c * m + k];
            for j in c + 1..n {
                s -= a[c * n + j] * b[j * m + k];
            }
            b[c * m + k] = s / or(a[c * n + c], 1e-12);
        }
    }
}

/// fit.ts HeadWarp
pub struct Warp {
    /// the lattice's displacement (base place -> character place), 3 a node
    grid: Vec<f32>,
    nx: usize,
    ny: usize,
    nz: usize,
    min: [f64; 3],
    cell: f64,
    /// the hair head's fit (json.fit: scale, offset)
    s: f64,
    f: [f64; 3],
    /// the point and the Jacobian (rows) last read
    pub at: [f64; 3],
    pub j: [f64; 9],
}

impl Warp {
    /// `src` the anchors' base places, `dst` the same vertices on the character (3 a vertex); `s`, `f` the hair head's
    /// fit. `a`, `b` scratch for the solve (kept by the caller between warps)
    pub fn new(s: f64, f: [f64; 3], src: &[f32], dst: &[f32], a: &mut Vec<f64>, b: &mut Vec<f64>) -> Warp {
        let n = src.len() / 3;
        let nn = n + 4;
        a.clear();
        a.resize(nn * nn, 0.0);
        b.clear();
        b.resize(nn * 3, 0.0);
        for i in 0..n {
            let (xi, yi, zi) = (src[i * 3] as f64, src[i * 3 + 1] as f64, src[i * 3 + 2] as f64);
            for j in 0..n {
                a[i * nn + j] = hypot3(xi - src[j * 3] as f64, yi - src[j * 3 + 1] as f64, zi - src[j * 3 + 2] as f64);
            }
            let row = [xi, yi, zi, 1.0];
            for k in 0..4 {
                a[i * nn + n + k] = row[k];
                a[(n + k) * nn + i] = row[k];
            }
            for q in 0..3 {
                b[i * 3 + q] = at32(dst, i * 3 + q) - src[i * 3 + q] as f64;
            }
        }
        solve(a, b, nn, 3);
        // (fromHead of the box's corners)
        let lo = [(BOX_MIN[0] - f[0]) / s, (BOX_MIN[1] - f[1]) / s, (BOX_MIN[2] - f[2]) / s];
        let hi = [(BOX_MAX[0] - f[0]) / s, (BOX_MAX[1] - f[1]) / s, (BOX_MAX[2] - f[2]) / s];
        let cell = CELL / s;
        let dim = |q: usize| (((hi[q] - lo[q]) / cell).ceil() + 1.0) as usize;
        let (nx, ny, nz) = (dim(0), dim(1), dim(2));
        let mut grid = vec![0.0f32; nx * ny * nz * 3];
        // (the anchors by axis, and the solve's weights: its affine part last)
        let sx: Vec<f64> = (0..n).map(|c| src[c * 3] as f64).collect();
        let sy: Vec<f64> = (0..n).map(|c| src[c * 3 + 1] as f64).collect();
        let sz: Vec<f64> = (0..n).map(|c| src[c * 3 + 2] as f64).collect();
        let (bx, by, bz) = (&b[..], &b[..], &b[..]);
        let aff = |q: usize| [b[n * 3 + q], b[(n + 1) * 3 + q], b[(n + 2) * 3 + q], b[(n + 3) * 3 + q]];
        let (ax, ay, az) = (aff(0), aff(1), aff(2));
        let xs: Vec<f64> = (0..nx).map(|i| lo[0] + i as f64 * cell).collect();
        let mut dx = vec![0.0f64; nx];
        let mut dy = vec![0.0f64; nx];
        let mut dz = vec![0.0f64; nx];
        let mut o = 0;
        for k in 0..nz {
            let z = lo[2] + k as f64 * cell;
            for jj in 0..ny {
                let y = lo[1] + jj as f64 * cell;
                for i in 0..nx {
                    let x = xs[i];
                    dx[i] = ax[0] * x + ax[1] * y + ax[2] * z + ax[3];
                    dy[i] = ay[0] * x + ay[1] * y + ay[2] * z + ay[3];
                    dz[i] = az[0] * x + az[1] * y + az[2] * z + az[3];
                }
                for c in 0..n {
                    let (ey, ez) = (y - sy[c], z - sz[c]);
                    let (eyy, ezz) = (ey * ey, ez * ez);
                    let (wx, wy, wz) = (bx[c * 3], by[c * 3 + 1], bz[c * 3 + 2]);
                    let scx = sx[c];
                    for i in 0..nx {
                        let ex = xs[i] - scx;
                        let r = (ex * ex + eyy + ezz).sqrt();
                        dx[i] += wx * r;
                        dy[i] += wy * r;
                        dz[i] += wz * r;
                    }
                }
                for i in 0..nx {
                    grid[o] = dx[i] as f32;
                    grid[o + 1] = dy[i] as f32;
                    grid[o + 2] = dz[i] as f32;
                    o += 3;
                }
            }
        }
        Warp { grid, nx, ny, nz, min: lo, cell, s, f, at: [0.0; 3], j: [0.0; 9] }
    }

    /// HeadWarp.read: a point of his head space onto the character: `at` its place there, `j` the warp's Jacobian
    #[inline]
    pub fn read(&mut self, hx: f64, hy: f64, hz: f64) {
        let (s, f) = (self.s, self.f);
        let (x, y, z) = ((hx - f[0]) / s, (hy - f[1]) / s, (hz - f[2]) / s);
        let c = self.cell;
        let fx = min(max((x - self.min[0]) / c, 0.0), self.nx as f64 - 1.001);
        let fy = min(max((y - self.min[1]) / c, 0.0), self.ny as f64 - 1.001);
        let fz = min(max((z - self.min[2]) / c, 0.0), self.nz as f64 - 1.001);
        let (i, j, k) = (fx.floor(), fy.floor(), fz.floor());
        let (u, v, w) = (fx - i, fy - j, fz - k);
        let (sx, sy, sz) = (3usize, self.nx * 3, self.nx * self.ny * 3);
        let p = [x, y, z];
        // (a NaN cell reads undefined everywhere: NaN through all of it; an index before the lattice's start, too)
        if i.is_nan() || j.is_nan() || k.is_nan() {
            self.at = [f64::NAN; 3];
            self.j = [f64::NAN; 9];
            return;
        }
        let b = (i * sx as f64 + j * sy as f64 + k * sz as f64) as i64;
        let g = &self.grid;
        let rd = |o: usize| if b < 0 && ((-b) as usize) > o { f64::NAN } else { at32(g, (b + o as i64) as usize) };
        for a in 0..3 {
            let (c000, c100, c010, c110) = (rd(a), rd(sx + a), rd(sy + a), rd(sx + sy + a));
            let (c001, c101, c011, c111) = (rd(sz + a), rd(sx + sz + a), rd(sy + sz + a), rd(sx + sy + sz + a));
            self.at[a] = p[a] + (1.0 - w) * ((1.0 - v) * ((1.0 - u) * c000 + u * c100) + v * ((1.0 - u) * c010 + u * c110))
                + w * ((1.0 - v) * ((1.0 - u) * c001 + u * c101) + v * ((1.0 - u) * c011 + u * c111));
            self.j[a * 3] = (if a == 0 { 1.0 } else { 0.0 })
                + ((1.0 - w) * ((1.0 - v) * (c100 - c000) + v * (c110 - c010)) + w * ((1.0 - v) * (c101 - c001) + v * (c111 - c011))) / c;
            self.j[a * 3 + 1] = (if a == 1 { 1.0 } else { 0.0 })
                + ((1.0 - w) * ((1.0 - u) * (c010 - c000) + u * (c110 - c100)) + w * ((1.0 - u) * (c011 - c001) + u * (c111 - c101))) / c;
            self.j[a * 3 + 2] = (if a == 2 { 1.0 } else { 0.0 })
                + ((1.0 - v) * ((1.0 - u) * (c001 - c000) + u * (c101 - c100)) + v * ((1.0 - u) * (c011 - c010) + u * (c111 - c110))) / c;
        }
    }
}

/// fit.ts warpCards: the cards' vertices onto the character: places, and the normal and the strand's direction (i8,
/// w kept)
pub fn warp_cards(warp: &mut Warp, pos: &[f32], nrm: &[i8], tan: &[i8], out_pos: &mut [f32], out_nrm: &mut [i8], out_tan: &mut [i8]) {
    let n = pos.len() / 3;
    for v in 0..n {
        warp.read(pos[v * 3] as f64, pos[v * 3 + 1] as f64, pos[v * 3 + 2] as f64);
        out_pos[v * 3] = warp.at[0] as f32;
        out_pos[v * 3 + 1] = warp.at[1] as f32;
        out_pos[v * 3 + 2] = warp.at[2] as f32;
        turn(&warp.j, nrm, out_nrm, v);
        turn(&warp.j, tan, out_tan, v);
    }
}

/// warpCards' turn: a direction (i8, 4 a vertex) by the Jacobian, normalised, back to i8; its w kept
#[inline]
fn turn(jm: &[f64; 9], src: &[i8], out: &mut [i8], v: usize) {
    // (an Int8Array read past its end is undefined: NaN, stored as 0)
    let rd = |i: usize| src.get(i).map_or(f64::NAN, |&x| x as f64);
    let (x, y, z) = (rd(v * 4), rd(v * 4 + 1), rd(v * 4 + 2));
    let a = jm[0] * x + jm[1] * y + jm[2] * z;
    let b = jm[3] * x + jm[4] * y + jm[5] * z;
    let c = jm[6] * x + jm[7] * y + jm[8] * z;
    let l = or1(hypot3(a, b, c));
    if let Some(o) = out.get_mut(v * 4..v * 4 + 4) {
        o[0] = to_i8(round((a / l) * 127.0));
        o[1] = to_i8(round((b / l) * 127.0));
        o[2] = to_i8(round((c / l) * 127.0));
        o[3] = to_i8(rd(v * 4 + 3));
    }
}
