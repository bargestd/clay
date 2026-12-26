//! What hides a vehicle from where the camera is, whichever way it looks (Quality.lifeCull 2; src/npc/life.ts): the solid
//! walls round it, drawn into a small round picture: 2,048 directions, and in each 32 steps of how steeply a line of sight
//! falls or rises. A step holds how far the nearest wall reaches that fills it. A vehicle is hidden when every step it takes
//! up is filled nearer than the vehicle begins.
//!
//! The answer is used later than it is made, by a camera that has gone on by up to `eps` metres, and it holds for all of
//! them at once: a step is filled only when a wall meets every line of sight that falls in it, to any point behind the wall,
//! from every place within eps. A wall is taken as a sheet, a run of upright sides that all face the camera:
//! - as the camera's end of such a line moves, the line can only come off the sheet round one of its two ends, so the
//!   directions within asin(eps / distance) of either are left out;
//! - a line that meets a side's plane (`p` metres off, met at an angle whose cosine is c) stands there no higher than
//!   eps + slope * (p + eps) / c when it rises and eps + slope * (p - eps) / c when it falls, and no lower than the same with
//!   the signs turned round: from which slopes the side fills follows, by its top and its bottom;
//! - near a corner the line may meet either of its two sides: there both must do;
//! - what is nearer than the near plane reaches is not drawn, and hides nothing.
//! Nothing is taken for solid but what is given: a generated building's outline from the ground to under its eaves
//! (src/gen/occluders.ts), and the uprights found in what a landmark draws (wasm/accra-tops uprights.rs).
//!
//! No sine is taken: a direction is its share y / (|x| + |y|), which grows with the angle.

/// directions to a quarter of the circle
const QUARTER: usize = 512;
pub const DIRS: usize = 4 * QUARTER;
/// walls further off than this hide little that costs anything (m)
pub const RANGE: f32 = 160.0;
/// the upper edges of the steps of slope (height over distance); the first reaches down to straight below
const ROWS: usize = 32;
const EDGE: [f32; ROWS] = [
    -1.2, -0.9, -0.68, -0.52, -0.4, -0.32, -0.26, -0.21, -0.17, -0.14, -0.115, -0.095, -0.078, -0.064, -0.052, -0.042, -0.034, -0.027, -0.021, -0.015, -0.01, -0.005,
    0.0, 0.006, 0.013, 0.022, 0.034, 0.05, 0.075, 0.11, 0.16, 0.24,
];
/// a step's distance is kept in these (of a metre), rounded up
const UNIT: f32 = 64.0;
const NONE: u16 = u16::MAX;
/// two walls that go on from each other stand at least so nearly as low and as high (m; uprights.rs REACH)
const REACH: f32 = 0.05;
/// how far the walls given may lie from the ones drawn (m): the buildings' corners come in whole decimetres, the uprights as
/// they are drawn, but for what is let pass where they are put together. The camera is taken for so much further off
const OFF_RINGS: f32 = 0.08;
const OFF_PANELS: f32 = 0.01;

/// numbers to an upright as it comes (uprights.rs WALL): its ends (east, north; its seen side on the right from the first to
/// the second), bottom, top, 1 where it is seen from both sides, and per end up to two that go on from there (-1: none)
pub const PANEL: usize = 11;

/// the walls of one building chunk or one model
struct Set {
    key: i32,
    at: [f32; 2],
    /// its walls' box (east, north), and per building where its record starts, its middle and how far it reaches
    lo: [f32; 2],
    hi: [f32; 2],
    each: Vec<(u32, [f32; 3])>,
    /// buildings: per building n, y0, y1 (dm, absolute), then n corners (dm from the chunk's middle, x east, y north),
    /// anticlockwise
    rings: Vec<i16>,
    /// or uprights, PANEL numbers each
    panels: Vec<f32>,
}

pub struct Walls {
    sets: Vec<Set>,
    /// the direction each step of the circle starts at
    unit: Vec<[f32; 2]>,
    /// per direction and slope, how far the nearest wall that fills it reaches
    near: Vec<[u16; ROWS]>,
    /// the camera's place, and how far off its near plane may still cut a wall
    eye: [f32; 3],
    cut: f32,
    /// scratch: a building's corners from the camera, a run of sides with their directions, and per direction of the run the
    /// lowest and highest slope filled and how far it reaches
    ring: Vec<[f32; 2]>,
    run: Vec<([f32; 2], f32)>,
    fill: Vec<[f32; 3]>,
    /// walls looked at and sheets drawn at the last `look` (the checks')
    pub seen: [u32; 2],
}

