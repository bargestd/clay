//! The plain shells of Low and Medium (src/gen/buildings.ts; Rust since 25 Dec 2026, bit for bit): each building its
//! footprint pulled up from its lowest corner, facade numbers in metres (u along the wall, v above the ground), courtyards
//! kept, a flat roof or on a near-rectangular house a hipped, gabled or pyramidal one, the tagged shapes and colours kept.
//!
//! And the buildings open at the ground (solids.rs), which on those presets are such a block from afar and drawn open near
//! the camera (Quality.openNear; src/gen/opens.ts). Two meshes a chunk:
//!  - its own, the open buildings' blocks first in the index (`head` of it), so it can be drawn without them;
//!  - near ones, a mesh for the chunks that have any: the same blocks again (the colour's fourth byte 0) and the open forms
//!    (255), the one dithered into the other by distance (src/render/materials.ts). An open form is what is solid there: the
//!    building's parts in the colours of its model (tools/solids, paint.rs), its block from the height it closes at up, and
//!    the fuel stations in their brands' colours (stations.rs).
use crate::roads::line::{hash32, rand01};
use crate::solids::{read, stand, which, Edits, Ground, Move, Open};
use crate::stations::{Faces, Paint};
use accra_ground::js::hyp;
use accra_ground::GroundTerrain;
use earcut::Earcut;
use wasm_bindgen::prelude::*;

/// the facade number that says a face has no windows, and the height that says it is not darkened at its foot
const BLIND: f64 = 10000.0;
const PLAIN: f64 = -1.0;
type Rgb = [u8; 3];

/// the pack's types (common.py BTYPE), roof shapes and materials
mod kind { pub const KIOSK: u8 = 4; pub const INDUSTRIAL: u8 = 5; pub const CHURCH: u8 = 6; pub const MOSQUE: u8 = 7; pub const SHED: u8 = 12; pub const ROOF: u8 = 13; pub const CONSTRUCTION: u8 = 14; }
const FLAT: u8 = 1;
const GABLED: u8 = 2;
const HIPPED: u8 = 3;
const PYRAMIDAL: u8 = 4;
const HALF_HIPPED: u8 = 7;
const METAL: u8 = 1;
const TILE: u8 = 3;

/// what `mark` says of a building: left out; its block goes with the open ones (a fuel station's canopy stands there); its
/// walls' and its roof's colours are the editor's
const SKIP: u8 = 1;
const UNDER: u8 = 2;
const WALLS_SET: u8 = 4;
const ROOF_SET: u8 = 8;
/// numbers a row of `opens`: a middle, the walls' and the roof's colours (RGB565; -1 none of its own, -2 nothing is drawn),
/// and the height it closes at (0: open all the way up; below nought: and its model has no windows, so its block has none)
const ROW: usize = 5;
/// a near mesh's fourth colour byte on the open forms (0 on the closed blocks), and how much less for each layer a face lies on:
/// the simplified solids press a stripe and its beam into one plane, so the shader draws the upper one nearer (materials.ts)
const OPEN: u8 = 255;
const LAYER: u8 = 40;
/// numbers a pane: whose ground it stands on, its colour (RGB565), four corners (paint.rs)
const PANE_WORDS: usize = 14;

#[derive(Default)]
struct Mesh { pos: Vec<f32>, uv: Vec<f32>, col: Vec<u8>, idx: Vec<u32>, short: Vec<u16>, lo: [f64; 3], hi: [f64; 3],
    /// near meshes: the colour's fourth byte, and each corner's building's box (steps of 2 m, the city is 58 km across:
    /// west, north, east, south, as the scene has them), so a building fades as one (src/render/materials.ts)
    flag: Option<u8>, around: Vec<i16> }
