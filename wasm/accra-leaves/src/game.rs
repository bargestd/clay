//! The game's leaves: the ones lying under plants that have them, and the ones coming down. A plant with leaves is a
//! bed (where it stands, its crown, its leaf, its settings). What lies under the beds is laid again the same way every
//! time from where it is, a tile at a time, a few a step, near the camera only: single leaves in 2 m tiles to the
//! reach, the heap's sheet in 4 m and 16 m tiles past it. Nothing walks every bed or tile of the city; every list has a cap.
//! World axes: x east, y up, z south (three.js). Positions handed out are from `org`, a whole 64 m near the camera.
use crate::leaf::*; use crate::lod; use crate::math::*; use crate::paint; use crate::species::*; use std::collections::{HashMap, HashSet}; use std::hash::{BuildHasherDefault, Hasher};
/// a hasher for the whole-number keys here (tiles, cells, corners): a multiply and a turn a word, where the standard one
/// runs SipHash, many times slower on two i32s
#[derive(Default, Clone, Copy)] pub struct Fx(u64);
impl Fx { #[inline] fn add(&mut self, w: u64) { self.0 = (self.0.rotate_left(5) ^ w).wrapping_mul(0x517c_c1b7_2722_0a95); } }
impl Hasher for Fx { #[inline] fn finish(&self) -> u64 { self.0 } fn write(&mut self, b: &[u8]) { for &x in b { self.add(x as u64); } }
    #[inline] fn write_u8(&mut self, i: u8) { self.add(i as u64) } #[inline] fn write_u32(&mut self, i: u32) { self.add(i as u64) } #[inline] fn write_i32(&mut self, i: i32) { self.add(i as u32 as u64) }
    #[inline] fn write_u64(&mut self, i: u64) { self.add(i) } #[inline] fn write_usize(&mut self, i: usize) { self.add(i as u64) } }
type Map<K, V> = HashMap<K, V, BuildHasherDefault<Fx>>; type Set<K> = HashSet<K, BuildHasherDefault<Fx>>;
/// sheet tiles' heights sent at most a frame (leafWire.ts HEIGHTS_MAX)
const HEIGHTS_MAX: usize = 48;
/// floats a bed record: x, z from its chunk's middle, foot height, crown radius, crown's base and top over the foot,
/// leaf, ground cover 0..1, leaves falling a minute, spread (of the crown), heap (m), green, dry, rot, seed, -
pub const BED: usize = 16;
/// floats a vehicle: middle x, y, z; way x, z; half its length and width; speed
pub const CAR: usize = 8;
const T: f32 = 2.0;                                     // a tile of single leaves (m)
const FINE: f32 = 4.0; const WIDE: f32 = 16.0;          // the sheet's tiles (m)
const NEAR: f32 = 24.0;                                 // the sheet's fine tiles to here (m)
pub const MAT: usize = 17;                              // heights a side of a sheet tile
const SLOTW: usize = 32;                                // sheet tiles a row of the texture
const CG: f32 = 8.0;                                    // grid over the near beds and the meshes (m)
const STEP: f64 = 3.90625;                              // the terrain's corners asked for (m)
#[derive(Clone, Copy)]
struct Bed { x: f64, z: f64, r: f32, base: f32, top: f32, foot: f32, sp: u8, ground: f32, fall: f32, spread: f32, pile: f32, green: f32, dry: f32, rot: f32, seed: f32 }
impl Bed { fn reach(&self) -> f32 { self.r * self.spread } }
#[derive(Clone, Copy)]
struct NB { x: f32, z: f32, b: Bed }                    // a near bed, from org
struct Chunk { b: Vec<Bed>, lo: (f64, f64), hi: (f64, f64), r: f32 }
struct Mesh { o: (f64, f64), y: f32, tri: Vec<[f32; 9]>, grid: Map<(i32, i32), Vec<u32>>, lo: (f32, f32), hi: (f32, f32) }
struct Tile { l: Vec<Leaf>, want: u32, lo: f32, hi: f32 }
struct Mat { slot: u16, sp: u8, tint: [f32; 3], lo: f32, hi: f32, any: bool, heap: bool }
/// how much of the open air's wind reaches a street
const SHELTER: f32 = 0.6;
struct Fly { l: Leaf, gy: f32, land: f32, n: u8 }
pub struct Game {
    chunks: Map<i32, Chunk>, near: Vec<NB>, cum: Vec<f32>, meshes: Map<u32, Mesh>, corner: Map<(i32, i32), f32>, asked: Set<(i32, i32)>, pub ask: Vec<i32>, dom: (f64, f64),
    /// the near beds by 8 m cell: a cell's run (from, to) in `cells`, laid out by a sort, so no cell has a list of its own
    grid: Map<(i32, i32), (u32, u32)>, cells: Vec<u16>, pairs: Vec<(i32, i32, u16)>,
    /// reused from step to step: the triangles over a place, what is wanted laid, vehicles near, leaves going up, tiles stirred
    ov: Over, want: Set<(i32, i32, u8)>, ks: Vec<i32>, close: Vec<f32>, up: Vec<Fly>, keys: Vec<(i32, i32)>,
    /// sheet slots whose heights the page has still to be sent, in order, and which those are; the reply put together
    queue: std::collections::VecDeque<u32>, owing: Vec<bool>, pub out: Vec<u32>, nstep: u32, lying: usize,
    /// the game's own vehicles' last places and when (speed from the two)
    gwas: [f32; 32], gat: f64,
    tiles: Map<(i32, i32), Tile>, mats: Map<(i32, i32, u8), Mat>, freed: Vec<u16>, pub tex: Vec<f32>, pub wrote: Vec<u32>, fly: Vec<Fly>, r: Rng, time: f32, owed: f32,
    pub org: (f64, f64), at: (f64, f64), dirty: bool, again: bool, look: V3, seen: (f64, f64, f64), fit: f32, todo: Vec<(f32, i32, i32, u8)>,
    pub reach: f32, pub cap: usize, pub aircap: usize, pub far: f32,
    /// the sheet stands for loose cover too, not for heaps alone
    pub loose: bool, pub wet: f32, pub rest: [Vec<u32>; 3], pub air: [Vec<u32>; 3], pub sheet: [Vec<f32>; 3], pub repacked: bool, sort: Vec<(f32, i32, i32)>,
    /// each leaf's place in the textures, as it came to be wanted (255: not yet)
    pub slot: [u8; NS], pub nsp: usize, pub cover_n: u32,
    /// each leaf's mean colour at each age (linear), once painted: the sheet takes its bed's green and dry from them
    pub mean: [[[f32; 3]; STAGES]; NS],
}
fn key(x: f64, s: f32) -> i32 { (x / s as f64).floor() as i32 }
/// the height of a triangle over (x, z), if it is over it
fn tri_y(t: &[f32; 9], x: f32, z: f32) -> Option<f32> {
    let (ax, az, bx, bz, cx, cz) = (t[0], t[2], t[3], t[5], t[6], t[8]); let d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if d.abs() < 1e-7 { return None; }
    let u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d; let v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; let w = 1.0 - u - v; if u < -1e-4 || v < -1e-4 || w < -1e-4 { return None; } Some(u * t[1] + v * t[4] + w * t[7]) }
/// the triangles over a tile, gathered once for all its points: each with its mesh's shift from org
type Over = Vec<[f32; 9]>;
fn unit(v: f32) -> u32 { (clamp(v, 0.0, 1.0) * 255.0 + 0.5) as u32 }
fn sn(v: f32) -> u32 { ((clamp(v, -1.0, 1.0) * 32767.0) as i32 as u32) & 0xffff }
impl Default for Game { fn default() -> Self { Self::new() } }
impl Game {
    pub fn new() -> Game { Game { chunks: Map::default(), near: vec![], cum: vec![], meshes: Map::default(), corner: Map::default(), asked: Set::default(), ask: vec![], dom: (0.0, 0.0),
        grid: Map::default(), cells: vec![], pairs: vec![], ov: vec![], want: Set::default(), ks: vec![], close: vec![], up: vec![], keys: vec![],
        queue: Default::default(), owing: vec![], out: vec![], nstep: 0, lying: 0, gwas: [0.0; 32], gat: 0.0,
        tiles: Map::default(), mats: Map::default(), freed: vec![], tex: vec![], wrote: vec![], fly: vec![], r: Rng(0x2545f491), time: 0.0, owed: 0.0,
        org: (0.0, 0.0), at: (1e9, 1e9), dirty: true, again: true, look: v3(0.0, 0.0, 0.0), seen: (1e9, 0.0, 0.0), fit: 1.0, todo: vec![],
        reach: 20.0, cap: 0, aircap: 0, far: 60.0, loose: true, wet: 0.0, rest: Default::default(), air: Default::default(), sheet: Default::default(), repacked: false, sort: vec![], slot: [255; NS], nsp: 0, cover_n: 0, mean: [[[0.0; 3]; STAGES]; NS] } }
    /// the preset's numbers; `slots` sheet tiles; the terrain's west and north edges (x, z)
    pub fn init(&mut self, cap: usize, reach: f32, aircap: usize, far: f32, slots: usize, x0: f64, z0: f64) {
        self.cap = cap; self.reach = reach; self.aircap = aircap; self.far = far; self.dom = (x0, z0); let slots = slots.div_ceil(SLOTW) * SLOTW;
        self.tex = vec![0.0; slots * MAT * MAT * 4]; self.owing = vec![false; slots]; self.freed = (0..slots as u16).rev().collect(); self.fly.reserve(aircap); for r in 0..3 { self.rest[r].reserve(cap * 8); self.air[r].reserve(aircap * 8); } }
    /// a chunk's beds (none: it has gone)
    pub fn beds(&mut self, k: i32, rec: &[f32], cx: f64, cz: f64) {
        let old = self.chunks.remove(&k); let mut b = Vec::with_capacity(rec.len() / BED);
        for q in rec.chunks_exact(BED) { let sp = (q[6] as usize).min(NS - 1); if self.slot[sp] == 255 { self.slot[sp] = self.nsp as u8; self.nsp += 1; }
            b.push(Bed { x: cx + q[0] as f64, z: cz + q[1] as f64, foot: q[2], r: q[3].max(0.3), base: q[4], top: q[5].max(q[4] + 0.1), sp: sp as u8, ground: q[7], fall: q[8], spread: q[9].max(0.3), pile: q[10], green: q[11], dry: q[12], rot: q[13], seed: q[14] }); }
        // only what changed is laid again: the ground under beds that came, went or were set otherwise
        let same = |a: &Bed, c: &Bed| a.x == c.x && a.z == c.z && a.r == c.r && a.sp == c.sp && a.ground == c.ground && a.spread == c.spread && a.pile == c.pile && a.green == c.green && a.dry == c.dry && a.rot == c.rot && a.seed == c.seed;
        let empty = vec![]; let was = old.as_ref().map_or(&empty, |c| &c.b); let idx = |v: &[Bed]| v.iter().map(|b| ((b.x.to_bits(), b.z.to_bits()), *b)).collect::<Map<_, _>>(); let (wi, ni) = (idx(was), idx(&b));
        let gone: Vec<Bed> = was.iter().filter(|a| !ni.get(&(a.x.to_bits(), a.z.to_bits())).is_some_and(|c| same(a, c))).chain(b.iter().filter(|a| !wi.get(&(a.x.to_bits(), a.z.to_bits())).is_some_and(|c| same(a, c)))).copied().collect();
        if gone.len() > 400 { self.relay_all(); } else { for g in gone { let r = g.reach() as f64 + 0.5; self.relay(g.x - r, g.z - r, g.x + r, g.z + r); } }
        if !b.is_empty() { let mut lo = (f64::MAX, f64::MAX); let mut hi = (f64::MIN, f64::MIN); let mut r = 0.0f32; for a in &b { lo = (lo.0.min(a.x), lo.1.min(a.z)); hi = (hi.0.max(a.x), hi.1.max(a.z)); r = r.max(a.reach()); } self.chunks.insert(k, Chunk { b, lo, hi, r }); }
        self.dirty = true; }
    fn relay_all(&mut self) { self.relay(-1e9, -1e9, 1e9, 1e9) }
    /// what lies in a box (world) is laid again
    fn relay(&mut self, x0: f64, z0: f64, x1: f64, z1: f64) {
        let hit = |i: i32, j: i32, s: f32| { let (a, b, s) = (i as f64 * s as f64, j as f64 * s as f64, s as f64); a < x1 && a + s > x0 && b < z1 && b + s > z0 };
        let n = self.tiles.len(); self.tiles.retain(|k, _| !hit(k.0, k.1, T)); self.again |= n != self.tiles.len();
        let f = &mut self.freed; self.mats.retain(|k, m| { let h = hit(k.0, k.1, if k.2 == 0 { FINE } else { WIDE }); if h && m.any { f.push(m.slot); } !h }); self.dirty = true; }
    /// a city mesh lying on the ground (a road, a pavement): what faces up of it is ground to the leaves. m: its turn (3 x 3, column by column)
    pub fn mesh(&mut self, id: u32, pos: &[f32], idx: &[u32], m: &[f32], o: (f64, f64), y: f32) {
        self.unmesh(id); let n = pos.len() / 3; let at = |i: usize| { let p = &pos[i * 3..i * 3 + 3]; v3(m[0] * p[0] + m[3] * p[1] + m[6] * p[2], m[1] * p[0] + m[4] * p[1] + m[7] * p[2], m[2] * p[0] + m[5] * p[1] + m[8] * p[2]) };
        let mut q = Mesh { o, y, tri: vec![], grid: Map::default(), lo: (f32::MAX, f32::MAX), hi: (f32::MIN, f32::MIN) };
        let nt = if idx.is_empty() { n / 3 } else { idx.len() / 3 };
        for t in 0..nt { let (a, b, c) = if idx.is_empty() { (t * 3, t * 3 + 1, t * 3 + 2) } else { (idx[t * 3] as usize, idx[t * 3 + 1] as usize, idx[t * 3 + 2] as usize) }; if a >= n || b >= n || c >= n { continue; }
            let (a, b, c) = (at(a), at(b), at(c)); let nr = (b - a).cross(c - a); let l = nr.len(); if l < 1e-9 || nr.y.abs() < 0.5 * l { continue; }
            let (x0, x1, z0, z1) = (a.x.min(b.x).min(c.x), a.x.max(b.x).max(c.x), a.z.min(b.z).min(c.z), a.z.max(b.z).max(c.z)); q.lo = (q.lo.0.min(x0), q.lo.1.min(z0)); q.hi = (q.hi.0.max(x1), q.hi.1.max(z1));
            let k = q.tri.len() as u32; q.tri.push([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z]);
            for j in (z0 / CG).floor() as i32..=(z1 / CG).floor() as i32 { for i in (x0 / CG).floor() as i32..=(x1 / CG).floor() as i32 { q.grid.entry((i, j)).or_default().push(k); } } }
        if q.tri.is_empty() { return; } let (a, b) = (q.lo, q.hi); self.meshes.insert(id, q); self.relay(o.0 + a.0 as f64, o.1 + a.1 as f64, o.0 + b.0 as f64, o.1 + b.1 as f64); }
    pub fn unmesh(&mut self, id: u32) { if let Some(q) = self.meshes.remove(&id) { self.relay(q.o.0 + q.lo.0 as f64, q.o.1 + q.lo.1 as f64, q.o.0 + q.hi.0 as f64, q.o.1 + q.hi.1 as f64); } }
    /// the terrain's heights at the corners asked for: i, j, height
    pub fn corners(&mut self, v: &[f32]) { for q in v.chunks_exact(3) { let k = (q[0] as i32, q[1] as i32); self.asked.remove(&k); self.corner.insert(k, q[2]); } }
    /// the ground changed in a box (world): its heights are asked for again
    pub fn ground_changed(&mut self, x0: f64, z0: f64, x1: f64, z1: f64) { let (o, s) = (self.dom, STEP); self.corner.retain(|k, _| { let (x, z) = (o.0 + k.0 as f64 * s, o.1 + k.1 as f64 * s); x < x0 - s || x > x1 + s || z < z0 - s || z > z1 + s }); self.relay(x0, z0, x1, z1); }
    /// are the terrain's corners over a box (from org) here? Those that are not are asked for
    fn have(&mut self, x0: f32, z0: f32, x1: f32, z1: f32) -> bool { let c = |v: f32, o: f64, d: f64| ((v as f64 + o - d) / STEP).floor() as i32; let mut ok = true;
        for j in c(z0, self.org.1, self.dom.1)..=c(z1, self.org.1, self.dom.1) + 1 { for i in c(x0, self.org.0, self.dom.0)..=c(x1, self.org.0, self.dom.0) + 1 { if !self.corner.contains_key(&(i, j)) { ok = false; if self.asked.len() < 4096 && self.asked.insert((i, j)) { self.ask.push(i); self.ask.push(j); } } } } ok }
    /// the terrain as it is drawn: flat on each of a cell's two triangles
    fn terrain(&self, x: f32, z: f32) -> f32 { let (fx, fz) = ((x as f64 + self.org.0 - self.dom.0) / STEP, (z as f64 + self.org.1 - self.dom.1) / STEP); let (i, j) = (fx.floor(), fz.floor()); let (u, v) = ((fx - i) as f32, (fz - j) as f32); let (i, j) = (i as i32, j as i32);
        let h = |a: i32, b: i32| self.corner.get(&(i + a, j + b)).copied().unwrap_or(-1e4); if u + v <= 1.0 { let a = h(0, 0); a + (h(1, 0) - a) * u + (h(0, 1) - a) * v } else { let d = h(1, 1); d + (h(0, 1) - d) * (1.0 - u) + (h(1, 0) - d) * (1.0 - v) } }
    fn over(&self, x0: f32, z0: f32, x1: f32, z1: f32, out: &mut Over) { out.clear(); for q in self.meshes.values() { let (dx, dz) = ((q.o.0 - self.org.0) as f32, (q.o.1 - self.org.1) as f32); let (a0, b0, a1, b1) = (x0 - dx, z0 - dz, x1 - dx, z1 - dz);
        if a1 < q.lo.0 || b1 < q.lo.1 || a0 > q.hi.0 || b0 > q.hi.1 { continue; }
        for j in (b0 / CG).floor() as i32..=(b1 / CG).floor() as i32 { for i in (a0 / CG).floor() as i32..=(a1 / CG).floor() as i32 { if let Some(v) = q.grid.get(&(i, j)) { for &k in v { let t = &q.tri[k as usize]; if t[0].min(t[3]).min(t[6]) > a1 || t[0].max(t[3]).max(t[6]) < a0 || t[2].min(t[5]).min(t[8]) > b1 || t[2].max(t[5]).max(t[8]) < b0 { continue; }
            out.push([t[0] + dx, t[1] + q.y, t[2] + dz, t[3] + dx, t[4] + q.y, t[5] + dz, t[6] + dx, t[7] + q.y, t[8] + dz]); } } } } } }
    fn ground(&self, ov: &Over, x: f32, z: f32) -> f32 { let b = self.terrain(x, z); let mut y = b; for t in ov { if let Some(h) = tri_y(t, x, z) { if h > y && h < b + 2.2 { y = h; } } } y }
    /// what lies at a place: how much of the ground is under leaves, how deep the heap, and whose leaves they mostly are
    fn lies(&self, x: f32, z: f32) -> (f32, f32, usize) {
        let Some(&(a, b)) = self.grid.get(&((x / CG).floor() as i32, (z / CG).floor() as i32)) else { return (0.0, 0.0, 0) }; let v = &self.cells[a as usize..b as usize]; let (mut c, mut h, mut best, mut who) = (0.0f32, 0.0f32, 0.0f32, 0usize); let (wx, wz) = ((x as f64 + self.org.0).rem_euclid(4096.0) as f32, (z as f64 + self.org.1).rem_euclid(4096.0) as f32);
        for &k in v { let n = &self.near[k as usize]; let r = n.b.reach();
            // the south-west wind carries them a little to the north-east as they come down
            let drift = (n.b.top * 0.10).min(r * 0.2); let (dx, dz) = (x - n.x - drift * 0.7, z - n.z + drift * 0.7); let d = (dx * dx + dz * dz).sqrt() / r; if d >= 1.0 { continue; }
            let w = n.b.ground * (1.0 - ss(0.45, 1.0, d)); if w <= 0.0 { continue; } c = 1.0 - (1.0 - c) * (1.0 - w); if w > best { best = w; who = k as usize; }
            if n.b.pile > 0.0 { h = h.max(n.b.pile * (1.0 - ss(0.05, 0.75, d)) * (0.35 + 0.65 * n.b.ground)); } }
        if c <= 0.0 { return (0.0, 0.0, who); }
        // in drifts, thick and thin, as the playground's street has them (sim.rs drift)
        let patch = ss(0.28, 0.62, fbm(wx * 0.55 + 3.0, wz * 0.55 + 8.0, 5)); let fine = 0.55 + 0.9 * fbm(wx * 2.6, wz * 2.6, 9); let even = c * c; let m = (0.25 + 0.95 * patch) * fine;
        (clamp(c * mix(m, 1.0, even * 0.7), 0.0, 1.0), (h * (0.35 + 0.9 * patch) * (0.8 + 0.4 * fine) - 0.02 * h.min(0.05) * 20.0).max(0.0), who) }
    /// leaves a square metre that cover all of it, for a kind of leaf
    fn full(sp: usize) -> f32 { let s = &SPECIES[sp]; let a = |v: usize| s.size[v].0 * s.size[v].1 * 0.5; (1.25 / (a(0) * (1.0 - s.alt) + a(1) * s.alt)).min(170.0) }
    fn settle(r: &mut Rng, l: &mut Leaf, gx: f32, gz: f32, c: f32, wet: f32) { let t = 0.05 + 0.34 * c * (1.0 - 0.6 * wet) * if l.stage == 4 { 0.35 } else { 1.0 }; let up = l.q.rot(v3(0.0, 1.0, 0.0)).y >= 0.0; l.q = lie(l.q, up, -gx * 0.9 + r.s() * t, -gz * 0.9 + r.s() * t); l.st = St::Rest; l.fl = 0.0; l.ao = 1.0 - 0.45 * c * r.f(); }
    fn lay(&mut self, i: i32, j: i32) -> u32 {
        let (x0, z0) = ((i as f64 * T as f64 - self.org.0) as f32, (j as f64 * T as f64 - self.org.1) as f32); let mut v = vec![]; let mut dens = 0.0f32; let cell = ((x0 + 1.0) / CG).floor() as i32; let _ = cell;
        let mut any = false; for b in 0..=2 { for a in 0..=2 { if let Some(&(f, t)) = self.grid.get(&(((x0 + a as f32) / CG).floor() as i32, ((z0 + b as f32) / CG).floor() as i32)) { any = true; for &k in &self.cells[f as usize..t as usize] { dens = dens.max(Self::full(self.near[k as usize].b.sp as usize)); } } } }
        let (mut lo, mut hi) = (f32::MAX, f32::MIN); let n = if any { (dens * T * T) as u32 } else { 0 }; let mut want = 0;
        let mut ov = std::mem::take(&mut self.ov);
        if n > 0 { self.over(x0 - 0.1, z0 - 0.1, x0 + T + 0.1, z0 + T + 0.1, &mut ov); let mut r = Rng(((i as u32).wrapping_mul(0x9e3779b1) ^ (j as u32).wrapping_mul(0x85ebca6b)) | 1); for _ in 0..4 { r.u(); }
            for _ in 0..n { let (x, z, p) = (x0 + r.f() * T, z0 + r.f() * T, r.f()); let (c, h, k) = self.lies(x, z); let b = self.near.get(k).map(|n| n.b); let Some(b) = b else { continue }; if c <= 0.0 || p > c * Self::full(b.sp as usize) / dens { continue; } want += 1;
                let mut mixw = [0.0; NS]; mixw[b.sp as usize] = 1.0; let rot = r.f() < b.rot * 0.75; let mut l = make(&mut r, &mixw, b.green, b.dry, self.wet, 1.0, if rot { Some(4) } else { None });
                l.q = Q::axis(v3(0.0, 1.0, 0.0), r.f() * 6.2832); if r.f() < 0.4 { l.q = l.q.mul(Q::axis(v3(0.0, 0.0, 1.0), 3.14159)); }
                let e = 0.06; let g = self.ground(&ov, x, z); if g < -900.0 { continue; } let f = |a: f32, b: f32| { let q = self.ground(&ov, a, b); if (q - g).abs() > 0.05 { g } else { q } }; let hh = |a: f32, b: f32| if h > 0.0 { self.lies(a, b).1 } else { 0.0 };
                let gx = (f(x + e, z) - f(x - e, z) + hh(x + e, z) - hh(x - e, z)) / (2.0 * e); let gz = (f(x, z + e) - f(x, z - e) + hh(x, z + e) - hh(x, z - e)) / (2.0 * e); Self::settle(&mut r, &mut l, clamp(gx, -1.2, 1.2), clamp(gz, -1.2, 1.2), c, self.wet);
                l.p = v3(x - x0, g + h + 0.004 + r.f() * 0.016 * c + l.curl * l.wid * 0.08, z - z0); lo = lo.min(l.p.y); hi = hi.max(l.p.y); v.push(l); } }
        self.ov = ov; self.tiles.insert((i, j), Tile { l: v, want, lo, hi }); self.again = true; n + 20 }
    fn lay_mat(&mut self, i: i32, j: i32, lod: u8) -> u32 {
        let s = if lod == 0 { FINE } else { WIDE }; let (x0, z0) = ((i as f64 * s as f64 - self.org.0) as f32, (j as f64 * s as f64 - self.org.1) as f32); let Some(slot) = self.freed.pop() else { return 1 };
        let mut ov = std::mem::take(&mut self.ov); self.over(x0, z0, x0 + s, z0 + s, &mut ov); let d = s / (MAT - 1) as f32; let (mut lo, mut hi, mut any, mut heap) = (f32::MAX, f32::MIN, false, false); let mut votes = [0u32; NS]; let (mut gr, mut dr) = (0.0f32, 0.0f32); let w = SLOTW * MAT; let o = (slot as usize / SLOTW * MAT) * w + slot as usize % SLOTW * MAT;
        for b in 0..MAT { for a in 0..MAT { let (x, z) = (x0 + a as f32 * d, z0 + b as f32 * d); let (c, h, k) = self.lies(x, z); let g = self.ground(&ov, x, z); let mut rot = 0.0; if c > 0.0 { let q = &self.near[k].b; rot = q.rot; gr += q.green; dr += q.dry; votes[q.sp as usize] += 1; any = true; heap |= h > 0.012; } lo = lo.min(g); hi = hi.max(g + h);
            let q = (o + b * w + a) * 4; self.tex[q..q + 4].copy_from_slice(&[g + h, c, h, rot]); } }
        self.ov = ov; let sp = (0..NS).max_by_key(|&k| votes[k]).unwrap_or(0) as u8; let nv = votes.iter().sum::<u32>().max(1) as f32; let tint = self.tint(sp as usize, gr / nv, dr / nv); if any { self.wrote.push(slot as u32); } else { self.freed.push(slot); } self.mats.insert((i, j, lod), Mat { slot, sp, tint, lo, hi, any, heap }); 400 }
    /// the beds near enough to matter, and what is to be laid, nearest first
    fn gather(&mut self, cx: f64, cz: f64) {
        self.at = (cx, cz); self.dirty = false; if (self.org.0 - cx).abs() > 96.0 || (self.org.1 - cz).abs() > 96.0 { let o = ((cx / 64.0).round() * 64.0, (cz / 64.0).round() * 64.0); let d = v3((self.org.0 - o.0) as f32, 0.0, (self.org.1 - o.1) as f32); for f in self.fly.iter_mut() { f.l.p = f.l.p + d; } self.org = o; self.again = true; }
        self.near.clear(); self.cum.clear(); self.grid.clear(); self.cells.clear(); self.pairs.clear(); let far = (self.far.max(self.reach) + 8.0) as f64; let mut acc = 0.0;
        let mut ks = std::mem::take(&mut self.ks); ks.clear(); ks.extend(self.chunks.keys().copied()); ks.sort_unstable(); for &k in &ks { let c = &self.chunks[&k]; let r = far + c.r as f64; if cx + r < c.lo.0 || cx - r > c.hi.0 || cz + r < c.lo.1 || cz - r > c.hi.1 { continue; }
            for b in &c.b { let r = far + b.reach() as f64; if (b.x - cx).powi(2) + (b.z - cz).powi(2) < r * r && self.near.len() < 60000 { self.near.push(NB { x: (b.x - self.org.0) as f32, z: (b.z - self.org.1) as f32, b: *b }); } } } self.ks = ks;
        for (k, n) in self.near.iter().enumerate() { let r = n.b.reach(); let d = ((n.x as f64 + self.org.0 - cx).powi(2) + (n.z as f64 + self.org.1 - cz).powi(2)).sqrt(); if d < 45.0 + n.b.r as f64 { acc += n.b.fall / 60.0; } self.cum.push(acc);
            for j in ((n.z - r) / CG).floor() as i32..=((n.z + r) / CG).floor() as i32 { for i in ((n.x - r) / CG).floor() as i32..=((n.x + r) / CG).floor() as i32 { self.pairs.push((i, j, k as u16)); } } }
        // (by cell, and in a cell by bed, as each cell's list was pushed)
        self.pairs.sort_unstable(); let mut a = 0; while a < self.pairs.len() { let (i, j, _) = self.pairs[a]; let mut b = a; while b < self.pairs.len() && self.pairs[b].0 == i && self.pairs[b].1 == j { self.cells.push(self.pairs[b].2); b += 1; } self.grid.insert((i, j), (a as u32, b as u32)); a = b; }
        let keep = (self.reach + 10.0) as f64; let s = T as f64; let n = self.tiles.len(); self.tiles.retain(|k, _| ((k.0 as f64 + 0.5) * s - cx).hypot((k.1 as f64 + 0.5) * s - cz) < keep); self.again |= n != self.tiles.len();
        let f = &mut self.freed; let (near, far) = ((NEAR + 16.0) as f64, (self.far + 24.0) as f64); self.mats.retain(|k, m| { let (s, r) = if k.2 == 0 { (FINE as f64, near) } else { (WIDE as f64, far) }; let ok = ((k.0 as f64 + 0.5) * s - cx).hypot((k.1 as f64 + 0.5) * s - cz) < r + s; if !ok && m.any { f.push(m.slot); } ok });
        if self.corner.len() > 20000 { let (d, r) = (self.dom, self.far as f64 + 60.0); self.corner.retain(|k, _| (d.0 + k.0 as f64 * STEP - cx).abs() < r && (d.1 + k.1 as f64 * STEP - cz).abs() < r); }
        // only where beds are: the grid's cells, each into its tiles
        self.todo.clear(); let mut want = std::mem::take(&mut self.want); want.clear(); let (tx, tz) = ((cx - self.org.0) as f32, (cz - self.org.1) as f32);
        for &(i, j) in self.grid.keys() { let (x, z) = (i as f32 * CG, j as f32 * CG); let dist = |x: f32, z: f32, s: f32| (tx - clamp(tx, x, x + s)).hypot(tz - clamp(tz, z, z + s)); let d = dist(x, z, CG); let (wx, wz) = (x as f64 + self.org.0, z as f64 + self.org.1);
            if d < self.reach { for b in 0..4 { for a in 0..4 { if dist(x + a as f32 * T, z + b as f32 * T, T) < self.reach { want.insert((key(wx, T) + a, key(wz, T) + b, 2)); } } } }
            if d < NEAR + 16.0 { for b in 0..2 { for a in 0..2 { if dist(x + a as f32 * FINE, z + b as f32 * FINE, FINE) < NEAR + 12.0 { want.insert((key(wx, FINE) + a, key(wz, FINE) + b, 0)); } } } }
            if d < self.far { want.insert((key(wx, WIDE), key(wz, WIDE), 1)); } }
        for k in want.drain() { if k.2 == 2 { if self.tiles.contains_key(&(k.0, k.1)) { continue; } } else if self.mats.contains_key(&k) { continue; } let s = [FINE, WIDE, T][k.2 as usize] as f64; let d = ((k.0 as f64 + 0.5) * s - cx).hypot((k.1 as f64 + 0.5) * s - cz) as f32; self.todo.push((d, k.0, k.1, k.2)); }
        self.want = want; self.todo.sort_by(|a, b| b.0.total_cmp(&a.0).then((b.1, b.2, b.3).cmp(&(a.1, a.2, a.3)))); }
    /// the one wind at a place and height over the ground: its gusts travel with it
    fn wind(&self, x: f32, h: f32, z: f32, w: &[f32; 3]) -> (f32, f32, f32) { let m = w[0].hypot(w[1]); let (dx, dz) = if m > 0.01 { (w[0] / m, w[1] / m) } else { (1.0, 0.0) }; let a = (x * dx + z * dz) * 0.09 - self.time * (0.25 + m * 0.09); let g = 1.0 + w[2] * 1.1 * (noise(a, (x * dz - z * dx) * 0.06, 3) * 2.0 - 1.0); let f = clamp(h + 0.02, 0.02, 12.0).powf(0.2) * 0.8; let s = m * g.max(0.1) * f; (dx * s, dz * s, (0.30 * m * g).powi(2)) }
    /// the air a vehicle pushes aside and drags behind it (the playground's air by rule, its figures: air.rs, world.rs CARS)
    fn wake(cars: &[f32], ox: f32, oz: f32, x: f32, y: f32, z: f32, e: &mut (f32, f32, f32)) { for c in cars.chunks_exact(CAR) { if c[7] < 2.0 || (y - c[1]).abs() > 3.0 { continue; } let (dx, dz) = (x - (c[0] - ox), z - (c[2] - oz)); let (a, s) = (dx * c[3] + dz * c[4], dx * -c[4] + dz * c[3]); let (hl, hw) = (c[5], c[6]); let tail = hl + 1.2 + c[7] * 0.35; if a > hl + 0.5 || a < -tail || s.abs() > hw + 1.5 { continue; }
        let side = 1.0 - ss(hw * 0.8, hw + 1.5, s.abs()); let back = if a < -hl { 1.0 - (-a - hl) / (tail - hl) } else { 0.75 }; let p = c[7] * 0.85 * side * back; e.0 += c[3] * p * 0.6 - c[4] * s.signum() * p * 0.3; e.1 += c[4] * p * 0.6 + c[3] * s.signum() * p * 0.3; e.2 += (p * 0.5).powi(2); } }
    /// a step: eye in the world, its view-projection about the eye, pixels a metre at a metre, where it looks; the wind's x, z and gust; the vehicles
    pub fn step(&mut self, dt: f32, eye: (f64, f64, f64), vp: &[f32; 16], fpx: f32, look: V3, w: [f32; 3], cars: &[f32]) {
        // (the game's wind is the open air's: between walls and trees that much of it reaches the street, so the everyday
        // sea breeze leaves the ground alone and a real wind, or a vehicle, lifts what lies there)
        let w = [w[0] * SHELTER, w[1] * SHELTER, w[2]];
        self.time = (self.time + dt) % 4096.0; let dt = dt.min(0.05); self.repacked = false; self.wrote.clear(); self.ask.clear();
        if self.dirty || (eye.0 - self.at.0).hypot(eye.2 - self.at.1) > 4.0 { self.gather(eye.0, eye.2); }
        if self.near.is_empty() && self.fly.is_empty() { if self.again { for r in 0..3 { self.rest[r].clear(); } self.repacked = true; self.again = false; } for r in 0..3 { self.air[r].clear(); self.sheet[r].clear(); } return; }
        // a few tiles a step, nearest first; one whose ground is not known yet waits its turn again
        let mut ops = 0; let mut back = vec![]; let mut tried = 0; while ops < 4000 && tried < 64 { let Some(t) = self.todo.pop() else { break }; tried += 1; let s = [FINE, WIDE, T][t.3 as usize]; let (x, z) = ((t.1 as f64 * s as f64 - self.org.0) as f32, (t.2 as f64 * s as f64 - self.org.1) as f32);
            if !self.have(x - 0.1, z - 0.1, x + s + 0.1, z + s + 0.1) { back.push(t); continue; } ops += if t.3 == 2 { self.lay(t.1, t.2) } else { self.lay_mat(t.1, t.2, t.3) }; } if !back.is_empty() { back.reverse(); self.todo.append(&mut back); }
        let e = v3((eye.0 - self.org.0) as f32, eye.1 as f32, (eye.2 - self.org.1) as f32); self.blow(dt, e, &w, cars); self.fall(dt, e, &w, cars);
        // the lists: what lies only when something of it changed or the eye did
        self.nstep = self.nstep.wrapping_add(1); if self.nstep & 15 == 1 { self.lying = self.tiles.values().map(|t| t.l.len()).sum(); }
        let d = (eye.0 - self.seen.0).hypot(eye.2 - self.seen.2).hypot(eye.1 - self.seen.1); if self.again || d > 0.3 || look.dot(self.look) < 0.9995 { self.again = false; self.seen = eye; self.look = look; self.pack(e, vp, fpx); self.repacked = true; } self.pack_air(e, vp, fpx); self.pack_sheet(e, vp); }
    /// leaves lying near a vehicle, or in a wind strong enough, stir and go up
    fn blow(&mut self, dt: f32, e: V3, w: &[f32; 3], cars: &[f32]) {
        let (ox, oz) = (self.org.0 as f32, self.org.1 as f32); let strong = w[0].hypot(w[1]) * (1.0 + w[2]) > 5.0; let mut close = std::mem::take(&mut self.close); close.clear(); for c in cars.chunks_exact(CAR) { if c[7] > 2.0 && (c[0] - ox - e.x).hypot(c[2] - oz - e.z) < 45.0 { close.extend_from_slice(c); } } if !strong && close.is_empty() { self.close = close; return; }
        let turn = (self.time * 60.0) as i32 & 3; let mut r = Rng(self.r.u() | 1); let mut up = std::mem::take(&mut self.up); up.clear(); let room = self.aircap.saturating_sub(self.fly.len()); let mut stir = false;
        let mut keys = std::mem::take(&mut self.keys); keys.clear(); if strong { let c = (key(e.x as f64 + self.org.0, T), key(e.z as f64 + self.org.1, T)); for b in -8..=8 { for a in -8..=8 { if (a + b) & 3 == turn { keys.push((c.0 + a, c.1 + b)); } } } }
        for c in close.chunks_exact(CAR) { let n = ((c[5] + c[7] * 0.35 + 2.0) / T) as i32 + 1; let k = (key(c[0] as f64, T), key(c[2] as f64, T)); for b in -n..=n { for a in -n..=n { if (a + b) & 3 == turn { keys.push((k.0 + a, k.1 + b)); } } } } keys.sort_unstable(); keys.dedup();
        for &k in &keys { let (tx, tz) = ((k.0 as f64 * T as f64 - self.org.0) as f32, (k.1 as f64 * T as f64 - self.org.1) as f32); let wind = self.wind(tx + 1.0, 0.0, tz + 1.0, w); let Some(t) = self.tiles.get_mut(&k) else { continue }; let mut i = 0;
            while i < t.l.len() { let l = t.l[i]; let mut f = wind; Self::wake(&close, ox, oz, l.p.x + tx, l.p.y, l.p.z + tz, &mut f); let w2 = f.0 * f.0 + f.1 * f.1 + f.2 * 0.4; let q = lift(&l, w2); let fl = ss(0.35, 1.0, q) * (0.3 + l.curl) * if l.stage == 4 { 0.1 } else { 1.0 }; if (fl - l.fl).abs() > 0.04 { t.l[i].fl = mix(l.fl, fl, 0.4); stir = true; }
                // (the wind alone never strips a tile bare: what it takes, it brings)
                if q > 1.0 && up.len() < room && r.f() < dt * 4.0 * 22.0 * (q - 0.9).min(1.0) && (!close.is_empty() || t.l.len() as u32 * 10 > t.want * 6) { let mut l = t.l.swap_remove(i); l.p = l.p + v3(tx, 0.0, tz); let gy = l.p.y - 0.005; kick(&mut l, &mut r, f.2.min(w2)); l.v.x += f.0 * 0.3; l.v.z += f.1 * 0.3; l.st = St::Air; l.t = 0.0; l.fl = 0.0; l.ao = 1.0; up.push(Fly { l, gy, land: 0.0, n: 0 }); stir = true; continue; }
                i += 1; } }
        self.fly.append(&mut up); self.again |= stir; self.close = close; self.up = up; self.keys = keys; }
    /// leaves let go of by the crowns, and every leaf in the air
    fn fall(&mut self, dt: f32, e: V3, w: &[f32; 3], cars: &[f32]) {
        let tot = self.cum.last().copied().unwrap_or(0.0); self.owed = (self.owed + dt * tot * (0.4 + 0.12 * w[0].hypot(w[1]) * (1.0 + w[2] * self.r.s()))).min(30.0);
        while self.owed >= 1.0 { self.owed -= 1.0; if self.fly.len() >= self.aircap { self.owed = 0.0; break; } let q = self.r.f() * tot; let k = self.cum.partition_point(|&c| c <= q).min(self.near.len() - 1); let n = self.near[k]; let b = n.b; let mut m = [0.0; NS]; m[b.sp as usize] = 1.0;
            let mut l = make(&mut self.r, &m, b.green, b.dry * 0.5, self.wet, 1.0, None); let (a, d) = (self.r.f() * 6.2832, self.r.f().sqrt() * b.r * 0.92); l.p = v3(n.x + a.cos() * d, b.foot + self.r.r(b.base, mix(b.base, b.top, 0.6)), n.z + a.sin() * d);
            l.q = Q::face(v3(self.r.s(), self.r.s(), self.r.s()).norm(), self.r.f() * 6.28); l.w = v3(self.r.s(), self.r.s(), self.r.s()) * 5.0; self.fly.push(Fly { l, gy: b.foot, land: 0.0, n: 0 }); }
        let (ox, oz) = (self.org.0 as f32, self.org.1 as f32); let mut ov = std::mem::take(&mut self.ov); let mut i = 0;
        while i < self.fly.len() { let mut f = std::mem::replace(&mut self.fly[i], Fly { l: NONE, gy: 0.0, land: 0.0, n: 0 }); let d = (f.l.p - e).len(); let mut gone = d > 95.0;
            if f.land > 0.0 { f.land += dt; gone |= f.land > 4.0; } else if !gone {
                let h = f.l.p.y - f.gy; let mut a = self.wind(f.l.p.x, h, f.l.p.z, w); Self::wake(cars, ox, oz, f.l.p.x, f.l.p.y, f.l.p.z, &mut a); f.l.t += dt;
                // the plate's own flight close by; further off, where the two cannot be told apart, the cheap one
                if d < 30.0 { for _ in 0..2 { let y = f.l.p.y; f.l.p.y = h; drive(&mut f.l, self.time, dt * 0.5, a.0, a.1, a.2); f.l.p.y = y; f.l.p = f.l.p + f.l.v * (dt * 0.5); } } else { f.l.v.x = mix(f.l.v.x, a.0, dt); f.l.v.z = mix(f.l.v.z, a.1, dt); puff(&mut f.l, self.time, dt); }
                f.n = f.n.wrapping_add(1); let p = f.l.p; let heap = if h < 0.6 || f.n & 15 == 1 { if self.have(p.x, p.z, p.x, p.z) { self.over(p.x, p.z, p.x, p.z, &mut ov); let s = self.lies(p.x, p.z); f.gy = self.ground(&ov, p.x, p.z) + s.1; s.0 } else { 0.0 } } else { 0.0 };
                let n = f.l.q.rot(v3(0.0, 1.0, 0.0)); let tilt = (1.0 - n.y * n.y).max(0.0).sqrt(); let half = 0.004 + 0.3 * mix(f.l.wid, f.l.len, 0.5) * tilt;
                if f.l.p.y - half < f.gy { let (u, v, k) = (a.0 * 0.5, a.1 * 0.5, a.2); let hs = scrape(&mut f.l, f.gy, half, n, self.wet, dt); if d > 30.0 || stays(&f.l, hs, tilt, u, v, k) || f.l.t > 40.0 { Self::settle(&mut self.r, &mut f.l, 0.0, 0.0, heap, self.wet); f.l.p.y = f.gy + 0.006 + self.r.f() * 0.016 * heap; f.l.v = v3(0.0, 0.0, 0.0);
                    // it joins those lying there while there is room; where there is not, it stays a moment and goes
                    let (wx, wz) = (f.l.p.x as f64 + self.org.0, f.l.p.z as f64 + self.org.1); let k = (key(wx, T), key(wz, T)); match self.tiles.get_mut(&k) { Some(t) if (t.l.len() as u32) < t.want * 5 / 4 + 6 => { let mut l = f.l; l.p = v3((wx - k.0 as f64 * T as f64) as f32, l.p.y, (wz - k.1 as f64 * T as f64) as f32); t.lo = t.lo.min(l.p.y); t.hi = t.hi.max(l.p.y); t.l.push(l); self.again = true; gone = true; } _ => f.land = 1e-3 } } } }
            if gone { self.fly.swap_remove(i); } else { self.fly[i] = f; i += 1; } } self.ov = ov; }
    fn put(out: &mut Vec<u32>, l: &Leaf, p: V3, z: f32, wet: f32, air: bool, slot: u8) { let q = l.q; let dim = |v: f32| (clamp(v * z * 2.0, 0.0, 1.0) * 65535.0) as u32;
        out.extend_from_slice(&[p.x.to_bits(), p.y.to_bits(), p.z.to_bits(), sn(q.0) | sn(q.1) << 16, sn(q.2) | sn(q.3) << 16, dim(l.len) | dim(l.wid) << 16, (slot as u32 * 10 + l.var as u32 * 5 + l.stage as u32) | unit(l.curl) << 8 | ((l.seed * 65535.0) as u32) << 16, unit(l.ao) | unit(if l.stage == 4 { 1.0 } else { wet }) << 8 | unit(l.fl) << 16 | (air as u32) << 24]); }
    fn pack(&mut self, e: V3, vp: &[f32; 16], fpx: f32) {
        let reach = self.reach * self.fit; for v in self.rest.iter_mut() { v.clear(); } self.sort.clear(); let mut n = 0;
        for (k, t) in &self.tiles { if t.l.is_empty() { continue; } let (x, z) = ((k.0 as f64 * T as f64 - self.org.0) as f32, (k.1 as f64 * T as f64 - self.org.1) as f32); let d = (e.x - clamp(e.x, x, x + T)).hypot(e.z - clamp(e.z, z, z + T)).hypot(e.y - clamp(e.y, t.lo, t.hi)); if d > reach || !lod::in_view(vp, v3(x - 0.2, t.lo - 0.1, z - 0.2) - e, v3(x + T + 0.2, t.hi + 0.2, z + T + 0.2) - e) { continue; } self.sort.push((d, k.0, k.1)); }
        self.sort.sort_by(|a, b| a.0.total_cmp(&b.0).then((a.1, a.2).cmp(&(b.1, b.2))));
        for &(_, i, j) in &self.sort { let t = &self.tiles[&(i, j)]; let c = v3((i as f64 * T as f64 - self.org.0) as f32, 0.0, (j as f64 * T as f64 - self.org.1) as f32); for l in &t.l { let p = l.p + c; let Some((r, z)) = lod::rung(l, false, 1.0, (p - e).len().max(0.05), reach, fpx, false) else { continue }; n += 1; if n <= self.cap { Self::put(&mut self.rest[r], l, p, z, self.wet, false, self.slot[l.sp as usize]); } } }
        let f = lod::refit_reach(self.fit, n as f32 / self.cap.max(1) as f32); self.again |= (f - self.fit).abs() > 1e-4; self.fit = f; }
    fn pack_air(&mut self, e: V3, vp: &[f32; 16], fpx: f32) { for v in self.air.iter_mut() { v.clear(); } for f in &self.fly { let l = &f.l; let a = v3(0.3, 0.3, 0.3); if !lod::in_view(vp, l.p - a - e, l.p + a - e) { continue; } let sh = if f.land > 0.0 { 1.0 - ss(2.5, 4.0, f.land) } else { ss(0.0, 0.15, l.t) }; if let Some((r, z)) = lod::rung(l, true, sh, (l.p - e).len().max(0.05), self.reach, fpx, false) { Self::put(&mut self.air[r], l, l.p, z, self.wet, f.land <= 0.0, self.slot[l.sp as usize]); } } }
    /// the sheet's tiles to draw: fine near, wide past it, none where single leaves carry it all
    fn pack_sheet(&mut self, e: V3, vp: &[f32; 16]) { for v in self.sheet.iter_mut() { v.clear(); } let from = self.reach * self.fit * 0.4;
        for (k, m) in &self.mats { if !m.any || !(m.heap || self.loose) { continue; } let s = if k.2 == 0 { FINE } else { WIDE }; let (x, z) = ((k.0 as f64 * s as f64 - self.org.0) as f32, (k.1 as f64 * s as f64 - self.org.1) as f32); let near = |x: f32, z: f32, s: f32| (e.x - clamp(e.x, x, x + s)).hypot(e.z - clamp(e.z, z, z + s));
            // (a wide tile is drawn as its sixteen fine ones where it is near: by the wide tile's own distance, so no place is drawn twice)
            let (wx, wz) = (((k.0 as f64 * s as f64 / WIDE as f64).floor() * WIDE as f64 - self.org.0) as f32, ((k.1 as f64 * s as f64 / WIDE as f64).floor() * WIDE as f64 - self.org.1) as f32); let d = near(wx, wz, WIDE); if (d < NEAR * 0.5) != (k.2 == 0) { continue; }
            let d = near(x, z, s).hypot(e.y - clamp(e.y, m.lo, m.hi)); if d > self.far || !lod::in_view(vp, v3(x, m.lo - 0.1, z) - e, v3(x + s, m.hi + 0.1, z + s) - e) { continue; } let fx = (e.x - x).abs().max((e.x - x - s).abs()); let fz = (e.z - z).abs().max((e.z - z - s).abs()); if !m.heap && fx.hypot(fz).hypot(e.y - m.lo) < from { continue; }
            self.sheet[if k.2 == 0 && m.heap { 0 } else if d < 45.0 { 1 } else { 2 }].extend_from_slice(&[x, z, s, m.slot as f32, self.slot[m.sp as usize] as f32, m.tint[0], m.tint[1], m.tint[2]]); } }
    /// the litter's colour (painted at green .08, dry .5) to what a bed's green and dry make of it
    fn tint(&self, sp: usize, green: f32, dry: f32) -> [f32; 3] { let m = &self.mean[sp]; let mix = |g: f32, d: f32, c: usize| { let (a, b) = (0.5 * (1.0 - d), 1.0 - 0.75 * d * d); g * m[0][c] + (1.0 - g) * (a * m[1][c] + (b - a).max(0.0) * m[2][c] + 0.75 * d * d * m[3][c]) }; let mut o = [1.0; 3]; for c in 0..3 { let was = mix(0.08, 0.5, c); if was > 1e-4 { o[c] = clamp(mix(green, dry, c) / was, 0.3, 3.0); } } o }
    /// the leaf's colours are painted: the sheets laid before it take theirs
    pub fn painted(&mut self, sp: usize, mean: [[f32; 3]; STAGES]) { self.mean[sp] = mean; let f = &mut self.freed; self.mats.retain(|_, m| { let h = m.sp as usize == sp && m.any; if h { f.push(m.slot); } !h }); self.dirty = true; }
    pub fn range(&self) -> f32 { self.reach * self.fit }
    pub fn counts(&self) -> [usize; 6] { [self.near.len(), self.tiles.len(), self.mats.len(), self.fly.len(), self.todo.len(), self.lying] }
    /// the reply's lists one after another into `out`, at most `room` words: first eleven counts (lying leaves by level, only
    /// when new; in the air; the sheets'; corners asked for; slots of heights), then the lists, then each slot of heights
    /// sent as its number and its 17 x 17 x 4 floats (leafWire.ts OUT, F_HEAD)
    pub fn reply(&mut self, room: usize) {
        for &k in &self.wrote { let k = k as usize; if k < self.owing.len() && !self.owing[k] { self.owing[k] = true; self.queue.push_back(k as u32); } }
        let o = &mut self.out; o.clear(); o.resize(11, 0); let room = room + 11;
        let put = |o: &mut Vec<u32>, w: usize, v: &[u32]| { if o.len() + v.len() > room { o[w] = 0; } else { o[w] = v.len() as u32; o.extend_from_slice(v); } };
        for r in 0..3 { if self.repacked { put(o, r, &self.rest[r]); } }
        for r in 0..3 { put(o, 3 + r, &self.air[r]); }
        for r in 0..3 { let v = &self.sheet[r]; if o.len() + v.len() > room { o[6 + r] = 0; } else { o[6 + r] = v.len() as u32; o.extend(v.iter().map(|x| x.to_bits())); } }
        { let v = &self.ask; if o.len() + v.len() > room { o[9] = 0; } else { o[9] = v.len() as u32; o.extend(v.iter().map(|&x| x as u32)); } }
        let per = 1 + MAT * MAT * 4; let k = self.queue.len().min(HEIGHTS_MAX).min(room.saturating_sub(o.len()) / per); o[10] = k as u32; let row = SLOTW * MAT * 4;
        for _ in 0..k { let slot = self.queue.pop_front().unwrap() as usize; self.owing[slot] = false; o.push(slot as u32); let at = slot / SLOTW * MAT * row + slot % SLOTW * MAT * 4;
            for j in 0..MAT { o.extend(self.tex[at + j * row..at + j * row + MAT * 4].iter().map(|x| x.to_bits())); } } }
    /// the game's own vehicles (n of CAR floats in `v`): each one's speed from its last place, by its turn in the list
    pub fn game_cars(&mut self, v: &mut [f32], now: f64) { let s = ((now - self.gat) / 1000.0).max(0.004);
        // (in doubles, as the page worked it out before: leaves.ts cars)
        for (i, c) in v.chunks_exact_mut(CAR).enumerate().take(16) { let sp = (c[0] as f64 - self.gwas[i * 2] as f64).hypot(c[2] as f64 - self.gwas[i * 2 + 1] as f64) / s; c[7] = if sp < 90.0 { sp as f32 } else { 0.0 }; self.gwas[i * 2] = c[0]; self.gwas[i * 2 + 1] = c[2]; }
        self.gat = now; }
}
// ------------------------------------------------------------------------------------------------ the module's exports
struct App { g: Game, at: Option<paint::Atlas>, lit: Vec<u8>, mip: Vec<u8>, f: Vec<f32>, i: Vec<u32>, snap: Vec<f32>, half: Vec<f32>, info: [f64; 12] }
static mut APP: Option<App> = None;
#[allow(static_mut_refs)] fn app() -> &'static mut App { unsafe { APP.get_or_insert_with(|| App { g: Game::new(), at: None, lit: vec![], mip: vec![], f: vec![], i: vec![], snap: vec![], half: vec![], info: [0.0; 12] }) } }
/// room for n floats (or whole numbers) to be handed in
#[no_mangle] pub extern "C" fn floats(n: usize) -> usize { let a = app(); if a.f.len() < n { a.f.resize(n, 0.0); } a.f.as_mut_ptr() as usize }
#[no_mangle] pub extern "C" fn ints(n: usize) -> usize { let a = app(); if a.i.len() < n { a.i.resize(n, 0); } a.i.as_mut_ptr() as usize }
#[no_mangle] pub extern "C" fn start(cap: usize, reach: f32, air: usize, far: f32, slots: usize, x0: f64, z0: f64, loose: u32) { let g = &mut app().g; g.init(cap, reach, air, far, slots, x0, z0); g.loose = loose != 0; }
#[no_mangle] pub extern "C" fn beds(k: i32, n: usize, cx: f64, cz: f64) { let a = app(); a.g.beds(k, &a.f[..n * BED], cx, cz) }
/// a mesh: its turn's nine numbers then its positions in floats(), its triangles in ints()
#[no_mangle] pub extern "C" fn mesh(id: u32, np: usize, ni: usize, ox: f64, oy: f32, oz: f64) { let a = app(); a.g.mesh(id, &a.f[9..9 + np], &a.i[..ni], &a.f[..9], (ox, oz), oy) }
#[no_mangle] pub extern "C" fn unmesh(id: u32) { app().g.unmesh(id) }
#[no_mangle] pub extern "C" fn corners(n: usize) { let a = app(); a.g.corners(&a.f[..n * 3]) }
#[no_mangle] pub extern "C" fn ground_changed(x0: f64, z0: f64, x1: f64, z1: f64) { app().g.ground_changed(x0, z0, x1, z1) }
#[no_mangle] pub extern "C" fn wet(w: f32) { app().g.wet = w }
/// the street's vehicles as step takes them, written after the first 22 floats(): from the snapshot's run of them (n of
/// 12 floats in snap(): x, y, z, yaw last and this; -, model code) about (ox, oz), `a` between the two, `s` the seconds between;
/// half lengths and widths a model in halves(). Only those near the eye (64 at most). Returns how many
#[no_mangle] pub extern "C" fn street(n: usize, a: f32, s: f32, ox: f32, oz: f32, ex: f32, ez: f32) -> usize { let ap = app(); let (f, v, h) = (&mut ap.f, &ap.snap, &ap.half); if f.len() < 22 + 80 * CAR { f.resize(22 + 80 * CAR, 0.0); } let mut k = 0;
    for q in v[..n * 12].chunks_exact(12) { let (x, z) = (q[0] + (q[4] - q[0]) * a + ox, q[2] + (q[6] - q[2]) * a + oz); if (x - ex).hypot(z - ez) > 60.0 { continue; } let m = ((q[9] / 8.0).floor() as i32).rem_euclid(64) as usize; let yaw = q[3] + (q[7] - q[3]) * a; let sp = (q[4] - q[0]).hypot(q[6] - q[2]) / s.max(0.02); if sp < 1.0 { continue; }
        let o = 22 + k * CAR; let (l, w) = (h.get(m).copied().unwrap_or(2.2), h.get(64 + m).copied().unwrap_or(0.9)); f[o..o + CAR].copy_from_slice(&[x, q[1] + (q[5] - q[1]) * a, z, yaw.sin(), yaw.cos(), l, w, sp]); k += 1; if k == 64 { break; } } k }
/// room for the snapshot's run of n vehicles; for the 128 half lengths then widths
#[no_mangle] pub extern "C" fn snap(n: usize) -> usize { let a = app(); if a.snap.len() < n * 12 { a.snap.resize(n * 12, 0.0); } a.snap.as_mut_ptr() as usize }
#[no_mangle] pub extern "C" fn halves() -> usize { let a = app(); a.half.resize(128, 1.0); a.half.as_mut_ptr() as usize }
/// floats(): the view-projection about the eye (16), where it looks (3), the wind's x, z and gust (3), then the vehicles
#[no_mangle] pub extern "C" fn step(dt: f32, x: f64, y: f64, z: f64, fpx: f32, cars: usize) { let a = app(); let mut vp = [0.0; 16]; vp.copy_from_slice(&a.f[..16]); let look = v3(a.f[16], a.f[17], a.f[18]); let w = [a.f[19], a.f[20], a.f[21]]; a.g.step(dt, (x, y, z), &vp, fpx, look, w, &a.f[22..22 + cars * CAR]) }
/// the reply put together in Rust (Game::reply), `room` words at most; its address, and its length in reply_len()
#[no_mangle] pub extern "C" fn reply(room: usize) -> usize { let g = &mut app().g; g.reply(room); g.out.as_ptr() as usize }
#[no_mangle] pub extern "C" fn reply_len() -> usize { app().g.out.len() }
/// the game's own n vehicles, at floats() from `at`: their speeds filled in (`now` the page's clock, ms)
#[no_mangle] pub extern "C" fn game_cars(at: usize, n: usize, now: f64) { let a = app(); let v = &mut a.f[at..at + n * CAR]; a.g.game_cars(v, now) }
#[no_mangle] pub extern "C" fn list(which: usize, r: usize) -> usize { let g = &app().g; match which { 0 => g.rest[r].as_ptr() as usize, 1 => g.air[r].as_ptr() as usize, 2 => g.sheet[r].as_ptr() as usize, 3 => g.wrote.as_ptr() as usize, 4 => g.ask.as_ptr() as usize, _ => g.tex.as_ptr() as usize } }
#[no_mangle] pub extern "C" fn len(which: usize, r: usize) -> usize { let g = &app().g; match which { 0 => g.rest[r].len(), 1 => g.air[r].len(), 2 => g.sheet[r].len(), 3 => g.wrote.len(), 4 => g.ask.len(), _ => g.tex.len() } }
/// org x, z; the reach now; 1 when the lying leaves' lists are new; leaves wanted so far; then counts()
#[no_mangle] pub extern "C" fn info() -> usize { let a = app(); let c = a.g.counts(); a.info = [a.g.org.0, a.g.org.1, a.g.range() as f64, a.g.repacked as u8 as f64, a.g.nsp as f64, c[0] as f64, c[1] as f64, c[2] as f64, c[3] as f64, c[4] as f64, c[5] as f64, 0.0]; a.info.as_ptr() as usize }
/// where a chunk's leaves lie: west, north, east, south (world); all zero for none
#[no_mangle] pub extern "C" fn bounds(k: i32) -> usize { let a = app(); let v = a.g.chunks.get(&k).map_or([0.0; 4], |c| { let r = c.r as f64 + 1.0; [c.lo.0 - r, c.lo.1 - r, c.hi.0 + r, c.hi.1 + r] }); a.info[..4].copy_from_slice(&v); a.info.as_ptr() as usize }
/// the leaf in place k of the textures
#[no_mangle] pub extern "C" fn leaf_in(k: usize) -> usize { app().g.slot.iter().position(|&s| s as usize == k).unwrap_or(0) }
/// a leaf's pictures (ten layers) and its litter (three) painted; then their addresses
#[no_mangle] pub extern "C" fn paint(sp: usize) { let a = app(); let at = a.at.get_or_insert_with(paint::Atlas::new); at.paint(sp, 0); at.paint(sp, 1); a.lit.resize(paint::LT * paint::LT * 12, 0); let mut m = [0.0; NS]; m[sp] = 1.0; paint::litter(at, &m, 0.08, 0.5, &mut a.lit, 77);
    let mut mean = [[0.0f32; 3]; STAGES]; for (st, q) in mean.iter_mut().enumerate() { let o = paint::Atlas::layer(sp, 0, st) * paint::TW * paint::TH * 4; let mut w = 0.0; for p in at.col[o..o + paint::TW * paint::TH * 4].chunks_exact(4).step_by(7) { if p[3] < 128 { continue; } w += 1.0; for c in 0..3 { q[c] += (p[c] as f32 / 255.0).powf(2.2); } } for c in q.iter_mut() { *c /= f32::max(w, 1.0); } } a.g.painted(sp, mean) }
