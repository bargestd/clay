//! A chunk's buildings as solids for the game's collision (src/gen/collide.ts, part 0; 25 Dec 2026). Almost every one is its
//! footprint pulled straight up from its base to its top, as the plain shells are drawn (src/gen/buildings.ts). The ones
//! drawn open at the ground (stands, colonnades, arcades, canopies, bare frames) are solid as drawn: their own faces, picked
//! and simplified offline (tools/solids/bake.mjs, whose head has the file), stood here on the ground each was drawn on; and
//! above the height they close at (`cut`) the outline pulled up as before. The fuel stations are made from their rows, as
//! their layout draws them (wasm/accra-fuel), so a station moved or changed in the editor is solid where it stands.
//!
//! One call a chunk each; metres from the chunk's middle, heights absolute. What is walked on goes to the ground's pieces,
//! the rest to the buildings' (wasm/accra-phys statics.rs).
use crate::roads::collide::{Out, Tris};
use accra_fuel::frame::{Out as Faces, SOLID};
use accra_ground::js::hyp;
use accra_ground::GroundTerrain;
use earcut::Earcut;
use wasm_bindgen::prelude::*;

/// a face whose normal's up part is over this is walked on (roads/collide.rs COL_UP)
const UP: f64 = 0.7;
/// a building is the one a file's row names when its middle is within this of the row's (m; hero/chunk.ts OB_MATCH)
const MATCH: f64 = 3.0;
/// how deep a building's base stands under its lowest corner (m), and what a drawn base is let down with it from
const SUNK: f64 = 0.6;
const FOOT: f64 = -0.3;
/// numbers an edited building (`edits`): its number in the slice, 1 when it is only moved (else its outline or storeys were
/// changed: it is its outline again), its middle as the data has it, how far it was moved, its turn and its stretch
const EDIT: usize = 9;

type Height<'a> = &'a dyn Fn(f64, f64) -> f64;

/// a file's bytes read in order
struct Bytes<'a>(&'a [u8], usize);
impl<'a> Bytes<'a> {
    fn take(&mut self, n: usize) -> Option<&'a [u8]> { let b = self.0.get(self.1..self.1.checked_add(n)?)?; self.1 += n; Some(b) }
    fn u32(&mut self) -> Option<u32> { Some(u32::from_le_bytes(self.take(4)?.try_into().ok()?)) }
    fn f32(&mut self) -> Option<f64> { Some(f32::from_le_bytes(self.take(4)?.try_into().ok()?) as f64) }
    fn f64(&mut self) -> Option<f64> { Some(f64::from_le_bytes(self.take(8)?.try_into().ok()?)) }
    fn u16s(&mut self, n: usize) -> Option<Vec<u16>> {
        let v = self.take(n.checked_mul(2)?)?.as_chunks::<2>().0.iter().map(|b| u16::from_le_bytes(*b)).collect();
        self.1 = (self.1 + 3) & !3;
        Some(v)
    }
}

/// a part of an open building that stands on one ground
pub(crate) struct Part { at: [f64; 2], /** the box its ground is read by, and how */ on: [f64; 4], pub(crate) how: u32, v: Vec<u16>, pub(crate) i: Vec<u16>, walk: usize }
impl Part {
    /// other corners that stand on its ground (centimetres, as its own are)
    pub(crate) fn with(&self, v: Vec<u16>) -> Part { Part { at: self.at, on: self.on, how: self.how, v, i: Vec::new(), walk: 0 } }
}
pub(crate) struct Open { at: [f64; 2], pub(crate) cut: f64, pub(crate) top: f64, pub(crate) parts: Vec<Part> }

pub(crate) fn read(file: &[u8]) -> Option<Vec<Open>> {
    let mut b = Bytes(file, 0);
    if b.u32()? != 0x314c_4f53 { return None; }
    (0..b.u32()?).map(|_| {
        let (at, cut, top, n) = ([b.f64()?, b.f64()?], b.f32()?, b.f32()?, b.u32()?);
        b.u32()?;
        let parts = (0..n).map(|_| {
            let (at, on, how) = ([b.f64()?, b.f64()?], [b.f32()?, b.f32()?, b.f32()?, b.f32()?], b.u32()?);
            let (nv, walk, solid) = (b.u32()? as usize, b.u32()? as usize, b.u32()? as usize);
            let (v, i) = (b.u16s(nv * 3)?, b.u16s(walk + solid)?);
            i.iter().all(|&k| (k as usize) < nv).then_some(Part { at, on, how, v, i, walk })
        }).collect::<Option<Vec<_>>>()?;
        Some(Open { at, cut, top, parts })
    }).collect()
}

