//! Where somebody on foot gets to among triangles: the space cut into columns, what fills each one as spans of height,
//! and a walk over their tops from the open ground outside (steps up to `STEP`, any drop, headroom `TALL`, a body
//! `WIDE` across). The same walk over what is drawn and over what is solid says where the two part.
use crate::items::Tri;

pub const CELL: f32 = 0.2;
const STEP: f32 = 0.42;
const TALL: f32 = 1.8;
/// a wall on the line between two columns is in one of them for certain (m)
const EDGE: f32 = 0.002;
/// what is under this over the floor is stepped over, what is above it stops a body
const KNEE: f32 = 0.45;

pub struct Grid {
    pub x0: f32,
    pub y0: f32,
    pub nx: usize,
    pub ny: usize,
    /// what fills a column, low to high, merged
    spans: Vec<Vec<(f32, f32)>>,
    /// the level and sloping faces over a column's middle: their height there, and whether each faces down
    lids: Vec<Vec<(f32, bool)>>,
}

/// what is over somebody's head where they stand
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Over {
    Sky,
    /// a ceiling, seen from under
    Ceiling,
    /// the back of a roof or a floor: they are inside a shell that is drawn from outside only
    Shell,
}

impl Grid {
    pub fn new(b: [f32; 4]) -> Grid {
        let (nx, ny) = (((b[2] - b[0]) / CELL).ceil() as usize + 1, ((b[3] - b[1]) / CELL).ceil() as usize + 1);
        Grid { x0: b[0], y0: b[1], nx, ny, spans: vec![Vec::new(); nx * ny], lids: vec![Vec::new(); nx * ny] }
    }
    pub fn centre(&self, i: usize) -> [f32; 2] {
        [self.x0 + ((i % self.nx) as f32 + 0.5) * CELL, self.y0 + ((i / self.nx) as f32 + 0.5) * CELL]
    }

    /// a triangle into the columns it crosses (clipped to each: its heights there)
    pub fn add(&mut self, t: &Tri) {
        let (lo, hi) = (|k: usize| t[k].min(t[k + 3]).min(t[k + 6]), |k: usize| t[k].max(t[k + 3]).max(t[k + 6]));
        let i0 = ((lo(0) - self.x0) / CELL).floor().max(0.0) as usize;
        let j0 = ((lo(1) - self.y0) / CELL).floor().max(0.0) as usize;
        let (i1, j1) = (((hi(0) - self.x0) / CELL).floor(), ((hi(1) - self.y0) / CELL).floor());
        if i1 < 0.0 || j1 < 0.0 {
            return;
        }
        let (i1, j1) = ((i1 as usize).min(self.nx - 1), (j1 as usize).min(self.ny - 1));
        self.lid(t, i0, i1, j0, j1);
        let whole = [[t[0], t[1], t[2]], [t[3], t[4], t[5]], [t[6], t[7], t[8]]];
        for j in j0..=j1 {
            let (y0, y1) = (self.y0 + j as f32 * CELL, self.y0 + (j + 1) as f32 * CELL);
            let mut row = [[0.0f32; 3]; 12];
            let mut tmp = [[0.0f32; 3]; 12];
            let n = clip(&whole, 3, 1, y0 - EDGE, 1.0, &mut tmp);
            let n = clip(&tmp, n, 1, -y1 - EDGE, -1.0, &mut row);
            if n < 2 {
                continue;
            }
            for i in i0..=i1 {
                let (x0, x1) = (self.x0 + i as f32 * CELL, self.x0 + (i + 1) as f32 * CELL);
                let mut a = [[0.0f32; 3]; 12];
                let mut c = [[0.0f32; 3]; 12];
                let m = clip(&row, n, 0, x0 - EDGE, 1.0, &mut a);
                let m = clip(&a, m, 0, -x1 - EDGE, -1.0, &mut c);
                if m < 2 {
                    continue;
                }
                let z0 = c[..m].iter().fold(f32::MAX, |a, p| a.min(p[2]));
                let z1 = c[..m].iter().fold(f32::MIN, |a, p| a.max(p[2]));
                self.spans[j * self.nx + i].push((z0, z1));
            }
        }
    }

