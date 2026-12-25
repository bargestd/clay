//! What a road chunk gives the game's collision (src/gen/collide.ts collideRoads; Rust since 20 Dec 2026, bit for bit): the
//! drawn triangles that stand over the ground, the hand-built models' own, and the ground where it is cut: over the open
//! drains, across a cutting's edge, and where it is sculpted between the heightfield's corners. The reasons for each are
//! beside its call there.
use super::poly::{hi, lo};
use crate::walls::jround;
use accra_ground::terrain::{drawn_sculpt, Bed, Grade, Patch, Terrain, MESH_STEP};
use accra_ground::GroundMesh;
use wasm_bindgen::prelude::*;

/// a heightfield's cell (m), a chunk's side (src/game/shared.ts CHUNK), its cells a side and its half
const CELL: f64 = MESH_STEP;
const CHUNK: f64 = 500.0;
const PER: usize = 64;
const HALF: f64 = CHUNK / 2.0;
/// the most triangles a piece has before the chunk's are halved again (collide.ts PIECE)
const PIECE: f64 = 1500.0;
/// pieces smaller than this (m²) are slivers of the clipping, left out
const SLIVER: f64 = 1e-4;
/// a step lower than this (m) between a cutting's floor and the land beside it gets no wall
const STEP_WALL: f64 = 0.05;
/// how far the sculpting between a cell's corners may stand off the cell's two triangles (m) before the cell is replaced
const SCULPT_OFF: f64 = 0.02;
/// an unpainted model's triangle whose normal's up part is over this is driven on
const COL_UP: f64 = 0.7;
const NO: u32 = u32::MAX;

/// triangles in the chunk's own metres: east, north, up
#[derive(Default)]
pub(crate) struct Tris { v: Vec<f64>, pub(crate) i: Vec<u32> }
impl Tris {
    pub(crate) fn clear(&mut self) { self.v.clear(); self.i.clear(); }
    /// how many corners
    pub(crate) fn len(&self) -> u32 { self.v.len() as u32 / 3 }
    #[inline]
    pub(crate) fn add(&mut self, e: f64, n: f64, u: f64) -> u32 { self.v.extend_from_slice(&[e, n, u]); self.v.len() as u32 / 3 - 1 }
    #[inline]
    pub(crate) fn tri(&mut self, a: u32, b: u32, c: u32) { self.i.extend_from_slice(&[a, b, c]); }
}

/// the triangles as pieces: binned by their centres into squares of the chunk, halved until each has few enough
#[derive(Default)]
pub(crate) struct Out { v: Vec<f32>, i: Vec<u32>, /// a piece: its kind, its first number and how many in `v`, then in `i`
    piece: Vec<u32> }
impl Out {
    pub(crate) fn clear(&mut self) { self.v.clear(); self.i.clear(); self.piece.clear(); }
    /// where the pieces' rows, the corners and the indices lie, each with how many numbers
    pub(crate) fn span(&self) -> [u32; 6] {
        [self.piece.as_ptr() as u32, self.piece.len() as u32, self.v.as_ptr() as u32, self.v.len() as u32, self.i.as_ptr() as u32, self.i.len() as u32]
    }
    pub(crate) fn lay(&mut self, t: &Tris, kind: u32) {
        let nt = t.i.len() / 3;
        if nt == 0 { return; }
        let mut bins = 1usize;
        while nt as f64 / (bins * bins) as f64 > PIECE && bins < 8 { bins *= 2; }
        let size = CHUNK / bins as f64;
        let top = bins as f64 - 1.0;
        let mut count = vec![0u32; bins * bins + 1];
        let bin: Vec<u8> = t.i.chunks_exact(3).map(|q| {
            let at = |k: usize| { let s = 3 * q[k] as usize; (t.v[s], t.v[s + 1]) };
            let ((ax, ay), (bx, by), (cx, cy)) = (at(0), at(1), at(2));
            let (e, n) = ((ax + bx + cx) / 3.0, (ay + by + cy) / 3.0);
            let b = lo(top, hi(0.0, ((HALF - n) / size).floor())) as usize * bins + lo(top, hi(0.0, ((e + HALF) / size).floor())) as usize;
            count[b + 1] += 1;
            b as u8
        }).collect();
        // (each square's triangles in their order)
        for b in 0..bins * bins { count[b + 1] += count[b]; }
        let mut next = count.clone();
        let mut order = vec![0u32; nt];
        for (k, &b) in bin.iter().enumerate() { order[next[b as usize] as usize] = k as u32; next[b as usize] += 1; }
        // (a corner's place in the piece, and which piece that was for)
        let mut map = vec![(NO, 0u32); t.v.len() / 3];
        for b in 0..bins * bins {
            let (from, to) = (count[b] as usize, count[b + 1] as usize);
            if from == to { continue; }
            let (v0, i0) = (self.v.len(), self.i.len());
            for &k in &order[from..to] {
                for &j in &t.i[3 * k as usize..3 * k as usize + 3] {
                    let m = &mut map[j as usize];
                    if m.0 != b as u32 {
                        *m = (b as u32, (self.v.len() - v0) as u32 / 3);
                        let p = &t.v[3 * j as usize..3 * j as usize + 3];
                        self.v.extend_from_slice(&[p[0] as f32, p[1] as f32, p[2] as f32]);
                    }
                    self.i.push(m.1);
                }
            }
            self.piece.extend_from_slice(&[kind, v0 as u32, (self.v.len() - v0) as u32, i0 as u32, (self.i.len() - i0) as u32]);
        }
    }
}

