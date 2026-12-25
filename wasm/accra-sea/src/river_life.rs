//! What is in a river besides its water (src/render/fountain/riverLife.ts, which was all of it in TypeScript until 25 Dec 2026; the same to the
//! bit, tools/sea/rivercheck.mjs): seeded by the river's id, so it looks the same every build.
//!   - rocks: before the build, along the river, some standing out of the water (the water foams and wakes round them);
//!   - after it, from the carved bed, the water's level and its flow: tape grass on the bed, reeds or papyrus along the water's edge, water lilies
//!     on slack shallow water, and fish in groups where it is deep enough (life.rs `group`, as in the sea).
//! The plants are put in cells of CELL metres, a draw a kind a cell (riverLifeDraw.ts).
use crate::js;
use crate::life::{circle, colour, group, lin_table, Kinds, Place, Rnd};
use std::collections::HashMap;
use std::f64::consts::PI;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = Math)]
    fn pow(x: f64, y: f64) -> f64;
}

/// a node's numbers: x, z, its widths to the left and right, how far along the river its bank handles stand, its depth
pub const NODE: usize = 7;
/// a river's: rocks, their size, the share out of the water; tape grass, its size; reeds, which (0 reeds, 1 papyrus, 2 both), how tall; lilies, the
/// share in flower; fish, which (-1 all three). What is hidden is 0
pub const SET: usize = 12;
/// a rock's: its river, its number there, x, z, its radius, its top over the bed
pub const ROCK: usize = 6;
/// a cell of plants (m)
const CELL: f64 = 128.0;
/// the spacing of the path's samples (m), the least gap between one bank's key and the next, and the samples in a metre
const FINE: f64 = 0.2;
const KEY_GAP: f64 = 0.1;
const EVERY: usize = 5;

/// a point of a river's path: where, the way it runs, how far along the river, how far along its segment, which that is
struct Pt { x: f64, z: f64, tx: f64, tz: f64, s: f64, u: f64, k: usize }
/// a river: its nodes, its path (src/render/fountain/vendor/river/spine.ts, the fountain's, as the build takes it), its settings and its seed
struct River { n: Vec<[f64; NODE]>, pts: Vec<Pt>, at: Vec<f64>, keys: [Vec<f64>; 2], long: f64, set: [f64; SET], id: u32 }

fn smooth(t: f64) -> f64 { let c = js::max(0.0, js::min(1.0, t)); c * c * (3.0 - 2.0 * c) }

impl River {
    fn new(n: Vec<[f64; NODE]>, set: [f64; SET], id: u32) -> River {
        let last = n.len() - 1;
        let (mut pts, mut at) = (Vec::new(), Vec::new());
        let (mut s, mut px, mut pz, mut tx, mut tz) = (0.0, n[0][0], n[0][1], 0.0, 1.0);
        for k in 0..last {
            let (p0, p1, p2, p3) = (&n[k.saturating_sub(1)], &n[k], &n[k + 1], &n[(k + 2).min(last)]);
            let m = js::max(4.0, (js::hypot(p2[0] - p1[0], p2[1] - p1[1]) / FINE).ceil()) as usize;
            for j in 0..=m {
                // (each segment's end is the next one's start; the last node is added once, after them all)
                if j == m && k + 1 < last { break; }
                let t = j as f64 / m as f64;
                let (t2, t3) = (t * t, t * t * t);
                let cr = |i: usize| { let (a, b, c, d) = (p0[i], p1[i], p2[i], p3[i]); 0.5 * (2.0 * b + (-a + c) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t2 + (-a + 3.0 * b - 3.0 * c + d) * t3) };
                let dcr = |i: usize| { let (a, b, c, d) = (p0[i], p1[i], p2[i], p3[i]); 0.5 * ((-a + c) + 2.0 * (2.0 * a - 5.0 * b + 4.0 * c - d) * t + 3.0 * (-a + 3.0 * b - 3.0 * c + d) * t2) };
                let (x, z) = if j == m { (p2[0], p2[1]) } else { (cr(0), cr(1)) };
                s += js::hypot(x - px, z - pz);
                px = x;
                pz = z;
                let (dx, dz) = (dcr(0), dcr(1));
                let l = js::hypot(dx, dz);
                // (two nodes on one spot: the way it ran before)
                if l > 1e-9 { tx = dx / l; tz = dz / l; }
                if j == 0 { at.push(s); }
                pts.push(Pt { x, z, tx, tz, s, u: t, k });
            }
        }
        at.push(s);
        let keys = [4, 5].map(|side| {
            let mut out: Vec<f64> = Vec::with_capacity(n.len());
            for (k, a) in at.iter().enumerate() {
                let o = n[k][side];
                let mut p = if o != 0.0 { js::max(0.0, js::min(s, a + o)) } else { *a };
                if k > 0 && p < out[k - 1] + KEY_GAP { p = out[k - 1] + KEY_GAP; }
                out.push(p);
            }
            out
        });
        River { n, pts, at, keys, long: s, set, id }
    }
    /// the width on one side (0 the left, 1 the right) at a point of the path: eased from one key to the next
    fn width(&self, side: usize, p: &Pt) -> f64 {
        let (keys, k, w) = (&self.keys[side], p.k, |i: usize| self.n[i][2 + side]);
        let n = keys.len();
        if k + 1 < n && keys[k] == self.at[k] && keys[k + 1] == self.at[k + 1] { return w(k) + (w(k + 1) - w(k)) * smooth(p.u); }
        if p.s <= keys[0] { return w(0); }
        if p.s >= keys[n - 1] { return w(n - 1); }
        let mut j = 0;
        while j < n - 2 && p.s >= keys[j + 1] { j += 1; }
        w(j) + (w(j + 1) - w(j)) * smooth((p.s - keys[j]) / js::max(1e-6, keys[j + 1] - keys[j]))
    }
    /// one of its path's points, by lot
    fn some(&self, rnd: &mut Rnd) -> &Pt { &self.pts[(rnd.next() * self.pts.len() as f64).floor() as usize] }
}

