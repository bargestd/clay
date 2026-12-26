//! The heights street life stands at, a batch a call (src/workers/sim.worker.ts through src/npc/streetGround.ts). The simulation
//! (wasm/accra-sim) asks for the height of so many points a step: along the roads that come into use (up to 4,000), under the far
//! traffic's pieces (3,000), under and round people's feet. Each was three calls out of JavaScript, the ground's, a level crossing's table's
//! and a bridge's look-up in a map of arrays; here the points come over once and the heights go back once.
//!
//! What a point stands on, in the order it is asked: the deck of a bridge that carries its road (src/bridges/path.ts BridgeIndex
//! `roadZ`: the bridge whose height, as it was made, is the point's own); else its own height, a deck's from the lane data, never
//! under the ground as drawn; else the ground as drawn, with a level crossing's table where there is one.
use crate::crossings::{Field, RailCrossings};
use crate::js::hi;
use crate::small::sort;
use crate::terrain::{Bed, BedRef, Terrain};
use crate::{GroundMesh, TerrainRef};
use std::rc::Rc;
use wasm_bindgen::prelude::*;

/// the roads' surface over the ground, a deck under its record in the lane data (src/gen/roadKinds.ts ROAD_Y, DECK_DROP)
const ROAD_Y: f64 = 0.0;
const DECK_DROP: f64 = 0.1;
/// the bridges' grid (m), how far past its road's edge a point is still a bridge's, and how far off the bridge's height as it was
/// made one is that brings its own height, or only its ground's
const CELL: f64 = 32.0;
const MARGIN: f64 = 0.6;
const TOL: [f64; 2] = [1.2, 0.5];

/// a bridge's stations: x, y, height now, height as it was made, its unit left normal; and its road's reach left and right
struct Line { at: Vec<[f64; 6]>, el: f64, er: f64 }

#[wasm_bindgen]
pub struct StreetGround {
    t: TerrainRef,
    bed: Option<BedRef>,
    tables: Option<Rc<Field>>,
    lines: Vec<Line>,
    /// the cells with a bridge over them, in order; the pieces (a bridge, a station) over the `k`th: `list[start[k]..start[k + 1]]`
    key: Vec<u64>,
    start: Vec<u32>,
    list: Vec<[u32; 2]>,
    /// the batch: east, north, height, whether it is the ground as it was beside a cutting that is meant
    x: Vec<f32>,
    y: Vec<f32>,
    z: Vec<f32>,
    high: Vec<u8>,
}

fn cell(v: f64) -> i64 { (v / CELL).floor() as i64 }
fn key(i: i64, j: i64) -> u64 { ((i + 32768) * 65536 + (j + 32768)) as u64 }

/// a deck over a point: the bridge, how far off its middle, its height now and as it was made
#[derive(Clone, Copy)]
struct Hit { b: u32, off: f64, z: f64, z0: f64 }

