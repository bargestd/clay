//! Bounced light in a room (docs/research/room-light; Kobina, 27 Dec 2026). A room's lamps are traced once, in a worker, and what
//! comes back off its walls is kept at points about half a metre apart, each lamp apart from the others, for one lumen of white light.
//! What a frame shows is those kept answers added up by how each lamp burns now: a lamp switched, dimmed, coloured or flickering costs a
//! sum, never a trace. The light that comes straight from a lamp is not in here: the light system draws it live (accra-lights).
//!
//! At a point, light is kept as its mean and the way it leans (four numbers a colour): a surface facing n gets `a + b.n`. Beside it, how much of the
//! sky a surface there sees, the same way, which is what is left of the open air's light indoors.
use wasm_bindgen::prelude::*;
pub mod bvh;
#[cfg(not(target_arch = "wasm32"))]
pub mod volume;
/// (the light system's own sums, compiled from its file: the two can never differ)
#[path = "../../accra-lights/src/placed.rs"]
#[allow(dead_code)]
mod placed;
pub(crate) const REC: usize = 20;
pub(crate) const F_NIGHT: u32 = 1;
pub(crate) const F_NO_GLOW: u32 = 16;
use bvh::{cross, dot, mad, sub, Scene, V};
use placed::{DEF, EXT};
use std::f32::consts::PI;

/// numbers a light at a point (three colours, a mean and a lean), and the sky's
const L: usize = 12;
const SKY: usize = 4;


