//! The road chunks' kernel (20 Dec 2026): the loops of src/gen/roads.ts in Rust, the ground read where it lies (wasm/
//! accra-ground), bit for bit with the TypeScript they replaced over the whole city (tools/terrain/portcheck.mjs). One
//! a worker, its buffers kept between calls; src/gen/roadKernel.ts is the other side. A chunk is set with `begin` and
//! what reaches it (cuts, drops, looks' ends, centre lines, real edges); then a call a surface, whose vertices and
//! triangles the caller copies out of `batch` in order.
pub mod bed;
pub mod clip;
pub mod collide;
pub mod conc;
pub mod decks;
pub mod deco;
pub mod detail;
pub mod drains;
pub mod drops;
pub mod fills;
pub mod furn;
pub mod line;
pub mod pockets;
pub mod poly;
pub mod rail;
pub mod ramps;
pub mod street;
pub mod surf;
pub mod xing;
pub use accra_ground::mesh;

use crate::roadlook::RoadLooks;
use crate::walls::hyp;
use accra_ground::crossings::{Field, RailCrossings};
use accra_ground::drape::On;
use accra_ground::{GroundMesh, GroundTerrain};
use decks::{Place, Zones};
use detail::Detail;
use drains::Drains;
use drops::Drops;
use mesh::{Batch, Decal};
use poly::{box_of, in_rings, Area, Areas, Rings};
use surf::{Chunk, Cutter, Edges, Layer, Paint, Surface, WHITE};
use std::rc::Rc;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct RoadKernel {
    inp: Vec<f64>,
    out: Vec<f64>,
    fine: bool,
    ch: Chunk,
    lay: Layer,
    m: Batch,
    /// the decks over an open drain the editor drew
    up: Batch,
    d: Decal,
    ts: Vec<f64>,
    mask: Vec<u8>,
    /// the chunk's ground laid flat under its roads, as it was last made
    tile: Vec<f32>,
    /// lists of the chunk's surfaces, to ask whether a point is on one (carriageways, sides, medians, and the carriageways
    /// by their layer)
    areas: [Areas; 4],
    /// the open drains drawn in the editor, as long as they stay the same
    drain: Drains,
    /// the placed structures' zones, and the level crossings: both as long as the worker is told no other
    zones: Zones,
    rails: Option<Rc<Field>>,
    /// the level crossings the editor put on the city's railways: where their ballast is opened (rail.rs open_at)
    cuts: Vec<[f64; 3]>,
    /// the ballast's feet on their own slope (rail.rs ballast), as long as the worker is told no other
    shaped: bool,
    /// the speed ramps' looks set in the editor, and the boxes of the ramps near the chunk
    looks: ramps::Looks,
    boxes: Vec<ramps::Box6>,
    furn: furn::Furn,
    /// what stands along the streets, until it is taken
    dt: Detail,
    span: [u32; 14],
    /// where `dt`'s meshes lie
    spans: [u32; 52],
}

/// the surface flags of `lay`
const HIGH: u32 = 1;
const CUT: u32 = 2;
const DROP: u32 = 4;
const AXES: u32 = 8;