impl StreetGround {
    /// the height of the deck that carries the road at (x, y), NaN where none does. `known`: the point brought its own height, `z`
    fn deck(&self, x: f64, y: f64, z: f64, known: bool) -> f64 {
        let Ok(k) = self.key.binary_search(&key(cell(x), cell(y))) else { return f64::NAN };
        // (one a bridge, its nearest piece; a cell has a handful)
        let mut hits = [Hit { b: 0, off: 0.0, z: 0.0, z0: 0.0 }; 16];
        let mut n = 0;
        for &[b, j] in &self.list[self.start[k] as usize..self.start[k + 1] as usize] {
            let (t, j) = (&self.lines[b as usize], j as usize);
            let ([ax, ay, az, az0, anx, any], [bx, by, bz, bz0, bnx, bny]) = (t.at[j], t.at[j + 1]);
            let (dx, dy) = (bx - ax, by - ay);
            let mut l2 = dx * dx + dy * dy;
            if l2 == 0.0 { l2 = 1e-9; }
            let u0 = ((x - ax) * dx + (y - ay) * dy) / l2;
            // (past the bridge's own ends: not on it)
            if (j == 0 && u0 < -0.01) || (j == t.at.len() - 2 && u0 > 1.01) { continue; }
            let u = u0.clamp(0.0, 1.0);
            let (px, py) = (ax + dx * u, ay + dy * u);
            let (nx, ny) = (anx + (bnx - anx) * u, any + (bny - any) * u);
            let (off, along) = ((x - px) * nx + (y - py) * ny, ((x - px) * ny - (y - py) * nx).abs());
            if off > t.el + MARGIN || -off > t.er + MARGIN || along > 0.5 { continue; }
            let h = Hit { b, off, z: az + (bz - az) * u, z0: az0 + (bz0 - az0) * u };
            match hits[..n].iter_mut().find(|h| h.b == b) {
                Some(w) => if off.abs() < w.off.abs() { *w = h; },
                None => if n < hits.len() { hits[n] = h; n += 1; },
            }
        }
        let (tol, mut best, mut bd) = (if known { TOL[0] } else { TOL[1] }, f64::NAN, f64::INFINITY);
        for h in &hits[..n] {
            let d = (h.z0 - z).abs();
            if d < tol && d < bd { bd = d; best = h.z; }
        }
        best
    }
    fn table(&self, x: f64, y: f64) -> f64 { self.tables.as_ref().map_or(0.0, |f| f.lift_at(x, y)) }
    fn with<R>(&self, f: impl FnOnce(&Terrain, Option<&Bed>) -> R) -> R {
        let t = self.t.borrow();
        match &self.bed { Some(b) => f(&t, Some(&b.borrow())), None => f(&t, None) }
    }
    /// what a point of a road stands on: `z` its own height, or NaN for one on the ground; and what it would with no bridge there
    fn road_z(&self, t: &Terrain, bed: Option<&Bed>, x: f64, y: f64, z: f64, high: bool) -> (f64, f64) {
        let (g, known) = (t.drawn(bed, x, y, high), !z.is_nan());
        let z = if known { hi(z - DECK_DROP, g + 0.02) + ROAD_Y } else { g + ROAD_Y + self.table(x, y) };
        let b = self.deck(x, y, z, known);
        (if b.is_nan() { z } else { b + ROAD_Y }, z)
    }
}

#[wasm_bindgen]
impl StreetGround {
    #[wasm_bindgen(constructor)]
    pub fn new(g: &GroundMesh) -> StreetGround {
        StreetGround { t: g.t.clone(), bed: g.bed.clone(), tables: None, lines: Vec::new(), key: Vec::new(), start: vec![0], list: Vec::new(),
            x: Vec::new(), y: Vec::new(), z: Vec::new(), high: Vec::new() }
    }
    /// the level crossings' tables a road rises onto
    pub fn crossings(&mut self, x: &RailCrossings) { self.tables = Some(x.inner()); }
    /// a bridge (src/bridges/path.ts Stations): what each station has (`Line`), and its road's reach left and right
    #[allow(clippy::too_many_arguments)]
    pub fn bridge(&mut self, x: &[f64], y: &[f64], z: &[f64], z0: &[f64], nx: &[f64], ny: &[f64], el: f64, er: f64) {
        self.lines.push(Line { at: (0..x.len()).map(|i| [x[i], y[i], z[i], z0[i], nx[i], ny[i]]).collect(), el, er });
    }
    /// all the bridges given: which are over each cell
    pub fn ready(&mut self) {
        let mut at: Vec<(u64, u32, u32)> = Vec::new();
        for (b, t) in self.lines.iter().enumerate() {
            let r = hi(t.el, t.er) + 1.5;
            for (j, w) in t.at.windows(2).enumerate() {
                let (x0, x1, y0, y1) = (w[0][0].min(w[1][0]) - r, w[0][0].max(w[1][0]) + r, w[0][1].min(w[1][1]) - r, w[0][1].max(w[1][1]) + r);
                for i in cell(x0)..=cell(x1) { for k in cell(y0)..=cell(y1) { at.push((key(i, k), b as u32, j as u32)); } }
            }
        }
        sort(&mut at, |a, b| a < b);
        (self.key, self.start, self.list) = (Vec::new(), Vec::new(), Vec::with_capacity(at.len()));
        for (k, b, j) in at {
            if self.key.last() != Some(&k) { self.key.push(k); self.start.push(self.list.len() as u32); }
            self.list.push([b, j]);
        }
        self.start.push(self.list.len() as u32);
    }

