//! The ground's height in Rust, held once a worker (19 Dec 2026, CLAUDE.md "Everything that can be Rust/wasm is
//! Rust/wasm"): the port of src/gen/terrainSampler.ts, bit for bit. `terrain.rs` is the ground itself, `drape.rs` what is
//! split and laid on it. Built twice: compiled into wasm/accra-gen, whose kernels (the walls and fences, the collision's
//! ground) read it where it lies without calling the page, and alone (src/wasm/ground) for the page and the workers that
//! have no other use for that module. src/gen/groundKernel.ts is the page's side of both.
//!
//! What crosses the boundary: one number for one height (`height_at`), or a batch, written into the room the module
//! keeps (`room`) and read back from where it says (`out_ptr`), so nothing is allocated a call.
pub mod ballast;
pub mod crossings;
pub mod deck;
pub mod drape;
pub mod js;
#[cfg(feature = "kit")]
pub mod kit;
pub mod mesh;
pub mod small;
#[cfg(feature = "street")]
pub mod street;
pub mod terrain;
#[cfg(feature = "track")]
pub mod pieces;
#[cfg(feature = "track")]
pub mod flagman;
#[cfg(feature = "track")]
pub mod timetable;
#[cfg(feature = "track")]
pub mod track;
#[cfg(feature = "turf")]
pub mod lakes;
#[cfg(feature = "turf")]
pub mod pond;
#[cfg(feature = "turf")]
pub mod seen;
#[cfg(feature = "turf")]
pub mod turf;
#[cfg(feature = "turf")]
pub mod blaze;
#[cfg(feature = "turf")]
pub mod tyres;
#[cfg(feature = "turf")]
pub mod waters;
#[cfg(feature = "turf")]
pub mod wear;
#[cfg(test)]
mod tests;

use drape::{On, Pieces, Scratch};
use std::cell::{RefCell, UnsafeCell};
use std::rc::Rc;
use terrain::*;
use wasm_bindgen::prelude::*;

/// the room batches are handed over in, and what the splitting works in
#[derive(Default)]
struct Io {
    inp: Vec<f64>,
    out: Vec<f64>,
    pieces: Pieces,
    scratch: Scratch,
}
/// (one thread, and no call in here calls out: the room is never held twice)
struct IoCell(UnsafeCell<Io>);
impl IoCell {
    #[allow(clippy::mut_from_ref)]
    fn get(&self) -> &mut Io { unsafe { &mut *self.0.get() } }
}

pub type TerrainRef = Rc<RefCell<Terrain>>;

/// the ground (TerrainSampler)
#[wasm_bindgen]
pub struct GroundTerrain {
    t: TerrainRef,
    io: Rc<IoCell>,
}

impl GroundTerrain {
    /// for the kernels compiled with this crate
    pub fn inner(&self) -> TerrainRef { self.t.clone() }
}

#[wasm_bindgen]
impl GroundTerrain {
    /// the heightmaps (north-first rows of 16-bit numbers: metres are `off` + n x `step`), each with its bounds (west,
    /// south, east, north) and spacing
    #[wasm_bindgen(constructor)]
    #[allow(clippy::too_many_arguments)]
    pub fn new(detail: Vec<u16>, dw: usize, dh: usize, db: &[f64], dres: f64, ring: Vec<u16>, rw: usize, rh: usize, rb: &[f64], rres: f64, off: f64, step: f64) -> GroundTerrain {
        let t = Terrain::new(Grid::new(detail, dw, dh, db, dres), Grid::new(ring, rw, rh, rb, rres), off, step);
        GroundTerrain { t: Rc::new(RefCell::new(t)), io: Rc::new(IoCell(UnsafeCell::new(Io::default()))) }
    }

    /// where a heightmap lies (0 the detail one, 1 the ring), so a worker keeps no other copy of it
    pub fn map_ptr(&self, which: u32) -> *const u16 {
        let t = self.t.borrow();
        if which == 0 { t.detail.data.as_ptr() } else { t.ring.data.as_ptr() }
    }
    pub fn coast_ptr(&self) -> *const f32 { self.t.borrow().coast.as_ref().map_or(std::ptr::null(), |c| c.data.as_ptr()) }

    /// rows of a heightmap from `j0` changed
    pub fn rows(&self, which: u32, j0: usize, z: &[u16]) {
        let mut t = self.t.borrow_mut();
        let g = if which == 0 { &mut t.detail } else { &mut t.ring };
        let a = j0 * g.w as usize;
        g.data[a..a + z.len()].copy_from_slice(z);
    }
    /// the heightmaps changed: what was made from them is made again
    pub fn forget(&self) { self.t.borrow_mut().forget(); }