impl Default for Walls {
    fn default() -> Walls {
        let unit = (0..=DIRS)
            .map(|k| {
                let f = (k % QUARTER) as f32 / QUARTER as f32;
                let (x, y) = match k / QUARTER % 4 { 0 => (1.0 - f, f), 1 => (-f, 1.0 - f), 2 => (f - 1.0, -f), _ => (f, f - 1.0) };
                let l = (x * x + y * y).sqrt();
                [x / l, y / l]
            })
            .collect();
        Walls { sets: Vec::new(), unit, near: vec![[NONE; ROWS]; DIRS], eye: [0.0; 3], cut: 0.0, ring: Vec::new(), run: Vec::new(), fill: Vec::new(), seen: [0; 2] }
    }
}

/// a direction as 0 .. 4, growing anticlockwise from east
#[inline]
fn dir(p: [f32; 2]) -> f32 {
    let r = p[1] / (p[0].abs() + p[1].abs());
    if p[0] < 0.0 { 2.0 - r } else if p[1] < 0.0 { 4.0 + r } else { r }
}
#[inline]
fn cross(a: [f32; 2], b: [f32; 2]) -> f32 {
    a[0] * b[1] - a[1] * b[0]
}
#[inline]
fn dot(a: [f32; 2], b: [f32; 2]) -> f32 {
    a[0] * b[0] + a[1] * b[1]
}
#[inline]
fn len(a: [f32; 2]) -> f32 {
    dot(a, a).sqrt()
}
/// `p` turned anticlockwise by the angle whose sine is `s`
#[inline]
fn turned(p: [f32; 2], s: f32) -> [f32; 2] {
    let c = (1.0 - s * s).max(0.0).sqrt();
    [p[0] * c - p[1] * s, p[0] * s + p[1] * c]
}
/// from one direction on to another, anticlockwise, less than a turn
#[inline]
fn on(from: f32, to: f32) -> f32 {
    let d = to - from;
    if d < 0.0 { d + 4.0 } else { d }
}
/// a direction kept clear of an end at `p` (at more than eps) by the angle asin(eps / its distance), as steps of `dir`
#[inline]
fn clear(p: [f32; 2], eps: f32, way: f32) -> f32 {
    let (a, b) = (dir(p), dir(turned(p, way * (eps / len(p)).min(1.0))));
    if way > 0.0 { on(a, b) } else { on(b, a) }
}

impl Walls {
    /// A building chunk's walls, by its key: the chunk's middle, and its buildings
    pub fn add(&mut self, key: i32, ox: f32, oy: f32, data: Vec<i16>) {
        self.remove(key);
        let mut c = Set { key, at: [ox, oy], lo: [f32::INFINITY; 2], hi: [f32::NEG_INFINITY; 2], each: Vec::new(), rings: Vec::new(), panels: Vec::new() };
        let mut i = 0;
        while i + 3 <= data.len() {
            let n = data[i] as usize;
            if n < 3 || i + 3 + 2 * n > data.len() {
                break;
            }
            let ring = data[i + 3..i + 3 + 2 * n].as_chunks::<2>().0;
            let s = ring.iter().fold([0.0f32; 2], |s, p| [s[0] + p[0] as f32, s[1] + p[1] as f32]);
            let m = [ox + 0.1 * s[0] / n as f32, oy + 0.1 * s[1] / n as f32];
            let r = ring.iter().fold(0.0f32, |r, p| r.max((ox + 0.1 * p[0] as f32 - m[0]).powi(2) + (oy + 0.1 * p[1] as f32 - m[1]).powi(2))).sqrt();
            c.round(m, r);
            c.each.push((i as u32, [m[0], m[1], r]));
            i += 3 + 2 * n;
        }
        c.rings = data;
        if !c.each.is_empty() {
            self.sets.push(c);
        }
    }

    /// A model's uprights, by its key (PANEL numbers each)
    pub fn add_panels(&mut self, key: i32, data: Vec<f32>) {
        self.remove(key);
        let mut c = Set { key, at: [0.0; 2], lo: [f32::INFINITY; 2], hi: [f32::NEG_INFINITY; 2], each: Vec::new(), rings: Vec::new(), panels: Vec::new() };
        for (i, w) in data.as_chunks::<PANEL>().0.iter().enumerate() {
            let (m, r) = ([0.5 * (w[0] + w[2]), 0.5 * (w[1] + w[3])], 0.5 * len([w[2] - w[0], w[3] - w[1]]));
            c.round(m, r);
            c.each.push((i as u32, [m[0], m[1], r]));
        }
        c.panels = data;
        if !c.each.is_empty() {
            self.sets.push(c);
        }
    }

