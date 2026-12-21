//! The drift. Every leaf you see is a leaf: it falls, turns over in the air, lands, lies on those below it, slides when
//! the heap is too steep, and goes when the air under its edge beats its weight. Two heights a grid cell keep the heap:
//! `lit`, what the loose leaves stack to, and `core`, the packed older leaves inside. Deep leaves are taken into the core
//! and the wind can pull leaves out of it, so a drift can be any size while the count of leaves stays under its cap.
use crate::air::*; use crate::leaf::*; use crate::math::*; use crate::species::*; use crate::world::*;
pub const CAP: usize = 12000;
const REPOSE: f32 = 0.72;
pub struct Params { pub budget: usize, pub depth: f32, pub green: f32, pub dry: f32, pub wet: f32, pub rot: f32, pub wind: f32, pub wdir: f32, pub gust: f32, pub fall: f32, pub mix: [f32; NS],
    /// how far single leaves are drawn (m), the most drawn, the most blown up by cars outside the window, how far the heap is raised, and whether the window is simulated
    pub reach: f32, pub cap: usize, pub puffs: usize, pub heap: f32, pub live: bool,
    /// every leaf at its finest, at any distance: what the rungs are judged against
    pub full: bool }
/// the simulated window, in segments: 18 m
pub const WIN: usize = 12;
/// loose leaves a metre of street when every one is drawn
pub const FULL: f32 = 430.0;
/// a leaf thrown up by a car outside the window: it flies and lands, and is not part of the heap
#[derive(Clone, Copy)]
pub struct Puff { pub l: Leaf, pub land: f32 }
pub struct Sim {
    pub l: Vec<Leaf>, pub g: Vec<f32>, pub core: Vec<f32>, pub lit: Vec<f32>, near: Vec<f32>, nook: Vec<f32>, pub air: Air, pub cars: [Car; 4], pub pr: Params,
    pub r: Rng, pub time: f32, rr: usize, pub blow: (f32, f32, f32, f32), pub moved: u32, pub lifted: u32, pub peak: f32, pub nrest: u32, pub nair: u32, owed: f32, roll: f32, free: Vec<u32>, pub green_burst: f32,
    /// the cells behind an edge, nearest first, and how far behind (rank 0: open ground)
    pub rim: Vec<Vec<(u32, u8)>>, pub rank: Vec<u8>,
    /// the street outside the window: each segment's leaves as they were left, once it has been looked at (laid)
    pub still: Vec<Vec<Leaf>>, pub laid: Vec<bool>, pub win: usize, dr: Vec<f32>, sd: u32, pub vk: f32, pub puff: Vec<Puff>, pub dseg: Vec<bool>, pub fit: f32, pub foc: f32,
}
fn cell(x: f32, z: f32) -> usize { let i = clamp((x - X0) / C, 0.0, NX as f32 - 1.0) as usize; let j = clamp((z - Z0) / C, 0.0, NZ as f32 - 1.0) as usize; j * NX + i }
pub fn seg(x: f32) -> usize { clamp((x - X0) / SEG, 0.0, NS_ as f32 - 1.0) as usize }
fn inside(x0: f32, x: f32, z: f32) -> bool { x > x0 + 0.1 && x < x0 + WIN as f32 * SEG - 0.1 && x < 8.7 && z > Z0 + 0.3 && z < Z0 + NZ as f32 * C - 0.3 }
impl Sim {
    pub fn new() -> Sim {
        let n = NX * NZ; let mut g = vec![0.0; n];
        for j in 0..NZ { for i in 0..NX { g[j * NX + i] = ground(X0 + (i as f32 + 0.5) * C, Z0 + (j as f32 + 0.5) * C); } }
        // how far to the nearest wall or trunk, and how boxed in a place is (an inside corner near 0.75, along a wall 0.5)
        let mut near = vec![9.0f32; n]; for o in 0..n { if g[o] > 0.6 { near[o] = 0.0; } }
        for pass in 0..2 { for a in 0..n { let o = if pass == 0 { a } else { n - 1 - a }; let (i, j) = ((o % NX) as i32, (o / NX) as i32); let s = if pass == 0 { -1 } else { 1 };
            for (di, dj, d) in [(s, 0, C), (0, s, C), (s, s, C * 1.414), (-s, s, C * 1.414)] { let (a, b) = (i + di, j + dj); if a >= 0 && b >= 0 && a < NX as i32 && b < NZ as i32 { near[o] = near[o].min(near[b as usize * NX + a as usize] + d); } } } }
        let mut nook = vec![0.0f32; n]; let r = 9i32;
        for j in 0..NZ as i32 { for i in 0..NX as i32 { if near[j as usize * NX + i as usize] > 0.6 { continue; } let (mut s, mut c) = (0.0, 0.0); for b in (-r..=r).step_by(3) { for a in (-r..=r).step_by(3) { let (x, y) = (i + a, j + b); c += 1.0; if x >= 0 && y >= 0 && x < NX as i32 && y < NZ as i32 && g[y as usize * NX + x as usize] > 0.6 { s += 1.0; } } } nook[j as usize * NX + i as usize] = s / c; } }
        let mut rank = vec![0u8; n]; let mut rim: Vec<(u32, u8)> = vec![]; for j in 0..NZ { for i in 0..NX { let o = j * NX + i; let d = road_d(X0 + (i as f32 + 0.5) * C, Z0 + (j as f32 + 0.5) * C); if g[o] > 0.6 || (d < 0.0 && d > -0.13) { rank[o] = 255; } } }
        for k in 1..4u8 { for j in 1..NZ - 1 { for i in 1..NX - 1 { let o = j * NX + i; if rank[o] != 255 { continue; } let road = |q: usize| rank[q] < k && (g[o] > 0.6 || rank[q] > 0 || g[q] < 0.05); if [o - 1, o + 1, o - NX, o + NX, o - NX - 1, o - NX + 1, o + NX - 1, o + NX + 1].iter().any(|&q| road(q)) { rank[o] = k + 100; rim.push((o as u32, k)); } } } for &(o, b) in &rim { rank[o as usize] = b; } }
        // (a kerb's cells take from the road only: the pavement behind them is another level)
        let mut rs = vec![vec![]; NS_]; for &(o, b) in &rim { rs[(o as usize % NX) / SC].push((o, b)); } let rim = rs; let win = NS_ - WIN;
        Sim { still: vec![vec![]; NS_], laid: vec![false; NS_], win, dr: vec![0.0; n], sd: 1, vk: 1.0, puff: vec![], dseg: vec![true; NS_], fit: 1.0, foc: 0.0, rim, rank, l: vec![NONE; CAP], g, core: vec![0.0; n], lit: vec![0.0; n], near, nook, air: Air::new(X0 + win as f32 * SEG), cars: [Car { x: 0.0, z: 1.95, dir: 1.0, speed: 0.0, kind: 0, on: false }; 4],
            pr: Params { budget: 9000, depth: 0.22, green: 0.12, dry: 0.5, wet: 0.0, rot: 1.0, wind: 1.6, wdir: 2.6, gust: 0.6, fall: 3.0, mix: [0.0, 1.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0], reach: 30.0, cap: 9000, puffs: 250, heap: 80.0, live: true, full: false },
            r: Rng(0x2545f491), time: 0.0, rr: 0, blow: (0.0, 0.0, 0.0, 0.0), moved: 0, lifted: 0, peak: 0.0, nrest: 0, nair: 0, owed: 0.0, roll: 0.0, free: (0..CAP as u32).rev().collect(), green_burst: 0.0 }
    }
    fn sf(&self, x: f32, z: f32) -> f32 { let o = cell(x, z); self.g[o] + self.core[o] + self.lit[o] }
    /// the heap's slope at a place, over ground of one level (a kerb's step is not a slope)
    fn slope(&self, x: f32, z: f32, e: f32) -> (f32, f32) {
        let o = cell(x, z); let g0 = self.g[o]; let h0 = self.core[o] + self.lit[o];
        let h = |x: f32, z: f32| { let o = cell(x, z); let d = self.g[o] - g0; if d.abs() < 0.05 { self.core[o] + self.lit[o] } else if d < 0.0 { h0 } else { h0.max(d.min(0.3) * 0.0 + h0) } };
        ((h(x + e, z) - h(x - e, z)) / (2.0 * e), (h(x, z + e) - h(x, z - e)) / (2.0 * e))
    }
    /// the steepest way down from here over ground of one level: how steep, and which way
    fn down(&self, x: f32, z: f32, e: f32) -> (f32, f32, f32) { let o = cell(x, z); let h0 = self.core[o] + self.lit[o]; let mut b = (0.0, 0.0, 0.0);
        for k in 0..8 { let (s, c) = (k as f32 * 0.7854).sin_cos(); let q = cell(x + c * e, z + s * e); let d = self.g[q] - self.g[o]; if d > 0.05 { continue; } let m = (h0 + (-d).max(0.0).min(0.0) - self.core[q] - self.lit[q] - if d < -0.05 { 0.0 } else { d }) / e; if m > b.0 { b = (m, c, s); } } b }
    /// the core round a cell slumps to what it can hold
    fn slump(&mut self, o: usize) { for _ in 0..6 { for dj in -3i32..=3 { for di in -3i32..=3 { let q = o as i32 + dj * NX as i32 + di; if q < NX as i32 || q >= ((NZ - 1) * NX) as i32 { continue; } let q = q as usize; let h = self.core[q]; if h <= 0.0 { continue; }
        for r in [q - 1, q + 1, q - NX, q + NX] { if (self.g[r] - self.g[q]).abs() > 0.05 { continue; } let d = self.core[q] - self.core[r]; let m = REPOSE * 0.8 * C; if d > m { let t = (d - m) * 0.22; self.core[q] -= t; self.core[r] += t; } } } } } }
    /// where leaves gather, 0..1.4: along the kerb's foot, the walls' feet, most in inside corners, round the trunk
    fn drift(&self, x: f32, z: f32) -> f32 {
        let o = cell(x, z); if self.g[o] > 0.6 { return 0.0; }
        let d = road_d(x, z); let patch = ss(0.28, 0.62, fbm(x * 0.55 + 3.0, z * 0.55 + 8.0, 5)); let fine = 0.55 + 0.9 * fbm(x * 2.6, z * 2.6, 9);
        let mut a = 0.0f32;
        if d > 0.0 { let w = 0.20 + 0.42 * noise(x * 0.8, z * 0.8 + 2.0, 6); a = (-(d / w).powf(1.35)).exp() * (0.25 + 0.95 * patch) * if x > 1.0 { 1.15 } else { 1.0 }; }
        let nw = (self.near[o] - C).max(0.0); let nk = ss(0.46, 0.66, self.nook[o]);
        let w = 0.19 + 0.24 * noise(x * 1.1, z * 1.1, 7) + 0.36 * nk; let b = (-(nw / w).powf(1.4)).exp() * (0.16 + 0.62 * ss(0.35, 0.7, noise(x * 0.9 + 4.0, z * 0.9, 12)) + 0.75 * nk);
        if d < -0.16 || d > 0.0 { a = a.max(b); }
        a * fine
    }
    fn make(&mut self, stage: Option<usize>) -> Leaf { let p = &self.pr; make(&mut self.r, &p.mix, p.green, p.dry, p.wet, self.vk, stage) }
    fn stamp(&mut self, i: usize, sg: f32) {
        let l = self.l[i]; let h = l.vol * sg / (C * C) / 5.0;
        let sp = self.vk.sqrt(); let sd = if sp > 1.1 { sp * 0.05 + l.wid * 0.3 } else { 0.0 }; // (a leaf that stands for several spreads what it stands for)
        for k in -2..=2 { let t = k as f32 * 0.2 * l.len * sp; let s = if k & 1 == 0 { sd } else { -sd }; let (x, z) = (l.p.x + l.ax.0 * t - l.ax.1 * s, l.p.z + l.ax.1 * t + l.ax.0 * s); let (fx, fz) = ((x - X0) / C - 0.5, (z - Z0) / C - 0.5);
            if fx < 0.0 || fz < 0.0 || fx >= NX as f32 - 1.0 || fz >= NZ as f32 - 1.0 { continue; } let (a, b) = (fx as usize, fz as usize); let (f, g) = (fx - a as f32, fz - b as f32); let o = b * NX + a;
            for (q, w) in [(o, (1.0 - f) * (1.0 - g)), (o + 1, f * (1.0 - g)), (o + NX, (1.0 - f) * g), (o + NX + 1, f * g)] { self.lit[q] = (self.lit[q] + h * w).max(0.0); } }
        let k = seg(l.p.x); self.dseg[k] = true; let e = (l.p.x - X0) / SEG - k as f32; if e < 0.12 && k > 0 { self.dseg[k - 1] = true; } if e > 0.88 && k + 1 < NS_ { self.dseg[k + 1] = true; }
    }
    /// lay leaf i down here: what it rests on and how it lies
    fn lay(&mut self, i: usize) {
        let mut l = self.l[i]; let ax = l.q.rot(v3(0.0, 0.0, 1.0)); let hl = (ax.x * ax.x + ax.z * ax.z).sqrt(); l.ax = if hl > 0.1 { (ax.x / hl, ax.z / hl) } else { (1.0, 0.0) };
        let (mut mx, mut av) = (-9.0f32, 0.0); let g0 = self.g[cell(l.p.x, l.p.z)];
        for k in -2..=2 { let t = k as f32 * 0.2 * l.len; let o = cell(l.p.x + l.ax.0 * t, l.p.z + l.ax.1 * t); let g = if (self.g[o] - g0).abs() < 0.05 { self.g[o] } else { g0 }; let h = g + self.core[o] + self.lit[o]; mx = mx.max(h); av += h * 0.2; }
        let o = cell(l.p.x, l.p.z); let deep = self.core[o] + self.lit[o]; l.ty = mix(av, mx, 0.55) + 0.002 + l.vol / self.vk / (l.len * l.wid * 0.6) * 0.4;
        let (gx, gz) = self.slope(l.p.x, l.p.z, 0.07); let up = l.q.rot(v3(0.0, 1.0, 0.0)).y >= 0.0;
        let loose = ss(0.0, 0.03, deep) * (1.0 - 0.6 * self.pr.wet) * if l.stage == 4 { 0.35 } else { 1.0 }; let tl = 0.05 + 0.34 * loose;
        let (mut tx, mut tz) = (self.r.s() * tl, self.r.s() * tl);
        // against a wall or the kerb some stand on edge, leaning on it
        let d = road_d(l.p.x, l.p.z); l.lean = false;
        let wall = self.near[o] < 0.04 + 0.4 * l.wid || (d > 0.0 && d < 0.02 + 0.4 * l.wid); 
        if wall && deep > 0.01 && self.r.f() < 0.4 { let (nx, nz) = if d > 0.0 && d < 0.2 { let e = 0.02; ((road_d(l.p.x + e, l.p.z) - d) / e, (road_d(l.p.x, l.p.z + e) - d) / e) } else { let e = 0.1; let s = |x: f32, z: f32| self.near[cell(x, z)]; ((s(l.p.x + e, l.p.z) - s(l.p.x - e, l.p.z)) * 4.0, (s(l.p.x, l.p.z + e) - s(l.p.x, l.p.z - e)) * 4.0) }; let k = self.r.r(0.7, 1.7); tx += nx * k; tz += nz * k; l.lean = true; l.ty += l.wid * 0.22; }
        l.tq = lie(l.q, up, -gx * 0.9 + tx, -gz * 0.9 + tz);
        l.st = St::Settle; l.t = 0.0; l.v = v3(0.0, 0.0, 0.0); l.w = l.v; self.l[i] = l; self.stamp(i, 1.0);
    }
    fn wake(&mut self, i: usize) { if matches!(self.l[i].st, St::Settle | St::Rest) { self.stamp(i, -1.0); let l = &mut self.l[i]; l.st = St::Air; l.t = 0.0; l.hid = false; l.ao = 1.0; } }
    fn drop_leaf(&mut self, i: usize) { self.wake(i); self.l[i].st = St::Free; self.free.push(i as u32); }
    fn rest_now(&mut self, i: usize) { let l = &mut self.l[i]; if l.st == St::Settle { l.q = l.tq; l.p.y = l.ty; l.st = St::Rest; } }
    pub fn x0(&self) -> f32 { X0 + self.win as f32 * SEG }
    /// loose leaves a metre, and the share of all there would be
    pub fn dens(&self) -> f32 { self.pr.budget as f32 * 0.86 * clamp(0.25 + self.pr.depth * 5.0, 0.2, 1.0) / (WIN as f32 * SEG) }
    pub fn share(&self) -> f32 { (self.pr.budget as f32 * 0.86 / (WIN as f32 * SEG) / FULL).min(1.0) }
    /// clear the street and lay the packed core as weeks of wind would have. The loose leaves' heights are laid as they
    /// will come out; the leaves themselves are laid a segment at a time, when one is first wanted
    pub fn seed(&mut self, s: u32) {
        self.sd = s; self.r = Rng(s | 1); for l in self.l.iter_mut() { l.st = St::Free; } self.free = (0..CAP as u32).rev().collect(); self.core.fill(0.0); self.lifted = 0; self.puff.clear();
        self.vk = 1.0 / self.share().max(1e-3); let dep = self.pr.depth; let n = NX * NZ;
        for j in 0..NZ { for i in 0..NX { self.dr[j * NX + i] = self.drift(X0 + (i as f32 + 0.5) * C, Z0 + (j as f32 + 0.5) * C); } }
        for o in 0..n { self.core[o] = (dep * 0.78 * (self.dr[o] - 0.16)).max(0.0); if self.g[o] < 0.05 { self.core[o] = self.core[o].min(0.22); } }
        self.relax(60);
        let vk = self.vk; self.vk = 1.0; let vb = (0..200).map(|_| self.make(None).vol).sum::<f32>() / 200.0; self.vk = vk; let per = FULL * SEG * clamp(0.25 + dep * 5.0, 0.2, 1.0) * vb / (C * C);
        for k in 0..NS_ { let mut sum = 1e-3; for j in 0..NZ { for i in k * SC..(k + 1) * SC { let w = self.like(i, j); self.lit[j * NX + i] = w; sum += w; } } for j in 0..NZ { for i in k * SC..(k + 1) * SC { self.lit[j * NX + i] *= per / sum; } } self.still[k].clear(); self.laid[k] = false; self.dseg[k] = true; }
        if self.pr.live { for k in self.win..self.win + WIN { self.promote(k); } }
    }
    /// how likely a leaf is to lie in a cell
    fn like(&self, i: usize, j: usize) -> f32 { let o = j * NX + i; if self.g[o] > 0.6 { return 0.0; } let (x, z) = (X0 + (i as f32 + 0.5) * C, Z0 + (j as f32 + 0.5) * C); if z < Z0 + 0.4 || z > 4.6 || x > 8.6 { return 0.0; } let d = road_d(x, z);
        (self.dr[o] / 0.75).powf(0.8) + if d > 0.0 { 0.007 + 0.03 * (-d / 0.9).exp() } else { 0.035 } }
    /// lay a segment's own leaves, the same every time for a seed: each put down where leaves gather, and slid to where it holds
    pub fn lay_seg(&mut self, k: usize) {
        if self.laid[k] { return; } self.laid[k] = true; let want = (self.dens() * SEG) as usize; if want == 0 { return; }
        for j in 0..NZ { self.lit[j * NX + k * SC..j * NX + (k + 1) * SC].fill(0.0); } let keep = self.r.0; self.r = Rng((self.sd ^ (k as u32).wrapping_mul(0x9e3779b1)) | 1);
        let Some(slot) = self.free.pop() else { self.r.0 = keep; self.laid[k] = false; return }; let i = slot as usize; let (mut put, mut tries) = (0, 0); let xa = X0 + k as f32 * SEG;
        while put < want && tries < want * 60 { tries += 1; let (x, z) = (xa + self.r.f() * SEG, self.r.r(Z0 + 0.4, 4.6)); let o = cell(x, z); if self.r.f() > self.like(o % NX, o / NX) { continue; }
            let mut l = self.make(None); l.p = v3(x, 0.0, z); l.q = Q::axis(v3(0.0, 1.0, 0.0), self.r.f() * 6.2832); if self.r.f() < 0.4 { l.q = l.q.mul(Q::axis(v3(0.0, 0.0, 1.0), 3.14159)); }
            for _ in 0..6 { let (gx, gz) = self.slope(l.p.x, l.p.z, 0.06); let m = gx.hypot(gz); if m < REPOSE * 0.8 { break; } let (nx, nz) = (l.p.x - gx / m * 0.06, l.p.z - gz / m * 0.06); if self.g[cell(nx, nz)] > 0.6 || seg(nx) != k { break; } l.p.x = nx; l.p.z = nz; }
            self.l[i] = l; self.lay(i); self.rest_now(i); let l = self.l[i]; self.still[k].push(l); put += 1; }
        self.l[i] = NONE; self.free.push(slot); self.r.0 = keep;
        for n in 0..self.still[k].len() { self.l[i] = self.still[k][n]; self.look(i); self.still[k][n] = self.l[i]; } self.l[i] = NONE;
    }
    /// a segment comes into the window: its leaves wake to the simulation as they lie
    fn promote(&mut self, k: usize) { self.lay_seg(k); let v = std::mem::take(&mut self.still[k]); for l in v { let Some(i) = self.free.pop() else { break }; self.l[i as usize] = l; } }
    /// and leaves it: they are put away as they lie, and what the traffic did stays done
    fn demote(&mut self, k: usize) { let (a, b) = (X0 + k as f32 * SEG, X0 + (k + 1) as f32 * SEG); for i in 0..CAP { let l = self.l[i]; if l.st == St::Free || l.p.x < a || l.p.x >= b { continue; } if l.st == St::Air { let o = cell(l.p.x, l.p.z); if l.p.y > 1.5 || self.core[o] + self.lit[o] > 0.35 || self.g[o] > 0.6 { self.l[i].st = St::Free; self.free.push(i as u32); continue; } self.lay(i); } self.rest_now(i); self.look(i); let mut l = self.l[i]; l.fl = 0.0; self.still[k].push(l); self.l[i].st = St::Free; self.free.push(i as u32); } }
    /// the window follows the camera, a segment at a time, with some slack so it does not go back and forth
    pub fn focus(&mut self, x: f32) { self.foc = x; let c = self.x0() + WIN as f32 * SEG * 0.5;
        if !self.pr.live || (x - c).abs() < SEG * 1.4 { return; }
        let t = clamp((x - X0) / SEG - WIN as f32 * 0.5, 0.0, (NS_ - WIN) as f32) as usize;
        for _ in 0..4 { if t > self.win { self.demote(self.win); self.win += 1; self.air.scroll(1); self.promote(self.win + WIN - 1); } else if t < self.win { self.demote(self.win + WIN - 1); self.win -= 1; self.air.scroll(-1); self.promote(self.win); } } }
    /// the packed core slumps until it is no steeper than it can hold
    fn relax(&mut self, n: usize) { for _ in 0..n { for j in 1..NZ - 1 { for i in 1..NX - 1 { let o = j * NX + i; let h = self.core[o]; if h <= 0.0 { continue; }
        for q in [o - 1, o + 1, o - NX, o + NX] { if (self.g[q] - self.g[o]).abs() > 0.05 { continue; } let d = h - self.core[q]; let m = REPOSE * C; if d > m { let t = (d - m) * 0.2; self.core[o] -= t; self.core[q] += t; } } } } } }
    /// is it buried, and how dark is it down there
    fn look(&mut self, i: usize) { let l = &self.l[i]; let dz = self.sf(l.p.x, l.p.z) - l.p.y; let lean = if l.lean { 0.02 } else { 0.0 }; let hid = dz > 0.032 * self.vk + lean; let ao = 1.0 - 0.72 * ss(-0.004, 0.03, (dz - lean) / self.vk); let l = &mut self.l[i]; l.hid = hid; l.ao = ao; }
    /// wind felt at a height over the ground by something at (x, z), the kerb's and the heap's shelter in it
    fn wind_at(&self, x: f32, y: f32, z: f32) -> (f32, f32, f32) {
        let (u, v, k) = self.air.at(x, z); let h = y - self.g[cell(x, z)]; let pf = clamp((h + 0.02).max(0.02), 0.02, 4.0).powf(0.2); let m = u.hypot(v); let mut s = pf;
        if m > 0.05 && h < 0.3 { for (d, w) in [(0.12f32, 0.6f32), (0.32, 0.35)] { let up = self.sf(x - u / m * d, z - v / m * d); if up < 3.0 || true { let r = clamp((up.min(y + 0.5) - y) / 0.12, 0.0, 1.0); s *= 1.0 - w * r; } } }
        // the slow air in the angle of the kerb and the road: why leaves stay there
        let d = road_d(x, z); if d > 0.0 && h < 0.2 { let c = 1.0 - 0.45 * (-d / 0.22).exp() * (1.0 - h / 0.2); s *= c; return (u * s, v * s, k * c * c); }
        (u * s, v * s, k)
    }
    fn spawn_fall(&mut self, stage: Option<usize>) { if self.free.is_empty() || CAP - self.free.len() >= self.pr.budget { self.recycle(); } let Some(i) = self.free.pop() else { return }; let i = i as usize; let mut l = self.make(stage);
        let c = self.x0() + 9.0; let tx = trees().into_iter().min_by(|a, b| (a - c).abs().total_cmp(&(b - c).abs())).unwrap_or(0.0); let (a, r) = (self.r.f() * 6.2832, self.r.f().sqrt() * 2.5); l.p = v3(tx + a.cos() * r, self.r.r(2.9, 4.6), TREE.1 + a.sin() * r); if self.g[cell(l.p.x, l.p.z)] > 0.6 && l.p.z < -2.6 { l.p.z = -2.1; }
        l.q = Q::face(v3(self.r.s(), self.r.s(), self.r.s()).norm(), self.r.f() * 6.28); l.w = v3(self.r.s(), self.r.s(), self.r.s()) * 5.0; self.l[i] = l; }
    /// the cap is reached: the deepest leaf met becomes part of the core
    fn recycle(&mut self) { let mut best = usize::MAX; let mut bd = -1.0; for _ in 0..60 { let i = (self.r.u() as usize) % CAP; let l = &self.l[i]; if l.st != St::Rest { continue; } let d = self.sf(l.p.x, l.p.z) - l.p.y; if d > bd { bd = d; best = i; } }
        if best != usize::MAX { let l = self.l[best]; self.drop_leaf(best); if bd > 0.02 { let o = cell(l.p.x, l.p.z); self.core[o] += l.vol / (C * C) * 0.8; self.slump(o); self.dseg[(o % NX) / SC] = true; } } }
    pub fn gale(&mut self, n: usize) { for _ in 0..n { self.spawn_fall(Some(0)); } }
    /// a vehicle comes from `from` metres off the place looked at
    pub fn send(&mut self, kind: usize, speed: f32, dir: f32, from: f32) { let k = (0..4).find(|&k| !self.cars[k].on).unwrap_or(0); self.cars[k] = Car { x: clamp(self.foc - dir * from, X0 - 12.0, 40.0), z: if kind == 3 { 1.25 } else { 0.95 + CARS[kind].1 * 0.5 + if kind == 2 { -0.1 } else { 0.0 } }, dir, speed, kind, on: true }; }
    /// cars outside the window: no air is worked out there, so what a car lifts comes from its speed and the leaves it passes
    fn far_cars(&mut self, dt: f32) {
        let (wa, wb) = (self.x0() + 0.5, self.x0() + WIN as f32 * SEG - 0.5);
        for c in self.cars { if !c.on || c.x < X0 + 1.0 || c.x > 8.0 || (self.pr.live && c.x > wa && c.x < wb) || (c.x - self.foc).abs() > 75.0 { continue; }
            let (cl, cw, _, block, wake) = CARS[c.kind]; let e = c.speed * block; if e < 3.0 { continue; }
            let want = dt * c.speed * (e / 12.0).powi(2) * wake * 11.0 * (self.pr.puffs as f32 / 250.0).min(1.4); let mut n = want as usize + (self.r.f() < want.fract()) as usize; n = n.min(24);
            for _ in 0..n { if self.puff.len() >= self.pr.puffs { break; } let x = c.x - c.dir * cl * self.r.r(0.2, 0.9); let z = self.r.r(0.05, c.z + cw * 0.5 + 0.4); let o = cell(x, z); if x < X0 + 1.0 || self.g[o] > 0.6 || self.r.f() > self.lit[o] / 0.012 + self.core[o] * 4.0 { continue; }
                let mut l = self.make(None); if l.stage == 0 && self.r.f() < 0.6 { continue; } let s = (z - c.z).signum(); let up = e * self.r.f() * 0.19 + 0.5; l.p = v3(x, self.sf(x, z) + 0.02, z); l.v = v3(c.dir * e * self.r.r(0.15, 0.6), up, s * e * self.r.r(0.0, 0.16) + self.r.s() * 0.4); l.q = Q::face(v3(self.r.s(), 1.0, self.r.s()).norm(), self.r.f() * 6.28); l.w = v3(self.r.s(), self.r.s(), self.r.s()) * 14.0; self.puff.push(Puff { l, land: 0.0 }); } }
        let t = self.time; let mut i = 0; while i < self.puff.len() { let mut p = self.puff[i]; let l = &mut p.l;
            if p.land > 0.0 { p.land += dt; if p.land > 0.9 { self.puff.swap_remove(i); continue; } }
            else { puff(l, t, dt);
                let g = self.g[cell(l.p.x, l.p.z)]; let y = g + self.core[cell(l.p.x, l.p.z)] + self.lit[cell(l.p.x, l.p.z)]; if g > 0.6 { l.v.x *= -0.2; l.v.z = -l.v.z * 0.4; l.p.z += l.v.z * dt * 3.0; } else if l.p.y < y + 0.01 { l.p.y = y + 0.01; l.q = Q::face(v3(0.1, 1.0, 0.1).norm(), l.seed * 6.28); p.land = 1e-3; } }
            self.puff[i] = p; i += 1; } }
    pub fn step(&mut self, dt: f32) {
        self.time += dt; let (dx, dz) = (self.pr.wdir.cos(), self.pr.wdir.sin());
        for c in self.cars.iter_mut() { if c.on { c.x += c.dir * c.speed * dt; if c.x > 42.0 || c.x < X0 - 14.0 || (c.x - self.foc) * c.dir > 95.0 { c.on = false; } } }
        self.far_cars(dt); if !self.pr.live { self.nrest = 0; self.nair = self.puff.len() as u32; self.peak = 0.0; return; } let cx = self.x0() + WIN as f32 * SEG * 0.5;
        let cars = self.cars; self.air.step(dt, self.time, self.pr.wind, dx, dz, self.pr.gust, &cars, self.blow); self.blow.2 = 0.0; self.blow.3 = 0.0;
        let here = self.air.at(cx - 0.6, 0.25); self.peak = (self.peak * (1.0 - dt * 0.5)).max(here.0.hypot(here.1));
        self.owed += dt * self.pr.fall * (0.4 + 0.6 * (self.air.k.iter().step_by(97).sum::<f32>() * 0.02).min(3.0)); while self.owed > 1.0 { self.owed -= 1.0; self.spawn_fall(None); }
        // the street goes on: what is swept away here is made up, slowly, by what rolls in along it
        let have = (self.nrest + self.nair) as f32; let want = self.dens() * WIN as f32 * SEG; self.roll += dt * ((want - have) * 0.06).clamp(0.0, 90.0);
        while self.roll > 1.0 { self.roll -= 1.0; let Some(i) = self.free.pop() else { break }; let i = i as usize; let mut l = self.make(None); let up = if self.r.f() < 0.25 { -dx } else { dx }; let e = -up.signum(); let z = if self.r.f() < 0.7 || e > 0.0 { self.r.r(0.06, 1.3) } else { self.r.r(-2.1, -0.3) };
            let x = cx + e * self.r.r(6.4, 8.5); let z = if x > 1.0 { self.r.r(0.06, 1.3) } else { z }; l.p = v3(x, 0.18 + 0.25 * self.r.f(), z); l.v = v3(-e * self.r.r(0.6, 2.2), 0.3, 0.0); l.q = Q::face(v3(self.r.s(), 1.0, self.r.s()).norm(), self.r.f() * 6.28); l.w = v3(self.r.s(), self.r.s(), self.r.s()) * 8.0; self.l[i] = l; }
        if self.green_burst > 0.0 { self.green_burst -= dt; if self.r.f() < dt * 45.0 { self.spawn_fall(Some(0)); } if self.r.f() < dt * 20.0 { self.spawn_fall(None); } }
        // the wind pulls leaves out of the core where none lie over it; a rotten one holds, matted and wet
        for _ in 0..220 { let o = (self.r.u() as usize % NZ) * NX + self.win * SC + self.r.u() as usize % (WIN * SC); if self.core[o] < 0.012 || self.lit[o] > 0.004 { continue; } let (x, z) = (X0 + ((o % NX) as f32 + 0.5) * C, Z0 + ((o / NX) as f32 + 0.5) * C); let y = self.g[o] + self.core[o] + 0.01; let (u, v, k) = self.wind_at(x, y, z); let w2 = u * u + v * v + k * 0.4; let hold = if self.pr.rot > 0.05 { 7.5 } else { 2.2 + 3.0 * self.pr.wet };
            if w2 > hold * hold && self.free.len() > CAP - self.pr.budget { let st = if self.pr.rot > 0.05 { 4 } else { 3 }; let Some(i) = self.free.pop() else { continue }; let i = i as usize; let mut l = self.make(Some(st)); l.p = v3(x, y, z); l.q = Q::axis(v3(0.0, 1.0, 0.0), self.r.f() * 6.28); self.core[o] = (self.core[o] - l.vol / (C * C) * 0.8).max(0.0); self.l[i] = l; self.kick(i, k); self.lifted += 1; self.dseg[(o % NX) / SC] = true; } }
        self.rr = (self.rr + 1) % 8; let rr = self.rr; let (mut nr, mut na, mut mv) = (0, 0, 0); let wet = self.pr.wet;
        for i in 0..CAP { match self.l[i].st {
            St::Free => {}
            St::Settle => { nr += 1; mv += 1; let l = &mut self.l[i]; l.t += dt * 5.5; let t = l.t.min(1.0); l.q = l.q.nlerp(l.tq, 0.22); l.p.y = mix(l.p.y, l.ty, 0.3); if t >= 1.0 { l.q = l.tq; l.p.y = l.ty; l.st = St::Rest; } if i % 4 == rr % 4 { self.look(i); } }
            St::Rest => { nr += 1; if i % 8 == rr % 8 { self.rest(i, dt * 8.0); } if self.l[i].fl > 0.02 { mv += 1; } }
            St::Air => { na += 1; mv += 1; self.fly(i, dt * 0.5); if self.l[i].st == St::Air { self.fly(i, dt * 0.5); } } } }
        let _ = wet; self.nrest = nr; self.nair = na + self.puff.len() as u32; self.moved = mv;
    }
    fn kick(&mut self, i: usize, k: f32) { kick(&mut self.l[i], &mut self.r, k) }
    fn rest(&mut self, i: usize, dt: f32) {
        let l = self.l[i]; let top = self.sf(l.p.x, l.p.z); let deep = top - l.p.y;
        let expo = 1.0 - ss(0.0, 0.022, deep); self.look(i);
        // a car's tyres
        for c in self.cars { if c.on { let (cl, cw, ..) = CARS[c.kind]; if (l.p.x - c.x).abs() < cl * 0.5 && ((l.p.z - c.z).abs() - cw * 0.5 + 0.14).abs() < 0.16 && expo > 0.2 && l.p.y < 0.2 { self.wake(i); let (a, b) = (self.r.s(), self.r.f()); let s = (l.p.z - c.z).signum(); let l = &mut self.l[i]; l.v = v3(c.dir * c.speed * 0.16 * b, c.speed * 0.05 * b + 0.2, (s * 0.8 + a * 0.2) * c.speed * 0.16); l.w = v3(a * 12.0, 5.0 * a, 12.0 * b); self.lifted += 1; return; } } }
        if expo > 0.02 { let (u, v, k) = self.wind_at(l.p.x, l.p.y + 0.01, l.p.z); let w2 = (u * u + v * v + k * 0.40) * expo * expo; let r = lift(&l, w2); self.l[i].fl = mix(self.l[i].fl, ss(0.35, 1.0, r) * (0.3 + l.curl) * expo * if l.stage == 4 { 0.1 } else { 1.0 }, 0.4);
            if r > 1.0 && self.r.f() < dt * 22.0 * (r - 0.9).min(1.0) { self.wake(i); self.kick(i, k.min(w2)); let l = &mut self.l[i]; l.v.x += u * 0.3; l.v.z += v * 0.3; self.lifted += 1; return; } } else { self.l[i].fl = 0.0; }
        // what held it up has gone, or the heap under it is too steep
        if deep < -0.035 - if l.lean { l.wid * 0.3 } else { 0.0 } - l.vol / (l.len * l.wid * 0.6) { let q = l.q; self.wake(i); self.l[i].q = q; self.lay(i); return; }
        if deep < 0.02 { let (m, gx, gz) = self.down(l.p.x, l.p.z, 0.09); let hold = REPOSE * (1.15 + 0.6 * self.pr.wet) * if l.lean { 1.6 } else { 1.0 }; if m > hold * 1.12 && self.r.f() < 0.35 { self.wake(i); let l = &mut self.l[i]; l.v = v3(gx * 0.5, 0.12, gz * 0.5); } }
    }
    fn fly(&mut self, i: usize, dt: f32) {
        let mut l = self.l[i]; l.t += dt; l.fl = 0.0; l.hid = false; l.ao = 1.0;
        let (u, v, k) = if l.p.y < 0.5 { self.wind_at(l.p.x, l.p.y, l.p.z) } else { let (u, v, k) = self.air.at(l.p.x, l.p.z); let f = l.p.y.min(4.0).powf(0.2); (u * f, v * f, k * (-(l.p.y - 0.5) * 0.55).exp()) };
        drive(&mut l, self.time, dt, u, v, k);
        // walls and the kerb stop it until the heap is as high as they are
        let g0 = self.g[cell(l.p.x, l.p.z)]; let mut np = l.p + l.v * dt; let half = 0.25 * l.wid;
        let hit = |x: f32, z: f32| { let g = self.g[cell(x, z)]; g > g0 + 0.05 && l.p.y < g + 0.004 };
        if hit(np.x + l.v.x.signum() * half, l.p.z) { np.x = l.p.x; l.v.x *= -0.15; l.v.y += 0.02; } if hit(np.x, np.z + l.v.z.signum() * half) { np.z = l.p.z; l.v.z *= -0.15; l.v.y += 0.02; }
        l.p = np;
        for c in self.cars { if c.on { let (cl, cw, ch, ..) = CARS[c.kind]; let (a, d) = (l.p.x - c.x, l.p.z - c.z); if a.abs() < cl * 0.5 && d.abs() < cw * 0.5 && l.p.y < ch && l.p.y > 0.22 { if l.p.y > ch * 0.7 { l.p.y = ch + 0.01; l.v.y = l.v.y.max(0.6); l.v.x = mix(l.v.x, c.dir * c.speed * 0.5, 0.3); } else { l.p.z = c.z + d.signum() * (cw * 0.5 + 0.01); l.v.z = d.signum() * (0.6 + c.speed * 0.06); l.v.x = mix(l.v.x, c.dir * c.speed * 0.35, 0.4); } } } }
        if !inside(self.x0(), l.p.x, l.p.z) || l.p.y > 9.0 { self.l[i] = l; // out of the window, still on the street: it lies down where it got to
            if l.p.x > X0 + 0.3 && l.p.x < 8.6 && l.p.z > Z0 + 0.4 && l.p.z < 5.6 && self.g[cell(l.p.x, l.p.z)] < 0.6 { let k = seg(l.p.x); let o = cell(l.p.x, l.p.z); if self.core[o] + self.lit[o] < 0.3 && self.laid[k] && (self.still[k].len() as f32) < self.dens() * SEG * 1.4 { self.lay(i); self.rest_now(i); let l = self.l[i]; self.still[k].push(l); } }
            self.l[i].st = St::Free; self.free.push(i as u32); return; }
        let gy = self.sf(l.p.x, l.p.z); let n = l.q.rot(v3(0.0, 1.0, 0.0)); let tilt = (1.0 - n.y * n.y).max(0.0).sqrt(); let half = 0.004 + 0.3 * mix(l.wid, l.len, 0.5) * tilt;
        if l.p.y - half < gy {
            let hsf = scrape(&mut l, gy, half, n, self.pr.wet, dt);
            if stays(&l, hsf, tilt, u, v, k) { let (m, gx, gz) = self.down(l.p.x, l.p.z, 0.09); if m > REPOSE * 1.5 && l.t < 4.0 { l.v.x += gx * 0.3; l.v.z += gz * 0.3; } else { self.l[i] = l; self.lay(i); return; } }
        }
        self.l[i] = l;
    }
    pub fn set_wet(&mut self, w: f32) { self.pr.wet = w; for l in self.l.iter_mut() { if l.st != St::Free { refit(w, l); } } for v in self.still.iter_mut() { for l in v { refit(w, l); } } }
}