impl Mesh {
    fn begin(&mut self, near: bool) {
        self.pos.clear(); self.uv.clear(); self.col.clear(); self.idx.clear(); self.short.clear(); self.around.clear();
        self.lo = [f64::INFINITY; 3];
        self.hi = [f64::NEG_INFINITY; 3];
        self.flag = near.then_some(0);
    }
    fn len(&self) -> u32 { (self.pos.len() / 3) as u32 }
    /// a corner: east, up, south
    fn vert(&mut self, p: [f64; 3], u: f64, v: f64, c: Rgb) -> u32 {
        let k = self.len();
        self.pos.extend(p.map(|x| x as f32));
        self.uv.extend([u as f32, v as f32]);
        self.col.extend(c);
        self.col.extend(self.flag);
        for (k, &x) in p.iter().enumerate() {
            if x < self.lo[k] { self.lo[k] = x; }
            if x > self.hi[k] { self.hi[k] = x; }
        }
        k
    }
    /// a near mesh: the corners since the last call are one building's
    fn whole(&mut self) {
        let from = self.around.len() / 4;
        let b = self.pos.as_chunks::<3>().0[from..].iter().fold([f32::MAX, f32::MAX, f32::MIN, f32::MIN], |b, p| [b[0].min(p[0]), b[1].min(p[2]), b[2].max(p[0]), b[3].max(p[2])]);
        let b = [(b[0] / 2.0).floor() as i16, (b[1] / 2.0).floor() as i16, (b[2] / 2.0).ceil() as i16, (b[3] / 2.0).ceil() as i16];
        for _ in from..self.len() as usize { self.around.extend(b); }
    }
    #[inline]
    fn at(&self, k: u32) -> [f64; 3] { let o = k as usize * 3; [self.pos[o] as f64, self.pos[o + 1] as f64, self.pos[o + 2] as f64] }
    /// a roof's triangle, wound to face up
    fn up(&mut self, a: u32, b: u32, c: u32) {
        let (p, q, r) = (self.at(a), self.at(b), self.at(c));
        let y = (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]);
        self.idx.extend(if y >= 0.0 { [a, b, c] } else { [a, c, b] });
    }
    /// an upright triangle, wound to face away from (cx, cz)
    fn out(&mut self, a: u32, b: u32, c: u32, cx: f64, cz: f64) {
        let (p, q, r) = (self.at(a), self.at(b), self.at(c));
        let (u, w) = ([q[0] - p[0], q[1] - p[1], q[2] - p[2]], [r[0] - p[0], r[1] - p[1], r[2] - p[2]]);
        let (nx, nz) = (u[1] * w[2] - u[2] * w[1], u[0] * w[1] - u[1] * w[0]);
        let (mx, mz) = ((p[0] + q[0] + r[0]) / 3.0 - cx, (p[2] + q[2] + r[2]) / 3.0 - cz);
        self.idx.extend(if nx * mx + nz * mz >= 0.0 { [a, b, c] } else { [a, c, b] });
    }
}

/// the colours a building's are picked from (src/gen/palettes.ts, its only copy) and a tagged colour's bytes
struct Colours { list: Vec<Vec<Rgb>>, lut: Vec<u8> }
impl Colours {
    /// (the lists' order: src/gen/buildings.ts kernel)
    const CONTAINER: usize = 0;
    const INDUSTRIAL: usize = 1;
    const WORSHIP: usize = 2;
    const TALL: usize = 3;
    const WALLS: usize = 4;
    const TILE: usize = 5;
    const METAL: usize = 6;
    const CONCRETE: usize = 7;
    fn pick(&self, list: usize, r: f64) -> Rgb { let l = &self.list[list]; l[(r * l.len() as f64) as usize] }
    fn tag(&self, c: u16) -> Rgb { let c = c as usize; [self.lut[c >> 11 & 31], self.lut[32 + (c >> 5 & 63)], self.lut[c & 31]] }
}

/// the pack's columns of a chunk's buildings, as they stand now
#[derive(Clone, Copy)]
struct Pack<'a> { quant: f64, kind: &'a [u8], h: &'a [u16], minh: &'a [u16], rings: &'a [u8], len: &'a [u16], verts: &'a [i32], flags: &'a [u8], key: &'a [u32], roof: &'a [u8], col: &'a [u16], rcol: &'a [u16], mark: &'a [u8] }

/// how a building's block is drawn: its colours and windows where they are not its own, and where its walls start and end
/// (absolute): over an open ground floor, up to the roof its solids end at, which can be far under its height on record
#[derive(Clone, Copy, Default)]
struct How { wall: Option<Rgb>, roof: Option<Rgb>, blind: bool, over: Option<[f64; 2]> }

type Height<'a> = &'a dyn Fn(f64, f64) -> f64;