/// where a building was moved to in the editor, about its middle (src/gen/worldEdits.ts moveInPlace)
#[derive(Clone, Copy)]
pub(crate) struct Move { c: [f64; 2], d: [f64; 2], cos: f64, sin: f64, s: [f64; 2] }
impl Move {
    pub(crate) fn of(e: &[f64; EDIT]) -> Move { Move { c: [e[2], e[3]], d: [e[4], e[5]], cos: e[6].cos(), sin: e[6].sin(), s: [e[7], e[8]] } }
    fn at(&self, x: f64, y: f64) -> [f64; 2] {
        let (x, y) = ((x - self.c[0]) * self.s[0], (y - self.c[1]) * self.s[1]);
        [self.c[0] + self.d[0] + x * self.cos - y * self.sin, self.c[1] + self.d[1] + x * self.sin + y * self.cos]
    }
}

/// the middle of an outline by its area (src/gen/hero/outline.ts centroid)
pub(crate) fn centroid(r: &[[f64; 2]]) -> [f64; 2] {
    let (mut a, mut cx, mut cy) = (0.0, 0.0, 0.0);
    for (i, p) in r.iter().enumerate() {
        let q = r[(i + 1) % r.len()];
        let c = p[0] * q[1] - q[0] * p[1];
        a += c;
        cx += (p[0] + q[0]) * c;
        cy += (p[1] + q[1]) * c;
    }
    if a.abs() < 1e-9 { r[0] } else { [cx / (3.0 * a), cy / (3.0 * a)] }
}

/// the editor's changes to a chunk's buildings, EDIT numbers each
#[derive(Clone, Copy)]
pub(crate) struct Edits<'a>(pub(crate) &'a [f64]);
impl<'a> Edits<'a> {
    /// a building's, by its number in the slice
    pub(crate) fn of(self, b: usize) -> Option<&'a [f64; EDIT]> { self.0.as_chunks::<EDIT>().0.iter().find(|e| e[0] as usize == b) }
}

/// which building each open one is: the one whose middle, as the data has it, is nearest (its number in the slice, how far)
pub(crate) fn which(mids: &[[f64; 2]], [ox, oy]: [f64; 2], q: f64, rings: &[u8], len: &[u16], verts: &[i32], edits: Edits) -> Vec<(usize, f64)> {
    let mut is: Vec<(usize, f64)> = vec![(usize::MAX, MATCH); mids.len()];
    if mids.is_empty() { return is; }
    let (mut r, mut v) = (0usize, 0usize);
    let mut ring = Vec::new();
    for (b, &nr) in rings.iter().enumerate() {
        let n = len[r] as usize;
        if n >= 3 {
            let c = edits.of(b).map_or_else(|| {
                ring.clear();
                ring.extend(verts[v * 2..(v + n) * 2].as_chunks::<2>().0.iter().map(|p| [ox + p[0] as f64 * q, oy + p[1] as f64 * q]));
                centroid(&ring)
            }, |e| [e[2], e[3]]);
            for (k, at) in mids.iter().enumerate() {
                let d = hyp(at[0] - c[0], at[1] - c[1]);
                if d < is[k].1 { is[k] = (b, d); }
            }
        }
        for _ in 0..nr { v += len[r] as usize; r += 1; }
    }
    is
}

/// the ground an open building stands on: under its footprint's middle, and its lowest corner's
#[derive(Clone, Copy)]
pub(crate) struct Ground { pub(crate) mid: f64, low: f64 }
impl Ground {
    pub(crate) fn under(ring: &[[f64; 2]], height: Height) -> Ground {
        let c = centroid(ring);
        let mid = height(c[0], c[1]);
        Ground { mid, low: ring.iter().fold(mid, |m, p| m.min(height(p[0], p[1]))) }
    }
    /// where its outline starts: from `cut` up (one closed from the ground on goes down into it, as every closed building does)
    pub(crate) fn closes(&self, cut: f64) -> f64 { if cut < 0.1 { self.low - SUNK } else { self.mid + cut } }
}

/// a chunk's buildings as solids: one a worker, its buffers kept
#[wasm_bindgen]
pub struct ChunkSolids { o: [f64; 2], walk: Tris, solid: Tris, out: Out, open: Vec<Open>, earcut: Earcut<f64>, flat: Vec<[f64; 2]>, holes: Vec<u32>, tris: Vec<u32>, span: [u32; 6] }

impl Default for ChunkSolids { fn default() -> Self { ChunkSolids::new() } }

#[wasm_bindgen]
impl ChunkSolids {
    #[wasm_bindgen(constructor)]
    pub fn new() -> ChunkSolids {
        ChunkSolids { o: [0.0; 2], walk: Tris::default(), solid: Tris::default(), out: Out::default(), open: Vec::new(), earcut: Earcut::new(), flat: Vec::new(), holes: Vec::new(), tris: Vec::new(), span: [0; 6] }
    }