// ------------------------------------------------------------------ convex polygons (x, y pairs, anticlockwise)
fn area(p: &[f64]) -> f64 { super::poly::area(p) }

/// the part of convex polygon `p` on the left of a -> b (`left`), or on its right
fn half_of(p: &[f64], a: [f64; 2], b: [f64; 2], left: bool, out: &mut Vec<f64>) {
    out.clear();
    let (ex, ey, s) = (b[0] - a[0], b[1] - a[1], if left { 1.0 } else { -1.0 });
    // (a point on the line, or a crossing at a corner, is kept once)
    let put = |o: &mut Vec<f64>, x: f64, y: f64| { let m = o.len(); if m == 0 || (o[m - 2] - x).abs() > 1e-7 || (o[m - 1] - y).abs() > 1e-7 { o.extend_from_slice(&[x, y]); } };
    let n = p.len();
    for k in (0..n).step_by(2) {
        let k2 = (k + 2) % n;
        let (px, py, qx, qy) = (p[k], p[k + 1], p[k2], p[k2 + 1]);
        let (dp, dq) = (s * (ex * (py - a[1]) - ey * (px - a[0])), s * (ex * (qy - a[1]) - ey * (qx - a[0])));
        if dp >= 0.0 { put(out, px, py); }
        if (dp >= 0.0) != (dq >= 0.0) { let f = dp / (dp - dq); put(out, px + (qx - px) * f, py + (qy - py) * f); }
    }
    let m = out.len();
    if m >= 4 && (out[0] - out[m - 2]).abs() <= 1e-7 && (out[1] - out[m - 1]).abs() <= 1e-7 { out.truncate(m - 2); }
}

/// whether an edge of convex `a` has all of `b` outside it
fn outside_of(a: &[f64], b: &[f64]) -> bool {
    let n = a.len();
    (0..n).step_by(2).any(|k| {
        let k2 = (k + 2) % n;
        let (ex, ey) = (a[k2] - a[k], a[k2 + 1] - a[k + 1]);
        b.chunks_exact(2).all(|q| ex * (q[1] - a[k + 1]) - ey * (q[0] - a[k]) <= 1e-9)
    })
}

/// convex `p` less convex `q`: the convex pieces of `p` outside `q` into `out`; false (and nothing) when they do not meet
fn less(p: &[f64], q: &[f64], out: &mut Vec<Vec<f64>>) -> bool {
    if outside_of(q, p) || outside_of(p, q) { return false; }
    let mut rest = p.to_vec();
    let mut half = Vec::new();
    let n = q.len();
    for k in (0..n).step_by(2) {
        let k2 = (k + 2) % n;
        let (a, b) = ([q[k], q[k + 1]], [q[k2], q[k2 + 1]]);
        half_of(&rest, a, b, false, &mut half);
        if half.len() >= 6 && area(&half) > SLIVER { out.push(half.clone()); }
        half_of(&rest, a, b, true, &mut half);
        std::mem::swap(&mut rest, &mut half);
        if rest.len() < 6 || area(&rest) <= SLIVER { break; }
    }
    // (what is left of p is inside q: the opening)
    true
}

