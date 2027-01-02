//! The house's floors, walls and doors. Its own axes: x along it to the road, y away from the sea, z up from the ground floor (m).
use wasm_bindgen::prelude::*;

/// how wide each sort of leaf is modelled (make/house.rs `LEAF`): a room's, the front door, a sliding pane, a ceiling fan
const WIDE: [f32; 4] = [0.86, 1.18, 1.5, 1.0]; const FAN: usize = 3;
/// seconds each takes to open; how near one comes before it does (m)
const TAKES: [f32; 4] = [0.55, 0.8, 0.9, 1.0]; const NEAR: [f32; 4] = [1.05, 1.35, 1.2, 0.0];
const CELL: f32 = 2.0; const STEP: f32 = 0.45;
#[derive(Clone, Copy)] struct Leaf { kind: usize, o: [f32; 3], d: [f32; 2], w: f32, open: f32, want: bool, side: f32, away: f32, held: bool }
#[wasm_bindgen]
pub struct HomeWork { blocks: Vec<[f32; 6]>, floors: Vec<[f32; 6]>, cells: Vec<Vec<u16>>, area: [f32; 4], wide: usize, deep: usize, leaves: Vec<Leaf>, out: Vec<f32>, heard: Vec<f32>, me: [f32; 3], spin: f32, has: [usize; 8], bars_: [f64; 72] }
impl HomeWork {
    fn cell(&self, x: f32, y: f32) -> (usize, usize) { ((((x - self.area[0]) / CELL).max(0.0) as usize).min(self.wide - 1), (((y - self.area[1]) / CELL).max(0.0) as usize).min(self.deep - 1)) }
    /// what a shut leaf bars
    fn bar(l: &Leaf) -> Option<[f32; 6]> { if l.kind == FAN || l.open > 0.7 { return None; } let slid = if l.kind == 2 { -l.open * l.w } else { 0.0 }; let (a, b) = ([l.o[0] + l.d[0] * slid, l.o[1] + l.d[1] * slid], [l.o[0] + l.d[0] * (slid + l.w), l.o[1] + l.d[1] * (slid + l.w)]); Some([a[0].min(b[0]) - 0.03, a[1].min(b[1]) - 0.03, a[0].max(b[0]) + 0.03, a[1].max(b[1]) + 0.03, l.o[2], l.o[2] + 2.2]) }
    fn write(&mut self) { for (k, l) in self.leaves.iter().enumerate() { let s = l.w / WIDE[l.kind]; let (mut x, mut d, mut up) = ([l.o[0], l.o[1]], l.d, 1.0f32); match l.kind {
            0 | 1 => { let a = l.open * l.open * (3.0 - 2.0 * l.open) * 1.62 * l.side; let (q, c) = a.sin_cos(); d = [d[0] * c - d[1] * q, d[0] * q + d[1] * c]; } 2 => { x = [x[0] - d[0] * l.open * l.w * 0.97, x[1] - d[1] * l.open * l.w * 0.97]; }
            _ => { let (q, c) = (self.spin + k as f32).sin_cos(); d = [c, q]; } } if s == 0.0 { up = 1.0; }
        // (three's axes: x, up, south)
        self.out[k * 16..k * 16 + 16].copy_from_slice(&[d[0] * s, 0.0, -d[1] * s, 0.0, 0.0, up, 0.0, 0.0, d[1], 0.0, d[0], 0.0, x[0], l.o[2], -x[1], 1.0]); } }
    fn cell_in(&mut self, i: usize) { let q = self.blocks[i]; let (x0, y0) = self.cell(q[0] - 0.5, q[1] - 0.5); let (x1, y1) = self.cell(q[2] + 0.5, q[3] + 0.5); for j in y0..=y1 { for k in x0..=x1 { self.cells[j * self.wide + k].push(i as u16); } } }
    fn hits(&self, p: [f32; 3], q: &[f32; 6]) -> bool { q[4] <= p[2] + 1.75 && q[5] >= p[2] + STEP }
}
#[wasm_bindgen]
impl HomeWork {
    /// `blocks`, `floors`: six numbers each (make/house.rs); `doors`: kind, place, the way it runs, width: seven each; `area`: as far as one may go
    #[wasm_bindgen(constructor)] pub fn new(blocks: &[f32], floors: &[f32], doors: &[f32], area: &[f32]) -> HomeWork {
        let six = |v: &[f32]| v.chunks_exact(6).map(|q| q.try_into().unwrap()).collect::<Vec<[f32; 6]>>(); let a: [f32; 4] = area.try_into().unwrap(); let (wide, deep) = (((a[2] - a[0]) / CELL).ceil() as usize + 1, ((a[3] - a[1]) / CELL).ceil() as usize + 1);
        let leaves: Vec<Leaf> = doors.chunks_exact(7).map(|d| Leaf { kind: d[0] as usize, o: [d[1], d[2], d[3]], d: [d[4], d[5]], w: d[6], open: 0.0, want: false, side: 1.0, away: 0.0, held: false }).collect();
        let mut h = HomeWork { blocks: six(blocks), floors: six(floors), cells: vec![vec![]; wide * deep], area: a, wide, deep, out: vec![0.0; leaves.len() * 16], leaves, heard: Vec::with_capacity(64), me: [0.0, 0.0, -99.0], spin: 0.0, has: [usize::MAX; 8], bars_: [0.0; 72] };
        for i in 0..h.blocks.len() { h.cell_in(i); } h.write(); h }
    /// a thing that stops a body, moved (the editor): its block `k`, its middle, its floor, its width, depth and height, its turn; no height: taken away
    pub fn place(&mut self, k: usize, x: f32, y: f32, z: f32, w: f32, d: f32, high: f32, turn: f32) { if k >= self.blocks.len() { return; } let (s, c) = (turn.sin().abs(), turn.cos().abs()); let (w, d) = (w * c + d * s - 0.06, w * s + d * c - 0.06); self.blocks[k] = [x - w * 0.5, y - d * 0.5, x + w * 0.5, y + d * 0.5, z, z + high];
        for c in &mut self.cells { c.retain(|&i| i as usize != k); } if high > 0.0 { self.cell_in(k); } }
    /// the floor under a body whose feet are at z: the highest it can step up to
    pub fn ground(&self, x: f32, y: f32, z: f32) -> f32 { let mut o = f32::MIN; for f in &self.floors { if x >= f[0] && x <= f[2] && y >= f[1] && y <= f[3] { let h = f[4] + (f[5] - f[4]) * (x - f[0]) / (f[2] - f[0]); if h <= z + STEP && h > o { o = h; } } } if o == f32::MIN { z } else { o } }
    /// a step of a body `r` wide from where its feet are: where it ends, slid along what it meets; `doors`: whether shut ones stop it
    pub fn step(&self, x: f32, y: f32, z: f32, dx: f32, dy: f32, r: f32, doors: bool) -> Vec<f32> { let (mut p, a) = ([x, y, z], self.area); let n = ((dx.hypot(dy) / 0.12).ceil() as i32).clamp(1, 24);
        for _ in 0..n { let was = p; p[0] = (p[0] + dx / n as f32).clamp(a[0] + r, a[2] - r); p[1] = (p[1] + dy / n as f32).clamp(a[1] + r, a[3] - r); let (i, j) = self.cell(p[0], p[1]); let own = &self.cells[j * self.wide + i];
            let push = |p: &mut [f32; 3], q: &[f32; 6]| { if !self.hits(*p, q) { return; } let (cx, cy) = (p[0].clamp(q[0], q[2]), p[1].clamp(q[1], q[3])); let (ex, ey) = (p[0] - cx, p[1] - cy); let e = ex.hypot(ey); if e >= r { return; } if e > 1e-4 { p[0] = cx + ex / e * r; p[1] = cy + ey / e * r; } else { let o = [p[0] - q[0], q[2] - p[0], p[1] - q[1], q[3] - p[1]]; let k = (0..4).min_by(|a, b| o[*a].total_cmp(&o[*b])).unwrap(); match k { 0 => p[0] = q[0] - r, 1 => p[0] = q[2] + r, 2 => p[1] = q[1] - r, _ => p[1] = q[3] + r } } };
            for &k in own { push(&mut p, &self.blocks[k as usize]); } if doors { for l in &self.leaves { if let Some(q) = Self::bar(l) { push(&mut p, &q); } } }
            // (one thing must not push a body into another: it stays where it was)
            if own.iter().any(|&k| { let q = &self.blocks[k as usize]; self.hits(p, q) && (p[0] - p[0].clamp(q[0], q[2])).hypot(p[1] - p[1].clamp(q[1], q[3])) < r * 0.8 }) { p = was; continue; } p[2] = self.ground(p[0], p[1], p[2]); } p.to_vec() }
    /// the hero's feet are here, and he goes that way (nothing where he stands): the doors he comes to open, away from him
    pub fn here(&mut self, x: f32, y: f32, z: f32, dx: f32, dy: f32) { self.me = [x, y, z]; let go = dx.hypot(dy); for l in &mut self.leaves { if l.kind == FAN || l.want { continue; } let m = [l.o[0] + l.d[0] * l.w * 0.5, l.o[1] + l.d[1] * l.w * 0.5]; let v = [m[0] - x, m[1] - y]; let far = v[0].hypot(v[1]); if (l.o[2] - z).abs() > 1.2 || far > NEAR[l.kind] + l.w * 0.25 || go < 0.01 || (v[0] * dx + v[1] * dy) < far * go * 0.5 { continue; }
            l.want = true; l.away = 0.0; if l.open == 0.0 { l.side = if l.d[0] * (y - l.o[1]) - l.d[1] * (x - l.o[0]) > 0.0 { -1.0 } else { 1.0 }; } } }
    /// a hand on the door he looks at: opens or shuts it, and it stays so; its number, or -1
    pub fn press(&mut self, x: f32, y: f32, z: f32, dx: f32, dy: f32) -> i32 { let k = self.door(x, y, z, dx, dy); if k >= 0 { let l = &mut self.leaves[k as usize]; l.want = !l.want; l.held = l.want; l.away = 0.0; if l.open == 0.0 { l.side = if l.d[0] * (y - l.o[1]) - l.d[1] * (x - l.o[0]) > 0.0 { -1.0 } else { 1.0 }; } } k }
    /// the door a hand would find from there, looking that way; -1 none
    pub fn door(&self, x: f32, y: f32, z: f32, dx: f32, dy: f32) -> i32 { let mut o = (-1, 2.2f32); for (k, l) in self.leaves.iter().enumerate() { if l.kind == FAN || (l.o[2] - z).abs() > 1.2 { continue; } let v = [l.o[0] + l.d[0] * l.w * 0.5 - x, l.o[1] + l.d[1] * l.w * 0.5 - y]; let far = v[0].hypot(v[1]); if far < o.1 && v[0] * dx + v[1] * dy > far * 0.5 { o = (k as i32, far); } } o.0 }
    pub fn is_open(&self, k: usize) -> bool { self.leaves.get(k).is_some_and(|l| l.want) }
    /// time goes on: how many leaves moved (the fans turn with `fans`)
    pub fn tick(&mut self, dt: f32, fans: bool) -> u32 { let (me, mut n) = (self.me, 0); for l in &mut self.leaves { if l.kind == FAN { continue; } let m = [l.o[0] + l.d[0] * l.w * 0.5, l.o[1] + l.d[1] * l.w * 0.5]; let far = if (l.o[2] - me[2]).abs() > 1.6 { 99.0 } else { (me[0] - m[0]).hypot(me[1] - m[1]) };
            if l.want && !l.held { l.away = if far > NEAR[l.kind] + 0.9 { l.away + dt } else { 0.0 }; if l.away > 1.6 { l.want = false; } }
            let to = if l.want { 1.0 } else { 0.0 }; if l.open != to { let was = l.open; let d = dt / TAKES[l.kind]; l.open = if to > was { (was + d).min(1.0) } else if far < 0.75 { was } else { (was - d).max(0.0) }; if l.open != was { n += 1; /* (a glass door is heard as it starts to slide, the others as they fall shut) */ let what = if was == 0.0 { 1.0 } else if if l.kind == 2 { was == 1.0 } else { l.open == 0.0 } { 2.0 } else { 0.0 }; if what > 0.0 && self.heard.len() < 60 { self.heard.extend([what, l.kind as f32, m[0], m[1], l.o[2] + 1.1]); } } } }
        if fans { self.spin = (self.spin - dt * 9.0) % std::f32::consts::TAU; } if n > 0 || fans { self.write(); } n }
    /// each leaf's place: sixteen floats, three's axes, in the house's own way
    pub fn leaves_ptr(&self) -> *const f32 { self.out.as_ptr() } pub fn leaves(&self) -> usize { self.leaves.len() } pub fn kinds(&self) -> Vec<u8> { self.leaves.iter().map(|l| l.kind as u8).collect() }
    /// what was to be heard since: 1 opens or 2 shuts, its kind, its place
    pub fn heard(&self) -> usize { self.heard.len() / 5 }
    pub fn take_heard(&mut self) -> Vec<f32> { let v = self.heard.clone(); self.heard.clear(); v }
    /// what stands still, as boxes for the game's physics (accra-phys PRIM_REC: box, its middle, half sizes, turn, fixed): the house stands at `e`, `n`, its floor `u` high, turned `a`
    pub fn solids(&self, e: f64, n: f64, u: f64, a: f64) -> Vec<f64> { let (s, c) = a.sin_cos(); let mut o = vec![]; let mut put = |q: [f32; 6]| { let q = q.map(|v| v as f64); let (x, y) = ((q[0] + q[2]) * 0.5, (q[1] + q[3]) * 0.5); o.extend([0.0, e + x * c - y * s, n + x * s + y * c, u + (q[4] + q[5]) * 0.5, (q[2] - q[0]) * 0.5, (q[3] - q[1]) * 0.5, (q[5] - q[4]) * 0.5, a, 12.0, 0.0, -a, 0.0, 0.0, 0.0]); };
        for b in &self.blocks { if b[5] > b[4] { put(*b); } } for f in &self.floors { /* (as wide as all it may go on: the page's own ground, which in the city is the city's) */ if f[0] == self.area[0] && f[2] == self.area[2] { continue; } if f[4] == f[5] { put([f[0], f[1], f[2], f[3], f[4] - 0.3, f[4]]); } else { let k = ((f[5] - f[4]).abs() / 0.06).ceil() as usize; for i in 0..k { let (x0, x1) = (f[0] + (f[2] - f[0]) * i as f32 / k as f32, f[0] + (f[2] - f[0]) * (i + 1) as f32 / k as f32); let z = f[4] + (f[5] - f[4]) * (i as f32 + 0.5) / k as f32; put([x0, f[1], x1, f[3], z - 0.25, z]); } } } o }
    /// the doors nearest the hero as the physics' moving boxes, eight (accra-phys movers.rs MOVER_REC, MOVER_CAP: east, north, its middle's height, half sizes along, up and across, turn,
    /// rise, 1 there or 0 not); into `bars_ptr`. How many numbers of them are not as last asked: 0, nothing to tell
    pub fn bars(&mut self, e: f64, n: f64, u: f64, a: f64) -> u32 { let (s, c) = a.sin_cos(); let me = self.me; let far = |l: &Leaf| (l.o[0] + l.d[0] * l.w * 0.5 - me[0]).powi(2) + (l.o[1] + l.d[1] * l.w * 0.5 - me[1]).powi(2) + (l.o[2] - me[2]).powi(2) * 4.0;
        // (those it had stay in their places while they are near, so a body is not made again for each step of his)
        let mut near: Vec<usize> = (0..self.leaves.len()).filter(|&k| self.leaves[k].kind != FAN).collect(); near.sort_by(|a, b| far(&self.leaves[*a]).total_cmp(&far(&self.leaves[*b]))); near.truncate(8);
        for h in &mut self.has { if !near.contains(h) { *h = usize::MAX; } } for k in near { if !self.has.contains(&k) { if let Some(h) = self.has.iter_mut().find(|h| **h == usize::MAX) { *h = k; } } }
        let mut told = 0; for (i, h) in self.has.iter().enumerate() { let mut r = [0.0f64; 9]; if let Some(l) = self.leaves.get(*h) { if let Some(q) = Self::bar(l) { let b = q.map(|v| v as f64); let (x, y) = ((b[0] + b[2]) * 0.5, (b[1] + b[3]) * 0.5); r = [e + x * c - y * s, n + x * s + y * c, u + (b[4] + b[5]) * 0.5, (b[2] - b[0]) * 0.5, (b[5] - b[4]) * 0.5, (b[3] - b[1]) * 0.5, a, 0.0, 1.0]; } }
            for (o, v) in self.bars_[i * 9..i * 9 + 9].iter_mut().zip(r) { if (*o - v).abs() > 1e-6 { *o = v; told += 1; } } } told }
    /// how high the rain stops over each of `w` by `h` square metres from (e0, n0), 0.1 m a step over `u` (the roof over its rooms; a floor or a deck over one's head outside them)
    pub fn roof_map(&self, e: f64, n: f64, a: f64, e0: f64, n0: f64, w: usize, h: usize) -> Vec<u8> { let (s, c) = a.sin_cos(); let mut o = vec![0u8; w * h];
        for j in 0..h { for i in 0..w { let (p, q) = (e0 + i as f64 + 0.5 - e, n0 + j as f64 + 0.5 - n); let (x, y) = ((p * c + q * s) as f32, (q * c - p * s) as f32); if x > -10.1 && x < 8.1 && y.abs() < 5.6 { o[j * w + i] = 64; continue; }
            let top = self.floors.iter().chain(&self.blocks).filter(|f| x >= f[0] && x <= f[2] && y >= f[1] && y <= f[3] && f[4].min(f[5]) > 2.0).map(|f| f[5]).fold(0.0f32, f32::max); o[j * w + i] = (top * 10.0) as u8; } } o }
    pub fn bars_ptr(&self) -> *const f64 { self.bars_.as_ptr() }
}