impl RoadKernel {
    fn surface(&mut self, g: &GroundMesh, f: Surface, high: bool, base: u32) -> *const u32 {
        let RoadKernel { inp, ch, lay, m, fine, .. } = self;
        m.begin(base);
        let rings = Rings::read(inp, &mut 0);
        g.with(|t, bed| lay.lay(&On { t, bed, fine: *fine, high }, rings, &f, ch, m));
        self.batch()
    }
    /// where the batch lies: each array's place and length, and the bounds' place
    fn batch(&mut self) -> *const u32 { self.span = solid_at(&self.m); self.span.as_ptr() }
    /// a batch of decals made by `f` of the ground, the staged numbers, the chunk and its lists of surfaces; with `keep`
    /// what lies on a railway crossing's table raised onto it
    fn decals(&mut self, g: &GroundMesh, high: bool, base: u32, keep: bool, f: impl FnOnce(&On, &mut Laid, &mut Decal)) -> *const u32 {
        let RoadKernel { inp, ch, lay, d, ts, areas, fine, rails, boxes, .. } = self;
        d.begin(base, keep);
        g.with(|t, bed| {
            let on = On { t, bed, fine: *fine, high };
            f(&on, &mut Laid { inp, ch, lay, ts, areas, boxes }, d);
            if let (true, Some(x)) = (keep, rails) { d.on_tables(x, |x, y| on.h(x, y)); }
        });
        self.span = decals_at(d);
        self.span.as_ptr()
    }
}
fn solid_at(m: &Batch) -> [u32; 14] {
    [m.p.as_ptr() as u32, m.p.len() as u32, m.layer.as_ptr() as u32, m.layer.len() as u32, m.col.as_ptr() as u32, m.col.len() as u32,
        m.road.as_ptr() as u32, m.road.len() as u32, m.idx.as_ptr() as u32, m.idx.len() as u32, m.bb.as_ptr() as u32, m.nv, 0, 0]
}
fn decals_at(d: &Decal) -> [u32; 14] {
    [d.p.as_ptr() as u32, d.p.len() as u32, d.uv.as_ptr() as u32, d.uv.len() as u32, d.prm.as_ptr() as u32, d.prm.len() as u32,
        d.idx.as_ptr() as u32, d.idx.len() as u32, 0, 0, d.bb.as_ptr() as u32, d.nv, 0, 0]
}
/// what a batch of decals is made from
struct Laid<'a> { inp: &'a [f64], ch: &'a Chunk, lay: &'a mut Layer, ts: &'a mut Vec<f64>, areas: &'a [Areas; 4], boxes: &'a [ramps::Box6] }

#[wasm_bindgen]
impl RoadKernel {
    #[wasm_bindgen(constructor)]
    pub fn new() -> RoadKernel {
        RoadKernel {
            inp: Vec::new(), out: Vec::new(), fine: false, ch: Chunk::default(), lay: Layer::default(), m: Batch::default(), up: Batch::default(), d: Decal::default(), ts: Vec::new(), mask: Vec::new(), tile: Vec::new(),
            areas: Default::default(), drain: Drains::default(), zones: Zones::default(), rails: None, cuts: Vec::new(), shaped: false, looks: Default::default(), boxes: Vec::new(), furn: Default::default(), dt: Detail::default(), span: [0; 14], spans: [0; 52],
        }
    }

    /// room for `n` numbers to be staged; where
    pub fn room(&mut self, n: usize) -> *mut f64 {
        if self.inp.len() < n { self.inp.resize(n.next_power_of_two().max(4096), 0.0); }
        self.inp.as_mut_ptr()
    }
    pub fn out_ptr(&self) -> *const f64 { self.out.as_ptr() }

    /// a chunk: its bounds, and whether its block is sculpted; nothing else reaching it yet
    pub fn begin(&mut self, x0: f64, y0: f64, x1: f64, y1: f64, fine: bool) {
        self.fine = fine;
        self.ch = Chunk { b: [x0, y0, x1, y1], ..Default::default() };
    }
    /// `n` staged areas (rings each) that cut the city's surfaces away, and after the first `before` of them what the level
    /// crossings cut (`rails`: 1 their tables, 2 the sidewalks' strips of track); whether any is near
    pub fn cut(&mut self, n: usize, before: usize, rails: u8) -> bool {
        let b = self.ch.b;
        let (mut n, mut at, mut x) = (n, 0, Vec::new());
        if let (1.., Some(f)) = (rails, &self.rails) { n += if rails == 1 { xing::tables(f, &b, &mut x) } else { xing::strips(f, &b, &mut x) }; }
        if n == 0 { return false; }
        for _ in 0..before { Rings::read(&self.inp, &mut at); }
        self.inp.splice(at..at, x);
        let c = Cutter::new(&self.inp, n, [b[0] - 2.0, b[1] - 2.0, b[2] + 2.0, b[3] + 2.0], &mut self.lay.cv);
        let some = !c.empty();
        self.ch.cut = some.then_some(c);
        some
    }
    /// the dropped kerbs (drops.ts rows)
    pub fn drops(&mut self, rows: &[f64]) { let d = Drops::new(rows); self.ch.drop = (!d.empty()).then_some(d); }
    /// the planes a look set on a road ends at (RoadLooks.ends)
    pub fn ends(&mut self, e: &[f64]) { self.ch.ends = e.to_vec(); }
    /// list `slot` of surfaces: `n` staged, each its number then its rings
    pub fn areas(&mut self, slot: usize, n: usize) {
        let mut k = 0;
        let a = (0..n).map(|_| {
            let id = self.inp[k];
            k += 1;
            let r = Rings::read(&self.inp, &mut k);
            Area::new(id, r, box_of(r.first()))
        }).collect();
        self.areas[slot] = Areas { a };
    }
    /// whether (x, y) is on one of them (but number `but`)
    pub fn on_area(&self, slot: usize, x: f64, y: f64, but: f64) -> bool { self.areas[slot].at(x, y, but) }

