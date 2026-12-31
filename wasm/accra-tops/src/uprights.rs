//! The solid upright faces of what a landmark draws (Quality.lifeCull 2: the walls that can hide a vehicle;
//! wasm/accra-sim walls.rs): rectangles standing on a line in the plan, each wholly covered by the model's own opaque
//! triangles, however it cuts them up. Taken from the drawn triangles themselves, so a wall is never claimed where
//! there is an opening, a window or nothing at all, and a model that changes changes its walls with it.
//!
//! The upright triangles are dealt to their planes. Along each plane the corners' places cut it into strips in which no
//! edge begins or ends: there every triangle's span is a straight line from one end of the strip to the other, so two that
//! meet or overlap at both ends do so all along, and what a chain of them covers is known without sampling. Strips next to
//! each other with the same span are one rectangle. Triangles lower than LOW are passed over (a wall of small pieces is
//! lost, which only hides less).

/// a triangle counts as upright when it leans less than this (the vertical part of its normal: about a degree)
const LEAN: f64 = 0.02;
/// no part of a wall lower than this is looked at (m), and no wall lower or narrower than these is told
const LOW: f64 = 0.25;
const TALL: f32 = 1.2;
const WIDE: f32 = 0.25;
/// corners this near a plane lie in it, and places along it this near each other are one (m)
const FLUSH: f64 = 0.004;
const SAME: f32 = 0.002;
/// planes by their direction and distance: degrees, and this many metres a step
const STEP: f64 = 0.06;
const HEADS: usize = 1 << 12;
/// a strip is not looked into with more pieces side by side than this, and no more walls than this are told of a result
const PILE: usize = 96;
pub const MOST: usize = 4096;
/// the numbers a wall is told in: its ends (east, north; its seen side on the right from the first to the second), bottom,
/// top, 1 where it is seen from both sides, and per end up to two walls that go on from there (their numbers, or -1)
pub const WALL: usize = 11;

/// the finishes with holes in them, or cut to straws (src/render/heroMaterial.ts, src/surface/bar.ts, thatch.ts): logos,
/// thatch, nets and weaves, the painted pictures
pub fn holed(fin: u8) -> bool {
    matches!(fin, 16..=47 | 70 | 80 | 83..=91)
}

struct Plane {
    /// its normal and its distance along it (east, north, from the origin)
    n: [f64; 2],
    d: f64,
    two: bool,
    next: u32,
    tris: u32,
}

/// a triangle in its plane: per corner its place along the wall and its height
#[derive(Clone, Copy)]
struct Tri {
    plane: u32,
    p: [[f32; 2]; 3],
}

#[derive(Clone, Copy)]
struct Wall {
    a: [f32; 2],
    b: [f32; 2],
    z: [f32; 2],
    two: bool,
}

impl Wall {
    fn long(&self) -> f32 {
        let d = [self.b[0] - self.a[0], self.b[1] - self.a[1]];
        (d[0] * d[0] + d[1] * d[1]).sqrt()
    }
}

#[derive(Default)]
pub struct Uprights {
    /// the faces are drawn from both sides
    pub two: bool,
    /// none narrower than this is told (m)
    pub wide: f32,
    origin: [f64; 2],
    planes: Vec<Plane>,
    heads: Vec<u32>,
    tris: Vec<Tri>,
    walls: Vec<Wall>,
    pub out: Vec<f32>,
}

/// A float with a number after it, as one number that sorts as the float does: everything here is put in order by the one
/// sort of such numbers (each kind of thing sorted its own way takes some 8 KB of the module)
fn keyed(v: f32, i: u32) -> u64 {
    let b = v.to_bits();
    ((if b >> 31 == 1 { !b } else { b | 1 << 31 }) as u64) << 32 | i as u64
}

fn head(angle: i64, dist: i64) -> usize {
    ((angle.wrapping_mul(0x9E37_79B1) ^ dist.wrapping_mul(0x85EB_CA77)) as u64 >> 7) as usize & (HEADS - 1)
}

impl Uprights {
    pub fn begin(&mut self, x: f64, y: f64) {
        self.origin = [x, y];
        self.planes.clear();
        self.tris.clear();
        self.walls.clear();
        self.out.clear();
        self.heads.clear();
        self.heads.resize(HEADS, u32::MAX);
        self.two = false;
        self.wide = WIDE;
    }