    pub fn remove(&mut self, key: i32) {
        self.sets.retain(|c| c.key != key);
    }

    pub fn any(&self) -> bool {
        !self.sets.is_empty()
    }

    /// The walls round a camera (east, north, height) looking the way `fwd` points, for every place within `eps` of it.
    /// `cut`: how far off its near plane may cut a wall open. Walls wholly behind it are passed over: they hide next to
    /// nothing that a turn of 45 degrees brings into the picture.
    pub fn look(&mut self, at: [f32; 3], fwd: [f32; 3], eps: f32, cut: f32) {
        self.near.fill([NONE; ROWS]);
        self.seen = [0; 2];
        (self.eye, self.cut) = (at, cut);
        // (looking steeply up or down, what is behind it may be in the picture)
        let level = len([fwd[0], fwd[1]]);
        let ahead = if level > 0.8 { [fwd[0] / level, fwd[1] / level] } else { [0.0; 2] };
        let sets = core::mem::take(&mut self.sets);
        let mut ring = core::mem::take(&mut self.ring);
        for c in &sets {
            let off = [0, 1].map(|k| (c.lo[k] - at[k]).max(at[k] - c.hi[k]).max(0.0));
            if dot(off, off) > RANGE * RANGE {
                continue;
            }
            for &(i, [mx, my, r]) in &c.each {
                let m = [mx - at[0], my - at[1]];
                if dot(m, m) > (RANGE + r) * (RANGE + r) || dot(m, ahead) < -r {
                    continue;
                }
                self.seen[0] += 1;
                if !c.panels.is_empty() {
                    self.panel(c.panels.as_chunks().0, i as usize, eps + OFF_PANELS);
                    continue;
                }
                let i = i as usize;
                let n = c.rings[i] as usize;
                let o = [c.at[0] - at[0], c.at[1] - at[1]];
                ring.clear();
                ring.extend(c.rings[i + 3..i + 3 + 2 * n].as_chunks::<2>().0.iter().map(|p| [o[0] + 0.1 * p[0] as f32, o[1] + 0.1 * p[1] as f32]));
                self.building(&ring, [i + 1, i + 2].map(|k| 0.1 * c.rings[k] as f32 - at[2]), eps + OFF_RINGS);
            }
        }
        (self.sets, self.ring) = (sets, ring);
    }

    /// a closed building's sides that face the camera wherever within eps it is, run by run
    fn building(&mut self, ring: &[[f32; 2]], z: [f32; 2], eps: f32) {
        let n = ring.len();
        // (anticlockwise: a side seen from outside goes clockwise about the camera)
        let faces = |k: usize| {
            let (a, b) = (ring[k % n], ring[(k + 1) % n]);
            -cross(a, b) > eps * len([b[0] - a[0], b[1] - a[1]]) * 1.001
        };
        for k in 0..n {
            if !faces(k) || faces(k + n - 1) {
                continue;
            }
            let mut m = 1;
            while m < n && faces(k + m) {
                m += 1;
            }
            // (from its last corner back: anticlockwise about the camera)
            self.run.clear();
            self.run.extend((0..=m).rev().map(|j| (ring[(k + j) % n], 0.0)));
            self.sheet(z[0], z[1], eps, None);
        }
    }