/// one a worker, its buffers kept
#[wasm_bindgen]
pub struct PlainShells { o: [f64; 2], near: bool, c: Colours, m: Mesh, head: u32, heads: Vec<u32>, built: u32, ring: Vec<[f64; 2]>, hole: Vec<[f64; 2]>, flat: Vec<[f64; 2]>, holes: Vec<u32>, tris: Vec<u32>, earcut: Earcut<f64>, span: [u32; 13] }

#[wasm_bindgen]
impl PlainShells {
    /// `counts`: how many colours each list has, `colours`: theirs one after another; `lut`: the 32 levels of a tagged
    /// colour's red and blue, then the 64 of its green
    #[wasm_bindgen(constructor)]
    pub fn new(colours: &[u8], counts: &[u8], lut: &[u8]) -> PlainShells {
        let mut c = colours.as_chunks::<3>().0.iter().copied();
        PlainShells { o: [0.0; 2], near: false, c: Colours { list: counts.iter().map(|&n| c.by_ref().take(n as usize).collect()).collect(), lut: lut.to_vec() }, m: Mesh::default(), head: 0, heads: Vec::new(), built: 0,
            ring: Vec::new(), hole: Vec::new(), flat: Vec::new(), holes: Vec::new(), tris: Vec::new(), earcut: Earcut::new(), span: [0; 13] }
    }

    /// a chunk's mesh, its middle here; `near`: its open buildings' and stations' near one
    pub fn begin(&mut self, x: f64, y: f64, near: bool) {
        self.o = [x, y];
        self.near = near;
        self.m.begin(near);
        self.head = 0;
        self.heads.clear();
        self.built = 0;
    }

    /// The chunk's buildings: the pack's columns (solids.rs `buildings` has the first), `mark` (SKIP and the others),
    /// `opens` the chunk's open buildings (ROW), `edits` as solids.rs has them; for a near mesh the chunk's solids file and
    /// its triangles' colours (RGB565 each). -1: a file that is not one
    #[allow(clippy::too_many_arguments)]
    pub fn buildings(&mut self, g: &GroundTerrain, quant: f64, kind: &[u8], h: &[u16], minh: &[u16], rings: &[u8], len: &[u16], verts: &[i32],
        flags: &[u8], key: &[u32], roof: &[u8], col: &[u16], rcol: &[u16], mark: &[u8], opens: &[f64], edits: &[f64], file: &[u8], paint: &[u16]) -> i32 {
        let p = Pack { quant, kind, h, minh, rings, len, verts, flags, key, roof, col, rcol, mark };
        let forms = if file.is_empty() { Some(Vec::new()) } else { read(file) };
        let bad = forms.is_none();
        g.with(|t| self.lay(&|x, y| t.height_at(x, y), p, opens.as_chunks::<ROW>().0, Edits(edits), &forms.unwrap_or_default(), paint));
        if bad { -1 } else { self.built as i32 }
    }

    /// The fuel stations whose canopies stand in the chunk (a near mesh's): stations.rs's rows, and their colours
    /// (src/gen/opens.ts stationPaint)
    pub fn stations(&mut self, g: &GroundTerrain, rows: &[f64], paint: &[f64]) {
        self.m.flag = self.near.then_some(OPEN);
        let mut to = Draw { m: &mut self.m, g: 0.0, row: paint, own: [[0; 3]; Paint::OWN], bands: Vec::new(), panels: Vec::new(), edge: Vec::new(), blade: Blade::default(), c: [0; 3] };
        g.with(|t| crate::stations::lay(rows, &|x, y| t.height_at(x, y), &mut to));
        self.m.whole();
    }

    /// Where the mesh lies: the positions, the facade numbers, the colours (three bytes a corner, four in a near mesh) and
    /// the indices, each with how many numbers; whether those are 16 bits; how many of them are the open buildings' blocks;
    /// how many buildings; and a near mesh's boxes, four numbers a corner
    pub fn finish(&mut self) -> *const u32 {
        let m = &mut self.m;
        let short = m.len() < 65536;
        if short { m.short.extend(m.idx.iter().map(|&k| k as u16)); }
        let at = if short { m.short.as_ptr() as u32 } else { m.idx.as_ptr() as u32 };
        self.span = [m.pos.as_ptr() as u32, m.pos.len() as u32, m.uv.as_ptr() as u32, m.uv.len() as u32, m.col.as_ptr() as u32, m.col.len() as u32, at, m.idx.len() as u32, short as u32, self.head, self.built, m.around.as_ptr() as u32, m.around.len() as u32];
        self.span.as_ptr()
    }
    /// the buildings whose blocks come first, by their numbers in the slice
    pub fn heads(&self) -> Vec<u32> { self.heads.clone() }
    /// the box round it: east, up, south, the least and the most
    pub fn bounds(&self) -> Vec<f32> { self.m.lo.iter().chain(&self.m.hi).map(|&x| x as f32).collect() }
}