    /// a triangle in three's axes (x east, y up, z south), world metres
    #[inline]
    #[allow(clippy::too_many_arguments)]
    pub fn tri(&mut self, ax: f64, ay: f64, az: f64, bx: f64, by: f64, bz: f64, cx: f64, cy: f64, cz: f64) {
        if ay.max(by).max(cy) - ay.min(by).min(cy) < LOW {
            return;
        }
        let (ux, uy, uz, vx, vy, vz) = (bx - ax, by - ay, bz - az, cx - ax, cy - ay, cz - az);
        let (nx, ny, nz) = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        let flat2 = nx * nx + nz * nz;
        if ny * ny > LEAN * LEAN * (flat2 + ny * ny) || flat2 < 1e-10 {
            return;
        }
        let l = 1.0 / flat2.sqrt();
        let mut n = [nx * l, -nz * l];
        // (seen from both sides, a plane has no front: one of its two normals stands for both)
        if self.two && (n[0] < -1e-9 || n[0].abs() <= 1e-9 && n[1] < 0.0) {
            n = [-n[0], -n[1]];
        }
        let p = [[ax - self.origin[0], -az - self.origin[1]], [bx - self.origin[0], -bz - self.origin[1]], [cx - self.origin[0], -cz - self.origin[1]]];
        let d = (0..3).map(|k| n[0] * p[k][0] + n[1] * p[k][1]).sum::<f64>() / 3.0;
        // (its direction in 360 steps round, near enough degrees)
        let r = 90.0 * n[1] / (n[0].abs() + n[1].abs());
        let angle = (if n[0] < 0.0 { 180.0 - r } else { r }).floor() as i64;
        let step = (d / STEP).floor() as i64;
        let mut at = u32::MAX;
        'look: for a in [0i64, -1, 1] {
            for s in [0i64, -1, 1] {
                let mut k = self.heads[head((angle + a).rem_euclid(360), step + s)];
                while k != u32::MAX {
                    let q = &self.planes[k as usize];
                    if q.two == self.two && q.n[0] * n[0] + q.n[1] * n[1] > 0.999 && p.iter().all(|c| (q.n[0] * c[0] + q.n[1] * c[1] - q.d).abs() < FLUSH) {
                        at = k;
                        break 'look;
                    }
                    k = q.next;
                }
            }
        }
        if at == u32::MAX {
            at = self.planes.len() as u32;
            let h = head(angle.rem_euclid(360), step);
            self.planes.push(Plane { n, d, two: self.two, next: self.heads[h], tris: 0 });
            self.heads[h] = at;
        }
        let q = &mut self.planes[at as usize];
        q.tris += 1;
        // (along the wall with its seen side on the right)
        let t = [-q.n[1], q.n[0]];
        let place = |c: [f64; 2], h: f64| [(t[0] * c[0] + t[1] * c[1]) as f32, h as f32];
        self.tris.push(Tri { plane: at, p: [place(p[0], ay), place(p[1], by), place(p[2], cy)] });
    }

    /// The walls: how many (`out` holds WALL numbers each, places in the world)
    pub fn finish(&mut self) -> usize {
        // the triangles by their planes, and in each by where they begin
        let from = |t: &Tri| t.p[0][0].min(t.p[1][0]).min(t.p[2][0]);
        let mut next = 0;
        for q in &mut self.planes {
            (q.next, next) = (next, next + q.tris);
        }
        let mut order = vec![0u64; self.tris.len()];
        for (i, t) in self.tris.iter().enumerate() {
            let q = &mut self.planes[t.plane as usize];
            order[q.next as usize] = keyed(from(t), i as u32);
            q.next += 1;
        }
        let mut keys: Vec<u64> = Vec::new();
        let (mut tris, mut cuts, mut live, mut spans, mut open): (Vec<Tri>, Vec<f32>, Vec<usize>, Vec<Span>, Vec<Strip>) = Default::default();
        for k in 0..self.planes.len() {
            let q = &self.planes[k];
            let mine = &mut order[(q.next - q.tris) as usize..q.next as usize];
            mine.sort_unstable();
            tris.clear();
            tris.extend(mine.iter().map(|&i| self.tris[i as u32 as usize]));
            // (a wall takes a piece at least so tall somewhere, and so wide in all)
            let tall = tris.iter().fold((f32::INFINITY, f32::NEG_INFINITY), |s, t| t.p.iter().fold(s, |s, p| (s.0.min(p[1]), s.1.max(p[1]))));
            if tall.1 - tall.0 < TALL {
                continue;
            }
            keys.clear();
            keys.extend(tris.iter().flat_map(|t| t.p.iter().map(|p| keyed(p[0], p[0].to_bits()))));
            keys.sort_unstable();
            cuts.clear();
            for v in keys.iter().map(|&k| f32::from_bits(k as u32)) {
                if cuts.last().is_none_or(|l| v - l > SAME) {
                    cuts.push(v);
                }
            }
            live.clear();
            open.clear();
            let mut next = 0;
            for w in cuts.windows(2) {
                let (u0, u1) = (w[0], w[1]);
                live.retain(|&i| to(&tris[i]) >= u1 - SAME);
                while next < tris.len() && from(&tris[next]) <= u0 + SAME {
                    if to(&tris[next]) >= u1 - SAME {
                        live.push(next);
                    }
                    next += 1;
                }
                if live.is_empty() || live.len() > PILE {
                    close(&mut open, &mut self.walls, &self.planes[k], self.origin);
                    continue;
                }
                spans.clear();
                spans.extend(live.iter().map(|&i| Span::of(&tris[i], u0, u1)));
                strips(&mut spans, |z0, z1| {
                    // (going on from the strip before with much the same span: one wall, as high as the lower and as low as
                    // the higher of the two)
                    for s in open.iter_mut().filter(|s| s.u1 == u0 && !s.on) {
                        let (lo, hi) = (s.z[0].max(z0), s.z[1].min(z1));
                        if hi - lo >= 0.93 * (s.z[1] - s.z[0]).max(z1 - z0) {
                            (s.u1, s.z, s.on) = (u1, [lo, hi], true);
                            return;
                        }
                    }
                    open.push(Strip { u0, u1, z: [z0, z1], on: true });
                });
                let (walls, plane, origin) = (&mut self.walls, &self.planes[k], self.origin);
                open.retain_mut(|s| {
                    if !s.on {
                        s.told(walls, plane, origin);
                    }
                    core::mem::replace(&mut s.on, false)
                });
            }
            close(&mut open, &mut self.walls, &self.planes[k], self.origin);
        }
        if self.wide > WIDE {
            let w = self.wide * self.wide;
            self.walls.retain(|q| (q.b[0] - q.a[0]).powi(2) + (q.b[1] - q.a[1]).powi(2) >= w);
        }
        if self.walls.len() > MOST {
            keys.clear();
            keys.extend(self.walls.iter().enumerate().map(|(i, w)| keyed(-w.long() * (w.z[1] - w.z[0]), i as u32)));
            keys.sort_unstable();
            self.walls = keys[..MOST].iter().map(|&i| self.walls[i as u32 as usize]).collect();
        }
        self.join();
        self.walls.len()
    }

    /// which walls go on from each end of each: those that touch it there and stand at least as low and as high
    fn join(&mut self) {
        const CELL: f32 = 4.0;
        const TOUCH: f32 = 0.003;
        const REACH: f32 = 0.05;
        // (a model is some hundred metres wide: its cells' numbers are told apart by their low sixteen bits)
        let cell = |x: i32, y: i32| (x as u16 as u64) << 48 | (y as u16 as u64) << 32;
        let key = |x: f32, y: f32| [(x / CELL).floor() as i32, (y / CELL).floor() as i32];
        let mut cells: Vec<u64> = Vec::new();
        for (i, w) in self.walls.iter().enumerate() {
            // (along the wall, a step at most half a cell: a long wall askew is not in every cell of its box)
            let n = (w.long() / (0.5 * CELL)).ceil().max(1.0) as i32;
            for k in 0..=n {
                let t = k as f32 / n as f32;
                let (x, y) = (w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t);
                for (dx, dy) in [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)] {
                    let c = key(x, y);
                    cells.push(cell(c[0] + dx, c[1] + dy) | i as u64);
                }
            }
        }
        cells.sort_unstable();
        cells.dedup();
        for (i, w) in self.walls.iter().enumerate() {
            let mut on = [[-1.0f32; 2]; 2];
            for (e, p) in [w.a, w.b].into_iter().enumerate() {
                let c = key(p[0], p[1]);
                let c = cell(c[0], c[1]);
                let from = cells.partition_point(|q| *q < c);
                // (the two that go on furthest)
                let mut best = [(-1.0f32, 0.0f32); 2];
                for j in cells[from..].iter().take_while(|q| **q >> 32 == c >> 32).map(|q| *q as u32) {
                    let v = &self.walls[j as usize];
                    if j as usize == i || v.z[0] > w.z[0] + REACH || v.z[1] < w.z[1] - REACH {
                        continue;
                    }
                    let d = [v.b[0] - v.a[0], v.b[1] - v.a[1]];
                    let l2 = d[0] * d[0] + d[1] * d[1];
                    let t = (((p[0] - v.a[0]) * d[0] + (p[1] - v.a[1]) * d[1]) / l2).max(0.0).min(1.0);
                    let off = [v.a[0] + d[0] * t - p[0], v.a[1] + d[1] * t - p[1]];
                    if off[0] * off[0] + off[1] * off[1] > TOUCH * TOUCH {
                        continue;
                    }
                    let goes = l2.sqrt() * t.max(1.0 - t);
                    if goes > best[0].1 {
                        best = [(j as f32, goes), best[0]];
                    } else if goes > best[1].1 {
                        best[1] = (j as f32, goes);
                    }
                }
                on[e] = [best[0].0, best[1].0];
            }
            self.out.extend([w.a[0], w.a[1], w.b[0], w.b[1], w.z[0], w.z[1], w.two as u32 as f32, on[0][0], on[0][1], on[1][0], on[1][1]]);
        }
    }
}