    /// a triangle that lies or slopes, over the middles of the columns under it
    fn lid(&mut self, t: &Tri, i0: usize, i1: usize, j0: usize, j1: usize) {
        let (ux, uy, vx, vy) = (t[3] - t[0], t[4] - t[1], t[6] - t[0], t[7] - t[1]);
        let nz = ux * vy - uy * vx;
        if nz.abs() < 1e-5 {
            return;
        }
        for j in j0..=j1 {
            for i in i0..=i1 {
                let c = self.centre(j * self.nx + i);
                let (px, py) = (c[0] - t[0], c[1] - t[1]);
                let (a, b) = ((px * vy - py * vx) / nz, (ux * py - uy * px) / nz);
                if a >= 0.0 && b >= 0.0 && a + b <= 1.0 {
                    self.lids[j * self.nx + i].push((t[2] + a * (t[5] - t[2]) + b * (t[8] - t[2]), nz < 0.0));
                }
            }
        }
    }

    /// everything an item draws under 30 m, on flat ground, with 3 m round it
    pub fn whole(its: &crate::items::Items, it: &crate::items::Item) -> Grid {
        let mut b = [f32::MAX, f32::MAX, f32::MIN, f32::MIN];
        for p in it.feet.iter().flat_map(|f| &f.rings[0]) {
            b = [b[0].min(p[0]), b[1].min(p[1]), b[2].max(p[0]), b[3].max(p[1])];
        }
        let low = |t: &&Tri| t[2].min(t[5]).min(t[8]) < 30.0;
        for t in its.tris(it).filter(low) {
            for v in 0..3 {
                b = [b[0].min(t[v * 3]), b[1].min(t[v * 3 + 1]), b[2].max(t[v * 3]), b[3].max(t[v * 3 + 1])];
            }
        }
        let mut g = Grid::new([b[0] - 3.0, b[1] - 3.0, b[2] + 3.0, b[3] + 3.0]);
        for t in its.tris(it).filter(low) {
            g.add(t);
        }
        g.ground(0.0);
        g.settle();
        g
    }

    /// a column filled between two heights (before `settle`)
    pub fn fill(&mut self, i: usize, lo: f32, hi: f32) { self.spans[i].push((lo, hi)); }

    /// a grid of the same columns, nothing in them
    pub fn like(&self) -> Grid { Grid { x0: self.x0, y0: self.y0, nx: self.nx, ny: self.ny, spans: vec![Vec::new(); self.nx * self.ny], lids: vec![Vec::new(); self.nx * self.ny] } }

    /// what fills a column, low to high
    pub fn spans_at(&self, i: usize) -> &[(f32, f32)] { &self.spans[i] }

    pub fn border(&self, i: usize) -> bool {
        let (x, y) = (i % self.nx, i / self.nx);
        x < 2 || y < 2 || x + 3 > self.nx || y + 3 > self.ny
    }

    /// a triangle's level faces alone, for `top_lid`
    pub fn cap(&mut self, t: &Tri) {
        let at = |v: f32, o: f32| ((v - o) / CELL).floor();
        let (lo, hi) = (|k: usize| t[k].min(t[k + 3]).min(t[k + 6]), |k: usize| t[k].max(t[k + 3]).max(t[k + 6]));
        let (i1, j1) = (at(hi(0), self.x0), at(hi(1), self.y0));
        if i1 < 0.0 || j1 < 0.0 { return; }
        self.lid(t, at(lo(0), self.x0).max(0.0) as usize, (i1 as usize).min(self.nx - 1), at(lo(1), self.y0).max(0.0) as usize, (j1 as usize).min(self.ny - 1));
    }

    /// the highest level face over a column (0: none)
    pub fn top_lid(&self, i: usize) -> f32 { self.lids[i].iter().map(|l| l.0).fold(0.0, f32::max) }