    /// The real edges of the carriageways in list 0, for the dust that gathers against them: not the chunk's borders, not
    /// seams with another road's surface, not an edge a reshaped kerb has left (`n` staged fills); then the reshaped
    /// kerbs' new lines (`more`: x0, y0, x1, y1 each)
    pub fn edges(&mut self, n: usize, more: &[f64]) {
        let b = self.ch.b;
        let mut e = Edges::default();
        for o in &self.areas[0].a {
            for (ri, r) in o.rings().each().enumerate() {
                let n_pts = r.len() / 2;
                let left_in = (ri == 0) == (poly::area(r) > 0.0);
                for k in 0..n_pts {
                    let f = (k + 1) % n_pts;
                    let (x0, y0, x1, y1) = (r[2 * k], r[2 * k + 1], r[2 * f], r[2 * f + 1]);
                    let len = hyp(x1 - x0, y1 - y0);
                    if len < 0.05 || on_border(&b, x0, y0, x1, y1) { continue; }
                    let (mut nx, mut ny) = (-(y1 - y0) / len, (x1 - x0) / len);
                    if !left_in { nx = -nx; ny = -ny; }
                    let (mx, my) = ((x0 + x1) / 2.0, (y0 + y1) / 2.0);
                    if self.areas[0].at(mx - nx * 0.4, my - ny * 0.4, o.id) { continue; }
                    let mut at = 0;
                    if (0..n).any(|_| {
                        let f = Rings::read(&self.inp, &mut at);
                        in_rings(mx - nx * 0.1, my - ny * 0.1, f) || in_rings(mx + nx * 0.1, my + ny * 0.1, f)
                    }) { continue; }
                    e.add(x0, y0, x1, y1);
                }
            }
        }
        for s in more.chunks_exact(4) { e.add(s[0], s[1], s[2], s[3]); }
        e.index(b);
        self.ch.edges = e;
    }

    /// the staged rings as a surface in one colour, or a worn carriageway (AXES)
    #[allow(clippy::too_many_arguments)]
    pub fn lay(&mut self, g: &GroundMesh, layer: u8, lift: f64, r: u8, gr: u8, b: u8, flags: u32, base: u32) -> *const u32 {
        self.surface(g, Surface { layer, lift, col: [r, gr, b], paint: Paint::Plain, cut: flags & CUT != 0, drop: flags & DROP != 0, axes: flags & AXES != 0 }, flags & HIGH != 0, base)
    }
    /// ... in block paving: its design (a pattern that is no number: the one its place has), laid along its edges (`angle` no
    /// number), along its main axis (infinite) or at an angle
    #[allow(clippy::too_many_arguments)]
    pub fn lay_paved(&mut self, g: &GroundMesh, lift: f64, pattern: f64, scheme: f64, tone: f64, angle: f64, flags: u32, base: u32) -> *const u32 {
        let r = Rings::read(&self.inp, &mut 0).first();
        let [pattern, scheme, tone] = if pattern.is_nan() { surf::paver_style(surf::centre(r)) } else { [pattern, scheme, tone] };
        let (col, paint) = if angle.is_nan() { (WHITE, Paint::Paved { pattern, scheme, tone }) } else { (surf::paver(if angle.is_finite() { angle } else { surf::main_axis(r) }, pattern, scheme, tone), Paint::Plain) };
        self.surface(g, Surface { layer: surf::PAVERS, lift, col, paint, cut: flags & CUT != 0, drop: flags & DROP != 0, axes: false }, flags & HIGH != 0, base)
    }
    /// ... piece by piece in the looks of the roads it lies along (surf.rs Paint::Looks), else as its place has it, along
    /// its edges or (`main`) its main axis
    #[allow(clippy::too_many_arguments)]
    pub fn lay_looks(&mut self, g: &GroundMesh, looks: &RoadLooks, mode: u8, rows: &[f64], layer: u8, lift: f64, main: bool, flags: u32, base: u32) -> *const u32 {
        let r = Rings::read(&self.inp, &mut 0).first();
        let paint = Paint::Looks { looks, mode, rows, own: surf::paver_style(surf::centre(r)), whole: if main { surf::main_axis(r) } else { f64::NAN } };
        self.surface(g, Surface { layer, lift, col: WHITE, paint, cut: flags & CUT != 0, drop: flags & DROP != 0, axes: false }, flags & HIGH != 0, base)
    }