fn to(t: &Tri) -> f32 {
    t.p[0][0].max(t.p[1][0]).max(t.p[2][0])
}

/// what a triangle covers of a strip, at its two ends: from, to
#[derive(Clone, Copy)]
struct Span {
    lo: [f32; 2],
    hi: [f32; 2],
    done: bool,
}

impl Span {
    fn of(t: &Tri, u0: f32, u1: f32) -> Span {
        let (from, upto) = (t.p[0][0].min(t.p[1][0]).min(t.p[2][0]), to(t));
        let at = |u: f32| {
            let u = u.max(from).min(upto); // (not `clamp`: its panic writes floats out, 20 KB of the module)
            let (mut lo, mut hi) = (f32::INFINITY, f32::NEG_INFINITY);
            for k in 0..3 {
                let (a, b) = (t.p[k], t.p[(k + 1) % 3]);
                let (a, b) = if a[0] <= b[0] { (a, b) } else { (b, a) };
                if u < a[0] || u > b[0] {
                    continue;
                }
                if b[0] - a[0] < 1e-6 {
                    lo = lo.min(a[1]).min(b[1]);
                    hi = hi.max(a[1]).max(b[1]);
                } else {
                    let v = a[1] + (b[1] - a[1]) * ((u - a[0]) / (b[0] - a[0]));
                    lo = lo.min(v);
                    hi = hi.max(v);
                }
            }
            (lo, hi)
        };
        let (a, b) = (at(u0), at(u1));
        Span { lo: [a.0, b.0], hi: [a.1, b.1], done: false }
    }
    /// do two meet all along the strip
    fn meets(&self, o: &Span) -> bool {
        (0..2).all(|e| self.lo[e] <= o.hi[e] + SAME && o.lo[e] <= self.hi[e] + SAME)
    }
}