    /// room for `n` points; where to write them, and where their heights are read
    pub fn room(&mut self, n: usize) {
        if self.x.len() >= n { return; }
        for v in [&mut self.x, &mut self.y, &mut self.z] { v.resize(n, 0.0); }
        self.high.resize(n, 0);
    }
    pub fn x_ptr(&self) -> *const f32 { self.x.as_ptr() }
    pub fn y_ptr(&self) -> *const f32 { self.y.as_ptr() }
    pub fn z_ptr(&self) -> *const f32 { self.z.as_ptr() }
    pub fn high_ptr(&self) -> *const u8 { self.high.as_ptr() }

    /// `n` points of roads made what they stand on: each brings its own height (NaN: it is on the ground), or with `bare` none does
    pub fn road(&mut self, n: usize, bare: bool) {
        let mut z = std::mem::take(&mut self.z);
        self.with(|t, bed| for i in 0..n {
            let own = if bare { f64::NAN } else { z[i] as f64 };
            z[i] = self.road_z(t, bed, self.x[i] as f64, self.y[i] as f64, own, self.high[i] != 0).0 as f32;
        });
        self.z = z;
    }
    /// The same for stations of roads, three points each: left, right, centre. A bridge is level across, so where the centre's own
    /// height is not the one it gets, both edges have the centre's: they lie beside the deck, where the lanes' own record has the
    /// height from before the bridge was changed. (What it gets is rounded to be kept and its own is not, so nearly every deck is
    /// made level, a bridge's or not; as the TypeScript had it, and the record is level across too)
    pub fn stations(&mut self, n: usize) {
        let mut z = std::mem::take(&mut self.z);
        self.with(|t, bed| for i in 0..n {
            let own = z[i] as f64;
            let (now, was) = self.road_z(t, bed, self.x[i] as f64, self.y[i] as f64, own, self.high[i] != 0);
            z[i] = now as f32;
            if i % 3 == 2 && !own.is_nan() && z[i] as f64 != was { z[i - 2] = z[i]; z[i - 1] = z[i]; }
        });
        self.z = z;
    }
    /// `n` points on the ground as drawn
    pub fn stand(&mut self, n: usize) {
        let mut z = std::mem::take(&mut self.z);
        self.with(|t, bed| for i in 0..n { z[i] = t.drawn(bed, self.x[i] as f64, self.y[i] as f64, false) as f32; });
        self.z = z;
    }
    /// The editor's street paths, as points (east, north, height) or as lines in the graphics card's order (east, height, -north):
    /// the heights left to the ground, whose places are listed at the end (their number last), given with a crossing's table; a
    /// height of -1000 and a little is that much over the ground (a walker on a raised sidewalk). Returns how much is the answer
    pub fn paths(&self, raw: &mut [f32], lines: bool) -> usize {
        let len = raw.len();
        let nf = if len > 0 { raw[len - 1] as usize } else { 0 };
        if len < 1 + nf { return 0; }
        let end = len - 1 - nf;
        self.with(|t, bed| for k in 0..nf {
            let i = raw[end + k] as usize;
            let (x, y) = if lines { (raw[i - 1] as f64, -raw[i + 1] as f64) } else { (raw[i - 2] as f64, raw[i - 1] as f64) };
            let (z, up) = (raw[i] as f64, self.table(x, y));
            raw[i] = (t.drawn(bed, x, y, false) + ROAD_Y + if z.is_nan() { up } else { hi(z + 1000.0, up) }) as f32;
        });
        end
    }
}