    /// the next chunk, its middle here; `file`: its open buildings (empty: it has none). How many (-1: not such a file)
    pub fn begin(&mut self, x: f64, y: f64, file: &[u8]) -> i32 {
        self.o = [x, y];
        self.walk.clear();
        self.solid.clear();
        let open = if file.is_empty() { Some(Vec::new()) } else { read(file) };
        let n = open.as_ref().map_or(-1, |o| o.len() as i32);
        self.open = open.unwrap_or_default();
        n
    }

    /// The chunk's buildings: a number each of `kind` (the pack's type), `h` and `minh` (dm), `rings` and `skip` (1: left
    /// out), the rings' lengths and their corners (`quant` metres from the chunk's middle, as they stand now); `edits`: the
    /// ones the editor changed (EDIT)
    #[allow(clippy::too_many_arguments)]
    pub fn buildings(&mut self, g: &GroundTerrain, quant: f64, kind: &[u8], h: &[u16], minh: &[u16], rings: &[u8], len: &[u16], verts: &[i32], skip: &[u8], edits: &[f64]) {
        g.with(|t| self.lay(&|x, y| t.height_at(x, y), quant, kind, h, minh, rings, len, verts, skip, edits));
    }

    /// The fuel stations whose canopies stand in the chunk (src/fuel/row.ts)
    pub fn stations(&mut self, g: &GroundTerrain, rows: &[f64]) {
        g.with(|t| accra_fuel::lay(&accra_fuel::station::read(rows), &|x, y| t.height_at(x, y), &mut Pieces { o: self.o, walk: &mut self.walk, solid: &mut self.solid }));
    }

    /// everything as pieces (roads/collide.rs Out): where the pieces' rows, the corners and the indices lie, each with how
    /// many numbers
    pub fn finish(&mut self) -> *const u32 {
        let ChunkSolids { walk, solid, out, span, .. } = self;
        out.clear();
        out.lay(walk, 0);
        out.lay(solid, 1);
        *span = out.span();
        span.as_ptr()
    }
}

impl ChunkSolids {
    #[allow(clippy::too_many_arguments)]
    fn lay(&mut self, height: Height, q: f64, kind: &[u8], h: &[u16], minh: &[u16], rings: &[u8], len: &[u16], verts: &[i32], skip: &[u8], edits: &[f64]) {
        let ChunkSolids { o, walk, solid, open, earcut, flat, holes, tris, .. } = self;
        let [ox, oy] = *o;
        let edits = Edits(edits);
        let is = which(&open.iter().map(|o| o.at).collect::<Vec<_>>(), *o, q, rings, len, verts, edits);
        let (mut r, mut v) = (0usize, 0usize);
        for b in 0..kind.len() {
            let (r0, v0, nr) = (r, v, rings[b] as usize);
            for _ in 0..nr { v += len[r] as usize; r += 1; }
            let n0 = len[r0] as usize;
            if skip[b] != 0 || n0 < 3 { continue; }
            let hgt = (h[b] as f64 / 10.0).max(2.5);
            let low = minh[b] as f64 / 10.0;
            // the outer ring decides the base and the top, as buildings.ts does: the ground under the corners' mean for the
            // datum, the lowest corner for the base
            let outer = verts[v0 * 2..(v0 + n0) * 2].as_chunks::<2>().0;
            let (mut sx, mut sy) = (0.0, 0.0);
            for p in outer { sx += p[0] as f64 * q; sy += p[1] as f64 * q; }
            let g = height(ox + sx / n0 as f64, oy + sy / n0 as f64);
            let mut gmin = g;
            for p in outer { gmin = gmin.min(height(ox + p[0] as f64 * q, oy + p[1] as f64 * q)); }
            let mut yt = g + hgt.max(low + 0.5);
            let mut yb = if kind[b] == 13 { yt - 0.6 } else if low > 0.0 { g + low } else { gmin - SUNK };
            // drawn open at the ground: as drawn, and its outline only from where it closes (one the editor gave another
            // outline or other storeys is built anew on them: its outline from the ground, as it was)
            let ed = edits.of(b);
            if let Some(op) = open.iter().zip(&is).find(|(_, i)| i.0 == b).map(|x| x.0).filter(|_| ed.is_none_or(|e| e[1] == 1.0)) {
                let mv = ed.map(Move::of);
                let ring: Vec<[f64; 2]> = outer.iter().map(|p| [ox + p[0] as f64 * q, oy + p[1] as f64 * q]).collect();
                let on = Ground::under(&ring, height);
                for p in &op.parts { place(p, &stand(p, mv, on, *o, height), walk, solid); }
                if op.cut <= 0.0 { continue; }
                yb = on.closes(op.cut);
                yt = on.mid + op.top.max(op.cut + 0.5);
            }
            // walls round every ring (courtyards too), the roof over the outer ring less its holes
            holes.clear();
            flat.clear();
            let mut at = v0;
            for (k, &n) in len[r0..r0 + nr].iter().enumerate() {
                let n = n as usize;
                if k > 0 { holes.push(flat.len() as u32); }
                let first = solid.len();
                for p in verts[at * 2..(at + n) * 2].as_chunks::<2>().0 {
                    let (e, nn) = (p[0] as f64 * q, p[1] as f64 * q);
                    flat.push([e, nn]);
                    solid.add(e, nn, yb);
                    solid.add(e, nn, yt);
                }
                for k in 0..n as u32 {
                    let (a, c) = (first + 2 * k, first + 2 * ((k + 1) % n as u32));
                    solid.tri(a, c, c + 1);
                    solid.tri(a, c + 1, a + 1);
                }
                at += n;
            }
            earcut.earcut(flat.iter().copied(), holes, tris);
            if tris.is_empty() { continue; }
            let top = solid.len();
            for p in flat.iter() { solid.add(p[0], p[1], yt); }
            for t in tris.as_chunks::<3>().0 { solid.tri(top + t[0], top + t[2], top + t[1]); }
        }
    }
}