/// every run of spans that hang together, as the part of it that is covered from one end of the strip to the other
fn strips(spans: &mut [Span], mut tell: impl FnMut(f32, f32)) {
    // (a few, mostly: each put in its place among those before it)
    for i in 1..spans.len() {
        let s = spans[i];
        let mut j = i;
        while j > 0 && spans[j - 1].lo[0] + spans[j - 1].lo[1] > s.lo[0] + s.lo[1] {
            spans[j] = spans[j - 1];
            j -= 1;
        }
        spans[j] = s;
    }
    for i in 0..spans.len() {
        if spans[i].done {
            continue;
        }
        spans[i].done = true;
        let mut run = [0usize; PILE];
        let (mut n, mut k) = (1, 0);
        run[0] = i;
        while k < n {
            let s = spans[run[k]];
            for (j, o) in spans.iter_mut().enumerate() {
                if !o.done && s.meets(o) {
                    o.done = true;
                    run[n] = j;
                    n += 1;
                }
            }
            k += 1;
        }
        // (each of the run covers, all along, from the higher of its lower ends to the lower of its upper ones)
        let z0 = run[..n].iter().fold(f32::INFINITY, |z, &j| z.min(spans[j].lo[0].max(spans[j].lo[1])));
        let z1 = run[..n].iter().fold(f32::NEG_INFINITY, |z, &j| z.max(spans[j].hi[0].min(spans[j].hi[1])));
        if z1 - z0 >= TALL {
            tell(z0, z1);
        }
    }
}