struct Rng(u32);
impl Rng { #[inline] fn f(&mut self) -> f32 { let mut x = self.0; x ^= x << 13; x ^= x >> 17; x ^= x << 5; self.0 = x; (x >> 8) as f32 / 16_777_216.0 } }

#[wasm_bindgen]
pub struct Tracer { scene: Scene, pos: Vec<f32>, rgb: Vec<f32>, when: Vec<u8> }
#[wasm_bindgen]
impl Tracer {
    #[wasm_bindgen(constructor)]
    pub fn new(pos: &[f32], rgb: &[f32], when: &[u8]) -> Tracer { Tracer { scene: Scene::new(pos, rgb, when), pos: Vec::new(), rgb: Vec::new(), when: Vec::new() } }
    /// a model's triangles where it stands (`mat` three's, sixteen; no `index`: every three corners), of one colour; `when` 0 always there, 1 with the
    /// doors open, 2 with them shut. Then `ready`
    pub fn add(&mut self, pos: &[f32], index: &[u32], mat: &[f32], rgb: &[f32], when: u8) {
        let n = if index.is_empty() { pos.len() / 3 } else { index.len() };
        let turned = dot(cross([mat[0], mat[1], mat[2]], [mat[4], mat[5], mat[6]]), [mat[8], mat[9], mat[10]]) < 0.0;
        for t in 0..n / 3 {
            for k in if turned { [0, 2, 1] } else { [0, 1, 2] } {
                let i = if index.is_empty() { t * 3 + k } else { index[t * 3 + k] as usize } * 3;
                for c in 0..3 { self.pos.push(mat[c] * pos[i] + mat[4 + c] * pos[i + 1] + mat[8 + c] * pos[i + 2] + mat[12 + c]); }
            }
            self.rgb.extend_from_slice(&rgb[..3]);
            self.when.push(when);
        }
    }
    /// the tree over what was added; how many triangles
    pub fn ready(&mut self) -> usize { self.scene = Scene::new(&self.pos, &self.rgb, &self.when); let n = self.when.len(); self.pos = Vec::new(); self.rgb = Vec::new(); self.when = Vec::new(); n }
    /// Six numbers, a room's least and most corner, found from a place in it: out from it each way to what is met (the middle of many looks, so a
    /// table or a doorway does not stand for the wall). `far`: as far as it looks
    pub fn propose(&self, x: f32, y: f32, z: f32, far: f32) -> Vec<f32> {
        let mut out = [0.0f32; 6];
        for k in 0..6 {
            let ax = k % 3;
            let mut got: Vec<f32> = Vec::with_capacity(81);
            for i in 0..81 {
                let mut d = [0.0; 3];
                d[ax] = if k < 3 { -1.0 } else { 1.0 };
                let (u, v) = ((i % 9) as f32 / 4.0 - 1.0, (i / 9) as f32 / 4.0 - 1.0);
                d[(ax + 1) % 3] = u * 0.7; d[(ax + 2) % 3] = v * 0.7;
                let l = dot(d, d).sqrt();
                let d = [d[0] / l, d[1] / l, d[2] / l];
                got.push(self.scene.hit([x, y, z], d, far, 1, false).map_or(far, |h| h.t * d[ax].abs()));
            }
            got.sort_by(f32::total_cmp);
            // (furniture stands nearer than the wall: well past the middle, short of what a doorway lets through)
            let t = got[got.len() * 3 / 5];
            out[k] = [x, y, z][ax] + if k < 3 { -t } else { t };
        }
        out.to_vec()
    }
}

enum First { Sky, Back, Wall }
/// one path from a place, the light it finds on the way added to `got` by lamp: what its first ray met
#[allow(clippy::too_many_arguments)]
#[inline]
fn walk(s: &Scene, recs: &[f32], exts: &[f32], bounces: usize, from: V, first: V, gone: u8, r: &mut Rng, got: &mut [[f32; 3]]) -> First {
    let (mut o, mut d, mut through) = (from, first, [1.0f32; 3]);
    for k in 0..bounces {
        let Some(h) = s.hit(o, d, 200.0, gone, false) else { return if k == 0 { First::Sky } else { First::Wall } };
        let (n, rgb, _) = s.face[h.tri as usize];
        if dot(n, d) > 0.0 { return if k == 0 { First::Back } else { First::Wall }; }
        let x = mad(mad(o, d, h.t), n, 1e-3);
        for c in 0..3 { through[c] *= rgb[c]; }
        for (l, got) in got.iter_mut().enumerate() {
            let (rec, e) = (&recs[l * REC..(l + 1) * REC], &exts[l * EXT..(l + 1) * EXT]);
            let lux = placed::lux(rec, e, x, n);
            if lux <= 0.0 { continue; }
            // (one place on it, for whether anything stands between)
            let mut to = [rec[0], rec[1], rec[2]];
            if e[0] > 0.0 {
                let ax = [e[1], e[2], e[3]];
                let (mut u, mut w) = (r.f() * 2.0 - 1.0, r.f() * 2.0 - 1.0);
                if e[0] == 3.0 { let (sn, cs) = (PI * u).sin_cos(); let q = w.abs().sqrt(); u = cs * q; w = sn * q; }
                to = mad(to, ax, u * e[4]);
                if e[0] > 1.0 { to = mad(to, cross(ax, [rec[4], rec[5], rec[6]]), w * e[5]); }
            }
            let v = sub(to, x);
            let far = dot(v, v).sqrt();
            if far > 0.02 && s.hit(x, [v[0] / far, v[1] / far, v[2] / far], far - 0.012, gone, true).is_some() { continue; }
            for c in 0..3 { got[c] += through[c] * lux * (1.0 / PI); }
        }
        // on, off the surface: more often straight off it; a path that carries little is dropped, the ones kept made up for it
        if k > 2 { let keep = through[0].max(through[1]).max(through[2]).min(0.95); if r.f() >= keep { break; } for c in &mut through { *c /= keep; } }
        d = off(n, r);
        o = x;
    }
    First::Wall
}
/// a way off a matt surface
fn off(n: V, r: &mut Rng) -> V {
    let (u, w) = (r.f(), r.f() * 2.0 * PI);
    let q = u.sqrt();
    let a = if n[1].abs() < 0.9 { [0.0, 1.0, 0.0] } else { [1.0, 0.0, 0.0] };
    let c = cross(a, n);
    let l = 1.0 / dot(c, c).sqrt();
    let t1 = [c[0] * l, c[1] * l, c[2] * l];
    let (sn, cs) = w.sin_cos();
    let up = (1.0 - u).sqrt();
    mad(mad([n[0] * up, n[1] * up, n[2] * up], t1, q * cs), cross(n, t1), q * sn)
}

#[wasm_bindgen]
pub struct Job { at: Vec<V>, recs: Vec<f32>, exts: Vec<f32>, lights: usize, sums: [Vec<f64>; 2], back: [Vec<u32>; 2], paths: [u32; 2], bounces: usize, dims: [usize; 3] }
#[wasm_bindgen]
impl Job {
    /// `room` its least corner and its most; `n` points each way, the outer ones `inset` in from the walls; `defs` the lamps to trace (placed.rs DEF)
    #[wasm_bindgen(constructor)]
    pub fn new(room: &[f32], nx: usize, ny: usize, nz: usize, inset: f32, defs: &[f32], bounces: usize) -> Job {
        let n = [nx.max(1), ny.max(1), nz.max(1)];
        let on = |k: usize, i: usize| { let (a, b) = (room[k] + inset, room[k + 3] - inset); if n[k] < 2 { (a + b) * 0.5 } else { a + (b - a) * i as f32 / (n[k] - 1) as f32 } };
        let mut at = Vec::with_capacity(n[0] * n[1] * n[2]);
        for z in 0..n[2] { for y in 0..n[1] { for x in 0..n[0] { at.push([on(0, x), on(1, y), on(2, z)]); } } }
        let lights = defs.len() / DEF;
        let (mut recs, mut exts) = (vec![0.0; lights * REC], vec![0.0; lights * EXT]);
        for i in 0..lights {
            let mut d = [0.0; DEF];
            d.copy_from_slice(&defs[i * DEF..(i + 1) * DEF]);
            // (one lumen of white, reaching as far as light does)
            d[4] = 1.0; d[6] = 1.0; d[7] = 1.0; d[8] = 1.0; d[9] = 1000.0;
            placed::records(&d, &mut recs[i * REC..(i + 1) * REC], &mut exts[i * EXT..(i + 1) * EXT]);
        }
        let m = at.len();
        let sums = || vec![0.0f64; m * (lights * L + SKY)];
        Job { at, recs, exts, lights, sums: [sums(), sums()], back: [vec![0; m], vec![0; m]], paths: [0; 2], bounces: bounces.max(1), dims: n }
    }
    pub fn points(&self) -> usize { self.at.len() }
    /// `more` paths from every point, with the doors open (0) or shut (1); how many there are now
    pub fn run(&mut self, t: &Tracer, shut: usize, more: u32) -> u32 {
        let (s, v) = (&t.scene, shut.min(1));
        let gone = if v == 1 { 1u8 } else { 2 };
        let (nl, step, from) = (self.lights, self.lights * L + SKY, self.paths[v]);
        let mut got = vec![[0.0f32; 3]; nl];
        for (pi, &p) in self.at.iter().enumerate() {
            let seed = (pi as u32 + 1).wrapping_mul(0x9E37_79B9) ^ (v as u32 * 77);
            let mut r = Rng(seed ^ from.wrapping_mul(0x85EB_CA6B) | 1);
            // (each point's own turn of one even spread of directions)
            let mut own = Rng(seed | 1); own.f(); let (r1, r2) = (own.f(), own.f());
            let sum = &mut self.sums[v][pi * step..(pi + 1) * step];
            for i in from..from + more {
                let (a, b) = ((i as f64 * 0.754_877_666_246_69).fract() as f32 + r1, (i as f64 * 0.569_840_290_998_05).fract() as f32 + r2);
                let y = 1.0 - 2.0 * a.fract();
                let (sn, cs) = (2.0 * PI * b.fract()).sin_cos();
                let q = (1.0 - y * y).max(0.0).sqrt();
                let first = [q * cs, y, q * sn];
                got.fill([0.0; 3]);
                match walk(s, &self.recs, &self.exts, self.bounces, p, first, gone, &mut r, &mut got) {
                    First::Sky => { sum[nl * L] += 1.0; for c in 0..3 { sum[nl * L + 1 + c] += first[c] as f64; } }
                    First::Back => self.back[v][pi] += 1,
                    First::Wall => {}
                }
                for l in 0..nl { for c in 0..3 { let g = got[l][c] as f64; if g > 0.0 { let q = &mut sum[l * L + c * 4..]; q[0] += g; q[1] += g * first[0] as f64; q[2] += g * first[1] as f64; q[3] += g * first[2] as f64; } } }
            }
        }
        self.paths[v] = from + more;
        self.paths[v]
    }
    /// every point's answers: for each lamp 12 numbers (red's mean and lean, green's, blue's; lux for a lumen), then the sky's four (1: all of it).
    /// Points inside something take their neighbours' answer
    pub fn out(&self, shut: usize) -> Vec<f32> {
        let v = shut.min(1);
        let (step, n) = (self.lights * L + SKY, self.paths[v].max(1) as f64);
        let mut o = vec![0.0f32; self.sums[v].len()];
        for (p, q) in self.sums[v].chunks_exact(step).zip(o.chunks_exact_mut(step)) {
            for g in 0..self.lights * 3 { q[g * 4] = (p[g * 4] * std::f64::consts::PI / n) as f32; for c in 1..4 { q[g * 4 + c] = (p[g * 4 + c] * 2.0 * std::f64::consts::PI / n) as f32; } }
            let g = self.lights * L;
            q[g] = (p[g] / n) as f32; for c in 1..4 { q[g + c] = (p[g + c] * 2.0 / n) as f32; }
        }
        let [nx, ny, nz] = self.dims;
        let mut good: Vec<bool> = self.back[v].iter().map(|&b| (b as f64) < n * 0.2).collect();
        while good.iter().any(|g| *g) && good.iter().any(|g| !*g) {
            let was = good.clone();
            for z in 0..nz { for y in 0..ny { for x in 0..nx {
                let i = x + nx * (y + ny * z);
                if was[i] { continue; }
                let (mut sum, mut k) = (vec![0.0f32; step], 0.0);
                for dz in z.saturating_sub(1)..=(z + 1).min(nz - 1) { for dy in y.saturating_sub(1)..=(y + 1).min(ny - 1) { for dx in x.saturating_sub(1)..=(x + 1).min(nx - 1) {
                    let j = dx + nx * (dy + ny * dz);
                    if was[j] { k += 1.0; for (a, b) in sum.iter_mut().zip(&o[j * step..(j + 1) * step]) { *a += b; } }
                } } }
                if k > 0.0 { for (a, b) in o[i * step..(i + 1) * step].iter_mut().zip(&sum) { *a = b / k; } good[i] = true; }
            } } }
        }
        o
    }
}

/// The page's side: the rooms' kept answers, and what they add up to now
#[wasm_bindgen]
pub struct Mixer { rooms: Vec<Room> }
#[derive(Default)]
struct Room { points: usize, /** one colour for all of it (Medium): the mean of its points */ flat: bool, kept: Vec<(u32, [Vec<f32>; 2])>, sky: [Vec<f32>; 2], was: Vec<f32>, out: Vec<u16>, stale: bool }
#[wasm_bindgen]
impl Mixer {
    #[wasm_bindgen(constructor)]
    #[allow(clippy::new_without_default)]
    pub fn new() -> Mixer { Mixer { rooms: Vec::new() } }
    /// a room begun again, with nothing kept
    pub fn room(&mut self, id: usize, points: usize, flat: bool) {
        while self.rooms.len() <= id { self.rooms.push(Room::default()); }
        self.rooms[id] = Room { points, flat, out: vec![0; points * 16], stale: true, ..Room::default() };
    }
    /// a trace's answers (`Job.out`) for these lamps (their keys), in place of what was kept of them
    pub fn put(&mut self, id: usize, shut: usize, keys: &[f32], data: &[f32]) {
        let r = &mut self.rooms[id];
        let step = keys.len() * L + SKY;
        let one: Vec<f32>;
        let data = if r.flat {
            let n = (data.len() / step).max(1) as f32;
            let mut m = vec![0.0f32; step];
            // (the mean alone: with no place to it, a lean would be wrong half the time)
            for p in data.chunks_exact(step) { for i in (0..step).step_by(4) { m[i] += p[i] / n; } }
            one = m;
            &one[..]
        } else { data };
        if data.len() != r.points * step { return; }
        for (l, k) in keys.iter().enumerate() {
            let mine: Vec<f32> = data.chunks_exact(step).flat_map(|p| p[l * L..(l + 1) * L].iter().copied()).collect();
            let at = r.kept.iter().position(|q| q.0 == k.to_bits()).unwrap_or_else(|| { r.kept.push((k.to_bits(), [Vec::new(), Vec::new()])); r.kept.len() - 1 });
            r.kept[at].1[shut.min(1)] = mine;
        }
        r.sky[shut.min(1)] = data.chunks_exact(step).flat_map(|p| p[step - SKY..].iter().copied()).collect();
        r.stale = true;
    }
    /// only these lamps kept
    pub fn keep(&mut self, id: usize, keys: &[f32]) { let r = &mut self.rooms[id]; let n = r.kept.len(); r.kept.retain(|k| keys.iter().any(|q| q.to_bits() == k.0)); r.stale |= n != r.kept.len(); }
    /// The room as it is lit now (`defs` as the light system has them, each with how strong its bounce is after DEF - 1): whether it changed since last
    /// time by enough to see. `door` 0 open to 1 shut; `units` what a lux is in the picture. The numbers are at `ptr`: four blocks of the points
    /// (red, green, blue, the sky), four half floats a point
    #[allow(clippy::too_many_arguments)]
    pub fn mix(&mut self, id: usize, defs: &[f32], time: f32, hour: f32, night: bool, door: f32, units: f32) -> bool {
        let r = &mut self.rooms[id];
        let mut now = vec![0.0f32; r.kept.len() * 3 + 1];
        let last = r.kept.len() * 3;
        now[last] = door;
        for d in defs.chunks_exact(DEF) {
            let Some(at) = r.kept.iter().position(|k| k.0 == d[31].to_bits()) else { continue };
            let (mut rec, mut e) = ([0.0; REC], [0.0; EXT]);
            placed::records(d, &mut rec, &mut e);
            if !placed::lit(&e, rec[14] as u32, night, hour) { continue; }
            let k = d[4] * d[DEF - 1] * placed::burn(&e, time, hour) * units / placed::cd_per_lm(d[3] as u32, d[10], d[11]) / d[4].max(1e-6);
            for c in 0..3 { now[at * 3 + c] = rec[8 + c] * k; }
        }
        let far = now.len() != r.was.len() || now.iter().zip(&r.was).any(|(a, b)| (a - b).abs() > 0.004 * a.abs().max(b.abs()).max(1e-6));
        if !r.stale && !far { return false; }
        r.stale = false;
        let n = r.points;
        let ways = [1.0 - door, door];
        let mut sum = vec![0.0f32; n * 16];
        // (one of the two not traced yet: the other stands for both)
        let share = |has: [bool; 2], v: usize| if has[0] && has[1] { ways[v] } else if has[v] { 1.0 } else { 0.0 };
        for (l, (_, kept)) in r.kept.iter().enumerate() {
            let has = [!kept[0].is_empty(), !kept[1].is_empty()];
            for v in 0..2 {
                let w = share(has, v);
                if w <= 0.0 { continue; }
                for (p, q) in kept[v].chunks_exact(L).enumerate() { for c in 0..3 { let k = now[l * 3 + c] * w; let o = &mut sum[(c * n + p) * 4..(c * n + p) * 4 + 4]; for i in 0..4 { o[i] += q[c * 4 + i] * k; } } }
            }
        }
        let has = [!r.sky[0].is_empty(), !r.sky[1].is_empty()];
        for v in 0..2 { let w = share(has, v); if w > 0.0 { for (o, q) in sum[n * 12..].iter_mut().zip(&r.sky[v]) { *o += q * w; } } }
        if !has[0] && !has[1] { for p in 0..n { sum[(n * 3 + p) * 4] = 1.0; } }
        for (o, s) in r.out.iter_mut().zip(&sum) { *o = half(*s); }
        r.was = now;
        true
    }
    pub fn ptr(&self, id: usize) -> *const u16 { self.rooms[id].out.as_ptr() }
    /// what is kept (bytes)
    pub fn bytes(&self) -> usize { self.rooms.iter().map(|r| r.kept.iter().map(|k| (k.1[0].len() + k.1[1].len()) * 4).sum::<usize>() + r.out.len() * 2).sum() }
}
/// (rounded; under the least half float it is nought, over the most it is held there)
pub fn half(v: f32) -> u16 {
    let b = v.clamp(-65504.0, 65504.0).to_bits();
    let (s, a) = ((b >> 16) as u16 & 0x8000, b & 0x7FFF_FFFF);
    if a < 0x3880_0000 { s } else { s | (((a - 0x3800_0000) + 0x0FFF) >> 13) as u16 }
}


/// the light at each point facing a way, from `Job.out` (checks)
pub fn facing(o: &[f32], lights: usize, point: usize, n: V) -> [f32; 3] {
    let s = &o[point * (lights * L + SKY)..];
    let mut e = [0.0; 3];
    for l in 0..lights { for c in 0..3 { let q = &s[l * L + c * 4..]; e[c] += (q[0] + q[1] * n[0] + q[2] * n[1] + q[3] * n[2]).max(0.0); } }
    e
}

#[cfg(test)]
mod tests {
    use super::*;
    /// a closed box, its faces turned in, each side's own grey (ceiling, floor, walls)
    fn room(s: V, ceil: f32, floor: f32, wall: f32) -> (Vec<f32>, Vec<f32>, Vec<u8>) {
        let (mut p, mut c) = (vec![], vec![]);
        for ax in 0..3 { for side in 0..2 {
            let (u, v) = ((ax + 1) % 3, (ax + 2) % 3);
            let at = |a: f32, b: f32| { let mut q = [0.0; 3]; q[ax] = s[ax] * side as f32; q[u] = s[u] * a; q[v] = s[v] * b; q };
            let k = if ax == 1 { if side == 1 { ceil } else { floor } } else { wall };
            let q = [at(0.0, 0.0), at(1.0, 0.0), at(1.0, 1.0), at(0.0, 1.0)];
            for t in if side == 0 { [[0, 1, 2], [0, 2, 3]] } else { [[0, 2, 1], [0, 3, 2]] } { for i in t { p.extend(q[i]); } c.extend([k; 3]); }
        } }
        let n = p.len() / 9;
        (p, c, vec![0; n])
    }
    fn lamp(at: V, lm: f32) -> [f32; DEF] { let mut d = [0.0; DEF]; d[..3].copy_from_slice(&at); d[3] = 0.0; d[4] = lm; d[6] = -1.0; d[5] = 6500.0; d[17] = 0.01; d[31] = 5.0; d[DEF - 1] = 1.0; d }
    fn mean(o: &[f32], n: [usize; 3], ax: usize, side: usize) -> f32 {
        let (mut s, mut k) = (0.0, 0.0);
        let mut f = [0.0; 3]; f[ax] = if side == 0 { 1.0 } else { -1.0 };
        for z in 0..n[2] { for y in 0..n[1] { for x in 0..n[0] { let i = [x, y, z]; if i[ax] == if side == 0 { 0 } else { n[ax] - 1 } {
            // (a point at an edge stands for half as much wall, one in a corner for a quarter)
            let w: f32 = (0..3).filter(|&a| a != ax).map(|a| if i[a] == 0 || i[a] == n[a] - 1 { 0.5 } else { 1.0 }).product();
            s += facing(o, 1, x + n[0] * (y + n[1] * z), f)[1] * w; k += w;
        } } } }
        s / k
    }
    #[test]
    fn the_standard_cube() {
        // CIE 171 case 5.8: a 4 m cube of one grey, 10,000 lm in its middle: bounced light 104 lux at 0.5, 417 at 0.8
        for (g, want) in [(0.5, 104.17), (0.8, 416.7)] {
            let (p, c, w) = room([4.0; 3], g, g, g);
            let t = Tracer::new(&p, &c, &w);
            let mut j = Job::new(&[0.0, 0.0, 0.0, 4.0, 4.0, 4.0], 8, 8, 8, 0.02, &lamp([2.0; 3], 1.0), 48);
            j.run(&t, 0, 192);
            let o = j.out(0);
            let e: f32 = (0..6).map(|i| mean(&o, [8; 3], i % 3, i / 3)).sum::<f32>() / 6.0 * 1e4;
            // (the tracing by itself, at places all over the walls, with nothing kept at points)
            let (rec, ext) = (&j.recs, &j.exts);
            let (mut r, mut sum, m) = (Rng(77), 0.0f64, 60_000);
            for i in 0..m {
                let (ax, side) = (i % 3, (i / 3) % 2);
                let mut x = [r.f() * 4.0, r.f() * 4.0, r.f() * 4.0];
                let mut n = [0.0; 3];
                n[ax] = if side == 0 { 1.0 } else { -1.0 }; x[ax] = if side == 0 { 1e-3 } else { 4.0 - 1e-3 };
                let mut got = [[0.0f32; 3]];
                let d = off(n, &mut r);
                walk(&t.scene, rec, ext, 48, x, d, 2, &mut r, &mut got);
                sum += got[0][1] as f64;
            }
            let true_e = (sum / m as f64) as f32 * PI * 1e4;
            println!("{g}: traced {true_e}, kept at points {e}, for {want}");
            assert!((true_e / want - 1.0).abs() < 0.02, "{g}: traced {true_e}");
            assert!((e / want - 1.0).abs() < 0.05, "{g}: {e}");
        }
    }
    #[test]
    fn the_worked_room() {
        // real-rooms.md section 2: 4 x 5 x 2.8 m, 70/50/20, 800 lm hung 0.4 m under the ceiling: about 9 lux bounced
        let (p, c, w) = room([4.0, 2.8, 5.0], 0.7, 0.2, 0.5);
        let t = Tracer::new(&p, &c, &w);
        let mut j = Job::new(&[0.0, 0.0, 0.0, 4.0, 2.8, 5.0], 8, 6, 10, 0.1, &lamp([2.0, 2.4, 2.5], 1.0), 16);
        j.run(&t, 0, 256);
        let o = j.out(0);
        let e = (mean(&o, [8, 6, 10], 1, 0) + mean(&o, [8, 6, 10], 1, 1)) * 400.0;
        println!("room {e}");
        assert!((7.0..11.0).contains(&e), "{e}");
        assert!(o.chunks_exact(16).all(|q| q[12].abs() < 1e-6), "no sky is seen from a closed room");
    }
    #[test]
    fn a_lamp_dimmed_is_a_sum() {
        let (p, c, w) = room([4.0, 2.8, 5.0], 0.7, 0.2, 0.5);
        let t = Tracer::new(&p, &c, &w);
        let d = lamp([2.0, 2.4, 2.5], 800.0);
        let mut j = Job::new(&[0.0, 0.0, 0.0, 4.0, 2.8, 5.0], 3, 3, 3, 0.1, &d, 8);
        j.run(&t, 0, 64);
        let mut m = Mixer::new();
        m.room(0, 27, false); m.put(0, 0, &[5.0], &j.out(0));
        assert!(m.mix(0, &d, 0.0, 20.0, true, 0.0, 1.0) && !m.mix(0, &d, 0.0, 20.0, true, 0.0, 1.0));
        let a = m.rooms[0].out[27 * 4];
        let mut h = d; h[4] = 400.0;
        assert!(m.mix(0, &h, 0.0, 20.0, true, 0.0, 1.0));
        // (half a half float: one less in its power)
        assert!((a as i32 - m.rooms[0].out[27 * 4] as i32 - 1024).abs() <= 1);
    }
    #[test]
    fn the_room_is_found_from_inside() {
        let (p, c, w) = room([4.0, 2.8, 5.0], 0.7, 0.2, 0.5);
        let b = Tracer::new(&p, &c, &w).propose(1.5, 1.4, 2.0, 40.0);
        for (a, q) in b.iter().zip([0.0, 0.0, 0.0, 4.0, 2.8, 5.0]) { assert!((a - q).abs() < 0.02, "{b:?}"); }
    }
}
