//! The city's grass patches for the editor's picking (src/editor/grassPatches.ts, moved 17 Dec 2026): the patch under a
//! cell (`Patches`, its buckets built once a load), a patch's outline from its cells (`patch_ring`: traced, cut, simplified),
//! how full of grass a large patch's ground is (`patch_fill`). (The nearest road or bridge line to a deleted area stays
//! TypeScript: the lines handed over after each edit cost more than the loop, and a delete is an edit; 17 Dec bench.) Value for value with the TypeScript (which `?turf=ts` still runs): JavaScript's Math.hypot and
//! toFixed copied exactly, maps walked in the order their keys were first met.
use wasm_bindgen::prelude::*;

/// V8's Math.hypot of two (src/builtins/math.tq: the largest taken out, the squares summed with Kahan's compensation)
pub(crate) fn js_hypot(a: f64, b: f64) -> f64 {
    let v = [a.abs(), b.abs()];
    let mut max = 0.0f64;
    let mut nan = false;
    for &x in &v {
        if x.is_nan() { nan = true; } else if x > max { max = x; }
    }
    if max == f64::INFINITY { return f64::INFINITY; }
    if nan { return f64::NAN; }
    if max == 0.0 { return 0.0; }
    let (mut sum, mut comp) = (0.0f64, 0.0f64);
    for &x in &v {
        let n = x / max;
        let s = n * n - comp;
        let p = sum + s;
        comp = (p - sum) - s;
        sum = p;
    }
    sum.sqrt() * max
}

/// `+x.toFixed(d)`: the exact value rounded to d decimals, halves away from zero (ECMA-262: the larger n of a tie, on
/// the magnitude), then the nearest double to that decimal
pub(crate) fn to_fixed(x: f64, d: u32) -> f64 {
    if !x.is_finite() || x == 0.0 { return x; }
    let p = 10i128.pow(d);
    let bits = x.abs().to_bits();
    let ex = ((bits >> 52) & 0x7ff) as i32;
    let frac = (bits & ((1u64 << 52) - 1)) as i128;
    let (m, e) = if ex == 0 { (frac, -1074) } else { (frac | (1i128 << 52), ex - 1075) };
    let q: i128 = if e >= 0 {
        if e > 40 { return x; }
        (m * p) << e
    } else {
        let sh = -e;
        if sh >= 120 { 0 } else {
            let n = m * p;
            let q = n >> sh;
            let r = n - (q << sh);
            if 2 * r >= (1i128 << sh) { q + 1 } else { q }
        }
    };
    let v = q as f64 / p as f64;
    if x < 0.0 { -v } else { v }
}