/// the number of things at an expected `e` (its whole part, one more at its fraction's chance)
fn count(e: f64, rnd: &mut Rnd) -> u32 { let w = e.floor(); w as u32 + (rnd.next() < e - w) as u32 }

/// the carved bed, the water's level and its flow on the build's grid (NaN off it)
struct Bed<'a> { x0: f64, z0: f64, step: f64, nx: f64, nz: f64, h: &'a [f32], water: &'a [f32], fx: &'a [f32], fz: &'a [f32] }
impl Bed<'_> {
    #[inline]
    fn at(&self, a: &[f32], x: f64, z: f64) -> f64 {
        let (i, j) = (js::round((x - self.x0) / self.step), js::round((z - self.z0) / self.step));
        if i < 0.0 || j < 0.0 || i >= self.nx || j >= self.nz { f64::NAN } else { a[j as usize * self.nx as usize + i as usize] as f64 }
    }
    fn bed(&self, x: f64, z: f64) -> f64 { self.at(self.h, x, z) }
    fn level(&self, x: f64, z: f64) -> f64 { let v = self.at(self.water, x, z); if v > -1e3 { v } else { f64::NAN } }
    fn flow(&self, x: f64, z: f64) -> f64 { let or = |v: f64| if v.is_nan() { 0.0 } else { v }; js::hypot(or(self.at(self.fx, x, z)), or(self.at(self.fz, x, z))) }
}
impl Place for Bed<'_> {
    fn height(&self, x: f64, y: f64) -> f64 { self.bed(x, -y) }
    fn water(&self, x: f64, y: f64) -> f64 { self.level(x, -y) }
    fn kind(&self) -> f64 { 1.0 }
}

/// the cells of plants as they fill, each kind's its own; at most `cap` plants in all, each drawn to `range`
struct Plants { cells: Vec<([f64; 3], Vec<f32>)>, by: HashMap<u64, usize>, n: f64, cap: f64, range: f64 }
impl Plants {
    /// a plant (src/render/seaLife/species.ts SEA_INST): place, the end of its range, its size and turn, its stretch, level 0 and its phase, its colour
    #[allow(clippy::too_many_arguments)]
    fn put(&mut self, kind: usize, x: f64, y: f64, z: f64, size: f64, stretch: f64, colour: f64, rnd: &mut Rnd) {
        if self.n >= self.cap { return; }
        let (i, j) = ((x / CELL).floor(), (z / CELL).floor());
        let key = (((i + 32768.0) * 65536.0 + j + 32768.0) * 8.0) as u64 + kind as u64;
        let k = *self.by.entry(key).or_insert_with(|| { self.cells.push(([kind as f64, (i + 0.5) * CELL, (j + 0.5) * CELL], Vec::new())); self.cells.len() - 1 });
        let turn = rnd.next() * PI * 2.0;
        let turn = (((turn / (PI * 2.0)) % 1.0 + 1.0) % 1.0) * 0.999;
        self.cells[k].1.extend([x, y, z, self.range, (size * 1000.0).floor() + turn, stretch, js::min(0.999, rnd.next()), colour].map(|v| v as f32));
        self.n += 1.0;
    }
}

