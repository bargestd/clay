//! Bare ground left in a road by a reshaped kerb, found on a fine grid (src/gen/roads.ts kerbFills; Rust since 20 Dec
//! 2026, bit for bit). Kobina, 3 Dec 2026: "places where I reshaped the curbs ... revealed dirt below instead of the
//! tarred road continuing". A kerb moved away from its carriageway leaves a strip of ground between them; a kerb nose
//! pulled back leaves the island's tip standing in the junction. Neither is bounded by anything the generator knows as a
//! shape, and kerbs are dragged, extended, reversed and redrawn, so the old and new lines cannot be paired. On a 0.2 m
//! grid round the edited kerbs: the surfaces and every kerb as it now stands are laid in, and each piece of bare ground
//! the kerbs and surfaces close off is a pocket. A pocket that meets the carriageway with no kerb between, touches where
//! an edited kerb used to stand, and is closed off (not the open land behind the kerbs) is road. Runs once a chunk build,
//! only where kerbs were edited.
use super::poly::{area, hi, in_rings, lo, Rings};
use crate::walls::hyp;

const CELL: f64 = 0.2;
/// a grid of this many cells or more is not looked at (a box of some 400 x 400 m)
const MAX_CELLS: f64 = 4_000_000.0;
/// the most a pocket may be: larger bare ground is a plot, not something a kerb left
const MAX_AREA: f64 = 400.0;
const FREE: u8 = 0;
const ROAD: u8 = 1;
const OTHER: u8 = 2;
const KERB: u8 = 3;
const OUT: u8 = 4;