    // ---- decals: `base` the mesh's vertices so far, `keep` mesh.rs Decal's; `looks` the roads' (or none set), `rows` a
    // ---- number a look (none: there are none near)
    /// a ribbon of paint along `n` staged points
    #[allow(clippy::too_many_arguments)]
    pub fn ribbon(&mut self, g: &GroundMesh, n: usize, hw: f64, kind: u8, fade: u8, size: u8, seed: u8, along0: f64, base: u32, keep: bool) -> *const u32 {
        self.decals(g, false, base, keep, |on, l, d| deco::ribbon(on, &l.inp[..2 * n], hw, kind, fade, size, seed, along0, l.ts, d))
    }
    /// dust on the edges of the staged surface, number `k` of list 0; `spill`: not where a surface of list 1 lies beside it
    #[allow(clippy::too_many_arguments)]
    pub fn dust(&mut self, g: &GroundMesh, k: f64, earth: u8, spill: bool, looks: &RoadLooks, rows: &[f64], base: u32, keep: bool) -> *const u32 {
        self.decals(g, false, base, keep, |on, l, d| deco::dust(on, l.ch, Rings::read(l.inp, &mut 0), k, &l.areas[0], (earth > 0 && spill).then_some(&l.areas[1]), earth, looks, rows, l.ts, d))
    }
    /// patches, holes, stains or puddles over the staged surface
    #[allow(clippy::too_many_arguments)]
    pub fn scatter(&mut self, g: &GroundMesh, density: f64, seed: u32, fresh: bool, puddles: bool, looks: &RoadLooks, rows: &[f64], base: u32, keep: bool) -> *const u32 {
        self.decals(g, false, base, keep, |on, l, d| { let r = Rings::read(l.inp, &mut 0); deco::scatter(on, r, l.lay.cv.triangles(r), density, seed, fresh, puddles, looks, rows, d) })
    }
    /// the oil on the forecourts of these fuel stations (src/fuel/row.ts), as far as this chunk goes
    pub fn stains(&mut self, g: &GroundMesh, rows: &[f64], base: u32, keep: bool) -> *const u32 {
        self.decals(g, false, base, keep, |on, l, d| deco::stains(on, &l.ch.b, rows, d))
    }
    /// grates along a kerb or covers along a centre line of `n` staged points, each part between its `gaps` on its own (the
    /// medians are list 2)
    #[allow(clippy::too_many_arguments)]
    pub fn grates(&mut self, g: &GroundMesh, n: usize, gaps: &[u32], kerb: bool, own: bool, hl: f64, hw: f64, looks: &RoadLooks, rows: &[f64], base: u32, keep: bool) -> *const u32 {
        self.decals(g, false, base, keep, |on, l, d| for (a, b) in clip::runs(n, gaps) {
            deco::grates(on, l.ch, &l.inp[2 * a..2 * b + 2], kerb, own, [hl, hw], &l.areas[0], &l.areas[2], looks, rows, d)
        })
    }
    /// an arrow from the first of `n` staged points to the last
    #[allow(clippy::too_many_arguments)]
    pub fn arrow(&mut self, g: &GroundMesh, n: usize, hw: f64, kind: u8, fade: u8, size: u8, base: u32, keep: bool) -> *const u32 {
        self.decals(g, false, base, keep, |on, l, d| deco::arrow(on, &l.inp[..2 * n], hw, [kind, fade, 0, size], d))
    }
    // ---- what stands along the streets (detail.rs): `detail` before a run of calls, with the vertices each mesh has so far;
    // ---- `made` after it
    /// `flags`: 1 the concrete library, 2 covered drains' traced tops, 4 road wear, 8 the drains as collision
    pub fn detail(&mut self, flags: u32, solid: u32, mask: u32, conc: u32, cover: u32) {
        let d = &mut self.dt;
        (d.lib, d.traced, d.wear, d.pits) = (flags & 1 != 0, flags & 2 != 0, flags & 4 != 0, flags & 8 != 0);
        d.begin(solid, mask, conc, cover);
    }
    /// the concrete's look from here on (src/surface/look.ts packConcrete)
    pub fn look(&mut self, b: &[u8]) { self.dt.conc.now.copy_from_slice(&b[..12]); }
    /// Where what was made lies: the solid's and the mask's spans as `batch` has them (14 each), the concrete's (its places,
    /// colours, three parts of the look, heights and faces, each with its length, its bounds' place, its vertices), the
    /// covers' (places, where on it, params, indices, bounds, vertices), the pits' openings and insides
    pub fn made(&mut self) -> *const u32 {
        let d = &self.dt;
        let mut k = 0;
        let mut put = |v: &[u32]| { self.spans[k..k + v.len()].copy_from_slice(v); k += v.len(); };
        for m in [&d.s, &d.mask] {
            put(&[m.p.as_ptr() as u32, m.p.len() as u32, m.layer.as_ptr() as u32, m.layer.len() as u32, m.col.as_ptr() as u32, m.col.len() as u32,
                m.road.as_ptr() as u32, m.road.len() as u32, m.idx.as_ptr() as u32, m.idx.len() as u32, m.bb.as_ptr() as u32, m.nv]);
        }
        let c = &d.conc;
        put(&[c.p.as_ptr() as u32, c.col.as_ptr() as u32, c.look[0].as_ptr() as u32, c.look[1].as_ptr() as u32, c.look[2].as_ptr() as u32, c.hg.as_ptr() as u32, c.f.as_ptr() as u32, c.f.len() as u32, c.bb.as_ptr() as u32, c.nv]);
        let c = &d.cover;
        put(&[c.p.as_ptr() as u32, c.uv.as_ptr() as u32, c.par.as_ptr() as u32, c.idx.as_ptr() as u32, c.idx.len() as u32, c.bb.as_ptr() as u32, c.nv]);
        put(&[d.open.as_ptr() as u32, d.open.len() as u32, d.tris.as_ptr() as u32, d.tris.len() as u32]);
        self.spans.as_ptr()
    }
    /// the side faces of a raised surface `lift` m up (the staged rings), from under the ground to its top, the top lowered
    /// where a dropped kerb lowers the surface. With `cut`, the city's: only outside the surfaces drawn over it, and along
    /// the edges of those cutting through it
    pub fn faces(&mut self, g: &GroundMesh, lift: f64, cut: bool) {
        let RoadKernel { inp, out, ch, dt, fine, .. } = self;
        out.clear();
        g.with(|t, bed| surf::faces(&On { t, bed, fine: *fine, high: false }, Rings::read(inp, &mut 0), lift, cut, ch, out));
        dt.faces(out);
    }