    pub fn coast(&self, b: &[f64], res: f64, w: i32, h: i32, rows: Vec<i32>, data: Vec<f32>) {
        self.t.borrow_mut().coast = Some(Coast { x0: b[0], y0: b[1], x1: b[2], y1: b[3], res, w, h, rows, data, beach: None });
    }

    /// the beaches' beds under the surf (src/render/water/beach.ts beachRow); empty: none
    pub fn beach(&self, row: &[f64]) {
        let mut t = self.t.borrow_mut();
        if let Some(c) = &mut t.coast { c.beach = (!row.is_empty()).then(|| Box::new(accra_sea::bed::Beach::read(row))); }
        t.forget();
    }

    /// how far off the open sea's shore (x, y) is, m, more than 0 at sea; NaN where the coast's field does not reach
    #[cfg(feature = "turf")]
    pub fn offshore(&self, x: f64, y: f64) -> f64 { self.t.borrow().coast.as_ref().map_or(f64::NAN, |c| -c.distance(x, -y)) }

    /// the mesh of the beach's rock shelf `k` in at most about `most` vertices (accra-sea rock.rs pack), over the ground without
    /// the shelves; empty: there is none
    #[cfg(feature = "turf")]
    pub fn rock(&self, k: usize, most: usize) -> Vec<f32> {
        let take = |t: &mut Terrain, r: Vec<accra_sea::bed::Rock>| t.coast.as_mut().and_then(|c| c.beach.as_mut()).map(|b| std::mem::replace(&mut b.rocks, r));
        let mut t = self.t.borrow_mut();
        let Some(rocks) = take(&mut t, Vec::new()) else { return Vec::new() };
        t.forget();
        let v = rocks.get(k).map_or(Vec::new(), |r| accra_sea::rock::pack(&accra_sea::rock::mesh(r, most, |x, y| t.height_at(x, y))));
        take(&mut t, rocks);
        t.forget();
        v
    }

    /// the gradings: four numbers a patch (its corner, its size, in mesh steps), and their three surfaces one after another
    pub fn grade(&self, x0: f64, y1: f64, res: f64, at: &[i32], z: &[f32]) {
        let mut g = Grade::new(x0, y1, res);
        let mut o = 0;
        for p in at.chunks_exact(4) {
            let n = (p[2] * p[3]) as usize;
            let mut take = || { o += n; z[o - n..o].to_vec() };
            g.patches.push(Patch { i0: p[0], j0: p[1], w: p[2], h: p[3], hi: take(), lo: take(), sd: take() });
        }
        self.t.borrow_mut().set_grade(g);
    }

    /// the editor's sculpting: its grid of blocks, no block sculpted yet (`gx` 0: no sculpting)
    pub fn sculpt(&self, x0: f64, y0: f64, chunk: f64, gx: i32, gy: i32) {
        self.t.borrow_mut().sculpt = (gx > 0).then(|| Sculpt::new(x0, y0, chunk, gx, gy));
    }
    /// a block's tile (empty: not sculpted)
    pub fn sculpt_tile(&self, ci: i32, cj: i32, z: &[f32]) {
        if let Some(s) = &mut self.t.borrow_mut().sculpt { s.set(ci, cj, (!z.is_empty()).then(|| z.into())); }
    }
    /// metres sculpted at (x, y); the highest raise and the deepest cut of any tile so far
    pub fn sculpt_at(&self, x: f64, y: f64) -> f64 { self.t.borrow().sculpt.as_ref().map_or(0.0, |s| s.at(x, y)) }
    pub fn sculpt_up(&self) -> f64 { self.t.borrow().sculpt.as_ref().map_or(0.0, |s| s.up) }
    pub fn sculpt_down(&self) -> f64 { self.t.borrow().sculpt.as_ref().map_or(0.0, |s| s.down) }
    /// a block's chords (sculpt.ts SculptField.chords)
    pub fn chords(&self, ci: i32, cj: i32) -> Vec<f32> {
        let t = self.t.borrow();
        match &t.sculpt { Some(s) if ci >= 0 && cj >= 0 && ci < s.gx && cj < s.gy => t.chords(s, ci, cj).to_vec(), _ => Vec::new() }
    }

    /// the ground laid flat under the roads, for every height here (none: undefined)
    pub fn bed(&self, b: &GroundBed) { self.t.borrow_mut().bed = Some(b.b.clone()); }
    pub fn no_bed(&self) { self.t.borrow_mut().bed = None; }