#[no_mangle] pub extern "C" fn picture(sp: usize, which: usize) -> usize { let a = app(); let Some(at) = &a.at else { return 0 }; let o = paint::Atlas::layer(sp, 0, 0) * paint::TW * paint::TH * 4; match which { 0 => at.col[o..].as_ptr() as usize, 1 => at.nrm[o..].as_ptr() as usize, _ => a.lit.as_ptr() as usize } }
/// a leaf's smaller levels: of its pictures' colour (0), relief (1) or its litter (2); their address, and how many bytes
#[no_mangle] pub extern "C" fn levels(sp: usize, which: usize) -> usize { let a = app(); let Some(at) = &a.at else { return 0 }; let o = paint::Atlas::layer(sp, 0, 0) * paint::TW * paint::TH * 4; match which { 0 => paint::mips_into(&at.col[o..], paint::TW, paint::TH, 10, true, &mut a.mip), 1 => paint::mips_into(&at.nrm[o..], paint::TW, paint::TH, 10, false, &mut a.mip), _ => paint::mips_into(&a.lit, paint::LT, paint::LT, 3, true, &mut a.mip) }; a.mip.as_ptr() as usize }
#[no_mangle] pub extern "C" fn levels_len() -> usize { app().mip.len() }
/// the painter's memory given back, once every leaf wanted is painted
#[no_mangle] pub extern "C" fn painted() { let a = app(); a.at = None; a.lit = vec![]; a.mip = vec![]; }