impl PlainShells {
    fn lay(&mut self, height: Height, p: Pack, opens: &[[f64; ROW]], edits: Edits, forms: &[Open], paint: &[u16]) {
        // which building each open one is
        let mids: Vec<[f64; 2]> = opens.iter().map(|r| [r[0], r[1]]).collect();
        let is = which(&mids, self.o, p.quant, p.rings, p.len, p.verts, edits);
        // (one the editor gave another outline or other storeys is built anew on them: a block like any other)
        let open = |b: usize| is.iter().position(|i| i.0 == b).filter(|_| edits.of(b).is_none_or(|e| e[1] == 1.0));
        // where each form's triangles' colours start
        let mut at = 0;
        let first: Vec<usize> = forms.iter().map(|f| { let k = at; at += f.parts.iter().map(|p| p.i.len() / 3).sum::<usize>(); k }).collect();
        // and each one's panes, after the colours and the layers: how many, then theirs
        let mut to = at + at.div_ceil(8);
        let panes: Vec<&[[u16; PANE_WORDS]]> = forms.iter().map(|_| {
            let n = paint.get(to).copied().unwrap_or(0) as usize * PANE_WORDS;
            let l = paint.get(to + 1..to + 1 + n).unwrap_or(&[]);
            to += 1 + n;
            l.as_chunks::<PANE_WORDS>().0
        }).collect();
        // the open ones' blocks first, then (not in a near mesh) all the others
        for rest in [false, true] {
            if rest { self.head = self.m.idx.len() as u32; if self.near { break; } }
            let (mut r, mut v) = (0usize, 0usize);
            for b in 0..p.kind.len() {
                let (r0, v0) = (r, v);
                for _ in 0..p.rings[b] { v += p.len[r] as usize; r += 1; }
                if p.mark[b] & SKIP != 0 { continue; }
                let k = open(b);
                if (k.is_none() && p.mark[b] & UNDER == 0) != rest { continue; }
                if !rest { self.heads.push(b as u32); }
                let Some(k) = k else {
                    self.block(height, p, b, r0, v0, How::default());
                    if self.near { self.m.whole(); }
                    continue;
                };
                let [_, _, wall, roof, closes] = opens[k];
                // (nothing is drawn there on the other presets: the map has a house on a parade ground)
                if wall == -2.0 { continue; }
                let set = |v: f64, by: u8| (v >= 0.0 && p.mark[b] & by == 0).then(|| self.c.tag(v as u16));
                let cut = forms.get(k).map(|f| [f.cut, f.top]);
                let mut how = How { wall: set(wall, WALLS_SET), roof: set(roof, ROOF_SET), blind: closes < 0.0, over: None };
                self.block(height, p, b, r0, v0, how);
                // (a file older than the table: the block stays)
                let (Some(f), Some([cut, top])) = (forms.get(k), cut) else { if self.near { self.m.whole(); } continue };
                let mv = edits.of(b).map(Move::of);
                let ring: Vec<[f64; 2]> = p.verts[v0 * 2..(v0 + p.len[r0] as usize) * 2].as_chunks::<2>().0.iter().map(|c| [self.o[0] + c[0] as f64 * p.quant, self.o[1] + c[1] as f64 * p.quant]).collect();
                let on = Ground::under(&ring, height);
                self.parts(f, mv, on, height, paint, first[k], at);
                self.m.flag = Some(OPEN);
                self.panes(f, panes[k], mv, on, height);
                // (its windows are the model's own there)
                how.blind = true;
                if cut > 0.0 { how.over = Some([on.closes(cut), on.mid + top.max(cut + 0.5)]); self.block(height, p, b, r0, v0, how); }
                self.m.flag = Some(0);
                self.m.whole();
            }
        }
    }