    /// walls round the square metres that lie wholly in a set of columns, half a metre into the ground and up to `high`:
    /// patches of `PATCH` square metres and more, their runs along one line joined
    pub fn plug(&self, set: &std::collections::HashSet<usize>, high: f32) -> Vec<Tri> {
        const K: usize = 5;
        const PATCH: usize = 12;
        let (nx, ny) = (self.nx / K, self.ny / K);
        let mut m: Vec<bool> = (0..nx * ny).map(|c| (0..K * K).all(|k| set.contains(&(((c / nx) * K + k / K) * self.nx + (c % nx) * K + k % K)))).collect();
        let mut seen = vec![false; m.len()];
        for s in 0..m.len() {
            if !m[s] || seen[s] { continue; }
            let (mut all, mut k) = (vec![s], 0);
            seen[s] = true;
            while k < all.len() {
                let (x, y) = (all[k] % nx, all[k] / nx);
                k += 1;
                for (a, b) in [(x.wrapping_sub(1), y), (x + 1, y), (x, y.wrapping_sub(1)), (x, y + 1)] {
                    if a < nx && b < ny && m[b * nx + a] && !seen[b * nx + a] { seen[b * nx + a] = true; all.push(b * nx + a); }
                }
            }
            if all.len() < PATCH { for c in all { m[c] = false; } }
        }
        let on = |x: usize, y: usize| x < nx && y < ny && m[y * nx + x];
        let mut out = Vec::new();
        let step = K as f32 * CELL;
        for turned in [false, true] {
            let (a, b) = if turned { (ny, nx) } else { (nx, ny) };
            for l in 0..=b {
                let edge = |k: usize| k < a && { let (p, q) = if turned { (on(l, k), on(l.wrapping_sub(1), k)) } else { (on(k, l), on(k, l.wrapping_sub(1))) }; p != q };
                let mut k = 0;
                while k < a {
                    if !edge(k) { k += 1; continue; }
                    let from = k;
                    while edge(k) { k += 1; }
                    let at = |k: usize| if turned { [self.x0 + l as f32 * step, self.y0 + k as f32 * step] } else { [self.x0 + k as f32 * step, self.y0 + l as f32 * step] };
                    let (p, q) = (at(from), at(k));
                    out.push([p[0], p[1], -0.5, q[0], q[1], -0.5, q[0], q[1], high]);
                    out.push([p[0], p[1], -0.5, q[0], q[1], high, p[0], p[1], high]);
                }
            }
        }
        out
    }

    /// the columns the air round everything gets to at a height, level
    pub fn air(&self, z: f32) -> Vec<bool> {
        let mut got = vec![false; self.nx * self.ny];
        let mut todo: Vec<usize> = (0..got.len()).filter(|&i| self.border(i) && !self.filled(i, z - 0.05, z + 0.05)).collect();
        for &i in &todo { got[i] = true; }
        while let Some(i) = todo.pop() {
            let (x, y) = (i % self.nx, i / self.nx);
            let mut go = |j: usize| if !got[j] && !self.filled(j, z - 0.05, z + 0.05) { got[j] = true; todo.push(j); };
            if x > 0 { go(i - 1) }
            if x + 1 < self.nx { go(i + 1) }
            if y > 0 { go(i - self.nx) }
            if y + 1 < self.ny { go(i + self.nx) }
        }
        got
    }

    /// a set of columns with those beside them
    pub fn grow(&self, a: &[bool]) -> Vec<bool> {
        (0..a.len()).map(|i| {
            let (x, y) = (i % self.nx, i / self.nx);
            a[i] || (x > 0 && a[i - 1]) || (x + 1 < self.nx && a[i + 1]) || (y > 0 && a[i - self.nx]) || (y + 1 < self.ny && a[i + self.nx])
        }).collect()
    }