/// Staged: the box looked at (4), what is known (4: beyond it is open), the kerbs' width, how many surfaces, each 1 a
/// road, its layer and rings; every kerb line as it stands (rings; the stones stand to the right of each); where the
/// edited kerbs stood (rings). Out: how many pockets, each its layer and its rings
pub fn find(a: &[f64], out: &mut Vec<f64>) {
    out.push(0.0);
    let (bx0, by0) = (a[0], a[1]);
    let inside = &a[4..8];
    let kerb_w = a[8];
    let (nx, ny) = (((a[2] - bx0) / CELL).ceil(), ((a[3] - by0) / CELL).ceil());
    if nx < 3.0 || ny < 3.0 || nx * ny > MAX_CELLS { return; }
    let (nx, ny) = (nx as usize, ny as usize);
    let cx = |i: usize| bx0 + (i as f64 + 0.5) * CELL;
    let cy = |j: usize| by0 + (j as f64 + 0.5) * CELL;
    let (wide, high) = (nx as f64 - 1.0, ny as f64 - 1.0);
    let mut g = vec![FREE; nx * ny];
    let mut lay = vec![-1i16; nx * ny];
    for j in 0..ny {
        let y = cy(j);
        let gone = y < inside[1] || y > inside[3];
        for i in 0..nx { let x = cx(i); if gone || x < inside[0] || x > inside[2] { g[j * nx + i] = OUT; } }
    }
    // the surfaces, row by row (even-odd over each surface's rings)
    let mut k = 10;
    let mut xs: Vec<f64> = Vec::new();
    for _ in 0..a[9] as usize {
        let (road, layer) = (a[k] != 0.0, a[k + 1] as i16);
        k += 2;
        let r = Rings::read(a, &mut k);
        let (mut sy0, mut sy1) = (f64::INFINITY, f64::NEG_INFINITY);
        for p in r.v.chunks_exact(2) { sy0 = lo(sy0, p[1]); sy1 = hi(sy1, p[1]); }
        let (j0, j1) = (hi(0.0, ((sy0 - by0) / CELL).floor()), lo(high, ((sy1 - by0) / CELL).ceil()));
        if j0 > j1 { continue; }
        for j in j0 as usize..=j1 as usize {
            let y = cy(j);
            xs.clear();
            for r in r.each() {
                let m = r.len() / 2;
                if m == 0 { continue; }
                let mut b = m - 1;
                for a in 0..m {
                    let (ya, yb) = (r[2 * a + 1], r[2 * b + 1]);
                    if (ya > y) != (yb > y) { xs.push(r[2 * a] + ((y - ya) / (yb - ya)) * (r[2 * b] - r[2 * a])); }
                    b = a;
                }
            }
            accra_ground::small::sort_f64(&mut xs);
            for s in xs.chunks_exact(2) {
                let (i0, i1) = (hi(0.0, ((s[0] - bx0) / CELL - 0.5).ceil()), lo(wide, ((s[1] - bx0) / CELL - 0.5).floor()));
                if i0 > i1 { continue; }
                for o in j * nx + i0 as usize..=j * nx + i1 as usize {
                    if g[o] == OUT { continue; }
                    if road { g[o] = ROAD; lay[o] = layer; } else if g[o] != ROAD { g[o] = OTHER; }
                }
            }
        }
    }
    // the cells within `r` of a segment, each given its place and whether it is that near
    let within = |ax: f64, ay: f64, ex: f64, ey: f64, l2: f64, r: f64, f: &mut dyn FnMut(usize)| {
        let (i0, i1) = (hi(0.0, ((lo(ax, ax + ex) - r - bx0) / CELL).floor()), lo(wide, ((hi(ax, ax + ex) + r - bx0) / CELL).ceil()));
        let (j0, j1) = (hi(0.0, ((lo(ay, ay + ey) - r - by0) / CELL).floor()), lo(high, ((hi(ay, ay + ey) + r - by0) / CELL).ceil()));
        if i0 > i1 || j0 > j1 { return; }
        for j in j0 as usize..=j1 as usize { for i in i0 as usize..=i1 as usize {
            let (qx, qy) = (cx(i) - ax, cy(j) - ay);
            let t = if l2 > 0.0 { hi(0.0, lo(1.0, (qx * ex + qy * ey) / l2)) } else { 0.0 };
            let (dx, dy) = (qx - ex * t, qy - ey * t);
            if dx * dx + dy * dy <= r * r { f(j * nx + i); }
        } }
    };
    // the kerbs: their stones, from the line to kerb_w right of it, a little wider so no diagonal slips through
    let r = kerb_w / 2.0 + 0.08;
    for p in Rings::read(a, &mut k).each() {
        for q in 1..p.len() / 2 {
            let (dx, dy) = (p[2 * q] - p[2 * q - 2], p[2 * q + 1] - p[2 * q - 1]);
            let l = hyp(dx, dy);
            if l < 1e-6 { continue; }
            let (ox, oy) = ((dy / l) * kerb_w / 2.0, (-dx / l) * kerb_w / 2.0);
            within(p[2 * q - 2] + ox, p[2 * q - 1] + oy, dx, dy, l * l, r, &mut |o| if g[o] != OUT { g[o] = KERB; });
        }
    }
    // where edited kerbs stood (within 0.6 m)
    let mut near = vec![false; nx * ny];
    for p in Rings::read(a, &mut k).each() {
        for q in 1..p.len() / 2 {
            let (ax, ay) = (p[2 * q - 2], p[2 * q - 1]);
            let (ex, ey) = (p[2 * q] - ax, p[2 * q + 1] - ay);
            within(ax, ay, ex, ey, ex * ex + ey * ey, 0.6, &mut |o| near[o] = true);
        }
    }
    // the bare ground's pieces (4-connected)
    const STEP: [(i32, i32); 4] = [(1, 0), (-1, 0), (0, 1), (0, -1)];
    let beside = |o: usize, d: (i32, i32)| {
        let (i, j) = ((o % nx) as i32 + d.0, (o / nx) as i32 + d.1);
        (i >= 0 && j >= 0 && i < nx as i32 && j < ny as i32).then(|| j as usize * nx + i as usize)
    };
    let mut seen = vec![false; nx * ny];
    let (mut stack, mut cells): (Vec<u32>, Vec<u32>) = (Vec::new(), Vec::new());
    let mut votes: Vec<(i16, u32)> = Vec::new();
    for s0 in 0..nx * ny {
        if g[s0] != FREE || seen[s0] { continue; }
        let (mut open, mut wet, mut old) = (false, 0u32, false);
        votes.clear();
        cells.clear();
        stack.push(s0 as u32);
        seen[s0] = true;
        // (how far the piece reaches: its outline is looked for there alone)
        let mut b = [usize::MAX, usize::MAX, 0, 0];
        while let Some(o) = stack.pop() {
            let o = o as usize;
            cells.push(o as u32);
            let (i, j) = (o % nx, o / nx);
            b = [b[0].min(i), b[1].min(j), b[2].max(i), b[3].max(j)];
            if near[o] { old = true; }
            if i == 0 || j == 0 || i == nx - 1 || j == ny - 1 { open = true; }
            for d in STEP {
                let Some(q) = beside(o, d) else { continue };
                match g[q] {
                    OUT => open = true,
                    ROAD => {
                        wet += 1;
                        match votes.iter_mut().find(|v| v.0 == lay[q]) { Some(v) => v.1 += 1, None => votes.push((lay[q], 1)) }
                    }
                    FREE if !seen[q] => { seen[q] = true; stack.push(q as u32); }
                    _ => {}
                }
            }
        }
        if open || !old || wet as f64 * CELL < 1.0 || cells.len() as f64 * CELL * CELL > MAX_AREA { continue; }
        // the pocket, grown a cell into the carriageway and under the kerb beside it (so it meets both with no seam)
        let (wi, wj) = (b[0] - 1, b[1] - 1);
        let (wn, hn) = (b[2] + 2 - wi, b[3] + 2 - wj);
        let mut m = vec![false; wn * hn];
        let at = |o: usize| (o / nx - wj) * wn + o % nx - wi;
        for &o in &cells { m[at(o as usize)] = true; }
        for &o in &cells { for d in STEP { if let Some(q) = beside(o as usize, d) { if g[q] == ROAD || g[q] == KERB { m[at(q)] = true; } } } }
        let (mut layer, mut best) = (0, -1i64);
        for &(l, v) in &votes { if l >= 0 && v as i64 > best { best = v as i64; layer = l; } }
        let rings = trace(&m, wn, hn, wi, wj, bx0, by0);
        // outer rings (counter-clockwise) with the holes inside each
        for o in rings.iter().filter(|q| area(q) > 0.0) {
            let len = [o.len() as f64];
            let mine: Vec<&Vec<f64>> = rings.iter().filter(|h| area(h) < 0.0 && in_rings(h[0], h[1], Rings { len: &len, v: o })).collect();
            out[0] += 1.0;
            out.extend_from_slice(&[layer as f64, 1.0 + mine.len() as f64, o.len() as f64]);
            for h in &mine { out.push(h.len() as f64); }
            out.extend_from_slice(o);
            for h in mine { out.extend_from_slice(h); }
        }
    }
}