    /// an open building's own faces, each in its colour (`paint`: the chunk's `all` triangles' colours, 0 not drawn, then two bits each, how many
    /// layers it lies on; its own from `k` on)
    #[allow(clippy::too_many_arguments)]
    fn parts(&mut self, f: &Open, mv: Option<Move>, on: Ground, height: Height, paint: &[u16], mut k: usize, all: usize) {
        for p in &f.parts {
            // (in the city's metres, as the blocks are; the collision has them from the chunk's middle)
            let v = stand(p, mv, on, [0.0, 0.0], height);
            // (a corner drawn already in this colour: a list for each of the part's, few long)
            let (mut last, mut made) = (vec![u32::MAX; v.len()], Vec::<((u16, u8), u32, u32)>::new());
            for t in p.i.as_chunks::<3>().0 {
                let rank = (paint.get(all + k / 8).copied().unwrap_or(0) >> (k % 8 * 2) & 3) as u8;
                // (paving laid on the terrain has corners many metres apart, and Low's own terrain came up through it between them)
                let rank = if p.how == 4 { (rank + 2).min(3) } else { rank };
                let c = (paint.get(k).copied().unwrap_or(0xa514), rank);
                k += 1;
                // (a torn-off corner of a lawn: solid, not drawn. paint.rs)
                if c.0 == 0 { continue; }
                self.m.flag = Some(OPEN - LAYER * rank);
                for &k in t {
                    let k = k as usize;
                    let mut at = last[k];
                    while at != u32::MAX && made[at as usize].0 != c { at = made[at as usize].2; }
                    let id = if at != u32::MAX { made[at as usize].1 } else {
                        let id = self.m.vert([v[k][0], v[k][2], -v[k][1]], BLIND, v[k][2] - on.mid, self.c.tag(c.0));
                        made.push((c, id, last[k]));
                        last[k] = made.len() as u32 - 1;
                        id
                    };
                    self.m.idx.push(id);
                }
            }
        }
    }

    /// an open building's panes, each four corners (three: the last twice), on the ground of the part they are in
    fn panes(&mut self, f: &Open, list: &[[u16; PANE_WORDS]], mv: Option<Move>, on: Ground, height: Height) {
        self.m.flag = Some(OPEN - LAYER * 3);
        for (k, p) in f.parts.iter().enumerate() {
            let own: Vec<&[u16; PANE_WORDS]> = list.iter().filter(|q| q[0] as usize == k).collect();
            if own.is_empty() { continue; }
            let at = stand(&p.with(own.iter().flat_map(|q| q[2..].iter().copied()).collect()), mv, on, [0.0, 0.0], height);
            for (l, q) in own.iter().zip(at.as_chunks::<4>().0) {
                let c = self.c.tag(l[1]);
                let i = q.map(|v| self.m.vert([v[0], v[2], -v[1]], BLIND, v[2] - on.mid, c));
                self.m.idx.extend([i[0], i[1], i[2]]);
                if q[3] != q[2] { self.m.idx.extend([i[0], i[2], i[3]]); }
            }
        }
    }