    /// one of a model's uprights, with what goes on from its two ends
    fn panel(&mut self, all: &[[f32; PANEL]], i: usize, eps: f32) {
        let eye = self.eye;
        // the wall's ends from the camera, anticlockwise about it; none where it is not seen from here, or on edge
        let seen = |w: &[f32; PANEL]| -> Option<[[f32; 2]; 2]> {
            let (a, b) = ([w[0] - eye[0], w[1] - eye[1]], [w[2] - eye[0], w[3] - eye[1]]);
            let (d, l) = (cross(a, b), eps * len([b[0] - a[0], b[1] - a[1]]) * 1.001);
            // (its seen side on the right of a -> b: from there it goes clockwise about whoever looks)
            if d < -l { Some([b, a]) } else if w[6] > 0.0 && d > l { Some([a, b]) } else { None }
        };
        let w = &all[i];
        let Some([a, b]) = seen(w) else { return };
        let (mut z0, mut z1) = (w[4], w[5]);
        let turned = a != [w[0] - eye[0], w[1] - eye[1]];
        self.run.clear();
        self.run.extend([(a, 0.0), (b, 0.0)]);
        for e in 0..2 {
            let p = [a, b][e];
            let way = [-1.0, 1.0][e];
            // the one that goes on furthest round
            let mut best: Option<([f32; 2], usize, f32)> = None;
            for k in 0..2 {
                let j = w[7 + 2 * (e ^ turned as usize) + k];
                let Some(v) = (j >= 0.0).then(|| all.get(j as usize)).flatten() else { continue };
                if v[4] > w[4] + REACH || v[5] < w[5] - REACH {
                    continue;
                }
                let Some(s) = seen(v) else { continue };
                let f = s[e];
                // (further round than this end, and by more than its own end is drawn in)
                let far = cross(p, f) * way;
                if far <= 0.0 || dot(p, f) <= 0.0 {
                    continue;
                }
                let gain = far / (len(p) * len(f)) - eps / len(f) + eps / len(p);
                if gain > best.map_or(0.0, |b| b.2) {
                    best = Some((f, j as usize, gain));
                }
            }
            if let Some((f, j, _)) = best {
                (z0, z1) = (z0.max(all[j][4]), z1.min(all[j][5]));
                if e == 0 { self.run.insert(0, (f, 0.0)); } else { self.run.push((f, 0.0)); }
            }
        }
        self.sheet(z0 - eye[2], z1 - eye[2], eps, Some((a, b)));
    }