    /// the placed structures' zones from now on (decks.rs Zones)
    pub fn zones(&mut self, rows: &[f64]) { self.zones = Zones::new(rows); }
    /// the level crossings from now on (none: they are off)
    pub fn crossings(&mut self, x: &RailCrossings) { self.rails = Some(x.inner()); }
    pub fn no_crossings(&mut self) { self.rails = None; }
    /// the city's railways opened from now on at these places (middle x, y and half the way across), and `n` staged lines on the ground opened at them: how many they are then
    pub fn rail_cuts(&mut self, rows: &[f64]) { self.cuts = rows.chunks_exact(3).map(|c| [c[0], c[1], c[2]]).collect(); }
    pub fn open_rails(&mut self, n: usize) -> usize { if self.cuts.is_empty() { n } else { rail::open_at(&mut self.inp, n, &self.cuts) } }
    /// the ballast shaped from now on, or as it was (Quality.ballast)
    pub fn shape_ballast(&mut self, on: bool) { self.shaped = on; }
    /// the chunk's elevated roads (decks.rs; `n` staged records, the chunk's centre, the pack's quantum): where three
    /// batches lie, the decks, those over an open drain, and their paint
    #[allow(clippy::too_many_arguments)]
    pub fn decks(&mut self, g: &GroundMesh, n: usize, ox: f64, oy: f64, q: f64, replaced: bool, all: bool, solid: u32, up: u32, paint: u32, keep: bool) -> *const u32 {
        let RoadKernel { inp, ch, m, up: u, d, areas, fine, zones, drain, rails, .. } = self;
        m.begin(solid);
        u.begin(up);
        d.begin(paint, keep);
        g.with(|t, bed| {
            let on = On { t, bed, fine: *fine, high: false };
            decks::decks(&Place { on: &on, roads: &areas[0], b: ch.b, railed: false }, inp, n, [ox, oy, q], zones, replaced, all, drain, m, u, d);
            if let (true, Some(x)) = (keep, rails) { d.on_tables(x, |x, y| on.h(x, y)); }
        });
        self.spans[..14].copy_from_slice(&solid_at(m));
        self.spans[14..28].copy_from_slice(&solid_at(u));
        self.spans[28..42].copy_from_slice(&decals_at(d));
        self.spans.as_ptr()
    }
    /// the railway's bridges, banks and ballast (rail.rs; `n` staged records) ...
    pub fn beds(&mut self, g: &GroundMesh, n: usize, base: u32) -> *const u32 {
        let RoadKernel { inp, ch, m, ts, areas, fine, rails, shaped, .. } = self;
        m.begin(base);
        g.with(|t, bed| {
            let on = On { t, bed, fine: *fine, high: false };
            rail::beds(&Place { on: &on, roads: &areas[0], b: ch.b, railed: false }, t, rails.as_deref(), inp, n, *shaped, ts, m);
        });
        self.batch()
    }
    /// ... and its plain sleepers and rails
    pub fn sleepers(&mut self, g: &GroundMesh, n: usize, base: u32) -> *const u32 {
        let RoadKernel { inp, m, ts, fine, rails, .. } = self;
        m.begin(base);
        g.with(|t, bed| rail::sleepers(&On { t, bed, fine: *fine, high: false }, t, rails.as_deref(), inp, n, ts, m));
        self.batch()
    }