    /// a building's footprint pulled up, with its roof
    fn block(&mut self, height: Height, p: Pack, b: usize, r0: usize, v0: usize, how: How) {
        let PlainShells { o: [ox, oy], c: colours, m, ring, hole, flat, holes, tris, earcut, built, .. } = self;
        let (ox, oy, q, nr) = (*ox, *oy, p.quant, p.rings[b] as usize);
        let (oqx, oqy) = (accra_ground::js::jround(ox / q), accra_ground::js::jround(oy / q));
        let at = |v: usize| [ox + p.verts[v * 2] as f64 * q, oy + p.verts[v * 2 + 1] as f64 * q];
        let src = p.flags[b] & 3;
        let seed = if src == 2 {
            hash32(((oqx + p.verts[v0 * 2] as f64) as i64 as u32).wrapping_mul(73856093) ^ ((oqy + p.verts[v0 * 2 + 1] as f64) as i64 as u32).wrapping_mul(19349663))
        } else { hash32(p.key[b] ^ (src as u32 + 1).wrapping_mul(0x9e37_79b9)) };
        let kind = p.kind[b];
        let hgt = (p.h[b] as f64 / 10.0).max(2.5);
        let minh = p.minh[b] as f64 / 10.0;
        let (shape, material) = (p.roof[b] & 15, p.roof[b] >> 4);

        // the outer ring, anticlockwise (x east, y north)
        let n0 = p.len[r0] as usize;
        if !(3..=1024).contains(&n0) { return; }
        ring.clear();
        let (mut sx, mut sy) = (0.0, 0.0);
        for k in 0..n0 { let c = at(v0 + k); sx += c[0]; sy += c[1]; ring.push(c); }
        let twice = |r: &[[f64; 2]]| { let mut a = 0.0; for (k, c) in r.iter().enumerate() { let d = r[(k + 1) % r.len()]; a += c[0] * d[1] - d[0] * c[1]; } a };
        let area2 = twice(ring);
        if area2 < 0.0 { ring.reverse(); }
        let area = area2.abs() / 2.0;
        let (cx, cy) = (sx / n0 as f64, sy / n0 as f64);

        // the ground: under the corners' mean for the facade's datum, the lowest corner for the base, so no slope shows a gap
        let g = height(cx, cy);
        let mut gmin = g;
        for c in ring.iter() { gmin = gmin.min(height(c[0], c[1])); }
        let mut yt = g + hgt.max(minh + 0.5);
        let yb = match how.over {
            Some([y, to]) => { yt = to; y }
            None => if kind == kind::ROOF { yt - 0.6 } else if minh > 0.0 { g + minh } else { gmin - 0.6 },
        };

        // its colours
        let r2 = rand01(seed, 2);
        let blind = how.blind || matches!(kind, kind::KIOSK | kind::INDUSTRIAL | kind::SHED | kind::ROOF | kind::CONSTRUCTION);
        let wall = how.wall.unwrap_or_else(|| {
            let r1 = rand01(seed, 1);
            if p.flags[b] >> 6 & 1 != 0 { return colours.tag(p.col[b]); }
            colours.pick(match kind { kind::KIOSK => Colours::CONTAINER, kind::INDUSTRIAL => Colours::INDUSTRIAL, kind::CHURCH | kind::MOSQUE => Colours::WORSHIP, _ if hgt > 20.0 => Colours::TALL, _ => Colours::WALLS }, r1)
        });

        // the walls: the outer ring and the courtyards' (clockwise, so they face into the courtyard)
        let mut rv = v0;
        for r in 0..nr {
            let n = p.len[r0 + r] as usize;
            if r > 0 {
                hole.clear();
                hole.extend((0..n).map(|k| at(rv + k)));
                if twice(hole) > 0.0 { hole.reverse(); }
            }
            let rx: &[[f64; 2]] = if r > 0 { hole } else { ring };
            let w0 = m.len();
            let mut u = if blind { BLIND } else { 0.0 };
            for k in 0..=n {
                let c = rx[k % n];
                if k > 0 { let d = rx[k - 1]; u += hyp(c[0] - d[0], c[1] - d[1]); }
                m.vert([c[0], yb, -c[1]], u, yb - g, wall);
                m.vert([c[0], yt, -c[1]], u, yt - g, wall);
            }
            for k in 0..n as u32 {
                let b0 = w0 + 2 * k;
                m.idx.extend([b0, b0 + 2, b0 + 3, b0, b0 + 3, b0 + 1]);
            }
            rv += n;
        }

        // the roof
        let rect = n0 == 4 && nr == 1 && near_rect(ring);
        let style = match shape {
            // (what is drawn over that roof is among the solids)
            _ if !rect || how.over.is_some() => FLAT,
            GABLED | PYRAMIDAL => shape,
            HIPPED | HALF_HIPPED => HIPPED,
            0 if hgt <= 7.5 && (15.0..=400.0).contains(&area) && kind != kind::INDUSTRIAL && kind != kind::ROOF => if r2 < 0.62 { HIPPED } else { GABLED },
            _ => FLAT,
        };
        let roof = how.roof.unwrap_or_else(|| {
            if p.flags[b] >> 5 & 1 != 0 { colours.tag(p.rcol[b]) }
            else if material == TILE { colours.pick(Colours::TILE, r2) }
            else if style != FLAT || material == METAL || kind == kind::KIOSK || kind == kind::SHED { colours.pick(Colours::METAL, rand01(seed, 3)) }
            else { colours.pick(Colours::CONCRETE, r2) }
        });
        // (over an open ground floor its underside too)
        for (y, c) in [(style == FLAT).then_some((yt, roof)), how.over.map(|[y, _]| (y, wall))].into_iter().flatten() {
            flat.clear();
            holes.clear();
            let base = m.len();
            for c0 in ring.iter() { flat.push(*c0); m.vert([c0[0], y, -c0[1]], if y == yt { 0.0 } else { BLIND }, y - g, c); }
            let mut rv = v0 + n0;
            for r in 1..nr {
                holes.push(flat.len() as u32);
                let n = p.len[r0 + r] as usize;
                for k in 0..n { let c0 = at(rv + k); flat.push(c0); m.vert([c0[0], y, -c0[1]], if y == yt { 0.0 } else { BLIND }, y - g, c); }
                rv += n;
            }
            earcut.earcut(flat.iter().copied(), holes, tris);
            for t in tris.as_chunks::<3>().0 { m.up(base + t[0], base + t[1], base + t[2]); }
        }
        if style != FLAT { pitched(m, style, ring, yt, g, roof, wall, cx, cy); }
        *built += 1;
    }
}

