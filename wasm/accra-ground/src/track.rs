//! The railway track's samples, rows and pieces, and the choice of the pieces round the camera: what the modelled track
//! (src/rail/track.ts) needs of the CPU, in its own worker (src/workers/track.worker.ts). The port of src/rail/trackPick.ts
//! (29 Dec 2026), bit for bit: tools/rail/pickcheck.mjs. It lies here because every height it asks for does: a pick no longer
//! crosses to the page's side once a sample.
use crate::crossings::{Field, RailCrossings};
use crate::{ballast, js::*, terrain::Bed, terrain::Terrain, GroundTerrain, TerrainRef};
use std::rc::Rc;
use wasm_bindgen::prelude::*;

/// samples a row holds: SEG of its own, PRE before and the rest after (the spline's neighbours, a piece's overhang)
const ROW: usize = 256; const SEG: usize = 240; const PRE: usize = 2;
const CELL: f64 = 64.0;
/// pieces a batch holds; the batches: new 0..2, old 0..2, the loose stones on the new, on the old; three arrays each
const CAP: usize = 2048; const BATCHES: usize = 8;
const NEW_P: f64 = 9.6; const OLD_P: f64 = 18.288;

struct Line { g: f64, len: f64, step: f64, band: f32, steel: f32, gone: f32, x: Vec<f64>, y: Vec<f64>, /** its formation where it is lifted (NaN on the ground) */ z: Vec<f32>, /** how far into a stretch left out (m) */ w: Vec<f32>, row0: usize }
struct Row { line: u32, first: u32, n: u32, bb: [f64; 4], done: bool, asked: bool }
struct Piece { line: u32, k: u32, kind: u8, x: f64, y: f64, /** its formation where it is up */ up: f64 }

#[wasm_bindgen]
pub struct TrackPick {
    t: TerrainRef, drop: Option<Rc<Field>>, lines: Vec<Line>, rows: Vec<Row>, pieces: Vec<Piece>,
    /// the cells with pieces in, in order, and where each one's begin in `list`
    cells: Vec<(i32, i32, u32)>, list: Vec<u32>,
    out: Vec<f32>, counts: [u32; BATCHES], need: Vec<u32>, data: Vec<f32>, feet: Vec<f32>,
}

#[wasm_bindgen]
impl TrackPick {
    #[wasm_bindgen(constructor)]
    pub fn new(t: &GroundTerrain, crossings: Option<RailCrossings>) -> TrackPick {
        TrackPick { t: t.inner(), drop: crossings.map(|c| c.inner()), lines: vec![], rows: vec![], pieces: vec![], cells: vec![], list: vec![], out: vec![0.0; BATCHES * 3 * CAP * 4], counts: [0; BATCHES], need: vec![], data: vec![], feet: vec![] }
    }

