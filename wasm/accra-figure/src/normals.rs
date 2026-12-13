//! The far level's own normals (figure.ts farNormals): area-weighted over its triangles, summed into a Float32Array a
//! corner at a time in the triangles' order, then each made unit by V8's Math.hypot (a zero sum left 0). The same
//! answer to the bit, made only over the render vertices the far level has: the others are 0 in the TypeScript's
//! (its fill) and stay 0 here, never written.

use crate::js::*;

/// the runs of the vertices a far index reaches, in floats of a 3-wide array ([start, count] pairs), gaps of 8
/// vertices or fewer closed (their sums 0, as the TypeScript's)
pub fn runs_of(ix: &[u32], vertices: usize) -> Vec<u32> {
    let mut on = vec![false; vertices];
    for &v in ix {
        if (v as usize) < vertices {
            on[v as usize] = true;
        }
    }
    let mut runs = Vec::new();
    let mut v = 0;
    while v < vertices {
        if !on[v] {
            v += 1;
            continue;
        }
        let mut last = v;
        let mut u = v + 1;
        while u < vertices && u - last <= 9 {
            if on[u] {
                last = u;
            }
            u += 1;
        }
        runs.push(3 * v as u32);
        runs.push(3 * (last - v + 1) as u32);
        v = last + 1;
    }
    runs
}

/// the normals into `n` (whose floats in `runs` are made here: zeroed, summed, made unit) from the positions `p`; the
/// corners `ix` give are float offsets into `p` and `n` (3 a vertex: None one past either, read NaN and never written)
pub fn far_normals_at(p: &[f32], ix: &[Option<usize>], n: &mut [f32], runs: &[u32]) {
    for r in runs.chunks_exact(2) {
        let (s, c) = (r[0] as usize, r[1] as usize);
        n[s..s + c].iter_mut().for_each(|x| *x = 0.0);
    }
    let corner = |t: usize| ix.get(t).copied().flatten();
    let mut t = 0;
    while t < ix.len() {
        let (i, j, k) = (corner(t), corner(t + 1), corner(t + 2));
        let g = |c: Option<usize>, a: usize| c.and_then(|c| c.checked_add(a)).map_or(f64::NAN, |c| at32(p, c));
        let (ux, uy, uz) = (g(j, 0) - g(i, 0), g(j, 1) - g(i, 1), g(j, 2) - g(i, 2));
        let (vx, vy, vz) = (g(k, 0) - g(i, 0), g(k, 1) - g(i, 1), g(k, 2) - g(i, 2));
        let (nx, ny, nz) = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        for c in [i, j, k].into_iter().flatten() {
            for (a, d) in [nx, ny, nz].into_iter().enumerate() {
                if let Some(e) = c.checked_add(a).and_then(|q| n.get_mut(q)) {
                    *e = (*e as f64 + d) as f32;
                }
            }
        }
        t += 3;
    }
    for r in runs.chunks_exact(2) {
        let (s, c) = (r[0] as usize, r[1] as usize);
        let mut q = s;
        while q < s + c {
            let (x, y, z) = (n[q] as f64, n[q + 1] as f64, n[q + 2] as f64);
            // (a zero sum or a NaN one: the TypeScript's hypot is 0 or NaN, not over 0, and leaves it)
            let l = hypot3(x, y, z);
            if l > 0.0 {
                n[q] = (x / l) as f32;
                n[q + 1] = (y / l) as f32;
                n[q + 2] = (z / l) as f32;
            }
            q += 3;
        }
    }
}

/// far_normals_at over whole arrays (`ix` render vertices)
pub fn far_normals(p: &[f32], ix: &[u32], n: &mut [f32], runs: &[u32]) {
    let at: Vec<Option<usize>> = ix.iter().map(|&v| (v as usize).checked_mul(3)).collect();
    far_normals_at(p, &at, n, runs);
}

/// A far level's normals kept packed: its runs' floats one after another (`packed`), its corners as offsets into
/// them; the page copies the positions' runs in and the normals' out (a few hundred vertices, not the body's every)
pub struct Packed {
    /// [start, count, packed start] a run, in floats
    pub runs: Vec<u32>,
    pub at: Vec<Option<usize>>,
    pub p: Vec<f32>,
    pub n: Vec<f32>,
    /// the runs over the packed arrays (start, count)
    pub own: Vec<u32>,
}
pub fn packed(ix: &[u32], vertices: usize) -> Packed {
    let r = runs_of(ix, vertices);
    let mut runs = Vec::with_capacity(r.len() / 2 * 3);
    let mut own = Vec::with_capacity(r.len());
    let mut base = vec![u32::MAX; vertices];
    let mut k = 0u32;
    for x in r.chunks_exact(2) {
        runs.extend_from_slice(&[x[0], x[1], k]);
        own.extend_from_slice(&[k, x[1]]);
        for v in (x[0] / 3)..((x[0] + x[1]) / 3) {
            base[v as usize] = k + 3 * (v - x[0] / 3);
        }
        k += x[1];
    }
    // (a corner past the body: the TypeScript reads it NaN and writes nothing; one in the body is in a run)
    let at = ix.iter().map(|&v| base.get(v as usize).filter(|&&b| b != u32::MAX).map(|&b| b as usize)).collect();
    Packed { runs, at, p: vec![0.0; k as usize], n: vec![0.0; k as usize], own }
}