    /// The sheet in `run`, corner to corner, anticlockwise about the camera, from height z0 to z1 over the camera's own.
    /// `only`: of a wall and what goes on from it, the wall's own ends: no direction past them is written
    fn sheet(&mut self, z0: f32, z1: f32, eps: f32, only: Option<([f32; 2], [f32; 2])>) {
        let q = QUARTER as f32;
        let mut run = core::mem::take(&mut self.run);
        // the directions of its corners, never falling; its ends drawn in
        let first = dir(run[0].0);
        run[0].1 = first;
        for k in 1..run.len() {
            run[k].1 = run[k - 1].1 + on(run[k - 1].1 % 4.0, dir(run[k].0));
        }
        let m = run.len() - 1;
        let (mut from, mut to) = (first + clear(run[0].0, eps, 1.0), run[m].1 - clear(run[m].0, eps, -1.0));
        if let Some((a, b)) = only {
            // (the steps its own ends are in are filled by it and its neighbour together)
            let at = |p: [f32; 2]| first + on(first, dir(p));
            if run[0].0 != a { from = from.max((at(a) * q).floor() / q); }
            if run[m].0 != b { to = to.min((at(b) * q).ceil() / q); }
        }
        let (i0, i1) = ((from * q).ceil() as i32, (to * q).floor() as i32);
        // (a sheet all sides of which face the camera takes up less than half a turn, unless it goes round it)
        if i0 >= i1 || i1 - i0 > DIRS as i32 {
            self.run = run;
            return;
        }
        self.seen[1] += 1;
        let mut fill = core::mem::take(&mut self.fill);
        fill.clear();
        fill.resize((i1 - i0) as usize, [f32::NEG_INFINITY, f32::INFINITY, 0.0]);
        for s in run.windows(2) {
            let ((a, da), (b, db)) = (s[0], s[1]);
            let e = [b[0] - a[0], b[1] - a[1]];
            let l = len(e);
            if l < 1e-4 {
                continue;
            }
            // the way straight at it (its plane is p off), and the slopes its foot and its top fill, over the cosine
            let n = [e[1] / l, -e[0] / l];
            let p = dot(a, n);
            let top = (z1 - eps) / if z1 > eps { p + eps } else { p - eps };
            let foot = (z0 + eps) / if z0 < -eps { p + eps } else { p - eps };
            let most = len(a).max(len(b));
            // how far past its corners a line through it may be aimed: by the distance there, or (where it comes nearer at
            // once) by its nearest
            let past = |c: [f32; 2], d: f32, inward: i32| -> i32 {
                let r = len(c);
                let steps = (1.1 * eps / r * q).ceil() as i32 + 1;
                let i = (d * q) as i32 + inward * steps;
                let cos = dot(self.unit[(i & (DIRS as i32 - 1)) as usize], n);
                if cos > 0.0 && p / cos >= 0.92 * r && eps < 0.3 * r {
                    steps
                } else {
                    // (its nearest point: straight ahead, or its nearer corner)
                    let near = if dot(a, e) < 0.0 && dot(b, e) > 0.0 { p } else { len(a).min(len(b)) };
                    (1.5708 * eps / near * q).ceil() as i32 + 1
                }
            };
            let (own0, own1) = ((da * q).floor() as i32, (db * q).ceil() as i32);
            let (k0, k1) = ((own0 - past(a, da, 1)).max(i0), (own1 + past(b, db, -1)).min(i1));
            if k0 >= k1 {
                continue;
            }
            let cos = |i: i32| dot(self.unit[(i & (DIRS as i32 - 1)) as usize], n);
            let mut c0 = cos(k0);
            for i in k0..k1 {
                let c1 = cos(i + 1);
                let (lo, hi) = (c0.min(c1).max(0.0), c0.max(c1) * 1.00001);
                c0 = c1;
                // (past its plane's horizon no line from here meets it)
                if hi <= 0.0 {
                    continue;
                }
                let f = &mut fill[(i - i0) as usize];
                f[0] = f[0].max(foot * if foot < 0.0 { lo } else { hi });
                f[1] = f[1].min(top * if top > 0.0 { lo } else { hi });
                // (from the nearest of the places the line may be cut open here)
                if p - eps < self.cut * hi {
                    f[1] = f32::NEG_INFINITY;
                }
                if i >= own0 && i < own1 {
                    f[2] = f[2].max(if lo > 1e-4 { (p / lo).min(most) } else { most });
                }
            }
        }
        let (mut r0, mut r1) = (1usize, 1usize);
        for (k, &[lo, hi, far]) in fill.iter().enumerate() {
            if !(hi > EDGE[0]) || lo >= hi || far * UNIT >= (NONE - 2) as f32 {
                continue;
            }
            // (the steps from `r0` up to and without `r1` lie between the two slopes, which change little from one direction to
            // the next. The first has no lower edge: no wall reaches down to straight below)
            while r0 > 1 && EDGE[r0 - 2] >= lo { r0 -= 1; }
            while r0 < ROWS && EDGE[r0 - 1] < lo { r0 += 1; }
            while r1 < ROWS && EDGE[r1] <= hi { r1 += 1; }
            while r1 > 0 && EDGE[r1 - 1] > hi { r1 -= 1; }
            if r0 >= r1 {
                continue;
            }
            let d = (far * UNIT).ceil() as u16 + 1;
            for v in &mut self.near[((i0 + k as i32) & (DIRS as i32 - 1)) as usize][r0..r1] {
                *v = (*v).min(d);
            }
        }
        (self.run, self.fill) = (run, fill);
    }

    /// Is all of a thing behind walls: the corners of the ground it stands on (east, north, in the world: it is within their
    /// hull), and its lowest and highest height
    pub fn hides(&self, corners: &[[f32; 2]], z: [f32; 2]) -> bool {
        let from = |p: &[f32; 2]| [p[0] - self.eye[0], p[1] - self.eye[1]];
        let m = corners.iter().map(from).fold([0.0f32; 2], |s, p| [s[0] + p[0], s[1] + p[1]]);
        let l = len(m);
        if l < 1e-3 {
            return false;
        }
        let m = [m[0] / l, m[1] / l];
        // (all of it is at least this far off, and no part further than that)
        let (mut begins, mut ends) = (f32::INFINITY, 0.0f32);
        let mid = dir(m);
        let (mut d0, mut d1) = (0.0f32, 0.0f32);
        for p in corners.iter().map(from) {
            begins = begins.min(dot(p, m));
            ends = ends.max(dot(p, p));
            let mut d = dir(p) - mid;
            if d > 2.0 { d -= 4.0 } else if d < -2.0 { d += 4.0 }
            d0 = d0.min(d);
            d1 = d1.max(d);
        }
        if begins <= 0.5 {
            return false;
        }
        let ends = ends.sqrt();
        let (z0, z1) = (z[0] - self.eye[2], z[1] - self.eye[2]);
        let (lo, hi) = (z0 / if z0 < 0.0 { begins } else { ends }, z1 / if z1 > 0.0 { begins } else { ends });
        if hi > EDGE[ROWS - 1] {
            return false;
        }
        let r0 = EDGE.partition_point(|e| *e < lo);
        let r1 = EDGE.partition_point(|e| *e < hi).max(r0);
        let far = (begins * UNIT).min((NONE - 1) as f32) as u16;
        let q = QUARTER as f32;
        let (i0, i1) = (((mid + d0) * q - 0.01).floor() as i32, ((mid + d1) * q + 0.01).floor() as i32);
        (i0..=i1).all(|i| self.near[(i & (DIRS as i32 - 1)) as usize][r0..=r1].iter().all(|v| *v <= far))
    }
}