struct Strip {
    u0: f32,
    u1: f32,
    z: [f32; 2],
    on: bool,
}

impl Strip {
    fn told(&self, walls: &mut Vec<Wall>, q: &Plane, origin: [f64; 2]) {
        if self.u1 - self.u0 < WIDE {
            return;
        }
        let at = |u: f32| [(origin[0] + q.n[0] * q.d - q.n[1] * u as f64) as f32, (origin[1] + q.n[1] * q.d + q.n[0] * u as f64) as f32];
        walls.push(Wall { a: at(self.u0), b: at(self.u1), z: self.z, two: q.two });
    }
}

fn close(open: &mut Vec<Strip>, walls: &mut Vec<Wall>, q: &Plane, origin: [f64; 2]) {
    for s in open.drain(..) {
        s.told(walls, q, origin);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Rand(u32);
    impl Rand {
        fn u(&mut self) -> f64 {
            self.0 ^= self.0 << 13;
            self.0 ^= self.0 >> 17;
            self.0 ^= self.0 << 5;
            (self.0 >> 8) as f64 / 16_777_216.0
        }
    }

    /// A face looking south (anticlockwise as it is looked at from there; three's z grows southward): told from west to east,
    /// its seen side on the right
    #[test]
    fn the_seen_side_is_on_the_right() {
        let mut u = Uprights::default();
        u.begin(0.0, 0.0);
        let q = [[0.0, 0.0, 0.0], [4.0, 0.0, 0.0], [4.0, 3.0, 0.0], [0.0, 3.0, 0.0]];
        for [a, b, c] in [[0, 1, 2], [0, 2, 3]].map(|t| t.map(|k: usize| q[k])) {
            u.tri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
        }
        assert_eq!(u.finish(), 1);
        let near = |i: usize, v: f32| (u.out[i] - v).abs() < 1e-4;
        assert!(near(0, 0.0) && near(1, 0.0) && near(2, 4.0) && near(3, 0.0) && near(4, 0.0) && near(5, 3.0) && u.out[6] == 0.0, "{:?}", u.out);
    }

    /// Straight walls with openings, their solid parts cut up as models come (cells, slabs over each other, triangles of any
    /// shape), standing any way round: whatever is told is drawn, all of it, and most of what is drawn is told
    #[test]
    fn no_wall_over_an_opening() {
        let mut r = Rand(51);
        let (mut told, mut drawn, mut joined) = (0.0, 0.0, 0);
        for _ in 0..600 {
            let mut u = Uprights::default();
            let at = [9000.0 + 200.0 * r.u(), -5000.0 + 200.0 * r.u()];
            u.begin(at[0], at[1]);
            u.two = r.u() < 0.5;
            // (three walls end to end, each its own openings: [x0, x1, z0, z1] along it)
            let mut walls: Vec<([f64; 2], [f64; 2], f64, f64, Vec<[f64; 4]>)> = Vec::new();
            let (mut p, mut way) = (at, r.u() * 6.2832);
            for _ in 0..3 {
                let (l, h) = (2.0 + 14.0 * r.u(), 2.4 + 3.0 * r.u());
                let d = [way.cos(), way.sin()];
                let mut holes: Vec<[f64; 4]> = Vec::new();
                for _ in 0..(r.u() * 4.0) as usize {
                    let (w, x) = (0.3 + 2.0 * r.u(), r.u() * l);
                    let z = if r.u() < 0.4 { 0.0 } else { h * r.u() * 0.6 };
                    holes.push([x, (x + w).min(l), z, (z + 0.4 + 1.8 * r.u()).min(h)]);
                }
                // its solid part in cells between the openings' edges, and some more cuts
                let mut xs: Vec<f64> = holes.iter().flat_map(|o| [o[0], o[1]]).chain([0.0, l]).chain((0..3).map(|_| r.u() * l)).collect();
                let mut zs: Vec<f64> = holes.iter().flat_map(|o| [o[2], o[3]]).chain([0.0, h]).chain((0..2).map(|_| r.u() * h)).collect();
                xs.sort_by(f64::total_cmp);
                zs.sort_by(f64::total_cmp);
                let put = |u: &mut Uprights, a: [f64; 2], b: [f64; 2], c: [f64; 2]| {
                    let q = |v: [f64; 2]| [p[0] + d[0] * v[0], v[1] + 10.0, -(p[1] + d[1] * v[0])];
                    let (a, b, c) = (q(a), q(b), q(c));
                    u.tri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
                };
                for x in xs.windows(2) {
                    for z in zs.windows(2) {
                        let m = [0.5 * (x[0] + x[1]), 0.5 * (z[0] + z[1])];
                        if holes.iter().any(|o| m[0] > o[0] && m[0] < o[1] && m[1] > o[2] && m[1] < o[3]) {
                            continue;
                        }
                        // (two triangles either way, or four about a point inside)
                        let c = [[x[0], z[0]], [x[1], z[0]], [x[1], z[1]], [x[0], z[1]]];
                        if r.u() < 0.3 {
                            let i = [x[0] + (x[1] - x[0]) * (0.2 + 0.6 * r.u()), z[0] + (z[1] - z[0]) * (0.2 + 0.6 * r.u())];
                            (0..4).for_each(|k| put(&mut u, c[k], c[(k + 1) % 4], i));
                        } else {
                            let k = (r.u() < 0.5) as usize;
                            put(&mut u, c[k], c[k + 1], c[k + 2]);
                            put(&mut u, c[k], c[k + 2], c[(k + 3) % 4]);
                        }
                    }
                }
                drawn += l * h - holes.iter().map(|o| (o[1] - o[0]) * (o[3] - o[2])).sum::<f64>();
                walls.push((p, d, l, h, holes));
                p = [p[0] + d[0] * l, p[1] + d[1] * l];
                way += 2.4 * r.u() - 1.2;
            }
            let n = u.finish();
            assert_eq!(u.out.len(), n * WALL);
            for (i, w) in u.out.chunks_exact(WALL).enumerate() {
                let (a, b) = ([w[0] as f64, w[1] as f64], [w[2] as f64, w[3] as f64]);
                told += (b[0] - a[0]).hypot(b[1] - a[1]) * (w[5] - w[4]) as f64;
                // on one of the three, and clear of its openings
                let on = walls.iter().any(|(p, d, l, h, holes)| {
                    let along = |c: [f64; 2]| ((c[0] - p[0]) * d[0] + (c[1] - p[1]) * d[1], ((c[1] - p[1]) * d[0] - (c[0] - p[0]) * d[1]).abs());
                    let ((x0, o0), (x1, o1)) = (along(a), along(b));
                    let (x0, x1) = (x0.min(x1), x0.max(x1));
                    let (z0, z1) = (w[4] as f64 - 10.0, w[5] as f64 - 10.0);
                    let e = 0.006;
                    o0 < e && o1 < e && x0 > -e && x1 < l + e && z0 > -e && z1 < h + e
                        && !holes.iter().any(|o| x0 + e < o[1] && x1 - e > o[0] && z0 + e < o[3] && z1 - e > o[2])
                });
                assert!(on, "a wall told where there is none: {w:?}");
                // (one goes on from another: they touch, and stand as low and as high)
                for (e, p) in [a, b].into_iter().enumerate() {
                    for &j in &w[7 + 2 * e..9 + 2 * e] {
                        if j < 0.0 {
                            continue;
                        }
                        joined += 1;
                        let v = &u.out[j as usize * WALL..][..WALL];
                        let (c, d) = ([v[0] as f64, v[1] as f64], [(v[2] - v[0]) as f64, (v[3] - v[1]) as f64]);
                        let t = (((p[0] - c[0]) * d[0] + (p[1] - c[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1])).clamp(0.0, 1.0);
                        let off = (c[0] + d[0] * t - p[0]).hypot(c[1] + d[1] * t - p[1]);
                        assert!(j as usize != i && off < 0.005 && v[4] <= w[4] + 0.051 && v[5] >= w[5] - 0.051);
                    }
                }
            }
        }
        println!("{told:.0} of {drawn:.0} square metres told, {joined} joins");
        assert!(told > 0.5 * drawn && joined > 500);
    }
}