/// a piece of ground: a convex polygon on a plane h = A x + B y + C
struct Piece { poly: Vec<f64>, plane: [f64; 3] }

/// the plane through three points (east, north, height)
fn plane(a: [f64; 3], b: [f64; 3], d: [f64; 3]) -> [f64; 3] {
    let (ux, uy, uz, vx, vy, vz) = (b[0] - a[0], b[1] - a[1], b[2] - a[2], d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    let nz = ux * vy - uy * vx;
    let (p, q) = (-(uy * vz - uz * vy) / nz, -(uz * vx - ux * vz) / nz);
    [p, q, a[2] - p * a[0] - q * a[1]]
}

/// a piece into `ground` as a fan (a corner in line with its neighbours makes a triangle of no area, left out: its
/// normal would be NaN)
fn lay(pc: &Piece, ground: &mut Tris) {
    let (p, [a, b, c]) = (&pc.poly, pc.plane);
    if p.len() < 6 { return; }
    let first = ground.v.len() as u32 / 3;
    for q in p.chunks_exact(2) { ground.add(q[0], q[1], a * q[0] + b * q[1] + c); }
    for v in 2..p.len() / 2 {
        let (ax, ay, bx, by) = (p[2 * v - 2] - p[0], p[2 * v - 1] - p[1], p[2 * v] - p[0], p[2 * v + 1] - p[1]);
        if ax * by - ay * bx > 2e-6 { ground.tri(first, first + v as u32 - 1, first + v as u32); }
    }
}

/// things by a small whole number, in the order they were put in
struct Slots<T> { at: Vec<u32>, list: Vec<(u32, Option<T>)> }
impl<T> Slots<T> {
    fn new(n: usize) -> Slots<T> { Slots { at: vec![NO; n], list: Vec::new() } }
    fn get(&mut self, k: u32) -> Option<&mut T> { let a = self.at[k as usize]; if a == NO { None } else { self.list[a as usize].1.as_mut() } }
    fn put(&mut self, k: u32, v: T) { self.at[k as usize] = self.list.len() as u32; self.list.push((k, Some(v))); }
}
type Steps = Slots<Vec<Piece>>;
/// the triangles taken out of the heightfield, by cell: 1 the left, 2 the right
type Cells = Slots<u32>;

/// The heightfield's triangles that the drains' openings cross: what is left of each outside them into `ground`, on the
/// triangle's own plane (or across a cutting's edge its two sides on theirs: `steps`), and the drains' insides with it
#[allow(clippy::too_many_arguments)]
fn cut_ground(open: &[f64], tris: &[f64], o: [f64; 2], t: &Terrain, bed: Option<&Bed>, steps: &mut Steps, cells: &mut Cells, ground: &mut Tris) {
    // the openings, chunk-local and anticlockwise, binned by the cells their boxes cover
    let mut polys: Vec<Vec<f64>> = Vec::new();
    let mut bins: Slots<Vec<u32>> = Slots::new(PER * PER);
    let mut k = 0;
    while k < open.len() {
        let m = open[k] as usize;
        let mut p: Vec<f64> = open[k + 1..k + 1 + 2 * m].chunks_exact(2).flat_map(|q| [q[0] - o[0], q[1] - o[1]]).collect();
        k += 1 + 2 * m;
        let a = area(&p);
        if a.abs() <= SLIVER { continue; }
        if a < 0.0 { p = p.chunks_exact(2).rev().flatten().copied().collect(); }
        let b = super::poly::box_of(&p);
        let top = PER as f64 - 1.0;
        let (j0, j1) = (hi(0.0, ((b[0] + HALF) / CELL).floor()), lo(top, ((b[2] + HALF) / CELL).floor()));
        let (i0, i1) = (hi(0.0, ((HALF - b[3]) / CELL).floor()), lo(top, ((HALF - b[1]) / CELL).floor()));
        if j0 > j1 || i0 > i1 { continue; }
        let id = polys.len() as u32;
        polys.push(p);
        for i in i0 as usize..=i1 as usize { for j in j0 as usize..=j1 as usize {
            let c = (i * PER + j) as u32;
            match bins.get(c) { Some(b) => b.push(id), None => bins.put(c, vec![id]) }
        } }
    }
    // the heightfield's corners as collideBase samples them
    let n = PER + 1;
    let mut hs = vec![f32::NAN; n * n];
    let mut h_at = |i: usize, j: usize| {
        let k = i * n + j;
        if hs[k].is_nan() { hs[k] = t.drawn(bed, o[0] - HALF + j as f64 * CELL, o[1] + HALF - i as f64 * CELL, false) as f32; }
        hs[k] as f64
    };
    for (c, ids) in &bins.list {
        let (i, j) = (*c as usize / PER, *c as usize % PER);
        let xw = -HALF + j as f64 * CELL;
        let yn = HALF - i as f64 * CELL;
        let (xe, ys) = (xw + CELL, yn - CELL);
        let (nw, sw, ne, se) = ([xw, yn, h_at(i, j)], [xw, ys, h_at(i + 1, j)], [xe, yn, h_at(i, j + 1)], [xe, ys, h_at(i + 1, j + 1)]);
        let mut bits = 0;
        // (each anticlockwise seen from above)
        for (which, a, b, d) in [(1, nw, sw, ne), (2, sw, se, ne)] {
            let key = c * 4 + which;
            let whole = [Piece { poly: vec![a[0], a[1], b[0], b[1], d[0], d[1]], plane: plane(a, b, d) }];
            let start: &[Piece] = match steps.get(key) { Some(s) => s, None => &whole };
            let mut hit = false;
            let mut out: Vec<Piece> = Vec::new();
            for pc in start {
                let mut pieces = vec![pc.poly.clone()];
                for &id in ids.as_ref().unwrap() {
                    let mut next = Vec::new();
                    for p in pieces { if less(&p, &polys[id as usize], &mut next) { hit = true; } else { next.push(p); } }
                    pieces = next;
                }
                out.extend(pieces.into_iter().map(|poly| Piece { poly, plane: pc.plane }));
            }
            if !hit { continue; }
            bits |= which;
            if steps.at[key as usize] != NO { let at = steps.at[key as usize] as usize; steps.list[at].1 = None; steps.at[key as usize] = NO; }
            for p in &out { lay(p, ground); }
        }
        if bits != 0 { cells.put(*c, bits); }
    }
    // what is inside the openings
    for q in tris.chunks_exact(9) {
        let (ux, uy, uz, vx, vy, vz) = (q[3] - q[0], q[4] - q[1], q[5] - q[2], q[6] - q[0], q[7] - q[1], q[8] - q[2]);
        let (a, b, c) = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        if a * a + b * b + c * c < 1e-10 { continue; }
        let (a, b) = (ground.add(q[0] - o[0], q[1] - o[1], q[2]), ground.add(q[3] - o[0], q[4] - o[1], q[5]));
        let c = ground.add(q[6] - o[0], q[7] - o[1], q[8]);
        ground.tri(a, b, c);
    }
}

/// a cell's corner: chunk-local east, north, the ground before grading, the two surfaces, the signed distance to the edge
/// (no patch: no grading), and the heightfield's own height there
type Corner = [f64; 7];
fn own(o: &Corner) -> f64 { o[2] + if o[5] >= 0.0 { o[3] } else { o[4] } }
fn off(o: &Corner) -> bool { (own(o) - o[6]).abs() > 0.01 }

/// The heightfield's triangles across a cutting's edge, as pieces to take their place (by cell * 4 + 1 left, 2 right): the
/// part outside the edge on the ground as it was, the part inside it on the cutting's floor, each linear on the triangle as
/// the drawn mesh is; and between them the step as a wall into `walls`
fn cut_steps(g: &Grade, o: [f64; 2], t: &Terrain, bed: Option<&Bed>, walls: &mut Tris) -> Steps {
    let mut steps: Steps = Slots::new(PER * PER * 4);
    if (g.res - CELL).abs() > 1e-6 { return steps; }
    let (gu0, gv0) = (jround((o[0] - HALF - g.x0) / g.res) as i32, jround((g.y1 - (o[1] + HALF)) / g.res) as i32);
    let per = PER as i32;
    // the patches that reach the chunk, in their order, and the cells under any
    let near: Vec<&Patch> = g.patches.iter().filter(|p| p.i0 <= gu0 + per && p.i0 + p.w > gu0 && p.j0 <= gv0 + per && p.j0 + p.h > gv0).collect();
    if near.is_empty() { return steps; }
    let (mut ca, mut cb, mut ra, mut rb) = (per, -1, per, -1);
    for p in &near {
        ca = ca.min((p.i0 - gu0 - 1).max(0));
        cb = cb.max((p.i0 + p.w - 1 - gu0).min(per - 1));
        ra = ra.min((p.j0 - gv0 - 1).max(0));
        rb = rb.max((p.j0 + p.h - 1 - gv0).min(per - 1));
    }
    // The height added at a point is the first patch's that holds it: inside a cell that is the first patch holding the whole
    // cell, while at a corner on a patch's border it can be another one (the heightfield's corner). The cell is laid with
    // its inside's patch.
    let first = |gu: i32, gv: i32, e: i32| near.iter().position(|p| { let (u, v) = (gu - p.i0, gv - p.j0); u >= 0 && v >= 0 && u <= p.w - e && v <= p.h - e });
    let at = |q: usize, gu: i32, gv: i32| { let p = near[q]; let k = ((gv - p.j0) * p.w + gu - p.i0) as usize; [p.hi[k] as f64, p.lo[k] as f64, p.sd[k] as f64] };
    let corner = |p: Option<usize>, i: i32, j: i32| -> Corner {
        let (gu, gv, e, n) = (gu0 + j, gv0 + i, -HALF + j as f64 * CELL, HALF - i as f64 * CELL);
        let h = first(gu, gv, 1);
        let z = t.flat_at(bed, o[0] + e, o[1] + n, true);
        let q = p.or(h).map_or([0.0, 0.0, 1.0], |q| at(q, gu, gv));
        let s = h.map_or([0.0, 0.0, 1.0], |q| at(q, gu, gv));
        [e, n, z, q[0], q[1], q[2], z + if s[2] >= 0.0 { s[0] } else { s[1] }]
    };
    for i in ra..=rb { for j in ca..=cb {
        let cp = first(gu0 + j, gv0 + i, 2);
        // (no grading in it or at its corners: nothing stands off)
        if cp.is_none() && (0..4).all(|k| first(gu0 + j + (k & 1), gv0 + i + (k >> 1), 1).is_none()) { continue; }
        let (nw, ne, sw, se) = (corner(cp, i, j), corner(cp, i, j + 1), corner(cp, i + 1, j), corner(cp, i + 1, j + 1));
        let s0 = nw[5] >= 0.0;
        let mixed = s0 != (ne[5] >= 0.0) || s0 != (sw[5] >= 0.0) || s0 != (se[5] >= 0.0);
        if !mixed && !off(&nw) && !off(&ne) && !off(&sw) && !off(&se) { continue; }
        let c = (i * per + j) as u32;
        // the left triangle (north-west, south-west, north-east) and the right (south-west, south-east, north-east)
        for (which, a, b, d) in [(1, &nw, &sw, &ne), (2, &sw, &se, &ne)] {
            let split = (a[5] >= 0.0) != (b[5] >= 0.0) || (a[5] >= 0.0) != (d[5] >= 0.0);
            if !split && !off(a) && !off(b) && !off(d) { continue; }
            // each side on its own plane: the land's through the corners' land heights, the floor's likewise
            let (mut land, mut floor, mut cross): (Vec<f64>, Vec<f64>, Vec<f64>) = Default::default();
            for (p, q) in [(a, b), (b, d), (d, a)] {
                (if p[5] >= 0.0 { &mut land } else { &mut floor }).extend_from_slice(&p[..2]);
                if (p[5] >= 0.0) != (q[5] >= 0.0) {
                    let f = p[5] / (p[5] - q[5]);
                    let x = [0, 1, 2, 3, 4].map(|k| p[k] + (q[k] - p[k]) * f);
                    land.extend_from_slice(&x[..2]);
                    floor.extend_from_slice(&x[..2]);
                    cross.extend_from_slice(&[x[0], x[1], x[2] + x[4], x[2] + x[3]]);
                }
            }
            let on = |k: usize| { let f = |q: &Corner| [q[0], q[1], q[2] + q[k]]; plane(f(a), f(b), f(d)) };
            let mut pieces = Vec::new();
            if land.len() >= 6 { pieces.push(Piece { poly: land, plane: on(3) }); }
            if floor.len() >= 6 { pieces.push(Piece { poly: floor, plane: on(4) }); }
            steps.put(c * 4 + which, pieces);
            if cross.len() == 8 && hi(cross[3] - cross[2], cross[7] - cross[6]) > STEP_WALL {
                let (a, b) = (walls.add(cross[0], cross[1], cross[2]), walls.add(cross[4], cross[5], cross[6]));
                let (d, e) = (walls.add(cross[4], cross[5], cross[7]), walls.add(cross[0], cross[1], cross[3]));
                walls.tri(a, b, d);
                walls.tri(a, d, e);
            }
        }
    } }
    steps
}

/// The heightfield has the terrain's finest spacing; sculpted ground is drawn at half that. Each cell whose lattice points
/// between its corners stand off its triangles is taken out of the heightfield and laid in `ground` as the eight triangles
/// drawn there. A point on an edge within SCULPT_OFF of it is laid on the edge, so a laid cell meets a cell left in the
/// heightfield, and another laid cell, without a gap
fn sculpted(o: [f64; 2], t: &Terrain, bed: Option<&Bed>, cells: &mut Cells, ground: &mut Tris) {
    const P: usize = 2 * PER + 1;
    let Some(sc) = &t.sculpt else { return };
    let (ci, cj) = (((o[0] - t.detail.x0) / CHUNK).floor() as i32, ((o[1] - t.detail.y0) / CHUNK).floor() as i32);
    let Some(tile) = sc.tile(ci, cj) else { return };
    let chords = t.chords(sc, ci, cj);
    let h = CELL / 2.0;
    // (a cell's middle points as the terrain draws them; its corners have no chord)
    let off = |a: usize, b: usize, m: usize| (drawn_sculpt(tile[m] as f64, chords[m] as f64) - (tile[a] as f64 + tile[b] as f64) * 0.5).abs() > SCULPT_OFF;
    for i in 0..PER { for j in 0..PER {
        let c = (i * PER + j) as u32;
        // (a drain's or a cutting's)
        if cells.get(c).is_some() { continue; }
        // the cell's nine lattice points, south-west first: rows run north, two lattice cells to a heightfield cell
        let sw = (2 * PER - 2 * i - 2) * P + 2 * j;
        let (se, nw) = (sw + 2, sw + 2 * P);
        let ne = nw + 2;
        let (so, we, ea, no) = (off(sw, se, sw + 1), off(sw, nw, sw + P), off(se, ne, sw + P + 2), off(nw, ne, nw + 1));
        if !(so || we || ea || no || off(sw, ne, sw + P + 1)) { continue; }
        cells.put(c, 3);
        let (e0, n0) = (-HALF + j as f64 * CELL, HALF - (i as f64 + 1.0) * CELL);
        let mut z = [0.0; 9];
        for r in 0..3 { for q in 0..3 { z[r * 3 + q] = t.drawn(bed, o[0] + e0 + q as f64 * h, o[1] + n0 + r as f64 * h, false); } }
        if !so { z[1] = (z[0] + z[2]) * 0.5; }
        if !we { z[3] = (z[0] + z[6]) * 0.5; }
        if !ea { z[5] = (z[2] + z[8]) * 0.5; }
        if !no { z[7] = (z[6] + z[8]) * 0.5; }
        let first = ground.v.len() as u32 / 3;
        for r in 0..3 { for q in 0..3 { ground.add(e0 + q as f64 * h, n0 + r as f64 * h, z[r * 3 + q]); } }
        // (each small cell split south-west to north-east, as drawn; anticlockwise from above)
        for r in 0..2 { for q in 0..2 {
            let a = first + r * 3 + q;
            ground.tri(a, a + 1, a + 4);
            ground.tri(a, a + 4, a + 3);
        } }
    } }
}

/// a road chunk's collision as it is made: one a worker
#[wasm_bindgen]
#[derive(Default)]
pub struct RoadCollide {
    o: [f64; 2],
    f: Vec<f32>,
    i: Vec<u32>,
    d: Vec<f64>,
    b: Vec<u8>,
    up: Vec<f32>,
    map: Vec<u32>,
    ground: Tris,
    solid: Tris,
    out: Out,
    cut: Vec<u32>,
    span: [u32; 8],
}

#[wasm_bindgen]
impl RoadCollide {
    #[wasm_bindgen(constructor)]
    pub fn new() -> RoadCollide { RoadCollide::default() }
    /// the next chunk, its middle here
    pub fn begin(&mut self, x: f64, y: f64) {
        self.o = [x, y];
        self.ground.clear();
        self.solid.clear();
        self.cut.clear();
    }
    /// room for `nf` floats, `ni` whole numbers, `nd` doubles and `nb` bytes: where each lies, in that order
    pub fn room(&mut self, nf: usize, ni: usize, nd: usize, nb: usize) -> *const u32 {
        if self.f.len() < nf { self.f.resize(nf, 0.0); }
        if self.i.len() < ni { self.i.resize(ni, 0); }
        if self.d.len() < nd { self.d.resize(nd, 0.0); }
        if self.b.len() < nb { self.b.resize(nb, 0); }
        self.span = [self.f.as_ptr() as u32, self.i.as_ptr() as u32, self.d.as_ptr() as u32, self.b.as_ptr() as u32, 0, 0, 0, 0];
        self.span.as_ptr()
    }
    /// the triangles of a staged drawn mesh (`np` floats of places, three.js axes, and `ni` indices) that rise `rise` over
    /// the ground drawn under them (the heightfield's triangles: what lies on it already collides as the heightfield)
    pub fn raised(&mut self, g: &GroundMesh, np: usize, ni: usize, rise: f64) {
        let RoadCollide { o, f, i, up, map, ground, .. } = self;
        let p = &f[..np];
        up.clear();
        g.with(|t, bed| up.extend(p.chunks_exact(3).map(|q| (q[1] as f64 - t.drawn(bed, q[0] as f64, -(q[2] as f64), false)) as f32)));
        map.clear();
        map.resize(np / 3, NO);
        for t in i[..ni].chunks_exact(3) {
            if (hi(up[t[0] as usize] as f64, hi(up[t[1] as usize] as f64, up[t[2] as usize] as f64))) < rise { continue; }
            for &j in t {
                let m = &mut map[j as usize];
                if *m == NO { let q = &p[3 * j as usize..]; *m = ground.add(q[0] as f64 - o[0], -(q[2] as f64) - o[1], q[1] as f64); }
                ground.i.push(*m);
            }
        }
    }
    /// A staged hand-built model's collision (`np` floats of places then as many of normals; a colour of four bytes a
    /// corner), the triangles whose middles lie in this chunk: the ones painted green (a deck, a ramp, a walkway) or,
    /// unpainted, facing up are driven on, the ones painted red or not facing up are solid (piers, parapets, walls)
    pub fn model(&mut self, np: usize) {
        let RoadCollide { o, f, b, ground, solid, .. } = self;
        let (p, nor) = f[..2 * np].split_at(np);
        for (k, q) in p.chunks_exact(9).enumerate() {
            let v = |i: usize| q[i] as f64;
            let (e, n) = ((v(0) + v(3) + v(6)) / 3.0 - o[0], -(v(2) + v(5) + v(8)) / 3.0 - o[1]);
            if e < -HALF || e >= HALF || n < -HALF || n >= HALF { continue; }
            let out = match &b[12 * k..12 * k + 3] {
                [0, 255, 0] => &mut *ground,
                [255, 0, 0] => &mut *solid,
                _ => if nor[9 * k + 1] as f64 > COL_UP { &mut *ground } else { &mut *solid },
            };
            let mut at = |i: usize| out.add(v(i) - o[0], -v(i + 2) - o[1], v(i + 1));
            let (a, b, c) = (at(0), at(3), at(6));
            out.tri(a, b, c);
        }
    }
    /// the ground cut across the cuttings' edges and over the open drains (staged doubles: `no` numbers of openings, each
    /// how many corners and their x, y; `nt` of what is in them, nine a triangle), and laid again where it is sculpted
    pub fn cuts(&mut self, g: &GroundMesh, no: usize, nt: usize) {
        let RoadCollide { o, d, ground, solid, cut, .. } = self;
        g.with(|t, bed| {
            let mut cells: Cells = Slots::new(PER * PER);
            let mut steps = match &t.grade { Some(gr) => cut_steps(gr, *o, t, bed, solid), None => Slots::new(PER * PER * 4) };
            if no > 0 { cut_ground(&d[..no], &d[no..no + nt], *o, t, bed, &mut steps, &mut cells, ground); }
            for (k, pieces) in &steps.list {
                let Some(pieces) = pieces else { continue };
                for pc in pieces { lay(pc, ground); }
                match cells.get(k / 4) { Some(c) => *c |= k & 3, None => cells.put(k / 4, k & 3) }
            }
            sculpted(*o, t, bed, &mut cells, ground);
            for (c, bits) in &cells.list { cut.push((((c / PER as u32) << 8 | c % PER as u32) << 2) | bits.unwrap()); }
        });
    }
    /// everything as pieces (Out): where the pieces' rows, the corners and the indices lie, and the cells cut (a cell's row,
    /// column and which triangles, ((row << 8 | column) << 2 | which)); each with how many numbers
    pub fn finish(&mut self) -> *const u32 {
        let RoadCollide { ground, solid, out, cut, span, .. } = self;
        out.v.clear();
        out.i.clear();
        out.piece.clear();
        out.lay(ground, 0);
        out.lay(solid, 1);
        *span = [out.piece.as_ptr() as u32, out.piece.len() as u32, out.v.as_ptr() as u32, out.v.len() as u32, out.i.as_ptr() as u32, out.i.len() as u32, cut.as_ptr() as u32, cut.len() as u32];
        span.as_ptr()
    }
}

/// What the drains drawn in the editor (src/gen/drains.ts: their surfaces, three.js axes; a surface's kind the first of four
/// bytes a corner) add to a chunk's pits: their surfaces but the water as what is inside
#[wasm_bindgen]
pub fn pit_tris(p: &[f32], surf: &[u8], idx: &[u32], water: u8) -> Vec<f64> {
    idx.chunks_exact(3).filter(|t| surf[4 * t[0] as usize] != water)
        .flat_map(|t| t.iter().flat_map(|&j| { let q = &p[3 * j as usize..]; [q[0] as f64, -(q[2] as f64), q[1] as f64] })).collect()
}
/// and each opening of their mask, which holds both ways up, once: the anticlockwise copy
#[wasm_bindgen]
pub fn pit_open(p: &[f32], idx: &[u32]) -> Vec<f64> {
    let mut out = Vec::new();
    for t in idx.chunks_exact(3) {
        let [(ax, az), (bx, bz), (cx, cz)] = [t[0], t[1], t[2]].map(|j| (p[3 * j as usize] as f64, p[3 * j as usize + 2] as f64));
        if (bx - ax) * (az - cz) - (az - bz) * (cx - ax) > 1e-9 { out.extend_from_slice(&[3.0, ax, -az, bx, -bz, cx, -cz]); }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_hole_cut_in_a_square() {
        let p = [0.0, 0.0, 4.0, 0.0, 4.0, 4.0, 0.0, 4.0];
        let q = [1.0, 1.0, 3.0, 1.0, 3.0, 3.0, 1.0, 3.0];
        let mut out = Vec::new();
        assert!(less(&p, &q, &mut out));
        assert_eq!(out.iter().map(|o| area(o)).sum::<f64>(), 12.0);
        out.clear();
        assert!(!less(&p, &[5.0, 1.0, 6.0, 1.0, 6.0, 2.0], &mut out) && out.is_empty());
    }

    #[test]
    fn pieces_keep_every_triangle() {
        let mut t = Tris::default();
        for k in 0..2000 {
            let (e, n) = ((k % 50) as f64 * 9.0 - 240.0, (k / 50) as f64 * 11.0 - 240.0);
            let (a, b, c) = (t.add(e, n, 0.0), t.add(e + 1.0, n, 0.0), t.add(e, n + 1.0, 0.0));
            t.tri(a, b, c);
        }
        let mut o = Out::default();
        o.lay(&t, 1);
        assert_eq!((o.piece.len(), o.i.len(), o.v.len()), (20, 6000, 18000));
        assert!(o.piece.chunks_exact(5).all(|p| o.i[p[3] as usize..(p[3] + p[4]) as usize].iter().all(|&i| 3 * i < p[2])));
    }
}