    pub fn height_at(&self, x: f64, y: f64) -> f64 { self.t.borrow().height_at(x, y) }
    pub fn unsculpted_at(&self, x: f64, y: f64) -> f64 { self.t.borrow().unsculpted_at(x, y) }
    pub fn high_at(&self, x: f64, y: f64) -> f64 { self.t.borrow().high_at(x, y) }
    pub fn natural_at(&self, x: f64, y: f64) -> f64 { self.t.borrow().natural_at(x, y) }
    pub fn bare_at(&self, x: f64, y: f64) -> f64 { self.t.borrow().bare_at(x, y) }
    pub fn base_at(&self, x: f64, y: f64) -> f64 { self.t.borrow().base_at(x, y) }
    pub fn drawn_at(&self, x: f64, y: f64, high: bool) -> f64 {
        let t = self.t.borrow();
        match &t.bed { Some(b) => t.drawn(Some(&b.borrow()), x, y, high), None => t.drawn(None, x, y, high) }
    }
    /// metres the grading adds (`high`: the ground as it was beside a cutting)
    pub fn grade_at(&self, x: f64, y: f64, high: bool) -> f64 { self.t.borrow().grade.as_ref().map_or(0.0, |g| g.at(x, y, high)) }
    pub fn fine_off(&self, x: f64, y: f64) -> bool { self.t.borrow().fine_off(x, y) }
    pub fn sample(&self, which: u32, x: f64, y: f64) -> f64 {
        let t = self.t.borrow();
        (if which == 0 { &t.detail } else { &t.ring }).bilinear(t.off, t.step, x, y)
    }

    /// room for a batch of `n` numbers: where to write them
    pub fn room(&self, n: usize) -> *const f64 {
        let io = self.io.get();
        if io.inp.len() < n { io.inp.resize(n, 0.0); }
        io.inp.as_ptr()
    }
    /// where the last batch's answer lies
    pub fn out_ptr(&self) -> *const f64 { self.io.get().out.as_ptr() }

    /// `n` points' heights (x, y pairs in the room) into the answer: heightAt, or with `unsculpted` the ground without the
    /// editor's sculpting
    pub fn heights(&self, n: usize, unsculpted: bool) {
        let (t, io) = (self.t.borrow(), self.io.get());
        io.out.clear();
        for p in io.inp[..2 * n].chunks_exact(2) { io.out.push(if unsculpted { t.unsculpted_at(p[0], p[1]) } else { t.height_at(p[0], p[1]) }); }
    }

    /// the ground laid flat under a chunk's roads (drape.rs level_chunk; empty: nothing moves)
    pub fn level_chunk(&self, i0: i32, j0: i32, mask: &[u8]) -> Vec<f32> { drape::level_chunk(&self.t.borrow(), i0, j0, mask).unwrap_or_default() }
}

/// the ground laid flat under the roads, as the road chunks made it (RoadBed)
#[wasm_bindgen]
pub struct GroundBed {
    b: BedRef,
}
#[wasm_bindgen]
impl GroundBed {
    #[wasm_bindgen(constructor)]
    pub fn new(x0: f64, y1: f64, gx: i32, gy: i32) -> GroundBed { GroundBed { b: Rc::new(RefCell::new(Bed::new(x0, y1, gx, gy))) } }
    /// a chunk's tile (empty: none)
    pub fn set(&self, ci: i32, cj: i32, z: &[f32]) { self.b.borrow_mut().set(ci, cj, (!z.is_empty()).then(|| z.into())); }
    /// a chunk's tile, a copy (empty: none)
    pub fn tile(&self, ci: i32, cj: i32) -> Vec<f32> { self.b.borrow().tile(ci, cj).map_or(Vec::new(), |t| t.to_vec()) }
    pub fn has(&self, ci: i32, cj: i32) -> bool { self.b.borrow().tile(ci, cj).is_some() }
    pub fn count(&self) -> usize { self.b.borrow().count() }
    pub fn corner(&self, i: i32, j: i32) -> f64 { self.b.borrow().corner(i, j) }
    pub fn at(&self, x: f64, y: f64) -> f64 { self.b.borrow().height(x, y) }
}

/// the ground as the terrain draws it, on a bed (MeshGround)
#[wasm_bindgen]
pub struct GroundMesh {
    t: TerrainRef,
    bed: Option<BedRef>,
    io: Rc<IoCell>,
}

impl GroundTerrain {
    /// for the kernels compiled with this crate: the ground, for as long as `f` runs
    pub fn with<R>(&self, f: impl FnOnce(&Terrain) -> R) -> R { f(&self.t.borrow()) }
}