/// the rivers of a build, and what is laid out in them
#[wasm_bindgen]
pub struct RiverLife { rivers: Vec<River>, heads: Vec<f64>, inst: Vec<f32>, plants: f64, groups: u32 }

#[wasm_bindgen]
impl RiverLife {
    /// `nodes`: NODE numbers each, a river's after another's; `many`: how many each river has; `sets`: SET numbers a river; `ids`: its seed
    #[wasm_bindgen(constructor)]
    pub fn new(nodes: &[f64], many: &[u32], sets: &[f64], ids: &[u32]) -> RiverLife {
        let mut at = nodes.chunks_exact(NODE);
        let rivers = many.iter().zip(sets.chunks_exact(SET)).zip(ids).map(|((n, s), id)| River::new(at.by_ref().take(*n as usize).map(|r| r.try_into().unwrap()).collect(), s.try_into().unwrap(), *id)).collect();
        RiverLife { rivers, heads: Vec::new(), inst: Vec::new(), plants: 0.0, groups: 0 }
    }
    /// the rocks, laid along each river before it is built: ROCK numbers each
    pub fn rocks(&self) -> Vec<f64> {
        let mut out = Vec::new();
        for (no, r) in self.rivers.iter().enumerate() {
            let [many, size, share, ..] = r.set;
            if !(many > 0.0) { continue; }
            let mut rnd = Rnd::new(r.id ^ 0x51ed);
            for i in 0..count(many * r.long / 100.0, &mut rnd) {
                let p = r.some(&mut rnd);
                let (wl, wr) = (r.width(0, p), r.width(1, p));
                let across = -wr * 0.85 + rnd.next() * (wl + wr) * 0.85;
                let (a, b) = (r.n[p.k][6], r.n[(p.k + 1).min(r.n.len() - 1)][6]);
                let depth = a + (b - a) * p.u;
                let rad = size * (0.5 + 0.9 * pow(rnd.next(), 1.5));
                // (its top over the bed: out of the water, or a hand to a forearm under it)
                let h = if rnd.next() < share { depth + 0.1 + rad * (0.3 + 0.5 * rnd.next()) } else { js::max(0.15, depth * (0.35 + 0.45 * rnd.next())) };
                out.extend([no as f64, i as f64, p.x + p.tz * across, p.z - p.tx * across, rad, h]);
            }
        }
        out
    }
    /// what lives in them, from the built world: `grid` where its first corner is, its step and its sides, with the bed, the water's level and its flow
    /// on it; `most`: how far plants are drawn, the most plants, the most fish; `tape`: tape grass's sizes, then its colours; `kinds`: the rivers' fish
    /// (life.rs FISH_ROW numbers each) and `who`: which of the sea's kinds each is
    #[allow(clippy::too_many_arguments)]
    pub fn lay(&mut self, grid: &[f64], h: &[f32], water: &[f32], fx: &[f32], fz: &[f32], most: &[f64], tape: &[f64], kinds: &[f64], who: &[u32]) {
        let g = Bed { x0: grid[0], z0: grid[1], step: grid[2], nx: grid[3], nz: grid[4], h, water, fx, fz };
        let (kinds, ten, lin) = (Kinds::read(&[], kinds).fish, circle(10), lin_table());
        let mut ps = Plants { cells: Vec::new(), by: HashMap::new(), n: 0.0, cap: most[1], range: most[0] };
        let mut fish: Vec<Vec<f32>> = vec![Vec::new(); kinds.len()];
        let mut swim = 0.0;
        self.groups = 0;
        for r in &self.rivers {
            let [_, _, _, weed, weed_size, reeds, reed_kind, reed_size, lilies, flowers, shoals, which] = r.set;
            let rnd = &mut Rnd::new(r.id);
            // a metre at a time along it, its cross-section
            for p in r.pts.iter().step_by(EVERY) {
                let (wl, wr) = (r.width(0, p), r.width(1, p));
                let w = wl + wr;
                let across = |u: f64| (p.x + p.tz * u, p.z - p.tx * u);
                // tape grass on the bed under the water (not where it runs fast, nor too deep to have light)
                if weed > 0.0 { for _ in 0..count(weed / 100.0 * w, rnd) {
                    let (x, z) = across(-wr + rnd.next() * w);
                    let bed = g.bed(x, z);
                    let d = g.level(x, z) - bed;
                    if !(d > 0.15 && d < 6.0) || g.flow(x, z) > 1.6 { continue; }
                    let size = js::min(d * 1.1, (tape[0] + (tape[1] - tape[0]) * pow(rnd.next(), 1.3)) * weed_size);
                    let stretch = 0.85 + 0.3 * rnd.next();
                    let hex = tape[2 + (rnd.next() * (tape.len() - 2) as f64).floor() as usize] as u32;
                    let c = colour(&lin, hex, rnd);
                    ps.put(0, x, bed - 0.04, z, size, stretch, c, rnd);
                } }
                // reeds or papyrus along both edges, straddling the water's edge (on the bank and in the shallows)
                if reeds > 0.0 { for (edge, side) in [(wl, 1.0), (-wr, -1.0)] { for _ in 0..count(reeds / 100.0, rnd) {
                    let (x, z) = across(edge - side * (rnd.next() * 1.6 - 0.5));
                    let (level, bed) = (g.level(x, z), g.bed(x, z));
                    if bed.is_nan() || level - bed > 0.7 { continue; }
                    let papyrus = reed_kind == 1.0 || (reed_kind == 2.0 && rnd.next() < 0.4);
                    let size = reed_size * (if papyrus { 1.2 } else { 1.0 }) * (0.7 + 0.5 * rnd.next());
                    let stretch = 0.9 + 0.25 * rnd.next();
                    let c = colour(&lin, if papyrus { 0xe6f0d8 } else { 0xf0f0e0 }, rnd);
                    ps.put(if papyrus { 2 } else { 1 }, x, bed - 0.05, z, size, stretch, c, rnd);
                } } }
                // water lilies on slack, shallow water: by the banks and in its quiet reaches
                if lilies > 0.0 { for _ in 0..count(lilies / 100.0 * w, rnd) {
                    let u = -wr + rnd.next() * w;
                    let (x, z) = across(u);
                    let (level, f) = (g.level(x, z), g.flow(x, z));
                    let (d, by_bank) = (level - g.bed(x, z), js::min((u - wl).abs(), (u + wr).abs()) / js::max(1.0, w / 2.0));
                    if !(d > 0.25 && d < 3.0) || f > 0.6 || rnd.next() > 1.2 - by_bank - f { continue; }
                    let flower = rnd.next() < flowers;
                    let size = 0.8 + 0.6 * rnd.next();
                    let c = colour(&lin, 0xf4f8ee, rnd);
                    ps.put(if flower { 4 } else { 3 }, x, level + 0.025, z, size, 1.0, c, rnd);
                } }
            }
            // fish in groups where it is deep enough
            if shoals > 0.0 { for _ in 0..count(shoals * r.long / 100.0, rnd) {
                if swim >= most[2] { break; }
                let p = r.some(rnd);
                let k = if which < 0.0 { (rnd.next() * kinds.len() as f64).floor() as usize } else { rnd.next(); which as usize };
                let kind = &kinds[k];
                let n = js::min(most[2] - swim, kind.group[0] + (rnd.next() * (kind.group[1] - kind.group[0] + 1.0)).floor());
                let Some(got) = group(&ten, kind, who[k] as usize, n, p.x, -p.z, &g, rnd, None) else { continue };
                for (_, part) in &got.parts { fish[k].extend_from_slice(part); }
                swim += got.n as f64;
                self.groups += 1;
            } }
        }
        // (one block: the cells', then the fish's; `heads` five numbers each, the plants' cells first)
        self.heads.clear();
        self.inst.clear();
        self.plants = ps.n;
        for (at, inst) in &ps.cells { self.heads.extend([at[0], at[1], at[2], self.inst.len() as f64, inst.len() as f64]); self.inst.extend_from_slice(inst); }
        for (k, a) in fish.iter().enumerate() { if !a.is_empty() { self.heads.extend([-1.0, who[k] as f64, 0.0, self.inst.len() as f64, a.len() as f64]); self.inst.extend_from_slice(a); } }
    }
    /// what was laid: five numbers each (a kind of plant with its cell's middle, or -1 and a kind of fish; where its numbers are in `inst`, how many)
    pub fn heads(&self) -> Vec<f64> { self.heads.clone() }
    pub fn inst(&self) -> *const f32 { self.inst.as_ptr() }
    pub fn plants(&self) -> f64 { self.plants }
    pub fn groups(&self) -> u32 { self.groups }
}