    /// the open drains from now on (drains.rs)
    pub fn drains(&mut self, rows: &[f64]) { self.drain = Drains::new(rows); }
    /// whether any of `n` staged points is within `r` m of an open drain's opening
    pub fn over_drain(&self, n: usize, r: f64) -> bool { self.inp[..2 * n].chunks_exact(2).any(|p| self.drain.over(p[0], p[1], r)) }
    /// the floor of an open drain under (x, y) (NaN: none), on the ground as a chunk's roads lie on it ...
    pub fn drain_floor(&self, g: &GroundMesh, x: f64, y: f64, fine: bool, high: bool) -> f64 {
        g.with(|t, bed| { let on = On { t, bed, fine, high }; self.drain.floor(x, y, |x, y| on.h(x, y)) }).unwrap_or(f64::NAN)
    }
    /// ... or as it is, where a chunk has none
    pub fn drain_floor_bare(&self, g: &GroundTerrain, x: f64, y: f64) -> f64 { g.with(|t| self.drain.floor(x, y, |x, y| t.height_at(x, y))).unwrap_or(f64::NAN) }
}

/// a segment on the chunk's border (an artificial cut, not a real edge)
pub fn on_border(b: &[f64; 4], x0: f64, y0: f64, x1: f64, y1: f64) -> bool {
    const E: f64 = 0.08;
    let near = |v0: f64, v1: f64, at: f64| (v0 - at).abs() < E && (v1 - at).abs() < E;
    near(x0, x1, b[0]) || near(x0, x1, b[2]) || near(y0, y1, b[1]) || near(y0, y1, b[3])
}