fn holds(q: &[[f64; 2]], x: f64, y: f64) -> bool {
    let mut inside = false;
    let n = q.len();
    let mut j = n.wrapping_sub(1);
    for i in 0..n {
        let ([xi, yi], [xj, yj]) = (q[i], q[j]);
        if (yi > y) != (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi { inside = !inside; }
        j = i;
    }
    inside
}

fn cut_corners(q: &[[f64; 2]]) -> Vec<[f64; 2]> {
    let n = q.len();
    (0..n).map(|i| { let ([x, y], [nx, ny]) = (q[i], q[(i + 1) % n]); [(x + nx) / 2.0, (y + ny) / 2.0] }).collect()
}

fn simplify(q: &[[f64; 2]], tol: f64) -> Vec<[f64; 2]> {
    if q.len() <= 4 { return q.to_vec(); }
    let (a, mut b, mut far) = (0usize, 0usize, -1.0f64);
    for (i, p) in q.iter().enumerate() {
        let (ex, ey) = (p[0] - q[0][0], p[1] - q[0][1]);
        let d = ex * ex + ey * ey;
        if d > far { far = d; b = i; }
    }
    let mut keep = vec![false; q.len()];
    keep[a] = true;
    keep[b] = true;
    // (the points from i to j round the ring, j after i; a stack in place of the TypeScript's recursion, in its order)
    let mut todo: Vec<(usize, usize)> = vec![(b, a), (a, b)];
    let len = q.len();
    while let Some((i, j)) = todo.pop() {
        let n = (j + len - i) % len;
        if n < 2 { continue; }
        let ([ax, ay], [bx, by]) = (q[i], q[j]);
        let (ex, ey) = (bx - ax, by - ay);
        let l0 = js_hypot(ex, ey);
        let l = if l0 == 0.0 || l0.is_nan() { 1e-9 } else { l0 };
        let (mut worst, mut w) = (-1.0f64, usize::MAX);
        for s in 1..n {
            let k = (i + s) % len;
            let d = ((q[k][0] - ax) * ey - (q[k][1] - ay) * ex).abs() / l;
            if d > worst { worst = d; w = k; }
        }
        if worst > tol { keep[w] = true; todo.push((w, j)); todo.push((i, w)); }
    }
    q.iter().zip(&keep).filter(|(_, &k)| k).map(|(p, _)| *p).collect()
}

/// A patch's outline from its cells (runs: row, first, past the last): the edges between its cells and others traced
/// into loops, the loop round its largest stretch kept (or the largest round `at`, x then y, if given), its steps cut
/// twice, simplified by its size to at most 300 nodes, each to two decimals; x, y pairs
#[wasm_bindgen]
pub fn patch_ring(runs: &[u16], x0: f64, y1: f64, cell: f64, min_tol: f64, at: &[f64]) -> Vec<f64> {
    const W: i64 = 65536;
    const MAX_NODES: usize = 300;
    const NONE: u32 = u32::MAX;
    let n = runs.len() / 3;
    if n == 0 { return Vec::new(); }
    // the box of the runs' corners: rows and corners kept in arrays over it (no hashing), in the order first met
    let (mut ja, mut jb, mut ia, mut ib) = (i64::MAX, i64::MIN, i64::MAX, i64::MIN);
    for s in 0..n {
        let (j, a, b) = (runs[s * 3] as i64, runs[s * 3 + 1] as i64, runs[s * 3 + 2] as i64);
        ja = ja.min(j); jb = jb.max(j); ia = ia.min(a); ib = ib.max(b);
    }
    let nr = (jb - ja + 1) as usize;
    // the runs by row (counting sort, the order within a row kept) and the rows in the order first met
    let mut cnt = vec![0u32; nr + 1];
    let mut order: Vec<i64> = Vec::new();
    for s in 0..n {
        let r = (runs[s * 3] as i64 - ja) as usize;
        if cnt[r + 1] == 0 { order.push(runs[s * 3] as i64); }
        cnt[r + 1] += 1;
    }
    for r in 0..nr { cnt[r + 1] += cnt[r]; }
    let mut fill = cnt[..nr].to_vec();
    let mut by_row = vec![(0i64, 0i64); n];
    for s in 0..n {
        let r = (runs[s * 3] as i64 - ja) as usize;
        by_row[fill[r] as usize] = (runs[s * 3 + 1] as i64, runs[s * 3 + 2] as i64);
        fill[r] += 1;
    }
    let row_of = |j: i64| -> &[(i64, i64)] {
        if j < ja || j > jb { return &[]; }
        let r = (j - ja) as usize;
        &by_row[cnt[r] as usize..cnt[r + 1] as usize]
    };
    // corners (i, j), i in ia..=ib, j in ja..=jb + 1: each its edges out, in the order made
    let cw = (ib - ia + 1) as usize;
    let mut slot = vec![NONE; cw * (nr + 1)];
    let corner = |i: i64, j: i64| (j - ja) as usize * cw + (i - ia) as usize;
    let mut keys: Vec<i64> = Vec::new();
    let mut outs: Vec<[u32; 4]> = Vec::new();
    let mut out_n: Vec<u8> = Vec::new();
    let mut ends: Vec<i64> = Vec::new();
    let mut edge = |i0: i64, j0: i64, i1: i64, j1: i64| {
        let c = corner(i0, j0);
        if slot[c] == NONE { slot[c] = keys.len() as u32; keys.push(j0 * W + i0); outs.push([NONE; 4]); out_n.push(0); }
        let q = slot[c] as usize;
        outs[q][out_n[q] as usize] = ends.len() as u32;
        out_n[q] += 1;
        ends.push(j1 * W + i1);
    };
    let minus = |a: i64, b: i64, other: &[(i64, i64)], out: &mut Vec<(i64, i64)>| {
        out.clear();
        let mut x = a;
        for &(c, d) in other {
            if d <= x || c >= b { continue; }
            if c > x { out.push((x, c)); }
            x = x.max(d);
        }
        if x < b { out.push((x, b)); }
    };
    let mut gaps: Vec<(i64, i64)> = Vec::new();
    for &j in &order {
        for &(a, b) in row_of(j) {
            edge(a, j, a, j + 1);
            edge(b, j + 1, b, j);
            minus(a, b, row_of(j - 1), &mut gaps);
            for &(c, d) in &gaps { edge(d, j, c, j); }
            minus(a, b, row_of(j + 1), &mut gaps);
            for &(c, d) in &gaps { edge(c, j + 1, d, j + 1); }
        }
    }
    let slot_of = |k: i64| -> u32 {
        let (i, j) = (k % W, k / W);
        if i < ia || i > ib || j < ja || j > jb + 1 { NONE } else { slot[corner(i, j)] }
    };
    let mut used = vec![false; ends.len()];
    let (mut best, mut best_a): (Vec<[f64; 2]>, f64) = (Vec::new(), 0.0);
    let (mut round, mut round_a): (Option<Vec<[f64; 2]>>, f64) = (None, 0.0);
    let at = if at.len() >= 2 { Some((at[0], at[1])) } else { None };
    for fi in 0..keys.len() {
        let k0 = keys[fi];
        for li in 0..out_n[fi] as usize {
            let e0 = outs[fi][li] as usize;
            if used[e0] { continue; }
            let mut lp: Vec<[f64; 2]> = Vec::new();
            let (mut e, mut k) = (e0, k0);
            for _guard in 0..=ends.len() {
                used[e] = true;
                lp.push([x0 + (k % W) as f64 * cell, y1 - (k / W) as f64 * cell]);
                k = ends[e];
                let sl = slot_of(k);
                let next = if sl == NONE { None } else { let q = sl as usize; outs[q][..out_n[q] as usize].iter().map(|&x| x as usize).find(|&x| !used[x]) };
                match next { Some(x) => e = x, None => break }
            }
            let mut a = 0.0f64;
            let m = lp.len();
            let mut p = m.wrapping_sub(1);
            for i in 0..m {
                a += (lp[p][0] - lp[i][0]) * (lp[p][1] + lp[i][1]);
                p = i;
            }
            a /= 2.0;
            if let Some((ax, ay)) = at {
                if a > round_a && holds(&lp, ax, ay) { round_a = a; round = Some(lp.clone()); }
            }
            if a > best_a { best_a = a; best = lp; }
        }
    }
    if let Some(r) = round { best = r; best_a = round_a; }
    let flat = |q: &[[f64; 2]]| q.iter().flat_map(|p| [p[0], p[1]]).collect::<Vec<f64>>();
    if best.len() < 3 { return flat(&best); }
    let smooth = cut_corners(&cut_corners(&best));
    let mut tol = (if min_tol.is_nan() { 3.0 } else { min_tol }).max(best_a.sqrt() / 100.0);
    let mut out = simplify(&smooth, tol);
    while out.len() > MAX_NODES { tol *= 1.5; out = simplify(&smooth, tol); }
    out.iter().flat_map(|p| [to_fixed(p[0], 2), to_fixed(p[1], 2)]).collect()
}

/// How full of grass a patch's ground is: its cells (runs) sampled, at most about 3000, each class's weight (`weights`
/// by the class, the low four bits), averaged, to three decimals. `rect`: the class grid's cells under the runs, `rw`
/// wide from column `i0` and row `j0` (the grid `gw` x `gh` cells of 10 m, its west and north edges `gx0`, `gy1`)
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn patch_fill(runs: &[u16], x0: f64, y1: f64, cell: f64, weights: &[f64], rect: &[u8], i0: i32, j0: i32, rw: i32, gw: i32, gh: i32, gx0: f64, gy1: f64) -> f64 {
    let n = runs.len() / 3;
    let mut cells = 0u64;
    for s in 0..n { cells += (runs[s * 3 + 2] as i64 - runs[s * 3 + 1] as i64) as u64; }
    let step = 1u64.max(cells / 3000);
    let (mut sum, mut k, mut c) = (0.0f64, 0u64, 0u64);
    for s in 0..n {
        let j = runs[s * 3] as f64;
        for i in runs[s * 3 + 1]..runs[s * 3 + 2] {
            let cc = c;
            c += 1;
            if cc % step != 0 { continue; }
            let (x, y) = (x0 + (i as f64 + 0.5) * cell, y1 - (j + 0.5) * cell);
            // (main.ts groundClassAt: the cell under the point, null off the grid)
            let gi = ((x - gx0) / 10.0).floor() as i64;
            let gj = ((gy1 - y) / 10.0).floor() as i64;
            let v = if gi < 0 || gj < 0 || gi >= gw as i64 || gj >= gh as i64 { 0.0 } else {
                let (r, c) = (gj - j0 as i64, gi - i0 as i64);
                if r < 0 || c < 0 || c >= rw as i64 { 0.0 } else {
                    match rect.get((r * rw as i64 + c) as usize) { Some(&cls) => weights.get((cls & 15) as usize).copied().unwrap_or(0.0), None => 0.0 }
                }
            };
            sum += v;
            k += 1;
        }
    }
    if k > 0 { to_fixed(sum / k as f64, 3) } else { 0.0 }
}

/// the patch file's patches for the patch under a cell: their boxes in buckets of 64 x 64 cells (built once a load),
/// their runs
#[wasm_bindgen]
pub struct Patches { w: i32, h: i32, bw: i32, boxes: Vec<u16>, start: Vec<u32>, runs: Vec<u16>, b_start: Vec<u32>, b_list: Vec<u32> }

#[wasm_bindgen]
impl Patches {
    /// `boxes`: each patch's cells' box (i0, j0, i1, j1); `start`: where each patch's runs begin, and the end
    #[wasm_bindgen(constructor)]
    pub fn new(w: i32, h: i32, boxes: &[u16], start: &[u32], runs: &[u16]) -> Patches {
        let n = boxes.len() / 4;
        let (bw, bh) = ((w + 63) / 64, (h + 63) / 64);
        let nb = (bw * bh) as usize;
        let mut count = vec![0u32; nb + 1];
        let each = |k: usize, f: &mut dyn FnMut(usize)| {
            for by in (boxes[k * 4 + 1] >> 6)..=(boxes[k * 4 + 3] >> 6) {
                for bx in (boxes[k * 4] >> 6)..=(boxes[k * 4 + 2] >> 6) { f(by as usize * bw as usize + bx as usize); }
            }
        };
        for k in 0..n { each(k, &mut |b| count[b + 1] += 1); }
        for b in 0..nb { count[b + 1] += count[b]; }
        let mut list = vec![0u32; count[nb] as usize];
        let mut fill = count[..nb].to_vec();
        for k in 0..n { each(k, &mut |b| { list[fill[b] as usize] = k as u32; fill[b] += 1; }); }
        Patches { w, h, bw, boxes: boxes.to_vec(), start: start.to_vec(), runs: runs.to_vec(), b_start: count, b_list: list }
    }

    /// the patch over cell (i, j) of the class grid (-1: none)
    pub fn at(&self, i: i32, j: i32) -> i32 {
        if i < 0 || j < 0 || i >= self.w || j >= self.h { return -1; }
        let b = ((j >> 6) * self.bw + (i >> 6)) as usize;
        for q in self.b_start[b]..self.b_start[b + 1] {
            let k = self.b_list[q as usize] as usize;
            let o = k * 4;
            let bx = &self.boxes[o..o + 4];
            if i < bx[0] as i32 || i > bx[2] as i32 || j < bx[1] as i32 || j > bx[3] as i32 { continue; }
            let r = &self.runs;
            let e = self.start[k + 1] as usize;
            let (mut lo, mut hi) = (self.start[k] as usize, e);
            while lo < hi { let m = (lo + hi) >> 1; if (r[m * 3] as i32) < j { lo = m + 1; } else { hi = m; } }
            let mut s = lo;
            while s < e && r[s * 3] as i32 == j {
                if i >= r[s * 3 + 1] as i32 && i < r[s * 3 + 2] as i32 { return k as i32; }
                s += 1;
            }
        }
        -1
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn to_fixed_as_javascript() {
        assert_eq!(to_fixed(12.125, 2), 12.13);
        assert_eq!(to_fixed(-12.125, 2), -12.13);
        assert_eq!(to_fixed(1.005, 2), 1.0);     // (1.005 is below the tie in binary)
        assert_eq!(to_fixed(0.0004, 3), 0.0);
        assert_eq!(to_fixed(0.6666666, 3), 0.667);
    }

    #[test]
    fn a_square_patch_is_outlined() {
        let runs: Vec<u16> = vec![0, 0, 3, 1, 0, 3, 2, 0, 3];
        let r = patch_ring(&runs, 0.0, 30.0, 10.0, f64::NAN, &[]);
        assert!(r.len() >= 6);
        let p = Patches::new(10, 10, &[0, 0, 2, 2], &[0, 3], &runs);
        assert_eq!(p.at(1, 1), 0);
        assert_eq!(p.at(5, 5), -1);
    }
}