    /// A line of the file: `head` its gauge, length, first sample (x, y), band, steel and gone; `dx`, `dy` centimetres from the
    /// sample before; `up` its lifted stretches (first sample, how many, their centimetres); `kinds` (first sample, kind) and
    /// `cuts` (from, to in m) by stretch
    #[allow(clippy::too_many_arguments)]
    pub fn add(&mut self, head: &[f64], dx: &[i32], dy: &[i32], up: &[i32], kinds: &[f64], cuts: &[f64]) {
        let (g, len, n) = (head[0], head[1], dx.len() + 1);
        let (mut x, mut y) = (Vec::with_capacity(n), Vec::with_capacity(n)); let (mut xd, mut yd) = (jround(head[2] * 100.0), jround(head[3] * 100.0));
        for i in 0..n { if i > 0 { xd += dx[i - 1] as f64; yd += dy[i - 1] as f64; } x.push(xd / 100.0); y.push(yd / 100.0); }
        // where the road worker draws no railway (a level crossing): how far each sample is into such a stretch (m, negative outside it), so the shader finds its ends between the samples
        let mut w = vec![-50.0f32; n];
        for c in cuts.chunks_exact(2) { for (i, w) in w.iter_mut().enumerate() { let si = (i as f64 * len) / (n - 1) as f64; *w = hi(*w as f64, hi(-50.0, lo(si - c[0], c[1] - si))) as f32; } }
        let mut z = vec![f32::NAN; n]; let mut o = 0;
        while o < up.len() { let (i0, m) = (up[o] as usize, up[o + 1] as usize); for k in 0..m { if i0 + k < n { z[i0 + k] = (up[o + 2 + k] as f64 / 100.0) as f32; } } o += 2 + m; }
        let mut kind = vec![0u8; n];
        for (a, c) in kinds.chunks_exact(2).enumerate() { let e = kinds.get(2 * a + 2).map_or(n, |e| *e as usize).min(n); let s = (c[0] as usize).min(e); kind[s..e].fill(c[1] as u8); }
        let (li, step, new) = (self.lines.len() as u32, len / (n - 1) as f64, g >= 1400.0); let row0 = self.rows.len();
        for a in (0..n - 1).step_by(SEG) {
            let first = a.saturating_sub(PRE); let cnt = (a + ROW - PRE).min(n) - first; let mut bb = [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
            for i in first..first + cnt { bb = [lo(bb[0], x[i]), lo(bb[1], y[i]), hi(bb[2], x[i]), hi(bb[3], y[i])]; }
            self.rows.push(Row { line: li, first: first as u32, n: cnt as u32, bb, done: false, asked: false });
        }
        // the pieces: by the line's gauge, along it from its start (none for one the road worker leaves out all along)
        let p = if new { NEW_P } else { OLD_P }; let mut k = 0;
        while k as f64 * p < len {
            if !cuts.chunks_exact(2).any(|c| c[0] <= k as f64 * p - 1.0 && c[1] >= (k + 1) as f64 * p + 1.0) {
                let i = lo((n - 1) as f64, (k as f64 + 0.5) * p / step) as usize;
                self.pieces.push(Piece { line: li, k, kind: if new { 0 } else { kind[i].max(1) }, x: x[i], y: y[i], up: z[i] as f64 });
            }
            k += 1;
        }
        self.lines.push(Line { g, len, step, band: jround(head[4] * 255.0) as f32, steel: head[5] as f32, gone: head[6] as f32, x, y, z, w, row0 });
    }

    /// every line is in: the pieces by cell; how many rows
    pub fn made(&mut self) -> u32 {
        let cell = |p: &Piece| ((p.x / CELL).floor() as i32, (p.y / CELL).floor() as i32);
        self.list = (0..self.pieces.len() as u32).collect(); let ps = &self.pieces; self.list.sort_by_key(|&p| (cell(&ps[p as usize]), p));
        self.cells.clear();
        for (o, &p) in self.list.iter().enumerate() { let c = cell(&ps[p as usize]); if self.cells.last().map_or(true, |l| (l.0, l.1) != c) { self.cells.push((c.0, c.1, o as u32)); } }
        self.rows.len() as u32
    }

    /// The pieces within `far` of the camera (its height over its own ground `agl`) into the batches, positions from (ox, oy): level 0 within `near`, 1 within `mid`,
    /// 2 within `far`, the loose stones within `stones`; and the rows they need that no pick had yet, filled (`needed`)
    #[allow(clippy::too_many_arguments)]
    pub fn pick(&mut self, cx: f64, cy: f64, cz: f64, agl: f64, ox: f64, oy: f64, near: f64, mid: f64, far: f64, stones: f64) {
        self.counts = [0; BATCHES]; self.need.clear(); let (far2, near2, mid2) = (far * far, near * near, mid * mid); let c = |v: f64| (v / CELL).floor() as i32;
        for i in c(cx - far)..=c(cx + far) {
            // (the cells lie in order, so a column's are side by side)
            let mut q = self.cells.partition_point(|l| (l.0, l.1) < (i, c(cy - far)));
            while q < self.cells.len() && self.cells[q].0 == i && self.cells[q].1 <= c(cy + far) {
                let (from, to) = (self.cells[q].2 as usize, self.cells.get(q + 1).map_or(self.list.len(), |l| l.2 as usize)); q += 1;
                for &at in &self.list[from..to] {
                    let p = &self.pieces[at as usize]; let (dx, dy) = (p.x - cx, p.y - cy); let dz = if p.up.is_nan() { agl } else { hi(0.0, cz - p.up) }; let d2 = dx * dx + dy * dy + dz * dz;
                    if d2 > far2 { continue; }
                    let lod = if d2 < near2 { 0 } else if d2 < mid2 { 1 } else { 2 }; let new = p.kind == 0; let len = if new { NEW_P } else { OLD_P }; let l = &self.lines[p.line as usize];
                    // the row holding the piece's start
                    let s0 = p.k as f64 * len; let i0 = (s0 / l.step).floor() as usize; let r = l.row0 + (i0 / SEG).min((l.x.len() - 1).div_ceil(SEG) - 1); let row = &mut self.rows[r];
                    if !row.done && !row.asked { row.asked = true; self.need.push(r as u32); }
                    let first = row.first as f64; let reach = stones + len / 2.0;
                    let mut put = |b: usize| {
                        let n = self.counts[b] as usize; if n >= CAP { return; } self.counts[b] += 1; let o = &mut self.out[b * 3 * CAP * 4..(b + 1) * 3 * CAP * 4]; let k = n * 4;
                        o[k..k + 4].copy_from_slice(&[(r * ROW) as f32, (s0 - first * l.step) as f32, row.n as f32, l.step as f32]);
                        o[CAP * 4 + k..CAP * 4 + k + 4].copy_from_slice(&[(l.x[row.first as usize] - ox) as f32, (l.y[row.first as usize] - oy) as f32, (l.len - first * l.step) as f32, (p.line as f64 * 65536.0 + (p.k & 0xffff) as f64) as f32]);
                        o[CAP * 8 + k..CAP * 8 + k + 4].copy_from_slice(&[p.kind as f32, l.band, l.steel, l.gone]);
                    };
                    put(if new { lod } else { 3 + lod }); if stones > 0.0 && d2 < reach * reach { put(if new { 6 } else { 7 }); }
                }
            }
        }
        let need = std::mem::take(&mut self.need); self.fill(&need, stones > 0.0); self.need = need;
    }

    /// the rows already filled that a box, grown by `pad`, touches, filled again (their ground changed); how many
    pub fn again(&mut self, x0: f64, y0: f64, x1: f64, y1: f64, pad: f64, feet: bool) -> u32 {
        let on = |b: &[f64; 4]| !(b[0] > x1 + pad || b[2] < x0 - pad || b[1] > y1 + pad || b[3] < y0 - pad);
        self.need = self.rows.iter().enumerate().filter(|(_, r)| r.done && on(&r.bb)).map(|(r, _)| r as u32).collect();
        let need = std::mem::take(&mut self.need); self.fill(&need, feet); self.need = need; self.need.len() as u32
    }

    pub fn counts(&self) -> Vec<u32> { self.counts.to_vec() }
    /// the batches' arrays, one after another (BATCHES x 3 x CAP x 4)
    pub fn out_ptr(&self) -> *const f32 { self.out.as_ptr() }
    /// the rows the last call filled; their samples, and the feet of their ballast (ROW x 4 numbers a row)
    pub fn needed(&self) -> Vec<u32> { self.need.clone() }
    pub fn data_ptr(&self) -> *const f32 { self.data.as_ptr() }
    pub fn feet_ptr(&self) -> *const f32 { self.feet.as_ptr() }
}

impl TrackPick {
    fn fill(&mut self, rows: &[u32], feet: bool) {
        let t = self.t.borrow(); let bed = t.bed.as_ref().map(|b| b.borrow()); let drop = self.drop.as_deref();
        self.data.clear(); self.data.resize(rows.len() * ROW * 4, 0.0); self.feet.clear(); if feet { self.feet.resize(rows.len() * ROW * 4, 0.0); }
        for (k, &r) in rows.iter().enumerate() {
            let row = &mut self.rows[r as usize]; row.done = true; let l = &self.lines[row.line as usize]; let first = row.first as usize; let (ox, oy) = (l.x[first], l.y[first]); let o = k * ROW * 4;
            for j in 0..row.n as usize {
                let i = first + j; let (x, y, up) = (l.x[i], l.y[i], !l.z[i].is_nan()); let e = o + j * 4;
                let z = if up { l.z[i] } else { (t.drawn(bed.as_deref(), x, y, false) - drop.map_or(0.0, |f| f.drop_at(x, y))) as f32 };
                self.data[e..e + 4].copy_from_slice(&[(x - ox) as f32, (y - oy) as f32, z, l.w[i]]);
                if feet { let f = if up { [2.1, 0.01, 2.1, 0.01] } else { foot(&t, bed.as_deref(), l, i) }; self.feet[e..e + 4].copy_from_slice(&f); }
            }
        }
    }
}

/// the feet of the ballast at a sample (ballast.rs): how far out the right one is and its height over the track's ground, then the left's
fn foot(t: &Terrain, bed: Option<&Bed>, l: &Line, i: usize) -> [f32; 4] {
    let (a, b) = (i.saturating_sub(1), (i + 1).min(l.x.len() - 1)); let (tx, ty) = (l.x[b] - l.x[a], l.y[b] - l.y[a]); let n = or1(hyp(tx, ty)); let (nx, ny, x, y) = (ty / n, -tx / n, l.x[i], l.y[i]);
    let h = |x: f64, y: f64| t.drawn(bed, x, y, false); let at = h(x, y); let top = if l.g < 1300.0 { 0.345 } else { 0.3 }; let mut f = [0.0; 4];
    for (k, s) in [1.0, -1.0].into_iter().enumerate() { let g = |o: f64| h(x + nx * s * o, y + ny * s * o); let o = ballast::foot(at + top, g); f[2 * k] = o as f32; f[2 * k + 1] = (g(o) - at) as f32; }
    f
}