impl Set {
    fn round(&mut self, m: [f32; 2], r: f32) {
        for k in 0..2 {
            self.lo[k] = self.lo[k].min(m[k] - r);
            self.hi[k] = self.hi[k].max(m[k] + r);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Rand(u32);
    impl Rand {
        fn u(&mut self) -> f32 {
            self.0 ^= self.0 << 13;
            self.0 ^= self.0 >> 17;
            self.0 ^= self.0 << 5;
            (self.0 >> 8) as f32 / 16_777_216.0
        }
        fn s(&mut self) -> f32 { self.u() * 2.0 - 1.0 }
    }

    /// a wall as it is drawn: two ends, foot and top; seen from both sides or only from the right of a -> b
    struct Drawn { a: [f32; 2], b: [f32; 2], z: [f32; 2], two: bool }
    impl Drawn {
        /// does the line of sight from `f` to `t` (east, north, height) meet it, `cut` or more from `f`
        fn meets(&self, f: [f32; 3], t: [f32; 3], cut: f32) -> bool {
            let (r, s) = ([(t[0] - f[0]) as f64, (t[1] - f[1]) as f64], [(self.b[0] - self.a[0]) as f64, (self.b[1] - self.a[1]) as f64]);
            let x = |a: [f64; 2], b: [f64; 2]| a[0] * b[1] - a[1] * b[0];
            let d = x(r, s);
            // (seen from its right: with a -> b going east it is looked at from the south, r north and s east)
            if d.abs() < 1e-12 || !self.two && d > 0.0 { return false; }
            let w = [(self.a[0] - f[0]) as f64, (self.a[1] - f[1]) as f64];
            let (k, u) = (x(w, s) / d, x(w, r) / d);
            let z = f[2] as f64 + k * (t[2] - f[2]) as f64;
            let l = (0..3).map(|i| ((t[i] - f[i]) as f64).powi(2)).sum::<f64>().sqrt();
            (0.0..=1.0).contains(&k) && k * l >= cut as f64 - 2e-3 && (-1e-5..=1.00001).contains(&u) && z <= self.z[1] as f64 + 2e-3 && z >= self.z[0] as f64 - 2e-3
        }
    }

    /// vehicles asked about round a camera: what is called hidden must be hidden from every place within eps. Returns how many
    /// were asked, called hidden, and seemed hidden from the middle, and the lines tried
    #[allow(clippy::too_many_arguments)]
    fn ask(r: &mut Rand, w: &Walls, drawn: &[Drawn], at: [f32; 3], ground: f32, eps: f32, cut: f32, n: usize) -> [u32; 4] {
        let mut c = [0u32; 4];
        for _ in 0..n {
            let (d, a, yaw) = (3.0 + 110.0 * r.u() * r.u(), r.u() * 6.2832, r.u() * 6.2832);
            let m = [at[0] + d * a.cos(), at[1] + d * a.sin()];
            let (l, s) = (2.3, 0.95);
            let (f, g) = ([yaw.cos(), yaw.sin()], [-yaw.sin(), yaw.cos()]);
            let put = |p: f32, q: f32| [m[0] + f[0] * p + g[0] * q, m[1] + f[1] * p + g[1] * q];
            let foot = ground + if r.u() < 0.2 { 2.0 * r.s() } else { 0.0 };
            let high = if r.u() < 0.3 { 3.2 } else { 1.5 };
            let is = w.hides(&[put(l, s), put(l, -s), put(-l, s), put(-l, -s)], [foot, foot + high]);
            let mut all = true;
            for k in 0..if is { 70 } else { 12 } {
                // a point of it (its corners first), and an eye within eps, mostly at the edge of that
                let to = if k < 8 { let e = |b: usize| if k >> b & 1 > 0 { 1.0f32 } else { -1.0 }; let p = put(l * e(0), s * e(1)); [p[0], p[1], if k & 4 > 0 { foot + high } else { foot }] }
                    else { let p = put(l * r.s(), s * r.s()); [p[0], p[1], foot + high * r.u()] };
                let mut from = at;
                if is {
                    let (v, k) = ([r.s(), r.s(), r.s()], eps * if r.u() < 0.7 { 0.999 } else { r.u() });
                    let len = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt().max(1e-3);
                    from = [at[0] + v[0] / len * k, at[1] + v[1] / len * k, at[2] + v[2] / len * k];
                }
                let b = drawn.iter().any(|w| w.meets(from, to, cut));
                c[3] += is as u32;
                all &= b;
                assert!(b || !is, "a thing called hidden shows: {from:?} -> {to:?}, eps {eps}");
            }
            c[0] += 1;
            c[1] += is as u32;
            c[2] += all as u32;
        }
        c
    }

    /// Buildings of every shape round a camera, a vehicle now and then among them
    #[test]
    fn what_buildings_hide_is_hidden_from_everywhere_near() {
        let mut r = Rand(25122025);
        let mut sum = [0u32; 4];
        for _ in 0..1500 {
            let at = [9000.0 + 300.0 * r.s(), -5000.0 + 300.0 * r.s(), 20.0 + 10.0 * r.s()];
            // (now and then from a roof, looking down on the walls)
            let ground = at[2] - if r.u() < 0.25 { 4.0 + 14.0 * r.u() } else { 1.0 + 2.5 * r.u() };
            let mut data: Vec<i16> = Vec::new();
            let mut drawn: Vec<Drawn> = Vec::new();
            for _ in 0..1 + (r.u() * 14.0) as usize {
                let (d, a) = (4.0 + 90.0 * r.u() * r.u(), r.u() * 6.2832);
                let m = [d * a.cos(), d * a.sin()];
                // (a star of 3 to 11 corners: concave as often as not)
                let n = 3 + (r.u() * 9.0) as usize;
                let (size, turn, top) = (2.0 + 14.0 * r.u(), r.u() * 6.2832, ground + 2.4 + 9.0 * r.u());
                // (drawn where they are, given in whole decimetres)
                let pts: Vec<[f32; 2]> = (0..n)
                    .map(|k| {
                        let (t, l) = (turn + (k as f32 + 0.8 * r.u()) / n as f32 * 6.2832, size * (0.35 + 0.65 * r.u()));
                        [m[0] + l * t.cos(), m[1] + l * t.sin()]
                    })
                    .collect();
                // (one in five stands on columns)
                let (low, top) = ((ground * 10.0) as i16 + if r.u() < 0.2 { 24 } else { -6 }, (top * 10.0).floor() as i16);
                data.extend([n as i16, low, top]);
                pts.iter().for_each(|p| data.extend(p.map(|c| (c * 10.0).round() as i16)));
                let p = |k: usize| [at[0] + pts[k % n][0], at[1] + pts[k % n][1]];
                drawn.extend((0..n).map(|k| Drawn { a: p(k), b: p(k + 1), z: [0.1 * low as f32, 0.1 * top as f32], two: true }));
            }
            let mut w = Walls::default();
            w.add(1, at[0], at[1], data);
            let (eps, a) = (0.05 + 1.2 * r.u() * r.u(), r.u() * 6.2832);
            w.look(at, [a.cos(), a.sin(), 0.0], eps, 0.3);
            let c = ask(&mut r, &w, &drawn, at, ground, eps, 0.3, 60);
            (0..4).for_each(|k| sum[k] += c[k]);
        }
        println!("{} asked, {} hidden, {} seem behind from the middle; {} lines tried", sum[0], sum[1], sum[2], sum[3]);
        // (and it says something: what twelve lines from the middle did not see past is too many)
        assert!(sum[1] > sum[0] / 20 && sum[1] * 3 > sum[2]);
    }

    /// Uprights as they are found in a model: of every height, off the ground too, joined end to end or not, on edge, seen
    /// from both sides or one; and the camera close by them
    #[test]
    fn what_uprights_hide_is_hidden_from_everywhere_near() {
        let mut r = Rand(77);
        let mut sum = [0u32; 4];
        for _ in 0..3000 {
            let at = [9000.0 + 300.0 * r.s(), -5000.0 + 300.0 * r.s(), 20.0 + 10.0 * r.s()];
            let ground = at[2] - 1.0 - 2.0 * r.u();
            let (mut data, mut drawn): (Vec<f32>, Vec<Drawn>) = (Vec::new(), Vec::new());
            for _ in 0..1 + (r.u() * 5.0) as usize {
                // a run of one to seven, turning as it goes
                let (d, a) = (0.7 + 40.0 * r.u() * r.u(), r.u() * 6.2832);
                let mut p = [at[0] + d * a.cos(), at[1] + d * a.sin()];
                let mut way = r.u() * 6.2832;
                let (z0, z1) = (ground + if r.u() < 0.5 { -0.1 } else { 1.2 * r.u() }, ground + 2.0 + 4.0 * r.u());
                let (n, two, base) = (1 + (r.u() * 7.0) as usize, r.u() < 0.6, data.len() / PANEL);
                for k in 0..n {
                    let l = if r.u() < 0.3 { 0.3 } else { 1.0 + 14.0 * r.u() };
                    let q = [p[0] + l * way.cos(), p[1] + l * way.sin()];
                    let (lo, hi) = (z0 + 0.045 * r.u(), z1 - 0.045 * r.u());
                    let on = |j: i32| if j >= 0 && j < n as i32 { (base as i32 + j) as f32 } else { -1.0 };
                    data.extend([p[0], p[1], q[0], q[1], lo, hi, two as u32 as f32, on(k as i32 - 1), -1.0, on(k as i32 + 1), -1.0]);
                    drawn.push(Drawn { a: p, b: q, z: [lo, hi], two });
                    p = q;
                    way += if r.u() < 0.3 { 0.0 } else { 1.6 * r.s() };
                }
            }
            let mut w = Walls::default();
            w.add_panels(1, data);
            let (eps, a) = (0.03 + 0.8 * r.u() * r.u(), r.u() * 6.2832);
            // (the near plane anywhere up to a metre and a half off: the walls it cuts open hide nothing)
            let cut = if r.u() < 0.5 { 0.3 } else { 1.5 * r.u() };
            w.look(at, [a.cos(), a.sin(), 0.0], eps, cut);
            let c = ask(&mut r, &w, &drawn, at, ground, eps, cut, 60);
            (0..4).for_each(|k| sum[k] += c[k]);
        }
        println!("{} asked, {} hidden, {} seem behind from the middle; {} lines tried", sum[0], sum[1], sum[2], sum[3]);
        assert!(sum[1] > sum[0] / 40 && sum[1] * 4 > sum[2]);
    }

    /// a wall drawn from one side hides from that side alone: east from a to b, from the south
    #[test]
    fn a_wall_hides_from_its_seen_side_alone() {
        let (north, south) = ([[-2.0, 30.0], [2.0, 30.0], [-2.0, 32.0], [2.0, 32.0]], [[-2.0, -30.0], [2.0, -30.0], [-2.0, -32.0], [2.0, -32.0]]);
        for (two, back) in [(0.0, false), (1.0, true)] {
            let mut w = Walls::default();
            w.add_panels(3, vec![-20.0, 0.0, 20.0, 0.0, 0.0, 3.0, two, -1.0, -1.0, -1.0, -1.0]);
            w.look([0.0, -10.0, 1.6], [0.0, 1.0, 0.0], 0.1, 0.3);
            assert!(w.hides(&north, [0.0, 1.5]));
            w.look([0.0, 10.0, 1.6], [0.0, -1.0, 0.0], 0.1, 0.3);
            assert!(w.hides(&south, [0.0, 1.5]) == back);
        }
    }

    /// what the near plane may cut open hides nothing
    #[test]
    fn a_wall_the_near_plane_reaches_hides_nothing() {
        let at = [0.0, 0.0, 1.6];
        let wall = [-20.0, 0.6, 20.0, 0.6, 0.0, 3.0, 1.0, -1.0, -1.0, -1.0, -1.0];
        let car = [[-2.0, 20.0], [2.0, 20.0], [-2.0, 22.0], [2.0, 22.0]];
        let mut w = Walls::default();
        w.add_panels(3, wall.to_vec());
        w.look(at, [0.0, 1.0, 0.0], 0.1, 0.3);
        assert!(w.hides(&car, [0.0, 1.5]));
        w.look(at, [0.0, 1.0, 0.0], 0.1, 0.7);
        assert!(!w.hides(&car, [0.0, 1.5]));
        w.remove(3);
        w.look(at, [0.0, 1.0, 0.0], 0.1, 0.3);
        assert!(!w.any() && !w.hides(&car, [0.0, 1.5]));
    }
}