    /// whether a triangle's own columns (its box's, where it crosses them) hold one of a set
    /// of the columns of `a`, those joined to one of `to` that is in it too
    pub fn joined(&self, a: &mut [bool], to: &[bool]) {
        let mut open: Vec<usize> = (0..a.len()).filter(|i| a[*i] && to[*i]).collect();
        let mut on = vec![false; a.len()];
        for i in &open { on[*i] = true; }
        while let Some(i) = open.pop() {
            let (x, y) = (i % self.nx, i / self.nx);
            for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
                let (p, q) = (x as isize + dx, y as isize + dy);
                if p < 0 || q < 0 || p as usize >= self.nx || q as usize >= self.ny { continue; }
                let k = q as usize * self.nx + p as usize;
                if a[k] && !on[k] { on[k] = true; open.push(k); }
            }
        }
        a.copy_from_slice(&on);
    }
    pub fn touches(&self, t: &Tri, set: &[bool]) -> bool {
        let col = |v: f32, o: f32, n: usize| (((v - o) / CELL).floor().max(0.0) as usize).min(n - 1);
        let (lo, hi) = (|k: usize| t[k].min(t[k + 3]).min(t[k + 6]), |k: usize| t[k].max(t[k + 3]).max(t[k + 6]));
        let (x0, x1, y0, y1) = (col(lo(0), self.x0, self.nx), col(hi(0), self.x0, self.nx), col(lo(1), self.y0, self.ny), col(hi(1), self.y0, self.ny));
        for y in y0..=y1 {
            for x in x0..=x1 {
                if !set[y * self.nx + x] { continue; }
                let (a, b) = (self.x0 + x as f32 * CELL, self.y0 + y as f32 * CELL);
                let (mut p, mut q, mut e) = ([[0.0f32; 3]; 12], [[0.0f32; 3]; 12], [[0.0f32; 3]; 12]);
                let w = [[t[0], t[1], t[2]], [t[3], t[4], t[5]], [t[6], t[7], t[8]]];
                let n = clip(&w, 3, 0, a, 1.0, &mut p);
                let n = clip(&p, n, 0, -(a + CELL), -1.0, &mut q);
                let n = clip(&q, n, 1, b, 1.0, &mut e);
                if clip(&e, n, 1, -(b + CELL), -1.0, &mut p) >= 2 { return true; }
            }
        }
        false
    }

    /// The raised ground (over 8 cm, under 4 m) somebody walks on from the columns `set` of `at` without stepping up or down
    /// more than a step: a plinth, its steps down to the ground
    pub fn raised(&self, at: &[Vec<f32>], set: Vec<(usize, f32)>) -> Vec<bool> {
        let mut on = vec![false; at.len()];
        let mut done: std::collections::HashSet<(usize, i32)> = Default::default();
        let mut todo = set;
        while let Some((i, z)) = todo.pop() {
            if !done.insert((i, (z * 20.0).round() as i32)) { continue; }
            on[i] = true;
            let (cx, cy) = ((i % self.nx) as isize, (i / self.nx) as isize);
            for (x, y) in [(cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)] {
                if x < 0 || y < 0 || x >= self.nx as isize || y >= self.ny as isize { continue; }
                let k = y as usize * self.nx + x as usize;
                for &h in at[k].iter().filter(|h| **h > 0.08 && **h < 4.0 && (**h - z).abs() <= STEP) { todo.push((k, h)); }
            }
        }
        on
    }

    /// a ray through the columns: the first it is in with something at its height, from `from` metres on and as far as `far`:
    /// how far along, the column, and its height there
    pub fn ray(&self, o: [f32; 3], d: [f32; 3], from: f32, far: f32) -> Option<(f32, usize, f32)> {
        let (mut x, mut y) = (((o[0] - self.x0) / CELL).floor() as isize, ((o[1] - self.y0) / CELL).floor() as isize);
        let step = |v: f32| if v > 0.0 { 1isize } else { -1 };
        let next = |p: f32, o0: f32, v: f32, c: isize| if v.abs() < 1e-6 { f32::MAX } else { (o0 + (c + (v > 0.0) as isize) as f32 * CELL - p) / v };
        let (mut tx, mut ty, mut t) = (next(o[0], self.x0, d[0], x), next(o[1], self.y0, d[1], y), 0.0f32);
        while t < far {
            if x < 0 || y < 0 || x as usize >= self.nx || y as usize >= self.ny { return None; }
            let out = tx.min(ty).min(far);
            if out > from {
                let i = y as usize * self.nx + x as usize;
                let (a, b) = (o[2] + d[2] * t.max(from), o[2] + d[2] * out);
                if let Some(s) = self.spans[i].iter().filter(|s| s.0 < a.max(b) && s.1 > a.min(b)).min_by(|p, q| ((p.0 + p.1) * 0.5 - a).abs().total_cmp(&((q.0 + q.1) * 0.5 - a).abs())) {
                    return Some((t.max(from), i, a.clamp(s.0, s.1)));
                }
            }
            t = out;
            if tx <= ty { x += step(d[0]); tx = next(o[0], self.x0, d[0], x); } else { y += step(d[1]); ty = next(o[1], self.y0, d[1], y); }
        }
        None
    }

    /// whether a triangle is in one of some columns at one of the heights each has, give or take `by`
    pub fn meets(&self, t: &Tri, set: &std::collections::HashMap<usize, Vec<f32>>, by: f32) -> bool {
        let col = |v: f32, o: f32, n: usize| (((v - o) / CELL).floor().max(0.0) as usize).min(n - 1);
        let (lo, hi) = (|k: usize| t[k].min(t[k + 3]).min(t[k + 6]), |k: usize| t[k].max(t[k + 3]).max(t[k + 6]));
        for y in col(lo(1), self.y0, self.ny)..=col(hi(1), self.y0, self.ny) {
            for x in col(lo(0), self.x0, self.nx)..=col(hi(0), self.x0, self.nx) {
                let Some(hs) = set.get(&(y * self.nx + x)) else { continue };
                let (a, b) = (self.x0 + x as f32 * CELL, self.y0 + y as f32 * CELL);
                let (mut p, mut q) = ([[0.0f32; 3]; 12], [[0.0f32; 3]; 12]);
                let n = clip(&[[t[0], t[1], t[2]], [t[3], t[4], t[5]], [t[6], t[7], t[8]]], 3, 0, a - EDGE, 1.0, &mut p);
                let n = clip(&p, n, 0, -(a + CELL) - EDGE, -1.0, &mut q);
                let n = clip(&q, n, 1, b - EDGE, 1.0, &mut p);
                let n = clip(&p, n, 1, -(b + CELL) - EDGE, -1.0, &mut q);
                if n < 2 { continue; }
                let (z0, z1) = q[..n].iter().fold((f32::MAX, f32::MIN), |m, p| (m.0.min(p[2]), m.1.max(p[2])));
                if hs.iter().any(|h| *h > z0 - by && *h < z1 + by) { return true; }
            }
        }
        false
    }

    /// something drawn in a column between two heights
    pub fn filled(&self, i: usize, lo: f32, hi: f32) -> bool {
        self.spans[i].iter().any(|s| s.0 < hi && s.1 > lo)
    }

    /// the first level face over a height
    pub fn lid_at(&self, i: usize, z: f32) -> f32 {
        self.lids[i].iter().map(|l| l.0).filter(|h| *h > z + 1.0).fold(f32::MAX, f32::min)
    }

    pub fn over(&self, i: usize, z: f32) -> Over {
        let l = self.lids[i].iter().filter(|l| l.0 > z + 1.0).min_by(|a, b| a.0.total_cmp(&b.0));
        match l {
            None => Over::Sky,
            Some(&(h, down)) => {
                // (a thin slab's two faces, or a sheet drawn both ways, at one height: a ceiling if either faces down)
                if down || self.lids[i].iter().any(|o| o.1 && (o.0 - h).abs() < 0.02) { Over::Ceiling } else { Over::Shell }
            }
        }
    }

    /// the ground, a metre thick, under every column where `under` says so
    pub fn ground(&mut self, z: f32) {
        for s in &mut self.spans {
            s.push((z - 1.0, z));
        }
    }

    /// spans in order and joined where they touch
    pub fn settle(&mut self) {
        for s in &mut self.spans {
            s.sort_by(|a, b| a.0.total_cmp(&b.0));
            let mut o: Vec<(f32, f32)> = Vec::with_capacity(s.len());
            for &(a, b) in s.iter() {
                match o.last_mut() {
                    Some(l) if a <= l.1 + 0.06 => l.1 = l.1.max(b),
                    _ => o.push((a, b)),
                }
            }
            *s = o;
        }
    }

    /// a body standing at `z` in column `i`: nothing of the columns round it within its width between knee and head
    fn fits(&self, i: usize, z: f32) -> bool {
        let (cx, cy) = ((i % self.nx) as isize, (i / self.nx) as isize);
        for (dx, dy) in [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)] {
            let (x, y) = (cx + dx, cy + dy);
            if x < 0 || y < 0 || x >= self.nx as isize || y >= self.ny as isize {
                continue;
            }
            for &(a, b) in &self.spans[y as usize * self.nx + x as usize] {
                if b > z + KNEE && a < z + TALL {
                    return false;
                }
            }
        }
        true
    }

    /// Everywhere walked to from the columns `from` says are open ground: per column the heights stood at.
    pub fn walk(&self, from: impl Fn(usize) -> bool) -> Vec<Vec<f32>> {
        let n = self.nx * self.ny;
        let mut seeds: Vec<(usize, f32)> = Vec::new();
        for i in 0..n {
            if from(i) { seeds.extend(self.spans[i].iter().filter(|s| s.1.abs() < 0.3).map(|s| (i, s.1))); }
        }
        self.walk_from(seeds)
    }

    /// everywhere walked to from places stood at (a column, a height)
    pub fn walk_from(&self, seeds: Vec<(usize, f32)>) -> Vec<Vec<f32>> { self.flood(seeds, |_, _| ()) }

    /// the same, each step of the way told as it is taken: from where to where
    pub fn flood(&self, seeds: Vec<(usize, f32)>, mut step: impl FnMut((usize, f32), (usize, f32))) -> Vec<Vec<f32>> {
        let mut at: Vec<Vec<f32>> = vec![Vec::new(); self.nx * self.ny];
        let mut todo: Vec<(usize, f32)> = seeds.into_iter().filter(|&(i, b)| self.fits(i, b)).collect();
        for &(i, b) in &todo { at[i].push(b); }
        while let Some((i, z)) = todo.pop() {
            let (cx, cy) = (i % self.nx, i / self.nx);
            for (dx, dy) in [(1isize, 0isize), (-1, 0), (0, 1), (0, -1)] {
                let (x, y) = (cx as isize + dx, cy as isize + dy);
                if x < 0 || y < 0 || x >= self.nx as isize || y >= self.ny as isize {
                    continue;
                }
                let k = y as usize * self.nx + x as usize;
                // (the highest top within a step up; else what is dropped to, if nothing is in the way on it)
                let Some(&(_, b)) = self.spans[k].iter().rev().find(|s| s.1 <= z + STEP) else { continue };
                if at[k].iter().any(|h| (h - b).abs() < 0.05) || !self.fits(k, b) {
                    continue;
                }
                if self.spans[k].iter().any(|s| s.1 > z + KNEE && s.0 < z + TALL) {
                    continue;
                }
                at[k].push(b);
                step((i, z), (k, b));
                todo.push((k, b));
            }
        }
        at
    }
}

/// the part of a polygon where `sign * p[axis] >= lim`
fn clip(p: &[[f32; 3]], n: usize, axis: usize, lim: f32, sign: f32, out: &mut [[f32; 3]; 12]) -> usize {
    let mut m = 0;
    for k in 0..n {
        let (a, b) = (p[k], p[(k + 1) % n]);
        let (da, db) = (sign * a[axis] - lim, sign * b[axis] - lim);
        if da >= 0.0 {
            out[m] = a;
            m += 1;
        }
        if (da >= 0.0) != (db >= 0.0) {
            let t = da / (da - db);
            out[m] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
            m += 1;
        }
    }
    m
}