const NO: u32 = u32::MAX;
/// the outlines of a mask's cells (inside on the left: outer rings counter-clockwise, holes clockwise), simplified: the
/// mask is `nx` x `ny` cells of the grid, from its cell (wi, wj)
fn trace(m: &[bool], nx: usize, ny: usize, wi: usize, wj: usize, bx0: f64, by0: f64) -> Vec<Vec<f64>> {
    // directed cell edges keyed by their start corner (corner (i, j) = j * (nx + 1) + i); at most two leave a corner
    let w = nx + 1;
    let mut next = vec![[NO; 2]; w * (ny + 1)];
    let mut add = |a: usize, b: usize| { let s = &mut next[a]; if s[0] == NO { s[0] = b as u32; } else { s[1] = b as u32; } };
    for j in 0..ny { for i in 0..nx {
        if !m[j * nx + i] { continue; }
        if j == 0 || !m[(j - 1) * nx + i] { add(j * w + i, j * w + i + 1); }
        if i + 1 == nx || !m[j * nx + i + 1] { add(j * w + i + 1, (j + 1) * w + i + 1); }
        if j + 1 == ny || !m[(j + 1) * nx + i] { add((j + 1) * w + i + 1, (j + 1) * w + i); }
        if i == 0 || !m[j * nx + i - 1] { add((j + 1) * w + i, j * w + i); }
    } }
    let ij = |a: usize| ((a % w) as i64, (a / w) as i64);
    let mut rings = Vec::new();
    let mut pts = Vec::new();
    for s0 in 0..next.len() {
        while next[s0][0] != NO {
            pts.clear();
            let (mut a, mut prev) = (s0, usize::MAX);
            loop {
                // at a corner two edges leave (cells meeting only diagonally): turn left, round the cell just passed
                let mut k = 0;
                if next[a][1] != NO && prev != usize::MAX {
                    let ((pi, pj), (ai, aj), (bi, bj)) = (ij(prev), ij(a), ij(next[a][0] as usize));
                    k = if (ai - pi) * (bj - aj) - (aj - pj) * (bi - ai) > 0 { 0 } else { 1 };
                }
                let b = next[a][k];
                if b == NO { break; }
                // (take the edge out of the corner's list)
                if k == 0 { next[a][0] = next[a][1]; }
                next[a][1] = NO;
                pts.extend_from_slice(&[bx0 + (wi + a % w) as f64 * CELL, by0 + (wj + a / w) as f64 * CELL]);
                prev = a;
                a = b as usize;
                if a == s0 { break; }
            }
            let r = simplify(&pts, CELL * 0.6);
            if r.len() >= 6 { rings.push(r); }
        }
    }
    rings
}

/// a closed loop's points kept by Douglas-Peucker within `tol`
fn simplify(p: &[f64], tol: f64) -> Vec<f64> {
    let n = p.len() / 2;
    if n < 4 { return p.to_vec(); }
    let at = |k: usize| { let k = k % n; (p[2 * k], p[2 * k + 1]) };
    // split at the point farthest from the first, simplify both halves
    let (mut far, mut fd) = (0, -1.0);
    for k in 1..n { let (x, y) = at(k); let (dx, dy) = (x - p[0], y - p[1]); let d = dx * dx + dy * dy; if d > fd { fd = d; far = k; } }
    let mut keep = vec![false; n + 1];
    keep[0] = true;
    keep[far] = true;
    keep[n] = true;
    let mut st = vec![(0, far), (far, n)];
    while let Some((s, e)) = st.pop() {
        let ((ax, ay), (ex, ey)) = (at(s), at(e));
        let (dx, dy) = (ex - ax, ey - ay);
        let l = hyp(dx, dy);
        let (mut md, mut mk) = (-1.0, 0);
        for k in s + 1..e {
            let (x, y) = at(k);
            let d = if l > 1e-9 { ((x - ax) * dy - (y - ay) * dx).abs() / l } else { hyp(x - ax, y - ay) };
            if d > md { md = d; mk = k; }
        }
        if md > tol { keep[mk] = true; st.push((s, mk)); st.push((mk, e)); }
    }
    (0..n).filter(|&k| keep[k]).flat_map(|k| [p[2 * k], p[2 * k + 1]]).collect()
}