/// a part's corners stood on its ground: east, north from `o`, up
pub(crate) fn stand(p: &Part, mv: Option<Move>, on: Ground, o: [f64; 2], height: Height) -> Vec<[f64; 3]> {
    let to = |x: f64, y: f64| mv.map_or([x, y], |m| m.at(x, y));
    let [x0, y0, x1, y1] = p.on;
    let ground = match p.how {
        3 => on.mid,
        // (each corner on the terrain under it: landmark.rs, draped)
        4 => 0.0,
        0 => { let q = to(p.at[0] + x0, p.at[1] + y0); height(q[0], q[1]) }
        how => {
            // (under the box's corners and middle: landmark.rs stand)
            let s = [(0.0, 0.0), (1.0, 0.0), (0.0, 1.0), (1.0, 1.0), (0.5, 0.5)].map(|(a, b)| { let q = to(p.at[0] + x0 + (x1 - x0) * a, p.at[1] + y0 + (y1 - y0) * b); height(q[0], q[1]) });
            if how == 1 { s.iter().copied().fold(f64::INFINITY, f64::min) } else { s.iter().sum::<f64>() / 5.0 }
        }
    };
    p.v.as_chunks::<3>().0.iter().map(|c| {
        let [x, y, z] = c.map(|k| k as i16 as f64 / 100.0);
        let q = to(p.at[0] + x, p.at[1] + y);
        // (a drawn base goes down with the footprint's lowest corner)
        [q[0] - o[0], q[1] - o[1], match p.how { 3 if z <= FOOT => on.low - SUNK, 4 => height(q[0], q[1]) + z, _ => ground + z }]
    }).collect()
}

/// a part of an open building as solids
fn place(p: &Part, v: &[[f64; 3]], walk: &mut Tris, solid: &mut Tris) {
    for (list, out) in [(&p.i[..p.walk], walk), (&p.i[p.walk..], solid)] {
        let mut at = vec![u32::MAX; v.len()];
        for &k in list {
            let m = &mut at[k as usize];
            if *m == u32::MAX { let q = v[k as usize]; *m = out.add(q[0], q[1], q[2]); }
            out.i.push(*m);
        }
    }
}

/// faces laid by which way they look: what is walked on, and the rest (city metres in)
struct Pieces<'a> { o: [f64; 2], walk: &'a mut Tris, solid: &'a mut Tris }
impl Faces for Pieces<'_> {
    const LEVEL: u8 = SOLID;
    fn face(&mut self, c: &[[f64; 3]], _: [f64; 4]) {
        let e = |i: usize, k: usize| c[i][k] - c[0][k];
        let n = [e(1, 1) * e(2, 2) - e(1, 2) * e(2, 1), e(1, 2) * e(2, 0) - e(1, 0) * e(2, 2), e(1, 0) * e(2, 1) - e(1, 1) * e(2, 0)];
        let l = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt();
        if l < 1e-6 { return; }
        let out = if n[2] / l > UP { &mut *self.walk } else { &mut *self.solid };
        let o = self.o;
        let at: Vec<u32> = c.iter().map(|p| out.add(p[0] - o[0], p[1] - o[1], p[2])).collect();
        for k in 1..at.len() - 1 { out.tri(at[0], at[k], at[k + 1]); }
    }
}