#[allow(clippy::too_many_arguments)]
fn pitched(m: &mut Mesh, style: u8, rg: &[[f64; 2]], yt: f64, g: f64, roof: Rgb, wall: Rgb, cx: f64, cy: f64) {
    let len = |a: usize, b: usize| hyp(rg[b][0] - rg[a][0], rg[b][1] - rg[a][1]);
    // q0 -> q1 is a long side
    let o = if len(0, 1) >= len(1, 2) { 0 } else { 1 };
    let qd = |k: usize| (k + o) % 4;
    let l = (len(qd(0), qd(1)) + len(qd(2), qd(3))) / 2.0;
    let w = (len(qd(1), qd(2)) + len(qd(3), qd(0))) / 2.0;
    let (mut ux, mut uy) = (rg[qd(1)][0] - rg[qd(0)][0], rg[qd(1)][1] - rg[qd(0)][1]);
    let ul = accra_ground::js::or1(hyp(ux, uy));
    ux /= ul;
    uy /= ul;
    // (about 12 degrees: Accra's low metal sheets)
    let rh = (w * 0.21).max(0.7).min(2.2);
    let mut top = |x: f64, z: f64, y: f64| m.vert([x, y, z], 0.0, yt - g, roof);
    let qi: [u32; 4] = std::array::from_fn(|k| top(rg[qd(k)][0], -rg[qd(k)][1], yt));
    if style == PYRAMIDAL {
        let apex = top(cx, -cy, yt + rh * 1.15);
        for k in 0..4 { m.up(qi[k], qi[(k + 1) % 4], apex); }
        return;
    }
    if style == HIPPED {
        let rl = (l / 2.0 - w / 2.0).max(0.0);
        let ra = top(cx - ux * rl, -(cy - uy * rl), yt + rh);
        let rb = top(cx + ux * rl, -(cy + uy * rl), yt + rh);
        for [a, b, c] in [[qi[0], qi[1], rb], [qi[0], rb, ra], [qi[1], qi[2], rb], [qi[2], qi[3], ra], [qi[2], ra, rb], [qi[3], qi[0], ra]] { m.up(a, b, c); }
        return;
    }
    // gabled: the ridge its whole length, the gables in the walls' colour (no windows)
    let mid = |a: usize, c: usize| [(rg[a][0] + rg[c][0]) / 2.0, (rg[a][1] + rg[c][1]) / 2.0];
    let ([ax, ay], [bx, by]) = (mid(qd(3), qd(0)), mid(qd(1), qd(2)));
    let ra = top(ax, -ay, yt + rh);
    let rb = top(bx, -by, yt + rh);
    for [a, b, c] in [[qi[0], qi[1], rb], [qi[0], rb, ra], [qi[2], qi[3], ra], [qi[2], ra, rb]] { m.up(a, b, c); }
    for (i, j, x, y) in [(1, 2, bx, by), (3, 0, ax, ay)] {
        let a = m.vert([rg[qd(i)][0], yt, -rg[qd(i)][1]], BLIND, PLAIN, wall);
        let b = m.vert([rg[qd(j)][0], yt, -rg[qd(j)][1]], BLIND, PLAIN, wall);
        let c = m.vert([x, yt + rh, -y], BLIND, PLAIN, wall);
        m.out(a, b, c, cx, -cy);
    }
}