impl GroundMesh {
    /// for the kernels compiled with this crate: the ground and its bed, for as long as `f` runs
    pub fn with<R>(&self, f: impl FnOnce(&Terrain, Option<&Bed>) -> R) -> R {
        let t = self.t.borrow();
        match &self.bed { Some(b) => f(&t, Some(&b.borrow())), None => f(&t, None) }
    }
}

#[wasm_bindgen]
impl GroundMesh {
    /// on no bed (`on_bed`: on one)
    #[wasm_bindgen(constructor)]
    pub fn new(t: &GroundTerrain) -> GroundMesh { GroundMesh { t: t.t.clone(), bed: None, io: t.io.clone() } }
    pub fn on_bed(t: &GroundTerrain, b: &GroundBed) -> GroundMesh { GroundMesh { t: t.t.clone(), bed: Some(b.b.clone()), io: t.io.clone() } }

    pub fn at(&self, x: f64, y: f64, high: bool) -> f64 { self.with(|t, b| t.drawn(b, x, y, high)) }
    pub fn road_at(&self, x: f64, y: f64, high: bool) -> f64 { self.with(|t, b| t.road(b, x, y, high)) }
    pub fn flat_at(&self, x: f64, y: f64, sculpted: bool) -> f64 { self.with(|t, b| t.flat_at(b, x, y, sculpted)) }
    pub fn corner(&self, i: i32, j: i32, sculpted: bool) -> f64 { self.with(|t, b| t.corner(b, i, j, sculpted)) }
    pub fn bare(&self, i: i32, j: i32) -> f64 { self.t.borrow().bare(i, j) }

    /// `n` points' heights (x, y pairs in the room) into the answer, as drawn
    pub fn heights(&self, n: usize, high: bool) {
        let io = self.io.get();
        io.out.clear();
        self.with(|t, b| for p in io.inp[..2 * n].chunks_exact(2) { io.out.push(t.drawn(b, p[0], p[1], high)); });
    }
    /// the market stands' solids (wasm/accra-trade city_solids: 14 numbers each, the twelfth whether it stands on the
    /// ground, the last two its foot) stood on the ground as drawn, from a chunk's centre: src/gen/collide.ts collideStands
    pub fn stand(&self, recs: &mut [f32], cx: f64, cy: f64) {
        self.with(|t, b| for r in recs.chunks_exact_mut(14) {
            if r[11] != 0.0 {
                let (x, y) = (r[12] as f64, r[13] as f64);
                let h = |dx: f64, dy: f64| t.drawn(b, x + dx, y + dy, false);
                r[3] = (r[3] as f64 + (h(-1.0, -1.0) + h(1.0, -1.0) + h(-1.0, 1.0) + h(1.0, 1.0)) / 4.0) as f32;
            }
            r[1] = (r[1] as f64 - cx) as f32;
            r[2] = (r[2] as f64 - cy) as f32;
            r[11..].fill(0.0);
        });
    }
    /// n x n heights as drawn, `cell` apart from (x0, y1) eastward, its rows southward (the collision's heightfield)
    pub fn field(&self, x0: f64, y1: f64, cell: f64, n: usize) -> Vec<f32> {
        let mut out = Vec::with_capacity(n * n);
        self.with(|t, b| for i in 0..n {
            let y = y1 - i as f64 * cell;
            for j in 0..n { out.push(t.drawn(b, x0 + j as f64 * cell, y, false) as f32); }
        });
        out
    }

    /// Convex polygons (in the room: how many numbers each has, then its x, y pairs; `n` numbers in all) split until
    /// each piece lies on the ground as drawn (drape.rs): the answer in the same form; returns its length
    pub fn drape(&self, n: usize, level: i32, force: i32, fine: bool, high: bool) -> usize {
        let Io { inp, out, pieces, scratch } = self.io.get();
        pieces.v.clear();
        pieces.end.clear();
        self.with(|t, bed| {
            let on = On { t, bed, fine, high };
            let mut k = 0;
            while k < n {
                let m = inp[k] as usize;
                on.drape(&inp[k + 1..k + 1 + m], level, force, pieces, scratch);
                k += 1 + m;
            }
        });
        out.clear();
        let mut a = 0;
        for &e in &pieces.end {
            out.push((e as usize - a) as f64);
            out.extend_from_slice(&pieces.v[a..e as usize]);
            a = e as usize;
        }
        out.len()
    }
    /// where a line needs points to stay on the ground as drawn: how many parameters, in the answer
    pub fn line(&self, x0: f64, y0: f64, x1: f64, y1: f64, fine: bool, high: bool) -> usize {
        let io = self.io.get();
        io.out.clear();
        self.with(|t, bed| On { t, bed, fine, high }.line(x0, y0, x1, y1, &mut io.out));
        io.out.len()
    }
}