fn near_rect(rg: &[[f64; 2]]) -> bool {
    (0..4).all(|k| {
        let (a, c) = ((k + 3) % 4, (k + 1) % 4);
        let (ex, ey, fx, fy) = (rg[a][0] - rg[k][0], rg[a][1] - rg[k][1], rg[c][0] - rg[k][0], rg[c][1] - rg[k][1]);
        ((ex * fx + ey * fy) / (hyp(ex, ey) * hyp(fx, fy) + 1e-9)).abs() <= 0.25
    })
}

fn linear(c: u8) -> u8 {
    let v = c as f32 / 255.0;
    ((if v <= 0.04045 { v / 12.92 } else { ((v + 0.055) / 1.055).powf(2.4) }) * 255.0).round() as u8
}

/// a blade sign's colours, and its swoosh with how wide its line is
#[derive(Default)]
struct Blade { c: [Rgb; 5], lw: f64, swoosh: Vec<[f64; 2]> }

/// a station's faces, each in the colour the kit paints it
struct Draw<'a> { m: &'a mut Mesh, g: f64, row: &'a [f64], own: [Rgb; Paint::OWN], bands: Vec<(f64, Rgb)>, panels: Vec<(f64, Rgb)>, edge: Vec<Rgb>, blade: Blade, c: Rgb }
impl Draw<'_> {
    fn n(&mut self) -> f64 { let Some((&v, rest)) = self.row.split_first() else { return 0.0 }; self.row = rest; v }
    /// a colour, sent as a livery writes it (sRGB, red the highest): its linear bytes, as every colour of these meshes is
    fn rgb(&mut self) -> Rgb { let v = self.n() as u32; [16, 8, 0].map(|k| linear((v >> k) as u8)) }
    fn pairs(&mut self) -> Vec<(f64, Rgb)> { (0..self.n() as usize).map(|_| (self.n(), self.rgb())).collect() }
}
impl Faces for Draw<'_> {
    const DRAWN: bool = true;
    fn station(&mut self, ground: f64) {
        self.m.whole();
        self.g = ground;
        self.own = std::array::from_fn(|_| self.rgb());
        self.bands = self.pairs();
        self.panels = self.pairs();
        self.edge = (0..self.n() as usize).map(|_| self.rgb()).collect();
    }
    fn sign(&mut self, ground: f64) {
        self.g = ground;
        let c = std::array::from_fn(|_| self.rgb());
        let lw = self.n();
        self.blade = Blade { c, lw, swoosh: (0..self.n() as usize).map(|_| [self.n(), self.n()]).collect() };
    }
    fn paint(&mut self, with: Paint) {
        self.c = match with {
            Paint::Own(k) => self.own[k as usize],
            Paint::Band(k) => self.bands[k].1,
            Paint::Panel(k) => self.panels[k].1,
            Paint::Edge(k) => self.edge[k],
            Paint::Blade(k) => self.blade.c[k],
        };
    }
    fn bands(&self) -> Vec<f64> { self.bands.iter().map(|b| b.0).collect() }
    fn panels(&self) -> Vec<f64> { self.panels.iter().map(|b| b.0).collect() }
    fn edges(&self) -> usize { self.edge.len() }
    fn swoosh(&self) -> (&[[f64; 2]], f64) { (&self.blade.swoosh, self.blade.lw) }
    fn face(&mut self, c: &[[f64; 3]]) {
        let (g, rgb) = (self.g, self.c);
        let at: Vec<u32> = c.iter().map(|p| self.m.vert([p[0], p[2], -p[1]], BLIND, p[2] - g, rgb)).collect();
        for k in 1..at.len() - 1 { self.m.idx.extend([at[0], at[k], at[k + 1]]); }
    }
}

/// (the middle by area is what a row is matched by; kept here for the tests)
#[cfg(test)]
mod tests {
    use super::*;
    use crate::solids::centroid;
    #[test]
    fn a_square_is_a_rectangle() {
        assert!(near_rect(&[[0.0, 0.0], [4.0, 0.0], [4.0, 3.0], [0.0, 3.0]]));
        assert!(!near_rect(&[[0.0, 0.0], [4.0, 0.0], [6.0, 3.0], [0.0, 3.0]]));
        assert_eq!(centroid(&[[0.0, 0.0], [4.0, 0.0], [4.0, 3.0], [0.0, 3.0]]), [2.0, 1.5]);
    }
}
